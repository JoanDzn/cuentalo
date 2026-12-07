import { describe, it, expect, beforeEach } from 'vitest';
import { isNativeMobileApp, MOBILE_PREVIEW_FRAME_NAME } from '../utils/nativePlatform';

describe('isNativeMobileApp', () => {
  const storage = new Map<string, string>();
  const mockSessionStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => { storage.set(k, v); },
    removeItem: (k: string) => { storage.delete(k); },
    clear: () => { storage.clear(); },
  };

  beforeEach(() => {
    storage.clear();
    (globalThis as any).window = {
      location: { search: '' },
      sessionStorage: mockSessionStorage,
    };
    Object.defineProperty(globalThis, 'navigator', {
      value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0' },
      configurable: true,
    });
  });

  it('returns false in standard web browser', () => {
    expect(isNativeMobileApp()).toBe(false);
  });

  it('detects Capacitor native bridge', () => {
    (globalThis as any).window.Capacitor = { isNativePlatform: () => true };
    expect(isNativeMobileApp()).toBe(true);
    expect(storage.get('cuentalo_native_app')).toBe('1');
  });

  it('detects Android WebView custom User-Agent', () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: { userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/120.0 CuentaloAndroidApp/1.0' },
      configurable: true,
    });
    expect(isNativeMobileApp()).toBe(true);
  });

  it('detects ?app=android query param and persists in sessionStorage', () => {
    (globalThis as any).window.location.search = '?app=android';
    expect(isNativeMobileApp()).toBe(true);
    (globalThis as any).window.location.search = '';
    expect(isNativeMobileApp()).toBe(true);
  });

  it('detects isolated mobile preview iframe via window.name without polluting sessionStorage', () => {
    (globalThis as any).window.name = MOBILE_PREVIEW_FRAME_NAME;
    expect(isNativeMobileApp()).toBe(true);
    expect(storage.get('cuentalo_native_app')).toBeUndefined();
  });
});
