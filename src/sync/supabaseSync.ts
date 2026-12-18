import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CloudUser, Preset, SavedSessionState } from '../types/editor';
import { normalizeAdjustments, PresetBundle } from './localStorageSync';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

let cachedClient: SupabaseClient | null = null;

export function extractErrorMessage(err: unknown, fallback = 'Cloud sync failed'): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

export function isCloudSyncConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return cachedClient;
}

export async function getCurrentCloudUser(): Promise<CloudUser | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getUser();
  if (!data.user || !data.user.email) return null;
  return { id: data.user.id, email: data.user.email };
}

export async function sendMagicLinkSignIn(email: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase environment variables are not configured.');
  const { error } = await client.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) throw error;
}

export async function signInWithPasswordCloud(email: string, password: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase environment variables are not configured.');
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUpWithPasswordCloud(email: string, password: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase environment variables are not configured.');
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) throw error;
  return Boolean(data.session);
}

export async function signOutCloud(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function fetchCloudPresets(userId: string): Promise<Preset[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from('user_presets')
    .select('id, name, description, adjustments, created_at, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    description: (row.description as string) || '',
    category: 'custom',
    adjustments: normalizeAdjustments(row.adjustments),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }));
}

export async function upsertCloudPreset(userId: string, preset: Preset): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client.from('user_presets').upsert({
    id: preset.id,
    user_id: userId,
    name: preset.name,
    description: preset.description,
    adjustments: preset.adjustments,
    created_at: preset.createdAt,
    updated_at: preset.updatedAt,
  });
  if (error) throw error;
}

export async function deleteCloudPreset(userId: string, presetId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('user_presets')
    .delete()
    .eq('user_id', userId)
    .eq('id', presetId);
  if (error) throw error;
}

export async function upsertCloudSession(userId: string, session: SavedSessionState): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client.from('user_editor_state').upsert({
    user_id: userId,
    active_preset_id: session.activePresetId,
    adjustments: session.adjustments,
    updated_at: session.updatedAt,
  });
  if (error) throw error;
}

export async function fetchCloudSession(userId: string): Promise<SavedSessionState | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('user_editor_state')
    .select('active_preset_id, adjustments, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return {
    activePresetId: (data.active_preset_id as string | null) ?? null,
    adjustments: normalizeAdjustments(data.adjustments),
    updatedAt: data.updated_at as string,
  };
}

function generateShortSyncCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = () => chars[Math.floor(Math.random() * chars.length)];
  return `MD-${pick()}${pick()}${pick()}${pick()}-${pick()}${pick()}`;
}

export function encodePortableSyncToken(bundle: PresetBundle): string {
  const json = JSON.stringify(bundle);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `MD1:${b64}`;
}

export function decodePortableSyncToken(token: string): string {
  const raw = token.trim().slice(4);
  const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Publishes current presets & edit state to Supabase `sync_snapshots` under a short code,
 * falling back to a self-contained `MD1:...` portable token if the table isn't created yet.
 */
export async function createCloudSyncCode(
  bundle: PresetBundle
): Promise<{ code: string; mode: 'cloud' | 'portable' }> {
  const client = getSupabaseClient();
  if (client) {
    const code = generateShortSyncCode();
    const { error } = await client.from('sync_snapshots').insert({
      code,
      payload: bundle,
    });
    if (!error) {
      return { code, mode: 'cloud' };
    }
  }
  return {
    code: encodePortableSyncToken(bundle),
    mode: 'portable',
  };
}

export async function fetchCloudSyncSnapshot(codeOrToken: string): Promise<string> {
  const trimmed = codeOrToken.trim();
  if (trimmed.startsWith('MD1:')) {
    return decodePortableSyncToken(trimmed);
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured. Paste an MD1: portable sync code or JSON instead.');
  }

  const normalized = trimmed.toUpperCase();
  const { data, error } = await client
    .from('sync_snapshots')
    .select('payload')
    .eq('code', normalized)
    .maybeSingle();

  if (error) throw error;
  if (!data?.payload) {
    throw new Error(`Sync code "${normalized}" was not found.`);
  }
  return JSON.stringify(data.payload);
}
