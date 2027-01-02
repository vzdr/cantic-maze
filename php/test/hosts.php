<?php
// The file for any PHP website on hosts that are not as they should be: one that forbids it to look
// into the system's folder, one that is shared with a neighbour who got there first, files that were lost
// or cut short on the way, and a server with a WordPress on it. At its end is a website that Composer has put the plugin into, with the package as php/build.sh makes it.
// Run it in the folder php/: php test/hosts.php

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
/** A web server for one website. It ends once nothing is left that could ask it: each takes 16 MB, and there are many of them in here. */
final class Served
{
    private $program;

    public function __construct($program)
    {
        $this->program = $program;
    }

    public function __destruct()
    {
        proc_terminate($this->program);
        proc_close($this->program);
    }
}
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
    $served = new Served($server);
    $ask = static function (string $from, string $target, string $more = '', string $sent = '', string $host = 'shop.example.com') use ($port, $served): array {
        $socket = @stream_socket_client("tcp://127.0.0.1:$port", $code, $error, 3);
        if ($socket === false) {
            return [0, '', ''];
        }
        fwrite($socket, ($sent === '' ? 'GET' : 'POST') . " $target HTTP/1.0\r\nHost: $host\r\nX-Forwarded-For: $from\r\nUser-Agent: curl/8.7\r\n$more" . ($sent === '' ? '' : 'Content-Length: ' . strlen($sent) . "\r\n") . "\r\n$sent");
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

// Without the maze service there is no private page: what an owner has to know stands in the website's own log.
$saidIn = static function (string $at): array {
    return array_values(array_map(static function (string $line): string {
        return (string) strstr($line, 'Cantic Maze');
    }, preg_grep('/Cantic Maze/', explode("\n", (string) @file_get_contents("$at/log"))) ?: []));
};
[$ask, $at] = $website('talks', static function (): array {
    return [];
});
$check('by itself it locks out what hunts', $isHeld($ask));
$said = $saidIn($at);
$isNamed = count($said) === 1 && preg_match("~^Cantic Maze locked out 203\.0\.113\.9 \\(curl/8\.7\\) for 24 hours, because it tried to climb out of the website's folder\. It isn't told\. To let everybody go, delete the folder (/\S+)\.$~D", $said[0], $is) === 1;
$check('and its owner\'s log says whom, why, and how to let everybody go', $isNamed, $said);
$folder = $is[1] ?? '/nowhere';
$check('the folder that it names is there', is_dir($folder), $folder);
foreach (glob("$folder/{,.}[!.]*", GLOB_BRACE) ?: [] as $file) {
    unlink($file);
}
rmdir($folder);
$check('and once it is gone so is every lock', $ask('203.0.113.9', '/api/customers')[0] === 200 && is_dir($folder), $ask('203.0.113.9', '/api/customers'));

[$ask, $at] = $website('unseen', static function (): array {
    return [];
}, ['CANTIC_TRUST_PROXY' => '']);
$check('where a server in front hides who comes nobody is locked out', !$isHeld($ask));
$check('and the log says what to set, and in which file', $saidIn($at) === ["Cantic Maze locks out nobody yet: it can't tell your visitors apart, because all of them reach your web server from 127.0.0.1. If something stands in front of it, such as Caddy, Traefik, a load balancer or another nginx, set CANTIC_TRUST_PROXY=1 where PHP runs, or 'proxies' => 1 in $at/cantic-maze/config.php. If nothing does, set it to 0."], $saidIn($at));
file_put_contents("$at/cantic-maze/config.php", "<?php return ['proxies' => 1];\n");
$check('what it says works', $isHeld($ask) && count($saidIn($at)) === 2 && strpos($saidIn($at)[1], 'locked out 203.0.113.9 ') !== false, $saidIn($at));
[$ask, $at] = $website('open', static function (string $at): array {
    file_put_contents("$at/cantic-maze/config.php", "<?php return ['proxies' => 0];\n");
    return [];
});
$isHeld($ask);
$check('an owner who says that nothing is there is told nothing of it', $saidIn($at) === [], $saidIn($at));

foreach (['a comma is missing' => ["<?php return ['key' => 'cs_1' 'hunt' => 'watch'];\n", 'syntax error'], 'the word return is missing' => ["<?php ['hunt' => 'watch'];\n", 'it gives back no list'], 'it calls something that is not there' => ["<?php return ['hunt' => on()];\n", 'undefined function']] as $what => [$text, $why]) {
    [$ask, $at] = $website('wrong-' . strlen($text), static function (string $at) use ($text): array {
        file_put_contents("$at/cantic-maze/config.php", $text);
        return [];
    });
    $check("settings in which $what: every page as it was, and nobody is locked out", $isPage($ask('198.51.100.7', '/')) && !$isHeld($ask), $ask('198.51.100.7', '/'));
    $said = $saidIn($at);
    $check('and the log says so once, and whom it would have locked out', count($said) === 2 && strpos($said[0], "Cantic Maze only watches, and shuts out nobody: it can't use your settings in $at/cantic-maze/config.php (") === 0 && stripos($said[0], $why) !== false && strpos($said[1], 'Cantic Maze would lock out 203.0.113.9 ') === 0, $said);
}

// PHP ends the page over some of what may stand in such a file, and nobody can catch that. What can be seen before costs nobody anything, and all else a single page.
$rightOnes = "<?php return ['hunt' => 'on', 'proxies' => 1];\n";
[$ask, $at] = $website('comma', static function (string $at): array {
    file_put_contents("$at/cantic-maze/config.php", "<?php\nreturn [\n    'proxies' => 1,\n    , 'never' => ['/import/'],\n];\n");
    return [];
});
$check('settings with a comma too many: every page as it was from the first one on, and nobody is locked out', $isPage($ask('198.51.100.7', '/')) && !$isHeld($ask), $ask('198.51.100.7', '/'));
$check('and the log says on which line it is', strpos($saidIn($at)[0] ?? '', "it can't use your settings in $at/cantic-maze/config.php (there is a comma too many on line 4)") > 0, $saidIn($at));
foreach ([
    'something that PHP finds before it begins' => ["<?php\n\$this = 1;\nreturn ['hunt' => 'on'];\n", 'Cannot re-assign $this on line 2'],
    'another file that ends there' => ["<?php\nrequire __DIR__ . '/ends.php';\nreturn ['hunt' => 'on'];\n", 'a page of your website ended in it'],
    'another file that is not there' => ["<?php\nrequire __DIR__ . '/gone.php';\nreturn ['hunt' => 'on'];\n", 'Failed opening required'],
] as $what => [$text, $why]) {
    [$ask, $at] = $website('ends-' . strlen($what), static function (string $at) use ($text): array {
        file_put_contents("$at/cantic-maze/config.php", "<?php return ['proxies' => 1];\n");
        file_put_contents("$at/cantic-maze/ends.php", "<?php\nexit;\n");
        return ['display_errors' => '0', 'log_errors' => '1'];
    }, ['TMPDIR' => "$work/ends-" . strlen($what)]);
    $file = "$at/cantic-maze/config.php";
    file_put_contents($file, $text);
    $first = $isPage($ask('198.51.100.7', '/'));
    $pages = array_map(static function () use ($ask, $isPage): bool {
        return $isPage($ask('198.51.100.7', '/'));
    }, range(1, 5));
    $check("settings with $what: one page ends there at the most, and all after it are as they were", $pages === [true, true, true, true, true], [$first, $pages]);
    $check('and nobody is locked out', !$isHeld($ask), $ask('203.0.113.9', '/api/customers'));
    $said = implode("\n", $saidIn($at));
    $check('the log says what was wrong, once when it happened and once more that it only watches', substr_count($said, $why) === ($first ? 1 : 2) && substr_count($said, 'Cantic Maze only watches, and shuts out nobody') === 1 && substr_count($said, 'Mend that and save the file once more, or delete it.') === ($first ? 0 : 1), [$first, $said]);
    file_put_contents($file, $rightOnes);
    $check('once that is mended it locks out again, and no page ends', $isPage($ask('198.51.100.7', '/')) && $isHeld($ask) && $isPage($ask('198.51.100.7', '/')), [$ask('198.51.100.7', '/'), $ask('203.0.113.9', '/api/customers')]);
    $check('and nothing of it is kept any more', glob("$at/cantic-maze-*/ended.php") === [], glob("$at/cantic-maze-*/*"));
}
// Many a server has PHP keep each file in its memory, and never look whether it has changed.
[$ask, $at] = $website('remembers', static function (string $at): array {
    file_put_contents("$at/cantic-maze/config.php", "<?php\nrequire __DIR__ . '/ends.php';\nreturn ['hunt' => 'watch'];\n");
    file_put_contents("$at/cantic-maze/ends.php", "<?php\nexit;\n");
    // Since PHP 8.5 it's part of PHP, and before that a file that may be there.
    $isBuiltIn = PHP_VERSION_ID >= 80500 || !is_file(ini_get('extension_dir') . '/opcache.so');
    return ($isBuiltIn ? [] : ['zend_extension' => 'opcache']) + ['opcache.enable' => '1', 'opcache.validate_timestamps' => '0', 'opcache.file_update_protection' => '0'];
});
$wasWell = $isPage($ask('198.51.100.7', '/')) && !$isHeld($ask) && strpos(implode("\n", $saidIn($at)), 'a page of your website ended in it') !== false;
file_put_contents("$at/cantic-maze/config.php", $rightOnes);
$check('settings that are mended count at once, also where PHP has the old ones in its memory for good', $wasWell && $isHeld($ask) && $isPage($ask('198.51.100.7', '/')) && glob("$at/cantic-maze-*/ended.php") === [], [$wasWell, $saidIn($at)]);
// Many such files begin with a line that ends the page for whoever opens them by themselves.
foreach (["defined('CANTIC_MAZE') || exit;", "if (!defined('CANTIC_MAZE')) {\n    exit('No direct access');\n}"] as $nth => $guard) {
    [$ask, $at] = $website("guard-$nth", static function (string $at) use ($guard): array {
        file_put_contents("$at/cantic-maze/config.php", "<?php\n$guard\n\nreturn ['hunt' => 'watch', 'proxies' => 1];\n");
        return [];
    });
    $check("settings that begin with such a line count: $guard", $isPage($ask('198.51.100.7', '/')) && !$isHeld($ask) && strpos($saidIn($at)[0] ?? '', 'Cantic Maze would lock out 203.0.113.9 ') === 0, $saidIn($at));
}

// One word where the website runs switches all of it off, or has it ask nobody, whatever stands in its files.
$readsIt = "<?php\nfile_put_contents(__DIR__ . '/was-read', '1');\nreturn ['key' => 'cs_" . str_repeat('0123456789abcdef', 2) . "', 'endpoint' => 'http://127.0.0.1:9', 'log' => true, 'hunt' => 'on', 'proxies' => 1];\n";
foreach (['off', 'OFF', '"off"', 'false', '0'] as $word) {
    [$ask, $at] = $website('off-' . substr(md5($word), 0, 6), static function (string $at) use ($readsIt): array {
        file_put_contents("$at/cantic-maze/config.php", $readsIt);
        return [];
    }, ['CANTIC_SITE_KEY' => $word, 'TMPDIR' => "$work/off-" . substr(md5($word), 0, 6)]);
    $check("with CANTIC_SITE_KEY=$word it does nothing at all, and does not even read its settings", $isPage($ask('198.51.100.7', '/')) && !$isHeld($ask) && !is_file("$at/cantic-maze/was-read") && glob("$at/cantic-maze-*") === [] && $saidIn($at) === [], [$saidIn($at), glob("$at/*")]);
}
foreach (['alone', 'cs_alone', 'Alone'] as $word) {
    [$ask, $at] = $website("alone-$word", static function (string $at) use ($readsIt): array {
        file_put_contents("$at/cantic-maze/config.php", $readsIt);
        return [];
    }, ['CANTIC_SITE_KEY' => $word, 'CANTIC_ENDPOINT' => '']);
    $check("with CANTIC_SITE_KEY=$word it goes by its settings, and asks nobody: not even where there is a number in them", $isPage($ask('198.51.100.7', '/')) && $isHeld($ask) && is_file("$at/cantic-maze/was-read") && count($saidIn($at)) === 1 && strpos($saidIn($at)[0], 'Cantic Maze locked out 203.0.113.9 ') === 0, $saidIn($at));
}

// A host may shut the system's folder, and leave the one for what is uploaded. An older version kept its notes beside the plugin there, and nobody is to be let go or signed up anew with the newer one.
$moves = static function (bool $hasUploads) use ($website): array {
    return $website('moves', static function (string $at) use ($hasUploads): array {
        is_dir("$at/uploads") || mkdir("$at/uploads");
        return $hasUploads ? ['upload_tmp_dir' => "$at/uploads"] : [];
    }, ['TMPDIR' => '/dev/null']);
};
[$ask, $at] = $moves(false);
$wasHeld = $isHeld($ask) && count(glob("$at/cantic-maze/cantic-maze-*") ?: []) === 1;
[$ask, $at] = $moves(true);
$check('notes that are there already are gone on with, before a better place is begun', $wasHeld && $ask('203.0.113.9', '/api/customers')[0] === 401 && glob("$at/uploads/*") === [], [$wasHeld, $ask('203.0.113.9', '/api/customers'), glob("$at/uploads/*")]);

// A disk that is full from the first day on. Docker gives each container a small one in its memory.
if (is_dir('/dev/shm') && is_writable('/dev/shm') && disk_total_space('/dev/shm') <= 70000000) {
    [$ask, $at] = $website('full', static function (string $at): array {
        mkdir('/dev/shm/maze-kept', 0700);
        $filler = fopen('/dev/shm/maze-filler', 'w');
        while (@fwrite($filler, str_repeat('0', 65536)) === 65536) {
            // Until there is no room for anything more.
        }
        fclose($filler);
        file_put_contents("$at/cantic-maze/config.php", "<?php return ['folder' => '/dev/shm/maze-kept', 'hunting' => 'on', 'proxies' => 1];\n");
        return ['display_errors' => '0', 'log_errors' => '1'];
    });
    $pages = 0;
    for ($visit = 0; $visit < 300; $visit++) {
        $pages += $isPage($ask('198.51.100.' . ($visit % 250), '/')) ? 1 : 0;
    }
    $check('a disk that is full from the first day on: every page as it was', $pages === 300 && disk_free_space('/dev/shm') < 4096, [$pages, disk_free_space('/dev/shm')]);
    $lines = count(file("$at/log") ?: []);
    $check('and the log does not fill with it: no line with most of the pages', preg_match('/Warning|Notice|Deprecated|Fatal/', (string) file_get_contents("$at/log")) !== 1 && count($saidIn($at)) < 12, [$lines, array_slice($saidIn($at), 0, 3)]);
    unlink('/dev/shm/maze-filler');
}

// ---- Where Composer has put the plugin into a website (php/composer).

$package = dirname(__DIR__) . '/dist/composer';
$check('the package for Composer is there, as php/build.sh makes it', is_file("$package/load.php") && is_file("$package/maze/standalone.php") && !is_file("$package/maze/cantic-maze.php"));
$number = 'cs_' . str_repeat('0123456789abcdef', 2);
/** Lays it into a website as Composer does. What loads it there is Composer's own file. */
$lay = static function (string $at, string $vendor = 'vendor') use ($package, $copy): void {
    $copy($package, "$at/$vendor/cantic/maze");
    file_put_contents("$at/$vendor/autoload.php", "<?php\nrequire __DIR__ . '/cantic/maze/load.php';\n");
    file_put_contents("$at/composer.json", '{}');
};
$composed = static function (string $name, callable $change, array $environment = []) use ($website, $lay, $work): array {
    return $website("composed-$name", static function (string $at) use ($change, $lay): array {
        $lay($at);
        return $change($at);
    }, $environment + ['PLUGIN' => "$work/composed-$name/vendor/autoload.php"]);
};

[$ask, $at] = $composed('bare', static function (): array {
    return [];
});
$check('put in by Composer and nothing else: a page as it is, and what hunts is shut out', $isPage($ask('198.51.100.7', '/')) && $isHeld($ask), $ask('198.51.100.7', '/'));
$check('and the log says whom', count($saidIn($at)) === 1 && strpos($saidIn($at)[0], 'locked out 203.0.113.9 ') !== false, $saidIn($at));
// Composer deletes the plugin's folder with every update, and makes it anew.
rename("$at/vendor/cantic/maze", "$at/before");
$copy($package, "$at/vendor/cantic/maze");
$check('an update lets nobody go', $ask('203.0.113.9', '/api/customers')[0] === 401 && $ask('198.51.100.7', '/api/customers')[0] === 200);
file_put_contents("$at/cantic-maze.php", "<?php return ['hunt' => 'watch'];\n");
$check('a word in cantic-maze.php beside composer.json has it only watch', $ask('203.0.113.9', '/api/customers')[0] === 200);

[$ask, $at] = $composed('home', static function (): array {
    return [];
}, ['TMPDIR' => "$work/composed-home"]);
// Somebody from outside was there first, while it started.
array_map('rename', glob("$at/cantic-maze-*"), ["$at/before"]);
$got = $ask('', '/seen?id=1%27+OR+%271%27=%271', '', '', 'localhost:8000');
$check('on somebody\'s own computer it does nothing at all', $got[0] === 200 && json_decode($got[1], true)['get'] === ['id' => "1' OR '1'='1"] && glob("$at/cantic-maze-*") === [] && $saidIn($at) === [], [$saidIn($at), glob("$at/*"), $got]);

foreach (['a mark at the start' => "\xEF\xBB\xBF<?php return ['hunt' => 'watch'];", 'an empty line before it' => "\n<?php return ['hunt' => 'watch'];", 'empty lines after it' => "<?php return ['hunt' => 'watch'];\n?>\n\n\n", 'words of its own' => "<?php echo 'Settings'; ob_start(); echo 'more'; return ['hunt' => 'watch'];"] as $what => $text) {
    [$ask, $at] = $composed('settings-' . strlen($text), static function (string $at) use ($text): array {
        file_put_contents("$at/cantic-maze.php", $text);
        return [];
    });
    $check("settings with $what: every page is as it was, and they count", $isPage($ask('198.51.100.7', '/')) && !$isHeld($ask), $ask('198.51.100.7', '/'));
}
[$ask, $at] = $composed('wrong', static function (string $at): array {
    file_put_contents("$at/cantic-maze.php", "<?php return ['hunt' => 'on' 'never' => []];\n");
    return [];
});
$check('with a mistake in them it only watches, and the log names the file', $isPage($ask('198.51.100.7', '/')) && !$isHeld($ask) && strpos($saidIn($at)[0] ?? '', "it can't use your settings in $at/cantic-maze.php (") !== false, $saidIn($at));

[$ask, $at] = $composed('number', static function (string $at) use ($number): array {
    file_put_contents("$at/cantic-maze.php", "<?php return ['key' => '$number', 'endpoint' => 'http://127.0.0.1:9', 'log' => true];\n");
    return [];
});
$ask('198.51.100.7', '/');
$check('with the website\'s number it says to the service that it is live', preg_match('~Cantic Maze sends POST http://127\.0\.0\.1:9/v1/live~', (string) file_get_contents("$at/log")) === 1, (string) file_get_contents("$at/log"));
[$ask, $at] = $composed('kind', static function (): array {
    return [];
}, ['CANTIC_SITE_KEY' => 'cd_nobody', 'CANTIC_ENDPOINT' => 'http://127.0.0.1:9', 'CANTIC_LOG' => '1']);
$ask('198.51.100.7', '/');
$check('and whom it came from, so that the private page says how it is brought up to date', preg_match('~Cantic Maze sends GET .*\d php composer\b~', (string) file_get_contents("$at/log")) === 1, (string) file_get_contents("$at/log"));

[$ask, $at] = $composed('both', static function (string $at): array {
    file_put_contents("$at/both.php", "<?php\nrequire __DIR__ . '/cantic-maze/standalone.php';\nrequire __DIR__ . '/vendor/autoload.php';\n");
    return [];
}, ['PLUGIN' => "$work/composed-both/both.php", 'TMPDIR' => "$work/composed-both"]);
$check('beside the plugin\'s own folder there is one of the two at work', $isPage($ask('198.51.100.7', '/')) && $isHeld($ask) && count(glob("$at/cantic-maze-" . str_repeat('[0-9a-f]', 24)) ?: []) === 1, glob("$at/*"));
$check('and the log says once which folder is in the way', array_values(array_filter($saidIn($at), static function (string $line): bool {
    return strpos($line, 'twice') !== false;
})) === ["Cantic Maze is in this website twice. The one in $at/cantic-maze runs, and the one from Composer does nothing. Delete that folder, and the one from Composer takes over."], $saidIn($at));

// A web server that answers by itself for what is not there, and that its owner has told to send that to a page, as the installer says it.
foreach (['a page of its own' => ["define('CANTIC_MAZE_MISSING', '/404.html'); ", '<html><body><nav>Home</nav>That page has moved</body></html>'], 'nothing of its own' => ['', null]] as $what => [$names, $its]) {
    [$ask, $at] = $composed('gone-' . strlen($names), static function (string $at) use ($names, $its, $number): array {
        file_put_contents("$at/index.php", "<?php\nif (strtok(\$_SERVER['REQUEST_URI'], '?') === '/') {\n    require __DIR__ . '/vendor/autoload.php';\n    echo 'The shop';\n    return true;\n}\nrequire __DIR__ . '/missing.php';\n");
        file_put_contents("$at/missing.php", "<?php http_response_code(404); {$names}@include __DIR__ . '/vendor/cantic/maze/maze/missing.php';\n");
        $its === null || file_put_contents("$at/404.html", $its);
        file_put_contents("$at/cantic-maze.php", "<?php return ['key' => '$number', 'endpoint' => 'http://127.0.0.1:9'];\n");
        return [];
    });
    $got = $ask('192.0.2.9', '/.well-known/cantic-decoy-check-0123456789abcdef');
    $check("what is not there comes to the one from Composer as well, and it knows which website it is: $what", [$got[0], $got[1]] === [200, "cantic-maze: no key $number"], $got);
    $got = $ask('198.51.100.7', '/a-dead-link');
    $check("and whoever follows a dead link sees what they saw before: $what", $got[0] === 404 && ($its === null ? strpos($got[1], '<title>404 Not Found</title>') !== false : $got[1] === $its), $got);
    $ask('203.0.113.9', '/a-dead-link?file=..%2F..%2Fetc%2Fpasswd');
    $check("what hunts there is locked out: $what", count($saidIn($at)) === 1 && strpos($saidIn($at)[0], 'Cantic Maze locked out 203.0.113.9 ') === 0 && $ask('198.51.100.7', '/')[1] === 'The shop', $saidIn($at));
}

// Nothing that it could write into.
for ($seed = 0, $drawn = 0; $drawn !== 1; $seed++) {
    mt_srand($seed);
    $drawn = mt_rand(1, 1000);
}
[$ask, $at] = $composed('nowhere', static function (string $at) use ($number, $seed): array {
    file_put_contents("$at/cantic-maze.php", "<?php return ['key' => '$number', 'endpoint' => 'http://127.0.0.1:9', 'folder' => '/dev/null/keep'];\n");
    file_put_contents("$at/drawn.php", '<?php mt_srand(' . ($seed - 1) . "); require __DIR__ . '/vendor/autoload.php';\n");
    return [];
}, ['PLUGIN' => "$work/composed-nowhere/drawn.php"]);
$check('where PHP can write into no folder the website is as it was, and nobody is locked out', $isPage($ask('198.51.100.7', '/')) && !$isHeld($ask), $ask('198.51.100.7', '/'));
$got = $ask('192.0.2.9', '/.well-known/cantic-decoy-check-0123456789abcdef');
$check('the service hears of it, for the website\'s private page', [$got[0], $got[1]] === [200, "cantic-maze: no key $number without a folder"], $got);
$check('and the log says what to do, now and then', ($saidIn($at)[0] ?? '') === "Cantic Maze does nothing here: PHP can't write into any folder, and it needs one to remember whom it caught. Make one that PHP can write to, and name it in $at/cantic-maze.php: 'folder' => '/path/to/it'", $saidIn($at));
[$ask, $at] = $composed('uploads', static function (string $at): array {
    mkdir("$at/uploads");
    return ['upload_tmp_dir' => "$at/uploads"];
}, ['TMPDIR' => '/dev/null']);
$check('a host that shuts the system\'s folder has one for what is uploaded: there it keeps what it has to remember, and an update does not take that away', $isHeld($ask) && count(glob("$at/uploads/cantic-maze-*") ?: []) === 1 && glob("$at/vendor/cantic/maze/maze/cantic-maze-*") === [], [glob("$at/uploads/*"), $saidIn($at)]);
[$ask, $at] = $composed('fewer', static function (): array {
    return ['disable_functions' => 'sys_get_temp_dir,error_log,touch,chdir,curl_exec,ini_set'];
});
$check('a host that takes some of PHP\'s own functions away: it works all the same', $isPage($ask('198.51.100.7', '/')) && $isHeld($ask), [$ask('198.51.100.7', '/'), file_get_contents("$at/log")]);

// The command of the package, which writes down which website it is.
$run = static function (string $at, array $words = [], string $file = 'vendor/cantic/maze/bin/cantic-maze', array $how = []): array {
    $program = proc_open(array_merge([PHP_BINARY], $how, ["$at/$file"], $words), [['file', '/dev/null', 'r'], ['pipe', 'w'], ['pipe', 'w']], $pipes, $at);
    [$out, $wrong] = [(string) stream_get_contents($pipes[1]), (string) stream_get_contents($pipes[2])];
    return [proc_close($program), $out, $wrong];
};
$place = static function (string $name, ?string $settings = null) use ($work, $lay): string {
    $at = "$work/says-$name";
    mkdir($at);
    $lay($at);
    $settings === null || file_put_contents("$at/cantic-maze.php", $settings);
    return $at;
};
$at = $place('none');
foreach ([[], ['cs_123'], ['cd_nobody'], ["$number\nx"]] as $words) {
    $got = $run($at, $words);
    $check('without a number the command says where that is, and makes nothing: ' . json_encode($words), $got[0] === 1 && strpos($got[2], 'https://maze.cantic.ai') !== false && !is_file("$at/cantic-maze.php"), $got);
}
$got = $run($at, [$number]);
$made = (string) @file_get_contents("$at/cantic-maze.php");
$check('with one it makes cantic-maze.php, and says what comes next', $got[0] === 0 && strpos($got[1], 'deploy') !== false && (@include "$at/cantic-maze.php") === ['key' => $number], [$got, $made]);
$check('once more changes nothing', $run($at, [$number])[0] === 0 && file_get_contents("$at/cantic-maze.php") === $made);
$check('of a folder of the plugin from before it says nothing where there is none', strpos($got[1], 'already') === false, $got);
foreach (['cantic-maze', 'public/cantic-maze-1f2e3d'] as $older) {
    mkdir("$at/$older", 0777, true);
    touch("$at/$older/standalone.php");
}
$got = $run($at, [$number]);
$check('and where there is, which ones have to go', preg_match_all('~^The plugin is in this website already, in (.+)\. Delete that folder, or the one from Composer does nothing\.$~m', $got[1], $folders) === 2 && $folders[1] === [realpath($at) . '/cantic-maze', realpath($at) . '/public/cantic-maze-1f2e3d'], $got);
foreach ([
    'nothing' => ['<?php return [];', []],
    'settings' => ["<?php\n\n// Ours.\nreturn [\n    'hunt' => 'watch', // for now\n    'never' => ['/import/'],\n];\n", ['hunt' => 'watch', 'never' => ['/import/']]],
    'the long way of writing it' => ["<?php\nreturn array(\n    'proxies' => 1,\n);\n", ['proxies' => 1]],
    'another number' => ["<?php return ['proxies' => 1, 'key' => 'cs_" . str_repeat('f', 32) . "'];\n", ['proxies' => 1]],
    'a key in double quotes' => ['<?php return ["key" => "cd_nobody", "hunt" => "on"];', ['hunt' => 'on']],
] as $what => [$text, $stays]) {
    $at = $place(substr(md5($what), 0, 8), $text);
    $got = $run($at, [$number]);
    $list = include "$at/cantic-maze.php";
    ksort($list);
    $all = ['key' => $number] + $stays;
    ksort($all);
    $check("a file with $what in it: the number goes in, and all else stays", $got[0] === 0 && $list === $all && !is_file("$at/cantic-maze.php.new"), [$got, file_get_contents("$at/cantic-maze.php")]);
}
// What has a name of its own can be there only once in a PHP, and both the old file and the new one have to be read.
foreach ([
    'a function' => "<?php\n\nfunction is_bad_bot(array \$request): bool\n{\n    return false;\n}\n\nreturn [\n    'isAttacker' => 'is_bad_bot',\n    'hunt' => 'watch',\n];\n",
    'a class' => "<?php\nfinal class ShopsBots\n{\n    const WORD = 'watch';\n}\nreturn ['hunt' => ShopsBots::WORD, 'isAttacker' => static function (): bool { return false; }];\n",
    'a name for something' => "<?php\nconst HOW_IT_HUNTS = 'watch';\n\$why = \$list = \$mark = \$file = 'of the shop';\necho 'Settings';\nreturn ['hunt' => HOW_IT_HUNTS];\n",
    'a guard' => "<?php\ndefined('CANTIC_MAZE') || exit;\nreturn ['hunt' => 'watch'];\n",
] as $what => $text) {
    $at = $place('has-' . strlen($text), $text);
    $got = $run($at, [$number]);
    $is = (string) file_get_contents("$at/cantic-maze.php");
    $check("a file with $what in it: the number goes in, all else stays, and nothing is left behind", $got[0] === 0 && $got[2] === '' && $is === preg_replace('/return \[/', "return ['key' => '$number', ", $text) && !is_file("$at/cantic-maze.php.new"), [$got, $is]);
    $check('and once more changes nothing', $run($at, [$number])[0] === 0 && file_get_contents("$at/cantic-maze.php") === $is);
}
$at = $place('alone-in-it', "<?php return ['hunt' => 'watch'];\n");
$got = $run($at, [$number], 'vendor/cantic/maze/bin/cantic-maze', ['-d', 'disable_functions=proc_open']);
$check('where no other PHP can be had to read it, it says what to put in', $got[0] === 1 && strpos($got[2], "Put this into the list in $at/cantic-maze.php:\n  'key' => '$number',") === 0 && file_get_contents("$at/cantic-maze.php") === "<?php return ['hunt' => 'watch'];\n", $got);
$at = $place('alone-without-it');
$got = $run($at, [$number], 'vendor/cantic/maze/bin/cantic-maze', ['-d', 'disable_functions=proc_open']);
$check('and makes a file where there was none', $got[0] === 0 && (@include "$at/cantic-maze.php") === ['key' => $number], $got);
// Two websites can run from one folder, each with a number of its own. The second one's command would take the first one's private page away without a word.
$other = 'cs_' . str_repeat('f', 32);
$at = $place('two', "<?php return ['key' => '$other'];\n");
$got = $run($at, [$number]);
$hasBoth = preg_match("~^  ('key' => .+),$~m", $got[1], $is) === 1;
file_put_contents("$at/both.php", '<?php return [' . ($is[1] ?? '') . "];\n");
$keyAt = static function (string $host) use ($at): string {
    $_SERVER['HTTP_HOST'] = $host;
    return (string) (include "$at/both.php")['key'];
};
$check('where the number of another website stood there it says so, and how both can stand there', $hasBoth && strpos($got[1], "Until now it named another one, $other.") !== false && [$keyAt('the-new-website.com'), $keyAt('shop.example.com')] === [$number, $other], $got);
unset($_SERVER['HTTP_HOST']);
$at = $place('same', "<?php return ['key' => 'cd_of-this-website'];\n");
$got = $run($at, ['cs_' . substr(hash('sha256', 'cantic-maze-site:cd_of-this-website'), 0, 32)]);
$check('and nothing of the kind where it was the key of the very same one', $got[0] === 0 && strpos($got[1], 'another') === false, $got);
$check('not a word of it is another one: only the number came in', strpos((string) file_get_contents("$work/says-" . substr(md5('settings'), 0, 8) . '/cantic-maze.php'), "// Ours.\nreturn ['key' => '$number', \n    'hunt' => 'watch', // for now\n") !== false);
foreach ([
    'a mistake' => ["<?php return ['hunt' => 'on' 'never' => []];", "PHP can't read your settings in FILE: syntax error"],
    'a comma too many' => ["<?php return ['hunt' => 'on', , 'never' => []];", "PHP can't read your settings in FILE: Cannot use empty array elements in arrays on line 1. Mend that file"],
    'no list' => ["<?php \$a = 1;\n", "PHP can't read your settings in FILE: it gives back no list. Mend that file or delete it, and run this once more."],
    'a guard of another system' => ["<?php\ndefined('ABSPATH') || exit;\nreturn ['hunt' => 'on'];\n", "PHP can't read your settings in FILE: it gives back no list."],
    'a word that is not there' => ["<?php\nreturn ['hunt' => on()];\n", "PHP can't read your settings in FILE: Call to undefined function on() on line 2."],
    'a list that is made first' => ["<?php\n\$list = ['hunt' => 'watch'];\nreturn \$list;\n", "Put this into the list in"],
    'two lists' => ["<?php\nif (PHP_SAPI === 'x') {\n    return ['hunt' => 'on'];\n}\nreturn ['hunt' => 'watch'];\n", "Put this into the list in"],
    'a key that it works out' => ["<?php\nreturn ['key' => 'cs_' . str_repeat('e', 32), 'hunt' => 'watch'];\n", "Put this into the list in"],
] as $what => [$text, $says]) {
    $at = $place(substr(md5($what), 0, 8), $text);
    $got = $run($at, [$number]);
    $check("a file with $what in it stays as it is, and the owner is told", $got[0] === 1 && strpos($got[2], str_replace('FILE', "$at/cantic-maze.php", $says)) === 0 && file_get_contents("$at/cantic-maze.php") === $text && !is_file("$at/cantic-maze.php.new"), [$got, file_get_contents("$at/cantic-maze.php")]);
}
$at = $place('linked');
mkdir("$at/shared");
file_put_contents("$at/shared/maze.php", "<?php return ['hunt' => 'watch'];\n");
chmod("$at/shared/maze.php", 0600);
symlink('shared/maze.php', "$at/cantic-maze.php");
$got = $run($at, [$number]);
$check('a link to a file that is open to nobody else stays one, and so does the file', $got[0] === 0 && is_link("$at/cantic-maze.php") && (include "$at/shared/maze.php") === ['key' => $number, 'hunt' => 'watch'] && (fileperms("$at/shared/maze.php") & 0777) === 0600, [$got, glob("$at/shared/*")]);
$at = $place('shut');
mkdir("$at/cantic-maze.php.new");
$got = $run($at, [$number]);
$check('where no file can be made it says what to put into one', $got[0] === 1 && strpos($got[2], "Make the file $at/cantic-maze.php with this in it:\n  <?php return ['key' => '$number'];") === 0 && !is_file("$at/cantic-maze.php"), $got);

// Composer may have been told to put everything somewhere else. Then it says itself where the website is.
$at = "$work/says-elsewhere";
mkdir($at);
$lay($at, 'lib/others');
mkdir("$at/lib/others/composer");
mkdir("$at/lib/others/bin");
file_put_contents("$at/lib/others/composer/InstalledVersions.php", "<?php\nnamespace Composer;\nclass InstalledVersions\n{\n    public static function getRootPackage(): array\n    {\n        return ['install_path' => __DIR__ . '/../../../'];\n    }\n}\n");
file_put_contents("$at/lib/others/autoload.php", "<?php\nrequire_once __DIR__ . '/composer/InstalledVersions.php';\nrequire __DIR__ . '/cantic/maze/load.php';\necho json_encode([realpath(dirname(CANTIC_MAZE_CONFIG)), basename(CANTIC_MAZE_CONFIG)]);\n");
// As Composer runs the command of a package.
file_put_contents("$at/lib/others/bin/cantic-maze", "<?php\n\$GLOBALS['_composer_autoload_path'] = __DIR__ . '/../autoload.php';\nob_start();\ninclude __DIR__ . '/../cantic/maze/bin/cantic-maze';\necho str_replace(\"#!/usr/bin/env php\\n\", '', (string) ob_get_clean());\n");
$got = $run($at, [$number], 'lib/others/bin/cantic-maze');
$check('where everything of Composer\'s is somewhere else the file is beside composer.json all the same', $got[0] === 0 && (@include "$at/cantic-maze.php") === ['key' => $number], [$got, glob("$at/*"), glob("$at/lib/*")]);
$got = $run($at, [], 'lib/others/autoload.php');
$check('and there the plugin looks for it', json_decode($got[1], true) === [realpath($at), 'cantic-maze.php'], $got);
file_put_contents("$at/lib/others/by-itself.php", "<?php\nrequire __DIR__ . '/cantic/maze/load.php';\necho json_encode([realpath(dirname(CANTIC_MAZE_CONFIG)), basename(CANTIC_MAZE_CONFIG)]);\n");
$got = $run($at, [], 'lib/others/by-itself.php');
$check('also where nothing else of Composer\'s was loaded', json_decode($got[1], true) === [realpath($at), 'cantic-maze.php'], $got);

echo $failed === 0 ? "ALL OF IT WORKS.\n" : "$failed FAILED\n";
exit($failed === 0 ? 0 : 1);
