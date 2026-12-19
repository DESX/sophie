package app

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

// Name and Version are shown in the top bar and passed to the engine.
const (
	Name    = "Sophie"
	Version = "0.1.0"

	// HarnessDir is the name of the per-session harness folder.
	HarnessDir = ".sophie"
	// Prefix starts the names of the helper commands in a session's shell.
	Prefix = "sophie"

	defaultAddr = "127.0.0.1:7717"
)

// Config is everything that can be set from outside the web page. Every field
// has a default, so an empty command line works.
type Config struct {
	Addr      string // host:port to listen on
	AddrSet   bool   // Addr was given, so do not fall back to another port
	Data      string // the trak file
	Token     string // access token; required off loopback, made up if empty
	TimeScale float64
	Open      bool // open the page in the browser
}

// errDone means the arguments were handled in full, as with -version.
var errDone = errors.New("done")

func parseConfig(args []string, out io.Writer) (Config, error) {
	var c Config
	fs := flag.NewFlagSet("sophie", flag.ContinueOnError)
	fs.SetOutput(out)
	fs.StringVar(&c.Addr, "addr", defaultAddr, "address to listen on")
	fs.StringVar(&c.Data, "data", "", "trak file that holds all sessions and settings (default: in the user's configuration folder)")
	fs.StringVar(&c.Token, "token", "", "access token, used only when listening beyond this machine (default: a new one each start)")
	fs.Float64Var(&c.TimeScale, "time-scale", 1, "run every engine timer this many times faster, for testing")
	fs.BoolVar(&c.Open, "open", false, "open the page in the default browser")
	version := fs.Bool("version", false, "print the version and exit")
	fs.Usage = func() {
		fmt.Fprintf(out, "%s %s\n\nusage:\n  sophie [flags]            start and print the URL\n  sophie <command> [args]   run an engine command; see sophie help\n\nflags:\n", Name, Version)
		fs.PrintDefaults()
	}
	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return c, errDone
		}
		return c, err
	}
	if *version {
		fmt.Fprintln(out, Name, Version)
		return c, errDone
	}
	if fs.NArg() > 0 {
		return c, fmt.Errorf("unexpected argument %q", fs.Arg(0))
	}
	if c.TimeScale <= 0 {
		return c, errors.New("-time-scale must be above zero")
	}
	fs.Visit(func(f *flag.Flag) {
		if f.Name == "addr" {
			c.AddrSet = true
		}
	})
	if c.Data == "" {
		p, err := defaultData()
		if err != nil {
			return c, err
		}
		c.Data = p
	}
	p, err := filepath.Abs(c.Data)
	if err != nil {
		return c, err
	}
	c.Data = p
	return c, os.MkdirAll(filepath.Dir(c.Data), 0o700)
}

// defaultData is sophie/sophie.trak in the user's configuration folder:
// ~/.config on Linux, %AppData% on Windows.
func defaultData() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		home, herr := os.UserHomeDir()
		if herr != nil {
			return "", fmt.Errorf("no folder for the data file, use -data: %w", err)
		}
		dir = home
	}
	return filepath.Join(dir, "sophie", "sophie.trak"), nil
}
