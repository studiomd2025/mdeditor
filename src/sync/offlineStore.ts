import { BatchPhotoItem, EditAdjustments } from '../types/editor';

const DB_NAME = 'mdeditor-offline-v1';
const DB_VERSION = 1;
const STORE_PHOTOS = 'batch_photos';
const STORE_META = 'meta';

export interface OfflinePhotoRecord {
  id: string;
  name: string;
  width: number;
  height: number;
  source: 'upload' | 'sample';
  selected: boolean;
  isActive: boolean;
  order: number;
  adjustments?: EditAdjustments;
  activePresetId?: string | null;
  blob?: Blob;
}

export interface QueuedSyncMeta {
  queuedAt: string;
  includePhotos: boolean;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function itemToBlob(item: BatchPhotoItem): Promise<Blob | undefined> {
  if (item.source === 'sample') return undefined;
  if (item.file) return item.file;
  const c = document.createElement('canvas');
  c.width = item.width;
  c.height = item.height;
  const ctx = c.getContext('2d');
  if (ctx) ctx.drawImage(item.element, 0, 0, item.width, item.height);
  return await new Promise<Blob | undefined>((resolve) => {
    c.toBlob((b) => resolve(b ?? undefined), 'image/jpeg', 0.92);
  });
}

export async function saveOfflineWorkspacePhotos(
  items: BatchPhotoItem[],
  activePhotoId: string | null
): Promise<void> {
  try {
    const records: OfflinePhotoRecord[] = await Promise.all(
      items.map(async (item, idx) => ({
        id: item.id,
        name: item.name,
        width: item.width,
        height: item.height,
        source: item.source,
        selected: item.selected,
        isActive: item.id === activePhotoId,
        order: idx,
        adjustments: item.adjustments,
        activePresetId: item.activePresetId,
        blob: await itemToBlob(item),
      }))
    );

    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      const store = tx.objectStore(STORE_PHOTOS);
      store.clear();
      for (const rec of records) {
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage quota or private-mode IndexedDB errors
  }
}

export async function loadOfflineWorkspacePhotos(): Promise<OfflinePhotoRecord[]> {
  try {
    const db = await openDb();
    const rows = await new Promise<OfflinePhotoRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, 'readonly');
      const store = tx.objectStore(STORE_PHOTOS);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as OfflinePhotoRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows.sort((a, b) => a.order - b.order);
  } catch {
    return [];
  }
}

export async function saveQueuedSyncMeta(meta: QueuedSyncMeta | null): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      const store = tx.objectStore(STORE_META);
      if (meta) {
        store.put({ key: 'queued_sync', value: meta });
      } else {
        store.delete('queued_sync');
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors
  }
}

export async function loadQueuedSyncMeta(): Promise<QueuedSyncMeta | null> {
  try {
    const db = await openDb();
    const row = await new Promise<{ key: string; value: QueuedSyncMeta } | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_META, 'readonly');
        const store = tx.objectStore(STORE_META);
        const req = store.get('queued_sync');
        req.onsuccess = () =>
          resolve(req.result as { key: string; value: QueuedSyncMeta } | undefined);
        req.onerror = () => reject(req.error);
      }
    );
    db.close();
    return row?.value ?? null;
  } catch {
    return null;
  }
}
