// Package app is Sophie's wiring: Bittle's host with the modules Sophie picks,
// their HTTP behind Bittle's guard, and Sophie's page.
package app

import (
	"context"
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

	"github.com/desx/bittle/approve"
	"github.com/desx/bittle/connections"
	"github.com/desx/bittle/guard"
	"github.com/desx/bittle/history"
	"github.com/desx/bittle/host"
	"github.com/desx/bittle/messaging"
	"github.com/desx/bittle/settings"
	"github.com/desx/bittle/web"
	"github.com/desx/bittle/widgets"
	trak "github.com/desx/trak/go"

	page "github.com/desx/sophie/internal/web"
)

// Main runs Sophie and returns the exit code.
func Main(args []string, out, errOut io.Writer) int {
	c, err := parseConfig(args, out)
	if errors.Is(err, errDone) {
		return 0
	}
	if err != nil {
		fmt.Fprintln(errOut, "sophie:", err)
		return 2
	}
	if err := serve(c, out, errOut); err != nil {
		fmt.Fprintln(errOut, "sophie:", err)
		return 1
	}
	return 0
}

// Sophie is the host with its modules and their HTTP, not yet guarded.
type Sophie struct {
	Host     *host.Host
	Conns    *connections.Connections
	Settings *settings.Settings
	Web      *web.Web
	Handler  http.Handler
}

// Open opens the data file with the modules Sophie picks.
func Open(data string, logf func(string, ...any)) (*Sophie, error) {
	if err := ownFormat(data); err != nil {
		return nil, err
	}
	s := &Sophie{Conns: connections.New(connections.Options{})}
	approval := approve.New(approve.Options{On: func(ss *host.Session) bool { return s.Settings.Values(ss.Number()).Bool("approve") }})
	defs := append(settings.BuiltIn(), settings.Setting{Name: "approve", Label: "Approval mode", Kind: settings.Bool,
		Default: "false", Help: "Each program waits until you approve, edit or reject it"})
	defs[0].Help = "The model connection that answers; empty: the first one by name"
	var err error
	s.Settings, s.Host, err = settings.Open(settings.Options{Settings: defs, Model: s.model}, host.Options{
		File:   data,
		Prefix: Prefix,
		Modules: []host.Module{web.Module(), messaging.Module(), s.Conns.Module(), approval.Module(),
			history.Module(history.Options{File: func() *trak.File { return s.Host.File().File }})},
		Gate: approval.Gate,
		Logf: logf,
	})
	if err != nil {
		return nil, fmt.Errorf("cannot open %s (is Sophie already running?): %w", data, err)
	}
	if err := s.Conns.Load(s.Host.File()); err != nil {
		s.Host.Close()
		return nil, err
	}
	s.Web = web.New(s.Host, web.Options{})
	mux := http.NewServeMux()
	mux.Handle("/api/", http.StripPrefix("/api", s.Web))
	mux.Handle("/api/history", history.Handler(s.Host.File().File))
	mux.Handle("/api/connections", http.StripPrefix("/api", s.Conns.Handler()))
	mux.Handle("/api/connections/", http.StripPrefix("/api", s.Conns.Handler()))
	mux.Handle("/api/settings/", http.StripPrefix("/api/settings", s.Settings.Handler()))
	mux.Handle("/api/approve/", http.StripPrefix("/api/approve/", approval.Handler(s.Host)))
	mux.Handle("/widgets/", http.StripPrefix("/widgets", widgets.Handler(web.Widgets, connections.Widgets, settings.Widgets, approve.Widgets)))
	mux.Handle("/", page.Handler())
	s.Handler = mux
	return s, nil
}

// Close ends the event streams, then the host.
func (s *Sophie) Close() error {
	s.Web.Close()
	return s.Host.Close()
}

// model is the model setting's connection; with none named, the first one
// by name, looked up at each request, so a connection added later counts.
func (s *Sophie) model(name string) (host.Model, error) {
	if name != "" {
		return s.Conns.Model(name)
	}
	return first{s.Conns}, nil
}

type first struct{ c *connections.Connections }

func (m first) Chat(ctx context.Context, r host.Request, part func(string)) (host.Reply, error) {
	all := m.c.List()
	if len(all) == 0 {
		return host.Reply{}, errors.New("no model connection: add one under Settings, Connections")
	}
	model, err := m.c.Model(all[0].Name)
	if err != nil {
		return host.Reply{}, err
	}
	return model.Chat(ctx, r, part)
}

// ownFormat refuses a data file that the host would misread: one of the old
// engine, before Sophie 0.2, or of another program.
func ownFormat(path string) error {
	if st, err := os.Stat(path); err != nil || st.Size() == 0 {
		return nil // a new file
	}
	f, err := trak.Open(path)
	if err == nil {
		defer f.Close()
		if f.Schema().Field("sessions.*.kernel") != nil {
			return nil
		}
	}
	return fmt.Errorf("%s is not a data file of this Sophie: it is from Sophie 0.1 or another program, and is not read. "+
		"To start fresh, move it away (and %s.token with it), or name a new file with -data", path, path)
}

func serve(c Config, out, errOut io.Writer) error {
	logger := log.New(errOut, "", log.LstdFlags)
	ln, err := listen(c)
	if err != nil {
		return err
	}
	defer ln.Close()
	s, err := Open(c.Data, logger.Printf)
	if err != nil {
		return err
	}
	defer s.Close()

	addr := ln.Addr().(*net.TCPAddr)
	// A token on loopback too, kept in a private file next to the data, and
	// a one-time login link to print.
	g, err := guard.New(guard.Options{Token: c.Token, Addr: reachable(addr), File: c.Data + ".token"})
	if err != nil {
		return err
	}
	// Event streams never end by themselves, so there is no write timeout, and
	// stopping closes connections instead of waiting for them.
	srv := &http.Server{Handler: g.Wrap(s.Handler), ReadHeaderTimeout: 10 * time.Second, ErrorLog: logger}
	sigs := make(chan os.Signal, 1)
	signal.Notify(sigs, os.Interrupt, syscall.SIGTERM)
	defer signal.Stop(sigs)
	go func() {
		fmt.Fprintf(errOut, "sophie: stopping on %v\n", <-sigs) // an unexpected stop names its cause
		srv.Close()
	}()

	fmt.Fprintf(out, "%s %s\n\n  %s\n\nData: %s\nPress Ctrl+C to stop.\n", Name, Version, g.URL(), c.Data)
	if !addr.IP.IsLoopback() {
		fmt.Fprintln(out, "Listening beyond this machine, without encryption. Anyone who can read the traffic can run commands here.")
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
