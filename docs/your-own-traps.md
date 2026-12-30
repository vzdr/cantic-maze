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

## Addresses your site doesn't use

```
CANTIC_DECOYS=/db.sql,/backup.zip,/old-admin/
```

These belong to the maze then. Whoever asks for one is caught, like at a trap. But two things are different:

- **There can be a made-up file.** The first database dump on your list gets one. So do the first key file, the first config file, the first log and the first admin page. The rest stay empty, because a site full of leaks looks like a trap. The admin page is only for programs. A browser never gets it, so nobody on your team types a real password into it.
- **Our server doesn't ask your site about them.** For all other bait it first looks whether your site has something there. A firewall that stops our server would keep the bait away.

Only name addresses that your site will never use. Each one stands for itself: `/old-admin/` isn't `/old-admin/users`. There can be a hundred of them.

**Did you name one that your site does use?** Someone who's logged in gets your site's own answer. If your site has nothing there, that's what they see, and they stay logged in. For everyone else the plugin looks once, from the inside. If your site has a page there, it stays yours, and your log says so. It can't tell on a site that has a page for every address, or sends every stranger to the login. Names that every browser asks for by itself, such as `/favicon.ico`, are left out. So one list can go to many websites, even if one of them does use such an address.

**Does a page of your site look for one by itself?** Some apps ask for `/config.json` on every visit and do without it. Such a page gets your site's own answer, and nobody is caught for that. Your log says so once. Take that address off the list then: a script or an app that asks for it is still locked out. If none of your pages asks for it, that was a scanner that copies a browser. For names that no page loads, such as `/db.sql`, we don't believe it.

On your private page, **Fakes** shows them as yours. The first list counts at once. If you change it later, that takes about ten minutes, because old copies of your site may still answer for a while. If you take the setting out, it takes a day.

This works on Node, Next.js and Cloudflare, and in front of any other language. In WordPress and PHP, add your own fakes on the private page.

## What they see then

- **At a trap:** what your website says there to someone who isn't logged in. Usually that's "not found", or an empty answer.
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

**If another website sent them there,** `true` isn't enough. Anyone can put your trap's address into a picture or a link on some page. Everyone who opens that would be locked out.

A link that someone opens in Outlook, WhatsApp or another app does count, because their browser doesn't say where it came from. So don't say `true` for an address that could end up in a message.

Is it an address that nobody finds by accident? Then return `"always"`, and it counts wherever they came from:

```js
export default withMaze({
    isAttacker: (request) => (new URL(request.url).pathname === "/status-a91f07c3" ? "always" : false),
});
```

Whoever learns that address can have others locked out with it. So pick one that nobody can guess, and mention it nowhere but in your bait.

**Do people log in on your site?** Then say `"always"` only for those who haven't. With this, a link or a picture on some other page locks out nobody who's logged in:

```js
export default withMaze({
    isAttacker: (request) => {
        if (new URL(request.url).pathname !== "/status-a91f07c3") {
            return false;
        }
        // Put the name of your own login cookie here.
        const isLoggedIn = /(?:^|; )session=./.test(request.headers.get("cookie") ?? "");
        return isLoggedIn ? true : "always";
    },
});
```

In PHP, in `config.php` beside the plugin:

```php
<?php return [
    'tripwires' => ['/old-admin/', '/export.csv'],
    'isAttacker' => function () { return ($_SERVER['HTTP_X_BOT_SCORE'] ?? '') === 'high'; },
];
```

Here, too, it can return `'always'`.

In WordPress, in `wp-config.php`: `define('CANTIC_TRIPWIRES', '/old-admin/,/export.csv');`

Your own code goes into a file in `wp-content/mu-plugins`. It's asked before other plugins are loaded:

```php
<?php add_filter('cantic_maze_is_attacker', function () { return ($_SERVER['HTTP_X_BOT_SCORE'] ?? '') === 'high'; });
```

## See who it would catch first

Set `CANTIC_HUNT=watch`. Your private page then lists who went to your traps, and nobody is locked out. [Watch first, then lock](watch-first.md)
