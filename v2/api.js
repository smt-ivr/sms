// ==========================================
//  SMS v2 - כל הנתיבים של /sms/api/v2 (מלבד הכניסה, שנמצאת ב-auth.js)
// ==========================================
import {
    fail, now, str, isEmail, clientIp, randomHex, normalizePhone, isPhoneLike, senderKey, PERMANENT,
    splitList, parseIpRule, encryptSecret, decryptSecret, tokenHint, hashPassword,
} from './core.js';
import { logEvent, getState, setState, claimSlot, rateLimit } from './log.js';
import { ym, normIncoming, normOutgoing, msgKey } from './ym.js';
import { sendMail, testMail } from './mail.js';
import { publicUser, features, FEATURES } from './auth.js';
import { getMailKey, tempCodeMail, notifyConfirmMail, smsNotifyMail, resultPage } from '../mail.js';

const SITE = 'https://smti.uk';
const FETCH_LIMIT = 3000;

// ------------------------------------------
//  עזרים
// ------------------------------------------
const q = (env, sql, ...b) => env.DB.prepare(sql).bind(...b);
const all = async (env, sql, ...b) => (await q(env, sql, ...b).all()).results;
const first = (env, sql, ...b) => q(env, sql, ...b).first();
const run = (env, sql, ...b) => q(env, sql, ...b).run();
const bool = (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0);
const FEATURE_NAMES = { send: 'שליחת הודעות', delete: 'מחיקת הודעות', systems: 'ניהול מערכות', contacts: 'אנשי קשר', blocked: 'רשימה שחורה', alerts: 'התראות במייל', activity: 'יומן ופעילות', shares: 'קודי גישה' };
function need(ctx, f) { if (!features(ctx.user)[f]) fail('FORBIDDEN', `אין לך הרשאה ל${FEATURE_NAMES[f]}`); }
const showSender = (v) => (isPhoneLike(v) ? normalizePhone(v) : String(v ?? '').trim());

function validPhoneForSend(p) {
    const d = normalizePhone(p);
    if (!/^\d{9,12}$/.test(d)) fail('VALIDATION', `מספר טלפון לא תקין: ${String(p).slice(0, 30)}`, { field: 'phones' });
    return d;
}
function parsePhonesInput(v) {
    const list = Array.isArray(v) ? v : String(v || '').split(/[\n,;]+/);
    const out = [], seen = new Set();
    for (const raw of list) {
        const t = String(raw).trim();
        if (!t) continue;
        if (t.length > 30) fail('VALIDATION', `שולח לא תקין: ${t.slice(0, 30)}`, { field: 'phones' });
        const k = senderKey(t);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(isPhoneLike(t) ? normalizePhone(t) : t);
    }
    if (out.length > 200) fail('VALIDATION', 'אפשר להגביל לעד 200 שולחים', { field: 'phones' });
    return out;
}
function parseIps(v) {
    const list = splitList(String(v || '').replace(/\n/g, ','));
    for (const r of list) if (!parseIpRule(r)) fail('VALIDATION', `כתובת IP לא תקינה: ${r}`, { field: 'ips' });
    return list.join(',');
}
function parseExpiry(x) {
    if (!x || x.mode === 'permanent') return PERMANENT;
    if (x.mode === 'until') {
        const t = Number(x.until);
        if (!t || t <= now()) fail('VALIDATION', 'תאריך התפוגה חייב להיות בעתיד', { field: 'x-date' });
        return Math.min(t, PERMANENT);
    }
    const m = Number(x.minutes);
    if (!m || m < 1 || m > 60 * 24 * 365 * 20) fail('VALIDATION', 'משך התוקף לא תקין', { field: 'x-amount' });
    return now() + m * 60000;
}
function genShareCode(numeric) {
    const a = numeric ? '0123456789' : 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const r = crypto.getRandomValues(new Uint8Array(numeric ? 6 : 8));
    return Array.from(r, (n) => a[n % a.length]).join('');
}
async function codeTaken(env, code, exceptShareId = 0) {
    return !!(await first(env, 'SELECT id FROM v2_shares WHERE code = ? AND id != ?', code, exceptShareId))
        || !!(await first(env, 'SELECT id FROM v2_users WHERE legacy_code = ? COLLATE NOCASE', code));
}
async function pickCode(env, wanted, numeric, exceptId = 0) {
    if (wanted) {
        const c = str(wanted, 40);
        if (!/^[A-Za-z0-9_-]{4,40}$/.test(c)) fail('VALIDATION', 'הקוד יכול להכיל אותיות באנגלית, ספרות, - ו-_, באורך 4 עד 40', { field: 'code' });
        if (await codeTaken(env, c, exceptId)) fail('CONFLICT', 'הקוד כבר תפוס, בחרו קוד אחר', { field: 'code' });
        return c;
    }
    for (let i = 0; i < 10; i++) { const c = genShareCode(numeric); if (!(await codeTaken(env, c))) return c; }
    fail('INTERNAL_ERROR', 'לא הצלחנו להגריל קוד פנוי');
}

// ------------------------------------------
//  מערכות
// ------------------------------------------
async function ownSystem(env, ctx, id) {
    const s = await first(env, 'SELECT * FROM v2_systems WHERE id = ? AND user_id = ?', Number(id), ctx.user.id);
    if (!s) fail('NOT_FOUND', 'המערכת לא נמצאה');
    return s;
}
const sysOut = (s) => ({ id: s.id, name: s.name, tokenHint: s.token_hint, status: s.status, statusMsg: s.status_msg, lastCheckAt: s.last_check_at, shares: s.shares || 0 });

async function checkToken(env, s, token) {
    try {
        await ym('GetIncomingSms', token, { limit: 1 });
        await run(env, "UPDATE v2_systems SET status = 'ok', status_msg = '', last_check_at = ? WHERE id = ?", now(), s.id);
        return { ok: true };
    } catch (e) {
        await run(env, "UPDATE v2_systems SET status = 'error', status_msg = ?, last_check_at = ? WHERE id = ?", String(e.message).slice(0, 200), now(), s.id);
        return { ok: false, message: e.message, code: e.code };
    }
}

async function systemsApi(env, request, ctx, method, parts, body) {
    const u = ctx.user;
    if (!parts.length) {
        if (method === 'GET') {
            const rows = await all(env, `SELECT s.*, (SELECT COUNT(*) FROM v2_shares sh WHERE sh.system_id = s.id) AS shares
                FROM v2_systems s WHERE s.user_id = ? ORDER BY s.id`, u.id);
            return rows.map(sysOut);
        }
        if (method === 'POST') {
            need(ctx, 'systems');
            const name = str(body.name, 60), token = str(body.token, 300);
            if (!name) fail('VALIDATION', 'יש להזין שם למערכת', { field: 'name' });
            if (!token) fail('VALIDATION', 'יש להזין טוקן', { field: 'token' });
            const cnt = (await first(env, 'SELECT COUNT(*) AS n FROM v2_systems WHERE user_id = ?', u.id)).n;
            if (cnt >= u.max_systems) fail('LIMIT_REACHED', `הגעת למכסה של ${u.max_systems} מערכות`);
            try { await ym('GetIncomingSms', token, { limit: 1 }); }
            catch (e) { fail(e.code === 'UPSTREAM_REJECTED' ? 'VALIDATION' : e.code, e.code === 'UPSTREAM_REJECTED' ? 'הטוקן נדחה על ידי ימות המשיח: ' + e.message.replace(/^ימות המשיח: /, '') : e.message, { field: 'token' }); }
            const r = await run(env, `INSERT INTO v2_systems (user_id, name, token_enc, token_hint, status, last_check_at, created_at) VALUES (?, ?, ?, ?, 'ok', ?, ?)`,
                u.id, name, await encryptSecret(env, token), tokenHint(token), now(), now());
            await logEvent(env, { kind: 'system', userId: u.id, message: `חוברה מערכת: ${name}` });
            return sysOut(await first(env, 'SELECT * FROM v2_systems WHERE id = ?', r.meta.last_row_id));
        }
        fail('METHOD_NOT_ALLOWED');
    }
    const s = await ownSystem(env, ctx, parts[0]);
    const sub = parts[1] || '';
    const sid = s.id;

    if (!sub) need(ctx, 'systems');
    if (!sub) {
        if (method === 'PATCH') {
            const name = str(body.name, 60);
            if (!name) fail('VALIDATION', 'יש להזין שם למערכת', { field: 'name' });
            const token = str(body.token, 300);
            if (token) {
                try { await ym('GetIncomingSms', token, { limit: 1 }); }
                catch (e) { fail('VALIDATION', 'הטוקן נדחה: ' + e.message, { field: 'token' }); }
                await run(env, "UPDATE v2_systems SET name = ?, token_enc = ?, token_hint = ?, status = 'ok', status_msg = '', last_check_at = ? WHERE id = ?",
                    name, await encryptSecret(env, token), tokenHint(token), now(), sid);
            } else {
                await run(env, 'UPDATE v2_systems SET name = ? WHERE id = ?', name, sid);
            }
            return { ok: true };
        }
        if (method === 'DELETE') {
            await env.DB.batch([
                q(env, 'DELETE FROM v2_sessions WHERE share_id IN (SELECT id FROM v2_shares WHERE system_id = ?)', sid),
                q(env, 'DELETE FROM v2_shares WHERE system_id = ?', sid),
                q(env, 'DELETE FROM v2_alerts WHERE system_id = ?', sid),
                q(env, 'DELETE FROM v2_hidden WHERE system_id = ?', sid),
                q(env, 'DELETE FROM v2_blocked WHERE system_id = ?', sid),
                q(env, 'DELETE FROM v2_systems WHERE id = ?', sid),
            ]);
            await logEvent(env, { kind: 'system', userId: u.id, message: `הוסרה מערכת: ${s.name}` });
            return { ok: true };
        }
        fail('METHOD_NOT_ALLOWED');
    }
    if (sub === 'test') need(ctx, 'systems');
    if (sub === 'test') return checkToken(env, s, await decryptSecret(env, s.token_enc));
    if (sub === 'token') {
        if (u.mode !== 'direct') fail('DIRECT_MODE_ONLY');
        return { token: await decryptSecret(env, s.token_enc) };
    }
    if (sub === 'filters') return loadFilters(env, sid);
    if (sub === 'messages') {
        const token = await decryptSecret(env, s.token_enc);
        const data = await fetchAll(env, token, { userId: u.id, sysName: s.name });
        const f = await loadFilters(env, sid);
        return { ...applyFilters(data.messages, f), problems: data.problems, canSend: features(u).send };
    }
    if (sub === 'send') {
        if (method !== 'POST') fail('METHOD_NOT_ALLOWED');
        need(ctx, 'send');
        const token = await decryptSecret(env, s.token_enc);
        return sendSms(env, token, body, { userId: u.id });
    }
    if (sub === 'senders') {
        if (!features(u).shares && !features(u).blocked) fail('FORBIDDEN');
        const token = await decryptSecret(env, s.token_enc);
        const res = await ym('GetIncomingSms', token, { limit: FETCH_LIMIT });
        const map = new Map();
        for (const m of normIncoming(res.rows)) {
            if (!m.phone) continue;
            const k = senderKey(m.phone);
            const e = map.get(k) || { sender: showSender(m.phone), count: 0, last: '' };
            e.count++; if (m.time > e.last) e.last = m.time;
            map.set(k, e);
        }
        return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 500);
    }
    if (sub === 'hidden') {
        need(ctx, 'delete');
        if (method === 'GET') {
            const rows = await all(env, 'SELECT * FROM v2_hidden WHERE system_id = ? ORDER BY hidden_at DESC LIMIT 500', sid);
            return rows.map((h) => ({ kind: h.kind, key: h.key, upto: h.upto, preview: h.preview, hiddenAt: h.hidden_at }));
        }
        const kind = body.kind === 'conv' ? 'conv' : body.kind === 'msg' ? 'msg' : fail('VALIDATION', 'סוג לא תקין');
        const key = kind === 'conv' ? senderKey(body.key) : str(body.key, 40);
        if (!key) fail('VALIDATION', 'חסר מזהה');
        if (method === 'POST') {
            await run(env, `INSERT INTO v2_hidden (system_id, kind, key, hidden_at, upto, preview) VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(system_id, kind, key) DO UPDATE SET hidden_at = excluded.hidden_at, upto = excluded.upto, preview = excluded.preview`,
                sid, kind, key, now(), str(body.upto, 30), str(body.preview, 120));
            return { ok: true };
        }
        if (method === 'DELETE') { await run(env, 'DELETE FROM v2_hidden WHERE system_id = ? AND kind = ? AND key = ?', sid, kind, key); return { ok: true }; }
        fail('METHOD_NOT_ALLOWED');
    }
    if (sub === 'blocked') {
        need(ctx, 'blocked');
        if (method === 'GET') {
            const rows = await all(env, 'SELECT * FROM v2_blocked WHERE system_id = ? ORDER BY created_at DESC', sid);
            return rows.map((b) => ({ key: b.key, sender: b.sender, note: b.note, createdAt: b.created_at }));
        }
        if (method === 'POST') {
            const sender = str(body.sender, 30);
            if (!sender) fail('VALIDATION', 'יש להזין מספר או שם שולח', { field: 'sender' });
            const key = senderKey(sender);
            if (await first(env, 'SELECT key FROM v2_blocked WHERE system_id = ? AND key = ?', sid, key)) fail('CONFLICT', 'השולח כבר ברשימה השחורה', { field: 'sender' });
            await run(env, 'INSERT INTO v2_blocked (system_id, key, sender, note, created_at) VALUES (?, ?, ?, ?, ?)', sid, key, showSender(sender), str(body.note, 100), now());
            return { ok: true };
        }
        if (method === 'DELETE') {
            await run(env, 'DELETE FROM v2_blocked WHERE system_id = ? AND key = ?', sid, decodeURIComponent(parts[2] || ''));
            return { ok: true };
        }
        fail('METHOD_NOT_ALLOWED');
    }
    fail('NOT_FOUND');
}

// ------------------------------------------
//  הודעות
// ------------------------------------------
async function fetchAll(env, token, { userId, sysName, incoming = true, outgoing = true }) {
    const [a, b] = await Promise.allSettled([
        incoming ? ym('GetIncomingSms', token, { limit: FETCH_LIMIT }) : Promise.resolve({ rows: [] }),
        outgoing ? ym('GetSmsOutLog', token, { limit: FETCH_LIMIT }) : Promise.resolve({ rows: [] }),
    ]);
    if (a.status === 'rejected' && b.status === 'rejected') {
        await logEvent(env, { level: 'warn', kind: 'ym', userId, message: `טעינת הודעות נכשלה (${sysName}): ${a.reason.message}` });
        throw a.reason;
    }
    const problems = [];
    if (a.status === 'rejected') problems.push({ part: 'incoming', code: a.reason.code, message: a.reason.message });
    if (b.status === 'rejected') problems.push({ part: 'outgoing', code: b.reason.code, message: b.reason.message });
    if (problems.length) await logEvent(env, { level: 'warn', kind: 'ym', userId, message: `חלק מההודעות לא נטענו (${sysName}): ${problems[0].message}` });
    const messages = [...(a.value ? normIncoming(a.value.rows) : []), ...(b.value ? normOutgoing(b.value.rows) : [])]
        .filter((m) => m.phone).map((m) => ({ ...m, id: msgKey(m) }));
    return { messages, problems };
}
async function loadFilters(env, sid) {
    const [h, b] = await env.DB.batch([
        q(env, 'SELECT kind, key, upto FROM v2_hidden WHERE system_id = ?', sid),
        q(env, 'SELECT key, sender FROM v2_blocked WHERE system_id = ?', sid),
    ]);
    return { hidden: h.results, blocked: b.results };
}
function applyFilters(msgs, f, { hide = true } = {}) {
    const blocked = new Set(f.blocked.map((b) => b.key));
    const hidMsg = new Set(f.hidden.filter((h) => h.kind === 'msg').map((h) => h.key));
    const hidConv = new Map(f.hidden.filter((h) => h.kind === 'conv').map((h) => [h.key, h.upto]));
    let nb = 0, nh = 0;
    const messages = msgs.filter((m) => {
        const k = senderKey(m.phone);
        if (blocked.has(k)) { nb++; return false; }
        if (hide && (hidMsg.has(m.id) || (hidConv.has(k) && m.time <= hidConv.get(k)))) { nh++; return false; }
        return true;
    });
    return { messages, counts: { blocked: nb, hidden: nh } };
}
async function sendSms(env, token, body, { userId, allowedKeys = null }) {
    const message = String(body.message ?? '').trim();
    if (!message) fail('VALIDATION', 'יש לכתוב הודעה', { field: 'message' });
    if (message.length > 1000) fail('VALIDATION', 'ההודעה ארוכה מדי (עד 1000 תווים)', { field: 'message' });
    const raw = Array.isArray(body.phones) ? body.phones : String(body.phones || '').split(/[,;:\s]+/);
    const phones = [...new Set(raw.map((p) => String(p).trim()).filter(Boolean).map(validPhoneForSend))];
    if (!phones.length) fail('VALIDATION', 'יש להזין מספר', { field: 'phones' });
    if (phones.length > 100) fail('VALIDATION', 'אפשר לשלוח לעד 100 נמענים בבת אחת', { field: 'phones' });
    if (allowedKeys && allowedKeys.length) {
        const bad = phones.find((p) => !allowedKeys.includes(senderKey(p)));
        if (bad) fail('PHONE_NOT_ALLOWED', `אין הרשאה לשלוח למספר ${bad}`, { field: 'phones' });
    }
    await rateLimit(env, `send:${userId || 'share'}`, 60, 60000);
    try {
        const r = await ym('SendSms', token, { phones: phones.join(':'), message });
        return { sent: phones.length, phones, sendCount: r.sendCount ?? null };
    } catch (e) {
        await logEvent(env, { level: 'error', kind: 'ym', userId, message: `שליחת SMS נכשלה: ${e.message}`, detail: { phones: phones.slice(0, 10) } });
        throw e;
    }
}

// ------------------------------------------
//  כניסה עם קוד גישה
// ------------------------------------------
function shareMe(sh) {
    return {
        id: sh.id, code: sh.code, label: sh.label, system: sh.system_name, phones: sh.phoneList, restricted: sh.phoneList.length > 0,
        permanent: sh.expires_at >= PERMANENT, expiresAt: sh.expires_at, owner: sh.owner_name,
        permissions: { in: !!sh.can_in, out: !!sh.can_out, send: !!sh.can_send },
    };
}
async function shareApi(env, request, ctx, method, parts, body) {
    const sh = ctx.share;
    const token = await decryptSecret(env, sh.token_enc);
    const logAct = (action, ok, code = '') => run(env, 'INSERT INTO v2_share_log (share_id, action, ok, error_code, ip, at) VALUES (?, ?, ?, ?, ?, ?)', sh.id, action, ok ? 1 : 0, code, clientIp(request), now());
    if (parts[0] === 'messages') {
        if (!sh.can_in && !sh.can_out) fail('PERMISSION_DENIED');
        const data = await fetchAll(env, token, { userId: sh.user_id, sysName: sh.system_name, incoming: !!sh.can_in, outgoing: !!sh.can_out });
        const f = await loadFilters(env, sh.system_id);
        let { messages } = applyFilters(data.messages, f, { hide: false });
        if (sh.keys.length) messages = messages.filter((m) => sh.keys.includes(senderKey(m.phone)));
        return { messages, counts: {}, problems: data.problems, canSend: !!sh.can_send };
    }
    if (parts[0] === 'send' && method === 'POST') {
        if (!sh.can_send) { await logAct('send', false, 'PERMISSION_DENIED'); fail('PERMISSION_DENIED', 'לקוד זה אין הרשאת שליחה'); }
        try { const r = await sendSms(env, token, body, { userId: null, allowedKeys: sh.keys }); await logAct('send', true); return r; }
        catch (e) { await logAct('send', false, e.code || ''); throw e; }
    }
    fail('NOT_FOUND');
}

// ------------------------------------------
//  קודי גישה (ניהול)
// ------------------------------------------
async function shareOut(env, rows) {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const stats = await all(env, `SELECT share_id, COUNT(*) AS sent, SUM(CASE WHEN opened_at IS NOT NULL THEN 1 ELSE 0 END) AS opened,
        SUM(CASE WHEN clicked_at IS NOT NULL THEN 1 ELSE 0 END) AS clicked FROM v2_mail_log WHERE share_id IN (${ids.map(() => '?').join(',')}) GROUP BY share_id`, ...ids);
    const by = new Map(stats.map((s) => [s.share_id, s]));
    return rows.map((s) => ({
        id: s.id, code: s.code, label: s.label, systemId: s.system_id, systemName: s.system_name,
        phones: String(s.phones || '').split(',').map((x) => x.trim()).filter(Boolean),
        canIn: !!s.can_in, canOut: !!s.can_out, canSend: !!s.can_send, ips: s.ips, lockFirstIp: !!s.lock_first_ip,
        isActive: !!s.is_active, expiresAt: s.expires_at, uses: s.uses, lastUsedAt: s.last_used_at, createdAt: s.created_at,
        mail: { sent: by.get(s.id)?.sent || 0, opened: by.get(s.id)?.opened || 0, clicked: by.get(s.id)?.clicked || 0 },
    }));
}
function scopeFields(body) {
    const canIn = bool(body.canIn), canOut = bool(body.canOut), canSend = bool(body.canSend);
    if (!canIn && !canOut && !canSend) fail('VALIDATION', 'יש לבחור לפחות הרשאה אחת');
    return { label: str(body.label, 100), phones: parsePhonesInput(body.phones).join(','), canIn, canOut, canSend, ips: parseIps(body.ips), lock: bool(body.lockFirstIp) };
}
async function sharesApi(env, request, ctx, method, parts, body, url) {
    const u = ctx.user;
    if (!u.can_share) fail('FORBIDDEN', 'לחשבון זה אין הרשאה ליצור קודי גישה');
    const sel = `SELECT sh.*, s.name AS system_name FROM v2_shares sh JOIN v2_systems s ON s.id = sh.system_id WHERE sh.user_id = ?`;
    if (!parts.length) {
        if (method === 'GET') return shareOut(env, await all(env, sel + ' ORDER BY sh.id DESC', u.id));
        if (method === 'POST') {
            const s = await ownSystem(env, ctx, body.systemId);
            const f = scopeFields(body);
            const code = await pickCode(env, body.code, false);
            const r = await run(env, `INSERT INTO v2_shares (user_id, system_id, code, label, phones, can_in, can_out, can_send, ips, lock_first_ip, expires_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, u.id, s.id, code, f.label, f.phones, f.canIn, f.canOut, f.canSend, f.ips, f.lock, parseExpiry(body.expiry), now());
            return (await shareOut(env, await all(env, sel + ' AND sh.id = ?', u.id, r.meta.last_row_id)))[0];
        }
        fail('METHOD_NOT_ALLOWED');
    }
    const row = await first(env, sel + ' AND sh.id = ?', u.id, Number(parts[0]));
    if (!row) fail('NOT_FOUND', 'הקוד לא נמצא');
    const kick = () => run(env, 'DELETE FROM v2_sessions WHERE share_id = ?', row.id);
    if (!parts[1]) {
        if (method === 'DELETE') { await kick(); await run(env, 'DELETE FROM v2_shares WHERE id = ?', row.id); return { ok: true }; }
        if (method !== 'PATCH') fail('METHOD_NOT_ALLOWED');
        switch (body.action) {
            case 'toggle': await run(env, 'UPDATE v2_shares SET is_active = 1 - is_active WHERE id = ?', row.id); if (row.is_active) await kick(); break;
            case 'expiry': await run(env, 'UPDATE v2_shares SET expires_at = ? WHERE id = ?', parseExpiry(body.expiry), row.id); break;
            case 'rename': {
                const code = await pickCode(env, body.code, bool(body.numeric), row.id);
                await run(env, 'UPDATE v2_shares SET code = ? WHERE id = ?', code, row.id);
                await kick();
                break;
            }
            case 'scope': {
                const f = scopeFields(body);
                await run(env, 'UPDATE v2_shares SET label = ?, phones = ?, can_in = ?, can_out = ?, can_send = ?, ips = ?, lock_first_ip = ? WHERE id = ?',
                    f.label, f.phones, f.canIn, f.canOut, f.canSend, f.ips, f.lock, row.id);
                break;
            }
            default: fail('VALIDATION', 'פעולה לא מוכרת');
        }
        return (await shareOut(env, await all(env, sel + ' AND sh.id = ?', u.id, row.id)))[0];
    }
    if (parts[1] === 'emails') {
        const rows = await all(env, 'SELECT * FROM v2_mail_log WHERE share_id = ? ORDER BY id DESC LIMIT 50', row.id);
        return rows.map((m) => ({ to: m.to_email, name: m.recipient_name, code: m.sent_code, sentAt: m.sent_at, openedAt: m.opened_at, opens: m.open_count, clickedAt: m.clicked_at, clicks: m.click_count }));
    }
    if (parts[1] === 'email' && method === 'POST') {
        const to = str(body.to, 200).toLowerCase();
        if (!body.preview && !isEmail(to)) fail('VALIDATION', 'כתובת המייל אינה תקינה', { field: 'to' });
        const track = body.preview ? null : randomHex(16);
        const name = str(body.name, 60);
        const mail = tempCodeMail({
            code: row.code,
            link: `${SITE}/sms/v2/?code=${encodeURIComponent(row.code)}`,
            clickUrl: track ? `${SITE}/sms/v2/t/c/${track}` : null,
            pixelUrl: track ? `${SITE}/sms/v2/t/o/${track}.gif` : null,
            recipientName: name, senderName: u.name, message: str(body.message, 1000),
            phones: String(row.phones || '').split(',').filter(Boolean),
            permissions: { incoming: !!row.can_in, outgoing: !!row.can_out, send: !!row.can_send },
            expiresAt: row.expires_at,
        });
        if (body.preview) return { subject: mail.subject, html: mail.html };
        if (!row.is_active || now() > row.expires_at) fail('SHARE_DISABLED', 'הקוד מושבת או שפג תוקפו. הפעילו או האריכו אותו לפני השליחה');
        await rateLimit(env, `sharemail:${u.id}`, 30, 3600000);
        const sent = await sendMail(env, { to, ...mail, fromName: `${u.name} · S.M.T`, userId: u.id, what: `מייל עם קוד הגישה ${row.code}` });
        if (!sent.ok) fail(sent.code, sent.error);
        await run(env, `INSERT INTO v2_mail_log (user_id, share_id, to_email, sent_code, recipient_name, token, resend_id, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            u.id, row.id, to, row.code, name, track, sent.id || '', now());
        return { sent: true };
    }
    fail('NOT_FOUND');
}

// ------------------------------------------
//  אנשי קשר
// ------------------------------------------
async function contactsApi(env, ctx, method, parts, body) {
    const u = ctx.user;
    if (method === 'GET') {
        const rows = await all(env, 'SELECT * FROM v2_contacts WHERE user_id = ? ORDER BY name', u.id);
        return rows.map((c) => ({ key: c.key, phone: c.phone, name: c.name, notes: c.notes }));
    }
    if (method === 'PUT') {
        const phone = str(body.phone, 30), name = str(body.name, 60);
        if (!name) fail('VALIDATION', 'יש להזין שם', { field: 'name' });
        if (!phone) fail('VALIDATION', 'יש להזין מספר', { field: 'phone' });
        const cnt = (await first(env, 'SELECT COUNT(*) AS n FROM v2_contacts WHERE user_id = ?', u.id)).n;
        if (cnt >= 5000) fail('LIMIT_REACHED', 'הגעת למכסה של 5000 אנשי קשר');
        await run(env, `INSERT INTO v2_contacts (user_id, key, phone, name, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id, key) DO UPDATE SET name = excluded.name, notes = excluded.notes`,
            u.id, senderKey(phone), showSender(phone), name, str(body.notes, 200), now());
        return { ok: true };
    }
    if (method === 'DELETE') { await run(env, 'DELETE FROM v2_contacts WHERE user_id = ? AND key = ?', u.id, decodeURIComponent(parts[0] || '')); return { ok: true }; }
    fail('METHOD_NOT_ALLOWED');
}

// ------------------------------------------
//  התראות במייל
// ------------------------------------------
async function sendAlertConfirm(env, a, systemName, ownerName, userId) {
    const mail = notifyConfirmMail({ systemName, confirmUrl: `${SITE}/sms/v2/n/confirm/${a.confirm_token}`, ownerName });
    const sent = await sendMail(env, { to: a.email, ...mail, fromName: 'S.M.T התראות', userId, what: 'מייל אישור התראות' });
    if (!sent.ok) fail(sent.code, sent.error);
}
async function alertsApi(env, ctx, method, parts, body) {
    const u = ctx.user;
    const sel = 'SELECT a.*, s.name AS system_name FROM v2_alerts a JOIN v2_systems s ON s.id = a.system_id WHERE a.user_id = ?';
    const out = (a) => ({ id: a.id, systemId: a.system_id, systemName: a.system_name, email: a.email, status: a.status, sentCount: a.sent_count, lastSentAt: a.last_sent_at, lastCheckedAt: a.last_checked_at, lastError: a.last_error, createdAt: a.created_at });
    if (!parts.length) {
        if (method === 'GET') return (await all(env, sel + ' ORDER BY a.id DESC', u.id)).map(out);
        if (method === 'POST') {
            const s = await ownSystem(env, ctx, body.systemId);
            const email = str(body.email, 200).toLowerCase();
            if (!isEmail(email)) fail('VALIDATION', 'כתובת המייל אינה תקינה', { field: 'email' });
            if (await first(env, 'SELECT id FROM v2_alerts WHERE system_id = ? AND email = ?', s.id, email)) fail('CONFLICT', 'כבר קיימת התראה למייל הזה במערכת הזו', { field: 'email' });
            if ((await first(env, 'SELECT COUNT(*) AS n FROM v2_alerts WHERE user_id = ?', u.id)).n >= 20) fail('LIMIT_REACHED', 'אפשר עד 20 התראות');
            await rateLimit(env, `alertmail:${u.id}`, 10, 3600000);
            const a = { email, confirm_token: randomHex(16), unsub_token: randomHex(16) };
            await sendAlertConfirm(env, a, s.name, u.name, u.id);
            await run(env, 'INSERT INTO v2_alerts (user_id, system_id, email, status, confirm_token, unsub_token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                u.id, s.id, email, 'pending', a.confirm_token, a.unsub_token, now());
            return { ok: true };
        }
        fail('METHOD_NOT_ALLOWED');
    }
    const a = await first(env, sel + ' AND a.id = ?', u.id, Number(parts[0]));
    if (!a) fail('NOT_FOUND', 'ההתראה לא נמצאה');
    if (method === 'DELETE') { await run(env, 'DELETE FROM v2_alerts WHERE id = ?', a.id); return { ok: true }; }
    if (method !== 'PATCH') fail('METHOD_NOT_ALLOWED');
    if (body.action === 'pause' && a.status === 'active') await run(env, "UPDATE v2_alerts SET status = 'paused' WHERE id = ?", a.id);
    else if (body.action === 'resume' && a.status === 'paused') await run(env, "UPDATE v2_alerts SET status = 'active', last_seen = NULL, last_keys = '[]', last_error = '' WHERE id = ?", a.id);
    else if (body.action === 'resend' && a.status === 'pending') { await rateLimit(env, `alertmail:${u.id}`, 10, 3600000); await sendAlertConfirm(env, a, a.system_name, u.name, u.id); }
    else fail('VALIDATION', 'הפעולה לא מתאימה למצב ההתראה');
    return out(await first(env, sel + ' AND a.id = ?', u.id, a.id));
}

// הבדיקה עצמה: רצה כל דקה (מתזמן השרת / קריאה חיצונית / תנועה באתר)
export async function runAlerts(env, { force = false, by = 'cron' } = {}) {
    if (!(await claimSlot(env, 'alerts_lock', force ? 15000 : 50000))) return { skipped: true };
    const started = now();
    const subs = await all(env, `SELECT a.*, s.name AS system_name, s.token_enc FROM v2_alerts a
        JOIN v2_systems s ON s.id = a.system_id JOIN v2_users u ON u.id = a.user_id
        WHERE a.status = 'active' AND u.status = 'active'`);
    let sent = 0, errors = 0;
    const bySys = new Map();
    for (const a of subs) { if (!bySys.has(a.system_id)) bySys.set(a.system_id, []); bySys.get(a.system_id).push(a); }
    for (const [sid, list] of bySys) {
        let rows;
        try {
            const token = await decryptSecret(env, list[0].token_enc);
            rows = normIncoming((await ym('GetIncomingSms', token, { limit: 100 })).rows).filter((m) => m.time);
        } catch (e) {
            errors++;
            for (const a of list) await run(env, 'UPDATE v2_alerts SET last_checked_at = ?, last_error = ? WHERE id = ?', now(), String(e.message).slice(0, 300), a.id);
            await logEvent(env, { level: 'error', kind: 'alerts', userId: list[0].user_id, message: `בדיקת התראות נכשלה (${list[0].system_name}): ${e.message}`, detail: { code: e.code } });
            continue;
        }
        const blocked = new Set((await all(env, 'SELECT key FROM v2_blocked WHERE system_id = ?', sid)).map((b) => b.key));
        const maxDate = rows.reduce((m, r) => (r.time > m ? r.time : m), '');
        const keysAtMax = rows.filter((r) => r.time === maxDate).map(msgKey);
        for (const a of list) {
            const seenKeys = JSON.parse(a.last_keys || '[]');
            let fresh = [];
            if (a.last_seen) {
                const seen = new Set(seenKeys);
                fresh = rows.filter((r) => (r.time > a.last_seen || (r.time === a.last_seen && !seen.has(msgKey(r)))) && !blocked.has(senderKey(r.phone)))
                    .sort((x, y) => (x.time < y.time ? -1 : 1));
            }
            let error = '';
            if (fresh.length) {
                const unsubUrl = `${SITE}/sms/v2/n/unsub/${a.unsub_token}`;
                const groups = fresh.length <= 5 ? fresh.map((r) => [r]) : [fresh.slice(-50)];
                for (const g of groups) {
                    const mail = smsNotifyMail({ systemName: a.system_name, messages: g.map((r) => ({ source: showSender(r.phone), message: r.text, receive_date: r.time })), openUrl: `${SITE}/sms/v2/`, unsubUrl });
                    const r = await sendMail(env, { to: a.email, ...mail, fromName: 'S.M.T התראות', userId: a.user_id, what: `התראה על ${g.length > 1 ? g.length + ' הודעות' : 'הודעה מ-' + showSender(g[0].phone)}` });
                    if (r.ok) sent++; else { error = r.error; errors++; }
                }
            }
            const newSeen = maxDate && (!a.last_seen || maxDate >= a.last_seen) ? maxDate : a.last_seen;
            const newKeys = newSeen === maxDate ? (newSeen === a.last_seen ? [...new Set([...seenKeys, ...keysAtMax])] : keysAtMax) : seenKeys;
            await run(env, `UPDATE v2_alerts SET last_seen = ?, last_keys = ?, last_checked_at = ?, last_error = ?, sent_count = sent_count + ?,
                last_sent_at = CASE WHEN ? > 0 THEN ? ELSE last_sent_at END WHERE id = ?`,
                newSeen || '0', JSON.stringify(newKeys.slice(-200)), now(), error.slice(0, 300), fresh.length, fresh.length, now(), a.id);
        }
    }
    const result = { at: now(), checked: subs.length, sent, errors, ms: now() - started, by };
    await setState(env, 'alerts_last_run', result);
    return result;
}

// קישורי אישור / הפסקה מהמייל
export async function handleAlertLinks(env, path) {
    const m = path.match(/^\/sms\/v2\/n\/(confirm|unsub)\/([a-f0-9]{32})$/);
    if (!m) return null;
    const html = (t, x, ok) => new Response(resultPage(t, x, ok), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    const col = m[1] === 'confirm' ? 'confirm_token' : 'unsub_token';
    const a = await first(env, `SELECT * FROM v2_alerts WHERE ${col} = ?`, m[2]);
    if (!a) return html('הקישור לא תקף', 'ייתכן שההתראה נמחקה.', false);
    if (m[1] === 'confirm') {
        if (a.status === 'pending') {
            await run(env, "UPDATE v2_alerts SET status = 'active', confirmed_at = ?, last_seen = NULL, last_keys = '[]' WHERE id = ?", now(), a.id);
            await logEvent(env, { kind: 'alerts', userId: a.user_id, message: `אושרו התראות במייל אל ${a.email}` });
        }
        return html('ההתראות אושרו', 'מעכשיו יישלח מייל על כל הודעת SMS חדשה שמגיעה.', true);
    }
    await run(env, "UPDATE v2_alerts SET status = 'paused' WHERE id = ?", a.id);
    await logEvent(env, { kind: 'alerts', userId: a.user_id, message: `ההתראות אל ${a.email} הופסקו מהקישור במייל` });
    return html('ההתראות הופסקו', 'לא יישלחו יותר מיילים על הודעות חדשות. אפשר לחדש מתוך המערכת.', true);
}

// מעקב פתיחה / לחיצה במיילי קודי גישה
const GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), (c) => c.charCodeAt(0));
export async function handleTracking(env, path) {
    const m = path.match(/^\/sms\/v2\/t\/(o|c)\/([a-f0-9]{32})(\.gif)?$/);
    if (!m) return null;
    const t = now();
    if (m[1] === 'o') {
        await run(env, 'UPDATE v2_mail_log SET open_count = open_count + 1, opened_at = COALESCE(opened_at, ?), last_opened_at = ? WHERE token = ?', t, t, m[2]).catch(() => {});
        return new Response(GIF, { headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, max-age=0' } });
    }
    const row = await first(env, 'SELECT ml.sent_code, sh.code FROM v2_mail_log ml LEFT JOIN v2_shares sh ON sh.id = ml.share_id WHERE ml.token = ?', m[2]);
    if (row) await run(env, 'UPDATE v2_mail_log SET click_count = click_count + 1, clicked_at = COALESCE(clicked_at, ?), last_clicked_at = ?, opened_at = COALESCE(opened_at, ?) WHERE token = ?', t, t, t, m[2]);
    const code = row ? row.code || row.sent_code : '';
    return Response.redirect(`${SITE}/sms/v2/${code ? '?code=' + encodeURIComponent(code) : ''}`, 302);
}

// ------------------------------------------
//  יומן ומצב
// ------------------------------------------
async function health(env, userId) {
    const day = now() - 864e5;
    const scope = userId ? ' AND user_id = ?' : '';
    const b = userId ? [userId] : [];
    let configured = false;
    try { configured = !!(await getMailKey(env)); } catch (e) { configured = false; }
    const [sent, lastOk, lastErr, errs, active] = await env.DB.batch([
        q(env, `SELECT COUNT(*) AS n FROM v2_events WHERE kind = 'mail' AND level = 'info' AND at > ?${scope}`, day, ...b),
        q(env, `SELECT at, message FROM v2_events WHERE kind = 'mail' AND level = 'info'${scope} ORDER BY id DESC LIMIT 1`, ...b),
        q(env, `SELECT at, message FROM v2_events WHERE kind = 'mail' AND level = 'error'${scope} ORDER BY id DESC LIMIT 1`, ...b),
        q(env, `SELECT COUNT(*) AS n FROM v2_events WHERE level = 'error' AND at > ?${scope}`, day, ...b),
        q(env, `SELECT COUNT(*) AS n FROM v2_alerts WHERE status = 'active'${scope}`, ...b),
    ]);
    const lr = await getState(env, 'alerts_last_run');
    const lastRun = lr ? JSON.parse(lr.value) : null;
    return {
        mail: { configured, sent24h: sent.results[0].n, lastOk: lastOk.results[0] || null, lastError: lastErr.results[0] || null },
        alerts: { active: active.results[0].n, running: !!(lastRun && now() - lastRun.at < 3 * 60000), lastRun },
        errors24h: errs.results[0].n,
    };
}
async function events(env, userId, url) {
    const level = url.searchParams.get('level') || '', kind = url.searchParams.get('kind') || '';
    const before = Number(url.searchParams.get('before')) || 0;
    const w = [], b = [];
    if (userId) { w.push('e.user_id = ?'); b.push(userId); }
    if (['info', 'warn', 'error'].includes(level)) { w.push('e.level = ?'); b.push(level); }
    if (kind) { w.push('e.kind = ?'); b.push(kind.slice(0, 20)); }
    if (before) { w.push('e.id < ?'); b.push(before); }
    const rows = await all(env, `SELECT e.*, u.name AS owner_name FROM v2_events e LEFT JOIN v2_users u ON u.id = e.user_id
        ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY e.id DESC LIMIT 100`, ...b);
    return rows.map((e) => ({ id: e.id, at: e.at, level: e.level, kind: e.kind, message: e.message, detail: e.detail, ownerName: userId ? undefined : e.owner_name }));
}
async function cronUrl(env) {
    let s = await getState(env, 'cron_key');
    if (!s) { await setState(env, 'cron_key', randomHex(24)); s = await getState(env, 'cron_key'); }
    return `${SITE}/sms/api/v2/cron/${s.value}`;
}
export async function cronKeyOk(env, key) {
    const s = await getState(env, 'cron_key');
    return !!(s && s.value && key && s.value.length === key.length && s.value === key);
}
async function mailTest(env, body, userId, who) {
    const to = str(body.to, 200).toLowerCase();
    if (!isEmail(to)) fail('VALIDATION', 'כתובת המייל אינה תקינה', { field: 'to' });
    await rateLimit(env, `testmail:${userId || 'admin'}`, 10, 3600000);
    const r = await sendMail(env, { to, ...testMail({ who }), userId, what: 'מייל בדיקה' });
    if (!r.ok) fail(r.code, r.error);
    return { sent: true, id: r.id };
}

// ------------------------------------------
//  ניהול הרשת
// ------------------------------------------
const adminUserOut = (u) => ({
    id: u.id, name: u.name, email: u.email, mode: u.mode, status: u.status, role: u.role, maxSystems: u.max_systems, canShare: !!u.can_share,
    legacyCode: u.legacy_code || '', legacy: !!u.legacy_id, notes: u.notes, createdAt: u.created_at, lastLoginAt: u.last_login_at, lastIp: u.last_ip,
    systems: u.systems || 0, shares: u.shares || 0, hasPassword: !!u.password_hash, features: features(u),
});
async function userFields(env, body, id = 0) {
    const name = str(body.name, 80);
    if (name.length < 2) fail('VALIDATION', 'יש להזין שם', { field: 'name' });
    const email = str(body.email, 200).toLowerCase() || null;
    if (email && !isEmail(email)) fail('VALIDATION', 'כתובת המייל אינה תקינה', { field: 'email' });
    if (email && await first(env, 'SELECT id FROM v2_users WHERE email = ? AND id != ?', email, id)) fail('CONFLICT', 'המייל כבר רשום לחשבון אחר', { field: 'email' });
    const code = str(body.legacyCode, 40) || null;
    if (code) {
        if (!/^[A-Za-z0-9_-]{4,40}$/.test(code)) fail('VALIDATION', 'קוד אישי: אותיות באנגלית וספרות, 4 עד 40 תווים', { field: 'legacyCode' });
        if (await first(env, 'SELECT id FROM v2_users WHERE legacy_code = ? COLLATE NOCASE AND id != ?', code, id) || await first(env, 'SELECT id FROM v2_shares WHERE code = ?', code)) fail('CONFLICT', 'הקוד כבר תפוס', { field: 'legacyCode' });
    }
    const max = Number(body.maxSystems);
    if (!Number.isInteger(max) || max < 0 || max > 1000) fail('VALIDATION', 'מכסה לא תקינה', { field: 'maxSystems' });
    return {
        name, email, code, max, mode: body.mode === 'direct' ? 'direct' : 'proxy', status: body.status === 'blocked' ? 'blocked' : 'active',
        canShare: bool(body.canShare), notes: str(body.notes, 300),
        denied: FEATURES.filter((k) => body.features && body.features[k] === false).join(','),
    };
}
async function adminApi(env, request, method, parts, body, url) {
    const [what, id] = parts;
    if (what === 'users') {
        const sel = `SELECT u.*, (SELECT COUNT(*) FROM v2_systems s WHERE s.user_id = u.id) AS systems, (SELECT COUNT(*) FROM v2_shares sh WHERE sh.user_id = u.id) AS shares FROM v2_users u`;
        if (!id) {
            if (method === 'GET') return (await all(env, sel + ' ORDER BY u.id')).map(adminUserOut);
            if (method === 'POST') {
                const f = await userFields(env, body);
                const pw = String(body.password || '');
                if (pw && pw.length < 8) fail('VALIDATION', 'הסיסמה חייבת להכיל לפחות 8 תווים', { field: 'password' });
                await run(env, `INSERT INTO v2_users (email, name, password_hash, status, mode, max_systems, can_share, legacy_code, notes, denied, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    f.email, f.name, pw ? await hashPassword(pw) : null, f.status, f.mode, f.max, f.canShare, f.code, f.notes, f.denied, now());
                await logEvent(env, { kind: 'auth', message: `מנהל יצר משתמש: ${f.name}` });
                return { ok: true };
            }
            fail('METHOD_NOT_ALLOWED');
        }
        const u = await first(env, 'SELECT * FROM v2_users WHERE id = ?', Number(id));
        if (!u) fail('NOT_FOUND', 'המשתמש לא נמצא');
        if (method === 'PATCH') {
            const f = await userFields(env, body, u.id);
            await run(env, 'UPDATE v2_users SET name = ?, email = ?, status = ?, mode = ?, max_systems = ?, can_share = ?, legacy_code = ?, notes = ?, denied = ? WHERE id = ?',
                f.name, f.email, f.status, f.mode, f.max, f.canShare, f.code, f.notes, f.denied, u.id);
            if (f.status === 'blocked' && u.status !== 'blocked') await run(env, 'DELETE FROM v2_sessions WHERE user_id = ?', u.id);
            if (u.mode !== f.mode) await logEvent(env, { kind: 'auth', userId: u.id, message: `מצב העבודה שונה ל-${f.mode === 'direct' ? 'ישיר מול ימות המשיח' : 'דרך השרת'}` });
            return { ok: true };
        }
        if (method === 'DELETE') {
            await env.DB.batch([
                q(env, 'DELETE FROM v2_sessions WHERE user_id = ? OR share_id IN (SELECT id FROM v2_shares WHERE user_id = ?)', u.id, u.id),
                q(env, 'DELETE FROM v2_hidden WHERE system_id IN (SELECT id FROM v2_systems WHERE user_id = ?)', u.id),
                q(env, 'DELETE FROM v2_blocked WHERE system_id IN (SELECT id FROM v2_systems WHERE user_id = ?)', u.id),
                q(env, 'DELETE FROM v2_shares WHERE user_id = ?', u.id),
                q(env, 'DELETE FROM v2_alerts WHERE user_id = ?', u.id),
                q(env, 'DELETE FROM v2_contacts WHERE user_id = ?', u.id),
                q(env, 'DELETE FROM v2_systems WHERE user_id = ?', u.id),
                q(env, 'DELETE FROM v2_users WHERE id = ?', u.id),
            ]);
            await logEvent(env, { kind: 'auth', message: `מנהל מחק משתמש: ${u.name}` });
            return { ok: true };
        }
        fail('METHOD_NOT_ALLOWED');
    }
    if (what === 'events') return events(env, null, url);
    if (what === 'health') {
        const s = await getState(env, 'default_max_systems');
        return { ...(await health(env, null)), settings: { defaultMaxSystems: Number(s && s.value) || 5 }, cronUrl: await cronUrl(env) };
    }
    if (what === 'settings' && method === 'PUT') {
        const n = Number(body.defaultMaxSystems);
        if (!Number.isInteger(n) || n < 0 || n > 1000) fail('VALIDATION', 'מכסה לא תקינה', { field: 'defaultMaxSystems' });
        await setState(env, 'default_max_systems', String(n));
        return { defaultMaxSystems: n };
    }
    if (what === 'mail' && id === 'test') return mailTest(env, body, null, 'מנהל המערכת');
    if (what === 'alerts' && id === 'run') return runAlerts(env, { force: true, by: 'admin' });
    fail('NOT_FOUND');
}

// ------------------------------------------
//  ניתוב לפי סוג הסשן
// ------------------------------------------
export async function meOut(env, ctx) {
    if (ctx.kind === 'admin') return { kind: 'admin' };
    if (ctx.kind === 'share') return { kind: 'share', share: shareMe(ctx.share) };
    return { kind: 'user', user: publicUser(ctx.user) };
}

export async function routeApi(env, request, ctx, method, parts, body, url, handleAccount) {
    const [head, ...rest] = parts;
    if (head === 'me' && method === 'GET') return meOut(env, ctx);
    if (ctx.kind === 'share') {
        if (head === 'share') return shareApi(env, request, ctx, method, rest, body);
        fail('FORBIDDEN', 'קוד גישה מאפשר רק צפייה בהודעות');
    }
    if (ctx.kind === 'admin') {
        if (head === 'admin') return adminApi(env, request, method, rest, body, url);
        fail('FORBIDDEN', 'בניהול הרשת אין גישה לנתוני משתמש');
    }
    // משתמש
    switch (head) {
        case 'systems': return systemsApi(env, request, ctx, method, rest, body);
        case 'shares': return sharesApi(env, request, ctx, method, rest, body, url);
        case 'contacts': need(ctx, 'contacts'); return contactsApi(env, ctx, method, rest, body);
        case 'alerts':
            need(ctx, 'alerts');
            if (rest[0] === 'run' && method === 'POST') return runAlerts(env, { force: true, by: 'user' });
            return alertsApi(env, ctx, method, rest, body);
        case 'health': if (!features(ctx.user).activity && !features(ctx.user).alerts) need(ctx, 'activity'); return health(env, ctx.user.id);
        case 'events': need(ctx, 'activity'); return events(env, ctx.user.id, url);
        case 'mail': need(ctx, 'activity'); if (rest[0] === 'test' && method === 'POST') return mailTest(env, body, ctx.user.id, ctx.user.name); break;
        case 'account': {
            const action = rest.join('/');
            if (action === 'logins') {
                need(ctx, 'activity');
                const r = await handleAccount(env, request, ctx, 'logins', body);
                return r.logins.map((l) => ({ at: l.at, method: l.method, ip: l.ip, ok: !!l.ok }));
            }
            if (method === 'GET' && action !== 'sessions') fail('METHOD_NOT_ALLOWED');
            return handleAccount(env, request, ctx, action, body);
        }
        case 'admin': fail('FORBIDDEN', 'נדרשת כניסת מנהל');
    }
    fail('NOT_FOUND');
}
