# 엠보드 업무도구

현대큐비클(HDC) 엠보드 업무용 도구 — 물량산출서 · 엠보드 작업지시서 · 강판 소요량 계산기 · 일정관리(ERP 일정공유) · 사용 설명서.

## 쓰는 방법
- **윈도우 프로그램 (V.1-4~, 큐비클 방식)**: [**MboardTool_V1-6.zip 받기**](https://github.com/hdc200/mboard-tool/raw/main/download/MboardTool_V1-6.zip) (약 3.6MB)
  - 압축을 풀어 「엠보드프로그램」 폴더를 바탕화면에 두고 `START.bat` → 바탕화면에 「엠보드 업무도구」 아이콘이 생김
  - 뒤에서 켜지는 프로그램 + 크롬 탭 (큐비클 프로그램과 같은 방식). 큐비클 프로그램 ERP 계정으로 저절로 연결
  - 처음 켤 때 예전 Electron 판(MboardTool_V1-x.exe) 자료를 저절로 가져옴
  - 코드: `serve/` (README 참고)
  - **자동 업데이트 (V.1-5~)**: 켜질 때와 6시간마다 `download/mboard/latest.json` 확인 → 새 판이면 화면 팝업 [지금 업데이트] → mboard.exe 를 같은 이름으로 바꾸고 다시 켬. V.1-4 는 한 번만 직접 바꿔 넣어야 함
  - **사용로그 (V.1-6~)**: 메뉴 열기/닫기(쓴 분)·주요 버튼을 구글 시트 「큐비클 프로그램 사용로그」의 「엠보드_사용로그」 탭으로 보냄 (`serve/usage.go`, 화면 쪽은 `serve/web/ui.js` 6번). 시트 코드 `serve/tools/usage-log-appsscript.gs` (큐비클과 같은 웹 앱, 암호 글자로 탭 고름)
  - 새 판 올리기: `serve/main.go` 의 `VERSION`, html `var V` 3곳·`version.json` 올림 → `serve/` 에서 윈도우용으로 빌드 → `download/mboard/mboard_V1-N.exe` + `latest.json`(version·file·size·sha256·notes) + `download/MboardTool_V1-N.zip`
- **웹으로 열기**: https://mboard-tool.pages.dev/mboard/
- **html 파일**: `site/mboard/엠보드 업무도구.html` 을 받아 크롬·엣지로 열어도 됩니다 (ERP 연결·일정관리는 프로그램에서만).
- (예전) Electron 프로그램 MboardTool_V1-3.exe 는 `download/` 에 그대로 있음

## (예전) Electron 프로그램 자동 업데이트 (V.1-2 ~ V.1-3)
프로그램이 켜질 때와 6시간마다 `download/latest.json` 을 확인합니다. 더 새 판이면 팝업 **[지금 업데이트] / [나중에]** 가 뜨고,
[지금 업데이트]를 누르면 새 exe를 받아(크기·SHA-256 확인) **같은 파일 이름으로 바꾼 뒤 다시 켭니다** (바탕화면 바로가기 그대로).
메뉴 **업데이트 → 업데이트 확인** 으로 직접 확인할 수도 있습니다. (V.1-1은 이 기능이 없어 V.1-2로 한 번은 직접 바꿔야 합니다)

새 판을 올리는 순서:
1. `exe/package.json` 의 `version`(예 1.3.0)과 `artifactName`(MboardTool_V1-3…), `src/base.html` 의 판 번호(V.1-3, 5곳), `build_app.py`·`installer.nsi` 의 판 번호를 올림
2. `cd exe && npm ci && mkdir -p app && python3 build_app.py src/base.html app/index.html && npx electron-builder --win portable --x64`
3. `dist/MboardTool_V1-3.exe` 를 `download/` 에 넣고 `python3 exe/make_latest.py download/MboardTool_V1-3.exe "고친 내용"`
4. exe·latest.json 을 함께 커밋·푸시 → 켜져 있는 프로그램들에 팝업이 뜸

※ 이 저장소가 공개여야 프로그램이 로그인 없이 latest.json 과 exe를 받을 수 있습니다 (웹판 mboard-tool.pages.dev 는 회사 인증이 걸려 있어 업데이트 경로로 쓰지 않음).

## 새 판 자동 확인 (html 파일·웹판)
파일·프로그램으로 열면 `https://mboard-tool.pages.dev/mboard/version.json` 을 보고, 더 새 판이면 받아서 그 판으로 엽니다.
새 판을 올릴 때: 판 번호(`var V` 등 5곳)를 올리고 `site/mboard/` 의 html 두 개(`엠보드 업무도구.html`, `index.html`)와 `version.json` 의 `ver` 를 함께 바꿉니다.

## 저장소 구성
- `site/` — Cloudflare Pages 로 그대로 배포되는 폴더 (빌드 명령 없음, 출력 폴더 `site`). `_headers` 로 `/mboard/*` 에 CORS 허용(파일로 연 업무도구가 새 판 확인).
- `serve/` — 윈도우 프로그램 (V.1-4~, 큐비클 방식, Go)
- `exe/` — 예전 윈도우 프로그램(Electron) 만드는 코드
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
