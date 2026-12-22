import React, { useEffect, useState } from 'react';
import { Archive, Download, Lock, Unlock, X } from 'lucide-react';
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

const SCALE_PRESETS = [
  { label: '0.25×', value: 0.25 },
  { label: '0.5×', value: 0.5 },
  { label: '0.75×', value: 0.75 },
  { label: '1×', value: 1 },
  { label: '1.5×', value: 1.5 },
  { label: '2×', value: 2 },
  { label: '3×', value: 3 },
  { label: '4×', value: 4 },
];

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
  const [scale, setScale] = useState<number>(1);
  const [resampleMode, setResampleMode] = useState<'smooth' | 'crisp'>('crisp');
  const [lockAspect, setLockAspect] = useState(true);
  const [mode, setMode] = useState<'single' | 'zip'>('single');

  useEffect(() => {
    if (isOpen) {
      setMode(selectedBatchCount > 1 ? 'zip' : 'single');
    }
  }, [isOpen, selectedBatchCount]);

  if (!isOpen || !imageMeta) return null;

  const rawW = Math.max(1, Math.round(imageMeta.width * scale));
  const rawH = Math.max(1, Math.round(imageMeta.height * scale));
  const clamped = Math.max(rawW, rawH) > 8192;
  const clampFactor = Math.min(1, 8192 / Math.max(rawW, rawH));
  const outW = Math.max(1, Math.round(rawW * clampFactor));
  const outH = Math.max(1, Math.round(rawH * clampFactor));
  const megapixels = ((outW * outH) / 1_000_000).toFixed(1);
  const isUpscale = scale > 1.01;
  const isDownscale = scale < 0.99;

  const handleWidthInput = (val: string) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return;
    const nextScale = Math.min(4, Math.max(0.1, n / imageMeta.width));
    if (lockAspect) {
      setScale(nextScale);
    } else {
      setScale(nextScale);
    }
  };

  const handleHeightInput = (val: string) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return;
    const nextScale = Math.min(4, Math.max(0.1, n / imageMeta.height));
    setScale(nextScale);
  };

  const options: ExportOptions = {
    format,
    quality: quality / 100,
    scale,
    resampleMode,
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Export & Scale</h3>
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
            <div className="label-row">
              <label>
                Upscaler / Downscaler{' '}
                <span style={{ color: isUpscale ? '#49d3b0' : isDownscale ? '#f5b961' : undefined, fontSize: '10px', marginLeft: 6 }}>
                  {isUpscale ? 'UPSCALE' : isDownscale ? 'DOWNSCALE' : 'ORIGINAL'}
                </span>
              </label>
              <span className="mono-val">{Math.round(scale * 100)}%</span>
            </div>

            <div className="segmented-row" style={{ flexWrap: 'wrap', gap: '4px' }}>
              {SCALE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={`seg-btn ${Math.abs(scale - p.value) < 0.01 ? 'is-active' : ''}`}
                  style={{ flex: '1 1 22%', padding: '6px 4px', fontSize: '11px' }}
                  onClick={() => setScale(p.value)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px' }}>
              <div style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: '10px', opacity: 0.65, marginBottom: '3px' }}>WIDTH (PX)</span>
                <input
                  type="number"
                  min={16}
                  max={8192}
                  value={outW}
                  onChange={(e) => handleWidthInput(e.target.value)}
                  className="text-input"
                  style={{ width: '100%', padding: '6px 8px', fontSize: '12px' }}
                />
              </div>
              <button
                type="button"
                className={`btn btn-ghost ${lockAspect ? 'is-active' : ''}`}
                style={{ marginTop: '16px', padding: '6px' }}
                onClick={() => setLockAspect((v) => !v)}
                title="Aspect ratio lock"
              >
                {lockAspect ? <Lock size={13} /> : <Unlock size={13} />}
              </button>
              <div style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: '10px', opacity: 0.65, marginBottom: '3px' }}>HEIGHT (PX)</span>
                <input
                  type="number"
                  min={16}
                  max={8192}
                  value={outH}
                  onChange={(e) => handleHeightInput(e.target.value)}
                  className="text-input"
                  style={{ width: '100%', padding: '6px 8px', fontSize: '12px' }}
                />
              </div>
            </div>

            {isUpscale && (
              <div style={{ marginTop: '10px' }}>
                <span style={{ display: 'block', fontSize: '10px', opacity: 0.7, marginBottom: '4px' }}>
                  UPSCALE MODE
                </span>
                <div className="segmented-row">
                  <button
                    type="button"
                    className={`seg-btn ${resampleMode === 'crisp' ? 'is-active' : ''}`}
                    onClick={() => setResampleMode('crisp')}
                  >
                    Crisp (Edge Enhance)
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${resampleMode === 'smooth' ? 'is-active' : ''}`}
                    onClick={() => setResampleMode('smooth')}
                  >
                    Smooth (Soft)
                  </button>
                </div>
              </div>
            )}

            <p className="field-note">
              {mode === 'zip'
                ? `Exports ${selectedBatchCount} photos scaled to ${Math.round(scale * 100)}%.`
                : (
                  <>
                    Output: <strong>{outW} × {outH} px</strong> ({megapixels} MP)
                    {clamped && <span style={{ color: '#f5b961' }}> · capped at 8192px</span>}
                  </>
                )}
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
                  : isUpscale
                    ? `Upscale & Download`
                    : isDownscale
                      ? `Downscale & Download`
                      : 'Download Image'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
