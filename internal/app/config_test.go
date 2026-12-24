package app

import (
	"bytes"
	"errors"
	"net"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseConfig(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("HOME", dir)
	t.Setenv("XDG_CONFIG_HOME", filepath.Join(dir, "config"))
	t.Setenv("AppData", filepath.Join(dir, "config"))

	c, rest, err := parseConfig(nil, &bytes.Buffer{})
	if err != nil {
		t.Fatal(err)
	}
	if c.Addr != defaultAddr || c.AddrSet || c.TimeScale != 1 || len(rest) != 0 {
		t.Errorf("defaults: %+v, rest %v", c, rest)
	}
	if want := filepath.Join(dir, "config", "sophie", "sophie.trak"); c.Data != want {
		t.Errorf("data file %q, want %q", c.Data, want)
	}

	c, rest, err = parseConfig([]string{"-addr", "127.0.0.1:9000", "-data", "x.trak", "session", "list", "--all"}, &bytes.Buffer{})
	if err != nil {
		t.Fatal(err)
	}
	if !c.AddrSet || !filepath.IsAbs(c.Data) || strings.Join(rest, " ") != "session list --all" {
		t.Errorf("got %+v, rest %v", c, rest)
	}

	if _, _, err := parseConfig([]string{"-time-scale", "0"}, &bytes.Buffer{}); err == nil {
		t.Error("-time-scale 0 was accepted")
	}
	var out bytes.Buffer
	if _, _, err := parseConfig([]string{"-version"}, &out); !errors.Is(err, errDone) || !strings.HasPrefix(out.String(), Name+" "+Version) {
		t.Errorf("-version: %v, %q", err, out.String())
	}
	out.Reset()
	if _, _, err := parseConfig([]string{"-help"}, &out); !errors.Is(err, errDone) || !strings.Contains(out.String(), "-addr") {
		t.Errorf("-help: %v, %q", err, out.String())
	}
}

func TestMainRefuses(t *testing.T) {
	for _, args := range [][]string{{"serve"}, {"nonsense"}, {"-nonsense"}} {
		var out, errOut bytes.Buffer
		if code := Main(append([]string{"-data", filepath.Join(t.TempDir(), "x.trak")}, args...), nil, &out, &errOut); code != 2 {
			t.Errorf("%v: exit code %d, want 2 (%s)", args, code, errOut.String())
		}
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
