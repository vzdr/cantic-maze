# Cantic Maze

**Logs attackers out of your website without telling them.**

Most tools say "no" to an attacker. That shows them where the wall is, so they try the next thing.

This one says nothing. It sits inside your site and watches how your site answers each visitor. When someone is clearly looking for a way in, it takes the login off everything they send from then on. They get what any logged-out stranger gets. There's no block page.

If they keep digging, they find a company that doesn't exist: fake orders, fake invoices, fake keys.

Your real visitors notice nothing. It's free, you don't need an account, and the code that runs on your site is open source.

## How is this different?

| | What happens to the attacker |
|---|---|
| A firewall | One request is refused. They change it and try again |
| Blocking the IP | They come back with another one |
| A honeypot | It sits next to your site. Your real site is still open to them |
| Cloudflare's AI Labyrinth | It keeps AI crawlers busy. By itself it blocks nobody |
| Cantic Maze | They're logged out of your real site, and nobody tells them |

Keep your firewall. They work well together.

## What it can't do

Better you hear it from us.

- **It doesn't fix your holes.** Keep updating, and close what you know about.
- **One normal-looking request can get through.** If your site shows an invoice to anyone who is logged in, only your own code can fix that.
- **Someone who starts over is new to us.** With another address and no cookies, they're a stranger until they try something again. Today that's also true for a bot with a real login that changes its address with every request. We're fixing that one now.

[The whole list](docs/limits.md)

## Install

**1. Run this in your website's folder.** Put your own address at the end:

```sh
npx @cantic/maze@latest yourwebsite.com
```

**2. Commit and deploy** like you always do.

You get a link to a private page where you can watch what walks in. Press **Check the maze** there to send in a test intruder.

| Your site | What to do |
|---|---|
| Next.js, Express or another Node server | The command above. It adds the package and a few lines |
| Python, Ruby, Java, Go, .NET or anything else | The same command. It adds two lines to your Dockerfile. [No Dockerfile?](docs/any-language.md) |
| WordPress or PHP | [Download the plugin](https://maze.cantic.ai/cantic-maze.zip), upload it under Plugins, Add New, and press Activate |
| On Vercel, Netlify or AWS Lambda | The same command, plus one setting. The installer shows you which |
| Behind Cloudflare, whatever it's made with | [One line in a Worker](docs/cloudflare.md), and nothing in your own code |

- **Look first:** add `--dry-run`. It shows every change and makes none.
- **Start carefully:** set `CANTIC_HUNT=watch`. It lists who it would lock out, and locks out nobody.
- **Take it out:** `npx @cantic/maze@latest remove`.

## Does it work?

We built a shop full of holes and attacked it three times.

| | Nothing | ModSecurity with the OWASP rules | Cantic Maze |
|---|---|---|---|
| Went straight for a hole, and got the data | 9 of 9 | 4 of 9 | 0 of 9 |
| Looked around first, and got the data | 15 of 15 | 15 of 15 | 0 of 15 |
| Normal visitors who were refused something | 0 of 15 | 3 of 15 | 0 of 15 |

Then we replayed 1,040,242 requests that another company recorded from 692 real people. **Nobody was locked out.** Eight requests were refused.

It's our shop and our attacks, so run them yourself: `npm install`, then `npm run compare`. [All results, and what they don't show](RESULTS.md)

Our own bigger run had 25,000 attacks. Without the plugin 24,569 got the data, with it none did. Its logs aren't public yet, so don't count it until they are.

## Common questions

**Can it take my site down?**
If our service is down, your site carries on, and so does the lock. If something goes wrong inside the plugin, your site answers as if it wasn't there.

**Can it lock out a real customer?**
One case is left: a customer on the attacker's own network, with exactly the same browser. They can see your site logged out for up to an hour. You let them back in with one click.

**Does it slow my site down?**
A page takes 0.05 to 0.3 milliseconds longer.

**What's closed, and what leaves my site?**
Everything that runs on your site is open. The server that makes up the fake company is ours, in the United States, and closed. It's told what an attacker asks for, and nothing about normal visitors. [Exactly what is sent](docs/privacy.md)

**Is it made with AI?**
Yes. Claude writes most of the code. We decide what it does, attack it, and fix what breaks. The tests are here too.

**Is the idea new?**
No. Fred Cohen gave attackers false answers on real systems [more than twenty years ago](https://all.net/journal/deception/index.html). [Chicane](https://github.com/manifold-security/chicane) does something close for websites, and our closed server began with its code.

## Read more

- [How it works, and how it tells visitors apart](docs/how-it-works.md)
- [Is it safe for my site?](docs/safety.md)
- [Python, Ruby, Java, Go, .NET and other languages](docs/any-language.md)
- [In front of any website, with Cloudflare](docs/cloudflare.md)
- [Other Node servers, and sites with their own middleware](docs/node.md)
- [Settings](docs/settings.md)

## Help us make it better

Found a way past it? Did it lock out the wrong visitor? Is something here hard to read? [Tell us](https://github.com/vzdr/cantic-maze/issues). For security problems see [SECURITY.md](SECURITY.md).

To work on the code: `npm install`, `npm test`, `npm run typecheck`.

## Licence

Apache 2.0. Copyright 2026 [Cantic Ltd](https://cantic.ai), 66 Paul Street, London EC2A 4NA, team@cantic.ai. You may use, change and share the code. The names Cantic and Cantic Maze belong to Cantic Ltd and don't come with it.
