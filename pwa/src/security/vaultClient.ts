import {
  ANDROID_BACKUP_MAGIC,
  exportEncryptedBackup,
  importEncryptedBackup,
} from '../services/backupService';
import { AppPersistedState } from '../services/storageService';

export const VAULT_WORD_COUNT = 12;
export const VAULT_WORDS_LIST_SIZE = 256;
export const VAULT_ENTROPY_BYTES = 11;
export const MAX_VAULT_BYTES = 24 * 1024 * 1024;
export const VAULT_PATH = '/v1/vault';

const KEY_DOMAIN = 'muchtoman-vault-key-v1';
const ID_DOMAIN = 'muchtoman-vault-id-v1';
const VAULT_ID_RE = /^[a-f0-9]{64}$/;

/**
 * Fixed 256-word dictionary identical to Android `VaultRecoveryCode.WORDS`
 * so 12-word recovery codes generated on Android or PWA resolve to the exact same Vault ID.
 */
export const VAULT_WORDS: readonly string[] = [
  'acorn', 'actor', 'adapt', 'adult', 'agent', 'almond', 'amber', 'anchor', 'animal', 'ankle',
  'answer', 'apple', 'apron', 'arch', 'arctic', 'arrow', 'artist', 'aspen', 'atlas', 'attic',
  'autumn', 'awake', 'axis', 'azure', 'badge', 'bagel', 'baker', 'bamboo', 'banjo', 'barley',
  'basket', 'beach', 'beam', 'bean', 'beard', 'beaver', 'bell', 'belt', 'bench', 'berry',
  'bike', 'birch', 'bird', 'biscuit', 'blade', 'blanket', 'blaze', 'blend', 'bloom', 'board',
  'boat', 'bolt', 'bone', 'bonus', 'book', 'boots', 'border', 'bottle', 'boulder', 'branch',
  'brass', 'bread', 'breeze', 'brick', 'bridge', 'bright', 'bronze', 'brook', 'brush', 'bubble',
  'bucket', 'buffalo', 'bugle', 'bunny', 'butter', 'button', 'cabin', 'cable', 'cactus', 'camel',
  'camera', 'canal', 'candle', 'candy', 'canoe', 'canvas', 'canyon', 'carbon', 'carpet', 'carrot',
  'castle', 'cedar', 'cello', 'chalk', 'charm', 'cherry', 'chess', 'chief', 'child', 'chime',
  'chimney', 'chip', 'cider', 'cinema', 'circle', 'circus', 'clay', 'cliff', 'cloak', 'clock',
  'cloud', 'clover', 'coast', 'cocoa', 'coffee', 'coin', 'comet', 'compass', 'copper', 'coral',
  'corn', 'cotton', 'couch', 'country', 'court', 'cove', 'crab', 'crane', 'crate', 'crayon',
  'creek', 'crest', 'cricket', 'crown', 'crystal', 'cube', 'daisy', 'dance', 'dawn', 'deer',
  'denim', 'desert', 'desk', 'diamond', 'diary', 'dime', 'dinner', 'dish', 'dock', 'dolphin',
  'dome', 'donkey', 'door', 'dove', 'dragon', 'dream', 'dress', 'drift', 'drum', 'duck',
  'dune', 'dusk', 'eagle', 'earth', 'easel', 'east', 'echo', 'edge', 'elder', 'elf',
  'elk', 'elm', 'ember', 'emerald', 'engine', 'entry', 'envelope', 'equal', 'eraser', 'essay',
  'estate', 'evening', 'exit', 'fable', 'fabric', 'falcon', 'farm', 'feather', 'fence', 'fern',
  'ferry', 'fiddle', 'field', 'fig', 'filter', 'finch', 'fire', 'fish', 'flag', 'flame',
  'flute', 'foam', 'fog', 'forest', 'fork', 'fossil', 'fountain', 'fox', 'frame', 'frog',
  'frost', 'fruit', 'garden', 'garlic', 'gate', 'gecko', 'gem', 'gift', 'ginger', 'giraffe',
  'glass', 'globe', 'glove', 'goat', 'gold', 'goose', 'gourd', 'grain', 'grape', 'grass',
  'gravel', 'green', 'guitar', 'gull', 'hammer', 'harbor', 'harp', 'hat', 'hawk', 'hay',
  'hazel', 'heart', 'hedge', 'herb', 'hero', 'hill', 'hive', 'honey', 'horse', 'hotel',
  'house', 'igloo', 'ink', 'iron', 'island', 'ivory',
];

const WORD_INDEX = new Map<string, number>(VAULT_WORDS.map((word, idx) => [word, idx]));

export interface VaultKey {
  key: Uint8Array<ArrayBuffer>;
  id: string;
  shortId: string;
}

function getCrypto(): Crypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error('مرورگر فعلی از WebCrypto پشتیبانی نمی‌کند.');
  }
  return globalThis.crypto;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) {
    out += b.toString(16).padStart(2, '0');
  }
  return out;
}

async function sha256(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const digest = await getCrypto().subtle.digest('SHA-256', toArrayBuffer(bytes));
  return new Uint8Array(digest);
}

function concatUtf8AndBytes(prefix: string, payload: Uint8Array): Uint8Array<ArrayBuffer> {
  const prefixBytes = new TextEncoder().encode(prefix);
  const combined = new Uint8Array(prefixBytes.byteLength + payload.byteLength);
  combined.set(prefixBytes, 0);
  combined.set(payload, prefixBytes.byteLength);
  return combined;
}

function hasMtbkEnvelopeMagic(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 5) return false;
  for (let i = 0; i < ANDROID_BACKUP_MAGIC.length; i += 1) {
    if (bytes[i] !== ANDROID_BACKUP_MAGIC[i]) return false;
  }
  return true;
}

/**
 * Normalizes whitespace, ZWNJ, NBSP, and casing matching Android's `VaultRecoveryCode.normalize`.
 */
export function normalizeRecoveryCode(raw: string): string {
  return raw
    .replace(/[\u200c\u00a0\s]+/g, ' ')
    .trim()
    .toLowerCase();
}

export async function encodeVaultEntropy(entropy: Uint8Array): Promise<string> {
  if (entropy.byteLength !== VAULT_ENTROPY_BYTES) {
    throw new Error(`طول آنتروپی کد بازیابی باید ${VAULT_ENTROPY_BYTES} بایت باشد.`);
  }
  const checksum = (await sha256(entropy))[0] & 0xff;
  const words: string[] = [];
  for (let i = 0; i < entropy.byteLength; i += 1) {
    words.push(VAULT_WORDS[entropy[i] & 0xff]);
  }
  words.push(VAULT_WORDS[checksum]);
  return words.join(' ');
}

export async function generateRecoveryCode(): Promise<string> {
  const entropy = getCrypto().getRandomValues(new Uint8Array(VAULT_ENTROPY_BYTES));
  return encodeVaultEntropy(entropy);
}

export async function deriveVaultKeyFromEntropy(entropy: Uint8Array): Promise<VaultKey> {
  if (entropy.byteLength !== VAULT_ENTROPY_BYTES) {
    throw new Error(`طول آنتروپی باید ${VAULT_ENTROPY_BYTES} بایت باشد.`);
  }
  const key = await sha256(concatUtf8AndBytes(KEY_DOMAIN, entropy));
  const idBytes = await sha256(concatUtf8AndBytes(ID_DOMAIN, key));
  const id = bytesToHex(idBytes);
  return { key, id, shortId: id.slice(0, 8) };
}

export async function parseRecoveryCode(raw: string): Promise<VaultKey | null> {
  const normalized = normalizeRecoveryCode(raw);
  if (!normalized) return null;
  const words = normalized.split(' ').filter(Boolean);
  if (words.length !== VAULT_WORD_COUNT) return null;

  const indices = new Uint8Array(VAULT_WORD_COUNT);
  for (let i = 0; i < words.length; i += 1) {
    const idx = WORD_INDEX.get(words[i]);
    if (idx === undefined) return null;
    indices[i] = idx;
  }

  const entropy = indices.slice(0, VAULT_ENTROPY_BYTES);
  const checksum = indices[VAULT_ENTROPY_BYTES];
  const expectedChecksum = (await sha256(entropy))[0] & 0xff;
  if (expectedChecksum !== checksum) return null;

  return deriveVaultKeyFromEntropy(entropy);
}

/**
 * Validates and normalizes an endpoint URL: HTTPS anywhere, or HTTP strictly on loopback.
 */
export function normalizeHttpsBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) {
      return null;
    }
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

function buildVaultSlotUrl(baseUrl: string, vaultKey: VaultKey): string {
  const base = normalizeHttpsBaseUrl(baseUrl);
  if (!base) {
    throw new Error('نشانی سرور Vault باید با HTTPS آغاز شود.');
  }
  if (!VAULT_ID_RE.test(vaultKey.id)) {
    throw new Error('شناسهٔ Vault نامعتبر است.');
  }
  return `${base}${VAULT_PATH}/${vaultKey.id}`;
}

export async function uploadVaultBackup(
  baseUrl: string,
  vaultKey: VaultKey,
  state: AppPersistedState,
  passphrase: string,
  options?: { iterations?: number; nowMs?: number; fetchImpl?: typeof fetch },
): Promise<{ bytesUploaded: number }> {
  const url = buildVaultSlotUrl(baseUrl, vaultKey);
  const envelope = await exportEncryptedBackup(state, passphrase, {
    format: 'mtbackup',
    iterations: options?.iterations,
    nowMs: options?.nowMs,
  });

  if (!hasMtbkEnvelopeMagic(envelope)) {
    throw new Error('خروجی رمزنگاری‌شدهٔ MTBK نامعتبر است.');
  }
  if (envelope.byteLength > MAX_VAULT_BYTES) {
    throw new Error('حجم فایل پشتیبان از سقف ۲۴ مگابایت بیشتر است.');
  }

  const fetchFn = options?.fetchImpl ?? fetch;
  const response = await fetchFn(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/octet-stream',
      Accept: 'application/octet-stream',
      'Cache-Control': 'no-store',
    },
    body: toArrayBuffer(envelope),
  });

  if (!response.ok) {
    throw new Error(`بارگذاری روی سرور Vault ناموفق بود (${response.status}).`);
  }
  return { bytesUploaded: envelope.byteLength };
}

export async function downloadVaultBackup(
  baseUrl: string,
  vaultKey: VaultKey,
  passphrase: string,
  fetchImpl: typeof fetch = fetch,
): Promise<AppPersistedState> {
  const url = buildVaultSlotUrl(baseUrl, vaultKey);
  const response = await fetchImpl(url, {
    method: 'GET',
    headers: {
      Accept: 'application/octet-stream',
      'Cache-Control': 'no-store',
    },
  });

  if (response.status === 404) {
    throw new Error('نسخهٔ پشتیبانی با این کد بازیابی در Vault یافت نشد.');
  }
  if (!response.ok) {
    throw new Error(`دریافت از سرور Vault ناموفق بود (${response.status}).`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_VAULT_BYTES) {
    throw new Error('حجم بستهٔ دریافتی از Vault نامعتبر است.');
  }
  if (!hasMtbkEnvelopeMagic(bytes)) {
    throw new Error('ساختار بستهٔ دریافتی با قالب MTBK مطابقت ندارد.');
  }
  return importEncryptedBackup(bytes, passphrase);
}

export async function deleteVaultBackup(
  baseUrl: string,
  vaultKey: VaultKey,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const url = buildVaultSlotUrl(baseUrl, vaultKey);
  const response = await fetchImpl(url, {
    method: 'DELETE',
    headers: {
      'Cache-Control': 'no-store',
    },
  });
  return response.ok || response.status === 404;
}
