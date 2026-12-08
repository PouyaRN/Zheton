import { describe, expect, it } from 'vitest';
import { renderQrSvgData } from '../src/platform/qrScanner';
import {
  buildPairingUrl,
  LoadedFamilySession,
  mergeSyncedTransactions,
  parsePairingInput,
  toBase64Url,
} from '../src/security/syncClient';
import { Transaction } from '../src/types';

describe('E2EE Family Sync Client & QR Encoder', () => {
  it('parses Android/PWA #url=..., #join=..., and muchtoman://join#... pairing links securely', () => {
    const rawKey = new Uint8Array(32).fill(7);
    const kParam = toBase64Url(rawKey);
    const hid = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';

    const directHash = `#url=${encodeURIComponent('https://sync.muchtoman.com')}&hid=${hid}&pair=code123&scope=${encodeURIComponent(`family:${hid}`)}&k=${kParam}`;
    const p1 = parsePairingInput(directHash);
    expect(p1).not.toBeNull();
    expect(p1?.url).toBe('https://sync.muchtoman.com');
    expect(p1?.hid).toBe(hid);
    expect(p1?.code).toBe('code123');
    expect(p1?.key.byteLength).toBe(32);

    const nativeUri = `muchtoman://join${directHash}`;
    const p2 = parsePairingInput(nativeUri);
    expect(p2?.code).toBe('code123');

    const wrappedJoin = `#join=${encodeURIComponent(directHash.slice(1))}`;
    const p3 = parsePairingInput(wrappedJoin);
    expect(p3?.hid).toBe(hid);

    // Rejects insecure plain http:// on non-loopback hosts
    const insecureHash = `#url=${encodeURIComponent('http://insecure.example.com')}&hid=${hid}&pair=code123&scope=family&k=${kParam}`;
    expect(parsePairingInput(insecureHash)).toBeNull();

    // Rejects invalid key lengths
    const shortKeyHash = `#url=${encodeURIComponent('https://sync.muchtoman.com')}&hid=${hid}&pair=code123&scope=family&k=YWJj`;
    expect(parsePairingInput(shortKeyHash)).toBeNull();
  });

  it('builds QR-ready SVG path & pairing URL round-trip', () => {
    const rawKey = new Uint8Array(32);
    for (let i = 0; i < 32; i += 1) rawKey[i] = i;
    const hid = '0123456789abcdef0123456789abcdef';

    const fakeSession = {
      base: 'https://sync.muchtoman.com',
      token: `${hid}.secret`,
      device: 'dev1',
      member: 'mem1',
      name: 'پویا',
      scope: `family:${hid}`,
      key: {} as CryptoKey,
      rawKey,
    } satisfies LoadedFamilySession;

    const { pairingUrl, nativeUrl } = buildPairingUrl(
      'https://pouyarn.github.io/Zheton/',
      fakeSession,
      'invite999',
    );
    expect(pairingUrl.startsWith('https://pouyarn.github.io/Zheton/#url=')).toBe(true);
    expect(nativeUrl.startsWith('muchtoman://join#url=')).toBe(true);

    const parsedBack = parsePairingInput(pairingUrl);
    expect(parsedBack?.code).toBe('invite999');
    expect([...(parsedBack?.key ?? [])]).toEqual([...rawKey]);

    const svg = renderQrSvgData(pairingUrl, 4);
    expect(svg.viewBoxSize).toBeGreaterThan(25);
    expect(svg.pathD.startsWith('M')).toBe(true);
  });

  it('deduplicates synced transactions against existing ledger entries', () => {
    const existing: Transaction[] = [
      {
        id: 'sync_1',
        timestamp: 1000,
        amountToman: 50_000,
        direction: 'DEBIT',
        categoryFa: 'خوراک',
        merchant: 'نانوایی',
        necessity: 'NEED',
      },
    ];
    const incoming: Transaction[] = [
      ...existing,
      {
        id: 'sync_2',
        timestamp: 2000,
        amountToman: 120_000,
        direction: 'DEBIT',
        categoryFa: 'حمل و نقل',
        merchant: 'اسنپ',
        necessity: 'NEED',
      },
    ];
    const { merged, addedCount } = mergeSyncedTransactions(existing, incoming);
    expect(addedCount).toBe(1);
    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe('sync_2');
  });
});
