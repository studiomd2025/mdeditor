import React from 'react';
import { Check, Copy, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import { isCurveDefault } from '../engine/curveLut';
import { ADJUSTMENT_META } from '../presets/builtInPresets';
import { Preset } from '../types/editor';

interface RecipeInfoModalProps {
  preset: Preset | null;
  onClose: () => void;
  onApply: (preset: Preset) => void;
  onDuplicate: (preset: Preset) => void;
  onEdit?: (preset: Preset) => void;
  onDelete?: (presetId: string) => void;
  onResetDefault?: (preset: Preset) => void;
}

export const RecipeInfoModal: React.FC<RecipeInfoModalProps> = ({
  preset,
  onClose,
  onApply,
  onDuplicate,
  onEdit,
  onDelete,
  onResetDefault,
}) => {
  if (!preset) return null;

  const isBuiltIn = preset.category === 'built-in';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card recipe-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="recipe-title-block">
            <span className="recipe-badge">
              {isBuiltIn ? 'SIGNATURE LOOK' : 'CUSTOM RECIPE'}
            </span>
            <h3>{preset.name}</h3>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {preset.description && <p className="recipe-notes">{preset.description}</p>}

          <div className="recipe-grid">
            {ADJUSTMENT_META.map(({ key, label, bipolar }) => {
              const val = preset.adjustments[key] ?? 0;
              const display = bipolar && val > 0 ? `+${val}` : `${val}`;
              return (
                <div key={key} className={`recipe-cell ${val !== 0 ? 'is-nonzero' : ''}`}>
                  <span className="recipe-cell-label">{label}</span>
                  <span className="recipe-cell-val">{display}</span>
                </div>
              );
            })}

            <div
              className={`recipe-cell ${
                !isCurveDefault(preset.adjustments.curves.rgb) ||
                !isCurveDefault(preset.adjustments.curves.r) ||
                !isCurveDefault(preset.adjustments.curves.g) ||
                !isCurveDefault(preset.adjustments.curves.b)
                  ? 'is-nonzero'
                  : ''
              }`}
            >
              <span className="recipe-cell-label">Tone Curves</span>
              <span className="recipe-cell-val">
                {(['rgb', 'r', 'g', 'b'] as const)
                  .filter((ch) => !isCurveDefault(preset.adjustments.curves[ch]))
                  .map((ch) => ch.toUpperCase())
                  .join('/') || 'Linear'}
              </span>
            </div>

            {(['shadows', 'midtones', 'highlights'] as const).map((band) => {
              const w = preset.adjustments.colorGrade[band];
              const active = w.amount > 0 || w.luma !== 0;
              return (
                <div key={band} className={`recipe-cell ${active ? 'is-nonzero' : ''}`}>
                  <span className="recipe-cell-label">
                    Grade {band[0].toUpperCase() + band.slice(1)}
                  </span>
                  <span className="recipe-cell-val">
                    {active ? `${w.hue}° / ${w.amount} (${w.luma >= 0 ? `+${w.luma}` : w.luma})` : '0'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="modal-footer recipe-footer">
          <div className="recipe-footer-left">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                onDuplicate(preset);
                onClose();
              }}
            >
              <Copy size={13} />
              <span>Duplicate</span>
            </button>

            {isBuiltIn && onResetDefault && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  onResetDefault(preset);
                  onClose();
                }}
              >
                <RotateCcw size={13} />
                <span>Reset Default</span>
              </button>
            )}

            {!isBuiltIn && onEdit && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  onClose();
                  onEdit(preset);
                }}
              >
                <Pencil size={13} />
                <span>Edit</span>
              </button>
            )}

            {!isBuiltIn && onDelete && (
              <button
                type="button"
                className="btn btn-ghost btn-danger"
                onClick={() => {
                  onDelete(preset.id);
                  onClose();
                }}
              >
                <Trash2 size={13} />
                <span>Delete</span>
              </button>
            )}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onApply(preset);
              onClose();
            }}
          >
            <Check size={14} />
            <span>Apply</span>
          </button>
        </div>
      </div>
    </div>
  );
};
