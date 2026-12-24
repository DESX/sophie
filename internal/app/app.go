// Package app is Sophie's shell around the Bittle engine: flags, the listener,
// the login methods, with Bittle's guard in front.
package app

import (
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/desx/bittle"
	"github.com/desx/bittle/backend"
	"github.com/desx/bittle/cli"
	"github.com/desx/bittle/guard"
	engineweb "github.com/desx/bittle/legacy/web"

	"github.com/desx/sophie/internal/login"
	"github.com/desx/sophie/internal/web"
)

// Main runs Sophie and returns the exit code. With a command after the flags
// it passes that command to Bittle's command line; otherwise it serves.
func Main(args []string, in io.Reader, out, errOut io.Writer) int {
	c, rest, err := parseConfig(args, out)
	if errors.Is(err, errDone) {
		return 0
	}
	if err != nil {
		fmt.Fprintln(errOut, "sophie:", err)
		return 2
	}
	if len(rest) > 0 {
		// serve is Bittle's bare test page; Sophie serves its own.
		if rest[0] == "serve" || !cli.IsCommand(rest[0]) {
			fmt.Fprintf(errOut, "sophie: %q is not a command; see sophie -help\n", rest[0])
			return 2
		}
		return cli.Main(c.engine(nil), rest, in, out, errOut)
	}
	if err := serve(c, out, errOut); err != nil {
		fmt.Fprintln(errOut, "sophie:", err)
		return 1
	}
	return 0
}

// engine is the configuration Sophie gives Bittle.
func (c Config) engine(logf func(string, ...any)) bittle.Config {
	return bittle.Config{
		App:       Name,
		Version:   Version,
		File:      c.Data,
		Folder:    HarnessDir,
		Prefix:    Prefix,
		TimeScale: c.TimeScale,
		Kinds:     []backend.Kind{login.HTTP()},
		Logf:      logf,
	}
}

func serve(c Config, out, errOut io.Writer) error {
	logger := log.New(errOut, "", log.LstdFlags)
	ln, err := listen(c)
	if err != nil {
		return err
	}
	defer ln.Close()

	e, err := bittle.Open(c.engine(logger.Printf))
	if err != nil {
		return fmt.Errorf("cannot open %s (is Sophie already running?): %w", c.Data, err)
	}
	defer e.Close()

	addr := ln.Addr().(*net.TCPAddr)
	// Bittle's guard: a token on loopback too, kept across restarts in a
	// private file next to the data, and a one-time login link to print.
	tokens := c.Data + ".token"
	g, err := guard.New(guard.Options{Token: c.Token, Addr: reachable(addr), File: tokens,
		CSP: "style-src 'self' 'unsafe-inline'; img-src 'self' data:"})
	if err != nil {
		return err
	}
	_, token, err := guard.ReadTokenFile(tokens)
	if err != nil {
		return err
	}
	mux := http.NewServeMux()
	mux.Handle("/bittle/", http.StripPrefix("/bittle", engineweb.Handler(e)))
	mux.Handle("/", web.Handler())
	base := "http://" + reachable(addr)
	if err := e.SetAddr(base+"/bittle", token); err != nil {
		return err
	}
	page := g.URL()

	// Event streams never end by themselves, so there is no write timeout, and
	// stopping closes connections instead of waiting for them.
	srv := &http.Server{Handler: g.Wrap(mux), ReadHeaderTimeout: 10 * time.Second, ErrorLog: logger}
	// Say which signal stops it, so that an unexpected stop names its cause.
	sigs := make(chan os.Signal, 1)
	signal.Notify(sigs, os.Interrupt, syscall.SIGTERM)
	defer signal.Stop(sigs)
	go func() {
		fmt.Fprintf(errOut, "sophie: stopping on %v\n", <-sigs)
		srv.Close()
	}()

	fmt.Fprintf(out, "%s %s\n\n  %s\n\nData: %s\nPress Ctrl+C to stop.\n", Name, Version, page, c.Data)
	if !addr.IP.IsLoopback() {
		fmt.Fprintln(out, "Listening beyond this machine, without encryption. Anyone who can read the traffic can run commands here.")
	}
	if c.Open {
		openBrowser(page)
	}
	if err := srv.Serve(ln); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

// listen opens the address, or any free port when the default one is busy.
func listen(c Config) (net.Listener, error) {
	ln, err := net.Listen("tcp", c.Addr)
	if err != nil && !c.AddrSet {
		return net.Listen("tcp", "127.0.0.1:0")
	}
	return ln, err
}

// reachable is the address to print: "all interfaces" is not one to open.
func reachable(a *net.TCPAddr) string {
	if a.IP.IsUnspecified() {
		return fmt.Sprintf("127.0.0.1:%d", a.Port)
	}
	return a.String()
}
