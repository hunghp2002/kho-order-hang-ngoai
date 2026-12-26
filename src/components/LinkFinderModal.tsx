import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Facebook,
  Globe2,
  Languages,
  MapPin,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import type { CountryCode, Product } from '../types';
import { COUNTRY_SHORT_LABELS } from '../types';
import {
  buildMarketplaceSearchLinks,
  getTranslateHelperUrl,
  suggestNativeKeyword,
} from '../utils/sourcing';
import { ImageUploader } from './ImageUploader';

interface LinkFinderModalProps {
  product?: Product | null;
  onClose: () => void;
  onSaveToProduct?: (
    productId: string,
    updates: {
      imageUrl: string;
      sourceLink: string;
      fbLink: string;
      supplierName: string;
      nativeKeyword: string;
    }
  ) => Promise<void>;
  onCreateNewWithFoundInfo?: (prefill: {
    name: string;
    originCountry: CountryCode;
    nativeKeyword: string;
    sourceLink: string;
    fbLink: string;
    supplierName: string;
    imageUrl: string;
  }) => void;
}

const FOCUS_MARKETS: CountryCode[] = ['TW', 'KR', 'TH', 'JP', 'CN', 'US'];

export const LinkFinderModal: React.FC<LinkFinderModalProps> = ({
  product,
  onClose,
  onSaveToProduct,
  onCreateNewWithFoundInfo,
}) => {
  const [country, setCountry] = useState<CountryCode>(product?.originCountry || 'TW');
  const [vietnameseName, setVietnameseName] = useState(product?.name || '');
  const [nativeKeyword, setNativeKeyword] = useState(
    product?.nativeKeyword ||
      suggestNativeKeyword(product?.name || '', product?.originCountry || 'TW').nativeKeyword
  );
  const [storeAddress, setStoreAddress] = useState(product?.supplierName || '');
  const [sourceLink, setSourceLink] = useState(product?.sourceLink || '');
  const [fbLink, setFbLink] = useState(product?.fbLink || '');
  const [imageUrl, setImageUrl] = useState(product?.imageUrl || '');
  const [copiedKw, setCopiedKw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!vietnameseName.trim()) return;
    const auto = suggestNativeKeyword(vietnameseName, country);
    if (!product?.nativeKeyword || auto.nativeKeyword !== vietnameseName.trim()) {
      setNativeKeyword(auto.nativeKeyword);
    }
  }, [vietnameseName, country, product?.nativeKeyword]);

  const marketplaceOptions = useMemo(
    () =>
      buildMarketplaceSearchLinks({
        query: nativeKeyword || vietnameseName,
        vietnameseName: vietnameseName || nativeKeyword,
        country,
        storeAddress,
      }),
    [nativeKeyword, vietnameseName, country, storeAddress]
  );

  const handleCopyKeyword = async () => {
    if (!nativeKeyword) return;
    try {
      await navigator.clipboard.writeText(nativeKeyword);
      setCopiedKw(true);
      setTimeout(() => setCopiedKw(false), 1800);
    } catch {
      // Clipboard API restricted
    }
  };

  const handleSave = async () => {
    if (product && onSaveToProduct) {
      setSaving(true);
      setErr('');
      try {
        await onSaveToProduct(product.id, {
          imageUrl,
          sourceLink: sourceLink.trim().slice(0, 1000),
          fbLink: fbLink.trim().slice(0, 1000),
          supplierName: storeAddress.trim().slice(0, 300),
          nativeKeyword: nativeKeyword.trim().slice(0, 200),
        });
        onClose();
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Không thể lưu link mua & ảnh.');
      } finally {
        setSaving(false);
      }
    } else if (onCreateNewWithFoundInfo) {
      onCreateNewWithFoundInfo({
        name: vietnameseName.trim() || nativeKeyword.trim(),
        originCountry: country,
        nativeKeyword: nativeKeyword.trim(),
        sourceLink: sourceLink.trim(),
        fbLink: fbLink.trim(),
        supplierName: storeAddress.trim(),
        imageUrl,
      });
      onClose();
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-finder-title"
    >
      <div className="modal-panel modal-xl">
        <div className="modal-header">
          <div>
            <h2 id="link-finder-title" className="modal-title">
              {product
                ? `Tìm Link Mua & Thêm Ảnh Kho — [${product.sku}] ${product.name}`
                : 'Trợ Lý Tìm Link Mua Hàng (Shopee Đài • Coupang Hàn • Shopee Thái)'}
            </h2>
            <p className="modal-subtitle">
              Tự động chuyển sang từ khóa bản địa (Trung Phồn Thể / Hàn / Thái) để tìm đúng link sản phẩm trên Shopee, Coupang, Olive Young & dán ảnh vào kho trong vài giây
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

          {/* Market Selector Pills */}
          <div>
            <span className="field-label">1. Chọn thị trường nguồn hàng cần tìm</span>
            <div className="status-chip-group">
              {FOCUS_MARKETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`choice-chip tone-info ${country === c ? 'is-selected' : ''}`}
                  onClick={() => {
                    setCountry(c);
                    if (vietnameseName.trim()) {
                      setNativeKeyword(suggestNativeKeyword(vietnameseName, c).nativeKeyword);
                    }
                  }}
                >
                  {COUNTRY_SHORT_LABELS[c]}
                </button>
              ))}
            </div>
          </div>

          {/* Vietnamese Name -> Native Search Keyword */}
          <div className="form-grid-2">
            <div>
              <label htmlFor="lf-vn-name" className="field-label">
                Tên sản phẩm tiếng Việt
              </label>
              <input
                id="lf-vn-name"
                className="input"
                placeholder="VD: Chiate dứa, Trà 913 Tenren, Serum Torriden, Dầu hít Hong Thai..."
                value={vietnameseName}
                onChange={(e) => setVietnameseName(e.target.value)}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="lf-native-kw" className="field-label">
                  Từ khóa bản địa gợi ý ({country === 'TW' ? '繁體中文 Đài' : country === 'KR' ? '한국어 Hàn' : country === 'TH' ? 'ภาษาไทย Thái' : 'Quốc tế'})
                </label>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn-ghost-xs"
                    onClick={() => void handleCopyKeyword()}
                  >
                    {copiedKw ? <Check size={12} /> : <Copy size={12} />}
                    {copiedKw ? 'Đã copy' : 'Copy từ khóa'}
                  </button>
                  <a
                    href={getTranslateHelperUrl(vietnameseName || nativeKeyword, country)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-ghost-xs"
                  >
                    <Languages size={12} /> Dịch thêm
                  </a>
                </div>
              </div>
              <input
                id="lf-native-kw"
                className="input"
                placeholder="Từ khóa tìm trên Shopee TW / Coupang / Shopee TH..."
                value={nativeKeyword}
                onChange={(e) => setNativeKeyword(e.target.value)}
              />
            </div>
          </div>

          {/* Marketplace Launch Cards */}
          <div>
            <span className="field-label">
              2. Bấm mở sàn để lấy link mua & copy ảnh sản phẩm (mở trong tab mới)
            </span>
            <div className="sourcing-grid">
              {marketplaceOptions.map((opt) => (
                <a
                  key={opt.id}
                  href={opt.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`sourcing-card ${opt.isPrimary ? 'is-primary' : ''}`}
                >
                  <div className="sourcing-card-top">
                    <span className="badge badge-info">{opt.badge}</span>
                    <ExternalLink size={14} />
                  </div>
                  <div className="sourcing-card-title">{opt.name}</div>
                  <div className="sourcing-card-desc">{opt.description}</div>
                </a>
              ))}

              {fbLink && (
                <a
                  href={fbLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sourcing-card"
                >
                  <div className="sourcing-card-top">
                    <span className="badge badge-neutral">
                      <Facebook size={11} /> Bài đăng FB gốc
                    </span>
                    <ExternalLink size={14} />
                  </div>
                  <div className="sourcing-card-title">Mở bài đăng Facebook gom hàng của bạn</div>
                  <div className="sourcing-card-desc">
                    Mở lại ảnh bạn đã đăng trên Facebook để chuột phải Copy ảnh → bấm Ctrl+V dán vào ô bên dưới
                  </div>
                </a>
              )}
            </div>
          </div>

          {/* Save Found Link & Paste Product Image right here */}
          <div className="form-section-title">
            3. Dán Link Mua Tìm Được & Dán Ảnh (Ctrl+V) Để Lưu Vào Kho
          </div>
          <div className="form-grid-2">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div>
                <label htmlFor="lf-buy-link" className="field-label">
                  <ShoppingBag size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Link mua sản phẩm (Shopee TW `tw.shp.ee`, Coupang, Olive Young, Shopee TH...)
                </label>
                <input
                  id="lf-buy-link"
                  type="url"
                  className="input"
                  placeholder="Dán link mua hàng vừa tìm được (https://tw.shp.ee/... hoặc https://www.coupang.com/...)"
                  value={sourceLink}
                  onChange={(e) => setSourceLink(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="lf-store-addr" className="field-label">
                  <MapPin size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Địa chỉ cửa hàng / Điểm nhặt trực tiếp
                </label>
                <input
                  id="lf-store-addr"
                  className="input"
                  placeholder="VD: Costco Đài Bắc, PX Mart, Watsons Ximending, Olive Young Myeongdong..."
                  value={storeAddress}
                  onChange={(e) => setStoreAddress(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="lf-fb-link" className="field-label">
                  Link bài đăng Facebook gom order (nếu có)
                </label>
                <input
                  id="lf-fb-link"
                  type="url"
                  className="input"
                  placeholder="https://www.facebook.com/share/..."
                  value={fbLink}
                  onChange={(e) => setFbLink(e.target.value)}
                />
              </div>
            </div>

            <ImageUploader
              id="lf-img-upload"
              label="Ảnh sản phẩm lưu vào kho (Bấm vào khung dưới rồi nhấn Ctrl+V để dán ảnh vừa copy!)"
              hint="Mẹo nhanh: Chuột phải 'Sao chép hình ảnh' trên Shopee/Coupang/FB rồi nhấn Ctrl+V vào đây"
              value={imageUrl}
              onChange={setImageUrl}
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          {(product || onCreateNewWithFoundInfo) && (
            <button type="button" className="btn-primary" onClick={() => void handleSave()} disabled={saving}>
              {saving ? (
                'Đang lưu vào kho...'
              ) : product ? (
                <>
                  <Check size={16} /> Lưu Ảnh & Link Mua Vào [{product.sku}]
                </>
              ) : (
                <>
                  <Globe2 size={16} /> Tạo Mặt Hàng Mới Với Thông Tin Này
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
