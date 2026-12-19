package app

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"net"
	"net/http"
	"net/url"
	"strings"
)

const tokenCookie = "sophie_token"

// guard protects the server, which runs commands for whoever can reach it.
//
// A page from another site open in the same browser can send requests here, so
// requests with a foreign Origin are refused. A foreign name can be pointed at
// this address, so on loopback only loopback names are accepted as Host.
// Beyond loopback every request also needs the access token.
type guard struct {
	next     http.Handler
	loopback bool
	token    string // empty on loopback
}

func (g *guard) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if g.loopback && !isLoopbackHost(hostOnly(r.Host)) {
		http.Error(w, "unknown host", http.StatusForbidden)
		return
	}
	if o := r.Header.Get("Origin"); o != "" {
		u, err := url.Parse(o)
		if err != nil || !strings.EqualFold(u.Host, r.Host) {
			http.Error(w, "cross-origin request refused", http.StatusForbidden)
			return
		}
	}
	if s := r.Header.Get("Sec-Fetch-Site"); s == "cross-site" && r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "cross-site request refused", http.StatusForbidden)
		return
	}
	if g.token != "" {
		if t := r.URL.Query().Get("token"); t != "" && r.Method == http.MethodGet && r.URL.Path == "/" {
			if !g.match(t) {
				http.Error(w, "wrong access token", http.StatusUnauthorized)
				return
			}
			// Lax, not Strict: the printed URL may be opened from a link elsewhere.
			// Writes from other sites are refused above by their Origin.
			http.SetCookie(w, &http.Cookie{Name: tokenCookie, Value: t, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode})
			http.Redirect(w, r, "/", http.StatusSeeOther)
			return
		}
		if !g.authorized(r) {
			http.Error(w, "open the URL that Sophie printed: it carries the access token", http.StatusUnauthorized)
			return
		}
	}
	h := w.Header()
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Referrer-Policy", "no-referrer")
	g.next.ServeHTTP(w, r)
}

func (g *guard) authorized(r *http.Request) bool {
	if b, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer "); ok && g.match(b) {
		return true
	}
	c, err := r.Cookie(tokenCookie)
	return err == nil && g.match(c.Value)
}

func (g *guard) match(t string) bool {
	return subtle.ConstantTimeCompare([]byte(t), []byte(g.token)) == 1
}

func newToken() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func hostOnly(hostport string) string {
	if h, _, err := net.SplitHostPort(hostport); err == nil {
		return h
	}
	return strings.Trim(hostport, "[]")
}

func isLoopbackHost(h string) bool {
	if strings.EqualFold(h, "localhost") {
		return true
	}
	ip := net.ParseIP(h)
	return ip != nil && ip.IsLoopback()
}
