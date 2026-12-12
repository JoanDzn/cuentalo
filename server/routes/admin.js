import express from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import connectDB from '../db.js';
import { User } from '../models/User.js';
import { AdminLog } from '../models/AdminLog.js';
import { SystemConfig } from '../models/SystemConfig.js';
import { Transaction } from '../models/Transaction.js';
import { Wallet } from '../models/Wallet.js';
import { Budget } from '../models/Budget.js';
import { Mission } from '../models/Mission.js';
import { RecurringTransaction } from '../models/RecurringTransaction.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { DinoConversation } from '../models/DinoConversation.js';
import { protectAdmin, getAdminEmail } from '../middleware/adminAuth.js';
import { getJwtSecret } from '../middleware/auth.js';
import { isWebCookieClient, setAdminCookie, clearAdminCookie } from '../utils/authCookies.js';
import {
    throttleKey,
    getLockRemainingSeconds,
    registerFailure,
    clearFailures,
    lockedMessage,
} from '../services/loginThrottleService.js';

const MIN_ADMIN_PASSWORD_LENGTH = 12;

const router = express.Router();

const adminLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Demasiados intentos de acceso. Intenta nuevamente en 15 minutos.' },
});

function timingSafeEqualString(a, b) {
    const hashA = crypto.createHash('sha256').update(String(a)).digest();
    const hashB = crypto.createHash('sha256').update(String(b)).digest();
    return crypto.timingSafeEqual(hashA, hashB);
}

// 1. ADMIN LOGIN (Special Route)
router.post('/login', adminLoginLimiter, async (req, res) => {
    try {
        await connectDB();
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const password = typeof req.body?.password === 'string' ? req.body.password : '';

        const expectedEmail = getAdminEmail();
        // Sin contraseña por defecto en ningún entorno: si ADMIN_PASSWORD falta o es débil, el panel queda cerrado
        const expectedPassword = (process.env.ADMIN_PASSWORD || '').trim();

        if (expectedPassword.length < MIN_ADMIN_PASSWORD_LENGTH) {
            console.error(`[Admin] ADMIN_PASSWORD no configurada o con menos de ${MIN_ADMIN_PASSWORD_LENGTH} caracteres; acceso admin deshabilitado.`);
            return res.status(503).json({ message: 'Acceso administrativo no configurado en el servidor.' });
        }

        // Bloqueo progresivo persistido en MongoDB (no depende de la IP ni de la instancia serverless)
        const lockKey = throttleKey('admin', 'panel');
        const lockedFor = await getLockRemainingSeconds(lockKey);
        if (lockedFor > 0) {
            res.set('Retry-After', String(lockedFor));
            return res.status(429).json({ message: lockedMessage(lockedFor) });
        }

        const emailOk = timingSafeEqualString(email, expectedEmail);
        const passOk = timingSafeEqualString(password, expectedPassword);

        if (!emailOk || !passOk) {
            await registerFailure(lockKey);
            await AdminLog.create({
                type: 'SYSTEM_ACTION',
                details: { action: 'ADMIN_LOGIN_FAILED' },
                ip: req.ip
            }).catch(() => {});
            return res.status(401).json({ message: 'Credenciales de Admin Invalidas' });
        }

        await clearFailures(lockKey);

        const token = jwt.sign(
            { id: 'ADMIN_ID', email: expectedEmail, role: 'ADMIN' },
            getJwtSecret(),
            { expiresIn: '4h', audience: 'cuentalo-admin' }
        );

        setAdminCookie(res, req, token);
        res.json({
            ...(isWebCookieClient(req) ? {} : { token }),
            user: { email: expectedEmail, role: 'ADMIN' }
        });
    } catch (e) {
        console.error('Admin Login Error:', e?.message || e);
        res.status(500).json({ message: 'Error interno al iniciar sesión.' });
    }
});

router.get('/me', protectAdmin, (req, res) => {
    res.json({ user: { email: req.user.email, role: 'ADMIN' } });
});

router.post('/logout', (req, res) => {
    clearAdminCookie(res, req);
    res.json({ ok: true });
});

// 2. DASHBOARD METRICS
router.get('/metrics', protectAdmin, async (req, res) => {
    try {
        await connectDB();
        const totalUsers = await User.countDocuments();
        const totalTransactions = await Transaction.countDocuments();
        const totalAI = await AdminLog.countDocuments({ type: 'AI_RESPONSE' });
        const audioErrors = await AdminLog.countDocuments({ type: 'AUDIO_ERROR' });
        const successRate = totalAI > 0 ? Math.round(((totalAI - audioErrors) / totalAI) * 100) : 100;

        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        sevenDaysAgo.setHours(0, 0, 0, 0);

        const userGrowthRaw = await User.aggregate([
            { $match: { createdAt: { $gte: sevenDaysAgo } } },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                    count: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        const txVolumeRaw = await Transaction.aggregate([
            { $match: { date: { $gte: sevenDaysAgo } } },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
                    volume: { $sum: '$amount' }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        res.json({
            users: totalUsers,
            transactions: totalTransactions,
            aiSuccessRate: successRate,
            charts: {
                userGrowth: userGrowthRaw,
                txVolume: txVolumeRaw
            }
        });
    } catch (e) {
        console.error('Metrics Error:', e?.message || e);
        res.status(500).json({ message: 'Error fetching metrics' });
    }
});

// 3. USER MANAGEMENT (PAGINATED & CRUD)
router.get('/users', protectAdmin, async (req, res) => {
    try {
        await connectDB();
        const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '10'), 10) || 10));
        const skip = (page - 1) * limit;

        const total = await User.countDocuments();
        const users = await User.find()
            .select('-password -picture -resetPasswordToken -resetPasswordExpire')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        res.json({
            users,
            pagination: {
                total,
                page,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (e) {
        res.status(500).json({ message: 'Error fetching users' });
    }
});

const calculateUserBalance = async (userId) => {
    const result = await Transaction.aggregate([
        {
            $match: {
                userId: new mongoose.Types.ObjectId(userId),
                isDeleted: { $ne: true }
            }
        },
        {
            $group: {
                _id: null,
                totalIncome: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] } },
                totalExpense: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] } }
            }
        }
    ]);

    if (result.length > 0) {
        return result[0].totalIncome - result[0].totalExpense;
    }
    return 0;
};

router.get('/users/:id', protectAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'ID de usuario inválido' });
        }
        await connectDB();
        const user = await User.findById(req.params.id).select('-password -resetPasswordToken -resetPasswordExpire');
        if (!user) return res.status(404).json({ message: 'User not found' });

        const balance = await calculateUserBalance(user._id);
        res.json({ ...user.toObject(), balance });
    } catch (e) {
        res.status(500).json({ message: 'Error fetching user details' });
    }
});

router.patch('/users/:id', protectAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'ID de usuario inválido' });
        }
        await connectDB();

        const updates = {};
        if (typeof req.body?.name === 'string' && req.body.name.trim()) {
            updates.name = req.body.name.trim().slice(0, 80);
        }
        if (typeof req.body?.email === 'string' && req.body.email.trim()) {
            updates.email = req.body.email.trim().toLowerCase();
        }
        if (typeof req.body?.isActive === 'boolean') {
            updates.isActive = req.body.isActive;
        }

        const user = await User.findByIdAndUpdate(
            req.params.id,
            { $set: updates },
            { new: true }
        ).select('-password -resetPasswordToken -resetPasswordExpire');

        if (!user) return res.status(404).json({ message: 'User not found' });

        // Revoke all refresh tokens immediately if account was suspended
        if (updates.isActive === false) {
            await RefreshToken.deleteMany({ user: user._id });
        }

        await AdminLog.create({
            type: 'SYSTEM_ACTION',
            details: { action: 'UPDATE_USER', targetId: req.params.id, changes: updates },
            ip: req.ip
        });

        res.json(user);
    } catch (e) {
        res.status(500).json({ message: 'Error updating user' });
    }
});

router.delete('/users/:id', protectAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'ID de usuario inválido' });
        }
        await connectDB();
        const userId = req.params.id;

        await Promise.all([
            User.findByIdAndDelete(userId),
            Transaction.deleteMany({ userId }),
            Wallet.deleteMany({ userId }),
            Budget.deleteMany({ userId }),
            Mission.deleteMany({ userId }),
            RecurringTransaction.deleteMany({ user: userId }),
            RefreshToken.deleteMany({ user: userId }),
            DinoConversation.deleteMany({ userId }),
        ]);

        await AdminLog.create({
            type: 'SYSTEM_ACTION',
            details: { action: 'DELETE_USER_FULL', targetId: userId },
            ip: req.ip
        });

        res.json({ message: 'User and data deleted' });
    } catch (e) {
        res.status(500).json({ message: 'Error deleting user' });
    }
});

// 4. LOGS (Filtered)
router.get('/logs', protectAdmin, async (req, res) => {
    try {
        await connectDB();
        const query = {};
        if (typeof req.query.type === 'string' && req.query.type.trim()) {
            query.type = req.query.type.trim();
        }

        const logs = await AdminLog.find(query).sort({ createdAt: -1 }).limit(100).lean();
        res.json(logs);
    } catch (e) {
        res.status(500).json({ message: 'Error fetching logs' });
    }
});

// 5. SYSTEM CONFIG
router.get('/config', protectAdmin, async (req, res) => {
    try {
        await connectDB();
        let config = await SystemConfig.findOne();
        if (!config) config = await SystemConfig.create({});
        res.json(config);
    } catch (e) {
        res.status(500).json({ message: 'Error fetching config' });
    }
});

router.put('/config', protectAdmin, async (req, res) => {
    try {
        await connectDB();
        const { maintenanceMode, appVersion, systemMessage } = req.body || {};
        let config = await SystemConfig.findOne();
        if (!config) config = await SystemConfig.create({});

        if (typeof maintenanceMode === 'boolean') config.maintenanceMode = maintenanceMode;
        if (typeof appVersion === 'string' && appVersion.trim()) config.appVersion = appVersion.trim().slice(0, 32);
        if (typeof systemMessage === 'string') config.systemMessage = systemMessage.slice(0, 500);

        await config.save();
        res.json(config);
    } catch (e) {
        res.status(500).json({ message: 'Error updating config' });
    }
});

// 6. DB EDITOR (Delete Transaction)
router.delete('/transaction/:id', protectAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'ID de transacción inválido' });
        }
        await connectDB();
        await Transaction.findByIdAndDelete(req.params.id);
        await AdminLog.create({
            type: 'DB_CORRECTION',
            details: { action: 'DELETE_TRANSACTION', id: req.params.id },
            ip: req.ip
        });
        res.json({ message: 'Transaction deleted' });
    } catch (e) {
        res.status(500).json({ message: 'Error deleting transaction' });
    }
});

export default router;
