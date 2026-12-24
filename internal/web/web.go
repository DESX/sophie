// Package web holds Sophie's page: its layout of Bittle's widgets, built
// into the binary.
package web

import (
	"embed"
	"io/fs"
	"mime"
	"net/http"
)

// On Windows the types of these extensions come from the registry, where
// another program may have set them wrong; browsers then refuse the scripts.
// This holds for Bittle's widgets too, which are served the same way.
func init() {
	mime.AddExtensionType(".js", "text/javascript; charset=utf-8")
	mime.AddExtensionType(".css", "text/css; charset=utf-8")
	mime.AddExtensionType(".svg", "image/svg+xml")
}

//go:embed static
var files embed.FS

// Handler serves the page at / and its files below it. Guard says no-store
// on every answer, so a new binary never runs with an old page.
func Handler() http.Handler {
	sub, err := fs.Sub(files, "static")
	if err != nil {
		panic(err) // the embedded tree always has static
	}
	return http.FileServerFS(sub)
}
