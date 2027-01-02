<?php
// Whose request it is where the plugin guards by itself, and its owner has not said what stands in front of the website. That goes by how people come, as it does in
// the JavaScript plugin (street.ts says why). Here every request is a process of its own, so what was seen is in the store: four letters of a digest for each network
// that people came from within a day, and no more of them than it takes to know. Sixty thousand addresses share the same four. Whoever hands on the requests of many people is a server on the way,
// whatever was done from there before (Carriers.php).

namespace Cantic\Maze;

final class Street
{
    /** People from so many networks have to have come plainly within a day, and so many times as many as by a server on the way. */
    private const ENOUGH = 3;
    private const TIMES_AS_MANY = 10;
    /** More of those who came by a server on the way are not counted: that many say it already. */
    private const MOST_THROUGH = 50;
    private const DAY = 86400;

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;
    /** @var bool */
    private $isOpen;
    /** @var Carriers */
    private $carriers;

    /**
     * @param callable(): int $now
     * @param bool $isOpen whether the owner said that nothing stands in front. Then whoever connected is the visitor from the first request on, unless they turn out to be a server that was put there later.
     */
    public function __construct(Store $store, callable $now, bool $isOpen = false)
    {
        [$this->store, $this->now, $this->isOpen, $this->carriers] = [$store, $now, $isOpen, new Carriers($store, $now, 'street')];
    }

    /** Whose request it is: the address, and whether it is vouched for. */
    public function whose(string $connected, array $headers): array
    {
        [$direct, $told, $isOutside] = [Visitors::of('direct', $connected, $headers, 0), Visitors::told($connected, $headers, 0), Visitors::isPublic($connected)];
        $who = $this->isOpen ? $direct : $told;
        [$isHandedOn, $mark, $isBrowser] = [Visitors::isHandedOn($headers), self::markOf($connected), Signs::isBrowsers($headers)];
        if ($isOutside && $isBrowser && !$this->isOpen) {
            $this->comes($isHandedOn ? 'through' : 'plainly', $mark);
        }
        // Whom somebody vouches for, or who came plainly, is known. Behind an address of the owner's own network nobody is, whatever is written down there.
        if ($isOutside ? $told[1] || !$isHandedOn : $connected === '') {
            return $who;
        }
        if ($isBrowser) {
            $this->carriers->brings($mark, $headers);
        }
        if ($this->carriers->isManys($mark)) {
            return [$who[0], false];
        }
        if (!$isOutside || $this->isOpen) {
            return $who;
        }
        if ($this->store->get(self::noteOf($connected)) !== null) {
            return [$connected, true];
        }
        $kept = $this->store->get('street') ?? [];
        [$plainly, $through] = [count($this->lately($kept, 'plainly', self::DAY)), count($this->lately($kept, 'through', self::DAY))];
        return $plainly >= self::ENOUGH && $plainly >= self::TIMES_AS_MANY * $through ? $direct : $who;
    }

    /** Whether an address turned out to be a server on the way. */
    public function isManys(string $address): bool
    {
        return $this->carriers->isManys(self::markOf($address));
    }

    /**
     * Whoever connects from there is held for so many seconds, for something that they did when they came plainly. What they write into a later request about a server on the
     * way would make it nobody's, and let them go.
     */
    public function caught(string $connected, int $seconds): void
    {
        $until = ($this->now)() + $seconds;
        if (!$this->isOpen && ($this->store->get(self::noteOf($connected))['until'] ?? 0) < $until) {
            $this->store->put(self::noteOf($connected), ['until' => $until], $seconds);
        }
    }

    /** A person came from a network. It is written down twice a day at the most, and only as long as it is not known yet. */
    private function comes(string $how, string $mark): void
    {
        $kept = $this->store->get('street') ?? [];
        $lately = $this->lately($kept, $how, intdiv(self::DAY, 2));
        $enough = $how === 'through' ? self::MOST_THROUGH : self::TIMES_AS_MANY * (count($this->lately($kept, 'through', self::DAY)) + 1);
        if (isset($lately[$mark]) || count($lately) >= $enough) {
            return;
        }
        $this->store->change('street', function (array $kept) use ($how, $mark): array {
            return [$how => [$mark => ($this->now)()] + $this->lately($kept, $how, self::DAY)] + $kept;
        }, self::DAY);
    }

    /** @return array<string, int> the networks that people came from in that way within so many seconds */
    private function lately(array $kept, string $how, int $seconds): array
    {
        $since = ($this->now)() - $seconds;
        return array_filter($kept[$how] ?? [], static function (int $at) use ($since): bool {
            return $at > $since;
        });
    }

    /** What a network goes by here. The letter keeps PHP from taking one of digits alone for a number. */
    private static function markOf(string $address): string
    {
        return 'n' . substr(hash('sha256', 'street ' . Visitors::network($address)), 0, 4);
    }

    private static function noteOf(string $address): string
    {
        return 'l-street-' . substr(hash('sha256', $address), 0, 16);
    }
}
