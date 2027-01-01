<?php
// The file for any PHP website on hosts that are not as they should be: one that forbids it to look
// into the system's folder, one that is shared with a neighbour who got there first, files that were lost
// or cut short on the way, and a server with a WordPress on it. Run it in the folder php/: php test/hosts.php

$plugin = dirname(__DIR__) . '/cantic-maze';
$work = sys_get_temp_dir() . '/maze-hosts-' . bin2hex(random_bytes(4));
mkdir($work);
$failed = 0;
$check = static function (string $what, bool $right, $shown = '') use (&$failed) {
    echo '  ' . ($right ? 'ok  ' : 'FAIL') . "  $what" . ($right ? '' : '   [' . substr(is_string($shown) ? $shown : (string) json_encode($shown), 0, 300) . ']') . "\n";
    $failed += $right ? 0 : 1;
};
$copy = static function (string $from, string $to) use (&$copy): void {
    is_dir($to) || mkdir($to, 0755, true);
    foreach (array_diff(scandir($from) ?: [], ['.', '..']) as $entry) {
        is_dir("$from/$entry") ? $copy("$from/$entry", "$to/$entry") : copy("$from/$entry", "$to/$entry");
    }
};
// Below 32768: Linux gives the ports from there on to whoever connects somewhere. Whoever knocks at one of those before the website is
// up can be connected to themselves. They wait for a minute then, and the website does not get its port.
$port = 17840;
/** A website of its own, with its own copy of the plugin. change is given its folder before it starts, and gives settings for PHP. */
$website = static function (string $name, callable $change, array $environment = []) use ($work, $plugin, $copy, &$port): array {
    $at = "$work/$name";
    $copy($plugin, "$at/cantic-maze");
    copy(__DIR__ . '/stories/website.php', "$at/index.php");
    $settings = $change($at) + ['display_errors' => '1', 'error_reporting' => '-1', 'auto_prepend_file' => ''];
    $port++;
    $command = [PHP_BINARY];
    foreach ($settings as $setting => $value) {
        array_push($command, '-d', "$setting=$value");
    }
    $server = proc_open(array_merge($command, ['-S', "127.0.0.1:$port", '-t', $at, "$at/index.php"]), [['file', '/dev/null', 'r'], ['file', "$at/log", 'a'], ['file', "$at/log", 'a']], $pipes, $at, $environment + ['PLUGIN' => "$at/cantic-maze/standalone.php", 'CANTIC_TRUST_PROXY' => '1', 'PATH' => getenv('PATH')]);
    register_shutdown_function(static function () use ($server) {
        proc_terminate($server);
    });
    $ask = static function (string $from, string $target, string $more = '', string $sent = '') use ($port): array {
        $socket = @stream_socket_client("tcp://127.0.0.1:$port", $code, $error, 3);
        if ($socket === false) {
            return [0, '', ''];
        }
        fwrite($socket, ($sent === '' ? 'GET' : 'POST') . " $target HTTP/1.0\r\nHost: shop.example.com\r\nX-Forwarded-For: $from\r\nUser-Agent: curl/8.7\r\n$more" . ($sent === '' ? '' : 'Content-Length: ' . strlen($sent) . "\r\n") . "\r\n$sent");
        [$head, $text] = explode("\r\n\r\n", (string) stream_get_contents($socket), 2) + [1 => ''];
        return [(int) substr($head, 9, 3), $text, $head];
    };
    for ($try = 0; $try < 50 && $ask('198.51.100.1', '/')[0] === 0; $try++) {
        usleep(100000);
    }
    return [$ask, $at];
};
$isPage = static function (array $got): bool {
    return $got[0] === 200 && $got[1] === '<html><body>The shop <a href="/about">About</a></body></html>';
};
$isHeld = static function (callable $ask): bool {
    $ask('203.0.113.9', '/?file=..%2F..%2Fetc%2Fpasswd');
    return $ask('203.0.113.9', '/api/customers')[0] === 401 && $ask('198.51.100.7', '/api/customers')[0] === 200;
};
echo 'PHP ' . PHP_VERSION . "\n";

[$ask, $at] = $website('ordinary', static function (): array {
    return [];
});
$check('an ordinary host: a page as it is, and what hunts is shut out', $isPage($ask('198.51.100.7', '/')) && $isHeld($ask), $ask('198.51.100.7', '/'));
$check('nothing was put into the website\'s own folder', glob("$at/cantic-maze/cantic-maze-*") === [], glob("$at/cantic-maze/*"));

[$ask, $at] = $website('forbidden', static function (string $at): array {
    return ['open_basedir' => "$at:/dev/null"];
});
$got = $ask('198.51.100.7', '/');
$check('a host that forbids the system\'s folder: every page is as it was, without a word of PHP\'s in it', $isPage($got), $got);
$check('and what hunts is shut out all the same', $isHeld($ask), $ask('203.0.113.9', '/api/customers'));
$own = glob("$at/cantic-maze/cantic-maze-*") ?: [];
$check('from a folder of its own beside the plugin, open to nobody else', count($own) === 1 && (fileperms($own[0]) & 0077) === 0 && is_file("$own[0]/.htaccess"), $own);
$log = (string) file_get_contents("$at/log");
$check('PHP\'s log does not fill with it', preg_match('/Warning|Notice|Deprecated|Fatal/', $log) !== 1, $log);

[$ask, $at] = $website('neighbour', static function (string $at): array {
    // The name can be worked out by whoever knows where the plugin lies.
    $theirs = sys_get_temp_dir() . '/cantic-maze-' . substr(hash('sha256', (string) realpath("$at/cantic-maze")), 0, 24);
    mkdir($theirs);
    chmod($theirs, 0777);
    return [];
});
$theirs = sys_get_temp_dir() . '/cantic-maze-' . substr(hash('sha256', (string) realpath("$at/cantic-maze")), 0, 24);
$check('a neighbour made the folder first: nothing is kept in it', $isHeld($ask) && count(scandir($theirs) ?: []) === 2, scandir($theirs));

foreach (['a file that is missing' => 'unlink', 'one that was cut short' => static function (string $file): void {
    file_put_contents($file, substr((string) file_get_contents($file), 0, 4000));
}] as $what => $break) {
    foreach (['Rules', 'Site', 'Look', 'Reading', 'Sent', 'Whose', 'Given', 'Outgoing'] as $part) {
        [$ask] = $website("$part-" . (is_string($break) ? 'missing' : 'short'), static function (string $at) use ($break, $part): array {
            $break("$at/cantic-maze/lib/$part.php");
            return [];
        });
        $got = $ask('198.51.100.7', '/');
        $check("$what: lib/$part.php, and the website goes on", $isPage($got), $got);
    }
    [$ask] = $website('start-' . (is_string($break) ? 'missing' : 'short'), static function (string $at) use ($break): array {
        $break("$at/cantic-maze/start.php");
        return [];
    });
    $got = $ask('198.51.100.7', '/');
    $check("$what: start.php, and the website goes on", $isPage($got), $got);
}

// Wherever it was cut: in a word, in a comment, in the middle of a class.
[$ask, $at] = $website('cut', static function (): array {
    return ['opcache.enable' => '0'];
});
$whole = (string) file_get_contents("$at/cantic-maze/lib/Look.php");
$wrong = [];
for ($length = 0; $length < strlen($whole); $length += 97) {
    file_put_contents("$at/cantic-maze/lib/Look.php", substr($whole, 0, $length));
    $got = $ask('198.51.100.7', '/');
    $isPage($got) || $wrong[$length] = substr($got[1], 0, 120);
}
$check('wherever a file was cut short, a visitor sees nothing of it', $wrong === [], $wrong);

// PHP without its sessions, as some small ones are.
[$ask, $at] = $website('sessionless', static function (): array {
    return ['disable_functions' => 'session_status,session_write_close,session_start'];
}, ['CANTIC_SITE_KEY' => 'cd_nobody', 'CANTIC_ENDPOINT' => 'http://127.0.0.1:9', 'CANTIC_HUNT' => 'on', 'CANTIC_FOLDER' => "$work/kept-sessionless"]);
$check('a PHP without sessions: a page as it is, and what hunts is shut out', $isPage($ask('198.51.100.7', '/')) && $isHeld($ask), $ask('198.51.100.7', '/'));
$check('and what is left to do at the end is done: the service is asked for its list', is_file("$work/kept-sessionless/pack.php"), glob("$work/kept-sessionless/*"));
$check('nor does its log complain', preg_match('/Warning|Notice|Deprecated|Fatal/', (string) file_get_contents("$at/log")) !== 1, (string) file_get_contents("$at/log"));

// Some tools hand on the quotation marks that stand around a setting in a file.
[$ask, $at] = $website('quoted', static function (): array {
    return [];
}, ['CANTIC_SITE_KEY' => '"cd_nobody"', 'CANTIC_ENDPOINT' => "'http://127.0.0.1:9'", 'CANTIC_HUNT' => ' "watch" ', 'CANTIC_LOG' => '"1"', 'CANTIC_FOLDER' => "\"$work/kept-quoted\""]);
$isWatched = !$isHeld($ask) && $isPage($ask('203.0.113.9', '/'));
$check('a setting with quotation marks around it is that setting all the same', $isWatched && is_file("$work/kept-quoted/pack.php") && !is_file("$work/kept-quoted/own.php"), glob("$work/kept-quoted/*"));
$sends = preg_grep('/Cantic Maze sends GET/', file("$at/log") ?: []);
$check('the service is told that nobody is held here, and that is written down like everything that is sent', $sends !== [] && substr_count(implode('', $sends), 'x-decoy-set: watch)') === count($sends), $sends);

// Nobody can be asked what the owner chose, and they said nothing here: they may have chosen to only watch.
foreach (['nothing' => [], 'a word that nobody knows' => ['CANTIC_HUNT' => 'observe']] as $what => $set) {
    [$ask, $at] = $website('unknown-' . strlen($what), static function (): array {
        return [];
    }, $set + ['CANTIC_SITE_KEY' => 'cd_nobody', 'CANTIC_ENDPOINT' => 'http://127.0.0.1:9', 'CANTIC_FOLDER' => "$work/kept-unknown-" . strlen($what)]);
    $check("nobody is shut out while the service cannot be asked, and $what is set", !$isHeld($ask) && $isPage($ask('203.0.113.9', '/')), $ask('203.0.113.9', '/'));
    $check('its log says that of a word it does not know, once', substr_count((string) file_get_contents("$at/log"), 'CANTIC_HUNT is set to "observe", which it does not know') === count($set));
}
// A word in config.php counts as it does in the setting, also in what the service is told of it: once without a key, and once with one while the service cannot be asked.
foreach (["'off'" => 'off', 'false' => 'off', '0' => 'off', "' Watch '" => 'watch', "'observe'" => 'watch', "['on']" => 'watch', "'on'" => '', 'true' => '', '1' => '', "'Lock'" => ''] as $word => $means) {
    foreach (['', "'key' => 'cd_nobody', 'endpoint' => 'http://127.0.0.1:9', "] as $key) {
        $name = 'word-' . bin2hex((string) $word) . strlen($key);
        [$ask, $at] = $website($name, static function (string $at) use ($word, $key): array {
            file_put_contents("$at/cantic-maze/config.php", "<?php return [$key'hunt' => $word, 'log' => true];");
            return [];
        }, ['CANTIC_FOLDER' => "$work/kept-$name", 'CANTIC_HUNT' => $means === '' ? 'off' : 'on']);
        $isLocked = $isHeld($ask);
        $log = (string) file_get_contents("$at/log");
        preg_match_all('/x-decoy-set: (\w+)/', $log, $told);
        $check("'hunt' => $word in config.php " . ($means === '' ? 'locks out' : "means $means") . ($key === '' ? '' : ', with a key'), [$isLocked, array_values(array_unique($told[1]))] === [$means === '', $key !== '' && $means === 'watch' ? ['watch'] : []], [$isLocked, $told[1]]);
        $complains = preg_match_all('/\'hunt\' in config\.php is set to "\w+", which it does not know/', $log);
        $check('and its log says so once where nobody knows that word', $complains === (in_array($word, ["'observe'", "['on']"], true) ? 1 : 0) && preg_match('/Warning|Notice|Deprecated|Fatal/', $log) !== 1, $log);
    }
}
// So does a list that stands there as one text.
[$ask, $at] = $website('texts', static function (string $at): array {
    file_put_contents("$at/cantic-maze/config.php", "<?php return ['never' => '/api/', 'scanners' => '203.0.113.5, 198.51.100.0/24', 'tripwires' => '/old-admin/,/export.csv', 'sessionCookies' => 'skip', 'proxies' => 'true'];");
    return [];
}, ['CANTIC_TRUST_PROXY' => '', 'CANTIC_FOLDER' => "$work/kept-texts"]);
$seen = static function (string $from, string $cookie) use ($ask): array {
    return array_keys(json_decode($ask($from, '/seen', "Cookie: $cookie=1\r\n")[1], true)['cookie'] ?? []);
};
$ask('203.0.113.9', '/old-admin/users');
$ask('203.0.113.5', '/export.csv');
$got = ['caught at a trap' => $seen('203.0.113.9', 'session'), 'left alone by its cookie' => $seen('203.0.113.9', 'skip'), 'their own scanner' => $seen('203.0.113.5', 'session'), 'somebody else' => $seen('192.0.2.7', 'session')];
$check('a list may stand in config.php as one text', $got === ['caught at a trap' => [], 'left alone by its cookie' => ['skip'], 'their own scanner' => ['session'], 'somebody else' => ['session']], $got);
$check('so may the addresses that are left alone', $ask('203.0.113.9', '/api/customers')[0] === 200, $ask('203.0.113.9', '/api/customers'));
$check('and its log does not complain', preg_match('/Warning|Notice|Deprecated|Fatal/', (string) file_get_contents("$at/log")) !== 1, (string) file_get_contents("$at/log"));
// One copy of the plugin for two websites of a server, with a key each: each has a folder of its own. And a list may have each entry in quotation marks.
$folders = [];
foreach (['cd_first', 'cd_second'] as $key) {
    [$ask] = $website('shared', static function () use ($key): array {
        return [];
    }, ['CANTIC_SITE_KEY' => $key, 'CANTIC_ENDPOINT' => 'http://127.0.0.1:9', 'CANTIC_HUNT' => 'lock', 'CANTIC_NEVER' => '"/api/", "/account"', 'TMPDIR' => $work]);
    $ask('198.51.100.7', '/');
    $folders[] = count(glob("$work/cantic-maze-*/pack.php"));
    $check("what stands in quotation marks one by one is left alone as well ($key)", $isHeld($ask) === false && $ask('203.0.113.9', '/api/customers')[0] === 200 && $ask('203.0.113.9', '/')[1] !== '', $ask('203.0.113.9', '/api/customers'));
}
$check('two websites with one copy of the plugin keep what they know apart', $folders[1] === $folders[0] + 1, $folders);

// Where all of it comes from this machine: a server in front keeps to itself who asks, or the website's own programs do.
[$ask, $at] = $website('hidden', static function (): array {
    return [];
}, ['CANTIC_TRUST_PROXY' => '0', 'TMPDIR' => $work]);
[$form, $noted] = ["Content-Type: application/x-www-form-urlencoded\r\n", "$work/noted"];
$got = [$ask('', '/seen?id=1%27+OR+%271%27=%271'), $ask('', '/note', $form, 'email=' . rawurlencode("x' or '1'='1"))];
$check('no trick gets to a website whose visitors are hidden from it', $got[0][0] === 200 && json_decode($got[0][1], true)['get'] === [] && $got[1][0] === 403 && !is_file($noted), $got);
$got = [$ask('', '/seen?id=7'), $ask('', '/note', $form, 'email=ana%40mail.net'), $ask('', '/api/customers')];
$check('and nobody is held for one', json_decode($got[0][1], true)['get'] === ['id' => '7'] && is_file($noted) && $got[2][0] === 200 && strpos($got[2][1], 'ana@') !== false, $got);

// What many a host forbids, by a list that goes round. The website cannot be asked anything beside a request there.
[$ask, $at] = $website('strict', static function (): array {
    return ['disable_functions' => 'exec,passthru,shell_exec,system,proc_open,popen,curl_exec,curl_multi_exec,parse_ini_file,show_source,ini_set,set_time_limit,php_uname,getmyuid,getmypid,phpinfo,dl,symlink,link,stream_wrapper_unregister,stream_wrapper_register,stream_wrapper_restore'];
}, ['CANTIC_SITE_KEY' => 'cd_nobody', 'CANTIC_ENDPOINT' => 'http://127.0.0.1:9', 'CANTIC_HUNT' => 'on', 'CANTIC_FOLDER' => "$work/kept-strict", 'PHP_CLI_SERVER_WORKERS' => '4']);
$check('a host that forbids what many forbid: a page as it is, and what hunts is shut out', $isPage($ask('198.51.100.7', '/')) && $isHeld($ask), $ask('198.51.100.7', '/'));
$got = $ask('203.0.113.9', '/seen?a=1', "Cookie: session=1\r\nAuthorization: Bearer x\r\n");
$check('and the website sees a stranger, as far as PHP lets anybody', $got[0] === 200 && (json_decode($got[1], true)['cookie'] ?? null) === [] && json_decode($got[1], true)['said'] === [], $got);
$check('the service is asked for its list all the same', is_file("$work/kept-strict/pack.php"), glob("$work/kept-strict/*"));
// Which programs are the website's own is known by now: it takes a day.
require_once dirname(__DIR__) . '/cantic-maze/lib/Store.php';
(new \Cantic\Maze\Files("$work/kept-strict"))->put('doors', ['began' => time() - 90000], 100000);
$got = $ask('198.51.100.8', '/api/customers');
$check('a list of customers is for no new program that is not signed in', $got[0] === 401 && strpos($got[1], 'ana@') === false, $got);
$check('and for everybody who is', $ask('198.51.100.9', '/api/customers', "Cookie: session=1\r\n")[0] === 200);
$check('and PHP\'s log does not fill with it', preg_match('/Warning|Notice|Deprecated|Fatal/', (string) file_get_contents("$at/log")) !== 1, (string) file_get_contents("$at/log"));

// Without what it takes to see an answer before it goes out, nothing of an answer is touched.
[$ask, $at] = $website('blind', static function (): array {
    return ['disable_functions' => 'header_register_callback,ob_get_status,debug_backtrace', 'display_errors' => '0', 'log_errors' => '1'];
});
$ask('198.51.100.7', '/api/customers');
$ask('203.0.113.10', '/api/customers?x=..%2F..%2F..%2Fetc%2Fpasswd');
$got = $ask('198.51.100.8', '/api/customers');
$check('a host that has no such functions: the website answers as if there were no plugin', $isPage($ask('198.51.100.7', '/')) && $got[0] === 200 && json_decode($got[1], true) !== null, $got);

// What was sent, on hosts that take little of it, or have PHP leave it alone.
$inParts = "Content-Type: multipart/form-data; boundary=xx\r\n";
$photo = static function (string $email): string {
    return "--xx\r\nContent-Disposition: form-data; name=\"email\"\r\n\r\n$email\r\n--xx\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"a.png\"\r\n\r\nPNG\r\n--xx--\r\n";
};
[$ask, $at] = $website('little', static function (): array {
    return ['post_max_size' => '1K', 'display_errors' => '0', 'log_errors' => '1'];
});
$got = $ask('198.51.100.7', '/whole', "Content-Type: application/json\r\n", json_encode(['email' => 'ana@mail.net', 'note' => str_repeat('a', 5000)]));
$check('more than a host takes is as ever nothing for the website, and it goes on', $got[0] === 200 && (json_decode($got[1], true)['post'] ?? null) === [], $got);
$got = $ask('198.51.100.7', '/whole', $inParts, $photo(str_repeat('a', 5000)));
$check('a form in parts as well', $got[0] === 200 && (json_decode($got[1], true)['files'] ?? null) === [], $got);
$check('and what it takes is there', json_decode($ask('198.51.100.7', '/whole', $inParts, $photo('ana@mail.net'))[1], true)['post'] === ['email' => 'ana@mail.net']);
$ours = preg_grep('/cantic-maze/', preg_grep('/Warning|Notice|Deprecated|Fatal/', explode("\n", (string) file_get_contents("$at/log"))) ?: []);
$check('nothing in PHP\'s log is of the plugin\'s doing', $ours === [], $ours);
[$ask, $at] = $website('unread', static function (): array {
    return ['enable_post_data_reading' => '0'];
});
$got = $ask('198.51.100.7', '/whole', $inParts, $photo('ana@mail.net'));
$check('a host that has PHP leave what was sent alone: the website finds all of it', (json_decode($got[1], true)['input'] ?? null) === [strlen($photo('ana@mail.net')), md5($photo('ana@mail.net'))], $got);
$check('and a trick in it is seen all the same', $ask('203.0.113.9', '/whole', $inParts, $photo("x' or '1'='1"))[0] === 403);

// A web server that says no by itself, and was told to go to the plugin's page for that. It says what the website said there before (cantic-maze/missing.php).
[$ask, $at] = $website('missing', static function (string $at): array {
    mkdir("$at/errors");
    $pages = [
        'index.php' => "\$path = strtok(\$_SERVER['REQUEST_URI'], '?');\nif (\$path === '/') { require 'cantic-maze/standalone.php'; echo 'The shop'; return; }\n"
            . "\$_SERVER['REDIRECT_REQUEST_METHOD'] = \$_SERVER['REQUEST_METHOD'];\n\$_SERVER['REQUEST_METHOD'] = 'GET';\n"
            . "\$_SERVER['SCRIPT_NAME'] = \$_SERVER['PHP_SELF'] = '/cantic-maze/missing.php';\nrequire \$path === '/by-hand' ? 'missing.php' : 'cantic-maze/missing.php';\n",
        'missing.php' => "require __DIR__ . '/cantic-maze/missing.php';\n",
        'errors/menu.php' => "\$menu = 'the menu';\nfunction menu() { global \$menu; return \$menu; }\n",
        'errors/none.php' => "include 'menu.php';\necho 'None, says ', menu(), ' at ', \$_SERVER['SCRIPT_NAME'], ' of ', \$_SERVER['REQUEST_URI'], ' by ', \$_SERVER['REQUEST_METHOD'];\n",
    ];
    foreach ($pages as $name => $code) {
        file_put_contents("$at/$name", "<?php\n$code");
    }
    file_put_contents("$at/errors/none.html", '<b>Sorry</b>');
    file_put_contents("$at/errors/none.txt", 'Sorry');
    return ['auto_prepend_file' => '', 'expose_php' => '1'];
});
$usual = "<p>The requested URL was not found on this server.</p>";
/** Which status, type and page come for what is not there, where the website says this. */
$says = static function (?string $said, ?array $page = null, string $target = '/none?a=1') use ($ask, $at): array {
    file_put_contents("$at/cantic-maze/not-found.php", '<?php return ' . var_export(['said' => $said, 'page' => $page], true) . ';');
    [$status, $text, $head] = $ask('198.51.100.7', $target);
    preg_match('~^Content-Type: *([^\r\n]+)~im', $head, $type);
    return [$status, $type[1] ?? '', $text, stripos($head, 'X-Powered-By') !== false];
};
foreach ([
    'nothing of its own' => [null, [404, 'text/html; charset=iso-8859-1', false]],
    'words of its own, which only that web server can say' => ['"Nothing here"', [404, 'text/html; charset=iso-8859-1', false]],
    'a page that is gone' => ['/errors/gone.php', [404, 'text/html; charset=iso-8859-1', false]],
    'a page outside of the website' => ['/../missing/errors/none.html', [404, 'text/html; charset=iso-8859-1', false]],
    'a page that calls this one' => ['/missing.php', [404, 'text/html; charset=iso-8859-1', false], '/by-hand'],
] as $what => $case) {
    $got = $says($case[0], null, $case[2] ?? '/none?a=1');
    $check("what is not there: $what", [$got[0], $got[1], $got[3]] === $case[1] && substr_count($got[2], $usual) === 1, $got);
}
$check('what is not there: a page as it came before', $says(null, ['text' => 'No {address}.', 'type' => 'text/plain'], '/no%3Cne') === [404, 'text/plain', 'No /no%3Cne.', false], $says(null, ['text' => 'No {address}.', 'type' => 'text/plain'], '/no%3Cne'));
$check('what is not there: a page of its own', $says('/errors/none.html') === [404, 'text/html', '<b>Sorry</b>', false] && $says('/errors/none.txt?from=server') === [404, 'text/plain', 'Sorry', false], $says('/errors/none.html'));
$check('what is not there: another website', $says('https://shop.example.com/none')[0] === 302, $says('https://shop.example.com/none'));
$got = $says('/errors/none.php');
$check('what is not there: a page of its own in PHP is run as if it had been asked for', $got === [404, 'text/html; charset=UTF-8', 'None, says the menu at /errors/none.php of /none?a=1 by GET', true], $got);
$sent = static function (string $from, string $email) use ($ask): array {
    return array_slice($ask($from, '/none', "Content-Type: application/json\r\n", (string) json_encode(['email' => $email])), 0, 2);
};
$check('also where something was sent, as that web server has it', $sent('198.51.100.7', 'ana@mail.net') === [404, 'None, says the menu at /errors/none.php of /none by GET'], $sent('198.51.100.7', 'ana@mail.net'));
$check('and the plugin sees what is sent there', $sent('203.0.113.9', "x' or '1'='1")[0] === 403);
$log = preg_grep('/Warning|Notice|Deprecated|Fatal/', explode("\n", (string) file_get_contents("$at/log"))) ?: [];
$check('nothing of it is in PHP\'s log', $log === [], $log);

// One line in php.ini, for everything on the server.
[$ask, $at] = $website('server', static function (string $at): array {
    mkdir("$at/blog/wp-admin", 0755, true);
    mkdir("$at/blog/shop");
    mkdir("$at/other");
    foreach (['blog/wp-load.php' => '', 'blog/index.php' => 1, 'blog/wp-admin/post.php' => 1, 'blog/shop/index.php' => 1, 'other/index.php' => "// wp-blog-header.php\n"] as $file => $text) {
        file_put_contents("$at/$file", '<?php ' . ($text === '' ? '' : (is_string($text) ? $text : '') . 'echo defined("CANTIC_MAZE") ? "looked at" : "left alone";'));
    }
    unlink("$at/index.php");
    file_put_contents("$at/index.php", '<?php return false;');
    return ['auto_prepend_file' => "$at/cantic-maze/standalone.php"];
});
$said = [];
foreach (['/blog/index.php', '/blog/wp-admin/post.php', '/other/index.php', '/blog/shop/index.php'] as $address) {
    $said[$address] = $ask('198.51.100.7', $address)[1];
}
$check('in front of a whole server it leaves every WordPress to the plugin for WordPress, and nothing else', $said === ['/blog/index.php' => 'left alone', '/blog/wp-admin/post.php' => 'left alone', '/other/index.php' => 'left alone', '/blog/shop/index.php' => 'looked at'], $said);

echo $failed === 0 ? "ALL OF IT WORKS.\n" : "$failed FAILED\n";
exit($failed === 0 ? 0 : 1);
