import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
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
  Smile,
  Trash2,
  Type,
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
import { BatchPhotoItem } from '../types/editor';

interface CollagePageProps {
  batchItems: BatchPhotoItem[];
  onBack: () => void;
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

interface TextOverlay {
  id: string;
  kind: 'text';
  text: string;
  x: number; // 0..1
  y: number; // 0..1
  size: number; // px relative to 1080 base
  color: string;
  font: 'space' | 'plex' | 'sans' | 'serif';
  pill: boolean;
}

interface StickerOverlay {
  id: string;
  kind: 'sticker';
  label: string;
  x: number; // 0..1
  y: number; // 0..1
  size: number; // px relative to 1080 base
  isBadge: boolean;
}

type OverlayItem = TextOverlay | StickerOverlay;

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '8px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{ width: 28, height: 24, padding: 0, border: '1px solid rgba(255,255,255,0.25)', background: 'transparent', cursor: 'pointer', flexShrink: 0 }}
          aria-label={`${label} color picker`}
        />
        <span style={{ fontSize: '10px', opacity: 0.78, flex: 1 }}>{label}</span>
        <input
          type="text"
          className="text-input"
          value={hexDraft}
          onChange={(e) => handleHexChange(e.target.value)}
          maxLength={7}
          style={{ width: 72, padding: '3px 6px', fontSize: '11px', borderRadius: 0, fontFamily: '"IBM Plex Mono", monospace' }}
          aria-label={`${label} hex`}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '9px', opacity: 0.65 }}>
          R
          <input type="number" min={0} max={255} className="text-input" style={numInputStyle} value={rgb.r} onChange={(e) => handleRgbChange('r', e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '9px', opacity: 0.65 }}>
          G
          <input type="number" min={0} max={255} className="text-input" style={numInputStyle} value={rgb.g} onChange={(e) => handleRgbChange('g', e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '9px', opacity: 0.65 }}>
          B
          <input type="number" min={0} max={255} className="text-input" style={numInputStyle} value={rgb.b} onChange={(e) => handleRgbChange('b', e.target.value)} />
        </label>
      </div>
    </div>
  );
};

const STICKER_PRESETS: { label: string; isBadge: boolean }[] = [
  { label: 'REC ●', isBadge: true },
  { label: '1994', isBadge: true },
  { label: '2003', isBadge: true },
  { label: 'HD', isBadge: true },
  { label: 'RAW', isBadge: true },
  { label: '★', isBadge: false },
  { label: '✦', isBadge: false },
  { label: '♡', isBadge: false },
  { label: '⚡', isBadge: false },
  { label: '🎞️', isBadge: false },
  { label: '📸', isBadge: false },
  { label: '✨', isBadge: false },
  { label: '🔥', isBadge: false },
  { label: '💿', isBadge: false },
  { label: '🦋', isBadge: false },
  { label: '🌙', isBadge: false },
];

function getFontFamily(font: TextOverlay['font']): string {
  switch (font) {
    case 'space':
      return '"Space Mono", monospace';
    case 'plex':
      return '"IBM Plex Mono", monospace';
    case 'serif':
      return 'Georgia, serif';
    default:
      return 'system-ui, -apple-system, sans-serif';
  }
}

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

export const CollagePage: React.FC<CollagePageProps> = ({ batchItems, onBack }) => {
  const [cols, setCols] = useState(2);
  const [rows, setRows] = useState(2);
  const [slotCount, setSlotCount] = useState(4);
  const [stretchLastRow, setStretchLastRow] = useState(true);

  const [aspectId, setAspectId] = useState<AspectId>('1:1');
  const [bgColor, setBgColor] = useState('#0a0c10');
  const [gap, setGap] = useState(12);
  const [padding, setPadding] = useState(16);
  const [exportWidth, setExportWidth] = useState<1080 | 1600 | 2400>(1600);
  const [exportFormat, setExportFormat] = useState<'image/png' | 'image/jpeg'>('image/jpeg');
  const [activeTab, setActiveTab] = useState<'layout' | 'slot' | 'text' | 'stickers'>('layout');

  const [extraPhotos, setExtraPhotos] = useState<BatchPhotoItem[]>([]);
  const allPhotos = useMemo(() => [...batchItems, ...extraPhotos], [batchItems, extraPhotos]);

  const [slots, setSlots] = useState<SlotState[]>(() =>
    Array.from({ length: 64 }, (_, i) =>
      createEmptySlot(batchItems[i % Math.max(1, batchItems.length)]?.id ?? null)
    )
  );
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(0);

  const [overlays, setOverlays] = useState<OverlayItem[]>([]);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [newText, setNewText] = useState('MD // 2003');
  const [draggingOverlayId, setDraggingOverlayId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const maxSlots = cols * rows;

  // Keep slotCount valid when cols/rows change
  useEffect(() => {
    setSlotCount((prev) => Math.max(1, Math.min(maxSlots, prev)));
  }, [maxSlots]);

  useEffect(() => {
    if (selectedSlotIdx >= slotCount) {
      setSelectedSlotIdx(Math.max(0, slotCount - 1));
    }
  }, [selectedSlotIdx, slotCount]);

  const cells = useMemo(
    () => buildGridCells(cols, rows, slotCount, stretchLastRow),
    [cols, rows, slotCount, stretchLastRow]
  );

  const aspect = useMemo(
    () => ASPECTS.find((a) => a.id === aspectId) ?? ASPECTS[0],
    [aspectId]
  );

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

      // Text & Sticker overlays (sharp 0px corners on pills/badges)
      overlays.forEach((ov) => {
        const ox = ov.x * widthPx;
        const oy = ov.y * heightPx;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (ov.kind === 'text') {
          const fontSize = Math.max(10, Math.round(ov.size * scale));
          ctx.font = `700 ${fontSize}px ${getFontFamily(ov.font)}`;
          if (ov.pill) {
            const metrics = ctx.measureText(ov.text);
            const pw = metrics.width + fontSize * 0.85;
            const ph = fontSize * 1.42;
            ctx.fillStyle = 'rgba(10, 12, 16, 0.82)';
            ctx.fillRect(ox - pw / 2, oy - ph / 2, pw, ph);
          } else {
            ctx.shadowColor = 'rgba(0,0,0,0.65)';
            ctx.shadowBlur = 8 * scale;
            ctx.shadowOffsetY = 2 * scale;
          }
          ctx.fillStyle = ov.color;
          ctx.fillText(ov.text, ox, oy);
        } else {
          const fontSize = Math.max(12, Math.round(ov.size * scale));
          if (ov.isBadge) {
            ctx.font = `700 ${Math.round(fontSize * 0.56)}px "Space Mono", monospace`;
            const metrics = ctx.measureText(ov.label);
            const pw = metrics.width + fontSize * 0.65;
            const ph = fontSize * 0.96;
            ctx.fillStyle = ov.label.includes('REC')
              ? 'rgba(200, 34, 42, 0.92)'
              : 'rgba(15, 19, 26, 0.88)';
            ctx.strokeStyle = 'rgba(255,255,255,0.7)';
            ctx.lineWidth = Math.max(1, 2 * scale);
            ctx.fillRect(ox - pw / 2, oy - ph / 2, pw, ph);
            ctx.strokeRect(ox - pw / 2, oy - ph / 2, pw, ph);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(ov.label, ox, oy);
          } else {
            ctx.font = `${fontSize}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
            ctx.fillText(ov.label, ox, oy);
          }
        }

        if (targetCanvas === canvasRef.current && ov.id === selectedOverlayId) {
          ctx.strokeStyle = '#49d3b0';
          ctx.lineWidth = 2 * scale;
          ctx.setLineDash([4 * scale, 4 * scale]);
          ctx.strokeRect(ox - 28 * scale, oy - 22 * scale, 56 * scale, 44 * scale);
        }

        ctx.restore();
      });

      ctx.restore();
    },
    [allPhotos, aspect.ratio, bgColor, cells, gap, overlays, padding, selectedOverlayId, selectedSlotIdx, slots]
  );

  useEffect(() => {
    if (!canvasRef.current) return;
    renderCollageToCanvas(canvasRef.current, 960);
  }, [renderCollageToCanvas]);

  const activeSlot = slots[selectedSlotIdx] ?? createEmptySlot();
  const activeOverlay = overlays.find((o) => o.id === selectedOverlayId) ?? null;

  const updateSlot = (idx: number, patch: Partial<SlotState>) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const updateSlotEffect = (idx: number, patch: Partial<SlotEffects>) => {
    setSlots((prev) =>
      prev.map((s, i) =>
        i === idx ? { ...s, effects: { ...s.effects, ...patch } } : s
      )
    );
  };

  const applyEffectsGlobally = () => {
    const sourceFx = slots[selectedSlotIdx]?.effects ?? DEFAULT_SLOT_EFFECTS;
    setSlots((prev) =>
      prev.map((s) => ({ ...s, effects: cloneSlotEffects(sourceFx) }))
    );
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

  const addTextOverlay = () => {
    const text = newText.trim() || 'MD EDITOR';
    const item: TextOverlay = {
      id: `txt-${crypto.randomUUID()}`,
      kind: 'text',
      text,
      x: 0.5,
      y: 0.88,
      size: 46,
      color: '#ffffff',
      font: 'space',
      pill: true,
    };
    setOverlays((prev) => [...prev, item]);
    setSelectedOverlayId(item.id);
  };

  const addStickerOverlay = (label: string, isBadge: boolean) => {
    const item: StickerOverlay = {
      id: `stk-${crypto.randomUUID()}`,
      kind: 'sticker',
      label,
      x: 0.5,
      y: 0.5,
      size: isBadge ? 54 : 68,
      isBadge,
    };
    setOverlays((prev) => [...prev, item]);
    setSelectedOverlayId(item.id);
  };

  const updateOverlay = (id: string, patch: Partial<OverlayItem>) => {
    setOverlays((prev) => prev.map((o) => (o.id === id ? ({ ...o, ...patch } as OverlayItem) : o)));
  };

  const deleteOverlay = (id: string) => {
    setOverlays((prev) => prev.filter((o) => o.id !== id));
    if (selectedOverlayId === id) setSelectedOverlayId(null);
  };

  const getNormalizedCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      nx: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      ny: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { nx, ny } = getNormalizedCoords(e);
    for (let i = overlays.length - 1; i >= 0; i--) {
      const ov = overlays[i];
      if (Math.hypot(nx - ov.x, ny - ov.y) < 0.08) {
        setSelectedOverlayId(ov.id);
        setDraggingOverlayId(ov.id);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    setSelectedOverlayId(null);
    const cellIdx = cells.findIndex(
      (c) => nx >= c.x && nx <= c.x + c.w && ny >= c.y && ny <= c.y + c.h
    );
    if (cellIdx >= 0) {
      setSelectedSlotIdx(cellIdx);
      setActiveTab('slot');
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingOverlayId) return;
    const { nx, ny } = getNormalizedCoords(e);
    updateOverlay(draggingOverlayId, { x: nx, y: ny });
  };

  const handleCanvasPointerUp = () => {
    setDraggingOverlayId(null);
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
          <button
            type="button"
            className="btn btn-secondary"
            style={{ borderRadius: 0 }}
            onClick={onBack}
            title="Back to Photo Editor"
          >
            <ArrowLeft size={14} />
            <span>EDITOR</span>
          </button>
          <div className="brand" style={{ marginLeft: 8 }}>
            <Grid2x2 size={15} color="#49d3b0" />
            <span className="brand-name">PHOTO GRID</span>
            <span className="brand-tag hide-lg">
              {cols}×{rows} // {slotCount} SLOTS
            </span>
          </div>
        </div>

        <div className="topbar-actions">
          <select
            value={exportWidth}
            onChange={(e) => setExportWidth(Number(e.target.value) as 1080 | 1600 | 2400)}
            className="text-input"
            style={{ padding: '5px 8px', fontSize: '11px', borderRadius: 0 }}
          >
            <option value={1080}>1080px</option>
            <option value={1600}>1600px</option>
            <option value={2400}>2400px</option>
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
          flexWrap: 'wrap',
          overflow: 'hidden',
        }}
      >
        {/* Left: Full-height Canvas Stage */}
        <div
          style={{
            flex: '1 1 420px',
            minWidth: 0,
            minHeight: '42vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            backgroundColor: '#07090d',
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            overflow: 'hidden',
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            style={{
              maxWidth: '100%',
              maxHeight: 'calc(100% - 28px)',
              borderRadius: 0,
              cursor: draggingOverlayId ? 'grabbing' : 'pointer',
              touchAction: 'none',
              boxShadow: '0 12px 40px rgba(0,0,0,0.65)',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
          />
          <p style={{ fontSize: '10px', opacity: 0.55, marginTop: '10px', textAlign: 'center' }}>
            Click any cell to edit effects/framing · Drag text or stickers to reposition
          </p>
        </div>

        {/* Right: Sharp Broadcast Sidebar */}
        <aside
          style={{
            width: '340px',
            maxWidth: '100%',
            flex: '0 0 auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            padding: '14px',
            background: '#0f131a',
            borderLeft: '1px solid rgba(255,255,255,0.08)',
            overflowY: 'auto',
            height: '100%',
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
            <button
              type="button"
              className={`seg-btn ${activeTab === 'text' ? 'is-active' : ''}`}
              style={{ borderRadius: 0 }}
              onClick={() => setActiveTab('text')}
            >
              <Type size={12} /> Text
            </button>
            <button
              type="button"
              className={`seg-btn ${activeTab === 'stickers' ? 'is-active' : ''}`}
              style={{ borderRadius: 0 }}
              onClick={() => setActiveTab('stickers')}
            >
              <Smile size={12} /> Stickers
            </button>
          </div>

          {activeTab === 'layout' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Columns stepper + slider */}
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
                    <span className="mono-val" style={{ minWidth: 24, textAlign: 'center' }}>{cols}</span>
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
                    setSlotCount((s) => (s === cols * rows ? next * rows : Math.min(s, next * rows)));
                  }}
                  className="native-range"
                />
              </div>

              {/* Rows stepper + slider */}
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
                    <span className="mono-val" style={{ minWidth: 24, textAlign: 'center' }}>{rows}</span>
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
                    setSlotCount((s) => (s === cols * rows ? cols * next : Math.min(s, cols * next)));
                  }}
                  className="native-range"
                />
              </div>

              {/* Number of Slots stepper + slider */}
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
                    <span className="mono-val" style={{ minWidth: 24, textAlign: 'center' }}>{slotCount}</span>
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
                <input type="range" min={0} max={48} value={gap} onChange={(e) => setGap(Number(e.target.value))} className="native-range" />
              </div>

              <div>
                <div className="label-row">
                  <label>Padding</label>
                  <span className="mono-val">{padding}px</span>
                </div>
                <input type="range" min={0} max={64} value={padding} onChange={(e) => setPadding(Number(e.target.value))} className="native-range" />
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
                        border: bgColor === c ? '2px solid #49d3b0' : '1px solid rgba(255,255,255,0.25)',
                        cursor: 'pointer',
                      }}
                      aria-label={`Background ${c}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    style={{ width: 28, height: 24, border: 'none', background: 'transparent', cursor: 'pointer' }}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'slot' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', opacity: 0.8 }}>Slot #{selectedSlotIdx + 1} of {slotCount}</span>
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
              <input ref={fileInputRef} type="file" accept="image/*" multiple hidden onChange={handleUploadExtra} />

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
                        border: activeSlot.photoId === p.id ? '2px solid #49d3b0' : '1px solid rgba(255,255,255,0.18)',
                        cursor: 'pointer',
                      }}
                    >
                      <img src={p.thumbnailUrl} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </button>
                  ))}
                </div>
              </div>

              {/* Global apply & reset actions */}
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1, fontSize: '10px', padding: '6px 8px', borderRadius: 0 }}
                  onClick={applyEffectsGlobally}
                  title="Copy this slot's Duotone, Tone & Effects to every slot"
                >
                  <CopyCheck size={12} /> Apply to All Slots
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ fontSize: '10px', padding: '6px 8px', borderRadius: 0 }}
                  onClick={() => updateSlot(selectedSlotIdx, { effects: cloneSlotEffects(DEFAULT_SLOT_EFFECTS) })}
                  title="Reset effects for this slot"
                >
                  <RotateCcw size={12} /> Reset
                </button>
              </div>

              {/* Duotone (Canva-style custom shadow/highlight color map) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label style={{ fontSize: '10px', opacity: 0.85, fontWeight: 700 }}>DUOTONE</label>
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
                      title="Swap shadow and highlight colors"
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
                  label="Shadows"
                  value={activeSlot.effects.shadowColor}
                  onChange={(hex) =>
                    updateSlotEffect(selectedSlotIdx, { shadowColor: hex, duotoneEnabled: true })
                  }
                />

                <div>
                  <div className="label-row">
                    <label>Duotone Intensity</label>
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
              </div>

              {/* Manual Tone Controls */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <label style={{ fontSize: '10px', opacity: 0.85, fontWeight: 700 }}>TONE</label>
                <div>
                  <div className="label-row">
                    <label>Brightness</label>
                    <span className="mono-val">{activeSlot.effects.brightness}</span>
                  </div>
                  <input type="range" min={-100} max={100} value={activeSlot.effects.brightness} onChange={(e) => updateSlotEffect(selectedSlotIdx, { brightness: Number(e.target.value) })} className="native-range" />
                </div>
                <div>
                  <div className="label-row">
                    <label>Contrast</label>
                    <span className="mono-val">{activeSlot.effects.contrast}</span>
                  </div>
                  <input type="range" min={-100} max={100} value={activeSlot.effects.contrast} onChange={(e) => updateSlotEffect(selectedSlotIdx, { contrast: Number(e.target.value) })} className="native-range" />
                </div>
                <div>
                  <div className="label-row">
                    <label>Saturation</label>
                    <span className="mono-val">{activeSlot.effects.saturation}</span>
                  </div>
                  <input type="range" min={-100} max={100} value={activeSlot.effects.saturation} onChange={(e) => updateSlotEffect(selectedSlotIdx, { saturation: Number(e.target.value) })} className="native-range" />
                </div>
              </div>

              {/* Stylized Effects: Screen, Halation, Grain */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <label style={{ fontSize: '10px', opacity: 0.85, fontWeight: 700 }}>EFFECTS</label>
                <div>
                  <div className="label-row">
                    <label>Screen Glow</label>
                    <span className="mono-val">{activeSlot.effects.screen}%</span>
                  </div>
                  <input type="range" min={0} max={100} value={activeSlot.effects.screen} onChange={(e) => updateSlotEffect(selectedSlotIdx, { screen: Number(e.target.value) })} className="native-range" />
                </div>
                <div>
                  <div className="label-row">
                    <label>Halation / Bloom</label>
                    <span className="mono-val">{activeSlot.effects.halation}%</span>
                  </div>
                  <input type="range" min={0} max={100} value={activeSlot.effects.halation} onChange={(e) => updateSlotEffect(selectedSlotIdx, { halation: Number(e.target.value) })} className="native-range" />
                </div>
                <div>
                  <div className="label-row">
                    <label>Grain</label>
                    <span className="mono-val">{activeSlot.effects.grain}%</span>
                  </div>
                  <input type="range" min={0} max={100} value={activeSlot.effects.grain} onChange={(e) => updateSlotEffect(selectedSlotIdx, { grain: Number(e.target.value) })} className="native-range" />
                </div>
                <div>
                  <div className="label-row">
                    <label>Grain Size</label>
                    <span className="mono-val">{activeSlot.effects.grainSize}px</span>
                  </div>
                  <input type="range" min={1} max={6} step={1} value={activeSlot.effects.grainSize} onChange={(e) => updateSlotEffect(selectedSlotIdx, { grainSize: Number(e.target.value) })} className="native-range" />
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

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <label style={{ fontSize: '10px', opacity: 0.85, fontWeight: 700 }}>FRAMING</label>
                <div>
                  <div className="label-row">
                    <label>Slot Zoom</label>
                    <span className="mono-val">{activeSlot.zoom.toFixed(2)}×</span>
                  </div>
                  <input type="range" min={1} max={3} step={0.05} value={activeSlot.zoom} onChange={(e) => updateSlot(selectedSlotIdx, { zoom: Number(e.target.value) })} className="native-range" />
                </div>

                <div>
                  <div className="label-row">
                    <label>Pan Horizontal</label>
                    <span className="mono-val">{activeSlot.panX}</span>
                  </div>
                  <input type="range" min={-50} max={50} value={activeSlot.panX} onChange={(e) => updateSlot(selectedSlotIdx, { panX: Number(e.target.value) })} className="native-range" />
                </div>

                <div>
                  <div className="label-row">
                    <label>Pan Vertical</label>
                    <span className="mono-val">{activeSlot.panY}</span>
                  </div>
                  <input type="range" min={-50} max={50} value={activeSlot.panY} onChange={(e) => updateSlot(selectedSlotIdx, { panY: Number(e.target.value) })} className="native-range" />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'text' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  className="text-input"
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  placeholder="Enter text…"
                  style={{ flex: 1, padding: '6px 8px', fontSize: '12px', borderRadius: 0 }}
                />
                <button type="button" className="btn btn-primary" style={{ fontSize: '11px', borderRadius: 0 }} onClick={addTextOverlay}>
                  + Add
                </button>
              </div>

              {activeOverlay && activeOverlay.kind === 'text' && (
                <div style={{ padding: '10px', borderRadius: 0, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <input
                    type="text"
                    className="text-input"
                    value={activeOverlay.text}
                    onChange={(e) => updateOverlay(activeOverlay.id, { text: e.target.value })}
                    style={{ width: '100%', padding: '5px 8px', fontSize: '12px', borderRadius: 0 }}
                  />
                  <div className="segmented-row">
                    {(['space', 'plex', 'sans', 'serif'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={`seg-btn ${activeOverlay.font === f ? 'is-active' : ''}`}
                        style={{ fontSize: '10px', borderRadius: 0 }}
                        onClick={() => updateOverlay(activeOverlay.id, { font: f })}
                      >
                        {f.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <div>
                    <div className="label-row">
                      <label>Size</label>
                      <span className="mono-val">{activeOverlay.size}px</span>
                    </div>
                    <input type="range" min={16} max={96} value={activeOverlay.size} onChange={(e) => updateOverlay(activeOverlay.id, { size: Number(e.target.value) })} className="native-range" />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input type="color" value={activeOverlay.color} onChange={(e) => updateOverlay(activeOverlay.id, { color: e.target.value })} />
                      <button
                        type="button"
                        className={`btn btn-ghost ${activeOverlay.pill ? 'is-active' : ''}`}
                        style={{ fontSize: '10px', borderRadius: 0 }}
                        onClick={() => updateOverlay(activeOverlay.id, { pill: !activeOverlay.pill })}
                      >
                        BG Box
                      </button>
                    </div>
                    <button type="button" className="btn btn-ghost" style={{ color: '#ff6b6b', fontSize: '11px', borderRadius: 0 }} onClick={() => deleteOverlay(activeOverlay.id)}>
                      <Trash2 size={12} /> Remove
                    </button>
                  </div>
                </div>
              )}

              {overlays.filter((o) => o.kind === 'text').length > 0 && (
                <p style={{ fontSize: '10px', opacity: 0.6 }}>Tip: Drag text directly on the canvas.</p>
              )}
            </div>
          )}

          {activeTab === 'stickers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                {STICKER_PRESETS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '8px 4px', fontSize: s.isBadge ? '10px' : '18px', justifyContent: 'center', borderRadius: 0 }}
                    onClick={() => addStickerOverlay(s.label, s.isBadge)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {activeOverlay && activeOverlay.kind === 'sticker' && (
                <div style={{ padding: '10px', borderRadius: 0, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div className="label-row">
                    <label>Sticker Size ({activeOverlay.label})</label>
                    <span className="mono-val">{activeOverlay.size}px</span>
                  </div>
                  <input type="range" min={24} max={140} value={activeOverlay.size} onChange={(e) => updateOverlay(activeOverlay.id, { size: Number(e.target.value) })} className="native-range" />
                  <button type="button" className="btn btn-ghost" style={{ color: '#ff6b6b', fontSize: '11px', alignSelf: 'flex-end', borderRadius: 0 }} onClick={() => deleteOverlay(activeOverlay.id)}>
                    <Trash2 size={12} /> Remove Sticker
                  </button>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
