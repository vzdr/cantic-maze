# Settings

You don't need any of these to start. Set them where your site runs, like any other environment variable. [On a Linux server without Docker](any-language.md#on-a-server-without-docker) they have a file of their own.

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
| `CANTIC_DECOYS=/db.sql,/backup.zip` | Addresses your site doesn't use. They belong to the maze then: whoever asks is caught, and some get a made-up file. Not in WordPress and PHP. [More](your-own-traps.md#addresses-your-site-doesnt-use) |
| `CANTIC_LOGIN_COOKIE=session` | The cookie that says who's logged in. The plugin finds it by itself if people log in with a password. If they log in with Google, by a link or [around the plugin](cloudflare.md#if-some-addresses-go-around-the-plugin), name it here. Then whoever is caught stays logged out in any browser and on any network. Colleagues with the same browser can still log in with Google or by a link. Not in WordPress and PHP. [How to pick it](#which-cookie-says-whos-logged-in) |
| `CANTIC_START=wait` | For Cloudflare and other hosts that start many copies of your site. The first visitors of a new copy wait until it knows who's locked out, for a second and a half at most. Not in WordPress and PHP. [Why](cloudflare.md#the-first-visitors-of-a-new-copy) |
| `CANTIC_SCANNERS=203.0.113.7,198.51.100.0/24` | The network addresses of your own security scanner. It sees your site as it really is |
| `CANTIC_TRUST_PROXY=1` | How many of your own servers stand in front of your site. With our server the plugin finds this out itself. [Without it](alone.md#say-what-stands-in-front) you say it. Until it's known, the plugin refuses attacks but locks out nobody |
| `CANTIC_SITE_URL=http://127.0.0.1:3000` | Where your Next.js server listens, if the plugin can't find out |
| `CANTIC_LOG=1` | Writes everything that's sent to our service into your own log |
| `CANTIC_SESSION_COOKIES=name` | Not for logins: that's `CANTIC_LOGIN_COOKIE`. This one skips every request with this cookie. Anyone who knows the name can use it to get past the plugin, so only set it if you have to |
| `CANTIC_FOLLOW=off` | Only for Cloudflare's free plan: checks the first 128 KB of what's sent and no more, to save processor time |

**In PHP-FPM's own files, put a word in quotation marks:** `env[CANTIC_SITE_KEY] = "off"`. Without them PHP-FPM takes `off` for nothing at all, and doesn't start.

## Which cookie says who's logged in?

Log in to your site and look at its cookies in your browser. Delete one, and load the page again. The one that logs you out is it.

- **Write its exact name,** as your live site has it. Capitals count, and so does what stands before it, such as `__Secure-`.
- **It needs 20 letters or more in it.** Anything shorter could be guessed, so the plugin doesn't use it.
- **Two cookies?** Some sites have a second one that logs people in again. Name both: `CANTIC_LOGIN_COOKIE=session,remember_me`.
- **It has to be different for each login.** If many people have the same in it, as in a cookie for a test or a company, the plugin notices that after a while. Then it doesn't use it, and your log says so.

If someone's login is stolen and the thief attacks with it, that login stops working for both. The owner's browser forgets it, so they see your site logged out. They log in again and carry on, also with Google or by a link. If that ever fails, deleting your site's cookies helps.
