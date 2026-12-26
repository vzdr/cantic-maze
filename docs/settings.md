# Settings

You don't need any of these to start. Set them where your site runs, like any other environment variable.

| Setting | What it does |
|---|---|
| `CANTIC_HUNT=watch` | Shows you who it would lock out, but locks out nobody |
| `CANTIC_HUNT=off` | Never locks anyone out. Only the bait is left |
| `CANTIC_SITE_KEY=off` | Switches the plugin off |
| `CANTIC_SITE_KEY=…` | Your site's key, if [your site can't get it by itself](how-it-works.md#6-how-your-site-gets-its-key). Keep it on the server |
| `CANTIC_NEVER=/api/,/account` | Addresses the plugin leaves alone, whatever happens |
| `CANTIC_SCANNERS=203.0.113.7,198.51.100.0/24` | The network addresses of your own security scanner. It sees your site as it really is |
| `CANTIC_TRUST_PROXY=1` | How many of your own servers stand in front of your site. The plugin usually finds this out itself. Until it knows, it refuses attacks but locks out nobody |
| `CANTIC_SITE_URL=http://127.0.0.1:3000` | Where your Next.js server listens, if the plugin can't find out |
| `CANTIC_LOG=1` | Writes everything that's sent to our service into your own log |
| `CANTIC_SESSION_COOKIES=name` | Skips every request with this cookie. Anyone who knows the name can use it to get past the plugin, so only set it if you have to |
| `CANTIC_FOLLOW=off` | Only for Cloudflare's free plan: checks the first 128 KB of what's sent and no more, to save processor time |
