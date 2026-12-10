package main

import (
	"os"

	"github.com/syndtr/goleveldb/leveldb"
)

func main() {
	db, err := leveldb.OpenFile(os.Args[1], nil)
	if err != nil {
		panic(err)
	}
	k := func(s string) []byte { return append([]byte("_file://\x00\x01"), s...) }
	db.Put(k("mboard-bookmarks"), []byte("\x01[\"a\",\"b\"]"), nil)
	// UTF-16 값 (한글)
	u := []byte{0}
	for _, r := range "마포 도잠" {
		u = append(u, byte(r), byte(r>>8))
	}
	db.Put(k("mboard-site"), u, nil)
	db.Put(k("mb_app_latest"), []byte("\x01{}"), nil)
	db.Put([]byte("META:file://"), []byte("x"), nil)
	db.Close()
}
