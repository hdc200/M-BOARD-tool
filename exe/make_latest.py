# 새 판 올릴 때: download/ 에 exe를 넣은 뒤 이 스크립트로 latest.json 을 만든다
#   python3 exe/make_latest.py download/MboardTool_V1-3.exe "고친 내용"
import hashlib, json, os, re, sys
f = sys.argv[1]; notes = sys.argv[2] if len(sys.argv) > 2 else ''
m = re.search(r'V(\d+)-(\d+)', os.path.basename(f))
if not m: sys.exit('파일 이름에 V1-3 같은 판 번호가 있어야 합니다')
b = open(f, 'rb').read()
d = {'version': f'{m[1]}.{m[2]}.0', 'label': f'V.{m[1]}-{m[2]}', 'file': os.path.basename(f),
     'size': len(b), 'sha256': hashlib.sha256(b).hexdigest(), 'notes': notes}
out = os.path.join(os.path.dirname(f), 'latest.json')
json.dump(d, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print(out, d['label'], d['size'])
