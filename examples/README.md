# Try it yourself

**With Node.js:** `npx @cantic/maze demo`. It starts a small shop twice on your computer, once with Cantic Maze and once without. Type `go` to see customers and attackers come to both, or try it yourself.

**With Docker:** each folder here starts with `docker compose up`.

| Folder | How the plugin is put in |
|---|---|
| [express](express) | One line in the code |
| [flask](flask) | Two lines in the Dockerfile, none in the code |
| [in-front](in-front) | Its own container in front of an app you don't touch |

Only your own computer can reach these three. The Docker examples run [without our server](../docs/alone.md), on a network with no way out. So the lock is real, but the made-up company isn't there. The demo has a small one of its own.

**For a website that is live:** [cloudflare](cloudflare) is a Worker with one line of code that stands in front of any website.
