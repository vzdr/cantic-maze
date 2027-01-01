<?php
// What this website says along with whatever it answers: what made it, what a browser may do with it, which of its machines it was, a number for each request. Without that a made-up
// answer is told from the website's own. The same as house.ts of the JavaScript plugin, which says more about it.
//
// But here PHP answers with pages and with data only. A file is handed out by the web server, and that says by itself what it says with every one. So a made-up file says nothing
// of what PHP says elsewhere.
//
// From one request to the next the headers are kept that a few strangers were given, never a cookie, and of who they were and where they were only four letters of a digest each: enough to tell
// that eight of them are eight.

namespace Cantic\Maze;

final class House
{
    /** So many answers of each kind are kept, and from so many on it is known what they have in common. */
    private const MOST = 8;
    private const ENOUGH = 3;
    /** So many seconds after the last one a newer answer takes an older one's place: what a website says changes with its next version. */
    private const ANOTHER_AFTER = 60;
    private const KEPT_FOR = 2592000;
    /** Whatever is longer than this is left out. */
    private const LONGEST = 2048;
    /** From so many letters on that are others each time, something is a number that is drawn for each answer. */
    private const DRAWN = 8;
    /** What does more than stand beside one answer, beside View::OF_THIS_ONE: for the browser, or for whatever stands in front. And what says how much one visitor has left, and what time it is. */
    private const DOES_MORE = '/^(?:set-cookie|content-encoding|transfer-encoding|connection|keep-alive|x-next.*|x-matched-path|refresh|clear-site-data|service-worker-allowed|speculation-rules|(?:x-)?sourcemap|set-login|date|upgrade|trailer|te|proxy-.*|(?:x-)?ratelimit.*|x-(?:middleware|action|litespeed|lighttpd|reproxy|cache-enabled).*)$/D';
    /** How long something took, as servers write it: 0.012345, 12.3ms, 12 ms. */
    private const TOOK = '/^\d{1,6}(?:\.\d{1,12} ?(?:ms|s|us)?| ?(?:ms|s|us))$/D';
    /** A network address: whoever asked may be in there. */
    private const AN_ADDRESS = '/(?:\d{1,3}\.){3}\d{1,3}|(?:[0-9a-f]{0,4}:){3}/i';

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;
    /** @var callable(array): mixed Takes one of several, by chance. */
    private $anyOf;

    public function __construct(Store $store, callable $now, ?callable $anyOf = null)
    {
        [$this->store, $this->now] = [$store, $now];
        $this->anyOf = $anyOf ?? static function (array $list) {
            return $list[random_int(0, count($list) - 1)];
        };
    }

    private static function kindOf(string $type): string
    {
        return Leaks::isPage($type) ? 'page' : (preg_match('~^application/(?:[\w.+-]+\+)?json\b~i', trim($type)) === 1 ? 'data' : '');
    }

    private static function isLeftOut(string $name): bool
    {
        return $name !== 'content-language' && (preg_match(View::OF_THIS_ONE, $name) === 1 || preg_match(self::DOES_MORE, $name) === 1);
    }

    private static function inBrief(string $what): string
    {
        return substr(hash('sha256', $what), 0, 4);
    }

    /**
     * Notes what the website said along with an answer to a stranger. whom is where they came from.
     *
     * @param array<int, array{0: string, 1: string}> $lines
     */
    public function hears(string $type, string $path, string $whom, array $lines): void
    {
        $kind = self::kindOf($type);
        if ($kind === '' || $this->store->get("house-$kind-rest") !== null) {
            return;
        }
        $one = [self::inBrief($whom), self::inBrief($path), ($this->now)(), array_map(static function (array $line): array {
            return [$line[0], self::isLeftOut(strtolower($line[0])) || strlen($line[1]) > self::LONGEST ? '' : $line[1]];
        }, $lines)];
        if (self::with($this->store->get("house-$kind") ?? [], $one) === null) {
            return;
        }
        $kept = $this->store->change("house-$kind", static function (array $known) use ($one): array {
            return self::with($known, $one) ?? $known;
        }, self::KEPT_FOR);
        if (count($kept) >= self::MOST) {
            // On a busy website nobody has to look for a while.
            $this->store->put("house-$kind-rest", [1], self::ANOTHER_AFTER);
        }
    }

    /** What is known once one more is, and null where it takes no place. */
    private static function with(array $known, array $one): ?array
    {
        $alike = array_filter($known, static function (array $each) use ($one): bool {
            return $each[0] === $one[0] || $each[1] === $one[1];
        });
        $goes = $alike !== [] || count($known) < self::MOST ? $alike : array_slice($known, 0, 1, true);
        // Where one takes the place of two there would be fewer in the end.
        if (count($goes) > 1 || ($goes !== [] && $one[2] - $known[count($known) - 1][2] < self::ANOTHER_AFTER)) {
            return null;
        }
        return array_merge(array_values(array_diff_key($known, $goes)), [$one]);
    }

    private static function isEnough(array $said): bool
    {
        return min(count(array_unique(array_column($said, 0))), count(array_unique(array_column($said, 1)))) >= self::ENOUGH;
    }

    /**
     * What the website says with every answer of such a kind, by its names in small letters, and the names of one of those answers as they were written. Null as long as too little is known.
     *
     * @return array{headers: array<string, string>, names: string[]}|null
     */
    public function says(string $type): ?array
    {
        $kind = self::kindOf($type);
        if ($kind === '') {
            return ['headers' => [], 'names' => []];
        }
        $said = $this->store->get("house-$kind") ?? [];
        if (!self::isEnough($said)) {
            $said = array_merge($this->store->get('house-page') ?? [], $this->store->get('house-data') ?? []);
            array_multisort(array_column($said, 2), array_keys($said), $said);
        }
        if (!self::isEnough($said)) {
            return null;
        }
        $all = array_map([self::class, 'byName'], array_column($said, 3));
        $headers = [];
        foreach (array_keys($all[count($all) - 1]) as $name) {
            $values = array_map(static function (array $one) use ($name): string {
                return $one[$name] ?? '';
            }, $all);
            $value = self::isLeftOut((string) $name) || in_array('', $values, true) ? null : $this->oneMore($values);
            if ($value !== null) {
                $headers[(string) $name] = $value;
            }
        }
        return ['headers' => $headers, 'names' => array_column($said[count($said) - 1][3], 0)];
    }

    /** What an answer said under each name, in small letters. */
    private static function byName(array $lines): array
    {
        $all = [];
        foreach ($lines as [$name, $value]) {
            $name = strtolower($name);
            $all[$name] = isset($all[$name]) ? "$all[$name], $value" : $value;
        }
        return $all;
    }

    /** What one more answer would say, after several said this. Null where that cannot be told, or may be about whoever asked. */
    private function oneMore(array $values): ?string
    {
        [$anyOf, $different] = [$this->anyOf, count(array_unique($values))];
        if ($different === 1) {
            return $values[0];
        }
        if (preg_grep(self::TOOK, $values, PREG_GREP_INVERT) === []) {
            return $this->tookAbout($anyOf($values));
        }
        if (preg_grep(self::AN_ADDRESS, $values) !== []) {
            return null;
        }
        $length = strlen($values[0]);
        $isAlwaysNew = $different === count($values) && array_unique(array_map('strlen', $values)) === [$length];
        // Each place takes a letter that stood there before: what is always the same in such a number stays as it is.
        $places = $isAlwaysNew && $length > 0 ? array_map(static function (int $at) use ($values): array {
            return array_map(static function (string $value) use ($at): string {
                return $value[$at];
            }, $values);
        }, range(0, $length - 1)) : [];
        $drawn = array_filter($places, static function (array $letters): bool {
            return count(array_unique($letters)) > 1;
        });
        if (count($drawn) >= self::DRAWN && preg_match('~^[\w+/=-]+$~D', implode('', array_map('implode', $drawn))) === 1) {
            return implode('', array_map($anyOf, $places));
        }
        // One of several machines, say: that more than one visitor was told.
        $shared = array_values(array_diff_key($values, array_unique($values)));
        return $shared === [] ? null : $anyOf($shared);
    }

    /** How long something took this time: about as long as before. */
    private function tookAbout(string $value): string
    {
        $isFirst = true;
        return (string) preg_replace_callback('/\d/', function (array $digit) use (&$isFirst): string {
            $stays = $isFirst;
            $isFirst = $isFirst && $digit[0] === '0';
            return $stays ? $digit[0] : (string) ($this->anyOf)(range('0', '9'));
        }, $value);
    }
}
