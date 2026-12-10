# 엠보드 업무도구 프로그램 (큐비클 방식, V.1-4~)

큐비클 프로그램(hdc-erp.exe serve)과 같은 방식: `mboard.exe serve` 가 뒤에서 켜져 127.0.0.1:17863 에서 업무도구 화면을 주고 크롬 새 탭으로 엽니다 (Go, 약 8.7MB, 검은 창 없음).

- 화면 html = `site/mboard/index.html` (만들 때 `web/app.html` 로 복사해 exe 안에 넣음)
- `shim.js`: window.MBERP → POST /mb/* (실행마다 바뀌는 토큰), `ui.js`: [프로그램 끄기]·ERP 링크·예전 자료 옮기기
- ERP: 프로그램이 로그인 쿠키를 들고 있음. 계정 = erp-account.dat(윈도우 DPAPI) → 없으면 큐비클 프로그램 erp-account.json
- 작업지시 작성·첨부 올리기: ERP 전용 크롬(폴더 erp-chrome, DevTools 프로토콜)에 쿠키 넣고 hdcUp 실행. 저장은 사람이
- 발주서 입고창고: ERP가 `/api/stock/warehouses?corpId=…` 로 법인 창고만 불러오므로, ERP 전용 크롬에서 corpId 를 빼고 전체 창고를 받음
- PDF: 보이지 않는 크롬(headless)으로 A4
- 자동 업데이트 (V.1-5~, `update.go`): `download/mboard/latest.json` 확인 → 화면 팝업 [지금 업데이트] → mboard.exe.download 받아 크기·SHA-256 확인 → mboard.exe.old 로 바꾸고 새 판 `serve --after-update` 실행. 열린 화면은 /mb/ping 판 번호가 바뀌면 새로고침. 시험: `MB_UPDATE_URL`

## 만들기
```
cp ../site/mboard/index.html web/app.html
go install github.com/akavel/rsrc@latest   # 아이콘 (rsrc_windows_amd64.syso 는 이미 있음)
GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-H=windowsgui -s -w" -o mboard.exe .
```
판 번호: main.go `VERSION`, html `var V` 등 3곳.

## 시험 (가짜 ERP, 리눅스)
```
go build -o test/mboard . && (cd test/mkldb && go build -o ../mkldb.bin .)
cd test && python3 e2e.py   # mockerp.py 를 저절로 켬, google-chrome 필요 (스크립트 안 /home/claude/mbtest 경로는 맞춰 쓸 것)
```
