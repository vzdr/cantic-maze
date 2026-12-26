# Python, Ruby, Java, Go, .NET and other languages

Here Cantic Maze is a small server that stands in front of your site. It passes every visitor on to your site, and every answer back. You don't change your code.

## With a Dockerfile

Run the same command in your website's folder:

```sh
npx @cantic/maze@latest yourwebsite.com
```

It adds one line to your Dockerfile and changes another:

```dockerfile
COPY --from=ghcr.io/vzdr/cantic-maze:0.13.0 /maze /maze
CMD ["/maze/cantic-maze", "cs_<your website's number>", "--", "gunicorn", "-b", "0.0.0.0:8000", "shop:app"]
```

Then deploy. Your container keeps its port, so nothing around it has to change.

The installer first reads how your site really starts: its start script, its settings files and your Compose file. Workers, migrations and consoles from the same image run as before. If it isn't sure about something, it changes nothing and tells you what to do.

`npx @cantic/maze@latest remove` puts everything back.

## With Docker Compose or Kubernetes

If it can't go inside your container, it can run next to it. The installer prints the exact lines for your files. For Compose they look like this:

```yaml
maze:
  image: ghcr.io/vzdr/cantic-maze:0.13.0
  command: cs_<your website's number> web:8000
  ports:
    - "80:8080"
```

In front of an app you didn't write, and [without our server](alone.md), use `cs_alone` in place of the number.

## On a server without Docker

The installer prints three commands that start it as a service, and the line to change in nginx, Caddy or Traefik. It also shows you how to check that your site answers through it, before you send anyone there.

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
