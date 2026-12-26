# What it can't do

We'd rather tell you ourselves.

## It doesn't fix your site

- **It fixes no holes.** If you know of one, close it.
- **It can't make up for old software.** A hole in an old Next.js, WordPress or server can take a single request, and some of those never pass the plugin. Keep updating.

## What can get past it

- **One normal-looking request.** Say your site forgets to check whose order it shows. A customer who asks for someone else's order by its number gets it. The plugin stops a tool that goes on doing that after ten records, or after four if something was attacking before. It doesn't stop a person in a browser, because your own staff do the same.
- **A system with its own valid key.** It can ask for as much as it likes.
- **An attack hidden in a whole sentence,** in a message, a title or a search. Otherwise people who write about attacks would get locked out.
- **Public pages with only names on them.** The plugin holds back data it recognises: keys, backups, email lists, orders, customer records, common error messages. A plain page of names goes out.
- **An attacker who starts over** with a new address and nothing kept. They're a stranger again, without a login, until they try something.
- **A bot with a real login that changes its address on every request** and throws our cookie away. It looks new each time, so what it reads is never added up. We're fixing this one.
- **Someone patient with many accounts.** Only your own code can check whose record it is.
- **An attacker who has read this code** can tell that they were caught, by the cookie they get. That doesn't let them back in.

An AI agent can work out that the maze is fake. That doesn't let it back in.

## Where it sees less

- **Several copies of your site.** Each copy counts wrong guesses for itself, so it takes longer to catch someone who guesses. Clear attacks and touched bait count everywhere within about a minute.
- **A server in front that hides your visitors' addresses.** Then nobody can be locked out. Each attack is still refused. Your page tells you, and in nginx it takes one line to fix.
- **Requests from your own network** are left alone. To see the plugin at work, open your site from outside. If one of your servers passes on what visitors typed, put the plugin on the server your visitors reach.
- **Vercel.** We haven't tried it on Vercel itself yet, only the way Next.js runs there. It can't see what your site answers to browsers there, only to tools.
- **WebSockets on Node.** It doesn't see them. A locked-out visitor can still open one.
- **Next.js 13 and 14** close every WebSocket that passes a middleware file. [Here's what to do](node.md#live-connections-on-nextjs-13-and-14).
- **Next.js APIs that answer something sent to them,** such as GraphQL. Those answers aren't checked for leaks.
- **A Node server that speaks HTTP/2 directly,** with nothing in front. What it gives away isn't checked.
- **Large compressed forms.** The first 512 KB are checked. On Cloudflare, forms compressed with Brotli need the `nodejs_compat` flag.
- **Windows.** Nobody has tried it there yet.
