<?php
// What test/failing.php and test/wordpress/failing.php share: the plugin written down with a word at the start of each function by which it can be made to fail, the maze service's part,
// and somebody who asks for things.

/** What is the net itself, by its file and its name, or by how it begins: whatever fails in one of these is caught there, and what stands around that cannot fail. */
const NETS = [
    '~^(?:Outgoing\.php (?:take|beforeHeaders|putIn|letGo)|Look\.php (?:take|beforeHeaders|end|standBack)|Later\.php __destruct|Site\.php (?:withRobots|end|besides|forThisOneAlone))\b~',
    // Site.php: what PHP calls at the end of a request, before the headers go out, and with what the website says.
    '~^Site\.php +\{\s*(?:// Once more from within|register_shutdown_function\(\$tell|\$tell\(\);|\$isSent \|\| self::besides|try \{)~',
    // WordPress.php, updater.php and uninstall.php: the net around each hook, the one around a button of the owner's, those around what is said of the plugin, around an update
    // and around its folder, what only puts hooks in place, and the one hook that turns away and does nothing else.
    '~^WordPress\.php (?:safely |  ?\{\s*(?:try \{|return new \\\\WP_Error\())~',
    '~^updater\.php (?:unsigned |start |  ?\{\s*(?:\$ours = |if \(\$said !== false))~',
    '~^uninstall\.php +\{\s*\$settings = ~',
    // What loads all of it.
    '~^cantic-maze\.php +\{\s*\$missing = ~',
];

/** Where the maze begins on a website with this key. All of the plugin's parts are loaded for that, in the order in which it loads them itself. */
function areaOf(string $key, string $folder): string
{
    preg_match('/\$parts = \[([^\]]+)\]/', (string) file_get_contents(dirname(__DIR__) . '/cantic-maze/start.php'), $parts);
    foreach (explode(', ', str_replace("'", '', $parts[1])) as $part) {
        require_once dirname(__DIR__) . "/cantic-maze/lib/$part.php";
    }
    return '/portal-' . (new \Cantic\Maze\Maze(new \Cantic\Maze\Files($folder), ['key' => $key]))->areaMark() . '/';
}

/** The function that is asked, for the website to begin with. The folder says in its file "now" which one is to fail, and hears in "ran" which ones there were. */
function mayFail(string $folder): string
{
    return '
/** Which function is to fail, and which ones there were. */
function cantic_may_fail(string $where): void
{
    static $now = null, $ran = [];
    $now = $now ?? json_decode((string) file_get_contents(' . var_export("$folder/now", true) . '), true) + ["fails" => "", "always" => false];
    if ($now["fails"] === $where && ($now["always"] || !isset($ran[$where]))) {
        $ran[$where] = true;
        throw new \Error("made to fail: $where");
    }
    if ($now["fails"] === "" && !isset($ran[$where])) {
        $ran[$where] = true;
        file_put_contents(' . var_export("$folder/ran", true) . ', "$where\n", FILE_APPEND | LOCK_EX);
    }
}
';
}

/** A web server for the maze service's part. It has a new version of the plugin as well, that nobody has signed. */
function standIn(string $key, string $area, string $site): string
{
    $pack = ['version' => '1', 'mode' => 'active', 'hunt' => true, 'watch' => false, 'lets' => true, 'site' => $site, 'ttlSeconds' => 3600, 'traps' => ['/.env', '/backup.zip'],
        'prefixes' => [$area], 'headers' => ['X-Frame-Options' => 'DENY'], 'advertise' => ['robots' => [$area], 'links' => [], 'comments' => []], 'held' => [], 'light' => [], 'logins' => [], 'taken' => [],
        'shown' => new \stdClass(), 'takes' => ['certain', 'shown', 'also', 'accounts', 'forged'], 'doors' => ['knows' => true], 'known' => '1', 'rules' => 99];
    return '<?php
$said = json_decode((string) file_get_contents("php://input"), true) ?: [];
header("Content-Type: application/json");
$at = $_SERVER["REQUEST_URI"];
if ($at === "/v1/pack") {
    echo ' . var_export((string) json_encode($pack), true) . ';
} elseif ($at === "/v1/claim") {
    echo json_encode(["key" => ' . var_export($key, true) . ']);
} elseif ($at === "/v1/sites") {
    echo json_encode(["siteKey" => ' . var_export($key, true) . ', "ownerUrl" => "http://$_SERVER[HTTP_HOST]/s/co_private"]);
} elseif ($at === "/v1/maze") {
    echo json_encode(strncmp($said["path"] ?? "", "/api/", 5) === 0 ? ["pass" => true] : ["pass" => false, "status" => 200, "headers" => [["Content-Type", "text/plain"]], "bodyBase64" => base64_encode("made up")]);
} elseif ($at === "/pkg/wordpress.json") {
    echo json_encode(["version" => "99.0.0", "package" => "http://$_SERVER[HTTP_HOST]/pkg/cantic-maze-99.0.0.zip", "signature" => base64_encode(str_repeat("no", 32))]);
} elseif ($at === "/pkg/cantic-maze-99.0.0.zip") {
    header("Content-Type: application/zip");
    readfile(__DIR__ . "/unsigned.zip");
} else {
    echo "{}";
}';
}

/** @return array{0: int, 1: string, 2: string} the status, the text and the head */
function ask(int $port, string $host, string $from, string $method, string $target, array $headers, string $body = ''): array
{
    $socket = @stream_socket_client("tcp://127.0.0.1:$port", $code, $error, 3);
    if ($socket === false) {
        return [0, '', ''];
    }
    stream_set_timeout($socket, 15);
    $lines = "$method $target HTTP/1.0\r\nHost: $host\r\nX-Forwarded-For: $from\r\n";
    foreach ($headers + ($body === '' ? [] : ['Content-Length' => strlen($body)]) as $name => $value) {
        $lines .= "$name: $value\r\n";
    }
    fwrite($socket, "$lines\r\n$body");
    [$head, $text] = explode("\r\n\r\n", (string) stream_get_contents($socket), 2) + [1 => ''];
    return [(int) substr($head, 9, 3), $text, $head];
}

/** An address for each who comes. */
function addressOf(int $nth): string
{
    return '198.' . (18 + ($nth >> 16)) . '.' . (($nth >> 8) & 255) . '.' . ($nth & 255);
}

/** An answer in short, to be shown. */
function inShort(array $answer): string
{
    return "$answer[0] " . (stripos($answer[2], 'x-own: yes') !== false ? 'its own' : 'ours') . ', ' . strlen($answer[1]) . ' bytes: ' . substr((string) preg_replace(['/\s+/', '/[^\x20-\x7e]/'], [' ', '?'], $answer[1]), 0, 160);
}

/** Where one text is another than the other, for whoever has to find out why. */
function differs(string $was, string $is): string
{
    for ($at = 0; $at < min(strlen($was), strlen($is)) && $was[$at] === $is[$at]; $at++) {
        // Up to there they are the same.
    }
    return "at $at: ..." . substr($was, max(0, $at - 60), 140) . "...\n             now: ..." . substr($is, max(0, $at - 60), 140) . '...';
}

/** What PHP has to say in a log since the last time this was asked. */
function complaintsIn(string $file): array
{
    static $heard = [];
    clearstatcache(true, $file);
    $log = is_file($file) ? (string) file_get_contents($file, false, null, $heard[$file] ?? 0) : '';
    $heard[$file] = ($heard[$file] ?? 0) + strlen($log);
    // Before PHP 8 a function that fails while curl calls it is spoken of there as well.
    preg_match_all('~PHP (?:Fatal|Parse|Recoverable|Warning|Notice|Deprecated)(?!.*curl_exec\(\): C(?:ould not|annot) call the CURLOPT_).*~', $log, $said);
    return array_values(array_unique($said[0]));
}

/** Whether an answer shows an error of PHP's to whoever asked, or is data that is not called that any more. */
function showsError(array $answer): bool
{
    return preg_match('~Fatal error|Uncaught|made to fail|critical error on this website|(?:Warning|Notice|Deprecated): ~', $answer[1] . $answer[2]) === 1
        || ($answer[0] === 200 && preg_match('~^(?:\[\{"|\{")~', $answer[1]) === 1 && stripos($answer[2], "\ncontent-type: application/json") === false);
}

/** Copies what a folder has in it, or takes the folder away. */
function filesOf(string $folder): array
{
    return array_filter((array) glob("$folder/{*,.*}", GLOB_BRACE), 'is_file');
}
function copyFolder(string $from, string $to): void
{
    mkdir($to, 0700);
    foreach (filesOf($from) as $file) {
        copy($file, "$to/" . basename($file));
    }
}
function dropFolder(string $folder): void
{
    array_map('unlink', filesOf($folder));
    @rmdir($folder);
}

/**
 * Copies a folder. Each function in it asks cantic_may_fail then, with its file, its line and its name.
 *
 * @return string[] what all of them are called there
 */
function withWords(string $from, string $to): array
{
    @mkdir($to, 0700);
    $all = [];
    // What somebody has set up in their copy is not part of it.
    foreach (array_diff((array) scandir($from), ['.', '..', 'config.php', 'site-key.php']) as $name) {
        if (is_dir("$from/$name")) {
            $all = array_merge($all, withWords("$from/$name", "$to/$name"));
        } elseif (substr($name, -4) === '.php') {
            [$text, $its] = withWordsIn($name, (string) file_get_contents("$from/$name"));
            file_put_contents("$to/$name", $text);
            $all = array_merge($all, $its);
        } else {
            copy("$from/$name", "$to/$name");
        }
    }
    return $all;
}

/** @return array{0: string, 1: string[]} */
function withWordsIn(string $file, string $text): array
{
    [$tokens, $made, $all] = [token_get_all($text), '', []];
    $textOf = static function (int $at) use ($tokens): string {
        return is_array($tokens[$at]) ? $tokens[$at][1] : $tokens[$at];
    };
    for ($at = 0; $at < count($tokens); $at++) {
        $made .= $textOf($at);
        if (!is_array($tokens[$at]) || $tokens[$at][0] !== T_FUNCTION) {
            continue;
        }
        [$line, $name, $isNamed, $depth] = [$tokens[$at][2], '', false, 0];
        // Up to where its body begins. One that is only promised has none.
        do {
            $said = $textOf(++$at);
            $made .= $said;
            $isNamed = $isNamed || $said === '(';
            $name .= !$isNamed && is_array($tokens[$at]) && $tokens[$at][0] === T_STRING ? $said : '';
            $depth += ['(' => 1, ')' => -1][$said] ?? 0;
        } while ($depth > 0 || ($said !== '{' && $said !== ';'));
        $begins = '';
        for ($next = $at + 1; $next < count($tokens) && strlen($begins) < 120; $next++) {
            $begins .= $textOf($next);
        }
        if ($said === '{' && preg_filter(NETS, '', "$file $name {" . $begins) === null) {
            $made .= " \\cantic_may_fail('$file:$line $name');";
            $all[] = "$file:$line $name";
        }
    }
    return [$made, $all];
}
