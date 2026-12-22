import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Upload, ZoomIn, ZoomOut } from 'lucide-react';
import { WebGLPhotoRenderer } from '../engine/webglRenderer';
import { EditAdjustments, ImageMetadata } from '../types/editor';

interface ViewportCanvasProps {
  sourceElement: HTMLImageElement | HTMLCanvasElement | null;
  imageMeta: ImageMetadata | null;
  adjustments: EditAdjustments;
  showOriginal: boolean;
  splitMode: boolean;
  selectedSelectiveId: string | null;
  isPlacingSelective: boolean;
  showSelectiveMask: boolean;
  showSelectivePins: boolean;
  isLoadingImage?: boolean;
  onSelectSelectiveId: (id: string) => void;
  onPlaceSelectivePoint: (x: number, y: number) => void;
  onMoveSelectivePoint: (id: string, x: number, y: number) => void;
  onHoldCompareChange: (holding: boolean) => void;
  onFilesDrop: (files: File[]) => void;
}

interface Point {
  x: number;
  y: number;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 6;

export const ViewportCanvas: React.FC<ViewportCanvasProps> = ({
  sourceElement,
  imageMeta,
  adjustments,
  showOriginal,
  splitMode,
  selectedSelectiveId,
  isPlacingSelective,
  showSelectiveMask,
  showSelectivePins,
  isLoadingImage = false,
  onSelectSelectiveId,
  onPlaceSelectivePoint,
  onMoveSelectivePoint,
  onHoldCompareChange,
  onFilesDrop,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WebGLPhotoRenderer | null>(null);
  const prevSourceRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const [splitRatio, setSplitRatio] = useState(0.5);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [draggingPinId, setDraggingPinId] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [stageBounds, setStageBounds] = useState<{ width: number; height: number } | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const panRef = useRef<Point>({ x: 0, y: 0 });
  zoomRef.current = zoom;
  panRef.current = pan;

  // Multi-touch & drag tracking
  const pointersRef = useRef<Map<number, Point>>(new Map());
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startMid: Point;
    startPan: Point;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  // Clamp pan so image never leaves the viewport completely
  const clampPan = useCallback((nextPan: Point, targetZoom: number): Point => {
    if (targetZoom <= 1.01) return { x: 0, y: 0 };
    const stage = stageRef.current;
    const frame = frameRef.current;
    if (!stage || !frame) return nextPan;

    const baseW = frame.offsetWidth;
    const baseH = frame.offsetHeight;
    const stageW = stage.clientWidth;
    const stageH = stage.clientHeight;

    const maxX = Math.max(40, (baseW * targetZoom - stageW * 0.5) / 2);
    const maxY = Math.max(40, (baseH * targetZoom - stageH * 0.5) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, nextPan.x)),
      y: Math.min(maxY, Math.max(-maxY, nextPan.y)),
    };
  }, []);

  const applyZoomAtPoint = useCallback(
    (nextZoomRaw: number, clientX?: number, clientY?: number) => {
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoomRaw));
      if (nextZoom <= 1.01) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      const stage = stageRef.current;
      if (stage && clientX !== undefined && clientY !== undefined) {
        const rect = stage.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const offsetX = clientX - cx;
        const offsetY = clientY - cy;

        const prevZoom = zoomRef.current;
        const prevPan = panRef.current;
        const ratio = nextZoom / prevZoom;
        const nextPan = {
          x: offsetX - (offsetX - prevPan.x) * ratio,
          y: offsetY - (offsetY - prevPan.y) * ratio,
        };
        setZoom(nextZoom);
        setPan(clampPan(nextPan, nextZoom));
      } else {
        const ratio = nextZoom / zoomRef.current;
        setZoom(nextZoom);
        setPan((prev) => clampPan({ x: prev.x * ratio, y: prev.y * ratio }, nextZoom));
      }
    },
    [clampPan]
  );

  const resetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  // Track viewport stage dimensions so image always fills available space cleanly
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const updateBounds = () => {
      setStageBounds({
        width: Math.max(80, stage.clientWidth - 20),
        height: Math.max(80, stage.clientHeight - 20),
      });
    };

    updateBounds();
    const ro = new ResizeObserver(updateBounds);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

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

  // Upload texture & reset zoom ONLY when the actual source image changes
  const sourceWidth = imageMeta?.width ?? 0;
  const sourceHeight = imageMeta?.height ?? 0;

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !sourceElement || !sourceWidth || !sourceHeight) return;

    if (prevSourceRef.current !== sourceElement) {
      prevSourceRef.current = sourceElement;
      resetZoom();
    }

    const maxPreviewDim = 2048;
    const scale = Math.min(1, maxPreviewDim / Math.max(sourceWidth, sourceHeight));
    const previewW = Math.max(1, Math.round(sourceWidth * scale));
    const previewH = Math.max(1, Math.round(sourceHeight * scale));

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
        renderer.setImage(sourceElement, sourceWidth, sourceHeight);
      }
    } else {
      renderer.setImage(sourceElement, sourceWidth, sourceHeight);
    }

    renderer.render(adjustments, {
      bypass: showOriginal,
      splitX: splitMode ? splitRatio : 0,
    });
  }, [sourceElement, sourceWidth, sourceHeight]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-render smoothly on slider / compare changes
  const selectivePreviewIdx = showSelectiveMask
    ? (adjustments.selectivePoints ?? []).findIndex((p) => p.id === selectedSelectiveId)
    : -1;

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !sourceElement || !imageMeta) return;

    const rafId = window.requestAnimationFrame(() => {
      renderer.render(adjustments, {
        bypass: showOriginal,
        splitX: splitMode ? splitRatio : 0,
        selectivePreviewIdx,
      });
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [
    adjustments,
    showOriginal,
    splitMode,
    splitRatio,
    selectivePreviewIdx,
    sourceElement,
    imageMeta,
  ]);

  // Keyboard shortcuts for zoom (+ / - / 0)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        applyZoomAtPoint(zoomRef.current * 1.25);
      } else if (e.key === '-') {
        e.preventDefault();
        applyZoomAtPoint(zoomRef.current / 1.25);
      } else if (e.key === '0') {
        e.preventDefault();
        resetZoom();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyZoomAtPoint, resetZoom]);

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = Math.min(0.96, Math.max(0.04, (clientX - rect.left) / rect.width));
    setSplitRatio(next);
  }, []);

  const getCanvasNormalizedPoint = useCallback((clientX: number, clientY: number): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.min(0.98, Math.max(0.02, (clientX - rect.left) / rect.width)),
      y: Math.min(0.98, Math.max(0.02, (clientY - rect.top) / rect.height)),
    };
  }, []);

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!sourceElement) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    applyZoomAtPoint(zoomRef.current * factor, e.clientX, e.clientY);
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore clicks on the zoom HUD buttons or selective pins (handled directly on pin)
    if ((e.target as HTMLElement).closest('.zoom-hud')) return;
    if ((e.target as HTMLElement).closest('.selective-pin')) return;

    // Place a new Selective Control Point if in placing mode
    if (isPlacingSelective) {
      const pt = getCanvasNormalizedPoint(e.clientX, e.clientY);
      if (pt) {
        onPlaceSelectivePoint(pt.x, pt.y);
      }
      return;
    }

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);

    // Two-finger pinch start (mobile)
    if (pointersRef.current.size === 2) {
      onHoldCompareChange(false);
      setIsDraggingSplit(false);
      panDragRef.current = null;
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = {
        startDist: Math.max(10, dist),
        startZoom: zoomRef.current,
        startMid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
        startPan: { ...panRef.current },
      };
      return;
    }

    if (pointersRef.current.size > 2) return;

    // Double-tap / double-click zoom toggle
    const now = Date.now();
    const lastTap = lastTapRef.current;
    if (
      lastTap &&
      now - lastTap.time < 280 &&
      Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 28
    ) {
      lastTapRef.current = null;
      onHoldCompareChange(false);
      if (zoomRef.current > 1.1) {
        resetZoom();
      } else {
        applyZoomAtPoint(2.5, e.clientX, e.clientY);
      }
      return;
    }
    lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };

    // Split wipe drag if touching handle OR touching canvas while unzoomed
    const hitSplitHandle = Boolean((e.target as HTMLElement).closest('.split-divider'));
    if (splitMode && (hitSplitHandle || zoomRef.current <= 1.01)) {
      setIsDraggingSplit(true);
      updateSplitFromClientX(e.clientX);
      return;
    }

    if (zoomRef.current > 1.01) {
      panDragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startPanX: panRef.current.x,
        startPanY: panRef.current.y,
        moved: false,
      };
    } else {
      onHoldCompareChange(true);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Active 2-finger pinch + pan
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };

      const nextZoom = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, pinchRef.current.startZoom * (dist / pinchRef.current.startDist))
      );

      if (nextZoom <= 1.01) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      } else {
        const stage = stageRef.current;
        if (stage) {
          const rect = stage.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const startRelX = pinchRef.current.startMid.x - cx;
          const startRelY = pinchRef.current.startMid.y - cy;
          const ratio = nextZoom / pinchRef.current.startZoom;

          const nextPan = {
            x: mid.x - cx - (startRelX - pinchRef.current.startPan.x) * ratio,
            y: mid.y - cy - (startRelY - pinchRef.current.startPan.y) * ratio,
          };
          setZoom(nextZoom);
          setPan(clampPan(nextPan, nextZoom));
        }
      }
      return;
    }

    if (draggingPinId) {
      const pt = getCanvasNormalizedPoint(e.clientX, e.clientY);
      if (pt) {
        onMoveSelectivePoint(draggingPinId, pt.x, pt.y);
      }
      return;
    }

    if (splitMode && isDraggingSplit) {
      updateSplitFromClientX(e.clientX);
      return;
    }

    if (panDragRef.current && panDragRef.current.pointerId === e.pointerId) {
      const dx = e.clientX - panDragRef.current.startX;
      const dy = e.clientY - panDragRef.current.startY;
      if (Math.hypot(dx, dy) > 3) {
        panDragRef.current.moved = true;
      }
      setPan(
        clampPan(
          { x: panDragRef.current.startPanX + dx, y: panDragRef.current.startPanY + dy },
          zoomRef.current
        )
      );
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (panDragRef.current?.pointerId === e.pointerId) {
      panDragRef.current = null;
    }
    if (draggingPinId) {
      setDraggingPinId(null);
    }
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
      className={`viewport-stage ${isDragOver ? 'is-drag-over' : ''} ${zoom > 1 ? 'is-zoomed' : ''} ${isPlacingSelective ? 'is-placing-selective' : ''}`}
      onWheel={handleStageWheel}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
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
        <>
          {(!sourceElement || isLoadingImage) && (
            <div className="viewport-loader" role="status" aria-live="polite">
              <div className="viewport-loader-label">LOADING IMAGE…</div>
              <div className="viewport-progress-track">
                <div className="viewport-progress-bar" />
              </div>
            </div>
          )}

          <div
            ref={frameRef}
            className="canvas-frame"
            style={{
              display: sourceElement && !isLoadingImage ? 'flex' : 'none',
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            }}
          >
          <canvas
            ref={canvasRef}
            className="editor-canvas"
            style={
              stageBounds
                ? {
                    maxWidth: `${stageBounds.width}px`,
                    maxHeight: `${stageBounds.height}px`,
                  }
                : undefined
            }
          />

          {splitMode && (
            <>
              <div
                className="split-divider"
                style={{ left: `${splitRatio * 100}%` }}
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

          {/* Selective Control Point Pins */}
          {showSelectivePins &&
            (adjustments.selectivePoints ?? []).map((pt, idx) => {
            const isSelected = pt.id === selectedSelectiveId;
            return (
              <div
                key={pt.id}
                className={`selective-pin ${isSelected ? 'is-selected' : ''}`}
                style={{
                  left: `${pt.x * 100}%`,
                  top: `${pt.y * 100}%`,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectSelectiveId(pt.id);
                  setDraggingPinId(pt.id);
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (draggingPinId !== pt.id) return;
                  e.stopPropagation();
                  const nextPt = getCanvasNormalizedPoint(e.clientX, e.clientY);
                  if (nextPt) {
                    onMoveSelectivePoint(pt.id, nextPt.x, nextPt.y);
                  }
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setDraggingPinId(null);
                }}
                title={`P${idx + 1} (${pt.mode}) — drag to move`}
              >
                {isSelected && (
                  <div
                    className="selective-radius-ring"
                    style={{
                      width: `${pt.radius * 2.2}px`,
                      height: `${pt.radius * 2.2}px`,
                    }}
                  />
                )}
                <span>P{idx + 1}</span>
              </div>
            );
          })}
          </div>
        </>
      )}

      {/* Floating Zoom Controls (PC + Mobile) */}
      {!webglError && sourceElement && (
        <div className="zoom-hud" role="group" aria-label="Image zoom controls">
          <button
            type="button"
            className="zoom-hud-btn"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => applyZoomAtPoint(zoom / 1.35)}
            title="Zoom out (-)"
            aria-label="Zoom out"
          >
            <ZoomOut size={13} />
          </button>

          <button
            type="button"
            className="zoom-hud-readout"
            onClick={resetZoom}
            title="Reset zoom to Fit (0)"
          >
            {zoom <= 1.01 ? 'FIT' : `${zoom.toFixed(1)}×`}
          </button>

          <button
            type="button"
            className="zoom-hud-btn"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => applyZoomAtPoint(zoom * 1.35)}
            title="Zoom in (+)"
            aria-label="Zoom in"
          >
            <ZoomIn size={13} />
          </button>

          {zoom > 1.01 && (
            <button
              type="button"
              className="zoom-hud-btn"
              onClick={resetZoom}
              title="Reset to 100% Fit"
              aria-label="Fit image to screen"
            >
              <Maximize2 size={12} />
            </button>
          )}
        </div>
      )}

      {!splitMode && !showOriginal && zoom <= 1.01 && (
        <div className="canvas-hint hide-lg">
          Hold to compare · Scroll / double-click to zoom · Space to toggle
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
