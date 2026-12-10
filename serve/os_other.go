//go:build !windows

package main

import (
	"os"
	"os/exec"
)

func chromePaths() []string { return nil }
func openDefault(u string)  { exec.Command("xdg-open", u).Start() }

// 시험용(리눅스): 암호화 없이 저장
func protect(b []byte) ([]byte, error) { return append([]byte("PLAIN:"), b...), nil }
func unprotect(b []byte) ([]byte, error) {
	if len(b) > 6 && string(b[:6]) == "PLAIN:" {
		return b[6:], nil
	}
	return nil, os.ErrInvalid
}
func ensureShortcut()    {}
func oldLevelDB() string { return os.Getenv("MB_OLD_LEVELDB") }

func killOthers(name string) {}
