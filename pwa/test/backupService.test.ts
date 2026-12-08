import { describe, expect, it } from 'vitest';
import {
  AndroidBackupPayload,
  ANDROID_BACKUP_MAGIC,
  DEFAULT_KDF_ITERATIONS,
  detectBackupFormat,
  exportEncryptedBackup,
  importEncryptedBackup,
  mapAndroidBackupToPwaState,
  mapPwaStateToAndroidBackup,
} from '../src/services/backupService';
import { INITIAL_STATE, AppPersistedState } from '../src/services/storageService';

describe('Portable Encrypted Backup Service (.zheton)', () => {
  const sampleState: AppPersistedState = {
    ...INITIAL_STATE,
    hasSeenOnboarding: true,
    themeMode: 'dark',
    cycleConfig: { anchorDay: 25, targetMonthlyBudgetToman: 42_000_000 },
    accounts: [
      {
        id: 'acc_test',
        bankKey: 'BLU',
        bankNameFa: 'بلو بانک',
        pan: '6219861900001234',
        balanceToman: 12_500_000,
        nickname: 'حساب اصلی',
        theme: 'default',
        updatedAt: 1_760_000_000_000,
      },
    ],
  };

  it('pins OWASP 600,000 PBKDF2-HMAC-SHA256 iterations as default', () => {
    expect(DEFAULT_KDF_ITERATIONS).toBe(600_000);
  });

  it('round-trips encrypted backup bytes with AES-256-GCM + AAD header', async () => {
    const sealed = await exportEncryptedBackup(sampleState, 'StrongPass!1405', {
      iterations: 1000,
      nowMs: 1_760_000_000_000,
    });
    expect(String.fromCharCode(...sealed.slice(0, 4))).toBe('ZHTN');

    const restored = await importEncryptedBackup(sealed, 'StrongPass!1405');
    expect(restored.accounts).toHaveLength(1);
    expect(restored.accounts[0].balanceToman).toBe(12_500_000);
    expect(restored.themeMode).toBe('dark');
    expect(restored.cycleConfig.anchorDay).toBe(25);
  });

  it('rejects short passphrases, wrong passphrases, and tampered AAD headers', async () => {
    await expect(exportEncryptedBackup(sampleState, 'short', { iterations: 1000 })).rejects.toThrow();

    const sealed = await exportEncryptedBackup(sampleState, 'StrongPass!1405', { iterations: 1000 });
    await expect(importEncryptedBackup(sealed, 'WrongPass!1405')).rejects.toThrow();

    // Tamper iteration byte inside AAD header (offset 9)
    const tamperedHeader = new Uint8Array(sealed);
    tamperedHeader[9] ^= 0xff;
    await expect(importEncryptedBackup(tamperedHeader, 'StrongPass!1405')).rejects.toThrow();
  });

  it('round-trips Android MTBK (.mtbackup) with Rial/Toman conversions, holding lots, and daily rates', async () => {
    const richState: AppPersistedState = {
      ...sampleState,
      holdings: [{ id: 'h1', typeId: 'GOLD18', amount: 2.5, label: 'طلای ذخیره' }],
      holdingLots: {
        h1: [
          {
            id: 'lot-1',
            side: 'BUY',
            amount: 2.5,
            unitPriceToman: 4_500_000,
            totalToman: 11_250_000,
            occurredAt: 1_760_000_000_000,
          },
        ],
      },
      transactions: [
        {
          id: 'tx-debit',
          timestamp: 1_760_000_100_000,
          amountToman: 350_000,
          direction: 'DEBIT',
          categoryFa: 'خوراک',
          merchant: 'سوپرمارکت',
          necessity: 'NEED',
        },
        {
          id: 'tx-credit',
          timestamp: 1_760_000_200_000,
          amountToman: 8_000_000,
          direction: 'CREDIT',
          categoryFa: 'حقوق',
          merchant: 'واریز حقوق',
          necessity: 'SAVINGS',
        },
      ],
      commitments: [
        {
          id: 'cmt-1',
          title: 'وام ازدواج',
          provider: 'بانک ملی',
          kind: 'LOAN',
          totalAmountToman: 300_000_000,
          remainingAmountToman: 240_000_000,
          installmentCount: 60,
          paidInstallmentCount: 12,
          nextDueTimestamp: 1_765_000_000_000,
          isSettled: false,
        },
      ],
      budgetCaps: [{ categoryFa: 'خوراک', monthlyLimitToman: 6_000_000 }],
      dailyRates: { GOLD18: { 20400: 4_500_000 } },
    };

    const mtbkBytes = await exportEncryptedBackup(richState, 'AndroidPass!1405', {
      iterations: 1000,
      nowMs: 1_760_000_000_000,
      format: 'mtbackup',
    });
    expect(String.fromCharCode(...mtbkBytes.slice(0, 4))).toBe('MTBK');
    expect(detectBackupFormat(mtbkBytes)).toBe('mtbackup');

    const restored = await importEncryptedBackup(mtbkBytes, 'AndroidPass!1405');
    expect(restored.accounts[0].balanceToman).toBe(12_500_000);
    expect(restored.transactions).toHaveLength(2);
    expect(restored.transactions.find((t) => t.id === 'tx-debit')?.direction).toBe('DEBIT');
    expect(restored.transactions.find((t) => t.id === 'tx-debit')?.amountToman).toBe(350_000);
    expect(restored.transactions.find((t) => t.id === 'tx-credit')?.direction).toBe('CREDIT');
    expect(restored.transactions.find((t) => t.id === 'tx-credit')?.amountToman).toBe(8_000_000);
    expect(restored.commitments[0].remainingAmountToman).toBe(240_000_000);
    expect(restored.budgetCaps[0].monthlyLimitToman).toBe(6_000_000);
    expect(restored.holdingLots?.h1).toHaveLength(1);
    expect(restored.dailyRates?.GOLD18?.[20400]).toBe(4_500_000);

    // Direct Android BackupCodec.kt wire-format assertions
    const wireNowMs = 1_760_000_500_000;
    const exported = mapPwaStateToAndroidBackup(richState, wireNowMs);
    expect(Array.isArray(exported.tables.meta)).toBe(true);
    expect((exported.tables.meta as unknown[]).length).toBe(0);
    expect(exported.ledger.holdingLots?.h1?.[0]?.atMs).toBe(1_760_000_000_000);
    expect(exported.ledger.holdingLots?.h1?.[0]?.occurredAt).toBeUndefined();
    expect(exported.ledger.commitments?.[0]?.isSettled).toBe(false);
    expect(exported.ledger.commitments?.[0]?.note).toBe('');
    expect(exported.ledger.commitments?.[0]?.createdAt).toBe(wireNowMs);
    expect(exported.tables.manualTxns?.[0]?.at).toBe(1_760_000_100_000);
    expect(exported.tables.manualTxns?.[0]?.day).toBeTypeOf('number');
    expect(exported.tables.manualTxns?.[0]?.amountRial).toBe(-3_500_000);
    expect(exported.tables.manualTxns?.[0]?.createdAt).toBe(1_760_000_100_000);
    expect(exported.tables.manualTxns?.[0]?.updatedAt).toBe(1_760_000_100_000);
    expect(exported.tables.goals?.[0]?.nameFa).toBe('خوراک');
    expect(exported.tables.goals?.[0]?.kind).toBe('cap');
    expect(exported.tables.goals?.[0]?.period).toBe('jmonth');
    expect(exported.tables.goals?.[0]?.startsOn).toBe(wireNowMs);
    expect(exported.tables.goals?.[0]?.createdAt).toBe(wireNowMs);
    expect(exported.tables.goals?.[0]?.updatedAt).toBe(wireNowMs);
    expect(exported.tables.categories).toEqual(
      expect.arrayContaining([expect.objectContaining({ nameFa: 'خوراک', kind: 'expense' })]),
    );

    // Tampered MTBK AAD header must also fail authentication
    const tamperedMtbk = new Uint8Array(mtbkBytes);
    tamperedMtbk[9] ^= 0xff;
    await expect(importEncryptedBackup(tamperedMtbk, 'AndroidPass!1405')).rejects.toThrow();
  });

  it('imports Android schemaVersion 1 payloads safely, ignores sync_* secrets, and rejects unsupported schemaVersion', () => {
    const androidV1: AndroidBackupPayload = {
      schemaVersion: 1,
      createdAt: 1_750_000_000_000,
      appVersion: '1.2.0',
      prefs: { themeMode: 'DARK', cycleAnchorDay: 15, monthlyBudgetToman: 25_000_000 },
      ledger: {
        bankAccounts: [{ bank: 'MELLAT', mask: '9876', balance: 4_200_000, updatedAt: 1_750_000_000_000 }],
      },
      tables: {
        categories: [{ id: 'cat-food', nameFa: 'رستوران', kind: 'expense' }],
        manualTxns: [
          {
            id: 'm1',
            at: 1_750_000_000_000,
            day: 20_254,
            amountRial: -1_500_000,
            categoryId: 'cat-food',
            note: 'شام',
          },
        ],
        goals: [
          {
            id: 'g1',
            nameFa: 'رستوران',
            kind: 'cap',
            categoryId: 'cat-food',
            targetRial: 30_000_000,
            period: 'jmonth',
            startsOn: 1_750_000_000_000,
          },
        ],
        meta: [
          { k: 'sync_token', v: 'SECRET_SHOULD_NOT_LEAK' },
          { k: 'sync_key', v: 'TOP_SECRET' },
        ],
      },
    };

    const mapped = mapAndroidBackupToPwaState(androidV1);
    expect(mapped.themeMode).toBe('dark');
    expect(mapped.accounts[0].bankNameFa).toBe('بانک ملت');
    expect(mapped.transactions[0].amountToman).toBe(150_000);
    expect(mapped.transactions[0].categoryFa).toBe('رستوران');
    expect(mapped.budgetCaps[0].monthlyLimitToman).toBe(3_000_000);
    expect(JSON.stringify(mapped)).not.toContain('SECRET_SHOULD_NOT_LEAK');

    expect(() =>
      mapAndroidBackupToPwaState({ ...androidV1, schemaVersion: 99 }),
    ).toThrow();
    expect(detectBackupFormat(ANDROID_BACKUP_MAGIC)).toBe('mtbackup');
    expect(detectBackupFormat(new Uint8Array([0x58, 0x58, 0x58, 0x58]))).toBeNull();
  });
});
