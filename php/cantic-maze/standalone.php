<?php
// Cantic Maze for any PHP website that is not WordPress. One line, before anything else, in the file
// that answers every request (index.php as a rule):
//
//   require __DIR__ . '/cantic-maze/standalone.php';
//
// or for all files at once, in php.ini or .user.ini:
//
//   auto_prepend_file = /path/to/cantic-maze/standalone.php
//
// Set for a whole server, it leaves every WordPress there alone: for those the same folder is a plugin,
// which knows who works on the website and must not be shut out of it.
//
// It works from then on, by itself, and nothing leaves the website. The maze, and a private page
// where you see what was caught, come with your website's key. A copy of the plugin from your
// private page has it in it (site-key.php). Otherwise put it into CANTIC_SITE_KEY, or into a file
// config.php beside this one:
//
//   <?php return ['key' => 'cd_...'];
//
// That file takes the other settings as well: hunt ('watch' only watches, false leaves your own
// addresses alone), never (a list of addresses that are never touched), tripwires (a list of addresses that
// nobody has any business at: whoever asks for one is caught), isAttacker (a function of yours that says true
// for whoever your own code takes for an attacker), sessionCookies, proxies
// (how many servers of your own stand in front), folder (where it keeps what it has to remember: the
// system's folder for such things, or one beside this file, as long as you name no other), log (true
// writes everything that is sent into PHP's error log) and endpoint.

(static function (): void {
    if (PHP_SAPI === 'cli' || defined('CANTIC_MAZE') || !isset($_SERVER['REQUEST_METHOD'])) {
        return;
    }
    // Whether what is asked for is a WordPress's own. A website that lies in a folder of one is not.
    $script = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_FILENAME'] ?? ''));
    if (@is_file(dirname($script) . '/wp-load.php') || preg_match('~/wp-(?:admin|includes|content)/~', $script) === 1 || (basename($script) === 'index.php' && strpos((string) @file_get_contents($script, false, null, 0, 1000), 'wp-blog-header.php') !== false)) {
        return;
    }
    $parts = ['Rules', 'Signs', 'Reading', 'Sent', 'Visitors', 'Whose', 'Leaks', 'Held', 'Store', 'Scales', 'View', 'Inert', 'Beside', 'Given', 'Logins', 'Marks', 'Signed', 'Maze', 'Input', 'Later', 'Look', 'Outgoing', 'Site'];
    foreach ($parts as $part) {
        if (!is_file(__DIR__ . "/lib/$part.php")) {
            return; // Somebody is just copying the files here.
        }
    }
    define('CANTIC_MAZE', true);
    try {
        // Without a word: PHP would say on the page what is wrong with a file that was cut short.
        foreach ($parts as $part) {
            @require_once __DIR__ . "/lib/$part.php";
        }
        $said = static function (string $name): string {
            $value = getenv($name);
            $value = trim($value === false ? (string) ($_SERVER[$name] ?? '') : $value);
            // Some tools hand on the quotation marks that stand around a setting in a file.
            return trim((string) preg_replace('/^(["\'])(.*)\\1$/Ds', '$2', $value));
        };
        $listed = static function (string $text): array {
            // Each of them may stand in quotation marks as well.
            return array_values(array_filter(array_map(static function (string $entry): string {
                return trim($entry, " \t\r\n\"'");
            }, explode(',', $text))));
        };
        $settings = is_file(__DIR__ . '/config.php') ? (array) require __DIR__ . '/config.php' : [];
        if (is_file(__DIR__ . '/site-key.php') && $said('CANTIC_SITE_KEY') === '') {
            $settings += (array) require __DIR__ . '/site-key.php';
        }
        $hunt = strtolower($said('CANTIC_HUNT'));
        $words = array_fill_keys(['off', 'false', '0', 'no'], false) + array_fill_keys(['on', 'true', '1', 'yes', 'lock', 'locks', 'active', 'enable', 'enabled', 'block'], true) + ['watch' => 'watch', '' => null];
        $settings += [
            'key' => $said('CANTIC_SITE_KEY'), 'endpoint' => $said('CANTIC_ENDPOINT'), 'never' => $listed($said('CANTIC_NEVER')), 'sessionCookies' => $listed($said('CANTIC_SESSION_COOKIES')), 'scanners' => $listed($said('CANTIC_SCANNERS')), 'tripwires' => $listed($said('CANTIC_TRIPWIRES')),
            // Whoever says anything else had something in mind that this does not know: nobody is shut out on a guess, and the log says so.
            'hunt' => array_key_exists($hunt, $words) ? $words[$hunt] : 'watch', 'proxies' => (int) ($said('CANTIC_TRUST_PROXY') === 'true' ? 1 : $said('CANTIC_TRUST_PROXY')), 'log' => $said('CANTIC_LOG') === '1',
            'folder' => $said('CANTIC_FOLDER'),
        ];
        // The system's folder for such things may be shut to this website, or be everybody's on this server:
        // then a neighbour could have made ours first. The one beside this file is nobody else's. One copy of the plugin
        // may stand in front of several websites, with a key each: what one of them chose is nothing to the others.
        $connected = strncmp((string) $settings['key'], 'cd_', 3) === 0;
        $name = 'cantic-maze-' . substr(hash('sha256', __DIR__ . ($connected ? "\n" . $settings['key'] : '')), 0, 24);
        $store = null;
        foreach ($settings['folder'] !== '' ? [$settings['folder']] : [sys_get_temp_dir() . "/$name", __DIR__ . "/$name"] as $folder) {
            $there = new \Cantic\Maze\Files($folder);
            if ($there->ready() && ($folder === $settings['folder'] || $there->isOurs())) {
                $store = $there;
                break;
            }
        }
        if ($store === null) {
            return;
        }
        if (!array_key_exists($hunt, $words) && $store->get('toldHunt') === null) {
            $store->put('toldHunt', ['at' => time()], 86400);
            error_log('Cantic Maze only watches, and shuts out nobody: CANTIC_HUNT is set to "' . substr((string) preg_replace('/[^\x20-\x7e]/', '?', $hunt), 0, 40) . '", which it does not know. Set it to on, watch or off.');
        }
        if (!$connected) {
            // A key of the website's own: what it does without the maze service needs one as well.
            $own = $store->get('own') ?? [];
            if (!isset($own['key'])) {
                $own = $store->change('own', static function (array $kept): array {
                    return $kept + ['key' => 'own_' . bin2hex(random_bytes(24))];
                }, 3650 * 86400);
            }
            $settings['key'] = $own['key'];
        }
        $settings['connected'] = $connected;
        $settings['kind'] = 'php';
        // Over the network without any library: with cURL where there is one.
        $settings['send'] = static function (string $method, string $address, array $headers, ?string $body, int $seconds, bool $wait): ?array {
            $lines = [];
            foreach ($headers as $name => $value) {
                $lines[] = "$name: $value";
            }
            if (function_exists('curl_exec')) {
                $call = curl_init($address);
                curl_setopt_array($call, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $lines, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $seconds, CURLOPT_CONNECTTIMEOUT => min(3, $seconds), CURLOPT_FOLLOWLOCATION => false, CURLOPT_USERAGENT => 'CanticMaze-PHP/' . \Cantic\Maze\Maze::VERSION] + ($body === null ? [] : [CURLOPT_POSTFIELDS => $body]));
                $said = curl_exec($call);
                $status = (int) curl_getinfo($call, CURLINFO_RESPONSE_CODE);
                return is_string($said) && $status > 0 ? ['status' => $status, 'body' => $said] : null;
            }
            $open = @fopen($address, 'r', false, stream_context_create(['http' => ['method' => $method, 'header' => $lines, 'content' => (string) $body, 'timeout' => $seconds, 'ignore_errors' => true, 'follow_location' => 0]]));
            if ($open === false) {
                return null;
            }
            $status = preg_match('~^HTTP/\S+ (\d{3})~', (string) (stream_get_meta_data($open)['wrapper_data'][0] ?? ''), $is) === 1 ? (int) $is[1] : 0;
            $said = stream_get_contents($open);
            fclose($open);
            return is_string($said) && $status > 0 ? ['status' => $status, 'body' => $said] : null;
        };
        $settings['log'] = $settings['log'] ? 'error_log' : null;
        (new \Cantic\Maze\Site(new \Cantic\Maze\Maze($store, $settings), \Cantic\Maze\Request::now()))->begin();
    } catch (\Throwable $error) {
        // Whatever goes wrong here, the website must keep working.
    }
})();
