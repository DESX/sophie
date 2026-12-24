# What Sophie needs from Bittle

Since 2026-12-24 Sophie runs on Bittle's host and modules (Bittle `4455c0d`); its own code is wiring and a page layout. What it still lacks, or does by hand:

## Open

1. **Passwords and host keys for SSH run contexts (`secret`).** The setting `run_context` offers SSH hops, but settings' default runner (`settings.Shell`) passes no askpass, so an SSH hop works only with a key or an agent. Wiring `secret` in Sophie would mean its own runner that builds a `secret.Target` for each hop, `SSHEnv` and `SSHOptions` with a known-hosts file, and the `done` callbacks: logic, not wiring. Asked for: a `settings.Shell` option, or a `secret` helper, that takes a `*secret.Server` and a known-hosts file and does this.
2. **Tunnels and frames (`tunnel`, `frame`).** Not wired, since they need `secret` for their logins too, and Sophie has no SSH run context that works with a password yet. With them, guard's `Options.Frames` gets `tunnel`'s origins.
3. **A model for sessions when none is named.** The setting `model` names a connection; empty, Sophie uses the first connection by name, looked up at each request (`app.go`, `first`, 15 lines), so a connection added later counts without a restart. This belongs in `settings` or `connections`, such as `connections.Default()`.
4. **A command line (`cli`).** Bittle's `cli` is still the old engine's, so Sophie has none: scripts use web's API with the bearer token (README). Sophie 0.1's `sophie session list` and the like are gone.
5. **The settings widgets' look.** Without page CSS the editor's rows run together; `bittle.css` has no rules for `.b-setting`, and Bittle's settings example lays them out in its own `page.css`. Sophie copies those 3 lines into `style.css`; they belong with the widget.
6. **Notify when idle.** Sophie 0.1 had it; the chat's "optional notification when the session goes idle" is not built yet (ARCHITECTURE.md, chat).
7. **The 100 ms jump target under load.** `ten.mjs` measures jumps by the scrollbar at 6 to 81 ms on a quiet machine, but up to 101 ms on a loaded one with 4 threads (STATUS.md); even quiet, most take 60 to 80 ms, close to the target. That is the chat widget's and history's budget, so it is asked for here.
8. **Hiding, renaming and moving sessions in the page.** web has the endpoints (`hide`, `rename`, `move`); no widget offers them, so Sophie's page doesn't either.

## Met

* **Connections** (Bittle `88bd96a`): named model connections with their logins, held in memory only. Sophie's own login methods (`internal/login`) are deleted; its header, password and token methods are `connections`' `header`, `basic` and `token`. Definitions of Sophie 0.1 are not carried over.
* **Settings and the new-session form** (Bittle `4455c0d`): defaults, per-session and global values, `Spec` built from them, `<bittle-settings>` and `<bittle-new-session>`. Sophie's flags for the model are gone.
* **Approve** (Bittle `4455c0d`): approval mode as a gate and `<bittle-approve>`. Sophie adds one setting, `approve` (off by default), that switches it per session.
* **The composer** (Bittle's `<bittle-compose>`), **the sessions list** (`<bittle-table>` on web's `sessions`), **the status** (`<bittle-status>`), **the chat** (`<bittle-chat>` on history's pages): Sophie's `composer.js`, `sessions.js`, `page.js`, `dialogs.js` and `layout.js` are deleted.
* **Messaging and history**: every reply opens with the start call, which carries the message (FOUNDATION 3); the agent reads the conversation with `sophie history` (FOUNDATION 4).
* **Guard**: a token on loopback too, a one-time login link, the token file next to the data file.
* **The header set for framing**: guard sends `frame-ancestors 'none'` and a `frame-src` from `Options.Frames`; Sophie writes no CSP of its own any more.
* Earlier needs of the old engine (watchdog replies, failing endpoints, the timing strip) went with it.
