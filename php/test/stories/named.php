<?php
// What stands in the website's own log where the plugin guards by itself: whom it locked out, for how long and why (Because.php). The words for what somebody did are the JavaScript
// plugin's, and are held to it in run.php. This is when a line is written, when none is, and how much it costs everybody else.

namespace Cantic\Maze;

$clock = 1810000000;
/** What is written into a log, and what is kept so that nothing is written twice. */
$talking = static function (?int $servers = null) use ($now): object {
    return new class ($now, $servers) {
        public $lines = [];
        public $notes;
        public $because;

        public function __construct(callable $now, ?int $servers)
        {
            $this->notes = new Memory($now);
            $this->because = new Because($this->notes, $now, function (string $line): void {
                $this->lines[] = $line;
            }, 'delete the folder /tmp/maze', '/var/www/shop/cantic-maze.php', $servers);
        }

        /** The lines since the last time. */
        public function said(): array
        {
            [$said, $this->lines] = [$this->lines, []];
            return $said;
        }
    };
};
/** A shop with one of these, that guards by itself. */
$shopThatTalks = static function (array $options = [], ?callable $says = null) use ($shop, $talking): array {
    $log = $talking();
    return [$shop(null, $options + ['because' => $log->because], $says), $log];
};
$sends = '/pricing?id=1%27+OR+%271%27%3D%271';
$climbs = '/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd';
$looks = '/pricing?ref=%24%7Bjndi:ldap://x.example/a%7D';
$curl = ['user-agent' => 'curl/8.7', 'host' => 'shop.example.com'];

// ---- once for each of them, and why

[$site, $log] = $shopThatTalks();
$site->ask('203.0.113.9', $sends, $tool);
check('who is locked out, for how long and why, and the first time how to let everybody go', $log->said(), ["Cantic Maze locked out 203.0.113.9 (python-requests/2.32) for 24 hours, because it sent a database command. It isn't told. To let everybody go, delete the folder /tmp/maze."]);
for ($more = 0; $more < 5; $more++) {
    $site->ask('203.0.113.9', $climbs, $tool);
}
check('once, whatever else it does as long as it is locked out', $log->said(), []);
$site->ask('203.0.113.10', $climbs, $curl);
check('the next one is another line, without that hint', $log->said(), ["Cantic Maze locked out 203.0.113.10 (curl/8.7) for 24 hours, because it tried to climb out of the website's folder."]);
$clock += 86400 + 60;
$site->ask('203.0.113.9', $sends, $tool);
check('whoever goes on after their time is over is named again, and the hint comes along once a day', $log->said(), ["Cantic Maze locked out 203.0.113.9 (python-requests/2.32) for 24 hours, because it sent a database command. It isn't told. To let everybody go, delete the folder /tmp/maze."]);

[$site, $log] = $shopThatTalks();
for ($guess = 0; $guess < 8; $guess++) {
    $site->ask('203.0.113.9', "/api/guess-$guess", $tool);
}
check('one that guesses addresses is locked out for an hour', preg_replace('/ It isn\'t told.*/', '', $log->said()), ["Cantic Maze locked out 203.0.113.9 (python-requests/2.32) for an hour, because it kept asking for addresses that don't exist."]);

[$site, $log] = $shopThatTalks();
$site->ask('203.0.113.9', $sends, $browser);
check('a person who followed one bad link is not named: nothing happened to them', $log->said(), []);
$site->ask('203.0.113.9', $climbs, $browser);
$site->ask('203.0.113.9', $looks, $browser);
check('after three they are, and it is an hour', preg_replace('/ It isn\'t told.*/', '', $log->said()), ['Cantic Maze locked out 203.0.113.9 (Mozilla/5.0 (Macintosh) Chrome/143) for an hour, because it sent something that is known for breaking into other software.']);

// ---- what nobody is locked out for

[$site, $log] = $shopThatTalks(['hunt' => 'watch']);
$site->ask('203.0.113.9', $sends, $tool);
$site->ask('203.0.113.9', $climbs, $tool);
check('where it only watches it says whom it would lock out', $log->said(), ['Cantic Maze would lock out 203.0.113.9 (python-requests/2.32), because it sent a database command. It only watches, so nothing happened.']);
check('and they get what they ask for', $site->ask('203.0.113.9', '/api/products', $tool), 'shop');
[$site, $log] = $shopThatTalks(['isAttacker' => static function (): bool {
    return false;
}]);
foreach (['/', '/pricing', '/api/products', '/api/orders?id=1041', '/search?q=men%27s+shoes'] as $page) {
    $site->ask('198.51.100.7', $page, $browser);
    $site->ask('198.51.100.8', $page, $app);
}
check('of ordinary visitors nothing is ever said', $log->said(), []);
check('and all that is kept is that somebody could be told from others: once in a week', [array_keys($log->notes->kept), $log->notes->writes], [['seen-one'], 1]);

// ---- let in again

[$site, $log] = $shopThatTalks();
foreach (['orders', 'me'] as $nth => $shut) {
    for ($time = 0; $time < 6; $time++) {
        $site->ask('203.0.113.9', "/api/$shut", $app);
    }
}
foreach (['a', 'b', 'c', 'd', 'e', 'f'] as $letter) {
    $site->ask('203.0.113.9', "/api/guess-$letter", $app);
}
check('an app that is refused what it asks for before anybody has signed in', count($log->said()), 1);
$site->ask('203.0.113.9', '/api/login', $app, 'POST', '{"email":"ana@mail.net","password":"x"}');
check('is let back in once somebody has', $log->said(), ['Cantic Maze let 203.0.113.9 (ShopApp/4.2 (Android)) back in: it signed in properly, and had only been refused things before.']);
$site->ask('203.0.113.9', '/api/login', $app, 'POST', '{"email":"ana@mail.net","password":"x"}');
check('which is said once', $log->said(), []);
$site->ask('203.0.113.9', $sends, $app);
$site->ask('203.0.113.9', $climbs, $app);
$site->ask('203.0.113.9', $looks, $app);
check('and whoever did something after that is named for that', count($log->said()), 1);

$isBroken = true;
[$site, $log] = $shopThatTalks([], static function (string $path) use (&$isBroken): array {
    return $isBroken ? [404, ['error' => 'Not found.']] : [200, ['ok' => true]];
});
foreach (['192.0.2.1', '192.0.2.2', '192.0.2.3'] as $address) {
    foreach (['a', 'b', 'c', 'd', 'e', 'f'] as $part) {
        $site->ask($address, "/api/part-$part", ['user-agent' => 'python-requests/2.32', 'cookie' => "session=of-$address", 'host' => 'shop.example.com']);
    }
}
$isBroken = false;
check('whoever came while the website was broken is locked out first, as far as the log knows', preg_grep('/locked out 192\.0\.2\.1 /', $log->said()) !== [], true);
$site->ask('192.0.2.1', '/api/part-a', ['user-agent' => 'python-requests/2.32', 'cookie' => 'session=of-192.0.2.1', 'host' => 'shop.example.com']);
check('and let back in with the next request, for what it was: everybody was refused the same', $log->said(), ['Cantic Maze let 192.0.2.1 (python-requests/2.32) back in: it had only been refused what everybody was refused.']);

// ---- what stands in a log was partly written by whoever was caught

[$site, $log] = $shopThatTalks();
$site->ask('203.0.113.9', '/.git/' . str_repeat('z', 180) . '?id=1%27+OR+%271%27%3D%271', ['user-agent' => "x\x1b[2J\xc2\x9b31m\n" . str_repeat('y', 500), 'host' => 'shop.example.com']);
$site->ask('203.0.113.10', $sends, ['user-agent' => '', 'host' => 'shop.example.com']);
$lines = $log->said();
check('every line is one line, in plain letters, and no longer than a line', [count($lines), preg_grep('/^[\x20-\x7e]{40,420}$/D', $lines) === $lines], [2, true]);
check('one that says no name is called that', strpos($lines[1] ?? '', '203.0.113.10 (it says no name)') !== false, true);

[$site, $log] = $shopThatTalks();
for ($name = 0; $name < 12; $name++) {
    $site->ask('203.0.113.9', $sends, ['user-agent' => "tool-$name/1.0", 'host' => 'shop.example.com']);
}
$lines = $log->said();
check('whoever goes by another name each time fills nobody\'s log: five lines, and that there are more', [count($lines), $lines[5] ?? ''], [6, 'Cantic Maze locked out more of them at 203.0.113.9. For an hour nothing more is written down of that address.']);
$kept = strlen((string) json_encode($log->notes->kept));
for ($name = 12; $name < 60; $name++) {
    $site->ask('203.0.113.9', $sends, ['user-agent' => "tool-$name/1.0", 'host' => 'shop.example.com']);
}
check('nor does what is kept of them grow', [$log->said(), strlen((string) json_encode($log->notes->kept)) - $kept < 10], [[], true]);
check('somebody elsewhere is named all the same', [$site->ask('198.51.100.66', $sends, $tool), count($log->said())], ['plugin', 1]);
$clock += 3600;
$site->ask('203.0.113.9', $sends, ['user-agent' => 'tool-99/1.0', 'host' => 'shop.example.com']);
check('after an hour it is said again', count($log->said()), 1);
for ($number = 1; $number < 20; $number++) {
    $site->ask("2a01:4f8:1:2::$number", $sends, $tool);
}
check('whoever has a whole network of addresses to themselves is one', count($log->said()), 6);
check('what is kept for it says of nobody who they are', preg_match('/203|198|2a01|tool|python|pricing/', (string) json_encode($log->notes->kept)), 0);

// ---- where nobody can be told from anybody else

$nobodyYet = "Cantic Maze locks out nobody yet: it can't tell your visitors apart";
$toSet = static function (int $servers): string {
    return "set CANTIC_TRUST_PROXY=$servers where PHP runs, or 'proxies' => $servers in /var/www/shop/cantic-maze.php";
};
$passesOn = 'has to pass on who comes, in X-Forwarded-For. In nginx that\'s one line: proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;';
$behind = "$nobodyYet, because all of them reach your web server from 10.0.0.2. If something stands in front of it, such as Caddy, Traefik, a load balancer or another nginx, ";
$unseen = $behind . $toSet(1) . '. If nothing does, set it to 0.';
$hidden = $behind . $toSet(1) . " (2 if there are two of them). It also $passesOn If nothing does, set it to 0.";
[$site, $log] = $shopThatTalks();
$site->ask('10.0.0.2', '/pricing', ['x-forwarded-for' => '203.0.113.9'] + $browser);
check('behind a server in front that nobody has named the owner hears of it with the first visitor', $log->said(), [$unseen]);
$site->ask('10.0.0.2', $sends, ['x-forwarded-for' => '203.0.113.9'] + $tool);
check('once a day, and nobody is said to be locked out who is not', $log->said(), []);
$clock += 86400 + 60;
$site->ask('10.0.0.2', '/pricing', ['x-real-ip' => '203.0.113.9'] + $browser);
check('and the next day again, as long as it is so. Where the server in front names them in a way of its own, the line says what it has to send', $log->said(), [$hidden]);
[$site, $log] = $shopThatTalks(['proxies' => 1]);
$site->ask('10.0.0.2', '/pricing', ['x-forwarded-for' => '203.0.113.9'] + $browser);
$site->ask('10.0.0.2', $sends, ['x-forwarded-for' => '203.0.113.10'] + $tool);
check('once that is set it says whom it locked out, by their own address', preg_replace('/ It isn\'t told.*/', '', $log->said()), ['Cantic Maze locked out 203.0.113.10 (python-requests/2.32) for 24 hours, because it sent a database command.']);
$site->ask('10.0.0.3', '/pricing', ['via' => '1.1 something'] + $browser);
check('and one request that says nothing of who sent it is no reason to doubt that', $log->said(), []);
[$site, $log] = $shopThatTalks();
for ($visit = 0; $visit < 19; $visit++) {
    $site->ask('10.0.0.2', '/pricing', $browser);
    $site->ask('10.0.0.2', '/api/products', $tool);
}
check('a server in front may say nothing of it at all: nineteen in a browser may be the owner, who looks at the website from beside it, and its own programs are no visitors', $log->said(), []);
$site->ask('10.0.0.2', '/pricing', $browser);
check('with twenty it is said, and that it has to say who comes', $log->said(), [$hidden]);
$site->ask('10.0.0.2', '/pricing', $browser);
check('once', $log->said(), []);
[$site, $log] = $shopThatTalks();
for ($visit = 0; $visit < 30; $visit++) {
    $site->ask('203.0.113.9', '/pricing', ['x-forwarded-for' => '8.8.8.8'] + $tool);
}
check('a program that says it came by a server on the way may have made that up: the owner is not told to believe it', [$log->said(), $log->notes->writes], [[], 0]);
/** What the log says after so many visits by way of something in front, and how many it took. */
$afterVisits = static function (?int $servers, callable $sent, callable $from, int $many = 25, ?array $who = null) use ($talking, $shop, $browser): array {
    $log = $talking($servers);
    $site = $shop(null, ['because' => $log->because] + ($servers > 0 ? ['proxies' => $servers] : []));
    [$lines, $after] = [[], 0];
    for ($visit = 1; $visit <= $many; $visit++) {
        $site->ask($from($visit), '/pricing', $sent($visit) + ($who ?? $browser));
        $more = $log->said();
        $after = $lines === [] && $more !== [] ? $visit : $after;
        $lines = array_merge($lines, $more);
    }
    return [$lines, $after, $log->notes->writes];
};
$inside = static function (): string {
    return '10.0.0.2';
};
$silent = static function (): array {
    return [];
};
$byOne = static function (int $visit): array {
    return ['x-forwarded-for' => "198.51.$visit.7"];
};
$byTwo = static function (int $visit): array {
    return ['x-forwarded-for' => "198.51.$visit.7, 192.0.2.10"];
};
check('and never to an owner who has said that nothing is there: then these are people in their own network', $afterVisits(0, $silent, $inside), [[], 0, 0]);
check('unless what comes along shows that something is', array_slice($afterVisits(0, $byOne, $inside), 0, 2), [["$nobodyYet. The number of servers in front is set to 0, but 1 address comes with each request. So " . $toSet(1) . '.'], 20]);
check('behind two of them the number is two, with the first visitor', array_slice($afterVisits(null, $byTwo, $inside), 0, 2), [[$behind . $toSet(2) . ', because 2 addresses come with each request. If nothing does, set it to 0.'], 1]);
check('who counted one too few hears the right number', array_slice($afterVisits(1, $byTwo, $inside), 0, 2), [["$nobodyYet. The number of servers in front is set to 1, but 2 addresses come with each request. So " . $toSet(2) . '.'], 20]);
check('and who counted one too many', array_slice($afterVisits(2, $byOne, $inside), 0, 2), [["$nobodyYet. The number of servers in front is set to 2, but 1 address comes with each request. So " . $toSet(1) . '.'], 20]);
foreach (['nothing at all' => [], 'X-Real-IP' => ['x-real-ip' => '203.0.113.9'], 'an address from inside' => ['x-forwarded-for' => '127.0.0.1']] as $what => $sent) {
    check("no number helps where the server in front says who comes by $what: it is told what that has to send", array_slice($afterVisits(1, static function () use ($sent): array {
        return $sent;
    }, $inside), 0, 2), [["$nobodyYet. What stands in front of your web server $passesOn If nothing does, " . $toSet(0) . '.'], 20]);
}
check('a few who write something into that header change nothing of it', array_slice($afterVisits(1, static function (int $visit) use ($byTwo): array {
    return ['x-forwarded-for' => ($visit % 3 === 0 ? '8.8.4.4, ' : '') . $byTwo($visit)['x-forwarded-for']];
}, $inside), 0, 2), [["$nobodyYet. The number of servers in front is set to 1, but 2 addresses come with each request. So " . $toSet(2) . '.'], 20]);
check('where the web server knows each of them by their own address already, and a server in front only leaves its name, nothing has to be counted', array_slice($afterVisits(null, static function (): array {
    return ['via' => '1.1 balancer'];
}, static function (int $visit): string {
    return "198.51.$visit.7";
}), 0, 2), [["$nobodyYet. Their requests say that a server handed them on, but your web server seems to know each of them by their own address already. If so, " . $toSet(0) . '.'], 20]);
foreach ([null, 0, 1] as $servers) {
    check('what looks all day whether the website is well is no visitor: ' . json_encode($servers), $afterVisits($servers, $silent, $inside, 600, ['user-agent' => 'kube-probe/1.33', 'host' => 'shop.example.com']), [[], 0, 0]);
}
check('an app that signs in is one', array_slice($afterVisits(1, $silent, $inside, 25, ['user-agent' => 'okhttp/4.12', 'authorization' => 'Bearer of-somebody', 'host' => 'shop.example.com']), 1, 1), [20]);

// ---- the day on which another server is put in front

$another = static function (int $servers, string $front = '192.0.2.10', bool $saysWhoComes = true) use ($toSet, $passesOn): string {
    return "Cantic Maze locks out nobody who comes by $front: many people do, so that's a server on the way. Did you put it in front of your site, such as a load balancer or a CDN? Then " . $toSet($servers) . '.' . ($saysWhoComes ? '' : " It also $passesOn");
};
$plainly = static function (string $who): array {
    return [$who, []];
};
/** They come by one server, which writes down who comes, and maybe by others before it. */
$through = static function (string $front, string ...$before): callable {
    return static function (string $who) use ($front, $before): array {
        return [$front, ['x-forwarded-for' => implode(', ', array_merge([$who], $before))]];
    };
};
foreach ([
    'nothing was in front until today' => [null, $plainly, $through('192.0.2.10'), $another(1)],
    'its owner counted one' => [1, $through('10.0.0.2'), $through('10.0.0.2', '192.0.2.10'), $another(2)],
    "one is there now, in its owner's own network" => [null, $plainly, $through('10.0.0.2'), $another(1, '10.0.0.2')],
    'one is there now on the same machine, and says nothing of who comes' => [null, $plainly, static function (): array {
        return ['127.0.0.1', []];
    }, $another(1, '127.0.0.1', false)],
    'two are there now' => [null, $plainly, $through('10.0.0.2', '10.0.0.9'), $another(2, '10.0.0.2')],
    'its owner said that nothing is in front' => [0, $plainly, $through('10.0.0.2'), $another(1, '10.0.0.2')],
    'its owner said so, and there is one now with an address of the whole world' => [0, $plainly, $through('192.0.2.10'), $another(1)],
    "its owner counted one, and there is one more now in their own network" => [1, $through('127.0.0.1'), $through('127.0.0.1', '10.0.0.2'), $another(2, '10.0.0.2')],
    "its owner counted one, and there are two more now" => [1, $through('127.0.0.1'), $through('127.0.0.1', '10.0.0.3', '10.0.0.2'), $another(3, '10.0.0.2')],
] as $what => [$servers, $until, $from, $says]) {
    $log = $talking($servers);
    $site = $shop(null, ['because' => $log->because] + ($servers > 0 ? ['proxies' => $servers] : ['street' => new Street(new Memory($now), $now, $servers === 0)]));
    $come = static function (callable $how, int $many) use ($site, $browser, $log): array {
        for ($visit = 0; $visit < $many; $visit++) {
            [$connected, $sent] = $how("198.51.$visit.7");
            $site->ask($connected, '/pricing', ['user-agent' => 'Mozilla/5.0 (Macintosh) Chrome/' . (130 + $visit % 9)] + $sent + $browser);
        }
        return $log->said();
    };
    check("$what: its owner hears of the new one once, and what to set", [$come($until, 60), $come($from, 60), $come($from, 60)], [[], [$says], []]);
    $clock += 86400 + 60;
    check("$what: and the next day again, as long as it is so", $come($from, 60), [$says]);
}
// Once the owner has said how many there are all is well, and where one more comes after that it is said again.
$notes = new Memory($now);
$said = [];
foreach ([[null, $plainly], [null, $through('10.0.0.2')], [1, $through('10.0.0.2')], [1, $through('10.0.0.2', '10.0.0.9')], [2, $through('10.0.0.2', '10.0.0.9')]] as $nth => [$servers, $how]) {
    $log = $talking($servers);
    $because = new Because($notes, $now, static function (string $line) use (&$said, $nth): void {
        $said[] = [$nth, $line];
    }, 'delete the folder /tmp/maze', '/var/www/shop/cantic-maze.php', $servers);
    $site = $shop(null, ['because' => $because] + ($servers === null ? ['street' => new Street($notes, $now)] : ['proxies' => $servers]));
    for ($visit = 0; $visit < 60; $visit++) {
        [$connected, $sent] = $how("198.51.$visit.7");
        $site->ask($connected, '/pricing', ['user-agent' => 'Mozilla/5.0 (Macintosh) Chrome/' . (130 + $visit % 9)] + $sent + $browser);
        $clock += 60;
    }
}
check('what was known by another number of servers in front says nothing any more once the owner has set a new one', $said, [[1, $another(1, '10.0.0.2')], [3, $another(2, '10.0.0.9')]]);
$log = $talking();
$site = $shop(null, ['because' => $log->because, 'street' => new Street(new Memory($now), $now)]);
for ($visit = 0; $visit < 60; $visit++) {
    $site->ask('192.0.2.10', '/pricing', ['user-agent' => 'Mozilla/5.0 (Macintosh) Chrome/' . (130 + $visit % 9), 'x-forwarded-for' => "198.51.$visit.7"] + $browser);
}
check('where it has stood there from the first day on, that nobody can be told from anybody else says it already', array_map(static function (string $line) use ($nobodyYet): bool {
    return strpos($line, $nobodyYet) === 0;
}, $log->said()), [true]);

// ---- who hears nothing of it: whoever has a private page, and WordPress, which has a list of its own

$site = $shop();
$site->ask('203.0.113.9', $sends, $tool);
check('what the plugin keeps for its log is kept nowhere else', array_filter(array_map('strval', array_keys($site->store->kept)), static function (string $name): bool {
    return preg_match('/^(?:l-said|told-hint|told-unseen|told-many|seen-one|unseen)/', $name) === 1;
}), []);
