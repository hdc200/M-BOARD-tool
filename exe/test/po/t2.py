from playwright.sync_api import sync_playwright
code=open('/tmp/fk/hdcup.js').read()
with sync_playwright() as p:
    b=p.chromium.launch()
    for client in ['대한','없는회사']:
        pg=b.new_page();pg.goto('http://127.0.0.1:8955/work-orders/wo-test1')
        pg.evaluate("p=>{window.__HDC_PAY=p}",{"wo":{"client":client,"mats":[]},"files":[]});pg.evaluate("c=>{eval('('+c+')')()}",code);pg.wait_for_timeout(7000)
        print(client,'->',pg.input_value('#poName'),'|',[l for l in pg.inner_text('#hdcUp').split('\n') if '발주서 1' in l])
    # fill mode (작성 창)
    pg=b.new_page();pg.goto('http://127.0.0.1:8955/work-orders?tab=new');pg.evaluate("document.getElementById('modal').style.display='block'")
    pg.evaluate("p=>{window.__HDC_PAY=p}",{"wo":{"site":"강남/대치 러셀학원","client":"대한철강","mats":[]},"files":[]});pg.evaluate("c=>{eval('('+c+')')()}",code);pg.wait_for_timeout(800)
    pg.click('#hdcUp [data-a=fill]');pg.wait_for_timeout(4000)
    print('fill ->',pg.input_value('#poName'),'|',pg.inner_text('#hdcUp').split('\n')[-3:])
    b.close()
