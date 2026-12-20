// Sophie is one binary: a thin shell over the Bittle engine. Run it with no
// arguments and open the URL it prints.
package main

import (
	"os"

	"github.com/desx/bittle"

	"github.com/desx/sophie/internal/app"
)

func main() {
	bittle.AskpassMain() // must come first; see Bittle's INTERFACE.md, 1.4
	os.Exit(app.Main(os.Args[1:], os.Stdin, os.Stdout, os.Stderr))
}
