<?php
// One hand with the logins of several people. The same as hands.ts of the JavaScript plugin, where it is told who does that, who only looks a little like it, and why this much is asked.
//
// PHP forgets everything when a request is over. So what such a program was given and what it was refused is written down, for an hour: only of programs that a person runs by hand, and only
// with a login of which it is known whose it is. WordPress knows that by itself. Elsewhere it is known where somebody signed in with such a program (Logins::whoseIs).

namespace Cantic\Maze;

final class Hands
{
    /** A refusal counts for so long, and only of what others had been given as shortly before. */
    private const WINDOW = 600;
    /** What speaks for somebody is kept for longer than what speaks against them. */
    private const KEPT = 3600;
    /** So many different things that somebody was refused, and others had been given. */
    private const THINGS_TRIED = 3;
    /** More people than that nobody plays by hand. */
    private const MOST_PEOPLE = 6;
    /** Of so many things it is kept that somebody was given them, and as many that they were refused. */
    private const MOST_THINGS = 100;
    /** An address names no more things than that, one inside the other. */
    private const MOST_INSIDE = 4;

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;

    public function __construct(Store $store, callable $now)
    {
        [$this->store, $this->now] = [$store, $now];
    }

    /** @return string[] The things that an address names, each by the address as far as that: "/api/teams/7" and "/api/teams/7/files/9" of "/api/teams/7/files/9/text". Every host has things of its own. */
    public static function thingsNamedIn(string $host, string $address): array
    {
        [$stands, $parts, $things] = [Rules::current()->addresses['record'], explode('/', substr($address, 0, 300)), []];
        foreach ($parts as $at => $part) {
            preg_match($stands, $part) === 1 && $things[] = $host . implode('/', array_slice($parts, 0, $at + 1));
        }
        return array_slice($things, 0, self::MOST_INSIDE);
    }

    /** What stands for something in what is kept. It begins with a letter, because PHP takes a name of nothing but digits for a number. */
    private static function inBrief(string $what, int $length = 11): string
    {
        return 'x' . substr(hash('sha256', $what), 0, $length);
    }

    /** The same for a thing: what it is one of, itself, and at the end whether nobody can guess what it is called. */
    private static function thingInBrief(string $thing): string
    {
        $begins = strrpos($thing, '/') + 1;
        return self::inBrief(substr($thing, 0, $begins), 7) . '.' . self::inBrief($thing) . (Signs::isUnguessable(substr($thing, $begins)) ? '!' : '');
    }

    private static function among(string $brief): string
    {
        return explode('.', $brief)[0];
    }

    /** Forgets what is known of a hand, and leaves it alone for so many seconds: a script that does the same all day is one piece of news. */
    public function forget(string $hand, int $rests = 0): void
    {
        if ($rests > 0) {
            $this->store->put("l-hand-$hand", ['rests' => true], $rests);
        } elseif ($this->store->get("l-hand-$hand") !== null) {
            $this->store->forget("l-hand-$hand");
        }
    }

    /** Something with a name of its own is put last, and only so many are kept. */
    private static function remember(array $kept, string $name, $what, int $most): array
    {
        unset($kept[$name]);
        return array_slice($kept + [$name => $what], -$most, null, true);
    }

    /** What is kept of some things without what is older than so many seconds. When that was is all that is kept of most, and the first of what is kept of the others. */
    private static function since(array $kept, int $since): array
    {
        return array_filter($kept, static function ($one) use ($since): bool {
            return (is_array($one) ? $one[0] : $one) >= $since;
        });
    }

    /** Who is in a hand, without what is too old to be kept. */
    private static function people(array $people, int $now): array
    {
        return array_map(static function (array $person) use ($now): array {
            foreach (['given', 'tried', 'first'] as $of) {
                $person[$of] = self::since($person[$of], $now - self::KEPT);
            }
            return $person;
        }, array_filter($people, static function (array $person) use ($now): bool {
            return $now - $person['at'] <= self::KEPT;
        }));
    }

    /** @return string[] The things that somebody was refused lately and that are others' for certain. */
    private static function othersThings(array $person, array $others, int $now): array
    {
        [$isOnAList, $isOwn] = [[], []];
        foreach ($others as $other) {
            $isOnAList += array_flip(array_map([self::class, 'among'], array_keys($other['first'])));
        }
        // Among what they were given something: whether all of that is theirs alone.
        foreach (array_keys($person['given']) as $thing) {
            $isOwn[self::among($thing)] = ($isOwn[self::among($thing)] ?? true) && self::whoHas($others, [$thing]) === [];
        }
        return array_keys(array_filter(self::since($person['tried'], $now - self::WINDOW), static function (array $one, string $thing) use ($isOnAList, $isOwn): bool {
            return $one[2] && !isset($isOnAList[self::among($thing)]) && ($isOwn[self::among($thing)] ?? substr($thing, -1) === '!');
        }, ARRAY_FILTER_USE_BOTH));
    }

    /** Those of some people who were given one of these things, since then. */
    private static function whoHas(array $people, array $things, int $since = 0): array
    {
        return array_filter($people, static function (array $person) use ($things, $since): bool {
            return self::since(array_intersect_key($person['given'], array_flip($things)), $since) !== [];
        });
    }

    /**
     * Notes what the website answered a program that asked for something with a login: what that is held by (id), whose it is, and the plugin's own name for a program that shows it at its address.
     *
     * What is kept of each person is the login that they came with last, when that was, and by thing what they were given, what they were refused while somebody else had it (tried), and what they
     * were refused before anybody had it, or long after that (first). Of a login that the website said it does not know, what was tried counts once it takes it again: that is the last of what is kept of each.
     *
     * @param array{id: string, whose: string, name: string} $login
     * @return array<string, string> The logins that have been at it, once it is enough: by what each is held, the name of a program that shows it. None otherwise.
     */
    public function answered(string $hand, Request $request, array $login, int $status): array
    {
        $isGiven = $status >= 200 && $status < 300;
        $things = array_map([self::class, 'thingInBrief'], self::thingsNamedIn($request->host(), $request->place));
        $whose = self::inBrief($login['whose']);
        $kept = $this->store->get("l-hand-$hand") ?? [];
        $isAwaited = $isGiven && in_array([$login['id'], false], array_map(static function (array $one): array {
            return [$one[1], $one[2]];
        }, array_values($kept[$whose]['tried'] ?? [])), true);
        if (isset($kept['rests']) || ($things === [] ? !$isAwaited : !$isGiven && !in_array($status, [401, 403, 404], true))) {
            // Nothing is to be written down.
            return [];
        }
        $involved = [];
        $this->store->change("l-hand-$hand", function (array $people) use ($things, $isGiven, $request, $status, $login, $whose, &$involved): array {
            $now = ($this->now)();
            $people = self::people($people, $now);
            $person = ['login' => [$login['id'], $login['name']], 'at' => $now] + ($people[$whose] ?? ['given' => [], 'tried' => [], 'first' => []]);
            $others = array_diff_key($people, [$whose => true]);
            if ($isGiven && !in_array($request->method, ['GET', 'HEAD'], true)) {
                // Whatever was done to it, others may not find it as it was: it is finished, moved or gone.
                $done = array_slice($things, -1);
                foreach (['given', 'tried'] as $of) {
                    $person[$of] = array_diff_key($person[$of], array_flip($done));
                    foreach ($others as $name => $other) {
                        $others[$name][$of] = array_diff_key($other[$of], array_flip($done));
                    }
                }
            } elseif ($isGiven) {
                // Where the website had said that it does not know them, of this very thing, it had lost its memory for a moment: what else it said then says nothing either.
                $wasLost = in_array(false, array_column(array_intersect_key($person['tried'], array_flip($things)), 2), true);
                $person['tried'] = array_filter(array_diff_key($person['tried'], array_flip($things)), static function (array $one) use ($wasLost): bool {
                    return $one[2] || !$wasLost;
                });
                foreach ($things as $thing) {
                    $person['given'] = self::remember($person['given'], $thing, $now, self::MOST_THINGS);
                }
            } else {
                // Of what stands inside something else it is the outermost that they were not given: whoever is no member of a team is refused all that it has.
                foreach (array_slice(array_diff($things, array_keys($person['given'])), 0, 1) as $thing) {
                    if (isset($person['first'][$thing]) || self::whoHas($others, [$thing], $now - self::WINDOW) === []) {
                        $person['first'] = self::remember($person['first'], $thing, $now, self::MOST_THINGS);
                    } else {
                        $person['tried'] = self::remember($person['tried'], $thing, [$now, $login['id'], $status !== 401], self::MOST_THINGS);
                    }
                }
            }
            if ($isGiven) {
                $person['tried'] = array_map(static function (array $one) use ($login): array {
                    return [$one[0], $one[1], $one[2] || $one[1] === $login['id']];
                }, $person['tried']);
            }
            $people = self::remember($others, $whose, $person, self::MOST_PEOPLE + 1);
            // Where there is more than can be kept nobody can say what came first.
            $isTooMuch = count($people) > self::MOST_PEOPLE || array_filter($people, static function (array $one): bool {
                return max(count($one['given']), count($one['first'])) >= self::MOST_THINGS;
            }) !== [];
            $theirs = $isTooMuch || count($person['tried']) < self::THINGS_TRIED ? [] : self::othersThings($person, $others, $now);
            $involved = count($theirs) < self::THINGS_TRIED ? [] : array_column(array_column(self::whoHas($others, $theirs) + [$whose => $person], 'login'), 1, 0);
            return $people;
        }, self::KEPT);
        return $involved;
    }
}
