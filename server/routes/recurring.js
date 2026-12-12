import express from 'express';
import { z } from 'zod';
import { RecurringTransaction } from '../models/RecurringTransaction.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

const recurringItemSchema = z.object({
    name: z.string().min(1).max(80).trim(),
    amount: z.number().finite().positive().max(1_000_000_000_000),
    day: z.number().int().min(1).max(31).default(1),
    type: z.enum(['expense', 'income']),
    category: z.string().max(50).trim().optional(),
    period: z.string().max(32).optional(),
    active: z.boolean().optional(),
});

const syncRecurringSchema = z.object({
    items: z.array(recurringItemSchema).max(100),
});

router.use(protect);

// GET all recurring transactions for user
router.get('/', async (req, res) => {
    try {
        const recurring = await RecurringTransaction.find({ user: req.user._id }).lean();
        res.json(recurring);
    } catch (error) {
        console.error('Error fetching recurring transactions:', error);
        res.status(500).json({ message: 'Error al obtener movimientos fijos' });
    }
});

// SYNC (Validated Bulk Replace with rollback safety)
router.post('/sync', async (req, res) => {
    try {
        const parsed = syncRecurringSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                message: 'Datos de movimientos fijos inválidos',
                errors: parsed.error.issues.map((i) => ({
                    field: i.path.join('.'),
                    message: i.message,
                })),
            });
        }

        const { items } = parsed.data;
        const previousDocs = await RecurringTransaction.find({ user: req.user._id }).lean();

        const toInsert = items.map((item) => ({
            user: req.user._id,
            name: item.name,
            amount: Number(item.amount.toFixed(2)),
            period: item.period,
            day: item.day,
            type: item.type,
            category: item.category || 'General',
            active: item.active !== false,
        }));

        await RecurringTransaction.deleteMany({ user: req.user._id });

        if (toInsert.length === 0) {
            return res.json([]);
        }

        try {
            const inserted = await RecurringTransaction.insertMany(toInsert);
            return res.json(inserted);
        } catch (insertErr) {
            // Restore previous snapshot if insert fails so user never loses all fixed items
            if (previousDocs.length > 0) {
                await RecurringTransaction.insertMany(previousDocs).catch((restoreErr) => {
                    console.error('Critical: failed to restore recurring backup:', restoreErr);
                });
            }
            throw insertErr;
        }
    } catch (error) {
        console.error('Error syncing recurring transactions:', error);
        res.status(500).json({ message: 'Error al sincronizar movimientos fijos' });
    }
});

export default router;
