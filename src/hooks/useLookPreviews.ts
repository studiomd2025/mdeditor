import { useEffect, useMemo, useRef, useState } from 'react';
import { renderPresetPreviewThumbnails } from '../engine/webglRenderer';
import { Preset } from '../types/editor';

const PREVIEW_SRC_URL = '/samples/sample-portrait-1990.jpg';

export function useLookPreviews(presets: Preset[]) {
  const [sourceReady, setSourceReady] = useState(false);
  const sourceImgRef = useRef<HTMLImageElement | null>(null);
  const cacheRef = useRef<Map<string, { sig: string; url: string }>>(new Map());
  const [previews, setPreviews] = useState<Record<string, string>>({});

  // Load the 1990 Raw Studio Portrait once as the canonical Look preview reference
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      sourceImgRef.current = img;
      setSourceReady(true);
    };
    img.src = PREVIEW_SRC_URL;
  }, []);

  const presetSignatures = useMemo(
    () =>
      presets.map((p) => ({
        preset: p,
        sig: `${p.updatedAt}:${JSON.stringify(p.adjustments)}`,
      })),
    [presets]
  );

  useEffect(() => {
    const img = sourceImgRef.current;
    if (!sourceReady || !img) return;

    const missing: Preset[] = [];
    const nextMap: Record<string, string> = {};

    for (const { preset, sig } of presetSignatures) {
      const cached = cacheRef.current.get(preset.id);
      if (cached && cached.sig === sig) {
        nextMap[preset.id] = cached.url;
      } else {
        missing.push(preset);
      }
    }

    if (missing.length > 0) {
      try {
        const rendered = renderPresetPreviewThumbnails(img, missing, 240, 180);
        for (const { preset, sig } of presetSignatures) {
          if (rendered[preset.id]) {
            cacheRef.current.set(preset.id, { sig, url: rendered[preset.id] });
            nextMap[preset.id] = rendered[preset.id];
          }
        }
      } catch {
        // Fallback silently if WebGL2 context is unavailable
      }
    }

    setPreviews(nextMap);
  }, [sourceReady, presetSignatures]);

  return previews;
}
