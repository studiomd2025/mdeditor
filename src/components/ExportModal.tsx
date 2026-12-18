import React, { useEffect, useState } from 'react';
import { Archive, Download, X } from 'lucide-react';
import { ExportOptions, ImageMetadata } from '../types/editor';

interface ExportModalProps {
  isOpen: boolean;
  imageMeta: ImageMetadata | null;
  selectedBatchCount: number;
  isExporting: boolean;
  exportProgress: { current: number; total: number } | null;
  onClose: () => void;
  onExportSingle: (options: ExportOptions) => void;
  onExportBatchZip: (options: ExportOptions) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  imageMeta,
  selectedBatchCount,
  isExporting,
  exportProgress,
  onClose,
  onExportSingle,
  onExportBatchZip,
}) => {
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [quality, setQuality] = useState(92);
  const [scale, setScale] = useState<1 | 0.75 | 0.5>(1);
  const [mode, setMode] = useState<'single' | 'zip'>('single');

  useEffect(() => {
    if (isOpen) {
      setMode(selectedBatchCount > 1 ? 'zip' : 'single');
    }
  }, [isOpen, selectedBatchCount]);

  if (!isOpen || !imageMeta) return null;

  const outW = Math.max(1, Math.round(imageMeta.width * scale));
  const outH = Math.max(1, Math.round(imageMeta.height * scale));

  const options: ExportOptions = {
    format,
    quality: quality / 100,
    scale,
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Export Output</h3>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {selectedBatchCount > 1 && (
            <div className="form-group">
              <label>Export Scope</label>
              <div className="segmented-row">
                <button
                  type="button"
                  className={`seg-btn ${mode === 'zip' ? 'is-active' : ''}`}
                  onClick={() => setMode('zip')}
                >
                  Batch ZIP ({selectedBatchCount} photos)
                </button>
                <button
                  type="button"
                  className={`seg-btn ${mode === 'single' ? 'is-active' : ''}`}
                  onClick={() => setMode('single')}
                >
                  Active Photo Only
                </button>
              </div>
            </div>
          )}

          <div className="form-group">
            <label>Format</label>
            <div className="segmented-row">
              <button
                type="button"
                className={`seg-btn ${format === 'image/jpeg' ? 'is-active' : ''}`}
                onClick={() => setFormat('image/jpeg')}
              >
                JPEG (Compact)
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
              {mode === 'zip'
                ? `Applies current grade & exports ${selectedBatchCount} full-resolution files at ${Math.round(scale * 100)}% scale.`
                : <>Active dimensions: <strong>{outW} × {outH} px</strong></>}
            </p>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={isExporting}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isExporting}
            onClick={() =>
              mode === 'zip' && selectedBatchCount > 1
                ? onExportBatchZip(options)
                : onExportSingle(options)
            }
          >
            {mode === 'zip' && selectedBatchCount > 1 ? <Archive size={14} /> : <Download size={14} />}
            <span>
              {isExporting
                ? exportProgress
                  ? `Rendering ${exportProgress.current}/${exportProgress.total}…`
                  : 'Rendering…'
                : mode === 'zip' && selectedBatchCount > 1
                  ? `Download ZIP (${selectedBatchCount})`
                  : 'Download Image'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
