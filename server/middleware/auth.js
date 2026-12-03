import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import connectDB from '../db.js';

let ephemeralDevSecret = null;

export function getJwtSecret() {
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
        return process.env.JWT_SECRET.trim();
    }
    if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
        throw new Error('JWT_SECRET debe estar configurado en producción con al menos 16 caracteres.');
    }
    if (!ephemeralDevSecret) {
        ephemeralDevSecret = process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
        console.warn('[Auth] JWT_SECRET ausente o corto en desarrollo; usando secreto efímero por proceso.');
    }
    return ephemeralDevSecret;
}

export const protect = async (req, res, next) => {
    if (
        !req.headers.authorization ||
        !req.headers.authorization.startsWith('Bearer ')
    ) {
        return res.status(401).json({ message: 'Sesión requerida' });
    }

    const candidate = req.headers.authorization.slice(7).trim();
    if (!candidate || candidate === 'null' || candidate === 'undefined' || candidate.split('.').length !== 3) {
        return res.status(401).json({ message: 'Sesión expirada o no válida' });
    }

    let decoded;
    try {
        decoded = jwt.verify(candidate, getJwtSecret());
    } catch (error) {
        if (error?.name !== 'TokenExpiredError') {
            console.warn('Auth middleware rejected token:', error?.name || error?.message);
        }
        return res.status(401).json({ message: 'Sesión expirada, inicia sesión nuevamente' });
    }

    // Reject admin-only tokens or malformed payloads from user endpoints
    if (!decoded?.id || decoded.id === 'ADMIN_ID') {
        return res.status(401).json({ message: 'Token no válido para esta operación' });
    }

    // Separate DB failures (503) from auth failures (401) so transient Atlas hiccups never log users out
    try {
        await connectDB();
        // Exclude large base64 avatar (-picture) on regular API requests to cut DB bandwidth dramatically
        req.user = await User.findById(decoded.id).select('-password -picture -resetPasswordToken -resetPasswordExpire');
    } catch (dbErr) {
        console.error('[Auth] Database error during token lookup:', dbErr?.message || dbErr);
        return res.status(503).json({ message: 'Servicio temporalmente no disponible. Intenta nuevamente.' });
    }

    if (!req.user) {
        return res.status(401).json({ message: 'Usuario no encontrado' });
    }
    if (req.user.isActive === false) {
        return res.status(403).json({ message: 'Tu cuenta está suspendida. Contacta a soporte.' });
    }

    return next();
};
