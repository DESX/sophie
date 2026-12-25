package app

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/desx/bittle/host"
	"github.com/desx/bittle/secret"
	"github.com/desx/bittle/settings"
	"github.com/desx/bittle/shell"
	"github.com/desx/bittle/tunnel"
)

// This file is bittle serve's ssh wiring, in its shape: every ssh, of a run
// context or of a tunnel, asks the person through secret's widget, with host
// keys in Sophie's own known-hosts file.

// tunnels are the person's and the agent's SSH tunnels. Only Sophie's page,
// at its origins, may frame one.
func tunnels(sec *secret.Server, known string, origins []string, logf func(string, ...any)) (*tunnel.Tunnels, error) {
	target := func(t string) secret.Target {
		user, name, ok := strings.Cut(t, "@")
		if !ok {
			user, name = "", user
		}
		return secret.Target{User: user, Host: name, Port: 22, Hop: 1, Purpose: "a tunnel"}
	}
	return tunnel.New(tunnel.Options{KnownHosts: known, Logf: logf, Ancestors: origins,
		// A token is void after its secret, or unused after secret's TokenLife.
		Askpass: func(t string) []string { env, _ := sec.Env(target(t)); return env },
		Started: bind(sec, logf),
		SSHFor:  func(t string) []string { return secret.SSHOptions(known, target(t)) },
	})
}

// runner is shell's runner, whose ssh hops ask the person through secret.
func runner(sec *secret.Server, known string, logf func(string, ...any)) func(settings.RunContext) func(host.RunnerConfig) (host.Runner, error) {
	return func(c settings.RunContext) func(host.RunnerConfig) (host.Runner, error) {
		local := shell.LocalSSH(c.Hops)
		target := func(hop int) secret.Target {
			user, name, ok := strings.Cut(c.Hops[hop-1].Target, "@")
			if !ok {
				user, name = "", user
			}
			port, err := strconv.Atoi(c.Hops[hop-1].Port)
			if err != nil {
				port = 22
			}
			return secret.Target{User: user, Host: name, Port: port, Hop: hop, Hops: local,
				Purpose: fmt.Sprintf("run context of session %d", c.Session)}
		}
		return shell.Runner(shell.Options{Hops: c.Hops, Workdir: c.Workdir, Programs: c.Programs,
			Folder:     fmt.Sprintf(".bittle/s%d", c.Session),
			SSHEnv:     func(hop, _ int) []string { env, _ := sec.Env(target(hop)); return env },
			SSHOptions: func(hop int) []string { return secret.SSHOptions(known, target(hop)) },
			SSHStarted: bind(sec, logf),
		})
	}
}

// bind ties the askpass tokens an ssh was started with to that process, so
// a program that read them can't ask with them (secret's Bind).
func bind(sec *secret.Server, logf func(string, ...any)) func(pid int, env []string) func(bool) {
	return func(pid int, env []string) func(bool) {
		done, err := sec.Bind(env, pid)
		if err != nil {
			logf("secret: %v", err)
		}
		return done
	}
}
