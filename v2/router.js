// ==========================================
//  SMS v2 - נקודת הכניסה: /sms/v2 (ממשק וקישורים) ו-/sms/api/v2 (API)
// ==========================================
import { ok, fail, errorResponse, readJson, ApiError } from './core.js';
import { ensureDb } from './db.js';
import { logEvent } from './log.js';
import { loadSession, handleAuth, handleAccount, clearCookie } from './auth.js';
import { routeApi, meOut, runAlerts, cronKeyOk, handleAlertLinks, handleTracking } from './api.js';
import { UI_HTML, UI_CSS, UI_JS } from './ui-bundle.js';

const page = (body, type) => new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } });

export async function handleV2(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/sms/v2') return Response.redirect(url.origin + '/sms/v2/' + url.search + url.hash, 301);
    if (path === '/sms/v2/' || path === '/sms/v2/index.html') {
        return new Response(UI_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' } });
    }
    if (path === '/sms/v2/app.css') return page(UI_CSS, 'text/css; charset=utf-8');
    if (path === '/sms/v2/app.js') return page(UI_JS, 'application/javascript; charset=utf-8');

    if (path.startsWith('/sms/v2/t/') || path.startsWith('/sms/v2/n/')) {
        try {
            await ensureDb(env);
            const res = path.startsWith('/sms/v2/t/') ? await handleTracking(env, path) : await handleAlertLinks(env, path);
            if (res) return res;
        } catch (e) {
            console.error('v2 link error', e);
        }
        return new Response('לא נמצא', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }

    if (path.startsWith('/sms/api/v2/')) return api(request, env, ctx, url);
    return null;
}

async function api(request, env, ctx, url) {
    const method = request.method;
    const parts = url.pathname.slice('/sms/api/v2/'.length).split('/').filter(Boolean);
    try {
        await ensureDb(env);

        // קריאה חיצונית לבדיקת ההתראות (מתזמן): /sms/api/v2/cron/<key>
        if (parts[0] === 'cron') {
            if (!(await cronKeyOk(env, parts[1]))) fail('NOT_FOUND');
            return ok(await runAlerts(env, { by: 'url' }));
        }

        // הגנה מ-CSRF: בקשות משנות חייבות כותרת X-SMT או Authorization (דפדפן זר לא יכול לשלוח אותן בלי CORS)
        const mutating = method !== 'GET' && method !== 'HEAD';
        if (mutating && !request.headers.get('X-SMT') && !request.headers.get('Authorization')) fail('FORBIDDEN', 'חסרה כותרת X-SMT');
        const body = mutating ? await readJson(request) : {};

        // ריצה אגבית של בדיקת ההתראות, למקרה שהמתזמן לא רץ
        if (ctx && ctx.waitUntil) ctx.waitUntil(runAlerts(env, { by: 'traffic' }).catch((e) => logEvent(env, { level: 'error', kind: 'alerts', message: 'בדיקת התראות נכשלה: ' + e.message })));

        if (parts[0] === 'auth') {
            const action = parts.slice(1).join('/');
            if (action === 'logout') {
                const s = await loadSession(env, request).catch(() => null);
                if (s) await env.DB.prepare('DELETE FROM v2_sessions WHERE id = ?').bind(s.sessionId).run();
                return ok({}, 200, { 'Set-Cookie': clearCookie });
            }
            if (!mutating) fail('METHOD_NOT_ALLOWED');
            const r = await handleAuth(env, request, action, body);
            if (!r.session) return ok(r);
            const s = await loadSessionFromToken(env, request, r.session.token);
            const me = await meOut(env, s);
            return ok({ ...me, token: r.session.token }, 200, { 'Set-Cookie': r.session.cookie });
        }

        const sctx = await loadSession(env, request);
        if (!sctx) fail('UNAUTHENTICATED');
        return ok(await routeApi(env, request, sctx, method, parts, body, url, handleAccount));
    } catch (e) {
        if (!(e instanceof ApiError)) {
            console.error('v2 api error', e);
            await logEvent(env, { level: 'error', kind: 'system', message: `שגיאת שרת ב-${method} /${parts.join('/')}: ${e && e.message}`, detail: { stack: String(e && e.stack).slice(0, 1500) } });
        }
        return errorResponse(e);
    }
}

// טוען את ההקשר של סשן שנוצר זה עתה
function loadSessionFromToken(env, request, token) {
    const h = new Headers(request.headers);
    h.set('Authorization', 'Bearer ' + token);
    return loadSession(env, new Request(request.url, { headers: h }));
}
