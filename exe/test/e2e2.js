const { _electron } = require('playwright');
const fs = require('fs');
const http = (p) => fetch('http://127.0.0.1:8899' + p).then((r) => r.json());
const D = __dirname + '/';
(async () => {
  const a = await _electron.launch({ args: [require('path').join(__dirname,'..'), '--no-sandbox', '--password-store=basic'], env: Object.assign({}, process.env, { MB_ERP_BASE: 'http://127.0.0.1:8899', MB_TEST_PLAINSTORE: '1', HOME: '/tmp/mbhome' }) });
  const w = await a.firstWindow(); w.on('dialog', (d) => { console.log('  [dialog]', d.message().split('\n')[0]); d.accept(); });
  await w.waitForTimeout(3500);
  console.log('4 brand:', JSON.stringify(await w.textContent('.brand')), '| title:', await w.title());
  await w.click('#erpDot'); await w.fill('#erpLgE', 'test@hdc.kr'); await w.fill('#erpLgP', 'pw1234'); await w.click('#erpLgGo'); await w.waitForTimeout(2500);
  console.log('  erp:', await w.textContent('#erpXs'));
  // 3) 물량산출서 품목 추가 드롭다운
  await w.click('#t-qty'); await w.waitForTimeout(500);
  const q = w.frameLocator('#f-qty');
  const before = await q.locator('#mbqMats .tab[data-mat]').count();
  const opts = await q.locator('#mbqAddSel optgroup').evaluateAll((gs) => gs.map((g) => g.label + ':' + g.children.length));
  const pickV = await q.locator('#mbqAddSel optgroup option').first().getAttribute('value'); await q.locator('#mbqAddSel').selectOption(pickV); await w.waitForTimeout(400);
  const after = await q.locator('#mbqMats .tab[data-mat]').allTextContents();
  console.log('3 qty dropdown:', opts.join(' '), '| tabs', before, '->', after.length, after[after.length - 1]);
  await w.screenshot({ path: D + 'f_qty.png' });
  // 1·2) 작업지시서 현장명 검색 → 오더번호
  await w.click('#t-wo'); await w.waitForTimeout(500);
  const wo = w.frameLocator('#f-wo');
  await wo.locator('#site').fill(''); await wo.locator('#site').pressSequentially('도잠', { delay: 60 }); await w.waitForTimeout(1200);
  console.log('1 wo dropdown:', (await wo.locator('.erpss').textContent()).slice(0, 160));
  await w.screenshot({ path: D + 'g_site.png' });
  await wo.locator('.erpss [data-i="0"]').click(); await w.waitForTimeout(500);
  console.log('2 wo picked: site=', await wo.locator('#site').inputValue(), '| orderNo=', await wo.locator('#orderNo').inputValue());
  // 물량산출서 현장명에서 골라도 → 작업지시서 오더번호
  await w.click('#t-qty'); await w.waitForTimeout(400);
  await q.locator('#mbqSite').fill(''); await q.locator('#mbqSite').pressSequentially('강릉', { delay: 60 }); await w.waitForTimeout(1200);
  await q.locator('.erpss').waitFor();
  await q.locator('#mbqSite').press('ArrowDown'); await q.locator('#mbqSite').press('Enter'); await w.waitForTimeout(800);
  await w.click('#t-wo'); await w.waitForTimeout(800);
  console.log('2b qty picked: qty site=', await q.locator('#mbqSite').inputValue(), '| wo site=', await wo.locator('#site').inputValue(), '| wo orderNo=', await wo.locator('#orderNo').inputValue());
  // 되돌려 놓기 (도잠)
  await wo.locator('#site').fill(''); await wo.locator('#site').pressSequentially('마포 도잠 사무', { delay: 40 }); await w.waitForTimeout(1000);
  await wo.locator('.erpss [data-i="0"]').click(); await w.waitForTimeout(400);
  // 5) PDF
  await w.click('#erpUpBtn'); await w.waitForTimeout(400);
  console.log('5 labels:', (await w.textContent('#erpDlgList')).replace(/\s+/g, ' '));
  await w.evaluate(() => { document.querySelectorAll('#erpDlgList input').forEach((x) => { x.checked = x.dataset.k !== 'qty'; }); });
  const t0 = Date.now();
  const r = await w.evaluate(async () => { const r = await window.HDC_makePay(window.HDC_erpChecked(), () => {}); return { msg: r.msg, files: (r.pay && r.pay.files || []).map((f) => ({ name: f.name, type: f.type, cat: f.category, n: f.b64.length, b64: f.b64 })) }; });
  console.log('  make', Date.now() - t0, 'ms:', r.msg.join(' / '));
  r.files.forEach((f, i) => { const b = Buffer.from(f.b64, 'base64'); fs.writeFileSync(D + 'out' + i + '.pdf', b); console.log('  file:', f.name, f.type, f.cat, b.length, 'bytes', b.slice(0, 5).toString()); });
  // 업로드 흐름
  await w.click('#erpXup'); await w.waitForTimeout(6000);
  await w.fill('#erpXq', 'HDC-26-B-346'); await w.waitForTimeout(300);
  await w.click('#erpXlist button[data-i]'); await w.waitForTimeout(4000);
  const ew = a.windows().find((x) => x !== w && /wo-abc/.test(x.url()));
  ew.on('dialog', (d) => { console.log('  [erp dialog]', d.message().split('\n')[0]); d.accept(); });
  console.log('  upload box files:', (await ew.textContent('#hdcUp')).match(/[^\s]+\.pdf/g));
  await ew.click('#hdcUp [data-a="up"]'); await ew.waitForTimeout(2500);
  console.log('  after upload:', (await ew.textContent('#hdcUp')).match(/완료[^—]*/));
  await a.close();
  console.log('server uploads:', (await http('/_log')).filter((x) => /UPLOAD/.test(x)));
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
