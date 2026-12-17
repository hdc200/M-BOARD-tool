// 엠보드 업무도구 – 큐비클 프로그램 방식 (V.1-4부터 정식)
// mboard.exe serve : 뒤에서 켜져 127.0.0.1:17863 에서 업무도구 화면을 주고, 크롬 새 탭으로 엶 (검은 창 없음)
// mboard.exe stop  : 끄기      mboard.exe reset : 저장한 ERP 계정 지우고 로그인 창 열기
// 프로그램 자동 업데이트 (V.1-5~, update.go): 새 판이 나오면 화면에 팝업 → [지금 업데이트]. 화면 html 은 판 번호대로 내장
package main

import (
	"bytes"
	"crypto/rand"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const VERSION = "V.1-8"

//go:embed web/app.html
var appHTML string

//go:embed web/shim.js
var shimJS string

//go:embed web/ui.js
var uiJS string

var (
	baseDir  string
	port     = "17863"
	pageTok  string
	runKey   string
	logMu    sync.Mutex
	erp      *ERP
	quitOnce sync.Once
	quitCh   = make(chan struct{})
)

func logf(f string, a ...any) {
	logMu.Lock()
	defer logMu.Unlock()
	p := filepath.Join(baseDir, "log.txt")
	if st, err := os.Stat(p); err == nil && st.Size() > 1<<20 {
		os.Rename(p, p+".old")
	}
	fh, err := os.OpenFile(p, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0644)
	if err != nil {
		return
	}
	defer fh.Close()
	fmt.Fprintf(fh, "%s %s\r\n", time.Now().Format("01-02 15:04:05"), fmt.Sprintf(f, a...))
}

func randHex(n int) string {
	b := make([]byte, n)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func appURL(q string) string { return "http://127.0.0.1:" + port + "/" + q }

func main() {
	if d := os.Getenv("MB_DIR"); d != "" {
		baseDir = d
	} else if exe, err := os.Executable(); err == nil {
		baseDir = filepath.Dir(exe)
	} else {
		baseDir, _ = os.Getwd()
	}
	if p := os.Getenv("MB_PORT"); p != "" {
		port = p
	}
	cmd := "serve"
	args := os.Args[1:]
	if len(args) > 0 {
		cmd = strings.ToLower(strings.TrimLeft(args[0], "-/"))
	}
	login, after := false, false
	for _, a := range args {
		if a == "--login" {
			login = true
		}
		if a == "--after-update" {
			after = true
		}
	}
	switch cmd {
	case "stop":
		if ctl("quit") {
			logf("STOP.bat: 끄기 요청 보냄")
		} else {
			logf("STOP.bat: 끄기 요청 실패 → 강제로 끔")
			forceStop()
		}
	case "reset":
		doReset()
	default:
		serve(login, after)
	}
}

// 켜져 있는 프로그램에 명령 (run.key 로 확인)
func ctl(what string) bool {
	k, _ := os.ReadFile(filepath.Join(baseDir, "run.key"))
	req, _ := http.NewRequest("POST", appURL("mb/ctl/"+what), nil)
	req.Header.Set("X-MB-Key", strings.TrimSpace(string(k)))
	c := &http.Client{Timeout: 5 * time.Second}
	r, err := c.Do(req)
	if err != nil {
		return false
	}
	r.Body.Close()
	return r.StatusCode == 200
}

// 끄기 요청이 안 통하면 같은 이름의 다른 mboard.exe 를 강제로 끔 (윈도우)
func forceStop() {
	if exe, err := os.Executable(); err == nil {
		killOthers(filepath.Base(exe))
	}
	os.Remove(filepath.Join(baseDir, "run.key"))
}

func running() bool {
	c := &http.Client{Timeout: 2 * time.Second}
	r, err := c.Get(appURL("mb/ping"))
	if err != nil {
		return false
	}
	b, _ := io.ReadAll(r.Body)
	r.Body.Close()
	return strings.HasPrefix(string(b), "mboard")
}

func doReset() {
	os.Remove(filepath.Join(baseDir, "erp-account.dat"))
	os.WriteFile(filepath.Join(baseDir, "erp-account.off"), []byte("reset "+time.Now().Format(time.RFC3339)), 0644)
	logf("RESET_ACCOUNT: 저장한 ERP 계정을 지움")
	if running() {
		ctl("reset")
		openTab(appURL("?login=1"))
		return
	}
	os.RemoveAll(filepath.Join(baseDir, "erp-chrome"))
	if exe, err := os.Executable(); err == nil && os.Getenv("MB_DIR") == "" {
		c := exec.Command(exe, "serve", "--login")
		c.Dir = baseDir
		c.Start()
	}
}

func serve(login, after bool) {
	ln, err := net.Listen("tcp", "127.0.0.1:"+port)
	for i := 0; after && err != nil && i < 30; i++ { // 업데이트 직후: 예전 판이 꺼질 때까지 기다림
		time.Sleep(500 * time.Millisecond)
		ln, err = net.Listen("tcp", "127.0.0.1:"+port)
	}
	if err != nil {
		// 이미 켜져 있음 → 크롬 탭만 열고 끝
		if running() {
			q := ""
			if login {
				q = "?login=1"
			}
			openTab(appURL(q))
			return
		}
		logf("시작 실패: 포트 %s 사용 중 (%v)", port, err)
		return
	}
	pageTok = randHex(16)
	runKey = randHex(16)
	os.WriteFile(filepath.Join(baseDir, "run.key"), []byte(runKey), 0600)
	erp = NewERP()
	logf("시작 %s (http://127.0.0.1:%s, ERP %s)", VERSION, port, erp.Base)
	go ensureShortcut()
	go cleanupOld()
	go updateLoop()
	go usageLoop()
	go func() { // 처음 로그인 확인 (큐비클 계정 자동 연결 포함)
		s := erp.Status()
		if s["ok"] == true {
			logf("ERP 로그인 확인 완료: %v", s["email"])
		} else {
			logf("ERP 연결 안 됨: %v", s["error"])
		}
	}()

	mux := http.NewServeMux()
	mux.HandleFunc("/", handlePage)
	mux.HandleFunc("/mb/ping", func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "mboard "+VERSION) })
	mux.HandleFunc("/mb/ctl/", handleCtl)
	mux.HandleFunc("/mb/", handleAPI)
	srv := &http.Server{Handler: hostGuard(mux), ReadHeaderTimeout: 20 * time.Second}
	go srv.Serve(ln)

	q := ""
	if login {
		q = "?login=1"
	}
	if after {
		logf("업데이트 뒤 다시 켬 — 열려 있던 화면이 저절로 새로고침")
	} else {
		openTab(appURL(q))
	}
	<-quitCh
	logf("종료")
	time.Sleep(300 * time.Millisecond)
	os.Remove(filepath.Join(baseDir, "run.key"))
	srv.Close()
}

func quit() { quitOnce.Do(func() { close(quitCh) }) }

// 다른 사이트가 이 주소로 장난치지 못하게 (DNS 리바인딩 막기)
func hostGuard(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host := r.Host
		if host != "127.0.0.1:"+port && host != "localhost:"+port {
			http.Error(w, "forbidden", 403)
			return
		}
		h.ServeHTTP(w, r)
	})
}

func handlePage(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/" && r.URL.Path != "/index.html" {
		http.NotFound(w, r) // version.json 등 → 없음 (GitHub 업데이트 안 씀)
		return
	}
	html := appHTML
	shim := "<script>" + strings.Replace(shimJS, "__MB_TOKEN__", pageTok, 1) + "</script>"
	if i := strings.Index(html, `<meta charset="utf-8">`); i >= 0 {
		i += len(`<meta charset="utf-8">`)
		html = html[:i] + shim + html[i:]
	} else {
		html = shim + html
	}
	ui := "<script>" + strings.Replace(strings.Replace(uiJS, "__MB_VERSION__", VERSION, 1), "__MB_ERP__", erp.Base, 1) + "</script>"
	if i := strings.LastIndex(html, "</body>"); i >= 0 {
		html = html[:i] + ui + html[i:]
	} else {
		html += ui
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	io.WriteString(w, html)
}

func handleCtl(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" || r.Header.Get("X-MB-Key") != runKey {
		http.Error(w, "forbidden", 403)
		return
	}
	switch strings.TrimPrefix(r.URL.Path, "/mb/ctl/") {
	case "quit":
		logf("STOP 요청")
		io.WriteString(w, "ok")
		go quit()
	case "reset":
		erp.ResetSession()
		chromeClearCookies()
		io.WriteString(w, "ok")
	default:
		http.NotFound(w, r)
	}
}

type apiReq struct {
	Args []json.RawMessage `json:"args"`
}

func argStr(a []json.RawMessage, i int) string {
	if i >= len(a) {
		return ""
	}
	var s string
	if json.Unmarshal(a[i], &s) != nil {
		return ""
	}
	return s
}

func handleAPI(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("X-MB-Token") != pageTok {
		w.WriteHeader(419) // 프로그램이 다시 켜짐 → 화면 새로고침
		return
	}
	if r.Method != "POST" {
		http.Error(w, "POST only", 405)
		return
	}
	var q apiReq
	body, _ := io.ReadAll(io.LimitReader(r.Body, 200<<20))
	json.Unmarshal(body, &q)
	fn := strings.TrimPrefix(r.URL.Path, "/mb/")
	var v any
	var err error
	switch fn {
	case "status":
		v = erp.Status()
	case "login":
		var rem bool
		if len(q.Args) > 2 {
			json.Unmarshal(q.Args[2], &rem)
		}
		v = erp.Login(argStr(q.Args, 0), argStr(q.Args, 1), rem)
	case "logout":
		v = erp.Logout()
	case "webLogin":
		v = webLogin()
	case "get":
		v, err = erp.APIGet(argStr(q.Args, 0))
	case "cal":
		var b any
		if len(q.Args) > 2 {
			json.Unmarshal(q.Args[2], &b)
		}
		v, err = erp.Cal(argStr(q.Args, 0), argStr(q.Args, 1), b, len(q.Args) > 2 && string(q.Args[2]) != "null")
	case "openFill", "openUpload":
		var o fillReq
		if len(q.Args) > 0 {
			json.Unmarshal(q.Args[0], &o)
		}
		if fn == "openFill" {
			v = openFill(o)
		} else {
			v = openUpload(o)
		}
	case "open":
		p := argStr(q.Args, 0)
		if !strings.HasPrefix(p, "/") {
			p = "/"
		}
		go func() {
			if e := erpOpen(p); e != nil {
				logf("ERP 창 열기 실패: %v", e)
			}
		}()
		v = map[string]any{"ok": true}
	case "pdf":
		v = makePDF(argStr(q.Args, 0))
	case "updCheck":
		var force bool
		if len(q.Args) > 0 {
			json.Unmarshal(q.Args[0], &force)
		}
		v = updCheck(force)
	case "updApply":
		v = updApply()
	case "updStatus":
		v = updStatus()
	case "migrate":
		v = migrateOld()
	case "usage": // 사용로그 [메뉴, 동작, 내용, 분] → 구글 시트 '엠보드_사용로그'
		var mn any = ""
		if len(q.Args) > 3 {
			json.Unmarshal(q.Args[3], &mn)
		}
		ulog(argStr(q.Args, 0), argStr(q.Args, 1), argStr(q.Args, 2), mn)
		v = map[string]any{"ok": true, "on": usageURL != ""}
	case "quit":
		logf("화면에서 [프로그램 끄기]")
		go func() { time.Sleep(200 * time.Millisecond); quit() }()
		v = map[string]any{"ok": true}
	default:
		http.NotFound(w, r)
		return
	}
	out := map[string]any{"ok": err == nil, "v": v}
	if err != nil {
		out["err"] = err.Error()
	}
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	enc.Encode(out)
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Write(buf.Bytes())
}
