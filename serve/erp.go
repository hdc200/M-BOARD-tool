package main

// ERP 연결: 프로그램이 ERP 계정으로 로그인해 쿠키를 들고 있음 (큐비클 프로그램과 같은 방식)
// 계정 순서: 이 폴더 erp-account.dat(윈도우 암호화) → 없고 erp-account.off 도 없으면 큐비클 프로그램 erp-account.json

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

type ERP struct {
	Base   string
	u      *url.URL
	mu     sync.Mutex // jar 교체
	client *http.Client
	stMu   sync.Mutex
}

type acct struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	At       string `json:"at,omitempty"`
	src      string
}

func NewERP() *ERP {
	b := strings.TrimRight(os.Getenv("MB_ERP_BASE"), "/")
	if b == "" {
		b = "https://erp.hdc200.co.kr"
	}
	u, _ := url.Parse(b)
	e := &ERP{Base: b, u: u}
	e.ResetSession()
	return e
}

func (e *ERP) ResetSession() {
	jar, _ := cookiejar.New(nil)
	e.mu.Lock()
	e.client = &http.Client{Jar: jar, Timeout: 40 * time.Second}
	e.mu.Unlock()
}

func (e *ERP) cl() *http.Client { e.mu.Lock(); defer e.mu.Unlock(); return e.client }

func (e *ERP) isErp(s string) bool { return s == e.Base || strings.HasPrefix(s, e.Base+"/") }

type erpResp struct {
	Status int
	OK     bool
	J      any
	Err    string
}

func (e *ERP) call(method, p string, body any, hasBody bool) erpResp {
	var rd io.Reader
	if hasBody {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, e.Base+p, rd)
	if err != nil {
		return erpResp{Err: err.Error()}
	}
	if hasBody {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", e.Base)
	req.Header.Set("Referer", e.Base+"/")
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 MboardTool")
	r, err := e.cl().Do(req)
	if err != nil {
		return erpResp{Err: err.Error()}
	}
	defer r.Body.Close()
	t, _ := io.ReadAll(io.LimitReader(r.Body, 100<<20))
	var j any
	if json.Unmarshal(t, &j) != nil {
		j = nil
	}
	return erpResp{Status: r.StatusCode, OK: r.StatusCode >= 200 && r.StatusCode < 300, J: j}
}

func jget(j any, k string) any {
	if m, ok := j.(map[string]any); ok {
		return m[k]
	}
	return nil
}
func jstr(j any, k string) string {
	if s, ok := jget(j, k).(string); ok {
		return s
	}
	return ""
}
func errMsg(r erpResp) string {
	for _, k := range []string{"message", "error", "code"} {
		if s := jstr(r.J, k); s != "" {
			return s
		}
	}
	if r.Err != "" {
		return r.Err
	}
	return fmt.Sprintf("HTTP %d", r.Status)
}

// ---------- 계정
func (e *ERP) acctPath() string { return filepath.Join(baseDir, "erp-account.dat") }
func (e *ERP) offPath() string  { return filepath.Join(baseDir, "erp-account.off") }

func cubicleCandidates() []string {
	if p := os.Getenv("MB_CUBICLE_ACCT"); p != "" {
		return []string{p}
	}
	h, _ := os.UserHomeDir()
	c := []string{filepath.Join(baseDir, "..", "큐비클프로그램", "erp-account.json")}
	for _, d := range []string{filepath.Join(h, "Desktop"), filepath.Join(h, "OneDrive", "Desktop"), filepath.Join(h, "OneDrive", "바탕 화면")} {
		c = append(c, filepath.Join(d, "큐비클프로그램", "erp-account.json"))
	}
	return c
}

func readCubicle() *acct {
	for _, p := range cubicleCandidates() {
		b, err := os.ReadFile(p)
		if err != nil {
			continue
		}
		var m map[string]any
		if json.Unmarshal(bytes.TrimPrefix(b, []byte("\xef\xbb\xbf")), &m) != nil {
			continue
		}
		pick := func(ks ...string) string {
			for _, k := range ks {
				if s, ok := m[k].(string); ok && s != "" {
					return s
				}
			}
			return ""
		}
		a := &acct{Email: pick("email", "id", "username", "user"), Password: pick("password", "pw", "pass"), src: "큐비클"}
		if a.Email != "" && a.Password != "" {
			return a
		}
	}
	return nil
}

func (e *ERP) readAcct() *acct {
	if b, err := os.ReadFile(e.acctPath()); err == nil {
		if t, err := unprotect(b); err == nil {
			var a acct
			if json.Unmarshal(t, &a) == nil && a.Email != "" && a.Password != "" {
				a.src = "저장"
				return &a
			}
		}
	}
	if _, err := os.Stat(e.offPath()); err == nil {
		return nil // 로그아웃·RESET 했으면 큐비클 계정 안 씀
	}
	return readCubicle()
}

func (e *ERP) saveAcct(email, pw string) bool {
	b, _ := json.Marshal(acct{Email: email, Password: pw, At: time.Now().Format(time.RFC3339)})
	enc, err := protect(b)
	if err != nil {
		logf("계정 저장 실패(암호화): %v", err)
		return false
	}
	if os.WriteFile(e.acctPath(), enc, 0600) != nil {
		return false
	}
	os.Remove(e.offPath())
	return true
}

func (e *ERP) dropAcct() {
	os.Remove(e.acctPath())
	os.WriteFile(e.offPath(), []byte("logout "+time.Now().Format(time.RFC3339)), 0644)
}

// ---------- 로그인
func (e *ERP) signIn(email, pw string) (bool, string) {
	r := e.call("POST", "/api/auth/sign-in/email", map[string]any{"email": email, "password": pw, "rememberMe": true}, true)
	if r.OK {
		return true, ""
	}
	m := errMsg(r)
	if r.Status == 401 || regexp.MustCompile(`(?i)invalid|password|credential`).MatchString(m) {
		return false, "이메일 또는 비밀번호가 맞지 않습니다."
	}
	if r.Status == 0 {
		return false, "ERP에 연결하지 못했습니다 (인터넷 확인): " + m
	}
	return false, "ERP 로그인 실패: " + m
}

func (e *ERP) me() map[string]any {
	r := e.call("GET", "/api/admin/access/me", nil, false)
	if !r.OK {
		s := map[string]any{"ok": false, "status": r.Status, "error": ""}
		if r.Status == 0 {
			s["error"] = "ERP에 연결하지 못했습니다 (인터넷 확인): " + r.Err
		}
		return s
	}
	a := r.J
	for _, k := range []string{"access", "user"} {
		if v := jget(r.J, k); v != nil {
			a = v
			break
		}
	}
	name := strings.TrimSpace(strings.Join(nonEmpty(jstr(a, "name"), firstNon(jstr(a, "jobTitleName"), jstr(a, "title"))), " "))
	return map[string]any{"ok": true, "name": name, "email": jstr(a, "email")}
}

func nonEmpty(s ...string) []string {
	o := []string{}
	for _, x := range s {
		if x != "" {
			o = append(o, x)
		}
	}
	return o
}
func firstNon(s ...string) string {
	for _, x := range s {
		if x != "" {
			return x
		}
	}
	return ""
}

// 로그인 확인 → 끊겼으면 저장한 계정으로 다시 로그인
func (e *ERP) Status() map[string]any {
	e.stMu.Lock()
	defer e.stMu.Unlock()
	a := e.readAcct()
	s := e.me()
	if s["ok"] != true && s["status"] != 0 && a != nil {
		ok, msg := e.signIn(a.Email, a.Password)
		if ok {
			s = e.me()
			if s["ok"] == true && a.src == "큐비클" {
				logf("큐비클 프로그램 계정으로 ERP 연결: %s", a.Email)
			}
		} else {
			s["error"] = msg
		}
	}
	if s["ok"] != true && s["error"] == "" {
		if a != nil {
			s["error"] = "ERP 로그인이 끊겼습니다. [다시 연결]을 누르세요."
		} else {
			s["error"] = "ERP 로그인이 필요합니다."
		}
	}
	s["saved"] = a != nil
	if s["email"] == nil || s["email"] == "" {
		if a != nil {
			s["email"] = a.Email
		} else {
			s["email"] = ""
		}
	}
	return s
}

func (e *ERP) Login(email, pw string, remember bool) map[string]any {
	email = strings.TrimSpace(email)
	if email == "" || pw == "" {
		return map[string]any{"ok": false, "error": "이메일과 비밀번호를 넣으세요."}
	}
	ok, msg := e.signIn(email, pw)
	if !ok {
		s := e.Status()
		s["ok"] = false
		s["error"] = msg
		return s
	}
	if remember {
		e.saveAcct(email, pw)
	} else {
		os.Remove(e.acctPath())
		os.WriteFile(e.offPath(), []byte("nosave"), 0644)
	}
	logf("ERP 로그인: %s (저장 %v)", email, remember)
	return e.Status()
}

func (e *ERP) Logout() map[string]any {
	e.dropAcct()
	e.call("POST", "/api/auth/sign-out", map[string]any{}, true)
	e.ResetSession()
	chromeClearCookies()
	logf("ERP 로그아웃 · 저장 계정 지움")
	return e.Status()
}

func (e *ERP) retry401(method, p string, body any, has bool) erpResp {
	r := e.call(method, p, body, has)
	if r.Status == 401 {
		if s := e.Status(); s["ok"] == true {
			r = e.call(method, p, body, has)
		}
	}
	return r
}

func (e *ERP) APIGet(p string) (any, error) {
	if !strings.HasPrefix(p, "/api/") || strings.Contains(p, "..") {
		return nil, errors.New("허용되지 않은 주소")
	}
	r := e.retry401("GET", p, nil, false)
	if !r.OK {
		if r.Status == 401 {
			return nil, errors.New("ERP 로그인이 필요합니다")
		}
		return nil, errors.New(errMsg(r))
	}
	return r.J, nil
}

var calRe = regexp.MustCompile(`^/api/groupware/calendar-events(/[A-Za-z0-9._~%-]+)?(\?[A-Za-z0-9=&_.:%-]*)?$`)

func (e *ERP) Cal(method, p string, body any, has bool) (any, error) {
	method = strings.ToUpper(method)
	if method == "" {
		method = "GET"
	}
	bad := errors.New("허용되지 않은 요청")
	if (method != "GET" && method != "POST" && method != "PATCH" && method != "DELETE") || !calRe.MatchString(p) {
		return nil, bad
	}
	if method == "POST" && strings.Contains(p, "calendar-events/") {
		return nil, bad
	}
	if (method == "PATCH" || method == "DELETE") && !regexp.MustCompile(`calendar-events/[^?]+$`).MatchString(p) {
		return nil, bad
	}
	if method == "GET" || method == "DELETE" {
		has = false
	}
	r := e.retry401(method, p, body, has)
	if !r.OK {
		switch r.Status {
		case 401:
			return nil, errors.New("ERP 로그인이 필요합니다")
		case 403:
			return nil, errors.New("권한이 없습니다 (ERP에서 이 일정을 고칠 수 없는 계정)")
		}
		if m := firstNon(jstr(r.J, "error"), jstr(r.J, "message"), r.Err); m != "" {
			return nil, errors.New(m)
		}
		return nil, fmt.Errorf("요청에 실패했습니다 (%d)", r.Status)
	}
	if r.J == nil {
		return map[string]any{}, nil
	}
	return r.J, nil
}

// ---------- 크롬 창과 쿠키 주고받기
type ck struct {
	Name, Value string
	Secure      bool
	Expires     float64
}

func (e *ERP) Cookies() []ck {
	o := []ck{}
	for _, c := range e.cl().Jar.Cookies(e.u) {
		o = append(o, ck{Name: c.Name, Value: c.Value, Secure: e.u.Scheme == "https"})
	}
	return o
}

func (e *ERP) SetCookies(cs []ck) {
	hc := []*http.Cookie{}
	for _, c := range cs {
		x := &http.Cookie{Name: c.Name, Value: c.Value, Path: "/", Secure: c.Secure, HttpOnly: true}
		if c.Expires > 0 {
			x.Expires = time.Unix(int64(c.Expires), 0)
		}
		hc = append(hc, x)
	}
	e.cl().Jar.SetCookies(e.u, hc)
}
