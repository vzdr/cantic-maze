---
name: cantic-maze
description: Adds Cantic Maze to a website. It logs attackers out without telling them. Use it when somebody wants to protect a website or an API from attackers, scanners or AI agents that look for a way in, asks for something like a firewall inside the app, or wants to know what to add before going live. Works with Next.js, Express and other Node servers, Cloudflare Workers, WordPress, PHP, and in front of Python, Ruby, Java, Go and .NET.
license: Apache-2.0
---

# Cantic Maze

A free plugin that runs inside a website. It watches how the website answers each visitor. Whoever is clearly looking for a way in loses their login from then on and sees what any stranger sees. Normal visitors notice nothing.

It doesn't fix holes. Say so, and keep fixing the ones you find.

## Before you start

Ask the person two things:

1. **Which address does the live website have?** Such as `shop.example.com`. Not a preview address, and not localhost.
2. **May it talk to the maker's server?** With it they get a private page, messages, and a made-up company for the attacker to get lost in. Without it they get the lock alone, and nothing is ever sent to anyone.

## Set it up

Work in the website's folder.

1. Show what would change. Nothing is touched yet:

   ```sh
   npx @cantic/maze@latest shop.example.com --dry-run
   ```

   Without the maker's server, use `alone` in place of the address, here and below.

2. If the person agrees, run it without `--dry-run`.
3. Read what it prints under "STEP LEFT" or "STEPS LEFT". Do those steps, or ask the person to do the ones you can't. It says so if there's a key to set.
4. Run the website's own tests, and start it once.
5. Commit the changed files. Deploy only if the person wants you to. It does nothing before that.

It prints a link to a private page. Give that link to the person only. Don't put it in the code, a commit or an issue.

## Without the website's code

Is it a shop or a club's website on ordinary hosting, or does it go through Cloudflare? Then nobody has to run anything. Send the person to https://maze.cantic.ai. They add their address there, and the page shows them the one way that fits:

- behind Cloudflare: press **Connect Cloudflare**
- PrestaShop: upload a module in the back office
- Joomla, Drupal, OpenCart or other PHP: upload one file

If you have the code and it's PHP, the command above does it.

## On a Linux server without Docker

Does the website run on the person's own Linux server, behind nginx, Caddy or Apache? If it isn't PHP, one line on that server does it. It doesn't touch the website's code, and there's nothing to deploy.

It changes the settings of the web server, and it needs root: it calls `sudo` by itself. So ask the person first, and show them what would change:

```sh
curl -fsSL https://maze.cantic.ai/linux.sh | sh -s -- shop.example.com --dry-run
```

If they agree, run it without `--dry-run`. It compares the website before and after, and puts everything back if something is different. If it says it can't do it, tell the person what it said. Don't edit the web server's settings yourself.

- `/opt/cantic-maze/cantic-maze check` says whether it works, `update` gets the newest version, and `remove` takes it out.
- More: https://github.com/vzdr/cantic-maze/blob/main/docs/any-language.md#on-a-server-without-docker

## WordPress

Download https://maze.cantic.ai/cantic-maze.zip, upload it under Plugins, Add New, and press Activate. It works without the maker's server until somebody presses the button for the maze.

## Check it

- `npx @cantic/maze@latest check` says whether the live website is connected.
- To look first and lock out nobody, set `CANTIC_HUNT=watch` where the website runs. How to go from there to the lock: https://github.com/vzdr/cantic-maze/blob/main/docs/watch-first.md
- To see it work on this computer: `npx @cantic/maze@latest demo`

## If something is wrong

- A visitor was locked out by mistake: one click on the private page lets them back in. Then please report it.
- An address must never be touched: `CANTIC_NEVER=/that/address`
- The owner has traps of their own, or code that spots bots: https://github.com/vzdr/cantic-maze/blob/main/docs/your-own-traps.md
- Switch it off without deploying code: `CANTIC_SITE_KEY=off`
- Take it out again: `npx @cantic/maze@latest remove`

More: https://github.com/vzdr/cantic-maze
