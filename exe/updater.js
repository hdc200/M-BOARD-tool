// 엠보드 업무도구 – 프로그램 자동 업데이트 (큐비클 프로그램과 같은 방식)
//
// 1. 켜질 때와 6시간마다 GitHub(공개 저장소)의 download/latest.json 을 확인
// 2. 더 새 판이면 팝업: [지금 업데이트] / [나중에]
// 3. [지금 업데이트] → 새 exe를 받아(진행률 표시) 크기·SHA-256 확인
//    → 지금 exe를 "이름.exe.old"로 바꾸고 새 exe를 같은 이름으로 둠 (바탕화면 바로가기 그대로)
//    → 새 판을 켜고 지금 판은 종료. 다음 실행 때 .old 를 지움
//
// latest.json 예: {"version":"1.2.0","label":"V.1-2","file":"MboardTool_V1-2.exe",
//                  "size":74410715,"sha256":"…","notes":"고친 내용"}
const { app, BrowserWindow, dialog, net, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');

const LATEST = process.env.MB_UPDATE_JSON || 'https://raw.githubusercontent.com/hdc200/M-BOARD-tool/main/download/latest.json';
const BASE = LATEST.replace(/[^/]*$/, '');
const EVERY = 6 * 60 * 60 * 1000;

let getWin = () => null, busy = false, skipped = '';
const log = (...a) => { if (process.env.MB_UPDATE_DEBUG) console.log('[update]', ...a); };

// "1.2.0" / "V.1-2" → [1,2,0]
function parts(v) { return String(v || '').replace(/^[^\d]*/, '').split(/[.\-]/).map((n) => parseInt(n, 10) || 0); }
function isNewer(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length, 3); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}
const curLabel = () => 'V.' + app.getVersion().split('.').slice(0, 2).join('-');

// 바로 실행판(portable)이면 사용자가 둔 exe 경로, 아니면 null
function selfExe() {
  const p = process.env.PORTABLE_EXECUTABLE_FILE || process.env.MB_UPDATE_SELF;
  return p && fs.existsSync(p) ? p : null;
}

async function fetchLatest() {
  const r = await net.fetch(LATEST + (LATEST.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  if (!j || !j.version || !j.file || !/^[\w.\-]+\.exe$/.test(j.file)) throw new Error('latest.json 형식이 맞지 않습니다');
  return j;
}

// 진행률 창
function progressWin(parent, label) {
  const w = new BrowserWindow({ width: 420, height: 170, parent: parent || undefined, modal: !!parent, resizable: false, minimizable: false,
    maximizable: false, closable: false, title: '엠보드 업무도구 업데이트', autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, javascript: true } });
  const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;font:14px 'Malgun Gothic',sans-serif;background:#fff;color:#1b2430">
<div style="padding:22px 24px"><b>${label} 받는 중…</b><div id="t" style="margin:8px 0 12px;color:#5d6b7c">연결하는 중</div>
<div style="height:10px;background:#e8ecf0;border-radius:5px;overflow:hidden"><div id="b" style="height:100%;width:0;background:#14365c;transition:width .2s"></div></div></div></body>`;
  w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  w.once('ready-to-show', () => w.show());
  return {
    set(p, text) {
      if (w.isDestroyed()) return;
      w.webContents.executeJavaScript(`document.getElementById('b').style.width='${Math.round(p * 100)}%';document.getElementById('t').textContent=${JSON.stringify(text)};`).catch(() => {});
      if (parent && !parent.isDestroyed()) parent.setProgressBar(p);
    },
    close() { if (parent && !parent.isDestroyed()) parent.setProgressBar(-1); if (!w.isDestroyed()) w.destroy(); }
  };
}

async function download(j, dest, prog) {
  const r = await net.fetch(BASE + encodeURIComponent(j.file) + '?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok || !r.body) throw new Error('새 판을 받지 못했습니다 (HTTP ' + r.status + ')');
  const total = Number(j.size) || Number(r.headers.get('content-length')) || 0;
  const out = fs.createWriteStream(dest), hash = crypto.createHash('sha256'), reader = r.body.getReader();
  let got = 0, last = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const buf = Buffer.from(value);
      hash.update(buf); got += buf.length;
      if (!out.write(buf)) await new Promise((ok) => out.once('drain', ok));
      if (Date.now() - last > 200) { last = Date.now(); prog.set(total ? got / total : 0, (got / 1048576).toFixed(1) + ' MB' + (total ? ' / ' + (total / 1048576).toFixed(1) + ' MB' : '')); }
    }
  } finally { await new Promise((ok) => out.end(ok)); }
  if (j.size && got !== Number(j.size)) throw new Error('받은 파일 크기가 맞지 않습니다');
  if (j.sha256 && hash.digest('hex') !== String(j.sha256).toLowerCase()) throw new Error('받은 파일이 손상되었습니다 (SHA-256 불일치)');
}

async function apply(j) {
  const exe = selfExe(), win = getWin();
  if (!exe) {   // 설치판 등: 새 파일 받는 곳을 열어 줌
    shell.openExternal(BASE + encodeURIComponent(j.file));
    return;
  }
  const tmp = exe + '.download', old = exe + '.old';
  const prog = progressWin(win, (j.label || j.version));
  try {
    await download(j, tmp, prog);
    prog.set(1, '바꾸는 중…');
    try { fs.unlinkSync(old); } catch (e) { /* 없음 */ }
    fs.renameSync(exe, old);                      // 실행 중인 exe도 이름은 바꿀 수 있음
    try { fs.renameSync(tmp, exe); } catch (e) { fs.renameSync(old, exe); throw e; }
  } catch (e) {
    log('apply failed', e && e.message);
    prog.close();
    try { fs.unlinkSync(tmp); } catch (x) { /* 없음 */ }
    dialog.showMessageBox(win || undefined, { type: 'error', title: '엠보드 업무도구 업데이트', message: '업데이트하지 못했습니다.', detail: (e.message || String(e)) + '\n\n지금 판은 그대로 쓸 수 있습니다.', buttons: ['확인'], noLink: true });
    return;
  }
  prog.close();
  // 새 판 켜기 → 지금 판 종료 (새 판이 한 번만 실행되게 잠금을 먼저 풂)
  try { fs.chmodSync(exe, 0o755); } catch (e) { /* 윈도우는 필요 없음 */ }
  app.releaseSingleInstanceLock();
  let child;
  try { child = spawn(exe, [], { detached: true, stdio: 'ignore', cwd: path.dirname(exe) }); } catch (e) { child = null; }
  const done = () => setTimeout(() => app.exit(0), 300);
  if (!child) { restartMsg(win, exe).then(done); return; }
  child.once('error', (e) => { log('restart failed', e && e.message); restartMsg(win, exe).then(() => app.exit(0)); });
  child.once('spawn', () => { child.unref(); done(); });
}

// 새 판으로 바꿨지만 저절로 켜지 못했을 때
function restartMsg(win, exe) {
  return dialog.showMessageBox(win || undefined, { type: 'info', title: '엠보드 업무도구 업데이트', message: '새 판으로 바꿨습니다.', detail: '프로그램을 닫습니다. 다시 켜 주세요.\n' + exe, buttons: ['확인'], noLink: true }).catch(() => {});
}

async function check(manual) {
  if (busy) return;
  if (!app.isPackaged && !process.env.MB_UPDATE_JSON) return;
  busy = true;
  try {
    let j;
    try { j = await fetchLatest(); log('latest', j.version, 'current', app.getVersion()); } catch (e) {
      log('check failed', e && e.message);
      if (manual) dialog.showMessageBox(getWin() || undefined, { type: 'warning', title: '업데이트 확인', message: '업데이트를 확인하지 못했습니다.', detail: '인터넷 연결을 확인하세요.\n' + (e.message || e), buttons: ['확인'], noLink: true });
      return;
    }
    if (!isNewer(j.version, app.getVersion())) {
      if (manual) dialog.showMessageBox(getWin() || undefined, { type: 'info', title: '업데이트 확인', message: '지금 최신 판입니다 (' + curLabel() + ').', buttons: ['확인'], noLink: true });
      return;
    }
    if (!manual && skipped === j.version) return;
    const label = j.label || ('V.' + j.version);
    const r = process.env.MB_UPDATE_AUTO ? { response: 0 } : await dialog.showMessageBox(getWin() || undefined, {
      type: 'info', title: '엠보드 업무도구 업데이트',
      message: '새 판 ' + label + '이(가) 나왔습니다.',
      detail: (j.notes ? j.notes + '\n\n' : '') + '지금 판: ' + curLabel() + '\n[지금 업데이트]를 누르면 새 판을 받아 저절로 다시 켜집니다. (작성 중인 내용은 먼저 저장하세요)',
      buttons: ['지금 업데이트', '나중에'], defaultId: 0, cancelId: 1, noLink: true
    });
    if (r.response !== 0) { skipped = j.version; return; }
    await apply(j);
  } finally { busy = false; }
}

function init(winGetter) {
  getWin = winGetter;
  const exe = selfExe();
  if (exe) { try { fs.unlinkSync(exe + '.old'); } catch (e) { /* 없음 */ } try { fs.unlinkSync(exe + '.download'); } catch (e) { /* 없음 */ } }
  setTimeout(() => check(false), 5000);
  setInterval(() => check(false), EVERY);
}

module.exports = { init, check, isNewer };
