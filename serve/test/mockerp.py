import json,sys,uuid
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
SESS=set();EV={};REP=[];N=[0]
USER=('test@hdc.kr','pw1234')
class H(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def ok(self):
        c=self.headers.get('Cookie','')
        return any(p.strip().startswith('sid=') and p.strip()[4:] in SESS for p in c.split(';'))
    def send(self,code,obj=None,html=None,hdr=()):
        b=(html if html is not None else json.dumps(obj if obj is not None else {},ensure_ascii=False)).encode()
        self.send_response(code)
        self.send_header('Content-Type','text/html; charset=utf-8' if html is not None else 'application/json')
        for k,v in hdr:self.send_header(k,v)
        self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
    def body(self):
        n=int(self.headers.get('Content-Length') or 0);t=self.rfile.read(n)
        try:return json.loads(t)
        except:return None
    def do_GET(self):
        p=self.path
        if p.startswith('/api/test/report'):return self.send(200,REP)
        if p.startswith('/api/admin/access/me'):
            return self.send(200,{'access':{'name':'임효','jobTitleName':'대리','email':USER[0],'departmentName':'엠보드'}}) if self.ok() else self.send(401,{'message':'unauth'})
        if p.startswith('/api/'):
            if not self.ok():return self.send(401,{'message':'unauth'})
            if p.startswith('/api/stock/warehouses'):
                W=[{'id':'wh-hdc-gj','name':'현대큐비클 광주 창고','corp':'co-hdc'},{'id':'wh-hdc-tns','name':'현대큐비클 이천 창고','corp':'co-hdc'},
                   {'id':'wh-hds-gj','name':'현대시스텍 광주 창고','corp':'co-hds'},{'id':'wh-hds-tns','name':'현대시스텍 이천창고','corp':'co-hds'},
                   {'id':'wh-mct-gj','name':'엠씨티 광주 창고','corp':'co-mct'},{'id':'wh-ton-gj','name':'톤우드 광주 창고','corp':'co-ton'}]
                import urllib.parse as up
                c=up.parse_qs(up.urlparse(p).query).get('corpId')
                return self.send(200,{'warehouses':[w for w in W if not c or w['corp']==c[0]]})
            if p.startswith('/api/work-orders'):return self.send(200,{'items':[{'id':'wo-1','siteName':'마포 도잠','orderNo':'HDC-26-B-1'}]})
            if p.startswith('/api/groupware/calendar-events'):return self.send(200,{'events':list(EV.values())})
            return self.send(404,{'message':'nf'})
        if p.startswith('/login'):
            return self.send(200,html='<html><body><h1>ERP 로그인</h1><input id=e><input id=p type=password><button id=go onclick="fetch(\'/api/auth/sign-in/email\',{method:\'POST\',headers:{\'Content-Type\':\'application/json\'},body:JSON.stringify({email:e.value,password:p.value})}).then(r=>{if(r.ok)location=\'/\'})">로그인</button></body></html>')
        if not self.ok():return self.send(302,html='',hdr=[('Location','/login')])
        if p.startswith('/work-orders?tab=new'):
            return self.send(200,html='<html><body><p>작업지시 목록 화면 '+'.'*60+'</p><script>setTimeout(function(){document.body.insertAdjacentHTML("beforeend","<div style=\\"position:fixed;top:0;background:#fff\\"><div>현장 · 거래처</div><div><div>현장명</div><input id=siteI value=\\"마포 도잠\\"></div><div><div>거래처담당</div><input id=contI value=\\"김계약 과장\\"></div><div><div>특이사항</div><textarea></textarea></div><input type=file><button>저장</button></div>")},1500)</script></body></html>')
        if p.startswith('/wh-test'):
            return self.send(200,html="<html><body>wh<script>setTimeout(function(){fetch('/api/stock/warehouses?corpId=co-hdc').then(r=>r.json()).then(j=>fetch('/api/test/report',{method:'POST',body:JSON.stringify({wh:j.warehouses.map(w=>w.name)})}))},1500)</script></body></html>")
        if p.startswith('/work-orders/wo-'):
            return self.send(200,html='<html><body><h1>작업지시 상세 wo-1</h1><p>'+'내용 '*40+'</p></body></html>')
        return self.send(200,html='<html><body><h1>ERP 홈</h1></body></html>')
    def do_POST(self):
        p=self.path;b=self.body()
        if p=='/api/auth/sign-in/email':
            if self.headers.get('Origin') not in ('http://127.0.0.1:8899',None) : return self.send(403,{'message':'bad origin'})
            if b and b.get('email')==USER[0] and b.get('password')==USER[1]:
                s=uuid.uuid4().hex;SESS.add(s);return self.send(200,{'ok':True},hdr=[('Set-Cookie','sid=%s; Path=/; HttpOnly'%s)])
            return self.send(401,{'message':'Invalid email or password'})
        if p=='/api/auth/sign-out':
            SESS.clear();return self.send(200,{})
        if p=='/api/test/report':REP.append(b);return self.send(200,{})
        if not self.ok():return self.send(401,{'message':'unauth'})
        if p=='/api/groupware/calendar-events':
            N[0]+=1;e=dict(b,id='ev%d'%N[0],source='MANUAL');EV[e['id']]=e;return self.send(201,e)
        self.send(404,{})
    def do_PATCH(self):
        if not self.ok():return self.send(401,{})
        i=self.path.rsplit('/',1)[1];b=self.body()
        if i not in EV:return self.send(404,{'message':'없음'})
        EV[i].update(b);self.send(200,EV[i])
    def do_DELETE(self):
        if not self.ok():return self.send(401,{})
        i=self.path.rsplit('/',1)[1];EV.pop(i,None);self.send(200,{'ok':True})
ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()
