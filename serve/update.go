// 프로그램 자동 업데이트 (큐비클 프로그램·도구모음과 같은 방식, V.1-5~)
//
//   - 켜질 때(몇 초 뒤)와 6시간마다 GitHub 의 download/mboard/latest.json 을 확인
//     {"version":"V.1-5","file":"mboard_V1-5.exe","size":…,"sha256":"…","notes":"…"}
//   - 더 새 판이면 화면(크롬 탭)에 팝업 → [지금 업데이트]
//   - 새 exe 를 mboard.exe.download 로 받아 크기·SHA-256 확인 → 지금 exe 를 mboard.exe.old 로, 새 것을 mboard.exe 로
//     → 새 mboard.exe serve --after-update 를 켜고 이 프로그램은 끔 (바탕화면 아이콘·바로가기 그대로)
//   - 열려 있던 화면은 새 판이 켜지면 저절로 새로고침
//   - 예전 Electron 판이 보는 download/latest.json 과는 다른 파일 (섞이지 않게)
package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

const defaultUpdateURL = "https://raw.githubusercontent.com/hdc200/M-BOARD-tool/main/download/mboard/latest.json"

func updateURL() string {
	if u := os.Getenv("MB_UPDATE_URL"); u != "" { // 시험용
		return u
	}
	return defaultUpdateURL
}

type latestInfo struct {
	Version string `json:"version"`
	File    string `json:"file"`
	Size    int64  `json:"size"`
	SHA256  string `json:"sha256"`
	Notes   string `json:"notes"`
}

var upd struct {
	sync.Mutex
	last    *latestInfo
	lastAt  time.Time
	lastErr string
	state   string // "", "down", "swap", "done", "err"
	got     int64
	total   int64
	msg     string
}

// "V.1-5" → [1 5]
func verParts(v string) []int {
	var out []int
	for _, s := range regexp.MustCompile(`\d+`).FindAllString(v, -1) {
		n, _ := strconv.Atoi(s)
		out = append(out, n)
	}
	return out
}

func isNewer(a, b string) bool {
	pa, pb := verParts(a), verParts(b)
	for i := 0; i < len(pa) || i < len(pb); i++ {
		x, y := 0, 0
		if i < len(pa) {
			x = pa[i]
		}
		if i < len(pb) {
			y = pb[i]
		}
		if x != y {
			return x > y
		}
	}
	return false
}

func fetchLatest(force bool) (*latestInfo, string) {
	upd.Lock()
	if !force && upd.last != nil && time.Since(upd.lastAt) < 10*time.Minute {
		li := upd.last
		upd.Unlock()
		return li, ""
	}
	upd.Unlock()
	c := &http.Client{Timeout: 20 * time.Second}
	u := updateURL()
	if force {
		u += "?t=" + strconv.FormatInt(time.Now().Unix(), 10)
	}
	r, err := c.Get(u)
	if err != nil {
		return nil, "업데이트 정보를 받지 못했어요. 인터넷 연결을 확인해 주세요."
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return nil, fmt.Sprintf("업데이트 정보를 받지 못했어요 (HTTP %d)", r.StatusCode)
	}
	var li latestInfo
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&li); err != nil || li.Version == "" || li.File == "" {
		return nil, "업데이트 정보 형식이 이상해요."
	}
	upd.Lock()
	upd.last, upd.lastAt, upd.lastErr = &li, time.Now(), ""
	upd.Unlock()
	return &li, ""
}

// 화면에 줄 확인 결과
func updCheck(force bool) map[string]any {
	out := map[string]any{"current": VERSION, "newer": false}
	li, e := fetchLatest(force)
	if e != "" {
		out["error"] = e
		return out
	}
	out["latest"], out["notes"] = li.Version, li.Notes
	out["newer"] = isNewer(li.Version, VERSION)
	return out
}

func updStatus() map[string]any {
	upd.Lock()
	defer upd.Unlock()
	return map[string]any{"state": upd.state, "got": upd.got, "total": upd.total, "msg": upd.msg}
}

func setUpd(state, msg string) {
	upd.Lock()
	upd.state, upd.msg = state, msg
	upd.Unlock()
	if msg != "" {
		logf("업데이트: %s", msg)
	}
}

// [지금 업데이트]
func updApply() map[string]any {
	upd.Lock()
	busy := upd.state == "down" || upd.state == "swap" || upd.state == "done"
	upd.Unlock()
	if busy {
		return map[string]any{"ok": true}
	}
	li, e := fetchLatest(true)
	if e != "" {
		return map[string]any{"ok": false, "error": e}
	}
	if !isNewer(li.Version, VERSION) {
		return map[string]any{"ok": false, "error": "이미 최신 버전이에요 (" + VERSION + ")."}
	}
	setUpd("down", "")
	go func() {
		if err := applyUpdate(li); err != nil {
			setUpd("err", err.Error())
		}
	}()
	return map[string]any{"ok": true}
}

func applyUpdate(li *latestInfo) error {
	exe, err := os.Executable()
	if err != nil {
		return errors.New("프로그램 위치를 알 수 없어요")
	}
	if p, err := filepath.EvalSymlinks(exe); err == nil {
		exe = p
	}
	base := strings.TrimSuffix(updateURL(), "latest.json")
	if i := strings.Index(base, "?"); i >= 0 {
		base = base[:i]
	}
	if strings.ContainsAny(li.File, `/\`) || strings.Contains(li.File, "..") {
		return errors.New("업데이트 파일 이름이 이상해요")
	}
	c := &http.Client{Timeout: 15 * time.Minute}
	r, err := c.Get(base + li.File)
	if err != nil {
		return errors.New("새 버전을 받지 못했어요. 인터넷 연결을 확인해 주세요.")
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return fmt.Errorf("새 버전을 받지 못했어요 (HTTP %d)", r.StatusCode)
	}
	dl := exe + ".download"
	f, err := os.Create(dl)
	if err != nil {
		return errors.New("새 버전을 저장하지 못했어요 (폴더 쓰기 권한 확인)")
	}
	upd.Lock()
	upd.total, upd.got = li.Size, 0
	upd.Unlock()
	h := sha256.New()
	buf := make([]byte, 64<<10)
	var n int64
	for {
		k, rerr := r.Body.Read(buf)
		if k > 0 {
			f.Write(buf[:k])
			h.Write(buf[:k])
			n += int64(k)
			upd.Lock()
			upd.got = n
			upd.Unlock()
		}
		if rerr == io.EOF {
			break
		}
		if rerr != nil {
			f.Close()
			os.Remove(dl)
			return errors.New("받는 도중 끊겼어요. 다시 해 주세요.")
		}
	}
	f.Close()
	if li.Size > 0 && n != li.Size {
		os.Remove(dl)
		return fmt.Errorf("받은 파일 크기가 맞지 않아요 (%d / %d)", n, li.Size)
	}
	if li.SHA256 != "" && !strings.EqualFold(hex.EncodeToString(h.Sum(nil)), li.SHA256) {
		os.Remove(dl)
		return errors.New("받은 파일 검사값(SHA-256)이 맞지 않아요")
	}
	os.Chmod(dl, 0o755)
	setUpd("swap", "새 버전 "+li.Version+"으로 바꾸는 중")
	old := exe + ".old"
	os.Remove(old)
	if err := os.Rename(exe, old); err != nil {
		os.Remove(dl)
		return errors.New("지금 프로그램 파일을 바꾸지 못했어요")
	}
	if err := os.Rename(dl, exe); err != nil {
		os.Rename(old, exe)
		return errors.New("새 프로그램 파일을 넣지 못했어요")
	}
	cmd := exec.Command(exe, "serve", "--after-update")
	cmd.Dir = baseDir
	if err := cmd.Start(); err != nil {
		os.Rename(exe, dl)
		os.Rename(old, exe)
		return errors.New("새 버전을 켜지 못해 예전 버전으로 되돌렸어요")
	}
	setUpd("done", "새 버전 "+li.Version+"을 켰어요")
	go func() { time.Sleep(300 * time.Millisecond); quit() }()
	return nil
}

// 켜질 때: 지난 업데이트에서 남은 파일 정리
func cleanupOld() {
	if exe, err := os.Executable(); err == nil {
		for i := 0; i < 10; i++ { // 예전 판이 막 꺼지는 중일 수 있음
			if err := os.Remove(exe + ".old"); err == nil || os.IsNotExist(err) {
				break
			}
			time.Sleep(time.Second)
		}
		os.Remove(exe + ".download")
	}
}

// 뒤에서 미리 확인 (화면 팝업은 화면이 직접 물어봄 — 여기서는 기록만)
func updateLoop() {
	time.Sleep(8 * time.Second)
	for {
		if res := updCheck(true); res["newer"] == true {
			logf("업데이트: 새 버전 %v 있음 (지금 %s)", res["latest"], VERSION)
		}
		time.Sleep(6 * time.Hour)
	}
}
