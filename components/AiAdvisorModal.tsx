import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { AdvisorReport, Transaction, Wallet, RateData } from '../types';
import { getFinancialAdvisorReport } from '../services/geminiService';
import { getVenezuelaCurrentMonthYM, isLegacySavingsTx } from '../utils/financeUtils';
import DinoIcon from './DinoIcon';

export interface AiAdvisorModalProps {
  isOpen?: boolean;
  onClose?: () => void;
  transactions: Transaction[];
  wallets?: Wallet[];
  rates?: RateData | null;
  month?: string;
  userId?: string;
  embedded?: boolean;
}

const getSessionUserId = (propUserId?: string): string => {
  if (propUserId) return propUserId;
  try {
    const raw = localStorage.getItem('cuentalo_session');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id) return String(parsed.id);
    }
  } catch {}
  return 'anon';
};

const formatMonthTitle = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return 'Este mes';
  const date = new Date(y, m - 1, 1);
  const name = date.toLocaleDateString('es-ES', { month: 'long' });
  return name.charAt(0).toUpperCase() + name.slice(1);
};

// Instant client-side pre-calculated report (0ms latency) scoped strictly to the selected month
function buildInstantLocalReport(
  monthTx: Transaction[],
  rates: RateData | null | undefined
): AdvisorReport {
  let totalIncomeUsd = 0;
  let totalExpenseUsd = 0;
  let vesExpenseTotalBs = 0;
  let vesExpenseUsdAtBcv = 0;
  const categoryTotals: Record<string, number> = {};

  for (const tx of monthTx) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'income') {
      totalIncomeUsd += amt;
    } else {
      totalExpenseUsd += amt;
      const cat = tx.category || 'Otros';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + amt;
      if (tx.originalCurrency === 'VES' && tx.originalAmount) {
        vesExpenseTotalBs += Number(tx.originalAmount) || 0;
        vesExpenseUsdAtBcv += amt;
      }
    }
  }

  totalIncomeUsd = Number(totalIncomeUsd.toFixed(2));
  totalExpenseUsd = Number(totalExpenseUsd.toFixed(2));

  const savingsRate =
    totalIncomeUsd > 0
      ? Number((((totalIncomeUsd - totalExpenseUsd) / totalIncomeUsd) * 100).toFixed(1))
      : 0;

  const topCategories = Object.entries(categoryTotals)
    .map(([category, amount]) => ({
      category,
      amount: Number(amount.toFixed(2)),
      percentage: totalExpenseUsd > 0 ? Number(((amount / totalExpenseUsd) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  let gapPct = 0;
  let exchangeGapInsight = 'Cuando registres pagos en bolívares, aquí verás cuánto te rindió el cambio entre BCV y USDT.';
  if (rates && Number(rates.bcv) > 0 && Number(rates.usdt) > 0) {
    gapPct = Number((((rates.usdt - rates.bcv) / rates.bcv) * 100).toFixed(1));
    if (vesExpenseTotalBs > 0) {
      const eqAtUsdt = vesExpenseTotalBs / rates.usdt;
      const saved = Math.abs(vesExpenseUsdAtBcv - eqAtUsdt);
      exchangeGapInsight = `Hoy la diferencia entre BCV (${rates.bcv.toFixed(2)} Bs) y USDT (${rates.usdt.toFixed(2)} Bs) es de ${gapPct}%. Tus pagos en Bs equivalen a $${eqAtUsdt.toFixed(2)} en USDT frente a $${vesExpenseUsdAtBcv.toFixed(2)} a BCV (~$${saved.toFixed(2)} de diferencia).`;
    } else {
      exchangeGapInsight = `Hoy la diferencia entre BCV (${rates.bcv.toFixed(2)} Bs) y USDT (${rates.usdt.toFixed(2)} Bs) está en ${gapPct}%. Pagar en Bs donde cobran a BCV rinde un ${gapPct}% más.`;
    }
  }

  const summary =
    monthTx.length === 0
      ? 'Todavía no tienes movimientos registrados en este mes. Apenas anotes un gasto o ingreso por voz o foto, aquí verás tu balance al instante.'
      : `Este mes te entraron $${totalIncomeUsd.toFixed(2)} y llevas $${totalExpenseUsd.toFixed(2)} en gastos${savingsRate >= 0 ? `, con un margen libre del ${savingsRate}%` : ''}.${topCategories[0] ? ` Donde más se ha ido es en ${topCategories[0].category} ($${topCategories[0].amount.toFixed(2)}).` : ''}`;

  const recommendations = [
    topCategories[0]
      ? `Ponle ojo a ${topCategories[0].category}: lleva el ${topCategories[0].percentage}% de tus gastos del mes ($${topCategories[0].amount.toFixed(2)}).`
      : 'Anota tus gastos del día por voz o con captura de Pago Móvil para detectar fugas rápido.',
    gapPct > 5
      ? `Aprovecha la brecha del ${gapPct}% pagando en bolívares donde reciban tasa BCV y mantén tu reserva en divisas.`
      : 'Pasa a bolívares solo lo de la semana y resguarda el resto en USD o USDT.',
    savingsRate < 20
      ? 'Intenta apartar al menos el 10% apenas cobres antes de empezar a gastar.'
      : `Buen ritmo guardando el ${savingsRate}% de lo que entra; pásalo a una meta para no tocarlo.`,
  ];

  return {
    summary,
    totalIncomeUsd,
    totalExpenseUsd,
    savingsRate,
    topCategories,
    recommendations,
    anomalies: [],
    exchangeGapInsight,
    generatedByAi: false,
  };
}

const ADVISOR_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function readCachedAdvisorReport(key: string): AdvisorReport | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.report && typeof parsed.savedAt === 'number' && Date.now() - parsed.savedAt < ADVISOR_CACHE_TTL_MS) {
      return parsed.report as AdvisorReport;
    }
    localStorage.removeItem(key);
  } catch {}
  return null;
}

function writeCachedAdvisorReport(key: string, report: AdvisorReport) {
  try {
    localStorage.setItem(key, JSON.stringify({ report, savedAt: Date.now() }));
  } catch {}
}

export const AiAdvisorModal: React.FC<AiAdvisorModalProps> = ({
  isOpen = true,
  onClose,
  transactions,
  wallets = [],
  rates = null,
  month,
  userId,
  embedded = false,
}) => {
  const currentMonthYM = getVenezuelaCurrentMonthYM();
  const [selectedMonth, setSelectedMonth] = useState<string>(month || currentMonthYM);
  const resolvedUserId = getSessionUserId(userId);

  const monthTransactions = useMemo(
    () =>
      transactions.filter(
        (t) => typeof t?.date === 'string' && t.date.startsWith(selectedMonth) && !isLegacySavingsTx(t)
      ),
    [transactions, selectedMonth]
  );

  // Instant local report always ready (0ms)
  const instantReport = useMemo(
    () => buildInstantLocalReport(monthTransactions, rates),
    [monthTransactions, rates]
  );

  // Scoped strictly to userId + selectedMonth fingerprint so accounts/months never collide or burn tokens
  const cacheKey = useMemo(
    () =>
      `cuentalo_advisor_v3_${resolvedUserId}_${selectedMonth}_${monthTransactions.length}_${instantReport.totalIncomeUsd}_${instantReport.totalExpenseUsd}`,
    [resolvedUserId, selectedMonth, monthTransactions.length, instantReport.totalIncomeUsd, instantReport.totalExpenseUsd]
  );

  const [report, setReport] = useState<AdvisorReport>(() => readCachedAdvisorReport(cacheKey) || instantReport);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  useEffect(() => {
    if (month) setSelectedMonth(month);
  }, [month]);

  useEffect(() => {
    const cached = readCachedAdvisorReport(cacheKey);
    if (cached) {
      setReport(cached);
      return;
    }
    setReport(instantReport);
  }, [cacheKey, instantReport]);

  const fetchAdvisorReport = useCallback(async (forceRefresh = false) => {
    if (monthTransactions.length === 0) return;

    if (!forceRefresh) {
      const cached = readCachedAdvisorReport(cacheKey);
      if (cached) {
        setReport(cached);
        return;
      }
    }

    setRefreshing(true);
    try {
      // Send only the selected month's transactions instead of the full history
      const data = await getFinancialAdvisorReport({
        transactions: monthTransactions,
        wallets,
        rates,
        month: selectedMonth,
        forceRefresh,
      });
      setReport(data);
      writeCachedAdvisorReport(cacheKey, data);
    } catch {
      // Keep instant local report cleanly without breaking UI
    } finally {
      setRefreshing(false);
    }
  }, [monthTransactions, wallets, rates, selectedMonth, cacheKey]);

  useEffect(() => {
    if (isOpen || embedded) {
      fetchAdvisorReport(false);
    }
  }, [isOpen, embedded, fetchAdvisorReport]);

  if (!embedded && !isOpen) return null;

  const monthLabel = formatMonthTitle(selectedMonth);
  const selectedYear = selectedMonth.split('-')[0] || '';
  const canGoNextMonth = selectedMonth < currentMonthYM;

  const shiftMonth = (delta: number) => {
    const [y, m] = selectedMonth.split('-').map(Number);
    if (!y || !m) return;
    const next = new Date(y, m - 1 + delta, 1);
    const nextYM = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
    if (nextYM <= currentMonthYM) {
      setSelectedMonth(nextYM);
    }
  };

  const netUsd = report.totalIncomeUsd - report.totalExpenseUsd;
  const totalFlow = report.totalIncomeUsd + report.totalExpenseUsd;
  const incomeSharePct = totalFlow > 0 ? Math.round((report.totalIncomeUsd / totalFlow) * 100) : 50;

  const content = (
    <div className="flex flex-col w-full text-neutral-900 dark:text-[#F8FAFC] font-sans">
      {/* Compact Editorial Month Navigation Header */}
      <div className={`flex items-center justify-between gap-2 ${embedded ? 'px-0.5 pt-0.5 pb-3.5' : 'px-6 pt-6 pb-4'}`}>
        <div
          className="inline-flex items-center gap-1 bg-neutral-200/75 dark:bg-[#18181B] border border-neutral-300/40 dark:border-white/[0.06] p-1 rounded-2xl"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Mes anterior"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-white/10 transition-colors"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="px-2.5 text-xs font-bold tracking-tight text-neutral-950 dark:text-white min-w-[112px] text-center">
            {monthLabel} {selectedYear}
          </span>
          <button
            type="button"
            disabled={!canGoNextMonth}
            onClick={() => shiftMonth(1)}
            aria-label="Mes siguiente"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight size={15} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchAdvisorReport(true)}
            disabled={refreshing}
            title="Actualizar análisis"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-neutral-200/75 dark:bg-[#18181B] border border-neutral-300/40 dark:border-white/[0.06] text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-colors disabled:opacity-50"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Actualizando' : 'Actualizar'}</span>
          </button>
          {onClose && !embedded && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-8 h-8 rounded-full bg-neutral-200/70 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 hover:bg-neutral-300/70 dark:hover:bg-neutral-700 flex items-center justify-center transition-colors"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Body - Redesigned Editorial Summary */}
      <div className={`${embedded ? 'px-0.5 pb-4' : 'px-6 pb-6 overflow-y-auto max-h-[78vh]'} space-y-3`}>
        {/* 1. Hero Net Balance + Flow Ratio Card */}
        <div className="p-5 rounded-[28px] bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.07] space-y-4 tabular-nums">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Balance de {monthLabel}
              </span>
              <p
                className={`text-3xl sm:text-4xl font-extrabold tracking-tight mt-1 ${
                  netUsd < 0 ? 'text-rose-500' : 'text-neutral-950 dark:text-white'
                }`}
              >
                {netUsd >= 0 ? '+' : '-'}$
                {Math.abs(netUsd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>

            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                report.savingsRate >= 15
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                  : report.savingsRate >= 0
                    ? 'bg-neutral-100 dark:bg-white/[0.07] text-neutral-700 dark:text-neutral-200 border-neutral-200/70 dark:border-white/10'
                    : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
              }`}
            >
              Margen {report.savingsRate.toFixed(0)}%
            </span>
          </div>

          {/* Slim Income vs Expense Ratio Bar */}
          <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-white/10 overflow-hidden flex">
            {totalFlow > 0 ? (
              <>
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${incomeSharePct}%` }}
                />
                <div
                  className="h-full bg-rose-500 transition-all duration-300"
                  style={{ width: `${100 - incomeSharePct}%` }}
                />
              </>
            ) : null}
          </div>

          {/* Integrated Income / Expense Split */}
          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-neutral-100 dark:border-white/[0.06]">
            <div className="flex items-center justify-between pt-2">
              <div>
                <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">Entró</span>
                <span className="text-base font-bold text-neutral-950 dark:text-white">
                  ${report.totalIncomeUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <ArrowUpRight size={20} strokeWidth={2.2} className="text-emerald-500 shrink-0" />
            </div>

            <div className="flex items-center justify-between pt-2 pl-3 border-l border-neutral-100 dark:border-white/[0.06]">
              <div>
                <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">Salió</span>
                <span className="text-base font-bold text-neutral-950 dark:text-white">
                  ${report.totalExpenseUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <ArrowDownRight size={20} strokeWidth={2.2} className="text-rose-500 shrink-0" />
            </div>
          </div>
        </div>

        {/* 2. Dino's Editorial Takeaway */}
        <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#18181B] border border-neutral-200/70 dark:border-white/[0.06] flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shrink-0 mt-0.5">
            <DinoIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              Lectura de Dino
            </span>
            <p className="text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
              {report.summary}
            </p>
          </div>
        </div>

        {/* 3. Top Expense Categories Breakdown */}
        {report.topCategories.length > 0 && (
          <div className="p-4 rounded-2xl bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.07] space-y-3 tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                En qué gastaste más
              </span>
              <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
                % del gasto
              </span>
            </div>
            <div className="space-y-3">
              {report.topCategories.map((cat) => (
                <div key={cat.category} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-neutral-900 dark:text-white truncate">
                      {cat.category}
                    </span>
                    <span className="text-neutral-500 dark:text-neutral-400 shrink-0">
                      <strong className="font-bold text-neutral-900 dark:text-white">${cat.amount.toFixed(2)}</strong> · {cat.percentage}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-neutral-100 dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-neutral-900 dark:bg-white transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(4, cat.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. Numbered Actionable Recommendations */}
        {report.recommendations && report.recommendations.length > 0 && (
          <div className="p-4 rounded-2xl bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.07] space-y-2.5">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Para mejorar tu mes
            </span>
            <div className="divide-y divide-neutral-100 dark:divide-white/[0.06]">
              {report.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 py-2.5 first:pt-1 last:pb-0 text-xs sm:text-[13px] text-neutral-700 dark:text-neutral-200 leading-relaxed"
                >
                  <span className="text-[11px] font-bold text-neutral-400 dark:text-neutral-500 tabular-nums mt-0.5 shrink-0">
                    0{idx + 1}
                  </span>
                  <p>{rec}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return <div className="w-full">{content}</div>;
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'tween', ease: 'easeOut', duration: 0.22 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-lg bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.07] rounded-t-[32px] sm:rounded-[32px] shadow-2xl overflow-hidden"
        >
          {content}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default AiAdvisorModal;
