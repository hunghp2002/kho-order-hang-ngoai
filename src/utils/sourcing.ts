import type { CountryCode, PickupStatus } from '../types';

export interface MarketplaceLinkOption {
  id: string;
  name: string;
  badge: string;
  description: string;
  url: string;
  isPrimary?: boolean;
}

/**
 * Built-in Daigou dictionary mapping common Vietnamese product terms from Taiwan, Korea & Thailand
 * into authentic native search keywords (繁體中文 / 한국어 / ภาษาไทย) so Shopee TW, Coupang & Shopee TH
 * return exact local product listings immediately.
 */
const NATIVE_KEYWORD_RULES: Array<{
  country: CountryCode | 'ANY';
  patterns: RegExp[];
  native: string;
  category?: string;
}> = [
  // TAIWAN (繁體中文)
  { country: 'TW', patterns: [/chiate.*dứa|dứa.*chiate/i], native: '佳德 鳳梨酥', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/chiate.*hành|hành.*chiate/i], native: '佳德 蔥軋餅 牛軋餅', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/chiate|kẹo nougat/i], native: '佳德 牛軋糖', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/pan.*cake.*dứa|pan's cake/i], native: '小潘 鳳凰酥 鳳梨酥', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/bánh dứa/i], native: '台灣 鳳梨酥', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/trà 913|913/i], native: '天仁茗茶 913茶王', category: 'Trà & Đồ uống Đài' },
  { country: 'TW', patterns: [/tenren.*hồng|set trà tenren|trà tenren/i], native: '天仁茗茶 禮盒 茶葉', category: 'Trà & Đồ uống Đài' },
  { country: 'TW', patterns: [/trà sữa i-?mei|i-?mei/i], native: '義美 奶茶 沖泡', category: 'Trà & Đồ uống Đài' },
  { country: 'TW', patterns: [/trà sữa cô gái/i], native: '3點1刻 奶茶 沖泡', category: 'Trà & Đồ uống Đài' },
  { country: 'TW', patterns: [/trà sữa/i], native: '台灣 沖泡奶茶 抹茶 伯爵', category: 'Trà & Đồ uống Đài' },
  { country: 'TW', patterns: [/trân châu/i], native: '台灣 即食珍珠 粉圓', category: 'Trà & Đồ uống Đài' },
  { country: 'TW', patterns: [/trà gừng táo đỏ/i], native: '黑糖 紅棗 薑母茶', category: 'Trà & Đồ uống Đài' },
  { country: 'TW', patterns: [/cầu đen|black bridge/i], native: '黑橋牌 香腸', category: 'Thực phẩm Đài Loan' },
  { country: 'TW', patterns: [/lạp xưởng/i], native: '台灣 一口香腸 ミニ香腸', category: 'Thực phẩm Đài Loan' },
  { country: 'TW', patterns: [/hsin tung yang.*đậu xanh|bánh đậu xanh/i], native: '新東陽 綠豆糕', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/kẹo hsin tung yang|hsin tung yang/i], native: '新東陽 牛軋糖 軟糖', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/sweedom.*cafe|cafe sweedom/i], native: 'Sweedom 咖啡 禮盒', category: 'Trà & Đồ uống Đài' },
  { country: 'TW', patterns: [/vị hành sweedom|sweedom/i], native: 'Sweedom 香蔥 牛軋餅', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/beauty diary|mặt nạ beauty/i], native: '我的美麗日記 面膜 黑珍珠', category: 'Mỹ phẩm Đài Loan' },
  { country: 'TW', patterns: [/phấn phủ kiềm dầu/i], native: '1028 控油 蜜粉餅 屈臣氏', category: 'Mỹ phẩm Đài Loan' },
  { country: 'TW', patterns: [/the ordinary toner/i], native: 'The Ordinary 甘醇酸去角質化妝水 240ml', category: 'Mỹ phẩm' },
  { country: 'TW', patterns: [/quất mứt/i], native: '金棗蜜餞 宜蘭金棗', category: 'Ô mai & Mứt Đài' },
  { country: 'TW', patterns: [/quýt cam thảo|bát tiên/i], native: '聯通漢芳 八仙果 柚子參', category: 'Đông y & Mứt Đài' },
  { country: 'TW', patterns: [/ô mai|xí muội|chan pui mu/i], native: '台灣 話梅 水蜜桃乾 蜜餞', category: 'Ô mai & Mứt Đài' },
  { country: 'TW', patterns: [/sốt xo|din tai fung/i], native: '鼎泰豐 XO醬', category: 'Gia vị Đài Loan' },
  { country: 'TW', patterns: [/bàn chải.*jordan/i], native: '好市多 Jordan 牙刷組', category: 'Gia dụng Costco Đài' },
  { country: 'TW', patterns: [/cốt bưởi.*stb|cốt bưởi/i], native: '星巴克 紅柚醬 蜂蜜紅柚醬', category: 'Đồ uống Starbucks' },
  { country: 'TW', patterns: [/cốt caramel/i], native: '星巴克 焦糖醬', category: 'Đồ uống Starbucks' },
  { country: 'TW', patterns: [/kẹo starbucks/i], native: '星巴克 無糖薄荷糖 覆盆莓', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/mochi/i], native: '全聯 皇族 麻糬 花生 芝麻 紅豆', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/dâu sấy/i], native: '好市多 冷凍乾燥草莓乾', category: 'Thực phẩm Costco Đài' },
  { country: 'TW', patterns: [/scl rượu|socola rượu/i], native: '好市多 酒心巧克力 Anthon Berg', category: 'Bánh kẹo Costco Đài' },
  { country: 'TW', patterns: [/khô bò/i], native: '金門 高粱 牛肉乾', category: 'Thực phẩm Đài Loan' },
  { country: 'TW', patterns: [/set trị ho tì bà|cao tì bà/i], native: '京都念慈菴 川貝枇杷膏', category: 'Dược phẩm Đài Loan' },
  { country: 'TW', patterns: [/cao lê/i], native: '秋梨膏 梨膏 潤喉', category: 'Dược phẩm Đài Loan' },
  { country: 'TW', patterns: [/dầu gió xanh/i], native: '綠油精 滾珠瓶 5g', category: 'Dược phẩm Đài Loan' },
  { country: 'TW', patterns: [/điều nhất căn/i], native: '金門 一條根 滾珠 10ml', category: 'Dược phẩm Đài Loan' },
  { country: 'TW', patterns: [/thuốc bôi vết thương/i], native: '液體絆創膏 外傷軟膏 台灣藥局', category: 'Dược phẩm Đài Loan' },
  { country: 'TW', patterns: [/matcha kenji/i], native: '好市多 健司 辻利抹茶粉', category: 'Trà & Đồ uống Đài' },
  { country: 'TW', patterns: [/đậu phộng đen/i], native: '台灣 黑金剛花生', category: 'Thực phẩm Đài Loan' },
  { country: 'TW', patterns: [/kỷ tử organic/i], native: '好市多 有機枸杞', category: 'Thực phẩm Costco Đài' },
  { country: 'TW', patterns: [/táo đỏ organic/i], native: '好市多 有機紅棗', category: 'Thực phẩm Costco Đài' },
  { country: 'TW', patterns: [/bánh my motto|tiramisu/i], native: '好市多 My Motto 提拉米蘇威化餅', category: 'Bánh kẹo Costco Đài' },
  { country: 'TW', patterns: [/thỏi vàng/i], native: '好市多 金磚巧克力 招財金條禮盒', category: 'Bánh kẹo Costco Đài' },
  { country: 'TW', patterns: [/cafe old town/i], native: '舊街場 白咖啡 OldTown', category: 'Trà & Đồ uống Đài' },
  { country: 'TW', patterns: [/kẹo mút tuổi thơ/i], native: '台灣 古早味 梅子棒棒糖 麥芽糖', category: 'Bánh kẹo Đài Loan' },
  { country: 'TW', patterns: [/máy pha cafe/i], native: '義式咖啡機 膠囊咖啡機', category: 'Gia dụng Đài Loan' },
  { country: 'TW', patterns: [/sạc 40w/i], native: '40W 快充頭 PD充電器', category: 'Phụ kiện công nghệ' },
  { country: 'TW', patterns: [/casetify|ốp ripple kitty/i], native: 'CASETiFY Hello Kitty 波紋手機殼', category: 'Phụ kiện' },
  { country: 'TW', patterns: [/chow sang sang/i], native: '點睛品 周生生 紅繩手鍊', category: 'Trang sức' },
  { country: 'TW', patterns: [/hạt.*xiaogo|xiaogo/i], native: '小果 綜合堅果', category: 'Thực phẩm Đài Loan' },

  // KOREA (한국어)
  { country: 'KR', patterns: [/torriden/i], native: '토리든 다이브인 세럼', category: 'Mỹ phẩm Hàn Quốc' },
  { country: 'KR', patterns: [/mediheal/i], native: '메디힐 마스크팩', category: 'Mỹ phẩm Hàn Quốc' },
  { country: 'KR', patterns: [/round lab|kem chống nắng hàn/i], native: '라운드랩 자작나무 수분 선크림', category: 'Mỹ phẩm Hàn Quốc' },
  { country: 'KR', patterns: [/hồng sâm|sâm hàn/i], native: '정관장 홍삼정 에브리타임', category: 'Sức khỏe Hàn Quốc' },
  { country: 'KR', patterns: [/collagen hàn|lemonsa|granola/i], native: '결콜라겐 비오틴', category: 'Sức khỏe Hàn Quốc' },
  { country: 'KR', patterns: [/romand|son hàn/i], native: '롬앤 쥬시 래스팅 틴트', category: 'Mỹ phẩm Hàn Quốc' },

  // THAILAND (ภาษาไทย / English)
  { country: 'TH', patterns: [/hong thai|dầu hít thái/i], native: 'หงส์ไทย ยาดมสมุนไพร', category: 'Hàng tiêu dùng Thái' },
  { country: 'TH', patterns: [/mực bento|bento/i], native: 'เบนโตะ ปลาหมึกอบทรงเครื่อง', category: 'Bánh kẹo Thái Lan' },
  { country: 'TH', patterns: [/trà thái|chatramue/i], native: 'ชาตรามือ ชาไทย', category: 'Đồ uống Thái Lan' },
  { country: 'TH', patterns: [/dầu cù là|dầu thái|counterpain/i], native: 'ยาหม่องสมุนไพรไทย Counterpain', category: 'Dược phẩm Thái' },
];

export function suggestNativeKeyword(productName: string, country: CountryCode): {
  nativeKeyword: string;
  suggestedCategory: string;
} {
  const clean = productName.trim();
  if (!clean) return { nativeKeyword: '', suggestedCategory: 'Hàng nhập khẩu' };

  for (const rule of NATIVE_KEYWORD_RULES) {
    if ((rule.country === country || rule.country === 'ANY') && rule.patterns.some((re) => re.test(clean))) {
      return {
        nativeKeyword: rule.native,
        suggestedCategory: rule.category || 'Hàng nhập khẩu',
      };
    }
  }

  return {
    nativeKeyword: clean,
    suggestedCategory:
      country === 'TW'
        ? 'Hàng Đài Loan'
        : country === 'KR'
        ? 'Hàng Hàn Quốc'
        : country === 'TH'
        ? 'Hàng Thái Lan'
        : 'Hàng nhập khẩu',
  };
}

export function buildMarketplaceSearchLinks(params: {
  query: string;
  vietnameseName: string;
  country: CountryCode;
  storeAddress?: string;
}): MarketplaceLinkOption[] {
  const q = encodeURIComponent((params.query || params.vietnameseName).trim());
  const vnQ = encodeURIComponent((params.vietnameseName || params.query).trim());
  const addrQ = encodeURIComponent(
    `${params.storeAddress || ''} ${params.query || params.vietnameseName}`.trim()
  );

  const list: MarketplaceLinkOption[] = [];

  if (params.country === 'TW') {
    list.push(
      {
        id: 'shopee-tw',
        name: 'Shopee Đài Loan (蝦皮購物)',
        badge: '🇹🇼 Shopee TW',
        description: 'Mở tìm kiếm trực tiếp trên sàn Shopee Đài Loan (shopee.tw)',
        url: `https://shopee.tw/search?keyword=${q}`,
        isPrimary: true,
      },
      {
        id: 'google-shopee-tw',
        name: 'Google tìm thẳng link Shopee TW (Không cần đăng nhập)',
        badge: '🔍 Link Shopee TW',
        description: 'Xem ngay link sản phẩm & giá NT$ trên Shopee TW không bị chặn đăng nhập',
        url: `https://www.google.com/search?q=${encodeURIComponent(`site:shopee.tw ${params.query || params.vietnameseName}`)}`,
        isPrimary: true,
      },
      {
        id: 'biggo-tw',
        name: 'BigGo Đài Loan (So giá Shopee TW • Momo • Costco • PChome)',
        badge: '🇹🇼 So giá BigGo',
        description: 'So sánh nơi bán rẻ nhất toàn Đài Loan kèm ảnh & giá Tân Đài Tệ',
        url: `https://biggo.com.tw/s/?q=${q}`,
      },
      {
        id: 'momo-tw',
        name: 'Momo Shopping Đài Loan',
        badge: '🇹🇼 Momo TW',
        description: 'Sàn TMĐT chính hãng lớn nhất Đài Loan (giao siêu tốc 24h)',
        url: `https://m.momoshop.com.tw/search.momo?searchKeyword=${q}`,
      },
      {
        id: 'pchome-tw',
        name: 'PChome 24h Đài Loan',
        badge: '🇹🇼 PChome 24h',
        description: 'Tìm hàng điện tử, gia dụng, thực phẩm chính hãng tại Đài Loan',
        url: `https://24h.pchome.com.tw/search/?q=${q}`,
      }
    );
  } else if (params.country === 'KR') {
    list.push(
      {
        id: 'coupang-kr',
        name: 'Coupang Hàn Quốc (쿠팡 Rocket)',
        badge: '🇰🇷 Coupang',
        description: 'Sàn mua hàng số 1 Hàn Quốc — Rocket Delivery giao trong ngày',
        url: `https://www.coupang.com/np/search?component=&q=${q}`,
        isPrimary: true,
      },
      {
        id: 'google-coupang-kr',
        name: 'Google tìm thẳng link Coupang Hàn Quốc',
        badge: '🔍 Link Coupang',
        description: 'Tìm nhanh trang sản phẩm Coupang qua Google',
        url: `https://www.google.com/search?q=${encodeURIComponent(`site:coupang.com ${params.query || params.vietnameseName}`)}`,
        isPrimary: true,
      },
      {
        id: 'oliveyoung-kr',
        name: 'Olive Young Hàn Quốc (올리브영)',
        badge: '🇰🇷 Olive Young',
        description: 'Chuỗi mỹ phẩm & chăm sóc sức khỏe nội địa Hàn',
        url: `https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query=${q}`,
      },
      {
        id: 'naver-kr',
        name: 'Naver Shopping (So giá toàn Hàn Quốc)',
        badge: '🇰🇷 Naver Shopping',
        description: 'So sánh giá Won (₩) thấp nhất giữa các mall Hàn Quốc',
        url: `https://search.shopping.naver.com/search/all?query=${q}`,
      },
      {
        id: 'gmarket-kr',
        name: 'Gmarket Korea',
        badge: '🇰🇷 Gmarket',
        description: 'Sàn sỉ/lẻ quốc tế Hàn Quốc nhiều deal thùng',
        url: `https://www.gmarket.co.kr/n/search?keyword=${q}`,
      }
    );
  } else if (params.country === 'TH') {
    list.push(
      {
        id: 'shopee-th',
        name: 'Shopee Thái Lan (shopee.co.th)',
        badge: '🇹🇭 Shopee TH',
        description: 'Tìm link mua trực tiếp trên Shopee Thái Lan',
        url: `https://shopee.co.th/search?keyword=${q}`,
        isPrimary: true,
      },
      {
        id: 'google-shopee-th',
        name: 'Google tìm thẳng link Shopee Thái Lan',
        badge: '🔍 Link Shopee TH',
        description: 'Xem trực tiếp sản phẩm Shopee TH không cần đăng nhập tài khoản Thái',
        url: `https://www.google.com/search?q=${encodeURIComponent(`site:shopee.co.th ${params.query || params.vietnameseName}`)}`,
        isPrimary: true,
      },
      {
        id: 'lazada-th',
        name: 'Lazada Thái Lan',
        badge: '🇹🇭 Lazada TH',
        description: 'Tìm nguồn hàng chính hãng LazMall Thái Lan',
        url: `https://www.lazada.co.th/catalog/?q=${q}`,
      },
      {
        id: 'bigc-th',
        name: 'Big C Supercenter Thái Lan',
        badge: '🇹🇭 Big C TH',
        description: 'Kiểm tra giá bánh kẹo, dầu gió, hàng siêu thị Big C Bangkok',
        url: `https://www.bigc.co.th/search?q=${q}`,
      },
      {
        id: 'konvy-th',
        name: 'Konvy Mỹ Phẩm Thái Lan',
        badge: '🇹🇭 Konvy TH',
        description: 'Sàn mỹ phẩm nội địa Thái Lan',
        url: `https://www.konvy.com/list/?title=${q}`,
      }
    );
  } else {
    list.push(
      {
        id: 'shopee-vn-main',
        name: 'Shopee Tìm Sản Phẩm',
        badge: '🛒 Shopee',
        description: 'Tìm kiếm sản phẩm trên Shopee',
        url: `https://shopee.vn/search?keyword=${q}`,
        isPrimary: true,
      },
      {
        id: '1688-cn',
        name: '1688 / Taobao Nguồn Sỉ',
        badge: '🇨🇳 1688',
        description: 'Tìm xưởng sỉ trên 1688',
        url: `https://s.1688.com/selloffer/offer_search.htm?keywords=${q}`,
      }
    );
  }

  // Always append Image Search (for 2-second Copy + Ctrl+V into warehouse), Shopee VN price check & Google Maps store lookup
  list.push(
    {
      id: 'google-images',
      name: 'Tìm Ảnh Sản Phẩm Gốc (Chuột phải Copy ảnh → Ctrl+V dán vào kho)',
      badge: '🖼️ Lấy ảnh nhanh',
      description: 'Mở ảnh bao bì chuẩn của sản phẩm để copy và dán thẳng vào kho trong 2 giây',
      url: `https://www.google.com/search?tbm=isch&q=${q}`,
    },
    {
      id: 'shopee-vn-ref',
      name: 'Đối chiếu giá bán tại Shopee Việt Nam',
      badge: '🇻🇳 So giá VN',
      description: 'Xem các shop xách tay tại VN đang bán lẻ bao nhiêu để chốt Giá lẻ & Giá giao sỉ',
      url: `https://shopee.vn/search?keyword=${vnQ}`,
    }
  );

  if (params.storeAddress && params.storeAddress.trim()) {
    list.push({
      id: 'google-maps-store',
      name: `Bản đồ điểm mua: ${params.storeAddress}`,
      badge: '📍 Google Maps',
      description: 'Mở vị trí cửa hàng / siêu thị trên Google Maps cho người đi nhặt hàng trực tiếp',
      url: `https://www.google.com/maps/search/?api=1&query=${addrQ}`,
    });
  }

  return list;
}

export function getTranslateHelperUrl(text: string, country: CountryCode): string {
  const tl = country === 'TW' || country === 'CN' ? 'zh-TW' : country === 'KR' ? 'ko' : country === 'TH' ? 'th' : 'en';
  return `https://translate.google.com/?sl=vi&tl=${tl}&text=${encodeURIComponent(text)}&op=translate`;
}

/**
 * Parse shorthand quantity strings like:
 * - "2(đậu phộng)-3(mè đen)-1(đậu đỏ)" -> totalQty: 6, pickupStatus: 'need_buy'
 * - "3(matcha)👌🏻- 1(earl grey👌🏻)- 1(matcha)" -> totalQty: 5, pickupStatus: 'partial_picked'
 * - "3👌+4(18/12)" -> totalQty: 7, pickupStatus: 'partial_picked'
 * - "20 gói" -> totalQty: 20, unit: 'Gói'
 */
export function parseSheetQuantity(raw: string): {
  totalQty: number;
  unit: string;
  variantBreakdown: string;
  pickupStatus: PickupStatus;
} {
  const clean = (raw || '').trim();
  if (!clean) {
    return { totalQty: 1, unit: 'Cái', variantBreakdown: '', pickupStatus: 'need_buy' };
  }

  const hasOk = /👌/.test(clean);
  // Strip parenthesized notes like (18/12), (12c), (240ml), (5gr), (10ml), (18promax) before summing leading counts
  const withoutParens = clean.replace(/\([^)]*\)/g, ' ');
  const nums = Array.from(withoutParens.matchAll(/\d+/g)).map((m) => Number(m[0]));
  const totalQty = nums.length > 0 ? nums.reduce((a, b) => a + b, 0) : 1;

  let unit = 'Hộp/Cái';
  if (/hũ/i.test(clean)) unit = 'Hũ';
  else if (/gói/i.test(clean)) unit = 'Gói';
  else if (/set/i.test(clean)) unit = 'Set';
  else if (/lọ/i.test(clean)) unit = 'Lọ';

  // Determine pickup status from 👌 markers
  const segments = clean.split(/[-+]/).filter((s) => s.trim());
  const okCount = segments.filter((s) => /👌/.test(s)).length;
  let pickupStatus: PickupStatus = 'need_buy';
  if (hasOk) {
    pickupStatus = okCount >= segments.length ? 'picked_full' : 'partial_picked';
  }

  const variantBreakdown =
    /[()]|👌|[-+]/.test(clean) && clean !== String(totalQty) ? clean.slice(0, 300) : '';

  return {
    totalQty: Math.max(1, totalQty),
    unit,
    variantBreakdown,
    pickupStatus,
  };
}

/**
 * Parse shorthand Vietnamese retail - wholesale ("giá lẻ - giá giao/sỉ") strings like:
 * - "300-230" -> retail: 300000, wholesale: 230000
 * - "850k-750sỉ" -> retail: 850000, wholesale: 750000
 * - "1010(sỉ)" -> retail: 1150000, wholesale: 1010000
 * - "1950(lẻ)-1750(sỉ)" -> retail: 1950000, wholesale: 1750000
 * - "K rõ giá" -> retail: 0, wholesale: 0, priceNote: 'K rõ giá'
 */
export function parseSheetPrices(raw: string): {
  retailPrice: number;
  wholesalePrice: number;
  costPrice: number;
  priceNote: string;
} {
  const clean = (raw || '').trim();
  if (!clean || /k rõ|chưa rõ/i.test(clean)) {
    return { retailPrice: 0, wholesalePrice: 0, costPrice: 0, priceNote: clean || 'Chưa rõ giá' };
  }

  // Remove quantity qualifiers in parens like (2hộp), (12c) so "2" isn't treated as a price
  const stripped = clean.replace(/\(\s*\d+\s*(hộp|c|gói|lọ|set|chai)\s*\)/gi, '');
  const nums = Array.from(stripped.matchAll(/\d{2,4}/g))
    .map((m) => Number(m[0]))
    .filter((n) => n >= 50);

  if (nums.length === 0) {
    return { retailPrice: 0, wholesalePrice: 0, costPrice: 0, priceNote: clean.slice(0, 200) };
  }

  const toVnd = (n: number) => (n < 10000 ? n * 1000 : n);

  let retailPrice = 0;
  let wholesalePrice = 0;

  if (nums.length === 1) {
    const val = toVnd(nums[0]);
    if (/sỉ|giao/i.test(clean) && !/lẻ/i.test(clean)) {
      wholesalePrice = val;
      retailPrice = Math.round(val * 1.18);
    } else {
      retailPrice = val;
      wholesalePrice = Math.round(val * 0.84);
    }
  } else {
    // Usually first is retail, wholesale is the smaller or explicitly marked "sỉ"
    const v1 = toVnd(nums[0]);
    const v2 = toVnd(nums[1]);
    if (v1 >= v2) {
      retailPrice = v1;
      wholesalePrice = v2;
    } else {
      // Range like "390-750" or "450k-850k(2hộp)" where second number is larger size/combo
      if (/sỉ/i.test(clean) && nums.length >= 3) {
        const v3 = toVnd(nums[2]);
        retailPrice = v1;
        wholesalePrice = Math.min(v1, v3);
      } else {
        retailPrice = v1;
        wholesalePrice = Math.round(v1 * 0.84);
      }
    }
  }

  const costPrice = wholesalePrice > 0 ? Math.round(wholesalePrice * 0.82) : Math.round(retailPrice * 0.7);
  return {
    retailPrice,
    wholesalePrice,
    costPrice,
    priceNote: clean.slice(0, 200),
  };
}

export interface ParsedSheetRow {
  sku: string;
  name: string;
  stockQty: number;
  unit: string;
  variantBreakdown: string;
  pickupStatus: PickupStatus;
  retailPrice: number;
  wholesalePrice: number;
  costPrice: number;
  priceNote: string;
  supplierName: string;
  fbLink: string;
  sourceLink: string;
  nativeKeyword: string;
  category: string;
}

export function parseManualSheetTsv(
  tsvText: string,
  country: CountryCode,
  skuPrefix: string
): ParsedSheetRow[] {
  const lines = tsvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ParsedSheetRow[] = [];

  lines.forEach((line, idx) => {
    const cols = line.includes('\t') ? line.split('\t') : line.split(',');
    const c0 = (cols[0] || '').trim();
    const c1 = (cols[1] || '').trim();

    // Skip header line ("STT | Tên sản phẩm...")
    if (/^stt$/i.test(c0) || /tên sản phẩm/i.test(c1)) return;

    const hasNumericStt = /^\d+$/.test(c0);
    const stt = hasNumericStt ? c0.padStart(2, '0') : String(idx + 1).padStart(2, '0');
    const name = hasNumericStt ? c1 : c0;
    if (!name) return;

    const rawQty = hasNumericStt ? cols[2] || '1' : cols[1] || '1';
    const rawPrice = hasNumericStt ? cols[3] || '' : cols[2] || '';
    const address = (hasNumericStt ? cols[4] || '' : cols[3] || '').trim();

    // Scan remaining columns for FB links vs Shopee/Coupang/Marketplace links
    const tailCols = cols.slice(hasNumericStt ? 5 : 4).map((x) => x.trim()).filter(Boolean);
    let fbLink = '';
    let sourceLink = '';
    for (const cell of tailCols) {
      const urlMatch = cell.match(/https?:\/\/[^\s)\]]+/);
      const u = urlMatch ? urlMatch[0] : '';
      if (!u) continue;
      if (/facebook\.com|fb\.watch|fb\.com/i.test(u)) {
        if (!fbLink) fbLink = u;
      } else {
        if (!sourceLink) sourceLink = u;
      }
    }

    const qParsed = parseSheetQuantity(rawQty);
    const pParsed = parseSheetPrices(rawPrice);
    const kw = suggestNativeKeyword(name, country);

    results.push({
      sku: `${skuPrefix}-${stt}`,
      name: name.slice(0, 200),
      stockQty: qParsed.totalQty,
      unit: qParsed.unit,
      variantBreakdown: qParsed.variantBreakdown,
      pickupStatus: qParsed.pickupStatus,
      retailPrice: pParsed.retailPrice,
      wholesalePrice: pParsed.wholesalePrice,
      costPrice: pParsed.costPrice,
      priceNote: pParsed.priceNote,
      supplierName: address.slice(0, 300),
      fbLink: fbLink.slice(0, 1000),
      sourceLink: sourceLink.slice(0, 1000),
      nativeKeyword: kw.nativeKeyword.slice(0, 200),
      category: kw.suggestedCategory,
    });
  });

  return results;
}
