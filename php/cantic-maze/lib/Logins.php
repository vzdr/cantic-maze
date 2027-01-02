<?php
// What somebody is signed in with. The same as logins.ts of the JavaScript plugin.
//
// A network address and the name of a browser are changed in a moment. What somebody is signed in with is not: to be anybody on a website they have to
// show what the website itself handed them for that, a cookie or a token. So this file knows a sign-in again, from whatever address it is shown and under
// whatever name. What was done with it is held against it there as well (Maze.php), and what is read with it is counted together wherever it is read from.
//
// Whoever is taken for somebody else here would be shut out for them. So nothing is followed that is not certain to be one person's own: only what the website handed out
// to somebody who said their name and signed in, and all of it together, but for what stays the same when somebody signs in anew. What was handed out twice is
// several people's. Whoever signs in anew begins anew, and whose account it is does not matter: twenty people may have one.
//
// PHP forgets everything when a request is over, and what is not written down is not known. So of whoever signs in it is written down what stands for
// what they were handed, and since when: a digest with the website's key in it, from which nobody can read anything, and never whose it is. Only of a program that a person runs by hand it is
// kept for a day whether the next login that it shows is somebody else's (Hands.php, Tokens.php): that is a digest as well. WordPress knows by itself since when
// somebody is signed in, and its cookies are one person's each: there nothing is written down at all.

namespace Cantic\Maze;

final class Logins
{
    /** So many different names of cookies are known, and of each so many that were handed out lately. */
    private const MOST_NAMES = 60;
    private const MOST_LATELY = 64;
    /** With fewer different ones that were handed out under a name nobody knows whether everybody is given another one. */
    private const DIFFERENT_ENOUGH = 3;
    /** Once so many were seen under a name, one in so many is still written down. */
    private const KNOWN_WELL = 20;
    /** Whoever presses twice may be handed the very same twice: a token has the second in it when it was made. */
    private const A_MOMENT = 10;
    /** No request shows more than so many, of so many cookies, and nothing is looked at that is longer, or so short that it could be guessed. */
    private const MOST_SHOWN = 16;
    private const MOST_COOKIES = 500;
    private const LONGEST = 8000;
    private const SHORTEST = 20;
    /** So much is read of what is sent to sign in, and of the answer. */
    private const MOST_READ = 65536;
    /** So long a sign-in is known after it was handed out last, and so long whose it is that somebody signed in to with a program run by hand. */
    private const KNOWN_FOR = 14 * 86400;
    private const WHOSE_FOR = 86400;
    /** A website that hands out another one with every page is not followed from one to the next where a person reads them: that would be something to write down each time. */
    private const HANDED_AGAIN = 60;
    /** Of what takes each other's place with every answer the last few are known: a browser asks for several things at once. */
    private const MOST_OF_ONE = 8;

    /** A form's own number stands on the page for whoever sends the form: it says nothing of who that is. */
    private const A_FORMS_OWN = '/csrf|xsrf|nonce/i';
    /** What a token is called in an answer. */
    private const A_TOKEN = '/(?:^|_)(?:token|jwt|session|session_id|sid|bearer|access|auth|credential)$/D';
    /** What the field is called in which somebody says who they are: by one of its words, by how it ends, or by all of it or its last word. */
    private const MAIL = ['mail', 'email', 'correo', 'courriel', 'posta'];
    private const A_USERS_NAME = ['username', 'userlogin', 'loginname', 'usuario', 'usuari', 'benutzer', 'benutzername', 'utente', 'utilisateur', 'identifiant', 'kennung'];
    private const OR_SO = [
        'user', 'login', 'log', 'account', 'accountname', 'accountnumber', 'accountid', 'identifier', 'identity', 'principal', 'handle', 'member', 'memberid', 'customerid', 'customernumber', 'userid', 'uid', 'uname', 'phone',
        'phonenumber', 'mobile', 'telefono', 'name',
        // The number of an identity card, or of somebody who studies or pays taxes.
        'dni', 'nif', 'nie', 'rut', 'rfc', 'curp', 'cpf', 'cedula', 'matricula', 'codicefiscale', 'documentnumber', 'numerodocumento', 'numdocumento', 'nrodocumento',
    ];

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;
    /** @var string */
    private $siteKey;
    /** @var string[] The names of cookies that this kind of website only gives to whoever signs in, each time another one. */
    private $proven;

    /** @param string[] $proven */
    public function __construct(Store $store, callable $now, string $siteKey, array $proven = [])
    {
        [$this->store, $this->now, $this->siteKey, $this->proven] = [$store, $now, $siteKey, $proven];
    }

    // ---- what a request shows, and what an answer hands out

    /** Whether nobody can guess a value: there is a long row in it of letters and digits as they were drawn. One in thirty has hardly a digit in it. */
    public static function isDrawn(string $value): bool
    {
        preg_match_all('/[A-Za-z0-9_-]{20,}/', substr($value, 0, self::LONGEST), $rows);
        foreach ($rows[0] as $row) {
            [$digits, $small, $large] = [preg_match_all('/\d/', $row), preg_match_all('/[a-z]/', $row), preg_match_all('/[A-Z]/', $row)];
            if (strlen(count_chars(substr($row, 0, 200), 3)) >= 9 && (($digits >= 1 && $small + $large >= 2) || ($small >= 3 && $large >= 3))) {
                return true;
            }
        }
        return false;
    }

    /**
     * What stands for one value, or null for one that somebody could guess: mark is the plugin's own name for it, the same as the JavaScript plugin's, and called the name of its cookie, of
     * its field with a colon behind it, or "" for one that stands in a header.
     *
     * @return array{mark: string, called: string}|null
     */
    private function thingOf(string $value, string $called): ?array
    {
        return strlen($value) < self::SHORTEST || strlen($value) > self::LONGEST || !self::isDrawn($value) ? null : ['mark' => $this->markOf($value), 'called' => $called];
    }

    private function markOf(string $value): string
    {
        return substr(hash('sha256', "cantic-decoy-login:$this->siteKey:$value"), 0, 16);
    }

    /** What kind of token a value is, with what stands for all of it. Null for any other (Tokens.php). */
    private function tokenOf(string $value, string $called): ?array
    {
        $token = Tokens::of($value, $called, $this->siteKey);
        return $token === null ? null : ['mark' => $this->markOf($value)] + $token;
    }

    /** The same as thingOf, of something that the website hands out: with what kind of token it is, if it is one. */
    private function handed(string $value, string $called): ?array
    {
        [$thing, $token] = [$this->thingOf($value, $called), $this->tokenOf($value, $called)];
        return $thing === null || $token === null ? $thing : $thing + ['token' => $token];
    }

    private static function isCookie(string $called): bool
    {
        return $called !== '' && substr($called, -1) !== ':';
    }

    /** One cookie: what it is called, and its value, as a website reads it. */
    private static function parted(string $pair): array
    {
        $parts = explode('=', $pair, 2);
        if (!isset($parts[1])) {
            return ['', ''];
        }
        $bare = (string) preg_replace('/^"(.*)"$/D', '$1', trim($parts[1]));
        $read = strpos($bare, '%') === false || preg_match('/%(?![0-9a-f]{2})/i', $bare) === 1 ? $bare : rawurldecode($bare);
        return [trim($parts[0]), $read === $bare || preg_match('//u', $read) === 1 ? $read : $bare];
    }

    private static function isNoSignIn(string $name): bool
    {
        return preg_match(self::A_FORMS_OWN, $name) === 1 || !Signs::mayBeASignIn($name);
    }

    /** Keys without the word before each that says of what kind it is, and no name of a cookie. One with a name and a password in it is another sign-in every time, and left out. */
    private static function keysOf(array $said): array
    {
        $keys = [];
        foreach (array_map('trim', $said) as $key) {
            strlen($key) < self::SHORTEST || preg_match('/^(?:basic|digest)\b/i', $key) === 1 || $keys[] = [trim((string) preg_replace('/^[\w-]{1,20}\s+/', '', $key)), ''];
        }
        return $keys;
    }

    /** @return array<int, array{0: string, 1: string}> What stands in the headers of a request by which the website may know who somebody is: each value, and the name of its cookie. */
    private static function valuesShown(array $headers): array
    {
        $shown = [];
        foreach (array_slice(explode(';', $headers['cookie'] ?? ''), 0, self::MOST_COOKIES) as $pair) {
            [$name, $value] = self::parted($pair);
            strlen($value) < self::SHORTEST || self::isNoSignIn($name) || $shown[] = [$value, $name];
        }
        return array_merge($shown, self::keysOf(array_map(static function (string $name) use ($headers): string {
            return $headers[$name] ?? '';
        }, array_merge(['authorization'], Rules::current()->visitors['keyHeaders']))));
    }

    /** @return array<int, array> The tokens that a request shows, in its cookies and in the headers for that, each with what stands for all of it (Tokens::of). */
    public function tokensIn(array $headers): array
    {
        return array_values(array_filter(array_map(function (array $shown): ?array {
            return $this->tokenOf(...$shown);
        }, self::valuesShown($headers))));
    }

    /** @return array<int, array{mark: string, called: string}> All that a request shows by which the website may know who somebody is, and first of all what was handed out here. */
    public function shownIn(array $headers, string $query): array
    {
        $fields = array_filter($query === '' ? [] : Signs::fieldsIn($query), static function (array $field): bool {
            return preg_match(Rules::current()->visitors['keyFields'], $field[0]) === 1;
        });
        $shown = array_map(function (array $one): ?array {
            return $this->thingOf(...$one);
        }, array_merge(self::valuesShown($headers), self::keysOf(array_column($fields, 1))));
        $things = array_values(array_column(array_filter($shown), null, 'mark'));
        if (count($things) <= self::MOST_SHOWN) {
            return $things;
        }
        // Nobody hides what the website goes by behind a hundred cookies of their own.
        $here = array_filter($things, function (array $thing): bool {
            return $this->recordOf($thing) !== null;
        });
        return array_slice(array_merge($here, array_diff_key($things, $here)), 0, self::MOST_SHOWN);
    }

    /** What the lines of an answer hand out that set a cookie. What a script on a page can read may be anything, but for what somebody is given for signing in. */
    public function setBy(array $cookies, bool $signsIn): array
    {
        $set = [];
        foreach ($cookies as $line) {
            [$name, $value] = self::parted(explode(';', $line, 2)[0]);
            if ($signsIn || preg_match('/;\s*httponly/i', $line) === 1 || isset($this->seenOf($name)['isPhps'])) {
                $set[] = self::isNoSignIn($name) ? null : $this->handed($value, $name);
            }
        }
        return array_values(array_filter($set));
    }

    /** What stands in some data, each with the name nearest to it. */
    private static function valuesIn($said, string $name = '', int $depth = 0): array
    {
        if (is_string($said) || is_int($said) || is_float($said)) {
            return [[$name, (string) $said]];
        }
        $found = [];
        if ((is_array($said) || $said instanceof \stdClass) && $depth < 6) {
            foreach (array_slice((array) $said, 0, 60, true) as $called => $inside) {
                array_push($found, ...self::valuesIn($inside, is_array($said) && is_int($called) ? $name : (string) $called, $depth + 1));
            }
        }
        return array_slice($found, 0, 200);
    }

    /** The tokens that an answer to a sign-in hands out in what it says. type is what kind of answer it says that it is. */
    public function saidBy(string $type, string $text): array
    {
        $said = preg_match('/\bjson\b/i', $type) === 1 && strlen($text) <= self::MOST_READ ? json_decode($text) : null;
        $tokens = [];
        foreach ($said === null ? [] : self::valuesIn($said) as [$name, $value]) {
            $tokens[] = preg_match(self::A_TOKEN, Signs::asRuled($name)) === 1 && preg_match(self::A_FORMS_OWN, $name) !== 1 ? $this->handed(trim($value), "$name:") : null;
        }
        return array_slice(array_values(array_filter($tokens)), 0, self::MOST_SHOWN);
    }

    /**
     * What stands in something that was sent, each with the name of its field. type is the kind of it, and form the fields where PHP took it for a form.
     *
     * @return array<int, array{0: string, 1: string}>
     */
    private static function fieldsSent(string $type, string $sent, ?array $form): array
    {
        if ($form !== null) {
            return self::valuesIn($form);
        }
        if ($sent === '' || strlen($sent) > self::MOST_READ) {
            return [];
        }
        if (preg_match('/^multipart\/form-data\b.*\bboundary="?([^";]{1,200})/i', $type, $border) === 1) {
            return array_map(static function (string $part): array {
                $said = explode("\n\n", str_replace("\r\n", "\n", $part), 2) + [1 => ''];
                return [preg_match('/\bname="([^"]{0,200})"/i', $said[0], $named) === 1 ? $named[1] : '', $said[1]];
            }, array_slice(explode("--$border[1]", $sent), 0, 60));
        }
        $data = json_decode($sent);
        return $data === null ? array_slice(Signs::fieldsIn($sent), 0, 60) : self::valuesIn($data);
    }

    /**
     * The name that somebody typed to say who they are when they signed in, or "". Where only a password is asked for, everybody who knows it may be handed the same. The name itself goes nowhere.
     */
    public static function nameTyped(string $type, string $sent, ?array $form = null): string
    {
        $secret = Rules::current()->sent['secret'];
        foreach (self::fieldsSent($type, $sent, $form) as [$name, $value]) {
            $field = self::fieldOf($name);
            [$words, $whole] = [explode('_', $field), str_replace('_', '', $field)];
            $isSo = array_intersect($words, self::MAIL) !== [] || in_array($whole, self::OR_SO, true) || in_array(end($words), self::OR_SO, true) || array_filter(self::A_USERS_NAME, static function (string $each) use ($whole): bool {
                return substr($whole, -strlen($each)) === $each;
            }) !== [];
            if ($isSo && trim($value) !== '' && preg_match($secret, $field) !== 1) {
                return trim($value);
            }
        }
        return '';
    }

    /** A field's own name: "user[email]", and "1_email" as Next.js writes the fields of its own forms. */
    private static function fieldOf(string $name): string
    {
        $parts = preg_split('/[[\].]+/', $name, -1, PREG_SPLIT_NO_EMPTY) ?: [''];
        return Signs::asRuled((string) preg_replace('/^\d+_/', '', (string) end($parts)));
    }

    /** Whether somebody typed a password in what was sent. */
    public static function typesAPassword(string $type, string $sent, ?array $form = null): bool
    {
        foreach (self::fieldsSent($type, $sent, $form) as [$name, $value]) {
            if (trim($value) !== '' && preg_match(Rules::current()->sent['signIn'], self::fieldOf($name)) === 1) {
                return true;
            }
        }
        return false;
    }

    /**
     * Who somebody says they are who signs in: all that they typed but the password, and without what an app says anew each time. "" where there is nothing of the kind. More than the name counts,
     * because a company's own may stand beside it that all of its people type. Where none of it goes by a word for a name that is known here it begins with a question mark: then it may be a name by
     * another word, in any language there is, or something of the page's that stands beside the password.
     */
    public static function signsInAs(string $type, string $sent, ?array $form = null): string
    {
        $isNamed = self::nameTyped($type, $sent, $form) !== '';
        if (!$isNamed && !self::typesAPassword($type, $sent, $form)) {
            return '';
        }
        ['secret' => $secret, 'everyTime' => $everyTime, 'everyTimeIn' => $everyTimeIn] = Rules::current()->sent;
        $said = [];
        foreach (self::fieldsSent($type, $sent, $form) as [$name, $value]) {
            [$field, $value] = [self::fieldOf($name), strtolower(trim($value))];
            if ($value !== '' && preg_match($secret, $field) !== 1 && preg_match($everyTime, $field) !== 1 && preg_match($everyTimeIn, $field) !== 1) {
                $said[] = "$field=$value";
            }
        }
        return ($isNamed || $said === [] ? '' : '?') . implode("\n", $said);
    }

    // ---- what is known of it

    /** What was seen of the cookies and tokens that go by a name: how many different ones were handed out, some of the latest, and what is known of them (isShared, isRenewed, stays, isPhps). */
    private function seenOf(string $called): array
    {
        return ($this->store->get('cookies')[$called] ?? []) + ['different' => 0, 'lately' => []];
    }

    /** Whether the website hands out a cookie of that name itself. */
    public function isTheirs(string $name): bool
    {
        return in_array($name, $this->proven, true) || $this->seenOf($name)['different'] > 0;
    }

    /** Notes a cookie of which PHP itself says that it is one browser's each: the one that its sessions go by. */
    public function isPhps(string $name): void
    {
        if (!isset($this->seenOf($name)['isPhps'])) {
            $this->noteNames([$name], static function (array $seen): array {
                return ['different' => max(self::KNOWN_WELL, $seen['different']), 'isPhps' => true] + $seen;
            });
        }
    }

    /** @param string[] $names */
    private function noteNames(array $names, callable $change): void
    {
        $this->store->change('cookies', static function (array $all) use ($names, $change): array {
            foreach ($names as $name) {
                $all = [$name => $change(($all[$name] ?? []) + ['different' => 0, 'lately' => []], $name)] + $all;
            }
            // Many a website makes a name up for every visitor. Those never come to more than one, and make room first.
            uasort($all, static function (array $one, array $other): int {
                return ($other['different'] >= self::DIFFERENT_ENOUGH) <=> ($one['different'] >= self::DIFFERENT_ENOUGH);
            });
            return array_slice($all, 0, self::MOST_NAMES, true);
        }, self::KNOWN_FOR);
    }

    /**
     * What is written down of something that came with a sign-in: which one that is (id), when it was (at), whether the website surely took it (isSure) and since when whoever shows it is
     * known, the names of its cookies, what it was called, and what stands for the first of all that took each other's place (chain) and for the latest of them. Of a website that knows it by itself nothing is written, and each of its cookies stands for itself. Null for anything else.
     */
    private function recordOf(array $thing): ?array
    {
        $isProven = in_array($thing['called'], $this->proven, true);
        return $isProven ? ['id' => $thing['mark'], 'called' => $thing['called'], 'isNamed' => true, 'cookies' => [$thing['called']], 'since' => PHP_INT_MAX, 'at' => 0, 'chain' => $thing['mark']] : $this->store->get("l-in-{$thing['mark']}");
    }

    /** Whether every visitor is handed another one under a name, as far as that was seen. */
    private function isAnotherForEach(string $called): bool
    {
        $seen = $this->seenOf($called);
        return !isset($seen['isShared']) && $seen['different'] >= self::DIFFERENT_ENOUGH;
    }

    private function isFollowed(string $called): bool
    {
        $seen = $this->seenOf($called);
        return !isset($seen['isShared']) && (isset($seen['isRenewed']) || !isset($seen['stays']));
    }

    /** Notes that something was handed out, and whether that is more than one person's by now. Of a name that is known well hardly any is written down. */
    private function note(array $thing): void
    {
        [$seen, $short, $called, $now] = [$this->seenOf($thing['called']), substr($thing['mark'], 0, 8), $thing['called'], ($this->now)()];
        $record = $this->store->get("l-in-{$thing['mark']}");
        $isTwice = isset($seen['lately'][$short]) ? $now - $seen['lately'][$short] > self::A_MOMENT : $record !== null && $now - $record['at'] > self::A_MOMENT;
        $isKnownWell = $seen['different'] >= self::KNOWN_WELL;
        if (isset($seen['isShared']) || (!$isTwice && (isset($seen['lately'][$short]) || ($isKnownWell && hexdec(substr($thing['mark'], 8, 4)) % self::KNOWN_WELL !== 0)))) {
            return;
        }
        $this->noteNames([$called], static function (array $seen) use ($short, $isTwice, $isKnownWell, $now): array {
            // One stands for all that were left out.
            return $isTwice ? ['isShared' => true] + $seen : ['different' => $seen['different'] + ($isKnownWell ? self::KNOWN_WELL : 1), 'lately' => array_slice([$short => $now] + $seen['lately'], 0, self::MOST_LATELY, true)] + $seen;
        });
    }

    private function keep(array $thing, array $record): void
    {
        $this->store->put("l-in-{$thing['mark']}", $record, self::KNOWN_FOR);
    }

    /** @return array<int, array{mark: string, called: string}> What is handed out that was not shown: many a website says with every answer what somebody has already. */
    private static function newIn(array $out, array $shown): array
    {
        $has = array_column($shown, null, 'mark');
        return array_values(array_filter($out, static function (array $thing) use ($has): bool {
            return !isset($has[$thing['mark']]);
        }));
    }

    /**
     * Notes what the website handed out to somebody who signed in. shown is what the request showed, isNamed whether they said their name, isSure whether it is certain that the website took it, and
     * whose what stands for that name where that is kept.
     */
    public function signsIn(array $shown, array $out, bool $isNamed, bool $isSure, string $whose = ''): void
    {
        $now = ($this->now)();
        $its = array_values(array_filter(array_map([$this, 'recordOf'], $shown)));
        $news = self::newIn($out, $shown);
        // What stays when somebody signs in is not what they are signed in with: a company, a device, or a number that whoever uses this browser goes on with. If it were followed nobody could
        // get rid of what somebody else did with it.
        $names = $isNamed ? array_filter(array_unique(array_column($its, 'called')), [self::class, 'isCookie']) : [];
        $renewed = array_intersect($names, array_column($news, 'called'));
        $isNews = array_filter($names, function (string $name) use ($renewed): bool {
            return !isset($this->seenOf($name)[in_array($name, $renewed, true) ? 'isRenewed' : 'stays']);
        });
        $isNews === [] || $this->noteNames($names, static function (array $seen, string $name) use ($renewed): array {
            return [in_array($name, $renewed, true) ? 'isRenewed' : 'stays' => true] + $seen;
        });
        array_map([$this, 'note'], $news);
        // Many a website goes on by what it handed somebody when they first came, once they have signed in.
        $brought = $news !== [] ? $news : array_values(array_filter($shown, function (array $thing): bool {
            return self::isCookie($thing['called']) && $this->isAnotherForEach($thing['called']);
        }));
        $id = $brought === [] ? '' : substr(hash('sha256', "$now {$brought[0]['mark']}"), 0, 16);
        $id === '' || $whose === '' || $this->store->put("l-whose-$id", [$whose], self::WHOSE_FOR);
        foreach ($brought as $thing) {
            $this->keep($thing, [
                'id' => $id, 'called' => $thing['called'], 'isNamed' => $isNamed, 'isSure' => $isSure, 'cookies' => array_values(array_filter(array_unique(array_column($brought, 'called')), [self::class, 'isCookie'])),
                // Whoever was known before is known still: a token lives for some minutes, and what it is changed for says nothing new of them.
                'since' => min($now, ...array_merge([$now], array_column($its, 'since'))), 'at' => $now, 'chain' => $thing['mark'], 'latest' => [$thing['mark']],
            ]);
        }
    }

    /** Notes what the website handed out at any other time. isTools is whether that was to a program: only of one it is written down with every answer. */
    public function handsOut(array $shown, array $out, bool $isTools): void
    {
        foreach (self::newIn($out, $shown) as $thing) {
            // What takes the place of a cookie that came with a sign-in goes on for it. What is handed out beside it may be for somebody else.
            $before = null;
            foreach (array_filter(array_map([$this, 'recordOf'], $shown)) as $one) {
                $before = $before ?? ($one['called'] === $thing['called'] ? $one : null);
            }
            if ($before !== null && ($this->recordOf($thing)['id'] ?? '') === $before['id']) {
                // Two pages that were asked for at once.
                continue;
            }
            $this->note($thing);
            if ($before !== null && ($isTools || ($this->now)() - ($before['last'] ?? $before['at']) >= self::HANDED_AGAIN)) {
                $latest = array_merge($before['latest'], [$thing['mark']]);
                foreach (array_splice($latest, 0, -self::MOST_OF_ONE) as $old) {
                    $this->store->forget("l-in-$old");
                }
                $this->keep($thing, ['latest' => $latest, 'last' => ($this->now)()] + $before);
            }
        }
    }

    /** Notes that somebody made something of what came with a sign-in (Tokens.php): whoever shows it has that one as well. The first few are enough, because whoever makes many is held by then. */
    public function isMadeOf(string $mark, string $own): void
    {
        $its = $this->store->get("l-in-$own");
        if ($its !== null && ($its['made'] ?? 0) < self::MOST_OF_ONE && $this->store->get("l-in-$mark") === null) {
            $its['made'] = ($its['made'] ?? 0) + 1;
            $this->keep(['mark' => $own], $its);
            $this->keep(['mark' => $mark], $its);
        }
    }

    /** The sign-in that is shown, where it is certain that only one person has it: what is written down of it. */
    public function signInOf(array $shown): ?array
    {
        $its = [];
        foreach ($shown as $thing) {
            $record = $this->recordOf($thing);
            if ($record !== null && $record['isNamed'] && $this->isFollowed($record['called'])) {
                $its[$record['id']][] = $record;
            }
        }
        $isKnownByItself = false;
        $whole = array_filter($its, function (array $records) use (&$isKnownByItself): bool {
            $has = array_column($records, 'called');
            $isKnownByItself = $isKnownByItself || array_intersect($has, $this->proven) !== [];
            // Of a token it takes no more: it is only shown where it opens something.
            return array_filter($has, [self::class, 'isCookie']) !== $has || array_diff(array_filter($records[0]['cookies'], [$this, 'isFollowed']), $has) === [];
        });
        // A server may show its own beside that of each customer it asks for: then nobody knows whose doing it is. The cookies that this kind of website gives to somebody are of one sign-in.
        return count($whole) === 1 || $isKnownByItself ? array_values($whole)[0][0] : null;
    }

    /** @return string[] By what the sign-in is held that is shown. */
    public function heldBy(array $shown): array
    {
        $signIn = $this->signInOf($shown);
        $proven = array_values(array_filter($shown, function (array $thing): bool {
            return in_array($thing['called'], $this->proven, true);
        }));
        return $proven !== [] ? array_column($proven, 'mark') : ($signIn === null ? [] : [$signIn['id']]);
    }

    /** What stands for the name that somebody typed who signed in with a program run by hand and was handed the sign-in that goes by an id. "" where nobody knows it, and after a day. */
    public function whoseIs(string $id): string
    {
        return $this->store->get("l-whose-$id")[0] ?? '';
    }

    /** What stands for the one thing that by itself stands for the sign-in that is shown, wherever it is. Null where it takes several. */
    public function soleOf(array $shown): ?string
    {
        $signIn = $this->signInOf($shown);
        $its = array_values(array_filter($signIn === null ? [] : $shown, function (array $thing) use ($signIn): bool {
            $record = $this->recordOf($thing);
            return $record !== null && $record['id'] === $signIn['id'] && $this->isFollowed($record['called']);
        }));
        foreach ($its as $thing) {
            if (!self::isCookie($this->recordOf($thing)['called'] ?? '')) {
                return $thing['mark'];
            }
        }
        return count($its) === 1 ? $its[0]['mark'] : null;
    }

    /** When somebody signed in last with what is shown, as far as that was written down. */
    public function signedInAt(array $shown): int
    {
        return max(0, ...array_merge([0], array_column(array_filter(array_map([$this, 'recordOf'], $shown)), 'at')));
    }

    /** @return string[] What stands for each thing that is shown and came with a sign-in. It stays the same where the website changes one for the next. Several people may have the same. */
    public function givenOf(array $shown): array
    {
        return array_column(array_filter(array_map([$this, 'recordOf'], $shown)), 'chain');
    }

    /** @return string[] What stands for whatever is certain to be this one visitor's: their sign-in, or a cookie of which every stranger is handed another one. */
    public function ownOf(array $shown): array
    {
        $signIn = $this->signInOf($shown);
        $asAStranger = array_filter($shown, function (array $thing): bool {
            return $this->recordOf($thing) === null && $this->isAnotherForEach($thing['called']);
        });
        return array_merge($signIn === null ? [] : [substr(hash('sha256', "sign-in {$signIn['id']}"), 0, 16)], array_values(array_column($asAStranger, 'mark')));
    }

    /** Whether something is shown that somebody was given for signing in before a time, and that is none of the others. */
    public function isKnownBefore(array $shown, int $before, array $others): bool
    {
        foreach (array_filter(array_map([$this, 'recordOf'], $shown)) as $record) {
            if ($record['since'] < $before && !in_array($record['chain'], $others, true)) {
                return true;
            }
        }
        return false;
    }

    /** Whether something is shown that somebody was given from one time to another for a sign-in that the website surely took, and that is none of the others. */
    public function isNewIn(array $shown, int $since, int $until, array $others = []): bool
    {
        foreach (array_filter(array_map([$this, 'recordOf'], $shown)) as $record) {
            if ($record['since'] >= $since && $record['since'] < $until && ($record['isSure'] ?? false) && !in_array($record['chain'], $others, true)) {
                return true;
            }
        }
        return false;
    }
}
