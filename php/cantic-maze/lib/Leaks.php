<?php
// What must not get out to a visitor that is held, even where the website shows it to anyone. The
// same as leaks.ts of the JavaScript plugin.
//
// The last part of this file is for somebody who is not held, and not signed in either: some of what the
// website gives such a one by mistake it gives to nobody on purpose (Given.php). Whoever is signed in is given
// what the website gives them, and nobody looks at that.

namespace Cantic\Maze;

final class Leaks
{
    public const LOOKED_THROUGH = 524288;
    private const MOST_PLACES = 5000;

    public static function isText(string $type): bool
    {
        return preg_match(Rules::current()->leaks['read'], trim($type)) === 1;
    }

    /** Whether an email address is the website's own, or one that stands for nobody. */
    private static function isNobodys(string $host, string $own): bool
    {
        $plain = strtolower($host);
        $site = (string) preg_replace('/:\d+$/D', '', (string) preg_replace('/^www\./', '', strtolower($own)));
        $endsWith = static function (string $text, string $end): bool {
            return $end !== '' && substr($text, -strlen($end)) === $end;
        };
        return $plain === $site || $endsWith($plain, ".$site") || $endsWith($site, ".$plain")
            || preg_match('/(?:^|\.)(?:example\.(?:com|org|net)|example|test|invalid|localhost|sentry\.io|schema\.org|w3\.org)$/D', $plain) === 1
            || preg_match('/\.(?:png|jpe?g|gif|svg|webp|avif|css|js|mjs|cjs|ts|map|json|html?|woff2?|mp4|webm|pdf)$/D', $plain) === 1;
    }

    /** @return \Generator<array{0: string, 1: string, 2: int}> The email addresses in a text, one after another, each with its host and where it begins. It goes from one @ to the next, and looks only around each. */
    private static function emailsIn(string $text): \Generator
    {
        $at = strpos($text, '@');
        for ($places = 0; $at !== false && $places < self::MOST_PLACES; $places++, $at = strpos($text, '@', $at + 1)) {
            $before = substr($text, max(0, $at - 64), min(64, $at));
            $isOne = preg_match('/[a-z0-9._%+-]{1,64}$/iD', $before, $name) === 1 && preg_match('/^[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,5}/i', substr($text, $at + 1, 199), $where) === 1;
            // "vue@3.4.21" is a program, and "gloves@2x.avif" a picture.
            if ($isOne && preg_match('/\.[a-z]{2,24}$/iD', $where[0]) === 1 && preg_match('/^\d+(?:\.\d+)*(?:x|-|\.|$)/iD', $where[0]) !== 1) {
                yield [strtolower("$name[0]@$where[0]"), $where[0], $at - strlen($name[0])];
            }
        }
    }

    /** Whether an answer is a page: written out, or as the pages of some websites fetch one another. */
    public static function isPage(string $type): bool
    {
        return preg_match('~\bhtml\b|^text/x-component\b~i', trim($type)) === 1;
    }

    /** Whether an answer goes on for as long as somebody listens. */
    public static function isStream(string $type): bool
    {
        return preg_match('~^(?:text/event-stream|multipart/x-mixed-replace)\b~i', trim($type)) === 1;
    }

    /**
     * Whether an answer of the website's holds something that a held visitor must not get. isPublic is
     * whether the website's own pages lead there: a price list or a brochure is there for everybody then,
     * whatever kind of file it is.
     */
    public static function givesAway(string $path, string $type, string $text, string $host, bool $isPublic = false): bool
    {
        $leaks = Rules::current()->leaks;
        if (preg_match($leaks['forAnyone'], $path) === 1) {
            return false;
        }
        if (!$isPublic && (preg_match($leaks['toKeep'], trim($type)) === 1 || preg_match($leaks['keptInside'], $path) === 1)) {
            return true;
        }
        foreach ($leaks['inside'] as $looksLike) {
            if (Rules::finds($looksLike, $text)) {
                return true;
            }
        }
        // Of a copy of a database all the parts have to be there: a page about databases has one of them.
        $parts = 0;
        foreach ($leaks['dump'] as $looksLike) {
            $parts += Rules::finds($looksLike, $text) ? 1 : 0;
        }
        if ($parts === count($leaks['dump'])) {
            return true;
        }
        $page = self::isPage($type);
        if (!$page && Rules::finds($leaks['field'], $text)) {
            return true;
        }
        $most = $leaks['people'][$page ? 'page' : 'data'];
        $people = [];
        foreach (self::emailsIn($text) as [$address, $where]) {
            if (!self::isNobodys($where, $host)) {
                $people[$address] = true;
                if (count($people) >= $most) {
                    return true;
                }
            }
        }
        return false;
    }

    /** So many things said of somebody or something are a record. Fewer are "nothing here", or "yes". */
    private const A_RECORD = 3;

    /** How many values an answer in JSON holds that say something: no emptiness, no zero and no plain yes or no. What lies too deep is not looked for. */
    private static function valuesIn($value, int $most, int $depth = 0): int
    {
        if (is_string($value)) {
            return preg_match('/^.{2}/us', trim($value)) === 1 ? 1 : 0;
        }
        if (is_int($value) || is_float($value)) {
            return $value == 0 ? 0 : 1;
        }
        $count = 0;
        foreach (is_array($value) && $depth < 8 ? $value : [] as $inner) {
            $count += self::valuesIn($inner, $most - $count, $depth + 1);
            if ($count >= $most) {
                break;
            }
        }
        return $count;
    }

    /**
     * Whether an address that is named like people's business, or the staff's, says something of it to a
     * stranger: an order, an invoice, a list of customers. A website that does so forgot to ask who is
     * asking, more often than not. api is whether the address is under an API: a page of that name is only
     * somebody's business where it is of one record. An answer that says next to nothing is none.
     */
    public static function isPeoples(string $path, bool $api, string $record, string $type, string $text): bool
    {
        if (preg_match(Rules::current()->leaks['peoples'], $path) !== 1) {
            return false;
        }
        if (self::isPage($type)) {
            return !$api && $record !== '';
        }
        if (!$api) {
            return false;
        }
        $said = json_decode($text, true);
        if ($said === null && strtolower(trim($text)) !== 'null') {
            // No JSON: as many words say something.
            return count(preg_split('/\s+/', $text, 2 * self::A_RECORD) ?: []) >= 2 * self::A_RECORD;
        }
        return self::valuesIn($said, self::A_RECORD) >= self::A_RECORD;
    }

    // ---- what is for nobody who is not signed in

    /** A list, or a record, that JSON holds under a name of its own: a question to an API can be answered with anything, whatever its address is called. */
    private const NAMED_IN_IT = '/"([A-Za-z_-]{2,40})"\s{0,10}:\s{0,10}[[{]/';
    private const LOOKED_FOR_NAMES = 2000;
    /** The most of what may be people's details that is counted. */
    private const MOST_DETAILS = 5000;

    /** What stands in a text before a mail address that is only the name of a thing: the days of a calendar have such names. */
    private const NAMES_A_THING = '/"(?:i?cal_?uid|uid|guid|message_?id|event_?id)"\s{0,10}:\s{0,10}"$/iD';

    /** Where somebody lives, as shops ask for it beside the number of an order that was bought without an account. */
    private const A_POSTAL_CODE = '/"(?:zip|postal|postcode|plz|cp|codigo_?postal|code_?postal)[a-z_]{0,12}"\s{0,10}:\s{0,10}"?([a-z0-9][a-z0-9 -]{2,9})/i';
    /** What is shorter than this somebody may have named by chance. */
    private const SAYS_WHO = '/^.{4}/us';
    /** So many digits are a telephone number. */
    private const A_NUMBER = '/^\d{7}/';
    private const IS_A_SURNAME = '/last|sur|family|apellido|nachname|cognome|sobrenome|^nom$/i';
    /** An order may have more people in it than whoever ordered: who it goes to, and who sold it. */
    private const MOST_IN_AN_ORDER = 3;

    /**
     * All that anything is called in an answer, each once: a list of a thousand things has the same few names a thousand times.
     *
     * @return array<int, int|string>
     */
    private static function namesIn(string $text): array
    {
        preg_match_all('/"([^"\\\\\s]{1,80})"\s{0,20}:/', $text, $found);
        return array_keys(array_flip($found[1]));
    }

    /**
     * Each detail of somebody that an answer holds, under a name that says so.
     *
     * @param string $kind which details, as the rules call them: "details", "contacts" or "names"
     * @param array<int, int|string> $names all that there are in it: a detail that nothing is called like is not looked for
     * @return array<int, array{0: string, 1: string, 2: string}> of each what it was known by, its name and what it says, in small letters
     */
    private static function detailsIn(string $text, string $kind, array $names): array
    {
        [$details, $leaks] = [[], Rules::current()->leaks];
        foreach ($leaks[$kind] as $at => $looksLike) {
            if (preg_grep($leaks['called'][$kind][$at], $names) === []) {
                continue;
            }
            $left = self::MOST_DETAILS - count($details);
            $left > 0 && Rules::each($looksLike, $text, $left, static function (array $found) use ($kind, $at, &$details): void {
                // Under a name stands a text, or a number.
                $details[] = ["$kind $at", Signs::inSmallLetters($found[1]), Signs::inSmallLetters(trim($found[3] ?? $found[2]))];
            });
        }
        return $details;
    }

    /** So many different mail addresses, and postal codes, are looked for in what somebody asked with. An answer that holds more of them is not about one person. */
    private const MOST_LOOKED_FOR = 200;

    /**
     * Says whether a value stands in what somebody asked with. An answer may have thousands of them, and each different one is looked for once.
     *
     * @return callable(string): bool
     */
    private static function saidIn(string $said): callable
    {
        $known = [];
        return static function (string $value) use ($said, &$known): bool {
            return $known[$value] = $known[$value] ?? ($value !== '' && strpos($said, $value) !== false);
        };
    }

    /**
     * Whether whoever asks named something in the answer that says who they are: a mail address, a telephone number, where they live. Shops ask
     * for that beside the number of an order that was bought without an account. said is all that they asked with, in small letters.
     *
     * @param array<int, array{0: string, 1: string, 2: string}> $details all that detailsIn finds
     */
    private static function namesThemselves(string $text, array $details, string $said): bool
    {
        // A telephone number is written in many ways, and is the same one.
        $numbers = (string) preg_replace('~(\d)[\s().+/-]{1,3}(?=\d)~', '$1', $said);
        [$isIn, $isInNumbers, $hasNumber] = [self::saidIn($said), self::saidIn($numbers), preg_match('/\d{7}/', $numbers) === 1];
        $isSaid = static function (string $value) use ($isIn): bool {
            return $isIn($value) && preg_match(self::SAYS_WHO, $value) === 1;
        };
        foreach ($details as [, $name, $value]) {
            $number = $hasNumber ? (string) preg_replace('/\D/', '', $value) : '';
            $isNumberSaid = preg_match(self::A_NUMBER, $number) === 1 && $isInNumbers($number);
            if (($isSaid($value) || $isNumberSaid) && (!self::isAName($name, $value) || ($isSaid($value) && preg_match(self::IS_A_SURNAME, $name) === 1))) {
                return true;
            }
        }
        $codes = [];
        Rules::each(self::A_POSTAL_CODE, $text, self::MOST_DETAILS, static function (array $found) use (&$codes): void {
            $codes[] = Signs::inSmallLetters(trim($found[1]));
        });
        $addresses = static function () use ($text): \Generator {
            foreach (self::emailsIn($text) as [$address]) {
                yield $address;
            }
        };
        return (strpos($said, '@') !== false && self::isAnyOf($addresses(), $isIn)) || self::isAnyOf($codes, $isSaid);
    }

    private static function isAnyOf(iterable $all, callable $isSaid): bool
    {
        $different = [];
        foreach ($all as $one) {
            if ($isSaid($one)) {
                return true;
            }
            $different[$one] = true;
            if (count($different) >= self::MOST_LOOKED_FOR) {
                break;
            }
        }
        return false;
    }

    /** Whether a detail is what somebody is called. */
    private static function isAName(string $name, string $value): bool
    {
        foreach (Rules::current()->leaks['names'] as $looksLike) {
            if (preg_match($looksLike, "\"$name\":\"$value\"") === 1) {
                return true;
            }
        }
        return false;
    }

    /** Whether so many different mail addresses stand in a text, but for the website's own and what the visitor said itself. */
    private static function hasMails(int $many, string $text, string $host, callable $isSaid): bool
    {
        $mails = [];
        foreach (self::emailsIn($text) as [$address, $where, $at]) {
            if (!self::isNobodys($where, $host) && !$isSaid($address) && preg_match(self::NAMES_A_THING, substr($text, max(0, $at - 40), min(40, $at))) !== 1) {
                $mails[$address] = true;
                if (count($mails) >= $many) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Whether one and the same detail says so many different things, but for what the visitor said itself: each of them is of somebody else.
     *
     * @param array<int, array{0: string, 1: string, 2: string}> $details those that count
     */
    private static function hasDetails(int $many, array $details, callable $isSaid): bool
    {
        $byName = [];
        foreach ($details as [$by, $name, $value]) {
            if ($value !== '' && !$isSaid($value)) {
                $byName["$by $name"][$value] = true;
                if (count($byName["$by $name"]) >= $many) {
                    return true;
                }
            }
        }
        return false;
    }

    /** Whether an answer tells of more people than one: a list of them, and not one order, nor the page of a company with its own mail address. said is all that its visitor asked with. */
    public static function tellsOfSeveral(string $text, string $host, string $said): bool
    {
        [$isSaid, $names] = [self::saidIn(Signs::inSmallLetters($said)), self::namesIn($text)];
        return self::hasMails(2, $text, $host, $isSaid) || self::hasDetails(2, array_merge(...array_map(static function (string $kind) use ($text, $names): array {
            return self::detailsIn($text, $kind, $names);
        }, ['details', 'contacts', 'names'])), $isSaid);
    }

    /** Whether something at an address may be such a thing: what an API says, or a file of data. A page is for reading. */
    public static function mayHoldLoot(string $path, bool $api): bool
    {
        $leaks = Rules::current()->leaks;
        return ($api || preg_match($leaks['data'], $path) === 1) && preg_match($leaks['forAnyone'], $path) !== 1 && preg_match($leaks['feeds'], $path) !== 1;
    }

    /** Whether an answer of this kind is looked at before it goes out: one that is no page and no stream, and can be read. */
    public static function isLookedThrough(string $type, bool $ofPages = false): bool
    {
        return ($ofPages || !self::isPage($type)) && !self::isStream($type) && (trim($type) === '' || self::isText($type));
    }

    /**
     * What in an answer is for nobody who is not signed in: "keys" that open something, or "people", for their details and their
     * business. Of people it takes several, or one where the address or the answer itself says that it is about them. said is all
     * that its visitor asked with: what somebody names is theirs, as an order is that they ask for with their mail address. Such an
     * answer is "theirs": it is for them, and says nothing of what others are given there. And isTold is whether they were told of the
     * address: one's own bill is behind such a link, and never a list of customers.
     */
    public static function lootIn(string $path, string $type, string $text, string $host, string $said, bool $isTold): ?string
    {
        $leaks = Rules::current()->leaks;
        if (self::isPage($type) || (trim($type) !== '' && !self::isText($type))) {
            return null;
        }
        foreach ($leaks['keys'] as $looksLike) {
            if (Rules::finds($looksLike, $text)) {
                return 'keys';
            }
        }
        $isBusiness = preg_match($leaks['business'], $path) === 1;
        preg_match_all(self::NAMED_IN_IT, substr($text, 0, self::LOOKED_FOR_NAMES), $found);
        $named = array_merge([$path], array_map(static function (string $name): string {
            return "/$name";
        }, $found[1]));
        $isNamed = preg_grep($leaks['business'], $named) !== [] || preg_grep($leaks['persons'], $named) !== [];
        // Whether anything there is called a shop. Where nothing is, every telephone is somebody's.
        $hasPlaces = preg_grep($leaks['places'], $named) !== [];
        [$readable, $said, $all, $withoutThem] = [Sent::asText($text), Signs::inSmallLetters(trim($said)), [], null];
        $names = self::namesIn($readable);
        /** What it holds of one kind, looked for once. */
        $ofKind = static function (string $kind) use ($readable, $names, &$all): array {
            return $all[$kind] = $all[$kind] ?? self::detailsIn($readable, $kind, $names);
        };
        /** Whether it tells of so many people. Whose the telephones in it are is only looked for where there are so many. */
        $tellsOf = static function (int $many, callable $isTheirs) use ($readable, $names, $path, $host, $isNamed, $hasPlaces, $ofKind, &$withoutThem): bool {
            $isReached = static function (string $text, array $contacts) use ($many, $host, $isTheirs): bool {
                return self::hasMails($many, $text, $host, $isTheirs) || self::hasDetails($many, $contacts, $isTheirs);
            };
            if ($isReached($readable, $ofKind('contacts'))) {
                $isSomebodys = $isNamed || !$hasPlaces;
                if (!$isSomebodys && $withoutThem === null) {
                    $rest = Whose::withoutPlaces($readable, $path);
                    $withoutThem = [$rest, self::detailsIn($rest, 'contacts', $names)];
                }
                if ($isSomebodys || $isReached(...$withoutThem)) {
                    return true;
                }
            }
            return self::hasDetails($many, array_merge($ofKind('details'), $isNamed ? $ofKind('names') : []), $isTheirs);
        };
        $isOfAFew = $said !== '' && !$tellsOf(self::MOST_IN_AN_ORDER + 1, self::saidIn(''));
        $isTheirs = $isOfAFew && self::namesThemselves($readable, array_merge($ofKind('details'), $ofKind('contacts'), $ofKind('names')), $said);
        if ($isTheirs) {
            // One order, of somebody who said who they are.
            return 'theirs';
        }
        if ($tellsOf($leaks['people'][$isNamed && !$isTold ? 'data' : 'many'], self::saidIn($said)) || ($isBusiness && !$isTold && self::isPeoples($path, true, '', $type, $text))) {
            return 'people';
        }
        return !$isOfAFew && $said !== '' && self::namesThemselves($readable, array_merge($ofKind('details'), $ofKind('contacts'), $ofKind('names')), $said) ? 'theirs' : null;
    }
}
