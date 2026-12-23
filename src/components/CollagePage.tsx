import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CopyCheck,
  Download,
  Grid2x2,
  ImagePlus,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import {
  cloneSlotEffects,
  DEFAULT_SLOT_EFFECTS,
  hasActiveSlotEffects,
  hexToRgb,
  renderSlotWithEffects,
  rgbToHex,
  SlotEffects,
} from '../engine/slotEffects';
import { AppMode, BatchPhotoItem } from '../types/editor';
import { ModeSwitcher } from './ModeSwitcher';

interface CollagePageProps {
  batchItems: BatchPhotoItem[];
  onChangeMode: (mode: AppMode) => void;
}

type AspectId = '1:1' | '4:5' | '4:3' | '16:9' | '9:16';

interface CellRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SlotState {
  photoId: string | null;
  effects: SlotEffects;
  zoom: number;
  panX: number; // -50..50
  panY: number; // -50..50
}

const ASPECTS: { id: AspectId; label: string; ratio: number }[] = [
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
];

const BG_SWATCHES = ['#0a0c10', '#ffffff', '#1a1f28', '#f4f1ea', '#0e2424'];

const ColorInputField: React.FC<{
  label: string;
  value: string;
  onChange: (hex: string) => void;
}> = ({ label, value, onChange }) => {
  const [hexDraft, setHexDraft] = useState(value.toUpperCase());
  const rgb = hexToRgb(value);

  useEffect(() => {
    setHexDraft(value.toUpperCase());
  }, [value]);

  const handleHexChange = (raw: string) => {
    setHexDraft(raw.toUpperCase());
    const cleaned = raw.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      onChange(`#${cleaned.toLowerCase()}`);
    }
  };

  const handleRgbChange = (channel: 'r' | 'g' | 'b', raw: string) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    const clamped = Math.max(0, Math.min(255, Math.round(n)));
    const next = { ...rgb, [channel]: clamped };
    onChange(rgbToHex(next.r, next.g, next.b));
  };

  const numInputStyle: React.CSSProperties = {
    width: '100%',
    padding: '3px 4px',
    fontSize: '10px',
    borderRadius: 0,
    textAlign: 'center',
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 5,
        padding: '8px',
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{
            width: 28,
            height: 24,
            padding: 0,
            border: '1px solid rgba(255,255,255,0.25)',
            background: 'transparent',
            cursor: 'pointer',
            flexShrink: 0,
          }}
          aria-label={`${label} color picker`}
        />
        <span style={{ fontSize: '10px', opacity: 0.78, flex: 1 }}>{label}</span>
        <input
          type="text"
          className="text-input"
          value={hexDraft}
          onChange={(e) => handleHexChange(e.target.value)}
          maxLength={7}
          style={{
            width: 72,
            padding: '3px 6px',
            fontSize: '11px',
            borderRadius: 0,
            fontFamily: '"IBM Plex Mono", monospace',
          }}
          aria-label={`${label} hex`}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '9px', opacity: 0.65 }}>
          R
          <input
            type="number"
            min={0}
            max={255}
            className="text-input"
            style={numInputStyle}
            value={rgb.r}
            onChange={(e) => handleRgbChange('r', e.target.value)}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '9px', opacity: 0.65 }}>
          G
          <input
            type="number"
            min={0}
            max={255}
            className="text-input"
            style={numInputStyle}
            value={rgb.g}
            onChange={(e) => handleRgbChange('g', e.target.value)}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '9px', opacity: 0.65 }}>
          B
          <input
            type="number"
            min={0}
            max={255}
            className="text-input"
            style={numInputStyle}
            value={rgb.b}
            onChange={(e) => handleRgbChange('b', e.target.value)}
          />
        </label>
      </div>
    </div>
  );
};

function buildGridCells(
  cols: number,
  rows: number,
  slotCount: number,
  stretchLastRow: boolean
): CellRect[] {
  const safeCols = Math.max(1, Math.min(8, cols));
  const safeRows = Math.max(1, Math.min(8, rows));
  const total = Math.max(1, Math.min(safeCols * safeRows, slotCount));
  const usedRows = Math.ceil(total / safeCols);
  const effectiveRows = stretchLastRow ? usedRows : safeRows;
  const cellH = 1 / effectiveRows;
  const cells: CellRect[] = [];

  for (let i = 0; i < total; i++) {
    const r = Math.floor(i / safeCols);
    const c = i % safeCols;
    const isLastRow = r === usedRows - 1;
    const itemsInRow = isLastRow ? total - r * safeCols : safeCols;
    const rowCols = stretchLastRow && isLastRow ? itemsInRow : safeCols;
    const cellW = 1 / rowCols;
    cells.push({
      x: c * cellW,
      y: r * cellH,
      w: cellW,
      h: cellH,
    });
  }
  return cells;
}

function createEmptySlot(photoId: string | null = null): SlotState {
  return { photoId, effects: cloneSlotEffects(DEFAULT_SLOT_EFFECTS), zoom: 1, panX: 0, panY: 0 };
}

export const CollagePage: React.FC<CollagePageProps> = ({ batchItems, onChangeMode }) => {
  const [cols, setCols] = useState(2);
  const [rows, setRows] = useState(2);
  const [slotCount, setSlotCount] = useState(4);
  const [stretchLastRow, setStretchLastRow] = useState(true);

  const [aspectId, setAspectId] = useState<AspectId>('1:1');
  const [bgColor, setBgColor] = useState('#0a0c10');
  const [gap, setGap] = useState(12);
  const [padding, setPadding] = useState(16);
  const [exportWidth, setExportWidth] = useState<1024 | 1536 | 2048 | 3840>(2048);
  const [exportFormat, setExportFormat] = useState<'image/png' | 'image/jpeg'>('image/jpeg');
  const [activeTab, setActiveTab] = useState<'layout' | 'slot'>('layout');
  const [viewZoom, setViewZoom] = useState<'fit' | '100'>('fit');
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem('mdeditor.sidebarWidth.v1'));
      if (Number.isFinite(raw) && raw >= 260 && raw <= 580) return raw;
    } catch {
      // ignore
    }
    return 340;
  });
  const [isDraggingSlot, setIsDraggingSlot] = useState(false);

  const [extraPhotos, setExtraPhotos] = useState<BatchPhotoItem[]>([]);
  const allPhotos = useMemo(() => [...batchItems, ...extraPhotos], [batchItems, extraPhotos]);

  const [slots, setSlots] = useState<SlotState[]>(() =>
    Array.from({ length: 64 }, (_, i) =>
      createEmptySlot(batchItems[i % Math.max(1, batchItems.length)]?.id ?? null)
    )
  );
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragSidebarRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const slotDragRef = useRef<{
    slotIdx: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    cellW: number;
    cellH: number;
  } | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });

  const maxSlots = cols * rows;

  useEffect(() => {
    setSlotCount((prev) => Math.max(1, Math.min(maxSlots, prev)));
  }, [maxSlots]);

  useEffect(() => {
    if (selectedSlotIdx >= slotCount) {
      setSelectedSlotIdx(Math.max(0, slotCount - 1));
    }
  }, [selectedSlotIdx, slotCount]);

  // Observe stage size so FIT always shows the entire grid inside the window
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

  const cells = useMemo(
    () => buildGridCells(cols, rows, slotCount, stretchLastRow),
    [cols, rows, slotCount, stretchLastRow]
  );

  const aspect = useMemo(
    () => ASPECTS.find((a) => a.id === aspectId) ?? ASPECTS[0],
    [aspectId]
  );

  // Compute exact displayed canvas CSS dimensions
  const previewCssSize = useMemo(() => {
    if (viewZoom === '100') {
      const w = 960;
      return { width: w, height: Math.round(w / aspect.ratio) };
    }
    const fitW = stageSize.w;
    const fitH = stageSize.h;
    if (fitW / fitH > aspect.ratio) {
      return { width: Math.round(fitH * aspect.ratio), height: Math.round(fitH) };
    }
    return { width: Math.round(fitW), height: Math.round(fitW / aspect.ratio) };
  }, [aspect.ratio, stageSize.h, stageSize.w, viewZoom]);

  const renderCollageToCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement, widthPx: number) => {
      const heightPx = Math.max(1, Math.round(widthPx / aspect.ratio));
      targetCanvas.width = widthPx;
      targetCanvas.height = heightPx;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;

      const scale = widthPx / 1080;
      const pad = padding * scale;
      const g = gap * scale;

      ctx.save();
      ctx.filter = 'none';
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, widthPx, heightPx);

      const innerW = Math.max(1, widthPx - pad * 2);
      const innerH = Math.max(1, heightPx - pad * 2);

      // Sharp square cells (0px corner radius)
      cells.forEach((cell, idx) => {
        const slot = slots[idx] ?? createEmptySlot();
        const cx = Math.round(pad + cell.x * innerW + g / 2);
        const cy = Math.round(pad + cell.y * innerH + g / 2);
        const cw = Math.max(1, Math.round(cell.w * innerW - g));
        const ch = Math.max(1, Math.round(cell.h * innerH - g));

        ctx.save();
        ctx.beginPath();
        ctx.rect(cx, cy, cw, ch);
        ctx.clip();

        const photo = allPhotos.find((p) => p.id === slot.photoId) ?? null;
        if (photo) {
          const srcRatio = photo.width / Math.max(1, photo.height);
          const dstRatio = cw / Math.max(1, ch);
          let drawW = cw;
          let drawH = ch;
          if (srcRatio > dstRatio) {
            drawH = ch * slot.zoom;
            drawW = drawH * srcRatio;
          } else {
            drawW = cw * slot.zoom;
            drawH = drawW / srcRatio;
          }
          const maxShiftX = (drawW - cw) / 2;
          const maxShiftY = (drawH - ch) / 2;
          const relDx = (cw - drawW) / 2 - (slot.panX / 50) * Math.max(0, maxShiftX);
          const relDy = (ch - drawH) / 2 - (slot.panY / 50) * Math.max(0, maxShiftY);

          if (hasActiveSlotEffects(slot.effects)) {
            const processed = renderSlotWithEffects(
              photo.element,
              relDx,
              relDy,
              drawW,
              drawH,
              cw,
              ch,
              slot.effects,
              idx + 17
            );
            ctx.drawImage(processed, cx, cy, cw, ch);
          } else {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(photo.element, cx + relDx, cy + relDy, drawW, drawH);
          }
        } else {
          ctx.fillStyle = '#151922';
          ctx.fillRect(cx, cy, cw, ch);
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.font = `${Math.round(28 * scale)}px "IBM Plex Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`+${idx + 1}`, cx + cw / 2, cy + ch / 2);
        }
        ctx.restore();

        // Sharp selection outline on preview only
        if (targetCanvas === canvasRef.current && idx === selectedSlotIdx) {
          ctx.save();
          ctx.strokeStyle = '#49d3b0';
          ctx.lineWidth = Math.max(2, 3 * scale);
          ctx.strokeRect(cx + 1, cy + 1, Math.max(1, cw - 2), Math.max(1, ch - 2));
          ctx.restore();
        }
      });

      ctx.restore();
    },
    [allPhotos, aspect.ratio, bgColor, cells, gap, padding, selectedSlotIdx, slots]
  );

  useEffect(() => {
    if (!canvasRef.current) return;
    renderCollageToCanvas(canvasRef.current, 960);
  }, [renderCollageToCanvas]);

  const activeSlot = slots[selectedSlotIdx] ?? createEmptySlot();

  const updateSlot = (idx: number, patch: Partial<SlotState>) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const updateSlotEffect = (idx: number, patch: Partial<SlotEffects>) => {
    setSlots((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, effects: { ...s.effects, ...patch } } : s))
    );
  };

  const applyEffectsGlobally = () => {
    const sourceFx = slots[selectedSlotIdx]?.effects ?? DEFAULT_SLOT_EFFECTS;
    setSlots((prev) => prev.map((s) => ({ ...s, effects: cloneSlotEffects(sourceFx) })));
  };

  const handleAutoFill = () => {
    if (allPhotos.length === 0) return;
    setSlots((prev) =>
      prev.map((s, i) => ({
        ...s,
        photoId: allPhotos[i % allPhotos.length].id,
      }))
    );
  };

  const handleShuffle = () => {
    setSlots((prev) => {
      const count = cells.length;
      const subset = prev.slice(0, count).map((s) => s.photoId);
      for (let i = subset.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = subset[i];
        subset[i] = subset[j];
        subset[j] = tmp;
      }
      return prev.map((s, i) => (i < count ? { ...s, photoId: subset[i] } : s));
    });
  };

  const handleUploadExtra = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    files.forEach((file) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const item: BatchPhotoItem = {
          id: `collage-${crypto.randomUUID()}`,
          name: file.name,
          width: img.naturalWidth,
          height: img.naturalHeight,
          source: 'upload',
          element: img,
          thumbnailUrl: url,
          selected: true,
          adjustments: batchItems[0]?.adjustments,
          activePresetId: null,
          objectUrl: url,
          file,
        } as BatchPhotoItem;
        setExtraPhotos((prev) => [...prev, item]);
        updateSlot(selectedSlotIdx, { photoId: item.id });
      };
      img.src = url;
    });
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

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const cellIdx = cells.findIndex(
      (c) => nx >= c.x && nx <= c.x + c.w && ny >= c.y && ny <= c.y + c.h
    );
    if (cellIdx >= 0) {
      setSelectedSlotIdx(cellIdx);
      setActiveTab('slot');
      const slot = slots[cellIdx] ?? createEmptySlot();
      const cell = cells[cellIdx];
      slotDragRef.current = {
        slotIdx: cellIdx,
        startX: e.clientX,
        startY: e.clientY,
        startPanX: slot.panX,
        startPanY: slot.panY,
        cellW: Math.max(60, cell.w * rect.width),
        cellH: Math.max(60, cell.h * rect.height),
      };
      setIsDraggingSlot(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = slotDragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const sensitivityX = 160 / drag.cellW;
    const sensitivityY = 160 / drag.cellH;
    const nextPanX = Math.max(-50, Math.min(50, Math.round(drag.startPanX - dx * sensitivityX)));
    const nextPanY = Math.max(-50, Math.min(50, Math.round(drag.startPanY - dy * sensitivityY)));
    updateSlot(drag.slotIdx, { panX: nextPanX, panY: nextPanY });
  };

  const handleCanvasPointerUp = () => {
    slotDragRef.current = null;
    setIsDraggingSlot(false);
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const cellIdx = cells.findIndex(
      (c) => nx >= c.x && nx <= c.x + c.w && ny >= c.y && ny <= c.y + c.h
    );
    if (cellIdx < 0) return;
    setSelectedSlotIdx(cellIdx);
    const slot = slots[cellIdx] ?? createEmptySlot();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    const nextZoom = Math.max(1, Math.min(3, Math.round((slot.zoom + delta) * 100) / 100));
    updateSlot(cellIdx, { zoom: nextZoom });
  };

  const handleExport = () => {
    const offscreen = document.createElement('canvas');
    renderCollageToCanvas(offscreen, exportWidth);
    const ext = exportFormat === 'image/png' ? 'png' : 'jpg';
    offscreen.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `md-editor-grid-${cols}x${rows}-${slotCount}slots.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },
      exportFormat,
      exportFormat === 'image/jpeg' ? 0.94 : undefined
    );
  };

  const stepperBtnStyle: React.CSSProperties = {
    width: 30,
    height: 28,
    padding: 0,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 0,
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
      {/* Full-page Top Header */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <img src="/icons/favicon.png" alt="MD Editor" className="brand-icon" />
            <span className="brand-name">MD EDITOR</span>
            <ModeSwitcher mode="grid" onChangeMode={onChangeMode} />
          </div>
          <div className="image-pill hide-xl">
            <span className="image-pill-name">
              {cols}×{rows} // {slotCount} SLOTS
            </span>
          </div>
        </div>

        <div className="topbar-actions">
          <select
            value={exportWidth}
            onChange={(e) => setExportWidth(Number(e.target.value) as 1024 | 1536 | 2048 | 3840)}
            className="text-input"
            style={{ padding: '5px 8px', fontSize: '11px', borderRadius: 0 }}
          >
            <option value={1024}>1K</option>
            <option value={1536}>1.5K</option>
            <option value={2048}>2K</option>
            <option value={3840}>4K</option>
          </select>
          <select
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as 'image/png' | 'image/jpeg')}
            className="text-input"
            style={{ padding: '5px 8px', fontSize: '11px', borderRadius: 0 }}
          >
            <option value="image/jpeg">JPEG</option>
            <option value="image/png">PNG</option>
          </select>
          <button
            type="button"
            className="btn btn-primary"
            style={{ borderRadius: 0 }}
            onClick={handleExport}
          >
            <Download size={14} />
            <span>EXPORT</span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div
        style={{
          display: 'flex',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {/* Left: Fit-to-window Canvas Stage */}
        <div
          ref={stageRef}
          style={{
            position: 'relative',
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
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
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onWheel={handleCanvasWheel}
            style={{
              width: `${previewCssSize.width}px`,
              height: `${previewCssSize.height}px`,
              flexShrink: 0,
              borderRadius: 0,
              cursor: isDraggingSlot ? 'grabbing' : 'grab',
              touchAction: 'none',
              boxShadow: '0 12px 40px rgba(0,0,0,0.65)',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
          />

          {/* Floating Fit / 100% toggle */}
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

        {/* Right: Sharp Broadcast Sidebar */}
        <aside
          style={{
            width: `${sidebarWidth}px`,
            maxWidth: '100%',
            flex: `0 0 ${sidebarWidth}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            padding: '14px',
            background: '#0f131a',
            overflowY: 'auto',
            overflowX: 'hidden',
            height: '100%',
            boxSizing: 'border-box',
          }}
        >
          <div className="segmented-row" style={{ borderRadius: 0 }}>
            <button
              type="button"
              className={`seg-btn ${activeTab === 'layout' ? 'is-active' : ''}`}
              style={{ borderRadius: 0 }}
              onClick={() => setActiveTab('layout')}
            >
              <Grid2x2 size={12} /> Grid
            </button>
            <button
              type="button"
              className={`seg-btn ${activeTab === 'slot' ? 'is-active' : ''}`}
              style={{ borderRadius: 0 }}
              onClick={() => setActiveTab('slot')}
            >
              <Layers size={12} /> Slot {selectedSlotIdx + 1}
            </button>
          </div>

          {activeTab === 'layout' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <div className="label-row">
                  <label>Columns</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={stepperBtnStyle}
                      onClick={() => {
                        const next = Math.max(1, cols - 1);
                        setCols(next);
                        setSlotCount((s) => Math.min(s, next * rows));
                      }}
                    >
                      <Minus size={12} />
                    </button>
                    <span className="mono-val" style={{ minWidth: 24, textAlign: 'center' }}>
                      {cols}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={stepperBtnStyle}
                      onClick={() => {
                        const next = Math.min(8, cols + 1);
                        setCols(next);
                        setSlotCount((s) => (s === cols * rows ? next * rows : s));
                      }}
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={cols}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setCols(next);
                    setSlotCount((s) =>
                      s === cols * rows ? next * rows : Math.min(s, next * rows)
                    );
                  }}
                  className="native-range"
                />
              </div>

              <div>
                <div className="label-row">
                  <label>Rows</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={stepperBtnStyle}
                      onClick={() => {
                        const next = Math.max(1, rows - 1);
                        setRows(next);
                        setSlotCount((s) => Math.min(s, cols * next));
                      }}
                    >
                      <Minus size={12} />
                    </button>
                    <span className="mono-val" style={{ minWidth: 24, textAlign: 'center' }}>
                      {rows}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={stepperBtnStyle}
                      onClick={() => {
                        const next = Math.min(8, rows + 1);
                        setRows(next);
                        setSlotCount((s) => (s === cols * rows ? cols * next : s));
                      }}
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={rows}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setRows(next);
                    setSlotCount((s) =>
                      s === cols * rows ? cols * next : Math.min(s, cols * next)
                    );
                  }}
                  className="native-range"
                />
              </div>

              <div>
                <div className="label-row">
                  <label>Slots (max {maxSlots})</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={stepperBtnStyle}
                      onClick={() => setSlotCount((s) => Math.max(1, s - 1))}
                    >
                      <Minus size={12} />
                    </button>
                    <span className="mono-val" style={{ minWidth: 24, textAlign: 'center' }}>
                      {slotCount}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={stepperBtnStyle}
                      onClick={() => setSlotCount((s) => Math.min(maxSlots, s + 1))}
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={1}
                  max={maxSlots}
                  step={1}
                  value={slotCount}
                  onChange={(e) => setSlotCount(Number(e.target.value))}
                  className="native-range"
                />
              </div>

              {slotCount < maxSlots && (
                <div>
                  <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 4 }}>
                    LAST ROW FILL
                  </label>
                  <div className="segmented-row">
                    <button
                      type="button"
                      className={`seg-btn ${stretchLastRow ? 'is-active' : ''}`}
                      style={{ borderRadius: 0 }}
                      onClick={() => setStretchLastRow(true)}
                    >
                      Stretch to Fill
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${!stretchLastRow ? 'is-active' : ''}`}
                      style={{ borderRadius: 0 }}
                      onClick={() => setStretchLastRow(false)}
                    >
                      Keep Empty
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 4 }}>
                  ASPECT RATIO
                </label>
                <div className="segmented-row">
                  {ASPECTS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={`seg-btn ${aspectId === a.id ? 'is-active' : ''}`}
                      style={{ borderRadius: 0 }}
                      onClick={() => setAspectId(a.id)}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1, fontSize: '11px', borderRadius: 0 }}
                  onClick={handleAutoFill}
                >
                  Auto-Fill Batch
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ fontSize: '11px', borderRadius: 0 }}
                  onClick={handleShuffle}
                >
                  <Shuffle size={12} /> Shuffle
                </button>
              </div>

              <div>
                <div className="label-row">
                  <label>Gap</label>
                  <span className="mono-val">{gap}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={48}
                  value={gap}
                  onChange={(e) => setGap(Number(e.target.value))}
                  className="native-range"
                />
              </div>

              <div>
                <div className="label-row">
                  <label>Padding</label>
                  <span className="mono-val">{padding}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={64}
                  value={padding}
                  onChange={(e) => setPadding(Number(e.target.value))}
                  className="native-range"
                />
              </div>

              <div>
                <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 4 }}>
                  BACKGROUND
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {BG_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBgColor(c)}
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 0,
                        background: c,
                        border:
                          bgColor === c ? '2px solid #49d3b0' : '1px solid rgba(255,255,255,0.25)',
                        cursor: 'pointer',
                      }}
                      aria-label={`Background ${c}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    style={{
                      width: 28,
                      height: 24,
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'slot' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', opacity: 0.8 }}>
                  Slot #{selectedSlotIdx + 1} of {slotCount}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ fontSize: '11px', padding: '4px 8px', borderRadius: 0 }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus size={12} /> Upload
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ fontSize: '11px', padding: '4px 8px', borderRadius: 0 }}
                    onClick={() => updateSlot(selectedSlotIdx, { photoId: null })}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={handleUploadExtra}
              />

              <div>
                <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 4 }}>
                  PICK PHOTO
                </label>
                <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
                  {allPhotos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => updateSlot(selectedSlotIdx, { photoId: p.id })}
                      style={{
                        flex: '0 0 48px',
                        height: '48px',
                        padding: 0,
                        borderRadius: 0,
                        overflow: 'hidden',
                        border:
                          activeSlot.photoId === p.id
                            ? '2px solid #49d3b0'
                            : '1px solid rgba(255,255,255,0.18)',
                        cursor: 'pointer',
                      }}
                    >
                      <img
                        src={p.thumbnailUrl}
                        alt={p.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1, fontSize: '10px', padding: '6px 8px', borderRadius: 0 }}
                  onClick={applyEffectsGlobally}
                >
                  <CopyCheck size={12} /> Apply to All Slots
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ fontSize: '10px', padding: '6px 8px', borderRadius: 0 }}
                  onClick={() =>
                    updateSlot(selectedSlotIdx, {
                      effects: cloneSlotEffects(DEFAULT_SLOT_EFFECTS),
                    })
                  }
                >
                  <RotateCcw size={12} /> Reset
                </button>
              </div>

              {/* Tritone */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  paddingTop: 6,
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label style={{ fontSize: '10px', opacity: 0.85, fontWeight: 700 }}>TRITONE</label>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ fontSize: '10px', padding: '3px 6px', borderRadius: 0 }}
                      onClick={() =>
                        updateSlotEffect(selectedSlotIdx, {
                          shadowColor: activeSlot.effects.highlightColor,
                          highlightColor: activeSlot.effects.shadowColor,
                        })
                      }
                      title="Swap Shadows and Highlights"
                    >
                      <ArrowLeftRight size={11} /> Swap
                    </button>
                    <button
                      type="button"
                      className={`btn btn-ghost ${activeSlot.effects.duotoneEnabled ? 'is-active' : ''}`}
                      style={{ fontSize: '10px', padding: '3px 8px', borderRadius: 0 }}
                      onClick={() =>
                        updateSlotEffect(selectedSlotIdx, {
                          duotoneEnabled: !activeSlot.effects.duotoneEnabled,
                        })
                      }
                    >
                      {activeSlot.effects.duotoneEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <ColorInputField
                  label="Highlights"
                  value={activeSlot.effects.highlightColor}
                  onChange={(hex) =>
                    updateSlotEffect(selectedSlotIdx, { highlightColor: hex, duotoneEnabled: true })
                  }
                />
                <ColorInputField
                  label="Midtones"
                  value={activeSlot.effects.midtoneColor}
                  onChange={(hex) =>
                    updateSlotEffect(selectedSlotIdx, { midtoneColor: hex, duotoneEnabled: true })
                  }
                />
                <ColorInputField
                  label="Shadows"
                  value={activeSlot.effects.shadowColor}
                  onChange={(hex) =>
                    updateSlotEffect(selectedSlotIdx, { shadowColor: hex, duotoneEnabled: true })
                  }
                />

                <div>
                  <div className="label-row">
                    <label>Tritone Intensity</label>
                    <span className="mono-val">{activeSlot.effects.duotoneIntensity}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activeSlot.effects.duotoneIntensity}
                    onChange={(e) =>
                      updateSlotEffect(selectedSlotIdx, {
                        duotoneIntensity: Number(e.target.value),
                        duotoneEnabled: true,
                      })
                    }
                    className="native-range"
                  />
                </div>

                {/* Texture (Halftone Dot, LED, Canvas, Scanlines) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <label style={{ fontSize: '10px', opacity: 0.78, fontWeight: 700 }}>TEXTURE</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4 }}>
                    {[
                      { id: 0, label: 'Off' },
                      { id: 1, label: 'Dot' },
                      { id: 2, label: 'LED' },
                      { id: 3, label: 'Canvas' },
                      { id: 4, label: 'Line' },
                    ].map((pat) => (
                      <button
                        key={pat.id}
                        type="button"
                        className={`seg-btn ${activeSlot.effects.textureType === pat.id ? 'is-active' : ''}`}
                        style={{ borderRadius: 0, padding: '5px 2px', fontSize: '10px', minWidth: 0 }}
                        onClick={() =>
                          updateSlotEffect(selectedSlotIdx, {
                            textureType: pat.id,
                            textureStrength:
                              pat.id > 0 && activeSlot.effects.textureStrength === 0
                                ? 45
                                : activeSlot.effects.textureStrength,
                          })
                        }
                      >
                        {pat.label}
                      </button>
                    ))}
                  </div>
                  <div>
                    <div className="label-row">
                      <label>Texture Strength</label>
                      <span className="mono-val">{activeSlot.effects.textureStrength}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={activeSlot.effects.textureStrength}
                      onChange={(e) =>
                        updateSlotEffect(selectedSlotIdx, {
                          textureStrength: Number(e.target.value),
                          textureType:
                            activeSlot.effects.textureType === 0 && Number(e.target.value) > 0
                              ? 1
                              : activeSlot.effects.textureType,
                        })
                      }
                      className="native-range"
                    />
                  </div>
                  <div>
                    <div className="label-row">
                      <label>Texture Scale</label>
                      <span className="mono-val">{activeSlot.effects.textureScale}px</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={16}
                      step={1}
                      value={activeSlot.effects.textureScale}
                      onChange={(e) =>
                        updateSlotEffect(selectedSlotIdx, {
                          textureScale: Number(e.target.value),
                        })
                      }
                      className="native-range"
                    />
                  </div>
                </div>
              </div>

              {/* Tone */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  paddingTop: 6,
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <label style={{ fontSize: '10px', opacity: 0.85, fontWeight: 700 }}>TONE</label>
                <div>
                  <div className="label-row">
                    <label>Brightness</label>
                    <span className="mono-val">{activeSlot.effects.brightness}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={activeSlot.effects.brightness}
                    onChange={(e) =>
                      updateSlotEffect(selectedSlotIdx, { brightness: Number(e.target.value) })
                    }
                    className="native-range"
                  />
                </div>
                <div>
                  <div className="label-row">
                    <label>Contrast</label>
                    <span className="mono-val">{activeSlot.effects.contrast}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={activeSlot.effects.contrast}
                    onChange={(e) =>
                      updateSlotEffect(selectedSlotIdx, { contrast: Number(e.target.value) })
                    }
                    className="native-range"
                  />
                </div>
                <div>
                  <div className="label-row">
                    <label>Saturation</label>
                    <span className="mono-val">{activeSlot.effects.saturation}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={activeSlot.effects.saturation}
                    onChange={(e) =>
                      updateSlotEffect(selectedSlotIdx, { saturation: Number(e.target.value) })
                    }
                    className="native-range"
                  />
                </div>
              </div>

              {/* Effects */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  paddingTop: 6,
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <label style={{ fontSize: '10px', opacity: 0.85, fontWeight: 700 }}>EFFECTS</label>
                <div>
                  <div className="label-row">
                    <label>Screen Glow</label>
                    <span className="mono-val">{activeSlot.effects.screen}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activeSlot.effects.screen}
                    onChange={(e) =>
                      updateSlotEffect(selectedSlotIdx, { screen: Number(e.target.value) })
                    }
                    className="native-range"
                  />
                </div>
                <div>
                  <div className="label-row">
                    <label>Halation / Bloom</label>
                    <span className="mono-val">{activeSlot.effects.halation}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activeSlot.effects.halation}
                    onChange={(e) =>
                      updateSlotEffect(selectedSlotIdx, { halation: Number(e.target.value) })
                    }
                    className="native-range"
                  />
                </div>
                <div>
                  <div className="label-row">
                    <label>Grain</label>
                    <span className="mono-val">{activeSlot.effects.grain}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activeSlot.effects.grain}
                    onChange={(e) =>
                      updateSlotEffect(selectedSlotIdx, { grain: Number(e.target.value) })
                    }
                    className="native-range"
                  />
                </div>
                <div>
                  <div className="label-row">
                    <label>Grain Size</label>
                    <span className="mono-val">{activeSlot.effects.grainSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    step={1}
                    value={activeSlot.effects.grainSize}
                    onChange={(e) =>
                      updateSlotEffect(selectedSlotIdx, { grainSize: Number(e.target.value) })
                    }
                    className="native-range"
                  />
                </div>
                <div className="segmented-row">
                  <button
                    type="button"
                    className={`seg-btn ${activeSlot.effects.grainMono ? 'is-active' : ''}`}
                    style={{ borderRadius: 0, fontSize: '10px' }}
                    onClick={() => updateSlotEffect(selectedSlotIdx, { grainMono: true })}
                  >
                    Mono Grain
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${!activeSlot.effects.grainMono ? 'is-active' : ''}`}
                    style={{ borderRadius: 0, fontSize: '10px' }}
                    onClick={() => updateSlotEffect(selectedSlotIdx, { grainMono: false })}
                  >
                    Color Grain
                  </button>
                </div>
              </div>

              {/* Framing */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  paddingTop: 6,
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <label style={{ fontSize: '10px', opacity: 0.85, fontWeight: 700 }}>FRAMING</label>
                <div>
                  <div className="label-row">
                    <label>Slot Zoom</label>
                    <span className="mono-val">{activeSlot.zoom.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.05}
                    value={activeSlot.zoom}
                    onChange={(e) =>
                      updateSlot(selectedSlotIdx, { zoom: Number(e.target.value) })
                    }
                    className="native-range"
                  />
                </div>
                <div>
                  <div className="label-row">
                    <label>Pan Horizontal</label>
                    <span className="mono-val">{activeSlot.panX}</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={activeSlot.panX}
                    onChange={(e) =>
                      updateSlot(selectedSlotIdx, { panX: Number(e.target.value) })
                    }
                    className="native-range"
                  />
                </div>
                <div>
                  <div className="label-row">
                    <label>Pan Vertical</label>
                    <span className="mono-val">{activeSlot.panY}</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={activeSlot.panY}
                    onChange={(e) =>
                      updateSlot(selectedSlotIdx, { panY: Number(e.target.value) })
                    }
                    className="native-range"
                  />
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
