# What Sophie needs from Bittle

Open points found while coding against Bittle's `docs/INTERFACE.md`. Sophie does not work around them in its own code unless it says so here.

1. **Message text that looks like an option.** The page sends `["session", "send", "s12", TEXT]`. TEXT is whatever the person typed, so it can be `-`, `--json` or start with `--name`. It must arrive as text. Suggestion: accept `--` as the end of options, in `session start`, `session send`, `session name` and `session reject`.
2. **Access token.** Sophie's guard accepts the token given to `SetAddr` as `Authorization: Bearer TOKEN`. The command line needs to send it that way.
3. **The `context` cell.** In the `sessions` and `status` views it could mean the run context or the tokens in the context. Sophie reads `status.context` as the run context (`local`, `ssh:...`) and shows a Connect button when it is not `local`.
4. **Page size.** Sophie asks `view/sessions` for 1000 rows at a time. If `n` has a lower cap, Sophie copes: it continues from the number of rows it got.
