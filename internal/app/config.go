package app

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"github.com/desx/bittle"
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
	Token     string // access token; empty: the one kept from the last start, or a new one
	TimeScale float64
	Open      bool // open the page in the browser
}

// errDone means the arguments were handled in full, as with -version.
var errDone = errors.New("done")

// parseConfig returns the configuration and what follows the flags: an engine
// command, or nothing.
func parseConfig(args []string, out io.Writer) (Config, []string, error) {
	var c Config
	fs := flag.NewFlagSet("sophie", flag.ContinueOnError)
	fs.SetOutput(io.Discard) // the caller prints the error
	fs.StringVar(&c.Addr, "addr", defaultAddr, "address to listen on")
	fs.StringVar(&c.Data, "data", "", "trak file that holds all sessions and settings (default: in the user's configuration folder)")
	fs.StringVar(&c.Token, "token", "", "access token, at least 22 letters and digits (default: the one kept next to the data file, or a new one)")
	fs.Float64Var(&c.TimeScale, "time-scale", 1, "run every engine timer this many times faster, for testing")
	fs.BoolVar(&c.Open, "open", false, "open the page in the default browser")
	version := fs.Bool("version", false, "print the version and exit")
	usage := func() {
		fs.SetOutput(out)
		fmt.Fprintf(out, "%s %s\n\nusage:\n  sophie [flags]            start and print the URL\n  sophie [flags] <command>  send a command to the running Sophie, such as session list;\n                            sophie help lists them all, scenario and generate included\n\nflags:\n", Name, Version)
		fs.PrintDefaults()
	}
	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			usage()
			return c, nil, errDone
		}
		return c, nil, err
	}
	if *version {
		fmt.Fprintln(out, Name, Version)
		return c, nil, errDone
	}
	if c.TimeScale <= 0 {
		return c, nil, errors.New("-time-scale must be above zero")
	}
	fs.Visit(func(f *flag.Flag) {
		if f.Name == "addr" {
			c.AddrSet = true
		}
	})
	if c.Data == "" {
		p, err := bittle.DefaultFile(Prefix)
		if err != nil {
			return c, nil, fmt.Errorf("no folder for the data file, use -data: %w", err)
		}
		c.Data = p
	}
	p, err := filepath.Abs(c.Data)
	if err != nil {
		return c, nil, err
	}
	c.Data = p
	return c, fs.Args(), os.MkdirAll(filepath.Dir(c.Data), 0o700)
}
