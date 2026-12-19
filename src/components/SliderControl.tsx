import React, { useEffect, useRef, useState } from 'react';

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  bipolar?: boolean;
  hint?: string;
  onChange: (value: number) => void;
  onReset?: () => void;
}

export const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  bipolar = false,
  hint,
  onChange,
  onReset,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraft(String(value));
    }
  }, [value, isEditing]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const commitDraft = () => {
    const parsed = Number(draft.trim());
    if (draft.trim() !== '' && Number.isFinite(parsed)) {
      const snapped = Math.round(parsed / step) * step;
      const clamped = Math.min(max, Math.max(min, snapped));
      if (clamped !== value) {
        onChange(clamped);
      }
    }
    setIsEditing(false);
  };

  const range = max - min;
  const pct = ((value - min) / range) * 100;
  const zeroPct = ((0 - min) / range) * 100;

  const fillLeft = bipolar ? Math.min(zeroPct, pct) : 0;
  const fillWidth = bipolar ? Math.abs(pct - zeroPct) : pct;

  const formatted = bipolar && value > 0 ? `+${value}` : `${value}`;

  return (
    <div className="slider-row">
      <div className="slider-header">
        <div className="slider-label-wrap" onDoubleClick={onReset} title="Double-click to reset">
          <span className="slider-label">{label}</span>
          {hint && <span className="slider-hint">{hint}</span>}
        </div>

        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            className="slider-value-input"
            value={draft}
            aria-label={`${label} numeric value`}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitDraft();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setDraft(String(value));
                setIsEditing(false);
              }
            }}
          />
        ) : (
          <button
            type="button"
            className={`slider-value ${value !== 0 ? 'is-modified' : ''}`}
            onClick={() => {
              setDraft(String(value));
              setIsEditing(true);
            }}
            onDoubleClick={onReset}
            title="Click to type a value · Double-click slider to reset"
          >
            {formatted}
          </button>
        )}
      </div>
      <div className="slider-track-wrap">
        <div className="slider-track-bg" />
        <div
          className="slider-track-fill"
          style={{
            left: `${fillLeft}%`,
            width: `${fillWidth}%`,
          }}
        />
        {bipolar && <div className="slider-zero-tick" style={{ left: `${zeroPct}%` }} />}
        <input
          type="range"
          className="slider-input"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
          onDoubleClick={onReset}
        />
      </div>
    </div>
  );
};
