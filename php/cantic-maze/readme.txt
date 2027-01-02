=== Cantic Maze ===
Contributors: cantic
Tags: security, honeypot, firewall, login, bots
Requires at least: 5.8
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.17.0
License: Apache-2.0
License URI: https://www.apache.org/licenses/LICENSE-2.0

Locks attackers out of your website without telling them. Activate it, and you're done. Your visitors never notice.

== Description ==

**Activate it, and your website is protected.** There's nothing to set up, you need no account, and there's nothing to look after.

Most security plugins say "no" to an attacker. That shows them where the wall is, so they try the next thing. This one says nothing. It takes the login off everything they send from then on. They get what any stranger gets, and nobody tells them why.

= How it spots an attacker =

* **By what they send,** such as a database command in a form.
* **By what they ask for,** such as a file with passwords. You don't have one there, and no visitor would look for it.
* **By how they go about it.** They try one wrong password after another. They guess addresses that don't exist. They go through your users by their numbers.

= What happens to them =

* **They're logged out, and stay logged out.** Even the right password doesn't work for them any more.
* **They get a stranger's answer.** If their request has more in it than a stranger's would, WordPress is sent a clean one in its place.
* **They don't get what isn't meant for them.** Say another plugin would hand them a list of email addresses, a password or the inside of an error. Ours reads the answer first and keeps that back, wherever it recognises it.
* **They're known again from another network address:** by their login, by a cookie they were given, or by a key they took from the maze. If they bring none of these, they start over, and are locked out at their next trick.

= What happens to everyone else =

Nothing. Some people are easily mistaken for attackers: a colleague in the same office as one, somebody who mistypes their password, an editor who puts a script into a page, a payment service that calls your website. We test each version with all of them. If one is locked out, the version doesn't go out.

Google, Bing, Apple, DuckDuckGo, OpenAI and Perplexity are known by the network addresses they publish, and left alone.

You won't notice it in your website's speed, either. It keeps its notes in small files in a folder of its own, and asks your database nothing. In our tests a page took about a thousandth of a second longer.

We tried it next to the 100 most-used plugins in WordPress's directory, a few at a time: shops, page builders, forms, caches and other security plugins. The pages came out the same with it and without it.

= The maze, if you want it =

Press one button, and attackers also end up in a maze: files, orders, invoices and logs of a company that doesn't exist. You watch them on a private page.

This part is a service of ours. It's off until you press the button, and everything above works without it.

Here's what the button does. It sends us your website's address. Our server then asks your website for about seventy addresses, and again once a week, to see which ones are free. Another security plugin may well call that a scan. After that we're told what attackers ask for, and which addresses of your website give people's details to anyone. "External services" below has all of it. Press again, and nothing is sent any more.

= What it can't do =

* **It fixes no holes.** If there's one in a plugin or a theme, update it.
* **One normal-looking request can get through,** if there's no trick in it that the plugin knows.
* **It doesn't see everything in long texts and packed forms.** In a message, a title or a search, it misses a trick that's hidden in a whole sentence. It reads the first 512 KB of a compressed form, and nothing of one that was compressed with Brotli, because PHP can't open that.
* **Some hosts don't let a website open itself.** Then WordPress can't be sent a clean request. It sees the one that came, emptied as far as PHP allows. PHP keeps a copy of its own, and code that asks for that one (filter_input, getallheaders) can still read what came with a request for a page. Whatever is sent is refused there all the same. A request for /wp-cron.php is seen in the same way on hosts where its answer goes out before any plugin starts.
* **It can't guard a file that doesn't start WordPress,** such as one of another plugin that somebody opens directly.

== External services ==

This plugin works by itself. It contacts nobody until you switch the maze on, under Settings, Cantic Maze. The copy you get from us also looks for new versions: see the end of this part.

The maze is a service at maze.cantic.ai, run by Cantic Ltd on servers in the United States. This is all it's told:

* **When you switch it on:** your website's address.
* **About every five minutes:** that the plugin wants the newest list, and whether it's set to only watch or to leave everything alone.
* **When someone asks for an address of the maze, or someone who is locked out asks for anything:** the method, the address with its query, the network address, the name of the browser, and a mark of the login that's locked out. Nobody can read the login from that mark.
* **When an address of your website gives people's details or a key to anyone who asks:** which address it was, whether that was kept back, and the first word of the name of the tool that asked. Such a tool, and a server of yours that asks on behalf of many visitors, gets a name there that only your website can make.

It's never told a cookie, a login or what somebody typed into a form. Of everyone who isn't locked out, it hears nothing that says who they are.

It also asks your website for some seventy addresses when the maze is built, and once a week after that, to learn which ones are free. Those are names such as /.git/config, and it calls itself site-setup-check/1.0. A security plugin or a firewall may well call that a scan.

One setting writes everything that's sent into your own error log.

**Updates**, in the copy you get from us and not from wordpress.org: about twice a day, and when you look for updates yourself, WordPress asks maze.cantic.ai which version is the newest. It says which version you have, and not which website asks.

Terms and privacy: https://maze.cantic.ai (see the foot of the page).

== Installation ==

1. Upload the plugin and activate it. That's all.
2. If you like, press "See it work" under Settings, Cantic Maze.
3. New versions of the copy you get from us put themselves in place. To switch that off, press "Disable auto-updates" beside it in the list of plugins.

== Frequently Asked Questions ==

= Can I safely put this on my company's website? =

Yes. It works on your own server, asks your database nothing and changes none of your pages. Until you switch the maze on, it tells nobody anything about your website. The copy you get from us asks twice a day whether there is a newer version. If something goes wrong inside it, WordPress carries on as if it weren't there. Deactivate it, and everything is as it was.

Want to see first what it would do? Choose "Only watch, and list them here" under Settings, Cantic Maze. It then shows who it would lock out, and locks out nobody.

= Can I lock myself out? =

Not in a browser in which you've opened wp-admin. The same goes for anyone else who may write on your website. Try whatever you like: your website doesn't get to see it, and it's never held against you.

In any other browser you're a stranger. Three different attacks within ten minutes lock that browser out for an hour. It may also be given a cookie that keeps it locked out for the rest of the day, or until you log in after that hour. Then use your own browser, or another one.

If you ever need it: `define('CANTIC_MAZE_OFF', true);` in wp-config.php switches the plugin off.

= Someone was locked out who shouldn't be. =

Press "Let everybody go" under Settings, Cantic Maze. And please tell us, because that's a mistake of ours.

= A program of ours no longer gets a list that it always got. =

Lists of people's details only go to browsers, and to programs that were there from the first day on. A program that comes later and isn't logged in is told to log in.

Is the list meant for everybody, such as a calendar with the email addresses of its organisers? Press "This is public" beside its address under Settings, Cantic Maze. Then every program gets it again.

= What does it write down about my visitors? =

WordPress shows you a text for your privacy policy under Settings, Privacy, Policy Guide. It says what is kept, about whom and for how long, the way you've set the plugin. You can publish it as it is.

= Does it work with a page cache? =

Yes, with a plugin's and with nginx's own. Whatever is made for someone who is locked out says that nothing may keep it. A page that a cache hands out before WordPress starts is one that any stranger gets.

One thing to know if you've told a service in front of your website to keep pages whatever they say. If someone who is locked out asks it for a page with several people's details, it may keep the "not found" that came back, and show that to others until it asks again.

= My website is behind a proxy of my own. =

The plugin finds that out by itself, from the pages you open in wp-admin, and with the maze on also by trying it out. If you know better, say how many servers stand in front: `define('CANTIC_TRUST_PROXY', 1);` in wp-config.php. Cloudflare needs nothing.

If nothing says who a visitor is, nobody can be locked out. Then each trick is refused by itself.

= Can somebody see that I have this plugin? =

Not from your pages: nothing of it is in them. On Apache and LiteSpeed, whoever asks for its files gets what they'd get for a plugin you don't have. On nginx, someone who guesses the address of its readme can open it, which doesn't help them. To hide it there as well, put this into your website's nginx settings:

`location ^~ /wp-content/plugins/cantic-maze/ { rewrite ^ /index.php last; }`

= Is there a command line? =

Yes, with WP-CLI: `wp cantic-maze status`, `wp cantic-maze on` and `wp cantic-maze off`. "on" switches the maze on, and waits until it's there. Run it as the user your website runs as.

= Does it work in a network of websites? =

Yes. Each website has its own settings, and whoever works on one is a visitor on the next. The maze needs a website with an address of its own. For one in a folder, such as example.com/blog, it can't be switched on. Everything else works there.

= Will it be in the way of our security scan? =

No. Scanners that publish their network addresses see your website as it is, holes and all: Qualys, Tenable, Trustwave, Invicti, Intruder, Detectify and Rapid7. Name your own in wp-config.php: `define('CANTIC_SCANNERS', '203.0.113.7,198.51.100.0/24');`

= Can I set traps of my own? =

Yes. Name addresses that nobody needs in wp-config.php: `define('CANTIC_TRIPWIRES', '/old-admin/,/export.csv');` A program that asks for one is locked out for a day, and a person in a browser after three different ones within ten minutes.

If code of yours already spots bots, it can say so with the filter `cantic_maze_is_attacker`. Whoever it says `true` for is locked out at once, unless another website may have had their browser ask for that. With `'always'` it counts then as well. Put it into a file in wp-content/mu-plugins, because it's asked before other plugins are there.

= Can I add addresses that are never touched? =

Yes, in the settings.

== Changelog ==

= 0.17.0 =
* **A whole office, while your login fails.** If WordPress told 25 people in one office within ten minutes that their password is wrong, all of them were locked out for an hour, and the right password didn't help. Now they're all back in within about two minutes once their passwords work again.
* **All your websites on one private page,** if you have the maze switched on for more than one. Say once where messages go, and get one message a week about all of them.
* **One more server in front of your website,** such as a CDN. If you had told the plugin how many there are, and don't use the maze, everybody could look like one visitor to it. Now it notices that.
* For websites in PHP that are not WordPress: Composer puts the plugin in with one line now. Without the maze, the website's own log says who was locked out, and why. A mistake in the settings file no longer switches the plugin off.

= 0.16.0 =
* **Forged logins.** Some plugins let people log in with a token that says who they are. If an attacker changes a word in theirs, or takes off its signature, that never reaches WordPress any more.
* **One person with several accounts.** Say somebody asks with one login for what belongs to another, with a tool such as curl. The settings page says so after three tries. Nobody is locked out for that alone. Browsers and apps are never judged by this.
* **Better fakes.** What's made up says the same things along with every answer as your own pages do, in the same order. Before, that could give it away.
* **If something in this plugin fails,** your website goes on and your visitor gets the page. There were gaps in that. A mistake in our check for updates could have kept your other plugins from updating, for example. Nobody has told us that it happened to them. Now we make the plugin's functions fail on purpose before each version, one at a time, and look at what your visitors get.
* If some of the plugin's files were missing, everyone with an account could read that in wp-admin, customers included. Now only those who can switch plugins on see it.
* When someone is locked out, the plugin asks your website what a stranger would see there. If that visitor had written your website's name in an odd way, the question could go to another server. They got nothing back from it. Now only your own server is ever asked.
* It asks by WordPress's own functions now.
* This page is written in plainer words.
* For websites in PHP that are not WordPress: they take the plugin with one uploaded file now, a PrestaShop as a module, and one that is kept in Git with one command. Whoever is signed in to the back office there is never locked out in that browser.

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
