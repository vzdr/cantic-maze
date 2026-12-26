# In front of any website, with Cloudflare

A Worker with one line of code. Your website itself stays exactly as it is.

1. Type your website's address in at [maze.cantic.ai](https://maze.cantic.ai). Your private page shows the key.
2. In a copy of this folder: `npm install`, then `npx wrangler deploy`
3. `npx wrangler secret put CANTIC_SITE_KEY`, and paste the key.
4. In Cloudflare's dashboard, open your website and then **Workers Routes**. Add the route `yourwebsite.com/*` with this Worker. Under **Request limit failure mode** choose **Fail open**.

Your private page says when it's connected. Read [this](../../docs/cloudflare.md#read-this-if-youre-on-cloudflares-free-plan) first if you're on Cloudflare's free plan.
