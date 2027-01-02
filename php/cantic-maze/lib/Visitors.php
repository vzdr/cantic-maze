<?php
// Whose request one is: the network address, and whether anything vouches that it is the visitor's
// own. The same as in the JavaScript plugin (hunt.ts, known.ts, and the end of core.ts).

namespace Cantic\Maze;

final class Visitors
{
    /** Cloudflare's own network, as Cloudflare publishes it (cloudflare.com/ips). */
    private const CLOUDFLARE = [
        '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
        '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
        '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
    ];
    /** What else a request carries when it came through a proxy, beside where that was reached from. */
    private const CAME_THROUGH = ['forwarded', 'via', 'cf-connecting-ip', 'true-client-ip', 'x-forwarded-host', 'x-forwarded-proto'];
    private const MOST_IN_FRONT = 5;
    /** The widest ranges of a search engine's that are believed: a list that says more is broken. */
    private const WIDEST = [4 => 16, 16 => 32];

    /** An address as it is compared: in small letters, without brackets, and an IPv4 address written as IPv6 as the one it is. */
    public static function bare(string $address): string
    {
        $address = (string) preg_replace('/^\[|\]$/D', '', strtolower(trim($address)));
        return (string) preg_replace('/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/D', '', $address);
    }

    /** An address as its bytes, or an empty text for what is no address. */
    public static function bytes(string $address): string
    {
        $address = self::bare($address);
        return filter_var($address, FILTER_VALIDATE_IP) === false ? '' : (string) @inet_pton($address);
    }

    /** Whether an address is one of the open internet's: not this machine, and not a private network. */
    public static function isPublic(string $address): bool
    {
        $bytes = self::bytes($address);
        if (strlen($bytes) === 4) {
            [$a, $b] = [ord($bytes[0]), ord($bytes[1])];
            return !($a === 0 || $a === 10 || $a === 127 || ($a === 100 && $b >= 64 && $b <= 127) || ($a === 169 && $b === 254) || ($a === 172 && $b >= 16 && $b <= 31) || ($a === 192 && $b === 168) || $a >= 224);
        }
        if (strlen($bytes) !== 16) {
            return false;
        }
        $first = (ord($bytes[0]) << 8) | ord($bytes[1]);
        return !(substr($bytes, 0, 15) === str_repeat("\0", 15) && ord($bytes[15]) <= 1) && ($first & 0xffc0) !== 0xfe80 && ($first & 0xfe00) !== 0xfc00;
    }

    /** The part of an address that stands for one visitor: a whole IPv4 address, and the first half of an IPv6 address. */
    public static function network(string $address): string
    {
        $bytes = self::bytes($address);
        if (strlen($bytes) !== 16) {
            return self::bare($address);
        }
        return implode(':', array_map('dechex', array_slice(array_values((array) unpack('n8', $bytes)), 0, 4)));
    }

    private static function lies(string $bytes, string $range): bool
    {
        [$start, $length] = explode('/', $range);
        $from = (string) @inet_pton($start);
        if (strlen($from) !== strlen($bytes)) {
            return false;
        }
        $whole = intdiv((int) $length, 8);
        $rest = (int) $length % 8;
        return strncmp($bytes, $from, $whole) === 0 && ($rest === 0 || (ord($bytes[$whole]) >> (8 - $rest)) === (ord($from[$whole]) >> (8 - $rest)));
    }

    public static function isCloudflare(string $address): bool
    {
        $bytes = self::bytes($address);
        foreach ($bytes === '' ? [] : self::CLOUDFLARE as $range) {
            if (self::lies($bytes, $range)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Reads a list of ranges, each written like 192.0.2.0/24, into one that can be searched: the
     * beginnings in order, each with its end. What is no range, or far too wide to be one, is left out.
     */
    public static function known($ranges): array
    {
        $lists = [4 => [], 16 => []];
        foreach (is_array($ranges) ? array_slice($ranges, 0, 5000) : [] as $written) {
            if (!is_string($written) || preg_match('~^([0-9a-fA-F:.]+)/(\d{1,3})$~D', $written, $said) !== 1) {
                continue;
            }
            $from = self::bytes($said[1]);
            $size = strlen($from);
            $length = (int) $said[2];
            if ($size === 0 || $length < self::WIDEST[$size] || $length > 8 * $size) {
                continue;
            }
            $end = $from;
            for ($bit = $length; $bit < 8 * $size; $bit++) {
                $mask = 1 << (7 - $bit % 8);
                $from[intdiv($bit, 8)] = chr(ord($from[intdiv($bit, 8)]) & ~$mask & 255);
                $end[intdiv($bit, 8)] = chr(ord($end[intdiv($bit, 8)]) | $mask);
            }
            // Of two that begin alike the wider one counts.
            $lists[$size][bin2hex($from)] = max($lists[$size][bin2hex($from)] ?? '', bin2hex($end));
        }
        foreach ($lists as $size => $list) {
            ksort($list, SORT_STRING);
            // One that lies within another says nothing more.
            $last = '';
            $lists[$size] = array_filter($list, static function (string $end) use (&$last): bool {
                $isApart = strcmp($end, $last) > 0;
                $last = $isApart ? $end : $last;
                return $isApart;
            });
        }
        return [4 => [array_map('strval', array_keys($lists[4])), array_values($lists[4])], 16 => [array_map('strval', array_keys($lists[16])), array_values($lists[16])]];
    }

    /** Whether an address lies in one of the ranges of such a list. */
    public static function isKnown(array $known, string $address): bool
    {
        $bytes = self::bytes($address);
        [$starts, $ends] = $known[strlen($bytes)] ?? [[], []];
        $asked = bin2hex($bytes);
        [$low, $high] = [0, count($starts)];
        while ($low < $high) {
            $middle = ($low + $high) >> 1;
            if (strcmp((string) $starts[$middle], $asked) <= 0) {
                $low = $middle + 1;
            } else {
                $high = $middle;
            }
        }
        return $low > 0 && strcmp($asked, (string) $ends[$low - 1]) <= 0;
    }

    // ---- what stands in front of the website

    /** @return string[] The addresses in an X-Forwarded-For list, the nearest last. */
    public static function hops(string $forwarded): array
    {
        $hops = [];
        foreach (explode(',', $forwarded) as $hop) {
            $hop = (string) preg_replace('/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/D', '$1', trim($hop));
            $hop = (string) preg_replace('/^\[([0-9a-f:.]+)\](?::\d+)?$/iD', '$1', $hop);
            if ($hop !== '') {
                $hops[] = $hop;
            }
        }
        return $hops;
    }

    /** The same list, where it says anything of who is on the open internet: private addresses alone are servers on the visitor's side, or on this machine, or made up. */
    private static function publicHops(array $headers): array
    {
        $hops = self::hops($headers['x-forwarded-for'] ?? '');
        return array_filter($hops, [self::class, 'isPublic']) === [] ? [] : $hops;
    }

    /** What X-Real-IP says, where it says anything of who is on the open internet. */
    private static function saidToBe(array $headers): string
    {
        $said = trim($headers['x-real-ip'] ?? '');
        return self::isPublic($said) ? $said : '';
    }

    /** Whether a request says that it came from the open internet, whoever handed it on. What a server of the website's own asks says nothing of the kind. */
    public static function isFromOutside(array $headers): bool
    {
        return self::publicHops($headers) !== [] || self::saidToBe($headers) !== '' || self::namesOutsider($headers['forwarded'] ?? '') || array_filter(['via', 'cf-connecting-ip', 'true-client-ip'], static function (string $name) use ($headers): bool {
            return trim($headers[$name] ?? '') !== '';
        }) !== [];
    }

    /** Whether a Forwarded header names somebody on the open internet, or nobody that can be told. A gateway inside writes down private addresses alone. */
    private static function namesOutsider(string $said): bool
    {
        preg_match_all('/\bfor=\s*"?\[?([0-9a-f.:]+?)\]?(?::\d{1,5})?"?\s*(?=[;,]|$)/iD', $said, $named);
        return trim($said) !== '' && (empty($named[1]) || array_filter($named[1], [self::class, 'isPublic']) !== []);
    }

    /** Whose request it is, given the address the website was reached from. What comes through Cloudflare is Cloudflare's to say. */
    private static function behind(string $reached, array $headers): array
    {
        if ($reached === '') {
            return ['', false];
        }
        if (!self::isCloudflare($reached)) {
            return [$reached, true];
        }
        $said = trim($headers['cf-connecting-ip'] ?? '');
        return [$said !== '' ? $said : $reached, $said !== ''];
    }

    /** The same by so many servers of the owner's own, each of which adds where it was reached from. */
    private static function past(int $servers, array $headers): array
    {
        $hops = self::hops($headers['x-forwarded-for'] ?? '');
        return self::behind($hops[count($hops) - $servers] ?? '', $headers);
    }

    /**
     * Whose request it is by who connected, where nobody told the plugin what stands in front: theirs,
     * unless it came through a server on the way. It is theirs all the same where that server wrote
     * down the very address that connected: many a web server puts the visitor's address in the
     * place of its own already.
     */
    private static function connectedTo(string $connected, array $headers): array
    {
        [$address, $vouched] = self::behind($connected, $headers);
        $hops = self::publicHops($headers);
        $wrote = $hops !== [] ? end($hops) : self::saidToBe($headers);
        if (!$vouched || $address !== $connected || !self::isHandedOn($headers)) {
            return [$address, $vouched];
        }
        return [$address, $wrote !== '' && self::network($wrote) === self::network($connected)];
    }

    /** Whether a request says that a server on the way handed it on. Anybody can write that. */
    public static function isHandedOn(array $headers): bool
    {
        return self::publicHops($headers) !== [] || self::saidToBe($headers) !== '' || array_filter(self::CAME_THROUGH, static function (string $name) use ($headers): bool {
            return trim($headers[$name] ?? '') !== '';
        }) !== [];
    }

    /**
     * What a page the owner opens, in their browser and through all that stands in front, shows of
     * how a visitor's address gets here: a word for of(), or an empty one where it shows nothing. A browser
     * sends none of these headers, so each was added by a server on the way. Only an owner who is
     * signed in is a witness: anybody else could have written them.
     */
    public static function shownBy(string $connected, array $headers): string
    {
        if (self::isCloudflare($connected)) {
            return '';
        }
        $hops = self::publicHops($headers);
        if ($hops !== [] && self::network(end($hops)) !== self::network($connected)) {
            return count($hops) <= self::MOST_IN_FRONT && self::isPublic(self::past(count($hops), $headers)[0]) ? (string) count($hops) : '';
        }
        // Many a web server puts the visitor's address in the place of its own. Whatever else says from
        // where the request came has to say the same then.
        $said = array_filter([$hops === [] ? '' : $connected, self::saidToBe($headers), trim($headers['cf-connecting-ip'] ?? ''), trim($headers['true-client-ip'] ?? '')]);
        foreach ($hops === [] ? $said : [] as $at => $address) {
            if (self::network($address) !== self::network($connected)) {
                return $at === 1 ? 'real' : '';
            }
        }
        return self::isPublic($connected) && ($said !== [] || !(isset($headers['via']) || isset($headers['forwarded']))) ? 'direct' : '';
    }

    /** What may stand in front, the most first. */
    private const FRONTS = ['5', '4', '3', '2', '1', 'real', 'direct'];
    /** For so many days it counts what a page has shown. */
    private const DAYS = 14;

    /** @return int[] The days on which something was seen. Until version 0.7.3 only the last time was kept. */
    private static function days($seen): array
    {
        return is_array($seen) ? array_map('intval', $seen) : [intdiv((int) $seen, 86400)];
    }

    /**
     * What the owner's pages have shown so far, with what one shows today: for each word the days it was seen on.
     *
     * @param array<string, int|int[]> $seen
     * @return array<string, int[]>
     */
    public static function alsoSeen(array $seen, string $front, int $today): array
    {
        $kept = [];
        foreach ($seen + [$front => []] as $word => $days) {
            $days = array_values(array_unique(array_merge(self::days($days), (string) $word === $front ? [$today] : [])));
            $days = array_values(array_filter($days, static function ($day) use ($today) {
                return $day > $today - self::DAYS;
            }));
            if ($days !== []) {
                $kept[(string) $word] = $days;
            }
        }
        return $kept;
    }

    /**
     * Which of the words the owner's pages have shown counts. An owner may come past what everybody else comes
     * through, to a server's own address say. Were that believed, all who come through it would be one
     * visitor. So the most that stood in front lately counts. But somebody may also have opened a page through
     * a proxy of their company's, which nobody else comes through: once less was seen on more days since,
     * and on two at least, that counts.
     *
     * @param array<string, int|int[]> $seen by word, the days on which it was seen
     */
    public static function frontFrom(array $seen): string
    {
        $all = array_map([self::class, 'days'], $seen);
        $latest = $all === [] ? 0 : max(array_map('max', array_filter($all) ?: [[0]]));
        $lately = array_filter(array_map(static function (array $days) use ($latest) {
            return array_filter($days, static function ($day) use ($latest) {
                return $day > $latest - self::DAYS;
            });
        }, $all));
        foreach (self::FRONTS as $at => $front) {
            if (!isset($lately[$front])) {
                continue;
            }
            $less = array_filter(array_map(static function ($other) use ($lately, $front) {
                return count(array_filter($lately[$other] ?? [], static function ($day) use ($lately, $front) {
                    return $day >= min($lately[$front]);
                }));
            }, array_slice(self::FRONTS, $at + 1)));
            if ($less === [] || max($less) < max(2, count($lately[$front]) + 1)) {
                return $front;
            }
        }
        return '';
    }

    /**
     * Whose request it is, as the server and the owner say it: the address, and whether it is
     * vouched for. Behind the owner's own proxies that is what they say. Otherwise it goes by who
     * connected.
     */
    public static function told(string $connected, array $headers, int $proxies): array
    {
        // Many a web server reads what the server in front of it says by itself, puts the visitor's
        // address in the place of its own, and takes the header away. Then there is nothing to count.
        if ($proxies > 0 && (isset($headers['x-forwarded-for']) || !self::isPublic($connected))) {
            return self::past($proxies, $headers);
        }
        return self::connectedTo($connected, $headers);
    }

    /** Whose request it is by what the maze service tried out about this website, or as it is told where nothing was found. */
    public static function of(string $front, string $connected, array $headers, int $proxies): array
    {
        if ($front === 'direct') {
            return self::behind($connected, $headers);
        }
        if ($front === 'real') {
            return self::behind(trim($headers['x-real-ip'] ?? ''), $headers);
        }
        // A request that says nothing of having come through any of them came past them all: then it is whoever connected.
        return self::told($connected, $headers, preg_match('/^[1-5]$/D', $front) === 1 ? (int) $front : $proxies);
    }

    /**
     * Where the maze service finds itself when it asks this website something. asked is the
     * addresses it may be asking from, with commas between them, then the one it forged. The
     * answer is one word: own, 1 to 5, real, direct, or 0 where nothing says who a visitor is that
     * a visitor could not have written.
     */
    public static function frontSeen(string $asked, string $connected, array $headers, int $proxies): string
    {
        $parts = preg_split('/\s+/', trim($asked)) ?: [];
        [$from, $forged] = [$parts[0] ?? '', $parts[1] ?? ''];
        $askers = array_map([self::class, 'network'], array_filter(explode(',', $from)));
        $isAsker = static function (array $who) use ($askers): bool {
            return $who[1] && in_array(self::network($who[0]), $askers, true);
        };
        if ($forged === '') {
            return '0';
        }
        if ($isAsker(self::told($connected, $headers, $proxies))) {
            return 'own';
        }
        $hops = self::hops($headers['x-forwarded-for'] ?? '');
        for ($servers = 1; $servers <= min(count($hops), self::MOST_IN_FRONT); $servers++) {
            if ($hops[count($hops) - $servers] === $forged) {
                // From here on it is what the sender wrote.
                break;
            }
            if ($isAsker(self::past($servers, $headers))) {
                return (string) $servers;
            }
        }
        if ($isAsker(self::behind(trim($headers['x-real-ip'] ?? ''), $headers))) {
            return 'real';
        }
        return self::isPublic($connected) && $isAsker(self::behind($connected, $headers)) ? 'direct' : '0';
    }
}
