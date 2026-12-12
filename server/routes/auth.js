import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { User } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { AdminLog } from '../models/AdminLog.js';
import connectDB from '../db.js';
import { mailService } from '../services/mailService.js';
import { getJwtSecret } from '../middleware/auth.js';
import { getAdminEmail } from '../middleware/adminAuth.js';
import {
    ACCESS_COOKIE,
    getBearerOrCookie,
    getRefreshTokenFromRequest,
    isWebCookieClient,
    setAuthCookies,
    clearAuthCookies,
} from '../utils/authCookies.js';
import {
    throttleKey,
    getLockRemainingSeconds,
    registerFailure,
    clearFailures,
    lockedMessage,
} from '../services/loginThrottleService.js';
import { parseBase64Image, isAllowedAvatarUrl } from '../services/imageValidation.js';

const MAX_AVATAR_BASE64_CHARS = 700_000;

const router = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Contraseñas nuevas: mínimo 8. Las cuentas antiguas con 6-7 caracteres pueden seguir iniciando sesión.
const MIN_NEW_PASSWORD = 8;
const MAX_PASSWORD = 72;
const REFRESH_TOKEN_DAYS = 90;

// Mismo coste de bcrypt aunque el usuario no exista (evita enumerar cuentas por tiempo de respuesta)
const DUMMY_BCRYPT_HASH = bcrypt.hashSync('cuentalo-timing-equalizer', 10);

const hashRefreshToken = (raw) => crypto.createHash('sha256').update(String(raw)).digest('hex');

const authStrictLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.' },
});

const recoveryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Demasiadas solicitudes de recuperación. Intenta nuevamente en 15 minutos.' },
});

const serializeUser = (user) => ({
    id: String(user._id || user.id),
    email: user.email,
    name: user.name,
    picture: user.picture || '',
    photoURL: user.picture || '',
    role: user.role || 'user',
    onboardingCompleted: user.onboardingCompleted !== false,
    tourCompleted: user.tourCompleted !== false,
});

// Store only SHA-256 hash of refresh tokens in MongoDB; return raw token to client
const createTokens = async (user) => {
    const accessToken = jwt.sign(
        { id: String(user._id || user.id), email: user.email, role: user.role || 'user' },
        getJwtSecret(),
        { expiresIn: '2h' }
    );

    const expiredAt = new Date();
    expiredAt.setDate(expiredAt.getDate() + REFRESH_TOKEN_DAYS);

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    await RefreshToken.create({
        token: hashRefreshToken(rawRefreshToken),
        user: user._id,
        expiryDate: expiredAt,
    });

    return { accessToken, refreshToken: rawRefreshToken };
};

const isAllowedRedirectUri = (uri) => {
    if (typeof uri !== 'string' || !uri.trim()) return false;
    if (uri === 'postmessage') return true;
    try {
        const parsed = new URL(uri);
        const isProd = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');
        const configured = (
            process.env.ALLOWED_ORIGINS ||
            process.env.VITE_FRONTEND_URL ||
            'https://cuentalo.vercel.app,http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173'
        )
            .split(',')
            .map((o) => o.trim().replace(/\/$/, ''))
            .filter(Boolean);

        if (process.env.VERCEL_URL) configured.push(`https://${process.env.VERCEL_URL}`);
        if (process.env.VERCEL_PROJECT_PRODUCTION_URL) configured.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);

        if (configured.includes(parsed.origin)) return true;
        if (!isProd && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) return true;
        return false;
    } catch {
        return false;
    }
};

/**
 * @route   POST /api/auth/forgot-password
 * @desc    Solicita enlace de recuperación (Protección de enumeración incluida)
 */
router.post('/forgot-password', recoveryLimiter, async (req, res) => {
    try {
        const rawEmail = req.body?.email;
        if (typeof rawEmail !== 'string' || !EMAIL_REGEX.test(rawEmail.trim())) {
            return res.status(400).json({ message: 'Email válido es requerido' });
        }
        const email = rawEmail.trim().toLowerCase();

        await connectDB();
        const user = await User.findOne({ email });

        if (!user || user.isActive === false) {
            return res.json({ message: 'Si el correo está registrado, recibirás un enlace de recuperación.' });
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');

        user.resetPasswordToken = hashedToken;
        user.resetPasswordExpire = Date.now() + 3600000;
        await user.save();

        try {
            await mailService.sendRecoveryEmail(user.email, resetToken, user.name);
            await AdminLog.create({
                type: 'PASSWORD_RESET',
                userId: user._id,
                details: { status: 'REQUESTED', ip: req.ip },
                ip: req.ip
            });
        } catch (emailError) {
            console.error('Email service failed:', emailError?.message || emailError);
        }

        res.json({ message: 'Si el correo está registrado, recibirás un enlace de recuperación.' });
    } catch (error) {
        console.error('Forgot password error:', error?.message || error);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});

/**
 * @route   POST /api/auth/reset-password/:token
 * @desc    Restablece la contraseña usando el token y revoca todas las sesiones activas
 */
router.post('/reset-password/:token', recoveryLimiter, async (req, res) => {
    try {
        const password = req.body?.password;
        if (typeof password !== 'string' || password.length < MIN_NEW_PASSWORD || password.length > MAX_PASSWORD) {
            return res.status(400).json({ message: `La contraseña debe tener entre ${MIN_NEW_PASSWORD} y ${MAX_PASSWORD} caracteres.` });
        }
        if (typeof req.params.token !== 'string' || req.params.token.length < 16) {
            return res.status(400).json({ message: 'El enlace es inválido o ha expirado.' });
        }

        const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

        await connectDB();
        const user = await User.findOne({
            resetPasswordToken: hashedToken,
            resetPasswordExpire: { $gt: Date.now() }
        }).select('+resetPasswordToken +resetPasswordExpire');

        if (!user || user.isActive === false) {
            return res.status(400).json({ message: 'El enlace es inválido o ha expirado.' });
        }

        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(password, salt);
        user.resetPasswordToken = undefined;
        user.resetPasswordExpire = undefined;
        await user.save();

        // Revoke all existing refresh tokens so stolen sessions cannot persist after password reset
        await RefreshToken.deleteMany({ user: user._id });
        await clearFailures(throttleKey('login', user.email)).catch(() => {});

        await AdminLog.create({
            type: 'PASSWORD_RESET',
            userId: user._id,
            details: { status: 'SUCCESS', ip: req.ip },
            ip: req.ip
        });

        res.json({ message: 'Contraseña actualizada con éxito. Ya puedes iniciar sesión.' });
    } catch (error) {
        console.error('Reset password error:', error?.message || error);
        res.status(500).json({ message: 'Error al restablecer contraseña' });
    }
});

// REGISTER
router.post('/register', authStrictLimiter, async (req, res) => {
    try {
        const rawEmail = req.body?.email;
        const password = req.body?.password;
        const rawName = req.body?.name;

        if (typeof rawEmail !== 'string' || typeof password !== 'string' || typeof rawName !== 'string') {
            return res.status(400).json({ message: 'Todos los campos son obligatorios.' });
        }

        const email = rawEmail.trim().toLowerCase();
        const name = rawName.trim().slice(0, 80);

        if (!EMAIL_REGEX.test(email) || !name) {
            return res.status(400).json({ message: 'Correo o nombre no válido.' });
        }
        if (password.length < MIN_NEW_PASSWORD || password.length > MAX_PASSWORD) {
            return res.status(400).json({ message: `La contraseña debe tener entre ${MIN_NEW_PASSWORD} y ${MAX_PASSWORD} caracteres.` });
        }
        if (email === getAdminEmail()) {
            return res.status(403).json({ message: 'Este correo está reservado.' });
        }

        await connectDB();
        const existing = await User.findOne({ email });
        if (existing) return res.status(400).json({ message: 'Este correo ya está registrado.' });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const user = await User.create({
            email,
            password: hashedPassword,
            name,
            role: 'user',
            onboardingCompleted: false,
            tourCompleted: false,
        });

        const { accessToken, refreshToken } = await createTokens(user);
        setAuthCookies(res, req, { accessToken, refreshToken });

        res.status(201).json({
            message: 'User registered',
            ...(isWebCookieClient(req) ? {} : { accessToken, refreshToken }),
            user: serializeUser(user)
        });
    } catch (e) {
        console.error('Register error:', e?.message || e);
        res.status(500).json({ message: 'Error interno al registrar cuenta.' });
    }
});

// LOGIN
router.post('/login', authStrictLimiter, async (req, res) => {
    try {
        const rawEmail = req.body?.email;
        const password = req.body?.password;
        if (typeof rawEmail !== 'string' || typeof password !== 'string' || !rawEmail.trim() || !password) {
            return res.status(400).json({ message: 'Credenciales requeridas.' });
        }

        if (password.length > MAX_PASSWORD) {
            return res.status(400).json({ message: 'Credenciales inválidas.' });
        }

        const email = rawEmail.trim().toLowerCase();
        await connectDB();

        // Bloqueo progresivo por cuenta, persistido en MongoDB (compartido entre instancias serverless).
        // La clave depende solo del email enviado, exista o no la cuenta, para no revelar cuáles existen.
        const loginKey = throttleKey('login', email);
        const lockedFor = await getLockRemainingSeconds(loginKey);
        if (lockedFor > 0) {
            res.set('Retry-After', String(lockedFor));
            return res.status(429).json({ message: lockedMessage(lockedFor) });
        }

        const user = await User.findOne({ email }).select('+password');
        const isMatch = await bcrypt.compare(password, user?.password || DUMMY_BCRYPT_HASH);

        if (!user || !user.password || !isMatch) {
            const newLock = await registerFailure(loginKey);
            if (newLock > 0) {
                res.set('Retry-After', String(newLock));
                return res.status(429).json({ message: lockedMessage(newLock) });
            }
            return res.status(400).json({ message: 'Credenciales inválidas.' });
        }
        if (user.isActive === false) {
            return res.status(403).json({ message: 'Tu cuenta está suspendida. Contacta a soporte.' });
        }

        await clearFailures(loginKey);

        const { accessToken, refreshToken } = await createTokens(user);
        setAuthCookies(res, req, { accessToken, refreshToken });

        try {
            await AdminLog.create({
                type: 'LOGIN',
                userId: user._id,
                details: { status: 'SUCCESS', method: 'Email/Password' },
                ip: req.ip
            });
        } catch (e) {
            console.error('Login Log error', e?.message || e);
        }

        res.json({
            message: 'Login successful',
            ...(isWebCookieClient(req) ? {} : { accessToken, refreshToken }),
            user: serializeUser(user)
        });
    } catch (e) {
        console.error('Login error:', e?.message || e);
        res.status(500).json({ message: 'Error interno del servidor.' });
    }
});

// REFRESH TOKEN (Atomic Rotation + 60s Network-Drop Grace Window + Hashed lookup)
router.post('/refresh', async (req, res) => {
    const requestToken = getRefreshTokenFromRequest(req);
    if (typeof requestToken !== 'string' || !requestToken || requestToken.length > 256) {
        clearAuthCookies(res, req);
        return res.status(403).json({ message: 'Refresh Token inválido.' });
    }

    try {
        await connectDB();
        const cleanToken = requestToken;
        const hashed = hashRefreshToken(cleanToken);
        const now = new Date();
        const graceExpiry = new Date(now.getTime() + 60_000);

        // First use transitions the token into a 60s grace TTL so dropped mobile responses can retry safely
        let consumed = await RefreshToken.findOneAndUpdate(
            { token: hashed, expiryDate: { $gt: now }, graceUntil: null },
            { $set: { graceUntil: graceExpiry, expiryDate: graceExpiry } },
            { new: true }
        );
        if (!consumed) {
            // Grace retry is single-use and atomic: a stolen token can't be forked into many parallel sessions
            consumed = await RefreshToken.findOneAndDelete({
                token: hashed,
                expiryDate: { $gt: now },
                graceUntil: { $gt: now },
            });
        }
        if (!consumed) {
            // Legacy plaintext tokens (pre-hash migration): single use
            consumed = await RefreshToken.findOneAndDelete({
                token: cleanToken,
                expiryDate: { $gt: now },
                graceUntil: null,
            });
        }

        if (!consumed) {
            clearAuthCookies(res, req);
            return res.status(403).json({ message: 'Invalid Refresh Token' });
        }

        const user = await User.findById(consumed.user).select('-password -picture -resetPasswordToken -resetPasswordExpire');
        if (!user) {
            clearAuthCookies(res, req);
            return res.status(401).json({ message: 'User not found' });
        }
        if (user.isActive === false) {
            await RefreshToken.deleteMany({ user: user._id });
            clearAuthCookies(res, req);
            return res.status(403).json({ message: 'Cuenta suspendida.' });
        }

        const tokens = await createTokens(user);
        setAuthCookies(res, req, tokens);
        if (isWebCookieClient(req)) {
            return res.json({ ok: true });
        }
        return res.json({
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
        });
    } catch (err) {
        console.error('Refresh token error:', err?.message || err);
        return res.status(500).json({ message: 'Internal server error' });
    }
});

// LOGOUT (Revoke Refresh Token on server)
router.post('/logout', async (req, res) => {
    try {
        const requestToken = getRefreshTokenFromRequest(req);
        if (typeof requestToken === 'string' && requestToken) {
            await connectDB();
            await RefreshToken.deleteMany({
                token: { $in: [hashRefreshToken(requestToken), requestToken] },
            });
        }
    } catch {
        // Best-effort revocation; always clear cookies below
    }
    clearAuthCookies(res, req);
    return res.json({ ok: true });
});

// Lazy initialization of OAuth2Client
let client;
const getClient = () => {
    if (!client) {
        client = new OAuth2Client(
            process.env.VITE_GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET
        );
    }
    return client;
};

// GOOGLE AUTH
router.post('/google', authStrictLimiter, async (req, res) => {
    try {
        const token = req.body?.token;
        const redirectUri = req.body?.redirectUri;
        const codeVerifier = req.body?.codeVerifier;
        if (typeof token !== 'string' || !token.trim()) {
            return res.status(400).json({ message: 'Token required' });
        }
        if (redirectUri !== undefined && !isAllowedRedirectUri(redirectUri)) {
            return res.status(400).json({ message: 'Redirect URI no autorizado.' });
        }
        if (
            codeVerifier !== undefined &&
            (typeof codeVerifier !== 'string' ||
                codeVerifier.length < 43 ||
                codeVerifier.length > 128 ||
                !/^[A-Za-z0-9\-._~]+$/.test(codeVerifier))
        ) {
            return res.status(400).json({ message: 'PKCE codeVerifier inválido.' });
        }

        const _client = getClient();
        let payload;

        try {
            if (redirectUri) {
                const { tokens } = await _client.getToken({
                    code: token,
                    redirect_uri: redirectUri,
                    ...(codeVerifier ? { codeVerifier } : {}),
                });
                _client.setCredentials(tokens);

                const ticket = await _client.verifyIdToken({
                    idToken: tokens.id_token,
                    audience: process.env.VITE_GOOGLE_CLIENT_ID,
                });
                payload = ticket.getPayload();
            } else {
                const ticket = await _client.verifyIdToken({
                    idToken: token,
                    audience: process.env.VITE_GOOGLE_CLIENT_ID,
                });
                payload = ticket.getPayload();
            }
        } catch (verifyError) {
            console.error('Google Token Verification Failed:', verifyError?.message || verifyError);
            return res.status(401).json({ message: 'Error de verificación con Google.' });
        }

        if (!payload?.email || payload.email_verified !== true || !payload.sub) {
            return res.status(401).json({ message: 'La cuenta de Google no tiene un correo verificado.' });
        }

        const email = payload.email.trim().toLowerCase();
        const name = (payload.name || email.split('@')[0]).trim().slice(0, 80);
        const picture = typeof payload.picture === 'string' ? payload.picture : '';
        const googleId = payload.sub;

        await connectDB();
        let user = await User.findOne({ googleId });
        let isNewUser = false;

        if (!user) {
            const existingByEmail = await User.findOne({ email }).select('+password');
            if (existingByEmail) {
                // Prevent account pre-hijacking when an unverified password account already exists for this email
                if (existingByEmail.password && !existingByEmail.googleId) {
                    return res.status(409).json({
                        message: 'Ya existe una cuenta registrada con este correo y contraseña. Inicia sesión con tu contraseña.',
                    });
                }
                existingByEmail.googleId = googleId;
                if (!existingByEmail.picture && picture) existingByEmail.picture = picture;
                await existingByEmail.save();
                user = existingByEmail;
            } else {
                isNewUser = true;
                user = await User.create({
                    googleId,
                    email,
                    name,
                    picture,
                    role: 'user',
                    onboardingCompleted: false,
                    tourCompleted: false,
                });
            }
        }

        if (user.isActive === false) {
            return res.status(403).json({ message: 'Tu cuenta está suspendida. Contacta a soporte.' });
        }

        const { accessToken, refreshToken } = await createTokens(user);
        setAuthCookies(res, req, { accessToken, refreshToken });

        res.json({
            message: 'Auth successful',
            ...(isWebCookieClient(req) ? {} : { accessToken, refreshToken }),
            isNewUser,
            user: serializeUser(user)
        });
    } catch (e) {
        console.error('Critical Google Auth Error:', e?.message || e);
        res.status(500).json({ message: 'Error interno en Google Auth.' });
    }
});

// GET CURRENT USER (/me)
router.get('/me', async (req, res) => {
    const token = getBearerOrCookie(req, ACCESS_COOKIE);
    if (!token || token.split('.').length !== 3) {
        return res.status(401).json({ message: 'No token provided' });
    }

    let decoded;
    try {
        decoded = jwt.verify(token, getJwtSecret());
    } catch {
        return res.status(401).json({ message: 'Invalid token' });
    }

    try {
        await connectDB();
        const user = await User.findById(decoded.id).select('-password -resetPasswordToken -resetPasswordExpire').lean();
        if (!user) return res.status(401).json({ message: 'User not found' });
        if (user.isActive === false) return res.status(403).json({ message: 'Cuenta suspendida.' });
        return res.json(serializeUser(user));
    } catch (err) {
        console.error('/me DB error:', err?.message || err);
        return res.status(503).json({ message: 'Servicio temporalmente no disponible.' });
    }
});

// UPDATE PROFILE
router.put('/profile', async (req, res) => {
    const token = getBearerOrCookie(req, ACCESS_COOKIE);
    if (!token || token === 'null' || token === 'undefined' || token.split('.').length !== 3) {
        return res.status(401).json({ message: 'Sesión expirada o no válida' });
    }

    let decoded;
    try {
        decoded = jwt.verify(token, getJwtSecret());
    } catch {
        return res.status(401).json({ message: 'Sesión expirada, inicia sesión nuevamente' });
    }

    try {
        await connectDB();
        const { name, photoURL, onboardingCompleted, tourCompleted } = req.body || {};
        const user = await User.findById(decoded.id);

        if (!user) return res.status(404).json({ message: 'User not found' });
        if (user.isActive === false) return res.status(403).json({ message: 'Cuenta suspendida.' });

        if (typeof name === 'string' && name.trim()) {
            user.name = name.trim().slice(0, 80);
        }
        if (typeof photoURL === 'string') {
            const cleanPhoto = photoURL.trim();
            if (cleanPhoto === '') {
                user.picture = '';
            } else if (cleanPhoto === user.picture) {
                // Sin cambios (p. ej. el cliente reenvía la foto de Google que ya tenía)
            } else if (cleanPhoto.startsWith('data:')) {
                // El tipo se comprueba por magic bytes y se reconstruye el data-URL con el MIME real
                const image = parseBase64Image(cleanPhoto, { maxBase64Chars: MAX_AVATAR_BASE64_CHARS });
                if (!image || !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(cleanPhoto)) {
                    return res.status(400).json({ message: 'Formato o tamaño de imagen no válido' });
                }
                user.picture = `data:${image.mime};base64,${image.base64}`;
            } else if (isAllowedAvatarUrl(cleanPhoto)) {
                user.picture = cleanPhoto;
            } else {
                return res.status(400).json({ message: 'Formato o tamaño de imagen no válido' });
            }
        }
        if (onboardingCompleted === true) {
            user.onboardingCompleted = true;
        }
        if (tourCompleted === true) {
            user.tourCompleted = true;
        }

        await user.save();
        res.json(serializeUser(user));
    } catch (e) {
        console.error('Profile update error:', e?.message || e);
        res.status(500).json({ message: 'Error updating profile' });
    }
});

export default router;
