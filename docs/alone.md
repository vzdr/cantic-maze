# Without our server

If your site isn't allowed to talk to a company you don't know, or you just don't want it to, run this instead.
(On WordPress and PHP [it's like that already](#wordpress-and-php).)

```sh
npx @cantic/maze@latest alone
```

Then deploy as always. You get the lock and nothing else. The plugin never contacts us or anyone else. Nobody is signed up, and there's no key.

At the end the installer asks once whether we may count you. If you say yes, it sends the version and the word "alone", once. If you just press Enter, it sends nothing.

With Docker, in front of any app:

```yaml
maze:
  image: ghcr.io/vzdr/cantic-maze:0.17.0
  command: cs_alone web:8000
  ports:
    - "80:8080"
```

On a [Linux server without Docker](any-language.md#on-a-server-without-docker):

```sh
curl -fsSL https://maze.cantic.ai/linux.sh | sh -s -- alone yourwebsite.com
```

This line gets the plugin from us, once. After that nothing on your server contacts us, until you run its `update`.

[Try it on your own computer](../examples)

## Say what stands in front

Without our server nobody finds out from outside how visitors reach your site. So tell the plugin, with one setting where it runs. (The line for a Linux server sets it to `1`, for your web server. If a load balancer or a CDN stands in front of that, change it [in its file](any-language.md#on-a-server-without-docker). Cloudflare needs no change.)

| In front of it is | Set |
|---|---|
| nginx, Caddy, Traefik, a load balancer, or a host like Railway or Render | `CANTIC_TRUST_PROXY=1` |
| Two of them | `CANTIC_TRUST_PROXY=2` |
| Google Cloud's load balancer, or Fly.io. They write down their own address too | `CANTIC_TRUST_PROXY=2` |
| Nothing | `CANTIC_TRUST_PROXY=0` |

**Not sure? Set it to `1`.** A wrong number locks out nobody. After about twenty visitors your log says which one is right.

**Is it nginx?** It has to pass on who comes. Many guides leave that line out. It goes beside your `proxy_pass`:

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

**Do you put another one in front later?** Change the number that day. Until then, everybody who comes through it looks like one visitor. If you forget, the plugin notices once five different browsers have come that way within a day. From then on it locks out nobody who comes through it, and your log says what to set.

On PHP most sites can skip this. The web server that runs PHP tells it who comes, so nginx or Apache doesn't count there. Only set it if something else stands in front of that.

As long as it can't tell your visitors apart, it refuses attacks but locks out nobody. Your log says so.

On Next.js something has to be in front. Next.js itself doesn't tell the plugin who comes.

## What you see

Your site's own log says who was locked out, and why:

```
Cantic Maze locked out 203.0.113.9 (python-requests/2.32) for 24 hours, because it sent a database command. It isn't told. To let everybody go, restart your site.
```

If the plugin runs in a container of its own, restart that one.

To look first and lock out nobody, set `CANTIC_HUNT=watch`. Then it says who it would have locked out.

## What's different

| | With our server | Without |
|---|---|---|
| The lock | Yes | The same |
| Where a caught attacker ends up | In a made-up company | They only see what a stranger sees |
| How you find out | A private page, and a message if you want | Your own log |
| After a restart | It remembers who was locked out, and what it learned | It starts again |
| New rules | Within minutes | With each new version of the package |
| Several copies of your site | All of them know at once | Each only knows whom it caught itself |

**It gets better in its first two days.** It has to see first which addresses your own pages and programs use. In our test with 25 attacks it stopped 19 on the first day, and all 25 after two days. The 16 normal visitors got everything they asked for, both times. It's our test, so take it as that.

**It's made for a site that runs on one server.** On Vercel, Netlify, AWS Lambda and Cloudflare Workers many copies come and go, and each forgets fast. That's a much weaker lock. The installer gives you a setting for it there: `CANTIC_SITE_KEY=alone:` with a long random text behind it. Keep that text to yourself, like a password. Whoever has it gets past the plugin.

**A list of people that nobody used in a week** is held back from strangers, because it looks forgotten. Your log says so. If it's meant for everyone, set `CANTIC_NEVER` to its address.

## If the plugin is already in your site

Set `CANTIC_SITE_KEY=alone` where your site runs, and restart it. That comes before whatever is in your code.

To go back to our server, take that setting out again and run `npx @cantic/maze@latest yourwebsite.com`.

## WordPress and PHP

The plugin you [download](https://maze.cantic.ai/cantic-maze.zip) works this way from the start. It contacts us about your site only if you press the button for the maze, or give it a key. With Composer it's `composer require cantic/maze`. If your PHP site is in Git without Composer, `npx @cantic/maze@latest alone` puts it in for you.

WordPress lists who was locked out under Settings, Cantic Maze. Other PHP sites write it into PHP's error log. To let everybody go there, delete the folder that the log names. Can't find it? Then PHP has a `/tmp` of its own. Restart PHP, and it's empty.

One thing is left on WordPress. The copy you get from us asks twice a day whether there's a new version. It says which version it has, and not which site asks.

## In front of apps you host yourself

We put the container in front of three well-known apps and used them with their own programs:

| App | What we did |
|---|---|
| Gitea | Pushed and cloned with `git`, pushed images with `docker`, published with `npm`, wrote issues and scripts over its API |
| Nextcloud | Synced 45 files both ways with `rclone`, changed 15 and deleted 15 |
| Vaultwarden | Signed in with the Bitwarden command line, after three wrong passwords, and made, read and deleted items |

Everything worked as it does without the plugin. File names with quotes in them, scripts, database dumps and notes about attacks were no problem.

One thing didn't work: `docker push` to a registry that asks for **no login at all**. The description of an image is full of commands, and from a stranger that looks like an attack. Give your registry a login, or set `CANTIC_NEVER=/v2/`.
