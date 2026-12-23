// ==========================================
//  SMS v2 - מבנה המסד והעתקה מהגרסה הישנה
// ==========================================
// כל הטבלאות של הגרסה החדשה מתחילות ב-v2_. הטבלאות הישנות לא משתנות,
// כדי שהממשק הישן ימשיך לעבוד עד שיוחלט למחוק אותו.

import { encryptSecret, tokenHint, now } from './core.js';

const SCHEMA = [
    // משתמשים. mode: proxy = הכל דרך השרת (הטוקן לא נמסר ללקוח), direct = הדפדפן עובד ישירות מול ימות המשיח
    `CREATE TABLE IF NOT EXISTS v2_users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT COLLATE NOCASE UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT,
        role TEXT NOT NULL DEFAULT 'user',
        status TEXT NOT NULL DEFAULT 'active',
        mode TEXT NOT NULL DEFAULT 'proxy',
        max_systems INTEGER NOT NULL DEFAULT 5,
        can_share INTEGER NOT NULL DEFAULT 1,
        legacy_code TEXT UNIQUE,
        legacy_id INTEGER UNIQUE,
        notes TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        last_login_at INTEGER,
        last_ip TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS v2_email_codes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT COLLATE NOCASE NOT NULL,
        purpose TEXT NOT NULL,
        code_hash TEXT NOT NULL,
        payload TEXT NOT NULL DEFAULT '{}',
        attempts INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_v2_email_codes ON v2_email_codes(email, purpose)',
    // kind: user | admin | share
    `CREATE TABLE IF NOT EXISTS v2_sessions (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        user_id INTEGER,
        share_id INTEGER,
        ip TEXT,
        user_agent TEXT,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_v2_sessions_user ON v2_sessions(user_id)',
    `CREATE TABLE IF NOT EXISTS v2_systems (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        token_enc TEXT NOT NULL,
        token_hint TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'unknown',
        status_msg TEXT NOT NULL DEFAULT '',
        last_check_at INTEGER,
        legacy_id INTEGER UNIQUE,
        created_at INTEGER NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_v2_systems_user ON v2_systems(user_id)',
    // קודי גישה (שיתוף) - כמו הקודים הזמניים בגרסה הישנה
    `CREATE TABLE IF NOT EXISTS v2_shares (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        system_id INTEGER NOT NULL,
        code TEXT COLLATE NOCASE NOT NULL UNIQUE,
        label TEXT NOT NULL DEFAULT '',
        phones TEXT NOT NULL DEFAULT '',
        can_in INTEGER NOT NULL DEFAULT 1,
        can_out INTEGER NOT NULL DEFAULT 1,
        can_send INTEGER NOT NULL DEFAULT 0,
        ips TEXT NOT NULL DEFAULT '',
        lock_first_ip INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        expires_at INTEGER NOT NULL,
        uses INTEGER NOT NULL DEFAULT 0,
        last_used_at INTEGER,
        last_ip TEXT,
        legacy_id INTEGER UNIQUE,
        created_at INTEGER NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_v2_shares_user ON v2_shares(user_id)',
    `CREATE TABLE IF NOT EXISTS v2_share_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        share_id INTEGER NOT NULL,
        action TEXT NOT NULL,
        ok INTEGER NOT NULL DEFAULT 1,
        error_code TEXT NOT NULL DEFAULT '',
        ip TEXT,
        at INTEGER NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_v2_share_log ON v2_share_log(share_id, at)',
    // היסטוריית כניסות
    `CREATE TABLE IF NOT EXISTS v2_logins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        method TEXT NOT NULL,
        ok INTEGER NOT NULL,
        ip TEXT,
        user_agent TEXT,
        at INTEGER NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_v2_logins_user ON v2_logins(user_id, at)',
    // מיילים עם קוד גישה: פתיחה ולחיצה
    `CREATE TABLE IF NOT EXISTS v2_mail_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        share_id INTEGER NOT NULL,
        to_email TEXT NOT NULL,
        sent_code TEXT NOT NULL,
        recipient_name TEXT NOT NULL DEFAULT '',
        token TEXT NOT NULL UNIQUE,
        resend_id TEXT NOT NULL DEFAULT '',
        sent_at INTEGER NOT NULL,
        opened_at INTEGER,
        last_opened_at INTEGER,
        open_count INTEGER NOT NULL DEFAULT 0,
        clicked_at INTEGER,
        last_clicked_at INTEGER,
        click_count INTEGER NOT NULL DEFAULT 0
    )`,
    'CREATE INDEX IF NOT EXISTS idx_v2_mail_log_share ON v2_mail_log(share_id)',
    // התראות במייל על SMS נכנס (דורשות אישור מהמייל)
    `CREATE TABLE IF NOT EXISTS v2_alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        system_id INTEGER NOT NULL,
        email TEXT COLLATE NOCASE NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        confirm_token TEXT NOT NULL UNIQUE,
        unsub_token TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL,
        confirmed_at INTEGER,
        last_seen TEXT,
        last_keys TEXT NOT NULL DEFAULT '[]',
        last_checked_at INTEGER,
        last_sent_at INTEGER,
        sent_count INTEGER NOT NULL DEFAULT 0,
        last_error TEXT NOT NULL DEFAULT '',
        legacy_id INTEGER UNIQUE
    )`,
    'CREATE INDEX IF NOT EXISTS idx_v2_alerts_status ON v2_alerts(status)',
    // הודעות ושיחות שהוסתרו ("נמחקו") בממשק. בימות המשיח אי אפשר למחוק, לכן מסתירים.
    //   kind = msg:  key = טביעת אצבע של הודעה אחת
    //   kind = conv: key = מספר / שולח. מוסתרות ההודעות עד hidden_at; הודעה חדשה מחזירה את השיחה
    `CREATE TABLE IF NOT EXISTS v2_hidden (
        system_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        key TEXT NOT NULL,
        hidden_at INTEGER NOT NULL,
        upto TEXT NOT NULL DEFAULT '',
        preview TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (system_id, kind, key)
    )`,
    // רשימה שחורה לכל מערכת: הודעות מהשולח לא מוצגות ולא נשלחת עליהן התראה
    `CREATE TABLE IF NOT EXISTS v2_blocked (
        system_id INTEGER NOT NULL,
        key TEXT NOT NULL,
        sender TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        PRIMARY KEY (system_id, key)
    )`,
    // אנשי קשר (שם במקום מספר), לכל משתמש
    `CREATE TABLE IF NOT EXISTS v2_contacts (
        user_id INTEGER NOT NULL,
        key TEXT NOT NULL,
        phone TEXT NOT NULL,
        name TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, key)
    )`,
    // יומן אירועים ושגיאות. level: info | warn | error. kind: mail | alerts | ym | auth | system
    `CREATE TABLE IF NOT EXISTS v2_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at INTEGER NOT NULL,
        level TEXT NOT NULL DEFAULT 'info',
        kind TEXT NOT NULL,
        user_id INTEGER,
        message TEXT NOT NULL DEFAULT '',
        detail TEXT NOT NULL DEFAULT ''
    )`,
    'CREATE INDEX IF NOT EXISTS idx_v2_events_user ON v2_events(user_id, id)',
    'CREATE INDEX IF NOT EXISTS idx_v2_events_at ON v2_events(at)',
    `CREATE TABLE IF NOT EXISTS v2_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL DEFAULT '',
        updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    // הגבלת ניסיונות (כניסה, הרשמה)
    `CREATE TABLE IF NOT EXISTS v2_rate (
        key TEXT PRIMARY KEY,
        window_start INTEGER NOT NULL,
        count INTEGER NOT NULL
    )`,
];

let ready = null;
export function ensureDb(env) {
    if (!ready) {
        ready = (async () => {
            await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
            const cols = (await env.DB.prepare('PRAGMA table_info(v2_users)').all()).results.map((c) => c.name);
            // denied: רשימת יכולות חסומות למשתמש (מופרדות בפסיק). ריק = הכל מותר
            if (!cols.includes('denied')) await env.DB.prepare("ALTER TABLE v2_users ADD COLUMN denied TEXT NOT NULL DEFAULT ''").run();
            await migrateLegacy(env);
            if (!env.V2_SECRET) ready = null;
        })().catch((e) => { ready = null; throw e; });
    }
    return ready;
}

// ------------------------------------------
//  העתקה חד-פעמית מהגרסה הישנה
// ------------------------------------------
// רץ פעם אחת (מסומן ב-v2_state). כל שורה מועתקת עם legacy_id, כך שהרצה חוזרת לא יוצרת כפילויות.
async function migrateLegacy(env) {
    if (!env.V2_SECRET) return; // בלי מפתח הצפנה לא מעתיקים טוקנים (ינסה שוב בבקשה הבאה)
    const done = await env.DB.prepare("SELECT value FROM v2_state WHERE key = 'legacy_migrated'").first();
    if (done) return;
    // נעילה: רק מופע אחד מעתיק
    const claim = await env.DB.prepare("INSERT OR IGNORE INTO v2_state (key, value, updated_at) VALUES ('legacy_migrating', '1', ?)").bind(now()).run();
    if (!claim.meta.changes) {
        const row = await env.DB.prepare("SELECT updated_at FROM v2_state WHERE key = 'legacy_migrating'").first();
        if (row && now() - row.updated_at < 60000) return; // מופע אחר באמצע
        await env.DB.prepare("UPDATE v2_state SET updated_at = ? WHERE key = 'legacy_migrating'").bind(now()).run();
    }

    const has = async (t) => !!(await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?").bind(t).first());
    const t = now();

    if (await has('access_codes')) {
        const { results: users } = await env.DB.prepare('SELECT * FROM access_codes').all();
        for (const u of users) {
            const email = u.email ? String(u.email).trim().toLowerCase() : null;
            const taken = email ? await env.DB.prepare('SELECT id FROM v2_users WHERE email = ? AND (legacy_id IS NULL OR legacy_id != ?)').bind(email, u.id).first() : null;
            await env.DB.prepare(`INSERT OR IGNORE INTO v2_users (email, name, role, status, mode, max_systems, can_share, legacy_code, legacy_id, created_at)
                VALUES (?, ?, 'user', ?, 'proxy', ?, ?, ?, ?, ?)`)
                .bind(taken ? null : email, u.owner_name || 'לקוח', u.is_blocked ? 'blocked' : 'active', u.max_systems || 5,
                    u.allow_temp_codes ? 1 : 0, u.code || null, u.id, t).run();
        }
    }
    const userMap = new Map();
    for (const r of (await env.DB.prepare('SELECT id, legacy_id FROM v2_users WHERE legacy_id IS NOT NULL').all()).results) userMap.set(r.legacy_id, r.id);

    if (await has('system_tokens')) {
        const { results: systems } = await env.DB.prepare('SELECT * FROM system_tokens').all();
        for (const s of systems) {
            const uid = userMap.get(s.code_id);
            if (!uid || !s.token) continue;
            await env.DB.prepare(`INSERT OR IGNORE INTO v2_systems (user_id, name, token_enc, token_hint, legacy_id, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
                .bind(uid, s.description || 'מערכת', await encryptSecret(env, s.token), tokenHint(s.token), s.id, t).run();
        }
    }
    const sysMap = new Map();
    for (const r of (await env.DB.prepare('SELECT id, legacy_id FROM v2_systems WHERE legacy_id IS NOT NULL').all()).results) sysMap.set(r.legacy_id, r.id);

    if (await has('temp_codes')) {
        const cols = new Set((await env.DB.prepare('PRAGMA table_info(temp_codes)').all()).results.map((c) => c.name));
        const col = (row, name, def) => (cols.has(name) && row[name] !== null && row[name] !== undefined ? row[name] : def);
        const { results: codes } = await env.DB.prepare('SELECT * FROM temp_codes ORDER BY is_active DESC, expires_at DESC').all();
        for (const c of codes) {
            const uid = userMap.get(c.code_id);
            const sid = sysMap.get(c.system_id);
            if (!uid || !sid) continue;
            await env.DB.prepare(`INSERT OR IGNORE INTO v2_shares (user_id, system_id, code, label, phones, can_in, can_out, can_send, ips, lock_first_ip,
                    is_active, expires_at, legacy_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
                .bind(uid, sid, String(c.temp_code), col(c, 'label', ''), col(c, 'allowed_phones', ''), col(c, 'allow_incoming', 1), col(c, 'allow_outgoing', 1),
                    col(c, 'allow_send', 1), col(c, 'allowed_ips', ''), col(c, 'lock_first_ip', 0), c.is_active ? 1 : 0, c.expires_at, c.id, t).run();
        }
    }

    if (await has('sms_notify')) {
        const { results: subs } = await env.DB.prepare('SELECT * FROM sms_notify').all();
        for (const n of subs) {
            const uid = userMap.get(n.code_id);
            const sid = sysMap.get(n.system_id);
            if (!uid || !sid) continue;
            // last_seen = NULL: הבדיקה הראשונה רק מסמנת את המצב הקיים, בלי לשלוח הודעות ישנות
            await env.DB.prepare(`INSERT OR IGNORE INTO v2_alerts (user_id, system_id, email, status, confirm_token, unsub_token, created_at, confirmed_at, legacy_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
                .bind(uid, sid, n.email, n.status, n.confirm_token, n.unsub_token, n.created_at, n.confirmed_at, n.id).run();
        }
    }

    await env.DB.prepare("INSERT OR REPLACE INTO v2_state (key, value, updated_at) VALUES ('legacy_migrated', ?, ?)").bind(String(t), t).run();
}
