<?php
// What an owner has set (Settings.php), in all the ways in which somebody writes such a file, and what becomes of a mistake in it. And the log in which they read of that (Log.php).

namespace Cantic\Maze;

$settingsAt = sys_get_temp_dir() . '/maze-settings-' . bin2hex(random_bytes(4));
mkdir($settingsAt);
/** What counts in the end: of a file with this in it, of what the environment says, and of the file with the number. */
$setBy = static function (?string $text, array $environment = [], ?string $number = null) use ($settingsAt): array {
    [$file, $numbers] = ["$settingsAt/cantic-maze-" . substr(hash('sha256', (string) $text), 0, 12) . '.php', "$settingsAt/site-key-" . substr(hash('sha256', (string) $number), 0, 12) . '.php'];
    $text === null || file_put_contents($file, $text);
    $number === null || file_put_contents($numbers, $number);
    [$is, $wrong] = Settings::of($text === null ? "$settingsAt/none.php" : $file, $number === null ? "$settingsAt/none.php" : $numbers, static function (string $name) use ($environment): string {
        return $environment[$name] ?? '';
    });
    return [$is, str_replace($text === null ? "\0" : $file, 'FILE', $wrong)];
};
$nothingSet = ['isAttacker' => null, 'log' => false, 'key' => '', 'endpoint' => '', 'folder' => '', 'freshRules' => true, 'never' => [], 'tripwires' => [], 'sessionCookies' => [], 'scanners' => [], 'proxies' => null, 'hunt' => null];

check('without a file and without a word nothing is set', $setBy(null), [$nothingSet, '']);
check('an empty list says no more', $setBy('<?php return [];'), [$nothingSet, '']);
check('what the environment says', $setBy(null, ['CANTIC_SITE_KEY' => 'cs_1', 'CANTIC_ENDPOINT' => 'https://maze.example', 'CANTIC_FOLDER' => '/var/keep', 'CANTIC_NEVER' => '/a/, /b/', 'CANTIC_TRIPWIRES' => '/old/', 'CANTIC_SESSION_COOKIES' => 'sid', 'CANTIC_SCANNERS' => '192.0.2.1', 'CANTIC_TRUST_PROXY' => '2', 'CANTIC_HUNT' => 'watch', 'CANTIC_LOG' => '1']), [['isAttacker' => null, 'log' => true, 'key' => 'cs_1', 'endpoint' => 'https://maze.example', 'folder' => '/var/keep', 'freshRules' => true, 'never' => ['/a/', '/b/'], 'tripwires' => ['/old/'], 'sessionCookies' => ['sid'], 'scanners' => ['192.0.2.1'], 'proxies' => 2, 'hunt' => 'watch'], '']);
check('the file goes first, and what it leaves out or leaves empty comes from the environment', array_intersect_key($setBy("<?php return ['hunt' => 'on', 'key' => '', 'never' => ['/a/']];", ['CANTIC_HUNT' => 'off', 'CANTIC_SITE_KEY' => 'cs_1', 'CANTIC_NEVER' => '/b/', 'CANTIC_TRUST_PROXY' => '1'])[0], ['hunt' => 1, 'key' => 1, 'never' => 1, 'proxies' => 1]), ['key' => 'cs_1', 'never' => ['/a/'], 'proxies' => 1, 'hunt' => true]);
check('the number that somebody else put beside the plugin comes after both', [$setBy(null, [], "<?php return ['key' => 'cs_2'];")[0]['key'], $setBy("<?php return ['key' => 'cs_3'];", [], "<?php return ['key' => 'cs_2'];")[0]['key'], $setBy(null, ['CANTIC_SITE_KEY' => 'cs_1'], "<?php return ['key' => 'cs_2'];")[0]['key']], ['cs_2', 'cs_3', 'cs_1']);

foreach (['alone', 'cs_alone', 'ALONE', 'alone:what the owner added'] as $word) {
    check("$word in the environment goes before the number in the file: who wants the website to ask nobody is not signed up by it", $setBy("<?php return ['key' => 'cs_3'];", ['CANTIC_SITE_KEY' => $word])[0]['key'], 'alone');
    check("$word in the file as well, before the number in the environment", $setBy("<?php return ['key' => '$word'];", ['CANTIC_SITE_KEY' => 'cs_1'], "<?php return ['key' => 'cs_2'];")[0]['key'], 'alone');
}
check('a number is no such word for beginning like one', $setBy(null, ['CANTIC_SITE_KEY' => 'cs_alonely'])[0]['key'], 'cs_alonely');
foreach (["'freshRules' => false" => false, "'fresh_rules' => 'off'" => false, "'CANTIC_FRESH_RULES' => 'no'" => false, "'freshRules' => 0" => false, "'freshRules' => true" => true, "'freshRules' => null" => true, "'never' => []" => true] as $line => $takes) {
    check("whether it takes the newest rules by itself, with $line", $setBy("<?php return [$line];"), [array_merge($nothingSet, ['freshRules' => $takes]), '']);
}

// ---- the lock

foreach ([
    "'on'" => true, "'ON'" => true, "' on '" => true, 'true' => true, '1' => true, "'1'" => true, "'yes'" => true, "'lock'" => true, "'block'" => true, "'enabled'" => true,
    "'off'" => false, "'Off'" => false, 'false' => false, '0' => false, "'0'" => false, "'no'" => false, "'false'" => false, "'watch'" => 'watch', "'Watch'" => 'watch', 'null' => null, "''" => null,
] as $word => $counts) {
    check("the lock as $word", $setBy("<?php return ['hunt' => $word];"), [array_merge($nothingSet, ['hunt' => $counts]), '']);
}
$noSuchWord = 'is set to "silent", which it does not know. Set it to on, watch or off.';
foreach (['CANTIC_HUNT' => $setBy(null, ['CANTIC_HUNT' => 'silent']), "'hunt' in cantic-maze" => $setBy("<?php return ['hunt' => 'silent'];")] as $where => [$is, $wrong]) {
    check("a word that it does not know has it only watch, and says so: $where", [$is['hunt'], strncmp($wrong, $where, strlen($where)), substr($wrong, -strlen($noSuchWord))], ['watch', 0, $noSuchWord]);
}
check('a list in the place of a word is no word either', [$setBy("<?php return ['hunt' => ['on']];")[0]['hunt'], strpos($setBy("<?php return ['hunt' => ['on']];")[1], '"array"') > 0], ['watch', true]);

// ---- by other names, and in other ways

foreach (['hunt', 'Hunt', 'HUNT', 'CANTIC_HUNT', 'cantic_hunt'] as $name) {
    check("the lock by the name $name", $setBy("<?php return ['$name' => 'watch'];"), [array_merge($nothingSet, ['hunt' => 'watch']), '']);
}
foreach (['key', 'siteKey', 'site_key', 'site-key', 'CANTIC_SITE_KEY'] as $name) {
    check("the number by the name $name", $setBy("<?php return ['$name' => ' cs_1 '];"), [array_merge($nothingSet, ['key' => 'cs_1']), '']);
}
foreach (['proxies', 'trustProxy', 'trust_proxy', 'CANTIC_TRUST_PROXY'] as $name) {
    check("the servers in front by the name $name", $setBy("<?php return ['$name' => 2];"), [array_merge($nothingSet, ['proxies' => 2]), '']);
}
foreach (['2' => 2, "'2'" => 2, "' 2 '" => 2, 'true' => 1, "'true'" => 1, "'yes'" => 1, '0' => 0, "'0'" => 0, 'false' => 0, "'no'" => 0, 'null' => null, "''" => null, "'two'" => null, '-1' => null, "'1.5'" => null] as $word => $counts) {
    check("so many servers in front: $word", $setBy("<?php return ['proxies' => $word];")[0]['proxies'], $counts);
}
foreach (['sessionCookies', 'session_cookies', 'SessionCookies', 'CANTIC_SESSION_COOKIES'] as $name) {
    check("a list by the name $name", $setBy("<?php return ['$name' => ['a', 'b']];")[0]['sessionCookies'], ['a', 'b']);
}
foreach (["['/a/', '/b/']", "'/a/,/b/'", "' /a/ , /b/ '", "['/a/', ' \"/b/\" ', '']", "['x' => '/a/', 'y' => '/b/']", "['/a/', null, '/b/']"] as $list) {
    check("two addresses as $list", $setBy("<?php return ['never' => $list];")[0]['never'], ['/a/', '/b/']);
}
check('one address as one text', $setBy("<?php return ['tripwires' => '/old/'];")[0]['tripwires'], ['/old/']);
foreach (['true' => true, '1' => true, "'yes'" => true, "'on'" => true, 'false' => false, '0' => false, "'off'" => false, "''" => false, 'null' => false] as $word => $counts) {
    check("writing down what is sent as $word", $setBy("<?php return ['log' => $word];", ['CANTIC_LOG' => '1'])[0]['log'], $counts);
}
$asked = $setBy('<?php return ["isAttacker" => static function () { return true; }];')[0]['isAttacker'];
check('a function of the owner\'s comes as it is', $asked instanceof \Closure && $asked() === true, true);
check('a setting by two names: the one that the guide has', $setBy("<?php return ['HUNT' => 'off', 'hunt' => 'watch'];")[0]['hunt'], 'watch');

[$is, $wrong] = $setBy("<?php return ['hunting' => 'on', 'never' => ['/a/']];");
check('a name that it does not know has it only watch, and says which it knows', [$is['hunt'], $is['never'], $wrong], ['watch', ['/a/'], "it does not know the setting 'hunting' in FILE. These it knows: key, endpoint, hunt, proxies, never, tripwires, isAttacker, sessionCookies, scanners, folder, log, freshRules."]);
check('a name that is no name as well', [$setBy("<?php return ['watch'];")[0]['hunt'], strpos($setBy("<?php return ['watch'];")[1], "the setting '0' in FILE") > 0], ['watch', true]);

// ---- what cannot be used, and what would take the website down

$goesOn = 'That file has to look like this: <?php return [\'hunt\' => \'on\'];';
/** As start.php says it before it reads that file. */
define('CANTIC_MAZE_OF_THE_TEST', true);
foreach ([
    'a comma is missing' => ["<?php return ['key' => 'cs_1' 'hunt' => 'on'];", 'syntax error'],
    'the word return is missing' => ["<?php ['hunt' => 'on'];", 'it gives back no list'],
    'it is another kind of file' => ["hunt = on\n", 'it gives back no list'],
    'it is empty' => ['', 'it gives back no list'],
    'it calls what is not there' => ["<?php return ['hunt' => on()];", 'undefined function'],
    'it throws something' => ["<?php throw new \\RuntimeException('not today');", 'not today on line 1'],
    'it says die' => ["<?php\ndefined('SHOP') or die;\nreturn ['hunt' => 'on'];", '"die" on line 2 could end every page of your website'],
    'it says exit' => ["<?php\nif (!defined('SHOP')) { exit('No direct access'); }\nreturn ['hunt' => 'on'];", '"exit" on line 2 could end every page of your website'],
    'a mark before a namespace' => ["\xEF\xBB\xBF<?php\nnamespace Shop;\nreturn ['hunt' => 'on'];", 'there is something before "<?php", maybe a mark that your editor puts there'],
    'a mark before strict types' => ["\xEF\xBB\xBF<?php\ndeclare(strict_types=1);\nreturn ['hunt' => 'on'];", 'there is something before "<?php", maybe a mark that your editor puts there'],
    'an empty line before strict types' => ["\n<?php\ndeclare(strict_types=1);\nreturn ['hunt' => 'on'];", 'there is something before "<?php", maybe a mark that your editor puts there'],
    'a comma is left over in the middle' => ["<?php\nreturn [\n    'hunt' => 'on',\n    , 'never' => ['/a/'],\n];", 'there is a comma too many on line 4'],
    'one is left over at the beginning' => ["<?php\nreturn [\n    , 'hunt' => 'on',\n];", 'there is a comma too many on line 3'],
    'two are left over at the end' => ["<?php return ['hunt' => 'on', /* never */ , ];", 'there is a comma too many on line 1'],
    'one is left over in a list within it' => ["<?php return ['hunt' => 'on', 'never' => [, '/a/']];", 'there is a comma too many on line 1'],
    'one is left over in the older way to write a list' => ["<?php return array('hunt' => 'on',, 'never' => array('/a/'));", 'there is a comma too many on line 1'],
    'a guard is for another system' => ["<?php\ndefined('ABSPATH') || exit;\nreturn ['hunt' => 'on'];", '"exit" on line 2 could end every page of your website'],
    'a guard lets through whoever does not come from here' => ["<?php\ndefined('CANTIC_MAZE_OF_THE_TEST') && exit;\nreturn ['hunt' => 'on'];", '"exit" on line 2 could end every page of your website'],
    'a guard has more in it' => ["<?php\nif (!defined('CANTIC_MAZE_OF_THE_TEST')) { foreach ([1] as \$one) { exit; } }\nreturn ['hunt' => 'on'];", '"exit" on line 2 could end every page of your website'],
    'after such a guard comes another "exit"' => ["<?php\ndefined('CANTIC_MAZE_OF_THE_TEST') || exit;\n\nexit;\nreturn ['hunt' => 'on'];", '"exit" on line 4 could end every page of your website'],
] as $what => [$text, $why]) {
    [$is, $wrong] = $setBy($text, ['CANTIC_HUNT' => 'on', 'CANTIC_SITE_KEY' => 'cs_1']);
    check("where $what it only watches, whatever else says that it should not, and goes by all else", [$is, strncmp($wrong, "it can't use your settings in FILE (", 36), stripos($wrong, $why) !== false, substr($wrong, -strlen($goesOn))], [array_merge($nothingSet, ['key' => 'cs_1', 'hunt' => 'watch']), 0, true, $goesOn]);
}
foreach ([
    'a mark at its start' => "\xEF\xBB\xBF<?php return ['hunt' => 'on'];",
    'an empty line before it' => "\n\n<?php return ['hunt' => 'on'];",
    'words of its own' => "<?php echo 'Settings'; ob_start(); echo 'more'; return ['hunt' => 'on'];",
    'strict types' => "<?php\ndeclare(strict_types=1);\nnamespace Shop;\nreturn ['hunt' => 'on'];",
    'a function in which it ends' => "<?php\nreturn ['hunt' => 'on', 'isAttacker' => function (array \$request) { if (\$request === []) { exit; } return false; }];",
    'one more in that' => "<?php\n\$is = static function () { \$in = function () { die(); }; return \$in; };\nreturn ['hunt' => 'on'];",
    'a word that only looks like it' => "<?php\nreturn ['hunt' => 'on', 'never' => ['/exit', '/die']]; // exit here\n",
    'a comma behind the last one' => "<?php return ['hunt' => 'on', 'never' => ['/a/', '/b/', /* and that is all */], ];",
    'one behind the last one of an older list' => "<?php return array('hunt' => 'on', 'never' => array('/a/',),);",
    'commas where a list is taken apart' => "<?php\n[, \$word] = ['off', 'on'];\nlist(, , \$never) = [1, 2, '/a/'];\nreturn ['hunt' => \$word, 'never' => [\$never]];",
    'the same in a function of what it gives back' => "<?php\nreturn ['hunt' => 'on', 'isAttacker' => static function (array \$request): bool { [, \$second] = [1, 2]; list(, \$third) = [1, 3]; return \$second === \$third; }, 'never' => ['/a/']];",
    'a guard for whoever opens it by itself' => "<?php\ndefined('CANTIC_MAZE_OF_THE_TEST') || exit;\nreturn ['hunt' => 'on'];",
    'the same with words of its own' => "<?php\ndefined( \"CANTIC_MAZE_OF_THE_TEST\" ) or die('No direct access.');\nreturn ['hunt' => 'on'];",
    'the same the other way round' => "<?php\n! \\defined('CANTIC_MAZE_OF_THE_TEST') && exit();\nreturn ['hunt' => 'on'];",
    'the same with "if"' => "<?php\nif (!defined('CANTIC_MAZE_OF_THE_TEST')) exit;\nreturn ['hunt' => 'on'];",
    'the same with more lines' => "<?php\nif ( ! defined( 'CANTIC_MAZE_OF_THE_TEST' ) ) {\n    http_response_code(404);\n    exit;\n}\nreturn ['hunt' => 'on'];",
] as $what => $text) {
    ob_start();
    [$is, $wrong] = $setBy($text);
    check("a file with $what is as good as any other, and nothing of it comes onto the page", [$is['hunt'], $wrong, (string) ob_get_clean()], [true, '', '']);
}
foreach (["<?php\n\$of = function () { return 1; };\nexit;\nreturn [];", "<?php\nclass ShopSettings { public function x(): array { return [\"{\$a}\" => \"\${b}\"]; } }\ndie('no');"] as $text) {
    check('what comes after a function is run all the same', strpos($setBy($text)[1], 'could end every page of your website') !== false, true);
}
if (!function_exists('posix_geteuid') || posix_geteuid() !== 0) {
    file_put_contents("$settingsAt/shut.php", "<?php return ['hunt' => 'on'];");
    chmod("$settingsAt/shut.php", 0);
    check('a file that PHP may not read', strpos(Settings::of("$settingsAt/shut.php", "$settingsAt/none.php", static function (): string {
        return '';
    })[1], '(PHP may not read it)') !== false, true);
}
foreach (['off', 'OFF', 'false', '0', 'no'] as $word) {
    check("in the place of the key the word $word switches all of it off", Settings::isOff($word), true);
}
check('and nothing else does', array_filter(['', 'on', 'alone', 'cs_1', 'cd_0'], [Settings::class, 'isOff']), []);
$_SERVER['CANTIC_OF_THE_TEST'] = ' "quoted" ';
check('what the web server hands to PHP counts like the environment, without the quotation marks', [Settings::said('CANTIC_OF_THE_TEST'), Settings::said('CANTIC_NOBODY_SAID')], ['quoted', '']);
unset($_SERVER['CANTIC_OF_THE_TEST']);
array_map('unlink', glob("$settingsAt/*"));
rmdir($settingsAt);

// ---- the log

$clock = 1820000000;
$logging = static function (bool $waits) use ($now): object {
    return new class ($now, $waits) {
        public $lines = [];
        public $notes;
        public $log;

        public function __construct(callable $now, bool $waits)
        {
            $this->notes = new Memory($now);
            $this->log = new Log($this->notes, $waits, function (string $line): void {
                $this->lines[] = $line;
            }, $now);
        }
    };
};
$its = $logging(false);
$its->log->goesOut(10000);
$its->log->write('one');
check('where PHP has a log of its own a line is there at once, and nothing is kept', [$its->lines, $its->notes->kept], [['one'], []]);
$its = $logging(true);
$its->log->write('one');
$its->log->write('two');
check('where it would be lost it waits', $its->lines, []);
$its->log->goesOut(10000);
check('and goes out with the next answer', $its->lines, ['one', 'two']);
$writes = $its->notes->writes;
$its->log->goesOut(10000);
check('once, and an answer with which nothing goes costs nothing', [$its->lines, $its->notes->writes], [['one', 'two'], $writes]);
for ($line = 0; $line < 70; $line++) {
    $its->log->write("line $line");
}
$its->lines = [];
$its->log->goesOut(10000);
check('no more than fifty wait, the newest', [count($its->lines), $its->lines[0], $its->lines[49]], [50, 'line 20', 'line 69']);
$its->log->write('of yesterday');
$clock += 86400 - 60;
$its->log->write('of today');
$clock += 120;
$its->lines = [];
$its->log->goesOut(10000);
check('and none for longer than a day, also where others were written after it: what is in it may be of somebody', $its->lines, ['of today']);

// nginx has one buffer of 4096 letters for the head of an answer and for all that PHP says with it. Where both do not fit, the visitor gets an error in the place of their page.
$its = $logging(true);
foreach (range(0, 11) as $number) {
    $its->log->write(chr(97 + $number) . str_repeat('.', 299));
}
$goes = static function (int $room) use ($its): array {
    $its->lines = [];
    $its->log->goesOut($room);
    return array_map(static function (string $line): string {
        return $line[0];
    }, $its->lines);
};
$writes = $its->notes->writes;
check('with an answer that has no room for it no line goes, and nothing is written for that', [$goes(339), $goes(0), $goes(-900), $its->notes->writes - $writes], [[], [], [], 0]);
check('with another one as many as there is room for, the oldest first, and the others later', [$goes(340), $goes(3000), $goes(3000), $goes(3000)], [['a'], ['b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'], ['j', 'k', 'l'], []]);
$its->log->write('x' . str_repeat('.', 900));
$its->log->write('y' . str_repeat('.', 99));
check('one that is too long for most answers holds up no other one, and goes with the first that has room for it', [$goes(600), $goes(600), $goes(1000)], [['y'], [], ['x']]);
[$most, $shown] = [0, 0];
foreach ([[], ['Content-Type: text/html; charset=UTF-8'], ['Content-Security-Policy: ' . str_repeat("script-src 'self' https://a.example; ", 60), 'Set-Cookie: session=' . str_repeat('a', 300)], ['X-Much: ' . str_repeat('a', 3900)]] as $head) {
    for ($line = 0; $line < 50; $line++) {
        $its->log->write(str_repeat('z', 20 + $line * 7));
    }
    $its->lines = [];
    $its->log->goesOut(Log::roomBeside($head));
    $most = max($most, $its->lines === [] ? 0 : strlen(implode("\r\n", $head)) + array_sum(array_map('strlen', $its->lines)) + 40 * count($its->lines));
    // As nginx has them in its log: with the time and its own words, and two words of PHP's before each.
    $shown = max($shown, strlen('2027/01/01 20:41:05 [error] 1234567#1234567: *123456789 FastCGI sent in stderr: "') + strlen('PHP message: ' . implode("\nPHP message: ", $its->lines)));
    $its->log->goesOut(1000000);
}
check('and never more at once than nginx writes into one line of its log', [$shown > 1200, $shown <= 2048], [true, true]);
check('whatever the head of an answer is like, both together leave a quarter of that buffer to the web server', [$most > 2000, $most <= 3072], [true, true]);
$its->lines = [];
$its->log->goesOut(1000000);
foreach ([false, true] as $waits) {
    $its = $logging($waits);
    foreach (['this', 'this', 'that', 'that', 'this'] as $line) {
        $its->log->once('told-file', $line);
    }
    $its->log->goesOut(10000);
    $clock += 86400 + 1;
    $its->log->once('told-file', 'this');
    $its->log->goesOut(10000);
    check('one thing is said once a day, and another one at once: ' . json_encode($waits), $its->lines, ['this', 'that', 'this', 'this']);
}
$its = $logging(false);
$its->notes->isFull = true;
for ($page = 0; $page < 20000; $page++) {
    $its->log->once('told-file', 'this');
}
check('where nothing can be kept, as on a full disk, it is said with one page of a thousand and not with each', count($its->lines) > 2 && count($its->lines) < 60, true);
