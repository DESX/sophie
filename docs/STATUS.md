# Status, 2026-12-19

Section 5 of the plan, Sophie's parts of sections 1 and 9, and Joel's later update are written. **Nothing has been run**: no start of the binary, no page in a browser, no login.

Checked: `go vet`, static builds for Linux and Windows, `node --check` on every script, the colour contrast of the page's main text and control colours by calculation, and the code read against the plan and against Bittle's code.

## Done

| Plan | Where |
|---|---|
| 1 One binary, zero-config start, prints a URL | `main.go`, `internal/app/` |
| 1 Harness folder `.sophie` | `internal/app/config.go` |
| 1, 5 Login methods: API key (Bittle's), key in a header, user name and password, key pair for an expiring token | `internal/login/` |
| 5 Top bar: name, version, backends, connection, time warp | `index.html`, `app.js` |
| 5 Left pane: tree, table, folder limit, shut and reopen | `sessions.js`, `layout.js`, Bittle's tree and table |
| 5 Centre: status bar, timing strip, Chat, Full log, Settings | `app.js`, Bittle's widgets |
| 5 Text entry: height, Send, Stop, notify when idle | `composer.js` |
| 5 Login panel, connections, default and global settings | `dialogs.js`, Bittle's widgets |
| 3.7 Run context chosen when a session starts | `dialogs.js` |
| 9 Test rig | `sophie scenario`, `sophie generate`, `-time-scale`; the fake backend is a connection like any other |

Joel's update: the tree is Bittle's and Sophie's is gone; no code names the fake backend; Sophie's own refreshes never overlap and are paced, and the rest of the drawing is Bittle's, which gathers updates and keeps a window of rows; live text shows in closed and opened chat rows (Bittle); one scale for space and type, visible focus, strips that keep their height while data loads.

## Try first

1. `go build . && ./sophie`, open the URL, type a message.
2. With `pace.reply` and `pace.bash` set to about 40 in the session's Settings tab, send another and watch the chat row, closed and opened.
3. Send `@repeat 1000` and scroll while it runs.
4. `./sophie generate --out big.trak --sessions 1000 --turns 1000`, then `./sophie -data big.trak`.

## Unsure

* **Looks.** Nobody has seen the page. The heights kept for the status bar and the timing strip are worked out from Bittle's styles and may be a few pixels off.
* **Burst updates.** Bittle draws at most every 100 ms rather than on every frame. Live counters and text arrive up to 10 times a second, so slow text grows in small steps, not letter by letter.
* **The token login** follows the OAuth 2.0 form. An endpoint with its own way of trading keys needs its own method in `internal/login/`.
* **Windows.** It builds. A `bash` must be there for scripts; see Bittle's STATUS.md. If started by double click and it fails, the window closes before the message can be read.
* **Several users on one machine.** On loopback there is no access token, so another user of the same machine can reach the page.

## Left out

* A click on the timing strip does nothing: Bittle reports the time, but the chat has no way to jump to a time yet.
* Encryption. Beyond this machine, put Sophie behind something that provides it, or use a tunnel.
* Plateau 2.
