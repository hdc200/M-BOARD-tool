/* 큐비클 방식: 프로그램(127.0.0.1)에 ERP 일을 부탁 — Electron 판 window.MBERP 와 같은 모양 */
(function(){
  var T='__MB_TOKEN__';
  function call(fn,args){
    return fetch('/mb/'+fn,{method:'POST',keepalive:fn==='usage',headers:{'Content-Type':'application/json','X-MB-Token':T},body:JSON.stringify({args:args||[]})})
      .catch(function(){throw new Error('엠보드 업무도구 프로그램이 꺼져 있습니다. 바탕화면 아이콘으로 다시 켜세요.');})
      .then(function(r){
        if(r.status===419){setTimeout(function(){location.reload();},300);throw new Error('프로그램이 다시 켜져서 화면을 새로고칩니다.');}
        if(!r.ok)throw new Error('프로그램 오류 ('+r.status+')');
        return r.json();})
      .then(function(j){if(!j.ok)throw new Error(j.err||'요청에 실패했습니다');return j.v;});
  }
  window.MBERP={
    status:function(){return call('status');},
    login:function(e,p,r){return call('login',[e,p,!!r]);},
    logout:function(){return call('logout');},
    webLogin:function(){return call('webLogin');},
    get:function(p){return call('get',[p]);},
    cal:function(m,p,b){return call('cal',b===undefined?[m,p]:[m,p,b]);},
    openFill:function(o){return call('openFill',[o]);},
    openUpload:function(o){return call('openUpload',[o]);},
    open:function(p){return call('open',[p]);},
    pdf:function(h){return call('pdf',[h]);}
  };
  window.__MB_CALL=call;
})();
