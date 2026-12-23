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
uniform float u_vibrance;         // -1.0 .. +1.0
uniform float u_warmth;           // -0.4 .. +0.4
uniform float u_tint;             // -0.4 .. +0.4
uniform float u_sharpen;          // 0.0 .. 1.0
uniform float u_detail;           // -1.0 .. +1.0
uniform float u_softness;         // 0.0 .. 1.0
uniform float u_grain;            // 0.0 .. 1.0
uniform float u_grainMono;        // 0.0 .. 1.0
uniform float u_grainSize;        // 0.0 .. 1.0
uniform float u_highlightRolloff; // -1.0 (roll-off/less) .. +1.0 (boost/more)
uniform float u_shadows;          // -1.0 (deeper) .. +1.0 (lifted)
uniform float u_chromaTame;       // 0.0 .. 1.0
uniform float u_blackAnchor;      // -0.5 .. +0.5
uniform float u_chromaticAberration; // 0.0 .. 1.0
uniform float u_caMode;           // 0.0 = R/B, 1.0 = Cyan/Magenta
uniform float u_halation;         // 0.0 .. 1.0
uniform float u_edgeSoftness;     // 0.0 .. 1.0
uniform float u_vignette;         // 0.0 .. 1.0
uniform float u_distortion;       // -0.5 .. +0.5
uniform float u_blueCyanPunch;    // 0.0 .. 1.0
uniform float u_magentaRichness;  // 0.0 .. 1.0
uniform float u_orangeTame;       // 0.0 .. 1.0
uniform float u_redCrimsonDepth;  // 0.0 .. 1.0
uniform float u_greenEmeraldShift;// -0.5 .. +0.5
uniform float u_yellowGoldWarmth; // -0.5 .. +0.5

// 3-Way Color Grading (Shadows / Midtones / Highlights)
uniform vec3 u_shadowTint;
uniform float u_shadowLuma;
uniform vec3 u_midTint;
uniform float u_midLuma;
uniform vec3 u_highTint;
uniform float u_highLuma;

// Tritone color map, Texture & Screen Glow
uniform float u_duotoneAmount;
uniform vec3 u_duotoneShadow;
uniform vec3 u_duotoneMidtone;
uniform vec3 u_duotoneHighlight;
uniform float u_tritoneTexType;
uniform float u_tritoneTexStrength;
uniform float u_tritoneTexScale;
uniform float u_screenGlow;

// Selective Edit (up to 8 Snapseed-style Control Points)
uniform int u_selCount;
uniform int u_selPreviewIdx; // -1 = off, >= 0 = highlight mask of point index
uniform vec4 u_selGeom[8];   // (x, y, radius, mode: 1.0 = auto smart, 0.0 = manual radial)
uniform vec4 u_selAdj[8];    // (brightness, contrast, saturation, warmth)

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
vec3 filmNoise(vec2 pixelCoord, float seed, float monoAmount) {
  vec2 p = pixelCoord + vec2(seed * 17.3, seed * 31.7);
  float r1 = hash12(p) - hash12(p + vec2(13.7, 7.9));
  float r2 = hash12(p + vec2(3.1, 5.7)) - hash12(p + vec2(19.3, 2.3));
  float r3 = hash12(p + vec2(7.3, 11.1)) - hash12(p + vec2(23.9, 17.1));
  // Pure luminance grain when monoAmount = 1.0, or subtle organic color micro-variation
  float mono = r1;
  return mix(vec3(mono), vec3(r1, r2, r3), 0.22 * (1.0 - clamp(monoAmount, 0.0, 1.0)));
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
  if (abs(amount) <= 0.001) return c;
  float luma = getLuma(c);
  if (amount < 0.0) {
    // Negative: compress / roll off highlights
    float roll = -amount;
    float knee = 0.56;
    if (luma <= knee) return c;

    float excess = luma - knee;
    float strength = roll * 2.2;
    float compressedLuma = knee + excess / (1.0 + excess * strength);
    float ratio = compressedLuma / max(luma, 0.0001);
    vec3 rolled = c * mix(1.0, ratio, 0.92);
    return clamp(rolled, 0.0, 1.0);
  } else {
    // Positive: gently boost highlights with soft ceiling protection
    float highMask = smoothstep(0.38, 0.92, luma);
    float lift = amount * 0.42 * highMask;
    vec3 boosted = c + lift * (1.0 - c * 0.65);
    return clamp(boosted, 0.0, 1.0);
  }
}

vec3 applyShadows(vec3 c, float amount) {
  if (abs(amount) <= 0.001) return c;
  float luma = getLuma(c);
  float shadowMask = 1.0 - smoothstep(0.05, 0.60, luma);
  if (amount > 0.0) {
    // Positive: lift / open up shadows
    float lift = amount * 0.28 * shadowMask;
    return clamp(c + lift * (1.0 - c), 0.0, 1.0);
  } else {
    // Negative: deepen shadows without hard-crushing midtones
    float pull = (-amount) * 0.26 * shadowMask;
    return clamp(c * (1.0 - pull * (0.55 + 0.45 * shadowMask)), 0.0, 1.0);
  }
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

vec3 applyChromaControl(vec3 c, float saturation, float vibrance, float chromaTame) {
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

  // Uniform saturation scaling
  float satScale = saturation > 0.0
    ? (1.0 + saturation * (1.0 - smoothstep(0.15, 0.65, length(diff)) * 0.25))
    : (1.0 + saturation);
  diff *= max(0.0, satScale);

  // Vibrance: selectively boosts/mutes low-chroma tones while protecting skin & vivid colors
  if (abs(vibrance) > 0.001) {
    float vibSat = length(diff);
    float mutedWeight = 1.0 - smoothstep(0.08, 0.55, vibSat);
    float skinMask = clamp((c.r - c.b) * 2.2, 0.0, 1.0) *
      clamp(1.0 - abs(c.g - mix(c.b, c.r, 0.48)) * 3.0, 0.0, 1.0);
    float skinProtect = vibrance > 0.0 ? (1.0 - skinMask * 0.45) : 1.0;
    float vibScale = 1.0 + vibrance * 0.85 * (0.35 + 0.65 * mutedWeight) * skinProtect;
    diff *= max(0.0, vibScale);
  }

  return clamp(gray + diff, 0.0, 1.0);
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

vec3 apply90sColorBias(
  vec3 c,
  float blueCyan,
  float magentaRich,
  float orangeTame,
  float redCrimson,
  float greenEmerald,
  float yellowGold
) {
  if (
    blueCyan <= 0.001 &&
    magentaRich <= 0.001 &&
    orangeTame <= 0.001 &&
    redCrimson <= 0.001 &&
    abs(greenEmerald) <= 0.001 &&
    abs(yellowGold) <= 0.001
  ) {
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

  // Red / Crimson depth (~0 deg / wrap around 0.0 & 1.0)
  if (redCrimson > 0.001) {
    float w = hueLobe(hue, 0.0, 0.11) * chromaGate * redCrimson;
    vec3 deepRed = mix(gray, outC, 1.0 + 0.42 * w);
    deepRed *= mix(vec3(1.0), vec3(1.02, 0.90, 0.93), w * 0.55);
    outC = clamp(deepRed, 0.0, 1.0);
  }

  // Orange / Amber taming (~29 deg -> 0.08)
  if (orangeTame > 0.001) {
    float w = hueLobe(hue, 0.08, 0.11) * chromaGate * orangeTame;
    vec3 tamed = mix(outC, vec3(getLuma(outC)), w * 0.44);
    tamed *= mix(vec3(1.0), vec3(0.96, 0.99, 1.04), w * 0.4);
    outC = clamp(tamed, 0.0, 1.0);
  }

  // Yellow / Gold warmth (~54 deg -> 0.15)
  if (abs(yellowGold) > 0.001) {
    float w = hueLobe(hue, 0.15, 0.11) * chromaGate * abs(yellowGold);
    if (yellowGold > 0.0) {
      vec3 golden = mix(gray, outC, 1.0 + 0.65 * w);
      golden *= mix(vec3(1.0), vec3(1.05, 0.99, 0.88), w * 0.6);
      outC = clamp(golden, 0.0, 1.0);
    } else {
      vec3 tamedY = mix(outC, gray, w * 0.72);
      outC = clamp(tamedY, 0.0, 1.0);
    }
  }

  // Green / Emerald shift (~122 deg -> 0.34)
  if (abs(greenEmerald) > 0.001) {
    float w = hueLobe(hue, 0.34, 0.15) * chromaGate * abs(greenEmerald);
    vec3 shifted = outC;
    if (greenEmerald > 0.0) {
      // Cool 90s Fuji emerald-cyan density
      shifted = mix(gray, outC, 1.0 + 0.42 * w);
      shifted *= mix(vec3(1.0), vec3(0.86, 1.04, 1.08), w * 0.7);
    } else {
      // Warm olive/Kodak grass
      shifted *= mix(vec3(1.0), vec3(1.06, 0.99, 0.86), w * 0.7);
    }
    outC = clamp(shifted, 0.0, 1.0);
  }

  // Blue / Cyan punch (~198 deg -> 0.56)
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

vec3 applySharpenAndDetail(vec2 uv, vec3 col, float sharpen, float detail) {
  if (sharpen <= 0.001 && abs(detail) <= 0.001) return col;

  float minDim = min(u_resolution.x, u_resolution.y);
  float scale = clamp(minDim / 900.0, 0.85, 2.2);
  vec3 outC = col;

  if (sharpen > 0.001) {
    vec2 s = u_texelSize * 1.1 * scale;
    vec3 n = texture(u_image, clamp(uv + vec2(0.0, -s.y), vec2(0.0), vec2(1.0))).rgb;
    vec3 south = texture(u_image, clamp(uv + vec2(0.0, s.y), vec2(0.0), vec2(1.0))).rgb;
    vec3 e = texture(u_image, clamp(uv + vec2(s.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
    vec3 w = texture(u_image, clamp(uv + vec2(-s.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
    vec3 avg = (n + south + e + w) * 0.25;
    float centerL = getLuma(texture(u_image, uv).rgb);
    float diffL = centerL - getLuma(avg);
    // Soft halo limiter
    float limited = clamp(diffL, -0.18, 0.18);
    outC = clamp(outC + vec3(limited * sharpen * 1.45), 0.0, 1.0);
  }

  if (abs(detail) > 0.001) {
    vec2 d = u_texelSize * 4.5 * scale;
    vec3 c0 = texture(u_image, clamp(uv + vec2(-d.x, -d.y), vec2(0.0), vec2(1.0))).rgb;
    vec3 c1 = texture(u_image, clamp(uv + vec2( d.x, -d.y), vec2(0.0), vec2(1.0))).rgb;
    vec3 c2 = texture(u_image, clamp(uv + vec2(-d.x,  d.y), vec2(0.0), vec2(1.0))).rgb;
    vec3 c3 = texture(u_image, clamp(uv + vec2( d.x,  d.y), vec2(0.0), vec2(1.0))).rgb;
    vec3 localAvg = (c0 + c1 + c2 + c3) * 0.25;
    float centerL = getLuma(texture(u_image, uv).rgb);
    float localL = getLuma(localAvg);
    float midDiff = clamp(centerL - localL, -0.24, 0.24);
    float luma = getLuma(outC);
    float midWeight = 0.35 + 0.65 * clamp(4.0 * luma * (1.0 - luma), 0.0, 1.0);
    float detailGain = detail > 0.0 ? 0.95 : 0.85;
    outC = clamp(outC + vec3(midDiff * detail * detailGain * midWeight), 0.0, 1.0);
  }

  return outC;
}

float computeSelectiveMask(vec2 uv, vec3 origCol, vec4 geom) {
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 delta = (uv - geom.xy) * vec2(aspect, 1.0);
  float dist = length(delta);
  float radius = max(geom.z, 0.02);
  if (dist >= radius) return 0.0;

  // Smooth radial falloff
  float t = dist / radius;
  float spatial = 1.0 - smoothstep(0.0, 1.0, t * t);

  // Auto mode (1.0): Snapseed-style U-Point color + luma similarity to tapped reference pixel
  if (geom.w > 0.5) {
    vec3 refCol = texture(u_image, clamp(geom.xy, vec2(0.0), vec2(1.0))).rgb;
    float refLuma = getLuma(refCol);
    float curLuma = getLuma(origCol);
    float lumaDiff = abs(curLuma - refLuma);
    float chromaDiff = length((origCol - vec3(curLuma)) - (refCol - vec3(refLuma)));
    float colorSim = exp(-(lumaDiff * lumaDiff * 14.0 + chromaDiff * chromaDiff * 24.0));
    return spatial * colorSim;
  }

  return spatial;
}

vec3 applySelectivePoints(vec2 uv, vec3 col, vec3 origCol) {
  if (u_selCount <= 0) return col;

  vec3 outC = col;
  for (int i = 0; i < 8; i++) {
    if (i >= u_selCount) break;
    float mask = computeSelectiveMask(uv, origCol, u_selGeom[i]);
    if (mask <= 0.001) continue;

    vec4 adj = u_selAdj[i]; // brightness, contrast, saturation, warmth
    vec3 localC = outC;

    // Local Brightness (exposure stops)
    if (abs(adj.x) > 0.001) {
      localC *= exp2(adj.x * 1.25);
    }
    // Local Contrast
    if (abs(adj.y) > 0.001) {
      localC = applyContrast(localC, adj.y * 0.5);
    }
    // Local Saturation
    if (abs(adj.z) > 0.001) {
      localC = applyChromaControl(localC, adj.z, 0.0, 0.0);
    }
    // Local Warmth
    if (abs(adj.w) > 0.001) {
      localC = applyWhiteBalance(localC, adj.w * 0.42, 0.0);
    }

    outC = mix(outC, clamp(localC, 0.0, 1.0), mask);
  }

  // Optional red mask overlay when user holds/toggles Preview Mask for a selected point
  if (u_selPreviewIdx >= 0 && u_selPreviewIdx < u_selCount) {
    float previewMask = computeSelectiveMask(uv, origCol, u_selGeom[u_selPreviewIdx]);
    outC = mix(outC, vec3(0.18, 0.92, 0.78), previewMask * 0.48);
  }

  return clamp(outC, 0.0, 1.0);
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
    if (u_caMode > 0.5) {
      // Cyan / Magenta lateral fringe
      vec2 uvR = clamp(opticalUv + caShift, vec2(0.0), vec2(1.0));
      vec2 uvG = clamp(opticalUv - caShift * 0.85, vec2(0.0), vec2(1.0));
      vec2 uvB = clamp(opticalUv + caShift * 0.35, vec2(0.0), vec2(1.0));
      col.r = sampleSoftened(uvR, effectiveSoftness).r;
      col.g = sampleSoftened(uvG, effectiveSoftness).g;
      col.b = sampleSoftened(uvB, effectiveSoftness).b;
    } else {
      vec2 uvR = clamp(opticalUv + caShift, vec2(0.0), vec2(1.0));
      vec2 uvB = clamp(opticalUv - caShift, vec2(0.0), vec2(1.0));
      col.r = sampleSoftened(uvR, effectiveSoftness).r;
      col.b = sampleSoftened(uvB, effectiveSoftness).b;
    }
  }

  // 3. Early 90s multicoated lens bloom / halation around bright highlights
  col = applyHalationBloom(opticalUv, col, u_halation);

  // 4. Exposure in photographic stops
  col *= exp2(u_exposure);

  // 5. White balance (Warmth & Tint)
  col = applyWhiteBalance(col, u_warmth, u_tint);

  // 6. Highlights (roll-off / boost) & Shadows (deepen / lift)
  col = applyHighlightRolloff(col, u_highlightRolloff);
  col = applyShadows(col, u_shadows);

  // 7. Balanced filmic contrast
  col = applyContrast(col, u_contrast);

  // 8. Solid black anchor
  col = applyBlackAnchor(col, u_blackAnchor);

  // 9. Saturation, vibrance & synthetic chroma taming
  col = applyChromaControl(col, u_saturation, u_vibrance, u_chromaTame);

  // 10. 90s Color Bias (6 channels: Blue/Cyan, Magenta, Orange, Red, Green, Yellow)
  col = apply90sColorBias(
    col,
    u_blueCyanPunch,
    u_magentaRichness,
    u_orangeTame,
    u_redCrimsonDepth,
    u_greenEmeraldShift,
    u_yellowGoldWarmth
  );

  // 11. 3-Way Color Grading (Shadows / Midtones / Highlights)
  col = apply3WayColorGrade(col);

  // 11b. Tritone color map (Shadows -> Midtones -> Highlights, matches Grid Studio)
  if (u_duotoneAmount > 0.001) {
    float dLuma = getLuma(clamp(col, 0.0, 1.0));
    vec3 triCol = dLuma < 0.5
      ? mix(u_duotoneShadow, u_duotoneMidtone, dLuma * 2.0)
      : mix(u_duotoneMidtone, u_duotoneHighlight, (dLuma - 0.5) * 2.0);
    col = mix(col, triCol, u_duotoneAmount);
  }

  // 11c. Screen Glow (luminous highlight/midtone lift matching Grid Studio)
  if (u_screenGlow > 0.001) {
    vec3 clamped = clamp(col, 0.0, 1.0);
    col = clamp(1.0 - (1.0 - clamped) * (1.0 - clamped * u_screenGlow), 0.0, 1.0);
  }

  // 11d. Tritone Texture (Halftone Dot, LED Grid, Canvas Weave, Scanlines)
  if (u_tritoneTexType > 0.5 && u_tritoneTexStrength > 0.001) {
    float cell = max(2.0, u_tritoneTexScale);
    vec2 px = v_texCoord * u_resolution;
    vec2 cellUv = fract(px / cell) - 0.5;
    float pattern = 1.0;

    if (u_tritoneTexType < 1.5) {
      // Halftone dot
      float lum = getLuma(clamp(col, 0.0, 1.0));
      float dotR = max(0.08, sqrt(max(0.0, 1.0 - lum)) * 0.62);
      float dist = length(cellUv);
      float dotShade = dist < dotR ? 0.62 : 1.08;
      pattern = mix(1.0, dotShade, u_tritoneTexStrength);
    } else if (u_tritoneTexType < 2.5) {
      // LED matrix grid
      float dist = length(cellUv);
      float mask = dist < 0.36 ? 1.12 : 0.42;
      pattern = mix(1.0, mask, u_tritoneTexStrength);
    } else if (u_tritoneTexType < 3.5) {
      // Canvas crosshatch weave
      vec2 f = fract(px / cell);
      float waveX = sin(f.x * 6.2831853) * 0.5 + 0.5;
      float waveY = sin(f.y * 6.2831853) * 0.5 + 0.5;
      float weave = 0.72 + 0.28 * (waveX * 0.55 + waveY * 0.45);
      pattern = mix(1.0, weave, u_tritoneTexStrength);
    } else {
      // Scanlines
      float rowIdx = floor(px.y / max(1.0, floor(cell * 0.5 + 0.5)));
      float line = mod(rowIdx, 2.0) < 0.5 ? 1.06 : 0.64;
      pattern = mix(1.0, line, u_tritoneTexStrength);
    }
    col = clamp(col * pattern, 0.0, 1.0);
  }

  // 12. Parametric Tone Curves (Master RGB + R/G/B channels)
  col = applyToneCurves(col);

  // 13. Natural optical lens vignette
  col = applyOpticalVignette(col, opticalUv, u_vignette);

  // 14. Detail & Sharpen (micro-clarity + unsharp crispness before grain)
  col = applySharpenAndDetail(opticalUv, col, u_sharpen, u_detail);

  // 15. Snapseed-style Selective Control Points (Auto smart / Manual radial)
  col = applySelectivePoints(opticalUv, col, texture(u_image, opticalUv).rgb);

  // 16. Fine luminance-weighted film grain
  if (u_grain > 0.001) {
    float luma = getLuma(col);
    float midtoneWeight = 4.0 * luma * (1.0 - luma);
    float weight = 0.25 + 0.75 * clamp(midtoneWeight, 0.0, 1.0);
    float grainScale = mix(1.0, 0.42, clamp(u_grainSize, 0.0, 1.0));
    vec2 grainPixel = floor(v_texCoord * u_resolution * grainScale);
    vec3 noise = filmNoise(grainPixel, u_grainSeed, u_grainMono);
    col = clamp(col + noise * (u_grain * 0.095) * weight, 0.0, 1.0);
  }

  outColor = vec4(clamp(col, 0.0, 1.0), originalSample.a);
}
`;
