import express from 'express';
import { rateService } from '../services/rateService.js';

const router = express.Router();

// GET /api/rates
router.get('/', async (req, res) => {
    try {
        const rates = await rateService.getRates();
        if (rates?.isFallback) {
            res.set('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
        } else {
            res.set('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
        }
        res.json(rates);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching rates' });
    }
});

// GET /api/rates/history?date=YYYY-MM-DD
router.get('/history', async (req, res) => {
    try {
        const rawDate = String(req.query.date || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
            return res.status(400).json({ message: 'Formato de fecha inválido. Usa YYYY-MM-DD.' });
        }
        const result = await rateService.getRatesByDate(rawDate);
        if (!result.isToday && !result.notFound) {
            res.set('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
        } else {
            res.set('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
        }
        res.json(result);
    } catch (error) {
        console.error('Error fetching historical rates:', error);
        res.status(500).json({ message: 'No se pudieron consultar las tasas históricas.' });
    }
});

export default router;
