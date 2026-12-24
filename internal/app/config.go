package app

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

const (
	Name    = "Sophie"
	Version = "0.2.0"
	// Prefix is the command that programs call: sophie start, sophie done.
	Prefix = "sophie"

	defaultAddr = "127.0.0.1:7717"
)

// Config is everything that can be set. Every field has a default, so an
// empty command line works.
type Config struct {
	Addr    string // host:port to listen on
	AddrSet bool   // Addr was given, so do not fall back to another port
	Data    string // the trak file
	Token   string // access token; empty: the one kept from the last start, or a new one
	Use     string // the connection that sessions use; empty: the first by name
	URL     string // if set, the connection Use (or "main") is defined with it at start
	Model   string // its model's name; empty sends none
	KeyEnv  string // the environment variable that holds its key; empty: no login
}

// errDone means the arguments were handled in full, as with -version.
var errDone = errors.New("done")

func parseConfig(args []string, out io.Writer) (Config, error) {
	var c Config
	fs := flag.NewFlagSet("sophie", flag.ContinueOnError)
	fs.SetOutput(io.Discard) // the caller prints the error
	fs.StringVar(&c.Addr, "addr", defaultAddr, "address to listen on")
	fs.StringVar(&c.Data, "data", "", "trak file that holds all sessions (default: sophie/sophie.trak in the user's configuration folder)")
	fs.StringVar(&c.Token, "token", "", "access token, at least 22 letters and digits (default: the one kept next to the data file, or a new one)")
	fs.StringVar(&c.Use, "use", "", "the model connection that sessions use (default: the first by name)")
	fs.StringVar(&c.URL, "url", "", "define the connection -use, or main, at start: its OpenAI-style endpoint, up to and including the version, such as http://127.0.0.1:11434/v1")
	fs.StringVar(&c.Model, "model", "", "with -url: the model's name, as the endpoint knows it")
	fs.StringVar(&c.KeyEnv, "key-env", "", "with -url: the environment variable that holds the endpoint's key (default: no login)")
	version := fs.Bool("version", false, "print the version and exit")
	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			fs.SetOutput(out)
			fmt.Fprintf(out, "%s %s\n\nusage: sophie [flags]   start, and print a login link\n\nflags:\n", Name, Version)
			fs.PrintDefaults()
			return c, errDone
		}
		return c, err
	}
	if *version {
		fmt.Fprintln(out, Name, Version)
		return c, errDone
	}
	if fs.NArg() > 0 {
		return c, fmt.Errorf("%q is not a flag; see sophie -help", fs.Arg(0))
	}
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
