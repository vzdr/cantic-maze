<?php
// What is PHP's own in looking at what was sent: that it takes a form in parts apart itself, how far down it goes into
// JSON, and that none of it takes long, however it is made.

namespace Cantic\Decoy;

$noAddress = "x' or '1'='1";
$said = static function (array $found): array {
    return array_map(static function (array $one): string {
        return "$one[sign] in $one[about]";
    }, $found);
};
$signsOf = static function (string $type, string $sent, bool $isBare = true, bool $isCut = false) use ($said): array {
    return $said(Sent::signs($type, $sent, $isCut, $isBare, false));
};

// ---- a form in parts, as PHP has it

$type = 'multipart/form-data; boundary=----b7f';
/** What is seen in such a form that PHP took apart: its fields as in $_POST, and its files as in $_FILES. */
$inParts = static function (array $fields, array $files = [], bool $isBare = true, bool $isTool = false) use ($type, $said): array {
    return $said((new Sent($type, $isBare, $isTool))->form($fields, $files));
};
$file = static function ($name, $whole = null): array {
    return ['name' => $name] + ($whole === null ? [] : ['full_path' => $whole]) + ['type' => 'image/png', 'tmp_name' => '/tmp/x', 'error' => 0, 'size' => 1];
};
check('a form in parts is put together again as it may have been sent', Sent::asItWas(['note' => 'hello', 'user' => ['email' => 'ana@mail.net', 'tags' => ['a', 'b']]], ['cv' => $file('me.pdf', 'papers/me.pdf')]), "----\r\nContent-Disposition: form-data; name=\"cv\"; filename=\"me.pdf\"\r\n\r\n\r\n" . implode('', array_map(static function (array $field): string {
    return "----\r\nContent-Disposition: form-data; name=\"$field[0]\"\r\n\r\n$field[1]\r\n";
}, [['note', 'hello'], ['user[email]', 'ana@mail.net'], ['user[tags][0]', 'a'], ['user[tags][1]', 'b']])));
check('and looked at like any', [$inParts(['user' => ['email' => $noAddress]]), $inParts(['message' => "What does $noAddress do?", 'password' => $noAddress]), $inParts(['payload' => json_encode(['email' => $noAddress])])], [["injection in email=$noAddress"], [], ["injection in email=$noAddress"]]);
check('whatever stands in a name', [$inParts(['a"b\\c' => 'x', 'say "email' => $noAddress, '__proto__' => ['admin' => '1']]), $inParts([0 => ['id' => $noAddress]])], [['pollution in __proto__[admin]', "injection in say \"email=$noAddress"], ["injection in id=$noAddress"]]);
// PHP keeps what stands in the brackets of a name as it was sent. A website may put it into a question to its database as it is, as Drupal did.
check('a trick in a name', [$inParts(['name' => ['0; drop table users' => 'x']]), $inParts(['a' => ["x' or 1=1 -- " => 'x']]), $inParts(['a' => ['First name' => 'x', "Prénom d'usage" => 'x', '¿Cuántos son?' => 'x']])], [['injection in a name: name[0; drop table users]'], ["injection in a name: a[x' or 1=1 -- ]"], []]);
check('a question to the database where somebody signs in', [$inParts(['email' => ['$ne' => ''], 'pwd' => 'x']), $inParts(['filter' => ['$ne' => ''], 'token' => 'x'])], [['injection in email'], []]);
// PHP writes "user.email" and "order id" as user_email and order_id. The last word of a name says what it is all the same.
check('a field that PHP has under another name', array_map(static function (string $name) use ($inParts, $noAddress): array {
    return $inParts([strtr($name, '. ', '__') => $noAddress]);
}, ['user.email', 'order id', 'user.password', 'my.pass word', 'form.message', 'x.data 7']), [["injection in user_email=$noAddress"], ["injection in order_id=$noAddress"], [], [], ["injection in form_message=$noAddress"], ["injection in x_data_7=$noAddress"]]);
foreach ([
    'the name alone' => [$file('photo.png'), []],
    'with the folders below the one that was chosen' => [$file('beach.png', 'holiday/2026/beach.png'), []],
    'one that leads out of its folder' => [$file('page.js', '../../app/page.js'), ['traversal in ../../app/page.js']],
    'one of several' => [$file(['a' => ['x.png', 'y.png']], ['a' => ['x.png', '..\\y.png']]), ['traversal in ..\\y.png']],
    'one that hides it, which PHP before 8.1 has as well' => [$file('%2e%2e%2fy.png'), ['traversal in %2e%2e%2fy.png']],
    'one that nobody chose' => [$file('', ''), []],
] as $what => [$one, $should]) {
    check("the name of a file, $what", $inParts([], ['photo' => $one]), $should);
}
check('nothing of a file that is large, or of a field, is copied without end', strlen(Sent::asItWas(['a' => str_repeat('a', 5000000), 'b' => 'b', 'c' => 'c'], [])) < 2 * Sent::LOOKED_AT, true);

// ---- a program that somebody puts on the website

foreach (['shell.php', 'cv.pHp7', 'photo.phtml', 'a.php.', 'a.php ', "a.php\u{a0}", "a.php\u{3000}", 'a.asp;.jpg', 'x.jsp', '.htaccess', 'web.config', '.user.ini', 'a.phar'] as $name) {
    $ways = ['alone' => $file($name), 'with its folder' => $file($name, "up/$name"), 'as the second of two' => $file(['a.png', $name]), 'further in' => $file(['a' => ['b' => ['a.png', $name]]], ['a' => ['b' => ['a.png', "c/$name"]]])];
    foreach ($ways as $how => $one) {
        check("somebody who is not signed in puts up $name, $how", array_values(array_unique(array_map(static function (string $seen): string {
            return explode(' ', $seen)[0];
        }, $inParts([], ['cv' => $one])))), ['exploit']);
        check("whoever is signed in puts up themes and plugins: $name, $how", $inParts([], ['cv' => $one], false), []);
    }
}
foreach (['cv.pdf', 'index.php.png', 'photo.jpg', 'my php cv.docx', 'notes on asp.net.pdf', 'data.json', 'plugin.zip', 'phpinfo.txt'] as $name) {
    check("$name is no program", $inParts([], ['cv' => $file($name, $name)]), []);
}
$behind = $inParts(['a' => str_repeat('a ', Sent::LOOKED_AT), 'email' => $noAddress], ['photo' => $file('large.jpg'), 'cv' => $file('shell.php')]);
check('however much is sent before it: PHP has the names of all files', $behind, ['exploit in shell.php']);
check('whatever stands between the parts: there PHP is not as strict as others', $said((new Sent('multipart/form-data, boundary =' . str_repeat('b', 300), true, true))->form(['email' => $noAddress], ['cv' => $file('shell.php')])), ['exploit in shell.php', "injection in email=$noAddress"]);
// PHP takes no name like this for a file's, and hands on what it holds as a field: then there is no file.
check('a program in the place of a form', [$signsOf('', '<?php echo 1;'), $signsOf('application/x-www-form-urlencoded', "\n<?=system('id')?>"), $signsOf('', '<?php echo 1;', false), $signsOf('text/xml', '<?xml version="1.0"?><a>1</a>')], [['command in a program'], ['command in a program'], [], []]);

// ---- letters that are none, and what PHP does not read by itself

$wide = 'application/json';
check('a trick beside a letter that is none', [$signsOf($wide, "{\"note\":\"\xff\",\"email\":\"$noAddress\"}"), $signsOf('application/x-www-form-urlencoded', 'email=%ff%2527+or+%25271%2527%253D%25271')], [["injection in email=$noAddress"], ["injection in email=\u{fffd}%27 or %271%27%3D%271"]]);
// Milk, in the way older Korean shops write it: two letters, of which the second is what hides a slash elsewhere.
$milk = "\xbf\xec\xc0\xaf";
foreach (['application/x-www-form-urlencoded' => 'keyword=' . rawurlencode($milk) . '&p=' . rawurlencode($milk), $wide => "{\"keyword\":\"$milk\",\"p\":\"$milk\"}"] as $kind => $sent) {
    check("letters of an older website show nothing, as $kind", $signsOf($kind, $sent), []);
}
foreach (['application/x-www-form-urlencoded' => 'keyword=' . rawurlencode($milk) . '&p=' . rawurlencode("$milk $noAddress"), $wide => "{\"keyword\":\"$milk\",\"p\":\"$milk $noAddress\"}"] as $kind => $sent) {
    check("and hide nothing beside them, as $kind", array_map(static function (string $one): string {
        return substr($one, 0, 14);
    }, $signsOf($kind, $sent)), ['injection in p']);
}
check('and in a form that PHP took apart', [$inParts(['keyword' => $milk, 'p' => $milk]), count($inParts(['keyword' => $milk, 'p' => "$milk $noAddress"]))], [[], 1]);
$inAddress = static function (string $target, array $headers = ['user-agent' => 'Mozilla/5.0']): array {
    return array_column(Signs::of('GET', $target, $headers), 'sign');
};
check('nor in an address, with percent signs or as they are', [$inAddress('/search?q=' . rawurlencode($milk)), $inAddress("/search?q=$milk"), $inAddress("/shop/$milk?x=$milk"), $inAddress("/search?x=$milk&id=1%20or%201=1"), $inAddress("/x?id=$milk' or '1'='1"), $inAddress("/x?id=1\xa0or\xa01=1"), $inAddress("/$milk/../../etc/passwd")], [[], [], [], ['injection'], ['injection'], ['injection'], ['traversal']]);
check('a program that searches for nothing but a trick, beside such a letter', $inAddress("/search?q=$milk' or '1'='1", ['user-agent' => 'curl/8.7']), ['injection']);
check('and one that asks a question with it', $inAddress("/search?q=$milk what is the meaning of ' or '1'='1", ['user-agent' => 'curl/8.7']), ['probe']);
check('with the mark that some put before a text', $signsOf($wide, "\xef\xbb\xbf{\"email\":\"$noAddress\"}"), ["injection in email=$noAddress"]);
check('beside half a letter, for which PHP reads none of it', $signsOf($wide, "{\"note\":\"\\ud83c\",\"email\":\"$noAddress\"}"), ["injection in email=$noAddress"]);
foreach ([400, 600, 20000] as $deep) {
    check("$deep steps down", $signsOf($wide, str_repeat('{"a":', $deep) . "{\"email\":\"$noAddress\"}" . str_repeat('}', $deep)), ["injection in email=$noAddress"]);
}
check('in a form as well', $signsOf('application/x-www-form-urlencoded', http_build_query(['payload' => str_repeat('[', 600) . "{\"email\":\"$noAddress\"}" . str_repeat(']', 600)])), ["injection in email=$noAddress"]);

// ---- to its end, however long it is

/** What is seen in a request, the way it is looked at. */
$inRequest = static function (string $type, string $sent, array $headers = []) use ($said): array {
    $request = new Request('POST', '/api/contacts', ['content-type' => $type] + $headers, '203.0.113.9');
    $request->sent = $sent;
    return $said(Sent::in($request, true, false, false));
};
$pad = str_repeat('It is nice here. ', 9000);
$withWords = (string) json_encode(['email' => $noAddress, 'note' => 'What is the best way to do this?']);
foreach ([
    'JSON' => [$wide, (string) json_encode(['pad' => [$pad, $pad, $pad], 'email' => $noAddress])], 'JSON in JSON' => [$wide, (string) json_encode(['pad' => $pad, 'data' => $withWords])], 'a form' => ['application/x-www-form-urlencoded', 'message=' . rawurlencode($pad) . '&email=' . rawurlencode($noAddress)],
    'JSON in a form' => ['application/x-www-form-urlencoded', 'message=' . rawurlencode($pad) . '&data=' . rawurlencode($withWords)], 'a letter that is none, where the second piece begins' => [$wide, '{"pad":"' . str_repeat('a', Sent::LOOKED_AT - 8) . "\xff\xff" . str_repeat('It is nice. ', 90) . "\",\"email\":\"$noAddress\"}"],
    'very many spaces' => [$wide, str_repeat(' ', 300000) . $withWords], 'a file' => [$type, "------b7f\r\nContent-Disposition: form-data; name=\"a\"; filename=\"a.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n" . str_repeat("\xff\xd8 ", 200000) . "\r\n------b7f\r\nContent-Disposition: form-data; name=\"email\"\r\n\r\n$noAddress\r\n------b7f--\r\n"],
] as $what => [$kind, $sent]) {
    check("a trick behind much else in $what", $inRequest($kind, $sent), ["injection in email=$noAddress"]);
}
check('a form that PHP took apart: a trick behind a long text, and in JSON that is longer than a piece', [$inParts(['message' => $pad . $pad, 'email' => $noAddress]), $inParts(['data' => (string) json_encode(['pad' => $pad . $pad, 'user' => ['email' => $noAddress], 'n' => 1])]), count($inParts(['email' => str_repeat('a', 300000) . $noAddress]))], [["injection in email=$noAddress"], ["injection in email=$noAddress"], 1]);
check('and in letters of two bytes, which PHP hands on as they are', $inParts(['email' => implode("\0", str_split($noAddress)) . "\0"]), ["injection in email=$noAddress"]);
// The row that ends a file may stand in two pieces, wherever it is cut.
$first = "------b7f\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"a.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n" . str_repeat("\xff", 3000) . "\r\n";
$both = "$first------b7f\r\nContent-Disposition: form-data; name=\"email\"\r\n\r\n$noAddress\r\n------b7f--\r\n";
$missed = [];
for ($cut = strlen($first) - 60; $cut < strlen($first) + 90; $cut++) {
    foreach ([[0, $cut], [0, $cut, strlen($both) - 1], [0, 1000, $cut], [0, 1000, 1500, $cut, strlen($both) - 3]] as $begins) {
        [$look, $all] = [new Sent($type, true, false), []];
        foreach ($begins as $nth => $at) {
            $all = array_merge($all, $look->read(substr($both, $at, ($begins[$nth + 1] ?? strlen($both)) - $at), !isset($begins[$nth + 1])));
        }
        in_array('injection', array_column($all, 'sign'), true) || $missed[] = $begins;
    }
}
check('what comes after a file is seen wherever it begins', $missed, []);
$long = '{"pad":"' . str_repeat('It is nice here. ', 1800000) . "\",\"email\":\"$noAddress\"}";
[$before, $started] = [memory_get_usage(), microtime(true)];
PHP_VERSION_ID >= 80200 && memory_reset_peak_usage();
check('thirty megabytes of JSON are looked at to their end', $inRequest($wide, $long), ["injection in email=$noAddress"]);
check('in a moment, and without a second copy of them', [microtime(true) - $started < (hasMachineCode() ? 4 : 12), PHP_VERSION_ID < 80200 || memory_get_peak_usage() - $before < 3000000], [true, true]);
unset($long);
foreach (function_exists('gzencode') ? ['gzip' => 'gzencode', 'GZIP' => 'gzencode', 'x-gzip' => 'gzencode', 'deflate' => 'gzcompress'] : [] as $how => $press) {
    check("what was pressed on its way is opened: $how", [$inRequest($wide, $press($withWords), ['content-encoding' => $how]), $inRequest($wide, $press("{\"pad\":\"$pad$pad\",") . $press("\"email\":\"$noAddress\"}"), ['content-encoding' => $how]), $inRequest($wide, $withWords, ['content-encoding' => $how]), $inRequest($wide, $press('{"email":"ana@mail.net"}'), ['content-encoding' => $how])], [["injection in email=$noAddress"], ["injection in email=$noAddress"], ["injection in email=$noAddress"], []]);
}
$bomb = function_exists('gzencode') ? gzencode(str_repeat('a', 200000000)) : '';
$started = microtime(true);
check('a little that becomes very much is opened only so far', [$inRequest($wide, $bomb, ['content-encoding' => 'gzip']), microtime(true) - $started < 0.5], [[], true]);
unset($bomb);
// Four kilobytes hold two million fields. They are opened little by little, and looked at in pieces.
$isForm = 'application/x-www-form-urlencoded';
[$pressed, $before, $started] = [function_exists('gzencode') ? gzencode(str_repeat('a&', 2000000)) : '', memory_get_usage(), microtime(true)];
PHP_VERSION_ID >= 80200 && memory_reset_peak_usage();
check('and is read like anything else that is long', [$inRequest($isForm, $pressed, ['content-encoding' => 'gzip']), microtime(true) - $started < 0.5, PHP_VERSION_ID < 80200 || memory_get_peak_usage() - $before < 30000000], [[], true, true]);
foreach (function_exists('gzencode') ? [131060, 262130, 400000] : [] as $letters) {
    check("what stands behind $letters letters of it is found", array_map(static function (string $said): string {
        return explode(' ', $said)[0];
    }, $inRequest($isForm, gzencode('b=' . str_repeat('a', $letters) . '&email=' . rawurlencode("1' OR '1'='1")), ['content-encoding' => 'gzip'])), ['injection']);
}

// ---- XML, the way that PHP's own parser reads it

// A website that is made with PHP hands it to that parser, which goes by what the text says of its letters, puts all that stands in an element together,
// and puts in what a short form stands for. JavaScript has no such parser: of these its plugin sees a few.
$inLetters = static function (string $name, string $text): string {
    $said = "<?xml version=\"1.0\" encoding=\"$name\"?>";
    return $name !== 'UTF-7' ? (string) iconv('UTF-8', $name, $said . $text) : $said . preg_replace_callback('/[^A-Za-z0-9 ]+/', static function (array $some): string {
        return '+' . rtrim(base64_encode((string) iconv('UTF-8', 'UTF-16BE', $some[0])), '=') . '-';
    }, $text);
};
[$plainly, $written] = ["<all><email>$noAddress</email></all>", []];
foreach (function_exists('iconv') ? ['UTF-7', 'UTF-16LE', 'UTF-16BE', 'UCS-4', 'SHIFT_JIS', 'GBK', 'BIG5', 'IBM037', 'IBM1047'] : [] as $name) {
    $written["in the letters $name"] = $inLetters($name, $plainly);
}
$written += [
    'behind a letter whose second half is a sign' => "<?xml version=\"1.0\" encoding=\"shift_jis\"?><all a=\"\x95\x5c\"><email>$noAddress</email></all>",
    'around another element' => "<all><email>x' or <a/>'1'='1</email></all>", 'with a word of it in one' => "<all><email>x' <b>or</b> '1'='1</email></all>", 'around a note' => "<all><email>x' or <!-- > -->'1'='1</email></all>", 'around one to a program' => "<all><email>x' or <?a >?>'1'='1</email></all>",
    'around a very long note' => "<all><email>x' or <!--" . str_repeat(' nice', 60000) . "-->'1'='1</email></all>", 'around a very long text' => "<all><email>x' or <a>" . str_repeat('It is nice. ', 25000) . "</a>'1'='1</email></all>", 'in two texts that are told not to be read' => "<all><email><![CDATA[x' or ]]><![CDATA['1'='1]]></email></all>",
    'behind a sign in an attribute' => "<all><email a=\">\">$noAddress</email></all>", 'in what a short form stands for' => "<!DOCTYPE a [<!ENTITY b \"$noAddress\">]><all><email>&b;</email></all>", 'half of it in that' => "<!DOCTYPE a [<!ENTITY b \" or '1'=\">]><all><email>x'&b;'1</email></all>",
    'in one that stands for another' => "<!DOCTYPE a [<!ENTITY b \"x&#38;#39; or\"><!ENTITY c \"&b; '1'='1\">]><all><email>&c;</email></all>", 'in one that another one says' => '<!DOCTYPE a [<!ENTITY % b "<!ENTITY c \'x&#38;#39; or 1=1 -- \'>"> %b;]><all><email>&c;</email></all>',
    'beside a name' => "<!DOCTYPE a [<!ENTITY b \" or '1'=\">]><all><email a=\"x'&b;'1\"/></all>",
];
foreach ($written as $how => $text) {
    if (function_exists('simplexml_load_string')) {
        $theirs = simplexml_load_string($text);
        check("the website reads the trick $how", preg_match("/^x' +(?:or )? *(?:'1'='1|1=1 -- )$/D", $how === 'beside a name' ? (string) $theirs->email['a'] : (string) $theirs->email), 1);
    }
    foreach ([Sent::LOOKED_AT, 7919] as $size) {
        [$look, $pieces, $all] = [new Sent('application/xml', true, false), str_split($text, $size), []];
        foreach ($pieces as $at => $piece) {
            $all = array_merge($all, array_column($look->read($piece, $at === count($pieces) - 1), 'sign'));
        }
        check("and so does the plugin, in pieces of $size: $how", array_values(array_unique($all)), ['injection']);
    }
}
// Wherever it is cut in two.
$missed = [];
foreach (["<all><b a=\"1\">x</b><email>x' or <a/>'1'='1</email></all>", "<all><email>x' <a>or</a> '1'='1</email></all>", "<all><email a=\">\">x' or <!-- > --><?a >?>'1'='1</email></all>", "<!DOCTYPE a [<!ENTITY b \" or&#32;\">]><all><email>x&#39;&b;'1'='1</email></all>", "<all><email><![CDATA[x' or ]]><![CDATA['1'='1]]></email></all>"] as $text) {
    for ($cut = 1; $cut < strlen($text); $cut++) {
        $look = new Sent('application/xml', true, false);
        $all = array_merge($look->read(substr($text, 0, $cut), false), $look->read(substr($text, $cut), true));
        array_column($all, 'sign') === [] && $missed[] = [$cut, $text];
    }
}
check('wherever it is cut in two', $missed, []);
$laughs = '<!DOCTYPE a [<!ENTITY a "ha">' . implode('', array_map(static function (int $at): string {
    return '<!ENTITY ' . chr($at + 1) . ' "' . str_repeat('&' . chr($at) . ';', 10) . '">';
}, range(ord('a'), ord('p')))) . ']><all><email>' . str_repeat('&q;', 100) . '</email></all>';
$started = microtime(true);
$bombs = [
    'a word that stands for a thousand billion others' => $laughs,
    'one that stands for a long text, said over and over' => '<!DOCTYPE a [<!ENTITY a "' . str_repeat('It is nice. ', 2500) . '">]><all>' . str_repeat('<email>&a;</email>', 5000) . '</all>',
    'elements in elements in elements around a long text' => str_repeat('<email>a', 250) . str_repeat('It is nice. ', 2500) . str_repeat('</email>', 250),
];
foreach ($bombs as $what => $bomb) {
    // It is made to keep a machine busy. And where nobody reads on, there may be anything.
    check("nobody reads on to its end, and it is found: $what", array_map(static function (bool $isBare) use ($bomb): array {
        return array_column(Sent::signs('text/xml', $bomb, false, $isBare, false), 'about');
    }, [true, false]), array_fill(0, 2, ['far more than stands in it']));
    $comesOut = array_sum(array_map('strlen', array_column((new Reading('text/xml', Rules::current()))->read($bomb, true)->fields, 1)));
    check('and there comes no more out of it than that', $comesOut <= 4 * Sent::LOOKED_AT + 12 * strlen($bomb), true);
}
check('and all that takes no time', microtime(true) - $started < (hasMachineCode() ? 0.5 : 1.5), true);
check('an ordinary picture, manual or talk that has short forms and elements in it shows nothing', array_map(static function (string $text) use ($signsOf): array {
    return $signsOf('text/xml', $text);
}, [
    '<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [<!ENTITY ns_svg "http://www.w3.org/2000/svg"><!ENTITY ns_xlink "http://www.w3.org/1999/xlink">]><svg xmlns="&ns_svg;" xmlns:xlink="&ns_xlink;">' . str_repeat('<g id="a" xmlns:x="&ns_svg;"><path d="M0,0 L10,10"/></g>', 2000) . '</svg>',
    '<!DOCTYPE book [<!ENTITY product "Ana\'s Gloves &amp; More">]><book>' . str_repeat('<para>Open &product; and press <b>Start</b>. It isn\'t hard with &product;.</para>', 1500) . '</book>',
    str_repeat('<comment>' . str_repeat('It isn\'t so bad. ', 30), 40) . str_repeat('</comment>', 40),
]), [[], [], []]);
check('an ordinary order shows nothing', $signsOf('text/xml', "<?xml version=\"1.0\"?>\n<order>\n  <id>7</id>\n  <name>Ana O'Brien</name>\n  <note>5' or 6' tall, <b>please</b>: 1 = one of them</note>\n  <lines><line sku=\"TV-55\" size='5\"'>1</line><line>2</line></lines>\n</order>"), []);

// ---- very many fields, and very much in one

$formType = 'application/x-www-form-urlencoded';
/** Five hundred fields that show nothing and are read one by one, and then these. */
$behind = static function (array $fields) use ($signsOf, $formType): array {
    return array_map(static function (string $one): string {
        return explode(' ', $one)[0];
    }, $signsOf($formType, implode('&', array_merge(array_map(static function (int $number): string {
        return "f$number=" . (1000 + $number) . "'+x";
    }, range(0, 499)), array_map(static function (array $field): string {
        return $field[0] . '=' . rawurlencode($field[1]);
    }, $fields)))));
};
check('five hundred fields hide nothing that comes after them', [$behind([]), $behind([['p', $noAddress]]), $behind([['password', $noAddress], ['message', "What does $noAddress do?"]])], [[], ['injection'], []]);
check('nor does an address with a search in it, which stands before the trick', [$behind([['p', 'http://a.example/?q=1'], ['x', $noAddress]]), $behind([['p', 'http://a.example/?' . str_repeat('&', 300)], ['x', $noAddress]])], [['injection'], ['injection']]);
$seen = [];
for ($length = 16300; $length < 16400; $length += 7) {
    $fields = array_map(static function (int $number): array {
        return ["g$number", "$number' " . str_repeat('a', 90)];
    }, range(0, intdiv($length, 100)));
    $fields[] = ['h', str_repeat('b', $length % 100) . "' b"];
    $seen = array_merge($seen, $behind(array_merge($fields, [['p', $noAddress]])));
}
check('nor where in what is read together it happens to stand', $seen, array_fill(0, 15, 'injection'));
foreach ([8, 100, 2000] as $deep) {
    $addresses = str_repeat('http:?a=', $deep);
    check("nor $deep addresses that stand in each other", [$signsOf($formType, "url=$addresses&email=" . rawurlencode($noAddress)), $signsOf($formType, 'url=' . rawurlencode("$addresses../../../../etc/passwd")) !== [], array_column(Signs::of('GET', "/x?u=$addresses&id=1%27%20or%201=1", ['user-agent' => 'curl/8']), 'sign'), array_column(Signs::of('GET', "/x?u=$addresses" . '1%27%20or%201=1', ['user-agent' => 'curl/8']), 'sign')], [["injection in email=$noAddress"], true, ['injection'], ['injection']]);
}

// ---- how long it takes

$fill = static function (string $piece): string {
    return substr(str_repeat($piece, (int) ceil(Sent::LOOKED_AT / strlen($piece))), 0, Sent::LOOKED_AT);
};
$asks = implode(',', array_map(static function (int $number): string {
    return "\"a$number\":{\"\$x\":1}";
}, range(1, 8000)));
$many = static function (int $most, callable $one, string $between = '&') use ($fill): string {
    return substr(implode($between, array_map($one, range(0, $most - 1))), 0, Sent::LOOKED_AT);
};
$slowest = [0.0, ''];
// A form in parts that can be read in many ways: by four rows, by two ends of its head, under eight names, and in other letters.
$rows = "--x,y z\r\n--x,y\r\n--x\r\n--q\r\nContent-Disposition: form-data; name=\"a\"; name='b'; name=c; name=\"d\\e\"; name=\"f\"; name=\"g\"; name=\"h\"; name=\"i\"\r\nContent-Transfer-Encoding: quoted-printable\r\n\n\nx: y\r\n\r\n";
$inManyWays = static function (string $value) use ($rows): array {
    return ['multipart/form-data; boundary=x,y z; boundary=q; charset=shift_jis', "$rows$value\r\n--x,y z--\r\n--x,y--\r\n--x--\r\n--q--\r\n"];
};
$aList = '[' . $many(4500, static function (int $at): string { return "{\"a\":\"b$at\",\"c\":\"d e\"}"; }, ',') . ']';
foreach ([
    $inManyWays($aList), $inManyWays(str_replace('"d e"', "\"d\0e\"", $aList)), $inManyWays(str_repeat('[', 600) . $aList . str_repeat(']', 600)), $inManyWays($fill("it's a text, with \"quotes\" and =3D signs; ")),
    // Thousands of fields, no two alike, and none of them plain.
    [$formType, $many(12000, static function (int $at): string { return "id=$at%27+o"; })], [$formType, $many(12000, static function (int $at): string { return "f$at=$at'"; })], [$formType, $many(9000, static function (int $at): string { return "a{$at}[b].c=$at'"; })],
    [$wide, substr((string) json_encode(array_map(static function (int $at): array { return ['id' => "$at' or", 'p' => "x $at;"]; }, range(0, 5999))), 0, Sent::LOOKED_AT)], [$wide, (string) json_encode(array_map(static function (int $at): array { return ['id' => "$at' or", 'p' => "x $at;"]; }, range(0, 3999)))],
    [$wide, (string) json_encode(array_map(static function (int $at): array { return ['id' => $at . str_repeat('http:?a=', 2030)]; }, range(1, 8)), JSON_UNESCAPED_SLASHES)],
    [$wide, '{"id":"' . $fill("' or ") . '"}'], [$wide, '{"id":[' . implode(',', array_fill(0, 6000, '"' . str_repeat("' or ", 4) . '"')) . ']}'], [$wide, $fill('{"id":')], [$wide, $fill('"a":"')], [$wide, '"' . $fill('\\')], [$wide, $fill('"\\')], [$wide, "{{$asks}}"], [$wide, '[' . $fill('1,') . '1]'],
    [$wide, (string) json_encode(['query' => 'query{' . $fill('a:"')])], ['application/x-www-form-urlencoded', $fill('id=%27+or+&')], ['application/x-www-form-urlencoded', $fill('a[')], ['application/x-www-form-urlencoded', $fill('a[$b]=1&')], ['application/x-www-form-urlencoded', $fill('&')], [$type, $fill("------b7f\r\n")], [$type, $fill("------b7f\r\nContent-Disposition: form-data; name=\"id\"; filename=\"")],
    ['application/x-www-form-urlencoded', $fill('p=%27+x&')], ['application/x-www-form-urlencoded', 'p=' . $fill('the+%27')], ['application/x-www-form-urlencoded', $fill('url=http:?')], ['application/x-www-form-urlencoded', $fill('%c0%ae')], [$wide, '{"p":"' . $fill('/*! ') . '"}'], [$wide, '["' . $fill('a b","') . '"]'],
    ['text/xml', $fill('<id>')], ['text/xml', $fill('<id a')], ['text/xml', $fill('<!ENTITY ')], ['text/xml', '<!DOCTYPE a>' . $fill('<!entity a ')], ['text/xml', $fill('<id>&#39;&lt;</id>')], ['', $fill(' ')], ['application/graphql', '{' . $fill('a:"b"{')],
    ...array_map(static function (string $piece) use ($fill): array { return ['text/xml', $fill($piece)]; }, ['<', '<a "', '</a>', '<a/>', '<!--', '<![CDATA[', '<?', '&a;', '<!entity a "&a;">', "<id>5' or</id>", '<a b="c>">']),
    // Each of these has something at its end that every step looks for.
    ['text/xml', '<a>' . $fill('x<') . '</a>'], ['text/xml', '<a>' . $fill('<b ') . '</a>'], ['text/xml', '<a>' . $fill('<b/>x') . '</a>'], ['text/xml', $fill('<id a') . '>'], ['text/xml', $fill('<!--a') . '-->'], [$wide, $fill('"\\') . '"'], [$type, $fill("------b7f\r\nContent-Disposition: form-data; name=\"id\"\r\n\r\n5' or\r\n")], [$type, $fill("------b7f \t") . "\r\n"], ["$type; charset=utf-7", $fill('+ACI-')], ["$wide; charset=utf-7", $fill('+ACI-')], ["$wide; charset=shift_jis", $fill("\x95\x5c")], [$wide, $fill("\"\0")],
    [$wide, '{' . $fill("a:'b',")], [$wide, '{' . $fill("a:'")], [$wide, '{' . $fill("\"x' or 1\":1,")], ['', $fill("a=\x01b&")], [$wide, '"' . $fill('\\"')], [$wide, '{"message":"' . $fill('a;b(c)|') . '"}'], [$wide, '{"email":"' . $fill('It is nice here. ') . '"}'], ['application/octet-stream', "\1" . $fill("\xff\xfe\x80")], ['application/json', $fill("\xff")],
] as [$kind, $sent]) {
    foreach ([true, false] as $isCut) {
        $slowest = max($slowest, [$quickest(static function () use ($kind, $sent, $isCut): void {
            Sent::signs($kind, $sent, $isCut, true, true);
        }) / 1000, "$kind: " . substr($sent, 0, 30)]);
    }
}
// The same script twice: where people put a piece of a page it says nothing, and as somebody's name it does, whichever stands first.
$code = rawurlencode('<script>alert(1)</script>');
check('a script counts in a field where nobody has one, also behind one where people do', array_map(static function (string $sent): array {
    return array_column(Sent::signs('application/x-www-form-urlencoded', $sent, false, true, false), 'sign');
}, ["fragment=$code", "p=$code&fragment=$code", "fragment=$code&p=$code", "editor=$code&title=$code&your-name=$code"]), [[], ['script'], ['script'], ['script']]);
// Without the machine code that PHP makes of patterns it takes a few times as long.
check("whatever is sent is read in a moment: $slowest[1]", $slowest[0] < (hasMachineCode() ? 0.2 : 0.6), true);
$usual = (string) json_encode(['email' => 'ana@mail.net', 'password' => 'correct-horse', 'remember' => true, 'items' => [['id' => 1, 'sku' => 'A-1', 'quantity' => 2]]]);
$started = microtime(true);
for ($time = 0; $time < 1000; $time++) {
    Sent::signs($wide, $usual, false, true, false);
}
$each = (microtime(true) - $started) * 1000;
check('and what nearly everybody sends takes a tenth of a thousandth of a second', $each < 200, true);

// ---- a request with a trick in what it sent

$clock = 1800000000;
$told = [];
$tool = ['user-agent' => 'python-requests/2.32', 'content-type' => $wide, 'host' => 'shop.example.com'];
$browser = ['user-agent' => 'Mozilla/5.0 (Macintosh) Chrome/143.0.0.0', 'sec-fetch-site' => 'same-origin', 'sec-fetch-mode' => 'cors', 'sec-fetch-dest' => 'empty'] + $tool;
/** A website of its own: what becomes of a request there, by who answers it. list is what the service says besides. */
$site = static function (array $options = [], array $list = []) use ($now, &$told): \Closure {
    $store = new Memory($now);
    $decoy = static function () use ($store, $options, $list, $now, &$told): Decoy {
        return new Decoy($store, $options + ['key' => 'cd_sent', 'connected' => true, 'send' => static function ($method, $address, $headers, $body) use ($list, &$told) {
            if (substr($address, -8) === '/v1/pack') {
                return ['status' => 200, 'body' => json_encode($list + ['version' => '1', 'mode' => 'active', 'hunt' => true, 'watch' => false, 'traps' => [], 'prefixes' => [], 'advertise' => ['robots' => []]])];
            }
            $told[] = json_decode((string) $body, true);
            return ['status' => 200, 'body' => '{"pass":true}'];
        }], $now);
    };
    $decoy()->refresh();
    return static function (string $from, $sent, array $headers, string $target = '/api/login', string $method = 'POST', int $status = 200) use ($decoy): ?string {
        $request = new Request($method, $target, $headers, $from);
        $request->sent = is_string($sent) ? $sent : (string) json_encode($sent);
        $one = $decoy();
        $outcome = $one->handle($request);
        $outcome === null && $one->answered($request, $status);
        $one->finish(false);
        return $outcome->do ?? null;
    };
};
$asks = static function (callable $send, string $from, array $headers): ?string {
    return $send($from, '', $headers, '/pricing?plan=pro', 'GET');
};
$three = [$noAddress, '1 union select 1,2 from users', '1; drop table users'];
foreach (['a program' => $tool, 'a person\'s browser' => $browser] as $who => $headers) {
    $send = $site();
    $said = [];
    foreach ([$noAddress, $noAddress, "{$noAddress}1"] as $email) {
        $said[] = $send('203.0.113.9', ['email' => $email, 'password' => 'my own'], $headers);
    }
    check("a trick that $who sends never reaches the website, from the very first", $said, ['refuse', 'refuse', 'refuse']);
    check('and costs no more than that request, however often it is sent: a server passes on what its visitors type', [$asks($send, '203.0.113.9', $headers), $send('203.0.113.9', ['email' => 'ana@mail.net', 'password' => 'right'], $headers)], [null, null]);
    foreach ([['email' => $three[1]], ['id' => $three[2]]] as $sent) {
        $send('203.0.113.9', $sent, $headers);
    }
    check('three different ones within ten minutes are nobody\'s mistake', $asks($send, '203.0.113.9', $headers), 'outside');
}
$send = $site();
foreach ($three as $email) {
    $send('203.0.113.9', ['email' => $email], $browser);
}
check('nobody beside them is held for it', $asks($send, '203.0.113.9', ['user-agent' => 'Mozilla/5.0 (Windows) Firefox/140.0'] + $browser), null);
$told = [];
$send('203.0.113.10', ['email' => $noAddress, 'password' => 'my own'], $tool);
check('the service hears that there was a sign, and at which address', [$told[0]['path'] ?? '', $told[0]['tripped'] ?? [], $told[0]['bodyBase64'] ?? null, isset($told[0]['sent'])], ['/api/login', ['injection'], '', false]);
check('and nothing of what was sent', preg_match('/or \'1\'|my own|x\' or/', (string) json_encode($told, JSON_UNESCAPED_SLASHES)), 0);
$told = [];
$knows = $site([], ['doors' => ['knows' => true]]);
$knows('203.0.113.10', ['email' => $noAddress], $tool);
$knows('203.0.113.10', ['email' => $noAddress], $tool, '/api/login?ref=..%2F..%2F..%2Fetc%2Fpasswd');
check('one that knows of doors is told where it stood', [$told[0]['sent'] ?? null, $told[1]['sent'] ?? null], [true, null]);
$send = $site(['never' => ['/api/import']]);
check('what is sent is not looked at where the owner said to leave it alone', [$send('203.0.113.9', ['email' => $noAddress], $tool, '/api/import'), $send('203.0.113.9', ['email' => $noAddress], $tool, '/api/contacts')], [null, 'refuse']);
// A payment service tells the website what a customer wrote. In WordPress a part of any plugin may be asked for at any address.
$theirs = ['user-agent' => 'Stripe/1.0'] + $tool;
foreach (['php' => null, 'wordpress' => 'refuse'] as $kind => $isRead) {
    $send = $site(['kind' => $kind]);
    $said = array_map(static function (string $email) use ($send, $theirs): ?string {
        return $send('203.0.113.9', ['email' => $email], $theirs, '/api/webhooks/pay');
    }, $three);
    check("no trick gets to the website that a payment service passes on ($kind)", $said, ['refuse', 'refuse', 'refuse']);
    check('and the service is never held for one', [$send('203.0.113.9', ['email' => 'ana@mail.net'], $theirs, '/api/webhooks/pay'), $asks($send, '203.0.113.9', $theirs)], [null, null]);
    check('what a customer wrote to the shop is theirs, where that is all there is at the address', $send('203.0.113.9', ['comment' => $noAddress], $theirs, '/api/webhooks/pay'), $isRead);
    check('something behind the name of a script makes no such call of it: PHP runs that script', $send('203.0.113.9', ['comment' => $noAddress], $theirs, '/comment.php/webhook'), 'refuse');
}
$told = [];
$send = $site(['hunt' => 'watch'], ['doors' => ['knows' => true]]);
check('where the owner only watches it goes to the website, and is told of', [$send('203.0.113.9', ['email' => $noAddress], $tool), $told[0]['tripped'] ?? [], $told[0]['held'] ?? null, $told[0]['watch'] ?? null, $told[0]['sent'] ?? null], [null, ['injection'], false, true, true]);
$send = $site();
check('a trick from the website\'s own network does not get to it, and nobody is held for one: a server there may keep to itself who comes', [$send('10.0.0.5', ['email' => $noAddress], $tool), $send('10.0.0.5', ['email' => $three[1]], $tool), $send('10.0.0.5', ['email' => $three[2]], $tool), $asks($send, '10.0.0.5', $tool)], ['refuse', 'refuse', 'refuse', null]);
// WordPress talks to itself all day, from the server's own address. Where that is what a server in front has, on the same machine, everybody seems to come from there.
$itself = ['user-agent' => 'WordPress/6.8; https://shop.example.com'] + $tool;
foreach (['direct' => [null, null], '' => ['refuse', 'outside']] as $front => $said) {
    $send = $site(['kind' => 'wordpress', 'itself' => '203.0.113.1', 'front' => $front]);
    $talks = static function (array $headers) use ($send, $noAddress): array {
        return [$send('203.0.113.1', ['rule' => 942100, 'email' => $noAddress], $headers, '/wp-json/log/v1/report'), $send('203.0.113.1', '', $headers, '/?f=..%2F..%2F..%2Fetc%2Fpasswd', 'GET')];
    };
    check('what WordPress asks itself is its own ' . ($front === '' ? 'as far as nothing sure is in it, as long as nobody knows what stands in front' : 'once it is known what stands in front'), $talks($itself), $said);
    check('what somebody asks who only says so, and came by a server in front, is not', $talks(['x-forwarded-for' => '198.51.100.7'] + $itself), ['refuse', 'outside']);
    check('nor is what anything else asks from there', $talks($tool), ['refuse', 'outside']);
}
check('something that only asks whether it may sends nothing', $send('203.0.113.9', ['email' => $noAddress], $tool, '/api/login', 'OPTIONS'), null);
check('what comes with something that only reads is looked at as well', $send('203.0.113.9', ['id' => $noAddress], $tool, '/api/orders', 'GET'), 'outside');
// Which sign-in was tried goes by who that is and by which password. Where the rules know no name for that, all that was typed counts.
$guesses = static function (callable $typed) use ($site, $tool): int {
    $send = $site();
    for ($number = 0; $number < 40; $number++) {
        if ($send('203.0.113.13', $typed($number), $tool, '/api/login', 'POST', 401) !== null) {
            return $number;
        }
    }
    return $number;
};
check('an app that tries last year\'s password forty times guesses nothing, whatever time it says that it is', $guesses(static function (int $number): array {
    return ['email' => 'ana@mail.net', 'password' => 'last-years', 'at' => $number, 'nonce' => "n$number"];
}), 40);
foreach (['password', 'heslo', 'wachtwoord', 'kodeord', 'lozinka', 'x7', 'otp', 'codigo'] as $name) {
    check("whoever guesses is stopped after ten, whatever the website calls a password: $name", $guesses(static function (int $number) use ($name): array {
        return ['email' => 'ana@mail.net', 'password' => $name === 'password' ? "guess-$number" : 'x', $name => "guess-$number"];
    }), 10);
}
foreach (['is no text in any alphabet' => static function (int $number): string {
    return "user=ana&password=\xff" . chr(128 + $number);
}, 'comes after more than anybody looks at' => static function (int $number): string {
    return 'pad=' . str_repeat('a+', Sent::LOOKED_AT / 2) . "&password=guess-$number";
}, 'comes after more fields than PHP takes' => static function (int $number): string {
    return str_repeat('a=1&', 1000) . "password=guess-$number";
}] as $what => $typed) {
    check("also where what is guessed $what", $guesses($typed), 10);
}
// A form in parts is only there as PHP has it, and what stands in brackets has a name of its own.
foreach (['in parts' => static function (string $password, int $at): string {
    return Sent::triedIn('', ['login' => 'ana', 'senha' => $password, 'ts' => (string) $at, 'user' => ['nonce' => $at]]);
}, 'with brackets in its names' => static function (string $password, int $at): string {
    return Sent::triedIn("user[email]=ana&user[senha]=$password&user[ts]=$at");
}, 'that holds all of it in an attempt' => static function (string $password, int $at): string {
    return Sent::triedIn('', ['login_attempt' => ['email' => 'ana', 'password' => $password, 'sent_at' => (string) $at], 'state' => ['page' => ['senha' => $password]], 'captcha' => ['response' => "t$at"]]);
}] as $how => $tried) {
    check("what an app says anew each time makes no guess of a form $how", [$tried('last-years', 1) === $tried('last-years', 2), $tried('one', 1) === $tried('two', 1)], [true, false]);
}
// Whoever is held for what the website refused it may still sign in, and not with a trick.
$send = $site();
for ($number = 0; $number < 8; $number++) {
    $send('203.0.113.12', '', $tool, '/api/thing-' . chr(97 + $number), 'GET', 404);
}
check('one that is held lightly may sign in', [$asks($send, '203.0.113.12', $tool), $send('203.0.113.12', ['email' => $noAddress], $tool), $send('203.0.113.12', ['email' => 'ana@mail.net'], $tool)], ['outside', 'refuse', null]);
