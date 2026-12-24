// Package web holds the page: HTML, CSS and scripts, built into the binary.
package web

import (
	"embed"
	"io/fs"
	"mime"
	"net/http"
)

// On Windows the types of these extensions come from the registry, where
// another program may have set them wrong; browsers then refuse the scripts.
func init() {
	mime.AddExtensionType(".js", "text/javascript; charset=utf-8")
	mime.AddExtensionType(".css", "text/css; charset=utf-8")
	mime.AddExtensionType(".svg", "image/svg+xml")
}

//go:embed static
var files embed.FS

// Handler serves the page at / and its files below it.
func Handler() http.Handler {
	sub, err := fs.Sub(files, "static")
	if err != nil {
		panic(err) // the embedded tree always has static
	}
	fsrv := http.FileServer(http.FS(sub))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Embedded files have no modification time, so ask for a fresh copy:
		// a new binary must never run with an old page.
		w.Header().Set("Cache-Control", "no-store")
		fsrv.ServeHTTP(w, r)
	})
}
