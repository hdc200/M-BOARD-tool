import json,os,subprocess,time,urllib.request,base64,shutil,websocket
T='/home/claude/mbtest/run2';shutil.rmtree(T,ignore_errors=True);os.makedirs(T+'/q')
json.dump({'email':'test@hdc.kr','password':'pw1234'},open(T+'/q/a.json','w'))
subprocess.run(['/home/claude/mbtest/mkldb.bin',T+'/old'])
env=dict(os.environ,MB_DIR=T,MB_ERP_BASE='http://127.0.0.1:8899',MB_NO_BROWSER='1',MB_CHROME_ARGS='--headless=new --no-sandbox',MB_CUBICLE_ACCT=T+'/q/a.json',MB_OLD_LEVELDB=T+'/old',MB_PORT='17998')
mock=subprocess.Popen(['python3','mockerp.py','8899']);srv=subprocess.Popen(['./mboard','serve'],env=env);time.sleep(1)
ch=subprocess.Popen(['google-chrome','--headless=new','--no-sandbox','--remote-debugging-port=9333','--user-data-dir='+T+'/c','--window-size=1400,900','about:blank'],stderr=subprocess.DEVNULL);time.sleep(2)
pg=[t for t in json.loads(urllib.request.urlopen('http://127.0.0.1:9333/json').read()) if t['type']=='page'][0]
ws=websocket.create_connection(pg['webSocketDebuggerUrl'],suppress_origin=True);i=[0];logs=[]
def cmd(m,p={}):
    i[0]+=1;ws.send(json.dumps({'id':i[0],'method':m,'params':p}))
    while True:
        r=json.loads(ws.recv())
        if r.get('method')=='Runtime.exceptionThrown':logs.append(r['params']['exceptionDetails'].get('exception',{}).get('description','')[:200])
        if r.get('id')==i[0]:return r.get('result')
cmd('Runtime.enable');cmd('Page.navigate',{'url':'http://127.0.0.1:17998/'});time.sleep(7)
v=cmd('Runtime.evaluate',{'expression':"JSON.stringify({erp:document.getElementById('erpDot')&&document.getElementById('erpDot').className,t:document.getElementById('erpDot')&&document.getElementById('erpDot').title,mig:localStorage.getItem('mb-serve-migrated'),site:localStorage.getItem('mboard-site'),quit:!!document.getElementById('mbQuit'),lg:document.getElementById('erpLg').hidden,title:document.title})",'returnByValue':True})
print(v['result']['value'])
open('shot.png','wb').write(base64.b64decode(cmd('Page.captureScreenshot')['data']))
cmd('Runtime.evaluate',{'expression':"document.getElementById('erpDot').click()"});time.sleep(.5)
open('shot2.png','wb').write(base64.b64decode(cmd('Page.captureScreenshot')['data']))
print('exceptions',logs)
ch.kill();srv.kill();mock.kill();subprocess.run(['pkill','-f','run2/erp-chrome'])
