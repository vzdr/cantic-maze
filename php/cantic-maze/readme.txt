=== Cantic Maze ===
Contributors: cantic
Tags: security, honeypot, firewall, login, bots
Requires at least: 5.8
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.15.2
License: Apache-2.0
License URI: https://www.apache.org/licenses/LICENSE-2.0

Whatever hunts your website for a way in is shut out of it, without being told. Your visitors never notice.

== Description ==

Activate it, and your website is protected. There is nothing to set up, no account, and nothing to look after.

**It recognises a hunt.** By what something sends, such as a database command in an address or in a form. By the bait it touches, such as a request for a file with passwords. And by how your own website answers it: guessing addresses that are not there, one wrong sign-in after another, going through your users by their numbers.

**It shuts the hunter out.** From then on it sees your website only as a stranger would, signed out. Where its request holds more than a stranger's, WordPress is sent a clean one in its place, and what WordPress answers is read before it goes out: a list of mail addresses, a password or the inside of an error does not, wherever the plugin recognises one. Even the right password does not work for it. Nothing tells it that anything has changed.

**It knows it again from another network address**, by what it is signed in with, by a cookie it was given, or by a key it took from the maze. One that carries none of them over starts anew, and is shut out at its next trick. Whoever sits beside it, with the very same browser, stays signed in and can sign in.

**It takes care not to shut out the wrong visitor.** People beside a hunter on the same network, payment services that call your website, people who mistype their password, an app with an old one, editors who write script into a page: each of them is a test that has to pass before a version goes out. Google, Bing, Apple, DuckDuckGo, OpenAI and Perplexity are known by the addresses they publish, and left alone.

It keeps what it has to remember in small files in a folder of its own, and asks your database nothing. In our tests a page took as long with it as without it, give or take a thousandth of a second.

= The maze =

If you want, whoever is shut out also ends up in a maze of made-up files, orders, invoices and logs, and you get a private page where you watch it happen. That part is a service of ours. It is off until you press the button for it, and everything above works without it.

What the button leads to: your website's address is sent to us. We ask your website for some seventy addresses then, and again once a week, to see which of them are free, and a security plugin may well call that a scan. From then on we are told what something that hunts asks for, and which addresses of your website give people's details to whoever asks. "External services" below says all of it. One press switches it off again, and then nothing is sent any more.

= What it does not do =

It mends nothing. If there is a hole in a plugin or a theme, update it.

It does not stop an attack whose very first request works, where nothing in that request is a trick that the plugin knows. A trick that stands in a whole sentence is not seen in a message, a title or a search. Of a form that was compressed on its way the first 512 KB are looked at, and one that was compressed with Brotli is not opened: PHP cannot do that by itself.

Some hosts do not let a website open itself, so WordPress cannot be sent a clean request there. It sees the one that came, emptied as far as PHP allows. PHP keeps a copy of its own, and code that asks for that one (filter_input, getallheaders) can still read what came with a request for a page. Anything that is sent is refused there all the same. A request for /wp-cron.php is seen in the same way on hosts where its answer goes out before any plugin starts.

A file of another plugin that is opened directly, and does not start WordPress, is out of its reach.

== External services ==

This plugin works by itself and contacts nobody. Two things do, and only then:

1. **The maze**, if you switch it on under Settings, Cantic Maze. Your website's address is then sent to the maze service at maze.cantic.ai, run by Cantic Ltd. From then on it is told about requests for the maze's addresses, and about requests of something that is held: the method, the address with its query, the network address, the name of the browser, and a mark of the sign-in that is held, from which nobody can read it. It is also told which addresses of your website give people's details or a key to whoever asks, whether that was kept back, and the first word of the name of a tool that asked there. Such a tool, and a server of yours that asks on behalf of many visitors, has a name there that only your website can make. Never a cookie, never a sign-in, never what a form carried, and of whoever is not held nothing that says who they are. The service runs in the United States. When the maze is built, and once a week after that, it asks your website for some seventy addresses, to learn which ones are free: names such as /.git/config, as site-setup-check/1.0. A security plugin or a firewall may well call that a scan. About every five minutes the plugin asks the service for its list, and says with that if it is set to only watch or to leave everything alone. A setting writes everything that is sent into your own error log.
2. **Updates**, in the copy you get from us and not from wordpress.org: about twice a day, and when you look for updates yourself, WordPress asks maze.cantic.ai which version is the newest. It says which version you have, and not which website asks.

Terms and privacy: https://maze.cantic.ai (see the foot of the page).

== Installation ==

1. Upload the plugin and activate it. That is all.
2. If you like, press "See it work" under Settings, Cantic Maze.
3. New versions of the copy you get from us put themselves in place. To switch that off, press "Disable auto-updates" beside it in the list of plugins.

== Frequently Asked Questions ==

= Can I safely put this on my company's website? =

It works by itself on your own server. It asks your database nothing, tells nobody anything of your website until you switch the maze on, and changes none of your pages. The copy you get from us asks twice a day whether there is a newer version. If something goes wrong inside it, WordPress carries on as if it were not there. Deactivate it, and everything is as it was. To see first what it would do, choose "Only watch, and list it here" under Settings, Cantic Maze: it shows what it would shut out, and shuts out nobody.

= Can I lock myself out? =

Not in a browser in which you have opened wp-admin, and neither can anybody else who may write on the website. Try whatever you like: it is kept from your website like anybody's, and never held against you. In any other browser you are a stranger, and three different attacks within ten minutes shut it out for an hour. It may be given a cookie meanwhile, which keeps it shut out for the rest of the day, or until you sign in after that hour. Then use your own one, or another. If you ever need it, `define('CANTIC_MAZE_OFF', true);` in wp-config.php switches the plugin off.

= Somebody was shut out who should not be. =

Press "Let everybody go" under Settings, Cantic Maze. And please tell us, because that is a mistake of ours.

= A program of ours is refused a list that it always got. =

Lists of people's details go only to browsers, and to programs that were there from the first day on. A program that is not signed in, and comes later, is told to sign in. Is the list meant for everybody, such as a calendar with its organisers and their mail addresses? Then press "This is public" beside its address under Settings, Cantic Maze, and every program gets it again.

= What does it write down about my visitors? =

Under Settings, Privacy, Policy Guide, WordPress shows you a text for your privacy policy. It says what is kept, of whom and for how long, the way you have set the plugin, and you can publish it as it is.

= Does it work with a page cache? =

Yes, with a plugin's and with nginx's own. What is made for something that is held says that nothing may keep it. A page that a cache hands out before WordPress starts is one that any stranger gets.

One thing to know if you have told a service in front to keep pages whatever they say. If something that is held asks it for a page with several people's data on it, it may keep the "not found" that came back, and show that to others until it asks again.

= My website is behind a proxy of my own. =

That is found out by itself, from the pages you open in wp-admin, and with the maze on also by trying it out. If you know better, say how many servers stand in front: `define('CANTIC_TRUST_PROXY', 1);` in wp-config.php. Cloudflare needs nothing. Where nothing says who a visitor is nobody can be shut out, and every trick is refused by itself.

= Can somebody see that I have this plugin? =

Not from your pages: nothing of it is in them. On Apache and LiteSpeed, asking for its files gives what a plugin you do not have gives. On nginx, whoever guesses the address of its readme can open it, which tells them nothing that helps them. To hide it there as well, put this into the website's nginx settings:

`location ^~ /wp-content/plugins/cantic-maze/ { rewrite ^ /index.php last; }`

= Is there a command line? =

Yes, with WP-CLI: `wp cantic-maze status`, `wp cantic-maze on` and `wp cantic-maze off`. "on" switches the maze on, and waits until it is there. Run it as the user your website runs as.

= Does it work in a network of websites? =

Yes. Each website has its own settings, and whoever works on one is a visitor on the next. The maze needs a website with an address of its own: for one in a folder, such as example.com/blog, it cannot be switched on. Everything else works there.

= Will it be in the way of our security scan? =

No. Scanners that publish their network addresses, such as Qualys, Tenable, Trustwave, Invicti, Intruder, Detectify and Rapid7, see your website as it is, holes and all. Name your own in wp-config.php: `define('CANTIC_SCANNERS', '203.0.113.7,198.51.100.0/24');`

= Can I set traps of my own? =

Yes. Name addresses that nobody needs in wp-config.php: `define('CANTIC_TRIPWIRES', '/old-admin/,/export.csv');` A program that asks for one is shut out for a day, and a person in a browser after three different ones within ten minutes. If code of yours already spots bots, it can say so with the filter `cantic_maze_is_attacker`: whoever it says `true` for is shut out at once, unless another website may have had their browser ask for that. With `'always'` it counts then as well. Put it into a file in wp-content/mu-plugins, because it is asked before other plugins are there.

= Can I add addresses that are never touched? =

Yes, in the settings.

== Changelog ==

= 0.15.2 =
* For websites in PHP that are not WordPress: on PHP 7.0 and older the plugin took the whole website down. Now the website goes on without the plugin, and its log says why.
* With the maze on, you can leave an email address on your private page if you are stuck. One of us then writes to you.

= 0.15.1 =
* In many offices everybody has the same browser. If one of them was locked out, the others couldn't log in there through Google, with their company's account or by a link, until the hour was over. With a password only three could. In WordPress they all can now. On other websites in PHP they all can with a password.
* If many people on a page had no picture yet, the pictures of the others could vanish too, for an hour. Now pictures of one kind that are missing count as one. So do other things that a page of yours asks for by itself.
* Somebody who is locked out in their browser takes nobody else's app or program at the same address with them any more.
* Internet Explorer mode in Edge and older televisions count as browsers now: it takes three strange things to be locked out, and it's over after an hour. Before, one was enough, for a day.
* Whoever logs in at Cloudflare Access counts as logged in.
* What a browser fetches ahead never shows somebody your website logged out.

= 0.15.0 =
* Code of yours that spots attackers can say 'always' instead of true, with the filter cantic_maze_is_attacker. Then it counts as well where another website may have had their browser ask. Until now that never counted, because a link in an email is enough for it.

= 0.14.0 =
* With the maze on, somebody whose time was over could be shut out once more, for one request, on a website that had had no visitors for a while: the plugin still went by its old list. Now this one visitor waits a moment for the new one. Nobody else does.
* On your private page, alerts can go to a system of your own that asks for a token, and it can be told of everybody who is caught.

= 0.13.0 =
* You can set traps of your own: addresses that nobody needs, named in wp-config.php (CANTIC_TRIPWIRES). Code of yours that spots bots can have them shut out as well, with the filter cantic_maze_is_attacker.
* With the maze on, you may choose on your private page to only watch. Until the plugin knows what you chose, it shuts out nobody. Before, it did so while the maze service could not be asked. What you chose is kept for as long as the plugin is there.
* It goes by the sign-in now, and not only by the network address. A script that is signed in and comes from another address with every request is still the same one, and is stopped after ten people's records.
* Somebody who sits beside an attacker, with the very same browser at the same address, stays signed in, and can sign in. Before, they could see your website signed out for up to an hour.
* Somebody who opens many orders one after the other, with a front end or an app of yours, is not stopped any more. Only scripts that are run by hand are counted.
* Somebody who tries one password after another is stopped also where they open other pages in between.
* On a website in PHP that is not WordPress it sees that now also where a wrong password is only answered with the same page again. In WordPress it always did.
* What is asked for by a long code that nobody can guess, and is not there, counts against nobody. Programs that keep copies of things ask like that all day.
* The cookie by which an attacker is known again has another name and another look on every website.

= 0.11.0 =
* Whoever is signed in may give something a title such as "SQL: ' OR '1'='1", and look for a phrase between quotes. Before, such a request was refused.
* A page made with JavaServer Faces, behind a website of yours, may send back what it was given.

= 0.10.1 =
* The plugin has one name now: Cantic Maze. Before, it was called Cantic Decoy.
* A form that is compressed is read whichever way it says that it was compressed, as some servers do.

= 0.10.0 =
* What is sent in a form is looked at as well, on your own website and nowhere else. A trick in it, such as a database command in the place of a mail address, reaches neither WordPress nor its plugins, from the very first request on, whichever way it is written and however long the form is. A password is not looked at. In what people write freely, such as a message or a search, a trick counts only where there is nothing else: whoever asks about one, or tells of it, can.
* Whoever is not signed in puts no program on your website any more: not where a form asks for a picture, not under a name such as photo.phtml, and not behind a dozen other files.
* It notices when an address of your website's API, or a file of data, gives people's details or a key to whoever asks. From the second day on a tool that is not signed in gets nothing of that, unless it is one of your own. With the maze on you are told at once, and one press on your private page shuts such an address for everybody who is not signed in.
* What people are given on your own pages stays open to them, however many hunt there.
* Somebody who signs in with a tool and then reads one person's record after another is stopped after ten.
* A server of your own that asks WordPress on behalf of many visitors is not held for what one of them does. A partner's system is refused one request for one odd word, and is not shut out for a day, nor for what something else does on the same network.
* Where a server in front of your website does not say who your visitors are, every trick is refused by itself. Before, nothing that came from there was looked at.
* Fewer mistakes. "Dog & Cat", a size in inches, a dash after a quotation, and ordinary Korean, Chinese and Japanese letters are no attack any more.
* With the maze on, a hole that became known this morning can be kept from your website by newer signs alone, without an update.
* "Only watch, and list it here" lists what it would shut out. Before, the list stayed empty.
* It was tried with forty-seven of the most used plugins, five mixtures of them and five versions of PHP, each beside the same website without it. What was different has been put right.
* Nobody is held for your website's own fault: not for asking for a page that you took away, not while a new version of something is broken, and not for what a colleague did on the same network.
* In a WordPress that lies in a folder, such as example.com/blog, what asks for a settings file is caught there as well. Before, it was only at the top of the website.
* A long comment in Greek, Russian or Ukrainian no longer keeps PHP busy.
* A piece of a page that is meant to run in other people's browsers is refused in a contact form, whoever sends it. The code of a film or a map is none.
* The settings show each address that hands out lists of people's details, who gets them now, and a button for "This is public".
* "See it work" says what is true the way the plugin is set, and the suggested text for your privacy policy says exactly what is written down, of whom and for how long.
* Lines under "Never touch these addresses" that could not be used vanished without a word. Now a whole address becomes its path, and what cannot be used is named.

= 0.9.0 =
* Security scanners that publish their network addresses, such as the ones for payment cards, see your website as it is, and nothing of the maze. Your own scanner you name in wp-config.php.
* Whoever asks for your website by its number and not by its name is shown nothing of the maze.
* Something that is held and signs up is told that something in the form is wrong. Before, the address was suddenly not there.
* Tokens, codes and mail addresses in an address are taken out before the maze service is told of a held visitor's request, as far as the plugin knows them by their name or their look.
* People at the same network address as something that goes by another browser's name with every request stay signed in, if they were there while that added up.
* More is kept back from something that is held, where your website shows it to anyone: lists of people under more names, and what the usual databases say of a mistake.
* The maze service can tell whether every address of your website reaches the plugin.
* On your private page you can let one visitor go. Whoever else is held stays so. Only something that nothing but its cookie gives away any more starts afresh.
* Something that is held is refused in the language your website turns people away in.

= 0.8.0 =
* Something that is held gets its answers from WordPress itself, in WordPress's own words, as any stranger does: pages, a wrong sign-in, the REST API.
* Where its request has a form, a key or anything else in it that a stranger's does not have, WordPress and its plugins do not see it, whichever way they ask PHP for it. They are sent a clean one in its place. "What it does not do" says what happens where a host does not allow that.
* Nothing is added to your pages for it any more.
* A person's browser is held for an hour, and not for a day. The cookie it may be given knows it for the rest of the day.
* A cart or a session that is written down at the very end of a request is saved. Before, a cart like that never held more than one thing.
* Which headers your host adds to every request is learned once a week, also when nobody has opened wp-admin.

= 0.7.3 =
* The first version for WordPress.
