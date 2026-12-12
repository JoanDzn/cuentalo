export const ACCESS_COOKIE = 'cuentalo_access';
export const REFRESH_COOKIE = 'cuentalo_refresh';
export const ADMIN_COOKIE = 'cuentalo_admin';

const ACCESS_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const REFRESH_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const ADMIN_MAX_AGE_MS = 4 * 60 * 60 * 1000;

export function parseCookies(req) {
    const header = req?.headers?.cookie;
    const out = Object.create(null);
    if (typeof header !== 'string' || !header) return out;

    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx <= 0) continue;
        const name = part.slice(0, idx).trim();
        if (!name || name === '__proto__' || name === 'constructor' || name === 'prototype') continue;
        const rawVal = part.slice(idx + 1).trim();
        try {
            out[name] = decodeURIComponent(rawVal);
        } catch {
            out[name] = rawVal;
        }
    }
    return out;
}

export function isSecureCookie(req) {
    if (process.env.VERCEL || process.env.NODE_ENV === 'production') return true;
    if (req?.secure) return true;
    const proto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    return proto === 'https';
}

export function isWebCookieClient(req) {
    return String(req?.headers?.['x-cuentalo-client'] || '').trim().toLowerCase() === 'web';
}

export function getBearerOrCookie(req, cookieName) {
    const authHeader = req?.headers?.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
        const bearer = authHeader.slice(7).trim();
        if (bearer && bearer !== 'null' && bearer !== 'undefined') {
            return bearer;
        }
    }
    const cookies = parseCookies(req);
    const fromCookie = cookies[cookieName];
    return typeof fromCookie === 'string' && fromCookie.trim() ? fromCookie.trim() : '';
}

export function getRefreshTokenFromRequest(req) {
    const fromBody = req?.body?.refreshToken;
    if (typeof fromBody === 'string' && fromBody.trim()) {
        return fromBody.trim();
    }
    const cookies = parseCookies(req);
    const fromCookie = cookies[REFRESH_COOKIE];
    return typeof fromCookie === 'string' && fromCookie.trim() ? fromCookie.trim() : '';
}

function baseCookieOptions(req, path) {
    return {
        httpOnly: true,
        secure: isSecureCookie(req),
        sameSite: 'lax',
        path,
    };
}

export function setAuthCookies(res, req, { accessToken, refreshToken }) {
    if (accessToken) {
        res.cookie(ACCESS_COOKIE, accessToken, {
            ...baseCookieOptions(req, '/api'),
            maxAge: ACCESS_MAX_AGE_MS,
        });
    }
    if (refreshToken) {
        res.cookie(REFRESH_COOKIE, refreshToken, {
            ...baseCookieOptions(req, '/api/auth'),
            maxAge: REFRESH_MAX_AGE_MS,
        });
    }
}

export function clearAuthCookies(res, req) {
    res.clearCookie(ACCESS_COOKIE, baseCookieOptions(req, '/api'));
    res.clearCookie(REFRESH_COOKIE, baseCookieOptions(req, '/api/auth'));
}

export function setAdminCookie(res, req, token) {
    if (!token) return;
    res.cookie(ADMIN_COOKIE, token, {
        ...baseCookieOptions(req, '/api/admin'),
        maxAge: ADMIN_MAX_AGE_MS,
    });
}

export function clearAdminCookie(res, req) {
    res.clearCookie(ADMIN_COOKIE, baseCookieOptions(req, '/api/admin'));
}
