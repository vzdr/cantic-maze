# In front of any website, with Cloudflare

If your website goes through Cloudflare, a Worker can stand in front of it. Your own code stays exactly as it is.

The Worker runs in your own Cloudflare account, and its code is this repository. Normal visitors never go through our server.

## Set it up

[examples/cloudflare](../examples/cloudflare) is a Worker with all of this in it. Or make one yourself:

1. Make a Worker: `npm create cloudflare@latest`, and choose the simplest one.
2. In its folder, run `npx @cantic/maze@latest yourwebsite.com`. Keep the key and the link to your private page that it prints.
3. Put this into the Worker's file, in place of everything that's there:

   ```js
   export { default } from "@cantic/maze/cloudflare";
   ```

4. Add this to its settings (`wrangler.jsonc`): `"compatibility_flags": ["nodejs_compat"]`
5. Deploy it: `npx wrangler deploy`
6. Give it its key: `npx wrangler secret put CANTIC_SITE_KEY`, and paste it.
7. In Cloudflare's dashboard, open your website and then **Workers Routes**. Add the route `yourwebsite.com/*` with your Worker. Under **Request limit failure mode** choose **Fail open**.

Your private page says when it's connected.

We've tested this in Cloudflare's own engine on our computers, but not on a live Cloudflare account yet. If something is different there, [please tell us](https://github.com/vzdr/cantic-maze/issues).

Your pages go out exactly as they are. Only `robots.txt` gets a few lines more, with bait in them.

**Without our server:** in step 2 run `npx @cantic/maze@latest alone`. It prints what to paste in step 6. [What's different then](alone.md)

## Read this if you're on Cloudflare's free plan

A Worker may answer 100,000 requests a day there. After that, Cloudflare shows your visitors an error page **for your whole website**, until midnight UTC.

- With **Fail open** they get your website instead, without the plugin. That isn't the default, so choose it.
- Add the route in the dashboard, not in `wrangler.jsonc`. Each deployment sets a route from that file back to showing the error.
- Or take Cloudflare's paid plan. It has no daily limit.

One request may also use 10 milliseconds of processor time on the free plan. A page takes about 0.15. The very first one after a Worker starts takes about 20, and Cloudflare allows that now and then. Large uploads can take more: `CANTIC_FOLLOW=off` as a variable of the Worker keeps those short.

## Why all of my website, and not only the addresses that get scanned?

Whoever is caught is locked out of what the Worker sees. If only `/.env` goes through it, an attacker gets a made-up file there, and the next request goes straight to your real site as if nothing had happened.

If you still only want the bait, add the maze's own folder to your routes as well. It's one folder, different on every website, and the made-up `/.env` points to it. Nobody is locked out then.

## One Worker for many websites

Give all addresses in step 2:

```sh
npx @cantic/maze@latest www.yoursite.com app.yoursite.com test.yoursite.com
```

Each website gets its own key and its own private page. The installer prints one line with all the keys, for the one secret `CANTIC_SITE_KEY`:

```
www.yoursite.com=cd_...,app.yoursite.com=cd_...,test.yoursite.com=cd_...
```

Then give each website its route to the same Worker.

- **One more website later?** Run the same line with its address added. The others keep their keys.
- **Leave one alone for now?** Write `test.yoursite.com=off` in that line.
- **See all of them at once:** `npx @cantic/maze@latest open` opens every private page. From then on **All websites** shows them in one list. There you can also have Slack, Teams or [your own system](your-own-system.md) tell you about all of them at once.

A website that isn't in the line is passed on as it is, and the Worker's log says so.

## If one of your folders goes somewhere else

That's fine. When our server makes your maze, it first looks where the Worker is asked, and stays out of all other folders. You can also name folders to stay out of, as a variable of the Worker: `CANTIC_NEVER=/shop/,/saml/`.

Did you change your routes later? Press "Check the maze" on your private page. If the maze's folder is taken by now, it moves.

## If you have firewall rules

Our server visits your website to make the maze and to check it. It only comes from the addresses at [maze.cantic.ai/ips.txt](https://maze.cantic.ai/ips.txt). If your rules stop it, add one with the action **Skip**:

```
(ip.src eq 135.232.199.140 and http.user_agent in {"site-setup-check/1.0" "CanticMaze-Check/1.0 (sent by this website's owner)"})
```

Let everybody else through to `/.env`, `/.git/config` and the maze's folder as well. Attackers find bait there and nothing of yours. If the firewall stops them first, they never reach it.

## If your own Worker takes things off a request first

The plugin reads each request inside your Worker, and sends us [nothing about a normal visitor](privacy.md). So you don't have to hide anything from it.

If you do, leave requests for the maze's folder whole. Without what comes after the `?`, page 2 of every list in there is page 1 again, and an attacker notices. The folder can move, but eight characters in it always stay the same. Go by those.

## What Cloudflare already does

Its firewall refuses single requests, and AI Labyrinth keeps AI crawlers busy. Both work well together with this.

Make sure that your server only takes visitors from Cloudflare. Otherwise somebody can go around the Worker, and around everything else you have there.
