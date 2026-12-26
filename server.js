import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

const TEN_MINUTES_MS = 10 * 60 * 1000;
const MIN_FORCE_REFRESH_GAP_MS = 15 * 1000;

app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

function roundRate(val) {
  if (!Number.isFinite(val) || val <= 0) return 0;
  return val < 100 ? Math.round(val * 100) / 100 : Math.round(val * 10) / 10;
}

async function fetchYahooSpotRatesToVnd() {
  const symbols = ['VND=X', 'TWD=X', 'KRW=X', 'THB=X', 'CNY=X', 'JPY=X', 'EURUSD=X'];
  const entries = await Promise.all(
    symbols.map(async (sym) => {
      const res = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1m&range=1d`,
        {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(6500),
        }
      );
      if (!res.ok) throw new Error(`Upstream status ${res.status} for ${sym}`);
      const json = await res.json();
      const price = Number(json?.chart?.result?.[0]?.meta?.regularMarketPrice);
      if (!Number.isFinite(price) || price <= 0) {
        throw new Error(`Invalid market price for ${sym}`);
      }
      return [sym, price];
    })
  );

  const map = Object.fromEntries(entries);
  const usdVnd = map['VND=X'];
  return {
    rateTWD: roundRate(usdVnd / map['TWD=X']),
    rateKRW: roundRate(usdVnd / map['KRW=X']),
    rateTHB: roundRate(usdVnd / map['THB=X']),
    rateCNY: roundRate(usdVnd / map['CNY=X']),
    rateJPY: roundRate(usdVnd / map['JPY=X']),
    rateUSD: roundRate(usdVnd),
    rateEUR: roundRate(usdVnd * map['EURUSD=X']),
  };
}

async function fetchCoinbaseRatesToVnd() {
  const res = await fetch('https://api.coinbase.com/v2/exchange-rates?currency=USD', {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) throw new Error(`Coinbase status ${res.status}`);
  const json = await res.json();
  const r = json?.data?.rates;
  const usdVnd = Number(r?.VND);
  if (!Number.isFinite(usdVnd) || usdVnd <= 0) throw new Error('Missing VND rate');

  return {
    rateTWD: roundRate(usdVnd / Number(r.TWD)),
    rateKRW: roundRate(usdVnd / Number(r.KRW)),
    rateTHB: roundRate(usdVnd / Number(r.THB)),
    rateCNY: roundRate(usdVnd / Number(r.CNY)),
    rateJPY: roundRate(usdVnd / Number(r.JPY)),
    rateUSD: roundRate(usdVnd),
    rateEUR: roundRate(usdVnd / Number(r.EUR)),
  };
}

async function fetchPagesCurrencyApiToVnd() {
  const res = await fetch('https://latest.currency-api.pages.dev/v1/currencies/usd.json', {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) throw new Error(`Currency API status ${res.status}`);
  const json = await res.json();
  const r = json?.usd;
  const usdVnd = Number(r?.vnd);
  if (!Number.isFinite(usdVnd) || usdVnd <= 0) throw new Error('Missing vnd rate');

  return {
    rateTWD: roundRate(usdVnd / Number(r.twd)),
    rateKRW: roundRate(usdVnd / Number(r.krw)),
    rateTHB: roundRate(usdVnd / Number(r.thb)),
    rateCNY: roundRate(usdVnd / Number(r.cny)),
    rateJPY: roundRate(usdVnd / Number(r.jpy)),
    rateUSD: roundRate(usdVnd),
    rateEUR: roundRate(usdVnd / Number(r.eur)),
  };
}

async function fetchOpenErApiToVnd() {
  const res = await fetch('https://open.er-api.com/v6/latest/USD', {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) throw new Error(`OpenER status ${res.status}`);
  const json = await res.json();
  const r = json?.rates;
  const usdVnd = Number(r?.VND);
  if (!Number.isFinite(usdVnd) || usdVnd <= 0) throw new Error('Missing VND rate');

  return {
    rateTWD: roundRate(usdVnd / Number(r.TWD)),
    rateKRW: roundRate(usdVnd / Number(r.KRW)),
    rateTHB: roundRate(usdVnd / Number(r.THB)),
    rateCNY: roundRate(usdVnd / Number(r.CNY)),
    rateJPY: roundRate(usdVnd / Number(r.JPY)),
    rateUSD: roundRate(usdVnd),
    rateEUR: roundRate(usdVnd / Number(r.EUR)),
  };
}

function isValidRatesBundle(rates) {
  if (!rates || typeof rates !== 'object') return false;
  const keys = ['rateTWD', 'rateKRW', 'rateTHB', 'rateCNY', 'rateJPY', 'rateUSD', 'rateEUR'];
  return keys.every((k) => Number.isFinite(rates[k]) && rates[k] > 0);
}

let ratesCache = null;
let inflightRefresh = null;

async function refreshExchangeRates() {
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    const providers = [
      fetchYahooSpotRatesToVnd,
      fetchCoinbaseRatesToVnd,
      fetchPagesCurrencyApiToVnd,
      fetchOpenErApiToVnd,
    ];

    for (const provider of providers) {
      try {
        const rates = await provider();
        if (isValidRatesBundle(rates)) {
          const now = Date.now();
          ratesCache = {
            rates,
            fetchedAt: now,
            nextUpdateAt: now + TEN_MINUTES_MS,
            intervalMs: TEN_MINUTES_MS,
          };
          return ratesCache;
        }
      } catch (err) {
        console.warn('FX provider fallback:', err instanceof Error ? err.message : String(err));
      }
    }

    if (ratesCache) {
      return ratesCache;
    }

    const fallbackNow = Date.now();
    ratesCache = {
      rates: {
        rateTWD: 788,
        rateKRW: 19.5,
        rateTHB: 764,
        rateCNY: 3890.5,
        rateJPY: 160.6,
        rateUSD: 25990,
        rateEUR: 27820,
      },
      fetchedAt: fallbackNow,
      nextUpdateAt: fallbackNow + TEN_MINUTES_MS,
      intervalMs: TEN_MINUTES_MS,
    };
    return ratesCache;
  })();

  try {
    return await inflightRefresh;
  } finally {
    inflightRefresh = null;
  }
}

// Warm exchange rates cache immediately and refresh continuously every 10 minutes
void refreshExchangeRates();
const fxTimer = setInterval(() => {
  void refreshExchangeRates();
}, TEN_MINUTES_MS);
if (typeof fxTimer.unref === 'function') {
  fxTimer.unref();
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'kho-order-hang-ngoai',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/exchange-rates', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const now = Date.now();
  const forceRequested = req.query.force === '1';
  const cacheExpired = !ratesCache || now - ratesCache.fetchedAt >= TEN_MINUTES_MS;
  const allowForce = forceRequested && (!ratesCache || now - ratesCache.fetchedAt >= MIN_FORCE_REFRESH_GAP_MS);

  if (cacheExpired || allowForce) {
    await refreshExchangeRates();
  }

  res.json(ratesCache);
});

const distDir = path.join(__dirname, 'dist');
app.use(
  express.static(distDir, {
    maxAge: '1h',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(port, host, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
