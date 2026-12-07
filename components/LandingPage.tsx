import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ArrowUp,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ArrowDownRight,
  User,
  Mic,
  Camera,
  Keyboard,
  Home,
  Clock,
  Calculator,
  Calendar,
  Download,
  Smartphone,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Layers,
  X,
  Landmark,
  Bitcoin,
  Banknote,
  Check,
  Repeat,
  Compass,
  ShieldCheck,
  Send,
} from 'lucide-react';
import CuentaloLogo from './CuentaloLogo';
import DinoIcon from './DinoIcon';
import InstitutionLogo from './InstitutionLogo';
import { VENEZUELA_BANKS, CRYPTO_PLATFORMS } from '../utils/institutions';

type PreviewTab = 'home' | 'history' | 'dino' | 'calc';
type GestureMode = 'voice' | 'scan' | 'type';
type CatalogTab = 'bank' | 'crypto' | 'cash';
type CalcRateKey = 'bcv' | 'euro' | 'usdt';
type CalcDatePreset = 'today' | 'past';

const DEMO_RATE_PRESETS: Record<
  CalcDatePreset,
  {
    label: string;
    dateLabel: string;
    rates: Record<CalcRateKey, { label: string; symbol: string; value: number; subtitle: string }>;
  }
> = {
  today: {
    label: 'Hoy',
    dateLabel: 'Referencia actual (ejemplo)',
    rates: {
      bcv: { label: 'Dólar', symbol: '$', value: 926.36, subtitle: 'Tasa BCV (ejemplo)' },
      euro: { label: 'Euro', symbol: '€', value: 1016.86, subtitle: 'Tasa Euro (ejemplo)' },
      usdt: { label: 'USDT', symbol: '₮', value: 1086.51, subtitle: 'Referencia P2P (ejemplo)' },
    },
  },
  past: {
    label: 'Hace 30 días',
    dateLabel: 'Consulta histórica (ejemplo)',
    rates: {
      bcv: { label: 'Dólar', symbol: '$', value: 884.1, subtitle: 'BCV histórico (ejemplo)' },
      euro: { label: 'Euro', symbol: '€', value: 965.4, subtitle: 'Euro histórico (ejemplo)' },
      usdt: { label: 'USDT', symbol: '₮', value: 1032.8, subtitle: 'USDT histórico (ejemplo)' },
    },
  },
};

const BANK_SHOWCASE_CODES = [
  'bdv',
  'banesco',
  'mercantil',
  'provincial',
  'bnc',
  'bancamiga',
  'zelle',
  'paypal',
  'wally',
  'zinli',
] as const;

const CRYPTO_SHOWCASE_CODES = [
  'binance',
  'eldorado',
  'bybit',
  'okx',
  'kontigo',
  'trustwallet',
  'kucoin',
  'bitget',
] as const;

const HERO_TRUST_CODES = ['bdv', 'banesco', 'mercantil', 'bnc', 'binance', 'eldorado', 'zelle'] as const;

const PREVIEW_HISTORY_ITEMS = [
  {
    id: 'h1',
    title: 'Supermercado',
    meta: 'Alimentos · BDV · Hoy',
    amount: '-$18.40',
    native: '17.045,02 Bs',
    positive: false,
    code: 'bdv',
  },
  {
    id: 'h2',
    title: 'Proyecto diseño',
    meta: 'Ingresos · Binance · Ayer',
    amount: '+$250.00',
    native: '250.00 USDT',
    positive: true,
    code: 'binance',
  },
  {
    id: 'h3',
    title: 'Pago Móvil fibra',
    meta: 'Servicios · Banesco · Ayer',
    amount: '-$28.00',
    native: '25.938,08 Bs',
    positive: false,
    code: 'banesco',
  },
  {
    id: 'h4',
    title: 'Farmacia',
    meta: 'Salud · Mercantil · Hace 2d',
    amount: '-$12.50',
    native: '11.579,50 Bs',
    positive: false,
    code: 'mercantil',
  },
];

const FAQS = [
  {
    q: '¿Cómo maneja Cuéntalo las tasas BCV, Euro y USDT?',
    a: 'Cada cuenta conserva su moneda nativa (Bs, USD o USDT). Al registrar un movimiento, Cuéntalo consulta las tasas actualizadas de BCV, Euro y USDT y guarda la tasa exacta de ese día para que tu historial y balance consolidado se mantengan siempre precisos.',
  },
  {
    q: '¿Qué puedo hacer con el micrófono y con Dino?',
    a: 'Desde el botón central puedes tocar o deslizar hacia arriba para dictar por voz, a la izquierda para escanear un recibo o captura de Pago Móvil/Zelle, y a la derecha para escribir rápido. Además, en la pestaña Dino puedes chatear con tu asistente IA para analizar tu mes, pedir tu resumen mensual o registrar movimientos hablando normal.',
  },
  {
    q: '¿Cómo descargo e instalo la app APK en Android?',
    a: 'Puedes descargar el archivo Cuentalo.apk directamente desde el botón «Descargar APK» en esta página (compatible con Android 8 o superior). Al abrirlo, solo habilita «Instalar apps desconocidas» para tu navegador si Android te lo solicita; además se mantiene actualizada automáticamente con la web.',
  },
  {
    q: '¿Mis datos financieros son privados y seguros?',
    a: 'Sí. Tu sesión está protegida con autenticación JWT con refresco automático y soporte para Google OAuth. Tus cuentas y movimientos son privados, nunca se venden a terceros ni se usan para entrenar modelos públicos.',
  },
];

const APK_DOWNLOAD_URL = '/cuentalo.apk';
const APK_DOWNLOAD_FILENAME = 'Cuentalo.apk';

const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('home');
  const [previewHidden, setPreviewHidden] = useState(false);
  const [previewInBs, setPreviewInBs] = useState(false);
  const [gesture, setGesture] = useState<GestureMode>('voice');
  const [catalogTab, setCatalogTab] = useState<CatalogTab>('bank');
  const [calcRate, setCalcRate] = useState<CalcRateKey>('bcv');
  const [calcDatePreset, setCalcDatePreset] = useState<CalcDatePreset>('today');
  const [calcAmount, setCalcAmount] = useState<string>('100');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [showApkModal, setShowApkModal] = useState(false);

  const sudebanCount = VENEZUELA_BANKS.filter((b) => Boolean(b.bankCode)).length;
  const intlUsdCount = VENEZUELA_BANKS.length - sudebanCount;

  useEffect(() => {
    document.documentElement.classList.add('dark');
    document.title = 'Cuéntalo — Finanzas personales multimoneda con IA';

    const handleScroll = () => {
      setScrolled((window.scrollY || document.documentElement.scrollTop || 0) > 20);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (localStorage.getItem('cuentalo_theme') === 'light') {
        document.documentElement.classList.remove('dark');
      }
    };
  }, []);

  useEffect(() => {
    if (!showApkModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowApkModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showApkModal]);

  const bankShowcase = BANK_SHOWCASE_CODES.map((code) =>
    VENEZUELA_BANKS.find((b) => b.code === code)
  ).filter((item): item is NonNullable<typeof item> => Boolean(item));

  const cryptoShowcase = CRYPTO_SHOWCASE_CODES.map((code) =>
    CRYPTO_PLATFORMS.find((c) => c.code === code)
  ).filter((item): item is NonNullable<typeof item> => Boolean(item));

  const heroLogos = HERO_TRUST_CODES.map(
    (code) =>
      VENEZUELA_BANKS.find((b) => b.code === code) ||
      CRYPTO_PLATFORMS.find((c) => c.code === code)
  ).filter((item): item is NonNullable<typeof item> => Boolean(item));

  const parsedCalcAmount = Number(calcAmount.replace(',', '.')) || 0;
  const activeCalcPreset = DEMO_RATE_PRESETS[calcDatePreset];
  const activeCalcRate = activeCalcPreset.rates[calcRate];
  const convertedBs = parsedCalcAmount * activeCalcRate.value;

  const formatBs = (val: number) =>
    val.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const previewTitle =
    previewTab === 'history'
      ? 'Historial'
      : previewTab === 'dino'
        ? 'Dino'
        : previewTab === 'calc'
          ? 'Calculadora'
          : 'Cuentalo';

  return (
    <div className="relative min-h-screen bg-[#0C0C0E] text-white overflow-x-hidden font-sans selection:bg-white selection:text-neutral-950">
      {/* Subtle architectural grid atmosphere (strict monochrome) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-60"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 85% 60% at 50% 0%, black 0%, transparent 80%)',
          WebkitMaskImage: 'radial-gradient(ellipse 85% 60% at 50% 0%, black 0%, transparent 80%)',
        }}
      />

      {/* Top Navigation — opacity-only hairline avoids any white border flash on scroll */}
      <header
        className={`fixed top-0 inset-x-0 z-50 transition-[background-color,padding] duration-300 ${
          scrolled
            ? 'bg-[#0C0C0E]/85 backdrop-blur-xl py-3'
            : 'bg-[#0C0C0E]/0 backdrop-blur-none py-4 sm:py-5'
        }`}
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 text-left group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
          >
            <CuentaloLogo className="w-7 h-7 text-white transition-transform duration-200 group-hover:scale-105" />
            <span className="font-display text-xl font-bold tracking-tight text-white lowercase">
              cuentalo
            </span>
          </button>

          <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-7 text-sm text-neutral-400">
            <a href="#como-funciona" className="hover:text-white transition-colors">
              Cómo funciona
            </a>
            <a href="#cuentas" className="hover:text-white transition-colors">
              Cuentas
            </a>
            <a href="#dino" className="hover:text-white transition-colors">
              Dino IA
            </a>
            <a href="#faq" className="hover:text-white transition-colors">
              Preguntas
            </a>
            <Link to="/mobile" className="inline-flex items-center gap-1.5 text-neutral-300 hover:text-white transition-colors">
              <Smartphone size={14} />
              <span>Vista móvil</span>
            </Link>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => navigate('/auth')}
              className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-full text-sm font-medium text-neutral-300 hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => navigate('/auth')}
              aria-label="Iniciar sesión"
              className="sm:hidden w-9 h-9 rounded-full bg-white/[0.07] border border-white/[0.08] flex items-center justify-center text-white"
            >
              <User size={16} />
            </button>
            <button
              type="button"
              onClick={() => navigate('/auth', { state: { mode: 'signup' } })}
              className="px-4 sm:px-5 py-2 rounded-full bg-white hover:bg-neutral-200 text-neutral-950 text-sm font-semibold transition-colors"
            >
              Crear cuenta
            </button>
          </div>
        </div>
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-px bg-white/[0.08] transition-opacity duration-300 ${
            scrolled ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </header>

      <main className="relative z-10">
        {/* ===================== HERO SECTION ===================== */}
        <section className="pt-28 pb-16 sm:pt-32 sm:pb-20 lg:pt-32 lg:pb-24 px-5 sm:px-6">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Copy & CTAs */}
            <div className="lg:col-span-7 flex flex-col items-start text-left">
              <h1 className="font-display text-[2.45rem] sm:text-6xl lg:text-[4.35rem] font-extrabold tracking-[-0.04em] leading-[1.03] text-white">
                Tus finanzas aquí,
                <br />
                <span className="text-neutral-400">simplemente</span> Cuéntalo.
              </h1>

              <p className="mt-5 sm:mt-6 text-[15px] sm:text-lg text-neutral-400 max-w-[54ch] leading-relaxed">
                Dicta por voz, escanea comprobantes de Pago Móvil o chatea con Dino. Reúne tus
                bancos en bolívares, cuentas en dólares y crypto en un solo balance actualizado al día.
              </p>

              {/* Primary CTAs: Web App (larger primary) + Download APK (compact secondary, same height) */}
              <div className="mt-7 sm:mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => navigate('/auth', { state: { mode: 'signup' } })}
                  className="h-12 sm:h-[52px] sm:min-w-[218px] inline-flex items-center justify-center gap-2.5 px-8 rounded-2xl bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-sm sm:text-[15px] transition-colors shadow-[0_12px_36px_-12px_rgba(255,255,255,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <span>Entrar a la app</span>
                  <ArrowRight size={17} />
                </button>

                <a
                  href={APK_DOWNLOAD_URL}
                  download={APK_DOWNLOAD_FILENAME}
                  onClick={() => setShowApkModal(true)}
                  className="h-12 sm:h-[52px] inline-flex items-center justify-center gap-2 px-4 rounded-2xl bg-[#161619] hover:bg-[#1E1E22] border border-white/[0.1] hover:border-white/[0.2] text-white font-medium text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  <Download size={15} className="text-neutral-200 shrink-0" />
                  <span>Descargar APK</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-white/[0.08] text-[10px] font-medium text-neutral-300">
                    Android
                  </span>
                </a>
              </div>

              {/* Real Supported Institutions Strip */}
              <div className="mt-8 sm:mt-9 pt-6 sm:pt-7 border-t border-white/[0.07] w-full max-w-xl flex flex-col sm:flex-row sm:items-center gap-3.5">
                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  {heroLogos.map((inst) => (
                    <div key={inst.code} title={inst.name}>
                      <InstitutionLogo preset={inst} size="xs" />
                    </div>
                  ))}
                </div>
                <p className="text-xs sm:text-[13px] text-neutral-400 leading-snug">
                  Compatible con <span className="text-neutral-200 font-medium">{sudebanCount} bancos nacionales</span>,{' '}
                  <span className="text-neutral-200 font-medium">{intlUsdCount} cuentas USD</span> y{' '}
                  <span className="text-neutral-200 font-medium">{CRYPTO_PLATFORMS.length} plataformas crypto</span>.
                </p>
              </div>
            </div>

            {/* Right: Live Interactive Preview of the CURRENT Cuéntalo App (desktop only, fixed smartphone frame) */}
            <div className="hidden lg:flex lg:col-span-5 flex-col items-center">
              <div
                data-testid="landing-phone-frame"
                className="w-[310px] xl:w-[322px] h-[646px] rounded-[46px] bg-[#0C0C0E] border-[6px] border-[#222226] shadow-[0_36px_90px_-24px_rgba(0,0,0,0.95)] overflow-hidden relative flex flex-col shrink-0"
              >
                {/* Dynamic Island */}
                <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                  <div className="w-20 h-4 rounded-full bg-[#161619] border border-white/[0.06]" />
                </div>

                {/* Persistent App Header (exact match with Dashboard.tsx: Logo + Dynamic View Title + Profile) */}
                <div className="px-4 pt-2 pb-2.5 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <CuentaloLogo className="w-6 h-6 text-white shrink-0" />
                    <span className="text-[15px] font-bold tracking-tight text-white truncate">
                      {previewTitle}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-medium text-neutral-400 px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.06]">
                      Ejemplo
                    </span>
                    <div className="w-8 h-8 rounded-full bg-[#18181B] border border-white/[0.1] flex items-center justify-center text-neutral-300">
                      <User size={14} />
                    </div>
                  </div>
                </div>

                {/* Fixed-height Phone Screen Viewport — frame never resizes across tabs */}
                <div className="flex-1 min-h-0 px-4 pt-1 pb-[102px] relative overflow-hidden">
                  <AnimatePresence mode="wait">
                    {previewTab === 'home' && (
                      <motion.div
                        key="preview-home"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.16 }}
                        className="h-full flex flex-col"
                      >
                        {/* Balance Total Block (exact Dashboard.tsx layout: left balance + right circular accounts pill) */}
                        <div className="flex items-center justify-between gap-2 mb-4 px-0.5">
                          <div className="min-w-0 flex-1">
                            <div className="inline-flex items-center gap-1 mb-1">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                                Balance Total
                              </span>
                              <button
                                type="button"
                                onClick={() => setPreviewInBs((v) => !v)}
                                aria-label="Alternar moneda de ejemplo"
                                className="p-0.5 text-neutral-400 hover:text-white transition-colors"
                              >
                                <ArrowLeftRight size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPreviewHidden((v) => !v)}
                                aria-label={previewHidden ? 'Mostrar saldos de ejemplo' : 'Ocultar saldos de ejemplo'}
                                className="p-0.5 text-neutral-400 hover:text-white transition-colors"
                              >
                                {previewHidden ? <EyeOff size={11} /> : <Eye size={11} />}
                              </button>
                            </div>
                            <div className="font-display text-[2.15rem] font-extrabold tracking-tighter text-white tabular-nums leading-none">
                              {previewHidden
                                ? '••••••'
                                : previewInBs
                                  ? '1.156.560 Bs'
                                  : '$1,248.50'}
                            </div>
                            <div className="text-[11px] text-neutral-400 tabular-nums mt-1">
                              {previewHidden
                                ? '••••'
                                : previewInBs
                                  ? '≈ $1,248.50 USD'
                                  : '≈ 1.156.560,46 Bs'}
                            </div>
                          </div>

                          <div
                            title="Todas las cuentas"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#1C1C20] border border-white/[0.08] text-neutral-200 shrink-0"
                          >
                            <Layers size={14} className="text-neutral-200" />
                            <ChevronDown size={12} className="text-neutral-400" />
                          </div>
                        </div>

                        {/* Compact Metric Duo (exact Dashboard.tsx: amount + arrow only, no "Ingresos"/"Gastos" labels) */}
                        <div className="grid grid-cols-2 gap-2.5 mb-3">
                          <div
                            aria-label="Ingresos del mes de ejemplo"
                            className="flex items-center justify-between bg-[#18181B] px-3.5 py-2.5 rounded-2xl border border-white/[0.06]"
                          >
                            <span className="text-[15px] font-bold text-white tracking-tight tabular-nums">
                              {previewHidden ? '••••' : '$1,620'}
                            </span>
                            <ArrowUpRight size={18} strokeWidth={2.2} className="text-emerald-500 shrink-0" />
                          </div>

                          <div
                            aria-label="Gastos del mes de ejemplo"
                            className="flex items-center justify-between bg-[#18181B] px-3.5 py-2.5 rounded-2xl border border-white/[0.06]"
                          >
                            <span className="text-[15px] font-bold text-white tracking-tight tabular-nums">
                              {previewHidden ? '••••' : '$372'}
                            </span>
                            <ArrowDownRight size={18} strokeWidth={2.2} className="text-rose-500 shrink-0" />
                          </div>
                        </div>

                        {/* Compact Quick Action Bar (exact Dashboard.tsx RecurringCTA) */}
                        <button
                          type="button"
                          onClick={() => setPreviewTab('dino')}
                          className="w-full h-[46px] mb-5 px-3.5 rounded-2xl bg-[#18181B] border border-white/[0.06] flex items-center justify-between text-left hover:border-white/[0.15] transition-colors shrink-0"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <DinoIcon className="w-[17px] h-[17px] text-white shrink-0" />
                            <span className="text-[13px] font-bold text-white leading-none truncate">
                              Cuéntale a Dino
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="flex items-center gap-1">
                              <span className="w-1 h-1 rounded-full bg-white/25" />
                              <span className="w-1 h-1 rounded-full bg-white/25" />
                              <span className="w-3.5 h-1 rounded-full bg-white" />
                              <span className="w-1 h-1 rounded-full bg-white/25" />
                            </span>
                            <ChevronRight size={14} className="text-neutral-400" />
                          </div>
                        </button>

                        {/* Real Square Account Cards Row (exact WalletsSection variant="cards") */}
                        <div className="flex-1 flex flex-col justify-end">
                          <div className="flex items-center justify-between mb-2.5 px-0.5">
                            <span className="inline-flex items-center gap-0.5 text-[13px] font-bold text-white">
                              Cuentas <ChevronRight size={14} className="text-neutral-400" />
                            </span>
                            <span className="text-[10px] text-neutral-400">Datos de muestra</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="rounded-[24px] bg-[#18181B] border border-white/[0.07] p-3.5 flex flex-col justify-between h-[154px]">
                              <InstitutionLogo institutionCode="banesco" size="md" />
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-white truncate">Banesco</div>
                                <div className="text-[11px] text-neutral-400">Bolívares</div>
                                <div className="text-[14px] font-bold text-white tabular-nums mt-1.5 truncate">
                                  {previewHidden ? '••••' : '376.565,30 Bs'}
                                </div>
                              </div>
                            </div>

                            <div className="rounded-[24px] bg-[#18181B] border border-white/[0.07] p-3.5 flex flex-col justify-between h-[154px]">
                              <InstitutionLogo institutionCode="binance" size="md" />
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-white truncate">Binance</div>
                                <div className="text-[11px] text-neutral-400">USDT</div>
                                <div className="text-[14px] font-bold text-white tabular-nums mt-1.5 truncate">
                                  {previewHidden ? '••••' : '842.00 USDT'}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {previewTab === 'history' && (
                      <motion.div
                        key="preview-history"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.16 }}
                        className="h-full flex flex-col"
                      >
                        <div className="flex items-center justify-between gap-2 mb-3.5">
                          <div className="bg-[#18181B] border border-white/[0.06] p-1 rounded-xl flex items-center text-[11px] font-bold">
                            <span className="px-2.5 py-1 text-neutral-400">Día</span>
                            <span className="px-2.5 py-1 text-neutral-400">Semana</span>
                            <span className="px-2.5 py-1 rounded-lg bg-neutral-900 text-white">Mes</span>
                          </div>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#18181B] border border-white/[0.07] text-[10px] font-semibold text-neutral-300">
                            <Calendar size={11} />
                            Mes actual
                          </span>
                        </div>

                        <div className="divide-y divide-white/[0.06] rounded-[22px] bg-[#18181B] border border-white/[0.07] overflow-hidden">
                          {PREVIEW_HISTORY_ITEMS.map((tx) => (
                            <div
                              key={tx.id}
                              className="px-3.5 py-3 flex items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <InstitutionLogo institutionCode={tx.code} size="sm" />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-white truncate">
                                    {tx.title}
                                  </div>
                                  <div className="text-[10px] text-neutral-400 truncate">
                                    {tx.meta}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div
                                  className={`text-xs font-bold tabular-nums ${
                                    tx.positive ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {previewHidden ? '••••' : tx.amount}
                                </div>
                                <div className="text-[10px] text-neutral-400 tabular-nums">
                                  {previewHidden ? '••••' : tx.native}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="mt-auto pt-3 flex items-center justify-between text-[11px] text-neutral-400 px-1">
                          <span>4 movimientos de muestra</span>
                          <span className="font-semibold text-neutral-200 tabular-nums">Neto +$191.10</span>
                        </div>
                      </motion.div>
                    )}

                    {previewTab === 'dino' && (
                      <motion.div
                        key="preview-dino"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.16 }}
                        className="h-full flex flex-col"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-[11px] text-neutral-400">Asistente financiero</span>
                          <span className="px-2.5 py-1 rounded-full bg-[#18181B] border border-white/[0.08] text-[10px] font-semibold text-neutral-200">
                            Resumen
                          </span>
                        </div>

                        <div className="space-y-2.5 flex-1 min-h-0 overflow-hidden">
                          <div className="flex justify-end">
                            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-white text-neutral-950 px-3 py-2 text-[11.5px] font-medium leading-snug">
                              ¿Cómo voy este mes y cuánto llevo en comida?
                            </div>
                          </div>

                          <div className="flex items-start gap-2">
                            <div className="w-6 h-6 rounded-full bg-[#1C1C20] border border-white/[0.08] flex items-center justify-center shrink-0 mt-0.5">
                              <DinoIcon className="w-3.5 h-3.5 text-white" />
                            </div>
                            <div className="rounded-2xl rounded-tl-md bg-[#18181B] border border-white/[0.07] p-3 text-[11.5px] text-neutral-200 leading-relaxed space-y-2">
                              <p>
                                Vas muy bien: tienes <strong className="text-white">$1,248.50</strong> de
                                balance neto. En <strong className="text-white">Alimentos</strong> llevas{' '}
                                <strong className="text-white">$118.40</strong> (32% de tus gastos).
                              </p>
                              <div className="pt-1 border-t border-white/[0.06] space-y-1.5">
                                <div className="flex justify-between text-[10px] tabular-nums">
                                  <span className="text-emerald-400">+$1,620.00</span>
                                  <span className="text-rose-400">-$371.50</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden flex">
                                  <div className="bg-emerald-400 h-full w-[81%]" />
                                  <div className="bg-rose-400 h-full w-[19%]" />
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex justify-end">
                            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-white text-neutral-950 px-3 py-2 text-[11.5px] font-medium leading-snug">
                              Registra 15$ de almuerzo en Binance
                            </div>
                          </div>

                          <div className="rounded-2xl bg-[#18181B] border border-white/[0.08] px-3 py-2 flex items-center justify-between">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                                <Check size={11} strokeWidth={2.5} />
                              </span>
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-white truncate">Almuerzo</div>
                                <div className="text-[10px] text-neutral-400">Binance · Alimentos</div>
                              </div>
                            </div>
                            <span className="text-[11px] font-bold text-rose-400 tabular-nums shrink-0">
                              -$15.00
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 px-3 py-2 rounded-2xl bg-[#18181B] border border-white/[0.07] flex items-center justify-between text-[11px] text-neutral-400 shrink-0">
                          <span>Pregúntale a Dino...</span>
                          <Send size={12} className="text-neutral-300" />
                        </div>
                      </motion.div>
                    )}

                    {previewTab === 'calc' && (
                      <motion.div
                        key="preview-calc"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.16 }}
                        className="h-full flex flex-col"
                      >
                        <div className="flex items-center justify-between mb-3.5">
                          <div>
                            <div className="text-[10px] font-medium text-neutral-400">Tasa de ejemplo</div>
                            <div className="text-sm font-bold text-white leading-tight">
                              Conversión al día
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#18181B] border border-white/[0.08] text-[10px] font-semibold text-neutral-200">
                            <Calendar size={11} />
                            Hoy
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#18181B] border border-white/[0.07] mb-3.5 text-[11px] font-semibold text-center">
                          <div className="py-1.5 rounded-xl bg-[#27272C] text-white">Dólar</div>
                          <div className="py-1.5 text-neutral-400">Euro</div>
                          <div className="py-1.5 text-neutral-400">USDT</div>
                        </div>

                        <div className="rounded-[22px] bg-[#18181B] border border-white/[0.07] divide-y divide-white/[0.06] mb-4">
                          <div className="p-4 flex items-center justify-between">
                            <div>
                              <div className="text-sm font-bold text-white">$</div>
                              <div className="text-[10px] text-neutral-400">Dólar BCV</div>
                            </div>
                            <div className="text-2xl font-extrabold text-white tabular-nums">100</div>
                          </div>
                          <div className="p-4 flex items-center justify-between">
                            <div>
                              <div className="text-sm font-bold text-neutral-400">Bs</div>
                              <div className="text-[10px] text-neutral-400">Bolívares</div>
                            </div>
                            <div className="text-xl font-bold text-neutral-200 tabular-nums">
                              92.636,00
                            </div>
                          </div>
                          <div className="px-4 py-2.5 flex items-center justify-between text-[10px]">
                            <span className="text-neutral-400">Tasa Dólar BCV (ejemplo)</span>
                            <span className="font-semibold text-white tabular-nums">926,36 Bs</span>
                          </div>
                        </div>

                        <div className="mt-auto py-3 rounded-2xl bg-white text-neutral-950 text-center text-xs font-bold">
                          Registrar transacción
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Real Floating Bottom Dock (always pinned at the exact same Y across all tabs) */}
                <div className="absolute bottom-4 inset-x-3.5">
                  <div className="relative h-14 rounded-[22px] bg-[#18181C]/95 backdrop-blur-xl border border-white/[0.1] px-2.5 grid grid-cols-5 items-center shadow-2xl">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('home')}
                      aria-label="Vista previa Inicio"
                      aria-pressed={previewTab === 'home'}
                      className={`relative flex flex-col items-center justify-center h-full transition-colors ${
                        previewTab === 'home' ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      {previewTab === 'home' && (
                        <span className="absolute top-0 w-5 h-[3px] rounded-b-full bg-white" />
                      )}
                      <Home size={18} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewTab('history')}
                      aria-label="Vista previa Historial"
                      aria-pressed={previewTab === 'history'}
                      className={`relative flex flex-col items-center justify-center h-full transition-colors ${
                        previewTab === 'history' ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      {previewTab === 'history' && (
                        <span className="absolute top-0 w-5 h-[3px] rounded-b-full bg-white" />
                      )}
                      <Clock size={18} />
                    </button>

                    {/* Center Elevated Mic Button */}
                    <div className="flex items-center justify-center">
                      <a
                        href="#como-funciona"
                        aria-label="Ver cómo funciona el micrófono"
                        className="-mt-6 w-12 h-12 rounded-full bg-white text-neutral-950 flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.6)] hover:scale-105 transition-transform"
                      >
                        <Mic size={20} />
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewTab('dino')}
                      aria-label="Vista previa Dino IA"
                      aria-pressed={previewTab === 'dino'}
                      className={`relative flex flex-col items-center justify-center h-full transition-colors ${
                        previewTab === 'dino' ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      {previewTab === 'dino' && (
                        <span className="absolute top-0 w-5 h-[3px] rounded-b-full bg-white" />
                      )}
                      <DinoIcon className="w-[18px] h-[18px]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewTab('calc')}
                      aria-label="Vista previa Calculadora"
                      aria-pressed={previewTab === 'calc'}
                      className={`relative flex flex-col items-center justify-center h-full transition-colors ${
                        previewTab === 'calc' ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      {previewTab === 'calc' && (
                        <span className="absolute top-0 w-5 h-[3px] rounded-b-full bg-white" />
                      )}
                      <Calculator size={18} />
                    </button>
                  </div>
                </div>

                {/* Subtle home indicator */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 w-24 h-1 rounded-full bg-white/20"
                />
              </div>

              <p className="mt-3.5 text-xs text-neutral-400 text-center">
                Vista interactiva con datos de ejemplo · toca <strong className="text-neutral-200 font-medium">Inicio</strong>, <strong className="text-neutral-200 font-medium">Historial</strong>, <strong className="text-neutral-200 font-medium">Dino</strong> o <strong className="text-neutral-200 font-medium">Calculadora</strong>.
              </p>
            </div>
          </div>
        </section>

        {/* ===================== SECTION 2: MIC GESTURES ===================== */}
        <section
          id="como-funciona"
          className="py-20 sm:py-28 px-5 sm:px-6 border-t border-white/[0.06] scroll-mt-20"
        >
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.08] text-white">
                  Un solo botón para dictar, escanear o escribir.
                </h2>
                <p className="mt-3.5 text-neutral-400 text-base leading-relaxed">
                  Sin formularios eternos. El botón central responde a tres gestos directos y la IA
                  se encarga de ordenar monto, moneda, tasa, categoría y cuenta.
                </p>
              </div>

              {/* Interactive Gesture Selector List */}
              <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
                {(
                  [
                    {
                      id: 'voice' as const,
                      arrow: ArrowUp,
                      label: 'Dictar por voz',
                      hint: 'Toca o desliza hacia arriba',
                      desc: 'Habla natural en bolívares o dólares; detectamos la tasa y tu banco.',
                    },
                    {
                      id: 'scan' as const,
                      arrow: ArrowLeft,
                      label: 'Escanear comprobantes',
                      hint: 'Desliza hacia la izquierda',
                      desc: 'Sube una captura de Pago Móvil, Zelle o toma foto a una factura.',
                    },
                    {
                      id: 'type' as const,
                      arrow: ArrowRight,
                      label: 'Escribir rápido',
                      hint: 'Desliza hacia la derecha',
                      desc: 'Anota el movimiento en una sola línea cuando prefieras texto.',
                    },
                  ] as const
                ).map((item) => {
                  const ArrowIcon = item.arrow;
                  const active = gesture === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setGesture(item.id)}
                      className={`w-full py-4 px-3 -mx-3 rounded-xl text-left transition-colors flex items-start gap-3.5 ${
                        active ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                          active
                            ? 'bg-white text-neutral-950 border-white'
                            : 'bg-[#161619] text-neutral-300 border-white/[0.08]'
                        }`}
                      >
                        <ArrowIcon size={15} strokeWidth={2.4} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className={`text-sm font-bold ${active ? 'text-white' : 'text-neutral-200'}`}>
                            {item.label}
                          </span>
                          <span className="text-[11px] font-medium text-neutral-400">
                            {item.hint}
                          </span>
                        </div>
                        <p className="text-xs sm:text-[13px] text-neutral-400 mt-1 leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Gesture Demonstration Stage */}
            <div className="lg:col-span-7">
              <div className="rounded-[28px] bg-[#141417] border border-white/[0.08] p-6 sm:p-8 flex flex-col justify-between min-h-[370px]">
                {/* Gesture Compass Visual */}
                <div className="flex flex-col items-center justify-center py-4">
                  <button
                    type="button"
                    onClick={() => setGesture('voice')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all mb-4 ${
                      gesture === 'voice'
                        ? 'bg-white text-neutral-950'
                        : 'bg-[#1C1C20] text-neutral-300 hover:text-white border border-white/[0.08]'
                    }`}
                  >
                    <ArrowUp size={13} strokeWidth={2.4} />
                    <span>Dictar</span>
                  </button>

                  <div className="flex items-center justify-center gap-4 sm:gap-7">
                    <button
                      type="button"
                      onClick={() => setGesture('scan')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                        gesture === 'scan'
                          ? 'bg-white text-neutral-950'
                          : 'bg-[#1C1C20] text-neutral-300 hover:text-white border border-white/[0.08]'
                      }`}
                    >
                      <ArrowLeft size={13} strokeWidth={2.4} />
                      <span>Escanear</span>
                    </button>

                    <div className="w-16 h-16 rounded-full bg-white text-neutral-950 flex items-center justify-center shadow-[0_12px_32px_rgba(255,255,255,0.18)]">
                      {gesture === 'voice' ? (
                        <Mic size={26} />
                      ) : gesture === 'scan' ? (
                        <Camera size={26} />
                      ) : (
                        <Keyboard size={26} />
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setGesture('type')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                        gesture === 'type'
                          ? 'bg-white text-neutral-950'
                          : 'bg-[#1C1C20] text-neutral-300 hover:text-white border border-white/[0.08]'
                      }`}
                    >
                      <span>Escribir</span>
                      <ArrowRight size={13} strokeWidth={2.4} />
                    </button>
                  </div>
                </div>

                {/* Live Parsed Result Preview (flat divider, no nested card clutter) */}
                <div className="mt-6 pt-6 border-t border-white/[0.08]">
                  <AnimatePresence mode="wait">
                    {gesture === 'voice' && (
                      <motion.div
                        key="demo-voice"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-4"
                      >
                        <div className="text-xs text-neutral-400">
                          Ejemplo por voz:{' '}
                          <span className="text-white font-medium">
                            «Gasté 1.850 bolívares en supermercado por BDV a tasa BCV»
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <div className="flex items-center gap-3 min-w-0">
                            <InstitutionLogo institutionCode="bdv" size="md" />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">Supermercado</div>
                              <div className="text-xs text-neutral-400">
                                Alimentos · Banco de Venezuela · BCV
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-rose-400 tabular-nums">-$2.00</div>
                            <div className="text-xs text-neutral-400 tabular-nums">1.850,00 Bs</div>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {gesture === 'scan' && (
                      <motion.div
                        key="demo-scan"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-4"
                      >
                        <div className="text-xs text-neutral-400">
                          Ejemplo de captura:{' '}
                          <span className="text-white font-medium">
                            Comprobante Pago Móvil Banesco · Ref. 492018 · 4.631,80 Bs
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <div className="flex items-center gap-3 min-w-0">
                            <InstitutionLogo institutionCode="banesco" size="md" />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">Pago Móvil Banesco</div>
                              <div className="text-xs text-neutral-400">
                                Servicios · Cuenta Banesco · BCV
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-rose-400 tabular-nums">-$5.00</div>
                            <div className="text-xs text-neutral-400 tabular-nums">4.631,80 Bs</div>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {gesture === 'type' && (
                      <motion.div
                        key="demo-type"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-4"
                      >
                        <div className="text-xs text-neutral-400">
                          Ejemplo por texto:{' '}
                          <span className="text-white font-medium">
                            «Cobré 250 USDT en Binance por proyecto web»
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <div className="flex items-center gap-3 min-w-0">
                            <InstitutionLogo institutionCode="binance" size="md" />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">Proyecto web</div>
                              <div className="text-xs text-neutral-400">
                                Ingresos · Binance · USDT
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-emerald-400 tabular-nums">+$250.00</div>
                            <div className="text-xs text-neutral-400 tabular-nums">250.00 USDT</div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===================== SECTION 3: REAL ACCOUNTS CATALOG ===================== */}
        <section
          id="cuentas"
          className="py-20 sm:py-28 px-5 sm:px-6 border-t border-white/[0.06] scroll-mt-20"
        >
          <div className="max-w-6xl mx-auto">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div className="max-w-2xl">
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.08] text-white">
                  Tus bancos, wallets crypto y efectivo, unificados.
                </h2>
                <p className="mt-3 text-neutral-400 text-base leading-relaxed">
                  Crea cuentas con sus logos y códigos bancarios reales. Cada una mantiene su saldo
                  nativo y tu Balance Total se actualiza al instante.
                </p>
              </div>

              {/* Segmented Filter matching WalletsSection */}
              <div className="inline-grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#161619] border border-white/[0.08] self-start md:self-auto">
                {(
                  [
                    { id: 'bank' as const, label: 'Bancos', icon: Landmark },
                    { id: 'crypto' as const, label: 'Crypto', icon: Bitcoin },
                    { id: 'cash' as const, label: 'Efectivo', icon: Banknote },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = catalogTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCatalogTab(tab.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        active
                          ? 'bg-white text-neutral-950'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Icon size={14} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {catalogTab === 'bank' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {bankShowcase.map((inst) => (
                  <div
                    key={inst.code}
                    className="rounded-2xl bg-[#141417] border border-white/[0.07] px-3.5 py-3 flex items-center gap-3"
                  >
                    <InstitutionLogo preset={inst} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {inst.shortName || inst.name}
                      </div>
                      <div className="text-[11px] text-neutral-400 truncate">
                        {inst.bankCode ? `${inst.bankCode} · ${inst.defaultCurrency}` : inst.defaultCurrency}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {catalogTab === 'crypto' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {cryptoShowcase.map((inst) => (
                  <div
                    key={inst.code}
                    className="rounded-2xl bg-[#141417] border border-white/[0.07] px-3.5 py-3 flex items-center gap-3"
                  >
                    <InstitutionLogo preset={inst} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{inst.name}</div>
                      <div className="text-[11px] text-neutral-400">USDT</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {catalogTab === 'cash' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
                {[
                  {
                    title: 'Efectivo Bs',
                    sub: 'Bolívares físicos al día',
                    note: 'Se convierte automáticamente con la tasa BCV en tu balance total.',
                  },
                  {
                    title: 'Efectivo USD',
                    sub: 'Dólares en mano',
                    note: 'Control exacto de tu efectivo separado de cuentas bancarias y Zelle.',
                  },
                ].map((c) => (
                  <div
                    key={c.title}
                    className="rounded-2xl bg-[#141417] border border-white/[0.07] p-4 flex items-start gap-3.5"
                  >
                    <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white shrink-0">
                      <Banknote size={18} />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">{c.title}</div>
                      <div className="text-xs text-neutral-400 mt-0.5">{c.sub}</div>
                      <p className="text-xs text-neutral-400 mt-2 leading-relaxed">{c.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-5 text-xs text-neutral-400">
              {catalogTab === 'bank'
                ? `Incluye ${sudebanCount} bancos nacionales con código SUDEBAN y ${intlUsdCount} cuentas internacionales en USD (${VENEZUELA_BANKS.length} en total).`
                : catalogTab === 'crypto'
                  ? `Incluye ${CRYPTO_PLATFORMS.length} exchanges y wallets crypto para llevar tu saldo en USDT.`
                  : 'Combina efectivo con tus bancos y wallets sin mezclar saldos.'}
            </p>
          </div>
        </section>

        {/* ===================== SECTION 4: DINO IA + HISTORICAL CALCULATOR (OPEN EDITORIAL SPLIT) ===================== */}
        <section
          id="dino"
          className="py-20 sm:py-28 px-5 sm:px-6 border-t border-white/[0.06] scroll-mt-20"
        >
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
            {/* Left Editorial Column: Dino IA & Monthly Summary (no eyebrow, single elevated demo plane) */}
            <div className="pb-12 lg:pb-0 lg:pr-12 flex flex-col justify-between gap-7">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] leading-tight text-white">
                  Dino, tu asistente financiero que sí entiende tus cuentas.
                </h2>
                <p className="mt-3 text-sm sm:text-[15px] text-neutral-400 leading-relaxed">
                  Pregúntale cómo va tu mes, consulta categorías, pídele que registre un gasto o
                  abre el <strong className="text-neutral-200 font-medium">Resumen de Dino</strong> para
                  leer tu balance mensual en lenguaje directo.
                </p>
              </div>

              {/* Single elevated surface for Dino Monthly Summary */}
              <div className="rounded-[24px] bg-[#141417] border border-white/[0.08] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <DinoIcon className="w-5 h-5 text-white" />
                    <span className="text-xs font-semibold text-white">Resumen de Dino</span>
                  </div>
                  <span className="text-[11px] font-medium text-neutral-400">
                    Mes de ejemplo
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <div className="text-xs text-neutral-400">Balance neto</div>
                    <div className="font-display text-2xl font-extrabold text-white tabular-nums mt-0.5">
                      +$1,248.50
                    </div>
                  </div>
                  <div className="text-right text-xs tabular-nums space-y-0.5">
                    <div className="text-emerald-400 font-semibold">+$1,620.00</div>
                    <div className="text-rose-400 font-semibold">-$371.50</div>
                  </div>
                </div>

                <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden flex">
                  <div className="bg-emerald-400 h-full w-[81%]" />
                  <div className="bg-rose-400 h-full w-[19%]" />
                </div>

                <p className="text-xs sm:text-[13px] text-neutral-300 leading-relaxed pt-3 border-t border-white/[0.07]">
                  «Tus ingresos cubrieron tus gastos con holgura. Alimentos y Transporte concentran
                  el 58% de tus salidas este mes.»
                </p>
              </div>
            </div>

            {/* Right Editorial Column: Live Multicurrency + Historical Calculator (no eyebrow, single elevated demo plane) */}
            <div className="pt-12 lg:pt-0 lg:pl-12 flex flex-col justify-between gap-7">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] leading-tight text-white">
                  Calculadora multimoneda con histórico de tasas.
                </h2>
                <p className="mt-3 text-sm sm:text-[15px] text-neutral-400 leading-relaxed">
                  Convierte entre Dólar BCV, Euro, USDT y Bolívares, navega el calendario histórico
                  para revisar fechas pasadas y registra la conversión directo como gasto o ingreso.
                </p>
              </div>

              {/* Single elevated surface for Interactive Mini Converter (with date preset toggle) */}
              <div className="rounded-[24px] bg-[#141417] border border-white/[0.08] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                    {(['bcv', 'euro', 'usdt'] as CalcRateKey[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setCalcRate(key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          calcRate === key
                            ? 'bg-white text-neutral-950'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        {activeCalcPreset.rates[key].label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setCalcDatePreset((p) => (p === 'today' ? 'past' : 'today'))}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-neutral-200 transition-colors"
                  >
                    <Calendar size={13} />
                    <span>{activeCalcPreset.label}</span>
                  </button>
                </div>

                {/* Clean 1-plane conversion rows separated by hairline */}
                <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
                  <label className="py-3 flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-neutral-300">
                      {activeCalcRate.symbol} {activeCalcRate.label}
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      aria-label="Monto de ejemplo para convertir"
                      value={calcAmount}
                      onChange={(e) => setCalcAmount(e.target.value)}
                      className="w-28 bg-transparent text-right text-lg font-bold text-white caret-white tabular-nums rounded-md px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                    />
                  </label>

                  <div className="py-3 flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-neutral-400">Bs · Bolívares</span>
                    <span className="text-lg font-bold text-white tabular-nums">
                      {formatBs(convertedBs)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-neutral-400">
                  <span>{activeCalcRate.subtitle}</span>
                  <span className="font-semibold text-neutral-200 tabular-nums">
                    {formatBs(activeCalcRate.value)} Bs
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===================== SECTION 5: DAILY ESSENTIALS STRIP ===================== */}
        <section className="py-16 sm:py-24 px-5 sm:px-6 border-t border-white/[0.06]">
          <div className="max-w-6xl mx-auto">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-white mb-10">
              Todo lo necesario para tu día a día.
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.08] border-y border-white/[0.08]">
              <div className="py-7 md:pr-8 space-y-2.5">
                <div className="flex items-center gap-2 text-white font-semibold text-base">
                  <Clock size={18} className="text-neutral-300" />
                  <span>Historial limpio y filtrable</span>
                </div>
                <p className="text-sm text-neutral-400 leading-relaxed">
                  Revisa tus movimientos por día, semana, mes o cuenta específica. Edita montos,
                  fechas o billeteras al instante y oculta saldos cuando estés en público.
                </p>
              </div>

              <div className="py-7 md:px-8 space-y-2.5">
                <div className="flex items-center gap-2 text-white font-semibold text-base">
                  <Repeat size={18} className="text-neutral-300" />
                  <span>Ingresos y gastos fijos</span>
                </div>
                <p className="text-sm text-neutral-400 leading-relaxed">
                  Configura suscripciones, servicios o quincenas recurrentes. Cuéntalo los aplica
                  automáticamente cada mes en la fecha que indiques.
                </p>
              </div>

              <div className="py-7 md:pl-8 space-y-2.5">
                <div className="flex items-center gap-2 text-white font-semibold text-base">
                  <Compass size={18} className="text-neutral-300" />
                  <span>Configuración inicial en 30 segundos</span>
                </div>
                <p className="text-sm text-neutral-400 leading-relaxed">
                  Crea tu perfil, agrega tus cuentas iniciales, elige modo oscuro o claro y recorre
                  una guía rápida interactiva para dominar la app desde el primer minuto.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ===================== SECTION 6: FAQ ACCORDION ===================== */}
        <section
          id="faq"
          className="py-20 sm:py-24 px-5 sm:px-6 border-t border-white/[0.06] scroll-mt-20"
        >
          <div className="max-w-3xl mx-auto">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white mb-10">
              Preguntas frecuentes
            </h2>

            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left group"
                    >
                      <span className="text-base sm:text-lg font-semibold text-white group-hover:text-neutral-200 transition-colors">
                        {item.q}
                      </span>
                      <ChevronDown
                        size={18}
                        className={`text-neutral-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-white' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <p className="pb-5 text-sm sm:text-[15px] text-neutral-400 leading-relaxed pr-6">
                            {item.a}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ===================== SECTION 7: FINAL CTA ===================== */}
        <section className="py-16 sm:py-24 px-5 sm:px-6">
          <div className="max-w-5xl mx-auto rounded-[32px] bg-[#141417] border border-white/[0.09] px-6 py-12 sm:px-12 sm:py-16 text-center">
            <div className="flex justify-center mb-5">
              <CuentaloLogo className="w-10 h-10 text-white" />
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.035em] text-white leading-[1.06] max-w-2xl mx-auto">
              Empieza a llevar tu dinero con claridad hoy.
            </h2>
            <p className="mt-4 text-sm sm:text-base text-neutral-400 max-w-lg mx-auto leading-relaxed">
              Crea tu cuenta gratis en segundos y configura tus bancos, crypto o efectivo en un solo lugar.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/auth', { state: { mode: 'signup' } })}
                className="w-full sm:w-auto sm:min-w-[218px] h-12 sm:h-[52px] inline-flex items-center justify-center gap-2 px-8 rounded-2xl bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-sm sm:text-[15px] transition-colors"
              >
                <span>Crear cuenta gratis</span>
                <ArrowRight size={17} />
              </button>
              <a
                href={APK_DOWNLOAD_URL}
                download={APK_DOWNLOAD_FILENAME}
                onClick={() => setShowApkModal(true)}
                className="w-full sm:w-auto h-12 sm:h-[52px] inline-flex items-center justify-center gap-2 px-4 rounded-2xl bg-[#1C1C20] hover:bg-[#242429] border border-white/[0.1] text-white font-medium text-[13px] transition-colors"
              >
                <Download size={15} />
                <span>Descargar APK</span>
                <span className="px-1.5 py-0.5 rounded-full bg-white/[0.08] text-[10px] font-medium text-neutral-300">
                  Android
                </span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* ===================== FOOTER ===================== */}
      <footer className="relative z-10 border-t border-white/[0.07] py-10 px-5 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <CuentaloLogo className="w-6 h-6 text-white" />
            <span className="font-display text-lg font-bold tracking-tight lowercase text-white">
              cuentalo
            </span>
            <span className="text-xs text-neutral-400 ml-2">
              © 2026 Cuéntalo
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs sm:text-sm text-neutral-400">
            <Link to="/mobile" className="hover:text-white transition-colors">
              Vista móvil
            </Link>
            <Link to="/privacidad" className="hover:text-white transition-colors">
              Política de Privacidad
            </Link>
            <Link to="/terminos" className="hover:text-white transition-colors">
              Términos y Condiciones
            </Link>
            <a href="mailto:soporte@cuentalo.app" className="hover:text-white transition-colors">
              soporte@cuentalo.app
            </a>
          </div>
        </div>
      </footer>

      {/* ===================== APK DOWNLOAD & INSTALL GUIDE MODAL ===================== */}
      <AnimatePresence>
        {showApkModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowApkModal(false)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="apk-modal-title"
              className="w-full max-w-md rounded-[28px] bg-[#161619] border border-white/[0.1] p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 mb-4">
                <div className="w-11 h-11 rounded-2xl bg-white/[0.07] border border-white/[0.08] flex items-center justify-center text-white">
                  <Smartphone size={20} />
                </div>
                <button
                  type="button"
                  onClick={() => setShowApkModal(false)}
                  aria-label="Cerrar aviso"
                  className="p-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-neutral-300 hover:text-white transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <h3 id="apk-modal-title" className="font-display text-xl font-bold text-white">
                Descargando Cuéntalo para Android
              </h3>
              <p className="mt-2 text-sm text-neutral-400 leading-relaxed">
                Tu descarga de <span className="text-neutral-200 font-medium">Cuentalo.apk</span> ya
                comenzó. Sigue estos pasos en tu teléfono para instalarla:
              </p>

              <ol className="mt-4 space-y-2 rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5 text-xs text-neutral-300 leading-relaxed">
                <li>
                  <span className="text-white font-semibold">1.</span> Abre{' '}
                  <span className="text-white font-medium">Cuentalo.apk</span> desde tus descargas o
                  la barra de notificaciones.
                </li>
                <li>
                  <span className="text-white font-semibold">2.</span> Si Android lo solicita,
                  habilita <span className="text-white font-medium">Instalar apps desconocidas</span>{' '}
                  para tu navegador y toca <span className="text-white font-medium">Instalar</span>.
                </li>
              </ol>

              <div className="mt-4 pt-4 border-t border-white/[0.08] flex items-start gap-2.5">
                <ShieldCheck size={16} className="text-neutral-300 shrink-0 mt-0.5" />
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Compatible con Android 8.0 o superior. Las mejoras de Cuéntalo se reflejan
                  automáticamente sin tener que reinstalar el APK.
                </p>
              </div>

              <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
                <a
                  href={APK_DOWNLOAD_URL}
                  download={APK_DOWNLOAD_FILENAME}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-sm transition-colors"
                >
                  <Download size={15} />
                  <span>Descargar de nuevo</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowApkModal(false)}
                  className="py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-neutral-200 font-semibold text-sm transition-colors"
                >
                  Entendido
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default LandingPage;
