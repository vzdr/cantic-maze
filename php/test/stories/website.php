<?php
// A small website with holes, for test/http.php. It is the front controller of PHP's own web server.
if (!defined('TEST_WEBSITE') && getenv('PLUGIN') === false) {
    return; // Read by test/run.php along with the stories: it is none.
}
require getenv('PLUGIN');
$at = strtok($_SERVER['REQUEST_URI'], '?');
if ($at === '/') {
    echo '<html><body>The shop <a href="/about">About</a></body></html>';
} elseif ($at === '/api/customers') {
    header('Content-Type: application/json');
    echo json_encode(array_map(static function ($n) { return ['name' => "Person $n", 'email' => $n === 0 ? 'ana@mail.net' : "person$n@mail$n.net"]; }, range(0, 30)));
} elseif ($at === '/seen') {
    header('Content-Type: application/json');
    echo json_encode(['cookie' => $_COOKIE, 'get' => $_GET, 'post' => $_POST, 'method' => $_SERVER['REQUEST_METHOD'], 'uri' => $_SERVER['REQUEST_URI'], 'said' => array_values(array_intersect(['HTTP_COOKIE', 'HTTP_AUTHORIZATION', 'HTTP_X_API_KEY'], array_keys($_SERVER)))], JSON_UNESCAPED_SLASHES);
} elseif ($at === '/api/login') {
    $sent = json_decode((string) file_get_contents('php://input'), true) ?? $_POST;
    http_response_code(($sent['password'] ?? '') === 'right' ? 200 : 401);
} elseif (strncmp($at, '/shop/', 6) === 0) {
    // A shop with PHP's own sessions: everybody has one since they came, and signs in with it. A program may have a token instead.
    session_save_path(sys_get_temp_dir());
    session_start();
    $sent = json_decode((string) file_get_contents('php://input'), true) ?? $_POST;
    $token = sys_get_temp_dir() . '/token-' . preg_replace('/\W/', '', substr($_SERVER['HTTP_AUTHORIZATION'] ?? '', 7));
    $who = $_SESSION['who'] ?? (strlen($token) > 40 && is_file($token) ? file_get_contents($token) : null);
    header('Content-Type: application/json');
    if ($at === '/shop/login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $isRight = ($sent['password'] ?? '') === 'right';
        http_response_code($isRight ? 200 : 401);
        $made = $isRight && isset($sent['as']) ? 't0K' . bin2hex(random_bytes(20)) : null;
        $made === null ? ($isRight && $_SESSION['who'] = $sent['email']) : file_put_contents(sys_get_temp_dir() . "/token-$made", $sent['email']);
        echo json_encode($made === null ? ['ok' => $isRight] : ['token' => $made]);
    } elseif ($at === '/shop/') {
        header('Content-Type: text/html');
        echo '<html><body>The shop</body></html>';
    } else {
        http_response_code($who === null ? 401 : 200);
        echo json_encode($who === null ? ['error' => 'Sign in first.'] : ['of' => $who]);
    }
} elseif ($at === '/copies') {
    // Everything that PHP has of a request, by every way there is to it. Some of these no code can change.
    $all = [$_SERVER, $_ENV, $_GET, $_POST, $_COOKIE, $_FILES, $_REQUEST, getallheaders(), getenv(), file_get_contents('php://input')];
    foreach ([INPUT_GET, INPUT_POST, INPUT_COOKIE, INPUT_SERVER, INPUT_ENV] as $of) { $all[] = filter_input_array($of); }
    try {
        $all[] = function_exists('request_parse_body') ? request_parse_body() : [];
    } catch (\Throwable $error) {
        // There was nothing to parse.
    }
    $isThere = stripos(print_r($all, true), 'brought') !== false;
    $isThere && file_put_contents(sys_get_temp_dir() . '/brought', $_SERVER['REQUEST_METHOD'] . "\n", FILE_APPEND);
    echo '<html><body>', $isThere ? 'something came along' : 'nothing came along', '</body></html>';
} elseif ($at === '/parsed' || $at === '/parsed-as-symfony') {
    // A form that was not posted, taken apart by PHP for whoever asks it to: by its own name, and by the one that Symfony uses.
    $asks = $at === '/parsed' ? 'request_parse_body' : 'Symfony\\Component\\HttpFoundation\\request_parse_body';
    [$post, $files] = (function_exists($asks) ? $asks : 'request_parse_body')();
    echo json_encode([$post, array_column($files, 'name')]);
} elseif ($at === '/from') {
    // Many a website lets its own server see more.
    echo $_SERVER['REMOTE_ADDR'] === ($_SERVER['SERVER_ADDR'] ?? '') || in_array($_SERVER['REMOTE_ADDR'], ['', '127.0.0.1'], true) ? 'what only we see' : 'what everybody sees';
} elseif ($at === '/events') {
    // It says something every now and then, and never ends.
    header('Content-Type: text/event-stream');
    header('X-Accel-Buffering: no');
    while (ob_get_level() > 0) { ob_end_flush(); }
    for ($n = 0; $n < 200 && !connection_aborted(); $n++) { echo "data: person$n@mail$n.net\n\n"; flush(); usleep(100000); }
} elseif ($at === '/login.php' || $at === '/members/login') {
    // As most of what is written by hand answers a wrong password: with the same page again, or by sending its visitor back to it. It writes down what was tried.
    $form = '<html><body><form method="post"><input name="email"><input type="password" name="password"></form></body></html>';
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        file_put_contents(sys_get_temp_dir() . '/tried', "$at $_POST[email] $_POST[password]\n", FILE_APPEND);
        $isRight = $_POST['password'] === 'right';
        $isRight && setcookie('session', bin2hex(random_bytes(16)), ['httponly' => true]);
        $at === '/login.php' || header('Location: ' . ($isRight ? '/account' : '/members/login'));
        echo $isRight ? '<html><body>Hello</body></html>' : $form;
    } else {
        echo $form;
    }
} elseif ($at === '/slow') {
    usleep(600000);
    echo '<html><body>it takes its time</body></html>';
} elseif ($at === '/filtered-login') {
    // And so may a sign-in be written, or a key be asked for.
    $right = filter_input(INPUT_POST, 'password') === 'right';
    http_response_code($_SERVER['REQUEST_METHOD'] !== 'POST' || $right ? 200 : 403);
    echo '<html><body>', $right ? 'Welcome, staff' : 'Sign in, please', '</body></html>';
} elseif ($at === '/api/keyed') {
    $said = array_change_key_case(getallheaders());
    header('Content-Type: application/json');
    $isStaff = ($said['authorization'] ?? '') === 'Bearer right' || ($said['x-api-key'] ?? '') === 'right';
    http_response_code($isStaff ? 200 : 401);
    echo $isStaff ? '{"stock":[1,2,3],"for":"staff only"}' : '{"error":"A key, please."}';
} elseif ($at === '/api/sheets') {
    // Which of them is asked for says the question: one is for staff, and all others are for anybody.
    $isClosed = ($_GET['of'] ?? '') === 'staff' && ($_GET['page'] ?? '') === '2' && ($_COOKIE['session'] ?? '') !== 'of-ana';
    header('Content-Type: application/json');
    http_response_code($isClosed ? 401 : 200);
    echo $isClosed ? '{"error":"Sign in, please."}' : '{"sheet":[1,2,3]}';
} elseif ($at === '/large') {
    for ($n = 0; $n < 100000; $n++) { echo 'a line of an ordinary page...', "\n"; }
} elseif ($at === '/large-leak') {
    header('Content-Type: text/csv');
    for ($n = 0; $n < 60000; $n++) { echo "person$n@mail$n.net,Person $n\n"; }
} elseif ($at === '/own-line') {
    // Many a website writes the status line itself.
    header('HTTP/1.1 200 OK');
    header('Content-Type: text/csv');
    for ($n = 0; $n < 40; $n++) { echo "person$n@mail$n.net\n"; }
} elseif ($at === '/squeezed-page') {
    ob_start('ob_gzhandler');
    echo '<html><body>an ordinary page</body></html>';
} elseif ($at === '/squeezed') {
    // Some websites compress their pages themselves.
    ob_start('ob_gzhandler');
    echo '<html><body><table>';
    for ($n = 0; $n < 40; $n++) { echo "<tr><td>person$n@mail$n.net</td></tr>"; }
    echo '</table></body></html>';
} elseif ($at === '/squeezed-large') {
    ob_start('ob_gzhandler', 4096);
    echo '<html><body>';
    for ($n = 0; $n < 200000; $n++) { echo md5((string) $n), "\n"; }
    echo 'the end</body></html>';
} elseif ($at === '/unknown-squeeze') {
    header('Content-Encoding: br');
    echo "\x0b\x02\x80something nobody here can read";
} elseif ($at === '/cleared' || $at === '/cleared-once' || $at === '/closed') {
    // Many a download closes the buffers there are before it begins: all of them, or the one it knows of.
    echo ob_get_level() > 0 ? "\n" : '';
    if ($at === '/cleared-once') {
        ob_get_level() > 0 && ob_end_clean();
    }
    while ($at !== '/cleared-once' && ob_get_level() > 0) {
        $at === '/cleared' ? ob_end_clean() : ob_end_flush();
    }
    if (!headers_sent()) {
        header('Content-Type: text/plain');
        header('Content-Disposition: attachment; filename=list.txt');
    }
    $out = fopen('php://output', 'w');
    for ($n = 0; $n < 40; $n++) { fputcsv($out, ["person$n@mail$n.net", "Person $n"], ',', '"', ''); }
} elseif ($at === '/opened-anew' || $at === '/opened-anew-page') {
    // Closes what there is, and opens one of its own that it never closes.
    ob_get_level() > 0 && ob_end_clean();
    ob_start();
    if ($at === '/opened-anew-page') {
        echo '<html><body>an ordinary page</body></html>';
        exit;
    }
    for ($n = 0; $n < 40; $n++) { echo "person$n@mail$n.net\n"; }
} elseif ($at === '/own-inside') {
    // Its own inside, as every template does it.
    ob_start();
    echo '<html><body>';
    ob_start();
    echo 'an ordinary page';
    $inner = ob_get_clean();
    echo strtoupper((string) $inner), '</body></html>';
    ob_end_flush();
} elseif ($at === '/taken-back') {
    echo 'something said too early';
    ob_get_level() > 0 && ob_clean();
    for ($n = 0; $n < 40; $n++) { echo "person$n@mail$n.net\n"; }
} elseif ($at === '/head-first' || $at === '/head-first-page') {
    // Others send the beginning ahead, so that the browser has something to do.
    echo '<html><head><title>The shop</title></head><body>';
    ob_get_level() > 0 && ob_flush();
    flush();
    usleep(50000);
    for ($n = 0; $n < 40; $n++) { echo $at === '/head-first' ? "<p>person$n@mail$n.net</p>" : "<p>line $n</p>"; ob_get_level() > 0 && ob_flush(); flush(); }
    echo '</body></html>';
} elseif ($at === '/far-down') {
    header('Content-Type: text/html');
    for ($n = 0; $n < 60000; $n++) { echo "<p>an ordinary line of a very long page</p>\n"; }
    for ($n = 0; $n < 40; $n++) { echo "person$n@mail$n.net\n"; }
} elseif ($at === '/handed-out') {
    header('Content-Type: text/plain');
    header('X-Accel-Redirect: /kept/customers.txt');
    header('X-Sendfile: /kept/customers.txt');
} elseif ($at === '/lets-go') {
    // A framework lets the visitor go as soon as it has said what there is to say.
    echo '<html><body>the whole page</body></html>';
    function_exists('fastcgi_finish_request') ? fastcgi_finish_request() : ob_end_flush();
    usleep(20000);
} elseif ($at === '/cart') {
    // What somebody puts into their cart is in their session.
    session_save_path('/tmp');
    session_start();
    $_SESSION['cart'] = ($_SESSION['cart'] ?? 0) + 1;
    echo 'in the cart: ', $_SESSION['cart'];
} elseif ($at === '/cart-object') {
    // Many keep the cart in an object, which writes it down when it goes.
    session_save_path('/tmp');
    session_start();
    $cart = new class {
        public $things;
        public function __construct() { $this->things = ($_SESSION['things'] ?? 0) + 1; }
        public function __destruct() { $_SESSION['things'] = $this->things; }
    };
    echo 'in the cart: ', $cart->things;
} elseif ($at === '/printed-late' || $at === '/printed-late-leak') {
    // And some print their page then.
    $page = new class($at) {
        private $at;
        public function __construct(string $at) { $this->at = $at; }
        public function __destruct() { echo $this->at === '/printed-late' ? '<html><body>a page that comes at the very end</body></html>' : 'person7@mail7.net, person8@mail8.net, person9@mail9.net, person1@mail1.net, person2@mail2.net'; }
    };
} elseif ($at === '/framework' || $at === '/framework-leak') {
    // How Symfony sends every page, and Laravel and Drupal with it: every buffer is closed, and then all of it is sent on.
    if ($at === '/framework-leak') { header('Content-Type: text/csv'); }
    echo $at === '/framework' ? '<html><body>a page of a framework</body></html>' : "person7@mail7.net,Person 7\n";
    if (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
    } else {
        for ($level = ob_get_level(); $level > 0; $level--) { ob_end_flush(); }
        flush();
    }
} elseif ($at === '/framework-more') {
    // The same with something that is said after that.
    echo '<html><body>a page';
    while (ob_get_level() > 0) { ob_end_flush(); }
    flush();
    echo ' in two parts</body></html>';
} elseif ($at === '/own-callback') {
    // One that wants to hear itself when the headers go out, and hands out a file past every buffer.
    header_register_callback(static function () { header('X-Heard: yes'); });
    while (ob_get_level() > 0) { ob_end_clean(); }
    header('Content-Type: text/plain');
    for ($n = 0; $n < 40; $n++) { echo "person$n@mail$n.net\n"; }
} elseif ($at === '/sent-then-cleared') {
    // What was sent on cannot be taken back.
    ob_get_level() > 0 || ob_start();
    echo '<html><body>the beginning, ';
    ob_flush();
    flush();
    echo 'something said too early';
    ob_clean();
    echo 'and the end</body></html>';
} elseif ($at === '/filtered') {
    header('Content-Type: application/json');
    echo json_encode(['get' => $_GET, 'uri' => $_SERVER['REQUEST_URI']], JSON_UNESCAPED_SLASHES);
} elseif (strpos((string) $at, '/where/') === 0) {
    echo $_SERVER['REQUEST_URI'];
} elseif (strpos((string) $at, '/spelled/') === 0) {
    // The same so that whoever answers in the website's place cannot tell what it is.
    echo bin2hex($_SERVER['REQUEST_URI']);
} elseif (preg_match('~^/note(?:/|$)~', (string) $at) === 1) {
    // One that does not ask how it was asked: whatever comes is written down.
    $said = file_get_contents('php://input') . json_encode($_POST) . json_encode($_FILES);
    $said === '[][]' || file_put_contents(sys_get_temp_dir() . '/noted', $said . "\n", FILE_APPEND);
    header('Content-Type: application/json');
    echo '{"noted":', strlen($said), '}';
} elseif (strpos((string) $at, '/api/ways/') === 0) {
    // The ways there are to say an answer in PHP: a list of customers, or of products. Whoever looks at it first must not be noticed.
    $list = ($_GET['of'] ?? '') === 'products'
        ? array_map(static function ($n) { return ['id' => $n, 'title' => "Gloves, size $n", 'price' => 3 + $n]; }, range(1, (int) ($_GET['many'] ?? 40)))
        : array_map(static function ($n) { return ['name' => "Person $n", 'email' => "person$n@mail$n.net"]; }, range(1, 40));
    $json = (string) json_encode($list);
    $half = (int) (strlen($json) / 2);
    $way = substr((string) $at, 10);
    in_array($way, ['untyped', 'page', 'events', 'file', 'empty'], true) || header('Content-Type: application/json');
    header('X-Total: ' . count($list));
    header('X-Frame-Options: DENY');
    header_remove('X-Powered-By');
    setcookie('visit', '1');
    if ($way === 'length') {
        header('Content-Length: ' . strlen($json));
        echo $json;
    } elseif ($way === 'pieces') {
        foreach (str_split($json, 100) as $piece) { echo $piece; }
    } elseif ($way === 'sent-on') {
        // Bit by bit, as a long export does it.
        foreach (str_split($json, 200) as $piece) { echo $piece; ob_get_level() > 0 && ob_flush(); flush(); }
    } elseif ($way === 'slowly') {
        // As it comes from the database.
        echo substr($json, 0, $half);
        ob_get_level() > 0 && ob_flush();
        flush();
        usleep(700000);
        echo substr($json, $half);
    } elseif ($way === 'head-first') {
        flush();
        echo $json;
    } elseif ($way === 'then-flushed') {
        echo $json;
        flush();
    } elseif ($way === 'own-buffer') {
        ob_start();
        echo 'something else';
        ob_clean();
        echo $json;
        echo ob_get_clean();
    } elseif ($way === 'taken-back') {
        // What was said by mistake is taken back, where PHP still has it.
        echo '<b>Notice</b>';
        ob_get_length() && ob_clean();
        echo $json;
    } elseif ($way === 'framework') {
        echo $json;
        while (ob_get_level() > 0) { ob_end_flush(); }
        flush();
    } elseif ($way === 'let-go') {
        echo $json;
        function_exists('fastcgi_finish_request') ? fastcgi_finish_request() : ob_get_level() > 0 && ob_end_flush();
        usleep(1000);
    } elseif ($way === 'squeezed') {
        ob_start('ob_gzhandler');
        echo $json;
    } elseif ($way === 'left-open') {
        ob_start();
        echo substr($json, 0, $half);
        ob_start();
        echo substr($json, $half);
    } elseif ($way === 'at-the-very-end') {
        $later = new class($json) {
            private $json;
            public function __construct(string $json) { $this->json = $json; }
            public function __destruct() { echo $this->json; }
        };
    } elseif ($way === 'own-callback') {
        header_register_callback(static function (): void { header('X-Heard: yes'); });
        echo $json;
    } elseif ($way === 'page') {
        echo '<html><body>', $json, '</body></html>';
    } elseif ($way === 'events') {
        header('Content-Type: text/event-stream');
        for ($n = 0; $n < 3; $n++) { echo "data: $n\n\n"; ob_get_level() > 0 && ob_flush(); flush(); usleep(400000); }
    } elseif ($way === 'file') {
        header('Content-Type: application/zip');
        for ($n = 0; $n < 300; $n++) { echo str_repeat(chr($n % 256), 100000); }
        echo 'at most ', memory_get_peak_usage() < 20000000 ? 'little' : 'much';
    } elseif ($way === 'past-them-all') {
        while (ob_get_level() > 0) { ob_end_clean(); }
        echo $json;
    } elseif ($way === 'past-them-all-bit-by-bit') {
        while (ob_get_level() > 0) { ob_end_clean(); }
        foreach (str_split($json, 200) as $piece) { echo $piece; flush(); }
    } elseif ($way === 'closed-and-goes-on') {
        echo substr($json, 0, 200);
        while (ob_get_level() > 0) { ob_end_flush(); }
        foreach (str_split(substr($json, 200), 200) as $piece) { echo $piece; }
    } elseif ($way === 'closed-when-it-is-over') {
        // As WordPress does it: what it says goes out where everything else is done, and more is done after that.
        echo $json;
        register_shutdown_function(static function (): void { for ($level = ob_get_level(); $level > 0; $level--) { ob_end_flush(); } });
        register_shutdown_function(static function (): void { touch(sys_get_temp_dir() . '/over'); });
    } elseif ($way === 'mistake') {
        http_response_code(500);
        echo $json;
    } elseif ($way !== 'empty') {
        echo $json;
    }
} elseif ($at === '/whole') {
    // All that PHP has of what was sent, by every way there is to it, and more than once.
    header('Content-Type: application/json');
    $read = static function (): array { $input = (string) file_get_contents('php://input'); return [strlen($input), md5($input)]; };
    echo json_encode(['input' => $read(), 'again' => $read(), 'post' => $_POST, 'files' => array_map(static function (array $file): array {
        return [$file['name'], $file['size'], is_uploaded_file($file['tmp_name']) ? md5_file($file['tmp_name']) : ''];
    }, $_FILES), 'said' => http_build_query($_POST)], JSON_INVALID_UTF8_SUBSTITUTE);
} elseif ($at === '/early-exit') {
    echo '<html><body>bye</body></html>';
    exit;
} else {
    http_response_code(404);
    echo 'nothing here';
}
