import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

// shortcut: in-memory per-instance limits (upgrade to Redis/Upstash if multi-instance serverless traffic grows)
const userOrIpKey = (req) => {
    if (req.user?._id) return `u:${req.user._id.toString()}`;
    return `ip:${ipKeyGenerator(req.ip || '0.0.0.0')}`;
};

function createUserLimiter({ windowMs, max, message }) {
    return rateLimit({
        windowMs,
        max,
        keyGenerator: userOrIpKey,
        standardHeaders: true,
        legacyHeaders: false,
        message: { message },
    });
}

// Anti-burst across all AI endpoints (protects shared Gemini RPM quota)
export const aiBurstLimiter = createUserLimiter({
    windowMs: 60 * 1000,
    max: 6,
    message: 'Vas muy rápido con la IA. Espera unos segundos antes de intentar de nuevo.',
});

export const dinoChatLimiter = createUserLimiter({
    windowMs: 60 * 60 * 1000,
    max: 25,
    message: 'Alcanzaste tu límite de 25 consultas por hora con Dino. Intenta de nuevo en un rato.',
});

export const dinoDailyLimiter = createUserLimiter({
    windowMs: 24 * 60 * 60 * 1000,
    max: 60,
    message: 'Alcanzaste el límite diario de 60 mensajes con Dino para proteger tu cuota de IA. Puedes seguir registrando por voz o manualmente.',
});

export const parseExpenseLimiter = createUserLimiter({
    windowMs: 60 * 60 * 1000,
    max: 40,
    message: 'Alcanzaste tu límite de 40 registros por voz/IA esta hora. Puedes registrar manualmente o esperar un rato.',
});

export const analyzeImageLimiter = createUserLimiter({
    windowMs: 60 * 60 * 1000,
    max: 15,
    message: 'Alcanzaste tu límite de 15 escaneos de recibos por hora. Intenta de nuevo más tarde.',
});

export const advisorLimiter = createUserLimiter({
    windowMs: 60 * 60 * 1000,
    max: 12,
    message: 'Ya actualizaste tu resumen varias veces esta hora. Intenta de nuevo en un rato.',
});
