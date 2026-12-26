import React, { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardPaste, FileSpreadsheet, Sparkles, X } from 'lucide-react';
import type { CountryCode } from '../types';
import { COUNTRY_SHORT_LABELS, PICKUP_STATUS_META } from '../types';
import { HANG_DAI_2612_RAW_TSV } from '../data/hangDai2612Data';
import { parseManualSheetTsv, type ParsedSheetRow } from '../utils/sourcing';
import { formatVnd } from '../utils/warehouse';

interface SheetImportModalProps {
  onClose: () => void;
  onImportRows: (params: {
    rows: ParsedSheetRow[];
    batchName: string;
    originCountry: CountryCode;
  }) => Promise<void>;
}

export const SheetImportModal: React.FC<SheetImportModalProps> = ({
  onClose,
  onImportRows,
}) => {
  const [mode, setMode] = useState<'hang_dai_2612' | 'custom_paste'>('hang_dai_2612');
  const [country, setCountry] = useState<CountryCode>('TW');
  const [batchName, setBatchName] = useState('Hàng Đài 26/12');
  const [skuPrefix, setSkuPrefix] = useState('TW2612');
  const [rawPaste, setRawPaste] = useState('');
  const [importing, setImporting] = useState(false);
  const [err, setErr] = useState('');

  const parsedRows = useMemo(() => {
    if (mode === 'hang_dai_2612') {
      return parseManualSheetTsv(HANG_DAI_2612_RAW_TSV, 'TW', 'TW2612');
    }
    return parseManualSheetTsv(rawPaste, country, skuPrefix.trim() || country);
  }, [mode, rawPaste, country, skuPrefix]);

  const handleConfirmImport = async () => {
    if (parsedRows.length === 0) {
      setErr('Chưa có dòng sản phẩm hợp lệ nào để nhập.');
      return;
    }
    setErr('');
    setImporting(true);
    try {
      await onImportRows({
        rows: parsedRows,
        batchName: mode === 'hang_dai_2612' ? 'Hàng Đài 26/12' : batchName.trim() || 'Đợt hàng mới',
        originCountry: mode === 'hang_dai_2612' ? 'TW' : country,
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi khi nhập bảng tính vào kho.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-import-title"
    >
      <div className="modal-panel modal-xl">
        <div className="modal-header">
          <div>
            <h2 id="sheet-import-title" className="modal-title">
              Nhập Kho Hiện Đại Từ Google Trang Tính (Hàng Đài • Hàng Hàn • Hàng Thái)
            </h2>
            <p className="modal-subtitle">
              Tự động tách Số lượng + Phân loại vị/hộp + Dấu gom đủ 👌, tách Giá bán lẻ & Giá giao sỉ, Địa chỉ cửa hàng, Link FB và Link Shopee/Coupang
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

          <div className="status-chip-group">
            <button
              type="button"
              className={`choice-chip tone-success ${mode === 'hang_dai_2612' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('hang_dai_2612');
                setCountry('TW');
                setBatchName('Hàng Đài 26/12');
              }}
            >
              <Sparkles size={15} /> Sheet "Hàng Đài 26/12" của bạn (55 mặt hàng có sẵn)
            </button>
            <button
              type="button"
              className={`choice-chip tone-info ${mode === 'custom_paste' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('custom_paste');
                setBatchName('Hàng Hàn Đợt Mới');
                setCountry('KR');
                setSkuPrefix('KR01');
              }}
            >
              <ClipboardPaste size={15} /> Copy & Dán từ Google Sheet khác (Đài / Hàn / Thái)
            </button>
          </div>

          {mode === 'custom_paste' && (
            <>
              <div className="form-grid-3">
                <div>
                  <label htmlFor="imp-country" className="field-label">
                    Thị trường đợt hàng
                  </label>
                  <select
                    id="imp-country"
                    className="input"
                    value={country}
                    onChange={(e) => {
                      const c = e.target.value as CountryCode;
                      setCountry(c);
                      setSkuPrefix(`${c}01`);
                    }}
                  >
                    {(['TW', 'KR', 'TH', 'JP', 'CN', 'US'] as CountryCode[]).map((c) => (
                      <option key={c} value={c}>
                        {COUNTRY_SHORT_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="imp-batch" className="field-label">
                    Tên đợt hàng / Chuyến bay
                  </label>
                  <input
                    id="imp-batch"
                    className="input"
                    placeholder="VD: Hàng Đài 05/01, Hàng Hàn Quốc..."
                    value={batchName}
                    onChange={(e) => setBatchName(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="imp-prefix" className="field-label">
                    Tiền tố mã SKU tự động
                  </label>
                  <input
                    id="imp-prefix"
                    className="input mono"
                    placeholder="TW0501, KR01, TH01..."
                    value={skuPrefix}
                    onChange={(e) => setSkuPrefix(e.target.value.toUpperCase())}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="imp-tsv" className="field-label">
                  Bôi đen các dòng trong Google Sheet (STT | Tên SP | Số lượng | Giá lẻ - giá sỉ | Địa chỉ | Link FB | Link Shopee/Coupang) rồi nhấn Ctrl+V dán vào đây:
                </label>
                <textarea
                  id="imp-tsv"
                  rows={5}
                  className="input mono"
                  placeholder={`1\tBánh dứa Chiate\t3(hộp 12c)\t390k-320sỉ\tChiate bakery\thttps://facebook.com/...\thttps://tw.shp.ee/...`}
                  value={rawPaste}
                  onChange={(e) => setRawPaste(e.target.value)}
                />
              </div>
            </>
          )}

          {/* Live Parsed Table Preview */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">
                  <FileSpreadsheet size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Xem trước dữ liệu chuẩn hóa ({parsedRows.length} mặt hàng)
                </h3>
                <p className="panel-subtitle">
                  Đã tự động nhận diện từ khóa tiếng bản địa để bạn bấm 1 nút là tìm được link Shopee TW / Coupang & thêm ảnh ngay sau khi nhập
                </p>
              </div>
            </div>

            <div className="table-scroll" style={{ maxHeight: 330 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mã</th>
                    <th>Tên sản phẩm & Phân loại</th>
                    <th className="num">Tổng SL</th>
                    <th className="num">Giá lẻ / Giá giao sỉ</th>
                    <th>Địa chỉ mua</th>
                    <th>Từ khóa sàn ngoại</th>
                    <th>Link có sẵn</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedRows.map((r) => (
                    <tr key={r.sku}>
                      <td className="mono" style={{ fontWeight: 700, color: '#0B6B58' }}>
                        {r.sku}
                      </td>
                      <td>
                        <div className="cell-title">{r.name}</div>
                        {r.variantBreakdown && (
                          <div className="cell-sub">{r.variantBreakdown}</div>
                        )}
                      </td>
                      <td className="num mono">
                        <strong>{r.stockQty}</strong> {r.unit}
                        <div>
                          <span
                            className={`badge badge-${PICKUP_STATUS_META[r.pickupStatus].tone}`}
                          >
                            {PICKUP_STATUS_META[r.pickupStatus].shortLabel}
                          </span>
                        </div>
                      </td>
                      <td className="num mono">
                        <div>Lẻ: {r.retailPrice > 0 ? formatVnd(r.retailPrice) : 'Chưa rõ'}</div>
                        <div className="text-success">
                          Sỉ: {r.wholesalePrice > 0 ? formatVnd(r.wholesalePrice) : '—'}
                        </div>
                      </td>
                      <td>
                        <div className="cell-sub" style={{ maxWidth: 180 }}>
                          {r.supplierName || '—'}
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-neutral">{r.nativeKeyword}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {r.sourceLink ? (
                            <span className="badge badge-success">✓ Link Shopee</span>
                          ) : (
                            <span className="badge badge-warning">Cần tìm link</span>
                          )}
                          {r.fbLink && <span className="badge badge-info">FB</span>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={importing}>
            Đóng
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={importing || parsedRows.length === 0}
            onClick={() => void handleConfirmImport()}
          >
            <CheckCircle2 size={16} />
            {importing
              ? `Đang đồng bộ ${parsedRows.length} mặt hàng vào kho...`
              : `Nhập tất cả ${parsedRows.length} mặt hàng vào Kho`}
          </button>
        </div>
      </div>
    </div>
  );
};
