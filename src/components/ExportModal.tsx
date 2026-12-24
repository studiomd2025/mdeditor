import React, { useEffect, useState } from 'react';
import { Archive, Download, Lock, Unlock, X } from 'lucide-react';
import { ExportOptions, ImageMetadata, ResampleMode, ScaleMode } from '../types/editor';
import {
  computeTargetDimensions,
  getScaleActionLabel,
  RESOLUTION_PRESETS,
} from '../utils/scaleOptions';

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
  const [scaleMode, setScaleMode] = useState<ScaleMode>('enhance');
  const [resampleMode, setResampleMode] = useState<ResampleMode>('bicubic');
  const [selectedPreset, setSelectedPreset] = useState<string>('orig');
  const [targetW, setTargetW] = useState(1600);
  const [targetH, setTargetH] = useState(1200);
  const [lockAspect, setLockAspect] = useState(true);
  const [mode, setMode] = useState<'single' | 'zip'>('single');

  useEffect(() => {
    if (isOpen && imageMeta) {
      setMode(selectedBatchCount > 1 ? 'zip' : 'single');
      setSelectedPreset('orig');
      setTargetW(imageMeta.width);
      setTargetH(imageMeta.height);
    }
  }, [isOpen, selectedBatchCount, imageMeta?.width, imageMeta?.height]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen || !imageMeta) return null;

  const srcW = imageMeta.width;
  const srcH = imageMeta.height;
  const actionLabel = getScaleActionLabel(srcW, srcH, targetW, targetH, scaleMode);
  const megapixels = ((targetW * targetH) / 1_000_000).toFixed(2);

  const handleSelectPreset = (id: string, longEdge: number) => {
    setSelectedPreset(id);
    const dims = computeTargetDimensions(srcW, srcH, longEdge);
    setTargetW(dims.width);
    setTargetH(dims.height);
  };

  const handleWidthInput = (val: string) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 16) return;
    const w = Math.min(8192, Math.round(n));
    setSelectedPreset('custom');
    setTargetW(w);
    if (lockAspect) {
      setTargetH(Math.max(16, Math.min(8192, Math.round(w * (srcH / Math.max(1, srcW))))));
    }
  };

  const handleHeightInput = (val: string) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 16) return;
    const h = Math.min(8192, Math.round(n));
    setSelectedPreset('custom');
    setTargetH(h);
    if (lockAspect) {
      setTargetW(Math.max(16, Math.min(8192, Math.round(h * (srcW / Math.max(1, srcH))))));
    }
  };

  const options: ExportOptions = {
    format,
    quality: quality / 100,
    scale: targetW / Math.max(1, srcW),
    targetWidth: mode === 'single' ? targetW : undefined,
    targetHeight: mode === 'single' ? targetH : undefined,
    scaleMode,
    resampleMode,
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ borderRadius: 0 }} onClick={(e) => e.stopPropagation()}>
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
                  style={{ borderRadius: 0 }}
                  onClick={() => setMode('zip')}
                >
                  Batch ZIP ({selectedBatchCount} photos)
                </button>
                <button
                  type="button"
                  className={`seg-btn ${mode === 'single' ? 'is-active' : ''}`}
                  style={{ borderRadius: 0 }}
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
                style={{ borderRadius: 0 }}
                onClick={() => setFormat('image/jpeg')}
              >
                JPEG (Compact)
              </button>
              <button
                type="button"
                className={`seg-btn ${format === 'image/png' ? 'is-active' : ''}`}
                style={{ borderRadius: 0 }}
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
            <label>Scaling Mode</label>
            <div className="segmented-row">
              <button
                type="button"
                className={`seg-btn ${scaleMode === 'enhance' ? 'is-active' : ''}`}
                style={{ borderRadius: 0, fontSize: '11px' }}
                onClick={() => setScaleMode('enhance')}
              >
                Upscale / Downscale
              </button>
              <button
                type="button"
                className={`seg-btn ${scaleMode === 'pure-resize' ? 'is-active' : ''}`}
                style={{ borderRadius: 0, fontSize: '11px' }}
                onClick={() => setScaleMode('pure-resize')}
              >
                Pure Resize (2003 Style)
              </button>
            </div>
          </div>

          <div className="form-group">
            <div className="label-row">
              <label>Target Resolution</label>
              <span
                className="mono-val"
                style={{
                  color:
                    actionLabel === 'UPSCALE'
                      ? '#49d3b0'
                      : actionLabel === 'RESIZE'
                        ? '#f5b961'
                        : undefined,
                }}
              >
                {actionLabel}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '4px' }}>
              {RESOLUTION_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`seg-btn ${selectedPreset === p.id ? 'is-active' : ''}`}
                  style={{
                    borderRadius: 0,
                    padding: '6px 2px',
                    fontSize: '10px',
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  onClick={() => handleSelectPreset(p.id, p.longEdge)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px' }}>
              <div style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: '10px', opacity: 0.65, marginBottom: '3px' }}>
                  WIDTH (PX)
                </span>
                <input
                  type="number"
                  min={16}
                  max={8192}
                  value={targetW}
                  onChange={(e) => handleWidthInput(e.target.value)}
                  className="text-input"
                  style={{ width: '100%', padding: '6px 8px', fontSize: '12px', borderRadius: 0 }}
                />
              </div>
              <button
                type="button"
                className={`btn btn-ghost ${lockAspect ? 'is-active' : ''}`}
                style={{ marginTop: '16px', padding: '6px', borderRadius: 0 }}
                onClick={() => setLockAspect((v) => !v)}
                title="Aspect ratio lock"
              >
                {lockAspect ? <Lock size={13} /> : <Unlock size={13} />}
              </button>
              <div style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: '10px', opacity: 0.65, marginBottom: '3px' }}>
                  HEIGHT (PX)
                </span>
                <input
                  type="number"
                  min={16}
                  max={8192}
                  value={targetH}
                  onChange={(e) => handleHeightInput(e.target.value)}
                  className="text-input"
                  style={{ width: '100%', padding: '6px 8px', fontSize: '12px', borderRadius: 0 }}
                />
              </div>
            </div>

            <div style={{ marginTop: '10px' }}>
              <span style={{ display: 'block', fontSize: '10px', opacity: 0.7, marginBottom: '4px' }}>
                INTERPOLATION / RESAMPLE
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '4px' }}>
                {([
                  { id: 'bilinear', label: 'Bilinear' },
                  { id: 'bicubic', label: 'Bicubic' },
                  { id: 'crisp', label: 'Crisp' },
                  { id: 'smooth', label: 'Smooth' },
                ] as { id: ResampleMode; label: string }[]).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`seg-btn ${resampleMode === m.id ? 'is-active' : ''}`}
                    style={{ borderRadius: 0, fontSize: '10px', padding: '6px 2px', minWidth: 0 }}
                    onClick={() => setResampleMode(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="field-note">
              {mode === 'zip' ? (
                `Exports ${selectedBatchCount} photos using ${actionLabel.toLowerCase()} ratio.`
              ) : (
                <>
                  Output: <strong>{targetW} × {targetH} px</strong> ({megapixels} MP)
                </>
              )}
            </p>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" style={{ borderRadius: 0 }} onClick={onClose} disabled={isExporting}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ borderRadius: 0 }}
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
                  : `${actionLabel === 'ORIGINAL' ? 'Download' : actionLabel === 'UPSCALE' ? 'Upscale & Download' : actionLabel === 'DOWNSCALE' ? 'Downscale & Download' : 'Resize & Download'}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
