import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Lock, Unlock } from 'lucide-react';
import { exportFullResolutionBlob, WebGLPhotoRenderer } from '../engine/webglRenderer';
import { AppMode, BatchPhotoItem, EditAdjustments, ExportOptions, ResampleMode, ScaleMode } from '../types/editor';
import {
  computeTargetDimensions,
  getScaleActionLabel,
  RESOLUTION_PRESETS,
} from '../utils/scaleOptions';
import { ModeSwitcher } from './ModeSwitcher';

interface ScalePageProps {
  activeItem: BatchPhotoItem | null;
  adjustments: EditAdjustments;
  onChangeMode: (mode: AppMode) => void;
}

export const ScalePage: React.FC<ScalePageProps> = ({
  activeItem,
  adjustments,
  onChangeMode,
}) => {
  const srcW = activeItem?.width ?? 1600;
  const srcH = activeItem?.height ?? 1200;

  const [scaleMode, setScaleMode] = useState<ScaleMode>('enhance');
  const [resampleMode, setResampleMode] = useState<ResampleMode>('bicubic');
  const [selectedPreset, setSelectedPreset] = useState<string>('2k');
  const [targetW, setTargetW] = useState<number>(() => computeTargetDimensions(srcW, srcH, 2048).width);
  const [targetH, setTargetH] = useState<number>(() => computeTargetDimensions(srcW, srcH, 2048).height);
  const [lockAspect, setLockAspect] = useState(true);
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [quality, setQuality] = useState(92);
  const [viewZoom, setViewZoom] = useState<'fit' | '100'>('fit');
  const [isExporting, setIsExporting] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem('mdeditor.sidebarWidth.v1'));
      if (Number.isFinite(raw) && raw >= 260 && raw <= 580) return raw;
    } catch {
      // ignore
    }
    return 360;
  });
  const dragSidebarRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });

  useEffect(() => {
    const preset = RESOLUTION_PRESETS.find((p) => p.id === selectedPreset);
    if (preset) {
      const dims = computeTargetDimensions(srcW, srcH, preset.longEdge);
      setTargetW(dims.width);
      setTargetH(dims.height);
    }
  }, [srcW, srcH]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      setStageSize({
        w: Math.max(100, el.clientWidth - 40),
        h: Math.max(100, el.clientHeight - 52),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Render live preview reflecting the chosen scale mode (Pure Resize shows soft un-enhanced scaling!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeItem) return;

    const previewCap = 2048;
    const pFactor = Math.min(1, previewCap / Math.max(targetW, targetH, 1));
    const pw = Math.max(16, Math.round(targetW * pFactor));
    const ph = Math.max(16, Math.round(targetH * pFactor));

    canvas.width = pw;
    canvas.height = ph;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Render graded native preview first into an offscreen WebGL canvas
    const glCanvas = document.createElement('canvas');
    const glCap = Math.min(srcW, srcH) > 2048 ? 2048 / Math.max(srcW, srcH) : 1;
    const gw = Math.max(1, Math.round(srcW * glCap));
    const gh = Math.max(1, Math.round(srcH * glCap));
    glCanvas.width = gw;
    glCanvas.height = gh;

    try {
      const renderer = new WebGLPhotoRenderer(glCanvas);
      const isUpscale = targetW * targetH > srcW * srcH;
      const effAdj: EditAdjustments =
        scaleMode === 'enhance' && isUpscale && resampleMode === 'crisp'
          ? {
              ...adjustments,
              sharpen: Math.min(100, adjustments.sharpen + 22),
              detail: Math.min(100, adjustments.detail + 12),
            }
          : adjustments;
      renderer.setImage(activeItem.element, srcW, srcH);
      renderer.render(effAdj, { bypass: false, splitX: 0, targetWidth: gw, targetHeight: gh });
      renderer.dispose();

      const smoothingQuality: ImageSmoothingQuality =
        resampleMode === 'bilinear' ? 'low' : resampleMode === 'smooth' ? 'medium' : 'high';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = smoothingQuality;
      ctx.drawImage(glCanvas, 0, 0, pw, ph);
    } catch {
      const smoothingQuality: ImageSmoothingQuality =
        resampleMode === 'bilinear' ? 'low' : resampleMode === 'smooth' ? 'medium' : 'high';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = smoothingQuality;
      ctx.drawImage(activeItem.element, 0, 0, pw, ph);
    }
  }, [activeItem, adjustments, resampleMode, scaleMode, srcH, srcW, targetH, targetW]);

  const aspectRatio = targetW / Math.max(1, targetH);
  const previewCssSize = useMemo(() => {
    if (viewZoom === '100') {
      return { width: targetW, height: targetH };
    }
    const fitW = stageSize.w;
    const fitH = stageSize.h;
    if (fitW / fitH > aspectRatio) {
      return { width: Math.round(fitH * aspectRatio), height: Math.round(fitH) };
    }
    return { width: Math.round(fitW), height: Math.round(fitW / aspectRatio) };
  }, [aspectRatio, stageSize.h, stageSize.w, targetH, targetW, viewZoom]);

  const actionLabel = getScaleActionLabel(srcW, srcH, targetW, targetH, scaleMode);
  const megapixels = ((targetW * targetH) / 1_000_000).toFixed(2);

  const handleSelectPreset = (id: string, longEdge: number) => {
    setSelectedPreset(id);
    const dims = computeTargetDimensions(srcW, srcH, longEdge);
    setTargetW(dims.width);
    setTargetH(dims.height);
  };

  const handleWidthChange = (raw: string) => {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 16) return;
    const w = Math.min(8192, Math.round(n));
    setSelectedPreset('custom');
    setTargetW(w);
    if (lockAspect) {
      setTargetH(Math.max(16, Math.min(8192, Math.round(w * (srcH / Math.max(1, srcW))))));
    }
  };

  const handleHeightChange = (raw: string) => {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 16) return;
    const h = Math.min(8192, Math.round(n));
    setSelectedPreset('custom');
    setTargetH(h);
    if (lockAspect) {
      setTargetW(Math.max(16, Math.min(8192, Math.round(h * (srcW / Math.max(1, srcH))))));
    }
  };

  const handleSidebarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragSidebarRef.current = { startX: e.clientX, startWidth: sidebarWidth };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSidebarPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragSidebarRef.current) return;
    const dx = dragSidebarRef.current.startX - e.clientX;
    const maxW = Math.min(580, Math.round(window.innerWidth * 0.56));
    setSidebarWidth(Math.min(maxW, Math.max(260, Math.round(dragSidebarRef.current.startWidth + dx))));
  };

  const handleSidebarPointerUp = () => {
    if (!dragSidebarRef.current) return;
    dragSidebarRef.current = null;
    try {
      localStorage.setItem('mdeditor.sidebarWidth.v1', String(sidebarWidth));
    } catch {
      // ignore
    }
  };

  const handleExport = async () => {
    if (!activeItem) return;
    setIsExporting(true);
    try {
      const opts: ExportOptions = {
        format,
        quality: quality / 100,
        scale: targetW / Math.max(1, srcW),
        targetWidth: targetW,
        targetHeight: targetH,
        scaleMode,
        resampleMode,
      };
      const blob = await exportFullResolutionBlob(activeItem.element, srcW, srcH, adjustments, opts);
      const ext = format === 'image/png' ? 'png' : 'jpg';
      const baseName = activeItem.name.replace(/\.[^/.]+$/, '');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseName}-${actionLabel.toLowerCase()}-${targetW}x${targetH}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        width: '100vw',
        background: '#0a0c10',
        color: '#e8ecf2',
        overflow: 'hidden',
      }}
    >
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <img src="/icons/favicon.png" alt="MD Editor" className="brand-icon" />
            <span className="brand-name">MD EDITOR</span>
            <ModeSwitcher mode="scale" onChangeMode={onChangeMode} />
          </div>
          {activeItem && (
            <div className="image-pill hide-xl">
              <span className="image-pill-name">{activeItem.name}</span>
              <span className="image-pill-dims">
                {srcW}×{srcH} → {targetW}×{targetH}
              </span>
            </div>
          )}
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-primary"
            style={{ borderRadius: 0 }}
            disabled={!activeItem || isExporting}
            onClick={() => void handleExport()}
          >
            <Download size={14} />
            <span>
              {isExporting ? 'RENDERING…' : `${actionLabel} & EXPORT`}
            </span>
          </button>
        </div>
      </header>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* Left preview stage */}
        <div
          ref={stageRef}
          style={{
            position: 'relative',
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: 'flex',
            alignItems: viewZoom === 'fit' ? 'center' : 'flex-start',
            justifyContent: viewZoom === 'fit' ? 'center' : 'flex-start',
            padding: '20px',
            backgroundColor: '#07090d',
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            overflow: viewZoom === 'fit' ? 'hidden' : 'auto',
          }}
        >
          {activeItem ? (
            <canvas
              ref={canvasRef}
              style={{
                width: `${previewCssSize.width}px`,
                height: `${previewCssSize.height}px`,
                flexShrink: 0,
                borderRadius: 0,
                border: '1px solid rgba(255,255,255,0.1)',
                boxShadow: '0 12px 40px rgba(0,0,0,0.65)',
              }}
            />
          ) : (
            <p style={{ opacity: 0.6 }}>Load an image in EDIT mode first.</p>
          )}

          <div
            style={{
              position: 'absolute',
              right: 16,
              bottom: 14,
              display: 'inline-flex',
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(10,13,18,0.9)',
              padding: 2,
              gap: 2,
            }}
          >
            <button
              type="button"
              onClick={() => setViewZoom('fit')}
              style={{
                padding: '4px 10px',
                fontSize: '10px',
                fontFamily: '"Space Mono", monospace',
                border: 'none',
                borderRadius: 0,
                cursor: 'pointer',
                background: viewZoom === 'fit' ? '#49d3b0' : 'transparent',
                color: viewZoom === 'fit' ? '#071012' : '#cfd6e0',
                fontWeight: 700,
              }}
            >
              FIT
            </button>
            <button
              type="button"
              onClick={() => setViewZoom('100')}
              style={{
                padding: '4px 10px',
                fontSize: '10px',
                fontFamily: '"Space Mono", monospace',
                border: 'none',
                borderRadius: 0,
                cursor: 'pointer',
                background: viewZoom === '100' ? '#49d3b0' : 'transparent',
                color: viewZoom === '100' ? '#071012' : '#cfd6e0',
                fontWeight: 700,
              }}
            >
              100%
            </button>
          </div>
        </div>

        {/* Resizable sidebar divider */}
        <div
          onPointerDown={handleSidebarPointerDown}
          onPointerMove={handleSidebarPointerMove}
          onPointerUp={handleSidebarPointerUp}
          onPointerCancel={handleSidebarPointerUp}
          title="Drag to resize sidebar"
          style={{
            width: 6,
            flex: '0 0 6px',
            cursor: 'col-resize',
            background: '#0f131a',
            borderLeft: '1px solid rgba(255,255,255,0.08)',
            touchAction: 'none',
          }}
        />

        {/* Right sidebar */}
        <aside
          style={{
            width: `${sidebarWidth}px`,
            flex: `0 0 ${sidebarWidth}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            padding: '16px',
            background: '#0f131a',
            overflowY: 'auto',
            overflowX: 'hidden',
            boxSizing: 'border-box',
          }}
        >
          {/* Mode */}
          <div>
            <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 6 }}>
              SCALING MODE
            </label>
            <div className="segmented-row">
              <button
                type="button"
                className={`seg-btn ${scaleMode === 'enhance' ? 'is-active' : ''}`}
                style={{ borderRadius: 0, fontSize: '10px' }}
                onClick={() => setScaleMode('enhance')}
              >
                Upscale / Downscale
              </button>
              <button
                type="button"
                className={`seg-btn ${scaleMode === 'pure-resize' ? 'is-active' : ''}`}
                style={{ borderRadius: 0, fontSize: '10px' }}
                onClick={() => setScaleMode('pure-resize')}
              >
                Pure Resize
              </button>
            </div>
            <p style={{ fontSize: '10px', opacity: 0.58, marginTop: 6, lineHeight: 1.4 }}>
              {scaleMode === 'enhance'
                ? 'Enhanced local upscaling/downscaling with edge & detail crispness (runs offline in browser, no cloud AI wait).'
                : 'Pure canvas resize without sharpening—keeps native softness for authentic 2003 visual style on larger displays.'}
            </p>
          </div>

          <div>
            <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 6 }}>
              INTERPOLATION / RESAMPLE
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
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

          {/* Resolution Presets */}
          <div>
            <div className="label-row" style={{ marginBottom: 6 }}>
              <label style={{ fontSize: '10px', opacity: 0.7 }}>TARGET RESOLUTION</label>
              <span
                className="mono-val"
                style={{
                  fontSize: '10px',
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
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
              {RESOLUTION_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`seg-btn ${selectedPreset === p.id ? 'is-active' : ''}`}
                  style={{
                    borderRadius: 0,
                    padding: '7px 2px',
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
          </div>

          {/* Custom W x H */}
          <div>
            <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 6 }}>
              CUSTOM DIMENSIONS (PX)
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: '9px', opacity: 0.6, marginBottom: 3 }}>
                  WIDTH
                </span>
                <input
                  type="number"
                  min={16}
                  max={8192}
                  value={targetW}
                  onChange={(e) => handleWidthChange(e.target.value)}
                  className="text-input"
                  style={{ width: '100%', padding: '6px 8px', fontSize: '12px', borderRadius: 0 }}
                />
              </div>
              <button
                type="button"
                className={`btn btn-ghost ${lockAspect ? 'is-active' : ''}`}
                style={{ marginTop: 15, padding: 6, borderRadius: 0 }}
                onClick={() => setLockAspect((v) => !v)}
                title="Lock aspect ratio"
              >
                {lockAspect ? <Lock size={13} /> : <Unlock size={13} />}
              </button>
              <div style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: '9px', opacity: 0.6, marginBottom: 3 }}>
                  HEIGHT
                </span>
                <input
                  type="number"
                  min={16}
                  max={8192}
                  value={targetH}
                  onChange={(e) => handleHeightChange(e.target.value)}
                  className="text-input"
                  style={{ width: '100%', padding: '6px 8px', fontSize: '12px', borderRadius: 0 }}
                />
              </div>
            </div>
            <p className="field-note" style={{ marginTop: 8 }}>
              Source: <strong>{srcW} × {srcH}</strong> → Output:{' '}
              <strong>
                {targetW} × {targetH}
              </strong>{' '}
              ({megapixels} MP)
            </p>
          </div>

          {/* Output Format */}
          <div style={{ paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 6 }}>
              OUTPUT FORMAT
            </label>
            <div className="segmented-row">
              <button
                type="button"
                className={`seg-btn ${format === 'image/jpeg' ? 'is-active' : ''}`}
                style={{ borderRadius: 0 }}
                onClick={() => setFormat('image/jpeg')}
              >
                JPEG
              </button>
              <button
                type="button"
                className={`seg-btn ${format === 'image/png' ? 'is-active' : ''}`}
                style={{ borderRadius: 0 }}
                onClick={() => setFormat('image/png')}
              >
                PNG
              </button>
            </div>
            {format === 'image/jpeg' && (
              <div style={{ marginTop: 10 }}>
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
          </div>
        </aside>
      </div>
    </div>
  );
};
