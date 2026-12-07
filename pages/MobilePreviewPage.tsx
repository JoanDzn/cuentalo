import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, Download, RotateCw, Smartphone, Wifi } from 'lucide-react';
import CuentaloLogo from '../components/CuentaloLogo';
import { MOBILE_PREVIEW_FRAME_NAME } from '../utils/nativePlatform';

type PhonePresetId = 'compact' | 'standard' | 'large';

interface PhonePreset {
  id: PhonePresetId;
  label: string;
  width: number;
  height: number;
}

const PHONE_PRESETS: ReadonlyArray<PhonePreset> = [
  { id: 'compact', label: '360×780', width: 360, height: 780 },
  { id: 'standard', label: '390×844', width: 390, height: 844 },
  { id: 'large', label: '412×915', width: 412, height: 915 },
];

const BEZEL_PX = 8;

function formatClock(): string {
  return new Date().toLocaleTimeString('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

const MobilePreviewPage: React.FC = () => {
  const isEmbedded = typeof window !== 'undefined' && window.self !== window.top;
  const [presetId, setPresetId] = useState<PhonePresetId>('standard');
  const [reloadKey, setReloadKey] = useState(0);
  const [clock, setClock] = useState(formatClock);
  const [scale, setScale] = useState(1);
  const stageRef = useRef<HTMLDivElement>(null);

  const preset = PHONE_PRESETS.find((p) => p.id === presetId) ?? PHONE_PRESETS[1];
  const outerWidth = preset.width + BEZEL_PX * 2;
  const outerHeight = preset.height + BEZEL_PX * 2;

  useEffect(() => {
    if (isEmbedded) return;
    document.title = 'Cuéntalo — Vista Teléfono';
    document.documentElement.classList.add('dark', 'cuentalo-mobile-lock');

    return () => {
      document.documentElement.classList.remove('cuentalo-mobile-lock');
      if (localStorage.getItem('cuentalo_theme') === 'light') {
        document.documentElement.classList.remove('dark');
      }
    };
  }, [isEmbedded]);

  useEffect(() => {
    if (isEmbedded) return;
    const id = window.setInterval(() => setClock(formatClock()), 30_000);
    return () => window.clearInterval(id);
  }, [isEmbedded]);

  useEffect(() => {
    if (isEmbedded) return;
    const el = stageRef.current;
    if (!el) return;

    const recomputeScale = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(rect.width - 24, 180);
      const availH = Math.max(rect.height - 24, 280);
      const next = Math.min(1, availW / outerWidth, availH / outerHeight);
      setScale(Math.max(0.35, Number(next.toFixed(4))));
    };

    recomputeScale();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(recomputeScale);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', recomputeScale);
    return () => window.removeEventListener('resize', recomputeScale);
  }, [isEmbedded, outerWidth, outerHeight]);

  // Prevent nested phone-inside-phone recursion if opened within an iframe
  if (isEmbedded) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="fixed inset-0 h-[100dvh] w-screen overflow-hidden overscroll-none bg-[#0C0C0E] text-white font-sans flex flex-col select-none">
      {/* Subtle architectural monochrome grid matching LandingPage */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-50"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 80% 70% at 50% 50%, black 0%, transparent 80%)',
          WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 50%, black 0%, transparent 80%)',
        }}
      />

      {/* Compact Top Control Bar */}
      <header className="relative z-10 shrink-0 h-14 px-4 sm:px-6 border-b border-white/[0.08] bg-[#0C0C0E]/90 backdrop-blur-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft size={14} />
            <span className="hidden sm:inline">Inicio</span>
          </Link>

          <span aria-hidden="true" className="h-4 w-px bg-white/[0.1] hidden sm:inline-block" />

          <div className="flex items-center gap-2 min-w-0">
            <CuentaloLogo className="w-5 h-5 text-white shrink-0" />
            <span className="font-display text-sm font-bold tracking-tight lowercase text-white">
              cuentalo
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.07] border border-white/[0.08] text-[11px] font-medium text-neutral-300 truncate">
              <Smartphone size={11} className="shrink-0" />
              <span>Vista teléfono</span>
            </span>
          </div>
        </div>

        {/* Strictly Portrait Presets */}
        <div
          role="group"
          aria-label="Tamaño de pantalla vertical"
          className="hidden md:flex items-center gap-1 p-1 rounded-full bg-[#161619] border border-white/[0.08]"
        >
          {PHONE_PRESETS.map((item) => {
            const active = item.id === preset.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPresetId(item.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-medium tabular-nums transition-colors ${
                  active
                    ? 'bg-white text-neutral-950 font-semibold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            aria-label="Recargar vista móvil"
            title="Recargar vista móvil"
            className="h-8 px-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-neutral-200 inline-flex items-center gap-1.5 transition-colors"
          >
            <RotateCw size={13} />
            <span className="hidden sm:inline">Recargar</span>
          </button>

          <a
            href="/cuentalo.apk"
            download="Cuentalo.apk"
            className="h-8 px-3 rounded-full bg-white hover:bg-neutral-200 text-neutral-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Download size={13} />
            <span>APK</span>
          </a>
        </div>
      </header>

      {/* Locked Centered Portrait Phone Stage (Zero Outer Scroll) */}
      <main
        ref={stageRef}
        className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden p-3 sm:p-5"
      >
        <div
          style={{
            width: Math.round(outerWidth * scale),
            height: Math.round(outerHeight * scale),
          }}
          className="relative shrink-0"
        >
          <div
            style={{
              width: outerWidth,
              height: outerHeight,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
            className="relative rounded-[48px] bg-[#141417] border border-white/[0.14] p-[8px] shadow-[0_36px_96px_-24px_rgba(0,0,0,0.95),0_0_0_1px_rgba(255,255,255,0.04)]"
          >
            {/* Subtle decorative hardware keys */}
            <div
              aria-hidden="true"
              className="absolute -left-[3px] top-28 w-[3px] h-10 rounded-l bg-[#2A2A30]"
            />
            <div
              aria-hidden="true"
              className="absolute -left-[3px] top-44 w-[3px] h-14 rounded-l bg-[#2A2A30]"
            />
            <div
              aria-hidden="true"
              className="absolute -right-[3px] top-36 w-[3px] h-16 rounded-r bg-[#2A2A30]"
            />

            {/* Inner Phone Screen (Portrait Only) */}
            <div className="w-full h-full rounded-[40px] bg-[#0C0C0E] overflow-hidden flex flex-col relative">
              {/* Status Bar + Camera Cutout */}
              <div className="h-8 px-6 bg-[#0C0C0E] flex items-center justify-between shrink-0 text-[11px] font-semibold text-white/85 tabular-nums border-b border-white/[0.04]">
                <span>{clock}</span>
                <div
                  aria-hidden="true"
                  className="w-20 h-4 rounded-full bg-[#161619] border border-white/[0.08]"
                />
                <div className="flex items-center gap-1.5 text-white/80">
                  <Wifi size={12} />
                  <div
                    aria-hidden="true"
                    className="w-5 h-2.5 rounded-[3px] border border-white/60 p-[1.5px] flex items-center"
                  >
                    <div className="w-full h-full rounded-[1px] bg-white" />
                  </div>
                </div>
              </div>

              {/* Real Interactive Cuéntalo App in Mobile Mode */}
              <div className="flex-1 min-h-0 w-full bg-[#0C0C0E] relative overflow-hidden">
                <iframe
                  key={reloadKey}
                  name={MOBILE_PREVIEW_FRAME_NAME}
                  src="/"
                  title="Cuéntalo — App móvil interactiva"
                  allow="microphone; camera; clipboard-read; clipboard-write"
                  className="w-full h-full border-0 block bg-[#0C0C0E]"
                />
              </div>

              {/* Bottom Home Indicator */}
              <div
                aria-hidden="true"
                className="h-5 bg-[#0C0C0E] flex items-center justify-center shrink-0 border-t border-white/[0.04]"
              >
                <div className="w-28 h-1 rounded-full bg-white/25" />
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default MobilePreviewPage;
