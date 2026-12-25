package main

import (
	"slices"
	"strings"
	"syscall"
	"testing"
)

func TestHowAProcessHasEndedIsSaidAsAShellWouldSayIt(t *testing.T) {
	for how, want := range map[syscall.WaitStatus]int{0: 0, 7 << 8: 7, syscall.WaitStatus(syscall.SIGTERM): 143, syscall.WaitStatus(syscall.SIGKILL): 137} {
		if got := codeOf(how); got != want {
			t.Errorf("%d: got %d, want %d", how, got, want)
		}
	}
}

func TestWhatIsSetForTheWebsiteIsTakenAside(t *testing.T) {
	got := aside([]string{"PATH=/bin", "LD_PRELOAD=/usr/lib/libjemalloc.so.2", "NODE_OPTIONS=--require ./x.js", "NODE_ENV=development", "NODE_EXTRA_CA_CERTS=/ca", "OPENSSL_CONF=/etc/ssl/openssl.cnf", "PORT=3000", "EMPTY="})
	want := []string{"PATH=/bin", "MAZE_ASIDE_LD_PRELOAD=/usr/lib/libjemalloc.so.2", "MAZE_ASIDE_NODE_OPTIONS=--require ./x.js", "NODE_ENV=development", "NODE_EXTRA_CA_CERTS=/ca", "MAZE_ASIDE_OPENSSL_CONF=/etc/ssl/openssl.cnf", "PORT=3000", "EMPTY="}
	if !slices.Equal(got, want) {
		t.Errorf("got %q", got)
	}
}

func TestTheInstallerIsLeftUnreadInFrontOfAWebsite(t *testing.T) {
	for words, want := range map[string]string{"cs_1 app:3000": stand, "front 3000": stand, "shop.example.com": installer, "--version": installer, "remove --dry-run": installer, "": installer} {
		if got := programFor(strings.Fields(words)); got != want {
			t.Errorf("%q: got %s", words, got)
		}
	}
}

func TestWhatIsStartedStandsAfterTheTwoDashes(t *testing.T) {
	for _, one := range []struct {
		args, own, starts string
		isWebsite         bool
	}{
		{"cs_1 --port 80 -- tini -- puma", "cs_1 --port 80", "tini -- puma", true},
		{"cs_1 app:3000", "cs_1 app:3000", "", false},
		{"shop.example.com", "shop.example.com", "", false},
		{"", "", "", false},
		// Without --when anything that is started is the website. With it a worker, a shell or a task is not.
		{"cs_1 --when|bin/rails server|--port PORT:3000 -- bin/docker-entrypoint bin/rails server", "cs_1 --port PORT:3000", "bin/docker-entrypoint bin/rails server", true},
		{"cs_1 --when|bin/rails server|-- bin/docker-entrypoint bin/rails server", "cs_1", "bin/docker-entrypoint bin/rails server", true},
		{"cs_1 --when|bin/rails server|-- bin/docker-entrypoint bundle exec sidekiq", "cs_1", "bin/docker-entrypoint bundle exec sidekiq", false},
		{"cs_1 --when|bin/rails server|-- bin/docker-entrypoint bash", "cs_1", "bin/docker-entrypoint bash", false},
		{"cs_1 --when|app.py|-- python app.py", "cs_1", "python app.py", true},
		{"cs_1 --when|app.py|-- python myapp.py", "cs_1", "python myapp.py", false},
		{"cs_1 --when|app.py|-- python", "cs_1", "python", false},
	} {
		// What stands between two lines is one word, whatever is in it.
		var args []string
		for nth, part := range strings.Split(one.args, "|") {
			if nth%2 == 1 {
				args = append(args, part)
			} else {
				args = append(args, strings.Fields(part)...)
			}
		}
		got := askedBy(args)
		if strings.Join(got.own, " ") != one.own || strings.Join(got.starts, " ") != one.starts || got.isWebsite != one.isWebsite {
			t.Errorf("%q: got %+v", one.args, got)
		}
	}
}
