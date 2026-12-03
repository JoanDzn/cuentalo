import { Currency, RateType, RateData, Transaction, Wallet } from '../types';

const VENEZUELA_TZ = 'America/Caracas';

/**
 * Returns YYYY-MM-DD in America/Caracas (UTC-4) so late-night transactions
 * never shift to the next day/month on UTC servers or browsers.
 */
export const getVenezuelaTodayYMD = (date: Date = new Date()): string => {
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: VENEZUELA_TZ,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(date);
    } catch {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
};

export const getVenezuelaCurrentMonthYM = (date: Date = new Date()): string => {
    return getVenezuelaTodayYMD(date).slice(0, 7);
};

export const getVenezuelaDateParts = (date: Date = new Date()): { year: number; month: number; day: number; ymd: string; monthKey: string } => {
    const ymd = getVenezuelaTodayYMD(date);
    const [year, month, day] = ymd.split('-').map(Number);
    return {
        year,
        month, // 1-12
        day,   // 1-31
        ymd,
        monthKey: ymd.slice(0, 7),
    };
};

/**
 * Parses a YYYY-MM-DD (or ISO string starting with YYYY-MM-DD) into a local Date
 * at midnight without UTC offset drift.
 */
export const parseYMDToLocalDate = (dateStr?: string | null): Date | null => {
    if (!dateStr) return null;
    const clean = String(dateStr).split('T')[0];
    const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
    const dmy = clean.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
    if (dmy) {
        return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    }
    const parsed = new Date(dateStr);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Normaliza un monto a USD basado en la tasa BCV
 */
export const normalizeToUSD = (
    amount: number,
    currency: Currency,
    rateType: RateType,
    rates: RateData
): { finalAmount: number; rateValue: number } => {
    const bcvRate = rates.bcv > 0 ? rates.bcv : 1;

    if (currency === 'VES') {
        return {
            finalAmount: Number((amount / bcvRate).toFixed(2)),
            rateValue: bcvRate
        };
    }

    // Conversión de Euro a USD usando relación BCV
    if (currency === 'USD' && rateType === 'euro') {
        const euroRate = rates.euro > 0 ? rates.euro : bcvRate;
        const vesValue = amount * euroRate;

        return {
            finalAmount: Number((vesValue / bcvRate).toFixed(2)),
            rateValue: euroRate
        };
    }

    // USDT equivale 1:1 a USD (no inflar por brecha BCV/USDT)
    if (currency === 'USD' && rateType === 'usdt') {
        return {
            finalAmount: amount,
            rateValue: rates.usdt > 0 ? rates.usdt : bcvRate
        };
    }

    // Default USD strictly
    return {
        finalAmount: amount,
        rateValue: bcvRate
    };
};

export const isLegacySavingsTx = (t: Pick<Transaction, 'category'>): boolean => {
    const cat = (t.category || '').trim().toLowerCase();
    return cat === 'ahorro' || cat === 'savings';
};

export const computeWalletNativeBalance = (
    wallet: Wallet,
    transactions: Transaction[],
    fallbackBcvRate?: number
): number => {
    const walletTxs = transactions.filter((t) => t.walletId === wallet.id);
    let deltaNative = 0;
    const safeBcv = fallbackBcvRate && fallbackBcvRate > 0 ? fallbackBcvRate : 0;

    for (const t of walletTxs) {
        const sign = t.type === 'income' ? 1 : -1;
        const usdVal = Number(t.amount) || 0;
        if (wallet.currency === 'VES') {
            if (t.originalCurrency === 'VES' && t.originalAmount != null) {
                deltaNative += sign * Number(t.originalAmount);
            } else if (t.rateValue && t.rateValue > 0) {
                deltaNative += sign * (usdVal * Number(t.rateValue));
            } else if (safeBcv > 0) {
                deltaNative += sign * (usdVal * safeBcv);
            } else {
                deltaNative += sign * usdVal;
            }
        } else {
            deltaNative += sign * usdVal;
        }
    }
    return Number(((wallet.initialBalance || 0) + deltaNative).toFixed(2));
};

/**
 * Computes consistent USD & VES totals matching the user's active wallets.
 * When active wallets exist, Balance Total equals the exact sum of active wallet balances
 * (ignoring deleted-wallet orphans and legacy Savings-module entries).
 */
export const computeAccountBalances = (
    wallets: Wallet[],
    selectedWallet: Wallet | null,
    transactions: Transaction[],
    rates: RateData
): { balanceUSD: number; balanceVES: number } => {
    const bcv = rates.bcv > 0 ? rates.bcv : 1;
    const usdt = rates.usdt > 0 ? rates.usdt : bcv;

    if (selectedWallet) {
        const nativeBal = computeWalletNativeBalance(selectedWallet, transactions, bcv);
        if (selectedWallet.currency === 'VES') {
            return {
                balanceVES: nativeBal,
                balanceUSD: Number((nativeBal / bcv).toFixed(2)),
            };
        }
        const rateToBs = selectedWallet.type === 'crypto' ? usdt : bcv;
        return {
            balanceUSD: nativeBal,
            balanceVES: Number((nativeBal * rateToBs).toFixed(2)),
        };
    }

    if (wallets.length > 0) {
        let totalUSD = 0;
        let totalVES = 0;
        for (const w of wallets) {
            const nativeBal = computeWalletNativeBalance(w, transactions, bcv);
            if (w.currency === 'VES') {
                totalVES += nativeBal;
                totalUSD += nativeBal / bcv;
            } else {
                const rateToBs = w.type === 'crypto' ? usdt : bcv;
                totalUSD += nativeBal;
                totalVES += nativeBal * rateToBs;
            }
        }
        return {
            balanceUSD: Number(totalUSD.toFixed(2)),
            balanceVES: Number(totalVES.toFixed(2)),
        };
    }

    // Fallback for legacy users with 0 wallets configured
    let totalUSD = 0;
    for (const t of transactions) {
        if (isLegacySavingsTx(t)) continue;
        totalUSD += t.type === 'income' ? (Number(t.amount) || 0) : -(Number(t.amount) || 0);
    }
    return {
        balanceUSD: Number(totalUSD.toFixed(2)),
        balanceVES: Number((totalUSD * bcv).toFixed(2)),
    };
};
