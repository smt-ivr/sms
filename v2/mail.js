// ==========================================
//  SMS v2 - שליחת מיילים (Resend) עם תיעוד מלא
// ==========================================
// כל שליחה נרשמת ב-v2_events: הצלחה, או כישלון עם הסיבה המדויקת שהחזיר Resend.
// התבניות המעוצבות משותפות עם הגרסה הישנה (../mail.js).
import { getMailKey, shell, button, esc } from '../mail.js';
import { logEvent } from './log.js';

const FROM_ADDRESS = 'sms@smti.uk';

// מחזיר { ok, id } או { ok: false, code, error }
export async function sendMail(env, { to, subject, html, text, fromName = 'S.M.T', headers, userId = null, what = 'מייל' }) {
    const res = await deliver(env, { to, subject, html, text, fromName, headers });
    await logEvent(env, {
        level: res.ok ? 'info' : 'error',
        kind: 'mail',
        userId,
        message: res.ok ? `${what} נשלח אל ${to}` : `${what} אל ${to} לא נשלח: ${res.error}`,
        detail: res.ok ? { to, subject, id: res.id } : { to, subject, httpStatus: res.httpStatus || null, response: res.raw || null },
    });
    return res;
}

async function deliver(env, { to, subject, html, text, fromName, headers }) {
    let key = '';
    try { key = await getMailKey(env); }
    catch (e) { return { ok: false, code: 'MAIL_NOT_CONFIGURED', error: 'לא ניתן לקרוא את מפתח המייל מהמסד: ' + (e && e.message) }; }
    if (!key) return { ok: false, code: 'MAIL_NOT_CONFIGURED', error: 'מפתח המייל (Resend) לא מוגדר' };
    const name = String(fromName).replace(/["<>\r\n]/g, '').slice(0, 60);
    let res;
    try {
        res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: `${name} <${FROM_ADDRESS}>`, to: [to], subject, html, text, ...(headers ? { headers } : {}) }),
            signal: AbortSignal.timeout(15000),
        });
    } catch (e) {
        const timeout = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
        return { ok: false, code: 'MAIL_FAILED', error: timeout ? 'שרת המייל לא הגיב תוך 15 שניות' : 'אין תקשורת עם שרת המייל', raw: String(e && e.message) };
    }
    const body = await res.text().catch(() => '');
    let data = {};
    try { data = JSON.parse(body); } catch (e) { /* ignore */ }
    if (!res.ok) return { ok: false, code: 'MAIL_FAILED', httpStatus: res.status, error: explain(res.status, data.message), raw: body.slice(0, 1000) };
    return { ok: true, id: data.id };
}

function explain(status, msg) {
    const m = String(msg || '');
    if (status === 401 || (status === 403 && /api key/i.test(m))) return `מפתח ה-Resend אינו תקין (${status})`;
    if (status === 403 && /domain/i.test(m)) return `הדומיין של השולח לא מאומת ב-Resend: ${m}`;
    if (status === 403) return `Resend סירב לשלוח (${status}): ${m}`;
    if (status === 422) return `פרטי המייל נדחו (${status}): ${m}`;
    if (status === 429) return 'חריגה ממכסת השליחה של Resend, נסו שוב בעוד רגע';
    if (status >= 500) return `שרת המייל החזיר שגיאה (${status})`;
    return `שליחת המייל נכשלה (${status})${m ? ': ' + m : ''}`;
}

const p = (t) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#334155">${t}</p>`;
const codeBox = (code) => `<div style="margin:6px 0 20px;padding:16px;border-radius:12px;background:#eff6ff;border:1px solid #bfdbfe;text-align:center;
    font-size:32px;font-weight:800;letter-spacing:8px;color:#1e3a8a;font-family:Consolas,monospace" dir="ltr">${esc(code)}</div>`;

export function verifyCodeMail({ name, code, purpose }) {
    const reset = purpose === 'reset';
    const title = reset ? 'איפוס סיסמה' : 'אימות כתובת המייל';
    const inner = p(`שלום${name ? ' ' + esc(name) : ''},<br>${reset ? 'התקבלה בקשה לאיפוס הסיסמה לחשבון שלך.' : 'כדי להשלים את פתיחת החשבון, הזינו את הקוד הבא:'}`)
        + codeBox(code)
        + `<div style="font-size:13px;color:#64748b;line-height:1.7">הקוד בתוקף ל-15 דקות. לא ביקשת? אפשר להתעלם מהמייל.</div>`;
    return {
        subject: `${title}: ${code}`,
        html: shell({ title, preheader: `הקוד שלך: ${code}`, inner }),
        text: `${title}\n\nהקוד שלך: ${code}\nהקוד בתוקף ל-15 דקות.`,
    };
}

export function testMail({ who }) {
    const inner = p(`זהו מייל בדיקה${who ? ' שנשלח על ידי ' + esc(who) : ''}. אם הוא הגיע, שליחת המיילים מהמערכת תקינה.`);
    return { subject: 'מייל בדיקה ממערכת ה-SMS', html: shell({ title: 'שליחת המיילים עובדת ✓', preheader: 'מייל בדיקה', inner }), text: 'מייל בדיקה: שליחת המיילים עובדת.' };
}

export { button };
