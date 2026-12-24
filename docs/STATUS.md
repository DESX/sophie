# Status, 2026-12-24

Sophie runs with the built-in test backend, seen in a real browser on Linux. No fault is known to be open. It has not been used with a real model.

It is built with Bittle `8a633e0` and trak `7cd4a56`, as `go.mod` says. A clean clone builds for Linux with an empty module cache; it also compiles for Windows.

**Sophie runs on Bittle's kernel** since Bittle `8a633e0` (2026-12-24): the engine's loop is the kernel's now, behind the same interface, so Sophie's code did not change. Checked: all 12 browser checks, the failing endpoints, and two real models.

## Against the foundation, 2026-12-24

[FOUNDATION.md](FOUNDATION.md) is new. A fresh reader audited Sophie against it at Bittle `8a633e0`. About 360 of Sophie's 573 lines of Go and 430 of its 595 lines of JavaScript are logic that belongs in Bittle, or that Bittle already has.

* **Moves down:**
  * the guard (100 lines; Bittle's `guard`);
  * the login methods (132; `connections`);
  * the listener fallback, the browser opener and the page serving with its headers (about 75);
  * the session pick in the address and the row tracking (about 85; `web` and `table`);
  * the composer (99) and the new-session form (88), which have no module yet (NEEDS.md);
  * the splitters and tabs (103), unless they count as layout;
  * the connection lamp and the busy and writable logic (20).
* **Deleted:**
  * `login.ending` (it copies Bittle's);
  * `page.paced` (it copies the widgets' own pacing);
  * `layout.store` and its dead export (it copies `saved`);
  * the hide and unhide button (the tree does it).
* **Not met yet:**
  * the start call carries a level and a summary, not the message, and it is compulsory, not opt-in;
  * the agent has no default plain-text query of the conversation;
  * on loopback no token is needed, so the agent's own scripts can call Sophie's API as the person;
  * a login's note keeps the last 4 characters of the key in the data file.

  Bittle's ARCHITECTURE.md (`4ec7845`) answers each of these with a module: `messaging`, `history`, `guard` (a token on loopback too) and `connections` ("the record never holds a secret").
* **The 10,000-turn check:** `e2e/ten.mjs`, first run at Bittle `8a633e0` on a machine loaded by other work, 8 runs:
  * open: 200 to 660 ms;
  * jumps to 8 points: 35 to 75 ms in most runs; two runs took 80 to 155 ms while the machine was busiest, and Sophie's reads stayed at 6 to 47 ms;
  * frames while scrolling: median 16 ms, but 99% within 40 to 110 ms. A single long frame is common, so the frame target is missed in most runs. 1,000 turns give much the same, so it is not the length.
  * at most 120 rows in the page.

## Tests

`go test ./...` takes about two seconds. It covers the access guard (other sites, foreign host names, the token by address, cookie and bearer), the login methods (with a local token server: both grants, expiry as number or text, refusals, a redirect that must not be followed), the flags, the fallback to a free port, and that every file the page names is served with a type browsers accept. Each test was checked by breaking the code it covers on purpose: 9 breaks, all caught.

## Round 6, 2026-12-24, with Bittle `8a633e0`: the engine on the kernel

* **Browser checks:** all 12 pass. 1000 turns in 7.9 s on a quiet machine; frames median 17 ms, 95% within 44 ms, worst 59 ms; at most 120 rows in the page; jumps to the top and bottom in 44 and 81 ms.
* **Failing endpoints:** as in round 5, now with a red dot.
* **qwen3.5:4b, local:** the file task ended with `done` in 3 turns; one reply was refused, rightly, since the model echoed the harness's message back.
* **qwen3-coder:30b, on another machine:** a 40 s job, with a question typed 4 s in. A watchdog turn came at once and the model answered "42" in the chat, but it also killed the job, which never printed its last line, and its first answer was refused for lacking the start call. NEEDS.md item 1. One run.

## Round 5, 2026-12-24, with Bittle `3de9ca9`

* **The real task again**, same model and words: done in 1 turn. The model made the file, counted its lines and ended the run with `done: Created notes.txt with numbers 1 to 5. The file has 5 lines.`
* **Failing endpoints:** a refused connection and an unknown model show `failing` on their buttons; an endpoint that never answers is given up after its `silence` setting.
* **Browser checks:** all 12 pass (100 turns, `TURNS=100`, on a quieter machine: 0.9 s; idle 86 ms after Stop).
* **Explained since:** in 2 of about 9 runs, the test's Sophie (exit code 0) and its browser ended together. It was my own test harness. Both runs were wrapped in `timeout 120` and `timeout 150`, and both ran that long because of an off-by-one in the turn count, which made the turns check wait its full 120 s. GNU `timeout` sends SIGTERM to its whole process group. Sophie shares that group with node and exits 0 on SIGTERM. Playwright catches SIGTERM and closes its browser; node catches it as well and goes on. The second run printed "The check script got SIGTERM.", and the first ran before that line existed. The earlier note that "node got no signal" was wrong for the same reason. Sophie now prints the signal it stops on (`sophie: stopping on terminated`). The other causes a fresh reader found, ranked lower and not seen: a kill by name or port from another program on this machine (none found that matches Sophie or Chromium), and Bittle's runner killing a reused process group after Stop.

## Round 4, 2026-12-24

The browser checks are now a script in the repository, `e2e/run.mjs` (see the README). On 2026-12-24 all 12 passed against Bittle `3b19d3f`, on a machine with a load of 15 to 20 on 4 threads from other work: 1000 turns in 31.1 s; frames median 19 ms, 95% within 103 ms, worst 250 ms; at most 120 rows in the page; jumps to the top and bottom in 102 and 84 ms; idle 164 ms after Stop; reconnected 526 ms after the server was back. An earlier run at a load of 39 failed the 1000 turns (669 after 45 s), and in one run both the browser and the server vanished at the same moment, cause unknown; it did not happen again.

Also on 2026-12-24, by hand:

* **A real model, for the first time.** A connection to a local model server was added in the page's Connections form, and a session started on it with the New dialog. Model qwen3.5:4b, effort `none`. It made the file it was asked for and counted its lines in its third turn, but never ended, because a reply that only called `done` was refused. Fixed in Bittle since; see round 5.
* **Failing endpoints.** A refused connection and an unknown model show `trouble` with the right reason in the status bar. The backend's own button still says `ready` (NEEDS 3). An endpoint that never answers leaves the session `waiting` with no end (NEEDS 2); Stop ends it in 68 ms.
* **Fixed in Sophie:** Stop was enabled while the session was idle. It now follows the session's state, from live events as well as the session list.

## How it was run

Linux, a headless browser, window 1400 x 900, and a temporary home folder and data file each time. Round 1 ran against Bittle `c12fe4a` with changes that were not committed yet, round 2 against `d5aba79` (both 2026-12-19), round 3 against `3b19d3f` (2026-12-20). In rounds 1 and 2 the machine, with 2 cores, was busy with other work. The browser drew without a graphics card.

## What was checked

| Check | Result | Round |
|---|---|---|
| Page loads, no console errors | Pass | 1, 2, 3 |
| First run without configuration | Pass: one message answered at once; also started with no flags at all in an empty home | 1, 2 |
| A typed message makes a turn row | Pass: 1.0 s for the first message of a fresh file, under 0.2 s after that | 1, 2 |
| `@repeat 1000` | Pass, 7.5 s in round 3; numbers below | 1, 2, 3 |
| `pace.reply` and `pace.bash` at 40 | Pass: text and byte counters grow in the closed and in the opened row, in steps of about 4 characters | 1 |
| Watchdog rows indented under their turn | Pass, 28 px | 1 |
| Stop | Pass: idle after 90 ms, the running script killed | 1 |
| Hide and unhide | Pass | 1 |
| Time-warp bar | Works: chat, tree and status go back, writing is off, Now returns. "For" in the status bar was wrong in round 1 and right in round 3 | 1, 3 |
| A settings change applies live | Pass: `pace.reply` from 5 to 200 in the middle of a reply; 161 more bytes in the next second | 1 |
| Reconnects after the server restarts | Pass: 0.7 s after the server answers; an unsent draft stays, the next message works | 1 |
| Select and copy while rows arrive | Pass when scrolled up: rows do not move at all. At the bottom, while the chat follows, it failed in round 1 and passes in round 3 | 1, 3 |

Round 2 repeated only the first four, because the change in Bittle was about the speed of turns. Round 3 checked the four faults of round 1 (see [NEEDS.md](NEEDS.md)), the first message, the console and the time for 1000 turns. The rest was not repeated.

## 1000 turns at full speed

| | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| 1000 turns, page open | 16.0 s | 13.3 s | 7.5 s |
| Each turn with no page open (300 turns) | 17.4 ms | 7.3 ms | not measured |
| Time between frames: median / 95% / worst | 16 / 50 / 90 ms | 17 / 56 / 122 ms | not measured |
| Rows in the page, at most | 120 | 120 | not measured |
| Jump to the top / middle / bottom | 64 / 75 ms / not measured | 62 / 53 / 58 ms | not measured |

The scrollbar spans all 1006 rows (6 more than 1000 because of compaction). So 1000 turns are not instant. How much of the faster round 3 is Bittle's change and how much a quieter machine was not looked into. In a run of 300 turns in round 2 the page added 2 to 3 ms a turn, of which about 1 ms is the server answering it; the rest is the browser taking processor time.

## Also checked, round 2

All pass: the new session dialog, tree folders and the folder limit, approval, the settings and connections dialogs, the fake login refused and then accepted, the full log, dark colours, and the guard (a foreign page, a foreign host name and a write without Bittle's header all get 403). In round 3: listening beyond this machine, a request without the access token gets 401 and one with it is let in.

## Fixed in Sophie

* The time slider ignored the page's accent colour.
* In a window of 900 px the Now button lay under the backend button. Checked again at 1400, 1100, 900 and 600 px.

## Not tried

* Windows: it builds, nothing more.
* Real models on longer work; each task above ran once. Sophie's own login methods against a real server (they are tested against a local test server).
* Run contexts other than this computer, audits, child sessions, browser notifications.
* A file with 1000 sessions of 1000 turns.

## Known limits

* Live text moves at most 10 times a second, not letter by letter.
* A click on the timing strip does nothing: the chat has no way to jump to a time yet.
* On loopback there is no access token, so another user of the same machine can reach the page.
* No encryption: beyond this machine, put Sophie behind something that provides it.
* Plateau 2 is not started.
