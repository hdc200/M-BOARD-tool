import json,os,subprocess,time,urllib.request,shutil,websocket,re
T='/home/claude/mbtest/run3';shutil.rmtree(T,ignore_errors=True);os.makedirs(T+'/q')
json.dump({'email':'test@hdc.kr','password':'pw1234'},open(T+'/q/a.json','w'))
env=dict(os.environ,MB_DIR=T,MB_ERP_BASE='http://127.0.0.1:8899',MB_NO_BROWSER='1',MB_CHROME_ARGS='--headless=new --no-sandbox',MB_CUBICLE_ACCT=T+'/q/a.json',MB_PORT='17997')
mock=subprocess.Popen(['python3','mockerp.py','8899']);srv=subprocess.Popen(['./mboard','serve'],env=env);time.sleep(1)
B='http://127.0.0.1:17997'
html=urllib.request.urlopen(B+'/').read().decode();tok=re.search(r"var T='([0-9a-f]+)'",html).group(1)
# hdcUp 소스 (최상위 함수)
i=html.index('function hdcUp(){');d=0;j=i
while True:
    c=html[j]
    if c=='{':d+=1
    elif c=='}':
        d-=1
        if d==0:break
    j+=1
code=html[i:j+1]
pay={'bm':'E4','site':'마포 도잠','wo':{'site':'마포 도잠','receiver':'이창재 차장(010-9067-6390)','dueDate':'2026-12-17','dueTime':'오전 8시','address':'서울 마포구','orderKind':'자재납품','client':'(주)테스트','freight':'용차선불','origin':'현대큐비클(HDC)','poNote':'','mats':[],'shears':[]},'files':[]}
rq=urllib.request.Request(B+'/mb/openFill',data=json.dumps({'args':[{'contractNo':'CT-1','code':code,'pay':pay}]}).encode(),headers={'Content-Type':'application/json','X-MB-Token':tok})
print('openFill',urllib.request.urlopen(rq,timeout=90).read()[:80])
port,path=open(T+'/erp-chrome/DevToolsActivePort').read().split()[:2]
pg=[t for t in json.loads(urllib.request.urlopen('http://127.0.0.1:%s/json'%port).read()) if t['type']=='page' and 'work-orders' in t['url']][0]
ws=websocket.create_connection(pg['webSocketDebuggerUrl'],suppress_origin=True);n=[0]
def ev(x):
    n[0]+=1;ws.send(json.dumps({'id':n[0],'method':'Runtime.evaluate','params':{'expression':x,'returnByValue':True}}))
    while True:
        r=json.loads(ws.recv())
        if r.get('id')==n[0]:return r['result'].get('result',{}).get('value')
time.sleep(1)
print('box',ev("document.getElementById('hdcUp')&&document.getElementById('hdcUp').innerText.slice(0,600)"))
print('row', ev("(function(){var tr=[].filter.call(document.querySelectorAll('#hdcUp tr'),function(t){return /거래처담당/.test(t.innerText)})[0];return tr?tr.innerText.replace(/\\s+/g,' ')+' | checked='+tr.querySelector('input').checked:'없음'})()"))
ev("document.querySelector('#hdcUp [data-a=fill]').click()");time.sleep(2)
print('ERP 거래처담당 =',ev("contI.value"),'| 현장명 =',ev("siteI.value"))
ws.close();srv.kill();mock.kill();subprocess.run(['pkill','-f','run3/erp-chrome'])
