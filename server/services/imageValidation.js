// Validación de imágenes en base64 por su contenido real (magic bytes), no por el MIME que declara el cliente.

const SIGNATURES = [
    { mime: 'image/jpeg', test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    {
        mime: 'image/png',
        test: (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
            && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a,
    },
    {
        mime: 'image/webp',
        test: (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
    },
];

const DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,/i;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

/** Detecta el tipo real de una imagen a partir de su base64 (sin prefijo data:). Devuelve el MIME o null. */
export function detectImageMime(base64) {
    if (typeof base64 !== 'string' || base64.length < 16) return null;
    let head;
    try {
        // 24 caracteres base64 = 18 bytes, suficiente para todas las firmas
        head = Buffer.from(base64.slice(0, 24), 'base64');
    } catch {
        return null;
    }
    const match = SIGNATURES.find((s) => s.test(head));
    return match ? match.mime : null;
}

/**
 * Valida una imagen recibida como data-URL o base64 pelado.
 * Devuelve { mime, base64 } con el MIME detectado por contenido, o null si no es una imagen permitida.
 */
export function parseBase64Image(input, { maxBase64Chars } = {}) {
    if (typeof input !== 'string') return null;
    const trimmed = input.trim();
    const base64 = trimmed.replace(DATA_URL_RE, '').replace(/[\r\n]/g, '');
    if (!base64) return null;
    if (maxBase64Chars && base64.length > maxBase64Chars) return null;
    if (!BASE64_RE.test(base64)) return null;
    const mime = detectImageMime(base64);
    if (!mime) return null;
    return { mime, base64 };
}

// Hosts desde los que se aceptan fotos de perfil remotas (avatares de Google)
const ALLOWED_AVATAR_HOSTS = [/^lh\d+\.googleusercontent\.com$/i];

export function isAllowedAvatarUrl(url) {
    if (typeof url !== 'string' || url.length > 2048) return false;
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' && ALLOWED_AVATAR_HOSTS.some((re) => re.test(parsed.hostname));
    } catch {
        return false;
    }
}
