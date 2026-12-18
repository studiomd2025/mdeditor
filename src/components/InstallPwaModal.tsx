import React from 'react';
import { PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface InstallPwaModalProps {
  isOpen: boolean;
  isIos: boolean;
  onClose: () => void;
}

export const InstallPwaModal: React.FC<InstallPwaModalProps> = ({
  isOpen,
  isIos,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="section-title-group">
            <Smartphone size={15} />
            <h3>Install MD Editor App</h3>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p className="field-note">
            Install <strong>MD Editor</strong> on your home screen for full-screen mobile editing and instant offline startup:
          </p>

          {isIos ? (
            <ol className="install-steps">
              <li>
                <Share size={14} />
                <span>
                  Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                </span>
              </li>
              <li>
                <PlusSquare size={14} />
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                </span>
              </li>
            </ol>
          ) : (
            <ol className="install-steps">
              <li>
                <span>
                  Open your browser menu (<strong>⋮</strong> in Chrome / Edge).
                </span>
              </li>
              <li>
                <span>
                  Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </span>
              </li>
            </ol>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
