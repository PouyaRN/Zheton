import { toAsciiDigits } from '../utils/format';

export type LockStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface AppLockConfig {
  version: 1;
  enabled: boolean;
  pinSalt: string;
  pinHash: string;
  pinIterations: number;
  credentialId: string | null;
  relockAfterMs: number;
  curtainEnabled: boolean;
  failedAttempts: number;
  lockedUntil: number;
}

export const LOCK_STORAGE_KEY = 'zheton_lock_v1';
export const LOCK_NOW_EVENT = 'zheton:lock-now';
export const DEFAULT_PIN_ITERATIONS = 210_000;
export const MIN_PIN_LENGTH = 4;
export const MAX_PIN_LENGTH = 8;
export const MAX_FAILED_BEFORE_LOCKOUT = 5;
export const LOCKOUT_BASE_MS = 30_000;
export const LOCKOUT_MAX_MS = 15 * 60_000;
export const RELOCK_OPTIONS_MS = [0, 60_000, 300_000] as const;

export const DEFAULT_LOCK_CONFIG: AppLockConfig = {
  version: 1,
  enabled: false,
  pinSalt: '',
  pinHash: '',
  pinIterations: DEFAULT_PIN_ITERATIONS,
  credentialId: null,
  relockAfterMs: 60_000,
  curtainEnabled: true,
  failedAttempts: 0,
  lockedUntil: 0,
};

function resolveStorage(custom?: LockStorage): LockStorage | null {
  if (custom) return custom;
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

function getCrypto(): Crypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error('مرورگر فعلی از رمزنگاری WebCrypto پشتیبانی نمی‌کند.');
  }
  return globalThis.crypto;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u: string): Uint8Array<ArrayBuffer> {
  const std = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const padded = std + '='.repeat((4 - (std.length % 4)) % 4);
  return fromBase64(padded);
}

function constantTimeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function readLockConfig(storage?: LockStorage): AppLockConfig {
  const store = resolveStorage(storage);
  if (!store) return { ...DEFAULT_LOCK_CONFIG };
  try {
    const raw = store.getItem(LOCK_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      typeof parsed.enabled !== 'boolean' ||
      typeof parsed.pinSalt !== 'string' ||
      typeof parsed.pinHash !== 'string' ||
      typeof parsed.pinIterations !== 'number' ||
      !Number.isFinite(parsed.pinIterations) ||
      (parsed.credentialId !== null && typeof parsed.credentialId !== 'string') ||
      typeof parsed.relockAfterMs !== 'number' ||
      !Number.isFinite(parsed.relockAfterMs) ||
      typeof parsed.curtainEnabled !== 'boolean' ||
      typeof parsed.failedAttempts !== 'number' ||
      !Number.isFinite(parsed.failedAttempts) ||
      typeof parsed.lockedUntil !== 'number' ||
      !Number.isFinite(parsed.lockedUntil)
    ) {
      return { ...DEFAULT_LOCK_CONFIG };
    }
    return {
      version: 1,
      enabled: parsed.enabled,
      pinSalt: parsed.pinSalt,
      pinHash: parsed.pinHash,
      pinIterations: Math.max(1, Math.trunc(parsed.pinIterations)),
      credentialId: parsed.credentialId,
      relockAfterMs: Math.max(0, Math.trunc(parsed.relockAfterMs)),
      curtainEnabled: parsed.curtainEnabled,
      failedAttempts: Math.max(0, Math.trunc(parsed.failedAttempts)),
      lockedUntil: Math.max(0, Math.trunc(parsed.lockedUntil)),
    };
  } catch {
    return { ...DEFAULT_LOCK_CONFIG };
  }
}

export function writeLockConfig(cfg: AppLockConfig, storage?: LockStorage): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(LOCK_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function normalizePin(raw: string): string {
  return toAsciiDigits(raw).trim();
}

export function isValidPin(raw: string): boolean {
  return /^\d{4,8}$/.test(normalizePin(raw));
}

export async function hashPin(
  pin: string,
  salt: Uint8Array,
  iterations: number = DEFAULT_PIN_ITERATIONS,
): Promise<string> {
  const cryptoApi = getCrypto();
  const normalized = normalizePin(pin);
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    toArrayBuffer(new TextEncoder().encode(normalized)),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await cryptoApi.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return toBase64(new Uint8Array(bits));
}

export async function enableLockWithPin(
  pin: string,
  opts?: { iterations?: number; storage?: LockStorage; relockAfterMs?: number },
): Promise<AppLockConfig> {
  const normalized = normalizePin(pin);
  if (!isValidPin(normalized)) {
    throw new Error('رمز عبور باید بین ۴ تا ۸ رقم عددی باشد.');
  }
  const cryptoApi = getCrypto();
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iterations = opts?.iterations ?? DEFAULT_PIN_ITERATIONS;
  const hash = await hashPin(normalized, salt, iterations);

  const prev = readLockConfig(opts?.storage);
  const next: AppLockConfig = {
    version: 1,
    enabled: true,
    pinSalt: toBase64(salt),
    pinHash: hash,
    pinIterations: iterations,
    credentialId: prev.credentialId,
    relockAfterMs: opts?.relockAfterMs ?? prev.relockAfterMs,
    curtainEnabled: prev.curtainEnabled,
    failedAttempts: 0,
    lockedUntil: 0,
  };
  writeLockConfig(next, opts?.storage);
  return next;
}

export async function verifyPin(
  pin: string,
  opts?: { storage?: LockStorage; nowMs?: number },
): Promise<
  | { ok: true }
  | { ok: false; reason: 'wrong' | 'locked_out'; retryAfterMs: number }
> {
  const cfg = readLockConfig(opts?.storage);
  const now = opts?.nowMs ?? Date.now();
  if (!cfg.enabled || !cfg.pinSalt || !cfg.pinHash) {
    return { ok: true };
  }
  if (now < cfg.lockedUntil) {
    return { ok: false, reason: 'locked_out', retryAfterMs: cfg.lockedUntil - now };
  }

  const salt = fromBase64(cfg.pinSalt);
  const candidateHash = await hashPin(pin, salt, cfg.pinIterations);
  if (constantTimeEqualStrings(candidateHash, cfg.pinHash)) {
    if (cfg.failedAttempts !== 0 || cfg.lockedUntil !== 0) {
      writeLockConfig({ ...cfg, failedAttempts: 0, lockedUntil: 0 }, opts?.storage);
    }
    return { ok: true };
  }

  const nextFailed = cfg.failedAttempts + 1;
  let nextLockedUntil = 0;
  let retryAfterMs = 0;
  if (nextFailed >= MAX_FAILED_BEFORE_LOCKOUT) {
    const exponent = nextFailed - MAX_FAILED_BEFORE_LOCKOUT;
    const penalty = Math.min(LOCKOUT_BASE_MS * 2 ** exponent, LOCKOUT_MAX_MS);
    nextLockedUntil = now + penalty;
    retryAfterMs = penalty;
  }
  writeLockConfig(
    { ...cfg, failedAttempts: nextFailed, lockedUntil: nextLockedUntil },
    opts?.storage,
  );
  return nextLockedUntil > now
    ? { ok: false, reason: 'locked_out', retryAfterMs }
    : { ok: false, reason: 'wrong', retryAfterMs: 0 };
}

export async function disableLock(
  pin: string,
  opts?: { storage?: LockStorage; nowMs?: number },
): Promise<void> {
  const check = await verifyPin(pin, opts);
  if (!check.ok) {
    if (check.reason === 'locked_out') {
      const secs = Math.max(1, Math.ceil(check.retryAfterMs / 1000));
      throw new Error(`به دلیل تلاش‌های ناموفق، ${secs} ثانیه صبر کنید.`);
    }
    throw new Error('رمز عبور فعلی اشتباه است.');
  }
  const prev = readLockConfig(opts?.storage);
  writeLockConfig(
    {
      ...prev,
      enabled: false,
      pinSalt: '',
      pinHash: '',
      credentialId: null,
      failedAttempts: 0,
      lockedUntil: 0,
    },
    opts?.storage,
  );
}

export function updateLockPreferences(
  patch: Partial<Pick<AppLockConfig, 'relockAfterMs' | 'curtainEnabled'>>,
  storage?: LockStorage,
): AppLockConfig {
  const prev = readLockConfig(storage);
  const next: AppLockConfig = {
    ...prev,
    ...(patch.relockAfterMs !== undefined ? { relockAfterMs: Math.max(0, patch.relockAfterMs) } : {}),
    ...(patch.curtainEnabled !== undefined ? { curtainEnabled: patch.curtainEnabled } : {}),
  };
  writeLockConfig(next, storage);
  return next;
}

export function shouldRelock(
  hiddenAtMs: number | null,
  nowMs: number,
  relockAfterMs: number,
): boolean {
  return hiddenAtMs !== null && nowMs - hiddenAtMs >= relockAfterMs;
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  try {
    if (
      typeof globalThis.PublicKeyCredential === 'undefined' ||
      typeof globalThis.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await globalThis.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerWebAuthn(opts?: {
  credentials?: CredentialsContainer;
  storage?: LockStorage;
}): Promise<void> {
  const cfg = readLockConfig(opts?.storage);
  if (!cfg.enabled) {
    throw new Error('ابتدا رمز عبور (PIN) برنامه را فعال کنید.');
  }
  const creds = opts?.credentials ?? globalThis.navigator?.credentials;
  if (!creds?.create) {
    throw new Error('این مرورگر از احراز هویت بیومتریک محلی پشتیبانی نمی‌کند.');
  }

  const cryptoApi = getCrypto();
  const challenge = cryptoApi.getRandomValues(new Uint8Array(32));
  const userId = cryptoApi.getRandomValues(new Uint8Array(16));

  const created = await creds.create({
    publicKey: {
      challenge: toArrayBuffer(challenge),
      rp: { name: 'ژتون' },
      user: {
        id: toArrayBuffer(userId),
        name: 'zheton-user',
        displayName: 'کاربر ژتون',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'discouraged',
      },
      attestation: 'none',
      timeout: 60_000,
    },
  });

  if (!created || !('rawId' in created)) {
    throw new Error('ثبت شناسهٔ بیومتریک انجام نشد.');
  }
  const pkCred = created as PublicKeyCredential;
  const credentialId = toBase64Url(new Uint8Array(pkCred.rawId));
  writeLockConfig({ ...cfg, credentialId }, opts?.storage);
}

export async function verifyWebAuthn(opts?: {
  credentials?: CredentialsContainer;
  storage?: LockStorage;
}): Promise<boolean> {
  const cfg = readLockConfig(opts?.storage);
  if (!cfg.enabled || !cfg.credentialId) return false;
  const creds = opts?.credentials ?? globalThis.navigator?.credentials;
  if (!creds?.get) return false;

  try {
    const cryptoApi = getCrypto();
    const challenge = cryptoApi.getRandomValues(new Uint8Array(32));
    const storedId = fromBase64Url(cfg.credentialId);

    const assertion = await creds.get({
      publicKey: {
        challenge: toArrayBuffer(challenge),
        allowCredentials: [
          {
            type: 'public-key',
            id: toArrayBuffer(storedId),
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    });

    if (!assertion || !('rawId' in assertion) || !('response' in assertion)) {
      return false;
    }
    const pkAssertion = assertion as PublicKeyCredential;
    if (!bytesEqual(new Uint8Array(pkAssertion.rawId), storedId)) {
      return false;
    }
    const authResponse = pkAssertion.response as AuthenticatorAssertionResponse;
    const authData = new Uint8Array(authResponse.authenticatorData);
    // WebAuthn authenticatorData flags byte (offset 32): bit 2 (0x04) is User Verified (UV)
    if (authData.byteLength <= 32 || (authData[32] & 0x04) === 0) {
      return false;
    }

    if (cfg.failedAttempts !== 0 || cfg.lockedUntil !== 0) {
      writeLockConfig({ ...cfg, failedAttempts: 0, lockedUntil: 0 }, opts?.storage);
    }
    return true;
  } catch {
    return false;
  }
}

export function removeWebAuthn(storage?: LockStorage): AppLockConfig {
  const prev = readLockConfig(storage);
  const next: AppLockConfig = { ...prev, credentialId: null };
  writeLockConfig(next, storage);
  return next;
}
