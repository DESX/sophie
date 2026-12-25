# How Sophie uses Bittle

Bittle's `docs/ARCHITECTURE.md` is the contract. This file says which parts Sophie relies on and where, so that a change there is easy to follow here. What is missing or unclear is in [NEEDS.md](NEEDS.md).

## Go

| File | Uses |
|---|---|
| `internal/app/app.go` | `settings.Open` (wrapping `host.Open`), `settings.BuiltIn`, `Setting`, `Values`, `Handler`; `host.Options`, `Module`, `Session`, `Request`, `Reply`; `messaging.Module`; `history.Module`, `Options`, `Handler`; `web.Module`, `New`, `Options.Remote`, `Widgets`; `connections.New`, `Module`, `Attach`, `Model`, `List`, `Handler`, `Widgets`; `approve.New`, `Options.On`, `Options.Bash`, `Module`, `Gate`, `Handler`, `Widgets`; `secret.New`, `Handler`, `Close`; `tunnel.New`, `Options.Ancestors`, `Module`, `Handler`, `Widgets`, `Origins`, `CloseAll`; `sshwire.Wire`, `Shell`, `Tunnel`; `shell.Runner`, `Options`, `LocalBash`, `Programs`; `settings.RunContext`; `frame.Widgets`; `cli.Run`, `Options`; `widgets.Handler`; `guard.New`, `Options.Frames`, `Wrap`, `URL`; trak's `Open`, `Schema().Field` (the format check) |
| `internal/app/config.go` | `cli.Commands`, `cli.Usage` |
| `main.go` | `secret.Main`, first |
| `internal/web/web.go` | nothing of Bittle: Sophie's page files |
| `e2e/gen/main.go` | `app.Open` for the schema, then trak's `OpenWriter`, `Append`, `Bulk` in the host's and messaging's record layout |

Sophie's choices: the prefix `sophie`; every built-in setting, with Sophie's own `approve` (bool, off) that turns approval mode on per session; the model of the connection the setting `model` names, or connections' default; shell's runner as bittle serve builds it, in the session's own `.bittle/sN`, whose ssh hops ask the person through `secret` (`sshwire`), with `known_hosts` next to the data file, as a tunnel's ssh does too; approve checks an edit with the session's bash (none for a remote run context); the agent's `sophie tunnel`; the tunnels' `Ancestors` the page's own origins; guard with the token file next to the data file, its default CSP, and the tunnels' origins as its `Frames`; web's output endpoint opens no file of a session with a remote run context (`Remote`); `sophie [-data FILE] list|start|send|show|follow|stop|link` is `cli.Run` with that token file.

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

`internal/web/static/app.js` imports `client.js` (`connection`) and the elements `bittle-sessions` (`label`, `search`, `selected`, `select`, `refresh`), `bittle-status`, `bittle-chat`, `bittle-compose`, `bittle-approve` (each by `session`), `bittle-connections`, `bittle-settings` (scopes `defaults`, `global`, `session`), `bittle-new-session` (`fields`, `started`), `frame.js` and `bittle-tunnels` (which frames a tunnel in a `bittle-frame`); `index.html` loads `/api/secret/secret.js` for `bittle-secret`, and `settings.css` and `tunnels.css`. `style.css` uses the `--bittle-*` colours.

## What is Sophie's own

The binary and its three flags, the default data path, the listener and its fallback port, the refusal of an old data file, the choice of modules, and the page's layout.
