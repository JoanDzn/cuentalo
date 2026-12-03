import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Transaction, TransactionType, RateData, Wallet, RecurringTransaction } from '../types';
import { ArrowLeftRight, ArrowUpRight, ArrowDownRight, Home, Moon, Sun, Calendar, ChevronLeft, ChevronRight, TrendingUp, Repeat, Coins, User, Calculator, Eye, EyeOff, Clock } from 'lucide-react';
import TransactionListModal from './TransactionListModal';
import WalletsSection from './WalletsSection';
import { DinoWorkspace } from './DinoWorkspace';
import CurrencyConverterModal from './CurrencyConverterModal';
import CuentaloLogo from './CuentaloLogo';
import DinoIcon from './DinoIcon';
import { useCurrencyPreference } from '../hooks/useCurrencyPreference';
import { computeAccountBalances, isLegacySavingsTx, getVenezuelaDateParts } from '../utils/financeUtils';

type SlideMode = 'recent' | 'history' | 'assistant' | 'calculator';
const SLIDES: SlideMode[] = ['recent', 'history', 'assistant', 'calculator'];

const slideVariants = {
    enter: (dir: number) => ({ opacity: 0, x: dir * 40 }),
    center: { opacity: 1, x: 0 },
    exit: (dir: number) => ({ opacity: 0, x: -dir * 40 }),
};

interface DashboardProps {
    transactions: Transaction[];
    wallets?: Wallet[];
    onCreateWallet?: (wallet: Partial<Wallet>) => Promise<void>;
    onUpdateWallet?: (id: string, updates: Partial<Wallet>) => Promise<void>;
    onDeleteWallet?: (id: string) => Promise<void>;
    onEditTransaction: (t: Transaction) => void;
    isDarkMode: boolean;
    toggleTheme: () => void;
    rates: RateData;
    onProfileClick: () => void;
    onSubscriptionsClick: () => void;
    onFixedIncomeClick: () => void;
    onCalculatorClick: () => void;
    onRatesClick: () => void;
    loading?: boolean;
    userId?: string;
    userName?: string;
    userPhotoUrl?: string;
    hideBottomNav?: boolean;
    tourActive?: boolean;
    recurringItems?: RecurringTransaction[];
    onUpdateRecurring?: (items: RecurringTransaction[]) => void;
    onAddCalculatorTransaction?: (data: { amount: number; type: 'expense' | 'income'; description: string; currency: 'USD' | 'VES' | 'EUR' }) => void;
    onDinoDataMutated?: () => Promise<void> | void;
}

const RecurringCTA = ({
    onExpenseClick,
    onIncomeClick,
    onDinoClick,
    onCalculatorClick,
}: {
    onExpenseClick: () => void;
    onIncomeClick: () => void;
    onDinoClick: () => void;
    onCalculatorClick: () => void;
}) => {
    const [page, setPage] = useState(0);

    const slides = [
        {
            title: 'Gastos Fijos',
            icon: <Repeat size={18} strokeWidth={2.1} className="text-rose-500" />,
            action: onExpenseClick,
        },
        {
            title: 'Ingresos Fijos',
            icon: <TrendingUp size={18} strokeWidth={2.1} className="text-emerald-500" />,
            action: onIncomeClick,
        },
        {
            title: 'Cuéntale a Dino',
            icon: <DinoIcon className="w-[18px] h-[18px] text-neutral-900 dark:text-white" />,
            action: onDinoClick,
        },
        {
            title: 'Calculadora',
            icon: <Calculator size={18} strokeWidth={2.1} className="text-neutral-900 dark:text-white" />,
            action: onCalculatorClick,
        },
    ];

    useEffect(() => {
        const interval = setInterval(() => setPage(prev => (prev + 1) % slides.length), 6000);
        return () => clearInterval(interval);
    }, [slides.length]);

    const swipeStartX = useRef<number | null>(null);
    const swipeMoved = useRef(false);

    const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
        swipeStartX.current = e.touches[0].clientX;
        swipeMoved.current = false;
        e.stopPropagation(); // prevent parent from swiping
    };
    const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
        if (swipeStartX.current === null) return;
        if (Math.abs(e.touches[0].clientX - swipeStartX.current) > 10) swipeMoved.current = true;
    };
    const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
        if (swipeStartX.current === null) return;
        const diff = e.changedTouches[0].clientX - swipeStartX.current;
        if (Math.abs(diff) > 40) {
            if (diff < 0) setPage(prev => (prev + 1) % slides.length);
            else setPage(prev => (prev - 1 + slides.length) % slides.length);
        }
        swipeStartX.current = null;
    };

    const current = slides[page];

    return (
        <div id="recurring-carousel" className="w-full">
            <div
                className="h-[52px] bg-white dark:bg-[#18181B] rounded-2xl px-4 relative flex items-center cursor-pointer border border-neutral-200/70 dark:border-white/[0.06] hover:border-neutral-300 dark:hover:border-white/15 active:scale-[0.99] transition-colors"
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
                onClick={() => { if (!swipeMoved.current) current.action(); }}
            >
                <div className="w-full flex items-center justify-between gap-2 relative z-20 pointer-events-none">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 flex items-center justify-center shrink-0">
                            {current.icon}
                        </span>
                        <h3 className="text-sm font-bold text-neutral-900 dark:text-white leading-none truncate">
                            {current.title}
                        </h3>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                        <div className="flex items-center gap-1 pointer-events-auto">
                            {slides.map((_, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    aria-label={slides[i].title}
                                    onClick={(e) => { e.stopPropagation(); setPage(i); }}
                                    className={`h-1 rounded-full transition-all duration-300 ${page === i ? 'bg-gray-900 dark:bg-white w-4 opacity-80' : 'bg-gray-200 dark:bg-gray-700 w-1'}`}
                                />
                            ))}
                        </div>
                        <ChevronRight size={16} className="text-neutral-400 dark:text-neutral-500 shrink-0" />
                    </div>
                </div>
            </div>
        </div>
    );
};


// Helper to format date consistent with user timezone expectation (stripping time)
const formatDate = (dateStep: string) => {
    if (!dateStep) return '';
    // Handle both ISO strings (T separator) and simple dates
    const cleanDate = dateStep.split('T')[0];
    const [year, month, day] = cleanDate.split('-');
    return `${day}/${month}/${year}`;
};

const Dashboard: React.FC<DashboardProps> = ({
    transactions,
    wallets = [],
    onCreateWallet = async () => {},
    onUpdateWallet = async () => {},
    onDeleteWallet = async () => {},
    onEditTransaction,
    isDarkMode,
    toggleTheme,
    rates,
    onProfileClick,
    onSubscriptionsClick,
    onFixedIncomeClick,
    onCalculatorClick,
    onRatesClick,
    loading = false,
    userId,
    userName,
    userPhotoUrl,
    hideBottomNav = false,
    tourActive = false,
    recurringItems = [],
    onUpdateRecurring,
    onAddCalculatorTransaction,
    onDinoDataMutated
}) => {
    const [viewMode, setViewMode] = useState<SlideMode>('recent');
    const [prevViewMode, setPrevViewMode] = useState<SlideMode>('recent');
    const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
    const [hideBalances, setHideBalances] = useState(false);
    const [avatarFailed, setAvatarFailed] = useState(false);
    const [profileGreeting, setProfileGreeting] = useState<{ prefix: string; name: string; isNight: boolean } | null>(null);
    const greetingShownRef = useRef(false);

    useEffect(() => {
        setAvatarFailed(false);
    }, [userPhotoUrl]);

    // Show a brief greeting pill vertically centered next to the profile avatar 2 seconds after page load
    useEffect(() => {
        if (greetingShownRef.current) return;
        const firstName = (userName || '').trim().split(/\s+/)[0];
        if (!firstName) return;

        let hideTimer: ReturnType<typeof setTimeout> | null = null;
        const showTimer = setTimeout(() => {
            greetingShownRef.current = true;
            const hour = new Date().getHours();
            const isNight = hour < 5 || hour >= 19;
            const dayPart = hour >= 5 && hour < 12 ? 'mañana' : hour >= 12 && hour < 19 ? 'tarde' : 'noche';

            let variant = 0;
            try {
                const prev = parseInt(sessionStorage.getItem('cuentalo_greeting_variant') || '0', 10);
                variant = Number.isNaN(prev) ? 0 : (prev + 1) % 2;
                sessionStorage.setItem('cuentalo_greeting_variant', String(variant));
            } catch {}

            setProfileGreeting({
                prefix: variant === 0 ? 'Hola,' : `Feliz ${dayPart},`,
                name: firstName,
                isNight,
            });
            hideTimer = setTimeout(() => setProfileGreeting(null), 4500);
        }, 2000);

        return () => {
            clearTimeout(showTimer);
            if (hideTimer) clearTimeout(hideTimer);
        };
    }, [userName]);
    const changeView = (mode: SlideMode) => { setPrevViewMode(viewMode); setViewMode(mode); };

    useEffect(() => {
        if (tourActive && viewMode !== 'recent') {
            setPrevViewMode(viewMode);
            setViewMode('recent');
        }
    }, [tourActive, viewMode]);

    const walletMap = useMemo(() => {
        const map = new Map<string, Wallet>();
        wallets.forEach(w => map.set(w.id, w));
        return map;
    }, [wallets]);

    const selectedWallet = selectedWalletId ? walletMap.get(selectedWalletId) || null : null;

    // 4-Slide horizontal swipe (Resumen -> Historial -> Calculadora -> Asistente)
    const tabSwipeStart = useRef<{ x: number; y: number } | null>(null);
    const swipeContainerRef = useRef<HTMLDivElement>(null);
    const onRootPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'mouse' && e.buttons !== 1) return;
        tabSwipeStart.current = { x: e.clientX, y: e.clientY };
    };
    const onRootPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!tabSwipeStart.current) return;
        const dx = e.clientX - tabSwipeStart.current.x;
        const dy = e.clientY - tabSwipeStart.current.y;
        tabSwipeStart.current = null;
        if (Math.abs(dx) < 75 || Math.abs(dx) < Math.abs(dy) * 2) return;
        const currentIdx = SLIDES.indexOf(viewModeRef.current);
        if (dx < 0 && currentIdx < SLIDES.length - 1) {
            setPrevViewMode(viewModeRef.current);
            setViewMode(SLIDES[currentIdx + 1]);
        } else if (dx > 0 && currentIdx > 0) {
            setPrevViewMode(viewModeRef.current);
            setViewMode(SLIDES[currentIdx - 1]);
        }
    };
    const viewModeRef = useRef(viewMode);
    useEffect(() => { viewModeRef.current = viewMode; }, [viewMode]);
    const [historyPeriod, setHistoryPeriod] = useState<'day' | 'week' | 'month'>('month');
    const [historyCalendarOpen, setHistoryCalendarOpen] = useState(false);
    const venezuelaToday = useMemo(() => getVenezuelaDateParts(), []);
    const todayLocalYMD = venezuelaToday.ymd;
    const [historyAnchorDate, setHistoryAnchorDate] = useState<string>(todayLocalYMD);
    const [historyCalendarView, setHistoryCalendarView] = useState<{ year: number; month: number }>(() => ({
        year: venezuelaToday.year,
        month: venezuelaToday.month - 1,
    }));
    const [modalOpen, setModalOpen] = useState(false);
    const [modalType, setModalType] = useState<TransactionType | 'all'>('expense');

    const [showSecondary, setShowSecondary] = useState(false);
    const [primaryCurrency] = useCurrencyPreference(userId);
    const isVES = primaryCurrency === 'VES';

    // Sort transactions globally
    const getTransactionTimestamp = (t: Transaction) => {
        if (t.createdAt) {
            const ts = new Date(t.createdAt).getTime();
            if (!isNaN(ts)) return ts;
        }
        if (!t.date) return 0;
        const d = new Date(t.date);
        if (!isNaN(d.getTime())) return d.getTime();
        return 0;
    };

    const allSortedTransactions = useMemo(() => {
        return [...transactions].sort((a, b) => getTransactionTimestamp(b) - getTransactionTimestamp(a));
    }, [transactions]);

    const sortedTransactions = useMemo(() => {
        if (!selectedWalletId) return allSortedTransactions;
        return allSortedTransactions.filter(t => t.walletId === selectedWalletId);
    }, [allSortedTransactions, selectedWalletId]);

    const txDatesSet = useMemo(() => {
        const set = new Set<string>();
        sortedTransactions.forEach(t => {
            if (t.date) set.add(t.date.split('T')[0]);
        });
        return set;
    }, [sortedTransactions]);

    const { historyTransactions, historyPeriodLabel, historyButtonLabel } = useMemo(() => {
        const parseYMD = (ymd: string) => {
            const [y, m, d] = ymd.split('-').map(Number);
            return new Date(y, (m || 1) - 1, d || 1);
        };
        const toYMD = (d: Date) =>
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

        const anchor = parseYMD(historyAnchorDate);
        const monthsShort = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
        const monthsFull = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

        if (historyPeriod === 'day') {
            const list = sortedTransactions.filter(t => t.date && t.date.split('T')[0] === historyAnchorDate);
            const label = historyAnchorDate === todayLocalYMD
                ? `Hoy • ${anchor.getDate()} ${monthsShort[anchor.getMonth()]}`
                : `${anchor.getDate()} ${monthsShort[anchor.getMonth()]} ${anchor.getFullYear()}`;
            return {
                historyTransactions: list,
                historyPeriodLabel: label,
                historyButtonLabel: `${anchor.getDate()} ${monthsShort[anchor.getMonth()]}`,
            };
        }

        if (historyPeriod === 'week') {
            // Monday-based week containing anchor
            const dow = anchor.getDay(); // 0=Sun..6=Sat
            const diffToMon = dow === 0 ? -6 : 1 - dow;
            const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffToMon);
            const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
            const startYMD = toYMD(start);
            const endYMD = toYMD(end);
            const list = sortedTransactions.filter(t => {
                const d = t.date?.split('T')[0];
                return Boolean(d && d >= startYMD && d <= endYMD);
            });
            const label = `${start.getDate()} ${monthsShort[start.getMonth()]} – ${end.getDate()} ${monthsShort[end.getMonth()]}`;
            return {
                historyTransactions: list,
                historyPeriodLabel: label,
                historyButtonLabel: `${monthsShort[anchor.getMonth()]} ${anchor.getFullYear()}`,
            };
        }

        // month
        const mk = `${historyCalendarView.year}-${String(historyCalendarView.month + 1).padStart(2, '0')}`;
        const list = sortedTransactions.filter(t => t.date && t.date.startsWith(mk));
        return {
            historyTransactions: list,
            historyPeriodLabel: `${monthsFull[historyCalendarView.month]} ${historyCalendarView.year}`,
            historyButtonLabel: `${monthsShort[historyCalendarView.month]} ${historyCalendarView.year}`,
        };
    }, [sortedTransactions, historyPeriod, historyAnchorDate, historyCalendarView, todayLocalYMD]);

    const currentMonthKey = venezuelaToday.monthKey;
    const currentMonthTransactions = useMemo(
        () => sortedTransactions.filter(t => t.date && t.date.startsWith(currentMonthKey)),
        [sortedTransactions, currentMonthKey]
    );

    // Balance helpers
    const vesAmount = (t: Transaction) => {
        if (t.originalCurrency === 'VES' && t.originalAmount != null) return t.originalAmount;
        if (t.rateValue && t.rateValue > 0) return t.amount * t.rateValue;
        return t.amount * rates.bcv;
    };

    const isNativeVesWallet = selectedWallet?.currency === 'VES';
    const isCryptoWallet = selectedWallet?.type === 'crypto';
    const effectiveIsVES = selectedWallet ? isNativeVesWallet : isVES;

    const { balanceUSD, balanceVES } = useMemo(
        () => computeAccountBalances(wallets, selectedWallet, allSortedTransactions, rates),
        [wallets, selectedWallet, allSortedTransactions, rates]
    );

    const balancePrimary = effectiveIsVES ? balanceVES : balanceUSD;
    const balanceSecondary = effectiveIsVES ? balanceUSD : balanceVES;

    const currentMonthIncome = useMemo(
        () => currentMonthTransactions.reduce(
            (acc, t) => t.type === 'income' && !isLegacySavingsTx(t) ? acc + t.amount : acc,
            0
        ),
        [currentMonthTransactions]
    );

    const currentMonthExpense = useMemo(
        () => currentMonthTransactions.reduce(
            (acc, t) => t.type === 'expense' && !isLegacySavingsTx(t) ? acc + t.amount : acc,
            0
        ),
        [currentMonthTransactions]
    );

    const headerTitle = useMemo(() => {
        if (viewMode === 'history') return 'Historial';
        if (viewMode === 'calculator') return 'Calculadora';
        if (viewMode === 'assistant') return 'Dino';
        return 'Cuentalo';
    }, [viewMode]);

    const slideDirection = SLIDES.indexOf(viewMode) >= SLIDES.indexOf(prevViewMode) ? 1 : -1;

    return (
        <>
            <div
                ref={swipeContainerRef}
                className="w-full max-w-2xl mx-auto h-full flex flex-col px-6 pt-5 pb-0 font-sans relative"
                onPointerDown={onRootPointerDown}
                onPointerUp={onRootPointerUp}
            >
                {/* Header: Monochrome SVG Logo aligned left + Dynamic Title per Slide + Profile on right */}
                <div className="flex items-center justify-between mb-4 pt-2">
                    <div className="flex items-center gap-3">
                        <CuentaloLogo className="w-8 h-8 text-neutral-900 dark:text-white shrink-0 transition-colors" />
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
                            {headerTitle}
                        </h1>
                    </div>
                    <div className="relative h-10 flex items-center justify-end">
                        {/* Stretched pill extending smoothly from behind the circular profile avatar */}
                        <AnimatePresence>
                            {profileGreeting && (
                                <motion.div
                                    initial={{ width: 40, opacity: 0 }}
                                    animate={{
                                        width: 'auto',
                                        opacity: 1,
                                        transition: {
                                            width: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
                                            opacity: { duration: 0.25, ease: 'easeOut' },
                                        },
                                    }}
                                    exit={{
                                        width: 40,
                                        opacity: 0,
                                        transition: {
                                            width: { duration: 0.9, ease: [0.4, 0, 0.2, 1] },
                                            opacity: { duration: 0.45, delay: 0.45, ease: 'easeIn' },
                                        },
                                    }}
                                    className="pointer-events-none absolute right-0 top-0 h-10 z-10 rounded-full overflow-hidden bg-white dark:bg-[#18181B] border border-neutral-200/80 dark:border-white/[0.1] shadow-[0_6px_20px_rgba(0,0,0,0.08)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.4)] flex items-center"
                                >
                                    <motion.div
                                        initial={{ opacity: 0, x: 14 }}
                                        animate={{
                                            opacity: 1,
                                            x: 0,
                                            transition: { duration: 0.34, delay: 0.12, ease: 'easeOut' },
                                        }}
                                        exit={{
                                            opacity: 0,
                                            x: 16,
                                            transition: { duration: 0.55, delay: 0, ease: 'easeInOut' },
                                        }}
                                        className="flex items-center gap-1.5 pl-3.5 pr-12 whitespace-nowrap"
                                    >
                                        {profileGreeting.isNight ? (
                                            <Moon size={12} className="text-neutral-400 shrink-0" />
                                        ) : (
                                            <Sun size={12} className="text-neutral-400 shrink-0" />
                                        )}
                                        <span className="text-xs leading-none">
                                            <span className="font-medium text-neutral-500 dark:text-neutral-400">
                                                {profileGreeting.prefix}{' '}
                                            </span>
                                            <span className="font-semibold text-neutral-950 dark:text-white">
                                                {profileGreeting.name}
                                            </span>
                                        </span>
                                    </motion.div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <button
                            id="profile-btn"
                            onClick={() => {
                                setProfileGreeting(null);
                                onProfileClick();
                            }}
                            aria-label="Perfil de usuario"
                            className="relative z-20 w-10 h-10 rounded-full overflow-hidden bg-neutral-200/70 dark:bg-neutral-900 border border-neutral-300/50 dark:border-white/[0.1] flex items-center justify-center text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-colors"
                        >
                            {userPhotoUrl && !avatarFailed ? (
                                <img
                                    src={userPhotoUrl}
                                    alt={userName || 'Perfil'}
                                    onError={() => setAvatarFailed(true)}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <User size={19} />
                            )}
                        </button>
                    </div>
                </div>

                <div className="flex-1 relative min-h-0 -mx-6 overflow-hidden">
                    <AnimatePresence initial={false} mode="popLayout" custom={slideDirection}>
                        {viewMode === 'recent' ? (
                            <motion.div
                                key="recent"
                                custom={slideDirection}
                                variants={slideVariants}
                                initial="enter"
                                animate="center"
                                exit="exit"
                                transition={{ duration: 0.22, ease: 'easeOut' }}
                                className="absolute inset-0"
                            >
                                <div className="h-full px-6 pt-3 pb-24 relative z-0">
                                    {/* Left-Aligned Balance Hero + Vertically Centered Accounts Dropdown on the right */}
                                    <div id="balance-card" className="mb-4 text-left flex items-center justify-between gap-3 px-1 relative z-40">
                                        <div className="flex flex-col items-start min-w-0 flex-1">
                                            <div className="inline-flex items-center gap-1.5 mb-1">
                                                <span className="text-neutral-500 dark:text-neutral-400 text-xs font-semibold uppercase tracking-wider">
                                                    {selectedWallet ? selectedWallet.name : 'Balance Total'}
                                                </span>
                                                <button
                                                    onClick={() => setShowSecondary(s => !s)}
                                                    aria-label="Alternar moneda"
                                                    className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
                                                >
                                                    <ArrowLeftRight size={12} />
                                                </button>
                                                <button
                                                    onClick={() => setHideBalances(h => !h)}
                                                    aria-label={hideBalances ? 'Mostrar saldo' : 'Ocultar saldo'}
                                                    className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
                                                >
                                                    {hideBalances ? <EyeOff size={12} /> : <Eye size={12} />}
                                                </button>
                                            </div>

                                            {!showSecondary ? (
                                                <div
                                                    className={`font-extrabold tracking-tighter tabular-nums w-full flex justify-start items-baseline gap-1.5 ${
                                                        effectiveIsVES
                                                            ? Math.abs(balancePrimary) > 9999 ? 'text-4xl md:text-5xl' : 'text-5xl md:text-6xl'
                                                            : 'text-5xl md:text-6xl'
                                                    } ${balancePrimary >= 0 ? 'text-neutral-950 dark:text-white' : 'text-rose-500'}`}
                                                >
                                                    <span className="flex items-baseline">
                                                        {!hideBalances && balancePrimary < 0 && '-'}
                                                        {!effectiveIsVES && !isCryptoWallet && !hideBalances && '$'}
                                                        {hideBalances
                                                            ? '••••••'
                                                            : Math.abs(balancePrimary).toLocaleString(effectiveIsVES ? 'es-ES' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </span>
                                                    {effectiveIsVES && !hideBalances && <span className="text-2xl md:text-3xl font-bold text-neutral-400">Bs</span>}
                                                    {isCryptoWallet && !hideBalances && <span className="text-2xl md:text-3xl font-bold text-neutral-400">USDT</span>}
                                                </div>
                                            ) : (
                                                <div
                                                    className={`font-extrabold tracking-tighter tabular-nums w-full flex justify-start items-baseline gap-1.5 ${
                                                        !effectiveIsVES
                                                            ? Math.abs(balanceSecondary) > 9999 ? 'text-4xl md:text-5xl' : 'text-5xl md:text-6xl'
                                                            : 'text-5xl md:text-6xl'
                                                    } ${balanceSecondary >= 0 ? 'text-neutral-950 dark:text-white' : 'text-rose-500'}`}
                                                >
                                                    <span className="flex items-baseline">
                                                        {!hideBalances && balanceSecondary < 0 && '-'}
                                                        {effectiveIsVES && !hideBalances && '$'}
                                                        {hideBalances
                                                            ? '••••••'
                                                            : Math.abs(balanceSecondary).toLocaleString(effectiveIsVES ? 'en-US' : 'es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </span>
                                                    {!effectiveIsVES && !hideBalances && <span className="text-2xl md:text-3xl font-bold text-neutral-400">Bs</span>}
                                                </div>
                                            )}

                                            {/* Left-aligned secondary equivalence */}
                                            <div className="mt-1 flex items-center justify-start text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                                                <button
                                                    onClick={() => setShowSecondary(s => !s)}
                                                    className="hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors"
                                                >
                                                    {hideBalances
                                                        ? '••••'
                                                        : !showSecondary
                                                        ? (effectiveIsVES
                                                            ? `≈ ${balanceSecondary < 0 ? '-' : ''}$${Math.abs(balanceSecondary).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`
                                                            : `≈ ${balanceSecondary < 0 ? '-' : ''}${Math.abs(balanceSecondary).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs`)
                                                        : (effectiveIsVES
                                                            ? `≈ ${balancePrimary < 0 ? '-' : ''}${Math.abs(balancePrimary).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs`
                                                            : isCryptoWallet
                                                                ? `≈ ${balancePrimary < 0 ? '-' : ''}${Math.abs(balancePrimary).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`
                                                                : `≈ ${balancePrimary < 0 ? '-' : ''}$${Math.abs(balancePrimary).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`)}
                                                </button>
                                            </div>
                                        </div>

                                        <div id="accounts-dropdown-anchor" className="shrink-0">
                                            <WalletsSection
                                                variant="dropdown"
                                                wallets={wallets}
                                                transactions={allSortedTransactions}
                                                bcvRate={rates.bcv}
                                                selectedWalletId={selectedWalletId}
                                                onSelectWallet={setSelectedWalletId}
                                                onCreateWallet={onCreateWallet}
                                                onUpdateWallet={onUpdateWallet}
                                                onDeleteWallet={onDeleteWallet}
                                            />
                                        </div>
                                    </div>

                                    {/* Compact Metric Duo: Ingresos / Gastos */}
                                    <div className="grid grid-cols-2 gap-2.5 mb-3 w-full px-1">
                                        <button
                                            onClick={() => { setModalType('income'); setModalOpen(true); }}
                                            aria-label="Ingresos"
                                            title="Ingresos"
                                            className="flex items-center justify-between bg-white dark:bg-[#18181B] px-4 py-3 rounded-2xl border border-neutral-200/70 dark:border-white/[0.06] hover:border-neutral-300 dark:hover:border-white/15 transition-colors cursor-pointer"
                                        >
                                            <span className="text-lg md:text-xl font-bold text-neutral-900 dark:text-white tracking-tight tabular-nums">
                                                {hideBalances ? '••••' : `$${currentMonthIncome.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
                                            </span>
                                            <ArrowUpRight size={22} strokeWidth={2.2} className="text-emerald-500 shrink-0" />
                                        </button>

                                        <button
                                            onClick={() => { setModalType('expense'); setModalOpen(true); }}
                                            aria-label="Gastos"
                                            title="Gastos"
                                            className="flex items-center justify-between bg-white dark:bg-[#18181B] px-4 py-3 rounded-2xl border border-neutral-200/70 dark:border-white/[0.06] hover:border-neutral-300 dark:hover:border-white/15 transition-colors cursor-pointer"
                                        >
                                            <span className="text-lg md:text-xl font-bold text-neutral-900 dark:text-white tracking-tight tabular-nums">
                                                {hideBalances ? '••••' : `$${currentMonthExpense.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
                                            </span>
                                            <ArrowDownRight size={22} strokeWidth={2.2} className="text-rose-500 shrink-0" />
                                        </button>
                                    </div>

                                    {/* Quick Action Bar */}
                                    <div className="w-full px-1 mb-4">
                                        <RecurringCTA
                                            onExpenseClick={onSubscriptionsClick}
                                            onIncomeClick={onFixedIncomeClick}
                                            onDinoClick={() => changeView('assistant')}
                                            onCalculatorClick={() => changeView('calculator')}
                                        />
                                    </div>

                                    {/* Accounts Large Square Cards Carousel */}
                                    <div id="recent-transactions-section" className="mt-1">
                                        <WalletsSection
                                            variant="cards"
                                            wallets={wallets}
                                            transactions={allSortedTransactions}
                                            bcvRate={rates.bcv}
                                            selectedWalletId={selectedWalletId}
                                            onSelectWallet={setSelectedWalletId}
                                            onCreateWallet={onCreateWallet}
                                            onUpdateWallet={onUpdateWallet}
                                            onDeleteWallet={onDeleteWallet}
                                            hideBalances={hideBalances}
                                        />
                                    </div>
                                </div>
                            </motion.div>
                        ) : viewMode === 'history' ? (
                            <motion.div
                                key="history"
                                custom={slideDirection}
                                variants={slideVariants}
                                initial="enter"
                                animate="center"
                                exit="exit"
                                transition={{ duration: 0.22, ease: 'easeOut' }}
                                className="absolute inset-0 flex flex-col px-6 pt-3"
                            >
                                {/* Top filter bar: Día / Semana / Mes + Calendar button */}
                                <div className="flex items-center justify-between gap-2 mb-4 relative z-30">
                                    <div className="bg-neutral-200/75 dark:bg-[#18181B] border border-neutral-300/40 dark:border-white/[0.06] p-1 rounded-xl flex items-center">
                                        {(['day', 'week', 'month'] as const).map((period) => (
                                            <button
                                                key={period}
                                                type="button"
                                                onClick={() => setHistoryPeriod(period)}
                                                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                                    historyPeriod === period
                                                        ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-sm'
                                                        : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
                                                }`}
                                            >
                                                {period === 'day' ? 'Día' : period === 'week' ? 'Semana' : 'Mes'}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Calendar trigger */}
                                    <div className="relative">
                                        <button
                                            type="button"
                                            onClick={() => setHistoryCalendarOpen(v => !v)}
                                            aria-label="Abrir calendario"
                                            aria-expanded={historyCalendarOpen}
                                            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors border ${
                                                historyCalendarOpen
                                                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-transparent'
                                                    : 'bg-neutral-200/75 dark:bg-[#18181B] text-neutral-800 dark:text-neutral-200 border-neutral-300/40 dark:border-white/[0.06] hover:border-neutral-300 dark:hover:border-white/15'
                                            }`}
                                        >
                                            <Calendar size={14} />
                                            <span className="capitalize">{historyButtonLabel}</span>
                                        </button>

                                        <AnimatePresence>
                                            {historyCalendarOpen && (
                                                <>
                                                    <div
                                                        className="fixed inset-0 z-30"
                                                        onClick={() => setHistoryCalendarOpen(false)}
                                                    />
                                                    <motion.div
                                                        initial={{ opacity: 0, y: -6, scale: 0.97 }}
                                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                                        exit={{ opacity: 0, y: -6, scale: 0.97 }}
                                                        transition={{ duration: 0.16 }}
                                                        onPointerDown={(e) => e.stopPropagation()}
                                                        className="absolute right-0 mt-2 w-72 rounded-2xl bg-white dark:bg-[#18181B] border border-neutral-200 dark:border-white/10 shadow-2xl p-3.5 z-40"
                                                    >
                                                        {(() => {
                                                            const monthsFull = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
                                                            const { year, month } = historyCalendarView;
                                                            const firstDayOfMonth = new Date(year, month, 1);
                                                            const daysInMonth = new Date(year, month + 1, 0).getDate();
                                                            const startOffset = (firstDayOfMonth.getDay() + 6) % 7; // Monday = 0
                                                            const cells: Array<number | null> = [
                                                                ...Array(startOffset).fill(null),
                                                                ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
                                                            ];

                                                            const shiftMonth = (delta: number) => {
                                                                const next = new Date(year, month + delta, 1);
                                                                const nextY = next.getFullYear();
                                                                const nextM = next.getMonth();
                                                                setHistoryCalendarView({ year: nextY, month: nextM });
                                                                if (historyPeriod === 'month') {
                                                                    setHistoryAnchorDate(`${nextY}-${String(nextM + 1).padStart(2, '0')}-01`);
                                                                }
                                                            };

                                                            return (
                                                                <>
                                                                    {/* Month navigation */}
                                                                    <div className="flex items-center justify-between mb-3">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => shiftMonth(-1)}
                                                                            aria-label="Mes anterior"
                                                                            className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-white/10 text-neutral-700 dark:text-neutral-200 transition-colors"
                                                                        >
                                                                            <ChevronLeft size={16} />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setHistoryPeriod('month');
                                                                                setHistoryAnchorDate(`${year}-${String(month + 1).padStart(2, '0')}-01`);
                                                                                setHistoryCalendarOpen(false);
                                                                            }}
                                                                            className="text-xs font-bold text-neutral-950 dark:text-white hover:opacity-75 transition-opacity"
                                                                        >
                                                                            {monthsFull[month]} {year}
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => shiftMonth(1)}
                                                                            aria-label="Mes siguiente"
                                                                            className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-white/10 text-neutral-700 dark:text-neutral-200 transition-colors"
                                                                        >
                                                                            <ChevronRight size={16} />
                                                                        </button>
                                                                    </div>

                                                                    {/* Weekday headers */}
                                                                    <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
                                                                        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((wd) => (
                                                                            <span key={wd} className="text-[10px] font-semibold text-neutral-400">
                                                                                {wd}
                                                                            </span>
                                                                        ))}
                                                                    </div>

                                                                    {/* Days grid */}
                                                                    <div className="grid grid-cols-7 gap-1">
                                                                        {cells.map((day, idx) => {
                                                                            if (!day) return <div key={`empty-${idx}`} className="h-8" />;
                                                                            const ymd = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                                                            const isSelected = historyPeriod === 'day' && historyAnchorDate === ymd;
                                                                            const isToday = ymd === todayLocalYMD;
                                                                            const hasTx = txDatesSet.has(ymd);

                                                                            return (
                                                                                <button
                                                                                    key={ymd}
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setHistoryAnchorDate(ymd);
                                                                                        setHistoryPeriod('day');
                                                                                        setHistoryCalendarOpen(false);
                                                                                    }}
                                                                                    className={`relative h-8 rounded-lg text-xs font-semibold flex flex-col items-center justify-center transition-colors ${
                                                                                        isSelected
                                                                                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                                                                                            : isToday
                                                                                                ? 'bg-neutral-100 dark:bg-white/10 text-neutral-950 dark:text-white'
                                                                                                : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/[0.06]'
                                                                                    }`}
                                                                                >
                                                                                    <span>{day}</span>
                                                                                    {hasTx && (
                                                                                        <span className={`w-1 h-1 rounded-full mt-0.5 ${
                                                                                            isSelected
                                                                                                ? 'bg-white dark:bg-neutral-950'
                                                                                                : 'bg-neutral-500 dark:bg-neutral-400'
                                                                                        }`} />
                                                                                    )}
                                                                                </button>
                                                                            );
                                                                        })}
                                                                    </div>

                                                                    {/* Quick footer actions */}
                                                                    <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-neutral-100 dark:border-white/[0.08]">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setHistoryPeriod('month');
                                                                                setHistoryAnchorDate(`${year}-${String(month + 1).padStart(2, '0')}-01`);
                                                                                setHistoryCalendarOpen(false);
                                                                            }}
                                                                            className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-colors"
                                                                        >
                                                                            Todo el mes
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                const ve = getVenezuelaDateParts();
                                                                                setHistoryCalendarView({ year: ve.year, month: ve.month - 1 });
                                                                                setHistoryAnchorDate(ve.ymd);
                                                                                setHistoryCalendarOpen(false);
                                                                            }}
                                                                            className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-white/[0.08] text-neutral-900 dark:text-white hover:bg-neutral-200 dark:hover:bg-white/[0.14] transition-colors"
                                                                        >
                                                                            Hoy
                                                                        </button>
                                                                    </div>
                                                                </>
                                                            );
                                                        })()}
                                                    </motion.div>
                                                </>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                </div>

                                {/* Subheader: MOVIMIENTOS + active range */}
                                <div className="flex items-center justify-between px-1 mb-2.5">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                                        Movimientos
                                    </span>
                                    <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 capitalize">
                                        {historyPeriodLabel} · {historyTransactions.length}
                                    </span>
                                </div>

                                <div className="flex-1 relative min-h-0 -mx-4 px-4">
                                    {/* Bottom fade for History */}
                                    <div className="absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-[#F5F5F5] dark:from-[#0C0C0E] to-transparent pointer-events-none z-10" />

                                    <div className="h-full overflow-y-auto scrollable-list space-y-3 pt-1 pb-32 relative z-0">
                                        {historyTransactions.length === 0 ? (
                                            <p className="text-center py-20 text-sm text-neutral-500">
                                                No hay movimientos en este período.
                                            </p>
                                        ) : historyTransactions.map(t => (
                                            <div
                                                key={t.id}
                                                onClick={() => onEditTransaction(t)}
                                                className="bg-white dark:bg-[#18181B] p-3.5 rounded-2xl flex items-center justify-between cursor-pointer border border-neutral-200/70 dark:border-white/[0.06] hover:border-neutral-300 dark:hover:border-white/15 transition-colors duration-150"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className={`w-8 h-8 flex items-center justify-center shrink-0 ${t.category === 'Ahorro' || t.category === 'Savings'
                                                        ? 'text-neutral-900 dark:text-white'
                                                        : t.type === 'income'
                                                            ? 'text-emerald-500'
                                                            : 'text-rose-500'
                                                        }`}>
                                                        {t.category === 'Ahorro' || t.category === 'Savings'
                                                            ? <Coins size={23} />
                                                            : t.type === 'income'
                                                                ? <ArrowUpRight size={25} strokeWidth={2.2} />
                                                                : <ArrowDownRight size={25} strokeWidth={2.2} />}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-sm text-neutral-900 dark:text-white capitalize truncate">{t.description}</div>
                                                        <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                                                            <span>{formatDate(t.date)}</span>
                                                            {t.walletId && walletMap.get(t.walletId) && (
                                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-semibold text-[10px] bg-neutral-100 dark:bg-white/[0.07] text-neutral-600 dark:text-neutral-300">
                                                                    {walletMap.get(t.walletId)?.name}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex flex-col items-end shrink-0 ml-3 tabular-nums">
                                                    <div className={`font-bold text-sm ${t.type === 'income' ? 'text-emerald-500' : 'text-neutral-900 dark:text-white'}`}>
                                                        {t.type === 'income' ? '+' : '-'}${t.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                    </div>
                                                    {t.originalCurrency === 'VES' && (
                                                        <div className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium mt-0.5">
                                                            {vesAmount(t).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </motion.div>
                        ) : viewMode === 'calculator' ? (
                            <motion.div
                                key="calculator"
                                custom={slideDirection}
                                variants={slideVariants}
                                initial="enter"
                                animate="center"
                                exit="exit"
                                transition={{ duration: 0.22, ease: 'easeOut' }}
                                className="absolute inset-0 px-6 pb-24 flex flex-col justify-center"
                            >
                                <CurrencyConverterModal
                                    isOpen={true}
                                    embedded={true}
                                    onClose={() => changeView('recent')}
                                    onAddTransaction={onAddCalculatorTransaction}
                                />
                            </motion.div>
                        ) : (
                            <motion.div
                                key="assistant"
                                custom={slideDirection}
                                variants={slideVariants}
                                initial="enter"
                                animate="center"
                                exit="exit"
                                transition={{ duration: 0.22, ease: 'easeOut' }}
                                className="absolute inset-0 flex flex-col px-6 pt-1"
                            >
                                <DinoWorkspace
                                    transactions={allSortedTransactions}
                                    wallets={wallets}
                                    rates={rates}
                                    userId={userId}
                                    userName={userName}
                                    onDataMutated={onDinoDataMutated}
                                />
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            {/* Unified Bottom 4-Slide Navigation Bar with Central Microphone Dock */}
            <div className={`fixed bottom-6 left-0 right-0 z-[44] flex justify-center items-center pointer-events-none w-full px-5 transition-all duration-150 ${hideBottomNav ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}`}>
                <div className={`w-full max-w-[400px] h-16 rounded-[22px] bg-white/95 dark:bg-[#1C1C20]/95 backdrop-blur-xl border border-neutral-200/80 dark:border-white/[0.08] shadow-[0_14px_36px_rgba(0,0,0,0.14)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.55)] grid grid-cols-5 items-center px-2 relative ${hideBottomNav ? 'pointer-events-none' : 'pointer-events-auto'}`}>
                    {/* Slide 1: Resumen (Casita) */}
                    <button
                        onClick={() => changeView('recent')}
                        aria-label="Resumen"
                        title="Resumen"
                        className={`relative h-full w-full flex items-center justify-center transition-colors ${
                            viewMode === 'recent'
                                ? 'text-neutral-950 dark:text-white'
                                : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'
                        }`}
                    >
                        {viewMode === 'recent' && (
                            <motion.div
                                layoutId="bottom-nav-indicator"
                                className="absolute top-0 w-8 h-1 rounded-b-full bg-neutral-950 dark:bg-white"
                                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            />
                        )}
                        <motion.div
                            animate={{ scale: viewMode === 'recent' ? 1.18 : 1 }}
                            transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                        >
                            <Home size={21} strokeWidth={viewMode === 'recent' ? 2.3 : 1.8} />
                        </motion.div>
                    </button>

                    {/* Slide 2: Historial */}
                    <button
                        id="history-tab"
                        onClick={() => changeView('history')}
                        aria-label="Historial"
                        title="Historial"
                        className={`relative h-full w-full flex items-center justify-center transition-colors ${
                            viewMode === 'history'
                                ? 'text-neutral-950 dark:text-white'
                                : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'
                        }`}
                    >
                        {viewMode === 'history' && (
                            <motion.div
                                layoutId="bottom-nav-indicator"
                                className="absolute top-0 w-8 h-1 rounded-b-full bg-neutral-950 dark:bg-white"
                                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            />
                        )}
                        <motion.div
                            animate={{ scale: viewMode === 'history' ? 1.18 : 1 }}
                            transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                        >
                            <Clock size={21} strokeWidth={viewMode === 'history' ? 2.3 : 1.8} />
                        </motion.div>
                    </button>

                    {/* Center slot: Reserved for elevated VoiceInput Microphone button */}
                    <div className="w-16 h-16 pointer-events-none" />

                    {/* Slide 3: Dino */}
                    <button
                        id="dino-tab"
                        onClick={() => changeView('assistant')}
                        aria-label="Dino"
                        title="Dino"
                        className={`relative h-full w-full flex items-center justify-center transition-colors ${
                            viewMode === 'assistant'
                                ? 'text-neutral-950 dark:text-white'
                                : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'
                        }`}
                    >
                        {viewMode === 'assistant' && (
                            <motion.div
                                layoutId="bottom-nav-indicator"
                                className="absolute top-0 w-8 h-1 rounded-b-full bg-neutral-950 dark:bg-white"
                                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            />
                        )}
                        <motion.div
                            animate={{ scale: viewMode === 'assistant' ? 1.18 : 1 }}
                            transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                        >
                            <DinoIcon className="w-[19px] h-[19px]" />
                        </motion.div>
                    </button>

                    {/* Slide 4: Calculadora */}
                    <button
                        id="calculator-shortcut"
                        onClick={() => changeView('calculator')}
                        aria-label="Calculadora"
                        title="Calculadora"
                        className={`relative h-full w-full flex items-center justify-center transition-colors ${
                            viewMode === 'calculator'
                                ? 'text-neutral-950 dark:text-white'
                                : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'
                        }`}
                    >
                        {viewMode === 'calculator' && (
                            <motion.div
                                layoutId="bottom-nav-indicator"
                                className="absolute top-0 w-8 h-1 rounded-b-full bg-neutral-950 dark:bg-white"
                                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            />
                        )}
                        <motion.div
                            animate={{ scale: viewMode === 'calculator' ? 1.18 : 1 }}
                            transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                        >
                            <Calculator size={21} strokeWidth={viewMode === 'calculator' ? 2.3 : 1.8} />
                        </motion.div>
                    </button>
                </div>
            </div>

            <TransactionListModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                transactions={sortedTransactions}
                type={modalType}
                title={modalType === 'income' ? 'Ingresos' : modalType === 'expense' ? 'Gastos' : 'Movimientos'}
                onEditTransaction={onEditTransaction}
                rates={rates}
                recurringItems={recurringItems}
                onUpdateRecurring={onUpdateRecurring}
            />
        </>
    );
};

export default Dashboard;