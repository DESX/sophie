# What Sophie needs from Bittle

## Open

Nothing open in the old engine; what Sophie needs next is in Bittle's ARCHITECTURE.md (the modules), and the gaps sent to Bittle on 2026-12-24 are:

1. **A composer**: the message box with a draft per session, Enter to send, the text given back when a send fails, read-only while the session is not writable, and an optional note when a session goes idle. About 100 lines of Sophie's JavaScript today (`composer.js`).
2. **A new-session form** with the defaults filled in: name, folder and run context, including its hops. About 90 lines today (`dialogs.js`).
3. **The header set for framing tunnels**: Sophie should not write tunnel origins into its own CSP; guard or web could send the whole set, with `frame-src` for the open tunnels.
4. **Watchdog turns under their job** in the chat's full log, as the current chat shows them.

## Met

* **A watchdog turn's reply and the needless kill** (Bittle `f7dc76b`): a check script needs no start call, and the watchdog prompt now says to leave the job running unless asked. Seen with qwen3-coder:30b on `8a633e0`: the reply `chat "42"`, `kill 1`, `done` was refused for lacking the start call, then sent again with it, and the 40 s job was killed before its last line. Not yet run again in Sophie, which is still on `8a633e0`.
* **The engine on the kernel** (Bittle `8a633e0`): the engine's loop runs on the kernel behind the same interface. Sophie needed no change; checked on 2026-12-24 with all browser checks, the failing endpoints and a real model.
* **The colour of `failing`** (Bittle `72372d1`).

Met in Bittle `3de9ca9` and checked in Sophie on 2026-12-24:

* An endpoint that never answers is given up after the http option `silence` (default 120 s); with `silence=5` the backend showed `failing` after 5 s.
* A backend whose requests fail shows `failing` on its button, with the reason.
* A reply that is only `done` or `blocked` needs no start call. The real task that looped for 11 turns before took 1 turn.


Four faults found by running Sophie in a browser on 2026-12-19 are fixed in Bittle `3b19d3f`, the commit `go.mod` names, and were checked again with it on 2026-12-20:

1. The timing strip painted fast runs in the colour of "auditing".
2. In the past, "For" in the status bar counted to the real now.
3. Text in the newest rows could not be selected while the chat followed. Now the chat waits while text is selected, and then catches up.
4. The chat's left column changed its width.
