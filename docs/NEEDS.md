# What Sophie needs from Bittle

## Open

1. **The engine on the kernel.** The kernel is merged into Bittle's `main` (`0fc6e58`), but Sophie can't use it: its names are private, and only `kernel.Main`, the terminal harness, is exported. Since `3de9ca9` it is also exported as `kernel.Machine`, but the engine Sophie runs on (`bittle.Open`, `web.Handler`, the widgets) does not use the kernel yet. Sophie needs the engine's loop to run on the kernel behind the same interface, or a documented, exported host it can mount the same way. Until then Sophie stays on the current engine, unchanged.

2. **A failing backend's dot is grey, not red.** `bittle.css` lists `broken` and `expired` among the trouble states (`--bittle-trouble`) but not the new `failing`, so its button shows a grey dot next to the word, much like a quiet one. Repro: `backend add dead http url=http://127.0.0.1:9/v1 model=x login=none`, send a message with it, look at the top bar. Adding `[data-state=failing]` to that rule would do.

## Met

Met in Bittle `3de9ca9` and checked in Sophie on 2026-12-24:

* An endpoint that never answers is given up after the http option `silence` (default 120 s); with `silence=5` the backend showed `failing` after 5 s.
* A backend whose requests fail shows `failing` on its button, with the reason.
* A reply that is only `done` or `blocked` needs no start call. The real task that looped for 11 turns before took 1 turn.


Four faults found by running Sophie in a browser on 2026-12-19 are fixed in Bittle `3b19d3f`, the commit `go.mod` names, and were checked again with it on 2026-12-20:

1. The timing strip painted fast runs in the colour of "auditing".
2. In the past, "For" in the status bar counted to the real now.
3. Text in the newest rows could not be selected while the chat followed. Now the chat waits while text is selected, and then catches up.
4. The chat's left column changed its width.
