import express from 'express';
import { Budget } from '../models/Budget.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { budgetSchema } from '../schemas/budget.schema.js';

const router = express.Router();
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

// GET Budget por mes
router.get('/:month', protect, async (req, res) => {
    try {
        const { month } = req.params;
        if (!MONTH_REGEX.test(month)) {
            return res.status(400).json({ error: 'Formato de mes inválido (usa YYYY-MM)' });
        }

        let budget = await Budget.findOne({ userId: req.user._id, month }).lean();
        if (!budget) {
            budget = {
                month,
                expectedIncome: 0,
                categories: []
            };
        }
        res.json(budget);
    } catch (error) {
        console.error('Error fetching budget:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// PUT (Crear o Actualizar) Budget por mes (upsert atómico)
router.put('/:month', [protect, validate(budgetSchema)], async (req, res) => {
    try {
        const { month } = req.params;
        if (!MONTH_REGEX.test(month)) {
            return res.status(400).json({ error: 'Formato de mes inválido (usa YYYY-MM)' });
        }

        const { expectedIncome, categories } = req.body;
        const setFields = {};
        const setOnInsertFields = { userId: req.user._id, month };

        if (expectedIncome !== undefined) setFields.expectedIncome = expectedIncome;
        else setOnInsertFields.expectedIncome = 0;

        if (categories !== undefined) setFields.categories = categories;
        else setOnInsertFields.categories = [];

        const updateDoc = Object.keys(setFields).length > 0
            ? { $set: setFields, $setOnInsert: setOnInsertFields }
            : { $setOnInsert: setOnInsertFields };

        const budget = await Budget.findOneAndUpdate(
            { userId: req.user._id, month },
            updateDoc,
            { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );

        res.json(budget);
    } catch (error) {
        console.error('Error saving budget:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

export default router;
