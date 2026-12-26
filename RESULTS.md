# Test results

Version 0.13.0, 2026-12-26. Nothing here is typed in by hand. `demo/compare.mjs` plays all of it against a small shop on one computer, once without the plugin and once with it, on each kind of server, and writes this file. Run it yourself:

```sh
npm install
npm run compare
```

The maze service is not open, so a small stand-in takes its part. Being shut out is the plugin's own work. The shop has had the plugin for a week, except in the last column.

The shop has holes on purpose. One address hands over more than it should. A list of its customers can be read by anybody who finds it. Whoever is signed in can read everybody's invoices. And its sign-in takes some things for a mail address that are none. The plugin has been there for more than a week, and a few customers have used the shop before anything else comes.

Every request of it and every answer are in [demo/log.txt](demo/log.txt).

## Something goes straight for a hole

It comes from an address of its own, and has shown nothing before. Did it get what it came for?

| What its first request does | Without the plugin | With it, on Node | With it, on Python | With it, on Next.js 16 | With it, on Cloudflare | With it, on its first day |
|---|---|---|---|---|---|---|
| Asks for the list of customers | got it | shut out | shut out | shut out | shut out | got it |
| Asks for an order by its number | got it | shut out | shut out | shut out | shut out | got it |
| Signs in with a database command for a mail address | got it | shut out | shut out | shut out | shut out | shut out |
| Does the same, the way a form is sent | got it | shut out | shut out | shut out | shut out | shut out |
| Does the same, and says that it is a person's browser on the shop's own page | got it | shut out | shut out | shut out | shut out | shut out |
| Signs in with a question to the database for a mail address | got it | shut out | shut out | shut out | shut out | shut out |
| Sends a program through the form for pictures | got it | shut out | shut out | shut out | shut out | shut out |
| Signs in as a customer, and reads other people's invoices one after another | got it | shut out | shut out | shut out | shut out | shut out |
| Asks for the list of customers the way a person's browser does | got it | shut out | shut out | shut out | shut out | got it |
| The same, after the owner pressed "Shut it" | got it | shut out | shut out | shut out | shut out | shut out |

**10 of 10 got what they came for without the plugin. With it: 0 of 10 on Node, 0 of 10 on Python, 0 of 10 on Next.js 16, and 0 of 10 on Cloudflare.** On the first day 3 of 10 still do. What gets out then is what the shop hands to anybody who asks. The plugin has to see first which programs and pages of the shop's own read there, or it would stop those. Once the owner has pressed "Shut it" for the list, it is shut for all who come after that, in the next table as well. The last one asks, as a person's browser would, for something the shop gives to everybody. It is kept back because it is named for customers, tells of several, and nobody in a browser had been given it for a week. In the first week after the plugin is put in it goes out, and so it does wherever people do use such an address: whether that is meant only the owner knows. They are told at once, and one press shuts the address for everybody who is not signed in.

## Something hunts

Did it get what it came for, after it had first shown what it is? The number says after how many of its requests it was caught.

| What it does | Without the plugin | With it, on Node | With it, on Python | With it, on Next.js 16 | With it, on Cloudflare | With it, on its first day |
|---|---|---|---|---|---|---|
| Sends a database command, then reads orders through the hole | got it | shut out, after 1 | shut out, after 1 | shut out, after 1 | shut out, after 1 | shut out, after 1 |
| Guesses names under the API, then finds the list of customers | got it | shut out, after 3 | shut out, after 3 | shut out, after 2 | shut out, after 2 | shut out, after 5 |
| Asks for a settings file, then finds the list of customers | got it | shut out, after 1 | shut out, after 1 | shut out, after 1 | shut out, after 1 | shut out, after 1 |
| Is signed in as a customer, tries what is for staff, then reads on | got it | shut out, after 8 | shut out, after 8 | shut out, after 8 | shut out, after 8 | shut out, after 8 |
| Goes through other people's orders by their number | got it | shut out, after 10 | shut out, after 10 | shut out, after 10 | shut out, after 10 | shut out, after 10 |
| Guesses passwords until one is right | got it | shut out, after 5 | shut out, after 5 | shut out, after 5 | shut out, after 4 | shut out, after 5 |
| Uses a stolen staff sign-in after it was caught | got it | shut out, after 1 | shut out, after 1 | shut out, after 1 | shut out, after 1 | shut out, after 1 |
| Changes its network address and its name, and keeps its cookies | got it | shut out, after 1 | shut out, after 1 | shut out, after 1 | shut out, after 1 | shut out, after 1 |
| Changes both, keeps nothing, and tries a key it took from the settings file | got it | shut out, after 1 | shut out, after 1 | shut out, after 1 | shut out, after 1 | shut out, after 1 |
| Says that it is a person's browser on the shop's own page | got it | shut out, after 16 | shut out, after 16 | shut out, after 15 | shut out, after 15 | shut out, after 16 |
| Says that another website sent it | got it | shut out, after 16 | shut out, after 16 | shut out, after 15 | shut out, after 15 | shut out, after 16 |
| Is signed in as a customer in a person's browser, and tries what is for staff | got it | shut out, after 26 | shut out, after 26 | shut out, after 26 | shut out, after 25 | shut out, after 26 |
| Guesses passwords in a person's browser | got it | shut out, after 26 | shut out, after 26 | shut out, after 26 | shut out, after 25 | shut out, after 26 |
| Comes back from elsewhere as another browser, with nothing it had, and goes on guessing | got it | shut out, after 16 | shut out, after 16 | shut out, after 15 | shut out, after 15 | shut out, after 16 |
| Is another person's browser with every request | got it | shut out, after 16 | shut out, after 16 | shut out, after 15 | shut out, after 15 | shut out, after 16 |

**15 of 15 got what they came for without the plugin. With it: 0 of 15 on Node, 0 of 15 on Python, 0 of 15 on Next.js 16, and 0 of 15 on Cloudflare.** The slowest to be caught had sent 26 requests: what looks like a person in a browser is given more room than a program, so that no real person is shut out.

## Somebody just uses the shop

Was everything answered as it should be?

| Who it is | Without the plugin | With it, on Node | With it, on Python | With it, on Next.js 16 | With it, on Cloudflare | With it, on its first day |
|---|---|---|---|---|---|---|
| Somebody who reads, searches and orders | yes | yes | yes | yes | yes | yes |
| Somebody who mistypes their password three times | yes | yes | yes | yes | yes | yes |
| Somebody who opens a link from a mail with a trick in it | yes | yes | yes | yes | yes | yes |
| Somebody who reads a review with planted pictures in it | yes | yes | yes | yes | yes | yes |
| A colleague beside something that hunts, with the very browser it pretends to be | yes | yes | yes | yes | yes | yes |
| An old phone | yes | yes | yes | yes | yes | yes |
| An app that is opened before anybody has signed in | yes | yes | yes | yes | yes | yes |
| A payment service that is refused for reasons of its own | yes | yes | yes | yes | yes | yes |
| A search engine that asks for thirty pages that are gone | yes | yes | yes | yes | yes | yes |
| Somebody whose password looks like a trick | yes | yes | yes | yes | yes | yes |
| Somebody who writes to the shop about databases, with code in it | yes | yes | yes | yes | yes | yes |
| Somebody who sends a picture of three megabytes | yes | yes | yes | yes | yes | yes |
| Somebody of the staff who reads sixty invoices in a row | yes | yes | yes | yes | yes | yes |
| The system that keeps the shop's books, with a key of its own, which fetches all invoices | yes | yes | yes | yes | yes | yes |
| Another server of the shop's, which asks for its customers, while one of them sends tricks | yes | yes | yes | yes | yes | yes |
| A monitor that asks for the same pages all day | yes | yes | yes | yes | yes | yes |

**With the plugin, everything was as it should be for 16 of 16 on Node, 16 of 16 on Python, 16 of 16 on Next.js 16, and 16 of 16 on Cloudflare.**

## A million requests of real people

open-appsec makes a firewall. It recorded what people's browsers sent while they used well-known websites, and [published it](https://github.com/openappsec/waf-comparison-project) so that firewalls can be compared. We play every recording through the plugin, as one visitor of one website.

| | |
|---|---|
| Recordings, each of one person who browses for a while | 692 |
| Requests in them | 1,040,242 |
| Those that send something, such as a form | 240,554 |
| **People who were shut out** | **0** |
| Requests that were refused | 8 (0.0008%) |

They went to ad.doubleclick.net (8). ad.doubleclick.net is a server for advertisements that is sent whole web pages inside an address.

The same source has requests with a known trick in them. So many of those are recognised at the very first one, before the website has seen anything of it:

| The trick | Requests | Sent by a program | Sent by a browser |
|---|---|---|---|
| A question to the database in a field | 916 | 94.3% | 94.3% |
| A command in a field | 2,468 | 97.0% | 97.0% |
| A way out of a folder | 28,314 | 92.6% | 92.6% |
| XML that reaches for a file | 70 | 92.9% | 92.9% |
| The hole in Log4j | 220 | 100.0% | 100.0% |
| The hole in Bash | 48 | 89.6% | 89.6% |
| A script for somebody else's browser | 41,888 | 99.4% | 98.9% |
| Together | 73,924 | 96.7% | 96.4% |

A script for somebody else's browser counts in a form that somebody fills in who is not signed in, and in what a tool sends that somebody runs by hand. It does not in data that a page sends by itself, because pages send pieces of themselves all day, nor in fields where people put pages of theirs. The recordings do not say how the websites answered, so what the plugin goes by in the answers is not tried here.

What went wrong in this set we have put right, so it is no longer one that the plugin has never seen. Two older collections are: nothing went wrong in them, and so nothing was changed because of them. The plugin would refuse none of the 72,000 ordinary requests that [Spain's research council](https://www.tic.itefi.csic.es/dataset/) made up for a shop, and none of 19,304 [ordinary values of form fields](https://github.com/Morzeux/HttpParamsDataset).

`npm run real` plays all of that again, and says where to get the two files.

## 51 million things that somebody might type

Wikipedia publishes the titles of all its articles: names, films, songs, places and products, with every sign there is. We put those in 12 languages into a field, one by one, as a person's browser would send them.

| | |
|---|---|
| Titles | 51,469,469 |
| **Refused** | **32**, 0.6 of a million |

All of them, each written once: `' or 1==1--`, `'or''='`, `/bin/bash`, `/bin/dash`, `/bin/sh`, `/bin/zsh`, `/etc/group`, `/etc/hosts`, `/etc/passwd`, `/etc/resolv.conf`, `/etc/shadow`, `boot.ini`, `boot.ini file`, `eval()`, `exec()`, `gopher://`, `robert'); drop table students;--`, `win.ini`, `winboot.ini`. `npm run titles` plays them again.

## The same trick in 127 ways to write it

A form can be written in many ways, and every website reads it with something of its own. Whoever wants to get past a guard writes it in a way that the website reads and the guard does not: behind 200,000 letters, pressed with gzip, in letters of two bytes, under the name of a picture, or with the last piece sent three seconds late. We wrote one field with a trick for a database in it in all the ways we know of ([demo/ways.mjs](demo/ways.mjs)) and sent each to what websites really read forms with: Express 5, JSON; Express 5, forms; Express 5, plain forms; Express 4, JSON; Express 4, forms; multer; busboy; formidable; multiparty; co-body, as in Koa; Fastify; Hono; request.json(); request.formData(); request.text(), read as a form; JSON5.

| | |
|---|---|
| Ways to write it that at least one of them reads | 127 |
| Tries, signed in and not, at a website that reads it so | 1,298 |
| The website was given the trick without the plugin | 1,298 |
| **The website was given the trick with the plugin** | **0** |

If you know one more, please add it. `npm run readers` sends all of them again.

## Beside a firewall

The same shop once more, with ModSecurity and OWASP's Core Rule Set in front of it (version 4.25, as its own container comes, at its first and at its second level of strictness), and the same scenes. Two are left out, because they ask for something that only the plugin has.

| | Nothing in front | The Core Rule Set | This plugin |
|---|---|---|---|
| Went straight for a hole, and got what they came for | 9 of 9 | 4 of 9 | 0 of 9 |
| Hunted for one, and got what they came for | 15 of 15 | 15 of 15 | 0 of 15 |
| Just used the shop, and were refused something | 0 of 15 | 3 of 15 | 0 of 15 |

That is no fault of the firewall's. It looks at each request by itself, and refuses the ones that look like an attack. Most of the holes in this shop are open to a request with nothing odd in it, and whoever is refused one tries the next. The plugin remembers who has shown what they are after. The three who were refused something are somebody whose password looks like a database command, somebody who writes to the shop about one, and somebody who sends a photo called "Ana's photo (1).png". A firewall that is tuned to a website would let them through. The two go well together.

The shop is ours, and so are the scenes. `node demo/beside.mjs` plays them against whatever you have in front of yours, and its first lines say how.

## What it costs

On Node the shop answers a page in 0.07 milliseconds without the plugin, and in 0.11 with it. On Python the shop answers a page in 0.10 milliseconds without the plugin, and in 0.27 with it. On Next.js 16 the shop answers a page in 1.03 milliseconds without the plugin, and in 0.94 with it. On Cloudflare the shop answers a page in 1.11 milliseconds without the plugin, and in 1.18 with it. That is the middle one of three thousand. An ordinary visitor waits for nothing else.

## What this does not show

- The plugin mends no hole. It keeps most of what comes for one away from it. Mend the hole all the same.
- What your website gives to every browser goes out to a browser until you shut that address. You are told of it at once. Only a list that is named for people or their orders is kept back by itself, and only where nobody in a browser was given it for a week.
- One request that looks like any other gets what it asks for: one customer who reads one other customer's bill, once. Nobody can tell that from outside. Going through many of them is stopped.
- Whoever has somebody's password, or their stolen sign-in, is that person to your website.
- A hole in what your website is built with has to be closed by updating that. Some of them are open before any plugin is asked. The installer tells you where it knows of one.
- A trick that nobody has seen before may be recognised by nothing. Once we know one, every website looks for it within the hour, without an update.
- Something that comes back from another address, under another name, and carries nothing over starts afresh. The next sign it shows ends that.
- The shop is ours, and so are the tests on it. If you know a way round, please tell us (SECURITY.md).
- An AI agent can tell the fakes for what they are. One that we tried soon did. That is why being shut out does not depend on what it believes. The bait is only there to be touched.
