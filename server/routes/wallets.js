import express from 'express';
import mongoose from 'mongoose';
import { Wallet } from '../models/Wallet.js';
import { Transaction } from '../models/Transaction.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { walletSchema, walletUpdateSchema } from '../schemas/wallet.schema.js';
import { rateService } from '../services/rateService.js';

const router = express.Router();

const ALLOWED_WALLET_FIELDS = [
    'name',
    'type',
    'currency',
    'initialBalance',
    'color',
    'icon',
    'institutionCode',
    'isDefault',
];

function pickWalletFields(source) {
    const out = {};
    if (!source || typeof source !== 'object') return out;
    for (const key of ALLOWED_WALLET_FIELDS) {
        if (source[key] !== undefined) {
            out[key] = source[key];
        }
    }
    return out;
}

// Compute current native balance per wallet inside MongoDB (avoids loading all transactions into Node)
async function attachBalances(userId, wallets) {
    if (!wallets.length) return [];

    const walletIds = wallets
        .map((w) => (w._id instanceof mongoose.Types.ObjectId ? w._id : new mongoose.Types.ObjectId(String(w._id))));

    const hasVesWallet = wallets.some((w) => w.currency === 'VES');
    let fallbackBcvRate = 0;
    if (hasVesWallet) {
        try {
            const rates = await rateService.getRates();
            if (rates?.bcv > 0) fallbackBcvRate = Number(rates.bcv);
        } catch {
            fallbackBcvRate = 0;
        }
    }

    const userObjectId = userId instanceof mongoose.Types.ObjectId ? userId : new mongoose.Types.ObjectId(String(userId));

    const stats = await Transaction.aggregate([
        {
            $match: {
                userId: userObjectId,
                isDeleted: false,
                walletId: { $in: walletIds }
            }
        },
        {
            $group: {
                _id: '$walletId',
                transactionCount: { $sum: 1 },
                deltaUsd: {
                    $sum: {
                        $multiply: [
                            { $cond: [{ $eq: ['$type', 'income'] }, 1, -1] },
                            { $ifNull: ['$amount', 0] }
                        ]
                    }
                },
                deltaVes: {
                    $sum: {
                        $multiply: [
                            { $cond: [{ $eq: ['$type', 'income'] }, 1, -1] },
                            {
                                $cond: [
                                    {
                                        $and: [
                                            { $eq: ['$originalCurrency', 'VES'] },
                                            { $gt: [{ $ifNull: ['$originalAmount', 0] }, 0] }
                                        ]
                                    },
                                    { $ifNull: ['$originalAmount', 0] },
                                    {
                                        $cond: [
                                            { $gt: [{ $ifNull: ['$rateValue', 0] }, 0] },
                                            { $multiply: [{ $ifNull: ['$amount', 0] }, { $ifNull: ['$rateValue', 0] }] },
                                            fallbackBcvRate > 0
                                                ? { $multiply: [{ $ifNull: ['$amount', 0] }, fallbackBcvRate] }
                                                : { $ifNull: ['$amount', 0] }
                                        ]
                                    }
                                ]
                            }
                        ]
                    }
                }
            }
        }
    ]);

    const statsByWalletId = new Map(stats.map((row) => [String(row._id), row]));

    return wallets.map((w) => {
        const row = statsByWalletId.get(String(w._id));
        const deltaNative = row ? (w.currency === 'VES' ? row.deltaVes : row.deltaUsd) : 0;
        const currentBalance = Number(((w.initialBalance || 0) + deltaNative).toFixed(2));
        return {
            ...w,
            currentBalance,
            transactionCount: row ? row.transactionCount : 0
        };
    });
}

// GET /api/wallets
router.get('/', protect, async (req, res) => {
    try {
        const wallets = await Wallet.find({ userId: req.user._id, isDeleted: false })
            .sort({ isDefault: -1, createdAt: 1 })
            .select('-__v')
            .lean();

        const enriched = await attachBalances(req.user._id, wallets);
        res.json(enriched);
    } catch (error) {
        console.error('Error fetching wallets:', error);
        res.status(500).json({ message: 'Error al obtener las billeteras' });
    }
});

// POST /api/wallets
router.post('/', protect, validate(walletSchema), async (req, res) => {
    try {
        const safePayload = pickWalletFields(req.body);
        if (safePayload.isDefault) {
            await Wallet.updateMany({ userId: req.user._id, isDeleted: false }, { isDefault: false });
        }
        const wallet = await Wallet.create({
            ...safePayload,
            userId: req.user._id
        });
        const walletObj = wallet.toObject();
        delete walletObj.__v;
        res.status(201).json({
            ...walletObj,
            currentBalance: Number((walletObj.initialBalance || 0).toFixed(2)),
            transactionCount: 0
        });
    } catch (error) {
        console.error('Error creating wallet:', error);
        res.status(500).json({ message: 'Error al crear la billetera' });
    }
});

// PUT /api/wallets/:id
router.put('/:id', protect, validate(walletUpdateSchema), async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'ID de billetera inválido' });
        }

        const wallet = await Wallet.findOne({ _id: req.params.id, userId: req.user._id, isDeleted: false });
        if (!wallet) {
            return res.status(404).json({ message: 'Billetera no encontrada' });
        }

        const safePayload = pickWalletFields(req.body);
        if (safePayload.isDefault) {
            await Wallet.updateMany(
                { userId: req.user._id, isDeleted: false, _id: { $ne: wallet._id } },
                { isDefault: false }
            );
        }

        for (const [key, value] of Object.entries(safePayload)) {
            wallet[key] = value;
        }
        wallet.updatedAt = new Date();
        await wallet.save();

        const walletObj = wallet.toObject();
        delete walletObj.__v;
        const [enriched] = await attachBalances(req.user._id, [walletObj]);
        res.json(enriched);
    } catch (error) {
        console.error('Error updating wallet:', error);
        res.status(500).json({ message: 'Error al actualizar la billetera' });
    }
});

// DELETE /api/wallets/:id (Soft Delete)
router.delete('/:id', protect, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'ID de billetera inválido' });
        }

        const wallet = await Wallet.findOne({ _id: req.params.id, userId: req.user._id, isDeleted: false });
        if (!wallet) {
            return res.status(404).json({ message: 'Billetera no encontrada' });
        }

        wallet.isDeleted = true;
        wallet.updatedAt = new Date();
        await wallet.save();

        res.json({ message: 'Billetera eliminada' });
    } catch (error) {
        console.error('Error deleting wallet:', error);
        res.status(500).json({ message: 'Error al eliminar la billetera' });
    }
});

export default router;
