import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Mic, Check, X, Keyboard, Camera, Edit2, Image as ImageIcon, Wallet as WalletIcon } from 'lucide-react';
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion';
import { parseExpenseVoiceCommand, analyzeReceiptImage } from '../services/geminiService';
import { findInstitution } from '../utils/institutions';
import { AppState, ExpenseAnalysis, Wallet } from '../types';

export const matchWalletByHint = (
  wallets: Wallet[],
  analysis: Partial<ExpenseAnalysis>,
  fallbackWalletId?: string | null,
  rawText?: string
): string | null => {
  if (!wallets || wallets.length === 0) return fallbackWalletId || null;

  const hints = [analysis.wallet_hint, analysis.bank, rawText, analysis.description]
    .filter((h): h is string => Boolean(h && h.trim()))
    .map((h) => h.trim().toLowerCase());

  for (const hint of hints) {
    // 1. Direct case-insensitive name or institutionCode match
    const direct = wallets.find((w) => {
      const wName = w.name.toLowerCase();
      const wCode = (w.institutionCode || '').toLowerCase();
      return (
        wName === hint ||
        wName.includes(hint) ||
        hint.includes(wName) ||
        (wCode && (wCode === hint || hint.includes(wCode)))
      );
    });
    if (direct) return direct.id;

    // 2. Match via unified institutions catalog (handles full official names, SUDEBAN codes, aliases)
    const inst = findInstitution(null, hint);
    if (inst) {
      const byInst = wallets.find(
        (w) =>
          (w.institutionCode || '').toLowerCase() === inst.code ||
          w.name.toLowerCase().includes(inst.code) ||
          w.name.toLowerCase().includes(inst.name.toLowerCase()) ||
          (inst.shortName && w.name.toLowerCase().includes(inst.shortName.toLowerCase()))
      );
      if (byInst) return byInst.id;
    }

    // 3. Crypto generic keyword fallback
    if (hint.includes('usdt') || hint.includes('tether')) {
      const cryptoWallets = wallets.filter((w) => w.type === 'crypto');
      if (cryptoWallets.length === 1) return cryptoWallets[0].id;
    }
  }

  // 4. Smart currency fallback so transactions don't get orphaned (walletId: null) when the user only has one matching wallet
  if (fallbackWalletId) return fallbackWalletId;

  if (analysis.rate_type === 'usdt') {
    const cryptoWallets = wallets.filter((w) => w.type === 'crypto');
    if (cryptoWallets.length === 1) return cryptoWallets[0].id;
  }

  if (analysis.currency === 'VES') {
    const vesWallets = wallets.filter((w) => w.currency === 'VES');
    if (vesWallets.length === 1) return vesWallets[0].id;
    const defaultVes = vesWallets.find((w) => w.isDefault);
    if (defaultVes) return defaultVes.id;
  } else if (analysis.currency === 'USD') {
    const usdWallets = wallets.filter((w) => w.currency === 'USD');
    if (usdWallets.length === 1) return usdWallets[0].id;
    const defaultUsd = usdWallets.find((w) => w.isDefault);
    if (defaultUsd) return defaultUsd.id;
  }

  if (wallets.length === 1) return wallets[0].id;
  const defaultWallet = wallets.find((w) => w.isDefault);
  return defaultWallet ? defaultWallet.id : null;
};

type VoiceModalState = AppState | 'VALIDATING' | 'TYPING' | 'SCAN_PICKER';

interface VoiceInputProps {
  onExpenseAdded: (expense: ExpenseAnalysis & { walletId?: string | null }) => Promise<void> | void;
  wallets?: Wallet[];
  onMissionsClick?: () => void;
  onRequestEdit?: (expense: ExpenseAnalysis & { walletId?: string | null }) => void;
  onMicHoldChange?: (isHolding: boolean) => void;
  children?: React.ReactNode;
}

const VoiceInput: React.FC<VoiceInputProps> = ({ onExpenseAdded, wallets = [], onRequestEdit, onMicHoldChange, children }) => {
  const [state, setState] = useState<VoiceModalState>('IDLE');
  const [transcript, setTranscript] = useState('');
  const [inputText, setInputText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [analyzedData, setAnalyzedData] = useState<ExpenseAnalysis | null>(null);
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const selectedWalletIdRef = useRef<string | null>(null);

  const selectWallet = (id: string | null) => {
    selectedWalletIdRef.current = id;
    setSelectedWalletId(id);
  };

  const isDragging = useRef(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const leftOpacity = useTransform(x, [-70, -20], [1, 0]);
  const rightOpacity = useTransform(x, [20, 70], [0, 1]);
  const centerOpacity = useTransform(x, [-25, 0, 25], [0, 1, 0]);
  const btnScale = useTransform(y, [-80, 0], [1.25, 1]);

  const recognitionRef = useRef<any>(null);
  const processingRef = useRef(false);
  const isMountedRef = useRef(true);
  const stateRef = useRef<VoiceModalState>(state);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const scheduleTimer = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      if (isMountedRef.current) fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        try { recognitionRef.current.abort(); } catch {}
        recognitionRef.current = null;
      }
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current.clear();
    };
  }, []);

  // ─── Image compression & native device camera / gallery upload ────────────

  const compressReceiptDataUrl = (dataUrl: string, maxDim = 960, quality = 0.76): Promise<string> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(dataUrl);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || processingRef.current) return;
    processingRef.current = true;
    setState('PROCESSING');

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const rawBase64 = reader.result as string;
        const compressed = await compressReceiptDataUrl(rawBase64);
        const result = await analyzeReceiptImage(compressed);
        if (!isMountedRef.current) return;
        const explicitWalletId = selectedWalletIdRef.current;
        const matchedWalletId = explicitWalletId ?? matchWalletByHint(wallets, result, null);
        selectWallet(matchedWalletId);
        await onExpenseAdded({ ...result, walletId: matchedWalletId });
        if (!isMountedRef.current) return;
        setState('SUCCESS');
        scheduleTimer(resetState, 1500);
      } catch (err: any) {
        if (!isMountedRef.current) return;
        setErrorMessage(err?.message || 'No pude leer o guardar el recibo');
        setState('ERROR');
        scheduleTimer(() => resetState(), 6000);
      }
    };
    reader.onerror = () => {
      if (!isMountedRef.current) return;
      setErrorMessage('No se pudo leer la imagen seleccionada');
      setState('ERROR');
      processingRef.current = false;
      scheduleTimer(() => resetState(), 4000);
    };
    reader.readAsDataURL(file);
  };

  // ─── Voice recognition ─────────────────────────────────────────────────────

  const initializeRecognition = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return null;
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'es-ES';
    recognition.onstart = () => { processingRef.current = false; setTranscript(''); setErrorMessage(''); };
    recognition.onresult = (event: any) => {
      if (processingRef.current) return;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) interim += event.results[i][0].transcript;
      setTranscript(interim);
      if (event.results[event.results.length - 1].isFinal) {
        processValues(event.results[event.results.length - 1][0].transcript, 'voice');
      }
    };
    recognition.onerror = (event: any) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      const errMap: Record<string, string> = {
        'not-allowed': 'Permiso de micrófono bloqueado en el navegador',
        'service-not-allowed': 'Reconocimiento de voz bloqueado en este navegador',
        'audio-capture': 'No se detectó ningún micrófono',
        'network': 'Sin conexión con el servicio de voz del navegador',
      };
      setErrorMessage(errMap[event.error] || 'No te entendí bien, intenta de nuevo');
      setState('ERROR');
    };
    recognition.onend = () => {
      scheduleTimer(() => { if (!processingRef.current && stateRef.current === 'LISTENING') setState('IDLE'); }, 500);
    };
    return recognition;
  };

  const startListening = () => {
    if (processingRef.current) return;
    const recognition = initializeRecognition();
    if (recognition) {
      recognitionRef.current = recognition;
      setState('LISTENING');
      try { recognition.start(); } catch { setState('ERROR'); }
    } else {
      setErrorMessage('Tu navegador no soporta dictado por voz. Escribe el movimiento.');
      setState('TYPING');
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.abort();
    }
    resetState();
  };

  const processValues = async (text: string, _source: 'voice' | 'text') => {
    if (processingRef.current) return;
    processingRef.current = true;
    setState('PROCESSING');
    try {
      const result = await parseExpenseVoiceCommand(text);
      if (!isMountedRef.current) return;
      const explicitWalletId = selectedWalletIdRef.current;
      const matchedWalletId = explicitWalletId ?? matchWalletByHint(wallets, result, null, text);
      selectWallet(matchedWalletId);
      await onExpenseAdded({ ...result, walletId: matchedWalletId });
      if (!isMountedRef.current) return;
      setState('SUCCESS');
      scheduleTimer(() => resetState(), 1500);
    } catch (e: any) {
      if (!isMountedRef.current) return;
      setErrorMessage(e?.message || 'No se pudo guardar el movimiento');
      setState('ERROR');
      scheduleTimer(() => resetState(), 6000);
    }
  };

  const resetState = () => {
    setState('IDLE');
    setTranscript('');
    setInputText('');
    setErrorMessage('');
    setAnalyzedData(null);
    selectWallet(null);
    processingRef.current = false;
  };

  const selectedWallet = wallets.find((w) => w.id === selectedWalletId) || null;

  const renderWalletSelector = () => {
    if (!wallets || wallets.length === 0) return null;
    return (
      <div className="w-full mt-4">
        <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-2 flex items-center gap-1.5">
          <WalletIcon size={12} /> Cuenta
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => selectWallet(null)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              !selectedWalletId
                ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                : 'bg-neutral-50 dark:bg-[#1E1E22] text-neutral-600 dark:text-neutral-300 border-neutral-200/70 dark:border-white/[0.08] hover:border-neutral-400 dark:hover:border-white/20'
            }`}
          >
            {!selectedWalletId && <Check size={12} strokeWidth={2.5} />}
            <span>Auto</span>
          </button>
          {wallets.map((w) => {
            const active = selectedWalletId === w.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => selectWallet(w.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                    : 'bg-neutral-50 dark:bg-[#1E1E22] text-neutral-600 dark:text-neutral-300 border-neutral-200/70 dark:border-white/[0.08] hover:border-neutral-400 dark:hover:border-white/20'
                }`}
              >
                {active && <Check size={12} strokeWidth={2.5} />}
                <span>{w.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Hidden native device camera & gallery inputs */}
      <input
        ref={cameraInputRef}
        id="cuentalo-native-camera-input"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImageUpload}
        className="sr-only"
      />
      <input
        ref={galleryInputRef}
        id="cuentalo-native-gallery-input"
        type="file"
        accept="image/*"
        onChange={handleImageUpload}
        className="sr-only"
      />

      {/* ── Main Bottom Sheet (LISTENING / TYPING / SCAN_PICKER / PROCESSING / SUCCESS / ERROR / VALIDATING) ── */}
      {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {state !== 'IDLE' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (state === 'LISTENING') stopListening();
              else if (state !== 'PROCESSING') resetState();
            }}
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-md pointer-events-auto select-none"
          >
            <motion.div
              initial={{ y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 28, opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-white dark:bg-[#161619] rounded-t-[32px] sm:rounded-[32px] border border-neutral-200/80 dark:border-white/10 shadow-2xl p-6"
            >
              {/* Sheet Header */}
              <div className="flex items-start justify-between mb-5">
                <div>
                  <h2 className="text-lg font-bold text-neutral-950 dark:text-white tracking-tight">
                    {state === 'LISTENING' ? 'Registrar por voz' :
                      state === 'TYPING' ? 'Registrar movimiento' :
                        state === 'SCAN_PICKER' ? 'Escanear comprobante' :
                          state === 'PROCESSING' ? 'Analizando...' :
                            state === 'SUCCESS' ? 'Movimiento guardado' :
                              state === 'VALIDATING' ? 'Confirmar movimiento' : 'No se pudo registrar'}
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {state === 'LISTENING' ? 'Di el monto, concepto y moneda' :
                      state === 'TYPING' ? 'Escribe el monto, concepto y moneda' :
                        state === 'SCAN_PICKER' ? 'Usa la cámara de tu dispositivo o elige una captura' :
                          state === 'PROCESSING' ? 'Interpretando y guardando tu movimiento' :
                            state === 'SUCCESS' ? (selectedWallet ? `Guardado en ${selectedWallet.name}` : 'Registrado correctamente') :
                              state === 'VALIDATING' ? 'Revisa los datos antes de guardar' : (errorMessage || 'Intenta nuevamente')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => (state === 'LISTENING' ? stopListening() : resetState())}
                  aria-label="Cerrar"
                  className="p-2 rounded-full bg-neutral-100 dark:bg-white/[0.07] text-neutral-500 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/[0.14] transition-colors shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              {state === 'SCAN_PICKER' ? (
                <div>
                  <div className="grid grid-cols-2 gap-3">
                    <label
                      htmlFor="cuentalo-native-camera-input"
                      className="cursor-pointer py-5 px-4 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold text-sm flex flex-col items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                    >
                      <Camera size={24} strokeWidth={2.1} />
                      <span>Tomar foto</span>
                    </label>
                    <label
                      htmlFor="cuentalo-native-gallery-input"
                      className="cursor-pointer py-5 px-4 rounded-2xl bg-neutral-100 hover:bg-neutral-200 dark:bg-[#1E1E22] dark:hover:bg-white/[0.1] border border-neutral-200/70 dark:border-white/[0.08] text-neutral-900 dark:text-white font-semibold text-sm flex flex-col items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                    >
                      <ImageIcon size={24} strokeWidth={2.1} />
                      <span>Galería</span>
                    </label>
                  </div>
                  {renderWalletSelector()}
                </div>
              ) : state === 'VALIDATING' && analyzedData ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/60 dark:border-white/[0.06] flex items-center justify-between">
                    <div className="min-w-0">
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">{analyzedData.category}</p>
                      <p className="font-semibold text-neutral-950 dark:text-white text-base truncate mt-0.5">
                        {analyzedData.description || 'Sin descripción'}
                      </p>
                    </div>
                    <div className="text-right shrink-0 ml-3">
                      <div className="text-xl font-bold text-neutral-950 dark:text-white tabular-nums">
                        {analyzedData.currency === 'VES' ? 'Bs' : '$'} {analyzedData.amount}
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        {analyzedData.type === 'income' ? 'Ingreso' : 'Gasto'}
                      </span>
                    </div>
                  </div>
                  {renderWalletSelector()}
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const matched = selectedWalletIdRef.current ?? matchWalletByHint(wallets, analyzedData, null);
                        if (onRequestEdit) onRequestEdit({ ...analyzedData, walletId: matched });
                        resetState();
                      }}
                      className="py-3.5 px-4 rounded-2xl bg-neutral-100 hover:bg-neutral-200 dark:bg-[#1E1E22] dark:hover:bg-white/[0.1] text-neutral-900 dark:text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      <Edit2 size={16} /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (processingRef.current) return;
                        processingRef.current = true;
                        setState('PROCESSING');
                        try {
                          const matched = selectedWalletIdRef.current ?? matchWalletByHint(wallets, analyzedData, null);
                          await onExpenseAdded({ ...analyzedData, walletId: matched });
                          if (!isMountedRef.current) return;
                          setState('SUCCESS');
                          scheduleTimer(resetState, 1500);
                        } catch (err: any) {
                          if (!isMountedRef.current) return;
                          setErrorMessage(err?.message || 'No se pudo guardar el movimiento');
                          setState('ERROR');
                          scheduleTimer(() => resetState(), 6000);
                        }
                      }}
                      className="py-3.5 px-4 rounded-2xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
                    >
                      <Check size={16} /> Guardar
                    </button>
                  </div>
                </div>
              ) : state === 'LISTENING' ? (
                <div>
                  <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/60 dark:border-white/[0.06] flex items-center gap-4">
                    <div className="relative flex items-center justify-center shrink-0">
                      <span className="absolute -inset-1.5 border border-neutral-900/20 dark:border-white/25 rounded-full animate-ping opacity-50" />
                      <div className="w-12 h-12 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 rounded-full flex items-center justify-center">
                        <Mic size={20} strokeWidth={2.2} />
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Te escucho...</p>
                      <p className="text-sm font-medium text-neutral-950 dark:text-white mt-0.5 line-clamp-2">
                        {transcript || 'Ej: Gasté 15 dólares en pizza'}
                      </p>
                    </div>
                  </div>

                  {renderWalletSelector()}

                  <div className="grid grid-cols-2 gap-3 mt-5">
                    <button
                      type="button"
                      onClick={stopListening}
                      className="py-3.5 rounded-2xl bg-neutral-100 hover:bg-neutral-200 dark:bg-[#1E1E22] dark:hover:bg-white/[0.1] border border-neutral-200/60 dark:border-white/[0.06] text-neutral-900 dark:text-white font-semibold text-sm transition-colors"
                    >
                      Pausar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (recognitionRef.current) { recognitionRef.current.onend = null; recognitionRef.current.abort(); }
                        setState('TYPING');
                      }}
                      className="py-3.5 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      <Keyboard size={16} />
                      <span>Teclado</span>
                    </button>
                  </div>
                </div>
              ) : state === 'TYPING' ? (
                <form onSubmit={(e) => { e.preventDefault(); if (inputText.trim()) processValues(inputText, 'text'); }}>
                  <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/60 dark:border-white/[0.06] focus-within:border-neutral-400 dark:focus-within:border-white/25 transition-colors">
                    <input
                      autoFocus
                      type="text"
                      value={inputText}
                      onChange={e => setInputText(e.target.value)}
                      placeholder="Ej: Pizza $15"
                      className="w-full bg-transparent text-lg font-semibold outline-none text-neutral-950 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500"
                    />
                  </div>

                  {renderWalletSelector()}

                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    className="mt-5 w-full py-3.5 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold text-sm transition-colors disabled:opacity-40"
                  >
                    {selectedWallet ? `Guardar en ${selectedWallet.name}` : 'Guardar'}
                  </button>
                </form>
              ) : (
                <div className="py-6 flex flex-col items-center justify-center text-center">
                  {state === 'PROCESSING' && (
                    <div className="relative w-12 h-12 flex items-center justify-center">
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ repeat: Infinity, duration: 1.1, ease: 'linear' }}
                        className="absolute inset-0 border-2 border-neutral-950 dark:border-white border-t-transparent rounded-full"
                      />
                    </div>
                  )}
                  {state === 'SUCCESS' && (
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="w-16 h-16 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 rounded-full flex items-center justify-center"
                    >
                      <Check size={28} strokeWidth={2.5} />
                    </motion.div>
                  )}
                  {state === 'ERROR' && (
                    <div className="w-full flex flex-col items-center">
                      <div className="w-16 h-16 bg-neutral-100 dark:bg-[#1E1E22] border border-neutral-200 dark:border-white/10 text-neutral-950 dark:text-white rounded-full flex items-center justify-center">
                        <X size={26} strokeWidth={2} />
                      </div>
                      <div className="grid grid-cols-2 gap-3 mt-6 w-full">
                        <button
                          type="button"
                          onClick={startListening}
                          className="py-3.5 rounded-2xl bg-neutral-100 hover:bg-neutral-200 dark:bg-[#1E1E22] dark:hover:bg-white/[0.1] border border-neutral-200/60 dark:border-white/[0.06] text-neutral-900 dark:text-white font-semibold text-sm transition-colors"
                        >
                          Reintentar
                        </button>
                        <button
                          type="button"
                          onClick={() => { setErrorMessage(''); setState('TYPING'); }}
                          className="py-3.5 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                        >
                          <Keyboard size={16} />
                          <span>Teclado</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body
      )}

      {/* ── IDLE mic button ─────────────────────────────────────────────────── */}
      {state === 'IDLE' && (
        <div className="fixed bottom-10 left-0 right-0 z-[45] flex justify-center items-end pointer-events-none w-full px-6">
          <div className="grid grid-cols-3 items-end w-full max-w-2xl">
            <div className="col-span-1"></div>

            <div className="col-span-1 flex justify-center pointer-events-none">
              <motion.div
                drag
                dragConstraints={{ left: -100, right: 100, top: -150, bottom: 50 }}
                dragElastic={0.15}
                dragMomentum={false}
                dragSnapToOrigin
                style={{ x, y, scale: btnScale }}
                onPointerDown={() => onMicHoldChange?.(true)}
                onPointerUp={() => onMicHoldChange?.(false)}
                onPointerCancel={() => onMicHoldChange?.(false)}
                onDragStart={() => { isDragging.current = true; onMicHoldChange?.(true); }}
                onDragEnd={(_, info) => {
                  onMicHoldChange?.(false);
                  const ox = info.offset.x;
                  const oy = info.offset.y;
                  if (oy < -30) startListening();
                  else if (ox > 30) setState('TYPING');
                  else if (ox < -30) setState('SCAN_PICKER');
                  scheduleTimer(() => { isDragging.current = false; }, 100);
                }}
                onClick={() => {
                  if (!isDragging.current) startListening();
                }}
                id="voice-input-btn"
                className="w-16 h-16 bg-neutral-900 dark:bg-white border border-neutral-800 dark:border-white/90 shadow-[0_10px_28px_rgba(0,0,0,0.35)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.6)] text-white dark:text-neutral-950 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing z-50 pointer-events-auto transition-colors"
              >
                <div className="relative w-full h-full flex items-center justify-center">
                  <motion.div style={{ opacity: centerOpacity, position: 'absolute' }}><Mic size={26} /></motion.div>
                  <motion.div style={{ opacity: rightOpacity, position: 'absolute' }}><Keyboard size={26} /></motion.div>
                  <motion.div style={{ opacity: leftOpacity, position: 'absolute' }}><Camera size={26} /></motion.div>
                </div>
              </motion.div>
            </div>

            <div className="col-span-1 flex justify-end pointer-events-none md:pr-4">
              {children}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default VoiceInput;
