# In front of any website, with Cloudflare

If your website goes through Cloudflare, a Worker can stand in front of it. Your own code stays exactly as it is.

The Worker runs in your own Cloudflare account, and its code is this repository. Normal visitors never go through our server.

## Set it up

1. Add your website on [maze.cantic.ai](https://maze.cantic.ai).
2. Press **Connect Cloudflare**, and follow what it says there.

We do the rest: we make the Worker, give it its key, and put it in front of your website. It takes about a minute, and your private page shows each step.

**What you allow us.** Cloudflare has no permission for one Worker alone. So it asks you about all the Workers in your account. If Cloudflare turns our server away at your website, it asks about your firewall rules too. We use that once, for this one website, and then give it back. We never write it down.

**What we change.** One Worker is added, its name begins with `cantic-maze-`, and one route. If Cloudflare takes our server for a bot, we add one rule that lets its address in. Nothing you had is changed. If another Worker already stands in front of your website, we leave everything as it is and tell you. We open your website before and after. If it doesn't answer as it did, we take it all out again at once. If that happens with an update, you get the version back that you had.

**To take it out,** open **Settings** on your private page and press **Take it out**. Our rule goes with it.

## Do it yourself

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

It runs in front of live websites today. If something is different on your account, [please tell us](https://github.com/vzdr/cantic-maze/issues).

Your pages go out exactly as they are. Only `robots.txt` gets a few lines more, with bait in them.

**Without our server:** in step 2 run `npx @cantic/maze@latest alone`. It prints what to paste in step 6. [What's different then](alone.md)

## Read this if you're on Cloudflare's free plan

A Worker may answer 100,000 requests a day there. After that, Cloudflare shows your visitors an error page **for your whole website**, until midnight UTC.

- With **Fail open** they get your website instead, without the plugin. **Connect Cloudflare** sets that for you. If you add the route yourself, choose it, because it isn't the default.
- Add the route in the dashboard, not in `wrangler.jsonc`. Each deployment sets a route from that file back to showing the error.
- Or take Cloudflare's paid plan. It has no daily limit.

One request may also use 10 milliseconds of processor time on the free plan. A page takes about 0.15. The very first one after a Worker starts takes about 20, and Cloudflare allows that now and then. Large uploads can take more: `CANTIC_FOLLOW=off` as a variable of the Worker keeps those short.

## The first visitors of a new copy

Cloudflare starts copies of your Worker all over the world, and stops them again. A new copy doesn't know yet who's locked out. It asks our server, and lets everyone through until the answer is there. That's a fraction of a second. But a locked-out attacker who comes by just then sees your real site.

If you don't want that, set `CANTIC_START=wait` as a variable of the Worker. Then the first visitors of a new copy wait for the answer. They all wait for the same one, and nobody waits after that. If our server doesn't answer within a second and a half, everyone goes through. Whatever comes from inside, such as a health check, doesn't wait.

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

- **One more website later?** Run the installer with its address, in the same folder on the same computer. You get the line anew, with all keys in it. The others keep theirs.
- **One less?** Run `npx @cantic/maze@latest remove test.yoursite.com` in that folder. You get the line without it. The website keeps its key and its page.
- **Does one of them have more names?** `yoursite.com` and `www.yoursite.com` are the same website in that line. Add any other name yourself, with the same key: `yoursite.co.uk=cd_...`. The installer doesn't know that name, so add it again whenever you get a new line.
- **Does one of them get a new name?** Open its page, and press **Use** with the new name there. Then run the line once more, with the new name in it: the Worker goes by the names.
- **Did you move or rename the Worker's folder?** Run the installer there with the address of one of its websites. The others come along.
- **Leave one alone for now?** Write `test.yoursite.com=off` in that line.
- **More than about fifty?** Cloudflare takes 5 KB in one secret. So the installer makes more lines of it, for `CANTIC_SITE_KEY`, `CANTIC_SITE_KEY_2` and so on.
- **One private link for all of them:** the installer gives you that, too. A website you add to the same line later joins it. Messages about all of them can go to one place. [How it works](many-websites.md)

A website that isn't in the line is passed on as it is, and the Worker's log says so.

## If one of your folders goes somewhere else

That's fine. When our server makes your maze, it first looks where the Worker is asked, and stays out of all other folders. You can also name folders to stay out of, as a variable of the Worker: `CANTIC_NEVER=/shop/,/saml/`.

Did you change your routes later? Press "Check the maze" on your private page. If the maze's folder is taken by now, it moves.

## If you have firewall rules

Our server visits your website to make the maze and to check it. It only comes from the addresses at [maze.cantic.ai/ips.txt](https://maze.cantic.ai/ips.txt). If your rules stop it, add one with the action **Skip**:

```
(ip.src eq 135.232.199.140 and http.user_agent in {"site-setup-check/1.0" "CanticMaze-Check/1.0 (sent by this website's owner)"})
```

**Is Bot Fight Mode on?** It takes our server for a bot, and a rule with **Skip** [doesn't help](https://developers.cloudflare.com/bots/get-started/bot-fight-mode/). Your private page has a button for that: **Let our server in**. It adds one IP access rule for our address and does nothing else. It works however you put the plugin in. You can make that rule yourself [with Cloudflare's API](https://developers.cloudflare.com/waf/tools/ip-access-rules/create/). Their dashboard shows such rules only to people who already have one.

Let everybody else through to `/.env`, `/.git/config` and the maze's folder as well. Attackers find bait there and nothing of yours. If the firewall stops them first, they never reach it.

**Changed your rules later?** What the firewall had stopped isn't in the maze yet. We look again by ourselves, but that can take a day. To have it done at once, press **Check the maze** on your private page. Or run this, by hand or after each deployment:

```sh
npx @cantic/maze@latest check --key "$CANTIC_SITE_KEY"
```

It takes one key, or the whole line with the keys of all your websites. If one of them isn't fine, or has no key in that line, it ends with an error. Do you have a second line? Give it both: `--key "$CANTIC_SITE_KEY,$CANTIC_SITE_KEY_2"`. You can check as often as you like: each time we ask your site for two of the missing addresses. If it lets those through, we ask for the rest at once. If it doesn't, we ask again after a few minutes at the earliest.

**Do you know which addresses your site doesn't use?** Name them in [`CANTIC_DECOYS`](your-own-traps.md#addresses-your-site-doesnt-use). Then our server doesn't have to ask.

## If you write your own code around the plugin

Four things decide whether it works:

```js
import { withMaze } from "@cantic/maze/cloudflare";

// 1. Make it once, up here. Made inside fetch(), it has forgotten everybody by the next request, and locks nobody out.
const maze = withMaze();

export default {
    async fetch(request, env, ctx) {
        // Your own code can go here.

        // 2. Pass on all three. Without ctx the plugin can't finish its work once the answer is out.
        // 3. Give back what it answers, also for /.env. Your own website would only say "not found" there.
        return maze.fetch(request, env, ctx);
    },
};
```

4. Do you give it a time limit? Its first request after a start takes longer, because it has to ask our server first. Give it two seconds.

Then press "Check the maze" on your private page. It tells you if the plugin starts anew all the time, or if its answers get lost.

## If some addresses go around the plugin

Some companies let nothing else see their sign-in, SAML for example. Then send it past the plugin. But someone who is locked out can still use it there. So have your Worker ask first:

```js
import { withMaze } from "@cantic/maze/cloudflare";

const maze = withMaze();

export default {
    async fetch(request, env, ctx) {
        if (new URL(request.url).pathname.startsWith("/saml/")) {
            // Someone who is locked out stops here. Everyone else goes straight to your website.
            if (await maze.isHeld(request, env, ctx)) {
                return new Response(null, { status: 404 });
            }
            return fetch(request);
        }
        return maze.fetch(request, env, ctx);
    },
};
```

`isHeld` answers with `true` or `false`. It only looks up what the plugin knows already:

- It doesn't check the request, and doesn't count it. Nobody is locked out because you asked.
- Nothing about the request leaves your Worker.
- It knows when a lock runs out, and when you let someone go on your private page.
- Someone who was caught at one copy of your Worker is known at all the others within a minute.
- If anything goes wrong, it says `false`. So your sign-in keeps working.

**One exception:** someone in a browser may only be locked out for wrong passwords or missing pages, or because somebody else misused their login. For them it says `false`, because signing in is how they get back.

Give it the request as it came. Now and then a visitor there waits for the plugin's newest list from our server. That takes a moment, and never more than a second and a half.

Your private page may still say that the plugin isn't asked at `/saml`. That's true, and nothing to fix.

## If your own Worker takes things off a request first

The plugin reads each request inside your Worker, and sends us [nothing about a normal visitor](privacy.md). So you don't have to hide anything from it.

**If you take the login cookie off, everyone looks logged out to the plugin.** It's stricter with strangers, and that hits your own people:

- **One strange link can log someone out.** So can a strange picture in a post, without a click. The plugin answers such a request with what your site shows a stranger, and many sites hand every stranger a new login cookie with that. It takes the place of theirs.
- **Colleagues look like one person.** In an office where everyone has the same browser, only the login tells them apart. If one of them is caught, all of them are out for an hour, and logging in again doesn't help until it's over. It's the same if people log in at an address that goes around the plugin.
- **Staff can lock themselves out.** Five addresses such as `/api/admin/users` within ten minutes are enough, if your site has no other cookie.
- **Some texts don't arrive.** What people type into a course about SQL or Linux can look like an attack.
- **Whoever is caught is back in with another browser,** because nothing tells the plugin that it's the same login.

**Put a code in its place, and that's over.** It has to be different for each login, and nobody can turn it back into the login. Your website still has to get the real one, so put it back on the way there. And tell the plugin which cookie it is, with `CANTIC_LOGIN_COOKIE=session`.

**Does your website make that code itself, in a cookie of its own?** Then a login may only work together with its code. Otherwise whoever stole it leaves the code out, and is back in. On the day you switch that on, everybody has to log in once more, because they have no code yet. And every new login gets a new code, even if the browser still has an old one. That's how the login's real owner gets back in.

Open your site in a private window first, and look at that cookie. If there's something in it already, that's what goes into `NOBODY`.

```js
import { withMaze } from "@cantic/maze/cloudflare";

const SALT = "any long text of your own";
/** What your website has in that cookie for everybody who isn't logged in, if it has anything. */
const NOBODY = "";
/** The logins behind the codes, as long as this copy of the Worker runs. */
const logins = new Map();

const maze = withMaze({
    // On the way to your website the real login goes back in.
    origin: (request) => {
        const cookie = request.headers.get("cookie");
        if (cookie === null) {
            return fetch(request);
        }
        const real = (code) => (code === "nobody" ? NOBODY : (logins.get(code) ?? code));
        const headers = new Headers(request.headers);
        headers.set("cookie", cookie.replace(/(^|; )session=([^;]*)/g, (all, before, code) => `${before}session=${real(code)}`));
        return fetch(new Request(request, { headers }));
    },
});

/** A code for a login. Everybody who isn't logged in has the same one. */
async function withCode(cookie) {
    const [, login = ""] = /^session=(.*)$/.exec(cookie) ?? [];
    if (login === "") {
        return cookie;
    }
    if (login === NOBODY) {
        return "session=nobody";
    }
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SALT + login));
    const code = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    logins.set(code, login);
    if (logins.size > 10000) {
        logins.delete(logins.keys().next().value);
    }
    return `session=${code}`;
}

export default {
    async fetch(request, env, ctx) {
        const cookies = request.headers.get("cookie");
        if (cookies === null) {
            return maze.fetch(request, env, ctx);
        }
        const headers = new Headers(request.headers);
        headers.set("cookie", (await Promise.all(cookies.split(/;\s*/).map(withCode))).join("; "));
        return maze.fetch(new Request(request, { headers }), env, ctx);
    },
};
```

Whoever is caught stays logged out then, in any browser and on any network. Colleagues with the same browser stay logged in.

**Does your Worker call `createMaze` itself?** Then set `kind: "cloudflare"` and `answers: true`, and call `answered()` after each answer of your site, as our own Worker does. Without them the plugin can't tell colleagues apart, code or no code. Three more things matter there:

- **Tell it where your site sends people, too.** Many sites answer a wrong password by sending you back to the form. If the plugin only hears the status, it doesn't notice a program that tries one password after another. None of this leaves your Worker:

  ```js
  await maze.answered(copy, context, answer.status, [], false, answer.headers.get("content-type") ?? "", answer.headers.get("location") ?? "", () => [...answer.headers]);
  ```

- **The last part of that line gives it your headers.** From them the plugin learns what your site says with every answer, and its fakes say the same. Without it they lack that, and a careful attacker can tell. It keeps no cookies.

- **Pass on what `handle()` returns as it is.** There can be a cookie of ours in it. By that, a browser that's locked out is known again on another network. If you want no `Set-Cookie` of your site's in there, take it off in `outside`. That's where your site is asked what it shows a stranger.

**Copy a request with `new Request(request.clone(), { headers })`.** If you read all of it first, with `arrayBuffer()`, a large upload takes several times its size in memory. A Worker has little of that.

Let the plugin's own cookie through as well. It has a different name on every website, so take off the cookies you know, and not all but a few.

If you take anything else off, leave requests for the maze's folder whole. Without what comes after the `?`, page 2 of every list in there is page 1 again, and an attacker notices. The folder can move, but eight characters in it always stay the same. Go by those.

## Take it out again

If we put it in, press **Take it out** on your private page, under **Settings**. If you did it yourself:

1. In Cloudflare's dashboard, open your website and then **Workers Routes**. Delete the route. From that moment everything is as it was before.
2. Delete the Worker: `npx wrangler delete`, in its folder.
3. On your private page, under **Settings**, choose **Remove this website**. That deletes what we have of it.

## What Cloudflare already does

Its firewall refuses single requests, and AI Labyrinth keeps AI crawlers busy. Both work well together with this.

Make sure that your server only takes visitors from Cloudflare. Otherwise somebody can go around the Worker, and around everything else you have there.
