# Is it safe for my site?

What a careful colleague will ask, and how to check each answer yourself.

## Can it take our site down?

No single failure of ours should.

- **Our service is down or slow:** your site carries on, and the lock still works. There's just no maze. A copy of your site that starts just then goes by what you chose before. If it doesn't know that, it locks out nobody until it does.
- **Something goes wrong inside the plugin:** your site answers as if the plugin wasn't there.
- **In front of a site in another language:** a second process watches the first and restarts it. If that doesn't help, visitors go straight to your site.

No order and no payment is ever sent twice.

*Check it:* set `CANTIC_ENDPOINT` to an address where nothing answers, and `CANTIC_HUNT=on`.

## Does it slow us down?

A page takes about 0.05 milliseconds longer on Node, 0.15 in front of another language, 0.3 on Next.js, and 1 on WordPress and other PHP. That's with PHP's OPcache on, as nearly every host has it. Without it, it's about 13. Normal visitors never wait for our service, [unless you ask for that](privacy.md#does-anyone-have-to-wait).

*Check it:* `npm run compare`

## Can it lock out our customers?

We replayed 1,040,242 requests from 692 real people. It locked out nobody.

If it does happen, that person sees your site logged out. They don't see an error. On your page, **Let it go** lets them back in within a minute, and one switch lets everyone back in.

*Check it:* start with `CANTIC_HUNT=watch`. It lists who it would lock out, and locks out nobody. [Watch first, then lock](watch-first.md) takes you from there to the lock, one step at a time.

## Who is never locked out?

- **Google, Bing, Apple, DuckDuckGo, OpenAI and Perplexity.** We recognise them by the network addresses they publish.
- **People,** because of what someone else on their network does. There's [one exception](limits.md#who-it-can-hit-by-mistake).
- **Someone who opens a one-time link,** or comes back from paying.
- **Services that call your site,** such as payment webhooks, because of what someone else at their address does.
- **Apps whose login has expired,** or that ask for pages you removed.
- **Your own servers, partners and monitoring.**
- **Security scanners that publish their addresses,** such as Qualys, Tenable, Rapid7, Detectify and Intruder. They see your site as it really is. Add your own scanner with `CANTIC_SCANNERS`.

Each of these is [a test](../test/good.test.ts). If a good visitor of yours is ever locked out, that's a bug. Please tell us.

## Can it get in the way of our own programs?

A program with its own key or token is fine.

A curl, Wget, HTTPie, PowerShell or Python script that signs in with a name and password, then reads more than ten people's records in ten minutes, looks like a thief. It's stopped for an hour. Give it a key instead.

A script like that may also have several customers' logins, and ask with one for what belongs to another. That's only noted on your private page.

Do you test your own security with a script? [Name its address first](limits.md#who-it-can-hit-by-mistake).

*Check it:* look at **Doors that stand open** on your page after a day.

## Does it read what customers type?

It looks for attacks, on your own machine. It never looks at passwords. Nothing of it is written down or sent anywhere.

*Check it:* [`src/sent.ts`](../src/sent.ts)

## If Cantic gets hacked, are we hacked?

Our service can't run anything on your site, set a cookie or send visitors elsewhere. Rules are signed with a key that isn't on our servers.

The worst that's left: someone who took over our service could show their own page at a maze address, even a fake login page, and would have to get someone to open it. They could also make a visitor look like an attacker if they knew that person's network address and browser. That person would see your site logged out.

**While you connect your site on your private page, we can do more for a moment.** With **Connect Cloudflare** we may change the Workers in your account, until we've given that back after about a minute. If Cloudflare turns our server away, that includes your firewall rules: we add one that lets our address in. With the one file for PHP we put the plugin into your site, and then the file is gone. If you don't want either, use the command. It runs on your own computer, and you see every change.

*Check it:* the rules at the top of [`src/core.ts`](../src/core.ts)

## What does it change in our code?

- **Next.js:** two small files, and two lines in your layout
- **Express:** two lines
- **Another Node server:** one line
- **PHP:** a folder, and one line in the file that your site loads first. [Where Composer writes that file](php.md#if-you-deploy-from-git), a script in your `composer.json`, too. If you put it in [with Composer](php.md#with-composer), it's one package, and one small file if you want a private page
- **Any other language:** two lines in your Dockerfile, and nothing in your code
- **WordPress, PrestaShop, and behind Cloudflare:** nothing

Nothing secret goes into your code. Your own middleware keeps working.

*Check it:* `--dry-run` shows every line.

## Can we take it out again?

Yes: `npx @cantic/maze@latest remove`. In PHP [it depends on how it went in](php.md#take-it-out-again), and at Cloudflare it's one button on your private page. To switch it off right away, set `CANTIC_SITE_KEY=off`.

## Do uploads still work?

Yes. On Next.js the installer may set a size limit for uploads in your `next.config`: at least 30 MB, at most 100. Elsewhere nothing changes.

## What else gets installed?

Nothing. There are no other packages, and no scripts run during the install.

## What will our own logs show?

When you sign up, once a week after that, and after an update of our service, it asks your site for about seventy addresses, such as `/.git/config`. It wants to know which ones are free. It calls itself `site-setup-check/1.0`. A firewall may call that a scan.

Does your firewall turn it away at `/.env` or `/.git/`? Then it asks for those few again, four times on the first day and once a day after that. [Let our questions through](cloudflare.md#if-you-have-firewall-rules), and your site gets its bait there too.

## Does it affect our Google ranking?

Search engines never see the maze, and your robots.txt tells crawlers to stay out of it.

## What if a key gets out?

There's none in your code. For a new one, take the plugin out and put it in again. To protect your private page, save a passkey under **Settings** and make a new link. The old link stops working.

## What does it run on?

- Next.js 14, 15 and 16. Also 13.1 and newer, but there a 12 MB upload blocks the whole site for about two seconds
- Any server on Node 20 or newer
- AWS Lambda behind `serverless-http` or `serverless-express`
- Cloudflare Workers
- WordPress 5.8 and newer, PHP 7.4 to 8.5
- Any other language, as a Linux container for Intel and ARM
- Any other language on a Linux server, behind nginx, Caddy or Apache. We tried Ubuntu 20.04 and 24.04, Debian 12, and Rocky Linux 8 and 9

We tried it on Ruby on Rails, Django, FastAPI, Flask, Tornado, Tomcat, ASP.NET, Go and Rust. Nobody has tried it on Windows yet.

## Who is behind it?

[Cantic Ltd](https://cantic.ai), 66 Paul Street, London EC2A 4NA, company number 17165585, team@cantic.ai. Every version on npm is released by a person with a second factor.
