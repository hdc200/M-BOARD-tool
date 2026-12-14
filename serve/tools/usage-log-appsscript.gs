// 큐비클 프로그램 · 엠보드 업무도구 사용로그 받기 (구글 시트 → 확장 프로그램 → Apps Script 에 통째로 붙여넣기)
// 보낸 프로그램의 암호 글자로 탭을 고름: 큐비클 → '사용로그', 엠보드 업무도구(V.1-6~) → '엠보드_사용로그' (2026-12-14)
// 배포 → 새 배포 → 유형: 웹 앱 / 다음 사용자 인증 정보로 실행: 나 / 액세스 권한: 모든 사용자 → 배포
// 나오는 "웹 앱 URL"(…/exec)을 Claude에게 알려 주세요.
// 코드를 바꾼 뒤에는: 배포 → 배포 관리 → 연필(수정) → 버전: '새 버전' → 배포 (주소는 그대로).

const TOKENS = {                                   // 암호 글자 → 쓸 탭 (바꾸지 마세요)
  'hdc-a6ca879215a4235f1c7cc855': '사용로그',          // 큐비클 프로그램
  'mb-787e2151a94a380387427d64': '엠보드_사용로그',     // 엠보드 업무도구
};
const HEAD = ['기록시각', '사용자', 'PC', '버전', '메뉴', '동작', '내용', '사용(분)', '받은시각', 'id'];

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'bad json' }); }
  const SHEET = b && TOKENS[b.token];
  if (!SHEET) return out({ ok: false, error: 'token' });
  const rows = (b.rows || []).slice(0, 500).map((r) => [
    r.at || '', r.user || '', r.pc || '', r.ver || '', r.menu || '', r.action || '', r.detail || '',
    r.min === '' || r.min == null ? '' : Number(r.min), new Date(), r.id || '',
  ]);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
    if (sh.getLastRow() === 0) { sh.appendRow(HEAD); sh.setFrozenRows(1); sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold'); }
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEAD.length).setValues(rows);
  } finally { lock.releaseLock(); }
  return out({ ok: true, n: rows.length, sheet: SHEET });
}

// 브라우저로 웹 앱 주소를 열면 "작동 중"이 보이면 정상.
// 큐비클 프로그램 숨김 메뉴 '사용기록'은 token(→ 그 프로그램 탭)과 기간(from, to = 2026-12-01 형식)을 붙여 기록을 읽어 감.
function doGet(e) {
  const p = (e && e.parameter) || {};
  const SHEET = TOKENS[p.token];
  if (!SHEET) return out({ ok: true, msg: '사용로그 작동 중 (큐비클 · 엠보드)' });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET);
  if (!sh || sh.getLastRow() < 2) return out({ ok: true, rows: [] });
  const tz = ss.getSpreadsheetTimeZone();
  const isDate = (x) => x != null && typeof x === 'object' && typeof x.getTime === 'function';   // 시트가 시각을 날짜로 바꿔 둠 (instanceof Date는 안 맞음)
  const fmt = (x) => (isDate(x) ? Utilities.formatDate(x, tz, 'yyyy-MM-dd HH:mm:ss') : String(x == null ? '' : x));
  const from = p.from || '0000', to = (p.to || '9999') + ' 99';
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, HEAD.length).getValues();
  const rows = [];
  for (const r of v) {
    const at = fmt(r[0]);
    if (at >= from && at <= to) rows.push({ at: at, user: String(r[1]), pc: String(r[2]), ver: String(r[3]), menu: String(r[4]), action: String(r[5]), detail: String(r[6]), min: r[7] === '' ? '' : Number(r[7]) });
  }
  return out({ ok: true, rows: rows.slice(-20000) });
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
