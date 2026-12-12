import mongoose from 'mongoose';

// Contador de intentos fallidos persistido en MongoDB: a diferencia del rate-limit en memoria,
// se comparte entre todas las instancias serverless de Vercel.
const LoginThrottleSchema = new mongoose.Schema({
    // Clave opaca: SHA-256 de "<ámbito>:<email>", nunca el email en claro
    key: { type: String, required: true, unique: true },
    failures: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    // TTL: el registro desaparece solo tras 24 h sin actividad
    expiresAt: { type: Date, required: true, expires: 0 },
});

export const LoginThrottle = mongoose.models.LoginThrottle || mongoose.model('LoginThrottle', LoginThrottleSchema);
