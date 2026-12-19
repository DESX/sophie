// Sophie is one binary: a thin shell over the Bittle engine. Run it with no
// arguments and open the URL it prints.
package main

import (
	"fmt"
	"os"

	"sophie/internal/app"
)

func main() {
	if err := app.Main(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "sophie:", err)
		os.Exit(1)
	}
}
