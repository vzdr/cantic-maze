<?php
// What a held visitor is shown: the website, as any stranger sees it. The same as view.ts of the
// JavaScript plugin, as far as it is about what the website said and not about how it is asked.
//
// Here is what has to be known of the website for that, from one request to the next: what its own
// pages link to, how it says no, what it says where there is nothing, and what it answers a wrong
// sign-in with. All of it was said to somebody who is held, or asked by the plugin itself: nobody
// else's answers are ever looked at.

namespace Cantic\Decoy;

final class View
{
    /** What becomes of an answer: it goes out, it does not, only its status and its headers do, or it is somebody's business. */
    public const FINE = 'fine';
    public const AWAY = 'away';
    public const BARE = 'bare';
    public const PEOPLES = 'peoples';

    /** What an answer says of itself alone. Everything else a website says with every answer: who made it, and what a browser may do with it. */
    public const OF_THIS_ONE = '/^(?:content-(?!security-policy|encoding).*|(?:.+-)?cache-control|cache-tag|edge-cache-tag|cf-edge-cache|surrogate-.*|etag|last-modified|expires|age|location|allow|accept-ranges|link|retry-after|www-authenticate|x-accel-.*|x-sendfile|x-litespeed-.*|x-lighttpd-.*|x-cache-enabled)$/iD';
    /** What only says how an answer travelled, or whose it is. How long it is, is said anew each time (Look::sayLength). */
    private const NOT_REMEMBERED = ['set-cookie', 'date', 'server', 'connection', 'keep-alive', 'transfer-encoding', 'content-encoding', 'x-accel-expires'];
    private const WEEK = 604800;
    private const DAY = 86400;
    private const HOUR = 3600;
    private const MOST_LINKED = 3000;
    /** How long an answer may be that is remembered. */
    private const LONGEST = 200000;
    /** How many wrong sign-ins reach the website within an hour: of one held visitor's at one address, of that visitor's in all, and of all of them. After that the same answer is given again. */
    private const WRONG_SIGN_INS_HERE = 3;
    private const WRONG_SIGN_INS = 10;
    private const WRONG_SIGN_INS_OF_ALL = 30;
    /** How many questions of the plugin's own the website is asked in one minute, on account of all who are held. */
    private const ASKS_A_MINUTE = 20;

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;

    public function __construct(Store $store, callable $now)
    {
        [$this->store, $this->now] = [$store, $now];
    }

    // ---- what goes out

    /**
     * Looks through what the website answers a held visitor. text is all of it, or its beginning where whole
     * is not set, and null where it cannot be read. unread is whether something else hands out what nobody
     * has read: a file that the web server is told to send.
     */
    public function judge(string $path, string $type, int $status, ?string $text, bool $whole, bool $unread, string $host, bool $api): string
    {
        $found = $status < 300;
        // A file that the website's own pages lead to is there for everybody. And where there is none, its name gives nothing away.
        $isPublic = $status >= 400 || isset($this->links()[$path]);
        if ($text === null || $unread || Leaks::isStream($type)) {
            return $found || $text === null ? self::AWAY : self::FINE;
        }
        // What does not say what it is could be anything.
        if ($type !== '' && !Leaks::isText($type)) {
            return $found && Leaks::givesAway($path, $type, '', $host, $isPublic) ? self::AWAY : self::FINE;
        }
        // Somebody who is turned away is told so in a few words, or on a page: in there the website may show its inside too.
        if ($text !== '' && (!$this->mayGoOut($path, $status < 400 ? $type : 'text/html', $text, $host, $isPublic) || (!$whole && !Leaks::isPage($type)))) {
            // Where somebody is sent on to is no secret. What came along with that goes nowhere.
            if ($status >= 300 && $status < 400) {
                return self::BARE;
            }
            // Whoever is not held is told to sign in first where people's details are kept from them, and so is this one.
            return $found && $api && Leaks::lootIn($path, $type, $text, $host, '', false) === 'people' ? self::PEOPLES : self::AWAY;
        }
        return $found && !$isPublic && Leaks::isPeoples($path, $api, Signs::shapeOf($path)[1], $type, $text) ? self::PEOPLES : self::FINE;
    }

    /** Whether a piece of what the website says may go out: all of it is read. */
    public function mayGoOut(string $path, string $type, string $text, string $host, bool $isPublic = false): bool
    {
        // Each stretch begins a little before the last one ends: what is looked for may lie across.
        $along = 1024;
        for ($at = 0; $at === 0 || $at + $along < strlen($text); $at += Leaks::LOOKED_THROUGH - $along) {
            if (Leaks::givesAway($path, $type, substr($text, $at, Leaks::LOOKED_THROUGH), $host, $isPublic)) {
                return false;
            }
        }
        return true;
    }

    // ---- what the website gives a stranger

    /**
     * The cookies the website gave a held visitor as a stranger, by name. Most websites in PHP keep in one of
     * them what belongs to a visit: also the proof that a form is their own. What the visitor itself shows may
     * be a sign-in, so that never gets to the website. In its place goes the one it was given since it is held:
     * nobody ever signed in with that.
     *
     * @return array<string, string>
     */
    public function jar(string $visitor): array
    {
        return $visitor === '' ? [] : ($this->store->get("j-$visitor") ?? []);
    }

    /** @param string[] $lines what the website gives, as Set-Cookie says it */
    public function learnJar(string $visitor, array $lines): void
    {
        if ($visitor === '' || $lines === []) {
            return;
        }
        $jar = $before = $this->jar($visitor);
        foreach ($lines as $line) {
            [$name, $value] = array_map('trim', explode('=', explode(';', $line)[0], 2) + [1 => '']);
            $isOver = preg_match('/;\s*max-age=(-?\d+)/i', $line, $age) === 1 ? (int) $age[1] <= 0 : (preg_match('/;\s*expires=([^;]+)/i', $line, $date) === 1 && strtotime($date[1]) !== false && strtotime($date[1]) <= time());
            if ($isOver || strlen($name) > 100 || strlen($value) > 4000 || $name === '') {
                unset($jar[$name]);
            } else {
                $jar[$name] = $value;
            }
        }
        if ($jar !== $before) {
            $this->store->put("j-$visitor", array_slice($jar, -8, null, true), 2 * self::HOUR);
        }
    }

    /** Whether the website takes back what PHP says of itself with every answer. */
    public function isQuiet(): bool
    {
        return $this->store->get('quiet') !== null;
    }

    /** Whether the website compresses what it says itself, and not PHP or the web server for it. */
    public function squeezes(): bool
    {
        return $this->store->get('squeezes') !== null;
    }

    /** Whether the website says how long its answers are, and not the web server for it. Many a one does so of its pages, and not of what its API says. */
    public function measures(string $type): bool
    {
        return $this->store->get(self::measuresKind($type)) !== null;
    }

    private static function measuresKind(string $type): string
    {
        return stripos($type, 'json') === false ? 'measures' : 'measures-json';
    }

    /** Learns that from what it said lately, by what kind of answer it was. */
    public function learnMeasures(string $type, bool $is): void
    {
        if (Leaks::isPage($type) || stripos($type, 'json') !== false) {
            $this->learnManner(self::measuresKind($type), $is);
        }
    }

    /** Remembers something of how the website says what it says, such as "quiet" or "squeezes", or that it is so no more. */
    public function learnManner(string $manner, bool $is = true): void
    {
        if ($is !== ($this->store->get($manner) !== null)) {
            $is ? $this->store->put($manner, [true], self::WEEK) : $this->store->forget($manner);
        }
    }

    // ---- what the website's own pages link to

    /** @return array<string, true> */
    public function links(): array
    {
        return array_fill_keys($this->store->get('links')['to'] ?? [], true);
    }

    /** Learns from a page of the website's where it links to. */
    public function learnLinks(string $text, string $path, string $host): void
    {
        $new = array_diff_key(Held::linksIn(substr($text, 0, Leaks::LOOKED_THROUGH), $path, $host), $this->links());
        if ($new !== []) {
            $this->store->change('links', static function (array $kept) use ($new) {
                return ['first' => $kept['first'] ?? 0, 'to' => array_slice(array_values(array_unique(array_merge($kept['to'] ?? [], array_map('strval', array_keys($new))))), -self::MOST_LINKED)];
            }, self::WEEK);
        }
    }

    /** Whether it is time to read the website's first page for what it links to. It is, once an hour. */
    public function wantsFirstPage(): bool
    {
        $now = ($this->now)();
        $due = false;
        $this->store->change('links', static function (array $kept) use ($now, &$due) {
            $due = ($kept['first'] ?? 0) <= $now - self::HOUR;
            return ($due ? ['first' => $now] : []) + $kept;
        }, self::WEEK);
        return $due;
    }

    /** Whether the website may be asked one thing more on account of somebody who is held. */
    public function mayAsk(): bool
    {
        $minute = intdiv(($this->now)(), 60);
        return $this->store->change('asked', static function (array $kept) use ($minute) {
            return ['minute' => $minute, 'count' => ($kept['minute'] ?? 0) === $minute ? $kept['count'] + 1 : 1];
        }, 120)['count'] <= self::ASKS_A_MINUTE;
    }

    // ---- how it says no

    /** How PHP writes an apostrophe in a page. */
    public const APOSTROPHE = '&#039;';

    /** Remembers how the website writes it when it turns somebody away under its API, for each reason it has. */
    public function learnWords(string $path, string $type, int $status, array $headers, string $text): void
    {
        if ($status < 400 || $status >= 500 || strlen($text) > 1000 || !Signs::isApi($path) || preg_match('~^application/(?:json|[a-z0-9.+-]*\+json)\b~i', trim($type)) !== 1) {
            return;
        }
        $words = ['status' => $status, 'type' => $type, 'body' => $text, 'path' => $path, 'headers' => self::toRemember($headers)];
        $kept = $this->store->get('words') ?? [];
        // One for each reason is enough, for as long as the website says it so.
        if (Held::refusalLike($words, 400, $path, 0.0) !== null && (!isset($kept["s$status"]) || Held::refusalAgain($kept["s$status"], $path, 0.0) !== Held::refusalAgain($words, $path, 0.0))) {
            $this->store->change('words', static function (array $kept) use ($words, $status) {
                return array_slice(["s$status" => $words] + $kept, 0, 8, true);
            }, self::WEEK);
        }
    }

    /**
     * The plugin's own refusal under an API, in the website's words where some are known.
     *
     * @return array{0: array<int, array{0: string, 1: string}>, 1: string} its headers, and what it says
     */
    public function refusal(int $status, string $path, string $like = ''): array
    {
        $kept = $this->store->get('words') ?? [];
        if (isset($kept["s$status"])) {
            return [$kept["s$status"]['headers'], Held::refusalAgain($kept["s$status"], $path, microtime(true))];
        }
        // It has not said no for this reason yet. It is said like the one it gave last for another, without what belongs to that reason alone.
        $words = $kept === [] ? null : reset($kept);
        $said = Held::refusalLike($words, $status, $path, microtime(true));
        if ($said !== null) {
            return [array_values(array_filter($words['headers'], static function ($header) {
                // That nothing may keep it, and how long it is, an API says with every answer.
                return preg_match(self::OF_THIS_ONE, $header[0]) !== 1 || in_array(strtolower($header[0]), ['content-type', 'content-length'], true) || (strcasecmp($header[0], 'cache-control') === 0 && preg_match('/\b(?:no-store|no-cache|private)\b/i', $header[1]) === 1);
            })), $said];
        }
        $isJson = preg_match('~^application/(?:json|[a-z0-9.+-]*\+json)\b~i', trim($like)) === 1;
        return [[['Content-Type', $isJson ? $like : 'application/json']], (string) json_encode(['error' => [401 => 'Unauthorized', 403 => 'Forbidden', 404 => 'Not found', 405 => 'Method not allowed', 429 => 'Too many requests'][$status] ?? 'Invalid request'])];
    }

    /** Remembers how the website answered something that a stranger sent to it: only the status, and by whom does not matter. */
    public function note(string $method, string $path, int $status): void
    {
        $name = self::usually($method, $path);
        if (($this->store->get($name)['status'] ?? 0) !== $status) {
            $this->store->put($name, ['status' => $status], self::DAY);
        }
    }

    /** The status the website lately answered a stranger with who did the same, or 0 where nobody did. */
    public function usual(string $method, string $path): int
    {
        return (int) ($this->store->get(self::usually($method, $path))['status'] ?? 0);
    }

    /** What is done at an address, whichever record it is done to. */
    private static function usually(string $method, string $path): string
    {
        return 'u-' . substr(hash('sha256', "$method " . Signs::shapeOf($path)[0]), 0, 16);
    }

    /**
     * What may be done at an address, as the website says it, and what it says to anything else. Null where it
     * was not asked lately, and empty where it says nothing of that.
     *
     * @return array{methods: string, headers?: array<int, array{0: string, 1: string}>, text?: string}|null
     */
    public function allowed(string $path): ?array
    {
        return $this->store->get(self::allowedAt($path));
    }

    /** @param array{headers: array<int, array{0: string, 1: string}>, text: string}|null $otherwise */
    public function learnAllowed(string $path, string $methods, ?array $otherwise = null): void
    {
        $this->store->put(self::allowedAt($path), ['methods' => (string) preg_replace('/[^A-Z, ]/', '', strtoupper($methods))] + ($otherwise === null || strlen($otherwise['text']) > self::LONGEST ? [] : ['headers' => self::toRemember($otherwise['headers']), 'text' => $otherwise['text']]), 600);
    }

    private static function allowedAt(string $path): string
    {
        return 'm-' . substr(hash('sha256', $path), 0, 16);
    }

    // ---- what it says where there is nothing

    /**
     * Remembers what the website says of an address that is not there. Under an API that is another thing than
     * on its pages. isMadeUp is whether the last name in the address was made up by the plugin. Any other
     * may stand in the text for something else as well, and then nobody could say it anew of another address.
     */
    public function learnNothing(string $path, bool $isMadeUp, bool $api, int $status, array $headers, string $text): void
    {
        $last = self::lastPart($path);
        if ($status !== 404 || $text === '' || strlen($text) > self::LONGEST || $last === '' || (!$isMadeUp && substr_count($text, $last) !== substr_count($text, $path))) {
            return;
        }
        [$name, $isPage] = [$api ? 'none-api' : 'none', Leaks::isPage(self::typeIn($headers))];
        $kept = $this->store->get($name);
        // It is looked at again now and then: a website may change. And the address of an API itself may say it with a page, where everything under it does so in a few words.
        if ($kept === null || $kept['at'] <= ($this->now)() - 600 || ($api && !$isPage && Leaks::isPage(self::typeIn($kept['headers'])))) {
            $this->store->put($name, ['at' => ($this->now)(), 'path' => $path, 'last' => $isMadeUp ? $last : '', 'headers' => self::toRemember($headers), 'text' => $text], self::WEEK);
        }
    }

    /** What kind of answer a list of headers says it is. */
    private static function typeIn(array $headers): string
    {
        $type = '';
        foreach ($headers as [$name, $value]) {
            $type = strcasecmp($name, 'content-type') === 0 ? $value : $type;
        }
        return $type;
    }

    private static function lastPart(string $path): string
    {
        $parts = explode('/', (string) preg_replace('~/$~D', '', $path));
        return (string) end($parts);
    }

    /**
     * What the website says of an address that is not there, as it would say it of this one.
     *
     * @return array{headers: array<int, array{0: string, 1: string}>, text: string}|null
     */
    public function nothingAt(string $path, bool $api, string $method): ?array
    {
        $kept = $this->store->get($api ? 'none-api' : 'none');
        if ($kept === null) {
            return null;
        }
        $names = array_merge([[$kept['path'], $path]], $kept['last'] === '' ? [] : [[$kept['last'], self::lastPart($path)]]);
        return ['headers' => $kept['headers'], 'text' => Held::saidOf($kept['text'], $names, $method, Leaks::isPage(self::typeIn($kept['headers'])), self::APOSTROPHE)];
    }

    /** @param array<int, array{0: string, 1: string}> $headers */
    private static function toRemember(array $headers): array
    {
        return array_values(array_filter($headers, static function ($header) {
            return !in_array(strtolower($header[0]), self::NOT_REMEMBERED, true);
        }));
    }

    // ---- wrong sign-ins

    /** Whether one more wrong sign-in may be sent to the website on account of this visitor. */
    public function mayAskWrongly(string $visitor, string $path): bool
    {
        $now = ($this->now)();
        $lately = function (string $name) use ($now): array {
            $kept = $this->store->get($name);
            return $kept !== null && $now - $kept['since'] < self::HOUR ? $kept : ['since' => $now, 'count' => 0];
        };
        $counts = [["i-$visitor-" . substr(hash('sha256', $path), 0, 8), self::WRONG_SIGN_INS_HERE], ["i-$visitor", self::WRONG_SIGN_INS], ['wrong', self::WRONG_SIGN_INS_OF_ALL]];
        foreach ($counts as [$name, $most]) {
            if ($lately($name)['count'] >= $most) {
                return false;
            }
        }
        foreach ($counts as [$name]) {
            $kept = $lately($name);
            $this->store->put($name, ['since' => $kept['since'], 'count' => $kept['count'] + 1], self::HOUR);
        }
        return true;
    }

    /** What the answer to a wrong sign-in is remembered by. */
    private static function wrongly(string $path, string $about): string
    {
        return 'n-' . substr(hash('sha256', "$path\n$about"), 0, 16);
    }

    /**
     * Remembers what the website said to a wrong sign-in, for whoever sends the same again, and for whoever
     * sends another one to that address once no more of them get to the website.
     *
     * @param array{kind: string, names: array<string, string>} $wrong what the website was given (Held::wrongSignIn)
     */
    public function learnWrong(string $path, string $about, array $wrong, int $status, array $headers, string $text): void
    {
        if (strlen($text) <= self::LONGEST) {
            foreach ([$about, $wrong['kind'], ''] as $by) {
                $this->store->put(self::wrongly($path, $by), ['status' => $status, 'headers' => self::toRemember($headers), 'text' => $text, 'names' => $wrong['names']], self::HOUR);
            }
        }
    }

    /**
     * What the website said to a wrong sign-in at an address: to the same one, to one of the same kind, or to any.
     *
     * @return array{status: int, headers: array<int, array{0: string, 1: string}>, text: string, names: array<string, string>}|null
     */
    public function wrongAnswer(string $path, string $about): ?array
    {
        return $this->store->get(self::wrongly($path, $about));
    }
}
