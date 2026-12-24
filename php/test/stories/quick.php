<?php
// Nobody can keep a website busy with a long address, a long header or a long form, and nobody hides anything in one. A
// pattern that goes over a text again from each of its letters takes a second for what should take a moment. And PHP has
// a limit of its own for that: beyond it a pattern says neither yes nor no. The same as plugin/test/quick.test.ts, and
// what is PHP's own in it: that a look which PHP gave up on never counts as nothing found.

namespace Cantic\Decoy;

$fills = ['a', '1', 'a1', ',', '}', '{', '[', ']', ' ', '%2', '%20', '%25', '.', '/', 'a/', '-', '@', 'a@', 'a@b.', "'", '"', '=', '&', 'a=&', '/*', "\n", "\r\n", 'select ', '${', '{{', '<a ', "\u{c720}", 'x-', '_', ':', '"a":', '"a": "', 'http:', ' or ', '\\', '\\"', '../', ';', 'a=1;', 'a, ', "\t", 'a b ', 'a.b.', '(', ')'];
$long = static function (string $piece, int $letters): string {
    return substr(str_repeat($piece, (int) ceil($letters / strlen($piece))), 0, $letters);
};
/** The least of three times, in thousandths of a second: the machine may have been busy with something else. */
$quickest = static function (callable $work): float {
    $least = INF;
    for ($time = 0; $time < 3 && $least > 2; $time++) {
        $started = microtime(true);
        $work();
        $least = min($least, (microtime(true) - $started) * 1000);
    }
    return $least;
};

// ---- every pattern in the code, and in the rules

$isPattern = static function (string $text): bool {
    return strlen($text) > 3 && preg_match('~^([/\~]).+\1[imsuxDUA]*$~s', $text) === 1 && @preg_match($text, '') !== false;
};
$patterns = [];
$collect = static function ($value, string $where) use (&$collect, &$patterns, $isPattern): void {
    foreach (is_array($value) ? $value : [] as $name => $inner) {
        $collect($inner, "$where $name");
    }
    if (is_string($value) && $isPattern($value) && !isset($patterns[$value])) {
        $patterns[$value] = $where;
    }
};
foreach (glob("$root/lib/*.php") ?: [] as $file) {
    foreach (token_get_all((string) file_get_contents($file)) as $token) {
        if (is_array($token) && $token[0] === T_CONSTANT_ENCAPSED_STRING) {
            // A text between quotation marks, with nothing in it that would run.
            $collect(eval("return $token[1];"), basename($file) . ":$token[2]");
        }
    }
    $class = __NAMESPACE__ . '\\' . basename($file, '.php');
    class_exists($class, false) && $collect((new \ReflectionClass($class))->getConstants(), basename($file));
}
$inCode = count($patterns);
foreach (['signs', 'known', 'sent', 'addresses', 'visitors', 'leaks'] as $part) {
    $collect(Rules::current()->$part, "rules.json $part");
}
check('there are as many patterns as there should be', $inCode > 200 && count($patterns) > $inCode + 80, true);
// Without the machine code that PHP makes of patterns each takes ten times as long, and is given a shorter text.
[$letters, $most] = hasMachineCode() ? [16000, 25] : [4000, 50];
$wrong = [];
foreach ($patterns as $pattern => $where) {
    foreach ($fills as $fill) {
        foreach (['!', "\0", "\n"] as $end) {
            $text = $long($fill, $letters) . $end;
            $took = $quickest(static function () use ($pattern, $text, &$is): void {
                $is = @preg_match($pattern, $text);
            });
            if ($took > $most || ($is === false && preg_last_error() !== PREG_BAD_UTF8_ERROR)) {
                $wrong[] = "$where on $fill: " . ($is === false ? 'PHP gives up' : round($took) . ' ms') . ' ' . substr($pattern, 0, 80);
            }
        }
    }
}
check('a very long text is gone over once by each of them, and PHP gives up on none', $wrong, []);
// The same for words as people write them, in alphabets whose letters have two or three bytes.
[$texts, $wrong] = [require dirname(__DIR__) . '/alphabets.php', []];
foreach ($patterns as $pattern => $where) {
    foreach ($texts as $alphabet => $piece) {
        $text = $long($piece, $letters);
        $took = $quickest(static function () use ($pattern, $text, &$is): void {
            $is = @preg_match($pattern, $text);
        });
        if ($took > $most || ($is === false && preg_last_error() !== PREG_BAD_UTF8_ERROR)) {
            $wrong[] = "$where in $alphabet: " . ($is === false ? 'PHP gives up' : round($took) . ' ms') . ' ' . substr($pattern, 0, 80);
        }
    }
}
check('and so is an ordinary text, in whatever alphabet', $wrong, []);
foreach (['with the machine code that PHP makes of patterns' => 1, 'without it' => 0] as $how => $jit) {
    exec(escapeshellarg(PHP_BINARY) . " -d pcre.jit=$jit " . escapeshellarg(dirname(__DIR__) . '/alphabets.php') . ' 2>&1', $said);
    check("a letter of a thousand words or of twenty thousand is read in a moment, $how", $said, []);
    $said = [];
}
// A hundred letters are a hundred, however many bytes they have.
$shortened = new \ReflectionMethod(Sent::class, 'shortened');
PHP_VERSION_ID < 80100 && $shortened->setAccessible(true);
$isWhole = static function (string $word) use ($shortened): bool {
    $text = str_repeat("$word ", 40);
    return $shortened->invoke(null, $text) === $text;
};
check('only a row of very many letters is taken for nothing', array_map($isWhole, [str_repeat("\u{4e00}", 100), str_repeat("\u{3b1}", 160), str_repeat('a', 299), str_repeat("\u{4e00}", 300), str_repeat('a', 300)]), [true, true, true, false, false]);

// ---- wherever a visitor puts it

$program = ['user-agent' => 'curl/8.7'];
$inForms = 'application/x-www-form-urlencoded';
$looks = [
    'in an address' => static function (string $text) use ($program) { Signs::of('GET', "/$text", $program); },
    'in a query' => static function (string $text) use ($program) { Signs::of('GET', "/x?a=$text", $program); },
    'in a header' => static function (string $text) { Signs::of('GET', '/', ['user-agent' => $text, 'x-anything' => $text, 'cookie' => $text, 'authorization' => $text, 'forwarded' => $text]); },
    'in what is told of an address' => static function (string $text) { Signs::pathWithoutSecrets("/$text"); Signs::withoutSecrets("a=$text"); Signs::withoutSecrets($text); Signs::shapeOf("/$text"); },
    'in an address that somebody was told of' => static function (string $text) { Signs::wasToldOf('/a', "b=$text"); },
    'in a form' => static function (string $text) use ($inForms) { Sent::signs($inForms, "id=$text", false, true, true); },
    'in what the website says' => static function (string $text) { Leaks::lootIn('/api/orders', 'application/json', $text, 'shop.example.com', '', false); Leaks::givesAway('/api/orders', 'application/json', $text, 'shop.example.com'); },
    'in many calls of WordPress in one' => static function (string $text) {
        Held::wrongCall("<methodCall><methodName>system.multicall</methodName><params><param><value><name>methodName</name><value>$text</methodCall>", static function (): string {
            return 'made up';
        });
    },
    'in what is looked through for shops' => static function (string $text) { Whose::withoutPlaces("{\"stores\":[$text", '/api/shop/x'); },
];
$slow = [];
foreach ($looks as $where => $look) {
    foreach ($fills as $fill) {
        $text = $long($fill, $letters);
        $took = $quickest(static function () use ($look, $text): void {
            $look($text);
        });
        $took < 2 * $most || $slow[] = "$where: $fill " . round($took) . ' ms';
    }
}
check('it costs next to nothing', $slow, []);
// The name of a field may be as long as all that was sent, with a bracket in every place and the end of a line behind them.
$name = str_repeat('[', 120000) . "\n";
$took = $quickest(static function () use ($name, $inForms): void {
    foreach ([['application/json', (string) json_encode([$name => "x' or 1=1"])], [$inForms, "$name=x' or 1=1"]] as [$type, $sent]) {
        Sent::signs($type, $sent, false, true, true);
    }
});
check('nor does the name of a field, however many brackets are in it', $took < 8 * $most, true);
// An answer is read for half a million letters. PHP looks for a letter that a pattern cannot do without in all that is left of a text, each time that it is asked.
$slow = [];
foreach (array_merge($fills, ['"', '""', '"a"', '"a":1,', '{"a"', '[{"last_name":"Ruiz"},', '"street":[', '"address":"a ', '{"address":"']) as $fill) {
    foreach (['whose telephones are in it' => static function (string $text) { Whose::withoutPlaces($text, '/api/shop/x'); }, 'what of it is for nobody' => static function (string $text) { Leaks::lootIn('/api/x', 'application/json', $text, 'shop.example.com', 'page=2', false); }] as $what => $look) {
        $text = $long($fill, Leaks::LOOKED_THROUGH);
        $took = $quickest(static function () use ($look, $text): void {
            $look($text);
        });
        $took < 1500 || $slow[] = "$what: $fill " . round($took) . ' ms';
    }
}
check('nor does a very long answer keep PHP busy, whatever stands in it', $slow, []);

// ---- whatever comes, in whatever order

$trick = "x' or '1'='1";
foreach ([
    'addresses in addresses' => (string) json_encode(['url' => str_repeat('http:?a=', 14000), 'email' => $trick], JSON_UNESCAPED_SLASHES),
    'lists' => "{\"email\":\"$trick\",\"a\":" . str_repeat('[', 50000) . str_repeat(']', 50000) . '}',
    'things in things' => "{\"email\":\"$trick\",\"b\":" . str_repeat('{"a":', 15000) . '1' . str_repeat('}', 15000) . '}',
] as $what => $sent) {
    foreach ([true, false] as $isTool) {
        check("however deep one thing stands in another, the rest is looked at: $what", in_array('injection', array_column(Sent::signs('application/json', $sent, false, true, $isTool), 'sign'), true), true);
    }
}
// The same every time, so that a failure can be looked at. A warning of PHP's is one as well.
$seed = 11;
$next = static function (int $many) use (&$seed): int {
    $seed = ($seed * 1103515245 + 12345) & 0x7fffffff;
    return ($seed >> 8) % $many;
};
$pieces = ['%', '%2', '%ff', '%c0%af', '%u2215', "'", '"', '\\', "\xed\xa0\x80", "\xff", "\xbf\xec", "\0", "\r\n", ' ', '+', '&', '=', '?', '#', '//', '../', 'http:?a=', 'https://a.b/?', '[', ']', '{', '}', '${', '<', '>', '<!ENTITY', '&#x110000;', '&#0;', '__proto__', 'constructor', 'email', 'id', 'url', '$ne', '1', 'union select', ' or ', '/*', '*/', "\u{c720}", "\u{1f600}", '":"', "------b7f\r\n", 'name="', 'filename="', 'query{a(b:"', '\\ud800', '9'];
$failed = [];
for ($time = 0; $time < 5000; $time++) {
    $text = '';
    for ($count = 1 + $next(20); $count > 0; $count--) {
        $text .= str_repeat($pieces[$next(count($pieces))], $next(40) === 0 ? 500 : 1);
    }
    $type = ['application/json', $inForms, 'multipart/form-data; boundary=----b7f', 'text/xml', 'application/graphql', ''][$next(6)];
    try {
        Sent::signs($type, $text, $next(2) === 0, $next(2) === 0, $next(2) === 0);
        Signs::of('GET', "/$text", $program);
        Signs::of('GET', "/?$text", []);
        Signs::withoutSecrets($text);
        Signs::pathWithoutSecrets($text);
        Signs::wasToldOf("/$text", $text);
        Signs::isNobodys(['x-a' => $text, 'cookie' => $text], $text);
        Leaks::lootIn('/api/orders', $type, $text, 'a.b', $text, false);
        Whose::withoutPlaces($text, '/api/shop/x');
        Leaks::givesAway('/api/orders', $type, $text, 'a.b');
        Signs::doorNamed("/$text");
        (new Sent('multipart/form-data; boundary=----b7f', true, true))->form([$text => $text, 'a' => [$text]], ['f' => ['name' => $text]]);
        Sent::asItWas([$text => $text, 'a' => [$text]], ['f' => ['name' => $text]]);
    } catch (\Throwable $error) {
        $failed[] = $error->getMessage() . ' at ' . basename($error->getFile()) . ':' . $error->getLine() . " in $type " . substr($text, 0, 200);
    }
}
check('nothing that is sent ends a look at it', array_slice($failed, 0, 3), []);

// ---- where PHP gives up

/** Asks something of PHP with another limit than usual, and without its machine code, which counts in another way. */
$limited = static function (int $limit, callable $asks) {
    [$jit, $before] = [(string) ini_get('pcre.jit'), (string) ini_get('pcre.backtrack_limit')];
    ini_set('pcre.jit', '0');
    ini_set('pcre.backtrack_limit', (string) $limit);
    try {
        return $asks();
    } finally {
        ini_set('pcre.jit', $jit);
        ini_set('pcre.backtrack_limit', $before);
    }
};
// Something that is not there is looked for from the first letter to the last, and back again.
$pattern = '~(?:a|x)*(?:b1|c2)~';
[$row, $gaveUp] = [str_repeat('a', 16000) . ' ', null];
$answers = $limited(20000, static function () use ($pattern, $row, &$gaveUp): array {
    $gaveUp = @preg_match($pattern, $row . 'c b') === false;
    $all = [];
    $count = Rules::each($pattern, $row . 'aab1 xc2 c', 100, static function (array $found) use (&$all): void {
        $all[] = $found[0];
    });
    return [Rules::finds($pattern, $row . 'aab1 c'), Rules::finds($pattern, $row . 'c b'), array_values(array_unique($all)), $count === count($all)];
});
check('PHP gives up on a long text: it is read piece by piece, and what is in it is found all the same', [$gaveUp, $answers], [true, [true, false, ['aab1', 'xc2'], true]]);
$three = [];
$count = Rules::each('~(\d)(a)?~', '1a 2 3a 4', 3, static function (array $found) use (&$three): void {
    $three[] = $found;
});
check('what is found is handed over one after another, and no more than was asked for', [$count, $three], [3, [['1a', '1', 'a'], ['2', '2'], ['3a', '3', 'a']]]);
check('where it gives up on a piece as well, that is no no', $limited(100, static function () use ($pattern, $row): bool {
    return Rules::finds("$pattern", $row . 'c b');
}), true);
check('but a pattern that is broken finds nothing', @Rules::finds('~(~', 'a'), false);
$edges = [];
foreach ([0, 990, 1000, 1990, 2000, 2990, 7995, 15980] as $at) {
    $edges[] = $limited(20000, static function () use ($pattern, $at): bool {
        // A letter that ends each row keeps the whole of it from being gone through at once.
        return Rules::finds($pattern, substr_replace(str_repeat('a', 16000) . ' ', ' ' . str_repeat('x', 900) . 'b1 ', $at, 0));
    });
}
check('and nothing is lost between two pieces, wherever it stands', $edges, array_fill(0, 8, true));
