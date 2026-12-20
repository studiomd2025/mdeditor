import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { BatchPhotoItem, EditAdjustments } from '../types/editor';
import { PresetBundle } from './localStorageSync';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const SYNC_BUCKET = 'sync-photos';
let cachedClient: SupabaseClient | null = null;

export interface HandoffPhotoRecord {
  id: string;
  name: string;
  width: number;
  height: number;
  source: 'upload' | 'sample';
  selected: boolean;
  isActive: boolean;
  adjustments?: EditAdjustments;
  activePresetId?: string | null;
  storagePath?: string;
}

export interface HandoffPayload extends PresetBundle {
  photos?: HandoffPhotoRecord[];
}

export function extractErrorMessage(err: unknown, fallback = 'Sync failed'): string {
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
    cachedClient = createClient(supabaseUrl, supabaseAnonKey);
  }
  return cachedClient;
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

async function batchItemToBlob(item: BatchPhotoItem): Promise<Blob> {
  if (item.file) return item.file;
  const c = document.createElement('canvas');
  c.width = item.width;
  c.height = item.height;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.drawImage(item.element, 0, 0, item.width, item.height);
  }
  return await new Promise<Blob>((resolve, reject) => {
    c.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(`Failed to encode ${item.name}`))),
      'image/jpeg',
      0.92
    );
  });
}

/**
 * Publishes current recipes, slider progress, AND uploaded photos to Supabase (`sync_snapshots` + `sync-photos`)
 * without requiring any login. Falls back to an offline `MD1:` code (recipes + progress) if Supabase isn't ready.
 */
export async function createCloudHandoff(
  bundle: PresetBundle,
  options: {
    items: BatchPhotoItem[];
    activePhotoId: string | null;
    includePhotos: boolean;
  }
): Promise<{
  code: string;
  mode: 'cloud' | 'portable';
  uploadedPhotos: number;
  photoWarning?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      code: encodePortableSyncToken(bundle),
      mode: 'portable',
      uploadedPhotos: 0,
    };
  }

  const code = generateShortSyncCode();
  const photoRecords: HandoffPhotoRecord[] = [];
  let uploadedPhotos = 0;
  let photoWarning: string | undefined;

  for (let i = 0; i < options.items.length; i++) {
    const item = options.items[i];
    const isActive = item.id === options.activePhotoId;

    if (item.source === 'sample') {
      photoRecords.push({
        id: item.id,
        name: item.name,
        width: item.width,
        height: item.height,
        source: 'sample',
        selected: item.selected,
        isActive,
        adjustments: item.adjustments,
        activePresetId: item.activePresetId,
      });
      continue;
    }

    if (!options.includePhotos) continue;

    try {
      const blob = await batchItemToBlob(item);
      const safeName = item.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storagePath = `${code}/${i}-${safeName}`;
      const { error: uploadErr } = await client.storage
        .from(SYNC_BUCKET)
        .upload(storagePath, blob, {
          contentType: blob.type || 'image/jpeg',
          upsert: true,
        });

      if (uploadErr) {
        photoWarning = uploadErr.message;
      } else {
        uploadedPhotos++;
        photoRecords.push({
          id: item.id,
          name: item.name,
          width: item.width,
          height: item.height,
          source: 'upload',
          selected: item.selected,
          isActive,
          adjustments: item.adjustments,
          activePresetId: item.activePresetId,
          storagePath,
        });
      }
    } catch (err) {
      photoWarning = extractErrorMessage(err, 'Photo upload failed');
    }
  }

  const payload: HandoffPayload = {
    ...bundle,
    photos: photoRecords,
  };

  const { error } = await client.from('sync_snapshots').insert({
    code,
    payload,
  });

  if (error) {
    return {
      code: encodePortableSyncToken(bundle),
      mode: 'portable',
      uploadedPhotos: 0,
      photoWarning: error.message,
    };
  }

  return {
    code,
    mode: 'cloud',
    uploadedPhotos,
    photoWarning,
  };
}

export async function fetchCloudHandoff(codeOrToken: string): Promise<{
  bundleJson: string;
  photos: HandoffPhotoRecord[];
}> {
  const trimmed = codeOrToken.trim();
  if (trimmed.startsWith('MD1:')) {
    return {
      bundleJson: decodePortableSyncToken(trimmed),
      photos: [],
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured. Paste an MD1: portable code or JSON instead.');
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

  const payload = data.payload as HandoffPayload;
  return {
    bundleJson: JSON.stringify(payload),
    photos: Array.isArray(payload.photos) ? payload.photos : [],
  };
}

export function getSyncPhotoPublicUrl(storagePath: string): string | null {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = client.storage.from(SYNC_BUCKET).getPublicUrl(storagePath);
  return data.publicUrl;
}
