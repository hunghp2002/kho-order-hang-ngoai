import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PackageCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ForeignOrder, ReconcileStatus } from '../types';
import { RECONCILE_STATUS_META } from '../types';
import { ImageUploader } from './ImageUploader';

interface ImageCompareModalProps {
  order: ForeignOrder;
  onClose: () => void;
  onSaveReconcile: (
    order: ForeignOrder,
    updates: {
      orderImage: string;
      arrivalImage: string;
      receivedQty: number;
      reconcileStatus: ReconcileStatus;
      reconcileNote: string;
      importNow: boolean;
    }
  ) => Promise<void>;
}

export const ImageCompareModal: React.FC<ImageCompareModalProps> = ({
  order,
  onClose,
  onSaveReconcile,
}) => {
  const [orderImage, setOrderImage] = useState(order.orderImage);
  const [arrivalImage, setArrivalImage] = useState(order.arrivalImage);
  const [receivedQty, setReceivedQty] = useState<number>(
    order.receivedQty > 0 ? order.receivedQty : order.quantity
  );
  const [reconcileStatus, setReconcileStatus] = useState<ReconcileStatus>(
    order.reconcileStatus === 'pending' && order.arrivalImage ? 'matched' : order.reconcileStatus
  );
  const [reconcileNote, setReconcileNote] = useState(order.reconcileNote);
  const [zoomed, setZoomed] = useState(false);
  const [saving, setSaving] = useState(false);

  const qtyDiff = receivedQty - order.quantity;

  const handleSubmit = async (importNow: boolean) => {
    setSaving(true);
    try {
      await onSaveReconcile(order, {
        orderImage,
        arrivalImage,
        receivedQty: Math.max(0, Math.floor(Number(receivedQty) || 0)),
        reconcileStatus,
        reconcileNote: reconcileNote.trim(),
        importNow,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="compare-modal-title">
      <div className="modal-panel modal-xl">
        <div className="modal-header">
          <div>
            <h2 id="compare-modal-title" className="modal-title">
              Đối Chiếu Hình Ảnh & Kiểm Hàng Kiện Về — {order.orderCode}
            </h2>
            <p className="modal-subtitle">
              Mặt hàng: <strong>{order.productName}</strong>{' '}
              {order.variantNote ? `(${order.variantNote})` : ''} • Khách: {order.customerName} •
              Tracking: <span className="mono">{order.trackingCode || 'Chưa cập nhật'}</span>
            </p>
          </div>
          <div className="header-inline-actions">
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => setZoomed((z) => !z)}
            >
              {zoomed ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
              {zoomed ? 'Thu nhỏ ảnh' : 'Phóng to soi chi tiết'}
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={onClose}
              aria-label="Đóng cửa sổ đối chiếu"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          <div className={`compare-split-grid ${zoomed ? 'is-zoomed' : ''}`}>
            <div className="compare-pane">
              <div className="compare-pane-badge">1. ẢNH MẪU KHÁCH ĐẶT / ẢNH WEB GỐC</div>
              <ImageUploader
                id="reconcile-order-img"
                label="Ảnh mẫu đặt hàng"
                hint="Tải lên hoặc Ctrl+V dán ảnh mẫu khách gửi đặt"
                value={orderImage}
                onChange={setOrderImage}
              />
            </div>

            <div className="compare-pane">
              <div className="compare-pane-badge is-arrival">
                2. ẢNH CHỤP THỰC TẾ HÀNG VỀ KHO (KHUI KIỆN / CÂN HÀNG)
              </div>
              <ImageUploader
                id="reconcile-arrival-img"
                label="Ảnh thực tế tại kho"
                hint="Chụp ảnh khui thùng / tem mã vận đơn hoặc Ctrl+V dán ảnh kho"
                value={arrivalImage}
                onChange={(url) => {
                  setArrivalImage(url);
                  if (url && reconcileStatus === 'pending') {
                    setReconcileStatus(qtyDiff < 0 ? 'shortage' : 'matched');
                  }
                }}
              />
            </div>
          </div>

          <div className="reconcile-form-card">
            <div className="form-grid-3">
              <div>
                <label className="field-label">Số lượng đặt mua</label>
                <div className="readonly-stat mono">{order.quantity}</div>
              </div>
              <div>
                <label htmlFor="reconcile-received-qty" className="field-label">
                  Số lượng thực đếm tại kho
                </label>
                <input
                  id="reconcile-received-qty"
                  type="number"
                  min={0}
                  max={1000000}
                  className="input mono"
                  value={receivedQty}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value) || 0);
                    setReceivedQty(val);
                    if (val < order.quantity) {
                      setReconcileStatus('shortage');
                    } else if (reconcileStatus === 'shortage') {
                      setReconcileStatus('matched');
                    }
                  }}
                />
              </div>
              <div>
                <label className="field-label">Chênh lệch kiểm đếm</label>
                <div
                  className={`readonly-stat mono ${
                    qtyDiff === 0 ? 'text-success' : qtyDiff < 0 ? 'text-danger' : 'text-warning'
                  }`}
                >
                  {qtyDiff === 0
                    ? 'Đủ hàng (0)'
                    : qtyDiff > 0
                    ? `Thừa +${qtyDiff}`
                    : `Thiếu ${qtyDiff}`}
                </div>
              </div>
            </div>

            <div className="reconcile-status-selector">
              <span className="field-label">Kết luận đối chiếu hình ảnh & chất lượng:</span>
              <div className="status-chip-group">
                {(Object.keys(RECONCILE_STATUS_META) as ReconcileStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`choice-chip tone-${RECONCILE_STATUS_META[st].tone} ${
                      reconcileStatus === st ? 'is-selected' : ''
                    }`}
                    onClick={() => setReconcileStatus(st)}
                  >
                    {st === 'matched' && <CheckCircle2 size={15} />}
                    {(st === 'shortage' || st === 'wrong_item') && <AlertTriangle size={15} />}
                    {RECONCILE_STATUS_META[st].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="reconcile-note-input" className="field-label">
                Biên bản ghi chú kiểm kho / Khiếu nại đầu ngoại (nếu lệch mẫu, vỡ hỏng, thiếu hàng)
              </label>
              <textarea
                id="reconcile-note-input"
                rows={2}
                maxLength={1000}
                className="input"
                placeholder="VD: Đã khui kiện #GZ-88, đúng mẫu màu kem, nguyên seal, cân thực tế 14.2kg..."
                value={reconcileNote}
                onChange={(e) => setReconcileNote(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void handleSubmit(false)}
            disabled={saving}
          >
            {saving ? 'Đang lưu...' : 'Lưu kết quả đối chiếu'}
          </button>
          {!order.importedToStock && receivedQty > 0 && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => void handleSubmit(true)}
              disabled={saving}
            >
              <PackageCheck size={16} />
              {saving ? 'Đang xử lý...' : `Duyệt & Cộng +${receivedQty} vào Tồn Kho`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
