# Other Node servers, and sites with their own middleware

For Next.js and Express the installer does everything. This page is for the rest.

## Koa, Hono, Fastify, Nest or your own server

Add one line to the file that starts your server, below its imports:

```js
import("@cantic/maze/start").catch(console.error);
```

The plugin then stands in front of every web server your program starts. If the installer knows which file that is, it adds the line for you.

- **SvelteKit:** put the line in `src/hooks.server.ts`.
- **Nuxt:** make a file `server/plugins/maze.ts` with the line, and `export default defineNitroPlugin(() => undefined);` below it.

If the package is missing, your site starts without it.

## A server that isn't in your code

Astro, React Router's own server, n8n, Directus, Node-RED and Verdaccio start themselves. Let Node load the plugin first:

```sh
node --import @cantic/maze/start server.js
```

**Careful:** here the package must be installed where this runs. Without it, Node won't start your site.

## Only one server in your program

Wrap that one:

```js
import { mazeServer } from "@cantic/maze/node";
```

| Your server | What to write |
|---|---|
| Koa | `mazeServer(app.callback()).listen(3000)` instead of `app.listen(3000)` |
| Hono | `mazeServer(getRequestListener(app.fetch)).listen(3000)` instead of `serve(app)`. `getRequestListener` comes from `@hono/node-server` |
| Your own | `mazeServer(yourFunction).listen(3000)` instead of `createServer(yourFunction)` |
| Fastify | `Fastify({ serverFactory: mazeServer })`, and name the address in `listen`. Don't register it as a Fastify plugin: those only see addresses that exist |
| Nest on Express | `app.use(mazeNode())`, right after `NestFactory.create` |
| A Cloudflare Worker that is your site | `export default withMaze({ origin: (request, env, ctx) => app.fetch(request, env, ctx) })`, with `withMaze` from `@cantic/maze/cloudflare`. Give the Worker `compatibility_flags = ["nodejs_compat"]` |

On Express the plugin must be the first `app.use`. The installer puts it there.

## Next.js with your own middleware or proxy file

The installer puts the plugin in front of yours. Your file moves next to it, unchanged, and still runs once per request.

By hand:

```ts
import { mazeFirst } from "@cantic/maze/next";

export default mazeFirst(yourMiddleware, (pathname) => pathname.startsWith("/dashboard"));
export const config = { matcher: ["/", "/((?!_next/static|_next/image).*)"] };
```

The plugin has to see every address first, above all the ones behind a login. An attacker can still use an address it never sees. `npx @cantic/maze@latest check` lists those addresses, and so does your page.

If your matcher leaves out what Next.js loads ahead of time (`missing: next-router-prefetch`), that only keeps working on your own Node server. Elsewhere your file is asked about those requests too.

## Live connections on Next.js 13 and 14

These versions close every WebSocket that passes a middleware file. Next.js 15 fixed that.

If your app keeps a WebSocket open to your site, put this in the `config` of your `middleware` file. The installer does it for you when it finds WebSockets in your code.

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

If your own middleware keeps people out of some addresses, add those addresses here once more, without `missing`. Otherwise someone could get around it.
