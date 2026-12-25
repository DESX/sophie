# Decisions

Choices made where Bittle or the plan is silent, or where it left a range.

* **Data file.** `sophie/sophie.trak` in the user's configuration folder (`~/.config` on Linux, `%AppData%` on Windows). `-data` overrides it.
* **An old data file is refused, not read.** Sophie 0.1's file has the old engine's format. Before the host opens a file, Sophie checks that its schema has the host's `sessions.*.kernel`; if not, it stops and says how to start fresh. Sophie is pre-release, so nothing is converted, connections included.
* **Address.** `127.0.0.1:7717`. If that port is busy and `-addr` was not given, any free port is used. The printed login link is always the real one.
* **Two flags.** `-addr` and `-data`: what is needed before the page is open. No `-token`: a command line is seen by every local user, and guard keeps the token in the token file next to the data file, or makes one. The model, the run context and every limit are Bittle's settings and connections, set in the page.
* **One program, three uses.** `sophie [flags]` serves the page; `sophie [-data FILE] list|start|send|show|follow|stop|link` is Bittle's cli against the running Sophie, through the token file next to that data file; and ssh runs `sophie` as its askpass (`secret.Main`, first in `main`).
* **SSH as bittle serve wires it.** A run context's ssh hops and a tunnel's ssh ask the person through secret's widget, with `known_hosts` next to the data file; each askpass token is bound to its ssh (`secret.Bind`). `internal/app/ssh.go` is serve's `runner`, `tunnels` and `bind`, in the same shape. As in serve, web's output endpoint refuses a session whose run context is remote.
* **Tunnels in a panel shown at start.** The tunnels widget, with the agent's requests and the framed pages, is in a panel under the header that the **Tunnels** button hides, open by default so an agent's request is seen. secret's questions are above everything, as in serve, since a tunnel's login comes without a session.
* **The tunnel module's help names `sophie tunnel`.** Bittle's `tunnel.Prompt` says `bittle tunnel` instead of the host's prefix; Sophie rewrites it in one line (NEEDS).
* **The model when none is named.** The setting `model` is empty by default; then the first connection by name answers, looked up at each request, so a first connection added in the page works for sessions that already exist.
* **Approval mode is a setting.** Sophie adds the setting `approve` (off by default, per session) and gives approve's `On` that value.
* **One page.** The sessions table on the left, the picked session's status, chat, approval and compose box on the right. The new-session form and the settings (connections, defaults, global) open above it, and a session's own settings above its chat. The picked session is in the address as `#N`.
* **No CSP of Sophie's own.** Guard's policy (`default-src 'self'`) holds, with the tunnels' origins as its `frame-src`; the page has no inline script or style, which `internal/web/web_test.go` checks. The tunnels' `Ancestors` are the page's origins: the address it prints, and `localhost` with the port when that is loopback.
