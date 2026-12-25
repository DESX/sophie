package app

import (
	"bytes"
	"errors"
	"net"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/desx/bittle/connections"
	trak "github.com/desx/trak/go"
)

func TestParseConfig(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("HOME", dir)
	t.Setenv("XDG_CONFIG_HOME", filepath.Join(dir, "config"))
	t.Setenv("AppData", filepath.Join(dir, "config"))

	c, err := parseConfig(nil, &bytes.Buffer{})
	if err != nil {
		t.Fatal(err)
	}
	if c.Addr != defaultAddr || c.AddrSet || c.Command != nil {
		t.Errorf("defaults: %+v", c)
	}
	if want := filepath.Join(dir, "config", "sophie", "sophie.trak"); c.Data != want {
		t.Errorf("data file %q, want %q", c.Data, want)
	}
	c, err = parseConfig([]string{"-addr", "127.0.0.1:9000", "-data", "x.trak"}, &bytes.Buffer{})
	if err != nil || !c.AddrSet || !filepath.IsAbs(c.Data) {
		t.Errorf("got %+v, %v", c, err)
	}
	if _, err := parseConfig([]string{"session", "list"}, &bytes.Buffer{}); err == nil {
		t.Error("a word after the flags was accepted")
	}
	if _, err := parseConfig([]string{"-token", "abcdefghijklmnopqrstuvwxyz"}, &bytes.Buffer{}); err == nil {
		t.Error("-token was accepted")
	}
	c, err = parseConfig([]string{"-data", "x.trak", "show", "3", "--kind", "user"}, &bytes.Buffer{})
	if err != nil || strings.Join(c.Command, " ") != "show 3 --kind user" || !strings.HasSuffix(c.Data, "x.trak") {
		t.Errorf("a command: %+v, %v", c, err)
	}
	var out bytes.Buffer
	if _, err := parseConfig([]string{"-version"}, &out); !errors.Is(err, errDone) || !strings.HasPrefix(out.String(), Name+" "+Version) {
		t.Errorf("-version: %v, %q", err, out.String())
	}
	out.Reset()
	if _, err := parseConfig([]string{"-help"}, &out); !errors.Is(err, errDone) || !strings.Contains(out.String(), "-data") {
		t.Errorf("-help: %v, %q", err, out.String())
	}
}

// A file of the old engine, or of anything but the host, is refused with
// what to do; a new or empty one, or the host's own, is taken.
func TestOwnFormat(t *testing.T) {
	dir := t.TempDir()
	old := filepath.Join(dir, "old.trak")
	w, err := trak.OpenWriter(old, "root bittle {\n  opened: list(str),\n  sessions: list(session),\n}\nobject session {\n  name: list(str) = \"\",\n}\n", nil)
	if err != nil {
		t.Fatal(err)
	}
	w.Close()
	if err := ownFormat(old); err == nil || !strings.Contains(err.Error(), "start fresh") {
		t.Errorf("an old file: %v", err)
	}
	if _, err := Open(old, nil, nil); err == nil {
		t.Error("Open took an old file")
	}
	os.WriteFile(filepath.Join(dir, "junk"), []byte("not trak"), 0o600)
	if ownFormat(filepath.Join(dir, "junk")) == nil {
		t.Error("a file that is not trak was taken")
	}
	os.WriteFile(filepath.Join(dir, "empty"), nil, 0o600)
	if ownFormat(filepath.Join(dir, "empty")) != nil || ownFormat(filepath.Join(dir, "none")) != nil {
		t.Error("a new or empty file was refused")
	}
	mine := filepath.Join(dir, "new.trak")
	s, err := Open(mine, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.Conns.Put("", connections.Def{Name: "main", URL: "http://127.0.0.1:1/v1", Method: "none"}); err != nil {
		t.Fatal(err)
	}
	if err := s.Settings.Set("defaults", 0, "approve", "true"); err != nil {
		t.Errorf("Sophie's approve setting: %v", err)
	}
	if err := s.Settings.Set("defaults", 0, "model", "nothing"); err == nil {
		t.Error("a model with no connection was taken")
	}
	s.Close()
	// Opened again: the file is the host's, and what was set is there.
	if s, err = Open(mine, nil, nil); err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	if all := s.Conns.List(); len(all) != 1 || !s.Settings.Values(0).Bool("approve") {
		t.Errorf("after a second start: %+v, %v", all, s.Settings.Values(0))
	}
}

func TestMainRefuses(t *testing.T) {
	for _, args := range [][]string{{"serve"}, {"-nonsense"}} {
		var out, errOut bytes.Buffer
		if code := Main(append([]string{"-data", filepath.Join(t.TempDir(), "x.trak")}, args...), nil, &out, &errOut); code != 2 {
			t.Errorf("%v: exit code %d, want 2 (%s)", args, code, errOut.String())
		}
	}
	// A command with no Sophie running: Bittle's cli says so, with exit code 1.
	var out, errOut bytes.Buffer
	if code := Main([]string{"-data", filepath.Join(t.TempDir(), "x.trak"), "list"}, nil, &out, &errOut); code != 1 || errOut.Len() == 0 {
		t.Errorf("list with no server: exit code %d, %q", code, errOut.String())
	}
}

func TestListenFallsBack(t *testing.T) {
	busy, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer busy.Close()
	ln, err := listen(Config{Addr: busy.Addr().String()})
	if err != nil {
		t.Fatalf("default address busy: %v", err)
	}
	ln.Close()
	if ln.Addr().String() == busy.Addr().String() {
		t.Error("got the busy address")
	}
	if _, err := listen(Config{Addr: busy.Addr().String(), AddrSet: true}); err == nil {
		t.Error("a busy address given with -addr was not refused")
	}
}

func TestReachable(t *testing.T) {
	for in, want := range map[string]string{"0.0.0.0:7717": "127.0.0.1:7717", "[::]:7717": "127.0.0.1:7717", "192.0.2.1:7717": "192.0.2.1:7717"} {
		a, _ := net.ResolveTCPAddr("tcp", in)
		if got := reachable(a); got != want {
			t.Errorf("%s: %s, want %s", in, got, want)
		}
	}
}
