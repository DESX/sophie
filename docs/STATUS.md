# Status, 2026-12-19

Sophie runs and does what section 5 of the plan asks with the fake backend, seen in a real browser. Four faults in Bittle's widgets are open; they are in [NEEDS.md](NEEDS.md) with repros.

## How it was run

Linux, headless Chromium driven by a Playwright that was already on the machine, window 1400 x 900. Each round used a temporary home folder and data file. Round 1 ran against Bittle `c12fe4a` with its uncommitted changes, round 2 against `d5aba79`. The machine has 2 cores (4 threads) and was busy with other work (load 4 to 7), and this browser draws without a graphics card, so the times are on the slow side.

Screenshots: `/tmp/claude-1000/s/117754719988/scratchpad/shots/` (a temporary folder: copy what you want to keep).

## Joel's list

| Check | Result | Round |
|---|---|---|
| Page loads, no console errors | Pass | 1, 2 |
| First run without configuration | Pass: one message answered at once; also started with no flags at all in an empty home | 1, 2 |
| A typed message makes a turn row | Pass: 1.0 s for the first message of a fresh file, under 0.2 s after that | 1, 2 |
| `@repeat 1000` | Pass, 13.3 s; numbers below | 1, 2 |
| `pace.reply` and `pace.bash` at 40 | Pass: text and byte counters grow in the closed and in the opened row, in steps of about 4 characters | 1 |
| Watchdog rows indented under their turn | Pass, 28 px | 1 |
| Stop | Pass: idle after 90 ms, the running script killed | 1 |
| Hide and unhide | Pass | 1 |
| Time-warp bar | Works: chat, tree and status go back, writing is off, Now returns. **Wrong:** "For" in the status bar (NEEDS 2) | 1 |
| A settings change applies live | Pass: `pace.reply` from 5 to 200 in the middle of a reply; 161 more bytes in the next second | 1 |
| Reconnects after the server restarts | Pass: 0.7 s after the server answers; an unsent draft stays, the next message works | 1 |
| Select and copy while rows arrive | Pass when scrolled up: rows do not move at all. **Fails at the bottom** while the chat follows (NEEDS 3) | 1 |

Round 2 repeated only the first four, because Bittle's change was about the speed of turns.

## 1000 turns at full speed

| | Round 1 | Round 2 |
|---|---|---|
| 1000 turns, page open | 16.0 s | 13.3 s |
| Each turn with no page open (300 turns) | 17.4 ms | 7.3 ms |
| Time between frames: median / 95% / worst | 16 / 50 / 90 ms | 17 / 56 / 122 ms |
| Rows in the page, at most | 120 | 120 |
| Jump to the top / middle / bottom | 64 / 75 ms / not measured | 62 / 53 / 58 ms |

The scrollbar spans all 1006 rows (6 more than 1000 because of compaction). So 1000 turns are not instant: with a page open they take about 13 s here. In a run of 300 turns the page added 2 to 3 ms a turn, of which about 1 ms is the server answering it; the rest is the browser taking processor time.

## Also checked, round 2

All pass: the new session dialog, tree folders and the folder limit, approval, the settings and connections dialogs, the fake login refused and then accepted, the full log, dark colours, and the guard (a foreign page, a foreign host name and a write without Bittle's header all get 403).

## Fixed in Sophie

* The time slider ignored the page's accent colour.
* In a window of 900 px the Now button lay under the backend button. Checked again at 1400, 1100, 900 and 600 px.

## Still broken, in Bittle

1. The timing strip paints fast runs in the colour of "auditing".
2. In the past, "For" in the status bar counts to the real now.
3. Text in the newest rows cannot be selected while the chat follows.
4. The chat's left column changes width, so text shifts sideways.

## Not tried

* Windows: it builds, nothing more.
* A real model endpoint, and Sophie's own login methods (key in a header, user name and password, key pair).
* Run contexts other than this computer, audits, child sessions, browser notifications.
* A file with 1000 sessions of 1000 turns.
* The access token, used when listening beyond this machine.

## Known limits

* Live text moves at most 10 times a second, not letter by letter.
* A click on the timing strip does nothing: the chat has no way to jump to a time yet.
* On loopback there is no access token, so another user of the same machine can reach the page.
* No encryption: beyond this machine, put Sophie behind something that provides it.
* Plateau 2 is not started.
