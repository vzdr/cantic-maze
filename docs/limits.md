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
- **An attacker who starts over** with a new address and nothing kept. They're a stranger again, without a login, until they try something. In a real browser a new login does it too, at the same address, but only once in an hour.
- **A bot that logs in again before every record.** With one login such a script gets ten records, from however many addresses, and is locked out then. With a new login or a renewed token it starts anew, and so does one with many accounts. We don't count by account, because the tills of a shop or a whole team can share one. Only your own code can check whose record it is.
- **A login that your site doesn't hand out itself,** for a name and a password. If Google, Auth0, Firebase or a link in an email logs people in, the plugin can't tell whose login it is. Then it only goes by the address and the browser. The same goes for a site where a session keeps its number when someone logs in again.
- **An attacker with two browsers side by side** can compare them, and may see that one was given a cookie more. It doesn't let them back in.

An AI agent can work out that the maze is fake. That doesn't let it back in.

## Who it can hit by mistake

- **Someone on the same network as an attacker, with exactly the same browser, who isn't logged in.** If the attacker uses a real browser, both see your site logged out for up to an hour, and can't send an order or a form. Logging in with a name and a password ends that for them. A login through Google, by a link, or [around the plugin](cloudflare.md#if-some-addresses-go-around-the-plugin) may not, until the hour is over.
- **The next person at a shared computer,** in the browser that an attack came from. There your site can stay logged out for up to a day, until someone logs in with a name and a password. If your login goes around the plugin, deleting that browser's cookies ends it after the first hour.

## Where it sees less

- **Several copies of your site.** Each copy counts wrong guesses for itself, so it takes longer to catch someone who guesses. Clear attacks and touched bait count everywhere within about a minute.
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
