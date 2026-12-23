import React from 'react';
import { AppMode } from '../types/editor';

interface ModeSwitcherProps {
  mode: AppMode;
  onChangeMode: (mode: AppMode) => void;
}

const MODES: { id: AppMode; label: string }[] = [
  { id: 'edit', label: 'EDIT' },
  { id: 'grid', label: 'GRID' },
  { id: 'scale', label: 'SCALE' },
];

export const ModeSwitcher: React.FC<ModeSwitcherProps> = ({ mode, onChangeMode }) => {
  return (
    <div
      className="mode-switcher"
      role="tablist"
      aria-label="Workspace mode"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        border: '1px solid rgba(255,255,255,0.14)',
        background: '#0a0d12',
        padding: '2px',
        gap: '2px',
      }}
    >
      {MODES.map((m) => {
        const active = mode === m.id;
        return (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChangeMode(m.id)}
            style={{
              padding: '3px 9px',
              fontSize: '10px',
              fontFamily: '"Space Mono", monospace',
              fontWeight: 700,
              letterSpacing: '0.06em',
              border: 'none',
              borderRadius: 0,
              cursor: 'pointer',
              background: active ? '#49d3b0' : 'transparent',
              color: active ? '#071012' : 'rgba(232,236,242,0.72)',
              transition: 'background 120ms ease, color 120ms ease',
            }}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
};
