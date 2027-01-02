<?php
// What only the PHP plugin has: its files, newer rules read here, and that it works by itself.

namespace Cantic\Maze;

// ---- the files

$folder = sys_get_temp_dir() . '/maze-test-' . bin2hex(random_bytes(4));
$clock = 1800000000;
$files = new Files($folder, $now);
check('the folder is made', $files->ready(), true);
check('for this website alone', substr(sprintf('%o', fileperms($folder)), -3), '700');
$files->put('h-0123', ['to' => 5], 100);
check('kept', (new Files($folder, $now))->get('h-0123'), ['to' => 5]);
check('asked for from outside, a file says nothing', strncmp((string) file_get_contents("$folder/h-0123.php"), '<?php exit; ?>', 14), 0);
check('and is nobody else\'s to read', substr(sprintf('%o', fileperms("$folder/h-0123.php")), -3), '600');
$clock += 101;
check('after its time it is gone', (new Files($folder, $now))->get('h-0123'), null);
// A name becomes a file's, and what a file can't be called is left out of it: two names that differ in nothing else would be one note.
[$odd, $count] = [[], 0];
foreach (array_merge(glob(__DIR__ . '/../../cantic-maze/*.php'), glob(__DIR__ . '/../../cantic-maze/lib/*.php')) as $code) {
    preg_match_all('/store->(?:get|put|change|forget|drop)\(\s*(["\'])(.*?)\1/', (string) file_get_contents($code), $names);
    $count += count($names[2]);
    $odd = array_merge($odd, preg_grep('/^(?:[a-z0-9_-]|\$\w+|\{\$[^}]*\})+$/D', $names[2], PREG_GREP_INVERT));
}
check('every note has a name that a file can have', [$odd, $count > 50], [[], true]);
$files->change('t-1', static function (array $kept) {
    return ['n' => ($kept['n'] ?? 0) + 1];
}, 100);
check('changed', $files->change('t-1', static function (array $kept) {
    return ['n' => $kept['n'] + 1];
}, 100), ['n' => 2]);
check('a name cannot lead out of the folder', (static function () use ($files, $folder) {
    $files->put('../../evil', ['x' => 1], 100);
    return is_file("$folder/evil.php") && !is_file(dirname($folder, 2) . '/evil.php');
})(), true);
file_put_contents("$folder/h-broken.php", "<?php exit; ?>\n{half");
check('a file that was cut short is no file', (new Files($folder, $now))->get('h-broken'), null);
$files->put('pack', ['about' => 'the website'], 1000);
for ($number = 0; $number < 6100; $number++) {
    file_put_contents("$folder/h-" . sprintf('%06x', $number) . '.php', "<?php exit; ?>\n" . json_encode(['until' => $clock + 500, 'is' => ['n' => 1]]));
}
$files->tidy();
$left = count(glob("$folder/h-*.php") ?: []);
check('there are never more than so many about visitors', $left <= 6000 && $left > 5000, true);
check('and what is about the website itself is never one too many', (new Files($folder, $now))->get('pack'), ['about' => 'the website']);
$clock += 501;
$files->tidy();
check('what was written a moment ago is left alone', count(glob("$folder/h-*.php") ?: []) > 5000, true);
foreach (glob("$folder/*.php") ?: [] as $file) {
    touch($file, time() - 90);
}
$files->tidy();
check('what no longer stands is taken out', count(glob("$folder/h-*.php") ?: []), 0);

$files->put('h-one', [1], 900);
$files->put('t-one', [1], 900);
$files->drop('h-');
check('one kind can be taken out, and nothing else', [$files->get('h-one'), $files->get('t-one')], [null, [1]]);

// Somebody else has a file, and does not let go of it: on some network storage that is for ever.
$stuck = fopen("$folder/t-stuck.php", 'c+b');
flock($stuck, LOCK_EX);
$started = microtime(true);
$files->change('t-stuck', static function () {
    return ['n' => 1];
}, 900);
$waited = microtime(true) - $started;
check('nobody is waited for longer than half a second', $waited > 0.4 && $waited < 2, true);
flock($stuck, LOCK_UN);
fclose($stuck);
for ($number = 0; $number < 900; $number++) {
    file_put_contents("$folder/h-" . sprintf('%06x', $number) . '.php', "<?php exit; ?>\n" . json_encode(['until' => $clock - 5, 'is' => ['n' => 1]]));
    touch("$folder/h-" . sprintf('%06x', $number) . '.php', time() - 90);
}
$files->tidy(300);
$left = count(glob("$folder/h-*.php") ?: []);
check('beside a request only some are gone through', $left >= 600 && $left < 900, true);

// Far too many, and what matters among them: beside a request only some are gone through, and those that are held stay.
foreach (glob("$folder/h-*.php") ?: [] as $file) {
    unlink($file);
}
for ($number = 0; $number < 6600; $number++) {
    $name = ($number < 3300 ? 'h-' : 't-') . sprintf('%06x', $number);
    file_put_contents("$folder/$name.php", "<?php exit; ?>\n" . json_encode(['until' => $clock + 500, 'is' => ['n' => 1]]));
    // Whoever is held was here before, and one of them first of all.
    touch("$folder/$name.php", time() - ($number === 0 ? 400 : ($number < 3300 ? 300 : 100)));
}
for ($time = 0; $time < 4; $time++) {
    $files->tidy(300);
}
$count = static function (string $kind) use ($folder): int {
    return count(glob("$folder/$kind-*.php") ?: []);
};
check('beside a request nobody who is held is let go because there is too much', [$count('h'), $count('t') < 3300], [3300, true]);
$files->tidy();
check('nor when all is tidied up, as long as anything else can go', [$count('h'), $count('h') + $count('t') <= 6001], [3300, true]);
for ($number = 3300; $number < 6400; $number++) {
    file_put_contents("$folder/h-" . sprintf('%06x', $number) . '.php', "<?php exit; ?>\n" . json_encode(['until' => $clock + 500, 'is' => ['n' => 1]]));
}
$files->tidy();
check('and then those go first who are held the longest', [$count('t'), $count('h') <= 6000, is_file("$folder/h-000000.php"), is_file("$folder/h-" . sprintf('%06x', 6399) . '.php')], [0, true, false, true]);
foreach (array_merge(glob("$folder/h-*.php") ?: [], glob("$folder/t-*.php") ?: []) as $file) {
    unlink($file);
}

// A place that many websites share.
check('a folder made here is ours', $files->isOurs(), true);
mkdir("$folder/shared");
chmod("$folder/shared", 0777);
$shared = new Files("$folder/shared", $now);
check('one that is open to others is not', [$shared->ready(), $shared->isOurs()], [true, false]);
symlink("$folder/shared", "$folder/link");
check('nor is one that only leads there', (new Files("$folder/link", $now))->isOurs(), false);
unlink("$folder/link");
mkdir("$folder/private", 0700);
symlink("$folder/private", "$folder/link");
check('nor to one that is open to nobody else', [(new Files("$folder/private", $now))->isOurs(), (new Files("$folder/link", $now))->isOurs()], [true, false]);
rmdir("$folder/private");
unlink("$folder/link");
rmdir("$folder/shared");

// Many at once, each in a process of its own, as a web server has them.
if (function_exists('proc_open')) {
    $code = 'require ' . var_export(dirname(__DIR__, 2) . '/cantic-maze/lib/Store.php', true) . '; $f = new \Cantic\Maze\Files(' . var_export($folder, true) . ', function () { return ' . $clock . '; }); for ($n = 0; $n < 50; $n++) { $f->change("t-many", function ($k) { return ["n" => ($k["n"] ?? 0) + 1]; }, 900); $n % 10 || $f->tidy(); }';
    $running = [];
    for ($process = 0; $process < 8; $process++) {
        $running[] = proc_open([PHP_BINARY, '-r', $code], [], $pipes);
    }
    array_map('proc_close', $running);
    check('eight at once count to four hundred, and lose nothing', (new Files($folder, $now))->get('t-many'), ['n' => 400]);
}
$files->clear();
check('taken out whole', is_dir($folder), false);
check('where nothing can be kept, it says so', (new Files('/proc/nowhere', $now))->ready(), false);

// ---- by itself, without the maze service

$clock = 1800000000;
$sent = [];
$alone = static function (Store $store, array $more = []) use ($now, &$sent): Maze {
    return new Maze($store, $more + ['key' => 'own_1', 'send' => static function (...$what) use (&$sent) {
        $sent[] = $what;
        return null;
    }], $now);
};
$CHROME = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
$person = ['user-agent' => $CHROME, 'accept-language' => 'en', 'sec-fetch-site' => 'same-origin', 'sec-fetch-mode' => 'navigate', 'sec-fetch-dest' => 'document', 'host' => 'shop.example.com'];
$program = ['user-agent' => 'curl/8', 'host' => 'shop.example.com'];
$trick = '/?file=..%2F..%2Fetc%2Fpasswd';
$ask = static function (Store $store, string $from, string $target, array $headers, string $method = 'GET', int $status = 200, array $more = []) use ($alone) {
    $maze = $alone($store, $more);
    $request = new Request($method, $target, $headers, $from);
    $outcome = $maze->handle($request);
    if ($outcome === null) {
        $maze->answered($request, $status);
    }
    $maze->finish(true);
    return $outcome;
};
/** The mark that somebody gets with an answer that nobody else could get by asking for the same. */
$markOf = static function (Store $store, string $from, string $target, array $headers, array $more = []) use ($alone): string {
    $maze = $alone($store, $more);
    $request = new Request('GET', $target, $headers, $from);
    $outcome = $maze->handle($request);
    return $outcome === null ? '' : $maze->mark($request, $outcome);
};
$store = new Memory($now);
for ($visit = 0; $visit < 30; $visit++) {
    $ask($store, '198.51.100.7', ['/', '/pricing', '/search?q=O%27Brien'][$visit % 3], $person);
}
check('nothing is written about an ordinary visitor', $store->writes, 0);
check('the first trick comes with no mark: it would show what it was for', $markOf(new Memory($now), '203.0.113.9', $trick, $program), '');
check('a trick by a program', $ask($store, '203.0.113.9', $trick, $program)->do ?? null, 'outside');
check('and from then on whatever it asks for', $ask($store, '203.0.113.9', '/', $program)->do ?? null, 'outside');
check('and sends', $ask($store, '203.0.113.9', '/cart', $program, 'POST')->do ?? null, 'refuse');
check('what may be done at an address, the website says to it as to anybody', $ask($store, '203.0.113.9', '/cart', $program, 'OPTIONS')->do ?? null, 'outside');
check('a file with secrets is bait without a maze as well', [$ask($store, '203.0.113.10', '/.env', $program)->do ?? null, $ask($store, '203.0.113.10', '/', $program)->do ?? null], ['outside', 'outside']);
check('nothing was sent anywhere', $sent, []);
check('Google is known without the service', $ask($store, '66.249.66.1', '/.env', $program), null);
$marked = $markOf($store, '203.0.113.9', '/', $program);
$cookie = explode(';', $marked)[0];
$its = new Marks('own_1');
check('a mark like any cookie', [in_array(explode('=', $marked)[0], $its->names(), true), $its->read(explode('=', $cookie)[1]), substr($marked, strlen($cookie))], [true, $clock, "; {$its->saidAlong()}; Secure"]);
check('which it does not get again with every answer', $markOf($store, '203.0.113.9', '/', $program), '');
$clock += 601;
check('but once more after ten minutes, where it does not show it', $markOf($store, '203.0.113.9', '/', $program), $marked);
$clock += 601;
check('and not where it does', $markOf($store, '203.0.113.9', '/', ['cookie' => $cookie] + $program), '');
$clock -= 1202;
check('is known from anywhere', $ask($store, '192.0.2.8', '/', ['cookie' => $cookie, 'user-agent' => 'axios/1'])->do ?? null, 'outside');
$clock += 23 * 3600;
check('for a day', $ask($store, '192.0.2.9', '/', ['cookie' => $cookie, 'user-agent' => 'axios/1'])->do ?? null, 'outside');
$clock += 2 * 3600;
check('and no longer, however often it was shown', [$ask($store, '192.0.2.10', '/', ['cookie' => $cookie, 'user-agent' => 'axios/1']), $ask($store, '192.0.2.9', '/', ['user-agent' => 'axios/1'])], [null, null]);
$clock -= 25 * 3600;
check('nor once everybody was let go after it was given', [$ask($store, '192.0.2.12', '/', ['cookie' => $cookie, 'user-agent' => 'axios/1'], 'GET', 200, ['pardonedAt' => $clock + 1]), $ask($store, '192.0.2.13', '/', ['cookie' => $cookie, 'user-agent' => 'axios/1'], 'GET', 200, ['pardonedAt' => $clock - 5])->do ?? null], [null, 'outside']);
$clock += 25 * 3600;
check('a made-up mark is none', $ask($store, '192.0.2.11', '/', ['cookie' => explode('=', $cookie)[0] . '=' . dechex($clock) . str_repeat('a', 24), 'user-agent' => 'axios/1']), null);
check('only watching holds nobody', [$ask($store, '203.0.113.30', $trick, $program, 'GET', 200, ['hunt' => 'watch']), $ask($store, '203.0.113.30', '/', $program, 'GET', 200, ['hunt' => 'watch'])], [null, null]);
$listed = static function (Memory $store): array {
    return array_map(static function (array $one): string {
        return "$one[from] $one[path] " . implode(' ', $one['signs']);
    }, array_reverse($store->get('caught') ?? []));
};
$watched = new Memory($now);
$ask($watched, '203.0.113.30', $trick, $program, 'GET', 200, ['hunt' => 'watch']);
for ($number = 0; $number < 17; $number++) {
    $ask($watched, '203.0.113.32', '/api/no-such-' . chr(97 + $number), $program, 'GET', 404, ['hunt' => 'watch']);
}
$ask($watched, '198.51.100.33', '/no-such-page', $program, 'GET', 404, ['hunt' => 'watch']);
check('the owner sees what it would have shut out, and nobody else', [$listed($watched)[0], array_values(array_unique(preg_replace('~ /\S+~', '', array_slice($listed($watched), 1))))], ['203.0.113.30 / ' . Signs::of('GET', $trick, $program)[0]['sign'], ['203.0.113.32 walked']]);
check('nor does being switched off', [$ask($store, '203.0.113.31', $trick, $program, 'GET', 200, ['hunt' => false]), $ask($store, '203.0.113.31', '/', $program, 'GET', 200, ['hunt' => false])], [null, null]);
check('what the owner listed is never touched', $ask($store, '203.0.113.32', '/api/x' . substr($trick, 1), $program, 'GET', 200, ['never' => ['/api/']]), null);
foreach (['/api/..%2f..%2fadmin', '/api/../admin', '/api%2f..%2fadmin'] as $out) {
    check("nor does it lead out of it: $out", $ask($store, '203.0.113.32', $out . substr($trick, 1), $program, 'GET', 200, ['never' => ['/api/']])->do ?? null, 'outside');
}
foreach (['/%D0%BC%D0%B0%D0%B3/x', '/маг/x', '/%d0%bc%d0%b0%d0%b3/'] as $same) {
    check("and it may be in any alphabet: $same", $ask($store, '203.0.113.29', $same . substr($trick, 1), $program, 'GET', 200, ['never' => ['/маг/']]), null);
}
check('a private network is the website\'s own plumbing', [$ask($store, '10.0.0.5', '/', $program), $ask($store, '10.0.0.5', '/', $program)], [null, null]);

// Many people behind one address: nobody is held under a name that may be several people's.
$store = new Memory($now);
for ($face = 0; $face < 9; $face++) {
    $ask($store, '203.0.113.50', $trick, ['user-agent' => "$CHROME f$face"] + $person);
}
for ($again = 0; $again < 5; $again++) {
    $ask($store, '203.0.113.50', "$trick&n=$again", $person);
}
check('in a crowd a person is not held by name', $ask($store, '203.0.113.50', '/', $person), null);
check('and each trick is stopped all the same', $ask($store, '203.0.113.50', $trick, $person)->do ?? null, 'outside');

// ---- letting everybody go

$counted = ['s-', 'd-', 't-', 'y-', 'a-'];
$of = static function (Memory $store) use ($counted): int {
    return count(array_filter(array_keys($store->kept), static function ($name) use ($counted) {
        return in_array(substr((string) $name, 0, 2), $counted, true);
    }));
};
$store = new Memory($now);
$walks = static function (Memory $store, array $more = []) use ($ask, $program): ?string {
    for ($number = 0; $number < 12; $number++) {
        $outcome = $ask($store, '203.0.113.33', '/api/gone-' . chr(97 + $number), $program, 'GET', 404, $more);
    }
    return $outcome->do ?? null;
};
check('something that walks is held on what it was refused', $walks($store), 'outside');
$ask($store, '203.0.113.34', $trick, $person);
// What was counted of one that is held is forgotten already. Of all that come from its address it is known still.
check('there is something to forget', $of($store) >= 2, true);
$alone($store)->forgetCounts();
check('letting everybody go forgets what was counted as well', $of($store), 0);
$clock += 1;
$pardoned = ['pardonedAt' => $clock - 1];
check('and one more dead address does not bring it all back', [$ask($store, '203.0.113.33', '/api/gone-z', $program, 'GET', 404, $pardoned), $ask($store, '203.0.113.33', '/', $program, 'GET', 200, $pardoned)], [null, null]);
check('whoever goes on is held for what they do from here on', $walks($store, $pardoned), 'outside');
$clock += 5;
check('one word is enough, though nothing was taken out', $ask($store, '203.0.113.33', '/', $program, 'GET', 200, ['pardonedAt' => $clock]), null);

// With the maze on, the service says as well who is held, and when the owner let everybody go there.
$asked = [];
$list = ['version' => '1', 'mode' => 'active', 'hunt' => true, 'traps' => [], 'prefixes' => [], 'advertise' => ['robots' => []], 'lets' => true];
$store = new Memory($now);
$listed = static function (array $more = [], array $options = []) use ($now, $store, &$asked, $list): Maze {
    return new Maze($store, $options + ['key' => 'cd_x', 'connected' => true, 'send' => static function ($method, $address, $headers, $body, $seconds) use (&$asked, $list, $more) {
        $asked[] = [$method, substr($address, strlen('https://maze.cantic.ai')), $seconds];
        return isset($more['down']) ? null : ['status' => 200, 'body' => json_encode($more + $list)];
    }], $now);
};
$name = static function (string $from, string $agent): string {
    return substr(hash('sha256', "cantic-decoy-visitor:cd_x:$from\n$agent"), 0, 16);
};
$try = static function (array $options = [], string $from = '203.0.113.36', string $target = '/', string $method = 'GET', int $status = 200, ?string $signingIn = null) use ($listed, $program) {
    $maze = $listed([], $options);
    $request = new Request($method, $target, $program, $from);
    $outcome = $maze->handle($request);
    if ($outcome === null) {
        $maze->answered($request, $status, [], $signingIn);
    }
    return $outcome->do ?? null;
};
$there = $name('203.0.113.36', 'curl/8');
$listed(['held' => [$there]])->refresh();
check('one that another copy of the plugin holds is held here', $try(), 'outside');
$clock += 10;
$here = ['pardonedAt' => $clock];
check('the owner lets everybody go here, and so it is, whatever the service lists', $try($here), null);
$clock += 60;
$listed(['held' => [$there]], $here)->refresh();
check('also with the next list, as long as it was on the last one', $try($here), null);
$listed([], $here)->refresh();
$clock += 60;
$listed(['held' => [$there]], $here)->refresh();
check('held anew somewhere else, it is held here again', $try($here), 'outside');
$listed(['held' => [$there], 'light' => [$there]], $here)->refresh();
check('one that is held for refusals only may sign in', $try($here, '203.0.113.36', '/login', 'POST', 200, 'right'), null);
check('and is let go at once, though the list still names it', $try($here), null);

$store->kept = [];
$listed()->refresh();
$clock += 5;
$try([], '203.0.113.37', $trick);
check('held on a trick', $try([], '203.0.113.37'), 'outside');
$maze = $listed();
$given = $maze->mark($request = new Request('GET', '/', $program, '203.0.113.37'), $maze->handle($request));
$carries = static function () use ($listed, $given): ?string {
    return $listed()->handle(new Request('GET', '/', ['user-agent' => 'axios/1', 'cookie' => explode(';', $given)[0]], '192.0.2.88'))->do ?? null;
};
for ($number = 0; $number < 12; $number++) {
    $try([], '203.0.113.35', '/api/gone-' . chr(97 + $number), 'GET', 404);
}
check('and one on what it was refused', $try([], '203.0.113.35'), 'outside');
$clock += 5;
$listed(['letGo' => $clock])->refresh();
check('the owner lets everybody go on the private page', [$try([], '203.0.113.37'), $try([], '203.0.113.35')], [null, null]);
check('the mark it was given is worth nothing any more', [strlen($given) > 32, $carries()], [true, null]);
$clock += 1;
$try([], '203.0.113.35', '/api/gone-z', 'GET', 404);
check('nor does one more dead address bring it back', $try([], '203.0.113.35'), null);
$clock += 5;
$try([], '203.0.113.37', $trick);
check('and whoever goes on is held again', $try([], '203.0.113.37'), 'outside');
$listed(['letGo' => $clock - 5])->refresh();
check('which the next list does not undo', $try([], '203.0.113.37'), 'outside');
$listed(['letGo' => $clock + 86400])->refresh();
check('nor can a list let go of whoever comes later', [$try([], '203.0.113.38', $trick), $clock += 1, $try([], '203.0.113.38', $trick), $clock += 1, $try([], '203.0.113.38')], ['outside', $clock - 1, 'outside', $clock, 'outside']);

$store->kept = [];
$listed()->refresh();
$clock += 5;
foreach (['203.0.113.51', '203.0.113.52'] as $address) {
    $try([], $address, $trick);
}
$both = [$name('203.0.113.51', 'curl/8'), $name('203.0.113.52', 'curl/8')];
$listed(['held' => $both])->refresh();
$clock += 5;
$listed(['held' => [$both[1]], 'letGo' => $clock])->refresh();
check('the owner lets one of two go: it is, and the other one is held as before', [$try([], '203.0.113.51'), $try([], '203.0.113.52')], [null, 'outside']);
$clock += 60;
$listed(['held' => [$both[1]], 'letGo' => $clock - 60])->refresh();
check('also with the list after that', [$try([], '203.0.113.51'), $try([], '203.0.113.52')], [null, 'outside']);

// ---- a list from long ago

// All three ways to be on one: by one's own name, by an address that somebody else hunted from, and by a sign-in, wherever that is shown.
$session = 'Zk3vQ8xW1pLr6TnY4sBd';
$digest = static function (string $what, string $of): string {
    return substr(hash('sha256', "cantic-decoy-$what:cd_x:$of"), 0, 16);
};
$names = ['ttlSeconds' => 60, 'held' => [$name('203.0.113.61', 'curl/8'), $digest('address', '203.0.113.62')], 'logins' => [$digest('login', $session)]];
/** Somebody comes while the service would say this: what becomes of them, and for how many answers of its they waited. */
$comes = static function (string $from, array $headers, array $says) use ($listed, &$asked): array {
    $asked = [];
    return [$listed($says)->handle(new Request('GET', '/pricing', $headers, $from))->do ?? null, count($asked)];
};
foreach (['their own name' => ['203.0.113.61', $program], 'the address of somebody who hunted' => ['203.0.113.62', ['user-agent' => 'monitor/1.0']], 'what they are signed in with' => ['203.0.113.64', $person + ['cookie' => "sid=$session"]]] as $by => [$from, $headers]) {
    $store->kept = [];
    $listed($names)->refresh();
    $clock += 90;
    check("held by $by: nobody waits for another list than that of a moment ago", $comes($from, $headers, []), ['outside', 0]);
    $clock += 3 * 3600;
    check('hours later somebody whom it does not name waits for nothing', $comes('203.0.113.65', $person, []), [null, 0]);
    check("whoever is held by $by alone waits for the next, and stays held where that still says so", $comes($from, $headers, $names), ['outside', 1]);
    $clock += 3 * 3600;
    check('and goes through at once where it is over', $comes($from, $headers, []), [null, 1]);
    // Where none is to be had.
    $listed($names)->refresh();
    $since = $clock;
    $clock += 3 * 3600;
    check("held by $by where the service is away: by the old list", $comes($from, $headers, ['down' => true]), ['outside', 1]);
    check('and the next one does not wait for it again', $comes($from, $headers, ['down' => true]), ['outside', 0]);
    $clock = $since + 86399;
    check('for a day', $comes($from, $headers, ['down' => true])[0], 'outside');
    $clock = $since + 86401;
    check('and no longer', $comes($from, $headers, ['down' => true])[0], null);
}
// One who hunted here is held by what this copy saw itself.
$store->kept = [];
$listed($names)->refresh();
$clock += 3 * 3600;
$try([], '203.0.113.66', $trick);
$clock += 60;
check('whoever is held here waits for no list', $comes('203.0.113.66', $program, []), ['outside', 0]);

// ---- a service that does not answer

$store->kept = [];
$asked = [];
$listed()->refresh(2);
check('where somebody waits for it, it is given two seconds at most', array_unique(array_column($asked, 2)), [2]);
$waits = [];
for ($time = 0; $time < 6; $time++) {
    $from = $clock;
    $listed(['down' => true])->refresh();
    while (!$listed()->isStale()) {
        $clock += 10;
    }
    $waits[] = $clock - $from;
}
check('it is asked again after a minute, and later each time', $waits, [60, 120, 240, 480, 480, 480]);
check('and the list there is stays in use', $try([], '203.0.113.39', $trick), 'outside');

// A hunter goes on while the service hangs: it does not get to keep the website's processes waiting.
$store->kept = [];
$listed()->refresh();
$asked = [];
$hunts = static function (int $times) use ($listed, $program, $trick): void {
    for ($time = 0; $time < $times; $time++) {
        $maze = $listed(['down' => true]);
        $maze->handle(new Request('GET', "$trick&n=$time", $program, '203.0.113.40'));
        $maze->handle(new Request('POST', '/api/x', $program, '203.0.113.40'));
        $maze->finish(false);
    }
};
$hunts(50);
check('a service that hangs is asked once, and left alone for a minute', count($asked), 1);
$clock += 61;
$hunts(5);
check('and then once more', count($asked), 2);
$listed()->refresh();
$asked = [];
$hunts(1);
check('a list that arrives says that it is back', count($asked) > 0, true);

// ---- what the owner's own request shows

foreach ([
    ['203.0.113.5', [], 'direct'],
    ['203.0.113.5', ['x-forwarded-for' => '203.0.113.5'], 'direct'],
    ['203.0.113.5', ['x-forwarded-for' => '10.0.0.7, 203.0.113.5', 'x-real-ip' => '203.0.113.5'], 'direct'],
    ['10.0.0.1', ['x-forwarded-for' => '203.0.113.5'], '1'],
    ['198.51.100.200', ['x-forwarded-for' => '203.0.113.5'], '1'],
    ['10.0.0.1', ['x-forwarded-for' => '203.0.113.5, 10.0.0.9'], '2'],
    ['10.0.0.1', ['x-real-ip' => '203.0.113.5'], 'real'],
    ['104.16.0.9', ['x-forwarded-for' => '203.0.113.5', 'cf-connecting-ip' => '203.0.113.5'], ''],
    ['10.0.0.1', [], ''],
    ['127.0.0.1', ['x-forwarded-for' => '127.0.0.1'], ''],
    ['10.0.0.1', ['x-forwarded-for' => '1.1.1.1,2.2.2.2,3.3.3.3,4.4.4.4,5.5.5.5,6.6.6.6'], ''],
    // A service in front with an address on the open internet, which says it in X-Real-IP alone.
    ['198.51.100.200', ['x-real-ip' => '203.0.113.5'], 'real'],
    ['203.0.113.5', ['x-real-ip' => '203.0.113.5'], 'direct'],
    // The host, or the owner's own company, adds an address that says nothing.
    ['203.0.113.5', ['x-real-ip' => '127.0.0.1'], 'direct'],
    ['203.0.113.5', ['x-forwarded-for' => '10.1.2.3'], 'direct'],
    ['203.0.113.5', ['x-forwarded-proto' => 'https'], 'direct'],
    ['203.0.113.5', ['cf-connecting-ip' => '203.0.113.5'], 'direct'],
    ['203.0.113.5', ['cf-connecting-ip' => '198.51.100.9'], ''],
    ['203.0.113.5', ['via' => '1.1 somewhere'], ''],
] as [$connected, $headers, $should]) {
    check("shown from $connected " . json_encode($headers), Visitors::shownBy($connected, $headers), $should);
    if ($should !== '') {
        // By that word, the owner's request is the owner's, and whatever a stranger writes in front of it changes nothing.
        check('and by it the owner is known', Visitors::of($should, $connected, $headers, 0), ['203.0.113.5', true]);
        $forged = $headers;
        if (isset($forged['x-forwarded-for']) && $should !== 'direct') {
            $forged['x-forwarded-for'] = '66.249.66.1, ' . $forged['x-forwarded-for'];
        }
        check('nor can anybody pass for somebody else', Visitors::of($should, $connected, $forged, 0), ['203.0.113.5', true]);
    }
}
// An owner who comes past what everybody else comes through must not make one visitor of all of them.
$day = 86400;
foreach ([
    'nothing seen' => [[], ''],
    'only ever straight here' => [['direct' => 1], 'direct'],
    'through a service, and once past it' => [['1' => 5 * $day, 'direct' => 6 * $day], '1'],
    'once past it, first' => [['direct' => 6 * $day, '1' => 5 * $day], '1'],
    'through two, and through one of them' => [['1' => 9 * $day, '2' => 8 * $day], '2'],
    'a service that was there until three weeks ago' => [['1' => 5 * $day, 'direct' => 26 * $day], 'direct'],
    'one that is new' => [['direct' => 1, '1' => 90 * $day], '1'],
    // The same by the days on which each was seen.
    'a page through a company\'s own proxy, and straight here ever since' => [['direct' => [1, 2, 3, 4, 5, 6], '1' => [4]], 'direct'],
    'the same on the first day after it' => [['direct' => [1, 2, 3, 4, 5], '1' => [4]], 'direct'],
    'the same on that very day' => [['direct' => [1, 2, 3, 4], '1' => [4]], '1'],
    'a service put in front today' => [['direct' => [1, 2, 3, 4, 5, 6, 7], '1' => [7]], '1'],
    'one that is used every day, and past which the owner came now and then' => [['direct' => [3, 6, 9], '1' => [1, 2, 3, 4, 5, 6, 7, 8, 9]], '1'],
    'one that was taken away' => [['1' => [1, 2, 3], 'direct' => [4, 5, 6, 7]], 'direct'],
    'two, one of which was taken away' => [['2' => [1], '1' => [2, 3], 'direct' => []], '1'],
] as $what => [$seen, $should]) {
    check("what counts of what the owner's pages showed: $what", Visitors::frontFrom($seen), $should);
}
check('what a page shows is kept by the day, and for two weeks', [Visitors::alsoSeen([], 'direct', 100), Visitors::alsoSeen(['direct' => [100]], 'direct', 100), Visitors::alsoSeen(['direct' => [80, 99], '1' => 100 * $day], 'direct', 101)], [['direct' => [100]], ['direct' => [100]], ['direct' => [99, 101], '1' => [100]]]);
check('where a service stands in front, one that came past it is whoever connected', [Visitors::of('1', '203.0.113.5', [], 0), Visitors::of('1', '10.0.0.1', [], 0), Visitors::of('1', '198.51.100.200', ['x-forwarded-for' => '203.0.113.5'], 0)], [['203.0.113.5', true], ['', false], ['203.0.113.5', true]]);

// Settings and files of an older version, which wrote some of them in another way.
$store = new Memory($now);
$old = 'h-' . $name('203.0.113.140', 'curl/8');
$store->put($old, ['to' => $clock + 500, 'light' => false], 500);
$store->put('pack', ['addresses' => [], 'areas' => [], 'held' => [$name('203.0.113.141', 'curl/8') => true], 'hunt' => true, 'watch' => false, 'freshUntil' => $clock + 500], 500);
$store->put('s-' . substr(hash('sha256', "cantic-decoy-visitor:cd_x:203.0.113.142\n$CHROME\nbrowser"), 0, 16), ['0123456789abcdef' => $clock, 'fedcba9876543210' => $clock], 500);
$store->put('d-' . $name('203.0.113.143', 'curl/8'), [['disguise', $clock, '0123456789ab']], 500);
$older = static function (string $from, string $target, array $headers) use ($store, $now): ?string {
    return (new Maze($store, ['key' => 'cd_x', 'connected' => true, 'send' => static function () {
        return null;
    }], $now))->handle(new Request('GET', $target, $headers, $from))->do ?? null;
};
check('what an older version wrote down is read without a word', [$older('203.0.113.141', '/', $program), $older('203.0.113.142', $trick, $person), $older('203.0.113.143', '/', ['x-originating-ip' => '127.0.0.1'] + $program)], ['outside', 'outside', null]);
// Where the owner was seen to come straight here, a header that claims otherwise lets nobody off.
$store = new Memory($now);
$claims = ['x-forwarded-for' => '192.0.2.200'] + $program;
$ask($store, '203.0.113.80', $trick, $claims, 'GET', 200, ['front' => 'direct']);
check('a header that says it came through a proxy does not let a hunter off', $ask($store, '203.0.113.80', '/', $claims, 'GET', 200, ['front' => 'direct'])->do ?? null, 'outside');
check('under any other one it writes there', $ask($store, '203.0.113.80', '/', ['x-forwarded-for' => '192.0.2.201'] + $program, 'GET', 200, ['front' => 'direct'])->do ?? null, 'outside');

// ---- its list

$clock = 1800000000;
$asked = [];
$listed = static function (array $more = []) use ($now, &$asked): Maze {
    static $store = null;
    $store = $store ?? new Memory($now);
    return new Maze($store, $more + ['key' => 'cd_x', 'connected' => true, 'send' => static function ($method, $address) use (&$asked) {
        $asked[] = "$method $address";
        return ['status' => 200, 'body' => json_encode(['version' => '1', 'mode' => 'active', 'hunt' => true, 'traps' => [], 'prefixes' => [], 'advertise' => ['robots' => []]])];
    }], $now);
};
$looks = static function (array $more = []) use ($listed, $program): ?Outcome {
    $maze = $listed($more);
    $outcome = $maze->handle(new Request('GET', '/.well-known/cantic-decoy-check-' . substr($maze->token('check'), 0, 16), $program, '198.51.100.99'));
    $maze->finish(false);
    return $outcome;
};
check('the service that looks for it is answered', $looks()->body ?? null, hash('sha256', 'cantic-decoy-check:cd_x'));
check('and its list is fetched then, whatever else fetches it', $asked, ['GET https://maze.cantic.ai/v1/pack']);
$clock++;
$looks();
check('not again for each of many looks', count($asked), 1);
$clock += 2;
$looks();
check('but again for a later one, though the list it has is not old', count($asked), 2);
$clock += 10;
$looks(['key' => 'own_1', 'connected' => false]);
check('a website that never switched the maze on asks nobody', count($asked), 2);
$maze = $listed();
$maze->handle(new Request('GET', '/', $program, '198.51.100.98'));
$maze->finish(true);
check('and an ordinary request fetches nothing while the list is fresh', count($asked), 2);

// ---- something on the way that keeps what it must not

$clock = 1800000000;
$store = new Memory($now);
$ask($store, '203.0.113.120', $trick, $program);
$given = explode(';', $markOf($store, '203.0.113.120', '/', $program))[0];
check('a hunter has a mark', strlen($given) > 32, true);
$withIt = static function (int $number, array $more = []) use ($CHROME, $person, $given): array {
    return $more + ['user-agent' => "$CHROME v$number", 'cookie' => $given] + $person;
};
// It comes back from three places as programs: that is what the mark is for.
foreach ([1, 2, 3, 4, 5] as $place) {
    check("a program with it is held, from place $place", $ask($store, "192.0.2.$place", '/', ['user-agent' => "tool/$place", 'cookie' => $given])->do ?? null, 'outside');
}
// And then a cache hands it to everybody who opens the page.
$shut = [];
foreach (range(1, 9) as $number) {
    $clock += 5;
    $shut[] = ($ask($store, "198.51.100.$number", '/', $withIt($number))->do ?? null) === 'outside' ? 'x' : '.';
}
check('from the fourth customer on it is worth nothing', implode('', $shut), 'xxx......');
check('and whoever was held for it is let go', [$ask($store, '198.51.100.1', '/', $withIt(1)), $ask($store, '198.51.100.2', '/', $withIt(2)), $ask($store, '198.51.100.3', '/', $withIt(3))], [null, null, null]);
check('something that hunts is held all the same', [$ask($store, '203.0.113.121', $trick, $program)->do ?? null, $ask($store, '203.0.113.121', '/', $program)->do ?? null], ['outside', 'outside']);
check('and gets no mark for a day', $markOf($store, '203.0.113.121', '/x', $program), '');
$clock += 86401;
$ask($store, '203.0.113.122', $trick, $program);
check('after that it does again', strlen($markOf($store, '203.0.113.122', '/', $program)) > 32, true);

// ---- the owner's own browser

$clock = 1800000000;
$store = new Memory($now);
$works = ['ownersSecret' => 'only this website knows', 'ownersWorkAt' => ['/wp-admin/', '/wp-json/', '?rest_route=']];
$alone = static function (Store $store, array $more = []) use ($alone, $works): Maze {
    return $alone($store, $more + $works);
};
$ask = static function (Store $store, string $from, string $target, array $headers, string $method = 'GET', int $status = 200) use ($alone) {
    $maze = $alone($store);
    $request = new Request($method, $target, $headers, $from);
    $outcome = $maze->handle($request);
    if ($outcome === null) {
        $maze->answered($request, $status);
    }
    return $outcome;
};
$mark = $alone($store)->ownersMark();
$owner = ['cookie' => "wordpress_logged_in_x=1; cantic_owner=$mark"] + $person;
$tricks = ['/?a=1%27+OR+%271%27%3D%271', $trick, '/?cmd=%3Bcat+%2Fetc%2Fpasswd', '/?b=1+UNION+SELECT+password+FROM+users'];
foreach ($tricks as $one) {
    check("what the owner tries is kept from the website like anybody's: $one", $ask($store, '198.51.100.30', $one, $owner)->do ?? null, 'outside');
}
for ($number = 0; $number < 60; $number++) {
    $ask($store, '198.51.100.30', '/gone-' . chr(97 + $number % 26) . chr(97 + intdiv($number, 26)), $owner, 'GET', 404);
}
for ($number = 0; $number < 15; $number++) {
    $ask($store, '198.51.100.30', '/wp-login.php', $owner, 'POST', 401);
}
check('and never costs them their website', [$ask($store, '198.51.100.30', '/', $owner), $ask($store, '198.51.100.30', '/wp-login.php', $owner, 'POST')], [null, null]);
check('nor do they get a mark', $markOf($store, '198.51.100.30', $trick, $owner, $works), '');
check('where they work, nobody looks over their shoulder', [$ask($store, '198.51.100.30', '/wp-admin/edit.php?s=1%27+OR+%271%27%3D%271', $owner), $ask($store, '198.51.100.30', '/wp-json/wp/v2/block-renderer/core/html?attributes[content]=%3Ciframe+src%3D%22https://maps.example/%22%3E', $owner), $ask($store, '198.51.100.30', '/?rest_route=/wp/v2/x&a=%3Cscript%3E', $owner)], [null, null, null]);
check('a stranger there is looked at like anywhere', $ask($store, '198.51.100.31', '/wp-json/x?a=%3Cscript%3E', $person)->do ?? null, 'outside');
$reads = ['/wp-admin/admin.php?page=x&tab=%3Cscript%3Ealert(1)%3C/script%3E', '/?rest_route=/x&a=%3Cscript%3E'];
foreach (['a link in a message' => 'none', 'another website' => 'cross-site'] as $what => $from) {
    foreach ($reads as $one) {
        check("a trick in $what that they open is kept from the website: $one", $ask($store, '198.51.100.30', $one, ['sec-fetch-site' => $from] + $owner)->do ?? null, 'outside');
    }
}
check('and an ordinary link there is theirs', $ask($store, '198.51.100.30', '/wp-admin/post.php?post=1&action=edit', ['sec-fetch-site' => 'none'] + $owner), null);
check('an address in the query that only names where they work is none', $ask($store, '198.51.100.30', '/?x=%3Cscript%3E&redirect_to=/wp-admin/', $owner)->do ?? null, 'outside');
check('only the front page asks for a REST address in its query', $ask($store, '198.51.100.30', '/?x=%3Cscript%3E&rest_route=/x', $owner)->do ?? null, 'outside');
foreach ($tricks as $one) {
    $ask($store, '198.51.100.30', $one, $person);
}
check('somebody else with the same browser at the same address is shut out for it', $ask($store, '198.51.100.30', '/', $person)->do ?? null, 'outside');
check('and the owner still is not', $ask($store, '198.51.100.30', '/', $owner), null);
foreach (['made up' => dechex($clock) . str_repeat('a', 32), 'another website\'s' => (new Maze(new Memory($now), ['key' => 'own_1', 'ownersSecret' => 'another one'], $now))->ownersMark(), 'cut short' => substr($mark, 0, 30)] as $what => $false) {
    check("a mark that is $what is none", $ask($store, '198.51.100.30', '/', ['cookie' => "cantic_owner=$false"] + $person)->do ?? null, 'outside');
}
check('in a network of websites, one is not known by the mark of another', $alone($store, ['ownersMark' => 'cantic_owner_2'])->ownerSince($owner), null);
check('it stays when the website gets another key', (new Maze($store, ['key' => 'cd_z', 'ownersSecret' => 'only this website knows'], $now))->ownerSince($owner), $clock);
check('a website without a secret takes nobody for its owner', (new Maze($store, ['key' => 'own_1'], $now))->ownerSince(['cookie' => 'cantic_owner=' . (new Maze($store, ['key' => 'own_1'], $now))->ownersMark()]), null);
$clock += 31 * 86400;
check('it stands for thirty days', $alone($store)->ownerSince($owner), null);

// ---- as long as it is not known what the owner chose

$clock = 1800000000;
$isShutOut = static function (Store $store, ?array $answer, array $options = [], bool $isStale = true) use ($now, $trick, $program): bool {
    $maze = new Maze($store, $options + ['key' => 'cd_z', 'connected' => true, 'freshRules' => false, 'warn' => 'strlen', 'send' => static function () use ($answer): ?array {
        return $answer;
    }], $now);
    $isStale && $maze->refresh();
    return $maze->handle(new Request('GET', $trick, $program, '203.0.113.92')) !== null;
};
$says = static function (int $status, ?bool $watch): array {
    return ['status' => $status, 'body' => json_encode(($status === 200 ? ['version' => '1', 'mode' => 'active', 'hunt' => true, 'traps' => [], 'prefixes' => []] : ['error' => 'not yet']) + ($watch === null ? [] : ['watch' => $watch]))];
};
check('nobody is shut out while the service says nothing', [$isShutOut(new Memory($now), null), $isShutOut(new Memory($now), ['status' => 502, 'body' => '<h1>Bad gateway</h1>']), $isShutOut(new Memory($now), $says(202, null)), $isShutOut(new Memory($now), null, [], false)], [false, false, false, false]);
check('unless the owner says so on the website itself, or the plugin has nobody to ask', [$isShutOut(new Memory($now), null, ['hunt' => true]), $isShutOut(new Memory($now), null, ['connected' => false])], [true, true]);
check('nor does that hold where they say otherwise', [$isShutOut(new Memory($now), $says(200, false), ['hunt' => 'watch']), $isShutOut(new Memory($now), null, ['connected' => false, 'hunt' => 'watch'])], [false, false]);
foreach ([200, 202, 409, 502] as $status) {
    check("the service says it with a $status", [$isShutOut(new Memory($now), $says($status, false)), $isShutOut(new Memory($now), $says($status, true))], [true, false]);
}
foreach ([true, false] as $watch) {
    $kept = new Memory($now);
    $isShutOut($kept, $says(200, $watch));
    // The list is gone after a week. What the owner chose is not.
    $clock += 400 * 86400;
    check('what was chosen ' . ($watch ? '(to watch)' : '(to lock)') . ' is still known when the service has been away for more than a year', $isShutOut($kept, null), !$watch);
    $kept->forget('pack');
    check('and where the website was taken off it', $isShutOut($kept, ['status' => 401, 'body' => '{"error":"unknown site key"}']), !$watch);
}
// The website's own setting is for where nothing is known, whatever was tried before. What was chosen on the page goes before it.
$kept = new Memory($now);
check('"on" counts as soon as it is set, and no longer', [$isShutOut($kept, null), $isShutOut($kept, null, ['hunt' => true], false), $isShutOut($kept, null, ['hunt' => true]), $isShutOut($kept, null, [], false)], [false, true, true, false]);
$isShutOut($kept, $says(200, true));
check('and does nothing where the owner chose to watch', $isShutOut($kept, null, ['hunt' => true]), false);
// An older version wrote down a list that it had made up, and one that it had heard.
$older = ['failed' => 3, 'askedAt' => $clock - 100, 'freshUntil' => $clock + 100, 'addresses' => [], 'held' => [], 'hunt' => true, 'watch' => false];
foreach ([[0, false], [$clock - 100, true]] as [$listedAt, $should]) {
    $kept = new Memory($now);
    $kept->put('pack', ['listedAt' => $listedAt] + $older, 604800);
    check($should ? 'a list that an older version heard says what was chosen' : 'one that it made up says nothing', $isShutOut($kept, null), $should);
}
// Two websites with a key each keep things in one folder, and a website may get another key: what one of them chose is nothing to the other.
$kept = new Memory($now);
$isShutOut($kept, $says(200, true));
check('the neighbour locks, and this one goes on watching', [$isShutOut($kept, $says(200, false), ['key' => 'cd_neighbour']), $isShutOut($kept, null, [], false), $isShutOut($kept, null, ['key' => 'cd_new'], false)], [true, false, false]);
// Two requests ask for the list at once. The one that fails late has the older word.
$kept = new Memory($now);
$isShutOut($kept, $says(200, false));
$late = new Maze($kept, ['key' => 'cd_z', 'connected' => true, 'freshRules' => false, 'warn' => 'strlen', 'send' => static function (): ?array {
    return null;
}], $now);
$late->isStale();
$isShutOut($kept, $says(200, true));
$late->refresh();
check('a request for the list that fails late does not bring the lock back', $isShutOut($kept, null, [], false), false);
$kept = new Memory($now);
check('a website that is paused stands still, also with a list that it has', [$isShutOut($kept, $says(200, false)), $isShutOut($kept, $says(403, true))], [true, false]);

// ---- a demonstration, and a website that was taken off the service

$clock = 1800000000;
$told = [];
$whereItSays = static function (int $status) use ($now, &$told): Maze {
    static $store = null;
    $store = $store ?? new Memory($now);
    return new Maze($store, ['key' => 'cd_y', 'connected' => true, 'send' => static function ($method, $address) use (&$told, $status) {
        $told[] = "$method $address";
        return ['status' => $status, 'body' => $status === 200 ? json_encode(['version' => '1', 'mode' => 'active', 'hunt' => true, 'traps' => ['/backup.zip'], 'prefixes' => [], 'advertise' => ['robots' => []]]) : '{"error":"unknown site key"}'];
    }], $now);
};
$whereItSays(200)->refresh();
$played = new Request('GET', $trick, ['x-decoy-play' => 'x'] + $program, '127.0.0.1');
$played->playedAs = '203.0.113.77';
$maze = $whereItSays(200);
check('a demonstration is caught like the real thing', $maze->handle($played)->do ?? null, 'outside');
$maze->finish(false);
check('and nobody is told of it', $told, ['GET https://maze.cantic.ai/v1/pack']);
$bait = new Request('GET', '/.env', ['x-decoy-play' => 'x'] + $program, '127.0.0.1');
$bait->playedAs = '203.0.113.78';
$maze = $whereItSays(200);
check('nor is the maze asked what to say to one that goes for the bait: it is shut out by itself', [$maze->handle($bait)->do ?? null, $maze->finish(false), $told, array_column($maze->caught(), 'signs')], ['outside', null, ['GET https://maze.cantic.ai/v1/pack'], [['bait'], ['traversal']]]);
$request = new Request('GET', '/backup.zip', $program, '203.0.113.90');
$maze = $whereItSays(200);
$maze->handle($request);
check('its list is in use', $maze->mayBeTheMazes($request), true);
$whereItSays(401)->refresh();
$maze = $whereItSays(200);
$maze->handle(new Request('GET', '/nothing.zip', $program, '203.0.113.90'));
check('a website that was taken off the service has none any more', [$maze->robots(''), $maze->isStale()], ['', true]);
check('only what reads like a robots.txt is the website\'s own: an API that says something at every address has none, nor has a website that shows its first page there', array_map(static function (array $said): bool {
    return Maze::isRobots(...$said);
}, [
    ["User-agent: *\nDisallow: /cart\n", 'text/plain; charset=utf-8'], ["# nothing to say\n", 'text/plain'], ["Sitemap: https://shop.example/sitemap.xml\n", 'application/octet-stream'], ["User-agent: *\nAllow: /\n", ''],
    // PHP says so of whatever a script writes that does not say what it is.
    ["\xEF\xBB\xBFUser-agent: *\nDisallow: /cart\n", 'text/html; charset=UTF-8'],
    ['{"message":"Hello robots.txt!"}', 'application/json'], ["{\n  \"disallow\": \"/cart\"\n}", 'application/json'], ['<urlset></urlset>', 'application/xml'], ["<pre>\nUser-agent: *\n</pre>", 'text/html'], ['', 'text/html'],
]), [true, true, true, true, true, false, false, false, false, false]);
check('and goes on protecting itself', $maze->handle(new Request('GET', $trick, $program, '203.0.113.91'))->do ?? null, 'outside');

// ---- the maze's addresses, when the maze has nothing to say

$clock = 1800000000;
$area = '/portal-' . (new Maze(new Memory($now), ['key' => 'cd_h'], $now))->areaMark() . '/';
$bare = ['/.env', "{$area}admin", '/backup.zip'];
$brings = ['cookie' => 'session=staff', 'authorization' => 'Bearer stolen'] + $program;
$atThe = static function (string $says, bool $held, Request $request, array $options = [], array $more = []) use ($now, $area, $trick, $program): ?string {
    $store = new Memory($now);
    $says = ['nothing' => null, 'nonsense' => ['status' => 200, 'body' => '[1'], 'an error' => ['status' => 500, 'body' => '{"status":200}'], 'that it passes' => ['status' => 200, 'body' => '{"pass":true}'], 'no status' => ['status' => 200, 'body' => '{"headers":[]}'], 'that it is the owner\'s scanner' => ['status' => 200, 'body' => '{"free":true,"pass":true}']][$says];
    $maze = static function () use ($store, $options, $says, $area, $more, $now): Maze {
        return new Maze($store, $options + ['key' => 'cd_h', 'connected' => true, 'send' => static function ($method, $address) use ($says, $area, $more) {
            return substr($address, -8) === '/v1/pack' ? ['status' => 200, 'body' => json_encode($more + ['version' => '1', 'mode' => 'active', 'hunt' => true, 'traps' => ['/backup.zip'], 'prefixes' => [$area], 'advertise' => ['robots' => []]])] : $says;
        }], $now);
    };
    $maze()->refresh();
    if ($held) {
        $maze()->handle(new Request('GET', $trick, $program, $request->connected));
    }
    return $maze()->handle($request)->do ?? null;
};
foreach (['nothing', 'nonsense', 'an error', 'that it passes', 'no status'] as $says) {
    foreach (['/.env', "{$area}admin"] as $address) {
        check("the service says $says of $address: whoever is held gets what a stranger gets", $atThe($says, true, new Request('GET', "$address?a=1", $brings, '203.0.113.92')), 'outside');
        check('and so does whoever touches it for the first time', $atThe($says, false, new Request('GET', "$address?a=1", $brings, '203.0.113.93')), 'outside');
        check('nothing that is sent there gets through', $atThe($says, true, new Request('POST', $address, $brings, '203.0.113.94')), 'refuse');
    }
}
check('also at an address the website may have itself', $atThe('nothing', true, new Request('GET', '/backup.zip', $brings, '203.0.113.95')), 'outside');
foreach ([
    'the machine itself' => [new Request('GET', '/.env', $brings, '127.0.0.1')],
    'a picture in a review' => [new Request('GET', '/.env', ['sec-fetch-dest' => 'image', 'sec-fetch-mode' => 'no-cors'] + $person, '198.51.100.93')],
    'the owner\'s own test' => [new Request('GET', '/.env', ['x-decoy-test' => hash('sha256', 'cantic-decoy-test:cd_h')] + $program, '203.0.113.96')],
    'a website whose hunt is off' => [new Request('GET', '/.env', $program, '203.0.113.96'), ['hunt' => false]],
    'one that only watches' => [new Request('GET', '/.env', $program, '203.0.113.96'), ['hunt' => 'watch']],
    'one whose owner has it only watch' => [new Request('GET', '/.env', $program, '203.0.113.96'), [], ['watch' => true]],
] as $whose => $asked) {
    check("the website answers as ever to $whose", $atThe('nothing', false, ...$asked), null);
}
foreach (['by itself' => [], 'with a maze' => ['connected' => true, 'send' => static function () {
    return ['status' => 200, 'body' => '{"pass":true}'];
}]] as $how => $options) {
    $store = new Memory($now);
    $maze = new Maze($store, ['key' => 'cd_h', 'hunt' => 'watch'] + $options, $now);
    check("one that only watches, $how, lists whoever asks for the bait like anything else that it would shut out, and holds nobody", [$maze->handle(new Request('GET', '/.git/config', $program, '203.0.113.96')), array_column($maze->caught(), 'signs'), preg_grep('/^h-/', array_keys($store->kept))], [null, [['bait']], []]);
}
$store = new Memory($now);
$maze = new Maze($store, ['key' => 'cd_h', 'hunt' => 'watch'], $now);
$maze->handle(new Request('GET', '/.env', $program, '203.0.113.95'));
foreach (array_merge(['/.git/config'], array_fill(0, 59, '/.env')) as $address) {
    $maze->handle(new Request('GET', $address, $program, '203.0.113.96'));
}
$maze->handle(new Request('GET', '/.env', ['user-agent' => 'another/1'] + $program, '203.0.113.96'));
check('whoever goes on and on is one line of the list, with how often it was and where it began, and pushes nobody else off it', array_map(static function (array $one): array {
    return [$one['from'], $one['path'], $one['times'] ?? 1];
}, $maze->caught()), [['203.0.113.96', '/.env', 1], ['203.0.113.96', '/.git/config', 60], ['203.0.113.95', '/.env', 1]]);
check('and to the owner\'s own scanner', $atThe('that it is the owner\'s scanner', true, new Request('GET', '/.env', $program, '203.0.113.97')), null);

// ---- asking the website beside a request

$store = new Memory($now);
$questions = new Beside($store, $now);
$took = array_map([$questions, 'takePlace'], ['a', 'b', 'c', 'd']);
$questions->leavePlace('b');
check('a few requests may wait for another one at the same time, and no more of them', [$took, $questions->takePlace('e'), $questions->takePlace('f')], [[true, true, true, false], true, false]);
$clock += 61;
check('one that nobody has seen to its end does not count for ever', $questions->takePlace('f'), true);
$name = str_repeat('0b', 16);
$_SERVER['DOCUMENT_ROOT'] = '/srv/shop';
$store->put("q-$name", ['asked' => ['at' => '/srv/shop', 'from' => [], 'headers' => [], 'how' => []]], 60);
$_SERVER['DOCUMENT_ROOT'] = '/srv/another';
$others = $questions->takeUp($name);
$_SERVER['DOCUMENT_ROOT'] = '/srv/shop';
check('a question is told once, to the website it is for, and to nobody who makes a name up', [$others, isset($questions->takeUp($name)['at']), $questions->takeUp($name), $questions->takeUp(str_repeat('0c', 16)), $questions->takeUp('../pack')], [null, true, null, null, null]);
$isDeaf = static function () use ($questions): bool {
    $hasHeard = new \ReflectionMethod($questions, 'hasHeard');
    PHP_VERSION_ID < 80100 && $hasHeard->setAccessible(true);
    $hasHeard->invoke($questions, false);
    return !$questions->hears();
};
$pauses = [];
for ($time = 0; $time < 8; $time++) {
    $from = $clock;
    for ($deaf = $isDeaf(); $deaf && $clock < $from + 50000; $deaf = !$questions->hears()) {
        $clock += 30;
    }
    $pauses[] = $clock - $from;
}
check('a website that does not hear is left alone, longer every time', $pauses, [60, 240, 960, 3840, 15360, 21600, 21600, 21600]);
$isDeaf();
$hasHeard = new \ReflectionMethod($questions, 'hasHeard');
PHP_VERSION_ID < 80100 && $hasHeard->setAccessible(true);
$hasHeard->invoke($questions, true);
check('and as soon as it does, all of that is forgotten', [$questions->hears(), $store->get('deaf')], [true, null]);

// ---- a page of the maze's, as any website sends one

$page = static function (string $action): string {
    return "<!DOCTYPE html><html lang=\"en\"><head><title>Sign in</title></head><body><form method=\"post\" action=\"$action\"><input name=\"user\"><input type=\"password\" name=\"password\"><button>Go</button></form></body></html>";
};
$headersOf = static function (string $path, string $text, array $headers, string $from = '203.0.113.99', string $type = 'text/html; charset=utf-8') use ($now, $area): array {
    $maze = new Maze(new Memory($now), ['key' => 'cd_h', 'connected' => true, 'send' => static function ($method, $address) use ($area, $text, $type) {
        return ['status' => 200, 'body' => json_encode(substr($address, -8) === '/v1/pack' ? ['version' => '1', 'mode' => 'active', 'hunt' => true, 'traps' => [], 'prefixes' => [$area], 'advertise' => ['robots' => []]] : ['status' => 200, 'headers' => [['content-type', $type]], 'bodyBase64' => base64_encode($text)])];
    }], $now);
    $maze->refresh();
    $outcome = $maze->handle(new Request('GET', $path, $headers, $from));
    $said = array_column($outcome->headers ?? [['none', '']], 1, 0);
    unset($said['Content-Type'], $said['Cache-Control']);
    return $said;
};
$apart = ['Content-Security-Policy' => "sandbox allow-forms; form-action 'self'", 'X-Content-Type-Options' => 'nosniff'];
check('a page of the maze\'s that can do nothing goes to a program as any website sends one', [$headersOf("{$area}admin", $page("{$area}token"), $program), $headersOf("{$area}admin", $page("{$area}admin"), $program)], [[], []]);
foreach (['/api/login', '/', 'https://evil.example/', "{$area}../account"] as $action) {
    check("but not one that would send what is written in it to $action", $headersOf("{$area}admin", $page($action), $program), strpos($action, $area) === 0 ? [] : $apart);
}
check('a person\'s browser is told all the same: no password of the website\'s is to be filled in there by itself', $headersOf("{$area}admin", $page("{$area}admin"), $person), $apart);
$oldPhone = ['user-agent' => 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1', 'accept-language' => 'es', 'host' => 'shop.example.com'];
check('so is an old one, and one whose address nobody vouches for', [$headersOf("{$area}admin", $page("{$area}admin"), $oldPhone), $headersOf("{$area}admin", $page("{$area}admin"), ['via' => '1.1 x'] + $person)], [$apart, $apart]);
check('and a program is not, wherever it comes from', $headersOf("{$area}admin", $page("{$area}admin"), ['via' => '1.1 x'] + $program), []);
check('at an address that is the maze\'s for another reason no form is anything but ink', $headersOf('/.env', $page("{$area}admin"), $program), ['Content-Security-Policy' => "sandbox; form-action 'none'", 'X-Content-Type-Options' => 'nosniff']);
check('a drawing is no page like that', $headersOf("{$area}admin", '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>', $program, '203.0.113.99', 'image/svg+xml'), $apart);
$slowest = 0.0;
foreach (['<', '<p ', '<p class="', '<!--', '<a href=', '<style>', '<p id id id ', 'x="', '&', '<p class="a" '] as $piece) {
    $text = substr(str_repeat($piece, 300000), 0, 300000);
    $started = microtime(true);
    foreach (['text/html; charset=utf-8', 'application/xml'] as $type) {
        Inert::isPage($type, $text, static function (): bool {
            return true;
        });
    }
    $slowest = max($slowest, microtime(true) - $started);
}
check('that is told quickly, however a page is made', $slowest < 1.0, true);

// ---- when bait is bait: only for whoever asks plainly

$baited = static function (string $method, string $target, array $headers) use ($now, $area): bool {
    $maze = new Maze(new Memory($now), ['key' => 'cd_h', 'connected' => true, 'send' => static function ($method, $address) use ($area) {
        return ['status' => 200, 'body' => json_encode(['version' => '1', 'mode' => 'active', 'hunt' => true, 'traps' => ['/backup.zip'], 'prefixes' => [$area], 'advertise' => ['robots' => []]])];
    }], $now);
    $maze->refresh();
    $request = new Request($method, $target, $headers, '203.0.113.98');
    return $maze->handle($request) === null && $maze->mayBeTheMazes($request);
};
foreach (['/backup.zip', '/api/admin/export'] as $address) {
    check("$address is the maze's to a program that asks for it", $baited('GET', $address, $program), true);
    check('and to a person who goes there', $baited('GET', $address, $person), true);
    check('not with something in its query, which only a real one would have', $baited('GET', "$address?id=7", $program), false);
    check('nor where something is sent to it, a payment say', $baited('POST', $address, $program), false);
    check('nor to a page that looks whether it is there', $baited('GET', $address, ['sec-fetch-dest' => 'empty', 'sec-fetch-mode' => 'cors'] + $person), false);
}

// ---- how long

$clock = 1800000000;
$store = new Memory($now);
$ask($store, '203.0.113.110', $trick, $program);
// One and the same thing on three pages is one thing.
foreach (['/?file=..%2F..%2Fetc%2Fpasswd', '/?file=..%2F..%2Fetc%2Fpasswd&n=2', '/?id=1%27%20or%201=1', '/?id=1%20union%20select%201,2'] as $one) {
    $isOne[] = $ask($store, '198.51.100.110', '/', $person) === null;
    $ask($store, '198.51.100.110', $one, $person);
}
check('three different things hold a person\'s browser, and one that is carried along from page to page is one', $isOne, [true, true, true, true]);
$both = static function () use ($ask, &$store, $person, $program): array {
    return [$ask($store, '203.0.113.110', '/', $program)->do ?? null, $ask($store, '198.51.100.110', '/', $person)->do ?? null];
};
check('a program and a person\'s browser are held', $both(), ['outside', 'outside']);
// Somebody beside them, who shows nothing either, is given no mark: that comes with the answer to what they do.
check('and a mark is only given for what they do', $markOf($store, '198.51.100.110', '/', $person), '');
$given = explode(';', $markOf($store, '198.51.100.110', '/?id=1%20union%20select%201,2,3', $person))[0];
check('by which it is known elsewhere, and nobody beside it is', [$ask($store, '198.51.100.111', '/', ['cookie' => $given] + $person)->do ?? null, $ask($store, '198.51.100.111', '/', $person)->do ?? null], ['outside', null]);
$clock += 3599;
check('both for an hour', $both(), ['outside', 'outside']);
$clock += 2;
check('and the program for longer: somebody beside them may have the very same browser', $both(), ['outside', null]);
check('and the mark of the one who hunted is over with it: whoever sits at that computer next did nothing', $ask($store, '198.51.100.110', '/', ['cookie' => $given] + $person)->do ?? null, null);
check('a program that goes on with it is known by it for a day', $ask($store, '198.51.100.112', '/', ['cookie' => $given, 'user-agent' => 'scrapy/2.13'])->do ?? null, 'outside');
$clock += 82799;
check('a program for a day', $both()[0], null);

// ---- coming back from another website, and what somebody types

$store = new Memory($now);
$back = ['sec-fetch-site' => 'cross-site'] + $person;
foreach (['/thanks?name=O%27', '/.env', $trick] as $planted) {
    $ask($store, '198.51.100.111', $planted, ['sec-fetch-dest' => 'image', 'sec-fetch-mode' => 'no-cors'] + $back);
}
check('pictures on another website cost nobody their way back from where they paid', $ask($store, '198.51.100.111', '/order-received/', $back), null);
$store = new Memory($now);
foreach (['O', 'O%27', 'O%27B', 'O%27Br', 'O%27Brien', 'O%27Brien%20%27'] as $typed) {
    $said = $ask($store, '198.51.100.112', "/find?city=$typed", ['sec-fetch-dest' => 'empty', 'sec-fetch-mode' => 'cors'] + $person);
}
check('what a field held while somebody typed in it is one thing', $said, null);
$typed = static function (array $all, array $who, string $from) use ($ask, $now): ?string {
    $store = new Memory($now);
    foreach ($all as $one) {
        $ask($store, $from, '/find?q=' . rawurlencode($one), $who);
    }
    // One that is nothing but a trick is turned away by itself. Whoever typed it goes on.
    return $ask($store, $from, '/', $who)->do ?? null;
};
$typing = array_map(static function ($length) {
    return "' or 1=" . substr('123456789', 0, $length);
}, range(1, 9));
check('also where each of its letters looks odder than the last: somebody writes about databases', $typed($typing, ['sec-fetch-dest' => 'empty', 'sec-fetch-mode' => 'cors'] + $person, '198.51.100.113'), null);
check('one different thing after another is not', $typed(["' or 1=1", "' or 2=2", "'; drop table users", '<script>alert(1)</script>', '{{7*7}}', '; cat /etc/passwd'], ['sec-fetch-dest' => 'empty', 'sec-fetch-mode' => 'cors'] + $person, '198.51.100.114'), 'outside');

// ---- another copy of the plugin on this website

$store = new Memory($now);
$fetched = 0;
$copy = static function (bool $gone, string $from, array $headers) use ($now, $store, &$fetched): void {
    $maze = new Maze($store, ['key' => 'cd_x', 'connected' => true, 'send' => static function ($method, $address) use (&$fetched) {
        $fetched++;
        return ['status' => 200, 'body' => json_encode(['version' => '1', 'mode' => 'active', 'hunt' => true, 'traps' => [], 'prefixes' => [], 'ttlSeconds' => 3600, 'advertise' => ['robots' => []]])];
    }], $now);
    $request = new Request('GET', '/', $headers, $from);
    $maze->handle($request) === null && $maze->answered($request, 200);
    $maze->finish(false, 24, $gone);
};
(new Maze($store, ['key' => 'cd_x', 'connected' => true, 'send' => static function () {
    return ['status' => 200, 'body' => '{"version":"1","mode":"active","hunt":true,"traps":[],"ttlSeconds":3600}'];
}], $now))->refresh();
$times = [];
foreach ([[5, true, '203.0.113.1', $program], [6, true, '203.0.113.2', $person], [0, false, '203.0.113.2', $program], [0, true, '203.0.113.4', $program], [15, true, '203.0.113.2', $program], [16, true, '203.0.113.2', $program], [5, true, '203.0.113.3', $program]] as [$later, $gone, $from, $headers]) {
    $clock += $later;
    $copy($gone, $from, $headers);
    $times[] = $fetched;
}
check('the list is asked for sooner when a program comes, behind its back, and for nobody else', $times, [0, 0, 0, 1, 1, 2, 2]);
$store = new Memory($now);
$asks = [0, 0];
$whereItAnswers = static function (bool $answers) use ($now, $store, &$asks): Maze {
    return new Maze($store, ['key' => 'cd_x', 'connected' => true, 'send' => static function () use (&$asks, $answers) {
        $asks[(int) $answers]++;
        return $answers ? ['status' => 200, 'body' => '{"version":"1","mode":"active","hunt":true,"traps":[],"ttlSeconds":60}'] : null;
    }], $now);
};
$whereItAnswers(true)->refresh();
$clock += 61;
$whereItAnswers(false)->refresh();
for ($second = 0; $second < 55; $second += 11) {
    $clock += 11;
    $maze = $whereItAnswers(false);
    $maze->handle(new Request('GET', '/', $program, "203.0.113.$second"));
    $maze->finish(true, 24, true);
}
check('a service that does not answer is not asked again for every program that comes', $asks, [1, 1]);

// ---- a service that was taken over

$bad = static function (array $list) use ($now): Maze {
    $store = new Memory($now);
    $maze = new Maze($store, ['key' => 'cd_x', 'connected' => true, 'send' => static function ($method, $address) use ($list) {
        return ['status' => 200, 'body' => json_encode($list + ['version' => '1', 'mode' => 'active', 'hunt' => true, 'traps' => [], 'prefixes' => [], 'advertise' => ['robots' => []]])];
    }], $now);
    $maze->refresh();
    return $maze;
};
check('cannot plant an address without this website\'s mark', $bad(['advertise' => ['robots' => ['/admin/', '/wp-admin/']]])->robots("User-agent: *\n"), "User-agent: *\n");
$icon = $bad(['traps' => ['/favicon.ico', '/apple-touch-icon.png']]);
$request = new Request('GET', '/favicon.ico', $program, '203.0.113.60');
$icon->handle($request);
check('cannot have a browser\'s own requests answered', $icon->nothingThere($request), null);

// ---- newer rules

if (function_exists('openssl_pkey_new')) {
    $pair = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
    $public = str_replace(["-----BEGIN PUBLIC KEY-----", "-----END PUBLIC KEY-----", "\n"], '', openssl_pkey_get_details($pair)['key']);
    $signs = static function (string $text) use ($pair): string {
        openssl_sign($text, $der, $pair, OPENSSL_ALGO_SHA256);
        // Two numbers one after the other, as our own signatures are written.
        $at = 2;
        $raw = '';
        for ($part = 0; $part < 2; $part++) {
            $length = ord($der[$at + 1]);
            $raw .= str_pad(ltrim(substr($der, $at + 2, $length), "\0"), 32, "\0", STR_PAD_LEFT);
            $at += 2 + $length;
        }
        return base64_encode($raw);
    };
    $ours = (string) file_get_contents(dirname(__DIR__, 2) . '/cantic-maze/rules.json');
    $newer = static function (callable $change) use ($ours): string {
        $rules = json_decode($ours, true);
        $rules['number']++;
        $change($rules);
        return (string) json_encode($rules, JSON_UNESCAPED_SLASHES);
    };
    $good = $newer(static function (&$rules) {
        $rules['signs']['inText'][] = ['exploit', 'teapot-418'];
        // It is a plain word, and those are not looked at otherwise.
        $rules['signs']['plain'] = '^[a-z]{0,20}$';
    });
    check('newer rules that are signed are taken', Rules::take($good, $signs($good), $public), null);
    check('and gone by', Signs::of('GET', '/?a=teapot-418', []), [['sign' => 'exploit', 'about' => 'a=teapot-418']]);
    check('but not twice', Rules::take($good, $signs($good), $public), 'they are not newer');
    Rules::goBy(Rules::read($ours));
    check('not when they were changed after that', Rules::take(str_replace('teapot', 'coffee', $good), $signs($good), $public), 'they are not signed by us');
    check('nor signed by somebody else', Rules::take($good, $signs($good)), 'they are not signed by us');
    foreach ([
        'a hunt in an apostrophe' => [static function (&$rules) { $rules['signs']['inText'][] = ['injection', "'"]; }, '/see a hunt in/'],
        'one that takes for ever' => [static function (&$rules) { $rules['leaks']['inside'][] = '^(?:a+)+$'; }, '/too slow/'],
        'hardly anything is enough' => [static function (&$rules) { $rules['people']['missing'] = 2; }, '/^missing is 2/'],
        'a broken pattern' => [static function (&$rules) { $rules['signs']['tools'] = '('; }, '/cannot be read/'],
        'nothing' => [static function (&$rules) { $rules = ['number' => 99]; }, '/cannot be read/'],
    ] as $what => [$change, $like]) {
        $text = $newer($change);
        check("rules are left alone: $what", preg_match($like, (string) Rules::take($text, $signs($text), $public)), 1);
    }
    check('and the old ones go on', Rules::current()->number, json_decode($ours, true)['number']);
    $parts = ['signs', 'known', 'sent', 'addresses', 'visitors', 'leaks', 'enough', 'people', 'off'];
    check('what was tried once is read without all that, and comes to the same', array_filter($parts, static function (string $part) use ($ours): bool {
        return Rules::tried($ours)->$part !== Rules::read($ours)->$part;
    }), []);

    // Rules that took too long may only have met a busy machine: they are asked for once more a day later.
    foreach (['one that takes for ever' => [static function (&$rules) { $rules['leaks']['inside'][] = '^(?:a+)+$'; }, 2], 'a hunt in an apostrophe' => [static function (&$rules) { $rules['signs']['inText'][] = ['injection', "'"]; }, 1]] as $what => [$change, $times]) {
        $clock = 1800000000;
        $store = new Memory($now);
        $fetched = 0;
        $text = $newer($change);
        $number = json_decode($text, true)['number'];
        foreach ([0, 3600, 86400] as $later) {
            $clock += $later;
            (new Maze($store, ['key' => 'cd_x', 'connected' => true, 'rulesKey' => $public, 'send' => static function ($method, $address) use (&$fetched, $text, $signs, $number) {
                $isRules = strpos($address, '/v1/rules/') !== false;
                $fetched += $isRules ? 1 : 0;
                return ['status' => 200, 'body' => json_encode($isRules ? ['text' => $text, 'signature' => $signs($text)] : ['mode' => 'active', 'hunt' => true, 'traps' => [], 'rules' => $number])];
            }], $now))->refresh();
        }
        check("rules with $what are fetched so many times in a day and an hour", $fetched, $times);
        check('and never gone by', Rules::current()->number, json_decode($ours, true)['number']);
    }
}

// ---- what is ordinary for people's browsers is not for programs

$store = new Memory($now);
$gone = array_map(static function ($number) {
    return '/api/gone-' . chr(97 + $number);
}, range(0, 11));
foreach (['198.51.100.121', '198.51.100.122', '198.51.100.123'] as $from) {
    foreach ($gone as $address) {
        $ask($store, $from, $address, ['sec-fetch-dest' => 'empty', 'sec-fetch-mode' => 'cors'] + $person, 'GET', 404);
    }
}
foreach ($gone as $address) {
    $ask($store, '203.0.113.124', $address, $program, 'GET', 404);
}
check('a page of the website\'s asks everybody\'s browser for what is not there. A program that goes through that is held all the same', $ask($store, '203.0.113.124', '/', $program)->do ?? null, 'outside');

// ---- which sign-in was wrong

$clock = 1800000000;
$tries = static function (array $passwords, ?array $who = null) use ($now, $program): bool {
    $store = new Memory($now);
    foreach ($passwords as $password) {
        $maze = new Maze($store, ['key' => 'own_1'], $now);
        $request = new Request('POST', '/xmlrpc.php', $who ?? $program, '203.0.113.70');
        if ($maze->handle($request) !== null) {
            return true;
        }
        // WordPress answers a wrong sign-in with a page like any other.
        $maze->answered($request, 200, [], 'wrong', $password === null ? '' : substr(hash('sha256', $password), 0, 8));
    }
    return (new Maze($store, ['key' => 'own_1'], $now))->handle(new Request('POST', '/xmlrpc.php', $who ?? $program, '203.0.113.70')) !== null;
};
check('an app that goes on trying an old password is no guesser', $tries(array_fill(0, 60, 'last year')), false);
check('one password after another is guessing', $tries(array_map('strval', range(1, 11))), true);
check('nor does it help to go on trying the same few in between', $tries(array_merge(array_fill(0, 20, 'x'), array_map('strval', range(1, 11)))), true);
check('where nobody says which it was, each counts', $tries(array_fill(0, 11, null)), true);

// ---- what an address counts as

$callback = static function (string $target, string $place) use ($now, $program, $trick): array {
    $store = new Memory($now);
    // Something else hunts from the network a payment service uses as well.
    (new Maze($store, ['key' => 'own_1'], $now))->handle(new Request('GET', $trick, $program, '203.0.113.71'));
    $said = [];
    foreach ([$target => null, "$target " => $place] as $sent => $counts) {
        $request = new Request('POST', trim((string) $sent), ['user-agent' => 'PayPal IPN'], '203.0.113.71');
        $request->place = $counts ?? $request->path;
        $said[] = (new Maze($store, ['key' => 'own_1'], $now))->handle($request)->do ?? null;
    }
    return $said;
};
check('a payment service that calls the front page is known by what it asks for there', $callback('/?wc-api=WC_Gateway_Paypal', '/wc-api/WC_Gateway_Paypal'), ['refuse', null]);

// ---- what the host adds to every request

$store = new Memory($now);
$adds = ['x-remote-addr' => '127.0.0.1', 'x-http-method-override' => 'PUT'];
$known = static function (array $hosts) use ($now, $program, $adds): ?string {
    $store = new Memory($now);
    $outcome = null;
    foreach (['/', '/a', '/b'] as $address) {
        $outcome = (new Maze($store, ['key' => 'own_1', 'hostsHeaders' => $hosts], $now))->handle(new Request('GET', $address, $adds + $program, '203.0.113.72'));
    }
    return $outcome->do ?? null;
};
check('two odd headers are a sign, unless the host adds them itself', [$known([]), $known(array_keys($adds))], ['outside', null]);

// ---- an answer is read to its end

$maze = new Maze(new Memory($now), ['key' => 'own_1'], $now);
$page = new Request('GET', '/page', $program, '203.0.113.73');
$line = "<p>an ordinary line</p>\n";
$people = '';
for ($number = 0; $number < 9; $number++) {
    $people .= "person$number@mail$number.net ";
}
$long = str_repeat($line, 60000);
foreach ([
    'a long page' => [$long, true],
    'people at its end' => [$long . $people, false],
    'people where one stretch ends' => [str_repeat('x', Leaks::LOOKED_THROUGH - 60) . $people . $long, false],
    // Five are too many. Three of them stand before the place where a stretch ends, and two after it.
    'five people across the end of a stretch' => [str_repeat('x', Leaks::LOOKED_THROUGH - 54) . substr($people, 0, 5 * 18) . $long, false],
    'and across the end of the next' => [str_repeat('x', 2 * Leaks::LOOKED_THROUGH - 1024 - 54) . substr($people, 0, 5 * 18) . $long, false],
    'four of them' => [str_repeat('x', Leaks::LOOKED_THROUGH - 54) . substr($people, 0, 4 * 18) . $long, true],
    'nothing' => ['', true],
] as $what => [$text, $goes]) {
    check("$what may go out", $maze->view()->mayGoOut($page->path, 'text/html', $text, 'shop.example.com'), $goes);
}
$started = microtime(true);
$maze->view()->mayGoOut($page->path, 'text/html', str_repeat('a@', 5000000), 'shop.example.com');
check('ten million letters made to take long do not', microtime(true) - $started < 3, true);

// ---- a sign-in that cannot be right

$wrongly = static function (string $body): string {
    return Held::wrongSignIn('application/x-www-form-urlencoded', $body, static function (): string {
        return 'made-up';
    })['body'] ?? 'none';
};
check('the proof of a form goes along, whatever a framework calls it', [$wrongly('_token=abcdefgh12345678&email=ana&password=x'), $wrongly('token=abcdefgh12345678&user=ana&pwd=x'), $wrongly('form_key=abcdefgh12345678&login=ana&password=x')], ['_token=abcdefgh12345678&email=ana&password=made-up', 'token=abcdefgh12345678&user=ana&pwd=made-up', 'form_key=abcdefgh12345678&login=ana&password=made-up']);
check('but a token that stands alone is what somebody signs in with', [$wrongly('token=123456'), $wrongly('code=123456&token=abcdefgh12345678')], ['token=made-up', 'code=made-up&token=made-up']);
check('and what is no proof does not', $wrongly('_token=%3Cscript%3E&password=x'), 'password=made-up');
$view = new View($store = new Memory($now), $now);
$may = static function (int $times, string $visitor, string $path) use ($view): int {
    return array_sum(array_map(static function () use ($view, $visitor, $path) {
        return (int) $view->mayAskWrongly($visitor, $path);
    }, range(1, $times)));
};
check('three wrong sign-ins an hour at one address get to the website', $may(5, 'one', '/login'), 3);
check('ten of one visitor', [$may(5, 'one', '/api/login'), $may(5, 'one', '/admin/login'), $may(5, 'one', '/a/login')], [3, 3, 1]);
check('and thirty of all', array_sum(array_map(static function ($number) use ($may) {
    return $may(3, "v$number", '/login');
}, range(1, 12))), 20);
$clock += 3601;
check('after an hour they do again', $may(5, 'one', '/login'), 3);

// ---- what the website gives a stranger

$view->learnJar('one', ['PHPSESSID=abc; Path=/; HttpOnly', 'lang=es; Max-Age=3600']);
check('a held visitor keeps the visit that the website began with it as a stranger', $view->jar('one'), ['PHPSESSID' => 'abc', 'lang' => 'es']);
$view->learnJar('one', ['PHPSESSID=def; Path=/', 'lang=deleted; expires=Thu, 01 Jan 1970 00:00:01 GMT; Max-Age=0']);
check('as the website changes it', $view->jar('one'), ['PHPSESSID' => 'def']);
$writes = $store->writes;
$view->learnJar('one', ['PHPSESSID=def; Path=/']);
check('nothing is written where nothing is new', $store->writes, $writes);
$view->learnJar('one', array_map(static function ($number) {
    return "c$number=" . ($number === 5 ? str_repeat('x', 5000) : $number);
}, range(1, 20)));
check('it keeps a few and none that are long', [count($view->jar('one')), isset($view->jar('one')['c20']), $view->jar('two'), $view->jar('')], [8, true, [], []]);
check('a cookie that the website has seen, and gives all the same, is given', [Held::newCookies(['a=1', 'b=2', 'c=3'], 'a=9; b=8', 'b=8'), Held::newCookies(['XSRF-TOKEN=x', 'laravel_session=y'], 'laravel_session=z')], [['b=2', 'c=3'], ['XSRF-TOKEN=x', 'laravel_session=y']]);

// ---- whatever goes wrong

$breaks = new class ($now) implements Store {
    private $in;
    public $from = '';
    public function __construct(callable $now)
    {
        $this->in = new Memory($now);
    }
    private function reached(string $name): void
    {
        if ($this->from !== '' && strncmp($name, $this->from, strlen($this->from)) === 0) {
            throw new \RuntimeException('the disk is full');
        }
    }
    public function get(string $name): ?array
    {
        return $this->in->get($name);
    }
    public function put(string $name, array $value, int $seconds): bool
    {
        $this->reached($name);
        return $this->in->put($name, $value, $seconds);
    }
    public function change(string $name, callable $change, int $seconds): array
    {
        $this->reached($name);
        return $this->in->change($name, $change, $seconds);
    }
    public function forget(string $name): void
    {
        $this->in->forget($name);
    }
    public function drop(string $kind): void
    {
        $this->in->drop($kind);
    }
};
$fails = static function (string $from, string $target) use ($now, $breaks, $program): array {
    $maze = new Maze($breaks, ['key' => 'own_1'], $now);
    $breaks->from = $from;
    try {
        $said = $maze->handle(new Request('GET', $target, $program, '203.0.113.130'))->do ?? null;
    } catch (\Throwable $error) {
        $said = 'broken';
    }
    $breaks->from = '';
    return [$said, $maze->isCaught()];
};
check('something breaks while a hunter is seen to: it is known that it is one', $fails('h-', $trick), ['broken', true]);
check('nobody else is taken for one', $fails('h-', '/'), [null, false]);
$fails('', $trick);
check('nor does it help one that is held already', $fails('caught', $trick), ['broken', true]);

// ---- a name that nobody can guess, and that is not there

$weighs = new Scales(new Memory($now), $now, static function (): bool {
    return false;
});
$file = '/api/files/' . hash('sha256', 'a file');
$away = static function (string $path, int $status) use ($weighs): bool {
    return $weighs->turnsAway(['path' => $path, 'part' => false], $status, 'enough');
};
check('turns nobody away', [$away($file, 404), $away($file, 410), $away($file, 403), $away('/api/files/old', 404)], [false, false, true, true]);
$givenWith = static function (string $path, int $status) use ($weighs): bool {
    return $weighs->givenWith('all of them', $path, $status, 'application/json', false, true, false) !== null;
};
check('and says nothing of a front end', [$givenWith($file, 404), $givenWith($file, 200), $givenWith($file, 403), $givenWith('/api/files/old', 404)], [false, true, true, true]);

// ---- reading an address does not take long, however it is made

$slowest = 0.0;
foreach (['/*', '*/', '/**/', '%2f%2a', "'", '..%2f', '%252e', '/*!*/', '%c0%ae', '%a0', 'http:?a=', 'https%3A%2F%2Fa%3Fb%3D', '&a=1%27', '+the+%27', "\xc0\xaf"] as $piece) {
    foreach (['/x?a=', '/x?q=', '/x?url=http:', '/'] as $before) {
        $long = $before . substr(str_repeat($piece, 16000), 0, 16000);
        $started = microtime(true);
        Signs::of('GET', $long, $program);
        $slowest = max($slowest, microtime(true) - $started);
    }
}
check('sixteen thousand letters of one kind are read in a moment', $slowest < 0.25, true);
check('what a database ignores hides nothing', [array_column(Signs::of('GET', '/x?id=1/**/or/**/1=1', $program), 'sign'), array_column(Signs::of('GET', '/x?id=1/*%0a*/union/*%0a*/select/*%0a*/name/*%0a*/from/*%0a*/users', $program), 'sign'), Signs::of('GET', '/x?id=1/*or', $program)], [['injection'], ['injection'], []]);
