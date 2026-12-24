# What Sophie needs from Bittle

## Open

1. **The engine on the kernel.** The kernel is merged into Bittle's `main` (`0fc6e58`), but Sophie can't use it: its names are private, and only `kernel.Main`, the terminal harness, is exported. The engine Sophie runs on (`bittle.Open`, `web.Handler`, the widgets) does not use the kernel yet. Sophie needs the engine's loop to run on the kernel behind the same interface, or a documented, exported host it can mount the same way. Until then Sophie stays on the current engine, unchanged.

2. **An endpoint that never answers holds a session in "waiting" for good.** The http kind sets no timeout. Repro: a server that accepts connections and never replies (`python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",7850));s.listen();c=[s.accept() for _ in range(9)]'`), then `backend add silent http url=http://127.0.0.1:7850/v1 model=x login=none` and `session start --set backend=silent hello`. After 39 s it still showed `waiting`, with nothing to say why. Stop works (68 ms). The kernel's inference timeout, time without a new piece, would cover it.
3. **A backend that fails stays "ready" in `api/backends` and on its button.** Repro: `backend add dead http url=http://127.0.0.1:9/v1 model=x login=none`, or a model name the server lacks, then send a message with it. The session shows `trouble` with the right reason (`connection refused`, `model 'no-such-model' not found`), but the backend's button in the top bar, the first place to look, still says `ready`.

4. **A reply that only ends the run is refused, so a real model can't finish.** Seen with qwen3.5:4b (effort `none`), local, on 2026-12-24. Task: "Make a file notes.txt with the numbers 1 to 5, one per line. Then tell me how many lines it has." It made the file and counted the lines in its third turn. Then it replied `sophie done "Created notes.txt ... 5 lines."` alone. That was refused for lacking the start call. It verified again so as to have a valid script, then sent `sophie done` alone again, and so on: 11 turns, 5 of them refused, and it never ended until stopped. The rule makes sense for scripts but not for a reply that only calls `done` or `blocked`. Accepting that (as if `start 1` came first), or no start call at all as in the kernel's harness, would end it after turn 3.

## Met

Four faults found by running Sophie in a browser on 2026-12-19 are fixed in Bittle `3b19d3f`, the commit `go.mod` names, and were checked again with it on 2026-12-20:

1. The timing strip painted fast runs in the colour of "auditing".
2. In the past, "For" in the status bar counted to the real now.
3. Text in the newest rows could not be selected while the chat followed. Now the chat waits while text is selected, and then catches up.
4. The chat's left column changed its width.
