// Sophie is one binary: a thin application of Bittle's modules. Run it and
// open the login link it prints.
package main

import (
	"os"

	"github.com/desx/bittle/secret"

	"github.com/desx/sophie/internal/app"
)

func main() {
	secret.Main() // first: when ssh runs Sophie as its askpass, that is all it does
	os.Exit(app.Main(os.Args[1:], os.Stdin, os.Stdout, os.Stderr))
}
