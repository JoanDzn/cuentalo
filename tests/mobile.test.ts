import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  isNativeMobileApp,
  isNativeTokenClient,
  hasNativeGoogleAuthBridge,
  isMobilePreviewFrame,
  MOBILE_PREVIEW_FRAME_NAME,
} from '../utils/nativePlatform';
import { authService, COOKIE_AUTH_MARKER } from '../services/authService';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      get length() { return map.size; },
      key: (i: number) => Array.from(map.keys())[i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, String(v)); },
      removeItem: (k: string) => { map.delete(k); },
      clear: () => { map.clear(); },
    },
  };
}

describe('isNativeMobileApp & native bridge helpers', () => {
  let sessionMem: ReturnType<typeof createMemoryStorage>;
  let localMem: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    sessionMem = createMemoryStorage();
    localMem = createMemoryStorage();
    (globalThis as any).localStorage = localMem.storage;
    (globalThis as any).sessionStorage = sessionMem.storage;
    (globalThis as any).window = {
      name: '',
      location: { search: '', hostname: 'cuentalo.vercel.app' },
      sessionStorage: sessionMem.storage,
      localStorage: localMem.storage,
      addEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    };
    Object.defineProperty(globalThis, 'navigator', {
      value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0' },
      configurable: true,
    });
  });

  it('returns false in standard web browser', () => {
    expect(isNativeMobileApp()).toBe(false);
    expect(hasNativeGoogleAuthBridge()).toBe(false);
    expect(isMobilePreviewFrame()).toBe(false);
  });

  it('detects Capacitor native bridge', () => {
    (globalThis as any).window.Capacitor = { isNativePlatform: () => true };
    expect(isNativeMobileApp()).toBe(true);
    expect(sessionMem.map.get('cuentalo_native_app')).toBe('1');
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
    expect(isMobilePreviewFrame()).toBe(true);
    expect(sessionMem.map.get('cuentalo_native_app')).toBeUndefined();
  });

  it('detects Android native Google OAuth bridge when exposed by MainActivity', () => {
    (globalThis as any).window.CuentaloNative = {
      openGoogleAuth: () => true,
      consumePendingGoogleAuth: () => '',
    };
    expect(hasNativeGoogleAuthBridge()).toBe(true);
  });

  it('hydrates localStorage session from Android native vault when WebView storage was cleared', () => {
    const sampleJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IjEiLCJleHAiOjQ5OTk5OTk5OTl9.sig';
    const sampleUser = JSON.stringify({ id: '1', email: 'test@cuentalo.app', name: 'Joan' });
    (globalThis as any).window.CuentaloNative = {
      getSession: () => JSON.stringify({
        accessToken: sampleJwt,
        refreshToken: 'refresh-abc-123',
        userJson: sampleUser,
      }),
    };

    expect(authService.hasStoredSession()).toBe(true);
    expect(localMem.map.get('jwt_token')).toBe(sampleJwt);
    expect(localMem.map.get('refresh_token')).toBe('refresh-abc-123');
    expect(localMem.map.get('cuentalo_session')).toBe(sampleUser);
  });

  it('keeps stored session alive when refresh fails due to offline/5xx network error', async () => {
    localMem.map.set('refresh_token', 'valid-refresh-token');
    localMem.map.set('cuentalo_session', JSON.stringify({ id: '1', email: 'a@b.com', name: 'Joan' }));

    const fetchMock = vi.fn().mockRejectedValue(new Error('Network offline'));
    (globalThis as any).fetch = fetchMock;

    const result = await authService.refreshAccessToken();
    expect(result).toBeNull();
    expect(localMem.map.get('refresh_token')).toBe('valid-refresh-token');
    expect(localMem.map.get('cuentalo_session')).toBeTruthy();
  });

  it('uses HttpOnly cookie mode on web and never stores tokens in localStorage', async () => {
    expect(isNativeTokenClient()).toBe(false);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        user: { id: 'u1', email: 'web@cuentalo.app', name: 'Web User' },
      }),
    });
    (globalThis as any).fetch = fetchMock;

    const user = await authService.signInWithEmail('web@cuentalo.app', 'secret123');
    expect(user.email).toBe('web@cuentalo.app');
    expect(localMem.map.get('jwt_token')).toBeUndefined();
    expect(localMem.map.get('refresh_token')).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/auth/login'),
      expect.objectContaining({
        credentials: 'include',
        headers: expect.objectContaining({ 'X-Cuentalo-Client': 'web' }),
      })
    );
    expect(await authService.getValidAccessToken()).toBe(COOKIE_AUTH_MARKER);
    expect(authService.getAuthHeaders(COOKIE_AUTH_MARKER)).toEqual({});
  });

  it('keeps native Bearer + vault contract intact inside Android APK', async () => {
    const saveSession = vi.fn();
    (globalThis as any).window.CuentaloNative = { saveSession };
    expect(isNativeTokenClient()).toBe(true);

    const sampleJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IjEiLCJleHAiOjQ5OTk5OTk5OTl9.sig';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        accessToken: sampleJwt,
        refreshToken: 'apk-refresh-1',
        user: { id: 'u2', email: 'apk@cuentalo.app', name: 'APK User' },
      }),
    });
    (globalThis as any).fetch = fetchMock;

    await authService.signInWithEmail('apk@cuentalo.app', 'secret123');
    expect(localMem.map.get('jwt_token')).toBe(sampleJwt);
    expect(localMem.map.get('refresh_token')).toBe('apk-refresh-1');
    expect(saveSession).toHaveBeenCalledWith(sampleJwt, 'apk-refresh-1', expect.any(String));
    expect(authService.getAuthHeaders(sampleJwt)).toEqual({ Authorization: `Bearer ${sampleJwt}` });
  });

  it('migrates legacy web localStorage refresh token into HttpOnly cookie on refresh', async () => {
    localMem.map.set('jwt_token', 'old.jwt.token');
    localMem.map.set('refresh_token', 'legacy-web-refresh');
    localMem.map.set('cuentalo_session', JSON.stringify({ id: '1', email: 'a@b.com', name: 'Joan' }));

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    });
    (globalThis as any).fetch = fetchMock;

    const result = await authService.refreshAccessToken();
    expect(result).toBe(COOKIE_AUTH_MARKER);
    expect(localMem.map.get('jwt_token')).toBeUndefined();
    expect(localMem.map.get('refresh_token')).toBeUndefined();
  });
});
