export interface ResolutionPreset {
  id: string;
  label: string;
  longEdge: number; // 0 = original
}

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
  { id: '480p', label: '480p', longEdge: 640 },
  { id: '720p', label: '720p', longEdge: 1280 },
  { id: '1k', label: '1K', longEdge: 1024 },
  { id: '1.5k', label: '1.5K', longEdge: 1536 },
  { id: '2k', label: '2K', longEdge: 2048 },
  { id: '4k', label: '4K', longEdge: 3840 },
  { id: 'orig', label: 'ORIG', longEdge: 0 },
];

export function computeTargetDimensions(
  srcW: number,
  srcH: number,
  longEdge: number
): { width: number; height: number } {
  if (!longEdge || longEdge <= 0) {
    return { width: srcW, height: srcH };
  }
  const srcLong = Math.max(srcW, srcH, 1);
  const ratio = longEdge / srcLong;
  return {
    width: Math.max(16, Math.round(srcW * ratio)),
    height: Math.max(16, Math.round(srcH * ratio)),
  };
}

export function getScaleActionLabel(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  scaleMode: 'enhance' | 'pure-resize'
): 'UPSCALE' | 'DOWNSCALE' | 'RESIZE' | 'ORIGINAL' {
  if (dstW === srcW && dstH === srcH) return 'ORIGINAL';
  if (scaleMode === 'pure-resize') return 'RESIZE';
  return dstW * dstH > srcW * srcH ? 'UPSCALE' : 'DOWNSCALE';
}
