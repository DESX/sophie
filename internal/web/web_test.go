package web

import (
	"io"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

func get(t *testing.T, path string) *http.Response {
	t.Helper()
	w := httptest.NewRecorder()
	Handler().ServeHTTP(w, httptest.NewRequest("GET", path, nil))
	return w.Result()
}

func TestPage(t *testing.T) {
	r := get(t, "/")
	body, _ := io.ReadAll(r.Body)
	if r.StatusCode != 200 || !strings.HasPrefix(r.Header.Get("Content-Type"), "text/html") || !strings.Contains(string(body), "<title>Sophie</title>") {
		t.Fatalf("/: %d %s", r.StatusCode, r.Header.Get("Content-Type"))
	}
}

// Every file of Sophie's own that the page names is there, with a type a
// browser accepts for it; nothing is inline, since guard's CSP forbids it.
func TestFilesAndTypes(t *testing.T) {
	want := map[string]string{".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml"}
	refs := regexp.MustCompile(`(?:src|href)="([^"/:][^":]*)"`)
	seen := map[string]bool{}
	fs.WalkDir(files, "static", func(p string, d fs.DirEntry, _ error) error {
		if d.IsDir() {
			return nil
		}
		b, _ := files.ReadFile(p)
		if strings.HasSuffix(p, ".html") && regexp.MustCompile(`<script>|<style|style="|\son[a-z]+="`).Match(b) {
			t.Errorf("%s has an inline script or style", p)
		}
		for _, m := range refs.FindAllStringSubmatch(string(b), -1) {
			seen[m[1]] = true
		}
		return nil
	})
	if len(seen) < 3 {
		t.Fatalf("only %d references found: %v", len(seen), seen)
	}
	for name := range seen {
		r := get(t, "/"+name)
		ext := name[strings.LastIndex(name, "."):]
		if r.StatusCode != 200 || !strings.HasPrefix(r.Header.Get("Content-Type"), want[ext]) {
			t.Errorf("%s: %d %q", name, r.StatusCode, r.Header.Get("Content-Type"))
		}
	}
	if r := get(t, "/missing.js"); r.StatusCode != 404 {
		t.Errorf("a missing file: %d", r.StatusCode)
	}
}
