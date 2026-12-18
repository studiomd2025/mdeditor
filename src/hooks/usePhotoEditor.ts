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
  loadLocalPresets,
  loadLocalSession,
  mergePresetLists,
  parseImportBundle,
  saveLocalPresets,
  saveLocalSession,
} from '../sync/localStorageSync';
import {
  deleteCloudPreset,
  fetchCloudPresets,
  fetchCloudSession,
  getCurrentCloudUser,
  getSupabaseClient,
  isCloudSyncConfigured,
  sendMagicLinkSignIn,
  signOutCloud,
  upsertCloudPreset,
  upsertCloudSession,
} from '../sync/supabaseSync';
import {
  CloudUser,
  ColorGrading3Way,
  CurvePoint,
  EditAdjustments,
  GradeWheel,
  Preset,
  SavedSessionState,
  SyncStatus,
  ToneCurves,
} from '../types/editor';

export function usePhotoEditor() {
  const initialSession = useMemo(() => loadLocalSession(), []);
  const [adjustments, setAdjustments] = useState<EditAdjustments>(
    initialSession?.adjustments ?? DEFAULT_ADJUSTMENTS
  );
  const [activePresetId, setActivePresetId] = useState<string | null>(
    initialSession?.activePresetId ?? null
  );
  const [customPresets, setCustomPresets] = useState<Preset[]>(() => loadLocalPresets());

  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const cloudAvailable = isCloudSyncConfigured();
  const sessionSyncTimerRef = useRef<number | null>(null);
  const hasPendingLocalEditRef = useRef(false);

  const allPresets = useMemo(
    () => [...BUILT_IN_PRESETS, ...customPresets],
    [customPresets]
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

  // Persist local custom presets
  useEffect(() => {
    saveLocalPresets(customPresets);
  }, [customPresets]);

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
      setSyncMessage(err instanceof Error ? err.message : 'Cloud sync failed');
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

  const updateAdjustment = useCallback((key: ScalarAdjustmentKey, value: number) => {
    hasPendingLocalEditRef.current = true;
    setActivePresetId(null);
    setAdjustments((prev) => ({
      ...prev,
      [key]: value,
    }));
  }, []);

  const updateCurveChannel = useCallback((channel: keyof ToneCurves, points: CurvePoint[]) => {
    hasPendingLocalEditRef.current = true;
    setActivePresetId(null);
    setAdjustments((prev) => ({
      ...prev,
      curves: {
        ...prev.curves,
        [channel]: points.map((p) => ({ ...p })),
      },
    }));
  }, []);

  const updateColorGradeWheel = useCallback(
    (band: keyof ColorGrading3Way, wheel: GradeWheel) => {
      hasPendingLocalEditRef.current = true;
      setActivePresetId(null);
      setAdjustments((prev) => ({
        ...prev,
        colorGrade: {
          ...prev.colorGrade,
          [band]: { ...wheel },
        },
      }));
    },
    []
  );

  const applyOpticsPreset = useCallback((optics: OpticsEraPreset) => {
    hasPendingLocalEditRef.current = true;
    setActivePresetId(null);
    setAdjustments((prev) => ({
      ...prev,
      ...optics.values,
    }));
  }, []);

  const applyPreset = useCallback((preset: Preset) => {
    hasPendingLocalEditRef.current = true;
    setActivePresetId(preset.id);
    setAdjustments(cloneAdjustments(preset.adjustments));
  }, []);

  const resetAll = useCallback(() => {
    hasPendingLocalEditRef.current = true;
    setActivePresetId(null);
    setAdjustments(cloneAdjustments(DEFAULT_ADJUSTMENTS));
  }, []);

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

  const deleteCustomPreset = useCallback(
    async (presetId: string) => {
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
    isDirty,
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
    deleteCustomPreset,
    duplicatePreset,
    updateCustomPreset,
    resetPresetToDefault,
    exportPresetsJson,
    importPresetsJson,
    requestCloudSignIn,
    logoutCloud,
    syncFromCloud,
  };
}
