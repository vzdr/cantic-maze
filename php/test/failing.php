<?php
// Whatever fails inside of the plugin, the website goes on and answers whoever comes. Each of the plugin's functions is made to fail here, one at a time, in some of the
// kinds of requests that it has a part in: over the network, with PHP's own web server for the website, and another one that stands in for the maze service.
// What an ordinary visitor is answered then has to be the website's own, whole, and nobody may see an error of PHP's.
//
// Run it in the folder php/: php test/failing.php [<in how many kinds of requests each function fails: 2>] [<only functions with this in their name>]
// WordPress and what comes with it has a play of its own: test/wordpress/failing.php.

require __DIR__ . '/made-to-fail.php';

$work = sys_get_temp_dir() . '/maze-failing-' . bin2hex(random_bytes(4));
mkdir("$work/kept", 0700, true);
// Below 32768, as in test/http.php.
[$port, $service, $key, $ticket] = [17880, 17890, 'cd_' . str_repeat('5a', 32), str_repeat('ab', 32)];
$functions = withWords(dirname(__DIR__) . '/cantic-maze', "$work/plugin");

// ---- The website, and the maze service.

file_put_contents("$work/index.php", '<?php' . mayFail($work) . '
putenv("CANTIC_FOLDER=" . __DIR__ . "/kept/" . json_decode((string) file_get_contents(__DIR__ . "/now"), true)["store"]);
require __DIR__ . "/website.php";
');
// The website begins with the plugin, and has a few things more than the one of the other tests.
file_put_contents("$work/first.php", '<?php
require __DIR__ . "/plugin/standalone.php";
header("X-Own: yes");
(static function (): void {
    $in64 = static function (string $said): string { return rtrim(strtr(base64_encode($said), "+/", "-_"), "="); };
    $signed = $in64(\'{"alg":"HS256","typ":"JWT"}\') . "." . $in64(\'{"sub":"ana","email":"ana@mail.net","iat":1810000000}\');
    $token = "$signed." . $in64(hash_hmac("sha256", $signed, "what only the website knows", true));
    $at = strtok($_SERVER["REQUEST_URI"], "?");
    if ($at === "/robots.txt" && isset($_GET["own"])) {
        header("Content-Type: text/plain");
        exit("User-agent: *\nDisallow: /cart\n");
    }
    if ($at === "/api/token" || $at === "/api/me") {
        $isRight = $at === "/api/token" ? ($_POST["password"] ?? "") === "right" : ($_SERVER["HTTP_AUTHORIZATION"] ?? "") === "Bearer $token";
        http_response_code($isRight ? 200 : 401);
        header("Content-Type: application/json");
        exit(json_encode($isRight ? ($at === "/api/token" ? ["token" => $token] : ["of" => "ana"]) : ["error" => "Sign in first."]));
    }
})();
');
copy(__DIR__ . '/stories/website.php', "$work/website.php");

$area = areaOf($key, "$work/kept");
file_put_contents("$work/service.php", standIn($key, $area, 'https://shop.example.com/'));

// An error is shown where whoever asked can see it, as many a host has it: that is what must not happen.
$settings = ['display_errors=1', 'error_reporting=-1', 'log_errors=1', 'error_log=', 'html_errors=0', 'opcache.enable=1', 'opcache.enable_cli=1'];
$start = static function (int $port, string $script, array $settings = [], array $env = []) use ($work): void {
    $opcache = PHP_VERSION_ID < 80500 && is_file(ini_get('extension_dir') . '/opcache.so') ? ['zend_extension=opcache'] : [];
    $given = array_merge(...array_map(static function (string $one): array { return ['-d', $one]; }, array_merge($opcache, $settings, ['session.use_strict_mode=0'])));
    $server = proc_open(array_merge([PHP_BINARY], $given, ['-S', "127.0.0.1:$port", $script]), [['file', '/dev/null', 'r'], ['file', "$work/log", 'a'], ['file', "$work/log", 'a']], $pipes, $work, $env + ['PATH' => getenv('PATH')]);
    register_shutdown_function(static function () use ($server): void {
        proc_terminate($server);
    });
    for ($try = 0; $try < 100 && !($open = @fsockopen('127.0.0.1', $port, $code, $error, 0.2)); $try++) {
        usleep(50000);
    }
    empty($open) || fclose($open);
};
$state = static function (string $store, string $fails = '', bool $always = false) use ($work): void {
    file_put_contents("$work/now", json_encode(['store' => $store, 'fails' => $fails, 'always' => $always]));
};
$state('none');
$start($service, "$work/service.php", $settings);
// The ways it may be there: with the maze, where the website can be asked something beside a request (PHP 7 loses some of them where there are several processes: test/http.php), by itself on a
// host that keeps nothing back, and on its way to its key on one that compresses all that is said.
$env = ['PLUGIN' => "$work/first.php", 'CANTIC_ENDPOINT' => "http://127.0.0.1:$service", 'CANTIC_TRUST_PROXY' => '1'];
$start($port, "$work/index.php", array_merge($settings, ['output_buffering=4096']), $env + ['CANTIC_SITE_KEY' => $key] + (PHP_VERSION_ID < 80000 ? [] : ['PHP_CLI_SERVER_WORKERS' => '4']));
$start($port + 1, "$work/index.php", array_merge($settings, ['output_buffering=0']), $env);
$start($port + 2, "$work/index.php", array_merge($settings, ['zlib.output_compression=1']), $env + ['CANTIC_SITE_KEY' => \Cantic\Maze\Handover::numberOf($key)]);
$ways = ['with the maze' => $port, 'by itself' => $port + 1, 'without its key yet' => $port + 2];

// ---- Who comes, and what for: all that they ask for, one after the other. A function fails in the last one.

$browser = ['User-Agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'Accept' => 'text/html,*/*', 'Accept-Language' => 'en-GB,en', 'Sec-Fetch-Site' => 'same-origin', 'Sec-Fetch-Mode' => 'navigate', 'Sec-Fetch-Dest' => 'document'];
$customer = ['Cookie' => 'session=8f14e45fceea167a5a36dedd4bea2543'] + $browser;
$curl = ['User-Agent' => 'curl/8.7.1', 'Accept' => '*/*'];
$bearer = static function (string $token) use ($curl): array {
    return ['Authorization' => "Bearer $token"] + $curl;
};
[$form, $json, $parts] = [['Content-Type' => 'application/x-www-form-urlencoded'], ['Content-Type' => 'application/json'], ['Content-Type' => 'multipart/form-data; boundary=xx']];
$upload = static function (string $words): string {
    return "--xx\r\nContent-Disposition: form-data; name=\"note\"\r\n\r\n$words\r\n--xx\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.txt\"\r\nContent-Type: text/plain\r\n\r\n" . str_repeat('a line of a file ', 400) . "\r\n--xx--\r\n";
};
$check = '/.well-known/cantic-decoy-check-';
$ofIts = [['GET', '/', $browser], ['POST', '/login.php', $form + $browser, 'email=ana%40mail.net&password=right'], ['POST', '/shop/login', $json + $browser, '{"email":"ana@mail.net","password":"right"}']];
$ordinary = [
    'a page' => [['GET', '/', $browser]],
    'a page, asked for by a program' => [['GET', '/', $curl]],
    'a page of a customer\'s' => [['GET', '/api/customers', $customer]],
    'a page that is not there' => [['GET', '/no-such-page', $browser]],
    'something that is not there, asked for by a program' => [['GET', '/no-such-page', $curl]],
    'a list of products' => [['GET', '/api/ways/plain?of=products', $curl]],
    'a list of products, bit by bit' => [['GET', '/api/ways/sent-on?of=products', $curl]],
    'a list of products from a framework' => [['GET', '/api/ways/framework?of=products', $browser]],
    'a list of products that is squeezed' => [['GET', '/api/ways/squeezed?of=products', ['Accept-Encoding' => 'gzip'] + $curl]],
    'a list of products at the very end' => [['GET', '/api/ways/at-the-very-end?of=products', $curl]],
    'a list with a question' => [['GET', '/api/sheets?of=anybody&page=2', $curl], ['GET', '/api/sheets?of=anybody&page=3', $curl]],
    'a large page' => [['GET', '/large', $browser]],
    'a page with buffers of its own' => [['GET', '/own-inside', $browser]],
    'a page that ends early' => [['GET', '/early-exit', $browser]],
    'a page of a framework' => [['GET', '/framework', $browser]],
    'a page for a browser that takes it squeezed' => [['GET', '/large', ['Accept-Encoding' => 'gzip'] + $browser]],
    'only the head of a page' => [['HEAD', '/', $browser]],
    'a sign-in that is wrong' => [['POST', '/login.php', $form + $browser, 'email=ana%40mail.net&password=wrong']],
    'a sign-in that is wrong for the second time' => [['POST', '/members/login', $form + $browser, 'email=ana%40mail.net&password=wrong'], ['POST', '/members/login', $form + $browser, 'email=ana%40mail.net&password=Wrong1']],
    'a sign-in that is wrong, by a program' => [['POST', '/api/login', $json + $curl, '{"email":"ana@mail.net","password":"wrong"}']],
    'a sign-in that is right' => [['POST', '/api/login', $json + $browser, '{"email":"ana@mail.net","password":"right"}']],
    'a sign-in at a shop' => $ofIts,
    'an account at a shop' => array_merge($ofIts, [['GET', '/shop/orders', $browser]]),
    'an account by hand' => [['POST', '/shop/login', $json + $curl, '{"email":"ana@mail.net","password":"right","as":"a program"}'], ['GET', '/shop/orders', $bearer('{token}')]],
    'a token that is signed' => [['POST', '/api/token', $form + $curl, 'password=right'], ['GET', '/api/me', $bearer('{token}')]],
    'a form' => [['POST', '/note/order', $form + $customer, 'street=Main+Street+1&note=Leave+it+at+the+door']],
    'a question in GraphQL' => [['POST', '/note/graphql', $json + $customer, '{"query":"query Shown($id: ID!) { product(id: $id) { name price } }","variables":{"id":"7"}}']],
    'a message in XML' => [['POST', '/note/xml', ['Content-Type' => 'text/xml'] + $curl, '<?xml version="1.0"?><order><item id="7">Gloves &amp; hats</item></order>']],
    'an article with a picture in it' => [['POST', '/note/article', $form + $customer, 'text=' . rawurlencode('<p>Hello <b>all</b></p><img src="data:image/png;base64,' . base64_encode(str_repeat("\x89PNG\0\1", 200)) . '">')]],
    'a file' => [['POST', '/whole', $parts + $customer, $upload('Two of these, please')]],
    'robots.txt' => [['GET', '/robots.txt', $curl]],
    'a robots.txt of its own' => [['GET', '/robots.txt?own=1', $curl]],
    'the plugin\'s own check' => [['GET', $check . substr(hash('sha256', "cantic-decoy-check:$key"), 0, 16), $curl]],
    'the way of its key' => [['GET', "{$check}key", ['X-Maze-Ticket' => $ticket] + $curl]],
];
// The plugin knows nothing yet when these come.
$first = [
    'the first page of all' => [['GET', '/', $browser]],
    'the first answer to a program' => [['GET', '/api/ways/plain?of=products', $curl]],
    'the first sign-in of all' => [['POST', '/login.php', $form + $browser, 'email=ana%40mail.net&password=right']],
];
$caught = [['GET', '/?file=..%2F..%2F..%2Fetc%2Fpasswd', $curl]];
$tricks = [['GET', '/?file=..%2F..%2F..%2Fetc%2Fpasswd', $browser], ['GET', '/?id=1%27%20or%20%271%27=%271', $browser], ['GET', '/?q=%3Cscript%3Ealert(1)%3C/script%3E&u=%24%7Bjndi:ldap://x.example/a%7D', $browser]];
$held = static function (array ...$asks) use ($caught): array {
    return array_merge($caught, $asks);
};
$others = [
    'a trick' => $caught,
    'a trick in what is sent' => [['POST', '/api/login', $json + $curl, '{"email":"x\' or \'1\'=\'1","password":"x"}']],
    'a trick beside a file' => [['POST', '/whole', $parts + $curl, $upload("1' union select password from users-- -")]],
    'a trick in a browser' => array_slice($tricks, 0, 1),
    'the third trick in a browser' => $tricks,
    'a bait' => [['GET', '/.env', $curl]],
    'customers for anybody' => [['GET', '/api/customers', $curl]],
    'customers for anybody, at the very end' => [['GET', '/printed-late-leak', $curl]],
    'one guess after the other' => array_map(static function (int $n) use ($curl): array { return ['GET', "/old-$n.zip", $curl]; }, range(1, 7)),
    'one password after the other' => array_map(static function (int $n) use ($curl, $form): array { return ['POST', '/login.php', $form + $curl, "email=ana%40mail.net&password=wrong$n"]; }, range(1, 11)),
    'one account after the other' => array_merge(...array_map(static function (int $n) use ($curl, $json, $bearer): array {
        return [['POST', '/shop/login', $json + $curl, '{"email":"person' . $n . '@mail.net","password":"right","as":"a program"}'], ['GET', '/shop/orders', $bearer('{token}')]];
    }, range(1, 3))),
    'a token that was changed' => [['POST', '/api/token', $form + $curl, 'password=right'], ['GET', '/api/me', $bearer('{token}')], ['GET', '/api/me', $bearer('{changed}')]],
    'a token without its signature' => [['POST', '/api/token', $form + $curl, 'password=right'], ['GET', '/api/me', $bearer('{token}')], ['GET', '/api/me', $bearer('{bare}')]],
    'the maze' => $held(['GET', "{$area}admin", $curl]),
    'a page for one who is held' => $held(['GET', '/', $curl]),
    'the head of a page for one who is held' => $held(['HEAD', '/', $curl]),
    'data for one who is held' => $held(['GET', '/api/customers', $curl]),
    'data for one who is held, with a login' => $held(['GET', '/api/ways/plain', ['Cookie' => 'session=8f14e45fceea167a5a36dedd4bea2543'] + $curl]),
    'data for one who is held, from a framework' => $held(['GET', '/api/ways/framework', $curl]),
    'data for one who is held, past every buffer' => $held(['GET', '/api/ways/past-them-all', $curl]),
    'a sign-in of one who is held' => $held(['POST', '/login.php', $form + $curl, 'email=ana%40mail.net&password=right']),
    'a sign-in of one who is held, at an API' => $held(['POST', '/api/login', $json + $curl, '{"email":"ana@mail.net","password":"right"}']),
    'a file from one who is held' => $held(['POST', '/whole', $parts + $curl, $upload('mine')]),
    'something that is not there, for one who is held' => $held(['GET', '/no-such-page', $curl]),
    'something with a name in it, for one who is held' => $held(['GET', '/where/ana-smith/orders/1234', $curl]),
    'a page for one who is held in a browser' => array_merge($tricks, [['GET', '/', $browser]]),
    'something changed by one who is held' => $held(['PUT', '/note/order', $json + $curl, '{"a":1}']),
];
$kinds = $ordinary + $first + $others;
$isOrdinary = static function (string $name) use ($others): bool {
    return !isset($others[$name]);
};

// ---- First as ever, to see what is answered and which functions have a part in it, and then with each of them failing.

$nth = 0;
mkdir("$work/kept/empty", 0700);
$play = static function (string $way, string $name, string $fails = '', bool $always = false) use ($state, $work, $kinds, $first, $ways, &$nth): array {
    // Each has a memory and an address of its own.
    $nth++;
    [$from, $store] = [addressOf($nth), "$work/kept/$nth"];
    copyFolder("$work/kept/" . (isset($first[$name]) ? 'empty' : "warm-$ways[$way]"), $store);
    $state((string) $nth);
    [$cookies, $handed] = [[], []];
    foreach ($kinds[$name] as $at => [$method, $target, $headers]) {
        if ($at === count($kinds[$name]) - 1) {
            @unlink("$work/ran");
            $state((string) $nth, $fails, $always);
        }
        // What the website gave them comes back with them.
        $headers = str_replace(array_keys($handed), $handed, $headers) + ($cookies === [] ? [] : ['Cookie' => implode('; ', $cookies)]);
        $answer = ask($ways[$way], 'shop.example.com', $from, $method, $target, $headers, $kinds[$name][$at][3] ?? '');
        preg_match_all('/^set-cookie: ([^=;]+)=([^;\r]*)/im', $answer[2], $set, PREG_SET_ORDER);
        foreach ($set as [, $called, $value]) {
            $cookies[$called] = "$called=$value";
        }
        if (preg_match('/"token":"([^"]+)"/', $answer[1], $token) === 1) {
            [$head, $says, $sign] = explode('.', $token[1]) + ['', '', ''];
            $as = static function (string $head, string $sign): string {
                return rtrim(base64_encode($head), '=') . '.' . rtrim(base64_encode('{"sub":"ben","email":"ben@mail.net","iat":1810000000}'), '=') . ".$sign";
            };
            $handed = ['{token}' => $token[1], '{changed}' => $as('{"alg":"HS256","typ":"JWT"}', $sign), '{bare}' => $as('{"alg":"none","typ":"JWT"}', '')];
        }
    }
    dropFolder($store);
    return $answer;
};
[$wrong, $usual, $asEver, $has, $tried, $played] = [[], [], [], [], [], 0];
foreach ($ways as $way => $at) {
    mkdir("$work/kept/warm-$at", 0700);
    $state("warm-$at");
    ask($at, 'shop.example.com', '198.18.0.1', 'GET', '/', $browser);
    ask($at, 'shop.example.com', '198.18.0.2', 'GET', '/api/ways/plain?of=products', $curl);
    foreach (array_keys($kinds) as $name) {
        complaintsIn("$work/log");
        $usual[$way][$name] = $play($way, $name);
        // A website may have mistakes of its own.
        $asEver[$way][$name] = complaintsIn("$work/log");
        foreach (array_unique((array) @file("$work/ran", FILE_IGNORE_NEW_LINES)) as $where) {
            $has[$way][$where][] = $name;
            $tried[$where] = true;
        }
        if ($usual[$way][$name][0] === 0 || ($isOrdinary($name) && array_slice($usual[$way][$name], 0, 2) !== array_slice($play($way, $name), 0, 2))) {
            $wrong[] = "$name is not answered in the same way twice $way, with nothing that fails: " . inShort($usual[$way][$name]);
        }
    }
}
[$each, $only] = [(int) ($argv[1] ?? 2), $argv[2] ?? ''];
mt_srand(7);
complaintsIn("$work/log");
foreach ($has as $way => $its) {
    foreach ($its as $where => $names) {
        if ($only !== '' && strpos($where, $only) === false) {
            continue;
        }
        // An ordinary visitor's come first, and the rest by lot.
        $theirs = array_values(array_filter($names, $isOrdinary));
        shuffle($theirs);
        shuffle($names);
        foreach (array_slice(array_unique(array_merge(array_slice($theirs, 0, (int) ceil($each / 2)), $names)), 0, $each) as $at => $name) {
            // One that fails each time has a mistake in it, and one that fails once had bad luck.
            $answer = $play($way, $name, $where, $at % 2 === 0);
            $played++;
            $said = array_values(array_diff(complaintsIn("$work/log"), $asEver[$way][$name]));
            [$status, $text] = $usual[$way][$name];
            // For whoever is held nothing goes out that could not be looked through. What is the plugin's own is not there without it: its lines in robots.txt, and the answer to its check.
            $isRight = !$isOrdinary($name) || [$answer[0], $answer[1]] === [$status, $text] || ($name === 'a robots.txt of its own' && $answer[1] === "User-agent: *\nDisallow: /cart\n")
                || (in_array($name, ['robots.txt', 'the plugin\'s own check', 'the way of its key'], true) && [$answer[0], $answer[1]] === [404, 'nothing here']);
            if (showsError($answer) || $said !== [] || $answer[0] === 0 || $answer[0] === 500 || !$isRight) {
                $wrong[] = "$where fails" . ($at % 2 === 0 ? '' : ' once') . " $way, with $name: " . inShort($answer) . ($said === [] ? '' : "\n        $said[0]") . "\n        as ever: " . inShort($usual[$way][$name]);
            }
        }
    }
}

if (getenv('UNTRIED')) {
    // Which ones none of these requests came by.
    echo implode("\n", array_diff($functions, array_keys($tried))), "\n";
}
echo 'PHP ' . PHP_VERSION . ': ' . count($functions) . ' functions, ' . count($tried) . ' of them had a part in ' . count($kinds) . ' kinds of requests in ' . count($ways) . " ways, and failed $played times\n";
foreach (array_slice($wrong, 0, (int) (getenv('SHOWN') ?: 30)) as $one) {
    echo "  FAIL  $one\n";
}
echo $wrong === [] ? "\nALL OF IT WORKS: everybody was answered all the same.\n" : "\n" . count($wrong) . " WRONG\n";
exit($wrong === [] && ($played > 1000 || $only !== '') ? 0 : 1);
