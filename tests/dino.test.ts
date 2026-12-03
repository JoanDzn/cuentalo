import { describe, it, expect } from 'vitest';
import {
    normalizeMoneyToUSD,
    matchWalletFromList,
    computeWalletsWithBalances,
    getPreviousMonthYM,
} from '../server/services/dinoTools.js';
import {
    dinoChatSchema,
    dinoConfirmSchema,
    dinoUndoSchema,
} from '../server/schemas/dino.schema.js';
import {
    VENEZUELA_BANKS,
    CRYPTO_PLATFORMS,
    searchInstitutions,
    findInstitution,
    formatWalletBalance,
} from '../utils/institutions';
import {
    withModelOptimizedConfig,
    buildAdvisorCacheKey,
} from '../server/controllers/aiController.js';
import { isEligibleForFastLocalDino } from '../server/services/dinoAgentService.js';
import { isSameTransactionSignature } from '../server/services/transactionService.js';
import { validate } from '../server/middleware/validate.js';
import { transactionSchema } from '../server/schemas/transaction.schema.js';
import { walletUpdateSchema } from '../server/schemas/wallet.schema.js';
import { matchWalletByHint } from '../components/VoiceInput';

const rates = { bcv: 400, euro: 440, usdt: 500 };

describe('Dino Tools - financial helpers', () => {
    it('normalizes VES to USD using BCV by default and keeps USDT 1:1', () => {
        const ves = normalizeMoneyToUSD(2000, 'VES', null, rates);
        expect(ves.amountUsd).toBe(5);
        expect(ves.originalCurrency).toBe('VES');
        expect(ves.rateType).toBe('bcv');

        const usdt = normalizeMoneyToUSD(120, 'USD', 'usdt', rates);
        expect(usdt.amountUsd).toBe(120);
        expect(usdt.rateValue).toBe(500);
    });

    it('matches Venezuelan wallet aliases accurately', () => {
        const wallets = [
            { _id: 'w1', name: 'Banco de Venezuela', institutionCode: 'bdv', currency: 'VES', type: 'bank' },
            { _id: 'w2', name: 'Binance', institutionCode: 'binance', currency: 'USD', type: 'crypto' },
            { _id: 'w3', name: 'Efectivo Bs', institutionCode: 'cash_ves', currency: 'VES', type: 'cash' },
        ];
        expect(matchWalletFromList(wallets, 'BDV')?._id).toBe('w1');
        expect(matchWalletFromList(wallets, 'usdt')?._id).toBe('w2');
        expect(matchWalletFromList(wallets, 'efectivo bs')?._id).toBe('w3');
        expect(matchWalletFromList(wallets, 'inexistente')).toBeNull();
    });

    it('computes live native and USD wallet balances correctly', () => {
        const wallets = [
            { _id: 'w1', name: 'Binance', currency: 'USD', type: 'crypto', initialBalance: 100 },
            { _id: 'w2', name: 'Efectivo Bs', currency: 'VES', type: 'cash', initialBalance: 4000 },
        ];
        const txs = [
            { walletId: 'w1', type: 'expense', amount: 25, originalCurrency: 'USD' },
            { walletId: 'w2', type: 'income', amount: 5, originalCurrency: 'VES', originalAmount: 2000, rateValue: 400 },
        ];
        const result = computeWalletsWithBalances(wallets, txs, rates);
        expect(result[0].currentBalance).toBe(75);
        expect(result[1].currentBalance).toBe(6000);
        expect(result[1].balanceUsd).toBe(15);
    });

    it('computes previous month across year boundaries', () => {
        expect(getPreviousMonthYM('2026-01')).toBe('2025-12');
        expect(getPreviousMonthYM('2026-11')).toBe('2026-10');
    });
});

describe('Dino Zod Schemas - boundary validation', () => {
    it('rejects empty or oversized chat messages', () => {
        expect(() => dinoChatSchema.parse({ message: '   ' })).toThrow();
        expect(() => dinoChatSchema.parse({ message: 'a'.repeat(2001) })).toThrow();
        expect(dinoChatSchema.parse({ message: '¿Cómo voy este mes?' }).message).toBe('¿Cómo voy este mes?');
    });

    it('validates confirm and undo payloads strictly', () => {
        expect(dinoConfirmSchema.parse({ actionId: 'abc-123', decision: 'confirm' }).decision).toBe('confirm');
        expect(() => dinoConfirmSchema.parse({ actionId: 'abc-123', decision: 'delete_all' })).toThrow();
        expect(() => dinoUndoSchema.parse({ actionId: '' })).toThrow();
    });
});

describe('Institutions catalog & USDT formatting', () => {
    it('finds Venezuelan banks by name or SUDEBAN code and crypto platforms', () => {
        expect(searchInstitutions('bank', '0102')[0]?.code).toBe('bdv');
        expect(searchInstitutions('bank', 'banesco').some((b) => b.code === 'banesco')).toBe(true);
        expect(searchInstitutions('crypto', 'binance')[0]?.code).toBe('binance');
        expect(findInstitution(null, 'El Dorado')?.code).toBe('eldorado');
    });

    it('finds banks by full official name, abbreviation, alias, punctuation or word order', () => {
        // Caso reportado: BNC por nombre completo, sin tildes, con puntos o abreviación
        expect(searchInstitutions('bank', 'Banco nacional de Credito')[0]?.code).toBe('bnc');
        expect(searchInstitutions('bank', 'Banco Nacional de Crédito')[0]?.code).toBe('bnc');
        expect(searchInstitutions('bank', 'B.N.C.')[0]?.code).toBe('bnc');
        expect(searchInstitutions('bank', 'credito nacional')[0]?.code).toBe('bnc');
        expect(searchInstitutions('bank', 'bco nacional de credito')[0]?.code).toBe('bnc');

        // Otros bancos venezolanos buscados por nombre completo, apodo o prefijo "banco"
        expect(searchInstitutions('bank', 'Banco del Caribe')[0]?.code).toBe('bancaribe');
        expect(searchInstitutions('bank', 'Banco de la Fuerza Armada')[0]?.code).toBe('banfanb');
        expect(searchInstitutions('bank', 'Banco Bicentenario')[0]?.code).toBe('bdt');
        expect(searchInstitutions('bank', 'Banco Venezolano de Credito')[0]?.code).toBe('venezolano');
        expect(searchInstitutions('bank', 'Banco del Sur')[0]?.code).toBe('delsur');
        expect(searchInstitutions('bank', 'Banco Banesco')[0]?.code).toBe('banesco');
        expect(searchInstitutions('bank', 'Banco Mercantil')[0]?.code).toBe('mercantil');
        expect(searchInstitutions('bank', 'Banco Provincial')[0]?.code).toBe('provincial');
        expect(searchInstitutions('bank', 'Banco Mi Banco')[0]?.code).toBe('r4');
        expect(searchInstitutions('bank', 'Banco 100%')[0]?.code).toBe('cienporciento');
        expect(searchInstitutions('bank', 'cien por ciento banco')[0]?.code).toBe('cienporciento');
        expect(searchInstitutions('bank', 'Banco Agricola de Venezuela')[0]?.code).toBe('agricola');
        expect(searchInstitutions('bank', 'Banco N58')[0]?.code).toBe('n58');
        expect(searchInstitutions('bank', 'Fondo Comun BFC')[0]?.code).toBe('bfc');
        expect(searchInstitutions('bank', 'bco venezuela')[0]?.code).toBe('bdv');

        // Cuentas internacionales USD y crypto con espacios/sin espacios/alias
        expect(searchInstitutions('bank', 'Banco de America')[0]?.code).toBe('bofa');
        expect(searchInstitutions('bank', 'JP Morgan')[0]?.code).toBe('chase');
        expect(searchInstitutions('bank', 'Pay Pal')[0]?.code).toBe('paypal');
        expect(searchInstitutions('bank', 'WallyTech')[0]?.code).toBe('wally');
        expect(searchInstitutions('bank', 'Banesco PA')[0]?.code).toBe('banesco_pa');
        expect(searchInstitutions('crypto', 'TrustWallet')[0]?.code).toBe('trustwallet');
        expect(searchInstitutions('crypto', 'ElDorado USDT')[0]?.code).toBe('eldorado');
        expect(searchInstitutions('crypto', 'Tether USDT')[0]?.code).toBe('tether');
        expect(searchInstitutions('crypto', 'OKEx')[0]?.code).toBe('okx');
    });

    it('resolves logos via findInstitution from full names without false positives on generic names', () => {
        expect(findInstitution(null, 'Banco Nacional de Crédito')?.code).toBe('bnc');
        expect(findInstitution(null, 'Banco del Caribe')?.code).toBe('bancaribe');
        expect(findInstitution(null, 'Banco de la Fuerza Armada')?.code).toBe('banfanb');
        expect(findInstitution(null, 'Banco Bicentenario')?.code).toBe('bdt');
        expect(findInstitution(null, 'TrustWallet')?.code).toBe('trustwallet');
        expect(findInstitution(null, 'Mi cuenta en dólares')).toBeNull();
        expect(findInstitution(null, 'Mi wallet principal')).toBeNull();
    });

    it('finds every single bank and crypto platform by name, shortName, bankCode or "Banco <name>"', () => {
        for (const bank of VENEZUELA_BANKS) {
            expect(searchInstitutions('bank', bank.name).some((i) => i.code === bank.code)).toBe(true);
            expect(searchInstitutions('bank', `Banco ${bank.name}`).some((i) => i.code === bank.code)).toBe(true);
            if (bank.shortName) {
                expect(searchInstitutions('bank', bank.shortName).some((i) => i.code === bank.code)).toBe(true);
            }
            if (bank.bankCode) {
                expect(searchInstitutions('bank', bank.bankCode)[0]?.code).toBe(bank.code);
            }
        }
        for (const crypto of CRYPTO_PLATFORMS) {
            expect(searchInstitutions('crypto', crypto.name).some((i) => i.code === crypto.code)).toBe(true);
            expect(searchInstitutions('crypto', `Crypto ${crypto.name}`).some((i) => i.code === crypto.code)).toBe(true);
            if (crypto.shortName) {
                expect(searchInstitutions('crypto', crypto.shortName).some((i) => i.code === crypto.code)).toBe(true);
            }
        }
    });

    it('formats crypto accounts in USDT, VES in Bs and USD with $', () => {
        expect(formatWalletBalance(150.5, 'USD', 'crypto')).toBe('150.50 USDT');
        expect(formatWalletBalance(2000, 'VES', 'bank')).toContain('Bs');
        expect(formatWalletBalance(85, 'USD', 'bank')).toBe('$85.00');
    });
});

describe('AI token optimization & fast-path routing', () => {
    it('disables thinking tokens only on gemini-2.5 models', () => {
        const base = { contents: [], generationConfig: { responseMimeType: 'application/json' } };
        const v25 = withModelOptimizedConfig({ name: 'gemini-2.5-flash-lite' }, base);
        const v20 = withModelOptimizedConfig({ name: 'gemini-2.0-flash' }, base);

        expect(v25.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
        expect(v25.generationConfig.responseMimeType).toBe('application/json');
        expect((v20.generationConfig as any).thinkingConfig).toBeUndefined();
    });

    it('builds isolated advisor cache keys per user, month and totals', () => {
        const k1 = buildAdvisorCacheKey({ userId: 'u1', targetMonth: '2026-11', txCount: 5, totalIncomeUsd: 500, totalExpenseUsd: 200, vesExpenseTotalBs: 10000, gapPct: 12.5 });
        const k2 = buildAdvisorCacheKey({ userId: 'u1', targetMonth: '2026-11', txCount: 6, totalIncomeUsd: 500, totalExpenseUsd: 215, vesExpenseTotalBs: 10000, gapPct: 12.5 });
        const k3 = buildAdvisorCacheKey({ userId: 'u2', targetMonth: '2026-11', txCount: 5, totalIncomeUsd: 500, totalExpenseUsd: 200, vesExpenseTotalBs: 10000, gapPct: 12.5 });

        expect(k1).not.toBe(k2);
        expect(k1).not.toBe(k3);
    });

    it('routes deterministic Dino commands to 0-token fast path and keeps open/complex queries on AI', () => {
        expect(isEligibleForFastLocalDino('¿Cómo voy este mes?')).toBe('overview');
        expect(isEligibleForFastLocalDino('¿En qué he gastado más?')).toBe('overview');
        expect(isEligibleForFastLocalDino('¿Cuánto tengo en cada cuenta?')).toBe('wallets');
        expect(isEligibleForFastLocalDino('¿Cuáles fueron mis últimos movimientos?')).toBe('recent');
        expect(isEligibleForFastLocalDino('¿Cómo va mi presupuesto?')).toBe('budget');
        expect(isEligibleForFastLocalDino('¿Me alcanza para gastar $50 hoy?')).toBe('affordability');
        expect(isEligibleForFastLocalDino('¿Cuánto son 5000 Bs en dólares?')).toBe('exchange');
        expect(isEligibleForFastLocalDino('Anota un gasto de $12 en comida')).toBe('create_transaction');
        expect(isEligibleForFastLocalDino('Crea mi cuenta de Binance')).toBe('create_wallet');

        // Must stay on Gemini AI (never intercepted)
        expect(isEligibleForFastLocalDino('¿Cómo puedo reducir mis gastos este mes?')).toBeNull();
        expect(isEligibleForFastLocalDino('¿Cómo me fue en enero?')).toBeNull();
        expect(isEligibleForFastLocalDino('Borra mi último gasto de café')).toBeNull();
        expect(isEligibleForFastLocalDino('Transfiere $20 de Binance a Banesco')).toBeNull();
        expect(isEligibleForFastLocalDino('Ayer gasté $15 en pizza')).toBeNull();
    });
});

describe('Security middleware - Zod v4 validation & mass-assignment stripping', () => {
    it('returns HTTP 400 with field issues on invalid payload instead of crashing', () => {
        const mw = validate(transactionSchema);
        const req: any = { body: { amount: -5, type: 'invalid', description: '' } };
        let statusCode = 0;
        let payload: any = null;
        const res: any = {
            status(code: number) { statusCode = code; return this; },
            json(body: any) { payload = body; return this; },
        };
        let nextCalled = false;

        mw(req, res, () => { nextCalled = true; });
        expect(nextCalled).toBe(false);
        expect(statusCode).toBe(400);
        expect(Array.isArray(payload?.errors)).toBe(true);
        expect(payload.errors.length).toBeGreaterThan(0);
    });

    it('strips unknown/privileged properties from req.body and keeps partial wallet updates intact', () => {
        const mw = validate(transactionSchema);
        const req: any = {
            body: {
                amount: 25,
                description: 'Almuerzo',
                category: 'Comida',
                type: 'expense',
                userId: 'attacker_id',
                isDeleted: true,
            },
        };
        const res: any = { status: () => res, json: () => res };
        let nextCalled = false;

        mw(req, res, () => { nextCalled = true; });
        expect(nextCalled).toBe(true);
        expect(req.body.userId).toBeUndefined();
        expect(req.body.isDeleted).toBeUndefined();

        // Partial wallet update must NOT overwrite omitted fields with defaults
        const parsedPartial = walletUpdateSchema.parse({ name: 'BNC Principal' });
        expect(parsedPartial).toEqual({ name: 'BNC Principal' });
        expect(parsedPartial.initialBalance).toBeUndefined();
        expect(parsedPartial.currency).toBeUndefined();
    });
});

describe('Duplicate prevention & automatic wallet matching', () => {
    it('detects accidental duplicate transactions within dedup window and allows distinct ones', () => {
        const base = {
            type: 'income',
            amount: 16.19,
            description: 'Pago recibido',
            date: new Date('2026-11-29T00:00:00.000Z'),
            walletId: 'w-bnc',
        };
        expect(
            isSameTransactionSignature(base, {
                type: 'income',
                amount: 16.19,
                description: '  pago   recibido ',
                date: '2026-11-29',
                walletId: 'w-bnc',
            })
        ).toBe(true);

        // Different wallet or amount is NOT treated as duplicate
        expect(isSameTransactionSignature(base, { ...base, walletId: 'w-binance' })).toBe(false);
        expect(isSameTransactionSignature(base, { ...base, amount: 20 })).toBe(false);
        expect(isSameTransactionSignature(base, { ...base, date: '2026-11-30' })).toBe(false);
    });

    it('auto-assigns the sole matching currency wallet instead of leaving walletId null', () => {
        const wallets: any[] = [
            { id: 'w-bnc', name: 'BNC', type: 'bank', currency: 'VES', institutionCode: 'bnc', initialBalance: 0, color: '#000', icon: 'landmark' },
            { id: 'w-bin', name: 'Binance', type: 'crypto', currency: 'USD', institutionCode: 'binance', initialBalance: 0, color: '#000', icon: 'bitcoin' },
        ];

        // 15.000 Bs without naming bank -> auto-matches the sole VES wallet (BNC)
        expect(
            matchWalletByHint(wallets, { amount: 15000, currency: 'VES', description: 'Pago recibido', type: 'income' })
        ).toBe('w-bnc');

        // Full official bank name -> matches BNC
        expect(
            matchWalletByHint(wallets, { amount: 15000, currency: 'VES', wallet_hint: 'Banco Nacional de Crédito' })
        ).toBe('w-bnc');

        // USDT without naming Binance -> auto-matches the sole crypto wallet
        expect(
            matchWalletByHint(wallets, { amount: 50, currency: 'USD', rate_type: 'usdt', description: 'Cobro' })
        ).toBe('w-bin');
    });
});
