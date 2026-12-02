# 엠보드 업무도구

현대큐비클(HDC) 엠보드 업무용 도구 — 물량산출서 · 엠보드 작업지시서 · 강판 소요량 계산기 · 일정관리(ERP 일정공유) · 사용 설명서.

## 쓰는 방법
- **웹으로 열기**: https://mboard-tool.pages.dev/mboard/
- **윈도우 프로그램(exe)**: [**MboardTool_V1-1.exe 받기**](https://github.com/hdc200/mboard-tool/raw/main/download/MboardTool_V1-1.exe) (약 74MB, 설치 없이 바로 실행, Windows 10/11 64비트)
  - 처음 실행할 때 「PC 보호」 경고가 뜨면 [추가 정보] → [실행] (코드 서명 없는 프로그램)
  - 프로그램에서만 되는 것: ERP 로그인 연결(계정은 이 PC에 윈도우 암호화로 저장), ERP 작업지시 작성 창 채우기·PDF 첨부, 현장명 ERP 검색·오더번호 자동, 일정관리(ERP 그룹웨어 일정공유 보기·등록·수정·삭제)
- **html 파일**: `site/mboard/엠보드 업무도구.html` 을 받아 크롬·엣지로 열어도 됩니다 (ERP 연결·일정관리는 프로그램에서만).

## 새 판 자동 확인
파일·프로그램으로 열면 `https://mboard-tool.pages.dev/mboard/version.json` 을 보고, 더 새 판이면 받아서 그 판으로 엽니다.
새 판을 올릴 때: 판 번호(`var V` 등 5곳)를 올리고 `site/mboard/` 의 html 두 개(`엠보드 업무도구.html`, `index.html`)와 `version.json` 의 `ver` 를 함께 바꿉니다.

## 저장소 구성
- `site/` — Cloudflare Pages 로 그대로 배포되는 폴더 (빌드 명령 없음, 출력 폴더 `site`). `_headers` 로 `/mboard/*` 에 CORS 허용(파일로 연 업무도구가 새 판 확인).
- `exe/` — 윈도우 프로그램(Electron) 만드는 코드
  - `src/base.html` 기준 html → `build_app.py` 가 ERP 연결(`erp_ui.js`)·일정관리(`sched.html`) 등을 넣어 `app/index.html` 생성
  - `main.js`(ERP 로그인·창·PDF), `preload.js`(window.MBERP), `afterPack.js`(아이콘), `installer.nsi`(설치판)
  - 만들기:
    ```
    cd exe && npm ci
    python3 build_app.py src/base.html app/index.html
    npx electron-builder --win portable --x64
    makensis -INPUTCHARSET UTF8 installer.nsi
    ```
  - 시험: `python3 test/mockerp.py 8899 &` → `xvfb-run -a node test/e2e.js` (가짜 ERP)

ERP 주소(erp.hdc200.co.kr)와 API 경로가 코드에 들어 있습니다. 비밀번호·계정 정보는 들어 있지 않습니다.
