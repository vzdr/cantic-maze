<?php
// The mark that a visitor is given who was caught, where the website hands it nothing of its own to know it by. The same as marks.ts of
// the JavaScript plugin, to the letter: both may stand in front of one website.
//
// This file can be read by anybody, and so by whoever is caught. A cookie that nobody else gets, whose name is one of a few and whose value begins with the
// time, tells them that they were. So there is nothing here that is the same on two websites: what the mark is called, how it is written and what is said
// along with it all come out of the website's own key, and look like what other websites hand out. When it was given is in it as well, but only this website
// can tell.

namespace Cantic\Maze;

final class Marks
{
    /** What cookies are called, put together from the words that websites use for them. */
    private const FRONT = ['', '', '', '_', '__', 'app_', 'site_', 'web_', 'my_', 'x_', 'www_', 's_'];
    private const STEMS = [
        'sid', 'uid', 'vid', 'cid', 'session', 'visitor', 'client', 'device', 'browser', 'user', 'guest', 'ref', 'src', 'state', 'ctx', 'node', 'region', 'prefs', 'settings', 'ui', 'view', 'layout', 'ab', 'exp', 'flags',
        'variant', 'cart', 'basket', 'store', 'currency', 'push', 'notice', 'banner', 'tour', 'seen', 'visit', 'entry', 'landing', 'campaign', 'source', 'origin', 'hash', 'sig', 'key', 'route', 'page', 'form', 'app',
    ];
    private const ENDS = ['', '', '', '_id', '_id', '_v1', '_v2', '_key', '_ref', '_data', '_info', '_state'];
    /** How a mark is written: in how many bytes, and whether in the letters that numbers are written in (hex), or in those of base64. */
    private const SHAPES = [[16, true], [20, true], [16, false], [24, false]];
    /** What is said along with a cookie, as the usual tools say it. */
    private const SAID = ['Path=/; HttpOnly', 'Path=/; HttpOnly; SameSite=Lax', 'Path=/; Max-Age=86400; HttpOnly; SameSite=Lax', 'Max-Age=604800; Path=/; HttpOnly; SameSite=Lax', 'path=/; samesite=lax; httponly'];
    /** So many names a website has for its marks: one of them may be a cookie of its own. */
    private const NAMES = 3;
    /** What is in a mark beside what was drawn for it, in letters of hex: when it was given, and what only the website can put to it. */
    private const WHEN = 8;
    private const SEAL = 12;

    /** @var string */
    private $siteKey;

    public function __construct(string $siteKey)
    {
        $this->siteKey = $siteKey;
    }

    private function digestOf(string $of): string
    {
        return hash('sha256', "cantic-decoy-$of:$this->siteKey");
    }

    private static function from(array $all, string $digest, int $at)
    {
        return $all[hexdec(substr($digest, $at, 4)) % count($all)];
    }

    /** @return string[] What marks are called on this website, the first one before the others. */
    public function names(): array
    {
        $names = [];
        for ($number = 0; $number < self::NAMES; $number++) {
            $digest = $this->digestOf("mark-name-$number");
            $name = self::from(self::FRONT, $digest, 0) . self::from(self::STEMS, $digest, 4) . self::from(self::ENDS, $digest, 8);
            $rest = ltrim($name, '_');
            $names[] = substr($name, 0, strlen($name) - strlen($rest)) . [$rest, strtr($rest, '_', '-'), str_replace('_', '', lcfirst(ucwords($rest, '_'))), $rest][hexdec(substr($digest, 12, 4)) % 4];
        }
        return $names;
    }

    /** What is said along with this website's marks. */
    public function saidAlong(): string
    {
        return self::from(self::SAID, $this->digestOf('mark-shape'), 4);
    }

    /** The time in a mark, hidden or shown again: the same is done for both. */
    private function turned(string $lot, string $when): string
    {
        return bin2hex((string) hex2bin($when) ^ (string) hex2bin(substr($this->digestOf("mark-time-$lot"), 0, self::WHEN)));
    }

    private function sealOf(string $lot, string $when): string
    {
        return substr($this->digestOf("mark-seal-$lot-$when"), 0, self::SEAL);
    }

    /** The mark that somebody is given for what they did at a time, in seconds: the same whenever they are given it, by any copy of the plugin. whose is the plugin's own name for them. */
    public function made(int $seconds, string $whose): string
    {
        [$bytes, $isHex] = self::from(self::SHAPES, $this->digestOf('mark-shape'), 0);
        $lot = substr($this->digestOf("mark-lot-$whose-$seconds"), 0, 2 * $bytes - self::WHEN - self::SEAL);
        $when = str_pad(dechex($seconds), self::WHEN, '0', STR_PAD_LEFT);
        $all = $lot . $this->turned($lot, $when) . $this->sealOf($lot, $when);
        return $isHex ? $all : rtrim(strtr(base64_encode((string) hex2bin($all)), '+/', '-_'), '=');
    }

    /** When a mark was given, in seconds, or null for what is none of this website's. */
    public function read(string $value): ?int
    {
        [$bytes, $isHex] = self::from(self::SHAPES, $this->digestOf('mark-shape'), 0);
        if ($isHex) {
            $all = preg_match('/^[0-9a-f]+$/D', $value) === 1 ? $value : '';
        } else {
            $all = preg_match('/^[\w-]{' . (int) ceil($bytes * 4 / 3) . '}$/D', $value) === 1 ? bin2hex((string) base64_decode(strtr($value, '-_', '+/'))) : '';
        }
        if (strlen($all) !== 2 * $bytes) {
            return null;
        }
        $cut = 2 * $bytes - self::WHEN - self::SEAL;
        [$lot, $seal] = [substr($all, 0, $cut), substr($all, $cut + self::WHEN)];
        $when = $this->turned($lot, substr($all, $cut, self::WHEN));
        return hash_equals($this->sealOf($lot, $when), $seal) ? (int) hexdec($when) : null;
    }
}
