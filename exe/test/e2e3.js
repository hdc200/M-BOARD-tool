const { _electron } = require('playwright');
const http = (p) => fetch('http://127.0.0.1:8899' + p).then((r) => r.json());
const D = __dirname + '/';
(async () => {
  const a = await _electron.launch({ args: [require('path').join(__dirname,'..'), '--no-sandbox', '--password-store=basic'], env: Object.assign({}, process.env, { MB_ERP_BASE: 'http://127.0.0.1:8899', MB_TEST_PLAINSTORE: '1', HOME: '/tmp/mbhome', TZ: 'Asia/Seoul' }) });
  const w = await a.firstWindow(); w.on('dialog', (d) => { console.log('  [dialog]', d.message().split('\n')[0]); d.accept(); });
  await w.waitForTimeout(3000);
  console.log('tabs:', (await w.locator('.tabs .tab').allTextContents()).map((t) => t.replace(/\s+/g, ' ')).join(' | '));
  await w.click('#t-sched'); await w.waitForTimeout(1500);
  const s = w.frameLocator('#f-sched');
  console.log('0 before login note:', (await s.locator('#noErp').textContent()).trim());
  await w.click('#erpDot'); await w.fill('#erpLgE', 'test@hdc.kr'); await w.fill('#erpLgP', 'pw1234'); await w.click('#erpLgGo'); await w.waitForTimeout(3500);
  console.log('1 loaded:', await s.locator('#load').textContent(), '| month', await s.locator('#monT').textContent(), '| noErp hidden', await s.locator('#noErp').isHidden());
  console.log('  chips:', (await s.locator('#chips').textContent()));
  console.log('  side:', (await s.locator('#side').textContent()).slice(0, 160));
  await w.screenshot({ path: D + 'h_sched.png' });
  // 자동 일정 보기 (출고) → 수정 버튼 없음
  await s.locator('td[data-d="2026-12-03"] .ev').first().click(); await w.waitForTimeout(400);
  console.log('2 view auto:', (await s.locator('#dvB').textContent()).slice(0, 120), '| edit hidden', await s.locator('#dvEdit').isHidden());
  await s.locator('#dvX').click();
  // 등록: 작업지시서에서 가져오기
  await s.locator('td[data-d="2026-12-10"]').click(); await s.locator('#bAdd').click(); await w.waitForTimeout(300);
  await s.locator('#fWo').click(); await w.waitForTimeout(300);
  console.log('3 form from wo:', JSON.stringify({ t: await s.locator('#fTitle').inputValue(), sd: await s.locator('#fSd').inputValue(), st: await s.locator('#fSt').inputValue(), loc: await s.locator('#fLoc').inputValue(), note: await s.locator('#fNote').inputValue(), owner: await s.locator('#fOwner').inputValue(), dept: await s.locator('#fDept').inputValue() }));
  await s.locator('#fSd').fill('2026-12-10'); await s.locator('#fEd').fill('2026-12-10');
  await s.locator('#fTitle').fill('마포 도잠 사무실 실측');
  await w.screenshot({ path: D + 'i_form.png' });
  await s.locator('#fGo').click(); await w.waitForTimeout(2000);
  console.log('4 after save:', await s.locator('#load').textContent(), '| day10:', (await s.locator('td[data-d="2026-12-10"]').textContent()));
  // 수정
  await s.locator('td[data-d="2026-12-10"] .ev').first().click(); await w.waitForTimeout(300);
  await s.locator('#dvEdit').click(); await s.locator('#fTitle').fill('마포 도잠 사무실 실측 (변경)'); await s.locator('#fGo').click(); await w.waitForTimeout(2000);
  console.log('5 after edit day10:', await s.locator('td[data-d="2026-12-10"]').textContent());
  // 목록 보기 + 필터
  await s.locator('.seg button[data-v=list]').click(); await s.locator('#onlyMb').check(); await w.waitForTimeout(300);
  console.log('6 list 엠보드만:', (await s.locator('#view').textContent()).slice(0, 200));
  await s.locator('#onlyMb').uncheck(); await s.locator('.seg button[data-v=month]').click();
  // 잘못된 입력
  await s.locator('#bAdd').click(); await s.locator('#fTitle').fill(''); await s.locator('#fGo').click();
  console.log('7 validation:', await s.locator('#fSt2').textContent()); await s.locator('#fX').click();
  // 삭제
  await s.locator('td[data-d="2026-12-10"] .ev').first().click(); await w.waitForTimeout(300);
  await s.locator('#dvDel').click(); await w.waitForTimeout(2000);
  console.log('8 after delete day10:', JSON.stringify(await s.locator('td[data-d="2026-12-10"]').textContent()));
  // 다음 달
  await s.locator('#bNext').click(); await w.waitForTimeout(1500);
  console.log('9 next month:', await s.locator('#monT').textContent(), await s.locator('#load').textContent());
  await a.close();
  console.log('server:', (await http('/_log')).filter((x) => /CAL/.test(x)));
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
