# Your own traps

You know your website better than we do. Maybe there's an admin page that you moved long ago. Maybe your own code already spots bots, and blocking their addresses one by one gets you nowhere.

Tell the plugin, and it does the rest. Whoever is caught is logged out from then on, and nobody tells them.

## Addresses that nobody needs

```
CANTIC_TRIPWIRES=/old-admin/,/export.csv
```

Whoever asks for one of these is caught. `/old-admin/`, with a slash at the end, stands for everything in it. `/export.csv` is that one address.

- **A program** is locked out at the first one, for a day.
- **Someone in a browser** is locked out after three different things within ten minutes. A link in an email may have led them there. And if you put a wrong address on your list, no customer is locked out for it.
- **Search engines** and [your own scanner](settings.md) aren't caught.

Pick addresses that nothing on your website leads to. If you put one into your `robots.txt` as well, tools that read it will find it.

## What they see then

- **At the trap:** what your website says there to someone who isn't logged in. Usually that's "not found", or an empty answer.
- **On your real pages:** your website, logged out.
- **At the usual bait,** such as `/.env` or `/.git/config`: a made-up file. That's where the maze begins.

So a trap doesn't lead into the maze by itself. In a Cloudflare Worker you can have it do that. Whoever walks into the trap gets the made-up settings file right there, and that file leads on:

```js
import { withMaze } from "@cantic/maze/cloudflare";

const maze = withMaze();

export default {
    async fetch(request, env, ctx) {
        // Here they are caught.
        const answer = await maze.fetch(request, env, ctx);
        if (!new URL(request.url).pathname.startsWith("/old-admin/")) {
            return answer;
        }
        // And this is what they get: the same as at /.env.
        return maze.fetch(new Request(new URL("/.env", request.url), { headers: request.headers }), env, ctx);
    },
};
```

Only do that at an address that no customer ever opens. And don't send anyone to the maze's folder by its name. That name is different on every website, and it can change.

## Your own code knows better

Give the plugin a function. When it says `true`, that visitor is locked out from this very request on. In a browser too: that takes only your word.

**Don't use it for addresses.** In a browser one visit is enough here, and someone may only have clicked an old link in an email. Everyone with the same browser at the same network address is locked out with them for an hour, unless the plugin saw them log in. In an office that can be everyone. Put addresses into `CANTIC_TRIPWIRES`: there it takes three different ones.

In a Cloudflare Worker:

```js
import { withMaze } from "@cantic/maze/cloudflare";

export default withMaze({
    isAttacker: (request) => request.headers.get("x-bot-score") === "high" || request.cf?.asn === 64500,
});
```

With Express: `app.use(mazeNode({ isAttacker }))`, with `mazeNode` from `@cantic/maze/node`. In Next.js: `mazeFirst(yourMiddleware, undefined, { isAttacker })`.

The function is shown `method`, `url`, `headers`, `ip`, and at Cloudflare `cf`. It isn't shown what was sent with a request: that's for your website to read. It's asked about everybody who isn't locked out yet, and they wait for it, so keep it quick. After a second the plugin goes on without an answer.

Somebody whose browser another website made ask for something is never locked out for it.

In PHP, in `config.php` beside the plugin:

```php
<?php return [
    'tripwires' => ['/old-admin/', '/export.csv'],
    'isAttacker' => function () { return ($_SERVER['HTTP_X_BOT_SCORE'] ?? '') === 'high'; },
];
```

In WordPress, in `wp-config.php`: `define('CANTIC_TRIPWIRES', '/old-admin/,/export.csv');`

Your own code goes into a file in `wp-content/mu-plugins`. It's asked before other plugins are loaded:

```php
<?php add_filter('cantic_maze_is_attacker', function () { return ($_SERVER['HTTP_X_BOT_SCORE'] ?? '') === 'high'; });
```

## See who it would catch first

Set `CANTIC_HUNT=watch`. Your private page then lists who went to your traps, and nobody is locked out. [Watch first, then lock](watch-first.md)
