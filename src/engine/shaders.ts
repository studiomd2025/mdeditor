export const VERTEX_SHADER_SOURCE = `#version 300 es
in vec2 a_position;
in vec2 a_texCoord;

out vec2 v_texCoord;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_texCoord = a_texCoord;
}
`;

export const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

uniform sampler2D u_image;
uniform sampler2D u_curveLut;
uniform vec2 u_resolution;
uniform vec2 u_texelSize;

// Core grading uniforms (normalized)
uniform float u_exposure;         // EV stops, e.g. -1.6 .. +1.6
uniform float u_contrast;         // -0.6 .. +0.6
uniform float u_saturation;       // -1.0 .. +1.0
uniform float u_warmth;           // -0.4 .. +0.4
uniform float u_tint;             // -0.4 .. +0.4
uniform float u_softness;         // 0.0 .. 1.0
uniform float u_grain;            // 0.0 .. 1.0
uniform float u_highlightRolloff; // 0.0 .. 1.0
uniform float u_chromaTame;       // 0.0 .. 1.0
uniform float u_blackAnchor;      // -0.5 .. +0.5
uniform float u_chromaticAberration; // 0.0 .. 1.0
uniform float u_halation;         // 0.0 .. 1.0
uniform float u_edgeSoftness;     // 0.0 .. 1.0
uniform float u_vignette;         // 0.0 .. 1.0
uniform float u_distortion;       // -0.5 .. +0.5
uniform float u_blueCyanPunch;    // 0.0 .. 1.0
uniform float u_magentaRichness;  // 0.0 .. 1.0
uniform float u_orangeTame;       // 0.0 .. 1.0

// 3-Way Color Grading (Shadows / Midtones / Highlights)
uniform vec3 u_shadowTint;
uniform float u_shadowLuma;
uniform vec3 u_midTint;
uniform float u_midLuma;
uniform vec3 u_highTint;
uniform float u_highLuma;

// Comparison controls
uniform float u_bypass;           // 1.0 = original, 0.0 = graded
uniform float u_splitX;           // 0.0..1.0 split line (<= 0.0 disables split)
uniform float u_grainSeed;        // static or subtle seed

in vec2 v_texCoord;
out vec4 outColor;

const vec3 LUMA_WEIGHTS = vec3(0.2126, 0.7152, 0.0722);

float getLuma(vec3 c) {
  return dot(c, LUMA_WEIGHTS);
}

// Fast, artifact-free 2D hash for fine film grain
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Triangular-distributed noise (-1.0 to +1.0) looks much more like film grain than uniform noise
vec3 filmNoise(vec2 pixelCoord, float seed) {
  vec2 p = pixelCoord + vec2(seed * 17.3, seed * 31.7);
  float r1 = hash12(p) - hash12(p + vec2(13.7, 7.9));
  float r2 = hash12(p + vec2(3.1, 5.7)) - hash12(p + vec2(19.3, 2.3));
  float r3 = hash12(p + vec2(7.3, 11.1)) - hash12(p + vec2(23.9, 17.1));
  // Mostly luminance grain with subtle organic color micro-variation
  float mono = r1;
  return mix(vec3(mono), vec3(r1, r2, r3), 0.22);
}

// Resolution-aware 9-tap Gaussian micro-softening to tame harsh AI sharpening/aliasing
vec3 sampleSoftened(vec2 uv, float softness) {
  vec3 center = texture(u_image, uv).rgb;
  if (softness <= 0.001) {
    return center;
  }

  // Scale kernel subtly with image size so 4K and mobile previews feel consistent
  float minDim = min(u_resolution.x, u_resolution.y);
  float scale = clamp(minDim / 900.0, 0.85, 2.4);
  vec2 stepUv = u_texelSize * (0.55 + softness * 1.45) * scale;

  vec3 s0 = texture(u_image, uv + vec2(-stepUv.x, -stepUv.y)).rgb;
  vec3 s1 = texture(u_image, uv + vec2(0.0,       -stepUv.y)).rgb;
  vec3 s2 = texture(u_image, uv + vec2( stepUv.x, -stepUv.y)).rgb;
  vec3 s3 = texture(u_image, uv + vec2(-stepUv.x,  0.0     )).rgb;
  vec3 s5 = texture(u_image, uv + vec2( stepUv.x,  0.0     )).rgb;
  vec3 s6 = texture(u_image, uv + vec2(-stepUv.x,  stepUv.y)).rgb;
  vec3 s7 = texture(u_image, uv + vec2(0.0,        stepUv.y)).rgb;
  vec3 s8 = texture(u_image, uv + vec2( stepUv.x,  stepUv.y)).rgb;

  vec3 blurred =
    center * 0.24 +
    (s1 + s3 + s5 + s7) * 0.12 +
    (s0 + s2 + s6 + s8) * 0.07;

  // Edge-aware blend: preserves strong structural silhouettes while gently diffusing high-frequency AI harshness
  float localDiff = length(center - blurred);
  float edgeGuard = 1.0 - smoothstep(0.04, 0.26, localDiff) * 0.35;
  return mix(center, blurred, softness * 0.82 * edgeGuard);
}

vec3 applyWhiteBalance(vec3 c, float warmth, float tint) {
  // Subtle LMS-inspired channel balance keeping overall brightness neutral
  vec3 wb = vec3(
    1.0 + warmth * 0.22 + tint * 0.10,
    1.0 - tint * 0.16,
    1.0 - warmth * 0.24 + tint * 0.10
  );
  return clamp(c * wb, 0.0, 4.0);
}

vec3 applyHighlightRolloff(vec3 c, float amount) {
  if (amount <= 0.001) return c;
  float luma = getLuma(c);
  float knee = 0.56;
  if (luma <= knee) return c;

  float excess = luma - knee;
  // Soft rational shoulder compression
  float strength = amount * 2.2;
  float compressedLuma = knee + excess / (1.0 + excess * strength);
  float ratio = compressedLuma / max(luma, 0.0001);
  // Preserve slight color warmth/coolness without gray muddy highlights
  vec3 rolled = c * mix(1.0, ratio, 0.92);
  return clamp(rolled, 0.0, 1.0);
}

vec3 applyBlackAnchor(vec3 c, float anchor) {
  if (abs(anchor) <= 0.001) return c;
  float luma = getLuma(c);
  if (anchor > 0.0) {
    // Solid blacks without crushing midtones
    float toeMask = 1.0 - smoothstep(0.0, 0.32, luma);
    float pull = anchor * 0.16 * toeMask;
    return max(vec3(0.0), c - vec3(pull * (0.4 + 0.6 * (1.0 - luma))));
  } else {
    // Optional gentle shadow lift
    float lift = -anchor * 0.10;
    return c + lift * (1.0 - c) * (1.0 - smoothstep(0.0, 0.45, luma));
  }
}

vec3 applyContrast(vec3 c, float contrast) {
  if (abs(contrast) <= 0.001) return c;
  // Smooth S-curve around 0.48 photographic pivot
  float pivot = 0.48;
  float factor = 1.0 + contrast;
  vec3 linear = (c - pivot) * factor + pivot;
  // Soften extremes slightly so contrast never hard-clips abruptly
  vec3 sCurve = c - 0.08 * contrast * sin(c * 6.2831853);
  return clamp(mix(linear, sCurve, 0.25), 0.0, 1.5);
}

vec3 applyChromaControl(vec3 c, float saturation, float chromaTame) {
  float luma = getLuma(c);
  vec3 gray = vec3(luma);
  vec3 diff = c - gray;

  // Chroma taming: selectively reels in hyper-saturated synthetic AI primaries
  if (chromaTame > 0.001) {
    float maxC = max(c.r, max(c.g, c.b));
    float minC = min(c.r, min(c.g, c.b));
    float chroma = maxC - minC;
    float tameFactor = 1.0 - chromaTame * 0.48 * smoothstep(0.18, 0.72, chroma);
    diff *= tameFactor;
  }

  // Natural vibrance-weighted saturation: protects already-vivid tones when boosting
  float currentSat = length(diff);
  float boostScale = saturation > 0.0
    ? (1.0 + saturation * (1.0 - smoothstep(0.15, 0.65, currentSat) * 0.42))
    : (1.0 + saturation);

  return clamp(gray + diff * max(0.0, boostScale), 0.0, 1.0);
}

float rgbToHue(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-5;
  return abs(q.z + (q.w - q.y) / (6.0 * d + e));
}

float hueLobe(float h, float center, float width) {
  float d = abs(h - center);
  d = min(d, 1.0 - d);
  float t = max(0.0, 1.0 - d / width);
  return t * t * (3.0 - 2.0 * t);
}

vec3 apply90sColorBias(vec3 c, float blueCyan, float magentaRich, float orangeTame) {
  if (blueCyan <= 0.001 && magentaRich <= 0.001 && orangeTame <= 0.001) {
    return c;
  }

  float maxC = max(c.r, max(c.g, c.b));
  float minC = min(c.r, min(c.g, c.b));
  float chroma = maxC - minC;
  float chromaGate = smoothstep(0.03, 0.16, chroma);
  if (chromaGate <= 0.001) return c;

  float hue = rgbToHue(c);
  float luma = getLuma(c);
  vec3 gray = vec3(luma);
  vec3 outC = c;

  // Blue / Cyan punch (~198 deg -> 0.55)
  if (blueCyan > 0.001) {
    float w = hueLobe(hue, 0.56, 0.16) * chromaGate * blueCyan;
    vec3 punched = mix(gray, outC, 1.0 + 0.55 * w);
    punched *= mix(vec3(1.0), vec3(0.92, 1.01, 1.06), w * 0.55);
    outC = clamp(punched, 0.0, 1.0);
  }

  // Magenta / Pink richness (~318 deg -> 0.88)
  if (magentaRich > 0.001) {
    float w = hueLobe(hue, 0.88, 0.14) * chromaGate * magentaRich;
    vec3 rich = mix(gray, outC, 1.0 + 0.52 * w);
    rich *= mix(vec3(1.0), vec3(1.03, 0.94, 1.02), w * 0.5);
    outC = clamp(rich, 0.0, 1.0);
  }

  // Orange / Amber taming (~29 deg -> 0.08)
  if (orangeTame > 0.001) {
    float w = hueLobe(hue, 0.08, 0.12) * chromaGate * orangeTame;
    vec3 tamed = mix(outC, vec3(getLuma(outC)), w * 0.44);
    tamed *= mix(vec3(1.0), vec3(0.96, 0.99, 1.04), w * 0.4);
    outC = clamp(tamed, 0.0, 1.0);
  }

  return outC;
}

vec3 apply3WayColorGrade(vec3 c) {
  float luma = getLuma(c);
  float shadowW = 1.0 - smoothstep(0.03, 0.52, luma);
  float highW = smoothstep(0.42, 0.94, luma);
  float midW = max(0.0, 1.0 - shadowW - highW);

  vec3 outC = c;
  // Lift (Shadows)
  outC += (u_shadowTint * 0.24 + vec3(u_shadowLuma * 0.14)) * shadowW * (1.0 - luma * 0.55);
  // Gamma/Balance (Midtones)
  outC += (u_midTint * 0.22 + vec3(u_midLuma * 0.16)) * midW;
  // Gain (Highlights)
  outC *= max(vec3(0.0), vec3(1.0) + (u_highTint * 0.26 + vec3(u_highLuma * 0.18)) * highW);

  return clamp(outC, 0.0, 1.0);
}

vec3 applyToneCurves(vec3 c) {
  // First pass: Master RGB curve (.a)
  float mr = texture(u_curveLut, vec2(clamp(c.r, 0.0, 1.0), 0.5)).a;
  float mg = texture(u_curveLut, vec2(clamp(c.g, 0.0, 1.0), 0.5)).a;
  float mb = texture(u_curveLut, vec2(clamp(c.b, 0.0, 1.0), 0.5)).a;

  // Second pass: Per-channel R, G, B curves
  float cr = texture(u_curveLut, vec2(mr, 0.5)).r;
  float cg = texture(u_curveLut, vec2(mg, 0.5)).g;
  float cb = texture(u_curveLut, vec2(mb, 0.5)).b;
  return clamp(vec3(cr, cg, cb), 0.0, 1.0);
}

vec2 applyLensDistortion(vec2 uv, float k) {
  if (abs(k) <= 0.001) return uv;
  vec2 centered = uv - vec2(0.5);
  float r2 = dot(centered, centered);
  // Auto-crop scale so every point stays inside [0, 1] with zero black corners/borders
  float comp = k > 0.0 ? (1.0 / (1.0 + k * 0.505)) : (1.0 / (1.0 + k * 0.255));
  vec2 distorted = centered * comp * (1.0 + k * r2);
  return clamp(distorted + vec2(0.5), vec2(0.0), vec2(1.0));
}

vec3 applyHalationBloom(vec2 uv, vec3 baseCol, float halation) {
  if (halation <= 0.001) return baseCol;

  float minDim = min(u_resolution.x, u_resolution.y);
  float scale = clamp(minDim / 900.0, 0.85, 2.4);
  vec2 r1 = u_texelSize * (4.0 + halation * 7.0) * scale;
  vec2 r2 = u_texelSize * (9.5 + halation * 15.0) * scale;

  vec3 accum = vec3(0.0);
  // 8-direction dual-ring highlight extraction
  vec2 dirs[8];
  dirs[0] = vec2( 1.0,  0.0);
  dirs[1] = vec2(-1.0,  0.0);
  dirs[2] = vec2( 0.0,  1.0);
  dirs[3] = vec2( 0.0, -1.0);
  dirs[4] = vec2( 0.7071,  0.7071);
  dirs[5] = vec2(-0.7071,  0.7071);
  dirs[6] = vec2( 0.7071, -0.7071);
  dirs[7] = vec2(-0.7071, -0.7071);

  for (int i = 0; i < 8; i++) {
    vec3 sInner = texture(u_image, clamp(uv + dirs[i] * r1, vec2(0.0), vec2(1.0))).rgb;
    vec3 sOuter = texture(u_image, clamp(uv + dirs[i] * r2, vec2(0.0), vec2(1.0))).rgb;
    float wInner = smoothstep(0.58, 0.96, getLuma(sInner));
    float wOuter = smoothstep(0.64, 0.98, getLuma(sOuter));
    accum += sInner * wInner * 0.65 + sOuter * wOuter * 0.35;
  }

  vec3 bloom = (accum / 8.0) * vec3(1.06, 0.96, 0.88);
  return clamp(baseCol + bloom * (halation * 0.42) * (1.0 - baseCol * 0.55), 0.0, 1.0);
}

vec3 applyOpticalVignette(vec3 col, vec2 uv, float amount) {
  if (amount <= 0.001) return col;
  vec2 d = (uv - vec2(0.5)) * vec2(1.08, 1.0);
  float r2 = dot(d, d);
  // Natural cos^4-inspired smooth corner light falloff
  float falloff = clamp(1.0 - r2 * (amount * 1.15), 0.22, 1.0);
  return col * mix(1.0, falloff * falloff * 0.35 + falloff * 0.65, 0.9);
}

void main() {
  vec4 originalSample = texture(u_image, v_texCoord);
  vec3 orig = originalSample.rgb;

  // Split wipe or hold-to-compare bypass
  bool showOriginal = (u_bypass > 0.5) || (u_splitX > 0.001 && v_texCoord.x < u_splitX);
  if (showOriginal) {
    outColor = vec4(orig, originalSample.a);
    return;
  }

  // 1. Optical lens geometry (barrel / pincushion distortion)
  vec2 opticalUv = applyLensDistortion(v_texCoord, u_distortion);
  if (opticalUv.x < 0.0 || opticalUv.x > 1.0 || opticalUv.y < 0.0 || opticalUv.y > 1.0) {
    outColor = vec4(0.02, 0.025, 0.03, originalSample.a);
    return;
  }

  // 2. Optical lens field-curvature corner softness + global micro-softness
  vec2 fromCenter = opticalUv - vec2(0.5);
  float radial = dot(fromCenter, fromCenter);
  float cornerFactor = smoothstep(0.03, 0.42, radial);
  float effectiveSoftness = clamp(u_softness + u_edgeSoftness * cornerFactor * 0.95, 0.0, 1.35);

  vec3 col = sampleSoftened(opticalUv, effectiveSoftness);
  if (u_chromaticAberration > 0.001) {
    vec2 caShift = fromCenter * (u_chromaticAberration * 0.011) * (0.35 + 1.5 * radial);
    vec2 uvR = clamp(opticalUv + caShift, vec2(0.0), vec2(1.0));
    vec2 uvB = clamp(opticalUv - caShift, vec2(0.0), vec2(1.0));
    col.r = sampleSoftened(uvR, effectiveSoftness).r;
    col.b = sampleSoftened(uvB, effectiveSoftness).b;
  }

  // 3. Early 90s multicoated lens bloom / halation around bright highlights
  col = applyHalationBloom(opticalUv, col, u_halation);

  // 4. Exposure in photographic stops
  col *= exp2(u_exposure);

  // 5. White balance (Warmth & Tint)
  col = applyWhiteBalance(col, u_warmth, u_tint);

  // 6. Highlight roll-off before contrast punch
  col = applyHighlightRolloff(col, u_highlightRolloff);

  // 7. Balanced filmic contrast
  col = applyContrast(col, u_contrast);

  // 8. Solid black anchor
  col = applyBlackAnchor(col, u_blackAnchor);

  // 9. Saturation & synthetic chroma taming
  col = applyChromaControl(col, u_saturation, u_chromaTame);

  // 10. 90s Color Bias (Blue/Cyan punch, Magenta/Pink richness, Orange/Amber taming)
  col = apply90sColorBias(col, u_blueCyanPunch, u_magentaRichness, u_orangeTame);

  // 11. 3-Way Color Grading (Shadows / Midtones / Highlights)
  col = apply3WayColorGrade(col);

  // 12. Parametric Tone Curves (Master RGB + R/G/B channels)
  col = applyToneCurves(col);

  // 13. Natural optical lens vignette
  col = applyOpticalVignette(col, opticalUv, u_vignette);

  // 14. Fine luminance-weighted film grain
  if (u_grain > 0.001) {
    float luma = getLuma(col);
    float midtoneWeight = 4.0 * luma * (1.0 - luma);
    float weight = 0.25 + 0.75 * clamp(midtoneWeight, 0.0, 1.0);
    vec2 grainPixel = floor(v_texCoord * u_resolution * 0.85);
    vec3 noise = filmNoise(grainPixel, u_grainSeed);
    col = clamp(col + noise * (u_grain * 0.095) * weight, 0.0, 1.0);
  }

  outColor = vec4(clamp(col, 0.0, 1.0), originalSample.a);
}
`;
