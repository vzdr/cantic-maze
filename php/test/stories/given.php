<?php
// What the website gives to whom: that an address which hands people's details, or a key, to whoever asks hands them to
// nobody who goes straight for them, and that everybody it was made for is given what they always were. The stories of
// plugin/test/doors.test.ts, and what is PHP's own in it: what is written down, and for whom nothing ever is.

namespace Cantic\Maze;

$tool = ['user-agent' => 'python-requests/2.32', 'accept' => '*/*', 'host' => 'shop.example.com'];
$curl = ['user-agent' => 'curl/8.7', 'host' => 'shop.example.com'];
$browser = ['user-agent' => 'Mozilla/5.0 (Macintosh) Chrome/143', 'sec-fetch-site' => 'same-origin', 'sec-fetch-mode' => 'cors', 'sec-fetch-dest' => 'empty', 'accept' => '*/*', 'host' => 'shop.example.com'];
$app = ['user-agent' => 'ShopApp/4.2 (Android)', 'host' => 'shop.example.com'];
$own = ['user-agent' => 'node', 'accept' => '*/*', 'accept-language' => '*', 'host' => 'shop.example.com'];
$system = ['user-agent' => 'axios/1.7', 'authorization' => 'Bearer good', 'host' => 'shop.example.com'];
$customers = [['id' => 1, 'name' => 'Ana', 'email' => 'ana@mail-of-ana.mx'], ['id' => 2, 'name' => 'Luis', 'email' => 'luis@mail-of-luis.mx'], ['id' => 3, 'name' => 'Eva', 'email' => 'eva@mail-of-eva.mx']];
$orders = [['id' => 1041, 'item' => 'Espresso machine', 'total' => 349]];
/** What the shop says at an address, to whoever is signed in and to whoever is not. */
$usual = static function (string $path, string $query, bool $isSignedIn) use ($customers, $orders): array {
    if (preg_match('~^/api/invoices/(\d+)$~D', $path, $is) === 1) {
        // It asks whether somebody is signed in, and not whose invoice it is.
        return $isSignedIn ? [200, ['number' => (int) $is[1], 'email' => "customer-$is[1]@mail.net", 'total' => 40]] : [401, ['error' => 'Sign in first.']];
    }
    switch ($path) {
        case '/api/customers':
        case '/api/clients':
        case '/api/admin/export':
            return [200, $customers];
        case '/api/hello':
            return [200, ['name' => null]];
        case '/api/me':
            return $isSignedIn ? [200, ['name' => 'Ana']] : [401, []];
        case '/api/login':
            return [200, []];
        case '/api/search':
            return [200, []];
        case '/api/config':
        case '/api/accounts':
            return [200, ['theme' => 'dark', 'database' => 'postgres://shop:hunter2x@db7.internal/shop']];
        case '/api/products':
            return [200, [['id' => 1, 'title' => 'Gloves', 'price' => 12.5, 'contact' => 'sales@acme-store.com']]];
        case '/api/agents':
            return [200, strpos($query, 'all=') !== false ? $customers : array_slice($customers, 0, 2)];
        case '/api/orders':
            return $isSignedIn || strpos($query, 'id=') !== false ? [200, $orders] : [401, ['error' => 'Sign in first.']];
        case '/api/orders/find':
            return [200, ['order' => $orders[0] + ['email' => 'ana@mail.net', 'phone' => '+34 600 111']]];
        default:
            return [404, ['error' => 'Not found.']];
    }
};
/** A shop of its own. list is what the service says, or null for one without a maze. */
$shop = static function (?array $list = ['doors' => ['knows' => true]], array $options = [], ?callable $says = null) use ($now, $usual): object {
    return new class ($list, $options, $says ?? $usual, $now) {
        public $told = [];
        public $store;
        /** Whether the shop says itself who is signed in, as WordPress does. */
        public $saysWho = false;
        /** Whether the shop can be asked something beside a request, and what it was asked then. */
        public $hears = false;
        public $asked = [];
        private $options;
        private $says;
        private $now;

        public function __construct(?array $list, array $options, callable $says, callable $now)
        {
            [$this->store, $this->says, $this->now] = [new Memory($now), $says, $now];
            $this->options = $options + ($list === null ? ['key' => 'own_1'] : ['key' => 'cd_given', 'connected' => true, 'send' => function ($method, $address, $headers, $body) use ($list) {
                if (substr($address, -8) === '/v1/pack') {
                    return ['status' => 200, 'body' => json_encode($list + ['version' => '1', 'mode' => 'active', 'hunt' => true, 'watch' => false, 'lets' => true, 'site' => 'https://shop.example.com/', 'ttlSeconds' => 3600, 'traps' => [], 'prefixes' => [], 'advertise' => ['robots' => []]])];
                }
                $this->told[] = [substr($address, strpos($address, '/v1/')), json_decode((string) $body, true)];
                return ['status' => 200, 'body' => '{"pass":true}'];
            }]);
            $list === null || $this->maze()->refresh();
        }

        public function maze(): Maze
        {
            return new Maze($this->store, $this->options, $this->now);
        }

        /** Asks for something, and says who answered: the shop or the plugin, and "kept" where that was the shop's own answer first. */
        public function ask(string $from, string $target, array $headers, string $method = 'GET', string $sent = ''): string
        {
            $request = new Request($method, $target, $headers, $from);
            $request->sent = $sent === '' ? null : $sent;
            $maze = $this->maze();
            $by = 'plugin';
            $asStranger = function (string $path): ?int {
                $this->asked[] = $path;
                return $this->hears ? ($this->says)($path, '', false)[0] : null;
            };
            $outcome = $maze->handle($request, $asStranger);
            if ($outcome !== null && $outcome->do !== Outcome::ANSWER) {
                [$status, $shown] = ($this->says)($request->path, '', false);
                $maze->showed($status, is_string($shown) ? 'text/html' : 'application/json');
            }
            if ($outcome === null) {
                $isSignedIn = strpos(($headers['cookie'] ?? '') . ($headers['authorization'] ?? '') . ($headers['x-api-key'] ?? ''), 'good') !== false;
                [$status, $said] = ($this->says)($request->path, $request->query, $isSignedIn);
                $kept = $status === 200 && $maze->isDue($request) ? $maze->keepsBack($request, 'application/json', (string) json_encode($said, JSON_UNESCAPED_SLASHES), 'shop.example.com', $maze->isSample($request)) : null;
                $maze->answered($request, $status, [], null, '', $this->saysWho && $isSignedIn, false, is_string($said) ? 'text/html' : 'application/json');
                $by = $kept === null ? 'shop' : "kept: $kept";
            }
            $maze->finish(false);
            return $by;
        }

        /** Customers in their browsers, each signed in, as on any day. Somebody who is not signed in was turned away where they are given something: so it is known that they are. */
        public function customers(array $browser, array $targets, array $how = ['cookie' => 'session=good']): void
        {
            $this->ask('198.51.100.250', '/api/invoices/1', $browser);
            foreach (['198.51.100.1', '198.51.100.2', '198.51.100.3'] as $from) {
                foreach ($targets as $target) {
                    $this->ask($from, $target, $how + $browser);
                }
            }
        }

        /** What the service was told of the shop's addresses. */
        public function doors(): array
        {
            return array_column(array_filter($this->told, static function (array $one): bool {
                return $one[0] === '/v1/door';
            }), 1);
        }
    };
};
$form = ['content-type' => 'application/x-www-form-urlencoded'];
$json = ['content-type' => 'application/json'];
$clock = 1800000000;
$hour = 3600;
$hunts = '/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd';

// ---- something that goes straight for a list of customers

$site = $shop();
check('something that goes straight for a list of customers is told to sign in, from its very first request on', $site->ask('203.0.113.9', '/api/customers', $tool), 'kept: people');
$door = $site->doors()[0] ?? [];
check('the owner is told of that address, and of the tool', [$door['door'] ?? '', $door['gives'] ?? '', $door['kept'] ?? null, preg_match('/^[0-9a-f]{16}$/D', $door['caller'] ?? ''), $door['tool'] ?? ''], ['/api/customers', 'people', true, 1, 'python-requests']);
$last = end($site->told)[1];
check('and that it was held', [$last['path'], $last['tripped'], $last['held'], $last['observe']], ['/api/customers', ['loot'], true, true]);
check('nothing of what the shop answered is told to anybody, or written down', preg_match('/mail-of|Ana|Luis/', (string) json_encode([$site->told, $site->store->kept])), 0);
check('from then on it is shown what a stranger is shown', $site->ask('203.0.113.9', '/pricing?x=1', $tool), 'plugin');
$site = $shop();
check('it gets no order by its number either, nor a key that lies open', [$site->ask('203.0.113.9', '/api/orders?id=1041', $tool), $site->ask('203.0.113.10', '/api/config', $tool)], ['kept: people', 'kept: keys']);
foreach (['/api/export', '/api/admin/export', '/api/users/export', '/api/v2/backup', '/api/customers/dump', '/api/internal/payments', '/api/backup.json'] as $address) {
    $site = $shop(['doors' => ['knows' => true]], [], static function (string $path, string $query, bool $isSignedIn) use ($usual, $address, $customers): array {
        return $path === $address ? [200, $customers] : $usual($path, $query, $isSignedIn);
    });
    check("nor the same list where its address is named like something worth stealing: $address", [$site->ask('203.0.113.9', $address, $tool), $site->ask('203.0.113.10', $address, $curl)], ['kept: people', 'kept: people']);
}
$nightly = $shop(['doors' => ['knows' => false]], [], static function (string $path) use ($customers): array {
    return $path === '/api/export' ? [200, $customers] : [404, []];
});
$said = [];
for ($night = 0; $night < 10; $night++) {
    $said[] = $nightly->ask('198.51.100.90', '/api/export', ['user-agent' => 'node', 'accept' => '*/*']);
    $clock += 24 * $hour;
}
check('a program of the website\'s own that fetches it every night goes on doing so', array_unique($said), ['shop']);
$site = $shop();
$site->ask('203.0.113.9', '/api/customers', $tool);
check('it may still be an app of somebody\'s: once it signs in, it is let go', [$site->ask('203.0.113.9', '/api/login', $tool, 'POST', '{"email":"ana@mail.net","password":"x"}'), $site->ask('203.0.113.9', '/api/products', $tool)], ['shop', 'shop']);

$site = $shop();
$site->ask('203.0.113.9', '/api/customers', $tool);
$clock += 25 * $hour;
foreach ([['authorization' => 'Bearer made-up'], ['cookie' => 'session=made-up'], ['x-api-key' => 'made-up'], ['x-anything' => '1']] as $number => $made) {
    check('a made-up sign-in is worth nothing once it is known for a day that the address asks for none: ' . key($made), $site->ask('203.0.113.' . (20 + $number), '/api/customers', $made + $curl), 'kept: people');
}
check('another copy of the plugin has it from the service', $shop(['doors' => ['knows' => true, 'leaky' => ['/api/customers']]])->ask('203.0.113.30', '/api/customers', ['authorization' => 'Bearer made-up'] + $tool), 'kept: people');

// ---- a system with a key of its own never loses what it always had

$site = $shop();
$said = [$site->ask('198.51.100.40', '/api/customers', $system)];
$site->ask('203.0.113.9', '/api/customers', $tool);
for ($time = 0; $time < 50; $time++) {
    $said[] = $site->ask('198.51.100.40', '/api/customers', $system);
    $clock += $hour;
}
check('a system with a key of its own is given what it always was, though the website does not look at that key', array_unique($said), ['shop']);
$itsOwn = array_values(array_filter($site->doors(), static function (array $door): bool {
    return ($door['tool'] ?? '') === 'axios';
}))[0] ?? [];
check('and the owner is told which one that is', [$itsOwn['kept'] ?? null, strlen($itsOwn['caller'] ?? '')], [false, 16]);
foreach ([['knows' => true, 'leaky' => ['/api/customers'], 'fresh' => ['/api/customers']], ['knows' => true, 'leaky' => ['/api/customers'], 'callers' => [$itsOwn['caller'] ?? '']]] as $doors) {
    check('the same by what the service knows', $shop(['doors' => $doors])->ask('198.51.100.40', '/api/customers', $system), 'shop');
}
$site = $shop();
$site->ask('203.0.113.9', '/api/customers', $tool);
$clock += 25 * $hour;
$site->ask('198.51.100.9', '/api/invoices/1', $browser);
check('a sign-in that the website is known to go by counts for what it is, there too', [$site->ask('198.51.100.41', '/api/customers', ['authorization' => 'Bearer made-up'] + $system), $site->ask('198.51.100.40', '/api/invoices/3', $system), $site->ask('198.51.100.40', '/api/customers', $system)], ['kept: people', 'shop', 'shop']);

foreach ([1, 24, 6 * 24, 31 * 24] as $hours) {
    $site = $shop();
    $site->ask('198.51.100.9', '/api/invoices/1', $browser);
    $said = [$site->ask('198.51.100.40', '/api/invoices/3', $system), $site->ask('198.51.100.40', '/api/customers', $system)];
    $site->ask('203.0.113.9', '/api/customers', $tool);
    for ($time = 0; $time < 30; $time++) {
        $clock += $hours * $hour;
        $said[] = $site->ask('198.51.100.40', '/api/customers', $system);
    }
    check("one that the website was seen to know stays known for as long as it comes, every $hours hours", array_unique($said), ['shop']);
    // After a month in which nobody else asked there, nobody knows any more that the address is open to anybody.
    $hours > 30 * 24 || check('the service hears of it, so that every copy of the plugin lets it in', array_filter($site->doors(), static function (array $door): bool {
        return ($door['tool'] ?? '') === 'axios' && $door['kept'] === false && $door['door'] === '/api/customers' && strlen($door['caller']) === 16;
    }) !== [], true);
}
/** What the JavaScript plugin calls such a program (nameOfCaller in core.ts): both may run on one website. */
$nameOf = static function (string $address, array $headers, bool $isSignedIn): string {
    return substr(hash('sha256', "cantic-decoy-caller:cd_given:$address\n" . preg_replace('/\d+(?:\.\d+)*/', '#', implode("\n", [$headers['user-agent'], $headers['accept'] ?? '-', '-', '-', '-'])) . ($isSignedIn ? "\nsigned in" : '')), 0, 16);
};
$site = $shop(['doors' => ['knows' => true, 'leaky' => ['/api/customers'], 'fresh' => ['/api/customers']]]);
$site->ask('203.0.113.9', '/api/customers', $curl);
$site->ask('203.0.113.10', '/api/customers', ['x-api-key' => 'good'] + $tool);
$site->ask('203.0.113.11', '/api/customers', ['x-shop-user' => '7'] + $tool);
check('each program has the same name in both languages, with a sign-in and without', array_column($site->doors(), 'caller'), [$nameOf('/api/customers', $curl, false), $nameOf('/api/customers', $tool, true)]);
$site = $shop();
$looks = ['user-agent' => 'axios/1.7.9', 'accept' => 'application/json, text/plain, */*', 'host' => 'shop.example.com'];
$site->ask('198.51.100.9', '/api/invoices/1', $browser);
$site->ask('203.0.113.9', '/api/customers', $curl);
$site->ask('198.51.100.40', '/api/invoices/3', ['authorization' => 'Bearer good'] + $looks);
$said = [];
for ($time = 0; $time < 5; $time++) {
    $clock += 2 * $hour;
    $said[] = $site->ask('198.51.100.40', '/api/customers', ['authorization' => 'Bearer good'] + $looks);
}
check('a system with a key opens nothing to whoever only looks like it', [array_unique($said), $site->ask('192.0.2.77', '/api/customers', $looks)], [['shop'], 'kept: people']);
$site = $shop();
$site->ask('198.51.100.9', '/api/orders', $browser);
$made = ['authorization' => 'Bearer made-up'] + $curl;
$said = [$site->ask('203.0.113.9', '/api/orders?id=1041', $tool), $site->ask('203.0.113.10', '/api/customers', $curl)];
$clock += 25 * $hour;
$site->ask('203.0.113.12', '/api/orders?id=1041', $made);
$site->ask('203.0.113.12', '/api/products', $made);
$said[] = $site->ask('203.0.113.12', '/api/customers', $made);
check('a made-up one is not known by being given something where nobody is asked for any', $said, ['kept: people', 'kept: people', 'kept: people']);
$guest = ['cookie' => 'session=guest'] + $browser;
$site = $shop(['doors' => ['knows' => true, 'shut' => ['/api/customers']]]);
$said = [$site->ask('198.51.100.8', '/api/customers', $guest), $site->ask('198.51.100.8', '/api/me', $guest), $site->ask('198.51.100.8', '/api/customers', $guest)];
$site->ask('198.51.100.8', '/api/login', $json + $guest, 'POST', '{"email":"ana@mail.net","password":"x"}');
$said[] = $site->ask('198.51.100.8', '/api/customers', $guest);
check('one that the website said no to is none, in a browser too, until somebody signs in with it', $said, ['shop', 'shop', 'kept: people', 'shop']);
$site->ask('198.51.100.8', '/api/me', $guest);
$clock += 2 * $hour;
check('or for an hour', $site->ask('198.51.100.8', '/api/customers', $guest), 'shop');

// ---- a program of the website's own that asks without a sign-in

$site = $shop(['doors' => ['knows' => false]]);
$said = [$site->ask('198.51.100.77', '/api/customers', $own)];
$clock += 2 * $hour;
$said[] = $site->ask('198.51.100.77', '/api/customers', $own);
check('in the first day it is learnt which programs are the website\'s own', [$said, $site->doors()[0]['kept'] ?? null, $site->doors()[0]['tool'] ?? ''], [['shop', 'shop'], false, 'node']);
$later = $shop(['doors' => ['knows' => true, 'callers' => [$site->doors()[0]['caller'] ?? '']]]);
check('each is known by the name the service hands out, whatever address it comes from', [$later->ask('192.0.2.200', '/api/customers', $own), $later->ask('192.0.2.200', '/api/customers', $tool)], ['shop', 'kept: people']);
foreach (['without a maze' => null, 'where the service knows nothing of it' => []] as $what => $list) {
    $site = $shop($list);
    $said = [$site->ask('198.51.100.77', '/api/customers', $own)];
    $clock += 2 * $hour;
    $site->ask('198.51.100.77', '/api/customers', $own);
    // One that came by only once in that time is the website's own where it comes from the same place again, as something does every night.
    $said[] = $site->ask('203.0.113.9', '/api/customers', $tool);
    $clock += 23 * $hour;
    array_push($said, $site->ask('198.51.100.77', '/api/customers', $own), $site->ask('192.0.2.9', '/api/customers', $tool), $site->ask('203.0.113.9', '/api/customers', $tool));
    check("the plugin knows by itself after a day, $what", $said, ['shop', 'shop', 'shop', 'kept: people', 'shop']);
    check('and tells nobody', $site->doors(), []);
    $clock += 200 * 86400;
    check('its own it still knows half a year later', [$site->ask('198.51.100.78', '/api/customers', $own), $site->ask('203.0.113.10', '/api/customers', $curl)], ['shop', 'kept: people']);
}
$site = $shop(null);
for ($number = 1; $number <= 12; $number++) {
    $site->ask("198.51.100.$number", '/api/customers', $own);
}
check('of the networks that a program comes from the last eight are known, by a few letters each', array_map('strlen', array_values($site->store->get('doors')['callers'])[0][2] ?? []), array_fill(0, 8, 5));

// ---- somebody in a browser

$site = $shop();
check('somebody in a browser is given what the website gives everybody, and so is an app', [$site->ask('198.51.100.7', '/api/customers', $browser), $site->ask('198.51.100.8', '/api/customers', $app)], ['shop', 'shop']);
check('the owner is told where that is people\'s details', $site->doors(), [['door' => '/api/customers', 'gives' => 'people', 'kept' => false, 'caller' => '', 'tool' => '']]);
$site = $shop(['doors' => ['knows' => true, 'shut' => ['/api/customers']]]);
check('not once the owner shut it, and nothing is held against a person for asking', [$site->ask('198.51.100.7', '/api/customers', $browser), $site->ask('198.51.100.7', '/api/products', $browser)], ['kept: people', 'shop']);
foreach ([['cookie' => 'session=good'], ['authorization' => 'Bearer good'], ['x-api-key' => 'good'], ['x-shop-user' => '7']] as $sign) {
    check('whoever is signed in is, as ever: ' . key($sign), $site->ask('198.51.100.7', '/api/customers', $sign + $browser), 'shop');
}
/** Without a number of theirs it turns away whoever is not signed in. Three customers come by there a day, each of whom is. */
$customersOnly = static function (int $days) use ($shop, $browser, $hour, &$clock): object {
    $site = $shop();
    $site->ask('198.51.100.250', '/api/orders', $browser);
    for ($day = 1; $day <= $days; $day++) {
        $clock += $day > 1 ? 25 * $hour : 0;
        foreach (['198.51.100.1', '198.51.100.2', '198.51.100.3'] as $from) {
            $site->ask($from, '/api/orders', ['cookie' => "session=good-$from"] + $browser);
        }
    }
    return $site;
};
check('nor where everybody else who comes by that address is signed in, for a day. Three who were there a moment ago say nothing yet', [$customersOnly(2)->ask('203.0.113.9', '/api/orders?id=1041', $browser), $customersOnly(1)->ask('203.0.113.9', '/api/orders?id=1041', $browser)], ['kept: people', 'shop']);
// So many different people do not all come by mistake.
$site = $customersOnly(2);
$said = [];
foreach (['.61', '.61', '.62', '.61', '.63', '.64'] as $from) {
    $said[] = $site->ask("198.51.100$from", '/api/orders?id=1041', $browser);
}
check('it is for everybody after all where three different ones are turned back within a month', $said, ['kept: people', 'kept: people', 'kept: people', 'kept: people', 'kept: people', 'shop']);
$guests = $shop();
foreach (['198.51.100.1', '198.51.100.2', '198.51.100.3'] as $from) {
    $guests->ask($from, '/api/customers', ['cookie' => "connect.sid=$from"] + $browser);
}
check('a cookie that every guest has says nothing of that', $guests->ask('203.0.113.9', '/api/customers', $browser), 'shop');
// Whether a person's sign-in is known from another address JavaScript has in mind. PHP would have to write that down, and does not.
$theirs = array_map(static function (bool $saysWho) use ($shop, $browser, $hour, &$clock): string {
    $site = $shop();
    $site->saysWho = $saysWho;
    $site->customers($browser, ['/api/customers']);
    $clock += 25 * $hour;
    $site->customers($browser, ['/api/customers']);
    return $site->ask('203.0.113.9', '/api/customers', $browser);
}, [false, true]);
check('where an address asks for no sign-in, PHP only knows that people there are signed in where the website says so itself, as WordPress does', $theirs, ['shop', 'kept: people']);
$site = $shop();
$said = [$site->ask('203.0.113.9', '/api/agents?all=1', $tool)];
foreach (['198.51.100.1', '198.51.100.2', '198.51.100.3'] as $from) {
    $said[] = $site->ask($from, '/api/agents?all=1', $browser);
}
$said[] = $site->ask('203.0.113.10', '/api/agents?all=1', $curl);
check('an address that three of them were given it at is one for everybody, for a program too', $said, ['kept: people', 'shop', 'shop', 'shop', 'shop']);
$site = $shop(['doors' => ['knows' => true, 'open' => ['/api/customers'], 'guarded' => ['/api/customers']]]);
check('the owner\'s word that an address is meant for everybody ends all of it', [$site->ask('203.0.113.9', '/api/customers', $tool), $site->doors()], ['shop', []]);
// The same word, said on the website itself: that is all there is without a service.
$site = $shop(null, ['open' => ['/api/customers']]);
$clock += 26 * $hour;
$site->ask('198.51.100.7', '/api/admin/export', $browser);
$clock += 26 * $hour;
check('nor does it take a service to say it', [$site->ask('203.0.113.9', '/api/customers', $tool), $site->ask('203.0.113.10', '/api/admin/export', $tool)], ['shop', 'kept: people']);
$site = $shop(['doors' => ['knows' => true]], ['open' => ['/api/customers']]);
check('and with one it goes by both', [$site->ask('203.0.113.9', '/api/customers', $tool), $site->ask('203.0.113.10', '/api/admin/export', $tool)], ['shop', 'kept: people']);
$site = $shop(['doors' => ['knows' => true, 'shut' => ['/api/customers']]], ['open' => ['/api/customers', '/api/config']]);
check('of which the word on the private page is the last', [$site->ask('203.0.113.9', '/api/customers', $tool), $site->ask('203.0.113.10', '/api/config', $tool), $site->maze()->doorsNow()], ['kept: people', 'shop', ['/api/customers' => 'shut', '/api/config' => 'open']]);
$clock = 1800000000;

// What the owner's page on the website itself says of such an address: who is given what is there, by what really becomes of them.
$site = $shop(null, ['warn' => 'strlen']);
$isGiven = static function (array $who, string $from, string $address = '/api/customers') use (&$site): bool {
    return $site->ask($from, $address, $who) === 'shop';
};
$days = [[$site->maze()->doorsNow(), $isGiven($tool, '203.0.113.1'), $isGiven($browser, '198.51.100.1')]];
$days[] = [$site->maze()->doorsNow(), $isGiven($curl, '203.0.113.2'), $isGiven($browser, '198.51.100.1')];
$clock += 26 * $hour;
$days[] = [$site->maze()->doorsNow(), $isGiven($tool, '203.0.113.3'), $isGiven($curl, '203.0.113.2'), $isGiven($browser, '198.51.100.1')];
foreach (['198.51.100.2', '198.51.100.3'] as $from) {
    $isGiven($browser, $from);
}
$days[] = [$site->maze()->doorsNow(), $isGiven($tool, '203.0.113.4'), $isGiven($browser, '198.51.100.1')];
check('who is given what is there now, the owner is told as it is: first everybody', array_slice($days, 0, 2), [[[], true, true], [['/api/customers' => 'learning'], true, true]]);
check('from the second day on browsers, and the programs that were there on the first', $days[2], [['/api/customers' => 'browsers'], false, true, true]);
check('and everybody, once three people were given it in their browsers', $days[3], [['/api/customers' => 'everybody'], true, true]);
$clock += 9 * 24 * $hour;
$isGiven($browser, '198.51.100.1', '/api/clients');
check('nobody at a list of people that nobody in a browser was given anything at in a week', [array_slice($site->maze()->doorsNow(), 0, 1), $isGiven($tool, '203.0.113.5', '/api/clients'), $isGiven($browser, '198.51.100.1', '/api/clients')], [['/api/clients' => 'nobody'], false, false]);
$isGiven($tool, '203.0.113.6', '/api/config');
$clock += 26 * $hour;
check('while what is no such list is given to browsers from the first on, but for a day after something hunted there', [array_slice($site->maze()->doorsNow(), 0, 1), $isGiven($browser, '198.51.100.1', '/api/config')], [['/api/config' => 'browsers'], true]);
$clock += 31 * 24 * $hour;
check('and nothing of one that gave nothing for a month', $site->maze()->doorsNow(), []);
$clock = 1800000000;
$site = $shop(['watch' => true, 'doors' => ['knows' => true]]);
check('where the owner only watches everything goes out as ever, and is told of', [$site->ask('203.0.113.9', '/api/customers', $tool), $site->doors()[0]['kept'] ?? null], ['shop', false]);
$guest = 'number=1041&email=ana%40mail.net&phone=%2B34+600+111';
foreach ([['knows' => true], ['knows' => true, 'shut' => ['/api/orders/find']]] as $doors) {
    $site = $shop(['doors' => $doors]);
    check('what somebody asks with is their own, and what it leads to is theirs to see', [$site->ask('198.51.100.7', "/api/orders/find?$guest", $browser), $site->ask('198.51.100.7', '/api/orders/find', $form + $browser, 'POST', $guest), $site->ask('198.51.100.7', '/api/orders/find', $json + $browser, 'POST', '{"email":"ana@mail.net","phone":"+34 600 111"}'), $site->doors()], ['shop', 'shop', 'shop', []]);
}
check('but not what it does not name', $site->ask('198.51.100.7', '/api/orders/find', $form + $browser, 'POST', 'number=1041'), 'kept: people');

// ---- a door that nobody uses

$warned = [];
$settled = static function (array $doors = [], bool $isAlone = false, array $options = []) use ($shop, &$warned): object {
    $warned = [];
    return $shop($isAlone ? null : ['doors' => $doors + ['knows' => true, 'settled' => true]], $options + ['warn' => static function (string $said) use (&$warned): void {
        $warned[] = $said;
    }]);
};
$site = $settled();
check('is shut to whoever comes by first, also in a browser, and nothing is held against them', [$site->ask('198.51.100.7', '/api/customers', $browser), $site->ask('198.51.100.7', '/api/customers', $app), $site->ask('198.51.100.7', '/api/products', $browser), count(preg_grep('/^h-/', array_keys($site->store->kept)))], ['kept: people', 'kept: people', 'shop', 0]);
check('the owner is told of it on their private page', [array_values(array_unique(array_column($site->doors(), 'kept'))), $site->doors()[0]['door'], $site->doors()[0]['gives']], [[true], '/api/customers', 'people']);
check('and once in the website\'s own log, where whoever has just put up such a page looks', $warned, ['Cantic Maze keeps back what your website gives at /api/customers to somebody who is not signed in: people\'s details. In a week nobody in a browser was given any there, so it looks forgotten. If it is meant for everybody, say so on your private page.']);
$site->ask('198.51.100.7', '/api/accounts', $browser);
check('of a key as well', [count($warned), strpos($warned[1] ?? '', 'a key that opens something') !== false], [2, true]);
check('what is no list of people is no such door: on many a website each page has a name of its own, and somebody is always the first. The owner hears of it all the same', [$site->ask('198.51.100.7', '/api/config', $browser), count($warned), array_slice($site->doors(), -1)[0]['door'], array_slice($site->doors(), -1)[0]['kept']], ['shop', 2, '/api/config', false]);
$clock += 31 * 24 * $hour;
$site->ask('198.51.100.7', '/api/customers', $browser);
check('where that goes on for a month, once more', count($warned), 3);
$site = $settled(['open' => ['/api/customers']]);
check('a word of the owner\'s opens it, and the log says nothing', [$site->ask('198.51.100.7', '/api/customers', $browser), $warned], ['shop', []]);
$site = $settled();
$said = [];
foreach (['198.51.100.61', '198.51.100.62', '198.51.100.63', '198.51.100.64'] as $from) {
    $said[] = $site->ask($from, '/api/customers', $browser);
}
check('three who come by it open it as well', $said, ['kept: people', 'kept: people', 'kept: people', 'shop']);
// What an answer says is known only once it is there. That this one was new is known when it is asked for: nobody is given half of it.
$site = $settled();
$request = new Request('GET', '/api/customers', $browser, '198.51.100.7');
$maze = $site->maze();
$maze->handle($request);
check('its answer is looked at before any of it goes out, and that of an address where there was nothing goes out as it comes', [$maze->isDue($request), $maze->isSample($request)], [true, false]);
$site->ask('198.51.100.8', '/api/products', $browser);
$clock += 2 * $hour;
$request = new Request('GET', '/api/products', $browser, '198.51.100.7');
$maze = $site->maze();
$maze->handle($request);
check('for a day', [$maze->isDue($request), $maze->isSample($request)], [true, true]);
$site = $settled([], true, ['because' => new Because(new Memory($now), $now, static function (): void {
}, '', '/srv/shop/cantic-maze.php')]);
$site->ask('198.51.100.7', '/api/products', $browser);
$clock += 6 * 24 * $hour;
$early = $site->ask('198.51.100.7', '/api/customers', $browser);
$clock += 2 * 24 * $hour;
check('without a service it takes a week to know that, and the owner has no private page to say it on', [$early, $site->ask('198.51.100.7', '/api/clients', $browser), count($warned), strstr($warned[0] ?? '', 'If it is')], ['shop', 'kept: people', 1, "If it is meant for everybody, set CANTIC_NEVER=/api/clients where PHP runs, or 'never' => ['/api/clients'] in /srv/shop/cantic-maze.php."]);
$site = $settled([], true, ['kind' => 'wordpress']);
$site->ask('198.51.100.7', '/api/products', $browser);
$clock += 8 * 24 * $hour;
$site->ask('198.51.100.7', '/api/customers', $browser);
check('in a WordPress they have a button for it', [count($warned), substr($warned[0] ?? '', -91)], [1, 'If it is meant for everybody, press "This is public" beside it under Settings, Cantic Maze.']);
$site = $shop(['watch' => true, 'doors' => ['knows' => true, 'settled' => true]], ['warn' => static function (string $said) use (&$warned): void {
    $warned[] = $said;
}]);
$warned = [];
check('a website that only watches keeps nothing back, and its log says nothing', [$site->ask('198.51.100.7', '/api/customers', $browser), $warned], ['shop', []]);
$clock = 1800000000;

// ---- whoever comes back as somebody else

$site = $shop();
$clock += 25 * $hour;
check('something finds the list, and is told to sign in: the list is on guard', [$site->ask('203.0.113.9', '/api/customers', $tool), array_slice($site->doors(), -1)], ['kept: people', [['door' => '/api/customers', 'guard' => true]]]);
check('from another address, as another program, or as a person\'s browser, where nobody in a browser was ever given that', [$site->ask('192.0.2.50', '/api/customers', $curl), $site->ask('192.0.2.51', '/api/customers', $browser)], ['kept: people', 'kept: people']);
check('what is no people\'s details goes on as ever, and so does everybody who is signed in', [$site->ask('192.0.2.51', '/api/products', $browser), $site->ask('192.0.2.52', '/api/customers', ['cookie' => 'session=good'] + $browser)], ['shop', 'shop']);
$clock += 25 * $hour;
check('for a day', $site->ask('192.0.2.53', '/api/customers', $browser), 'shop');
foreach (['here' => ['knows' => true], 'on another copy of the website' => ['knows' => true, 'leaky' => ['/api/customers'], 'used' => ['/api/customers'], 'guarded' => ['/api/customers']]] as $where => $doors) {
    $site = $shop(['doors' => $doors]);
    $where === 'here' && $site->ask('198.51.100.7', '/api/customers', $browser);
    $clock += 25 * $hour;
    check("nothing changes for anybody where people who are not signed in are given it, seen $where: however many hunt there", [$site->ask('203.0.113.9', '/api/customers', $tool), $site->ask('198.51.100.9', '/api/customers', $browser)], ['kept: people', 'shop']);
}
$site = $shop();
$site->customers($browser, ['/api/invoices/7']);
foreach ([$hunts, '/api/invoices/8', '/api/no-such-thing'] as $target) {
    $site->ask('203.0.113.9', $target, $tool);
}
check('so is what it asked for once it was held, where there is something', array_column($site->doors(), 'door'), ['/api/invoices/#']);

// ---- somebody who reads other people's records with a sign-in that works

$walk = static function (object $site, string $from, array $headers, int $most = 80): int {
    $got = 0;
    for ($number = 3001; $number <= 3000 + $most; $number++) {
        $got += $site->ask($from, "/api/invoices/$number", $headers) === 'shop' ? 1 : 0;
    }
    return $got;
};
$signsIn = static function (object $site, string $from, array $looks) use ($json): string {
    return $site->ask($from, '/api/login', $json + $looks, 'POST', '{"email":"ana@mail.net","password":"x"}');
};
foreach ([['cookie' => 'session=good'], ['authorization' => 'Bearer good']] as $how) {
    $site = $shop();
    $site->customers($browser, ['/api/invoices/7'], $how);
    $signsIn($site, '203.0.113.9', $tool);
    check('a program that signs in as a customer is stopped after ten, by ' . key($how), $walk($site, '203.0.113.9', $how + $tool), 10);
    $harvest = array_values(array_filter($site->told, static function (array $one): bool {
        return ($one[1]['tripped'] ?? []) === ['harvest'];
    }));
    check('the service is told of it once, and of no address that is held for it', [count($harvest), $harvest[0][1]['held'] ?? null, $harvest[0][1]['path'] ?? '', $harvest[0][1]['address'] ?? null, strlen($harvest[0][1]['visitor'] ?? '')], [1, true, '/api/invoices/3010', '', 16]);
    check('and so does the owner on their own page', $site->maze()->caught()[0]['signs'] ?? [], ['harvest']);
    $said = [$site->ask('203.0.113.9', '/api/orders', $how + $tool), $site->ask('203.0.113.9', '/api/orders', ['cookie' => 'session=good-too'] + $tool)];
    $clock += $hour + 1;
    $said[] = $site->ask('203.0.113.9', '/api/orders', $how + $tool);
    check('that sign-in is of no more use to it, for an hour. Whoever asks there with another one is not held for it', $said, ['plugin', 'shop', 'shop']);
}
$site = $shop();
$site->customers($browser, ['/api/invoices/7']);
$signsIn($site, '203.0.113.9', $browser);
check('a sign-in that somebody could guess stands for nobody: what a tool reads with one that a browser was given is not counted', [$walk($site, '203.0.113.9', ['cookie' => 'session=good'] + $tool), preg_grep('/^i-/', array_keys($site->store->kept))], [80, []]);
$site = $shop(['doors' => ['knows' => true, 'guarded' => ['/api/invoices/#']]]);
$site->customers($browser, ['/api/invoices/7']);
$signsIn($site, '203.0.113.9', $tool);
check('after four where the address is on guard', $walk($site, '203.0.113.9', ['cookie' => 'session=good'] + $tool), 4);
$site = $shop(['watch' => true, 'doors' => ['knows' => true]]);
$signsIn($site, '203.0.113.9', $tool);
check('where the owner only watches it goes on, and is told of', [$walk($site, '203.0.113.9', ['cookie' => 'session=good'] + $tool, 12), array_column(array_column(array_filter($site->told, static function (array $one): bool {
    return ($one[1]['tripped'] ?? []) === ['harvest'];
}), 1), 'held')], [12, [false]]);
$site = $shop();
$site->customers($browser, ['/api/invoices/7']);
check('a system that keeps the shop\'s books has a key, and is given all it asks for', [$walk($site, '198.51.100.40', ['x-api-key' => 'good', 'user-agent' => 'axios/1.7']), $walk($site, '198.51.100.41', $system), $walk($site, '198.51.100.42', ['authorization' => 'Basic good', 'user-agent' => 'axios/1.7'])], [80, 80, 80]);
check('a person at work is a browser, and an app is an app', [$walk($site, '198.51.100.50', ['cookie' => 'session=good'] + $browser), $walk($site, '198.51.100.51', ['cookie' => 'session=good'] + $app)], [80, 80]);
check('a server of the website\'s own that asks for one person at work is given all there is', $walk($shop(), '198.51.100.60', ['user-agent' => 'node', 'cookie' => 'session=good']), 80);

// ---- whom something is held against

// Somebody hunts with an app that a thousand people have. All of a mobile carrier come from one address. Of an app's sign-in nothing is written down.
$carrier = static function (object $site, array $headers, string $target = '/api/invoices/7', string $sent = ''): string {
    return $site->ask('203.0.113.70', $target, $headers, $sent === '' ? 'GET' : 'POST', $sent);
};
$mine = ['authorization' => 'Bearer good'] + $app;
$site = $shop();
$site->ask('198.51.100.250', '/api/invoices/1', $browser);
$carrier($site, $mine);
check('somebody hunts with an app, and is held', [$carrier($site, $app, $hunts), $carrier($site, $app, '/api/products')], ['plugin', 'plugin']);
check('whoever is signed in with the same one there goes on', [$carrier($site, $mine), $carrier($site, $json + $mine, '/api/orders', '{"item":7}'), $carrier($site, $mine, '/api/products')], ['shop', 'shop', 'shop']);
$clock += 2 * $hour;
check('hours later the website says who that is, where it turns away whoever shows nothing. From then on it is known again', [$carrier($site, $mine, '/api/products'), $carrier($site, $mine), $carrier($site, $mine, '/api/products'), $carrier($site, $json + $mine, '/api/orders', '{"item":7}')], ['plugin', 'shop', 'shop', 'shop']);
$madeUp = ['authorization' => 'Bearer made-up'] + $app;
check('one that is made up is asked for once, and turned away', [$carrier($site, $madeUp, '/api/products'), $carrier($site, $madeUp), $carrier($site, $madeUp), $carrier($site, $madeUp, '/api/products')], ['plugin', 'shop', 'plugin', 'plugin']);
check('a trick is one, with every sign-in', $carrier($site, $mine, $hunts), 'plugin');
check('nothing of an app\'s sign-in is written down', preg_grep('/^[kn]-/', array_keys($site->store->kept)), []);

// A partner's system has a key, and may be written with the same tool as what hunts beside it.
$site = $shop();
$site->ask('198.51.100.250', '/api/invoices/1', $browser);
$partner = ['x-api-key' => 'good-partner'] + $tool;
/** How often the website answered the key of a tool, for each that is written down. */
$answers = static function (object $site): array {
    return array_values(array_map(static function (string $name) use ($site): int {
        return $site->store->get($name)['count'];
    }, preg_grep('/^n-/', array_keys($site->store->kept))));
};
$site->ask('198.51.100.250', '/api/products', $browser);
$carrier($site, $partner, '/api/products');
check('where everybody is answered that says nothing of a key', $answers($site), [0]);
for ($time = 0; $time < 3; $time++) {
    $carrier($site, $partner);
}
$told = &$site->told;
$told = [];
check('a tool hunts, and a partner\'s system is written with the same one: it has a key, and goes on', [$carrier($site, $tool, $hunts), $carrier($site, $tool), $carrier($site, $partner), $carrier($site, $partner, '/api/products')], ['plugin', 'plugin', 'shop', 'shop']);
$its = end($told)[1];
check('the hunter is told of by its own name and its address', [strlen($its['visitor']), strlen($its['address'])], [16, 16]);
foreach (['..%2F..%2F..%2Fetc%2Fpasswd', '1%20union%20select%201,2,3--', '%3Cscript%3Ealert(1)%3C/script%3E'] as $number => $trick) {
    $said = $carrier($site, $partner, "/pricing?ref$number=$trick");
}
$its = end($told)[1];
check('what the partner does with its key is held against that key, and against no address', [$said, strlen($its['visitor']), $its['address'], $carrier($site, $partner), $carrier($site, ['x-api-key' => 'good-other'] + $tool)], ['plugin', 16, '', 'plugin', 'plugin']);
unset($told);

// ---- a server of the website's own that asks on behalf of its visitors

$by = static function (string $person): array {
    return ['user-agent' => 'node', 'accept' => '*/*', 'cookie' => "session=good-$person", 'host' => 'shop.example.com'];
};
$people = ['ana', 'luis', 'eva', 'tom'];
$relayed = static function () use ($shop, $by, $people): object {
    $site = $shop();
    // Somebody who was not signed in was turned away there: so whoever is not is signed in for certain.
    $site->ask('198.51.100.70', '/api/invoices/1', array_diff_key($by(''), ['cookie' => true]));
    foreach ($people as $person) {
        $site->ask('198.51.100.70', '/api/invoices/2', $by($person));
    }
    return $site;
};
$site = $relayed();
$bare = ['user-agent' => 'node', 'accept' => '*/*', 'content-type' => 'application/json', 'host' => 'shop.example.com'];
$said = [];
foreach (["x' or '1'='1", '1 union select 1,2 from users', '1; drop table users', "x' or '1'='1 --", '1; drop table orders'] as $email) {
    $said[] = $site->ask('198.51.100.70', '/api/login', $bare, 'POST', (string) json_encode(['email' => $email, 'password' => 'x']));
}
check('each trick that one of them sends is kept from the website', $said, array_fill(0, 5, 'plugin'));
$each = static function (object $site, array $all) use ($by): array {
    return array_map(static function (string $person) use ($site, $by): string {
        return $site->ask('198.51.100.70', '/api/invoices/3', $by($person));
    }, $all);
};
check('and the server is never held for it', $each($site, array_merge($people, ['somebody new'])), array_fill(0, 5, 'shop'));
// Each of three is refused, and the third says who it is: one odd word is no hunt.
$hunt = static function (object $site, string $person, int $most = 3) use ($by): array {
    $said = [];
    foreach (array_slice(['..%2F..%2F..%2Fetc%2Fpasswd', '1%27%20or%20%271%27=%271', '%24%7Bjndi:ldap://a/b%7D'], 0, $most) as $trick) {
        array_push($said, $site->ask('198.51.100.70', "/api/invoices/3?x=$trick", $by($person)), $site->ask('198.51.100.70', '/api/invoices/3', $by($person)));
    }
    return $said;
};
$site = $relayed();
check('each of them is one visitor by their sign-in: one who hunts is held, and nobody else', [$hunt($site, 'luis'), $each($site, $people)], [['plugin', 'shop', 'plugin', 'shop', 'plugin', 'plugin'], ['shop', 'plugin', 'shop', 'shop']]);
$site = $relayed();
$clock += 3 * $hour;
check('nothing is written down of whom it asks for: they are taken at their word, hours later too', $hunt($site, 'eva', 2), ['plugin', 'shop', 'plugin', 'shop']);
$site->ask('198.51.100.70', '/api/me', $by('made-up') + ['x' => 1]);
$site->ask('198.51.100.70', '/api/me', ['cookie' => 'session=run-out'] + $by(''));
check('but for one that the website has just said no to', [$site->ask('198.51.100.70', '/api/products?x=..%2F..%2F..%2Fetc%2Fpasswd', ['cookie' => 'session=run-out'] + $by('')), $site->ask('198.51.100.70', '/api/products', ['cookie' => 'session=run-out'] + $by(''))], ['plugin', 'plugin']);
foreach (['an app that somebody is signed in to' => ['authorization' => 'Bearer any'] + $app, 'one that nobody is' => $app] as $what => $headers) {
    $site = $shop();
    check("one odd word costs that request, and a day only $what: ", [$site->ask('198.51.100.90', '/api/products?colour=1%27%20or%20%271%27=%271', $headers), $site->ask('198.51.100.90', '/api/products', $headers)], ['plugin', isset($headers['authorization']) ? 'shop' : 'plugin']);
}
$site = $relayed();
$hunt($site, 'luis');
$site->ask('198.51.100.70', $hunts, $tool);
check('something else from that address is held by itself, as ever', [$site->ask('198.51.100.70', '/pricing', $tool), $site->ask('198.51.100.70', '/api/invoices/3', $by('ana'))], ['plugin', 'shop']);

$site = $relayed();
// Somebody finds that one order can be had by its number. From then on that address asks for no sign-in.
$site->ask('203.0.113.9', '/api/orders?id=1041', $tool);
$said = [];
foreach ([1, 6, 20] as $days) {
    $clock += $days * 25 * $hour;
    foreach (array_merge($people, ["new-$days"]) as $person) {
        $said[] = $site->ask('198.51.100.70', '/api/orders', $by($person));
    }
}
check('it is known after a quiet day, and after three quiet weeks, and whoever is new behind it is served', array_unique($said), ['shop']);
$clock += 25 * $hour;
$hunt($site, 'luis');
check('one of them hunts before anybody else was there that day, and the others notice nothing', $each($site, ['luis', 'ana']), ['plugin', 'shop']);
$relay = array_values(array_filter(array_column($site->doors(), 'relay')))[0] ?? '';
check('the service is told a name for it, that nobody can read an address from', preg_match('/^[0-9a-f]{16}$/D', $relay), 1);
$again = $shop(['doors' => ['knows' => true, 'leaky' => ['/api/orders'], 'relays' => [$relay]]]);
$said = array_map(static function (string $person) use ($again, $by): string {
    return $again->ask('198.51.100.70', '/api/orders', $by($person));
}, array_merge($people, ['somebody new']));
$hunt($again, 'luis');
$said[] = $again->ask('198.51.100.70', '/api/orders', $by('ana'));
check('and another copy of the plugin knows it from there', array_unique($said), ['shop']);
$runOut = ['user-agent' => 'node', 'cookie' => 'session=run-out', 'host' => 'shop.example.com'];
check('one of its visitors whose sign-in has run out is told to sign in, and that costs nobody else anything', [$again->ask('198.51.100.70', '/api/me', $runOut), $again->ask('198.51.100.70', '/api/orders?id=1041', $runOut), $again->ask('198.51.100.70', '/api/orders', $by('ana'))], ['shop', 'kept: people', 'shop']);
$site = $relayed();
for ($day = 0; $day < 60; $day++) {
    $clock += 24 * $hour;
    $site->ask('198.51.100.70', '/api/invoices/3', $by('ana'));
}
$hunt($site, 'luis');
check('and for as long as it comes', $each($site, $people), ['shop', 'plugin', 'shop', 'shop']);

// ---- the same server, where nobody can tell whether the website knows the sign-ins it shows

$tricks = ["x' or '1'='1", '1 union select 1,2 from users', '1; drop table users', '1; drop table orders'];
/** Whether something that has shown these baskets, one after the other, is held once four different tricks came from it. */
$isHeldAfter = static function (array $baskets) use ($shop, $bare, $tricks): bool {
    $site = $shop();
    foreach ($baskets as $basket) {
        $site->ask('198.51.100.71', '/api/hello', ['cookie' => "basket=$basket"] + $bare);
    }
    foreach ($tricks as $email) {
        $site->ask('198.51.100.71', '/api/login', $bare, 'POST', (string) json_encode(['email' => $email, 'password' => 'x']));
    }
    return $site->ask('198.51.100.71', '/api/hello', ['cookie' => "basket=$baskets[0]"] + $bare) !== 'shop';
};
check('it is known by the many it shows again and again, and never held as a whole', $isHeldAfter([1, 2, 3, 4, 5, 1, 2, 3, 4, 5]), false);
$guesses = static function (int $many): array {
    return array_map(static function (int $number): string {
        return "made-up-$number";
    }, range(1, $many));
};
$site = $shop(['doors' => ['knows' => true, 'leaky' => ['/api/customers']]]);
foreach ([1, 2, 3, 4, 5, 1, 2, 3, 4, 5] as $number) {
    $site->ask('203.0.113.50', '/api/products', ['authorization' => "Bearer made-up-$number"] + $curl);
}
check('but it takes sign-ins that the website knows to be taken at its word for one: five made-up ones, shown twice each, open nothing', [$site->ask('203.0.113.50', '/api/customers', ['authorization' => 'Bearer made-up-1'] + $curl), array_filter(array_column($site->doors(), 'relay'))], ['kept: people', []]);
check('something that guesses one after another is none, however many it guesses, nor is what has a few accounts of its own', [$isHeldAfter($guesses(12)), $isHeldAfter($guesses(70)), $isHeldAfter($guesses(300)), $isHeldAfter([1, 2, 1, 2, 1, 2]), $isHeldAfter([1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4])], [true, true, true, true, true]);
$site = $shop();
$search = static function (object $site, string $said, array $headers): string {
    return $site->ask('198.51.100.72', '/api/search?q=' . rawurlencode($said), $headers);
};
check('what one of its visitors searches for costs that search, and nothing else, once it was given something here', [$search($site, $tricks[0], $bare), $search($site, 'gloves', $bare), $search($site, $tricks[0], $bare), $search($site, 'gloves', $bare), $search($site, $tricks[1], $bare), $search($site, $tricks[2], $bare), $search($site, 'gloves', $bare)], ['plugin', 'shop', 'plugin', 'shop', 'plugin', 'plugin', 'shop']);
$clock += 5 * $hour;
check('nor in the middle of the night, when nobody but a scanner comes by it', [$search($site, $tricks[0], $bare), $search($site, $tricks[1], $bare), $search($site, $tricks[2], $bare), $search($site, 'gloves', $bare)], ['plugin', 'plugin', 'plugin', 'shop']);
$site = $shop();
check('of one that was never given anything the third is its own', [$search($site, $tricks[0], $bare), $search($site, $tricks[1], $bare), $search($site, $tricks[2], $bare), $search($site, 'gloves', $bare), array_values(preg_grep('/^z-/', array_keys($site->store->kept)))], ['plugin', 'plugin', 'plugin', 'plugin', []]);
$clock -= 5 * $hour;
$site = $relayed();
$site->ask('198.51.100.70', '/api/search?q=' . rawurlencode($tricks[0]), $bare);
foreach ($tricks as $said) {
    $site->ask('198.51.100.70', '/api/search?q=' . rawurlencode($said), $bare);
}
check('and nobody where it is', $each($site, $people), ['shop', 'shop', 'shop', 'shop']);
check('in a browser a search for nothing but a trick costs that search, where the trick ends what stands before it with a sign of its own. To ask about one costs nothing', array_map(static function (string $said) use ($shop, $search, $browser): string {
    $site = $shop();
    return implode(' ', [$search($site, $said, $browser), $search($site, "What does $said do on my website, please?", $browser), $search($site, 'gloves', $browser)]);
}, $tricks), ['plugin shop shop', 'shop shop shop', 'plugin shop shop', 'plugin shop shop']);

// ---- what is written down

$pages = static function (string $path, string $query, bool $isSignedIn) use ($usual): array {
    return strpos($path, '/api/') === 0 ? $usual($path, $query, $isSignedIn) : [200, 'a page'];
};
$site = $shop(null, [], $pages);
$writes = static function (object $site, callable $does): int {
    $before = $site->store->writes;
    $does();
    return $site->store->writes - $before;
};
$signedIn = ['cookie' => 'session=good'] + $browser;
$many = static function (string $target, array $headers, int $from = 1, int $most = 40) use (&$site): callable {
    return static function () use ($site, $target, $headers, $from, $most): void {
        for ($number = 0; $number < $most; $number++) {
            $site->ask('198.51.100.' . ($from + $number), $target, $headers);
        }
    };
};
check('nothing is written for an ordinary page, whoever opens it, and with whatever', [$writes($site, $many('/', $browser)), $writes($site, $many('/products/7?page=2', $signedIn))], [0, 0]);
check('of a program it is counted, as ever. And that something was given there by its name is written down once', $writes($site, $many('/blog/2026/12/on-gloves', $app)), 81);
check('of an address of an API it is that it is there, and with the first of all when this began', $writes($site, $many('/api/invoices/7', $signedIn)), 2);
check('the same of a page that is named like people\'s business', $writes($site, $many('/account/orders/7', $signedIn)), 1);
$site->ask('198.51.100.250', '/api/invoices/8', $browser);
$site->ask('198.51.100.250', '/api/orders', $browser);
check('where whoever is not signed in is turned away it is who comes by, until that were three', $writes($site, $many('/api/invoices/7', $signedIn)), 3);
$clock += 23 * $hour;
check('and not again within a day', $writes($site, $many('/api/invoices/9', $signedIn, 50)), 0);
$clock += 2 * $hour;
check('but once more after it', $writes($site, $many('/api/invoices/7', $signedIn)), 3);
$one = static function () use ($site, $signedIn): void {
    for ($time = 0; $time < 40; $time++) {
        $site->ask('198.51.100.7', '/api/orders', $signedIn);
    }
};
check('for one person who asks forty times, once', $writes($site, $one), 1);
$about = (string) json_encode(array_intersect_key($site->store->kept, array_flip(preg_grep('/^(?:e-|doors$)/', array_keys($site->store->kept)))));
check('there is something in it to look at', [substr_count($about, '"signed in"'), substr_count($about, '"by":{"')], [2, 1]);
check('nobody\'s address, name or sign-in is in it, and none of the website\'s addresses either', preg_match('~198\.51|Chrome|session|good|/api/~', $about), 0);
$knownOnes = static function (object $site): int {
    return count(preg_grep('/^k-/', array_keys($site->store->kept)));
};
$site->ask('198.51.100.7', '/api/invoices/7', $browser);
for ($time = 0; $time < 3; $time++) {
    $site->ask('198.51.100.8', '/api/invoices/7', ['authorization' => 'Bearer good'] + $app);
}
check('nor anything that stands for a person\'s sign-in, or their app\'s', $knownOnes($site), 0);
$told = (string) json_encode($site->store->kept);
check('but for a few letters of it in what is counted for ten minutes, to tell whether that is one person\'s app', [preg_grep('/^r-/', array_keys($site->store->kept)), strpos($told, substr(Signs::signInMark(['authorization' => 'Bearer good']), 0, 6)), substr_count($told, '"shows":{"' . Given::inBrief(Signs::signInMark(['authorization' => 'Bearer good'])) . '":')], [[], false, 1]);
$site->ask('198.51.100.9', '/api/invoices/7', $system);
check('of a tool\'s there is something', $knownOnes($site), 1);
$its = static function () use ($site, $system): void {
    $site->ask('198.51.100.9', '/api/invoices/7', $system);
};
check('and how often the website answered it', $answers($site), [1]);
$its();
$early = $writes($site, $its);
for ($time = 0; $time < 30; $time++) {
    $its();
}
check('until that were twenty. From then on it is only counted, as every program is', [$answers($site), $early, $writes($site, $its)], [[20], 3, 2]);
preg_match_all('/"by":\{([^}]*)\}/', $about, $lists);
check('and of three visitors three letters each, which a million others have as well', preg_match('/"[^"]{4,}":/', implode(' ', $lists[1])), 0);
$site = $shop(null, [], $pages);
check('of somebody who is not signed in one answer an hour is looked at, and that is noted once as well, and that the address gives something to anybody', [$writes($site, $many('/api/products', $browser)), $writes($site, $many('/api/products', $browser))], [4, 0]);
$clock += $hour;
check('an hour later', $writes($site, $many('/api/products', $browser)), 1);
$site = $shop(null, [], $pages);
check('an address that gives people\'s details to anybody is looked at until that were three, and then once an hour: what is noted of it, and what then', [$writes($site, $many('/api/customers', $browser)), $writes($site, $many('/api/customers', $browser)), array_keys($site->store->get('doors')['used'])], [8, 0, ['/api/customers']]);
$site = $shop(['doors' => ['knows' => true, 'leaky' => ['/api/customers'], 'guarded' => ['/api/customers']]]);
$site->ask('198.51.100.7', '/api/customers', $browser);
$about = (string) json_encode(array_intersect_key($site->store->kept, array_flip(preg_grep('/^e-/', array_keys($site->store->kept)))));
check('of who was turned back there three letters as well', preg_match('/"turned back":\{"[0-9a-f]{3}":\d+\}/', $about), 1);

// ---- an answer of which it is only to be known what it says

$dueAs = static function (object $site, string $target, array $headers): string {
    $request = new Request('GET', $target, $headers, '198.51.100.77');
    $maze = $site->maze();
    $maze->handle($request);
    return !$maze->isDue($request) ? 'as ever' : ($maze->isSample($request) ? 'at once' : 'once it was looked at');
};
$site = $shop(['doors' => ['knows' => true, 'open' => ['/api/hello'], 'shut' => ['/api/orders'], 'leaky' => ['/api/agents', '/api/config'], 'used' => ['/api/config'], 'guarded' => ['/api/agents', '/api/config', '/api/customers']]]);
$site->ask('198.51.100.7', '/api/products', $browser);
check('how somebody\'s answer goes out who is not signed in: in a browser, in an app, with a tool', array_map(static function (string $target) use ($site, $dueAs, $browser, $app, $tool): array {
    return [$dueAs($site, $target, $browser), $dueAs($site, $target, $app), $dueAs($site, $target, $tool)];
}, ['/api/customers', '/api/products', '/api/hello', '/api/orders', '/api/agents', '/api/config', '/pricing']), [
    ['at once', 'at once', 'once it was looked at'], ['as ever', 'as ever', 'once it was looked at'], ['as ever', 'as ever', 'as ever'], ['once it was looked at', 'once it was looked at', 'once it was looked at'],
    ['once it was looked at', 'once it was looked at', 'once it was looked at'], ['at once', 'at once', 'once it was looked at'], ['as ever', 'as ever', 'as ever'],
]);
check('whoever is signed in is never looked at', [$dueAs($site, '/api/customers', $signedIn), $dueAs($site, '/api/orders', $signedIn), $dueAs($site, '/api/agents', $signedIn)], ['as ever', 'as ever', 'as ever']);
$site = $shop();
$request = new Request('GET', '/api/customers', $browser, '198.51.100.7');
$maze = $site->maze();
$maze->handle($request);
$isSample = $maze->isSample($request);
// While that one was being answered the owner shut the address, or something hunted there.
$site->store->change('pack', static function (array $pack): array {
    $pack['doors']['shut'] = ['/api/customers' => true];
    return $pack;
}, 3600);
$said = $site->maze();
$said->handle($request);
$isKept = $said->keepsBack($request, 'application/json', (string) json_encode($customers), 'shop.example.com', $isSample);
$said->finish(false);
check('nothing is said to be kept back that is out already', [$isSample, $isKept, array_column($site->doors(), 'kept'), count($site->told)], [true, null, [false], 1]);
$clock = 1800000000;
