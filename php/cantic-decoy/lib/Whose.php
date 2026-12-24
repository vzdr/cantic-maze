<?php
// Whose a telephone, a street or a mail address in an answer is. The same as whose.ts of the JavaScript plugin. A customer's is for
// nobody who is not signed in, and a shop's is there for everybody. One answer may hold both: a concert has a hall, a flat has an
// agency, and a shop has people who work there. So each of them is looked at for itself. It is a shop's where what it stands in is
// called one, or where the address says so. In a shop's own part of a website, where its customers are kept as well, it takes one
// thing more: a shop says where it is. Everything else is somebody's.
//
// The text is gone over once, from one bracket or quotation mark to the next. It may end in the middle: a long answer is read
// only so far, and so nothing here asks PHP to take it apart.

namespace Cantic\Decoy;

final class Whose
{
    /** So many things and lists are looked at. One that has more is alike from its beginning to its end. */
    private const MOST_PARTS = 50000;
    /** What a text in JSON is gone over by, and what may stand between a name and its colon. */
    private const TURNS = '"{}[]';
    private const SPACES = " \t\r\n\f\v";
    /** One letter of a text, however many bytes it has. */
    private const A_LETTER = '(?:[^"\x80-\xff]|[\xc2-\xf4][\x80-\xbf]++)';
    /** What follows a name where there is something under it: no emptiness, and no plain yes or no. In a list of those who get the news an "address" is a mail address. */
    private const SAYS_SOMETHING = '/^\s{0,10}:\s{0,10}(?:"(?!' . self::A_LETTER . '{0,200}@)[^"]|-?\d|[[{]\s{0,200}["{[\d-])/';
    /** So much of what follows a name is looked at: 230 letters, of four bytes each at the most. */
    private const HEAD = 920;
    /** Where a shop is, or where somebody lives. */
    private const EITHERS = 'location';

    /** What is known of a thing or a list: it has a name as only a person has one, it says where it is, and it is a list. */
    private const IS_PERSON = 1;
    private const IS_SOMEWHERE = 2;
    private const IS_LIST = 4;

    /** Where a text in JSON that begins at a place ends: at the next quotation mark that has no backslash of its own before it. */
    private static function endOfText(string $text, int $from): int
    {
        for ($end = strpos($text, '"', $from); $end !== false; $end = strpos($text, '"', $end + 1)) {
            $slashes = 0;
            while ($end - 1 - $slashes >= $from && $text[$end - 1 - $slashes] === '\\') {
                $slashes++;
            }
            if ($slashes % 2 === 0) {
                return $end;
            }
        }
        return strlen($text);
    }

    /**
     * The things and lists in JSON, each after the one it stands in, and where the text goes from one of them to another.
     *
     * @return array{0: int[], 1: string[], 2: int[], 3: int[], 4: int[]} of each part what it stands in, what it is called there and what is known of it, and of each turn where it is and which part begins there or goes on
     */
    private static function partsOf(string $text): array
    {
        ['at' => $where, 'person' => $person] = Rules::current()->leaks['whose'];
        [$within, $names, $marks, $turns, $into, $known] = [[0], [''], [0], [0], [0], []];
        [$inside, $name, $length] = [0, '', strlen($text)];
        for ($at = strcspn($text, self::TURNS); $at < $length && count($within) < self::MOST_PARTS; $at += strcspn($text, self::TURNS, $at)) {
            $is = $text[$at];
            if ($is === '"') {
                $end = self::endOfText($text, $at + 1);
                $next = min($end + 1, $length);
                $name = ($text[$next + strspn($text, self::SPACES, $next, 10)] ?? '') === ':' ? substr($text, $at + 1, $end - $at - 1) : '';
                // What it says of a thing to have something of such a name.
                $says = $known[$name] = $known[$name] ?? (preg_match($person, $name) === 1 ? self::IS_PERSON : 0) | (preg_match($where, $name) === 1 ? self::IS_SOMEWHERE : 0);
                if ($says !== 0 && preg_match(self::SAYS_SOMETHING, substr($text, $next, self::HEAD)) === 1) {
                    $marks[$inside] |= $says;
                }
                $at = $next;
            } elseif ($is === '{' || $is === '[') {
                [$within[], $names[], $marks[]] = [$inside, $name, $is === '[' ? self::IS_LIST : 0];
                $inside = count($within) - 1;
                [$turns[], $into[], $name] = [$at++, $inside, ''];
            } elseif ($inside !== 0) {
                $inside = $within[$inside];
                [$turns[], $into[], $name] = [++$at, $inside, ''];
            } else {
                $at++;
            }
        }
        return [$within, $names, $marks, $turns, $into];
    }

    /**
     * Whether an address is about shops: "/api/stores/12". One that has a word for them somewhere else is in a shop's own part of a
     * website: "/api/shop/export". And where it has a word for people as well, they may be the ones who are somewhere. Something is a place
     * as a whole ("all", which goes for all of an answer), without the lists in it ("itself"), only where it says where it is ("maybe"), or not at all ("no").
     */
    private static function placeAt(string $path): string
    {
        ['places' => $places, 'peoples' => $peoples, 'whose' => $whose] = Rules::current()->leaks;
        $parts = explode('/', preg_replace($whose['follows'], '', $path, 1) ?? $path);
        while (count($parts) > 1 && preg_match(Rules::current()->addresses['record'], end($parts)) === 1) {
            array_pop($parts);
        }
        $isAboutThem = preg_match($places, '/' . end($parts)) === 1;
        if (preg_match($peoples, $path) === 1) {
            return $isAboutThem ? 'maybe' : 'no';
        }
        return $isAboutThem ? 'all' : (preg_match($places, $path) === 1 ? 'maybe' : 'no');
    }

    /** What an answer says without how to reach the shops, halls and offices in it: that is there for everybody. */
    public static function withoutPlaces(string $text, string $path): string
    {
        $places = Rules::current()->leaks['places'];
        $whole = self::placeAt($path);
        if ($whole === 'all') {
            return '';
        }
        [$within, $names, $marks, $turns, $into] = self::partsOf($text);
        [$is, $shops] = [[$whole], []];
        for ($part = 1; $part < count($within); $part++) {
            [$name, $holder, $around] = [$names[$part], $marks[$within[$part]], $is[$within[$part]]];
            $isShop = $shops[$name] = $shops[$name] ?? preg_match($places, "/$name") === 1;
            if ($isShop && !(strtolower($name) === self::EITHERS && ($holder & self::IS_PERSON) !== 0)) {
                $is[] = 'itself';
            } elseif (($marks[$part] & self::IS_LIST) !== 0) {
                // Who works in a shop is no shop, and neither is who waits there.
                $is[] = $around === 'no' ? 'no' : 'maybe';
            } elseif ($around === 'maybe') {
                $is[] = ($marks[$part] & self::IS_PERSON) !== 0 ? 'no' : (($marks[$part] & self::IS_SOMEWHERE) !== 0 ? 'itself' : 'maybe');
            } else {
                $is[] = $around;
            }
        }
        $rest = [];
        foreach ($into as $turn => $part) {
            $rest[] = $is[$part] === 'itself' ? '' : substr($text, $turns[$turn], ($turns[$turn + 1] ?? strlen($text)) - $turns[$turn]);
        }
        return implode(' ', $rest);
    }
}
