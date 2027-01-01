<?php
// The file that an owner puts into their website's folder (setup/cantic-maze-setup.php), asked for one step after the other as the maze service does it.
// It is ended by force at every point that it can be at, and each time all of it can be taken back to the letter. Run it in the folder php/:
// php test/setup-file.php

$root = dirname(__DIR__);
$work = sys_get_temp_dir() . '/maze-setup-file-' . bin2hex(random_bytes(4));
mkdir($work);
$failed = 0;
$check = static function (string $what, bool $right, $shown = '') use (&$failed): void {
    echo '  ' . ($right ? 'ok  ' : 'FAIL') . "  $what" . ($right ? '' : '   [' . substr(is_string($shown) ? $shown : (string) json_encode($shown, JSON_PARTIAL_OUTPUT_ON_ERROR), 0, 900) . ']') . "\n";
    $failed += $right ? 0 : 1;
};
$puts = static function (string $at, array $files): string {
    foreach ($files as $name => $text) {
        is_dir(dirname("$at/$name")) || mkdir(dirname("$at/$name"), 0755, true);
        file_put_contents("$at/$name", $text);
    }
    return $at;
};
/** Everything in a folder: the text of each file, and who may do what with it. */
$all = static function (string $folder): array {
    clearstatcache();
    $found = [];
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($folder, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::SELF_FIRST) as $entry) {
        $found[substr((string) $entry, strlen($folder) + 1)] = [$entry->isLink() ? 'a link to ' . $entry->getLinkTarget() : ($entry->isDir() ? 'a folder' : file_get_contents((string) $entry)), $entry->isLink() ? 0 : $entry->getPerms() & 0777];
    }
    ksort($found);
    return $found;
};

// ---- A plugin that says that it runs, with the parts in it that are asked for on the way. With ticks in them they can be ended at every statement.
$ticks = static function (string $file): string {
    return (string) preg_replace('~^<\?php\n~', "<?php declare(ticks=1);\n", (string) file_get_contents($file));
};
$packs = static function (string $name, string $says, bool $isTicking) use ($puts, $root, $work, $ticks): string {
    $read = $isTicking ? $ticks : 'file_get_contents';
    $puts("$work/$name/cantic-maze", [
        'standalone.php' => "<?php\necho defined('CANTIC_MAZE') ? '' : '[$says]';\ndefined('CANTIC_MAZE') || define('CANTIC_MAZE', true);\n", 'start.php' => "<?php\n// $says\n", 'missing.php' => "<?php\n", 'again.php' => "<?php\n", 'rules.json' => '{}',
        'cantic-maze.php' => "<?php\n", 'readme.txt' => 'for a WordPress', 'uninstall.php' => "<?php\n", 'updater.php' => "<?php\n", 'lib/WordPress.php' => "<?php\n",
        'lib/Maze.php' => "<?php\n// $says\n", 'lib/Setup.php' => $read("$root/cantic-maze/lib/Setup.php"), 'lib/Store.php' => file_get_contents("$root/cantic-maze/lib/Store.php"),
    ]);
    (new PharData("$work/served/$name.zip"))->buildFromDirectory("$work/$name");
    return hash_file('sha256', "$work/served/$name.zip");
};
mkdir("$work/served");
$sums = ['plugin' => $packs('plugin', 'new', false), 'ticking' => $packs('ticking', 'new', true)];
$port = 17991;
$server = proc_open([PHP_BINARY, '-S', "127.0.0.1:$port", '-t', "$work/served"], [['file', '/dev/null', 'r'], ['file', "$work/log", 'a'], ['file', "$work/log", 'a']], $pipes, $work, ['PHP_CLI_SERVER_WORKERS' => '6']);
register_shutdown_function(static function () use ($server): void {
    proc_terminate($server);
});
for ($time = 0; $time < 100 && @file_get_contents("http://127.0.0.1:$port/plugin.zip") === false; $time++) {
    usleep(50000);
}

// ---- The service's part of it.
$secret = bin2hex(random_bytes(32));
$key = 'cd_' . bin2hex(random_bytes(32));
$seal = static function (string $text) use ($secret): string {
    return hash_hmac('sha256', $text, $secret);
};
/** The file as the service hands it out. */
$file = static function (string $plugin = 'plugin', array $other = []) use ($root, $secret, $sums, $port, $ticks): string {
    $blank = '$maze = array(\'site\' => \'\', \'secret\' => \'\', \'service\' => \'\', \'plugin\' => \'\', \'sum\' => \'\', \'until\' => 0);';
    $code = $plugin === 'ticking' ? $ticks("$root/setup/cantic-maze-setup.php") : (string) file_get_contents("$root/setup/cantic-maze-setup.php");
    substr_count($code, $blank) === 1 || exit("The file has no place for a website's own values.\n");
    return str_replace($blank, '$maze = ' . var_export($other + ['site' => 'https://shop.example', 'secret' => $secret, 'service' => 'https://maze.example', 'plugin' => "http://127.0.0.1:$port/$plugin.zip", 'sum' => $sums[$plugin], 'until' => time() + 600], true) . ';', $code);
};
/** The end by force: it comes with one of the statements of the file, and nothing is done after that. */
file_put_contents("$work/ends.php", "<?php\n\$nth = 0;\nregister_tick_function(static function () use (&\$nth): void {\n    ++\$nth === (int) getenv('ENDS_AT') && posix_kill(posix_getpid(), 9);\n});\nregister_shutdown_function(static function () use (&\$nth): void {\n    file_put_contents('php://stderr', \"statements: \$nth\");\n});\n");
/** Has the file at a website begin with a step. Nobody waits for it here. */
$begin = static function (string $at, string $step, array $more = [], array $settings = []) use ($seal, $key): array {
    $question = bin2hex(random_bytes(16));
    $command = [PHP_BINARY];
    foreach ($settings as $name => $value) {
        array_push($command, '-d', "$name=$value");
    }
    $said = ['HTTP_X_MAZE_SETUP' => "$step $question " . $seal("$step $question"), 'SERVER_SOFTWARE' => 'Apache/2.4.62 (Debian)', 'PATH' => getenv('PATH')];
    if ($step === 'on') {
        $said['HTTP_X_MAZE_KEY'] = bin2hex(pack('H*', substr($key, 3)) ^ pack('H*', $seal("key $question")));
    }
    $process = proc_open(array_merge($command, ["$at/cantic-maze-setup.php"]), [['file', '/dev/null', 'r'], ['pipe', 'w'], ['pipe', 'w']], $pipes, $at, $more + $said);
    return [$process, $pipes, $question];
};
/** What it says in the end, if it is this file that says it. Null where it says nothing. */
$end = static function (array $begun) use ($seal): ?array {
    [$process, $pipes, $question] = $begun;
    $text = (string) stream_get_contents($pipes[1]);
    $beside = (string) stream_get_contents($pipes[2]);
    proc_close($process);
    if (preg_match('~cantic-maze-setup ([0-9a-f]{64})\n([^\n]+)~', $text, $is) !== 1 || $is[1] !== $seal("$question\n$is[2]")) {
        return null;
    }
    return json_decode($is[2], true) + (preg_match('~statements: (\d+)~', $beside, $is) === 1 ? ['statements' => (int) $is[1]] : []);
};
$ask = static function (string $at, string $step, array $more = [], array $settings = []) use ($begin, $end): ?array {
    return $end($begin($at, $step, $more, $settings));
};
$run = static function (string $file): string {
    return (string) shell_exec('cd ' . escapeshellarg(dirname($file)) . ' && ' . escapeshellarg(PHP_BINARY) . ' -d display_errors=1 ' . escapeshellarg(basename($file)) . ' 2>&1');
};
$count = 0;
/** A website's folder with some files in it and with the file that an owner puts there. */
$website = static function (array $files, string $plugin = 'plugin', array $other = []) use ($work, $puts, $file, &$count): string {
    $at = "$work/website-" . ++$count;
    $puts($at, $files + ['cantic-maze-setup.php' => $file($plugin, $other)]);
    foreach (['config.php', 'cantic-maze/config.php'] as $name) {
        is_file("$at/$name") && chmod("$at/$name", 0640);
    }
    return $at;
};
$folderIn = static function (string $at): string {
    return basename((string) (glob("$at/cantic-maze*/standalone.php") ? dirname(glob("$at/cantic-maze*/standalone.php")[0]) : ''));
};

const LINE = "@include __DIR__ . '/%s/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */\n";
$plain = ['index.php' => "<?php\necho 'page';\n", 'config.php' => "<?php\n\$secret = 'x';\n", '.htaccess' => "Options -Indexes\nErrorDocument 404 /none.html\n"];
$byHand = ['index.php' => "<?php\nrequire __DIR__ . '/cantic-maze/standalone.php';\necho 'page';\n", '.htaccess' => "Options -Indexes\n", 'cantic-maze/standalone.php' => "<?php\necho '[old]';\n", 'cantic-maze/cantic-maze.php' => '<?php', 'cantic-maze/readme.txt' => 'old',
    'cantic-maze/lib/Maze.php' => "<?php\n// old\n", 'cantic-maze/site-key.php' => "<?php return ['key' => '$key'];", 'cantic-maze/config.php' => "<?php return ['hunt' => 'watch', 'never' => ['/own']];\n", 'cantic-maze/own/notes.php' => "<?php // the owner's\n"];
echo 'PHP ' . PHP_VERSION . "\n";

echo "Whoever is not the service\n";
$at = $website($plain);
$before = $all($at);
$page = $run("$at/cantic-maze-setup.php");
$check('is told to go back to their page, and the service can read which website it is for', strpos($page, 'This file is in the right place.') !== false && strpos($page, '<meta name="cantic-maze-setup" content="ready https://shop.example">') !== false, $page);
$puts($at, ['cantic-maze-setup.php' => $file('plugin', ['until' => time() - 1])]);
$page = $run("$at/cantic-maze-setup.php");
$check('is told that it is too old, once it is', strpos($page, 'This file is too old to do anything.') !== false && strpos($page, 'content="old https://shop.example"') !== false && $ask($at, 'hello') === null, $page);
$puts($at, ['cantic-maze-setup.php' => $file('plugin', ['secret' => str_repeat('0', 64)])]);
$check('and cannot have anything done with a wrong proof', $ask($at, 'on') === null && $ask($at, 'off') === null && array_diff_key($all($at), ['cantic-maze-setup.php' => 1]) === array_diff_key($before, ['cantic-maze-setup.php' => 1]));

echo "Into a website that has none of it\n";
$at = $website($plain);
$before = $all($at);
$check('it says that it is there', $ask($at, 'hello') === ['php' => PHP_VERSION] && $all($at) === $before);
$said = $ask($at, 'on');
$folder = $said['folder'] ?? '';
$check('it is in, in a folder that nobody can guess', preg_match('/^cantic-maze-[0-9a-f]{12}$/D', $folder) === 1 && $said === ['php' => PHP_VERSION, 'system' => 'PHP', 'files' => ['index.php'], 'folder' => $folder, 'others' => []] && $run("$at/index.php") === '[new]page', $said);
$check('with the website\'s key, and without what is for a WordPress', (include "$at/$folder/site-key.php") === ['site' => 'https://shop.example', 'key' => $key, 'endpoint' => 'https://maze.example'] && !file_exists("$at/$folder/cantic-maze.php") && !file_exists("$at/$folder/lib/WordPress.php") && is_file("$at/$folder/.htaccess"));
$check('what was in the website\'s files is noted, and nobody else on the server can read that', (fileperms("$at/cantic-maze-under-way/note.php") & 0777) === 0600 && $run("$at/cantic-maze-under-way/note.php") === '');
$tries = $ask($at, 'try');
$check('the two ways to tell the web server something lie beside each other', $run($at . $tries['at']) === $tries['says'] && $run($at . $tries['atPlain']) === $tries['says'] && dirname($tries['at'], 2) === dirname($tries['atPlain'], 2) && !file_exists($at . dirname($tries['at'], 2) . '/.htaccess'), $tries);
$check('  and each has one of them', strpos((string) file_get_contents($at . dirname($tries['at']) . '/.htaccess'), '<If ') !== false && preg_match('~^\n# [^\n]+\nErrorDocument 404 /\S+\n$~D', (string) file_get_contents($at . dirname($tries['atPlain']) . '/.htaccess')) === 1);
$page = ['HTTP_X_MAZE_PAGE' => base64_encode((string) gzencode((string) json_encode(['text' => 'Nothing at {address}', 'type' => 'text/html'])))];
$check('the web server is told', $ask($at, 'missing', $page) === ['file' => '.htaccess'] && strpos((string) file_get_contents("$at/.htaccess"), "<If \"-f '%{DOCUMENT_ROOT}/$folder/missing.php'\">\nErrorDocument 404 /$folder/missing.php\n</If>\n") !== false && (include "$at/$folder/not-found.php") === ['said' => '/none.html', 'page' => ['text' => 'Nothing at {address}', 'type' => 'text/html']], file_get_contents("$at/.htaccess"));
$check('and the plain way takes the place of that', $ask($at, 'plain', $page) === ['file' => '.htaccess'] && substr_count((string) file_get_contents("$at/.htaccess"), 'ErrorDocument 404 /cantic') === 1 && strpos((string) file_get_contents("$at/.htaccess"), '<If') === false, file_get_contents("$at/.htaccess"));
$told = file_get_contents("$at/.htaccess");
$check('one that reads no .htaccess is not, and what it says so far is kept for once its owner has told it', $ask($at, 'missing', $page + ['SERVER_SOFTWARE' => 'nginx/1.27.3']) === ['file' => ''] && file_get_contents("$at/.htaccess") === $told && (include "$at/$folder/not-found.php") === ['said' => null, 'page' => ['text' => 'Nothing at {address}', 'type' => 'text/html']]);
require_once "$root/cantic-maze/lib/Store.php";
$kept = \Cantic\Maze\Files::outsideWordPress(realpath($at) . "/$folder", $key)[0];
(new \Cantic\Maze\Files($kept))->ready();
$check('taken back, everything is as before to the letter', is_dir($kept) && $ask($at, 'off') === ['isBack' => false, 'left' => ''] && $all($at) === $before && !file_exists($kept), array_diff_key($all($at), $before));
$check('and a second time it changes nothing', $ask($at, 'off') === ['isBack' => false, 'left' => ''] && $all($at) === $before);
$folder = $ask($at, 'on')['folder'];
$check('once it is done, there is the plugin, the line, and nothing else of ours', $ask($at, 'done') === ['isBack' => false, 'left' => '', 'gone' => true] && $run("$at/index.php") === '[new]page' && array_values(array_unique(array_map(static function (string $name): string {
    return explode('/', $name)[0];
}, array_keys($all($at))))) === ['.htaccess', $folder, 'config.php', 'index.php'], array_keys($all($at)));

echo "Into one that has it already, put in by hand\n";
$at = $website($byHand);
$before = $all($at);
$said = $ask($at, 'on');
$check('it is brought up to date where it is', ($said['folder'] ?? '') === 'cantic-maze' && $said['others'] === [] && $run("$at/index.php") === '[new]page', [$said, $run("$at/index.php")]);
$now = $all($at);
$check('with all that its owner has set, and nobody else may read it as before', $now['cantic-maze/config.php'] === $before['cantic-maze/config.php'] && $now['cantic-maze/own/notes.php'] === $before['cantic-maze/own/notes.php'] && $now['cantic-maze/own'] === $before['cantic-maze/own'], $now['cantic-maze/config.php']);
$check('and with nothing of the older version', !isset($now['cantic-maze/readme.txt']) && !isset($now['cantic-maze/cantic-maze.php']) && strpos($now['cantic-maze/lib/Maze.php'][0], 'new') !== false);
$check('its line does nothing now once the folder is gone', $now['index.php'][0] === "<?php\n" . sprintf(LINE, 'cantic-maze') . "echo 'page';\n", $now['index.php'][0]);
$kept = \Cantic\Maze\Files::outsideWordPress(realpath($at) . '/cantic-maze', $key)[0];
(new \Cantic\Maze\Files($kept))->ready();
$check('taken back, the older one is there again to the letter', $ask($at, 'off') === ['isBack' => true, 'left' => ''] && $all($at) === $before && $run("$at/index.php") === '[old]page', array_keys($all($at)));
$check('and what it had to remember as well', is_dir($kept));
$ask($at, 'on');
$check('once it is done, the older one is gone', $ask($at, 'done') === ['isBack' => false, 'left' => '', 'gone' => true] && glob("$at/*") === ["$at/cantic-maze", "$at/index.php"], glob("$at/*"));
$puts($at, ['cantic-maze-setup.php' => $file()]);
$before = $all($at);
$ask($at, 'on');
$check('the same version once more changes nothing in the website\'s own files', $ask($at, 'done')['gone'] === true && array_diff_key($all($at), ['cantic-maze' => 1]) === array_diff_key($before, ['cantic-maze' => 1, 'cantic-maze-setup.php' => 1]), array_keys($all($at)));
$at = $website(['index.php' => $byHand['index.php'], 'cantic-maze-setup.php' => $file()]);
$puts("$work/shared", array_combine(array_map(static function (string $name): string {
    return substr($name, strlen('cantic-maze/'));
}, preg_grep('~^cantic-maze/~', array_keys($byHand))), array_intersect_key($byHand, array_flip(preg_grep('~^cantic-maze/~', array_keys($byHand))))));
symlink("$work/shared", "$at/cantic-maze");
$shared = $all("$work/shared");
$check('a folder that several websites share gets a copy of its own in this one', $ask($at, 'on')['folder'] === 'cantic-maze' && $run("$at/index.php") === '[new]page' && $ask($at, 'done')['left'] === '' && !is_link("$at/cantic-maze") && is_file("$at/cantic-maze/own/notes.php") && $all("$work/shared") === $shared, $all("$work/shared"));

echo "Where something is in the way, it says so, and everything stays as it was\n";
$needs = static function (string $what, string $says, array $files, array $more = [], array $settings = [], array $other = []) use ($website, $all, $ask, $check): void {
    $at = $website($files, 'plugin', $other);
    $before = $all($at);
    $said = $ask($at, 'on', $more, $settings);
    $check($what, strpos($said['trouble'] ?? '', $says) !== false && $all($at) === $before, [$said, array_diff_key($all($at), $before)]);
};
$needs('another key in the plugin\'s settings', 'In cantic-maze/config.php there is another key', ['cantic-maze/config.php' => "<?php return ['key' => 'cd_other'];"] + $byHand);
$needs('another key set for the website', 'CANTIC_SITE_KEY is set for your website, to another key', $plain, ['CANTIC_SITE_KEY' => 'cd_other']);
$needs('the word that switches it off', 'CANTIC_SITE_KEY is set to "off"', $plain, ['CANTIC_SITE_KEY' => 'off']);
$puts("$work/elsewhere", ['standalone.php' => '<?php', 'lib/Maze.php' => '<?php']);
$needs('a copy that PHP loads by itself', "PHP loads a copy of Cantic Maze before every page of your website already, from $work/elsewhere", $plain, [], ['auto_prepend_file' => "$work/elsewhere/standalone.php"]);
$needs('a WordPress', 'This is a WordPress', ['wp-load.php' => '<?php'] + $plain);
$needs('a folder that is not the website\'s', 'There is no index.php in this folder', ['index.html' => 'x']);
$needs('a first page that nothing can be added to', 'index.php is encoded', ['index.php' => "<?php //0046a\nif(!extension_loaded('ionCube Loader')){die('x');}\n"]);
$needs('a function that is switched off and needed', 'Your host has switched off debug_backtrace() in PHP', $plain, [], ['disable_functions' => 'debug_backtrace']);
$needs('a plugin that is not the right one', 'What came as the plugin is not what it should be', $plain, [], [], ['sum' => str_repeat('0', 64)]);
$needs('a service that has no such plugin', '127.0.0.1 answered with status 404', $plain, [], [], ['plugin' => "http://127.0.0.1:$port/none.zip"]);
$needs('a service that cannot be reached', 'Your website cannot reach 127.0.0.1', $plain, [], [], ['plugin' => 'http://127.0.0.1:9/plugin.zip']);
$at = $website(['public/index.php' => "<?php\n@include __DIR__ . '/../cantic-maze/standalone.php';\n", 'public/cantic-maze-setup.php' => $file(), 'cantic-maze/standalone.php' => '<?php', 'cantic-maze/lib/Maze.php' => '<?php']);
$before = $all($at);
$said = $ask("$at/public", 'on');
$check('one that came with the command, and lies above the website', strpos($said['trouble'] ?? '', 'Cantic Maze is in your website already, and lies outside of this folder: in ' . realpath($at) . '/cantic-maze') === 0 && $all($at) === $before, $said);
$at = $website($byHand + ['.user.ini' => "auto_prepend_file = $work/website-$count/cantic-maze/standalone.php\n"]);
$check('but its own copy may be loaded by PHP itself', ($ask($at, 'on', [], ['auto_prepend_file' => "$at/cantic-maze/standalone.php"])['folder'] ?? '') === 'cantic-maze' && $ask($at, 'off')['isBack'] === true);

echo "A host that switches a lot off\n";
$off = ['disable_functions' => 'ini_set,set_time_limit,ignore_user_abort,flock,chmod,chown,chgrp,scandir,glob,opendir,readdir,opcache_invalidate,readfile,php_uname,posix_geteuid,posix_getpwuid,exec,shell_exec,system,passthru,proc_open,popen,symlink,link,putenv,error_log'];
foreach (['a new one' => $plain, 'one that is there' => $byHand] as $what => $files) {
    $at = $website($files);
    $before = $all($at);
    $on = $ask($at, 'on', [], $off);
    $told = $ask($at, 'missing', [], $off);
    $page = $run("$at/index.php");
    $back = $ask($at, 'off', [], $off);
    $check("$what goes in and comes out all the same", $page === '[new]page' && $told === ['file' => '.htaccess'] && ($back['left'] ?? null) === '' && array_column($all($at), 0) === array_column($before, 0), [$on, $told, $page, $back]);
}

echo "Two at once\n";
$at = $website($plain);
$before = $all($at);
$held = fopen("$at/cantic-maze-setup.php", 'r+');
flock($held, LOCK_EX);
$check('a second one is told to wait', $ask($at, 'on') === ['trouble' => 'This is being done already.'] && $all($at) === $before);
$check('but whether it is there it says at once', $ask($at, 'hello') === ['php' => PHP_VERSION]);
$waits = $begin($at, 'off');
usleep(400000);
$check('taking everything back waits until the other has ended', proc_get_status($waits[0])['running'] === true);
flock($held, LOCK_UN);
fclose($held);
$check('  and is done then', $end($waits) === ['isBack' => false, 'left' => '']);

echo "Ended by force at every point\n";
/**
 * Ends one step at each of its statements in turn, and has another step follow. $sets makes a website and does what goes before, and $holds says whether all is
 * well in the end. What looks the same as one that was tried already is not tried again.
 */
$everywhere = static function (string $what, callable $sets, string $step, callable $after, callable $holds) use ($begin, $end, $all, $check, $work): void {
    $ends = ['auto_prepend_file' => "$work/ends.php"];
    $at = $sets();
    $statements = $end($begin($at, $step, [], $ends))['statements'] ?? 0;
    exec('rm -r ' . escapeshellarg($at));
    [$seen, $wrong, $tried] = [[], [], 0];
    foreach (array_chunk(range(1, max(1, $statements)), 8) as $points) {
        $begun = [];
        foreach ($points as $point) {
            $at = $sets();
            $begun[$point] = [$at, $begin($at, $step, ['ENDS_AT' => (string) $point], $ends)];
        }
        foreach ($begun as $point => [$at, $process]) {
            $end($process);
            // The names of new folders are drawn by lot.
            $state = md5((string) preg_replace('/cantic-maze-[0-9a-f]{12}/', 'cantic-maze-x', serialize($all($at))));
            if (!isset($seen[$state])) {
                $seen[$state] = true;
                $tried++;
                $after($at);
                if (!$holds($at)) {
                    $wrong[$point] = array_keys($all($at));
                }
            }
            exec('rm -r ' . escapeshellarg($at));
        }
    }
    $check("$what: at each of $statements statements, which leave $tried different states", $statements > 20 && $tried > 3 && $wrong === [], array_slice($wrong, 0, 3, true));
};
if (!function_exists('posix_kill')) {
    exit("PHP needs its extension posix for the rest.\n");
}
foreach (['a new one' => $plain, 'one that was there' => $byHand] as $what => $files) {
    $original = null;
    $sets = static function (string ...$steps) use ($website, $files, $ask, $all, &$original): callable {
        return static function () use ($website, $files, $steps, $ask, $all, &$original): string {
            $at = $website($files, 'ticking');
            $original = $original ?? array_diff_key($all($at), ['cantic-maze-setup.php' => 1]);
            foreach ($steps as $step) {
                $ask($at, $step);
            }
            return $at;
        };
    };
    $off = static function (string $at) use ($ask): void {
        $ask($at, 'off');
    };
    $isAsBefore = static function (string $at) use ($all, &$original): bool {
        return array_diff_key($all($at), ['cantic-maze-setup.php' => 1]) === $original;
    };
    $everywhere("$what, on its way in", $sets(), 'on', $off, $isAsBefore);
    $everywhere("$what, while the web server is told", $sets('on'), 'missing', $off, $isAsBefore);
    $everywhere("$what, while it is told the other way", $sets('on', 'missing'), 'plain', $off, $isAsBefore);
    $everywhere("$what, on its way out", $sets('on', 'missing'), 'off', $off, $isAsBefore);
    $everywhere("$what, on its way in, and begun anew", $sets(), 'on', static function (string $at) use ($ask): void {
        $ask($at, 'on');
        $ask($at, 'off');
    }, static function (string $at) use ($run, $folderIn, $isAsBefore, $files): bool {
        // Where the last one had got as far as to run, that is what was there before.
        return $isAsBefore($at) || ($run("$at/index.php") === '[new]page' && !file_exists("$at/cantic-maze-under-way") && (!isset($files['cantic-maze/config.php']) || is_file("$at/" . $folderIn($at) . '/config.php')));
    });
    $everywhere("$what, in its last step", $sets('on'), 'done', static function (string $at): void {
        // Nobody asks once more. The owner may have to delete something by hand, but the website is as it should be.
    }, static function (string $at) use ($run, $all, $folderIn): bool {
        return $run("$at/index.php") === '[new]page' && is_file("$at/" . $folderIn($at) . '/site-key.php');
    });
}

exec('rm -r ' . escapeshellarg($work));
echo $failed === 0 ? "ALL OF IT WORKS\n" : "$failed went wrong.\n";
exit($failed === 0 ? 0 : 1);
