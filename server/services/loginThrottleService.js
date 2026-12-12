import crypto from 'crypto';
import { LoginThrottle } from '../models/LoginThrottle.js';

// Tras FREE_ATTEMPTS fallos seguidos, cada fallo bloquea la cuenta con espera exponencial:
// 1 min, 2, 4, 8… hasta un máximo de 60 min.
export const FREE_ATTEMPTS = 5;
const BASE_LOCK_MS = 60 * 1000;
const MAX_LOCK_MS = 60 * 60 * 1000;
const RECORD_TTL_MS = 24 * 60 * 60 * 1000;

export function throttleKey(scope, identifier) {
    return crypto
        .createHash('sha256')
        .update(`${scope}:${String(identifier || '').trim().toLowerCase()}`)
        .digest('hex');
}

export function computeLockMs(failures) {
    if (failures < FREE_ATTEMPTS) return 0;
    const exponent = failures - FREE_ATTEMPTS;
    return Math.min(MAX_LOCK_MS, BASE_LOCK_MS * 2 ** Math.min(exponent, 20));
}

/** Devuelve los segundos restantes de bloqueo (0 si puede intentar). */
export async function getLockRemainingSeconds(key) {
    const record = await LoginThrottle.findOne({ key }).lean();
    if (!record?.lockUntil) return 0;
    const remaining = new Date(record.lockUntil).getTime() - Date.now();
    return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

/** Registra un fallo de forma atómica (seguro ante peticiones concurrentes). */
export async function registerFailure(key) {
    const now = Date.now();
    const record = await LoginThrottle.findOneAndUpdate(
        { key },
        { $inc: { failures: 1 }, $set: { expiresAt: new Date(now + RECORD_TTL_MS) } },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    const lockMs = computeLockMs(record.failures);
    if (lockMs > 0) {
        await LoginThrottle.updateOne({ key }, { $set: { lockUntil: new Date(now + lockMs) } });
    }
    return Math.ceil(lockMs / 1000);
}

export async function clearFailures(key) {
    await LoginThrottle.deleteOne({ key });
}

export function lockedMessage(seconds) {
    const minutes = Math.max(1, Math.ceil(seconds / 60));
    return `Demasiados intentos fallidos. Por seguridad espera ${minutes} min antes de volver a intentarlo.`;
}
