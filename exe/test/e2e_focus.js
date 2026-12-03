const { _electron } = require('playwright');
(async () => {
  const a = await _electron.launch({ args: [require('path').join(__dirname,'..'), '--no-sandbox', '--password-store=basic'], env: Object.assign({}, process.env, { MB_ERP_BASE: 'http://127.0.0.1:8899', MB_TEST_PLAINSTORE: '1', HOME: '/tmp/mbhome2' }) });
  const w = await a.firstWindow(); w.on('dialog', (d) => d.accept());
  await w.waitForTimeout(3500);
  // 로그인 전 창 열기
  await w.click('#erpUpBtn'); await w.waitForTimeout(800);
  console.log('A not logged in: focus=', await w.evaluate(() => document.activeElement.id), '|', await w.textContent('#erpXlist'));
  await w.keyboard.press('Escape'); await w.evaluate(()=>{document.getElementById('erpLg').hidden=true;document.getElementById('erpDlg').hidden=true;});
  await w.click('#erpDot'); await w.fill('#erpLgE', 'test@hdc.kr'); await w.fill('#erpLgP', 'pw1234'); await w.click('#erpLgGo'); await w.waitForTimeout(2500);
  await w.evaluate(() => { const d = document.getElementById('f-wo').contentDocument; const e = d.getElementById('site'); if (e){ e.value='마포 도잠 사무실'; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));} });
  await w.waitForTimeout(800);
  await w.click('#erpUpBtn');
  await w.waitForTimeout(150);
  console.log('B focus right after open:', await w.evaluate(() => document.activeElement.id));
  await w.keyboard.type('도잠'); await w.waitForTimeout(1500);
  console.log('C typed:', await w.inputValue('#erpXq'), '| list:', (await w.textContent('#erpXlist')).slice(0,120));
  await w.screenshot({ path: '/tmp/focus.png' });
  await w.evaluate(() => { document.querySelectorAll('#erpDlgList input').forEach((x) => { x.checked = x.dataset.k === 'info'; }); });
  const n = await w.locator('#erpXlist button[data-i]').count();
  if (n) { await w.locator('#erpXlist button[data-i]').first().click(); await w.waitForTimeout(3000); console.log('D click:', await w.textContent('#erpXst')); }
  await a.close();
})();
