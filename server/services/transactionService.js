import mongoose from 'mongoose';
import { Transaction } from '../models/Transaction.js';
import { Wallet } from '../models/Wallet.js';

const DEDUP_WINDOW_MS = 10 * 1000;

const ALLOWED_TRANSACTION_FIELDS = [
    'amount',
    'description',
    'category',
    'date',
    'type',
    'originalAmount',
    'originalCurrency',
    'rateType',
    'rateValue',
    'tags',
    'paymentMethod',
    'walletId',
];

function pickAllowedTransactionFields(source) {
    const picked = {};
    if (!source || typeof source !== 'object') return picked;
    for (const key of ALLOWED_TRANSACTION_FIELDS) {
        if (source[key] !== undefined) {
            picked[key] = source[key];
        }
    }
    return picked;
}

async function assertValidWalletOwnership(userId, walletId) {
    if (walletId === undefined || walletId === null || walletId === '') {
        return null;
    }
    if (!mongoose.isValidObjectId(walletId)) {
        const err = new Error('ID de billetera inválido');
        err.statusCode = 400;
        throw err;
    }
    const owned = await Wallet.exists({ _id: walletId, userId, isDeleted: false });
    if (!owned) {
        const err = new Error('La billetera seleccionada no existe o no te pertenece');
        err.statusCode = 400;
        throw err;
    }
    return walletId;
}

export function isSameTransactionSignature(existing, incoming) {
    if (!existing || !incoming) return false;
    const normDesc = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const normDate = (v) => (v instanceof Date ? v.toISOString() : String(v || '')).slice(0, 10);
    const normWallet = (v) => (v ? String(v) : null);

    return (
        existing.type === incoming.type &&
        Number(existing.amount) === Number(incoming.amount) &&
        normDesc(existing.description) === normDesc(incoming.description) &&
        normDate(existing.date) === normDate(incoming.date) &&
        normWallet(existing.walletId) === normWallet(incoming.walletId)
    );
}

export const transactionService = {
    async getAll(userId, lastSync) {
        const query = { userId, isDeleted: false };
        if (lastSync) {
            const parsedSync = new Date(lastSync);
            if (!Number.isNaN(parsedSync.getTime())) {
                query.updatedAt = { $gt: parsedSync };
            }
        }
        return await Transaction.find(query)
            .sort({ createdAt: -1 })
            .select('-__v')
            .lean();
    },

    async create(userId, data) {
        const safeData = pickAllowedTransactionFields(data);
        if (safeData.walletId !== undefined) {
            safeData.walletId = await assertValidWalletOwnership(userId, safeData.walletId);
        }

        // Prevent accidental duplicate rows from double-clicks, Web Speech double-final events, or HTTP retries
        const since = new Date(Date.now() - DEDUP_WINDOW_MS);
        const recentCandidates = await Transaction.find({
            userId,
            isDeleted: false,
            type: safeData.type,
            amount: Number(safeData.amount),
            createdAt: { $gte: since },
        }).sort({ createdAt: -1 }).limit(5);

        const existingDupe = recentCandidates.find((c) => isSameTransactionSignature(c, safeData));
        if (existingDupe) {
            return existingDupe;
        }

        const transaction = await Transaction.create({ ...safeData, userId });
        return transaction;
    },

    async update(id, userId, updates) {
        if (!mongoose.isValidObjectId(id)) return null;
        const transaction = await Transaction.findOne({ _id: id, userId, isDeleted: false });
        if (!transaction) return null;

        const safeUpdates = pickAllowedTransactionFields(updates);
        if (safeUpdates.walletId !== undefined) {
            safeUpdates.walletId = await assertValidWalletOwnership(userId, safeUpdates.walletId);
        }

        for (const [key, value] of Object.entries(safeUpdates)) {
            transaction[key] = value;
        }
        transaction.updatedAt = new Date();
        return await transaction.save();
    },

    async delete(id, userId) {
        if (!mongoose.isValidObjectId(id)) return null;
        const transaction = await Transaction.findOne({ _id: id, userId, isDeleted: false });
        if (!transaction) return null;

        transaction.isDeleted = true;
        transaction.updatedAt = new Date();
        return await transaction.save();
    }
};
