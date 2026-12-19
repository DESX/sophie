# What Sophie needs from Bittle

Open points found while coding against Bittle's `docs/INTERFACE.md`. Sophie does not work around them in its own code.

1. **Bursts.** A thousand turns can arrive almost at once. The widgets need to gather live updates and draw once per animation frame, keep only visible rows in the page, and not read layout between writes.
2. **Live text in a chat row.** With a slow reply rate, the characters from the model and the output of bash should be seen growing both in the closed row and in the opened one. The `live` event carries only counts, so the row needs the text too, or the end of it.
3. **A message that is exactly `--json`.** `Engine.command` removes it as a flag when it is among the first four arguments, so `session send S --json` sends nothing. Other text that begins with dashes is fine.

## Met

* Text that begins with dashes arrives as text (`session send`, `name`, `path`), and `--` ends the options of `session start`.
* `context` in the `sessions` view is the run context.
* The session tree is a Bittle widget.
* The command line sends the access token as a bearer token.
