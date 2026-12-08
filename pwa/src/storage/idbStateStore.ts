import type { AppPersistedState } from '../services/storageService';

export interface StoredStateEnvelope {
  savedAt: number;
  version: 1;
  state: AppPersistedState;
}

const DB_NAME = 'zheton_durable_v1';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const STATE_KEY = 'app_state';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDurableDb(): Promise<IDBDatabase> | null {
  if (typeof indexedDB === 'undefined') return null;
  if (dbPromise) return dbPromise;

  const attempt = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const reset = () => {
        if (dbPromise === attempt) dbPromise = null;
      };
      db.onclose = reset;
      db.onversionchange = () => {
        db.close();
        reset();
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });

  dbPromise = attempt;
  void attempt.catch(() => {
    if (dbPromise === attempt) dbPromise = null;
  });
  return attempt;
}

export function isValidEnvelope(candidate: unknown): candidate is StoredStateEnvelope {
  if (!candidate || typeof candidate !== 'object') return false;
  const rec = candidate as Record<string, unknown>;
  return (
    rec.version === 1 &&
    typeof rec.savedAt === 'number' &&
    Number.isFinite(rec.savedAt) &&
    rec.savedAt > 0 &&
    rec.state != null &&
    typeof rec.state === 'object'
  );
}

/** Reads the durable state snapshot from IndexedDB; returns null when unavailable. */
export async function readIdbState(): Promise<StoredStateEnvelope | null> {
  try {
    const db = await openDurableDb();
    if (!db) return null;
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return isValidEnvelope(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Persists a timestamped state envelope into IndexedDB. */
export async function writeIdbState(envelope: StoredStateEnvelope): Promise<void> {
  try {
    const db = await openDurableDb();
    if (!db) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(envelope, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota or private-browsing IndexedDB failures
  }
}

/** Clears the durable state snapshot from IndexedDB. */
export async function clearIdbState(): Promise<void> {
  try {
    const db = await openDurableDb();
    if (!db) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}
