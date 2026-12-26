<?php
// How a website says that a password was wrong. The same as signed.ts of the JavaScript plugin.
//
// An API says it with a number. Most websites do not: they show the page again that it was typed on, or send whoever typed it back there, and an older API says it in the text of an
// answer that is fine otherwise. Taken by the number alone one wrong password after the other looks like as many visits. So where somebody typed a password at an address that has
// to do with signing in, this file reads what came back. Where that is not certain it counts as right: a wrong one that is missed costs a guess, and a right one that is taken for
// wrong could cost a front end that signs in a whole company. WordPress says itself what came of a sign-in, and is not asked in this way.

namespace Cantic\Maze;

final class Signed
{
    private const A_PASSWORD = '/\btype\s{0,5}=\s{0,5}["\']?password\b/i';
    /** So many places are looked at in a page, and so far back for the field that it stands in. */
    private const MOST_PLACES = 200;
    private const LONGEST_FIELD = 2000;
    /** What follows a word for signing in where the password was right: "/login/success", and "/login/2fa" where something more is asked for. */
    private const WAS_RIGHT = '~[/?&=_-](?:success\w*|succeeded|completed?|done|ok|welcome|callback|continue|logged_?in|2fa|mfa|otp|totp|sms|codes?|two[-_]?factor|second|step|verify|verification|challenge|confirm|device|passkey|webauthn)\b~i';
    /** And what follows it where it was wrong, whatever else does. */
    private const WAS_WRONG = '~[/?&=_-](?:errors?|err|fail\w*|invalid|wrong|denied|bad|incorrect)\b~i';
    private const NO = '/^(?:error|errors|err|fail|failed|failure|invalid|denied|unauthori[sz]ed|forbidden|wrong|ko|nok|no|false|0|-1)$/iD';
    /** By which names an API says whether something worked, and by which that something did not. */
    private const WORKED = ['success', 'ok', 'status', 'result', 'valid', 'authenticated', 'loggedin', 'isauthenticated', 'issuccess'];
    private const DID_NOT = ['error', 'errors', 'err', 'errormessage', 'errorcode'];
    /** What it says where it asks for something more, once the password was right, and what where that was wrong. */
    private const ASKS_FOR_MORE = '/2fa|mfa|otp|twofactor|twostep|secondfactor|multifactor|onetime|authenticator/';
    private const IS_WRONG = '/invalid|wrong|incorrect|fail|expired|denied|mismatch/';

    /** Whether a page has a field in it where somebody types a password. */
    private static function asksForAPassword(string $page): bool
    {
        for ($at = 0, $places = 0; $places < self::MOST_PLACES && preg_match(self::A_PASSWORD, $page, $found, PREG_OFFSET_CAPTURE, $at) === 1; $places++) {
            $index = $found[0][1];
            $before = substr($page, max(0, $index - self::LONGEST_FIELD), min($index, self::LONGEST_FIELD));
            $opens = strrpos($before, '<');
            if ($opens !== false && preg_match('/^<input\s/i', substr($before, $opens, 7)) === 1 && strpos($before, '>', $opens) === false) {
                return true;
            }
            $at = $index + strlen($found[0][0]);
        }
        return false;
    }

    /** Whether an answer sends its visitor back to where they signed in. */
    public static function leadsBack(string $path, string $to): bool
    {
        preg_match('~^((?:https?:)?//[^/?#]*)?([^?#]*)~i', $to, $parts);
        [$host, $there] = [$parts[1] ?? '', $parts[2] ?? ''];
        $plain = static function (string $address): string {
            return substr($address, -1) === '/' ? substr($address, 0, -1) : $address;
        };
        // Rails has the form for "/session" at "/session/new".
        $isSame = $there === '' ? $host === '' && $to !== '' : in_array($plain($there), [$plain($path), $plain($path) . '/new'], true) || substr($plain($path), -strlen('/' . $plain($there))) === '/' . $plain($there);
        $said = substr($to, strlen($host));
        return ($isSame || Signs::isSignIn($there)) && (preg_match(self::WAS_WRONG, $said) === 1 || preg_match(self::WAS_RIGHT, $said) !== 1);
    }

    private static function inOne(string $said): string
    {
        return strtolower(str_replace(['-', '_', ' '], '', substr($said, 0, 200)));
    }

    private static function isSomething($value): bool
    {
        return $value !== null && $value !== false && $value !== 0 && $value !== 0.0 && $value !== '';
    }

    /** Whether data says that something did not work: {"success":false}, {"status":"error"}, {"error":"Wrong password"}, and an address with an error in it to go on to. */
    private static function saysNo(string $text): bool
    {
        $said = json_decode($text);
        if ($said === false) {
            return true;
        }
        if (!is_object($said)) {
            return false;
        }
        $words = array_map([self::class, 'inOne'], array_filter(get_object_vars($said), 'is_string'));
        $asksForMore = preg_grep(self::ASKS_FOR_MORE, $words) !== [];
        foreach (get_object_vars($said) as $name => $value) {
            $asksForMore = $asksForMore || (self::isSomething($value) && preg_match(self::ASKS_FOR_MORE, self::inOne((string) $name)) === 1);
        }
        if ($asksForMore && preg_grep(self::IS_WRONG, $words) === []) {
            return false;
        }
        foreach (get_object_vars($said) as $name => $value) {
            $called = self::inOne((string) $name);
            if (in_array($called, self::WORKED, true)) {
                if ($value === false || $value === 0 || (is_string($value) && preg_match(self::NO, trim($value)) === 1)) {
                    return true;
                }
            } elseif (in_array($called, self::DID_NOT, true)) {
                if (self::isSomething($value) && $value !== [] && !(is_object($value) && get_object_vars($value) === [])) {
                    return true;
                }
            } elseif ($called === 'url' && is_string($value) && preg_match('/[?&]error=/i', $value) === 1) {
                return true;
            }
        }
        return false;
    }

    /** Whether what a sign-in was answered with, which is fine by its number, says that it was wrong. */
    public static function saysItWasWrong(string $type, string $text): bool
    {
        // PHP says of what does not say what it is that it is a page.
        return Leaks::isPage($type) || ($type === '' && strncmp(ltrim($text), '<', 1) === 0) ? self::asksForAPassword($text) : self::saysNo($text);
    }
}
