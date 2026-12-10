package main

// 예전 Electron 판(엠보드 업무도구.exe)에 저장된 자료(localStorage)를 이 화면으로 옮김
// %APPDATA%\MboardTool\Local Storage\leveldb (출처 file://) 를 임시 폴더로 복사해 읽음

import (
	"bytes"
	"io"
	"os"
	"path/filepath"
	"unicode/utf16"

	"github.com/syndtr/goleveldb/leveldb"
	"github.com/syndtr/goleveldb/leveldb/opt"
)

func decLS(b []byte) (string, bool) {
	if len(b) == 0 {
		return "", false
	}
	switch b[0] {
	case 1: // latin1
		r := make([]rune, len(b)-1)
		for i, c := range b[1:] {
			r[i] = rune(c)
		}
		return string(r), true
	case 0: // UTF-16LE
		b = b[1:]
		u := make([]uint16, len(b)/2)
		for i := range u {
			u[i] = uint16(b[2*i]) | uint16(b[2*i+1])<<8
		}
		return string(utf16.Decode(u)), true
	}
	return "", false
}

func migrateOld() map[string]any {
	src := oldLevelDB()
	if src == "" {
		return map[string]any{"ok": true, "items": map[string]string{}, "note": "없음"}
	}
	if _, err := os.Stat(src); err != nil {
		return map[string]any{"ok": true, "items": map[string]string{}, "note": "예전 자료 없음"}
	}
	tmp, err := os.MkdirTemp("", "mboard-old-")
	if err != nil {
		return map[string]any{"ok": false, "error": err.Error()}
	}
	defer os.RemoveAll(tmp)
	ents, _ := os.ReadDir(src)
	for _, e := range ents {
		if e.IsDir() || e.Name() == "LOCK" {
			continue
		}
		in, err := os.Open(filepath.Join(src, e.Name()))
		if err != nil {
			continue
		}
		out, _ := os.Create(filepath.Join(tmp, e.Name()))
		io.Copy(out, in)
		in.Close()
		out.Close()
	}
	db, err := leveldb.OpenFile(tmp, &opt.Options{ReadOnly: true, ErrorIfMissing: true})
	if err != nil {
		logf("예전 자료 읽기 실패: %v", err)
		return map[string]any{"ok": false, "error": "예전 자료를 읽지 못했습니다: " + err.Error()}
	}
	defer db.Close()
	pre := []byte("_file://\x00")
	items := map[string]string{}
	it := db.NewIterator(nil, nil)
	for it.Next() {
		k := it.Key()
		if !bytes.HasPrefix(k, pre) {
			continue
		}
		key, ok1 := decLS(k[len(pre):])
		val, ok2 := decLS(it.Value())
		if ok1 && ok2 && key != "mb_app_latest" {
			items[key] = val
		}
	}
	it.Release()
	logf("예전 자료 %d건 읽음", len(items))
	return map[string]any{"ok": true, "items": items}
}
