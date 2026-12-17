import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlPanel } from './components/ControlPanel';
import { ExportModal } from './components/ExportModal';
import { SyncModal } from './components/SyncModal';
import { TopBar } from './components/TopBar';
import { ViewportCanvas } from './components/ViewportCanvas';
import { generateSampleImageCanvas, SAMPLE_IMAGES } from './engine/sampleGenerator';
import { exportFullResolutionBlob } from './engine/webglRenderer';
import { usePhotoEditor } from './hooks/usePhotoEditor';
import { ExportOptions, ImageMetadata } from './types/editor';

export function App() {
  const {
    adjustments,
    activePresetId,
    allPresets,
    isDirty,
    cloudAvailable,
    cloudUser,
    syncStatus,
    syncMessage,
    updateAdjustment,
    applyPreset,
    resetAll,
    saveCustomPreset,
    deleteCustomPreset,
    exportPresetsJson,
    importPresetsJson,
    requestCloudSignIn,
    logoutCloud,
    syncFromCloud,
  } = usePhotoEditor();

  const [sampleIndex, setSampleIndex] = useState(0);
  const [sourceElement, setSourceElement] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);
  const [imageMeta, setImageMeta] = useState<ImageMetadata | null>(null);

  const [toggleOriginal, setToggleOriginal] = useState(false);
  const [holdOriginal, setHoldOriginal] = useState(false);
  const [splitMode, setSplitMode] = useState(false);

  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const loadSampleByIndex = useCallback((idx: number) => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const spec = SAMPLE_IMAGES[idx % SAMPLE_IMAGES.length];
    const sampleCanvas = generateSampleImageCanvas(spec.id);
    setSourceElement(sampleCanvas);
    setImageMeta({
      name: `${spec.label}.png`,
      width: sampleCanvas.width,
      height: sampleCanvas.height,
      source: 'sample',
    });
  }, []);

  // Load initial testable sample immediately on mount
  useEffect(() => {
    loadSampleByIndex(0);
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, [loadSampleByIndex]);

  const handleLoadFile = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      objectUrlRef.current = url;
      setSourceElement(img);
      setImageMeta({
        name: file.name,
        width: img.naturalWidth,
        height: img.naturalHeight,
        source: 'upload',
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, []);

  // Spacebar Before/After shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setToggleOriginal((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCycleSample = () => {
    const next = (sampleIndex + 1) % SAMPLE_IMAGES.length;
    setSampleIndex(next);
    loadSampleByIndex(next);
  };

  const handleExport = async (options: ExportOptions) => {
    if (!sourceElement || !imageMeta) return;
    setIsExporting(true);
    try {
      const blob = await exportFullResolutionBlob(
        sourceElement,
        imageMeta.width,
        imageMeta.height,
        adjustments,
        options
      );
      const ext = options.format === 'image/png' ? 'png' : 'jpg';
      const baseName = imageMeta.name.replace(/\.[^.]+$/, '');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseName}-chroma90.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      setIsExportOpen(false);
    } finally {
      setIsExporting(false);
    }
  };

  const showOriginal = toggleOriginal || holdOriginal;

  return (
    <div className="app-shell">
      <TopBar
        imageMeta={imageMeta}
        showOriginal={showOriginal}
        splitMode={splitMode}
        isDirty={isDirty}
        syncStatus={syncStatus}
        onUploadClick={() => fileInputRef.current?.click()}
        onToggleOriginal={() => setToggleOriginal((v) => !v)}
        onToggleSplit={() => setSplitMode((v) => !v)}
        onReset={resetAll}
        onOpenSync={() => setIsSyncOpen(true)}
        onOpenExport={() => setIsExportOpen(true)}
        onCycleSample={handleCycleSample}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleLoadFile(file);
          e.target.value = '';
        }}
      />

      <div className="workspace-body">
        <ViewportCanvas
          sourceElement={sourceElement}
          imageMeta={imageMeta}
          adjustments={adjustments}
          showOriginal={showOriginal}
          splitMode={splitMode}
          onHoldCompareChange={setHoldOriginal}
          onFileDrop={handleLoadFile}
        />

        <ControlPanel
          adjustments={adjustments}
          presets={allPresets}
          activePresetId={activePresetId}
          onUpdateAdjustment={updateAdjustment}
          onApplyPreset={applyPreset}
          onSavePresetClick={() => setIsSyncOpen(true)}
          onDeleteCustomPreset={deleteCustomPreset}
        />
      </div>

      <ExportModal
        isOpen={isExportOpen}
        imageMeta={imageMeta}
        isExporting={isExporting}
        onClose={() => setIsExportOpen(false)}
        onExport={handleExport}
      />

      <SyncModal
        isOpen={isSyncOpen}
        cloudAvailable={cloudAvailable}
        cloudUser={cloudUser}
        syncStatus={syncStatus}
        syncMessage={syncMessage}
        onClose={() => setIsSyncOpen(false)}
        onSavePreset={saveCustomPreset}
        onExportJson={exportPresetsJson}
        onImportJson={importPresetsJson}
        onRequestSignIn={requestCloudSignIn}
        onSignOut={logoutCloud}
        onSyncNow={async () => {
          if (cloudUser) await syncFromCloud(cloudUser);
        }}
      />
    </div>
  );
}

export default App;
