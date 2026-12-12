import crypto from 'crypto';
import mongoose from 'mongoose';
import { Transaction } from '../models/Transaction.js';
import { Wallet } from '../models/Wallet.js';
import { Budget } from '../models/Budget.js';
import { RecurringTransaction } from '../models/RecurringTransaction.js';
import { Mission } from '../models/Mission.js';
import { rateService } from './rateService.js';

export const VENEZUELA_WALLET_PRESETS = [
    { aliases: ['bdv', 'banco de venezuela', 'venezuela'], name: 'Banco de Venezuela', type: 'bank', currency: 'VES', color: '#E11D48', icon: 'landmark', institutionCode: 'bdv' },
    { aliases: ['banesco'], name: 'Banesco', type: 'bank', currency: 'VES', color: '#059669', icon: 'landmark', institutionCode: 'banesco' },
    { aliases: ['mercantil'], name: 'Mercantil', type: 'bank', currency: 'VES', color: '#2563EB', icon: 'landmark', institutionCode: 'mercantil' },
    { aliases: ['provincial', 'bbva'], name: 'Provincial', type: 'bank', currency: 'VES', color: '#1D4ED8', icon: 'landmark', institutionCode: 'provincial' },
    { aliases: ['bnc', 'nacional de credito'], name: 'BNC', type: 'bank', currency: 'VES', color: '#0284C7', icon: 'landmark', institutionCode: 'bnc' },
    { aliases: ['bancamiga'], name: 'Bancamiga', type: 'bank', currency: 'VES', color: '#7C3AED', icon: 'landmark', institutionCode: 'bancamiga' },
    { aliases: ['binance', 'usdt'], name: 'Binance', type: 'crypto', currency: 'USD', color: '#F59E0B', icon: 'bitcoin', institutionCode: 'binance' },
    { aliases: ['zelle'], name: 'Zelle', type: 'bank', currency: 'USD', color: '#6D28D9', icon: 'smartphone', institutionCode: 'zelle' },
    { aliases: ['efectivo bs', 'efectivo bolivares', 'cash bs'], name: 'Efectivo Bs', type: 'cash', currency: 'VES', color: '#14B8A6', icon: 'banknote', institutionCode: 'cash_ves' },
    { aliases: ['efectivo usd', 'efectivo dolares', 'efectivo', 'cash'], name: 'Efectivo USD', type: 'cash', currency: 'USD', color: '#10B981', icon: 'banknote', institutionCode: 'cash_usd' },
];

export function normalizeText(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
}

export function getVenezuelaTodayYMD() {
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Caracas',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date());
    } catch {
        return new Date().toISOString().slice(0, 10);
    }
}

export function getCurrentMonthYM() {
    return getVenezuelaTodayYMD().slice(0, 7);
}

export function getPreviousMonthYM(ym) {
    const [y, m] = ym.split('-').map(Number);
    if (!y || !m) return ym;
    const prev = new Date(y, m - 2, 1);
    return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

export function toYMD(val) {
    if (!val) return getVenezuelaTodayYMD();
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
        return val.toISOString().slice(0, 10);
    }
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
    return getVenezuelaTodayYMD();
}

export function normalizeMoneyToUSD(rawAmount, currency = 'USD', rateType = null, rates = { bcv: 396.37, euro: 470.28, usdt: 538 }) {
    const amount = Math.abs(Number(rawAmount) || 0);
    const bcv = Number(rates?.bcv) > 0 ? Number(rates.bcv) : 396.37;
    const euro = Number(rates?.euro) > 0 ? Number(rates.euro) : bcv * 1.1;
    const usdt = Number(rates?.usdt) > 0 ? Number(rates.usdt) : bcv;

    if (currency === 'VES') {
        const appliedRateType = rateType === 'usdt' || rateType === 'euro' ? rateType : 'bcv';
        const rateValue = appliedRateType === 'usdt' ? usdt : appliedRateType === 'euro' ? euro : bcv;
        const amountUsd = Number(Math.max(0.01, amount / rateValue).toFixed(2));
        return {
            amountUsd,
            originalAmount: Number(amount.toFixed(2)),
            originalCurrency: 'VES',
            rateType: appliedRateType,
            rateValue,
        };
    }

    if (rateType === 'euro') {
        const bsValue = amount * euro;
        const amountUsd = Number(Math.max(0.01, bsValue / bcv).toFixed(2));
        return {
            amountUsd,
            originalAmount: Number(amount.toFixed(2)),
            originalCurrency: 'USD',
            rateType: 'euro',
            rateValue: euro,
        };
    }

    if (rateType === 'usdt') {
        return {
            amountUsd: Number(Math.max(0.01, amount).toFixed(2)),
            originalAmount: Number(amount.toFixed(2)),
            originalCurrency: 'USD',
            rateType: 'usdt',
            rateValue: usdt,
        };
    }

    return {
        amountUsd: Number(Math.max(0.01, amount).toFixed(2)),
        originalAmount: undefined,
        originalCurrency: 'USD',
        rateType: null,
        rateValue: undefined,
    };
}

export function matchWalletFromList(wallets, hint) {
    if (!hint || !Array.isArray(wallets) || wallets.length === 0) return null;
    const h = normalizeText(hint);
    if (!h) return null;

    const exact = wallets.find((w) => {
        const n = normalizeText(w.name);
        const code = normalizeText(w.institutionCode || '');
        return n === h || (code && code === h);
    });
    if (exact) return exact;

    const partial = wallets.find((w) => {
        const n = normalizeText(w.name);
        const code = normalizeText(w.institutionCode || '');
        return n.includes(h) || h.includes(n) || (code && h.includes(code));
    });
    if (partial) return partial;

    for (const preset of VENEZUELA_WALLET_PRESETS) {
        if (preset.aliases.some((alias) => h.includes(alias))) {
            const match = wallets.find(
                (w) =>
                    normalizeText(w.institutionCode) === preset.institutionCode ||
                    preset.aliases.some((alias) => normalizeText(w.name).includes(alias))
            );
            if (match) return match;
        }
    }
    return null;
}

export function computeWalletsWithBalances(wallets, transactions, rates) {
    const bcv = Number(rates?.bcv) > 0 ? Number(rates.bcv) : 396.37;
    return wallets.map((w) => {
        const wid = String(w._id || w.id);
        const walletTxs = transactions.filter((t) => t.walletId && String(t.walletId) === wid);
        let deltaNative = 0;
        for (const t of walletTxs) {
            const sign = t.type === 'income' ? 1 : -1;
            const usdVal = Number(t.amount) || 0;
            if (w.currency === 'VES') {
                if (t.originalCurrency === 'VES' && t.originalAmount != null) {
                    deltaNative += sign * Number(t.originalAmount);
                } else if (t.rateValue && t.rateValue > 0) {
                    deltaNative += sign * (usdVal * Number(t.rateValue));
                } else {
                    deltaNative += sign * (usdVal * bcv);
                }
            } else {
                deltaNative += sign * usdVal;
            }
        }
        const currentBalance = Number(((Number(w.initialBalance) || 0) + deltaNative).toFixed(2));
        const balanceUsd = w.currency === 'VES' ? Number((currentBalance / bcv).toFixed(2)) : currentBalance;
        return {
            id: wid,
            name: w.name,
            type: w.type,
            currency: w.currency,
            color: w.color || '#10B981',
            initialBalance: Number(w.initialBalance) || 0,
            currentBalance,
            balanceUsd,
            transactionCount: walletTxs.length,
        };
    });
}

function formatUsd(val) {
    return `$${Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatBs(val) {
    return `${Number(val || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs`;
}

// ─── Gemini Function Declarations (compact for low input-token footprint) ────

export const DINO_FUNCTION_DECLARATIONS = [
    {
        name: 'get_financial_overview',
        description: 'Panorama financiero del mes: balance USD/Bs, ingresos, gastos, ahorro, comparativa mes anterior, top categorías, cuentas y tasas VE.',
        parameters: {
            type: 'OBJECT',
            properties: {
                month: { type: 'STRING', description: 'YYYY-MM (opcional, default mes actual).' },
            },
        },
    },
    {
        name: 'search_transactions',
        description: 'Filtra movimientos por texto, categoría, tipo, cuenta o fechas YYYY-MM-DD.',
        parameters: {
            type: 'OBJECT',
            properties: {
                query: { type: 'STRING', description: 'Texto en descripción/categoría.' },
                category: { type: 'STRING', description: 'Categoría.' },
                type: { type: 'STRING', description: 'expense | income' },
                walletName: { type: 'STRING', description: 'Cuenta/billetera.' },
                fromDate: { type: 'STRING', description: 'Desde YYYY-MM-DD.' },
                toDate: { type: 'STRING', description: 'Hasta YYYY-MM-DD.' },
                limit: { type: 'NUMBER', description: 'Máximo 1-15 (default 8).' },
            },
        },
    },
    {
        name: 'get_wallets_balances',
        description: 'Lista las cuentas del usuario con saldo real nativo y equivalente USD.',
        parameters: { type: 'OBJECT', properties: {} },
    },
    {
        name: 'get_budget_and_recurring',
        description: 'Presupuesto del mes (topes vs gasto) e ingresos/gastos fijos recurrentes.',
        parameters: {
            type: 'OBJECT',
            properties: {
                month: { type: 'STRING', description: 'YYYY-MM (opcional).' },
            },
        },
    },
    {
        name: 'get_savings_goals',
        description: 'Metas de ahorro del usuario con progreso.',
        parameters: { type: 'OBJECT', properties: {} },
    },
    {
        name: 'simulate_financial_scenario',
        description: 'Simula cambio USD/VES/EUR/USDT, viabilidad de compra o plan de ahorro.',
        parameters: {
            type: 'OBJECT',
            properties: {
                scenarioType: { type: 'STRING', description: 'exchange | affordability | savings_plan' },
                amount: { type: 'NUMBER', description: 'Monto positivo.' },
                currency: { type: 'STRING', description: 'USD | VES' },
                months: { type: 'NUMBER', description: 'Meses (para savings_plan).' },
                label: { type: 'STRING', description: 'Artículo o meta.' },
            },
            required: ['scenarioType', 'amount'],
        },
    },
    {
        name: 'create_transaction',
        description: 'Registra gasto, ingreso o ahorro inmediatamente (con botón Deshacer).',
        parameters: {
            type: 'OBJECT',
            properties: {
                amount: { type: 'NUMBER', description: 'Monto positivo.' },
                currency: { type: 'STRING', description: 'USD | VES' },
                type: { type: 'STRING', description: 'expense | income' },
                description: { type: 'STRING', description: 'Descripción breve.' },
                category: { type: 'STRING', description: 'Comida, Transporte, Servicios, Hogar, Salud, Ocio, Ahorro, Sueldo, Ventas, Otros.' },
                date: { type: 'STRING', description: 'YYYY-MM-DD (default hoy VE).' },
                rateType: { type: 'STRING', description: 'bcv | usdt | euro' },
                walletName: { type: 'STRING', description: 'Cuenta opcional.' },
            },
            required: ['amount', 'type', 'description'],
        },
    },
    {
        name: 'transfer_between_wallets',
        description: 'Transfiere saldo entre dos cuentas del usuario.',
        parameters: {
            type: 'OBJECT',
            properties: {
                amount: { type: 'NUMBER' },
                currency: { type: 'STRING', description: 'USD | VES' },
                fromWalletName: { type: 'STRING' },
                toWalletName: { type: 'STRING' },
                rateType: { type: 'STRING', description: 'bcv | usdt' },
                note: { type: 'STRING' },
            },
            required: ['amount', 'fromWalletName', 'toWalletName'],
        },
    },
    {
        name: 'create_wallet',
        description: 'Crea cuenta/billetera nueva (bancos VE, Binance, Zelle, Efectivo).',
        parameters: {
            type: 'OBJECT',
            properties: {
                name: { type: 'STRING' },
                currency: { type: 'STRING', description: 'USD | VES' },
                type: { type: 'STRING', description: 'bank | crypto | cash | ewallet | other' },
                initialBalance: { type: 'NUMBER' },
            },
            required: ['name'],
        },
    },
    {
        name: 'upsert_budget_category',
        description: 'Crea/actualiza ingreso esperado o topes por categoría del mes.',
        parameters: {
            type: 'OBJECT',
            properties: {
                month: { type: 'STRING' },
                expectedIncome: { type: 'NUMBER' },
                categories: {
                    type: 'ARRAY',
                    items: {
                        type: 'OBJECT',
                        properties: {
                            name: { type: 'STRING' },
                            assignedAmount: { type: 'NUMBER' },
                        },
                        required: ['name', 'assignedAmount'],
                    },
                },
            },
        },
    },
    {
        name: 'create_recurring_item',
        description: 'Crea un gasto o ingreso fijo mensual.',
        parameters: {
            type: 'OBJECT',
            properties: {
                name: { type: 'STRING' },
                amount: { type: 'NUMBER', description: 'USD.' },
                day: { type: 'NUMBER', description: '1-31.' },
                type: { type: 'STRING', description: 'expense | income' },
                category: { type: 'STRING' },
            },
            required: ['name', 'amount', 'type'],
        },
    },
    {
        name: 'create_savings_goal',
        description: 'Crea una meta de ahorro.',
        parameters: {
            type: 'OBJECT',
            properties: {
                title: { type: 'STRING' },
                targetAmount: { type: 'NUMBER', description: 'USD.' },
                description: { type: 'STRING' },
                tip: { type: 'STRING' },
            },
            required: ['title', 'targetAmount'],
        },
    },
    {
        name: 'propose_update_transaction',
        description: 'Propone editar una transacción (genera tarjeta de confirmación).',
        parameters: {
            type: 'OBJECT',
            properties: {
                transactionId: { type: 'STRING' },
                searchQuery: { type: 'STRING' },
                newAmount: { type: 'NUMBER' },
                newCurrency: { type: 'STRING', description: 'USD | VES' },
                newDescription: { type: 'STRING' },
                newCategory: { type: 'STRING' },
                newDate: { type: 'STRING' },
                newWalletName: { type: 'STRING' },
                newType: { type: 'STRING', description: 'expense | income' },
            },
        },
    },
    {
        name: 'propose_delete_transaction',
        description: 'Propone eliminar una transacción (genera tarjeta de confirmación).',
        parameters: {
            type: 'OBJECT',
            properties: {
                transactionId: { type: 'STRING' },
                searchQuery: { type: 'STRING' },
            },
        },
    },
    {
        name: 'propose_delete_recurring',
        description: 'Propone eliminar un gasto/ingreso fijo (requiere confirmación).',
        parameters: {
            type: 'OBJECT',
            properties: {
                recurringId: { type: 'STRING' },
                name: { type: 'STRING' },
            },
        },
    },
    {
        name: 'save_user_preference',
        description: 'Guarda preferencia financiera permanente del usuario (máx 140 chars).',
        parameters: {
            type: 'OBJECT',
            properties: {
                note: { type: 'STRING' },
            },
            required: ['note'],
        },
    },
];

// Mirrors frontend computeAccountBalances so Dino reports the exact same global USD/Bs totals
function computeConsistentGlobalBalances(wallets, walletsWithBalances, allTx, rates) {
    const bcv = Number(rates?.bcv) > 0 ? Number(rates.bcv) : 1;
    const usdt = Number(rates?.usdt) > 0 ? Number(rates.usdt) : bcv;

    if (wallets.length > 0) {
        let totalUsd = 0;
        let totalBs = 0;
        for (const w of walletsWithBalances) {
            if (w.currency === 'VES') {
                totalBs += w.currentBalance;
                totalUsd += w.currentBalance / bcv;
            } else {
                const rateToBs = w.type === 'crypto' ? usdt : bcv;
                totalUsd += w.currentBalance;
                totalBs += w.currentBalance * rateToBs;
            }
        }
        return {
            totalBalanceUsd: Number(totalUsd.toFixed(2)),
            totalBalanceBs: Number(totalBs.toFixed(2)),
        };
    }

    let fallbackUsd = 0;
    for (const t of allTx) {
        const cat = normalizeText(t.category);
        if (cat === 'ahorro' || cat === 'savings') continue;
        fallbackUsd += t.type === 'income' ? (Number(t.amount) || 0) : -(Number(t.amount) || 0);
    }
    return {
        totalBalanceUsd: Number(fallbackUsd.toFixed(2)),
        totalBalanceBs: Number((fallbackUsd * bcv).toFixed(2)),
    };
}

// ─── Tool Executor ───────────────────────────────────────────────────────────

const DINO_MAX_AMOUNT = 1_000_000_000_000;

export async function executeDinoTool(toolName, rawArgs, context) {
    const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
    const { userId, conversation, collector } = context;
    let ratesCache = null;
    const getRates = async () => {
        if (!ratesCache) ratesCache = await rateService.getRates();
        return ratesCache;
    };
    const todayYMD = getVenezuelaTodayYMD();

    switch (toolName) {
        case 'get_financial_overview': {
            const month = /^\d{4}-\d{2}$/.test(args.month || '') ? args.month : getCurrentMonthYM();
            const prevMonth = getPreviousMonthYM(month);

            const [rates, allTx, wallets] = await Promise.all([
                getRates(),
                Transaction.find({ userId, isDeleted: false }).sort({ date: -1, createdAt: -1 }).lean(),
                Wallet.find({ userId, isDeleted: false }).sort({ createdAt: 1 }).lean(),
            ]);

            const walletsWithBalances = computeWalletsWithBalances(wallets, allTx, rates);
            const monthTx = allTx.filter((t) => toYMD(t.date).startsWith(month));
            const prevMonthTx = allTx.filter((t) => toYMD(t.date).startsWith(prevMonth));

            const sumMonth = (list) => {
                let income = 0;
                let expense = 0;
                let savings = 0;
                const byCategory = {};
                let vesBs = 0;
                let vesUsdBcv = 0;

                for (const t of list) {
                    const amt = Number(t.amount) || 0;
                    const isSaving = normalizeText(t.category).includes('ahorro') || normalizeText(t.category) === 'savings';
                    if (t.type === 'income') {
                        income += amt;
                    } else if (isSaving) {
                        savings += amt;
                    } else {
                        expense += amt;
                        const cat = t.category || 'Otros';
                        byCategory[cat] = (byCategory[cat] || 0) + amt;
                        if (t.originalCurrency === 'VES' && t.originalAmount) {
                            vesBs += Number(t.originalAmount) || 0;
                            vesUsdBcv += amt;
                        }
                    }
                }
                return {
                    income: Number(income.toFixed(2)),
                    expense: Number(expense.toFixed(2)),
                    savings: Number(savings.toFixed(2)),
                    byCategory,
                    vesBs: Number(vesBs.toFixed(2)),
                    vesUsdBcv: Number(vesUsdBcv.toFixed(2)),
                    count: list.length,
                };
            };

            const curr = sumMonth(monthTx);
            const prev = sumMonth(prevMonthTx);

            // Global net balance aligned with frontend computeAccountBalances (exact sum of active wallets)
            const { totalBalanceUsd, totalBalanceBs } = computeConsistentGlobalBalances(
                wallets,
                walletsWithBalances,
                allTx,
                rates
            );

            const savingsRate = curr.income > 0
                ? Number((((curr.income - curr.expense) / curr.income) * 100).toFixed(1))
                : 0;

            const topCategories = Object.entries(curr.byCategory)
                .map(([category, amount]) => ({
                    category,
                    amount: Number(amount.toFixed(2)),
                    percentage: curr.expense > 0 ? Number(((amount / curr.expense) * 100).toFixed(1)) : 0,
                }))
                .sort((a, b) => b.amount - a.amount)
                .slice(0, 5);

            const gapPct = rates.bcv > 0
                ? Number((((rates.usdt - rates.bcv) / rates.bcv) * 100).toFixed(1))
                : 0;

            const expenseDeltaPct = prev.expense > 0
                ? Number((((curr.expense - prev.expense) / prev.expense) * 100).toFixed(1))
                : null;

            collector.cards.push({
                type: 'metrics',
                title: `Panorama ${month}`,
                subtitle: `BCV ${rates.bcv.toFixed(2)} Bs · USDT ${rates.usdt.toFixed(2)} Bs (Brecha ${gapPct}%)`,
                data: {
                    balanceUsd: totalBalanceUsd,
                    balanceBs: totalBalanceBs,
                    incomeUsd: curr.income,
                    expenseUsd: curr.expense,
                    savingsUsd: curr.savings,
                    savingsRate,
                    topCategories: topCategories.slice(0, 4),
                },
            });

            return {
                month,
                totalBalanceUsd,
                totalBalanceBs,
                currentMonth: {
                    incomeUsd: curr.income,
                    expenseUsd: curr.expense,
                    savingsUsd: curr.savings,
                    netUsd: Number((curr.income - curr.expense).toFixed(2)),
                    savingsRatePct: savingsRate,
                    transactionCount: curr.count,
                    vesExpenseBs: curr.vesBs,
                    topCategories,
                },
                previousMonth: {
                    month: prevMonth,
                    incomeUsd: prev.income,
                    expenseUsd: prev.expense,
                    expenseDeltaPct,
                },
                rates: {
                    bcv: rates.bcv,
                    euro: rates.euro,
                    usdt: rates.usdt,
                    gapPct,
                },
                wallets: walletsWithBalances.map((w) => ({
                    name: w.name,
                    currency: w.currency,
                    currentBalance: w.currentBalance,
                    balanceUsd: w.balanceUsd,
                })),
            };
        }

        case 'search_transactions': {
            const [allTx, wallets] = await Promise.all([
                Transaction.find({ userId, isDeleted: false }).sort({ date: -1, createdAt: -1 }).lean(),
                Wallet.find({ userId, isDeleted: false }).lean(),
            ]);
            const walletById = new Map(wallets.map((w) => [String(w._id), w.name]));

            let filtered = allTx;
            if (args.type === 'income' || args.type === 'expense') {
                filtered = filtered.filter((t) => t.type === args.type);
            }
            if (args.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(args.fromDate)) {
                filtered = filtered.filter((t) => toYMD(t.date) >= args.fromDate);
            }
            if (args.toDate && /^\d{4}-\d{2}-\d{2}$/.test(args.toDate)) {
                filtered = filtered.filter((t) => toYMD(t.date) <= args.toDate);
            }
            if (args.walletName) {
                const targetW = matchWalletFromList(wallets, args.walletName);
                if (targetW) {
                    const tid = String(targetW._id);
                    filtered = filtered.filter((t) => t.walletId && String(t.walletId) === tid);
                } else {
                    filtered = [];
                }
            }
            if (args.category) {
                const catNorm = normalizeText(args.category);
                filtered = filtered.filter((t) => normalizeText(t.category).includes(catNorm));
            }
            if (args.query) {
                const qNorm = normalizeText(args.query);
                filtered = filtered.filter(
                    (t) =>
                        normalizeText(t.description).includes(qNorm) ||
                        normalizeText(t.category).includes(qNorm)
                );
            }

            const totalIncome = Number(
                filtered.filter((t) => t.type === 'income').reduce((a, t) => a + (Number(t.amount) || 0), 0).toFixed(2)
            );
            const totalExpense = Number(
                filtered.filter((t) => t.type === 'expense').reduce((a, t) => a + (Number(t.amount) || 0), 0).toFixed(2)
            );
            const limit = Math.min(15, Math.max(1, Number(args.limit) || 8));
            const items = filtered.slice(0, limit).map((t) => ({
                id: String(t._id),
                description: t.description,
                amountUsd: Number(t.amount),
                originalAmount: t.originalAmount || null,
                originalCurrency: t.originalCurrency || 'USD',
                category: t.category,
                type: t.type,
                date: toYMD(t.date),
                walletName: t.walletId ? walletById.get(String(t.walletId)) || null : null,
            }));

            if (items.length > 0) {
                collector.cards.push({
                    type: 'transactions',
                    title: args.query ? `Movimientos: "${args.query}"` : args.category ? `Categoría: ${args.category}` : 'Movimientos encontrados',
                    subtitle: `${filtered.length} en total · Gastos ${formatUsd(totalExpense)} · Ingresos ${formatUsd(totalIncome)}`,
                    data: { items: items.slice(0, 6), totalCount: filtered.length, totalExpense, totalIncome },
                });
            }

            return {
                totalCount: filtered.length,
                totalIncomeUsd: totalIncome,
                totalExpenseUsd: totalExpense,
                items: items.slice(0, 8).map((i) => ({
                    id: i.id,
                    desc: i.description,
                    usd: i.amountUsd,
                    type: i.type,
                    cat: i.category,
                    date: i.date,
                    wallet: i.walletName,
                })),
            };
        }

        case 'get_wallets_balances': {
            const [rates, wallets, allTx] = await Promise.all([
                getRates(),
                Wallet.find({ userId, isDeleted: false }).sort({ createdAt: 1 }).lean(),
                Transaction.find({ userId, isDeleted: false }).lean(),
            ]);
            const result = computeWalletsWithBalances(wallets, allTx, rates);
            const totalUsd = Number(result.reduce((acc, w) => acc + w.balanceUsd, 0).toFixed(2));

            if (result.length > 0) {
                collector.cards.push({
                    type: 'wallets',
                    title: 'Tus cuentas',
                    subtitle: `Total combinado ≈ ${formatUsd(totalUsd)}`,
                    data: { wallets: result, totalUsd },
                });
            }

            return {
                count: result.length,
                totalUsd,
                wallets: result.map((w) => ({
                    name: w.name,
                    currency: w.currency,
                    type: w.type,
                    balance: w.currentBalance,
                    usd: w.balanceUsd,
                })),
            };
        }

        case 'get_budget_and_recurring': {
            const month = /^\d{4}-\d{2}$/.test(args.month || '') ? args.month : getCurrentMonthYM();
            const [budget, recurring, allTx] = await Promise.all([
                Budget.findOne({ userId, month }).lean(),
                RecurringTransaction.find({ user: userId, active: { $ne: false } }).sort({ day: 1 }).lean(),
                Transaction.find({ userId, isDeleted: false, type: 'expense' }).lean(),
            ]);

            const monthExpenses = allTx.filter((t) => toYMD(t.date).startsWith(month));
            const spentByCat = {};
            for (const t of monthExpenses) {
                const key = normalizeText(t.category || 'Otros');
                spentByCat[key] = (spentByCat[key] || 0) + (Number(t.amount) || 0);
            }

            const categories = (budget?.categories || []).map((c) => {
                const spent = Number((spentByCat[normalizeText(c.name)] || 0).toFixed(2));
                const assigned = Number(c.assignedAmount) || 0;
                const remaining = Number((assigned - spent).toFixed(2));
                const pct = assigned > 0 ? Number(((spent / assigned) * 100).toFixed(1)) : 0;
                return { name: c.name, assignedAmount: assigned, spent, remaining, pct };
            });

            const recurringList = recurring.map((r) => ({
                id: String(r._id),
                name: r.name,
                amount: Number(r.amount),
                day: r.day,
                type: r.type,
                category: r.category || 'General',
            }));

            const totalFixedExpense = Number(
                recurringList.filter((r) => r.type === 'expense').reduce((a, r) => a + r.amount, 0).toFixed(2)
            );
            const totalFixedIncome = Number(
                recurringList.filter((r) => r.type === 'income').reduce((a, r) => a + r.amount, 0).toFixed(2)
            );

            if (categories.length > 0 || recurringList.length > 0) {
                collector.cards.push({
                    type: 'budget',
                    title: `Presupuesto y fijos (${month})`,
                    subtitle: `Fijos: +${formatUsd(totalFixedIncome)} / -${formatUsd(totalFixedExpense)}`,
                    data: {
                        expectedIncome: budget?.expectedIncome || 0,
                        categories,
                        recurring: recurringList.slice(0, 6),
                    },
                });
            }

            return {
                month,
                hasBudget: Boolean(budget && categories.length > 0),
                expectedIncome: budget?.expectedIncome || 0,
                categories,
                recurring: recurringList,
                totalFixedExpense,
                totalFixedIncome,
            };
        }

        case 'get_savings_goals': {
            const missions = await Mission.find({ userId, isDeleted: false }).sort({ createdAt: -1 }).lean();
            return {
                count: missions.length,
                goals: missions.map((m) => ({
                    id: String(m._id),
                    title: m.title,
                    description: m.description || '',
                    targetAmount: m.targetAmount || m.targetProgress || 0,
                    currentProgress: m.currentProgress || m.currentAmount || 0,
                    status: m.status,
                    tip: m.tip || '',
                })),
            };
        }

        case 'simulate_financial_scenario': {
            const rates = await getRates();
            const scenarioType = args.scenarioType || 'exchange';
            const amount = Math.abs(Number(args.amount) || 0);
            const currency = args.currency === 'VES' ? 'VES' : 'USD';
            const bcv = rates.bcv;
            const usdt = rates.usdt;
            const euro = rates.euro;
            const gapPct = bcv > 0 ? Number((((usdt - bcv) / bcv) * 100).toFixed(1)) : 0;

            if (scenarioType === 'exchange') {
                const inBsBcv = currency === 'VES' ? amount : Number((amount * bcv).toFixed(2));
                const inBsUsdt = currency === 'VES' ? amount : Number((amount * usdt).toFixed(2));
                const inUsdBcv = currency === 'VES' ? Number((amount / bcv).toFixed(2)) : amount;
                const inUsdUsdt = currency === 'VES' ? Number((amount / usdt).toFixed(2)) : Number((inBsBcv / usdt).toFixed(2));
                const inEur = currency === 'VES' ? Number((amount / euro).toFixed(2)) : Number((inBsBcv / euro).toFixed(2));
                const gapAdvantageUsd = Number(Math.abs(inUsdBcv - inUsdUsdt).toFixed(2));

                collector.cards.push({
                    type: 'simulation',
                    title: currency === 'VES' ? `Equivalencia de ${formatBs(amount)}` : `Conversión de ${formatUsd(amount)}`,
                    subtitle: `Brecha BCV vs USDT: ${gapPct}%`,
                    data: {
                        rows: [
                            { label: 'A tasa BCV', value: currency === 'VES' ? formatUsd(inUsdBcv) : formatBs(inBsBcv) },
                            { label: 'A tasa USDT', value: currency === 'VES' ? formatUsd(inUsdUsdt) : formatBs(inBsUsdt) },
                            { label: 'A tasa Euro BCV', value: `${inEur.toFixed(2)} €` },
                            { label: 'Diferencia cambiaria', value: formatUsd(gapAdvantageUsd) },
                        ],
                    },
                });

                return {
                    scenarioType,
                    amount,
                    currency,
                    rates: { bcv, euro, usdt, gapPct },
                    inUsdBcv,
                    inUsdUsdt,
                    inBsBcv,
                    inBsUsdt,
                    gapAdvantageUsd,
                };
            }

            if (scenarioType === 'affordability') {
                const costUsd = currency === 'VES' ? Number((amount / bcv).toFixed(2)) : amount;
                const [allTx, wallets, recurring] = await Promise.all([
                    Transaction.find({ userId, isDeleted: false }).lean(),
                    Wallet.find({ userId, isDeleted: false }).lean(),
                    RecurringTransaction.find({ user: userId, type: 'expense', active: { $ne: false } }).lean(),
                ]);

                const walletsWithBalances = computeWalletsWithBalances(wallets, allTx, rates);
                const { totalBalanceUsd: currentBalanceUsd } = computeConsistentGlobalBalances(
                    wallets,
                    walletsWithBalances,
                    allTx,
                    rates
                );

                const todayDay = Number(todayYMD.slice(8, 10)) || 1;
                const upcomingFixedUsd = Number(
                    recurring
                        .filter((r) => r.day > todayDay)
                        .reduce((a, r) => a + (Number(r.amount) || 0), 0)
                        .toFixed(2)
                );

                const afterPurchaseUsd = Number((currentBalanceUsd - costUsd).toFixed(2));
                const freeAfterFixedUsd = Number((currentBalanceUsd - upcomingFixedUsd - costUsd).toFixed(2));
                const verdict =
                    freeAfterFixedUsd >= 0
                        ? 'viable'
                        : afterPurchaseUsd >= 0
                            ? 'ajustado'
                            : 'insuficiente';

                collector.cards.push({
                    type: 'simulation',
                    title: args.label ? `¿Te alcanza para ${args.label}?` : `Evaluación de compra (${formatUsd(costUsd)})`,
                    subtitle: verdict === 'viable' ? 'Viable sin afectar fijos' : verdict === 'ajustado' ? 'Ajustado: compromete pagos fijos pendientes' : 'Supera tu balance actual',
                    data: {
                        rows: [
                            { label: 'Balance actual', value: formatUsd(currentBalanceUsd) },
                            { label: 'Costo estimado', value: formatUsd(costUsd) },
                            { label: 'Pagos fijos pendientes', value: formatUsd(upcomingFixedUsd) },
                            { label: 'Margen después de todo', value: formatUsd(freeAfterFixedUsd) },
                        ],
                    },
                });

                return {
                    scenarioType,
                    label: args.label || 'compra',
                    costUsd,
                    currentBalanceUsd,
                    upcomingFixedUsd,
                    afterPurchaseUsd,
                    freeAfterFixedUsd,
                    verdict,
                };
            }

            // savings_plan
            const months = Math.max(1, Math.min(120, Math.round(Number(args.months) || 6)));
            const targetUsd = currency === 'VES' ? Number((amount / bcv).toFixed(2)) : amount;
            const perMonth = Number((targetUsd / months).toFixed(2));
            const perWeek = Number((perMonth / 4.33).toFixed(2));
            const perDay = Number((perMonth / 30).toFixed(2));

            collector.cards.push({
                type: 'simulation',
                title: args.label ? `Plan de ahorro: ${args.label}` : `Plan para reunir ${formatUsd(targetUsd)}`,
                subtitle: `En ${months} ${months === 1 ? 'mes' : 'meses'}`,
                data: {
                    rows: [
                        { label: 'Por mes', value: formatUsd(perMonth) },
                        { label: 'Por semana', value: formatUsd(perWeek) },
                        { label: 'Por día', value: formatUsd(perDay) },
                        { label: 'En Bs al mes (BCV)', value: formatBs(perMonth * bcv) },
                    ],
                },
            });

            return { scenarioType, targetUsd, months, perMonth, perWeek, perDay };
        }

        case 'create_transaction': {
            const rawAmount = Number(args.amount);
            if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
                return { ok: false, error: 'El monto debe ser mayor a cero.' };
            }
            if (rawAmount > DINO_MAX_AMOUNT) {
                return { ok: false, error: 'El monto es demasiado grande.' };
            }
            const currency = args.currency === 'VES' ? 'VES' : 'USD';
            const type = args.type === 'income' ? 'income' : 'expense';
            const description = String(args.description || (type === 'income' ? 'Ingreso' : 'Gasto')).trim().slice(0, 100);
            const category = String(args.category || (type === 'income' ? 'Ingresos' : 'Otros')).trim().slice(0, 50);
            const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(args.date || '') ? args.date : todayYMD;
            const rateType = ['bcv', 'euro', 'usdt'].includes(args.rateType) ? args.rateType : (currency === 'VES' ? 'bcv' : null);

            const [rates, wallets] = await Promise.all([
                getRates(),
                Wallet.find({ userId, isDeleted: false }).lean(),
            ]);
            let matchedWallet = matchWalletFromList(wallets, args.walletName);
            if (!matchedWallet && wallets.length > 0) {
                if (rateType === 'usdt') {
                    const cryptos = wallets.filter((w) => w.type === 'crypto');
                    if (cryptos.length === 1) matchedWallet = cryptos[0];
                }
                if (!matchedWallet) {
                    const sameCur = wallets.filter((w) => w.currency === currency);
                    if (sameCur.length === 1) matchedWallet = sameCur[0];
                    else matchedWallet = sameCur.find((w) => w.isDefault) || null;
                }
                if (!matchedWallet && wallets.length === 1) {
                    matchedWallet = wallets[0];
                }
            }
            const normalized = normalizeMoneyToUSD(rawAmount, currency, rateType, rates);

            const tx = await Transaction.create({
                userId,
                amount: normalized.amountUsd,
                description,
                category,
                date: new Date(`${dateStr}T12:00:00.000Z`),
                type,
                originalAmount: normalized.originalAmount,
                originalCurrency: normalized.originalCurrency,
                rateType: normalized.rateType,
                rateValue: normalized.rateValue,
                walletId: matchedWallet ? matchedWallet._id : null,
            });

            const actionId = crypto.randomUUID();
            collector.didMutateData = true;
            collector.executedActions.push({
                actionId,
                toolName: 'create_transaction',
                kind: 'transaction',
                title: description,
                subtitle: [category, dateStr, matchedWallet?.name].filter(Boolean).join(' · '),
                amountLabel: `${type === 'income' ? '+' : '-'}${formatUsd(normalized.amountUsd)}${currency === 'VES' ? ` (${formatBs(rawAmount)})` : ''}`,
                direction: type === 'income' ? 'income' : 'expense',
                status: 'executed',
                undoData: { transactionId: String(tx._id) },
            });

            return {
                ok: true,
                transactionId: String(tx._id),
                amountUsd: normalized.amountUsd,
                currency,
                originalAmount: rawAmount,
                type,
                category,
                description,
                date: dateStr,
                walletName: matchedWallet?.name || null,
            };
        }

        case 'transfer_between_wallets': {
            const rawAmount = Number(args.amount);
            if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > DINO_MAX_AMOUNT) {
                return { ok: false, error: 'El monto a transferir debe ser positivo y realista.' };
            }
            const [rates, wallets] = await Promise.all([
                getRates(),
                Wallet.find({ userId, isDeleted: false }).lean(),
            ]);
            const fromW = matchWalletFromList(wallets, args.fromWalletName);
            const toW = matchWalletFromList(wallets, args.toWalletName);

            if (!fromW || !toW) {
                return {
                    ok: false,
                    error: `No encontré alguna de las cuentas. Cuentas disponibles: ${wallets.map((w) => w.name).join(', ') || 'ninguna'}.`,
                };
            }
            if (String(fromW._id) === String(toW._id)) {
                return { ok: false, error: 'La cuenta de origen y destino deben ser diferentes.' };
            }

            const currency = args.currency === 'VES' ? 'VES' : (fromW.currency || 'USD');
            const rateType = args.rateType === 'usdt' ? 'usdt' : (currency === 'VES' ? 'bcv' : null);
            const normalized = normalizeMoneyToUSD(rawAmount, currency, rateType, rates);
            const nowDate = new Date(`${todayYMD}T12:00:00.000Z`);
            const noteSuffix = args.note ? ` (${String(args.note).trim().slice(0, 40)})` : '';

            const outTx = await Transaction.create({
                userId,
                amount: normalized.amountUsd,
                description: `Transferencia a ${toW.name}${noteSuffix}`,
                category: 'Transferencia',
                date: nowDate,
                type: 'expense',
                originalAmount: normalized.originalAmount,
                originalCurrency: normalized.originalCurrency,
                rateType: normalized.rateType,
                rateValue: normalized.rateValue,
                walletId: fromW._id,
            });

            let inTx;
            try {
                inTx = await Transaction.create({
                    userId,
                    amount: normalized.amountUsd,
                    description: `Transferencia desde ${fromW.name}${noteSuffix}`,
                    category: 'Transferencia',
                    date: nowDate,
                    type: 'income',
                    originalAmount: toW.currency === 'VES'
                        ? (currency === 'VES' ? rawAmount : Number((normalized.amountUsd * (rateType === 'usdt' ? rates.usdt : rates.bcv)).toFixed(2)))
                        : undefined,
                    originalCurrency: toW.currency === 'VES' ? 'VES' : 'USD',
                    rateType: toW.currency === 'VES' ? (rateType || 'bcv') : normalized.rateType,
                    rateValue: toW.currency === 'VES' ? (rateType === 'usdt' ? rates.usdt : rates.bcv) : normalized.rateValue,
                    walletId: toW._id,
                });
            } catch (inErr) {
                // Rollback debit leg if credit leg fails so funds never vanish
                await Transaction.deleteOne({ _id: outTx._id }).catch(() => {});
                throw inErr;
            }

            collector.didMutateData = true;
            collector.executedActions.push({
                actionId: crypto.randomUUID(),
                toolName: 'transfer_between_wallets',
                kind: 'transfer',
                title: `${fromW.name} → ${toW.name}`,
                subtitle: `Transferencia · ${todayYMD}`,
                amountLabel: currency === 'VES' ? `${formatBs(rawAmount)} (≈ ${formatUsd(normalized.amountUsd)})` : formatUsd(normalized.amountUsd),
                direction: 'neutral',
                status: 'executed',
                undoData: { transactionIds: [String(outTx._id), String(inTx._id)] },
            });

            return {
                ok: true,
                fromWallet: fromW.name,
                toWallet: toW.name,
                amountUsd: normalized.amountUsd,
            };
        }

        case 'create_wallet': {
            const rawName = String(args.name || '').trim().slice(0, 50);
            if (!rawName) return { ok: false, error: 'Necesito el nombre de la cuenta.' };

            const existing = await Wallet.find({ userId, isDeleted: false }).lean();
            const duplicate = existing.find((w) => normalizeText(w.name) === normalizeText(rawName));
            if (duplicate) {
                return { ok: false, error: `Ya tienes una cuenta llamada "${duplicate.name}".` };
            }

            const preset = VENEZUELA_WALLET_PRESETS.find((p) =>
                p.aliases.some((alias) => normalizeText(rawName).includes(alias))
            );
            const currency = args.currency === 'VES' || args.currency === 'USD'
                ? args.currency
                : (preset?.currency || 'USD');
            const type = ['bank', 'crypto', 'cash', 'ewallet', 'other'].includes(args.type)
                ? args.type
                : (preset?.type || 'bank');
            const initialBalance = Math.min(DINO_MAX_AMOUNT, Math.max(0, Number(args.initialBalance) || 0));

            const wallet = await Wallet.create({
                userId,
                name: rawName,
                type,
                currency,
                initialBalance,
                color: preset?.color || (currency === 'VES' ? '#14B8A6' : '#10B981'),
                icon: preset?.icon || 'wallet',
                institutionCode: preset?.institutionCode || null,
            });

            collector.didMutateData = true;
            collector.executedActions.push({
                actionId: crypto.randomUUID(),
                toolName: 'create_wallet',
                kind: 'wallet',
                title: `Cuenta ${wallet.name}`,
                subtitle: `${currency === 'VES' ? 'Bolívares' : 'Dólares'} · Saldo inicial`,
                amountLabel: currency === 'VES' ? formatBs(initialBalance) : formatUsd(initialBalance),
                direction: 'neutral',
                status: 'executed',
                undoData: { walletId: String(wallet._id) },
            });

            return {
                ok: true,
                walletId: String(wallet._id),
                name: wallet.name,
                currency: wallet.currency,
                initialBalance,
            };
        }

        case 'upsert_budget_category': {
            const month = /^\d{4}-\d{2}$/.test(args.month || '') ? args.month : getCurrentMonthYM();
            const existing = await Budget.findOne({ userId, month });
            const previousSnapshot = existing
                ? { existed: true, expectedIncome: existing.expectedIncome, categories: existing.categories.map((c) => ({ name: c.name, assignedAmount: c.assignedAmount })) }
                : { existed: false };

            const mergedCategories = existing
                ? existing.categories.map((c) => ({ name: c.name, assignedAmount: c.assignedAmount }))
                : [];

            if (Array.isArray(args.categories)) {
                for (const item of args.categories) {
                    const catName = String(item?.name || '').trim().slice(0, 50);
                    const amt = Math.max(0, Number(item?.assignedAmount) || 0);
                    if (!catName) continue;
                    const idx = mergedCategories.findIndex((c) => normalizeText(c.name) === normalizeText(catName));
                    if (idx >= 0) mergedCategories[idx].assignedAmount = amt;
                    else mergedCategories.push({ name: catName, assignedAmount: amt });
                }
            }

            const expectedIncome = args.expectedIncome !== undefined
                ? Math.max(0, Number(args.expectedIncome) || 0)
                : (existing?.expectedIncome || 0);

            if (existing) {
                existing.expectedIncome = expectedIncome;
                existing.categories = mergedCategories;
                await existing.save();
            } else {
                await Budget.create({ userId, month, expectedIncome, categories: mergedCategories });
            }

            const totalAssigned = Number(mergedCategories.reduce((a, c) => a + c.assignedAmount, 0).toFixed(2));
            collector.didMutateData = true;
            collector.executedActions.push({
                actionId: crypto.randomUUID(),
                toolName: 'upsert_budget_category',
                kind: 'budget',
                title: `Presupuesto ${month}`,
                subtitle: `${mergedCategories.length} categoría(s) configuradas`,
                amountLabel: formatUsd(totalAssigned),
                direction: 'neutral',
                status: 'executed',
                undoData: { month, previousSnapshot },
            });

            return { ok: true, month, expectedIncome, categories: mergedCategories, totalAssigned };
        }

        case 'create_recurring_item': {
            const name = String(args.name || '').trim().slice(0, 80);
            const amount = Math.abs(Number(args.amount) || 0);
            if (!name || !Number.isFinite(amount) || amount <= 0 || amount > DINO_MAX_AMOUNT) {
                return { ok: false, error: 'Necesito nombre y monto válido para el movimiento fijo.' };
            }
            const day = Math.min(31, Math.max(1, Math.round(Number(args.day) || 1)));
            const type = args.type === 'income' ? 'income' : 'expense';
            const category = String(args.category || (type === 'income' ? 'Ingreso Fijo' : 'Gasto Fijo')).trim().slice(0, 50);

            const rec = await RecurringTransaction.create({
                user: userId,
                name,
                amount: Number(amount.toFixed(2)),
                day,
                type,
                category,
                active: true,
            });

            collector.didMutateData = true;
            collector.executedActions.push({
                actionId: crypto.randomUUID(),
                toolName: 'create_recurring_item',
                kind: 'recurring',
                title: name,
                subtitle: `${type === 'income' ? 'Ingreso fijo' : 'Gasto fijo'} · Día ${day} de cada mes`,
                amountLabel: `${type === 'income' ? '+' : '-'}${formatUsd(amount)}`,
                direction: type,
                status: 'executed',
                undoData: { recurringId: String(rec._id) },
            });

            return { ok: true, recurringId: String(rec._id), name, amount, day, type, category };
        }

        case 'create_savings_goal': {
            const title = String(args.title || '').trim().slice(0, 80);
            const targetAmount = Math.abs(Number(args.targetAmount) || 0);
            if (!title || !Number.isFinite(targetAmount) || targetAmount <= 0) {
                return { ok: false, error: 'Necesito un nombre y un monto objetivo mayor a cero.' };
            }
            if (targetAmount > DINO_MAX_AMOUNT) {
                return { ok: false, error: 'El monto objetivo es demasiado grande.' };
            }
            if ((await Mission.countDocuments({ userId, isDeleted: false })) >= 50) {
                return { ok: false, error: 'Ya tienes el máximo de 50 metas de ahorro.' };
            }

            const mission = await Mission.create({
                userId,
                title,
                description: String(args.description || `Ahorra ${formatUsd(targetAmount)} para ${title}`).slice(0, 160),
                targetAmount: Number(targetAmount.toFixed(2)),
                currentAmount: 0,
                targetProgress: Number(targetAmount.toFixed(2)),
                currentProgress: 0,
                status: 'active',
                type: 'amount',
                icon: 'target',
                tip: String(args.tip || 'Aparta un porcentaje fijo apenas recibas tu ingreso.').slice(0, 160),
            });

            collector.didMutateData = true;
            collector.executedActions.push({
                actionId: crypto.randomUUID(),
                toolName: 'create_savings_goal',
                kind: 'goal',
                title,
                subtitle: 'Nueva meta de ahorro',
                amountLabel: formatUsd(targetAmount),
                direction: 'neutral',
                status: 'executed',
                undoData: { missionId: String(mission._id) },
            });

            return { ok: true, goalId: String(mission._id), title, targetAmount };
        }

        case 'propose_update_transaction': {
            let tx = null;
            if (args.transactionId && mongoose.Types.ObjectId.isValid(args.transactionId)) {
                tx = await Transaction.findOne({ _id: args.transactionId, userId, isDeleted: false }).lean();
            }
            if (!tx && args.searchQuery) {
                const q = normalizeText(args.searchQuery);
                const recent = await Transaction.find({ userId, isDeleted: false }).sort({ date: -1, createdAt: -1 }).limit(40).lean();
                tx = recent.find((item) => normalizeText(item.description).includes(q) || normalizeText(item.category).includes(q)) || null;
            }
            if (!tx) {
                return { ok: false, error: 'No encontré esa transacción para editarla.' };
            }

            const wallets = await Wallet.find({ userId, isDeleted: false }).lean();
            const updates = {};
            const details = [];

            if (args.newDescription && String(args.newDescription).trim()) {
                updates.description = String(args.newDescription).trim().slice(0, 100);
                details.push({ label: 'Concepto', value: `${tx.description} → ${updates.description}` });
            }
            if (args.newAmount && Number(args.newAmount) > 0 && Number(args.newAmount) <= DINO_MAX_AMOUNT) {
                const rates = await getRates();
                const cur = args.newCurrency === 'VES' ? 'VES' : (args.newCurrency === 'USD' ? 'USD' : (tx.originalCurrency || 'USD'));
                const norm = normalizeMoneyToUSD(args.newAmount, cur, cur === 'VES' ? 'bcv' : null, rates);
                updates.amount = norm.amountUsd;
                updates.originalAmount = norm.originalAmount;
                updates.originalCurrency = norm.originalCurrency;
                updates.rateType = norm.rateType;
                updates.rateValue = norm.rateValue;
                details.push({ label: 'Monto', value: `${formatUsd(tx.amount)} → ${formatUsd(norm.amountUsd)}` });
            }
            if (args.newCategory && String(args.newCategory).trim()) {
                updates.category = String(args.newCategory).trim().slice(0, 50);
                details.push({ label: 'Categoría', value: `${tx.category} → ${updates.category}` });
            }
            if (args.newDate && /^\d{4}-\d{2}-\d{2}$/.test(args.newDate)) {
                updates.date = new Date(`${args.newDate}T12:00:00.000Z`);
                details.push({ label: 'Fecha', value: `${toYMD(tx.date)} → ${args.newDate}` });
            }
            if (args.newType === 'income' || args.newType === 'expense') {
                updates.type = args.newType;
                details.push({ label: 'Tipo', value: args.newType === 'income' ? 'Ingreso' : 'Gasto' });
            }
            if (args.newWalletName) {
                const w = matchWalletFromList(wallets, args.newWalletName);
                if (w) {
                    updates.walletId = String(w._id);
                    details.push({ label: 'Cuenta', value: w.name });
                }
            }

            if (Object.keys(updates).length === 0) {
                return { ok: false, error: 'Indícame qué dato deseas cambiar de esa transacción.' };
            }

            const actionId = crypto.randomUUID();
            collector.pendingActions.push({
                actionId,
                toolName: 'update_transaction',
                title: `Editar "${tx.description}"`,
                description: `Movimiento del ${toYMD(tx.date)} (${formatUsd(tx.amount)})`,
                details,
                payload: { transactionId: String(tx._id), updates },
                status: 'pending',
            });

            return {
                ok: true,
                requiresConfirmation: true,
                actionId,
                targetDescription: tx.description,
                changes: details,
            };
        }

        case 'propose_delete_transaction': {
            let tx = null;
            if (args.transactionId && mongoose.Types.ObjectId.isValid(args.transactionId)) {
                tx = await Transaction.findOne({ _id: args.transactionId, userId, isDeleted: false }).lean();
            }
            if (!tx && args.searchQuery) {
                const q = normalizeText(args.searchQuery);
                const recent = await Transaction.find({ userId, isDeleted: false }).sort({ date: -1, createdAt: -1 }).limit(40).lean();
                tx = recent.find((item) => normalizeText(item.description).includes(q) || normalizeText(item.category).includes(q)) || null;
            }
            if (!tx) {
                return { ok: false, error: 'No encontré esa transacción para eliminarla.' };
            }

            const actionId = crypto.randomUUID();
            collector.pendingActions.push({
                actionId,
                toolName: 'delete_transaction',
                title: `Eliminar "${tx.description}"`,
                description: 'Esta acción quitará el movimiento de tu balance e historial.',
                details: [
                    { label: 'Monto', value: `${tx.type === 'income' ? '+' : '-'}${formatUsd(tx.amount)}` },
                    { label: 'Categoría', value: tx.category },
                    { label: 'Fecha', value: toYMD(tx.date) },
                ],
                payload: { transactionId: String(tx._id) },
                status: 'pending',
            });

            return {
                ok: true,
                requiresConfirmation: true,
                actionId,
                targetDescription: tx.description,
                amountUsd: tx.amount,
                date: toYMD(tx.date),
            };
        }

        case 'propose_delete_recurring': {
            let rec = null;
            if (args.recurringId && mongoose.Types.ObjectId.isValid(args.recurringId)) {
                rec = await RecurringTransaction.findOne({ _id: args.recurringId, user: userId }).lean();
            }
            if (!rec && args.name) {
                const q = normalizeText(args.name);
                const list = await RecurringTransaction.find({ user: userId }).lean();
                rec = list.find((r) => normalizeText(r.name).includes(q)) || null;
            }
            if (!rec) {
                return { ok: false, error: 'No encontré ese pago o ingreso fijo.' };
            }

            const actionId = crypto.randomUUID();
            collector.pendingActions.push({
                actionId,
                toolName: 'delete_recurring',
                title: `Eliminar fijo "${rec.name}"`,
                description: `${rec.type === 'income' ? 'Ingreso fijo' : 'Gasto fijo'} del día ${rec.day} de cada mes.`,
                details: [
                    { label: 'Monto', value: formatUsd(rec.amount) },
                    { label: 'Día', value: `Día ${rec.day}` },
                ],
                payload: { recurringId: String(rec._id) },
                status: 'pending',
            });

            return { ok: true, requiresConfirmation: true, actionId, name: rec.name };
        }

        case 'save_user_preference': {
            const note = String(args.note || '').trim().slice(0, 140);
            if (!note) return { ok: false, error: 'Nota vacía.' };
            if (conversation) {
                const exists = conversation.memoryNotes.some((n) => normalizeText(n) === normalizeText(note));
                if (!exists) {
                    conversation.memoryNotes = [...conversation.memoryNotes.slice(-9), note];
                }
            }
            return { ok: true, savedNote: note };
        }

        default:
            return { ok: false, error: `Herramienta desconocida: ${toolName}` };
    }
}

// ─── Confirm / Cancel Pending Destructive Actions ────────────────────────────

export async function executePendingAction(userId, pendingAction) {
    const { toolName, payload } = pendingAction;

    if (toolName === 'delete_transaction') {
        if (!mongoose.Types.ObjectId.isValid(payload?.transactionId)) {
            throw new Error('ID de transacción inválido.');
        }
        const tx = await Transaction.findOne({ _id: payload.transactionId, userId, isDeleted: false });
        if (!tx) throw new Error('La transacción ya no existe.');
        tx.isDeleted = true;
        tx.updatedAt = new Date();
        await tx.save();
        return { message: `Eliminé "${tx.description}" (${formatUsd(tx.amount)}).`, didMutateData: true };
    }

    if (toolName === 'update_transaction') {
        if (!mongoose.Types.ObjectId.isValid(payload?.transactionId)) {
            throw new Error('ID de transacción inválido.');
        }
        const tx = await Transaction.findOne({ _id: payload.transactionId, userId, isDeleted: false });
        if (!tx) throw new Error('La transacción ya no existe.');

        const allowed = ['description', 'amount', 'category', 'date', 'type', 'originalAmount', 'originalCurrency', 'rateType', 'rateValue', 'walletId'];
        for (const key of allowed) {
            if (payload.updates && payload.updates[key] !== undefined) {
                tx[key] = payload.updates[key];
            }
        }
        tx.updatedAt = new Date();
        await tx.save();
        return { message: `Actualicé "${tx.description}" correctamente.`, didMutateData: true };
    }

    if (toolName === 'delete_recurring') {
        if (!mongoose.Types.ObjectId.isValid(payload?.recurringId)) {
            throw new Error('ID de movimiento fijo inválido.');
        }
        const deleted = await RecurringTransaction.findOneAndDelete({ _id: payload.recurringId, user: userId });
        if (!deleted) throw new Error('El movimiento fijo ya no existe.');
        return { message: `Eliminé el movimiento fijo "${deleted.name}".`, didMutateData: true };
    }

    throw new Error(`Acción pendiente no soportada: ${toolName}`);
}

// ─── Undo Executed Creation Actions ──────────────────────────────────────────

export async function undoExecutedAction(userId, action) {
    const { toolName, undoData } = action;
    if (!undoData) throw new Error('Esta acción no se puede deshacer.');

    if (toolName === 'create_transaction' && mongoose.Types.ObjectId.isValid(undoData.transactionId)) {
        const tx = await Transaction.findOne({ _id: undoData.transactionId, userId, isDeleted: false });
        if (tx) {
            tx.isDeleted = true;
            tx.updatedAt = new Date();
            await tx.save();
        }
        return { message: 'Movimiento deshecho.', didMutateData: true };
    }

    if (toolName === 'transfer_between_wallets' && Array.isArray(undoData.transactionIds)) {
        const validIds = undoData.transactionIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
        if (validIds.length > 0) {
            await Transaction.updateMany(
                { _id: { $in: validIds }, userId },
                { $set: { isDeleted: true, updatedAt: new Date() } }
            );
        }
        return { message: 'Transferencia deshecha.', didMutateData: true };
    }

    if (toolName === 'create_wallet' && mongoose.Types.ObjectId.isValid(undoData.walletId)) {
        await Wallet.findOneAndUpdate(
            { _id: undoData.walletId, userId },
            { $set: { isDeleted: true, updatedAt: new Date() } }
        );
        return { message: 'Cuenta eliminada.', didMutateData: true };
    }

    if (toolName === 'upsert_budget_category' && undoData.month) {
        if (undoData.previousSnapshot?.existed) {
            await Budget.findOneAndUpdate(
                { userId, month: undoData.month },
                {
                    $set: {
                        expectedIncome: undoData.previousSnapshot.expectedIncome,
                        categories: undoData.previousSnapshot.categories,
                    },
                }
            );
        } else {
            await Budget.deleteOne({ userId, month: undoData.month });
        }
        return { message: 'Presupuesto restaurado.', didMutateData: true };
    }

    if (toolName === 'create_recurring_item' && mongoose.Types.ObjectId.isValid(undoData.recurringId)) {
        await RecurringTransaction.findOneAndDelete({ _id: undoData.recurringId, user: userId });
        return { message: 'Movimiento fijo deshecho.', didMutateData: true };
    }

    if (toolName === 'create_savings_goal' && mongoose.Types.ObjectId.isValid(undoData.missionId)) {
        await Mission.findOneAndUpdate(
            { _id: undoData.missionId, userId },
            { $set: { isDeleted: true, updatedAt: new Date() } }
        );
        return { message: 'Meta eliminada.', didMutateData: true };
    }

    throw new Error('No se pudo deshacer esta acción.');
}
