<?php
// Logins that the website never made. The same as tokens.ts of the JavaScript plugin, where it is told what counts, what only looks a little like it, and why.
//
// PHP forgets everything when a request is over. So of each token that the website hands out it is written down what stands for its signature, and for what is signed with it: many of them in one
// file, and a few hundred files at most. Of a program that a person runs by hand it is also written down which of the website's own it had shown, for a day. All of that are digests with the
// website's key in them, but for what the fields in a token are called, and with which key and in which way it says that it is signed.

namespace Cantic\Maze;

final class Tokens
{
    private const LONGEST = 8000;
    /** So long the website's own are known, so many of them in each file, and so long what a program run by hand had shown, and how much of it. */
    private const KNOWN_FOR = 14 * 86400;
    private const MOST_IN_ONE = 60;
    private const SHOWN_FOR = 86400;
    private const MOST_OF_ONE = 8;
    private const MOST_NAMES = 40;
    /** With so many different signatures it is certain that the website draws another one each time. */
    private const DIFFERENT_ENOUGH = 3;
    /** Whoever changes a token adds a word or two to what it says. */
    private const MOST_ADDED = 2;
    /** That a website gives its guests one that is not signed is known for a month, and written down once a day. */
    private const MONTH = 30 * 86400;
    private const DAY = 86400;

    /** What a token says anew each time, whosever it is: besides, any number that is a time. */
    private const EVERY_TIME = '/^(?:iat|exp|nbf|jti|sid|ati|uti|rh|nonce|auth_time|at_hash|c_hash|session_state|session_id)$/Di';
    private const THREE_PARTS = '~^(e[yw][\w+/-]*+)={0,2}\.([\w+/-]*+)={0,2}\.([\w+/-]*+)={0,2}$~D';
    /** What nearly no request has in it, and every one with a token. */
    private const MAY_BE_ONE = '~(?<![\w.%+/-])e[yw][\w%+/-]*+=*+\.[\w%+/-]++=*+\.~';

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;

    public function __construct(Store $store, callable $now)
    {
        [$this->store, $this->now] = [$store, $now];
    }

    // ---- what a token is

    /** What a part of a token says, letter by letter, and its fields. Null where it says nothing of the kind. */
    private static function read(string $part): ?array
    {
        $text = base64_decode(strtr($part, '-_', '+/'), true);
        $fields = $text === false ? null : json_decode($text, false, 512, JSON_INVALID_UTF8_SUBSTITUTE);
        return $fields instanceof \stdClass ? [$text, (array) $fields] : null;
    }

    private static function word($said): string
    {
        return is_string($said) || is_int($said) || is_float($said) ? trim((string) $said) : '';
    }

    /**
     * A value as a token, or null where it is none: what stands for what is signed of it (signed), for what it says of somebody (says), for all of that which stays the same from one of somebody's
     * to their next (whose), and for its signature, "" where it has none or none that was drawn; whether and in which way it says that it is signed, and with which key; what the fields are called
     * in which it says something; and the name of the cookie that it stands in, "" for one that stands in a header.
     */
    public static function of(string $value, string $called, string $siteKey): ?array
    {
        if (strncmp($value, 'e', 1) !== 0 || strlen($value) > self::LONGEST || preg_match(self::THREE_PARTS, $value, $parts) !== 1) {
            return null;
        }
        [$head, $said] = [self::read($parts[1]), self::read($parts[2])];
        if ($head === null || $said === null || !(array_key_exists('alg', $head[1]) || strcasecmp(self::word($head[1]['typ'] ?? null), 'jwt') === 0)) {
            return null;
        }
        $standsFor = static function (string $text) use ($siteKey): string {
            return substr(hash('sha256', "cantic-decoy-token:$siteKey:$text"), 0, 16);
        };
        $stays = array_filter($said[1], static function ($value, $name): bool {
            return preg_match(self::EVERY_TIME, (string) $name) !== 1 && !((is_int($value) || is_float($value)) && $value >= 1e9);
        }, ARRAY_FILTER_USE_BOTH);
        $way = strtolower(self::word($head[1]['alg'] ?? null));
        return [
            'signed' => $standsFor("$head[0].$said[0]"), 'says' => $standsFor($said[0]), 'whose' => $standsFor((string) json_encode($stays, JSON_PARTIAL_OUTPUT_ON_ERROR)),
            'signature' => Logins::isDrawn($parts[3]) ? $standsFor($parts[3]) : '', 'isSigned' => $parts[3] !== '' && $way !== '' && $way !== 'none', 'way' => $way, 'key' => self::word($head[1]['kid'] ?? null),
            'names' => array_map('strval', array_slice(array_keys($said[1]), 0, self::MOST_NAMES)), 'called' => $called,
        ];
    }

    /** Whether there may be one in the headers of a request. */
    public static function mayBeIn(array $headers): bool
    {
        foreach (array_merge(['cookie', 'authorization'], Rules::current()->visitors['keyHeaders']) as $name) {
            if (isset($headers[$name]) && preg_match(self::MAY_BE_ONE, $headers[$name]) === 1) {
                return true;
            }
        }
        return false;
    }

    // ---- which ones are the website's own

    /** What is known of a signature: what is signed with it, what stands for that token, whether the website was seen to hand it out, and whether it was found under other words as well, as none is. */
    private function madeWith(string $signature): ?array
    {
        $made = $signature === '' ? null : $this->store->get('sig-' . substr($signature, 0, 2))["x$signature"] ?? null;
        return $made === null ? null : array_combine(['signed', 'mark', 'isHandedOut', 'isNone'], array_slice($made, 0, 4));
    }

    /**
     * Notes tokens that are the website's own: it handed them out (isHandedOut), or gave somebody for them what it gives no stranger. isKept is whether a new one is written down that is
     * nothing but the next of many. The first few are: a website that puts the same signature under everything is known by them.
     *
     * @param array<int, array> $tokens each with what stands for all of it (mark)
     */
    public function makes(array $tokens, bool $isHandedOut, bool $isKept = true): void
    {
        $now = ($this->now)();
        foreach ($tokens as $token) {
            if (!$token['isSigned']) {
                if ($now - ($this->store->get('tokens')['unsigned'] ?? 0) >= self::DAY) {
                    $this->store->put('tokens', ['unsigned' => $now], self::MONTH);
                }
                continue;
            }
            $signature = $token['signature'];
            $before = $this->madeWith($signature);
            $isNone = $before !== null && ($before['isNone'] || $before['signed'] !== $token['signed']);
            $different = $this->store->get('signatures') ?? [];
            [$isCounted, $isEnough] = [isset($different["x$signature"]), count($different) >= self::DIFFERENT_ENOUGH];
            if ($signature === '' || ($before === null && !$isKept && $isEnough)) {
                continue;
            }
            if ($before === null || $before['isNone'] !== $isNone || ($isHandedOut && !$before['isHandedOut'])) {
                $one = [$before['signed'] ?? $token['signed'], $before['mark'] ?? $token['mark'], $isHandedOut || ($before['isHandedOut'] ?? false), $isNone, $now];
                $this->store->change('sig-' . substr($signature, 0, 2), static function (array $made) use ($signature, $one, $now): array {
                    return array_slice(["x$signature" => $one] + array_filter($made, static function (array $each) use ($now): bool {
                        return $now - $each[4] < self::KNOWN_FOR;
                    }), 0, self::MOST_IN_ONE, true);
                }, self::KNOWN_FOR);
            }
            // Once there are enough of them it is one a day, so that there still are when the first ones are forgotten.
            if ($isNone ? $isCounted : $isHandedOut && !$isCounted && (!$isEnough || $now - max($different) >= self::DAY)) {
                $this->store->change('signatures', static function (array $kept) use ($signature, $isNone, $now): array {
                    $others = array_filter(array_diff_key($kept, ["x$signature" => 1]), static function (int $at) use ($now): bool {
                        return $now - $at < self::KNOWN_FOR;
                    });
                    return $isNone ? $others : array_slice(["x$signature" => $now] + $others, 0, self::DIFFERENT_ENOUGH, true);
                }, self::KNOWN_FOR);
            }
        }
    }

    // ---- which ones are not

    /** Whether one says the same kind of things as another: a word or two may be new in it, and some may be missing. */
    private static function isAlike(array $names, array $known): bool
    {
        $both = count(array_intersect($names, $known));
        return $both > 0 && 2 * $both >= count($known) && count($names) - $both <= self::MOST_ADDED;
    }

    /** Whether something is signed with the key of another one, or says the very same, and names another way of signing. A key for everybody to read is never taken for a secret by the website itself. */
    private static function isSignedAnew(array $token, array $own): bool
    {
        $isSecret = static function (string $way): bool {
            return strncmp($way, 'hs', 2) === 0;
        };
        return $token['way'] !== $own['way'] && ($token['says'] === $own['says'] || ($token['key'] !== '' && $token['key'] === $own['key'] && $isSecret($token['way']) && !$isSecret($own['way'])));
    }

    /**
     * The first one of those shown that nobody but its sender can have made: what stands for it (mark) and for the one that it was made of (own), what the login of that one is held by, where the
     * same program had shown it (login), and whether that program had shown tokens of several people (isOneOfSeveral). hand is the plugin's own name for a program that a person runs by hand, and ""
     * for anybody else. loginOf gives what the login is held by that is shown, or "".
     *
     * @param array<int, array> $shown each with what stands for all of it (mark)
     * @return array{mark: string, own: string, login: string, isOneOfSeveral: bool}|null
     */
    public function forgedIn(array $shown, string $hand, callable $loginOf): ?array
    {
        foreach ($shown as $token) {
            [$own, $before] = [$this->madeWith($token['signature']), $hand === '' ? [] : $this->store->get("l-own-$hand") ?? []];
            if ($own !== null && $own['signed'] === $token['signed']) {
                $isNoted = array_filter($before, static function (array $one) use ($token): bool {
                    return $one['mark'] === $token['mark'] && $one['called'] === $token['called'];
                }) !== [];
                $hand === '' || $isNoted || $this->store->put("l-own-$hand", array_slice(array_merge([$token + ['login' => $loginOf()]], $before), 0, self::MOST_OF_ONE), self::SHOWN_FOR);
                continue;
            }
            $isChanged = $own !== null && !$own['isNone'] && ($hand !== '' || ($own['isHandedOut'] && count($this->store->get('signatures') ?? []) >= self::DIFFERENT_ENOUGH));
            $hasUnsigned = $before !== [] && !$token['isSigned'] && $this->store->get('tokens') !== null;
            $from = array_values(array_filter($before, static function (array $one) use ($token, $isChanged, $hasUnsigned): bool {
                if ($isChanged) {
                    return $one['signature'] === $token['signature'];
                }
                return $token['isSigned'] ? self::isSignedAnew($token, $one) : !$hasUnsigned && $one['called'] === $token['called'] && self::isAlike($token['names'], $one['names']);
            }))[0] ?? null;
            if ($isChanged || $from !== null) {
                return ['mark' => $token['mark'], 'own' => $from['mark'] ?? $own['mark'], 'login' => $from['login'] ?? '', 'isOneOfSeveral' => count(array_unique(array_column($before, 'whose'))) > 1];
            }
        }
        return null;
    }
}
