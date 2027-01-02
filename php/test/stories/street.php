<?php
// Whose request it is where the plugin guards by itself, and its owner did not say what stands in front (Street.php). Anybody can write that they came by a server on the way. If that were
// believed, nobody could be held who writes it. How people come is compared with the JavaScript plugin in run.php. This is what becomes of somebody who tries something.

namespace Cantic\Maze;

$clock = 1810000000;
$python = ['user-agent' => 'python-requests/2.32', 'host' => 'shop.example.com', 'cookie' => 'session=ana'];
$person = ['user-agent' => 'Mozilla/5.0 (Macintosh) Chrome/143', 'sec-fetch-site' => 'none', 'sec-fetch-mode' => 'navigate', 'sec-fetch-dest' => 'document', 'accept-language' => 'en', 'host' => 'shop.example.com'];
$trick = '/api/orders?id=1%27+OR+%271%27%3D%271';
/** A shop that guards by itself, and what it keeps to know whose requests they are. */
$shopInTheStreet = static function (bool $isOpen = false, array $options = []) use ($shop, $now): array {
    $notes = new Memory($now);
    return [$shop(null, $options + ['street' => new Street($notes, $now, $isOpen)]), $notes];
};
/** Whether somebody is still held after a trick, by what they write into it and into what they ask for next. */
$isHeld = static function (array $first, array $then, int $peopleBefore = 0, bool $isOpen = false) use ($shopInTheStreet, $python, $person, $trick): bool {
    [$site] = $shopInTheStreet($isOpen);
    for ($number = 0; $number < $peopleBefore; $number++) {
        $site->ask("198.51.$number.7", '/', $person);
    }
    $site->ask('203.0.113.9', $trick, $first + $python);
    return $site->ask('203.0.113.9', '/api/products', $then + $python) === 'plugin';
};
$via = ['via' => '1.1 x'];
foreach ([$via, ['x-forwarded-for' => '1.1.1.1'], ['x-real-ip' => '66.249.66.1'], ['cf-connecting-ip' => '66.249.66.1'], ['x-forwarded-proto' => 'https']] as $wrote) {
    $name = array_keys($wrote)[0];
    check("whoever was caught is not let go because they write $name from then on, also where nobody else ever comes", $isHeld([], $wrote), true);
    check("whoever writes $name from the beginning is held once people came plainly", $isHeld($wrote, $wrote, 3), true);
    check("with $name, at once where the owner said that nothing stands in front", $isHeld($wrote, $wrote, 0, true), true);
    check("with $name, before anybody has come, nobody can say whose it is", $isHeld($wrote, $wrote), false);
}

[$site, $notes] = $shopInTheStreet();
for ($page = 0; $page < 30; $page++) {
    $site->ask('192.0.2.10', '/pricing', ['x-forwarded-for' => "198.51.100.$page"] + $person);
}
$site->ask('192.0.2.10', $trick, ['x-forwarded-for' => '203.0.113.9'] + $python);
check('behind a server that hands everybody on nobody is held for what one of them did', [$site->ask('192.0.2.10', '/api/products', ['x-forwarded-for' => '203.0.113.9'] + $python), $site->ask('192.0.2.10', '/pricing', ['x-forwarded-for' => '198.51.100.3'] + $person)], ['shop', 'shop']);
check('and that is known by one network', count($notes->get('street')['through']), 1);

// ---- the day on which a server is put in front

$by = static function (string $who): array {
    return ['x-forwarded-for' => $who];
};
/** A shop where people have come plainly all day, until now. */
$shopUntilToday = static function (bool $isOpen = false) use ($shopInTheStreet, $person): array {
    [$site, $notes] = $shopInTheStreet($isOpen);
    for ($number = 0; $number < 30; $number++) {
        $site->ask("198.51.$number.7", '/pricing', $person);
    }
    return [$site, $notes];
};
[$site, $notes] = $shopUntilToday();
$site->ask('192.0.2.10', $trick, $by('203.0.113.9') + $python);
$shown = [$site->ask('192.0.2.10', '/api/products', $by('198.51.100.41') + $python)];
foreach ([143, 142, 141, 140, 139] as $version) {
    $shown[] = $site->ask('192.0.2.10', '/pricing', ['user-agent' => "Mozilla/5.0 (Macintosh) Chrome/$version"] + $by("198.51.100.$version") + $person);
}
$shown[] = $site->ask('192.0.2.10', '/api/products', $by('198.51.100.41') + $python);
check('whoever is locked out with somebody behind it is let go once five browsers have come by it', $shown, ['plugin', 'shop', 'shop', 'shop', 'shop', 'shop', 'shop']);
check('and what is written down of that says nobody\'s name', [array_map('count', $notes->get('street')['by']), preg_match('/192|Mozilla|Chrome/', (string) json_encode($notes->kept))], [['n' . substr(hash('sha256', 'street 192.0.2.10'), 0, 4) => 5], 0]);
check('whoever comes plainly is held as before', [$site->ask('203.0.113.77', $trick, $python), $site->ask('203.0.113.77', '/api/products', $python)], ['plugin', 'plugin']);
foreach ([false, true] as $isOpen) {
    [$site, $notes] = $shopUntilToday($isOpen);
    for ($number = 0; $number < 40; $number++) {
        $site->ask('203.0.113.9', '/pricing', $by("1.1.$number.1") + $person);
    }
    $site->ask('203.0.113.9', $trick, $by('1.1.1.1') + $python);
    check('one browser that makes up another address for each try is still one: ' . json_encode($isOpen), $site->ask('203.0.113.9', '/api/products', $by('8.8.8.8') + $python), 'plugin');
}
[$site, $notes] = $shopUntilToday(true);
check('where the owner said that nothing stands in front nothing is written down of whoever comes plainly', $notes->writes, 0);
$site->ask('192.0.2.10', $trick, $by('203.0.113.9') + $python);
$shown = [$site->ask('192.0.2.10', '/api/products', $by('198.51.100.41') + $python)];
foreach ([143, 142, 141, 140, 139] as $version) {
    $shown[] = $site->ask('192.0.2.10', '/pricing', ['user-agent' => "Mozilla/5.0 (Macintosh) Chrome/$version"] + $by("198.51.100.$version") + $person);
}
$shown[] = $site->ask('192.0.2.10', '/api/products', $by('198.51.100.41') + $python);
check('and where somebody puts a server there all the same, whoever is locked out behind it is let go once five browsers have come by it', [$shown, $notes->writes], [['plugin', 'shop', 'shop', 'shop', 'shop', 'shop', 'shop'], 5]);

// ---- what it costs

[$site, $notes] = $shopInTheStreet();
for ($number = 0; $number < 200; $number++) {
    $site->ask('198.51.' . ($number % 100) . '.7', '/pricing', $person);
}
check('of two hundred visits ten networks are written down: that says it', [count($notes->get('street')['plainly']), $notes->writes], [10, 10]);
check('and nothing of them that says who they are', preg_match('/198|51\.|Mozilla/', (string) json_encode($notes->kept)), 0);
for ($number = 0; $number < 90; $number++) {
    $site->ask("192.0.$number.10", '/pricing', $via + $person);
}
check('however many write that they came by a server on the way', count($notes->get('street')['through']), 50);
[$site, $notes] = $shopInTheStreet();
for ($visit = 0; $visit < 50; $visit++) {
    $site->ask('203.0.113.9', '/api/products', $via + $python);
    $site->ask('10.0.0.4', '/api/products', $via + $python);
}
check('of programs nothing is kept', $notes->writes, 0);
$site->ask('203.0.113.9', $trick, $python);
$before = $notes->writes;
for ($visit = 0; $visit < 50; $visit++) {
    $site->ask('203.0.113.9', $trick, $python);
}
check('whoever goes on trying is written down once', [$before, $notes->writes], [1, 1]);
$clock += 86400 + 60;
check('and when their time is over they are let go, whatever they write', [$site->ask('203.0.113.9', '/api/products', $python), $site->ask('203.0.113.9', '/api/products', $via + $python)], ['shop', 'shop']);

foreach ([60, 200, 1000] as $addresses) {
    [$site, $notes] = $shopUntilToday();
    $before = $notes->writes;
    for ($visit = 0; $visit < 4000; $visit++) {
        $address = ($visit * 7) % $addresses;
        $site->ask('151.101.' . $address % 250 . '.' . (1 + intdiv($address, 250)), '/pricing', ['user-agent' => 'Mozilla/5.0 (Macintosh) Chrome/' . (100 + $visit % 41)] + $by('198.18.' . $visit % 250 . '.' . (1 + intdiv($visit, 250))) + $person);
    }
    check("behind a network of $addresses addresses five browsers are written down for fifty of them, and nothing else with four thousand visits", [$notes->writes - $before <= 50 + 50 * 5, count($notes->get('street')['by'])], [true, 50]);
}

// ---- a server with an address of the owner's own network

foreach (['10.0.0.2', '127.0.0.1', 'fd00::2'] as $front) {
    foreach ([false, true] as $isOpen) {
        foreach ([$by, static function (): array {
            return [];
        }] as $nth => $says) {
            $street = new Street($notes = new Memory($now), $now, $isOpen);
            $known = [];
            foreach ([143, 142, 142, 141, 140, 139, 138, 137] as $version) {
                $street->whose($front, ['user-agent' => "Mozilla/5.0 (Macintosh) Chrome/$version"] + $says("198.51.100.$version") + $person);
                $known[] = $street->isManys($front);
            }
            check("the fifth browser that comes by $front shows that it is no person: " . json_encode([$isOpen, $nth]), $known, [false, false, false, false, false, true, true, true]);
            check('and five of them are written down for it: ' . json_encode([$isOpen, $nth]), [$notes->writes, count($notes->get('street')['by'])], [5, 1]);
        }
    }
}
$street = new Street($notes = new Memory($now), $now);
for ($visit = 0; $visit < 9; $visit++) {
    $street->whose('', ['user-agent' => "Mozilla/5.0 (Macintosh) Chrome/$visit"] + $person);
}
check('of somebody who comes from no address at all nothing is', $notes->writes, 0);

// ---- where it only watches

[$site, $notes] = $shopInTheStreet(false, ['hunt' => 'watch']);
$site->ask('203.0.113.9', $trick, $python);
check('nobody is held where it only watches, and so nothing is written down of it', [$site->ask('203.0.113.9', '/api/products', $via + $python), $notes->writes], ['shop', 0]);
