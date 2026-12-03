import json,sys
from playwright.sync_api import sync_playwright
code=open('/tmp/fk/hdcup.js').read()
def run(client):
  with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page(viewport={'width':1300,'height':900});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://127.0.0.1:8955/work-orders/wo-test1')
    pay={"v":2,"bm":"E4","site":"강남/대치 러셀학원","orderNo":"HDC-26-B-376-01","wo":{"site":"강남/대치 러셀학원","client":client,"mats":[]},"files":[]}
    pg.evaluate("p=>{window.__HDC_PAY=p}",pay); pg.evaluate("c=>{eval('('+c+')')()}",code)
    pg.wait_for_timeout(6000)
    print(client,'->',pg.input_value('#poName') if pg.is_visible('#poName') else '(modal closed)')
    print('  box:',pg.inner_text('#hdcUp')[:400].replace('\n',' | '))
    print('  errs',errs); pg.screenshot(path='/tmp/fk/'+('a' if '대한강판' in client else 'b')+'.png'); b.close()
run('(주)대한강판')
run('한빛메탈')
