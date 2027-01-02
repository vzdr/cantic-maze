<?php
// What somebody is signed in with, in PHP: every request is a process of its own there, so what is known of it is written down. How it is held, and for whom it is not,
// is played in both languages (vectors.mjs). This is what is PHP's own: what is written and what never is, WordPress, which knows by itself since when somebody is signed in,
// the sessions of PHP, and the mark. And the people who would pay for somebody else if more were followed than what is certain to be one person's.

namespace Cantic\Maze;

$clock = 1810000000;
$told = [];
$pack = [];
$aService = static function (string $method, string $address, array $headers, ?string $body) use (&$told, &$pack) {
    if (substr($address, -8) === '/v1/pack') {
        return ['status' => 200, 'body' => json_encode($pack + ['version' => '1', 'mode' => 'active', 'ttlSeconds' => 60, 'traps' => [], 'prefixes' => [], 'headers' => new \stdClass(), 'advertise' => new \stdClass(), 'hunt' => true, 'watch' => false, 'held' => [], 'logins' => [], 'marks' => [], 'lets' => true, 'doors' => ['knows' => true]])];
    }
    $told[] = json_decode((string) $body, true);
    return ['status' => 200, 'body' => '{"pass":true}'];
};
/** A website: what it answers is said with each request. It returns who answered, "website" or "plugin", and what the plugin has the visitor marked with. */
/** What became of the request that was asked last. */
$lately = null;
$at = static function (Store $store, string $from, string $target, array $headers, array $says = [], array $more = []) use ($now, $aService, &$lately): array {
    $says += ['status' => 200, 'cookies' => [], 'type' => 'application/json', 'text' => '{}', 'sent' => null, 'signingIn' => null];
    $maze = new Maze($store, $more + ['key' => 'cd_logins', 'connected' => true, 'send' => $aService, 'freshRules' => false, 'warn' => 'strlen'], $now);
    $maze->isStale() && $maze->refresh();
    $request = new Request($says['sent'] === null ? 'GET' : 'POST', $target, $headers + ['host' => 'shop.example.com'] + ($says['sent'] === null ? [] : ['content-type' => 'application/json']), $from);
    $request->sent = $says['sent'];
    $outcome = $maze->handle($request);
    $mark = '';
    if ($outcome === null) {
        $maze->isDue($request) && $maze->keepsBack($request, $says['type'], $says['text'], 'shop.example.com', $maze->isSample($request));
        $maze->answered($request, $says['status'], $says['cookies'], $says['signingIn'], '', false, false, $says['type'], $says['to'] ?? '');
    } else {
        // What it is shown is a page that nobody else gets.
        $mark = $maze->mark($request, $outcome);
    }
    $maze->finish(false, 2, true);
    $lately = $outcome;
    return [$outcome === null ? 'website' : 'plugin', $mark];
};
$drawn = static function (string $what): string {
    return substr(rtrim(strtr(base64_encode(hash('sha256', $what, true)), '+/', '-_'), '='), 0, 32);
};
$CHROME = ['user-agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'accept-language' => 'en', 'sec-fetch-site' => 'same-origin', 'sec-fetch-mode' => 'cors', 'sec-fetch-dest' => 'empty'];
$PYTHON = ['user-agent' => 'python-requests/2.32'];
$APP = ['user-agent' => 'ShopApp/4.2 (iOS)'];
$signsIn = static function (Store $store, string $from, array $headers, string $who, string $session, array $says = [], array $more = []) use ($at): string {
    return $at($store, $from, '/api/login', $headers, $says + ['sent' => json_encode(['email' => "$who@mail.net", 'password' => "Secret-of-$who"]), 'cookies' => ["sid=$session; Path=/; HttpOnly"]], $more)[0];
};
$CLIMBS = ['/x?file=..%2F..%2F..%2Fetc%2Fpasswd', '/x?id=1+union+select+1,2,3--', '/x?u=%24%7Bjndi:ldap://x.example/a%7D'];
$hunts = static function (Store $store, string $from, array $headers, array $says = [], array $more = []) use ($at, $CLIMBS): void {
    foreach ($CLIMBS as $climbs) {
        $at($store, $from, $climbs, $headers, $says, $more);
    }
};
$opened = static function () use ($now, $at, $CHROME, $signsIn, $drawn): Memory {
    $store = new Memory($now);
    $at($store, '198.51.100.9', '/api/orders', $CHROME, ['status' => 401]);
    foreach (['ben', 'cleo', 'dora'] as $number => $who) {
        $signsIn($store, "198.51.101.$number", $CHROME, $who, $drawn($who));
    }
    return $store;
};
$written = static function (Memory $store): string {
    return json_encode([array_keys($store->kept), $store->kept], JSON_UNESCAPED_SLASHES);
};

// ---- what is written down, and what never is

$store = $opened();
$ana = ['cookie' => 'sid=' . $drawn('ana') . '; theme=dark'] + $CHROME;
check('Ana signs in', $signsIn($store, '203.0.113.5', $CHROME, 'ana', $drawn('ana')), 'website');
$before = $store->writes;
for ($visit = 0; $visit < 40; $visit++) {
    $clock++;
    $at($store, '203.0.113.5', ['/', '/pricing', '/about'][$visit % 3], $ana, ['type' => 'text/html']);
}
check('and nothing more is written while she looks around', $store->writes, $before);
$signsIn($store, '203.0.113.6', $PYTHON, 'eve', $drawn('eve'));
foreach (['ana@', 'eve@', 'Secret-of', $drawn('ana'), $drawn('eve')] as $secret) {
    check("nobody finds in what is kept: $secret", strpos($written($store), $secret), false);
}
$records = array_filter($store->kept, static function (string $name): bool {
    return strncmp($name, 'l-in-', 5) === 0;
}, ARRAY_FILTER_USE_KEY);
check('nobody is named in it, only that they said a name', array_unique(array_map(static function (array $entry): string {
    return implode(' ', array_keys($entry[1])) . ' ' . json_encode($entry[1]['isNamed']);
}, array_values($records))), ['id called isNamed isSure cookies since at chain latest true']);

// A website that hands out another one with every page.
$store = $opened();
$signsIn($store, '203.0.113.5', $CHROME, 'ana', $drawn('ana 0'));
$before = $store->writes;
for ($visit = 0; $visit < 200; $visit++) {
    $clock++;
    $at($store, '203.0.113.5', '/account', ['cookie' => 'sid=' . $drawn("ana $visit")] + $CHROME, ['type' => 'text/html', 'cookies' => ['sid=' . $drawn('ana ' . ($visit + 1)) . '; HttpOnly']]);
}
check('a website that hands out another one with every page has hardly anything written for a person', $store->writes - $before < 40, true);
$signsIn($store, '203.0.113.6', $PYTHON, 'eve', $drawn('eve 0'));
for ($visit = 0; $visit < 5; $visit++) {
    $at($store, '203.0.113.6', '/account', ['cookie' => 'sid=' . $drawn("eve $visit")] + $PYTHON, ['type' => 'text/html', 'cookies' => ['sid=' . $drawn('eve ' . ($visit + 1)) . '; HttpOnly']]);
}
$hunts($store, '203.0.113.6', ['cookie' => 'sid=' . $drawn('eve 5')] + $PYTHON);
check('a program is followed from one to the next, and back', [$at($store, '192.0.2.1', '/account', ['cookie' => 'sid=' . $drawn('eve 5')] + $PYTHON)[0], $at($store, '192.0.2.2', '/account', ['cookie' => 'sid=' . $drawn('eve 2')] + $PYTHON)[0]], ['plugin', 'plugin']);

$store = new Memory($now);
for ($visit = 0; $visit < 300; $visit++) {
    $at($store, '203.0.113.7', '/', $CHROME, ['type' => 'text/html', 'cookies' => ["visit_$visit=" . $drawn("visit $visit") . '; HttpOnly']]);
}
check('names that a website makes up for every visitor are only so many', count($store->get('cookies')) <= 60, true);

// A server that signs in itself, and asks for each of its customers.
$store = $opened();
$signsIn($store, '203.0.113.50', $PYTHON, 'a-server', '', ['cookies' => ['service=' . $drawn('service') . '; HttpOnly']]);
foreach (['ana', 'luis'] as $who) {
    $signsIn($store, '203.0.113.50', $PYTHON, $who, $drawn($who));
    $at($store, '203.0.113.50', '/account', ['cookie' => 'service=' . $drawn('service') . '; sid=' . $drawn($who)] + $PYTHON, ['cookies' => ['sid=' . $drawn("$who next") . '; HttpOnly']]);
}
$hunts($store, '203.0.113.51', ['cookie' => 'sid=' . $drawn('ana next')] + $CHROME);
check('what one of them did costs the others nothing', [$at($store, '192.0.2.50', '/account', ['cookie' => 'sid=' . $drawn('ana next')] + $APP)[0], $at($store, '192.0.2.51', '/account', ['cookie' => 'sid=' . $drawn('luis next')] + $APP)[0], $at($store, '192.0.2.52', '/account', ['cookie' => 'service=' . $drawn('service')] + $APP)[0]], ['plugin', 'website', 'website']);

// ---- people who did nothing, beside somebody who did

/** Whether each of some people is answered by the website, wherever they are. */
$areIn = static function (Memory $store, array $all, array $more = []) use ($at): array {
    static $from = 0;
    return array_map(static function (array $headers) use ($at, $store, $more, &$from): bool {
        $from++;
        return $at($store, '192.0.' . (100 + intdiv($from, 250)) . '.' . (1 + $from % 250), '/account', $headers, [], $more)[0] === 'website';
    }, $all);
};
$session = static function (string $who, string $more = '') use ($drawn): string {
    return 'sid=' . $drawn($who) . ($more === '' ? '' : "; $more");
};

// A company's cookie comes with the session. Ana had hers before this was written down.
$company = static function (string $which) use ($drawn): string {
    return 'company=' . $drawn("company $which");
};
foreach ([false, true] as $isKnown) {
    $store = $opened();
    foreach (['f', 'g', 'h'] as $number => $which) {
        $signsIn($store, "198.51.105.$number", $CHROME, "somebody-$which", '', ['cookies' => [$session("of $which") . '; HttpOnly', $company($which) . '; HttpOnly']]);
    }
    // One of them signs in once more: the session is another one then, and the company is not.
    $isKnown && $signsIn($store, '198.51.105.0', ['cookie' => $session('of f', $company('f'))] + $CHROME, 'somebody-f', '', ['cookies' => [$session('of f again') . '; HttpOnly', $company('f') . '; HttpOnly']]);
    $signsIn($store, '203.0.113.60', $PYTHON, 'carl', '', ['cookies' => [$session('carl') . '; HttpOnly', $company('acme') . '; HttpOnly']]);
    [$clock, $told] = [$clock + 5, []];
    $hunts($store, '203.0.113.60', ['cookie' => $session('carl', $company('acme'))] + $PYTHON);
    check('other copies hear of him by his session, once it is known which of the two that is', array_values(array_unique(array_column($told, 'login'))), $isKnown ? [substr(hash('sha256', 'cantic-decoy-login:cd_logins:' . $drawn('carl')), 0, 16)] : []);
    check('whoever has the same company as Carl is not him, signed in or not', $areIn($store, [['cookie' => $session('ana', $company('acme'))] + $CHROME, ['cookie' => $company('acme')] + $CHROME, ['cookie' => $session('carl', $company('acme'))] + $APP]), [true, true, false]);
    $isKnown && check('and a company that he makes up helps him nothing', $areIn($store, [['cookie' => $session('carl', 'company=' . $drawn('made up'))] + $APP]), [false]);
}

// A website of which nobody sees by what it goes, that shows every second visitor another kind of its page.
$store = $opened();
foreach (['one', 'other', 'one'] as $number => $kind) {
    $at($store, "198.51.106.$number", '/', $CHROME, ['type' => 'text/html', 'cookies' => $number === 2 ? [] : ['kind=' . $drawn("the $kind kind") . '; HttpOnly']]);
}
$kind = ['cookie' => 'kind=' . $drawn('the one kind')];
$signsIn($store, '203.0.113.65', $kind + $PYTHON, 'eve', '', ['cookies' => []]);
$hunts($store, '203.0.113.65', $kind + $PYTHON);
check('nobody is held who is shown the same kind of a page', $areIn($store, [$kind + $CHROME, $kind + $APP]), [true, true]);

// A cookie for the device stays when she signs in anew, after somebody had stolen what she showed. And her child has the same computer.
$store = $opened();
$device = 'device=' . $drawn('her computer');
$signsIn($store, '203.0.113.61', $CHROME, 'ana', '', ['cookies' => [$session('ana 1') . '; HttpOnly', "$device; HttpOnly"]]);
$clock += 5;
$hunts($store, '192.0.2.61', ['cookie' => $session('ana 1', $device)] + $PYTHON);
check('nobody can tell whose doing that was', $areIn($store, [['cookie' => $session('ana 1', $device)] + $CHROME]), [false]);
$signsIn($store, '203.0.113.61', ['cookie' => $session('ana 1', $device)] + $CHROME, 'ana', '', ['cookies' => [$session('ana 2') . '; HttpOnly']]);
check('she signs in anew, and the thief does not', $areIn($store, [['cookie' => $session('ana 2', $device)] + $CHROME, ['cookie' => $session('child', $device)] + $CHROME, ['cookie' => $session('ana 1', $device)] + $PYTHON]), [true, true, false]);

// A token that is made from the name and the password: whoever has the account has the same, and it was written down when the first of them signed in.
$store = $opened();
$same = ['type' => 'application/json', 'text' => json_encode(['token' => $drawn('of the demo')]), 'cookies' => []];
$isIt = ['authorization' => 'Bearer ' . $drawn('of the demo')];
$signsIn($store, '203.0.113.62', $CHROME, 'demo', '', $same);
$clock += 60;
$signsIn($store, '203.0.113.63', $PYTHON, 'demo', '', $same);
$hunts($store, '203.0.113.63', $isIt + $PYTHON);
check('a demo that everybody may sign in to is nobody\'s own', $areIn($store, [$isIt + $CHROME, $isIt + $APP]), [true, true]);

// An office with one browser, where the page shows a key of the shop's, and everybody has agreed to its cookies.
$store = $opened();
$beside = '_choices=' . $drawn('everybody agreed');
$key = ['x-api-key' => $drawn('the key of the page')];
foreach (['ana', 'luis'] as $who) {
    $signsIn($store, '203.0.113.64', ['cookie' => $beside] + $key + $CHROME, $who, $drawn("$who there"));
}
$clock += 60;
$signsIn($store, '203.0.113.64', ['cookie' => $beside] + $key + $CHROME, 'eve', $drawn('eve there'));
$hunts($store, '203.0.113.64', ['cookie' => $session('eve there', $beside)] + $key + $CHROME);
check('nobody pays for a colleague there', array_map(static function (string $who) use ($at, $store, $session, $beside, $key, $CHROME): string {
    return $at($store, '203.0.113.64', '/account', ['cookie' => $session("$who there", $beside)] + $key + $CHROME)[0];
}, ['ana', 'luis', 'eve']), ['website', 'website', 'plugin']);

// Four tills of one shop with one account, in .NET, which says no name, and a front end with one customer who works through their orders.
foreach (['' => 4, 'axios/1.7' => 1, 'Java/21' => 2] as $name => $tills) {
    $store = $opened();
    foreach (range(1, $tills) as $till) {
        $signsIn($store, "203.0.114.$till", ['user-agent' => (string) $name], 'shop', $drawn("till $till"));
    }
    $got = [];
    foreach (range(1, 32) as $order) {
        $clock += 5;
        $till = 1 + $order % $tills;
        $got[] = $at($store, "203.0.114.$till", "/api/invoices/$order", ['cookie' => $session("till $till"), 'user-agent' => (string) $name])[0];
    }
    check("whoever works through their orders with \"$name\" is not stopped", array_unique($got), ['website']);
}

// ---- PHP's own sessions: nothing is handed out when somebody signs in, because they have it since they came

$store = $opened();
$isPhps = static function (Store $store) use ($now): void {
    (new Maze($store, ['key' => 'cd_logins'], $now))->hasSessionsAs('PHPSESSID');
};
$isPhps($store);
$before = $store->writes;
$isPhps($store);
check('that a website has PHP\'s sessions is written down once', $store->writes, $before);
$hers = ['cookie' => 'PHPSESSID=' . $drawn('hers')] + $CHROME;
$his = ['cookie' => 'PHPSESSID=' . $drawn('his')] + $CHROME;
$signsIn($store, '203.0.113.8', $hers, 'ana', '', ['cookies' => []]);
$signsIn($store, '203.0.113.8', $his, 'eve', '', ['cookies' => []]);
$clock += 5;
$hunts($store, '203.0.113.8', $his);
check('whoever signed in with one and hunts is held by it from anywhere', [$at($store, '203.0.113.8', '/account', $his)[0], $at($store, '192.0.2.3', '/account', $his)[0]], ['plugin', 'plugin']);
check('and whoever signed in beside them before is not', [$at($store, '203.0.113.8', '/account', $hers)[0], $at($store, '192.0.2.4', '/account', $hers)[0]], ['website', 'website']);
check('nobody knows who that is who has only come now', $at($store, '203.0.113.8', '/account', ['cookie' => 'PHPSESSID=' . $drawn('new')] + $CHROME)[0], 'plugin');
$guest = ['cookie' => 'PHPSESSID=' . $drawn('a guest')] + $CHROME;
$hunts($store, '203.0.113.12', $guest);
check('one that a guest has may have come to many, out of something that keeps pages: nobody is held by it', $at($store, '192.0.2.6', '/account', $guest)[0], 'website');
$signsIn($store, '192.0.2.3', $his, 'eve', '', ['cookies' => []]);
check('whoever signs in anew goes on with the same number: then nobody is known by it any more', [$at($store, '192.0.2.3', '/account', $his)[0], $at($store, '203.0.113.8', '/account', $his)[0]], ['website', 'plugin']);

// ---- WordPress says itself since when somebody is signed in

$store = $opened();
$NAME = 'wordpress_logged_in_0a1b2c';
$inWordPress = static function (string $who) use ($NAME, $drawn, $CHROME): array {
    return ['cookie' => "$NAME=" . rawurlencode("$who|1811000000|" . $drawn("$who's token") . '|' . hash('sha256', $who))] + $CHROME;
};
$since = static function (?int $since) use ($NAME): array {
    return ['kind' => 'wordpress', 'signIns' => [$NAME], 'signedInSince' => static function () use ($since): ?int {
        return $since;
    }];
};
$before = $store->writes;
$signsIn($store, '203.0.113.9', $CHROME, 'ana', $drawn('any'), ['signingIn' => 'right'], $since(null));
check('nothing is written of a person there', $store->writes, $before);
$signsIn($store, '203.0.113.10', $PYTHON, 'max', $drawn('any'), ['signingIn' => 'right'], $since(null));
check('and of a tool not what it is signed in with', preg_grep('/^(?:l-|cookies|fields)/', array_keys(array_diff_key($store->kept, $opened()->kept))), []);
$clock += 10;
$hunts($store, '203.0.113.9', $inWordPress('eve'), [], $since($clock - 100));
$clock += 10;
check('whoever hunted is held by it from anywhere', $at($store, '192.0.2.5', '/account', $inWordPress('eve'), [], $since($clock - 100))[0], 'plugin');
check('Ana was signed in before that', $at($store, '203.0.113.9', '/account', $inWordPress('ana'), [], $since($clock - 100))[0], 'website');
check('and Ben is since', $at($store, '203.0.113.9', '/account', $inWordPress('ben'), [], $since($clock - 1))[0], 'website');
check('whoever is not signed in there may be the one who did it', $at($store, '203.0.113.9', '/', $CHROME, [], $since(null))[0], 'plugin');
$clock += 20;
$hunts($store, '203.0.113.9', $inWordPress('eve again'), [], $since($clock - 10));
check('once somebody goes on who signed in there since, nobody more is let off for that', array_map(static function (string $who, int $at_) use ($at, $store, $inWordPress, $since): string {
    return $at($store, '203.0.113.9', '/account', $inWordPress($who), [], $since($at_))[0];
}, ['eve again', 'ben', 'dora', 'cleo'], [$clock - 10, $clock - 21, $clock, $clock + 1]), ['plugin', 'website', 'website', 'plugin']);
check('and of one that is made up WordPress knows nothing', $at($store, '203.0.113.9', '/account', $inWordPress('made up'), [], $since(null))[0], 'plugin');
$awaits = static function (array $headers, string $method = 'GET', string $from = '203.0.113.9') use ($store, $now, $aService, $since): bool {
    $maze = new Maze($store, $since(null) + ['key' => 'cd_logins', 'connected' => true, 'send' => $aService, 'freshRules' => false], $now);
    return $maze->awaitsWhose(new Request($method, '/account', $headers + ['host' => 'shop.example.com'], $from));
};
check('it is asked before the request is handled, where it matters', [$awaits($inWordPress('ana')), $awaits($inWordPress('ana'), 'POST'), $awaits($inWordPress('eve')), $awaits($CHROME)], [true, true, false, false]);
// What a tool reads with one sign-in is counted together, wherever it comes from.
$got = array_map(static function (int $time) use ($at, $store, $inWordPress, $PYTHON, $since, $clock): string {
    return $at($store, "192.0.3.$time", "/api/invoices/$time", ['cookie' => $inWordPress('max')['cookie']] + $PYTHON, [], $since($clock))[0];
}, range(0, 11));
check('records are counted by the sign-in', array_count_values($got), ['website' => 10, 'plugin' => 2]);
check('and not held against her browser', $at($store, '192.0.4.1', '/account', $inWordPress('max'), [], $since($clock))[0], 'website');
// Whoever has signed in since is not known by a mark: that may be the next one at the same computer. WordPress says so once it is asked.
$marked = $inWordPress('the next one');
$marked['cookie'] .= '; ' . ($marks = new Marks('cd_logins'))->names()[0] . '=' . $marks->made($clock - 50, 'somebody');
check('a mark says nothing of whoever signed in later', [$awaits($marked, 'GET', '192.0.4.9'), $awaits($inWordPress('the next one'), 'GET', '192.0.4.9'), $at($store, '192.0.4.2', '/', $marked, [], $since($clock - 20))[0], $at($store, '192.0.4.3', '/', $marked, [], $since($clock - 80))[0], $at($store, '192.0.4.4', '/', $marked, [], $since(null))[0]], [true, false, 'website', 'plugin', 'plugin']);
// The rules know no address like wp-login.php, and WordPress has every browser show a cookie there before it takes a password.
$there = $since(null) + ['isSignIn' => static function (Request $request): bool {
    return $request->path === '/wp-login.php';
}];
$types = ['sent' => '{"log":"ana","pwd":"x"}', 'status' => 302];
$tried = ['cookie' => 'wordpress_test_cookie=WP+Cookie+check'] + $CHROME;
$hunts($store, '203.0.113.13', $CHROME, [], $there);
check('where somebody with the same browser was caught, a sign-in gets through, and nothing else', [
    $at($store, '203.0.113.13', '/wp-login.php', $tried, [], $there)[0], $at($store, '203.0.113.13', '/wp-comments-post.php', $tried, $types, $there)[0], $at($store, '203.0.113.13', '/wp-login.php', $tried, $types, $there)[0],
], ['plugin', 'plugin', 'website']);
check('with a mark as well', [$at($store, '192.0.4.4', '/', $marked, [], $there)[0], $at($store, '192.0.4.4', '/wp-comments-post.php', $marked, $types, $there)[0], $at($store, '192.0.4.4', '/wp-login.php', $marked, $types, $there)[0]], ['plugin', 'plugin', 'website']);
// Many a WordPress has its people sign in at their company's website, or at Google, or by a link in a mail, and never sees a password. WordPress says since when, so they may come back beside somebody who was caught.
$sentBack = ['sec-fetch-site' => 'cross-site', 'sec-fetch-mode' => 'navigate', 'sec-fetch-dest' => 'document'] + $CHROME;
$aForm = ['content-type' => 'application/x-www-form-urlencoded'] + $sentBack;
$ways = [
    'a code in the address' => ['/auth/callback?code=4%2F0AbCdEfGhIjKl&state=x', $sentBack, ['status' => 302, 'to' => '/']],
    'a form that their company\'s website sends' => ['/saml/acs', $aForm, ['status' => 302, 'to' => '/', 'sent' => 'SAMLResponse=PHNhbWxwOlJlc3BvbnNl']],
    'a link in a mail' => ['/verify?token=AbCdEfGhIjKlMnOp', ['sec-fetch-site' => 'none'] + $sentBack, ['status' => 302, 'to' => '/']],
];
$store = $opened();
$hunts($store, '203.0.113.14', $inWordPress('eve elsewhere'), [], $since($clock - 100));
foreach ($ways as $way => [$target, $headers, $says]) {
    $clock += 60;
    check("whoever was caught there can't come back with what they had then, by $way", $at($store, '203.0.113.14', $target, ['cookie' => $inWordPress('eve elsewhere')['cookie']] + $headers, $says, $since($clock - 200))[0], 'plugin');
    // It says the browser's name, and none of what a browser says of what it is doing.
    check("nor does a program by that name, by $way", $at($store, '203.0.113.14', $target, array_intersect_key($headers, ['user-agent' => 1, 'content-type' => 1]), $says, $since(null))[0], 'plugin');
    check("a colleague comes back from signing in elsewhere, by $way", $at($store, '203.0.113.14', $target, $headers, $says, $since(null))[0], 'website');
    check('and goes on, by what WordPress says of them', $at($store, '203.0.113.14', '/account', $inWordPress("one by $way"), [], $since($clock + 1))[0], 'website');
}
check('whoever was caught is out all the while', $at($store, '203.0.113.14', '/account', $inWordPress('eve elsewhere'), [], $since($clock - 400))[0], 'plugin');
// Each time WordPress says that somebody signed in, the next one has as many tries again. Some plugins for that have them come back to the front page.
$store = $opened();
$hunts($store, '203.0.113.16', $inWordPress('eve there'), [], $since($clock - 100));
$comesBack = static function (string $code, ?string $signingIn) use ($at, $store, $sentBack, $since): string {
    return $at($store, '203.0.113.16', "/?code=$code&state=Wd3Yb8Nc", $sentBack, ['status' => 302, 'to' => '/', 'signingIn' => $signingIn], $since(null))[0];
};
$got = [];
foreach (range(1, 12) as $number) {
    $clock += 60;
    $got[] = $comesBack("AbCdEfGhIjKl$number", 'right');
    $got[] = $at($store, '203.0.113.16', '/account', $inWordPress("number $number"), [], $since($clock + 1))[0];
}
check('twelve of them come back one after the other, to the front page', array_count_values($got), ['website' => 24]);
check('and made-up ones are tried three times', array_map(static function (int $number) use ($comesBack): string {
    return $comesBack("made-up-$number-xxxx", 'wrong');
}, range(1, 6)), ['website', 'website', 'website', 'plugin', 'plugin', 'plugin']);
$store = $opened();
$hunts($store, '203.0.113.14', $inWordPress('eve elsewhere'), [], $since($clock - 100));
check('nothing but the way back is let through', [
    $at($store, '203.0.113.14', '/auth/callback?state=x', $sentBack, ['status' => 302, 'to' => '/'], $since(null))[0],
    $at($store, '203.0.113.14', '/wp-comments-post.php', $aForm, ['status' => 302, 'to' => '/', 'sent' => 'comment=x'], $since(null))[0],
], ['plugin', 'plugin']);
// Any other website in PHP can't say whose the page is that comes next: they would be sent back and forth.
$store = $opened();
$hunts($store, '203.0.113.15', $CHROME);
check('where nobody can say whose the next page is, they are not sent there', array_map(static function (array $way) use ($at, $store): string {
    return $at($store, '203.0.113.15', $way[0], $way[1], $way[2])[0];
}, array_values($ways)), ['plugin', 'plugin', 'plugin']);
// Whoever follows a list of pages that are gone is held for it, though they were signed in before.
foreach (range(1, 45) as $page) {
    $at($store, '203.0.113.11', "/list/page-$page-gone", ['sec-fetch-mode' => 'navigate', 'sec-fetch-dest' => 'document'] + $inWordPress('luis'), ['status' => 404, 'type' => 'text/html'], $since($clock - 1000));
}
check('nobody is let off for what was done with their own sign-in', [$at($store, '203.0.113.11', '/', $inWordPress('luis'), [], $since($clock - 1000))[0], $at($store, '203.0.113.11', '/', $inWordPress('eva'), [], $since($clock - 1000))[0]], ['plugin', 'website']);

$store = $opened();
$signsIn($store, '203.0.113.27', $PYTHON, 'max', $drawn('max there'));
[$told, $got] = [[], []];
foreach (range(1, 12) as $record) {
    $got[] = $at($store, "192.0.5.$record", "/api/invoices/$record", ['cookie' => 'sid=' . $drawn('max there')] + $PYTHON)[0];
}
check('no other copy hears of what a tool only read: there it would be held against her browser', [array_count_values($got), array_column($told, 'login')], [['website' => 10, 'plugin' => 2], []]);

// ---- the mark, and whom it is given to

$isOurs = static function (string $line) use ($marks): bool {
    return $line !== '' && $marks->read(explode('=', explode(';', $line)[0])[1]) !== null;
};
$visited = static function (Memory $store) use ($at, $CHROME, $drawn): void {
    foreach (range(1, 5) as $number) {
        $at($store, "198.51.102.$number", '/', $CHROME, ['type' => 'text/html', 'cookies' => ['visit=' . $drawn("visit of $number") . '; HttpOnly']]);
    }
};
$store = $opened();
$visited($store);
$at($store, '203.0.113.20', $CLIMBS[0], ['cookie' => $its = 'visit=' . $drawn('visit its')] + $PYTHON);
$line = $at($store, '203.0.113.20', '/', ['cookie' => $its] + $PYTHON)[1];
check('it is one of ours', $isOurs($line), true);
$mark = explode(';', $line)[0];
check('and by that it is known from anywhere, by any name', $areIn($store, [['cookie' => $mark] + $APP, ['cookie' => "$its; $mark"] + $CHROME]), [false, false]);
check('a cookie of the website\'s says nothing: something on the way may have handed it to many', $areIn($store, [['cookie' => $its] + $APP, ['cookie' => $its] + $CHROME]), [true, true]);
check('no other copy hears of either', array_filter($told, static function (array $one) use ($mark): bool {
    return isset($one['mark']) || strpos((string) json_encode($one), explode('=', $mark)[1]) !== false;
}), []);

// In an office with one browser it is given to whoever did it.
$store = $opened();
$visited($store);
[$hers, $his] = [['cookie' => 'visit=' . $drawn('visit hers')] + $CHROME, ['cookie' => 'visit=' . $drawn('visit his')] + $CHROME];
$hunts($store, '203.0.113.21', $his);
check('guests beside them are given none', [$at($store, '203.0.113.21', '/', $hers), $at($store, '203.0.113.21', '/', $CHROME)], [['plugin', ''], ['plugin', '']]);
check('whoever shows what only they have is', $isOurs($at($store, '203.0.113.21', '/', $his)[1]), true);
foreach (['kind' => 'which every second visitor has', 'company' => 'who works for the same company, and is signed out'] as $called => $who) {
    $store = $opened();
    foreach (range(1, 4) as $number) {
        $called === 'kind' ? $number < 3 && $at($store, "198.51.107.$number", '/', $CHROME, ['type' => 'text/html', 'cookies' => ["kind={$drawn("kind $number")}; HttpOnly"]])
            : $signsIn($store, "198.51.107.$number", $CHROME, "somebody-$number", '', ['cookies' => [$session("of $number") . '; HttpOnly', "company={$drawn("company $number")}; HttpOnly"]]);
    }
    $theirs = "$called={$drawn("$called 1")}";
    $hunts($store, '203.0.113.26', ['cookie' => ($called === 'kind' ? '' : $session('of 1') . '; ') . $theirs] + $CHROME);
    check("somebody beside them is given none $who", $at($store, '203.0.113.26', '/', ['cookie' => $theirs] + $CHROME), ['plugin', '']);
}
$store = $opened();
$hunts($store, '203.0.113.22', $CHROME);
check('and whoever shows nothing is with the answer to what they do', [$at($store, '203.0.113.22', '/', $CHROME)[1], $isOurs($at($store, '203.0.113.22', '/x?file=..%2F..%2F..%2Fetc%2Fshadow', $CHROME)[1])], ['', true]);

$store = $opened();
$at($store, '203.0.113.23', $CLIMBS[0], $PYTHON);
$mark = explode(';', $at($store, '203.0.113.23', '/', $PYTHON)[1])[0];
$shut = '';
foreach (range(1, 8) as $number) {
    $clock += 300;
    $shut .= $at($store, "198.51.103.$number", '/', ['cookie' => $mark, 'user-agent' => "{$CHROME['user-agent']} v$number"] + $CHROME)[0] === 'plugin' ? 'x' : '.';
}
check('once it comes to many, though one by one, it is worth nothing, and everybody is let go', [$shut, $at($store, '198.51.103.1', '/', ['cookie' => $mark, 'user-agent' => "{$CHROME['user-agent']} v1"] + $CHROME)[0]], ['xxx.....', 'website']);
$at($store, '203.0.113.24', $CLIMBS[0], $PYTHON);
check('and for a day there is no other', $at($store, '203.0.113.24', '/', $PYTHON)[1], '');
$pack = ['logins' => null];
$store = $opened();
$signsIn($store, '203.0.113.25', $PYTHON, 'eve', $drawn('eve'));
$told = [];
$hunts($store, '203.0.113.25', ['cookie' => $session('eve')] + $PYTHON);
check('an older service is told nothing that it does not know', [count($told) > 0, array_filter($told, static function (array $one): bool {
    return isset($one['login']);
})], [true, []]);
$pack = [];

// ---- letting go, and what other copies of the plugin know

$eve = ['cookie' => 'sid=' . $drawn('eve')] + $PYTHON;
$caught = static function () use ($opened, $signsIn, $hunts, $PYTHON, $drawn, $eve): Memory {
    $store = $opened();
    $signsIn($store, '203.0.113.30', $PYTHON, 'eve', $drawn('eve'));
    $hunts($store, '203.0.113.30', $eve);
    return $store;
};
$told = [];
$store = $caught();
check('a sign-in is told by a name of the plugin\'s own', array_values(array_unique(array_column($told, 'login'))), [substr(hash('sha256', 'cantic-decoy-login:cd_logins:' . $drawn('eve')), 0, 16)]);
check('and never what it is', strpos((string) json_encode($told), $drawn('eve')), false);
$at($store, '192.0.2.30', '/', $eve);
check('of whoever is known by nothing else no address is named', [end($told)['visitor'], end($told)['address'], end($told)['tripped']], ['', '', ['marked']]);
check('the owner lets everybody go on the website itself', $at($store, '192.0.2.31', '/', $eve, [], ['pardonedAt' => $clock + 1])[0], 'website');
$pack = ['letGo' => $clock + 1];
$clock += 61;
$at($store, '198.51.100.9', '/', $CHROME);
check('or on their private page', $at($store, '192.0.2.32', '/', $eve)[0], 'website');
$pack = [];
$store = $caught();
$pack = ['watch' => true];
$clock += 61;
$at($store, '198.51.100.9', '/', $CHROME);
check('and nobody is held while it only watches', $at($store, '192.0.2.33', '/', $eve)[0], 'website');
$pack = ['logins' => [substr(hash('sha256', 'cantic-decoy-login:cd_logins:' . $drawn('max')), 0, 16), substr(hash('sha256', 'cantic-decoy-login:cd_logins:' . $drawn('number')), 0, 16)]];
$store = $opened();
check('whom another copy holds is held here by what they show', $areIn($store, [['cookie' => $session('max')] + $CHROME, ['cookie' => $session('ana')] + $CHROME, ['cookie' => $session('number')] + $CHROME]), [false, true, false]);
$clock += 5;
$signsIn($store, '192.0.2.35', ['cookie' => $session('number')] + $CHROME, 'ana', '', ['cookies' => []]);
check('until they have signed in anew here, and go on with the same number', $areIn($store, [['cookie' => $session('number')] + $CHROME]), [true]);
$pack = [];
$clock += 61;
$at($store, '198.51.100.9', '/', $CHROME);
check('or until it is let go there', $at($store, '192.0.2.37', '/', ['cookie' => 'sid=' . $drawn('max')] + $CHROME)[0], 'website');

// ---- everything within one second

$store = $opened();
$signsIn($store, '203.0.113.47', $CHROME, 'eve', $drawn('eve there'));
$hunts($store, '203.0.113.47', ['cookie' => 'sid=' . $drawn('eve there')] + $CHROME);
foreach (['ben there', 'eve once more'] as $who) {
    $signsIn($store, '203.0.113.47', $CHROME, explode(' ', $who)[0], $drawn($who));
}
$hunts($store, '203.0.113.47', ['cookie' => 'sid=' . $drawn('eve once more')] + $CHROME);
$clock++;
$signsIn($store, '192.0.2.47', $APP, 'cleo', $drawn('cleo at home'));
check('whoever signed in within the second when nobody more was let off stays in, and nobody after it', array_map(static function (string $who) use ($at, $store, $drawn, $CHROME): string {
    return $at($store, '203.0.113.47', '/', ['cookie' => 'sid=' . $drawn($who)] + $CHROME)[0];
}, ['eve there', 'eve once more', 'ben there', 'cleo at home']), ['plugin', 'plugin', 'website', 'plugin']);

// ---- guessing, where the website says with a page that a password was wrong, or sends whoever typed it back (Signed.php)

$FORM = '<form method="post"><input name="email"><input name="password" type="password"></form>';
/** How three websites answer: an address, a wrong password and a right one. */
$SITES = [
    'the page again' => ['/login.php', ['type' => 'text/html', 'text' => "<p>Wrong</p>$FORM"], ['type' => 'text/html', 'text' => '<h1>Hello</h1>']],
    'the way back' => ['/session', ['status' => 302, 'to' => '/session/new'], ['status' => 302, 'to' => '/']],
    'in words' => ['/api/login', ['text' => '{"success":false}'], ['text' => '{"success":true}']],
];
foreach ($SITES as $what => [$address, $wrong, $right]) {
    $store = $opened();
    $who = [];
    foreach (range(1, 14) as $guess) {
        $who[] = $at($store, '203.0.113.70', $address, $PYTHON, $wrong + ['sent' => "email=ana&password=guess-$guess"])[0];
    }
    check("$what: a script is stopped after ten wrong passwords", array_count_values($who), ['website' => 10, 'plugin' => 4]);
    // A website that knows nobody for a while says so to a whole office, and all of them have the very same browser there.
    [$store, $people] = [$opened(), range(1, 27)];
    $types = static function (int $person, array $says, string $password) use ($at, $address, $CHROME, &$store): string {
        return $at($store, '203.0.113.75', $address, $CHROME, $says + ['sent' => "email=person-$person&password=$password"])[0];
    };
    $was = count($told);
    $who = array_map(static function (int $person) use ($types, $wrong): string {
        return $types($person, $wrong, "of-$person");
    }, $people);
    check("$what: a whole office is told that theirs are wrong", [array_count_values($who), array_column(array_slice($told, $was), 'tripped')], [['website' => 27], [['sign-in']]]);
    check("$what: and the first right one lets all of them back in", array_count_values(array_map(static function (int $person) use ($types, $right): string {
        return $types($person, $right, "of-$person");
    }, $people)), ['website' => 27]);
    $store = $opened();
    $tries = static function (int $from) use ($types, $wrong): array {
        return array_count_values(array_map(static function (int $name) use ($types, $wrong): string {
            return $types($name, $wrong, 'summer');
        }, range($from, $from + 39)));
    };
    check("$what: whoever tries one password for each name is stopped all the same, in a browser after twenty-five and three more", $tries(1), ['website' => 28, 'plugin' => 12]);
    $clock += 89;
    check("$what: and has none more within a minute and a half", $tries(41), ['plugin' => 40]);
    $clock += 1;
    check("$what: and three more after that", $tries(81), ['website' => 3, 'plugin' => 37]);
    $clock += 90;
    check("$what: an office that tried in vain as often is let back in by the first right one then", array_count_values(array_map(static function (int $person) use ($types, $right): string {
        return $types($person, $right, "of-$person");
    }, $people)), ['website' => 27]);
    $clock -= 180;
    $store = $opened();
    $who = [];
    foreach (range(1, 40) as $person) {
        // A front end signs in a whole company, and one in four mistypes their password first.
        foreach ($person % 4 === 0 ? [$wrong, $right] : [$right] as $says) {
            $who[] = $at($store, '203.0.113.71', $address, ['user-agent' => 'axios/1.7.9'], $says + ['sent' => "email=person-$person&password=" . ($says === $wrong ? 'mistyped' : 'right') . "-$person"])[0];
        }
    }
    check("$what: a company behind one front end signs in as ever", array_count_values($who), ['website' => 50]);
    $store = $opened();
    $who = [];
    foreach (range(1, 40) as $time) {
        $who[] = $at($store, '203.0.113.72', $address, $PYTHON, $wrong + ['sent' => "email=ana&password=of-last-year&_token=$time"])[0];
    }
    check("$what: an old password that is tried again and again is one", array_count_values($who), ['website' => 40]);
    $PAGE = ['type' => 'text/html', 'text' => '<h1>About us</h1>'];
    $store = $opened();
    $who = [];
    foreach (range(1, 14) as $guess) {
        // They look around, and have a name of their own here.
        foreach (["/about-$guess", '/help'] as $page) {
            $at($store, '203.0.113.73', $page, $PYTHON, $PAGE);
        }
        $guess % 5 === 0 && $at($store, '203.0.113.73', $address, $PYTHON, $right + ['sent' => 'email=mallory&password=right']);
        $who[] = $at($store, '203.0.113.73', $address, $PYTHON, $wrong + ['sent' => "email=ana&password=guess-$guess"])[0];
    }
    check("$what: a script that looks around, and signs in with a name of its own in between, is stopped after ten as well", array_count_values($who), ['website' => 10, 'plugin' => 4]);
}
// By whatever word a website asks who somebody is, an office is an office, and one name that somebody guesses the password of is one name.
[$address, $wrong, $right] = $SITES['the way back'];
foreach (['dni=WHO', 'expediente=WHO&centro=12', 'customer%5Bcard_no%5D=WHO', 'brugernavn=WHO&lang=da'] as $field) {
    $types = static function (string $who, array $says, string $password) use ($at, $address, $field, $CHROME, &$store): string {
        return $at($store, '203.0.113.76', $address, $CHROME, $says + ['sent' => str_replace('WHO', $who, $field) . "&password=$password"])[0];
    };
    [$store, $who] = [$opened(), []];
    foreach ([$wrong, $right] as $says) {
        foreach (range(1, 27) as $person) {
            $who[] = $types("person-$person", $says, "of-$person");
        }
    }
    check("an office that signs in with $field is let back in by the first right password", array_count_values($who), ['website' => 54]);
    [$store, $who] = [$opened(), []];
    foreach (range(1, 30) as $guess) {
        $who[] = $types('ana', $wrong, "guess-$guess");
    }
    $who[] = $types('ana', $right, 'right');
    check("and whoever guesses the password of one person there is not: $field", array_count_values($who), ['website' => 25, 'plugin' => 6]);
}
// Beside the password there may be something that is no name at all.
[$store, $who] = [$opened(), []];
foreach (range(1, 60) as $try) {
    $at($store, '203.0.113.77', '/news', $CHROME, ['type' => 'text/html', 'text' => '<h1>News</h1>']);
    $at($store, '203.0.113.77', '/timetable', $CHROME, ['type' => 'text/html', 'text' => '<h1>Monday</h1>']);
    $who[] = $at($store, '203.0.113.77', '/login', $CHROME, ['status' => 401, 'sent' => "class=5b&password=theirs-$try"])[0];
}
check('a class that only says which one it is, and where everybody has a password, is not taken for one pupil', array_count_values($who), ['website' => 60]);
// Whoever guesses may do it through the website's own front end. That one asks for data, and never for a page.
$store = $opened();
foreach (['products', 'categories', 'banner'] as $what) {
    $at($store, '203.0.113.74', "/api/$what", ['user-agent' => 'axios/1.7.9']);
}
$who = [];
foreach (range(1, 60) as $guess) {
    $who[] = $at($store, '203.0.113.74', '/api/login', ['user-agent' => 'axios/1.7.9'], ['status' => 401, 'sent' => "email=ana&password=guess-$guess"])[0];
}
check('a front end that somebody guesses through is never locked out', array_count_values($who), ['website' => 60]);
// A school's website knows nobody for a while: everybody in class has the same browser, and is told that they are wrong.
$store = $opened();
$who = [];
foreach (range(1, 60) as $try) {
    $at($store, '203.0.113.75', '/news', $CHROME, ['type' => 'text/html', 'text' => '<h1>News</h1>']);
    $at($store, '203.0.113.75', '/timetable', $CHROME, ['type' => 'text/html', 'text' => '<h1>Monday</h1>']);
    $who[] = $at($store, '203.0.113.75', '/login', $CHROME, ['status' => 401, 'sent' => 'user=pupil-' . $try % 34 . "&password=theirs-$try"])[0];
}
check('a class whose website knows nobody for a while is not locked out', array_count_values($who), ['website' => 60]);

// ---- a browser that another copy holds for more than this one does

$store = $opened();
foreach (range(1, 45) as $page) {
    $at($store, '203.0.113.48', "/list/page-$page-gone", $CHROME, ['status' => 404, 'type' => 'text/html']);
}
$name = substr(hash('sha256', "cantic-decoy-visitor:cd_logins:203.0.113.48\n{$CHROME['user-agent']}\nbrowser"), 0, 16);
$may = [];
foreach ([[], [$name]] as $light) {
    $pack = ['held' => [$name], 'light' => $light];
    $clock += 61;
    $at($store, '198.51.100.9', '/', $CHROME);
    $may[] = $signsIn($store, '203.0.113.48', $CHROME, 'luis', $drawn('luis there'));
}
$pack = [];
check('nobody here knows what was shown to the other copy: a colleague may sign in only where that one holds it for no more', $may, ['plugin', 'website']);

// A copy that locked out a whole office may be gone a minute later. The others only hear that it is held for little.
/** How many sign-ins get through in so many minutes, with one every twenty seconds, for somebody who is held like that. */
$tries = static function (string $from, array $headers, string $kind, int $minutes) use ($opened, $at, $now, &$clock, &$pack, $CHROME, $SITES): array {
    $store = $opened();
    $name = substr(hash('sha256', "cantic-decoy-visitor:cd_logins:$from\n{$headers['user-agent']}$kind"), 0, 16);
    $pack = ['held' => [$name], 'light' => [$name]];
    $clock += 61;
    $at($store, '198.51.100.9', '/', $CHROME);
    [$address, $wrong, $right] = $SITES['the way back'];
    $who = [];
    foreach (range(1, 3 * $minutes) as $person) {
        $who[] = $at($store, $from, $address, $headers, $wrong + ['sent' => "email=person-$person&password=of-$person"])[0];
        $clock += 20;
    }
    [$since, $refused] = [$clock, 0];
    for ($person = 1; $person <= 200 && $at($store, $from, $address, $headers, $right + ['cookies' => ['sid=' . str_repeat('aB3', 9) . "$person; Path=/; HttpOnly"], 'sent' => "email=person-$person&password=of-$person"])[0] !== 'website'; $person++) {
        $clock += 20;
    }
    $pack = [];
    return [array_count_values($who), $clock - $since];
};
[$through, $waited] = $tries('203.0.113.49', $CHROME, "\nbrowser", 6);
check('an office is back in a minute and a half after its login works again at the latest, also where more of them tried in vain meanwhile', [$through['website'], $waited <= 90], [12, true]);
[$through, $waited] = $tries('203.0.113.50', $PYTHON, '', 6);
check('a program has no more tries than it always had', [$through['website'], $waited > 1800], [3, true]);

// ---- what an older version of the plugin wrote down

$store = $opened();
$signsIn($store, '203.0.113.40', $CHROME, 'ana', $drawn('ana'));
$clock += 5;
$name = substr(hash('sha256', "cantic-decoy-visitor:cd_logins:203.0.113.40\n{$CHROME['user-agent']}\nbrowser"), 0, 16);
$store->put("h-$name", ['to' => $clock + 3600, 'since' => $clock, 'began' => $clock, 'light' => false, 'shown' => []], 3600);
$clock += 5;
check('of whom an older version held nobody knows what they showed: whoever is beside them is held as before', $at($store, '203.0.113.40', '/', ['cookie' => 'sid=' . $drawn('ana')] + $CHROME)[0], 'plugin');
$hunts($store, '203.0.113.40', $CHROME);
check('also once it goes on', $at($store, '203.0.113.40', '/', ['cookie' => 'sid=' . $drawn('ana')] + $CHROME)[0], 'plugin');

// ---- what an ordinary person in a browser is not to pay for

$pack = [];
$store = $opened();
// WordPress has browsers fetch what a page links to before anybody presses it. Whoever wrote those links is behind it.
$ahead = ['sec-purpose' => 'prefetch', 'sec-fetch-mode' => 'navigate', 'sec-fetch-dest' => 'document'] + $CHROME;
$hunts($store, '203.0.113.31', $ahead);
$hunts($store, '203.0.113.31', $ahead);
$elsewhere = ['sec-fetch-site' => 'cross-site', 'sec-fetch-mode' => 'navigate', 'sec-fetch-dest' => 'document'] + $CHROME;
check('what a browser fetches ahead is held against nobody who looks at that page, nor when they come back from where they paid', [$at($store, '203.0.113.31', '/', $CHROME)[0], $at($store, '203.0.113.31', '/paid', $elsewhere)[0]], ['website', 'website']);
check('it is kept from the website all the same', $at($store, '203.0.113.32', $CLIMBS[0], $ahead)[0], 'plugin');
// The browser would show it to whoever follows that link. One that failed it does not keep, and asks once more then.
$at($store, '203.0.113.32', $CLIMBS[1], $ahead);
check('it is nothing that a browser would show', [$lately->do, $lately->status, in_array(['Cache-Control', 'no-store'], $lately->headers, true)], [Outcome::ANSWER, 503, true]);
foreach ([['sec-fetch-dest' => 'image', 'sec-fetch-mode' => 'no-cors'] + $CHROME, ['sec-fetch-dest' => 'iframe'] + $CHROME] as $loads) {
    $store = $opened();
    $hunts($store, '203.0.113.34', $loads);
    check('what somebody else put on the page takes no page away that is fetched ahead: ' . $loads['sec-fetch-dest'], $at($store, '203.0.113.34', '/', $ahead)[0], 'website');
}

// Of the people on a page hardly anybody may have a picture.
$store = $opened();
$signsIn($store, '203.0.113.36', $CHROME, 'mia', $drawn('mia'));
$mia = ['cookie' => 'sid=' . $drawn('mia')] + $CHROME;
$shows = ['sec-fetch-dest' => 'image', 'sec-fetch-mode' => 'no-cors'] + $mia;
foreach (range(1, 60) as $person) {
    $at($store, '203.0.113.36', '/api/avatars/' . strtr((string) (1000 + $person), '0123456789', 'abcdefghij'), $shows, ['status' => 404]);
}
check('those that are there are still shown', $at($store, '203.0.113.36', '/api/avatars/ben', $shows)[0], 'website');
foreach (range(1, 60) as $place) {
    $named = strtr((string) (1000 + $place), '0123456789', 'abcdefghij');
    $at($store, '203.0.113.36', "/$named/" . ['old', 'new', 'test'][$place % 3] . "-$named", $shows, ['status' => 404]);
}
check('whoever tries sixty places is caught, though each is said to be a picture', $at($store, '203.0.113.36', '/api/avatars/ben', $shows)[0], 'plugin');

// What somebody did in a browser is held against nobody else's program at that address, and what a program did against all of them.
$store = $opened();
$hunts($store, '203.0.113.37', $CHROME);
check('beside somebody in a browser an app goes on', [$at($store, '203.0.113.37', '/', $CHROME)[0], $at($store, '203.0.113.37', '/api/orders', $APP)[0]], ['plugin', 'website']);
$hunts($store, '203.0.113.37', $PYTHON);
check('beside a program it does not', $at($store, '203.0.113.37', '/api/orders', $APP)[0], 'plugin');

// Many a company still has Edge open its own pages with Internet Explorer.
$store = $opened();
$EXPLORER = ['user-agent' => 'Mozilla/5.0 (Windows NT 10.0; WOW64; Trident/7.0; rv:11.0) like Gecko', 'accept-language' => 'en'];
$at($store, '203.0.113.38', $CLIMBS[0], $EXPLORER);
$at($store, '203.0.113.38', $CLIMBS[1], $EXPLORER);
$ofTwo = $at($store, '203.0.113.38', '/', $EXPLORER)[0];
$at($store, '203.0.113.38', $CLIMBS[2], $EXPLORER);
$ofThree = $at($store, '203.0.113.38', '/', $EXPLORER)[0];
$clock += 3601;
check('it is a person\'s: three are a lock, and that is over after an hour', [$ofTwo, $ofThree, $at($store, '203.0.113.38', '/', $EXPLORER)[0]], ['website', 'plugin', 'website']);

// Nobody gets past that they are held by what they put behind an address.
$store = $opened();
$signsIn($store, '203.0.113.33', $CHROME, 'luis', $drawn('luis there'));
$luis = ['cookie' => 'sid=' . $drawn('luis there')] + $CHROME;
$hunts($store, '203.0.113.33', $luis);
$gets = [];
foreach (['/account', '/account/logout', '/wp-admin/admin-ajax.php/logout', '/logout', '/wp-login.php?action=logout', '/api/auth/session?key=aaaaaaaaaa', '/login/verify?code=aaaaaaaaaa'] as $address) {
    $gets[] = $at($store, '203.0.113.33', $address, $luis)[0];
    $gets[] = $at($store, '203.0.113.33', $address, $luis, ['sent' => '{"to":"somebody"}'])[0];
}
check('whoever is held gets nowhere with a word behind an address', array_unique($gets), ['plugin']);

// An address on the service's list may be one where people sign in all the same.
$pack = ['traps' => ['/api/login']];
$store = $opened();
$guesses = [];
foreach (range(1, 14) as $guess) {
    $guesses[] = $signsIn($store, '203.0.113.35', $PYTHON, "customer$guess", '', ['status' => 401, 'cookies' => []]);
}
check('wrong passwords are counted there as anywhere', [$guesses[0], end($guesses)], ['website', 'plugin']);
$pack = [];

// ---- one hand with the logins of several people (Hands.php)

/** Anna, Ben and Cleo have letters of their own, by the thousands in their numbers, and nobody is given somebody else's. */
$reads = static function (Store $store, string $from, array $shows, string $who, array $numbers, array $says = [], array $more = []) use ($at): array {
    return array_map(static function (int $number) use ($at, $store, $from, $shows, $who, $says, $more): string {
        $isTheirs = intdiv($number, 1000) === ['anna' => 1, 'ben' => 2, 'cleo' => 3][$who];
        return $at($store, $from, "/api/letters/$number", $shows, ($isTheirs ? ['status' => 200] : []) + $says + ['status' => 403], $more)[0];
    }, $numbers);
};
$cookieOf = static function (string $who) use ($drawn): array {
    return ['cookie' => 'sid=' . $drawn($who)];
};
$tokenOf = static function (string $who) use ($drawn): array {
    return ['authorization' => 'Bearer ' . $drawn($who)];
};
$inToken = static function (string $who) use ($drawn): array {
    return ['type' => 'application/json', 'text' => json_encode(['token' => $drawn($who)]), 'cookies' => []];
};
$signs = static function () use (&$told): array {
    return array_values(array_filter(array_column($told, 'tripped')));
};
$from = 0;
/** Somewhere else each time. */
$anywhere = static function () use (&$from): string {
    $from++;
    return '198.18.' . intdiv($from, 250) . '.' . (1 + $from % 250);
};
// What counts and what does not is played in both languages (vectors.mjs), and told one by one in plugin/test/hands.test.ts. This is what becomes of it, and what is written down.
[$asTheyAre, $withALock] = array_map(static function (array $other): Rules {
    return Rules::read((string) json_encode($other + json_decode((string) file_get_contents(dirname(__DIR__, 2) . '/cantic-maze/rules.json'), true), JSON_UNESCAPED_SLASHES));
}, [[], ['noted' => []]]);
/** Ben reads a letter of his own, and then asks for so many of Anna's. */
$bensWay = [2001, 1001, 1002, 1003];
$isAccounts = static function (array $one): bool {
    return in_array($one['tripped'][0] ?? '', ['accounts', 'harvest'], true);
};
foreach (['a cookie' => [$cookieOf, 403], 'a token' => [$tokenOf, 404], 'a cookie, on a website that says of everything that nobody is signed in' => [$cookieOf, 401]] as $by => [$shownBy, $no]) {
    foreach ([[], ['accounts']] as $takes) {
        foreach (['only noted' => $asTheyAre, 'locked out for' => $withALock] as $what => $rules) {
            Rules::goBy($rules);
            [$pack, $isNoted, $about] = [['takes' => $takes], $rules === $asTheyAre, "$what, with $by"];
            [$store, $told, $there, $lines] = [$opened(), [], $anywhere(), []];
            $because = ['because' => new Because(new Memory($now), $now, static function (string $line) use (&$lines): void {
                $lines[] = $line;
            }, '', '')];
            foreach (['anna', 'ben'] as $who) {
                $signsIn($store, $there, $PYTHON, $who, $drawn($who), $shownBy === $tokenOf ? $inToken($who) : []);
            }
            $signsIn($store, $anywhere(), $CHROME, 'ben', $drawn('ben at home'));
            $goesOn = static function () use ($reads, $store, $there, $shownBy, $PYTHON, $bensWay, $no, $because): array {
                return array_merge($reads($store, $there, $shownBy('anna') + $PYTHON, 'anna', [1001, 1002, 1003], [], $because), $reads($store, $there, $shownBy('ben') + $PYTHON, 'ben', $bensWay, ['status' => $no], $because));
            };
            check("Anna's letters are asked for, and then with Ben's login: $about", $goesOn(), array_fill(0, 7, 'website'));
            $no === 401 && check('that counts once the website says who Ben is after all', $at($store, $there, '/api/me', $shownBy('ben') + $PYTHON, [], $because)[0], 'website');
            check("the website's log says so where that is all there is, and whether anything happened: $about", $lines, ["Cantic Maze " . ($isNoted ? 'noticed' : 'locked out') . " $there (python-requests/2.32)" . ($isNoted ? '' : ' for an hour') . ", because it tried to reach one person's things with another person's login." . ($isNoted ? ' It locks out nobody for that alone, so nothing happened.' : '')]);
            check("the service is told of it once, in a word that it knows, and of whom only where they are out: $about", array_map(static function (array $one): array {
                return [$one['tripped'], $one['held'], $one['watch'], $one['visitor'] === '', $one['address'] === ''];
            }, array_values(array_filter($told, $isAccounts))), [[[$takes === [] ? 'harvest' : 'accounts'], !$isNoted, $isNoted, $isNoted, true]]);
            check("tools are out with both, wherever they are shown, or nobody is: $about", array_map(static function (array $headers) use ($at, $store, $anywhere): string {
                return $at($store, $anywhere(), '/account', $headers)[0];
            }, [$shownBy('anna') + $PYTHON, $shownBy('ben') + $PYTHON, $shownBy('anna') + ['user-agent' => 'curl/8.7'], $shownBy('anna') + $CHROME, $shownBy('ben') + $APP, $cookieOf('ben at home') + $CHROME]), array_merge(array_fill(0, 3, $isNoted ? 'website' : 'plugin'), array_fill(0, 3, 'website')));
            $itsOwner = (new Maze($store, ['key' => 'cd_logins'], $now))->caught();
            check("and the owner on their own page: $about", [count($itsOwner), $itsOwner[0]['signs'], isset($itsOwner[0]['noted'])], [1, ['accounts'], $isNoted]);
            check('nobody finds in what is kept who that was, or what they read', [stripos($written($store), 'anna'), strpos(json_encode(array_intersect_key($store->kept, array_flip(preg_grep('/^l-/', array_keys($store->kept)))), JSON_UNESCAPED_SLASHES), 'letters')], [false, false]);
            $told = [];
            $isNoted && $goesOn() && $no === 401 && $at($store, $there, '/api/me', $shownBy('ben') + $PYTHON);
            check("whoever goes on like that is no more news within the hour: $about", array_filter($told, $isAccounts), []);
            $clock += 3601;
            check("after an hour everybody is in: $about", $at($store, $there, '/account', $shownBy('ben') + $PYTHON)[0], 'website');
            $goesOn();
            $no === 401 && $at($store, $there, '/api/me', $shownBy('ben') + $PYTHON);
            check("and it is news again: $about", count(array_filter($told, $isAccounts)), 1);
        }
    }
}
$pack = [];

// From here on there is a lock on it: whatever is nothing then is nothing at all.
[$store, $told, $there] = [$opened(), [], $anywhere()];
foreach (['anna', 'ben', 'cleo'] as $who) {
    $signsIn($store, $there, $PYTHON, $who, $drawn($who));
}
foreach ([1001, 2001, 3001, 1002, 2002, 3002, 1003, 2003, 3003] as $number) {
    foreach (['anna', 'ben', 'cleo'] as $who) {
        $reads($store, $there, $cookieOf($who) + $PYTHON, $who, [$number]);
    }
}
check('somebody looks for parcels with one login after the other', [$at($store, $there, '/account', $cookieOf('anna') + $PYTHON)[0], array_filter($told, $isAccounts)], ['website', []]);

// A website's own pages may be made in Python: it asks for each of its customers, and is known for that.
[$store, $told, $there] = [$opened(), [], $anywhere()];
foreach (['cleo', 'dora', 'eva'] as $who) {
    $signsIn($store, $there, $PYTHON, $who, $drawn("$who there"));
    foreach (['/account', '/api/orders', '/api/me'] as $address) {
        $at($store, $there, $address, $cookieOf("$who there") + $PYTHON);
    }
}
$clock += 3 * 86400;
foreach (['anna' => [1001, 1002, 1003, 1004], 'ben' => [2001, 1001, 1002, 1003, 1004]] as $who => $numbers) {
    $signsIn($store, $there, $PYTHON, $who, $drawn($who));
    $reads($store, $there, $cookieOf($who) + $PYTHON, $who, $numbers);
}
check('a front end in Python asks for its customers', [$at($store, $there, '/account', $cookieOf('ben') + $PYTHON)[0], array_filter($told, $isAccounts), preg_grep('/^l-hand-/', array_keys($store->kept))], ['website', [], []]);

// Whoever is nobody of the kind.
foreach (['an app' => $APP, 'a browser' => $CHROME, 'a server' => ['user-agent' => 'node'], 'a front end' => ['user-agent' => 'axios/1.7']] as $what => $headers) {
    [$store, $there] = [$opened(), $anywhere()];
    $got = [];
    foreach (['anna', 'ben'] as $who) {
        $signsIn($store, $there, $headers, $who, $drawn($who));
        $reads($store, $there, $cookieOf($who) + $headers, $who, [2001, 1001, 1002, 1003, 1004]);
        $got[] = $at($store, $there, '/account', $cookieOf($who) + $headers)[0];
    }
    check("two people behind $what go on, and nothing is written down of it", [$got, preg_grep('/^l-(?:hand|whose|own)-/', array_keys($store->kept))], [['website', 'website'], []]);
}
[$store, $there] = [$opened(), $anywhere()];
foreach (['anna', 'ben'] as $who) {
    $signsIn($store, $anywhere(), $CHROME, $who, $drawn($who));
    $reads($store, $there, $cookieOf($who) + $PYTHON, $who, [2001, 1001, 1002, 1003, 1004]);
}
check('of a login that a browser was given nobody knows whose it is', [$at($store, $there, '/account', $cookieOf('ben') + $PYTHON)[0], preg_grep('/^l-(?:hand|whose|own)-/', array_keys($store->kept))], ['website', []]);
[$store, $there] = [$opened(), $anywhere()];
$got = [];
foreach (range(1001, 1006) as $number) {
    // They sign in for everything that they do, take the letter away, and ask whether it is gone.
    foreach (['once' => 200, 'twice' => 404] as $time => $status) {
        $at($store, $there, '/api/login', $PYTHON, ['sent' => json_encode(['email' => $time === 'once' ? 'anna@mail.net' : ' Anna@Mail.net', 'password' => 'x']), 'cookies' => ['sid=' . $drawn("anna $number $time") . '; HttpOnly']]);
        $got[] = $at($store, $there, "/api/letters/$number", $cookieOf("anna $number $time") + $PYTHON, ['status' => $status])[0];
    }
}
check('whoever signs in twice is one person', array_unique($got), ['website']);
[$store, $there] = [$opened(), $anywhere()];
foreach (['anna', 'ben'] as $who) {
    $signsIn($store, $there, $PYTHON, $who, $drawn($who));
}
$page = array_map(static function (string $part): string {
    return "/api/teams/3f2b8c1e-5d47-4a90-9c36-7e1f0b2d8a54$part";
}, ['', '/members', '/files', '/bills', '/history', '/letters/1001', '/letters/1002']);
foreach ([['anna', 200], ['ben', 403]] as [$who, $status]) {
    foreach ($page as $address) {
        $at($store, $there, $address, $cookieOf($who) + $PYTHON, ['status' => $status]);
    }
}
check('the link of one team is one thing, whatever stands on its page', $at($store, $there, '/account', $cookieOf('ben') + $PYTHON)[0], 'website');
foreach (['anna' => [2001], 'ben' => [2001, 1001, 1002]] as $who => $numbers) {
    $who === 'anna' && $reads($store, $there, $cookieOf('anna') + $PYTHON, 'anna', [1001, 1002]);
    $clock += $who === 'anna' ? 601 : 0;
    $who === 'ben' && $reads($store, $there, $cookieOf('ben') + $PYTHON, 'ben', $numbers);
}
$reads($store, $there, $cookieOf('anna') + $PYTHON, 'anna', [1003]);
$reads($store, $there, $cookieOf('ben') + $PYTHON, 'ben', [1003]);
check('what somebody had more than ten minutes before says nothing', $at($store, $there, '/account', $cookieOf('ben') + $PYTHON)[0], 'website');
foreach (['goes on' => 'plugin', 'is let go by the owner in between' => 'website'] as $what => $by) {
    [$store, $there] = [$opened(), $anywhere()];
    foreach (['anna' => [1001, 1002, 1003], 'ben' => [2001, 1001, 1002]] as $who => $numbers) {
        $signsIn($store, $there, $PYTHON, $who, $drawn($who));
        $reads($store, $there, $cookieOf($who) + $PYTHON, $who, $numbers);
    }
    $by === 'website' && (new Maze($store, ['key' => 'cd_logins'], $now))->forgetCounts();
    $reads($store, $there, $cookieOf('ben') + $PYTHON, 'ben', [1003]);
    check("whoever $what", $at($store, $there, '/account', $cookieOf('ben') + $PYTHON)[0], $by);
}

// Where the website only watches it is told of, and nobody is held, whatever the rules say.
foreach ([$asTheyAre, $withALock] as $rules) {
    Rules::goBy($rules);
    [$store, $told, $there, $watches] = [$opened(), [], $anywhere(), ['hunt' => 'watch']];
    foreach (['anna' => [1001, 1002, 1003], 'ben' => $bensWay] as $who => $numbers) {
        $signsIn($store, $there, $PYTHON, $who, $drawn($who), [], $watches);
        $reads($store, $there, $cookieOf($who) + $PYTHON, $who, $numbers, [], $watches);
    }
    check('a website that only watches is told once', [$signs(), $at($store, $there, '/account', $cookieOf('ben') + $PYTHON, [], $watches)[0]], [[['harvest']], 'website']);
}

// WordPress says itself whose a login is, whatever that was handed out to, and nothing is written of who it was.
$store = $opened();
$there = $anywhere();
$as = static function (string $who) use ($since, $clock): array {
    return $since($clock) + ['signedInAs' => static function () use ($who): string {
        return ['anna' => '12', 'ben' => '7', 'cleo' => ''][$who];
    }];
};
foreach (['anna' => [1001, 1002, 1003], 'cleo' => [3001, 1001, 1002, 1003], 'ben' => $bensWay] as $who => $numbers) {
    $reads($store, $there, ['cookie' => $inWordPress($who)['cookie']] + $PYTHON, $who, $numbers, [], $as($who));
    $got = $at($store, $there, '/account', ['cookie' => $inWordPress($who)['cookie']] + $PYTHON, [], $as($who))[0];
    check("in a WordPress, asked with a login of $who", $got, $who === 'ben' ? 'plugin' : 'website');
}
check('their owners are not held for it there', $at($store, $anywhere(), '/account', $inWordPress('ben'), [], $as('ben'))[0], 'website');

// Many a website signs somebody in with that they made an account.
foreach (['a cookie' => $cookieOf, 'a token' => $tokenOf] as $by => $shownBy) {
    [$store, $there] = [$opened(), $anywhere()];
    foreach (['anna', 'ben'] as $who) {
        $at($store, $there, '/api/register', $PYTHON, ($shownBy === $tokenOf ? $inToken($who) : ['cookies' => ['sid=' . $drawn($who) . '; HttpOnly']]) + ['status' => 201, 'sent' => json_encode(['email' => "$who@mail.net", 'password' => 'x'])]);
        $reads($store, $there, $shownBy($who) + $PYTHON, $who, $who === 'anna' ? [1001, 1002, 1003] : $bensWay);
    }
    check("two accounts that were made just now are in one hand as well, by $by", [$at($store, $there, '/account', $shownBy('anna') + $PYTHON)[0], $at($store, $anywhere(), '/account', $shownBy('ben') + $PYTHON)[0], $at($store, $anywhere(), '/account', $shownBy('ben') + $CHROME)[0]], ['plugin', 'plugin', 'website']);
}
// A script of the shop's own puts one person after the other on its list, and tidies up. Its own cookie is another one with every answer.
[$store, $there] = [$opened(), $anywhere()];
$signsIn($store, $there, $PYTHON, 'admin', $drawn('admin 0'));
$got = [];
foreach (range(1, 12) as $turn) {
    $renewed = ['cookies' => ['sid=' . $drawn("admin $turn") . '; HttpOnly']];
    $at($store, $there, '/api/users', $cookieOf('admin ' . ($turn - 1)) + $PYTHON, ['sent' => json_encode(['email' => "new$turn@mail.net", 'password' => 'x']), 'status' => 201] + $renewed);
    $at($store, $there, '/api/letters/' . (1000 + $turn), $cookieOf("admin $turn") + $PYTHON);
    $got[] = $at($store, $there, '/api/letters/' . (999 + $turn), $cookieOf("admin $turn") + $PYTHON, ['status' => 404])[0];
}
check('whoever puts others on a list is the same one after it', array_unique($got), ['website']);
Rules::goBy($asTheyAre);

// ---- logins that the website never made (Tokens.php). What counts and what does not is played in both languages (vectors.mjs). This is what is written down of it, and where.

$in64 = static function (array $what): string {
    return rtrim(strtr(base64_encode((string) json_encode($what)), '+/', '-_'), '=');
};
$written64 = static function (string $who, array $more = [], ?string $sign = null, array $head = []) use ($in64, $drawn): string {
    return $in64($head + ['alg' => 'RS256', 'typ' => 'JWT', 'kid' => 'the-key-of-the-shop']) . '.' . $in64(['sub' => $who, 'email' => "$who@mail.net", 'iat' => 1810000000] + $more) . '.' . ($sign ?? $drawn("signed for $who " . json_encode($more)));
};
$handsOver = static function (string $token, string $as = 'token'): array {
    return $as === 'cookie' ? ['cookies' => ["session=$token; Path=/; HttpOnly"]] : ['type' => 'application/json', 'text' => json_encode(['token' => $token]), 'cookies' => []];
};
$shows64 = static function (string $token, string $as = 'token'): array {
    return $as === 'cookie' ? ['cookie' => "lang=en; session=$token"] : ['authorization' => "Bearer $token"];
};
$withTokens = static function (string $as = 'token') use ($opened, $signsIn, $CHROME, $written64, $handsOver): Memory {
    $store = $opened();
    foreach (['ben', 'cleo', 'dora'] as $number => $who) {
        $signsIn($store, "198.51.101.$number", $CHROME, $who, '', $handsOver($written64($who), $as));
    }
    return $store;
};
$signatureOf = static function (string $token): string {
    return explode('.', $token)[2];
};
foreach (['token', 'cookie'] as $as) {
    foreach (['other words' => ['eve', ['sub' => 'ben']], 'no signature' => ['eve', ['sub' => 'ben'], '', ['alg' => 'none']]] as $what => $made) {
        [$store, $told, $there] = [$withTokens($as), [], $anywhere()];
        $own = $written64('eve');
        $made[1] = ['sub' => 'ben'];
        $forged = $written64('ben', [], $made[2] ?? $signatureOf($own), $made[3] ?? []);
        $signsIn($store, $there, $PYTHON, 'eve', '', $handsOver($own, $as));
        $got = [];
        foreach ([$own, $forged, $own] as $token) {
            $got[] = $at($store, $there, '/api/me', $shows64($token, $as) + $PYTHON)[0];
        }
        check("a login with $what, in a $as, is caught at the first", $got, ['website', 'plugin', 'plugin']);
        check('its owner is told of it, in a word that an older service knows', $signs(), [['exploit'], ['exploit']] === $signs() ? $signs() : [['exploit']]);
        check('the one that it was made of is out of tools, and stays in the browser', [$at($store, $anywhere(), '/api/me', $shows64($own, $as) + ['user-agent' => 'curl/8.7'])[0], $at($store, $anywhere(), '/account', $shows64($own, $as) + $CHROME)[0]], ['plugin', 'website']);
        $kept = $written($store);
        check('nobody finds in what is kept who that was, or any part of a token', array_filter(['eve', 'ben', 'mail.net', $own, $forged, $signatureOf($own), explode('.', $own)[1]], static function (string $secret) use ($kept): bool {
            return strpos($kept, $secret) !== false;
        }), []);
    }
}

// Ordinary people cost next to nothing.
$store = $withTokens('cookie');
$signsIn($store, '203.0.113.5', $CHROME, 'ana', '', $handsOver($written64('ana'), 'cookie'));
$before = $store->writes;
for ($visit = 0; $visit < 40; $visit++) {
    $clock++;
    $at($store, '203.0.113.5', ['/', '/pricing', '/about'][$visit % 3], $shows64($written64('ana'), 'cookie') + $CHROME, ['type' => 'text/html']);
}
check('nothing is written while somebody looks around who has a token', $store->writes, $before);
for ($visit = 0; $visit < 200; $visit++) {
    $clock++;
    $at($store, '203.0.113.5', '/account', $shows64($written64('ana', ['iat' => $clock - 1]), 'cookie') + $CHROME, ['type' => 'text/html'] + $handsOver($written64('ana', ['iat' => $clock]), 'cookie'));
}
// How many exactly depends on what the tokens happen to look like: 29 to 41 of 200.
check('and hardly anything where they are given another one with every page', $store->writes - $before < 60, true);
$store = $withTokens();
for ($visit = 0; $visit < 3000; $visit++) {
    $signsIn($store, '198.51.' . (102 + intdiv($visit, 250)) . '.' . ($visit % 250), $CHROME, "p$visit", '', $handsOver($written64("p$visit")));
}
check('three thousand of them are in so many files', count(preg_grep('/^sig-/', array_keys($store->kept))) <= 256, true);
check('of which none is large', max(array_map(static function (array $entry): int {
    return strlen((string) json_encode($entry));
}, array_intersect_key($store->kept, array_flip(preg_grep('/^sig-/', array_keys($store->kept)))))) < 6000, true);

// Somebody signs in every third day, and a guest gets one that nobody signed every day. What stands for a signature goes in time, and a changed one is told from the website's own all along.
$store = $opened();
[$oldest, $got] = [0, []];
for ($day = 0; $day < 90; $day++) {
    $clock += 86400;
    $at($store, $anywhere(), '/', $CHROME, $handsOver($written64("guest $day", [], '', ['alg' => 'none']), 'cookie'));
    if ($day % 3 === 0) {
        $own = $written64("d$day");
        $signsIn($store, $anywhere(), $CHROME, "d$day", '', $handsOver($own, 'cookie'));
    }
    $got[] = $day < 6 ? 'too early' : $at($store, $anywhere(), '/account', $shows64($written64('ben', [], $signatureOf($own)), 'cookie') + $CHROME)[0];
    foreach (preg_grep('/^(?:sig-|signatures)/', array_keys($store->kept)) as $name) {
        foreach ($store->get($name) ?? [] as $one) {
            $oldest = max($oldest, $clock - (is_array($one) ? $one[4] : $one));
        }
    }
}
check('a changed one never reaches the website, however few sign in', array_count_values($got), ['too early' => 6, 'plugin' => 84]);
check('and nothing that stands for a signature is older than four weeks', $oldest >= 13 * 86400 && $oldest < 28 * 86400, true);
check('that guests get one which nobody signed is known by nothing but when that was', array_keys($store->get('tokens') ?? []), ['unsigned']);

// In a WordPress nothing is known of what it hands out, but for what a tool is given something with.
$store = new Memory($now);
$there = $anywhere();
$at($store, '198.51.100.9', '/api/orders', $CHROME, ['status' => 401], $since(null));
$own = $written64('eve');
$got = [];
foreach ([$own, $written64('ben', [], $signatureOf($own)), $own] as $token) {
    $got[] = $at($store, $there, '/api/orders', $shows64($token) + $PYTHON, [], $since(null))[0];
}
check('in a WordPress, one that another plugin takes', $got, ['website', 'plugin', 'plugin']);

// Its owner tests it, from an address that they named: with a token that they changed, and with two accounts.
[$store, $told, $there] = [$withTokens(), [], $anywhere()];
$isTheirs = ['scanners' => [$there]];
$got = [];
foreach ([$own, $written64('ben', [], $signatureOf($own)), $own] as $token) {
    $got[] = $at($store, $there, '/api/me', $shows64($token) + $PYTHON, [], $isTheirs)[0];
}
foreach (['anna', 'ben'] as $who) {
    $signsIn($store, $there, $PYTHON, $who, $drawn($who), [], $isTheirs);
    $got = array_merge($got, $reads($store, $there, $cookieOf($who) + $PYTHON, $who, [1001, 1002, 1003, 1004], [], $isTheirs));
}
check('whoever tests their own website from an address that they named is left alone', [array_unique($got), $signs()], [['website'], []]);

// A website that only watches.
[$store, $told, $there] = [$withTokens(), [], $anywhere()];
$signsIn($store, $there, $PYTHON, 'eve', '', $handsOver($own), $watches);
$got = [];
foreach ([$own, $written64('ben', [], $signatureOf($own)), $own] as $token) {
    $got[] = $at($store, $there, '/api/me', $shows64($token) + $PYTHON, [], $watches)[0];
}
check('a website that only watches keeps nobody out for it, and is told', [$got, $signs()], [['website', 'website', 'website'], [['exploit']]]);
$clock = 0;
