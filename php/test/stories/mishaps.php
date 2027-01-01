<?php
// Whoever is turned away through no fault of their own: a partner's system, somebody who writes a program for the website, an old app, and whoever
// comes by while a new version of the website is broken. Who is held for that, and for how long, is played for both languages (vectors.mjs, "mishaps"). This
// is what PHP has of its own in it: how little of it is written down, and how seldom, and what the service is told.

namespace Cantic\Maze;

$clock = 1800000000;
$isBroken = false;
/** A shop that has nothing under its API but a basket, and nothing at all while it is broken. */
$says = static function (string $path) use (&$isBroken): array {
    return $isBroken || strpos($path, '/api/old-') === 0 || strpos($path, '/api/articles/') === 0 ? [404, ['error' => 'Not found.']] : [200, ['ok' => true]];
};
$oldApp = ['user-agent' => 'ShopApp/1.2 (Android 9)', 'cookie' => 'session=of-ana', 'host' => 'shop.example.com'];
$gone = ['/api/old-news', '/api/old-badges', '/api/old-tips', '/api/old-polls'];
/** What is kept of one kind, by how its names begin. */
$keptAs = static function (object $site, string $kind): array {
    return array_map(static function (array $entry): array {
        return $entry[1];
    }, array_intersect_key($site->store->kept, array_flip(preg_grep("/^$kind-/", array_map('strval', array_keys($site->store->kept))))));
};

// ---- what an old app asks for every morning

$site = $shop(null, [], $says);
/** The app is opened: how much is written for it. */
$opened = static function () use (&$site, $gone, $oldApp): int {
    $before = $site->store->writes;
    foreach ($gone as $address) {
        $site->ask('198.51.100.40', $address, $oldApp);
    }
    return $site->store->writes - $before;
};
$opened();
$clock += 1300;
check('that an app asked for what is gone is written down once in an hour, beside what is counted anyway', [$opened(), count($keptAs($site, 'b'))], [12, 4]);
$clock += 3600;
check('and once more in the next', [$opened(), array_unique(array_map(static function (array $one): int {
    return count($one['hours']);
}, array_values($keptAs($site, 'b'))))], [16, [2]]);
$clock += 3600;
check('in the third it is a habit, and which hours those were is forgotten', [$opened(), array_unique(array_map('array_keys', array_values($keptAs($site, 'b'))), SORT_REGULAR)], [16, [['until']]]);
$clock += 700;
check('from then on it is written down once a day that it goes on', $opened(), 12);
$clock += 25 * 3600;
$first = $opened();
$clock += 700;
check('no sooner', [$first, $opened()], [16, 12]);
check('of what an address is called, and of who asked, there is nothing in it but a few letters', preg_match('~api|old|198\.|ShopApp|session|ana~', (string) json_encode([array_keys($keptAs($site, 'b')), $keptAs($site, 'b')])), 0);
$clock += 9 * 86400;
$site->ask('198.51.100.40', '/', $oldApp);
check('a week after the last time nothing is known of it any more', $site->store->get((string) array_key_first($keptAs($site, 'b'))), null);

$site = $shop(null, [], $says);
for ($number = 0; $number < 40; $number++) {
    $site->ask('198.51.100.40', "/api/articles/$number", ['x-api-key' => 'partner-7f3a91c2'] + $oldApp);
}
check('of a partner\'s system that looks up what is not there yet as little is written down as if it had asked for one thing, and it is held for none', [count($keptAs($site, 'b')), count($keptAs($site, 'o')), $keptAs($site, 'h')], [1, 1, []]);

// ---- whoever comes by while the website is broken

$low = ['user-agent' => 'python-requests/2.32', 'cookie' => 'session=low', 'host' => 'shop.example.com'];
$parts = ['/api/part-a', '/api/part-b', '/api/part-c', '/api/part-d', '/api/part-e', '/api/customers/ana-ruiz/part'];
$breaks = static function (object $site, array $from) use (&$isBroken, $parts, $low): void {
    $isBroken = true;
    foreach ($from as $address) {
        foreach ($parts as $part) {
            $site->ask($address, $part, $low);
        }
    }
    $isBroken = false;
};
$site = $shop(['doors' => ['knows' => true, 'settled' => false]], [], $says);
$breaks($site, ['192.0.2.1']);
check('the first looks like somebody who guesses', $site->ask('192.0.2.1', '/api/cart', $low), 'plugin');
$holds = $keptAs($site, 'h');
check('what each of its names is held for is a few letters for each address, and the address without anybody\'s name', array_unique(array_map(static function (array $hold): string {
    return implode(' ', array_map(static function (string $letters, string $address): string {
        return (preg_match('/^[0-9a-f]{20}$/D', $letters) === 1 ? '' : "$letters=") . $address;
    }, array_keys(reset($hold['grounds'])['of']), reset($hold['grounds'])['of'])) . ', of which ' . reset($hold['grounds'])['least'];
}, array_values($holds))), ['/api/part-a /api/part-b /api/part-c /api/part-d /api/part-e, of which 5']);
$site->told = [];
$breaks($site, ['192.0.2.2', '192.0.2.3']);
$site->told = [];
check('once others were told the same it is let go with its next request', $site->ask('192.0.2.1', '/api/cart', $low), 'shop');
$let = $site->told[0][1] ?? [];
check('and the service hears of that, and why, so that no other copy of the plugin holds it', [$let['letIn'] ?? null, $let['over'] ?? null, $let['held'] ?? null, $let['tripped'] ?? null, isset($keptAs($site, 'h')["h-{$let['visitor']}"])], [true, true, false, [], false]);
$site->told = [];
$site->ask('192.0.2.1', '/api/cart', $low);
check('once', $site->told, []);
$site = $shop(['doors' => ['knows' => true], 'lets' => false], [], $says);
$breaks($site, ['192.0.2.1', '192.0.2.2', '192.0.2.3']);
$site->told = [];
check('one that does not know the word is told nothing', [$site->ask('192.0.2.1', '/api/cart', $low), $site->told], ['shop', []]);
// One from before does not know that anybody is let go for this, and refuses a message with a word in it that is new to it.
$site = $shop(['doors' => ['knows' => true]], [], $says);
$breaks($site, ['192.0.2.1', '192.0.2.2', '192.0.2.3']);
$site->told = [];
check('nor is the word said to one from before', [$site->ask('192.0.2.1', '/api/cart', $low), array_key_exists('over', $site->told[0][1] ?? ['over' => 1]), $site->told[0][1]['letIn'] ?? null], ['shop', false, true]);

// Whom the service lists because another copy holds them, this one only lets go for what it saw itself.
$site = $shop(['doors' => ['knows' => true]], [], $says);
$breaks($site, ['192.0.2.1']);
$names = preg_replace('/^h-/', '', array_map('strval', array_keys($keptAs($site, 'h'))));
$site->store->change('pack', static function (array $pack) use ($names): array {
    return ['held' => array_fill_keys($names, 1799999990), 'heldFrom' => array_fill_keys($names, 1799999990)] + $pack;
}, 3600);
check('on the list as well', $site->ask('192.0.2.1', '/api/cart', $low), 'plugin');
$breaks($site, ['192.0.2.2', '192.0.2.3']);
check('and let go on both', $site->ask('192.0.2.1', '/api/cart', $low), 'shop');

// One that signs in is let go as ever, and the service is told no more than that.
$site = $shop(['doors' => ['knows' => true]], [], $says);
$breaks($site, ['192.0.2.1']);
$site->told = [];
$site->ask('192.0.2.1', '/api/login', $low, 'POST', '{"email":"ana@mail.net","password":"x"}');
check('whoever signs in is let go for that, and not because the website was at fault', [array_key_exists('over', $site->told[0][1]), $site->told[0][1]['letIn']], [false, true]);

// ---- what is held for more than one reason, or by an older version of the plugin

$holding = static function (array $hold) use ($now, $shop, $says, $breaks, $low, $keptAs): string {
    $site = $shop(null, [], $says);
    $breaks($site, ['192.0.2.1']);
    foreach (array_keys($keptAs($site, 'h')) as $name) {
        $site->store->change((string) $name, static function (array $kept) use ($hold): array {
            return $hold + $kept;
        }, 3600);
    }
    $breaks($site, ['192.0.2.2', '192.0.2.3']);
    return $site->ask('192.0.2.1', '/api/cart', $low);
};
$nothingElse = ['of' => ['0123456789abcdef0123' => ''], 'least' => 1];
check('one reason that still stands is enough', [$holding([]), $holding(['grounds' => ['t-one' => $nothingElse]]), $holding(['grounds' => ['t-one' => $nothingElse, 't-two' => $nothingElse]])], ['shop', 'plugin', 'plugin']);
$site = $shop(null, [], $says);
$breaks($site, ['192.0.2.1']);
foreach (array_keys($keptAs($site, 'h')) as $name) {
    $site->store->change((string) $name, static function (array $kept): array {
        unset($kept['grounds']);
        return $kept;
    }, 3600);
}
$breaks($site, ['192.0.2.2', '192.0.2.3']);
check('of one that an older version held nobody knows why: that goes on until its time is over', $site->ask('192.0.2.1', '/api/cart', $low), 'plugin');

// ---- a colleague with the very same browser

$isBroken = false;
$office = ['user-agent' => 'Mozilla/5.0 (Windows NT 10.0) Chrome/143', 'sec-fetch-site' => 'same-origin', 'sec-fetch-mode' => 'cors', 'sec-fetch-dest' => 'empty', 'accept-language' => 'en', 'host' => 'shop.example.com'];
[$luis, $ana] = [['cookie' => 'session=good-luis'] + $office, ['cookie' => 'session=good-ana'] + $office];
/** A shop with a page for whoever is signed in, and one for everybody. */
$opens = static function (string $path, string $query, bool $isSignedIn): array {
    return in_array($path, ['/api/me', '/account'], true) ? [$isSignedIn ? 200 : ['/api/me' => 401, '/account' => 302][$path], []] : (strpos($path, '/api/gone-') === 0 ? [404, []] : [200, ['ok' => true]]);
};
/** Somebody asks for so much that is not there that they are held. */
$looksOdd = static function (object $site, array $who, string $mark = ''): void {
    foreach (range('a', 'p') as $letter) {
        $site->ask('192.0.2.82', "/api/gone-$mark$letter", $who);
    }
};
$inOffice = static function (bool $hears, array $options = []) use ($shop, $opens, $looksOdd, $luis): object {
    $site = $shop(['doors' => ['knows' => true]], $options, $opens);
    $site->hears = $hears;
    $looksOdd($site, $luis);
    [$site->told, $site->asked] = [[], []];
    return $site;
};
$site = $inOffice(true);
$shown = array_column($keptAs($site, 'h'), 'shown');
check('of whoever is held it is written down which sign-in was shown, by five letters, and of what it is no word', [count($shown), preg_match('/^[0-9a-f]{5}$/D', implode(' ', array_unique(array_merge(...$shown)))), strpos((string) json_encode($site->store->kept), 'luis')], [1, 1, false]);
check('whoever did it stays held, and nobody is asked anything for that', [$site->ask('192.0.2.82', '/api/me', $luis), $site->asked], ['plugin', []]);
check('their colleague is let go by a sign-in of their own, where the website gives a stranger nothing. It is asked that once', [$site->ask('192.0.2.82', '/api/me', $ana), $site->asked, $site->ask('192.0.2.82', '/api/news', $ana), $keptAs($site, 'h')], ['shop', ['/api/me'], 'shop', []]);
check('and so is the service told, once', array_column(array_filter(array_column($site->told, 1), static function (array $one): bool {
    return isset($one['letIn']);
}), 'letIn'), [true]);
$looksOdd($site, $luis, 'again-');
check('from then on it is known that the website turns strangers away there', [$site->ask('192.0.2.82', '/api/me', $luis), $site->ask('192.0.2.82', '/api/me', $ana), $site->asked], ['plugin', 'shop', ['/api/me']]);

$site = $inOffice(true);
check('where a stranger is given the same it says nothing of a sign-in, and is not asked again either', [$site->ask('192.0.2.82', '/api/news', $ana), $site->ask('192.0.2.82', '/api/news', $ana), $site->asked], ['plugin', 'plugin', ['/api/news']]);
check('nor does one that the website does not take', [$site->ask('192.0.2.82', '/api/me', ['cookie' => 'session=made-up'] + $office), $site->ask('192.0.2.82', '/api/me', ['cookie' => 'session=made-up'] + $office), count($keptAs($site, 'h'))], ['shop', 'shop', 1]);
check('a page that sends strangers on to the sign-in is as good', $site->ask('192.0.2.82', '/account', $ana), 'shop');
$site = $inOffice(true);
check('what is sent is not sent on for that, and what could be read as another host is never asked for', [$site->ask('192.0.2.82', '/api/me', $ana, 'POST', '{}'), $site->ask('192.0.2.82', '//api/me', $ana), $site->asked], ['plugin', 'plugin', []]);

// On many a host a website cannot ask itself anything.
$site = $inOffice(false);
$site->ask('192.0.2.82', '/api/me', $ana);
check('where the website cannot be asked, it is known once a stranger was turned away there', [$site->ask('192.0.2.82', '/api/me', $ana), $site->ask('198.51.100.30', '/api/me', ['host' => 'shop.example.com', 'user-agent' => 'ShopApp/4.2 (Android)']), $site->ask('192.0.2.82', '/api/me', $ana)], ['plugin', 'shop', 'shop']);

$site = $inOffice(true);
$times = [];
for ($time = 0; $time < 7; $time++) {
    $clock += 11;
    $times[] = $site->ask('192.0.2.82', '/api/me', $ana);
    $looksOdd($site, $luis, "$time-");
}
check('five times in an hour', $times, ['shop', 'shop', 'shop', 'shop', 'shop', 'plugin', 'plugin']);
$site = $inOffice(true);
$times = [];
for ($time = 0; $time < 7; $time++) {
    $times[] = $site->ask('192.0.2.82', '/api/me', $ana);
    $looksOdd($site, $luis, "$time-");
}
check('of which what a page asks for all at once is one', [array_unique($times), array_column($keptAs($site, 'y'), 'count')], [['shop'], [1]]);
$site = $inOffice(true);
foreach (array_keys($keptAs($site, 'h')) as $name) {
    $site->store->change((string) $name, static function (array $kept): array {
        return array_diff_key($kept, ['shown' => true, 'isForMissing' => true]);
    }, 3600);
}
check('of one that an older version held nobody knows what was shown', $site->ask('192.0.2.82', '/api/me', $ana), 'plugin');

// WordPress can tell itself who is signed in, before it answers.
$isRight = null;
$words = 0;
$inWordPress = ['isSignedIn' => static function () use (&$isRight, &$words): bool {
    $words++;
    return $isRight;
}];
foreach ([true, false] as $isRight) {
    [$site, $words] = [$inOffice(true, $inWordPress), 0];
    $waits = [];
    foreach ([$ana, $luis, $office] as $who) {
        $waits[] = $site->maze()->awaitsWord(new Request('GET', '/', $who, '192.0.2.82'));
    }
    check('where the website can say so at once it is asked of nobody but a colleague who is held, at whatever address: ' . ($isRight ? 'right' : 'wrong'), [$waits, $words, $site->ask('192.0.2.82', '/api/news', $ana), $words, count($keptAs($site, 'h')), $site->ask('192.0.2.82', '/pricing?x=1', $ana)], [[true, false, false], 0, $isRight ? 'shop' : 'plugin', 1, $isRight ? 0 : 1, $isRight ? 'shop' : 'plugin']);
}
$words = 0;
$site = $shop(['doors' => ['knows' => true]], $inWordPress, $opens);
check('and never of whoever is not held', [$site->ask('192.0.2.82', '/api/news', $ana), $site->maze()->awaitsWord(new Request('GET', '/', $ana, '192.0.2.82')), $words], ['shop', false, 0]);

// ---- a system with a key of its own

$content = static function (string $path, string $query, bool $isSignedIn): array {
    return $query !== 'key=right' ? [401, []] : (strpos($path, '/api/content/slug/') === 0 ? [404, []] : [200, [['id' => 1, 'title' => 'Hello']]]);
};
foreach (['node' => 1, 'GardenShop/2' => 0] as $agent => $isKept) {
    $site = $shop(['doors' => ['knows' => true]], [], $content);
    $site->hears = true;
    $frontEnd = ['user-agent' => $agent, 'host' => 'shop.example.com'];
    $said = [];
    for ($round = 0; $round < 4; $round++) {
        foreach (['users', 'admin', 'config', 'backups', 'exports', 'logs', 'test', 'debug', 'staging', 'login', 'settings', 'keys'] as $guess) {
            $said[$site->ask('192.0.2.80', "/api/content/slug/$guess" . str_repeat('-x', $round) . '?key=right', $frontEnd)] = true;
        }
        $said[$site->ask('192.0.2.80', '/api/content?key=right', $frontEnd)] = true;
    }
    check("is let go by its key, and from then on known by it, however much its visitors ask for that is not there: $agent", [array_keys($said), count($keptAs($site, 'y'))], [['shop'], 0]);
    check('of a tool that is written down, and of anything else for ten minutes, by a few letters: ' . $agent, [count($keptAs($site, 'k')), strpos((string) json_encode($site->store->kept), 'right')], [$isKept, false]);
}

// ---- a front end without any key

$garden = static function (string $path): array {
    return preg_match('~^/(?:api/(?:products|menu|search|orders)|content/menu)$~D', $path) === 1 ? [200, ['ok' => true]] : (strpos($path, '/api') === 0 || strpos($path, '/content') === 0 ? [404, []] : [200, 'a page']);
};
$places = ['admin', 'login', 'config', 'backups', 'users', 'debug', 'staging', 'console', 'setup', 'private', 'logs', 'internal'];
$node = ['user-agent' => 'node', 'host' => 'shop.example.com'];
/** What becomes of a program, and what is kept of it by its name: whoever comes by it goes to a place for staff now and then. */
$passesOn = static function (object $site, array $looks, int $times = 1) use ($places): array {
    $said = [];
    foreach ($places as $place) {
        $site->ask('192.0.2.90', "/api/blog/$place", $looks);
        for ($time = 0; $time < $times; $time++) {
            $said[$site->ask('192.0.2.90', '/api/menu', $looks)] = true;
        }
        $said[$site->ask('192.0.2.90', '/api/orders', $looks, 'POST', '{"name":"Anna O\'Hara","note":"The blue one; not the red."}')] = true;
    }
    return array_keys($said);
};
$site = $shop(['doors' => ['knows' => true]], [], $garden);
check('goes on getting what anybody does, and passing on its visitors\' orders, though one after the other goes to a place for staff', [$passesOn($site, $node), count($keptAs($site, 'h')) > 0], [['shop'], true]);
$tallies = $keptAs($site, 't');
check('of it is kept how much it was given, how much was not there, and that it was data, and no page', [array_map('array_sum', array_column($tallies, 'had')), array_unique(array_column($tallies, 'data')), array_column($tallies, 'page')], [[36, 36], ['tool'], []]);
check('nothing that it asked for is in clear in that', preg_match('~blog|admin|Hara~', (string) json_encode(array_map(static function (array $tally): array {
    return array_diff_key($tally, ['missing' => true, 'served' => true]);
}, $tallies))), 0);
$site = $shop(['doors' => ['knows' => true]], [], $garden);
for ($time = 0; $time < 30; $time++) {
    $site->ask('192.0.2.90', '/api/menu', $node);
}
$clock += 9 * 3600;
$atNight = static function (array $looks) use (&$site, $places): string {
    foreach ($places as $place) {
        $site->ask('192.0.2.90', "/api/blog/$place", $looks);
    }
    return $site->ask('192.0.2.90', '/api/menu', $looks) . ' ' . $site->ask('192.0.2.90', '/api/orders', $looks, 'POST', '{"name":"Ana"}');
};
check('also when a scanner is all that came by it for nine hours', $atNight($node), 'shop shop');
$clock += 49 * 3600;
// What somebody sends who is only held for this may be their sign-in: it gets there three times in an hour.
check('two days after the last time nothing is known of it any more', $atNight($node), 'plugin shop');
$site = $shop(['doors' => ['knows' => true]], [], $garden);
$site->ask('192.0.2.90', '/', $node);
$passesOn($site, $node);
check('something that reads pages is none', [$site->ask('192.0.2.90', '/api/menu', $node), $site->ask('192.0.2.90', '/api/orders', $node, 'POST', '{"name":"Ana"}')], ['plugin', 'plugin']);
$site = $shop(['doors' => ['knows' => true]], [], $garden);
foreach ($places as $place) {
    array_map(static function (string $target) use ($site, $node): void {
        $site->ask('192.0.2.90', $target, $node);
    }, ['/content/menu', "/api/blog/$place"]);
}
check('where data does not stand under an API it is known by what it was given', [count($keptAs($site, 'h')) > 0, $site->ask('192.0.2.90', '/content/menu', $node), $site->ask('192.0.2.90', '/content/other', $node), $site->ask('192.0.2.90', '/pricing', $node)], [true, 'shop', 'shop', 'shop']);
$site = $shop(['doors' => ['knows' => true]], [], $garden);
$passesOn($site, $node);
check('a trick in an order goes no further', $site->ask('192.0.2.90', '/api/orders', $node, 'POST', '{"email":"1\' OR \'1\'=\'1"}'), 'plugin');
$clock = 1800000000;

// A WordPress in a folder of its host, "example.com/blog": its articles stand right in that folder, as they do at the top of any other.
$inFolder = static function (string $path): array {
    $isData = strpos($path, '/wp-json/') !== false;
    $isThere = in_array($path, ['/blog/', '/blog/red-bike/', '/blog/oak-chair/', '/blog/ash-table/', '/blog/wp-json/wp/v2/menu', '/blog/wp-json/shop/v1/basket'], true);
    return [$isThere ? 200 : 404, $isData ? ['ok' => $isThere] : '<h1>Garden chairs</h1>'];
};
$walks = static function (array $folders, bool $readsThem) use ($shop, $inFolder, $browser): string {
    $site = $shop(['doors' => ['knows' => true]], ['kind' => 'wordpress', 'folders' => $folders], $inFolder);
    $scanner = ['user-agent' => 'python-requests/2.32'];
    foreach (['red-bike', 'oak-chair', 'ash-table'] as $post) {
        $site->ask($readsThem ? '192.0.2.91' : '198.51.100.91', "/blog/$post/", $readsThem ? $scanner : $browser);
    }
    foreach (range('a', 't') as $letter) {
        $site->ask('192.0.2.91', "/blog/backup-$letter/", $scanner);
    }
    return $site->ask('192.0.2.91', '/blog/red-bike/', $scanner);
};
check('whoever asks for one missing page after another in the folder that is all of a website is held, whoever read three articles before', [$walks(['/blog'], false), $walks(['/blog'], true)], ['plugin', 'plugin']);
check('where that folder is one of several it is a shelf: such a name was looked up there', [$walks([], false), $walks([], true)], ['shop', 'shop']);
$site = $shop(['doors' => ['knows' => true]], ['kind' => 'wordpress', 'folders' => ['/blog']], $inFolder);
$went = [];
foreach ($places as $place) {
    $site->ask('192.0.2.92', "/blog/wp-json/wp/v2/posts/$place", $node);
    $went[] = $site->ask('192.0.2.92', '/blog/wp-json/wp/v2/menu', $node) . ' ' . $site->ask('192.0.2.92', '/blog/wp-json/shop/v1/basket', $node, 'POST', '{"name":"Ana"}');
}
check('and a front end in front of such a website goes on', array_values(array_unique($went)), ['shop shop']);
check('whose posts somebody asks for is no key of theirs', array_map(static function (string $query): bool {
    return Signs::isNobodys([], $query);
}, ['author=7', 'author_name=ana', 'post_author=7', 'auth=7', 'authorization=x', 'authorisation=x', 'authority=x']), [true, true, true, false, false, false, false]);

// ---- five hundred sign-ins that ran out

$site = $shop(['doors' => ['knows' => true]], [], static function (): array {
    return [401, []];
});
$runOut = static function (int $from, int $most) use (&$site, $office): int {
    $refused = 0;
    for ($number = $from; $number < $from + $most; $number++) {
        $refused += $site->ask('192.0.2.91', '/api/me', ['cookie' => "session=friday-$number"] + $office) === 'shop' ? 1 : 0;
    }
    return $refused;
};
check('a large company on a Monday morning is let sign in, and somebody who tries more than that is not', [$runOut(0, 499), $runOut(499, 40) <= 1], [499, true]);
check('of each it is five letters that are kept meanwhile, for ten minutes', (static function () use ($shop, &$site, $runOut, $keptAs): array {
    $site = $shop(['doors' => ['knows' => true]], [], static function (): array {
        return [401, []];
    });
    $runOut(0, 400);
    $kept = array_column($keptAs($site, 't'), 'ranOut');
    return [array_map('count', $kept), strlen((string) json_encode($kept[0])) < 8000];
})(), [[400, 400], true]);

// ---- things that anybody is given by their names

$site = $shop(null, [], static function (string $path): array {
    return strpos($path, '/none-') === false ? [200, ['ok' => true]] : [404, []];
});
$reads = static function (array $targets, string $from = '198.51.100.7') use (&$site, $office): int {
    $before = $site->store->writes;
    foreach ($targets as $target) {
        $site->ask($from, $target, $office);
    }
    return $site->store->writes - $before;
};
check('what anybody would try is none of many, wherever it stands', $reads(['/blog/prices', '/blog/archive', '/blog/order-items', '/blog/users-2']), 0);
check('three things with names of their own make a shelf, and from then on nothing is written for it', [$reads(['/blog/oak-a', '/blog/oak-a', '/blog/oak-b']), $reads(['/blog/oak-c']), $reads(['/blog/oak-d', '/blog/oak-e', '/blog/oak-a'])], [2, 1, 0]);
check('what is written of it is a few letters for the folder, and until when. Of whoever read it there is nothing', [preg_match('/^\{"[0-9a-f]{10}":\[\d{10}\]\}$/D', (string) json_encode($site->store->get('shelves'))), array_values(preg_grep('/^house-/', array_keys($site->store->kept), PREG_GREP_INVERT))], [1, ['shelves']]);
$reads(['/', '/oak-a', '/oak-b', '/oak-c', '/api/oak-a', '/api/oak-b', '/api/oak-c']);
foreach (['oak-a', 'oak-b', 'oak-c'] as $name) {
    $site->ask('198.51.100.7', "/account/$name", $ana);
}
check('what stands at the very top is on none, nor what is right under the API, nor what somebody is given who shows a sign-in', count($site->store->get('shelves')), 1);
$folders = static function (int $from, int $most): array {
    return array_map(static function (int $number): string {
        return "/2026/$number/oak-a";
    }, range($from, $from + $most - 1));
};
$reads($folders(1, 150));
check('there are a hundred at most, and whoever comes for others makes nobody write', [count($site->store->get('shelves')), $reads($folders(200, 50))], [100, 0]);
$clock += 25 * 3600;
check('one that did not get its three within a day makes room, and the others stay for a month', [$reads(['/new/oak-a']), count($site->store->get('shelves')), $reads(['/blog/oak-f'])], [1, 2, 0]);
$clock += 31 * 86400;
check('and no longer', $reads(['/blog/oak-g']), 1);
$clock = 1800000000;
// In WordPress's API what stands right behind a version is a word that anybody would try, and what stands below that is one of many.
$site = $shop(['doors' => ['knows' => true]], ['kind' => 'wordpress', 'api' => ['/wp-json/']], static function (string $path): array {
    return preg_match('~/(?:posts|pages|tags|hello-\w)$~D', $path) === 1 ? [200, ['ok' => true]] : [404, []];
});
$tries = static function (string $folder) use (&$site): array {
    $said = [];
    foreach (['posts', 'pages', 'tags', 'hello-a', 'hello-b', 'hello-c'] as $name) {
        $site->ask('198.51.100.7', "$folder/$name", ['user-agent' => 'ShopApp/4.2 (Android)', 'host' => 'shop.example.com']);
    }
    foreach (range('a', 'p') as $guess) {
        $said[] = $site->ask('203.0.113.44', "$folder/guess-$guess", ['user-agent' => 'ShopApp/4.2 (Android)', 'host' => 'shop.example.com']);
    }
    return array_values(array_unique($said));
};
check('in WordPress a route is none of many', [$tries('/wp-json/wp/v2/posts'), $tries('/wp-json/wp/v2')], [['shop'], ['shop', 'plugin']]);
$isBroken = false;
$clock = 1800000000;
