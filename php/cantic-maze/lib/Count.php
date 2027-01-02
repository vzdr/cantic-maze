<?php
// Whose request it is by how many servers its owner said stand in front, where the plugin guards by itself. That number may be too small, and then everybody would be one visitor: street.ts in the
// JavaScript plugin says why, and what this goes by. Here every request is a process of its own, so what was seen is in the store: four letters of a digest for each network that people came from
// within a day, and no more of them than it takes to know. Sixty thousand addresses share the same four.

namespace Cantic\Maze;

final class Count
{
    /** People from so many networks have to have come as it was counted. */
    private const ENOUGH = 3;
    /** So many of them are written down, and two more for each who came by more servers: one of them may still do that as well. */
    private const WRITTEN_DOWN = 10;
    /** More of those who came by more servers are not: that many say it already. */
    private const MOST_BY_MORE = 100;
    private const DAY = 86400;

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;
    /** @var Carriers */
    private $carriers;

    /** @param callable(): int $now */
    public function __construct(Store $store, callable $now)
    {
        [$this->store, $this->now, $this->carriers] = [$store, $now, new Carriers($store, $now, 'servers')];
    }

    /** Whose request it is: the address, and whether it is vouched for. */
    public function whose(int $servers, string $connected, array $headers): array
    {
        $who = Visitors::told($connected, $headers, $servers);
        $hops = Visitors::hops($headers['x-forwarded-for'] ?? '');
        $reached = $hops[count($hops) - $servers] ?? '';
        // By Cloudflare's own word it is the visitor's, however many there are. And where the web server has taken away what there was to count, it is whoever it says.
        if ($who[0] !== $reached || $reached === '') {
            return $who;
        }
        [$network, $mark] = [Visitors::network($reached), self::markOf($reached)];
        if (!Visitors::isPublic($reached)) {
            // One more server, in the owner's own network. Nobody is known behind that one.
            Signs::isBrowsers($headers) && $this->carriers->brings($mark, $headers);
            return [$who[0], $who[1] && !$this->carriers->isManys($mark)];
        }
        // Caddy writes down the last of them alone, unless it is told of the others. But whoever hands a request on may say so in Via.
        $isByMore = count($hops) > $servers || count(explode(',', $headers['via'] ?? '')) > $servers;
        // A web server that is told of those before it writes the visitor's own address down once more.
        $isThere = in_array($network, array_map([Visitors::class, 'network'], array_slice($hops, 0, -$servers)), true);
        if (Signs::isBrowsers($headers) || Signs::carriesSignIn($headers)) {
            $this->comes($isByMore && !$isThere ? 'more' : 'counted', $mark);
        }
        if (!$isByMore) {
            return $who;
        }
        if (Signs::isBrowsers($headers) && !$isThere) {
            $this->carriers->brings($mark, $headers);
        }
        if ($this->carriers->isManys($mark)) {
            return [$who[0], false];
        }
        [$more, $others] = $this->seen(self::DAY);
        return ($isThere && $more === 0) || ($others >= self::ENOUGH && $others >= $more) ? $who : [$who[0], false];
    }

    /** Whether an address turned out to be one more server on the way. */
    public function isManys(string $address): bool
    {
        return $this->carriers->isManys(self::markOf($address));
    }

    /** @return int[] from how many networks people came by more servers than were counted within a day, and from how many others as it was counted within so many seconds */
    private function seen(int $seconds): array
    {
        $kept = $this->store->get('servers') ?? [];
        $more = $this->lately($kept, 'more', self::DAY);
        return [count($more), count(array_diff_key($this->lately($kept, 'counted', $seconds), $more))];
    }

    /** A person came from a network. It is written down twice a day at the most, and only as long as it is not known yet. */
    private function comes(string $how, string $mark): void
    {
        $half = intdiv(self::DAY, 2);
        $lately = $this->lately($this->store->get('servers') ?? [], $how, $half);
        [$more, $others] = $this->seen($half);
        if (isset($lately[$mark]) || ($how === 'more' ? count($lately) >= self::MOST_BY_MORE : $others >= self::WRITTEN_DOWN + 2 * $more)) {
            return;
        }
        $this->store->change('servers', function (array $kept) use ($how, $mark): array {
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
        return 'n' . substr(hash('sha256', 'servers ' . Visitors::network($address)), 0, 4);
    }
}
