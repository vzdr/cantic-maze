<?php
// What the website gives to whom. The same as given.ts of the JavaScript plugin.
//
// Most of what is stolen from websites is not broken out of them. It is given to whoever asks: an address
// that hands out every customer, because somebody forgot to ask who is asking. The first request to such an
// address has no trick in it, and works. What tells it from an ordinary one is what comes back, and how
// that address is used by everybody else.
//
// So this file keeps, for each address of the website, how it is used: whether the people who come by it in
// their browsers are signed in. Many a website gives everybody a cookie, so only a sign-in counts for that which the website
// goes by. It keeps which addresses something that hunts was at. Those are on guard for a day, whoever comes next and
// under whatever name, but never where people who are not signed in were given something before: a list that is for
// everybody stays so, however many hunt there. And it goes by what the owner said of an address: that it is meant to be open,
// or that it is to be shut.
//
// A list that is named for people or their orders, and that nobody in a browser was given any of in the week or more since the plugin came, is one that the website forgot,
// more often than a new page. So it is shut first, and its owner is asked. A word of theirs opens it, and so do the first three people who come by it.
//
// Whether somebody is signed in nobody can see from outside: anybody can write a sign-in down. So this file also keeps
// what the website itself says of one. It gave something to that sign-in where it turns away whoever shows none, so it knows
// it. Or it said that it does not. Where neither has happened a person in a browser is taken at their word.
//
// An address stands here without what stands for one record in it (Signs::doorNamed). Of its visitors nothing is
// kept but three letters, which about a million networks share, and only until three visitors are known. In PHP
// every request is a process of its own, so what is kept is written down, and only where it is news: at an
// address that three visitors came by, not again for a day. Which sign-ins the website knows is only written
// down of tools. Of an app's there are only a few letters for ten minutes (Scales.php), to tell whether it shows several
// people's: then it is a server of the website's own. And of a person's nothing is, but for an hour that the website said no
// to it: whether the website goes by it is seen while it answers them, and forgotten. Only where somebody was refused something, or is held for that,
// a few letters stand for the sign-in that they showed: so nobody pays for a colleague with the same browser (Decoy::mayComeBack).

namespace Cantic\Decoy;

final class Given
{
    /** What visitors from so many networks did at an address within a day is how it is used. */
    private const USUAL_VISITORS = 3;
    private const DAY = 86400;
    private const HOUR = 3600;
    /** A small website has pages that somebody opens once in some days. */
    private const WEEK = 7 * self::DAY;
    /**
     * A program that is given something under so many different sign-ins within a day, each of which the website knows, asks on behalf of so many
     * people. So it does where nobody can tell whether it knows them, once there are more, each of them shown again: one that was guessed is not.
     */
    private const RELAYED = 3;
    private const RELAYED_FOR_ALL_WE_KNOW = 5;
    private const MOST_SHOWN = 64;
    /** A sign-in that the website answered so often is somebody's. */
    public const ANSWERED_ENOUGH = 20;
    /** How long it is known how an address answers whoever shows nothing, that the website knows a sign-in, and that a program asks on behalf of many. */
    private const MONTH = 30 * 86400;
    /** So many things with names of their own make a shelf. */
    private const ON_A_SHELF = 3;
    /** Of so many folders it is known what stands in them. All of it is in one file, and that is read with every page. */
    private const MOST_SHELVES = 100;
    /** Of so many questions at one address it is known how they are answered. A question is what the address was asked with, by the names of that. */
    private const MOST_QUESTIONS = 20;
    /** So long the website's word stands that it knows no such sign-in, and so often it is written down anew while it goes on saying so. */
    private const UNKNOWN_FOR = self::HOUR;
    private const UNKNOWN_AGAIN = 600;
    /** How long a program of the website's own is known after it last came. */
    private const KNOWN_FOR = 365 * 86400;
    /** The most of one kind that is kept in the one file that goes for the whole website, and of so many networks a program is known that it came from. */
    private const MOST = 300;
    private const MOST_NETWORKS = 8;

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;
    /**
     * @var callable(): (array<string, mixed>|null) What the service hands out of this with its list, or null from one that knows
     * nothing of it: open and shut are what the owner said, leaky the addresses that gave such things to somebody who was not signed
     * in, fresh those among them of which that is known for less than a day, used those that gave them to somebody in a browser, guarded
     * those that something hunted at, callers the programs of the website's own by the plugin's names for them, relays those that ask on
     * behalf of many visitors, knows whether it is known by now which those are, settled whether somebody has looked for a week, so that an address
     * where nobody was given anything is one that nobody uses, and knowsOver whether the service knows of somebody who was let go because the website had a
     * bad moment: one from before refuses whatever it does not know.
     */
    private $handed;

    public function __construct(Store $store, callable $now, callable $handed)
    {
        [$this->store, $this->now, $this->handed] = [$store, $now, $handed];
    }

    private static function called(string $kind, string $what): string
    {
        return "$kind-" . substr(hash('sha256', $what), 0, 20);
    }

    /** Whether the service says so of an address, or of a program. */
    private function isHanded(string $list, string $what): bool
    {
        return isset((($this->handed)() ?? [])[$list][$what]);
    }

    // ---- what so many did is usual

    /** Whether it says anything new that one of them did a thing: what is kept of that is who did it lately, and once those are enough only until when that counts. */
    private static function isNews(array $kept, string $whose, int $now): bool
    {
        return ($kept['until'] ?? 0) <= $now && $now - ($kept['by'][$whose] ?? 0) >= self::HOUR;
    }

    private static function noted(array $kept, string $whose, int $now): array
    {
        if (($kept['until'] ?? 0) > $now) {
            return $kept;
        }
        $by = [$whose => $now] + array_filter($kept['by'] ?? [], static function ($when) use ($now) {
            return $now - $when <= self::DAY;
        });
        return count($by) < self::USUAL_VISITORS ? ['by' => $by] : ['until' => $now + self::DAY];
    }

    // ---- how an address is used

    /**
     * What is kept of an address: when it last gave something, how it answered whoever showed nothing, by which networks people come, for each way to
     * use it, since when some of them are signed in, when somebody last came who is not, who of those was turned back, and when its owner was told of that.
     */
    private function of(string $address): array
    {
        return $this->store->get(self::called('e', $address)) ?? [];
    }

    private function keepOf(string $address, callable $change): void
    {
        $this->store->change(self::called('e', $address), $change, self::MONTH);
        $this->begin();
    }

    /** Whether something was noted of an address within so many seconds. It is not noted again within a day. */
    private function isNoted(string $address, string $what, int $within = self::DAY): bool
    {
        return ($this->now)() - ($this->of($address)[$what] ?? 0) < $within;
    }

    /** So few letters stand for no network. */
    private static function ofNetwork(string $network): string
    {
        return substr($network, 0, 3);
    }

    /**
     * Notes that somebody was given something at an address, and how, where that is a person in a browser: "signed in" and "not signed
     * in" where that is certain, and "given" for somebody who is not and was given what is said of people. network is the plugin's own
     * name for the one they came from.
     */
    public function gave(string $address, string $how = '', string $network = ''): void
    {
        [$now, $network, $kept] = [($this->now)(), self::ofNetwork($network), $this->of($address)];
        // One who is not signed in says enough for a month, whoever that was.
        $isNews = $how === 'not signed in' ? !$this->isNoted($address, $how) : $how !== '' && self::isNews($kept[$how] ?? [], $network, $now);
        if ($isNews || !$this->isNoted($address, 'there')) {
            $this->keepOf($address, static function (array $kept) use ($how, $network, $now): array {
                $noted = $how === '' ? [] : [$how => $how === 'not signed in' ? $now : self::noted($kept[$how] ?? [], $network, $now)];
                return ['there' => $now] + $noted + $kept + ($how === 'signed in' ? ['since' => $now] : []);
            });
        }
    }

    /**
     * Notes that somebody in a browser was turned back at an address who is not signed in. So many different people do not all come by mistake, also
     * where they come one a day, as on a small website: from then on what is there is for everybody.
     */
    private function turnsBack(string $address, string $network): void
    {
        [$now, $network, $lately] = [($this->now)(), self::ofNetwork($network), array_filter($this->of($address)['turned back'] ?? [], function (int $when): bool {
            return ($this->now)() - $when < self::MONTH;
        })];
        if ($now - ($lately[$network] ?? 0) < self::DAY) {
            return;
        }
        $lately = [$network => $now] + $lately;
        $isEnough = count($lately) >= self::USUAL_VISITORS;
        $this->keepOf($address, static function (array $kept) use ($lately, $isEnough, $now): array {
            return ['turned back' => $isEnough ? [] : $lately] + ($isEnough ? ['not signed in' => $now] : []) + $kept;
        });
        $isEnough && $this->keep(['used' => [$address => $now]]);
    }

    /** Whether an address gave something lately: for a day at least after the last time. */
    public function isThere(string $address): bool
    {
        return $this->isNoted($address, 'there', 2 * self::DAY);
    }

    /** Whether anybody was given something there within a month: what a partner fetches once a night was there yesterday, also on the day on which it is switched off. */
    public function isSeenThere(string $address): bool
    {
        return $this->isNoted($address, 'there', self::MONTH);
    }

    /** Notes that something worked at an address, by its method, whoever did it. That something can be read there may be noted already (gave). */
    public function worked(string $address, string $method): void
    {
        $now = ($this->now)();
        $this->isNoted($address, $method) || ($method === 'GET' && $this->isNoted($address, 'there')) || $this->keepOf($address, static function (array $kept) use ($method, $now): array {
            return [$method => $now] + $kept;
        });
    }

    /** Whether something is known to work at an address: for a day at least after the last time. */
    public function works(string $address, string $method): bool
    {
        return $this->isNoted($address, $method, 2 * self::DAY) || ($method === 'GET' && $this->isThere($address));
    }

    /** Whether an address is used like that by the people who come by it in their browsers. */
    private function isUsual(string $address, string $how): bool
    {
        return ($this->of($address)[$how]['until'] ?? 0) > ($this->now)();
    }

    /**
     * Whether the people who come by an address are all signed in: several of them, for a day, and nobody else in a month. Where three patients are the
     * first to look at a list of clinics it is not theirs yet. And where others are turned back one after the other it was not theirs after all.
     */
    private function isTheirs(string $address): bool
    {
        $now = ($this->now)();
        return $this->isUsual($address, 'signed in') && $now - ($this->of($address)['since'] ?? $now) >= self::DAY && !$this->isNoted($address, 'not signed in', self::MONTH);
    }

    /** Whether people who are not signed in are given such things there on the website's own pages. */
    public function isForEverybody(string $address): bool
    {
        return $this->isHanded('open', $address) || $this->isUsual($address, 'given');
    }

    // ---- whom the website knows

    /** Notes that somebody who showed nothing was turned away at an address, or was given something. what is the address with the names of what it was asked with. */
    public function refuses(string $address, string $what): void
    {
        $this->noteAnswer($address, 'refuses', $what);
    }

    public function givesAnybody(string $address, string $what): void
    {
        $this->noteAnswer($address, 'gives', $what);
    }

    private static function question(string $what): string
    {
        return substr(hash('sha256', $what), 0, 10);
    }

    private function noteAnswer(string $address, string $how, string $what): void
    {
        [$now, $question] = [($this->now)(), self::question($what)];
        if ($now - ($this->of($address)[$how][$question] ?? 0) >= self::DAY) {
            $this->keepOf($address, static function (array $kept) use ($how, $question, $now): array {
                return [$how => array_slice([$question => $now] + ($kept[$how] ?? []), 0, self::MOST_QUESTIONS, true)] + $kept;
            });
        }
    }

    /** Whether an address answered whoever showed nothing in this way, when it was asked for the same. */
    private function answers(string $address, string $how, string $what): bool
    {
        return ($this->now)() - ($this->of($address)[$how][self::question($what)] ?? 0) < self::MONTH;
    }

    /** Whether somebody who showed nothing was given something there. */
    public function isGivenAnybody(string $address, string $what): bool
    {
        return $this->answers($address, 'gives', $what);
    }

    /** Whether an address turns away whoever shows nothing, and so says itself who somebody is. Where some of it is for everybody and some is not, being given something says nothing. */
    public function asksWho(string $address, string $what): bool
    {
        return $this->answers($address, 'refuses', $what) && !$this->isGivenAnybody($address, $what);
    }

    /**
     * Notes that somebody who showed nothing was given something by its name. Where several such things stand beside each other whoever asks for one more looks
     * a thing up, and walks nowhere (isAShelf). Of a folder is kept until when that stands, and the first names in it for as long as there are not enough of
     * them. One that people come by has enough within a day, and one that has not makes room for another.
     */
    public function putsOn(string $shelf, string $name): void
    {
        [$now, $folder, $called] = [($this->now)(), self::question($shelf), self::question($name)];
        $stands = static function (array $one) use ($now): bool {
            return $one[0] > $now;
        };
        $kept = array_filter($this->store->get('shelves') ?? [], $stands);
        if (isset($kept[$folder]) ? count($kept[$folder]) === 1 || in_array($called, $kept[$folder], true) : count($kept) >= self::MOST_SHELVES) {
            return;
        }
        $this->store->change('shelves', static function (array $kept) use ($now, $folder, $called, $stands): array {
            $kept = array_filter($kept, $stands);
            $names = array_unique(array_merge(array_slice($kept[$folder] ?? [], 1), [$called]));
            return [$folder => count($names) >= self::ON_A_SHELF ? [$now + self::MONTH] : array_merge([$now + self::DAY], $names)] + $kept;
        }, self::MONTH);
    }

    public function isAShelf(string $shelf): bool
    {
        $kept = ($this->store->get('shelves') ?? [])[self::question($shelf)] ?? [];
        return count($kept) === 1 && $kept[0] > ($this->now)();
    }

    /**
     * Notes that a sign-in was given something, and says whether the website knows it: by this, where it turns away whoever shows none,
     * or from before, or because the website says so itself (isSure). It is known for as long as it is used. isKept is whether that is
     * written down: of a tool, for nobody asks it of anybody else's.
     */
    public function takes(string $address, string $what, string $signIn, bool $isKept, bool $isSure = false): bool
    {
        if (!$isSure && !$this->asksWho($address, $what) && !$this->isKnown($signIn)) {
            return false;
        }
        [$now, $name] = [($this->now)(), self::called('k', $signIn)];
        if ($isKept && $now - ($this->store->get($name)['at'] ?? 0) >= self::DAY) {
            $this->store->put($name, ['at' => $now], self::MONTH);
        }
        $this->hears($signIn);
        return true;
    }

    /** Notes that the website said it knows no such sign-in. */
    public function turnsAway(string $signIn): void
    {
        [$now, $name] = [($this->now)(), self::called('u', $signIn)];
        $this->isKnown($signIn) && $this->store->forget(self::called('k', $signIn));
        if ($now - ($this->store->get($name)['at'] ?? 0) >= self::UNKNOWN_AGAIN) {
            $this->store->put($name, ['at' => $now], self::UNKNOWN_FOR);
        }
    }

    /** Notes that the website took something from a sign-in: whoever has just signed in may show what a guest showed before. */
    public function hears(string $signIn): void
    {
        $this->isUnknown($signIn) && $this->store->forget(self::called('u', $signIn));
    }

    public function isKnown(string $signIn): bool
    {
        return $signIn !== '' && $this->store->get(self::called('k', $signIn)) !== null;
    }

    public function isUnknown(string $signIn): bool
    {
        return $signIn !== '' && $this->store->get(self::called('u', $signIn)) !== null;
    }

    /** Notes that a program has just signed in from a network, with a name and a password. What it shows there within a day is a person's then, and not the key that a system has had for years. */
    public function signsIn(string $network, string $program): void
    {
        [$now, $lately] = [($this->now)(), $this->signedInFrom($network)];
        if ($now - ($lately[$program] ?? 0) >= self::HOUR) {
            $this->store->put("i-$network", array_slice([$program => $now] + $lately, 0, self::MOST_NETWORKS, true), self::DAY);
        }
    }

    /** @return array<string, int> The programs that have signed in from a network within a day, each with when. */
    private function signedInFrom(string $network): array
    {
        return array_filter($this->store->get("i-$network") ?? [], function (int $when): bool {
            return ($this->now)() - $when < self::DAY;
        });
    }

    /** Whether a program has just signed in from a network, or any did there. */
    public function hasSignedIn(string $network, ?string $program = null): bool
    {
        $lately = $this->signedInFrom($network);
        return $program === null ? $lately !== [] : isset($lately[$program]);
    }

    /**
     * What is known of a sign-in that a tool shows, by the plugin's own name for it: how often the website answered it, and since when. Of a system's
     * key that says enough before anybody has seen whether the website asks for one. count leaves out where it answers everybody: what is given
     * there says nothing of a sign-in.
     *
     * @return array{count: int, inAll: int, first: int, at: int}
     */
    public function answeredTo(string $signedIn): array
    {
        return ($this->store->get("n-$signedIn") ?? []) + ['count' => 0, 'inAll' => 0, 'first' => 0, 'at' => 0];
    }

    /** Notes that the website answered such a one, and whether it answers everybody there. It is counted until that is enough, and then noted once a day. */
    public function answersTo(string $signedIn, bool $isEverybodys): void
    {
        [['count' => $count, 'inAll' => $inAll, 'first' => $first, 'at' => $at], $now] = [$this->answeredTo($signedIn), ($this->now)()];
        if ($inAll < self::ANSWERED_ENOUGH || (!$isEverybodys && $count < self::ANSWERED_ENOUGH) || $now - $at >= self::DAY) {
            $this->store->put("n-$signedIn", ['count' => $count + ($isEverybodys ? 0 : 1), 'inAll' => $inAll + 1, 'first' => $first ?: $now, 'at' => $now], self::MONTH);
        }
    }

    /** As much of what stands for a sign-in as is enough to tell a few dozen of them from each other. */
    public static function inBrief(string $signIn): string
    {
        return substr($signIn, 0, 5);
    }

    /** Whether a program shows several people's sign-ins: a server of the website's own, that asks on behalf of its visitors. Each of those is one visitor then. */
    public function isRelay(string $program): bool
    {
        return $this->isNotedAs('until', $program) || $this->isHanded('relays', $program);
    }

    /** Whether the website knows several of the sign-ins that it shows. Only then is it taken at its word for one that is new: anybody can make up five and show each of them twice. */
    public function isVouchedFor(string $program): bool
    {
        return $this->isNotedAs('vouched', $program) || $this->isHanded('relays', $program);
    }

    /** Whether that was seen here, and not only by another copy of the plugin. */
    private function isNotedAs(string $as, string $program): bool
    {
        return (($this->store->get("r-$program") ?? [])[$as] ?? 0) > ($this->now)();
    }

    /**
     * Notes that a program showed a sign-in and was not turned away for it, and says whether it is seen here to ask on behalf of many whom
     * the website knows. shows is a few letters that stand for that one, and whether the website knows it, and lately what the same program
     * showed within the last minutes, this one with it (Scales::shownBy). isTool is whether it goes by the name of one that is run on servers.
     *
     * @param array{0: string, 1: bool} $shows
     */
    public function shows(string $program, array $shows, array $lately, bool $isTool): bool
    {
        [[$signIn, $isKnown], $now, $name] = [$shows, ($this->now)(), "r-$program"];
        $kept = $this->store->get($name) ?? [];
        if ($this->isNotedAs('vouched', $program)) {
            // It stays one for as long as it comes.
            $until = $now + self::MONTH;
            $kept['vouched'] < $until - self::DAY && $this->store->put($name, ['until' => $until, 'vouched' => $until], self::MONTH);
            return true;
        }
        [$when, $times, $wasKnown] = $kept['shown'][$signIn] ?? [0, 0, false];
        // An app is somebody's own, and shows theirs and no other: of those nothing is written down here.
        $isOnlyOne = $kept === [] && !$isTool && !$this->isRelay($program) && array_diff_key($lately, [$signIn => true]) === [];
        if ($isOnlyOne || ($now - $when < self::HOUR && $times > 1 && ($wasKnown || !$isKnown))) {
            return false;
        }
        // What a program showed counts for a day. That it asks on behalf of many is known for a month.
        $kept = $this->store->change($name, static function (array $kept) use ($signIn, $isKnown, $lately, $now): array {
            $shown = array_filter($kept['shown'] ?? [], static function (array $one) use ($now): bool {
                return $now - $one[0] < self::DAY;
            });
            [, $times, $wasKnown] = $shown[$signIn] ?? [0, 0, false];
            $times = isset($shown[$signIn]) ? $times + 1 : ($lately[$signIn][1] ?? 1);
            unset($shown[$signIn]);
            $shown = array_slice([$signIn => [$now, $times, $wasKnown || $isKnown]] + $shown + $lately, 0, self::MOST_SHOWN, true);
            if (count(array_filter(array_column($shown, 2))) >= self::RELAYED) {
                return ['until' => $now + self::MONTH, 'vouched' => $now + self::MONTH];
            }
            $again = count(array_filter(array_column($shown, 1), static function (int $times): bool {
                return $times > 1;
            }));
            return ['until' => $again >= self::RELAYED_FOR_ALL_WE_KNOW ? $now + self::MONTH : $kept['until'] ?? 0, 'shown' => $shown];
        }, self::DAY);
        $kept['until'] > $now && $this->store->put($name, $kept, self::MONTH);
        return $this->isNotedAs('vouched', $program);
    }

    // ---- the few addresses that give away what they should not, and those that something hunted at

    /**
     * What goes for the whole website: since when all this is looked at, the addresses that gave such things to somebody who was not
     * signed in, each with since when and when last, when each of them last did to somebody in a browser, until when each address on
     * guard is, and the programs that were given such things, each with when first, when last, and a few letters of the networks they came from.
     */
    private function doors(): array
    {
        return ($this->store->get('doors') ?? []) + ['began' => 0, 'leaky' => [], 'used' => [], 'guarded' => [], 'callers' => []];
    }

    /** @param array<string, mixed> $changes what is put into one or more of its lists */
    private function keep(array $changes): void
    {
        $now = ($this->now)();
        $this->store->change('doors', static function (array $kept) use ($changes, $now): array {
            $anew = ['began' => $kept['began'] ?? $now];
            foreach (['leaky' => self::MONTH, 'used' => self::MONTH, 'guarded' => 0, 'callers' => self::KNOWN_FOR] as $list => $stands) {
                $all = array_filter(($changes[$list] ?? []) + ($kept[$list] ?? []), static function ($when) use ($now, $stands): bool {
                    return (is_array($when) ? $when[1] : $when) + $stands > $now;
                });
                // What was noted last stands first.
                $anew[$list] = array_slice($all, 0, self::MOST, true);
            }
            return $anew;
        }, self::KNOWN_FOR);
    }

    /** Notes when all this began to be looked at, once. */
    public function begin(): void
    {
        if ($this->doors()['began'] === 0) {
            $this->keep([]);
        }
    }

    /** Puts an address on guard for a day. Returns whether it was not before. */
    public function guard(string $address): bool
    {
        [$until, $isNews] = [($this->now)() + self::DAY, !$this->isGuarded($address)];
        if (($this->doors()['guarded'][$address] ?? 0) < $until - self::HOUR) {
            $this->keep(['guarded' => [$address => $until]]);
        }
        return $isNews;
    }

    public function isGuarded(string $address): bool
    {
        return ($this->doors()['guarded'][$address] ?? 0) > ($this->now)() || $this->isHanded('guarded', $address);
    }

    /** Whether somebody in a browser was given such things at an address without being signed in, here or by another copy of the plugin. */
    private function isSeen(string $address): bool
    {
        return ($this->doors()['used'][$address] ?? 0) + self::MONTH > ($this->now)() || $this->isHanded('used', $address);
    }

    /** Whether all this has been looked at here for so many seconds. */
    private function hasLooked(int $for): bool
    {
        $began = $this->doors()['began'];
        return $began > 0 && ($this->now)() - $began >= $for;
    }

    /** Whether it is certain that nobody in a browser was ever given such things at an address without being signed in: whoever would know that has been there for a day. */
    private function isUnused(string $address): bool
    {
        return !$this->isSeen($address) && ($this->hasLooked(self::DAY) || ($this->isHanded('leaky', $address) && !$this->isHanded('fresh', $address)));
    }

    /**
     * Whether nobody in a browser was ever given such things there, as far as that is known for certain, and nobody has looked at what it says today: for a week
     * somebody has looked, here or on another copy of the website. Only asked of lists of people (Signs::isAListOfPeople): on many a website each page has a name of
     * its own, and somebody is always the first. what is the address with the names of what it was asked with.
     */
    public function isNew(string $address, string $what): bool
    {
        return !$this->isSeen($address) && ($this->hasLooked(self::WEEK) || (($this->handed)()['settled'] ?? false)) && $this->store->get(self::called('l', $what)) === null;
    }

    /** Whether what an address gives is for nobody who is not signed in: the owner said so, the people who come by it all are, or it is on guard and nobody else ever came by it. */
    public function isWatched(string $address): bool
    {
        return $this->isHanded('shut', $address) || $this->isTheirs($address) || ($this->isGuarded($address) && $this->isUnused($address));
    }

    /** Whether an address gave such things to somebody who was not signed in, or its owner had to shut it. Showing a sign-in there says nothing by itself. */
    public function isOpen(string $address): bool
    {
        return ($this->doors()['leaky'][$address][1] ?? 0) + self::MONTH > ($this->now)() || $this->isHanded('leaky', $address) || $this->isHanded('shut', $address);
    }

    /**
     * The addresses that gave such things to somebody who was not signed in, the latest first, and those the owner said something of. For each who is given them
     * now: "open" and "shut" where the owner said so, "learning" while everybody is, because nobody knows yet which programs are the website's own, "everybody"
     * where people are in their browsers, "nobody" where nobody is who is not signed in, and otherwise "browsers", and the programs that were there while it was learnt.
     *
     * @return array<string, string>
     */
    public function doorsNow(): array
    {
        [$handed, $lately] = [($this->handed)() ?? [], array_filter($this->doors()['leaky'], function (array $when): bool {
            return $when[1] + self::MONTH > ($this->now)();
        })];
        $isLearnt = $handed['knows'] ?? $this->hasLooked(self::DAY);
        $isSettled = $this->hasLooked(self::WEEK) || ($handed['settled'] ?? false);
        $now = [];
        foreach (array_keys($lately + ($handed['leaky'] ?? []) + ($handed['shut'] ?? []) + ($handed['open'] ?? [])) as $address) {
            if ($this->isHanded('open', $address) || $this->isHanded('shut', $address)) {
                $now[$address] = $this->isHanded('open', $address) ? 'open' : 'shut';
            } elseif ($this->isForEverybody($address)) {
                $now[$address] = 'everybody';
            } elseif ($this->isWatched($address) || ($isSettled && !$this->isSeen($address) && Signs::isAListOfPeople($address))) {
                $now[$address] = 'nobody';
            } else {
                $now[$address] = $isLearnt ? 'browsers' : 'learning';
            }
        }
        return $now;
    }

    /** What is known of a program that was given such things: when first, when last, and from which networks. */
    private function callerOf(string $caller): array
    {
        return ($this->doors()['callers'][$caller] ?? []) + [0, 0, []];
    }

    /** Whether a program is one of the website's own: it came again after an hour, or it comes from the same place as before, as something does that runs once a night. */
    private function isOwn(string $caller, string $network): bool
    {
        [$first, $last, $networks] = $this->callerOf($caller);
        return $last - $first >= self::HOUR || in_array(self::inBrief($network), $networks, true) || $this->isHanded('callers', $caller);
    }

    /** Notes that a program came by such an address that shows who it is, or that nobody could tell yet: it is one of the website's own, also once nobody remembers that. */
    public function comesBy(string $caller, string $network): void
    {
        [[$first, $last, $networks], $now, $network] = [$this->callerOf($caller), ($this->now)(), self::inBrief($network)];
        $isNews = $last === 0 || !in_array($network, $networks, true) || ($last - $first >= self::HOUR ? $now - $last >= self::DAY : $now - $first >= self::HOUR);
        if ($isNews) {
            $networks = array_slice(array_values(array_unique(array_merge($networks, [$network]))), -self::MOST_NETWORKS);
            $this->keep(['callers' => [$caller => [$first ?: $now, $now, $networks]]]);
        }
    }

    // ---- what goes out

    /** Whether what an address gives to somebody who is not signed in is to be looked at before it goes out. what is the address with the names of what it was asked with. */
    public function isToBeLookedAt(string $address, string $what, bool $isTool): bool
    {
        return !$this->isHanded('open', $address) && ($isTool || $this->isWatched($address) || !$this->wasClean($what));
    }

    /** Whether there was nothing of the kind in what somebody was given within the last hour. */
    private function wasClean(string $what): bool
    {
        return ($this->now)() - ($this->store->get(self::called('l', $what))['at'] ?? 0) < self::HOUR;
    }

    /** Notes that there was nothing of the kind in it. One more of its answers is looked at once an hour. Nobody waits for that: an address where there was nothing is no new one for a day. */
    public function isClean(string $what): void
    {
        $this->wasClean($what) || $this->store->put(self::called('l', $what), ['at' => ($this->now)()], self::DAY);
    }

    /** Notes that the owner is told that something is kept back at a new address, in the website's own log. Returns whether they were not before. */
    public function tell(string $address): bool
    {
        [$isNews, $now] = [!$this->isNoted($address, 'told', self::MONTH), ($this->now)()];
        $isNews && $this->keepOf($address, static function (array $kept) use ($now): array {
            return ['told' => $now] + $kept;
        });
        return $isNews;
    }

    /**
     * Whether something of the kind is kept back from somebody who is not signed in. Where it is not, that they were given it is
     * noted. isTool is whether that is a program that somebody runs by hand, isNew whether the address was new when they asked, showsSignIn whether it
     * shows a sign-in that nobody has said anything of yet, caller the plugin's own name for such a one there, and network the one for where it came from.
     */
    public function keeps(string $address, bool $isTool, bool $isNew, bool $showsSignIn, string $caller, string $network): bool
    {
        [$now, $doors, $isShut] = [($this->now)(), $this->doors(), $this->isHanded('shut', $address)];
        [$since, $last] = $doors['leaky'][$address] ?? [$now, 0];
        if ($now - $last >= self::DAY) {
            $this->keep(['leaky' => [$address => [$since, $now]]]);
        }
        // People who are not signed in are given it on the website's own pages: then it is there for everybody.
        if (!$isShut && $this->isForEverybody($address)) {
            return false;
        }
        if (!$isTool) {
            if ($this->isWatched($address) || $isNew) {
                $isShut || $this->turnsBack($address, $network);
                return true;
            }
            $this->gave($address, 'given', $network);
            if ($now - ($doors['used'][$address] ?? 0) >= self::DAY) {
                $this->keep(['used' => [$address => $now]]);
            }
            return false;
        }
        if (!$showsSignIn && $isShut) {
            return true;
        }
        // A program of the website's own asks as it always did, and comes again: by the hour, or once a night from the same place. Which those
        // are nobody knows in the first day. And one that shows a sign-in, a system with a key say, nobody looked at until it was
        // known that this address asks for none.
        $isOld = $now - $since >= self::DAY || (($isShut || $this->isHanded('leaky', $address)) && !$this->isHanded('fresh', $address));
        $isLearnt = ($this->handed)()['knows'] ?? $this->hasLooked(self::DAY);
        if (($showsSignIn ? $isOld : $isLearnt) && !$this->isOwn($caller, $network)) {
            return true;
        }
        $this->comesBy($caller, $network);
        return false;
    }
}
