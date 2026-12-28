# Settings

You don't need any of these to start. Set them where your site runs, like any other environment variable.

| Setting | What it does |
|---|---|
| `CANTIC_HUNT=watch` | Shows you who it would lock out, but locks out nobody |
| `CANTIC_HUNT=off` | Never locks anyone out. Only the bait is left |
| `CANTIC_HUNT=on` | Locks out even before the plugin knows what you chose on your private page, for example if your site starts while our service is down. Without this, it [only watches until then](watch-first.md) |
| `CANTIC_SITE_KEY=off` | Switches the plugin off |
| `CANTIC_SITE_KEY=alone` | Only the lock. The plugin [never contacts us](alone.md) |
| `CANTIC_SITE_KEY=…` | Your site's key, if [your site can't get it by itself](how-it-works.md#6-how-your-site-gets-its-key). Keep it on the server |
| `CANTIC_SITE_KEY_2=…` to `_9` | More keys, for a Cloudflare Worker in front of [more websites than fit into one](cloudflare.md#one-worker-for-many-websites) |
| `CANTIC_NEVER=/api/,/account` | Addresses the plugin leaves alone, whatever happens. The maze stays out of them too |
| `CANTIC_TRIPWIRES=/old-admin/,/export.csv` | Addresses that nobody needs. Whoever asks for one is caught. [More](your-own-traps.md) |
| `CANTIC_SCANNERS=203.0.113.7,198.51.100.0/24` | The network addresses of your own security scanner. It sees your site as it really is |
| `CANTIC_TRUST_PROXY=1` | How many of your own servers stand in front of your site. With our server the plugin finds this out itself. [Without it](alone.md#say-what-stands-in-front) you say it. Until it's known, the plugin refuses attacks but locks out nobody |
| `CANTIC_SITE_URL=http://127.0.0.1:3000` | Where your Next.js server listens, if the plugin can't find out |
| `CANTIC_LOG=1` | Writes everything that's sent to our service into your own log |
| `CANTIC_SESSION_COOKIES=name` | Skips every request with this cookie. Anyone who knows the name can use it to get past the plugin, so only set it if you have to |
| `CANTIC_FOLLOW=off` | Only for Cloudflare's free plan: checks the first 128 KB of what's sent and no more, to save processor time |
