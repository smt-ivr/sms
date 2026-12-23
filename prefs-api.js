// ==========================================
//  מחיקת שיחות ורשימה שחורה (/sms/api/prefs)
// ==========================================
// ימות המשיח לא מאפשרים למחוק הודעות, לכן "מחיקה" היא הסתרה.
// הנתונים נשמרים לפי מספר המערכת (ולא לפי הטוקן), כך שהם זהים בכל מכשיר ובכל דרך כניסה.
//
//   GET  /sms/api/prefs          כותרת x-ym-token   -> { ok, hidden: [{contact, sender, upto}], blocked: [{contact, sender, createdAt}] }
//   POST /sms/api/prefs          כותרת x-ym-token   גוף: { action: hide|unhide|block|unblock, contact, upto? }
//
//   hide:  מסתיר את השיחה עד ההודעה האחרונה (upto). הודעה חדשה מאותו מספר מחזירה את השיחה.
//   block: הודעות מהשולח לא מוצגות (גם בכניסה עם קוד גישה של המערכת).
//   קוד גישה עם הרשאת allow_manage עושה את אותו הדבר דרך /sms/api/proxy/Prefs

import { ok, fail, senderKey, normalizePhone, isPhoneLike } from './http.js';
import { callYm } from './ym.js';
import { ensureSchema } from './schema.js';

// טוקן -> מספר מערכת (נשמר בזיכרון של המופע)
const systemCache = new Map();
export async function systemOf(token) {
    if (!token) return null;
    const hit = systemCache.get(token);
    if (hit && hit.at > Date.now() - 3600000) return hit.system;
    const res = await callYm('GetSession', token, {});
    if (res.error) return null;
    const system = String(res.data.username || '').trim();
    if (!system) return null;
    if (systemCache.size > 500) systemCache.clear();
    systemCache.set(token, { system, at: Date.now() });
    return system;
}

export async function loadPrefs(env, system) {
    const [h, b] = await env.DB.batch([
        env.DB.prepare('SELECT contact, sender, upto FROM sms_hidden WHERE system = ? ORDER BY created_at DESC').bind(system),
        env.DB.prepare('SELECT contact, sender, created_at FROM sms_blocked WHERE system = ? ORDER BY created_at DESC').bind(system),
    ]);
    return {
        hidden: h.results.map((r) => ({ contact: r.contact, sender: r.sender || r.contact, upto: r.upto })),
        blocked: b.results.map((r) => ({ contact: r.contact, sender: r.sender, createdAt: r.created_at })),
    };
}

// סינון שורות לפי הרשימה השחורה והשיחות שנמחקו (לשימוש הפרוקסי של קודי גישה)
export function filterByPrefs(rows, prefs, getPhone, getTime) {
    const blocked = new Set(prefs.blocked.map((b) => b.contact));
    const hidden = new Map(prefs.hidden.map((h) => [h.contact, h.upto]));
    return rows.filter((r) => {
        const k = senderKey(getPhone(r));
        if (blocked.has(k)) return false;
        if (hidden.has(k) && String(getTime(r) || '') <= hidden.get(k)) return false;
        return true;
    });
}

// ביצוע פעולה (hide / unhide / block / unblock). allowedKeys - הגבלה למספרים מסוימים (קוד גישה מוגבל)
export async function applyPrefAction(env, system, body, allowedKeys = null) {
    const raw = String(body.contact ?? '').trim().slice(0, 40);
    if (!raw) return fail('BAD_REQUEST', 'חסר מספר', { field: 'contact' });
    const contact = senderKey(raw);
    if (allowedKeys && !allowedKeys.includes(contact)) return fail('PHONE_NOT_ALLOWED', `הקוד אינו מורשה למספר ${raw}`);
    const sender = isPhoneLike(raw) ? normalizePhone(raw) : raw;
    const now = Date.now();

    switch (body.action) {
        case 'hide':
            await env.DB.prepare(`INSERT INTO sms_hidden (system, contact, sender, upto, created_at) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(system, contact) DO UPDATE SET upto = excluded.upto, sender = excluded.sender, created_at = excluded.created_at`)
                .bind(system, contact, sender, String(body.upto || '').slice(0, 30), now).run();
            break;
        case 'unhide':
            await env.DB.prepare('DELETE FROM sms_hidden WHERE system = ? AND contact = ?').bind(system, contact).run();
            break;
        case 'block':
            await env.DB.prepare('INSERT OR IGNORE INTO sms_blocked (system, contact, sender, created_at) VALUES (?, ?, ?, ?)')
                .bind(system, contact, sender, now).run();
            break;
        case 'unblock':
            await env.DB.prepare('DELETE FROM sms_blocked WHERE system = ? AND contact = ?').bind(system, contact).run();
            break;
        default:
            return fail('BAD_REQUEST', 'פעולה לא מוכרת', { field: 'action' });
    }
    return null;
}

export default async function handlePrefsApi(request, env) {
    try {
        await ensureSchema(env);
        const token = (request.headers.get('x-ym-token') || '').trim();
        if (!token) return fail('UNAUTHORIZED', 'חסר טוקן');
        const system = await systemOf(token);
        if (!system) return fail('UNAUTHORIZED', 'הטוקן לא תקף מול ימות המשיח');

        if (request.method === 'GET') return ok({ system, ...(await loadPrefs(env, system)) });
        if (request.method !== 'POST') return fail('METHOD_NOT_ALLOWED');

        let body = {};
        try { body = await request.json(); } catch (e) { return fail('BAD_REQUEST', 'גוף הבקשה אינו JSON תקין'); }
        const err = await applyPrefAction(env, system, body);
        if (err) return err;
        return ok({ system, ...(await loadPrefs(env, system)) });
    } catch (e) {
        console.error('Prefs Error:', e);
        return fail('INTERNAL_ERROR');
    }
}
