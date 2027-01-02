# Cantic Maze

**Logs attackers out of your website without telling them.**

Most tools say "no" to an attacker. That shows them where the wall is, so they try the next thing.

This one says nothing. It sits inside your site and watches how your site answers each visitor. When someone is clearly looking for a way in, it takes the login off everything they send from then on. They get what any logged-out stranger gets. There's no block page.

If they keep digging, they find a company that doesn't exist: fake orders, fake invoices, fake keys.

Your real visitors notice nothing. It's free, you don't need an account, and the code that runs on your site is open source.

![The same four requests to the same shop, without Cantic Maze and with it. With it, a program that looked for the shop's settings is logged out from then on.](docs/demo.svg)

**Try it on your own computer.** It starts that shop twice, with and without the plugin. Type `go`, and seven visitors come to both: two customers and five attackers. You see what each of them gets. Nothing is sent anywhere:

```sh
npx @cantic/maze@latest demo
```

Prefer Docker? [Three examples](examples) start with `docker compose up`.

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
- **Someone who starts over is new to us.** With another address and no cookies, they're a stranger, without a login, until they try something again.

[The whole list](docs/limits.md)

## Install

**You'd rather not touch code?** Add your website on [maze.cantic.ai](https://maze.cantic.ai). It looks at your website and shows you the one way that fits.

| Your site | What to do there |
|---|---|
| Behind Cloudflare, whatever it's made with | Press **Connect Cloudflare**. [We put it in front of your site](docs/cloudflare.md) |
| PrestaShop | [Upload one module](docs/php.md#prestashop) in your shop's back office |
| Joomla, Drupal, OpenCart or other PHP | [Upload one file](docs/php.md#one-file-for-everything-else). The page does the rest |
| WordPress | [Upload the plugin](docs/php.md#wordpress) and press Activate |
| Your own code on a Linux server | [Copy one line](docs/any-language.md#on-a-server-without-docker) and run it on that server |

**You have the code?** Run this in its folder, with your own address at the end. Then commit and deploy like you always do.

```sh
npx @cantic/maze@latest yourwebsite.com
```

| Your site | What the command does |
|---|---|
| Next.js, Express or another Node server | It adds the package and a few lines |
| Laravel, Symfony or other PHP in Git | [It adds a folder and one line](docs/php.md#if-you-deploy-from-git). Or run `composer require cantic/maze` [instead](docs/php.md#with-composer) |
| Python, Ruby, Java, Go, .NET or anything else | It adds two lines to your Dockerfile. [More](docs/any-language.md) |
| On Vercel, Netlify or AWS Lambda | The same, plus one setting. The installer shows you which |

**You have a Linux server without Docker?** Then run this there instead. It works behind nginx, Caddy and Apache. Your code stays as it is, and there's nothing to deploy. [What it does](docs/any-language.md#on-a-server-without-docker)

```sh
curl -fsSL https://maze.cantic.ai/linux.sh | sh -s -- yourwebsite.com
```

Either way you get a link to a private page where you can watch what walks in. Press **Check the maze** there to send in a test intruder.

- **Let your AI assistant do it:** `npx skills add vzdr/cantic-maze`, then ask it to protect your site.
- **Look first:** add `--dry-run`. It shows every change and makes none.
- **Start carefully:** set `CANTIC_HUNT=watch`. It lists who it would lock out, and locks out nobody. [From there to the lock](docs/watch-first.md)
- **You already spot attackers yourself?** Let your own traps or your own code [lock them out](docs/your-own-traps.md).
- **Without our server:** `npx @cantic/maze@latest alone`. [You get the lock, and it never contacts us](docs/alone.md).
- **Take it out:** `npx @cantic/maze@latest remove`, or the way your private page says under **Settings**.

## Does it work?

We built a shop full of holes and attacked it three times.

| | Nothing | ModSecurity with the OWASP rules | Cantic Maze |
|---|---|---|---|
| Went straight for a hole, and got the data | 9 of 9 | 4 of 9 | 0 of 9 |
| Looked around first, and got the data | 15 of 15 | 15 of 15 | 0 of 15 |
| Normal visitors who were refused something | 0 of 15 | 3 of 15 | 0 of 15 |

This shop had had the plugin for a week. On its first day a program that simply asks for the customer list still gets it, if your site hands it to anyone. The plugin has to learn first which programs are yours.

Then we replayed 1,040,242 requests that another company recorded from 692 real people. **Nobody was locked out.** Eight requests were refused.

It's our shop and our attacks, so run them yourself: `npm install`, then `npm run compare`. Or read [every request and every answer](demo/log.txt). [All results, and what they don't show](RESULTS.md)

Our own bigger run had 25,000 attacks. Without the plugin 24,569 got the data, with it none did. Its logs aren't public yet, so don't count it until they are.

## Common questions

**Can it take my site down?**
If our service is down, your site carries on, and so does the lock. If something goes wrong inside the plugin, your site answers as if it wasn't there.

**Can it lock out a real customer?**
Not for being on the same network as an attacker. If they have exactly the same browser too, their login still counts, and without one they can log in. If an attacker steals someone's login, that login stops working for both, and the owner logs in again. If we ever lock out the wrong person, you let them back in with one click.

**How do I hear that someone was caught?**
On your private page, and wherever you like: Slack, Discord, Teams, Google Chat, Telegram, ntfy on your phone, or [a system of your own](docs/your-own-system.md). If somebody in a browser is locked out, you always get a message, because it might be a customer.

**Does it slow my site down?**
A page takes 0.05 to 0.3 milliseconds longer. On WordPress and other PHP it's about 1.

**What's closed, and what leaves my site?**
Everything that runs on your site is open. The server that makes up the fake company is ours, in the United States, and closed. It's told what an attacker asks for, and nothing about normal visitors. [Exactly what is sent](docs/privacy.md) If that's still too much for you, [run it without our server](docs/alone.md).

**Is it made with AI?**
Yes. Claude writes most of the code. We decide what it does, attack it, and fix what breaks. The tests are here too.

**Is the idea new?**
No. Fred Cohen gave attackers false answers on real systems [more than twenty years ago](https://all.net/journal/deception/index.html). [Chicane](https://github.com/manifold-security/chicane) does something close for websites, and our closed server began with its code.

## Read more

- [How it works, and how it tells visitors apart](docs/how-it-works.md)
- [Is it safe for my site?](docs/safety.md)
- [Watch first, then lock](docs/watch-first.md)
- [Python, Ruby, Java, Go, .NET and other languages](docs/any-language.md)
- [In front of any website, with Cloudflare](docs/cloudflare.md)
- [Many websites, and one private link for all of them](docs/many-websites.md)
- [WordPress, shops and other websites in PHP](docs/php.md)
- [Other Node servers, and sites with their own middleware](docs/node.md)
- [Without our server](docs/alone.md)
- [Your own traps, and your own code](docs/your-own-traps.md)
- [Send alerts to your own system, such as Amazon CloudWatch](docs/your-own-system.md)
- [Settings](docs/settings.md)

## Help us make it better

Found a way past it? Did it lock out the wrong visitor? Is something here hard to read? [Tell us](https://github.com/vzdr/cantic-maze/issues). For security problems see [SECURITY.md](SECURITY.md).

To work on the code: `npm install`, `npm test`, `npm run typecheck`.

## Licence

Apache 2.0. Copyright 2026 [Cantic Ltd](https://cantic.ai), 66 Paul Street, London EC2A 4NA, team@cantic.ai. You may use, change and share the code. The names Cantic and Cantic Maze belong to Cantic Ltd and don't come with it.
