# Status, 2026-12-24

Sophie 0.2 runs on Bittle's host and modules, Bittle `4455c0d` and trak `341c3cd`, as `go.mod` says. It is seen in a real browser on Linux against a fake model; with a real model it has not answered yet (below). It compiles for Windows.

## What moved, 2026-12-24

The old engine (`bittle.Open`, `legacy/web`, `backend.HTTPKind`, `cli`) is no longer imported. Sophie now picks:

| Bittle | For |
|---|---|
| `host`, through `settings.Open` | the sessions, in one trak file |
| `shell`, through `settings.Shell` | running the programs, in `.bittle/sN` of the working folder |
| `messaging` | the start call that carries each message (FOUNDATION 3) |
| `history` | `sophie history` for the agent, and the chat's pages (FOUNDATION 4) |
| `web` | sessions, send, stop, the event stream, output |
| `connections` | model connections and their logins, in memory only (FOUNDATION 5) |
| `settings` | defaults, per-session and global values; the new-session form |
| `approve` | approval mode, per session, with Sophie's setting `approve` |
| `guard` | the token on loopback too, the one-time login link, the token file next to the data file, the CSP |
| `widgets` | the sessions table, status, chat, compose, approval, connections and settings |

**Deleted from Sophie:** `internal/login` (162 lines: its methods are `connections`' now, and its note that kept a key's last 4 characters went with it), `open.go`, and of the page `composer.js`, `sessions.js`, `page.js`, `dialogs.js` and `layout.js` (about 480 lines), with most of `index.html` and `style.css`. The flags `-time-scale` and `-open` are gone, and so are the command-line commands (`sophie session list`): Bittle's `cli` is still the old engine's (NEEDS 4).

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
* SSH, container and WSL run contexts (`run_context`); SSH with a password needs `secret`, which is not wired (NEEDS 1).
* Logins other than `none` against a real server (connections' own tests cover them).
* A file with many long sessions.

## Before 0.2

Sophie 0.1 ran on Bittle's old engine, from Bittle `c12fe4a` (2026-12-19) to `27e0076` (2026-12-24). Its checks then: 12 browser checks with the built-in test backend, 1000 turns in 7.5 s, the time-warp bar, approval, failing endpoints, and two real models (qwen3.5:4b did a small file task in 3 turns; qwen3-coder:30b answered a question during a job but also killed it). Its 10,000-turn check on the old chat: open 200 to 660 ms, jumps 35 to 155 ms, frames median 16 ms with 99% within 40 to 110 ms, so the frame target was missed. The details are in this file's history in git.
