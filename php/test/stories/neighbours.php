<?php
// Several people behind one network address, and among them something that goes by another browser's name with every
// request. Only all of them taken together show that. Whoever was there while it was counted, and was turned away nowhere,
// has nothing to do with it.

namespace Cantic\Decoy;

$clock = 1798000000;
$store = new Memory($now);
$options = ['key' => $vectors['siteKey'], 'connected' => true, 'send' => $service, 'freshRules' => false];
(new Decoy($store, $options, $now))->refresh();
/** What a browser asks for: who answers it, the website or the plugin. */
$asks = static function (string $browser, string $target, int $status, string $cookie = '') use ($store, $options, $now): string {
    $decoy = new Decoy($store, $options, $now);
    $request = new Request('GET', $target, array_filter(['host' => 'shop.example.com', 'user-agent' => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0 $browser", 'accept-language' => 'en-GB', 'sec-fetch-site' => 'same-origin', 'sec-fetch-mode' => 'cors', 'sec-fetch-dest' => 'empty', 'cookie' => $cookie]), '203.0.113.9');
    $outcome = $decoy->handle($request);
    if ($outcome === null) {
        $decoy->answered($request, $status);
    }
    return $outcome === null ? 'website' : 'plugin';
};
$letters = 'abcdefghijklmnopqrstuvwxyz';
$hunts = static function (int $number) use ($asks, $letters): string {
    return $asks("face/$number", '/api/thing-' . $letters[$number % 26] . $letters[intdiv($number, 26)], 404);
};
$hunts(0);
$clock += 1;
foreach (['ana', 'ben'] as $colleague) {
    check("$colleague is there while it is counted", $asks($colleague, '/account', 200, 'session=good'), 'website');
}
check('and so is somebody who follows a link that leads nowhere', $asks('eva', '/old-page', 404, 'session=good'), 'website');
$clock += 1;
$held = 0;
for ($number = 1; $number < 60 && $held === 0; $number++) {
    $clock += $number % 5 === 0 ? 1 : 0;
    $held = $hunts($number) === 'plugin' ? $number : 0;
}
check('all browsers there are held once it adds up', $held > 10 && $held <= 40, true);
$clock += 60;
check('Ana stays signed in', $asks('ana', '/account', 200, 'session=good'), 'website');
check('and Ben does', $asks('ben', '/account', 200, 'session=good'), 'website');
check('whoever was turned away there has to sign in again', $asks('eva', '/account', 200, 'session=good'), 'plugin');
check('and so has whoever only comes now', $asks('new', '/account', 200, 'session=good'), 'plugin');
check('a name that it went by before is no use to it', $hunts(3), 'plugin');
check('and one that asks for what is not there is a name less', [$asks('ben', '/api/nothing-x', 404), $asks('ben', '/account', 200)], ['website', 'plugin']);
$clock += 3700;
check('an hour later it is over for everybody', [$asks('new', '/account', 200), $asks('eva', '/account', 200)], ['website', 'website']);
$clock = 0;
