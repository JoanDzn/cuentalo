import { describe, it, expect, vi } from 'vitest';
import { parseBase64Image, detectImageMime, isAllowedAvatarUrl } from '../server/services/imageValidation.js';
import { computeLockMs, throttleKey, FREE_ATTEMPTS } from '../server/services/loginThrottleService.js';
import { transactionSchema } from '../server/schemas/transaction.schema.js';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  ADMIN_COOKIE,
  parseCookies,
  getBearerOrCookie,
  getRefreshTokenFromRequest,
  isWebCookieClient,
  setAuthCookies,
  clearAuthCookies,
  setAdminCookie,
} from '../server/utils/authCookies.js';

const b64 = (bytes: number[]) => Buffer.from([...bytes, ...new Array(32).fill(0)]).toString('base64');
const JPEG = b64([0xff, 0xd8, 0xff, 0xe0]);
const PNG = b64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(32)]).toString('base64');
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64');
const HTML = Buffer.from('<html><body>hola</body></html>').toString('base64');

describe('Validación de imágenes por magic bytes', () => {
  it('detecta JPEG, PNG y WebP por contenido', () => {
    expect(detectImageMime(JPEG)).toBe('image/jpeg');
    expect(detectImageMime(PNG)).toBe('image/png');
    expect(detectImageMime(WEBP)).toBe('image/webp');
  });

  it('rechaza SVG/HTML aunque se declaren como image/png', () => {
    expect(parseBase64Image(`data:image/png;base64,${SVG}`)).toBeNull();
    expect(parseBase64Image(`data:image/jpeg;base64,${HTML}`)).toBeNull();
  });

  it('usa el MIME real, no el declarado', () => {
    expect(parseBase64Image(`data:image/jpeg;base64,${PNG}`)?.mime).toBe('image/png');
  });

  it('rechaza base64 inválido y tamaños excesivos', () => {
    expect(parseBase64Image('data:image/png;base64,@@@not-base64@@@')).toBeNull();
    expect(parseBase64Image(`data:image/jpeg;base64,${JPEG}`, { maxBase64Chars: 10 })).toBeNull();
  });

  it('solo acepta avatares remotos https de Google', () => {
    expect(isAllowedAvatarUrl('https://lh3.googleusercontent.com/a/abc=s96-c')).toBe(true);
    expect(isAllowedAvatarUrl('http://lh3.googleusercontent.com/a/abc')).toBe(false);
    expect(isAllowedAvatarUrl('https://tracker.example.com/pixel.gif')).toBe(false);
    expect(isAllowedAvatarUrl('javascript:alert(1)')).toBe(false);
  });
});

describe('Bloqueo progresivo de login', () => {
  it('permite los primeros intentos y luego bloquea de forma exponencial con tope', () => {
    expect(computeLockMs(FREE_ATTEMPTS - 1)).toBe(0);
    expect(computeLockMs(FREE_ATTEMPTS)).toBe(60_000);
    expect(computeLockMs(FREE_ATTEMPTS + 1)).toBe(120_000);
    expect(computeLockMs(FREE_ATTEMPTS + 50)).toBe(60 * 60 * 1000);
  });

  it('la clave no contiene el email en claro y no distingue mayúsculas', () => {
    const key = throttleKey('login', 'Ana@Example.com ');
    expect(key).toBe(throttleKey('login', 'ana@example.com'));
    expect(key).not.toContain('ana');
    expect(key).not.toBe(throttleKey('admin', 'ana@example.com'));
  });
});

describe('Límites del schema de transacciones', () => {
  const base = { amount: 10, description: 'Café', category: 'Alimentos', type: 'expense' as const };

  it('acepta una transacción normal y fechas ISO', () => {
    expect(transactionSchema.safeParse({ ...base, date: '2026-12-11' }).success).toBe(true);
    expect(transactionSchema.safeParse({ ...base, date: '2026-12-11T12:00:00.000Z' }).success).toBe(true);
  });

  it('rechaza negativos, cero, NaN, Infinity y valores extremos', () => {
    for (const amount of [-1, 0, NaN, Infinity, 1e308]) {
      expect(transactionSchema.safeParse({ ...base, amount }).success).toBe(false);
    }
    expect(transactionSchema.safeParse({ ...base, rateValue: 1e12 }).success).toBe(false);
  });

  it('rechaza categorías, fechas y tags fuera de rango', () => {
    expect(transactionSchema.safeParse({ ...base, category: 'x'.repeat(51) }).success).toBe(false);
    expect(transactionSchema.safeParse({ ...base, date: 'mañana' }).success).toBe(false);
    expect(transactionSchema.safeParse({ ...base, tags: new Array(21).fill('a') }).success).toBe(false);
  });
});

describe('Cookies HttpOnly y soporte dual Bearer/Cookie', () => {
  it('parsea cookies sin contaminación de prototipo', () => {
    const req = { headers: { cookie: `${ACCESS_COOKIE}=a.b.c; __proto__=evil; ${REFRESH_COOKIE}=ref%201` } };
    const parsed = parseCookies(req);
    expect(parsed[ACCESS_COOKIE]).toBe('a.b.c');
    expect(parsed[REFRESH_COOKIE]).toBe('ref 1');
    expect(parsed.__proto__).toBeUndefined();
  });

  it('prioriza Authorization Bearer (APK) y hace fallback a cookie HttpOnly (Web)', () => {
    const bothReq = {
      headers: {
        authorization: 'Bearer apk.jwt.token',
        cookie: `${ACCESS_COOKIE}=web.jwt.token`,
      },
    };
    expect(getBearerOrCookie(bothReq, ACCESS_COOKIE)).toBe('apk.jwt.token');

    const cookieOnlyReq = { headers: { cookie: `${ACCESS_COOKIE}=web.jwt.token` } };
    expect(getBearerOrCookie(cookieOnlyReq, ACCESS_COOKIE)).toBe('web.jwt.token');

    const nullBearerReq = { headers: { authorization: 'Bearer null', cookie: `${ACCESS_COOKIE}=web.jwt.token` } };
    expect(getBearerOrCookie(nullBearerReq, ACCESS_COOKIE)).toBe('web.jwt.token');
  });

  it('lee refresh token desde body (APK) o cookie HttpOnly (Web)', () => {
    expect(getRefreshTokenFromRequest({ body: { refreshToken: 'body-ref' }, headers: {} })).toBe('body-ref');
    expect(getRefreshTokenFromRequest({ body: {}, headers: { cookie: `${REFRESH_COOKIE}=cookie-ref` } })).toBe('cookie-ref');
  });

  it('detecta cliente web y configura cookies HttpOnly con paths acotados', () => {
    expect(isWebCookieClient({ headers: { 'x-cuentalo-client': 'web' } })).toBe(true);
    expect(isWebCookieClient({ headers: {} })).toBe(false);

    const res = { cookie: vi.fn(), clearCookie: vi.fn() };
    const httpsReq = { secure: true, headers: {} };
    setAuthCookies(res, httpsReq, { accessToken: 'a.b.c', refreshToken: 'ref123' });

    expect(res.cookie).toHaveBeenCalledWith(ACCESS_COOKIE, 'a.b.c', expect.objectContaining({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/api',
    }));
    expect(res.cookie).toHaveBeenCalledWith(REFRESH_COOKIE, 'ref123', expect.objectContaining({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/api/auth',
    }));

    setAdminCookie(res, httpsReq, 'adm.j.wt');
    expect(res.cookie).toHaveBeenCalledWith(ADMIN_COOKIE, 'adm.j.wt', expect.objectContaining({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/api/admin',
    }));

    clearAuthCookies(res, httpsReq);
    expect(res.clearCookie).toHaveBeenCalledTimes(2);
  });
});
