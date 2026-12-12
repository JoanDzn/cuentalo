/**
 * Detects whether the frontend is running inside the native Android (Capacitor) wrapper
 * or the dedicated /mobile preview frame, and exposes typed access to Android's native bridge.
 */
const NATIVE_SESSION_KEY = 'cuentalo_native_app';
export const MOBILE_PREVIEW_FRAME_NAME = 'cuentalo_mobile_preview';

export interface CuentaloNativeBridge {
  reloadApp?: () => void;
  openGoogleAuth?: (url: string) => boolean;
  consumePendingGoogleAuth?: () => string;
  saveSession?: (accessToken: string, refreshToken: string, userJson: string) => void;
  getSession?: () => string;
  clearSession?: () => void;
}

export function getNativeBridge(): CuentaloNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as any).CuentaloNative;
  return bridge && typeof bridge === 'object' ? (bridge as CuentaloNativeBridge) : null;
}

export function hasNativeGoogleAuthBridge(): boolean {
  return typeof getNativeBridge()?.openGoogleAuth === 'function';
}

export function isNativeTokenClient(): boolean {
  if (typeof window === 'undefined') return false;
  if (isMobilePreviewFrame()) return false;
  if (getNativeBridge()) return true;
  try {
    const cap = (window as any).Capacitor;
    if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
      return true;
    }
    if (typeof navigator !== 'undefined' && /CuentaloAndroidApp/i.test(navigator.userAgent || '')) {
      return true;
    }
  } catch {
    // Ignore restricted environment access
  }
  return false;
}

export function isMobilePreviewFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.name === MOBILE_PREVIEW_FRAME_NAME;
  } catch {
    return false;
  }
}

export function isNativeMobileApp(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    // Dedicated phone preview iframe: keep mobile mode strictly isolated to the frame
    // without writing to shared sessionStorage (which would affect the parent desktop tab).
    if (window.name === MOBILE_PREVIEW_FRAME_NAME) {
      return true;
    }

    const cap = (window as any).Capacitor;
    if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
      window.sessionStorage.setItem(NATIVE_SESSION_KEY, '1');
      return true;
    }

    if (typeof navigator !== 'undefined' && /CuentaloAndroidApp/i.test(navigator.userAgent || '')) {
      window.sessionStorage.setItem(NATIVE_SESSION_KEY, '1');
      return true;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('app') === 'android' || params.get('platform') === 'android') {
      window.sessionStorage.setItem(NATIVE_SESSION_KEY, '1');
      return true;
    }

    return window.sessionStorage.getItem(NATIVE_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}
