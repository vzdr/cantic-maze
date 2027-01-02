<?php
// Holds the PHP plugin to what the JavaScript plugin says (vectors.json and vectors-days.json, made by vectors.mjs), and
// plays the stories that are PHP's own: what a stranger's request looks like, what is written, and
// that nothing that goes wrong takes the website down.
//
//   php php/test/run.php [how many differences to show]
//
// With PART=2/4 it plays every fourth day only, beginning with the second: then the four of them can run side by side. The stories are in the first, all of them, because one goes by what another
// has said before.

namespace Cantic\Maze;

error_reporting(E_ALL);
// A few hundred days are a lot to have in mind at once.
ini_set('memory_limit', '1G');
set_error_handler(static function ($level, $said, $file, $line) {
    if ((error_reporting() & $level) !== 0) {
        throw new \ErrorException($said, 0, $level, $file, $line);
    }
    return false;
});
$root = dirname(__DIR__) . '/cantic-maze';
foreach (['Rules', 'Signs', 'Reading', 'Sent', 'Visitors', 'Whose', 'Leaks', 'Held', 'Store', 'Scales', 'View', 'Inert', 'Beside', 'Given', 'Logins', 'Hands', 'Tokens', 'House', 'Marks', 'Signed', 'Carriers', 'Count', 'Maze', 'Input', 'Later', 'Look', 'Outgoing', 'Site', 'Because', 'Street', 'Settings', 'Log'] as $part) {
    require "$root/lib/$part.php";
}

/** What was asked, what of it was wrong, and how much of that is shown. It lies where no story can write over it by a name of its own. */
final class Checked
{
    public static $all = 0;
    public static $wrong = [];
    public static $shown = 12;
}
Checked::$shown = (int) ($argv[1] ?? Checked::$shown);
/** Whether a day is in the part that is played here, by its place among all of them. */
$isPlayed = static function (int $at): bool {
    [$part, $parts] = array_map('intval', explode('/', getenv('PART') ?: '1/1'));
    return $at % $parts === $part - 1;
};
function check(string $what, $is, $should): void
{
    Checked::$all++;
    if ($is !== $should) {
        Checked::$wrong[] = "$what\n      is:     " . substr((string) json_encode($is, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE), 0, 300) . "\n      should: " . substr((string) json_encode($should, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE), 0, 300);
    }
}

/** Whether the plugin's patterns run with the machine code that PHP makes of them (Patterns.php). Without it each of them takes a few times as long. */
function hasMachineCode(): bool
{
    return (bool) ini_get('pcre.jit') && !function_exists(__NAMESPACE__ . '\preg_match');
}

$vectors = json_decode((string) file_get_contents(__DIR__ . '/vectors.json'), true);
$small = $vectors['small'];

$signsOf = static function (array $entries): array {
    $said = array_map(static function (array $entry): string {
        return implode(' ', array_filter([$entry['sign'], $entry['header'] ?? null, isset($entry['isPassedOn']) ? 'passed on' : null, $entry['about'] ?? null], 'is_string'));
    }, $entries);
    sort($said, SORT_STRING);
    return $said;
};
foreach ($small['signs'] as [$method, $target, $headers, $should]) {
    check("signs of $method " . substr($target, 0, 80) . ' ' . json_encode($headers), $signsOf(Signs::of($method, $target, $headers)), $should);
}
// Every pattern in the rules means the same in both languages.
foreach ($small['patterns'] as [$where, $tried]) {
    $pattern = Rules::current();
    foreach (explode('.', $where) as $name) {
        $pattern = is_object($pattern) ? $pattern->$name : $pattern[$name];
    }
    foreach ($tried as [$text, $should]) {
        check("$where finds " . json_encode($text), preg_match($pattern, $text), (int) $should);
    }
}
// What newer rules are tried on is the same as well, but for what a WordPress is asked and sent.
$own = (new \ReflectionClass(Rules::class))->getConstants();
foreach (['addresses' => 'ORDINARY_ADDRESSES', 'values' => 'ORDINARY_VALUES', 'sent' => 'ORDINARY_SENT', 'sentByPages' => 'ORDINARY_SENT_BY_PAGES'] as $name => $list) {
    check("what is ordinary: $name", array_values(array_filter($small['ordinary'][$name], static function ($one) use ($own, $list): bool {
        return !in_array($one, $own[$list], true);
    })), []);
}
foreach ($small['plain'] as [$text, $should]) {
    check("plain: $text", preg_match(Rules::current()->signs['plain'], $text), (int) $should);
}
foreach ($small['allItSays'] as [$text, $should]) {
    check('all it says: ' . substr($text, 0, 60), Signs::isAllItSays($text, Rules::current()), $should);
}
// What was found in it is the same, in whatever order it was taken apart.
$found = static function (array $entries): array {
    // What a field said is remembered as far as two hundred letters, which here are bytes.
    $said = array_map(static function (array $entry): string {
        return substr(implode(' ', array_values($entry)), 0, 200);
    }, $entries);
    sort($said, SORT_STRING);
    return $said;
};
$seen = static function (array $entries) use ($found): array {
    return $found(array_map(static function (array $entry): array {
        return [$entry['sign'], $entry['about']];
    }, $entries));
};
$by = static function (bool $isBare, bool $isTool, bool $isPassingOn): string {
    return $isPassingOn ? ' by a service that calls the website' . ($isTool ? ', with a tool' : '') : ($isBare ? '' : ' by somebody signed in') . ($isTool ? ' to a tool' : '');
};
foreach ($small['sent'] as [$type, $sent, $isCut, $isBare, $isTool, $isPassingOn, $should]) {
    check("signs in what was sent, as $type" . $by($isBare, $isTool, $isPassingOn) . ($isCut ? ', cut off' : '') . ': ' . substr($sent, 0, 120), $seen(Sent::signs($type, $sent, $isCut, $isBare, $isTool, $isPassingOn)), $found($should));
}
// Every way that we know of to write one form, looked at the way a request is.
foreach ($small['ways'] as [$name, $type, $how, $packed, $each]) {
    foreach ($each as $at => $should) {
        $request = new Request('POST', '/api/contacts', array_filter(['content-type' => $type, 'content-encoding' => $how], 'strlen'), '203.0.113.9');
        $request->sent = (string) gzdecode((string) base64_decode($packed));
        check("a way to write a form: $name," . $by(...$small['senders'][$at]), $seen(Sent::in($request, ...$small['senders'][$at])), $found($should));
    }
}
$inIt = static function (string $type, string $text, int $size): array {
    [$reading, $fields, $files, $names] = [new Reading($type, Rules::current()), [], [], []];
    $pieces = $size === 0 || $text === '' ? [$text] : str_split($text, $size);
    foreach ($pieces as $at => $piece) {
        $taken = $reading->read($piece, $at === count($pieces) - 1);
        foreach ($taken->fields as [$name, $value]) {
            $fields["$name=$value"] = true;
        }
        $files += array_flip($taken->files);
        $names += $taken->names;
    }
    return array_map(static function (array $all): array {
        $all = array_map('strval', array_keys($all));
        sort($all, SORT_STRING);
        return $all;
    }, [$fields, $files, $names]);
};
foreach ($small['read'] as [$type, $text, $size, $fields, $files, $names]) {
    [$isFields, $isFiles, $isNames] = $inIt($type, $text, $size);
    $where = "in $type" . ($size === 0 ? '' : ", in pieces of $size") . ': ' . substr($text, 0, 120);
    if ($type === 'text/xml') {
        // Of XML PHP sees more (stories/sent.php): all that JavaScript does, and in the place of a short form what that stands for.
        [$fields, $isFields] = [str_replace('&x;', "it's", $fields), array_values(array_intersect($isFields, str_replace('&x;', "it's", $fields)))];
    }
    if ($size === 0) {
        [$whole, $itsNames] = [$fields, $names];
    } elseif ($type === 'application/json' && strpos($text, '{\\"') !== false) {
        // In pieces PHP takes JSON in JSON apart as well: all that stands in the whole has to be there.
        [$fields, $isFields, $names, $isNames] = [$whole, array_values(array_intersect($whole, $isFields)), $itsNames, array_values(array_intersect($itsNames, $isNames))];
    }
    check("what stands $where", $isFields, $fields);
    check("which files stand $where", $isFiles, $files);
    check("which names stand $where", $isNames, array_values(array_filter($names, static function (string $name): bool {
        // What stands under a number is one of many to PHP, and goes by no name of its own.
        return preg_match('/^\d+$/D', $name) !== 1;
    })));
}
foreach ($small['noText'] as [$type, $first, $should]) {
    check("is no text, as $type: " . bin2hex((string) base64_decode($first)), Reading::isNoText($type, (string) base64_decode($first)), $should);
}
foreach ($small['words']['all'] as [$said, $each]) {
    foreach ($each as $at => $inNames) {
        [$headers, $isBare, $isTool] = $small['words']['who'][$at];
        foreach ($inNames as $nth => $should) {
            $field = $small['words']['names'][$nth] . '=' . rawurlencode($said);
            $signs = array_column(Sent::signs('application/x-www-form-urlencoded', $field, false, $isBare, $isTool), 'sign');
            sort($signs, SORT_STRING);
            check("ordinary words as {$small['words']['names'][$nth]}, by " . ($headers['user-agent'] ?? '') . ": $said", [$signsOf(Signs::of('GET', "/shop?$field", $headers)), $signs], $should);
        }
    }
}
foreach ($small['through'] as [$text, $asked]) {
    foreach ($asked as [$method, $target, $headers, $sent, $should]) {
        check("goes through a known hole: $method $target " . json_encode($headers) . " $sent", Signs::goesThroughKnownHole($method, $target, $headers, $sent, $text === null ? null : Rules::read($text)), $should);
    }
}
foreach ($small['newer'] as [$what, $text, $should]) {
    try {
        $against = Rules::speaksAgainst(Rules::read($text), Rules::current());
        $is = $against === null ? 'taken' : (strpos($against, 'they see a hunt in ') === 0 ? 'a hunt' : (strpos($against, Rules::TOO_SLOW) === 0 ? 'too slow' : 'too much'));
    } catch (\Throwable $error) {
        $is = 'unreadable';
    }
    check("newer rules with $what", $is, $should);
}
foreach ($small['took'] as [$asked, $should]) {
    check('whether the website took a sign-in: ' . implode(' | ', $asked), Signs::tookSignIn(...$asked), $should);
}
foreach ($small['leadsBack'] as [$path, $to, $should]) {
    check("whether \"$to\" leads back to $path", Signed::leadsBack($path, $to), $should);
}
foreach ($small['saysWrong'] as [$type, $text, $should]) {
    check("whether it says that a password was wrong, as $type: " . substr($text, 0, 60), Signed::saysItWasWrong($type, $text), $should);
}
foreach ($small['signsInAs'] as [$type, $text, $should]) {
    check("for whom a password was typed, as $type: " . substr($text, 0, 60), Logins::signsInAs($type, $text), $should);
}
foreach ($small['password'] as [$type, $text, $should]) {
    check("whether a password was typed, as $type: " . substr($text, 0, 60), Logins::typesAPassword($type, $text), $should);
}
foreach ($small['byDigest'] as [$path, $should]) {
    check('by a name that nobody can guess: ' . substr($path, 0, 90), Signs::isNamedByDigest($path), $should);
}
foreach ($small['alike'] as [$one, $other, $should]) {
    check("one of a kind: $one and $other", Signs::isOneOfAKind($one, $other), $should);
}
foreach ($small['shapes'] as [$path, $should]) {
    check("shape of $path", Signs::shapeOf($path), $should);
}
foreach (['lures' => 'isLure', 'api' => 'isApi', 'signIn' => 'isSignIn', 'byThemselves' => 'isAskedForByItself'] as $name => $question) {
    foreach ($small[$name] as [$path, $should]) {
        check("$question $path", Signs::$question($path), $should);
    }
}
foreach ($small['callback'] as [$path, $should]) {
    check("callback $path", Signs::isCallback('POST', $path), $should);
}
foreach ($small['carriesSignIn'] as [$headers, $should]) {
    check('carries a sign-in ' . json_encode($headers), Signs::carriesSignIn($headers), $should);
}
foreach ($small['tool'] as [$headers, $should]) {
    check('tool ' . json_encode($headers), Signs::toolMark($headers), $should);
}
foreach ($small['old'] as [$headers, $marked, $should]) {
    check('old browser ' . json_encode($headers), Signs::isOldBrowsers($headers, $marked), $should);
}
foreach ($small['browser'] as [$headers, $should]) {
    check('browser ' . json_encode($headers), [Signs::isBrowsers($headers), Signs::isPartOfAPage($headers), Signs::isOpenedLink('GET', $headers), Signs::isNavigation($headers)], $should);
}
foreach ($small['anothers'] as [$headers, $should]) {
    check("another's doing " . json_encode($headers), Signs::isAnothersDoing($headers, ['shop.example.com', '']), $should);
}
foreach ($small['keys'] as [[$query, $headers], $should]) {
    check("keys in $query " . json_encode($headers), Signs::keysIn($headers, $query, 128), $should);
}
foreach ($small['back'] as [$asked, $should]) {
    check('comes back from signing in elsewhere: ' . json_encode($asked), Signs::isBackFromSigningIn(...$asked), $should);
}
foreach ($small['signedIn'] as [$path, $status, $cookies, $should]) {
    check("signed in by $path $status", Signs::isSignedInBy($path, $status, $cookies), $should);
}
foreach ($small['addresses'] as [$address, [$public, $cloudflare, $network]]) {
    check("address $address", [Visitors::isPublic($address), Visitors::isCloudflare($address)], [$public, $cloudflare]);
    if ($network !== '') {
        check("network of $address", Visitors::network($address), $network);
    }
}
foreach ($small['connected'] as [$connected, $headers, $should]) {
    check("connected from $connected " . json_encode($headers), Visitors::told($connected, $headers, 0), $should);
}
foreach ($small['front'] as [$asked, $connected, $headers, $should]) {
    check("front $asked from $connected " . json_encode($headers), Visitors::frontSeen($asked, $connected, $headers, 0), $should);
}
foreach ($small['leaks'] as [$path, $type, $text, $host, $isPublic, $should]) {
    check("gives away $path " . ($isPublic ? '(public) ' : '') . "$type " . substr($text, 0, 50), Leaks::givesAway($path, $type, $text, $host, $isPublic), $should);
}
foreach ($small['peoples'] as [$path, $api, $record, $type, $text, $should]) {
    check("people's $path $type " . substr($text, 0, 50), Leaks::isPeoples($path, $api, $record, $type, $text), $should);
}
foreach ($small['whose'] as [$path, $text, $should]) {
    check("what is no shop's at $path: " . substr($text, 0, 200), substr(hash('sha256', Whose::withoutPlaces($text, $path)), 0, 16), $should);
}
foreach ($small['tried'] as [, $typed, , $other, $areAlike]) {
    check('one and the same sign-in: ' . substr($typed, 0, 120) . ' and ' . substr($other, 0, 120), Sent::triedIn($typed) === Sent::triedIn($other), $areAlike);
}
foreach ($small['loot'] as [$path, $type, $text, $search, $isTold, $should, $isOfSeveral]) {
    check("more people than one at $path$search: " . substr(trim($text), 0, 90), Leaks::tellsOfSeveral($text, 'shop.acme-store.com', $search), $isOfSeveral);
    check("loot at $path$search" . ($isTold ? ', told of' : '') . " $type " . substr(trim($text), 0, 90), Leaks::lootIn($path, $type, $text, 'shop.acme-store.com', $search, $isTold), $should);
}
foreach ($small['mayHoldLoot'] as [$path, $api, $should]) {
    check("may hold loot $path " . ($api ? 'under an API' : ''), Leaks::mayHoldLoot($path, $api), $should);
}
foreach ($small['lookedThrough'] as [$type, $should]) {
    check("looked at before it goes out: $type", Leaks::isLookedThrough($type), $should);
}
$cut = static function (string $address): array {
    return explode('?', $address, 2) + [1 => ''];
};
foreach ($small['nobodys'] as [$headers, $address, $should]) {
    check("nobody's $address " . json_encode($headers), Signs::isNobodys($headers, $cut($address)[1]), $should);
}
foreach ($small['doors'] as [$path, $should]) {
    check("the door at $path", Signs::doorNamed($path), $should);
}
foreach ($small['ownKeys'] as [$headers, $address, $should]) {
    check("a key at $address " . json_encode($headers), Signs::keyMark($headers, $cut($address)[1]) !== '', $should);
}
foreach ($small['keysSent'] as [$sent, $should]) {
    check('a key in what was sent: ' . substr($sent, 0, 90), Signs::showsKeyIn($sent), $should);
}
foreach ($small['moreThanWords'] as [$address, $should]) {
    check('more than words: ' . substr($address, 0, 90), Signs::moreThanWords(...$cut($address)), $should);
}
foreach ($small['shownToAll'] as [$address, $should]) {
    check('shown to everybody: ' . substr($address, 0, 90), Signs::isShownToAll($address), $should);
}
foreach ($small['inTheThingsName'] as [$method, $target, $headers, $should]) {
    $found = array_map(static function (array $entry): array {
        return [$entry['sign'], $entry['isPassedOn'] ?? false];
    }, Signs::inTheThingsName(Signs::of($method, $target, $headers), $method, $target, $headers, false));
    sort($found);
    check("in the name of a thing: $method $target " . json_encode($headers), $found, $should);
}
foreach ($small['guesses'] as [$one, $other, $should]) {
    check('whether the same is guessing: ' . json_encode([$one, $other]), Signs::guessMark($one) === Signs::guessMark($other), $should);
}
foreach ($small['askedAsStranger'] as [$search, $should]) {
    check('what a stranger would ask with: ' . substr($search, 0, 90), Signs::strangersSearch((string) substr($search, 1)), $should);
}
foreach ($small['ofMany'] as [$name, $should]) {
    check("one of many: $name", Signs::isOneOfMany($name), $should);
}
foreach ($small['inShort'] as [$target, $should]) {
    check('an address in short: ' . substr($target, 0, 90), (new Request('GET', $target, ['host' => 'shop.example.com'], ''))->inShort(), $should);
}
foreach ($small['shelves'] as [$path, $should]) {
    check('a shelf: ' . substr($path, 0, 90), Signs::shelfOf($path), $should);
}
foreach ($small['named'] as [$path, $should]) {
    check("has a name of its own: " . substr($path, 0, 90), Signs::isNamedByItself($path), $should);
}
foreach ($small['lists'] as [$path, $should]) {
    check("a list of people: $path", Signs::isAListOfPeople($path), $should);
}
foreach ($small['asRuled'] as [$name, $should]) {
    check("as the rules have it: $name", Signs::asRuled($name), $should);
}
foreach ($small['toldOf'] as [$address, $should]) {
    check("was told of $address", Signs::wasToldOf(...$cut($address)), $should);
}
foreach ($small['tools'] as [$headers, $should]) {
    check('a tool ' . json_encode($headers), [Signs::isTool($headers), Signs::toolMark($headers), Signs::looksOfTool($headers)], $should);
}
foreach ($small['told'] as [$query, $should]) {
    check("told of ?$query", Signs::withoutSecrets($query), $should);
}
foreach ($small['toldPaths'] as [$path, $should]) {
    check("told of $path", Signs::pathWithoutSecrets($path), $should);
}
foreach ($small['kinds'] as [$type, $should]) {
    check("kind $type", [Leaks::isPage($type), Leaks::isStream($type), Leaks::isText($type)], $should);
}
$sorted = static function (array $of): array {
    sort($of, SORT_STRING);
    return $of;
};
foreach ($small['inert'] as $number => [$type, $text, $mazes, $should]) {
    check("page $number of the maze's can do nothing: $type " . substr($text, 520, 120), Inert::isPage($type, $text, static function (string $address) use ($mazes): bool {
        return strncmp($address, $mazes, strlen($mazes)) === 0;
    }), $should);
}
foreach ($small['robots'] as [$original, $paths, $should]) {
    check('robots.txt with ' . implode(' ', $paths) . ": $original", Maze::withRules($original, $paths), $should);
}
foreach ($small['links'] as [$page, $at, $host, $should]) {
    check("links in a page at $at of $host", $sorted(array_map('strval', array_keys(Held::linksIn($page, $at, $host)))), $sorted($should));
}
foreach ($small['byLink'] as [$written, $should]) {
    check("said by the link $written", Held::saidByLink($written, '/en/list', 'shop.example'), $should);
}
$linked = Held::linksIn($small['links'][0][0], '/shop/list', 'shop.example');
foreach ($small['searches'] as [$at, $search, $links, $should]) {
    check("harmless at $at with links $links: " . substr($search, 0, 90), Held::harmlessPart((string) substr($search, 1), $at, [[], $linked, null][$links]), (string) substr($should, 1));
}
foreach ($small['places'] as [$sent, $links, $plain, $names, $spelled]) {
    check("asked for in the place of " . substr($sent, 0, 90) . ", with links $links", Held::placeOf($sent, $links ? $linked : [], static function (string $part): string {
        return 'c' . substr(hash('sha256', $part), 0, 9);
    }), ['plain' => $plain, 'names' => $names, 'spelled' => $spelled]);
}
foreach (['writtenOut' => 'writtenOut', 'agents' => 'plainAgent', 'preferences' => 'preferencesIn', 'proofs' => 'proofCookies'] as $name => $question) {
    foreach ($small[$name] as [$given, $should]) {
        check("$question " . substr($given, 0, 90), Held::$question($given), $should);
    }
}
foreach ($small['newCookies'] as [$given, $has, $should]) {
    check("new cookies beside $has", Held::newCookies($given, $has), $should);
}
foreach ($small['refusals'] as [$words, $status, $path, $should]) {
    check("a refusal, $status, like " . ($words['body'] ?? 'none'), Held::refusalLike($words, $status, $path, 1798000000.123), $should);
}
foreach ($small['said'] as [$text, $names, $method, $isHtml, $should]) {
    check("said to $method " . ($isHtml ? 'on a page: ' : ': ') . $text, Held::saidOf($text, $names, $method, $isHtml), $should);
}
foreach ($small['signIns'] as [$type, $body, $should]) {
    $made = Held::wrongSignIn($type, $body, static function (): string {
        return 'made-up';
    });
    check("wrong for $type " . substr($body, 0, 90), $made, $should);
}
foreach ($small['strangers'] as [$headers, $address, $site, $should]) {
    $kept = Held::strangersHeaders($headers, $address, $site, false);
    ksort($kept);
    ksort($should);
    check("a stranger's headers for $address at $site, from " . substr((string) json_encode($headers), 0, 120), $kept, $should);
}
$known = Visitors::known($small['known']['ranges']);
foreach ($small['known']['asked'] as [$address, $should]) {
    check("known $address", Visitors::isKnown($known, $address), $should);
}

// ---- what somebody is signed in with

$logins = static function (string $key): Logins {
    $now = static function (): int {
        return 1800000000;
    };
    return new Logins(new Files('/nowhere', $now), $now, $key);
};
$itself = $logins($vectors['siteKey']);
/** What stands for each: by which every copy of the plugin on a website knows it. */
$asOne = static function (array $things): array {
    return array_map(static function (array $thing): array {
        return [$thing['mark'], $thing['called']];
    }, $things);
};
foreach ($small['signedInWith'] as [$headers, $query, $should]) {
    // JavaScript gives all of them, and picks some later (Logins::shownIn does both).
    check('signed in with ' . substr((string) json_encode([$headers, $query]), 0, 200), $asOne($itself->shownIn($headers, $query)), array_slice($should, 0, 16));
}
foreach ($small['tokens'] as [$value, $should]) {
    $token = Tokens::of($value, 'session', 'cd_x');
    if ($token !== null) {
        sort($token['names'], SORT_STRING);
    }
    check('as a token: ' . substr($value, 0, 160), $token === null ? null : [$token['isSigned'], $token['signature'] !== '', $token['way'], $token['key'], $token['names'], $token['called']], $should);
}
foreach ($small['tokensIn'] as [$headers, $should]) {
    $found = array_map(static function (array $token): array {
        return [$token['way'], $token['called'], count($token['names'])];
    }, $itself->tokensIn($headers));
    check('tokens in ' . substr((string) json_encode($headers), 0, 200), [$found, Tokens::mayBeIn($headers) || $found === []], [$should, true]);
}
foreach ($small['handedOut'] as [$lines, $signsIn, $should]) {
    check('handed out by ' . json_encode([$lines, $signsIn]), $asOne($itself->setBy($lines, $signsIn)), $should);
}
foreach ($small['because'] as [$sign, $path, $should]) {
    check("what is said of $sign", Because::did($sign, $path), $should);
}
check('of every sign that there is', count($small['because']) > 28, true);
foreach ($small['saidBack'] as [$type, $text, $should]) {
    check("said back as $type: $text", $asOne($itself->saidBy($type, $text)), $should);
}
foreach ($small['typed'] as [$type, $text, $should]) {
    check('the name that is said in ' . substr((string) json_encode([$type, $text]), 0, 200), Logins::nameTyped($type, $text), $should);
}
check('a form that PHP has taken apart says the same', [Logins::nameTyped('', '', ['user' => ['email' => 'Ana@Mail.net', 'password' => 'x'], 'remember' => '1']), Logins::nameTyped('', '', ['password' => 'x'])], ['Ana@Mail.net', '']);
foreach ($small['markings'] as [$key, $when, $whose, $names, $saidAlong, $made, $asked]) {
    $marks = new Marks($key);
    check("the marks of $key", [$marks->names(), $marks->saidAlong(), $marks->made($when, $whose)], [$names, $saidAlong, $made]);
    foreach ($asked as [$value, $should]) {
        check("a mark of $key read: $value", $marks->read($value), $should);
    }
}

// ---- whole days: after each request, who answered it

/** Keeps everything in memory: a day at a website in no time. */
final class Memory implements Store
{
    public $kept = [];
    public $writes = 0;
    /** What the website says with everything is about no visitor (House.php): how often that is written is counted apart (stories/house.php). */
    public $ofTheWebsite = 0;
    /** Nothing can be written any more, as on a full disk. */
    public $isFull = false;
    private $now;

    public function __construct(callable $now)
    {
        $this->now = $now;
    }

    public function get(string $name): ?array
    {
        $entry = $this->kept[$name] ?? null;
        return $entry !== null && $entry[0] > ($this->now)() ? $entry[1] : null;
    }

    public function put(string $name, array $value, int $seconds): bool
    {
        if ($this->isFull) {
            return false;
        }
        strncmp($name, 'house-', 6) === 0 ? $this->ofTheWebsite++ : $this->writes++;
        $this->kept[$name] = [($this->now)() + $seconds, $value];
        return true;
    }

    public function change(string $name, callable $change, int $seconds): array
    {
        $value = $change($this->get($name) ?? []);
        $this->put($name, $value, $seconds);
        return $value;
    }

    public function forget(string $name): void
    {
        unset($this->kept[$name]);
    }

    public function drop(string $kind): void
    {
        foreach (array_keys($this->kept) as $name) {
            if (strncmp((string) $name, $kind, strlen($kind)) === 0) {
                unset($this->kept[$name]);
            }
        }
    }
}

foreach ($small['street'] as $nth => [$isOpen, $comes]) {
    $at = 1810000000;
    $clock = static function () use (&$at): int {
        return $at;
    };
    $street = new Street(new Memory($clock), $clock, $isOpen);
    $whose = [];
    foreach ($comes as [$later, $connected, $headers]) {
        $at += $later;
        $who = $street->whose($connected, $headers);
        // Node says of one request that it came by such a server, and PHP of the address. Only what was handed on came by one, and all that comes from the owner's own network.
        $isByOne = Visitors::isHandedOn($headers) || !Visitors::isPublic($connected);
        $whose[] = array_merge($who, [!$who[1] && $isByOne && $street->isManys($who[0])]);
    }
    check("whose requests they are by how people come, day $nth", $whose, array_column($comes, 3));
}

$clock = 0;
$now = static function () use (&$clock) {
    return $clock;
};
foreach ($small['counted'] as $nth => [$servers, $comes]) {
    $clock = 1810000000;
    $count = new Count(new Memory($now), $now);
    $whose = [];
    foreach ($comes as [$later, $connected, $headers]) {
        $clock += $later;
        // Where the web server has taken away what there was to count, PHP goes by who connected. Node never does: it is the web server there.
        $who = isset($headers['x-forwarded-for']) ? $count->whose($servers, $connected, $headers) : null;
        $whose[] = $who === null ? null : array_merge($who, [!$who[1] && $count->isManys($who[0])]);
    }
    $should = array_map(static function (array $come): ?array {
        return isset($come[2]['x-forwarded-for']) ? $come[3] : null;
    }, $comes);
    check("whose requests they are by how many servers were counted, day $nth", $whose, $should);
}
// Which tokens the website is seen to make, and which ones somebody made of them.
$clock = 1810000000;
foreach ($small['forgeries']['played'] as $nth => $steps) {
    $forgeries = new Tokens(new Memory($now), $now);
    $as = static function (int $at, string $called) use ($small): array {
        return ['mark' => "m$at"] + Tokens::of($small['forgeries']['all'][$at], $called, 'cd_x');
    };
    foreach ($steps as $step => [$what, $at, $called, $by]) {
        if ($what === 'makes') {
            $forgeries->makes([$as($at, $called)], $by);
            continue;
        }
        [$login, $should] = [$steps[$step][4], $steps[$step][5]];
        $forged = $forgeries->forgedIn([$as($at, $called)], $by, static function () use ($login): string {
            return $login === null ? '' : "l$login";
        });
        check("forged at website $nth, step $step", $forged, $should === null ? null : ['mark' => "m$should[0]", 'own' => "m$should[1]", 'login' => $should[2] === null ? '' : "l$should[2]", 'isOneOfSeveral' => $should[3]]);
    }
}
// One hand with the logins of several people: which of them have been at it, and when.
$timesKnown = 0;
foreach ($small['hands']['played'] as $nth => $steps) {
    $hands = new Hands(new Memory($now), $now);
    foreach ($steps as $step => [$clock, $host, $at, $method, $id, $whose, $status, $should, $rests]) {
        $involved = array_keys($hands->answered('a tool', new Request($method, $small['hands']['things'][$at], ['host' => $host], '203.0.113.9'), ['id' => "id $id", 'whose' => "whose $whose", 'name' => "name $id"], $status));
        natsort($involved);
        $involved = array_values($involved);
        check("known in hand $nth, step $step", $involved, array_map(static function (int $one): string {
            return "id $one";
        }, $should));
        if ($should !== []) {
            $timesKnown++;
            $hands->forget('a tool', $rests);
        }
    }
}
check('and that is so in some hundreds of them', $timesKnown > 200, true);
// What a website says along with whatever it answers.
foreach ($small['houses'] as $nth => $steps) {
    $house = new House(new Memory($now), $now, static function (array $list) {
        return $list[0];
    });
    foreach ($steps as $step => $said) {
        $clock = $said[0];
        if (count($said) === 5) {
            $house->hears($said[1], $said[2], $said[3], $said[4]);
            continue;
        }
        $known = $house->says($said[1]);
        check("what website $nth says with everything, step $step", $known === null ? null : [array_map(null, array_map('strval', array_keys($known['headers'])), array_values($known['headers'])), $known['names']], $said[2]);
    }
}
// What has been played goes, here and after the days: PHP 7.4 has no room for all of it at once.
unset($small, $as, $vectors['small']);
$clock = 0;
/** What the maze service says of the website's addresses, of what stands in front of it, for how long its list is good, and whom other copies of the plugin hold. */
[$doors, $front, $ttl, $elsewhere, $light] = [null, null, 3600, [], []];
/** Stands in for the maze service. */
$service = static function (string $method, string $address, array $headers, ?string $body) use (&$doors, &$front, &$ttl, &$elsewhere, &$light) {
    if (substr($address, -8) === '/v1/pack') {
        return ['status' => 200, 'body' => json_encode(['version' => '1', 'mode' => 'active', 'ttlSeconds' => $ttl, 'traps' => ['/.env', '/.git/config', '/.DS_Store'], 'prefixes' => [], 'headers' => new \stdClass(), 'advertise' => ['robots' => [], 'links' => [], 'comments' => []], 'hunt' => true, 'watch' => false, 'held' => $elsewhere, 'light' => $light, 'logins' => [], 'marks' => [], 'lets' => true, 'known' => '1', 'site' => 'https://shop.example.com/', 'front' => $front, 'doors' => $doors])];
    }
    if (substr($address, -8) === '/v1/door') {
        return ['status' => 200, 'body' => '{}'];
    }
    if (strpos($address, '/v1/known/') !== false) {
        return ['status' => 200, 'body' => '{"version":"1","ranges":["66.249.64.0/19"]}'];
    }
    $said = json_decode((string) $body, true);
    return ['status' => 200, 'body' => json_encode($said['observe'] ? ['pass' => true] : ['pass' => false, 'status' => $said['held'] && $said['method'] !== 'GET' ? 403 : 200, 'headers' => [['content-type', 'text/plain']], 'bodyBase64' => 'eA=='])];
};
$agree = 0;
// Each of them is a text of its own, and opened when it is played: all of them at once take PHP 7.4 most of a gigabyte.
['texts' => $texts, 'days' => $days] = json_decode((string) file_get_contents(__DIR__ . '/vectors-days.json'), true);
foreach ($days as $day => $written) {
    if (!$isPlayed($day)) {
        continue;
    }
    ['began' => $clock, 'doors' => $doors, 'front' => $front, 'ttl' => $ttl, 'held' => $elsewhere, 'light' => $light, 'leftOut' => $leftOut, 'steps' => $steps] = json_decode($written, true);
    $store = new Memory($now);
    $options = ['key' => $vectors['siteKey'], 'connected' => true, 'send' => $service, 'freshRules' => false, 'sessionCookies' => $leftOut, 'warn' => 'strlen'];
    (new Maze($store, $options, $now))->refresh();
    foreach ($steps as $number => $step) {
        [$at, $name, $address, $method, $target, $headers, $status, $should, $sent, $type, $text] = $step;
        $clock = $at;
        $isNews = isset($step[11]);
        $elsewhere = $step[11] ?? $elsewhere;
        // As in life: everything but what is in the store is forgotten between two requests.
        $maze = new Maze($store, $options, $now);
        ($isNews || $maze->isStale()) && $maze->refresh();
        $request = new Request($method, $target, $headers + ['host' => 'shop.example.com'], $address);
        $request->sent = $sent;
        $outcome = $maze->handle($request, static function () use ($step, $status): int {
            return $step[13] ?? $status;
        });
        // Where the website says itself that there is nothing, the maze may answer in its place.
        if ($status === 404 && ($outcome === null || $outcome->do === Outcome::OUTSIDE)) {
            $outcome = $maze->nothingThere($request) ?? $outcome;
        }
        if ($outcome !== null && $outcome->do !== Outcome::ANSWER) {
            // What goes out is what the website shows a stranger.
            $maze->showed(...($step[14] ?? [$status, $type ?: 'text/html']));
        }
        $isLooked = $outcome === null && $text !== null && $maze->isDue($request);
        $isSample = $isLooked && $maze->isSample($request);
        $isKept = $isLooked && $status < 300 && Leaks::isLookedThrough($type) && $maze->keepsBack($request, $type, $texts[$text], 'shop.example.com', $isSample) !== null;
        if ($outcome === null) {
            $maze->answered($request, $status, $step[15] ?? [], null, '', false, $step[12] ?? false, $type, $step[16] ?? '');
        }
        $is = $outcome !== null ? 'plugin' : ($isKept ? 'kept' : 'website');
        $agree += $is === $should ? 1 : 0;
        Checked::$all++;
        if ($is !== $should) {
            Checked::$wrong[] = "day $day, request $number: $name, $method $target from $address, answered $status\n      is:     $is\n      should: $should";
            // From the first difference on the two days are not the same day any more.
            break;
        }
    }
}
echo count(array_filter(array_keys($days), $isPlayed)) . " days, $agree requests decided alike\n";
[$doors, $front, $ttl, $elsewhere, $light] = [null, null, 3600, [], []];
unset($days, $texts, $steps, $step);

foreach ($isPlayed(0) ? glob(__DIR__ . '/stories/*.php') : [] as $story) {
    require $story;
}

echo PHP_VERSION . ': ' . (Checked::$all - count(Checked::$wrong)) . ' of ' . Checked::$all . " right\n";
foreach (array_slice(Checked::$wrong, 0, Checked::$shown) as $one) {
    echo "  WRONG $one\n";
}
exit(Checked::$wrong === [] ? 0 : 1);
