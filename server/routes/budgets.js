import express from 'express';
import { Budget } from '../models/Budget.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { budgetSchema } from '../schemas/budget.schema.js';

const router = express.Router();

// GET Budget por mes
router.get('/:month', protect, async (req, res) => {
    try {
        let budget = await Budget.findOne({ userId: req.user._id, month: req.params.month });
        if (!budget) {
            // Return an empty template instead of 404
            budget = {
                month: req.params.month,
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

// PUT (Crear o Actualizar) Budget por mes
router.put('/:month', [protect, validate(budgetSchema)], async (req, res) => {
    try {
        const { expectedIncome, categories } = req.body;
        
        let budget = await Budget.findOne({ userId: req.user._id, month: req.params.month });
        
        if (budget) {
            if (expectedIncome !== undefined) budget.expectedIncome = expectedIncome;
            if (categories !== undefined) budget.categories = categories;
            await budget.save();
        } else {
            budget = new Budget({
                userId: req.user._id,
                month: req.params.month,
                expectedIncome: expectedIncome || 0,
                categories: categories || []
            });
            await budget.save();
        }
        
        res.json(budget);
    } catch (error) {
        console.error('Error saving budget:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

export default router;
