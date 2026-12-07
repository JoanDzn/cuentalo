/**
 * Detects whether the frontend is running inside the native Android (Capacitor) wrapper.
 * Persists detection in sessionStorage across internal OAuth/router redirects.
 */
const NATIVE_SESSION_KEY = 'cuentalo_native_app';
export const MOBILE_PREVIEW_FRAME_NAME = 'cuentalo_mobile_preview';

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
