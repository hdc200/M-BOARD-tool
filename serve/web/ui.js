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
      '<span style="flex:1">프로그램 '+VER+' · 큐비클 방식 (뒤에서 켜져 있음)</span><button type="button" id="mbQuit">프로그램 끄기</button></div>');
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
})();
