# 가짜 ERP (시험용): 로그인 쿠키, 계약·작업지시 목록, 작업지시 작성 창(React처럼 늦게 뜸), 첨부 올리기
import json, secrets, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse
SESS = set(); LOG = []
CAL = [
 {'id':'shipping-so-1','title':'출고 · 용인 더샵보정애비뉴2단지(엠보드)','eventType':'출고','source':'SHIPPING','allDay':True,'startDate':'2026-12-03','startTime':None,'endDate':'2026-12-03','endTime':None,'ownerName':'현대큐비클 광주공장','deptName':None,'location':'용인 더샵보정애비뉴2단지(엠보드)','note':'HDC-26-B-350-01 · 출고대기','fieldWorkers':None,'authorUserId':'','link':'/work-orders?tab=shipping&q=SO-HDC-26-B-350-01'},
 {'id':'cal-leave-1','title':'정효임 연차','eventType':'연차','source':'LEAVE','allDay':True,'startDate':'2026-12-24','startTime':None,'endDate':'2026-12-28','endTime':None,'ownerName':'정효임','deptName':None,'location':None,'note':'연차소진','fieldWorkers':None,'authorUserId':'system','link':'/attendance?tab=leave'},
 {'id':'vehicle-1','title':'배차 · 191호 3257 아반떼','eventType':'법인차량','source':'VEHICLE','allDay':False,'startDate':'2026-12-01','startTime':'13:00','endDate':'2026-12-01','endTime':'17:00','ownerName':'우명수','deptName':'공사관리부','location':'본사 → 부천','note':None,'fieldWorkers':None,'authorUserId':'','link':'/admin/vehicles?tab=schedule'},
 {'id':'m-1','title':'시공리스트','eventType':'현장','source':'MANUAL','allDay':True,'startDate':'2026-12-01','startTime':None,'endDate':'2026-12-01','endTime':None,'ownerName':'이순우','deptName':None,'location':None,'note':'우.일산/일산병원','fieldWorkers':None,'authorUserId':'x','link':None},
]
USER = ('test@hdc.kr', 'pw1234')
MODAL = '''<!doctype html><html><head><meta charset="utf-8"><title>ERP</title></head><body><h1>작업지시</h1><div id="root"></div><script>
setTimeout(function(){document.getElementById('root').innerHTML='<div id="m" style="position:fixed;inset:20px;background:#fff;overflow:auto"><h2>작업지시 작성</h2>'+
'<div><div>현장 · 거래처</div></div>'+
'<div><div>현장명</div><input id="site" value="마포 도잠 사무실"></div>'+
'<div><div>현장주소</div><input id="addr" value=""></div>'+
'<div><div>거래처담당</div><input id="cont" value=""></div>'+
'<div><div>오더번호</div><input id="ord" value="HDC-26-B-346-01"></div>'+
'<div><div>납품일자</div><input type="date" id="dt"></div>'+
'<div><div>특이사항</div><textarea id="note">기존 메모</textarea></div>'+
'<button>도면</button><button>디자인제안서</button><button>기타</button><input type="file" id="f">'+
'<div id="files"></div><button id="save">저장</button></div>';
document.getElementById('f').addEventListener('change',function(e){document.getElementById('files').textContent+=[].map.call(e.target.files,function(x){return x.name}).join(',')+';';});
},1500);</script></body></html>'''
DETAIL = '<!doctype html><html><head><meta charset="utf-8"></head><body><h1>작업지시 상세 HDC-26-B-346-01</h1><p>' + '내용 ' * 40 + '</p></body></html>'
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def sess(self):
        c = self.headers.get('Cookie', '')
        return any(p.strip().startswith('sess=') and p.strip()[5:] in SESS for p in c.split(';'))
    def out(self, code, body, ctype='application/json', extra=None):
        b = body if isinstance(body, bytes) else (json.dumps(body, ensure_ascii=False) if ctype == 'application/json' else body).encode()
        self.send_response(code); self.send_header('Content-Type', ctype + '; charset=utf-8'); self.send_header('Content-Length', str(len(b)))
        for k, v in (extra or []): self.send_header(k, v)
        self.end_headers(); self.wfile.write(b)
    def body(self):
        n = int(self.headers.get('Content-Length') or 0); return self.rfile.read(n) if n else b''
    def do_GET(self):
        u = urlparse(self.path); p = u.path
        if p == '/favicon.ico': return self.out(200, b'\x00', 'image/x-icon')
        if p == '/_expire': SESS.clear(); return self.out(200, {'ok': 1})
        if p == '/_log': return self.out(200, LOG)
        if p == '/login': return self.out(200, '<!doctype html><meta charset="utf-8"><h1>로그인</h1>', 'text/html')
        if p.startswith('/api/'):
            if not self.sess(): return self.out(401, {'error': 'Unauthorized'})
            LOG.append('GET ' + self.path)
            if p == '/api/admin/access/me': return self.out(200, {'access': {'name': '정효임', 'jobTitleName': '차장', 'email': USER[0], 'departmentName': '사업지원부'}})
            if p == '/api/groupware/calendar-events':
                from urllib.parse import parse_qs
                q = parse_qs(u.query); f = q.get('from', [''])[0]; t = q.get('to', ['9'])[0]
                return self.out(200, {'events': [e for e in CAL if e['startDate'] <= t and e['endDate'] >= f]})
            if p == '/api/sales/contracts': return self.out(200, {'contracts': [
                {'contractNo': 'HDC-2611-882657', 'siteName': '마포 도잠 사무실', 'projectNo': 'HDC-26-B-346', 'customerName': '도잠', 'status': '계약확정', 'approvalStatus': '품의승인', 'contractDate': '2026-11-20'},
                {'contractNo': 'HDC-2611-000001', 'siteName': '강릉 유아놀이체험장', 'projectNo': 'HDC-26-B-336', 'customerName': '강릉', 'status': '견적', 'approvalStatus': '품의대기', 'contractDate': '2026-11-10'}]})
            if p == '/api/work-orders': return self.out(200, {'orders': [
                {'id': 'wo-abc', 'orderNo': 'HDC-26-B-346-01', 'siteName': '마포 도잠 사무실', 'status': '작성중', 'workOrderDate': '2026-11-25', 'customerName': '도잠'},
                {'id': 'wo-old', 'orderNo': 'HDC-26-B-300-01', 'siteName': '마포 도잠 창고', 'status': '발행', 'workOrderDate': '2026-10-01'},
                {'id': 'wo-gn', 'orderNo': 'HDC-26-B-336-01', 'siteName': '강릉 강릉유아놀이체험장(엠보드)', 'status': '승인', 'workOrderDate': '2026-11-20'}]})
            if p == '/api/work-orders/wo-abc': return self.out(200, {'order': {'id': 'wo-abc', 'orderNo': 'HDC-26-B-346-01', 'siteName': '마포 도잠 사무실'}})
            return self.out(404, {'error': 'nf'})
        if p == '/work-orders' and 'tab=new' in u.query:
            if not self.sess(): return self.out(302, b'', 'text/html', [('Location', '/login')])
            return self.out(200, MODAL, 'text/html')
        if p == '/work-orders/wo-abc': return self.out(200, DETAIL, 'text/html')
        if p == '/': return self.out(200, '<!doctype html><meta charset="utf-8"><h1>ERP 홈</h1>', 'text/html')
        return self.out(404, {'error': 'nf'})
    def do_POST(self):
        p = urlparse(self.path).path; b = self.body()
        if p == '/api/auth/sign-in/email':
            j = json.loads(b or b'{}'); LOG.append('LOGIN ' + j.get('email', '') + ' origin=' + str(self.headers.get('Origin')))
            if (j.get('email'), j.get('password')) != USER: return self.out(401, {'code': 'INVALID_EMAIL_OR_PASSWORD', 'message': 'Invalid email or password'})
            t = secrets.token_hex(8); SESS.add(t)
            return self.out(200, {'token': t, 'user': {'email': USER[0]}}, extra=[('Set-Cookie', 'sess=' + t + '; Path=/; HttpOnly; SameSite=Lax')])
        if p == '/api/groupware/calendar-events':
            if not self.sess(): return self.out(401, {'error': 'Unauthorized'})
            j = json.loads(b); LOG.append('CAL POST ' + json.dumps(j, ensure_ascii=False))
            if not j.get('title'): return self.out(400, {'error': '제목을 입력하세요.'})
            e = dict(j, id='m-' + secrets.token_hex(4), source='MANUAL', authorUserId='me', link=None); CAL.append(e); return self.out(200, {'event': e})
        if p == '/api/auth/sign-out': SESS.clear(); return self.out(200, {'ok': True})
        if p == '/api/work-orders/wo-abc/drawing':
            if not self.sess(): return self.out(401, {'error': 'Unauthorized'})
            ct = self.headers.get('Content-Type', ''); LOG.append('UPLOAD ' + str(len(b)) + ' ' + ct.split(';')[0] + ' ' + ' '.join(x for x in ['pdf' if b'%PDF' in b else '', 'xlsx' if b'.xlsx' in b else '', 'cat=' + ('도면' if '도면'.encode() in b else '기타' if '기타'.encode() in b else '?')] if x))
            return self.out(200, {'ok': True})
        return self.out(404, {'error': 'nf'})
def _patch(self):
    p = urlparse(self.path).path; b = self.body()
    if not self.sess(): return self.out(401, {'error': 'Unauthorized'})
    if p.startswith('/api/groupware/calendar-events/'):
        i = p.rsplit('/', 1)[1]; e = next((x for x in CAL if x['id'] == i), None)
        if not e: return self.out(404, {'error': '일정을 찾을 수 없습니다.'})
        if e['source'] != 'MANUAL': return self.out(403, {'error': '연동 일정은 수정할 수 없습니다.'})
        if self.command == 'DELETE': CAL.remove(e); LOG.append('CAL DELETE ' + i); return self.out(200, {'ok': True})
        j = json.loads(b); e.update(j); LOG.append('CAL PATCH ' + i + ' ' + json.dumps(j, ensure_ascii=False)); return self.out(200, {'event': e})
    return self.out(404, {'error': 'nf'})
H.do_PATCH = _patch; H.do_DELETE = _patch
ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8899), H).serve_forever()
