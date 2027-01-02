<?php
// How a website's key gets to where the website runs, with nobody carrying it there.
//
// The installer puts no secret into a website's code, only its number at the maze service, which anybody may read. A plugin that is live with
// that number and has no key rings there. The service then goes to the website by the address it was signed up with, and leaves a ticket that is
// good once and for a minute. Whoever answers at that address has it, and gets the key for it. So nobody gets one who does not answer at the
// website's own address. The plugin for JavaScript does the same (keys.ts).
//
// Until the key is there the plugin guards by itself: there is no maze, and what hunts is shut out all the same.

namespace Cantic\Maze;

final class Handover
{
    /** The start of every address at which the service asks whether the plugin is there. */
    private const CHECK = '/.well-known/cantic-decoy-check-';
    /** How long after one ring the next one comes, in seconds: a website that has just gone live is soon there, and one that never is should cost nobody anything. */
    private const RINGS_AFTER = [3, 5, 10, 30, 60];
    private const THEN_EVERY = 300;
    /** So many tickets are tried in a minute. Anybody can send one, and with each PHP waits for the service. */
    private const MOST_A_MINUTE = 20;
    private const ANSWERS_WITHIN = 5;
    private const FOR_GOOD = 3650 * 86400;
    /** What a website is called on the computer of whoever builds it. */
    private const AT_HOME = '/^(?:localhost|127(?:\.\d+){3}|\[::1\]|.+\.(?:localhost|test|local|ddev\.site|lndo\.site|docksal\.site))$/D';
    /** Where whatever stands in front of a website says for whom it asks. */
    private const FOR_WHOM = ['x-forwarded-for', 'x-real-ip', 'forwarded', 'cf-connecting-ip', 'true-client-ip'];

    /** @var Store */
    private $store;
    /** @var string */
    private $number;
    /** @var string */
    private $endpoint;
    /** @var callable */
    private $send;
    /** @var Log */
    private $log;
    /** @var callable|null */
    private $sends;

    /** send is the same as for the plugin itself (Maze), log the website's own, and sends what everything is written down with that is sent, if that is to be. */
    public function __construct(Store $store, string $number, string $endpoint, callable $send, Log $log, ?callable $sends = null)
    {
        [$this->store, $this->number, $this->endpoint, $this->send, $this->log, $this->sends] = [$store, $number, rtrim($endpoint === '' ? Maze::ENDPOINT : $endpoint, '/'), $send, $log, $sends];
    }

    /** What a website goes by at the maze service where anybody may read it. The key cannot be told from it. */
    public static function numberOf(string $key): string
    {
        return 'cs_' . substr(hash('sha256', "cantic-maze-site:$key"), 0, 32);
    }

    public static function isNumber(string $word): bool
    {
        return preg_match('/^cs_[0-9a-f]{32}$/D', $word) === 1;
    }

    /**
     * Whether somebody runs the website on their own computer: it has no name there that anybody else could reach it by, and nobody asks who is not
     * on that computer or beside it.
     */
    public static function isAtHome(Request $request): bool
    {
        // A website that is live has a name of its own, and that is all there is to look at. PHP's own web server says nothing: some hosts run websites on it.
        if (preg_match(self::AT_HOME, strtolower((string) preg_replace('/:\d+$/D', '', $request->headers['host'] ?? ''))) !== 1) {
            return false;
        }
        $asking = [$request->connected];
        foreach (self::FOR_WHOM as $name) {
            foreach (preg_split('/[\s,;="\[\]]+/', $request->headers[$name] ?? '') ?: [] as $word) {
                $asking[] = preg_replace('/^(\d+(?:\.\d+){3}):\d+$/D', '$1', $word);
            }
        }
        foreach ($asking as $address) {
            if (filter_var(Visitors::bare((string) $address), FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false) {
                return false;
            }
        }
        return true;
    }

    /** Whether many copies of the website come and go where it runs. Each would have to be met by itself, so there the key is set once, for all of them. */
    private static function isInCopies(): bool
    {
        return function_exists('getenv') && (getenv('AWS_LAMBDA_FUNCTION_NAME') !== false || getenv('VERCEL') !== false);
    }

    /** The website's key, once it was handed over here, and "" until then. */
    public function key(): string
    {
        $key = (string) ($this->store->get('handed')['key'] ?? '');
        return self::numberOf($key) === $this->number ? $key : '';
    }

    /** Answers the service, which asks whether the plugin is here, and takes the key where it has left a ticket. Everything else is let through. */
    public function answer(Request $request): void
    {
        if (!self::isAsked($request)) {
            return;
        }
        $ticket = $request->headers['x-maze-ticket'] ?? '';
        $isGiven = !self::isInCopies() && preg_match('/^[0-9a-f]{64}$/D', $ticket) === 1 && $this->mayTry() && $this->claim($ticket);
        self::say($isGiven ? 'cantic-maze: got its key' : "cantic-maze: no key $this->number" . (self::isInCopies() ? ' in copies' : ''));
    }

    /** Answers the service where PHP can write into no folder: there is none to keep a key in either. The website's private page then says what is missing. */
    public static function saysItHasNoFolder(Request $request, string $number): void
    {
        self::isAsked($request) && self::say("cantic-maze: no key $number without a folder");
    }

    /** Whether it is the service that asks, or somebody who knows how it does. */
    private static function isAsked(Request $request): bool
    {
        return strncmp($request->path, self::CHECK, strlen(self::CHECK)) === 0;
    }

    private static function say(string $text): void
    {
        http_response_code(200);
        header('Content-Type: text/plain; charset=utf-8');
        header('Cache-Control: no-store');
        echo $text;
        exit;
    }

    /** Whether the service is to be asked by. */
    public function isDue(): bool
    {
        return !self::isInCopies() && ($this->store->get('rings')['next'] ?? 0) <= time();
    }

    /** Has the service come by, unless another request did so just now. The visitor has their answer already. */
    public function ring(): void
    {
        [$now, $isDue] = [time(), false];
        $this->store->change('rings', static function (array $kept) use ($now, &$isDue): array {
            $isDue = ($kept['next'] ?? 0) <= $now;
            $count = $kept['count'] ?? 0;
            return $isDue ? ['count' => $count + 1, 'next' => $now + (self::RINGS_AFTER[$count] ?? self::THEN_EVERY)] : $kept;
        }, 86400);
        if ($isDue && ($this->post('/v1/live', ['site' => $this->number])['status'] ?? 0) === 404) {
            $this->log->once('told-gone', 'Cantic Maze guards this website by itself, and has no maze: the maze service does not know its number any more. Set it up again: npx @cantic/maze@latest');
        }
    }

    private function mayTry(): bool
    {
        $minute = intdiv(time(), 60);
        $tries = $this->store->change('tickets', static function (array $kept) use ($minute): array {
            return ($kept['minute'] ?? 0) === $minute ? ['count' => $kept['count'] + 1] + $kept : ['minute' => $minute, 'count' => 1];
        }, 120);
        return $tries['count'] <= self::MOST_A_MINUTE;
    }

    /** Has the service give the key for a ticket. It is only taken where it is this website's. */
    private function claim(string $ticket): bool
    {
        $answer = $this->post('/v1/claim', ['site' => $this->number, 'ticket' => $ticket]);
        $said = ($answer['status'] ?? 0) === 200 ? json_decode($answer['body'], true) : null;
        $key = is_array($said) && is_string($said['key'] ?? null) ? $said['key'] : '';
        if (self::numberOf($key) !== $this->number) {
            return false;
        }
        $this->store->put('handed', ['key' => $key], self::FOR_GOOD);
        return true;
    }

    private function post(string $path, array $told): ?array
    {
        $body = (string) json_encode($told);
        $this->sends !== null && ($this->sends)("Cantic Maze sends POST $this->endpoint$path $body");
        return ($this->send)('POST', $this->endpoint . $path, ['Content-Type' => 'application/json'], $body, self::ANSWERS_WITHIN, true);
    }
}
