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
	"path/filepath"
	"syscall"
	"time"

	"github.com/desx/bittle/approve"
	"github.com/desx/bittle/cli"
	"github.com/desx/bittle/connections"
	"github.com/desx/bittle/frame"
	"github.com/desx/bittle/guard"
	"github.com/desx/bittle/history"
	"github.com/desx/bittle/host"
	"github.com/desx/bittle/messaging"
	"github.com/desx/bittle/secret"
	"github.com/desx/bittle/settings"
	"github.com/desx/bittle/shell"
	"github.com/desx/bittle/sshwire"
	"github.com/desx/bittle/tunnel"
	"github.com/desx/bittle/web"
	"github.com/desx/bittle/widgets"
	trak "github.com/desx/trak/go"

	page "github.com/desx/sophie/internal/web"
)

// Main runs Sophie, or one of Bittle's cli commands against a running
// Sophie, and returns the exit code.
func Main(args []string, in io.Reader, out, errOut io.Writer) int {
	c, err := parseConfig(args, out)
	if errors.Is(err, errDone) {
		return 0
	}
	if err != nil {
		fmt.Fprintln(errOut, "sophie:", err)
		return 2
	}
	if len(c.Command) > 0 {
		ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
		defer stop()
		return cli.Run(ctx, cli.Options{File: c.Data + ".token", Name: Prefix}, c.Command, in, out, errOut)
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
	Secret   *secret.Server
	Tunnels  *tunnel.Tunnels
	Handler  http.Handler
}

// Open opens the data file with the modules Sophie picks. origins are the
// page's own, as the browser reaches it: only they may frame a tunnel.
func Open(data string, origins []string, logf func(string, ...any)) (s *Sophie, err error) {
	if err := ownFormat(data); err != nil {
		return nil, err
	}
	if logf == nil {
		logf = func(string, ...any) {}
	}
	s = &Sophie{Conns: connections.New(connections.Options{})}
	if s.Secret, err = secret.New(secret.Options{Logf: logf}); err != nil {
		return nil, err
	}
	// Every ssh, of a run context or of a tunnel, asks the person through
	// secret's widget, with host keys in Sophie's own known-hosts file.
	ssh := sshwire.Wire{Secret: s.Secret, KnownHosts: filepath.Join(filepath.Dir(data), "known_hosts"), Logf: logf}
	if s.Tunnels, err = tunnel.New(ssh.Tunnel(tunnel.Options{Logf: logf, Ancestors: origins})); err != nil {
		s.Secret.Close()
		return nil, err
	}
	defer func() {
		if err != nil {
			s.Tunnels.CloseAll()
			s.Secret.Close()
		}
	}()
	runner := func(c settings.RunContext) func(host.RunnerConfig) (host.Runner, error) {
		return shell.Runner(ssh.Shell(shell.Options{Hops: c.Hops, Workdir: c.Workdir, Programs: c.Programs},
			fmt.Sprintf("run context of session %d", c.Session)))
	}
	// The gate may be asked while the host opens, before s.Settings is known;
	// nil if it failed to open.
	opened := make(chan struct{})
	values := func(ss *host.Session) settings.Values {
		if <-opened; s.Settings == nil {
			return nil
		}
		return s.Settings.Values(ss.Number())
	}
	approval := approve.New(approve.Options{On: func(ss *host.Session) bool { return values(ss).Bool("approve") },
		Bash: func(ss *host.Session) string { return checkBash(values(ss)) }})
	defs := append(settings.BuiltIn(), settings.Setting{Name: "approve", Label: "Approval mode", Kind: settings.Bool,
		Default: "false", Help: "Each program waits until you approve, edit or reject it"})
	s.Settings, s.Host, err = settings.Open(settings.Options{Settings: defs, Model: s.Conns.Model, Runner: runner}, host.Options{
		File:   data,
		Prefix: Prefix,
		Modules: []host.Module{web.Module(), messaging.Module(), s.Conns.Module(), approval.Module(), tunnel.Module(s.Tunnels),
			history.Module(history.Options{File: func() *trak.File { return s.Host.File().File }})},
		Gate: approval.Gate,
		Logf: logf,
	})
	close(opened)
	if err != nil {
		return nil, fmt.Errorf("cannot open %s (is Sophie already running?): %w", data, err)
	}
	if err := s.Conns.Attach(s.Host); err != nil {
		s.Host.Close()
		return nil, err
	}
	// web's own open, which refuses links; none for a session whose output
	// is at the far end of its run context.
	s.Web = web.New(s.Host, web.Options{Remote: func(ss *host.Session) bool { return remote(s.Settings.Values(ss.Number())) }})
	mux := http.NewServeMux()
	mux.Handle("/api/", http.StripPrefix("/api", s.Web))
	mux.Handle("/api/history", history.Handler(s.Host.File().File))
	mux.Handle("/api/connections", http.StripPrefix("/api", s.Conns.Handler()))
	mux.Handle("/api/connections/", http.StripPrefix("/api", s.Conns.Handler()))
	mux.Handle("/api/settings/", http.StripPrefix("/api/settings", s.Settings.Handler()))
	mux.Handle("/api/approve/", http.StripPrefix("/api/approve/", approval.Handler(s.Host)))
	mux.Handle("/api/secret/", http.StripPrefix("/api/secret", s.Secret.Handler()))
	mux.Handle("/api/tunnel/", http.StripPrefix("/api/tunnel", s.Tunnels.Handler()))
	mux.Handle("/widgets/", http.StripPrefix("/widgets", widgets.Handler(web.Widgets, connections.Widgets, settings.Widgets,
		approve.Widgets, frame.Widgets, tunnel.Widgets)))
	mux.Handle("/", page.Handler())
	s.Handler = mux
	return s, nil
}

// Close ends the event streams, the host, the tunnels and secret's socket.
func (s *Sophie) Close() error {
	s.Web.Close()
	err := s.Host.Close()
	s.Tunnels.CloseAll()
	s.Secret.Close()
	return err
}

// remote says a session runs at the far end of hops: its output files and
// its bash are there.
func remote(v settings.Values) bool { return len(v.Hops("run_context")) > 0 }

// checkBash is the bash that checks an edit in approval mode: the one the
// session's runner uses, or none for a remote session (approve says so).
func checkBash(v settings.Values) string {
	if remote(v) {
		return ""
	}
	return shell.LocalBash(shell.Programs{Bash: v["bash"]})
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
	addr := ln.Addr().(*net.TCPAddr)
	origins := []string{"http://" + reachable(addr)}
	if addr.IP.IsLoopback() || addr.IP.IsUnspecified() { // guard takes every loopback name with the port
		origins = append(origins, fmt.Sprintf("http://localhost:%d", addr.Port))
	}
	s, err := Open(c.Data, origins, logger.Printf)
	if err != nil {
		return err
	}
	defer s.Close()

	// A token on loopback too, kept in a private file next to the data, and
	// a one-time login link to print; the tunnels' pages may be framed.
	g, err := guard.New(guard.Options{Addr: reachable(addr), File: c.Data + ".token", Frames: s.Tunnels.Origins})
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

	fmt.Fprintf(out, "%s %s: open this link in a browser; it works once (sophie link makes another)\n\n  %s\n\nData: %s\nPress Ctrl+C to stop.\n",
		Name, Version, g.URL(), c.Data)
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
