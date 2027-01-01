<?php
// What standalone.php does on a PHP that can read it. Load that file and not this one: it looks first which PHP the
// website has.

(static function (): void {
    // A worker of FrankenPHP's runs a website's first file once, at its own start, and never again for a visitor: there is nobody to guard it from then.
    if (PHP_SAPI === 'cli' || defined('CANTIC_MAZE') || !isset($_SERVER['REQUEST_METHOD']) || !empty($_SERVER['FRANKENPHP_WORKER'])) {
        return;
    }
    // Whether what is asked for is a WordPress's own. A website that lies in a folder of one is not.
    $script = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_FILENAME'] ?? ''));
    if (@is_file(dirname($script) . '/wp-load.php') || preg_match('~/wp-(?:admin|includes|content)/~', $script) === 1 || (basename($script) === 'index.php' && strpos((string) @file_get_contents($script, false, null, 0, 1000), 'wp-blog-header.php') !== false)) {
        return;
    }
    $parts = ['Rules', 'Signs', 'Reading', 'Sent', 'Visitors', 'Whose', 'Leaks', 'Held', 'Store', 'Scales', 'View', 'Inert', 'Beside', 'Given', 'Logins', 'Hands', 'Tokens', 'House', 'Marks', 'Signed', 'Count', 'Maze', 'Handover', 'Input', 'Later', 'Look', 'Outgoing', 'Site', 'Staff'];
    foreach ($parts as $part) {
        if (!is_file(__DIR__ . "/lib/$part.php")) {
            return; // Somebody is just copying the files here.
        }
    }
    define('CANTIC_MAZE', true);
    try {
        // Without a word: PHP would say on the page what is wrong with a file that was cut short. And nothing in here is required: PHP stops the whole page over
        // a file that is gone in this very moment, or shut. Without one of them the plugin does nothing, and the website goes on.
        foreach ($parts as $part) {
            @include_once __DIR__ . "/lib/$part.php";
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
        if (in_array(strtolower($said('CANTIC_SITE_KEY')), ['off', 'false', '0', 'no'], true)) {
            return; // One word in the key's place switches all of it off.
        }
        $settings = is_file(__DIR__ . '/config.php') ? (array) @include __DIR__ . '/config.php' : [];
        if (is_file(__DIR__ . '/site-key.php') && $said('CANTIC_SITE_KEY') === '') {
            $settings += (array) @include __DIR__ . '/site-key.php';
        }
        // Somebody may write a word into that file, as into a setting, and a list as one text. It counts there as it does in a setting: "off" means off.
        foreach (['never', 'sessionCookies', 'scanners', 'tripwires'] as $name) {
            if (array_key_exists($name, $settings) && !is_array($settings[$name])) {
                $settings[$name] = $listed((string) $settings[$name]);
            }
        }
        $setIn = isset($settings['hunt']) ? "'hunt' in config.php" : 'CANTIC_HUNT';
        $hunt = $settings['hunt'] ?? $said('CANTIC_HUNT');
        $hunt = is_bool($hunt) ? ($hunt ? 'on' : 'off') : (is_scalar($hunt) ? strtolower(trim((string) $hunt)) : gettype($hunt));
        $servers = $settings['proxies'] ?? $said('CANTIC_TRUST_PROXY');
        $words = array_fill_keys(['off', 'false', '0', 'no'], false) + array_fill_keys(['on', 'true', '1', 'yes', 'lock', 'locks', 'active', 'enable', 'enabled', 'block'], true) + ['watch' => 'watch', '' => null];
        $settings = [
            // Whoever says anything else had something in mind that this does not know: nobody is shut out on a guess, and the log says so.
            'hunt' => array_key_exists($hunt, $words) ? $words[$hunt] : 'watch', 'proxies' => (int) ($servers === 'true' ? 1 : $servers),
        ] + $settings + [
            'key' => $said('CANTIC_SITE_KEY'), 'endpoint' => $said('CANTIC_ENDPOINT'), 'never' => $listed($said('CANTIC_NEVER')), 'sessionCookies' => $listed($said('CANTIC_SESSION_COOKIES')), 'scanners' => $listed($said('CANTIC_SCANNERS')), 'tripwires' => $listed($said('CANTIC_TRIPWIRES')),
            'log' => $said('CANTIC_LOG') === '1', 'folder' => $said('CANTIC_FOLDER'),
        ];
        $request = \Cantic\Maze\Request::now();
        // The installer leaves only the website's number in its code, or a word that nobody is signed up. The key comes by itself once the website is live.
        $number = \Cantic\Maze\Handover::isNumber((string) $settings['key']) ? $settings['key'] : '';
        if (strncmp((string) $settings['key'], 'cs_', 3) === 0 && $said('CANTIC_SITE_KEY') === '' && \Cantic\Maze\Handover::isAtHome($request)) {
            return; // On somebody's own computer it does nothing, unless they set it there.
        }
        // The system's folder for such things may be shut to this website, or be everybody's on this server:
        // then a neighbour could have made ours first. The one beside this file is nobody else's.
        $connected = strncmp((string) $settings['key'], 'cd_', 3) === 0;
        $store = null;
        foreach ($settings['folder'] !== '' ? [$settings['folder']] : \Cantic\Maze\Files::outsideWordPress(__DIR__, (string) $settings['key']) as $folder) {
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
            error_log('Cantic Maze only watches, and shuts out nobody: ' . $setIn . ' is set to "' . substr((string) preg_replace('/[^\x20-\x7e]/', '?', $hunt), 0, 40) . '", which it does not know. Set it to on, watch or off.');
        }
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
        // What the website is asked itself needs cURL, with settings of its own for each request (Beside.php).
        $settings['line'] = !function_exists('curl_exec') ? null : static function (array $how): void {
            $line = curl_init();
            if (curl_setopt_array($line, $how)) {
                curl_exec($line);
            }
        };
        $settings['log'] = $settings['log'] ? 'error_log' : null;
        if ($number !== '') {
            $handover = new \Cantic\Maze\Handover($store, $number, (string) $settings['endpoint'], $settings['send'], $settings['log']);
            $connected = $handover->key() !== '';
            if ($connected) {
                $settings['key'] = $handover->key();
            } else {
                $handover->answer($request);
                $settings['ring'] = $handover->isDue() ? [$handover, 'ring'] : null;
            }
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
        $staff = new \Cantic\Maze\Staff($settings['key']);
        $maze = new \Cantic\Maze\Maze($store, $settings + $staff->settings());
        $staff->know($maze, $request);
        (new \Cantic\Maze\Site($maze, $request))->begin();
    } catch (\Throwable $error) {
        // Whatever goes wrong here, the website must keep working.
    }
})();
