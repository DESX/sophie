# What Sophie needs from Bittle

## Open

1. **The engine on the kernel.** The kernel is merged into Bittle's `main` (`0fc6e58`), but Sophie can't use it: its names are private, and only `kernel.Main`, the terminal harness, is exported. The engine Sophie runs on (`bittle.Open`, `web.Handler`, the widgets) does not use the kernel yet. Sophie needs the engine's loop to run on the kernel behind the same interface, or a documented, exported host it can mount the same way. Until then Sophie stays on the current engine, unchanged.

## Met

Four faults found by running Sophie in a browser on 2026-12-19 are fixed in Bittle `3b19d3f`, the commit `go.mod` names, and were checked again with it on 2026-12-20:

1. The timing strip painted fast runs in the colour of "auditing".
2. In the past, "For" in the status bar counted to the real now.
3. Text in the newest rows could not be selected while the chat followed. Now the chat waits while text is selected, and then catches up.
4. The chat's left column changed its width.
