import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { ExportOptions, ImageMetadata } from '../types/editor';

interface ExportModalProps {
  isOpen: boolean;
  imageMeta: ImageMetadata | null;
  isExporting: boolean;
  onClose: () => void;
  onExport: (options: ExportOptions) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  imageMeta,
  isExporting,
  onClose,
  onExport,
}) => {
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [quality, setQuality] = useState(92);
  const [scale, setScale] = useState<1 | 0.75 | 0.5>(1);

  if (!isOpen || !imageMeta) return null;

  const outW = Math.max(1, Math.round(imageMeta.width * scale));
  const outH = Math.max(1, Math.round(imageMeta.height * scale));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Export Photo</h3>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-group">
            <label>Format</label>
            <div className="segmented-row">
              <button
                type="button"
                className={`seg-btn ${format === 'image/jpeg' ? 'is-active' : ''}`}
                onClick={() => setFormat('image/jpeg')}
              >
                JPEG (Fast &amp; Compact)
              </button>
              <button
                type="button"
                className={`seg-btn ${format === 'image/png' ? 'is-active' : ''}`}
                onClick={() => setFormat('image/png')}
              >
                PNG (Lossless)
              </button>
            </div>
          </div>

          {format === 'image/jpeg' && (
            <div className="form-group">
              <div className="label-row">
                <label>JPEG Quality</label>
                <span className="mono-val">{quality}%</span>
              </div>
              <input
                type="range"
                min={65}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="native-range"
              />
            </div>
          )}

          <div className="form-group">
            <label>Resolution Scale</label>
            <div className="segmented-row">
              <button
                type="button"
                className={`seg-btn ${scale === 1 ? 'is-active' : ''}`}
                onClick={() => setScale(1)}
              >
                100% ({imageMeta.width}×{imageMeta.height})
              </button>
              <button
                type="button"
                className={`seg-btn ${scale === 0.75 ? 'is-active' : ''}`}
                onClick={() => setScale(0.75)}
              >
                75%
              </button>
              <button
                type="button"
                className={`seg-btn ${scale === 0.5 ? 'is-active' : ''}`}
                onClick={() => setScale(0.5)}
              >
                50%
              </button>
            </div>
            <p className="field-note">
              Output dimensions: <strong>{outW} × {outH} px</strong>
            </p>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isExporting}
            onClick={() =>
              onExport({
                format,
                quality: quality / 100,
                scale,
              })
            }
          >
            <Download size={15} />
            <span>{isExporting ? 'Rendering…' : 'Download Image'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
