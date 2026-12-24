# Sophie

Sophie runs agent sessions on your own machine and shows them in the browser: every reply of the model is a bash script, which runs, and whose output goes back to the model. It is one program with a web page, which shows each turn, script and output as it happens and can go back to any earlier moment.

It is early. [What has been run, and what has not](#state) is below. [docs/FOUNDATION.md](docs/FOUNDATION.md) states what Sophie is meant to be, as a short list that later work is checked against.

**The scripts run as you, with your rights, and by default without asking.** For anything you don't trust a model with, use a container or a separate account, or turn on approval mode in the settings, where each script waits for you.

## Install

You need Go 1.22 or later, git and bash.

```
git clone https://github.com/DESX/sophie.git
cd sophie
go build .
```

This makes one program, `sophie`, with the web page inside. Go fetches Bittle and trak by itself. On Windows it is `sophie.exe`, and scripts need a `bash` program; the global setting `bash` says which one.

## Quick start

```
./sophie
```

1. Open the login link it prints, normally `http://127.0.0.1:7717/_bittle/login?code=…`.
2. Type `hello` and press Enter. A session starts and answers.
3. Send `@repeat 20` to see it work: 20 turns that make small files in a folder `fake-work` in your home folder.

The answers come from a built-in test backend, not from a model. To use a model, open Settings, then Connections, and add a chat endpoint with its address; then log in with your key. The key stays in memory and is asked for again after a restart. Instead of logging in, you can name an environment variable that holds the key. This was tried with a local model server that needs no key.

Press Ctrl+C in the terminal to stop. Sessions are kept and there again at the next start.

* `./sophie -help` lists the flags. `./sophie help` lists the commands that a running Sophie takes from another terminal, such as `./sophie session list`.
* All sessions and settings are in one file, `sophie/sophie.trak` in your configuration folder (`~/.config` on Linux, `%AppData%` on Windows). `-data FILE` picks another. Prompts, replies and output are in it as plain text.
* Each session keeps its files under `.sophie` in its working folder, by default your home folder.

## Who can reach it

Every request needs Sophie's access token, on this machine too. The address Sophie prints is a one-time login link: open it, and the browser keeps the token in a cookie. A used link is worth nothing, so a copy left in the browser's history can't let anyone in. The token is kept next to the data file (`sophie.trak.token`, readable by you only), so after a restart an open page and the command line go on; delete that file for a new token.

The token keeps out other users and other web pages. It does not keep out programs that run as you: the model's own scripts run as you, so they can read that file too. For anything you don't trust a model with, give its sessions a container or another account.

With `-addr` Sophie can listen beyond this machine, but nothing is encrypted. Put it behind something that encrypts, or use a tunnel.

## How it fits together

| Project | What it does |
|---|---|
| [trak](https://github.com/DESX/trak) | The file format and library that keeps everything, with its history |
| [Bittle](https://github.com/DESX/bittle) | The engine: its kernel decides what runs next; around it sessions, scripts, watchdog, settings, backends, and the parts the page is made of |
| Sophie | The application: the program, its settings, login methods, access control and the page's layout |

`go.mod` names the exact Bittle and trak commits that Sophie is built with. [docs/INTERFACE.md](docs/INTERFACE.md) says which parts of Bittle it uses.

## State

Run on Linux, in a real browser, with the test backend: starting without configuration, sending messages, 1000 turns in a row, live text, watchdog, stop, hiding sessions, going back in time, changing settings while a session runs, approval, and reconnecting after a restart.

Run with two real models, a 4B and a 30B one, on one small task each: both did the task; the 30B one also killed a job it should have let run ([NEEDS.md](docs/NEEDS.md)). Not run: Windows (it only compiles), real models on longer work, Sophie's own login methods against a real server, scripts on other machines or in containers, and audits of finished tasks. `go test ./...` checks Sophie's own code in about two seconds: the access guard, the login methods, the flags and the page's files. The browser checks are in `e2e/run.mjs`:

```
go build . && node e2e/run.mjs ./sophie
```

It needs Node 18 or later and an installed Playwright with its Chromium. It installs nothing; if Node can't find Playwright, set `PLAYWRIGHT` to the package's folder. It starts its own Sophie on a free port in a temporary home folder, runs twelve checks in about a minute, stops it and cleans up. Set `SHOTS` to a folder for screenshots. The timings depend on how busy the machine is.

Details and numbers: [docs/STATUS.md](docs/STATUS.md). Why things are as they are: [docs/DECISIONS.md](docs/DECISIONS.md).

## Licence

[MIT](LICENSE)
