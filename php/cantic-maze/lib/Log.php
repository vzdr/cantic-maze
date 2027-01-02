<?php
// PHP's error log, for a plugin that often speaks when the visitor has their answer already. PHP-FPM hands what PHP says to the web server, unless PHP has a log of its own, and
// that only works as long as the request lasts. Laravel, Symfony and Drupal end it themselves. So there a line waits, and goes out with the head of a later answer. nginx has one small
// buffer for both: where they do not fit into it, the visitor gets an error in the place of their page. So a line only goes with an answer that has room for it.

namespace Cantic\Maze;

final class Log
{
    private const WAITING = 'to-say';
    /** So many lines wait at the most. The oldest are given up. */
    private const MOST = 50;
    private const DAY = 86400;
    /** So long the head of an answer and the lines that go with it may be in all. That buffer has 4096 letters. Where nginx keeps answers for others as well, it writes the page's address and something of its own into it. */
    private const ROOM = 3000;
    /** So long the lines of one answer may be in all. nginx writes them into its log as a single one, and cuts that off at 2048 letters, with the time and some words of its own in front. */
    private const AT_ONCE = 1900;
    /** What PHP and FastCGI write around a line. */
    private const AROUND_EACH = 40;

    /** @var Store */
    private $store;
    /** @var callable(string): mixed */
    private $writes;
    /** @var bool */
    private $waits;
    /** @var callable(): int */
    private $now;

    /**
     * @param bool|null $waits whether a line has to wait for a later answer
     * @param callable(string): mixed $writes
     * @param callable(): int $now
     */
    public function __construct(Store $store, ?bool $waits = null, ?callable $writes = null, ?callable $now = null)
    {
        [$this->store, $this->waits, $this->writes, $this->now] = [$store, $waits ?? self::goesToTheServer(), $writes ?? [self::class, 'now'], $now ?? 'time'];
    }

    /** Whether what PHP says goes to the web server together with the answer. */
    private static function goesToTheServer(): bool
    {
        return PHP_SAPI === 'fpm-fcgi' && (string) ini_get('error_log') === '';
    }

    /** Writes a line whatever becomes of it. Some hosts take that function away. */
    public static function now(string $line): void
    {
        function_exists('error_log') && error_log($line);
    }

    /** Writes a line for a plugin that can keep nothing: with this very answer, or not at all where there is no room for it. */
    public static function along(string $line): void
    {
        if (!self::goesToTheServer()) {
            self::now($line);
            return;
        }
        self::withTheHead(static function (int $room) use ($line): void {
            self::lengthOf($line) <= $room && self::now($line);
        });
    }

    /**
     * Calls somebody once the head of this answer is about to go out, with how much there is room for beside it. PHP tells only the last one who asked. Where that is the website, or another part of the
     * plugin, nobody is called.
     *
     * @param callable(int): void $goes
     */
    private static function withTheHead(callable $goes): void
    {
        function_exists('header_register_callback') && header_register_callback(static function () use ($goes): void {
            try {
                $goes(self::roomBeside(headers_list()));
            } catch (\Throwable $error) {
                // The answer goes out without it.
            }
        });
    }

    /** A request begins: what the ones before it had to say goes out with its answer. */
    public function begins(): void
    {
        if ($this->waits && $this->waiting() !== []) {
            self::withTheHead([$this, 'goesOut']);
        }
    }

    /** An answer is about to go out. As many lines go along as there is room for, the oldest first. One that is too long for it waits, and holds up no other one. */
    public function goesOut(int $room): void
    {
        [$goes] = self::fitting($this->waiting(), $room);
        if ($goes === []) {
            return;
        }
        // Where two go out at once, only one of them has it.
        $this->store->change(self::WAITING, function (array $kept) use (&$goes, $room): array {
            [$goes, $stays] = self::fitting($this->lately($kept), $room);
            return $stays;
        }, self::DAY);
        foreach ($goes as [, $line]) {
            ($this->writes)($line);
        }
    }

    /** @return array{0: array, 1: array} those of the lines that there is room for, and the others */
    private static function fitting(array $waiting, int $room): array
    {
        $of = [[], []];
        foreach ($waiting as $one) {
            $fits = self::lengthOf($one[1]) <= $room;
            $room -= $fits ? self::lengthOf($one[1]) : 0;
            $of[$fits ? 0 : 1][] = $one;
        }
        return $of;
    }

    public function write(string $line): void
    {
        if (!$this->waits) {
            ($this->writes)($line);
            return;
        }
        $this->store->change(self::WAITING, function (array $kept) use ($line): array {
            return array_slice(array_merge($this->lately($kept), [[($this->now)(), $line]]), -self::MOST);
        }, self::DAY);
    }

    /** Writes one line, and the same one not again for a day. */
    public function once(string $note, string $line): void
    {
        $mark = substr(hash('sha256', $line), 0, 16);
        if (($this->store->get($note)['said'] ?? '') !== $mark) {
            self::mayBeSaid($this->store->put($note, ['said' => $mark], self::DAY)) && $this->write($line);
        }
    }

    /** Whether something is said that should be said once a day: also where it can't be kept that it was, as on a full disk, but then not with every page. */
    public static function mayBeSaid(bool $isKept): bool
    {
        return $isKept || mt_rand(1, 1000) === 1;
    }

    /** @return array<int, array{0: int, 1: string}> what waits, each with when it was said */
    private function waiting(): array
    {
        return $this->lately($this->store->get(self::WAITING) ?? []);
    }

    /** Without what has waited for a day: there may be something of somebody in it. */
    private function lately(array $kept): array
    {
        $since = ($this->now)() - self::DAY;
        return array_values(array_filter($kept, static function (array $one) use ($since): bool {
            return $one[0] > $since;
        }));
    }

    /** @param string[] $head */
    public static function roomBeside(array $head): int
    {
        return min(self::AT_ONCE, self::ROOM - strlen(implode("\r\n", $head)));
    }

    private static function lengthOf(string $line): int
    {
        return strlen($line) + self::AROUND_EACH;
    }
}
