import json,os,re,subprocess,time,threading,urllib.request,shutil,base64,sys
import websocket
T='/home/claude/mbtest/run';shutil.rmtree(T,ignore_errors=True);os.makedirs(T+'/큐비클프로그램')
json.dump({'email':'test@hdc.kr','password':'pw1234'},open(T+'/큐비클프로그램/erp-account.json','w'))
subprocess.run(['/home/claude/mbtest/mkldb.bin',T+'/oldldb'],check=True)
D=T+'/엠보드프로그램';os.makedirs(D)
PORT='17999';B='http://127.0.0.1:'+PORT
env=dict(os.environ,MB_DIR=D,MB_ERP_BASE='http://127.0.0.1:8899',MB_NO_BROWSER='1',MB_CHROME_ARGS='--headless=new --no-sandbox',
  MB_CUBICLE_ACCT=T+'/큐비클프로그램/erp-account.json',MB_OLD_LEVELDB=T+'/oldldb',MB_PORT=PORT)
mock=subprocess.Popen(['python3','mockerp.py','8899'])
srv=subprocess.Popen(['/home/claude/mbtest/mboard','serve'],env=env)
time.sleep(1.2)
R=[]
def ck(name,cond,info=''):
    R.append((name,bool(cond)));print(('PASS ' if cond else 'FAIL ')+name,info if not cond else '')
def get(p,h=None):
    rq=urllib.request.Request(B+p,headers=h or {});
    try:
        r=urllib.request.urlopen(rq,timeout=60);return r.status,r.read().decode()
    except urllib.error.HTTPError as e:return e.code,e.read().decode()
html=get('/')[1]
tok=re.search(r"var T='([0-9a-f]+)'",html).group(1)
ck('화면 html + shim + ui',"window.MBERP=" in html and '프로그램 끄기' in html and 'V.1-3' in html)
def mb(fn,*args,token=None):
    rq=urllib.request.Request(B+'/mb/'+fn,data=json.dumps({'args':list(args)}).encode(),headers={'Content-Type':'application/json','X-MB-Token':token or tok})
    try:
        r=urllib.request.urlopen(rq,timeout=120);return json.loads(r.read())
    except urllib.error.HTTPError as e:return {'http':e.code}
ck('version.json 없음(업데이트 안 씀)',get('/version.json')[0]==404)
ck('Host 검사',get('/',{'Host':'evil.com:'+PORT})[0]==403)
ck('토큰 틀리면 419',mb('status',token='bad').get('http')==419)
s=mb('status')['v'];ck('큐비클 계정 자동 연결',s['ok'] and s['name']=='임효 대리' and s['saved'],s)
m=mb('migrate')['v'];ck('예전 자료 옮기기',m['ok'] and m['items'].get('mboard-site')=='마포 도잠' and 'mb_app_latest' not in m['items'] and len(m['items'])==2,m)
w=mb('get','/api/work-orders');ck('작업지시 목록',w['ok'] and w['v']['items'][0]['siteName']=='마포 도잠',w)
ck('금지 주소',not mb('get','https://evil/x')['ok'])
c=mb('cal','POST','/api/groupware/calendar-events',{'title':'현장 실측','startDate':'2026-12-11'});eid=c['v']['id']
ck('일정 등록',c['ok'])
ck('일정 수정',mb('cal','PATCH','/api/groupware/calendar-events/'+eid,{'title':'바뀜'})['v']['title']=='바뀜')
ck('일정 목록',len(mb('cal','GET','/api/groupware/calendar-events?from=2026-12-01&to=2026-12-31')['v']['events'])==1)
ck('일정 금지 요청',not mb('cal','POST','/api/groupware/calendar-events/x',{})['ok'] and not mb('cal','GET','/api/admin/x')['ok'])
ck('일정 삭제',mb('cal','DELETE','/api/groupware/calendar-events/'+eid)['ok'])
t0=time.time();p=mb('pdf','<html><head><title>x</title></head><body><h1>작업지시서 마포 도잠</h1><script>document.body.innerHTML="SCRIPT_RAN"</script></body></html>')['v']
pdf=base64.b64decode(p.get('b64',''))
ck('PDF A4',p['ok'] and pdf[:4]==b'%PDF' and b'595' in pdf,p.get('error'))
open(T+'/t.pdf','wb').write(pdf)
txt=subprocess.run(['pdftotext',T+'/t.pdf','-'],capture_output=True,text=True).stdout
ck('PDF 스크립트 꺼짐',('마포' in txt) and 'SCRIPT_RAN' not in txt,txt[:80])
code="function(){fetch('/api/test/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({where:location.pathname+location.search,pay:window.__HDC_PAY,modal:!!document.querySelector('input[type=file]')})})}"
f=mb('openFill',{'contractNo':'CT-26-001','code':code,'pay':{'site':'마포 도잠','memo':'특이사항 4줄','file':'A'*200000}})['v']
time.sleep(1);rep=json.loads(get('/api/test/report'.replace('/api','/api'))[1]) if False else None
rep=json.loads(urllib.request.urlopen('http://127.0.0.1:8899/api/test/report').read())
ck('작업지시 작성 창 채우기',f['ok'] and rep and rep[-1]['modal'] and rep[-1]['pay']['site']=='마포 도잠' and len(rep[-1]['pay']['file'])==200000 and 'contract=CT-26-001' in rep[-1]['where'],(f,rep and rep[-1].get('where')))
u=mb('openUpload',{'woId':'wo-1','code':code,'pay':{'n':1}})['v'];time.sleep(1)
rep=json.loads(urllib.request.urlopen('http://127.0.0.1:8899/api/test/report').read())
ck('기존 작업지시 첨부',u['ok'] and rep[-1]['where']=='/work-orders/wo-1',u)
ck('잘못된 woId 거절',not mb('openUpload',{'woId':'../x','code':code})['v']['ok'])
ck('ERP 열기',mb('open','/work-orders')['v']['ok'])
mb('open','/wh-test');time.sleep(5)
rep=json.loads(urllib.request.urlopen('http://127.0.0.1:8899/api/test/report').read())
ck('입고창고 ERP 전체 6곳',rep[-1].get('wh') and len(rep[-1]['wh'])==6,rep[-1])
port,path=open(D+'/erp-chrome/DevToolsActivePort').read().split()[:2]
bw=websocket.create_connection('ws://127.0.0.1:%s%s'%(port,path),suppress_origin=True)
bw.send(json.dumps({'id':1,'method':'Target.createTarget','params':{'url':'http://127.0.0.1:8899/wh-test?new=1'}}));bw.recv();bw.close();time.sleep(5)
rep=json.loads(urllib.request.urlopen('http://127.0.0.1:8899/api/test/report').read())
ck('사람이 새로 연 ERP 탭도 6곳',len(rep[-1].get('wh',[]))==6 and len(rep)>=4,rep[-1])
# 로그아웃 → 큐비클 계정 안 씀
s=mb('logout')['v'];ck('로그아웃 후 큐비클 계정 안 씀',not s['ok'] and not s['saved'],s)
ck('잘못된 비밀번호',mb('login','test@hdc.kr','nope',True)['v']['error']=='이메일 또는 비밀번호가 맞지 않습니다.')
s=mb('login','test@hdc.kr','pw1234',True)['v'];ck('로그인+저장',s['ok'] and s['saved'] and os.path.exists(D+'/erp-account.dat') and not os.path.exists(D+'/erp-account.off'),s)
# ERP 화면에서 로그인: 프로그램 쿠키 비우고(로그아웃) webLogin, 그 창에서 직접 입력
mb('logout')
res={}
th=threading.Thread(target=lambda:res.update(mb('webLogin')));th.start();time.sleep(3)
port,path=open(D+'/erp-chrome/DevToolsActivePort').read().split()[:2]
tl=json.loads(urllib.request.urlopen('http://127.0.0.1:%s/json'%port).read())
pg=[t for t in tl if t['type']=='page' and '/login' in t['url']][0]
ws=websocket.create_connection(pg['webSocketDebuggerUrl'],suppress_origin=True)
ws.send(json.dumps({'id':1,'method':'Runtime.evaluate','params':{'expression':"e.value='test@hdc.kr';p.value='pw1234';go.click()"}}));ws.recv();ws.close()
th.join(60);v=res.get('v',{})
ck('ERP 화면에서 로그인 → 연결',v.get('ok') and not v.get('saved'),res)
mb('login','test@hdc.kr','pw1234',True)
# 중복 실행 → 바로 끝남
t0=time.time();r2=subprocess.run(['/home/claude/mbtest/mboard','serve'],env=env,timeout=20);ck('중복 실행은 탭만 열고 끝',time.time()-t0<5)
# 재시작 시 옛 토큰 419
ck('STOP',subprocess.run(['/home/claude/mbtest/mboard','stop'],env=env).returncode==0 and srv.wait(10)==0)
srv=subprocess.Popen(['/home/claude/mbtest/mboard','serve'],env=env);time.sleep(1.2)
ck('다시 켜면 옛 화면 419',mb('status').get('http')==419)
tok=re.search(r"var T='([0-9a-f]+)'",get('/')[1]).group(1)
ck('다시 켜도 저장 계정 연결',mb('status')['v']['ok'])
subprocess.run(['/home/claude/mbtest/mboard','reset'],env=env);time.sleep(.5)
s=mb('status')['v'];ck('RESET → 계정 지움',not s['ok'] and not s['saved'] and os.path.exists(D+'/erp-account.off'),s)
mb('quit');time.sleep(1);ck('화면에서 끄기',srv.poll()==0)
subprocess.run(['pkill','-f','erp-chrome'])
mock.kill()
print(open(D+'/log.txt').read())
print('%d/%d'%(sum(x for _,x in R),len(R)))
