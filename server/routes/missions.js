import express from 'express';
import mongoose from 'mongoose';
import { Mission } from '../models/Mission.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

const ALLOWED_MISSION_STATUS = new Set(['locked', 'active', 'completed']);
const ALLOWED_MISSION_TYPES = new Set(['days', 'amount', 'habit']);
const MAX_MISSIONS_PER_USER = 50;
const MAX_MISSION_NUMBER = 1_000_000_000_000;

const isBoundedNumber = (v, { allowZero = true } = {}) =>
    typeof v === 'number' && Number.isFinite(v) && (allowZero ? v >= 0 : v > 0) && v <= MAX_MISSION_NUMBER;

function pickMissionUpdateFields(body) {
    const out = {};
    if (!body || typeof body !== 'object') return out;
    if (typeof body.title === 'string' && body.title.trim()) out.title = body.title.trim().slice(0, 120);
    if (typeof body.description === 'string') out.description = body.description.trim().slice(0, 300);
    if (typeof body.tip === 'string') out.tip = body.tip.trim().slice(0, 300);
    if (typeof body.icon === 'string') out.icon = body.icon.trim().slice(0, 40);
    if (isBoundedNumber(body.targetAmount)) {
        out.targetAmount = body.targetAmount;
    }
    if (isBoundedNumber(body.currentProgress)) {
        out.currentProgress = body.currentProgress;
    }
    if (isBoundedNumber(body.targetProgress, { allowZero: false })) {
        out.targetProgress = body.targetProgress;
    }
    if (typeof body.status === 'string' && ALLOWED_MISSION_STATUS.has(body.status)) {
        out.status = body.status;
    }
    if (typeof body.type === 'string' && ALLOWED_MISSION_TYPES.has(body.type)) {
        out.type = body.type;
    }
    if (body.deadline !== undefined) {
        if (body.deadline === null || body.deadline === '') {
            out.deadline = undefined;
        } else {
            const d = new Date(body.deadline);
            const year = d.getUTCFullYear();
            if (!Number.isNaN(d.getTime()) && year >= 2000 && year <= 2200) out.deadline = d;
        }
    }
    return out;
}

router.get('/', protect, async (req, res) => {
    try {
        let missions = await Mission.find({ userId: req.user._id, isDeleted: false });

        const isInvalid = missions.length > 0 && missions[0].targetProgress === undefined;

        if (missions.length === 0 || isInvalid) {
            if (isInvalid) {
                await Mission.deleteMany({ userId: req.user._id, code: { $in: ['emergency-fund', 'track-expenses', 'smart-shopper'] } });
            }

            const defaultMissions = [
                {
                    userId: req.user._id,
                    code: 'emergency-fund',
                    title: 'Fondo de Emergencia',
                    description: 'Ahorra $1,000 para imprevistos',
                    targetAmount: 1000,
                    currentProgress: 0,
                    targetProgress: 1000,
                    status: 'active',
                    type: 'amount',
                    icon: 'piggybank',
                    tip: 'Guarda al menos el 10% de tus ingresos mensuales.'
                },
                {
                    userId: req.user._id,
                    code: 'track-expenses',
                    title: 'Hábito de Registro',
                    description: 'Registra 10 transacciones nuevas',
                    targetAmount: 0,
                    currentProgress: 0,
                    targetProgress: 10,
                    status: 'active',
                    type: 'habit',
                    icon: 'calendar',
                    tip: 'Registrar gastos diariamente te ayuda a identificar fugas de dinero.'
                },
                {
                    userId: req.user._id,
                    code: 'smart-shopper',
                    title: 'Compra Inteligente',
                    description: 'Evita gastos hormiga por 7 días',
                    targetAmount: 0,
                    currentProgress: 0,
                    targetProgress: 7,
                    status: 'locked',
                    type: 'days',
                    icon: 'trending-up',
                    tip: 'Pregúntate "¿realmente lo necesito?" antes de cada compra pequeña.'
                }
            ];
            missions = await Mission.insertMany(defaultMissions);
        }

        res.json(missions);
    } catch (error) {
        console.error('Error fetching missions:', error);
        res.status(500).json({ message: 'Error al obtener misiones' });
    }
});

router.post('/', protect, async (req, res) => {
    try {
        const safeFields = pickMissionUpdateFields(req.body);
        if (!safeFields.title) {
            return res.status(400).json({ message: 'El título de la misión es requerido' });
        }
        const activeCount = await Mission.countDocuments({ userId: req.user._id, isDeleted: false });
        if (activeCount >= MAX_MISSIONS_PER_USER) {
            return res.status(400).json({ message: `Puedes tener como máximo ${MAX_MISSIONS_PER_USER} metas de ahorro.` });
        }
        const mission = new Mission({
            userId: req.user._id,
            title: safeFields.title,
            targetAmount: safeFields.targetAmount ?? 0,
            targetProgress: safeFields.targetProgress ?? (safeFields.targetAmount || 100),
            currentProgress: safeFields.currentProgress ?? 0,
            description: safeFields.description || '',
            deadline: safeFields.deadline,
            status: safeFields.status || 'active',
            type: safeFields.type || 'amount',
            icon: safeFields.icon || 'piggybank',
            tip: safeFields.tip || ''
        });
        const createdMission = await mission.save();
        res.status(201).json(createdMission);
    } catch (error) {
        console.error('Error creating mission:', error);
        res.status(500).json({ message: 'Error al crear misión' });
    }
});

router.put('/:id', protect, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: 'Misión no encontrada' });
        }
        const mission = await Mission.findOne({ _id: req.params.id, userId: req.user._id, isDeleted: false });
        if (!mission) {
            return res.status(404).json({ message: 'Misión no encontrada' });
        }

        const safeUpdates = pickMissionUpdateFields(req.body);
        for (const [key, value] of Object.entries(safeUpdates)) {
            mission[key] = value;
        }
        mission.updatedAt = new Date();
        const updated = await mission.save();
        res.json(updated);
    } catch (e) {
        console.error('Error updating mission:', e);
        res.status(500).json({ message: 'Error al actualizar misión' });
    }
});

export default router;
