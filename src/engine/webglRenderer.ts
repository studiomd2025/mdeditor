import { EditAdjustments, ExportOptions } from '../types/editor';
import { FRAGMENT_SHADER_SOURCE, VERTEX_SHADER_SOURCE } from './shaders';

interface UniformLocations {
  u_image: WebGLUniformLocation | null;
  u_resolution: WebGLUniformLocation | null;
  u_texelSize: WebGLUniformLocation | null;
  u_exposure: WebGLUniformLocation | null;
  u_contrast: WebGLUniformLocation | null;
  u_saturation: WebGLUniformLocation | null;
  u_warmth: WebGLUniformLocation | null;
  u_tint: WebGLUniformLocation | null;
  u_softness: WebGLUniformLocation | null;
  u_grain: WebGLUniformLocation | null;
  u_highlightRolloff: WebGLUniformLocation | null;
  u_chromaTame: WebGLUniformLocation | null;
  u_blackAnchor: WebGLUniformLocation | null;
  u_chromaticAberration: WebGLUniformLocation | null;
  u_blueCyanPunch: WebGLUniformLocation | null;
  u_magentaRichness: WebGLUniformLocation | null;
  u_orangeTame: WebGLUniformLocation | null;
  u_bypass: WebGLUniformLocation | null;
  u_splitX: WebGLUniformLocation | null;
  u_grainSeed: WebGLUniformLocation | null;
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
  }

  private lookupUniforms(): UniformLocations {
    const gl = this.gl;
    const p = this.program;
    return {
      u_image: gl.getUniformLocation(p, 'u_image'),
      u_resolution: gl.getUniformLocation(p, 'u_resolution'),
      u_texelSize: gl.getUniformLocation(p, 'u_texelSize'),
      u_exposure: gl.getUniformLocation(p, 'u_exposure'),
      u_contrast: gl.getUniformLocation(p, 'u_contrast'),
      u_saturation: gl.getUniformLocation(p, 'u_saturation'),
      u_warmth: gl.getUniformLocation(p, 'u_warmth'),
      u_tint: gl.getUniformLocation(p, 'u_tint'),
      u_softness: gl.getUniformLocation(p, 'u_softness'),
      u_grain: gl.getUniformLocation(p, 'u_grain'),
      u_highlightRolloff: gl.getUniformLocation(p, 'u_highlightRolloff'),
      u_chromaTame: gl.getUniformLocation(p, 'u_chromaTame'),
      u_blackAnchor: gl.getUniformLocation(p, 'u_blackAnchor'),
      u_chromaticAberration: gl.getUniformLocation(p, 'u_chromaticAberration'),
      u_blueCyanPunch: gl.getUniformLocation(p, 'u_blueCyanPunch'),
      u_magentaRichness: gl.getUniformLocation(p, 'u_magentaRichness'),
      u_orangeTame: gl.getUniformLocation(p, 'u_orangeTame'),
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
      // x, y, u, v (flip Y for standard top-left image coordinates)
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
    options: { bypass?: boolean; splitX?: number; targetWidth?: number; targetHeight?: number } = {}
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

    gl.uniform2f(this.uniforms.u_resolution, width, height);
    gl.uniform2f(this.uniforms.u_texelSize, 1 / this.imageWidth, 1 / this.imageHeight);

    gl.uniform1f(this.uniforms.u_exposure, (adjustments.exposure / 100) * 1.6);
    gl.uniform1f(this.uniforms.u_contrast, (adjustments.contrast / 100) * 0.55);
    gl.uniform1f(this.uniforms.u_saturation, adjustments.saturation / 100);
    gl.uniform1f(this.uniforms.u_warmth, (adjustments.warmth / 100) * 0.45);
    gl.uniform1f(this.uniforms.u_tint, (adjustments.tint / 100) * 0.4);
    gl.uniform1f(this.uniforms.u_softness, adjustments.softness / 100);
    gl.uniform1f(this.uniforms.u_grain, adjustments.grain / 100);
    gl.uniform1f(this.uniforms.u_highlightRolloff, adjustments.highlightRolloff / 100);
    gl.uniform1f(this.uniforms.u_chromaTame, adjustments.chromaTame / 100);
    gl.uniform1f(this.uniforms.u_blackAnchor, (adjustments.blackAnchor / 50) * 0.5);
    gl.uniform1f(this.uniforms.u_chromaticAberration, adjustments.chromaticAberration / 100);
    gl.uniform1f(this.uniforms.u_blueCyanPunch, adjustments.blueCyanPunch / 100);
    gl.uniform1f(this.uniforms.u_magentaRichness, adjustments.magentaRichness / 100);
    gl.uniform1f(this.uniforms.u_orangeTame, adjustments.orangeTame / 100);

    gl.uniform1f(this.uniforms.u_bypass, options.bypass ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.u_splitX, options.splitX ?? 0.0);
    gl.uniform1f(this.uniforms.u_grainSeed, 1.37);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  public dispose(): void {
    const gl = this.gl;
    if (this.texture) gl.deleteTexture(this.texture);
    if (this.vao) gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
  }
}

/**
 * Renders the full-resolution image into an offscreen WebGL2 canvas and encodes a PNG or JPEG Blob.
 */
export async function exportFullResolutionBlob(
  sourceImage: HTMLImageElement | HTMLCanvasElement,
  naturalWidth: number,
  naturalHeight: number,
  adjustments: EditAdjustments,
  exportOptions: ExportOptions
): Promise<Blob> {
  const outWidth = Math.max(1, Math.round(naturalWidth * exportOptions.scale));
  const outHeight = Math.max(1, Math.round(naturalHeight * exportOptions.scale));

  const offscreen = document.createElement('canvas');
  offscreen.width = outWidth;
  offscreen.height = outHeight;

  const renderer = new WebGLPhotoRenderer(offscreen);
  try {
    renderer.setImage(sourceImage, naturalWidth, naturalHeight);
    renderer.render(adjustments, {
      bypass: false,
      splitX: 0,
      targetWidth: outWidth,
      targetHeight: outHeight,
    });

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
