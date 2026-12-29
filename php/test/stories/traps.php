<?php
// What a website's owner knows better than we do: addresses that nobody has any business at (tripwires), and what their own code says of a visitor (isAttacker).

namespace Cantic\Maze;

$clock = 1800000000;
$start = static function (array $more = []) use ($now, $service): Maze {
    $maze = new Maze(new Memory($now), $more + ['key' => 'cd_traps', 'connected' => true, 'send' => $service, 'freshRules' => false, 'hunt' => true], $now);
    $maze->refresh();
    return $maze;
};
$curl = ['user-agent' => 'curl/8.7', 'cookie' => 'session=ana'];
$chrome = ['user-agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'accept' => 'text/html', 'cookie' => 'session=ana'];
$goes = $chrome + ['sec-fetch-site' => 'same-origin', 'sec-fetch-mode' => 'navigate', 'sec-fetch-dest' => 'document', 'sec-fetch-user' => '?1'];
$another = $chrome + ['sec-fetch-site' => 'cross-site', 'sec-fetch-mode' => 'no-cors', 'sec-fetch-dest' => 'image'];
// "website" where the request goes on to the website as it came, and "stranger" where whoever sent it is shown what a stranger gets.
$asks = static function (Maze $maze, string $target, array $headers, string $address = '203.0.113.9') use (&$clock): string {
    $clock++;
    return $maze->handle(new Request('GET', $target, $headers + ['host' => 'shop.example.com'], $address)) === null ? 'website' : 'stranger';
};

$maze = $start(['tripwires' => ['/old-admin/', ' /export.csv ']]);
check('a program is itself until it goes to a trap', $asks($maze, '/account', $curl), 'website');
check('from that very request on it is a stranger', [$asks($maze, '/old-admin/users?page=2', $curl), $asks($maze, '/account', $curl)], ['stranger', 'stranger']);
check('and nobody else is', $asks($maze, '/account', $curl, '203.0.113.10'), 'website');
$clock += 23 * 3600;
check('for a day', $asks($maze, '/account', $curl), 'stranger');

$isCaught = static function (string $address) use ($start, $asks, $curl): bool {
    $maze = $start(['tripwires' => ['/old-admin/', '/export.csv', '/', '//', ' ///', 'no address', '/caf%C3%A9', '']]);
    $asks($maze, $address, $curl);
    return $asks($maze, '/account', $curl) === 'stranger';
};
foreach (['/old-admin', '/old-admin/', '/old-admin/a/b', '/old%2Dadmin/a', '/export.csv', '/export.csv/', '/export.csv?all=1', '/café'] as $trap) {
    check("$trap is one of these traps", $isCaught($trap), true);
}
foreach (['/', '/old-administration', '/old-admin.html', '/export.csv.bak', '/export.csv/old', '/export', '/about/old-admin/', '/pricing'] as $other) {
    check("$other is none", $isCaught($other), false);
}

$maze = $start(['tripwires' => ['/app/', '/old', '/older']]);
$stays = true;
for ($nth = 0; $nth < 40; $nth++) {
    // By a link of the website's own, by one in a message or on another website, by typing it, or with something odd behind it.
    $asks($maze, "/app/page-$nth" . ($nth % 5 === 4 ? "?q=$nth%27+or+1=1--" : ''), ['sec-fetch-site' => ['same-origin', 'none', 'cross-site'][$nth % 3]] + $goes);
    $stays = $stays && $asks($maze, '/account', $goes) === 'website';
}
check('one trap that its owner got wrong shuts out nobody in a browser, however often they go there', $stays, true);
$asks($maze, '/old', $goes);
check('nor do two', $asks($maze, '/account', $goes), 'website');
$asks($maze, '/older', $goes);
check('three different ones within ten minutes are no mistake', $asks($maze, '/account', $goes), 'stranger');

$maze = $start(['tripwires' => ['/a', '/b', '/c', '/d'], 'isAttacker' => static function () use (&$calledOut): bool {
    return $calledOut;
}]);
$calledOut = true;
foreach (['/a', '/b', '/c', '/d'] as $trap) {
    $asks($maze, $trap, $another);
}
$calledOut = false;
check('what another website had their browser ask for is held against nobody', $asks($maze, '/account', $goes), 'website');
check('nor against what the website\'s own pages have that browser load after that', $asks($maze, '/photo', ['sec-fetch-site' => 'same-origin'] + $another), 'website');
foreach (['a picture' => $another, 'a link' => ['sec-fetch-site' => 'cross-site'] + $goes] as $what => $theirs) {
    $traps = $start(['tripwires' => ['/a', '/b', '/c', '/d']]);
    foreach (['/a', '/b', '/c', '/d'] as $trap) {
        $asks($traps, $trap, $theirs);
    }
    check("$what on another website that leads to every trap there is costs nobody anything", [$asks($traps, '/account', $goes), $asks($traps, '/photo', ['sec-fetch-site' => 'same-origin'] + $another), $asks($traps, '/paid', ['sec-fetch-site' => 'cross-site'] + $goes)], ['website', 'website', 'website']);
}
$traps = $start(['tripwires' => ['/a']]);
$says = ['user-agent' => 'curl/8.7.1', 'sec-fetch-site' => 'cross-site', 'referer' => 'https://elsewhere.example/', 'cookie' => 'session=ana'];
$asks($traps, '/a', array_diff_key($says, ['cookie' => '']), '203.0.113.31');
check('no program is believed that says another website had it ask', $asks($traps, '/account', $says, '203.0.113.31'), 'stranger');
$calledOut = true;
check('the website\'s own code is believed at once, of a browser too', $asks($maze, '/account?tab=2', $goes), 'stranger');
$calledOut = false;
check('and from then on', $asks($maze, '/account', $goes), 'stranger');
check('of nobody else', $asks($maze, '/account', $goes, '203.0.113.11'), 'website');

foreach (['a picture' => $another, 'a link' => ['sec-fetch-site' => 'cross-site'] + $goes, 'a page of its own' => $goes] as $what => $theirs) {
    [$asked, $told] = [0, []];
    $listens = static function (string $method, string $address, array $headers, ?string $body) use ($service, &$told) {
        if (substr($address, -8) === '/v1/maze') {
            $told[] = json_decode((string) $body, true);
        }
        $answer = $service(...func_get_args());
        if (substr($address, -8) === '/v1/pack') {
            $answer['body'] = json_encode(['takes' => ['certain']] + json_decode($answer['body'], true));
        }
        return $answer;
    };
    $maze = $start(['send' => $listens, 'isAttacker' => static function () use (&$asked, &$isThere) {
        $asked++;
        return $isThere ? 'always' : false;
    }]);
    $isThere = true;
    check("the website's own code can be sure of somebody, whatever had their browser ask for that: $what", $asks($maze, '/nobody-knows-this', $theirs), 'stranger');
    check('and is asked once', $asked, 1);
    $isThere = false;
    check('it is that browser from then on, wherever it says that it comes from', [$asks($maze, '/account', $goes), $asks($maze, '/paid', ['sec-fetch-site' => 'cross-site'] + $goes), $asks($maze, '/photo', $another)], ['stranger', 'stranger', 'stranger']);
    check('and nobody else', [$asks($maze, '/account', ['user-agent' => 'Mozilla/5.0 (Macintosh) Firefox/146.0'] + $goes), $asks($maze, '/account', $goes, '203.0.113.12')], ['website', 'website']);
    $maze->finish(false);
    check('the service is told of it, by the name of that browser, and that it is sure where it could not tell', [$told[0]['tripped'] ?? null, ($told[0]['visitor'] ?? '') !== '', $told[0]['certain'] ?? null], [['called-out'], true, $what === 'a page of its own' ? null : true]);
}

$asked = 0;
$maze = $start(['isAttacker' => static function () use (&$asked): bool {
    return ++$asked > 1;
}]);
$asks($maze, '/account', $goes);
$asks($maze, '/account', $goes);
$asks($maze, '/account', $goes);
check('it is not asked about whoever is shut out already', $asked, 2);

$works = ['ownersSecret' => 'only this website knows', 'ownersWorkAt' => ['/wp-admin/']];
$maze = $start($works + ['tripwires' => ['/old-admin/', '/old', '/older'], 'isAttacker' => static function (): bool {
    return true;
}]);
$owner = ['cookie' => 'session=ana; cantic_owner=' . $maze->ownersMark()] + $goes;
check('whoever works on the website goes to their own traps as they like', array_map(static function (string $trap) use ($asks, $maze, $owner): string {
    return $asks($maze, $trap, $owner);
}, ['/old-admin/', '/old', '/older', '/account']), array_fill(0, 4, 'website'));

$warned = [];
$maze = $start(['isAttacker' => static function (): bool {
    throw new \RuntimeException('no such table');
}, 'warn' => static function (string $said) use (&$warned): void {
    $warned[] = $said;
}]);
check('code that breaks off catches nobody', [$asks($maze, '/account', $goes), $asks($maze, '/pricing', $goes)], ['website', 'website']);
check('and its owner is told once', $warned, ['Cantic Maze: your isAttacker function gave no answer (no such table). Nobody is caught by it as long as that is so.']);
$maze = $start(['isAttacker' => static function () {
    return 'yes';
}]);
check('nor does anything else than true', $asks($maze, '/account', $goes), 'website');

$maze = $start(['tripwires' => ['/old-admin/'], 'never' => ['/old-admin/open'], 'scanners' => ['198.51.100.77'], 'isAttacker' => static function (): bool {
    return false;
}]);
$asks($maze, '/old-admin/', $curl, '198.51.100.77');
check('the owner\'s own scanner goes where it likes', $asks($maze, '/account', $curl, '198.51.100.77'), 'website');
$asks($maze, '/old-admin/open', $curl, '198.51.100.78');
check('and what the owner had left alone is no trap', $asks($maze, '/account', $curl, '198.51.100.78'), 'website');

$maze = $start(['tripwires' => ['/old-admin/'], 'hunt' => 'watch']);
$asks($maze, '/old-admin/', $curl);
check('while its owner only watches nobody is held', $asks($maze, '/account', $curl), 'website');
