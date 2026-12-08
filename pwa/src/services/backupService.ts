import { localDay } from '../domain/reminderPlanner';
import {
  BankAccount,
  BudgetCap,
  Commitment,
  CommitmentKind,
  Holding,
  HoldingLot,
  Transaction,
} from '../types';
import { IRANIAN_BANKS } from '../utils/shetabKit';
import { AppPersistedState, INITIAL_STATE } from './storageService';

/**
 * Portable encrypted offline backup container (`*.zheton` or Android `*.mtbackup`):
 *
 * offset  size  field
 *      0     4   magic "ZHTN" (PWA) or "MTBK" (Android)
 *      4     1   envelopeVersion (1)
 *      5     1   kdfId (1 = PBKDF2-HMAC-SHA256)
 *      6     4   kdfIterations (uint32 big-endian, default 600,000)
 *     10    16   random salt
 *     26    12   random AES-GCM nonce
 *     38     4   ciphertextLength (uint32 big-endian)
 *     42     n   AES-256-GCM ciphertext || 16-byte auth tag (26-byte header as AAD)
 *   42+n    32   SHA-256(plaintext)
 */
export const BACKUP_MAGIC = new Uint8Array([0x5a, 0x48, 0x54, 0x4e]); // "ZHTN"
export const ANDROID_BACKUP_MAGIC = new Uint8Array([0x4d, 0x54, 0x42, 0x4b]); // "MTBK"
export const BACKUP_ENVELOPE_VERSION = 1;
export const ANDROID_BACKUP_SCHEMA_VERSION = 2;
export const KDF_ID_PBKDF2_SHA256 = 1;
export const DEFAULT_KDF_ITERATIONS = 600_000;
export const MAX_KDF_ITERATIONS = 2_000_000;
export const MIN_PASSPHRASE_LENGTH = 8;
export const HEADER_BYTES = 26;
export const NONCE_BYTES = 12;
export const SALT_BYTES = 16;
export const SHA256_BYTES = 32;
export const CIPHER_OFFSET = 42;
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

export type BackupFormat = 'zheton' | 'mtbackup';

export interface BackupEnvelopePayload {
  schemaVersion: 1;
  exportedAt: number;
  app: 'zheton-pwa';
  state: AppPersistedState;
}

export interface AndroidBackupPrefs {
  name?: string;
  themeMode?: string;
  cycleAnchorDay?: number;
  monthlyBudgetToman?: number | null;
}

export interface AndroidBackupBankAccount {
  bank: string;
  mask: string;
  balance: number; // Toman on Android
  sender?: string;
  updatedAt: number;
  nickname?: string;
  fullPan?: string;
  sheba?: string;
  expiry?: string;
  theme?: string;
}

export interface AndroidBackupHolding extends Holding {
  order?: number;
}

export interface AndroidBackupHoldingLot {
  id: string;
  side: string;
  amount: number;
  unitPriceToman: number;
  atMs: number;
  occurredAt?: number;
  totalToman?: number;
  note?: string;
}

export interface AndroidBackupCommitment {
  id: string;
  title: string;
  provider?: string;
  kind?: string;
  totalAmountRial?: number;
  remainingAmountRial?: number;
  totalAmountToman?: number;
  remainingAmountToman?: number;
  installmentCount?: number;
  paidInstallmentCount?: number;
  nextDueTimestamp?: number;
  dueAt?: number;
  note?: string;
  settled?: boolean;
  isSettled?: boolean;
  createdAt?: number;
}

export interface AndroidBackupLedger {
  holdings?: AndroidBackupHolding[];
  commitments?: AndroidBackupCommitment[];
  bankAccounts?: AndroidBackupBankAccount[];
  holdingLots?: Record<string, AndroidBackupHoldingLot[]> | null;
  priceAlerts?: unknown[] | null;
}

export interface AndroidBackupMeta {
  k: string;
  v: string;
}

export interface AndroidBackupManualTxn {
  id: string;
  at?: number;
  day?: number;
  timestamp?: number;
  occurredAt?: number;
  amountRial: number;
  accountId?: string | null;
  categoryId?: string | null;
  categoryFa?: string;
  merchant?: string;
  note?: string;
  createdAt?: number;
  updatedAt?: number;
  deleted?: boolean;
  necessity?: string;
}

export interface AndroidBackupGoal {
  id?: string;
  nameFa?: string;
  title?: string;
  targetRial?: number;
  kind?: string;
  categoryId?: string | null;
  scopeMerchantNorm?: string | null;
  period?: string;
  startsOn?: number;
  endsOn?: number | null;
  createdAt?: number;
  updatedAt?: number;
  deleted?: boolean;
}

export interface AndroidBackupCategory {
  id: string;
  parentId?: string | null;
  nameFa?: string;
  fa?: string;
  name?: string;
  kind?: string;
  sort?: number;
  builtin?: boolean;
  archived?: boolean;
  updatedAt?: number;
}

export interface AndroidBackupTables {
  categories?: AndroidBackupCategory[];
  manualTxns?: AndroidBackupManualTxn[];
  goals?: AndroidBackupGoal[];
  meta?: AndroidBackupMeta[] | Record<string, string>;
}

export interface AndroidBackupPayload {
  schemaVersion: number;
  createdAt: number;
  appVersion: string;
  includesMessages?: boolean;
  prefs: AndroidBackupPrefs;
  ledger: AndroidBackupLedger;
  tables: AndroidBackupTables;
  dailyRates?: Record<string, Record<number, number>>;
}

function bytesMatchMagic(bytes: Uint8Array, magic: Uint8Array): boolean {
  if (bytes.byteLength < magic.byteLength) return false;
  for (let i = 0; i < magic.length; i++) {
    if (bytes[i] !== magic[i]) return false;
  }
  return true;
}

export function detectBackupFormat(bytes: Uint8Array): BackupFormat | null {
  if (bytesMatchMagic(bytes, BACKUP_MAGIC)) return 'zheton';
  if (bytesMatchMagic(bytes, ANDROID_BACKUP_MAGIC)) return 'mtbackup';
  return null;
}

function resolveBankNameFa(bankKey: string): string {
  const normalized = (bankKey || '').trim().toUpperCase();
  const match = IRANIAN_BANKS.find((b) => b.key === normalized);
  return match?.fa ?? (bankKey || 'بانک');
}

function sanitizeCommitmentsFromAndroid(list: AndroidBackupCommitment[] | undefined): Commitment[] {
  if (!Array.isArray(list)) return [];
  const validKinds = new Set<CommitmentKind>(['BNPL', 'LOAN', 'CHECK', 'INSTALLMENT']);
  return list.map((c, idx) => {
    const rawKind = (c.kind ?? 'INSTALLMENT').toUpperCase() as CommitmentKind;
    const kind: CommitmentKind = validKinds.has(rawKind) ? rawKind : 'INSTALLMENT';
    const totalAmountToman =
      typeof c.totalAmountRial === 'number'
        ? Math.round(c.totalAmountRial / 10)
        : Math.round(c.totalAmountToman ?? 0);
    const remainingAmountToman =
      typeof c.remainingAmountRial === 'number'
        ? Math.round(c.remainingAmountRial / 10)
        : Math.round(c.remainingAmountToman ?? totalAmountToman);
    return {
      id: c.id || `mtbk_cmt_${idx}`,
      title: c.title || 'تعهد مالی',
      provider: c.provider || 'سایر',
      kind,
      totalAmountToman: Math.max(0, totalAmountToman),
      remainingAmountToman: Math.max(0, remainingAmountToman),
      installmentCount: Math.max(1, Math.trunc(c.installmentCount ?? 1)),
      paidInstallmentCount: Math.max(0, Math.trunc(c.paidInstallmentCount ?? 0)),
      nextDueTimestamp: c.nextDueTimestamp ?? c.dueAt ?? 0,
      note: c.note,
      isSettled: Boolean(c.isSettled ?? c.settled),
    };
  });
}

export function mapAndroidBackupToPwaState(payload: AndroidBackupPayload): AppPersistedState {
  if (
    !payload ||
    (payload.schemaVersion !== 1 && payload.schemaVersion !== ANDROID_BACKUP_SCHEMA_VERSION) ||
    !payload.ledger ||
    !payload.tables
  ) {
    throw new Error('نسخه یا ساختار فایل پشتیبان اندروید معتبر نیست.');
  }

  const themeMode: 'light' | 'dark' =
    payload.prefs?.themeMode?.toUpperCase() === 'DARK' ? 'dark' : 'light';
  const anchorDay = Math.min(31, Math.max(1, Math.trunc(payload.prefs?.cycleAnchorDay ?? 1)));
  const targetMonthlyBudgetToman = Math.max(
    0,
    Math.round(payload.prefs?.monthlyBudgetToman ?? 0),
  );

  const accounts: BankAccount[] = (payload.ledger.bankAccounts ?? []).map((acc, idx) => {
    const cleanPan = (acc.fullPan || acc.mask || '').trim();
    const bankKey = (acc.bank || 'OTHER').trim().toUpperCase();
    return {
      id: `mtbk_acc_${idx}_${cleanPan.slice(-4) || '0000'}`,
      bankKey,
      bankNameFa: resolveBankNameFa(bankKey),
      pan: cleanPan || '****',
      sheba: acc.sheba || undefined,
      balanceToman: Math.max(0, Math.round(acc.balance ?? 0)),
      nickname: (acc.nickname || resolveBankNameFa(bankKey)).trim(),
      theme: 'default',
      updatedAt: acc.updatedAt || payload.createdAt || Date.now(),
    };
  });

  const holdings: Holding[] = Array.isArray(payload.ledger.holdings)
    ? payload.ledger.holdings
    : [];

  const holdingLots: Record<string, HoldingLot[]> = {};
  if (payload.ledger.holdingLots && typeof payload.ledger.holdingLots === 'object') {
    for (const [holdingId, lots] of Object.entries(payload.ledger.holdingLots)) {
      if (!Array.isArray(lots)) continue;
      holdingLots[holdingId] = lots.map((lot) => ({
        id: lot.id,
        side: lot.side?.toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
        amount: lot.amount,
        unitPriceToman: lot.unitPriceToman,
        totalToman: lot.totalToman ?? lot.amount * lot.unitPriceToman,
        occurredAt: lot.atMs ?? lot.occurredAt ?? payload.createdAt ?? 0,
        note: lot.note,
      }));
    }
  }

  const categoryNameById = new Map<string, string>();
  for (const cat of payload.tables.categories ?? []) {
    const label = cat.nameFa || cat.fa || cat.name;
    if (cat.id && label) categoryNameById.set(cat.id, label);
  }

  const transactions: Transaction[] = [];
  for (const txn of payload.tables.manualTxns ?? []) {
    if (txn.deleted) continue;
    const signedRial = Number(txn.amountRial ?? 0);
    if (!Number.isFinite(signedRial)) continue;
    const categoryFa =
      txn.categoryFa ||
      (txn.categoryId ? categoryNameById.get(txn.categoryId) : undefined) ||
      txn.categoryId ||
      'عمومی';
    const rawNecessity = (txn.necessity ?? 'NEED').toUpperCase();
    const necessity =
      rawNecessity === 'WANT' || rawNecessity === 'SAVINGS' ? rawNecessity : 'NEED';
    transactions.push({
      id: txn.id,
      timestamp: txn.at ?? txn.timestamp ?? txn.occurredAt ?? payload.createdAt ?? Date.now(),
      amountToman: Math.round(Math.abs(signedRial) / 10),
      direction: signedRial < 0 ? 'DEBIT' : 'CREDIT',
      categoryFa,
      merchant: txn.merchant || txn.note || 'تراکنش دستی',
      note: txn.note,
      accountId: txn.accountId ?? undefined,
      necessity,
    });
  }

  const budgetCaps: BudgetCap[] = [];
  for (const goal of payload.tables.goals ?? []) {
    if (goal.deleted || (goal.kind && goal.kind.toLowerCase() !== 'cap')) continue;
    const categoryFa =
      goal.nameFa ||
      (goal.categoryId ? categoryNameById.get(goal.categoryId) : undefined) ||
      goal.categoryId ||
      goal.title ||
      'عمومی';
    budgetCaps.push({
      categoryFa,
      monthlyLimitToman: Math.max(0, Math.round((goal.targetRial ?? 0) / 10)),
    });
  }

  // Note: tables.meta sync_* keys are intentionally ignored to preserve Android's security boundary.
  return {
    ...INITIAL_STATE,
    hasSeenOnboarding: true,
    themeMode,
    cycleConfig: {
      anchorDay,
      targetMonthlyBudgetToman,
    },
    accounts,
    holdings,
    commitments: sanitizeCommitmentsFromAndroid(payload.ledger.commitments),
    transactions,
    budgetCaps,
    holdingLots,
    dailyRates: payload.dailyRates ?? {},
  };
}

export function mapPwaStateToAndroidBackup(
  state: AppPersistedState,
  nowMs: number,
): AndroidBackupPayload {
  const bankAccounts: AndroidBackupBankAccount[] = state.accounts.map((acc) => {
    const cleanPan = acc.pan.replace(/\D/g, '');
    const mask = cleanPan.length >= 4 ? cleanPan.slice(-4) : acc.pan;
    return {
      bank: acc.bankKey || 'OTHER',
      mask,
      balance: Math.round(acc.balanceToman),
      sender: '',
      updatedAt: acc.updatedAt,
      nickname: acc.nickname ?? '',
      fullPan: acc.pan ?? '',
      sheba: acc.sheba ?? '',
      expiry: '',
      theme: acc.theme || 'default',
    };
  });

  const holdings: AndroidBackupHolding[] = state.holdings.map((h) => ({
    ...h,
    label: h.label ?? '',
    excluded: Boolean(h.excluded),
    archived: Boolean(h.archived),
    order: 0,
  }));

  const holdingLots: Record<string, AndroidBackupHoldingLot[]> = {};
  for (const [holdingId, lots] of Object.entries(state.holdingLots ?? {})) {
    const validLots = lots.filter(
      (lot) =>
        Number.isFinite(lot.amount) &&
        lot.amount > 0 &&
        Number.isFinite(lot.unitPriceToman) &&
        lot.unitPriceToman > 0,
    );
    if (validLots.length === 0) continue;
    holdingLots[holdingId] = validLots.map((lot) => ({
      id: lot.id,
      side: lot.side,
      amount: lot.amount,
      unitPriceToman: lot.unitPriceToman,
      atMs: Math.max(0, Math.min(lot.occurredAt, nowMs)),
    }));
  }

  const commitments: AndroidBackupCommitment[] = state.commitments.map((c) => ({
    id: c.id,
    title: c.title,
    provider: c.provider || 'سایر',
    kind: c.kind,
    totalAmountRial: Math.round(c.totalAmountToman * 10),
    remainingAmountRial: Math.round(c.remainingAmountToman * 10),
    installmentCount: c.installmentCount,
    paidInstallmentCount: c.paidInstallmentCount,
    nextDueTimestamp: c.nextDueTimestamp,
    note: c.note ?? '',
    isSettled: Boolean(c.isSettled),
    createdAt: nowMs,
  }));

  const uniqueCategories = new Set<string>();
  for (const txn of state.transactions) {
    const cat = txn.categoryFa?.trim();
    if (cat) uniqueCategories.add(cat);
  }
  for (const cap of state.budgetCaps) {
    const cat = cap.categoryFa?.trim();
    if (cat) uniqueCategories.add(cat);
  }
  const categories: AndroidBackupCategory[] = Array.from(uniqueCategories).map((catFa, idx) => ({
    id: catFa.slice(0, 300),
    parentId: null,
    nameFa: catFa,
    kind: 'expense',
    sort: idx,
    builtin: false,
    archived: false,
    updatedAt: nowMs,
  }));

  const manualTxns: AndroidBackupManualTxn[] = state.transactions.map((txn) => {
    const magnitudeRial = Math.round(Math.abs(txn.amountToman) * 10);
    return {
      id: txn.id,
      at: txn.timestamp,
      day: localDay(txn.timestamp),
      amountRial: txn.direction === 'DEBIT' ? -magnitudeRial : magnitudeRial,
      accountId: txn.accountId ?? null,
      categoryId: txn.categoryFa || null,
      merchant: txn.merchant ?? '',
      note: txn.note ?? '',
      createdAt: txn.timestamp,
      updatedAt: txn.timestamp,
      deleted: false,
    };
  });

  const goals: AndroidBackupGoal[] = state.budgetCaps.map((cap, idx) => ({
    id: `pwa_cap_${idx}`,
    nameFa: cap.categoryFa,
    targetRial: Math.round(cap.monthlyLimitToman * 10),
    kind: 'cap',
    categoryId: cap.categoryFa,
    scopeMerchantNorm: null,
    period: 'jmonth',
    startsOn: nowMs,
    endsOn: null,
    createdAt: nowMs,
    updatedAt: nowMs,
    deleted: false,
  }));

  return {
    schemaVersion: ANDROID_BACKUP_SCHEMA_VERSION,
    createdAt: nowMs,
    appVersion: 'zheton-pwa',
    includesMessages: false,
    prefs: {
      themeMode: state.themeMode === 'dark' ? 'DARK' : 'LIGHT',
      cycleAnchorDay: state.cycleConfig.anchorDay,
      monthlyBudgetToman: state.cycleConfig.targetMonthlyBudgetToman,
    },
    ledger: {
      holdings,
      commitments,
      bankAccounts,
      holdingLots,
      priceAlerts: [],
    },
    tables: {
      categories,
      manualTxns,
      goals,
      meta: [],
    },
    dailyRates: state.dailyRates ?? {},
  };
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

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const cryptoApi = getCrypto();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export async function exportEncryptedBackup(
  state: AppPersistedState,
  passphrase: string,
  options?: { iterations?: number; nowMs?: number; format?: BackupFormat },
): Promise<Uint8Array> {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new Error(`رمز عبور پشتیبان باید دست‌کم ${MIN_PASSPHRASE_LENGTH} کاراکتر باشد.`);
  }
  const iterations = options?.iterations ?? DEFAULT_KDF_ITERATIONS;
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > MAX_KDF_ITERATIONS) {
    throw new Error('تعداد تکرار مشتق‌سازی کلید خارج از بازه مجاز است.');
  }

  const format: BackupFormat = options?.format ?? 'zheton';
  const nowMs = options?.nowMs ?? Date.now();
  const magic = format === 'mtbackup' ? ANDROID_BACKUP_MAGIC : BACKUP_MAGIC;

  const cryptoApi = getCrypto();
  const payloadObj: BackupEnvelopePayload | AndroidBackupPayload =
    format === 'mtbackup'
      ? mapPwaStateToAndroidBackup(state, nowMs)
      : {
          schemaVersion: 1,
          exportedAt: nowMs,
          app: 'zheton-pwa',
          state,
        };
  const plaintext = new TextEncoder().encode(JSON.stringify(payloadObj));
  const digest = new Uint8Array(await cryptoApi.subtle.digest('SHA-256', toArrayBuffer(plaintext)));

  const salt = cryptoApi.getRandomValues(new Uint8Array(SALT_BYTES));
  const nonce = cryptoApi.getRandomValues(new Uint8Array(NONCE_BYTES));

  const header = new Uint8Array(HEADER_BYTES);
  header.set(magic, 0);
  header[4] = BACKUP_ENVELOPE_VERSION;
  header[5] = KDF_ID_PBKDF2_SHA256;
  new DataView(header.buffer).setUint32(6, iterations, false);
  header.set(salt, 10);

  const key = await deriveAesKey(passphrase, salt, iterations, ['encrypt']);
  const cipherBuf = await cryptoApi.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(nonce),
      additionalData: toArrayBuffer(header),
      tagLength: 128,
    },
    key,
    toArrayBuffer(plaintext),
  );
  const cipherBytes = new Uint8Array(cipherBuf);

  const out = new Uint8Array(CIPHER_OFFSET + cipherBytes.byteLength + SHA256_BYTES);
  out.set(header, 0);
  out.set(nonce, 26);
  new DataView(out.buffer).setUint32(38, cipherBytes.byteLength, false);
  out.set(cipherBytes, CIPHER_OFFSET);
  out.set(digest, CIPHER_OFFSET + cipherBytes.byteLength);
  return out;
}

export async function importEncryptedBackup(
  bytes: Uint8Array,
  passphrase: string,
): Promise<AppPersistedState> {
  if (bytes.byteLength < CIPHER_OFFSET + 16 + SHA256_BYTES || bytes.byteLength > MAX_BACKUP_BYTES) {
    throw new Error('اندازه فایل پشتیبان نامعتبر است.');
  }
  const format = detectBackupFormat(bytes);
  if (!format) {
    throw new Error('قالب فایل پشتیبان ژتون معتبر نیست.');
  }
  if (bytes[4] !== BACKUP_ENVELOPE_VERSION) {
    throw new Error('نسخهٔ این فایل پشتیبان پشتیبانی نمی‌شود.');
  }
  if (bytes[5] !== KDF_ID_PBKDF2_SHA256) {
    throw new Error('الگوریتم مشتق‌سازی کلید در این فایل پشتیبانی نمی‌شود.');
  }

  const header = bytes.slice(0, HEADER_BYTES);
  const iterations = new DataView(header.buffer, header.byteOffset, header.byteLength).getUint32(6, false);
  if (iterations < 1 || iterations > MAX_KDF_ITERATIONS) {
    throw new Error('تعداد تکرار KDF در فایل پشتیبان نامعتبر است.');
  }
  const salt = header.slice(10, 26);
  const nonce = bytes.slice(26, 38);
  const cipherLen = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(38, false);
  if (cipherLen < 16 || CIPHER_OFFSET + cipherLen + SHA256_BYTES !== bytes.byteLength) {
    throw new Error('طول بخش رمزنگاری‌شده در فایل پشتیبان دستکاری شده است.');
  }
  const ciphertext = bytes.slice(CIPHER_OFFSET, CIPHER_OFFSET + cipherLen);
  const expectedDigest = bytes.slice(CIPHER_OFFSET + cipherLen);

  const cryptoApi = getCrypto();
  const key = await deriveAesKey(passphrase, salt, iterations, ['decrypt']);

  let plainBuf: ArrayBuffer;
  try {
    plainBuf = await cryptoApi.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(nonce),
        additionalData: toArrayBuffer(header),
        tagLength: 128,
      },
      key,
      toArrayBuffer(ciphertext),
    );
  } catch {
    throw new Error('رمز عبور اشتباه است یا فایل پشتیبان دستکاری شده است.');
  }

  const plaintext = new Uint8Array(plainBuf);
  const actualDigest = new Uint8Array(await cryptoApi.subtle.digest('SHA-256', toArrayBuffer(plaintext)));
  for (let i = 0; i < SHA256_BYTES; i++) {
    if (actualDigest[i] !== expectedDigest[i]) {
      throw new Error('بررسی یکپارچگی SHA-256 فایل پشتیبان ناموفق بود.');
    }
  }

  const decodedJson = JSON.parse(new TextDecoder().decode(plaintext)) as unknown;
  if (format === 'mtbackup') {
    return mapAndroidBackupToPwaState(decodedJson as AndroidBackupPayload);
  }

  const parsed = decodedJson as Partial<BackupEnvelopePayload>;
  if (
    !parsed ||
    parsed.schemaVersion !== 1 ||
    !parsed.state ||
    !Array.isArray(parsed.state.accounts) ||
    !Array.isArray(parsed.state.transactions)
  ) {
    throw new Error('ساختار داده‌های فایل پشتیبان معتبر نیست.');
  }

  return {
    ...INITIAL_STATE,
    ...parsed.state,
  };
}
