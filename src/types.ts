export type CurrencyCode = 'CNY' | 'KRW' | 'JPY' | 'USD' | 'THB' | 'EUR' | 'VND';

export type CountryCode = 'CN' | 'KR' | 'JP' | 'US' | 'TH' | 'EU' | 'VN' | 'OTHER';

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
  originCountry: CountryCode;
  unit: string;
  shelfLocation: string;
  foreignPrice: number;
  foreignCurrency: CurrencyCode;
  costPrice: number;
  wholesalePrice: number;
  minWholesaleQty: number;
  retailPrice: number;
  stockQty: number;
  minStockAlert: number;
  imageUrl: string;
  supplierName: string;
  sourceLink: string;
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
  rateCNY: number;
  rateKRW: number;
  rateJPY: number;
  rateUSD: number;
  rateTHB: number;
  rateEUR: number;
  defaultShippingPerKg: number;
  ownerId: string;
  ownerEmail: string;
  invitedEmails: string[];
  memberIds: string[];
  updatedAt: number;
}

export const COUNTRY_LABELS: Record<CountryCode, string> = {
  CN: 'Trung Quốc (1688/Taobao)',
  KR: 'Hàn Quốc',
  JP: 'Nhật Bản',
  US: 'Mỹ',
  TH: 'Thái Lan',
  EU: 'Châu Âu',
  VN: 'Việt Nam',
  OTHER: 'Nước khác',
};

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  CNY: '¥ (CNY)',
  KRW: '₩ (KRW)',
  JPY: '¥ (JPY)',
  USD: '$ (USD)',
  THB: '฿ (THB)',
  EUR: '€ (EUR)',
  VND: '₫ (VND)',
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger'; next?: OrderStatus }
> = {
  pending: { label: 'Chờ cọc / Mới nhận', tone: 'neutral', next: 'ordered' },
  ordered: { label: 'Đã đặt nước ngoài', tone: 'info', next: 'cn_warehouse' },
  cn_warehouse: { label: 'Về kho nước ngoài', tone: 'info', next: 'shipping' },
  shipping: { label: 'Đang về Việt Nam', tone: 'warning', next: 'vn_warehouse' },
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
  export_wholesale: { label: 'Xuất bán buôn (Giá sỉ)', direction: 'out', tone: 'info' },
  export_retail: { label: 'Xuất bán lẻ', direction: 'out', tone: 'warning' },
  adjustment: { label: 'Kiểm kê / Chốt tồn thực tế', direction: 'set', tone: 'neutral' },
};

export const CUSTOMER_TIER_META: Record<
  CustomerTier,
  { label: string; tone: 'success' | 'info' | 'neutral' | 'warning' }
> = {
  wholesale_vip: { label: 'Đại lý Sỉ VIP', tone: 'success' },
  wholesale: { label: 'Khách lấy buôn / Sỉ', tone: 'info' },
  retail: { label: 'Khách mua lẻ', tone: 'neutral' },
  supplier: { label: 'Xưởng / Nguồn hàng ngoại', tone: 'warning' },
};
