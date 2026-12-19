# Decisions

Choices made where the plan is silent, or where it left a range.

* **Data file.** `sophie/sophie.trak` in the user's configuration folder (`~/.config` on Linux, `%AppData%` on Windows). `-data` overrides it.
* **Address.** `127.0.0.1:7717`. If that port is busy and `-addr` was not given, any free port is used. The printed URL is always the real one.
* **Who may connect.** The server runs commands, so it refuses requests from other sites' pages (foreign `Origin`) and, on loopback, requests under a name that is not loopback. On loopback there is no token, so a plain `localhost` URL works; on a machine shared with other people, they could reach it too. Beyond loopback every request needs an access token, which the printed URL carries.
* **No hidden-session list.** Hiding removes a session from the list; the time-warp bar is how it is found again, as the plan says.
* **No connector is special.** Sophie's code never names the fake backend or any other connected one. It asks Bittle which exist and shows them all the same way.
* **Nothing moves when data arrives.** Strips have their height before their data, buttons that come and go keep their place, and a failure message lies over the content's edge. The one exception is a script waiting for approval or a question from a run context: those push the chat up, so they cannot be missed.
* **Layout is per browser.** Pane sizes, the chosen tabs and shut folders are kept in the browser's local storage, not in trak: they belong to a screen, not to the sessions.
* **Page files are not cached.** A new binary must never run with an old page.
* **Login methods.** Bittle's http kind brings the plain API key. Sophie adds a key in a named header, user name and password, and a key ID and secret (with a password if needed) traded for a token that expires, as a standard OAuth 2.0 token request.
* **The page starts sessions two ways.** Typing a message with no session picked starts one from the defaults, in the picked folder. New opens a form for name, folder, backend, model, run context and working folder.
* **One Hide button.** In the session's tab bar; for a hidden session it says Unhide. To find one again: drag the time-warp bar back, pick it, return to now, press Unhide.
* **Connect button.** Shown for a session that does not run locally, so that its login can be asked for before a message is sent.
* **`serve` is refused.** It is Bittle's bare test page and has no place in the application.
* **Content security policy.** The page only runs scripts from its own address.
