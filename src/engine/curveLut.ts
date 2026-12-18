import { ColorGrading3Way, CurvePoint, ToneCurves } from '../types/editor';

export const DEFAULT_CURVE_POINTS: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 1, y: 1 },
];

export function createDefaultCurves(): ToneCurves {
  return {
    rgb: DEFAULT_CURVE_POINTS.map((p) => ({ ...p })),
    r: DEFAULT_CURVE_POINTS.map((p) => ({ ...p })),
    g: DEFAULT_CURVE_POINTS.map((p) => ({ ...p })),
    b: DEFAULT_CURVE_POINTS.map((p) => ({ ...p })),
  };
}

export function createDefaultColorGrade(): ColorGrading3Way {
  return {
    shadows: { hue: 210, amount: 0, luma: 0 },
    midtones: { hue: 35, amount: 0, luma: 0 },
    highlights: { hue: 45, amount: 0, luma: 0 },
  };
}

/**
 * Evaluates a sorted set of curve control points at 256 uniformly spaced x values (0..1)
 * using Fritsch-Carlson monotone cubic Hermite interpolation (no ringing/overshoot).
 */
export function sampleCurve256(pointsInput: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  const pts = [...pointsInput]
    .map((p) => ({
      x: Math.min(1, Math.max(0, p.x)),
      y: Math.min(1, Math.max(0, p.y)),
    }))
    .sort((a, b) => a.x - b.x);

  if (pts.length === 0) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }

  if (pts.length === 1) {
    const v = Math.round(pts[0].y * 255);
    lut.fill(v);
    return lut;
  }

  // Deduplicate identical x coordinates gently
  const clean: CurvePoint[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].x - clean[clean.length - 1].x > 0.001) {
      clean.push(pts[i]);
    }
  }
  if (clean.length < 2) {
    const v = Math.round(clean[0].y * 255);
    lut.fill(v);
    return lut;
  }

  const n = clean.length;
  const dxs: number[] = [];
  const dys: number[] = [];
  const ms: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const dx = clean[i + 1].x - clean[i].x;
    const dy = clean[i + 1].y - clean[i].y;
    dxs.push(dx);
    dys.push(dy);
    ms.push(dy / dx);
  }

  // Compute tangents with Fritsch-Carlson monotonicity constraint
  const c1s: number[] = [ms[0]];
  for (let i = 0; i < dxs.length - 1; i++) {
    const m = ms[i];
    const mNext = ms[i + 1];
    if (m * mNext <= 0) {
      c1s.push(0);
    } else {
      const dx = dxs[i];
      const dxNext = dxs[i + 1];
      const common = dx + dxNext;
      c1s.push((3 * common) / ((common + dxNext) / m + (common + dx) / mNext));
    }
  }
  c1s.push(ms[ms.length - 1]);

  // Evaluate 0..255
  let seg = 0;
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    if (x <= clean[0].x) {
      lut[i] = Math.round(Math.min(1, Math.max(0, clean[0].y)) * 255);
      continue;
    }
    if (x >= clean[n - 1].x) {
      lut[i] = Math.round(Math.min(1, Math.max(0, clean[n - 1].y)) * 255);
      continue;
    }

    while (seg < n - 2 && x > clean[seg + 1].x) {
      seg++;
    }

    const x0 = clean[seg].x;
    const y0 = clean[seg].y;
    const y1 = clean[seg + 1].y;
    const h = dxs[seg];
    const t = (x - x0) / h;
    const t2 = t * t;
    const t3 = t2 * t;

    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    const y = h00 * y0 + h10 * h * c1s[seg] + h01 * y1 + h11 * h * c1s[seg + 1];
    lut[i] = Math.round(Math.min(1, Math.max(0, y)) * 255);
  }

  return lut;
}

/**
 * Builds a 256x1 RGBA8 texture buffer: R, G, B channels + A (Master RGB curve).
 */
export function buildCurveLutRgba(curves: ToneCurves): Uint8Array {
  const rLut = sampleCurve256(curves.r);
  const gLut = sampleCurve256(curves.g);
  const bLut = sampleCurve256(curves.b);
  const rgbLut = sampleCurve256(curves.rgb);

  const rgba = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const idx = i * 4;
    rgba[idx] = rLut[i];
    rgba[idx + 1] = gLut[i];
    rgba[idx + 2] = bLut[i];
    rgba[idx + 3] = rgbLut[i];
  }
  return rgba;
}

export function isCurveDefault(points: CurvePoint[]): boolean {
  if (points.length !== 2) return false;
  return (
    Math.abs(points[0].x) < 0.002 &&
    Math.abs(points[0].y) < 0.002 &&
    Math.abs(points[1].x - 1) < 0.002 &&
    Math.abs(points[1].y - 1) < 0.002
  );
}

export function areCurvesDefault(curves: ToneCurves): boolean {
  return (
    isCurveDefault(curves.rgb) &&
    isCurveDefault(curves.r) &&
    isCurveDefault(curves.g) &&
    isCurveDefault(curves.b)
  );
}

export function isColorGradeDefault(grade: ColorGrading3Way): boolean {
  return (
    grade.shadows.amount === 0 &&
    grade.shadows.luma === 0 &&
    grade.midtones.amount === 0 &&
    grade.midtones.luma === 0 &&
    grade.highlights.amount === 0 &&
    grade.highlights.luma === 0
  );
}
