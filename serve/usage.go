package main

// 사용로그 (V.1-6~, 2026-12-14 사용자 요청): 업무도구를 누가 언제 어떤 메뉴를 썼는지 구글 시트 '엠보드_사용로그' 탭으로 보냄
// 화면(ui.js) → POST /mb/usage → 이 폴더 usage-queue.jsonl 에 한 줄 → Apps Script 웹 앱으로 묶어서 보냄
// 큐비클 프로그램과 같은 시트 · 같은 웹 앱 주소. 엠보드 암호 글자(usageToken)로 보내면 시트 코드가 '엠보드_사용로그' 탭에 씀
// 인터넷이 끊기거나 시트가 받지 않으면 파일에 남아 있다가 2분마다 · 다음 기록 때 다시 보냄.

import (
	"bufio"
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

var (
	usageURL   = envOr("MB_USAGE_URL", "https://script.google.com/macros/s/AKfycbxzOZpdEYadXrqwAAGsO0rEYmyz9RMVsuNZHinAtz34uFNrVgpIfZp_ppAOjdF5Kns/exec") // 큐비클 프로그램 사용로그 시트의 Apps Script 웹 앱
	usageToken = "mb-787e2151a94a380387427d64"                                                                                                            // 시트 코드 TOKENS 에 '엠보드_사용로그' 로 적힌 글자와 같아야 함
)

var (
	usageMu      sync.Mutex // 대기 파일
	usageSending sync.Mutex // 한 번에 하나만 보냄
	usageWhoMu   sync.Mutex
	usageWho     string
	usageWhoAt   time.Time
)

func envOr(k, d string) string {
	if v, ok := os.LookupEnv(k); ok {
		return v
	}
	return d
}

func usageFile() string { return filepath.Join(baseDir, "usage-queue.jsonl") }

// 사용자 이름 = ERP 로그인 이름 (큐비클 프로그램과 같게 직급 없이). 모르면 "" → 쌓아 두고 기다림
func usageUser() string {
	usageWhoMu.Lock()
	defer usageWhoMu.Unlock()
	if usageWho != "" && time.Since(usageWhoAt) < 6*time.Hour {
		return usageWho
	}
	if usageWho == "" && !usageWhoAt.IsZero() && time.Since(usageWhoAt) < time.Minute {
		return ""
	}
	usageWhoAt = time.Now()
	n := ""
	if r := erp.retry401("GET", "/api/my-page", nil, false); r.OK {
		emp := jget(r.J, "employee")
		n = firstNon(strings.TrimSpace(jstr(emp, "displayName")), strings.TrimSpace(jstr(emp, "name")), strings.TrimSpace(jstr(jget(r.J, "account"), "name")))
	}
	if n == "" {
		if r := erp.call("GET", "/api/admin/access/me", nil, false); r.OK {
			a := r.J
			for _, k := range []string{"access", "user"} {
				if v := jget(r.J, k); v != nil {
					a = v
					break
				}
			}
			n = strings.TrimSpace(jstr(a, "name"))
		}
	}
	if n != "" {
		usageWho = n
	}
	return usageWho
}

// 화면에서 온 기록 한 줄
func ulog(menu, action, detail string, min any) {
	if usageURL == "" || baseDir == "" {
		return
	}
	menu, action, detail = strings.TrimSpace(menu), strings.TrimSpace(action), strings.TrimSpace(detail)
	if menu == "" || action == "" {
		return
	}
	menu, action, detail = cut(menu, 60), cut(action, 80), cut(detail, 300)
	if f, ok := min.(float64); !ok || f < 0 || f > 24*60 {
		min = ""
	}
	pc, _ := os.Hostname()
	row := map[string]any{"id": randHex(12), "at": time.Now().Format("2006-01-02 15:04:05"), "user": "", "pc": pc, "ver": VERSION, "menu": menu, "action": action, "detail": detail, "min": min}
	b, _ := json.Marshal(row)
	usageMu.Lock()
	p := usageFile()
	if st, err := os.Stat(p); err == nil && st.Size() > 5<<20 { // 너무 오래 못 보냈으면 옛것부터 버림
		usageTrim(p, 2000)
	}
	if f, err := os.OpenFile(p, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644); err == nil {
		f.Write(append(b, '\n'))
		f.Close()
	}
	usageMu.Unlock()
	go usageFlush()
}

func cut(s string, n int) string {
	r := []rune(s)
	if len(r) > n {
		return string(r[:n])
	}
	return s
}

// 뒤쪽 n줄만 남김 (usageMu 잡은 채로 부름)
func usageTrim(p string, n int) {
	L := usageLines(p)
	if len(L) > n {
		L = L[len(L)-n:]
	}
	os.WriteFile(p, []byte(strings.Join(L, "\n")+"\n"), 0o644)
}

func usageLines(p string) []string {
	f, err := os.Open(p)
	if err != nil {
		return nil
	}
	defer f.Close()
	L := []string{}
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 64<<10), 1<<20)
	for sc.Scan() {
		if t := strings.TrimSpace(sc.Text()); t != "" {
			L = append(L, t)
		}
	}
	return L
}

var usageLastErr string

func usageFlush() {
	if usageURL == "" || baseDir == "" || erp == nil {
		return
	}
	if !usageSending.TryLock() {
		return
	}
	defer usageSending.Unlock()
	for round := 0; round < 20; round++ {
		usageMu.Lock()
		L := usageLines(usageFile())
		usageMu.Unlock()
		if len(L) == 0 {
			return
		}
		if len(L) > 200 {
			L = L[:200]
		}
		who := usageUser()
		if who == "" { // ERP 로그인 전: 이름을 알 때까지 기다림
			return
		}
		rows := []any{}
		for _, t := range L {
			var o map[string]any
			if json.Unmarshal([]byte(t), &o) != nil {
				continue
			}
			if s, _ := o["user"].(string); s == "" {
				o["user"] = who
			}
			rows = append(rows, o)
		}
		body, _ := json.Marshal(map[string]any{"token": usageToken, "rows": rows})
		cl := &http.Client{Timeout: 30 * time.Second}
		res, err := cl.Post(usageURL, "application/json", bytes.NewReader(body)) // Apps Script는 302로 결과 주소를 줌 → 따라가서 읽음
		if err != nil {
			usageNote("사용로그 보내기 실패: " + err.Error())
			return
		}
		rb, _ := io.ReadAll(io.LimitReader(res.Body, 1<<16))
		res.Body.Close()
		var r map[string]any
		if json.Unmarshal(rb, &r) != nil || r["ok"] != true {
			usageNote("사용로그를 시트가 받지 않음: " + cut(strings.TrimSpace(string(rb)), 200)) // error:token = 시트 코드가 예전 것 (엠보드 글자 없음)
			return
		}
		usageNote("")
		// 보낸 줄만 지움 (보내는 동안 새로 쌓인 줄은 남김)
		usageMu.Lock()
		now := usageLines(usageFile())
		if len(now) >= len(L) {
			now = now[len(L):]
		} else {
			now = nil
		}
		if len(now) == 0 {
			os.Remove(usageFile())
		} else {
			os.WriteFile(usageFile(), []byte(strings.Join(now, "\n")+"\n"), 0o644)
		}
		usageMu.Unlock()
	}
}

// 같은 실패를 log.txt 에 계속 쓰지 않게
func usageNote(s string) {
	if s == usageLastErr {
		return
	}
	usageLastErr = s
	if s == "" {
		logf("사용로그 보내기 다시 됨")
	} else {
		logf("%s", s)
	}
}

// 켜 있는 동안 2분마다 못 보낸 것 다시 보냄
func usageLoop() {
	if usageURL == "" {
		return
	}
	time.Sleep(20 * time.Second)
	for {
		usageFlush()
		time.Sleep(2 * time.Minute)
	}
}
