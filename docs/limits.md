# What it can't do

We'd rather tell you ourselves.

## It doesn't fix your site

- **It fixes no holes.** If you know of one, close it.
- **It can't make up for old software.** A hole in an old Next.js, WordPress or server can take a single request, and some of those never pass the plugin. Keep updating.

## What can get past it

- **One normal-looking request.** Say your site forgets to check whose order it shows. A customer who asks for someone else's order by its number gets it. The plugin stops curl, Wget, PowerShell or a Python script that goes on doing that after ten records, or after four if something was attacking before. It doesn't stop a person in a browser, or a program with another name. Your staff, your front end and your tills do the same all day.
- **A system with its own valid key.** It can ask for as much as it likes.
- **An attack hidden in a whole sentence,** in a message, a title or a search. Otherwise people who write about attacks would get locked out.
- **Public pages with only names on them.** The plugin holds back data it recognises: keys, backups, email lists, orders, customer records, common error messages. A plain page of names goes out.
- **Password guessing that is spread out.** The plugin stops a script after ten wrong passwords and a browser after twenty-five. It doesn't see somebody who uses many addresses, with a few tries from each. And it lets a program go on that only ever reads data and never a page, because that may be your own front end server. So limit the tries for each account in your own code as well.
- **An attacker who starts over** with a new address and nothing kept. They're a stranger again, without a login, until they try something. In a real browser a new login does it too, at the same address, but only once in an hour, or up to three times on Cloudflare. There, a new private window can be enough, if your site gives every guest something of their own, such as a basket.
- **A bot that logs in again before every record.** With one login such a script gets ten records, from however many addresses, and is locked out then. With a new login or a renewed token it starts anew, and so does one with many accounts. We don't count by account, because the tills of a shop or a whole team can share one. Only your own code can check whose record it is.
- **A login that your site doesn't hand out for a name and a password.** If Google, Auth0, Firebase or a link in an email logs people in, the plugin can't tell whose login it is. Then it only goes by the address and the browser, unless you [name the cookie](settings.md) that says who's logged in. The same goes for a site where a session keeps its number when someone logs in again.
- **An attacker with two browsers side by side** can compare them, and may see that one was given a cookie more.
- **On Cloudflare, someone who throws away that cookie and keeps their login,** if your site renews logins as people go, like Laravel and Rails do. In a browser they're back in until they try something again. Elsewhere it doesn't help them.

An AI agent can work out that the maze is fake. That doesn't let it back in.

## Who it can hit by mistake

- **Someone on the same network as an attacker, with exactly the same browser, who isn't logged in.** If the attacker uses a real browser, both see your site logged out for up to an hour, and can't send an order or a form. Logging in ends that for them, for about forty people an hour. With a name and a password that works everywhere. With Google, the company's account or a link, the page they come back to should have a usual name, such as `/auth/callback` or `/saml/acs`. On Node and Next.js you also have to [name the cookie](settings.md#which-cookie-says-whos-logged-in) that says who's logged in. In PHP without WordPress it only works with a password. And a login that goes [around the plugin](cloudflare.md#if-some-addresses-go-around-the-plugin) only counts on Cloudflare. If the attacker guessed passwords, nobody new gets in with that browser for that hour, not even with the right password. It could be one that was guessed.
- **Someone like that who is logged in, if the plugin doesn't know their login yet.** On Cloudflare that's over with the first page they open that is only for people who are logged in. It's different if your site gives every visitor a session, and keeps its number when they log in. Then some pages can stay logged out for them until the hour is over. Elsewhere it can happen after a restart. Then they log in again. If your site runs on several servers, it can take until the hour is over.
- **A whole office, while your login is broken.** Say your site tells 25 people in one office that their password is wrong, all within ten minutes, and nobody gets in. That looks like someone trying passwords, so the office is locked out. Three of them can still try every minute and a half, and the first right password lets all of them back in. So they're back soon after your login works again. This only happens if the plugin sees little more of your site than its login.
- **An office whose proxy takes out what browsers say about a request.** A few companies have one. The plugin takes those browsers for programs then. One strange link is enough there, and it can lock out everyone with that browser for a day. If it happens, let them go on your private page and put the company's address into `CANTIC_SCANNERS`. What your own pages load doesn't count against them, unless it's an address you gave to the maze yourself.
- **Your own security tests.** Maybe a script of yours checks that your site refuses a login that somebody changed. With curl, wget, HTTPie, PowerShell or Python, that looks like an attack. The script is locked out for up to a day, and so is the login that it changed, in such tools. Put the network address that the script comes from into `CANTIC_SCANNERS`. If that address changes all the time, run the test on a copy of your site with `CANTIC_HUNT=watch`.
- **The next person at a shared computer,** in the browser that an attack came from. There your site can stay logged out until the hour is over.
- **The real owner of a stolen login.** If a thief attacks with it, that login stops working for both, for up to a day. The owner sees your site logged out, logs in again and carries on.
- **Someone who logs out while they're locked out.** Your site never hears of it. So at a shared computer their login may work again once the lock is over. Deleting your site's cookies there ends it.

## Where it sees less

- **Several copies of your site.** Each copy counts wrong guesses for itself, so it takes longer to catch someone who guesses. Clear attacks and touched bait count everywhere within about a minute.
- **The first moment of a new copy.** It doesn't know yet who's locked out, and lets everyone through until our server has told it. That's a fraction of a second, but on hosts such as Cloudflare it happens often. [`CANTIC_START=wait`](cloudflare.md#the-first-visitors-of-a-new-copy) closes that gap.
- **A server in front that hides your visitors' addresses.** Then nobody can be locked out. Each attack is still refused. Your page tells you, and in nginx it takes one line to fix.
- **Requests from your own network** are left alone. To see the plugin at work, open your site from outside. If one of your servers passes on what visitors typed, put the plugin on the server your visitors reach.
- **Vercel, and Next.js 15 or older anywhere.** The plugin can't see there what your site answers to browsers, only to tools. So a forgotten list of customers is held back from tools, and a browser still gets it. It doesn't see who logs in there either, so it can't follow a browser's login. Next.js 16 on your own server doesn't have this gap.
- **Vercel itself** we haven't tried yet, only the way Next.js runs there.
- **WebSockets on Node.** It doesn't see them. A locked-out visitor can still open one.
- **Next.js 13 and 14** close every WebSocket that passes a middleware file. [Here's what to do](node.md#live-connections-on-nextjs-13-and-14).
- **Next.js APIs that answer something sent to them,** such as GraphQL. Those answers aren't checked for leaks.
- **A Node server that speaks HTTP/2 directly,** with nothing in front. What it gives away isn't checked.
- **Large compressed forms.** The first 512 KB are checked. On Cloudflare, forms compressed with Brotli need the `nodejs_compat` flag.
- **Windows.** Nobody has tried it there yet.
