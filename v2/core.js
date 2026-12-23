// ==========================================
//  SMS v2 - כלים משותפים: תגובות, שגיאות, הצפנה, אימות קלט
// ==========================================
// כל תגובה של ה-API:
//   הצלחה: { ok: true, data: ... }
//   שגיאה: { ok: false, error: { code, message, field? } }   + סטטוס HTTP תואם

export const ERRORS = {
    BAD_REQUEST:          [400, 'בקשה לא תקינה'],
    VALIDATION:           [400, 'אחד השדות אינו תקין'],
    UNAUTHENTICATED:      [401, 'יש להתחבר מחדש'],
    INVALID_CREDENTIALS:  [401, 'פרטי הכניסה שגויים'],
    FORBIDDEN:            [403, 'אין הרשאה לפעולה זו'],
    ACCOUNT_BLOCKED:      [403, 'החשבון חסום'],
    NOT_FOUND:            [404, 'לא נמצא'],
    METHOD_NOT_ALLOWED:   [405, 'שיטת בקשה לא נתמכת'],
    CONFLICT:             [409, 'קיים כבר פריט כזה'],
    LIMIT_REACHED:        [409, 'הגעת למכסה'],
    RATE_LIMITED:         [429, 'יותר מדי ניסיונות, נסו שוב בעוד כמה דקות'],
    // קוד גישה (שיתוף)
    SHARE_DISABLED:       [403, 'קוד הגישה מושבת'],
    SHARE_EXPIRED:        [403, 'קוד הגישה פג תוקף'],
    PERMISSION_DENIED:    [403, 'לקוד זה אין הרשאה לפעולה המבוקשת'],
    PHONE_NOT_ALLOWED:    [403, 'אין הרשאה למספר זה'],
    IP_NOT_ALLOWED:       [403, 'הגישה מכתובת IP זו אינה מורשית'],
    DIRECT_MODE_ONLY:     [403, 'החשבון עובד דרך השרת, והטוקן אינו נמסר'],
    // ימות המשיח
    UPSTREAM_REJECTED:    [502, 'ימות המשיח דחו את הבקשה'],
    UPSTREAM_BAD_RESPONSE:[502, 'תשובה לא תקינה מימות המשיח'],
    UPSTREAM_UNREACHABLE: [502, 'אין תקשורת עם ימות המשיח'],
    UPSTREAM_TIMEOUT:     [504, 'ימות המשיח לא הגיבו בזמן'],
    // מייל
    MAIL_NOT_CONFIGURED:  [503, 'שליחת מיילים לא הוגדרה'],
    MAIL_FAILED:          [502, 'שליחת המייל נכשלה'],
    INTERNAL_ERROR:       [500, 'שגיאת שרת פנימית'],
};

export class ApiError extends Error {
    constructor(code, message, extra = {}) {
        super(message || (ERRORS[code] || ERRORS.INTERNAL_ERROR)[1]);
        this.code = ERRORS[code] ? code : 'INTERNAL_ERROR';
        this.extra = extra;
    }
}

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

export function jsonResponse(body, status = 200, headers = {}) {
    return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } });
}
export const ok = (data = {}, status = 200, headers = {}) => jsonResponse({ ok: true, data }, status, headers);
export function errorResponse(err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    const [status, fallback] = ERRORS[code];
    const message = err instanceof ApiError ? err.message : fallback;
    return jsonResponse({ ok: false, error: { code, message, ...(err.extra || {}) } }, status);
}
// קיצור לזריקה
export const fail = (code, message, extra) => { throw new ApiError(code, message, extra); };

// ------------------------------------------
//  קלט
// ------------------------------------------
export async function readJson(request) {
    if (request.method === 'GET' || request.method === 'HEAD') return {};
    const text = await request.text();
    if (!text) return {};
    try {
        const v = JSON.parse(text);
        return v && typeof v === 'object' ? v : {};
    } catch (e) {
        fail('BAD_REQUEST', 'גוף הבקשה אינו JSON תקין');
    }
}

export const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
export const isEmail = (e) => /^[^\s@<>"'&]+@[^\s@<>"'&]+\.[a-z]{2,}$/i.test(String(e || ''));
export const clientIp = (request) => request.headers.get('CF-Connecting-IP') || '';
export const now = () => Date.now();

// טלפון ישראלי -> 05XXXXXXXX
export function normalizePhone(phone) {
    let d = String(phone ?? '').replace(/\D/g, '');
    if (d.startsWith('972')) d = '0' + d.slice(3);
    return d;
}
export function isPhoneLike(v) {
    const t = String(v ?? '').trim();
    return /\d/.test(t) && /^[\d+\-\s().]+$/.test(t);
}
// מזהה שולח להשוואה: מספר -> 05XXXXXXXX, שם (GOVil) -> אותיות קטנות
export function senderKey(v) {
    const t = String(v ?? '').trim();
    return isPhoneLike(t) ? normalizePhone(t) : t.toLowerCase();
}

// "לצמיתות" = שנת 9999
export const PERMANENT = 253402300799000;

// ------------------------------------------
//  IP (כתובת בודדת או CIDR, IPv4/IPv6)
// ------------------------------------------
function ipToBig(ip) {
    ip = String(ip || '').trim();
    const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mapped) ip = mapped[1];
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
        const p = ip.split('.').map(Number);
        if (p.some((x) => x > 255)) return null;
        return { v: 4, n: p.reduce((a, x) => (a << 8n) + BigInt(x), 0n) };
    }
    if (!ip.includes(':') || !/^[0-9a-f:]+$/i.test(ip)) return null;
    const halves = ip.split('::');
    if (halves.length > 2) return null;
    const head = halves[0] ? halves[0].split(':') : [];
    const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
    const missing = 8 - head.length - tail.length;
    if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
    const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...tail];
    if (groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
    return { v: 6, n: groups.reduce((a, g) => (a << 16n) + BigInt(parseInt(g, 16)), 0n) };
}
export function parseIpRule(rule) {
    const parts = String(rule || '').trim().split('/');
    if (parts.length > 2) return null;
    const ip = ipToBig(parts[0]);
    if (!ip) return null;
    const bits = ip.v === 4 ? 32 : 128;
    if (parts.length === 2 && !/^\d{1,3}$/.test(parts[1])) return null;
    const prefix = parts.length === 2 ? Number(parts[1]) : bits;
    if (prefix < 0 || prefix > bits) return null;
    return { ...ip, prefix, bits };
}
export const splitList = (s) => String(s || '').split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
export function ipAllowed(ip, rules) {
    const list = splitList(rules);
    if (!list.length) return true;
    const addr = ipToBig(ip);
    if (!addr) return false;
    return list.some((r) => {
        const rule = parseIpRule(r);
        if (!rule || rule.v !== addr.v) return false;
        const shift = BigInt(rule.bits - rule.prefix);
        return (addr.n >> shift) === (rule.n >> shift);
    });
}

// ------------------------------------------
//  קריפטו
// ------------------------------------------
const enc = new TextEncoder();
const dec = new TextDecoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => new Uint8Array(hex.match(/../g).map((h) => parseInt(h, 16)));
const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const randomHex = (bytes = 16) => toHex(crypto.getRandomValues(new Uint8Array(bytes)));
export async function sha256(text) {
    return toHex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}
// השוואה בזמן קבוע
export function safeEqual(a, b) {
    a = String(a); b = String(b);
    if (a.length !== b.length) return false;
    let r = 0;
    for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
}

// סיסמאות: PBKDF2-SHA256, 100,000 סבבים (המקסימום שנתמך ב-Workers)
const PBKDF2_ITER = 100000;
export async function hashPassword(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITER }, key, 256);
    return `pbkdf2$${PBKDF2_ITER}$${toHex(salt)}$${toHex(bits)}`;
}
export async function verifyPassword(password, stored) {
    const [scheme, iter, saltHex, hashHex] = String(stored || '').split('$');
    if (scheme !== 'pbkdf2' || !hashHex) return false;
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(saltHex), iterations: Number(iter) }, key, 256);
    return safeEqual(toHex(bits), hashHex);
}

// טוקנים של ימות המשיח נשמרים מוצפנים (AES-GCM) עם הסוד V2_SECRET.
// בלי הסוד הם נשמרים כטקסט עם הקידומת p: ומוצפנים אוטומטית כשהסוד מוגדר.
const keyCache = new Map();
async function aesKey(secret) {
    if (!keyCache.has(secret)) {
        const raw = await crypto.subtle.digest('SHA-256', enc.encode('smt-sms-v2:' + secret));
        keyCache.set(secret, await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));
    }
    return keyCache.get(secret);
}
export async function encryptSecret(env, plain) {
    if (!env.V2_SECRET) fail('INTERNAL_ERROR', 'מפתח ההצפנה של השרת (V2_SECRET) לא הוגדר');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env.V2_SECRET), enc.encode(plain));
    return `g1:${toB64(iv)}:${toB64(ct)}`;
}
export async function decryptSecret(env, stored) {
    const s = String(stored || '');
    if (s.startsWith('p:')) return s.slice(2);
    if (s.startsWith('g1:')) {
        if (!env.V2_SECRET) fail('INTERNAL_ERROR', 'מפתח ההצפנה של השרת חסר');
        const [, iv, ct] = s.split(':');
        try {
            const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, await aesKey(env.V2_SECRET), fromB64(ct));
            return dec.decode(pt);
        } catch (e) {
            fail('INTERNAL_ERROR', 'לא ניתן לפענח את טוקן המערכת');
        }
    }
    return s;
}
// תצוגה מוסתרת של טוקן
export function tokenHint(token) {
    const t = String(token || '');
    if (t.length <= 8) return '••••';
    return t.slice(0, 4) + '••••' + t.slice(-4);
}
