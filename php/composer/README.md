# Cantic Maze for PHP

**Logs attackers out of your website without telling them.** Your visitors notice nothing.

```sh
composer require cantic/maze
```

Commit, deploy, and it's on. There's nothing to set up and nobody to sign up with, and nothing leaves your server.

It works wherever your `index.php` loads Composer's autoloader. We tried it with Laravel, Symfony, Drupal and TYPO3. It needs PHP 7.4 or newer.

## What it does

Someone sends a database command, or asks for your `/.env`. That doesn't reach your code. From then on they're logged out of your website, and nobody tells them. They see what any stranger sees.

It's careful with people. A program is locked out at the first clear attack. In a browser it takes three different ones within ten minutes, and it's only for an hour.

PHP's error log says who was locked out, and why. On your own computer the plugin does nothing.

[What it can't do](https://github.com/vzdr/cantic-maze/blob/main/docs/limits.md)

## Want to watch them?

Add your website on [maze.cantic.ai](https://maze.cantic.ai). It's free, and you don't need an account. Your private page then shows you a line like this:

```sh
composer exec cantic-maze cs_...
```

Run it, commit and deploy. From then on attackers end up in a company that doesn't exist, and you can watch them there. You can also get a message when someone is caught.

[What we get to know then](https://github.com/vzdr/cantic-maze/blob/main/docs/privacy.md)

## Settings

You don't need any. If you want some, make a file `cantic-maze.php` beside your `composer.json`:

```php
<?php

return [
    'hunt' => 'watch',
];
```

| Setting | What it does |
|---|---|
| `'hunt' => 'watch'` | It only watches. Your log says whom it would have locked out |
| `'never' => ['/import/']` | It never touches these addresses |
| `'tripwires' => ['/old-admin/']` | Nobody needs these addresses. Whoever asks for one is caught |
| `'proxies' => 1` | One server stands in front of your web server, such as a load balancer. Your log tells you if you need this |

**Don't put them into `.env`.** Laravel and Symfony read that file too late for the plugin.

## A new version

Run the first line once more:

```sh
composer require cantic/maze
```

`composer update` only brings small fixes.

## Where it does nothing

- **Laravel Octane, RoadRunner, Swoole, and FrankenPHP with workers.** They load your website once and keep it. Put the plugin [in front of your website](https://github.com/vzdr/cantic-maze/blob/main/docs/any-language.md) instead.
- **WordPress.** There's [a plugin for that](https://github.com/vzdr/cantic-maze/blob/main/docs/php.md#wordpress).
- **Pictures and other files** that your web server hands out by itself. PHP never sees those.

## Take it out

```sh
composer remove cantic/maze
```

Delete `cantic-maze.php` too, if you have one. Then deploy.

Do you run Composer right on your live server? When a package goes, some visitors can see an error for a second or two. That's so with every package that runs on each page.

---

The source, its tests and everything else about it: [github.com/vzdr/cantic-maze](https://github.com/vzdr/cantic-maze)
