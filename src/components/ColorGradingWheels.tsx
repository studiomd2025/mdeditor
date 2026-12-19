import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ColorGrading3Way, GradeWheel } from '../types/editor';
import { SliderControl } from './SliderControl';

interface ColorGradingWheelsProps {
  colorGrade: ColorGrading3Way;
  onChangeWheel: (band: keyof ColorGrading3Way, wheel: GradeWheel) => void;
}

type BandKey = keyof ColorGrading3Way;

const BANDS: { key: BandKey; label: string; defaultHue: number }[] = [
  { key: 'shadows', label: 'SHADOWS', defaultHue: 210 },
  { key: 'midtones', label: 'MIDTONES', defaultHue: 35 },
  { key: 'highlights', label: 'HIGHLIGHTS', defaultHue: 45 },
];

export const ColorGradingWheels: React.FC<ColorGradingWheelsProps> = ({
  colorGrade,
  onChangeWheel,
}) => {
  const [band, setBand] = useState<BandKey>('shadows');
  const [dragging, setDragging] = useState(false);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const lastWheelTapRef = useRef<number | null>(null);

  const [editingField, setEditingField] = useState<'hue' | 'amount' | null>(null);
  const [draftVal, setDraftVal] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeWheel = colorGrade[band];

  useEffect(() => {
    if (editingField && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingField]);

  const commitField = () => {
    if (!editingField) return;
    const parsed = Number(draftVal.trim());
    if (draftVal.trim() !== '' && Number.isFinite(parsed)) {
      if (editingField === 'hue') {
        const wrapped = ((Math.round(parsed) % 360) + 360) % 360;
        onChangeWheel(band, { ...activeWheel, hue: wrapped });
      } else {
        const clamped = Math.min(100, Math.max(0, Math.round(parsed)));
        onChangeWheel(band, { ...activeWheel, amount: clamped });
      }
    }
    setEditingField(null);
  };

  const resetActiveBand = () => {
    const defHue = BANDS.find((b) => b.key === band)?.defaultHue ?? 0;
    onChangeWheel(band, { hue: defHue, amount: 0, luma: 0 });
  };

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2 - 6;

    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.min(radius, Math.hypot(dx, dy));

    // Angle in degrees: 0 = top (Red), clockwise matches conic-gradient(from 0deg)
    let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    if (deg < 0) deg += 360;

    const amount = Math.round((dist / radius) * 100);
    onChangeWheel(band, {
      ...activeWheel,
      hue: Math.round(deg) % 360,
      amount,
    });
  };

  // Compute puck coordinates inside 144x144 wheel
  const wheelRadius = 66;
  const rad = (activeWheel.hue * Math.PI) / 180;
  const rDist = (activeWheel.amount / 100) * wheelRadius;
  const puckX = Math.sin(rad) * rDist;
  const puckY = -Math.cos(rad) * rDist;

  return (
    <div className="grade-wheels">
      <div className="grade-band-tabs">
        {BANDS.map((b) => {
          const w = colorGrade[b.key];
          const hasTint = w.amount > 0 || w.luma !== 0;
          return (
            <button
              key={b.key}
              type="button"
              className={`grade-band-tab ${band === b.key ? 'is-active' : ''}`}
              onClick={() => {
                setEditingField(null);
                setBand(b.key);
              }}
            >
              <span
                className="band-swatch"
                style={{
                  background:
                    w.amount > 0
                      ? `hsl(${w.hue}, 85%, 60%)`
                      : hasTint
                        ? '#eef2f6'
                        : 'rgba(255,255,255,0.16)',
                }}
              />
              <span>{b.label}</span>
            </button>
          );
        })}
      </div>

      <div className="wheel-stage-row">
        <div
          ref={wheelRef}
          className="color-wheel"
          onPointerDown={(e) => {
            const now = Date.now();
            if (lastWheelTapRef.current && now - lastWheelTapRef.current < 320) {
              lastWheelTapRef.current = null;
              setDragging(false);
              resetActiveBand();
              return;
            }
            lastWheelTapRef.current = now;
            setDragging(true);
            updateFromPointer(e.clientX, e.clientY);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragging) updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onDoubleClick={(e) => {
            e.stopPropagation();
            resetActiveBand();
          }}
          title="Drag to set hue & tint · Double-click/tap to reset"
        >
          <div className="color-wheel-center-cross" />
          <div
            className="color-wheel-puck"
            style={{
              transform: `translate(${puckX}px, ${puckY}px)`,
              background:
                activeWheel.amount > 0 ? `hsl(${activeWheel.hue}, 90%, 60%)` : '#eef2f6',
            }}
          />
        </div>

        <div className="wheel-readouts">
          <div className="wheel-stat">
            <span>HUE</span>
            {editingField === 'hue' ? (
              <input
                ref={inputRef}
                type="text"
                inputMode="numeric"
                className="slider-value-input"
                value={draftVal}
                aria-label="Hue angle"
                onChange={(e) => setDraftVal(e.target.value)}
                onBlur={commitField}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitField();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setEditingField(null);
                  }
                }}
              />
            ) : (
              <button
                type="button"
                className="wheel-stat-btn"
                onClick={() => {
                  setDraftVal(String(activeWheel.hue));
                  setEditingField('hue');
                }}
                title="Click to type Hue (0-359°)"
              >
                {activeWheel.hue}°
              </button>
            )}
          </div>

          <div className="wheel-stat">
            <span>TINT</span>
            {editingField === 'amount' ? (
              <input
                ref={inputRef}
                type="text"
                inputMode="numeric"
                className="slider-value-input"
                value={draftVal}
                aria-label="Tint intensity"
                onChange={(e) => setDraftVal(e.target.value)}
                onBlur={commitField}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitField();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setEditingField(null);
                  }
                }}
              />
            ) : (
              <button
                type="button"
                className="wheel-stat-btn"
                onClick={() => {
                  setDraftVal(String(activeWheel.amount));
                  setEditingField('amount');
                }}
                title="Click to type Tint (0-100)"
              >
                {activeWheel.amount}
              </button>
            )}
          </div>

          <button
            type="button"
            className="btn btn-ghost wheel-reset-btn"
            disabled={activeWheel.amount === 0 && activeWheel.luma === 0}
            onClick={resetActiveBand}
          >
            <RotateCcw size={12} />
            <span>RESET</span>
          </button>
        </div>
      </div>

      <SliderControl
        label={`${BANDS.find((b) => b.key === band)?.label ?? ''} Luminance`}
        value={activeWheel.luma}
        min={-50}
        max={50}
        bipolar
        onChange={(v) => onChangeWheel(band, { ...activeWheel, luma: v })}
        onReset={() => onChangeWheel(band, { ...activeWheel, luma: 0 })}
      />
      <div className="curve-footnote">
        Drag wheel to tint · Click Hue/Tint to type · Double-click wheel to reset
      </div>
    </div>
  );
};
