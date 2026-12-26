export type CurrencyCode = 'TWD' | 'KRW' | 'THB' | 'CNY' | 'JPY' | 'USD' | 'EUR' | 'VND';

export type CountryCode = 'TW' | 'KR' | 'TH' | 'JP' | 'CN' | 'US' | 'EU' | 'VN' | 'OTHER';

export type PickupStatus = 'need_buy' | 'partial_picked' | 'picked_full' | 'in_vn_stock';

export type OrderSaleTier = 'wholesale' | 'retail' | 'stock_import';

export type OrderStatus =
  | 'pending'
  | 'ordered'
  | 'cn_warehouse'
  | 'shipping'
  | 'vn_warehouse'
  | 'delivered'
  | 'issue';

export type ReconcileStatus = 'pending' | 'matched' | 'shortage' | 'wrong_item';

export type MovementType = 'import' | 'export_wholesale' | 'export_retail' | 'adjustment';

export type CustomerTier = 'wholesale_vip' | 'wholesale' | 'retail' | 'supplier';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  batchName?: string;
  originCountry: CountryCode;
  unit: string;
  shelfLocation: string;
  variantBreakdown?: string;
  pickupStatus?: PickupStatus;
  foreignPrice: number;
  foreignCurrency: CurrencyCode;
  costPrice: number;
  wholesalePrice: number;
  minWholesaleQty: number;
  retailPrice: number;
  priceNote?: string;
  stockQty: number;
  minStockAlert: number;
  imageUrl: string;
  supplierName: string;
  sourceLink: string;
  fbLink?: string;
  nativeKeyword?: string;
  notes: string;
  ownerId: string;
  createdByUid: string;
  createdByEmail: string;
  createdAt: number;
  updatedAt: number;
}

export interface ForeignOrder {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  saleTier: OrderSaleTier;
  productId: string;
  productSku: string;
  productName: string;
  variantNote: string;
  sourceCountry: Exclude<CountryCode, 'VN'>;
  sourcePlatform: string;
  sourceLink: string;
  trackingCode: string;
  foreignCurrency: CurrencyCode;
  foreignUnitPrice: number;
  exchangeRate: number;
  quantity: number;
  receivedQty: number;
  weightKg: number;
  shippingRatePerKg: number;
  serviceFeeVnd: number;
  estimatedUnitCostVnd: number;
  unitSellPriceVnd: number;
  totalSellVnd: number;
  depositVnd: number;
  status: OrderStatus;
  reconcileStatus: ReconcileStatus;
  reconcileNote: string;
  orderImage: string;
  arrivalImage: string;
  importedToStock: boolean;
  notes: string;
  ownerId: string;
  createdByUid: string;
  createdByEmail: string;
  createdAt: number;
  updatedAt: number;
}

export interface StockMovement {
  id: string;
  movementCode: string;
  type: MovementType;
  productId: string;
  productSku: string;
  productName: string;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  unitPriceVnd: number;
  totalAmountVnd: number;
  partnerName: string;
  partnerPhone: string;
  referenceCode: string;
  proofImage: string;
  note: string;
  ownerId: string;
  createdByUid: string;
  createdByEmail: string;
  createdAt: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  tier: CustomerTier;
  address: string;
  shippingNote: string;
  debtVnd: number;
  note: string;
  ownerId: string;
  createdByUid: string;
  createdByEmail: string;
  createdAt: number;
  updatedAt: number;
}

export interface WarehouseSetting {
  id: string;
  warehouseName: string;
  warehousePhone: string;
  warehouseAddress: string;
  rateTWD?: number;
  rateKRW: number;
  rateTHB: number;
  rateCNY: number;
  rateJPY: number;
  rateUSD: number;
  rateEUR: number;
  defaultShippingPerKg: number;
  ownerId: string;
  ownerEmail: string;
  invitedEmails: string[];
  memberIds: string[];
  updatedAt: number;
}

export const COUNTRY_LABELS: Record<CountryCode, string> = {
  TW: '🇹🇼 Đài Loan (Shopee TW / Costco / PX Mart)',
  KR: '🇰🇷 Hàn Quốc (Coupang / Olive Young)',
  TH: '🇹🇭 Thái Lan (Shopee TH / Big C)',
  JP: '🇯🇵 Nhật Bản',
  CN: '🇨🇳 Trung Quốc (1688 / Taobao)',
  US: '🇺🇸 Mỹ',
  EU: '🇪🇺 Châu Âu',
  VN: '🇻🇳 Việt Nam',
  OTHER: '🌐 Nước khác',
};

export const COUNTRY_SHORT_LABELS: Record<CountryCode, string> = {
  TW: '🇹🇼 Đài Loan',
  KR: '🇰🇷 Hàn Quốc',
  TH: '🇹🇭 Thái Lan',
  JP: '🇯🇵 Nhật Bản',
  CN: '🇨🇳 Trung Quốc',
  US: '🇺🇸 Mỹ',
  EU: '🇪🇺 Châu Âu',
  VN: '🇻🇳 Việt Nam',
  OTHER: '🌐 Khác',
};

export const COUNTRY_DEFAULT_CURRENCY: Record<CountryCode, CurrencyCode> = {
  TW: 'TWD',
  KR: 'KRW',
  TH: 'THB',
  JP: 'JPY',
  CN: 'CNY',
  US: 'USD',
  EU: 'EUR',
  VN: 'VND',
  OTHER: 'USD',
};

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  TWD: 'NT$ (Đài tệ TWD)',
  KRW: '₩ (Won Hàn KRW)',
  THB: '฿ (Baht Thái THB)',
  CNY: '¥ (Tệ Trung CNY)',
  JPY: '¥ (Yên Nhật JPY)',
  USD: '$ (Đô Mỹ USD)',
  EUR: '€ (Euro EUR)',
  VND: '₫ (Việt Nam Đồng)',
};

export const PICKUP_STATUS_META: Record<
  PickupStatus,
  { label: string; shortLabel: string; tone: 'warning' | 'info' | 'success' | 'neutral'; next: PickupStatus }
> = {
  need_buy: {
    label: 'Chờ nhặt / Cần mua',
    shortLabel: 'Chờ mua',
    tone: 'warning',
    next: 'partial_picked',
  },
  partial_picked: {
    label: 'Đã gom 1 phần',
    shortLabel: 'Gom 1 phần',
    tone: 'info',
    next: 'picked_full',
  },
  picked_full: {
    label: 'Đã nhặt đủ 👌',
    shortLabel: 'Đã đủ 👌',
    tone: 'success',
    next: 'in_vn_stock',
  },
  in_vn_stock: {
    label: 'Sẵn tại kho VN',
    shortLabel: 'Sẵn kho VN',
    tone: 'neutral',
    next: 'need_buy',
  },
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger'; next?: OrderStatus }
> = {
  pending: { label: 'Chờ cọc / Mới nhận', tone: 'neutral', next: 'ordered' },
  ordered: { label: 'Đã đặt nước ngoài', tone: 'info', next: 'cn_warehouse' },
  cn_warehouse: { label: 'Đã gom tại Đài/Hàn/Thái', tone: 'info', next: 'shipping' },
  shipping: { label: 'Đang bay về Việt Nam', tone: 'warning', next: 'vn_warehouse' },
  vn_warehouse: { label: 'Đã về kho VN (Chờ kiểm)', tone: 'warning', next: 'delivered' },
  delivered: { label: 'Đã giao / Hoàn tất', tone: 'success' },
  issue: { label: 'Lệch hàng / Khiếu nại', tone: 'danger' },
};

export const RECONCILE_STATUS_META: Record<
  ReconcileStatus,
  { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' }
> = {
  pending: { label: 'Chờ đối chiếu', tone: 'neutral' },
  matched: { label: 'Khớp mẫu & Đủ SL', tone: 'success' },
  shortage: { label: 'Thiếu số lượng', tone: 'warning' },
  wrong_item: { label: 'Sai mẫu / Hư hỏng', tone: 'danger' },
};

export const MOVEMENT_TYPE_META: Record<
  MovementType,
  { label: string; direction: 'in' | 'out' | 'set'; tone: 'success' | 'info' | 'warning' | 'neutral' }
> = {
  import: { label: 'Nhập kho hàng về', direction: 'in', tone: 'success' },
  export_wholesale: { label: 'Xuất giá giao / Bán sỉ', direction: 'out', tone: 'info' },
  export_retail: { label: 'Xuất bán lẻ', direction: 'out', tone: 'warning' },
  adjustment: { label: 'Kiểm kê / Chốt tồn thực tế', direction: 'set', tone: 'neutral' },
};

export const CUSTOMER_TIER_META: Record<
  CustomerTier,
  { label: string; tone: 'success' | 'info' | 'neutral' | 'warning' }
> = {
  wholesale_vip: { label: 'Đại lý Sỉ VIP', tone: 'success' },
  wholesale: { label: 'Khách sỉ (Giá giao)', tone: 'info' },
  retail: { label: 'Khách mua lẻ', tone: 'neutral' },
  supplier: { label: 'Điểm mua / Xưởng ngoại', tone: 'warning' },
};
