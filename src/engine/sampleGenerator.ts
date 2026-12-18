export interface SampleImageSpec {
  id: string;
  label: string;
  subtitle: string;
  url: string;
}

export const SAMPLE_IMAGES: SampleImageSpec[] = [
  {
    id: '1990-raw-portrait',
    label: '1990 Studio Portrait',
    subtitle: '1990 plain-studio portrait on a clean ungraded 2026 sensor (4:3)',
    url: '/samples/sample-portrait-1990.jpg',
  },
  {
    id: '90s-street-golden',
    label: '90s Urban Dusk',
    subtitle: 'Concrete & glass architecture, neon & wet asphalt reflections (4:3)',
    url: '/samples/sample-urban-dusk.jpg',
  },
  {
    id: 'coastal-cliffs-raw',
    label: 'Coastal Cliffs',
    subtitle: 'Late-afternoon ocean mist, pine trees & rock highlights (4:3)',
    url: '/samples/sample-coastal-nature.jpg',
  },
];

export function loadSampleImageElement(
  spec: SampleImageSpec
): Promise<{ element: HTMLImageElement | HTMLCanvasElement; width: number; height: number; ext: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        element: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        ext: 'jpg',
      });
    };
    img.onerror = () => {
      const canvas = generateSampleImageCanvas(spec.id);
      resolve({
        element: canvas,
        width: canvas.width,
        height: canvas.height,
        ext: 'png',
      });
    };
    img.src = spec.url;
  });
}

/**
 * Generates crisp, zero-network procedural test images on a canvas so users
 * can immediately test 1990s HD and De-Synthetic controls without uploading first.
 */
export function generateSampleImageCanvas(sampleId: string): HTMLCanvasElement {
  const width = 1440;
  const height = 960;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (sampleId === 'ai-neon-portrait') {
    drawSyntheticScene(ctx, width, height);
  } else {
    drawStreetDuskScene(ctx, width, height);
  }

  return canvas;
}

function drawSyntheticScene(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Hyper-vivid synthetic AI-style backdrop (cyan/magenta specular bloom)
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#07162e');
  bg.addColorStop(0.45, '#190f36');
  bg.addColorStop(1, '#2f0a2c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Hot neon glow orbs (tests highlight roll-off & chroma taming)
  const cyanGlow = ctx.createRadialGradient(w * 0.28, h * 0.32, 10, w * 0.28, h * 0.32, 420);
  cyanGlow.addColorStop(0, 'rgba(0, 255, 245, 0.95)');
  cyanGlow.addColorStop(0.35, 'rgba(0, 195, 255, 0.45)');
  cyanGlow.addColorStop(1, 'rgba(0, 195, 255, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, w, h);

  const magentaGlow = ctx.createRadialGradient(w * 0.74, h * 0.4, 10, w * 0.74, h * 0.4, 440);
  magentaGlow.addColorStop(0, 'rgba(255, 36, 175, 0.95)');
  magentaGlow.addColorStop(0.4, 'rgba(255, 45, 130, 0.42)');
  magentaGlow.addColorStop(1, 'rgba(255, 45, 130, 0)');
  ctx.fillStyle = magentaGlow;
  ctx.fillRect(0, 0, w, h);

  // Architectural rim-lit silhouette & studio bust
  ctx.save();
  const faceGrad = ctx.createLinearGradient(w * 0.38, h * 0.2, w * 0.62, h * 0.72);
  faceGrad.addColorStop(0, '#ffd4be');
  faceGrad.addColorStop(0.5, '#f0a689');
  faceGrad.addColorStop(1, '#683846');

  // Shoulders
  ctx.fillStyle = '#141722';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.94, 340, 230, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Sharp synthetic rim light around jacket
  ctx.strokeStyle = '#00f6ff';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Neck & head
  ctx.fillStyle = '#b97768';
  ctx.fillRect(w * 0.465, h * 0.56, w * 0.07, 150);

  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.42, 128, 165, 0, 0, Math.PI * 2);
  ctx.fill();

  // Specular forehead/cheek highlight (tests highlight roll-off)
  const spec = ctx.createRadialGradient(w * 0.46, h * 0.35, 5, w * 0.46, h * 0.35, 78);
  spec.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = spec;
  ctx.beginPath();
  ctx.ellipse(w * 0.46, h * 0.35, 78, 52, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Crisp synthetic geometric grid accents (tests micro-softness on sharp aliasing lines)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 16; i++) {
    const y = h * 0.72 + i * 18;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStreetDuskScene(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Dusk sky with bright horizon highlight
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
  sky.addColorStop(0, '#182b49');
  sky.addColorStop(0.45, '#3b5c82');
  sky.addColorStop(0.8, '#e39e6d');
  sky.addColorStop(1, '#fff3cf');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sun disk / bright sky bloom
  const sun = ctx.createRadialGradient(w * 0.62, h * 0.56, 12, w * 0.62, h * 0.56, 260);
  sun.addColorStop(0, 'rgba(255, 252, 236, 1)');
  sun.addColorStop(0.35, 'rgba(255, 214, 145, 0.7)');
  sun.addColorStop(1, 'rgba(255, 190, 120, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // City skyline silhouette (tests solid black anchor + midtone separation)
  const buildings = [
    { x: 0, w: 180, top: 0.34, color: '#1b2230' },
    { x: 165, w: 140, top: 0.24, color: '#151b26' },
    { x: 295, w: 190, top: 0.40, color: '#212938' },
    { x: 470, w: 115, top: 0.31, color: '#19202c' },
    { x: 820, w: 160, top: 0.28, color: '#161c28' },
    { x: 965, w: 220, top: 0.37, color: '#202838' },
    { x: 1170, w: 270, top: 0.22, color: '#141923' },
  ];

  for (const b of buildings) {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, h * b.top, b.w, h * (0.7 - b.top));

    // Warm tungsten office windows
    ctx.fillStyle = 'rgba(255, 206, 120, 0.65)';
    for (let wy = h * b.top + 28; wy < h * 0.64; wy += 34) {
      for (let wx = b.x + 18; wx < b.x + b.w - 22; wx += 28) {
        if (((wx * 7 + wy * 13) % 11) > 4) {
          ctx.fillRect(wx, wy, 12, 16);
        }
      }
    }
  }

  // Wet asphalt street with colored reflections
  const road = ctx.createLinearGradient(0, h * 0.68, 0, h);
  road.addColorStop(0, '#181c24');
  road.addColorStop(1, '#090b0f');
  ctx.fillStyle = road;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  const refl = ctx.createLinearGradient(w * 0.45, h * 0.68, w * 0.72, h);
  refl.addColorStop(0, 'rgba(255, 205, 130, 0.45)');
  refl.addColorStop(1, 'rgba(42, 82, 130, 0.05)');
  ctx.fillStyle = refl;
  ctx.beginPath();
  ctx.moveTo(w * 0.56, h * 0.68);
  ctx.lineTo(w * 0.68, h * 0.68);
  ctx.lineTo(w * 0.78, h);
  ctx.lineTo(w * 0.44, h);
  ctx.closePath();
  ctx.fill();

  // Classic 90s red-teal traffic signage accent
  ctx.fillStyle = '#0f8b8d';
  ctx.fillRect(w * 0.14, h * 0.53, 120, 48);
  ctx.fillStyle = '#d9383a';
  ctx.beginPath();
  ctx.arc(w * 0.84, h * 0.52, 16, 0, Math.PI * 2);
  ctx.fill();
}
