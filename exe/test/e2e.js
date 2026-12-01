const { _electron } = require('playwright');
const http = (p) => fetch('http://127.0.0.1:8899' + p).then((r) => r.json());
const sh = (w, n) => w.screenshot({ path: __dirname + '/' + n + '.png' });
const UD = '/tmp/mbud';
async function launch() {
  const a = await _electron.launch({ args: [require('path').join(__dirname,'..'), '--no-sandbox', '--password-store=basic'], env: Object.assign({}, process.env, { MB_ERP_BASE: 'http://127.0.0.1:8899', MB_TEST_PLAINSTORE: '1', HOME: '/tmp/mbhome' }) });
  const w = await a.firstWindow(); w.on('dialog', (d) => { console.log('  [dialog]', d.message().split('\n')[0]); d.accept(); });
  await w.waitForTimeout(3500); return { a, w };
}
(async () => {
  let { a, w } = await launch();
  const cls = () => w.evaluate(() => document.getElementById('erpDot').className + ' | ' + document.getElementById('erpXs').textContent);
  console.log('1 start:', await cls());
  await w.click('#erpDot');
  await w.fill('#erpLgE', 'test@hdc.kr'); await w.fill('#erpLgP', 'wrong');
  await w.click('#erpLgGo'); await w.waitForTimeout(1500);
  console.log('2 wrong pw:', await w.textContent('#erpLgSt'), '|', await cls());
  await w.fill('#erpLgP', 'pw1234'); await w.click('#erpLgGo'); await w.waitForTimeout(1500);
  console.log('3 login:', await w.textContent('#erpLgSt'), '|', await cls());
  await sh(w, 'a_login');
  await w.waitForTimeout(1200);
  // 보내기 창
  const wo = w.frameLocator('#f-wo');
  await w.evaluate(() => { const d = document.getElementById('f-wo').contentDocument; const set = (id, v) => { const e = d.getElementById(id); if (!e) return; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    set('site', '마포 도잠 사무실'); });
  await w.waitForTimeout(800);
  await w.click('#erpUpBtn'); await w.waitForTimeout(400);
  await w.evaluate(() => { document.querySelectorAll('#erpDlgList input').forEach((x) => { x.checked = x.dataset.k === 'info'; }); });
  await sh(w, 'b_dialog');
  await w.click('#erpXnew'); await w.waitForTimeout(2500);
  console.log('4 make:', (await w.textContent('#erpXst')).replace(/\n/g, ' / '));
  await w.fill('#erpXq', '도잠'); await w.waitForTimeout(300);
  console.log('  list:', (await w.textContent('#erpXlist')).slice(0, 120));
  await sh(w, 'c_list');
  await w.click('#erpXlist button[data-i]');
  await w.waitForTimeout(6000);
  console.log('5 fill st:', (await w.textContent('#erpXst')).replace(/\n/g, ' / '));
  const wins = a.windows(); console.log('  windows:', wins.length);
  const ew = wins.find((x) => x !== w && /work-orders/.test(x.url()));
  if (ew) {
    console.log('  erp url:', ew.url());
    console.log('  box:', (await ew.textContent('#hdcUp')).slice(0, 200).replace(/\s+/g, ' '));
    await ew.screenshot({ path: ''+__dirname+'/d_erpbox.png' });
    await ew.click('#hdcUp [data-a="fill"]'); await ew.waitForTimeout(800);
    console.log('  note:', JSON.stringify(await ew.inputValue('#note')));
    console.log('  addr:', await ew.inputValue('#addr'), '| date:', await ew.inputValue('#dt'));
    await ew.screenshot({ path: ''+__dirname+'/e_filled.png' });
  }
  // 기존 작업지시에 올리기 (첨부 없음이면 info 만 → 파일 0개라 목록만 확인)
  await w.bringToFront?.();
  await w.click('#erpXup'); await w.waitForTimeout(2000);
  console.log('6 up list:', (await w.textContent('#erpXlist')).slice(0, 100));
  await w.click('#erpXlist button[data-i]'); await w.waitForTimeout(4000);
  const ew2 = a.windows().find((x) => x !== w && /wo-abc/.test(x.url()));
  if (ew2) console.log('  upload box:', (await ew2.textContent('#hdcUp')).slice(0, 160).replace(/\s+/g, ' '));
  await a.close();
  // 다시 켜기: 세션 만료 → 저장한 계정으로 자동 로그인
  await http('/_expire');
  ({ a, w } = await launch()); await w.waitForTimeout(2500);
  console.log('7 relaunch after expire:', await w.evaluate(() => document.getElementById('erpDot').className + ' | ' + document.getElementById('erpXs').textContent));
  // 로그아웃
  await w.click('#erpDot'); await w.waitForTimeout(300);
  await w.click('#erpLgOut'); await w.waitForTimeout(1500);
  console.log('8 logout:', await w.evaluate(() => document.getElementById('erpDot').className + ' | ' + document.getElementById('erpXs').textContent));
  await a.close();
  console.log('server log:', JSON.stringify(await http('/_log')));
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
