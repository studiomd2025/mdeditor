import { createDefaultColorGrade, createDefaultCurves } from '../engine/curveLut';
import { DEFAULT_ADJUSTMENTS } from '../presets/builtInPresets';
import { EditAdjustments, Preset, SavedSessionState } from '../types/editor';

const PRESETS_KEY = 'mdeditor.customPresets.v1';
const LEGACY_PRESETS_KEY = 'chroma90.customPresets.v1';
const HIDDEN_BUILTIN_KEY = 'mdeditor.hiddenBuiltInPresets.v1';
const SESSION_KEY = 'mdeditor.sessionState.v1';
const LEGACY_SESSION_KEY = 'chroma90.sessionState.v1';

export interface PresetBundle {
  app: 'md-editor' | 'chroma90';
  version: 1;
  exportedAt: string;
  session?: SavedSessionState;
  presets: Preset[];
}

export function normalizeAdjustments(partial?: Partial<EditAdjustments> | null): EditAdjustments {
  const defCurves = createDefaultCurves();
  const defGrade = createDefaultColorGrade();
  return {
    ...DEFAULT_ADJUSTMENTS,
    ...(partial ?? {}),
    curves: {
      rgb: partial?.curves?.rgb?.length ? partial.curves.rgb.map((p) => ({ ...p })) : defCurves.rgb,
      r: partial?.curves?.r?.length ? partial.curves.r.map((p) => ({ ...p })) : defCurves.r,
      g: partial?.curves?.g?.length ? partial.curves.g.map((p) => ({ ...p })) : defCurves.g,
      b: partial?.curves?.b?.length ? partial.curves.b.map((p) => ({ ...p })) : defCurves.b,
    },
    colorGrade: {
      shadows: { ...defGrade.shadows, ...(partial?.colorGrade?.shadows ?? {}) },
      midtones: { ...defGrade.midtones, ...(partial?.colorGrade?.midtones ?? {}) },
      highlights: { ...defGrade.highlights, ...(partial?.colorGrade?.highlights ?? {}) },
    },
    selectivePoints: Array.isArray(partial?.selectivePoints)
      ? partial.selectivePoints.map((pt) => ({ ...pt }))
      : [],
  };
}

export function loadLocalPresets(): Preset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY) ?? localStorage.getItem(LEGACY_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Preset[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((p) => ({
      ...p,
      category: 'custom',
      adjustments: normalizeAdjustments(p.adjustments),
    }));
  } catch {
    return [];
  }
}

export function saveLocalPresets(presets: Preset[]): void {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore quota errors on restricted private browsing tabs
  }
}

export function loadHiddenBuiltInIds(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_BUILTIN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveHiddenBuiltInIds(ids: string[]): void {
  try {
    localStorage.setItem(HIDDEN_BUILTIN_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage failures
  }
}

export function loadLocalSession(): SavedSessionState | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY) ?? localStorage.getItem(LEGACY_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSessionState;
    return {
      activePresetId: parsed.activePresetId ?? null,
      adjustments: normalizeAdjustments(parsed.adjustments),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveLocalSession(session: SavedSessionState): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage failures
  }
}

export function createExportBundle(presets: Preset[], session: SavedSessionState): PresetBundle {
  return {
    app: 'md-editor',
    version: 1,
    exportedAt: new Date().toISOString(),
    session,
    presets,
  };
}

export function parseImportBundle(rawJson: string): { presets: Preset[]; session?: SavedSessionState } {
  const parsed = JSON.parse(rawJson) as Partial<PresetBundle> & {
    adjustments?: Partial<EditAdjustments>;
    name?: string;
  };

  // Support importing a single preset object or a full bundle
  if (Array.isArray(parsed.presets)) {
    const presets: Preset[] = parsed.presets
      .filter((p) => p && typeof p.name === 'string' && p.adjustments)
      .map((p) => ({
        id: p.id || `custom-${crypto.randomUUID()}`,
        name: p.name.trim() || 'Imported Preset',
        description: p.description || 'Imported recipe',
        category: 'custom',
        adjustments: normalizeAdjustments(p.adjustments),
        createdAt: p.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }));

    return {
      presets,
      session: parsed.session
        ? {
            activePresetId: parsed.session.activePresetId ?? null,
            adjustments: normalizeAdjustments(parsed.session.adjustments),
            updatedAt: parsed.session.updatedAt || new Date().toISOString(),
          }
        : undefined,
    };
  }

  if (parsed.adjustments) {
    return {
      presets: [
        {
          id: `custom-${crypto.randomUUID()}`,
          name: parsed.name || 'Imported Recipe',
          description: 'Imported from JSON recipe',
          category: 'custom',
          adjustments: normalizeAdjustments(parsed.adjustments),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    };
  }

  throw new Error('Invalid MD Editor preset JSON format.');
}

export function mergePresetLists(localList: Preset[], remoteList: Preset[]): Preset[] {
  const byId = new Map<string, Preset>();
  for (const item of localList) {
    byId.set(item.id, item);
  }
  for (const item of remoteList) {
    const existing = byId.get(item.id);
    if (!existing || new Date(item.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}
