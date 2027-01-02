<?php
// Whose browsers each address hands on the requests of, where the plugin guards by itself. Whoever does so for many people is a server in front of this website, or of a company's computers, and never one
// visitor: street.ts in the JavaScript plugin says why, and why it goes by browsers. Here every request is a process of its own, so what was seen is in the store: four letters of a digest for each such
// address and for each browser there, for a day, and no more of them than it takes to know.

namespace Cantic\Maze;

final class Carriers
{
    /** So many different browsers are more than one person has, and so much of what a browser says of itself counts. */
    private const MORE_THAN_ONES = 5;
    private const KEPT_OF_A_NAME = 200;
    /** So many addresses are kept at the most. */
    private const MOST = 50;
    private const DAY = 86400;

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;
    /** @var string */
    private $note;

    /**
     * @param callable(): int $now
     * @param string $note the name of the note that they are written into, beside whatever else it holds
     */
    public function __construct(Store $store, callable $now, string $note)
    {
        [$this->store, $this->now, $this->note] = [$store, $now, $note];
    }

    /**
     * A person's request came by an address, which handed it on. A browser is written down twice a day at the most, and only as long as they are not known to be many. Some networks that stand in front of
     * websites have thousands of addresses: once there are enough of them no other one is added, or each page would have to wait for that.
     */
    public function brings(string $mark, array $headers): void
    {
        $said = ($headers['user-agent'] ?? '') . "\n" . ($headers['accept-language'] ?? '');
        $browser = 'b' . substr(hash('sha256', 'browser ' . substr($said, 0, self::KEPT_OF_A_NAME)), 0, 4);
        $kept = $this->kept();
        $known = $this->lately($kept[$mark] ?? [], intdiv(self::DAY, 2));
        if (isset($known[$browser]) || count($known) >= self::MORE_THAN_ONES || (!isset($kept[$mark]) && count($this->ofToday($kept)) >= self::MOST)) {
            return;
        }
        $this->store->change($this->note, function (array $kept) use ($mark, $browser): array {
            $by = $this->ofToday($kept['by'] ?? []);
            $its = [$browser => ($this->now)()] + ($by[$mark] ?? []);
            return ['by' => array_slice([$mark => array_slice($its, 0, self::MORE_THAN_ONES, true)] + $by, 0, self::MOST, true)] + $kept;
        }, self::DAY);
    }

    /** Whether an address has done so for more than one person. */
    public function isManys(string $mark): bool
    {
        return count($this->lately($this->kept()[$mark] ?? [], self::DAY)) >= self::MORE_THAN_ONES;
    }

    /** @return array<string, array<string, int>> */
    private function kept(): array
    {
        return ($this->store->get($this->note) ?? [])['by'] ?? [];
    }

    /** Those that somebody came by within a day. */
    private function ofToday(array $by): array
    {
        return array_filter(array_map(function (array $browsers): array {
            return $this->lately($browsers, self::DAY);
        }, $by));
    }

    /** @return array<string, int> */
    private function lately(array $browsers, int $seconds): array
    {
        $since = ($this->now)() - $seconds;
        return array_filter($browsers, static function (int $at) use ($since): bool {
            return $at > $since;
        });
    }
}
