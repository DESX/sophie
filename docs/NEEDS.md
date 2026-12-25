# What Sophie needs from Bittle

Since 2026-12-24 Sophie runs on Bittle's host and modules (now Bittle `bad09e5`); its own code is wiring and a page layout. What it still lacks, or does by hand:

## Open

1. **SSH wiring as a Bittle helper.** Sophie's `internal/app/ssh.go` (72 lines) is bittle serve's `runner`, `tunnels` and `bind`, copied in their shape: each hop's `secret.Target`, `Env`, `SSHOptions` with the known-hosts file, and `Bind` of each ssh's tokens. Every application that wires `secret` with `shell` and `tunnel` writes the same lines, so they belong in Bittle, such as a `secret` helper that takes a `*secret.Server` and a known-hosts file and gives settings' `Runner` and tunnel's `Askpass`, `SSHFor` and `Started`.
2. **tunnel's help names `bittle tunnel`.** `tunnel.Prompt` says `` `bittle tunnel open …` `` instead of the host's `{P}`, so the model of an application with another prefix is told a command that is not there. Sophie rewrites it in one line (`app.go`); the fix is `{P}` in `tunnel.Prompt`.
3. **web's output endpoint and remote run contexts.** A session whose run context is remote has its output files at the far end, and web would open the same path here. Sophie refuses it, as bittle serve does, in `web.Options.Open` (6 lines); web or settings could do this itself.
4. **A model for sessions when none is named.** The setting `model` names a connection; empty, Sophie uses the first connection by name, looked up at each request (`app.go`, `first`, 15 lines), so a connection added later counts without a restart. Bittle still has no such rule (bittle serve defaults the setting to `main`); it belongs in `settings` or `connections`, such as `connections.Default()`.
5. **The settings widgets' look.** Without page CSS the editor's rows run together; `bittle.css` still has no rules for `.b-setting`, and bittle serve's `page.css` lays them out itself. Sophie keeps those 3 lines in `style.css`; they belong with the widget.
6. **Notify when idle.** Sophie 0.1 had it; the chat's "optional notification when the session goes idle" is not built yet (ARCHITECTURE.md, chat).
7. **The 100 ms jump target under load.** `ten.mjs` measures jumps by the scrollbar close to the target, and once over it on a loaded machine (STATUS.md). That is the chat widget's and history's budget, so it is asked for here.
8. **Hiding, renaming and moving sessions in the page.** web has the endpoints (`hide`, `rename`, `move`); no widget offers them, so Sophie's page doesn't either.
9. **A tunnel in the e2e checks.** `frame.mjs` checks guard's `frame-src`, the tunnel's `frame-ancestors` and that the page can frame a tunnel's origin, with a tunnel whose ssh fails. A tunnel that proxies a page needs a real ssh, or tunnel's `Forward` hook, which a built binary can't take; Bittle's own `examples/tunnel/browser.mjs` checks the proxy.

## Met

* **Secret, tunnel and frame** (Bittle `9bc4d72`, now `bad09e5`): an SSH hop of a run context, and a tunnel's ssh, ask the person for passwords and host keys in secret's widget; Sophie's own binary is the askpass (`secret.Main`, first in `main`); each token is bound to its ssh (`Bind`); `known_hosts` is next to the data file. The agent has `sophie tunnel`, the person the tunnels widget, whose pages open in a `bittle-frame`; guard's `Frames` are the tunnels' origins.
* **A command line** (Bittle's `cli`): `sophie list|start|send|show|follow|stop|link` against the running Sophie, through the token file; `sophie link` is how a person gets a login link from a terminal.
* **No token flag**: guard keeps the token in the token file.

* **Connections** (Bittle `88bd96a`): named model connections with their logins, held in memory only. Sophie's own login methods (`internal/login`) are deleted; its header, password and token methods are `connections`' `header`, `basic` and `token`. Definitions of Sophie 0.1 are not carried over.
* **Settings and the new-session form** (Bittle `4455c0d`): defaults, per-session and global values, `Spec` built from them, `<bittle-settings>` and `<bittle-new-session>`. Sophie's flags for the model are gone.
* **Approve** (Bittle `4455c0d`): approval mode as a gate and `<bittle-approve>`. Sophie adds one setting, `approve` (off by default), that switches it per session.
* **The composer** (Bittle's `<bittle-compose>`), **the sessions list** (`<bittle-table>` on web's `sessions`), **the status** (`<bittle-status>`), **the chat** (`<bittle-chat>` on history's pages): Sophie's `composer.js`, `sessions.js`, `page.js`, `dialogs.js` and `layout.js` are deleted.
* **Messaging and history**: every reply opens with the start call, which carries the message (FOUNDATION 3); the agent reads the conversation with `sophie history` (FOUNDATION 4).
* **Guard**: a token on loopback too, a one-time login link, the token file next to the data file.
* **The header set for framing**: guard sends `frame-ancestors 'none'` and a `frame-src` from `Options.Frames`; Sophie writes no CSP of its own any more.
* Earlier needs of the old engine (watchdog replies, failing endpoints, the timing strip) went with it.
