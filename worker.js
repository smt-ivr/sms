import htmlContent from './html.js';
import cssContent from './css.js';
import mfaJsContent from './mfa.js';
import appJsContent from './app.js';
import handleAuthApi from './auth-api.js';
import handleAdminApi from './admin-api.js';
import handleProxyApi from './proxy-api.js';
import adminHtmlContent from './admin-html.js';
import adminCssContent from './admin-css.js';
import adminAppJsContent from './admin-app.js';
import { fail } from './http.js';
import { handleTracking } from './tracking.js';
import { handleNotifyLinks } from './notify.js';
import { handleV2 } from './v2/router.js';
import { runAlerts } from './v2/api.js';
import { ensureDb } from './v2/db.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // גרסה 2: /sms/v2 ו-/sms/api/v2
    if (path.startsWith('/sms/v2') || path.startsWith('/sms/api/v2/')) {
      const res = await handleV2(request, env, ctx);
      if (res) return res;
    }

    // מעקב מיילים (פתיחה / לחיצה) וקישורי אישור / ביטול התראות
    if (path.startsWith('/sms/t/')) {
      const res = await handleTracking(request, env, path, url);
      if (res) return res;
    }
    if (path.startsWith('/sms/n/')) {
      const res = await handleNotifyLinks(request, env, path);
      if (res) return res;
    }

    // ניתוב ל-Proxy (תומך בנתיב המלא)
    if (path.startsWith('/sms/api/proxy/') || path.startsWith('/api/proxy/')) {
      return handleProxyApi(request, env);
    }

    // ניתוב ל-API הניהול ופורטל המשתמשים
    if (path.includes('/api/admin') || path.includes('/api/user')) {
      return handleAdminApi(request, env);
    }

    // ניתוב ל-API האבטחה
    if (path.includes('/api/auth')) {
      return handleAuthApi(request, env);
    }

    // עמוד פורטל הניהול והמשתמשים
    if (path.includes('/manage-tokens')) {
      return new Response(adminHtmlContent, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    // ספריות עיצוב ולוגיקה של פורטל הניהול
    if (path.endsWith('admin-style.css')) {
      return new Response(adminCssContent, {
        headers: { 'Content-Type': 'text/css; charset=utf-8' },
      });
    }
    if (path.endsWith('admin-app.js')) {
      return new Response(adminAppJsContent, {
        headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
      });
    }

    // ניתובים לאפליקציה הראשית
    if (path === '/sms') {
      return Response.redirect(url.origin + '/sms/' + url.search, 301); // שומר פרמטרים כמו ?code=
    }

    if (path === '/' || path === '/index.html' || path === '/sms/') {
      return new Response(htmlContent, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    if (path.endsWith('style.css')) {
      return new Response(cssContent, {
        headers: { 'Content-Type': 'text/css; charset=utf-8' },
      });
    }

    if (path.endsWith('mfa.js')) {
      return new Response(mfaJsContent, {
        headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
      });
    }

    if (path.endsWith('app.js')) {
      return new Response(appJsContent, {
        headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
      });
    }

    if (path.includes('/api/')) return fail('NOT_FOUND');
    return new Response('404 Not Found (Path: ' + path + ')', { status: 404 });
  },

  // כל דקה: בדיקת הודעות SMS חדשות ושליחת התראות במייל (גרסה 2. ההתראות הישנות הועתקו אליה)
  async scheduled(event, env, ctx) {
    ctx.waitUntil(ensureDb(env).then(() => runAlerts(env, { by: 'cron' })).catch((e) => console.error('v2 alerts cron error:', e)));
  },
};
