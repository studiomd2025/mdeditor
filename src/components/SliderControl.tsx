import React from 'react';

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
  const range = max - min;
  const pct = ((value - min) / range) * 100;
  const zeroPct = ((0 - min) / range) * 100;

  const fillLeft = bipolar ? Math.min(zeroPct, pct) : 0;
  const fillWidth = bipolar ? Math.abs(pct - zeroPct) : pct;

  const formatted = bipolar && value > 0 ? `+${value}` : `${value}`;

  return (
    <div className="slider-row">
      <div className="slider-header">
        <div className="slider-label-wrap">
          <span className="slider-label">{label}</span>
          {hint && <span className="slider-hint">{hint}</span>}
        </div>
        <button
          type="button"
          className={`slider-value ${value !== 0 ? 'is-modified' : ''}`}
          onClick={onReset}
          title="Click to reset this slider to 0"
        >
          {formatted}
        </button>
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
