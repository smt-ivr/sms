/* SMS v2 - ממשק המשתמש. מדבר עם /sms/api/v2 (או עם שרת הדגמה כש-window.SMT_DEMO מוגדר) */
(() => {
'use strict';

// ==========================================
//  כלים
// ==========================================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PERMANENT = 253402300799000;

const P = {
  chat: 'M4 5h16v11H8l-4 4z',
  sys: 'M4 5h16v5H4zM4 14h16v5H4zM7 7.5h.01M7 16.5h.01',
  key: 'M14 10a4 4 0 1 0-3.5 3.97L9 15.5V18h2.5v2H14v-2.5l1.03-1.03A4 4 0 0 0 14 10zM15 9h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 20a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M18 13.5a6 6 0 0 1 4 6.5',
  block: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  log: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.6 14H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9c.3.6.9 1 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  menu: 'M4 7h16M4 12h16M4 17h16',
  back: 'M10 6l6 6-6 6',
  send: 'M4 12l16-8-6 16-3-7z',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  trash: 'M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  x: 'M6 6l12 12M18 6L6 18',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01',
  warn: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  check: 'M5 12l5 5 9-10',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  contact: 'M5 4h14v16H5zM12 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 16a4 4 0 0 1 8 0',
  hide: 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.6M6.3 7.4C3.6 9.2 2 12 2 12s4 7 10 7c1.7 0 3.2-.5 4.5-1.2',
};
const ic = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name]}"/></svg>`;

function normalizePhone(p) {
  let d = String(p ?? '').replace(/\D/g, '');
  if (d.startsWith('972')) d = '0' + d.slice(3);
  return d;
}
const isPhoneLike = (v) => { const t = String(v ?? '').trim(); return /\d/.test(t) && /^[\d+\-\s().]+$/.test(t); };
const senderKey = (v) => { const t = String(v ?? '').trim(); return isPhoneLike(t) ? normalizePhone(t) : t.toLowerCase(); };
const showPhone = (v) => (isPhoneLike(v) ? normalizePhone(v) : String(v ?? ''));
const canReplyTo = (v) => isPhoneLike(v) && /^\d{9,12}$/.test(normalizePhone(v));
// אותה טביעת אצבע כמו בשרת (v2/ym.js)
function msgKey(m) {
  const s = `${m.dir}|${m.phone}|${m.time}|${m.text}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36) + s.length.toString(36);
}
const parseTime = (t) => { const d = new Date(String(t || '').replace(' ', 'T')); return isNaN(d) ? 0 : d.getTime(); };
const pad = (n) => String(n).padStart(2, '0');
function fmtWhen(ms) {
  if (!ms) return '';
  const d = new Date(ms), n = new Date();
  if (d.toDateString() === n.toDateString()) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const y = new Date(n); y.setDate(n.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'אתמול';
  if (n - d < 6 * 864e5) return d.toLocaleDateString('he-IL', { weekday: 'long' });
  return d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' });
}
const fmtFull = (ms) => (ms ? new Date(ms).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const fmtDay = (ms) => {
  const d = new Date(ms), n = new Date();
  if (d.toDateString() === n.toDateString()) return 'היום';
  const y = new Date(n); y.setDate(n.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'אתמול';
  return d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' });
};
const fmtExpiry = (ms) => (ms >= PERMANENT ? 'ללא הגבלת זמן' : fmtFull(ms));
const linkify = (s) => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
const initials = (name, phone) => {
  if (name) return esc(name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join(''));
  const p = showPhone(phone);
  return esc(isPhoneLike(phone) ? p.slice(-2) : p.slice(0, 2).toUpperCase());
};

// ==========================================
//  API
// ==========================================
class ApiErr extends Error {
  constructor(e, status) { super(e.message || 'שגיאה'); this.code = e.code; this.field = e.field; this.status = status; this.extra = e; }
}
window.SMT_ERR = ApiErr;
async function api(method, path, body) {
  if (window.SMT_DEMO) return window.SMT_DEMO(method, path, body);
  let res, data;
  try {
    res = await fetch('/sms/api/v2' + path, {
      method, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-SMT': '1' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) { throw new ApiErr({ code: 'NETWORK', message: 'אין חיבור לשרת. בדקו את החיבור לאינטרנט' }, 0); }
  try { data = await res.json(); } catch (e) { throw new ApiErr({ code: 'BAD_RESPONSE', message: `תשובה לא צפויה מהשרת (${res.status})` }, res.status); }
  if (!data.ok) {
    const err = new ApiErr(data.error || {}, res.status);
    if (err.code === 'UNAUTHENTICATED' && S.me) { S.me = null; toast('החיבור פג, יש להתחבר מחדש', 'bad'); renderAuth(); }
    throw err;
  }
  return data.data;
}

// ==========================================
//  מצב
// ==========================================
const S = {
  me: null,            // { kind, user?, share? }
  systems: [],
  sysId: null,
  contacts: new Map(), // key -> {name, phone, notes}
  view: 'inbox',
  inbox: null,         // { messages, convs, problems, counts, sig }
  active: null,        // מפתח השיחה הפתוחה
  convLimit: 60,
  msgLimit: 200,
  q: '',
  directToken: {},     // sysId -> token (מצב ישיר בלבד)
  poll: null,
};
const isUser = () => S.me && S.me.kind === 'user';
const isAdmin = () => S.me && S.me.kind === 'admin';
const isShare = () => S.me && S.me.kind === 'share';
// הרשאות שהמנהל קבע למשתמש (ברירת מחדל: מותר)
const can = (f) => isUser() && !!S.me.user.features && S.me.user.features[f] !== false;
const store = { get(k) { try { return localStorage.getItem('smt2:' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('smt2:' + k, v); } catch (e) {} } };

// ==========================================
//  הודעות קופצות, חלונות, כפתורים עסוקים
// ==========================================
function toast(msg, type = '', action) {
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.innerHTML = `<span class="grow">${esc(msg)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.className = 'btn sm'; b.style.cssText = 'background:transparent;color:#fff;border-color:#ffffff55';
    b.innerHTML = ic('undo') + esc(action.label);
    b.onclick = () => { t.remove(); action.run(); };
    t.appendChild(b);
  }
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), action ? 7000 : 4500);
}
const errMsg = (e) => (e instanceof ApiErr ? e.message : 'שגיאה לא צפויה');

async function busy(btn, fn) {
  if (!btn || btn.disabled) return;
  const html = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spin"></span>${btn.dataset.busy ? esc(btn.dataset.busy) : ''}`;
  try { return await fn(); }
  finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = html; } }
}

// modal({ title, body, ok, okClass, wide, onOk(el) -> false כדי להשאיר פתוח, onOpen(el) })
function modal(o) {
  const root = $('#modal-root');
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="dlg ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
    <div class="dlg-h"><h3>${esc(o.title)}</h3><button class="ic" data-x aria-label="סגירה">${ic('x')}</button></div>
    <div class="dlg-b">${o.body}<div class="err hidden" data-err></div></div>
    ${o.ok === null ? '' : `<div class="dlg-f"><button class="btn" data-x>${esc(o.cancel || 'ביטול')}</button><button class="btn ${o.okClass || 'primary'}" data-ok>${esc(o.ok || 'שמירה')}</button></div>`}
  </div>`;
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-x]')) close(); });
  const errEl = $('[data-err]', ov);
  ov.showError = (e) => {
    errEl.textContent = errMsg(e); errEl.classList.remove('hidden');
    $$('.field', ov).forEach((f) => f.style.borderColor = '');
    if (e && e.field) { const f = $(`[name="${e.field}"]`, ov); if (f) { f.style.borderColor = 'var(--bad)'; f.focus(); } }
  };
  const okBtn = $('[data-ok]', ov);
  if (okBtn) okBtn.onclick = () => busy(okBtn, async () => {
    errEl.classList.add('hidden');
    try { if ((await o.onOk(ov)) !== false) close(); }
    catch (e) { ov.showError(e); }
  });
  ov.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && okBtn) okBtn.click(); });
  root.appendChild(ov);
  ov.close = close;
  if (o.onOpen) o.onOpen(ov);
  setTimeout(() => { const f = $('input:not([type=checkbox]),textarea,select', ov); if (f && !o.noFocus) f.focus(); }, 30);
  return ov;
}
function confirmBox(title, text, ok = 'אישור', danger = true) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({ title, body: `<p style="margin:0">${text}</p>`, ok, okClass: danger ? 'primary danger' : 'primary', noFocus: true, onOk: () => { done = true; resolve(true); } });
    const obs = new MutationObserver(() => { if (!m.isConnected) { obs.disconnect(); if (!done) resolve(false); } });
    obs.observe($('#modal-root'), { childList: true });
  });
}
const val = (root, name) => { const el = $(`[name="${name}"]`, root); return el ? (el.type === 'checkbox' ? el.checked : el.value.trim()) : ''; };
async function copyText(text, label = 'הועתק') {
  try { await navigator.clipboard.writeText(text); toast(label, 'ok'); }
  catch (e) { modal({ title: 'העתקה', body: `<input class="field ltr" value="${esc(text)}" readonly onfocus="this.select()">`, ok: null }); }
}

// ==========================================
//  מסך כניסה
// ==========================================
const PHONE_ART = `<svg class="phone" viewBox="0 0 360 330" role="img" aria-label="טלפון עם הודעות">
  <ellipse cx="180" cy="312" rx="120" ry="12" fill="#0f2f8f" opacity=".45"/>
  <rect x="98" y="14" width="164" height="296" rx="30" fill="#0b1b4d"/>
  <rect x="106" y="24" width="148" height="276" rx="22" fill="#eef3ff"/>
  <rect x="106" y="24" width="148" height="44" rx="22" fill="#ffffff"/><rect x="106" y="50" width="148" height="18" fill="#ffffff"/>
  <circle cx="128" cy="46" r="11" fill="#c7d6ff"/><rect x="146" y="40" width="58" height="7" rx="3.5" fill="#1d4ed8"/><rect x="146" y="51" width="38" height="5" rx="2.5" fill="#9fb3e6"/>
  <rect x="116" y="82" width="96" height="34" rx="12" fill="#ffffff"/><rect x="124" y="92" width="70" height="6" rx="3" fill="#c3cde4"/><rect x="124" y="103" width="48" height="6" rx="3" fill="#c3cde4"/>
  <rect x="150" y="126" width="94" height="30" rx="12" fill="#1d4ed8"/><rect x="160" y="137" width="64" height="6" rx="3" fill="#8fb0ff"/>
  <rect x="116" y="166" width="110" height="44" rx="12" fill="#ffffff"/><rect x="124" y="176" width="88" height="6" rx="3" fill="#c3cde4"/><rect x="124" y="187" width="74" height="6" rx="3" fill="#c3cde4"/><rect x="124" y="198" width="40" height="6" rx="3" fill="#c3cde4"/>
  <rect x="160" y="220" width="84" height="30" rx="12" fill="#1d4ed8"/><rect x="170" y="231" width="50" height="6" rx="3" fill="#8fb0ff"/>
  <rect x="114" y="266" width="104" height="22" rx="11" fill="#ffffff"/><circle cx="234" cy="277" r="11" fill="#1d4ed8"/>
  <path d="M229 277l9-4-3 9-1.5-3.5z" fill="#fff"/>
  <g transform="translate(262 70)"><rect width="78" height="50" rx="14" fill="#ffffff"/><path d="M16 50l-8 12 18-12z" fill="#ffffff"/><rect x="12" y="14" width="54" height="7" rx="3.5" fill="#1d4ed8"/><rect x="12" y="28" width="36" height="7" rx="3.5" fill="#c3cde4"/></g>
  <g transform="translate(18 150)"><rect width="74" height="44" rx="14" fill="#2f63ea"/><path d="M58 44l10 12-20-12z" fill="#2f63ea"/><rect x="12" y="13" width="50" height="6" rx="3" fill="#dbe6ff"/><rect x="12" y="25" width="30" height="6" rx="3" fill="#dbe6ff"/></g>
</svg>`;

let authMode = 'code';
let authEmail = '';
function renderAuth(mode) {
  if (mode) authMode = mode;
  stopPoll();
  const forms = {
    login: `
      <h2>כניסה לחשבון</h2><p class="sub">ניהול הודעות SMS מכל המערכות שלך במקום אחד</p>
      <div class="tabs"><button class="on" data-mode="login">מייל וסיסמה</button><button data-mode="code">כניסה עם קוד</button></div>
      <div class="fg"><label class="lb" for="a-email">מייל</label><input class="field ltr" id="a-email" name="email" type="email" autocomplete="email" placeholder="name@example.com"></div>
      <div class="fg"><label class="lb" for="a-pass">סיסמה</label><input class="field" id="a-pass" name="password" type="password" autocomplete="current-password"></div>
      <button class="btn primary block" data-go="login">כניסה</button>
      <div class="auth-foot"><button class="linkbtn" data-mode="forgot">שכחתי סיסמה</button><button class="linkbtn" data-mode="signup">אין לך חשבון? פתיחת חשבון</button></div>
      <div class="or">או</div>
      <button class="btn block" data-go="smt">${ic('shield')} כניסה מהאזור האישי של SMT</button>`,
    code: `
      <h2>כניסה עם קוד</h2><p class="sub">קוד אישי מהמערכת הקודמת, או קוד גישה שקיבלת</p>
      <div class="tabs"><button data-mode="login">מייל וסיסמה</button><button class="on" data-mode="code">כניסה עם קוד</button></div>
      <div class="fg"><label class="lb" for="a-code">קוד</label><input class="field ltr mono" id="a-code" name="code" autocomplete="one-time-code" placeholder="הקלידו את הקוד"></div>
      <button class="btn primary block" data-go="code">כניסה</button>
      <div class="auth-foot"><button class="linkbtn" data-mode="signup">פתיחת חשבון חדש</button><button class="linkbtn" data-mode="admin">ניהול הרשת</button></div>`,
    signup: `
      <h2>פתיחת חשבון</h2><p class="sub">נשלח אליך קוד אימות למייל</p>
      <div class="fg"><label class="lb" for="a-name">שם מלא / שם העסק</label><input class="field" id="a-name" name="name" autocomplete="name"></div>
      <div class="fg"><label class="lb" for="a-semail">מייל</label><input class="field ltr" id="a-semail" name="email" type="email" autocomplete="email" placeholder="name@example.com"></div>
      <div class="fg"><label class="lb" for="a-spass">סיסמה</label><input class="field" id="a-spass" name="password" type="password" autocomplete="new-password"><div class="hint">לפחות 8 תווים</div></div>
      <button class="btn primary block" data-go="signup">שליחת קוד אימות</button>
      <div class="auth-foot"><button class="linkbtn" data-mode="login">כבר יש לך חשבון? כניסה</button></div>`,
    verify: `
      <h2>אימות המייל</h2><p class="sub">שלחנו קוד בן 6 ספרות אל <b class="ltr">${esc(authEmail)}</b></p>
      <div class="fg"><input class="field codein ltr" name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" aria-label="קוד אימות"></div>
      <button class="btn primary block" data-go="verify">אימות ופתיחת החשבון</button>
      <div class="auth-foot"><button class="linkbtn" data-mode="signup">חזרה</button></div>`,
    forgot: `
      <h2>איפוס סיסמה</h2><p class="sub">נשלח קוד למייל של החשבון</p>
      <div class="fg"><label class="lb" for="a-femail">מייל</label><input class="field ltr" id="a-femail" name="email" type="email" autocomplete="email" value="${esc(authEmail)}"></div>
      <button class="btn primary block" data-go="forgot">שליחת קוד</button>
      <div class="auth-foot"><button class="linkbtn" data-mode="login">חזרה לכניסה</button></div>`,
    reset: `
      <h2>סיסמה חדשה</h2><p class="sub">אם המייל <b class="ltr">${esc(authEmail)}</b> רשום, נשלח אליו קוד</p>
      <div class="fg"><label class="lb">קוד מהמייל</label><input class="field codein ltr" name="code" inputmode="numeric" maxlength="6" placeholder="000000"></div>
      <div class="fg"><label class="lb" for="a-npass">סיסמה חדשה</label><input class="field" id="a-npass" name="password" type="password" autocomplete="new-password"><div class="hint">לפחות 8 תווים</div></div>
      <button class="btn primary block" data-go="reset">שמירה וכניסה</button>
      <div class="auth-foot"><button class="linkbtn" data-mode="forgot">שליחת קוד חדש</button></div>`,
    admin: `
      <h2>ניהול הרשת</h2><p class="sub">כניסה למנהל המערכת</p>
      <div class="fg"><label class="lb" for="a-apass">סיסמת מנהל</label><input class="field" id="a-apass" name="password" type="password" autocomplete="current-password"></div>
      <button class="btn primary block" data-go="admin">כניסה</button>
      <div class="or">או</div>
      <button class="btn block" data-go="smt-admin">${ic('shield')} כניסה כבעלים מהאזור האישי</button>
      <div class="auth-foot"><button class="linkbtn" data-mode="login">חזרה</button></div>`,
  };
  $('#app').innerHTML = `<div class="auth">
    <section class="auth-art"><div class="brandmark"><i>SMT</i> S.M.T הודעות <span style="background:#fff;color:var(--brand);border-radius:999px;padding:2px 10px;font-size:13px">גרסה חדשה</span></div>
      <div><h1>כל ההודעות שלך, מסודרות</h1><p>שיחות, שליחה, קודי גישה לשיתוף והתראות במייל, מכל מערכות ימות המשיח שלך.</p></div>${PHONE_ART}</section>
    <section class="auth-form"><form class="auth-box" novalidate>${forms[authMode]}<div class="err hidden" data-err></div></form></section></div>`;
  const form = $('.auth-box');
  form.addEventListener('submit', (e) => { e.preventDefault(); const b = $('[data-go]', form); if (b) b.click(); });
  $$('[data-mode]', form).forEach((b) => b.onclick = (e) => { e.preventDefault(); renderAuth(b.dataset.mode); });
  $$('[data-go]', form).forEach((b) => b.onclick = (e) => { e.preventDefault(); busy(b, () => authAction(b.dataset.go, form)); });
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = $('[data-go]', form); if (b) b.click(); } });
  const f = $('input', form); if (f) f.focus();
}

async function authAction(go, form) {
  const err = $('[data-err]', form);
  err.classList.add('hidden');
  $$('.field', form).forEach((f) => f.style.borderColor = '');
  const v = (n) => val(form, n);
  try {
    if (go === 'login') await api('POST', '/auth/login', { email: v('email'), password: v('password') });
    if (go === 'code') await api('POST', '/auth/code', { code: v('code') });
    if (go === 'admin') await api('POST', '/auth/admin', { password: v('password') });
    if (go === 'signup') { authEmail = v('email'); await api('POST', '/auth/signup', { name: v('name'), email: v('email'), password: v('password') }); return renderAuth('verify'); }
    if (go === 'verify') await api('POST', '/auth/signup/verify', { email: authEmail, code: v('code') });
    if (go === 'forgot') { authEmail = v('email'); await api('POST', '/auth/password/forgot', { email: authEmail }); return renderAuth('reset'); }
    if (go === 'reset') await api('POST', '/auth/password/reset', { email: authEmail, code: v('code'), password: v('password') });
    if (go === 'smt' || go === 'smt-admin') await smtLogin(go === 'smt-admin');
    await boot();
  } catch (e) {
    err.textContent = errMsg(e); err.classList.remove('hidden');
    if (e.field) { const f = $(`[name="${e.field}"]`, form); if (f) { f.style.borderColor = 'var(--bad)'; f.focus(); } }
  }
}

// כניסה מהאזור האישי של SMT (smti.uk/my): האזור האישי נותן אישור חתום לדקה אחת
async function smtLogin(admin) {
  if (window.SMT_DEMO) return api('POST', '/auth/smt', { admin });
  let pass;
  try {
    const r = await fetch('/my/api/pass', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: 'sms' }), credentials: 'same-origin', signal: AbortSignal.timeout(8000) });
    pass = (await r.json()).pass;
  } catch (e) { /* ממשיכים להודעה למטה */ }
  if (!pass) throw new ApiErr({ code: 'SMT', message: 'צריך להיות מחוברים קודם לאזור האישי: smti.uk/my' });
  return api('POST', '/auth/smt', { pass, admin });
}

// ==========================================
//  מבנה האפליקציה
// ==========================================
function navItems() {
  if (isAdmin()) return [['admin-users', 'users', 'משתמשים'], ['admin-events', 'log', 'יומן מערכת'], ['admin-settings', 'gear', 'הגדרות ומצב']];
  if (isShare()) return [['inbox', 'chat', 'הודעות']];
    return [
    ['inbox', 'chat', 'הודעות'], ['systems', 'sys', 'מערכות'], ['shares', 'key', 'קודי גישה'],
    ['contacts', 'contact', 'אנשי קשר'], ['blocked', 'block', 'רשימה שחורה'],
    ['alerts', 'bell', 'התראות במייל'], ['activity', 'log', 'יומן ופעילות'], ['account', 'user', 'החשבון שלי'],
  ].filter(([v]) => ['inbox', 'account'].includes(v) || can(v));
}
const TITLES = { inbox: 'הודעות', systems: 'מערכות', shares: 'קודי גישה', contacts: 'אנשי קשר', blocked: 'רשימה שחורה', alerts: 'התראות במייל', activity: 'יומן ופעילות', account: 'החשבון שלי', 'admin-users': 'משתמשים', 'admin-events': 'יומן מערכת', 'admin-settings': 'הגדרות ומצב' };

function renderShell() {
  const who = isAdmin() ? '<b>ניהול הרשת</b>מנהל מערכת'
    : isShare() ? `<b>${esc(S.me.share.label || 'קוד גישה')}</b><span class="mono ltr">${esc(S.me.share.code)}</span> · ${esc(S.me.share.system)}`
    : `<b>${esc(S.me.user.name)}</b><span class="ltr">${esc(S.me.user.email || '')}</span>`;
  $('#app').innerHTML = `<div class="shell">
    <div class="backdrop" data-close></div>
    <aside class="side"><div class="brandmark"><i>SMT</i> S.M.T הודעות</div>
      ${navItems().map(([v, i, t]) => `<button class="nav" data-view="${v}">${ic(i)}<span>${t}</span></button>`).join('')}
      <div class="sp"></div>
      <a class="nav" href="/sms/${isAdmin() ? 'manage-tokens' : ''}" style="text-decoration:none;font-size:14px">${ic('undo')}<span>מעבר לגרסה הקודמת</span></a>
      <div class="who">${who}</div>
      <button class="nav" data-logout>${ic('out')}<span>יציאה</span></button>
    </aside>
    <main class="main">
      ${window.SMT_DEMO ? '<div class="demo">תצוגת הדגמה · הנתונים לדוגמה בלבד ואינם נשמרים</div>' : ''}
      <header class="top"><button class="ic menu-btn" data-menu aria-label="תפריט">${ic('menu')}</button><h1 id="title"></h1><div id="top-acts" class="row"></div></header>
      <div id="view" class="page"></div>
    </main></div>`;
  const shell = $('.shell');
  $$('[data-view]').forEach((b) => b.onclick = () => { shell.classList.remove('open'); go(b.dataset.view); });
  $('[data-menu]').onclick = () => shell.classList.add('open');
  $('[data-close]').onclick = () => shell.classList.remove('open');
  $('[data-logout]').onclick = async () => { try { await api('POST', '/auth/logout'); } catch (e) {} S.me = null; S.inbox = null; renderAuth('code'); };
}

function go(view, replace) {
  const allowed = navItems().map((n) => n[0]);
  if (!allowed.includes(view)) view = allowed[0];
  S.view = view;
  if (location.hash !== '#' + view) history[replace ? 'replaceState' : 'pushState'](null, '', '#' + view);
  $$('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  $('#title').textContent = TITLES[view];
  $('#top-acts').innerHTML = '';
  const el = $('#view');
  el.className = view === 'inbox' ? 'inbox-host' : 'page';
  el.style.cssText = view === 'inbox' ? 'flex:1;display:flex;overflow:hidden' : '';
  if (view !== 'inbox') stopPoll();
  (VIEWS[view] || VIEWS.inbox)(el);
}
window.addEventListener('popstate', () => { if (S.me) go(location.hash.slice(1) || navItems()[0][0], true); });

// טעינה עם שלד ושגיאה עם "נסו שוב"
async function load(el, fn, render) {
  el.innerHTML = `<div class="wrap"><div class="card card-b">${'<div class="skel"></div>'.repeat(5)}</div></div>`;
  try { render(await fn()); }
  catch (e) {
    if (!el.isConnected) return;
    el.innerHTML = `<div class="wrap"><div class="card"><div class="empty">${ic('warn')}<b>הטעינה נכשלה</b>${esc(errMsg(e))}<div style="margin-top:14px"><button class="btn" data-retry>${ic('refresh')} נסו שוב</button></div></div></div></div>`;
    $('[data-retry]', el).onclick = () => load(el, fn, render);
  }
}

async function loadSystems() { S.systems = await api('GET', '/systems'); return S.systems; }
async function loadContacts() {
  const list = await api('GET', '/contacts');
  S.contacts = new Map(list.map((c) => [c.key, c]));
  return list;
}
const contactName = (phone) => { const c = S.contacts.get(senderKey(phone)); return c ? c.name : ''; };

// ==========================================
//  הודעות
// ==========================================
function stopPoll() { if (S.poll) { clearInterval(S.poll); S.poll = null; } }

// במצב ישיר: הדפדפן פונה לימות המשיח בעצמו
async function ymDirect(action, token, params) {
  const u = new URL('https://www.call2all.co.il/ym/api/' + action);
  Object.entries({ ...params, token }).forEach(([k, v]) => u.searchParams.set(k, v));
  let r;
  try { r = await fetch(u.toString()); } catch (e) { throw new ApiErr({ code: 'UPSTREAM_UNREACHABLE', message: 'אין תקשורת עם ימות המשיח' }); }
  const d = await r.json().catch(() => null);
  if (!d || d.responseStatus !== 'OK') throw new ApiErr({ code: 'UPSTREAM_REJECTED', message: d && d.message ? 'ימות המשיח: ' + d.message : 'ימות המשיח דחו את הבקשה' });
  return d;
}
const normIn = (rows) => (rows || []).map((r) => ({ dir: 'in', phone: String(r.source ?? ''), text: String(r.message ?? ''), time: String(r.receive_date ?? ''), status: '' }));
const normOut = (rows) => (rows || []).map((r) => ({ dir: 'out', phone: String(r.To ?? ''), text: String(r.Message ?? ''), time: String(r.Time ?? ''), status: String(r.DeliveryReport ?? '') }));
function applyFilters(msgs, f) {
  const blocked = new Set(f.blocked.map((b) => b.key));
  const hidMsg = new Set(f.hidden.filter((h) => h.kind === 'msg').map((h) => h.key));
  const hidConv = new Map(f.hidden.filter((h) => h.kind === 'conv').map((h) => [h.key, h.upto]));
  let nb = 0, nh = 0;
  const out = msgs.filter((m) => {
    const k = senderKey(m.phone);
    if (blocked.has(k)) { nb++; return false; }
    if (hidMsg.has(m.id) || (hidConv.has(k) && m.time <= hidConv.get(k))) { nh++; return false; }
    return true;
  });
  return { messages: out, counts: { blocked: nb, hidden: nh } };
}

async function fetchMessages() {
  if (isShare()) return api('GET', '/share/messages');
  const sys = S.systems.find((s) => s.id === S.sysId);
  if (S.me.user.mode === 'direct' && sys) {
    if (!S.directToken[sys.id]) S.directToken[sys.id] = (await api('GET', `/systems/${sys.id}/token`)).token;
    const tok = S.directToken[sys.id];
    const [a, b, f] = await Promise.allSettled([ymDirect('GetIncomingSms', tok, { limit: 3000 }), ymDirect('GetSmsOutLog', tok, { limit: 3000 }), api('GET', `/systems/${sys.id}/filters`)]);
    const problems = [];
    if (a.status === 'rejected') problems.push({ part: 'incoming', message: errMsg(a.reason) });
    if (b.status === 'rejected') problems.push({ part: 'outgoing', message: errMsg(b.reason) });
    const all = [...(a.value ? normIn(a.value.rows) : []), ...(b.value ? normOut(b.value.rows) : [])].map((m) => ({ ...m, id: msgKey(m) }));
    const filt = f.value || { hidden: [], blocked: [] };
    return { ...applyFilters(all, filt), problems, canSend: true };
  }
  return api('GET', `/systems/${S.sysId}/messages`);
}

function buildConvs(messages) {
  const map = new Map();
  for (const m of messages) {
    const k = senderKey(m.phone);
    if (!k) continue;
    if (!map.has(k)) map.set(k, { key: k, phone: showPhone(m.phone), msgs: [] });
    map.get(k).msgs.push(m);
  }
  for (const c of map.values()) {
    c.msgs.sort((a, b) => parseTime(a.time) - parseTime(b.time));
    c.last = c.msgs[c.msgs.length - 1];
    c.lastAt = c.last ? parseTime(c.last.time) : 0;
  }
  // קוד גישה מוגבל: מציגים את השולחים המורשים גם בלי הודעות
  if (isShare() && S.me.share.restricted) {
    for (const p of S.me.share.phones) { const k = senderKey(p); if (!map.has(k)) map.set(k, { key: k, phone: showPhone(p), msgs: [], lastAt: 0 }); }
  }
  return [...map.values()].sort((a, b) => b.lastAt - a.lastAt);
}

const VIEWS = {};

VIEWS.inbox = async (el) => {
  el.innerHTML = `<div class="inbox"><section class="convs"><div class="convs-h"></div><div class="convs-l"></div><div class="convs-f"></div></section><section class="chat"></section></div>`;
  if (isUser()) {
    try { await Promise.all([S.systems.length ? null : loadSystems(), S.contacts.size || !can('contacts') ? null : loadContacts().catch(() => {})]); }
    catch (e) { el.innerHTML = `<div class="page"><div class="wrap card"><div class="empty">${ic('warn')}<b>הטעינה נכשלה</b>${esc(errMsg(e))}</div></div></div>`; return; }
    if (!S.systems.length) {
      el.innerHTML = `<div class="page"><div class="wrap"><div class="card"><div class="empty">${ic('sys')}<b>עדיין אין מערכות</b>${can('systems') ? `כדי לראות הודעות, מחברים מערכת של ימות המשיח.<div style="margin-top:16px"><button class="btn primary" data-add>${ic('plus')} חיבור מערכת</button></div>` : 'עדיין לא חוברה מערכת לחשבון.'}</div></div></div></div>`;
      const ab = $('[data-add]', el); if (ab) ab.onclick = () => systemModal();
      return;
    }
    const saved = Number(store.get('sys'));
    if (!S.systems.some((s) => s.id === S.sysId)) S.sysId = S.systems.some((s) => s.id === saved) ? saved : S.systems[0].id;
  }
  $('#top-acts').innerHTML = `<button class="ic" data-refresh aria-label="רענון">${ic('refresh')}</button>`;
  $('[data-refresh]').onclick = (e) => busy(e.currentTarget, () => refreshInbox(false));
  renderConvHead();
  renderChat();
  await refreshInbox(false);
  stopPoll();
  S.poll = setInterval(() => { if (document.visibilityState === 'visible' && S.view === 'inbox') refreshInbox(true); }, 20000);
};

function renderConvHead() {
  const h = $('.convs-h');
  if (!h) return;
  const sysSel = isUser() && S.systems.length > 1
    ? `<div class="syspick"><select class="field" id="sys-pick" aria-label="מערכת">${S.systems.map((s) => `<option value="${s.id}" ${s.id === S.sysId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>` : '';
  const shareInfo = isShare() ? `<div class="banner info" style="margin:0">${ic('key')}<div>${esc(S.me.share.system)} · ${S.me.share.permanent ? 'ללא הגבלת זמן' : 'בתוקף עד ' + esc(fmtFull(S.me.share.expiresAt))}${S.me.share.restricted ? ' · מוגבל לשולחים מסוימים' : ''}</div></div>` : '';
  const canNew = can('send') || (isShare() && S.me.share.permissions.send);
  h.innerHTML = `${shareInfo}${sysSel}<div class="row"><div class="search grow">${ic('search')}<input class="field" id="conv-q" placeholder="חיפוש מספר, שם או טקסט" value="${esc(S.q)}" aria-label="חיפוש"></div>${canNew ? `<button class="ic" data-new aria-label="הודעה חדשה" title="הודעה חדשה" style="border:1px solid var(--line)">${ic('edit')}</button>` : ''}</div>`;
  const pick = $('#sys-pick');
  if (pick) pick.onchange = () => { S.sysId = Number(pick.value); store.set('sys', S.sysId); S.active = null; S.inbox = null; renderConvList(); renderChat(); refreshInbox(false); };
  const q = $('#conv-q');
  let t;
  q.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.q = q.value.trim(); S.convLimit = 60; renderConvList(); }, 150); };
  const nb = $('[data-new]', h);
  if (nb) nb.onclick = newMessageModal;
}

async function refreshInbox(silent) {
  const list = $('.convs-l');
  if (!silent && list && !S.inbox) list.innerHTML = '<div style="padding:12px 14px">' + '<div class="skel" style="height:40px"></div>'.repeat(8) + '</div>';
  const forSys = S.sysId;
  try {
    const data = await fetchMessages();
    if (forSys !== S.sysId || S.view !== 'inbox') return;
    const sig = data.messages.length + ':' + data.messages.map((m) => m.id).join(',').slice(-4000) + JSON.stringify(data.counts) + (data.problems || []).length;
    if (silent && S.inbox && S.inbox.sig === sig) return;
    S.inbox = { ...data, sig, convs: buildConvs(data.messages) };
    renderConvList();
    renderChat(true);
  } catch (e) {
    if (silent) return;
    if (list) list.innerHTML = `<div class="empty">${ic('warn')}<b>ההודעות לא נטענו</b>${esc(errMsg(e))}<div style="margin-top:12px"><button class="btn sm" data-retry>${ic('refresh')} נסו שוב</button></div></div>`;
    const r = list && $('[data-retry]', list);
    if (r) r.onclick = () => refreshInbox(false);
  }
}

function renderConvList() {
  const list = $('.convs-l'), foot = $('.convs-f');
  if (!list || !S.inbox) return;
  const q = S.q.toLowerCase();
  const all = S.inbox.convs.filter((c) => !q || c.phone.toLowerCase().includes(q) || contactName(c.phone).toLowerCase().includes(q) || c.msgs.some((m) => m.text.toLowerCase().includes(q)));
  const shown = all.slice(0, S.convLimit);
  const problems = (S.inbox.problems || []).map((p) => `<div class="banner warn" style="margin:10px 12px 0">${ic('warn')}<div>${p.part === 'incoming' ? 'ההודעות הנכנסות' : 'ההודעות היוצאות'} לא נטענו: ${esc(p.message)}</div></div>`).join('');
  list.innerHTML = problems + (shown.length ? shown.map((c) => {
    const name = contactName(c.phone);
    const last = c.last;
    return `<button class="conv ${c.key === S.active ? 'on' : ''}" data-k="${esc(c.key)}">
      <span class="av ${name ? 'named' : ''}">${initials(name, c.phone)}</span>
      <span class="t"><span class="l1"><span class="ph ltr">${esc(c.phone)}</span>${name ? `<span class="nm">${esc(name)}</span>` : ''}<span class="tm">${esc(fmtWhen(c.lastAt))}</span></span>
      <span class="pv">${last ? (last.dir === 'out' ? 'אני: ' : '') + esc(last.text.slice(0, 90)) : 'אין הודעות עדיין'}</span></span></button>`;
  }).join('') + (all.length > shown.length ? `<button class="more" data-more>עוד ${all.length - shown.length} שיחות</button>` : '')
    : `<div class="empty">${ic('chat')}<b>${q ? 'לא נמצאו שיחות' : 'אין הודעות'}</b>${q ? 'נסו חיפוש אחר' : ''}</div>`);
  $$('.conv', list).forEach((b) => b.onclick = () => openConv(b.dataset.k));
  const more = $('[data-more]', list);
  if (more) more.onclick = () => { S.convLimit += 100; renderConvList(); };
  const c = S.inbox.counts || {};
  foot.innerHTML = (can('delete') ? `<button class="btn sm ghost" data-hidden>${ic('hide')} מוסתרות${c.hidden ? ` (${c.hidden})` : ''}</button>` : '') + (can('blocked') ? `<button class="btn sm ghost" data-blocked>${ic('block')} חסומים${c.blocked ? ` (${c.blocked})` : ''}</button>` : '');
  foot.classList.toggle('hidden', !foot.innerHTML);
  const hb = $('[data-hidden]', foot), bb = $('[data-blocked]', foot);
  if (hb) hb.onclick = hiddenModal;
  if (bb) bb.onclick = () => go('blocked');
}

function openConv(key) {
  S.active = key; S.msgLimit = 200;
  $$('.conv').forEach((b) => b.classList.toggle('on', b.dataset.k === key));
  $('.inbox').classList.add('chatting');
  renderChat();
}

function currentConv() {
  if (!S.inbox || !S.active) return null;
  return S.inbox.convs.find((c) => c.key === S.active) || { key: S.active, phone: showPhone(S.active), msgs: [] };
}

function renderChat(keepScroll) {
  const chat = $('.chat');
  if (!chat) return;
  const c = currentConv();
  if (!c) {
    $('.inbox') && $('.inbox').classList.remove('chatting');
    chat.innerHTML = `<div class="chat-empty"><div>${ic('chat')}<h3 style="color:var(--ink);margin:8px 0 4px">בחרו שיחה</h3>או התחילו הודעה חדשה</div></div>`;
    return;
  }
  const msgsEl = $('.msgs', chat);
  const atBottom = msgsEl ? msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 80 : true;
  const prevTop = msgsEl ? msgsEl.scrollTop : 0;
  const name = contactName(c.phone);
  const canSend = isShare() ? S.me.share.permissions.send : (S.inbox ? S.inbox.canSend !== false : true);
  const replyable = canSend && canReplyTo(c.phone);
  const shown = c.msgs.slice(-S.msgLimit);
  let lastDay = '';
  const body = shown.map((m) => {
    const t = parseTime(m.time);
    const day = t ? new Date(t).toDateString() : '';
    const sep = day && day !== lastDay ? `<div class="day">${esc(fmtDay(t))}</div>` : '';
    lastDay = day;
    const st = m.dir === 'out' && m.status ? `<span>${esc(statusText(m.status))}</span>` : '';
    return `${sep}<div class="bub ${m.dir}" data-id="${esc(m.id)}">${linkify(m.text)}<div class="ft">${st}<span class="ltr">${t ? pad(new Date(t).getHours()) + ':' + pad(new Date(t).getMinutes()) : esc(m.time)}</span></div>${can('delete') ? `<button class="ic x" data-hide="${esc(m.id)}" aria-label="מחיקת ההודעה" title="מחיקה (הסתרה)">${ic('trash')}</button>` : ''}</div>`;
  }).join('');
  chat.innerHTML = `<div class="chat-h">
      <button class="ic" data-back aria-label="חזרה לרשימה" style="${matchMedia('(max-width:900px)').matches ? '' : 'display:none'}">${ic('back')}</button>
      <span class="av ${name ? 'named' : ''}">${initials(name, c.phone)}</span>
      <div class="t"><b class="ltr" style="text-align:right">${esc(c.phone)}</b><span>${name ? `<b style="display:inline;color:var(--brand-text)">${esc(name)}</b> · ` : ''}${c.msgs.length} הודעות${replyable ? '' : ' · צפייה בלבד'}</span></div>
      ${can('contacts') ? `<button class="ic" data-contact title="${name ? 'עריכת איש קשר' : 'הוספה לאנשי קשר'}" aria-label="איש קשר">${ic('contact')}</button>` : ''}
      ${can('blocked') ? `<button class="ic" data-block title="חסימת השולח" aria-label="חסימה">${ic('block')}</button>` : ''}
      ${can('delete') ? `<button class="ic" data-delconv title="מחיקת השיחה" aria-label="מחיקת השיחה">${ic('trash')}</button>` : ''}
    </div>
    <div class="msgs">${c.msgs.length > shown.length ? `<button class="btn sm" data-older style="align-self:center">הודעות קודמות (${c.msgs.length - shown.length})</button>` : ''}${body || `<div class="chat-empty">${replyable ? 'שלחו הודעה כדי להתחיל' : 'אין הודעות עם מספר זה'}</div>`}</div>
    ${replyable ? `<div class="compose"><textarea class="field" id="msg-in" rows="1" maxlength="1000" placeholder="כתבו הודעה…" aria-label="הודעה"></textarea><span class="count" id="msg-count"></span><button class="btn primary" data-send aria-label="שליחה">${ic('send')}</button></div>`
      : `<div class="ro">${!canSend ? 'אין הרשאה לשליחת הודעות' : 'אי אפשר להשיב לשולח בשם'}</div>`}`;
  const m = $('.msgs', chat);
  m.scrollTop = keepScroll && !atBottom ? prevTop : m.scrollHeight;
  $('[data-back]', chat).onclick = () => { S.active = null; $('.inbox').classList.remove('chatting'); renderConvList(); };
  const older = $('[data-older]', chat);
  if (older) older.onclick = () => { S.msgLimit += 300; renderChat(); $('.msgs').scrollTop = 0; };
  $$('[data-hide]', chat).forEach((b) => b.onclick = () => hideMessage(c, b.dataset.hide));
  if (can('delete')) $$('.bub', chat).forEach((x) => x.onclick = (e) => { if (e.target.closest('a,button')) return; const on = !x.classList.contains('sel'); $$('.bub.sel', chat).forEach((y) => y.classList.remove('sel')); x.classList.toggle('sel', on); });
  const cb = $('[data-contact]', chat); if (cb) cb.onclick = () => contactModal({ phone: c.phone, name, notes: (S.contacts.get(c.key) || {}).notes || '' });
  const bb = $('[data-block]', chat); if (bb) bb.onclick = () => blockSender(c);
  const db = $('[data-delconv]', chat); if (db) db.onclick = () => hideConversation(c);
  const ta = $('#msg-in', chat);
  if (ta) {
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'; $('#msg-count').textContent = ta.value.length > 60 ? ta.value.length + '/1000' : ''; };
    ta.oninput = grow;
    ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('[data-send]', chat).click(); } };
    $('[data-send]', chat).onclick = (e) => busy(e.currentTarget, async () => {
      const text = ta.value.trim();
      if (!text) return;
      try {
        await sendSms([c.phone], text);
        ta.value = ''; grow();
        const msg = { dir: 'out', phone: c.phone, text, time: nowStamp(), status: 'נשלח' };
        msg.id = msgKey(msg);
        c.msgs.push(msg); c.last = msg; c.lastAt = Date.now();
        if (!S.inbox.convs.includes(c)) S.inbox.convs.unshift(c);
        S.inbox.sig = '';
        renderConvList(); renderChat();
        toast('ההודעה נשלחה', 'ok');
        setTimeout(() => refreshInbox(true), 4000);
      } catch (err) { toast(errMsg(err), 'bad'); }
    });
    if (!matchMedia('(max-width:900px)').matches) ta.focus();
  }
}
const nowStamp = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const statusText = (s) => ({ DELIVRD: 'נמסרה', DELIVERED: 'נמסרה', UNDELIV: 'לא נמסרה', EXPIRED: 'פג תוקף', REJECTD: 'נדחתה', PENDING: 'ממתינה' }[String(s).toUpperCase()] || s);

async function sendSms(phones, message) {
  if (isShare()) return api('POST', '/share/send', { phones, message });
  if (S.me.user.mode === 'direct') {
    const tok = S.directToken[S.sysId] || (S.directToken[S.sysId] = (await api('GET', `/systems/${S.sysId}/token`)).token);
    return ymDirect('SendSms', tok, { phones: phones.map(normalizePhone).join(':'), message });
  }
  return api('POST', `/systems/${S.sysId}/send`, { phones, message });
}

function newMessageModal() {
  modal({
    title: 'הודעה חדשה', ok: 'שליחה',
    body: `<div class="fg"><label class="lb" for="n-ph">נמענים</label><input class="field ltr" id="n-ph" name="phones" placeholder="0501234567, 0527654321" list="n-contacts">
      <datalist id="n-contacts">${[...S.contacts.values()].map((c) => `<option value="${esc(c.phone)}">${esc(c.name)}</option>`).join('')}</datalist>
      <div class="hint">אפשר כמה מספרים, מופרדים בפסיק</div></div>
      <div class="fg"><label class="lb" for="n-msg">הודעה</label><textarea class="field" id="n-msg" name="message" maxlength="1000" rows="4"></textarea></div>`,
    onOk: async (m) => {
      const phones = val(m, 'phones').split(/[,;\s]+/).filter(Boolean);
      if (!phones.length) throw new ApiErr({ message: 'יש להזין מספר', field: 'phones' });
      if (!val(m, 'message')) throw new ApiErr({ message: 'יש לכתוב הודעה', field: 'message' });
      await sendSms(phones, val(m, 'message'));
      toast(phones.length > 1 ? `נשלח ל-${phones.length} נמענים` : 'ההודעה נשלחה', 'ok');
      S.active = senderKey(phones[0]);
      setTimeout(() => refreshInbox(false), 1500);
    },
  });
}

async function hideMessage(c, id) {
  const m = c.msgs.find((x) => x.id === id);
  try {
    await api('POST', `/systems/${S.sysId}/hidden`, { kind: 'msg', key: id, preview: m ? m.text.slice(0, 80) : '' });
    c.msgs = c.msgs.filter((x) => x.id !== id);
    c.last = c.msgs[c.msgs.length - 1]; c.lastAt = c.last ? parseTime(c.last.time) : 0;
    S.inbox.counts.hidden = (S.inbox.counts.hidden || 0) + 1; S.inbox.sig = '';
    renderConvList(); renderChat(true);
    toast('ההודעה נמחקה מהתצוגה', '', { label: 'ביטול', run: () => restoreHidden('msg', id) });
  } catch (e) { toast(errMsg(e), 'bad'); }
}
async function hideConversation(c) {
  if (!(await confirmBox('מחיקת השיחה', `השיחה עם <b class="ltr">${esc(c.phone)}</b> תוסתר מהתצוגה (בימות המשיח ההודעות נשארות). אם תגיע הודעה חדשה, השיחה תחזור.`, 'מחיקה'))) return;
  try {
    const upto = c.msgs.length ? c.msgs[c.msgs.length - 1].time : nowStamp();
    await api('POST', `/systems/${S.sysId}/hidden`, { kind: 'conv', key: c.key, upto, preview: c.phone });
    S.inbox.convs = S.inbox.convs.filter((x) => x !== c);
    S.inbox.counts.hidden = (S.inbox.counts.hidden || 0) + c.msgs.length; S.inbox.sig = '';
    S.active = null; renderConvList(); renderChat();
    toast('השיחה נמחקה מהתצוגה', '', { label: 'ביטול', run: () => restoreHidden('conv', c.key) });
  } catch (e) { toast(errMsg(e), 'bad'); }
}
async function restoreHidden(kind, key) {
  try { await api('DELETE', `/systems/${S.sysId}/hidden`, { kind, key }); toast('שוחזר', 'ok'); S.inbox = null; refreshInbox(false); }
  catch (e) { toast(errMsg(e), 'bad'); }
}
async function hiddenModal() {
  const m = modal({ title: 'הודעות ושיחות שנמחקו', ok: null, body: '<div id="hid-list"><div class="skel"></div><div class="skel"></div></div>' });
  try {
    const list = await api('GET', `/systems/${S.sysId}/hidden`);
    const box = $('#hid-list', m);
    if (!list.length) { box.innerHTML = '<div class="empty">אין פריטים שנמחקו</div>'; return; }
    box.innerHTML = `<p class="muted" style="margin-top:0">פריטים שנמחקו מוסתרים רק בתצוגה. אפשר להחזיר אותם.</p><div class="card list">${list.map((h) => `<div><span class="chip">${h.kind === 'conv' ? 'שיחה' : 'הודעה'}</span><span class="grow ${h.kind === 'conv' ? 'ltr' : ''}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(h.preview || h.key)}</span><span class="muted" style="font-size:13px">${esc(fmtWhen(h.hiddenAt))}</span><button class="btn sm" data-k="${esc(h.key)}" data-kind="${h.kind}">${ic('undo')} החזרה</button></div>`).join('')}</div>`;
    $$('[data-k]', box).forEach((b) => b.onclick = () => busy(b, async () => { await restoreHidden(b.dataset.kind, b.dataset.k); b.closest('div').remove(); }));
  } catch (e) { m.showError(e); }
}
async function blockSender(c) {
  const ok = await new Promise((resolve) => {
    modal({ title: 'חסימת שולח', ok: 'חסימה', okClass: 'primary danger',
      body: `<p style="margin-top:0">הודעות מ-<b class="ltr">${esc(c.phone)}</b> לא יוצגו ולא תישלח עליהן התראה במייל. אפשר לבטל בכל רגע ברשימה השחורה.</p><div class="fg"><label class="lb" for="b-note">הערה (לא חובה)</label><input class="field" id="b-note" name="note" maxlength="100"></div>`,
      onOk: async (m) => { await api('POST', `/systems/${S.sysId}/blocked`, { sender: c.phone, note: val(m, 'note') }); resolve(true); } });
  });
  if (!ok) return;
  S.inbox.convs = S.inbox.convs.filter((x) => x !== c); S.active = null; S.inbox.sig = '';
  S.inbox.counts.blocked = (S.inbox.counts.blocked || 0) + c.msgs.length;
  renderConvList(); renderChat();
  toast('השולח נחסם', '', { label: 'ביטול', run: async () => { await api('DELETE', `/systems/${S.sysId}/blocked/${encodeURIComponent(c.key)}`); S.inbox = null; refreshInbox(false); } });
}

// ==========================================
//  מערכות
// ==========================================
VIEWS.systems = (el) => load(el, loadSystems, (list) => {
  const u = S.me.user;
  $('#top-acts').innerHTML = `<button class="btn primary sm" data-add>${ic('plus')} חיבור מערכת</button>`;
  $('[data-add]').onclick = () => systemModal();
  el.innerHTML = `<div class="wrap">
    <div class="banner ${u.mode === 'direct' ? 'warn' : 'info'}">${ic(u.mode === 'direct' ? 'warn' : 'shield')}<div>${u.mode === 'direct'
      ? '<b>מצב עבודה: ישירות מול ימות המשיח.</b> הדפדפן מקבל את הטוקן ופונה לימות המשיח בעצמו.'
      : '<b>מצב עבודה: דרך השרת.</b> הטוקנים נשמרים מוצפנים בשרת ולא נחשפים לדפדפן. כל הפעולות עוברות דרך השרת.'}</div></div>
    <p class="muted">${list.length} מתוך ${u.maxSystems} מערכות</p>
    ${list.length ? `<div class="grid">${list.map((s) => `<div class="card">
      <div class="card-h"><h2>${esc(s.name)}</h2>${sysStatus(s)}</div>
      <div class="card-b"><dl class="kv"><dt>טוקן</dt><dd class="mono ltr">${esc(s.tokenHint)}</dd>${can('shares') ? `<dt>קודי גישה</dt><dd>${s.shares || 0}</dd>` : ''}<dt>נבדק</dt><dd>${esc(s.lastCheckAt ? fmtFull(s.lastCheckAt) : 'עדיין לא')}</dd></dl>
      ${s.statusMsg ? `<div class="err">${esc(s.statusMsg)}</div>` : ''}</div>
      <div class="card-b row" style="border-top:1px solid var(--line);padding-block:12px">
        <button class="btn sm" data-test="${s.id}">${ic('check')} בדיקת חיבור</button>
        <button class="btn sm" data-edit="${s.id}">${ic('edit')} עריכה</button>
        ${u.mode === 'direct' ? `<button class="btn sm" data-token="${s.id}">${ic('eye')} הצגת טוקן</button>` : ''}
        <button class="btn sm danger" data-del="${s.id}">${ic('trash')} הסרה</button></div></div>`).join('')}</div>`
      : `<div class="card"><div class="empty">${ic('sys')}<b>עדיין אין מערכות</b>מחברים מערכת עם הטוקן שלה בימות המשיח.</div></div>`}</div>`;
  $$('[data-test]', el).forEach((b) => b.onclick = () => busy(b, async () => {
    try { const r = await api('POST', `/systems/${b.dataset.test}/test`); toast(r.ok ? 'החיבור תקין' : 'החיבור נכשל: ' + r.message, r.ok ? 'ok' : 'bad'); VIEWS.systems(el); }
    catch (e) { toast(errMsg(e), 'bad'); }
  }));
  $$('[data-edit]', el).forEach((b) => b.onclick = () => systemModal(list.find((s) => s.id == b.dataset.edit)));
  $$('[data-token]', el).forEach((b) => b.onclick = () => busy(b, async () => {
    try { const r = await api('GET', `/systems/${b.dataset.token}/token`); modal({ title: 'טוקן המערכת', ok: null, body: `<input class="field mono ltr" value="${esc(r.token)}" readonly onfocus="this.select()">` }); }
    catch (e) { toast(errMsg(e), 'bad'); }
  }));
  $$('[data-del]', el).forEach((b) => b.onclick = async () => {
    const s = list.find((x) => x.id == b.dataset.del);
    if (!(await confirmBox('הסרת מערכת', `להסיר את <b>${esc(s.name)}</b>? יימחקו גם קודי הגישה, ההתראות והרשימה השחורה שלה.`, 'הסרה'))) return;
    try { await api('DELETE', `/systems/${s.id}`); toast('המערכת הוסרה', 'ok'); S.inbox = null; VIEWS.systems(el); } catch (e) { toast(errMsg(e), 'bad'); }
  });
});
const sysStatus = (s) => s.status === 'ok' ? '<span class="chip ok"><span class="dot"></span>תקין</span>' : s.status === 'error' ? '<span class="chip bad"><span class="dot"></span>שגיאה</span>' : '<span class="chip">לא נבדק</span>';

function systemModal(s) {
  modal({
    title: s ? 'עריכת מערכת' : 'חיבור מערכת', ok: s ? 'שמירה' : 'חיבור',
    body: `<div class="fg"><label class="lb" for="s-name">שם המערכת</label><input class="field" id="s-name" name="name" maxlength="60" value="${esc(s ? s.name : '')}" placeholder="למשל: הודעות אימות"></div>
      <div class="fg"><label class="lb" for="s-token">טוקן ימות המשיח</label><input class="field mono ltr" id="s-token" name="token" autocomplete="off" placeholder="${s ? 'השאירו ריק כדי לא לשנות' : 'מספר_מערכת:סיסמה או טוקן API'}">
      <div class="hint">הטוקן נבדק מול ימות המשיח ונשמר מוצפן${S.me.user.mode === 'proxy' ? '. אחרי השמירה הוא לא יוצג שוב' : ''}.</div></div>`,
    onOk: async (m) => {
      const body = { name: val(m, 'name'), token: val(m, 'token') };
      if (s) await api('PATCH', `/systems/${s.id}`, body); else await api('POST', '/systems', body);
      toast(s ? 'נשמר' : 'המערכת חוברה', 'ok');
      S.systems = []; S.inbox = null;
      go(S.view === 'inbox' ? 'inbox' : 'systems', true);
    },
  });
}

// ==========================================
//  קודי גישה
// ==========================================
let sharesCache = [];
VIEWS.shares = (el) => load(el, async () => { const [sh] = await Promise.all([api('GET', '/shares'), S.systems.length ? null : loadSystems()]); return sh; }, (list) => {
  sharesCache = list;
  $('#top-acts').innerHTML = `<button class="btn primary sm" data-add>${ic('plus')} קוד חדש</button>`;
  $('[data-add]').onclick = () => shareModal();
  const filter = store.get('shf') || 'all';
  const state = (s) => !s.isActive ? 'off' : s.expiresAt < Date.now() ? 'exp' : 'on';
  const view = list.filter((s) => filter === 'all' || state(s) === filter);
  el.innerHTML = `<div class="wrap">
    <p class="muted" style="margin-top:0">קוד גישה נותן למישהו לראות הודעות (ואם תרצו גם לשלוח) בלי גישה לחשבון ובלי הטוקן. אפשר להגביל לשולחים מסוימים, לזמן ולכתובת IP.</p>
    <div class="tabs" style="max-width:460px">${[['all', 'הכל'], ['on', 'פעילים'], ['exp', 'פג תוקף'], ['off', 'מושבתים']].map(([k, t]) => `<button data-f="${k}" class="${filter === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${view.length ? `<div class="grid">${view.map((s) => {
      const st = state(s);
      const perms = [s.canIn && 'נכנסות', s.canOut && 'יוצאות', s.canSend && 'שליחה'].filter(Boolean);
      return `<div class="card share card-b">
        <div class="row"><span class="code mono ltr grow">${esc(s.code)}</span>${st === 'on' ? '<span class="chip ok"><span class="dot"></span>פעיל</span>' : st === 'exp' ? '<span class="chip warn">פג תוקף</span>' : '<span class="chip">מושבת</span>'}</div>
        ${s.label ? `<div style="font-weight:600;margin-top:2px">${esc(s.label)}</div>` : ''}
        <dl class="meta"><dt>מערכת</dt><dd>${esc(s.systemName)}</dd>
          <dt>שולחים</dt><dd class="ltr" style="text-align:right">${s.phones.length ? s.phones.map(esc).join(', ') : '<span class="muted">כל ההודעות</span>'}</dd>
          <dt>הרשאות</dt><dd>${perms.map((p) => `<span class="chip ${p === 'שליחה' ? 'warn' : 'brand'}">${p}</span>`).join(' ')}</dd>
          <dt>תוקף</dt><dd>${esc(fmtExpiry(s.expiresAt))}</dd>
          <dt>IP</dt><dd class="ltr" style="text-align:right">${s.ips ? esc(s.ips) : s.lockFirstIp ? '<span class="muted">יינעל בכניסה הראשונה</span>' : '<span class="muted">מכל מקום</span>'}</dd>
          <dt>שימושים</dt><dd>${s.uses}${s.lastUsedAt ? ` · אחרון ${esc(fmtWhen(s.lastUsedAt))}` : ''}</dd>
          ${s.mail.sent ? `<dt>מיילים</dt><dd>${s.mail.sent} נשלחו · ${s.mail.opened ? `<span style="color:var(--ok)">${s.mail.opened} נפתחו</span>` : 'לא נפתח'}${s.mail.clicked ? ` · <span style="color:var(--brand-text)">${s.mail.clicked} לחצו</span>` : ''}</dd>` : ''}</dl>
        <div class="acts">
          <button class="btn sm" data-a="link" data-id="${s.id}">${ic('copy')} קישור</button>
          <button class="btn sm" data-a="mail" data-id="${s.id}">${ic('mail')} שליחה במייל</button>
          <button class="btn sm" data-a="edit" data-id="${s.id}">${ic('edit')} הרשאות</button>
          <button class="btn sm" data-a="expiry" data-id="${s.id}">תוקף</button>
          <button class="btn sm" data-a="rename" data-id="${s.id}">שינוי קוד</button>
          <button class="btn sm" data-a="toggle" data-id="${s.id}">${s.isActive ? 'השבתה' : 'הפעלה'}</button>
          <button class="btn sm danger" data-a="del" data-id="${s.id}">${ic('trash')}</button></div></div>`;
    }).join('')}</div>` : `<div class="card"><div class="empty">${ic('key')}<b>${list.length ? 'אין קודים בסינון הזה' : 'עדיין אין קודי גישה'}</b>${list.length ? '' : 'צרו קוד ושלחו אותו במייל או כקישור.'}</div></div>`}</div>`;
  $$('[data-f]', el).forEach((b) => b.onclick = () => { store.set('shf', b.dataset.f); VIEWS.shares(el); });
  $$('[data-a]', el).forEach((b) => b.onclick = () => shareAction(b.dataset.a, list.find((s) => s.id == b.dataset.id), b, el));
});

const shareLink = (code) => `${location.origin}/sms/v2/?code=${encodeURIComponent(code)}`;
async function shareAction(a, s, btn, el) {
  if (a === 'link') return copyText(shareLink(s.code), 'הקישור הועתק');
  if (a === 'mail') return shareMailModal(s);
  if (a === 'edit') return shareModal(s);
  if (a === 'expiry') return modal({ title: `תוקף לקוד ${s.code}`, body: `<p class="muted" style="margin-top:0">כרגע: ${esc(fmtExpiry(s.expiresAt))}. משך הזמן נספר מעכשיו.</p>${expiryFields()}`, onOpen: bindExpiry,
    onOk: async (m) => { await api('PATCH', `/shares/${s.id}`, { action: 'expiry', expiry: readExpiry(m) }); toast('התוקף עודכן', 'ok'); go('shares', true); } });
  if (a === 'rename') return modal({ title: `שינוי הקוד ${s.code}`, ok: 'החלפה',
    body: `<p class="muted" style="margin-top:0">ההרשאות והתוקף נשארים. הקוד והקישור הישנים יפסיקו לעבוד.</p><div class="fg"><label class="lb">קוד חדש</label><input class="field mono ltr" name="code" placeholder="ריק = הגרלה אוטומטית"></div><label class="check"><input type="checkbox" name="numeric"> הגרלת ספרות בלבד</label>`,
    onOk: async (m) => { const r = await api('PATCH', `/shares/${s.id}`, { action: 'rename', code: val(m, 'code'), numeric: val(m, 'numeric') }); toast('הקוד הוחלף ל-' + r.code, 'ok'); go('shares', true); } });
  if (a === 'toggle') return busy(btn, async () => { try { await api('PATCH', `/shares/${s.id}`, { action: 'toggle' }); VIEWS.shares(el); } catch (e) { toast(errMsg(e), 'bad'); } });
  if (a === 'del') {
    if (!(await confirmBox('מחיקת קוד', `למחוק את הקוד <b class="ltr">${esc(s.code)}</b>? מי שמשתמש בו ינותק.`, 'מחיקה'))) return;
    try { await api('DELETE', `/shares/${s.id}`); toast('הקוד נמחק', 'ok'); VIEWS.shares(el); } catch (e) { toast(errMsg(e), 'bad'); }
  }
}

function expiryFields(def = '1440') {
  const opts = [['60', 'שעה'], ['360', '6 שעות'], ['1440', 'יום'], ['10080', 'שבוע'], ['43200', '30 יום'], ['525600', 'שנה'], ['custom', 'משך אחר…'], ['until', 'עד תאריך…'], ['permanent', 'ללא הגבלת זמן']];
  const d = new Date(Date.now() + 7 * 864e5);
  const defDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return `<div class="fg"><label class="lb" for="x-mode">תוקף</label><select class="field" id="x-mode" name="x-mode">${opts.map(([v, t]) => `<option value="${v}" ${v === def ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="fg hidden" data-x="custom"><div class="row"><input class="field grow" type="number" min="1" name="x-amount" value="2" aria-label="כמות"><select class="field grow" name="x-unit" aria-label="יחידה"><option value="1">דקות</option><option value="60">שעות</option><option value="1440" selected>ימים</option><option value="10080">שבועות</option><option value="43200">חודשים</option></select></div></div>
    <div class="fg hidden" data-x="until"><input class="field" type="datetime-local" name="x-date" value="${defDate}" aria-label="תאריך תפוגה"></div>`;
}
function bindExpiry(m) {
  const sel = $('[name="x-mode"]', m);
  const sync = () => $$('[data-x]', m).forEach((d) => d.classList.toggle('hidden', d.dataset.x !== sel.value));
  sel.onchange = sync; sync();
}
function readExpiry(m) {
  const mode = val(m, 'x-mode');
  if (mode === 'permanent') return { mode: 'permanent' };
  if (mode === 'until') return { mode: 'until', until: new Date(val(m, 'x-date')).getTime() };
  if (mode === 'custom') return { mode: 'minutes', minutes: Number(val(m, 'x-amount')) * Number(val(m, 'x-unit')) };
  return { mode: 'minutes', minutes: Number(mode) };
}

function shareModal(s) {
  const sys = S.systems;
  if (!s && !sys.length) return toast('קודם צריך לחבר מערכת', 'bad');
  const cur = s || { canIn: true, canOut: true, canSend: false, phones: [], ips: '', lockFirstIp: false, label: '' };
  const m = modal({
    title: s ? `הרשאות לקוד ${s.code}` : 'קוד גישה חדש', ok: s ? 'שמירה' : 'יצירת קוד', wide: true,
    body: `${s ? '' : `<div class="row" style="align-items:flex-start"><div class="fg grow"><label class="lb" for="h-sys">מערכת</label><select class="field" id="h-sys" name="systemId">${sys.map((x) => `<option value="${x.id}" ${x.id === S.sysId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
        <div class="fg grow"><label class="lb" for="h-code">קוד (לא חובה)</label><input class="field mono ltr" id="h-code" name="code" placeholder="ריק = הגרלה"></div></div>${expiryFields()}`}
      <div class="fg"><label class="lb" for="h-label">למי הקוד (תיאור)</label><input class="field" id="h-label" name="label" maxlength="100" value="${esc(cur.label)}"></div>
      <div class="fg"><label class="lb" for="h-phones">הגבלה לשולחים (אחד בשורה, ריק = כל ההודעות)</label>
        <textarea class="field ltr mono" id="h-phones" name="phones" rows="3" placeholder="0501234567&#10;GOVil">${esc(cur.phones.join('\n'))}</textarea>
        <button type="button" class="btn sm" data-senders style="margin-top:8px">${ic('users')} בחירה מתוך מי ששלח הודעות</button><div data-pick></div></div>
      <label class="lb">מה מותר</label>
      <label class="check"><input type="checkbox" name="canIn" ${cur.canIn ? 'checked' : ''}> צפייה בהודעות נכנסות</label>
      <label class="check"><input type="checkbox" name="canOut" ${cur.canOut ? 'checked' : ''}> צפייה בהודעות יוצאות</label>
      <label class="check"><input type="checkbox" name="canSend" ${cur.canSend ? 'checked' : ''}> שליחת הודעות (רק לשולחים המורשים, אם הוגבלו)</label>
      <div class="fg" style="margin-top:12px"><label class="lb" for="h-ips">הגבלת IP (כתובת או טווח בכל שורה, ריק = מכל מקום)</label><textarea class="field ltr mono" id="h-ips" name="ips" rows="2" placeholder="1.2.3.4&#10;10.0.0.0/24">${esc(String(cur.ips || '').split(',').join('\n'))}</textarea></div>
      <label class="check"><input type="checkbox" name="lockFirstIp" ${cur.lockFirstIp ? 'checked' : ''}> נעילה אוטומטית לכתובת של הכניסה הראשונה</label>`,
    onOpen: (m) => {
      if (!s) bindExpiry(m);
      $('[data-senders]', m).onclick = (e) => busy(e.currentTarget, () => pickSenders(m, s ? s.systemId : Number(val(m, 'systemId'))));
    },
    onOk: async (m) => {
      const body = { label: val(m, 'label'), phones: val(m, 'phones'), canIn: val(m, 'canIn'), canOut: val(m, 'canOut'), canSend: val(m, 'canSend'), ips: val(m, 'ips'), lockFirstIp: val(m, 'lockFirstIp') };
      if (s) { await api('PATCH', `/shares/${s.id}`, { action: 'scope', ...body }); toast('ההרשאות עודכנו', 'ok'); }
      else { const r = await api('POST', '/shares', { ...body, systemId: Number(val(m, 'systemId')), code: val(m, 'code'), expiry: readExpiry(m) }); toast('נוצר קוד ' + r.code, 'ok'); }
      go('shares', true);
    },
  });
  return m;
}
async function pickSenders(m, systemId) {
  const box = $('[data-pick]', m);
  try {
    const list = await api('GET', `/systems/${systemId}/senders`);
    const ta = $('[name="phones"]', m);
    const chosen = () => new Set(ta.value.split(/[\n,;]+/).map((x) => senderKey(x)).filter(Boolean));
    box.innerHTML = list.length ? `<input class="field" placeholder="חיפוש" data-q style="margin-top:8px" aria-label="חיפוש שולח"><div class="picker">${list.map((x) => `<label data-s="${esc(x.sender.toLowerCase())}"><input type="checkbox" value="${esc(x.sender)}" ${chosen().has(senderKey(x.sender)) ? 'checked' : ''}><span class="ltr mono grow" style="text-align:right">${esc(x.sender)}</span>${contactName(x.sender) ? `<span class="chip brand">${esc(contactName(x.sender))}</span>` : ''}<span class="muted" style="font-size:12px">${x.count} הודעות</span></label>`).join('')}</div>` : '<div class="hint">לא התקבלו הודעות במערכת הזו</div>';
    const q = $('[data-q]', box);
    if (q) q.oninput = () => $$('[data-s]', box).forEach((l) => l.classList.toggle('hidden', !l.dataset.s.includes(q.value.toLowerCase())));
    $$('input[type=checkbox]', box).forEach((cb) => cb.onchange = () => {
      const lines = ta.value.split('\n').map((x) => x.trim()).filter((x) => x && senderKey(x) !== senderKey(cb.value));
      if (cb.checked) lines.push(cb.value);
      ta.value = lines.join('\n');
    });
  } catch (e) { box.innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
}

function shareMailModal(s) {
  let timer;
  const m = modal({
    title: `שליחת הקוד ${s.code} במייל`, ok: 'שליחה', wide: true,
    body: `<div class="row" style="align-items:flex-start"><div class="fg grow"><label class="lb" for="e-to">מייל הנמען</label><input class="field ltr" id="e-to" name="to" type="email" placeholder="name@example.com"></div>
      <div class="fg grow"><label class="lb" for="e-name">שם הנמען</label><input class="field" id="e-name" name="name" maxlength="60" value="${esc(s.label)}"></div></div>
      <div class="fg"><label class="lb" for="e-msg">הודעה אישית (לא חובה)</label><textarea class="field" id="e-msg" name="message" rows="2" maxlength="1000"></textarea></div>
      <div data-hist></div><label class="lb">תצוגה מקדימה</label><iframe class="preview" title="תצוגה מקדימה" sandbox=""></iframe>`,
    onOpen: (m) => {
      const preview = async () => { try { const r = await api('POST', `/shares/${s.id}/email`, { preview: true, name: val(m, 'name'), message: val(m, 'message') }); $('iframe', m).srcdoc = r.html; } catch (e) {} };
      $$('[name=name],[name=message]', m).forEach((f) => f.oninput = () => { clearTimeout(timer); timer = setTimeout(preview, 400); });
      preview();
      api('GET', `/shares/${s.id}/emails`).then((list) => {
        if (!list.length) return;
        $('[data-hist]', m).innerHTML = `<label class="lb">נשלחו בעבר</label><div class="card list" style="margin-bottom:14px;max-height:180px;overflow:auto">${list.map((x) => `<div><span class="grow ltr" style="text-align:right">${esc(x.to)}</span><span class="muted" style="font-size:13px">${esc(fmtWhen(x.sentAt))}</span>${x.openedAt ? `<span class="chip ok" title="${esc(fmtFull(x.openedAt))}">נפתח</span>` : '<span class="chip">לא נפתח</span>'}${x.clickedAt ? `<span class="chip brand" title="${esc(fmtFull(x.clickedAt))}">לחץ</span>` : ''}</div>`).join('')}</div>`;
      }).catch(() => {});
    },
    onOk: async (m) => { await api('POST', `/shares/${s.id}/email`, { to: val(m, 'to'), name: val(m, 'name'), message: val(m, 'message') }); toast('המייל נשלח אל ' + val(m, 'to'), 'ok'); },
  });
}

// ==========================================
//  אנשי קשר
// ==========================================
VIEWS.contacts = (el) => load(el, loadContacts, (list) => {
  $('#top-acts').innerHTML = `<button class="btn primary sm" data-add>${ic('plus')} איש קשר</button>`;
  $('[data-add]').onclick = () => contactModal();
  el.innerHTML = `<div class="wrap"><p class="muted" style="margin-top:0">השם מוצג ליד המספר בכל השיחות. המספר עצמו תמיד נשאר גלוי.</p>
    <div class="card">${list.length ? `<div class="card-h"><div class="search grow" style="max-width:360px">${ic('search')}<input class="field" data-q placeholder="חיפוש" aria-label="חיפוש איש קשר"></div><span class="muted">${list.length} אנשי קשר</span></div>
      <div class="scroll"><table class="tbl stack"><thead><tr><th>שם</th><th>מספר</th><th>הערות</th><th></th></tr></thead><tbody>${list.map((c) => `<tr data-s="${esc((c.name + ' ' + c.phone).toLowerCase())}"><td data-l="שם"><b>${esc(c.name)}</b></td><td data-l="מספר" class="ltr mono" style="text-align:right">${esc(c.phone)}</td><td data-l="הערות" class="muted">${esc(c.notes)}</td>
      <td style="white-space:nowrap;text-align:left"><button class="ic" data-edit="${esc(c.key)}" aria-label="עריכה">${ic('edit')}</button><button class="ic" data-del="${esc(c.key)}" aria-label="מחיקה">${ic('trash')}</button></td></tr>`).join('')}</tbody></table></div>`
      : `<div class="empty">${ic('contact')}<b>אין עדיין אנשי קשר</b>אפשר להוסיף כאן, או ישירות מתוך שיחה.</div>`}</div></div>`;
  const q = $('[data-q]', el);
  if (q) q.oninput = () => $$('tr[data-s]', el).forEach((r) => r.classList.toggle('hidden', !r.dataset.s.includes(q.value.toLowerCase())));
  $$('[data-edit]', el).forEach((b) => b.onclick = () => contactModal(S.contacts.get(b.dataset.edit)));
  $$('[data-del]', el).forEach((b) => b.onclick = async () => {
    const c = S.contacts.get(b.dataset.del);
    if (!(await confirmBox('מחיקת איש קשר', `למחוק את <b>${esc(c.name)}</b>? המספר וההודעות לא נמחקים.`, 'מחיקה'))) return;
    try { await api('DELETE', `/contacts/${encodeURIComponent(c.key)}`); toast('נמחק', 'ok'); VIEWS.contacts(el); } catch (e) { toast(errMsg(e), 'bad'); }
  });
});
function contactModal(c) {
  modal({
    title: c && c.name ? 'עריכת איש קשר' : 'איש קשר חדש',
    body: `<div class="fg"><label class="lb" for="c-name">שם</label><input class="field" id="c-name" name="name" maxlength="60" value="${esc(c ? c.name : '')}"></div>
      <div class="fg"><label class="lb" for="c-phone">מספר / שם שולח</label><input class="field ltr mono" id="c-phone" name="phone" maxlength="30" value="${esc(c ? c.phone : '')}" ${c && c.phone ? 'readonly' : ''}></div>
      <div class="fg"><label class="lb" for="c-notes">הערות</label><input class="field" id="c-notes" name="notes" maxlength="200" value="${esc(c ? c.notes || '' : '')}"></div>`,
    onOk: async (m) => {
      await api('PUT', '/contacts', { phone: val(m, 'phone'), name: val(m, 'name'), notes: val(m, 'notes') });
      await loadContacts();
      toast('נשמר', 'ok');
      if (S.view === 'inbox') { renderConvList(); renderChat(true); } else go('contacts', true);
    },
  });
}

// ==========================================
//  רשימה שחורה
// ==========================================
VIEWS.blocked = (el) => load(el, async () => { if (!S.systems.length) await loadSystems(); if (!S.sysId && S.systems.length) S.sysId = S.systems[0].id; return S.systems.length ? api('GET', `/systems/${S.sysId}/blocked`) : []; }, (list) => {
  if (!S.systems.length) { el.innerHTML = `<div class="wrap card"><div class="empty">${ic('sys')}<b>אין מערכות</b></div></div>`; return; }
  $('#top-acts').innerHTML = `<button class="btn primary sm" data-add>${ic('plus')} חסימה</button>`;
  $('[data-add]').onclick = () => modal({ title: 'הוספה לרשימה השחורה', ok: 'חסימה', okClass: 'primary danger',
    body: `<div class="fg"><label class="lb" for="bl-s">מספר או שם שולח</label><input class="field ltr mono" id="bl-s" name="sender" maxlength="30"></div><div class="fg"><label class="lb" for="bl-n">הערה</label><input class="field" id="bl-n" name="note" maxlength="100"></div>`,
    onOk: async (m) => { await api('POST', `/systems/${S.sysId}/blocked`, { sender: val(m, 'sender'), note: val(m, 'note') }); S.inbox = null; toast('נחסם', 'ok'); VIEWS.blocked(el); } });
  el.innerHTML = `<div class="wrap">
    <p class="muted" style="margin-top:0">הודעות משולחים חסומים לא מוצגות בשיחות ולא נשלחת עליהן התראה במייל. בימות המשיח הן ממשיכות להתקבל.</p>
    ${S.systems.length > 1 ? `<div class="fg" style="max-width:360px"><select class="field" data-sys aria-label="מערכת">${S.systems.map((s) => `<option value="${s.id}" ${s.id === S.sysId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>` : ''}
    <div class="card">${list.length ? `<div class="list">${list.map((b) => `<div><span class="av">${ic('block')}</span><div class="grow"><b class="ltr mono">${esc(b.sender)}</b>${contactName(b.sender) ? ` <span class="chip brand">${esc(contactName(b.sender))}</span>` : ''}<div class="muted" style="font-size:13px">${esc(b.note || '')} ${b.note ? '·' : ''} נחסם ${esc(fmtWhen(b.createdAt))}</div></div><button class="btn sm" data-un="${esc(b.key)}">ביטול חסימה</button></div>`).join('')}</div>`
      : `<div class="empty">${ic('block')}<b>הרשימה השחורה ריקה</b>אפשר לחסום שולח מתוך השיחה איתו.</div>`}</div></div>`;
  const sel = $('[data-sys]', el);
  if (sel) sel.onchange = () => { S.sysId = Number(sel.value); store.set('sys', S.sysId); S.inbox = null; VIEWS.blocked(el); };
  $$('[data-un]', el).forEach((b) => b.onclick = () => busy(b, async () => { try { await api('DELETE', `/systems/${S.sysId}/blocked/${encodeURIComponent(b.dataset.un)}`); S.inbox = null; toast('החסימה בוטלה', 'ok'); VIEWS.blocked(el); } catch (e) { toast(errMsg(e), 'bad'); } }));
});

// ==========================================
//  התראות במייל
// ==========================================
VIEWS.alerts = (el) => load(el, async () => { const [a, h] = await Promise.all([api('GET', '/alerts'), api('GET', '/health'), S.systems.length ? null : loadSystems()]); return { a, h }; }, ({ a, h }) => {
  $('#top-acts').innerHTML = `<button class="btn primary sm" data-add>${ic('plus')} התראה</button>`;
  $('[data-add]').onclick = () => {
    if (!S.systems.length) return toast('קודם צריך לחבר מערכת', 'bad');
    modal({ title: 'התראה חדשה במייל', ok: 'שליחת אישור',
      body: `<div class="fg"><label class="lb" for="al-s">מערכת</label><select class="field" id="al-s" name="systemId">${S.systems.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div>
        <div class="fg"><label class="lb" for="al-e">מייל לקבלת ההתראות</label><input class="field ltr" id="al-e" name="email" type="email" value="${esc(S.me.user.email || '')}"><div class="hint">יישלח מייל אישור. ההתראות מתחילות רק אחרי הלחיצה עליו.</div></div>`,
      onOk: async (m) => { await api('POST', '/alerts', { systemId: Number(val(m, 'systemId')), email: val(m, 'email') }); toast('נשלח מייל אישור', 'ok'); go('alerts', true); } });
  };
  const run = h.alerts;
  const engine = run.running ? `<div class="banner info">${ic('check')}<div>הבדיקה פועלת. בדיקה אחרונה ${esc(fmtWhen(run.lastRun && run.lastRun.at))}${run.lastRun && run.lastRun.errors ? ` · <b>${run.lastRun.errors} שגיאות</b>, פרטים ביומן` : ''}.</div></div>`
    : a.some((x) => x.status === 'active') ? `<div class="banner warn">${ic('warn')}<div>בדיקת ההודעות לא רצה בדקות האחרונות${run.lastRun ? ` (אחרונה ${esc(fmtFull(run.lastRun.at))})` : ''}. ההתראות עלולות להתעכב.</div></div>` : '';
  const badge = (s) => ({ pending: '<span class="chip warn">ממתין לאישור</span>', active: '<span class="chip ok"><span class="dot"></span>פעיל</span>', paused: '<span class="chip">מושהה</span>' }[s]);
  el.innerHTML = `<div class="wrap">${engine}<p class="muted" style="margin-top:0">מייל עם תוכן ההודעה על כל SMS שמגיע. הבדיקה כל דקה, עד 5 הודעות במייל נפרד ומעבר לזה מייל מרוכז.</p>
    <div class="card">${a.length ? `<div class="list">${a.map((x) => `<div><span class="av">${ic('bell')}</span><div class="grow"><b class="ltr">${esc(x.email)}</b> ${badge(x.status)}<div class="muted" style="font-size:13px">${esc(x.systemName)} · ${x.sentCount} נשלחו${x.lastSentAt ? ' · אחרונה ' + esc(fmtWhen(x.lastSentAt)) : ''}</div>${x.lastError ? `<div class="err">${esc(x.lastError)}</div>` : ''}</div>
      <div class="row">${x.status === 'pending' ? `<button class="btn sm" data-a="resend" data-id="${x.id}">שליחה חוזרת</button>` : ''}${x.status === 'active' ? `<button class="btn sm" data-a="pause" data-id="${x.id}">השהיה</button>` : ''}${x.status === 'paused' ? `<button class="btn sm" data-a="resume" data-id="${x.id}">חידוש</button>` : ''}<button class="ic" data-a="del" data-id="${x.id}" aria-label="מחיקה">${ic('trash')}</button></div></div>`).join('')}</div>`
      : `<div class="empty">${ic('bell')}<b>אין התראות</b>הוסיפו התראה כדי לקבל מייל על כל הודעה שמגיעה.</div>`}</div></div>`;
  $$('[data-a]', el).forEach((b) => b.onclick = () => busy(b, async () => {
    try {
      if (b.dataset.a === 'del') { if (!(await confirmBox('מחיקת התראה', 'למחוק את ההתראה?', 'מחיקה'))) return; await api('DELETE', `/alerts/${b.dataset.id}`); }
      else await api('PATCH', `/alerts/${b.dataset.id}`, { action: b.dataset.a });
      toast(b.dataset.a === 'resend' ? 'מייל האישור נשלח שוב' : 'עודכן', 'ok'); VIEWS.alerts(el);
    } catch (e) { toast(errMsg(e), 'bad'); }
  }));
});

// ==========================================
//  יומן ופעילות (משתמש) / יומן מערכת (מנהל)
// ==========================================
const LEVEL = { info: ['', 'מידע'], warn: ['warn', 'אזהרה'], error: ['bad', 'שגיאה'] };
const KIND = { mail: 'מייל', alerts: 'התראות', ym: 'ימות המשיח', auth: 'חשבון', system: 'שרת' };
function eventsBlock(el, base) {
  const f = { level: store.get('evl') || '', kind: store.get('evk') || '' };
  let events = [];
  const box = $('[data-events]', el);
  const head = `<div class="card-h"><h2>אירועים ושגיאות</h2>
    <select class="field" style="width:auto" data-l aria-label="רמה"><option value="">כל הרמות</option><option value="error" ${f.level === 'error' ? 'selected' : ''}>שגיאות</option><option value="warn" ${f.level === 'warn' ? 'selected' : ''}>אזהרות</option><option value="info" ${f.level === 'info' ? 'selected' : ''}>מידע</option></select>
    <select class="field" style="width:auto" data-k aria-label="סוג"><option value="">כל הסוגים</option>${Object.entries(KIND).map(([k, t]) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
  const draw = (more) => {
    box.innerHTML = head + (events.length ? `<div class="list">${events.map((e) => `<div style="align-items:flex-start"><span class="chip ${LEVEL[e.level][0]}">${LEVEL[e.level][1]}</span>
      <details class="ev grow"><summary>${esc(e.message)}<div class="muted" style="font-size:13px">${esc(fmtFull(e.at))} · ${esc(KIND[e.kind] || e.kind)}${e.ownerName ? ' · ' + esc(e.ownerName) : ''}</div></summary>${e.detail ? `<pre class="ltr">${esc(prettyDetail(e.detail))}</pre>` : '<div class="muted" style="font-size:13px">אין פרטים נוספים</div>'}</details></div>`).join('')}</div>${more ? '<button class="more" data-more>טעינת עוד</button>' : ''}`
      : `<div class="empty">${ic('log')}<b>אין אירועים</b>${f.level || f.kind ? 'נסו סינון אחר' : 'כאן יופיעו שליחות מיילים, שגיאות ופעולות'}</div>`);
    $('[data-l]', box).onchange = (e) => { store.set('evl', e.target.value); f.level = e.target.value; fetchEv(true); };
    $('[data-k]', box).onchange = (e) => { store.set('evk', e.target.value); f.kind = e.target.value; fetchEv(true); };
    const mb = $('[data-more]', box); if (mb) mb.onclick = () => busy(mb, () => fetchEv(false));
  };
  const fetchEv = async (reset) => {
    if (reset) { events = []; box.innerHTML = head + '<div class="card-b"><div class="skel"></div><div class="skel"></div></div>'; }
    const qs = new URLSearchParams({ level: f.level, kind: f.kind, before: events.length ? events[events.length - 1].id : '' });
    try { const r = await api('GET', `${base}?${qs}`); events = events.concat(r); draw(r.length >= 100); }
    catch (e) { box.innerHTML = head + `<div class="empty">${ic('warn')}<b>היומן לא נטען</b>${esc(errMsg(e))}</div>`; }
  };
  fetchEv(true);
}
const prettyDetail = (d) => { try { return JSON.stringify(JSON.parse(d), null, 2); } catch (e) { return d; } };
function healthCards(h) {
  const mailOk = h.mail.configured && !(h.mail.lastError && (!h.mail.lastOk || h.mail.lastError.at > h.mail.lastOk.at));
  return `<div class="stats">
    <div class="card stat"><div class="k">${ic('mail')} שליחת מיילים</div><div class="v" style="color:${mailOk ? 'var(--ok)' : 'var(--bad)'}">${!h.mail.configured ? 'לא מוגדר' : mailOk ? 'תקין' : 'יש שגיאה'}</div><div class="s">${h.mail.sent24h} נשלחו ב-24 שעות${h.mail.lastError ? ` · שגיאה אחרונה ${esc(fmtWhen(h.mail.lastError.at))}` : ''}</div></div>
    <div class="card stat"><div class="k">${ic('bell')} בדיקת התראות</div><div class="v" style="color:${h.alerts.running ? 'var(--ok)' : h.alerts.active ? 'var(--warn)' : 'var(--muted)'}">${h.alerts.running ? 'פועלת' : h.alerts.active ? 'לא רצה' : 'אין פעילות'}</div><div class="s">${h.alerts.active} התראות פעילות${h.alerts.lastRun ? ` · בדיקה אחרונה ${esc(fmtWhen(h.alerts.lastRun.at))}` : ''}</div></div>
    <div class="card stat"><div class="k">${ic('warn')} שגיאות ב-24 שעות</div><div class="v" style="color:${h.errors24h ? 'var(--bad)' : 'var(--ok)'}">${h.errors24h}</div><div class="s">${h.errors24h ? 'פרטים ביומן למטה' : 'הכל תקין'}</div></div></div>`;
}
function testMailModal(path) {
  modal({ title: 'מייל בדיקה', ok: 'שליחה', body: `<div class="fg"><label class="lb" for="t-to">לאן לשלוח</label><input class="field ltr" id="t-to" name="to" type="email" value="${esc(S.me.user ? S.me.user.email || '' : '')}"></div><div class="hint">התוצאה, הצלחה או הסיבה לכישלון, תירשם ביומן.</div>`,
    onOk: async (m) => { await api('POST', path, { to: val(m, 'to') }); toast('מייל הבדיקה נשלח', 'ok'); go(S.view, true); } });
}
VIEWS.activity = (el) => load(el, () => Promise.all([api('GET', '/health'), api('GET', '/account/logins')]), ([h, logins]) => {
  $('#top-acts').innerHTML = `<button class="btn sm" data-test>${ic('mail')} מייל בדיקה</button><button class="btn sm" data-run>${ic('refresh')} בדיקת הודעות עכשיו</button>`;
  $('[data-test]').onclick = () => testMailModal('/mail/test');
  $('[data-run]').onclick = (e) => busy(e.currentTarget, async () => { try { const r = await api('POST', '/alerts/run'); toast(r.skipped ? 'בדיקה כבר רצה ממש עכשיו' : `נבדקו ${r.checked} התראות, נשלחו ${r.sent}`, 'ok'); go('activity', true); } catch (err) { toast(errMsg(err), 'bad'); } });
  el.innerHTML = `<div class="wrap">${healthCards(h)}<div class="card" data-events style="margin-bottom:20px"></div>
    <div class="card"><div class="card-h"><h2>כניסות לחשבון</h2></div>${logins.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>מתי</th><th>איך</th><th>IP</th><th>תוצאה</th></tr></thead><tbody>${logins.map((l) => `<tr><td data-l="מתי">${esc(fmtFull(l.at))}</td><td data-l="איך">${esc(METHOD[l.method] || l.method)}</td><td data-l="IP" class="ltr mono" style="text-align:right">${esc(l.ip || '')}</td><td data-l="תוצאה">${l.ok ? '<span class="chip ok">הצליחה</span>' : '<span class="chip bad">נכשלה</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">אין כניסות רשומות</div>'}</div></div>`;
  eventsBlock(el, '/events');
});
const FEATURES = [
  ['send', 'שליחת הודעות', 'שליחה ומענה בשיחות'],
  ['delete', 'מחיקת הודעות', 'הסתרת הודעות ושיחות'],
  ['systems', 'ניהול מערכות', 'חיבור, עריכה והסרה'],
  ['shares', 'קודי גישה', 'יצירה ושליחה של קודים'],
  ['contacts', 'אנשי קשר', 'שמות ליד המספרים'],
  ['blocked', 'רשימה שחורה', 'חסימת שולחים'],
  ['alerts', 'התראות במייל', 'מייל על כל הודעה'],
  ['activity', 'יומן ופעילות', 'שגיאות, מיילים וכניסות'],
];
const METHOD = { legacy_site: 'מעבר מהאתר הישן', password: 'מייל וסיסמה', legacy_code: 'קוד אישי', smt: 'האזור האישי', signup: 'פתיחת חשבון', reset: 'איפוס סיסמה' };

// ==========================================
//  החשבון שלי
// ==========================================
VIEWS.account = (el) => load(el, () => Promise.all([api('GET', '/me'), api('GET', '/account/sessions')]), ([me, sess]) => {
  S.me = me; const u = me.user;
  el.innerHTML = `<div class="wrap grid" style="align-items:start">
    <div class="card"><div class="card-h"><h2>פרטים</h2></div><div class="card-b">
      <div class="fg"><label class="lb" for="p-name">שם</label><div class="row"><input class="field grow" id="p-name" name="name" value="${esc(u.name)}"><button class="btn" data-save-name>שמירה</button></div></div>
      <div class="fg"><label class="lb">מייל</label><div class="row"><span class="grow ltr" style="text-align:right">${u.email ? esc(u.email) : '<span class="muted">לא הוגדר</span>'}</span><button class="btn sm" data-email>${u.email ? 'שינוי' : 'הוספת מייל'}</button></div>${!u.email ? '<div class="hint">עם מייל אפשר להיכנס עם סיסמה ולאפס אותה</div>' : ''}</div>
      <dl class="kv" style="margin-top:16px"><dt>מצב עבודה</dt><dd>${u.mode === 'direct' ? 'ישירות מול ימות המשיח' : 'דרך השרת (הטוקן מוגן)'}</dd><dt>מכסת מערכות</dt><dd>${u.maxSystems}</dd><dt>הרשאות</dt><dd>${FEATURES.filter(([k]) => u.features && u.features[k] !== false).map(([, t]) => `<span class="chip brand" style="margin:0 0 4px 4px">${t}</span>`).join('') || '—'}</dd><dt>נפתח</dt><dd>${esc(fmtFull(u.createdAt))}</dd></dl>
      <div class="hint">מצב העבודה, המכסה וההרשאות נקבעים על ידי מנהל המערכת.</div></div></div>
    <div class="card"><div class="card-h"><h2>${u.hasPassword ? 'שינוי סיסמה' : 'הגדרת סיסמה'}</h2></div><div class="card-b">
      ${u.hasPassword ? '<div class="fg"><label class="lb" for="p-cur">סיסמה נוכחית</label><input class="field" id="p-cur" name="current" type="password" autocomplete="current-password"></div>' : `<p class="muted" style="margin-top:0">${u.email ? 'הגדירו סיסמה כדי להיכנס עם המייל.' : 'כדי להיכנס עם סיסמה צריך קודם להוסיף מייל.'}</p>`}
      <div class="fg"><label class="lb" for="p-new">סיסמה חדשה</label><input class="field" id="p-new" name="password" type="password" autocomplete="new-password"><div class="hint">לפחות 8 תווים</div></div>
      <button class="btn primary" data-pass>שמירת סיסמה</button><div class="err hidden" data-perr></div></div></div>
    <div class="card"><div class="card-h"><h2>מכשירים מחוברים</h2><button class="btn sm" data-revoke>ניתוק כל השאר</button></div><div class="list">${sess.sessions.map((s) => `<div><div class="grow"><b>${esc(deviceName(s.userAgent))}</b>${s.current ? ' <span class="chip ok">המכשיר הזה</span>' : ''}<div class="muted" style="font-size:13px"><span class="ltr">${esc(s.ip || '')}</span> · פעיל ${esc(fmtWhen(s.lastSeenAt))}</div></div></div>`).join('')}</div></div></div>`;
  $('[data-save-name]', el).onclick = (e) => busy(e.currentTarget, async () => { try { await api('POST', '/account/profile', { name: val(el, 'name') }); toast('נשמר', 'ok'); S.me.user.name = val(el, 'name'); } catch (err) { toast(errMsg(err), 'bad'); } });
  $('[data-email]', el).onclick = emailModal;
  $('[data-pass]', el).onclick = (e) => busy(e.currentTarget, async () => {
    const pe = $('[data-perr]', el); pe.classList.add('hidden');
    try { await api('POST', '/account/password', { current: val(el, 'current'), password: val(el, 'password') }); toast('הסיסמה נשמרה. שאר המכשירים נותקו', 'ok'); go('account', true); }
    catch (err) { pe.textContent = errMsg(err); pe.classList.remove('hidden'); }
  });
  $('[data-revoke]', el).onclick = (e) => busy(e.currentTarget, async () => { try { await api('POST', '/account/sessions/revoke-others'); toast('שאר המכשירים נותקו', 'ok'); go('account', true); } catch (err) { toast(errMsg(err), 'bad'); } });
});
const deviceName = (ua) => { ua = String(ua || ''); const os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'מכשיר'; const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ''; return br ? `${br} · ${os}` : os; };
function emailModal() {
  let step = 1, email = '';
  const m = modal({ title: 'מייל לחשבון', ok: 'שליחת קוד', body: `<div data-s1><div class="fg"><label class="lb" for="em-e">מייל</label><input class="field ltr" id="em-e" name="email" type="email"></div></div><div data-s2 class="hidden"><p style="margin-top:0">שלחנו קוד אל <b class="ltr" data-to></b></p><input class="field codein ltr" name="code" maxlength="6" inputmode="numeric" placeholder="000000" aria-label="קוד"></div>`,
    onOk: async (m) => {
      if (step === 1) { email = val(m, 'email'); await api('POST', '/account/email', { email }); step = 2; $('[data-s1]', m).classList.add('hidden'); $('[data-s2]', m).classList.remove('hidden'); $('[data-to]', m).textContent = email; $('[data-ok]', m).textContent = 'אימות'; $('[name=code]', m).focus(); return false; }
      await api('POST', '/account/email/verify', { email, code: val(m, 'code') }); toast('המייל עודכן', 'ok'); go('account', true);
    } });
}

// ==========================================
//  ניהול הרשת (מנהל)
// ==========================================
VIEWS['admin-users'] = (el) => load(el, () => api('GET', '/admin/users'), (list) => {
  $('#top-acts').innerHTML = `<button class="btn primary sm" data-add>${ic('plus')} משתמש</button>`;
  $('[data-add]').onclick = () => userModal();
  const proxy = list.filter((u) => u.mode === 'proxy').length;
  el.innerHTML = `<div class="wrap"><div class="stats">
      <div class="card stat"><div class="k">${ic('users')} משתמשים</div><div class="v">${list.length}</div><div class="s">${list.filter((u) => u.status === 'blocked').length} חסומים</div></div>
      <div class="card stat"><div class="k">${ic('sys')} מערכות</div><div class="v">${list.reduce((a, u) => a + u.systems, 0)}</div><div class="s">${list.reduce((a, u) => a + u.shares, 0)} קודי גישה</div></div>
      <div class="card stat"><div class="k">${ic('shield')} דרך השרת</div><div class="v">${proxy}</div><div class="s">${list.length - proxy} ישירות מול ימות המשיח</div></div></div>
    <div class="card"><div class="card-h"><div class="search grow" style="max-width:360px">${ic('search')}<input class="field" data-q placeholder="חיפוש שם או מייל" aria-label="חיפוש משתמש"></div></div>
    <div class="scroll"><table class="tbl stack"><thead><tr><th>משתמש</th><th>מצב עבודה</th><th>מערכות</th><th>סטטוס</th><th>כניסה אחרונה</th><th></th></tr></thead><tbody>${list.map((u) => `<tr data-s="${esc((u.name + ' ' + (u.email || '')).toLowerCase())}">
      <td data-l="משתמש"><b>${esc(u.name)}</b><div class="muted ltr" style="font-size:13px;text-align:right">${esc(u.email || 'ללא מייל')}${u.legacy ? ' · מהמערכת הקודמת' : ''}</div></td>
      <td data-l="מצב עבודה">${u.mode === 'direct' ? '<span class="chip warn">ישיר</span>' : '<span class="chip brand">דרך השרת</span>'}</td>
      <td data-l="מערכות">${u.systems} / ${u.maxSystems}</td>
      <td data-l="סטטוס">${u.status === 'active' ? '<span class="chip ok">פעיל</span>' : '<span class="chip bad">חסום</span>'}${FEATURES.some(([k]) => u.features && u.features[k] === false) ? ' <span class="chip warn">הרשאות מוגבלות</span>' : ''}</td>
      <td data-l="כניסה אחרונה">${esc(u.lastLoginAt ? fmtWhen(u.lastLoginAt) : '—')}</td>
      <td style="text-align:left"><button class="btn sm" data-edit="${u.id}">${ic('edit')} עריכה</button></td></tr>`).join('')}</tbody></table></div></div></div>`;
  const q = $('[data-q]', el);
  q.oninput = () => $$('tr[data-s]', el).forEach((r) => r.classList.toggle('hidden', !r.dataset.s.includes(q.value.toLowerCase())));
  $$('[data-edit]', el).forEach((b) => b.onclick = () => userModal(list.find((u) => u.id == b.dataset.edit)));
});
function userModal(u) {
  const c = u || { name: '', email: '', mode: 'proxy', status: 'active', maxSystems: 5, canShare: true, notes: '', legacyCode: '' };
  modal({
    title: u ? `עריכת ${u.name}` : 'משתמש חדש', wide: true,
    body: `<div class="row" style="align-items:flex-start"><div class="fg grow"><label class="lb" for="u-n">שם</label><input class="field" id="u-n" name="name" value="${esc(c.name)}"></div><div class="fg grow"><label class="lb" for="u-e">מייל</label><input class="field ltr" id="u-e" name="email" type="email" value="${esc(c.email || '')}"></div></div>
      <label class="lb">מצב עבודה</label>
      <label class="check"><input type="radio" name="mode" value="proxy" ${c.mode === 'proxy' ? 'checked' : ''}><span><b>דרך השרת</b> (מומלץ)<br><span class="muted" style="font-size:14px">הטוקן נשמר מוצפן בשרת ולא נמסר לדפדפן. כל הקריאות לימות המשיח עוברות דרך השרת.</span></span></label>
      <label class="check"><input type="radio" name="mode" value="direct" ${c.mode === 'direct' ? 'checked' : ''}><span><b>ישירות מול ימות המשיח</b><br><span class="muted" style="font-size:14px">הדפדפן מקבל את הטוקן ופונה לימות המשיח בעצמו. מהיר יותר, אבל הטוקן חשוף למשתמש.</span></span></label>
      <div class="row" style="align-items:flex-start;margin-top:10px"><div class="fg grow"><label class="lb" for="u-m">מכסת מערכות</label><input class="field" id="u-m" name="maxSystems" type="number" min="0" max="1000" value="${c.maxSystems}"></div>
        <div class="fg grow"><label class="lb" for="u-c">קוד אישי (כניסה בקוד)</label><input class="field mono ltr" id="u-c" name="legacyCode" value="${esc(c.legacyCode || '')}" placeholder="ריק = בלי"></div></div>
      ${u ? '' : '<div class="fg"><label class="lb" for="u-p">סיסמה ראשונית (לא חובה)</label><input class="field" id="u-p" name="password" type="text" autocomplete="off"></div>'}
      <label class="lb" style="margin-top:8px">מה המשתמש רואה ומה מותר לו</label>
      <div class="hint" style="margin:-2px 0 6px">צפייה בהודעות והחשבון שלו תמיד מותרים. מה שלא מסומן לא יופיע בתפריט, והשרת יחסום אותו.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,210px),1fr));gap:0 12px">
      ${FEATURES.map(([k, t, d]) => `<label class="check"><input type="checkbox" name="f-${k}" ${(k === 'shares' ? c.canShare : !c.features || c.features[k] !== false) ? 'checked' : ''}><span>${t}<br><span class="muted" style="font-size:13px">${d}</span></span></label>`).join('')}</div>
      <label class="check"><input type="checkbox" name="blocked" ${c.status === 'blocked' ? 'checked' : ''}> <span style="color:var(--bad)">חשבון חסום</span></label>
      <div class="fg" style="margin-top:10px"><label class="lb" for="u-no">הערות פנימיות</label><input class="field" id="u-no" name="notes" value="${esc(c.notes || '')}"></div>
      ${u ? `<div class="row" style="border-top:1px solid var(--line);padding-top:14px;margin-top:6px"><span class="muted grow">נפתח ${esc(fmtFull(u.createdAt))}</span><button type="button" class="btn sm danger" data-del>${ic('trash')} מחיקת המשתמש</button></div>` : ''}`,
    onOpen: (m) => {
      const d = $('[data-del]', m);
      if (d) d.onclick = async () => { m.close(); if (!(await confirmBox('מחיקת משתמש', `למחוק את <b>${esc(u.name)}</b> עם כל המערכות, הקודים וההתראות שלו? אי אפשר לבטל.`, 'מחיקה'))) return; try { await api('DELETE', `/admin/users/${u.id}`); toast('המשתמש נמחק', 'ok'); go('admin-users', true); } catch (e) { toast(errMsg(e), 'bad'); } };
    },
    onOk: async (m) => {
      const features = Object.fromEntries(FEATURES.map(([k]) => [k, val(m, 'f-' + k)]));
      const body = { name: val(m, 'name'), email: val(m, 'email'), mode: $('[name=mode]:checked', m).value, maxSystems: Number(val(m, 'maxSystems')), legacyCode: val(m, 'legacyCode'), canShare: features.shares, features, status: val(m, 'blocked') ? 'blocked' : 'active', notes: val(m, 'notes') };
      if (u) await api('PATCH', `/admin/users/${u.id}`, body); else await api('POST', '/admin/users', { ...body, password: val(m, 'password') });
      toast('נשמר', 'ok'); go('admin-users', true);
    },
  });
}
VIEWS['admin-events'] = (el) => { el.innerHTML = '<div class="wrap"><div class="card" data-events></div></div>'; eventsBlock(el, '/admin/events'); };
VIEWS['admin-settings'] = (el) => load(el, () => api('GET', '/admin/health'), (h) => {
  $('#top-acts').innerHTML = `<button class="btn sm" data-test>${ic('mail')} מייל בדיקה</button><button class="btn sm" data-run>${ic('refresh')} בדיקת הודעות עכשיו</button>`;
  $('[data-test]').onclick = () => testMailModal('/admin/mail/test');
  $('[data-run]').onclick = (e) => busy(e.currentTarget, async () => { try { const r = await api('POST', '/admin/alerts/run'); toast(r.skipped ? 'בדיקה כבר רצה ממש עכשיו' : `נבדקו ${r.checked}, נשלחו ${r.sent}`, 'ok'); go('admin-settings', true); } catch (err) { toast(errMsg(err), 'bad'); } });
  el.innerHTML = `<div class="wrap">${healthCards(h)}<div class="grid" style="align-items:start">
    <div class="card"><div class="card-h"><h2>ברירות מחדל לחשבון חדש</h2></div><div class="card-b">
      <div class="fg"><label class="lb" for="st-m">מכסת מערכות</label><div class="row"><input class="field grow" id="st-m" name="defaultMaxSystems" type="number" min="0" value="${h.settings.defaultMaxSystems}"><button class="btn" data-save>שמירה</button></div></div>
      <div class="hint">חשבונות חדשים נפתחים תמיד במצב "דרך השרת". אפשר לשנות לכל משתמש בנפרד.</div></div></div>
    <div class="card"><div class="card-h"><h2>כתובת לבדיקת ההתראות</h2></div><div class="card-b">
      <p class="muted" style="margin-top:0">בדיקת ההודעות רצה כל דקה מהמשימה המתוזמנת של השרת. אפשר להפעיל אותה גם מבחוץ (למשל מהמתזמן) עם הכתובת הסודית:</p>
      <div class="row"><input class="field mono ltr grow" value="${esc(h.cronUrl)}" readonly onfocus="this.select()" aria-label="כתובת"><button class="ic" data-copy aria-label="העתקה">${ic('copy')}</button></div></div></div></div></div>`;
  $('[data-save]', el).onclick = (e) => busy(e.currentTarget, async () => { try { await api('PUT', '/admin/settings', { defaultMaxSystems: Number(val(el, 'defaultMaxSystems')) }); toast('נשמר', 'ok'); } catch (err) { toast(errMsg(err), 'bad'); } });
  $('[data-copy]', el).onclick = () => copyText(h.cronUrl, 'הכתובת הועתקה');
});

// ==========================================
//  הפעלה
// ==========================================
async function boot() {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  if (code) {
    history.replaceState(null, '', location.pathname + location.hash);
    try { await api('POST', '/auth/code', { code }); }
    catch (e) { S.me = null; renderAuth('code'); setTimeout(() => { const f = $('[name=code]'); if (f) f.value = code; const er = $('[data-err]'); if (er) { er.textContent = errMsg(e); er.classList.remove('hidden'); } }, 0); return; }
  }
  if (location.hash.startsWith('#legacy=')) {
    const token = decodeURIComponent(location.hash.slice(8));
    history.replaceState(null, '', location.pathname);
    try { await api('POST', '/auth/legacy', { token }); } catch (e) { toast('לא הצלחנו להעביר את החיבור מהאתר הישן. אפשר להיכנס עם הקוד', 'bad'); }
  }
  if (location.hash === '#smt' || location.hash === '#smt-admin') {
    const admin = location.hash === '#smt-admin';
    history.replaceState(null, '', location.pathname);
    try { await smtLogin(admin); } catch (e) { toast(errMsg(e), 'bad'); }
  }
  try { S.me = await api('GET', '/me'); }
  catch (e) { S.me = null; }
  if (!S.me) return renderAuth('code');
  S.systems = []; S.contacts = new Map(); S.inbox = null; S.active = null;
  renderShell();
  go(location.hash.slice(1) || navItems()[0][0], true);
}
boot();
})();
