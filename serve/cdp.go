package main

// 크롬 다루기 (DevTools 프로토콜)
// - ERP 전용 크롬 창: 폴더 erp-chrome 프로필. 프로그램 쿠키를 넣고 ERP 작업지시 작성 창을 열어 칸·첨부를 채움 (저장은 사람이)
// - PDF: 보이지 않는 크롬(headless)으로 A4 인쇄

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gorilla/websocket"
)

type cdpMsg struct {
	ID        int64                     `json:"id,omitempty"`
	Method    string                    `json:"method,omitempty"`
	Params    json.RawMessage           `json:"params,omitempty"`
	Result    json.RawMessage           `json:"result,omitempty"`
	Error     *struct{ Message string } `json:"error,omitempty"`
	SessionID string                    `json:"sessionId,omitempty"`
}

type CDP struct {
	ws     *websocket.Conn
	id     int64
	mu     sync.Mutex
	pend   map[int64]chan cdpMsg
	events chan cdpMsg
	closed chan struct{}
}

func dialCDP(wsURL string) (*CDP, error) {
	d := websocket.Dialer{HandshakeTimeout: 5 * time.Second}
	ws, _, err := d.Dial(wsURL, nil)
	if err != nil {
		return nil, err
	}
	c := &CDP{ws: ws, pend: map[int64]chan cdpMsg{}, events: make(chan cdpMsg, 256), closed: make(chan struct{})}
	go func() {
		defer close(c.closed)
		for {
			var m cdpMsg
			if err := ws.ReadJSON(&m); err != nil {
				return
			}
			if m.ID != 0 {
				c.mu.Lock()
				ch := c.pend[m.ID]
				delete(c.pend, m.ID)
				c.mu.Unlock()
				if ch != nil {
					ch <- m
				}
			} else {
				select {
				case c.events <- m:
				default:
				}
			}
		}
	}()
	return c, nil
}

func (c *CDP) Close() { c.ws.Close() }

func (c *CDP) Send(sess, method string, params any, out any) error {
	id := atomic.AddInt64(&c.id, 1)
	ch := make(chan cdpMsg, 1)
	c.mu.Lock()
	c.pend[id] = ch
	c.mu.Unlock()
	m := map[string]any{"id": id, "method": method}
	if params != nil {
		m["params"] = params
	} else {
		m["params"] = map[string]any{}
	}
	if sess != "" {
		m["sessionId"] = sess
	}
	c.mu.Lock()
	err := c.ws.WriteJSON(m)
	c.mu.Unlock()
	if err != nil {
		return err
	}
	select {
	case r := <-ch:
		if r.Error != nil {
			return errors.New(method + ": " + r.Error.Message)
		}
		if out != nil && len(r.Result) > 0 {
			return json.Unmarshal(r.Result, out)
		}
		return nil
	case <-c.closed:
		return errors.New("크롬 연결이 끊겼습니다")
	case <-time.After(60 * time.Second):
		return errors.New(method + ": 시간 초과")
	}
}

func (c *CDP) WaitEvent(method string, d time.Duration) bool {
	t := time.After(d)
	for {
		select {
		case m := <-c.events:
			if m.Method == method {
				return true
			}
		case <-t:
			return false
		case <-c.closed:
			return false
		}
	}
}

// 페이지에서 JS 실행 → 값
func (c *CDP) Eval(sess, js string) (any, error) {
	var r struct {
		Result struct {
			Value any `json:"value"`
		} `json:"result"`
		ExceptionDetails *struct {
			Text string `json:"text"`
		} `json:"exceptionDetails"`
	}
	err := c.Send(sess, "Runtime.evaluate", map[string]any{"expression": js, "returnByValue": true, "userGesture": true, "awaitPromise": false}, &r)
	if err != nil {
		return nil, err
	}
	if r.ExceptionDetails != nil {
		return nil, errors.New("JS: " + r.ExceptionDetails.Text)
	}
	return r.Result.Value, nil
}

// ---------- 크롬 찾기
func chromeArgsExtra() []string {
	if s := os.Getenv("MB_CHROME_ARGS"); s != "" {
		return strings.Fields(s)
	}
	return nil
}

func findChrome() string {
	if p := os.Getenv("MB_CHROME"); p != "" {
		return p
	}
	for _, p := range chromePaths() {
		if st, err := os.Stat(p); err == nil && !st.IsDir() {
			return p
		}
	}
	for _, n := range []string{"google-chrome", "chromium", "chromium-browser"} {
		if p, err := exec.LookPath(n); err == nil {
			return p
		}
	}
	return ""
}

// 업무도구 화면은 사용자 크롬 새 탭으로 (없으면 엣지, 그것도 없으면 기본 브라우저)
func openTab(u string) {
	if os.Getenv("MB_NO_BROWSER") != "" {
		logf("(시험) 브라우저 안 엶: %s", u)
		return
	}
	if p := findChrome(); p != "" {
		if exec.Command(p, u).Start() == nil {
			return
		}
	}
	openDefault(u)
}

// ---------- ERP 전용 크롬 창
var erpChromeMu sync.Mutex

func erpProfile() string { return filepath.Join(baseDir, "erp-chrome") }

func readDevPort(dir string) string {
	b, err := os.ReadFile(filepath.Join(dir, "DevToolsActivePort"))
	if err != nil {
		return ""
	}
	l := strings.Split(strings.ReplaceAll(string(b), "\r", ""), "\n")
	if len(l) < 2 || l[0] == "" || l[1] == "" {
		return ""
	}
	return "ws://127.0.0.1:" + l[0] + l[1]
}

func launchChrome(dir string, extra []string, startURL string) (*exec.Cmd, string, error) {
	cp := findChrome()
	if cp == "" {
		return nil, "", errors.New("크롬(또는 엣지)을 찾지 못했습니다")
	}
	os.MkdirAll(dir, 0755)
	os.Remove(filepath.Join(dir, "DevToolsActivePort"))
	args := append([]string{"--user-data-dir=" + dir, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--disable-features=Translate"}, extra...)
	args = append(args, chromeArgsExtra()...)
	args = append(args, startURL)
	cmd := exec.Command(cp, args...)
	if err := cmd.Start(); err != nil {
		return nil, "", err
	}
	for i := 0; i < 100; i++ {
		time.Sleep(150 * time.Millisecond)
		if ws := readDevPort(dir); ws != "" {
			return cmd, ws, nil
		}
	}
	cmd.Process.Kill()
	return nil, "", errors.New("크롬이 켜지지 않았습니다")
}

// ---------- ERP 전용 창 지킴이: 발주서 입고창고를 ERP 전체 창고로
// ERP 작성 창은 /api/stock/warehouses?corpId=co-hdc 로 법인 창고만 불러옴 → 이 창에서만 corpId 를 빼서 전체 창고(6곳)가 나오게 함
var (
	keeperMu sync.Mutex
	keeperWS string
)

var whRe = regexp.MustCompile(`^(.*/api/stock/warehouses)\?(.*)$`)

func allWarehousesURL(u string) string {
	m := whRe.FindStringSubmatch(u)
	if m == nil {
		return ""
	}
	q, err := url.ParseQuery(m[2])
	if err != nil || q.Get("corpId") == "" {
		return ""
	}
	q.Del("corpId")
	if e := q.Encode(); e != "" {
		return m[1] + "?" + e
	}
	return m[1]
}

func startKeeper(ws string) {
	keeperMu.Lock()
	if keeperWS == ws {
		keeperMu.Unlock()
		return
	}
	keeperWS = ws
	keeperMu.Unlock()
	c, err := dialCDP(ws)
	if err != nil {
		keeperMu.Lock()
		keeperWS = ""
		keeperMu.Unlock()
		return
	}
	go func() {
		defer func() {
			c.Close()
			keeperMu.Lock()
			if keeperWS == ws {
				keeperWS = ""
			}
			keeperMu.Unlock()
		}()
		attached := map[string]bool{}
		attach := func(tid string) {
			if attached[tid] {
				return
			}
			attached[tid] = true
			go func() {
				var at struct {
					SessionID string `json:"sessionId"`
				}
				if c.Send("", "Target.attachToTarget", map[string]any{"targetId": tid, "flatten": true}, &at) != nil {
					return
				}
				c.Send(at.SessionID, "Fetch.enable", map[string]any{"patterns": []map[string]any{{"urlPattern": "*/api/stock/warehouses*", "requestStage": "Request"}}}, nil)
			}()
		}
		c.Send("", "Target.setDiscoverTargets", map[string]any{"discover": true}, nil)
		for _, t := range pageTargets(c) {
			attach(t.TargetID)
		}
		for {
			select {
			case <-c.closed:
				return
			case m := <-c.events:
				switch m.Method {
				case "Target.targetCreated":
					var p struct {
						TargetInfo targetInfo `json:"targetInfo"`
					}
					json.Unmarshal(m.Params, &p)
					if p.TargetInfo.Type == "page" {
						attach(p.TargetInfo.TargetID)
					}
				case "Target.targetDestroyed":
					var p struct {
						TargetID string `json:"targetId"`
					}
					json.Unmarshal(m.Params, &p)
					delete(attached, p.TargetID)
				case "Fetch.requestPaused":
					var p struct {
						RequestID string `json:"requestId"`
						Request   struct {
							URL string `json:"url"`
						} `json:"request"`
					}
					json.Unmarshal(m.Params, &p)
					args := map[string]any{"requestId": p.RequestID}
					if nu := allWarehousesURL(p.Request.URL); nu != "" && erp.isErp(p.Request.URL) {
						args["url"] = nu
					}
					sess := m.SessionID
					go c.Send(sess, "Fetch.continueRequest", args, nil)
				}
			}
		}
	}()
}

// ERP 전용 크롬에 연결 (안 켜져 있으면 켬)
func erpChrome(launch bool) (*CDP, error) {
	c, ws, err := erpChromeRaw(launch)
	if err == nil {
		startKeeper(ws)
	}
	return c, err
}

func erpChromeRaw(launch bool) (*CDP, string, error) {
	erpChromeMu.Lock()
	defer erpChromeMu.Unlock()
	if ws := readDevPort(erpProfile()); ws != "" {
		if c, err := dialCDP(ws); err == nil {
			return c, ws, nil
		}
	}
	if !launch {
		return nil, "", errors.New("ERP 창이 꺼져 있음")
	}
	_, ws, err := launchChrome(erpProfile(), []string{"--new-window", "--start-maximized"}, "about:blank")
	if err != nil {
		return nil, "", err
	}
	var c *CDP
	for i := 0; i < 20; i++ {
		if c, err = dialCDP(ws); err == nil {
			return c, ws, nil
		}
		time.Sleep(200 * time.Millisecond)
	}
	return nil, "", err
}

type targetInfo struct {
	TargetID string `json:"targetId"`
	Type     string `json:"type"`
	URL      string `json:"url"`
}

func pageTargets(c *CDP) []targetInfo {
	var r struct {
		TargetInfos []targetInfo `json:"targetInfos"`
	}
	c.Send("", "Target.getTargets", nil, &r)
	o := []targetInfo{}
	for _, t := range r.TargetInfos {
		if t.Type == "page" && !strings.HasPrefix(t.URL, "devtools:") && !strings.HasPrefix(t.URL, "chrome-extension:") {
			o = append(o, t)
		}
	}
	return o
}

func pushCookies(c *CDP) {
	cs := []map[string]any{}
	for _, k := range erp.Cookies() {
		cs = append(cs, map[string]any{"name": k.Name, "value": k.Value, "url": erp.Base + "/", "path": "/", "secure": k.Secure, "httpOnly": true, "sameSite": "Lax"})
	}
	if len(cs) > 0 {
		if err := c.Send("", "Storage.setCookies", map[string]any{"cookies": cs}, nil); err != nil {
			logf("ERP 창 쿠키 넣기 실패: %v", err)
		}
	}
}

func pullCookies(c *CDP) int {
	var r struct {
		Cookies []struct {
			Name    string  `json:"name"`
			Value   string  `json:"value"`
			Domain  string  `json:"domain"`
			Secure  bool    `json:"secure"`
			Expires float64 `json:"expires"`
		} `json:"cookies"`
	}
	if c.Send("", "Storage.getCookies", nil, &r) != nil {
		return 0
	}
	host := erp.u.Hostname()
	cs := []ck{}
	for _, k := range r.Cookies {
		d := strings.TrimPrefix(k.Domain, ".")
		if d == host || strings.HasSuffix(host, "."+d) {
			cs = append(cs, ck{Name: k.Name, Value: k.Value, Secure: k.Secure, Expires: k.Expires})
		}
	}
	erp.SetCookies(cs)
	return len(cs)
}

func chromeClearCookies() {
	c, err := erpChrome(false)
	if err != nil {
		return
	}
	defer c.Close()
	c.Send("", "Storage.clearCookies", nil, nil)
}

// ERP 창 한 개(탭)를 잡아서 주소로 보냄 + 앞으로 꺼냄
func erpNavigate(p string) (*CDP, string, string, error) {
	c, err := erpChrome(true)
	if err != nil {
		return nil, "", "", err
	}
	pushCookies(c)
	ts := pageTargets(c)
	var tid string
	if len(ts) > 0 {
		tid = ts[0].TargetID
		for _, t := range ts { // ERP 탭이 있으면 그것
			if erp.isErp(t.URL) {
				tid = t.TargetID
				break
			}
		}
	} else {
		var r struct {
			TargetID string `json:"targetId"`
		}
		if err := c.Send("", "Target.createTarget", map[string]any{"url": "about:blank", "newWindow": true}, &r); err != nil {
			c.Close()
			return nil, "", "", err
		}
		tid = r.TargetID
	}
	var at struct {
		SessionID string `json:"sessionId"`
	}
	if err := c.Send("", "Target.attachToTarget", map[string]any{"targetId": tid, "flatten": true}, &at); err != nil {
		c.Close()
		return nil, "", "", err
	}
	// 창이 내려가 있으면 올림
	var wi struct {
		WindowID int `json:"windowId"`
		Bounds   struct {
			WindowState string `json:"windowState"`
		} `json:"bounds"`
	}
	if c.Send("", "Browser.getWindowForTarget", map[string]any{"targetId": tid}, &wi) == nil && wi.Bounds.WindowState == "minimized" {
		c.Send("", "Browser.setWindowBounds", map[string]any{"windowId": wi.WindowID, "bounds": map[string]any{"windowState": "normal"}}, nil)
		c.Send("", "Browser.setWindowBounds", map[string]any{"windowId": wi.WindowID, "bounds": map[string]any{"windowState": "maximized"}}, nil)
	}
	c.Send("", "Target.activateTarget", map[string]any{"targetId": tid}, nil)
	c.Send(at.SessionID, "Page.bringToFront", nil, nil)
	if err := c.Send(at.SessionID, "Page.navigate", map[string]any{"url": erp.Base + p}, nil); err != nil {
		c.Close()
		return nil, "", "", err
	}
	return c, at.SessionID, tid, nil
}

func erpOpen(p string) error {
	c, _, _, err := erpNavigate(p)
	if err != nil {
		return err
	}
	c.Close()
	return nil
}

type fillReq struct {
	ContractNo string          `json:"contractNo"`
	WoID       string          `json:"woId"`
	Code       string          `json:"code"`
	Pay        json.RawMessage `json:"pay"`
}

var loginURLRe = regexp.MustCompile(`(?i)/login|sign-in`)

// ERP 화면이 뜰 때까지 기다렸다가 업무도구 자료(pay) + hdcUp 코드를 넣음 (Electron 판 injectWhen 과 같음)
func injectWhen(c *CDP, sess, test, code string, pay json.RawMessage, d time.Duration) map[string]any {
	t0 := time.Now()
	time.Sleep(800 * time.Millisecond)
	for time.Since(t0) < d {
		u, err := c.Eval(sess, "location.href")
		if err != nil && strings.Contains(err.Error(), "끊겼") {
			return map[string]any{"ok": false, "error": "ERP 창이 닫혔습니다"}
		}
		if s, _ := u.(string); loginURLRe.MatchString(s) {
			return map[string]any{"ok": false, "error": "ERP 로그인이 필요합니다 (위쪽 ERP 동그라미)"}
		}
		if v, err := c.Eval(sess, test); err == nil && v == true {
			break
		}
		time.Sleep(600 * time.Millisecond)
	}
	time.Sleep(400 * time.Millisecond)
	if len(pay) == 0 {
		pay = json.RawMessage("null")
	}
	if _, err := c.Eval(sess, "window.__HDC_PAY="+string(pay)+";("+code+")();void 0"); err != nil {
		return map[string]any{"ok": false, "error": "ERP 창에 자료를 넣지 못했습니다: " + err.Error()}
	}
	return map[string]any{"ok": true}
}

const modalTest = `(function(){return [].some.call(document.querySelectorAll('div'),function(d){if(getComputedStyle(d).position!=='fixed')return false;return d.querySelector('input[type=file]')&&/현장\s*·\s*거래처/.test(d.innerText)&&[].some.call(d.querySelectorAll('button'),function(b){return b.innerText.trim()==='저장';});});})()`

var woIDRe = regexp.MustCompile(`^wo-[\w-]+$`)

func openFill(o fillReq) map[string]any {
	if s := erp.Status(); s["ok"] != true {
		return map[string]any{"ok": false, "error": s["error"]}
	}
	if o.ContractNo == "" || o.Code == "" {
		return map[string]any{"ok": false, "error": "자료가 없습니다"}
	}
	c, sess, _, err := erpNavigate("/work-orders?tab=new&contract=" + url.QueryEscape(o.ContractNo) + "&returnTo=%2Fwork-orders")
	if err != nil {
		return map[string]any{"ok": false, "error": "ERP 창을 열지 못했습니다: " + err.Error()}
	}
	defer c.Close()
	r := injectWhen(c, sess, modalTest, o.Code, o.Pay, 30*time.Second)
	logf("ERP 작업지시 작성 창 채우기 (%s): %v", o.ContractNo, r["ok"])
	return r
}

func openUpload(o fillReq) map[string]any {
	if s := erp.Status(); s["ok"] != true {
		return map[string]any{"ok": false, "error": s["error"]}
	}
	if !woIDRe.MatchString(o.WoID) || o.Code == "" {
		return map[string]any{"ok": false, "error": "자료가 없습니다"}
	}
	c, sess, _, err := erpNavigate("/work-orders/" + o.WoID)
	if err != nil {
		return map[string]any{"ok": false, "error": "ERP 창을 열지 못했습니다: " + err.Error()}
	}
	defer c.Close()
	r := injectWhen(c, sess, `document.readyState==='complete'&&document.body&&document.body.innerText.length>50`, o.Code, o.Pay, 20*time.Second)
	logf("ERP 작업지시 첨부 올리기 (%s): %v", o.WoID, r["ok"])
	return r
}

// ERP 화면에서 직접 로그인 → 로그인되면 쿠키를 프로그램으로 가져오고 그 탭을 닫음
func webLogin() map[string]any {
	c, sess, tid, err := erpNavigate("/login")
	if err != nil {
		s := erp.Status()
		s["error"] = "ERP 창을 열지 못했습니다: " + err.Error()
		return s
	}
	defer c.Close()
	_ = sess
	t0 := time.Now()
	time.Sleep(1500 * time.Millisecond)
	for time.Since(t0) < 10*time.Minute {
		alive, u := false, ""
		for _, t := range pageTargets(c) {
			if t.TargetID == tid {
				alive, u = true, t.URL
			}
		}
		select {
		case <-c.closed:
			return erp.Status()
		default:
		}
		if !alive {
			break
		}
		if erp.isErp(u) && !strings.Contains(u, "/login") {
			time.Sleep(1200 * time.Millisecond)
			pullCookies(c)
			c.Send("", "Target.closeTarget", map[string]any{"targetId": tid}, nil)
			break
		}
		time.Sleep(700 * time.Millisecond)
	}
	n := pullCookies(c)
	s := erp.Status()
	logf("ERP 화면에서 로그인: 쿠키 %d개, 연결 %v", n, s["ok"])
	return s
}

// ---------- PDF (보이지 않는 크롬, 스크립트 끔)
var pdfMu sync.Mutex
var headRe = regexp.MustCompile(`(?i)<head[^>]*>`)

func makePDF(html string) map[string]any {
	if html == "" {
		return map[string]any{"ok": false, "error": "내용이 없습니다"}
	}
	pdfMu.Lock()
	defer pdfMu.Unlock()
	fail := func(e error) map[string]any {
		logf("PDF 실패: %v", e)
		return map[string]any{"ok": false, "error": "PDF를 만들지 못했습니다: " + e.Error()}
	}
	tmp, err := os.MkdirTemp("", "mboard-pdf-")
	if err != nil {
		return fail(err)
	}
	defer func() { time.Sleep(300 * time.Millisecond); os.RemoveAll(tmp) }()
	csp := `<meta http-equiv="Content-Security-Policy" content="script-src 'none'">`
	if loc := headRe.FindStringIndex(html); loc != nil {
		html = html[:loc[1]] + csp + html[loc[1]:]
	} else {
		html = csp + html
	}
	fp := filepath.Join(tmp, "page.html")
	if err := os.WriteFile(fp, []byte(html), 0600); err != nil {
		return fail(err)
	}
	cmd, ws, err := launchChrome(filepath.Join(tmp, "prof"), []string{"--headless=new", "--disable-gpu", "--hide-scrollbars", "--mute-audio"}, "about:blank")
	if err != nil {
		return fail(err)
	}
	defer func() { cmd.Process.Kill(); cmd.Wait() }()
	c, err := dialCDP(ws)
	if err != nil {
		return fail(err)
	}
	defer c.Close()
	var ts []targetInfo
	for i := 0; i < 20; i++ {
		if ts = pageTargets(c); len(ts) > 0 {
			break
		}
		time.Sleep(150 * time.Millisecond)
	}
	if len(ts) == 0 {
		return fail(errors.New("창 없음"))
	}
	var at struct {
		SessionID string `json:"sessionId"`
	}
	if err := c.Send("", "Target.attachToTarget", map[string]any{"targetId": ts[0].TargetID, "flatten": true}, &at); err != nil {
		return fail(err)
	}
	s := at.SessionID
	c.Send(s, "Emulation.setScriptExecutionDisabled", map[string]any{"value": true}, nil)
	c.Send(s, "Page.enable", nil, nil)
	fu := (&url.URL{Scheme: "file", Path: fileURLPath(fp)}).String()
	if err := c.Send(s, "Page.navigate", map[string]any{"url": fu}, nil); err != nil {
		return fail(err)
	}
	c.WaitEvent("Page.loadEventFired", 20*time.Second)
	time.Sleep(900 * time.Millisecond) // 글꼴·그림
	var r struct {
		Data string `json:"data"`
	}
	if err := c.Send(s, "Page.printToPDF", map[string]any{"printBackground": true, "preferCSSPageSize": true, "paperWidth": 8.27, "paperHeight": 11.69,
		"marginTop": 0.4, "marginBottom": 0.4, "marginLeft": 0.4, "marginRight": 0.4}, &r); err != nil {
		return fail(err)
	}
	b, _ := base64.StdEncoding.DecodeString(r.Data)
	c.Send("", "Browser.close", nil, nil)
	return map[string]any{"ok": true, "b64": r.Data, "bytes": len(b)}
}

func fileURLPath(p string) string {
	p = filepath.ToSlash(p)
	if !strings.HasPrefix(p, "/") {
		p = "/" + p
	}
	return p
}

var _ = fmt.Sprintf
