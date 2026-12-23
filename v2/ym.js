// ==========================================
//  SMS v2 - קריאות לימות המשיח
// ==========================================
import { ApiError, fail } from './core.js';

const YM_API = 'https://www.call2all.co.il/ym/api/';
const TIMEOUT_MS = 15000;

// מחזיר את התשובה, או זורק ApiError עם קוד מדויק
export async function ym(action, token, params = {}) {
    const url = new URL(YM_API + action);
    for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
    url.searchParams.set('token', token);
    let res, text;
    try {
        res = await fetch(url.toString(), { signal: AbortSignal.timeout(TIMEOUT_MS) });
        text = await res.text();
    } catch (e) {
        fail(e && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNREACHABLE');
    }
    let data;
    try { data = JSON.parse(text); } catch (e) { fail('UPSTREAM_BAD_RESPONSE', undefined, { upstreamHttpStatus: res.status }); }
    if (!data || data.responseStatus !== 'OK') {
        throw new ApiError('UPSTREAM_REJECTED', data && data.message ? `ימות המשיח: ${data.message}` : undefined,
            { upstreamStatus: data ? data.responseStatus ?? null : null });
    }
    return data;
}

// שורות -> מבנה אחיד
export function normIncoming(rows) {
    return (Array.isArray(rows) ? rows : []).filter(Boolean).map((r) => ({
        dir: 'in',
        phone: String(r.source ?? r.phone ?? r.from ?? '').trim(),
        text: String(r.message ?? ''),
        time: String(r.receive_date ?? r.date ?? ''),
        status: '',
    }));
}
export function normOutgoing(rows) {
    return (Array.isArray(rows) ? rows : []).filter(Boolean).map((r) => ({
        dir: 'out',
        phone: String(r.To ?? r.to ?? r.phone ?? '').trim(),
        text: String(r.Message ?? r.message ?? ''),
        time: String(r.Time ?? r.time ?? ''),
        status: String(r.DeliveryReport ?? r.status ?? ''),
    }));
}
// טביעת אצבע קצרה להודעה (FNV-1a) - לזיהוי הודעה להסתרה ולהתראות
export function msgKey(m) {
    const s = `${m.dir}|${m.phone}|${m.time}|${m.text}`;
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36) + s.length.toString(36);
}
