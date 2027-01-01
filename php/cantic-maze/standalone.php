<?php
// Cantic Maze for any PHP website that is not WordPress. One line, before anything else, in the file
// that answers every request (index.php as a rule):
//
//   @include __DIR__ . '/cantic-maze/standalone.php';
//
// (with a require the website would stop there once the plugin's folder is gone), or for all files at once, in php.ini or .user.ini:
//
//   auto_prepend_file = /path/to/cantic-maze/standalone.php
//
// Set for a whole server, it leaves every WordPress there alone: for those the same folder is a plugin,
// which knows who works on the website and must not be shut out of it.
//
// It works from then on, by itself, and nothing leaves the website. The maze, and a private page
// where you see what was caught, come with your website's key. A copy of the plugin from your
// private page has it in it (site-key.php). Otherwise put it into CANTIC_SITE_KEY, or into a file
// config.php beside this one:
//
//   <?php return ['key' => 'cd_...'];
//
// That file takes the other settings as well: hunt ('watch' only watches, false leaves your own
// addresses alone), never (a list of addresses that are never touched), tripwires (a list of addresses that
// nobody has any business at: whoever asks for one is caught), isAttacker (a function of yours that says true
// for whoever your own code takes for an attacker), sessionCookies, proxies
// (how many servers of your own stand in front), folder (where it keeps what it has to remember: the
// system's folder for such things, or one beside this file, as long as you name no other), log (true
// writes everything that is sent into PHP's error log) and endpoint.
//
// It needs PHP 7.4 or newer. This file runs before every page of the website, on whatever PHP is there, and one word
// that an old PHP cannot read would take the whole website down. So it says nothing that PHP 5.3 does not know, and
// leaves the work to start.php. It has no variables either: they would be the website's as well.

if (PHP_VERSION_ID < 70400) {
    // The website goes on without the plugin. Its log says so, once a day at the most, and nothing comes onto the page:
    // PHP 5 complains there of a time zone that nobody set.
    if (PHP_SAPI !== 'cli' && @filemtime(sys_get_temp_dir() . '/cantic-maze-old-php-' . md5(__FILE__)) < time() - 86400 && @touch(sys_get_temp_dir() . '/cantic-maze-old-php-' . md5(__FILE__))) {
        @error_log('Cantic Maze does nothing here: it needs PHP 7.4 or newer, and this website runs on PHP ' . PHP_VERSION . '. The website goes on without it.');
    }
} elseif (is_file(__DIR__ . '/start.php')) {
    try {
        // It may be gone by now, or be shut: whoever brings the plugin up to date, or takes it out, does so while the website runs.
        @include __DIR__ . '/start.php';
    } catch (Throwable $error) {
        // It was cut short on its way here.
        unset($error);
    }
}
