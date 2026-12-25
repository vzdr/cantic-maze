// The first program of the container (../Dockerfile): it starts Cantic Maze, and Cantic Maze starts the website.
//
// It is put into images that somebody else made, and what is set there is set for the website. Rails has another library for memory loaded before every program (LD_PRELOAD),
// and many an image says something to Node (NODE_OPTIONS) that is meant for its own scripts. Either can keep the Node that lies here from starting, and with it the
// website. So this program is one file that needs nothing around it. It takes such settings aside, and the website is given them back (keep.ts).
//
// Where it is the first process of a container it stays, and does what the first one has to: it passes signals on, and ends the traces of processes that have lost whoever
// started them. Nobody else does that there, and what is left of them would fill the machine up in the end.
//
// It tries first whether Cantic Maze starts here at all. If not, the website is started without it, the way it was before: it comes before its guard. And what an image is
// given to do beside its website, such as a worker or a shell, is started as it is (--when).
package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"os/signal"
	"slices"
	"strings"
	"syscall"
	"time"
)

const (
	node = "/maze/node"
	// installer does everything that is asked for in somebody's folder, and stand is what stands in front of a website.
	installer, stand = "/maze/dist/cli.js", "/maze/dist/stand.js"
	// setAside stands before the name of what is only the website's (keep.ts).
	setAside = "MAZE_ASIDE_"
	// triedFor is how long it may take to say which version it is. A machine that is so slow is only slow.
	triedFor = 20 * time.Second
)

// staysSet is what is said to every Node and does it no harm.
var staysSet = []string{"NODE_ENV", "NODE_EXTRA_CA_CERTS", "NODE_USE_ENV_PROXY"}

// aside takes out of the settings what changes how any program starts, or any Node, and keeps it under another name.
func aside(env []string) []string {
	out := make([]string, 0, len(env))
	for _, one := range env {
		name, _, _ := strings.Cut(one, "=")
		isForAll := slices.ContainsFunc([]string{"LD_", "NODE_", "OPENSSL_"}, func(begins string) bool { return strings.HasPrefix(name, begins) })
		if isForAll && !slices.Contains(staysSet, name) {
			one = setAside + one
		}
		out = append(out, one)
	}
	return out
}

// asked is what stands on the command line: the words for Cantic Maze, and those that start something, which come after the first "--".
type asked struct {
	own, starts []string
	// isWebsite is whether what is started is the website: where --when says by which words it is, it is that only with those at its end.
	isWebsite bool
}

func askedBy(args []string) asked {
	at := slices.Index(args, "--")
	if at < 0 {
		return asked{own: args}
	}
	own, starts, isWebsite := slices.Clone(args[:at]), args[at+1:], true
	if when := slices.Index(own, "--when"); when >= 0 && when+1 < len(own) {
		isWebsite = strings.HasSuffix(" "+strings.Join(starts, " "), " "+own[when+1])
		own = slices.Delete(own, when, when+2)
	}
	return asked{own, starts, isWebsite}
}

// programFor is the part of Cantic Maze that some words are for: a website's number, or "front", is said to what stands in front of it.
func programFor(own []string) string {
	if len(own) > 0 && (own[0] == "front" || strings.HasPrefix(own[0], "cs_")) {
		return stand
	}
	return installer
}

// whyNot says why Cantic Maze does not start here, or nothing where it does.
func whyNot(env []string) string {
	ctx, cancel := context.WithTimeout(context.Background(), triedFor)
	defer cancel()
	try := exec.CommandContext(ctx, node, installer, "--version")
	try.Env = env
	said, err := try.CombinedOutput()
	if err == nil || errors.Is(ctx.Err(), context.DeadlineExceeded) {
		return ""
	}
	return strings.TrimSpace(err.Error() + ". " + string(said[:min(len(said), 500)]))
}

func main() {
	env := os.Environ()
	it := askedBy(os.Args[1:])
	if len(it.starts) == 0 {
		start(append([]string{node, programFor(it.own)}, it.own...), aside(env))
	}
	if !it.isWebsite {
		become(it.starts, env)
	}
	if why := whyNot(aside(env)); why != "" {
		fmt.Printf("Cantic Maze does not start here, so your website is started without it, the way it was before. Please tell team@cantic.ai: %s\n", why)
		become(it.starts, env)
	}
	start(slices.Concat([]string{node, stand}, it.own, []string{"--"}, it.starts), aside(env))
}

// start has another program do the work. The first process of a container stays there for it.
func start(command, env []string) {
	if os.Getpid() != 1 {
		become(command, env)
	}
	signals := make(chan os.Signal, 64)
	signal.Notify(signals)
	child, err := os.StartProcess(command[0], command, &os.ProcAttr{Env: env, Files: []*os.File{os.Stdin, os.Stdout, os.Stderr}})
	if err != nil {
		become(command, env)
	}
	go func() {
		for one := range signals {
			// These are for this process alone: a child has ended, somebody has hung up on it, and one that Go sends to itself.
			if one != syscall.SIGCHLD && one != syscall.SIGPIPE && one != syscall.SIGURG {
				_ = syscall.Kill(child.Pid, one.(syscall.Signal))
			}
		}
	}()
	for {
		var how syscall.WaitStatus
		pid, err := syscall.Wait4(-1, &how, 0, nil)
		if err != nil && !errors.Is(err, syscall.EINTR) {
			os.Exit(1)
		}
		if pid == child.Pid && (how.Exited() || how.Signaled()) {
			os.Exit(codeOf(how))
		}
	}
}

// codeOf is what a shell would say of how a process has ended.
func codeOf(how syscall.WaitStatus) int {
	if how.Signaled() {
		return 128 + int(how.Signal())
	}
	return how.ExitStatus()
}

// become has this process go on as another program.
func become(command, env []string) {
	file, err := exec.LookPath(command[0])
	if err == nil || errors.Is(err, exec.ErrDot) {
		err = syscall.Exec(file, command, env)
	}
	fmt.Fprintf(os.Stderr, "%q cannot be started: %v\n", command[0], err)
	os.Exit(127)
}
