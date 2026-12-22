import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Grid2x2,
  ImagePlus,
  Layers,
  Shuffle,
  Smile,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { BatchPhotoItem } from '../types/editor';

interface CollageModalProps {
  isOpen: boolean;
  batchItems: BatchPhotoItem[];
  onClose: () => void;
}

type LayoutId =
  | '2x1'
  | '1x2'
  | '2x2'
  | '3x1'
  | '1x3'
  | '3x2'
  | '3x3'
  | 'hero-left'
  | 'hero-top';

type AspectId = '1:1' | '4:5' | '4:3' | '16:9' | '9:16';

type SlotEffectId =
  | 'normal'
  | 'mono'
  | 'mono-hi'
  | 'cool-90s'
  | 'warm-film'
  | 'sepia'
  | 'fade'
  | 'vivid'
  | 'duotone';

interface CellRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SlotState {
  photoId: string | null;
  effect: SlotEffectId;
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

const LAYOUTS: { id: LayoutId; label: string; cells: CellRect[] }[] = [
  {
    id: '2x1',
    label: '2×1',
    cells: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ],
  },
  {
    id: '1x2',
    label: '1×2',
    cells: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 },
    ],
  },
  {
    id: '2x2',
    label: '2×2',
    cells: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
  {
    id: '3x1',
    label: '3×1',
    cells: [
      { x: 0, y: 0, w: 1 / 3, h: 1 },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 1 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 1 },
    ],
  },
  {
    id: '1x3',
    label: '1×3',
    cells: [
      { x: 0, y: 0, w: 1, h: 1 / 3 },
      { x: 0, y: 1 / 3, w: 1, h: 1 / 3 },
      { x: 0, y: 2 / 3, w: 1, h: 1 / 3 },
    ],
  },
  {
    id: 'hero-left',
    label: '1+2',
    cells: [
      { x: 0, y: 0, w: 0.6, h: 1 },
      { x: 0.6, y: 0, w: 0.4, h: 0.5 },
      { x: 0.6, y: 0.5, w: 0.4, h: 0.5 },
    ],
  },
  {
    id: 'hero-top',
    label: '2+1',
    cells: [
      { x: 0, y: 0, w: 1, h: 0.58 },
      { x: 0, y: 0.58, w: 0.5, h: 0.42 },
      { x: 0.5, y: 0.58, w: 0.5, h: 0.42 },
    ],
  },
  {
    id: '3x2',
    label: '3×2',
    cells: [
      { x: 0, y: 0, w: 1 / 3, h: 0.5 },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 0.5 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 0.5 },
      { x: 0, y: 0.5, w: 1 / 3, h: 0.5 },
      { x: 1 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
      { x: 2 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
    ],
  },
  {
    id: '3x3',
    label: '3×3',
    cells: Array.from({ length: 9 }, (_, i) => ({
      x: (i % 3) / 3,
      y: Math.floor(i / 3) / 3,
      w: 1 / 3,
      h: 1 / 3,
    })),
  },
];

const ASPECTS: { id: AspectId; label: string; ratio: number }[] = [
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
];

const EFFECTS: { id: SlotEffectId; label: string; css: string }[] = [
  { id: 'normal', label: 'Normal', css: 'none' },
  { id: 'mono', label: 'B&W', css: 'grayscale(100%) contrast(1.06)' },
  { id: 'mono-hi', label: 'Hi-Con B&W', css: 'grayscale(100%) contrast(1.38) brightness(0.98)' },
  { id: 'cool-90s', label: '90s Cool', css: 'saturate(0.92) contrast(1.12) hue-rotate(-8deg) brightness(1.02)' },
  { id: 'warm-film', label: 'Warm Film', css: 'sepia(0.22) saturate(1.15) contrast(1.06)' },
  { id: 'sepia', label: 'Sepia', css: 'sepia(0.85) contrast(1.05)' },
  { id: 'fade', label: 'Fade Matte', css: 'contrast(0.84) brightness(1.08) saturate(0.82)' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.42) contrast(1.1)' },
  { id: 'duotone', label: 'Cyan Tint', css: 'grayscale(100%) sepia(0.35) hue-rotate(155deg) saturate(1.8)' },
];

const BG_SWATCHES = ['#0a0c10', '#ffffff', '#1a1f28', '#f4f1ea', '#0e2424'];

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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export const CollageModal: React.FC<CollageModalProps> = ({ isOpen, batchItems, onClose }) => {
  const [layoutId, setLayoutId] = useState<LayoutId>('2x2');
  const [aspectId, setAspectId] = useState<AspectId>('1:1');
  const [bgColor, setBgColor] = useState('#0a0c10');
  const [gap, setGap] = useState(14);
  const [padding, setPadding] = useState(18);
  const [radius, setRadius] = useState(10);
  const [exportWidth, setExportWidth] = useState<1080 | 1600 | 2400>(1600);
  const [exportFormat, setExportFormat] = useState<'image/png' | 'image/jpeg'>('image/jpeg');
  const [activeTab, setActiveTab] = useState<'layout' | 'slot' | 'text' | 'stickers'>('layout');

  const [extraPhotos, setExtraPhotos] = useState<BatchPhotoItem[]>([]);
  const allPhotos = useMemo(() => [...batchItems, ...extraPhotos], [batchItems, extraPhotos]);

  const [slots, setSlots] = useState<SlotState[]>(() =>
    Array.from({ length: 9 }, (_, i) => ({
      photoId: batchItems[i]?.id ?? null,
      effect: 'normal',
      zoom: 1,
      panX: 0,
      panY: 0,
    }))
  );
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(0);

  const [overlays, setOverlays] = useState<OverlayItem[]>([]);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [newText, setNewText] = useState('MD // 2003');
  const [draggingOverlayId, setDraggingOverlayId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const layout = useMemo(
    () => LAYOUTS.find((l) => l.id === layoutId) ?? LAYOUTS[2],
    [layoutId]
  );
  const aspect = useMemo(
    () => ASPECTS.find((a) => a.id === aspectId) ?? ASPECTS[0],
    [aspectId]
  );

  // Auto-fill empty slots when opening modal with new batch items
  useEffect(() => {
    if (!isOpen) return;
    setSlots((prev) =>
      prev.map((slot, idx) => {
        if (slot.photoId && allPhotos.some((p) => p.id === slot.photoId)) return slot;
        const candidate = batchItems[idx % Math.max(1, batchItems.length)];
        return { ...slot, photoId: candidate?.id ?? null };
      })
    );
  }, [isOpen, batchItems]); // eslint-disable-line react-hooks/exhaustive-deps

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
      const r = radius * scale;

      // Background
      ctx.save();
      ctx.filter = 'none';
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, widthPx, heightPx);

      const innerW = Math.max(1, widthPx - pad * 2);
      const innerH = Math.max(1, heightPx - pad * 2);

      // Draw each cell
      layout.cells.forEach((cell, idx) => {
        const slot = slots[idx] ?? { photoId: null, effect: 'normal', zoom: 1, panX: 0, panY: 0 };
        const cx = pad + cell.x * innerW + g / 2;
        const cy = pad + cell.y * innerH + g / 2;
        const cw = Math.max(1, cell.w * innerW - g);
        const ch = Math.max(1, cell.h * innerH - g);

        ctx.save();
        drawRoundedRect(ctx, cx, cy, cw, ch, r);
        ctx.clip();

        const photo = allPhotos.find((p) => p.id === slot.photoId) ?? null;
        if (photo) {
          const eff = EFFECTS.find((e) => e.id === slot.effect) ?? EFFECTS[0];
          ctx.filter = eff.css;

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
          const dx = cx + (cw - drawW) / 2 - (slot.panX / 50) * Math.max(0, maxShiftX);
          const dy = cy + (ch - drawH) / 2 - (slot.panY / 50) * Math.max(0, maxShiftY);

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(photo.element, dx, dy, drawW, drawH);
          ctx.filter = 'none';
        } else {
          ctx.fillStyle = '#151922';
          ctx.fillRect(cx, cy, cw, ch);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.font = `${Math.round(28 * scale)}px "IBM Plex Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`+${idx + 1}`, cx + cw / 2, cy + ch / 2);
        }
        ctx.restore();

        // Highlight selected slot on preview only (not on high-res export)
        if (targetCanvas === canvasRef.current && idx === selectedSlotIdx) {
          ctx.save();
          drawRoundedRect(ctx, cx, cy, cw, ch, r);
          ctx.strokeStyle = '#49d3b0';
          ctx.lineWidth = Math.max(2, 3 * scale);
          ctx.stroke();
          ctx.restore();
        }
      });

      // Draw Text & Sticker overlays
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
            const ph = fontSize * 1.45;
            ctx.fillStyle = 'rgba(10, 12, 16, 0.78)';
            drawRoundedRect(ctx, ox - pw / 2, oy - ph / 2, pw, ph, ph * 0.35);
            ctx.fill();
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
            ctx.fillStyle = ov.label.includes('REC') ? 'rgba(200, 34, 42, 0.92)' : 'rgba(15, 19, 26, 0.86)';
            ctx.strokeStyle = 'rgba(255,255,255,0.65)';
            ctx.lineWidth = Math.max(1, 2 * scale);
            drawRoundedRect(ctx, ox - pw / 2, oy - ph / 2, pw, ph, 6 * scale);
            ctx.fill();
            ctx.stroke();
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
    [allPhotos, aspect.ratio, bgColor, gap, layout.cells, overlays, padding, radius, selectedOverlayId, selectedSlotIdx, slots]
  );

  // Re-render preview canvas whenever state changes
  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    renderCollageToCanvas(canvasRef.current, 720);
  }, [isOpen, renderCollageToCanvas]);

  if (!isOpen) return null;

  const activeSlot = slots[selectedSlotIdx] ?? slots[0];
  const activeOverlay = overlays.find((o) => o.id === selectedOverlayId) ?? null;

  const updateSlot = (idx: number, patch: Partial<SlotState>) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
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
      const count = layout.cells.length;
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
    // Check overlay hit first (reverse order so top-most wins)
    for (let i = overlays.length - 1; i >= 0; i--) {
      const ov = overlays[i];
      if (Math.hypot(nx - ov.x, ny - ov.y) < 0.09) {
        setSelectedOverlayId(ov.id);
        setDraggingOverlayId(ov.id);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    // Otherwise select clicked grid cell
    setSelectedOverlayId(null);
    const cellIdx = layout.cells.findIndex(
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
        a.download = `md-editor-collage-${layoutId}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },
      exportFormat,
      exportFormat === 'image/jpeg' ? 0.94 : undefined
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: '1040px', width: '96vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Grid2x2 size={16} />
            Photo Grid & Collage Studio
          </h3>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '16px',
            padding: '14px 16px',
            overflowY: 'auto',
            flex: 1,
          }}
        >
          {/* Left: Live Canvas Preview */}
          <div
            style={{
              flex: '1 1 360px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#080a0e',
              borderRadius: '10px',
              padding: '14px',
              border: '1px solid rgba(255,255,255,0.08)',
              minHeight: '300px',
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
                maxHeight: '58vh',
                borderRadius: '6px',
                cursor: draggingOverlayId ? 'grabbing' : 'pointer',
                touchAction: 'none',
                boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
              }}
            />
            <p style={{ fontSize: '10px', opacity: 0.55, marginTop: '8px', textAlign: 'center' }}>
              Tap a photo cell to edit effects/framing · Drag text or stickers to reposition
            </p>
          </div>

          {/* Right: Controls */}
          <div style={{ flex: '1 1 300px', maxWidth: '380px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="segmented-row">
              <button type="button" className={`seg-btn ${activeTab === 'layout' ? 'is-active' : ''}`} onClick={() => setActiveTab('layout')}>
                <Grid2x2 size={12} /> Layout
              </button>
              <button type="button" className={`seg-btn ${activeTab === 'slot' ? 'is-active' : ''}`} onClick={() => setActiveTab('slot')}>
                <Layers size={12} /> Slot {selectedSlotIdx + 1}
              </button>
              <button type="button" className={`seg-btn ${activeTab === 'text' ? 'is-active' : ''}`} onClick={() => setActiveTab('text')}>
                <Type size={12} /> Text
              </button>
              <button type="button" className={`seg-btn ${activeTab === 'stickers' ? 'is-active' : ''}`} onClick={() => setActiveTab('stickers')}>
                <Smile size={12} /> Stickers
              </button>
            </div>

            {activeTab === 'layout' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 4 }}>GRID LAYOUT</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px' }}>
                    {LAYOUTS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        className={`seg-btn ${layoutId === l.id ? 'is-active' : ''}`}
                        onClick={() => {
                          setLayoutId(l.id);
                          if (selectedSlotIdx >= l.cells.length) setSelectedSlotIdx(0);
                        }}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 4 }}>ASPECT RATIO</label>
                  <div className="segmented-row">
                    {ASPECTS.map((a) => (
                      <button key={a.id} type="button" className={`seg-btn ${aspectId === a.id ? 'is-active' : ''}`} onClick={() => setAspectId(a.id)}>
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" className="btn btn-secondary" style={{ flex: 1, fontSize: '11px' }} onClick={handleAutoFill}>
                    Auto-Fill Batch
                  </button>
                  <button type="button" className="btn btn-ghost" style={{ fontSize: '11px' }} onClick={handleShuffle}>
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
                  <div className="label-row">
                    <label>Corner Radius</label>
                    <span className="mono-val">{radius}px</span>
                  </div>
                  <input type="range" min={0} max={40} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="native-range" />
                </div>

                <div>
                  <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 4 }}>BACKGROUND</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {BG_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setBgColor(c)}
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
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

            {activeTab === 'slot' && activeSlot && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', opacity: 0.8 }}>Editing Slot #{selectedSlotIdx + 1}</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-secondary" style={{ fontSize: '11px', padding: '4px 8px' }} onClick={() => fileInputRef.current?.click()}>
                      <ImagePlus size={12} /> Upload
                    </button>
                    <button type="button" className="btn btn-ghost" style={{ fontSize: '11px', padding: '4px 8px' }} onClick={() => updateSlot(selectedSlotIdx, { photoId: null })}>
                      Clear
                    </button>
                  </div>
                </div>
                <input ref={fileInputRef} type="file" accept="image/*" multiple hidden onChange={handleUploadExtra} />

                <div>
                  <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 4 }}>PICK PHOTO</label>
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
                          borderRadius: '6px',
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

                <div>
                  <label style={{ fontSize: '10px', opacity: 0.7, display: 'block', marginBottom: 4 }}>SLOT EFFECT / FILTER</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px' }}>
                    {EFFECTS.map((eff) => (
                      <button
                        key={eff.id}
                        type="button"
                        className={`seg-btn ${activeSlot.effect === eff.id ? 'is-active' : ''}`}
                        style={{ fontSize: '10px', padding: '6px 4px' }}
                        onClick={() => updateSlot(selectedSlotIdx, { effect: eff.id })}
                      >
                        {eff.label}
                      </button>
                    ))}
                  </div>
                </div>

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
                    style={{ flex: 1, padding: '6px 8px', fontSize: '12px' }}
                  />
                  <button type="button" className="btn btn-primary" style={{ fontSize: '11px' }} onClick={addTextOverlay}>
                    + Add
                  </button>
                </div>

                {activeOverlay && activeOverlay.kind === 'text' && (
                  <div style={{ padding: '10px', borderRadius: '8px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input
                      type="text"
                      className="text-input"
                      value={activeOverlay.text}
                      onChange={(e) => updateOverlay(activeOverlay.id, { text: e.target.value })}
                      style={{ width: '100%', padding: '5px 8px', fontSize: '12px' }}
                    />
                    <div className="segmented-row">
                      {(['space', 'plex', 'sans', 'serif'] as const).map((f) => (
                        <button key={f} type="button" className={`seg-btn ${activeOverlay.font === f ? 'is-active' : ''}`} style={{ fontSize: '10px' }} onClick={() => updateOverlay(activeOverlay.id, { font: f })}>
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
                        <button type="button" className={`btn btn-ghost ${activeOverlay.pill ? 'is-active' : ''}`} style={{ fontSize: '10px' }} onClick={() => updateOverlay(activeOverlay.id, { pill: !activeOverlay.pill })}>
                          BG Pill
                        </button>
                      </div>
                      <button type="button" className="btn btn-ghost" style={{ color: '#ff6b6b', fontSize: '11px' }} onClick={() => deleteOverlay(activeOverlay.id)}>
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                  </div>
                )}

                {overlays.filter((o) => o.kind === 'text').length > 0 && (
                  <p style={{ fontSize: '10px', opacity: 0.6 }}>Tip: Click and drag text directly on the collage preview.</p>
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
                      style={{ padding: '8px 4px', fontSize: s.isBadge ? '10px' : '18px', justifyContent: 'center' }}
                      onClick={() => addStickerOverlay(s.label, s.isBadge)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                {activeOverlay && activeOverlay.kind === 'sticker' && (
                  <div style={{ padding: '10px', borderRadius: '8px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div className="label-row">
                      <label>Sticker Size ({activeOverlay.label})</label>
                      <span className="mono-val">{activeOverlay.size}px</span>
                    </div>
                    <input type="range" min={24} max={140} value={activeOverlay.size} onChange={(e) => updateOverlay(activeOverlay.id, { size: Number(e.target.value) })} className="native-range" />
                    <button type="button" className="btn btn-ghost" style={{ color: '#ff6b6b', fontSize: '11px', alignSelf: 'flex-end' }} onClick={() => deleteOverlay(activeOverlay.id)}>
                      <Trash2 size={12} /> Remove Sticker
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer" style={{ flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginRight: 'auto' }}>
            <select
              value={exportWidth}
              onChange={(e) => setExportWidth(Number(e.target.value) as 1080 | 1600 | 2400)}
              className="text-input"
              style={{ padding: '5px 8px', fontSize: '11px' }}
            >
              <option value={1080}>1080px Wide</option>
              <option value={1600}>1600px Wide</option>
              <option value={2400}>2400px Wide</option>
            </select>
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as 'image/png' | 'image/jpeg')}
              className="text-input"
              style={{ padding: '5px 8px', fontSize: '11px' }}
            >
              <option value="image/jpeg">JPEG</option>
              <option value="image/png">PNG</option>
            </select>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn btn-primary" onClick={handleExport}>
            <Download size={14} /> Export Collage
          </button>
        </div>
      </div>
    </div>
  );
};
