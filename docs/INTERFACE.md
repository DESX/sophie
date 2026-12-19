# How Sophie uses Bittle

Bittle's `docs/INTERFACE.md` is the contract. This file says which parts Sophie relies on and where, so that a change there is easy to follow here. What is missing or unclear is in [NEEDS.md](NEEDS.md).

## Go

| File | Uses |
|---|---|
| `main.go` | `bittle.AskpassMain` as the first line |
| `internal/app/app.go` | `bittle.Open`, `Config`, `SetAddr`, `Close`; `web.Handler` mounted at `/bittle/`; `cli.IsCommand`, `cli.Main` |
| `internal/app/config.go` | `bittle.DefaultFile` |
| `internal/login/login.go` | `backend.HTTP`, `Kind`, `Method`, `Field`, `Conn`, `Credential` |

Sophie's configuration: `App` Sophie, `Folder` `.sophie`, `Prefix` `sophie`, one kind (`http` with Sophie's login methods). Every other setting is Bittle's default.

## Browser

All from `/bittle/widgets/bittle.js`, in `internal/web/static/`:

| File | Uses |
|---|---|
| `page.js` | `client.command` |
| `sessions.js` | `bittle-table` (`view`, `p-under`, `selected`, `select`); view `sessions` with `p.all`, `from`, `n`; events `append`, `live`, `hello`, `warp`; commands `session name`, `path`, `hide` |
| `composer.js` | View `status`; events `append`, `notify`; commands `session start`, `send`, `stop`, `notify`, `connect` |
| `dialogs.js` | `bittle-login` (`backend`), `bittle-connect`, `bittle-settings`; `GET backends`, `settings`; `session start`, `connect` |
| `app.js` | `client.state`, `info`, `v`, `readOnly`; `bittle-status`, `bittle-timing`, `bittle-chat`, `bittle-settings` (`dirty`), `bittle-approval`, `bittle-ask`, `bittle-warp`, `bittle-backends` (`open`); `GET version`, `backends`; `session unhide` |
| `style.css` | The `--bittle-*` colours |

## What is Sophie's own

The binary, flags, default paths, listener and printed URL; the request guard; the login methods; the page: layout, splitters, session tree, text entry, dialogs, browser notifications.
