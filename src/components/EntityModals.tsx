import React, { useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import type {
  CountryCode,
  CurrencyCode,
  Customer,
  CustomerTier,
  ForeignOrder,
  MovementType,
  OrderSaleTier,
  OrderStatus,
  PickupStatus,
  Product,
  ReconcileStatus,
  WarehouseSetting,
} from '../types';
import {
  COUNTRY_DEFAULT_CURRENCY,
  COUNTRY_LABELS,
  CURRENCY_SYMBOLS,
  CUSTOMER_TIER_META,
  MOVEMENT_TYPE_META,
  ORDER_STATUS_META,
  PICKUP_STATUS_META,
} from '../types';
import {
  computeLandingUnitCostVnd,
  formatVnd,
  generateCode,
  getRateForCurrency,
} from '../utils/warehouse';
import { buildMarketplaceSearchLinks, suggestNativeKeyword } from '../utils/sourcing';
import { ImageUploader } from './ImageUploader';

/* ----------------------- 1. PRODUCT MODAL ----------------------- */
export interface ProductDraft {
  sku: string;
  name: string;
  category: string;
  batchName: string;
  originCountry: CountryCode;
  unit: string;
  shelfLocation: string;
  variantBreakdown: string;
  pickupStatus: PickupStatus;
  foreignPrice: number;
  foreignCurrency: CurrencyCode;
  costPrice: number;
  wholesalePrice: number;
  minWholesaleQty: number;
  retailPrice: number;
  priceNote: string;
  stockQty: number;
  minStockAlert: number;
  imageUrl: string;
  supplierName: string;
  sourceLink: string;
  fbLink: string;
  nativeKeyword: string;
  notes: string;
}

export const ProductModal: React.FC<{
  initial?: Product | null;
  prefill?: Partial<ProductDraft> | null;
  setting?: Partial<WarehouseSetting> | null;
  onClose: () => void;
  onSave: (draft: ProductDraft, existingId?: string) => Promise<void>;
}> = ({ initial, prefill, setting, onClose, onSave }) => {
  const defaultCountry: CountryCode =
    initial?.originCountry || prefill?.originCountry || 'TW';
  const [sku, setSku] = useState(initial?.sku || prefill?.sku || generateCode('TW'));
  const [name, setName] = useState(initial?.name || prefill?.name || '');
  const [batchName, setBatchName] = useState(
    initial?.batchName ?? prefill?.batchName ?? 'Hàng Đài 26/12'
  );
  const [category, setCategory] = useState(
    initial?.category || prefill?.category || 'Bánh kẹo & Thực phẩm'
  );
  const [originCountry, setOriginCountry] = useState<CountryCode>(defaultCountry);
  const [unit, setUnit] = useState(initial?.unit || 'Hộp');
  const [shelfLocation, setShelfLocation] = useState(initial?.shelfLocation || 'Kệ A1');
  const [variantBreakdown, setVariantBreakdown] = useState(
    initial?.variantBreakdown || prefill?.variantBreakdown || ''
  );
  const [pickupStatus, setPickupStatus] = useState<PickupStatus>(
    initial?.pickupStatus || 'need_buy'
  );
  const [foreignCurrency, setForeignCurrency] = useState<CurrencyCode>(
    initial?.foreignCurrency || COUNTRY_DEFAULT_CURRENCY[defaultCountry]
  );
  const [foreignPrice, setForeignPrice] = useState<number>(initial?.foreignPrice ?? 0);
  const [costPrice, setCostPrice] = useState<number>(initial?.costPrice ?? 0);
  const [wholesalePrice, setWholesalePrice] = useState<number>(initial?.wholesalePrice ?? 0);
  const [minWholesaleQty, setMinWholesaleQty] = useState<number>(initial?.minWholesaleQty ?? 5);
  const [retailPrice, setRetailPrice] = useState<number>(initial?.retailPrice ?? 0);
  const [priceNote, setPriceNote] = useState(initial?.priceNote || '');
  const [stockQty, setStockQty] = useState<number>(initial?.stockQty ?? 1);
  const [minStockAlert, setMinStockAlert] = useState<number>(initial?.minStockAlert ?? 3);
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl || prefill?.imageUrl || '');
  const [supplierName, setSupplierName] = useState(
    initial?.supplierName || prefill?.supplierName || ''
  );
  const [sourceLink, setSourceLink] = useState(
    initial?.sourceLink || prefill?.sourceLink || ''
  );
  const [fbLink, setFbLink] = useState(initial?.fbLink || prefill?.fbLink || '');
  const [nativeKeyword, setNativeKeyword] = useState(
    initial?.nativeKeyword || prefill?.nativeKeyword || ''
  );
  const [notes, setNotes] = useState(initial?.notes || '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const wholesaleMarginPct =
    costPrice > 0 ? Math.round(((wholesalePrice - costPrice) / costPrice) * 100) : 0;
  const retailMarginPct =
    costPrice > 0 ? Math.round(((retailPrice - costPrice) / costPrice) * 100) : 0;

  const autoCalcCostFromForeign = (fPrice: number, curr: CurrencyCode) => {
    setForeignPrice(fPrice);
    setForeignCurrency(curr);
    if (fPrice > 0) {
      const rate = getRateForCurrency(curr, setting);
      const est = Math.round(fPrice * rate);
      setCostPrice(est);
      if (!initial && wholesalePrice === 0) setWholesalePrice(Math.round(est * 1.18));
      if (!initial && retailPrice === 0) setRetailPrice(Math.round(est * 1.42));
    }
  };

  const quickMarketLinks = buildMarketplaceSearchLinks({
    query: nativeKeyword || suggestNativeKeyword(name, originCountry).nativeKeyword || name,
    vietnameseName: name,
    country: originCountry,
    storeAddress: supplierName,
  }).slice(0, 3);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku.trim() || !name.trim()) {
      setErr('Vui lòng nhập đầy đủ Mã SKU và Tên mặt hàng.');
      return;
    }
    setErr('');
    setSaving(true);
    try {
      const resolvedKw =
        nativeKeyword.trim() || suggestNativeKeyword(name, originCountry).nativeKeyword;
      await onSave(
        {
          sku: sku.trim().slice(0, 60),
          name: name.trim().slice(0, 200),
          category: category.trim().slice(0, 100),
          batchName: batchName.trim().slice(0, 100),
          originCountry,
          unit: (unit.trim() || 'Hộp').slice(0, 40),
          shelfLocation: shelfLocation.trim().slice(0, 80),
          variantBreakdown: variantBreakdown.trim().slice(0, 300),
          pickupStatus,
          foreignPrice: Math.max(0, Number(foreignPrice) || 0),
          foreignCurrency,
          costPrice: Math.max(0, Math.round(Number(costPrice) || 0)),
          wholesalePrice: Math.max(0, Math.round(Number(wholesalePrice) || 0)),
          minWholesaleQty: Math.max(1, Math.floor(Number(minWholesaleQty) || 1)),
          retailPrice: Math.max(0, Math.round(Number(retailPrice) || 0)),
          priceNote: priceNote.trim().slice(0, 200),
          stockQty: Math.max(0, Math.floor(Number(stockQty) || 0)),
          minStockAlert: Math.max(0, Math.floor(Number(minStockAlert) || 0)),
          imageUrl,
          supplierName: supplierName.trim().slice(0, 300),
          sourceLink: sourceLink.trim().slice(0, 1000),
          fbLink: fbLink.trim().slice(0, 1000),
          nativeKeyword: resolvedKw.slice(0, 200),
          notes: notes.trim().slice(0, 1000),
        },
        initial?.id
      );
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể lưu mặt hàng.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="prod-modal-title">
      <form className="modal-panel modal-xl" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <h2 id="prod-modal-title" className="modal-title">
              {initial ? `Chỉnh Sửa Mặt Hàng — ${initial.sku}` : 'Thêm Mặt Hàng Vào Kho (Đài • Hàn • Thái)'}
            </h2>
            <p className="modal-subtitle">
              Quản lý ảnh sản phẩm, phân loại vị/hộp, Giá bán lẻ - Giá giao sỉ, địa chỉ mua và tìm link Shopee / Coupang
            </p>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {err && (
            <div className="banner banner-error" role="alert">
              {err}
            </div>
          )}

          <div className="form-section-title">1. Thị trường, Đợt gom hàng & Phân loại số lượng</div>
          <div className="form-grid-4">
            <div>
              <label htmlFor="prod-country" className="field-label">
                Thị trường nguồn hàng
              </label>
              <select
                id="prod-country"
                className="input"
                value={originCountry}
                onChange={(e) => {
                  const c = e.target.value as CountryCode;
                  setOriginCountry(c);
                  setForeignCurrency(COUNTRY_DEFAULT_CURRENCY[c]);
                  if (name.trim()) {
                    setNativeKeyword(suggestNativeKeyword(name, c).nativeKeyword);
                  }
                }}
              >
                {(Object.keys(COUNTRY_LABELS) as CountryCode[]).map((c) => (
                  <option key={c} value={c}>
                    {COUNTRY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-batch" className="field-label">
                Đợt gom / Chuyến hàng
              </label>
              <input
                id="prod-batch"
                className="input"
                maxLength={100}
                placeholder="VD: Hàng Đài 26/12, Hàng Hàn..."
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="prod-sku" className="field-label">
                Mã SKU / STT *
              </label>
              <input
                id="prod-sku"
                className="input mono"
                required
                maxLength={60}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="prod-pickup" className="field-label">
                Trạng thái nhặt / gom hàng
              </label>
              <select
                id="prod-pickup"
                className="input"
                value={pickupStatus}
                onChange={(e) => setPickupStatus(e.target.value as PickupStatus)}
              >
                {(Object.keys(PICKUP_STATUS_META) as PickupStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {PICKUP_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid-3">
            <div style={{ gridColumn: 'span 2' }}>
              <label htmlFor="prod-name" className="field-label">
                Tên sản phẩm *
              </label>
              <input
                id="prod-name"
                className="input"
                required
                maxLength={200}
                placeholder="VD: Bánh dứa Chiate, Trà 913 Tenren, Serum Torriden, Dầu hít Hong Thai..."
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  const auto = suggestNativeKeyword(val, originCountry);
                  setNativeKeyword(auto.nativeKeyword);
                }}
              />
            </div>
            <div>
              <label htmlFor="prod-cat" className="field-label">
                Nhóm hàng
              </label>
              <input
                id="prod-cat"
                className="input"
                maxLength={100}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-4">
            <div>
              <label htmlFor="prod-stock" className="field-label">
                Tổng số lượng
              </label>
              <input
                id="prod-stock"
                type="number"
                min={0}
                className="input mono"
                value={stockQty}
                onChange={(e) => setStockQty(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label htmlFor="prod-unit" className="field-label">
                Đơn vị tính
              </label>
              <input
                id="prod-unit"
                className="input"
                maxLength={40}
                placeholder="Hộp, Set, Hũ, Gói..."
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              />
            </div>
            <div style={{ gridColumn: 'span 2' }}>
              <label htmlFor="prod-variants" className="field-label">
                Chi tiết phân loại vị / màu / hộp (kiểu Google Sheet của bạn)
              </label>
              <input
                id="prod-variants"
                className="input"
                maxLength={300}
                placeholder="VD: 2(đậu phộng) - 3(mè đen) - 1(đậu đỏ) hoặc 1(hộp 12c) - 1(hộp 24c)"
                value={variantBreakdown}
                onChange={(e) => setVariantBreakdown(e.target.value)}
              />
            </div>
          </div>

          <div className="form-section-title">2. Giá Bán Lẻ, Giá Giao (Sỉ) & Giá Vốn Ngoại Tệ</div>
          <div className="form-grid-4">
            <div>
              <label htmlFor="prod-retail" className="field-label">
                Giá Bán Lẻ (VNĐ) *
              </label>
              <input
                id="prod-retail"
                type="number"
                min={0}
                className="input mono"
                value={retailPrice}
                onChange={(e) => setRetailPrice(Number(e.target.value) || 0)}
              />
              <div className="field-hint">Lãi lẻ: {retailMarginPct}%</div>
            </div>
            <div>
              <label htmlFor="prod-wholesale" className="field-label">
                Giá Giao / Giá Sỉ (VNĐ) *
              </label>
              <input
                id="prod-wholesale"
                type="number"
                min={0}
                className="input mono"
                value={wholesalePrice}
                onChange={(e) => setWholesalePrice(Number(e.target.value) || 0)}
              />
              <div className="field-hint">Lãi giao sỉ: {wholesaleMarginPct}%</div>
            </div>
            <div>
              <label htmlFor="prod-price-note" className="field-label">
                Ghi chú combo / hộp lớn nhỏ
              </label>
              <input
                id="prod-price-note"
                className="input"
                maxLength={200}
                placeholder="VD: 450k(1 hộp) - 850k(2 hộp)"
                value={priceNote}
                onChange={(e) => setPriceNote(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="prod-min-ws" className="field-label">
                SL tối thiểu tính giá giao
              </label>
              <input
                id="prod-min-ws"
                type="number"
                min={1}
                className="input mono"
                value={minWholesaleQty}
                onChange={(e) => setMinWholesaleQty(Number(e.target.value) || 1)}
              />
            </div>
          </div>

          <div className="form-grid-4">
            <div>
              <label htmlFor="prod-fcurr" className="field-label">
                Ngoại tệ mua gốc
              </label>
              <select
                id="prod-fcurr"
                className="input"
                value={foreignCurrency}
                onChange={(e) =>
                  autoCalcCostFromForeign(foreignPrice, e.target.value as CurrencyCode)
                }
              >
                {(Object.keys(CURRENCY_SYMBOLS) as CurrencyCode[]).map((c) => (
                  <option key={c} value={c}>
                    {CURRENCY_SYMBOLS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-fprice" className="field-label">
                Giá kệ / web ngoại tệ
              </label>
              <input
                id="prod-fprice"
                type="number"
                step="0.01"
                min={0}
                className="input mono"
                value={foreignPrice}
                onChange={(e) =>
                  autoCalcCostFromForeign(Number(e.target.value) || 0, foreignCurrency)
                }
              />
            </div>
            <div>
              <label htmlFor="prod-cost" className="field-label">
                Giá vốn quy đổi (VNĐ)
              </label>
              <input
                id="prod-cost"
                type="number"
                min={0}
                className="input mono"
                value={costPrice}
                onChange={(e) => setCostPrice(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label htmlFor="prod-shelf" className="field-label">
                Vị trí kệ tại kho VN
              </label>
              <input
                id="prod-shelf"
                className="input"
                maxLength={80}
                value={shelfLocation}
                onChange={(e) => setShelfLocation(e.target.value)}
              />
            </div>
          </div>

          <div className="form-section-title">
            3. Ảnh Sản Phẩm, Địa Chỉ Mua & Tìm Link Mua (Shopee TW • Coupang • Shopee TH)
          </div>
          <div className="form-grid-2">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div>
                <label htmlFor="prod-supplier" className="field-label">
                  Địa chỉ cửa hàng / Nơi mua (Costco, PX Mart, Chiate, Coupang, Shopee...)
                </label>
                <input
                  id="prod-supplier"
                  className="input"
                  maxLength={300}
                  placeholder="VD: Costco Đài Bắc, PX Mart, Watsons Ximending, Olive Young..."
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="prod-native-kw" className="field-label">
                  Từ khóa tìm nhanh trên sàn ngoại
                </label>
                <input
                  id="prod-native-kw"
                  className="input"
                  maxLength={200}
                  placeholder="VD: 佳德 鳳梨酥 / 토리든 세럼 / หงส์ไทย"
                  value={nativeKeyword}
                  onChange={(e) => setNativeKeyword(e.target.value)}
                />
                {name.trim() && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    {quickMarketLinks.map((m) => (
                      <a
                        key={m.id}
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary btn-sm"
                      >
                        <Search size={12} /> {m.badge} <ExternalLink size={11} />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="prod-link" className="field-label">
                  Link mua sản phẩm (Shopee TW `tw.shp.ee`, Coupang, Olive Young, Shopee TH...)
                </label>
                <input
                  id="prod-link"
                  className="input"
                  maxLength={1000}
                  placeholder="https://tw.shp.ee/... hoặc https://www.coupang.com/..."
                  value={sourceLink}
                  onChange={(e) => setSourceLink(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="prod-fb-link" className="field-label">
                  Link bài đăng Facebook gom hàng
                </label>
                <input
                  id="prod-fb-link"
                  className="input"
                  maxLength={1000}
                  placeholder="https://www.facebook.com/share/..."
                  value={fbLink}
                  onChange={(e) => setFbLink(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <ImageUploader
                id="prod-img-upload"
                label="Ảnh mặt hàng trong kho (Hỗ trợ Ctrl+V dán ảnh từ FB/Shopee/Coupang)"
                hint="Bấm chọn ảnh, chụp camera hoặc Ctrl+V dán ảnh trực tiếp"
                value={imageUrl}
                onChange={setImageUrl}
              />

              <div className="form-grid-2">
                <div>
                  <label htmlFor="prod-alert" className="field-label">
                    Cảnh báo sắp hết (≤)
                  </label>
                  <input
                    id="prod-alert"
                    type="number"
                    min={0}
                    className="input mono"
                    value={minStockAlert}
                    onChange={(e) => setMinStockAlert(Number(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label htmlFor="prod-notes" className="field-label">
                    Ghi chú hạn dùng / đóng gói
                  </label>
                  <input
                    id="prod-notes"
                    className="input"
                    maxLength={1000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Đang lưu...' : initial ? 'Cập nhật sản phẩm' : 'Lưu vào kho hàng'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ----------------------- 2. FOREIGN ORDER MODAL ----------------------- */
export interface OrderDraft {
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
}

export const OrderModal: React.FC<{
  initial?: ForeignOrder | null;
  products: Product[];
  customers: Customer[];
  setting?: Partial<WarehouseSetting> | null;
  onClose: () => void;
  onSave: (draft: OrderDraft, existingId?: string) => Promise<void>;
}> = ({ initial, products, customers, setting, onClose, onSave }) => {
  const [orderCode, setOrderCode] = useState(initial?.orderCode || generateCode('ORD'));
  const [saleTier, setSaleTier] = useState<OrderSaleTier>(initial?.saleTier || 'wholesale');
  const [customerName, setCustomerName] = useState(initial?.customerName || '');
  const [customerPhone, setCustomerPhone] = useState(initial?.customerPhone || '');
  const [customerAddress, setCustomerAddress] = useState(initial?.customerAddress || '');
  const [productId, setProductId] = useState(initial?.productId || '');
  const [productSku, setProductSku] = useState(initial?.productSku || '');
  const [productName, setProductName] = useState(initial?.productName || '');
  const [variantNote, setVariantNote] = useState(initial?.variantNote || '');
  const [sourceCountry, setSourceCountry] = useState<Exclude<CountryCode, 'VN'>>(
    initial?.sourceCountry || 'TW'
  );
  const [sourcePlatform, setSourcePlatform] = useState(
    initial?.sourcePlatform || 'Shopee TW / Costco Đài'
  );
  const [sourceLink, setSourceLink] = useState(initial?.sourceLink || '');
  const [trackingCode, setTrackingCode] = useState(initial?.trackingCode || '');
  const [foreignCurrency, setForeignCurrency] = useState<CurrencyCode>(
    initial?.foreignCurrency || 'TWD'
  );
  const [foreignUnitPrice, setForeignUnitPrice] = useState<number>(initial?.foreignUnitPrice ?? 0);
  const [exchangeRate, setExchangeRate] = useState<number>(
    initial?.exchangeRate ?? getRateForCurrency('TWD', setting)
  );
  const [quantity, setQuantity] = useState<number>(initial?.quantity ?? 5);
  const [receivedQty, setReceivedQty] = useState<number>(initial?.receivedQty ?? 0);
  const [weightKg, setWeightKg] = useState<number>(initial?.weightKg ?? 1);
  const [shippingRatePerKg, setShippingRatePerKg] = useState<number>(
    initial?.shippingRatePerKg ?? (setting?.defaultShippingPerKg || 150000)
  );
  const [serviceFeeVnd, setServiceFeeVnd] = useState<number>(initial?.serviceFeeVnd ?? 0);
  const [unitSellPriceVnd, setUnitSellPriceVnd] = useState<number>(initial?.unitSellPriceVnd ?? 0);
  const [depositVnd, setDepositVnd] = useState<number>(initial?.depositVnd ?? 0);
  const [status, setStatus] = useState<OrderStatus>(initial?.status || 'pending');
  const [orderImage, setOrderImage] = useState(initial?.orderImage || '');
  const [arrivalImage, setArrivalImage] = useState(initial?.arrivalImage || '');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const estimatedUnitCostVnd = computeLandingUnitCostVnd({
    foreignUnitPrice,
    exchangeRate,
    quantity,
    weightKg,
    shippingRatePerKg,
    serviceFeeVnd,
  });

  const totalSellVnd =
    saleTier === 'stock_import'
      ? Math.round(estimatedUnitCostVnd * Math.max(1, quantity))
      : Math.round((Number(unitSellPriceVnd) || 0) * Math.max(1, quantity));

  const remainingVnd = Math.max(0, totalSellVnd - (Number(depositVnd) || 0));

  const handlePickProduct = (pid: string) => {
    setProductId(pid);
    const p = products.find((x) => x.id === pid);
    if (!p) return;
    setProductSku(p.sku);
    setProductName(p.name);
    if (p.variantBreakdown && !variantNote) setVariantNote(p.variantBreakdown);
    if (p.originCountry !== 'VN') setSourceCountry(p.originCountry);
    setForeignCurrency(p.foreignCurrency);
    setExchangeRate(getRateForCurrency(p.foreignCurrency, setting));
    setForeignUnitPrice(p.foreignPrice);
    if (p.supplierName) setSourcePlatform(p.supplierName.slice(0, 120));
    if (p.sourceLink) setSourceLink(p.sourceLink);
    if (p.imageUrl && !orderImage) setOrderImage(p.imageUrl);
    if (saleTier === 'wholesale') {
      setUnitSellPriceVnd(p.wholesalePrice);
    } else if (saleTier === 'retail') {
      setUnitSellPriceVnd(p.retailPrice);
    } else {
      setUnitSellPriceVnd(p.costPrice);
    }
  };

  const handlePickCustomer = (cid: string) => {
    const c = customers.find((x) => x.id === cid);
    if (!c) return;
    setCustomerName(c.name);
    setCustomerPhone(c.phone);
    setCustomerAddress(c.address);
    if (c.tier === 'wholesale_vip' || c.tier === 'wholesale') {
      setSaleTier('wholesale');
    } else if (c.tier === 'retail') {
      setSaleTier('retail');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim() || !customerName.trim()) {
      setErr('Vui lòng nhập Tên khách hàng (hoặc Lô nhập kho) và Tên mặt hàng order.');
      return;
    }
    setErr('');
    setSaving(true);
    try {
      await onSave(
        {
          orderCode: (orderCode.trim() || generateCode('ORD')).slice(0, 60),
          customerName: customerName.trim().slice(0, 150),
          customerPhone: customerPhone.trim().slice(0, 40),
          customerAddress: customerAddress.trim().slice(0, 300),
          saleTier,
          productId: productId.slice(0, 120),
          productSku: productSku.trim().slice(0, 60),
          productName: productName.trim().slice(0, 200),
          variantNote: variantNote.trim().slice(0, 200),
          sourceCountry,
          sourcePlatform: sourcePlatform.trim().slice(0, 120),
          sourceLink: sourceLink.trim().slice(0, 1000),
          trackingCode: trackingCode.trim().slice(0, 120),
          foreignCurrency,
          foreignUnitPrice: Math.max(0, Number(foreignUnitPrice) || 0),
          exchangeRate: Math.max(0.0001, Number(exchangeRate) || 1),
          quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
          receivedQty: Math.max(0, Math.floor(Number(receivedQty) || 0)),
          weightKg: Math.max(0, Number(weightKg) || 0),
          shippingRatePerKg: Math.max(0, Math.round(Number(shippingRatePerKg) || 0)),
          serviceFeeVnd: Math.max(0, Math.round(Number(serviceFeeVnd) || 0)),
          estimatedUnitCostVnd: Math.max(0, estimatedUnitCostVnd),
          unitSellPriceVnd:
            saleTier === 'stock_import'
              ? Math.max(0, estimatedUnitCostVnd)
              : Math.max(0, Math.round(Number(unitSellPriceVnd) || 0)),
          totalSellVnd: Math.max(0, totalSellVnd),
          depositVnd: Math.max(0, Math.round(Number(depositVnd) || 0)),
          status,
          reconcileStatus: initial?.reconcileStatus || (arrivalImage ? 'matched' : 'pending'),
          reconcileNote: initial?.reconcileNote || '',
          orderImage,
          arrivalImage,
          importedToStock: initial?.importedToStock ?? false,
          notes: notes.trim().slice(0, 1000),
        },
        initial?.id
      );
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể lưu đơn order.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ord-modal-title">
      <form className="modal-panel modal-xl" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <h2 id="ord-modal-title" className="modal-title">
              {initial ? `Cập Nhật Đơn Order — ${initial.orderCode}` : 'Nhận Đơn Order Hàng Đài • Hàn • Thái Mới'}
            </h2>
            <p className="modal-subtitle">
              Tính tự động tỷ giá TWD / KRW / THB, cước bay, Giá giao sỉ / Giá lẻ, tiền cọc và ảnh đối chiếu
            </p>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {err && (
            <div className="banner banner-error" role="alert">
              {err}
            </div>
          )}

          <div className="form-section-title">1. Phân loại đơn & Thông tin khách đặt hàng</div>
          <div className="form-grid-4">
            <div>
              <label htmlFor="ord-code" className="field-label">
                Mã đơn order
              </label>
              <input
                id="ord-code"
                className="input mono"
                value={orderCode}
                onChange={(e) => setOrderCode(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="ord-tier" className="field-label">
                Hình thức giá
              </label>
              <select
                id="ord-tier"
                className="input"
                value={saleTier}
                onChange={(e) => {
                  const nextTier = e.target.value as OrderSaleTier;
                  setSaleTier(nextTier);
                  if (nextTier === 'stock_import' && !customerName) {
                    setCustomerName('Kho Nhập Sẵn Đợt Mới');
                  }
                  const p = products.find((x) => x.id === productId);
                  if (p) {
                    setUnitSellPriceVnd(
                      nextTier === 'wholesale'
                        ? p.wholesalePrice
                        : nextTier === 'retail'
                        ? p.retailPrice
                        : p.costPrice
                    );
                  }
                }}
              >
                <option value="wholesale">Khách Sỉ (Giá Giao)</option>
                <option value="retail">Khách Lẻ (Giá Bán Lẻ)</option>
                <option value="stock_import">Kho Tự Nhập Ôm Lô</option>
              </select>
            </div>
            <div>
              <label htmlFor="ord-status" className="field-label">
                Trạng thái vận đơn
              </label>
              <select
                id="ord-status"
                className="input"
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
              >
                {(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {ORDER_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ord-pick-cus" className="field-label">
                Chọn nhanh khách quen
              </label>
              <select
                id="ord-pick-cus"
                className="input"
                defaultValue=""
                onChange={(e) => handlePickCustomer(e.target.value)}
              >
                <option value="">-- Nhập mới hoặc chọn --</option>
                {customers
                  .filter((c) => c.tier !== 'supplier')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone || 'K.SĐT'})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="form-grid-3">
            <div>
              <label htmlFor="ord-cus-name" className="field-label">
                Tên khách hàng / Đại lý *
              </label>
              <input
                id="ord-cus-name"
                className="input"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="ord-cus-phone" className="field-label">
                Số điện thoại / Zalo
              </label>
              <input
                id="ord-cus-phone"
                className="input"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="ord-cus-addr" className="field-label">
                Địa chỉ nhận hàng / Nhà xe
              </label>
              <input
                id="ord-cus-addr"
                className="input"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
              />
            </div>
          </div>

          <div className="form-section-title">2. Mặt hàng Đài / Hàn / Thái & Điểm mua</div>
          <div className="form-grid-3">
            <div>
              <label htmlFor="ord-pick-prod" className="field-label">
                Chọn mặt hàng từ kho / Đợt gom
              </label>
              <select
                id="ord-pick-prod"
                className="input"
                value={productId}
                onChange={(e) => handlePickProduct(e.target.value)}
              >
                <option value="">-- Hàng khách gửi link riêng --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.sku}] {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ gridColumn: 'span 2' }}>
              <label htmlFor="ord-prod-name" className="field-label">
                Tên sản phẩm đặt mua *
              </label>
              <input
                id="ord-prod-name"
                className="input"
                required
                placeholder="VD: Bánh dứa Chiate 12c, Trà 913 Tenren, Serum Torriden..."
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-4">
            <div>
              <label htmlFor="ord-variant" className="field-label">
                Vị / Màu / Hộp
              </label>
              <input
                id="ord-variant"
                className="input"
                placeholder="VD: 2 đậu phộng - 3 mè đen..."
                value={variantNote}
                onChange={(e) => setVariantNote(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="ord-country" className="field-label">
                Thị trường mua
              </label>
              <select
                id="ord-country"
                className="input"
                value={sourceCountry}
                onChange={(e) => {
                  const c = e.target.value as Exclude<CountryCode, 'VN'>;
                  setSourceCountry(c);
                  const curr = COUNTRY_DEFAULT_CURRENCY[c];
                  setForeignCurrency(curr);
                  setExchangeRate(getRateForCurrency(curr, setting));
                }}
              >
                {(Object.keys(COUNTRY_LABELS) as CountryCode[])
                  .filter((c) => c !== 'VN')
                  .map((c) => (
                    <option key={c} value={c}>
                      {COUNTRY_LABELS[c]}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="ord-platform" className="field-label">
                Nơi mua (Shopee TW / Coupang / Costco...)
              </label>
              <input
                id="ord-platform"
                className="input"
                placeholder="Shopee TW, Coupang, PX Mart, Costco..."
                value={sourcePlatform}
                onChange={(e) => setSourcePlatform(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="ord-tracking" className="field-label">
                Chuyến bay / Mã vận đơn
              </label>
              <input
                id="ord-tracking"
                className="input mono"
                placeholder="VD: Đợt Đài 26/12, KE882..."
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
              />
            </div>
          </div>

          <div className="form-section-title">3. Tính giá vốn ngoại tệ, Giá báo khách & Đặt cọc</div>
          <div className="form-grid-4">
            <div>
              <label htmlFor="ord-curr" className="field-label">
                Ngoại tệ
              </label>
              <select
                id="ord-curr"
                className="input"
                value={foreignCurrency}
                onChange={(e) => {
                  const c = e.target.value as CurrencyCode;
                  setForeignCurrency(c);
                  setExchangeRate(getRateForCurrency(c, setting));
                }}
              >
                {(Object.keys(CURRENCY_SYMBOLS) as CurrencyCode[]).map((c) => (
                  <option key={c} value={c}>
                    {CURRENCY_SYMBOLS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ord-fprice" className="field-label">
                Đơn giá mua ngoại tệ
              </label>
              <input
                id="ord-fprice"
                type="number"
                step="0.01"
                min={0}
                className="input mono"
                value={foreignUnitPrice}
                onChange={(e) => setForeignUnitPrice(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label htmlFor="ord-rate" className="field-label">
                Tỷ giá quy đổi (VNĐ)
              </label>
              <input
                id="ord-rate"
                type="number"
                step="0.01"
                min={0.01}
                className="input mono"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(Number(e.target.value) || 1)}
              />
            </div>
            <div>
              <label htmlFor="ord-qty" className="field-label">
                Số lượng đặt *
              </label>
              <input
                id="ord-qty"
                type="number"
                min={1}
                className="input mono"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
          </div>

          <div className="form-grid-4">
            <div>
              <label htmlFor="ord-weight" className="field-label">
                Tổng cân nặng (kg)
              </label>
              <input
                id="ord-weight"
                type="number"
                step="0.1"
                min={0}
                className="input mono"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label htmlFor="ord-shiprate" className="field-label">
                Cước bay / kg (VNĐ)
              </label>
              <input
                id="ord-shiprate"
                type="number"
                min={0}
                className="input mono"
                value={shippingRatePerKg}
                onChange={(e) => setShippingRatePerKg(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label htmlFor="ord-fee" className="field-label">
                Phụ phí ship nội địa ngoại
              </label>
              <input
                id="ord-fee"
                type="number"
                min={0}
                className="input mono"
                value={serviceFeeVnd}
                onChange={(e) => setServiceFeeVnd(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label htmlFor="ord-received" className="field-label">
                SL thực nhận về kho VN
              </label>
              <input
                id="ord-received"
                type="number"
                min={0}
                className="input mono"
                value={receivedQty}
                onChange={(e) => setReceivedQty(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div>
              <label htmlFor="ord-sell-unit" className="field-label">
                Đơn giá báo khách ({saleTier === 'wholesale' ? 'Giá Giao Sỉ' : saleTier === 'retail' ? 'Giá Bán Lẻ' : 'Giá Vốn Nhập'}) VNĐ/SP
              </label>
              <input
                id="ord-sell-unit"
                type="number"
                min={0}
                disabled={saleTier === 'stock_import'}
                className="input mono"
                value={saleTier === 'stock_import' ? estimatedUnitCostVnd : unitSellPriceVnd}
                onChange={(e) => setUnitSellPriceVnd(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label htmlFor="ord-deposit" className="field-label">
                Tiền khách đã đặt cọc / thanh toán (VNĐ)
              </label>
              <input
                id="ord-deposit"
                type="number"
                min={0}
                className="input mono"
                value={depositVnd}
                onChange={(e) => setDepositVnd(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          <div className="calc-summary-strip">
            <div>
              <div className="field-label">Giá vốn ước tính về kho / 1 SP</div>
              <div className="mono" style={{ fontSize: '16px', fontWeight: 700 }}>
                {formatVnd(estimatedUnitCostVnd)}
              </div>
            </div>
            <div>
              <div className="field-label">Tổng thành tiền đơn ({quantity} SP)</div>
              <div className="mono text-success" style={{ fontSize: '16px', fontWeight: 700 }}>
                {formatVnd(totalSellVnd)}
              </div>
            </div>
            <div>
              <div className="field-label">Công nợ còn phải thu khách</div>
              <div className="mono text-warning" style={{ fontSize: '16px', fontWeight: 700 }}>
                {formatVnd(remainingVnd)}
              </div>
            </div>
          </div>

          <div className="form-section-title">4. Hình ảnh mẫu đặt hàng & Ảnh thực tế hàng về đối chiếu</div>
          <div className="form-grid-2">
            <ImageUploader
              id="ord-sample-img"
              label="Ảnh mẫu khách gửi đặt hàng"
              hint="Tải ảnh hoặc bấm Ctrl+V dán ảnh chụp màn hình khách gửi"
              value={orderImage}
              onChange={setOrderImage}
            />
            <ImageUploader
              id="ord-arrival-img"
              label="Ảnh chụp thực tế khi hàng về kho (đối chiếu)"
              hint="Chụp ảnh khui kiện / cân kiện hàng khi về kho VN"
              value={arrivalImage}
              onChange={setArrivalImage}
            />
          </div>

          <div className="form-grid-2">
            <div>
              <label htmlFor="ord-link" className="field-label">
                Link mua sản phẩm gốc (Shopee TW / Coupang / Shopee TH...)
              </label>
              <input
                id="ord-link"
                className="input"
                placeholder="https://tw.shp.ee/... hoặc https://www.coupang.com/..."
                value={sourceLink}
                onChange={(e) => setSourceLink(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="ord-notes" className="field-label">
                Ghi chú đơn order
              </label>
              <input
                id="ord-notes"
                className="input"
                placeholder="Ghi chú ngày bay, hạn dùng ngắn, bọc chống sốc..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Đang lưu...' : initial ? 'Lưu thay đổi đơn order' : 'Tạo đơn nhận order'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ----------------------- 3. STOCK MOVEMENT MODAL ----------------------- */
export interface MovementDraft {
  movementCode: string;
  type: MovementType;
  productId: string;
  quantity: number;
  unitPriceVnd: number;
  partnerName: string;
  partnerPhone: string;
  referenceCode: string;
  proofImage: string;
  note: string;
}

export const StockMovementModal: React.FC<{
  products: Product[];
  customers: Customer[];
  defaultType?: MovementType;
  defaultProductId?: string;
  onClose: () => void;
  onSave: (draft: MovementDraft) => Promise<void>;
}> = ({
  products,
  customers,
  defaultType = 'export_wholesale',
  defaultProductId = '',
  onClose,
  onSave,
}) => {
  const firstProd = products.find((p) => p.id === defaultProductId) || products[0];
  const [type, setType] = useState<MovementType>(defaultType);
  const [movementCode, setMovementCode] = useState(
    generateCode(defaultType === 'import' ? 'NK' : defaultType === 'adjustment' ? 'KK' : 'XK')
  );
  const [productId, setProductId] = useState(firstProd?.id || '');
  const [quantity, setQuantity] = useState<number>(
    defaultType === 'export_wholesale' ? Math.min(firstProd?.minWholesaleQty || 5, Math.max(1, firstProd?.stockQty || 1)) : 1
  );
  const [unitPriceVnd, setUnitPriceVnd] = useState<number>(() => {
    if (!firstProd) return 0;
    if (defaultType === 'export_wholesale') return firstProd.wholesalePrice;
    if (defaultType === 'export_retail') return firstProd.retailPrice;
    return firstProd.costPrice;
  });
  const [partnerName, setPartnerName] = useState('');
  const [partnerPhone, setPartnerPhone] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const selectedProduct = products.find((p) => p.id === productId);

  const syncPriceByTypeAndProduct = (nextType: MovementType, pid: string) => {
    const p = products.find((x) => x.id === pid);
    if (!p) return;
    if (nextType === 'export_wholesale') {
      setUnitPriceVnd(p.wholesalePrice);
    } else if (nextType === 'export_retail') {
      setUnitPriceVnd(p.retailPrice);
    } else {
      setUnitPriceVnd(p.costPrice);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) {
      setErr('Vui lòng chọn mặt hàng trong kho.');
      return;
    }
    if (
      (type === 'export_wholesale' || type === 'export_retail') &&
      quantity > selectedProduct.stockQty
    ) {
      setErr(
        `Số lượng xuất (${quantity}) vượt quá tồn kho hiện tại (${selectedProduct.stockQty} ${selectedProduct.unit}).`
      );
      return;
    }
    setErr('');
    setSaving(true);
    try {
      await onSave({
        movementCode: movementCode.trim() || generateCode('XK'),
        type,
        productId: selectedProduct.id,
        quantity: Math.max(type === 'adjustment' ? 0 : 1, Math.floor(Number(quantity) || 0)),
        unitPriceVnd: Math.max(0, Math.round(Number(unitPriceVnd) || 0)),
        partnerName: partnerName.trim().slice(0, 150),
        partnerPhone: partnerPhone.trim().slice(0, 40),
        referenceCode: referenceCode.trim().slice(0, 100),
        proofImage,
        note: note.trim().slice(0, 1000),
      });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Lỗi lập phiếu xuất/nhập kho.');
    } finally {
      setSaving(false);
    }
  };

  const previewAfterStock = selectedProduct
    ? type === 'import'
      ? selectedProduct.stockQty + quantity
      : type === 'adjustment'
      ? quantity
      : selectedProduct.stockQty - quantity
    : 0;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="mov-modal-title">
      <form className="modal-panel" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <h2 id="mov-modal-title" className="modal-title">
              Lập Phiếu Xuất Tồn Kho / Nhập Kho
            </h2>
            <p className="modal-subtitle">
              Tự động áp Giá giao sỉ hoặc Giá bán lẻ, cập nhật số lượng tồn kho tức thì và lưu ảnh chứng từ
            </p>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {err && (
            <div className="banner banner-error" role="alert">
              {err}
            </div>
          )}

          <div className="form-grid-2">
            <div>
              <label htmlFor="mov-type" className="field-label">
                Loại nghiệp vụ kho *
              </label>
              <select
                id="mov-type"
                className="input"
                value={type}
                onChange={(e) => {
                  const nt = e.target.value as MovementType;
                  setType(nt);
                  setMovementCode(
                    generateCode(nt === 'import' ? 'NK' : nt === 'adjustment' ? 'KK' : 'XK')
                  );
                  syncPriceByTypeAndProduct(nt, productId);
                }}
              >
                {(Object.keys(MOVEMENT_TYPE_META) as MovementType[]).map((t) => (
                  <option key={t} value={t}>
                    {MOVEMENT_TYPE_META[t].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mov-code" className="field-label">
                Mã phiếu kho
              </label>
              <input
                id="mov-code"
                className="input mono"
                value={movementCode}
                onChange={(e) => setMovementCode(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="mov-prod" className="field-label">
              Chọn sản phẩm trong kho *
            </label>
            <select
              id="mov-prod"
              className="input"
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                syncPriceByTypeAndProduct(type, e.target.value);
              }}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.sku}] {p.name} — Tồn: {p.stockQty} {p.unit} (Giao sỉ: {formatVnd(p.wholesalePrice)} | Lẻ:{' '}
                  {formatVnd(p.retailPrice)})
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid-3">
            <div>
              <label htmlFor="mov-qty" className="field-label">
                {type === 'adjustment' ? 'Tồn thực tế kiểm đếm *' : 'Số lượng *'}
              </label>
              <input
                id="mov-qty"
                type="number"
                min={type === 'adjustment' ? 0 : 1}
                className="input mono"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div>
              <label htmlFor="mov-price" className="field-label">
                Đơn giá (VNĐ)
              </label>
              <input
                id="mov-price"
                type="number"
                min={0}
                className="input mono"
                value={unitPriceVnd}
                onChange={(e) => setUnitPriceVnd(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="field-label">Tồn kho sau phiếu</label>
              <div
                className={`readonly-stat mono ${
                  previewAfterStock < 0 ? 'text-danger' : 'text-success'
                }`}
              >
                {selectedProduct ? `${selectedProduct.stockQty} → ${previewAfterStock}` : '—'}
              </div>
            </div>
          </div>

          <div className="form-grid-3">
            <div>
              <label htmlFor="mov-pick-partner" className="field-label">
                Chọn nhanh đối tác / khách
              </label>
              <select
                id="mov-pick-partner"
                className="input"
                defaultValue=""
                onChange={(e) => {
                  const c = customers.find((x) => x.id === e.target.value);
                  if (c) {
                    setPartnerName(c.name);
                    setPartnerPhone(c.phone);
                  }
                }}
              >
                <option value="">-- Nhập tay hoặc chọn --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mov-partner" className="field-label">
                Tên khách nhận / Nguồn nhập
              </label>
              <input
                id="mov-partner"
                className="input"
                placeholder="VD: Chị Ngọc Lan / Chuyến bay Đài 26/12..."
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="mov-ref" className="field-label">
                Mã bill vận chuyển / Tham chiếu
              </label>
              <input
                id="mov-ref"
                className="input mono"
                placeholder="VD: GHTK-88291 / ViettelPost"
                value={referenceCode}
                onChange={(e) => setReferenceCode(e.target.value)}
              />
            </div>
          </div>

          <ImageUploader
            id="mov-proof-img"
            label="Ảnh chụp kiện hàng xuất kho / Phiếu cân đối chiếu (Tùy chọn)"
            hint="Chụp kiện hàng đóng gói giao khách hoặc bill giao nhận"
            value={proofImage}
            onChange={setProofImage}
          />

          <div>
            <label htmlFor="mov-note" className="field-label">
              Ghi chú phiếu kho
            </label>
            <input
              id="mov-note"
              className="input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn-primary" disabled={saving || !selectedProduct}>
            {saving
              ? 'Đang ghi sổ kho...'
              : `Xác nhận & Lưu phiếu (${formatVnd(quantity * unitPriceVnd)})`}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ----------------------- 4. CUSTOMER / SUPPLIER MODAL ----------------------- */
export interface CustomerDraft {
  name: string;
  phone: string;
  tier: CustomerTier;
  address: string;
  shippingNote: string;
  debtVnd: number;
  note: string;
}

export const CustomerModal: React.FC<{
  initial?: Customer | null;
  onClose: () => void;
  onSave: (draft: CustomerDraft, existingId?: string) => Promise<void>;
}> = ({ initial, onClose, onSave }) => {
  const [name, setName] = useState(initial?.name || '');
  const [phone, setPhone] = useState(initial?.phone || '');
  const [tier, setTier] = useState<CustomerTier>(initial?.tier || 'wholesale');
  const [address, setAddress] = useState(initial?.address || '');
  const [shippingNote, setShippingNote] = useState(initial?.shippingNote || '');
  const [debtVnd, setDebtVnd] = useState<number>(initial?.debtVnd ?? 0);
  const [note, setNote] = useState(initial?.note || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim().slice(0, 150),
          phone: phone.trim().slice(0, 40),
          tier,
          address: address.trim().slice(0, 300),
          shippingNote: shippingNote.trim().slice(0, 300),
          debtVnd: Math.max(0, Math.round(Number(debtVnd) || 0)),
          note: note.trim().slice(0, 1000),
        },
        initial?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cus-modal-title">
      <form className="modal-panel" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <h2 id="cus-modal-title" className="modal-title">
              {initial ? 'Cập Nhật Hồ Sơ Đối Tác' : 'Thêm Khách Sỉ / Khách Lẻ / Điểm Mua Ngoại'}
            </h2>
            <p className="modal-subtitle">
              Lưu thông tin khách sỉ giá giao, nhà xe gửi hàng và theo dõi công nợ
            </p>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid-3">
            <div style={{ gridColumn: 'span 2' }}>
              <label htmlFor="cus-name" className="field-label">
                Tên khách hàng / Đại lý / Điểm mua *
              </label>
              <input
                id="cus-name"
                className="input"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="cus-tier" className="field-label">
                Phân nhóm
              </label>
              <select
                id="cus-tier"
                className="input"
                value={tier}
                onChange={(e) => setTier(e.target.value as CustomerTier)}
              >
                {(Object.keys(CUSTOMER_TIER_META) as CustomerTier[]).map((t) => (
                  <option key={t} value={t}>
                    {CUSTOMER_TIER_META[t].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div>
              <label htmlFor="cus-phone" className="field-label">
                Số điện thoại / Zalo / Line / KakaoTalk
              </label>
              <input
                id="cus-phone"
                className="input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="cus-debt" className="field-label">
                Công nợ hiện tại (VNĐ)
              </label>
              <input
                id="cus-debt"
                type="number"
                min={0}
                className="input mono"
                value={debtVnd}
                onChange={(e) => setDebtVnd(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="cus-addr" className="field-label">
              Địa chỉ giao hàng
            </label>
            <input
              id="cus-addr"
              className="input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="cus-ship" className="field-label">
              Tuyến chành xe / Đơn vị vận chuyển quen thuộc
            </label>
            <input
              id="cus-ship"
              className="input"
              placeholder="VD: Gửi ViettelPost / GHTK / Ship nội thành..."
              value={shippingNote}
              onChange={(e) => setShippingNote(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="cus-note" className="field-label">
              Ghi chú chiết khấu / công nợ
            </label>
            <textarea
              id="cus-note"
              rows={2}
              className="input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu hồ sơ đối tác'}
          </button>
        </div>
      </form>
    </div>
  );
};
