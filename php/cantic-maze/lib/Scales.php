<?php
// What the website turns a visitor away from, added up. The same as weigh.ts of the JavaScript
// plugin: only the status of an answer is counted, never what was sent or said, only what is
// unusual on this website, and only in something that is given next to nothing.
//
// And not everybody who is refused did anything. A new version of a website may go wrong for some minutes, and an old app asks every
// morning for what was taken away last year. The first to come by then look like somebody who guesses. Once others are told the same,
// it is known that it was the website's doing, and whoever was held for it is let go: so what somebody is held for is written down with that
// (Maze::holdName), by a few letters for each address.

namespace Cantic\Maze;

final class Scales
{
    /** Answers count together when they are this close in time. */
    public const WINDOW = 600;
    private const HOUR = 3600;
    private const DAY = 86400;
    /** An address that visitors from this many networks were turned away at is how the website treats everybody: for a day it counts against nobody. */
    private const ORDINARY_VISITORS = 3;
    /**
     * An address that is asked for in vain at so many different hours within a week, by whoever is given something here as well or shows a sign-in, is one that an
     * app goes on asking for. On a small website two people may have that app.
     */
    private const HABIT_TIMES = 3;
    private const A_HABIT = 7 * self::DAY;
    /** Whoever has a key may be somebody who writes a program for the website, and mistypes: it takes so many times as much. */
    private const WITH_A_KEY = 2;
    /**
     * How long somebody has to come back with a sign-in where the website asked for one in the words of HTTP (WWW-Authenticate). Git, a file server's client and many a
     * program ask without one first, as HTTP has it, and with it after that. Five that start together look like five that were turned away.
     */
    private const TO_COME_BACK = 5;
    /** Where so much of what was not there is there after all, for somebody else, the website had a bad moment. Whoever guesses is right once in a while. */
    private const A_BAD_MOMENT = 3 / 4;
    /**
     * So many sign-ins that ran out no company has within ten minutes, and no mobile network of one app, before anybody there has signed in again. More of them are somebody's who
     * tries one after the other.
     */
    private const RUN_OUT_AT_ONCE = 500;
    /** So many different passwords people try for their own name, one with another, who are told that each of them is wrong. */
    private const TRIES_FOR_ONE_NAME = 3;
    /** So many more things that are not there than things that it is given no front end asks for (isGivenMost). And what it was given is halved once it is so much: what counts is lately. */
    private const MORE_MISSED = 2;
    private const MOST_GIVEN = 1000;
    /** So many different names that are not there a front end may come by in an hour. After that it is something that guesses, or somebody who uses it to. */
    private const NAMES_MISSED = 20;
    /** What stays known of a program when what was counted of it is forgotten: what it was given, for that says whether it is a front end (noteGiven). */
    private const STAYS = ['had' => true, 'data' => true, 'page' => true, 'found' => true, 'names' => true];
    /** The types of what a program reads, and no person. */
    private const IS_DATA = '~\bjson\b|\bgraphql\b|protobuf|msgpack~i';
    /** So many things of one folder that a visitor was given make it one where it looks things up. */
    private const BESIDE_EACH_OTHER = 3;
    /** Methods that only look, beside GET and HEAD: folders and calendars are read with them, and the programs of an office try them at every document. */
    private const LOOKS = ['GET', 'HEAD', 'OPTIONS', 'PROPFIND', 'REPORT', 'SEARCH', 'QUERY'];
    private const MOST_OF_A_KIND = 64;
    /** What an address that was not there is called. */
    private const MISSING = 'missing ';

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;
    /** @var callable(string): bool Whether anybody was given something at an address, as one of the website's doors is named (Signs::doorNamed). */
    private $isThere;
    /** @var string[] The folders that the website itself stands in (Signs::shelfOf). */
    private $folders;
    /** @var array<string, array{of: array<string, string>, least: int}> What the signs go by that visitors' answers added up to in this request. */
    private $grounds = [];

    /** @param string[] $folders */
    public function __construct(Store $store, callable $now, callable $isThere, array $folders = [])
    {
        [$this->store, $this->now, $this->isThere, $this->folders] = [$store, $now, $isThere, $folders];
    }

    public function knows(string $visitor): bool
    {
        return $this->store->get("t-$visitor") !== null;
    }

    public function forget(string $visitor): void
    {
        $this->keepOnly($visitor, self::STAYS);
    }

    private function keepOnly(string $visitor, array $names): void
    {
        $left = array_intersect_key($this->store->get("t-$visitor") ?? [], $names);
        $left === [] ? $this->store->forget("t-$visitor") : $this->store->put("t-$visitor", $left, self::keptFor($left));
    }

    /**
     * For how long what is counted of a visitor is kept after the last time, in seconds. Of a tool that is given data, and never a page, that is a day: a front end may have nobody
     * for longer than ten minutes, at night, and then a scanner. And names that are not there count for an hour.
     */
    private static function keptFor(array $tally): int
    {
        return ($tally['data'] ?? '') === 'tool' && !isset($tally['page']) ? self::DAY : (isset($tally['names']) ? self::HOUR : self::WINDOW);
    }

    // ---- what a program is given

    /**
     * What an answer gave a program, or that it did not: by that a front end on a server of its own is told from something that guesses (Maze::isFrontEnd). Whoever is given a
     * page is none: those ask for what they show. And where something at that network address was given one of several things that stand beside each other, whatever else it asks for
     * there says nothing (counts): every machine that goes by asks a website for the same few names, and one that has a page for every name asks what is behind it for each. together
     * is the name of all that asks from there, type what the answer says that it is, showsNothing whether it was asked for without any sign-in or key, and isOneOfMany whether it was
     * for something among many that anybody is given. Null where the answer says nothing.
     *
     * @return array{isGiven: bool, counts: bool, as: string, shelf: string, name: string}|null
     */
    public function givenWith(string $together, string $path, int $status, string $type, bool $isTool, bool $showsNothing, bool $isOneOfMany): ?array
    {
        [$isGiven, $isNothing] = [($status >= 200 && $status < 300) || $status === 304, in_array($status, [404, 410], true)];
        if ((!$isGiven && !$isNothing && $status !== 401 && $status !== 403) || Signs::isGuessedAtNothing($path, $status)) {
            return null;
        }
        [$thing, [$shape, $record]] = [Signs::shelfOf($path, $this->folders), Signs::shapeOf($path)];
        $shelf = $thing === null ? '' : self::inShort('found', $thing[0]);
        // Many a system says "you may not" of what is not there. That counts for whoever shows nothing: with a sign-in it may be somebody else's.
        $isNotThere = $isNothing || ($status === 403 && $showsNothing);
        return [
            'isGiven' => $isGiven,
            'counts' => !$isNotThere || $shelf === '' || ($this->store->get("t-$together")['found'][$shelf] ?? 0) + self::DAY <= ($this->now)(),
            'as' => !$isGiven ? '' : (Leaks::isPage($type) ? 'page' : (preg_match(self::IS_DATA, $type) === 1 ? ($isTool ? 'tool' : 'app') : '')),
            'shelf' => $isGiven && ($record !== '' || Signs::isNamedByItself($path)) ? $shelf : '',
            // Among those a front end may come by any number of names: "/api/articles/wp-login".
            'name' => $isNothing && !$isOneOfMany ? self::inShort('name', $shape) : '',
        ];
    }

    /** The names that were not there within the last hour. */
    private static function namesMissed(array $tally, int $at): array
    {
        return array_filter($tally['names'] ?? [], static function ($when) use ($at): bool {
            return $at - $when < self::HOUR;
        });
    }

    private static function weighed(array $tally, ?array $given, int $at): array
    {
        if ($given !== null && $given['name'] !== '') {
            $tally['names'] = self::namesMissed($tally, $at);
            self::remember($tally['names'], $given['name'], $at, self::NAMES_MISSED + 1);
        }
        if ($given === null || !$given['counts']) {
            return $tally;
        }
        [$had, $missed] = $tally['had'] ?? [0, 0];
        $by = $had + $missed >= self::MOST_GIVEN ? 2 : 1;
        $tally['had'] = [intdiv($had, $by) + ($given['isGiven'] ? 1 : 0), intdiv($missed, $by) + ($given['isGiven'] ? 0 : 1)];
        if ($given['as'] === 'page') {
            $tally['page'] = $at;
        } elseif ($given['as'] !== '') {
            $tally['data'] = $given['as'];
        }
        if ($given['shelf'] !== '') {
            $tally += ['found' => []];
            self::remember($tally['found'], $given['shelf'], $at);
        }
        return $tally;
    }

    /** Notes the same under some names, where nothing else is counted: of something that is held. */
    public function noteGiven(array $names, ?array $given): void
    {
        $at = ($this->now)();
        foreach ($given === null ? [] : array_unique($names) as $name) {
            $this->store->change("t-$name", static function (array $tally) use ($given, $at): array {
                return self::weighed($tally, $given, $at);
            }, self::keptFor(self::weighed($this->store->get("t-$name") ?? [], $given, $at)));
        }
    }

    /** Whether something was given as much as it asked for in vain, or nearly, and has not come by too many names that are not there. */
    public function isGivenMost(string $visitor): bool
    {
        $tally = $this->store->get("t-$visitor") ?? [];
        [$had, $missed] = $tally['had'] ?? [0, 0];
        return $missed <= $had + self::MORE_MISSED && count(self::namesMissed($tally, ($this->now)())) <= self::NAMES_MISSED;
    }

    /** Whether a program was given data here lately, and whether it was given a page. */
    public function isGivenData(string $visitor): bool
    {
        return isset($this->store->get("t-$visitor")['data']);
    }

    public function isGivenPages(string $visitor): bool
    {
        return isset($this->store->get("t-$visitor")['page']);
    }

    // ---- what is counted

    /**
     * Forgets what was counted of a visitor that is held for it now. Others at its address may go on, and each of their requests would come to the same once more. Which
     * sign-ins a program showed stays known: they may be other people's (shownBy).
     */
    public function countAfresh(string $visitor): void
    {
        $this->keepOnly($visitor, self::STAYS + ['shows' => true]);
    }

    /** Notes that the website took a sign-in of a program's of which nothing was counted yet: shows is a few letters that stand for it. */
    public function takes(string $visitor, string $shows): void
    {
        $at = ($this->now)();
        $this->store->change("t-$visitor", static function (array $tally) use ($shows, $at): array {
            return ['shows' => [$shows => [$at, 1, true, 1, $at]] + ($tally['shows'] ?? [])] + $tally;
        }, self::keptFor($this->store->get("t-$visitor") ?? []));
    }

    /** @return string[] The sign-ins and keys that a visitor showed lately with what it was refused, each by a few letters. */
    public function refusedWith(string $visitor): array
    {
        return array_map('strval', array_keys($this->lately($visitor, 'refusedWith')));
    }

    /** @return string[] What else they showed with it (Logins.php). */
    public function besideOf(string $visitor): array
    {
        return array_map('strval', array_keys($this->lately($visitor, 'beside')));
    }

    /** What is counted of a visitor under one name, without what is older than ten minutes: what it was given may be known for longer. */
    private function lately(string $visitor, string $kind): array
    {
        $at = ($this->now)();
        return array_filter($this->store->get("t-$visitor")[$kind] ?? [], static function ($entry) use ($at): bool {
            return !self::old($at, (int) (is_array($entry) ? $entry[0] : $entry));
        });
    }

    /** Whether a visitor was given several things in the folder where it now asks for another by its name: an app that brings its list up to date asks for what was deleted, too. */
    private function isBesideItsOwn(string $visitor, string $path, int $at): bool
    {
        // Under an API its own parts stand beside each other as well, "/api/shop/prices" and "/api/shop/stores": there only names of their own make one.
        $isAThing = static function (string $address): bool {
            return !Signs::isApi($address) || Signs::isNamedByItself($address);
        };
        $thing = Signs::shelfOf($path, $this->folders);
        if ($thing === null || !$isAThing($path)) {
            return false;
        }
        $beside = 0;
        foreach ($this->store->get("t-$visitor")['served'] ?? [] as $address => $when) {
            $beside += !self::old($at, (int) $when) && (Signs::shelfOf((string) $address)[0] ?? null) === $thing[0] && $isAThing((string) $address) ? 1 : 0;
        }
        return $beside >= self::BESIDE_EACH_OTHER;
    }

    /** Of what a visitor was turned away at, the first address that is one of a kind with this one, or this one. */
    private function firstOfItsKind(string $visitor, string $shape): string
    {
        $tally = $this->store->get("t-$visitor") ?? [];
        foreach (['missing', 'missingPages', 'refused', 'rejected'] as $kind) {
            foreach (array_keys($tally[$kind] ?? []) as $one) {
                if (Signs::isOneOfAKind((string) $one, $shape)) {
                    return (string) $one;
                }
            }
        }
        return $shape;
    }

    /** @return string[] The addresses a visitor was given something at lately. */
    public function servedAt(string $visitor): array
    {
        return array_map('strval', array_keys($this->store->get("t-$visitor")['served'] ?? []));
    }

    /**
     * The sign-ins a program showed lately and was not turned away for: for each when last, how often, whether the website knew it, how often
     * it was answered where the website does not answer everybody, and when it was shown first.
     *
     * @return array<string, array{0: int, 1: int, 2: bool, 3: int, 4: int}>
     */
    public function shownBy(string $visitor): array
    {
        return $this->lately($visitor, 'shows');
    }

    private static function old(int $at, int $when): bool
    {
        return $at - $when > self::WINDOW;
    }

    /** Remembers one more thing, and lets the one that has been there longest go when there are too many. */
    private static function remember(array &$kept, string $key, $value, int $most = self::MOST_OF_A_KIND): void
    {
        if (!isset($kept[$key]) && count($kept) >= $most) {
            // Not array_shift: that would number the records anew.
            unset($kept[array_key_first($kept)]);
        }
        $kept[$key] = $value;
    }

    private static function pruned(array $tally, int $at): array
    {
        $tally += ['missing' => [], 'missingPages' => [], 'refused' => [], 'rejected' => [], 'signIns' => [], 'unknown' => [], 'records' => [], 'lookedUp' => [], 'served' => [], 'given' => [], 'handed' => [], 'signedIn' => [], 'shows' => [], 'refusedWith' => [], 'beside' => [], 'ranOut' => [], 'triedFor' => []];
        foreach (['missing', 'missingPages', 'rejected', 'served', 'unknown', 'signIns', 'signedIn', 'refusedWith', 'beside', 'ranOut'] as $kind) {
            $tally[$kind] = array_filter($tally[$kind], static function ($when) use ($at) {
                return !self::old($at, (int) $when);
            });
        }
        foreach (['refused', 'shows'] as $kind) {
            $tally[$kind] = array_filter($tally[$kind], static function ($entry) use ($at) {
                return !self::old($at, (int) $entry[0]);
            });
        }
        foreach (['records', 'lookedUp', 'given', 'handed', 'triedFor'] as $kind) {
            foreach ($tally[$kind] as $address => $records) {
                $tally[$kind][$address] = array_filter($records, static function ($when) use ($at) {
                    return !self::old($at, (int) $when);
                });
            }
            $tally[$kind] = array_filter($tally[$kind]);
        }
        return $tally;
    }

    /** A few letters that stand for what somebody was told at an address, such as "missing /api/x": to programs and to people's browsers each on their own. */
    private static function inShort(string $whose, string $what): string
    {
        return substr(hash('sha256', "$whose $what"), 0, 20);
    }

    /** Notes that somebody was turned away at an address, and returns whether visitors from several networks are. */
    private function noteOrdinary(string $what, string $from, int $at): bool
    {
        $kept = $this->store->get("o-$what") ?? [];
        if (($kept['until'] ?? 0) > $at) {
            return true;
        }
        if (($kept['who'][$from] ?? 0) === $at) {
            // Each is counted twice, by its own name and with all of its kind at its address (Maze::answered). That says nothing new.
            return false;
        }
        $kept = $this->store->change("o-$what", static function (array $kept) use ($from, $at) {
            $who = array_filter($kept['who'] ?? [], static function ($when) use ($at) {
                return !self::old($at, (int) $when);
            });
            $who[$from] = $at;
            return count($who) < self::ORDINARY_VISITORS ? ['who' => $who] : ['until' => $at + self::DAY];
        }, self::DAY);
        return isset($kept['until']);
    }

    /**
     * Notes that somebody goes on asking for what is not there. Each hour is written down once, and only until there are enough of them: from then on it is a
     * habit for a week after the last time, and that is written down once a day.
     */
    private function noteHabit(string $what, string $from, int $at): void
    {
        [$kept, $hour] = [$this->store->get("b-$what") ?? [], intdiv($at, self::HOUR)];
        if (isset($kept['hours']["$from $hour"]) || ($kept['until'] ?? 0) >= $at + self::A_HABIT) {
            return;
        }
        $this->store->change("b-$what", static function (array $kept) use ($from, $hour, $at): array {
            $hours = ["$from $hour" => $hour] + array_filter($kept['hours'] ?? [], static function (int $when) use ($hour): bool {
                return ($hour - $when) * self::HOUR <= self::A_HABIT;
            });
            return ($kept['until'] ?? 0) > $at || count($hours) >= self::HABIT_TIMES ? ['until' => $at + self::A_HABIT + self::DAY] : ['hours' => $hours];
        }, self::A_HABIT + self::DAY);
    }

    /** Whether that is how the website treats everybody, or what an old app goes on asking for: then it counts against nobody. */
    private function isOrdinary(string $what, int $at): bool
    {
        return max($this->store->get("o-$what")['until'] ?? 0, $this->store->get("b-$what")['until'] ?? 0) > $at;
    }

    private function stillOdd(array $kept, string $whose, string $kind, int $at): array
    {
        return array_filter($kept, function ($address) use ($whose, $kind, $at) {
            return !$this->isOrdinary(self::inShort($whose, "$kind $address"), $at);
        }, ARRAY_FILTER_USE_KEY);
    }

    /** Whether an answer turned its visitor away, and not as the website turns everybody away there. asked is as in answered. */
    public function turnsAway(array $asked, int $status, string $whose): bool
    {
        [$shape] = Signs::shapeOf($asked['path']);
        $isWrong = isset($asked['signingIn']) ? $asked['signingIn'] === 'wrong' : $status >= 400 && $status < 500;
        $gone = $asked['part'] ? [$shape => 1] : [$asked['path'] => 1, $shape => 1];
        $at = ($this->now)();
        return $isWrong && !Signs::isGuessedAtNothing($asked['path'], $status) && $this->stillOdd($gone, $whose, 'missing', $at) === $gone && $this->stillOdd([$shape => 1], $whose, 'refused', $at) !== [];
    }

    /**
     * What the latest sign goes by that a visitor's answers added up to in this request, where that may turn out to be ordinary later: a few letters for each address,
     * with the address itself where somebody else may yet be given something there, and how many of them are enough. Null where nothing can change it.
     *
     * @return array{of: array<string, string>, least: int}|null
     */
    public function groundsOf(string $visitor): ?array
    {
        return $this->grounds[$visitor] ?? null;
    }

    /**
     * Whether answers still add up to a sign by what is known now.
     *
     * @param array{of: array<string, string>, least: int} $grounds
     */
    public function stillAddsUp(array $grounds): bool
    {
        $at = ($this->now)();
        $left = array_filter($grounds['of'], function ($what) use ($at): bool {
            return !$this->isOrdinary((string) $what, $at);
        }, ARRAY_FILTER_USE_KEY);
        $there = array_filter($left, function (string $address): bool {
            return $address !== '' && ($this->isThere)($address);
        });
        return count($left) >= $grounds['least'] && count($there) < self::A_BAD_MOMENT * count($left);
    }

    /**
     * Whether the wrong sign-ins were for many names, with a few passwords for each. A website that knows nobody for a while says so to a whole office, and every one of them types their own. Whoever tries
     * one password for each name that there is looks just like it, so it is a sign all the same. But it is one that a right sign-in makes up for.
     */
    private static function isOfMany(array $tally): bool
    {
        return count($tally['ranOut']) < self::RUN_OUT_AT_ONCE && count($tally['triedFor']) * self::TRIES_FOR_ONE_NAME >= count($tally['signIns']) + count($tally['unknown']);
    }

    /**
     * What a tally comes to: a sign, or null. isHarvest is whether what was given now is one record more than anybody has of their own. because is given what the
     * sign goes by, where that may turn out to be ordinary later: what somebody was told, how much of it is enough, and whether it says something that others are given it.
     * isPeoples is whether it is of browsers, and ones is whose this is, where it is one visitor's own: whether a program's, and whether an app's or a browser's.
     *
     * @param array{0: string[], 1: int, 2: bool}|null $because
     * @param array{isProgram: bool, isAnApps: bool}|null $ones
     */
    private static function verdict(array $tally, array $usual, bool $suspect, bool $hasKey, bool $isHarvest, bool $isPeoples, ?array $ones, ?array &$because = null): ?string
    {
        $because = null;
        $enough = static function (string $of) use ($usual, $suspect): int {
            return $suspect ? max(2, (int) ceil($usual[$of] / 3)) : $usual[$of];
        };
        $mistypes = $hasKey ? self::WITH_A_KEY : 1;
        $told = static function (string $kind, string $as) use ($tally): array {
            return array_map(static function ($address) use ($as): string {
                return "$as $address";
            }, array_keys($tally[$kind]));
        };
        $missing = count($tally['missing']);
        $missingPages = count($tally['missingPages']);
        $refused = count($tally['refused']);
        $refusedBare = count(array_filter($tally['refused'], static function ($entry) {
            return $entry[1];
        }));
        $rejected = count($tally['rejected']);
        $served = count($tally['served']);
        $outweighs = static function (int $gone, int $least) use ($served): bool {
            return $gone >= $least && $served < self::MOST_OF_A_KIND;
        };
        // Being turned away counts only in something that is served next to nothing.
        $mostly = static function (int $turnedAway) use ($usual, $served): bool {
            return $turnedAway >= $usual['timesServed'] * $served;
        };
        if ((count($tally['signIns']) + count($tally['unknown']) >= $enough('signIns') || count($tally['ranOut']) >= self::RUN_OUT_AT_ONCE) && $tally['signedIn'] === [] && $served <= 1) {
            return $isPeoples && self::isOfMany($tally) ? 'many-names' : 'sign-in';
        }
        // Whatever else somebody is given, they guess all the same. Only a front end on a server of the website's own passes on what its visitors type, and one that guesses may be among
        // them: that is a program that is given data here, and never a page.
        if ($ones !== null && !($ones['isProgram'] && $served > 1 && !isset($tally['page']))) {
            $passwords = array_map('count', $tally['triedFor']);
            // So many for one name are nobody's who knows theirs. That another sign-in was right says nothing: whoever guesses may have a name of their own here.
            foreach ($passwords as $name => $count) {
                if (preg_match('/^[^?]/', (string) $name) === 1 && $count >= $enough('signIns')) {
                    return 'sign-in';
                }
            }
            // One for each of many names: that goes for what somebody runs by hand. Where a website knows nobody for a while, a whole office of people is told that all of theirs are wrong.
            if (!$ones['isAnApps'] && $tally['signedIn'] === [] && array_sum($passwords) >= $enough('signIns')) {
                return 'sign-in';
            }
        }
        // What works every time is a walk all the same, where every record is another person's.
        if ($isHarvest) {
            return 'harvest';
        }
        foreach ($tally['records'] as $address => $records) {
            if (count($records) >= $enough('records') && count($records) >= $usual['timesServed'] * count($tally['given'][$address] ?? [])) {
                // Of course the others are there. Only where the pages of several people ask for what is not is it no walk.
                $because = [[self::MISSING . $address], 1, false];
                return 'census';
            }
        }
        // A shop's own system looks up fifty articles before it puts them in, and an app asks of each
        // whether it is a favourite. Signed in, that is only a walk for something that is given nothing at all, and has no key of its own.
        foreach ($served === 0 && $tally['signedIn'] === [] ? $tally['lookedUp'] : [] as $records) {
            if (count($records) >= Rules::current()->people['records']) {
                return 'census';
            }
        }
        // Asking for what is not there is no part of using a website: it need only outweigh what was found.
        if ($missing >= $mistypes * $enough('missing') && $outweighs($missing, $served)) {
            $because = [$told('missing', 'missing'), $mistypes * $enough('missing'), true];
            return 'walked';
        }
        if ($missingPages >= $enough('missingPages') && $outweighs($missingPages, $served + 1)) {
            $because = [$told('missingPages', 'missing'), $enough('missingPages'), true];
            return 'walked';
        }
        if (($refusedBare >= $enough('refusedBare') || $refused >= $enough('refused')) && $mostly($refused)) {
            $because = [$told('refused', 'refused'), min($enough('refused'), $refusedBare >= $enough('refusedBare') ? $enough('refusedBare') : $enough('refused')), true];
            return 'refused';
        }
        if ($rejected >= $mistypes * $enough('rejected') && $mostly($rejected)) {
            return 'rejected';
        }
        if ($missing + $refused + $rejected >= $mistypes * $enough('together') && $mostly($missing + $refused + $rejected)) {
            $because = [array_merge($told('missing', 'missing'), $told('refused', 'refused')), max(1, $mistypes * $enough('together') - $rejected), true];
            return $missing >= $refused && $missing >= $rejected ? 'walked' : ($refused >= $rejected ? 'refused' : 'rejected');
        }
        return null;
    }

    /**
     * Notes how the website answered one request, and returns the sign its answers now add up to,
     * or null while they do not.
     *
     * wrong stands for a sign-in that was wrong, where it is known which one it was. An app that goes
     * on trying an old password tries one, and somebody who guesses tries many. And mostGiven is how many
     * different records it may be given at this address, where that is counted: at one that is named like
     * people's business, a program that uses a person's sign-in. shows is a few letters that stand for the
     * sign-in a program showed here, whether the website knows it, and whether it was answered where the website does not
     * answer everybody (Given.php). mark is as many for the sign-in or the key that anybody showed, however they did, and guess stands for whose it says it is where each
     * request is signed anew. isAnApps is whether it is an app's, or a browser's: not something that somebody runs by hand, and no name with a password. isSystems is whether that
     * is a system's own, for all that is known: nobody signed in from there a moment ago with a name and a password. gives is what the answer gave a program (givenWith), where that
     * is not noted yet. hasKey is whether what it carried is a key or a token, as a partner's system has one, an app, or somebody who
     * writes a program for the website. A cookie is a browser's. isProven is whether the website is known to take that key: it gave something for it where it turns
     * everybody else away. isOnAShelf is whether it asked for one of many things by its name, where anybody is given the others (Given.php). And isChallenge is whether
     * the website asked for a sign-in in the words of HTTP, for its visitor to come again with one.
     *
     * @param array{method: string, path: string, bare: bool, hasKey: bool, isSystems: bool, isProven: bool, isOnAShelf: bool, isChallenge: bool, signIn: string, suspect: bool, part: bool, signingIn?: ?string, wrong?: string, mostGiven?: ?int, shows?: array{0: string, 1: bool, 2: bool}|null, mark: string, guess: string, isAnApps: bool, gives: ?array} $asked
     */
    public function answered(string $visitor, array $asked, int $status, string $from, string $whose): ?string
    {
        $at = ($this->now)();
        $path = $asked['path'];
        $reads = in_array($asked['method'], self::LOOKS, true);
        $api = !$reads || Signs::isApi($path);
        [$shape, $number] = Signs::shapeOf($path);
        // Fifty pictures that are not there are one address that has none, also where each is called after somebody.
        $isShown = $asked['isShown'] ?? false;
        $shape = $isShown ? $this->firstOfItsKind($visitor, $shape) : $shape;
        $record = $asked['part'] || $isShown ? '' : $number;
        $address = $asked['part'] || $isShown ? $shape : $path;
        // Some websites answer a wrong sign-in with a page like any other, and say in another way what it was.
        $signingIn = isset($asked['signingIn']) || ($asked['method'] === 'POST' && Signs::isSignIn($path));
        $wrong = isset($asked['signingIn']) ? $asked['signingIn'] === 'wrong' : in_array($status, [400, 401, 403, 422, 429], true);

        // Whether an address is how the website treats everybody is kept for all visitors, so it is asked before this one's tally is opened.
        $counts = '';
        $unknown = $asked['guess'];
        if ($signingIn && $wrong) {
            $unknown = $asked['wrong'] ?? '';
            $counts = $unknown === '' ? 'signIns' : 'unknown';
        } elseif (Signs::isGuessedAtNothing($path, $status)) {
            // Whoever sends the layers of a program, or keeps what was built, asks whether each is there already. Nobody guesses such a name, and nobody gains anything by having it wrong.
            $counts = '';
        } elseif (($status === 404 || $status === 410) && ($asked['isProven'] || ($record === '' ? $asked['isOnAShelf'] || $this->isBesideItsOwn($visitor, $path, $at) : $asked['bare'] && !$reads))) {
            // A front end on a server of its own, say: it asks for whatever its visitors ask it for, dead links and all, and every scanner is one of them. And an article
            // that is gone is no address that somebody tries. What is only sent to a thing that is not there tells its sender nothing: a box of machines sends what each of them
            // reads, also of those that nobody has entered yet.
            $counts = '';
        } elseif ($status === 404 || $status === 410) {
            if ($record !== '') {
                // One record that is not there, at an address that is: asking for records, not for addresses.
                // Where several visitors are told so, that is how the page works. And where the website knows who
                // is asking, it is looking something up: with a key as much as it likes.
                $counts = $this->noteOrdinary(self::inShort($whose, self::MISSING . $shape), $from, $at) || $asked['hasKey'] ? 'nothing' : ($asked['bare'] ? 'records' : 'lookedUp');
            } else {
                // Whoever has a key asks for things by their names as well: whether twenty new packages are there yet, or each article of a list.
                $counts = $this->noteOrdinary(self::inShort($whose, self::MISSING . $address), $from, $at) || ($asked['hasKey'] && Signs::isNamedByItself($address)) ? 'nothing' : ($api ? 'missing' : 'missingPages');
            }
        } elseif ($status === 401 && $asked['signIn'] !== '' && !$signingIn) {
            // A sign-in the website does not know, or knows no more: refused everywhere for that one reason. Showing one after another is guessing them, for a
            // program that is run by hand: behind the browser that a company gives to all of its people there are as many as it has people, and behind an app as many as have it on
            // that mobile network.
            $counts = $whose === 'people' || $asked['isAnApps'] ? 'ranOut' : 'unknown';
        } elseif (($status === 401 || $status === 403) && $asked['hasKey'] && ($record !== '' ? $asked['isProven'] : Signs::isNamedByItself($address))) {
            // Many a system says "you may not" of what is not there, on purpose. Whoever has a key and asks for one thing by its name is told nothing else by it, and nor is
            // whoever has one that the website is known to take.
            $counts = '';
        } elseif ($status === 401 || $status === 403) {
            $counts = $this->noteOrdinary(self::inShort($whose, "refused $shape"), $from, $at) ? 'nothing' : 'refused';
        } elseif (in_array($status, [400, 405, 409, 415, 422], true) && $api) {
            $counts = 'rejected';
        }

        $isCounted = $counts !== '' && $counts !== 'ranOut';
        $beside = $isCounted && isset($asked['beside']) ? ($asked['beside'])() : [];
        $tally = $this->store->change("t-$visitor", static function (array $tally) use ($at, $counts, $isCounted, $shape, $record, $address, $asked, $status, $signingIn, $wrong, $unknown, $beside): array {
            $tally = self::weighed(self::pruned($tally, $at), $asked['gives'], $at);
            $noteRecord = static function (string $kind) use (&$tally, $shape, $record, $at): void {
                $records = $tally[$kind][$shape] ?? [];
                self::remember($records, $record, $at);
                self::remember($tally[$kind], $shape, $records);
            };
            if ($signingIn && $wrong && ($asked['wrong'] ?? '') !== '' && isset($asked['named'])) {
                $passwords = $tally['triedFor'][$asked['named']] ?? [];
                self::remember($passwords, $asked['wrong'], $at);
                self::remember($tally['triedFor'], $asked['named'], $passwords);
            }
            if (!$asked['bare'] && ($tally['refused'][$shape][1] ?? false)) {
                // It came back with a sign-in, as it was told to.
                unset($tally['refused'][$shape], $tally['records'][$shape]);
            }
            switch ($counts) {
                case 'signIns':
                    $tally['signIns'] = array_slice(array_merge(array_values($tally['signIns']), [$at]), -100);
                    break;
                case 'records':
                case 'lookedUp':
                    $noteRecord($counts);
                    break;
                case 'missing':
                case 'missingPages':
                    self::remember($tally[$counts], $address, $at);
                    break;
                case 'unknown':
                    self::remember($tally['unknown'], $unknown, $at);
                    break;
                case 'ranOut':
                    self::remember($tally['ranOut'], Given::inBrief($unknown), $at, self::RUN_OUT_AT_ONCE);
                    break;
                case 'refused':
                    self::remember($tally['refused'], $shape, [$at, $asked['bare'], $asked['isChallenge'] && $asked['bare']]);
                    // A system that brings two others alike asks for a thousand things by their numbers, before it makes those that are missing. Where a website says "you may not" of
                    // what is not there, all of them are one address.
                    if ($record !== '' && !($status === 403 && $asked['isSystems'])) {
                        $noteRecord('records');
                    }
                    break;
                case 'rejected':
                    self::remember($tally['rejected'], $shape, $at);
                    break;
                case '':
                    if ($status >= 200 && $status < 400) {
                        if ($signingIn) {
                            $tally['signedIn'] = array_slice(array_merge(array_values($tally['signedIn']), [$at]), -20);
                        } else {
                            self::remember($tally['served'], $shape, $at);
                            if ($record !== '') {
                                $noteRecord('given');
                                // Where it is counted how many it may be given, only what it was handed counts: whoever has one already is told that nothing is new.
                                isset($asked['mostGiven']) && $status < 300 && $noteRecord('handed');
                            }
                        }
                    }
            }
            if (isset($asked['shows'])) {
                [$shows, $isKnown, $isAnswered] = $asked['shows'];
                [, $times, $wasKnown, $answers, $first] = $tally['shows'][$shows] ?? [0, 0, false, 0, $at];
                self::remember($tally['shows'], $shows, [$at, $times + 1, $wasKnown || $isKnown, $answers + ($isAnswered ? 1 : 0), $first]);
            }
            $isCounted && $asked['mark'] !== '' && self::remember($tally['refusedWith'], $asked['mark'], $at);
            foreach ($beside as $one) {
                self::remember($tally['beside'], $one, $at);
            }
            return array_filter($tally);
        }, self::keptFor(self::weighed($this->store->get("t-$visitor") ?? [], $asked['gives'], $at)));

        $usual = Rules::current()->$whose;
        $tally = self::pruned($tally, $at);
        // What an old app asks for beside what is there still, and whoever shows a sign-in, is noted for longer.
        $isAtHome = !$asked['bare'] || array_filter(array_keys($tally['served']), [Signs::class, 'isApi']) !== [];
        foreach ($isAtHome && $api && ($isCounted || count($tally['served']) === 1) ? array_keys($tally['missing']) : [] as $gone) {
            $this->noteHabit(self::inShort($whose, self::MISSING . $gone), $from, $at);
        }
        $tally['refused'] = array_filter($tally['refused'], static function (array $entry) use ($at): bool {
            return !($entry[2] ?? false) || $at - $entry[0] >= self::TO_COME_BACK;
        });
        $isHarvest = isset($asked['mostGiven']) && $status >= 200 && $status < 300 && count($tally['handed'][$shape] ?? []) >= $asked['mostGiven'];
        $ones = ($asked['isOnes'] ?? false) ? ['isProgram' => $whose === 'enough', 'isAnApps' => $asked['isAnApps']] : null;
        unset($this->grounds[$visitor]);
        $isPeoples = $whose === 'people';
        if (self::verdict($tally, $usual, $asked['suspect'], $asked['hasKey'], $isHarvest, $isPeoples, $ones) === null) {
            return null;
        }
        // It adds up. Once more, without every address that has since turned out to be how the website treats everybody.
        foreach (['missing' => 'missing', 'missingPages' => 'missing', 'refused' => 'refused'] as $kind => $as) {
            $tally[$kind] = $this->stillOdd($tally[$kind], $whose, $as, $at);
        }
        $sign = self::verdict($tally, $usual, $asked['suspect'], $asked['hasKey'], $isHarvest, $isPeoples, $ones, $because);
        if ($because !== null) {
            [$told, $least, $mayBeThere] = $because;
            $this->grounds[$visitor] = ['of' => array_combine(array_map(static function (string $what) use ($whose): string {
                return self::inShort($whose, $what);
            }, $told), array_map(static function (string $what) use ($mayBeThere): string {
                return $mayBeThere && strncmp($what, self::MISSING, strlen(self::MISSING)) === 0 ? Signs::doorNamed(substr($what, strlen(self::MISSING))) : '';
            }, $told)), 'least' => $least];
        }
        return $sign;
    }
}
