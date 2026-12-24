# Decisions

Choices made where Bittle or the plan is silent, or where it left a range.

* **Data file.** `sophie/sophie.trak` in the user's configuration folder (`~/.config` on Linux, `%AppData%` on Windows). `-data` overrides it.
* **An old data file is refused, not read.** Sophie 0.1's file has the old engine's format. Before the host opens a file, Sophie checks that its schema has the host's `sessions.*.kernel`; if not, it stops and says how to start fresh. Sophie is pre-release, so nothing is converted, connections included.
* **Address.** `127.0.0.1:7717`. If that port is busy and `-addr` was not given, any free port is used. The printed login link is always the real one.
* **Three flags.** `-addr`, `-data` and `-token`: what is needed before the page is open. The model, the run context and every limit are Bittle's settings and connections, set in the page.
* **The model when none is named.** The setting `model` is empty by default; then the first connection by name answers, looked up at each request, so a first connection added in the page works for sessions that already exist.
* **Approval mode is a setting.** Sophie adds the setting `approve` (off by default, per session) and gives approve's `On` that value.
* **One page.** The sessions table on the left, the picked session's status, chat, approval and compose box on the right. The new-session form and the settings (connections, defaults, global) open above it, and a session's own settings above its chat. The picked session is in the address as `#N`.
* **No CSP of Sophie's own.** Guard's policy (`default-src 'self'`) holds; the page has no inline script or style, which `internal/web/web_test.go` checks.
* **Not wired yet:** `secret`, `tunnel` and `frame` (NEEDS.md, 1 and 2).
