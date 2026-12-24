export interface CurvePoint {
  x: number; // 0..1
  y: number; // 0..1
}

export interface ToneCurves {
  rgb: CurvePoint[];
  r: CurvePoint[];
  g: CurvePoint[];
  b: CurvePoint[];
}

export interface GradeWheel {
  hue: number; // 0..360 degrees
  amount: number; // 0..100 saturation/tint intensity
  luma: number; // -50..+50 luminance offset
}

export interface ColorGrading3Way {
  shadows: GradeWheel;
  midtones: GradeWheel;
  highlights: GradeWheel;
}

export interface SelectivePoint {
  id: string;
  x: number; // 0..1 normalized image X
  y: number; // 0..1 normalized image Y
  radius: number; // 10..85 (maps to 0.08..0.65)
  mode: 'auto' | 'manual';
  brightness: number; // -100..+100
  contrast: number; // -100..+100
  saturation: number; // -100..+100
  warmth: number; // -100..+100
}

export interface EditAdjustments {
  /** Exposure in UI units: -100 to +100 */
  exposure: number;
  /** Contrast in UI units: -100 to +100 */
  contrast: number;
  /** Highlights (-100 = roll-off / less highlights, +100 = boost / more highlights) */
  highlightRolloff: number;
  /** Shadows (-100 = deeper shadows, +100 = lifted shadows) */
  shadows: number;
  /** Saturation in UI units: -100 to +100 */
  saturation: number;
  /** Vibrance (protects skin & vivid tones): -100 to +100 */
  vibrance: number;
  /** White balance temperature (cool <-> warm): -100 to +100 */
  warmth: number;
  /** White balance tint (green <-> magenta): -100 to +100 */
  tint: number;
  /** Detail panel: Sharpen (0 to 100) */
  sharpen: number;
  /** Detail panel: Micro-contrast / Clarity (-100 to +100) */
  detail: number;
  /** Micro-softening / AI edge taming: 0 to 100 */
  softness: number;
  /** Fine film grain overlay: 0 to 100 */
  grain: number;
  /** Grain monochrome mode: 0 = color micro-variation, 1 = pure monochrome luminance */
  grainMono: number;
  /** Grain particle size: 0 (fine) to 100 (medium-coarse) */
  grainSize: number;
  /** Tames hyper-saturated synthetic AI chromas: 0 to 100 */
  chromaTame: number;
  /** Solid black anchor (0 = neutral, + = deeper solid blacks, - = slight lift): -50 to +50 */
  blackAnchor: number;
  /** Subtle 90s optical lens lateral chromatic aberration: 0 to 100 */
  chromaticAberration: number;
  /** Chromatic aberration fringe mode: 0 = R/B, 1 = Cyan/Magenta */
  caMode: number;
  /** 1990s Optics: Highlight halation & multicoated lens bloom: 0 to 100 */
  halation: number;
  /** 1990s Optics: Radial lens corner softness / field curvature: 0 to 100 */
  edgeSoftness: number;
  /** 1990s Optics: Natural corner light falloff (cos4 vignette): 0 to 100 */
  vignette: number;
  /** 1990s Optics: Wide-angle barrel (+) or telephoto pincushion (-) distortion: -50 to +50 */
  distortion: number;
  /** 90s Color Bias: Blue/Cyan punch (0 to 100) */
  blueCyanPunch: number;
  /** 90s Color Bias: Magenta/Pink richness (0 to 100) */
  magentaRichness: number;
  /** 90s Color Bias: Orange/Amber taming (0 to 100) */
  orangeTame: number;
  /** 90s Color Bias: Red/Crimson depth (0 to 100) */
  redCrimsonDepth: number;
  /** 90s Color Bias: Green/Emerald shift (-50 olive to +50 Fuji emerald) */
  greenEmeraldShift: number;
  /** 90s Color Bias: Yellow/Gold warmth (-50 tame to +50 golden) */
  yellowGoldWarmth: number;
  /** Parametric RGB + channel tone curves */
  curves: ToneCurves;
  /** 3-way Shadows / Midtones / Highlights color grading */
  colorGrade: ColorGrading3Way;
  /** Tritone color map (Shadows / Midtones / Highlights) */
  duotoneEnabled: number; // 0 or 1
  duotoneIntensity: number; // 0..100
  duotoneShadowColor: string; // #RRGGBB
  duotoneMidtoneColor: string; // #RRGGBB
  duotoneHighlightColor: string; // #RRGGBB
  /** Tritone texture overlay (0=Off, 1=Dot, 2=LED, 3=Canvas, 4=Scanline) */
  tritoneTextureType: number;
  tritoneTextureStrength: number; // 0..100
  tritoneTextureScale: number; // 2..16 px
  /** Screen Glow luminous lift (matches Grid Studio): 0 to 100 */
  screenGlow: number;
  /** Snapseed-style local selective control points */
  selectivePoints: SelectivePoint[];
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  category: 'built-in' | 'custom';
  adjustments: EditAdjustments;
  createdAt: string;
  updatedAt: string;
}

export interface SavedSessionState {
  activePresetId: string | null;
  adjustments: EditAdjustments;
  updatedAt: string;
}

export type AppMode = 'edit' | 'grid' | 'scale';

export type ScaleMode = 'enhance' | 'pure-resize';

export type ResampleMode = 'bilinear' | 'bicubic' | 'crisp' | 'smooth';

export interface ExportOptions {
  format: 'image/jpeg' | 'image/png';
  quality: number; // 0.1 to 1.0 for JPEG
  scale: number; // ratio relative to original width/height
  targetWidth?: number;
  targetHeight?: number;
  scaleMode?: ScaleMode;
  resampleMode?: ResampleMode;
}

export interface ImageMetadata {
  name: string;
  width: number;
  height: number;
  source: 'upload' | 'sample';
}

export interface BatchPhotoItem {
  id: string;
  name: string;
  width: number;
  height: number;
  source: 'upload' | 'sample';
  element: HTMLImageElement | HTMLCanvasElement;
  thumbnailUrl: string;
  selected: boolean;
  adjustments: EditAdjustments;
  activePresetId: string | null;
  objectUrl?: string;
  file?: File;
}

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export interface HistoryEntry {
  id: string;
  label: string;
  timestamp: number;
  adjustments: EditAdjustments;
  activePresetId: string | null;
}

export interface CloudUser {
  id: string;
  email: string;
}
