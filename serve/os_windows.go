//go:build windows

package main

import (
	"encoding/base64"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"unicode/utf16"
	"unsafe"

	"golang.org/x/sys/windows"
)

func chromePaths() []string {
	pf, pf86, la := os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("LOCALAPPDATA")
	return []string{
		filepath.Join(pf, `Google\Chrome\Application\chrome.exe`),
		filepath.Join(pf86, `Google\Chrome\Application\chrome.exe`),
		filepath.Join(la, `Google\Chrome\Application\chrome.exe`),
		filepath.Join(pf86, `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(pf, `Microsoft\Edge\Application\msedge.exe`),
	}
}

func hidden(c *exec.Cmd) *exec.Cmd {
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
	return c
}

func killOthers(name string) {
	out, err := hidden(exec.Command("taskkill", "/F", "/IM", name, "/FI", "PID ne "+strconv.Itoa(os.Getpid()))).CombinedOutput()
	logf("taskkill %s: %v %s", name, err, strings.TrimSpace(string(out)))
}

func openDefault(u string) {
	hidden(exec.Command("rundll32", "url.dll,FileProtocolHandler", u)).Start()
}

// 윈도우 DPAPI: 이 PC 이 사용자만 풀 수 있음
func protect(b []byte) ([]byte, error) {
	in := windows.DataBlob{Size: uint32(len(b)), Data: &b[0]}
	var out windows.DataBlob
	if err := windows.CryptProtectData(&in, nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out); err != nil {
		return nil, err
	}
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(out.Data)))
	return append([]byte(nil), unsafe.Slice(out.Data, out.Size)...), nil
}

func unprotect(b []byte) ([]byte, error) {
	if len(b) == 0 {
		return nil, os.ErrInvalid
	}
	in := windows.DataBlob{Size: uint32(len(b)), Data: &b[0]}
	var out windows.DataBlob
	if err := windows.CryptUnprotectData(&in, nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out); err != nil {
		return nil, err
	}
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(out.Data)))
	return append([]byte(nil), unsafe.Slice(out.Data, out.Size)...), nil
}

// 바탕화면 바로가기 「엠보드 업무도구」 (없거나 다른 프로그램(예전 exe)을 가리키면 이 exe 로 바꿈)
func ensureShortcut() {
	if os.Getenv("MB_NO_SHORTCUT") != "" {
		return
	}
	exe, err := os.Executable()
	if err != nil {
		return
	}
	dir := filepath.Dir(exe)
	ico := filepath.Join(dir, "mboard.ico")
	ps := `$d=[Environment]::GetFolderPath('Desktop');$p=Join-Path $d '엠보드 업무도구.lnk';$t='` + psq(exe) + `';$i='` + psq(ico) + `';` +
		`if(-not (Test-Path -LiteralPath $i)){$i=$t};$w=New-Object -ComObject WScript.Shell;` +
		`if((Test-Path -LiteralPath $p) -and ($w.CreateShortcut($p).TargetPath -ieq $t)){return};` +
		`$s=$w.CreateShortcut($p);$s.TargetPath=$t;$s.Arguments='serve';$s.WorkingDirectory='` + psq(dir) + `';` +
		`$s.IconLocation=$i+',0';$s.Description='엠보드 업무도구';$s.Save();'made'`
	u := utf16.Encode([]rune(ps))
	b := make([]byte, len(u)*2)
	for i, x := range u {
		b[i*2], b[i*2+1] = byte(x), byte(x>>8)
	}
	out, err := hidden(exec.Command("powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", base64.StdEncoding.EncodeToString(b))).CombinedOutput()
	if err != nil {
		logf("바로가기 만들기 실패: %v %s", err, out)
	} else if len(out) > 0 {
		logf("바탕화면 바로가기 만듦: 엠보드 업무도구")
	}
}

func psq(s string) string {
	o := ""
	for _, r := range s {
		if r == '\'' {
			o += "''"
		} else {
			o += string(r)
		}
	}
	return o
}

func oldLevelDB() string {
	if p := os.Getenv("MB_OLD_LEVELDB"); p != "" {
		return p
	}
	return filepath.Join(os.Getenv("APPDATA"), "MboardTool", "Local Storage", "leveldb")
}
