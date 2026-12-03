import express from 'express';
import { aiController } from '../controllers/aiController.js';
import { dinoController } from '../controllers/dinoController.js';
import { protect } from '../middleware/auth.js';
import { protectAdmin } from '../middleware/adminAuth.js';
import { validate } from '../middleware/validate.js';
import { dinoChatSchema, dinoConfirmSchema, dinoUndoSchema } from '../schemas/dino.schema.js';
import {
    aiBurstLimiter,
    dinoChatLimiter,
    dinoDailyLimiter,
    parseExpenseLimiter,
    analyzeImageLimiter,
    advisorLimiter,
} from '../middleware/aiRateLimit.js';

const router = express.Router();

// ─── Dino Conversational Financial Assistant (Protected + Per-User Quota) ────
router.get('/dino/history', protect, dinoController.getHistory);
router.post('/dino/chat', protect, aiBurstLimiter, dinoChatLimiter, dinoDailyLimiter, validate(dinoChatSchema), dinoController.chat);
router.post('/dino/confirm', protect, validate(dinoConfirmSchema), dinoController.confirmAction);
router.post('/dino/undo', protect, validate(dinoUndoSchema), dinoController.undoAction);
router.delete('/dino/history', protect, dinoController.clearHistory);

// POST /api/ai/parse (Protected + Per-User Quota)
router.post('/parse', protect, aiBurstLimiter, parseExpenseLimiter, async (req, res) => {
    try {
        await aiController.parseExpense(req, res);
    } catch (error) {
        console.error("Route Error /api/ai/parse:", error);
        res.status(500).json({ message: "Internal server error" });
    }
});

// POST /api/ai/analyze-image (Protected + Per-User Quota)
router.post('/analyze-image', protect, aiBurstLimiter, analyzeImageLimiter, async (req, res) => {
    try {
        await aiController.analyzeImage(req, res);
    } catch (error) {
        console.error("Route Error /api/ai/analyze-image:", error);
        res.status(500).json({ message: "Internal server error" });
    }
});

// POST /api/ai/advisor (Protected + Per-User Quota)
router.post('/advisor', protect, aiBurstLimiter, advisorLimiter, async (req, res) => {
    try {
        await aiController.getAdvisorInsights(req, res);
    } catch (error) {
        console.error("Route Error /api/ai/advisor:", error);
        res.status(500).json({ message: "Internal server error" });
    }
});

// Admin-only diagnostic routes (never expose API key diagnostics publicly)
router.get('/models', protectAdmin, async (req, res) => {
    try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) return res.status(500).json({ error: "No API Key" });

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
        const data = await response.json();

        if (data.models) {
            res.json(data.models.map(m => m.name.replace('models/', '')));
        } else {
            res.status(500).json(data);
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/test', protectAdmin, (req, res) => {
    res.json({
        status: "ok",
        version: "2.2",
        time: new Date(),
        env: {
            hasKey1: !!process.env.GEMINI_API_KEY,
            hasKey2: !!process.env.GEMINI_API_KEY_2,
        }
    });
});

export default router;
