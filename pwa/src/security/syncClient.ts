import { generateKey, importKey, Pairing } from '../crypto';
import { allRecords, getMeta, setMeta } from '../db';
import {
  CategoryDecision,
  Entry,
  memberId,
  MemberProfile,
  save,
  saveProfile,
  Session,
  syncNow,
} from '../sync';
import { Transaction } from '../types';
import { normalizeHttpsBaseUrl } from './vaultClient';

export interface StoredFamilySession {
  base: string;
  token: string;
  device: string;
  member: string;
  name: string;
  scope: string;
  key: number[];
}

export interface LoadedFamilySession extends Session {
  rawKey: Uint8Array<ArrayBuffer>;
}

export interface FamilyInviteBundle {
  code: string;
  expiresInMs: number;
  pairingUrl: string;
  nativeUrl: string;
}

export interface FamilySyncOutcome {
  sent: number;
  received: number;
  members: MemberProfile[];
  transactions: Transaction[];
}

const HID_RE = /^[a-f0-9]{16,64}$/;

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const standard = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = standard + '='.repeat((4 - (standard.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Parses a pairing URI or fragment from `#url=...&hid=...&pair=...&scope=...&k=...`, `#join=...`,
 * or `muchtoman://join#...` matching Android's `Sync.kt`.
 */
export function parsePairingInput(raw: string, fallbackOrigin?: string): Pairing | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let fragment = trimmed;
  const hashIndex = trimmed.indexOf('#');
  if (hashIndex >= 0) {
    fragment = trimmed.slice(hashIndex + 1);
  } else if (trimmed.startsWith('?')) {
    fragment = trimmed.slice(1);
  }

  let params = new URLSearchParams(fragment.replace(/^#/, ''));
  const wrappedJoin = params.get('join');
  if (wrappedJoin && !params.get('pair')) {
    params = new URLSearchParams(wrappedJoin.replace(/^#/, ''));
  }

  const hid = params.get('hid')?.trim() ?? '';
  const code = params.get('pair')?.trim() ?? '';
  const scope = params.get('scope')?.trim() ?? '';
  const keyStr = params.get('k')?.trim() ?? '';
  const rawUrl = params.get('url')?.trim() ?? fallbackOrigin ?? '';

  if (!HID_RE.test(hid) || !code || !scope || !keyStr || !rawUrl) {
    return null;
  }

  const normalizedUrl = normalizeHttpsBaseUrl(rawUrl);
  if (!normalizedUrl) return null;

  try {
    const keyBytes = decodeBase64Url(keyStr);
    if (keyBytes.byteLength !== 32) return null;
    return {
      url: normalizedUrl,
      hid,
      code,
      scope,
      key: keyBytes,
    };
  } catch {
    return null;
  }
}

export function buildPairingUrl(
  pwaBaseUrl: string,
  session: LoadedFamilySession,
  code: string,
): { pairingUrl: string; nativeUrl: string } {
  const hid = session.token.split('.')[0];
  const baseUrl = normalizeHttpsBaseUrl(session.base) ?? session.base.replace(/\/+$/, '');
  const cleanPwaBase = pwaBaseUrl.split('#')[0].split('?')[0];
  const fragment =
    `#url=${encodeURIComponent(baseUrl)}` +
    `&hid=${encodeURIComponent(hid)}` +
    `&pair=${encodeURIComponent(code)}` +
    `&scope=${encodeURIComponent(session.scope)}` +
    `&k=${toBase64Url(session.rawKey)}`;
  return {
    pairingUrl: `${cleanPwaBase}${fragment}`,
    nativeUrl: `muchtoman://join${fragment}`,
  };
}

function randomHexBytes(bytes = 32): string {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return [...buf].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function loadFamilySession(): Promise<LoadedFamilySession | null> {
  const stored = await getMeta<StoredFamilySession | null>('session');
  if (!stored || !stored.token || !Array.isArray(stored.key)) return null;
  const rawKey = new Uint8Array(stored.key);
  if (rawKey.byteLength !== 32) return null;
  const normalized: StoredFamilySession = {
    ...stored,
    member: stored.member || memberId(),
    name: stored.name?.trim() || 'عضو خانواده',
  };
  return {
    ...normalized,
    key: await importKey(rawKey),
    rawKey,
  };
}

export async function createFamilyHousehold(
  baseUrl: string,
  memberName: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LoadedFamilySession> {
  const normalizedBase = normalizeHttpsBaseUrl(baseUrl);
  if (!normalizedBase) {
    throw new Error('نشانی سرور همگام‌سازی باید HTTPS باشد.');
  }
  const hid = randomHexBytes(32);
  const scope = `family:${hid}`;
  const member = memberId();
  const device = memberId();
  const { key, raw } = await generateKey();

  const res = await fetchImpl(`${normalizedBase}/v1/claim?hid=${hid}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      scopes: [scope],
      memberId: member,
      deviceId: device,
    }),
  });
  if (!res.ok) {
    throw new Error(`ساخت خانواده روی سرور ناموفق بود (${res.status}).`);
  }

  const data = (await res.json()) as { secret: string };
  const stored: StoredFamilySession = {
    base: normalizedBase,
    token: `${hid}.${data.secret}`,
    device,
    member,
    name: memberName.trim().slice(0, 32) || 'مدیر خانواده',
    scope,
    key: [...raw],
  };
  await setMeta('session', stored);
  await setMeta('seq', 0);

  const session: LoadedFamilySession = { ...stored, key, rawKey: raw };
  await saveProfile(session, false);
  return session;
}

export async function joinFamilyHousehold(
  pairing: Pairing,
  memberName: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LoadedFamilySession> {
  const baseUrl = normalizeHttpsBaseUrl(pairing.url);
  if (!baseUrl) {
    throw new Error('نشانی سرور دعوت‌کننده نامعتبر است.');
  }
  const member = memberId();
  const device = memberId();

  const res = await fetchImpl(`${baseUrl}/v1/pair`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${pairing.hid}.${'0'.repeat(64)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      code: pairing.code,
      memberId: member,
      deviceId: device,
    }),
  });
  if (!res.ok) {
    throw new Error('کد دعوت معتبر نیست یا منقضی شده است.');
  }

  const data = (await res.json()) as { secret: string };
  const raw = new Uint8Array(pairing.key);
  const stored: StoredFamilySession = {
    base: baseUrl,
    token: `${pairing.hid}.${data.secret}`,
    device,
    member,
    name: memberName.trim().slice(0, 32) || 'عضو خانواده',
    scope: pairing.scope,
    key: [...raw],
  };
  await setMeta('session', stored);
  await setMeta('seq', 0);

  const session: LoadedFamilySession = {
    ...stored,
    key: await importKey(raw),
    rawKey: raw,
  };
  await saveProfile(session, false);
  return session;
}

export async function createFamilyInvite(
  session: LoadedFamilySession,
  pwaBaseUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<FamilyInviteBundle> {
  const res = await fetchImpl(`${session.base}/v1/invite`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ scopes: [session.scope] }),
  });
  if (!res.ok) {
    throw new Error(`ساخت کد دعوت ناموفق بود (${res.status}).`);
  }
  const data = (await res.json()) as { code: string; expiresIn: number };
  const urls = buildPairingUrl(pwaBaseUrl, session, data.code);
  return {
    code: data.code,
    expiresInMs: data.expiresIn,
    ...urls,
  };
}

function isSyncedEntry(value: unknown): value is Entry {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.at === 'number' && typeof row.amountRial === 'number';
}

export async function runFamilySync(session: LoadedFamilySession): Promise<FamilySyncOutcome> {
  const { sent, received } = await syncNow(session);
  const records = await allRecords();
  const profiles = new Map<string, MemberProfile>();
  const decisions = new Map<string, CategoryDecision>();

  for (const record of records) {
    if (!record.value || typeof record.value !== 'object') continue;
    const val = record.value as Record<string, unknown>;
    const kind = record.kind ?? 'legacy';
    if (kind === 'member' && val.kind === 'member' && typeof val.memberId === 'string') {
      profiles.set(val.memberId, record.value as MemberProfile);
    } else if (kind === 'category' && val.kind === 'category' && typeof val.target === 'string') {
      decisions.set(val.target, record.value as CategoryDecision);
    }
  }

  const transactions: Transaction[] = [];
  for (const record of records) {
    const kind = record.kind ?? 'legacy';
    if ((kind !== 'transaction' && kind !== 'legacy') || !isSyncedEntry(record.value)) continue;
    const entry = record.value;
    const ownerId = entry.ownerMemberId || record.ownerMemberId || record.authorMemberId || '';
    const ownerName =
      profiles.get(ownerId)?.name || (ownerId === session.member ? session.name : 'عضو خانواده');
    const overrideCat = decisions.get(record.id);
    const categoryFa = overrideCat?.categoryName || entry.categoryName || 'همگام‌سازی خانواده';

    transactions.push({
      id: `sync_${record.id}`,
      timestamp: entry.at,
      amountToman: Math.round(Math.abs(entry.amountRial) / 10),
      direction: entry.direction === 'in' ? 'CREDIT' : 'DEBIT',
      categoryFa,
      merchant: entry.merchant || ownerName,
      note: entry.note ? `${ownerName} • ${entry.note}` : `همگام‌سازی‌شده از ${ownerName}`,
      necessity: entry.categoryKind === 'income' ? 'SAVINGS' : 'NEED',
    });
  }

  return {
    sent,
    received,
    members: [...profiles.values()],
    transactions: transactions.sort((a, b) => b.timestamp - a.timestamp),
  };
}

export async function publishPwaTransaction(
  session: LoadedFamilySession,
  tx: Transaction,
): Promise<void> {
  const categoryKind = tx.direction === 'CREDIT' ? 'income' : 'expense';
  await save(
    session,
    {
      at: tx.timestamp,
      amountRial: Math.round(Math.abs(tx.amountToman) * 10),
      direction: tx.direction === 'CREDIT' ? 'in' : 'out',
      bank: 'PWA',
      categoryId: tx.categoryFa,
      categoryName: tx.categoryFa,
      categoryKind,
      categoryUpdatedAt: tx.timestamp,
      merchant: tx.merchant,
      note: tx.note ?? '',
    },
    tx.id,
  );
}

export async function disconnectFamilySession(
  revokeRemote = false,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const session = await loadFamilySession();
  if (revokeRemote && session) {
    await fetchImpl(`${session.base}/v1/revoke`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${session.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ device: session.device }),
    }).catch(() => {});
  }
  await setMeta('session', null);
  await setMeta('seq', 0);
}

export function mergeSyncedTransactions(
  existing: readonly Transaction[],
  synced: readonly Transaction[],
): { merged: Transaction[]; addedCount: number } {
  const seen = new Set(existing.map((tx) => tx.id));
  const fresh = synced.filter((tx) => !seen.has(tx.id));
  if (fresh.length === 0) {
    return { merged: [...existing], addedCount: 0 };
  }
  const merged = [...fresh, ...existing].sort((a, b) => b.timestamp - a.timestamp);
  return { merged, addedCount: fresh.length };
}
