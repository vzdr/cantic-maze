# Python, Ruby, Java, Go, .NET and other languages

Here Cantic Maze is a small server that stands in front of your site. It passes every visitor on to your site, and every answer back. You don't change your code.

## With a Dockerfile

Run the same command in your website's folder:

```sh
npx @cantic/maze@latest yourwebsite.com
```

It adds one line to your Dockerfile and changes another:

```dockerfile
COPY --from=ghcr.io/vzdr/cantic-maze:0.17.0 /maze /maze
CMD ["/maze/cantic-maze", "cs_<your website's number>", "--", "gunicorn", "-b", "0.0.0.0:8000", "shop:app"]
```

Then deploy. Your container keeps its port, so nothing around it has to change.

The installer first reads how your site really starts: its start script, its settings files and your Compose file. Workers, migrations and consoles from the same image run as before. If it isn't sure about something, it changes nothing and tells you what to do.

`npx @cantic/maze@latest remove` puts everything back.

## With Docker Compose or Kubernetes

If it can't go inside your container, it can run next to it. The installer prints the exact lines for your files. For Compose they look like this:

```yaml
maze:
  image: ghcr.io/vzdr/cantic-maze:0.17.0
  command: cs_<your website's number> web:8000
  ports:
    - "80:8080"
```

In front of an app you didn't write, and [without our server](alone.md), use `cs_alone` in place of the number.

## On a server without Docker

Does your website run on a Linux server, behind nginx, Caddy or Apache? Then run this there, with your own address at the end:

```sh
curl -fsSL https://maze.cantic.ai/linux.sh | sh -s -- yourwebsite.com
```

It needs root. If you're signed in as somebody else, `sudo` asks for your password. You don't change your code, and you don't deploy anything. It goes like this:

1. It finds your website in the settings of your web server, and looks at how it answers.
2. It starts the plugin next to your website, as a service of its own.
3. It has your web server send that website's visitors through the plugin.
4. It looks at your website again. If a page answers differently, it puts everything back.

At the end you get the link to your private page. If the plugin ever stops, your web server sends visitors straight to your website.

- **Look first:** add `--dry-run` at the end. It shows each line it would change, and changes nothing.
- **Several websites on one server:** put all their addresses at the end.
- **Without our server:** put `alone` in front of your address. [What that means](alone.md)

Later you need one command:

```sh
/opt/cantic-maze/cantic-maze check      # is it working?
/opt/cantic-maze/cantic-maze update     # get the newest version
/opt/cantic-maze/cantic-maze remove     # take it out
```

`remove` puts your web server's settings back as they were, and takes the plugin away. Only the link to your private page stays on the server. On that page you can delete what we keep of your website.

An update and a removal give everything that's under way eight more seconds. A longer download stops then. So does a live connection, such as a chat.

**Do you deploy new versions at another port?** The plugin sees that in your web server's settings, and goes along by itself. Your visitors notice nothing. Does your deployment also write those settings? Then the plugin's lines may be gone from them. Put this at the end of it:

```sh
/opt/cantic-maze/cantic-maze update yourwebsite.com || true
```

It puts them back, and it needs root for that. With `|| true` your deployment goes on, whatever comes of it.

[Your own settings](settings.md) go into `/etc/cantic-maze/yourwebsite.com.env`, one on each line, such as `CANTIC_HUNT=watch`. Run `update` after you change them.

**What it needs**

- Ubuntu 20.04, Debian 10, Red Hat 8, or anything newer that starts its services with systemd
- An Intel, AMD or ARM processor with 64 bits
- 200 MB of free memory and 130 MB on the disk
- A web server that hands your website over by plain HTTP: with `proxy_pass` in nginx, `reverse_proxy` in Caddy 2.6 or newer, or `ProxyPass` in Apache

It brings its own copy of Node.js, which nothing else on your server uses. SELinux can stay on.

**What it leaves alone**

- PHP and WordPress. [They have a shorter way](php.md)
- A website that's only files. [Cloudflare can do it for you there](cloudflare.md)
- A website that your web server hands to several servers, or by FastCGI or uWSGI
- Apache, if it has a rule on who may open the app itself, such as `<Proxy "http://127.0.0.1:3000/">`. With the plugin in between, that rule might not count any more
- nginx, if the same lines also lead somewhere else, such as to a service that shows your pages to search engines
- A web server that runs in Docker itself. [Put it into your Compose file](#with-docker-compose-or-kubernetes)

It tells you if it meets one of these, and changes nothing.

**With Caddy,** one visitor may have to load a page again. Whenever Caddy reads new settings, it closes live connections, such as a chat. It can also drop one that was opened at that very moment. It reads them once when you put the plugin in, and once when you take it out.

### By hand

You have another web server, or another system? You need Node.js 20 or newer.

1. Get the plugin: `sudo npm install -g @cantic/maze`
2. Start it next to your website. This one is for a website that listens at port 3000:

   ```sh
   CANTIC_SITE_KEY=<your key> cantic-maze front 3000 --port 8080 --host 127.0.0.1
   ```

   Your key is on your private page, in the line to copy. It begins with `cd_`. Use whatever keeps your website running to keep this running too.
3. See that your website answers through it: `curl -I http://127.0.0.1:8080`
4. Only then change your web server's settings, so that it sends visitors to port 8080.

If you do it by hand, nothing goes around the plugin when it stops. To take it out, change your web server back first, and stop the plugin after that.

## On Heroku

The installer prints the line for your Procfile.

## No Node.js on your computer?

Use Docker instead:

```sh
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD:/site" -w /site ghcr.io/vzdr/cantic-maze yourwebsite.com
```

## Good to know

**Your site always comes first.** A second process watches the plugin and restarts it if it stops. If it stops three times in a minute, visitors go straight to your site for a while, without protection. If it can't start at all, your site starts without it. The log always says so.

**Visitors' addresses.** Your site now sees every request come from the plugin. The visitor's own address is in `X-Forwarded-For`, as with any proxy. For Python servers, set `FORWARDED_ALLOW_IPS`.

**HTTPS, gRPC and HTTP/2.** The plugin can only read plain HTTP. Put it behind whatever handles HTTPS for you, such as nginx or a load balancer. Anything else is passed on without protection, and the log says so.

**WebSockets** work. A locked-out visitor can only open one that your site gives to any stranger. The plugin doesn't read what's said over it.

**Restarts.** If your site restarts, visitors wait up to two seconds instead of getting an error.

**Memory and speed.** It uses about 40 MB of memory when it's quiet, and up to 170 MB under heavy load. It also works with only 128 MB. One processor core handles about 4,000 pages a second, or about 1,200 if every page needs a new connection.

**What we tried it with.** Ruby on Rails, Redmine, Django, FastAPI, Flask, Gitea, Grafana, Jupyter, Tomcat and ASP.NET. We opened each site directly and through the plugin, and compared the answers.
