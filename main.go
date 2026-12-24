// Sophie is one binary: a thin application of Bittle's modules. Run it and
// open the login link it prints.
package main

import (
	"os"

	"github.com/desx/sophie/internal/app"
)

func main() {
	os.Exit(app.Main(os.Args[1:], os.Stdout, os.Stderr))
}
