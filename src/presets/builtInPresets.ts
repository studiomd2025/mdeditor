import { createDefaultColorGrade, createDefaultCurves } from '../engine/curveLut';
import { EditAdjustments, Preset } from '../types/editor';

export const DEFAULT_ADJUSTMENTS: EditAdjustments = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  tint: 0,
  softness: 0,
  grain: 0,
  highlightRolloff: 0,
  chromaTame: 0,
  blackAnchor: 0,
  chromaticAberration: 0,
  blueCyanPunch: 0,
  magentaRichness: 0,
  orangeTame: 0,
  curves: createDefaultCurves(),
  colorGrade: createDefaultColorGrade(),
};

export function cloneAdjustments(src: EditAdjustments): EditAdjustments {
  return {
    ...src,
    curves: {
      rgb: src.curves.rgb.map((p) => ({ ...p })),
      r: src.curves.r.map((p) => ({ ...p })),
      g: src.curves.g.map((p) => ({ ...p })),
      b: src.curves.b.map((p) => ({ ...p })),
    },
    colorGrade: {
      shadows: { ...src.colorGrade.shadows },
      midtones: { ...src.colorGrade.midtones },
      highlights: { ...src.colorGrade.highlights },
    },
  };
}

export const BUILT_IN_PRESETS: Preset[] = [
  {
    id: '1990s-hd-look',
    name: '1990s HD Look',
    description:
      'Clean neutral-cool balance, solid blacks, balanced contrast, vivid natural punch, soft highlight roll-off, and fine grain.',
    category: 'built-in',
    adjustments: {
      exposure: 4,
      contrast: 18,
      saturation: 14,
      warmth: -10,
      tint: -3,
      softness: 12,
      grain: 18,
      highlightRolloff: 48,
      chromaTame: 14,
      blackAnchor: 16,
      chromaticAberration: 14,
      blueCyanPunch: 28,
      magentaRichness: 16,
      orangeTame: 14,
      curves: {
        rgb: [
          { x: 0, y: 0 },
          { x: 0.25, y: 0.22 },
          { x: 0.75, y: 0.78 },
          { x: 1, y: 0.98 },
        ],
        r: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        g: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        b: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
      },
      colorGrade: {
        shadows: { hue: 208, amount: 12, luma: -4 },
        midtones: { hue: 38, amount: 4, luma: 0 },
        highlights: { hue: 46, amount: 8, luma: 0 },
      },
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'grounded-desynthetic',
    name: 'Grounded / De-Synthetic',
    description:
      'Tames overly sharp AI edges with micro-softening, organic grain, gentle highlight roll-off, and natural chroma control.',
    category: 'built-in',
    adjustments: {
      exposure: -2,
      contrast: 6,
      saturation: -12,
      warmth: 4,
      tint: 2,
      softness: 34,
      grain: 28,
      highlightRolloff: 62,
      chromaTame: 48,
      blackAnchor: 8,
      chromaticAberration: 8,
      blueCyanPunch: 8,
      magentaRichness: 6,
      orangeTame: 32,
      curves: {
        rgb: [
          { x: 0, y: 0.01 },
          { x: 0.28, y: 0.27 },
          { x: 0.76, y: 0.76 },
          { x: 1, y: 0.96 },
        ],
        r: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        g: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        b: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
      },
      colorGrade: {
        shadows: { hue: 195, amount: 8, luma: 0 },
        midtones: { hue: 32, amount: 6, luma: 0 },
        highlights: { hue: 45, amount: 6, luma: -4 },
      },
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '90s-hd-grounded',
    name: '90s HD + Grounded',
    description:
      'Combines crisp 1990s motion-picture color punch and solid blacks with AI edge-softening and highlight compression.',
    category: 'built-in',
    adjustments: {
      exposure: 2,
      contrast: 14,
      saturation: 4,
      warmth: -8,
      tint: -2,
      softness: 28,
      grain: 26,
      highlightRolloff: 64,
      chromaTame: 38,
      blackAnchor: 15,
      chromaticAberration: 12,
      blueCyanPunch: 22,
      magentaRichness: 14,
      orangeTame: 26,
      curves: {
        rgb: [
          { x: 0, y: 0 },
          { x: 0.24, y: 0.22 },
          { x: 0.76, y: 0.78 },
          { x: 1, y: 0.97 },
        ],
        r: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        g: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        b: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
      },
      colorGrade: {
        shadows: { hue: 205, amount: 14, luma: -2 },
        midtones: { hue: 36, amount: 5, luma: 0 },
        highlights: { hue: 48, amount: 9, luma: -2 },
      },
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'clean-broadcast-94',
    name: 'Broadcast ’94',
    description:
      'Cool studio clarity, crisp contrast, subtle highlight bloom protection, and ultra-fine 35mm texture.',
    category: 'built-in',
    adjustments: {
      exposure: 6,
      contrast: 22,
      saturation: 8,
      warmth: -16,
      tint: -5,
      softness: 16,
      grain: 14,
      highlightRolloff: 42,
      chromaTame: 18,
      blackAnchor: 20,
      chromaticAberration: 18,
      blueCyanPunch: 34,
      magentaRichness: 20,
      orangeTame: 18,
      curves: createDefaultCurves(),
      colorGrade: {
        shadows: { hue: 215, amount: 16, luma: -4 },
        midtones: { hue: 200, amount: 5, luma: 2 },
        highlights: { hue: 50, amount: 6, luma: 0 },
      },
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export type ScalarAdjustmentKey = Exclude<keyof EditAdjustments, 'curves' | 'colorGrade'>;

export const ADJUSTMENT_META: {
  key: ScalarAdjustmentKey;
  label: string;
  bipolar?: boolean;
}[] = [
  { key: 'exposure', label: 'Exposure', bipolar: true },
  { key: 'contrast', label: 'Contrast', bipolar: true },
  { key: 'saturation', label: 'Saturation', bipolar: true },
  { key: 'warmth', label: 'Warmth', bipolar: true },
  { key: 'tint', label: 'Tint', bipolar: true },
  { key: 'blueCyanPunch', label: 'Blue / Cyan Punch' },
  { key: 'magentaRichness', label: 'Magenta / Pink Richness' },
  { key: 'orangeTame', label: 'Orange / Amber Taming' },
  { key: 'softness', label: 'Softness' },
  { key: 'grain', label: 'Grain' },
  { key: 'highlightRolloff', label: 'Highlight Roll-off' },
  { key: 'chromaTame', label: 'Chroma Taming' },
  { key: 'blackAnchor', label: 'Black Anchor', bipolar: true },
  { key: 'chromaticAberration', label: 'Chromatic Aberration' },
];
