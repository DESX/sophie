# What Sophie needs from Bittle

## Open

1. **A watchdog turn's reply needs the start call, and the prompt invites a needless kill.** Seen with qwen3-coder:30b on Bittle `8a633e0`, 2026-12-24. Message: "Run this and tell me what it printed: echo begin; sleep 40; echo finished". 4 s into the job: "While it runs: what is 7 times 6?" The model's reply in the watchdog turn was `sophie chat "42"`, `sophie kill 1`, `sophie done "..."`. It was refused for lacking the start call; the next watchdog turn sent the same with `sophie start 1` in front, and it ran: the answer reached the chat, but the job was killed before it printed `finished`, and the run ended without its result. Two things: a short answer in a watchdog turn could do without the start call, as a lone `done` now does; and the watchdog prompt's "use sophie kill to end the first script if the message calls for it" seems to read as an invitation. Letting the job run unless the message asks to stop it, said plainly, might help. One run only.

## Met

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
