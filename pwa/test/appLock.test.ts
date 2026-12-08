import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LOCK_CONFIG,
  disableLock,
  enableLockWithPin,
  LOCK_STORAGE_KEY,
  LockStorage,
  MAX_FAILED_BEFORE_LOCKOUT,
  readLockConfig,
  registerWebAuthn,
  shouldRelock,
  verifyPin,
  verifyWebAuthn,
} from '../src/security/appLock';

function makeMemoryStorage(): LockStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('Local App Lock Security (PIN PBKDF2, Backoff & WebAuthn)', () => {
  it('enables with Persian digits, verifies PIN, enforces exponential lockout, and resets cleanly', async () => {
    const storage = makeMemoryStorage();
    await enableLockWithPin('۱۲۳۴', { iterations: 1000, storage });

    expect(await verifyPin('1234', { storage, nowMs: 1_000 })).toEqual({ ok: true });

    let t = 10_000;
    for (let i = 1; i < MAX_FAILED_BEFORE_LOCKOUT; i += 1) {
      const fail = await verifyPin('9999', { storage, nowMs: t + i });
      expect(fail.ok).toBe(false);
      if (!fail.ok) expect(fail.reason).toBe('wrong');
    }

    // 5th failed attempt triggers exponential lockout (30s)
    const lockout = await verifyPin('9999', { storage, nowMs: t + 100 });
    expect(lockout.ok).toBe(false);
    if (!lockout.ok) {
      expect(lockout.reason).toBe('locked_out');
      expect(lockout.retryAfterMs).toBeGreaterThan(0);
    }

    // Even the correct PIN is refused while locked out
    const blocked = await verifyPin('1234', { storage, nowMs: t + 5_000 });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.reason).toBe('locked_out');

    // Advancing past lockout allows unlock and resets counters
    const unlocked = await verifyPin('1234', { storage, nowMs: t + 40_000 });
    expect(unlocked).toEqual({ ok: true });
    expect(readLockConfig(storage).failedAttempts).toBe(0);
    expect(readLockConfig(storage).lockedUntil).toBe(0);

    await expect(disableLock('0000', { storage, nowMs: t + 41_000 })).rejects.toThrow();
    await disableLock('1234', { storage, nowMs: t + 42_000 });
    const afterDisable = readLockConfig(storage);
    expect(afterDisable.enabled).toBe(false);
    expect(afterDisable.pinHash).toBe('');
    expect(afterDisable.credentialId).toBeNull();
  });

  it('evaluates relock timing and falls back safely on corrupt storage', () => {
    expect(shouldRelock(null, 100_000, 60_000)).toBe(false);
    expect(shouldRelock(50_000, 90_000, 60_000)).toBe(false);
    expect(shouldRelock(50_000, 110_000, 60_000)).toBe(true);
    expect(shouldRelock(50_000, 50_000, 0)).toBe(true);

    const storage = makeMemoryStorage();
    storage.setItem(LOCK_STORAGE_KEY, '{not-valid-json');
    expect(readLockConfig(storage)).toEqual(DEFAULT_LOCK_CONFIG);
  });

  it('registers local WebAuthn credential, constrains allowCredentials, and checks UV flag', async () => {
    const storage = makeMemoryStorage();
    await enableLockWithPin('5678', { iterations: 1000, storage });

    const storedRawBytes = new Uint8Array([1, 2, 3]);
    const authDataWithUv = new Uint8Array(37);
    authDataWithUv[32] = 0x05; // UP + UV
    const authDataNoUv = new Uint8Array(37);
    authDataNoUv[32] = 0x01; // UP only, no UV

    const createMock = vi.fn().mockResolvedValue({
      rawId: storedRawBytes.buffer,
    });
    const getMock = vi
      .fn()
      .mockResolvedValueOnce({
        rawId: storedRawBytes.buffer,
        response: { authenticatorData: authDataWithUv.buffer },
      })
      .mockResolvedValueOnce({
        rawId: storedRawBytes.buffer,
        response: { authenticatorData: authDataNoUv.buffer },
      })
      .mockRejectedValueOnce(new DOMException('Cancelled', 'NotAllowedError'));

    const fakeCreds = {
      create: createMock,
      get: getMock,
    } as unknown as CredentialsContainer;

    await registerWebAuthn({ credentials: fakeCreds, storage });
    expect(readLockConfig(storage).credentialId).not.toBeNull();

    expect(await verifyWebAuthn({ credentials: fakeCreds, storage })).toBe(true);
    const getCallArgs = getMock.mock.calls[0][0] as CredentialRequestOptions;
    const allowList = getCallArgs.publicKey?.allowCredentials ?? [];
    expect(allowList).toHaveLength(1);
    expect([...new Uint8Array(allowList[0].id as ArrayBuffer)]).toEqual([1, 2, 3]);
    expect(getCallArgs.publicKey?.userVerification).toBe('required');

    // Missing UV flag must fail
    expect(await verifyWebAuthn({ credentials: fakeCreds, storage })).toBe(false);
    // NotAllowedError cancellation returns false cleanly
    expect(await verifyWebAuthn({ credentials: fakeCreds, storage })).toBe(false);
  });
});
