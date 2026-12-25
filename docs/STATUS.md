# Status, 2026-12-25

## Deployed

The deployed build is main's, on Bittle `68846c4`, since 2026-12-25; the record kept from the `bad09e5` build opened as it was.

The current build runs on the owner's machine, loopback only, at **http://127.0.0.1:7717/**, in its own tmux window `sophie-web`. It is not reachable from the network. Its data file holds two sessions: `ten thousand`, 10,000 turns written by `e2e/gen`, and `empty`. Its one connection, `local`, is a model server on the build machine reached through a loopback tunnel, with method `none`. To get in: `sophie -data FILE link` prints a one-time login link (FILE is that data file).

Checked after the move to `68846c4`, through its API: both sessions idle, the connection ready, the last 50 of 15,334 history rows in about 1 ms.

Checked after the first start, headless Chromium on the same machine (4 threads, load 15): the page came up in 439 ms; the 10,000-turn chat showed its latest rows in 1.8 s on the first open, while the file was still cold, and in 148 and 357 ms after that; history's last 50 items in under 1 ms. No console errors.

## In four parts

**Done.** Sophie is wiring and a page over Bittle's modules: host through settings, shell with secret's askpass, messaging, history, web, connections, settings, approve, tunnel and frame, guard, the widgets, and Bittle's cli as `sophie list|start|send|show|follow|stop|link`. Its own code is 378 Go lines of 600 and 131 page lines of 650 (FOUNDATION 6). Its old login code, composer, session list and dialogs are gone, and with them the note that kept a key's last 4 characters.

**Actually run.** `go vet` for Linux and Windows, a Windows build, `go test ./...`; `e2e/run.mjs` (19 checks), `e2e/frame.mjs` (a hostile page on another loopback origin, a cross-site login link, guard's and the tunnel's framing rules) and `e2e/ten.mjs` (open 66 to 225 ms, frames 17 ms, jumps 5 to 81 ms, at most 21 rows), against a fake model, in headless Chromium on Linux; the deploy above. Details below.

**Only read, not run.** Windows beyond the build; ssh, container and WSL run contexts and secret's questions with a real ssh; a tunnel proxying a real page (Bittle's own tunnel check covers the proxy); logins other than `none` against a real server (Bittle's connections tests cover them).

**Not mature yet.** A real model has not answered through Sophie 0.2: the local server did not answer under load, so whether a model keeps the start-call rule here is untested (Bittle's own runs with qwen3.5:4b did). The jump target misses under load (NEEDS 2). There is no notification when a session goes idle (NEEDS 1). `ten.mjs` hung once on a loaded machine (below). Old 0.1 data files are refused, not converted.

Sophie 0.2 runs on Bittle's host and modules, Bittle `68846c4` and trak `d014f89` (2.0.0), as `go.mod` says. It is seen in a real browser on Linux against a fake model; with a real model it has not answered yet (below). It compiles for Windows.

## Moved to Bittle `68846c4`, 2026-12-25 (branch `bittle68`)

`go.mod` pins Bittle by its pseudo-version, `v0.0.0-20261225022101-68846c4e59d4` (the `kernel` branch); trak stays `d014f89`. Sophie now uses:

* **`sshwire`:** `sshwire.Wire{Secret, KnownHosts, Logf}` with `.Shell(o, purpose)` for the runner and `.Tunnel(o)` for the tunnels, as bittle serve does. `internal/app/ssh.go` (72 lines) is deleted; what is left is 4 lines in `app.go`.
* **connections:** `Attach(h)` in place of the deprecated `Load`; `Model` straight as settings' `Model`, so an empty `model` asks connections' default at each request (the first by name that needs no login; a failing one stays the default). Sophie's `first` (15 lines) and its help text for `model` are gone.
* **tunnel:** its help names `{P}`, the host's prefix; Sophie's rewrite of `bittle tunnel` is gone.
* **web:** `Options.Remote` for sessions with a remote run context, and web's own open, which refuses links; Sophie's `Options.Open` (6 lines) is gone.
* **shell:** an empty `Folder` is the session's own `.bittle/sN`; Sophie no longer names it.
* **approve:** `Options.Bash` checks an edit with the session's bash (`shell.LocalBash`), none for a remote run context, as serve's `checkBash`. Like serve, the gate waits for the settings, which the host may ask for while it opens (NEEDS 4).
* **settings.css:** the settings widgets' look; Sophie's 3 lines of CSS are gone.
* **`<bittle-sessions>`:** the sessions list with Rename, Move, Hide and Stop, which follows the event stream itself; Sophie's own subscribe-and-refresh of the table is gone (old NEEDS 8).

Not needed by Sophie: `Module.PromptFor`, `TakesDone` (messaging uses it), `Host.Append` and `AppendThen` (connections and settings use them).

**Lines** (FOUNDATION 6, `wc -l`, without tests and e2e tools): Go 378 of 600 (`app.go` 251, `config.go` 79, `web.go` 32, `main.go` 16), was 450; JavaScript, CSS and HTML 131 of 650 (`index.html` 56, `app.js` 52, `style.css` 23), was 138.

**Run then**, on the 32-thread machine, very busy (load 34 to 48), Go 1.22, Node 20, headless Chromium, with a temporary HOME:

* `go vet` for Linux and Windows, a Windows build, `go test -count=1 -race ./...`: pass.
* `e2e/run.mjs`, 19 checks, all pass. New: a session renamed and hidden in `<bittle-sessions>`, and `sophie list` leaves it out while `list --all` shows it; settings.css lays the settings out (`.b-setting` is a grid); in approval mode an edit with a syntax error gets 422 from approve, checked by the session's bash. Changed: after a decision the approve widget stays, with "Past decisions (1)" folded, as Bittle's widget now does. A message answered 83 to 129 ms after Enter.
* `e2e/frame.mjs`: passes, unchanged.
* `e2e/ten.mjs`, ten runs: nine finished, seven passed; open 169 to 498 ms; frames median 17, 99% within 17 ms, worst 50 ms; jumps by the scrollbar 5 to 135 ms (two runs missed the 100 ms target at load 35 to 40, NEEDS 2), by the turn box 6 to 71 ms; at most 17 rows. Main's build (Bittle `bad09e5`), run beside it at the same load, passed three of three with jumps up to 99 ms. One run hung for more than 12 minutes and was stopped; a copy of another Sophie branch on the same machine hung the same way for over 2 hours. `ten.mjs` now gives up a wait for the chat's rows after 15 s and names the step, so a hang shows where; six runs after that change all passed, so where it hung is not known yet.

## Wired since, 2026-12-24 (Bittle `9bc4d72`, then `bad09e5`; NEEDS numbers as they were then)

* **secret:** the ssh of a run context's hops and of a tunnel asks the person for passwords and host keys in secret's widget, at the top of the page; ssh runs Sophie's own binary as its askpass (`secret.Main`, first in `main`); each token is bound to its ssh (`Bind`); host keys are in `known_hosts` next to the data file. `internal/app/ssh.go` is bittle serve's `runner`, `tunnels` and `bind` in the same shape (NEEDS 1). As in serve, web's output endpoint refuses a session with a remote run context.
* **tunnel and frame:** the agent's `sophie tunnel open|list|check|close`, the person's tunnels widget in a panel shown at start, a tunnel's page in a `bittle-frame`; guard's `Frames` are the tunnels' origins, the tunnels' `Ancestors` the page's own. tunnel's help said `bittle tunnel`; Sophie rewrites it to `sophie tunnel` (NEEDS 2).
* **cli:** `sophie [-data FILE] list|start|send|show|follow|stop|link`, Bittle's cli against the running Sophie through the token file next to the data file.
* **No `-token` flag**; `-addr` and `-data` stay.
* Kept, as Bittle does not cover them yet: the model when none is named (`first`) and the settings editor's 3 lines of CSS (NEEDS 4 and 5).

**Lines** (FOUNDATION 6, `wc -l`, without tests and e2e tools): Go 450 of 600 (`app.go` 251, `config.go` 79, `ssh.go` 72, `web.go` 32, `main.go` 16); JavaScript, CSS and HTML 138 of 650 (`index.html` 55, `app.js` 57, `style.css` 26).

**Run then**, on the 32-thread machine, busy (load 14 to 23), Go 1.22, Node 20, headless Chromium:

* `go vet` for Linux and Windows and a Windows build; `go test ./...`: also `-token` refused, a command parsed after `-data`, and `sophie list` with no server answered with exit code 1.
* `e2e/run.mjs`, 18 checks, all pass. New: the tunnels widget is shown with its open form; the system prompt names `sophie tunnel open` and not `bittle tunnel`; `sophie list` and `sophie show N --kind user --grep` work with the bearer from the token file (nothing found exits 1); `sophie link` prints a link that logs a fresh browser in. The approval check now reads the record instead of counting chat rows, which are virtualised and fewer with the tunnels panel open. A message answered 64 ms after Enter.
* `e2e/frame.mjs`: passes. New: with a tunnel the person opens (to a far end that does not exist, so its ssh fails and nothing is proxied), guard's `frame-src` is `'none'`, then exactly the tunnel's origin, then `'none'` after its close; the tunnel's own answers carry `frame-ancestors 'self'` and Sophie's two origins only; Sophie's page frames the tunnel's origin.
* `e2e/ten.mjs`, three runs, all pass: open 114 to 225 ms; frames median 17, 99% within 17, worst 17 ms; jumps by the scrollbar 9 to 79 ms, by the turn box 5 to 27 ms; at most 17 rows. On 4 threads at a load of 4, one run missed the jump target (102 to 118 ms, three of eight; NEEDS 7).

## What moved, 2026-12-24

The old engine (`bittle.Open`, `legacy/web`, `backend.HTTPKind`, `cli`) is no longer imported. Sophie now picks:

| Bittle | For |
|---|---|
| `host`, through `settings.Open` | the sessions, in one trak file |
| `shell`, through `settings.Shell` (since, serve's runner with `secret`) | running the programs, in `.bittle/sN` of the working folder |
| `messaging` | the start call that carries each message (FOUNDATION 3) |
| `history` | `sophie history` for the agent, and the chat's pages (FOUNDATION 4) |
| `web` | sessions, send, stop, the event stream, output |
| `connections` | model connections and their logins, in memory only (FOUNDATION 5) |
| `settings` | defaults, per-session and global values; the new-session form |
| `approve` | approval mode, per session, with Sophie's setting `approve` |
| `guard` | the token on loopback too, the one-time login link, the token file next to the data file, the CSP |
| `widgets` | the sessions table, status, chat, compose, approval, connections and settings |

**Deleted from Sophie:** `internal/login` (162 lines: its methods are `connections`' now, and its note that kept a key's last 4 characters went with it), `open.go`, and of the page `composer.js`, `sessions.js`, `page.js`, `dialogs.js` and `layout.js` (about 480 lines), with most of `index.html` and `style.css`. The flags `-time-scale` and `-open` are gone, and so were the command-line commands (`sophie session list`) until Bittle's new `cli` (above).

**Lines** (FOUNDATION 6, without tests and e2e tools): Go 317 of 600 (`app.go` 200, `config.go` 72, `web.go` 32, `main.go` 13); JavaScript, CSS and HTML 126 of 650 (`index.html` 48, `app.js` 54, `style.css` 24). Before: about 570 and 600.

**Data:** a file of Sophie 0.1 is refused at start with how to start fresh (README); it is not converted.

## What was run

Go tests and the browser checks ran on a quiet 32-thread Linux machine (Go 1.22, Node 20, headless Chromium), and earlier also here, on 4 threads under a load of 5 to 13 from other work.

* `go vet` for Linux and Windows, a Windows build, and `go test ./...` (under a second): the flags, the free-port fallback, the refusal of an old file, of a file that is not trak, and the acceptance of a new or empty one; connections and settings kept across a restart in a real data file, a model setting that names no connection refused; every page file served with a type browsers accept, and no inline script or style.
* `e2e/run.mjs`, 15 checks, all pass: a connection added through the API; the printed login link opens the page; a session from the new-session form; a message answered live with the agent's three messages (59 ms after Enter on the quiet machine); the system prompt carries messaging's start call and history; a reply without the start call is refused and the model told why; the agent reads the user's earlier message with `sophie history user --grep`; a script reads the history with the bearer token, and without it gets 401; Stop ends a long job, and the table follows; the connection is ready in the settings panel; in approval mode a program waits and runs once approved; a reload and a second session; a restart of Sophie, after which the page comes back by itself; no CSP violation and no console error. The fake model is a chat-completions server inside the script, whose replies follow the start-call rule.
* `e2e/frame.mjs`: passes. A page on another loopback origin (`t-check.localhost`) can't read the sessions, history or connections, can't start a session by fetch, by a simple request or by a form, gets no events; Sophie's page can't be framed; a login link followed from another site lands on a working page.
* `e2e/ten.mjs`, on Bittle's chat widget, 10,000 turns written by `e2e/gen` in about 0.5 s. Five runs on the quiet machine, all pass:
  * open: 66 to 123 ms (target 1 s);
  * frames while scrolling back by wheel and while dragging from the end to the start: median 17 ms, 99% within 17 ms, worst 17 ms (targets 20 and 50);
  * jumps by the scrollbar to 8 points: 6 to 81 ms; by the turn box to 4 turns: 7 to 30 ms (target 100);
  * at most 21 row elements in the page.

  Here, under a load of 5 to 9 on 4 threads: open 232 to 350 ms, frames the same but a worst of 33 to 67 ms, and jumps up to 101 ms once, which missed the target (NEEDS 7).
* **A real model, qwen3.5:4b on a local server, no key:** a connection added through the API showed `ready`; the task "make a file notes.txt with the numbers 1 to 5, then tell me how many lines it has" got no answer: the server sent nothing for 2 minutes, and the request failed with "nothing arrived from the endpoint for 2m0s", to be tried again. A one-word request straight to the server timed out after 30 s as well, while this machine was at a load of 13, so the server, not Sophie, was stuck. Whether a real model follows the start-call rule in Sophie 0.2 is not known yet. With the old engine, the same model did the task (Sophie 0.1, below).

## Not tried

* Windows: it builds, nothing more.
* A real model that answered; real models on longer work.
* SSH, container and WSL run contexts (`run_context`), and secret's questions with a real ssh: wired, not run.
* A tunnel that proxies a real page at a far end (NEEDS 3).
* Logins other than `none` against a real server (connections' own tests cover them).
* A file with many long sessions.

## Before 0.2

Sophie 0.1 ran on Bittle's old engine, from Bittle `c12fe4a` (2026-12-19) to `27e0076` (2026-12-24). Its checks then: 12 browser checks with the built-in test backend, 1000 turns in 7.5 s, the time-warp bar, approval, failing endpoints, and two real models (qwen3.5:4b did a small file task in 3 turns; qwen3-coder:30b answered a question during a job but also killed it). Its 10,000-turn check on the old chat: open 200 to 660 ms, jumps 35 to 155 ms, frames median 16 ms with 99% within 40 to 110 ms, so the frame target was missed. The details are in this file's history in git.
