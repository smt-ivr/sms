// ==========================================
//  SMS v2 - יומן אירועים, ערכי מצב, הגבלת ניסיונות
// ==========================================
import { fail, now } from './core.js';

const RETENTION_MS = 30 * 864e5;

// לעולם לא זורק - תיעוד שנכשל לא מפיל את הפעולה עצמה
export async function logEvent(env, { level = 'info', kind = 'system', userId = null, message = '', detail = '' }) {
    try {
        const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
        await env.DB.prepare('INSERT INTO v2_events (at, level, kind, user_id, message, detail) VALUES (?, ?, ?, ?, ?, ?)')
            .bind(now(), level, kind, userId ?? null, String(message).slice(0, 500), String(d || '').slice(0, 3000)).run();
        if (level === 'error') console.error(`[v2:${kind}]`, message, d);
        if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM v2_events WHERE at < ?').bind(now() - RETENTION_MS).run();
    } catch (e) {
        console.error('v2 logEvent failed:', e && e.message, message);
    }
}

export async function getState(env, key) {
    const row = await env.DB.prepare('SELECT value, updated_at FROM v2_state WHERE key = ?').bind(key).first();
    return row ? { value: row.value, updatedAt: row.updated_at } : null;
}
export async function setState(env, key, value) {
    await env.DB.prepare(`INSERT INTO v2_state (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
        .bind(key, typeof value === 'string' ? value : JSON.stringify(value), now()).run();
}
// נעילה אטומית: true רק למי שתפס (לכל היותר פעם ב-minMs)
export async function claimSlot(env, key, minMs) {
    const t = now();
    await env.DB.prepare("INSERT OR IGNORE INTO v2_state (key, value, updated_at) VALUES (?, '', 0)").bind(key).run();
    const r = await env.DB.prepare('UPDATE v2_state SET value = ?, updated_at = ? WHERE key = ? AND updated_at < ?').bind(String(t), t, key, t - minMs).run();
    return r.meta.changes > 0;
}

// הגבלת ניסיונות: עד max בחלון של windowMs. חורג = RATE_LIMITED
export async function rateLimit(env, key, max, windowMs) {
    const t = now();
    const row = await env.DB.prepare('SELECT window_start, count FROM v2_rate WHERE key = ?').bind(key).first();
    if (!row || t - row.window_start > windowMs) {
        await env.DB.prepare('INSERT OR REPLACE INTO v2_rate (key, window_start, count) VALUES (?, ?, 1)').bind(key, t).run();
        return;
    }
    if (row.count >= max) fail('RATE_LIMITED', undefined, { retryAfterSeconds: Math.ceil((row.window_start + windowMs - t) / 1000) });
    await env.DB.prepare('UPDATE v2_rate SET count = count + 1 WHERE key = ?').bind(key).run();
}
export async function clearRate(env, key) {
    await env.DB.prepare('DELETE FROM v2_rate WHERE key = ?').bind(key).run();
}
