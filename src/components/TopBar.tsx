import React from 'react';
import {
  Cloud,
  CloudOff,
  Columns2,
  Download,
  Eye,
  Grid2x2,
  History,
  Redo2,
  RotateCcw,
  Smartphone,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';
import { ImageMetadata, SyncStatus } from '../types/editor';

interface TopBarProps {
  imageMeta: ImageMetadata | null;
  selectedBatchCount: number;
  showOriginal: boolean;
  splitMode: boolean;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  historyCount: number;
  syncStatus: SyncStatus;
  isOnline: boolean;
  hasQueuedSync: boolean;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onUploadClick: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenHistory: () => void;
  onToggleOriginal: () => void;
  onToggleSplit: () => void;
  onReset: () => void;
  onOpenSync: () => void;
  onOpenCollage: () => void;
  onOpenExport: () => void;
  onCycleSample: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  imageMeta,
  selectedBatchCount,
  showOriginal,
  splitMode,
  isDirty,
  canUndo,
  canRedo,
  historyCount,
  syncStatus,
  isOnline,
  hasQueuedSync,
  canInstallPwa,
  onInstallPwa,
  onUploadClick,
  onUndo,
  onRedo,
  onOpenHistory,
  onToggleOriginal,
  onToggleSplit,
  onReset,
  onOpenSync,
  onOpenCollage,
  onOpenExport,
  onCycleSample,
}) => {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <img src="/icons/favicon.png" alt="MD Editor" className="brand-icon" />
          <span className="brand-name">MD EDITOR</span>
          <span className="brand-tag hide-lg">90s HD // DE-SYNTH</span>
        </div>

        {imageMeta && (
          <div className="image-pill hide-xl" title={imageMeta.name}>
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
          <Sparkles size={14} />
          <span className="btn-label-lg">SAMPLE</span>
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={onUploadClick}
          title="Open one or multiple images"
        >
          <Upload size={14} />
          <span className="btn-label-sm">OPEN</span>
        </button>

        <div className="toolbar-divider hide-xs" />

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 size={14} />
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
          aria-label="Redo"
        >
          <Redo2 size={14} />
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onOpenHistory}
          title={`Edit History (${historyCount})`}
          aria-label="Edit History"
        >
          <History size={14} />
          <span className="btn-label-xl">HISTORY</span>
        </button>

        <div className="toolbar-divider hide-xs" />

        <button
          type="button"
          className={`btn btn-ghost ${showOriginal ? 'is-active' : ''}`}
          onClick={onToggleOriginal}
          title="Toggle Before / After (or press Space)"
          aria-pressed={showOriginal}
        >
          <Eye size={14} />
          <span className="btn-label-lg">{showOriginal ? 'ORIGINAL' : 'COMPARE'}</span>
        </button>

        <button
          type="button"
          className={`btn btn-ghost ${splitMode ? 'is-active' : ''}`}
          onClick={onToggleSplit}
          title="Toggle Split Wipe View"
          aria-pressed={splitMode}
        >
          <Columns2 size={14} />
          <span className="btn-label-xl">SPLIT</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onReset}
          disabled={!isDirty}
          title="Reset all adjustments"
        >
          <RotateCcw size={14} />
          <span className="btn-label-xl">RESET</span>
        </button>

        <div className="toolbar-divider hide-xs" />

        {canInstallPwa && (
          <button
            type="button"
            className="btn btn-secondary install-pwa-btn"
            onClick={onInstallPwa}
            title="Install MD Editor as an app"
          >
            <Smartphone size={14} />
            <span className="btn-label-md">APP</span>
          </button>
        )}

        <button
          type="button"
          className={`btn btn-ghost sync-btn status-${syncStatus} ${!isOnline ? 'is-offline' : ''} ${hasQueuedSync ? 'has-queued' : ''}`}
          onClick={onOpenSync}
          title={
            !isOnline
              ? 'Offline mode — edits saved locally (click to queue sync)'
              : hasQueuedSync
                ? 'Back online — queued sync ready to publish'
                : 'Presets, Offline Status & Device Handoff'
          }
        >
          {isOnline ? <Cloud size={14} /> : <CloudOff size={14} />}
          <span className="btn-label-lg">
            {!isOnline ? 'OFFLINE' : hasQueuedSync ? 'SYNC*' : 'SYNC'}
          </span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onOpenCollage}
          title="Open Photo Grid & Collage Studio"
        >
          <Grid2x2 size={14} />
          <span className="btn-label-lg">GRID</span>
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onOpenExport}
          disabled={!imageMeta}
          title="Export photo or batch ZIP"
        >
          <Download size={14} />
          <span className="btn-label-xs">
            {selectedBatchCount > 1 ? `EXPORT (${selectedBatchCount})` : 'EXPORT'}
          </span>
        </button>
      </div>
    </header>
  );
};
