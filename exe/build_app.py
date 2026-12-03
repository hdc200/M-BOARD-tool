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
rep('<div class="brand">엠보드 업무도구 <span class="v">V.1-4 ERP작업지시 테스트</span></div>', '<div class="brand">엠보드 업무도구</div>')
rep('<title>엠보드 업무도구 V.1-4 ERP작업지시 테스트</title>', '<title>엠보드 업무도구</title>')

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

# 11) 발주서 거래처: 업무도구 「거래처 (발주서)」 → ERP 발주서의 「거래처 검색해서 채우기」로 찾아 고르기
#     - 작업지시 작성 창: 칸 채우기 표에 「발주서 N 거래처」 줄
#     - 기존 작업지시 상세: [수정]을 눌러 수정 창을 열고 같은 방법으로 거래처를 고름 (저장은 사람이)
PO_JS = r"""
  /* ── 발주서 거래처 찾기 (ERP 「거래처 검색해서 채우기」) ── */
  var coNorm=function(s){return norm(String(s==null?'':s).replace(/주식회사|유한회사|㈜|\(주\)|\(유\)|\(株\)/g,''));};
  function visible(el){if(!el||!el.getClientRects().length)return false;var cs=getComputedStyle(el);return cs.visibility!=='hidden'&&cs.display!=='none';}
  function leafText(el){return el.textContent.replace(/\s+/g,' ').trim();}
  function poSections(root){ // 「발주서 1」「발주서 2」… 묶음마다 {no, sec, trig, input}
    var heads=[].filter.call(root.querySelectorAll('div,span,h2,h3,h4,h5,p,label,legend,b,strong'),function(e){
      if(box.contains(e)||e.childElementCount>0||!visible(e))return false;return /^발주서\s*\d+$/.test(leafText(e));});
    var out=[];
    heads.forEach(function(h){var p=h.parentElement,sec=null;
      for(var k=0;k<8&&p&&p!==document.body;k++){if(poTrig(p)){sec=p;break;}p=p.parentElement;}
      if(!sec||out.some(function(o){return o.sec===sec;}))return;
      out.push({no:leafText(h).replace(/\D/g,'')||String(out.length+1),sec:sec,trig:poTrig(sec),input:poInput(sec)});});
    return out;}
  function poTrig(sec){return [].filter.call(sec.querySelectorAll('button,[role=combobox],[aria-haspopup]'),function(b){
    return !box.contains(b)&&/거래처\s*검색/.test(b.textContent+' '+(b.getAttribute('aria-label')||'')+' '+(b.getAttribute('placeholder')||''));})[0]||null;}
  function poInput(sec){var labs=[].filter.call(sec.querySelectorAll('div,label,span'),function(e){return e.childElementCount===0&&/^거래처\s*\*?$/.test(leafText(e));});
    for(var i=0;i<labs.length;i++){var p=labs[i].parentElement;for(var k=0;k<3&&p;k++){var x=p.querySelector('input:not([type=checkbox]):not([type=file]):not([type=hidden])');if(x)return x;p=p.parentElement;}}return null;}
  function setText(el,v){var proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));}
  function press(el){['pointerdown','mousedown','pointerup','mouseup'].forEach(function(t){try{el.dispatchEvent(new (t.indexOf('pointer')===0&&window.PointerEvent?PointerEvent:MouseEvent)(t,{bubbles:true,cancelable:true,view:window}));}catch(e){}});el.click();}
  function optionsNear(inp,trig){ // 검색 결과 줄
    var o=[].filter.call(document.querySelectorAll('[role=option]'),function(x){return visible(x)&&!box.contains(x)&&leafText(x);});
    if(o.length)return o;
    var p=inp.parentElement;
    for(var k=0;k<5&&p&&p!==document.body;k++){
      var c=[].filter.call(p.querySelectorAll('button,li,[data-value],[cmdk-item]'),function(x){return x!==trig&&!x.contains(inp)&&!box.contains(x)&&visible(x)&&leafText(x)&&!/^(닫기|취소|✕|x)$/i.test(leafText(x));});
      if(c.length)return c;p=p.parentElement;}
    return [];}
  async function pickPartner(po,name){
    if(!po.trig)throw new Error('「거래처 검색해서 채우기」를 찾지 못했어요');
    var q=String(name).replace(/주식회사|유한회사|㈜|\(주\)|\(유\)/g,'').trim()||name,before=[].slice.call(document.querySelectorAll('input'));
    po.trig.scrollIntoView({block:'center'});press(po.trig);await sleep(400);
    var ae=document.activeElement,inp=ae&&ae.tagName==='INPUT'&&ae!==po.input&&!box.contains(ae)?ae:null;
    if(!inp)inp=[].filter.call(document.querySelectorAll('input'),function(x){return before.indexOf(x)<0&&visible(x)&&!box.contains(x);})[0]||null;
    if(!inp)throw new Error('거래처 검색 칸이 열리지 않았어요');
    inp.focus();setText(inp,q);
    var opts=[],t0=Date.now();
    while(Date.now()-t0<5000){await sleep(350);opts=optionsNear(inp,po.trig);if(opts.length&&!opts.every(function(x){return /검색|불러오는|없습니다|없어요/.test(leafText(x));}))break;}
    var nn=coNorm(name),hit=opts.filter(function(x){return coNorm(leafText(x).split('\n')[0])===nn||coNorm(leafText(x))===nn;});
    if(!hit.length)hit=opts.filter(function(x){var t=coNorm(leafText(x));return t&&nn&&(t.indexOf(nn)>=0||nn.indexOf(t)>=0);});
    if(hit.length===1){press(hit[0]);await sleep(300);
      var now=po.input?po.input.value:'';return '발주서 '+po.no+' 거래처: '+(now||leafText(hit[0]))+' 로 골랐어요.';}
    if(hit.length>1)return '발주서 '+po.no+' 거래처: 「'+q+'」와 비슷한 거래처가 '+hit.length+'개예요. ERP 창의 목록에서 직접 골라 주세요. (검색 칸은 열어 두었어요)';
    return '발주서 '+po.no+' 거래처: 「'+q+'」와 맞는 거래처를 ERP에서 찾지 못했어요. ERP 창에서 검색어를 바꿔 직접 골라 주세요.';
  }
"""
rep("  /* ── 어느 화면인지 ── */\n", PO_JS + "  /* ── 어느 화면인지 ── */\n")

# 11-1) 작업지시 작성/수정 창: 칸 채우기 표에 발주서 거래처 줄 (검색해서 고르기)
rep("      // 참고: 품목 수량(m2)과 업무도구 실면적\n",
    "      // 발주서 거래처 ← 업무도구 「거래처 (발주서)」 (ERP 「거래처 검색해서 채우기」로 찾아 고름)\n"
    "      poSections(M).forEach(function(po){var cur=po.input?po.input.value:'';\n"
    "        if(!w.client){rows.push({info:true,label:'발주서 '+po.no+' 거래처',erp:cur,val:'',msg:'업무도구 작업지시서의 「거래처 (발주서)」 칸이 비어 있어요'});return;}\n"
    "        var same=coNorm(cur)===coNorm(w.client);\n"
    "        rows.push({label:'발주서 '+po.no+' 거래처 (검색)',erp:cur,val:w.client,on:!same,same:same,apply:function(){return pickPartner(po,w.client);}});});\n"
    "      // 참고: 품목 수량(m2)과 업무도구 실면적\n")
# 칸 채우기는 차례로 (거래처 검색은 기다려야 함)
rep("      rows.forEach(function(r){if(r.on&&r.apply&&!r.dis){try{r.apply();n++;}catch(e){log.push('✕ '+r.label+': '+(e.message||e));}}});\n",
    "      for(var ri=0;ri<rows.length;ri++){var r=rows[ri];if(r.on&&r.apply&&!r.dis){try{var said=await r.apply();if(typeof said==='string')log.push(said);n++;}catch(e){log.push('✕ '+r.label+': '+(e.message||e));}}}\n")

# 11-2) 기존 작업지시 상세: [수정] 눌러 수정 창 열고 발주서 거래처 고르기 → 사람이 [저장] → 그다음 파일 올리기
rep("    var files=[],order=null,replace=false,done=false;\n    function render(){\n      var h=head('업무도구 → ERP 첨부 올리기')+bmWarn();\n",
    "    var files=[],order=null,replace=false,done=false,po={st:'',msg:''};\n"
    "    function client(){return (pay&&pay.wo&&pay.wo.client)||'';}\n"
    "    function editBtn(){var c=[].filter.call(document.querySelectorAll('[role=tab],button,a'),function(b){return !box.contains(b)&&visible(b)&&/^수정(하기)?$/.test(leafText(b));});\n"
    "      return c.filter(function(b){return b.getAttribute('role')==='tab';})[0]||c[0]||null;}\n"
    "    async function doPo(){\n"
    "      var name=client();if(!name){po={st:'bad',msg:'업무도구 작업지시서의 「거래처 (발주서)」 칸이 비어 있어요.'};render();return;}\n"
    "      po={st:'busy',msg:'[수정]을 눌러 수정 화면을 여는 중…'};render();\n"
    "      var secs=poSections(document);\n"
    "      if(!secs.length){var eb=editBtn();if(!eb){po={st:'bad',msg:'ERP 화면에서 [수정] 버튼을 찾지 못했어요. [수정]을 직접 누른 뒤 다시 눌러 주세요.'};render();return;}\n"
    "        press(eb);for(var t=0;t<30&&!secs.length;t++){await sleep(300);secs=poSections(document);}}\n"
    "      if(!secs.length){po={st:'bad',msg:'수정 화면에서 「발주서」의 거래처 칸을 찾지 못했어요.'};render();return;}\n"
    "      var out=[];for(var i=0;i<secs.length;i++){var s1=secs[i];\n"
    "        if(s1.input&&coNorm(s1.input.value)===coNorm(name)){out.push('발주서 '+s1.no+' 거래처는 이미 「'+s1.input.value+'」예요.');continue;}\n"
    "        try{out.push(await pickPartner(s1,name));}catch(e){out.push('✕ 발주서 '+s1.no+': '+(e.message||e));}}\n"
    "      po={st:'ok',msg:out.join('\\n')+'\\n확인한 뒤 ERP의 [저장]을 눌러 주세요. 저장한 다음 아래에서 파일을 올리세요.'};render();\n"
    "    }\n"
    "    function render(){\n      var h=head('업무도구 → ERP 첨부 올리기')+bmWarn();\n"
    "      h+='<div style=\"border:1px solid #cfe1fb;background:#eef5ff;border-radius:8px;padding:8px 10px;margin-bottom:8px\"><div style=\"display:flex;gap:8px;align-items:center\"><b style=\"flex:1\">1. 발주서 거래처</b>'+\n"
    "        '<button data-a=\"po\" style=\"'+btn+'\"'+(po.st==='busy'?' disabled':'')+'>'+(po.st?'다시 찾기':'[수정] 열고 거래처 고르기')+'</button></div>'+\n"
    "        '<div style=\"font-size:12.5px;color:#44515e;margin-top:4px\">업무도구 거래처: <b>'+esc(client()||'(비어 있음)')+'</b></div>'+\n"
    "        (po.msg?'<div style=\"font-size:12.5px;margin-top:4px;white-space:pre-line;color:'+(po.st==='bad'?'#b42318':'#14202b')+'\">'+esc(po.msg)+'</div>':'')+'</div>'+\n"
    "        '<b style=\"display:block;margin:2px 0 4px\">2. 첨부 파일</b>';\n")
rep("      if(a==='clip')readClip(false).then(function(){addPay();render();});else if(a==='add')box.querySelector('[data-f]').click();else if(a==='up')upload();else if(a==='reload')location.reload();});\n",
    "      if(a==='clip')readClip(false).then(function(){addPay();render();});else if(a==='add')box.querySelector('[data-f]').click();else if(a==='up')upload();else if(a==='reload')location.reload();else if(a==='po')doPo();});\n")
rep("    fetch('/api/work-orders/'+encodeURIComponent(id),{credentials:'include'}).then(function(r){return r.json();}).then(function(j){order=j.order||j;}).catch(function(){}).then(function(){render();return readClip(true);}).then(function(){addPay();render();});\n",
    "    fetch('/api/work-orders/'+encodeURIComponent(id),{credentials:'include'}).then(function(r){return r.json();}).then(function(j){order=j.order||j;}).catch(function(){}).then(function(){render();return readClip(true);}).then(function(){addPay();render();if(client())setTimeout(doPo,600);});\n")

# 11-3) 숨겨진(닫힌) 창은 작성 창으로 보지 않음
rep("      if(d===box||box.contains(d))return false;var cs=getComputedStyle(d);if(cs.position!=='fixed')return false;\n",
    "      if(d===box||box.contains(d))return false;var cs=getComputedStyle(d);if(cs.position!=='fixed'||!visible(d))return false;\n")

open(dst, 'w', encoding='utf-8').write(s)
print('ok', len(s.encode('utf-8')))
