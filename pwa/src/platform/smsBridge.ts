export const MAX_SMS_LENGTH = 4000;

export interface ExtractedSmsPayload {
  rawSms: string;
  sender?: string;
}

export type ClipboardReadResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'unsupported' | 'denied' | 'empty' };

const SMS_QUERY_KEYS = ['sms', 'text', 'body', 'sender', 'from', 'title'] as const;

function sanitizeSmsText(raw: string | null): string {
  if (!raw) return '';
  return raw.replace(/\u0000/g, '').trim().slice(0, MAX_SMS_LENGTH);
}

/**
 * Extracts an incoming bank SMS passed via Apple Shortcuts (`?sms=...`) or Web Share Target (`?text=...`).
 */
export function extractSmsFromLocation(search: string): ExtractedSmsPayload | null {
  if (!search) return null;
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const candidate = params.get('sms') ?? params.get('text') ?? params.get('body');
  const rawSms = sanitizeSmsText(candidate);
  if (!rawSms) return null;

  const senderRaw = sanitizeSmsText(params.get('sender') ?? params.get('from'));
  return senderRaw ? { rawSms, sender: senderRaw.slice(0, 120) } : { rawSms };
}

/**
 * Returns a relative URL with sensitive SMS query parameters stripped while preserving other params and hash.
 */
export function buildCleanUrlWithoutSms(pathname: string, search: string, hash: string): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  for (const key of SMS_QUERY_KEYS) {
    params.delete(key);
  }
  const cleanSearch = params.toString();
  const basePath = pathname || '/';
  return `${basePath}${cleanSearch ? `?${cleanSearch}` : ''}${hash || ''}`;
}

/**
 * Consumes SMS parameters from `window.location.search` and scrubs the URL in history immediately.
 */
export function consumeSmsFromWindow(): ExtractedSmsPayload | null {
  if (typeof window === 'undefined') return null;
  const extracted = extractSmsFromLocation(window.location.search);
  if (!extracted) return null;

  const cleanUrl = buildCleanUrlWithoutSms(
    window.location.pathname,
    window.location.search,
    window.location.hash,
  );
  try {
    window.history.replaceState(null, '', cleanUrl);
  } catch {
    // Some embedded sandboxes restrict replaceState.
  }
  return extracted;
}

/**
 * Builds the base URL prefix used inside Apple Shortcuts ("Open URLs") automation.
 */
export function buildShortcutUrlTemplate(origin: string, pathname: string): string {
  const normalizedOrigin = origin.replace(/\/+$/, '');
  const normalizedPath = pathname ? (pathname.startsWith('/') ? pathname : `/${pathname}`) : '/';
  return `${normalizedOrigin}${normalizedPath}?sms=`;
}

/**
 * Reads clipboard text cleanly with structured error differentiation for iOS Safari prompts.
 */
export async function readSmsFromClipboard(): Promise<ClipboardReadResult> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
    return { ok: false, reason: 'unsupported' };
  }
  try {
    const raw = await navigator.clipboard.readText();
    const cleaned = sanitizeSmsText(raw);
    if (!cleaned) {
      return { ok: false, reason: 'empty' };
    }
    return { ok: true, text: cleaned };
  } catch {
    return { ok: false, reason: 'denied' };
  }
}

function legacyCopyText(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

/**
 * Copies text via Async Clipboard API and falls back to hidden readonly textarea if unavailable.
 */
export async function copyTextWithFallback(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return legacyCopyText(text);
    }
  }
  return legacyCopyText(text);
}
