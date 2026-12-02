# 업무도구 html(ERP작업지시테스트 E3판) → exe용 app/index.html
#  - 북마크 판 E4 (hdcUp 이 window.__HDC_PAY 를 먼저 읽음 — exe가 ERP 창에 자료를 직접 넣음)
#  - [⇪ ERP로 보내기] 자료 만들기를 makePay() 로 분리
#  - exe(window.MBERP)일 때: 위쪽 ERP 동그라미 + 로그인 창 + 「ERP 바로 연결」 상자
import sys, re
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()

def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, (old[:60], n)
    s = s.replace(old, new)

# 1) 북마크 판 E3 → E4
rep('HDC 업무도구 → ERP E3</a>', 'HDC 업무도구 → ERP E4</a>')
rep('(북마크 이름 끝 E3 = 지금 판)', '(북마크 이름 끝 E4 = 지금 판)')
rep("var BM='E3';", "var BM='E4';")
rep("bm:'E3',", "bm:'E4',")
# 2) hdcUp: 프로그램이 넣어 준 자료가 있으면 클립보드 대신 사용
rep("  function readClip(silent){\n",
    "  function readClip(silent){\n    if(window.__HDC_PAY){pay=window.__HDC_PAY;log=[];return Promise.resolve(true);} // 엠보드 업무도구 프로그램(exe)이 직접 넣어 준 자료\n")

# 3) 자료 만들기 분리: go.onclick → makePay(ks)
old_go_start = "  go.onclick=async function(){\n    var ks=[].slice.call(document.querySelectorAll('#erpDlgList input:checked')).map(function(x){return x.dataset.k;});\n    if(!ks.length){st.textContent='보낼 자료를 하나 이상 고르세요.';return;}\n    go.disabled=true;cp.hidden=true;st.textContent='자료 만드는 중…';\n    var out=[],msg=[],wo=null,sheets=null;\n"
new_go_start = "  function checked(){return [].slice.call(document.querySelectorAll('#erpDlgList input:checked')).map(function(x){return x.dataset.k;});}\n  async function makePay(ks,say){\n    var out=[],msg=[],wo=null,sheets=null;\n"
rep(old_go_start, new_go_start)
rep("    for(var i=0;i<fk.length;i++){var k=fk[i];st.textContent='엑셀 만드는 중… ('+LAB[k]+')';",
    "    for(var i=0;i<fk.length;i++){var k=fk[i];say('엑셀 만드는 중… ('+LAB[k]+')');")
old_tail = """    go.disabled=false;
    if(!out.length&&!wo){st.textContent=msg.join('\\n')+'\\n\\n복사할 자료가 없습니다.';return;}
    var inf=info();payload='HDC-UPLOAD:'+JSON.stringify({v:2,bm:'E4',app:'엠보드 업무도구',ver:(window.__MB_VER||''),site:inf.site,orderNo:inf.orderNo,at:new Date().toISOString(),wo:wo,sheets:sheets,files:out});
    var ok=await copy();cp.hidden=false;"""
new_tail = """    if(!out.length&&!wo)return {pay:null,msg:msg};
    var inf=info();
    return {msg:msg,pay:{v:2,bm:'E4',app:'엠보드 업무도구',ver:(window.__MB_VER||''),site:inf.site||(wo&&wo.site)||'',orderNo:inf.orderNo||(wo&&wo.orderNo)||'',at:new Date().toISOString(),wo:wo,sheets:sheets,files:out}};
  }
  window.HDC_makePay=makePay;window.HDC_erpChecked=checked;
  go.onclick=async function(){
    var ks=checked();
    if(!ks.length){st.textContent='보낼 자료를 하나 이상 고르세요.';return;}
    go.disabled=true;cp.hidden=true;st.textContent='자료 만드는 중…';
    var r=await makePay(ks,function(t){st.textContent=t;});
    go.disabled=false;
    if(!r.pay){st.textContent=r.msg.join('\\n')+'\\n\\n복사할 자료가 없습니다.';return;}
    var msg=r.msg;payload='HDC-UPLOAD:'+JSON.stringify(r.pay);
    var ok=await copy();cp.hidden=false;"""
rep(old_tail, new_tail)

# 4) exe 전용: ERP 바로 연결 (window.MBERP 가 있을 때만 켜짐 — 브라우저로 열면 예전과 똑같음)
CSS = r"""
/* exe: ERP 바로 연결 (큐비클 프로그램 방식) */
#erpDot{display:inline-flex;align-items:center;gap:6px}
#erpDot .d,.erpx .d,#erpLg .d{width:10px;height:10px;border-radius:50%;background:#e5484d;display:inline-block;flex:none;box-shadow:0 0 0 3px rgba(229,72,77,.18)}
#erpDot.on .d,.erpx.on .d,#erpLg.on .d{background:#3182f6;box-shadow:0 0 0 3px rgba(49,130,246,.2)}
.erpx{margin:12px 0;padding:12px 14px;border-radius:14px;background:#eef5ff;border:1px solid #cfe1fb}
.erpx .xs{display:flex;align-items:center;gap:8px;font-size:13.5px}
.erpx .row{margin-top:10px}
.erpx .xl{margin-top:10px}
.erpx .xl input{font:inherit;width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #c9d2db;border-radius:10px;margin-bottom:6px}
.erpx .it{display:flex;gap:8px;align-items:center;border-top:1px solid #dbe6f3;padding:7px 0}
.erpx .it .t{flex:1;min-width:0}.erpx .it b{display:block;overflow-wrap:anywhere}.erpx .it small{color:#5d6b7a}
.erpx .it button{min-height:34px}
#erpLg label.f{display:block;font-size:13px;margin:8px 0}
#erpLg label.f input{display:block;width:100%;box-sizing:border-box;font:inherit;padding:8px 10px;border:1px solid #c9d2db;border-radius:10px;margin-top:4px}
#erpOld summary{cursor:pointer;font-size:13px;color:var(--mut2,#6b7684);margin-top:12px}
@media (max-width:720px){#erpDot{display:none!important}}
"""
rep('</style>', CSS + '</style>', count=s.count('</style>'))  # 마지막 style 에만 넣고 싶지만 모두 같아도 무해
# (위 rep 는 모든 </style> 에 넣음 — 바깥 html 의 style 은 1개뿐인지 확인)

JS = open(__file__.replace('build_app.py', 'erp_ui.js'), encoding='utf-8').read()
marker = "\n/* ── 현장 자료 내보내기 / 불러오기 (동료와 공유) ──"
rep(marker, "\n" + JS + marker)

# 5) 판 표시 문구 삭제 (사용자 지시 2026-11-30 17:40)
rep('<div class="brand">엠보드 업무도구 <span class="v">V.1-2 ERP작업지시 테스트</span></div>', '<div class="brand">엠보드 업무도구</div>')
rep('<title>엠보드 업무도구 V.1-2 ERP작업지시 테스트</title>', '<title>엠보드 업무도구</title>')

# 6) ERP로 보내기: 작업지시서·강판 소요량 → PDF (exe), 물량산출서는 엑셀
rep("  var LAB={wo:'작업지시서 엑셀',calc:'강판 소요량 엑셀',qty:'물량산출서 엑셀'};",
    "  var LAB=window.MBERP?{wo:'작업지시서 PDF',calc:'강판 소요량 PDF',qty:'물량산출서 엑셀'}:{wo:'작업지시서 엑셀',calc:'강판 소요량 엑셀',qty:'물량산출서 엑셀'};")
rep("say('엑셀 만드는 중… ('+LAB[k]+')');", "say('자료 만드는 중… ('+LAB[k]+')');")
rep("      var r=await grab(k);\n", "      var r=(window.MBERP&&window.HDC_pdfOf&&(k==='wo'||k==='calc'))?await window.HDC_pdfOf(k):await grab(k);\n")
rep("      out.push({name:r.name,label:LAB[k],type:r.blob.type||'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',category:'기타',b64:await b64(r.blob)});",
    "      out.push({name:r.name,label:LAB[k],type:r.blob.type||'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',category:r.cat||'기타',b64:await b64(r.blob)});")

# 7) 물량산출서: [+ 품목 추가] → 드롭다운 (탭 안 코드 수정)
import json as _j
ai = s.find('var APPS=') + 9
APPS, aend = _j.JSONDecoder().raw_decode(s, ai)
q = APPS['qty']
def qrep(old, new):
    global q
    assert q.count(old) == 1, ('qty', old[:60], q.count(old)); q = q.replace(old, new)
old_rm = q[q.index('function renderMats(){'):q.index('function rowHTML(r,i){')]
new_rm = """function addOpts(left){
  var G=[['엠보드',function(m){return !/^(ㄱ몰딩|샤링커팅)\\(/.test(m);}],['ㄱ몰딩',function(m){return /^ㄱ몰딩\\(/.test(m);}],['샤링커팅',function(m){return /^샤링커팅\\(/.test(m);}]];
  return '<option value="">+ 품목 추가</option>'+(left.length?G.map(function(g){var L=left.filter(g[1]);return L.length?'<optgroup label="'+g[0]+'">'+L.map(function(m){return '<option value="'+esc(m)+'">'+esc(m)+'</option>';}).join('')+'</optgroup>':'';}).join(''):'<option value="" disabled>모든 품목을 추가했습니다</option>');
}
function renderMats(){
  var sh=sheet();
  var used=sh.groups.map(function(g){return g.material;});
  var left=MATERIALS.filter(function(m){return used.indexOf(m)<0;});
  $('mbqMats').innerHTML=sh.groups.map(function(g,i){var t=groupTot(g);
    return '<button type="button" class="tab" role="tab" data-mat="'+i+'" aria-selected="'+(i===sh.cur)+'">'+swatch(g.material)+esc(g.material)+' <b>'+t.rows+'</b></button>';}).join('')+
    '<select class="tab add'+(sh.groups.length?'':' hot')+'" id="mbqAddSel" aria-label="추가할 품목 고르기" title="추가할 품목을 고르세요">'+addOpts(left)+'</select>';
  $('mbqPicker').innerHTML=sh.groups.length?'':'<div class="picker"><span class="hint">위 <b>「+ 품목 추가」</b> 목록에서 품목을 고르세요.</span></div>';
}
"""
qrep(old_rm, new_rm)
qrep("  root.addEventListener('change',function(e){\n",
     "  root.addEventListener('change',function(e){\n    if(e.target.id==='mbqAddSel'){var v=e.target.value;if(!v)return;var shx=sheet();if(shx.groups.some(function(g){return g.material===v;}))return;shx.groups.push(newGroup(v));shx.cur=shx.groups.length-1;ui.picker=false;persist();renderAll();focusCell(0,'a');toast(v+' 품목을 추가했습니다');return;}\n")
q = q.replace('</style>', '.mbq select#mbqAddSel{font:inherit;font-weight:600;cursor:pointer;max-width:240px;padding-right:10px}\n.mbq select#mbqAddSel.hot{outline:2px solid var(--accent);outline-offset:1px}\n.mbq select#mbqAddSel optgroup{font-weight:700;color:#5d6b7a}.mbq select#mbqAddSel option{color:#191f28;font-weight:500}\n</style>', 1)
APPS['qty'] = q

# 8) 작업지시서 탭: 인쇄 화면 HTML 꺼내기 (ERP로 보내기 PDF용)
wq = APPS['wo']
old = "window.HDC_getWoErp=function(){"
assert wq.count(old) == 1
wq = wq.replace(old, "window.HDC_printData=function(){var d=getData();if(!d)return null;return {name:outName(),site:(S.site||'').trim(),html:buildPrintHTML(d)};};\n" + old)
APPS['wo'] = wq

# 9) 4번 일정관리 탭 (ERP 그룹웨어 일정공유), 사용설명서는 5번
SCHED = open(__file__.replace('build_app.py', 'sched.html'), encoding='utf-8').read()
APPS = {k: APPS[k] for k in ['qty', 'wo', 'calc']} | {'sched': SCHED} | {k: v for k, v in APPS.items() if k not in ('qty', 'wo', 'calc')}
s = s[:ai] + _j.dumps(APPS, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + s[aend:]

rep('<button class="tab" role="tab" id="t-manual" data-k="manual" aria-controls="f-manual"><span class="n">4</span>',
    '<button class="tab" role="tab" id="t-sched" data-k="sched" aria-controls="f-sched"><span class="n">4</span><span class="lb">일정관리</span><span class="ls">일정</span></button>\n    <button class="tab" role="tab" id="t-manual" data-k="manual" aria-controls="f-manual"><span class="n">5</span>')
rep('  <iframe id="f-manual" title="사용 설명서"', '  <iframe id="f-sched" title="일정관리" role="tabpanel" aria-labelledby="t-sched" hidden></iframe>\n  <iframe id="f-manual" title="사용 설명서"')
rep("  if(k==='calc') syncCalc();\n}", "  if(k==='calc') syncCalc();\n  if(k==='sched'){try{var sw=frameWin('sched');if(sw&&sw.HDC_schedShown)sw.HDC_schedShown();}catch(e){}}\n}")

# 10) 자동 업데이트 주소 (Cloudflare Pages) — 환경변수 MB_UPDATE_URL 로 바꿀 수 있음
import os
UPD = os.environ.get('MB_UPDATE_URL', 'https://mboard-tool.pages.dev/mboard/')
rep("var UPD_URL='https://hyoim4752-ai.github.io/hihi/mboard/',FIXED='엠보드 업무도구.html';", "var UPD_URL=" + repr(UPD) + ",FIXED='엠보드 업무도구.html';")

open(dst, 'w', encoding='utf-8').write(s)
print('ok', len(s.encode('utf-8')))
