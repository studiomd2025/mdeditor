export interface SlotEffects {
  duotoneEnabled: boolean;
  shadowColor: string;
  midtoneColor: string;
  highlightColor: string;
  duotoneIntensity: number; // 0..100
  textureType: number; // 0=Off, 1=Dot, 2=LED, 3=Canvas, 4=Scanline
  textureStrength: number; // 0..100
  textureScale: number; // 2..16 px
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  screen: number; // 0..100
  halation: number; // 0..100
  grain: number; // 0..100
  grainSize: number; // 1..6
  grainMono: boolean;
}

export const DEFAULT_SLOT_EFFECTS: SlotEffects = {
  duotoneEnabled: false,
  shadowColor: '#0c061f',
  midtoneColor: '#5b36d6',
  highlightColor: '#f5f2ff',
  duotoneIntensity: 100,
  textureType: 0,
  textureStrength: 0,
  textureScale: 6,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  screen: 0,
  halation: 0,
  grain: 0,
  grainSize: 1,
  grainMono: true,
};

export function cloneSlotEffects(src: SlotEffects): SlotEffects {
  return { ...src };
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RgbColor {
  const cleaned = hex.trim().replace(/^#/, '');
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { r: 0, g: 0, b: 0 };
  }
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// Fast deterministic hash returning -1..+1
function hashNoise(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  n = n ^ (n >>> 16);
  return ((n >>> 0) / 4294967295) * 2 - 1;
}

export function hasActiveSlotEffects(fx: SlotEffects): boolean {
  return (
    fx.duotoneEnabled ||
    (fx.textureType > 0 && fx.textureStrength > 0) ||
    fx.brightness !== 0 ||
    fx.contrast !== 0 ||
    fx.saturation !== 0 ||
    fx.screen > 0 ||
    fx.halation > 0 ||
    fx.grain > 0
  );
}

/**
 * Renders a photo into an offscreen canvas with custom Duotone, Tone, Screen, Halation, and Grain.
 */
export function renderSlotWithEffects(
  source: HTMLImageElement | HTMLCanvasElement,
  dx: number,
  dy: number,
  drawW: number,
  drawH: number,
  cellW: number,
  cellH: number,
  fx: SlotEffects,
  slotSeed: number
): HTMLCanvasElement {
  const w = Math.max(1, Math.round(cellW));
  const h = Math.max(1, Math.round(cellH));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) return work;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, dx, dy, drawW, drawH);

  const needsPixelPass =
    fx.duotoneEnabled ||
    (fx.textureType > 0 && fx.textureStrength > 0) ||
    fx.brightness !== 0 ||
    fx.contrast !== 0 ||
    fx.saturation !== 0 ||
    fx.screen > 0 ||
    fx.grain > 0;

  if (needsPixelPass) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    const brightOffset = fx.brightness * 1.45;
    const cVal = fx.contrast * 1.8;
    const contrastFactor =
      fx.contrast !== 0 ? (259 * (cVal + 255)) / (255 * (259 - cVal)) : 1;
    const satFactor = 1 + fx.saturation / 100;

    const shadowRgb = hexToRgb(fx.shadowColor);
    const midRgb = hexToRgb(fx.midtoneColor);
    const highRgb = hexToRgb(fx.highlightColor);
    const duoMix = fx.duotoneEnabled ? Math.max(0, Math.min(1, fx.duotoneIntensity / 100)) : 0;

    const screenAmt = Math.max(0, Math.min(1, fx.screen / 100));
    const texType = fx.textureType | 0;
    const texAmt = texType > 0 ? Math.max(0, Math.min(1, fx.textureStrength / 100)) : 0;
    const texCell = Math.max(2, Math.min(16, Math.round(fx.textureScale || 6)));
    const grainAmp = (fx.grain / 100) * 115;
    const grainBlock = Math.max(1, Math.round(fx.grainSize));
    const useMono = fx.grainMono;

    for (let y = 0; y < h; y++) {
      const gy = Math.floor(y / grainBlock);
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x++) {
        const i = rowOffset + x * 4;
        let r = data[i];
        let g = data[i + 1];
        let b = data[i + 2];

        // 1. Brightness
        if (brightOffset !== 0) {
          r += brightOffset;
          g += brightOffset;
          b += brightOffset;
        }

        // 2. Contrast
        if (fx.contrast !== 0) {
          r = contrastFactor * (r - 128) + 128;
          g = contrastFactor * (g - 128) + 128;
          b = contrastFactor * (b - 128) + 128;
        }

        // Clamp before chroma/duotone mapping
        r = r < 0 ? 0 : r > 255 ? 255 : r;
        g = g < 0 ? 0 : g > 255 ? 255 : g;
        b = b < 0 ? 0 : b > 255 ? 255 : b;

        // 3. Saturation
        if (fx.saturation !== 0) {
          const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          r = luma + (r - luma) * satFactor;
          g = luma + (g - luma) * satFactor;
          b = luma + (b - luma) * satFactor;
          r = r < 0 ? 0 : r > 255 ? 255 : r;
          g = g < 0 ? 0 : g > 255 ? 255 : g;
          b = b < 0 ? 0 : b > 255 ? 255 : b;
        }

        // 4. Tritone mapping (Shadows -> Midtones -> Highlights by luminance)
        if (duoMix > 0) {
          const t = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          let dr: number;
          let dg: number;
          let db: number;
          if (t < 0.5) {
            const k = t * 2;
            dr = shadowRgb.r + (midRgb.r - shadowRgb.r) * k;
            dg = shadowRgb.g + (midRgb.g - shadowRgb.g) * k;
            db = shadowRgb.b + (midRgb.b - shadowRgb.b) * k;
          } else {
            const k = (t - 0.5) * 2;
            dr = midRgb.r + (highRgb.r - midRgb.r) * k;
            dg = midRgb.g + (highRgb.g - midRgb.g) * k;
            db = midRgb.b + (highRgb.b - midRgb.b) * k;
          }
          r = r + (dr - r) * duoMix;
          g = g + (dg - g) * duoMix;
          b = b + (db - b) * duoMix;
        }

        // 5. Screen (luminous highlight/midtone lift)
        if (screenAmt > 0) {
          const nr = r / 255;
          const ng = g / 255;
          const nb = b / 255;
          const sr = 1 - (1 - nr) * (1 - nr * screenAmt);
          const sg = 1 - (1 - ng) * (1 - ng * screenAmt);
          const sb = 1 - (1 - nb) * (1 - nb * screenAmt);
          r = sr * 255;
          g = sg * 255;
          b = sb * 255;
        }

        // 6. Texture (Halftone Dot, LED Grid, Canvas Weave, Scanlines)
        if (texAmt > 0) {
          let pattern = 1;
          if (texType === 1) {
            // Halftone dot: dot radius driven by darkness (1 - luma)
            const lumaNorm = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
            const fxCell = ((x % texCell) + 0.5) / texCell - 0.5;
            const fyCell = ((y % texCell) + 0.5) / texCell - 0.5;
            const dist = Math.hypot(fxCell, fyCell);
            const dotR = Math.max(0.08, Math.sqrt(Math.max(0, 1 - lumaNorm)) * 0.62);
            const inDot = dist < dotR ? 0 : 1;
            const dotShade = inDot ? 1.08 : 0.62;
            pattern = 1 + (dotShade - 1) * texAmt;
          } else if (texType === 2) {
            // LED matrix grid
            const fxCell = ((x % texCell) + 0.5) / texCell - 0.5;
            const fyCell = ((y % texCell) + 0.5) / texCell - 0.5;
            const dist = Math.hypot(fxCell, fyCell);
            const mask = dist < 0.36 ? 1.12 : 0.42;
            pattern = 1 + (mask - 1) * texAmt;
          } else if (texType === 3) {
            // Canvas crosshatch weave
            const u = (x % texCell) / texCell;
            const v = (y % texCell) / texCell;
            const waveX = Math.sin(u * Math.PI * 2) * 0.5 + 0.5;
            const waveY = Math.sin(v * Math.PI * 2) * 0.5 + 0.5;
            const weave = 0.72 + 0.28 * (waveX * 0.55 + waveY * 0.45);
            pattern = 1 + (weave - 1) * texAmt;
          } else if (texType === 4) {
            // Broadcast scanlines
            const line = Math.floor(y / Math.max(1, Math.round(texCell * 0.5))) % 2 === 0 ? 1.06 : 0.64;
            pattern = 1 + (line - 1) * texAmt;
          }
          r *= pattern;
          g *= pattern;
          b *= pattern;
        }

        // 7. Grain (stipple / film noise)
        if (grainAmp > 0) {
          const gx = Math.floor(x / grainBlock);
          if (useMono) {
            const n = hashNoise(gx, gy, slotSeed) * grainAmp;
            r += n;
            g += n;
            b += n;
          } else {
            r += hashNoise(gx, gy, slotSeed + 11) * grainAmp;
            g += hashNoise(gx, gy, slotSeed + 23) * grainAmp;
            b += hashNoise(gx, gy, slotSeed + 37) * grainAmp;
          }
        }

        data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
        data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
        data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  // 7. Halation / Bloom (soft screen-blended glow over bright areas)
  if (fx.halation > 0) {
    const blurPx = Math.max(2, Math.round((fx.halation / 100) * Math.min(w, h) * 0.045));
    const glow = document.createElement('canvas');
    glow.width = w;
    glow.height = h;
    const gctx = glow.getContext('2d');
    if (gctx) {
      gctx.filter = `blur(${blurPx}px) brightness(${(1 + (fx.halation / 100) * 0.45).toFixed(2)}) contrast(1.22)`;
      gctx.drawImage(work, 0, 0);
      gctx.filter = 'none';

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.88, (fx.halation / 100) * 0.78);
      ctx.drawImage(glow, 0, 0);
      ctx.restore();
    }
  }

  return work;
}
