import React from 'react';
import { CheckSquare, Plus, Square, X } from 'lucide-react';
import { BatchPhotoItem } from '../types/editor';

interface FilmstripBarProps {
  items: BatchPhotoItem[];
  activeId: string | null;
  onSelectActive: (id: string) => void;
  onToggleSelected: (id: string) => void;
  onToggleSelectAll: () => void;
  onRemoveItem: (id: string) => void;
  onAddPhotosClick: () => void;
}

export const FilmstripBar: React.FC<FilmstripBarProps> = ({
  items,
  activeId,
  onSelectActive,
  onToggleSelected,
  onToggleSelectAll,
  onRemoveItem,
  onAddPhotosClick,
}) => {
  if (items.length === 0) return null;

  const selectedCount = items.filter((i) => i.selected).length;
  const allSelected = selectedCount === items.length;

  return (
    <div className="filmstrip-bar">
      <div className="filmstrip-meta">
        <span className="filmstrip-label">
          BATCH ({selectedCount}/{items.length})
        </span>
        {items.length > 1 && (
          <button
            type="button"
            className="filmstrip-text-btn"
            onClick={onToggleSelectAll}
            title={allSelected ? 'Deselect all photos' : 'Select all photos'}
          >
            {allSelected ? 'NONE' : 'ALL'}
          </button>
        )}
      </div>

      <div className="filmstrip-track">
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <div
              key={item.id}
              className={`thumb-card ${isActive ? 'is-active' : ''} ${item.selected ? 'is-selected' : ''}`}
            >
              <button
                type="button"
                className="thumb-preview-btn"
                onClick={() => onSelectActive(item.id)}
                title={`${item.name} (${item.width}×${item.height})`}
              >
                <img src={item.thumbnailUrl} alt={item.name} />
              </button>

              <button
                type="button"
                className="thumb-check-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSelected(item.id);
                }}
                title={item.selected ? 'Exclude from batch export' : 'Include in batch export'}
                aria-label={`Toggle batch selection for ${item.name}`}
              >
                {item.selected ? <CheckSquare size={12} /> : <Square size={12} />}
              </button>

              {items.length > 1 && (
                <button
                  type="button"
                  className="thumb-remove-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveItem(item.id);
                  }}
                  title="Remove from filmstrip"
                  aria-label={`Remove ${item.name}`}
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          className="thumb-add-btn"
          onClick={onAddPhotosClick}
          title="Add more photos to batch"
        >
          <Plus size={15} />
          <span>ADD</span>
        </button>
      </div>
    </div>
  );
};
