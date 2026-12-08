import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IosInstallBanner } from '../src/components/IosInstallBanner';
import {
  hydrateDurableState,
  INITIAL_STATE,
  savePersistedState,
} from '../src/services/storageService';
import * as idbStateStore from '../src/storage/idbStateStore';
import { isIosSafari } from '../src/storage/persistenceGuard';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('Phase 1 — Safari iOS Detection, Durable Storage & Install Banner', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('detects Safari on iPhone and iPadOS accurately while excluding non-Safari iOS browsers', () => {
    const iphoneSafari =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
    const ipadDesktopMode =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
    const iosChrome =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
    const androidChrome =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    const windowsChrome =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

    expect(isIosSafari(iphoneSafari, 5)).toBe(true);
    expect(isIosSafari(ipadDesktopMode, 5)).toBe(true);
    expect(isIosSafari(ipadDesktopMode, 0)).toBe(false);
    expect(isIosSafari(iosChrome, 5)).toBe(false);
    expect(isIosSafari(androidChrome, 5)).toBe(false);
    expect(isIosSafari(windowsChrome, 0)).toBe(false);
  });

  it('keeps localStorage authoritative on hydrateDurableState and does not throw without indexedDB/OPFS', async () => {
    const mem = createMemoryStorage();
    vi.stubGlobal('localStorage', mem);

    // Empty localStorage and absent IDB/OPFS -> returns null cleanly
    expect(await hydrateDurableState()).toBeNull();

    // Seeded localStorage state -> writes meta & returns null (never overwrites)
    savePersistedState({ ...INITIAL_STATE, hasSeenOnboarding: true, privacyMode: true });
    expect(mem.getItem('zheton_state_v2')).toBeTruthy();
    expect(mem.getItem('zheton_state_meta_v2')).toBeTruthy();
    expect(await hydrateDurableState()).toBeNull();

    // Directly seeded localStorage without meta -> remains authoritative (returns null)
    mem.clear();
    mem.setItem('zheton_state_v2', JSON.stringify({ ...INITIAL_STATE, hasSeenOnboarding: true }));
    expect(await hydrateDurableState()).toBeNull();

    // Evicted localStorage + valid IDB snapshot -> recovers durable state back into localStorage
    mem.clear();
    vi.spyOn(idbStateStore, 'readIdbState').mockResolvedValueOnce({
      savedAt: 1765000000000,
      version: 1,
      state: { ...INITIAL_STATE, hasSeenOnboarding: true, themeMode: 'dark' },
    });
    const recovered = await hydrateDurableState();
    expect(recovered).not.toBeNull();
    expect(recovered?.hasSeenOnboarding).toBe(true);
    expect(recovered?.themeMode).toBe('dark');
    expect(JSON.parse(mem.getItem('zheton_state_v2')!).themeMode).toBe('dark');
  });

  it('renders IosInstallBanner cleanly with offline SVG icons, RTL labels, and zero emojis', () => {
    const html = renderToStaticMarkup(React.createElement(IosInstallBanner, { forceVisible: true }));
    expect(html).toContain('data-testid="ios-install-banner"');
    expect(html).toContain('aria-label="راهنمای نصب در آیفون"');
    expect(html).toContain('aria-label="بستن راهنمای نصب"');
    expect(html).toContain('data-icon="verified_user"');
    expect(html).toContain('data-icon="close"');
    expect(html).toContain('Add to Home Screen');
    expect(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(html)).toBe(false);
  });
});
