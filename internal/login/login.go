// Package login holds Sophie's ways to log in to a model endpoint. Bittle's
// http kind does the talking; a method here only turns what the person typed
// into the headers to send.
package login

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"bittle/backend"
)

// HTTP is Bittle's http kind with Sophie's login methods.
func HTTP() backend.Kind {
	k := backend.HTTP()
	k.Methods = []backend.Method{apiKey, header, password, token}
	return k
}

var apiKey = backend.Method{
	Name:  "key",
	Label: "API key",
	Fields: []backend.Field{
		{Name: "key", Label: "API key", Secret: true},
	},
	Do: func(_ context.Context, _ backend.Conn, v map[string]string) (backend.Credential, error) {
		key := strings.TrimSpace(v["key"])
		if key == "" {
			return backend.Credential{}, errors.New("enter the API key")
		}
		return bearer(key, "key "+ending(key)), nil
	},
}

var header = backend.Method{
	Name:  "header",
	Label: "Key in a named header",
	Fields: []backend.Field{
		{Name: "header", Label: "Header", Default: "X-Api-Key"},
		{Name: "key", Label: "Key", Secret: true},
	},
	Do: func(_ context.Context, _ backend.Conn, v map[string]string) (backend.Credential, error) {
		name, key := strings.TrimSpace(v["header"]), strings.TrimSpace(v["key"])
		if name == "" {
			name = "X-Api-Key"
		}
		if key == "" {
			return backend.Credential{}, errors.New("enter the key")
		}
		return backend.Credential{
			Headers: map[string]string{name: key},
			Note:    name + " " + ending(key),
		}, nil
	},
}

var password = backend.Method{
	Name:  "password",
	Label: "User name and password",
	Fields: []backend.Field{
		{Name: "user", Label: "User name"},
		{Name: "password", Label: "Password", Secret: true},
	},
	Do: func(_ context.Context, _ backend.Conn, v map[string]string) (backend.Credential, error) {
		user := strings.TrimSpace(v["user"])
		if user == "" || v["password"] == "" {
			return backend.Credential{}, errors.New("enter the user name and the password")
		}
		pair := base64.StdEncoding.EncodeToString([]byte(user + ":" + v["password"]))
		return backend.Credential{
			Headers: map[string]string{"Authorization": "Basic " + pair},
			Note:    "user " + user,
		}, nil
	},
}

// token trades a key pair, and a password where one is needed, for a token
// that expires. The exchange is a standard OAuth 2.0 token request.
var token = backend.Method{
	Name:  "token",
	Label: "Key ID and secret, for a token that expires",
	Fields: []backend.Field{
		{Name: "url", Label: "Token URL", Desc: "Where the key is traded for a token"},
		{Name: "id", Label: "Key ID"},
		{Name: "secret", Label: "Key secret", Secret: true},
		{Name: "user", Label: "User name", Optional: true},
		{Name: "password", Label: "Password", Secret: true, Optional: true, Desc: "If the endpoint asks for one as well"},
		{Name: "scope", Label: "Scope", Optional: true},
	},
	Do: exchange,
}

func exchange(ctx context.Context, _ backend.Conn, v map[string]string) (backend.Credential, error) {
	var none backend.Credential
	u, err := url.Parse(strings.TrimSpace(v["url"]))
	if err != nil || u.Host == "" || (u.Scheme != "https" && u.Scheme != "http") {
		return none, errors.New("the token URL must start with https:// or http://")
	}
	id, secret := strings.TrimSpace(v["id"]), strings.TrimSpace(v["secret"])
	if id == "" || secret == "" {
		return none, errors.New("enter the key ID and the secret")
	}
	form := url.Values{"grant_type": {"client_credentials"}, "client_id": {id}, "client_secret": {secret}}
	if v["password"] != "" {
		form.Set("grant_type", "password")
		form.Set("password", v["password"])
		if user := strings.TrimSpace(v["user"]); user != "" {
			form.Set("username", user)
		}
	}
	if s := strings.TrimSpace(v["scope"]); s != "" {
		form.Set("scope", s)
	}

	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, u.String(), strings.NewReader(form.Encode()))
	if err != nil {
		return none, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")
	// Credentials go to the address the person typed and nowhere else.
	hc := http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	asked := time.Now()
	resp, err := hc.Do(req)
	if err != nil {
		return none, fmt.Errorf("token request: %w", err)
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return none, fmt.Errorf("token request: %w", err)
	}
	var a struct {
		Token   string      `json:"access_token"`
		Expires json.Number `json:"expires_in"` // some servers send a string
		Error   string      `json:"error"`
		Desc    string      `json:"error_description"`
	}
	jsonErr := json.Unmarshal(body, &a)
	switch {
	case a.Error != "":
		return none, fmt.Errorf("login refused: %s", strings.TrimSpace(a.Error+" "+a.Desc))
	case resp.StatusCode != http.StatusOK:
		return none, fmt.Errorf("login refused: the server answered %s", resp.Status)
	case jsonErr != nil:
		return none, fmt.Errorf("the token answer is not understood: %w", jsonErr)
	case a.Token == "":
		return none, errors.New("the token answer holds no access_token")
	}
	c := bearer(a.Token, "key ID "+id)
	if s, err := a.Expires.Float64(); err == nil && s > 0 {
		c.Expires = asked.Add(time.Duration(s * float64(time.Second)))
	}
	return c, nil
}

func bearer(key, note string) backend.Credential {
	return backend.Credential{Headers: map[string]string{"Authorization": "Bearer " + key}, Note: note}
}

// ending names a key without giving it away.
func ending(key string) string {
	if len(key) < 12 {
		return "set"
	}
	return "ending " + key[len(key)-4:]
}
