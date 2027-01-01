<?php
// The line that loads the plugin, put into websites of every kind and taken out again (cantic-maze/lib/Setup.php). Nothing may be left
// behind, nothing may be lost, and no file may end up as one that PHP cannot read. Run it in the folder php/: php test/setup.php

require dirname(__DIR__) . '/cantic-maze/lib/Setup.php';

use Cantic\Maze\Setup;
use Cantic\Maze\Stuck;

$work = sys_get_temp_dir() . '/maze-setup-' . bin2hex(random_bytes(4));
mkdir($work);
$failed = 0;
$check = static function (string $what, bool $right, $shown = '') use (&$failed): void {
    echo '  ' . ($right ? 'ok  ' : 'FAIL') . "  $what" . ($right ? '' : '   [' . substr(is_string($shown) ? $shown : (string) json_encode($shown), 0, 600) . ']') . "\n";
    $failed += $right ? 0 : 1;
};
/** A website's folder with some files in it, and the plugin's folder beside them. */
$website = static function (array $files) use ($work): string {
    static $count = 0;
    $at = $work . '/website-' . ++$count;
    foreach ($files + ['cantic-maze-1a2b/standalone.php' => "<?php\necho '[plugin]';\n"] as $name => $text) {
        is_dir(dirname("$at/$name")) || mkdir(dirname("$at/$name"), 0755, true);
        file_put_contents("$at/$name", $text);
    }
    return $at;
};
$all = static function (string $folder): array {
    $found = [];
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($folder, FilesystemIterator::SKIP_DOTS)) as $file) {
        $found[substr((string) $file, strlen($folder) + 1)] = [file_get_contents((string) $file), $file->getPerms() & 0777];
    }
    ksort($found);
    return $found;
};
$run = static function (string $file): string {
    return (string) shell_exec('cd ' . escapeshellarg(dirname($file)) . ' && ' . escapeshellarg(PHP_BINARY) . ' -d display_errors=1 ' . escapeshellarg(basename($file)) . ' 2>&1');
};
$stuck = static function (callable $task): string {
    try {
        $task();
        return '';
    } catch (Stuck $stuck) {
        return $stuck->getMessage();
    }
};
/** What a first file can begin with, and how each system is laid out. The installer is held to the same (plugin/test/php.test.ts): it puts the same line in at the same places. */
['beginnings' => $beginnings, 'systems' => $systems] = json_decode((string) file_get_contents(__DIR__ . '/websites.json'), true);
echo 'PHP ' . PHP_VERSION . "\n";

echo "Every way a first file can begin\n";
foreach ($beginnings as ['what' => $what, 'code' => $code, 'becomes' => $becomes, 'says' => $says]) {
    $at = $website(['index.php' => $code]);
    $before = $all($at);
    $setup = new Setup($at, "$at/cantic-maze-1a2b");
    $changes = $setup->plan()['changes'];
    $check("$what: a plan changes nothing yet", $all($at) === $before && $changes === [['index.php', $code, $becomes]], $changes);
    $done = $setup->put();
    $check("$what: the plugin runs first, and the page is as it was", $run("$at/index.php") === $says && $done === ['system' => 'PHP', 'files' => ['index.php']], $run("$at/index.php"));
    $once = $all($at);
    $check("$what: the line is where it belongs", $once['index.php'][0] === $becomes, $once['index.php'][0]);
    $setup->put();
    $check("$what: a second time changes nothing", $all($at) === $once && $setup->plan()['changes'] === [], $all($at));
    $check("$what: taken out, everything is as before to the letter", $setup->undo($changes) === [] && $all($at) === $before && $setup->undo($changes) === [] && $all($at) === $before, $all($at));
}
$at = $website(['index.php' => "<?php\necho 'page';\n"]);
(new Setup($at, "$at/cantic-maze-1a2b"))->put();
rename("$at/cantic-maze-1a2b", "$at/somewhere-else");
$check('without its folder the line does nothing, and says nothing', $run("$at/index.php") === 'page', $run("$at/index.php"));
mkdir("$at/cantic-maze-9f9f");
file_put_contents("$at/cantic-maze-9f9f/standalone.php", "<?php\necho '[newer]';\n");
$older = (string) file_get_contents("$at/index.php");
$newer = new Setup($at, "$at/cantic-maze-9f9f");
$changes = $newer->plan()['changes'];
$newer->put();
$check('a newer folder takes the place of the older one', $run("$at/index.php") === '[newer]page' && substr_count((string) file_get_contents("$at/index.php"), 'Cantic Maze') === 1);
$check('and gives it back', $newer->undo($changes) === [] && file_get_contents("$at/index.php") === $older);
$newer->put();
file_put_contents("$at/index.php", (string) file_get_contents("$at/index.php") . "echo ' and more';\n");
$check('where somebody has changed the file since, only the line goes', $newer->undo($changes) === [] && file_get_contents("$at/index.php") === "<?php\necho 'page';\necho ' and more';\n", file_get_contents("$at/index.php"));

echo "A line that somebody put in by hand gives way to one that does nothing once the folder is gone\n";
foreach ([
    'right after the tag' => ["<?php\nrequire __DIR__ . '/cantic-maze/standalone.php';\necho 'page';\n", true],
    'behind what has to stand first, and a word about it' => ["<?php\ndeclare(strict_types=1);\n\n// Cantic Maze\nrequire_once(__DIR__ . \"/cantic-maze/standalone.php\");\r\necho 'page';\n", true],
    'with tags of its own' => ["<?php require __DIR__ . '/cantic-maze/standalone.php'; ?>\npage", true],
    'under a condition' => ["<?php\nif (PHP_SAPI !== 'none') {\n    require __DIR__ . '/cantic-maze/standalone.php';\n}\necho 'page';\n", false],
] as $what => [$code, $goes]) {
    $at = $website(['index.php' => $code, 'cantic-maze/standalone.php' => "<?php\ndefined('ONCE') || define('ONCE', true) && print '[plugin]';\n", 'cantic-maze/lib/Maze.php' => '<?php']);
    $check("$what: the folder is found", Setup::there($at) === 'cantic-maze', Setup::there($at));
    $setup = new Setup($at, "$at/cantic-maze");
    $changes = $setup->plan()['changes'];
    $setup->put();
    $now = (string) file_get_contents("$at/index.php");
    $check("$what: the plugin runs once, and first", $run("$at/index.php") === '[plugin]page' && substr_count($now, 'standalone.php') === ($goes ? 1 : 2) && strpos($now, "@include __DIR__ . '/cantic-maze/standalone.php'; /* Cantic Maze.") !== false, $now);
    rename("$at/cantic-maze", "$at/gone");
    $check($goes ? "$what: without the folder the website goes on" : "$what: that one is the owner's own, and stays", ($run("$at/index.php") === 'page') === $goes, $run("$at/index.php"));
    $check("$what: and it can be put back", $setup->undo($changes) === [] && file_get_contents("$at/index.php") === $code, file_get_contents("$at/index.php"));
}

echo "A copy that is there already is found\n";
$plugin = ['standalone.php' => '<?php', 'lib/Maze.php' => '<?php'];
$in = static function (string $folder) use ($plugin): array {
    return array_combine(array_map(static function (string $name) use ($folder): string {
        return "$folder/$name";
    }, array_keys($plugin)), $plugin);
};
$page = static function (string $way): array {
    return ['index.php' => "<?php\n@include __DIR__ . '$way/standalone.php';\necho 'page';\n"];
};
foreach ([
    'none' => [['index.php' => '<?php'], null],
    'one that only has its name' => [['index.php' => '<?php', 'cantic-maze/readme.txt' => 'x'], null],
    'the one that the first page loads' => [$page('/cantic-maze-0123456789ab') + $in('cantic-maze') + $in('cantic-maze-0123456789ab') + $in('cantic-maze-ffffffffffff'), 'cantic-maze-0123456789ab'],
    'one further down' => [$page('/lib/cantic-maze') + $in('cantic-maze') + $in('lib/cantic-maze'), 'lib/cantic-maze'],
    'one whose line was lost' => [['index.php' => '<?php'] + $in('cantic-maze-0123456789ab'), 'cantic-maze-0123456789ab'],
    'one put in by hand whose line was lost' => [['index.php' => '<?php'] + $in('cantic-maze'), 'cantic-maze'],
    'one whose line leads nowhere, and another' => [$page('/cantic-maze-0123456789ab') + $in('cantic-maze'), 'cantic-maze'],
] as $what => [$files, $folder]) {
    $check("$what", Setup::there($website($files)) === $folder);
}
$at = $website(['site/index.php' => "<?php\n@include __DIR__ . '/../cantic-maze/standalone.php';\n"] + $in('cantic-maze'));
$check('one above the website is named with the whole way to it', Setup::there("$at/site") === realpath($at) . '/cantic-maze', Setup::there("$at/site"));
$at = $website(['config.php' => "<?php\n@include __DIR__ . '/public/cantic-maze/standalone.php';\n", 'public/index.php' => '<?php', 'public/lib/moodlelib.php' => '<?php'] + $in('public/cantic-maze'));
$check('one inside of it is not, also where the line stands above', Setup::there("$at/public") === 'cantic-maze', Setup::there("$at/public"));
$at = $website($page('/cantic-maze-0123456789ab') + $in('cantic-maze-0123456789ab') + ['.user.ini' => "auto_prepend_file = /home/shop/older-maze/standalone.php\n"]);
$check('files that load yet another one are named', (new Setup($at, "$at/cantic-maze-0123456789ab"))->others(['index.php']) === ['.user.ini'] && (new Setup($at, "$at/cantic-maze-ffffffffffff"))->others([]) === ['index.php', '.user.ini']);

echo "Each system has its own place\n";
foreach ($systems as ['system' => $system, 'files' => $files, 'places' => $places, 'says' => $says]) {
    $at = $website($files);
    $before = $all($at);
    $setup = new Setup($at, "$at/cantic-maze-1a2b");
    $changes = $setup->plan()['changes'];
    $done = $setup->put();
    $check("$system: known, and the line is where its own updates leave it alone", $done === ['system' => $system, 'files' => $places], $done);
    foreach ($says as $file => $said) {
        $check("$system: $file loads the plugin first", $run("$at/$file") === $said, $run("$at/$file"));
    }
    $check("$system: taken out, everything is as before to the letter", array_column($changes, 0) === $places && $setup->undo($changes) === [] && $all($at) === $before, array_diff_key($all($at), $before));
}
$at = $website($systems[0]['files']);
$before = $all($at);
file_put_contents("$at/index.php", preg_replace('~^<\?php\n~', "$0@include __DIR__ . '/cantic-maze-1a2b/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */\n", (string) file_get_contents("$at/index.php")));
$setup = new Setup($at, "$at/cantic-maze-1a2b");
$setup->put();
$check('a line that an older copy had put into index.php gives way to the one in the better place', file_get_contents("$at/index.php") === $before['index.php'][0] && is_file("$at/config/defines_custom.inc.php"), file_get_contents("$at/index.php"));
$at = $website([
    'config.php' => "<?php\ndefine('DIR_APPLICATION', '/www/catalog/');\n", 'catalog/controller/home.php' => '<?php', 'system/startup.php' => '<?php',
    'office/config.php' => "<?php\ndefine('DIR_APPLICATION', '/www/office/');\ndefine('DIR_CATALOG', '/www/catalog/');\n",
    'second/config.php' => "<?php\ndefine('DIR_APPLICATION', '/www/second/catalog/');\n", 'second/catalog/controller/home.php' => '<?php', 'second/system/startup.php' => '<?php',
]);
$check('an older OpenCart with a second one in a folder below: only its own back office gets the line', (new Setup($at, "$at/cantic-maze-1a2b"))->put()['files'] === ['config.php', 'office/config.php'], (new Setup($at, "$at/cantic-maze-1a2b"))->put()['files']);
$at = $website(['config.php' => "<?php\n\$CFG = 1;\n", 'public/index.php' => "<?php\nrequire '../config.php';\necho 'public';\n", 'public/lib/moodlelib.php' => '<?php']);
$setup = new Setup("$at/public", "$at/cantic-maze-1a2b");
$check('a Moodle whose settings are above its public folder', $setup->put()['files'] === ['../config.php'] && $run("$at/public/index.php") === '[plugin]public', $run("$at/public/index.php"));
$check('a WordPress is sent to its own way', strpos($stuck(static function () use ($website): void {
    $at = $website(['index.php' => '<?php', 'wp-load.php' => '<?php']);
    (new Setup($at, "$at/cantic-maze-1a2b"))->put();
}), 'This is a WordPress') === 0);
$check('a folder without an index.php is not the website\'s', strpos($stuck(static function () use ($website): void {
    $at = $website(['index.html' => 'x']);
    (new Setup($at, "$at/cantic-maze-1a2b"))->put();
}), 'There is no index.php in this folder') === 0);

echo "Where Composer writes the first page anew, it has the line put back (cantic-maze/again.php)\n";
$plugin = dirname(__DIR__) . '/cantic-maze';
$composer = static function (string $at, string ...$folders): string {
    // As Composer runs it: without a word where our folder is gone.
    return trim((string) shell_exec('cd ' . escapeshellarg($at) . ' && ' . escapeshellarg(PHP_BINARY) . ' -d display_errors=1 -r ' . escapeshellarg("@include './cantic-maze/again.php';") . ' ' . implode(' ', array_map('escapeshellarg', $folders)) . ' 2>&1; echo "code $?"'));
};
$page = "<?php\n\necho 'page';\n";
$at = $website(['web/index.php' => $page, 'composer.json' => '{}', 'cantic-maze/standalone.php' => "<?php\necho '[plugin]';\n", 'cantic-maze/again.php' => (string) file_get_contents("$plugin/again.php"), 'cantic-maze/lib/Setup.php' => (string) file_get_contents("$plugin/lib/Setup.php")]);
$said = $composer($at, 'web');
$once = $all($at);
$check('the line is in it again, and it says so', $said === "Cantic Maze is loaded first in web/index.php.\ncode 0" && $run("$at/web/index.php") === '[plugin]page' && strpos($once['web/index.php'][0], "@include __DIR__ . '/../cantic-maze/standalone.php';") !== false, [$said, $once['web/index.php'][0]]);
$composer($at, 'web');
$check('where it is there already, nothing changes', $all($at) === $once);
file_put_contents("$at/web/index.php", $page);
$composer($at, 'web');
$check('written anew, it gets it once more', $all($at) === $once);
rename("$at/web", "$at/public");
$check('without that folder the installation goes on, and says why', $composer($at, 'web') === "Cantic Maze was not put back into this website: there is no web/index.php.\ncode 0", $composer($at, 'web'));
$check('a website whose first page lies at the top has it there', $composer("$at/public", '.') === 'code 0' && $composer($at, 'public/') === "Cantic Maze is loaded first in public/index.php.\ncode 0", $composer($at, 'public/'));
file_put_contents("$at/public/index.php", $page);
file_put_contents("$at/index.php", $page);
$said = $composer($at, 'public', '.');
$check('where there are two, as with Magento, both have it', $said === "Cantic Maze is loaded first in public/index.php.\nCantic Maze is loaded first in index.php.\ncode 0" && $run("$at/public/index.php") === '[plugin]page' && $run("$at/index.php") === '[plugin]page' && strpos((string) file_get_contents("$at/index.php"), "@include __DIR__ . '/cantic-maze/standalone.php';") !== false, $said);
file_put_contents("$at/index.php", $page);
$said = $composer($at, 'web', '.');
$check('  and one has it where the other is not there', $said === "Cantic Maze was not put back into this website: there is no web/index.php.\nCantic Maze is loaded first in index.php.\ncode 0" && $run("$at/index.php") === '[plugin]page', $said);
$check('with no folder named it is the one that Composer runs in', $composer($at) === "Cantic Maze is loaded first in index.php.\ncode 0", $composer($at));
rename("$at/public", "$at/web");
file_put_contents("$at/web/index.php", $page);
rename("$at/cantic-maze", "$at/somewhere-else");
$check('and once our folder is deleted, nothing is said and nothing happens', $composer($at, 'web') === 'code 0' && file_get_contents("$at/web/index.php") === $page, $composer($at, 'web'));

echo "What the plugin had to remember goes as well\n";
$at = $website(['index.php' => "<?php\necho 'page';\n", 'cantic-maze-1a2b/site-key.php' => "<?php\nreturn ['site' => 'https://shop.example', 'key' => 'cd_" . bin2hex(random_bytes(8)) . "', 'endpoint' => ''];\n"]);
$key = (require "$at/cantic-maze-1a2b/site-key.php")['key'];
$setup = new Setup($at, "$at/cantic-maze-1a2b");
$setup->put();
$before = $all($at);
require_once "$plugin/lib/Store.php";
$kept = \Cantic\Maze\Files::outsideWordPress((string) realpath("$at/cantic-maze-1a2b"), $key);
foreach ($kept as $folder) {
    $store = new \Cantic\Maze\Files($folder);
    $store->ready();
    $store->put('h-somebody', ['at' => 1], 60);
}
$check('it is kept in the system\'s folder, or else beside the plugin', count($kept) === 2 && is_file("$kept[0]/h-somebody.php") && is_file("$kept[1]/h-somebody.php") && dirname($kept[0]) === sys_get_temp_dir(), $kept);
Setup::forgetAll("$at/cantic-maze-1a2b", $key);
$check('taken out, neither of them is there', !file_exists($kept[0]) && !file_exists($kept[1]) && $all($at) === $before, $kept);
if (DIRECTORY_SEPARATOR === '/') {
    // In a place that many websites share, a neighbour may have put something else there by that name.
    symlink($at, $kept[0]);
    Setup::forgetAll("$at/cantic-maze-1a2b", $key);
    $check('and what only has its name is left alone', is_link($kept[0]) && $all($at) === $before, array_keys($all($at)));
    unlink($kept[0]);
}

echo "Where something is in the way, nothing is changed\n";
foreach ([
    'an encoded file' => ["<?php //0046a\nif(!extension_loaded('ionCube Loader')){die('x');}\n", 'encoded'],
    'a file with something behind its code' => ["<?php\necho 1;\n__HALT_COMPILER();binary", 'encoded'],
    'code that PHP cannot read' => ["<?php\necho 'page\n", 'cannot read'],
] as $what => [$code, $says]) {
    $at = $website(['index.php' => $code]);
    $before = $all($at);
    $said = $stuck(static function () use ($at): void {
        (new Setup($at, "$at/cantic-maze-1a2b"))->put();
    });
    $check("$what is left alone, and says why", strpos($said, $says) !== false && $all($at) === $before, $said);
}
$at = $website(['index.php' => "<?php\necho 'page';\n", 'elsewhere/index.php' => "<?php\necho 'shared';\n"]);
unlink("$at/index.php");
symlink("$at/elsewhere/index.php", "$at/index.php");
$said = $stuck(static function () use ($at): void {
    (new Setup($at, "$at/cantic-maze-1a2b"))->put();
});
$check('a file that is shared with other websites is left alone', strpos($said, 'somewhere else') !== false && file_get_contents("$at/elsewhere/index.php") === "<?php\necho 'shared';\n", $said);
if (function_exists('posix_geteuid') && posix_geteuid() !== 0) {
    $at = $website(['index.php' => "<?php\necho 'page';\n"]);
    chmod("$at/index.php", 0444);
    $before = $all($at);
    $setup = new Setup($at, "$at/cantic-maze-1a2b");
    $changes = $setup->plan()['changes'];
    $setup->put();
    $check('a file of ours that is shut against writing gets the line, and stays shut', $run("$at/index.php") === '[plugin]page' && (fileperms("$at/index.php") & 0777) === 0444);
    $setup->undo($changes);
    $check('and is as before afterwards', $all($at) === $before);
    chmod($at, 0555);
    $setup->put();
    $check('in a folder that is shut the file itself is written', $run("$at/index.php") === '[plugin]page' && (fileperms("$at/index.php") & 0777) === 0444);
    $setup->undo($changes);
    $check('and that is put back as well', $all($at) === $before);
    chmod($at, 0755);
    chmod("$at/index.php", 0640);
    $setup->put();
    $check('one that not everybody may read stays like that', $run("$at/index.php") === '[plugin]page' && (fileperms("$at/index.php") & 0777) === 0640);
    // The second of three files cannot be made.
    $at = $website(['index.php' => '<?php', 'includes/framework.php' => '<?php', 'administrator/index.php' => '<?php', 'api/index.php' => '<?php']);
    $before = $all($at);
    chmod("$at/administrator", 0555);
    $said = $stuck(static function () use ($at): void {
        (new Setup($at, "$at/cantic-maze-1a2b"))->put();
    });
    chmod("$at/administrator", 0755);
    $check('where one of several files cannot be written, those before it are put back', strpos($said, 'administrator/defines.php') !== false && $all($at) === $before, [$said, array_keys($all($at))]);
} else {
    echo "        (root may write anywhere: the tests about shut files are left out)\n";
}

echo "Addresses that are not there\n";
$_SERVER['SERVER_SOFTWARE'] = 'Apache/2.4.62 (Debian)';
$block = "\n# Cantic Maze. It sees first what is asked for and is not there. To take it out, delete its folder: then this does nothing.\n<If \"-f '%{DOCUMENT_ROOT}/cantic-maze-1a2b/missing.php'\">\nErrorDocument 404 /cantic-maze-1a2b/missing.php\n</If>\n";
$plain = "\n# Cantic Maze. It sees first what is asked for and is not there. To take it out, delete this line and the next.\nErrorDocument 404 /cantic-maze-1a2b/missing.php\n";
/** Tells the web server, and returns the file it is told in and what was changed. */
$tell = static function (Setup $setup, bool $isPlain = false, ?array $page = null): array {
    $plan = $setup->planForMissing($page, $isPlain);
    $setup->change($plan['changes']);
    return [$plan['file'], $plan['changes']];
};
foreach ([
    'no such file yet' => [null, null, null],
    'one with other things in it' => ["Options -Indexes\n", null, null],
    'one that does not end with a new line' => ["Options -Indexes", null, null],
    'a page of its own' => ["ErrorDocument 404 /errors/404.html\nErrorDocument 500 /500.html\n", '/errors/404.html', null],
    'words of its own' => ["errordocument 404 \"Nothing here\"\r\nOptions -Indexes\r\n", '"Nothing here"', null],
    'the last one counts' => ["ErrorDocument 404 /a.html\n#ErrorDocument 404 /c.html\n  ErrorDocument   404   /b.html  \n", '/b.html', null],
    'the server\'s own words' => ["ErrorDocument 404 default\n", null, null],
] as $what => [$text, $said]) {
    $at = $website(['index.php' => "<?php\n"] + ($text === null ? [] : ['.htaccess' => $text]));
    $before = $all($at);
    $setup = new Setup($at, "$at/cantic-maze-1a2b");
    [$file, $changes] = $tell($setup);
    $check("$what: the web server is told", $file === '.htaccess' && file_get_contents("$at/.htaccess") === $text . $block, (string) file_get_contents("$at/.htaccess"));
    $check("$what: what the website said itself is kept", (require "$at/cantic-maze-1a2b/not-found.php") === ['said' => $said, 'page' => null]);
    [, $more] = $tell($setup);
    $check("$what: a second time changes nothing", $more === [] && file_get_contents("$at/.htaccess") === $text . $block && (require "$at/cantic-maze-1a2b/not-found.php") === ['said' => $said, 'page' => null]);
    [, $more] = $tell($setup, true);
    $check("$what: the plain way takes the place of the other", file_get_contents("$at/.htaccess") === $text . $plain, (string) file_get_contents("$at/.htaccess"));
    $check("$what: and it is taken out to the letter", $setup->undo(array_merge($changes, $more)) === [] && array_diff_key($all($at), ['cantic-maze-1a2b/not-found.php' => 1]) === $before, array_keys($all($at)));
    // Whatever somebody has added since stays, in lines of its own.
    $tell($setup);
    file_put_contents("$at/.htaccess", "Options +FollowSymLinks\n", FILE_APPEND);
    $setup->undo($changes);
    $check("$what: what was added since stays", file_get_contents("$at/.htaccess") === ($text === null || substr($text, -1) === "\n" ? $text : "$text\n") . "Options +FollowSymLinks\n", file_get_contents("$at/.htaccess"));
}
foreach (['by hand, at the very top' => ltrim($plain) . "Options -Indexes\n", 'by hand, and without the words before it' => "ErrorDocument 404 /cantic-maze-1a2b/missing.php\nOptions -Indexes\n"] as $what => $text) {
    $at = $website(['index.php' => "<?php\n", '.htaccess' => $text, 'cantic-maze-1a2b/missing.php' => "<?php\necho 'none';\n"]);
    $setup = new Setup($at, "$at/cantic-maze-1a2b");
    $check("$what: that is known to be the plugin's own", $tell($setup)[0] === '.htaccess' && file_get_contents("$at/.htaccess") === str_replace(ltrim($plain), '', $text) . $block && (require "$at/cantic-maze-1a2b/not-found.php")['said'] === null && file_get_contents("$at/cantic-maze-1a2b/missing.php") === "<?php\necho 'none';\n", file_get_contents("$at/.htaccess"));
}
// Somebody may have changed the lines since, or what is around them. Half of a condition left behind would be an error on every page.
$lines = explode("\n", trim($block));
foreach ([
    'the line ends of Windows' => ["Options -Indexes\r\n" . str_replace("\n", "\r\n", $block), "Options -Indexes\r\n"],
    'the line ends of Windows, and something behind it' => ["A On\r\n" . str_replace("\n", "\r\n", ltrim($block)) . "B On\r\n", "A On\r\nB On\r\n"],
    'moved in' => ["A On\n" . preg_replace('~^(?=.)~m', '    ', $block) . "B On\n", "A On\nB On\n"],
    'no end of the last line' => ["A On\n" . rtrim($block), "A On\n"],
    'the plain ones inside a condition of the owner\'s' => ["<If \"theirs\">\n" . ltrim($plain) . "</If>\nB On\n", "<If \"theirs\">\n</If>\nB On\n"],
    'the others inside a condition of the owner\'s' => ["<If \"theirs\">\n" . ltrim($block) . "</If>\nB On\n", "<If \"theirs\">\n</If>\nB On\n"],
    'a line of the owner\'s inside the condition' => ["A On\n$lines[0]\n$lines[1]\n$lines[2]\nHeader set X y\n$lines[3]\n", null],
    'both ways, one after the other' => ["A On\n$block$plain", "A On\n"],
    'words like them, and a page of the owner\'s' => ["# Cantic Maze. Our own words.\nErrorDocument 404 /none.html\n", null],
] as $what => [$text, $own]) {
    $at = $website(['index.php' => "<?php\n", '.htaccess' => $text, 'cantic-maze-1a2b/missing.php' => "<?php\n", 'cantic-maze-1a2b/standalone.php' => "<?php\n"]);
    $setup = new Setup($at, "$at/cantic-maze-1a2b");
    $check("$what: taken out, it leaves what is the owner's", $setup->undo([['.htaccess', 'before', 'after']]) === [] && file_get_contents("$at/.htaccess") === ($own ?? $text), file_get_contents("$at/.htaccess"));
    file_put_contents("$at/.htaccess", $text);
    $tell($setup);
    $now = (string) file_get_contents("$at/.htaccess");
    $check("$what: put in again, it is there at the end and only once", $now === ($own ?? $text) . $block && substr_count($now, '<If ') === substr_count($now, '</If>'), $now);
}
$at = $website(['index.php' => "<?php\n", '.htaccess' => "ErrorDocument 404 /errors/missing.php?from=server\n", 'errors/missing.php' => "<?php\necho 'none';\n"]);
$before = $all($at);
$setup = new Setup($at, "$at/cantic-maze-1a2b");
[$file, $changes] = $tell($setup);
$check('a page in PHP takes the line in, and .htaccess stays as it is', $file === 'errors/missing.php' && $run("$at/errors/missing.php") === '[plugin]none' && file_get_contents("$at/.htaccess") === $before['.htaccess'][0]);
$check('and gives it back', $setup->undo($changes) === [] && $all($at) === $before);
foreach (['Apache/2.4.62 (Debian)' => true, 'LiteSpeed' => true, 'Our own server' => true, '' => true, 'nginx/1.27.3' => false, 'Caddy/v2.9' => false, 'Microsoft-IIS/10.0' => false, 'PHP 8.4.1 Development Server' => false, 'PHP/8.4.1 (Development Server)' => false] as $name => $has) {
    $_SERVER['SERVER_SOFTWARE'] = $name;
    $check(($has ? 'may go by a .htaccess: ' : 'reads no such file: ') . ($name === '' ? 'one that does not say who it is' : $name), Setup::hasHtaccess() === $has);
}

exec('rm -r ' . escapeshellarg($work));
echo $failed === 0 ? "ALL OF IT WORKS\n" : "$failed went wrong.\n";
exit($failed === 0 ? 0 : 1);
