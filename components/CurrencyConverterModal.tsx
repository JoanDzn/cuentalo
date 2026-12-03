import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Copy, Check, ChevronLeft, ChevronRight, TrendingDown, TrendingUp, Calendar, Loader2, RotateCcw } from 'lucide-react';
import { useExchangeRates, getRatesByDate, HistoricalRateResult } from '../services/exchangeRateService';
import { getVenezuelaTodayYMD } from '../utils/financeUtils';

interface CurrencyConverterModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Optional: called when user taps "Registrar" with a pre-filled transaction */
    onAddTransaction?: (data: { amount: number; type: 'expense' | 'income'; description: string; currency: 'USD' | 'VES' | 'EUR' }) => void;
    embedded?: boolean;
}

type RateType = 'bcv' | 'euro' | 'usdt';
type ActiveField = 'top' | 'bottom';

const RATE_CONFIG: Record<RateType, { topSymbol: string; topLabel: string; currency: 'USD' | 'VES' | 'EUR' }> = {
    bcv: { topSymbol: '$', topLabel: 'Dólar BCV', currency: 'USD' },
    euro: { topSymbol: '€', topLabel: 'Euro', currency: 'EUR' },
    usdt: { topSymbol: '$', topLabel: 'USDT', currency: 'USD' },
};

const RATE_OPTIONS: { id: RateType; label: string }[] = [
    { id: 'bcv', label: 'Dólar' },
    { id: 'euro', label: 'Euro' },
    { id: 'usdt', label: 'USDT' },
];

function sanitizeDecimalInput(raw: string): string {
    const normalized = raw.replace(/\./g, ',').replace(/[^0-9,]/g, '');
    const parts = normalized.split(',');
    if (parts.length <= 1) return parts[0].slice(0, 12);
    return `${parts[0].slice(0, 12)},${parts.slice(1).join('').slice(0, 2)}`;
}

function formatNumber(n: number): string {
    if (isNaN(n) || !isFinite(n) || n === 0) return '';
    return parseFloat(n.toFixed(2)).toString().replace('.', ',');
}

function formatDisplay(val: string): string {
    if (!val || val === '0') return '0,00';
    const num = parseFloat(val.replace(',', '.'));
    if (isNaN(num)) return '0,00';
    return new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
}

const MIN_HISTORY_YEAR = 2023;
const MIN_HISTORY_YMD = '2023-01-03';
const WEEKDAY_LABELS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const MONTH_NAMES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function toLocalYMD(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function parseYMD(ymd: string): Date {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
}

function formatLongDateEs(ymd: string): string {
    const s = parseYMD(ymd).toLocaleDateString('es-VE', { weekday: 'long', day: 'numeric', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatDatePartsEs(ymd: string): { weekday: string; dayMonth: string } {
    const d = parseYMD(ymd);
    const wd = d.toLocaleDateString('es-VE', { weekday: 'long' });
    const dm = d.toLocaleDateString('es-VE', { day: 'numeric', month: 'long' });
    return {
        weekday: wd.charAt(0).toUpperCase() + wd.slice(1),
        dayMonth: dm,
    };
}

function formatShortChipDate(ymd: string): string {
    const d = parseYMD(ymd);
    const currentYear = new Date().getFullYear();
    return d.toLocaleDateString('es-VE', {
        day: 'numeric',
        month: 'short',
        ...(d.getFullYear() !== currentYear ? { year: 'numeric' } : {}),
    });
}

function formatDMY(ymd: string): string {
    const [y, m, d] = ymd.split('-');
    return `${d}/${m}/${y}`;
}

function formatRateBs(val: number): string {
    return new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val);
}

const CurrencyConverterModal: React.FC<CurrencyConverterModalProps> = ({ isOpen, onClose, onAddTransaction, embedded = false }) => {
    const { rates, loading } = useExchangeRates();

    const todayYMD = useMemo(() => getVenezuelaTodayYMD(), []);
    const todayDate = useMemo(() => parseYMD(todayYMD), [todayYMD]);

    const [selectedRate, setSelectedRate] = useState<RateType>('bcv');
    const [topValue, setTopValue] = useState('1');
    const [bottomValue, setBottomValue] = useState('');
    const [activeField, setActiveField] = useState<ActiveField>('top');

    // Historical rate calendar state
    const [selectedDate, setSelectedDate] = useState<string>(todayYMD);
    const [calendarOpen, setCalendarOpen] = useState(false);
    const [calendarView, setCalendarView] = useState<{ year: number; month: number }>(() => ({
        year: todayDate.getFullYear(),
        month: todayDate.getMonth(),
    }));
    const [historicalRates, setHistoricalRates] = useState<HistoricalRateResult | null>(null);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [historyError, setHistoryError] = useState<string | null>(null);

    const [copiedTop, setCopiedTop] = useState(false);
    const [copiedBottom, setCopiedBottom] = useState(false);
    const [showRegisterOptions, setShowRegisterOptions] = useState(false);

    const topInputRef = useRef<HTMLInputElement>(null);
    const bottomInputRef = useRef<HTMLInputElement>(null);
    const calendarRef = useRef<HTMLDivElement>(null);
    const copyTopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const copyBottomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const topValueRef = useRef(topValue);
    const bottomValueRef = useRef(bottomValue);
    topValueRef.current = topValue;
    bottomValueRef.current = bottomValue;

    useEffect(() => {
        return () => {
            if (copyTopTimerRef.current) clearTimeout(copyTopTimerRef.current);
            if (copyBottomTimerRef.current) clearTimeout(copyBottomTimerRef.current);
        };
    }, []);

    const isToday = selectedDate === todayYMD;
    const config = RATE_CONFIG[selectedRate];

    // Fetch historical rates whenever a past date is selected
    useEffect(() => {
        if (isToday) {
            setHistoricalRates(null);
            setHistoryError(null);
            setLoadingHistory(false);
            return;
        }

        let cancelled = false;
        setLoadingHistory(true);
        setHistoryError(null);

        getRatesByDate(selectedDate)
            .then((data) => {
                if (cancelled) return;
                setHistoricalRates(data);
            })
            .catch(() => {
                if (cancelled) return;
                setHistoricalRates(null);
                setHistoryError('No se pudieron cargar las tasas de ese día');
            })
            .finally(() => {
                if (!cancelled) setLoadingHistory(false);
            });

        return () => {
            cancelled = true;
        };
    }, [selectedDate, isToday]);

    // Close calendar popover on outside click
    useEffect(() => {
        if (!calendarOpen) return;
        const onDown = (e: MouseEvent) => {
            if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
                setCalendarOpen(false);
            }
        };
        document.addEventListener('mousedown', onDown);
        return () => document.removeEventListener('mousedown', onDown);
    }, [calendarOpen]);

    const effectiveRates: Record<RateType, number | null> = useMemo(() => {
        if (isToday) {
            return {
                bcv: rates ? rates.bcv : null,
                euro: rates ? rates.euro : null,
                usdt: rates ? rates.usdt : null,
            };
        }
        return {
            bcv: historicalRates?.bcv ?? null,
            euro: historicalRates?.euro ?? null,
            usdt: historicalRates?.usdt ?? null,
        };
    }, [isToday, rates, historicalRates]);

    const rateValue = effectiveRates[selectedRate];

    // Effective date for the currently chosen currency (handles weekends/holidays)
    const activeRateEffectiveDate = useMemo(() => {
        if (isToday || !historicalRates) return null;
        if (selectedRate === 'bcv') return historicalRates.bcvDate || historicalRates.effectiveDate || null;
        if (selectedRate === 'euro') return historicalRates.euroDate || historicalRates.effectiveDate || null;
        return historicalRates.usdtDate || null;
    }, [isToday, historicalRates, selectedRate]);

    // Recalculate bidirectional conversion only when rate/date changes (typing updates directly without extra effect pass)
    useEffect(() => {
        if (rateValue == null || rateValue <= 0) {
            if (!isToday && !loadingHistory) {
                if (activeField === 'top') setBottomValue('');
                else setTopValue('');
            }
            return;
        }

        if (activeField === 'top') {
            const curTop = topValueRef.current;
            const num = parseFloat(curTop.replace(',', '.'));
            setBottomValue(!curTop || isNaN(num) ? '' : formatNumber(num * rateValue));
        } else {
            const curBottom = bottomValueRef.current;
            const num = parseFloat(curBottom.replace(',', '.'));
            setTopValue(!curBottom || isNaN(num) ? '' : formatNumber(num / rateValue));
        }
    }, [rateValue, activeField, isToday, loadingHistory]);

    const yearOptions = useMemo(() => {
        const endYear = todayDate.getFullYear();
        const years: number[] = [];
        for (let y = endYear; y >= MIN_HISTORY_YEAR; y--) years.push(y);
        return years;
    }, [todayDate]);

    const calendarCells = useMemo(() => {
        const { year, month } = calendarView;
        const firstDay = new Date(year, month, 1);
        const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cells: Array<{ ymd: string; day: number; disabled: boolean } | null> = [];
        for (let i = 0; i < startOffset; i++) cells.push(null);
        for (let d = 1; d <= daysInMonth; d++) {
            const ymd = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const disabled = ymd > todayYMD || ymd < MIN_HISTORY_YMD;
            cells.push({ ymd, day: d, disabled });
        }
        return cells;
    }, [calendarView, todayYMD]);

    const canGoPrevMonth = calendarView.year > MIN_HISTORY_YEAR || (calendarView.year === MIN_HISTORY_YEAR && calendarView.month > 0);
    const canGoNextMonth =
        calendarView.year < todayDate.getFullYear() ||
        (calendarView.year === todayDate.getFullYear() && calendarView.month < todayDate.getMonth());

    const shiftMonth = (delta: number) => {
        setCalendarView((prev) => {
            const next = new Date(prev.year, prev.month + delta, 1);
            const y = next.getFullYear();
            const m = next.getMonth();
            if (y < MIN_HISTORY_YEAR) return { year: MIN_HISTORY_YEAR, month: 0 };
            if (y > todayDate.getFullYear() || (y === todayDate.getFullYear() && m > todayDate.getMonth())) {
                return { year: todayDate.getFullYear(), month: todayDate.getMonth() };
            }
            return { year: y, month: m };
        });
    };

    const handleSelectDay = (ymd: string) => {
        setSelectedDate(ymd);
        setCalendarOpen(false);
    };

    const handleResetToToday = () => {
        setSelectedDate(todayYMD);
        setCalendarView({ year: todayDate.getFullYear(), month: todayDate.getMonth() });
        setCalendarOpen(false);
    };

    const toggleCalendar = () => {
        setCalendarOpen((prev) => {
            const next = !prev;
            if (next) {
                const d = parseYMD(selectedDate);
                setCalendarView({ year: d.getFullYear(), month: d.getMonth() });
            }
            return next;
        });
    };

    const handleTopChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const sanitized = sanitizeDecimalInput(e.target.value);
        setActiveField('top');
        setTopValue(sanitized);
        if (rateValue != null && rateValue > 0) {
            const num = parseFloat(sanitized.replace(',', '.'));
            setBottomValue(!sanitized || isNaN(num) ? '' : formatNumber(num * rateValue));
        }
    };

    const handleBottomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const sanitized = sanitizeDecimalInput(e.target.value);
        setActiveField('bottom');
        setBottomValue(sanitized);
        if (rateValue != null && rateValue > 0) {
            const num = parseFloat(sanitized.replace(',', '.'));
            setTopValue(!sanitized || isNaN(num) ? '' : formatNumber(num / rateValue));
        }
    };

    const copyTop = () => {
        navigator.clipboard?.writeText(formatDisplay(topValue)).catch(() => { });
        setCopiedTop(true);
        if (copyTopTimerRef.current) clearTimeout(copyTopTimerRef.current);
        copyTopTimerRef.current = setTimeout(() => setCopiedTop(false), 1800);
    };

    const copyBottom = () => {
        navigator.clipboard?.writeText(formatDisplay(bottomValue)).catch(() => { });
        setCopiedBottom(true);
        if (copyBottomTimerRef.current) clearTimeout(copyBottomTimerRef.current);
        copyBottomTimerRef.current = setTimeout(() => setCopiedBottom(false), 1800);
    };

    const handleRegister = (type: 'expense' | 'income') => {
        const amount = parseFloat(topValue.replace(',', '.')) || 0;
        if (!amount || amount <= 0) return;
        onAddTransaction?.({
            amount,
            type,
            description: `Conversión ${config.topLabel}`,
            currency: config.currency,
        });
        setShowRegisterOptions(false);
        if (!embedded) onClose();
    };

    if (!isOpen && !embedded) return null;

    const isRatesBusy = isToday ? loading : loadingHistory;

    const calendarControl = (
        <div
            ref={calendarRef}
            className="relative shrink-0"
            onPointerDown={e => e.stopPropagation()}
            onTouchStart={e => e.stopPropagation()}
        >
            <button
                type="button"
                onClick={toggleCalendar}
                aria-label="Consultar tasas históricas por fecha"
                title="Consultar tasas de un día específico"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl sm:rounded-2xl text-[11px] sm:text-xs font-semibold transition-all border ${
                    !isToday
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-transparent shadow-sm'
                        : 'bg-neutral-200/75 dark:bg-[#1C1C20] text-neutral-800 dark:text-neutral-200 border-neutral-300/50 dark:border-white/[0.08] hover:border-neutral-400 dark:hover:border-white/20'
                }`}
            >
                <Calendar size={13} />
                <span className="capitalize">{isToday ? 'Hoy' : formatShortChipDate(selectedDate)}</span>
            </button>

            <AnimatePresence>
                {calendarOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.97 }}
                        transition={{ duration: 0.16 }}
                        onClick={e => e.stopPropagation()}
                        className="absolute right-0 top-full mt-2 w-[min(calc(100vw-48px),280px)] rounded-3xl bg-white dark:bg-[#1C1C20] border border-neutral-200/80 dark:border-white/10 shadow-2xl p-3 sm:p-3.5 z-[65]"
                    >
                        {/* Month & Year Navigation */}
                        <div className="flex items-center justify-between gap-1 mb-3">
                            <button
                                type="button"
                                disabled={!canGoPrevMonth}
                                onClick={() => shiftMonth(-1)}
                                aria-label="Mes anterior"
                                className="p-1.5 rounded-xl bg-neutral-100 dark:bg-white/[0.07] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-white/[0.14] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            >
                                <ChevronLeft size={15} />
                            </button>

                            <div className="flex items-center gap-1">
                                <span className="text-xs font-bold text-neutral-950 dark:text-white">
                                    {MONTH_NAMES[calendarView.month]}
                                </span>
                                <select
                                    aria-label="Seleccionar año"
                                    value={calendarView.year}
                                    onChange={(e) => {
                                        const nextYear = Number(e.target.value);
                                        const maxMonth = nextYear === todayDate.getFullYear() ? todayDate.getMonth() : 11;
                                        setCalendarView((prev) => ({
                                            year: nextYear,
                                            month: Math.min(prev.month, maxMonth),
                                        }));
                                    }}
                                    className="bg-neutral-100 dark:bg-[#27272A] text-neutral-950 dark:text-white text-xs font-bold rounded-lg px-1.5 py-0.5 outline-none cursor-pointer border border-neutral-200/70 dark:border-white/10"
                                >
                                    {yearOptions.map((y) => (
                                        <option key={y} value={y}>
                                            {y}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <button
                                type="button"
                                disabled={!canGoNextMonth}
                                onClick={() => shiftMonth(1)}
                                aria-label="Mes siguiente"
                                className="p-1.5 rounded-xl bg-neutral-100 dark:bg-white/[0.07] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-white/[0.14] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            >
                                <ChevronRight size={15} />
                            </button>
                        </div>

                        {/* Weekday Headers */}
                        <div className="grid grid-cols-7 gap-1 mb-1">
                            {WEEKDAY_LABELS.map((wd) => (
                                <div
                                    key={wd}
                                    className="text-center text-[10px] font-semibold text-neutral-400 dark:text-neutral-500 py-1"
                                >
                                    {wd}
                                </div>
                            ))}
                        </div>

                        {/* Days Grid */}
                        <div className="grid grid-cols-7 gap-1 tabular-nums">
                            {calendarCells.map((cell, idx) => {
                                if (!cell) return <div key={`empty-${idx}`} className="h-8" />;
                                const isSel = cell.ymd === selectedDate;
                                const isCellToday = cell.ymd === todayYMD;
                                return (
                                    <button
                                        key={cell.ymd}
                                        type="button"
                                        disabled={cell.disabled}
                                        onClick={() => handleSelectDay(cell.ymd)}
                                        className={`h-8 rounded-xl text-xs font-semibold flex items-center justify-center transition-all ${
                                            isSel
                                                ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 font-bold shadow-sm'
                                                : cell.disabled
                                                    ? 'text-neutral-300 dark:text-neutral-700 cursor-not-allowed'
                                                    : isCellToday
                                                        ? 'border border-neutral-400 dark:border-white/30 text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-white/10'
                                                        : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10'
                                        }`}
                                    >
                                        {cell.day}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-neutral-100 dark:border-white/[0.06]">
                            <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                                Histórico desde 2023
                            </span>
                            <button
                                type="button"
                                onClick={handleResetToToday}
                                className="text-[11px] font-semibold text-neutral-900 dark:text-white hover:opacity-75 transition-opacity"
                            >
                                Ir a hoy
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );

    const innerCalculator = (
        <div
            className={
                embedded
                    ? "w-full my-auto flex flex-col gap-2.5 sm:gap-3 pointer-events-auto"
                    : "w-full sm:max-w-sm bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.08] rounded-t-[28px] sm:rounded-[32px] shadow-2xl p-4 sm:p-5 flex flex-col gap-2.5 sm:gap-3 pointer-events-auto"
            }
            onClick={e => e.stopPropagation()}
        >
            {/* Modal-only header */}
            {!embedded && (
                <div className="flex items-center justify-between gap-2 pb-1">
                    <div>
                        <h2 className="text-lg font-bold text-neutral-900 dark:text-white leading-tight">Calculadora</h2>
                        <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mt-0.5">
                            {isToday ? 'Tasas de hoy' : `Histórico · ${formatDMY(selectedDate)}`}
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        {calendarControl}
                        <button
                            onClick={() => { setCalendarOpen(false); onClose(); }}
                            aria-label="Cerrar"
                            className="p-2 bg-neutral-100 dark:bg-[#242428] rounded-full text-neutral-500 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-[#323238] transition-colors"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>
            )}

            {/* Embedded intro message + calendar trigger */}
            {embedded && (() => {
                const { weekday, dayMonth } = formatDatePartsEs(selectedDate);
                return (
                <div className="mb-1 sm:mb-2 px-0.5 flex items-start justify-between gap-2.5">
                    <div className="min-w-0 text-left">
                        {/* Mobile: weekday stacked cleanly above date */}
                        <div className="sm:hidden">
                            <span className="block text-lg font-bold tracking-tight text-neutral-600 dark:text-neutral-300 leading-tight">
                                {weekday}
                            </span>
                            <h2 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white leading-tight mt-0.5">
                                {dayMonth}
                            </h2>
                        </div>
                        {/* Desktop: full single-line date */}
                        <h2 className="hidden sm:block text-3xl font-bold tracking-tight text-neutral-950 dark:text-white leading-tight">
                            {formatLongDateEs(selectedDate)}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                            {isToday ? (
                                <p className="text-[11px] sm:text-xs font-medium text-neutral-500 dark:text-neutral-400">
                                    Tasas actualizadas al día
                                </p>
                            ) : (
                                <>
                                    <p className="text-[11px] sm:text-xs font-medium text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1.5">
                                        {loadingHistory ? (
                                            <>
                                                <Loader2 size={12} className="animate-spin" />
                                                <span>Consultando tasas...</span>
                                            </>
                                        ) : historyError ? (
                                            <span>{historyError}</span>
                                        ) : historicalRates?.notFound ? (
                                            <span>Sin registros para esta fecha</span>
                                        ) : activeRateEffectiveDate && activeRateEffectiveDate !== selectedDate ? (
                                            <span>Tasa vigente del {formatDMY(activeRateEffectiveDate)}</span>
                                        ) : (
                                            <span>Tasa histórica · {formatDMY(selectedDate)}</span>
                                        )}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={handleResetToToday}
                                        className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-neutral-900 dark:text-white bg-neutral-200/80 dark:bg-white/10 px-2 py-0.5 rounded-full hover:opacity-80 transition-opacity"
                                    >
                                        <RotateCcw size={10} />
                                        <span>Volver a hoy</span>
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                    <div className="pt-0.5 shrink-0">{calendarControl}</div>
                </div>
                );
            })()}

            {/* 1. Segmented Rate Selector: Dólar BCV / Euro / USDT (title only) */}
            <div className="flex bg-neutral-200/75 dark:bg-[#18181B] border border-neutral-300/40 dark:border-white/[0.06] p-1 rounded-2xl gap-1">
                {RATE_OPTIONS.map(opt => {
                    const isActive = selectedRate === opt.id;
                    return (
                        <button
                            key={opt.id}
                            type="button"
                            onClick={() => { setSelectedRate(opt.id); setActiveField('top'); }}
                            className={`flex-1 py-2 sm:py-2.5 px-1 rounded-xl text-xs font-semibold transition-all ${
                                isActive
                                    ? 'bg-white dark:bg-[#27272A] text-neutral-950 dark:text-white shadow-sm'
                                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
                            }`}
                        >
                            {opt.label}
                        </button>
                    );
                })}
            </div>

            {/* 2. Native Input Conversion Display */}
            <div className="rounded-2xl sm:rounded-3xl bg-white dark:bg-[#18181B] border border-neutral-200/70 dark:border-white/[0.06] overflow-hidden tabular-nums">
                {/* Top Field (USD / EUR / USDT) */}
                <div
                    onClick={() => topInputRef.current?.focus()}
                    className={`w-full flex items-center px-3.5 py-3 sm:px-4 sm:py-4 border-b border-neutral-100 dark:border-white/[0.06] cursor-text transition-colors ${
                        activeField === 'top' ? 'bg-neutral-50/70 dark:bg-white/[0.03]' : ''
                    }`}
                >
                    <div className="flex flex-col items-start shrink-0 mr-2 sm:mr-3">
                        <span className={`text-base sm:text-lg font-bold leading-none ${activeField === 'top' ? (selectedRate === 'usdt' ? 'text-emerald-500' : 'text-neutral-950 dark:text-white') : 'text-neutral-400 dark:text-neutral-500'}`}>
                            {config.topSymbol}
                        </span>
                        <span className="text-[9.5px] sm:text-[10px] font-medium text-neutral-400 mt-1">{config.topLabel}</span>
                    </div>
                    <input
                        ref={topInputRef}
                        type="text"
                        inputMode="decimal"
                        pattern="[0-9]*[.,]?[0-9]*"
                        placeholder="0,00"
                        value={topValue}
                        onFocus={(e) => { setActiveField('top'); e.currentTarget.select(); }}
                        onChange={handleTopChange}
                        aria-label={`Monto en ${config.topLabel}`}
                        className={`flex-1 min-w-0 bg-transparent text-right text-2xl sm:text-3xl font-extrabold tracking-tight outline-none tabular-nums placeholder:text-neutral-300 dark:placeholder:text-neutral-600 ${
                            activeField === 'top' ? 'text-neutral-950 dark:text-white' : 'text-neutral-400 dark:text-neutral-500'
                        }`}
                    />
                    <button
                        type="button"
                        onClick={e => { e.stopPropagation(); copyTop(); }}
                        aria-label="Copiar monto superior"
                        className={`ml-2 sm:ml-3 p-1.5 sm:p-2 rounded-xl transition-all shrink-0 ${copiedTop ? 'bg-emerald-500 text-white' : 'bg-neutral-200/70 dark:bg-white/[0.08] text-neutral-700 dark:text-neutral-200'}`}
                    >
                        {copiedTop ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                </div>

                {/* Bottom Field (Bolívares) */}
                <div
                    onClick={() => bottomInputRef.current?.focus()}
                    className={`w-full flex items-center px-3.5 py-3 sm:px-4 sm:py-4 cursor-text transition-colors ${
                        activeField === 'bottom' ? 'bg-neutral-50/70 dark:bg-white/[0.03]' : ''
                    }`}
                >
                    <div className="flex flex-col items-start shrink-0 mr-2 sm:mr-3">
                        <span className={`text-base sm:text-lg font-bold leading-none ${activeField === 'bottom' ? 'text-neutral-950 dark:text-white' : 'text-neutral-400 dark:text-neutral-500'}`}>
                            Bs
                        </span>
                        <span className="text-[9.5px] sm:text-[10px] font-medium text-neutral-400 mt-1">Bolívares</span>
                    </div>
                    <input
                        ref={bottomInputRef}
                        type="text"
                        inputMode="decimal"
                        pattern="[0-9]*[.,]?[0-9]*"
                        placeholder="0,00"
                        value={bottomValue}
                        onFocus={(e) => { setActiveField('bottom'); e.currentTarget.select(); }}
                        onChange={handleBottomChange}
                        aria-label="Monto en Bolívares"
                        className={`flex-1 min-w-0 bg-transparent text-right text-2xl sm:text-3xl font-extrabold tracking-tight outline-none tabular-nums placeholder:text-neutral-300 dark:placeholder:text-neutral-600 ${
                            activeField === 'bottom' ? 'text-neutral-950 dark:text-white' : 'text-neutral-400 dark:text-neutral-500'
                        }`}
                    />
                    <button
                        type="button"
                        onClick={e => { e.stopPropagation(); copyBottom(); }}
                        aria-label="Copiar monto en bolívares"
                        className={`ml-2 sm:ml-3 p-1.5 sm:p-2 rounded-xl transition-all shrink-0 ${copiedBottom ? 'bg-emerald-500 text-white' : 'bg-neutral-200/70 dark:bg-white/[0.08] text-neutral-700 dark:text-neutral-200'}`}
                    >
                        {copiedBottom ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                </div>

                {/* Rate reference bar inside the same card */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 bg-neutral-50/80 dark:bg-white/[0.02] border-t border-neutral-100 dark:border-white/[0.05] text-[11px] sm:text-xs">
                    <span className="text-neutral-500 dark:text-neutral-400 truncate">
                        Tasa {config.topLabel}
                        {!isToday && activeRateEffectiveDate
                            ? ` · ${formatDMY(activeRateEffectiveDate)}`
                            : !isToday
                                ? ` · ${formatDMY(selectedDate)}`
                                : ''}
                    </span>
                    <span className="font-semibold text-neutral-900 dark:text-white shrink-0 inline-flex items-center gap-1.5">
                        {isRatesBusy ? (
                            <>
                                <Loader2 size={12} className="animate-spin text-neutral-400" />
                                <span>Cargando...</span>
                            </>
                        ) : historyError ? (
                            <span className="text-neutral-500">Error</span>
                        ) : rateValue != null ? (
                            `${formatRateBs(rateValue)} Bs`
                        ) : !isToday && selectedRate === 'usdt' ? (
                            <span className="text-neutral-500">Sin histórico USDT</span>
                        ) : (
                            <span className="text-neutral-500">Sin datos</span>
                        )}
                    </span>
                </div>
            </div>

            {/* 3. Register Transaction Button (directly attached below) */}
            <div className="relative">
                <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setShowRegisterOptions(v => !v)}
                    className="w-full py-3 sm:py-3.5 rounded-2xl font-semibold text-xs sm:text-sm bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 flex items-center justify-center gap-2 transition-colors"
                >
                    <span>Registrar transacción</span>
                    <motion.div animate={{ rotate: showRegisterOptions ? 180 : 0 }} transition={{ duration: 0.2 }}>
                        <ChevronRight size={15} className="rotate-90" />
                    </motion.div>
                </motion.button>

                <AnimatePresence>
                    {showRegisterOptions && (
                        <motion.div
                            initial={{ opacity: 0, y: 6, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 6, scale: 0.97 }}
                            transition={{ duration: 0.16 }}
                            className="absolute top-full mt-2 left-0 right-0 bg-white dark:bg-[#222226] border border-neutral-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-xl z-20"
                            onClick={e => e.stopPropagation()}
                        >
                            <button
                                type="button"
                                onClick={() => handleRegister('expense')}
                                className="w-full flex items-center gap-2 px-4 py-3 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors"
                            >
                                <TrendingDown size={14} />
                                <span>Registrar gasto</span>
                                <span className="ml-auto text-neutral-400 font-medium tabular-nums">{formatDisplay(topValue)} {config.topSymbol}</span>
                            </button>
                            <div className="h-px bg-neutral-100 dark:bg-white/[0.06]" />
                            <button
                                type="button"
                                onClick={() => handleRegister('income')}
                                className="w-full flex items-center gap-2 px-4 py-3 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/10 transition-colors"
                            >
                                <TrendingUp size={14} />
                                <span>Registrar ingreso</span>
                                <span className="ml-auto text-neutral-400 font-medium tabular-nums">{formatDisplay(topValue)} {config.topSymbol}</span>
                            </button>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );

    if (embedded) {
        return innerCalculator;
    }

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-4"
                onClick={() => { setShowRegisterOptions(false); setCalendarOpen(false); onClose(); }}
            >
                <motion.div
                    initial={{ y: 24, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 24, opacity: 0 }}
                    transition={{ type: 'tween', ease: 'easeOut', duration: 0.2 }}
                    className="w-full sm:max-w-sm flex justify-center"
                    onClick={e => e.stopPropagation()}
                >
                    {innerCalculator}
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
};

export default CurrencyConverterModal;
