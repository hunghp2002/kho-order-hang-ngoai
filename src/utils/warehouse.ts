import type {
  CurrencyCode,
  ForeignOrder,
  Product,
  StockMovement,
  WarehouseSetting,
  MOVEMENT_TYPE_META,
} from '../types';
import {
  COUNTRY_SHORT_LABELS,
  ORDER_STATUS_META,
  PICKUP_STATUS_META,
  RECONCILE_STATUS_META,
  MOVEMENT_TYPE_META as MOVEMENT_META,
} from '../types';

export const LIVE_RATE_REFRESH_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

export interface LiveRatesMap {
  rateTWD: number;
  rateKRW: number;
  rateTHB: number;
  rateCNY: number;
  rateJPY: number;
  rateUSD: number;
  rateEUR: number;
}

export interface LiveRateSnapshot {
  rates: LiveRatesMap;
  fetchedAt: number;
  nextUpdateAt: number;
  intervalMs: number;
}

export const DEFAULT_WAREHOUSE_SETTING: Omit<
  WarehouseSetting,
  'id' | 'ownerId' | 'ownerEmail' | 'invitedEmails' | 'memberIds' | 'updatedAt'
> = {
  warehouseName: 'Kho Hàng Ngoại Đài • Hàn • Thái',
  warehousePhone: '0901 234 567',
  warehouseAddress: 'Kho Tổng Hà Nội / TP.HCM',
  rateTWD: 788,
  rateKRW: 19.5,
  rateTHB: 764,
  rateCNY: 3890.5,
  rateJPY: 160.6,
  rateUSD: 25990,
  rateEUR: 27820,
  defaultShippingPerKg: 150000,
};

function roundClientRate(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  return val < 100 ? Math.round(val * 100) / 100 : Math.round(val * 10) / 10;
}

/**
 * Fetch live mid-market exchange rates to VND from `/api/exchange-rates`
 * (with browser-side public FX JSON fallback when running `vite` dev server standalone).
 */
export async function fetchLiveExchangeRates(force = false): Promise<LiveRateSnapshot> {
  try {
    const res = await fetch(`/api/exchange-rates${force ? '?force=1' : ''}`, {
      cache: 'no-store',
    });
    if (res.ok) {
      const data = (await res.json()) as LiveRateSnapshot;
      if (data?.rates?.rateTWD > 0 && data?.rates?.rateUSD > 0) {
        return data;
      }
    }
  } catch {
    // Fall through to browser fallback during standalone `vite` dev mode
  }

  // Standalone Vite dev fallback
  const cbRes = await fetch('https://latest.currency-api.pages.dev/v1/currencies/usd.json', {
    cache: 'no-store',
  });
  if (!cbRes.ok) {
    throw new Error('Không thể kết nối máy chủ tỷ giá trực tuyến.');
  }
  const json = (await cbRes.json()) as { usd?: Record<string, number> };
  const r = json.usd || {};
  const usdVnd = Number(r.vnd);
  if (!Number.isFinite(usdVnd) || usdVnd <= 0) {
    throw new Error('Dữ liệu tỷ giá không hợp lệ.');
  }
  const now = Date.now();
  return {
    rates: {
      rateTWD: roundClientRate(usdVnd / Number(r.twd)),
      rateKRW: roundClientRate(usdVnd / Number(r.krw)),
      rateTHB: roundClientRate(usdVnd / Number(r.thb)),
      rateCNY: roundClientRate(usdVnd / Number(r.cny)),
      rateJPY: roundClientRate(usdVnd / Number(r.jpy)),
      rateUSD: roundClientRate(usdVnd),
      rateEUR: roundClientRate(usdVnd / Number(r.eur)),
    },
    fetchedAt: now,
    nextUpdateAt: now + LIVE_RATE_REFRESH_INTERVAL_MS,
    intervalMs: LIVE_RATE_REFRESH_INTERVAL_MS,
  };
}

export function getRateForCurrency(
  currency: CurrencyCode,
  setting?: Partial<WarehouseSetting> | null
): number {
  const s = { ...DEFAULT_WAREHOUSE_SETTING, ...(setting || {}) };
  switch (currency) {
    case 'TWD':
      return s.rateTWD || DEFAULT_WAREHOUSE_SETTING.rateTWD || 788;
    case 'KRW':
      return s.rateKRW;
    case 'THB':
      return s.rateTHB;
    case 'CNY':
      return s.rateCNY;
    case 'JPY':
      return s.rateJPY;
    case 'USD':
      return s.rateUSD;
    case 'EUR':
      return s.rateEUR;
    case 'VND':
      return 1;
  }
}

export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('vi-VN').format(safe) + ' ₫';
}

export function formatShortK(amount: number): string {
  if (!amount || amount <= 0) return 'Chưa rõ giá';
  if (amount % 1000 === 0) {
    return `${new Intl.NumberFormat('vi-VN').format(amount / 1000)}k`;
  }
  return formatVnd(amount);
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(safe);
}

export function formatTimeOnly(epochMs: number): string {
  if (!epochMs) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(epochMs));
}

export function formatDateTime(epochMs: number): string {
  if (!epochMs) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(epochMs));
}

export function generateCode(prefix: string): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${yy}${mm}${dd}-${rand}`;
}

export function computeLandingUnitCostVnd(params: {
  foreignUnitPrice: number;
  exchangeRate: number;
  quantity: number;
  weightKg: number;
  shippingRatePerKg: number;
  serviceFeeVnd: number;
}): number {
  const qty = Math.max(1, Number(params.quantity) || 1);
  const goodsTotalVnd =
    (Number(params.foreignUnitPrice) || 0) * (Number(params.exchangeRate) || 1) * qty;
  const shipTotalVnd = (Number(params.weightKg) || 0) * (Number(params.shippingRatePerKg) || 0);
  const feeTotalVnd = Number(params.serviceFeeVnd) || 0;
  return Math.round((goodsTotalVnd + shipTotalVnd + feeTotalVnd) / qty);
}

export async function compressImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Định dạng hình ảnh không hợp lệ.'));
    el.src = rawDataUrl;
  });

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 960, quality: 0.78 },
    { maxDim: 800, quality: 0.7 },
    { maxDim: 640, quality: 0.62 },
    { maxDim: 500, quality: 0.55 },
  ];

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh Canvas.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let out = canvas.toDataURL('image/webp', quality);
    if (!out.startsWith('data:image/webp')) {
      out = canvas.toDataURL('image/jpeg', quality);
    }
    if (out.length <= 180000) {
      return out;
    }
  }

  throw new Error('Ảnh quá lớn sau khi nén. Vui lòng chọn ảnh có dung lượng nhỏ hơn.');
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const csvBody = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportProductsInventoryCsv(products: Product[]): void {
  const dateTag = new Date().toISOString().slice(0, 10);
  downloadCsv(
    `Bao_Cao_Kho_Hang_${dateTag}.csv`,
    [
      'Mã SKU',
      'Đợt hàng',
      'Tên sản phẩm',
      'Phân loại chi tiết',
      'Trạng thái gom hàng',
      'Thị trường',
      'Số lượng',
      'Đơn vị',
      'Giá bán lẻ (VNĐ)',
      'Giá giao / Sỉ (VNĐ)',
      'Ghi chú giá gốc',
      'Giá vốn (VNĐ)',
      'Địa chỉ / Điểm mua',
      'Link mua (Shopee / Coupang)',
      'Link bài đăng Facebook',
      'Từ khóa bản địa',
      'Vị trí kệ',
    ],
    products.map((p) => [
      p.sku,
      p.batchName || 'Kho chung',
      p.name,
      p.variantBreakdown || '',
      p.pickupStatus ? PICKUP_STATUS_META[p.pickupStatus]?.label || p.pickupStatus : 'Sẵn kho',
      COUNTRY_SHORT_LABELS[p.originCountry] || p.originCountry,
      p.stockQty,
      p.unit,
      p.retailPrice,
      p.wholesalePrice,
      p.priceNote || '',
      p.costPrice,
      p.supplierName,
      p.sourceLink,
      p.fbLink || '',
      p.nativeKeyword || '',
      p.shelfLocation,
    ])
  );
}

export function exportOrdersCsv(orders: ForeignOrder[]): void {
  const dateTag = new Date().toISOString().slice(0, 10);
  downloadCsv(
    `Danh_Sach_Order_Hang_Ngoai_${dateTag}.csv`,
    [
      'Mã đơn',
      'Ngày tạo',
      'Khách hàng',
      'SĐT',
      'Phân loại giá',
      'Tên hàng order',
      'Phân loại vị/size',
      'Nước mua',
      'Nguồn/Sàn',
      'Mã vận đơn (Tracking)',
      'SL đặt',
      'SL thực nhận',
      'Đơn giá ngoại tệ',
      'Ngoại tệ',
      'Tỷ giá',
      'Cân nặng (kg)',
      'Giá vốn ước tính/SP (VNĐ)',
      'Đơn giá bán (VNĐ)',
      'Tổng tiền đơn (VNĐ)',
      'Khách đã cọc (VNĐ)',
      'Còn phải thu (VNĐ)',
      'Trạng thái vận đơn',
      'Đối chiếu ảnh/kiểm hàng',
    ],
    orders.map((o) => [
      o.orderCode,
      formatDateTime(o.createdAt),
      o.customerName,
      o.customerPhone,
      o.saleTier === 'wholesale' ? 'Giá giao / Sỉ' : o.saleTier === 'retail' ? 'Bán lẻ' : 'Nhập ôm kho',
      o.productName,
      o.variantNote,
      COUNTRY_SHORT_LABELS[o.sourceCountry] || o.sourceCountry,
      o.sourcePlatform,
      o.trackingCode,
      o.quantity,
      o.receivedQty,
      o.foreignUnitPrice,
      o.foreignCurrency,
      o.exchangeRate,
      o.weightKg,
      o.estimatedUnitCostVnd,
      o.unitSellPriceVnd,
      o.totalSellVnd,
      o.depositVnd,
      Math.max(0, o.totalSellVnd - o.depositVnd),
      ORDER_STATUS_META[o.status]?.label || o.status,
      RECONCILE_STATUS_META[o.reconcileStatus]?.label || o.reconcileStatus,
    ])
  );
}

export function exportMovementsCsv(movements: StockMovement[]): void {
  const dateTag = new Date().toISOString().slice(0, 10);
  downloadCsv(
    `So_Xuat_Nhap_Ton_Kho_${dateTag}.csv`,
    [
      'Mã phiếu',
      'Thời gian',
      'Loại giao dịch',
      'Mã SKU',
      'Tên sản phẩm',
      'Số lượng',
      'Tồn trước',
      'Tồn sau',
      'Đơn giá (VNĐ)',
      'Thành tiền (VNĐ)',
      'Khách hàng / Đối tác',
      'SĐT đối tác',
      'Mã tham chiếu',
      'Người lập phiếu',
      'Ghi chú',
    ],
    movements.map((m) => [
      m.movementCode,
      formatDateTime(m.createdAt),
      MOVEMENT_META[m.type]?.label || m.type,
      m.productSku,
      m.productName,
      m.quantity,
      m.stockBefore,
      m.stockAfter,
      m.unitPriceVnd,
      m.totalAmountVnd,
      m.partnerName,
      m.partnerPhone,
      m.referenceCode,
      m.createdByEmail,
      m.note,
    ])
  );
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printStockVoucher(
  movement: StockMovement,
  warehouseName: string,
  warehousePhone: string,
  warehouseAddress: string
): void {
  const meta: (typeof MOVEMENT_TYPE_META)[keyof typeof MOVEMENT_TYPE_META] =
    MOVEMENT_META[movement.type];
  const win = window.open('', '_blank', 'width=860,height=720');
  if (!win) return;

  win.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Phiếu Kho ${escapeHtml(movement.movementCode)}</title>
  <style>
    body { font-family: 'Be Vietnam Pro', Arial, sans-serif; color: #111820; padding: 32px; line-height: 1.5; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #111820; padding-bottom: 16px; margin-bottom: 24px; }
    h1 { font-size: 22px; margin: 0 0 4px 0; text-transform: uppercase; }
    .meta { font-size: 13px; color: #4B5563; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    th, td { border: 1px solid #CBD5E1; padding: 10px 12px; text-align: left; font-size: 14px; }
    th { background: #F1F5F9; font-weight: 600; }
    .num { text-align: right; font-family: monospace; font-size: 14px; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr 1fr; text-align: center; margin-top: 48px; font-size: 14px; }
    .proof { margin-top: 18px; max-width: 240px; border: 1px solid #CBD5E1; border-radius: 6px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:16px;">
    <button onclick="window.print()" style="padding:8px 16px;background:#0B6B58;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:600;">In Phiếu / Lưu PDF</button>
  </div>
  <div class="header">
    <div>
      <strong>${escapeHtml(warehouseName)}</strong>
      <div class="meta">Địa chỉ: ${escapeHtml(warehouseAddress)}</div>
      <div class="meta">Hotline: ${escapeHtml(warehousePhone)}</div>
    </div>
    <div style="text-align:right;">
      <h1>${escapeHtml(meta.label)}</h1>
      <div class="meta">Mã phiếu: <strong>${escapeHtml(movement.movementCode)}</strong></div>
      <div class="meta">Ngày lập: ${escapeHtml(formatDateTime(movement.createdAt))}</div>
    </div>
  </div>
  <div>
    <div><strong>Đối tác / Khách hàng:</strong> ${escapeHtml(movement.partnerName || 'Khách lẻ tại kho')} ${movement.partnerPhone ? '— SĐT: ' + escapeHtml(movement.partnerPhone) : ''}</div>
    <div><strong>Mã tham chiếu / Vận đơn:</strong> ${escapeHtml(movement.referenceCode || '—')}</div>
    <div><strong>Ghi chú:</strong> ${escapeHtml(movement.note || '—')}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Mã SKU</th>
        <th>Tên hàng hóa</th>
        <th class="num">Số lượng</th>
        <th class="num">Đơn giá</th>
        <th class="num">Thành tiền</th>
        <th class="num">Tồn sau GD</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${escapeHtml(movement.productSku)}</td>
        <td>${escapeHtml(movement.productName)}</td>
        <td class="num">${movement.quantity}</td>
        <td class="num">${escapeHtml(formatVnd(movement.unitPriceVnd))}</td>
        <td class="num"><strong>${escapeHtml(formatVnd(movement.totalAmountVnd))}</strong></td>
        <td class="num">${movement.stockAfter}</td>
      </tr>
    </tbody>
  </table>
  ${movement.proofImage ? `<div><div class="meta">Ảnh chứng từ / kiện hàng đối chiếu:</div><img class="proof" src="${escapeHtml(movement.proofImage)}" alt="Ảnh chứng từ" /></div>` : ''}
  <div class="signatures">
    <div><strong>Người lập phiếu</strong><br/><span class="meta">(Ký, ghi rõ họ tên)</span></div>
    <div><strong>Thủ kho kiểm hàng</strong><br/><span class="meta">(Ký, ghi rõ họ tên)</span></div>
    <div><strong>Người nhận / Giao hàng</strong><br/><span class="meta">(Ký, ghi rõ họ tên)</span></div>
  </div>
</body>
</html>`);
  win.document.close();
}

export function printInventorySheet(
  products: Product[],
  warehouseName: string,
  warehouseAddress: string
): void {
  const win = window.open('', '_blank', 'width=980,height=760');
  if (!win) return;
  const totalStockUnits = products.reduce((s, p) => s + p.stockQty, 0);
  const totalCostValue = products.reduce((s, p) => s + p.stockQty * p.costPrice, 0);
  const totalWholesaleValue = products.reduce((s, p) => s + p.stockQty * p.wholesalePrice, 0);

  win.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Bảng Xuất Báo Cáo Tồn Kho</title>
  <style>
    body { font-family: 'Be Vietnam Pro', Arial, sans-serif; color: #111820; padding: 28px; }
    h1 { font-size: 20px; margin: 0 0 6px 0; text-transform: uppercase; }
    .summary { display: flex; gap: 24px; margin: 16px 0; padding: 12px 16px; background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 6px; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #CBD5E1; padding: 8px 10px; font-size: 12.5px; text-align: left; }
    th { background: #F1F5F9; }
    .num { text-align: right; font-family: monospace; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:16px;">
    <button onclick="window.print()" style="padding:8px 16px;background:#0B6B58;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:600;">In Báo Cáo Tồn Kho / Lưu PDF</button>
  </div>
  <h1>BÁO CÁO TỒN KHO & BẢNG GIÁ LẺ / GIÁ GIAO SỈ — ${escapeHtml(warehouseName)}</h1>
  <div style="font-size:13px;color:#4B5563;">Địa chỉ: ${escapeHtml(warehouseAddress)} | Thời điểm chốt: ${escapeHtml(formatDateTime(Date.now()))}</div>
  <div class="summary">
    <div>Tổng mã hàng: <strong>${products.length}</strong></div>
    <div>Tổng số lượng: <strong>${formatNumber(totalStockUnits)}</strong></div>
    <div>Tổng vốn ước tính: <strong>${escapeHtml(formatVnd(totalCostValue))}</strong></div>
    <div>Tổng theo giá giao sỉ: <strong>${escapeHtml(formatVnd(totalWholesaleValue))}</strong></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Mã</th>
        <th>Đợt</th>
        <th>Tên mặt hàng & Phân loại</th>
        <th>Địa chỉ mua</th>
        <th class="num">SL</th>
        <th class="num">Giá giao (Sỉ)</th>
        <th class="num">Giá bán lẻ</th>
      </tr>
    </thead>
    <tbody>
      ${products
        .map(
          (p) => `<tr>
        <td><strong>${escapeHtml(p.sku)}</strong></td>
        <td>${escapeHtml(p.batchName || '—')}</td>
        <td>${escapeHtml(p.name)}${p.variantBreakdown ? `<br/><small style="color:#475569">${escapeHtml(p.variantBreakdown)}</small>` : ''}</td>
        <td>${escapeHtml(p.supplierName || '—')}</td>
        <td class="num">${p.stockQty} ${escapeHtml(p.unit)}</td>
        <td class="num">${escapeHtml(formatVnd(p.wholesalePrice))}</td>
        <td class="num">${escapeHtml(formatVnd(p.retailPrice))}</td>
      </tr>`
        )
        .join('')}
    </tbody>
  </table>
</body>
</html>`);
  win.document.close();
}
