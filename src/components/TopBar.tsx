import React from 'react';
import {
  Cloud,
  Columns2,
  Download,
  Eye,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { ImageMetadata, SyncStatus } from '../types/editor';

interface TopBarProps {
  imageMeta: ImageMetadata | null;
  showOriginal: boolean;
  splitMode: boolean;
  isDirty: boolean;
  syncStatus: SyncStatus;
  onUploadClick: () => void;
  onToggleOriginal: () => void;
  onToggleSplit: () => void;
  onReset: () => void;
  onOpenSync: () => void;
  onOpenExport: () => void;
  onCycleSample: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  imageMeta,
  showOriginal,
  splitMode,
  isDirty,
  syncStatus,
  onUploadClick,
  onToggleOriginal,
  onToggleSplit,
  onReset,
  onOpenSync,
  onOpenExport,
  onCycleSample,
}) => {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <span className="brand-dot" />
          <span className="brand-name">Chroma90</span>
          <span className="brand-tag hide-sm">HD &amp; De-Synth</span>
        </div>

        {imageMeta && (
          <div className="image-pill hide-md" title={imageMeta.name}>
            <span className="image-pill-name">{imageMeta.name}</span>
            <span className="image-pill-dims">
              {imageMeta.width}×{imageMeta.height}
            </span>
          </div>
        )}
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onCycleSample}
          title="Switch built-in test sample"
        >
          <Sparkles size={15} />
          <span className="hide-sm">Sample</span>
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={onUploadClick}
          title="Open image from device"
        >
          <Upload size={15} />
          <span>Open</span>
        </button>

        <div className="toolbar-divider" />

        <button
          type="button"
          className={`btn btn-ghost ${showOriginal ? 'is-active' : ''}`}
          onClick={onToggleOriginal}
          title="Toggle Before / After (or press Space)"
          aria-pressed={showOriginal}
        >
          <Eye size={15} />
          <span className="hide-sm">{showOriginal ? 'Original' : 'Compare'}</span>
        </button>

        <button
          type="button"
          className={`btn btn-ghost ${splitMode ? 'is-active' : ''}`}
          onClick={onToggleSplit}
          title="Toggle Split Wipe View"
          aria-pressed={splitMode}
        >
          <Columns2 size={15} />
          <span className="hide-md">Split</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onReset}
          disabled={!isDirty}
          title="Reset all adjustments"
        >
          <RotateCcw size={15} />
          <span className="hide-md">Reset</span>
        </button>

        <div className="toolbar-divider" />

        <button
          type="button"
          className={`btn btn-ghost sync-btn status-${syncStatus}`}
          onClick={onOpenSync}
          title="Presets, JSON Backup & Cross-Device Sync"
        >
          <Cloud size={15} />
          <span className="hide-sm">Sync</span>
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onOpenExport}
          disabled={!imageMeta}
          title="Export graded image"
        >
          <Download size={15} />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
