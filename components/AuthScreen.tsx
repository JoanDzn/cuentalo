import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Eye,
  EyeOff,
  Check,
} from 'lucide-react';
import { authService } from '../services/authService';
import { useGoogleLogin } from '@react-oauth/google';
import {
  getNativeBridge,
  hasNativeGoogleAuthBridge,
  isMobilePreviewFrame,
  isNativeMobileApp,
} from '../utils/nativePlatform';
import CuentaloLogo from './CuentaloLogo';

const ROTATING_CURRENCIES = ['bolívares', 'dólares', 'USDT', 'euros'];
const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const GOOGLE_PKCE_KEY = 'cuentalo_google_pkce';
const GOOGLE_PKCE_TTL_MS = 10 * 60 * 1000;

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createPkcePair(): Promise<{ verifier: string; challenge: string; state: string }> {
  const verifierBytes = new Uint8Array(48);
  const stateBytes = new Uint8Array(16);
  crypto.getRandomValues(verifierBytes);
  crypto.getRandomValues(stateBytes);
  const verifier = toBase64Url(verifierBytes);
  const state = `android.${toBase64Url(stateBytes)}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = toBase64Url(new Uint8Array(digest));
  return { verifier, challenge, state };
}

const AuthScreen: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isNativeApp = isNativeMobileApp();
  const hasNativeGoogleBridge = hasNativeGoogleAuthBridge();
  const isPreviewFrame = isMobilePreviewFrame();
  const canUseGoogleAuth = !isNativeApp || hasNativeGoogleBridge || isPreviewFrame;
  const reduceMotion = useReducedMotion();
  const [currencyIndex, setCurrencyIndex] = useState(0);
  const [androidHandoffUrl, setAndroidHandoffUrl] = useState<string | null>(null);

  useEffect(() => {
    if (reduceMotion) return;
    const id = setInterval(() => setCurrencyIndex((i) => (i + 1) % ROTATING_CURRENCIES.length), 2400);
    return () => clearInterval(id);
  }, [reduceMotion]);
  const [isLogin, setIsLogin] = useState(() => location.state?.mode !== 'signup');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (location.state?.mode === 'signup') {
      setIsLogin(false);
    } else if (location.state?.mode === 'login') {
      setIsLogin(true);
    }
  }, [location.state]);

  useEffect(() => {
    document.documentElement.classList.add('dark');
    document.title = isLogin ? 'Cuéntalo | Iniciar sesión' : 'Cuéntalo | Crear cuenta';
    return () => {
      if (localStorage.getItem('cuentalo_theme') === 'light') {
        document.documentElement.classList.remove('dark');
      }
    };
  }, [isLogin]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const switchMode = (nextIsLogin: boolean) => {
    if (nextIsLogin === isLogin) return;
    setIsLogin(nextIsLogin);
    setError('');
    setPassword('');
    setShowPassword(false);
    if (nextIsLogin) {
      setAcceptedTerms(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (isLogin) {
        await authService.signInWithEmail(email.trim(), password);
        navigate('/dashboard');
      } else {
        if (!name.trim()) {
          setError('Escribe tu nombre para crear la cuenta.');
          setLoading(false);
          return;
        }
        if (!acceptedTerms) {
          setError('Debes aceptar los Términos y Condiciones y la Política de Privacidad.');
          setLoading(false);
          return;
        }
        await authService.signUpWithEmail(email.trim(), password, name.trim());
        navigate('/dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'No pudimos autenticar tu cuenta. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCode = async (
    code: string,
    redirectUri = window.location.origin + '/auth',
    codeVerifier?: string
  ) => {
    setError('');
    setLoading(true);
    try {
      await authService.signInWithGoogle(code, redirectUri, codeVerifier);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'No se pudo completar el acceso con Google.');
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = useGoogleLogin({
    flow: 'auth-code',
    ux_mode: 'redirect',
    redirect_uri: window.location.origin + '/auth',
  });

  const loginWithGooglePopup = useGoogleLogin({
    flow: 'auth-code',
    ux_mode: 'popup',
    onSuccess: (codeResponse) => {
      if (codeResponse?.code) {
        handleGoogleCode(codeResponse.code, 'postmessage');
      } else {
        setError('No se recibió respuesta válida de Google.');
      }
    },
    onError: () => {
      setError('No se pudo completar el inicio de sesión con Google.');
    },
  });

  const startNativeGoogleAuth = async () => {
    const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
    if (!clientId) {
      setError('El acceso con Google no está configurado en este entorno.');
      return;
    }

    try {
      setError('');
      const { verifier, challenge, state } = await createPkcePair();
      localStorage.setItem(
        GOOGLE_PKCE_KEY,
        JSON.stringify({ state, verifier, createdAt: Date.now() })
      );

      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: window.location.origin + '/auth',
        response_type: 'code',
        scope: 'openid email profile',
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
      });

      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
      const opened = getNativeBridge()?.openGoogleAuth?.(authUrl);
      if (!opened) {
        localStorage.removeItem(GOOGLE_PKCE_KEY);
        setError('No se pudo abrir el navegador seguro de Google en este dispositivo.');
      }
    } catch {
      localStorage.removeItem(GOOGLE_PKCE_KEY);
      setError('No se pudo iniciar la autenticación segura con Google.');
    }
  };

  const handleGoogleClick = () => {
    if (hasNativeGoogleBridge) {
      startNativeGoogleAuth();
      return;
    }
    if (isPreviewFrame) {
      setError('');
      loginWithGooglePopup();
      return;
    }
    if (isNativeApp) {
      setError('Actualiza a la última versión del APK para iniciar sesión con Google, o usa tu correo y contraseña.');
      return;
    }
    const host = window.location.hostname;
    const isPrivateLanIp = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
    if (isPrivateLanIp) {
      setError('Google no permite iniciar sesión desde una IP local de Wi-Fi. Usa tu correo y contraseña aquí, o abre desde localhost / tu dominio HTTPS.');
      return;
    }
    setError('');
    loginWithGoogle();
  };

  // Receive OAuth callback returned from Chrome Custom Tabs via cuentalo://auth deep link
  useEffect(() => {
    if (!hasNativeGoogleBridge) return;

    const processNativeCallback = () => {
      const raw = getNativeBridge()?.consumePendingGoogleAuth?.();
      if (!raw) return;

      let payload: { code?: string; state?: string; error?: string } = {};
      try {
        payload = JSON.parse(raw);
      } catch {
        setError('Respuesta de Google inválida.');
        return;
      }

      const storedRaw = localStorage.getItem(GOOGLE_PKCE_KEY);
      localStorage.removeItem(GOOGLE_PKCE_KEY);

      if (payload.error) {
        setError('Inicio de sesión con Google cancelado.');
        return;
      }

      let stored: { state?: string; verifier?: string; createdAt?: number } | null = null;
      try {
        stored = storedRaw ? JSON.parse(storedRaw) : null;
      } catch {
        stored = null;
      }

      const isExpired = !stored?.createdAt || Date.now() - stored.createdAt > GOOGLE_PKCE_TTL_MS;
      if (!payload.code || !stored?.state || !stored?.verifier || isExpired || payload.state !== stored.state) {
        setError('La verificación de seguridad con Google expiró o no coincide. Intenta nuevamente.');
        return;
      }

      handleGoogleCode(payload.code, window.location.origin + '/auth', stored.verifier);
    };

    processNativeCallback();
    window.addEventListener('cuentalo:native-google-auth', processNativeCallback);
    return () => window.removeEventListener('cuentalo:native-google-auth', processNativeCallback);
  }, [hasNativeGoogleBridge]);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const code = query.get('code');
    const state = query.get('state') || '';
    const oauthError = query.get('error');

    // Chrome Custom Tab returning from Google OAuth for the Android APK: hand off to cuentalo://auth
    if (!isNativeApp && state.startsWith('android.') && (code || oauthError)) {
      const deepLinkParams = new URLSearchParams({ state });
      if (code) deepLinkParams.set('code', code);
      if (oauthError) deepLinkParams.set('error', oauthError);
      const deepLink = `cuentalo://auth?${deepLinkParams.toString()}`;

      window.history.replaceState({}, document.title, window.location.pathname);
      setAndroidHandoffUrl(deepLink);
      window.location.href = deepLink;
      return;
    }

    if (code && !loading) {
      const hasRun = window.sessionStorage.getItem('google_auth_running');
      if (hasRun) return;

      window.sessionStorage.setItem('google_auth_running', 'true');
      window.history.replaceState({}, document.title, window.location.pathname);

      handleGoogleCode(code).finally(() => {
        window.sessionStorage.removeItem('google_auth_running');
      });
    }
  }, [location.search]);

  if (androidHandoffUrl) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] text-white font-sans flex items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-[28px] bg-[#161619] border border-white/[0.1] p-7 text-center">
          <div className="flex justify-center mb-4">
            <CuentaloLogo className="w-9 h-9 text-white" />
          </div>
          <h1 className="font-display text-xl font-bold text-white">Volviendo a Cuéntalo</h1>
          <p className="mt-2 text-sm text-neutral-400 leading-relaxed">
            Si la aplicación no se abrió automáticamente, toca el botón para completar tu acceso.
          </p>
          <a
            href={androidHandoffUrl}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-sm transition-colors"
          >
            <span>Abrir Cuéntalo</span>
            <ArrowRight size={16} />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${
        isNativeApp ? 'h-[100dvh] overflow-y-auto overscroll-contain' : 'min-h-screen'
      } bg-[#0B0B0D] text-white font-sans selection:bg-white selection:text-neutral-950 grid grid-cols-1 lg:grid-cols-12`}
    >
      {/* ===================== LEFT BRAND PANEL (CENTERED MINIMALIST DESKTOP) ===================== */}
      <aside className="hidden lg:flex lg:col-span-5 relative bg-[#0E0E11] border-r border-white/[0.06] p-12 xl:p-14 flex-col justify-between overflow-hidden">
        {/* Top Bar */}
        <div className="relative z-10 flex items-center justify-between w-full">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Inicio</span>
          </button>

          <span className="text-xs text-neutral-500 tabular-nums">Bs · USD · USDT</span>
        </div>

        {/* Centered Editorial Brand Composition */}
        <div className="relative z-10 my-auto flex flex-col items-center text-center max-w-sm mx-auto">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Ir al inicio de Cuéntalo"
            className="mb-7 inline-flex items-center justify-center transition-transform duration-200 hover:scale-105"
          >
            <CuentaloLogo className="w-10 h-10 text-white" />
          </button>

          <h1 className="font-display text-3xl xl:text-4xl font-bold tracking-[-0.03em] leading-[1.14] text-white">
            Tu dinero claro,
            <span className="mt-1 flex items-baseline justify-center gap-2">
              <span>en</span>
              <span className="inline-block overflow-hidden align-bottom">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={ROTATING_CURRENCIES[currencyIndex]}
                    initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.28, ease: EASE_OUT }}
                    className="inline-block text-neutral-300"
                  >
                    {ROTATING_CURRENCIES[currencyIndex]}.
                  </motion.span>
                </AnimatePresence>
              </span>
            </span>
          </h1>

          <p className="mt-4 text-sm text-neutral-400 leading-relaxed max-w-[30ch]">
            Voz, recibos y cuentas en un mismo lugar.
          </p>
        </div>

        {/* Quiet Centered Footer */}
        <div className="relative z-10 flex items-center justify-center text-xs text-neutral-500">
          <span>© 2026 Cuéntalo</span>
        </div>
      </aside>

      {/* ===================== RIGHT AUTH PANEL (DESKTOP + MOBILE) ===================== */}
      <main
        className={`lg:col-span-7 flex flex-col justify-between px-4 sm:px-8 py-5 sm:py-8 ${
          isNativeApp ? 'min-h-full' : 'min-h-screen'
        } bg-[#0B0B0D]`}
      >
        {/* Mobile Top Header */}
        <div className="flex lg:hidden items-center justify-between w-full max-w-[420px] mx-auto">
          <button
            type="button"
            onClick={() => !isNativeApp && navigate('/')}
            className="inline-flex items-center gap-2"
          >
            <CuentaloLogo className="w-6 h-6 text-white" />
            <span className="font-display text-lg font-bold tracking-tight lowercase text-white">
              cuentalo
            </span>
          </button>

          {!isNativeApp && (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Inicio</span>
            </button>
          )}
        </div>

        {/* Auth Form Container (clean surface, smooth animated resize between Login <-> Register) */}
        <div className="w-full max-w-[400px] mx-auto my-auto py-8">
          <motion.section
            id="auth-modal-card"
            aria-label={isLogin ? 'Iniciar sesión' : 'Crear cuenta'}
            layout={!reduceMotion}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            className="w-full"
          >
            {/* Heading (smooth crossfade) */}
            <div className="mb-6">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={isLogin ? 'heading-login' : 'heading-signup'}
                  initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                >
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                    {isLogin ? 'Iniciar sesión' : 'Crear cuenta'}
                  </h2>
                  <p className="text-sm text-neutral-400 mt-1">
                    {isLogin
                      ? (canUseGoogleAuth
                        ? 'Accede a tu cuenta con Google o correo electrónico.'
                        : 'Accede a tu cuenta con tu correo electrónico y contraseña.')
                      : 'Gratis y listo en segundos. Empieza configurando tu perfil.'}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Mode Segmented Switcher with smooth sliding pill */}
            <div
              role="tablist"
              aria-label="Modo de acceso"
              className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#161619] border border-white/[0.08] mb-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={isLogin}
                onClick={() => switchMode(true)}
                className={`relative py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  isLogin ? 'text-neutral-950' : 'text-neutral-400 hover:text-white'
                }`}
              >
                {isLogin && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    transition={{ duration: reduceMotion ? 0 : 0.24, ease: EASE_OUT }}
                    className="absolute inset-0 rounded-xl bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">Iniciar sesión</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!isLogin}
                onClick={() => switchMode(false)}
                className={`relative py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  !isLogin ? 'text-neutral-950' : 'text-neutral-400 hover:text-white'
                }`}
              >
                {!isLogin && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    transition={{ duration: reduceMotion ? 0 : 0.24, ease: EASE_OUT }}
                    className="absolute inset-0 rounded-xl bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">Crear cuenta</span>
              </button>
            </div>

            {/* Google OAuth Button (Web, /mobile popup, and APK v1.1+ via Chrome Custom Tabs + PKCE) */}
            {canUseGoogleAuth && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleClick}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl bg-[#161619] hover:bg-[#1E1E22] border border-white/[0.1] hover:border-white/[0.2] text-white text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      fill="#EA4335"
                    />
                  </svg>
                  <span>{isLogin ? 'Continuar con Google' : 'Registrarse con Google'}</span>
                </button>

                <div className="flex items-center gap-3 my-5">
                  <div className="h-px bg-white/[0.08] flex-1" />
                  <span className="text-xs text-neutral-400 font-medium">o con tu correo</span>
                  <div className="h-px bg-white/[0.08] flex-1" />
                </div>
              </>
            )}

            {/* Error Banner */}
            {error && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2.5"
              >
                <AlertCircle size={17} className="text-rose-400 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm text-rose-300 leading-snug">{error}</p>
              </div>
            )}

            {/* Auth Form with fluid height animation */}
            <form onSubmit={handleSubmit}>
              <AnimatePresence initial={false}>
                {!isLogin && (
                  <motion.div
                    key="field-name"
                    initial={reduceMotion ? false : { opacity: 0, height: 0, marginBottom: 0 }}
                    animate={{ opacity: 1, height: 'auto', marginBottom: 16 }}
                    exit={reduceMotion ? undefined : { opacity: 0, height: 0, marginBottom: 0 }}
                    transition={{ duration: 0.24, ease: EASE_OUT }}
                    className="overflow-hidden"
                  >
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-medium text-neutral-400 mb-1.5 px-0.5"
                    >
                      Nombre completo
                    </label>
                    <div className="relative">
                      <User
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                      />
                      <input
                        id="auth-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        autoComplete="name"
                        enterKeyHint="next"
                        maxLength={80}
                        placeholder="Ej: María Pérez"
                        required
                        className="w-full h-12 pl-10 pr-4 rounded-2xl bg-[#161619] border border-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:border-white/40 text-base sm:text-sm text-white caret-white placeholder:text-neutral-400 transition-colors"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <motion.div layout={!reduceMotion} transition={{ duration: 0.24, ease: EASE_OUT }} className="mb-4">
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-neutral-400 mb-1.5 px-0.5"
                >
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                  />
                  <input
                    id="auth-email"
                    type="email"
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    placeholder="tu@correo.com"
                    required
                    className="w-full h-12 pl-10 pr-4 rounded-2xl bg-[#161619] border border-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:border-white/40 text-base sm:text-sm text-white caret-white placeholder:text-neutral-400 transition-colors"
                  />
                </div>
              </motion.div>

              <motion.div layout={!reduceMotion} transition={{ duration: 0.24, ease: EASE_OUT }}>
                <div className="flex items-center justify-between mb-1.5 px-0.5">
                  <label
                    htmlFor="auth-password"
                    className="text-xs font-medium text-neutral-400"
                  >
                    Contraseña
                  </label>
                  {isLogin ? (
                    <button
                      type="button"
                      onClick={() => navigate('/auth/forgot-password')}
                      className="text-xs font-medium text-neutral-400 hover:text-white transition-colors"
                    >
                      ¿La olvidaste?
                    </button>
                  ) : (
                    <span className="text-xs text-neutral-400">Mín. 8 caracteres</span>
                  )}
                </div>
                <div className="relative">
                  <Lock
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    enterKeyHint="done"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    placeholder="••••••••"
                    required
                    minLength={isLogin ? 6 : 8}
                    className="w-full h-12 pl-10 pr-11 rounded-2xl bg-[#161619] border border-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:border-white/40 text-base sm:text-sm text-white caret-white placeholder:text-neutral-400 transition-colors"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </motion.div>

              <AnimatePresence initial={false}>
                {!isLogin && (
                  <motion.div
                    key="field-terms"
                    initial={reduceMotion ? false : { opacity: 0, height: 0, marginTop: 0 }}
                    animate={{ opacity: 1, height: 'auto', marginTop: 16 }}
                    exit={reduceMotion ? undefined : { opacity: 0, height: 0, marginTop: 0 }}
                    transition={{ duration: 0.24, ease: EASE_OUT }}
                    className="overflow-hidden"
                  >
                    <label className="flex items-start gap-2.5 text-xs text-neutral-400 cursor-pointer select-none pt-0.5">
                      <span className="relative flex items-center justify-center mt-0.5 shrink-0">
                        <input
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => setAcceptedTerms(e.target.checked)}
                          required
                          className="peer sr-only"
                        />
                        <span className="w-4 h-4 rounded-md border border-white/25 bg-[#161619] peer-checked:bg-white peer-checked:border-white peer-focus-visible:ring-2 peer-focus-visible:ring-white/50 flex items-center justify-center transition-colors">
                          {acceptedTerms && <Check size={11} strokeWidth={3} className="text-neutral-950" />}
                        </span>
                      </span>
                      <span className="leading-relaxed">
                        Acepto los{' '}
                        <Link
                          to="/terminos"
                          className="text-neutral-200 underline underline-offset-2 hover:text-white font-medium"
                        >
                          Términos y Condiciones
                        </Link>{' '}
                        y la{' '}
                        <Link
                          to="/privacidad"
                          className="text-neutral-200 underline underline-offset-2 hover:text-white font-medium"
                        >
                          Política de Privacidad
                        </Link>
                        .
                      </span>
                    </label>
                  </motion.div>
                )}
              </AnimatePresence>

              <motion.div layout={!reduceMotion} transition={{ duration: 0.24, ease: EASE_OUT }} className="mt-6">
                <button
                  type="submit"
                  disabled={loading || (!isLogin && !acceptedTerms)}
                  className="w-full py-3.5 px-5 rounded-2xl bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-neutral-950/30 border-t-neutral-950 rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>{isLogin ? 'Iniciar sesión' : 'Crear cuenta'}</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </motion.div>
            </form>
          </motion.section>
        </div>

        {/* Bottom Legal Links */}
        <div className="flex items-center justify-center gap-5 text-xs text-neutral-500">
          <Link to="/privacidad" className="hover:text-neutral-300 transition-colors">
            Privacidad
          </Link>
          <Link to="/terminos" className="hover:text-neutral-300 transition-colors">
            Términos
          </Link>
        </div>
      </main>
    </div>
  );
};

export default AuthScreen;
