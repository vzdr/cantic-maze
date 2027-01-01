<?php
// Which addresses reach the plugin, who is shown no fakes, and whom it leaves alone at the owner's word.

namespace Cantic\Maze;

$clock = 1800000000;
$start = static function (array $more = []) use ($now, $service): Maze {
    $maze = new Maze(new Memory($now), $more + ['key' => 'cd_doors', 'connected' => true, 'send' => $service, 'freshRules' => false], $now);
    $maze->refresh();
    return $maze;
};
$asks = static function (Maze $maze, string $target, array $headers = [], string $address = '203.0.113.9', string $method = 'GET'): string {
    $request = new Request($method, $target, $headers + ['host' => 'shop.example.com', 'user-agent' => 'curl/8.7'], $address);
    $outcome = $maze->handle($request);
    if ($outcome === null) {
        $outcome = $maze->nothingThere($request);
    }
    return $outcome === null ? 'website' : 'plugin';
};

// ---- whether an address reaches the plugin

$maze = $start(['never' => ['/api/webhooks']]);
$token = hash('sha256', 'cantic-decoy-ask:cd_doors');
foreach (['/', '/login', '/wp-login.php', '/api/auth/session', '/dashboard/x'] as $path) {
    $said = $maze->handle(new Request('GET', $path, ['host' => 'shop.example.com', 'x-decoy-door' => $token], '203.0.113.9'));
    check("the plugin says that $path reaches it", [$said->status ?? 0, array_column($said->headers ?? [], 1, 0)['X-Decoy-Door'] ?? ''], [204, 'here']);
}
$said = $maze->handle(new Request('GET', '/api/webhooks/pay', ['host' => 'shop.example.com', 'x-decoy-door' => $token], '203.0.113.9'));
check('and that the owner had one left out', array_column($said->headers ?? [], 1, 0)['X-Decoy-Door'] ?? '', 'left-out');
check('nobody else is told', $asks($maze, '/login', ['x-decoy-door' => 'a guess'], '203.0.113.10'), 'website');

// ---- the service's own look

$check = hash('sha256', 'cantic-decoy-check:cd_doors');
$looks = static function (array $headers) use ($start, $check): array {
    $said = $start()->handle(new Request('GET', '/.well-known/cantic-decoy-check-' . substr($check, 0, 16), $headers + ['host' => 'shop.example.com'], '198.51.100.7'));
    return [$said->status ?? 0, $said->body ?? '', array_column($said->headers ?? [], 1, 0)['X-Decoy-Client'] ?? ''];
};
check('the service is told which version is here, and in what', $looks(['x-decoy-front' => '203.0.113.9 192.0.2.1', 'x-decoy-ask' => $token]), [200, $check, Maze::VERSION . ' php']);
check('nobody else is', [$looks([]), $looks(['x-decoy-front' => '203.0.113.9 192.0.2.1']), $looks(['x-decoy-front' => '203.0.113.9 192.0.2.1', 'x-decoy-ask' => 'a guess'])], array_fill(0, 3, [200, $check, '']));

// ---- whoever asks for a number

foreach (['203.0.113.80', '203.0.113.80:8443', '[2a00:1450:4001:81b::200e]', '[2a00:1450:4001:81b::200e]:443'] as $host) {
    $maze = $start();
    check("no fakes at $host", $asks($maze, '/.env', ['host' => $host]), 'website');
    check("nor what is only named like something at $host", $asks($maze, '/api/backup', ['host' => $host]), 'website');
}
$maze = $start();
check('by its name they are there', $asks($maze, '/.env'), 'plugin');
check('and whoever took one is held, by whichever name it goes on', $asks($maze, '/pricing', ['host' => '203.0.113.80']), 'plugin');
$maze = $start();
check('on this machine one can try it out', $asks($maze, '/.env', ['host' => '127.0.0.1:8080']), 'plugin');
$maze = $start();
check('a trick is a trick by any name', $asks($maze, '/pricing?id=1%27%20OR%20%271%27=%271', ['host' => '203.0.113.80']), 'plugin');

// ---- a website that lies in a folder

$inFolders = static function (string $target) use ($start, $asks): string {
    return $asks($start(['folders' => ['/blog', '/shop/wp'], 'key' => 'own_doors', 'connected' => false]), $target);
};
check('a file with secrets is bait at the top of the host, and of a folder that the website lies in', array_map($inFolders, ['/.env', '/blog/.env', '/blog/.git/config', '/shop/wp/.htpasswd']), array_fill(0, 4, 'plugin'));
check('anywhere else it may be somebody else\'s, or nothing at all', array_map($inFolders, ['/shop/.env', '/blog/a/.env', '/blogs/.env', '/blog.env', '/.blog/.env', '/blog/', '/blog/env']), array_fill(0, 7, 'website'));

// ---- the owner's own scanner

$maze = $start(['scanners' => ['198.51.100.70', '192.0.2.128/25', '2a02:4780:9::/48', 'nonsense', '0.0.0.0/0']]);
foreach (['198.51.100.70', '192.0.2.200', '2a02:4780:9:1::5'] as $address) {
    foreach (['/.env', '/api/backup', '/pricing?id=1%27%20OR%20%271%27=%271', '/pricing'] as $target) {
        check("the owner's scanner at $address sees the website's own $target", $asks($maze, $target, [], $address), 'website');
    }
}
check('the address beside it is somebody else\'s', $asks($maze, '/.env', [], '198.51.100.71'), 'plugin');

// ---- what the service is told of a setting that has nobody held here

$told = array_map(static function (array $set) use ($now): ?string {
    $said = [];
    (new Maze(new Memory($now), $set + ['key' => 'cd_doors', 'connected' => true, 'send' => static function ($method, $address, $headers) use (&$said): ?array {
        $said = $headers;
        return null;
    }], $now))->refresh();
    return $said['X-Decoy-Set'] ?? null;
}, [[], ['hunt' => 'watch'], ['hunt' => false], ['kind' => 'wordpress'], ['hunt' => 'watch', 'kind' => 'wordpress'], ['hunt' => false, 'kind' => 'wordpress']]);
check('the service hears of a setting that has nobody held, in WordPress as well', $told, [null, 'watch', 'off', null, 'watch', 'off']);
