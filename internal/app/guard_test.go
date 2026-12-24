package app

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func serveGuard(g *guard, method, target string, h map[string]string) *httptest.ResponseRecorder {
	g.next = http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusTeapot) })
	r := httptest.NewRequest(method, target, nil)
	for k, v := range h {
		if k == "Host" {
			r.Host = v
		} else {
			r.Header.Set(k, v)
		}
	}
	w := httptest.NewRecorder()
	g.ServeHTTP(w, r)
	return w
}

func TestGuardLoopback(t *testing.T) {
	const passed = http.StatusTeapot
	cases := []struct {
		name   string
		method string
		h      map[string]string
		want   int
	}{
		{"plain request", "GET", map[string]string{"Host": "127.0.0.1:7717"}, passed},
		{"localhost name", "GET", map[string]string{"Host": "localhost:7717"}, passed},
		{"IPv6 loopback", "GET", map[string]string{"Host": "[::1]:7717"}, passed},
		{"own origin", "POST", map[string]string{"Host": "127.0.0.1:7717", "Origin": "http://127.0.0.1:7717"}, passed},
		{"foreign name pointed here", "GET", map[string]string{"Host": "evil.example:7717"}, http.StatusForbidden},
		{"foreign origin", "POST", map[string]string{"Host": "127.0.0.1:7717", "Origin": "http://evil.example"}, http.StatusForbidden},
		{"other port is another origin", "POST", map[string]string{"Host": "127.0.0.1:7717", "Origin": "http://127.0.0.1:8000"}, http.StatusForbidden},
		{"opaque origin", "POST", map[string]string{"Host": "127.0.0.1:7717", "Origin": "null"}, http.StatusForbidden},
		{"cross-site write without origin", "POST", map[string]string{"Host": "127.0.0.1:7717", "Sec-Fetch-Site": "cross-site"}, http.StatusForbidden},
		{"cross-site read", "GET", map[string]string{"Host": "127.0.0.1:7717", "Sec-Fetch-Site": "cross-site"}, passed},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			w := serveGuard(&guard{loopback: true}, c.method, "/bittle/api/command", c.h)
			if w.Code != c.want {
				t.Fatalf("got %d, want %d", w.Code, c.want)
			}
		})
	}
}

func TestGuardToken(t *testing.T) {
	g := &guard{token: "s3cret-token"}
	host := map[string]string{"Host": "192.0.2.1:7717"}

	if w := serveGuard(g, "GET", "/", host); w.Code != http.StatusUnauthorized {
		t.Errorf("no token: got %d, want 401", w.Code)
	}
	if w := serveGuard(g, "GET", "/?token=wrong", host); w.Code != http.StatusUnauthorized {
		t.Errorf("wrong token: got %d, want 401", w.Code)
	}

	w := serveGuard(g, "GET", "/?token=s3cret-token", host)
	if w.Code != http.StatusSeeOther || w.Header().Get("Location") != "/" {
		t.Fatalf("token in URL: got %d to %q, want 303 to /", w.Code, w.Header().Get("Location"))
	}
	cookie := w.Header().Get("Set-Cookie")
	for _, part := range []string{tokenCookie + "=s3cret-token", "HttpOnly", "SameSite=Lax", "Path=/"} {
		if !strings.Contains(cookie, part) {
			t.Errorf("cookie %q lacks %q", cookie, part)
		}
	}

	withCookie := map[string]string{"Host": host["Host"], "Cookie": tokenCookie + "=s3cret-token"}
	if w := serveGuard(g, "POST", "/bittle/api/command", withCookie); w.Code != http.StatusTeapot {
		t.Errorf("cookie: got %d, want it passed", w.Code)
	}
	bearer := map[string]string{"Host": host["Host"], "Authorization": "Bearer s3cret-token"}
	if w := serveGuard(g, "POST", "/bittle/api/command", bearer); w.Code != http.StatusTeapot {
		t.Errorf("bearer: got %d, want it passed", w.Code)
	}
	wrongBearer := map[string]string{"Host": host["Host"], "Authorization": "Bearer s3cret"}
	if w := serveGuard(g, "POST", "/bittle/api/command", wrongBearer); w.Code != http.StatusUnauthorized {
		t.Errorf("a prefix of the token: got %d, want 401", w.Code)
	}
	// The token only sets the cookie on the page itself, not on the API.
	if w := serveGuard(g, "GET", "/bittle/api/info?token=s3cret-token", host); w.Code != http.StatusUnauthorized {
		t.Errorf("token on an API path: got %d, want 401", w.Code)
	}
	// Beyond loopback any name may be used, since the token protects it.
	other := map[string]string{"Host": "box.example:7717", "Authorization": "Bearer s3cret-token"}
	if w := serveGuard(g, "GET", "/", other); w.Code != http.StatusTeapot {
		t.Errorf("another host name with the token: got %d", w.Code)
	}
}

func TestGuardHeaders(t *testing.T) {
	w := serveGuard(&guard{loopback: true}, "GET", "/", map[string]string{"Host": "127.0.0.1"})
	for k, v := range map[string]string{"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer"} {
		if got := w.Header().Get(k); got != v {
			t.Errorf("%s = %q, want %q", k, got, v)
		}
	}
}

func TestNewToken(t *testing.T) {
	a, err := newToken()
	if err != nil {
		t.Fatal(err)
	}
	b, _ := newToken()
	if len(a) != 32 || a == b {
		t.Errorf("tokens %q and %q: want 32 hex characters, different each time", a, b)
	}
}
