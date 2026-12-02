// 엠보드 업무도구 – 윈도우 프로그램 (Electron)
// ERP 연결: 큐비클 프로그램처럼 프로그램이 ERP 계정으로 한 번 로그인해 두고(계정은 윈도우 암호화로 저장),
// 업무도구 화면에서 바로 ERP 작업지시 작성 창을 열어 칸·첨부를 채움 (저장은 ERP 창에서 사람이).
const { app, BrowserWindow, shell, Menu, session, ipcMain, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const updater = require('./updater');

app.setName('MboardTool');
app.setPath('userData', path.join(app.getPath('appData'), 'MboardTool'));
if (!app.requestSingleInstanceLock()) { app.quit(); }

const ERP = (process.env.MB_ERP_BASE || 'https://erp.hdc200.co.kr').replace(/\/$/, '');
const ERP_PART = 'persist:erp';
const ACCT = () => path.join(app.getPath('userData'), 'erp-account.dat');
let win = null, erpWin = null, bg = null, bgReady = null;

const isWeb = (u) => /^https?:/i.test(u);
const isErp = (u) => typeof u === 'string' && (u === ERP || u.startsWith(ERP + '/'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 계정 저장 (윈도우 DPAPI 암호화, 이 PC 이 사용자만 풀 수 있음)
function readAcct() {
  try {
    const b = fs.readFileSync(ACCT());
    const txt = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : b.toString('utf8');
    const o = JSON.parse(txt); return o && o.email && o.password ? o : null;
  } catch (e) { return null; }
}
function saveAcct(email, password) {
  if (!safeStorage.isEncryptionAvailable()) return false;   // 암호화가 안 되면 저장하지 않음
  fs.writeFileSync(ACCT(), safeStorage.encryptString(JSON.stringify({ email, password, at: new Date().toISOString() })));
  return true;
}
function dropAcct() { try { fs.unlinkSync(ACCT()); } catch (e) { /* none */ } }

// ---------- ERP 호출: 숨은 ERP 창 안에서 fetch (ERP 화면과 똑같은 출처·쿠키라 ERP가 그대로 받아 줌)
function ensureBg() {
  if (bg && !bg.isDestroyed() && bgReady) return bgReady;
  bg = new BrowserWindow({ show: false, webPreferences: { partition: ERP_PART, contextIsolation: true, nodeIntegration: false } });
  bg.webContents.setAudioMuted(true);
  bgReady = bg.loadURL(ERP + '/favicon.ico').catch(() => {}).then(() => true);
  bg.on('closed', () => { bg = null; bgReady = null; });
  return bgReady;
}
async function call(p, opt) {
  await ensureBg();
  const js = `(async()=>{try{const r=await fetch(${JSON.stringify(p)},Object.assign({credentials:'include'},${JSON.stringify(opt || {})}));let t='';try{t=await r.text()}catch(e){};let j=null;try{j=JSON.parse(t)}catch(e){};return {status:r.status,ok:r.ok,j:j,t:j?'':t.slice(0,300)}}catch(e){return {status:0,ok:false,err:String(e&&e.message||e)}}})()`;
  return bg.webContents.executeJavaScript(js, true);
}
async function signIn(email, password) {
  const r = await call('/api/auth/sign-in/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, rememberMe: true }) });
  if (r.ok) return { ok: true };
  const m = (r.j && (r.j.message || r.j.error || r.j.code)) || r.err || ('HTTP ' + r.status);
  return { ok: false, error: r.status === 401 || /invalid|password|credential/i.test(m) ? '이메일 또는 비밀번호가 맞지 않습니다.' : 'ERP 로그인 실패: ' + m };
}
async function me() {
  const r = await call('/api/admin/access/me');
  if (!r.ok) return { ok: false, status: r.status, error: r.err ? 'ERP에 연결하지 못했습니다 (인터넷 확인): ' + r.err : '' };
  const a = (r.j && (r.j.access || r.j.user || r.j)) || {};
  return { ok: true, name: [a.name, a.jobTitleName || a.title].filter(Boolean).join(' '), email: a.email || '' };
}
// 로그인 확인 → 끊겼으면 저장한 계정으로 다시 로그인 (큐비클 프로그램과 같음)
let statusP = null;
function status() {
  if (statusP) return statusP;
  statusP = (async () => {
    const acct = readAcct();
    let s = await me();
    if (!s.ok && s.status && acct) { const l = await signIn(acct.email, acct.password); s = l.ok ? await me() : Object.assign(s, { error: l.error }); }
    if (!s.ok && !s.error) s.error = acct ? 'ERP 로그인이 끊겼습니다. [다시 연결]을 누르세요.' : 'ERP 로그인이 필요합니다.';
    return Object.assign(s, { saved: !!acct, email: s.email || (acct && acct.email) || '' });
  })().finally(() => { statusP = null; });
  return statusP;
}
async function apiGet(p) {
  if (typeof p !== 'string' || !p.startsWith('/api/')) throw new Error('허용되지 않은 주소');
  let r = await call(p);
  if (r.status === 401) { const s = await status(); if (s.ok) r = await call(p); }
  if (!r.ok) throw new Error(r.status === 401 ? 'ERP 로그인이 필요합니다' : (r.j && (r.j.error || r.j.message)) || r.err || ('HTTP ' + r.status));
  return r.j;
}

// ---------- 프로그램 안 ERP 창 (같은 로그인)
function erpWindow() {
  if (erpWin && !erpWin.isDestroyed()) { if (erpWin.isMinimized()) erpWin.restore(); erpWin.focus(); return erpWin; }
  erpWin = new BrowserWindow({ width: 1400, height: 900, title: 'ERP — 엠보드 업무도구', autoHideMenuBar: true, icon: iconPath(),
    webPreferences: { partition: ERP_PART, contextIsolation: true, nodeIntegration: false } });
  erpWin.maximize();
  erpWin.webContents.setWindowOpenHandler(({ url }) => {
    if (isErp(url)) { erpWin.loadURL(url); return { action: 'deny' }; }
    if (isWeb(url)) shell.openExternal(url);
    return { action: 'allow' };   // blob:(첨부 미리보기·인쇄) 은 새 창으로
  });
  erpWin.on('closed', () => { erpWin = null; });
  return erpWin;
}
// ERP 화면이 뜰 때까지 기다렸다가 업무도구 자료(pay) + hdcUp 코드를 넣음
async function injectWhen(w, test, code, pay, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (w.isDestroyed()) return { ok: false, error: 'ERP 창이 닫혔습니다' };
    try {
      const u = w.webContents.getURL();
      if (/\/login|sign-in/i.test(u)) return { ok: false, error: 'ERP 로그인이 필요합니다 (위쪽 ERP 동그라미)' };
      if (await w.webContents.executeJavaScript(test, true)) break;
    } catch (e) { /* 아직 로딩 중 */ }
    await sleep(600);
  }
  await sleep(400);
  await w.webContents.executeJavaScript(`window.__HDC_PAY=${JSON.stringify(pay)};(${code})();void 0`, true);
  return { ok: true };
}
const MODAL_TEST = `(function(){return [].some.call(document.querySelectorAll('div'),function(d){if(getComputedStyle(d).position!=='fixed')return false;return d.querySelector('input[type=file]')&&/현장\\s*·\\s*거래처/.test(d.innerText)&&[].some.call(d.querySelectorAll('button'),function(b){return b.innerText.trim()==='저장';});});})()`;

async function openFill(o) {
  const s = await status(); if (!s.ok) return { ok: false, error: s.error };
  if (!o || !o.contractNo || typeof o.code !== 'string') return { ok: false, error: '자료가 없습니다' };
  const w = erpWindow();
  w.loadURL(ERP + '/work-orders?tab=new&contract=' + encodeURIComponent(o.contractNo) + '&returnTo=%2Fwork-orders').catch(() => {});
  await sleep(800);
  return injectWhen(w, MODAL_TEST, o.code, o.pay, 30000);
}
async function openUpload(o) {
  const s = await status(); if (!s.ok) return { ok: false, error: s.error };
  if (!o || !/^wo-[\w-]+$/.test(o.woId || '') || typeof o.code !== 'string') return { ok: false, error: '자료가 없습니다' };
  const w = erpWindow();
  w.loadURL(ERP + '/work-orders/' + o.woId).catch(() => {});
  await sleep(800);
  return injectWhen(w, `document.readyState==='complete'&&document.body&&document.body.innerText.length>50`, o.code, o.pay, 20000);
}
function webLogin() {
  return new Promise((res) => {
    const w = new BrowserWindow({ width: 520, height: 760, title: 'ERP 로그인', autoHideMenuBar: true, parent: win, icon: iconPath(),
      webPreferences: { partition: ERP_PART, contextIsolation: true, nodeIntegration: false } });
    w.loadURL(ERP + '/login').catch(() => {});
    // 로그인 뒤 다른 화면으로 넘어가면 닫음
    w.webContents.on('did-navigate', (e, u) => { if (isErp(u) && !/\/login/.test(u)) setTimeout(() => { if (!w.isDestroyed()) w.close(); }, 600); });
    w.on('closed', () => res(status()));
  });
}

// ---------- 업무도구 화면 ↔ 프로그램
ipcMain.handle('erp:status', () => status());
ipcMain.handle('erp:login', async (e, email, password, remember) => {
  email = String(email || '').trim(); password = String(password || '');
  if (!email || !password) return { ok: false, error: '이메일과 비밀번호를 넣으세요.' };
  const l = await signIn(email, password);
  if (!l.ok) return Object.assign(await status(), { ok: false, error: l.error });
  if (remember) saveAcct(email, password); else dropAcct();
  return status();
});
ipcMain.handle('erp:logout', async () => {
  dropAcct();
  try { await call('/api/auth/sign-out', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); } catch (e) { /* none */ }
  await session.fromPartition(ERP_PART).clearStorageData({ storages: ['cookies'] });
  return status();
});
ipcMain.handle('erp:webLogin', () => webLogin());
ipcMain.handle('erp:get', (e, p) => apiGet(p));
// 일정공유(그룹웨어): 보기·등록·수정·삭제 — 이 주소만 허용
const CAL_RE = /^\/api\/groupware\/calendar-events(\/[A-Za-z0-9._~%-]+)?(\?[A-Za-z0-9=&_.:%-]*)?$/;
ipcMain.handle('erp:cal', async (e, method, p, body) => {
  method = String(method || 'GET').toUpperCase();
  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(method) || typeof p !== 'string' || !CAL_RE.test(p)) throw new Error('허용되지 않은 요청');
  if ((method === 'POST') && /calendar-events\//.test(p)) throw new Error('허용되지 않은 요청');
  if ((method === 'PATCH' || method === 'DELETE') && !/calendar-events\/[^?]+$/.test(p)) throw new Error('허용되지 않은 요청');
  const opt = { method };
  if (body !== undefined && method !== 'GET' && method !== 'DELETE') { opt.headers = { 'Content-Type': 'application/json' }; opt.body = JSON.stringify(body); }
  let r = await call(p, opt);
  if (r.status === 401) { const s = await status(); if (s.ok) r = await call(p, opt); }
  if (!r.ok) throw new Error(r.status === 401 ? 'ERP 로그인이 필요합니다' : r.status === 403 ? '권한이 없습니다 (ERP에서 이 일정을 고칠 수 없는 계정)' : (r.j && (r.j.error || r.j.message)) || r.err || ('요청에 실패했습니다 (' + r.status + ')'));
  return r.j || {};
});
ipcMain.handle('erp:openFill', (e, o) => openFill(o).catch((x) => ({ ok: false, error: x.message || String(x) })));
ipcMain.handle('erp:openUpload', (e, o) => openUpload(o).catch((x) => ({ ok: false, error: x.message || String(x) })));
ipcMain.handle('erp:open', (e, p) => { const w = erpWindow(); w.loadURL(ERP + (typeof p === 'string' && p.startsWith('/') ? p : '/')).catch(() => {}); return { ok: true }; });


// ---------- PDF 만들기: 탭의 인쇄 화면 HTML → 숨은 창(스크립트 끔)에서 printToPDF
ipcMain.handle('pdf:make', async (e, html) => {
  if (typeof html !== 'string' || !html) return { ok: false, error: '내용이 없습니다' };
  const tmp = path.join(app.getPath('temp'), 'mboard-pdf-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.html');
  fs.writeFileSync(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false, partition: 'mbpdf', contextIsolation: true, nodeIntegration: false } });
  try {
    await w.loadFile(tmp);
    await sleep(900);   // 글꼴·그림
    const buf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true });
    return { ok: true, b64: buf.toString('base64'), bytes: buf.length };
  } catch (x) { return { ok: false, error: 'PDF를 만들지 못했습니다: ' + (x.message || x) }; }
  finally { if (!w.isDestroyed()) w.destroy(); fs.unlink(tmp, () => {}); }
});

function iconPath() { const p = path.join(__dirname, 'icon.ico'); return fs.existsSync(p) ? p : undefined; }

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600,
    title: '엠보드 업무도구', autoHideMenuBar: true, backgroundColor: '#eef1f3', icon: iconPath(),
    webPreferences: { contextIsolation: true, nodeIntegration: false, spellcheck: false, preload: path.join(__dirname, 'preload.js') }
  });
  win.maximize();
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isErp(url)) { erpWindow().loadURL(url); return { action: 'deny' }; }
    if (isWeb(url)) { shell.openExternal(url); return { action: 'deny' }; }
    return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true } };
  });
  win.webContents.on('will-navigate', (e, url) => { if (isWeb(url)) { e.preventDefault(); if (isErp(url)) erpWindow().loadURL(url); else shell.openExternal(url); } });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.on('closed', () => { win = null; if (erpWin && !erpWin.isDestroyed()) erpWin.close(); if (bg && !bg.isDestroyed()) bg.destroy(); });
}

Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: '보기', submenu: [
    { label: '새로고침', role: 'reload' }, { label: '강제 새로고침', role: 'forceReload' }, { type: 'separator' },
    { label: '원래 크기', role: 'resetZoom' }, { label: '확대', role: 'zoomIn' }, { label: '축소', role: 'zoomOut' }, { type: 'separator' },
    { label: '전체 화면', role: 'togglefullscreen' }, { label: '개발자 도구', role: 'toggleDevTools' }
  ]},
  { label: 'ERP', submenu: [{ label: 'ERP 창 열기', click: () => erpWindow().loadURL(ERP + '/').catch(() => {}) }] },
  { label: '업데이트', submenu: [{ label: '업데이트 확인', click: () => updater.check(true) }] },
  { label: '편집', submenu: [
    { label: '실행 취소', role: 'undo' }, { label: '다시 실행', role: 'redo' }, { type: 'separator' },
    { label: '잘라내기', role: 'cut' }, { label: '복사', role: 'copy' }, { label: '붙여넣기', role: 'paste' }, { label: '모두 선택', role: 'selectAll' }
  ]}
]));

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  if (process.env.MB_TEST_PLAINSTORE && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true); // 시험용(리눅스)만
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(true));
  session.fromPartition(ERP_PART).setPermissionRequestHandler((wc, perm, cb) => cb(true));
  createWindow();
  updater.init(() => win);
});
app.on('window-all-closed', () => app.quit());
