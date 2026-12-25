# Cantic Maze

**Whoever hunts your website for a way in is shut out of it, without being told, and led into a maze of fakes instead.** Your visitors never notice.

## Install it

**1. Run this in your website's folder**, whatever language it is written in. Put your own address at the end:

```sh
npx @cantic/maze@latest yourwebsite.com
```

On Next.js, Express and other Node servers it installs the package and adds a small file or two. In [Ruby, Python, Java, Go, .NET and anything else](#ruby-python-java-go-net-and-anything-else) it goes into your Dockerfile, or tells you what to add where there is none. Then it gives you the link to your private page. Keep that link to yourself.

**2. Commit the changed files and deploy**, the way you always do.

That is all. There is no key to set and nothing to configure: [your website gets its key by itself](#how-it-gets-its-key) once it is live. Only on Vercel, Netlify and their like one setting is left to you, `CANTIC_SITE_KEY`: many copies of your website come and go there, and each needs its key from the start. The installer prints it, and your page shows where it goes. What hunts is shut out without it as well, but there is no maze before. Within a minute your private page says that it is connected, and if not, what is in the way. From then on you watch there what walks in. Press "Check the maze" and a test intruder does, so you see at once how that looks.

It is free, needs no account and brings no other packages along. Want to look first? Add `--dry-run` to the line in step 1: it shows every change and makes none. And `npx @cantic/maze@latest remove` takes all of it out again.

It works on Next.js 14, 15 and 16, on Express and [other Node servers](#on-any-other-server-in-node), in front of a website [in any other language](#ruby-python-java-go-net-and-anything-else), and as a Cloudflare Worker.

**WordPress, or anything else in PHP?** That has a plugin of its own, in [`php/`](php): [download it](https://maze.cantic.ai/cantic-maze.zip), upload it under Plugins, Add New, and press Activate. Then it works. With WP-CLI: `wp plugin install https://maze.cantic.ai/cantic-maze.zip --activate`.

## What it does

1. **It recognises a hunt.** By what something sends, such as a database command in an address or in the place of a mail address in a form: that never reaches your website, from the very first request on. Of 73,924 recorded requests with a known trick in them, 96 in 100 were recognised so, one by one, and it made no difference whether they came as a program or as a person's browser sends them. And it reads a form in every way that a website could: we wrote the same trick in 123 ways that Express, multer, Next.js or another of the usual readers takes, compressed, in other letters, behind 200,000 others or sent late, and [none of them got through](RESULTS.md). By the bait it touches. And by how your own website answers it: guessing addresses that are not there, being refused again and again, walking through records one by one, one wrong sign-in after another. That last part needs no bait at all.
2. **It shuts the hunter out.** From then on it gets the answer that any stranger gets, from your website itself, to the letter. What it sends to change something does not reach your website, and is refused in your website's own words. And where your website shows anyone what it should not, such as a list of customers or the text of an error, what the plugin recognises of that does not get out to it. We compare what a stranger and a held visitor are answered before every version goes out.
3. **It watches your doors, and not only your visitors.** Most of what is stolen from a website is handed out by it: an address that gives all customers to whoever asks, because somebody forgot to ask who is asking. The plugin notices that on your own machine. You are told at once, and one press shuts it for everybody who is not signed in, without a change to your code. From the second day on a tool that is not signed in gets nothing there anyway. And once the plugin has been there for a week, a list that is named for people or their orders, such as `/api/customers`, and that nobody in a browser was ever given, is kept from everybody who shows no sign-in, whatever they call themselves. You are told of the first who asks. One press opens it, where it is meant for everybody. On a single server it also opens by itself, once visitors from three networks have asked for it.
4. **It leads it into a maze.** Files that look leaked open onto a whole made-up company, with orders, invoices, documents and logs that agree with each other. Every website gets a maze of its own.
5. **It knows it again from another network address.** Whoever is held carries a mark, a cookie like any other, and may use a key it took from the maze. Each of them gives it away, from wherever it comes back.
6. **It leaves you alone.** You hear about something that really hunts, about what needs you, and otherwise once a week. In Slack, Discord, Teams, Google Chat, Telegram, on your phone, or in a system of your own.

This code is open, so assume that whoever attacks you has read it. Nothing a visitor says about itself gets it past the lock: not that it is a browser, not that another website sent it, not that it is Google. Such a claim decides under which name something is held and how much that takes, never whether. [`test/claims.test.ts`](test/claims.test.ts) plays every one we know of.

Ten ways to go straight for a hole, fifteen ways to hunt for one, and sixteen ordinary visitors, without the plugin and with it, on Node, in front of a shop in Python, on Next.js and in Cloudflare's own engine: [RESULTS.md](RESULTS.md). And a million requests that 692 real people's browsers sent, recorded by others: none of them was shut out, and 8 requests were refused. You can play all of it again on your own machine.

## Can I safely put this on my company's website?

What a careful colleague would ask, and how to check each answer without taking our word for it.

| The question | The answer | See for yourself |
|---|---|---|
| Can it take our website down? | If our service is down, slow or answers nonsense, your website carries on, and so does the lock: there is only no maze. That is so from the first request on, also before your website [has its key](#how-it-gets-its-key). If something goes wrong inside the plugin, your website answers as if it were not there. What stands [in front of a website in another language](#ruby-python-java-go-net-and-anything-else) is watched by a second process, which starts it again at once, and passes everybody on by itself where that does not help. No order and no payment comes in twice, and nothing you have under your API is asked for beside what your visitors ask for | Set `CANTIC_ENDPOINT` to an address where nothing answers |
| Does it slow us down? | A page takes about 0.05 milliseconds longer on Node, 0.15 in front of a website in another language and 0.3 on Next.js, one page at a time, compared with never having installed it. No visitor waits for our service | `npm run compare` |
| Can it shut out our customers? | In [a million recorded requests of 692 real people](RESULTS.md) it shut out nobody. Of 51 million titles of Wikipedia articles, typed into a field one by one, it would refuse 32: names such as `/etc/passwd`. A person's browser is only held after it did what people do not do: for an hour, and for up to a day whoever did it. It still sees your public pages. [Who is never held](#who-is-never-held) is played out in tests | Start with `CANTIC_HUNT=watch`: it lists what it would hold, and holds nobody |
| Can it get in the way of a program of ours? | One with a key of its own, or a token that it fetches with one: not for asking for things that are not there, or that it is told it may not have. If it is stopped for a moment all the same, it goes on as soon as your website has taken its key once more. A script that signs in with a name and a password and then reads more than ten people's records one after the other looks like a thief with somebody's password, and is stopped for an hour: give it a key. A server of yours is not held for what one of the visitors behind it does, but for [one case](#what-it-does-not-do): one that hands on what they call themselves, and not who they are. One that reads people's details where your website asks nobody who they are: in the first day the plugin learns which those are, and lets them. One that comes later gets a "sign in first". You are told at once, and "That is mine" on your page lets it in. And one that reports attacks to your website from outside, a firewall say, has to name them: put the address it reports to into `CANTIC_NEVER` | Look at "Doors that stand open" on your page after a day |
| Does it read what our customers type? | On your own machine, for tricks: in fields that nobody writes a sentence in, such as a mail address, a number or a date. In a message, a title, a search and all other fields a trick counts only where there is nothing else: whoever asks about one, or tells of it, can. Never in a password. In cookies and other headers only of programs, not of people's browsers. Nothing of it is written down or sent anywhere | [`src/sent.ts`](src/sent.ts) and [`src/reading.ts`](src/reading.ts), and the fields by name in [`rules.json`](rules.json) |
| What if somebody is held by mistake? | They are never locked out: they see your website signed out, with all that its pages are made of. If they only asked for what is not there, or were refused, signing in ends it. On your page "Let it go" frees them within a minute, and one switch frees everybody | Try both |
| If Cantic is hacked, are we? | Our service only answers at addresses your website does not have. Its answers can run nothing in your website's name, set no cookie and lead to no other website. Newer signs to look for are signed with a key that no server of ours can use. The worst left: whoever took it over could show a page of theirs at such an address, even a false sign-in, and would have to get somebody to open it. And they could say that somebody is held whose network address and browser they know, and that person would see your website signed out | The rules at the top of [`src/core.ts`](src/core.ts), and "what the plugin believes of the service's list" in [`test/maze.test.ts`](test/maze.test.ts) |
| What leaves our server? | Nothing about anybody who is not held. Of your website, which address hands out people's details or a key to whoever asks, and never what stands in there. [The whole list](#what-leaves-your-website). It goes to servers in the United States, and what hunts is kept there until thirty days after it was last seen. You can delete all of it on your page | `CANTIC_LOG=1` writes all of it into your own log, before it is sent |
| What will we see of you? | When you sign up, and once a week after that, our service asks your website for some seventy addresses within a few seconds, to learn which ones are free: names such as `/.git/config`, as `site-setup-check/1.0`. A firewall may well call that a scan | Your own log |
| What does it change in our code? | On Next.js two small files of its own and two lines in your layout. On Express two lines in the file that starts your server. On [any other server](#on-any-other-server-in-node) in Node one line in the file that starts it. In any other language two lines in your Dockerfile, one in a Compose file that has a `command:` of its own, and none in your code. No function of yours is changed, and a `middleware.ts` or `proxy.ts` you have goes on working behind it. Besides that `package.json` and the lock file. Nothing secret is put into your code. If the package cannot be installed, your code is not touched at all | `--dry-run` shows every line of it |
| Do people's uploads still arrive? | Yes, up to the largest size your own code speaks of: 30 MB at the least and 100 at the most. On a website with a proxy file Next.js cuts off what is larger, and holds all of it in memory on its way, whoever sends it. On other servers nothing changes | One setting in your `next.config`, only where your code takes in what may be large: files, or whatever is sent to an API of yours |
| Can we take it out again? | One line takes out what it put in, also after a formatter has been over it. What you changed yourself stays, and is named to you. To switch it off at once, set `CANTIC_SITE_KEY=off` where your website runs | `npx @cantic/maze@latest remove` |
| What comes along with it? | No other packages, and no scripts that run when it is installed. Its code only changes when your package manager puts in another version. Only the list of signs to look for renews itself. It is signed, and [you can switch that off](#keeping-up) | `npm view @cantic/maze` |
| Does Google mind? | Search engines are known by the addresses they publish. They are never held, and never shown the maze. On Next.js the pages that are made when somebody asks for them carry a few hundred letters more that nobody sees, for them as for everybody. Your robots.txt tells crawlers to stay out of the maze | [`test/good.test.ts`](test/good.test.ts) |
| What will our security scan say? | Scanners that publish their addresses, such as Qualys, Tenable, Trustwave, Invicti, Intruder, Detectify and Rapid7, see your website as it is, holes and all, and no made-up file ends up in your report | Name your own scanner in `CANTIC_SCANNERS`, or on your page |
| What if a key gets out? | There is none in your code or in your settings to begin with: [your website is handed its key](#how-it-gets-its-key) and keeps it to itself. For a new one take the plugin out and put it in again. The link to your private page: save a passkey under Settings, make a new link there, and the old one opens nothing any more | Try both |
| What does it run on? | Next.js 14, 15 and 16, any server on Node 20 or newer, AWS Lambda behind `serverless-http` or `serverless-express`, Cloudflare Workers, WordPress from 5.8, and PHP 7.4 to 8.5. In front of a website in any other language as a container for Linux, on Intel and ARM: tried on websites in Ruby on Rails, Django, FastAPI, Flask, Tornado, Tomcat, ASP.NET, Go and Rust. It is made on macOS and tested on Linux as well. Next.js 13 from 13.1 on works as well, but with any middleware one upload of 12 MB holds up a whole website there for some two seconds: go to a newer one first if people send you files. On Windows nobody has tried it yet | [The tests](.github/workflows/test.yml) |
| Who is behind it? | [Cantic Ltd](https://cantic.ai), 66 Paul Street, London EC2A 4NA, company number 17165585, team@cantic.ai. Each version on npm is let out by a person with a second factor | [SECURITY.md](SECURITY.md) |

What it cannot do is [written down as well](#what-it-does-not-do).

## Who is never held

This is only worth having if it never shuts out the wrong visitor. So these are never held:

- **Google, Bing, Apple, DuckDuckGo, OpenAI and Perplexity**, by the network addresses they publish. They are never shown the maze either, so no fake is ever found by searching. A search engine that publishes none is treated like any program.
- **People**, whatever a program on their network does, even one that goes by the name of their very browser. Nor for what somebody else plants: a link in a message, a picture in a review, a page on another website. There is one case we cannot tell apart: a colleague with the very same browser at the very same network address as a person who hunts. As long as that person only tries addresses, the colleague's own sign-in speaks for them, and they notice nothing. Once that person has sent a trick, the colleague sees your website signed out for up to an hour.
- **Whoever opens a link that works once, or comes back from paying.** Nothing asks for that address before they do, and nothing is sent twice.
- **Services that call your website**, such as a payment webhook, for what somebody else at their address did.
- **Apps whose sign-in has run out**, or that ask for something you removed years ago. And whoever is held only for being refused a lot may still sign in, and is let go once that works. An app that goes on trying last year's password guesses nothing: only different ones count.
- **Your own server, partners and monitors** that your website answers as they expect. A partner's system goes on with its key where something else hunts from the same network address. A front end on a server of its own, which asks your API for whatever its visitors ask it for, goes on too, with a key or without one: what one of them tries is refused, and the others get what is there.
- **Scanners that look for holes with good intentions**, by the network addresses they publish, and your own if you name it in `CANTIC_SCANNERS`. They see your website as it is, and nothing of the maze.

Each of them is played out as a test in [`test/good.test.ts`](test/good.test.ts). If a good visitor of yours is ever held, that is a bug. Please add it there.

## How it gets its key

Your website and the maze service know each other by a key. Nobody has to carry it anywhere:

1. The installer writes a number into your code. It says which website this is, and is no secret: a public repository may have it.
2. Once your website is live it says so to the service, with that number.
3. The service then visits your website at the address you signed up, over https, and leaves a ticket that is good once and for a minute. It goes to no other address, whoever asks it to.
4. Your website shows that ticket and is given its key. It keeps it in memory, and on a server in Node or Next.js 16 for the next start as well, in a file that only the user it runs as can read.

Until it has its key there is no maze yet, and your private page hears of nobody. What hunts is shut out all the same, from the first request on: the plugin guards with a key that it makes up for itself. As a rule that is over within seconds of the first visitor. Where several copies of your website run on machines of their own it can take some minutes until the last of them has it: there you can set the key by hand, too.

So nobody gets your key who does not answer at your own address. It is how a certificate is had for a website. What your website does for it is in [`src/keys.ts`](src/keys.ts), with what the service does written at the top.

You can still set a key by hand, as `CANTIC_SITE_KEY` where your website runs, and it comes first. That is needed on platforms that start many copies of a website and stop them again (Vercel, Netlify, AWS Lambda, Cloudflare Workers), for a website without https, and where the service cannot reach your website.

## What leaves your website

| Whose request | What the maze service is told |
|---|---|
| An ordinary visitor's | Nothing |
| None: your website has just gone live, and has no key yet | Its number, which is no secret |
| One for an address of the maze's | The method, the address, the network address, the browser's name, the kind of answer it asked for |
| One from something that is held, by mistake too | The same, with the query. A token, a code or a mail address in it is taken out first, as far as the plugin knows it by its name or its look |
| One inside the maze, where nothing is real | The request as it was sent |
| One that gets people's details, or a key, without being signed in | Which address of yours that is, whether it was people's details or a key, and the first word of a tool's name, such as "curl". Not who asked, and nothing of what your website said |
| A server's of your own that asks on behalf of many visitors | A name for that server, which only your website can make. Nothing of the visitors |

No ordinary visitor is ever given a cookie. Cookies are never sent, and neither is a sign-in your visitors' browsers attach by themselves. Do not take our word for it. Set `CANTIC_LOG=1`, and everything the plugin sends is written into your own log first, word for word, but for your site key. The rules it keeps to are at the top of [`src/core.ts`](src/core.ts).

A page takes about 0.05 milliseconds longer on Node, 0.15 in front of a website in another language and 0.3 on Next.js: measured with a small shop on one computer, without the package and with it, one page after another. Nobody waits for the maze service. Only robots.txt, a request that shows a sign, and a tool that asks for data without being signed in may, for a second and a half at most, when your website was just started. If the service is slow, down or answers nonsense, your website carries on, and what hunts is shut out all the same.

Two things are held up for a moment, on your own machine. What somebody sends is looked at before your website is given it: that is over at once, unless it comes slowly, and then your website gets the first of it after half a second, or after three where the sender said how much is to come. And data that a tool gets which is not signed in is looked at before it goes out: an answer that comes in pieces, such as the words of a chat, begins a tenth of a second later. One of which there is nothing yet but its head, or the first bracket of a list, waits for its first word, and for a second at most. People in browsers wait only at an address that you shut, and at a list of people that is new.

Vercel does not show the plugin how your website answered, and neither does the older kind of proxy file, `middleware`. There a request whose answer may be news passes that file twice, and your own code still runs once. Played through in [`test/worth.test.ts`](test/worth.test.ts), that is 1 in 100 requests of an app with many users, 1 in 10 of a bot that reads every page there is, 1 in 6 of a back office where staff open one record after another, and next to none of an ordinary visitor's. What somebody who is held reads there may be asked for twice, but nothing at an address that is named like something to be done, such as `/api/jobs`. Besides, once somebody opens a great many pages, your website is asked now and then what a stranger gets there, behind their back.

## Settings

| Setting | What it does |
|---|---|
| `CANTIC_SITE_KEY` | Your website's key, where it [cannot get it by itself](#how-it-gets-its-key). Keep it on the server. `off` switches the plugin off |
| `CANTIC_HUNT=watch` | Recognise and list, but hold nobody: to see first what it would do |
| `CANTIC_HUNT=off` | Leave your website's own addresses alone altogether |
| `CANTIC_NEVER=/api/,/account` | Addresses that are never handed over, whatever happens |
| `CANTIC_SESSION_COOKIES=name` | Requests with this cookie are left out of it altogether. Anybody who knows the name can send it, so only use this if you have to |
| `CANTIC_SCANNERS=203.0.113.7,198.51.100.0/24` | Your own security scanner's network addresses. It sees your website as it is |
| `CANTIC_FOLLOW=off` | Only on Cloudflare: looks at the first 128 KB of what is sent, and no further. On the free plan a request may take 10 milliseconds of processor time. A photo of 3 MB takes the Worker about 10, a list of 500 KB about 9, and every page half of one |
| `CANTIC_SITE_URL=http://127.0.0.1:3000` | Where your Next.js server listens, where the plugin cannot find that out itself. On a host the plugin does not know, your website's own address |
| `CANTIC_LOG=1` | Write down everything that is sent to the maze service |
| `CANTIC_TRUST_PROXY=1` | How many servers of your own stand in front. Usually found out by itself. Until it is, nobody is held, and a trick is refused all the same |

On Express it is the first `app.use`, before anything that reads cookies or what was sent. The installer puts it there.

### Live connections on Next.js 13 and 14

If an app keeps a WebSocket open to your website and your code says nothing of it, write this into the `config` of your `middleware` file. It is asked about everything then but a request that says both words of a live connection:

```ts
export const config = {
    matcher: [
        { source: "/", missing: [{ type: "header", key: "upgrade" }] },
        { source: "/", missing: [{ type: "header", key: "connection", value: "(?:.*,)?[ \\t]*[Uu][Pp][Gg][Rr][Aa][Dd][Ee][ \\t]*(?:,.*)?" }] },
        { source: "/((?!_next/static|_next/image).*)", missing: [{ type: "header", key: "upgrade" }] },
        { source: "/((?!_next/static|_next/image).*)", missing: [{ type: "header", key: "connection", value: "(?:.*,)?[ \\t]*[Uu][Pp][Gg][Rr][Aa][Dd][Ee][ \\t]*(?:,.*)?" }] },
    ],
};
```

If you keep somebody out in a middleware of your own, name its addresses there once more, as they are and without `missing`. Next.js asks no other file: whoever says both words would go by yours, too. Where the installer writes this matcher it does that for you, and your website says in its log when your own addresses have changed since.

## On any other server in Node

With Koa, Hono, Fastify, Nest on Fastify or a server you wrote yourself, one line goes into the file that starts it, below what that loads:

```js
import("@cantic/maze/start").catch(console.error);
```

The plugin then stands in front of every web server that your program starts, and nothing is set in another way for it: that is the simplest for Fastify, too. It decides just what `app.use(mazeNode())` would, looks at no request twice and leaves WebSockets alone. Without the website's number in its `package.json`, and without a key, nothing is different, and where the package cannot be had your website starts without it. Some build tools leave it out of the piece they make, and that may be shipped alone.

The installer puts the line in by itself where it is certain which file that is. Where it is not, it shows you both ways. `remove` takes the line out again.

In SvelteKit the line goes into `src/hooks.server.ts`. In Nuxt make a file `server/plugins/maze.ts` of it, with `export default defineNitroPlugin(() => undefined);` below.

The other way is for a server that is nowhere in your code, such as Astro's, React Router's own, n8n, Directus, Node-RED or Verdaccio. There Node loads the plugin first:

```sh
node --import @cantic/maze/start server.js
```

**The package has to be in `node_modules` where this runs. Without it Node does not start your website**, and nothing in the plugin can help that. The installer writes this only into a script that starts such a program: that comes out of `node_modules` itself.

To have the plugin in front of one server alone, and not of all in the program, make that one with `mazeServer`:

```js
import { mazeServer } from "@cantic/maze/node";
```

| Your server | The line |
|---|---|
| Koa | `mazeServer(app.callback()).listen(3000)` in place of `app.listen(3000)` |
| Hono | `mazeServer(getRequestListener(app.fetch)).listen(3000)` in place of `serve(app)`, with `getRequestListener` from `@hono/node-server` |
| One you wrote yourself | `mazeServer(yourFunction).listen(3000)` in place of `createServer(yourFunction)` |
| Fastify | `Fastify({ serverFactory: mazeServer })`. Its timeouts, HTTPS and HTTP/2 stay as you set them. But name the address in `listen`: if you say none, Fastify answers at both addresses of "localhost", and with a server that somebody else made only at one |
| Nest on Express | `app.use(mazeNode())`, right after `NestFactory.create` |
| A Cloudflare Worker that is your website | `export default withMaze({ origin: (request, env, ctx) => app.fetch(request, env, ctx) })`, with `withMaze` from `@cantic/maze/cloudflare`. Give the Worker `compatibility_flags = ["nodejs_compat"]` too |

Do not register it in Fastify as a plugin: Fastify asks one of those only about addresses that are there. On Next.js its place is the proxy file, and `@cantic/maze/start` does nothing there.

## Ruby, Python, Java, Go, .NET and anything else

Here the plugin is a small server of its own. It stands in front of your website, passes every visitor on to it as they came, and every answer back. Nothing in your code changes.

**With a Dockerfile** the one line above does all of it. It adds one line and changes another, and `npx @cantic/maze@latest remove` puts both back to the letter:

```dockerfile
COPY --from=ghcr.io/vzdr/cantic-maze:0.11.0 /maze /maze
CMD ["/maze/cantic-maze", "cs_<your website's number>", "--", "gunicorn", "-b", "0.0.0.0:8000", "shop:app"]
```

It takes the port your website had, starts your website the way the container did, and gives it another port. So nothing around the container has to change. `/maze` brings everything it needs, and works in an image made from Debian, Alpine or nothing at all.

Before it changes anything the installer reads how your website is really started: its start script, `config/puma.rb`, `gunicorn.conf.py`, `application.yml`, and the `command:` in your Compose file, which it changes too. The script that comes with Rails still prepares the database, because it sees what it saw before. A queue worker, a migration or a console from the same image is started as it is, without us. And where the installer cannot be certain it changes nothing, says why, and tells you what to do by hand.

**Beside your website** it can stand as well, where it cannot go in: with Docker Compose as another service, in Kubernetes as a second container of the same pod. The installer prints the lines for the files it finds, with your number in them, and which line of nginx, Caddy or Traefik to change:

```yaml
maze:
  image: ghcr.io/vzdr/cantic-maze:0.11.0
  command: cs_<your website's number> web:8000
  ports:
    - "80:8080"
```

**On a server without containers** it prints the three commands that make it a service there, how to see that your website answers through it before anybody is sent there, and the line of your web server. It listens for that machine alone. For Heroku it prints the line of your Procfile.

No Node.js on your computer? Docker does as well:

```sh
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD:/site" -w /site ghcr.io/vzdr/cantic-maze yourwebsite.com
```

What you should know of it:

- Your website is asked what was asked, letter for letter, over as many connections as your visitors have, and what it says goes out as it said it: files, uploads, answers that come in pieces, WebSockets, trailers. We used Redmine, Gitea (with 30 MB pushed to it by git), Grafana, Jupyter, the samples that come with Tomcat and ASP.NET, and small websites on Django, FastAPI and Flask, once directly and once through it, and compared every answer. In several of them people write code and database commands all day, and nobody was held for that.
- **Your website comes before its guard.** A second process holds the port and starts the first again at once if it ever ends or hangs; whoever comes just then waits for a moment. If it ends three times within a minute, or cannot be started, everybody is passed on without being looked at for a minute, and longer if that goes on. Where Cantic Maze does not start on a machine at all, your website is started without it, the way it was before. So it is where nobody has said at which port it listens. Each time the log says so.
- While your website does not listen, nothing listens there either, so a load balancer or nginx sees what it would have seen without it. Whoever is underway while your website starts anew is kept waiting for up to two seconds, and not turned away.
- What strangers send is read by a process that goes by nobody's name, even where your container runs as root.
- As it starts it asks your website for `/` once, to see that it speaks HTTP and that the address does not lead back here. Behind it HTTPS, gRPC and anything else that is not HTTP/1.1 is passed on unseen, and the log tells you that nobody is guarded then: put it behind whatever ends HTTPS, and directly in front of your website.
- Your website now sees every visitor come from the machine that it runs on, by the address that this one has in its network, and never as `localhost`. Who they are stands in `X-Forwarded-For`. Have it go by that, as it would behind any proxy. Servers in Python do once `FORWARDED_ALLOW_IPS` allows it.
- A WebSocket goes through it like a page: whoever is shut out can only open one that your website gives any stranger. What is said over it nobody reads.

It uses some 40 MB of memory while little happens, and up to 170 MB while thousands of pages a second go through it. Where it is given no more than 128 MB, it goes on with less. On one processor core it passes on some 4,000 pages a second, and some 1,200 where each comes over a new connection, as from an nginx without `keepalive`.

## Keeping up

What to look for changes faster than anybody updates a package. So the signs are one file, [`rules.json`](rules.json), and newer ones arrive by themselves. They can only say what to look for. Each is signed with a key that no server of ours can use. Your website tries it out before it uses it, in small steps, and leaves it alone if it is slow or sees a hunt in what ordinary visitors do. Only a Cloudflare Worker goes by the signature alone, because it may take ten milliseconds for a request. A few websites get them first, and all of them after two days. Where somebody uses a new hole already, it is half an hour. `freshRules: false` switches that off.

The code itself is only ever changed by you: `npx @cantic/maze@latest update`, then put your website live. Your page tells you when there is a reason to. `npx @cantic/maze@latest remove` takes it all out again.

## If your website already has a middleware or proxy file

The installer puts the plugin in front of it. Yours moves to a file beside it, unchanged, and is asked for the same addresses as before. Where your code loads something from it, that path is changed too. By hand it is one line:

```ts
import { mazeFirst } from "@cantic/maze/next";

export default mazeFirst(yourMiddleware, (pathname) => pathname.startsWith("/dashboard"));
export const config = { matcher: ["/", "/((?!_next/static|_next/image).*)"] };
```

Yours runs once for each request, as before. One thing can change: a matcher that leaves out what Next.js loads ahead of time (`missing: next-router-prefetch`) can only be kept to where the file runs in Node on a server of your own. Elsewhere yours is asked about that as well.

It matters that every address goes by the plugin first, the ones behind a login most of all: whoever is caught can still use an address the plugin is never asked about. `npx @cantic/maze@latest check` names the ones it finds, and so does your page.

## What it does not do

- It mends nothing. If there is a hole in your website, close it.
- What adds up, such as addresses that are not there, or one wrong password after another, each copy of your website counts for itself. Where four of them run side by side it takes something that hunts so much longer to be held for that. A trick and a bait count at once, on all of them within a minute or so.
- It cannot make up for an old Next.js, WordPress or server. A hole in one of those can take a single request, and some of that never comes by the plugin. The installer tells you when npm knows of a critical one in your Next.js.
- What your website gives to everybody, it also gives to whoever looks like a person's browser. Whether that is meant only you can know: you are told, and one press shuts it.
- Where a server in front of your website keeps to itself who your visitors are, nobody can be held: every request with a trick in it is refused by itself, and that is all. Your page tells you, and in nginx it takes one line.
- What comes from your own machine or network is left alone once it is known what stands in front of your website, and nobody there is ever held: to see it at work, ask your website from outside. So where one server of yours asks another for what a visitor typed, put the plugin on the one that your visitors reach. That is needed where the first hands on what its visitors call themselves, but not their addresses: a scanner's name is then the whole front end's.
- We have not tried it on Vercel itself yet, only in the way that Next.js runs there. There it does not see what your website says to browsers, only what it says to tools. There you are told of an open door once the first tool asks for it. And a program that reads nothing but data may try as many names there as it likes that are not there: the plugin does not hear that they are not.
- Whether a sign-in is a real one only your website knows. At a door that is shut a person's browser that shows one is taken at its word until your website has turned that sign-in away somewhere, and a cookie that the plugin does not know by its name counts as one. A tool is not taken at its word.
- One request with nothing odd in it is one request: where your website forgets to ask whose order it is, a customer who asks for somebody else's by its number is given that one. A tool that goes on with a sign-in that was just made from there with a name and a password is stopped after ten, and after four where something hunted before. A person in a browser is not, because your staff do the same, and neither is a system with a key of its own. Whoever has a key or a token that your website takes may also ask for as many things as they like that are not there, or that your website tells them they may not have.
- A trick that stands in a whole sentence is not seen in a message, a title, a search or a field whose name says nothing. And a piece of a page that is meant to run in other people's browsers counts in a form that somebody fills in who is not signed in, and in what a program sends. It does not in data that your pages send by themselves, nor in fields where people put pages of theirs, such as "html", and the code of a film or a map from another website is none. Of a form that was compressed the first 512 KB are looked at, and behind Cloudflare one that was compressed with Brotli only where your Worker has `nodejs_compat`. In a cookie a trick is only seen where a program sends it. On Next.js what an API answers to something that was sent to it, such as GraphQL, is not looked at.
- What your website shows anyone by mistake it keeps back only where it recognises it: keys, backups, lists of mail addresses, records under names such as orders or customers, the usual errors. A page with nothing on it but names goes out.
- On a server in Node that speaks HTTP/2 itself, with nothing in front of it, what your website gives away is not looked at. Behind nginx, a load balancer or a host's own front it is.
- It does not see a WebSocket, but for one [in front of a website in another language](#ruby-python-java-go-net-and-anything-else). Whoever is held can still open one where your website has it.
- Next.js 13 and 14 end every live connection (WebSocket) that a middleware file is asked about, whatever is in it. Where your code speaks of such connections, the installer writes [a matcher that leaves them out](#live-connections-on-nextjs-13-and-14). Then a request that says it wants to become one goes by the plugin, too: at an address that a rewrite hands on to a server behind your website, whoever says so reaches that server unseen. Where a middleware of your own runs nobody does: nothing is left out there, and Next.js ends it as before. Your own pages answer nothing to it. Next.js 15 mends this.
- On Next.js a proxy cannot say how long an answer is, so a few answers to somebody held come in pieces where a stranger is told their length.
- Somebody who comes back from another address, under another name, and carries nothing over starts afresh. The next sign they show ends that.
- An AI agent can always suspect a decoy. Being shut out does not depend on whether it believes the maze.

## Is it a firewall?

No. A firewall looks at each request by itself, and refuses the ones that look like an attack. This remembers who showed that they hunt, and shuts them out of everything from then on. We played the same scenes against both, and [the results](RESULTS.md#beside-a-firewall) say what each of them does. Keep yours: the two go well together.

## Is it a honeypot?

The maze is one. The rest is not: a honeypot stands beside your website and waits to be found, and whoever finds it can still go on to the real thing. This stands inside your website, and whoever it catches cannot.

## What is open, and what is not

Everything that runs on your website is in this repository. The maze service is not: published, it would tell every attacker what to look for. That is why the plugin does not trust it. An address is only the maze's if it carries your website's own mark, is the name of a secrets file, or your website itself says it has nothing there. The service cannot add a sign to look for, set a cookie, send a visitor elsewhere, or run a script in your website's name.

## Working on it

```sh
npm install
npm test
npm run typecheck
```

Found a way around it, or a way to have the wrong visitor held? See [SECURITY.md](SECURITY.md).

## Licence

Apache-2.0. Copyright 2026 Cantic Ltd. You may use the code, change it and pass it on. The names Cantic and Cantic Maze are Cantic Ltd's, and do not come with it.
