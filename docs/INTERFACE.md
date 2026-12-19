# What Sophie expects from Bittle

Written before Bittle's own `docs/INTERFACE.md` existed. Where the two differ, Bittle's file wins and Sophie adapts; anything Sophie needs that Bittle does not offer is in [NEEDS.md](NEEDS.md).

Sophie touches Bittle in exactly two places, so a change in Bittle's API is a change in two files:

* Go: `internal/app/engine.go`
* Browser: `internal/web/static/engine.js`

## Go library

* Open an engine from a config value, get an `http.Handler`, close it. The handler serves the live API and the widget files under a prefix.
* The config value carries: application name and version, the trak file path, the harness folder name (`.sophie`), the command prefix (`sophie`), the login methods and the clock scale.
* With an empty config the fake backend is connected and is the default.
* The helper commands in a session's shell reach the engine through a Bittle mechanism. If they need a binary, Sophie's binary hands its arguments to Bittle's command line.
* Login methods are registered by the application: a name, a list of fields (name, label, secret or not), and a function that turns the entered values into a credential.

## Live connection

* One connection per page, owned by Bittle's client script. It reconnects by itself and reports its state.
* Any view can be read live or as of a past time; a page-wide "as of" value switches every widget together. While it is set, every write is refused.
* Operations: create a session; rename, move, hide, unhide; send a message; stop; approve, edit, reject; change a setting; log in, log out.

## Widgets

Custom elements, no build step, each usable alone:

* table: source, columns, filter, sort, sticky bottom, in-place edit, gear, expandable rows, selection event
* status bar, timing strip, settings editor, login panel, time-warp bar
* One event-type colour scheme, as CSS custom properties.

## What Sophie supplies

* The binary: flags, the default paths, the listener, the printed URL.
* The login methods.
* The page: top bar, left pane (tree and table), centre (status, timing, tabs), composer, splitters, notification permission.
