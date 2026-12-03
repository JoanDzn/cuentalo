import { describe, it, expect } from 'vitest';
import {
    normalizeToUSD,
    computeAccountBalances,
    computeWalletNativeBalance,
    getVenezuelaTodayYMD,
    parseYMDToLocalDate,
} from '../utils/financeUtils';
import { parseExpenseLocally, canUseLocalExpenseFastPath } from '../services/geminiService';
import { searchInstitutions, formatWalletBalance } from '../utils/institutions';
import { findClosestOnOrBefore } from '../server/services/rateService.js';
import { RateData, Transaction, Wallet } from '../types';

const mockRates: RateData = {
    bcv: 36.5,
    euro: 40.0,
    usdt: 38.0
};

describe('financeUtils - normalizeToUSD', () => {
    it('should normalize VES to USD correctly using BCV rate', () => {
        const amount = 365; // 365 Bs / 36.5 = 10 USD
        const result = normalizeToUSD(amount, 'VES', 'bcv', mockRates);
        expect(result.finalAmount).toBe(10);
        expect(result.rateValue).toBe(36.5);
    });

    it('should handle USD arbitrage correctly (USD at Euro rate)', () => {
        // 100 USD @ 40 (EuroRate) = 4000 Bs.
        // 4000 Bs / 36.5 (BCV) = 109.59 USD
        const amount = 100;
        const result = normalizeToUSD(amount, 'USD', 'euro', mockRates);
        expect(result.finalAmount).toBe(109.59);
        expect(result.rateValue).toBe(40.0);
    });

    it('should return original amount for plain USD transactions', () => {
        const amount = 50;
        const result = normalizeToUSD(amount, 'USD', null, mockRates);
        expect(result.finalAmount).toBe(50);
    });

    it('should keep 1:1 USD amount for USDT transactions without inflating by BCV gap', () => {
        const result = normalizeToUSD(350, 'USD', 'usdt', mockRates);
        expect(result.finalAmount).toBe(350);
        expect(result.rateValue).toBe(38.0);
    });

    it('guards against zero BCV rate without producing Infinity or NaN', () => {
        const result = normalizeToUSD(100, 'VES', 'bcv', { bcv: 0, euro: 0, usdt: 0 });
        expect(Number.isFinite(result.finalAmount)).toBe(true);
        expect(result.finalAmount).toBe(100);
    });
});

describe('financeUtils - Venezuela dates & VES wallet fallback rate', () => {
    it('formats dates in America/Caracas (YYYY-MM-DD) even late at night UTC', () => {
        // 2026-11-30T02:30:00Z is 2026-11-29 22:30 in Caracas (UTC-4)
        const lateNightCaracas = new Date('2026-11-30T02:30:00.000Z');
        expect(getVenezuelaTodayYMD(lateNightCaracas)).toBe('2026-11-29');

        const parsed = parseYMDToLocalDate('2026-11-01');
        expect(parsed?.getFullYear()).toBe(2026);
        expect(parsed?.getMonth()).toBe(10);
        expect(parsed?.getDate()).toBe(1);
    });

    it('converts USD transactions without rateValue using fallback BCV rate on VES wallets', () => {
        const vesWallet: Wallet = {
            id: 'w-ves',
            name: 'Banesco',
            type: 'bank',
            currency: 'VES',
            initialBalance: 10000,
            color: '#18181B',
            icon: 'landmark',
        };
        const txs: Transaction[] = [
            { id: 'tx1', description: 'Almuerzo', amount: 10, category: 'Comida', date: '2026-11-29', type: 'expense', walletId: 'w-ves' },
        ];
        expect(computeWalletNativeBalance(vesWallet, txs, 400)).toBe(6000);
    });
});

describe('geminiService - parseExpenseLocally & fast path', () => {
    it('parses simple USD expenses like "Pizza $15"', () => {
        const res = parseExpenseLocally('Pizza $15');
        expect(res).not.toBeNull();
        expect(res?.amount).toBe(15);
        expect(res?.currency).toBe('USD');
        expect(res?.type).toBe('expense');
        expect(res?.category).toBe('Comida');
    });

    it('categorizes water utility bills under Servicios instead of Comida', () => {
        const res = parseExpenseLocally('Pagué $15 del recibo de agua');
        expect(res?.category).toBe('Servicios');
        expect(res?.amount).toBe(15);
    });

    it('parses Venezuelan VES amounts with thousands/decimal format', () => {
        const res = parseExpenseLocally('Pagué 2.014,50 Bs en mercado con Banesco');
        expect(res?.amount).toBe(2014.5);
        expect(res?.currency).toBe('VES');
        expect(res?.rate_type).toBe('bcv');
        expect(res?.wallet_hint).toBe('banesco');
    });

    it('parses USDT income into Binance', () => {
        const res = parseExpenseLocally('Recibí 250 usdt en binance');
        expect(res?.amount).toBe(250);
        expect(res?.type).toBe('income');
        expect(res?.rate_type).toBe('usdt');
        expect(res?.wallet_hint).toBe('binance');
    });

    it('returns null when no valid amount is present', () => {
        expect(parseExpenseLocally('hola mundo')).toBeNull();
    });

    it('uses zero-token local fast path only for unambiguous single commands', () => {
        expect(canUseLocalExpenseFastPath('Gasté 15 dólares en pizza')).toBe(true);
        expect(canUseLocalExpenseFastPath('Pagué 2.014,50 Bs en mercado con Banesco')).toBe(true);
        expect(canUseLocalExpenseFastPath('Recibí 100 usdt en binance')).toBe(true);

        // Complex cases stay on Gemini AI
        expect(canUseLocalExpenseFastPath('Ayer gasté 15 dólares en pizza')).toBe(false);
        expect(canUseLocalExpenseFastPath('Gasté 10 en pizza y 5 en taxi')).toBe(false);
        expect(canUseLocalExpenseFastPath('Gasté cincuenta dólares en comida')).toBe(false);
        expect(canUseLocalExpenseFastPath('Pagué 10 mil bs en pan')).toBe(false);
    });
});

describe('rateService - findClosestOnOrBefore (historical rates)', () => {
    const series = [
        { fecha: '2025-05-02', promedio: 87.5 },
        { fecha: '2025-05-05', promedio: 88.2 },
        { fecha: '2025-05-06', promedio: 89.1 },
    ];

    it('returns exact date match when present', () => {
        expect(findClosestOnOrBefore(series, '2025-05-05')?.promedio).toBe(88.2);
    });

    it('falls back to latest prior rate on weekends/holidays', () => {
        const res = findClosestOnOrBefore(series, '2025-05-04');
        expect(res?.fecha).toBe('2025-05-02');
        expect(res?.promedio).toBe(87.5);
    });

    it('returns null before first available record', () => {
        expect(findClosestOnOrBefore(series, '2025-05-01')).toBeNull();
    });
});

describe('institutions - search and USDT formatting', () => {
    it('finds Venezuelan banks by SUDEBAN code and crypto platforms by name', () => {
        expect(searchInstitutions('bank', '0102')[0]?.code).toBe('bdv');
        expect(searchInstitutions('crypto', 'binance')[0]?.code).toBe('binance');
    });

    it('formats crypto wallet balances in USDT', () => {
        expect(formatWalletBalance(125.5, 'USD', 'crypto')).toContain('USDT');
    });
});

describe('financeUtils - computeAccountBalances', () => {
    it('matches exact sum of active wallets and ignores legacy savings orphans', () => {
        const wallets: Wallet[] = [
            { id: 'w-bnc', name: 'BNC', type: 'bank', currency: 'VES', initialBalance: 0, color: '#18181B', icon: 'landmark' },
            { id: 'w-bin', name: 'Binance', type: 'crypto', currency: 'USD', initialBalance: 0, color: '#18181B', icon: 'bitcoin' },
        ];
        const txs: Transaction[] = [
            { id: '1', description: 'Pago', amount: 16.19, originalCurrency: 'VES', originalAmount: 15000, rateValue: 926.5, category: 'Sueldo', date: '2026-11-29', type: 'income', walletId: 'w-bnc' },
            { id: '2', description: 'Pizza', amount: 15, originalCurrency: 'USD', rateValue: 926.3593, category: 'Alimentos', date: '2026-11-29', type: 'expense', walletId: 'w-bnc' },
            { id: '3', description: 'Me pagaron', amount: 100, category: 'Ingresos', date: '2026-11-29', type: 'income', walletId: 'w-bin' },
            { id: '4', description: 'Ahorro Mensual', amount: 165, category: 'Ahorro', date: '2026-11-01', type: 'expense' },
        ];
        const liveRates: RateData = { bcv: 926.5, euro: 1000, usdt: 980 };
        const res = computeAccountBalances(wallets, null, txs, liveRates);
        expect(res.balanceUSD).toBeCloseTo(101.19, 1);
        expect(res.balanceVES).toBeGreaterThan(99000);
    });
});
