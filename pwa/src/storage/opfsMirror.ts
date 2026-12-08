import { isValidEnvelope, type StoredStateEnvelope } from './idbStateStore';

const OPFS_FILE_NAME = 'zheton-durable-state.json';

interface OpfsWritable {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface OpfsFileHandle {
  getFile: () => Promise<File>;
  createWritable?: () => Promise<OpfsWritable>;
}

interface OpfsDirectoryHandle {
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<OpfsFileHandle>;
  removeEntry?: (name: string) => Promise<void>;
}

async function getOpfsRoot(): Promise<OpfsDirectoryHandle | null> {
  try {
    const storage = globalThis.navigator?.storage as
      | (StorageManager & { getDirectory?: () => Promise<OpfsDirectoryHandle> })
      | undefined;
    if (!storage || typeof storage.getDirectory !== 'function') return null;
    return await storage.getDirectory();
  } catch {
    return null;
  }
}

/** Reads the OPFS mirror snapshot if available; returns null otherwise. */
export async function readOpfsState(): Promise<StoredStateEnvelope | null> {
  try {
    const root = await getOpfsRoot();
    if (!root) return null;
    const handle = await root.getFileHandle(OPFS_FILE_NAME, { create: false });
    const file = await handle.getFile();
    const text = await file.text();
    if (!text) return null;
    const parsed: unknown = JSON.parse(text);
    return isValidEnvelope(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Mirrors the state envelope to OPFS when supported and writable. */
export async function writeOpfsState(envelope: StoredStateEnvelope): Promise<void> {
  try {
    const root = await getOpfsRoot();
    if (!root) return;
    const handle = await root.getFileHandle(OPFS_FILE_NAME, { create: true });
    if (typeof handle.createWritable !== 'function') return;
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(envelope));
    await writable.close();
  } catch {
    // OPFS or createWritable may be unavailable in private browsing or older WebKit
  }
}

/** Removes the OPFS mirror snapshot if present. */
export async function clearOpfsState(): Promise<void> {
  try {
    const root = await getOpfsRoot();
    if (!root || typeof root.removeEntry !== 'function') return;
    await root.removeEntry(OPFS_FILE_NAME);
  } catch {
    // Ignore missing entry or unsupported OPFS
  }
}
