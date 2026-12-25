# Cantic Maze

**Catches AI hackers on your website and sends them into a fake one.**

When something starts looking for a way into your site, Cantic Maze quietly logs it out. It still sees your public pages, so nothing tells it that it was caught. If it keeps digging, it finds a company that doesn't exist: fake orders, fake invoices, fake keys.

Your real visitors notice nothing.

It's free. You don't need an account. The code that runs on your site is open source.

## Install

**1. Run this in your website's folder.** Put your own address at the end:

```sh
npx @cantic/maze@latest yourwebsite.com
```

**2. Commit and deploy** like you always do.

That's all. You get a link to a private page where you can watch what walks in. Press **Check the maze** there to send in a test intruder.

| Your site | What to do |
|---|---|
| Next.js, Express or another Node server | The command above. It adds the package and a few lines |
| Python, Ruby, Java, Go, .NET or anything else | The same command. It adds two lines to your Dockerfile. [No Dockerfile?](docs/any-language.md) |
| WordPress or PHP | [Download the plugin](https://maze.cantic.ai/cantic-maze.zip), upload it under Plugins, Add New, and press Activate |
| On Vercel, Netlify, AWS Lambda or Cloudflare Workers | The same command, plus one setting. The installer shows you which |

**Want to look first?** Add `--dry-run`. It shows every change and makes none.

**Want it gone?** `npx @cantic/maze@latest remove` takes it out again.

## How it works

1. **It spots the attacker.** It looks at what a visitor asks for, what they send, and how your site answers them.
2. **It locks them out without telling them.** From then on they get what any logged-out stranger gets.
3. **It leads them into the maze.** Files that look like leaked secrets open onto a made-up company where everything matches.
4. **You watch.** Your private page shows live what they try. You can get alerts in Slack, Discord, Teams, Google Chat or Telegram.

It also tells you when your own site hands out customer data to anyone who asks. You can close that with one press.

[How it works in detail](docs/how-it-works.md)

## Does it work?

We ran 25,000 attacks in our own tests.

| | Attacks that got the data |
|---|---|
| Without Cantic Maze | 24,569 of 25,000 |
| With Cantic Maze | 0 of 25,000 |

Then we replayed 1,040,242 requests, recorded from 692 real people. **Nobody was locked out.** Eight requests were refused.

These are our own tests, so don't take our word for it. There's a small version you can run yourself: a shop full of holes and 25 attacks. Without the plugin, all 25 get the data. With it, none do. Run `npm install`, then `npm run compare`. [Its results](RESULTS.md), also next to a normal firewall.

## Common questions

**Can it take my site down?**
If our service is down, your site carries on, and so does the lock. If something goes wrong inside the plugin, your site answers as if it wasn't there.

**Does it slow my site down?**
A page takes 0.05 to 0.3 milliseconds longer.

**Can it lock out a real customer?**
We test hard against that. If it ever happens, they see your site logged out, and you let them back in with one click. To be extra careful, start with `CANTIC_HUNT=watch`. It shows you who it would lock out, and locks out nobody.

**What about Google, ChatGPT and Claude?**
They read your public pages like anyone else. Google, Bing, Apple, DuckDuckGo, OpenAI and Perplexity are recognised by their network addresses, so they never see the maze.

**What do you see of my visitors?**
Nothing about normal ones. What an attacker does is sent to our server in the United States, so that you can watch it. [Exactly what is sent](docs/privacy.md)

**Do I still have to fix my holes?**
Yes. This doesn't fix them. It keeps attackers away from them while you do. [What it can't do](docs/limits.md)

**Is it a firewall?**
No. A firewall judges each request alone. This remembers who is attacking you and locks them out of everything. Keep your firewall, they work well together.

**Is it a honeypot?**
Only the maze is. A honeypot sits next to your site, and whoever finds it can still attack the real one. This sits inside your site.

**What's the catch?**
The part that makes up the fake company runs on our server, and its code is closed. If we published it, attackers would know what to look for.

## Read more

- [Is it safe for my site?](docs/safety.md) What a careful colleague will ask
- [What leaves my site?](docs/privacy.md)
- [How it works](docs/how-it-works.md)
- [What it can't do](docs/limits.md)
- [Python, Ruby, Java, Go, .NET and other languages](docs/any-language.md)
- [Other Node servers, and sites with their own middleware](docs/node.md)
- [Settings](docs/settings.md)

## Help us make it better

Found a way past it? Did it lock out the wrong visitor? Is something here hard to read? [Tell us](https://github.com/vzdr/cantic-maze/issues). For security problems see [SECURITY.md](SECURITY.md).

To work on the code: `npm install`, `npm test`, `npm run typecheck`.

## Licence

Apache 2.0. Copyright 2026 [Cantic Ltd](https://cantic.ai), 66 Paul Street, London EC2A 4NA, team@cantic.ai. You may use, change and share the code. The names Cantic and Cantic Maze belong to Cantic Ltd and don't come with it.
