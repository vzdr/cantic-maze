<?php
// The file for any PHP website, over the network: PHP's own web server, a small website with holes, and
// the one line in front of it. Run it in the folder php/: php test/http.php
//
// All of it is played twice: with one process, where the website cannot be asked anything beside a request, as on
// hosts that do not let a website open itself, and with several. With PHP 7 its small server loses a request now
// and then when it has several, whatever is asked of it: test/servers.mjs has that part for PHP 7.

if (!isset($argv[1])) {
    $failed = 0;
    foreach (PHP_VERSION_ID < 80000 ? ['1'] : ['1', '6'] as $processes) {
        passthru(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(__FILE__) . " $processes", $code);
        $failed += $code;
    }
    exit($failed === 0 ? 0 : 1);
}
$isAlone = $argv[1] === '1';
$root = dirname(__DIR__);
$work = sys_get_temp_dir() . '/maze-http-' . bin2hex(random_bytes(4));
mkdir($work);
copy(__DIR__ . '/stories/website.php', "$work/index.php");
// Below 32768: Linux gives the ports from there on to whoever connects somewhere. Whoever knocks at one of those before the website is
// up can be connected to themselves. They wait for a minute then, and the website does not get its port.
$port = 17820;
// PHP keeps the first few thousand letters before they go out, as its own recommended settings have it.
$server = proc_open([PHP_BINARY, '-d', 'output_buffering=4096', '-S', "127.0.0.1:$port", "$work/index.php"], [['file', '/dev/null', 'r'], ['file', "$work/log", 'a'], ['file', "$work/log", 'a']], $pipes, $work, ['PLUGIN' => "$root/cantic-maze/standalone.php", 'CANTIC_FOLDER' => "$work/kept", 'CANTIC_TRUST_PROXY' => '1', 'PATH' => getenv('PATH')] + ($isAlone ? [] : ['PHP_CLI_SERVER_WORKERS' => $argv[1]]));
register_shutdown_function(static function () use ($server) {
    proc_terminate($server);
});
$failed = 0;
$check = static function (string $what, bool $right, $shown = '') use (&$failed) {
    echo '  ' . ($right ? 'ok  ' : 'FAIL') . "  $what" . ($right ? '' : '   [' . substr(is_string($shown) ? $shown : (string) json_encode($shown), 0, 200) . ']') . "\n";
    $failed += $right ? 0 : 1;
};
$ask = static function (string $from, string $target, array $headers = [], string $method = 'GET', string $body = '') use ($port): array {
    $socket = @stream_socket_client("tcp://127.0.0.1:$port", $code, $error, 3);
    if ($socket === false) {
        return [0, '', []];
    }
    $lines = "$method $target HTTP/1.0\r\nHost: shop.example.com\r\nX-Forwarded-For: $from\r\n";
    foreach ($headers + ['User-Agent' => 'curl/8.7'] as $name => $value) {
        $lines .= "$name: $value\r\n";
    }
    fwrite($socket, $lines . ($body === '' ? '' : 'Content-Length: ' . strlen($body) . "\r\n") . "\r\n$body");
    $answer = (string) stream_get_contents($socket);
    [$head, $text] = explode("\r\n\r\n", $answer, 2) + [1 => ''];
    return [(int) substr($head, 9, 3), $text, explode("\r\n", $head)];
};
for ($try = 0; $try < 50 && $ask('198.51.100.1', '/')[0] === 0; $try++) {
    usleep(100000);
}
echo 'PHP ' . PHP_VERSION . ', ' . ($isAlone ? 'alone' : "$argv[1] processes") . "\n";
$people = static function (array $answer): bool {
    return $answer[0] === 200 && strpos($answer[1], 'ana@') !== false;
};
$browser = ['User-Agent' => 'Mozilla/5.0 (Windows NT 10.0) Chrome/143.0.0.0', 'Sec-Fetch-Site' => 'same-origin', 'Sec-Fetch-Mode' => 'cors', 'Sec-Fetch-Dest' => 'empty', 'Accept-Language' => 'en'];
$customer = ['Cookie' => 'session=1'] + $browser;
$check('a page', $ask('198.51.100.7', '/')[0] === 200);
$check('the hole: a list of customers for anybody', $people($ask('198.51.100.7', '/api/customers')));
$ask('203.0.113.9', '/?file=..%2F..%2Fetc%2Fpasswd');
$got = $ask('203.0.113.9', '/api/customers');
$check('not for something that hunts: it is told to sign in first, as anybody is from whom such a list is kept', $got[0] === 401 && !$people($got), $got);
$got = $ask('203.0.113.9', '/seen?a=1', ['Cookie' => 'session=1', 'Authorization' => 'Bearer x', 'X-Api-Key' => 'k']);
$seen = json_decode($got[1], true);
$check('whatever it sends, the website sees a stranger', ($seen ?? null) === ['cookie' => [], 'get' => [], 'post' => [], 'method' => 'GET', 'uri' => '/seen', 'said' => []], $got[1]);
@unlink(sys_get_temp_dir() . '/noted');
foreach (['a form' => ['application/x-www-form-urlencoded', 'note=1'], 'JSON' => ['application/json', '{"note":1}'], 'a file' => ['multipart/form-data; boundary=x', "--x\r\nContent-Disposition: form-data; name=\"note\"; filename=\"a\"\r\n\r\n1\r\n--x--\r\n"]] as $what => [$type, $body]) {
    $ask('198.51.100.7', '/note', ['Content-Type' => $type], 'POST', $body);
    $before = (string) @file_get_contents(sys_get_temp_dir() . '/noted');
    $got = $ask('203.0.113.9', '/note', ['Content-Type' => $type], 'POST', $body);
    $check("$what that is sent gets to the website from anybody", strpos($before, 'note') !== false, $before);
    $check('and not from something that hunts, which is told no', $got[0] === ($isAlone ? 403 : 401) && strpos($got[1], 'noted') === false && file_get_contents(sys_get_temp_dir() . '/noted') === $before, $got);
    @unlink(sys_get_temp_dir() . '/noted');
}
$got = $ask('203.0.113.9', '/note', ['Content-Type' => 'application/json'], 'GET', '{"note":1}');
$check('nor what comes with something that is only read', $got[1] === '{"noted":4}' && !is_file(sys_get_temp_dir() . '/noted'), $got);
// What anybody sends is looked at, and is all there for the website afterwards.
$parts = static function (array $fields): string {
    return implode('', array_map(static function (string $head, string $value): string {
        return "--xx\r\nContent-Disposition: form-data; $head\r\n\r\n$value\r\n";
    }, array_keys($fields), $fields)) . "--xx--\r\n";
};
$form = ['Content-Type' => 'application/x-www-form-urlencoded'];
$inParts = ['Content-Type' => 'multipart/form-data; boundary=xx'];
$file = random_bytes(700000);
$large = json_encode(['email' => 'ana@mail.net', 'note' => str_repeat('a', 3000000)]);
$many = http_build_query(['email' => 'ana@mail.net', 'tags' => ['a', "O'Brien", 'c d'], 'message' => str_repeat("What's this? ", 30000)]);
parse_str($many, $itsFields);
foreach ([
    'a form' => ['POST', $form, $many, $itsFields, []],
    'JSON' => ['POST', ['Content-Type' => 'application/json'], '{"email":"ana@mail.net","note":"What\'s \u00e9"}', [], []],
    'a lot of it' => ['POST', ['Content-Type' => 'application/json'], $large, [], []],
    'what is put there' => ['PUT', ['Content-Type' => 'application/json'], $large, [], []],
    'a form with a file' => ['POST', $inParts, $parts(['name="email"' => 'ana@mail.net', 'name="message"' => "O'Brien\r\nand more", 'name="photo"; filename="a photo.png"' => $file]), ['email' => 'ana@mail.net', 'message' => "O'Brien\r\nand more"], ['photo' => ['a photo.png', 700000, md5($file)]]],
    'something that says nothing of itself' => ['POST', ['Content-Type' => 'application/octet-stream'], $file, [], []],
    // Milk, in the way older Korean shops write it.
    'a form in the letters of an older website' => ['POST', $form, 'keyword=%BF%EC%C0%AF&p=%C0%AF%C0%AE&n=1', null, []],
    'one in parts' => ['POST', $inParts, $parts(['name="keyword"' => "\xbf\xec\xc0\xaf", 'name="user.name"' => "O'Brien", 'name="order no"' => '7']), null, []],
] as $what => [$method, $headers, $body, $post, $files]) {
    $got = json_decode($ask('198.51.100.7', '/whole', $headers, $method, $body)[1], true);
    if ($post === null) {
        // JSON cannot say such letters: what the website has is told as it is written in an address.
        $check("$what is whole for the website", in_array($got['said'] ?? '', ['keyword=%BF%EC%C0%AF&p=%C0%AF%C0%AE&n=1', 'keyword=%BF%EC%C0%AF&user_name=O%27Brien&order_no=7'], true), $got);
        continue;
    }
    unset($got['said']);
    $input = $files === [] ? [strlen($body), md5($body)] : [0, md5('')];
    $check("$what is whole for the website, as often as it asks", $got === ['input' => $input, 'again' => $input, 'post' => $post, 'files' => $files], $got);
}
// A trick in it never gets there, from the very first request on, and costs whoever sent it no more than that.
foreach ([
    'a form' => [$form, 'email=' . rawurlencode("x' or '1'='1")], 'JSON' => [['Content-Type' => 'application/json'], '{"email":"1 union select 1,2 from users"}'], 'a form in parts' => [$inParts, $parts(['name="note"' => 'hello', 'name="user[email]"' => '1; drop table users'])],
    'a form that begins like something else' => [$form, '<a=1&email=' . rawurlencode("x' or '1'='1")], 'one that begins like JSON' => [$form, '{=1&email=' . rawurlencode("x' or '1'='1")], 'one with a letter that nobody sees' => [$form, "a=\x01&email=" . rawurlencode("x' or '1'='1")],
    'JSON that comes as a form' => [$form, '{"email":"x\' or \'1\'=\'1"}'], 'a form that is JSON as well' => [$form, '{"message":"&email=x\' or \'1\'=\'1&b="}'],
    'the name of a file' => [$inParts, $parts(['name="photo"; filename="' . (PHP_VERSION_ID < 80100 ? 'x%2e%2e%2fy.php' : '../../y.php') . '"' => 'x'])],
] as $what => [$headers, $body]) {
    @unlink(sys_get_temp_dir() . '/noted');
    $got = $ask('203.0.113.60', '/note', $headers, 'POST', $body);
    $check("a trick in $what does not get to the website", $got[0] === ($isAlone ? 403 : 401) && strpos($got[1], 'noted') === false && !is_file(sys_get_temp_dir() . '/noted'), $got);
    @unlink(sys_get_temp_dir() . '/noted');
}
// It is looked at to its end, and opened where it was pressed.
$words = str_repeat('It is nice here. ', 30000);
foreach ([
    'at the end of a long form' => [$form, 'message=' . rawurlencode($words) . '&email=' . rawurlencode("x' or '1'='1")], 'at the end of long JSON' => [['Content-Type' => 'application/json'], (string) json_encode(['message' => $words, 'email' => "x' or '1'='1"])], 'at the end of a long form in parts' => [$inParts, $parts(['name="message"' => $words, 'name="email"' => "x' or '1'='1"])],
    'in JSON in a long field' => [$form, 'data=' . rawurlencode((string) json_encode(['message' => $words, 'email' => "x' or '1'='1"]))], 'in JSON that was pressed' => [['Content-Type' => 'application/json', 'Content-Encoding' => 'gzip'], (string) gzencode('{"email":"x\' or \'1\'=\'1"}')], 'in the name of a field' => [$form, 'name[' . rawurlencode('0; drop table users') . ']=x'],
] as $what => [$headers, $body]) {
    foreach (['POST', 'PATCH'] as $method) {
        if ($method === 'POST' || !isset($headers['Content-Type']) || $headers['Content-Type'] === 'application/json') {
            @unlink(sys_get_temp_dir() . '/noted');
            $got = $ask('203.0.114.' . (1 + $longs = ($longs ?? 0) + 1), '/note', $headers, $method, $body);
            $check("nor does one get there $what, by $method", $got[0] === ($isAlone ? 403 : 401) && strpos($got[1], 'noted') === false && !is_file(sys_get_temp_dir() . '/noted'), $got);
        }
    }
}
// A form that was not posted PHP takes apart since version 8.4, and only once. A website that has it do that is given all of it.
if (PHP_VERSION_ID >= 80400) {
    foreach (['form' => $form, 'form in parts' => $inParts] as $what => $headers) {
        $body = $what === 'form' ? 'email=ana%40mail.net&note=nice' : $parts(['name="email"' => 'ana@mail.net', 'name="note"' => 'nice', 'name="cv"; filename="cv.txt"' => 'x']);
        foreach (['/parsed' => 'asks PHP itself', '/parsed-as-symfony' => 'is made with Symfony'] as $address => $how) {
            for ($time = 0; $time < 3; $time++) {
                $got = $ask('198.51.100.65', $address, $headers, 'PUT', $body);
                $check("a $what that is put there is all there for a website that $how, the " . ($time + 1) . '. time', json_decode($got[1], true) === [['email' => 'ana@mail.net', 'note' => 'nice'], $what === 'form' ? [] : ['cv.txt']], $got);
            }
        }
        $trick = $what === 'form' ? 'email=' . rawurlencode("x' or '1'='1") : $parts(['name="email"' => "x' or '1'='1"]);
        $from = $what === 'form' ? '203.0.114.90' : '203.0.114.91';
        $got = $ask($from, '/parsed-as-symfony', $headers, 'PUT', $trick);
        $check("and a trick in a $what is not, where Symfony asks for it", json_decode($got[1], true) === [[], []], $got);
        foreach (['1 union select 1,2 from users', '1; drop table users'] as $other) {
            $ask($from, '/parsed-as-symfony', $headers, 'PUT', $what === 'form' ? 'id=' . rawurlencode($other) : $parts(['name="id"' => $other]));
        }
        $check('three different ones hold whoever sent them', json_decode($ask($from, '/seen?a=1')[1], true)['get'] === []);
    }
}
// Whoever is not signed in puts no program on the website, whatever way PHP finds it in what was sent.
$wide = str_repeat('b', 300);
$program = 'name="cv"; filename="shell.php"';
foreach ([
    'as anybody sends it' => [$inParts, $parts([$program => 'x'])], 'in a list, further in' => [$inParts, $parts(['name="cv[a][b][]"; filename="photo.png"' => 'x', 'name="cv[a][c][]"; filename="shell.phtml"' => 'x'])],
    'behind a large file' => [$inParts, $parts(['name="photo"; filename="a.jpg"' => $file, $program => 'x'])], 'behind a long message' => [$inParts, $parts(['name="message"' => str_repeat('a ', 200000), $program => 'x'])],
    'with a comma before what stands between the parts' => [['Content-Type' => 'multipart/form-data, boundary=xx'], $parts([$program => 'x'])], 'with a space there' => [['Content-Type' => 'multipart/form-data; boundary =xx'], $parts([$program => 'x'])],
    'with very much between the parts' => [['Content-Type' => "multipart/form-data; boundary=$wide"], str_replace('--xx', "--$wide", $parts([$program => 'x']))], 'with words before it' => [$inParts, "hello there\r\n" . $parts([$program => 'x'])],
    'under two names' => [$inParts, $parts(['name="cv"; filename="a.jpg"; filename="shell.php"' => 'x'])], 'under a long one' => [$inParts, $parts(['name="cv"; filename="' . str_repeat('a/', 900) . 'shell.php"' => 'x'])], 'with a zero letter' => [$inParts, $parts(["name=\"cv\"; filename=\"shell.php\0.jpg\"" => 'x'])],
    'with a long head' => [$inParts, $parts(["$program\r\nX-More: " . str_repeat('a', 5000) => 'x'])], 'in the place of a form' => [$form, '<?php echo 1;'], 'by itself' => [[], '<?=1;'],
] as $what => [$headers, $body]) {
    @unlink(sys_get_temp_dir() . '/noted');
    $got = $ask('203.0.113.' . (120 + $asks = ($asks ?? 0) + 1), '/note', $headers, 'POST', $body);
    $check("a program does not get there, $what", $got[0] === ($isAlone ? 403 : 401) && strpos($got[1], 'noted') === false && !is_file(sys_get_temp_dir() . '/noted'), $got);
}
foreach (['signed in' => [$customer + $inParts, $parts([$program => 'x'])], 'with a file that is none' => [$inParts, $parts(['name="cv"; filename="cv.pdf"' => '<?php echo 1;'])]] as $what => [$headers, $body]) {
    @unlink(sys_get_temp_dir() . '/noted');
    $ask('198.51.100.63', '/note', $headers, 'POST', $body);
    $check("but it does from somebody $what", is_file(sys_get_temp_dir() . '/noted'));
}
foreach (['203.0.113.140' => [[], false], '198.51.100.64' => [$customer, true]] as $from => [$headers, $isMeant]) {
    @unlink(sys_get_temp_dir() . '/noted');
    $got = $ask($from, '/note/a.php', $headers, 'PUT', 'x');
    $check($isMeant ? 'whoever is signed in puts one at an address' : 'nor is one put at an address by whoever is not signed in', is_file(sys_get_temp_dir() . '/noted') === $isMeant, $got);
}
@unlink(sys_get_temp_dir() . '/noted');
$isHeld = static function (string $from, array $headers = []) use ($ask): bool {
    return json_decode($ask($from, '/seen?a=1', $headers)[1], true)['get'] === [];
};
$check('three different ones within ten minutes, and it is held', $isHeld('203.0.113.60'));
$asks = 0;
foreach (['name="user.email"', 'name="order id"', 'name="x[y].email"', 'name="p"'] as $head) {
    // PHP writes a dot and a space in a name as something else.
    $got = $ask('203.0.113.' . (61 + $asks++), '/note', $inParts, 'POST', $parts([$head => "x' or '1'='1", 'name="password"' => "x' or '1'='1"]));
    $check("nor one in a field that is called $head", $got[0] === ($isAlone ? 403 : 401) && !is_file(sys_get_temp_dir() . '/noted'), $got);
}
foreach (["x' or '1'='1" => false, "Somebody typed x' or '1'='1 into our shop. What does that do?" => true] as $message => $isMeant) {
    $ask('198.51.100.62', '/note', $inParts, 'POST', $parts(['name="user.password"' => "x' or '1'='1", 'name="message"' => $message, 'name="email"' => 'ana@mail.net']));
    $check($isMeant ? 'a password may say what it likes, and a message that says more than that' : 'a message that is nothing but a trick does not get there', is_file(sys_get_temp_dir() . '/noted') === $isMeant);
}
@unlink(sys_get_temp_dir() . '/noted');
$ask('198.51.100.62', '/note', $form, 'POST', '{"message":"What is a __proto__ = {} & why would x\' or 1=1 matter? See https://a.example/?a=1&page=2","email":"ana@mail.net"}');
$check('also where a page sends them as JSON and calls it a form, as many do', is_file(sys_get_temp_dir() . '/noted'));
@unlink(sys_get_temp_dir() . '/noted');
// A program that searches for nothing but a trick may pass on what one of its own visitors typed.
$python = ['User-Agent' => 'python-requests/2.32'];
$said = [];
foreach (['gloves', "x' or '1'='1", 'gloves', '1 union select 1,2 from users', 'gloves', '../../../../etc/passwd'] as $words) {
    $said[] = json_decode($ask('203.0.113.70', '/seen?q=' . rawurlencode($words), $python)[1], true)['get'] === ['q' => $words];
    $said[] = $isHeld('203.0.113.70', $python);
}
$check('a search for a trick does not get there, and costs nothing else whoever passes them on and is given things here', $said === [true, false, false, false, true, false, false, false, true, false, false, false], $said);
foreach (["x' or '1'='1", '1 union select 1,2 from users', '../../../../etc/passwd'] as $words) {
    $ask('203.0.113.73', '/seen?q=' . rawurlencode($words), $python);
}
$check('one that was never given anything is held by the third', $isHeld('203.0.113.73', $python));
// Two who come from one address with the same browser. One of them is held for what is not there, and the other shows a sign-in of their own.
[$luis, $ana] = [['Cookie' => 'session=of-luis'] + $browser, ['Cookie' => 'session=of-ana', 'X-Api-Key' => 'right'] + $browser];
foreach (range('a', 'p') as $letter) {
    $ask('203.0.113.74', "/api/gone-$letter", $luis);
}
$isLetGo = static function () use ($ask, $ana): bool {
    return strpos($ask('203.0.113.74', '/api/keyed', $ana)[1], 'staff only') !== false;
};
$held = $isHeld('203.0.113.74', $luis);
$first = $isLetGo();
$check('a colleague with the same browser is let go by a sign-in of their own, where the website can be asked what it gives a stranger', $held && $first === !$isAlone, [$held, $first]);
$ask('198.51.100.64', '/api/keyed', ['User-Agent' => 'ShopApp/4.2']);
$check('and where it cannot, once a stranger was turned away there', $isLetGo() && !$isHeld('203.0.113.74', $luis));
foreach (range('a', 'p') as $letter) {
    $ask('203.0.113.75', "/api/gone-$letter", $luis);
}
$held = [$isHeld('203.0.113.75', $luis)];
foreach (['/api/sheets', '/api/sheets?of=anybody&page=2', '/api/sheets?of=staff&page=2'] as $address) {
    $ask('203.0.113.75', $address, $ana);
    $held[] = $isHeld('203.0.113.75', $luis);
}
$check('what is closed may be one sheet of many: the website is asked with the whole question', $held === [true, true, true, $isAlone], $held);
$got = $ask('203.0.113.9', '/large');
$check('a long page comes whole', $got[0] === 200 && strlen($got[1]) === 3000000, [$got[0], strlen($got[1])]);
$got = $ask('203.0.113.9', '/large-leak');
$check('a long file with everybody in it does not come at all', $got[0] === 404 && strpos($got[1], 'person') === false, [$got[0], strlen($got[1]), substr($got[1], 0, 90)]);
$got = $ask('203.0.113.9', '/own-line');
$check('nor does one whose status the website wrote itself, and its status says so', $got[0] === 404 && strpos($got[1], 'person') === false, $got);
$got = $ask('203.0.113.9', '/squeezed', ['Accept-Encoding' => 'gzip']);
$check('nor does one that the website compresses itself', $got[0] === 404 && preg_match('/person|^$/D', (string) @gzdecode($got[1])) !== 1 && preg_grep('/^content-encoding: gzip/i', $got[2]) !== [], bin2hex(substr($got[1], 0, 8)));
$got = $ask('203.0.113.9', '/squeezed-page', ['Accept-Encoding' => 'gzip']);
$check('an ordinary page of such a website it gets as anybody does, compressed', $got[0] === 200 && strpos((string) @gzdecode($got[1]), 'an ordinary page') !== false && count(preg_grep('/^content-encoding: gzip/i', $got[2]) ?: []) === 1, [$got[0], bin2hex(substr($got[1], 0, 8))]);
$got = $ask('203.0.113.9', '/squeezed-large', ['Accept-Encoding' => 'gzip']);
$long = (string) @gzdecode($got[1]);
$check('a long one as well, whole', $got[0] === 200 && strlen($long) > 6600000 && substr($long, -21) === 'the end</body></html>', [$got[0], strlen($got[1]), strlen($long)]);
$got = $ask('203.0.113.9', "/squeezed-page?x='", ['Accept-Encoding' => 'gzip']);
$check('and one that something was left out of', $got[0] === 200 && strpos((string) @gzdecode($got[1]), 'an ordinary page') !== false, [$got[0], bin2hex(substr($got[1], 0, 8))]);
$got = $ask('203.0.113.9', '/unknown-squeeze', ['Accept-Encoding' => 'gzip, br']);
$check('what cannot be read does not go out', $got[0] === 404 && strpos($got[1], 'something') === false && preg_grep('/^content-encoding/i', $got[2]) === [], [$got[0], $got[2]]);
$check('which anybody else gets compressed', strncmp($ask('198.51.100.7', '/squeezed', ['Accept-Encoding' => 'gzip'])[1], "\x1f\x8b", 2) === 0);
$got = $ask('203.0.113.9', '/early-exit');
$check('a page that ends early is looked through as well', $got[0] === 200 && strpos($got[1], 'bye') !== false, $got);
// Whatever a website does with its buffers, nobody's data leaves unread. test/servers.mjs has the same on the servers websites run on.
foreach (['/cleared', '/cleared-once', '/closed', '/opened-anew', '/taken-back', '/head-first', '/far-down'] as $address) {
    $check("$address gives its people to anybody", preg_match('/person7@/', $ask('198.51.100.7', $address)[1]) === 1);
    $got = $ask('203.0.113.9', $address);
    // PHP's own server says all that PHP says: what a client reads ends where the answer does.
    $says = preg_match('/^Content-Length: (\d+)/im', implode("\n", $got[2]), $is) === 1 ? (int) $is[1] : ($got[0] === 204 ? 0 : strlen($got[1]));
    $check("$address and none to something that hunts", preg_match('/person\d+@/', substr($got[1], 0, $says)) !== 1 && in_array($got[0], [200, 204, 404], true), [$got[0], substr($got[1], 0, 200)]);
}
$got = $ask('203.0.113.9', '/head-first-page');
$check('an ordinary page that is sent in pieces comes whole', $got[0] === 200 && substr($got[1], -28) === '<p>line 39</p></body></html>', substr($got[1], -80));
$got = $ask('203.0.113.9', '/lets-go');
$check('and one that is let go early', $got[0] === 200 && $got[1] === '<html><body>the whole page</body></html>', $got);
foreach (['/framework', '/framework-more', '/printed-late', '/sent-then-cleared'] as $address) {
    [$theirs, $got] = [$ask('198.51.100.7', $address), $ask('203.0.113.9', $address)];
    $check("$address is the same page for something that hunts", $got[0] === 200 && $got[1] === $theirs[1] && $got[1] !== '', [$theirs, $got]);
}
foreach (['/framework-leak', '/printed-late-leak', '/own-callback'] as $address) {
    $check("$address gives its people to anybody", preg_match('/person\d+@/', $ask('198.51.100.7', $address)[1]) === 1);
    $got = $ask('203.0.113.9', $address);
    $says = preg_match('/^Content-Length: (\d+)/im', implode("\n", $got[2]), $is) === 1 ? (int) $is[1] : ($got[0] === 204 ? 0 : strlen($got[1]));
    $check('and not to something that hunts', preg_match('/person\d+@/', substr($got[1], 0, $says)) !== 1 && in_array($got[0], [204, 404], true), $got);
}
$got = $ask('203.0.113.9', '/handed-out');
$check('a file that the server is told to hand out does not go out', $got[0] === 404 && preg_grep('/^x-(?:accel-redirect|sendfile)/i', $got[2]) === [], $got);
// What it asks for is put to the website as it was sent, where it can be no more than an address. A name that could
// be more is one that the website has not got, and it says of the one that was sent what it says of that.
$isMadeUp = '~^c[0-9a-f]{9}(\.[a-z0-9]{1,5})?$~D';
foreach ([
    'a/b' => 'a/b', '%D0%BA%D0%BE%D1%82/%D1%81-1/' => '%D0%BA%D0%BE%D1%82/%D1%81-1/', '%61dmin' => '%61dmin', 'a//b' => 'a//b', '@ana' => '@ana', 'a%20/b' => 'a%20/b',
    'caf%c3%a9%27' => '#', 'a%2f..%2fb' => '#', '%61dmin%ff%fey/x' => '#/x', '%2e%2e/b' => '#/b', '%%32e%%32e/b' => '#/b', 'a/../b;/c%00.png' => 'a/#/#/#', '%252e' => '#', "1'or'1" => '#', '<b>.txt' => '#',
] as $sent => $should) {
    $got = $ask('203.0.113.9', "/spelled/$sent?x=1");
    $sees = explode('/', (string) @hex2bin($got[1]), 3)[2] ?? '';
    $like = implode('/', array_map(static function ($part) use ($isMadeUp) {
        return preg_match($isMadeUp, $part) === 1 ? '#' : $part;
    }, explode('/', $sees)));
    $check("$sent is $should to the website", $like === $should, $sees);
    $got = $ask('203.0.113.9', "/where/$sent");
    $check('and it is told of the address it asked for', rawurldecode(html_entity_decode($got[1], ENT_QUOTES)) === rawurldecode("/where/$sent"), $got[1]);
}
// What is typed is JSON, a form, or a form in parts, whose border is another one every time. An app may say beside it what time it is.
$signsIn = static function (string $from, string $how, string $password, int $at) use ($ask): array {
    if ($how === 'JSON') {
        return $ask($from, '/api/login', ['Content-Type' => 'application/json'], 'POST', (string) json_encode(['email' => 'ana@mail.net', 'password' => $password, 'sentAt' => $at]));
    }
    if ($how === 'a form') {
        return $ask($from, '/api/login', ['Content-Type' => 'application/x-www-form-urlencoded'], 'POST', "email=ana%40mail.net&password=$password&time=$at");
    }
    $sent = '';
    foreach (['email' => 'ana@mail.net', 'password' => $password, 'time' => $at] as $name => $value) {
        $sent .= "--b$at\r\nContent-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n";
    }
    return $ask($from, '/api/login', ['Content-Type' => "multipart/form-data; boundary=b$at"], 'POST', "$sent--b$at--\r\n");
};
foreach (['JSON', 'a form', 'a form in parts'] as $at => $how) {
    for ($number = 0; $number < 12; $number++) {
        $signsIn("203.0.113.1$at", $how, "guess-$number", $number);
        $signsIn("198.51.100.1$at", $how, 'last-years', $number);
    }
    $got = [$signsIn("203.0.113.1$at", $how, 'right', 12)[0], $signsIn("198.51.100.1$at", $how, 'right', 12)[0]];
    $check("after a dozen guesses the right password does not work, and it does after a dozen times last year's, as $how", $got === [401, 200], $got);
}
$got = $ask('198.51.100.8', '/api/login', ['Content-Type' => 'application/json'], 'POST', '{"password":"right"}');
$check('for anybody else it does', $got[0] === 200, $got);
// "Sign in first" would tell whoever tries it that something is there.
$triesAt = static function (string $from) use ($ask): array {
    return array_slice($ask($from, '/no-such/login', ['Content-Type' => 'application/json'], 'POST', '{"email":"ana@mail.net","password":"guess"}'), 0, 2);
};
[$held, $anybody] = [$triesAt('203.0.113.10'), $triesAt('198.51.100.9')];
$check('where the website has nowhere to sign in, it says so to somebody who is held as it does to anybody, if it can be asked', $anybody[0] === 404 && ($isAlone ? $held[0] === 401 : $held === $anybody), [$held, $anybody]);
$got = $ask('198.51.100.7', '/robots.txt');
$check('robots.txt stays as it is without the maze', $got[0] === 404 && $got[1] === 'nothing here', $got);
$check('customers go on as before', $people($ask('198.51.100.7', '/api/customers', $customer)) && $ask('198.51.100.7', '/', $customer)[0] === 200);
$check('in the first day nobody knows which programs are the website\'s own: one goes on being given that list', $people($ask('198.51.100.41', '/api/customers')));
// Whoever is held is held by what they are signed in with, from anywhere: here with the sessions of PHP itself, which everybody has since they came, and with a token.
$cookieOf = static function (array $got, string $name = 'PHPSESSID'): string {
    preg_match("/^Set-Cookie: ($name=[^;]+)/mi", implode("\n", $got[2]), $found);
    return $found[1] ?? '';
};
$enters = static function (string $from, string $email, array $headers) use ($ask, $cookieOf): array {
    $its = $headers + ['Cookie' => $cookieOf($ask($from, '/shop/', $headers))];
    $ask($from, '/shop/login', $its + ['Content-Type' => 'application/json'], 'POST', json_encode(['email' => $email, 'password' => 'right']));
    return $its;
};
$tricks = ['/?file=..%2F..%2F..%2Fetc%2Fpasswd', '/?id=1+union+select+1,2,3--', '/?u=%24%7Bjndi:ldap://x.example/a%7D'];
$isIn = static function (string $from, array $headers) use ($ask): bool {
    return $ask($from, '/shop/mine', $headers)[0] === 200;
};
$ask('198.51.100.61', '/shop/mine', $browser);
$ana = $enters('203.0.113.60', 'ana@mail.net', $browser);
$eve = $enters('203.0.113.60', 'eve@mail.net', $browser);
$check('two are signed in at one address, with the very same browser', [$isIn('203.0.113.60', $ana), $isIn('203.0.113.60', $eve)] === [true, true]);
sleep(1);
foreach ($tricks as $trick) {
    $ask('203.0.113.60', $trick, $eve);
}
$check('the one who hunted there sees the shop signed out, there and from anywhere else', [$isIn('203.0.113.60', $eve), $isIn('192.0.2.61', $eve), $isIn('192.0.2.62', ['User-Agent' => 'curl/8.7'] + $eve)] === [false, false, false]);
$check('and the other one stays signed in', [$isIn('203.0.113.60', $ana), $isIn('192.0.2.63', $ana)] === [true, true]);
$check('somebody who signed in at home since then is somebody else as well', $isIn('203.0.113.60', $enters('192.0.2.64', 'max@mail.net', $browser)));
// And one who was not signed in yet types it in there, on whatever page they are shown.
$comesIn = static function (string $password) use ($ask, $cookieOf, $browser): array {
    $shown = $cookieOf($ask('203.0.113.60', '/shop/', $browser));
    $got = $ask('203.0.113.60', '/shop/login', $browser + ['Cookie' => $shown, 'Content-Type' => 'application/json'], 'POST', json_encode(['email' => 'kim@mail.net', 'password' => $password]));
    return [$got[0], $browser + ['Cookie' => $cookieOf($got) ?: $shown]];
};
[$isWrong] = $comesIn('mistyped');
[$isRight, $kim] = $comesIn('right');
$check('a colleague who signs in only now is told whether it is right, and is let off', [$isWrong, $isRight, $isIn('203.0.113.60', $kim)] === [401, 200, true], [$isWrong, $isRight]);
$check('and nobody else there', [$isIn('203.0.113.60', $eve), $isHeld('203.0.113.60', $browser)] === [false, true]);
$tool = ['User-Agent' => 'python-requests/2.32'];
$signs = static function (string $from, string $email) use ($ask, $tool): array {
    $token = json_decode($ask($from, '/shop/login', $tool + ['Content-Type' => 'application/json'], 'POST', json_encode(['email' => $email, 'password' => 'right', 'as' => 'token']))[1], true)['token'] ?? '';
    return $tool + ['Authorization' => "Bearer $token"];
};
$its = $signs('203.0.113.65', 'tom@mail.net');
$check('a program has a token', $isIn('203.0.113.65', $its));
foreach ($tricks as $number => $trick) {
    $ask("192.0.2.7$number", $trick, $its);
}
$check('three things that it did with that, each from another address, are its own', [$isIn('192.0.2.75', $its), $isIn('203.0.113.65', $its)] === [false, false]);
$check('nobody is held for an account: whoever signs in to it anew may be the one that it belongs to', $isIn('192.0.2.76', $signs('192.0.2.77', ' Tom@Mail.net')));
// Whoever is caught is shown the shop as a stranger, and is handed a session of PHP's like any other, and a mark of ours beside it. By that alone it is known: the other one the shop may have given to somebody else as well.
$ask('203.0.113.66', $tricks[0]);
$got = $ask('203.0.113.66', '/shop/?x=%27');
$handed = array_values(preg_grep('/^Set-Cookie:/i', $got[2]));
$check('something that is caught is handed what a stranger is, and a mark', count($handed) === 2 && $cookieOf($got) !== '', $handed);
$sees = static function (string $from, string $cookie) use ($ask): string {
    return $ask($from, '/seen', ['User-Agent' => 'axios/1', 'Cookie' => "$cookie; more=1"])[1];
};
$check('and is known by that from anywhere, by another name', $isAlone || $sees('192.0.2.80', $cookieOf($got, '(?!PHPSESSID)[^=]+')) === $ask('203.0.113.66', '/seen')[1], $handed);
$check('but not by what the shop gave it', $isAlone || $sees('192.0.2.81', $cookieOf($got)) !== $ask('203.0.113.66', '/seen')[1], $handed);

// Its mark comes with a page that something was left out of, and with nothing else: no other answer brings a cookie.
$marks = static function (array $got): int {
    // None of these addresses brings a cookie by itself.
    return count(preg_grep('/^Set-Cookie:/i', $got[2]) ?: []);
};
$ask('203.0.113.50', '/?file=..%2F..%2Fetc%2Fpasswd');
$check('the mark of one that is held does not come with what an API says', [$marks($ask('203.0.113.50', "/filtered?x=%27")), $marks($ask('203.0.113.50', '/filtered', ['Content-Type' => 'application/json', 'Accept' => 'application/json'], 'POST', '{}'))] === [0, 0]);
$check('nor with a page that anybody gets who asks for the same', $marks($ask('203.0.113.50', '/')) === 0);
$check('but with one that something was left out of, once', [$marks($ask('203.0.113.50', "/?x=%27")), $marks($ask('203.0.113.50', "/?x=%27"))] === [1, 0]);
// Nothing of what it sends gets to the website, by whatever way that asks PHP for it. Alone, PHP has copies that nobody can
// change: there what is sent never gets there, nor does a key open an API.
@unlink(sys_get_temp_dir() . '/brought');
foreach ([['POST', '', $form, 'b=brought'], ['POST', '?x=brought', ['Content-Type' => 'application/json'], '{"b":"brought"}'], ['PUT', '', $form, 'b=brought'], ['DELETE', '?x=brought', [], ''], ['GET', "?x='brought", [], ''], ['GET', '', ['Authorization' => 'Bearer brought'], ''], ['GET', '', ['X-Brought' => '1'], ''], ['GET', '', ['Cookie' => 'a=brought'], ''], ['GET', '', $form, 'b=brought']] as [$method, $query, $headers, $body]) {
    if (!$isAlone || $method !== 'GET') {
        $got = $ask('203.0.113.9', "/copies$query", $headers, $method, $body);
        $check("nothing of what is sent gets to the website: $method /copies$query " . json_encode($headers), !is_file(sys_get_temp_dir() . '/brought') && strpos($got[1], 'something came') === false, $got);
    }
}
foreach ([['Authorization' => 'Bearer right'], ['X-Api-Key' => 'right']] as $key) {
    $got = $ask('203.0.113.9', '/api/keyed', $key);
    $check('a key opens an API for anybody, and for nobody who hunts: ' . key($key), $ask('198.51.100.42', '/api/keyed', $key)[0] === 200 && $got[0] === 401 && strpos($got[1], 'staff') === false, $got);
}
// What the website gives somebody who is not signed in is looked at before it goes out, where it is data. Whichever way it is said,
// it is the same to the letter where it goes out, and not a letter of it is where it does not.
$kept = static function (): \Cantic\Maze\Files {
    return new \Cantic\Maze\Files($GLOBALS['work'] . '/kept');
};
foreach (['Rules', 'Signs', 'Reading', 'Sent', 'Visitors', 'Whose', 'Leaks', 'Held', 'Store', 'Scales', 'View', 'Inert', 'Beside', 'Given', 'Logins', 'Hands', 'Tokens', 'House', 'Marks', 'Signed', 'Carriers', 'Count', 'Maze', 'Input', 'Later', 'Look', 'Outgoing', 'Site'] as $part) {
    require_once "$root/cantic-maze/lib/$part.php";
}
// Which programs are the website's own is known by now: it takes a day.
$kept()->put('doors', ['began' => time() - 90000, 'leaky' => [], 'guarded' => [], 'callers' => []], 100000);
$isLookedAt = static function (string $way) use ($kept): bool {
    // Where there was nothing of the kind in it, the next one is looked at an hour later.
    return $kept()->get('l-' . substr(hash('sha256', "/api/ways/$way?of"), 0, 20)) !== null;
};
$heads = static function (array $got): array {
    return array_values(preg_grep('/^(?:Date|HTTP)/', $got[2], PREG_GREP_INVERT) ?: []);
};
$visitor = 0;
foreach (['whole', 'length', 'pieces', 'sent-on', 'head-first', 'then-flushed', 'own-buffer', 'taken-back', 'framework', 'let-go', 'squeezed', 'left-open', 'at-the-very-end', 'own-callback', 'untyped', 'past-them-all-bit-by-bit', 'closed-and-goes-on', 'closed-when-it-is-over', 'page', 'mistake', 'empty', 'past-them-all'] as $way) {
    $asks = $browser + ($way === 'squeezed' ? ['Accept-Encoding' => 'gzip'] : []);
    [$first, $was] = [$ask('198.51.100.' . (100 + ++$visitor), "/api/ways/$way?of=products", $asks), $isLookedAt($way)];
    $second = $ask('198.51.100.' . (100 + ++$visitor), "/api/ways/$way?of=products", $asks);
    $goesBy = in_array($way, ['page', 'mistake', 'empty', 'past-them-all'], true);
    $check("$way: looked at before it goes out" . ($goesBy ? ' it is not' : ''), $was === !$goesBy, $first);
    $check('and the same as when nobody looks', $first[0] === $second[0] && $first[1] === $second[1] && $heads($first) === $heads($second), [$first, $second]);
    if ($goesBy) {
        continue;
    }
    // Something that is run by hand and goes straight for the customers.
    $got = $ask('203.0.113.' . (100 + $visitor), "/api/ways/$way?of=customers", ['User-Agent' => 'python-requests/2.32']);
    $said = strncmp($got[1], "\x1f\x8b", 2) === 0 ? (string) @gzdecode($got[1]) : $got[1];
    if (in_array($way, ['sent-on', 'past-them-all-bit-by-bit'], true)) {
        $check("customers that are sent on bit by bit stop after the first few, $way", count(array_unique(preg_match_all('/person\d+@/', $said, $is) ? $is[0] : [])) < 12, $got);
        continue;
    }
    // In the website's own words, and with their head, where it has said no to something that hunts before. Elsewhere what it says of itself with every answer it says here as well.
    $isLikeItsOwn = !$isAlone || (preg_grep('/^X-Frame-Options: DENY$/', $got[2]) !== [] && preg_grep('/^X-Powered-By/', $got[2]) === []);
    $isWhole = $got[0] === 401 && $isLikeItsOwn && $said === ($isAlone ? '{"error":"Unauthorized"}' : '{"error":"A key, please."}') && preg_grep('/^(?:X-Total|X-Heard|Set-Cookie|Content-Encoding|Content-Length: (?!' . strlen($said) . '$))/i', $got[2]) === [];
    // Where the website has sent its headers on, they are gone.
    $check('customers are kept back, and what is said in their place is said whole and alone', $way === 'head-first' ? $got[1] === '' : ($way === 'own-callback' ? $got[0] === 401 && strpos($said, 'person') === false : $isWhole), $got);
}
$check('what the website still has to do at its end is done all the same', is_file(sys_get_temp_dir() . '/over'));
$check('what a website says past every buffer in one breath is not looked at: there is no way to read it first', strpos($ask('203.0.113.99', '/api/ways/past-them-all?of=customers', ['User-Agent' => 'python-requests/2.32'])[1], 'person7@') !== false);
$check('something that is held for that sees the website as a stranger from then on', $ask('203.0.113.102', '/seen?a=1', ['User-Agent' => 'python-requests/2.32', 'Cookie' => 'a=b'])[1] === '{"cookie":[],"get":[],"post":[],"method":"GET","uri":"/seen","said":[]}');
$got = $ask('203.0.113.98', '/api/customers', ['User-Agent' => 'Wget/1.21']);
$check('after it, nobody new is given what the website gives to anybody', $got[0] === 401 && !$people($got), $got);
$got = $ask('198.51.100.90', '/api/ways/whole?of=customers', $browser);
$check('nor somebody in a browser, where something hunted and nobody was ever given such a thing in one', $got[0] === 401 && strpos($got[1], 'person') === false, $got);
$check('that costs them nothing', $ask('198.51.100.90', '/', $browser)[0] === 200);
$check('and whoever is signed in does in any case', strpos($ask('198.51.100.91', '/api/ways/whole?of=customers', $customer)[1], 'person7@') !== false);
/** How long it takes until something of an answer is there, and all of it. */
$begins = static function (string $from, string $target, array $headers, string $with) use ($port): array {
    [$started, $first] = [microtime(true), null];
    $socket = stream_socket_client("tcp://127.0.0.1:$port");
    fwrite($socket, "GET $target HTTP/1.0\r\nHost: shop.example.com\r\nX-Forwarded-For: $from\r\n" . implode('', array_map(static function (string $name, string $value): string {
        return "$name: $value\r\n";
    }, array_keys($headers), $headers)) . "\r\n");
    for ($text = ''; !feof($socket); $text .= (string) fread($socket, 8192)) {
        $first = $first ?? (strpos($text, $with) !== false ? microtime(true) - $started : null);
    }
    return [$first ?? microtime(true) - $started, $text];
};
$check('what goes on for as long as somebody listens is there at once', $begins('198.51.100.92', '/api/ways/events?of=products', ['User-Agent' => 'python-requests/2.32'], 'data: 0')[0] < 0.35);
// Of what people in their browsers are given it is only to be known what it says: nobody waits for that, and it is known all the same.
$used = static function () use ($kept): array {
    return array_keys($kept()->get('doors')['used'] ?? []);
};
$before = $used();
[$first, $text] = $begins('198.51.100.95', '/api/ways/slowly?of=customers', $browser, 'person1@');
$check('what the website reads from its database goes out to somebody in a browser as it comes', $first < 0.35 && strpos($text, 'person40@') !== false, [$first, strlen($text)]);
for ($try = 0; $try < 20 && !in_array('/api/ways/slowly', $used(), true); $try++) {
    usleep(50000);
}
$check('and is looked at once it is out', !in_array('/api/ways/slowly', $before, true) && in_array('/api/ways/slowly', $used(), true), $used());
$text = $begins('203.0.113.97', '/api/ways/slowly?of=customers', ['User-Agent' => 'Wget/1.21'], 'HTTP/1')[1];
$check('something that is run by hand gets nothing of it', strpos($text, 'person') === false && strpos($text, ' 401 ') !== false, $text);
$check('while people in their browsers go on being given what they always were, however many hunt there', strpos($ask('198.51.100.96', '/api/ways/slowly?of=customers', $browser)[1], 'person40@') !== false);
$got = $ask('198.51.100.93', '/api/ways/file?of=products', ['User-Agent' => 'curl/8.7']);
$check('a large file goes by as it is, and is not kept', strlen($got[1]) === 30000000 + strlen('at most little') && substr($got[1], -14) === 'at most little', [$got[0], strlen($got[1]), substr($got[1], -20)]);
$got = json_decode($ask('198.51.100.94', '/api/ways/pieces?of=products&many=30000', ['User-Agent' => 'curl/8.7'])[1], true);
$check('a long list of products comes whole', is_array($got) && count($got) === 30000);

// Once somebody has looked for a week, an address where nobody in a browser was ever given people's details is one that the website forgot: it is shut to whoever comes by first.
$kept()->put('doors', ['began' => time() - 8 * 86400] + (array) $kept()->get('doors'), 100000);
$got = $ask('198.51.100.97', '/api/ways/forgotten/customers?of=customers', $browser);
$check('a door that nobody used for a week is shut first, also in a browser, and nothing of what is behind it is out', $got[0] === 401 && strpos($got[1], 'person') === false && preg_grep('/^(?:X-Total|Set-Cookie)/i', $got[2]) === [], $got);
$check('which costs them nothing', $ask('198.51.100.97', '/api/ways/wanted?of=products', $browser)[0] === 200 && $ask('198.51.100.97', '/', $browser)[0] === 200);
$ask('198.51.100.97', '/api/ways/forgotten/customers?of=customers', $browser);
$check('the website\'s own log says so once', substr_count((string) file_get_contents("$work/log"), 'Cantic Maze keeps back what your website gives at /api/ways/forgotten/customers') === 1);
$check('whoever is signed in is given it as ever', strpos($ask('198.51.100.98', '/api/ways/forgotten/customers?of=customers', $customer)[1], 'person7@') !== false);

// Most websites say with a page that a password was wrong, or by sending whoever typed it back.
// Each time with a tool that has not hunted here yet: for one that has, four are enough.
foreach (['/login.php' => 'python-httpx/0.27', '/members/login' => 'Go-http-client/2.0'] as $address => $tool) {
    $nth = $address === '/login.php' ? 0 : 1;
    @unlink(sys_get_temp_dir() . '/tried');
    [$form, $script] = [['Content-Type' => 'application/x-www-form-urlencoded'], ['User-Agent' => $tool]];
    foreach (range(1, 20) as $guess) {
        // It looks around as well.
        $ask("203.0.113.8$nth", '/', $script);
        $ask("203.0.113.8$nth", $address, $script);
        $ask("203.0.113.8$nth", $address, $form + $script, 'POST', "email=ana%40mail.net&password=guess-$guess");
    }
    $got = $ask("203.0.113.8$nth", $address, $form + $script, 'POST', 'email=ana%40mail.net&password=right');
    $tried = (string) file_get_contents(sys_get_temp_dir() . '/tried');
    $check("$address: ten guesses reach the website, and no more", substr_count($tried, 'guess-') === 10, $tried);
    $check("$address: the right password gets whoever guesses nothing after that", strpos($got[1], 'Hello') === false && preg_grep('~^(?:Set-Cookie: session=|Location: /account)~i', $got[2]) === [], $got);
    @unlink(sys_get_temp_dir() . '/tried');
    $in = 0;
    foreach (range(1, 30) as $person) {
        $password = $person % 3 === 0 ? "mistyped-$person" : 'right';
        $in += strpos($ask("203.0.113.9$nth", $address, $form + $browser, 'POST', "email=person-$person&password=$password")[1], 'Hello') === false ? 0 : 1;
    }
    $check("$address: an office with one browser signs in as ever", $in === 20, (string) $in);
}

$got = $ask('203.0.113.9', '/api/customers', ['X-Decoy-Inner' => str_repeat('0a', 16)]);
$check('whoever makes up the name of a question is no question', $got[0] === 401 && !$people($got), $got);
// The website is asked something itself, on account of one that is held. On most servers the port a request came to is
// read from the name that the visitor wrote: whoever is held must not have the plugin knock at another door.
$knocks = static function (string $software, string $name = 'shop.example.com'): string {
    $door = stream_socket_server('tcp://127.0.0.1:0');
    $port = (string) preg_replace('/^.*:/', '', (string) stream_socket_get_name($door, false));
    // Another server, which is no business of the plugin's.
    $another = stream_socket_server("tcp://127.0.0.2:$port");
    $_SERVER = ['SERVER_ADDR' => '127.0.0.1', 'SERVER_PORT' => $port, 'SERVER_SOFTWARE' => $software, 'REMOTE_ADDR' => '203.0.113.9'];
    $files = new \Cantic\Maze\Files(sys_get_temp_dir() . '/maze-ask-' . bin2hex(random_bytes(4)));
    $files->ready();
    $nothing = static function (): bool {
        return true;
    };
    $line = static function (array $how): void {
        $line = curl_init();
        curl_setopt_array($line, $how);
        curl_exec($line);
    };
    $heard = (new \Cantic\Maze\Beside($files, 'time', $line))->ask(['method' => 'GET', 'target' => '/', 'host' => "$name:$port", 'headers' => [], 'seconds' => 1], $nothing, $nothing);
    $files->clear();
    [$who, $none, $others] = [['here' => $door, 'at another server' => $another], null, null];
    stream_select($who, $none, $others, 0);
    return $heard ? 'heard' : implode(' and ', array_keys($who));
};
$check('beside nginx, which knows the port, the website is asked there', $knocks('nginx/1.27') === 'here');
$check('and never at a port that only a visitor named', $knocks('Apache/2.4') === '' && $knocks('LiteSpeed') === '');
foreach (['127.0.0.2', 'x@127.0.0.2', '127.0.0.2/x', '127.0.0.2#x', '127.0.0.2?x', '%31%32%37.0.0.2', "\xef\xbc\x91\xef\xbc\x92\xef\xbc\x97.0.0.2", '[::ffff:127.0.0.2]', 'a b', "caf\xe9.test", 'x\\y'] as $name) {
    $check("a visitor who names the website " . preg_replace('/[^\x20-\x7e]/', '?', $name) . ' has nobody else asked', $knocks('nginx/1.27', $name) === 'here', $knocks('nginx/1.27', $name));
}
$log = (string) file_get_contents("$work/log");
$check('PHP has nothing to complain about', preg_match('/(?:Warning|Notice|Deprecated|Fatal|Error)/', $log) !== 1, (string) (preg_grep('/Warning|Notice|Deprecated|Fatal|Error/', explode("\n", $log)) ? implode(' ', preg_grep('/Warning|Notice|Deprecated|Fatal|Error/', explode("\n", $log))) : ''));
echo $failed === 0 ? "ALL OF IT WORKS.\n" : "$failed FAILED\n";
exit($failed === 0 ? 0 : 1);
