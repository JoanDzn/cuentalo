import { getNativeBridge, isNativeTokenClient } from '../utils/nativePlatform';

export const COOKIE_AUTH_MARKER = '__cookie_auth__';

const clientModeHeaders = (): Record<string, string> =>
  isNativeTokenClient() ? {} : { 'X-Cuentalo-Client': 'web' };

const clearLegacyWebTokens = () => {
  if (isNativeTokenClient()) return;
  try {
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('refresh_token');
  } catch {
    // Ignore storage errors
  }
};

export interface User {
  id: string;
  email: string;
  name: string;
  photoURL?: string;
  picture?: string;
  createdAt: string;
  role?: 'user' | 'ADMIN';
  onboardingCompleted?: boolean;
  tourCompleted?: boolean;
}

const normalizeUser = (raw: any): User => ({
  ...raw,
  id: String(raw.id || raw._id || ''),
  photoURL: raw.photoURL ?? raw.picture ?? '',
  picture: raw.picture ?? raw.photoURL ?? '',
  createdAt: raw.createdAt || new Date().toISOString(),
  onboardingCompleted: raw.onboardingCompleted !== false,
  tourCompleted: raw.tourCompleted !== false,
});

const resolveBaseUrl = () => {
  const configured = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
  if (configured && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured) && typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    return '';
  }
  return configured;
};

const isValidJwtFormat = (token: string | null | undefined): token is string =>
  typeof token === 'string' &&
  token !== 'null' &&
  token !== 'undefined' &&
  token.split('.').length === 3;

const isJwtExpiringSoon = (token: string, bufferSeconds = 60): boolean => {
  try {
    const payloadPart = token.split('.')[1];
    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (typeof payload?.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now() + bufferSeconds * 1000;
  } catch {
    return true;
  }
};

const clearUserCaches = () => {
  try {
    const prefixes = [
      'cuentalo_advisor_',
      'cuentalo_dino_messages_cache_',
      'recurring_applied_',
    ];
    for (const storage of [localStorage, sessionStorage]) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key && prefixes.some((p) => key.startsWith(p))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => storage.removeItem(k));
    }
  } catch {
    // Ignore storage access errors in private mode
  }
};

const syncNativeVault = () => {
  try {
    const bridge = getNativeBridge();
    if (!bridge || typeof bridge.saveSession !== 'function') return;
    const accessToken = localStorage.getItem('jwt_token') || '';
    const refreshToken = localStorage.getItem('refresh_token') || '';
    const userJson = localStorage.getItem('cuentalo_session') || '';
    if (accessToken || refreshToken) {
      bridge.saveSession(accessToken, refreshToken, userJson);
    }
  } catch {
    // Ignore native bridge errors
  }
};

const hydrateFromNativeVault = () => {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    const bridge = getNativeBridge();
    if (!bridge || typeof bridge.getSession !== 'function') return;

    const existingRefresh = localStorage.getItem('refresh_token');
    const existingJwt = localStorage.getItem('jwt_token');
    const existingUser = localStorage.getItem('cuentalo_session');

    const raw = bridge.getSession();
    if (raw) {
      const saved = JSON.parse(raw);
      if (!existingJwt && isValidJwtFormat(saved?.accessToken)) {
        localStorage.setItem('jwt_token', saved.accessToken);
      }
      if (!existingRefresh && typeof saved?.refreshToken === 'string' && saved.refreshToken) {
        localStorage.setItem('refresh_token', saved.refreshToken);
      }
      if (!existingUser && typeof saved?.userJson === 'string' && saved.userJson) {
        localStorage.setItem('cuentalo_session', saved.userJson);
      }
    } else if (existingRefresh || isValidJwtFormat(existingJwt)) {
      // Upgrade path (v1.0 -> v1.1): seed native vault from existing WebView session
      syncNativeVault();
    }
  } catch {
    // Ignore malformed vault snapshot
  }
};

export const authService = {
  listeners: new Set<(user: User | null) => void>(),
  currentUser: null as User | null,
  refreshPromise: null as Promise<string | null> | null,
  storageListenerAttached: false,
  keepAliveAttached: false,

  ensureKeepAlive() {
    if (this.keepAliveAttached || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.keepAliveAttached = true;

    const warmSession = () => {
      hydrateFromNativeVault();
      if (!isNativeTokenClient()) {
        // Migrate legacy web localStorage tokens silently into HttpOnly cookies
        if (localStorage.getItem('refresh_token')) {
          this.refreshAccessToken().catch(() => {});
        }
        return;
      }
      const refreshToken = localStorage.getItem('refresh_token');
      if (!refreshToken) return;
      const token = this.getStoredAccessToken();
      if (!token || isJwtExpiringSoon(token, 600)) {
        this.refreshAccessToken().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') warmSession();
    });
    window.addEventListener('online', warmSession);
  },

  ensureStorageSync() {
    if (this.storageListenerAttached || typeof window === 'undefined') return;
    this.storageListenerAttached = true;
    window.addEventListener('storage', (e) => {
      if (e.key === 'jwt_token' || e.key === 'cuentalo_session' || e.key === null) {
        const storedSession = localStorage.getItem('cuentalo_session');
        if (!isNativeTokenClient()) {
          if (!storedSession) {
            this.currentUser = null;
            this.listeners.forEach((cb) => cb(null));
            window.dispatchEvent(new CustomEvent('cuentalo:logout'));
            return;
          }
          try {
            const parsed = normalizeUser(JSON.parse(storedSession));
            this.currentUser = parsed;
            this.listeners.forEach((cb) => cb(parsed));
          } catch {
            // Ignore malformed storage snapshot
          }
          return;
        }
        const token = this.getStoredAccessToken();
        const refreshToken = localStorage.getItem('refresh_token');
        if (!token && !refreshToken) {
          this.currentUser = null;
          this.listeners.forEach((cb) => cb(null));
          window.dispatchEvent(new CustomEvent('cuentalo:logout'));
          return;
        }
        if (storedSession) {
          try {
            const parsed = normalizeUser(JSON.parse(storedSession));
            this.currentUser = parsed;
            this.listeners.forEach((cb) => cb(parsed));
          } catch {
            // Ignore malformed storage snapshot
          }
        }
      }
    });
  },

  isCookieMode(): boolean {
    return !isNativeTokenClient();
  },

  getAuthHeaders(token?: string | null): Record<string, string> {
    if (!isNativeTokenClient() || !token || token === COOKIE_AUTH_MARKER) {
      return {};
    }
    return { Authorization: `Bearer ${token}` };
  },

  getStoredAccessToken(): string | null {
    hydrateFromNativeVault();
    if (!isNativeTokenClient()) return null;
    const raw = localStorage.getItem('jwt_token');
    return isValidJwtFormat(raw) ? raw : null;
  },

  hasStoredSession(): boolean {
    hydrateFromNativeVault();
    if (!isNativeTokenClient()) {
      return Boolean(localStorage.getItem('cuentalo_session') || localStorage.getItem('refresh_token'));
    }
    return Boolean(this.getStoredAccessToken() || localStorage.getItem('refresh_token'));
  },

  async getValidAccessToken(forceRefresh = false): Promise<string | null> {
    if (!isNativeTokenClient()) {
      // Seamless one-time migration for web users who still have legacy localStorage tokens
      if (localStorage.getItem('refresh_token') || forceRefresh) {
        const refreshed = await this.refreshAccessToken();
        if (refreshed) return refreshed;
      }
      return localStorage.getItem('cuentalo_session') ? COOKIE_AUTH_MARKER : null;
    }

    const token = this.getStoredAccessToken();
    if (!forceRefresh && token && !isJwtExpiringSoon(token, 60)) {
      return token;
    }
    const refreshToken = localStorage.getItem('refresh_token');
    if (refreshToken) {
      const refreshed = await this.refreshAccessToken();
      if (refreshed) return refreshed;
    }
    // If token exists and isn't expired yet (e.g. offline refresh fail), still try it
    if (!forceRefresh && token && !isJwtExpiringSoon(token, 0)) {
      return token;
    }
    return null;
  },

  async signInWithEmail(email: string, password: string): Promise<User> {
    const BASE_URL = resolveBaseUrl();
    const API_URL = `${BASE_URL}/api`;
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...clientModeHeaders() },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json().catch(() => null);
    if (!data) {
      throw new Error(`El servidor respondió con un formato inesperado (${res.status})`);
    }
    if (!res.ok) throw new Error(data.message || 'Error de autenticación');

    if (isNativeTokenClient()) {
      if (data.accessToken) localStorage.setItem('jwt_token', data.accessToken);
      if (data.refreshToken) localStorage.setItem('refresh_token', data.refreshToken);
    } else {
      clearLegacyWebTokens();
    }

    const user = normalizeUser(data.user);
    this.currentUser = user;
    this.notifyListeners(user);
    syncNativeVault();
    return user;
  },

  async signUpWithEmail(email: string, password: string, name: string): Promise<User> {
    const BASE_URL = resolveBaseUrl();
    const API_URL = `${BASE_URL}/api`;
    const res = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...clientModeHeaders() },
      body: JSON.stringify({ email, password, name })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Error al registrar la cuenta');

    if (isNativeTokenClient()) {
      if (data.accessToken) localStorage.setItem('jwt_token', data.accessToken);
      if (data.refreshToken) localStorage.setItem('refresh_token', data.refreshToken);
    } else {
      clearLegacyWebTokens();
    }

    const user = normalizeUser({
      ...data.user,
      onboardingCompleted: data.user?.onboardingCompleted ?? false,
      tourCompleted: data.user?.tourCompleted ?? false,
    });
    this.currentUser = user;
    this.notifyListeners(user);
    syncNativeVault();
    return user;
  },

  async signInWithGoogle(token: string, redirectUri?: string, codeVerifier?: string): Promise<User> {
    const BASE_URL = resolveBaseUrl();
    const API_URL = `${BASE_URL}/api`;
    const res = await fetch(`${API_URL}/auth/google`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...clientModeHeaders() },
      body: JSON.stringify({
        token,
        ...(redirectUri ? { redirectUri } : {}),
        ...(codeVerifier ? { codeVerifier } : {}),
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Error al iniciar sesión con Google');

    if (isNativeTokenClient()) {
      if (data.accessToken) localStorage.setItem('jwt_token', data.accessToken);
      if (data.refreshToken) localStorage.setItem('refresh_token', data.refreshToken);
    } else {
      clearLegacyWebTokens();
    }

    const user = normalizeUser({
      ...data.user,
      onboardingCompleted: data.isNewUser ? false : (data.user?.onboardingCompleted ?? true),
      tourCompleted: data.isNewUser ? false : (data.user?.tourCompleted ?? true),
    });
    this.currentUser = user;
    this.notifyListeners(user);
    syncNativeVault();
    return user;
  },

  async signOut(): Promise<void> {
    const refreshToken = localStorage.getItem('refresh_token');
    if (refreshToken || !isNativeTokenClient()) {
      const BASE_URL = resolveBaseUrl();
      fetch(`${BASE_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...clientModeHeaders() },
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
        keepalive: true,
      }).catch(() => {});
    }

    this.currentUser = null;
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('cuentalo_session');
    try {
      getNativeBridge()?.clearSession?.();
    } catch {
      // Ignore native bridge clear errors
    }
    clearUserCaches();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('cuentalo:logout'));
    }
    this.notifyListeners(null);
  },

  onAuthStateChange(callback: (user: User | null) => void): () => void {
    hydrateFromNativeVault();
    this.ensureStorageSync();
    this.ensureKeepAlive();
    this.listeners.add(callback);
    const token = this.getStoredAccessToken();
    const refreshToken = localStorage.getItem('refresh_token');
    const storedSession = localStorage.getItem('cuentalo_session');

    // Never trust stale in-memory user when tokens/session were cleared (e.g. logout in another tab)
    if (!isNativeTokenClient()) {
      if (!storedSession && !refreshToken) {
        this.currentUser = null;
      } else if (storedSession && !this.currentUser) {
        try {
          this.currentUser = normalizeUser(JSON.parse(storedSession));
        } catch {
          this.currentUser = null;
        }
      }
    } else if (!token && !refreshToken) {
      this.currentUser = null;
      localStorage.removeItem('cuentalo_session');
    } else if (storedSession && !this.currentUser) {
      try {
        this.currentUser = normalizeUser(JSON.parse(storedSession));
      } catch {
        this.currentUser = null;
      }
    }

    callback(this.currentUser);
    return () => { this.listeners.delete(callback); };
  },

  notifyListeners(user: User | null) {
    if (user) {
      localStorage.setItem('cuentalo_session', JSON.stringify(user));
      syncNativeVault();
    } else {
      localStorage.removeItem('cuentalo_session');
    }
    this.listeners.forEach(cb => cb(user));
  },

  async updateUserProfile(updates: Partial<User>): Promise<User> {
    let token = await this.getValidAccessToken();
    if (!token) {
      if (!this.hasStoredSession()) {
        throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
      }
      throw new Error('Sin conexión temporalmente. Tu sesión sigue activa, intenta de nuevo.');
    }

    const BASE_URL = resolveBaseUrl();
    const payload: Record<string, unknown> = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.photoURL !== undefined) payload.photoURL = updates.photoURL;
    if (updates.onboardingCompleted !== undefined) payload.onboardingCompleted = updates.onboardingCompleted;
    if (updates.tourCompleted !== undefined) payload.tourCompleted = updates.tourCompleted;

    let res = await fetch(`${BASE_URL}/api/auth/profile`, {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeaders(token)
      },
      body: JSON.stringify(payload)
    });

    if (res.status === 401) {
      const refreshed = await this.refreshAccessToken();
      if (refreshed) {
        token = refreshed;
        res = await fetch(`${BASE_URL}/api/auth/profile`, {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...this.getAuthHeaders(token)
          },
          body: JSON.stringify(payload)
        });
      }
    }

    if (res.status === 401) {
      if (!this.hasStoredSession()) {
        throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
      }
      throw new Error('No pudimos validar tu sesión por conexión. Intenta nuevamente.');
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Error al actualizar perfil');
    }

    const updatedUser = normalizeUser({ ...this.currentUser, ...(await res.json()) });
    this.currentUser = updatedUser;
    this.notifyListeners(updatedUser);
    return updatedUser;
  },

  async refreshUser(): Promise<User | null> {
    let token = await this.getValidAccessToken();
    if (!token) return null;

    const API_URL = resolveBaseUrl() + '/api';

    try {
      let res = await fetch(`${API_URL}/auth/me`, {
        credentials: 'include',
        headers: this.getAuthHeaders(token)
      });

      if (res.status === 401) {
        const refreshed = await this.refreshAccessToken();
        if (refreshed) {
          token = refreshed;
          res = await fetch(`${API_URL}/auth/me`, {
            credentials: 'include',
            headers: this.getAuthHeaders(token)
          });
        }
      }

      if (res.ok) {
        const data = await res.json();
        const user = normalizeUser(data);
        this.currentUser = user;
        this.notifyListeners(user);
        return user;
      }
    } catch (e) {
      console.error("Failed to refresh user:", e);
    }
    return this.currentUser;
  },

  async requestPasswordReset(email: string): Promise<void> {
    const BASE_URL = resolveBaseUrl();
    const res = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Error al solicitar el enlace');
  },

  async resetPassword(token: string, password: string): Promise<void> {
    const BASE_URL = resolveBaseUrl();
    const res = await fetch(`${BASE_URL}/api/auth/reset-password/${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Error al restablecer la contraseña');
  },

  async refreshAccessToken(): Promise<string | null> {
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      const nativeMode = isNativeTokenClient();
      const refreshToken = localStorage.getItem('refresh_token');
      if (nativeMode && !refreshToken) return null;
      if (!nativeMode && !refreshToken && !localStorage.getItem('cuentalo_session')) return null;

      const BASE_URL = resolveBaseUrl();
      try {
        const res = await fetch(`${BASE_URL}/api/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...clientModeHeaders() },
          body: JSON.stringify(refreshToken ? { refreshToken } : {})
        });

        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (!nativeMode) {
            clearLegacyWebTokens();
            return COOKIE_AUTH_MARKER;
          }
          if (isValidJwtFormat(data.accessToken)) {
            localStorage.setItem('jwt_token', data.accessToken);
            if (data.refreshToken) {
              localStorage.setItem('refresh_token', data.refreshToken);
            }
            syncNativeVault();
            return data.accessToken;
          }
          return null;
        }

        // Only sign out when the server explicitly rejects the refresh token (401/403), not on transient 5xx
        if (res.status === 401 || res.status === 403) {
          if (nativeMode) {
            const latestRefresh = localStorage.getItem('refresh_token');
            const latestJwt = this.getStoredAccessToken();
            if (latestRefresh && latestRefresh !== refreshToken && latestJwt && !isJwtExpiringSoon(latestJwt, 15)) {
              return latestJwt;
            }
          }
          console.warn("Refresh token rejected, logging out");
          await this.signOut();
        }
        return null;
      } catch (e) {
        console.error("Error refreshing token:", e);
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }
};
