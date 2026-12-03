/* ── 엠보드 업무도구 프로그램(exe) 전용: ERP 바로 연결 (큐비클 프로그램 방식) ──
   프로그램이 ERP 계정으로 한 번 로그인해 두고(이 PC에 암호화 저장), 업무도구 화면에서 바로
   계약 찾기 → ERP 작업지시 작성 창 열고 칸·첨부 채우기 / 기존 작업지시에 파일 올리기.
   클립보드·북마크·크롬 확장 프로그램이 필요 없음. 저장은 ERP 창에서 사람이 [저장]. */
(function(){
  var E=window.MBERP;if(!E)return;
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
  var norm=function(s){return String(s==null?'':s).replace(/[\s()（）\[\]_\-·.,\/]+/g,'').toLowerCase();};
  var S={ok:false,name:'',saved:false,email:''};
  var io=document.querySelector('.io'),up=document.getElementById('erpUpBtn'),dlg=document.getElementById('erpDlg');
  // 위쪽 ERP 동그라미 (파랑 = 연결됨, 빨강 = 안 됨)
  var dot=document.createElement('button');dot.type='button';dot.id='erpDot';dot.innerHTML='<span class="d"></span>ERP';
  io.insertBefore(dot,up);
  // ERP 로그인 창
  document.body.insertAdjacentHTML('beforeend','<div class="erpdlg" id="erpLg" hidden role="dialog" aria-modal="true" aria-labelledby="erpLgT"><div class="in" style="max-width:440px">'+
    '<h3 id="erpLgT">ERP 로그인</h3><div class="hint">ERP(erp.hdc200.co.kr) 이메일·비밀번호를 처음 한 번만 넣으면 이 PC에 저장되어(윈도우 암호화) 다음부터 저절로 연결됩니다.</div>'+
    '<p style="display:flex;gap:8px;align-items:center;margin:12px 0 4px"><span class="d"></span><b id="erpLgS">확인 중…</b></p>'+
    '<form id="erpLgF" autocomplete="on"><label class="f">ERP 이메일<input id="erpLgE" type="email" autocomplete="username" required></label>'+
    '<label class="f">비밀번호<input id="erpLgP" type="password" autocomplete="current-password" required></label>'+
    '<label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" id="erpLgR" checked> 이 PC에 저장 (다음부터 자동 로그인)</label>'+
    '<div class="row"><button type="submit" class="pri" id="erpLgGo">로그인</button><button type="button" id="erpLgW" title="ERP 로그인 화면을 프로그램 안에서 열어 직접 로그인">ERP 화면에서 로그인</button><span style="flex:1"></span><button type="button" id="erpLgX">닫기</button></div></form>'+
    '<div class="row" style="margin-top:6px"><button type="button" id="erpLgRe">다시 연결</button><button type="button" id="erpLgOut">로그아웃 · 저장한 계정 지우기</button></div>'+
    '<div class="st" id="erpLgSt" role="status"></div></div></div>');
  var lg=document.getElementById('erpLg'),lgSt=document.getElementById('erpLgSt');
  // [⇪ ERP로 보내기] 창: 맨 위에 「ERP 바로 연결」, 예전 클립보드·북마크 방식은 접어 둠
  var list=document.getElementById('erpDlgList');
  list.insertAdjacentHTML('beforebegin','<div class="erpx" id="erpX"><div class="xs"><span class="d"></span><b id="erpXs">ERP 확인 중…</b><span style="flex:1"></span><button type="button" id="erpXlog">ERP 로그인</button></div>'+
    '<div class="hint" style="margin-top:6px">아래에서 보낼 자료를 고른 뒤 누르세요. 프로그램 안에 ERP 창이 열리고, 업무도구 자료로 칸과 첨부를 채웁니다. <b>저장은 ERP 창에서 직접 [저장]</b>.</div>'+
    '<div class="row"><button type="button" class="pri" id="erpXnew">ERP 작업지시 작성…</button><button type="button" id="erpXup">기존 작업지시에 파일 올리기…</button><button type="button" id="erpXerp">ERP 열기</button></div>'+
    '<div class="xl" id="erpXl" hidden><input id="erpXq" placeholder="현장명·프로젝트번호·오더번호로 찾기"><div id="erpXlist"></div></div>'+
    '<div class="st" id="erpXst" role="status"></div></div>');
  var X=document.getElementById('erpX'),xst=document.getElementById('erpXst'),xl=document.getElementById('erpXl'),xq=document.getElementById('erpXq'),xlist=document.getElementById('erpXlist');
  (function(){var go=document.getElementById('erpDlgGo'),row=go&&go.parentElement,ol=dlg.querySelector('ol'),st=document.getElementById('erpDlgSt');
    var d=document.createElement('details');d.id='erpOld';d.innerHTML='<summary>프로그램 없이 크롬에서 쓸 때: 클립보드 + 북마크</summary>';
    if(row){row.parentElement.insertBefore(d,row);d.appendChild(row);}if(st)d.appendChild(st);if(ol)d.appendChild(ol);
    var h=dlg.querySelector('.in > .hint');if(h)h.innerHTML='업무도구 작업지시서 내용과 엑셀로 ERP 작업지시서를 작성합니다. <span id="erpDlgSite">'+esc((document.getElementById('erpDlgSite')||{}).textContent||'')+'</span>';
    var h2=[].filter.call(dlg.querySelectorAll('.in > .hint'),function(x){return /엑셀은 ERP/.test(x.textContent);})[0];if(h2)h2.textContent='엑셀은 ERP 「첨부 문서」의 「기타」로 붙습니다 (ERP 창에서 바꿀 수 있음).';})();

  function paint(){
    [dot,X,lg].forEach(function(el){el.classList.toggle('on',S.ok);});
    var t=S.ok?'ERP 연결됨 · '+(S.name||S.email||''):(S.busy?'ERP 연결 중…':S.saved?'ERP 연결 안 됨 — [다시 연결]':'ERP 로그인 필요');
    dot.title=t;document.getElementById('erpXs').textContent=t;document.getElementById('erpLgS').textContent=t;
    document.getElementById('erpXlog').textContent=S.ok?'계정':'ERP 로그인';
    document.getElementById('erpLgOut').hidden=!S.saved&&!S.ok;
  }
  function apply(r){var was=S.ok;S.ok=!!(r&&r.ok);S.name=r&&r.name||'';S.email=r&&r.email||S.email;S.saved=!!(r&&r.saved);S.err=r&&r.error||'';paint();
    if(was!==S.ok){try{window.dispatchEvent(new Event('mb-erp'));}catch(e){}}return S.ok;}
  window.HDC_erpOk=function(){return S.ok;};
  function check(){S.busy=true;paint();return E.status().then(apply,function(e){S.ok=false;S.err=e.message||String(e);paint();return false;}).then(function(v){S.busy=false;paint();return v;});}
  function openLg(){lgSt.textContent=S.err&&!S.ok?S.err:'';lg.hidden=false;
    var em=document.getElementById('erpLgE');if(!em.value&&S.email)em.value=S.email;(em.value?document.getElementById('erpLgP'):em).focus();}
  dot.onclick=openLg;document.getElementById('erpXlog').onclick=openLg;
  document.getElementById('erpLgX').onclick=function(){lg.hidden=true;};
  lg.addEventListener('click',function(e){if(e.target===lg)lg.hidden=true;});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!lg.hidden)lg.hidden=true;});
  document.getElementById('erpLgF').onsubmit=function(e){e.preventDefault();
    var em=document.getElementById('erpLgE').value.trim(),pw=document.getElementById('erpLgP').value,rem=document.getElementById('erpLgR').checked,b=document.getElementById('erpLgGo');
    if(!em||!pw){lgSt.textContent='이메일과 비밀번호를 넣으세요.';return;}
    b.disabled=true;lgSt.textContent='로그인 중…';
    E.login(em,pw,rem).then(function(r){apply(r);document.getElementById('erpLgP').value='';
      lgSt.textContent=S.ok?'로그인했습니다'+(rem?' (이 PC에 저장 — 다음부터 자동)':'')+'.':(r&&r.error||'로그인하지 못했습니다.');if(S.ok)setTimeout(function(){lg.hidden=true;},900);})
      .catch(function(e){lgSt.textContent='로그인하지 못했습니다: '+(e.message||e);}).then(function(){b.disabled=false;});};
  document.getElementById('erpLgW').onclick=function(){lgSt.textContent='프로그램 안에 ERP 로그인 화면을 열었습니다. 로그인한 뒤 그 창을 닫으면 연결됩니다. (이 방법은 비밀번호를 저장하지 않음)';
    E.webLogin().then(apply).then(function(){lgSt.textContent=S.ok?'연결했습니다.':'아직 연결되지 않았습니다.';});};
  document.getElementById('erpLgRe').onclick=function(){lgSt.textContent='다시 연결하는 중…';check().then(function(ok){lgSt.textContent=ok?'연결했습니다.':(S.err||'연결하지 못했습니다.');});};
  document.getElementById('erpLgOut').onclick=function(){if(!confirm('ERP에서 로그아웃하고 이 PC에 저장한 ERP 계정을 지울까요?'))return;
    E.logout().then(apply).then(function(){lgSt.textContent='로그아웃했습니다. 저장한 계정도 지웠습니다.';});};
  document.getElementById('erpXerp').onclick=function(){E.open('/');};

  // 자료 만들기 (아래 체크한 것) → 프로그램이 ERP 창에 직접 넣음
  async function build(needWo){
    var ks=window.HDC_erpChecked();
    if(!ks.length){xst.textContent='보낼 자료를 하나 이상 고르세요.';return null;}
    xst.textContent='자료 만드는 중…';
    var r=await window.HDC_makePay(ks,function(t){xst.textContent=t;});
    if(!r.pay){xst.textContent=r.msg.join('\n')+'\n\n보낼 자료가 없습니다.';return null;}
    if(needWo&&!r.pay.wo){xst.textContent=r.msg.join('\n')+'\n\n「작업지시서 내용」이 있어야 작업지시를 작성할 수 있습니다.';return null;}
    xst.textContent=r.msg.join('\n');return r.pay;
  }
  async function ready(){if(S.ok)return true;var ok=await check();if(!ok){openLg();xst.textContent='먼저 ERP에 로그인하세요 (위쪽 ERP 동그라미가 파란색이어야 합니다).';}return ok;}
  var mode=null,pay=null,rows=[];
  function okC(c){return c.status!=='계약실패'&&(c.status==='계약확정'||/품의승인|품의불필요/.test(c.approvalStatus||''));}
  // 창 위쪽 「현장: … · 오더 …」 글자 → 자료를 만들기 전에도 맞는 계약을 위로 올림
  function hint(){var t=((document.getElementById('erpDlgSite')||{}).textContent||'').trim(),m=t.match(/^현장:\s*(.*?)(?:\s*·\s*오더\s*(\S+))?$/);return m?{site:m[1].trim(),orderNo:m[2]||''}:{};}
  function score(c){var P=pay||hint(),w=P.wo,s=P.site||(w&&w.site)||'',o=P.orderNo||(w&&w.orderNo)||'',v=0,pn=c.projectNo||c.siteId||'';
    if(o&&pn&&(pn===o||o.indexOf(pn)===0))v+=100;
    if(o&&c.orderNo&&(c.orderNo===o||c.orderNo.indexOf(o)===0||o.indexOf(c.orderNo)===0))v+=100;
    var a=norm(c.siteName),b=norm(s);if(b&&a){if(a===b)v+=80;else if(a.indexOf(b)>=0||b.indexOf(a)>=0)v+=50;}return v;}
  function draw(){
    var nq=norm(xq.value),sh=rows.map(function(c){return {c:c,s:score(c)};}).filter(function(x){var c=x.c;
        return nq?[c.siteName,c.projectNo,c.siteId,c.orderNo,c.customerName,c.contractNo].some(function(t){return norm(t).indexOf(nq)>=0;}):x.s>0;})
      .sort(function(a,b){return b.s-a.s||String(b.c.contractDate||b.c.workOrderDate||b.c.updatedAt||'').localeCompare(String(a.c.contractDate||a.c.workOrderDate||a.c.updatedAt||''));}).slice(0,15);
    var h='';
    if(!sh.length)h='<div class="hint" style="padding:6px 0">'+(nq?'찾는 '+(mode==='new'?'계약':'작업지시')+'이 없습니다.':'업무도구 현장과 맞는 '+(mode==='new'?'계약':'작업지시')+'을 찾지 못했습니다. 위 칸에 현장명을 적어 찾으세요.')+'</div>';
    sh.forEach(function(x,i){var c=x.c;
      if(mode==='new'){var good=okC(c);
        h+='<div class="it"><div class="t"><b>'+esc(c.siteName||'')+'</b><small>'+esc([c.projectNo||c.siteId||'번호 없음',c.customerName,c.status,c.approvalStatus,c.dueDate?'납기 '+c.dueDate:''].filter(Boolean).join(' · '))+'</small></div>'+
          (good?'<button type="button" class="pri" data-i="'+rows.indexOf(c)+'">작업지시 작성</button>':'<small style="color:#b54708">견적 확정 전</small>')+'</div>';}
      else h+='<div class="it"><div class="t"><b>'+esc(c.orderNo||c.id)+' · '+esc(c.siteName||'')+'</b><small>'+esc([c.status,c.workOrderDate,c.customerName].filter(Boolean).join(' · '))+'</small></div><button type="button" class="pri" data-i="'+rows.indexOf(c)+'">파일 올리기</button></div>';});
    xlist.innerHTML=h;
  }
  function focusQ(){xl.hidden=false;try{xq.focus({preventScroll:true});}catch(e){xq.focus();}}
  var seq=0;
  async function loadList(m){
    var my=++seq;mode=m;rows=[];xl.hidden=false;xlist.innerHTML='<div class="hint">'+(m==='new'?'계약':'작업지시')+' 목록을 불러오는 중… (찾을 말은 지금 적어도 됩니다)</div>';
    try{var j=await E.get(m==='new'?'/api/sales/contracts?sort=latest':'/api/work-orders');if(my!==seq)return;
      rows=(m==='new'?(j.contracts||j.items||j.data):(j.orders||j.items||j.data))||(Array.isArray(j)?j:[]);draw();}
    catch(e){if(my===seq)xlist.innerHTML='<div style="color:#b42318">목록을 불러오지 못했습니다: '+esc(e.message||e)+'</div>';}
  }
  async function start(m){
    focusQ();
    if(!(await ready()))return;
    var p=await build(m==='new');if(!p)return;
    pay=p;if(mode!==m||!rows.length)await loadList(m);else draw();focusQ();
  }
  // [⇪ ERP로 보내기] 창을 열면 「현장명·프로젝트번호·오더번호로 찾기」 칸이 바로 켜지고 계약 목록을 불러옴
  up.addEventListener('click',function(){
    pay=null;xq.value='';xst.textContent='';
    focusQ();setTimeout(focusQ,0);setTimeout(focusQ,80);
    var go=function(){loadList('new');};
    if(S.ok)go();
    else{mode='new';rows=[];xlist.innerHTML='<div class="hint">ERP 연결을 확인하는 중…</div>';
      check().then(function(ok){if(ok)go();else xlist.innerHTML='<div class="hint">ERP에 로그인하면 계약을 찾을 수 있습니다. 위 [ERP 로그인]을 누르세요.</div>';});}
  });
  document.getElementById('erpXnew').onclick=function(){start('new');};
  document.getElementById('erpXup').onclick=function(){start('up');};
  xq.addEventListener('input',draw);
  xlist.addEventListener('click',async function(e){var b=e.target.closest&&e.target.closest('button[data-i]');if(!b)return;var c=rows[+b.getAttribute('data-i')];if(!c)return;
    if(!pay||(mode==='new'&&!pay.wo)){if(!(await ready()))return;b.disabled=true;var p=await build(mode==='new');b.disabled=false;if(!p)return;pay=p;}
    var code=hdcUp.toString();
    if(mode==='new'){
      var far=pay.site&&c.siteName&&score(c)<50;
      if(far&&!confirm('현장명이 다릅니다.\n업무도구: '+pay.site+'\nERP 계약: '+c.siteName+'\n\n이 계약으로 작업지시를 작성할까요?'))return;
      xst.textContent='ERP 작업지시 작성 창을 여는 중… ('+(c.siteName||c.contractNo)+')';
      E.openFill({contractNo:c.contractNo,pay:pay,code:code}).then(function(r){
        xst.textContent=r&&r.ok?'ERP 창에 작성 화면을 열었습니다 ('+(c.siteName||'')+').\n오른쪽 위 「업무도구 → ERP」 상자에서 칸을 확인하고 [ERP 칸에 채우기] → 추가 사유·검토자·공장을 고른 뒤 ERP [저장]을 누르세요.':('ERP 창을 열지 못했습니다: '+(r&&r.error||''));});
    }else{
      if(pay.orderNo&&c.orderNo&&c.orderNo.indexOf(pay.orderNo)!==0&&!confirm('오더번호가 다릅니다 ('+pay.orderNo+' / '+c.orderNo+'). 이 작업지시에 올릴까요?'))return;
      xst.textContent='ERP 작업지시 '+(c.orderNo||c.id)+' 를 여는 중…';
      E.openUpload({woId:c.id,pay:pay,code:code}).then(function(r){
        xst.textContent=r&&r.ok?'ERP 창에 작업지시 '+(c.orderNo||'')+' 를 열었어요.\n1) [수정]을 눌러 발주서 거래처를 「'+((pay.wo&&pay.wo.client)||'업무도구 거래처')+'」로 찾아 고릅니다 → 확인 후 ERP [저장]\n2) 오른쪽 위 상자에서 [선택한 파일 올리기]':('ERP 창을 열지 못했습니다: '+(r&&r.error||''));});
    }});

  // ── 보낼 자료 이름: 작업지시서·강판 소요량은 PDF (ERP 첨부) ──
  [].forEach.call(document.querySelectorAll('#erpDlgList label'),function(l){var i=l.querySelector('input');if(!i)return;var k=i.dataset.k,c=i.checked;
    if(k==='wo')l.innerHTML='<input type="checkbox" data-k="wo"'+(c?' checked':'')+'> 2 작업지시서 PDF <small>갑지·도면·발주서·제조·출고증 → ERP 「도면」</small>';
    else if(k==='calc')l.innerHTML='<input type="checkbox" data-k="calc"'+(c?' checked':'')+'> 3 강판 소요량 PDF <small>요약·입력내역·배치도 → ERP 「기타」</small>';
    else if(k==='qty')l.innerHTML='<input type="checkbox" data-k="qty"'+(c?' checked':'')+'> 1 물량산출서 엑셀 <small>→ ERP 「기타」</small>';});
  (function(){var h=[].filter.call(dlg.querySelectorAll('.in > .hint'),function(x){return /ERP 「첨부 문서」/.test(x.textContent);})[0];
    if(h)h.textContent='작업지시서 PDF는 ERP 첨부 「도면」(ERP 작업지시서 출력에 합쳐짐), 강판 소요량 PDF·물량산출서 엑셀은 「기타」로 붙습니다. ERP 창에서 바꿀 수 있습니다.';})();
  function headOf(d){return '<!doctype html><html lang="ko"><head><meta charset="utf-8">'+[].map.call(d.querySelectorAll('link[rel=stylesheet],style'),function(x){return x.outerHTML;}).join('')+'</head>';}
  function b64blob(b,t){var s=atob(b),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new Blob([u],{type:t});}
  // 탭의 인쇄 화면 그대로 → 프로그램이 PDF로 (글자 그대로, 인터넷 도구 필요 없음)
  window.HDC_pdfOf=async function(k){
    var f=document.getElementById('f-'+k),w=f&&f.dataset.ready?f.contentWindow:null;if(!w)return {err:'탭이 아직 준비되지 않았습니다'};
    var d=w.document,html,name;
    try{
      if(k==='wo'){var o=w.HDC_printData?w.HDC_printData():null;
        if(!o)return {err:'현장명이 비어 있어 만들 수 없습니다 (2번 탭 현장명 입력)'};
        name=o.name;html=headOf(d)+'<body><div id="printRoot">'+o.html+'</div></body></html>';}
      else{w.eval('compute();buildReport();');name=w.eval('baseName()');var cs=w.eval('cur.name||""'),ws='';try{var fw=document.getElementById('f-wo').contentWindow;ws=(fw.HDC_getWoErp()||{}).site||'';}catch(e){}
        if(cs&&ws&&norm(cs)!==norm(ws)&&!confirm('강판 소요량의 현장명이 작업지시서와 다릅니다.\n강판 소요량: '+cs+'\n작업지시서: '+ws+'\n\n그래도 강판 소요량 PDF를 넣을까요?')){d.getElementById('rpt').innerHTML='';return {err:'현장명이 달라 넣지 않았습니다 ('+cs+')'};}d.body.classList.add('prt');
        try{html='<!doctype html>'+d.documentElement.outerHTML;}finally{d.body.classList.remove('prt');var rp=d.getElementById('rpt');if(rp)rp.innerHTML='';}}
    }catch(e){return {err:e.message||String(e)};}
    var r=await E.pdf(html);if(!r||!r.ok)return {err:(r&&r.error)||'PDF를 만들지 못했습니다'};
    return {name:String(name||k).replace(/[\\/:*?"<>|]/g,'_')+'.pdf',blob:b64blob(r.b64,'application/pdf'),cat:k==='wo'?'도면':'기타'};
  };

  // ── 현장명 입력 → ERP 작업지시 현장명 찾기 → 고르면 현장명 + 오더번호 ──
  var WO={list:null,at:0,p:null};
  function loadWo(force){
    if(!S.ok)return Promise.resolve(null);
    if(!force&&WO.list&&Date.now()-WO.at<60000)return Promise.resolve(WO.list);
    if(WO.p)return WO.p;
    WO.p=E.get('/api/work-orders').then(function(j){WO.list=(j&&(j.orders||j.items||j.data))||(Array.isArray(j)?j:[]);WO.at=Date.now();return WO.list;},function(){return WO.list;}).then(function(v){WO.p=null;return v;});
    return WO.p;
  }
  function setV(el,v){el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}
  function setOrder(no){var f=document.getElementById('f-wo'),d=f&&f.dataset.ready?f.contentDocument:null,el=d&&d.getElementById('orderNo');
    if(el&&no&&el.value!==no)setV(el,no);}
  function siteSearch(f,id,after){
    var d=f.contentDocument,inp=d&&d.getElementById(id);if(!inp||inp.dataset.erpS)return;inp.dataset.erpS='1';
    var st=d.createElement('style');st.textContent='.erpss{position:absolute;z-index:2147483000;background:#fff;color:#191f28;border:1px solid #c9d2db;border-radius:12px;box-shadow:0 10px 28px rgba(0,0,0,.18);max-height:340px;overflow:auto;font:13px/1.45 "Noto Sans KR","Malgun Gothic",sans-serif;padding:4px;box-sizing:border-box}'+
      '.erpss>div{padding:7px 10px;border-radius:8px;cursor:pointer}.erpss>div.on,.erpss>div:hover{background:#eef5ff}.erpss b{display:block;font-weight:700}.erpss small{color:#6b7684}.erpss>div.h{cursor:default;color:#3182f6;font-size:12px;font-weight:600}.erpss>div.h:hover{background:none}.erpss>div.h.no{color:#6b7684;font-weight:400}';
    d.head.appendChild(st);
    var box=d.createElement('div');box.className='erpss';box.hidden=true;d.body.appendChild(box);
    var items=[],sel=-1,quiet=false,last='';
    function pos(){var r=inp.getBoundingClientRect(),v=d.defaultView;box.style.left=(r.left+v.scrollX)+'px';box.style.top=(r.bottom+v.scrollY+4)+'px';box.style.width=Math.max(r.width,380)+'px';}
    function hide(){box.hidden=true;sel=-1;}
    function draw(head,no){box.innerHTML='<div class="h'+(no?' no':'')+'">'+esc(head)+'</div>'+items.map(function(o,i){return '<div data-i="'+i+'"'+(i===sel?' class="on"':'')+'><b>'+esc(o.siteName||'')+'</b><small>'+esc([o.orderNo,o.status,o.workOrderDate||o.constructionDate||'',o.customerName].filter(Boolean).join(' · '))+'</small></div>';}).join('');pos();box.hidden=false;}
    async function update(){
      var raw=inp.value,q=norm(raw);if(!q){hide();return;}
      if(!S.ok){items=[];draw('ERP에 연결되면 ERP 작업지시의 현장명을 찾아 줍니다 (위쪽 ERP 동그라미)',true);return;}
      var L=(await loadWo(false))||[];if(inp.value!==raw)return;
      var seen={};items=L.filter(function(o){return o&&(norm(o.siteName).indexOf(q)>=0||norm(o.orderNo).indexOf(q)>=0);})
        .sort(function(a,b){var x=norm(a.siteName)===q?1:0,y=norm(b.siteName)===q?1:0;return y-x||String(b.workOrderDate||b.updatedAt||b.createdAt||'').localeCompare(String(a.workOrderDate||a.updatedAt||a.createdAt||''));})
        .filter(function(o){var k=(o.siteName||'')+'|'+(o.orderNo||'');if(seen[k])return false;seen[k]=1;return true;}).slice(0,12);
      if(sel>=items.length)sel=-1;
      if(!items.length){draw('ERP 작업지시에 「'+raw.trim()+'」 현장이 없습니다',true);return;}
      draw('ERP 작업지시 현장 — 고르면 현장명과 오더번호를 넣습니다');
    }
    function pick(o){if(!o)return;hide();quiet=true;setV(inp,o.siteName||'');quiet=false;after(o);
      ioMsg('ERP 작업지시 '+(o.orderNo||'')+' · '+(o.siteName||'')+' — 현장명'+(o.orderNo?'·오더번호':'')+'를 넣었습니다.');}
    inp.addEventListener('input',function(){if(quiet)return;sel=-1;update();});
    inp.addEventListener('focus',function(){if(inp.value.trim()&&S.ok)loadWo(false);});
    inp.addEventListener('blur',function(){setTimeout(hide,180);});
    inp.addEventListener('keydown',function(e){if(box.hidden||!items.length)return;
      if(e.key==='ArrowDown'){sel=Math.min(items.length-1,sel+1);e.preventDefault();draw('ERP 작업지시 현장 — 고르면 현장명과 오더번호를 넣습니다');}
      else if(e.key==='ArrowUp'){sel=Math.max(0,sel-1);e.preventDefault();draw('ERP 작업지시 현장 — 고르면 현장명과 오더번호를 넣습니다');}
      else if(e.key==='Enter'&&sel>=0){e.preventDefault();pick(items[sel]);}
      else if(e.key==='Escape')hide();});
    box.addEventListener('mousedown',function(e){var t=e.target.closest&&e.target.closest('[data-i]');if(t){e.preventDefault();pick(items[+t.getAttribute('data-i')]);}});
    d.defaultView.addEventListener('scroll',function(){if(!box.hidden)pos();},true);
  }
  function attachSearch(){
    var fw=document.getElementById('f-wo'),fq=document.getElementById('f-qty');
    try{if(fw&&fw.dataset.ready)siteSearch(fw,'site',function(o){setOrder(o.orderNo);});}catch(e){}
    try{if(fq&&fq.dataset.ready)siteSearch(fq,'mbqSite',function(o){try{if(window.HDC_qtySite)window.HDC_qtySite();}catch(e){}setTimeout(function(){setOrder(o.orderNo);},50);});}catch(e){}
  }
  setInterval(attachSearch,1500);attachSearch();
  // 처음, 창으로 돌아올 때, 5분마다 연결 확인
  check();window.addEventListener('focus',function(){if(!S.busy)check();});setInterval(function(){if(!S.busy)check();},5*60e3);
})();
