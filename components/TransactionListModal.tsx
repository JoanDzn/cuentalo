import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Transaction, TransactionType, RateData, RecurringTransaction } from '../types';
import {
    X,
    ArrowUpRight,
    ArrowDownRight,
    List,
    Filter,
    BarChart3,
    ArrowRightLeft,
    Coins,
} from 'lucide-react';
import {
    PieChart,
    Pie,
    Cell,
    Tooltip,
    ResponsiveContainer,
    XAxis,
    CartesianGrid,
    LineChart,
    Line,
} from 'recharts';
import { RecurringPanel } from './SubscriptionsModal';
import { getVenezuelaTodayYMD, parseYMDToLocalDate } from '../utils/financeUtils';

interface TransactionListModalProps {
    isOpen: boolean;
    onClose: () => void;
    transactions: Transaction[];
    type: TransactionType | 'all';
    title: string;
    onEditTransaction?: (t: Transaction) => void;
    rates: RateData;
    recurringItems?: RecurringTransaction[];
    onUpdateRecurring?: (items: RecurringTransaction[]) => void;
}

const INCOME_COLORS = ['#10B981', '#34D399', '#6EE7B7', '#059669', '#047857', '#A7F3D0'];

const CustomTooltip = ({ active, payload, label, currency }: any) => {
    if (active && payload && payload.length) {
        return (
            <div className="bg-neutral-950 text-white px-2.5 py-1.5 rounded-xl text-xs shadow-lg border border-white/10 tabular-nums">
                <p className="font-semibold">{label || payload[0].name}</p>
                <p>
                    {currency === 'USD' ? '$' : 'Bs '}
                    {payload[0].value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                {payload[0].payload.percent ? (
                    <p className="opacity-65 text-[10px]">
                        {(payload[0].payload.percent * 100).toFixed(1)}%
                    </p>
                ) : null}
            </div>
        );
    }
    return null;
};

const TransactionListModal: React.FC<TransactionListModalProps> = (props) => {
    if (!props.isOpen) return null;
    return <TransactionListModalContent {...props} />;
};

const TransactionListModalContent: React.FC<TransactionListModalProps> = ({
    isOpen,
    onClose,
    transactions,
    type,
    title,
    onEditTransaction,
    rates,
    recurringItems = [],
    onUpdateRecurring,
}) => {
    const [activeSection, setActiveSection] = useState<'movements' | 'fixed'>('movements');
    const [timeFrame, setTimeFrame] = useState<'week' | 'month' | 'year'>('month');
    const [chartCurrency, setChartCurrency] = useState<'USD' | 'VES'>('USD');
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen) {
            setActiveSection('movements');
            setSelectedCategory(null);
            setTimeFrame('month');
        }
    }, [isOpen, type]);

    const getTransactionDate = (t: Transaction): Date | null => {
        const fromDate = parseYMDToLocalDate(t.date);
        if (fromDate) return fromDate;
        if ((t as any).createdAt) {
            const d = new Date((t as any).createdAt);
            if (!Number.isNaN(d.getTime())) return d;
        }
        return null;
    };

    const getTransactionSortKey = (t: Transaction): number => {
        const d = getTransactionDate(t);
        const dayTs = d ? d.getTime() : 0;
        if ((t as any).createdAt) {
            const createdTs = new Date((t as any).createdAt).getTime();
            if (!Number.isNaN(createdTs)) return dayTs + (createdTs % 86400000) / 100000;
        }
        return dayTs;
    };

    const filteredData = useMemo(() => {
        const today = parseYMDToLocalDate(getVenezuelaTodayYMD()) || new Date();
        const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const todayDay = startOfDay(today);

        const filtered = transactions.filter((t) => {
            const cat = (t.category || '').trim().toLowerCase();
            if (cat === 'ahorro' || cat === 'savings') return false;
            if (type !== 'all' && t.type !== type) return false;
            const txDate = getTransactionDate(t);
            if (!txDate) return false;
            const txDay = startOfDay(txDate);

            if (timeFrame === 'week') {
                const oneWeekAgo = new Date(todayDay);
                oneWeekAgo.setDate(todayDay.getDate() - 6);
                return txDay >= oneWeekAgo && txDay <= todayDay;
            }
            if (timeFrame === 'month') {
                return txDate.getMonth() === todayDay.getMonth() && txDate.getFullYear() === todayDay.getFullYear();
            }
            if (timeFrame === 'year') {
                return txDate.getFullYear() === todayDay.getFullYear();
            }
            return true;
        });

        return filtered.sort((a, b) => getTransactionSortKey(b) - getTransactionSortKey(a));
    }, [transactions, type, timeFrame]);

    const chartData = useMemo(() => {
        if (type === 'expense') {
            const groups: Record<string, number> = {};
            filteredData.forEach((t) => {
                const amount = chartCurrency === 'VES' ? t.amount * rates.bcv : t.amount;
                const d = getTransactionDate(t);
                const dateKey = d
                    ? d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' })
                    : '??';
                groups[dateKey] = (groups[dateKey] || 0) + amount;
            });
            return Object.entries(groups)
                .map(([name, value]) => ({ name, value }))
                .reverse();
        }

        const groups: Record<string, number> = {};
        let total = 0;
        filteredData.forEach((t) => {
            const category = t.category || 'Otros';
            const amount = chartCurrency === 'VES' ? t.amount * rates.bcv : t.amount;
            groups[category] = (groups[category] || 0) + amount;
            total += amount;
        });
        return Object.entries(groups)
            .map(([name, value], index) => ({
                name,
                value,
                percent: total > 0 ? value / total : 0,
                fill: INCOME_COLORS[index % INCOME_COLORS.length],
            }))
            .sort((a, b) => b.value - a.value);
    }, [filteredData, chartCurrency, rates, type]);

    const listToDisplay = useMemo(() => {
        if (!selectedCategory || type === 'expense') return filteredData;
        return filteredData.filter((t) => (t.category || 'Otros') === selectedCategory);
    }, [filteredData, selectedCategory, type]);

    const fixedCount = useMemo(() => {
        if (type === 'all') return 0;
        const seen = new Set<string>();
        for (const item of recurringItems) {
            if (item.type === type && item.category !== 'Ahorro') {
                seen.add(item.name.toLowerCase());
            }
        }
        return seen.size;
    }, [recurringItems, type]);

    const totalChartValue = chartData.reduce((a, b) => a + b.value, 0);
    const supportsFixedTab = (type === 'expense' || type === 'income') && Boolean(onUpdateRecurring);

    return createPortal(
        <div
            onClick={onClose}
            className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-md animate-fade-in"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/10 rounded-t-[32px] sm:rounded-[32px] shadow-2xl w-full sm:max-w-lg h-[84vh] sm:h-[680px] max-h-[88vh] flex flex-col overflow-hidden"
            >
                {/* Header */}
                <div className="px-6 pt-6 pb-4 shrink-0 border-b border-neutral-200/60 dark:border-white/[0.06]">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div
                                className={`w-9 h-9 flex items-center justify-center shrink-0 ${
                                    type === 'income'
                                        ? 'text-emerald-500'
                                        : type === 'expense'
                                            ? 'text-rose-500'
                                            : 'text-neutral-800 dark:text-white'
                                }`}
                            >
                                {type === 'income' ? (
                                    <ArrowUpRight size={26} strokeWidth={2.2} />
                                ) : type === 'expense' ? (
                                    <ArrowDownRight size={26} strokeWidth={2.2} />
                                ) : (
                                    <List size={22} />
                                )}
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-neutral-950 dark:text-white tracking-tight">
                                    {title}
                                </h2>
                                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                                    {activeSection === 'fixed'
                                        ? `${fixedCount} ${fixedCount === 1 ? 'programado' : 'programados'} al mes`
                                        : selectedCategory
                                            ? `Filtrado: ${selectedCategory}`
                                            : `${filteredData.length} movimientos`}
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Cerrar"
                            className="p-2 rounded-full bg-neutral-100 dark:bg-white/[0.07] text-neutral-500 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/[0.14] transition-colors"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    {/* Top Segmented Tabs: Movimientos | Gastos fijos / Ingresos fijos */}
                    {supportsFixedTab && (
                        <div className="mt-4 bg-neutral-100 dark:bg-[#222226] p-1 rounded-2xl grid grid-cols-2 gap-1">
                            <button
                                type="button"
                                onClick={() => setActiveSection('movements')}
                                className={`py-2 text-xs font-bold rounded-xl transition-all ${
                                    activeSection === 'movements'
                                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
                                        : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                                }`}
                            >
                                Movimientos
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveSection('fixed')}
                                className={`py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                                    activeSection === 'fixed'
                                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
                                        : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                                }`}
                            >
                                <span>{type === 'expense' ? 'Gastos fijos' : 'Ingresos fijos'}</span>
                                {fixedCount > 0 && (
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                                        activeSection === 'fixed'
                                            ? 'bg-white/20 dark:bg-black/15'
                                            : 'bg-neutral-200 dark:bg-white/10'
                                    }`}>
                                        {fixedCount}
                                    </span>
                                )}
                            </button>
                        </div>
                    )}
                </div>

                {/* Body */}
                <div className="flex-1 min-h-0 overflow-y-auto scrollable-list">
                    {activeSection === 'fixed' && supportsFixedTab && onUpdateRecurring ? (
                        <div className="p-6 min-h-full flex flex-col">
                            <RecurringPanel
                                type={type as TransactionType}
                                recurringItems={recurringItems}
                                onUpdate={onUpdateRecurring}
                            />
                        </div>
                    ) : (
                        <>
                            {/* Time & Currency Controls */}
                            <div className="px-6 pt-4 pb-2 flex items-center justify-between gap-2 sticky top-0 bg-white dark:bg-[#161619] z-20">
                                <div className="bg-neutral-100 dark:bg-[#222226] p-1 rounded-xl flex items-center">
                                    {(['week', 'month', 'year'] as const).map((tf) => (
                                        <button
                                            key={tf}
                                            type="button"
                                            onClick={() => setTimeFrame(tf)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                                timeFrame === tf
                                                    ? 'bg-white dark:bg-[#141417] text-neutral-950 dark:text-white shadow-sm'
                                                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                                            }`}
                                        >
                                            {tf === 'week' ? 'Semana' : tf === 'month' ? 'Mes' : 'Año'}
                                        </button>
                                    ))}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setChartCurrency((prev) => (prev === 'USD' ? 'VES' : 'USD'))}
                                    className="flex items-center gap-1.5 bg-neutral-100 dark:bg-[#222226] px-3 py-2 rounded-xl text-xs font-bold text-neutral-800 dark:text-neutral-200 active:scale-95 transition-transform"
                                >
                                    <ArrowRightLeft size={12} />
                                    {chartCurrency}
                                </button>
                            </div>

                            {/* Chart Area */}
                            {(type === 'expense' || type === 'income') && chartData.length > 0 && (
                                <div className="w-full px-4 mb-3 flex flex-col items-center">
                                    {type === 'expense' && (
                                        <div className="text-center mb-2 mt-2 tabular-nums">
                                            <p className="text-[10px] text-neutral-500 uppercase tracking-widest font-semibold">
                                                Total {timeFrame === 'week' ? 'Semana' : timeFrame === 'month' ? 'Mes' : 'Año'}
                                            </p>
                                            <p className="text-2xl font-extrabold text-neutral-950 dark:text-white">
                                                {chartCurrency === 'USD' ? '$' : 'Bs '}
                                                {totalChartValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                                            </p>
                                        </div>
                                    )}

                                    <div className={`w-full relative ${type === 'expense' ? 'h-40 sm:h-44' : 'h-52 sm:h-56'}`}>
                                        {type === 'income' && (
                                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-0 tabular-nums">
                                                <p className="text-[10px] text-neutral-500 uppercase tracking-widest font-semibold">Total</p>
                                                <p className="text-2xl font-extrabold text-neutral-950 dark:text-white">
                                                    {chartCurrency === 'USD' ? '$' : 'Bs '}
                                                    {totalChartValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                                                </p>
                                            </div>
                                        )}

                                        <ResponsiveContainer width="100%" height="100%">
                                            {type === 'expense' ? (
                                                <LineChart data={chartData} margin={{ top: 10, right: 10, bottom: 0, left: 10 }}>
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.08} />
                                                    <XAxis
                                                        dataKey="name"
                                                        tick={{ fill: '#737373', fontSize: 10 }}
                                                        axisLine={false}
                                                        tickLine={false}
                                                        dy={8}
                                                    />
                                                    <Tooltip content={<CustomTooltip currency={chartCurrency} />} isAnimationActive={false} cursor={false} />
                                                    <Line
                                                        type="monotone"
                                                        dataKey="value"
                                                        stroke="#F43F5E"
                                                        strokeWidth={2.5}
                                                        dot={{ r: 3.5, strokeWidth: 0, fill: '#F43F5E' }}
                                                        activeDot={{ r: 5.5, strokeWidth: 0, fill: '#F43F5E' }}
                                                    />
                                                </LineChart>
                                            ) : (
                                                <PieChart>
                                                    <Pie
                                                        data={chartData}
                                                        innerRadius={64}
                                                        outerRadius={84}
                                                        paddingAngle={2}
                                                        dataKey="value"
                                                        onClick={(data) => setSelectedCategory(selectedCategory === data.name ? null : data.name)}
                                                        cursor="pointer"
                                                    >
                                                        {chartData.map((entry: any, index: number) => (
                                                            <Cell
                                                                key={`cell-${index}`}
                                                                fill={INCOME_COLORS[index % INCOME_COLORS.length]}
                                                                stroke="none"
                                                                opacity={selectedCategory && selectedCategory !== entry.name ? 0.3 : 1}
                                                            />
                                                        ))}
                                                    </Pie>
                                                    <Tooltip content={<CustomTooltip currency={chartCurrency} />} isAnimationActive={false} cursor={false} />
                                                </PieChart>
                                            )}
                                        </ResponsiveContainer>
                                    </div>
                                </div>
                            )}

                            {(type === 'expense' || type === 'income') && chartData.length === 0 && (
                                <div className="w-full h-32 flex flex-col items-center justify-center text-neutral-500 opacity-60">
                                    <BarChart3 size={28} className="mb-1.5" />
                                    <p className="text-xs">Sin datos en este período</p>
                                </div>
                            )}

                            {/* Movements List Header */}
                            <div className="px-6 py-2 flex justify-between items-center">
                                <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                                    Movimientos
                                </span>
                                {selectedCategory && (
                                    <button
                                        type="button"
                                        onClick={() => setSelectedCategory(null)}
                                        className="flex items-center gap-1 text-[10px] bg-neutral-200 dark:bg-white/10 text-neutral-800 dark:text-white px-2.5 py-1 rounded-full font-semibold"
                                    >
                                        <Filter size={9} /> Limpiar filtro
                                    </button>
                                )}
                            </div>

                            {/* Transactions List */}
                            <div className="px-6 pb-6 space-y-2">
                                {listToDisplay.length === 0 ? (
                                    <div className="text-center py-10 text-neutral-500 text-xs">
                                        No hay movimientos registrados en este período.
                                    </div>
                                ) : (
                                    listToDisplay.map((t) => {
                                        const vesValue =
                                            t.originalCurrency === 'VES' && t.originalAmount != null
                                                ? t.originalAmount
                                                : t.rateValue && t.rateValue > 0
                                                    ? t.amount * t.rateValue
                                                    : t.amount * rates.bcv;

                                        return (
                                            <div
                                                key={t.id}
                                                onClick={() => onEditTransaction && onEditTransaction(t)}
                                                className={`bg-neutral-50 dark:bg-[#1E1E22] p-3.5 rounded-2xl border border-neutral-200/60 dark:border-white/[0.06] transition-colors ${
                                                    onEditTransaction
                                                        ? 'cursor-pointer hover:border-neutral-300 dark:hover:border-white/15'
                                                        : ''
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div
                                                            className={`w-8 h-8 flex items-center justify-center shrink-0 ${
                                                                t.category === 'Ahorro' || t.category === 'Savings'
                                                                    ? 'text-neutral-900 dark:text-white'
                                                                    : t.type === 'income'
                                                                        ? 'text-emerald-500'
                                                                        : 'text-rose-500'
                                                            }`}
                                                        >
                                                            {t.category === 'Ahorro' || t.category === 'Savings' ? (
                                                                <Coins size={22} />
                                                            ) : t.type === 'income' ? (
                                                                <ArrowUpRight size={24} strokeWidth={2.2} />
                                                            ) : (
                                                                <ArrowDownRight size={24} strokeWidth={2.2} />
                                                            )}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="text-sm font-semibold text-neutral-950 dark:text-white capitalize truncate">
                                                                {t.description}
                                                            </div>
                                                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                                                                <span className="capitalize">{t.category}</span>
                                                                <span>·</span>
                                                                <span>
                                                                    {(() => {
                                                                        if (!t.date) return '';
                                                                        const clean = t.date.split('T')[0];
                                                                        const parts = clean.split('-');
                                                                        return parts.length === 3
                                                                            ? `${parts[2]}/${parts[1]}/${parts[0]}`
                                                                            : t.date;
                                                                    })()}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="text-right shrink-0 tabular-nums">
                                                        <div
                                                            className={`text-sm font-bold ${
                                                                t.type === 'income'
                                                                    ? 'text-emerald-500'
                                                                    : 'text-neutral-950 dark:text-white'
                                                            }`}
                                                        >
                                                            {t.type === 'income' ? '+' : '-'}$
                                                            {t.amount.toLocaleString(undefined, {
                                                                minimumFractionDigits: 2,
                                                                maximumFractionDigits: 2,
                                                            })}
                                                        </div>
                                                        {t.originalCurrency === 'VES' && (
                                                            <div className="text-[10px] text-neutral-500 mt-0.5 whitespace-nowrap">
                                                                {vesValue.toLocaleString('es-ES', {
                                                                    minimumFractionDigits: 2,
                                                                    maximumFractionDigits: 2,
                                                                })}{' '}
                                                                Bs
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

export default TransactionListModal;
