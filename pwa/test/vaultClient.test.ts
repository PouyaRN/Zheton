import { describe, expect, it, vi } from 'vitest';
import { INITIAL_STATE, AppPersistedState } from '../src/services/storageService';
import {
  deleteVaultBackup,
  deriveVaultKeyFromEntropy,
  downloadVaultBackup,
  encodeVaultEntropy,
  generateRecoveryCode,
  normalizeHttpsBaseUrl,
  normalizeRecoveryCode,
  parseRecoveryCode,
  uploadVaultBackup,
  VAULT_WORD_COUNT,
  VAULT_WORDS,
  VAULT_WORDS_LIST_SIZE,
} from '../src/security/vaultClient';

describe('Cloud Vault Recovery Code & Encrypted Envelope Client', () => {
  it('matches Android VaultRecoveryCode 256-word dictionary and checksum round-trip', async () => {
    expect(VAULT_WORDS).toHaveLength(VAULT_WORDS_LIST_SIZE);
    expect(VAULT_WORDS[0]).toBe('acorn');
    expect(VAULT_WORDS[VAULT_WORDS_LIST_SIZE - 1]).toBe('ivory');

    const code = await generateRecoveryCode();
    const words = code.split(' ');
    expect(words).toHaveLength(VAULT_WORD_COUNT);

    const parsed = await parseRecoveryCode(code);
    expect(parsed).not.toBeNull();
    expect(parsed?.id).toMatch(/^[a-f0-9]{64}$/);
    expect(parsed?.key.byteLength).toBe(32);

    // Normalizing Persian spacing/ZWNJ/mixed case recovers identical key & id
    const messy = `  ${words.slice(0, 6).join('\u200c  ').toUpperCase()}\u00a0${words.slice(6).join('   ')}  `;
    expect(normalizeRecoveryCode(messy)).toBe(code);
    const reparsed = await parseRecoveryCode(messy);
    expect(reparsed?.id).toBe(parsed?.id);

    // Changing one word violates SHA-256[0] checksum (probability 255/256; pick wrong checksum word deterministically)
    const wrongWord = words[11] === 'acorn' ? 'actor' : 'acorn';
    const broken = [...words.slice(0, 11), wrongWord].join(' ');
    expect(await parseRecoveryCode(broken)).toBeNull();
  });

  it('produces deterministic Vault ID vector from zero entropy matching Android domain constants', async () => {
    const zeros = new Uint8Array(11);
    const code = await encodeVaultEntropy(zeros);
    const key = await deriveVaultKeyFromEntropy(zeros);
    const parsed = await parseRecoveryCode(code);
    expect(parsed?.id).toBe(key.id);
    expect(parsed?.shortId).toBe(key.id.slice(0, 8));
  });

  it('enforces HTTPS (or loopback HTTP) and round-trips MTBK envelope through mocked PUT/GET/DELETE', async () => {
    expect(normalizeHttpsBaseUrl('http://evil.example.com')).toBeNull();
    expect(normalizeHttpsBaseUrl('http://127.0.0.1:8787/')).toBe('http://127.0.0.1:8787');
    expect(normalizeHttpsBaseUrl('https://sync.muchtoman.com///')).toBe('https://sync.muchtoman.com');

    const code = await generateRecoveryCode();
    const vaultKey = (await parseRecoveryCode(code))!;
    const store = new Map<string, ArrayBuffer>();

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'PUT') {
        const buf = init?.body as ArrayBuffer;
        store.set(url, buf);
        return new Response(null, { status: 204 });
      }
      if (method === 'GET') {
        const hit = store.get(url);
        if (!hit) return new Response(null, { status: 404 });
        return new Response(hit, { status: 200 });
      }
      if (method === 'DELETE') {
        store.delete(url);
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 405 });
    }) as unknown as typeof fetch;

    const sampleState: AppPersistedState = {
      ...INITIAL_STATE,
      hasSeenOnboarding: true,
      accounts: [
        {
          id: 'acc1',
          bankKey: 'BLU',
          bankNameFa: 'بلو بانک',
          pan: '6219861912345678',
          balanceToman: 9_250_000,
          nickname: 'بلو',
          theme: 'default',
          updatedAt: 1_760_000_000_000,
        },
      ],
    };

    const up = await uploadVaultBackup(
      'https://sync.muchtoman.com',
      vaultKey,
      sampleState,
      'VaultPass!1405',
      { iterations: 1000, nowMs: 1_760_000_000_000, fetchImpl: mockFetch },
    );
    expect(up.bytesUploaded).toBeGreaterThan(80);
    expect(store.has(`https://sync.muchtoman.com/v1/vault/${vaultKey.id}`)).toBe(true);

    const downloaded = await downloadVaultBackup(
      'https://sync.muchtoman.com',
      vaultKey,
      'VaultPass!1405',
      mockFetch,
    );
    expect(downloaded.accounts[0].balanceToman).toBe(9_250_000);

    const deleted = await deleteVaultBackup('https://sync.muchtoman.com', vaultKey, mockFetch);
    expect(deleted).toBe(true);
    await expect(
      downloadVaultBackup('https://sync.muchtoman.com', vaultKey, 'VaultPass!1405', mockFetch),
    ).rejects.toThrow();
  });
});
