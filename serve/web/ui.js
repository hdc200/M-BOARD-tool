/* 큐비클 방식: 끄기 버튼 · ERP 링크는 ERP 전용 창 · 예전 자료 옮기기 · 처음 로그인 창 */
(function(){
  var call=window.__MB_CALL,ERP='__MB_ERP__',VER='__MB_VERSION__';if(!call)return;
  document.title='엠보드 업무도구';
  /* 1. 예전 프로그램(Electron) 자료 옮기기: 처음 한 번 */
  try{if(!localStorage.getItem('mb-serve-migrated')){
    call('migrate').then(function(r){
      if(!r||!r.ok)return;   /* 실패하면 다음에 다시 */
      var n=0,it=r.items||{};
      Object.keys(it).forEach(function(k){if(localStorage.getItem(k)===null){try{localStorage.setItem(k,it[k]);n++;}catch(e){}}});
      localStorage.setItem('mb-serve-migrated',new Date().toISOString()+' '+n);
      if(n>0)location.reload();
    }).catch(function(){});
  }}catch(e){}
  /* 2. ERP 주소 링크·새 창은 ERP 전용 크롬 창으로 (프로그램 로그인 그대로) */
  function erpPath(u){try{var x=new URL(u,location.href);if(x.origin===new URL(ERP).origin)return x.pathname+x.search+x.hash;}catch(e){}return null;}
  function patch(w){
    if(!w||w.__mbP)return;try{w.__mbP=1;}catch(e){return;}
    var o=w.open;
    w.open=function(u){var p=u&&erpPath(String(u));if(p){window.MBERP.open(p);return null;}return o.apply(w,arguments);};
    w.document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;var p=erpPath(a.href);if(p){e.preventDefault();window.MBERP.open(p);}},true);
  }
  patch(window);
  setInterval(function(){[].forEach.call(document.querySelectorAll('iframe'),function(f){try{if(f.contentWindow&&f.contentDocument&&f.contentDocument.readyState!=='loading')patch(f.contentWindow);}catch(e){}});},800);
  /* 3. 문구 + [프로그램 끄기] */
  function fix(){
    var x=document.querySelector('#erpX .hint');if(x)x.innerHTML='아래에서 보낼 자료를 고른 뒤 누르세요. <b>ERP 전용 크롬 창</b>이 열리고 업무도구 자료로 칸과 첨부를 채웁니다. <b>저장은 ERP 창에서 직접 [저장]</b>.';
    var lg=document.querySelector('#erpLg .in');if(!lg||document.getElementById('mbQuit'))return!!lg;
    var w=document.getElementById('erpLgW');if(w)w.title='ERP 로그인 화면을 ERP 전용 크롬 창에서 열어 직접 로그인 (로그인되면 저절로 닫힘)';
    lg.insertAdjacentHTML('beforeend','<div style="margin-top:14px;padding-top:10px;border-top:1px solid #d3d9de;display:flex;gap:8px;align-items:center;font-size:12.5px;color:#5f6b73">'+
      '<span style="flex:1">프로그램 '+VER+' · 큐비클 방식 (뒤에서 켜져 있음)</span><button type="button" id="mbUpd">업데이트 확인</button><button type="button" id="mbQuit">프로그램 끄기</button></div>');
    document.getElementById('mbUpd').onclick=function(){updCheck(true);};
    document.getElementById('mbQuit').onclick=function(){
      if(!confirm('엠보드 업무도구 프로그램을 끌까요?\n다시 쓰려면 바탕화면 아이콘을 누르세요.'))return;
      call('quit').then(function(){document.body.innerHTML='<div style="font:16px sans-serif;padding:60px;text-align:center;color:#333">엠보드 업무도구 프로그램을 껐습니다.<br><br>이 탭은 닫아도 됩니다. 다시 쓰려면 바탕화면 「엠보드 업무도구」를 누르세요.</div>';});
    };
    return true;
  }
  var tries=0,iv=setInterval(function(){if(fix()||++tries>40)clearInterval(iv);},250);
  /* 4. 계정이 없으면(또는 RESET 뒤) 처음 화면에서 로그인 창 */
  var want=/[?&]login=1/.test(location.search);
  if(want)try{history.replaceState(null,'',location.pathname+location.hash);}catch(e){}
  var asked=false;try{asked=!!sessionStorage.getItem('mb-login-asked');}catch(e){}
  if(want||!asked)window.MBERP.status().then(function(s){
    try{sessionStorage.setItem('mb-login-asked','1');}catch(e){}
    if(want||(!s.ok&&!s.saved)){var d=document.getElementById('erpDot');if(d)d.click();}
  }).catch(function(){});
  /* 5. 프로그램 자동 업데이트: 새 판이 있으면 팝업 → [지금 업데이트] (큐비클 프로그램과 같은 방식) */
  var SKIP='mb-update-skip';
  function css(){if(document.getElementById('mbuCss'))return;var st=document.createElement('style');st.id='mbuCss';
    st.textContent='.mbu-bg{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:2147483646;display:flex;align-items:center;justify-content:center;font-family:"Pretendard Variable","Malgun Gothic",sans-serif}'+
    '.mbu{background:#fff;border-radius:20px;width:min(420px,92vw);padding:24px;box-shadow:0 12px 32px rgba(2,32,71,.12);color:#191f28}'+
    '.mbu h3{margin:0 0 8px;font-size:18px;line-height:1.45}.mbu p{margin:4px 0;color:#4e5968;font-size:15px;line-height:1.5;white-space:pre-line}'+
    '.mbu .bar{height:8px;background:#e5e8eb;border-radius:999px;overflow:hidden;margin:16px 0 6px}.mbu .bar i{display:block;height:100%;width:0;background:#3182f6;transition:width .2s}'+
    '.mbu .st{font-size:13px;color:#6b7684}.mbu .btns{display:flex;gap:8px;margin-top:20px}'+
    '.mbu button{flex:1;height:48px;font:inherit;font-size:17px;font-weight:700;border-radius:14px;cursor:pointer;border:0;background:#f2f4f6;color:#333d4b}'+
    '.mbu button.go{background:#3182f6;color:#fff}.mbu button:disabled{opacity:.3}.mbu .err{color:#f04452}';document.head.appendChild(st);}
  function modal(html){css();var bg=document.createElement('div');bg.className='mbu-bg';bg.innerHTML='<div class="mbu" role="dialog" aria-modal="true">'+html+'</div>';document.body.appendChild(bg);return bg;}
  function esc(t){return String(t==null?'':t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function info(title,msg,bad){if(document.querySelector('.mbu-bg'))return;var bg=modal('<h3>'+esc(title)+'</h3><p'+(bad?' class="err"':'')+'>'+esc(msg)+'</p><div class="btns"><button class="go">확인</button></div>');
    var b=bg.querySelector('button');b.onclick=function(){bg.remove();};b.focus();}
  function show(v){
    if(document.querySelector('.mbu-bg'))return;
    var bg=modal('<h3>새 버전 '+esc(v.latest)+'이(가) 나왔어요</h3>'+(v.notes?'<p>'+esc(v.notes)+'</p>':'')+
      '<p>지금 버전: '+esc(v.current)+'\n[지금 업데이트]를 누르면 새 버전을 받아 저절로 다시 켜져요. 쓰던 내용은 그대로예요.</p>'+
      '<div class="bar" hidden><i></i></div><div class="st"></div><div class="btns"><button class="later">나중에</button><button class="go">지금 업데이트</button></div>');
    var go=bg.querySelector('.go'),later=bg.querySelector('.later'),bar=bg.querySelector('.bar'),st=bg.querySelector('.st');
    later.onclick=function(){try{localStorage.setItem(SKIP,v.latest);}catch(e){}bg.remove();};
    go.onclick=function(){go.disabled=later.disabled=true;bar.hidden=false;st.textContent='새 버전을 받는 중…';
      call('updApply').then(function(r){if(!r||!r.ok)throw new Error(r&&r.error||'업데이트하지 못했어요');poll();})
        .catch(function(e){st.className='st err';st.textContent=e.message;go.disabled=later.disabled=false;});};
    function poll(){call('updStatus').then(function(s){
        if(s.total)bar.firstChild.style.width=Math.min(100,Math.round(s.got*100/s.total))+'%';
        if(s.state==='err'){st.className='st err';st.textContent=s.msg+' 잠시 후 다시 해 주세요.';go.disabled=later.disabled=false;return;}
        if(s.state==='done'||s.state==='swap'){bar.firstChild.style.width='100%';st.textContent='새 버전으로 다시 켜는 중… 잠시만 기다려 주세요.';return waitNew();}
        st.textContent='새 버전을 받는 중… '+(s.total?Math.round(s.got*100/s.total)+'%':'');setTimeout(poll,400);
      }).catch(function(){waitNew();});}
    function waitNew(){var n=0;(function t(){fetch('/mb/ping',{cache:'no-store'}).then(function(r){return r.text();}).then(function(x){
        if(x.indexOf(VER)<0&&/^mboard /.test(x)){location.reload();return;}if(++n<90)setTimeout(t,1000);})
      .catch(function(){if(++n<90)setTimeout(t,1000);});})();}
    go.focus();
  }
  function updCheck(force){
    call('updCheck',[!!force]).then(function(v){
      if(!v)return;
      if(!v.newer){if(force){if(v.error)info('업데이트를 확인하지 못했어요',v.error,true);else info('최신 버전이에요','지금 버전 '+v.current+'이(가) 가장 새 버전이에요.');}return;}
      var sk='';try{sk=localStorage.getItem(SKIP)||'';}catch(e){}
      if(!force&&sk===v.latest)return;show(v);
    }).catch(function(e){if(force)info('업데이트를 확인하지 못했어요',e.message,true);});
  }
  window.MB_checkUpdate=updCheck;
  setTimeout(function(){updCheck(false);},3000);
  setInterval(function(){if(!document.hidden)updCheck(false);},6*3600*1000);
  /* 6. 사용로그 (V.1-6~): 어떤 메뉴를 열고 얼마나 썼는지 + 주요 버튼 → 프로그램 → 구글 시트 '엠보드_사용로그'
     쓴 시간 = 그 탭이 보이는 동안만 셈. 기록이 안 돼도 화면은 그대로 */
  (function(){
    var MENU={qty:'물량산출서',wo:'작업지시서',calc:'강판 소요량',sched:'일정관리',manual:'사용 설명서'};
    function send(menu,action,detail,min){try{call('usage',[menu,action,detail||'',min==null?'':min]).catch(function(){});}catch(e){}}
    function curTab(){var b=document.querySelector('.tab[aria-selected="true"]');var k=b&&b.dataset.k;return MENU[k]?k:'';}
    var open='',ms=0,since=0,t0=Date.now(),vis=0,visSince=document.visibilityState==='visible'?Date.now():0;
    function tick(){if(open&&since){ms+=Date.now()-since;since=document.visibilityState==='visible'?Date.now():0;}}
    function close(){if(!open)return;tick();send(MENU[open],'닫기','',Math.round(ms/6000)/10);open='';ms=0;since=0;}
    function watch(){var t=curTab();if(t===open)return;close();
      if(t){open=t;ms=0;since=document.visibilityState==='visible'?Date.now():0;send(MENU[t],'열기');}}
    send('프로그램','화면 열기',VER);
    setTimeout(watch,500);setInterval(watch,1000);
    document.addEventListener('visibilitychange',function(){
      if(document.visibilityState==='visible'){visSince=Date.now();if(open)since=Date.now();}
      else{if(visSince){vis+=Date.now()-visSince;visSince=0;}tick();}});
    var ended=false;
    window.addEventListener('pagehide',function(){if(ended)return;ended=true;close();if(visSince){vis+=Date.now()-visSince;visSince=0;}send('프로그램','화면 닫기','',Math.round(vis/6000)/10);});
    /* 주요 동작: 엑셀·PDF·ERP·저장·불러오기·내보내기·인쇄·복사 같은 버튼 */
    var MAIN=/PDF|엑셀|ERP|저장|불러오|내보내|가져오|등록|인쇄|복사|채우기|올리기|보내|받기|다운|양식|적용|새로 작성|초기화|일정 추가|출력/;
    function txtOf(b){return (b.textContent||b.getAttribute('title')||b.getAttribute('aria-label')||'').replace(/\s+/g,' ').replace(/^[^0-9A-Za-z가-힣]+/,'').trim().slice(0,40);}
    function hook(doc){
      if(!doc||doc.__mbU)return;try{doc.__mbU=1;}catch(e){return;}
      doc.addEventListener('click',function(ev){
        var t=curTab();if(!t)return;
        var b=ev.target&&ev.target.closest&&ev.target.closest('button, a[download], label.btn, label.pbtn, input[type=button], input[type=submit]');
        if(!b||b.disabled||b.closest('.tabs, #erpLg, .mbu-bg, #upd'))return;
        if(b.tagName==='LABEL'&&b.querySelector('input[type=file]'))return;   /* 파일 고르기는 아래 change에서 */
        var x=b.tagName==='INPUT'?(b.value||'').trim().slice(0,40):txtOf(b);
        if(x&&MAIN.test(x))send(MENU[t],x);
      },true);
      doc.addEventListener('change',function(ev){
        var t=curTab(),i=ev.target;if(!t||!i||i.type!=='file'||!i.files||!i.files.length)return;
        var lb=i.closest&&i.closest('label');var x=(lb&&txtOf(lb))||i.getAttribute('title')||'';
        send(MENU[t],'파일 불러오기'+(x?' · '+x.slice(0,30):''),i.files[0]&&i.files[0].name);
      },true);
      doc.addEventListener('drop',function(ev){var t=curTab();if(t&&ev.dataTransfer&&ev.dataTransfer.files&&ev.dataTransfer.files.length)send(MENU[t],'파일 불러오기 · 끌어다 놓기',ev.dataTransfer.files[0].name);},true);
    }
    hook(document);
    setInterval(function(){[].forEach.call(document.querySelectorAll('.panes iframe'),function(f){try{var d=f.contentDocument;if(d&&d.readyState!=='loading'&&d.body)hook(d);}catch(e){}});},800);
  })();
})();
