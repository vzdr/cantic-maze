# Changes

## 0.17.0

This one is for people with many websites, and for PHP sites that use Composer. If yours runs well, there's no hurry.

**New**

- **One link for all your websites.** Your private page can now hold all of them. Say once where messages go, and every website you add later has that from the start. You get one message a week about all of them, and not one for each. Websites you have already can go on the list too, and their own links stay as they are. [How it works](docs/many-websites.md)
- **Many at once, from a script.** Give the command your list's link with `--list`, and each new website goes on it. Nobody has to answer a question.
- **New websites can start by only watching.** Switch that on once for your list. A website that joins then locks out nobody until you say so.
- **PHP with Composer: one line.** Run `composer require cantic/maze` in Laravel, Symfony, Drupal or any other project with Composer, and deploy. It works by itself, without an account. If you want to watch attackers on a private page, one more line connects your site. [How it works](docs/php.md#with-composer)
- **PHP without our server: your log says who was locked out, and why.** Until now only WordPress showed you that. [What you see](docs/alone.md#what-you-see)
- **`npx cantic-maze` works too.** It's the same command as `npx @cantic/maze@latest`, for everyone who leaves out the first half.

**Fixed**

- **One attacker with thousands of addresses.** It filled your private page with a row for every address, and your own system got a message for each. Now it's one row and one message, as soon as it asks for pages that only the maze can have told it of. Who is locked out hasn't changed. This is on our side, so every connected website has it already, whatever version it runs. [What your own system hears](docs/your-own-system.md)
- **Attack tools under the names they really use.** `ffuf` calls itself "Fuzz Faster U Fool", and ARTEX also goes by `artex-enrich`. The plugin only knew their short names, so it had to wait until they did something. Now they're locked out at their first request, and so are RedAmon, BugTraceAI and numasec. A phone app that happens to share such a name, like Hydra, isn't. Connected websites learn this by themselves within two days.
- **PHP without our server: who is who.** If nothing stands in front of your web server, a visitor could write into a request that they came through another one. Then the plugin couldn't tell who they were. It still refused each of their tricks, but it locked nobody out. Now it notices by itself that your visitors come directly. This is about PHP sites outside WordPress that run without our server.
- **PHP: a mistake in your settings file.** A comma too many in `config.php` took your pages down, and a missing one switched the plugin off without a word. Now your pages go on, the plugin only watches, and your log says what's wrong and where. The same goes for a setting or a word that it doesn't know.
- **PHP: an empty line in your settings file.** Whatever stood before or after the list in it ended up on your pages. Not any more.
- **PHP: `CANTIC_SITE_KEY=alone` with a key in `config.php`.** The plugin went on contacting our server. Now that word goes before whatever is in your files.
- **PHP on a full disk.** The plugin put about three warnings into PHP's log with every page. Not any more.
- **PHP that can't write into any folder.** The plugin has to remember who it locked out. Without a folder for that it did nothing, and nobody heard of it. Now your private page and your log say so. And it finds one more folder by itself: the one for uploads.
- **Node without our server: a hint that kept coming back.** The log asked you to say what stands in front of your site, also when you had said it already. And one visitor alone could set it off.
- **A folder that you use again.** Say you set up a website, emptied its folder, and put another website there. The command went on with the key of the first one, and didn't say so. Now it says which website it goes on with, and how to name another.
- **A file instead of an address.** `npx @cantic/maze@latest server.js` set up a website called server.js. Now the command stops and says what it needs.
- **An empty key.** In a script, `--key "$KEY"` with nothing in `KEY` set up a new website. Now the command stops and says so.
- **`--dry-run` that asked us something.** It says that nothing is sent anywhere. But if your folder had a key and you named a website, the command asked our server which website that key is for. Now it asks nobody.
- **A message about several visitors.** It said that all of them were hunting for a way in. One of them could be a customer who was locked out by mistake. Now it says that they were caught, and whom to look at. This is on our side as well.
- **A shared replay that could name your website.** You can share what an attacker did without saying which website it was. But some of the made-up files are called after your website, and the replay said which one was taken. Now it only says that a file was taken. This is on our side, so there's nothing to update.
- **A whole office, while your login is broken.** If your site told 25 people in one office within ten minutes that their password is wrong, all of them were locked out for an hour, and the right password didn't help. Now they're all back in within about two minutes once your login works again. It only happened where the plugin sees little more of a site than its login.
- **Cloudflare: logged out beside someone who followed many dead links.** Cloudflare runs your site's Worker in many copies. Say one person in an office followed dozens of dead links. Then colleagues with exactly the same browser could look logged out at other copies, for up to an hour. Now they stay logged in.
- **Cloudflare: a second website behind your Worker.** Say you gave the command only the address of the second one. Then the line you got didn't have the first one's key in it, and once you pasted it, nothing watched over the first one. Now the line has both, also if the first one's key came from its private page.
- **Cloudflare: `yoursite.com` and `www.yoursite.com`, with several keys in one line.** The Worker did nothing for `yoursite.com` if the line said `www.yoursite.com`. Only its log told you. Now both are the same website. To leave one of the two alone, write `yoursite.com=off` in the line.
- **Cloudflare: take one website out of the line.** Run `npx @cantic/maze@latest remove www.yoursite.com` in the Worker's folder, and you get the line without it. Until now `remove` took out the whole plugin there, whichever website you named.
- **Cloudflare: `wrangler` installed somewhere else.** Many have it for their whole computer, or at the top of their repository, and not among the packages of the Worker's folder. Then the command said that nothing there starts a server. Now the Worker's own settings are enough, such as `wrangler.toml`.
- **Cloudflare: taking the plugin out.** `remove` in a Worker's folder told you to deploy your website, and nothing of what to do at Cloudflare. Now it says to delete the route first, and then the Worker.
- **Cloudflare: a Worker in another folder.** Say you moved the folder, or got it anew from your repository. Then the command signed its websites up again, with new keys, and their private pages from before went quiet. Now they keep their keys and their pages. Name one of them in the new folder, and the others come along.
- **A large upload, where the plugin runs in front.** This is about containers and Linux servers. Some sites answer an upload at once, and go on reading it after that. In rare cases the end of it never got to your site. Now it does, unless that answer says `Connection: close`.
- **A new load balancer or CDN, if you run without our server.** Everybody who came through it looked like one visitor, for up to a day or until you changed the number. So one attacker could have had other people locked out. Now the plugin notices once five different browsers have come that way, and your log says what to set.
- **A website with a new address.** If you changed a website's address on its private page and ran the command again, it was signed up a second time. Not any more.
- **A website that our service doesn't have any more.** The command went on with its old key, and nobody heard of attackers there. Now it says so, and the same line signs the website up again.

## 0.16.0

This one is about getting the plugin into a site. That was too much work, and now there's a short way for each kind of site. If yours has the plugin already and runs well, there's no hurry.

**New**

- **Behind Cloudflare: one button.** Add your website on [maze.cantic.ai](https://maze.cantic.ai) and press **Connect Cloudflare**. We put the Worker in front of your site, whatever it's made with. If your site doesn't answer as before, we take it out again at once. [What you allow us, and what we change](docs/cloudflare.md#set-it-up)
- **Cloudflare takes us for a bot? One button.** If its bot protection is on, our server can't see your site, and there's no maze. Until now you needed a kind of rule that Cloudflare's dashboard hides from most people. Now **Let our server in** adds it for you. [How it works](docs/cloudflare.md#if-you-have-firewall-rules)
- **PHP without touching code.** For Joomla, Drupal, OpenCart and other PHP you upload one file, and your private page does the rest. Some sites on nginx need one line more, and the page gives you that. A PrestaShop takes the plugin as a module. [How it works](docs/php.md)
- **PHP in Git.** The same command as everywhere works there now: `npx @cantic/maze@latest yourwebsite.com`. It adds a folder and one line. If something is left to do, such as a setting on Vercel or two lines for your web server, it says so at its end. [More](docs/php.md#if-you-deploy-from-git)
- **A Linux server without Docker: one line.** Run it on the server. It works for a website in any language behind nginx, Caddy or Apache. You don't change your code, and there's nothing to deploy. It compares your pages before and after, and takes itself out if something is different. If a new version of your website listens at another port, it goes along. Until now this took three commands and an edit in nginx. [How it works](docs/any-language.md#on-a-server-without-docker)
- **No key to carry in PHP.** Your website gets it by itself once it's live, like on Node.
- **Your private page shows one way.** We look at your website first. Then you see the way that fits, with one button. The others are one press away.
- **The command finds your website.** Run it at the top of a repository, and it goes to the folder with your website by itself. If it can't put anything in there, it asks for your address and opens the page with another way.
- **Your address was a different one?** If your website sends its visitors on, such as from `yoursite.com` to `www.yoursite.com`, one press on your page puts that right. Your key and your page stay.
- **Seven more attack tools are known by name.** ARTEX, HexStrike and CyberStrikeAI are among them. If one says who it is, it's locked out at its first request. Most don't say it, and those are caught by what they do, as before. This comes to your site by itself, also with an older version.
- **The folders of AI coding tools.** A program that asks your site for `/.claude`, `/.cursor`, `/.vscode` or `/.mcp.json` is looking for keys. If your site has nothing there, that program is locked out at its first request.
- **One person with several accounts.** Someone makes two accounts, and asks with one for what belongs to the other. If they do that with curl, Python or a tool like that, you see it on your private page after three tries. Nobody is locked out for it, because a customer may have a program with several accounts. Browsers and apps are never judged by this.
- **Logins that your site never made.** Some sites log people in with a token that says who they are. Attackers change a word in theirs, or take off its signature, and hope that nobody checks. Such a request doesn't reach your site any more. A tool such as curl is locked out at the first one, and a browser at the third. [If your own tests do that](docs/limits.md#who-it-can-hit-by-mistake), name their address first.
- **Fakes that look like your own files.** Every site sends a few headers with each answer, such as what it's made with. Our fakes didn't have all of yours, and that gave them away. Now they say the same as your own pages, in the same order. So does your `robots.txt`.

**Fixed**

- **PHP: your own people are never locked out.** Whoever edits a shop puts scripts into pages, and that can look like an attack. In WordPress the plugin always knew who works there. Now it knows it in PrestaShop, Joomla, Drupal, OpenCart and Moodle, too. [How](docs/php.md#good-to-know)
- **Taking it out is safe in PHP.** `npx @cantic/maze@latest remove` also takes out the line you put in by hand, and our lines in `.htaccess`. If another file of yours still needs the plugin's folder, it changes nothing and shows you the line. It also shows what to take out of your Dockerfile.
- **The line for putting it in by hand does nothing once the folder is gone.** It was a `require` until now, and a site stopped if its folder was deleted first. If you have that one, run the command once, or put in [the new line](docs/php.md#by-hand).
- **PHP on Apache: the maze is there within seconds.** A new site could be connected, but its maze wasn't made yet. If you had closed your private page by then, that took a minute or longer. Now it takes a few seconds. You don't have to update for that.
- **Caught while our server restarts.** After each update of our server it takes some seconds until your maze is back. Somebody caught in that time was locked out, but you never heard of it. Now they're on your page, and you get the message. You don't have to update for that.
- **Your private links stay where they are.** The command keeps the links to your private pages on your computer. If several of them ran at the same time, as in a script, or your disk was full, some of those links could get lost. Now they can't. Did you run it with `sudo` once, and it hasn't known your sites since then? Now it gives you the line that puts that right.
- **Without our server, in PHP: what stands in front.** Our guide said to set `CANTIC_TRUST_PROXY=1` if that's nginx. In PHP that's wrong for the nginx that runs PHP, because visitors could then pretend to be somebody else. Did you set it? [Take it out](docs/alone.md#say-what-stands-in-front), unless something else stands in front of your web server.
- **Without our server: one server more in front than you said.** Some load balancers write down their own address too, such as Google Cloud's. If you counted one too few, all your visitors looked like one. Then one attacker could get other people locked out. Now nobody is locked out until the number is right, and your log says which one it is. If your nginx doesn't pass on who comes, your log gives you the line for that. In WordPress your settings page says what to change. [What to set](docs/alone.md#say-what-stands-in-front)
- **`off` means off in your code, too.** `CANTIC_HUNT=off` always worked. But `hunt: "off"` in your code, or `'hunt' => 'off'` in PHP's `config.php`, still locked people out. Only `false` worked there. Now a word counts there as it does in the setting.
- **Coming from `@cantic/decoy`.** That was our first name. On a Next.js site in plain JavaScript, `update` forgot to give one file its new name, and your next build stopped. Now it doesn't.
- **HTTPS that came later.** Did you set the plugin up while your website had no HTTPS yet? Then your page said "not connected" as soon as it had some. The plugin itself went on. Now we notice by ourselves, and nothing is left for you to do.
- **A website without HTTPS.** Type its name, and it's found. Until now you had to put `http://` in front of it, or nothing answered. And if we can't get through because of your certificate, we now say what's wrong with it.
- **Containers that get another address.** This is about sites where the plugin runs inside the container, in front of another language. If the container moved to another network while it ran, nobody from outside got through until it was started again. Now it notices by itself.
- **A site started by hand.** Start a Node.js site in a terminal, close the terminal, and Node ends your site at the second line that anything prints. The plugin's lines can no longer be the ones that do it.
- **A log that nobody reads.** This is about sites where the plugin runs in front, in a container or by hand. If the program that reads its log went away, your site carried on, but the plugin kept one processor core busy for good. Now it just goes on.
- **A form sent at the wrong moment.** This is also about sites where the plugin runs in front. Whoever sent something at the very moment the plugin was stopped or updated could lose it. Now everyone who's already there gets an answer first.
- **If something in the plugin itself fails.** Your site goes on, and your visitor gets the page. That was always the idea, but there were gaps. On Cloudflare a visitor could have seen an error page, in PHP an empty one, and a Node.js site could have stopped. In WordPress, a mistake in our check for updates could have kept your other plugins from updating. Nobody has told us that it happened to them. Now we make the plugin's functions fail on purpose before each version, one at a time, and look at what your visitors get.
- **WordPress: a notice for the wrong people.** If some of the plugin's files were missing, everyone with an account could read that in the admin area, customers included. Now only those who can switch plugins on see it.
- **WordPress: one line for each attacker.** Someone who's stuck in the maze asks for hundreds of things. Each one was a line of its own under **Caught recently**, and pushed everybody else off the list. Now it's one line that says how often.
- **WordPress: plain words.** The settings page, the notices and the text for your privacy page say the same as before, but you can follow them now. On your private page, **Hold what is caught hunting** is called **Hold attackers**.
- **Next to a VPN.** On a computer with a VPN, the same plugin could keep visitors waiting for eight seconds after a start.
- **Your home page in `robots.txt`.** Some sites have no `robots.txt` and show their home page there. On Cloudflare, our lines ended up in the middle of that page.
- **PHP: our question stays on your server.** When someone's locked out, the plugin asks your website what a stranger would see there. If that visitor had written your website's name in an odd way, the question could go to another server. They got nothing back from that, but it shouldn't happen at all. Now only your own server is ever asked.
- **PHP: a login where there is none.** If someone who's locked out tried to log in at a page that doesn't exist, they were told "Sign in first". Everyone else got "not found". Now they get that, too.

**Did you write your own Worker around `createMaze`?** There's [one more thing it can tell the plugin](docs/cloudflare.md#if-your-own-worker-takes-things-off-a-request-first), and it's half a line. Without it the fakes still lack your headers.

## 0.15.2

Nothing changes for your visitors. If 0.15.1 runs well on your site, there's no hurry.

**Fixed**

- **PHP sites on an old PHP.** This is about PHP sites that aren't WordPress. The plugin needs PHP 7.4. On PHP 7.0 and older it took the whole site down. Now the site goes on without the plugin, and its log says why.
- **Your own system hears of everyone in a browser who's locked out.** This is for you if you ticked **Tell it of everybody who is caught**. If two people were locked out within six hours, the second was only counted in `hunters`. Now each of them comes as a `hunter`. You don't have to update for that.

**New**

- **Single events or a summary?** Every message to your own system now has `"summary"` in it: `true` if it only sums things up, `false` if not. So you can [sound an alarm for single events only](docs/your-own-system.md#when-you-get-a-message). You don't have to update for that either.
- **Stuck? Leave your email address.** When one of us is there to help, the installer asks for it at the very end, and your private page has a field for it. We then write to you about your site, and never a newsletter. You don't have to, and you can take it back on your page. [What we do with it](docs/privacy.md)
- **"May we count you?"** The installer asks that if you run the plugin [without our server](docs/alone.md). Only a yes sends anything: the version and the word "alone", once.

**Did you write your own Worker around `createMaze`?** Our page now names [two more things it has to do](docs/cloudflare.md#if-your-own-worker-takes-things-off-a-request-first). Without them nobody may notice guessed passwords, and a locked-out browser is back in on another network.

## 0.15.1

This one is about your own visitors. We went through everything that pages, phones and offices do by themselves, and fixed the places where the plugin got in their way. Please update, also if you don't use any of the new settings.

**Fixed for everyone**

- **Missing pictures.** This hit sites that show pictures only to people who are logged in. If about 15 people on a page had none yet, the pictures of the others vanished too, for an hour. That was so in older versions as well. In 0.15.0, pages that the browser had fetched ahead showed the login page instead.
- **Lists that ask for many things.** Say a page asks for a certificate for each of 30 courses, and there are only a few. Whoever opened it could be logged out for an hour. Now such questions count as one.
- **Logging in at an office where someone was locked out.** In many offices everyone has the same browser. With a password, only a few of the others could log in within an hour. Through Google, with the company's account or by a link, nobody could. Now they all can. On Cloudflare and in WordPress you don't have to do anything for it. On Node and Next.js, for logins without a password, [name the cookie](docs/settings.md#which-cookie-says-whos-logged-in) that says who's logged in. [What it can't do](docs/limits.md#who-it-can-hit-by-mistake)
- **Staying logged in there.** On Cloudflare, colleagues could be logged out if your site renews the login with every answer. Laravel and Rails do that. Now they stay in.
- **Videos and apps in the same office.** If someone was locked out in their browser, videos that need a login stopped in Safari for everyone there, for half an hour. So did other people's apps, and live connections (WebSockets) in Chrome. Now it only hits the browser that did it, and programs that go by its name.
- **Internet Explorer mode in Edge, and older televisions.** One strange link was enough to be locked out, for a day. Now they're like any other browser: three things within ten minutes, for an hour.
- **A login cookie with an ordinary name.** We mark an attacker's browser with a cookie of our own. On a few sites it can have the same name as your login cookie, such as `session`. There, colleagues of someone who was locked out could be logged out, too. Now we go by what's in it, not by its name.
- **Cloudflare Access.** Whoever logs in there counts as logged in now, also if your site has no login of its own.
- **On Cloudflare,** a tab that someone had left open could keep colleagues logged out while one of them was locked out.

**Fixed for `CANTIC_DECOYS`**

- **What your pages look for by themselves is yours.** Some apps ask for `/config.json` on every visit and do without it. In 0.15.0 they got a made-up file if it was on the list. Now they get your site's own answer, and it counts against nobody. That goes for offices whose proxy changes what browsers say, too. Your log tells you once if a page seems to ask for an address on your list. Scanners can say they're a page, too. So for names that no page loads, such as `/db.sql`, we don't believe it.
- **Your own people come first.** If someone is logged in and your site has a page at such an address, they get it. Before, a site that sends every stranger to the login couldn't be asked, so its staff got a made-up page. If your site has nothing there, they see just that, and stay logged in.
- **No made-up login page for people.** The first admin address on a list gets one. Someone with an old bookmark could have typed their real password into it. Now only programs get it, never a browser.
- **Nobody waits for it.** In a new copy of your site, such a request waited for our server, up to a second and a half.

**If you wrote your own Cloudflare Worker** around the plugin and take the login cookie off first, please read [what that does to people who are logged in](docs/cloudflare.md#if-your-own-worker-takes-things-off-a-request-first). A few lines fix it.

**Our server**, for every version of the plugin

- **Less noise in your own system.** You can pick how deep somebody has to get before it's told. Pick the hidden area, and you don't hear of every scanner that only asks for `/.env`. One switch sets it for all your websites. Every message also says how deep they are. [More](docs/your-own-system.md#how-deep-somebody-has-to-get)
- Part of the fixes above works with older versions, too. `/config.json` isn't bait any more unless you put it on your list.

## 0.15.0

Most of this comes from people who read our code, use it and wrote to us. Thank you.

**On Cloudflare, colleagues stay logged in.** In an office, everyone may have the same browser at the same address. When one of them was caught, the others were logged out too, for up to an hour. Only the copy of your Worker that had seen it could tell them apart. Now all of them can.

**After an hour, a browser is free again.** On some sites the cookie by which we know an attacker again counted for a day. That hit the next person at the same computer as well.

**The maze goes on from day to day.** Its made-up company has open tickets now, and somebody closes them. Its servers get their updates at night. Once a week the team meets and writes down what's done and what isn't. An attacker who comes back tomorrow finds that things have moved on.

**New settings.** None of them changes anything until you set it.

- **`CANTIC_DECOYS=/db.sql,/backup.zip`** gives addresses that your site doesn't use to the maze. Our server doesn't ask your site about them, whoever asks for one is caught, and some get a made-up file. [How it works](docs/your-own-traps.md#addresses-your-site-doesnt-use)
- **`CANTIC_START=wait`** is for Cloudflare and other hosts that start many copies of your site. A new copy doesn't know yet who's locked out, so until now a locked-out attacker could see your real site there for a moment. With this, the first visitors wait until it knows. [More](docs/cloudflare.md#the-first-visitors-of-a-new-copy)
- **`CANTIC_LOGIN_COOKIE=session`** tells the plugin which cookie says who's logged in. That's for sites where people log in with Google, by a link, or around the plugin. There, another browser was enough to be back in. Now the login itself stays locked out. If it was stolen, its owner's browser forgets it, and they log in again as always. [How to pick it](docs/settings.md#which-cookie-says-whos-logged-in)
- **`isAttacker` can return `"always"`.** Until now it never counted if another website had sent the visitor there. That protects people who open a bad link, but a script can claim the same. With `"always"` it counts wherever they came from. [When to use it](docs/your-own-traps.md#your-own-code-knows-better)

**`npx @cantic/maze check`** also takes the whole line with the keys of all your websites. So you can run it after each deployment. It ends with an error if one of them isn't fine.

**Fixed**

- Many browsers load the links on a page before anyone presses them. WordPress and Cloudflare ask them to. So three bad links in the comments could lock out a reader who had pressed none. Now that counts as the page's doing, not the reader's.
- A script that claimed "another website sent me" was locked out only at the copy of your site that had caught it. The other copies didn't hear of it, and neither did you.
- If you wrote a list in your code as one text, such as `scanners: "203.0.113.7"`, the plugin could switch itself off without a word. Now it takes both.

**Your private page**, for every version of the plugin

- "Only watched" was a bad name. It sounded as if nothing happened at those addresses. In fact, a scanner that asks for one is locked out at once. There's just no fake file there. Now the page says so.

**Our server**, for every version of the plugin

- **Fixed:** if your firewall refused our questions for a while, our server could take your own login page for an address that isn't there. The plugin then left it alone and didn't count wrong passwords there, for up to a week. That could happen on WordPress, at `/wp-login.php`. Now such an address is only bait if your site plainly says that it has nothing there.
- **Fixed:** what your firewall had refused while we made your maze came back only a week later, except for `/.env` and the Git files. Now all of it comes back once the firewall lets our questions through. **Check the maze** does it right away.

## 0.14.0

**Fixed on every kind of website**

- Someone whose lock had run out could be locked out once more, for one request. It happened at a copy of your site that had had no visitors for some time, because that one still went by an old list. Now this one visitor waits a moment for the new list. Nobody else does.

**Cloudflare**

- **Your own code can ask whether someone is locked out:** `await maze.isHeld(request, env, ctx)`. That's for addresses that go around the plugin, such as a sign-in with SAML. The request isn't checked, counted or sent anywhere. [How to use it](docs/cloudflare.md#if-some-addresses-go-around-the-plugin)
- **Fixed: every page was an error** in a Worker whose compatibility date is from before March 2023. If you put the plugin into an old Worker, take this version.
- A Worker starts faster, above all one that stands in front of many websites. Each website after the first now takes about half the processor time it took before.
- A Worker can have keys for more than fifty websites. Cloudflare takes 5 KB in one secret, so there can be more of them: `CANTIC_SITE_KEY_2` and so on. The installer splits them for you.
- If your own code calls the plugin and leaves out `ctx`, the Worker's log says so. Without it, Cloudflare stops the plugin in the middle of its work.
- **Check the maze** tells you if your plugin starts from nothing with every request. Then it forgets at once whom it has caught, and locks nobody out. [What to look out for](docs/cloudflare.md)

**Your own traps**

- The docs now say [what someone sees at a trap](docs/your-own-traps.md#what-they-see-then), and how to have it lead into the maze.
- They also say why addresses belong into `CANTIC_TRIPWIRES`, and not into `isAttacker`: in an office, one visit in a browser could lock out everyone with the same browser.

**Your private page**, for every version of the plugin

- Alerts to [your own system](docs/your-own-system.md) can carry headers, such as a token for Amazon CloudWatch.
- Your own system can get a message for everybody who is caught, with fields it can read.
- If someone in a browser tries one attack, that's refused, but it doesn't lock them out yet: they may only have opened a bad link. The message called them a program and didn't say why they weren't locked out. Now it does, and so does your private page.
- A long list of websites can be scrolled and searched.

**Our server**, for every version of the plugin

- If your firewall turned our server away at `/.env` when you signed up, your site had no bait there for up to a week. Now the bait comes back by itself once the firewall lets our questions through, or right away with **Check the maze**. The check says so too. Before, it blamed your website.
- If you have many websites, we ask only a few of them at a time. After an update of our server, we used to ask all of them at once.

## 0.13.0

Nearly all of this comes from people who wrote to us in the first days, here and on Reddit. Thank you. (0.12.0 never went out: this has all of it.)

**It goes by the login now, and not by the address.**

- A bot with a real login that changed its address with every request looked new each time. It could read 60 records out of 60. Now it gets ten, and its login is locked out from every address. One that logs in again before every record [still starts anew](docs/limits.md#what-can-get-past-it).
- Someone on the same network as an attacker, with exactly the same browser, could see your site logged out for up to an hour. Now their own login counts, and whoever has none can log in.
- If a login is stolen and the thief attacks with it, it stops working for both. The owner logs in again.
- Someone who opens more than ten orders in ten minutes through your front end, a till or an app isn't stopped any more. Only curl, Wget, PowerShell and Python scripts are counted.

**Your own traps lock attackers out.** Name addresses that nobody needs, such as an admin page that you moved: `CANTIC_TRIPWIRES=/old-admin/`. Whoever asks for one is caught. Or let your own code say who is an attacker: `isAttacker: (request) => ...`. From then on they're logged out, whatever they ask for, and nobody tells them. [How to set it](docs/your-own-traps.md)

**One Cloudflare Worker for all your websites.** One line sets it up: `npx @cantic/maze www.yoursite.com app.yoursite.com`. Each website has its own key and its own private page. [How](docs/cloudflare.md#one-worker-for-many-websites)

**All your websites on one page.** If you have more than one, **All websites** on your private page lists them: which ones lock attackers out, which only watch, who was there today, and where something needs you. Type in one address there, of Slack, Teams or your own system, and you hear of all of them in one place.

**Before you switch the lock on, you see whom it would have hit.** As long as you only watch, your private page says how many visitors the lock would have caught in the last seven days, and whether one of them came in a person's browser. Look at that one first. [Watch first, then lock](docs/watch-first.md) takes you through it, with a note for your own change log.

**Nobody is locked out before the plugin knows that you want it.** You may have chosen on your page to only watch. A copy of your site that started while our server was down didn't know that, and locked out what it caught. That was wrong. Now it goes by what you chose before. If it doesn't know that, it only watches. With `CANTIC_HUNT=on` it locks out in that case too.

**You hear of everybody in a browser who is locked out.** Somebody who is locked out by mistake sees no error, so they won't complain to you. Now you get a message, and it says what to do.

**You can try it on your own computer.** `npx @cantic/maze demo` starts a small shop full of holes twice, with the plugin and without. Type `go`, and two customers and five attackers come to both. You see what each of them gets. [Three more examples](examples) start with Docker.

**You can run it without our server.** `npx @cantic/maze alone` gives you the lock and nothing else. It never contacts us or anyone. [What's different then](docs/alone.md)

**It's harder to tell that you were caught.** The cookie that we recognise an attacker by had a name that anyone could read in this code. Now it has another name and another look on every website.

**It sees password guessing on every kind of site.** Until now it only did where a wrong password was answered with an error code, at an address like `/login`, and by somebody who opened nothing else. Rails, Django, Laravel, Spring, ASP.NET and most sites in PHP show the login page again, or send you back to it. There all 60 of 60 guesses went through unnoticed. Now a script is stopped after ten, and a browser after twenty-five. From then on even the right password gets them nothing. A whole company that logs in through one front end isn't touched.

**If our server can't be reached, the lock is complete all the same.** Until now it caught only programs then, and left browsers alone, because it didn't know which of them were search engines. Now it brings that list along.

**The maze stays out of folders that go somewhere else.** One of the first websites had a proxy of its own at `/c/`, and our server put the maze right there, behind a door that led nowhere. Now it looks first where the plugin is asked. You can also name folders to stay out of, with [`CANTIC_NEVER`](docs/settings.md). If you change something later, "Check the maze" moves it.

**Sites with a page at every address get their bait too.** Many apps show the same page for every address, with something new in it each time. Our server took each of those for a real page, so there was no bait and an empty private page. Now it tells them apart. Where no bait fits at all, everything else works, and your page says so.

Also:

- **Cloudflare:** your pages go out exactly as they are. Before, the plugin added hidden links to them. There's [a page of its own](docs/cloudflare.md) on standing in front of any website, and on what Cloudflare's free plan does after 100,000 requests a day.
- **Firewalls:** the addresses that our server comes from stand at [maze.cantic.ai/ips.txt](https://maze.cantic.ai/ips.txt), with [a rule for Cloudflare](docs/cloudflare.md#if-you-have-firewall-rules).
- **Settings** count with quotation marks around them too, as some tools hand them on from a file. If `CANTIC_HUNT` is set to a word that the plugin doesn't know, it only watches, and your log says so.
- **The installer** never showed a Cloudflare Worker its key, and told other Node servers to set one that they get by themselves. Both were wrong.
- **Things that are asked for by a long code,** such as the layers of a Docker image or what a build cache holds, are often not there. That counts against nobody any more.
- **We put it in front of Gitea, Nextcloud and Vaultwarden** and used them with their own programs. [What worked, and the one thing that didn't](docs/alone.md#in-front-of-apps-you-host-yourself)
- `npm run compare` writes down [every request and every answer](demo/log.txt), with the plugin and without.
- `npx skills add vzdr/cantic-maze` teaches an AI assistant how to set it up.

## 0.11.0

- **It works for a website in any language.** Ruby, Python, Java, Go, .NET, Elixir, Rust: the plugin stands in front of it as a small server of its own, passes every visitor on as they came, and every answer back. The one line that sets it up on Next.js does it there too: it goes into your Dockerfile, and otherwise it says what to add for Docker Compose, Kubernetes, nginx, Caddy, Traefik or Heroku, in the words of your own files. The container is `ghcr.io/vzdr/cantic-maze`, for Intel and ARM, and it brings all it needs. [How it works](docs/any-language.md).
- **Your website comes before its guard.** If what stands in front ends again and again, cannot be started, or does not understand what your website speaks, everybody is passed on unseen and the log says so. Before it went out, two AI reviewers had one job, to break it: one took the server in front, the other the installer. They found more than forty faults. We mended them, and there are tests now for those that could have hurt a website: a visitor who leaves in the middle of an upload, a machine that stands still for a second, a port that is still taken, no room for another process.
- **It reads how your website is really started.** The script that comes with Rails still prepares the database, a queue worker from the same image is started as it is, and a `command:` in your Compose file is changed as well. What it cannot be certain of it leaves alone, and says why. On 249 Dockerfiles from public projects and 63 made-up ones it either went in and came out again to the letter, or said why not.
- We used Redmine, Gitea, Grafana, Jupyter, the samples that come with Tomcat and ASP.NET, and small websites on Django, FastAPI and Flask once directly and once through it, and compared every answer. Nobody was held, and two things were found that are mended on every website: whoever is signed in may give something a title such as "SQL: ' OR '1'='1", and look for a phrase between quotes, and a form of JavaServer Faces, which sends back a thing of Java's that the website itself has written, is taken for what it is.
- **Your website is guarded from its first request on.** Until now nothing was, until it had got its key. Now the plugin makes one up for itself for as long as that takes. There is no maze yet then, and what hunts is shut out all the same.
- A website that runs in several processes on one machine is told from one that does not. Node hides that from its programs, and what we looked for was never there.
- **The maze looks like your website.** One on Ruby on Rails, Django, Spring or .NET shows what it is built with in its cookies and forms. The settings, the project, the log and the errors in its maze are now those of a website built with the same. A maze that is there already stays as it was seen.
- The same scenes were played against ModSecurity with OWASP's Core Rule Set, and [the results](RESULTS.md#beside-a-firewall) say what a firewall does and does not do. `demo/beside.mjs` plays them against any other.
- The demo shop is there once more in Python, with the plugin in front of it: [RESULTS.md](RESULTS.md) has a column for it.

## 0.10.1

- **It has one name now: Cantic Maze.** The package is `@cantic/maze`, and was `@cantic/decoy` until today. Where that one is installed, `npx @cantic/maze@latest update` gives your website the new package and every line that loads it the new name, and takes the old one out. Your key and your private page stay. In your code `decoyNode`, `decoyServer`, `decoyFirst` and `withDecoy` are `mazeNode`, `mazeServer`, `mazeFirst` and `withMaze`.
- **A form that is compressed in two pieces is read to its end.** The newest version of Node, and Cloudflare, open the first piece and nothing else, or nothing at all, while Express reads both. So in front of Express a Worker let a trick through that was packed like that, or that had a few empty bytes after it. The plugin opens such a thing by itself now. We found it an hour after 0.10.0 went out, because the tests here ran on a newer Node than ours.
- Koa opens a compressed form whichever way it says that it was compressed. So does the plugin.
- **There is no key to set any more.** Until now everybody had to put `CANTIC_SITE_KEY` where their website runs, and the first person who set it up like any newcomer did not, because nothing said so clearly. Now the installer leaves a number in your code that is no secret, and your website [gets its key by itself](docs/how-it-works.md#6-how-your-site-gets-its-key) once it is live. Nothing secret is saved in your folder. A key that is set by hand comes first, as before, and `CANTIC_SITE_KEY=off` switches the plugin off.
- **Setting it up says what to do next, and nothing else.** The installer names the website that it found in the folder, opens your private page by itself, and ends with the one step that is left: which files to commit, and to deploy. The page says the same, and goes on by itself once your website is live.
- A website that sends its visitors on from `shop.com` to `www.shop.com` is signed up by the address they end up at. Before, you were told to start over with the other one.
- **The address in the command decides.** Whoever ran the installer with a wrong address first kept that one for good. Now the last one counts, and the website gets a key for it. Whoever pastes the example from our page is asked for their own address.
- Where a Cloudflare Worker is set up, you are told of `nodejs_compat`: only with that can it read a form that was compressed with Brotli.

## 0.10.0

- **The first request counts.** Until now something had to show itself before it was shut out, so an attack that was right at its first try got through. Now what is sent with a request is looked at as well, on your own machine: forms, files' names, JSON, XML and GraphQL. A trick in it never reaches your website. Of 73,924 recorded requests with a known trick in them, 36 in 100 were recognised one by one before, and 97 in 100 are now, when a program sends them.
- **A form is read in every way that a website could read it.** Compressed, in letters of two bytes, under the name of a picture, with the trick behind 200,000 letters or sent three seconds late: we wrote the same field in 123 ways and sent each to Express, multer, busboy, formidable, multiparty, Koa, Fastify, Hono and what Node has itself. None gets past the plugin. Nothing of an ordinary upload waits longer for it. `npm run readers` sends all of them again. On Next.js 14, 15 and 16 and in Cloudflare's own engine it is the same.
- **It works behind a server that says nothing of its visitors.** What reached your website from its own machine or a private network was never judged, and behind many an nginx or load balancer that is everything there is. Now a trick is refused there as well. Nobody can be held until your visitors can be told apart, and your page tells you how that is done. Once it is known what stands in front, your own programs inside are left alone, as before.
- A search box, a name or a title is looked at too, and counts where a trick is all that stands there. So does the name of a field. In the place of a key a trick is seen whoever shows it, and in a cookie or another header where a program sends it.
- **Your real visitors were played through it, a million requests of them.** Others recorded what 692 people's browsers sent to well-known websites. Version 0.9.0 shut out 18 of those people. This one shuts out nobody, and refuses 8 of the 1,040,242 requests. What went wrong: a trick was seen in `---`, in "boys'", in what a page says of its own buttons, and in ordinary Korean, Chinese and Japanese letters on older websites. `npm run real` plays all of it again.
- 51 million titles of Wikipedia articles, in twelve languages, were typed into a field as well. 32 would be refused, and all of them are names of system files or pieces of an attack. `npm run titles`.
- **Tried on other people's work.** Before it went out this version was put in front of the tests of Node itself and of more than forty libraries, sixteen versions of Next.js from 13.5 to 16.5, forty-seven plugins for WordPress, and a dozen grown applications such as Ghost, Directus, n8n, NocoDB, Parse Server and Etherpad, each with it and without. Thirty million links from all over the web and sixty made-up days with 200,000 visitors were played through it as well. The next twelve lines come from that.
- **Nobody is held for your website's own fault.** A new version that is broken for some minutes, an old app that asks for what you took away last year, thirty colleagues whose sign-ins ran out over the weekend, a partner's system that asks for things that are gone: none of that adds up to a hunt any more. If the plugin was wrong about somebody, it lets them go by itself once others are told the same.
- **A front end on a server of its own is no hunter, with a key or without one.** It asks your API for whatever its visitors ask it for, dead links, odd searches and every scanner's guesses along with them. What one of them tries is refused, and the others get what is there.
- **People with your app on one mobile network are not taken for one who guesses.** Thousands of telephones have one address there. Where a broken version of your website forgets all of their sign-ins at once, they sign in again, and that is all.
- Somebody who is held for a colleague's doing is let go by their own sign-in, as soon as your website takes it, and so is a system with a key of its own. They notice nothing.
- Whoever is held sees your website with all that its pages are made of. Before, a script of more than half a megabyte was kept from them: an application of one page stayed empty, and nobody could sign in there to end it.
- Git, package registries, file servers and calendars go by the plugin like browsers do. They speak more of HTTP than browsers, ask without a sign-in first, and look for things before they put them there. A Mac looks for `.DS_Store` in every folder it opens, and is no intruder for that.
- A piece of a page that is meant to run in other people's browsers counts in a form that somebody fills in who is not signed in, whoever sends it. Before, it was enough to say that one is a browser. The code of a film, a song or a map in such a form is none.
- A list that is named for people or their orders, and that nobody in a browser was given any of in a week, is kept back by itself, and you are told. Before, the first who asked for it in a browser got it.
- Real links with an odd end, on some sixty of 344,000 websites, were taken for tricks. They are not any more.
- Nothing that somebody sends keeps your website busy: long names, thousands of odd letters, data that is only written like JSON and what comes out of a small packed file are read once. Every pattern the plugin looks for is tried with the texts that are hardest for it before a version goes out. Whoever is new on your website costs a third of what they did.
- What your website answers a tool goes out in the same moment in which it is said. Before, short answers could come a second late on newer versions of Node. A chat begins with its first word.
- On Next.js 15.5 photos and documents arrive whole. Before, whatever was larger than some 100 KB could end in an error. And an app's live connection goes on where your website hands it to a server behind it.
- We can have the plugin hold nobody, on every website that is connected to us, within a minute or so: for the day on which a version of ours turns out to be wrong about people.
- Somebody who is not signed in puts no program on your website any more: not through a form for pictures, not under a name such as photo.phtml, and not in the place of a form.
- **Doors that stand open.** Most of what is stolen from websites is handed out by them. The plugin notices when an address of yours gives people's details or a key to whoever asks. How to reach your shops, halls and offices is there for everybody, and it tells that from how to reach your customers. You are told at once, and one press on your page shuts it for everybody who is not signed in, without a change to your code. From the second day on a tool that is not signed in gets nothing there anyway. In the first day the plugin learns which programs of your own read there, and goes on letting them.
- Where something hunted, such a door is on guard for a day, whoever comes next and under whatever name. A list that people in their browsers are given on your pages stays open to them, however many hunt there.
- Somebody who signs in with a name and a password and then reads one person's record after another with a tool is stopped after ten, and after four where something hunted before. A system with a key of its own, or one that fetches a token, is not.
- What is done with a sign-in is held against that sign-in alone. A thousand people may use the same app from one address, and a partner's system is refused one request for one odd word and only held at the third. Before, one such word shut it out for a day.
- An app that goes on trying last year's password is not taken for somebody who guesses any more, however often it tries. And a partner's system goes on with its key where something else hunts from the same network address.
- A key that somebody made up, shown often enough on pages that everybody may see, kept a tool from ever being held. It does not any more.
- Forms arrive on AWS Lambda behind `serverless-express` as well. Before, your code could find nothing in them with the plugin in front.
- With `CANTIC_HUNT=watch` your private page and `check` say that nobody is held. Before, the page spoke of holding all the same.
- `remove` takes the plugin's own file out after every formatter. Before, one that keeps its lines short made it leave a piece behind, and the website could not be built. What you made a part of your own code is left whole and named to you, and your site key is no longer shown.
- A link with an odd word in it is one thing, however many requests a page makes of it. Before, it could cost somebody their sign-in for an hour.
- Whoever is signed in may name files and programs of their machines, and keep whole database questions and programs.
- The lock holds without us. While our service cannot be reached there is no maze, and what hunts is shut out all the same, also right after your website was started.
- A hole that became known this morning can be kept from every website by newer signs alone, within the hour and without an update. The first one is in: the hole in React's server functions, CVE-2025-55182.
- The installer and `check` ask npm whether your version of Next.js has a critical hole, and say so before anything else. No plugin can stop those.
- A server of your own that asks on behalf of many visitors is never held for what one of them does. The plugin remembers which servers those are for a month, on every copy of your website and after a new start, on Vercel and with the older kind of proxy file too. Before, one visitor who hunted could shut out all of them.
- An address inside an address is read by its own fields: what somebody searched for on your website stays a search when your statistics are told of the page.
- The Cloudflare Worker is played through in Cloudflare's own engine now, with the same visitors as the others and the same results. Before, that was only tried out in a stand-in.
- A trick that is written in an odd way, with a dot or a slash in more bytes than it needs or in text that is not UTF-8, is read as a server would read it.
- On a website with its languages in its settings for Next.js (`i18n`), the start page of each reaches the plugin as well. Before, nobody asked it there. `update` puts that right, also where the plugin stands in front of a proxy file of yours.
- The installer stops before it changes anything where the plugin could do nothing, or only harm. That is so where Next.js runs behind a server of your own that speaks HTTP/2: there it answers every request with an error as soon as a website has a proxy file. It is so where a website lives under a path of a larger one, however that is written, and where nothing runs in Node.js: in an app for phones, a library, a website that Astro, SvelteKit, Docusaurus or VitePress makes into plain files, or one of SvelteKit's or Astro's on Vercel, Netlify or Cloudflare.
- On Next.js, what people send to an API of yours arrives whole up to the limit as well, and not only files from a form. Before, Next.js cut off all beyond 10 MB there without a word to anybody.
- **Every server in Node, with one line.** `import("@cantic/decoy/start").catch(console.error);` in the file that starts your server has the plugin in front of whatever web server your program starts: Koa, Hono, Nest, Fastify, SvelteKit, Nuxt or your own, over HTTP, HTTPS and HTTP/2. The installer puts it in where it is certain which file that is, and `remove` takes it out. Your website starts without it where the package cannot be had. Of Node's own tests for its web servers, 916 files on Node 26 and 778 on Node 25, all but one say the same with it as with `app.use(decoyNode())`. That one asks for the memory of a request to be free in the very next moment. It is, a moment later.
- For a server that is nowhere in your code, such as React Router's own, n8n or Directus, Node loads the plugin first: `node --import @cantic/decoy/start`. That needs the package in `node_modules` where it runs, or Node does not start at all.
- `decoyServer(answer)` makes one web server with the plugin in front of it. A Fastify plugin, as the README had it before, was never asked about most addresses.
- On Remix 2 whoever is held sees what a stranger would see. Before, every page was "service unavailable" for them, because Remix puts parts of its own in the place of Node's.
- A Cloudflare Worker that is your website itself, and not something in front of it, can have the plugin around its own answers: `withDecoy({ origin })` is given your settings and the rest of what Cloudflare hands a Worker.
- Where your website is only just started and the service has not seen it yet, the plugin asks for its list again after 2 seconds, then 4, 8 and 16. Before, it rested for half a minute, and `check` told you that something in front of your website was in the way of robots.txt. Now `check` looks again before it says so.
- The installer goes by your own tools. Where your website has Biome or Prettier, those put its files into your way of writing, and Biome says itself where it is to be left in peace. The word that keeps ESLint quiet is only there where your ESLint does find fault. A file of yours that they were content with before is put right by them, so that a build which begins with a check still goes through.
- The installer says more of what it knows: that mending a hole in Next.js is a step to another major version, which folder your website is in where this one has none, what there is for a website that is not in JavaScript, and that `remove` took the package out.
- An API that answers every address with something of its own has no robots.txt, and gets one. Before, the ways in were written below its JSON.
- Your `package.json` gets one line more, and `remove` gives it back to the letter. A package manager writes the whole file anew, with its lists in the order of the alphabet: that is put right now. So is a `.gitignore` whose last line has no end.
- On Next.js 13 and 14 any middleware file ends the live connections (WebSocket) that a rewrite hands on, or that a server of your own keeps. Where your code speaks of such connections the installer leaves them out of the matcher, but for where a middleware of your own runs. What that costs is in the README, under "What it does not do". Where a rewrite leads away and nothing speaks of them, you are asked.
- Still nothing about an ordinary visitor leaves your website. Of the doors our service is told the address, whether it gave people's details or a key, and what a tool calls itself. Not who asked, and nothing of what your website said.

## 0.9.0

- On Next.js the plugin now sees how your website answers, as it does everywhere else. On a server of your own it hears of it from Node. Where that cannot be, on a host like Vercel or with the older kind of proxy file, it sends on to your website what may be news, once, and passes the answer back. Before, somebody who hunts under the name of a person's browser was noticed there late or not at all: of twelve ways to hunt, three to seven got what they came for. Now none of fifteen does, on Node and on Next.js 14, 15 and 16.
- Setting it up is one line: `npx @cantic/decoy@latest yourwebsite.com`. It installs the package from npm by its name. Until now it came from an address of ours, and npm 12 no longer takes a package from an address: a website that has it that way is moved over by `npx @cantic/decoy@latest update`.
- `--dry-run` shows every change the installer would make, `package.json` and the lock file too, and makes none. `remove` takes out what was put in, also after a formatter has been over it. Whatever you changed yourself stays, with what loads it, and is named to you. Before, it could leave a website that did not start.
- The installer changes no function of yours any more. Your layout gets two lines, and a small file of the plugin's stands beside it. Before, it made the layout wait for something, and some websites could not be built after that.
- It asks git whether the file with your site key is kept out of your repository. Where it is in there already, it says so first of all, and what to do.
- Files that people send to a Next.js website arrive whole up to the largest size your own code speaks of, 30 MB at the least and 100 at the most. Before, it was 100 for everybody, and all of it is held in memory, whoever sends it.
- It works in a folder with a space in its name. Before, only the very first run did there.
- Where the package cannot be installed, the installer leaves your code alone. Before, it changed it all the same, and a website put live like that would not have started. A package manager that waits some days with anything new is not got around.
- A website that has a middleware or proxy file already keeps it, unchanged. The installer moves it to a file beside it and puts the plugin in front, so that logins, the API and pages behind a login are looked after too.
- `check` names the addresses of your website that the plugin is never asked about. Whoever is caught can still use those. Your private page shows them too.
- Scanners that look for holes with good intentions, such as the ones for payment cards, see your website as it is, by the network addresses they publish. No made-up file ends up in a report about you. Your own scanner you name in `CANTIC_SCANNERS`.
- Whoever asks for your website by its number and not by its name is shown nothing of the maze: maps of the internet are made that way.
- Somebody who is held and signs up is told that something in the form is wrong, in the words of the sign-in beside it. Before, the address was suddenly not there.
- Tokens, codes and mail addresses in an address are taken out before the maze service is told of a held visitor's request: in its query by their names, and in the address itself by their look, such as what comes after /reset-password/.
- Nothing you have under your API is asked for beside what your visitors ask for. Before, the plugin asked first whether there was anything at an address such as /api/jobs/invoices, and on some websites that ran the job once more.
- What a website tells an outsider is no word to somebody who may be signed in. Where it hides from others what only its staff may see, staff are shown it, and never the maze.
- People at the same network address as something that goes by another browser's name with every request stay signed in, if they were there before it.
- More is kept back from somebody who is held, where your website shows it to anyone: lists of people under names such as customer-list or getAllUsers, and what the usual databases say of a mistake.
- The word on the plugin's own questions to your website is worth something for two minutes, and is taken out before your code runs. Before, a page that shows all it was sent could show it to a visitor, who could have used it to get past the plugin.
- On a website put together from kept parts (`cacheComponents`), your pages are cached as they were before the plugin. The line it added to the layout had each of them made anew every hour. `update` puts that right.
- Somebody held is refused in the language your website turns people away in.
- On your private page you can let one visitor go: a customer's app that was caught, say. Whoever else is held stays so. Only something that has been quiet for so long that nothing but its cookie gives it away starts afresh.
- The installer finds its way in a repository of several packages: which package manager, which Next.js, which folder. It takes no word such as "uninstall" for a website's address, puts no older version in the place of a newer one, and stops before anything is changed where the plugin could never run: a website that is exported as plain files, an app without a server, a Next.js older than 13.1.
- The link to your private page is kept on your computer as soon as there is one. Before, it was lost when the installer was stopped halfway.
- The log says once when `CANTIC_SITE_KEY` is not set where your website runs. Without it the plugin does nothing: before, `createDecoy` with an empty key stopped a Node server from starting.
- Where the plugin does not see how your website answered, such as on Vercel, a request passes your proxy file twice only where its answer may be news. That was so for every request of an app with many users. A proxy of your own runs once, and what it gives along, such as a sign-in made new, arrives.
- The maze service asks your website once a week which addresses it has, and not every six hours.
- `CANTIC_LOG=1` writes down all that goes along with a question as well, such as the plugin's version.
- No page waits for the maze service any more, also where you put the hidden markup into your pages yourself (`tunnelsHtml`).
- At most four megabytes are read of anything the maze service answers. Something else that answers in its place, such as a company's own network, is told to you in the log.
- Files that people send are cut off by Next.js at 10 MB on a website with a proxy file. Whoever put the plugin in by hand is told so as well.
- When the maze service cannot be reached at the very first try, nothing is written into your log. It tries again by itself.

## 0.8.0

- Something that is held gets the answer that any stranger gets, from your website itself: the same words, headers, length and order, on Next.js 14, 15 and 16, on Express and on any Node server. We compare the two over some 150 requests in nine setups.
- On a Next.js server of your own, what goes through the plugin is written with the same capitals and in the same order as what Next.js answers itself, says how long it is where that does, and is compressed only where that is. Before, the headers came in small letters and by the alphabet, for programs that nobody holds as well.
- Nothing is added to your pages for it any more. The link that only a held visitor was shown is gone.
- What it sends to change something is refused in your website's own words. The maze service is only told of it. A sign-in is answered by your website, which is given one that cannot be right.
- An address under your API that is named like people's business, such as orders, customers or invoices, in several languages, is told to nobody who is held. Tables, redirects and pages of one record are looked at too.
- A link that works once is never opened before its visitor does. Payments, calls from other services, CORS preflights, mailed links, staff tools with keys of their own and people coming back from paying are left alone.
- An app that asks for settings you removed is not bait any more. Whoever only touched a name that sounds like something worth stealing may still sign in.
- A person's browser is held for an hour, and whoever used it is known by a cookie for the rest of the day. So a colleague with the very same browser is free again sooner.
- What is caught on one copy of your website is known on the others within half a minute.
- On Next.js, files that people send arrive whole. Next.js cuts off what is larger than 10 MB where a website has a proxy, and the installer raises that.
- The installer finds its place in files that load things over several lines, inside an `if` or in a function, and is not misled by what is commented out. It says so where the plugin cannot run: in a website that is exported as plain files.
- Websites in CommonJS work on Node 20 without a flag. HTTP/2, websites that listen at a file, and compressed answers are handled.
- Ordinary words are signs less often: names of products, filters, pictures two folders up, `javascript:void(0)`.
- On Cloudflare no page waits for the maze service.
- The maze is written anew. Its settings use the names your kind of website uses, its logs are quiet at night, its servers and buckets are called after a company and not by random letters, and an order is followed by its invoice the next morning. It is a different company for every website, as before.
- A file of the maze's is handed out the way your web server hands out a file. Whoever only asks about it is told how long it is, a part of it can be had, and somebody who has it already is told so.
- A page of the maze goes to a program without a header that was the same on every website. A person's browser still gets it, so that no saved password is filled in there.
- In WordPress and on every other website in PHP, something that is held gets a stranger's answer as well, from your website itself. We compare the two on eight small shops and two WordPress websites, inside Apache and beside nginx.
- A request of something that is held, with a form, a key or anything else in it that a stranger's does not have, does not reach a PHP website. That goes for code that reads past every plugin, too (`filter_input`, `getallheaders`). The website is sent a clean request in its place, from your own server. On a host that does not let a website open itself, whatever would change something is refused, and a request for a page is emptied as far as PHP allows.
- Carts and session data that a PHP website writes down at the very end of a request are saved, for everybody. Before, a cart like that never held more than one thing.
- Pages of Symfony, Laravel and Drupal inside Apache reach something that is held. Before, they never did.
- An answer of a PHP website that the plugin has changed says how long it really is.
- PHP hosts that forbid `curl_exec` are handled. The plugin asks for its list there in another way, and something that is held gets an answer.

## 0.7.3

- Something that was shut out is known again when it comes back under another address or name: by a mark it was given, by a link only it was shown, or by a key it took from the maze.
- What your website answers something that is held is looked through first. A list of customers, a password or the text of an error does not go out to it, even where your website shows it to anyone.
- Nothing a visitor says about itself lets it off any more. Whatever has the shape of a browser is counted as well, by higher bars.
- A program is held for its first sure sign, a person's browser for three different ones. A picture or a link that somebody planted never costs a person their own visit.
- What is made for something that is held says that nothing on the way may keep it, so no cache shows it to anybody else. An nginx that is told to keep pages whatever they say goes by it, too.
- There is much less bait, and it is not there to be believed. Whoever touches it has shown what it is.
- The signs to look for are one file, and newer ones arrive by themselves, signed and tried out first.
- There is a plugin for WordPress, and for every other website in PHP. It protects a website from the moment it is activated, by itself. The maze and the private page come with one press.
- Visitors are told apart behind a web server that puts their address in the place of its own and passes the header on as well.
- A new list from the maze service reaches the website within a second or two, not five minutes.
- On a Next.js host the plugin does not know, set `CANTIC_SITE_URL`. The plugin asks your website nothing at an address that only a visitor's request names.
- A size in inches is no attack, and the same value on ten pages is one thing and not ten. A header your host adds to every request, and dead links that people follow from elsewhere, hold nobody.
- A long page is read to its end before it goes out to something that is held. Addresses in every alphabet stay the addresses they are, also in `CANTIC_NEVER`.
- Letting everybody go also forgets what they were counted for.
- A private address in a forwarding header no longer keeps anything from being held.

## 0.6.0

- Search engines are never counted, never held and never shown the maze, by the network addresses they publish.
- A person is no longer held for a program on the same network that goes by the name of their browser. Old browsers, and services that call the website, are not held for what somebody else at their address did.
- Whoever is held only for being refused a lot may still sign in, and is let go once that works. An old sign-in that is refused everywhere counts once.
- A made-up key that was taken from the maze is recognised on the website's own addresses.
- `CANTIC_LOG=1` writes down everything that is sent to the maze service.

## 0.5.1

- Visitors are told apart behind servers of the website's own on any hosting, with nothing to set.
- Ways into the maze are left in a page's source the way developers leave things behind, not as hidden links.

## 0.2.2

- The first published version.
