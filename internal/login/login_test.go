package login

import (
	"context"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/desx/bittle/backend"
)

func do(t *testing.T, m backend.Method, v map[string]string) (backend.Credential, error) {
	t.Helper()
	return m.Do(context.Background(), backend.Conn{}, v)
}

func TestKindHasAllMethods(t *testing.T) {
	var names []string
	for _, m := range HTTP().Methods {
		names = append(names, m.Name)
	}
	if got := strings.Join(names, ","); !strings.HasSuffix(got, "header,password,token") || len(names) < 4 {
		t.Errorf("methods %s", got)
	}
}

func TestHeader(t *testing.T) {
	c, err := do(t, header, map[string]string{"header": " X-Key ", "key": " abcdefghijklmnop "})
	if err != nil || c.Headers["X-Key"] != "abcdefghijklmnop" || c.Note != "X-Key ending mnop" {
		t.Errorf("%+v %v", c, err)
	}
	c, _ = do(t, header, map[string]string{"key": "short"})
	if c.Headers["X-Api-Key"] != "short" || strings.Contains(c.Note, "short") {
		t.Errorf("default header, short key not shown: %+v", c)
	}
	if _, err := do(t, header, map[string]string{"header": "X-Key"}); err == nil {
		t.Error("an empty key was accepted")
	}
}

func TestPassword(t *testing.T) {
	c, err := do(t, password, map[string]string{"user": "ann", "password": "p:w"})
	want := "Basic " + base64.StdEncoding.EncodeToString([]byte("ann:p:w"))
	if err != nil || c.Headers["Authorization"] != want || strings.Contains(c.Note, "p:w") {
		t.Errorf("%+v %v", c, err)
	}
	if _, err := do(t, password, map[string]string{"user": "ann"}); err == nil {
		t.Error("an empty password was accepted")
	}
}

func TestToken(t *testing.T) {
	var form map[string]string
	answer, status := `{"access_token":"tok","expires_in":"60"}`, http.StatusOK
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.ParseForm()
		form = map[string]string{}
		for k := range r.PostForm {
			form[k] = r.PostForm.Get(k)
		}
		if r.URL.Path == "/moved" {
			http.Redirect(w, r, "/elsewhere", http.StatusTemporaryRedirect)
			return
		}
		w.WriteHeader(status)
		w.Write([]byte(answer))
	}))
	defer srv.Close()

	before := time.Now()
	c, err := do(t, token, map[string]string{"url": srv.URL + "/token", "id": "kid", "secret": "ks", "scope": "chat"})
	if err != nil {
		t.Fatal(err)
	}
	if form["grant_type"] != "client_credentials" || form["client_id"] != "kid" || form["client_secret"] != "ks" || form["scope"] != "chat" {
		t.Errorf("form %v", form)
	}
	if c.Headers["Authorization"] != "Bearer tok" || c.Expires.Before(before.Add(59*time.Second)) || c.Expires.After(time.Now().Add(61*time.Second)) {
		t.Errorf("credential %+v", c)
	}

	answer = `{"access_token":"tok2","expires_in":3600}`
	c, err = do(t, token, map[string]string{"url": srv.URL, "id": "kid", "secret": "ks", "user": "ann", "password": "pw"})
	if err != nil || form["grant_type"] != "password" || form["username"] != "ann" || form["password"] != "pw" || c.Headers["Authorization"] != "Bearer tok2" {
		t.Errorf("password grant: %v %v %+v", err, form, c)
	}

	answer = `{"access_token":"tok3"}`
	if c, err := do(t, token, map[string]string{"url": srv.URL, "id": "kid", "secret": "ks"}); err != nil || !c.Expires.IsZero() {
		t.Errorf("no expiry: %v %+v", err, c)
	}

	for _, bad := range []struct {
		answer string
		status int
		want   string
	}{
		{`{"error":"invalid_client","error_description":"no such key"}`, http.StatusUnauthorized, "invalid_client no such key"},
		{`gateway down`, http.StatusBadGateway, "502"},
		{`not json`, http.StatusOK, "not understood"},
		{`{"token_type":"bearer"}`, http.StatusOK, "no access_token"},
	} {
		answer, status = bad.answer, bad.status
		if _, err := do(t, token, map[string]string{"url": srv.URL, "id": "kid", "secret": "ks"}); err == nil || !strings.Contains(err.Error(), bad.want) {
			t.Errorf("answer %q: error %v, want %q", bad.answer, err, bad.want)
		}
	}
	answer, status = `{"access_token":"tok"}`, http.StatusOK

	if _, err := do(t, token, map[string]string{"url": srv.URL + "/moved", "id": "kid", "secret": "ks"}); err == nil {
		t.Error("a redirect was followed or accepted")
	}
	for _, v := range []map[string]string{
		{"url": "ftp://x", "id": "a", "secret": "b"},
		{"url": "token", "id": "a", "secret": "b"},
		{"url": srv.URL, "id": "", "secret": "b"},
	} {
		if _, err := do(t, token, v); err == nil {
			t.Errorf("%v was accepted", v)
		}
	}
}
