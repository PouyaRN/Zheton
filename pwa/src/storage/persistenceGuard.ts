/**
 * Detects Safari on iOS/iPadOS (including iPadOS desktop-mode UA with touch points).
 * Excludes third-party iOS browsers (Chrome, Firefox, Edge, Opera) that share WebKit
 * but expose distinct tokens.
 */
export function isIosSafari(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  maxTouchPoints: number = typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0,
): boolean {
  if (!userAgent) return false;
  const isIosDevice =
    /iPad|iPhone|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (!isIosDevice) return false;

  const isWebKit = /WebKit/i.test(userAgent);
  const isNonSafariIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(userAgent);
  return isWebKit && !isNonSafariIosBrowser;
}

/** Returns true when the PWA is running in installed Home Screen (standalone) mode. */
export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const displayModeStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navigatorStandalone = Boolean(
    (globalThis.navigator as { standalone?: boolean } | undefined)?.standalone,
  );
  return displayModeStandalone || navigatorStandalone;
}

/** Requests durable origin storage permission to reduce browser eviction risk. */
export async function requestPersistentStorage(): Promise<{
  persisted: boolean;
  supported: boolean;
}> {
  try {
    const storage = globalThis.navigator?.storage;
    if (!storage || typeof storage.persisted !== 'function') {
      return { persisted: false, supported: false };
    }
    const already = await storage.persisted();
    if (already) return { persisted: true, supported: true };
    if (typeof storage.persist !== 'function') {
      return { persisted: false, supported: true };
    }
    const granted = await storage.persist();
    return { persisted: granted, supported: true };
  } catch {
    return { persisted: false, supported: false };
  }
}
