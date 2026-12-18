import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { areCurvesDefault, isColorGradeDefault } from '../engine/curveLut';
import {
  ADJUSTMENT_META,
  BUILT_IN_PRESETS,
  cloneAdjustments,
  DEFAULT_ADJUSTMENTS,
  OpticsEraPreset,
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
  createCloudSyncCode,
  deleteCloudPreset,
  extractErrorMessage,
  fetchCloudPresets,
  fetchCloudSession,
  fetchCloudSyncSnapshot,
  getCurrentCloudUser,
  getSupabaseClient,
  isCloudSyncConfigured,
  sendMagicLinkSignIn,
  signInWithPasswordCloud,
  signOutCloud,
  signUpWithPasswordCloud,
  upsertCloudPreset,
  upsertCloudSession,
} from '../sync/supabaseSync';
import {
  CloudUser,
  ColorGrading3Way,
  CurvePoint,
  EditAdjustments,
  GradeWheel,
  HistoryEntry,
  Preset,
  SavedSessionState,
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

  // Undo / Redo / History state
  const [history, setHistory] = useState<HistoryEntry[]>(() => [
    {
      id: `hist-init`,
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

  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const cloudAvailable = isCloudSyncConfigured();
  const sessionSyncTimerRef = useRef<number | null>(null);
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
      !isColorGradeDefault(adjustments.colorGrade)
    );
  }, [adjustments]);

  // Persist local session & debounce optional cloud state sync ONLY after real user edits
  useEffect(() => {
    if (!hasPendingLocalEditRef.current) return;

    const session: SavedSessionState = {
      activePresetId,
      adjustments,
      updatedAt: new Date().toISOString(),
    };
    saveLocalSession(session);

    if (cloudUser) {
      if (sessionSyncTimerRef.current) {
        window.clearTimeout(sessionSyncTimerRef.current);
      }
      sessionSyncTimerRef.current = window.setTimeout(async () => {
        try {
          setSyncStatus('syncing');
          await upsertCloudSession(cloudUser.id, session);
          hasPendingLocalEditRef.current = false;
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        }
      }, 650);
    } else {
      hasPendingLocalEditRef.current = false;
    }

    return () => {
      if (sessionSyncTimerRef.current) {
        window.clearTimeout(sessionSyncTimerRef.current);
      }
    };
  }, [adjustments, activePresetId, cloudUser]);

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
        const trimmed = combined.length > MAX_HISTORY ? combined.slice(combined.length - MAX_HISTORY) : combined;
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

  // Hydrate Supabase session & sync presets/state when configured
  const syncFromCloud = useCallback(async (user: CloudUser) => {
    setSyncStatus('syncing');
    try {
      const [remotePresets, remoteSession] = await Promise.all([
        fetchCloudPresets(user.id),
        fetchCloudSession(user.id),
      ]);

      setCustomPresets((prevLocal) => {
        const merged = mergePresetLists(prevLocal, remotePresets);
        // Push any local-only presets up to cloud
        const remoteIds = new Set(remotePresets.map((p) => p.id));
        for (const localPreset of prevLocal) {
          if (!remoteIds.has(localPreset.id)) {
            void upsertCloudPreset(user.id, localPreset);
          }
        }
        return merged;
      });

      if (remoteSession) {
        const localSession = loadLocalSession();
        const remoteTime = new Date(remoteSession.updatedAt).getTime();
        const localTime = localSession ? new Date(localSession.updatedAt).getTime() : 0;
        if (!localSession || remoteTime > localTime) {
          hasPendingLocalEditRef.current = false;
          setAdjustments(remoteSession.adjustments);
          setActivePresetId(remoteSession.activePresetId);
          saveLocalSession(remoteSession);
        }
      }

      setSyncStatus('synced');
      setSyncMessage(`Synced as ${user.email}`);
    } catch (err) {
      setSyncStatus('error');
      setSyncMessage(extractErrorMessage(err, 'Cloud sync failed'));
    }
  }, []);

  useEffect(() => {
    if (!cloudAvailable) return;
    const client = getSupabaseClient();
    if (!client) return;

    void getCurrentCloudUser().then((user) => {
      if (user) {
        setCloudUser(user);
        void syncFromCloud(user);
      }
    });

    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      if (session?.user && session.user.email) {
        const user = { id: session.user.id, email: session.user.email };
        setCloudUser(user);
        void syncFromCloud(user);
      } else {
        setCloudUser(null);
        setSyncStatus('local');
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [cloudAvailable, syncFromCloud]);

  // Re-sync when switching back to this tab on mobile or desktop
  useEffect(() => {
    if (!cloudUser) return;
    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncFromCloud(cloudUser);
      }
    };
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    return () => {
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [cloudUser, syncFromCloud]);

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

  const applyOpticsPreset = useCallback(
    (optics: OpticsEraPreset) => {
      flushPendingHistory();
      hasPendingLocalEditRef.current = true;
      setActivePresetId(null);
      setAdjustments((prev) => {
        const next = { ...prev, ...optics.values };
        commitHistoryImmediate(`Optics: ${optics.label}`, next, null);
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

      if (cloudUser) {
        try {
          setSyncStatus('syncing');
          await upsertCloudPreset(cloudUser.id, newPreset);
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        }
      }
      return newPreset;
    },
    [adjustments, cloudUser]
  );

  const deletePreset = useCallback(
    async (presetId: string) => {
      const isBuiltIn = BUILT_IN_PRESETS.some((p) => p.id === presetId);
      if (isBuiltIn) {
        setHiddenBuiltInIds((prev) => (prev.includes(presetId) ? prev : [...prev, presetId]));
        if (activePresetId === presetId) {
          setActivePresetId(null);
        }
        return;
      }

      setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
      if (activePresetId === presetId) {
        setActivePresetId(null);
      }
      if (cloudUser) {
        try {
          setSyncStatus('syncing');
          await deleteCloudPreset(cloudUser.id, presetId);
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        }
      }
    },
    [activePresetId, cloudUser]
  );

  const restoreBuiltInPresets = useCallback(() => {
    setHiddenBuiltInIds([]);
  }, []);

  const duplicatePreset = useCallback(
    async (source: Preset) => {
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

      if (cloudUser) {
        try {
          setSyncStatus('syncing');
          await upsertCloudPreset(cloudUser.id, copy);
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        }
      }
      return copy;
    },
    [cloudUser]
  );

  const updateCustomPreset = useCallback(
    async (
      presetId: string,
      updates: { name: string; description: string; overwriteAdjustments?: boolean }
    ) => {
      const now = new Date().toISOString();
      let updatedItem: Preset | null = null;

      setCustomPresets((prev) =>
        prev.map((p) => {
          if (p.id !== presetId) return p;
          updatedItem = {
            ...p,
            name: updates.name.trim() || p.name,
            description: updates.description.trim(),
            adjustments: updates.overwriteAdjustments
              ? cloneAdjustments(adjustments)
              : p.adjustments,
            updatedAt: now,
          };
          return updatedItem;
        })
      );

      if (updatedItem && cloudUser) {
        try {
          setSyncStatus('syncing');
          await upsertCloudPreset(cloudUser.id, updatedItem);
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        }
      }
    },
    [adjustments, cloudUser]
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
      } else if (presets.length === 1) {
        hasPendingLocalEditRef.current = true;
        setAdjustments(presets[0].adjustments);
        setActivePresetId(presets[0].id);
      }

      if (cloudUser) {
        try {
          setSyncStatus('syncing');
          await Promise.all(presets.map((p) => upsertCloudPreset(cloudUser.id, p)));
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        }
      }
      return presets.length;
    },
    [cloudUser]
  );

  const requestCloudSignIn = useCallback(async (email: string) => {
    await sendMagicLinkSignIn(email);
    setSyncMessage(`Magic sign-in link sent to ${email}`);
  }, []);

  const requestPasswordSignIn = useCallback(async (email: string, password: string) => {
    await signInWithPasswordCloud(email, password);
  }, []);

  const requestPasswordSignUp = useCallback(async (email: string, password: string) => {
    const immediateSession = await signUpWithPasswordCloud(email, password);
    if (!immediateSession) {
      setSyncMessage(`Account created — confirm via the email sent to ${email}.`);
    }
    return immediateSession;
  }, []);

  const generateSyncCode = useCallback(async () => {
    const bundle = createExportBundle(customPresets, {
      activePresetId,
      adjustments,
      updatedAt: new Date().toISOString(),
    });
    return await createCloudSyncCode(bundle);
  }, [customPresets, activePresetId, adjustments]);

  const applySyncCode = useCallback(
    async (codeOrToken: string) => {
      const rawJson = await fetchCloudSyncSnapshot(codeOrToken);
      const count = await importPresetsJson(rawJson);
      setSyncMessage(`Loaded sync state (${count} custom preset(s))`);
      return count;
    },
    [importPresetsJson]
  );

  // Auto-load ?sync=CODE when opened via a cross-device handoff link (or PWA launch)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const syncParam = params.get('sync');
    if (!syncParam) return;

    void applySyncCode(syncParam)
      .then(() => {
        const cleanUrl = `${window.location.origin}${window.location.pathname}`;
        window.history.replaceState({}, '', cleanUrl);
      })
      .catch((err) => {
        setSyncMessage(extractErrorMessage(err, 'Could not load sync link'));
      });
  }, [applySyncCode]);

  const logoutCloud = useCallback(async () => {
    await signOutCloud();
    setCloudUser(null);
    setSyncStatus('local');
    setSyncMessage(null);
  }, []);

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
    cloudAvailable,
    cloudUser,
    syncStatus,
    syncMessage,
    updateAdjustment,
    updateCurveChannel,
    updateColorGradeWheel,
    applyOpticsPreset,
    applyPreset,
    resetAll,
    saveCustomPreset,
    deletePreset,
    restoreBuiltInPresets,
    duplicatePreset,
    updateCustomPreset,
    resetPresetToDefault,
    exportPresetsJson,
    importPresetsJson,
    requestCloudSignIn,
    requestPasswordSignIn,
    requestPasswordSignUp,
    generateSyncCode,
    applySyncCode,
    logoutCloud,
    syncFromCloud,
  };
}
