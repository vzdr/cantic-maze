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
    $parts = ['Rules', 'Signs', 'Reading', 'Sent', 'Visitors', 'Whose', 'Leaks', 'Held', 'Store', 'Scales', 'View', 'Inert', 'Beside', 'Given', 'Logins', 'Hands', 'Tokens', 'House', 'Marks', 'Signed', 'Carriers', 'Count', 'Maze', 'Handover', 'Input', 'Later', 'Look', 'Outgoing', 'Site', 'Staff', 'Settings', 'Log', 'Because', 'Street'];
    foreach ($parts as $part) {
        if (!is_file(__DIR__ . "/lib/$part.php")) {
            return; // Somebody is just copying the files here.
        }
    }
    define('CANTIC_MAZE', true);
    $store = null;
    try {
        // Without a word: PHP would say on the page what is wrong with a file that was cut short. And nothing in here is required: PHP stops the whole page over
        // a file that is gone in this very moment, or shut. Without one of them the plugin does nothing, and the website goes on.
        foreach ($parts as $part) {
            @include_once __DIR__ . "/lib/$part.php";
        }
        $said = [\Cantic\Maze\Settings::class, 'said'];
        if (\Cantic\Maze\Settings::isOff($said('CANTIC_SITE_KEY'))) {
            return; // One word where the website runs switches all of it off, whatever stands in its files: none of them is read then.
        }
        // Composer makes the plugin's folder anew with each install. What a website says to it there stands in a file of the website's own.
        $file = defined('CANTIC_MAZE_CONFIG') ? CANTIC_MAZE_CONFIG : __DIR__ . '/config.php';
        [$settings, $wrong] = \Cantic\Maze\Settings::of($file, __DIR__ . '/site-key.php', $said, \Cantic\Maze\Files::outsideWordPress(__DIR__, ''));
        if (\Cantic\Maze\Settings::isOff($settings['key'])) {
            return;
        }
        $request = \Cantic\Maze\Request::now();
        // The installer leaves only the website's number in its code, or a word that nobody is signed up. The key comes by itself once the website is live.
        $number = \Cantic\Maze\Handover::isNumber($settings['key']) ? $settings['key'] : '';
        $isInCode = strncmp($settings['key'], 'cs_', 3) === 0 || $settings['key'] === 'alone' || (defined('CANTIC_MAZE_CONFIG') && $settings['key'] === '');
        if ($isInCode && $said('CANTIC_SITE_KEY') === '' && \Cantic\Maze\Handover::isAtHome($request)) {
            return; // On somebody's own computer it does nothing, unless they set it there.
        }
        // The system's folder for such things may be shut to this website, or be everybody's on this server:
        // then a neighbour could have made ours first. The one beside this file is nobody else's.
        $connected = strncmp($settings['key'], 'cd_', 3) === 0;
        foreach ($settings['folder'] !== '' ? [$settings['folder']] : \Cantic\Maze\Files::outsideWordPress(__DIR__, $settings['key']) as $folder) {
            $there = new \Cantic\Maze\Files($folder);
            if ($there->ready() && ($folder === $settings['folder'] || $there->isOurs())) {
                $store = $there;
                break;
            }
        }
        if ($store === null) {
            $number === '' || \Cantic\Maze\Handover::saysItHasNoFolder($request, $number);
            // Nor can it remember that it has said so.
            \Cantic\Maze\Log::mayBeSaid(false) && \Cantic\Maze\Log::along("Cantic Maze does nothing here: PHP can't write into any folder, and it needs one to remember whom it caught. Make one that PHP can write to, and name it in $file: 'folder' => '/path/to/it'");
            return;
        }
        $log = new \Cantic\Maze\Log($store);
        $log->begins();
        $wrong === '' || $log->once('told-file', "Cantic Maze only watches, and shuts out nobody: $wrong");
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
        [$settings['log'], $settings['warn']] = [$settings['log'] ? [$log, 'write'] : null, [$log, 'write']];
        if ($number !== '') {
            $handover = new \Cantic\Maze\Handover($store, $number, $settings['endpoint'], $settings['send'], $log, $settings['log']);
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
            // There is no private page then that says whom it locked out. What it knows of them is in that one folder. And nobody finds out from outside what stands in front.
            $settings['because'] = new \Cantic\Maze\Because($store, 'time', [$log, 'write'], "delete the folder $folder", $file, $settings['proxies']);
            $settings['street'] = $settings['proxies'] > 0 ? null : new \Cantic\Maze\Street($store, 'time', $settings['proxies'] === 0);
        }
        $settings['connected'] = $connected;
        // What is to be done about a newer version depends on how it got here, so its owner's page has to know.
        $settings['kind'] = defined('CANTIC_MAZE_CONFIG') ? 'php composer' : 'php';
        $staff = new \Cantic\Maze\Staff($settings['key']);
        $maze = new \Cantic\Maze\Maze($store, $settings + $staff->settings());
        $staff->know($maze, $request);
        (new \Cantic\Maze\Site($maze, $request))->begin();
    } catch (\Throwable $error) {
        // Whatever goes wrong here, the website must keep working. Its owner should hear of it all the same, and the log should not fill with that.
        $line = 'Cantic Maze does nothing for now, and your website goes on without it: ' . substr($error->getMessage(), 0, 200) . ' (' . basename($error->getFile()) . ', line ' . $error->getLine() . ')';
        try {
            if ($store === null) {
                throw $error;
            }
            (new \Cantic\Maze\Log($store))->once('told-wrong', $line);
        } catch (\Throwable $again) {
            // It cannot remember then that it has said so.
            mt_rand(1, 1000) === 1 && function_exists('error_log') && error_log($line);
        }
    }
})();
