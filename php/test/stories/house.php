<?php
// What the website says along with whatever it answers, a made-up answer says as well (House.php). How that is worked out is played in both languages (vectors.mjs): here is what goes in, what
// comes out, and what is written down of it.

namespace Cantic\Maze;

$clock = 1800000000;
/** The maze: a page, some data and a file, at addresses that the website has nothing at. */
$fakes = ['/backup-panel' => 'text/html; charset=utf-8', '/backup-list' => 'application/json', '/.env' => 'text/plain; charset=utf-8'];
$withHeaders = static function (string $method, string $address, array $headers, ?string $body) use ($fakes): array {
    if (substr($address, -8) === '/v1/pack') {
        $listed = ['x-frame-options' => 'DENY', 'x-powered-by' => 'PHP/8.2', 'set-cookie' => 'a=b', 'strict-transport-security' => 'max-age=0'];
        return ['status' => 200, 'body' => json_encode(['version' => '1', 'mode' => 'active', 'ttlSeconds' => 999999, 'traps' => array_keys($fakes), 'prefixes' => [], 'headers' => $listed, 'advertise' => ['robots' => [], 'links' => [], 'comments' => []], 'hunt' => true])];
    }
    $path = strtok((string) (json_decode((string) $body, true)['path'] ?? '/.env'), '?');
    return ['status' => 200, 'body' => json_encode(['pass' => false, 'status' => 200, 'headers' => [['content-type', $fakes[$path] ?? 'text/plain'], ['last-modified', 'Tue, 01 Dec 2026 10:00:00 GMT'], ['strict-transport-security', 'max-age=0']], 'bodyBase64' => base64_encode('made up')])];
};
$openTo = static function (Memory $store) use ($now, $withHeaders): Maze {
    $maze = new Maze($store, ['key' => 'cd_house', 'connected' => true, 'send' => $withHeaders, 'freshRules' => false, 'hunt' => true], $now);
    $maze->isStale() && $maze->refresh();
    return $maze;
};
$aBrowser = ['user-agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'accept' => 'text/html', 'sec-fetch-site' => 'none', 'sec-fetch-mode' => 'navigate', 'sec-fetch-dest' => 'document'];
$itsHeaders = static function (int $number): array {
    return [['X-Powered-By', 'PHP/8.3.1'], ['x-shop', 'yes'], ['Set-Cookie', "PHPSESSID=guest$number; path=/"], ['X-Request-Id', hash('md5', "answer $number")], ['X-Seen-From', "198.51.100.$number"], ['Link', '</wp-json/>'], ['Content-Type', 'text/html; charset=UTF-8']];
};
/** Somebody opens something of the website's own. */
$opens = static function (Memory $store, int $number, array $more = [], string $method = 'GET', int $status = 200, string $type = 'text/html; charset=UTF-8') use (&$clock, $openTo, $aBrowser, $itsHeaders): void {
    $clock++;
    $maze = $openTo($store);
    $request = new Request($method, "/page-$number", $more + $aBrowser + ['host' => 'shop.example.com'], '198.51.' . (100 + intdiv($number, 250)) . '.' . ($number % 250));
    $maze->handle($request) === null && $maze->answered($request, $status, [], null, '', false, false, $type, '', '', $itsHeaders($number));
};
/** What a tool is told at an address of the maze's, each time from another address: what stands beside it, as it goes out. */
$tools = 0;
$fake = static function (Memory $store, string $path) use (&$clock, &$tools, $openTo): array {
    $clock++;
    $tools++;
    [$maze, $request] = [$openTo($store), new Request('GET', $path, ['host' => 'shop.example.com', 'user-agent' => 'python-requests/2.32'], "203.0.113.$tools")];
    // Where the website turns out to have nothing the maze answers in its place.
    $outcome = $maze->handle($request) ?? $maze->nothingThere($request);
    return $outcome === null ? [] : $outcome->headers;
};
$keeping = [['Cache-Control', 'no-store, no-cache, must-revalidate']];
$lastModified = [['Last-Modified', 'Tue, 01 Dec 2026 10:00:00 GMT']];

$store = new Memory($now);
check('as long as nothing is known a made-up page says what the service saw from outside', $fake($store, '/backup-panel'), array_merge($lastModified, [['Content-Type', 'text/html; charset=utf-8'], ['X-Frame-Options', 'DENY'], ['X-Powered-By', 'PHP/8.2']], $keeping));
$aFile = array_merge($lastModified, [['Content-Type', 'text/plain; charset=utf-8']], $keeping);
check('a made-up file says what files do: the web server says its own of it', $fake($store, '/.env'), $aFile);
$opens($store, 1);
$opens($store, 2);
check('two visitors are not enough', count(array_filter($fake($store, '/backup-panel'), static function (array $line): bool { return $line === ['X-Frame-Options', 'DENY']; })), 1);
$opens($store, 3);
foreach (['/backup-panel' => 'text/html; charset=utf-8', '/backup-list' => 'application/json'] as $path => $type) {
    $said = $fake($store, $path);
    $id = $said[2][1] ?? '';
    check("from three on $path says what the website says, in its letters and its order", $said, array_merge([['X-Powered-By', 'PHP/8.3.1'], ['x-shop', 'yes'], ['X-Request-Id', $id], ['Content-Type', $type]], $lastModified, $keeping));
    check('with a number of its own', [preg_match('/^[0-9a-f]{32}$/D', $id), in_array($id, [hash('md5', 'answer 1'), hash('md5', 'answer 2'), hash('md5', 'answer 3')], true)], [1, false]);
}
check('and a made-up file still what files do', $fake($store, '/.env'), $aFile);

$kept = (string) json_encode(array_filter($store->kept, static function (string $name): bool {
    return strncmp($name, 'house', 5) === 0;
}, ARRAY_FILTER_USE_KEY));
check('no cookie is written down, nor who it was, nor what they opened', [preg_match('/guest|PHPSESSID/', $kept), preg_match('~/page-~', $kept), strpos($kept, '"X-Shop"'), strpos($kept, '"x-shop"') !== false], [0, 0, false, true]);

// Whatever says something of one visitor, or is no page of the website's, says nothing here.
$store = new Memory($now);
foreach ([1, 2, 3, 4] as $number) {
    $opens($store, $number, ['cookie' => 'PHPSESSID=0123456789abcdef0123456789']);
    $opens($store, $number, ['authorization' => 'Bearer 0123456789abcdef0123']);
    $opens($store, $number, [], 'POST');
    $opens($store, $number, [], 'GET', 404);
    $opens($store, $number, [], 'GET', 200, 'image/png');
}
check('nobody who shows a login is looked at, nor what was sent, nor what is not there, nor a picture', [$store->get('house-page'), $store->get('house-data')], [null, null]);
foreach ([1, 2, 3] as $number) {
    $opens($store, $number, ['cookie' => '_ga=GA1.1.123.456']);
}
check('whoever is only counted is a stranger', count($store->get('house-page') ?? []), 3);

// A busy website: a thousand visitors within two minutes.
$store = new Memory($now);
$opens($store, 1);
[$began, $before] = [$clock, $store->writes];
for ($number = 2; $number <= 1000; $number++) {
    $opens($store, $number);
    $clock = $began + intdiv($number, 9);
}
check('it is written down as often as it takes, and then once a minute. Of its visitors nothing is', [count($store->get('house-page')), $store->ofTheWebsite < 26, $store->writes - $before], [8, true, 0]);
