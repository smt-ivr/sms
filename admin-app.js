export default `let currentRole = null;
let credentials = null;
let currentView = '';

function showLoader(show=true, text="טוען נתונים...") { 
    document.getElementById('loader-text').textContent = text;
    document.getElementById('global-loader').classList.toggle('hidden', !show); 
}

function showToast(msg, type='success') {
    const toast = document.getElementById('toast');
    toast.innerHTML = \`<span class="material-symbols-rounded">\${type === 'success' ? 'check_circle' : 'error'}</span> \${msg}\`;
    toast.className = \`toast \${type} show\`;
    setTimeout(() => toast.classList.remove('show'), 4000);
}

function switchLogin(type) {
    document.getElementById('tab-user').classList.toggle('active', type==='user');
    document.getElementById('tab-admin').classList.toggle('active', type==='admin');
    document.getElementById('form-user').classList.toggle('hidden', type==='admin');
    document.getElementById('form-admin').classList.toggle('hidden', type==='user');
}

async function apiCall(endpoint, method='GET', body=null) {
    const headers = { 'Content-Type': 'application/json' };
    if(currentRole === 'admin') headers['x-admin-password'] = credentials;
    if(currentRole === 'user') headers['x-user-code'] = credentials;

    try {
        const res = await fetch('/sms' + endpoint, { method, headers, body: body ? JSON.stringify(body) : null });
        const data = await res.json();
        
        if(!res.ok) {
            if(res.status === 401 || res.status === 403) logout(data.error || "הגישה נדחתה, נא להתחבר מחדש");
            throw new Error(data.error || 'שגיאת רשת בלתי צפויה');
        }
        return data;
    } catch(e) {
        showLoader(false);
        showToast(e.message, 'error');
        throw e;
    }
}

function toggleRegister(show) {
    document.getElementById('login-sections').classList.toggle('hidden', show);
    document.getElementById('register-sections').classList.toggle('hidden', !show);
    document.getElementById('reg-init-section').classList.remove('hidden');
    document.getElementById('reg-verify-section').classList.add('hidden');
}

function isValidEmail(email) {
    const re = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$/;
    return re.test(email);
}

async function registerInit() {
    const name = document.getElementById("reg-name").value.trim();
    const email = document.getElementById("reg-email").value.trim().toLowerCase();
    const emailConfirm = document.getElementById("reg-email-confirm").value.trim().toLowerCase();
    const code = document.getElementById("reg-code").value.trim();

    if (!name || !email || !emailConfirm || !code) return showToast('נא למלא את כל השדות בצורה תקינה', 'error');
    if (email !== emailConfirm) return showToast('כתובות האימייל שהוזנו אינן תואמות', 'error');
    if (!isValidEmail(email)) return showToast('כתובת האימייל אינה בפורמט חוקי (לדוגמה: name@gmail.com)', 'error');
    if (code.length < 6 || code.length > 15 || !/^\\d+$/.test(code)) return showToast('הקוד הסודי חייב להכיל 6 עד 15 ספרות בלבד', 'error');

    showLoader(true, "מכין חשבון ושולח קוד אימות...");
    try {
        await apiCall('/api/auth/register/init', 'POST', { email, name, personalCode: code });
        showLoader(false);
        document.getElementById('reg-init-section').classList.add('hidden');
        document.getElementById('reg-verify-section').classList.remove('hidden');
        showToast("קוד אימות נשלח בהצלחה למייל!", "success");
    } catch (e) {}
}

async function registerVerify() {
    const email = document.getElementById("reg-email").value.trim().toLowerCase();
    const name = document.getElementById("reg-name").value.trim();
    const personalCode = document.getElementById("reg-code").value.trim();
    const verifyCode = document.getElementById("reg-verify-code").value.trim();

    if (!verifyCode || verifyCode.length !== 6) return showToast("יש להזין קוד אימות חוקי בעל 6 ספרות", "error");

    showLoader(true, "מאמת ויוצר חשבון...");
    try {
        await apiCall('/api/auth/register/verify', 'POST', { email, verifyCode, name, personalCode });
        showLoader(false);
        showToast("החשבון נוצר בהצלחה! מתחבר...", "success");
        
        toggleRegister(false);
        document.getElementById('login-code').value = personalCode;
        setTimeout(() => { loginUser(); }, 800);
    } catch (e) {}
}

async function loginAdmin() {
    const pass = document.getElementById('login-pass').value;
    if(!pass) return showToast('נא להזין סיסמת מנהל', 'error');
    credentials = pass; currentRole = 'admin';
    showLoader(true, "מאמת הרשאות...");
    try {
        await apiCall('/api/admin/codes'); 
        showLoader(false);
        initAdminApp();
    } catch(e) {}
}

// כניסה ישירה מהאזור האישי של SMT, בלי קוד ובלי סיסמה (admin = ניהול הרשת, לבעלים הראשי בלבד)
async function smtLogin(admin) {
    switchLogin(admin ? 'admin' : 'user');
    showLoader(true, "נכנס מהאזור האישי...");
    try {
        const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) }).then(r => r.json());
        const { pass } = await post('/my/api/pass', { to: 'sms' });
        if (!pass) throw new Error('צריך להיכנס קודם לאזור האישי: smti.uk/my');
        const r = await post('/sms/api/auth/smt', { pass, admin });
        if (r.error) throw new Error(r.error);
        document.getElementById(admin ? 'login-pass' : 'login-code').value = admin ? r.password : r.code;
    } catch (e) {
        showLoader(false);
        return showToast(/[א-ת]/.test(e.message) ? e.message : 'הכניסה מהאזור האישי לא הצליחה', 'error');
    }
    return admin ? loginAdmin() : loginUser();
}

async function loginUser() {
    const code = document.getElementById('login-code').value;
    if(!code) return showToast('נא להזין קוד אישי', 'error');
    credentials = code; currentRole = 'user';
    showLoader(true, "טוען נתוני משתמש...");
    try {
        const data = await apiCall('/api/user/data');
        showLoader(false);
        initUserApp(data.user);
    } catch(e) {}
}

function logout(msg=null) {
    currentRole = null; credentials = null;
    document.getElementById('app-layout').style.display = 'none';
    document.getElementById('login-screen').style.display = 'flex';
    document.getElementById('login-pass').value = '';
    document.getElementById('login-code').value = '';
    toggleRegister(false);
    if(msg) showToast(msg, 'error');
}

function initAdminApp() {
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('app-layout').style.display = 'flex';
    document.getElementById('brand-subtitle').textContent = 'מנהל רשת עליון';
    
    const menu = document.getElementById('menu-items');
    menu.innerHTML = \`
        <div class="menu-item" onclick="loadAdminView('users')"><span class="material-symbols-rounded">group</span> ניהול משתמשים (לקוחות)</div>
        <div class="menu-item" onclick="loadAdminView('logs')"><span class="material-symbols-rounded">manage_search</span> יומן פעולות (Logs)</div>
        <div class="menu-item" onclick="loadAdminView('settings')"><span class="material-symbols-rounded">admin_panel_settings</span> הגדרות פורטל</div>
    \`;
    loadAdminView('users');
}

function initUserApp(user) {
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('app-layout').style.display = 'flex';
    document.getElementById('brand-subtitle').textContent = 'שלום, ' + user.owner_name;
    
    const menu = document.getElementById('menu-items');
    menu.innerHTML = \`
        <div class="menu-item" onclick="loadUserView('systems')"><span class="material-symbols-rounded">dns</span> המערכות שלי</div>
        <div class="menu-item" onclick="loadUserView('logs')"><span class="material-symbols-rounded">history</span> היסטוריית כניסות</div>
        \${user.allow_temp_codes ? \`<div class="menu-item" onclick="loadUserView('temp_codes')"><span class="material-symbols-rounded">timer</span> קודי גישה (Proxy)</div>\` : ''}
        <div class="menu-item" onclick="loadUserView('notify')"><span class="material-symbols-rounded">notifications_active</span> התראות במייל</div>
    \`;
    loadUserView('systems');
}

function refreshCurrentData() {
    if(currentRole === 'admin') loadAdminView(currentView);
    else loadUserView(currentView);
}

function setTopbar(title, icon) {
    document.getElementById('topbar-title').innerHTML = \`<span class="material-symbols-rounded" style="color:var(--primary); font-size:28px;">\${icon}</span> \${title}\`;
    document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('active'));
    if(event && event.currentTarget) event.currentTarget.classList.add('active');
}

async function loadAdminView(view) {
    currentView = view;
    const container = document.getElementById('view-container');
    showLoader();
    
    if(view === 'users') {
        setTopbar('ניהול לקוחות וקודים', 'group');
        const users = await apiCall('/api/admin/codes');
        
        let html = \`
            <div class="stats-grid">
                <div class="stat-card">
                    <div class="stat-icon"><span class="material-symbols-rounded">group</span></div>
                    <div class="stat-info"><div>סה"כ לקוחות</div><div>\${users.length}</div></div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><span class="material-symbols-rounded">dns</span></div>
                    <div class="stat-info"><div>מערכות מחוברות</div><div>\${users.reduce((sum, u) => sum + u.current_systems, 0)}</div></div>
                </div>
            </div>
            <div class="card">
                <div class="card-header">
                    <h3>רשימת משתמשים</h3>
                    <button class="btn-primary" onclick="openAdminUserModal()"><span class="material-symbols-rounded">person_add</span> הוסף משתמש</button>
                </div>
                <table>
                    <tr><th>מזהה</th><th>שם / חברה</th><th>קוד סודי</th><th>ניצול מערכות</th><th>סטטוס</th><th>הרשאת Proxy</th><th>פעולות</th></tr>
                    \${users.map(u => \`
                        <tr>
                            <td>#\${u.id}</td><td style="font-weight:bold;">\${u.owner_name}\${u.email ? '<div dir="ltr" style="font-weight:400; font-size:12px; color:var(--text-muted); text-align:right">' + u.email + '</div>' : ''}</td><td>\${u.code}</td>
                            <td>\${u.current_systems} / \${u.max_systems}</td>
                            <td><span class="badge \${u.is_blocked ? 'red' : 'green'}">\${u.is_blocked ? 'חסום' : 'פעיל'}</span></td>
                            <td>\${u.allow_temp_codes ? '<span class="badge green">כן</span>' : '<span class="badge red">לא</span>'}</td>
                            <td>
                                <button class="btn-outline" style="padding:6px 12px; border-radius:8px;" onclick="openAdminUserModal(\${u.id}, '\${u.code}', '\${u.owner_name}', \${u.max_systems}, \${u.is_blocked}, \${u.allow_temp_codes}, '\${u.email || ''}')">ערוך</button>
                                <button class="btn-outline" style="padding:6px 12px; border-radius:8px; border-color:var(--danger); color:var(--danger);" onclick="deleteUser(\${u.id})">מחק</button>
                            </td>
                        </tr>
                    \`).join('')}
                </table>
            </div>\`;
        container.innerHTML = html;
    }
    
    if(view === 'logs') {
        setTopbar('יומן פעולות גלובלי', 'history');
        const logs = await apiCall('/api/admin/logs');
        container.innerHTML = \`<div class="card"><table>
            <tr><th>תאריך וזמן</th><th>משתמש</th><th>מערכת</th><th>IP</th></tr>
            \${logs.map(l => \`<tr><td style="direction:ltr">\${new Date(l.timestamp).toLocaleString('he-IL')}</td><td><span class="badge" style="background:#f1f5f9; color:#334155">\${l.owner_name||'נמחק'}</span></td><td>\${l.description||'נמחק'}</td><td style="font-family:monospace">\${l.ip_address}</td></tr>\`).join('')}
        </table></div>\`;
    }

    if(view === 'settings') {
        setTopbar('הגדרות אבטחה', 'admin_panel_settings');
        container.innerHTML = \`
            <div class="card" style="max-width:500px">
                <div class="card-header"><h3>שינוי סיסמת מנהל עליון</h3></div>
                <div style="padding:30px;">
                    <div class="form-group">
                        <label>סיסמה חדשה</label>
                        <input type="password" id="new-admin-pass" class="form-control" placeholder="הקש סיסמה חדשה..." />
                    </div>
                    <button class="btn-primary" onclick="changeAdminPass()" style="width:100%">עדכן סיסמה</button>
                </div>
            </div>\`;
    }
    showLoader(false);
}

async function changeAdminPass() {
    const newPassword = document.getElementById('new-admin-pass').value;
    if(!newPassword) return;
    showLoader();
    await apiCall('/api/admin/settings/password', 'POST', {newPassword});
    showLoader(false);
    showToast('הסיסמה שונתה בהצלחה');
    credentials = newPassword;
    document.getElementById('new-admin-pass').value = '';
}

async function deleteUser(id) {
    if(!confirm('אזהרה: מחיקת משתמש תמחק גם את כל המערכות וההיסטוריה שלו. להמשיך?')) return;
    showLoader();
    await apiCall(\`/api/admin/codes/\${id}\`, 'DELETE');
    showLoader(false);
    showToast('המשתמש הוסר לצמיתות');
    loadAdminView('users');
}

window.openAdminUserModal = function(id=null, code='', name='', max=5, blocked=0, allowTemp=0, email='') {
    document.getElementById('modal-title').textContent = id ? 'עריכת פרטי לקוח' : 'הוספת לקוח חדש';
    document.getElementById('modal-body').innerHTML = \`
        <div class="form-group"><label>שם הלקוח / העסק</label><input type="text" id="m-name" class="form-control" value="\${name}"></div>
        <div class="form-group"><label>מייל לכניסה ישירה מהאזור האישי (לא חובה)</label><input type="email" id="m-email" class="form-control" dir="ltr" value="\${email}"></div>
        <div class="form-group"><label>קוד התחברות סודי</label><input type="text" id="m-code" class="form-control" value="\${code}"></div>
        <div class="form-group"><label>מכסת מערכות מקסימלית</label><input type="number" id="m-max" class="form-control" value="\${max}"></div>
        <div class="form-group" style="display:flex; align-items:center; gap:10px; margin-top:20px;">
            <input type="checkbox" id="m-block" \${blocked ? 'checked' : ''} style="width:18px; height:18px;">
            <label style="margin:0; font-size:15px; color:var(--danger)">משתמש חסום לגישה</label>
        </div>
        <div class="form-group" style="display:flex; align-items:center; gap:10px; margin-top:10px;">
            <input type="checkbox" id="m-temp-codes" \${allowTemp ? 'checked' : ''} style="width:18px; height:18px;">
            <label style="margin:0; font-size:15px; color:var(--success)">הרשאה להנפקת קודי גישה (Proxy)</label>
        </div>
    \`;
    document.getElementById('modal-save-btn').onclick = async () => {
        const body = {
            owner_name: document.getElementById('m-name').value,
            code: document.getElementById('m-code').value,
            email: document.getElementById('m-email').value,
            max_systems: parseInt(document.getElementById('m-max').value),
            is_blocked: document.getElementById('m-block').checked ? 1 : 0,
            allow_temp_codes: document.getElementById('m-temp-codes').checked ? 1 : 0
        };
        showLoader();
        if(id) await apiCall(\`/api/admin/codes/\${id}\`, 'PUT', body);
        else await apiCall('/api/admin/codes', 'POST', body);
        
        closeModal(); showToast('הפרטים נשמרו בהצלחה'); loadAdminView('users');
    };
    document.getElementById('generic-modal').classList.add('show');
}

async function loadUserView(view) {
    currentView = view;
    const container = document.getElementById('view-container');
    showLoader();
    
    if(view === 'systems') {
        setTopbar('ניהול המערכות שלי', 'dns');
        const data = await apiCall('/api/user/data');
        
        let html = \`
            <div class="stats-grid">
                <div class="stat-card">
                    <div class="stat-icon"><span class="material-symbols-rounded">memory</span></div>
                    <div class="stat-info"><div>מערכות בשימוש (מתוך \${data.user.max_systems})</div><div>\${data.systems.length}</div></div>
                </div>
            </div>
            <div class="card">
                <div class="card-header">
                    <h3>רשימת מערכות מקושרות</h3>
                    <button class="btn-primary" onclick="openUserSystemModal(null, '', '')"><span class="material-symbols-rounded">add</span> חיבור מערכת חדשה</button>
                </div>
                <table>
                    <tr><th>תיאור מערכת</th><th>טוקן חיבור (Token)</th><th>פעולות</th></tr>
                    \${data.systems.map(s => \`
                        <tr>
                            <td style="font-weight:bold;">\${s.description}</td><td style="direction:ltr; font-family:monospace; color:var(--text-muted)">\${s.token}</td>
                            <td>
                                <button class="btn-outline" style="padding:6px 12px; border-radius:8px;" onclick="openUserSystemModal(\${s.id}, '\${s.description}', '\${s.token}')">ערוך</button>
                                <button class="btn-outline" style="padding:6px 12px; border-radius:8px; border-color:var(--danger); color:var(--danger);" onclick="deleteSystem(\${s.id})">הסר</button>
                            </td>
                        </tr>
                    \`).join('')}
                    \${data.systems.length === 0 ? '<tr><td colspan="3" style="text-align:center; padding:40px; color:var(--text-muted)">לא נמצאו מערכות מקושרות לחשבון זה</td></tr>' : ''}
                </table>
            </div>\`;
        container.innerHTML = html;
    }
    
    if(view === 'logs') {
        setTopbar('היסטוריית כניסות לאפליקציה', 'manage_search');
        const logs = await apiCall('/api/user/logs');
        container.innerHTML = \`<div class="card"><table>
            <tr><th>תאריך וזמן</th><th>מערכת שנבחרה</th><th>כתובת IP</th></tr>
            \${logs.map(l => \`<tr><td style="direction:ltr">\${new Date(l.timestamp).toLocaleString('he-IL')}</td><td><span class="badge" style="background:#f1f5f9; color:#334155">\${l.description||'מערכת הוסרה'}</span></td><td style="font-family:monospace">\${l.ip_address}</td></tr>\`).join('')}
            \${logs.length === 0 ? '<tr><td colspan="3" style="text-align:center; padding:40px; color:var(--text-muted)">טרם בוצעו כניסות למערכות</td></tr>' : ''}
        </table></div>\`;
    }

    if(view === 'notify') {
        await renderNotifyView(container);
    }

    if(view === 'temp_codes') {
        setTopbar('ניהול קודי גישה', 'timer');
        const codes = await apiCall('/api/user/temp_codes');
        const { systems, client_ip } = await apiCall('/api/user/data');
        myIp = client_ip || '';
        
        container.innerHTML = \`
            <div class="card">
                <div class="card-header">
                    <h3>קודים פעילים</h3>
                    <button class="btn-primary" onclick="openTempCodeModal('\${encodeURIComponent(JSON.stringify(systems))}')"><span class="material-symbols-rounded">add</span> הנפק קוד</button>
                </div>
                <div class="table-scroll"><table class="compact-table">
                    <tr><th>קוד גישה</th><th>תיאור</th><th>מערכת מקושרת</th><th>שולחים מורשים</th><th>הגבלת IP</th><th>הרשאות</th><th>תוקף</th><th>שימושים</th><th>סטטוס</th><th>פעולות</th></tr>
                    \${codes.map(c => {
                        const isExpired = Date.now() > c.expires_at;
                        const timeStr = fmtExpiry(c.expires_at);
                        const ips = (c.allowed_ips || '').split(',').filter(Boolean);
                        const ipCell = ips.length
                            ? ips.join('<br>')
                            : (c.lock_first_ip
                                ? '<span class="badge" style="background:#fef3c7; color:#92400e">יינעל בכניסה הראשונה</span>'
                                : '<span class="badge" style="background:#f1f5f9; color:#334155">מכל מקום</span>');
                        const phones = (c.allowed_phones || '').split(',').filter(Boolean);
                        const perms = [
                            c.allow_incoming ? 'נכנסות' : null,
                            c.allow_outgoing ? 'יוצאות' : null,
                            c.allow_send ? 'שליחה' : null,
                            c.allow_manage ? 'מחיקה וחסימה' : null
                        ].filter(Boolean);
                        tempCodesCache[c.id] = c;
                        return \`<tr>
                            <td style="font-family:monospace; font-weight:bold; font-size:16px;">\${c.temp_code}\${mailStatusLine(c)}</td>
                            <td>\${escapeHtml(c.label || '')}</td>
                            <td>\${escapeHtml(c.system_desc)}</td>
                            <td style="direction:ltr; font-family:monospace;">\${phones.length ? phones.map(escapeHtml).join('<br>') : '<span class="badge" style="background:#f1f5f9; color:#334155">הכל</span>'}</td>
                            <td style="direction:ltr; font-family:monospace;">\${ipCell}</td>
                            <td>\${perms.map(p => \`<span class="badge \${p === 'שליחה' ? 'red' : 'green'}" style="margin:2px">\${p}</span>\`).join('')}</td>
                            <td style="direction:ltr">\${timeStr}</td>
                            <td>\${c.usage_count}</td>
                            <td><span class="badge \${c.is_active && !isExpired ? 'green' : 'red'}">\${c.is_active ? (isExpired ? 'פג תוקף' : 'פעיל') : 'מושבת'}</span></td>
                            <td>
                                <button class="btn-outline" style="padding:6px; border-radius:8px;" onclick="openTempScopeModal(\${c.id})">הרשאות</button>
                                <button class="btn-outline" style="padding:6px; border-radius:8px;" onclick="copyTempLink(\${c.id})">העתק קישור</button>
                                <button class="btn-outline" style="padding:6px; border-radius:8px; border-color:var(--primary); color:var(--primary);" onclick="openTempEmailModal(\${c.id})">שלח במייל</button>
                                <button class="btn-outline" style="padding:6px; border-radius:8px;" onclick="openTempRenameModal(\${c.id})">שנה קוד</button>
                                <button class="btn-outline" style="padding:6px; border-radius:8px;" onclick="openTempExpiryModal(\${c.id})">תוקף</button>
                                <button class="btn-outline" style="padding:6px; border-radius:8px;" onclick="manageTempCode(\${c.id}, 'toggle')">\${c.is_active ? 'השבת' : 'הפעל'}</button>
                                <button class="btn-outline" style="padding:6px; border-radius:8px; border-color:var(--danger); color:var(--danger);" onclick="manageTempCode(\${c.id}, 'delete')">מחק</button>
                            </td>
                        </tr>\`;
                    }).join('')}
                </table></div>
            </div>\`;
    }

    showLoader(false);
}

async function deleteSystem(id) {
    if(!confirm('להסיר מערכת זו מהחשבון שלך?')) return;
    showLoader();
    await apiCall(\`/api/user/systems/\${id}\`, 'DELETE');
    showLoader(false);
    showToast('המערכת הוסרה בהצלחה');
    loadUserView('systems');
}

window.openUserSystemModal = function(id, desc, token) {
    document.getElementById('modal-title').textContent = id ? 'עריכת פרטי מערכת' : 'הוספת מערכת לחיבור';
    document.getElementById('modal-body').innerHTML = \`
        <div class="form-group"><label>תיאור / שם למערכת (למשל: תמיכה טכנית)</label><input type="text" id="s-desc" class="form-control" value="\${desc}"></div>
        <div class="form-group"><label>טוקן ימות המשיח (Token)</label><input type="text" id="s-token" class="form-control ltr-input" value="\${token}" style="direction:ltr; font-family:monospace;"></div>
    \`;
    document.getElementById('modal-save-btn').onclick = async () => {
        const body = { description: document.getElementById('s-desc').value, token: document.getElementById('s-token').value };
        if(!body.description || !body.token) return showToast('יש למלא את כל השדות', 'error');
        
        showLoader();
        try {
            if(id) await apiCall(\`/api/user/systems/\${id}\`, 'PUT', body);
            else await apiCall('/api/user/systems', 'POST', body);
            closeModal(); showToast('נשמר בהצלחה'); loadUserView('systems');
        } catch(e) { showLoader(false); }
    };
    document.getElementById('generic-modal').classList.add('show');
}

window.openTempCodeModal = function(systemsJson) {
    const systems = JSON.parse(decodeURIComponent(systemsJson));
    if(systems.length === 0) return showToast('אין מערכות מקושרות לחשבון', 'error');
    
    scopeSystemId = null;
    sendersCache = [];
    document.getElementById('modal-title').textContent = 'הנפקת קוד גישה חדש';
    document.getElementById('modal-save-btn').textContent = 'הנפק קוד';
    document.getElementById('modal-body').innerHTML = \`
        <div class="form-group"><label>בחר מערכת</label>
        <select id="t-system" class="form-control">\${systems.map(s => \`<option value="\${s.id}">\${s.description}</option>\`).join('')}</select></div>
        
        \${expiryFields()}
        
        <div class="form-group"><label>קוד מותאם אישית (אופציונלי)</label>
        <input type="text" id="t-custom" class="form-control" placeholder="השאר ריק להגרלה אוטומטית"></div>
        
        <div class="form-group" style="display:flex; align-items:center; gap:10px; margin-top:10px;">
            <input type="checkbox" id="t-numeric" style="width:18px; height:18px;">
            <label style="margin:0; font-size:15px; cursor:pointer;" for="t-numeric">הגרל קוד של ספרות בלבד</label>
        </div>
        \${tempScopeFields({ allow_incoming: 1, allow_outgoing: 1, allow_send: 0 })}
    \`;
    document.getElementById('modal-save-btn').onclick = async () => {
        const body = {
            systemId: document.getElementById('t-system').value,
            expiry: readExpiryFields(),
            customCode: document.getElementById('t-custom').value,
            isNumeric: document.getElementById('t-numeric').checked,
            ...readTempScopeFields()
        };
        showLoader();
        try {
            const res = await apiCall('/api/user/temp_codes', 'POST', body);
            closeModal(); showToast('קוד הונפק בהצלחה: ' + res.temp_code); loadUserView('temp_codes');
        } catch(e) { showLoader(false); }
    };
    document.getElementById('generic-modal').classList.add('show');
};

const tempCodesCache = {};

// ---------- מעקב מיילים ----------
const fmtTime = (ms) => ms ? new Date(ms).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

function mailStatusLine(c) {
    if (!c.mail_count) return '';
    const parts = [\`\${c.mail_count} נשלחו\`];
    parts.push(c.mail_opened ? \`<span style="color:var(--success)">\${c.mail_opened} נפתחו</span>\` : 'לא נפתח');
    if (c.mail_clicked) parts.push(\`<span style="color:var(--primary)">\${c.mail_clicked} לחצו</span>\`);
    return \`<div style="font-family:inherit; font-size:12px; font-weight:500; color:var(--text-muted); margin-top:4px; cursor:pointer;" onclick="openTempEmailModal(\${c.id})">
        <span class="material-symbols-rounded" style="font-size:14px; vertical-align:middle;">mail</span> \${parts.join(' · ')}</div>\`;
}

async function loadMailHistory(id) {
    const box = document.getElementById('e-history');
    if (!box) return;
    try {
        const res = await apiCall(\`/api/user/temp_codes/\${id}/emails\`);
        if (!res.emails.length) return;
        const badge = (on, onText, offText, color) => on
            ? \`<span class="badge" style="background:\${color === 'blue' ? '#dbeafe' : '#d1fae5'}; color:\${color === 'blue' ? '#1d4ed8' : '#059669'}">\${onText}</span>\`
            : \`<span class="badge" style="background:#f1f5f9; color:#64748b">\${offText}</span>\`;
        box.innerHTML = \`
            <label style="display:block; margin-bottom:8px; font-size:14px; font-weight:600;">מיילים שנשלחו</label>
            <div style="border:1px solid #e2e8f0; border-radius:12px; overflow:hidden; margin-bottom:20px; max-height:200px; overflow-y:auto;">
            \${res.emails.map(m => \`
                <div style="padding:10px 14px; border-bottom:1px solid #f1f5f9; display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px;">
                    <div style="flex:1; min-width:160px;">
                        <div style="direction:ltr; text-align:right; font-weight:700; font-size:14px;">\${escapeHtml(m.to_email)}</div>
                        <div style="font-size:12px; color:var(--text-muted)">נשלח \${fmtTime(m.sent_at)}</div>
                    </div>
                    <span title="\${m.opened_at ? 'נפתח לראשונה ' + fmtTime(m.opened_at) + (m.open_count > 1 ? ' · ' + m.open_count + ' פעמים' : '') : ''}">
                        \${badge(m.opened_at, '👁 נפתח ' + fmtTime(m.opened_at), 'לא נפתח')}</span>
                    <span title="\${m.clicked_at ? 'לחיצה ראשונה ' + fmtTime(m.clicked_at) + (m.click_count > 1 ? ' · ' + m.click_count + ' לחיצות' : '') : ''}">
                        \${badge(m.clicked_at, '🔗 לחץ ' + fmtTime(m.clicked_at), 'לא לחץ', 'blue')}</span>
                </div>\`).join('')}
            </div>\`;
    } catch (e) { /* לא קריטי */ }
}

// ---------- התראות במייל על SMS נכנס ----------
async function renderNotifyView(container) {
    setTopbar('התראות במייל על הודעות נכנסות', 'notifications_active');
    const [{ subscriptions }, { systems }] = await Promise.all([apiCall('/api/user/notify'), apiCall('/api/user/data')]);
    const statusBadge = (s) => ({
        pending: '<span class="badge" style="background:#fef3c7; color:#92400e">ממתין לאישור במייל</span>',
        active: '<span class="badge green">פעיל</span>',
        paused: '<span class="badge" style="background:#f1f5f9; color:#64748b">מושהה</span>',
    }[s] || s);
    container.innerHTML = \`
        <div class="card">
            <div class="card-header">
                <h3>קבלת מייל על כל SMS שמגיע</h3>
                <button class="btn-primary" onclick="openNotifyModal()"><span class="material-symbols-rounded">add_alert</span> הוסף התראה</button>
            </div>
            <div style="padding:16px 30px; color:var(--text-muted); font-size:14px; line-height:1.7; border-bottom:1px solid var(--border);">
                אחרי ההוספה נשלח מייל אישור. ההתראות מתחילות רק אחרי לחיצה על "אישור" במייל. הבדיקה נעשית כל דקה, ובכל מייל יש קישור להפסקה.
            </div>
            <div class="table-scroll"><table class="compact-table">
                <tr><th>מערכת</th><th>מייל</th><th>סטטוס</th><th>בדיקה אחרונה</th><th>התראות שנשלחו</th><th>פעולות</th></tr>
                \${subscriptions.map(n => \`<tr>
                    <td style="font-weight:bold;">\${escapeHtml(n.system_desc)}</td>
                    <td style="direction:ltr; text-align:right;">\${escapeHtml(n.email)}</td>
                    <td>\${statusBadge(n.status)}\${n.last_error ? \`<div style="font-size:12px; color:var(--danger); margin-top:4px;">\${escapeHtml(n.last_error)}</div>\` : ''}</td>
                    <td style="direction:ltr; text-align:right;">\${fmtTime(n.last_checked_at) || '—'}</td>
                    <td>\${n.sent_count}\${n.last_sent_at ? \`<div style="font-size:12px; color:var(--text-muted)">אחרונה \${fmtTime(n.last_sent_at)}</div>\` : ''}</td>
                    <td>
                        \${n.status === 'pending' ? \`<button class="btn-outline" style="padding:6px; border-radius:8px;" onclick="manageNotify(\${n.id}, 'resend')">שלח אישור שוב</button>\` : ''}
                        \${n.status === 'active' ? \`<button class="btn-outline" style="padding:6px; border-radius:8px;" onclick="manageNotify(\${n.id}, 'pause')">השהה</button>\` : ''}
                        \${n.status === 'paused' ? \`<button class="btn-outline" style="padding:6px; border-radius:8px;" onclick="manageNotify(\${n.id}, 'resume')">חדש</button>\` : ''}
                        <button class="btn-outline" style="padding:6px; border-radius:8px; border-color:var(--danger); color:var(--danger);" onclick="manageNotify(\${n.id}, 'delete')">מחק</button>
                    </td>
                </tr>\`).join('')}
                \${subscriptions.length === 0 ? '<tr><td colspan="6" style="text-align:center; padding:40px; color:var(--text-muted)">עדיין לא הוגדרו התראות</td></tr>' : ''}
            </table></div>
        </div>\`;
    notifySystems = systems;
}

let notifySystems = [];

window.openNotifyModal = function() {
    if (!notifySystems.length) return showToast('אין מערכות מקושרות לחשבון', 'error');
    document.getElementById('modal-title').textContent = 'הוספת התראה במייל';
    document.getElementById('modal-save-btn').textContent = 'שלח אישור';
    document.getElementById('modal-body').innerHTML = \`
        <div class="form-group"><label>מערכת</label>
        <select id="n-system" class="form-control">\${notifySystems.map(s => \`<option value="\${s.id}">\${escapeHtml(s.description)}</option>\`).join('')}</select></div>
        <div class="form-group"><label>כתובת מייל לקבלת ההתראות</label>
        <input type="email" id="n-email" class="form-control" style="direction:ltr;" placeholder="name@example.com"></div>
        <p style="margin:0; font-size:13px; color:var(--text-muted)">יישלח מייל אישור לכתובת הזו. ההתראות יתחילו רק אחרי האישור.</p>\`;
    document.getElementById('modal-save-btn').onclick = async () => {
        const email = document.getElementById('n-email').value.trim();
        if (!isValidEmail(email)) return showToast('כתובת המייל אינה תקינה', 'error');
        showLoader(true, 'שולח מייל אישור...');
        try {
            await apiCall('/api/user/notify', 'POST', { systemId: document.getElementById('n-system').value, email });
            closeModal(); showToast('נשלח מייל אישור אל ' + email); loadUserView('notify');
        } catch (e) { showLoader(false); loadUserView('notify'); }
    };
    document.getElementById('generic-modal').classList.add('show');
    setTimeout(() => document.getElementById('n-email').focus(), 100);
};

window.manageNotify = async function(id, action) {
    if (action === 'delete' && !confirm('למחוק את ההתראה?')) return;
    showLoader();
    try {
        if (action === 'delete') await apiCall(\`/api/user/notify/\${id}\`, 'DELETE');
        else await apiCall(\`/api/user/notify/\${id}\`, 'PUT', { action });
        if (action === 'resend') showToast('מייל האישור נשלח שוב');
    } catch (e) {}
    loadUserView('notify');
};


// ---------- שליחת הקוד במייל מעוצב ----------
let mailPreviewTimer = null;

window.openTempEmailModal = function(id) {
    const c = tempCodesCache[id];
    if (!c) return;
    document.getElementById('modal-title').textContent = 'שליחת הקוד ' + c.temp_code + ' במייל';
    document.getElementById('modal-save-btn').textContent = 'שלח מייל';
    document.getElementById('modal-body').innerHTML = \`
        <div class="form-group"><label>כתובת מייל של הנמען</label>
        <input type="email" id="e-to" class="form-control" style="direction:ltr;" placeholder="name@example.com"></div>
        <div class="form-group"><label>שם הנמען (אופציונלי)</label>
        <input type="text" id="e-name" class="form-control" maxlength="60" value="\${escapeHtml(c.label || '')}" oninput="scheduleMailPreview(\${id})"></div>
        <div class="form-group"><label>הודעה אישית (אופציונלי)</label>
        <textarea id="e-message" class="form-control" rows="3" maxlength="1000" placeholder="למשל: מצורפת גישה להודעות האימות" oninput="scheduleMailPreview(\${id})"></textarea></div>
        <div id="e-history"></div>
        <label style="display:block; margin-bottom:8px; font-size:14px; font-weight:600;">תצוגה מקדימה</label>
        <div style="border:1px solid #e2e8f0; border-radius:12px; overflow:hidden; background:#eef2f7;">
            <iframe id="e-preview" title="תצוגה מקדימה" style="width:100%; height:440px; border:0; display:block;"></iframe>
        </div>\`;
    const saveBtn = document.getElementById('modal-save-btn');
    saveBtn.onclick = async () => {
        const to = document.getElementById('e-to').value.trim();
        if (!isValidEmail(to)) return showToast('כתובת המייל אינה תקינה', 'error');
        showLoader(true, 'שולח מייל...');
        try {
            await apiCall(\`/api/user/temp_codes/\${id}/email\`, 'POST', {
                to,
                name: document.getElementById('e-name').value.trim(),
                message: document.getElementById('e-message').value.trim()
            });
            showLoader(false); closeModal(); showToast('המייל נשלח אל ' + to);
        } catch(e) { showLoader(false); }
    };
    document.getElementById('generic-modal').classList.add('show');
    loadMailPreview(id);
    loadMailHistory(id);
    setTimeout(() => document.getElementById('e-to').focus(), 100);
};

window.scheduleMailPreview = function(id) {
    clearTimeout(mailPreviewTimer);
    mailPreviewTimer = setTimeout(() => loadMailPreview(id), 400);
};

async function loadMailPreview(id) {
    const frame = document.getElementById('e-preview');
    if (!frame) return;
    try {
        const res = await fetch(\`/sms/api/user/temp_codes/\${id}/email\`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user-code': credentials },
            body: JSON.stringify({
                preview: true,
                name: document.getElementById('e-name').value.trim(),
                message: document.getElementById('e-message').value.trim()
            })
        });
        const data = await res.json();
        if (data.ok) frame.srcdoc = data.html;
    } catch (e) { /* התצוגה המקדימה אינה קריטית */ }
}


// שינוי הקוד בלבד - ההרשאות, התוקף וההגבלות נשמרים
window.openTempRenameModal = function(id) {
    const c = tempCodesCache[id];
    if (!c) return;
    document.getElementById('modal-title').textContent = 'שינוי הקוד ' + c.temp_code;
    document.getElementById('modal-save-btn').textContent = 'החלף קוד';
    document.getElementById('modal-body').innerHTML = \`
        <p style="margin:0 0 16px; color:var(--text-muted); font-size:14px;">ההרשאות, התוקף והגבלות ה-IP נשארים כמו שהם. הקוד הישן והקישור הישן יפסיקו לעבוד.</p>
        <div class="form-group"><label>קוד חדש</label>
        <input type="text" id="r-code" class="form-control" style="direction:ltr; font-family:monospace;" placeholder="השאר ריק להגרלה אוטומטית"></div>
        <div class="form-group" style="display:flex; align-items:center; gap:10px;">
            <input type="checkbox" id="r-numeric" style="width:18px; height:18px;">
            <label style="margin:0; font-size:15px; cursor:pointer;" for="r-numeric">הגרל קוד של ספרות בלבד</label>
        </div>\`;
    document.getElementById('modal-save-btn').onclick = async () => {
        showLoader();
        try {
            const res = await apiCall(\`/api/user/temp_codes/\${id}\`, 'PUT', {
                action: 'rename',
                newCode: document.getElementById('r-code').value,
                isNumeric: document.getElementById('r-numeric').checked
            });
            closeModal(); showToast('הקוד הוחלף ל-' + res.temp_code); loadUserView('temp_codes');
        } catch(e) { showLoader(false); }
    };
    document.getElementById('generic-modal').classList.add('show');
};


// קישור כניסה ישירה: https://<דומיין>/sms?code=XXXX
window.copyTempLink = async function(id) {
    const c = tempCodesCache[id];
    if (!c) return;
    const link = \`\${location.origin}/sms?code=\${encodeURIComponent(c.temp_code)}\`;
    try {
        await navigator.clipboard.writeText(link);
        showToast('הקישור הועתק: ' + link);
    } catch (e) {
        prompt('העתק את הקישור:', link);
    }
};


// ---------- בחירת שולחים מתוך ההודעות שהתקבלו ----------
let scopeSystemId = null;
let sendersCache = [];

function senderKeyClient(v) {
    const t = String(v || '').trim();
    if (/\\d/.test(t) && /^[\\d+\\-\\s().]+$/.test(t)) {
        let d = t.replace(/\\D/g, '');
        if (d.startsWith('972')) d = '0' + d.substring(3);
        return d;
    }
    return t.toLowerCase();
}

function currentSenderLines() {
    return document.getElementById('t-phones').value.split(/[,;\\n]+/).map(x => x.trim()).filter(Boolean);
}

window.loadSenders = async function() {
    const sysSelect = document.getElementById('t-system');
    const systemId = sysSelect ? sysSelect.value : scopeSystemId;
    if (!systemId) return;
    const box = document.getElementById('t-senders-box');
    const list = document.getElementById('t-senders-list');
    box.style.display = 'block';
    list.innerHTML = '<div style="padding:14px; color:var(--text-muted)">טוען שולחים...</div>';
    try {
        const res = await apiCall(\`/api/user/systems/\${systemId}/senders\`);
        sendersCache = res.senders || [];
        renderSenders();
    } catch (e) {
        list.innerHTML = \`<div style="padding:14px; color:var(--danger)">\${escapeHtml(e.message)}</div>\`;
    }
};

window.renderSenders = function() {
    const list = document.getElementById('t-senders-list');
    if (!list) return;
    const q = document.getElementById('t-senders-search').value.trim().toLowerCase();
    const selected = new Set(currentSenderLines().map(senderKeyClient));
    const items = sendersCache.filter(s => !q || s.sender.toLowerCase().includes(q));
    if (items.length === 0) {
        list.innerHTML = \`<div style="padding:14px; color:var(--text-muted)">\${sendersCache.length ? 'לא נמצאו תוצאות' : 'לא התקבלו הודעות במערכת זו'}</div>\`;
        return;
    }
    list.innerHTML = items.map(s => {
        const key = senderKeyClient(s.sender);
        const date = s.last ? new Date(s.last.replace(' ', 'T')).toLocaleDateString('he-IL') : '';
        return \`<label style="display:flex; align-items:center; gap:10px; padding:8px 14px; border-bottom:1px solid #f1f5f9; cursor:pointer; margin:0;">
            <input type="checkbox" data-key="\${escapeHtml(key)}" data-sender="\${escapeHtml(s.sender)}" \${selected.has(key) ? 'checked' : ''} onchange="toggleSender(this)" style="width:16px; height:16px;">
            <span style="direction:ltr; font-family:monospace; font-weight:600; flex:1; text-align:right;">\${escapeHtml(s.sender)}</span>
            <span style="font-size:12px; color:var(--text-muted)">\${s.count} הודעות · \${date}</span>
        </label>\`;
    }).join('');
};

window.toggleSender = function(cb) {
    const key = cb.dataset.key;
    let lines = currentSenderLines().filter(l => senderKeyClient(l) !== key);
    if (cb.checked) lines.push(cb.dataset.sender);
    document.getElementById('t-phones').value = lines.join('\\n');
};

window.syncSenderChecks = function() {
    const selected = new Set(currentSenderLines().map(senderKeyClient));
    document.querySelectorAll('#t-senders-list input[type=checkbox]').forEach(cb => { cb.checked = selected.has(cb.dataset.key); });
};

let myIp = '';
const PERMANENT_EXPIRY = 253402300799000;

function fmtExpiry(ms) {
    if (ms >= PERMANENT_EXPIRY) return 'לצמיתות';
    return new Date(ms).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ---------- בחירת תוקף ----------
function expiryFields(defaultValue = '1440') {
    const presets = [
        ['10', '10 דקות'], ['60', 'שעה'], ['360', '6 שעות'], ['1440', 'יום'], ['10080', 'שבוע'],
        ['43200', '30 יום'], ['525600', 'שנה'],
        ['custom', 'משך מותאם אישית...'], ['until', 'עד תאריך ושעה...'], ['permanent', 'לצמיתות (ללא תפוגה)']
    ];
    const pad = n => String(n).padStart(2, '0');
    const d = new Date(Date.now() + 7 * 864e5);
    const defDate = \`\${d.getFullYear()}-\${pad(d.getMonth() + 1)}-\${pad(d.getDate())}T\${pad(d.getHours())}:\${pad(d.getMinutes())}\`;
    return \`
        <div class="form-group"><label>תוקף</label>
        <select id="t-exp-mode" class="form-control" onchange="onExpiryModeChange()">
            \${presets.map(([v, t]) => \`<option value="\${v}" \${v === defaultValue ? 'selected' : ''}>\${t}</option>\`).join('')}
        </select></div>
        <div id="t-exp-custom" class="form-group" style="display:none;"><label>משך</label>
            <div style="display:flex; gap:8px;">
                <input type="number" id="t-exp-amount" class="form-control" value="2" min="1" style="flex:1">
                <select id="t-exp-unit" class="form-control" style="flex:1">
                    <option value="1">דקות</option><option value="60">שעות</option>
                    <option value="1440" selected>ימים</option><option value="10080">שבועות</option><option value="43200">חודשים</option>
                </select>
            </div>
        </div>
        <div id="t-exp-until" class="form-group" style="display:none;"><label>תאריך ושעת תפוגה</label>
            <input type="datetime-local" id="t-exp-date" class="form-control" value="\${defDate}">
        </div>\`;
}

window.onExpiryModeChange = function() {
    const mode = document.getElementById('t-exp-mode').value;
    document.getElementById('t-exp-custom').style.display = mode === 'custom' ? 'block' : 'none';
    document.getElementById('t-exp-until').style.display = mode === 'until' ? 'block' : 'none';
};

function readExpiryFields() {
    const mode = document.getElementById('t-exp-mode').value;
    if (mode === 'permanent') return { mode: 'permanent' };
    if (mode === 'until') return { mode: 'until', until: new Date(document.getElementById('t-exp-date').value).getTime() };
    if (mode === 'custom') {
        const amount = parseInt(document.getElementById('t-exp-amount').value, 10);
        const unit = parseInt(document.getElementById('t-exp-unit').value, 10);
        return { mode: 'minutes', minutes: amount * unit };
    }
    return { mode: 'minutes', minutes: parseInt(mode, 10) };
}

window.openTempExpiryModal = function(id) {
    const c = tempCodesCache[id];
    if (!c) return;
    document.getElementById('modal-title').textContent = 'תוקף לקוד ' + c.temp_code;
    document.getElementById('modal-body').innerHTML = \`
        <p style="margin:0 0 16px; color:var(--text-muted)">תוקף נוכחי: <b>\${fmtExpiry(c.expires_at)}</b></p>
        <p style="margin:0 0 16px; font-size:13px; color:var(--text-muted)">משך הזמן נספר מעכשיו.</p>
        \${expiryFields('1440')}\`;
    document.getElementById('modal-save-btn').onclick = async () => {
        showLoader();
        try {
            await apiCall(\`/api/user/temp_codes/\${id}\`, 'PUT', { action: 'expiry', expiry: readExpiryFields() });
            closeModal(); showToast('התוקף עודכן'); loadUserView('temp_codes');
        } catch(e) { showLoader(false); }
    };
    document.getElementById('generic-modal').classList.add('show');
};

window.addMyIp = function() {
    const ta = document.getElementById('t-ips');
    const list = ta.value.split(/[,;\\s]+/).filter(Boolean);
    if (myIp && !list.includes(myIp)) list.push(myIp);
    ta.value = list.join('\\n');
};

function escapeHtml(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// שדות ההרשאה של קוד גישה (משותף להנפקה ולעריכה)
function tempScopeFields(c) {
    const phones = (c.allowed_phones || '').split(',').filter(Boolean).join('\\n');
    const ips = (c.allowed_ips || '').split(',').filter(Boolean).join('\\n');
    const cb = (id, checked, text, color) => \`
        <div class="form-group" style="display:flex; align-items:center; gap:10px; margin:6px 0;">
            <input type="checkbox" id="\${id}" \${checked ? 'checked' : ''} style="width:18px; height:18px;">
            <label style="margin:0; font-size:15px; cursor:pointer; \${color ? 'color:' + color : ''}" for="\${id}">\${text}</label>
        </div>\`;
    return \`
        <hr style="border:none; border-top:1px solid #e2e8f0; margin:20px 0;">
        <div class="form-group"><label>תיאור (למי ניתן הקוד) - אופציונלי</label>
        <input type="text" id="t-label" class="form-control" maxlength="100" value="\${escapeHtml(c.label || '')}"></div>

        <div class="form-group"><label>הגבלה לשולחים / מספרים (אחד בכל שורה, ריק = הכל)</label>
        <textarea id="t-phones" class="form-control" rows="3" style="direction:ltr; font-family:monospace;" placeholder="0501234567&#10;GOVil" oninput="syncSenderChecks()">\${escapeHtml(phones)}</textarea>
        <button type="button" class="btn-outline" style="padding:4px 10px; border-radius:8px; margin-top:6px; font-size:13px;" onclick="loadSenders()">
            <span class="material-symbols-rounded" style="font-size:16px; vertical-align:middle;">contacts</span> בחר מתוך מי ששלח הודעות
        </button>
        <div id="t-senders-box" style="display:none; margin-top:10px; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden;">
            <input type="text" id="t-senders-search" class="form-control" placeholder="חיפוש..." oninput="renderSenders()" style="border:none; border-bottom:1px solid #e2e8f0; border-radius:0;">
            <div id="t-senders-list" style="max-height:220px; overflow-y:auto;"></div>
        </div></div>

        <label style="display:block; margin-bottom:8px; font-size:14px; font-weight:600;">מה מותר לבעל הקוד</label>
        \${cb('t-allow-in', c.allow_incoming, 'צפייה בהודעות נכנסות')}
        \${cb('t-allow-out', c.allow_outgoing, 'צפייה בהודעות יוצאות')}
        \${cb('t-allow-send', c.allow_send, 'שליחת הודעות (רק למספרים המורשים, אם הוגבלו)', 'var(--danger)')}
        \${cb('t-allow-manage', c.allow_manage, 'מחיקת שיחות וחסימת שולחים (משפיע גם אצלך)', 'var(--danger)')}

        <hr style="border:none; border-top:1px solid #e2e8f0; margin:20px 0;">
        <div class="form-group"><label>הגבלת IP (כתובת או טווח CIDR בכל שורה, ריק = מכל מקום)</label>
        <textarea id="t-ips" class="form-control" rows="3" style="direction:ltr; font-family:monospace;" placeholder="1.2.3.4&#10;10.0.0.0/24">\${ips}</textarea>
        \${myIp ? \`<button type="button" class="btn-outline" style="padding:4px 10px; border-radius:8px; margin-top:6px; font-size:13px;" onclick="addMyIp()">הוסף את ה-IP שלי (\${myIp})</button>\` : ''}
        </div>
        \${cb('t-lock-ip', c.lock_first_ip, 'נעל אוטומטית לכתובת ה-IP של הכניסה הראשונה (כשהרשימה ריקה)')}
    \`;
}

function readTempScopeFields() {
    return {
        label: document.getElementById('t-label').value.trim(),
        allowedPhones: document.getElementById('t-phones').value,
        allowIncoming: document.getElementById('t-allow-in').checked,
        allowOutgoing: document.getElementById('t-allow-out').checked,
        allowSend: document.getElementById('t-allow-send').checked,
        allowManage: document.getElementById('t-allow-manage').checked,
        allowedIps: document.getElementById('t-ips').value,
        lockFirstIp: document.getElementById('t-lock-ip').checked
    };
}

window.openTempScopeModal = function(id) {
    const c = tempCodesCache[id];
    if (!c) return;
    scopeSystemId = c.system_id;
    sendersCache = [];
    document.getElementById('modal-title').textContent = 'הרשאות לקוד ' + c.temp_code;
    document.getElementById('modal-body').innerHTML = tempScopeFields(c);
    document.getElementById('modal-save-btn').onclick = async () => {
        showLoader();
        try {
            await apiCall(\`/api/user/temp_codes/\${id}\`, 'PUT', { action: 'scope', ...readTempScopeFields() });
            closeModal(); showToast('ההרשאות עודכנו'); loadUserView('temp_codes');
        } catch(e) { showLoader(false); }
    };
    document.getElementById('generic-modal').classList.add('show');
};

window.manageTempCode = async function(id, action) {
    if(action === 'delete' && !confirm('למחוק את הקוד?')) return;
    showLoader();
    if(action === 'delete') await apiCall(\`/api/user/temp_codes/\${id}\`, 'DELETE');
    else await apiCall(\`/api/user/temp_codes/\${id}\`, 'PUT', {action});
    showLoader(false); loadUserView('temp_codes');
};

// ---------- מובייל ----------
window.toggleSidebar = function(open) {
    document.getElementById('sidebar').classList.toggle('open', open);
    document.getElementById('sidebar-backdrop').classList.toggle('show', open);
};
// בחירה בתפריט סוגרת את המגירה
document.getElementById('menu-items').addEventListener('click', () => toggleSidebar(false));
document.querySelector('.menu-bottom').addEventListener('click', () => toggleSidebar(false));

// תוויות לתאים - בטלפון כל שורה בטבלה מוצגת ככרטיס "כותרת: ערך"
function labelTables(root) {
    root.querySelectorAll('table').forEach(table => {
        const headRow = [...table.querySelectorAll('tr')].find(tr => tr.querySelector('th'));
        if (!headRow) return;
        const labels = [...headRow.children].map(th => th.textContent.trim());
        table.querySelectorAll('tr').forEach(tr => {
            if (tr === headRow) return;
            [...tr.children].forEach((td, i) => {
                if (td.tagName !== 'TD' || td.dataset.labeled) return;
                td.dataset.labeled = '1';
                if (td.colSpan > 1) { td.classList.add('empty-cell'); return; }
                const label = labels[i] || '';
                if (label === 'פעולות') td.classList.add('actions-cell');
                else td.dataset.label = label;
            });
        });
    });
}
new MutationObserver(() => labelTables(document.getElementById('view-container')))
    .observe(document.getElementById('view-container'), { childList: true, subtree: true });

function closeModal() {
    document.getElementById('generic-modal').classList.remove('show');
    // הטקסט של כפתור האישור חוזר לברירת המחדל (חלונות השליחה / ההנפקה משנים אותו)
    document.getElementById('modal-save-btn').textContent = 'שמור';
}

window.loginAdmin = loginAdmin;
window.loginUser = loginUser;
window.smtLogin = smtLogin;
window.logout = logout;
window.switchLogin = switchLogin;
window.toggleRegister = toggleRegister;
window.registerInit = registerInit;
window.registerVerify = registerVerify;
window.refreshCurrentData = refreshCurrentData;
window.loadAdminView = loadAdminView;
window.loadUserView = loadUserView;
window.changeAdminPass = changeAdminPass;
window.deleteUser = deleteUser;
window.deleteSystem = deleteSystem;
window.closeModal = closeModal;

// קישור מהאזור האישי או ממסך ההודעות
if (location.hash === '#smt' || location.hash === '#smt-admin') {
    const admin = location.hash === '#smt-admin';
    history.replaceState(null, '', location.pathname + location.search);
    smtLogin(admin);
}
`;
