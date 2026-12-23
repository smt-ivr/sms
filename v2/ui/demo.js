/* שרת הדגמה בזיכרון: אותם נתיבים ואותה צורת תשובה כמו /sms/api/v2. נטען רק בתצוגת ההדגמה */
(() => {
const NOW = Date.now();
const MIN = 60000, H = 60 * MIN, D = 24 * H;
const pad = (n) => String(n).padStart(2, '0');
const stamp = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const norm = (p) => { let d = String(p).replace(/\D/g, ''); if (d.startsWith('972')) d = '0' + d.slice(3); return d; };
const isPh = (v) => /\d/.test(v) && /^[\d+\-\s().]+$/.test(String(v).trim());
const key = (v) => (isPh(v) ? norm(v) : String(v).trim().toLowerCase());
const fnv = (m) => { const s = `${m.dir}|${m.phone}|${m.time}|${m.text}`; let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + s.length.toString(36); };
const err = (code, message, field) => { const e = new Error(message); e.code = code; e.field = field; e.message = message; throw Object.assign(e, { extra: { code, message, field } }); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const users = [
  { id: 1, name: 'משה כהן', email: 'demo@example.com', mode: 'proxy', status: 'active', maxSystems: 5, canShare: true, createdAt: NOW - 90 * D, lastLoginAt: NOW - 5 * MIN, systems: 2, shares: 3, legacy: true, legacyCode: 'MC2024', notes: '', hasPassword: true, role: 'user' },
  { id: 2, name: 'ישיבת אור התורה', email: 'office@example.org', mode: 'direct', status: 'active', maxSystems: 10, canShare: true, createdAt: NOW - 40 * D, lastLoginAt: NOW - 2 * D, systems: 4, shares: 1, legacy: false, legacyCode: '', notes: 'מערכות הגבייה', role: 'user' },
  { id: 3, name: 'גמ"ח השכונה', email: 'gmach@example.net', mode: 'proxy', status: 'active', maxSystems: 3, canShare: false, createdAt: NOW - 12 * D, lastLoginAt: NOW - 6 * H, systems: 1, shares: 0, legacy: false, legacyCode: '', notes: '', role: 'user' },
  { id: 4, name: 'חשבון ישן', email: '', mode: 'proxy', status: 'blocked', maxSystems: 5, canShare: true, createdAt: NOW - 300 * D, lastLoginAt: NOW - 120 * D, systems: 1, shares: 0, legacy: true, legacyCode: 'OLD77', notes: 'נחסם לבקשת הלקוח', role: 'user' },
];
const systems = [
  { id: 11, name: 'הודעות הקהילה', tokenHint: '0773…41', status: 'ok', statusMsg: '', lastCheckAt: NOW - 20 * MIN, shares: 2 },
  { id: 12, name: 'קו התרומות', tokenHint: '0795…08', status: 'ok', statusMsg: '', lastCheckAt: NOW - 3 * H, shares: 1 },
];
const contacts = [
  { key: '0505550101', phone: '0505550101', name: 'הרב לוי', notes: 'גבאי' },
  { key: '0525550144', phone: '0525550144', name: 'יעקב פרידמן', notes: '' },
  { key: '0545550177', phone: '0545550177', name: 'משרד הישיבה', notes: 'בשעות הבוקר' },
];
const msgs = { 11: [], 12: [] };
const conv = (sys, phone, lines) => lines.forEach(([ago, dir, text, status]) => msgs[sys].push({ dir, phone, text, time: stamp(NOW - ago), status: status || (dir === 'out' ? 'DELIVRD' : '') }));
conv(11, '0505550101', [[3 * D + 2 * H, 'in', 'שלום, האם השיעור מחר מתקיים כרגיל?'], [3 * D + H, 'out', 'כן, בשעה 20:30 בבית הכנסת הגדול'], [3 * D + 50 * MIN, 'in', 'תודה רבה'], [26 * MIN, 'in', 'אפשר לקבל את רשימת המשתתפים לשבת?'], [8 * MIN, 'out', 'שלחתי לך במייל, תעדכן אם חסר משהו']]);
conv(11, '0525550144', [[5 * H, 'in', 'אני מעוניין להצטרף לרשימת התפוצה של ההודעות'], [4 * H, 'out', 'נרשמת בהצלחה. תקבל עדכונים לפני כל אירוע.']]);
conv(11, '0535550188', [[2 * H, 'in', 'מתי מתחילה ההרשמה לקייטנה?'], [90 * MIN, 'out', 'ההרשמה נפתחת ביום ראשון בבוקר. פרטים באתר: https://example.org/register']]);
conv(11, 'GOVil', [[D + 3 * H, 'in', 'קוד האימות שלך: 482913. אין למסור קוד זה לאחר.']]);
conv(11, '0545550177', [[6 * D, 'in', 'נא לאשר קבלת המסמכים'], [6 * D - 20 * MIN, 'out', 'התקבל, תודה'], [2 * D, 'in', 'תזכורת: אסיפת הורים ביום שלישי']]);
conv(11, '0585550122', [[9 * D, 'out', 'תזכורת: התשלום החודשי יחויב מחר', 'UNDELIV']]);
for (let i = 0; i < 14; i++) conv(11, '05055502' + pad(i + 10), [[(10 + i) * D, 'in', ['תודה על ההודעה', 'קיבלתי', 'אשמח לפרטים נוספים', 'מאשר השתתפות', 'לא אוכל להגיע הפעם'][i % 5]]]);
conv(11, '0555550999', [[4 * H, 'in', 'הודעה פרסומית: מבצע מיוחד רק היום!!!']]);
conv(12, '0505550101', [[7 * H, 'in', 'רציתי לתרום לקרן החסד, איך עושים את זה?'], [6 * H, 'out', 'אפשר להתקשר לקו התרומות ולהקיש 2, או להשיב כאן עם הסכום']]);
conv(12, '0565550133', [[D, 'in', 'תרמתי 180 ש"ח, אשמח לקבלה'], [D - 30 * MIN, 'out', 'תודה רבה! הקבלה נשלחה למייל']]);
Object.values(msgs).forEach((l) => l.forEach((m) => { m.id = fnv(m); }));
const hidden = { 11: [], 12: [] };
const blocked = { 11: [{ key: '0555550999', sender: '0555550999', note: 'פרסומות', createdAt: NOW - 20 * D }], 12: [] };
const shares = [
  { id: 21, code: 'LEVI-7Q4', label: 'הרב לוי', systemId: 11, systemName: 'הודעות הקהילה', phones: ['0505550101'], canIn: true, canOut: true, canSend: true, ips: '', lockFirstIp: false, isActive: true, expiresAt: NOW + 25 * D, uses: 14, lastUsedAt: NOW - 3 * H, mail: { sent: 1, opened: 1, clicked: 1 } },
  { id: 22, code: '583920', label: 'קודי אימות למשרד', systemId: 11, systemName: 'הודעות הקהילה', phones: ['GOVil'], canIn: true, canOut: false, canSend: false, ips: '', lockFirstIp: true, isActive: true, expiresAt: 253402300799000, uses: 3, lastUsedAt: NOW - D, mail: { sent: 2, opened: 1, clicked: 0 } },
  { id: 23, code: 'TRUMOT', label: 'מזכירות', systemId: 12, systemName: 'קו התרומות', phones: [], canIn: true, canOut: true, canSend: false, ips: '192.0.2.0/24', lockFirstIp: false, isActive: true, expiresAt: NOW - 2 * D, uses: 40, lastUsedAt: NOW - 3 * D, mail: { sent: 0, opened: 0, clicked: 0 } },
];
const alerts = [
  { id: 31, systemId: 11, systemName: 'הודעות הקהילה', email: 'demo@example.com', status: 'active', sentCount: 23, lastSentAt: NOW - 26 * MIN, lastError: '' },
  { id: 32, systemId: 12, systemName: 'קו התרומות', email: 'office@example.org', status: 'pending', sentCount: 0, lastSentAt: null, lastError: '' },
];
let evId = 100;
const events = [
  { level: 'info', kind: 'alerts', message: 'נשלחה התראה על הודעה חדשה מ-0505550101', at: NOW - 26 * MIN, detail: '{"to":"demo@example.com","messages":1,"resendId":"re_demo_1"}' },
  { level: 'info', kind: 'mail', message: 'נשלח מייל קוד גישה LEVI-7Q4', at: NOW - 2 * D, detail: '{"to":"levi@example.com","resendId":"re_demo_2"}' },
  { level: 'error', kind: 'mail', message: 'שליחת מייל נכשלה: כתובת הנמען נדחתה', at: NOW - 3 * D, detail: '{"status":422,"resend":{"name":"validation_error","message":"Invalid `to` field"},"to":"bad@@example"}' },
  { level: 'warn', kind: 'ym', message: 'ימות המשיח לא הגיבו בזמן (קו התרומות)', at: NOW - 4 * D, detail: '{"action":"GetIncomingSms","timeoutMs":15000}' },
  { level: 'info', kind: 'auth', message: 'כניסה עם מייל וסיסמה', at: NOW - 5 * MIN, detail: '' },
].map((e) => ({ ...e, id: evId-- }));
const logins = [
  { at: NOW - 5 * MIN, method: 'password', ip: '203.0.113.20', ok: true },
  { at: NOW - 2 * D, method: 'smt', ip: '203.0.113.20', ok: true },
  { at: NOW - 2 * D - 4 * MIN, method: 'password', ip: '198.51.100.7', ok: false },
  { at: NOW - 9 * D, method: 'legacy_code', ip: '203.0.113.20', ok: true },
];
const settings = { defaultMaxSystems: 5 };
let me = null;
let nextId = 500;

const health = () => ({ mail: { configured: true, sent24h: 7, lastOk: { at: NOW - 26 * MIN }, lastError: { at: NOW - 3 * D } }, alerts: { running: true, active: alerts.filter((a) => a.status === 'active').length, lastRun: { at: Date.now() - 40000, errors: 0 } }, errors24h: 0 });
const sysById = (id) => systems.find((s) => s.id === Number(id)) || err('NOT_FOUND', 'המערכת לא נמצאה');
function filtered(sid) {
  const bl = new Set(blocked[sid].map((b) => b.key));
  const hm = new Set(hidden[sid].filter((h) => h.kind === 'msg').map((h) => h.key));
  const hc = new Map(hidden[sid].filter((h) => h.kind === 'conv').map((h) => [h.key, h.upto]));
  let nb = 0, nh = 0;
  const out = msgs[sid].filter((m) => { const k = key(m.phone); if (bl.has(k)) { nb++; return false; } if (hm.has(m.id) || (hc.has(k) && m.time <= hc.get(k))) { nh++; return false; } return true; });
  return { messages: out, counts: { blocked: nb, hidden: nh }, problems: [], canSend: true };
}
const phonesOf = (v) => String(v || '').split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
const expiryOf = (x) => (!x || x.mode === 'permanent' ? 253402300799000 : x.mode === 'until' ? x.until : Date.now() + x.minutes * MIN);
const genCode = (num) => { const a = num ? '0123456789' : 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from({ length: num ? 6 : 7 }, () => a[Math.floor(Math.random() * a.length)]).join(''); };
const mailHtml = (s, name, message) => `<!doctype html><html dir="rtl"><body style="margin:0;background:#eef2f7;font-family:Arial,sans-serif;padding:24px"><div style="max-width:520px;margin:auto;background:#fff;border-radius:16px;overflow:hidden"><div style="background:#1d4ed8;color:#fff;padding:20px 24px;font-size:20px;font-weight:bold">קוד גישה להודעות</div><div style="padding:24px;color:#0b1220;font-size:16px;line-height:1.6">שלום ${name || ''},<br>קיבלת גישה להודעות במערכת <b>${s.systemName}</b>.${message ? `<p style="background:#f4f6fb;padding:12px;border-radius:10px">${message.replace(/</g, '&lt;')}</p>` : ''}<div style="text-align:center;margin:24px 0"><div style="font-size:28px;font-weight:bold;letter-spacing:3px">${s.code}</div><a style="display:inline-block;margin-top:14px;background:#1d4ed8;color:#fff;padding:12px 28px;border-radius:10px;text-decoration:none;font-weight:bold">כניסה להודעות</a></div></div></div></body></html>`;

async function handle(method, path, b = {}) {
  const [p, qs] = path.split('?');
  const s = p.split('/').filter(Boolean);
  const M = (m, re) => method === m && re.test(p);
  if (M('GET', /^\/me$/)) { if (!me) err('UNAUTHENTICATED', 'לא מחובר'); return me; }
  if (method === 'POST' && s[0] === 'auth') {
    const act = s.slice(1).join('/');
    if (act === 'logout') { me = null; return {}; }
    if (act === 'login') { if (!b.email) err('VALIDATION', 'יש להזין מייל', 'email'); if (!b.password) err('VALIDATION', 'יש להזין סיסמה', 'password'); }
    if (act === 'signup') { if (!b.name) err('VALIDATION', 'יש להזין שם', 'name'); if (!/^\S+@\S+\.\S+$/.test(b.email || '')) err('VALIDATION', 'המייל לא תקין', 'email'); if ((b.password || '').length < 8) err('VALIDATION', 'הסיסמה קצרה מדי (לפחות 8 תווים)', 'password'); return { sent: true }; }
    if (act === 'password/forgot') return { sent: true };
    if (act === 'admin' || (act === 'smt' && b.admin)) { me = { kind: 'admin' }; return me; }
    if (act === 'code') {
      const c = String(b.code || '').trim().toUpperCase();
      if (!c) err('VALIDATION', 'יש להזין קוד', 'code');
      const sh = shares.find((x) => x.code.toUpperCase() === c);
      if (sh) {
        if (sh.expiresAt < Date.now()) err('SHARE_EXPIRED', 'תוקף הקוד פג', 'code');
        me = { kind: 'share', share: { id: sh.id, code: sh.code, label: sh.label, system: sh.systemName, systemId: sh.systemId, phones: sh.phones, restricted: sh.phones.length > 0, permanent: sh.expiresAt >= 253402300799000, expiresAt: sh.expiresAt, permissions: { in: sh.canIn, out: sh.canOut, send: sh.canSend } } };
        return me;
      }
      if (c !== 'MC2024') err('INVALID_CREDENTIALS', 'הקוד לא נמצא', 'code');
    }
    me = { kind: 'user', user: { ...users[0] } };
    return me;
  }
  if (!me) err('UNAUTHENTICATED', 'לא מחובר');

  // קוד גישה
  if (M('GET', /^\/share\/messages$/)) {
    const sh = me.share, keys = new Set(sh.phones.map(key));
    const all = filtered(sh.systemId).messages.filter((m) => (!keys.size || keys.has(key(m.phone))) && (m.dir === 'in' ? sh.permissions.in : sh.permissions.out));
    return { messages: all, counts: {}, problems: [], canSend: sh.permissions.send };
  }
  if (M('POST', /^\/share\/send$/)) { if (!me.share.permissions.send) err('PERMISSION_DENIED', 'אין הרשאת שליחה'); return pushOut(me.share.systemId, b); }

  // מערכות
  if (M('GET', /^\/systems$/)) return systems.map((x) => ({ ...x }));
  if (M('POST', /^\/systems$/)) { if (!b.name) err('VALIDATION', 'יש להזין שם', 'name'); if (!b.token) err('VALIDATION', 'יש להזין טוקן', 'token'); const x = { id: nextId++, name: b.name, tokenHint: b.token.slice(0, 4) + '…' + b.token.slice(-2), status: 'ok', statusMsg: '', lastCheckAt: Date.now(), shares: 0 }; systems.push(x); msgs[x.id] = []; hidden[x.id] = []; blocked[x.id] = []; return x; }
  if (s[0] === 'systems' && s[1]) {
    const sys = sysById(s[1]), sid = sys.id, sub = s[2] || '';
    if (method === 'PATCH' && !sub) { if (b.name) sys.name = b.name; return sys; }
    if (method === 'DELETE' && !sub) { systems.splice(systems.indexOf(sys), 1); return {}; }
    if (sub === 'test') { sys.lastCheckAt = Date.now(); sys.status = 'ok'; return { ok: true }; }
    if (sub === 'token') err('DIRECT_MODE_ONLY', 'במצב "דרך השרת" הטוקן לא נמסר לדפדפן');
    if (sub === 'messages') return filtered(sid);
    if (sub === 'send') return pushOut(sid, b);
    if (sub === 'senders') { const m = new Map(); msgs[sid].filter((x) => x.dir === 'in').forEach((x) => { const k = key(x.phone); m.set(k, { sender: x.phone, count: (m.get(k)?.count || 0) + 1 }); }); return [...m.values()].sort((a, c) => c.count - a.count); }
    if (sub === 'hidden') {
      if (method === 'GET') return hidden[sid].slice().reverse();
      if (method === 'POST') { hidden[sid] = hidden[sid].filter((h) => !(h.kind === b.kind && h.key === b.key)); hidden[sid].push({ kind: b.kind, key: b.key, upto: b.upto, preview: b.preview, hiddenAt: Date.now() }); return {}; }
      if (method === 'DELETE') { hidden[sid] = hidden[sid].filter((h) => !(h.kind === b.kind && h.key === b.key)); return {}; }
    }
    if (sub === 'blocked') {
      if (method === 'GET') return blocked[sid];
      if (method === 'POST') { if (!b.sender) err('VALIDATION', 'יש להזין מספר או שם שולח', 'sender'); const k = key(b.sender); if (blocked[sid].some((x) => x.key === k)) err('CONFLICT', 'השולח כבר חסום', 'sender'); blocked[sid].push({ key: k, sender: isPh(b.sender) ? norm(b.sender) : b.sender, note: b.note, createdAt: Date.now() }); return {}; }
      if (method === 'DELETE') { blocked[sid] = blocked[sid].filter((x) => x.key !== decodeURIComponent(s[3])); return {}; }
    }
  }
  // אנשי קשר
  if (M('GET', /^\/contacts$/)) return contacts.slice().sort((a, c) => a.name.localeCompare(c.name, 'he'));
  if (M('PUT', /^\/contacts$/)) { if (!b.name) err('VALIDATION', 'יש להזין שם', 'name'); if (!b.phone) err('VALIDATION', 'יש להזין מספר', 'phone'); const k = key(b.phone); const c = contacts.find((x) => x.key === k); if (c) Object.assign(c, { name: b.name, notes: b.notes }); else contacts.push({ key: k, phone: isPh(b.phone) ? norm(b.phone) : b.phone, name: b.name, notes: b.notes }); return {}; }
  if (method === 'DELETE' && s[0] === 'contacts') { const i = contacts.findIndex((x) => x.key === decodeURIComponent(s[1])); if (i >= 0) contacts.splice(i, 1); return {}; }
  // קודי גישה
  if (M('GET', /^\/shares$/)) return shares.map((x) => ({ ...x }));
  if (M('POST', /^\/shares$/)) { const sys = sysById(b.systemId); const code = (b.code || genCode()).toUpperCase(); if (shares.some((x) => x.code === code)) err('CONFLICT', 'הקוד כבר תפוס', 'code'); const x = { id: nextId++, code, label: b.label, systemId: sys.id, systemName: sys.name, phones: phonesOf(b.phones), canIn: b.canIn, canOut: b.canOut, canSend: b.canSend, ips: phonesOf(b.ips).join(','), lockFirstIp: b.lockFirstIp, isActive: true, expiresAt: expiryOf(b.expiry), uses: 0, lastUsedAt: null, mail: { sent: 0, opened: 0, clicked: 0 } }; shares.unshift(x); return x; }
  if (s[0] === 'shares' && s[1]) {
    const sh = shares.find((x) => x.id === Number(s[1])) || err('NOT_FOUND', 'הקוד לא נמצא');
    if (method === 'DELETE') { shares.splice(shares.indexOf(sh), 1); return {}; }
    if (method === 'PATCH') {
      if (b.action === 'toggle') sh.isActive = !sh.isActive;
      if (b.action === 'expiry') sh.expiresAt = expiryOf(b.expiry);
      if (b.action === 'rename') { const c = (b.code || genCode(b.numeric)).toUpperCase(); if (shares.some((x) => x.code === c && x !== sh)) err('CONFLICT', 'הקוד כבר תפוס', 'code'); sh.code = c; }
      if (b.action === 'scope') Object.assign(sh, { label: b.label, phones: phonesOf(b.phones), canIn: b.canIn, canOut: b.canOut, canSend: b.canSend, ips: phonesOf(b.ips).join(','), lockFirstIp: b.lockFirstIp });
      return sh;
    }
    if (s[2] === 'emails') return sh.mail.sent ? [{ to: 'levi@example.com', sentAt: NOW - 2 * D, openedAt: sh.mail.opened ? NOW - 2 * D + H : null, clickedAt: sh.mail.clicked ? NOW - 2 * D + 2 * H : null }] : [];
    if (s[2] === 'email') { if (b.preview) return { html: mailHtml(sh, b.name, b.message) }; if (!/^\S+@\S+\.\S+$/.test(b.to || '')) err('VALIDATION', 'המייל לא תקין', 'to'); sh.mail.sent++; return { sent: true }; }
  }
  // התראות
  if (M('GET', /^\/alerts$/)) return alerts;
  if (M('POST', /^\/alerts$/)) { if (!/^\S+@\S+\.\S+$/.test(b.email || '')) err('VALIDATION', 'המייל לא תקין', 'email'); const sys = sysById(b.systemId); alerts.push({ id: nextId++, systemId: sys.id, systemName: sys.name, email: b.email, status: 'pending', sentCount: 0, lastSentAt: null, lastError: '' }); return {}; }
  if (s[0] === 'alerts' && s[1] === 'run') return { checked: alerts.filter((a) => a.status === 'active').length, sent: 0 };
  if (s[0] === 'alerts' && s[1]) {
    const a = alerts.find((x) => x.id === Number(s[1]));
    if (method === 'DELETE') { alerts.splice(alerts.indexOf(a), 1); return {}; }
    if (b.action === 'pause') a.status = 'paused';
    if (b.action === 'resume') a.status = 'active';
    return a;
  }
  // יומן, בריאות, חשבון
  if (M('GET', /^\/(admin\/)?health$/)) return { ...health(), settings, cronUrl: 'https://smti.uk/sms/api/v2/cron/••••••••' };
  if (M('GET', /^\/(admin\/)?events$/)) { const q = new URLSearchParams(qs); if (q.get('before')) return []; return events.filter((e) => (!q.get('level') || e.level === q.get('level')) && (!q.get('kind') || e.kind === q.get('kind'))).map((e) => (p.startsWith('/admin') ? { ...e, ownerName: 'משה כהן' } : e)); }
  if (M('POST', /^\/(admin\/)?mail\/test$/)) { if (!/^\S+@\S+\.\S+$/.test(b.to || '')) err('VALIDATION', 'המייל לא תקין', 'to'); events.unshift({ id: nextId++, level: 'info', kind: 'mail', message: 'נשלח מייל בדיקה אל ' + b.to, at: Date.now(), detail: '{"resendId":"re_demo_test"}' }); return { sent: true }; }
  if (M('POST', /^\/admin\/alerts\/run$/)) return { checked: 1, sent: 0 };
  if (M('GET', /^\/account\/logins$/)) return logins;
  if (M('GET', /^\/account\/sessions$/)) return { sessions: [{ current: true, userAgent: navigator.userAgent, ip: '203.0.113.20', lastSeenAt: Date.now() }, { current: false, userAgent: 'Mozilla/5.0 (iPhone) Safari/605', ip: '203.0.113.31', lastSeenAt: NOW - 2 * D }] };
  if (method === 'POST' && s[0] === 'account') {
    if (s[1] === 'profile') { me.user.name = b.name; users[0].name = b.name; }
    if (s[1] === 'password' && (b.password || '').length < 8) err('VALIDATION', 'הסיסמה קצרה מדי (לפחות 8 תווים)', 'password');
    if (s[1] === 'email' && !s[2] && !/^\S+@\S+\.\S+$/.test(b.email || '')) err('VALIDATION', 'המייל לא תקין', 'email');
    if (s[2] === 'verify') me.user.email = b.email;
    return {};
  }
  // ניהול
  if (M('GET', /^\/admin\/users$/)) return users.map((u) => ({ ...u }));
  if (M('POST', /^\/admin\/users$/)) { if (!b.name) err('VALIDATION', 'יש להזין שם', 'name'); users.push({ ...b, id: nextId++, createdAt: Date.now(), lastLoginAt: null, systems: 0, shares: 0, legacy: false }); return {}; }
  if (s[0] === 'admin' && s[1] === 'users' && s[2]) { const u = users.find((x) => x.id === Number(s[2])); if (method === 'DELETE') users.splice(users.indexOf(u), 1); else Object.assign(u, b); return {}; }
  if (M('PUT', /^\/admin\/settings$/)) { Object.assign(settings, b); return settings; }
  err('NOT_FOUND', 'הנתיב לא קיים בהדגמה');
}
function pushOut(sid, b) {
  const phones = (b.phones || []).map((x) => String(x).trim()).filter(Boolean);
  if (!phones.length) err('VALIDATION', 'יש להזין מספר', 'phones');
  if (!b.message) err('VALIDATION', 'יש לכתוב הודעה', 'message');
  for (const ph of phones) { if (!/^0\d{8,9}$/.test(norm(ph))) err('VALIDATION', 'מספר טלפון לא תקין: ' + ph, 'phones'); const m = { dir: 'out', phone: norm(ph), text: b.message, time: stamp(Date.now()), status: 'PENDING' }; m.id = fnv(m); msgs[sid].push(m); }
  return { sent: phones.length };
}

window.SMT_DEMO = async (method, path, body) => {
  await sleep(120 + Math.random() * 200);
  try { return JSON.parse(JSON.stringify(await handle(method, path, body || {}))); }
  catch (e) {
    const x = new Error(e.message); x.code = e.code || 'INTERNAL_ERROR'; x.field = e.field;
    // ApiErr של הממשק מזוהה לפי instanceof, לכן עוטפים כאן בצורה תואמת דרך window.SMT_ERR
    throw window.SMT_ERR ? new window.SMT_ERR({ code: x.code, message: x.message, field: x.field }, 400) : x;
  }
};
})();
