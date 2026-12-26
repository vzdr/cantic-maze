# In front of any website, with Cloudflare

If your website goes through Cloudflare, a Worker can stand in front of it. Your own code stays exactly as it is.

The Worker runs in your own Cloudflare account, and its code is this repository. Normal visitors never go through our server.

## Set it up

1. Make a Worker: `npm create cloudflare@latest`, and choose the simplest one.
2. In its folder, run `npx @cantic/maze@latest yourwebsite.com`. Keep the link to your private page that it prints.
3. Put this into the Worker's file, in place of everything that's there:

   ```js
   export { default } from "@cantic/maze/cloudflare";
   ```

4. Add this to its settings (`wrangler.jsonc`): `"compatibility_flags": ["nodejs_compat"]`
5. Deploy it: `npx wrangler deploy`
6. In Cloudflare's dashboard, open your website and then **Workers Routes**. Add the route `yourwebsite.com/*` with your Worker. Under **Request limit failure mode** choose **Fail open**.
7. Give it its key. Your private page shows the key as soon as the Worker is live. Then run `npx wrangler secret put CANTIC_SITE_KEY` and paste it.

Your private page says when it's connected.

We've tested this in Cloudflare's own engine on our computers, but not on a live Cloudflare account yet. If something is different there, [please tell us](https://github.com/vzdr/cantic-maze/issues).

## Read this if you're on Cloudflare's free plan

A Worker may answer 100,000 requests a day there. After that, Cloudflare shows your visitors an error page **for your whole website**, until midnight UTC.

- With **Fail open** they get your website instead, without the plugin. That isn't the default, so choose it.
- Add the route in the dashboard, not in `wrangler.jsonc`. Each deployment sets a route from that file back to showing the error.
- Or take Cloudflare's paid plan. It has no daily limit.

One request may also use 10 milliseconds of processor time on the free plan. A page takes about 0.15. The very first one after a Worker starts takes about 20, and Cloudflare allows that now and then. Large uploads can take more: `CANTIC_FOLLOW=off` as a variable of the Worker keeps those short.

## Why all of my website, and not only the addresses that get scanned?

Whoever is caught is locked out of what the Worker sees. If only `/.env` goes through it, an attacker gets a made-up file there, and the next request goes straight to your real site as if nothing had happened.

If you still only want the bait, add the maze's own folder to your routes as well. It's one folder, different on every website, and the made-up `/.env` points to it. Nobody is locked out then.

## What Cloudflare already does

Its firewall refuses single requests, and AI Labyrinth keeps AI crawlers busy. Both work well together with this.

Make sure that your server only takes visitors from Cloudflare. Otherwise somebody can go around the Worker, and around everything else you have there.
