import jwt from 'jsonwebtoken';
import { getJwtSecret } from './auth.js';

export const getAdminEmail = () => (process.env.ADMIN_EMAIL || 'admin@gmail.com').trim().toLowerCase();

export const protectAdmin = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        if (!token || token.split('.').length !== 3) {
            return res.status(401).json({ message: 'No token, authorization denied' });
        }

        const decoded = jwt.verify(token, getJwtSecret(), { audience: 'cuentalo-admin' });

        if (
            decoded?.role !== 'ADMIN' ||
            decoded?.id !== 'ADMIN_ID' ||
            String(decoded?.email || '').toLowerCase() !== getAdminEmail()
        ) {
            return res.status(403).json({ message: 'Access denied: Invalid Admin Credentials' });
        }

        req.user = decoded;
        next();
    } catch {
        res.status(401).json({ message: 'Token is not valid' });
    }
};
