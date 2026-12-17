import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CloudUser, Preset, SavedSessionState } from '../types/editor';
import { normalizeAdjustments } from './localStorageSync';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

let cachedClient: SupabaseClient | null = null;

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

  if (error || !data) return null;
  return {
    activePresetId: (data.active_preset_id as string | null) ?? null,
    adjustments: normalizeAdjustments(data.adjustments),
    updatedAt: data.updated_at as string,
  };
}
