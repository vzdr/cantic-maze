# WordPress, shops and other websites in PHP

Pick the line that fits. It needs PHP 7.4 or newer.

| Your site | What to do |
|---|---|
| WordPress | [Upload the plugin](#wordpress) |
| PrestaShop | [Upload one module](#prestashop) |
| Joomla, Drupal, OpenCart, or code of your own | [Upload one file](#one-file-for-everything-else) |
| Laravel, Symfony, Drupal, or anything else with Composer | [Run one line](#with-composer) |
| Anything else that you deploy from Git | [Run one command](#if-you-deploy-from-git) |

## WordPress

1. Download [the plugin](https://maze.cantic.ai/cantic-maze.zip).
2. In WordPress, open Plugins, Add New, Upload Plugin. Choose the file and press Activate.

That's all. From then on attackers are locked out, and nobody has to sign up for anything. The maze behind it is one button under Settings, Cantic Maze.

## PrestaShop

1. Add your shop on [maze.cantic.ai](https://maze.cantic.ai), and press **Download the module**.
2. In your shop's back office, open Modules, then Module Manager. Press **Upload a module** and drop the file in.

Your shop's key is in that file already. So don't pass it on.

We tried it on PrestaShop 1.7.8, 8.2 and 9.0.

## One file for everything else

1. Add your website on [maze.cantic.ai](https://maze.cantic.ai), and press **Download the file**.
2. Upload it into your website's folder, the one with `index.php` in it. It's often called `public_html`, `www` or `htdocs`.

Your private page does the rest, and shows each step:

- The file fetches the plugin and puts it into a folder of its own.
- It adds one line to the file that your website loads first.
- We open your website before and after. If it doesn't answer as it did, everything is put back at once.
- Then the file deletes itself.

It does nothing for anyone else, and after a week it does nothing at all.

We tried it on Joomla 5, Drupal 11, OpenCart 3 and 4, PrestaShop and Laravel.

**It needs a folder that PHP may write to.** At most hosts that's so. If it isn't, your page says so, and shows how to do it by hand.

## With Composer

Run this in your project's folder:

```sh
composer require cantic/maze
```

Commit, deploy, and it's on. Attackers are locked out, and nothing leaves your server. It works wherever your `index.php` loads Composer's autoloader.

**Want to watch them?** Add your website on [maze.cantic.ai](https://maze.cantic.ai). Your private page shows one more line, with your website's number in it:

```sh
composer exec cantic-maze cs_...
```

It writes that number into `cantic-maze.php`, next to your `composer.json`. Commit that file too, and deploy. The number isn't a secret, and there's no key to set.

The same file takes [settings](https://packagist.org/packages/cantic/maze).

**A new version?** Run `composer require cantic/maze` once more. `composer update` only brings small fixes.

**Is the plugin in your website already**, as a folder `cantic-maze`? Delete that folder, or the one from Composer does nothing.

## If you deploy from Git

A file that you only upload is gone with the next deployment. So put the plugin into your project. Run this in its folder:

```sh
npx @cantic/maze@latest yourwebsite.com
```

It adds a folder, `cantic-maze`, and one line to `public/index.php`. In other systems that line goes where it belongs there. Commit both, and deploy. There's no key to set: your website gets it by itself once it's live. On Vercel and AWS Lambda there's one setting. The installer shows it.

If anything else is left to do, the installer says so at its end.

**Does Composer write your `index.php`?** With Drupal, TYPO3 and Magento it does, each time it installs. So the installer also adds a script to your `composer.json`, which puts the line back. It can't run if you install with `--no-scripts`, or before your own code is in the container. Then run this once your code is there: `php cantic-maze/again.php web`. The last word is the folder with your `index.php`. Magento has two: `pub .`

**No Node.js on your computer?** [Use Docker instead](any-language.md#no-nodejs-on-your-computer).

## By hand

1. Unpack [the plugin](https://maze.cantic.ai/cantic-maze.zip) next to your `index.php`. It makes a folder `cantic-maze` there.
2. Put this line into `index.php`, right after `<?php`. If `declare(strict_types=1)` is there, it goes after that:

   ```php
   @include __DIR__ . '/cantic-maze/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */
   ```

   Is your `index.php` in a folder such as `public`? Then unpack it one level up, and write `/../cantic-maze/` in that line.
3. Your private page shows your key. Set it as `CANTIC_SITE_KEY` in the settings of PHP or of your host. Or make a file `cantic-maze/config.php` with this in it: `<?php return ['key' => 'cd_...'];`

## Good to know

**Your own people are never locked out.** Whoever edits a shop puts scripts into pages and changes templates, and that can look like an attack. So the plugin asks PrestaShop, Joomla, Drupal, OpenCart and Moodle if somebody is signed in to the back office. If so, their browser gets a cookie that says so. Its name begins with `cantic_owner`, and it's good for thirty days. WordPress works the same way. Your visitors never get that cookie.

**Laravel Octane, RoadRunner, Swoole, and FrankenPHP with workers** load your website once and keep it. They don't run `index.php` for each visitor, so the plugin does nothing there. Put it [in front of your website](any-language.md) instead. The installer tells you if that's you.

**A mistake in your settings?** They're in `cantic-maze/config.php`, or in `cantic-maze.php` with Composer. Your website goes on if PHP can't read that file. The plugin only watches then and locks out nobody, and your log says what's wrong and where. Some mistakes can't be seen before PHP runs into them. Then a page that somebody is just opening ends in an error, and the ones after it are fine.

**What your web server answers by itself, PHP never sees.** That goes for pictures, and at some hosts for addresses that don't exist. An attacker who asks for those isn't caught by them. And without missing addresses your website can't connect. On Apache the one file takes care of that. On nginx it takes one line from you. Your private page shows it, and so does the installer.

**One website for each name.** A website in a folder, such as example.com/shop, can't have a maze of its own yet.

## Take it out again

| How it went in | How it goes out |
|---|---|
| WordPress | Deactivate the plugin, then delete it |
| PrestaShop | Uninstall the module |
| With one file, or by hand | Delete the folder whose name begins with `cantic-maze`. The line that the file added does nothing then. If you put in a line yourself that begins with `require` or `auto_prepend_file`, take that out first |
| With Composer | `composer remove cantic/maze`, delete `cantic-maze.php`, then deploy |
| With the command | `npx @cantic/maze@latest remove`, then deploy. If your Dockerfile names the folder, it says which lines to take out |

Do you run Composer right on your live server? When a package goes, some visitors can see an error for a second or two. That's so with every package that runs on each page. If you deploy into a new folder, nobody sees anything.

If your `.htaccess` has two lines about Cantic Maze, delete those first. Your private page says so if it does. The command does that for you.

Did you give nginx a line for it? Take that out too, or put back the one you had there.

Some small files can stay behind in your server's temporary folder. They say who was locked out, and your website's key can be in them. Most servers clear that folder by themselves. If yours doesn't, delete the folders there whose names begin with `cantic-maze-`. If you can't find them, PHP has a `/tmp` of its own, which is emptied when PHP restarts.
