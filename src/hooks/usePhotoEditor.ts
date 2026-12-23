import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { areCurvesDefault, isColorGradeDefault } from '../engine/curveLut';
import {
  ADJUSTMENT_META,
  BUILT_IN_PRESETS,
  cloneAdjustments,
  DEFAULT_ADJUSTMENTS,
  ScalarAdjustmentKey,
} from '../presets/builtInPresets';
import {
  createExportBundle,
  loadHiddenBuiltInIds,
  loadLocalPresets,
  loadLocalSession,
  mergePresetLists,
  parseImportBundle,
  saveHiddenBuiltInIds,
  saveLocalPresets,
  saveLocalSession,
} from '../sync/localStorageSync';
import {
  createCloudHandoff,
  fetchCloudHandoff,
  HandoffPhotoRecord,
} from '../sync/supabaseSync';
import {
  BatchPhotoItem,
  ColorGrading3Way,
  CurvePoint,
  EditAdjustments,
  GradeWheel,
  HistoryEntry,
  Preset,
  SavedSessionState,
  SelectivePoint,
  SyncStatus,
  ToneCurves,
} from '../types/editor';

const MAX_HISTORY = 50;

export function usePhotoEditor() {
  const initialSession = useMemo(() => loadLocalSession(), []);
  const initialAdjustments = useMemo(
    () => cloneAdjustments(initialSession?.adjustments ?? DEFAULT_ADJUSTMENTS),
    [initialSession]
  );
  const initialPresetId = initialSession?.activePresetId ?? null;

  const [adjustments, setAdjustments] = useState<EditAdjustments>(initialAdjustments);
  const [activePresetId, setActivePresetId] = useState<string | null>(initialPresetId);
  const [customPresets, setCustomPresets] = useState<Preset[]>(() => loadLocalPresets());
  const [hiddenBuiltInIds, setHiddenBuiltInIds] = useState<string[]>(() => loadHiddenBuiltInIds());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');

  // Undo / Redo / History state
  const [history, setHistory] = useState<HistoryEntry[]>(() => [
    {
      id: 'hist-init',
      label: initialPresetId ? 'Session Restored' : 'Initial State',
      timestamp: Date.now(),
      adjustments: cloneAdjustments(initialAdjustments),
      activePresetId: initialPresetId,
    },
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const historyIndexRef = useRef(0);
  historyIndexRef.current = historyIndex;

  const pendingHistoryRef = useRef<{
    timer: number;
    label: string;
    adjustments: EditAdjustments;
    activePresetId: string | null;
  } | null>(null);

  const hasPendingLocalEditRef = useRef(false);

  const visibleBuiltInPresets = useMemo(
    () => BUILT_IN_PRESETS.filter((p) => !hiddenBuiltInIds.includes(p.id)),
    [hiddenBuiltInIds]
  );

  const allPresets = useMemo(
    () => [...visibleBuiltInPresets, ...customPresets],
    [visibleBuiltInPresets, customPresets]
  );

  const isDirty = useMemo(() => {
    const scalarChanged = ADJUSTMENT_META.some(
      ({ key }) => adjustments[key] !== DEFAULT_ADJUSTMENTS[key]
    );
    return (
      scalarChanged ||
      !areCurvesDefault(adjustments.curves) ||
      !isColorGradeDefault(adjustments.colorGrade) ||
      (adjustments.selectivePoints?.length ?? 0) > 0
    );
  }, [adjustments]);

  // Auto-save active session locally
  useEffect(() => {
    if (!hasPendingLocalEditRef.current) return;
    const session: SavedSessionState = {
      activePresetId,
      adjustments,
      updatedAt: new Date().toISOString(),
    };
    saveLocalSession(session);
    hasPendingLocalEditRef.current = false;
  }, [adjustments, activePresetId]);

  // Persist local custom presets & hidden built-in preset list
  useEffect(() => {
    saveLocalPresets(customPresets);
  }, [customPresets]);

  useEffect(() => {
    saveHiddenBuiltInIds(hiddenBuiltInIds);
  }, [hiddenBuiltInIds]);

  const commitHistoryImmediate = useCallback(
    (label: string, nextAdj: EditAdjustments, nextPresetId: string | null) => {
      if (pendingHistoryRef.current) {
        window.clearTimeout(pendingHistoryRef.current.timer);
        pendingHistoryRef.current = null;
      }

      const entry: HistoryEntry = {
        id: `hist-${crypto.randomUUID()}`,
        label,
        timestamp: Date.now(),
        adjustments: cloneAdjustments(nextAdj),
        activePresetId: nextPresetId,
      };

      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndexRef.current + 1);
        const combined = [...sliced, entry];
        const trimmed =
          combined.length > MAX_HISTORY ? combined.slice(combined.length - MAX_HISTORY) : combined;
        historyIndexRef.current = trimmed.length - 1;
        setHistoryIndex(trimmed.length - 1);
        return trimmed;
      });
    },
    []
  );

  const scheduleDebouncedHistory = useCallback(
    (label: string, nextAdj: EditAdjustments, nextPresetId: string | null) => {
      if (pendingHistoryRef.current) {
        window.clearTimeout(pendingHistoryRef.current.timer);
      }
      const timer = window.setTimeout(() => {
        pendingHistoryRef.current = null;
        commitHistoryImmediate(label, nextAdj, nextPresetId);
      }, 360);
      pendingHistoryRef.current = {
        timer,
        label,
        adjustments: cloneAdjustments(nextAdj),
        activePresetId: nextPresetId,
      };
    },
    [commitHistoryImmediate]
  );

  const flushPendingHistory = useCallback(() => {
    if (!pendingHistoryRef.current) return;
    const pending = pendingHistoryRef.current;
    window.clearTimeout(pending.timer);
    pendingHistoryRef.current = null;
    commitHistoryImmediate(pending.label, pending.adjustments, pending.activePresetId);
  }, [commitHistoryImmediate]);

  const jumpToHistory = useCallback(
    (targetIdx: number) => {
      flushPendingHistory();
      setHistory((prev) => {
        const clamped = Math.min(prev.length - 1, Math.max(0, targetIdx));
        const target = prev[clamped];
        if (target) {
          hasPendingLocalEditRef.current = true;
          setAdjustments(cloneAdjustments(target.adjustments));
          setActivePresetId(target.activePresetId);
          historyIndexRef.current = clamped;
          setHistoryIndex(clamped);
        }
        return prev;
      });
    },
    [flushPendingHistory]
  );

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const undo = useCallback(() => {
    flushPendingHistory();
    if (historyIndexRef.current <= 0) return;
    jumpToHistory(historyIndexRef.current - 1);
  }, [flushPendingHistory, jumpToHistory]);

  const redo = useCallback(() => {
    flushPendingHistory();
    if (historyIndexRef.current >= history.length - 1) return;
    jumpToHistory(historyIndexRef.current + 1);
  }, [flushPendingHistory, history.length, jumpToHistory]);

  const updateAdjustment = useCallback(
    (key: ScalarAdjustmentKey, value: number) => {
      hasPendingLocalEditRef.current = true;
      setActivePresetId(null);
      setAdjustments((prev) => {
        const next = { ...prev, [key]: value };
        const meta = ADJUSTMENT_META.find((m) => m.key === key);
        const formatted = meta?.bipolar && value > 0 ? `+${value}` : `${value}`;
        scheduleDebouncedHistory(`${meta?.label ?? key} ${formatted}`, next, null);
        return next;
      });
    },
    [scheduleDebouncedHistory]
  );

  const updateCurveChannel = useCallback(
    (channel: keyof ToneCurves, points: CurvePoint[]) => {
      hasPendingLocalEditRef.current = true;
      setActivePresetId(null);
      setAdjustments((prev) => {
        const next = {
          ...prev,
          curves: {
            ...prev.curves,
            [channel]: points.map((p) => ({ ...p })),
          },
        };
        scheduleDebouncedHistory(`Tone Curve (${channel.toUpperCase()})`, next, null);
        return next;
      });
    },
    [scheduleDebouncedHistory]
  );

  const updateColorGradeWheel = useCallback(
    (band: keyof ColorGrading3Way, wheel: GradeWheel) => {
      hasPendingLocalEditRef.current = true;
      setActivePresetId(null);
      setAdjustments((prev) => {
        const next = {
          ...prev,
          colorGrade: {
            ...prev.colorGrade,
            [band]: { ...wheel },
          },
        };
        const label = band[0].toUpperCase() + band.slice(1);
        scheduleDebouncedHistory(`Color Grade (${label})`, next, null);
        return next;
      });
    },
    [scheduleDebouncedHistory]
  );

  const updateDuotone = useCallback(
    (
      patch: Partial<
        Pick<
          EditAdjustments,
          | 'duotoneEnabled'
          | 'duotoneIntensity'
          | 'duotoneShadowColor'
          | 'duotoneMidtoneColor'
          | 'duotoneHighlightColor'
        >
      >
    ) => {
      hasPendingLocalEditRef.current = true;
      setActivePresetId(null);
      setAdjustments((prev) => {
        const next = { ...prev, ...patch };
        scheduleDebouncedHistory('Tritone', next, null);
        return next;
      });
    },
    [scheduleDebouncedHistory]
  );

  const addSelectivePoint = useCallback(
    (x: number, y: number, mode: 'auto' | 'manual' = 'auto'): string | null => {
      if ((adjustments.selectivePoints?.length ?? 0) >= 8) return null;
      flushPendingHistory();
      hasPendingLocalEditRef.current = true;
      setActivePresetId(null);
      const id = `sel-${crypto.randomUUID()}`;
      const point: SelectivePoint = {
        id,
        x: Math.min(0.98, Math.max(0.02, x)),
        y: Math.min(0.98, Math.max(0.02, y)),
        radius: 32,
        mode,
        brightness: 0,
        contrast: 0,
        saturation: 0,
        warmth: 0,
      };
      setAdjustments((prev) => {
        const next = {
          ...prev,
          selectivePoints: [...(prev.selectivePoints ?? []), point],
        };
        commitHistoryImmediate(`Selective: Add Point`, next, null);
        return next;
      });
      return id;
    },
    [adjustments.selectivePoints, commitHistoryImmediate, flushPendingHistory]
  );

  const updateSelectivePoint = useCallback(
    (id: string, patch: Partial<SelectivePoint>, historyLabel?: string) => {
      hasPendingLocalEditRef.current = true;
      setActivePresetId(null);
      setAdjustments((prev) => {
        const next = {
          ...prev,
          selectivePoints: (prev.selectivePoints ?? []).map((pt) =>
            pt.id === id ? { ...pt, ...patch } : pt
          ),
        };
        if (historyLabel) {
          scheduleDebouncedHistory(historyLabel, next, null);
        }
        return next;
      });
    },
    [scheduleDebouncedHistory]
  );

  const removeSelectivePoint = useCallback(
    (id: string) => {
      flushPendingHistory();
      hasPendingLocalEditRef.current = true;
      setActivePresetId(null);
      setAdjustments((prev) => {
        const next = {
          ...prev,
          selectivePoints: (prev.selectivePoints ?? []).filter((pt) => pt.id !== id),
        };
        commitHistoryImmediate('Selective: Remove Point', next, null);
        return next;
      });
    },
    [commitHistoryImmediate, flushPendingHistory]
  );

  const applyPreset = useCallback(
    (preset: Preset) => {
      flushPendingHistory();
      hasPendingLocalEditRef.current = true;
      const next = cloneAdjustments(preset.adjustments);
      setActivePresetId(preset.id);
      setAdjustments(next);
      commitHistoryImmediate(`Look: ${preset.name}`, next, preset.id);
    },
    [commitHistoryImmediate, flushPendingHistory]
  );

  const resetAll = useCallback(() => {
    flushPendingHistory();
    hasPendingLocalEditRef.current = true;
    const next = cloneAdjustments(DEFAULT_ADJUSTMENTS);
    setActivePresetId(null);
    setAdjustments(next);
    commitHistoryImmediate('Reset All', next, null);
  }, [commitHistoryImmediate, flushPendingHistory]);

  const loadPhotoState = useCallback(
    (nextAdj: EditAdjustments, nextPresetId: string | null, label?: string) => {
      flushPendingHistory();
      hasPendingLocalEditRef.current = true;
      const cloned = cloneAdjustments(nextAdj);
      setAdjustments(cloned);
      setActivePresetId(nextPresetId);
      if (label) {
        commitHistoryImmediate(label, cloned, nextPresetId);
      }
    },
    [commitHistoryImmediate, flushPendingHistory]
  );

  const saveCustomPreset = useCallback(
    async (name: string, description = '') => {
      const now = new Date().toISOString();
      const newPreset: Preset = {
        id: `custom-${crypto.randomUUID()}`,
        name: name.trim() || 'Untitled Look',
        description: description.trim() || 'Custom color recipe',
        category: 'custom',
        adjustments: cloneAdjustments(adjustments),
        createdAt: now,
        updatedAt: now,
      };

      setCustomPresets((prev) => [newPreset, ...prev]);
      setActivePresetId(newPreset.id);
      return newPreset;
    },
    [adjustments]
  );

  const deletePreset = useCallback(
    async (presetId: string) => {
      const isBuiltIn = BUILT_IN_PRESETS.some((p) => p.id === presetId);
      if (isBuiltIn) {
        setHiddenBuiltInIds((prev) => (prev.includes(presetId) ? prev : [...prev, presetId]));
        if (activePresetId === presetId) setActivePresetId(null);
        return;
      }

      setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
      if (activePresetId === presetId) setActivePresetId(null);
    },
    [activePresetId]
  );

  const restoreBuiltInPresets = useCallback(() => {
    setHiddenBuiltInIds([]);
  }, []);

  const duplicatePreset = useCallback(async (source: Preset) => {
    const now = new Date().toISOString();
    const copy: Preset = {
      id: `custom-${crypto.randomUUID()}`,
      name: `${source.name} Copy`,
      description: source.description,
      category: 'custom',
      adjustments: cloneAdjustments(source.adjustments),
      createdAt: now,
      updatedAt: now,
    };
    setCustomPresets((prev) => [copy, ...prev]);
    hasPendingLocalEditRef.current = true;
    setActivePresetId(copy.id);
    setAdjustments(cloneAdjustments(copy.adjustments));
    return copy;
  }, []);

  const updateCustomPreset = useCallback(
    async (
      presetId: string,
      updates: { name: string; description: string; overwriteAdjustments?: boolean }
    ) => {
      const now = new Date().toISOString();
      setCustomPresets((prev) =>
        prev.map((p) => {
          if (p.id !== presetId) return p;
          return {
            ...p,
            name: updates.name.trim() || p.name,
            description: updates.description.trim(),
            adjustments: updates.overwriteAdjustments
              ? cloneAdjustments(adjustments)
              : p.adjustments,
            updatedAt: now,
          };
        })
      );
    },
    [adjustments]
  );

  const resetPresetToDefault = useCallback((preset: Preset) => {
    hasPendingLocalEditRef.current = true;
    setActivePresetId(preset.id);
    setAdjustments(cloneAdjustments(preset.adjustments));
  }, []);

  const exportPresetsJson = useCallback(() => {
    const bundle = createExportBundle(customPresets, {
      activePresetId,
      adjustments,
      updatedAt: new Date().toISOString(),
    });
    return JSON.stringify(bundle, null, 2);
  }, [customPresets, activePresetId, adjustments]);

  const importPresetsJson = useCallback(
    async (rawJson: string) => {
      const { presets, session } = parseImportBundle(rawJson);
      setCustomPresets((prev) => mergePresetLists(prev, presets));
      if (session) {
        hasPendingLocalEditRef.current = true;
        setAdjustments(session.adjustments);
        setActivePresetId(session.activePresetId);
        commitHistoryImmediate('Loaded Sync / JSON State', session.adjustments, session.activePresetId);
      } else if (presets.length === 1) {
        hasPendingLocalEditRef.current = true;
        setAdjustments(presets[0].adjustments);
        setActivePresetId(presets[0].id);
        commitHistoryImmediate(`Imported: ${presets[0].name}`, presets[0].adjustments, presets[0].id);
      }
      return presets.length;
    },
    [commitHistoryImmediate]
  );

  const createHandoff = useCallback(
    async (options: {
      items: BatchPhotoItem[];
      activePhotoId: string | null;
      includePhotos: boolean;
    }) => {
      setSyncStatus('syncing');
      try {
        const bundle = createExportBundle(customPresets, {
          activePresetId,
          adjustments,
          updatedAt: new Date().toISOString(),
        });
        const result = await createCloudHandoff(bundle, options);
        setSyncStatus('synced');
        return result;
      } catch (err) {
        setSyncStatus('error');
        throw err;
      }
    },
    [customPresets, activePresetId, adjustments]
  );

  const loadHandoff = useCallback(
    async (
      codeOrToken: string
    ): Promise<{ presetCount: number; photos: HandoffPhotoRecord[] }> => {
      setSyncStatus('syncing');
      try {
        const { bundleJson, photos } = await fetchCloudHandoff(codeOrToken);
        const presetCount = await importPresetsJson(bundleJson);
        setSyncStatus('synced');
        return { presetCount, photos };
      } catch (err) {
        setSyncStatus('error');
        throw err;
      }
    },
    [importPresetsJson]
  );

  return {
    adjustments,
    activePresetId,
    allPresets,
    customPresets,
    hiddenBuiltInCount: hiddenBuiltInIds.length,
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
  };
}
