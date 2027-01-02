# How it works

## 1. Spotting an attacker

It doesn't go by a list of bad addresses. Three things give an attacker away.

**How your site answers them.** Guessing pages that don't exist. Being refused again and again. Opening records one by one. Trying one wrong password after another, also where your site only shows the login page again. Asking with one person's login for what belongs to another. It doesn't matter what the pages are called, so there's nothing to learn by heart and avoid.

**What they send.** A database command in an address, or code in an email field, never reaches your site. Nor does a login token that someone changed. This works from the very first request, from any address. We replayed 73,924 recorded attack requests. 96 in 100 were recognised from that one request alone.

**What they touch.** The maze puts out bait, such as a file that looks like leaked settings. Normal visitors never ask for it. This is the smallest part, because an attacker can learn to leave bait alone.

Attackers also hide things in forms. So the plugin reads a form in every way your site could read it. We wrote the same attack in 123 ways: compressed, in other encodings, behind 200,000 other characters, or sent late. [None got through](../RESULTS.md).

In our tests the slowest attacker was caught after 26 requests.

This code is open, so we assume attackers have read it. Saying "I'm a browser" or "I'm Google" doesn't get anyone past the lock. [These tests](../test/claims.test.ts) try every such claim we know of.

## 2. Telling visitors apart

An IP address is not a visitor. A family, an office or a whole phone network can share one, and a bot can use thousands.

So the plugin goes by the login first. When your site logs someone in, it hands them a cookie or a token. The plugin learns which of those your site gives to one person only, and knows that login again from any address, under any browser name.

Someone without a login is three things together: the address, the browser, and whether it really is a browser. A bot that only says "I'm Chrome" counts as a program.

- **A program** is locked out at the first clear attack. It does nothing it wasn't told to. If it shows a login that your site knows, it takes three, because your own server may be passing on what a customer typed. Then that login is locked out too, from every address.
- **A person in a browser** gets more room, because someone else may be behind it: a link in an email, or a picture in a review. It takes three different attacks within ten minutes.
- **People aren't locked out for sharing an address** with an attacker. A customer who is logged in stays logged in, even with exactly the same browser on the same network. If they weren't logged in, or in some cases if your site was restarted since, [they log in](limits.md#who-it-can-hit-by-mistake).
- **If a login is stolen,** and the thief attacks with it, that login stops working for both of them. The owner sees your site logged out, logs in again and carries on.

**When someone without a login comes back from another address,** they're recognised if they kept their cookies, or if they use a fake key from the maze. If they threw everything away, they start as a stranger. An attack they send is still refused, like anyone's. And if they keep changing their address while they read the maze, your private page soon shows all those addresses as one attacker.

What's still open is in [What it can't do](limits.md#what-can-get-past-it).

## 3. Locking them out

A locked-out visitor gets exactly what a logged-out stranger gets. The plugin takes the login off what they sent and asks your site again, so it's your site's own answer.

- Anything they try to change never reaches your site.
- If your site shows strangers something it shouldn't, such as a list of customers, the plugin holds back what it recognises.
- The addresses they went for are guarded more tightly for a day, whoever comes next.

A program is locked out for up to a day after its last attack, and a person's browser for about an hour.

## 4. The maze

Behind the bait is a whole made-up company. Its orders, invoices, documents and logs agree with each other. Every site gets its own maze, and it looks like it was built with the same tools as your site. The fakes even carry the same headers as your own pages.

A smart AI agent can work out that the maze is fake. That's fine. It's already locked out, whatever it believes.

## 5. Doors you left open

Often nobody has to break in. An address such as `/api/customers` gives everything to anyone who asks, because a login check was forgotten.

The plugin notices that, on your own machine. You're told right away. One press on your page closes that address for everyone who isn't signed in. You don't have to change your code.

Some of this happens by itself:

- **After one day,** tools that aren't signed in get nothing from such an address.
- **After one week,** a list named after customers or orders is held back if no browser was ever given it. You're told when someone asks for it. If it's meant to be public, one press opens it.

## 6. How your site gets its key

Your site and our service recognise each other by a key. You never have to copy it anywhere.

1. The installer writes a number into your code. It says which site this is. It isn't a secret, so it's fine in a public repository.
2. Once your site is live, it tells our service that number.
3. Our service visits your site at the address you signed up, over https, and leaves a ticket. The ticket works once, for one minute.
4. Your site shows the ticket and gets its key.

So only the site that really answers at your address can get your key.

This usually takes a few seconds. Until then the plugin only watches, because it can't know yet whether you want it to lock anyone out. With `CANTIC_HUNT=on` it does so from the first request on.

**When you need to set the key yourself.** Set `CANTIC_SITE_KEY` where your site runs if:

- it's on Vercel, Netlify, AWS Lambda or Cloudflare Workers
- it doesn't use https
- our service can't reach it from the internet

The installer prints the key when you need it.

## 7. How it stays up to date

**What to look for** updates by itself. New rules arrive as one signed file, [`rules.json`](../rules.json).

- They can only say what to look for. They can't run anything.
- They're signed with a key that isn't on any of our servers.
- Your site tries them out before using them. If they're slow, or would catch normal visitors, it leaves them alone.
- A few sites get them first, and everyone after two days. If attackers are already using a new hole, it's half an hour.

You can switch this off with `freshRules: false`.

**The code** only changes when you change it: run `npx @cantic/maze@latest update`, then deploy.

## 8. What's open and what's closed

Everything that runs on your site is in this repository. The service that makes up the fake company is not. If we published it, attackers would know what to look for.

That's why the plugin doesn't trust our service either. The service can't add rules of its own, set a cookie, send a visitor to another site or run a script on yours.
