// ==========================================
//  SMS v2 - חשבונות, כניסה וסשנים
// ==========================================
// סשן = מזהה אקראי בעוגייה HttpOnly (smt2), או בכותרת Authorization: Bearer.
// במסד נשמר רק ה-SHA-256 של המזהה.
//
// סוגי סשן:
//   user  - משתמש רגיל (מייל + סיסמה / קוד אישי ישן / האזור האישי של SMT)
//   admin - ניהול הרשת (סיסמת המנהל של הגרסה הישנה, או בעלים מהאזור האישי)
//   share - כניסה עם קוד גישה: רואה רק את ההודעות שהקוד מתיר
import { fail, now, str, isEmail, clientIp, randomHex, sha256, hashPassword, verifyPassword, safeEqual, ipAllowed, senderKey, decryptSecret } from './core.js';
import { logEvent, rateLimit, clearRate } from './log.js';
import { sendMail, verifyCodeMail } from './mail.js';
import { smtPass } from '../smt-pass.js';

const COOKIE = 'smt2';
const SESSION_DAYS = { user: 30, admin: 1, share: 30 };
const CODE_TTL = 15 * 60000;

// ------------------------------------------
//  סשנים
// ------------------------------------------
function readToken(request) {
    const auth = request.headers.get('Authorization') || '';
    if (auth.startsWith('Bearer ')) return { token: auth.slice(7).trim(), bearer: true };
    const m = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)smt2=([a-f0-9]{64})/);
    return { token: m ? m[1] : '', bearer: false };
}

export async function createSession(env, request, { kind, userId = null, shareId = null }) {
    const token = randomHex(32);
    const t = now();
    const exp = t + SESSION_DAYS[kind] * 864e5;
    await env.DB.prepare(`INSERT INTO v2_sessions (id, kind, user_id, share_id, ip, user_agent, created_at, last_seen_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(await sha256(token), kind, userId, shareId, clientIp(request), str(request.headers.get('User-Agent'), 300), t, t, exp).run();
    if (Math.random() < 0.05) await env.DB.prepare('DELETE FROM v2_sessions WHERE expires_at < ?').bind(t).run();
    return { token, cookie: `${COOKIE}=${token}; Path=/sms; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS[kind] * 86400}` };
}
export const clearCookie = `${COOKIE}=; Path=/sms; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

// מחזיר את ההקשר של הבקשה: { kind, user?, share?, sessionId }, או null
export async function loadSession(env, request) {
    const { token, bearer } = readToken(request);
    if (!/^[a-f0-9]{64}$/.test(token)) return null;
    const id = await sha256(token);
    const s = await env.DB.prepare('SELECT * FROM v2_sessions WHERE id = ?').bind(id).first();
    if (!s || s.expires_at < now()) return null;
    if (now() - s.last_seen_at > 5 * 60000) {
        await env.DB.prepare('UPDATE v2_sessions SET last_seen_at = ?, ip = ? WHERE id = ?').bind(now(), clientIp(request), id).run();
    }
    const ctx = { kind: s.kind, sessionId: id, bearer };
    if (s.kind === 'user') {
        const u = await env.DB.prepare('SELECT * FROM v2_users WHERE id = ?').bind(s.user_id).first();
        if (!u) return null;
        if (u.status !== 'active') fail('ACCOUNT_BLOCKED');
        ctx.user = u;
    } else if (s.kind === 'share') {
        ctx.share = await loadShare(env, request, { id: s.share_id });
    } else if (s.kind !== 'admin') {
        return null;
    }
    return ctx;
}

// קוד גישה: כל הבדיקות של הגרסה הישנה (חסימת בעלים, הרשאה, השבתה, תוקף, IP + נעילה לכניסה הראשונה)
export async function loadShare(env, request, { id = null, code = null }) {
    const sh = await env.DB.prepare(`SELECT sh.*, s.name AS system_name, s.token_enc, u.status AS owner_status, u.can_share AS owner_can_share, u.name AS owner_name
        FROM v2_shares sh JOIN v2_systems s ON s.id = sh.system_id JOIN v2_users u ON u.id = sh.user_id
        WHERE ${id ? 'sh.id = ?' : 'sh.code = ?'}`).bind(id || code).first();
    if (!sh) fail(code ? 'INVALID_CREDENTIALS' : 'UNAUTHENTICATED', code ? 'הקוד שגוי' : 'קוד הגישה כבר לא קיים');
    if (sh.owner_status !== 'active') fail('ACCOUNT_BLOCKED', 'בעל הקוד חסום');
    if (!sh.owner_can_share) fail('SHARE_DISABLED', 'הרשאת קודי הגישה של בעל הקוד בוטלה');
    if (!sh.is_active) fail('SHARE_DISABLED');
    if (now() > sh.expires_at) fail('SHARE_EXPIRED', undefined, { expiredAt: sh.expires_at });
    const ip = clientIp(request);
    if (sh.lock_first_ip && !sh.ips && ip) {
        await env.DB.prepare("UPDATE v2_shares SET ips = ? WHERE id = ? AND ips = ''").bind(ip, sh.id).run();
        sh.ips = (await env.DB.prepare('SELECT ips FROM v2_shares WHERE id = ?').bind(sh.id).first()).ips;
    }
    if (!ipAllowed(ip, sh.ips)) fail('IP_NOT_ALLOWED');
    sh.phoneList = String(sh.phones || '').split(',').map((x) => x.trim()).filter(Boolean);
    sh.keys = sh.phoneList.map(senderKey);
    return sh;
}

// ------------------------------------------
//  תצוגת המשתמש ללקוח
// ------------------------------------------
// יכולות שאפשר לחסום לכל משתמש (מקודי הגישה אחראית העמודה can_share)
export const FEATURES = ['send', 'delete', 'systems', 'contacts', 'blocked', 'alerts', 'activity'];
export function features(u) {
    const denied = new Set(String(u.denied || '').split(',').filter(Boolean));
    const f = Object.fromEntries(FEATURES.map((k) => [k, !denied.has(k)]));
    f.shares = !!u.can_share;
    return f;
}
export function publicUser(u) {
    return {
        id: u.id, name: u.name, email: u.email || null, role: u.role, status: u.status, mode: u.mode,
        maxSystems: u.max_systems, canShare: !!u.can_share, features: features(u), hasPassword: !!u.password_hash,
        legacy: !!u.legacy_id, createdAt: u.created_at, lastLoginAt: u.last_login_at,
    };
}

async function recordLogin(env, request, userId, method, ok) {
    await env.DB.prepare('INSERT INTO v2_logins (user_id, method, ok, ip, user_agent, at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(userId, method, ok ? 1 : 0, clientIp(request), str(request.headers.get('User-Agent'), 300), now()).run();
    if (ok && userId) await env.DB.prepare('UPDATE v2_users SET last_login_at = ?, last_ip = ? WHERE id = ?').bind(now(), clientIp(request), userId).run();
}

function checkPassword(pw) {
    const s = String(pw || '');
    if (s.length < 8) fail('VALIDATION', 'הסיסמה חייבת להכיל לפחות 8 תווים', { field: 'password' });
    if (s.length > 200) fail('VALIDATION', 'הסיסמה ארוכה מדי', { field: 'password' });
    return s;
}
const genCode = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));

async function issueEmailCode(env, { email, purpose, name, payload = {}, userId = null }) {
    await env.DB.prepare('DELETE FROM v2_email_codes WHERE email = ? AND purpose = ?').bind(email, purpose).run();
    const code = genCode();
    await env.DB.prepare('INSERT INTO v2_email_codes (email, purpose, code_hash, payload, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(email, purpose, await sha256(code), JSON.stringify(payload), now(), now() + CODE_TTL).run();
    const sent = await sendMail(env, { to: email, ...verifyCodeMail({ name, code, purpose }), userId, what: purpose === 'reset' ? 'קוד איפוס סיסמה' : 'קוד אימות הרשמה' });
    if (!sent.ok) fail(sent.code, sent.error);
}

async function consumeEmailCode(env, { email, purpose, code }) {
    const row = await env.DB.prepare('SELECT * FROM v2_email_codes WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1').bind(email, purpose).first();
    if (!row || row.expires_at < now()) fail('VALIDATION', 'הקוד פג תוקף, יש לבקש קוד חדש', { field: 'code' });
    if (row.attempts >= 5) fail('RATE_LIMITED', 'יותר מדי ניסיונות שגויים, יש לבקש קוד חדש');
    if (!safeEqual(await sha256(String(code || '').trim()), row.code_hash)) {
        await env.DB.prepare('UPDATE v2_email_codes SET attempts = attempts + 1 WHERE id = ?').bind(row.id).run();
        fail('VALIDATION', 'הקוד שגוי', { field: 'code' });
    }
    await env.DB.prepare('DELETE FROM v2_email_codes WHERE id = ?').bind(row.id).run();
    return JSON.parse(row.payload || '{}');
}

// ------------------------------------------
//  נתיבי /api/v2/auth/*
// ------------------------------------------
export async function handleAuth(env, request, action, body) {
    const ip = clientIp(request) || 'unknown';
    const email = str(body.email, 200).toLowerCase();

    switch (action) {
        // פתיחת חשבון: שלב 1 - שליחת קוד למייל
        case 'signup': {
            const name = str(body.name, 80);
            if (name.length < 2) fail('VALIDATION', 'יש להזין שם', { field: 'name' });
            if (!isEmail(email)) fail('VALIDATION', 'כתובת המייל אינה תקינה', { field: 'email' });
            const password = checkPassword(body.password);
            await rateLimit(env, `signup:${ip}`, 5, 3600000);
            if (await env.DB.prepare('SELECT id FROM v2_users WHERE email = ?').bind(email).first()) {
                fail('CONFLICT', 'כבר קיים חשבון עם המייל הזה. אפשר להתחבר או לאפס סיסמה', { field: 'email' });
            }
            await issueEmailCode(env, { email, purpose: 'signup', name, payload: { name, password_hash: await hashPassword(password) } });
            return { sent: true, email };
        }
        // פתיחת חשבון: שלב 2 - אימות הקוד ויצירת החשבון (ברירת מחדל: דרך השרת)
        case 'signup/verify': {
            await rateLimit(env, `verify:${ip}`, 20, 3600000);
            const payload = await consumeEmailCode(env, { email, purpose: 'signup', code: body.code });
            if (await env.DB.prepare('SELECT id FROM v2_users WHERE email = ?').bind(email).first()) fail('CONFLICT', 'כבר קיים חשבון עם המייל הזה');
            const defMax = Number((await env.DB.prepare("SELECT value FROM v2_state WHERE key = 'default_max_systems'").first())?.value) || 5;
            const r = await env.DB.prepare(`INSERT INTO v2_users (email, name, password_hash, mode, max_systems, can_share, created_at) VALUES (?, ?, ?, 'proxy', ?, 1, ?)`)
                .bind(email, payload.name, payload.password_hash, defMax, now()).run();
            const userId = r.meta.last_row_id;
            await logEvent(env, { kind: 'auth', userId, message: `נפתח חשבון חדש: ${email}` });
            await recordLogin(env, request, userId, 'signup', true);
            return { session: await createSession(env, request, { kind: 'user', userId }) };
        }
        case 'login': {
            if (!isEmail(email)) fail('VALIDATION', 'כתובת המייל אינה תקינה', { field: 'email' });
            await rateLimit(env, `login:${ip}`, 30, 900000);
            await rateLimit(env, `login:${email}`, 10, 900000);
            const u = await env.DB.prepare('SELECT * FROM v2_users WHERE email = ?').bind(email).first();
            if (!u || !u.password_hash || !(await verifyPassword(String(body.password || ''), u.password_hash))) {
                await recordLogin(env, request, u ? u.id : null, 'password', false);
                fail('INVALID_CREDENTIALS', u && !u.password_hash ? 'לחשבון הזה עדיין לא הוגדרה סיסמה. היכנסו עם הקוד האישי או אפסו סיסמה' : 'המייל או הסיסמה שגויים');
            }
            if (u.status !== 'active') fail('ACCOUNT_BLOCKED');
            await clearRate(env, `login:${email}`);
            await recordLogin(env, request, u.id, 'password', true);
            return { session: await createSession(env, request, { kind: 'user', userId: u.id }) };
        }
        // כניסה עם קוד: קוד אישי (חשבון שהועתק מהגרסה הישנה) או קוד גישה (שיתוף)
        case 'code': {
            const code = str(body.code, 60);
            if (!code) fail('VALIDATION', 'יש להזין קוד', { field: 'code' });
            await rateLimit(env, `code:${ip}`, 20, 900000);
            const u = await env.DB.prepare('SELECT * FROM v2_users WHERE legacy_code = ?').bind(code).first();
            if (u) {
                if (u.status !== 'active') fail('ACCOUNT_BLOCKED');
                await recordLogin(env, request, u.id, 'legacy_code', true);
                return { kind: 'user', session: await createSession(env, request, { kind: 'user', userId: u.id }) };
            }
            const sh = await loadShare(env, request, { code });
            await env.DB.prepare('UPDATE v2_shares SET uses = uses + 1, last_used_at = ?, last_ip = ? WHERE id = ?').bind(now(), ip, sh.id).run();
            await env.DB.prepare("INSERT INTO v2_share_log (share_id, action, ok, ip, at) VALUES (?, 'login', 1, ?, ?)").bind(sh.id, ip, now()).run();
            return { kind: 'share', session: await createSession(env, request, { kind: 'share', shareId: sh.id }) };
        }
        // כניסה מהאזור האישי של SMT (smti.uk/my). מייל שאין לו חשבון - נפתח חשבון חדש
        case 'smt': {
            const who = await smtPass(body.pass, 'sms');
            if (!who) fail('INVALID_CREDENTIALS', 'האישור מהאזור האישי לא תקף או שפג תוקפו');
            const mail = String(who.email).toLowerCase();
            if (body.admin) {
                if (!who.owner) fail('FORBIDDEN', 'ניהול הרשת זמין לבעלים בלבד');
                await recordLogin(env, request, null, 'smt_admin', true);
                return { kind: 'admin', session: await createSession(env, request, { kind: 'admin' }) };
            }
            let u = await env.DB.prepare('SELECT * FROM v2_users WHERE email = ?').bind(mail).first();
            if (!u) {
                const r = await env.DB.prepare(`INSERT INTO v2_users (email, name, mode, created_at) VALUES (?, ?, 'proxy', ?)`)
                    .bind(mail, who.name || mail.split('@')[0], now()).run();
                u = await env.DB.prepare('SELECT * FROM v2_users WHERE id = ?').bind(r.meta.last_row_id).first();
                await logEvent(env, { kind: 'auth', userId: u.id, message: `נפתח חשבון מהאזור האישי: ${mail}` });
            }
            if (u.status !== 'active') fail('ACCOUNT_BLOCKED');
            await recordLogin(env, request, u.id, 'smt', true);
            return { kind: 'user', owner: !!who.owner, session: await createSession(env, request, { kind: 'user', userId: u.id }) };
        }
        // מעבר מהאתר הישן: הדפדפן מחזיק את טוקן ימות המשיח של המערכת. מחברים לחשבון שהמערכת שייכת לו
        case 'legacy': {
            const token = str(body.token, 300);
            if (token.length < 8) fail('VALIDATION', 'חסר טוקן');
            await rateLimit(env, `legacy:${ip}`, 20, 900000);
            const { results } = await env.DB.prepare("SELECT s.user_id, s.token_enc FROM v2_systems s JOIN v2_users u ON u.id = s.user_id WHERE u.status = 'active'").all();
            const owners = new Set();
            for (const r of results) {
                let t = '';
                try { t = await decryptSecret(env, r.token_enc); } catch (e) { continue; }
                if (safeEqual(t, token)) owners.add(r.user_id);
            }
            // מערכת שמחוברת לכמה חשבונות: לא מנחשים לאיזה, נכנסים עם הקוד
            if (owners.size !== 1) fail('INVALID_CREDENTIALS', 'לא ניתן להעביר את החיבור אוטומטית. היכנסו עם הקוד');
            const userId = [...owners][0];
            await recordLogin(env, request, userId, 'legacy_site', true);
            return { kind: 'user', session: await createSession(env, request, { kind: 'user', userId }) };
        }
        // ניהול הרשת עם סיסמת המנהל (אותה סיסמה של הגרסה הישנה)
        case 'admin': {
            await rateLimit(env, `admin:${ip}`, 10, 900000);
            const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'admin_password'").first();
            if (!row || !row.value || !safeEqual(String(body.password || ''), String(row.value))) {
                await recordLogin(env, request, null, 'admin', false);
                await logEvent(env, { level: 'warn', kind: 'auth', message: `ניסיון כניסה שגוי לניהול הרשת מ-${ip}` });
                fail('INVALID_CREDENTIALS', 'הסיסמה שגויה');
            }
            await clearRate(env, `admin:${ip}`);
            await recordLogin(env, request, null, 'admin', true);
            return { kind: 'admin', session: await createSession(env, request, { kind: 'admin' }) };
        }
        case 'password/forgot': {
            if (!isEmail(email)) fail('VALIDATION', 'כתובת המייל אינה תקינה', { field: 'email' });
            await rateLimit(env, `forgot:${ip}`, 5, 3600000);
            const u = await env.DB.prepare('SELECT id, name FROM v2_users WHERE email = ?').bind(email).first();
            // לא מגלים אם המייל רשום
            if (u) await issueEmailCode(env, { email, purpose: 'reset', name: u.name, userId: u.id });
            return { sent: true };
        }
        case 'password/reset': {
            await rateLimit(env, `reset:${ip}`, 20, 3600000);
            const password = checkPassword(body.password);
            await consumeEmailCode(env, { email, purpose: 'reset', code: body.code });
            const u = await env.DB.prepare('SELECT id, status FROM v2_users WHERE email = ?').bind(email).first();
            if (!u) fail('NOT_FOUND', 'החשבון לא נמצא');
            await env.DB.prepare('UPDATE v2_users SET password_hash = ? WHERE id = ?').bind(await hashPassword(password), u.id).run();
            await env.DB.prepare("DELETE FROM v2_sessions WHERE user_id = ? AND kind = 'user'").bind(u.id).run();
            await logEvent(env, { kind: 'auth', userId: u.id, message: 'הסיסמה אופסה' });
            if (u.status !== 'active') fail('ACCOUNT_BLOCKED');
            await recordLogin(env, request, u.id, 'reset', true);
            return { session: await createSession(env, request, { kind: 'user', userId: u.id }) };
        }
    }
    fail('NOT_FOUND');
}

// ------------------------------------------
//  פעולות על החשבון של המשתמש המחובר
// ------------------------------------------
export async function handleAccount(env, request, ctx, action, body) {
    const u = ctx.user;
    switch (action) {
        case 'profile': {
            const name = str(body.name, 80);
            if (name.length < 2) fail('VALIDATION', 'יש להזין שם', { field: 'name' });
            await env.DB.prepare('UPDATE v2_users SET name = ? WHERE id = ?').bind(name, u.id).run();
            return { ok: true };
        }
        case 'password': {
            if (u.password_hash && !(await verifyPassword(String(body.current || ''), u.password_hash))) {
                fail('VALIDATION', 'הסיסמה הנוכחית שגויה', { field: 'current' });
            }
            const pw = checkPassword(body.password);
            await env.DB.prepare('UPDATE v2_users SET password_hash = ? WHERE id = ?').bind(await hashPassword(pw), u.id).run();
            await env.DB.prepare("DELETE FROM v2_sessions WHERE user_id = ? AND kind = 'user' AND id != ?").bind(u.id, ctx.sessionId).run();
            await logEvent(env, { kind: 'auth', userId: u.id, message: 'הסיסמה שונתה' });
            return { ok: true };
        }
        // הוספת / החלפת מייל לחשבון (למשל חשבון שהועתק מהגרסה הישנה): שלב 1
        case 'email': {
            const email = str(body.email, 200).toLowerCase();
            if (!isEmail(email)) fail('VALIDATION', 'כתובת המייל אינה תקינה', { field: 'email' });
            if (await env.DB.prepare('SELECT id FROM v2_users WHERE email = ? AND id != ?').bind(email, u.id).first()) fail('CONFLICT', 'המייל כבר רשום לחשבון אחר', { field: 'email' });
            await rateLimit(env, `email:${u.id}`, 5, 3600000);
            await issueEmailCode(env, { email, purpose: 'email', name: u.name, userId: u.id, payload: { userId: u.id } });
            return { sent: true };
        }
        case 'email/verify': {
            const email = str(body.email, 200).toLowerCase();
            const payload = await consumeEmailCode(env, { email, purpose: 'email', code: body.code });
            if (payload.userId !== u.id) fail('VALIDATION', 'הקוד שגוי', { field: 'code' });
            if (await env.DB.prepare('SELECT id FROM v2_users WHERE email = ? AND id != ?').bind(email, u.id).first()) fail('CONFLICT', 'המייל כבר רשום לחשבון אחר');
            await env.DB.prepare('UPDATE v2_users SET email = ? WHERE id = ?').bind(email, u.id).run();
            return { ok: true, email };
        }
        case 'sessions': {
            const { results } = await env.DB.prepare(`SELECT id, ip, user_agent, created_at, last_seen_at FROM v2_sessions
                WHERE user_id = ? AND kind = 'user' AND expires_at > ? ORDER BY last_seen_at DESC LIMIT 30`).bind(u.id, now()).all();
            return { sessions: results.map((s) => ({ id: s.id.slice(0, 12), current: s.id === ctx.sessionId, ip: s.ip, userAgent: s.user_agent, createdAt: s.created_at, lastSeenAt: s.last_seen_at })) };
        }
        case 'sessions/revoke-others': {
            await env.DB.prepare("DELETE FROM v2_sessions WHERE user_id = ? AND kind = 'user' AND id != ?").bind(u.id, ctx.sessionId).run();
            return { ok: true };
        }
        case 'logins': {
            const { results } = await env.DB.prepare('SELECT method, ok, ip, user_agent, at FROM v2_logins WHERE user_id = ? ORDER BY id DESC LIMIT 50').bind(u.id).all();
            return { logins: results };
        }
    }
    fail('NOT_FOUND');
}
