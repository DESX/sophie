# Sophie

Sophie runs agent sessions on your machine and shows them in the browser. It is one binary, a thin shell over the Bittle engine.

```
go build .
./sophie
```

Open the URL it prints. Nothing needs to be configured: a test backend is connected, so you can type a message at once. Connect a real model under Settings, Connections.

* `sophie -help` lists the flags, `sophie help` the commands that a running Sophie takes.
* All sessions and settings are in one file, `sophie/sophie.trak` in your configuration folder; `-data` picks another.
* Building needs the Bittle and trak repositories next to this one.

On Windows, scripts need a `bash` program; the global setting `bash` says which.

More: [docs/STATUS.md](docs/STATUS.md), [docs/DECISIONS.md](docs/DECISIONS.md), [docs/INTERFACE.md](docs/INTERFACE.md).
