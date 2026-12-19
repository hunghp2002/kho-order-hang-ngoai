import React, { useRef, useState } from 'react';
import { Camera, ClipboardPaste, ImagePlus, Link2, Trash2, ZoomIn } from 'lucide-react';
import { compressImageToDataUrl } from '../utils/warehouse';

interface ImageUploaderProps {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (newUrl: string) => void;
  onPreview?: (url: string, title: string) => void;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({
  id,
  label,
  hint,
  value,
  onChange,
  onPreview,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showUrlBox, setShowUrlBox] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [dragging, setDragging] = useState(false);

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      onChange(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tải ảnh lên.');
    } finally {
      setBusy(false);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        await handleFile(file);
        return;
      }
    }
  };

  const applyExternalUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://') && !trimmed.startsWith('data:image/')) {
      setError('Link ảnh phải bắt đầu bằng https:// hoặc http://');
      return;
    }
    setError('');
    onChange(trimmed);
    setUrlDraft('');
    setShowUrlBox(false);
  };

  return (
    <div className="img-uploader" onPaste={handlePaste}>
      <div className="img-uploader-head">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        <div className="img-uploader-actions">
          <button
            type="button"
            className="btn-ghost-xs"
            onClick={() => setShowUrlBox((v) => !v)}
            title="Dán link ảnh từ web"
          >
            <Link2 size={13} /> Dán link
          </button>
          {value && (
            <button
              type="button"
              className="btn-ghost-xs text-danger"
              onClick={() => onChange('')}
              title="Xóa ảnh"
            >
              <Trash2 size={13} /> Xóa
            </button>
          )}
        </div>
      </div>

      {showUrlBox && (
        <div className="img-url-bar">
          <input
            type="url"
            className="input-sm"
            placeholder="https://... (link ảnh sản phẩm 1688, Taobao, web...)"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
          />
          <button type="button" className="btn-secondary btn-sm" onClick={applyExternalUrl}>
            Áp dụng
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        id={id}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          void handleFile(f);
          e.target.value = '';
        }}
      />

      {value ? (
        <div className="img-preview-box">
          <img src={value} alt={label} className="img-preview-thumb" />
          <div className="img-preview-overlay">
            {onPreview && (
              <button
                type="button"
                className="btn-overlay"
                onClick={() => onPreview(value, label)}
              >
                <ZoomIn size={14} /> Phóng to
              </button>
            )}
            <button
              type="button"
              className="btn-overlay"
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera size={14} /> Đổi ảnh khác
            </button>
          </div>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="button"
          aria-label={label}
          className={`img-dropzone ${dragging ? 'is-dragging' : ''}`}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            void handleFile(f);
          }}
        >
          <ImagePlus size={22} className="img-dropzone-icon" />
          <div className="img-dropzone-title">
            {busy ? 'Đang nén & tối ưu ảnh...' : 'Bấm chọn ảnh / Chụp camera hoặc Kéo thả'}
          </div>
          <div className="img-dropzone-sub">
            <ClipboardPaste size={12} /> {hint || 'Hỗ trợ bấm vào khung rồi Ctrl+V dán ảnh từ Zalo/WeChat'}
          </div>
        </div>
      )}

      {error && (
        <div className="field-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
};
