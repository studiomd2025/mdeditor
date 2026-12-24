import { EditAdjustments, ExportOptions, Preset } from '../types/editor';
import { buildCurveLutRgba } from './curveLut';
import { FRAGMENT_SHADER_SOURCE, VERTEX_SHADER_SOURCE } from './shaders';
import { hexToRgb } from './slotEffects';

interface UniformLocations {
  u_image: WebGLUniformLocation | null;
  u_curveLut: WebGLUniformLocation | null;
  u_resolution: WebGLUniformLocation | null;
  u_texelSize: WebGLUniformLocation | null;
  u_exposure: WebGLUniformLocation | null;
  u_contrast: WebGLUniformLocation | null;
  u_saturation: WebGLUniformLocation | null;
  u_vibrance: WebGLUniformLocation | null;
  u_warmth: WebGLUniformLocation | null;
  u_tint: WebGLUniformLocation | null;
  u_sharpen: WebGLUniformLocation | null;
  u_detail: WebGLUniformLocation | null;
  u_softness: WebGLUniformLocation | null;
  u_grain: WebGLUniformLocation | null;
  u_grainMono: WebGLUniformLocation | null;
  u_grainSize: WebGLUniformLocation | null;
  u_highlightRolloff: WebGLUniformLocation | null;
  u_shadows: WebGLUniformLocation | null;
  u_chromaTame: WebGLUniformLocation | null;
  u_blackAnchor: WebGLUniformLocation | null;
  u_chromaticAberration: WebGLUniformLocation | null;
  u_caMode: WebGLUniformLocation | null;
  u_halation: WebGLUniformLocation | null;
  u_edgeSoftness: WebGLUniformLocation | null;
  u_vignette: WebGLUniformLocation | null;
  u_distortion: WebGLUniformLocation | null;
  u_blueCyanPunch: WebGLUniformLocation | null;
  u_magentaRichness: WebGLUniformLocation | null;
  u_orangeTame: WebGLUniformLocation | null;
  u_redCrimsonDepth: WebGLUniformLocation | null;
  u_greenEmeraldShift: WebGLUniformLocation | null;
  u_yellowGoldWarmth: WebGLUniformLocation | null;
  u_shadowTint: WebGLUniformLocation | null;
  u_shadowLuma: WebGLUniformLocation | null;
  u_midTint: WebGLUniformLocation | null;
  u_midLuma: WebGLUniformLocation | null;
  u_highTint: WebGLUniformLocation | null;
  u_highLuma: WebGLUniformLocation | null;
  u_duotoneAmount: WebGLUniformLocation | null;
  u_duotoneShadow: WebGLUniformLocation | null;
  u_duotoneMidtone: WebGLUniformLocation | null;
  u_duotoneHighlight: WebGLUniformLocation | null;
  u_tritoneTexType: WebGLUniformLocation | null;
  u_tritoneTexStrength: WebGLUniformLocation | null;
  u_tritoneTexScale: WebGLUniformLocation | null;
  u_screenGlow: WebGLUniformLocation | null;
  u_selCount: WebGLUniformLocation | null;
  u_selPreviewIdx: WebGLUniformLocation | null;
  u_selGeom: WebGLUniformLocation | null;
  u_selAdj: WebGLUniformLocation | null;
  u_bypass: WebGLUniformLocation | null;
  u_splitX: WebGLUniformLocation | null;
  u_grainSeed: WebGLUniformLocation | null;
}

/**
 * Converts a wheel hue (0..360) and intensity (0..100) into a zero-mean RGB tint vector.
 */
function wheelToTintVec(hueDeg: number, amount: number): [number, number, number] {
  if (amount <= 0) return [0, 0, 0];
  const h = (((hueDeg % 360) + 360) % 360) / 60;
  const x = 1 - Math.abs((h % 2) - 1);
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 1) {
    r = 1;
    g = x;
  } else if (h < 2) {
    r = x;
    g = 1;
  } else if (h < 3) {
    g = 1;
    b = x;
  } else if (h < 4) {
    g = x;
    b = 1;
  } else if (h < 5) {
    r = x;
    b = 1;
  } else {
    r = 1;
    b = x;
  }

  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const scale = amount / 100;
  return [(r - luma) * scale, (g - luma) * scale, (b - luma) * scale];
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('Unable to allocate WebGL shader');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
  const program = gl.createProgram();
  if (!program) {
    throw new Error('Unable to create WebGL program');
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || 'Unknown program link error';
    gl.deleteProgram(program);
    throw new Error(log);
  }
  return program;
}

export class WebGLPhotoRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private vao: WebGLVertexArrayObject | null = null;
  private texture: WebGLTexture | null = null;
  private curveTexture: WebGLTexture | null = null;
  private uniforms: UniformLocations;
  private imageWidth = 0;
  private imageHeight = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is not supported in this browser.');
    }
    this.gl = gl;
    this.program = createProgram(gl);
    this.uniforms = this.lookupUniforms();
    this.setupQuad();
    this.initCurveTexture();
  }

  private lookupUniforms(): UniformLocations {
    const gl = this.gl;
    const p = this.program;
    return {
      u_image: gl.getUniformLocation(p, 'u_image'),
      u_curveLut: gl.getUniformLocation(p, 'u_curveLut'),
      u_resolution: gl.getUniformLocation(p, 'u_resolution'),
      u_texelSize: gl.getUniformLocation(p, 'u_texelSize'),
      u_exposure: gl.getUniformLocation(p, 'u_exposure'),
      u_contrast: gl.getUniformLocation(p, 'u_contrast'),
      u_saturation: gl.getUniformLocation(p, 'u_saturation'),
      u_vibrance: gl.getUniformLocation(p, 'u_vibrance'),
      u_warmth: gl.getUniformLocation(p, 'u_warmth'),
      u_tint: gl.getUniformLocation(p, 'u_tint'),
      u_sharpen: gl.getUniformLocation(p, 'u_sharpen'),
      u_detail: gl.getUniformLocation(p, 'u_detail'),
      u_softness: gl.getUniformLocation(p, 'u_softness'),
      u_grain: gl.getUniformLocation(p, 'u_grain'),
      u_grainMono: gl.getUniformLocation(p, 'u_grainMono'),
      u_grainSize: gl.getUniformLocation(p, 'u_grainSize'),
      u_highlightRolloff: gl.getUniformLocation(p, 'u_highlightRolloff'),
      u_shadows: gl.getUniformLocation(p, 'u_shadows'),
      u_chromaTame: gl.getUniformLocation(p, 'u_chromaTame'),
      u_blackAnchor: gl.getUniformLocation(p, 'u_blackAnchor'),
      u_chromaticAberration: gl.getUniformLocation(p, 'u_chromaticAberration'),
      u_caMode: gl.getUniformLocation(p, 'u_caMode'),
      u_halation: gl.getUniformLocation(p, 'u_halation'),
      u_edgeSoftness: gl.getUniformLocation(p, 'u_edgeSoftness'),
      u_vignette: gl.getUniformLocation(p, 'u_vignette'),
      u_distortion: gl.getUniformLocation(p, 'u_distortion'),
      u_blueCyanPunch: gl.getUniformLocation(p, 'u_blueCyanPunch'),
      u_magentaRichness: gl.getUniformLocation(p, 'u_magentaRichness'),
      u_orangeTame: gl.getUniformLocation(p, 'u_orangeTame'),
      u_redCrimsonDepth: gl.getUniformLocation(p, 'u_redCrimsonDepth'),
      u_greenEmeraldShift: gl.getUniformLocation(p, 'u_greenEmeraldShift'),
      u_yellowGoldWarmth: gl.getUniformLocation(p, 'u_yellowGoldWarmth'),
      u_shadowTint: gl.getUniformLocation(p, 'u_shadowTint'),
      u_shadowLuma: gl.getUniformLocation(p, 'u_shadowLuma'),
      u_midTint: gl.getUniformLocation(p, 'u_midTint'),
      u_midLuma: gl.getUniformLocation(p, 'u_midLuma'),
      u_highTint: gl.getUniformLocation(p, 'u_highTint'),
      u_highLuma: gl.getUniformLocation(p, 'u_highLuma'),
      u_duotoneAmount: gl.getUniformLocation(p, 'u_duotoneAmount'),
      u_duotoneShadow: gl.getUniformLocation(p, 'u_duotoneShadow'),
      u_duotoneMidtone: gl.getUniformLocation(p, 'u_duotoneMidtone'),
      u_duotoneHighlight: gl.getUniformLocation(p, 'u_duotoneHighlight'),
      u_tritoneTexType: gl.getUniformLocation(p, 'u_tritoneTexType'),
      u_tritoneTexStrength: gl.getUniformLocation(p, 'u_tritoneTexStrength'),
      u_tritoneTexScale: gl.getUniformLocation(p, 'u_tritoneTexScale'),
      u_screenGlow: gl.getUniformLocation(p, 'u_screenGlow'),
      u_selCount: gl.getUniformLocation(p, 'u_selCount'),
      u_selPreviewIdx: gl.getUniformLocation(p, 'u_selPreviewIdx'),
      u_selGeom: gl.getUniformLocation(p, 'u_selGeom'),
      u_selAdj: gl.getUniformLocation(p, 'u_selAdj'),
      u_bypass: gl.getUniformLocation(p, 'u_bypass'),
      u_splitX: gl.getUniformLocation(p, 'u_splitX'),
      u_grainSeed: gl.getUniformLocation(p, 'u_grainSeed'),
    };
  }

  private setupQuad(): void {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    this.vao = vao;

    const vertices = new Float32Array([
      -1, -1, 0, 1,
       1, -1, 1, 1,
      -1,  1, 0, 0,
      -1,  1, 0, 0,
       1, -1, 1, 1,
       1,  1, 1, 0,
    ]);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(this.program, 'a_position');
    const texLoc = gl.getAttribLocation(this.program, 'a_texCoord');

    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);

    gl.enableVertexAttribArray(texLoc);
    gl.vertexAttribPointer(texLoc, 2, gl.FLOAT, false, 16, 8);

    gl.bindVertexArray(null);
  }

  private initCurveTexture(): void {
    const gl = this.gl;
    const tex = gl.createTexture();
    this.curveTexture = tex;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  public setImage(source: TexImageSource, width: number, height: number): void {
    const gl = this.gl;
    this.imageWidth = width;
    this.imageHeight = height;

    if (!this.texture) {
      this.texture = gl.createTexture();
    }

    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  public render(
    adjustments: EditAdjustments,
    options: {
      bypass?: boolean;
      splitX?: number;
      targetWidth?: number;
      targetHeight?: number;
      selectivePreviewIdx?: number;
    } = {}
  ): void {
    if (!this.texture || this.imageWidth === 0 || this.imageHeight === 0) return;

    const gl = this.gl;
    const width = options.targetWidth ?? this.imageWidth;
    const height = options.targetHeight ?? this.imageHeight;

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(this.uniforms.u_image, 0);

    // Upload 256x1 Curve LUT to TEXTURE1
    if (this.curveTexture) {
      const lutBytes = buildCurveLutRgba(adjustments.curves);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.curveTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lutBytes);
      gl.uniform1i(this.uniforms.u_curveLut, 1);
    }

    gl.uniform2f(this.uniforms.u_resolution, width, height);
    gl.uniform2f(this.uniforms.u_texelSize, 1 / this.imageWidth, 1 / this.imageHeight);

    gl.uniform1f(this.uniforms.u_exposure, (adjustments.exposure / 100) * 1.6);
    gl.uniform1f(this.uniforms.u_contrast, (adjustments.contrast / 100) * 0.55);
    gl.uniform1f(this.uniforms.u_saturation, adjustments.saturation / 100);
    gl.uniform1f(this.uniforms.u_vibrance, (adjustments.vibrance ?? 0) / 100);
    gl.uniform1f(this.uniforms.u_warmth, (adjustments.warmth / 100) * 0.45);
    gl.uniform1f(this.uniforms.u_tint, (adjustments.tint / 100) * 0.4);
    gl.uniform1f(this.uniforms.u_sharpen, adjustments.sharpen / 100);
    gl.uniform1f(this.uniforms.u_detail, adjustments.detail / 100);
    gl.uniform1f(this.uniforms.u_softness, adjustments.softness / 100);
    gl.uniform1f(this.uniforms.u_grain, adjustments.grain / 100);
    gl.uniform1f(this.uniforms.u_grainMono, adjustments.grainMono ?? 0);
    gl.uniform1f(this.uniforms.u_grainSize, (adjustments.grainSize ?? 20) / 100);
    gl.uniform1f(this.uniforms.u_highlightRolloff, adjustments.highlightRolloff / 100);
    gl.uniform1f(this.uniforms.u_shadows, (adjustments.shadows ?? 0) / 100);
    gl.uniform1f(this.uniforms.u_chromaTame, adjustments.chromaTame / 100);
    gl.uniform1f(this.uniforms.u_blackAnchor, (adjustments.blackAnchor / 50) * 0.5);
    gl.uniform1f(this.uniforms.u_chromaticAberration, adjustments.chromaticAberration / 100);
    gl.uniform1f(this.uniforms.u_caMode, adjustments.caMode ?? 0);
    gl.uniform1f(this.uniforms.u_halation, adjustments.halation / 100);
    gl.uniform1f(this.uniforms.u_edgeSoftness, adjustments.edgeSoftness / 100);
    gl.uniform1f(this.uniforms.u_vignette, adjustments.vignette / 100);
    gl.uniform1f(this.uniforms.u_distortion, (adjustments.distortion / 50) * 0.45);
    gl.uniform1f(this.uniforms.u_blueCyanPunch, adjustments.blueCyanPunch / 100);
    gl.uniform1f(this.uniforms.u_magentaRichness, adjustments.magentaRichness / 100);
    gl.uniform1f(this.uniforms.u_orangeTame, adjustments.orangeTame / 100);
    gl.uniform1f(this.uniforms.u_redCrimsonDepth, adjustments.redCrimsonDepth / 100);
    gl.uniform1f(this.uniforms.u_greenEmeraldShift, (adjustments.greenEmeraldShift / 50) * 0.5);
    gl.uniform1f(this.uniforms.u_yellowGoldWarmth, (adjustments.yellowGoldWarmth / 50) * 0.5);

    const sTint = wheelToTintVec(adjustments.colorGrade.shadows.hue, adjustments.colorGrade.shadows.amount);
    const mTint = wheelToTintVec(adjustments.colorGrade.midtones.hue, adjustments.colorGrade.midtones.amount);
    const hTint = wheelToTintVec(adjustments.colorGrade.highlights.hue, adjustments.colorGrade.highlights.amount);

    gl.uniform3f(this.uniforms.u_shadowTint, sTint[0], sTint[1], sTint[2]);
    gl.uniform1f(this.uniforms.u_shadowLuma, adjustments.colorGrade.shadows.luma / 50);
    gl.uniform3f(this.uniforms.u_midTint, mTint[0], mTint[1], mTint[2]);
    gl.uniform1f(this.uniforms.u_midLuma, adjustments.colorGrade.midtones.luma / 50);
    gl.uniform3f(this.uniforms.u_highTint, hTint[0], hTint[1], hTint[2]);
    gl.uniform1f(this.uniforms.u_highLuma, adjustments.colorGrade.highlights.luma / 50);

    const duoEnabled = (adjustments.duotoneEnabled ?? 0) >= 0.5;
    const duoAmount = duoEnabled ? Math.max(0, Math.min(1, (adjustments.duotoneIntensity ?? 100) / 100)) : 0;
    const dShadow = hexToRgb(adjustments.duotoneShadowColor || '#0c061f');
    const dMid = hexToRgb(adjustments.duotoneMidtoneColor || '#5b36d6');
    const dHigh = hexToRgb(adjustments.duotoneHighlightColor || '#f5f2ff');
    gl.uniform1f(this.uniforms.u_duotoneAmount, duoAmount);
    gl.uniform3f(this.uniforms.u_duotoneShadow, dShadow.r / 255, dShadow.g / 255, dShadow.b / 255);
    gl.uniform3f(this.uniforms.u_duotoneMidtone, dMid.r / 255, dMid.g / 255, dMid.b / 255);
    gl.uniform3f(this.uniforms.u_duotoneHighlight, dHigh.r / 255, dHigh.g / 255, dHigh.b / 255);
    gl.uniform1f(this.uniforms.u_tritoneTexType, adjustments.tritoneTextureType ?? 0);
    gl.uniform1f(this.uniforms.u_tritoneTexStrength, Math.max(0, Math.min(1, (adjustments.tritoneTextureStrength ?? 0) / 100)));
    gl.uniform1f(this.uniforms.u_tritoneTexScale, Math.max(2, Math.min(16, adjustments.tritoneTextureScale ?? 6)));
    gl.uniform1f(this.uniforms.u_screenGlow, Math.max(0, Math.min(1, (adjustments.screenGlow ?? 0) / 100)));

    // Upload up to 8 Selective Control Points
    const pts = (adjustments.selectivePoints ?? []).slice(0, 8);
    const geomArr = new Float32Array(8 * 4);
    const adjArr = new Float32Array(8 * 4);
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const base = i * 4;
      const normRadius = 0.08 + ((pt.radius - 10) / 75) * 0.57;
      geomArr[base] = pt.x;
      geomArr[base + 1] = pt.y;
      geomArr[base + 2] = Math.max(0.05, normRadius);
      geomArr[base + 3] = pt.mode === 'auto' ? 1.0 : 0.0;

      adjArr[base] = pt.brightness / 100;
      adjArr[base + 1] = pt.contrast / 100;
      adjArr[base + 2] = pt.saturation / 100;
      adjArr[base + 3] = pt.warmth / 100;
    }
    gl.uniform1i(this.uniforms.u_selCount, pts.length);
    gl.uniform1i(this.uniforms.u_selPreviewIdx, options.selectivePreviewIdx ?? -1);
    gl.uniform4fv(this.uniforms.u_selGeom, geomArr);
    gl.uniform4fv(this.uniforms.u_selAdj, adjArr);

    gl.uniform1f(this.uniforms.u_bypass, options.bypass ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.u_splitX, options.splitX ?? 0.0);
    gl.uniform1f(this.uniforms.u_grainSeed, 1.37);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  public dispose(): void {
    const gl = this.gl;
    if (this.texture) gl.deleteTexture(this.texture);
    if (this.curveTexture) gl.deleteTexture(this.curveTexture);
    if (this.vao) gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
  }
}

export async function exportFullResolutionBlob(
  sourceImage: HTMLImageElement | HTMLCanvasElement,
  naturalWidth: number,
  naturalHeight: number,
  adjustments: EditAdjustments,
  exportOptions: ExportOptions
): Promise<Blob> {
  const MAX_DIM = 8192;
  const rawW = Math.max(1, Math.round(exportOptions.targetWidth ?? naturalWidth * exportOptions.scale));
  const rawH = Math.max(1, Math.round(exportOptions.targetHeight ?? naturalHeight * exportOptions.scale));
  const clampFactor = Math.min(1, MAX_DIM / Math.max(rawW, rawH));
  const outWidth = Math.max(1, Math.round(rawW * clampFactor));
  const outHeight = Math.max(1, Math.round(rawH * clampFactor));

  const scaleMode = exportOptions.scaleMode ?? 'enhance';
  const resampleMode = exportOptions.resampleMode ?? 'bicubic';
  const smoothingQuality: ImageSmoothingQuality =
    resampleMode === 'bilinear' ? 'low' : resampleMode === 'smooth' ? 'medium' : 'high';
  const effectiveScale = Math.max(outWidth / Math.max(1, naturalWidth), outHeight / Math.max(1, naturalHeight));
  const isUpscale = effectiveScale > 1.01;

  // Pure Resize mode: render at original native resolution first, then resize without sharpening
  if (scaleMode === 'pure-resize') {
    const nativeCanvas = document.createElement('canvas');
    nativeCanvas.width = naturalWidth;
    nativeCanvas.height = naturalHeight;
    const renderer = new WebGLPhotoRenderer(nativeCanvas);
    try {
      renderer.setImage(sourceImage, naturalWidth, naturalHeight);
      renderer.render(adjustments, {
        bypass: false,
        splitX: 0,
        targetWidth: naturalWidth,
        targetHeight: naturalHeight,
      });

      const resized = document.createElement('canvas');
      resized.width = outWidth;
      resized.height = outHeight;
      const rctx = resized.getContext('2d');
      if (rctx) {
        rctx.imageSmoothingEnabled = true;
        rctx.imageSmoothingQuality = smoothingQuality;
        rctx.drawImage(nativeCanvas, 0, 0, outWidth, outHeight);
      }

      return await new Promise<Blob>((resolve, reject) => {
        resized.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Failed to encode exported image.'));
          },
          exportOptions.format,
          exportOptions.format === 'image/jpeg' ? exportOptions.quality : undefined
        );
      });
    } finally {
      renderer.dispose();
    }
  }

  // Enhanced Upscale / Downscale mode
  const effectiveAdjustments: EditAdjustments =
    isUpscale && resampleMode === 'crisp'
      ? {
          ...adjustments,
          sharpen: Math.min(100, adjustments.sharpen + 22),
          detail: Math.min(100, adjustments.detail + 12),
        }
      : adjustments;

  const offscreen = document.createElement('canvas');
  offscreen.width = outWidth;
  offscreen.height = outHeight;

  const renderer = new WebGLPhotoRenderer(offscreen);
  try {
    renderer.setImage(sourceImage, naturalWidth, naturalHeight);
    renderer.render(effectiveAdjustments, {
      bypass: false,
      splitX: 0,
      targetWidth: outWidth,
      targetHeight: outHeight,
    });

    // If downscaling heavily (< 0.65x), step through a high-quality 2D resample pass to reduce aliasing
    if (effectiveScale < 0.65) {
      const smooth = document.createElement('canvas');
      smooth.width = outWidth;
      smooth.height = outHeight;
      const ctx = smooth.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(offscreen, 0, 0, outWidth, outHeight);
        return await new Promise<Blob>((resolve, reject) => {
          smooth.toBlob(
            (blob) => {
              if (blob) resolve(blob);
              else reject(new Error('Failed to encode exported image.'));
            },
            exportOptions.format,
            exportOptions.format === 'image/jpeg' ? exportOptions.quality : undefined
          );
        });
      }
    }

    return await new Promise<Blob>((resolve, reject) => {
      offscreen.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Failed to encode exported image.'));
        },
        exportOptions.format,
        exportOptions.format === 'image/jpeg' ? exportOptions.quality : undefined
      );
    });
  } finally {
    renderer.dispose();
  }
}

/**
 * Renders 4:3 preview thumbnails for a list of presets using a single offscreen WebGL2 context.
 */
export function renderPresetPreviewThumbnails(
  sourceImage: HTMLImageElement | HTMLCanvasElement,
  presets: Preset[],
  thumbWidth = 240,
  thumbHeight = 180
): Record<string, string> {
  const result: Record<string, string> = {};
  if (presets.length === 0) return result;

  // Downscale source into a small 2D canvas first so WebGL sampling is crisp and instant
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = thumbWidth;
  srcCanvas.height = thumbHeight;
  const ctx = srcCanvas.getContext('2d');
  if (!ctx) return result;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceImage, 0, 0, thumbWidth, thumbHeight);

  const offscreen = document.createElement('canvas');
  offscreen.width = thumbWidth;
  offscreen.height = thumbHeight;

  const renderer = new WebGLPhotoRenderer(offscreen);
  try {
    renderer.setImage(srcCanvas, thumbWidth, thumbHeight);
    for (const preset of presets) {
      renderer.render(preset.adjustments, {
        bypass: false,
        splitX: 0,
        targetWidth: thumbWidth,
        targetHeight: thumbHeight,
      });
      result[preset.id] = offscreen.toDataURL('image/jpeg', 0.84);
    }
  } finally {
    renderer.dispose();
  }
  return result;
}
