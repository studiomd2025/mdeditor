import React, { useMemo, useRef, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { DEFAULT_CURVE_POINTS, isCurveDefault, sampleCurve256 } from '../engine/curveLut';
import { CurvePoint, ToneCurves } from '../types/editor';

interface CurveEditorProps {
  curves: ToneCurves;
  onChangeChannel: (channel: keyof ToneCurves, points: CurvePoint[]) => void;
}

type ChannelKey = keyof ToneCurves;

const CHANNELS: { key: ChannelKey; label: string; color: string }[] = [
  { key: 'rgb', label: 'RGB', color: '#eef2f6' },
  { key: 'r', label: 'R', color: '#f87171' },
  { key: 'g', label: 'G', color: '#4ade80' },
  { key: 'b', label: 'B', color: '#38bdf8' },
];

export const CurveEditor: React.FC<CurveEditorProps> = ({ curves, onChangeChannel }) => {
  const [channel, setChannel] = useState<ChannelKey>('rgb');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastPointTapRef = useRef<{ time: number; idx: number } | null>(null);

  const activePoints = curves[channel];
  const activeColor = CHANNELS.find((c) => c.key === channel)?.color ?? '#eef2f6';

  const polylinePath = useMemo(() => {
    const lut = sampleCurve256(activePoints);
    const coords: string[] = [];
    // Sample every 4th entry (65 vertices) for crisp SVG path
    for (let i = 0; i < 256; i += 4) {
      const x = (i / 255) * 240;
      const y = (1 - lut[i] / 255) * 180;
      coords.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    coords.push(`240.0,${((1 - lut[255] / 255) * 180).toFixed(1)}`);
    return coords.join(' ');
  }, [activePoints]);

  const getNormalizedCoords = (clientX: number, clientY: number): CurvePoint | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, 1 - (clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handleResetOrRemovePoint = (idx: number) => {
    if (idx === 0) {
      const next = activePoints.map((p, i) => (i === 0 ? { x: 0, y: 0 } : { ...p }));
      onChangeChannel(channel, next);
      setSelectedIdx(0);
      return;
    }
    if (idx === activePoints.length - 1) {
      const last = activePoints.length - 1;
      const next = activePoints.map((p, i) => (i === last ? { x: 1, y: 1 } : { ...p }));
      onChangeChannel(channel, next);
      setSelectedIdx(last);
      return;
    }
    const next = activePoints.filter((_, i) => i !== idx);
    onChangeChannel(channel, next);
    setSelectedIdx(null);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getNormalizedCoords(e.clientX, e.clientY);
    if (!pt) return;

    // Hit-test existing control points (generous touch/mouse radius)
    let hitIndex = -1;
    let bestDist = 0.095;
    activePoints.forEach((p, idx) => {
      const d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d < bestDist) {
        bestDist = d;
        hitIndex = idx;
      }
    });

    if (hitIndex !== -1) {
      const now = Date.now();
      const prevTap = lastPointTapRef.current;
      if (prevTap && prevTap.idx === hitIndex && now - prevTap.time < 320) {
        lastPointTapRef.current = null;
        setDragIdx(null);
        handleResetOrRemovePoint(hitIndex);
        return;
      }
      lastPointTapRef.current = { time: now, idx: hitIndex };
      setSelectedIdx(hitIndex);
      setDragIdx(hitIndex);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    lastPointTapRef.current = null;

    // Add new interior point (max 8 points)
    if (activePoints.length >= 8) return;
    const clampedX = Math.min(0.97, Math.max(0.03, pt.x));
    const next = [...activePoints, { x: clampedX, y: pt.y }].sort((a, b) => a.x - b.x);
    const newIndex = next.findIndex((p) => p.x === clampedX && p.y === pt.y);
    onChangeChannel(channel, next);
    setSelectedIdx(newIndex);
    setDragIdx(newIndex);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragIdx === null) return;
    const pt = getNormalizedCoords(e.clientX, e.clientY);
    if (!pt) return;

    const next = activePoints.map((p) => ({ ...p }));
    if (dragIdx === 0) {
      next[0] = { x: 0, y: pt.y };
    } else if (dragIdx === next.length - 1) {
      next[next.length - 1] = { x: 1, y: pt.y };
    } else {
      const minX = next[dragIdx - 1].x + 0.025;
      const maxX = next[dragIdx + 1].x - 0.025;
      next[dragIdx] = {
        x: Math.min(maxX, Math.max(minX, pt.x)),
        y: pt.y,
      };
    }
    onChangeChannel(channel, next);
  };

  const handlePointerUp = () => {
    setDragIdx(null);
  };

  const handleRemovePoint = (idx: number) => {
    if (idx <= 0 || idx >= activePoints.length - 1) return;
    const next = activePoints.filter((_, i) => i !== idx);
    onChangeChannel(channel, next);
    setSelectedIdx(null);
  };

  const canDeleteSelected =
    selectedIdx !== null && selectedIdx > 0 && selectedIdx < activePoints.length - 1;

  return (
    <div className="curve-editor">
      <div className="curve-toolbar">
        <div className="curve-channel-tabs">
          {CHANNELS.map((c) => {
            const modified = !isCurveDefault(curves[c.key]);
            return (
              <button
                key={c.key}
                type="button"
                className={`curve-tab ${channel === c.key ? 'is-active' : ''}`}
                style={{ '--ch-color': c.color } as React.CSSProperties}
                onClick={() => {
                  setChannel(c.key);
                  setSelectedIdx(null);
                }}
              >
                <span>{c.label}</span>
                {modified && <span className="ch-dot" />}
              </button>
            );
          })}
        </div>

        <div className="curve-actions">
          {canDeleteSelected && (
            <button
              type="button"
              className="card-icon-btn danger"
              onClick={() => handleRemovePoint(selectedIdx)}
              title="Remove selected point"
              aria-label="Remove selected curve point"
            >
              <Trash2 size={12} />
            </button>
          )}
          <button
            type="button"
            className="card-icon-btn"
            disabled={isCurveDefault(activePoints)}
            onClick={() => {
              onChangeChannel(
                channel,
                DEFAULT_CURVE_POINTS.map((p) => ({ ...p }))
              );
              setSelectedIdx(null);
            }}
            title={`Reset ${channel.toUpperCase()} curve`}
            aria-label={`Reset ${channel.toUpperCase()} curve`}
          >
            <RotateCcw size={12} />
          </button>
        </div>
      </div>

      <div className="curve-canvas-wrap">
        <svg
          ref={svgRef}
          viewBox="0 0 240 180"
          className="curve-svg"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* 4x4 Tone Grid */}
          {[0.25, 0.5, 0.75].map((t) => (
            <React.Fragment key={t}>
              <line
                x1={t * 240}
                y1={0}
                x2={t * 240}
                y2={180}
                stroke="rgba(255,255,255,0.07)"
                strokeWidth="1"
              />
              <line
                x1={0}
                y1={t * 180}
                x2={240}
                y2={t * 180}
                stroke="rgba(255,255,255,0.07)"
                strokeWidth="1"
              />
            </React.Fragment>
          ))}

          {/* Linear reference diagonal */}
          <line
            x1={0}
            y1={180}
            x2={240}
            y2={0}
            stroke="rgba(255,255,255,0.16)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />

          {/* Evaluated Monotone Spline */}
          <polyline
            fill="none"
            stroke={activeColor}
            strokeWidth="2"
            points={polylinePath}
          />

          {/* Control Points */}
          {activePoints.map((pt, idx) => {
            const cx = pt.x * 240;
            const cy = (1 - pt.y) * 180;
            const isSelected = selectedIdx === idx;
            return (
              <circle
                key={`${idx}-${pt.x.toFixed(3)}`}
                cx={cx}
                cy={cy}
                r={isSelected ? 5.5 : 4.2}
                fill={isSelected ? activeColor : '#090b0e'}
                stroke={activeColor}
                strokeWidth="2"
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  handleResetOrRemovePoint(idx);
                }}
              />
            );
          })}
        </svg>
      </div>
      <div className="curve-footnote">
        Tap grid to add point · Drag to shape · Double-click point to reset
      </div>
    </div>
  );
};
