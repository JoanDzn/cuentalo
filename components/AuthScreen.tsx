import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Eye,
  EyeOff,
  Mic,
  Calculator,
  Check,
} from 'lucide-react';
import { authService } from '../services/authService';
import { useGoogleLogin } from '@react-oauth/google';
import { isNativeMobileApp } from '../utils/nativePlatform';
import CuentaloLogo from './CuentaloLogo';
import DinoIcon from './DinoIcon';
import InstitutionLogo from './InstitutionLogo';

const AuthScreen: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isNativeApp = isNativeMobileApp();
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

  const handleGoogleCode = async (code: string) => {
    setError('');
    setLoading(true);
    try {
      await authService.signInWithGoogle(code, window.location.origin + '/auth');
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

  const handleGoogleClick = () => {
    if (isNativeApp) {
      setError('En la app Android inicia sesión con tu correo y contraseña (Google bloquea el login web dentro de WebViews).');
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

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const code = query.get('code');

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

  return (
    <div className="min-h-screen bg-[#0C0C0E] text-white font-sans selection:bg-white selection:text-neutral-950 grid grid-cols-1 lg:grid-cols-12">
      {/* ===================== LEFT BRAND PANEL (DESKTOP) ===================== */}
      <aside className="hidden lg:flex lg:col-span-6 relative bg-[#111114] border-r border-white/[0.07] p-12 xl:p-16 flex-col justify-between overflow-hidden">
        {/* Subtle architectural monochrome grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse 90% 70% at 30% 25%, black 0%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(ellipse 90% 70% at 30% 25%, black 0%, transparent 80%)',
          }}
        />

        {/* Top Brand Link */}
        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2.5 group"
          >
            <CuentaloLogo className="w-7 h-7 text-white transition-transform duration-200 group-hover:scale-105" />
            <span className="font-display text-xl font-bold tracking-tight lowercase text-white">
              cuentalo
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Volver al inicio</span>
          </button>
        </div>

        {/* Editorial Center Copy + Compact Product Proof */}
        <div className="relative z-10 max-w-md space-y-8 my-auto py-8">
          <div className="space-y-3.5">
            <h1 className="font-display text-4xl xl:text-[2.75rem] font-extrabold tracking-[-0.035em] leading-[1.06] text-white">
              {isLogin
                ? 'Tus cuentas al día, en un solo lugar.'
                : 'Configura tu perfil y tus cuentas en 30 segundos.'}
            </h1>
            <p className="text-sm xl:text-[15px] text-neutral-400 leading-relaxed">
              {isLogin
                ? 'Entra para revisar tu balance multimoneda, registrar por voz o conversar con Dino sobre tu mes.'
                : 'Registra gastos hablando o escaneando comprobantes, unifica bancos en Bs con USD/USDT y consulta tasas históricas.'}
            </p>
          </div>

          {/* Authentic Accounts + Balance Proof Card (single flat plane with hairline dividers + synthetic label) */}
          <div className="rounded-[24px] bg-[#161619] border border-white/[0.08] p-5 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="text-[11px] font-medium text-neutral-400">Balance de ejemplo</div>
                <div className="font-display text-2xl font-extrabold text-white tabular-nums mt-0.5">
                  $1,248.50
                </div>
              </div>
              <span className="text-xs text-neutral-400 tabular-nums">BCV · Euro · USDT</span>
            </div>

            <div className="grid grid-cols-2 gap-4 py-3.5 border-y border-white/[0.07]">
              <div className="flex items-center gap-2.5 min-w-0">
                <InstitutionLogo institutionCode="banesco" size="sm" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">Banesco</div>
                  <div className="text-[11px] text-neutral-400 tabular-nums truncate">
                    376.565,30 Bs
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 min-w-0">
                <InstitutionLogo institutionCode="binance" size="sm" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">Binance</div>
                  <div className="text-[11px] text-neutral-400 tabular-nums truncate">
                    842.00 USDT
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-neutral-400">
              <span className="inline-flex items-center gap-1.5">
                <Mic size={12} className="text-neutral-300" /> Voz y escaneo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <DinoIcon className="w-3 h-3 text-neutral-300" /> Dino IA
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calculator size={12} className="text-neutral-300" /> Histórico
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Quiet Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-neutral-400">
          <span>24 bancos SUDEBAN · 12 cuentas USD · 16 crypto</span>
          <span>© 2026 Cuéntalo</span>
        </div>
      </aside>

      {/* ===================== RIGHT AUTH PANEL (DESKTOP + MOBILE) ===================== */}
      <main className="lg:col-span-6 flex flex-col justify-between px-5 sm:px-8 py-6 sm:py-10 min-h-screen">
        {/* Mobile Top Header */}
        <div className="flex lg:hidden items-center justify-between">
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

        {/* Centered Form Container */}
        <div className="w-full max-w-[400px] mx-auto my-auto py-8">
          {/* Heading (no duplicate logo in desktop right column since left panel carries it) */}
          <div className="mb-7">
            <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-white">
              {isLogin ? 'Iniciar sesión' : 'Crear cuenta'}
            </h2>
            <p className="text-sm text-neutral-400 mt-1">
              {isLogin
                ? (isNativeApp
                  ? 'Accede a tu cuenta con tu correo electrónico y contraseña.'
                  : 'Accede a tu cuenta con Google o correo electrónico.')
                : 'Gratis y listo en segundos. Empieza configurando tu perfil.'}
            </p>
          </div>

          {/* Mode Segmented Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#161619] border border-white/[0.08] mb-6">
            <button
              type="button"
              onClick={() => switchMode(true)}
              className={`py-2.5 rounded-xl text-xs font-semibold transition-all ${
                isLogin
                  ? 'bg-white text-neutral-950 shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => switchMode(false)}
              className={`py-2.5 rounded-xl text-xs font-semibold transition-all ${
                !isLogin
                  ? 'bg-white text-neutral-950 shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          {/* Google OAuth Button (hidden in Android WebView where Google blocks embedded OAuth with 403 disallowed_useragent) */}
          {!isNativeApp && (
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

              {/* Divider */}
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
              <p className="text-xs sm:text-[13px] text-rose-300 leading-snug">{error}</p>
            </div>
          )}

          {/* Auth Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 px-0.5"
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
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 px-0.5"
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
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 px-0.5">
                <label
                  htmlFor="auth-password"
                  className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400"
                >
                  Contraseña
                </label>
                {isLogin && (
                  <button
                    type="button"
                    onClick={() => navigate('/auth/forgot-password')}
                    className="text-xs font-medium text-neutral-400 hover:text-white transition-colors"
                  >
                    ¿La olvidaste?
                  </button>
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
                  minLength={6}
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
              {!isLogin && (
                <p className="mt-1.5 text-[11px] text-neutral-400 px-0.5">
                  Mínimo 6 caracteres.
                </p>
              )}
            </div>

            {!isLogin && (
              <label className="flex items-start gap-2.5 text-xs text-neutral-400 cursor-pointer select-none pt-1">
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
            )}

            <button
              type="submit"
              disabled={loading || (!isLogin && !acceptedTerms)}
              className="w-full py-3.5 px-5 rounded-2xl bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed mt-2"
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
          </form>

          {/* Bottom Toggle Helper */}
          <p className="mt-6 text-center text-xs text-neutral-400">
            {isLogin ? '¿Aún no tienes cuenta?' : '¿Ya tienes cuenta?'}{' '}
            <button
              type="button"
              onClick={() => switchMode(!isLogin)}
              className="text-white font-semibold hover:underline underline-offset-2"
            >
              {isLogin ? 'Regístrate gratis' : 'Inicia sesión'}
            </button>
          </p>
        </div>

        {/* Bottom Legal Links (mobile & desktop compact) */}
        <div className="flex items-center justify-center gap-5 text-[11px] text-neutral-400">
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
