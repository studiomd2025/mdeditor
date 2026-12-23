import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { CollagePage } from './components/CollagePage';
import { ControlPanel } from './components/ControlPanel';
import { EditPresetModal } from './components/EditPresetModal';
import { ExportModal } from './components/ExportModal';
import { FilmstripBar } from './components/FilmstripBar';
import { HistoryModal } from './components/HistoryModal';
import { InstallPwaModal } from './components/InstallPwaModal';
import { RecipeInfoModal } from './components/RecipeInfoModal';
import { ScalePage } from './components/ScalePage';
import { SyncModal } from './components/SyncModal';
import { TopBar } from './components/TopBar';
import { ViewportCanvas } from './components/ViewportCanvas';
import { loadSampleImageElement, SAMPLE_IMAGES } from './engine/sampleGenerator';
import { exportFullResolutionBlob } from './engine/webglRenderer';
import { usePhotoEditor } from './hooks/usePhotoEditor';
import { usePwaInstall } from './hooks/usePwaInstall';
import { cloneAdjustments, DEFAULT_ADJUSTMENTS } from './presets/builtInPresets';
import { normalizeAdjustments } from './sync/localStorageSync';
import {
  loadOfflineWorkspacePhotos,
  loadQueuedSyncMeta,
  QueuedSyncMeta,
  saveOfflineWorkspacePhotos,
  saveQueuedSyncMeta,
} from './sync/offlineStore';
import { getSyncPhotoPublicUrl, HandoffPhotoRecord } from './sync/supabaseSync';
import { AppMode, BatchPhotoItem, ExportOptions, ImageMetadata, Preset } from './types/editor';

function createThumbnailDataUrl(
  source: HTMLImageElement | HTMLCanvasElement,
  srcW: number,
  srcH: number
): string {
  const maxThumb = 140;
  const scale = Math.min(1, maxThumb / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(source, 0, 0, w, h);
  }
  return c.toDataURL('image/jpeg', 0.8);
}

function loadFileAsBatchItem(file: File): Promise<BatchPhotoItem> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        id: `photo-${crypto.randomUUID()}`,
        name: file.name,
        width: img.naturalWidth,
        height: img.naturalHeight,
        source: 'upload',
        element: img,
        thumbnailUrl: createThumbnailDataUrl(img, img.naturalWidth, img.naturalHeight),
        selected: true,
        adjustments: cloneAdjustments(DEFAULT_ADJUSTMENTS),
        activePresetId: null,
        objectUrl,
        file,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not decode ${file.name}`));
    };
    img.src = objectUrl;
  });
}

function loadRemoteUrlAsBatchItem(record: HandoffPhotoRecord, url: string): Promise<BatchPhotoItem> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      resolve({
        id: record.id,
        name: record.name,
        width: img.naturalWidth || record.width,
        height: img.naturalHeight || record.height,
        source: 'upload',
        element: img,
        thumbnailUrl: createThumbnailDataUrl(
          img,
          img.naturalWidth || record.width,
          img.naturalHeight || record.height
        ),
        selected: record.selected,
        adjustments: normalizeAdjustments(record.adjustments),
        activePresetId: record.activePresetId ?? null,
      });
    };
    img.onerror = () => reject(new Error(`Could not load synced photo ${record.name}`));
    img.src = url;
  });
}

export function App() {
  const {
    adjustments,
    activePresetId,
    allPresets,
    customPresets,
    hiddenBuiltInCount,
    isDirty,
    history,
    historyIndex,
    canUndo,
    canRedo,
    undo,
    redo,
    jumpToHistory,
    syncStatus,
    updateAdjustment,
    updateCurveChannel,
    updateColorGradeWheel,
    updateDuotone,
    addSelectivePoint,
    updateSelectivePoint,
    removeSelectivePoint,
    applyPreset,
    resetAll,
    loadPhotoState,
    saveCustomPreset,
    deletePreset,
    restoreBuiltInPresets,
    duplicatePreset,
    updateCustomPreset,
    resetPresetToDefault,
    exportPresetsJson,
    importPresetsJson,
    createHandoff,
    loadHandoff,
  } = usePhotoEditor();

  const {
    canInstall: canInstallPwa,
    isIos,
    showInstructions: showInstallModal,
    setShowInstructions: setShowInstallModal,
    triggerInstall: triggerPwaInstall,
  } = usePwaInstall();

  const [sampleIndex, setSampleIndex] = useState(0);
  const [batchItems, setBatchItems] = useState<BatchPhotoItem[]>([]);
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [queuedSync, setQueuedSync] = useState<QueuedSyncMeta | null>(null);
  const workspaceHydratedRef = useRef(false);

  const [toggleOriginal, setToggleOriginal] = useState(false);
  const [holdOriginal, setHoldOriginal] = useState(false);
  const [splitMode, setSplitMode] = useState(false);

  const [isExportOpen, setIsExportOpen] = useState(false);
  const [appMode, setAppMode] = useState<AppMode>('edit');
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [recipeInfoPreset, setRecipeInfoPreset] = useState<Preset | null>(null);
  const [editingPreset, setEditingPreset] = useState<Preset | null>(null);

  const [selectedSelectiveId, setSelectedSelectiveId] = useState<string | null>(null);
  const [isPlacingSelective, setIsPlacingSelective] = useState(false);
  const [showSelectiveMask, setShowSelectiveMask] = useState(false);
  const [showSelectivePins, setShowSelectivePins] = useState(true);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ current: number; total: number } | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const batchItemsRef = useRef<BatchPhotoItem[]>([]);
  batchItemsRef.current = batchItems;

  const activeItem = useMemo(
    () => batchItems.find((item) => item.id === activePhotoId) ?? batchItems[0] ?? null,
    [batchItems, activePhotoId]
  );

  const imageMeta: ImageMetadata | null = useMemo(() => {
    if (!activeItem) return null;
    return {
      name: activeItem.name,
      width: activeItem.width,
      height: activeItem.height,
      source: activeItem.source,
    };
  }, [activeItem?.name, activeItem?.width, activeItem?.height, activeItem?.source]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedBatchItems = useMemo(
    () => batchItems.filter((item) => item.selected),
    [batchItems]
  );

  const uploadedPhotoCount = useMemo(
    () => batchItems.filter((item) => item.source === 'upload').length,
    [batchItems]
  );

  const buildSampleItem = useCallback(async (idx: number): Promise<BatchPhotoItem> => {
    const spec = SAMPLE_IMAGES[idx % SAMPLE_IMAGES.length];
    const loaded = await loadSampleImageElement(spec);
    return {
      id: `sample-${spec.id}`,
      name: `${spec.label}.${loaded.ext}`,
      width: loaded.width,
      height: loaded.height,
      source: 'sample',
      element: loaded.element,
      thumbnailUrl: createThumbnailDataUrl(loaded.element, loaded.width, loaded.height),
      selected: true,
      adjustments: cloneAdjustments(DEFAULT_ADJUSTMENTS),
      activePresetId: null,
    };
  }, []);

  const handleLoadHandoffCode = useCallback(
    async (codeOrToken: string): Promise<{ presetCount: number; photoCount: number }> => {
      const { presetCount, photos } = await loadHandoff(codeOrToken);
      if (photos.length === 0) {
        return { presetCount, photoCount: 0 };
      }

      const restored: BatchPhotoItem[] = [];
      let nextActiveId: string | null = null;

      for (const rec of photos) {
        if (rec.source === 'sample') {
          const idx = Math.max(
            0,
            SAMPLE_IMAGES.findIndex((s) => `sample-${s.id}` === rec.id)
          );
          const sample = await buildSampleItem(idx);
          sample.selected = rec.selected;
          sample.adjustments = normalizeAdjustments(rec.adjustments);
          sample.activePresetId = rec.activePresetId ?? null;
          restored.push(sample);
          if (rec.isActive) nextActiveId = sample.id;
        } else if (rec.storagePath) {
          const publicUrl = getSyncPhotoPublicUrl(rec.storagePath);
          if (publicUrl) {
            try {
              const item = await loadRemoteUrlAsBatchItem(rec, publicUrl);
              restored.push(item);
              if (rec.isActive) nextActiveId = item.id;
            } catch {
              // Skip failed remote image without blocking rest of handoff
            }
          }
        }
      }

      if (restored.length > 0) {
        for (const old of batchItemsRef.current) {
          if (old.objectUrl) URL.revokeObjectURL(old.objectUrl);
        }
        setBatchItems(restored);
        const targetId = nextActiveId ?? restored[0].id;
        setActivePhotoId(targetId);
        const targetItem = restored.find((i) => i.id === targetId) ?? restored[0];
        loadPhotoState(targetItem.adjustments, targetItem.activePresetId);
      }

      return { presetCount, photoCount: restored.length };
    },
    [buildSampleItem, loadHandoff]
  );

  // Track online/offline state and load queued sync status
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    void loadQueuedSyncMeta().then((q) => {
      if (q) setQueuedSync(q);
    });
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Keep the active photo's own adjustments & preset ID synced as you edit
  useEffect(() => {
    if (!activePhotoId) return;
    setBatchItems((prev) =>
      prev.map((item) =>
        item.id === activePhotoId
          ? {
              ...item,
              adjustments: cloneAdjustments(adjustments),
              activePresetId,
            }
          : item
      )
    );
  }, [adjustments, activePresetId, activePhotoId]);

  // Persist uploaded/sample workspace photos to IndexedDB for offline reopen
  useEffect(() => {
    if (!workspaceHydratedRef.current) return;
    void saveOfflineWorkspacePhotos(batchItems, activePhotoId);
  }, [batchItems, activePhotoId]);

  const handleQueueSync = useCallback(async (includePhotos: boolean) => {
    const meta: QueuedSyncMeta = {
      queuedAt: new Date().toISOString(),
      includePhotos,
    };
    setQueuedSync(meta);
    await saveQueuedSyncMeta(meta);
  }, []);

  const handleClearQueuedSync = useCallback(async () => {
    setQueuedSync(null);
    await saveQueuedSyncMeta(null);
  }, []);

  // Load ?sync=CODE, or restore offline IndexedDB workspace, or fall back to sample 0
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const syncParam = params.get('sync');

    const loadDefaultSample = async () => {
      const initial = await buildSampleItem(0);
      if (cancelled) return;
      setBatchItems((prev) => (prev.length === 0 ? [initial] : prev));
      setActivePhotoId((prev) => prev ?? initial.id);
      workspaceHydratedRef.current = true;
    };

    const restoreOfflineOrSample = async () => {
      const offlineRecords = await loadOfflineWorkspacePhotos();
      if (cancelled) return;
      if (offlineRecords.length === 0) {
        await loadDefaultSample();
        return;
      }

      const restored: BatchPhotoItem[] = [];
      let nextActiveId: string | null = null;
      for (const rec of offlineRecords) {
        if (rec.source === 'sample') {
          const idx = Math.max(
            0,
            SAMPLE_IMAGES.findIndex((s) => `sample-${s.id}` === rec.id)
          );
          const sample = await buildSampleItem(idx);
          sample.selected = rec.selected;
          sample.adjustments = normalizeAdjustments(rec.adjustments);
          sample.activePresetId = rec.activePresetId ?? null;
          restored.push(sample);
          if (rec.isActive) nextActiveId = sample.id;
        } else if (rec.blob) {
          try {
            const file = new File([rec.blob], rec.name, {
              type: rec.blob.type || 'image/jpeg',
            });
            const item = await loadFileAsBatchItem(file);
            item.id = rec.id;
            item.selected = rec.selected;
            if (rec.adjustments) {
              item.adjustments = normalizeAdjustments(rec.adjustments);
              item.activePresetId = rec.activePresetId ?? null;
            }
            restored.push(item);
            if (rec.isActive) nextActiveId = item.id;
          } catch {
            // Skip unreadable blob
          }
        }
      }

      if (cancelled) return;
      if (restored.length > 0) {
        const targetId = nextActiveId ?? restored[0].id;
        setBatchItems(restored);
        setActivePhotoId(targetId);
        const targetItem = restored.find((i) => i.id === targetId) ?? restored[0];
        if (offlineRecords.some((r) => Boolean(r.adjustments))) {
          loadPhotoState(targetItem.adjustments, targetItem.activePresetId);
        } else {
          // Migrate legacy single-session adjustments onto the active photo
          setBatchItems((prev) =>
            prev.map((p) =>
              p.id === targetId
                ? { ...p, adjustments: cloneAdjustments(adjustments), activePresetId }
                : p
            )
          );
        }
        workspaceHydratedRef.current = true;
      } else {
        await loadDefaultSample();
      }
    };

    if (syncParam) {
      void handleLoadHandoffCode(syncParam)
        .then((res) => {
          const cleanUrl = `${window.location.origin}${window.location.pathname}`;
          window.history.replaceState({}, '', cleanUrl);
          if (!cancelled && res.photoCount === 0) {
            void restoreOfflineOrSample();
          } else {
            workspaceHydratedRef.current = true;
          }
        })
        .catch(() => {
          if (!cancelled) void restoreOfflineOrSample();
        });
    } else {
      void restoreOfflineOrSample();
    }

    return () => {
      cancelled = true;
      for (const item of batchItemsRef.current) {
        if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
      }
    };
  }, [buildSampleItem, handleLoadHandoffCode]);

  const handleLoadFiles = useCallback(async (files: File[], appendOnly = false) => {
    if (files.length === 0) return;
    const loaded = (
      await Promise.allSettled(files.map((f) => loadFileAsBatchItem(f)))
    )
      .filter((r): r is PromiseFulfilledResult<BatchPhotoItem> => r.status === 'fulfilled')
      .map((r) => r.value);

    if (loaded.length === 0) return;

    setBatchItems((prev) => {
      const onlyInitialSample = prev.length === 1 && prev[0].source === 'sample';
      if (!appendOnly && onlyInitialSample) {
        return loaded;
      }
      return [...prev, ...loaded];
    });
    setActivePhotoId(loaded[0].id);
    loadPhotoState(loaded[0].adjustments, loaded[0].activePresetId, `Opened ${loaded[0].name}`);
  }, [loadPhotoState]);

  // Spacebar Before/After + Ctrl/Cmd+Z Undo & Ctrl/Cmd+Y / Shift+Z Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          undo();
          return;
        }
        if (k === 'y' || (k === 'z' && e.shiftKey)) {
          e.preventDefault();
          redo();
          return;
        }
      }

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setToggleOriginal((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  const handleCycleSample = async () => {
    const next = (sampleIndex + 1) % SAMPLE_IMAGES.length;
    setSampleIndex(next);
    const sampleItem = await buildSampleItem(next);
    setBatchItems((prev) => {
      const nonSample = prev.filter((item) => item.source !== 'sample');
      return [sampleItem, ...nonSample];
    });
    setActivePhotoId(sampleItem.id);
  };

  const handleSelectActivePhoto = useCallback(
    (id: string) => {
      if (id === activePhotoId) return;
      const target = batchItemsRef.current.find((item) => item.id === id);
      if (!target) return;
      setActivePhotoId(id);
      setSelectedSelectiveId(null);
      loadPhotoState(target.adjustments, target.activePresetId, `Switch: ${target.name}`);
    },
    [activePhotoId, loadPhotoState]
  );

  const handleApplyToSelected = useCallback(() => {
    setBatchItems((prev) =>
      prev.map((item) =>
        item.selected
          ? {
              ...item,
              adjustments: cloneAdjustments(adjustments),
              activePresetId,
            }
          : item
      )
    );
  }, [adjustments, activePresetId]);

  const handleToggleSelected = useCallback((id: string) => {
    setBatchItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item))
    );
  }, []);

  const handleToggleSelectAll = useCallback(() => {
    setBatchItems((prev) => {
      const allSelected = prev.every((item) => item.selected);
      return prev.map((item) => ({ ...item, selected: !allSelected }));
    });
  }, []);

  const handleRemoveBatchItem = useCallback(
    (id: string) => {
      setBatchItems((prev) => {
        const target = prev.find((i) => i.id === id);
        if (target?.objectUrl) URL.revokeObjectURL(target.objectUrl);
        const remaining = prev.filter((i) => i.id !== id);
        if (activePhotoId === id) {
          const nextItem = remaining[0];
          setActivePhotoId(nextItem?.id ?? null);
          if (nextItem) {
            loadPhotoState(nextItem.adjustments, nextItem.activePresetId);
          }
        }
        return remaining;
      });
    },
    [activePhotoId, loadPhotoState]
  );

  const handleExportSingle = async (options: ExportOptions) => {
    if (!activeItem) return;
    setIsExporting(true);
    setExportProgress(null);
    try {
      const blob = await exportFullResolutionBlob(
        activeItem.element,
        activeItem.width,
        activeItem.height,
        adjustments,
        options
      );
      const ext = options.format === 'image/png' ? 'png' : 'jpg';
      const baseName = activeItem.name.replace(/\.[^.]+$/, '');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseName}-md-editor.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      setIsExportOpen(false);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportBatchZip = async (options: ExportOptions) => {
    const targets = selectedBatchItems.length > 0 ? selectedBatchItems : activeItem ? [activeItem] : [];
    if (targets.length === 0) return;

    setIsExporting(true);
    setExportProgress({ current: 0, total: targets.length });
    try {
      const zip = new JSZip();
      const ext = options.format === 'image/png' ? 'png' : 'jpg';
      const usedNames = new Set<string>();

      for (let i = 0; i < targets.length; i++) {
        const item = targets[i];
        setExportProgress({ current: i + 1, total: targets.length });

        const itemAdj = item.id === activeItem?.id ? adjustments : item.adjustments;
        const blob = await exportFullResolutionBlob(
          item.element,
          item.width,
          item.height,
          itemAdj,
          options
        );

        const baseName = item.name.replace(/\.[^.]+$/, '');
        let fileName = `${baseName}-md-editor.${ext}`;
        let suffix = 2;
        while (usedNames.has(fileName)) {
          fileName = `${baseName}-md-editor-${suffix}.${ext}`;
          suffix++;
        }
        usedNames.add(fileName);
        zip.file(fileName, blob);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `md-editor-batch-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      setIsExportOpen(false);
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  const showOriginal = toggleOriginal || holdOriginal;

  if (appMode === 'grid') {
    return (
      <CollagePage
        batchItems={batchItems}
        onChangeMode={setAppMode}
      />
    );
  }

  if (appMode === 'scale') {
    return (
      <ScalePage
        activeItem={activeItem}
        adjustments={adjustments}
        onChangeMode={setAppMode}
      />
    );
  }

  return (
    <div className="app-shell">
      <TopBar
        imageMeta={imageMeta}
        selectedBatchCount={selectedBatchItems.length}
        showOriginal={showOriginal}
        splitMode={splitMode}
        isDirty={isDirty}
        canUndo={canUndo}
        canRedo={canRedo}
        historyCount={history.length}
        syncStatus={syncStatus}
        isOnline={isOnline}
        hasQueuedSync={Boolean(queuedSync)}
        canInstallPwa={canInstallPwa}
        onInstallPwa={() => void triggerPwaInstall()}
        onUploadClick={() => fileInputRef.current?.click()}
        onUndo={undo}
        onRedo={redo}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onToggleOriginal={() => setToggleOriginal((v) => !v)}
        onToggleSplit={() => setSplitMode((v) => !v)}
        onReset={resetAll}
        onOpenSync={() => setIsSyncOpen(true)}
        onChangeMode={setAppMode}
        onOpenExport={() => setIsExportOpen(true)}
        onCycleSample={() => void handleCycleSample()}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) void handleLoadFiles(files, false);
          e.target.value = '';
        }}
      />

      <div className="workspace-body">
        <div className="stage-column">
          <ViewportCanvas
            sourceElement={activeItem?.element ?? null}
            imageMeta={imageMeta}
            adjustments={adjustments}
            showOriginal={showOriginal}
            splitMode={splitMode}
            selectedSelectiveId={selectedSelectiveId}
            isPlacingSelective={isPlacingSelective}
            showSelectiveMask={showSelectiveMask}
            showSelectivePins={showSelectivePins}
            onSelectSelectiveId={(id) => setSelectedSelectiveId(id)}
            onPlaceSelectivePoint={(x, y) => {
              const id = addSelectivePoint(x, y, 'auto');
              if (id) setSelectedSelectiveId(id);
              setIsPlacingSelective(false);
            }}
            onMoveSelectivePoint={(id, x, y) =>
              updateSelectivePoint(id, { x, y }, 'Selective: Move Point')
            }
            onHoldCompareChange={setHoldOriginal}
            onFilesDrop={(files) => void handleLoadFiles(files, false)}
          />

          <FilmstripBar
            items={batchItems}
            activeId={activeItem?.id ?? null}
            onSelectActive={handleSelectActivePhoto}
            onToggleSelected={handleToggleSelected}
            onToggleSelectAll={handleToggleSelectAll}
            onApplyToSelected={handleApplyToSelected}
            onRemoveItem={handleRemoveBatchItem}
            onAddPhotosClick={() => fileInputRef.current?.click()}
          />
        </div>

        <ControlPanel
          adjustments={adjustments}
          presets={allPresets}
          activePresetId={activePresetId}
          hiddenBuiltInCount={hiddenBuiltInCount}
          selectedSelectiveId={selectedSelectiveId}
          isPlacingSelective={isPlacingSelective}
          showSelectiveMask={showSelectiveMask}
          showSelectivePins={showSelectivePins}
          onSelectSelectiveId={setSelectedSelectiveId}
          onTogglePlacingSelective={() => setIsPlacingSelective((v) => !v)}
          onToggleSelectiveMask={() => setShowSelectiveMask((v) => !v)}
          onToggleSelectivePins={() => setShowSelectivePins((v) => !v)}
          onAddSelectivePoint={(x, y, mode) => {
            const id = addSelectivePoint(x, y, mode);
            if (id) setSelectedSelectiveId(id);
            setIsPlacingSelective(false);
          }}
          onUpdateSelectivePoint={updateSelectivePoint}
          onRemoveSelectivePoint={(id) => {
            removeSelectivePoint(id);
            if (selectedSelectiveId === id) setSelectedSelectiveId(null);
          }}
          onUpdateAdjustment={updateAdjustment}
          onUpdateCurveChannel={updateCurveChannel}
          onUpdateColorGradeWheel={updateColorGradeWheel}
          onUpdateDuotone={updateDuotone}
          onApplyPreset={applyPreset}
          onSavePresetClick={() => setIsSyncOpen(true)}
          onShowRecipeInfo={(preset) => setRecipeInfoPreset(preset)}
          onDuplicatePreset={(preset) => void duplicatePreset(preset)}
          onEditCustomPreset={(preset) => setEditingPreset(preset)}
          onDeletePreset={(id) => void deletePreset(id)}
          onRestoreBuiltInPresets={restoreBuiltInPresets}
          onResetBuiltInPreset={resetPresetToDefault}
        />
      </div>

      <ExportModal
        isOpen={isExportOpen}
        imageMeta={imageMeta}
        selectedBatchCount={selectedBatchItems.length}
        isExporting={isExporting}
        exportProgress={exportProgress}
        onClose={() => setIsExportOpen(false)}
        onExportSingle={(opts) => void handleExportSingle(opts)}
        onExportBatchZip={(opts) => void handleExportBatchZip(opts)}
      />

      <SyncModal
        isOpen={isSyncOpen}
        isOnline={isOnline}
        queuedSync={queuedSync}
        uploadedPhotoCount={uploadedPhotoCount}
        customPresetCount={customPresets.length}
        onClose={() => setIsSyncOpen(false)}
        onSavePreset={saveCustomPreset}
        onExportJson={exportPresetsJson}
        onImportJson={importPresetsJson}
        onGenerateHandoff={(includePhotos) =>
          createHandoff({
            items: batchItems,
            activePhotoId: activeItem?.id ?? null,
            includePhotos,
          })
        }
        onQueueSync={handleQueueSync}
        onClearQueuedSync={handleClearQueuedSync}
        onLoadHandoff={handleLoadHandoffCode}
      />

      <RecipeInfoModal
        preset={recipeInfoPreset}
        onClose={() => setRecipeInfoPreset(null)}
        onApply={applyPreset}
        onDuplicate={(p) => void duplicatePreset(p)}
        onEdit={(p) => setEditingPreset(p)}
        onDelete={(id) => void deletePreset(id)}
        onResetDefault={resetPresetToDefault}
      />

      <HistoryModal
        isOpen={isHistoryOpen}
        history={history}
        historyIndex={historyIndex}
        canUndo={canUndo}
        canRedo={canRedo}
        onClose={() => setIsHistoryOpen(false)}
        onUndo={undo}
        onRedo={redo}
        onJumpTo={jumpToHistory}
        onResetAll={resetAll}
      />

      <EditPresetModal
        preset={editingPreset}
        onClose={() => setEditingPreset(null)}
        onSave={updateCustomPreset}
      />

      <InstallPwaModal
        isOpen={showInstallModal}
        isIos={isIos}
        onClose={() => setShowInstallModal(false)}
      />
    </div>
  );
}

export default App;
