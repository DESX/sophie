# Decisions

Choices made where the plan is silent, or where it left a range.

* **Data file.** `sophie/sophie.trak` in the user's configuration folder (`~/.config` on Linux, `%AppData%` on Windows). `-data` overrides it.
* **Address.** `127.0.0.1:7717`. If that port is busy and `-addr` was not given, any free port is used. The printed URL is always the real one.
* **Who may connect.** The server runs commands, so it refuses requests from other sites' pages (foreign `Origin`) and, on loopback, requests under a name that is not loopback. On loopback there is no token, so a plain `localhost` URL works; on a machine shared with other people, they could reach it too. Beyond loopback every request needs an access token, which the printed URL carries.
* **No hidden-session list.** Hiding removes a session from the list; the time-warp bar is how it is found again, as the plan says.
* **The tree is Sophie's.** The plan's widget list has no tree, and folders are a matter of presentation, so the tree view lives here.
* **Layout is per browser.** Pane sizes, the chosen tabs and shut folders are kept in the browser's local storage, not in trak: they belong to a screen, not to the sessions.
* **Page files are not cached.** A new binary must never run with an old page.
