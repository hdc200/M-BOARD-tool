import http.server,json
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_GET(self):
        if self.path.startswith('/api/'):
            b=json.dumps({"order":{"orderNo":"HDC-26-B-376-01","siteName":"강남/대치 러셀학원"}}).encode();ct='application/json'
        else: b=open('/tmp/fk/page.html','rb').read();ct='text/html; charset=utf-8'
        self.send_response(200);self.send_header('Content-Type',ct);self.end_headers();self.wfile.write(b)
http.server.ThreadingHTTPServer(('127.0.0.1',8955),H).serve_forever()
