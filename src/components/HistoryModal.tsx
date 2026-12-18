import React from 'react';
import { History, Redo2, RotateCcw, Undo2, X } from 'lucide-react';
import { HistoryEntry } from '../types/editor';

interface HistoryModalProps {
  isOpen: boolean;
  history: HistoryEntry[];
  historyIndex: number;
  canUndo: boolean;
  canRedo: boolean;
  onClose: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onJumpTo: (index: number) => void;
  onResetAll: () => void;
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  history,
  historyIndex,
  canUndo,
  canRedo,
  onClose,
  onUndo,
  onRedo,
  onJumpTo,
  onResetAll,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="section-title-group">
            <History size={15} />
            <h3>Edit History ({history.length})</h3>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="history-toolbar">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!canUndo}
              onClick={onUndo}
            >
              <Undo2 size={13} />
              <span>UNDO</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!canRedo}
              onClick={onRedo}
            >
              <Redo2 size={13} />
              <span>REDO</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                onResetAll();
                onClose();
              }}
            >
              <RotateCcw size={13} />
              <span>RESET ALL</span>
            </button>
          </div>

          <div className="history-list" role="list">
            {[...history].reverse().map((entry, revIdx) => {
              const actualIdx = history.length - 1 - revIdx;
              const isCurrent = actualIdx === historyIndex;
              const isFuture = actualIdx > historyIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="listitem"
                  className={`history-row ${isCurrent ? 'is-current' : ''} ${isFuture ? 'is-future' : ''}`}
                  onClick={() => onJumpTo(actualIdx)}
                >
                  <span className="history-step-num">#{actualIdx + 1}</span>
                  <span className="history-step-label">{entry.label}</span>
                  <span className="history-step-time">{formatTime(entry.timestamp)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
