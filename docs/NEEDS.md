# What Sophie needs from Bittle

Open points found while coding against Bittle's `docs/INTERFACE.md`. Sophie does not work around them in its own code unless it says so here.

1. **Message text that looks like an option.** The page sends `["session", "send", "s12", TEXT]`. TEXT is whatever the person typed, so it can be `-`, `--json` or start with `--name`. It must arrive as text. Suggestion: accept `--` as the end of options, in `session start`, `session send`, `session name` and `session reject`.
2. **Access token.** Sophie's guard accepts the token given to `SetAddr` as `Authorization: Bearer TOKEN`. The command line needs to send it that way.
3. **The `context` cell.** In the `sessions` and `status` views it could mean the run context or the tokens in the context. Sophie reads `status.context` as the run context (`local`, `ssh:...`) and shows a Connect button when it is not `local`.
4. **The session tree.** Moving to Bittle, as Joel decided. The page needs from it: `selected`, read-only while the client is, rename in place, move between folders, hide, only visible rows in the page, and events for a picked session and a picked folder (the folder limits the table and is where new sessions go).
5. **A `hidden` cell in the `status` view.** The page has one button that hides or unhides the picked session and must know which. With the tree in Bittle, this is the only reason left for Sophie to read the whole session list.
6. **Bursts.** A thousand turns can arrive almost at once. The widgets need to gather live updates and draw once per animation frame, keep only visible rows in the page, and not read layout between writes. The page does the same in its own parts.
7. **Live text in a chat row.** With a slow reply rate, the characters from the model and the output of bash should be seen growing both in the closed row and in the opened one. The `live` event carries only counts, so the row needs the text too, or the end of it.
8. **How to use a connector.** The fake backend is one connector among others, so Sophie says nothing about it. If a connector wants to explain itself (what to type, which directives exist), its own label or note in the login panel is the place.
9. **Page size.** Sophie asks `view/sessions` for 1000 rows at a time. If `n` has a lower cap, Sophie copes: it continues from the number of rows it got.
