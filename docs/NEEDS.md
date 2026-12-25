# What Sophie needs from Bittle

Since 2026-12-24 Sophie runs on Bittle's host and modules (now Bittle `68846c4`); its own code is wiring and a page layout. What it still lacks, or does by hand:

## Open

1. **Notify when idle.** Sophie 0.1 had it; the chat's "optional notification when the session goes idle" is not built yet (ARCHITECTURE.md, chat).
2. **The 100 ms jump target under load.** `ten.mjs` measures jumps by the scrollbar close to the target, and once over it on a loaded machine (STATUS.md). That is the chat widget's and history's budget, so it is asked for here.
3. **A tunnel in the e2e checks.** `frame.mjs` checks guard's `frame-src`, the tunnel's `frame-ancestors` and that the page can frame a tunnel's origin, with a tunnel whose ssh fails. A tunnel that proxies a page needs a real ssh, or tunnel's `Forward` hook, which a built binary can't take; Bittle's own `examples/tunnel/browser.mjs` checks the proxy.
4. **The gate before settings.** approve's `On` and `Bash` read the session's settings, which are known only once `settings.Open` returns, while the host may already ask the gate as it opens. Sophie waits for them behind a channel, as bittle serve does (6 lines); `settings.Options` could take the approve setting's name and give the gate itself, or `settings.Open` could hand out the values before the host opens.

## Met

* **SSH wiring** (Bittle `68846c4`, `sshwire`): `sshwire.Wire{Secret, KnownHosts, Logf}` gives shell's options (`Shell`) and tunnel's (`Tunnel`); Sophie's `ssh.go` (72 lines) is deleted.
* **tunnel's help names the host's prefix** (`{P}`): Sophie's rewrite of `bittle tunnel` is gone.
* **web's output endpoint and remote run contexts**: `web.Options.Remote` names the sessions whose output is at the far end, and web's own open refuses links; Sophie's `Options.Open` is gone.
* **A model for sessions when none is named**: `connections.Model("")` asks the default connection at each request, the first by name that needs no login (a failing one stays the default); Sophie's `first` is gone, and with it its help text for `model`.
* **The settings widgets' look**: `settings.css`; Sophie's 3 lines are gone.
* **Hiding, renaming and moving sessions**: `<bittle-sessions>`, the sessions list with Rename, Move, Hide and Stop, which follows the event stream itself; Sophie's own subscribe-and-refresh of the table is gone.
* **An edit in approval mode is checked** with the session's bash (`approve.Options.Bash`, `shell.LocalBash`), none for a remote run context.

* **Secret, tunnel and frame** (Bittle `9bc4d72`, now `bad09e5`): an SSH hop of a run context, and a tunnel's ssh, ask the person for passwords and host keys in secret's widget; Sophie's own binary is the askpass (`secret.Main`, first in `main`); each token is bound to its ssh (`Bind`); `known_hosts` is next to the data file. The agent has `sophie tunnel`, the person the tunnels widget, whose pages open in a `bittle-frame`; guard's `Frames` are the tunnels' origins.
* **A command line** (Bittle's `cli`): `sophie list|start|send|show|follow|stop|link` against the running Sophie, through the token file; `sophie link` is how a person gets a login link from a terminal.
* **No token flag**: guard keeps the token in the token file.

* **Connections** (Bittle `88bd96a`): named model connections with their logins, held in memory only. Sophie's own login methods (`internal/login`) are deleted; its header, password and token methods are `connections`' `header`, `basic` and `token`. Definitions of Sophie 0.1 are not carried over.
* **Settings and the new-session form** (Bittle `4455c0d`): defaults, per-session and global values, `Spec` built from them, `<bittle-settings>` and `<bittle-new-session>`. Sophie's flags for the model are gone.
* **Approve** (Bittle `4455c0d`): approval mode as a gate and `<bittle-approve>`. Sophie adds one setting, `approve` (off by default), that switches it per session.
* **The composer** (Bittle's `<bittle-compose>`), **the sessions list** (`<bittle-table>` on web's `sessions`, now `<bittle-sessions>`), **the status** (`<bittle-status>`), **the chat** (`<bittle-chat>` on history's pages): Sophie's `composer.js`, `sessions.js`, `page.js`, `dialogs.js` and `layout.js` are deleted.
* **Messaging and history**: every reply opens with the start call, which carries the message (FOUNDATION 3); the agent reads the conversation with `sophie history` (FOUNDATION 4).
* **Guard**: a token on loopback too, a one-time login link, the token file next to the data file.
* **The header set for framing**: guard sends `frame-ancestors 'none'` and a `frame-src` from `Options.Frames`; Sophie writes no CSP of its own any more.
* Earlier needs of the old engine (watchdog replies, failing endpoints, the timing strip) went with it.
