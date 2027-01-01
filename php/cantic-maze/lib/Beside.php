<?php
// Asking the website itself something, beside the request it is answering.
//
// PHP keeps copies of its own of what came with a request, and no code can change them: filter_input()
// reads the fields and the address as they were sent, getallheaders() and getenv() every header. So a
// request of a held visitor's that has anything in it which a stranger's has not is one the website
// never sees. The plugin sends it another one, over the network, that is a stranger's to the letter,
// and what the website says to that is said to the visitor.
//
// That other request comes with a name, drawn by lot for this one question and worth nothing after it.
// By that the plugin knows it for its own. It finds here what goes with it, and leaves word of what PHP
// has said in its headers: the web server adds more to them, and will do so a second time.

namespace Cantic\Maze;

// phpcs:disable WordPress.Security.ValidatedSanitizedInput, WordPress.Security.NonceVerification -- what came with a request is looked at here letter by letter, as it came, for
// tricks in it. Put right first, there would be nothing left to see. None of it is printed, stored or acted upon as somebody's wish.

final class Beside
{
    /** So many requests at most wait for another one at the same time. Many a small website has five processes for everybody. */
    private const AT_ONCE = 3;
    /** How long a question stands, in seconds, and how long one counts that nobody has seen to its end. */
    private const STANDS = 60;
    /** How long the website is left alone that did not hear a question, in seconds: at first, and at most. */
    private const PAUSE = 60;
    private const LONGEST_PAUSE = 21600;
    private const WEEK = 604800;
    /** How long somebody has to take a question up, in seconds. Where every process of this server is busy, or there is but one, nobody ever does. */
    private const TAKEN_UP_IN = 3.0;
    /** So much of an answer is waited for before any of it is said. */
    private const PIECE = 1048576;
    /** What becomes of a question: it is answered, nobody has the time, nobody is there, or something else answers than this website's plugin. */
    private const HEARD = 0;
    private const BUSY = 1;
    private const NOBODY = 2;
    private const SOMETHING_ELSE = 3;

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;
    /** @var (callable(array): void)|null */
    private $line;

    /** @param (callable(array): void)|null $line sends one request by cURL, with these settings of cURL's. Without it the website is never asked. */
    public function __construct(Store $store, callable $now, ?callable $line = null)
    {
        [$this->store, $this->now, $this->line] = [$store, $now, $line];
    }

    // ---- how often

    /** Whether the website hears what it is asked, as far as is known. Some hosts do not let a website open itself. */
    public function hears(): bool
    {
        return ($this->store->get('deaf')['until'] ?? 0) <= ($this->now)();
    }

    /** Remembers whether it did. The more often it did not, the longer it is left alone. */
    private function hasHeard(bool $has): bool
    {
        $times = $this->store->get('deaf')['times'] ?? null;
        if (!$has) {
            $this->store->put('deaf', ['times' => (int) $times + 1, 'until' => ($this->now)() + min(self::LONGEST_PAUSE, self::PAUSE * 4 ** min(5, (int) $times))], 2 * self::LONGEST_PAUSE);
        } elseif ($times !== null) {
            $this->store->forget('deaf');
        }
        return $has;
    }

    /** Takes one of the places there are for requests that wait for another one, or says that none is left. */
    public function takePlace(string $name): bool
    {
        $now = ($this->now)();
        return isset($this->store->change('beside', static function (array $taken) use ($name, $now) {
            $taken = array_filter($taken, static function ($since) use ($now) {
                return $since > $now - self::STANDS;
            });
            return count($taken) < self::AT_ONCE ? $taken + [$name => $now] : $taken;
        }, self::STANDS)[$name]);
    }

    public function leavePlace(string $name): void
    {
        $this->store->change('beside', static function (array $taken) use ($name) {
            unset($taken[$name]);
            return $taken;
        }, self::STANDS);
    }

    // ---- the request that asks

    /**
     * The ways there are to the very server this request came to: the scheme and the port of each, the likeliest first.
     *
     * @return array<int, array{0: string, 1: string}>
     */
    private static function ways(): array
    {
        $port = (string) ($_SERVER['SERVER_PORT'] ?? '');
        $isEncrypted = !empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off';
        if (PHP_SAPI === 'cli-server') {
            // PHP's own small server answers one request at a time, and would wait for itself, unless it was told to do more.
            return (int) getenv('PHP_CLI_SERVER_WORKERS') > 1 ? [['http', $port]] : [];
        }
        // Which port a request came to, nginx knows. Others say what stands in the name that the visitor wrote:
        // whoever is held must not have the plugin knock at any other door of this machine.
        $isKnown = stripos((string) ($_SERVER['SERVER_SOFTWARE'] ?? ''), 'nginx') !== false && preg_match('/^\d{1,5}$/D', $port) === 1;
        // Often it is something in front that speaks https with the visitors, and the server only says that it does.
        return array_merge($isEncrypted ? [['https', $isKnown ? $port : '443']] : [], [['http', $isKnown ? $port : '80']]);
    }

    /**
     * Asks the website something, whatever name this request came by. begin is given what it says first, and say
     * every piece of its text after that, and says whether to go on. It returns whether there was an answer.
     *
     * @param array{method: string, target: string, host: string, headers: array<string, string>, sent?: string, how?: array<string, mixed>, seconds: int} $question
     *     headers are by name in small letters, and how is what else the request has to know that comes with it
     * @param callable(array{status: int, reason: string, headers: array<int, array{0: string, 1: string}>, isInPieces: bool, hasText: bool}): void $begin
     * @param callable(string): bool $say
     */
    public function ask(array $question, callable $begin, callable $say): bool
    {
        $server = (string) ($_SERVER['SERVER_ADDR'] ?? (PHP_SAPI === 'cli-server' ? $_SERVER['SERVER_NAME'] ?? '' : ''));
        $ways = self::ways();
        if ($ways === [] || $question['host'] === '' || Visitors::bytes($server) === '' || $this->line === null || !defined('CURLOPT_REQUEST_TARGET')) {
            return false;
        }
        // It is compressed for this visitor as for anybody, in the one way that can be opened here.
        $takesSqueezed = Held::takesSqueezed($question['headers']['accept-encoding'] ?? '') && function_exists('inflate_init');
        $question['headers'] = ($takesSqueezed ? ['accept-encoding' => 'gzip'] : []) + array_diff_key($question['headers'], ['accept-encoding' => true]);
        $known = $this->store->get('way');
        usort($ways, static function (array $one, array $other) use ($known): int {
            return ($other === $known) - ($one === $known);
        });
        $nothing = static function (): bool {
            return true;
        };
        foreach ($ways as $way) {
            $came = $this->askBy($way, $server, $way === $known, $question, $begin, $say);
            if ($came === self::SOMETHING_ELSE) {
                // It may be what keeps this website's pages. An address that nobody has asked for before it cannot know. The plugin says no more to that than that it is here.
                $only = ['method' => 'GET', 'target' => $question['target'] . (strpos($question['target'], '?') === false ? '?' : '&') . '_=' . random_int(1000000, 9999999), 'how' => ['only' => true], 'seconds' => 3] + $question;
                $came = $this->askBy($way, $server, false, $only, $nothing, $nothing) === self::HEARD ? $this->askBy($way, $server, true, $question, $begin, $say) : $came;
            }
            if ($came === self::HEARD || $came === self::BUSY) {
                return $this->hasHeard($came === self::HEARD);
            }
        }
        return $this->hasHeard(false);
    }

    /**
     * Asks by one of the ways there are. An answer counts where this website's plugin has taken the question up,
     * or has done so before by this way: what else may listen there is not this website.
     */
    private function askBy(array $way, string $server, bool $isKnown, array $question, callable $begin, callable $say): int
    {
        $name = bin2hex(random_bytes(16));
        $this->store->put("q-$name", ['asked' => ['at' => self::place(), 'from' => array_intersect_key($_SERVER, ['REMOTE_ADDR' => true, 'REMOTE_PORT' => true]), 'headers' => $question['headers'], 'how' => $question['how'] ?? []]], self::STANDS);
        // What has been heard enough is ended by the function that cURL asks how it goes. Any other way it takes for a mistake, and WordPress would ask once more.
        [$head, $waiting, $opens, $hasBegun, $came, $since, $isEnough] = [null, '', null, false, self::NOBODY, microtime(true), false];
        $tell = function (bool $isAll) use (&$head, &$waiting, &$opens, &$hasBegun, $name, $begin, $say): bool {
            if (!$hasBegun && ($isAll || strlen($waiting) >= self::PIECE)) {
                $hasBegun = true;
                [$first, $opens] = self::asPhpSaidIt($head, $this->standing($name)['said'] ?? null);
                $begin($first);
            }
            if (!$hasBegun) {
                return true;
            }
            [$piece, $waiting] = [$opens === null ? $waiting : (string) @inflate_add($opens, $waiting, ZLIB_SYNC_FLUSH), ''];
            return $piece === '' || $say($piece);
        };
        // The name is there for the certificate. One that is written in an odd way could be read as another server's. And whatever it is, this server is the only one that is asked.
        $here = strpos($server, ':') === false ? $server : "[$server]";
        $host = (string) preg_replace('/:\d+$/D', '', $question['host']);
        $host = preg_match('/^(?:[a-z0-9._-]+|\[[0-9a-f:.]+\])$/Di', $host) === 1 ? $host : $here;
        // What cURL or WordPress would say by themselves is left out: it is a stranger's request to the letter.
        $headers = ['x-decoy-inner' => $name] + $question['headers'] + ['accept' => '', 'accept-encoding' => '', 'user-agent' => '', 'referer' => '', 'expect' => ''];
        ($this->line)([
            CURLOPT_CONNECT_TO => ["::$here:$way[1]"], CURLOPT_URL => "$way[0]://$host:$way[1]/", CURLOPT_PROXY => '',
            // The address goes out letter by letter as it is: cURL would write some of them in another way.
            CURLOPT_CUSTOMREQUEST => $question['method'], CURLOPT_REQUEST_TARGET => $question['target'], CURLOPT_NOBODY => $question['method'] === 'HEAD', CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,
            CURLOPT_FOLLOWLOCATION => false, CURLOPT_SSL_VERIFYPEER => false, CURLOPT_SSL_VERIFYHOST => 0,
            CURLOPT_CONNECTTIMEOUT => 1, CURLOPT_TIMEOUT => $question['seconds'], CURLOPT_LOW_SPEED_LIMIT => 1, CURLOPT_LOW_SPEED_TIME => 30, CURLOPT_NOPROGRESS => false,
            // It is opened here, where it is to be opened (standing).
            CURLOPT_HTTP_CONTENT_DECODING => false, CURLOPT_BUFFERSIZE => 16384,
            CURLOPT_HTTPHEADER => array_merge(["Host: $question[host]"], array_map(static function (string $name, string $value): string {
                return ucwords($name, '-') . ($value === '' ? ':' : ": $value");
            }, array_keys(array_diff_key($headers, ['host' => true])), array_diff_key($headers, ['host' => true]))),
            CURLOPT_HEADERFUNCTION => function ($line, string $said) use (&$head, &$came, &$isEnough, $name, $way, $isKnown): int {
                if (preg_match('~^HTTP/\S+ (\d{3}) ?([^\r\n]*)~', $said, $is) === 1) {
                    $head = ['status' => (int) $is[1], 'reason' => trim($is[2]), 'headers' => []];
                } elseif (strpos($said, ':') !== false) {
                    $head['headers'][] = self::split($said);
                } elseif ($head['status'] >= 200) {
                    // That was all of it.
                    $isTakenUp = $this->isTakenUp($name);
                    $came = $isKnown || $isTakenUp ? self::HEARD : self::SOMETHING_ELSE;
                    if ($came === self::HEARD && $isTakenUp && $this->store->get('way') !== $way) {
                        $this->store->put('way', $way, self::WEEK);
                    }
                    // What never ends is not waited for, and nothing of it goes out.
                    $isEnough = $came === self::SOMETHING_ELSE || Leaks::isStream(self::lastOf($head['headers'], 'content-type'));
                }
                return strlen($said);
            },
            CURLOPT_WRITEFUNCTION => static function ($line, string $piece) use (&$waiting, &$isEnough, $tell): int {
                if (!$isEnough) {
                    $waiting .= $piece;
                    $isEnough = !$tell(false);
                }
                return strlen($piece);
            },
            CURLOPT_PROGRESSFUNCTION => function () use (&$head, &$came, &$since, &$isEnough, $name): int {
                if ($head === null && $since !== null && microtime(true) - $since > self::TAKEN_UP_IN) {
                    [$since, $came] = [null, $this->isTakenUp($name) ? $came : self::BUSY];
                }
                return $isEnough || $came === self::BUSY ? 1 : 0;
            },
        ] + ($question['method'] === 'POST' ? [CURLOPT_POSTFIELDS => $question['sent'] ?? ''] : []));
        $came === self::HEARD && $tell(true);
        $this->store->forget("q-$name");
        return $came;
    }

    /** How a question stands now, whatever this request has read of it before. */
    private function standing(string $name): array
    {
        return $this->store->change("q-$name", static function (array $kept) {
            return $kept;
        }, self::STANDS);
    }

    private function isTakenUp(string $name): bool
    {
        return !isset($this->standing($name)['asked']);
    }

    /** What a header says in a list of them. The last one counts. */
    public static function lastOf(array $headers, string $name): string
    {
        $said = '';
        foreach ($headers as [$called, $value]) {
            $said = strtolower($called) === $name ? $value : $said;
        }
        return $said;
    }

    /** @return array{0: string, 1: string} The name and the value of a header. */
    public static function split(string $line): array
    {
        return array_map('trim', explode(':', $line, 2) + [1 => '']);
    }

    /**
     * What the website has said first, without what the web server adds to that: it does so here once more. What
     * PHP has said is known, unless something else has answered, such as whatever keeps this website's
     * pages. Then it is what any answer says of itself.
     *
     * @param array{status: int, reason: string, headers: array<int, array{0: string, 1: string}>} $head what came
     * @param array{status: int, headers: string}|null $said what PHP has said of it
     * @return array{0: array{status: int, reason: string, headers: array<int, array{0: string, 1: string}>, isInPieces: bool, hasText: bool}, 1: resource|\InflateContext|null} and what opens the text, where it is compressed here once more
     */
    private static function asPhpSaidIt(array $head, ?array $said): array
    {
        $status = $said['status'] ?? $head['status'];
        $its = $said !== null ? array_map([self::class, 'split'], array_filter(explode("\n", (string) base64_decode($said['headers'], true)), 'strlen')) : array_values(array_filter($head['headers'], static function ($header) {
            return strcasecmp($header[0], 'content-length') !== 0 && (preg_match(View::OF_THIS_ONE, $header[0]) === 1 || in_array(strtolower($header[0]), ['set-cookie', 'vary', 'pragma', 'x-powered-by'], true));
        }));
        if (PHP_SAPI === 'apache2handler') {
            // Apache puts what is said anew in the place of what was said before, and PHP puts it last.
            $places = [];
            foreach ($head['headers'] as $at => [$name]) {
                $places[strtolower($name)][] = $at;
            }
            $order = [];
            foreach ($its as $at => [$name]) {
                $order[$at] = array_shift($places[strtolower($name)]) ?? count($head['headers']) + $at;
            }
            asort($order);
            $its = array_map(static function (int $at) use ($its): array {
                return $its[$at];
            }, array_keys($order));
        }
        // What the web server says of a text it says only where there is one, also to somebody who asks for the headers alone.
        $hasText = array_filter(['content-length', 'content-encoding', 'vary'], static function (string $name) use ($head, $its): bool {
            return !in_array(self::lastOf($head['headers'], $name), ['', '0', self::lastOf($its, $name)], true);
        }) !== [];
        $how = strtolower(self::lastOf($head['headers'], 'content-encoding'));
        $opens = null;
        // On some hosts it is PHP that compresses all that is said, and says so last.
        $byPhp = !in_array((string) ini_get('zlib.output_compression'), ['', '0'], true);
        if ($how !== '' && ($byPhp || self::lastOf($its, 'content-encoding') === '')) {
            $kinds = ['gzip' => ZLIB_ENCODING_GZIP, 'x-gzip' => ZLIB_ENCODING_GZIP, 'deflate' => ZLIB_ENCODING_DEFLATE];
            $opens = isset($kinds[$how]) && function_exists('inflate_init') ? (inflate_init($kinds[$how]) ?: null) : null;
            foreach ($opens === null ? [] : ['content-encoding', 'vary'] as $name) {
                $said = array_keys(array_map('strtolower', array_column($its, 0)), $name, true);
                if ($byPhp && $said !== []) {
                    array_splice($its, (int) end($said), 1);
                }
            }
            // What nobody here can open is said to be what it is. Look.php keeps that in.
            $its = $opens === null && self::lastOf($its, 'content-encoding') === '' ? array_merge($its, [['Content-Encoding', $how]]) : $its;
        }
        $isInPieces = strcasecmp(self::lastOf($head['headers'], 'transfer-encoding'), 'chunked') === 0;
        return [['status' => $status, 'headers' => $its, 'isInPieces' => $isInPieces, 'hasText' => $hasText] + $head, $opens];
    }

    // ---- the request that is the question

    /** Where this website lies on this server. Another one may have the same plugin. */
    private static function place(): string
    {
        return (string) ($_SERVER['DOCUMENT_ROOT'] ?? '');
    }

    /**
     * What goes with the question of this name, if it is one of this website's. It is told once.
     *
     * @return array{at: string, from: array<string, string>, headers: array<string, string>, how: array<string, mixed>}|null
     */
    public function takeUp(string $name): ?array
    {
        if (preg_match('/^[0-9a-f]{32}$/D', $name) !== 1 || ($this->store->get("q-$name")['asked']['at'] ?? null) !== self::place()) {
            return null;
        }
        $asked = null;
        $this->store->change("q-$name", static function (array $kept) use (&$asked) {
            $asked = $kept['asked'] ?? null;
            unset($kept['asked']);
            return $kept;
        }, self::STANDS);
        return $asked;
    }

    /**
     * Leaves word of what PHP says in its headers.
     *
     * @param string[] $headers
     */
    public function tell(string $name, int $status, array $headers): void
    {
        // As it is, whatever letters are in it.
        $this->store->put("q-$name", ['said' => ['status' => $status, 'headers' => base64_encode(implode("\n", $headers))]], self::STANDS);
    }
}
