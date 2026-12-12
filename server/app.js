import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

// Load env vars
dotenv.config();
dotenv.config({ path: '.env.local' });

import connectDB from './db.js';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

const app = express();

// Trust Vercel / reverse proxy headers for accurate rate-limit IP identification
app.set('trust proxy', 1);

// Security Headers
app.use(helmet({ contentSecurityPolicy: false, crossOriginOpenerPolicy: false }));

// Strict CORS allowlist (never blanket-allow arbitrary *.vercel.app origins in production)
const isProd = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');
const allowedOrigins = (
    process.env.ALLOWED_ORIGINS ||
    'http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173,https://localhost,capacitor://localhost'
)
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);

if (process.env.VERCEL_URL) {
    allowedOrigins.push(`https://${process.env.VERCEL_URL}`);
}
if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    allowedOrigins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
}

const isAllowedOrigin = (origin) => {
    if (!origin) return true;
    const normalized = origin.replace(/\/$/, '');
    if (allowedOrigins.includes(normalized)) return true;
    if (!isProd && (normalized.startsWith('http://localhost:') || normalized.startsWith('http://127.0.0.1:') || normalized.startsWith('http://192.168.'))) {
        return true;
    }
    return false;
};

app.use(cors({
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    credentials: true,
}));

// Defense-in-depth CSRF check for cookie-authenticated state-changing requests
app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(origin)) {
        return res.status(403).json({ message: 'Origen no autorizado.' });
    }
    return next();
});

// Keep global JSON limit lean; image/profile upload routes opt into a 6mb cap
const largeBodyParser = express.json({ limit: '6mb' });
app.use('/api/ai/analyze-image', largeBodyParser);
app.use('/api/auth/profile', largeBodyParser);
app.use(express.json({ limit: '512kb' }));
app.use(express.urlencoded({ limit: '512kb', extended: true }));

// Express 5-safe NoSQL key sanitization (strips leading "$" and "." from req.body/req.params without mutating read-only req.query)
function stripMongoOperators(value) {
    if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) value[i] = stripMongoOperators(value[i]);
        return value;
    }
    if (value && typeof value === 'object') {
        for (const key of Object.keys(value)) {
            if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor' || key === 'prototype') {
                delete value[key];
            } else {
                value[key] = stripMongoOperators(value[key]);
            }
        }
    }
    return value;
}

app.use((req, res, next) => {
    if (req.body && typeof req.body === 'object') stripMongoOperators(req.body);
    if (req.params && typeof req.params === 'object') stripMongoOperators(req.params);
    next();
});

// Rate Limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Demasiadas solicitudes desde esta IP, intenta de nuevo más tarde.' }
});
app.use('/api', limiter);

// Ensure MongoDB connection on every API route in serverless (except /api/health and /api/rates)
app.use('/api', async (req, res, next) => {
    if (req.path === '/health' || req.path.startsWith('/rates')) return next();
    try {
        await connectDB();
        return next();
    } catch (err) {
        console.error('[DB Middleware] Connection failed:', err?.message || err);
        return res.status(503).json({ message: 'Servicio temporalmente no disponible. Intenta en unos segundos.' });
    }
});

// Debug Middleware (avoid noisy logs in prod)
if (!isProd) {
    app.use((req, res, next) => {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
        next();
    });
}

import transactionRoutes from './routes/transactions.js';
import missionRoutes from './routes/missions.js';
import budgetRoutes from './routes/budgets.js';
import walletRoutes from './routes/wallets.js';

app.use('/api/transactions', transactionRoutes);
app.use('/api/missions', missionRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/wallets', walletRoutes);

import authRoutes from './routes/auth.js';
app.use('/api/auth', authRoutes);

// Admin Routes
import adminRoutes from './routes/admin.js';
app.use('/api/admin', adminRoutes);

// Rates Route (Cached)
import rateRoutes from './routes/rates.js';
app.use('/api/rates', rateRoutes);

// AI Routes
import aiRoutes from './routes/ai.js';
app.use('/api/ai', aiRoutes);

// Recurring Routes
import recurringRoutes from './routes/recurring.js';
app.use('/api/recurring', recurringRoutes);

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date() });
});

export default app;
