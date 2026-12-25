package app

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"

	"github.com/desx/bittle/cli"
)

const (
	Name    = "Sophie"
	Version = "0.2.0"
	// Prefix is the command that programs call: sophie start, sophie done.
	// The person's commands, such as sophie list, are Bittle's cli.
	Prefix = "sophie"

	defaultAddr = "127.0.0.1:7717"
)

// Config is what is set before the page is open; everything else is set in
// the page, through Bittle's settings and connections. Every field has a
// default, so an empty command line works. There is no token flag: a
// command line is seen by every local user, and guard keeps the token in
// the token file next to the data file.
type Config struct {
	Addr    string   // host:port to listen on
	AddrSet bool     // Addr was given, so do not fall back to another port
	Data    string   // the trak file
	Command []string // a cli command for the running Sophie, such as list; none: serve
}

// errDone means the arguments were handled in full, as with -version.
var errDone = errors.New("done")

func parseConfig(args []string, out io.Writer) (Config, error) {
	var c Config
	fs := flag.NewFlagSet("sophie", flag.ContinueOnError)
	fs.SetOutput(io.Discard) // the caller prints the error
	fs.StringVar(&c.Addr, "addr", defaultAddr, "address to listen on")
	fs.StringVar(&c.Data, "data", "", "trak file that holds all sessions (default: sophie/sophie.trak in the user's configuration folder)")
	version := fs.Bool("version", false, "print the version and exit")
	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			fs.SetOutput(out)
			fmt.Fprintf(out, "%s %s\n\nusage: sophie [flags]   start, and print a login link; the model and\n                        everything else are set in the page\n\nflags:\n", Name, Version)
			fs.PrintDefaults()
			fmt.Fprintf(out, "\nCommands for the running Sophie, after the same -data, if any:\n"+cli.Usage+"\n", Prefix)
			return c, errDone
		}
		return c, err
	}
	if *version {
		fmt.Fprintln(out, Name, Version)
		return c, errDone
	}
	if fs.NArg() > 0 && !slices.Contains(cli.Commands, fs.Arg(0)) {
		return c, fmt.Errorf("%q is neither a flag nor a command; see sophie -help", fs.Arg(0))
	}
	c.Command = fs.Args()
	fs.Visit(func(f *flag.Flag) { c.AddrSet = c.AddrSet || f.Name == "addr" })
	if c.Data == "" {
		dir, err := os.UserConfigDir()
		if err != nil {
			return c, fmt.Errorf("no folder for the data file, use -data: %w", err)
		}
		c.Data = filepath.Join(dir, "sophie", "sophie.trak")
	}
	p, err := filepath.Abs(c.Data)
	if err != nil {
		return c, err
	}
	c.Data = p
	return c, os.MkdirAll(filepath.Dir(c.Data), 0o700)
}
