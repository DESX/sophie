# How Sophie uses Bittle

Bittle's `docs/ARCHITECTURE.md` is the contract. This file says which parts Sophie relies on and where, so that a change there is easy to follow here. What is missing or unclear is in [NEEDS.md](NEEDS.md).

## Go

| File | Uses |
|---|---|
| `internal/app/app.go` | `settings.Open` (wrapping `host.Open`), `settings.BuiltIn`, `Setting`, `Values`, `Handler`; `host.Options`, `Module`, `Session`, `Request`, `Reply`; `messaging.Module`; `history.Module`, `Options`, `Handler`; `web.Module`, `New`, `Widgets`; `connections.New`, `Module`, `Load`, `Model`, `List`, `Handler`, `Widgets`; `approve.New`, `Options.On`, `Module`, `Gate`, `Handler`, `Widgets`; `secret.New`, `Handler`, `Close`; `tunnel.Module`, `Handler`, `Widgets`, `Origins`, `CloseAll`; `frame.Widgets`; `cli.Run`, `Options`; `widgets.Handler`; `guard.New`, `Options.Frames`, `Wrap`, `URL`; trak's `Open`, `Schema().Field` (the format check) |
| `internal/app/ssh.go` | bittle serve's ssh wiring: `secret.Target`, `Env`, `Bind`, `SSHOptions`; `tunnel.New` with `KnownHosts`, `Ancestors`, `Askpass`, `SSHFor`, `Started`; `shell.Runner`, `LocalSSH`, `Options.SSHEnv`, `SSHOptions`, `SSHStarted`; `settings.RunContext` |
| `internal/app/config.go` | `cli.Commands`, `cli.Usage` |
| `main.go` | `secret.Main`, first |
| `internal/web/web.go` | nothing of Bittle: Sophie's page files |
| `e2e/gen/main.go` | `app.Open` for the schema, then trak's `OpenWriter`, `Append`, `Bulk` in the host's and messaging's record layout |

Sophie's choices: the prefix `sophie`; every built-in setting, with Sophie's own `approve` (bool, off) that turns approval mode on per session; the model of the connection the setting `model` names, or of the first one by name; shell's runner as bittle serve builds it, whose ssh hops ask the person through `secret`, with `known_hosts` next to the data file, as a tunnel's ssh does too; the agent's `sophie tunnel` (tunnel's module, its help rewritten from `bittle tunnel`); the tunnels' `Ancestors` the page's own origins; guard with the token file next to the data file, its default CSP, and the tunnels' origins as its `Frames`; web's output endpoint refuses a session with a remote run context; `sophie [-data FILE] list|start|send|show|follow|stop|link` is `cli.Run` with that token file.

## HTTP, all behind guard

| Path | Handler |
|---|---|
| `/api/` | web: sessions, send, stop, events, output |
| `/api/history` | history's pages, for the chat |
| `/api/connections` | connections |
| `/api/settings/` | settings |
| `/api/approve/` | approve |
| `/api/secret/` | secret: its questions, and `secret.js` |
| `/api/tunnel/` | tunnel: the person's list, open, approve, close and login |
| `/widgets/` | `widgets.Handler` with web's, connections', settings', approve's, frame's and tunnel's files |
| `/` | Sophie's page |

## Browser

`internal/web/static/app.js` imports `client.js` (`subscribe`, `connection`) and the elements `bittle-table` (on `/api/sessions`, `follow`, `selected`, `select`, `changed`, `refresh`), `bittle-status`, `bittle-chat`, `bittle-compose`, `bittle-approve` (each by `session`), `bittle-connections`, `bittle-settings` (scopes `defaults`, `global`, `session`), `bittle-new-session` (`fields`, `started`), `frame.js` and `bittle-tunnels` (which frames a tunnel in a `bittle-frame`); `index.html` loads `/api/secret/secret.js` for `bittle-secret`, and `tunnels.css`. `style.css` uses the `--bittle-*` colours.

## What is Sophie's own

The binary and its three flags, the default data path, the listener and its fallback port, the refusal of an old data file, the choice of modules, and the page's layout.
