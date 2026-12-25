# Sophie

Sophie runs agent sessions on your own machine and shows them in the browser: every reply of the model is a bash script, which runs, and whose output goes back to the model. It is one program with a web page, which shows each session as a chat: your messages, the agent's, and under each of its messages the scripts it ran with their output.

Sophie is a thin application of [Bittle](https://github.com/DESX/bittle): it picks Bittle's modules and lays out their widgets on one page, and does little else. [docs/FOUNDATION.md](docs/FOUNDATION.md) states what Sophie is meant to be, as a short list that later work is checked against.

It is early, and pre-release. [What has been run, and what has not](#state) is below.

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

You need a model behind an OpenAI-style chat-completions endpoint, such as a local Ollama or llama.cpp server (`http://127.0.0.1:11434/v1`), or a hosted one with a key.

```
./sophie
```

1. Open the login link it prints, normally `http://127.0.0.1:7717/_bittle/login?code=…`. It works once; `./sophie link` makes another (below).
2. Press **Settings**, then **Add a connection**: a name (such as `main`), the endpoint's address up to and including `/v1`, the model's name, and how it logs in (`none` for a local server). A connection that needs a key asks for it with **Log in**; the key stays in memory only and is asked for again after a restart. Instead you can name an environment variable or a file that holds it.
3. Press **New session**, give it a name and press **Start**.
4. Type a task, such as `make a file notes.txt with the numbers 1 to 5`, and press Enter.

Sessions use the first connection by name that needs no login, unless the setting `model` names another. Press Ctrl+C in the terminal to stop; sessions are kept and there again at the next start.

* `./sophie -help` lists the flags, `-addr` and `-data`, and the commands below. Everything else is set in the page.
* All sessions, settings and connections are in one file, `sophie/sophie.trak` in your configuration folder (`~/.config` on Linux, `%AppData%` on Windows). `-data FILE` picks another. Prompts, replies and output are in it as plain text; a key or a password never is.
* Each session keeps its files under `.bittle/sN` in its working folder, by default your home folder (setting `workdir`).
* A session may run its scripts elsewhere: its run context (in the new-session form, or the setting `run_context`) is a chain of SSH hops, containers and WSL. An SSH hop that needs a password, or meets a host key it does not know, asks you in the page, at the top; the answer goes to that ssh only. Host keys you accept are kept in `known_hosts` next to the data file.
* **Tunnels** shows the SSH tunnels to web pages at a far end: you open one with its target (`user@host`) and port, and see the page in a frame, or in a tab. The agent can ask for one with `sophie tunnel open`; it waits until you allow it there.
* **A data file of Sophie 0.1 is not read.** Its format was the old engine's. Sophie says so and stops; to start fresh, move the file away (with its `.token` file) or use `-data` with a new file. Connections are not carried over either: add them again.

## From a terminal

While Sophie runs, the same program talks to it, through the token file next to the data file (give the same `-data` first, if you gave one to Sophie):

```
./sophie link                       # a new one-time login link for a browser
./sophie list                       # the sessions: number, state, name, folder
./sophie start fix "fix the tests"  # a new session with a first message; prints its number
./sophie send 3 "and the docs"
./sophie show 3 --kind user         # its history, one line an item, ready for grep
./sophie follow 3                   # the messages as they come, until Ctrl+C
./sophie stop 3
```

## Who can reach it

Every request needs Sophie's access token, on this machine too. The address Sophie prints is a one-time login link: open it, and the browser keeps the token in a cookie. A used link is worth nothing, so a copy left in the browser's history can't let anyone in. The token is kept next to the data file (`sophie.trak.token`, readable by you only, the address on its first line and the token on its second), so after a restart an open page and your scripts go on; delete that file for a new token. There is no token flag, since other users of the machine can see a command line.

The commands above, and your scripts, send the token as a bearer token. Bittle's web API is under `/api/`, such as:

```
TOKEN=$(sed -n 2p ~/.config/sophie/sophie.trak.token)
curl -s -H "Authorization: Bearer $TOKEN" 'http://127.0.0.1:7717/api/history?session=1&lists=inbox'
```

Inside a session, the agent reads its own conversation as plain text with `sophie history user` (or `agent`, `scripts`, `outputs`, `all`), ready for grep.

The token keeps out other users and other web pages. It does not keep out programs that run as you: the model's own scripts run as you, so they can read that file too. For anything you don't trust a model with, give its sessions a container or another account.

A tunnel's page comes from its own origin (`t-….localhost` on its own port), so it can't use Sophie's token or API, and only Sophie's page may frame it.

With `-addr` Sophie can listen beyond this machine, but nothing is encrypted. Put it behind something that encrypts.

## How it fits together

| Project | What it does |
|---|---|
| [trak](https://github.com/DESX/trak) | The file format and library that keeps everything, with its history |
| [Bittle](https://github.com/DESX/bittle) | The toolkit: the kernel and its host, and the modules Sophie picks: shell, messaging, history, web, connections, settings, approve, secret, tunnel, frame, guard, cli, and the widgets |
| Sophie | The application: which modules, the flags and commands, and the page's layout |

`go.mod` names the exact Bittle and trak commits that Sophie is built with. [docs/INTERFACE.md](docs/INTERFACE.md) says which parts of Bittle it uses, and [docs/NEEDS.md](docs/NEEDS.md) what it still needs.

## State

Run on Linux, in a real browser, against a fake model that the check script serves, and once with a small local model. Not run: Windows (it only compiles), real models on longer work, run contexts other than this computer, a tunnel to a real far end.

`go test ./...` checks Sophie's own code in a second: the flags and commands, the refusal of an old data file, the modules' settings and connections in a real data file, and the page's files. The browser checks are in `e2e/`:

```
go build .
node e2e/run.mjs ./sophie     # the page against a fake model: 19 checks
node e2e/frame.mjs ./sophie   # a hostile page on another origin can't use Sophie's API; a tunnel's frame
node e2e/ten.mjs ./sophie     # a chat of 10,000 turns against FOUNDATION's numbers
```

They need Node 18 or later and an installed Playwright with its Chromium; they install nothing. If Node can't find Playwright, set `PLAYWRIGHT` to the package's folder, and `CHROMIUM` to the browser program if needed. Each starts its own Sophie on a free port in a temporary home folder and cleans up. `ten.mjs` needs Go too: it writes its 10,000 turns with `go run ./e2e/gen`. Set `SHOTS` to a folder for screenshots of `run.mjs`.

Details and numbers: [docs/STATUS.md](docs/STATUS.md). Why things are as they are: [docs/DECISIONS.md](docs/DECISIONS.md).

## Licence

[MIT](LICENSE)
