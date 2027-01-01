<?php
// Whose request it is where the plugin guards by itself and its owner said how many servers stand in front (Count.php). Where that is one too few, all visitors would be that one server, and
// whoever tries something would have everybody locked out. How people come is compared with the JavaScript plugin in run.php. This is what becomes of them.

namespace Cantic\Maze;

$clock = 1810000000;
$python = ['user-agent' => 'python-requests/2.32', 'host' => 'shop.example.com', 'cookie' => 'session=mallory'];
$chrome = ['user-agent' => 'Mozilla/5.0 (Macintosh) Chrome/143', 'sec-fetch-site' => 'none', 'sec-fetch-mode' => 'navigate', 'sec-fetch-dest' => 'document', 'accept-language' => 'en', 'host' => 'shop.example.com', 'cookie' => 'session=ana'];
$tricks = ['/api/orders?id=1%27+OR+%271%27%3D%271', '/?page=../../../../etc/passwd', '/?q=%3Cscript%3Ealert(1)%3C/script%3E', '/?x=;cat+/etc/passwd'];
[$hunter, $ana, $ben] = ['203.0.113.9', '198.51.100.41', '198.51.100.77'];
/** What the web server hands PHP of a request: who it was reached from, and what the servers before it wrote down. */
$behind = static function (object $site, array $chain, string $target, array $sent) {
    return $site->ask('10.0.0.2', $target, ['x-forwarded-for' => implode(', ', $chain)] + $sent);
};
/** What becomes of Ana, who uses the same browser, and of a shop's app, after somebody in a browser and somebody's program have tried something. */
$after = static function (int $servers, array $before, callable $chain) use ($shop, $behind, $python, $chrome, $tricks, $hunter, $ana): array {
    $site = $shop(null, ['proxies' => $servers]);
    foreach ($before as $who) {
        $behind($site, $chain($who), '/pricing', $chrome);
    }
    foreach ($tricks as $trick) {
        $behind($site, $chain($hunter), $trick, ['cookie' => 'session=mallory'] + $chrome);
    }
    $behind($site, $chain($hunter), $tricks[0], $python);
    $app = ['user-agent' => 'ShopApp/4.2 (Android)', 'host' => 'shop.example.com'];
    return ['Ana' => $behind($site, $chain($ana), '/api/products', $chrome), 'her app' => $behind($site, $chain($ana), '/api/products', $app), 'the program' => $behind($site, $chain($hunter), '/api/products', $python)];
};
$toItself = static function (string $who): array {
    return [$who, '192.0.2.10'];
};
$alone = static function (string $who): array {
    return [$who];
};
$twice = static function (string $who): array {
    return [$who, $who];
};
$nobody = ['Ana' => 'shop', 'her app' => 'shop', 'the program' => 'shop'];
$theProgram = ['the program' => 'plugin'] + $nobody;
ksort($theProgram);
$sorted = static function (array $of): array {
    ksort($of);
    return $of;
};
check('behind a load balancer that writes itself down as well, and was not counted, nobody is locked out', $sorted($after(1, [], $toItself)), $sorted($nobody));
check('nor once more people have come', $sorted($after(1, [$ana, $ben, '198.51.100.5', '198.51.100.6'], $toItself)), $sorted($nobody));
check('counted as it is, the one who tried it is, and nobody else', $sorted($after(2, [], $toItself)), $theProgram);
check('with one server in front it is the same from the first request on', $sorted($after(1, [], $alone)), $theProgram);
check('and where the web server writes the visitor down once more', $sorted($after(1, [], $twice)), $theProgram);

// ---- somebody who writes more into their own request

$isHeld = static function (int $peopleBefore, array $wrote) use ($shop, $behind, $python, $chrome, $tricks, $hunter): bool {
    $site = $shop(null, ['proxies' => 1]);
    for ($number = 0; $number < $peopleBefore; $number++) {
        $behind($site, ["198.51.$number.7"], '/pricing', $chrome);
    }
    $behind($site, array_merge($wrote, [$hunter]), $tricks[0], $python);
    return $behind($site, array_merge($wrote, [$hunter]), '/api/products', $python) === 'plugin';
};
foreach ([['1.1.1.1'], ['127.0.0.1'], ['8.8.8.8', '9.9.9.9']] as $wrote) {
    check('is not let go for ' . implode(', ', $wrote) . ', once people have come as it was counted', [$isHeld(0, $wrote), $isHeld(3, $wrote)], [false, true]);
}

// ---- what it costs

$writes = [];
foreach ([['front' => '1'], ['proxies' => 1]] as $how) {
    $site = $shop(null, $how);
    for ($number = 0; $number < 200; $number++) {
        $behind($site, ['198.51.' . ($number % 100) . '.7'], '/pricing', $chrome);
    }
    $writes[] = $site->store->writes;
}
$kept = $site->store->get('servers');
check('of two hundred visits ten networks are written down: that says it', [count($kept['counted']), isset($kept['more']), $writes[1] - $writes[0]], [10, false, 10]);
check('and nothing of them that says who they are', preg_match('/198|51\.|Mozilla|session/', (string) json_encode($kept)), 0);
$site = $shop(null, ['proxies' => 1]);
for ($number = 0; $number < 200; $number++) {
    $behind($site, ["198.51.$number.7", "192.0.$number.10"], '/pricing', $chrome);
}
check('behind a network with many servers of its own, a hundred of them', array_map('count', $site->store->get('servers')), ['more' => 100]);
$site = $shop(null, ['proxies' => 0]);
$behind($site, [$ana], '/pricing', $chrome);
check('where nothing was counted nothing of it is written down', $site->store->get('servers'), null);
$site = $shop([], ['proxies' => 1]);
$behind($site, [$ana, '192.0.2.10'], '/pricing', $chrome);
check('nor with the maze service, which has tried it out', $site->store->get('servers'), null);
