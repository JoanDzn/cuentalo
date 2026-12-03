import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ChevronLeft,
  Check,
  Camera,
  Image as ImageIcon,
  UserCircle,
  Moon,
  Sun,
  Landmark,
  Bitcoin,
  Banknote,
  Search,
  Plus,
  Trash2,
  Pencil,
  X,
  Compass,
  Wallet as WalletIcon,
} from 'lucide-react';
import { User, authService } from '../services/authService';
import { dbService } from '../services/dbService';
import { Currency, RateData, Wallet } from '../types';
import {
  CRYPTO_PLATFORMS,
  VENEZUELA_BANKS,
  InstitutionPreset,
  findInstitution,
  formatWalletBalance,
  getPopularInstitutions,
  searchInstitutions,
} from '../utils/institutions';
import { compressAvatarToDataUrl } from '../utils/avatarUtils';
import InstitutionLogo from './InstitutionLogo';
import CuentaloLogo from './CuentaloLogo';

interface AccountSetupWizardProps {
  user: User;
  rates: RateData;
  isDarkMode: boolean;
  onSetDarkMode: (dark: boolean) => void;
  onComplete: (result: { user: User; wallets: Wallet[] }) => void;
  onClose?: () => void;
}

type DraftCategory = 'bank' | 'crypto' | 'cash';

interface DraftWallet {
  localId: string;
  name: string;
  type: DraftCategory;
  currency: Currency;
  initialBalance: number;
  institutionCode: string | null;
}

const STEP_TRANSITION = {
  duration: 0.24,
  ease: [0.22, 1, 0.36, 1] as const,
};

const stepVariants = {
  enter: (dir: number) => ({ opacity: 0, x: dir >= 0 ? 28 : -28 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir >= 0 ? -28 : 28 }),
};

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Buenos días';
  if (hour >= 12 && hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function estimateTotalUsd(drafts: DraftWallet[], rates: RateData): number {
  const bcv = rates.bcv > 0 ? rates.bcv : 1;
  const total = drafts.reduce((acc, w) => {
    if (w.currency === 'VES') return acc + w.initialBalance / bcv;
    return acc + w.initialBalance;
  }, 0);
  return Number(total.toFixed(2));
}

function formatUsdCompact(amount: number): string {
  const abs = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

export const AccountSetupWizard: React.FC<AccountSetupWizardProps> = ({
  user,
  rates,
  isDarkMode,
  onSetDarkMode,
  onComplete,
  onClose,
}) => {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [direction, setDirection] = useState(1);

  // Step 1: Profile state
  const [name, setName] = useState(user.name || '');
  const [photoURL, setPhotoURL] = useState(user.photoURL || user.picture || '');
  const [profileError, setProfileError] = useState('');

  // Camera & gallery refs
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isMountedRef = useRef(true);
  const cameraOpenRef = useRef(false);

  // Step 2: Draft accounts state
  const [draftWallets, setDraftWallets] = useState<DraftWallet[]>([]);
  const [showWalletForm, setShowWalletForm] = useState(true);
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [walletType, setWalletType] = useState<DraftCategory>('bank');
  const [searchQuery, setSearchQuery] = useState('');
  const [walletName, setWalletName] = useState('');
  const [walletCurrency, setWalletCurrency] = useState<Currency>('VES');
  const [walletBalance, setWalletBalance] = useState('');
  const [institutionCode, setInstitutionCode] = useState<string | null>(null);
  const [walletError, setWalletError] = useState('');

  // Step 3: Submission state (tracks already-created localIds to stay idempotent on retry)
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const createdWalletsMapRef = useRef<Map<string, Wallet>>(new Map());
  const scrollBodyRef = useRef<HTMLDivElement>(null);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cameraOpenRef.current = false;
      stopCameraStream();
    };
  }, []);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [step]);

  const firstName = useMemo(() => {
    const clean = name.trim();
    if (!clean) return 'amigo';
    return clean.split(/\s+/)[0];
  }, [name]);

  const filteredInstitutions = useMemo(() => {
    if (walletType === 'cash') return [];
    if (!searchQuery.trim()) {
      return getPopularInstitutions(walletType, institutionCode);
    }
    return searchInstitutions(walletType, searchQuery);
  }, [walletType, searchQuery, institutionCode]);

  const estimatedTotalUsd = useMemo(
    () => estimateTotalUsd(draftWallets, rates),
    [draftWallets, rates]
  );

  // --- Photo handlers ---
  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileError('Selecciona un archivo de imagen válido.');
      return;
    }

    setProfileError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          setPhotoURL(compressAvatarToDataUrl(img));
        } catch {
          setProfileError('No se pudo procesar la imagen.');
        }
      };
      img.onerror = () => setProfileError('No se pudo leer la imagen seleccionada.');
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleOpenCamera = () => {
    setProfileError('');
    setCameraError('');
    // Always use the device's native camera picker instead of a custom in-app camera screen
    mobileCameraInputRef.current?.click();
  };

  const handleCaptureCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    try {
      const compressed = compressAvatarToDataUrl(video);
      cameraOpenRef.current = false;
      stopCameraStream();
      setShowCameraModal(false);
      setPhotoURL(compressed);
    } catch {
      setCameraError('No se pudo capturar la foto.');
    }
  };

  const handleCloseCamera = () => {
    cameraOpenRef.current = false;
    stopCameraStream();
    setShowCameraModal(false);
    setCameraError('');
  };

  // --- Draft wallet form helpers ---
  const resetWalletForm = (nextCategory: DraftCategory = 'bank') => {
    setEditingLocalId(null);
    setWalletType(nextCategory);
    setSearchQuery('');
    setWalletBalance('');
    setWalletError('');
    if (nextCategory === 'crypto') {
      setWalletCurrency('USD');
      setInstitutionCode(null);
      setWalletName('');
    } else if (nextCategory === 'cash') {
      setWalletCurrency('VES');
      setInstitutionCode(null);
      setWalletName('Efectivo Bs');
    } else {
      setWalletCurrency('VES');
      setInstitutionCode(null);
      setWalletName('');
    }
  };

  const handleCategoryChange = (nextType: DraftCategory) => {
    setWalletType(nextType);
    setSearchQuery('');
    setWalletError('');
    if (nextType === 'crypto') {
      setWalletCurrency('USD');
      if (!editingLocalId) {
        setInstitutionCode(null);
        setWalletName('');
      }
    } else if (nextType === 'cash') {
      setInstitutionCode(null);
      if (!editingLocalId) {
        setWalletCurrency('VES');
        setWalletName('Efectivo Bs');
      }
    } else if (!editingLocalId) {
      setWalletCurrency('VES');
      setInstitutionCode(null);
      setWalletName('');
    }
  };

  const handleSelectInstitution = (preset: InstitutionPreset) => {
    setInstitutionCode(preset.code);
    setWalletName(preset.name);
    setWalletCurrency(preset.category === 'crypto' ? 'USD' : preset.defaultCurrency);
    setWalletError('');
  };

  const buildDraftFromForm = (): DraftWallet | null => {
    const trimmed = walletName.trim();
    if (!trimmed) return null;

    const raw = walletBalance.trim().replace(',', '.');
    const parsed = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setWalletError('Ingresa un saldo válido (0 o mayor).');
      return null;
    }

    const finalCurrency: Currency = walletType === 'crypto' ? 'USD' : walletCurrency;
    const resolvedCode =
      walletType === 'cash'
        ? finalCurrency === 'VES'
          ? 'cash_ves'
          : 'cash_usd'
        : institutionCode || findInstitution(null, trimmed)?.code || null;

    return {
      localId: editingLocalId || `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed.slice(0, 50),
      type: walletType,
      currency: finalCurrency,
      initialBalance: Number(parsed.toFixed(2)),
      institutionCode: resolvedCode,
    };
  };

  const handleSaveDraftWallet = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setWalletError('');

    if (!walletName.trim()) {
      setWalletError('Elige un banco/plataforma o escribe el nombre de la cuenta.');
      return false;
    }

    const draft = buildDraftFromForm();
    if (!draft) return false;

    setDraftWallets((prev) => {
      if (editingLocalId) {
        return prev.map((w) => (w.localId === editingLocalId ? draft : w));
      }
      return [...prev, draft];
    });

    resetWalletForm('bank');
    setShowWalletForm(false);
    return true;
  };

  const handleEditDraftWallet = (draft: DraftWallet) => {
    setEditingLocalId(draft.localId);
    setWalletType(draft.type);
    setSearchQuery('');
    setWalletName(draft.name);
    setWalletCurrency(draft.type === 'crypto' ? 'USD' : draft.currency);
    setWalletBalance(draft.initialBalance ? String(draft.initialBalance) : '');
    setInstitutionCode(draft.institutionCode);
    setWalletError('');
    setShowWalletForm(true);
  };

  const handleDeleteDraftWallet = (localId: string) => {
    setDraftWallets((prev) => {
      const next = prev.filter((w) => w.localId !== localId);
      if (next.length === 0) {
        resetWalletForm('bank');
        setShowWalletForm(true);
      }
      return next;
    });
    if (editingLocalId === localId) {
      resetWalletForm('bank');
    }
  };

  // --- Navigation ---
  const goToStep = (next: 0 | 1 | 2) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const handleStep1Next = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setProfileError('Escribe cómo quieres que te llamemos.');
      return;
    }
    setProfileError('');
    goToStep(1);
  };

  const handleStep2Next = () => {
    setWalletError('');
    // If the user filled out a wallet in the form without tapping "Agregar cuenta", capture it seamlessly
    if (showWalletForm && walletName.trim()) {
      const saved = handleSaveDraftWallet();
      if (!saved) return;
    }
    goToStep(2);
  };

  const handleFinishSetup = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError('');

    try {
      // 1. Create any draft wallets that haven't been persisted yet (in parallel for speed)
      const createdWallets = await Promise.all(
        draftWallets.map(async (draft, i) => {
          const alreadyCreated = createdWalletsMapRef.current.get(draft.localId);
          if (alreadyCreated) return alreadyCreated;

          const created = await dbService.createWallet({
            name: draft.name,
            type: draft.type,
            currency: draft.currency,
            initialBalance: draft.initialBalance,
            color: '#18181B',
            icon: draft.type === 'crypto' ? 'bitcoin' : draft.type === 'cash' ? 'banknote' : 'landmark',
            institutionCode: draft.institutionCode,
            isDefault: i === 0,
          });
          createdWalletsMapRef.current.set(draft.localId, created);
          return created;
        })
      );

      // 2. Persist profile + mark onboardingCompleted=true in MongoDB (once and for all)
      const updatedUser = await authService.updateUserProfile({
        name: name.trim(),
        photoURL: photoURL || '',
        onboardingCompleted: true,
      });

      onComplete({ user: updatedUser, wallets: createdWallets });
    } catch (err: any) {
      console.error('Error finishing initial setup:', err);
      setSubmitError(
        err?.message || 'No pudimos guardar tu configuración. Revisa tu conexión e intenta de nuevo.'
      );
      setSubmitting(false);
    }
  };

  const hasPendingWalletInForm = showWalletForm && walletName.trim().length > 0;
  const canContinueStep2 = draftWallets.length > 0 || hasPendingWalletInForm;

  const getCurrencySubtitle = (w: DraftWallet) => {
    if (w.type === 'crypto') return 'USDT';
    return w.currency === 'VES' ? 'Bolívares' : 'Dólares';
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-[130] bg-[#F5F5F5] dark:bg-[#0C0C0E] text-neutral-950 dark:text-white flex flex-col sm:items-center sm:justify-center sm:p-6 overflow-hidden font-sans"
    >
      {/* Hidden photo inputs */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={mobileCameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* Main Responsive Shell: full-screen native app feel on mobile, crisp editorial card on desktop */}
      <div className="w-full h-full sm:h-auto sm:max-h-[88vh] sm:max-w-[500px] sm:rounded-[34px] sm:bg-white sm:dark:bg-[#161619] sm:border sm:border-neutral-200/80 sm:dark:border-white/[0.08] sm:shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="shrink-0 px-5 sm:px-7 pt-5 pb-3.5 flex items-center justify-between gap-3">
          <div className="w-9 flex items-center justify-start">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => goToStep((step - 1) as 0 | 1)}
                disabled={submitting}
                aria-label="Volver al paso anterior"
                className="w-9 h-9 rounded-full bg-white dark:bg-[#161619] sm:bg-neutral-100 sm:dark:bg-white/[0.07] border border-neutral-200/80 dark:border-white/[0.08] flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/80 dark:hover:bg-white/[0.12] transition-colors disabled:opacity-40"
              >
                <ChevronLeft size={18} />
              </button>
            ) : (
              <CuentaloLogo className="w-6 h-6 text-neutral-950 dark:text-white" />
            )}
          </div>

          {/* Monochrome 3-step segmented indicator */}
          <div className="flex items-center gap-1.5" aria-label={`Paso ${step + 1} de 3`}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === step
                    ? 'w-9 bg-neutral-950 dark:bg-white'
                    : i < step
                      ? 'w-4 bg-neutral-400 dark:bg-neutral-500'
                      : 'w-3 bg-neutral-300/80 dark:bg-white/15'
                }`}
              />
            ))}
          </div>

          <div className="min-w-[36px] flex items-center justify-end gap-1.5">
            <span className="text-xs font-semibold tabular-nums text-neutral-400 dark:text-neutral-500">
              {step + 1}/3
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                aria-label="Cerrar configuración inicial"
                className="w-8 h-8 rounded-full bg-white dark:bg-[#161619] sm:bg-neutral-100 sm:dark:bg-white/[0.07] border border-neutral-200/80 dark:border-white/[0.08] flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/80 dark:hover:bg-white/[0.12] transition-colors disabled:opacity-40"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Step Body */}
        <div
          ref={scrollBodyRef}
          className="flex-1 min-h-0 overflow-y-auto scrollable-list px-5 sm:px-7 pb-5"
        >
          <AnimatePresence mode="wait" custom={direction}>
            {/* ===================== STEP 1: PROFILE ===================== */}
            {step === 0 && (
              <motion.div
                key="setup-step-profile"
                custom={direction}
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={STEP_TRANSITION}
                className="space-y-5 pt-1"
              >
                <div>
                  <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-neutral-950 dark:text-white leading-tight">
                    Configura tu perfil
                  </h1>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                    Personaliza tu foto, nombre y apariencia antes de empezar.
                  </p>
                </div>

                {/* Avatar + Theme Switch (right of photo) + Live Greeting Card */}
                <div className="rounded-[26px] bg-white dark:bg-[#161619] sm:bg-neutral-50/90 sm:dark:bg-[#1C1C20]/70 border border-neutral-200/80 dark:border-white/[0.08] p-5 flex flex-col items-center text-center">
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center w-full mb-3">
                    <div />

                    {/* Centered Profile Photo */}
                    <div className="relative justify-self-center">
                      <div className="w-24 h-24 rounded-full bg-neutral-200/80 dark:bg-[#242429] border border-neutral-300/60 dark:border-white/10 flex items-center justify-center overflow-hidden shadow-sm">
                        {photoURL ? (
                          <img
                            src={photoURL}
                            alt={name || 'Tu perfil'}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <UserCircle size={46} className="text-neutral-400 dark:text-neutral-500" />
                        )}
                      </div>

                      {photoURL && (
                        <button
                          type="button"
                          onClick={() => setPhotoURL('')}
                          aria-label="Quitar foto"
                          className="absolute -top-1 -right-1 w-7 h-7 rounded-full bg-white dark:bg-[#1E1E22] border border-neutral-200 dark:border-white/15 text-neutral-500 dark:text-neutral-300 hover:text-rose-500 flex items-center justify-center shadow-sm transition-colors"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>

                    {/* Small Light / Dark Theme Switch right of profile photo */}
                    <div className="justify-self-end flex flex-col items-end gap-1">
                      <button
                        type="button"
                        onClick={() => onSetDarkMode(!isDarkMode)}
                        aria-label={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                        className="w-11 h-6 px-0.5 rounded-full bg-neutral-200 dark:bg-[#222226] border border-neutral-300/60 dark:border-white/[0.08] flex items-center transition-colors"
                      >
                        <motion.div
                          className="w-5 h-5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shadow-sm"
                          initial={false}
                          animate={{ x: isDarkMode ? 20 : 0 }}
                          transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                        >
                          {isDarkMode ? <Moon size={10} /> : <Sun size={10} />}
                        </motion.div>
                      </button>
                      <span className="text-[10px] font-medium text-neutral-400 dark:text-neutral-500 pr-0.5">
                        {isDarkMode ? 'Oscuro' : 'Claro'}
                      </span>
                    </div>
                  </div>

                  {/* Live dashboard greeting preview */}
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200/60 dark:border-white/[0.06] mb-4 max-w-full">
                    <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300 truncate">
                      {getTimeGreeting()}, <strong className="text-neutral-950 dark:text-white">{firstName}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 w-full">
                    <button
                      type="button"
                      onClick={handleOpenCamera}
                      className="py-2.5 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200/80 dark:bg-[#222226] dark:hover:bg-white/[0.1] border border-neutral-200/70 dark:border-white/[0.08] text-neutral-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Camera size={14} />
                      <span>Tomar foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="py-2.5 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200/80 dark:bg-[#222226] dark:hover:bg-white/[0.1] border border-neutral-200/70 dark:border-white/[0.08] text-neutral-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <ImageIcon size={14} />
                      <span>Galería</span>
                    </button>
                  </div>
                </div>

                {/* Name Input */}
                <div>
                  <label
                    htmlFor="setup-user-name"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5 px-1"
                  >
                    Tu nombre
                  </label>
                  <input
                    id="setup-user-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (profileError) setProfileError('');
                    }}
                    maxLength={80}
                    autoComplete="name"
                    placeholder="Ej: María Pérez"
                    className="w-full h-12 px-4 rounded-2xl bg-white dark:bg-[#161619] sm:bg-neutral-50 sm:dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-900 dark:focus:border-white/35 text-sm font-semibold text-neutral-950 dark:text-white placeholder:text-neutral-400 outline-none transition-colors"
                  />
                  {profileError && (
                    <p className="text-xs text-rose-500 mt-1.5 px-1">{profileError}</p>
                  )}
                </div>
              </motion.div>
            )}

            {/* ===================== STEP 2: ACCOUNTS ===================== */}
            {step === 1 && (
              <motion.div
                key="setup-step-accounts"
                custom={direction}
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={STEP_TRANSITION}
                className="space-y-4 pt-1"
              >
                <div>
                  <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-neutral-950 dark:text-white leading-tight">
                    Tus cuentas iniciales
                  </h1>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                    Agrega los bancos, crypto o efectivo que usas y su saldo actual.
                  </p>
                </div>

                {/* Live summary list of added accounts */}
                {draftWallets.length > 0 && (
                  <div className="rounded-[24px] bg-white dark:bg-[#161619] sm:bg-neutral-50 sm:dark:bg-[#1C1C20]/80 border border-neutral-200/80 dark:border-white/[0.08] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        {draftWallets.length === 1 ? '1 cuenta agregada' : `${draftWallets.length} cuentas agregadas`}
                      </span>
                      <span className="text-xs font-bold tabular-nums text-neutral-950 dark:text-white">
                        ≈ {formatUsdCompact(estimatedTotalUsd)}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {draftWallets.map((w) => (
                        <div
                          key={w.localId}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] sm:bg-white sm:dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.06]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <InstitutionLogo
                              institutionCode={w.institutionCode}
                              name={w.name}
                              type={w.type}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                                {w.name}
                              </div>
                              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                                {formatWalletBalance(w.initialBalance, w.currency, w.type)}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleEditDraftWallet(w)}
                              aria-label={`Editar ${w.name}`}
                              className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-200/70 dark:hover:bg-white/[0.08] transition-colors"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDraftWallet(w.localId)}
                              aria-label={`Quitar ${w.name}`}
                              className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {!showWalletForm && (
                      <button
                        type="button"
                        onClick={() => {
                          resetWalletForm('bank');
                          setShowWalletForm(true);
                        }}
                        className="w-full py-2.5 rounded-xl border border-dashed border-neutral-300 dark:border-white/15 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:border-neutral-500 dark:hover:border-white/35 hover:bg-neutral-100/60 dark:hover:bg-white/[0.04] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Plus size={14} />
                        <span>Agregar otra cuenta</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Account Builder Form */}
                {showWalletForm && (
                  <form
                    onSubmit={handleSaveDraftWallet}
                    className="rounded-[24px] bg-white dark:bg-[#161619] sm:bg-neutral-50/90 sm:dark:bg-[#1C1C20]/70 border border-neutral-200/80 dark:border-white/[0.08] p-4 space-y-3.5"
                  >
                    {draftWallets.length > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-950 dark:text-white">
                          {editingLocalId ? 'Editar cuenta' : 'Nueva cuenta'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            resetWalletForm('bank');
                            setShowWalletForm(false);
                          }}
                          className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}

                    {/* Category Tabs: Banco / Crypto / Efectivo */}
                    <div className="bg-neutral-100 dark:bg-[#222226] p-1 rounded-2xl grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'bank', label: 'Banco', icon: Landmark },
                          { id: 'crypto', label: 'Crypto', icon: Bitcoin },
                          { id: 'cash', label: 'Efectivo', icon: Banknote },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const active = walletType === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleCategoryChange(opt.id)}
                            className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                              active
                                ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
                                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                            }`}
                          >
                            <Icon size={13} strokeWidth={2.2} />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Institution Picker or Cash Presets */}
                    {walletType !== 'cash' ? (
                      <div className="space-y-2">
                        <div className="relative">
                          <Search
                            size={14}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                          />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={
                              walletType === 'crypto'
                                ? 'Buscar crypto (Binance, El Dorado...)'
                                : 'Buscar banco o código (Banesco, 0102, Zelle...)'
                            }
                            className="w-full pl-9 pr-8 py-2 rounded-xl bg-neutral-100/90 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-xs text-neutral-950 dark:text-white placeholder:text-neutral-400 outline-none transition-colors"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              aria-label="Limpiar búsqueda"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-white"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                            {searchQuery.trim() ? 'Resultados' : 'Más utilizados'}
                          </span>
                          {!searchQuery.trim() && (
                            <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                              {walletType === 'crypto' ? CRYPTO_PLATFORMS.length : VENEZUELA_BANKS.length} disponibles
                            </span>
                          )}
                        </div>

                        <div className="max-h-44 overflow-y-auto scrollable-list grid grid-cols-2 gap-1.5 pr-0.5">
                          {filteredInstitutions.length === 0 ? (
                            <div className="col-span-2 py-5 text-center text-xs text-neutral-500 dark:text-neutral-400">
                              Sin coincidencias. Puedes escribir el nombre abajo.
                            </div>
                          ) : (
                            filteredInstitutions.map((preset) => {
                              const selected = institutionCode === preset.code;
                              return (
                                <button
                                  key={preset.code}
                                  type="button"
                                  onClick={() => handleSelectInstitution(preset)}
                                  className={`flex items-center gap-2 p-2 rounded-2xl border text-left transition-all ${
                                    selected
                                      ? 'bg-neutral-950/5 dark:bg-white/10 border-neutral-900 dark:border-white/60'
                                      : 'bg-neutral-50 dark:bg-[#1E1E22] border-neutral-200/70 dark:border-white/[0.06] hover:border-neutral-400 dark:hover:border-white/20'
                                  }`}
                                >
                                  <InstitutionLogo preset={preset} size="sm" />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                                      {preset.shortName || preset.name}
                                    </div>
                                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                                      {preset.category === 'crypto'
                                        ? 'USDT'
                                        : preset.bankCode
                                          ? `${preset.bankCode} · ${preset.defaultCurrency}`
                                          : preset.defaultCurrency}
                                    </div>
                                  </div>
                                  {selected && (
                                    <Check size={13} className="text-neutral-950 dark:text-white shrink-0" strokeWidth={2.5} />
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { label: 'Efectivo Bs', cur: 'VES' as Currency, sub: 'Bolívares físicos' },
                          { label: 'Efectivo USD', cur: 'USD' as Currency, sub: 'Dólares en mano' },
                        ].map((opt) => {
                          const active = walletCurrency === opt.cur;
                          return (
                            <button
                              key={opt.cur}
                              type="button"
                              onClick={() => {
                                setWalletCurrency(opt.cur);
                                setWalletName(opt.label);
                                setWalletError('');
                              }}
                              className={`p-3 rounded-2xl border text-left transition-all flex items-center gap-2.5 ${
                                active
                                  ? 'bg-neutral-950/5 dark:bg-white/10 border-neutral-900 dark:border-white/60'
                                  : 'bg-neutral-50 dark:bg-[#1E1E22] border-neutral-200/70 dark:border-white/[0.06] hover:border-neutral-400 dark:hover:border-white/20'
                              }`}
                            >
                              <div className="w-8 h-8 rounded-xl bg-neutral-200/80 dark:bg-white/[0.08] flex items-center justify-center text-neutral-900 dark:text-white shrink-0">
                                <Banknote size={16} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-neutral-950 dark:text-white truncate">{opt.label}</div>
                                <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">{opt.sub}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Name Input */}
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
                        Nombre de la cuenta
                      </label>
                      <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] focus-within:border-neutral-400 dark:focus-within:border-white/25 transition-colors">
                        <InstitutionLogo
                          institutionCode={institutionCode}
                          name={walletName}
                          type={walletType}
                          size="xs"
                        />
                        <input
                          type="text"
                          value={walletName}
                          onChange={(e) => {
                            setWalletName(e.target.value);
                            if (walletError) setWalletError('');
                          }}
                          maxLength={50}
                          placeholder={
                            walletType === 'crypto'
                              ? 'Ej: Binance, El Dorado...'
                              : walletType === 'cash'
                                ? 'Ej: Efectivo USD...'
                                : 'Ej: Banesco, BDV, Zelle...'
                          }
                          className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-neutral-950 dark:text-white placeholder:text-neutral-400 outline-none py-1"
                        />
                      </div>
                    </div>

                    {/* Currency + Balance */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
                          Moneda
                        </label>
                        {walletType === 'crypto' ? (
                          <div className="h-[40px] px-3 rounded-xl bg-neutral-100 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.08] flex items-center justify-between text-xs font-bold text-neutral-950 dark:text-white">
                            <span>USDT</span>
                            <span className="text-[10px] font-medium text-neutral-500">Tether</span>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-1 p-1 h-[40px] rounded-xl bg-neutral-100 dark:bg-[#222226]">
                            {(['VES', 'USD'] as Currency[]).map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setWalletCurrency(c)}
                                className={`rounded-lg text-xs font-bold transition-all ${
                                  walletCurrency === c
                                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
                                    : 'text-neutral-500 dark:text-neutral-400'
                                }`}
                              >
                                {c === 'VES' ? 'Bs' : 'USD'}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
                          Saldo ({walletType === 'crypto' ? 'USDT' : walletCurrency === 'VES' ? 'Bs' : 'USD'})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          inputMode="decimal"
                          value={walletBalance}
                          onChange={(e) => {
                            setWalletBalance(e.target.value);
                            if (walletError) setWalletError('');
                          }}
                          placeholder="0.00"
                          className="w-full h-[40px] px-3 rounded-xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-xs font-bold text-neutral-950 dark:text-white tabular-nums outline-none transition-colors"
                        />
                      </div>
                    </div>

                    {walletError && (
                      <p className="text-xs text-rose-500">{walletError}</p>
                    )}

                    <button
                      type="submit"
                      disabled={!walletName.trim()}
                      className="w-full py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 dark:bg-white/[0.12] dark:hover:bg-white/[0.2] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-35"
                    >
                      <Plus size={14} />
                      <span>{editingLocalId ? 'Guardar cambios' : 'Agregar a mis cuentas'}</span>
                    </button>
                  </form>
                )}
              </motion.div>
            )}

            {/* ===================== STEP 3: READY SUMMARY ===================== */}
            {step === 2 && (
              <motion.div
                key="setup-step-ready"
                custom={direction}
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={STEP_TRANSITION}
                className="space-y-5 pt-2"
              >
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center mx-auto shadow-sm">
                    <Check size={22} strokeWidth={2.5} />
                  </div>
                  <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-neutral-950 dark:text-white">
                    Todo listo, {firstName}
                  </h1>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    Así arrancará tu espacio en Cuéntalo.
                  </p>
                </div>

                {/* Editorial Summary Card */}
                <div className="rounded-[26px] bg-white dark:bg-[#161619] sm:bg-neutral-50/90 sm:dark:bg-[#1C1C20]/80 border border-neutral-200/80 dark:border-white/[0.08] overflow-hidden">
                  {/* Profile Row */}
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-full bg-neutral-200 dark:bg-[#242429] border border-neutral-300/60 dark:border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                        {photoURL ? (
                          <img src={photoURL} alt={name} className="w-full h-full object-cover" />
                        ) : (
                          <UserCircle size={26} className="text-neutral-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-neutral-950 dark:text-white truncate">
                          {name.trim()}
                        </div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                          {user.email}
                        </div>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-neutral-100 dark:bg-white/[0.07] text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 shrink-0">
                      {isDarkMode ? <Moon size={11} /> : <Sun size={11} />}
                      <span>{isDarkMode ? 'Oscuro' : 'Claro'}</span>
                    </span>
                  </div>

                  <div className="h-px bg-neutral-200/70 dark:bg-white/[0.07]" />

                  {/* Accounts Block */}
                  <div className="p-4 space-y-3">
                    {draftWallets.length > 0 ? (
                      <>
                        <div className="flex items-baseline justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                            Balance inicial estimado
                          </span>
                          <span className="text-xl font-bold tracking-tight tabular-nums text-neutral-950 dark:text-white">
                            {formatUsdCompact(estimatedTotalUsd)}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {draftWallets.map((w) => (
                            <div
                              key={w.localId}
                              className="flex items-center justify-between gap-2.5 py-2 px-3 rounded-xl bg-neutral-50 dark:bg-[#1E1E22] sm:bg-white sm:dark:bg-[#161619] border border-neutral-200/60 dark:border-white/[0.06]"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <InstitutionLogo
                                  institutionCode={w.institutionCode}
                                  name={w.name}
                                  type={w.type}
                                  size="xs"
                                />
                                <div className="min-w-0">
                                  <span className="text-xs font-semibold text-neutral-950 dark:text-white truncate block">
                                    {w.name}
                                  </span>
                                  <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
                                    {getCurrencySubtitle(w)}
                                  </span>
                                </div>
                              </div>
                              <span className="text-xs font-bold tabular-nums text-neutral-950 dark:text-white shrink-0">
                                {formatWalletBalance(w.initialBalance, w.currency, w.type)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="py-3 flex items-center gap-3 text-left">
                        <div className="w-9 h-9 rounded-xl bg-neutral-100 dark:bg-white/[0.06] flex items-center justify-center text-neutral-500 shrink-0">
                          <WalletIcon size={17} />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                            Sin cuentas iniciales todavía
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            Podrás añadir tus bancos o wallets desde el inicio cuando quieras.
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Next up: Guided Tour hint */}
                <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white dark:bg-[#161619] sm:bg-neutral-50 sm:dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/[0.07]">
                  <Compass size={16} className="text-neutral-700 dark:text-neutral-300 shrink-0" />
                  <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-snug">
                    Al entrar iniciaremos una guía rápida para mostrarte dónde está cada herramienta.
                  </p>
                </div>

                {submitError && (
                  <p className="text-xs text-rose-500 text-center px-2">{submitError}</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Sticky Action Footer */}
        <div className="shrink-0 px-5 sm:px-7 py-4 border-t border-neutral-200/70 dark:border-white/[0.07] bg-[#F5F5F5]/95 dark:bg-[#0C0C0E]/95 sm:bg-transparent sm:dark:bg-transparent space-y-2">
          {step === 0 && (
            <button
              type="button"
              onClick={handleStep1Next}
              disabled={!name.trim()}
              className="w-full py-3.5 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-40"
            >
              <span>Continuar</span>
              <ArrowRight size={16} />
            </button>
          )}

          {step === 1 && (
            <>
              <button
                type="button"
                onClick={handleStep2Next}
                disabled={!canContinueStep2}
                className="w-full py-3.5 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-35"
              >
                <span>
                  {draftWallets.length > 0
                    ? `Continuar (${draftWallets.length})`
                    : hasPendingWalletInForm
                      ? 'Guardar cuenta y continuar'
                      : 'Continuar'}
                </span>
                <ArrowRight size={16} />
              </button>

              {draftWallets.length === 0 && (
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="w-full py-1.5 text-xs font-semibold text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
                >
                  Configurar cuentas después
                </button>
              )}
            </>
          )}

          {step === 2 && (
            <button
              type="button"
              onClick={handleFinishSetup}
              disabled={submitting}
              className="w-full py-3.5 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Preparando tu cuenta...</span>
                </>
              ) : (
                <>
                  <span>Entrar a Cuéntalo</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Desktop WebRTC Camera Capture Modal */}
      <AnimatePresence>
        {showCameraModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            onClick={handleCloseCamera}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-[28px] bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/10 overflow-hidden shadow-2xl p-5"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                  Tomar foto de perfil
                </h3>
                <button
                  type="button"
                  onClick={handleCloseCamera}
                  aria-label="Cerrar cámara"
                  className="p-1.5 rounded-full bg-neutral-100 dark:bg-white/[0.08] text-neutral-600 dark:text-neutral-300"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-black mb-4">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
                <div className="pointer-events-none absolute inset-4 rounded-full border border-white/40" />
              </div>

              {cameraError && (
                <p className="text-xs text-rose-500 text-center mb-3">{cameraError}</p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleCloseCamera}
                  className="py-3 rounded-2xl bg-neutral-100 dark:bg-[#1E1E22] text-neutral-800 dark:text-neutral-200 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleCaptureCamera}
                  className="py-3 rounded-2xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Camera size={14} />
                  <span>Capturar</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default AccountSetupWizard;
