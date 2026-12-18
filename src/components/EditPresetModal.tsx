import React, { useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import { Preset } from '../types/editor';

interface EditPresetModalProps {
  preset: Preset | null;
  onClose: () => void;
  onSave: (
    presetId: string,
    updates: { name: string; description: string; overwriteAdjustments: boolean }
  ) => Promise<void>;
}

export const EditPresetModal: React.FC<EditPresetModalProps> = ({
  preset,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [overwriteAdjustments, setOverwriteAdjustments] = useState(false);

  useEffect(() => {
    if (preset) {
      setName(preset.name);
      setDescription(preset.description);
      setOverwriteAdjustments(false);
    }
  }, [preset]);

  if (!preset) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onSave(preset.id, { name, description, overwriteAdjustments });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Edit Custom Look</h3>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label htmlFor="edit-preset-name">Look Name</label>
              <input
                id="edit-preset-name"
                type="text"
                className="text-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="edit-preset-desc">Recipe Notes</label>
              <textarea
                id="edit-preset-desc"
                rows={3}
                className="text-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes on white balance, grain, or scene fit..."
              />
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={overwriteAdjustments}
                onChange={(e) => setOverwriteAdjustments(e.target.checked)}
              />
              <span>Update saved slider values to match current preview</span>
            </label>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              <Save size={14} />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
