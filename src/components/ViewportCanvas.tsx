import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { WebGLPhotoRenderer } from '../engine/webglRenderer';
import { EditAdjustments, ImageMetadata } from '../types/editor';

interface ViewportCanvasProps {
  sourceElement: HTMLImageElement | HTMLCanvasElement | null;
  imageMeta: ImageMetadata | null;
  adjustments: EditAdjustments;
  showOriginal: boolean;
  splitMode: boolean;
  onHoldCompareChange: (holding: boolean) => void;
  onFilesDrop: (files: File[]) => void;
}

export const ViewportCanvas: React.FC<ViewportCanvasProps> = ({
  sourceElement,
  imageMeta,
  adjustments,
  showOriginal,
  splitMode,
  onHoldCompareChange,
  onFilesDrop,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WebGLPhotoRenderer | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [splitRatio, setSplitRatio] = useState(0.5);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Initialize WebGL2 renderer once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const renderer = new WebGLPhotoRenderer(canvas);
      rendererRef.current = renderer;
      setWebglError(null);
      return () => {
        renderer.dispose();
        rendererRef.current = null;
      };
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL2 unavailable');
    }
  }, []);

  // Upload texture when source image changes
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !sourceElement || !imageMeta) return;

    // Cap live preview texture at 2048px longest edge for ultra-smooth 60fps mobile interaction;
    // Full native resolution is rendered cleanly during export.
    const maxPreviewDim = 2048;
    const scale = Math.min(1, maxPreviewDim / Math.max(imageMeta.width, imageMeta.height));
    const previewW = Math.max(1, Math.round(imageMeta.width * scale));
    const previewH = Math.max(1, Math.round(imageMeta.height * scale));

    if (scale < 1) {
      const temp = document.createElement('canvas');
      temp.width = previewW;
      temp.height = previewH;
      const ctx = temp.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sourceElement, 0, 0, previewW, previewH);
        renderer.setImage(temp, previewW, previewH);
      } else {
        renderer.setImage(sourceElement, imageMeta.width, imageMeta.height);
      }
    } else {
      renderer.setImage(sourceElement, imageMeta.width, imageMeta.height);
    }

    renderer.render(adjustments, {
      bypass: showOriginal,
      splitX: splitMode ? splitRatio : 0,
    });
  }, [sourceElement, imageMeta]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-render smoothly on slider / compare changes via requestAnimationFrame
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !sourceElement || !imageMeta) return;

    const rafId = window.requestAnimationFrame(() => {
      renderer.render(adjustments, {
        bypass: showOriginal,
        splitX: splitMode ? splitRatio : 0,
      });
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [adjustments, showOriginal, splitMode, splitRatio, sourceElement, imageMeta]);

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = Math.min(0.96, Math.max(0.04, (clientX - rect.left) / rect.width));
    setSplitRatio(next);
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (splitMode) {
      setIsDraggingSplit(true);
      updateSplitFromClientX(e.clientX);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } else {
      onHoldCompareChange(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (splitMode && isDraggingSplit) {
      updateSplitFromClientX(e.clientX);
    }
  };

  const handlePointerUp = () => {
    if (splitMode) {
      setIsDraggingSplit(false);
    } else {
      onHoldCompareChange(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files ?? []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) {
      onFilesDrop(files);
    }
  };

  return (
    <main
      ref={stageRef}
      className={`viewport-stage ${isDragOver ? 'is-drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      {webglError ? (
        <div className="viewport-fallback">
          <p>{webglError}</p>
        </div>
      ) : (
        <div
          className="canvas-frame"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            if (!splitMode) onHoldCompareChange(false);
          }}
        >
          <canvas ref={canvasRef} className="editor-canvas" />

          {splitMode && (
            <>
              <div
                className="split-divider"
                style={{ left: `${splitRatio * 100}%` }}
                aria-hidden="true"
              >
                <div className="split-handle">
                  <span>‹ ›</span>
                </div>
              </div>
              <div className="badge-overlay badge-left">BEFORE</div>
              <div className="badge-overlay badge-right">AFTER</div>
            </>
          )}

          {!splitMode && showOriginal && (
            <div className="badge-overlay badge-center">ORIGINAL</div>
          )}

          {!splitMode && !showOriginal && (
            <div className="canvas-hint hide-sm">Hold image to peek original · Space to toggle</div>
          )}
        </div>
      )}

      {isDragOver && (
        <div className="drop-overlay">
          <Upload size={30} />
          <span>DROP IMAGE(S) TO LOAD</span>
        </div>
      )}
    </main>
  );
};
