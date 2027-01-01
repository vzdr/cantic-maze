<?php
// How a website in PHP gets its key with nobody carrying it there (lib/Handover.php): over the network, with PHP's own web server for the website, and
// another one that stands in for the maze service. Run it in the folder php/: php test/handover.php
require_once dirname(__DIR__) . '/cantic-maze/lib/Maze.php';
require_once dirname(__DIR__) . '/cantic-maze/lib/Visitors.php';
require_once dirname(__DIR__) . '/cantic-maze/lib/Handover.php';

use Cantic\Maze\Handover;
use Cantic\Maze\Request;

$work = sys_get_temp_dir() . '/maze-handover-' . bin2hex(random_bytes(4));
mkdir("$work/site", 0700, true);
// Below 32768, as in test/http.php.
[$port, $service] = [17860, 17861];
[$key, $foreign] = ['cd_' . bin2hex(random_bytes(32)), 'cd_' . bin2hex(random_bytes(32))];
$number = Handover::numberOf($key);
$good = bin2hex(random_bytes(32));
// It has a key for the good ticket, and one of somebody else's for a ticket of zeros. For whoever begins with "cs_00" there is no website.
file_put_contents("$work/service.php", '<?php
$said = json_decode((string) file_get_contents("php://input"), true) ?: [];
file_put_contents(__DIR__ . "/asked", $_SERVER["REQUEST_METHOD"] . " " . $_SERVER["REQUEST_URI"] . " " . json_encode($said) . "\n", FILE_APPEND | LOCK_EX);
header("Content-Type: application/json");
if ($_SERVER["REQUEST_URI"] === "/v1/claim" && in_array($said["ticket"], ["' . $good . '", str_repeat("0", 64)], true)) {
    echo json_encode(["key" => $said["ticket"] === "' . $good . '" ? "' . $key . '" : "' . $foreign . '"]);
} elseif ($_SERVER["REQUEST_URI"] === "/v1/live" && strpos($said["site"], "cs_00") !== 0) {
    echo json_encode(["comes" => true]);
} else {
    http_response_code($_SERVER["REQUEST_URI"] === "/v1/claim" ? 403 : 404);
    echo "{}";
}');
file_put_contents("$work/site/index.php", "<?php if (getenv('WORKER')) { \$_SERVER['FRANKENPHP_WORKER'] = '1'; } require getenv('PLUGIN'); if (\$_SERVER['REQUEST_URI'] !== '/') { http_response_code(404); } echo 'the website itself', isset(\$_GET['id']) ? ' ' . \$_GET['id'] : '';");
$start = static function (int $port, string $script, array $env = []) use ($work) {
    $server = proc_open([PHP_BINARY, '-S', "127.0.0.1:$port", $script], [['file', '/dev/null', 'r'], ['file', "$work/log", 'a'], ['file', "$work/log", 'a']], $pipes, $work, $env + ['PATH' => getenv('PATH')]);
    register_shutdown_function(static function () use ($server) {
        proc_terminate($server);
    });
    for ($try = 0; $try < 100 && !($open = @fsockopen('127.0.0.1', $port, $code, $error, 0.2)); $try++) {
        usleep(50000);
    }
    empty($open) || fclose($open);
    return $server;
};
$start($service, "$work/service.php");
$failed = 0;
$check = static function (string $what, bool $right, $shown = '') use (&$failed) {
    echo '  ' . ($right ? 'ok  ' : 'FAIL') . "  $what" . ($right ? '' : '   ' . substr((string) json_encode($shown), 0, 300)) . "\n";
    $failed += $right ? 0 : 1;
};
/** @return array{0: int, 1: string} the status and the text */
$ask = static function (string $at, array $headers = [], string $from = '198.51.100.7', string $host = 'shop.example.com') use ($port): array {
    $lines = "GET $at HTTP/1.0\r\nHost: $host\r\nX-Forwarded-For: $from\r\n";
    foreach ($headers + ['User-Agent' => 'curl/8.7'] as $name => $value) {
        $lines .= "$name: $value\r\n";
    }
    $socket = stream_socket_client("tcp://127.0.0.1:$port", $code, $error, 3);
    fwrite($socket, "$lines\r\n");
    [$head, $text] = explode("\r\n\r\n", (string) stream_get_contents($socket), 2) + [1 => ''];
    return [(int) substr($head, 9, 3), $text];
};
/** What the service was asked since the last time that somebody looked. */
$asked = static function () use ($work): array {
    $said = is_file("$work/asked") ? file("$work/asked", FILE_IGNORE_NEW_LINES) : [];
    @unlink("$work/asked");
    return $said;
};
$settings = ['PLUGIN' => dirname(__DIR__) . '/cantic-maze/standalone.php', 'CANTIC_TRUST_PROXY' => '1', 'CANTIC_ENDPOINT' => "http://127.0.0.1:$service"];
$ends = static function ($server) use ($port) {
    proc_terminate($server);
    for ($try = 0; $try < 100 && ($open = @fsockopen('127.0.0.1', $port, $code, $error, 0.2)); $try++) {
        fclose($open);
        usleep(50000);
    }
};
$visit = '/.well-known/cantic-decoy-check-key';
$own = '/.well-known/cantic-decoy-check-' . substr(hash('sha256', "cantic-decoy-check:$key"), 0, 16);

echo 'PHP ' . PHP_VERSION . "\n";
$site = $start($port, "$work/site/index.php", ['CANTIC_SITE_KEY' => $number, 'CANTIC_FOLDER' => "$work/kept"] + $settings);
$check('the website answers as ever', $ask('/') === [200, 'the website itself']);
$check('the first visit rings at the service', $asked() === ["POST /v1/live {\"site\":\"$number\"}"]);
$ask('/');
$check('the next one does not', $asked() === []);
$check('the service hears that the plugin is there, and which website it is', $ask($own) === [200, "cantic-maze: no key $number"]);
$check('a ticket that is none is not even tried', $ask($visit, ['X-Maze-Ticket' => "$good'"]) === [200, "cantic-maze: no key $number"] && preg_grep('~claim~', $asked()) === []);
$check('a made-up ticket brings nothing', $ask($visit, ['X-Maze-Ticket' => str_repeat('a', 64)]) === [200, "cantic-maze: no key $number"]);
$check('  the service was asked about it', count(preg_grep('~claim.*aaaa~', $asked())) === 1);
$check('the key of another website is not taken', $ask($visit, ['X-Maze-Ticket' => str_repeat('0', 64)]) === [200, "cantic-maze: no key $number"]);
$ask('/?file=..%2F..%2Fetc%2Fpasswd', [], '203.0.113.9');
$trick = '/?id=1%27%20or%20%271%27=%271';
$check('it guards by itself meanwhile', $ask('/?id=7')[1] === 'the website itself 7' && strpos($ask($trick, [], '203.0.113.9')[1], "' or '") === false, $ask($trick, [], '203.0.113.9'));
$asked();
sleep(3);
$ask('/');
$check('after three seconds it rings once more', $asked() === ["POST /v1/live {\"site\":\"$number\"}"]);
$check('the right ticket brings the key', $ask($visit, ['X-Maze-Ticket' => $good]) === [200, 'cantic-maze: got its key']);
$check('from then on it proves that it has it', $ask($own) === [200, hash('sha256', "cantic-decoy-check:$key")]);
$check('and the website itself answers where the ticket was left', $ask($visit, ['X-Maze-Ticket' => $good]) === [404, 'the website itself']);
$asked();
$ask('/');
$check('it does not ring any more', preg_grep('~/v1/live~', $asked()) === []);
$ends($site);
$site = $start($port, "$work/site/index.php", ['CANTIC_SITE_KEY' => $number, 'CANTIC_FOLDER' => "$work/kept"] + $settings);
$check('after a start it still has it', $ask($own) === [200, hash('sha256', "cantic-decoy-check:$key")]);
$ends($site);

$site = $start($port, "$work/site/index.php", ['CANTIC_SITE_KEY' => $number, 'CANTIC_FOLDER' => "$work/flooded"] + $settings);
$asked();
for ($count = 0; $count < 30; $count++) {
    $ask($visit, ['X-Maze-Ticket' => bin2hex(random_bytes(32))]);
}
$tried = count(preg_grep('~claim~', $asked()));
// A minute may have ended on the way.
$check('whoever sends one ticket after the other keeps nobody busy for long', $tried >= 20 && $tried <= 29, $tried);
$ends($site);

$site = $start($port, "$work/site/index.php", ['CANTIC_SITE_KEY' => $number, 'CANTIC_FOLDER' => "$work/copies", 'AWS_LAMBDA_FUNCTION_NAME' => 'site'] + $settings);
$check('where many copies of it run it says so', $ask($visit, ['X-Maze-Ticket' => $good]) === [200, "cantic-maze: no key $number in copies"]);
$ask('/');
$check('  and does not ring', $asked() === []);
$ends($site);

// FrankenPHP runs a website's first file once for each worker, with a request that nobody made.
$site = $start($port, "$work/site/index.php", ['CANTIC_SITE_KEY' => $number, 'CANTIC_FOLDER' => "$work/worker", 'WORKER' => '1'] + $settings);
$check('at the start of a worker that is kept loaded it does nothing', $ask('/') === [200, 'the website itself'] && $ask($visit) === [404, 'the website itself'] && $asked() === [] && !is_dir("$work/worker"));
$ends($site);

$gone = 'cs_00' . str_repeat('1', 30);
@unlink("$work/log");
$site = $start($port, "$work/site/index.php", ['CANTIC_SITE_KEY' => $gone, 'CANTIC_FOLDER' => "$work/gone"] + $settings);
$ask('/');
sleep(3);
$ask('/');
$check('where the service does not know the number the log says so, once', $asked() === array_fill(0, 2, "POST /v1/live {\"site\":\"$gone\"}") && substr_count((string) file_get_contents("$work/log"), 'does not know its number') === 1, file_get_contents("$work/log"));
$ends($site);

// The number in the website's code: it is there on the computer of whoever works on that as well, and does nothing there.
exec('cp -R ' . escapeshellarg(dirname(__DIR__) . '/cantic-maze') . ' ' . escapeshellarg("$work/cantic-maze"));
file_put_contents("$work/cantic-maze/site-key.php", "<?php return ['key' => '$number'];");
$inCode = ['PLUGIN' => "$work/cantic-maze/standalone.php"] + $settings;
$site = $start($port, "$work/site/index.php", ['CANTIC_FOLDER' => "$work/home"] + $inCode);
$check('on somebody\'s own computer it does nothing', $ask($visit, [], '127.0.0.1', "localhost:$port") === [404, 'the website itself'] && $asked() === [] && !is_dir("$work/home"));
$check('a website that is live connects, also on PHP\'s own web server', $ask('/') === [200, 'the website itself'] && $asked() === ["POST /v1/live {\"site\":\"$number\"}"] && $ask($visit, ['X-Maze-Ticket' => $good]) === [200, 'cantic-maze: got its key'] && $ask($own) === [200, hash('sha256', "cantic-decoy-check:$key")]);
$ends($site);
$asked();
file_put_contents("$work/cantic-maze/site-key.php", "<?php return ['key' => 'cs_alone'];");
$site = $start($port, "$work/site/index.php", ['CANTIC_FOLDER' => "$work/alone"] + $inCode);
$check('nor does one that is to guard by itself', $ask($trick, [], '127.0.0.1', "localhost:$port") === [404, "the website itself 1' or '1'='1"] && $asked() === [] && !is_dir("$work/alone"), $ask($trick, [], '127.0.0.1', "localhost:$port"));
$ends($site);
$site = $start($port, "$work/site/index.php", ['CANTIC_SITE_KEY' => 'off', 'CANTIC_FOLDER' => "$work/off"] + $settings);
$check('one word switches all of it off', $ask($visit) === [404, 'the website itself'] && !is_dir("$work/off"));

$isAtHome = static function (string $host, string $from, array $headers = []): bool {
    return Handover::isAtHome(new Request('GET', '/', $headers + ['host' => $host], $from));
};
foreach (['localhost', 'localhost:8000', '127.0.0.1:8080', '[::1]:8000', 'shop.test', 'shop.ddev.site', 'My-Shop.LOCAL'] as $host) {
    $check("$host is somebody's own computer", $isAtHome($host, '127.0.0.1') && $isAtHome($host, '172.18.0.1', ['x-forwarded-for' => '192.168.65.1']));
}
$check('a website with a name of its own is not', !$isAtHome('shop.example.com', '127.0.0.1') && !$isAtHome('testing.com', '10.0.0.3') && !$isAtHome('latest', '10.0.0.3'));
$check('nor is one that somebody from elsewhere calls so', !$isAtHome('localhost', '203.0.113.9') && !$isAtHome('localhost', '10.0.0.3', ['x-forwarded-for' => '203.0.113.9, 10.0.0.2']) && !$isAtHome('shop.test', '::1', ['forwarded' => 'for="[2001:470::17]:4711"']) && !$isAtHome('localhost', '127.0.0.1', ['cf-connecting-ip' => '203.0.113.9']));
$check('however their address is written', !$isAtHome('localhost', '::ffff:203.0.113.9') && !$isAtHome('localhost', '10.0.0.3', ['x-forwarded-for' => '10.0.0.2,203.0.113.9:4711']) && !$isAtHome('localhost', '10.0.0.3', ['forwarded' => 'proto=http;for=203.0.113.9;by=10.0.0.2']) && !$isAtHome('localhost', '10.0.0.3', ['x-real-ip' => '::FFFF:203.0.113.9']));
$long = str_repeat(':', 200000);
$check('and nobody waits for one that is no address at all', $isAtHome('localhost', '127.0.0.1', ['x-forwarded-for' => $long]) && !$isAtHome('localhost', '127.0.0.1', ['x-forwarded-for' => "$long, 203.0.113.9"]) && !$isAtHome("$long.example.com", '127.0.0.1', ['x-forwarded-for' => $long]));
exec('rm -r ' . escapeshellarg($work));
echo $failed === 0 ? "ALL OF IT WORKS\n" : "$failed FAILED\n";
exit($failed === 0 ? 0 : 1);
