<?php
// The part of Cantic Maze that lives inside a PHP website.
//
// It keeps to the same rules as the JavaScript plugin. They are written out at the top of its
// core.ts, and php/test holds this file to them. In short:
//
//   - An ordinary visitor's request is read on the website's own machine and sent nowhere. No
//     ordinary visitor is ever given a cookie, and nothing is kept of one before the website first
//     turns them away.
//   - A program that shows a sure sign of a hunt is held, a person's browser for three different
//     ones within ten minutes. Nothing a visitor says of itself lets it off.
//   - Whoever is held gets the very answer a stranger gets. In PHP that takes no second request:
//     the visitor's own request is made a stranger's before the website looks at it.
//   - What it sends to change something never reaches the website.
//   - Whatever goes wrong here, the website carries on for everybody else as if this were not there, and
//     whoever is held gets no more than a stranger.
//
// It works by itself. With a key of the maze service's it also has a maze, and an owner's page.

namespace Cantic\Maze;

// phpcs:disable WordPress.Security.ValidatedSanitizedInput, WordPress.Security.NonceVerification -- what came with a request is looked at here letter by letter, as it came, for
// tricks in it. Put right first, there would be nothing left to see. None of it is printed, stored or acted upon as somebody's wish.

/** One request, as the web server handed it over. */
final class Request
{
    /** @var string */
    public $method;
    /** @var string The address as it was sent, from its first slash and with its query. */
    public $target;
    /** @var string */
    public $path;
    /** @var string */
    public $query;
    /** @var array<string, string> By name, in small letters. */
    public $headers;
    /** @var string The address the connection came from. */
    public $connected;
    /** @var bool */
    public $https;
    /** @var string The address of a made-up visitor, when the owner is having it shown to them. */
    public $playedAs = '';
    /** @var string The address as the counts see it: some websites say in the query what others say in the address. */
    public $place;
    /** @var string|null What was sent with it, where that is not PHP's to say: in a test. */
    public $sent = null;
    /** @var array{0: array, 1: array}|null What PHP made of it, where PHP took it for a form: $_POST and $_FILES, as they were when somebody first asked. */
    private $asForm = null;

    public function __construct(string $method, string $target, array $headers, string $connected, bool $https = true)
    {
        $this->method = strtoupper($method);
        $this->target = $target === '' || $target[0] !== '/' ? '/' . ltrim((string) preg_replace('~^[a-z]+://[^/]*~i', '', $target), '/') : $target;
        $cut = explode('?', explode('#', $this->target)[0], 2);
        $this->path = $cut[0];
        $this->query = $cut[1] ?? '';
        $this->place = $this->path;
        $this->headers = $headers;
        $this->connected = $connected;
        $this->https = $https;
    }

    /** Its address as it is remembered (Signs::inShort). */
    public function inShort(): string
    {
        return Signs::inShort($this->place, strlen(($this->https ? 'https://' : 'http://') . $this->host() . $this->target));
    }

    /** The request PHP is answering. */
    public static function now(): self
    {
        $headers = [];
        foreach ($_SERVER as $name => $value) {
            // Some web servers pass on headers that were never sent, with nothing in them.
            if (is_string($value) && $value !== '' && strncmp((string) $name, 'HTTP_', 5) === 0) {
                $headers[strtolower(str_replace('_', '-', substr($name, 5)))] = $value;
            }
        }
        foreach (['CONTENT_TYPE' => 'content-type', 'REDIRECT_HTTP_AUTHORIZATION' => 'authorization'] as $name => $header) {
            if (isset($_SERVER[$name]) && is_string($_SERVER[$name]) && $_SERVER[$name] !== '' && !isset($headers[$header])) {
                $headers[$header] = $_SERVER[$name];
            }
        }
        if (!isset($headers['authorization'])) {
            // Apache keeps this one to itself. Whoever wants to know asks PHP for it in another way.
            $said = isset($_SERVER['PHP_AUTH_USER']) ? 'Basic ' . base64_encode($_SERVER['PHP_AUTH_USER'] . ':' . ($_SERVER['PHP_AUTH_PW'] ?? '')) : (self::asPhpHasThem()['authorization'] ?? '');
            $headers += $said === '' ? [] : ['authorization' => $said];
        }
        $https = (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') || strncmp($headers['x-forwarded-proto'] ?? '', 'https', 5) === 0;
        return new self((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'), (string) ($_SERVER['REQUEST_URI'] ?? '/'), $headers, (string) ($_SERVER['REMOTE_ADDR'] ?? ''), $https);
    }

    /**
     * The headers as PHP itself hands them to whoever asks it, by their names in small letters. No code can change those.
     *
     * @return array<string, string>
     */
    public static function asPhpHasThem(): array
    {
        return function_exists('getallheaders') ? array_filter(array_change_key_case((array) getallheaders()), static function ($value) {
            return $value !== '';
        }) : [];
    }

    public function host(): string
    {
        return $this->headers['x-forwarded-host'] ?? $this->headers['host'] ?? '';
    }

    /** Whether anything was sent with it, as far as that is said before it is read. */
    public function hasSent(): bool
    {
        $length = trim((string) ($_SERVER['CONTENT_LENGTH'] ?? ''));
        return $this->sent !== null || isset($this->headers['transfer-encoding']) || ($length === '' ? !in_array($this->method, ['GET', 'HEAD'], true) : $length !== '0');
    }

    /** What PHP made of what was sent with it, where PHP took it for a form: its fields and its files. Null for anything else. */
    public function form(): ?array
    {
        if ($this->asForm === null && $this->sent === null && ($_POST !== [] || $_FILES !== [])) {
            // It is kept as it is now: WordPress writes in it later.
            $this->asForm = [$_POST, $_FILES];
        }
        return $this->asForm;
    }

    /** The beginning of what was sent with it, as it was sent. It stays where it is, for whoever reads it next. */
    public function sent(int $most): string
    {
        [$form, $sent] = [$this->form(), $this->sent ?? (string) @file_get_contents('php://input', false, null, 0, $most)];
        // Of a form that is sent in parts PHP keeps nothing but what it made of it.
        return substr($sent === '' && $form !== null ? Sent::asItWas(...$form) : $sent, 0, $most);
    }

    /**
     * Whether it may be the website's to read what was sent before anybody else does. Since version 8.4 PHP takes a form apart that comes in another way than
     * by POST, for whoever asks it to (request_parse_body), and finds nothing in it any more once somebody has read it.
     */
    public function isReadOnce(): bool
    {
        return PHP_VERSION_ID >= 80400 && $this->sent === null && !in_array($this->method, ['GET', 'HEAD', 'POST'], true) && preg_match(Sent::IS_A_FORM, $this->headers['content-type'] ?? '') === 1;
    }

    /** @return \Generator<array{0: string, 1: bool}> All of what was sent with it, piece by piece, and of each whether it is the last one. It stays where it is as well. */
    public function pieces(): \Generator
    {
        $open = $this->sent === null ? @fopen('php://input', 'rb') : false;
        $from = function (int $at) use ($open): string {
            return $open === false ? (string) substr($this->sent ?? '', $at, Sent::LOOKED_AT) : (string) @stream_get_contents($open, Sent::LOOKED_AT);
        };
        for ([$piece, $at] = [$from(0), 0]; $piece !== ''; $piece = $next) {
            $next = $from($at += strlen($piece));
            yield [$piece, $next === ''];
        }
    }
}

/** What becomes of one request, when the website does not simply answer it. */
final class Outcome
{
    /** Answer it with this, in the website's place. */
    public const ANSWER = 'answer';
    /** Let the website answer it as a stranger's. */
    public const OUTSIDE = 'outside';
    /** Turn it away: it would have changed something. */
    public const REFUSE = 'refuse';

    /** @var string */
    public $do;
    /** @var int */
    public $status = 200;
    /** @var array<int, array{0: string, 1: string}> */
    public $headers = [];
    /** @var string */
    public $body = '';
    /** @var int|null Since when the visitor is held for something it did itself, where the answer may carry its mark. */
    public $since = null;
    /** @var bool Whether it is the maze's answer. */
    public $isMazes = false;
    /** @var int|null How long it is, where that is said whatever the website's own pages do: of a file, and of what somebody only asked about. */
    public $length = null;

    public function __construct(string $do)
    {
        $this->do = $do;
    }
}

/** Who sent a request, by the plugin's own names. */
final class Who
{
    /** @var string "program", "person", or "sent": another website, or something a page shows, made a person's browser ask. */
    public $kind;
    /** @var string */
    public $visitor;
    /** @var string[] What is held along with it, and what it is held under as well. */
    public $along;
    public $under;
    /** @var string The network address: for what else there is a program. Empty where many people come from it. */
    public $address;
    /** @var string */
    public $network;
    /** @var string The network it came from, also where it asks on behalf of somebody. */
    public $place;
    /** @var string All that has the shape of a browser there. */
    public $crowd;
    /** @var bool Set where many people come from one address: nobody is held under this name. */
    public $shared;
    /** @var string What this browser is remembered by at its address, whatever made it ask. Empty for a program. */
    public $face;
    /** @var string The name of the program itself, whoever it asks for. Empty for a browser. */
    public $program;
    /** @var string The name of the sign-in that a program shows: what somebody does with their own is held against that one. Empty for one that shows none, and for a browser. */
    public $signedIn = '';
    /** @var string That sign-in as Given.php knows it, and the name for all programs that go by the same one, wherever they ask from. */
    public $signIn = '';
    /** @var callable(): string The sign-in or the key that this very request shows, whoever sent it: many people may have the very same browser at one address, and each has a sign-in of their own. */
    public $shows;
    public $look = '';
    /** @var string What it is counted by together with all of its kind at its address. */
    public $together;
    /** @var callable(): array<int, array<string, string>> What this request shows by which the website may know who it is from, wherever they are (Logins.php). */
    public $things;
    /** @var bool Whether it is a program that a person runs by hand (Signs::isOnesOwnTool). Only of such a one it is counted what it reads with a person's sign-in. */
    public $isByHand = false;
    /** @var bool Whether a browser fetches it ahead, for a page of the website's own. */
    public $isAhead = false;
}

final class Maze
{
    public const VERSION = '0.17.0';
    public const ENDPOINT = 'https://maze.cantic.ai';

    /** How long a visitor is held after the last sign it showed. */
    private const HOLD = 86400;
    /**
     * How long a person's browser is. Whoever works beside them with the same browser cannot be told from
     * them by anything but what they do. The mark of the one who hunted counts for no longer than that.
     */
    private const HOLD_PERSON = 3600;
    private const HOLD_NEARBY = 1800;
    private const HOLD_COUNTED = 3600;
    private const LATELY = 600;
    /** How many browsers are remembered of one address. */
    private const MOST_FACES = 64;
    private const DAY = 86400;
    private const WEEK = 604800;
    private const LONGEST_TTL = 3600;
    /**
     * How old the list may be when a program comes that nothing is known of yet, and when it is another
     * one: another copy of the plugin may have caught it a moment ago. For everybody else it is as good as it says.
     */
    private const RECENT = 10;
    private const RECENT_ENOUGH = 30;
    /**
     * And how old it may be where somebody is held by nothing else. It names whom the other copies hold, and not until when. On a website where nobody came by for hours it would shut out
     * people whose time is over long since. So whoever is held by an older one alone waits for the next, and nobody else ever does. LISTS_APART is how long one request leaves asking to another.
     */
    private const LISTED_LATELY = 120;
    private const LISTS_APART = 30;
    /** How often a held visitor is given its mark, for as long as it does not show it. */
    private const MARK_AGAIN = 600;
    /** What one who is held was made up for by an answer of the website's: such a one may still sign in. */
    private const LIGHT = ['walked', 'refused', 'rejected', 'census', 'loot', 'many-names'];
    /** What is said of something in the place of a sign that not every version of the service knows, to one that does not list it. */
    private const SAID_BEFORE = ['accounts' => 'harvest', 'forged' => 'exploit', 'many-names' => 'sign-in'];
    private const CAUGHT_FOR = 30 * 86400;
    /** So many names can stand behind one that is held. Where there are more it stays held for as long as that lasts. */
    private const MOST_GROUNDS = 20;
    /** The ways to ask of whoever reads a website or fills in a form. File servers and calendars are asked in others too. */
    private const ASKS_LIKE_A_VISITOR = ['GET', 'HEAD', 'POST'];
    /** How often a visitor may still try to sign in while it is held only for what it was refused. */
    private const SIGN_INS_WHILE_COUNTED = 3;
    /**
     * After so long they have as many tries again where many people's sign-ins were wrong ("many-names"), and not only after an hour: the website may know them again any minute, and the first right one
     * lets all of them go. Whoever guesses has as many by that as somebody who is not held at all, and takes care to stay just below what is counted: twenty-four in ten minutes.
     */
    private const TRIES_OF_MANY = 90;
    /**
     * How often in an hour that begins anew because the website took a sign-in. Many a company has the very same browser on every computer, and all of its people sign in there within half an hour. With a
     * login of their own to put in between, whoever guesses has fewer guesses by that than anybody has who is not held.
     */
    private const SIGN_INS_BESIDE = 40;
    /** So often in an hour somebody who is only held for what the website refused them is let go by a sign-in that the website takes. After that they stay held. */
    private const COMES_BACK = ['program' => ['most' => 20, 'atOnce' => 0], 'person' => ['most' => 5, 'atOnce' => 10]];
    /** Of so many sign-ins that were shown when a name was held it is written down which they were. */
    private const MOST_SHOWN = 64;
    /** How long the website's word stands for how it answers a stranger, in seconds, and where it had nothing. */
    private const ASKED_FOR = 600;
    private const NOTHING_FOR = 60;
    /** A sign-in that the website answered so often before something hunted from the same address is not the hunter's. */
    private const ANSWERED_BEFORE = 3;
    /** So long before a list came at the most something was caught that is new on it. */
    private const LISTED_LATER = 60;
    /** What stands behind the name of a script in an address says nothing of what runs there. */
    private const BEHIND_A_SCRIPT = '~\.(?:php\d?|phtml|phar)/~i';
    /** So many people with one and the same mark within ten minutes did not each earn it. */
    private const MANY_WITH_ONE_MARK = 4;
    /** How long the cookie stands that somebody who works on the website has. */
    public const OWNERS_FOR = 30 * 86400;
    /** So long what was held is known after it was let go: it may stand on the service's list for a moment longer. */
    private const SOON_KNOWN = 300;
    private const NAME = '/^[0-9a-f]{16}$/D';
    private const ADDRESS = '~^(?!.*//)/[A-Za-z0-9._\~/-]{1,200}$~D';
    private const AREA = '~^(?:/[A-Za-z0-9._\~-]+){1,6}/$~D';
    /** An address the way the plugin names it to the service: with a mark in the place of a record. */
    private const PLACE = '~^/[\w.\~%@:+,#/-]{0,300}$~D';
    private const MOST_PLACES = 300;
    /** What nobody asks for but to look for a way in, at the top of the website (isSecretFile). */
    private const SECRET_FILE = '~^/(?:\.env(?:\.[A-Za-z0-9_-]+)?|\.git/[A-Za-z0-9._/-]+|\.aws/credentials|\.ssh/id_rsa|\.svn/entries|\.hg/requires|\.htpasswd|\.DS_Store|\.dockerenv)$~D';
    private const ANSWER_HEADERS = [
        'last-modified', 'etag', 'accept-ranges', 'content-type', 'content-disposition', 'content-language', 'content-range', 'pragma', 'vary', 'retry-after', 'www-authenticate', 'allow', 'location', 'x-powered-by', 'x-frame-options',
        'x-content-type-options', 'referrer-policy', 'x-xss-protection', 'x-dns-prefetch-control', 'x-download-options', 'x-permitted-cross-domain-policies', 'cross-origin-resource-policy', 'x-robots-tag',
        'mcp-protocol-version', 'mcp-session-id', 'x-next-cursor', 'x-request-id', 'x-total-count',
    ];
    /** Names that servers do not write as other words are written. */
    private const SPELLED = ['etag' => 'ETag', 'www-authenticate' => 'WWW-Authenticate', 'x-xss-protection' => 'X-XSS-Protection', 'x-dns-prefetch-control' => 'X-DNS-Prefetch-Control'];
    private const NOT_HANDED_OVER = ['cookie', 'host', 'content-length', 'connection', 'transfer-encoding', 'keep-alive', 'upgrade', 'te', 'trailer', 'forwarded', 'x-real-ip'];
    /** The headers handed over with a request for a single address: what kind of answer it wants, and the marks of the owner's own test and scanner. */
    private const PLAIN_HEADERS = ['accept', 'accept-language', 'accept-encoding', 'content-type', 'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'x-requested-with', 'x-decoy-test', 'x-decoy-scanner', 'x-decoy-ask'];
    /** Those handed over only in the shape they always have: a number its sender made up, which the maze asks for, and what asks for a part of a file or for one only if it has changed. */
    private const SHAPED_HEADERS = [
        'idempotency-key' => '/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iD',
        'range' => '/^bytes=\d{0,12}-\d{0,12}$/D',
        'if-range' => '~^(?:[A-Za-z]{3}, [\w :]{10,30}GMT|(?:W/)?"[\w.+/=:-]{1,120}")$~D',
        'if-none-match' => '~^(?:(?:W/)?"[\w.+/=:-]{1,120}"(?:, ?)?){1,5}$~D',
        'if-modified-since' => '~^(?:[A-Za-z]{3}, [\w :]{10,30}GMT|(?:W/)?"[\w.+/=:-]{1,120}")$~D',
    ];
    /** What an answer says that nobody on the way may keep, word for word as WordPress and PHP themselves say it. */
    private const NOT_KEPT = [
        'wordpress' => [['Expires', 'Wed, 11 Jan 1984 05:00:00 GMT'], ['Cache-Control', 'no-cache, must-revalidate, max-age=0, no-store, private']],
        'php' => [['Cache-Control', 'no-store, no-cache, must-revalidate']],
    ];

    /** @var string */
    private $siteKey;
    /** @var string */
    private $endpoint;
    /** @var bool Whether the maze service is there to be asked. Without it everything but the maze works. */
    private $connected;

    /** @var bool Whether the website's own setting says to lock out, also while nothing was heard of what the owner chose (watches). */
    private $saysLock;
    /** @var Store */
    private $store;
    /** @var Scales */
    private $scales;
    /** @var View */
    private $view;
    /** @var Beside */
    private $questions;
    /** @var Given What the website gives to whom. */
    private $given;
    /** @var Logins What somebody is signed in with, and whose it is. */
    private $logins;
    /** @var Hands Tools that show several people's logins. */
    private $hands;
    /** @var Tokens Which tokens the website made itself. */
    private $ownTokens;
    /** @var House What the website says along with whatever it answers. */
    private $house;
    /** @var Marks */
    private $marks;
    /** @var Count */
    private $count;
    /** @var array<string, mixed> */
    private $options;
    /** @var callable(): int */
    private $now;
    /** @var array<string, mixed>|null */
    private $pack = null;
    /** @var Who|null|false Whom it is held against, whatever this request does. False until it was worked out. */
    private $who = false;
    /** @var Who|null Who sent it, also where the website only watches. */
    private $from = null;
    /** @var string What it comes from, also while nobody is held: "program", "person" or "sent". Empty where nobody can tell. */
    private $kind = '';
    /** @var bool Whether this request is none of the plugin's business. */
    private $leaveAlone = false;
    /** @var bool Whether this request was turned away or changed by the plugin. */
    private $handled = false;
    /** @var bool Whether whoever sent this request is held, as far as that is known by now. */
    private $caught = false;
    /**
     * @var bool Whether this request asks plainly: it reads, and says nothing else. Whether the website has
     * something at an address it is asked so. Many an address is only there for what is sent to it, or with a
     * query of its own, a payment say: from anybody who is not held already, what is asked for in another way
     * is the website's. So is what a person's browser only loads: a page may look for something that is not
     * there every time.
     */
    private $plainly = false;
    /** @var bool Whether another copy of the plugin may know more of who sent this request than the list says. */
    private $behind = false;
    /** @var bool Whether the maze service asked in this request whether the plugin is here. */
    private $lookedFor = false;
    /** @var bool Whether the website answers this request, and what it answers may be looked at before it goes out. */
    private $isOpen = false;
    /** @var array<int, array<string, string>> The tokens that the answer to this sign-in says. */
    private $tokens = [];
    /** @var bool Whether what this sign-in was answered with says that it was wrong. */
    private $saysNo = false;
    /** @var bool Whether whoever asked was given what they named themselves in: that says nothing of what others are given there. */
    private $isTheirOwn = false;
    /** @var bool Whether nobody in a browser was ever given anything where this request asks, as far as that was known when it came (Given::isNew). */
    private $isNew = false;
    /** @var bool Whether the website is given this request of a held visitor's as it came: it alone can say whether what they show is right (mayComeBack). */
    private $isComingBack = false;
    /** @var bool Whether the website is given it as one that may be a held visitor's sign-in. What is none after all may be a question, and what they are given for that is looked at (isDue). */
    private $isTrying = false;
    /** @var bool Whether whoever sent this request is held for what they did with it, whether that is guessing passwords, and whether it is wrong sign-ins for many different names. */
    private $didNow = false;
    /** @var int for how many seconds whoever sent this request is held for it */
    private $heldFor = 0;
    private $isGuessing = false;
    private $isOfMany = false;
    /** @var bool Whether this request goes on though whoever sent it is held (isFrontEnd). It is counted like all others. */
    private $isGoingOn = false;
    /** Whether the website's own code is sure that it is them, whatever had their browser ask for this. */
    private $isMeant = false;
    /** @var callable(int, string): void|null Is told how the website answers a stranger in the place of this one, where a program is held and showed nothing with this request. */
    private $onShown = null;
    /** @var callable(string): ?int|null Says with which status the website answers a stranger at one of its addresses, or null where that cannot be had. */
    private $asStranger = null;
    /** @var array<int, array{0: string, 1: array<string, mixed>}> What the service is told once the visitor has their answer, each with where it hears of that. */
    private $afterwards = [];

    /**
     * options are: key (the website's key), connected (whether it is one of the maze service's),
     * endpoint, kind ("wordpress" or "php"), api (where this kind of website has its API, beside the places
     * where many have theirs), folders (what the website lies in, where that is not the whole host: "/blog"), hunt (true, false or "watch"), never (addresses that are
     * left alone), tripwires (addresses that nobody has any business at, by the owner's word: whoever asks for one is caught, and one that ends in a
     * slash stands for all that is in it), isAttacker (a function that says whether the website's own code takes whoever asks for an attacker: true, or 'always' where that is to hold also for somebody whose browser another website may have had ask), sessionCookies, isSignIn (a function that says whether somebody signs in with a request, where that is not to be seen from its address), proxies (how many of the owner's own stand in front), front (what
     * the owner's pages have shown of that), itself (the address of this server, where the website asks
     * itself things from there, as WordPress does), hostsHeaders (headers the host adds to every request),
     * ownersMark, ownersSecret and ownersWorkAt (the cookie of whoever works on the website, what it is
     * made with, and where they work), open (addresses that give people's details and are meant for everybody, by the owner's word on the
     * website itself), isSignedIn (a function that says whether whoever asks is signed in, on a website that can tell before it answers), signedInSince (one that says since when, or null),
     * signIns (the names of the cookies that this kind of website signs somebody in with, another one every time), signedInAs (a function that says to which account whoever asks is signed in, or ""), pardonedAt (when
     * the owner last let everybody go), ring (has the service come by where the key is still to come: Handover), log (a function that writes down everything that is sent), warn (one that writes something down for the owner, where whatever PHP
     * complains about goes), because (what says in the website's log whom it locked out, where nothing else says so: Because), send (a function that sends
     * something: method, address, headers, body, seconds, and whether to wait for the answer), and line (one that sends the website itself something, with settings of cURL's: Beside).
     */
    public function __construct(Store $store, array $options, ?callable $now = null)
    {
        $this->store = $store;
        $this->options = $options + ['kind' => 'php', 'api' => [], 'folders' => [], 'hunt' => true, 'never' => [], 'tripwires' => [], 'isAttacker' => null, 'sessionCookies' => [], 'scanners' => [], 'proxies' => 0, 'front' => '', 'itself' => '', 'hostsHeaders' => [], 'isSignIn' => null, 'isSignedIn' => null, 'signedInSince' => null, 'signIns' => [], 'signedInAs' => null, 'ownersMark' => 'cantic_owner', 'ownersSecret' => '', 'ownersWorkAt' => [], 'pardonedAt' => 0, 'ring' => null, 'log' => null, 'warn' => 'error_log', 'because' => null, 'street' => null, 'send' => null, 'line' => null, 'freshRules' => true, 'rulesKey' => Rules::KEY];
        $this->siteKey = (string) ($options['key'] ?? '');
        // Null is what nobody said anything about.
        $this->saysLock = ($options['hunt'] ?? null) === true;
        $this->options['hunt'] = $options['hunt'] ?? true;
        $this->connected = !empty($options['connected']) && $this->options['send'] !== null;
        $this->endpoint = rtrim((string) ($options['endpoint'] ?? '') ?: self::ENDPOINT, '/');
        $this->now = $now ?? 'time';
        $this->scales = new Scales($store, $this->now, function (string $address): bool {
            return $this->given->isSeenThere($address);
        }, $this->options['folders']);
        $this->logins = new Logins($store, $this->now, $this->siteKey, $this->options['signIns']);
        $this->hands = new Hands($store, $this->now);
        $this->ownTokens = new Tokens($store, $this->now);
        $this->house = new House($store, $this->now);
        $this->marks = new Marks($this->siteKey);
        $this->count = new Count($store, $this->now);
        $this->view = new View($store, $this->now);
        $this->questions = new Beside($store, $this->now, $this->options['line']);
        $this->given = new Given($store, $this->now, function (): ?array {
            [$doors, $open] = [$this->pack()['doors'], $this->options['open'] ?? []];
            // What the owner says on their private page goes before what they said on the website itself.
            return $open === [] ? $doors : ['open' => array_diff_key(array_fill_keys($open, true), $doors['shut'] ?? []) + ($doors['open'] ?? [])] + ($doors ?? []);
        });
        $newer = $store->get('rules');
        if ($newer !== null && $this->options['freshRules'] && ($newer['number'] ?? 0) > Rules::current()->number) {
            try {
                Rules::goBy(Rules::tried((string) $newer['text']));
            } catch (\Throwable $error) {
                $store->forget('rules');
            }
        }
    }

    private function digest(string $of, string $text): string
    {
        return hash('sha256', "cantic-decoy-$of:$text");
    }

    // ---- the website's own marks, and the service's list

    /** Cuts a mark out of a digest: the first piece of the given size that has a letter in it. */
    private static function piece(string $digest, int $size): string
    {
        foreach (str_split($digest, $size) as $piece) {
            if (strlen($piece) === $size && preg_match('/[a-f]/', $piece) === 1) {
                return $piece;
            }
        }
        return substr($digest, 0, $size);
    }

    public function areaMark(): string
    {
        return self::piece($this->digest('area', $this->siteKey), 8);
    }

    public function entranceMark(int $week, int $number): string
    {
        return self::piece($this->digest('entrance', "{$this->siteKey}:$week:$number"), 6);
    }

    /** Whether an address carries one of this website's own marks, as of these weeks. Nobody else can choose one. */
    private function carriesMark(string $address): bool
    {
        if (strpos($address, $this->areaMark()) !== false) {
            return true;
        }
        $now = intdiv(($this->now)(), self::WEEK);
        for ($week = $now - 2; $week <= $now + 1; $week++) {
            for ($number = 0; $number < 16; $number++) {
                if (strpos($address, $this->entranceMark($week, $number)) !== false) {
                    return true;
                }
            }
        }
        return false;
    }

    /** What the plugin goes by: the service's list, as far as it is believed, or as much of one as needs no service. */
    private function pack(): array
    {
        if ($this->pack === null) {
            // An older version of the plugin may have written it, without what it did not know of.
            $kept = $this->kept('pack') ?? [];
            // What the owner chose goes by its own word. The list may have an older one in it, or one that was made up.
            $this->pack = ['watch' => $this->watches($kept)] + $kept + ['addresses' => [], 'areas' => [], 'headers' => [], 'robots' => [], 'held' => [], 'heldFrom' => [], 'listedAt' => 0, 'light' => [], 'logins' => [], 'knowsLogins' => false, 'knowsCertain' => false, 'knowsSigns' => [], 'taken' => [], 'hunt' => true, 'front' => '', 'knowsFront' => false, 'hidesVisitors' => false, 'site' => '', 'accel' => '', 'lets' => false, 'doors' => null, 'known' => '', 'letGo' => 0, 'failed' => 0, 'askedAt' => 0, 'freshUntil' => 0];
        }
        return $this->pack;
    }

    /** What was kept for this website's key. Another website may keep its own in the same folder, and before this one had its key it may have had another. */
    private function kept(string $name): ?array
    {
        $kept = $this->connected ? $this->store->get($name) : null;
        return $kept === null || (isset($kept['of']) && $kept['of'] !== $this->number()) ? null : $kept;
    }

    /** What the website's key is told from another by. The key cannot be had from it. */
    private function number(): string
    {
        return substr(hash('sha256', "cantic-maze-kept:{$this->siteKey}"), 0, 16);
    }

    /**
     * Whether the owner chose to only watch, on their private page. The last that was heard of that is kept by itself, and an older version of the plugin kept it with the
     * service's list. Where nothing was heard nobody is shut out on a guess, unless the website's own setting says so ("on"). By itself the plugin goes by that setting alone.
     */
    private function watches(array $kept): bool
    {
        if (!$this->connected) {
            return false;
        }
        // One that was made up after a try that came to nothing says nothing of the owner.
        $isHeard = isset($kept['listedAt']) ? $kept['listedAt'] > 0 : $kept !== [] && ($kept['failed'] ?? 0) === 0;
        $said = $this->kept('chosen')['watch'] ?? ($isHeard ? $kept['watch'] ?? null : null);
        return is_bool($said) ? $said : !$this->saysLock;
    }

    /** Keeps what the owner chose on their private page, for longer than the list: a service that is gone for good changes nothing about it. */
    private function noteChoice(bool $watches): void
    {
        $this->store->put('chosen', ['of' => $this->number(), 'watch' => $watches], 520 * self::WEEK);
    }

    /** Whether it is time to ask the service for its list again. */
    public function isStale(): bool
    {
        return $this->connected && $this->pack()['freshUntil'] <= ($this->now)();
    }

    /** Asks the service for its list, and for newer rules and search engines when there are any. seconds is how long all of that may take. */
    public function refresh(int $seconds = 24): bool
    {
        if (!$this->connected) {
            return false;
        }
        $until = microtime(true) + $seconds;
        // So that the owner's page does not speak of holding where a setting of the website's own has nobody held.
        $set = $this->options['hunt'] === true ? [] : ['X-Decoy-Set' => $this->options['hunt'] === 'watch' ? 'watch' : 'off'];
        $answer = $this->call('GET', '/v1/pack', null, min(8, $seconds), true, $set);
        if (($answer['status'] ?? 0) === 401) {
            // The owner took this website off the service. What the plugin does by itself goes on.
            $this->pack = null;
            $this->store->forget('pack');
            return false;
        }
        $list = $answer !== null ? json_decode($answer['body'], true) : null;
        if ($answer === null || $answer['status'] !== 200 || !is_array($list) || !is_array($list['traps'] ?? null) || !in_array($list['mode'] ?? '', ['watch', 'active'], true)) {
            // What there is goes on being used. It is asked again in a while, and later each time that comes to nothing. Also where it has no list to give
            // the service says what the owner chose.
            $said = is_array($list) && is_bool($list['watch'] ?? null) ? $list['watch'] : null;
            if ($said !== null) {
                $this->noteChoice($said);
            }
            $failed = min(4, ($this->pack()['failed'] ?? 0) + 1);
            $this->pack = ['of' => $this->number(), 'failed' => $failed, 'askedAt' => ($this->now)(), 'freshUntil' => ($this->now)() + (60 << ($failed - 1))] + ($said === null ? [] : ['watch' => $said]) + $this->pack();
            $this->store->put('pack', $this->pack, self::WEEK);
            return false;
        }
        $texts = static function ($of): array {
            return array_values(array_filter(is_array($of) ? $of : [], 'is_string'));
        };
        $names = static function ($of) use ($texts): array {
            return array_fill_keys(array_slice(preg_grep(self::NAME, $texts($of)) ?: [], 0, 500), true);
        };
        // The list is the service's. What is believed of it is decided here.
        $addresses = [];
        foreach (array_slice(preg_grep(self::ADDRESS, $texts($list['traps'])) ?: [], 0, 500) as $address) {
            $addresses[$address] = $this->carriesMark($address) ? 'marked' : ($this->isSecretFile($address) ? 'secret' : 'ask');
        }
        $headers = [];
        foreach (is_array($list['headers'] ?? null) ? $list['headers'] : [] as $name => $value) {
            if (is_string($value) && self::answerHeader((string) $name, $value)) {
                $headers[strtolower((string) $name)] = $value;
            }
        }
        $front = $list['front'] ?? '';
        $tellsApart = is_string($front) && preg_match('/^(?:[1-5]|real|direct)$/D', $front) === 1;
        [$before, $now, $held] = [$this->pack(), ($this->now)(), $names($list['held'] ?? [])];
        $letGo = min((int) ($list['letGo'] ?? 0), $now);
        $listed = [];
        foreach (['held', 'logins'] as $kind) {
            $these = $names($list[$kind] ?? []);
            // Each with when it was first on the list: whoever was let go here in the meantime stays let go.
            $listed[$kind] = array_intersect_key($before[$kind], $these) + array_fill_keys(array_keys($these), $now);
        }
        if ($letGo > max($before['letGo'] ?? 0, $now - self::DAY)) {
            $this->forgetCounts();
            // The service has taken those off its list whom the owner let go. Whoever is on it still is held as before.
            foreach ($listed as $kind => $all) {
                foreach ($all as $name => $since) {
                    if ($since > max((int) $this->options['pardonedAt'], $this->store->get("f-$name")['at'] ?? 0)) {
                        $listed[$kind][$name] = max($now, $letGo + 1);
                    }
                }
            }
        }
        $this->pack = [
            'of' => $this->number(),
            'addresses' => $addresses,
            'areas' => array_slice(array_values(array_filter($texts($list['prefixes'] ?? []), function ($area) {
                return preg_match(self::AREA, $area) === 1 && strpos($area, $this->areaMark()) !== false;
            })), 0, 2),
            'headers' => $headers,
            'robots' => array_slice(array_values(array_filter($texts($list['advertise']['robots'] ?? []), function ($address) {
                return preg_match(self::ADDRESS, $address) === 1 && $this->carriesMark($address) && !$this->isNever($address);
            })), 0, 40),
            'held' => $listed['held'],
            // What somebody is signed in with who is held at other copies of the plugin, as those know it, wherever they come from. An older service does not say so.
            'logins' => $listed['logins'],
            'knowsLogins' => is_array($list['logins'] ?? null),
            // Whether it knows what it means that the website's own code is sure of somebody, and which signs it knows that not every version of it does.
            'knowsCertain' => in_array('certain', $texts($list['takes'] ?? []), true),
            'knowsSigns' => array_values(array_intersect(array_keys(self::SAID_BEFORE), $texts($list['takes'] ?? []))),
            // Since when each of them is held, as far as this copy knows: it was not on the list before. Of those that were on the first one it does not.
            'heldFrom' => array_intersect_key($before['heldFrom'], $held) + array_fill_keys(array_keys($held), max(0, $before['listedAt'] - self::LISTED_LATER)),
            'listedAt' => $now,
            'light' => $names($list['light'] ?? []),
            'taken' => $names($list['taken'] ?? []),
            'hunt' => ($list['hunt'] ?? false) === true && $list['mode'] === 'active',
            'watch' => ($list['watch'] ?? false) === true,
            'front' => $tellsApart ? $front : '',
            // Whether it is known by now what stands in front, by this or by the owner's word, and whether nothing says who a visitor is: a server in front keeps it to itself.
            'knowsFront' => $tellsApart || $front === 'own',
            'hidesVisitors' => $front === '0',
            'site' => is_string($list['site'] ?? null) ? self::nameIn($list['site']) : '',
            'accel' => in_array($list['accel'] ?? '', ['taken', 'seen'], true) ? $list['accel'] : '',
            'lets' => ($list['lets'] ?? false) === true,
            'doors' => self::handedFrom($list['doors'] ?? null),
            'known' => is_string($list['known'] ?? null) ? $list['known'] : '',
            'letGo' => $letGo,
            'failed' => 0,
            'askedAt' => $now,
            'freshUntil' => $now + min(self::LONGEST_TTL, max(60, (int) ($list['ttlSeconds'] ?? 300))),
        ];
        $this->store->forget('down');
        $this->given->begin();
        // It outlives the time it is fresh for: a service that cannot be reached is no reason to stop.
        $this->store->put('pack', $this->pack, self::WEEK);
        $this->noteChoice($this->pack['watch']);
        // What there is no time for now is asked for with the next list.
        foreach ([function (int $left): void {
            $this->learnKnown($this->pack['known'], $left);
        }, function (int $left) use ($list): void {
            $this->learnRules((int) ($list['rules'] ?? 0), $left);
        }] as $learn) {
            $left = (int) round($until - microtime(true));
            if ($left > 0) {
                $learn(min(8, $left));
            }
        }
        return true;
    }

    /** What the service says of the website's addresses, as far as it is said the way the plugin says it (Given.php). Null from one that knows nothing of them. */
    private static function handedFrom($said): ?array
    {
        $named = static function (string $list, string $looksLike) use ($said): array {
            $texts = array_filter(is_array($said[$list] ?? null) ? $said[$list] : [], 'is_string');
            return array_fill_keys(array_slice(preg_grep($looksLike, $texts) ?: [], 0, self::MOST_PLACES), true);
        };
        return !is_array($said) ? null : [
            'open' => $named('open', self::PLACE), 'shut' => $named('shut', self::PLACE), 'leaky' => $named('leaky', self::PLACE), 'fresh' => $named('fresh', self::PLACE), 'used' => $named('used', self::PLACE), 'guarded' => $named('guarded', self::PLACE),
            'callers' => $named('callers', self::NAME), 'relays' => $named('relays', self::NAME), 'knows' => ($said['knows'] ?? false) === true, 'settled' => ($said['settled'] ?? false) === true, 'knowsOver' => is_bool($said['settled'] ?? null),
        ];
    }

    /** The name in an address the service wrote down, or none. */
    private static function nameIn(string $address): string
    {
        $name = preg_match('~^https?://([^/?#]+)~i', $address, $said) === 1 ? strtolower($said[1]) : '';
        return preg_match(Held::NAMED, $name) === 1 ? (string) preg_replace(stripos($address, 'https:') === 0 ? '/:443$/D' : '/:80$/D', '', $name) : '';
    }

    /** The website's own name, as the service knows it. Empty where nobody says. */
    public function site(): string
    {
        return $this->pack()['site'] ?? '';
    }

    /** Whether something in front of the website goes by X-Accel-Expires, and takes it out, as the service found out: null where nobody has looked. */
    public function accel(): ?bool
    {
        return ['taken' => true, 'seen' => false][$this->pack()['accel'] ?? ''] ?? null;
    }

    private function learnKnown(string $version, int $seconds): void
    {
        if ($version === '' || ($this->store->get('known')['version'] ?? '') === $version || preg_match('/^[A-Za-z0-9._-]{1,64}$/D', $version) !== 1) {
            return;
        }
        $answer = $this->call('GET', "/v1/known/$version", null, $seconds);
        $list = $answer !== null && $answer['status'] === 200 ? json_decode($answer['body'], true) : null;
        $known = Visitors::known($list['ranges'] ?? []);
        if (count($known[4][0]) + count($known[16][0]) > 0) {
            $this->store->put('known', ['version' => $version, 'four' => $known[4], 'six' => $known[16]], 365 * self::DAY);
        }
    }

    private function learnRules(int $number, int $seconds): void
    {
        if (!$this->options['freshRules'] || $number <= max(Rules::current()->number, $this->store->get('rules-refused')['number'] ?? 0)) {
            return;
        }
        $answer = $this->call('GET', "/v1/rules/$number", null, $seconds);
        $signed = $answer !== null && $answer['status'] === 200 ? json_decode($answer['body'], true) : null;
        if (!is_array($signed)) {
            return;
        }
        $against = Rules::take((string) ($signed['text'] ?? ''), (string) ($signed['signature'] ?? ''), $this->options['rulesKey']);
        if ($against === null) {
            $this->store->put('rules', ['number' => $number, 'text' => (string) $signed['text']], 365 * self::DAY);
        } else {
            // Not asked for again: these rules will not get any better. Only this machine may.
            $this->store->put('rules-refused', ['number' => $number, 'why' => $against], strncmp($against, Rules::TOO_SLOW, strlen(Rules::TOO_SLOW)) === 0 ? self::DAY : 365 * self::DAY);
        }
    }

    /** Whether an address is a search engine's, by the ranges they publish. Until the service has sent a newer list, the one this plugin came with counts. */
    private function isSearchEngine(string $address): bool
    {
        $known = $this->store->get('known');
        if ($known === null) {
            $ranges = json_decode((string) @file_get_contents(__DIR__ . '/../known.json'), true);
            $built = Visitors::known($ranges['ranges'] ?? $ranges);
            $known = ['four' => $built[4], 'six' => $built[16]];
        }
        return Visitors::isKnown([4 => $known['four'], 16 => $known['six']], $address) || $this->isOwnScanner($address);
    }

    /** Whether an address is that of a scanner which tests this website at its owner's order. One address alone is a range of one. */
    private function isOwnScanner(string $address): bool
    {
        return $this->options['scanners'] !== [] && Visitors::isKnown(Visitors::known(array_map(static function (string $one): string {
            return strpos($one, '/') !== false ? $one : $one . (strpos($one, ':') !== false ? '/128' : '/32');
        }, $this->options['scanners'])), $address);
    }

    // ---- who a request is from

    /** Whether an address is one the owner listed. It is compared as it is read: an owner writes one the way it looks, and a browser sends it in numbers. */
    private function isNever(string $path): bool
    {
        $path = $this->options['never'] === [] ? '' : rawurldecode($path);
        foreach (preg_match('~(?:^|/)\.\.(?:/|$)~D', $path) === 1 ? [] : $this->options['never'] as $start) {
            $start = rawurldecode($start);
            if ($start !== '' && $start[0] === '/' && strlen($start) > 1 && strncmp($path, $start, strlen($start)) === 0) {
                return true;
            }
        }
        return false;
    }

    /** Which of the owner's traps an address is, or lies in. */
    private function tripwireAt(string $path): ?string
    {
        $path = $this->options['tripwires'] === [] ? '' : rawurldecode($path);
        foreach ($path === '' ? [] : $this->options['tripwires'] as $trap) {
            // "/" is where everybody comes in.
            $trap = (string) preg_replace('~/{2,}~', '/', rawurldecode(trim((string) $trap)));
            [$isFolder, $itself] = [substr($trap, -1) === '/', preg_replace('~/$~D', '', $trap)];
            if (strlen($trap) > 1 && $trap[0] === '/' && ($path === $itself || $path === "$itself/" || ($isFolder && strncmp($path, $trap, strlen($trap)) === 0))) {
                return $trap;
            }
        }
        return null;
    }

    /** What the website's own code says of whoever asks: true where it takes them for an attacker, and 'always' where it is sure of that whatever had their browser ask. Where it breaks off it says nothing. */
    private function calledOut()
    {
        if ($this->options['isAttacker'] === null) {
            return false;
        }
        try {
            $said = ($this->options['isAttacker'])();
            return $said === 'always' ? $said : $said === true;
        } catch (\Throwable $error) {
            if ($this->store->get('their-code') === null) {
                // Said once an hour, and not with every request.
                $this->store->put('their-code', ['at' => ($this->now)()], 3600);
                ($this->options['warn'])('Cantic Maze: your isAttacker function gave no answer (' . $error->getMessage() . '). Nobody is caught by it as long as that is so.');
            }
            return false;
        }
    }

    /** Whether an address is that of a file with secrets, at the top of the host or of a folder that the website lies in. */
    private function isSecretFile(string $path): bool
    {
        foreach (array_merge([''], $this->options['folders']) as $folder) {
            if (strncmp($path, "$folder/", strlen($folder) + 1) === 0 && preg_match(self::SECRET_FILE, substr($path, strlen($folder))) === 1) {
                return true;
            }
        }
        return false;
    }

    private function carriesListedCookie(array $headers): bool
    {
        foreach (explode(';', $headers['cookie'] ?? '') as $pair) {
            if (in_array(trim(explode('=', $pair)[0]), $this->options['sessionCookies'], true)) {
                return true;
            }
        }
        return false;
    }

    /** Whose request one is: the network address, and whether it is vouched for. */
    public function visitorOf(Request $request): array
    {
        if ($request->playedAs !== '') {
            return [$request->playedAs, true];
        }
        if ($this->options['street'] !== null) {
            return $this->options['street']->whose($request->connected, $request->headers);
        }
        [$front, $servers] = [$this->pack()['front'] ?: $this->options['front'], (int) $this->options['proxies']];
        // The maze service tries out what stands in front. Without it there is only the owner's word.
        return $front === '' && $servers > 0 && !$this->connected ? $this->count->whose($servers, $request->connected, $request->headers) : Visitors::of($front, $request->connected, $request->headers, $servers);
    }

    /**
     * Whether a request is the website's own plumbing: it comes from this machine or a private network, says nothing of the open internet, and as far
     * as is known no server in front keeps to itself who comes. Nobody is held for one, nothing is counted, and what it is given is nobody's
     * business. As long as it is not known who stands in front a sure trick in it is refused all the same, by what counts for somebody who is signed in.
     */
    private function isOurOwn(Request $request, string $address): bool
    {
        // Past the server in front, which writes down everybody who comes by it, something on this machine asks the website itself.
        $from = $address === '' && $this->knowsFront() ? $request->connected : $address;
        return (($from !== '' && !Visitors::isPublic($from)) || $this->isItself($request)) && !$this->pack()['hidesVisitors'] && !Visitors::isFromOutside($request->headers);
    }

    /** WordPress talks to itself all day, over the network and from its own address. */
    private function isItself(Request $request): bool
    {
        return $request->connected !== '' && $request->connected === $this->options['itself'] && strncmp($request->headers['user-agent'] ?? '', 'WordPress/', 10) === 0;
    }

    /** Whether it is known what stands in front of the website: the service has tried it out, or a page that the owner opened has shown it. */
    private function knowsFront(): bool
    {
        return $this->pack()['knowsFront'] || $this->options['front'] !== '';
    }

    /** Whether a page on another website had a visitor's browser ask for something. */
    private static function isAnothersDoing(array $headers): bool
    {
        return Signs::isAnothersDoing($headers, [$headers['host'] ?? '', $headers['x-forwarded-host'] ?? '']);
    }

    /** The plugin's own names for whoever sent a request, or null when it cannot be told who that is. */
    private function whoIs(Request $request, string $address, bool $vouched): ?Who
    {
        if (!$vouched || !Visitors::isPublic($address)) {
            return null;
        }
        $headers = $request->headers;
        $network = Visitors::network($address);
        // A program may go by any browser's name. What it does is held against programs that go by
        // that name at that address, and never against a person there who really uses that browser.
        $key = "{$this->siteKey}:$network\n" . ($headers['user-agent'] ?? '');
        $name = function (string $kind) use ($key): string {
            return substr($this->digest('visitor', $key . ($kind === '' ? '' : "\n$kind")), 0, 16);
        };
        $browser = Signs::isBrowsers($headers);
        // On a website without https no browser says where it comes from.
        $old = !$browser && Signs::isOldBrowsers($headers, $request->https);
        $own = $browser || $old ? 'person' : 'program';
        $who = new Who();
        $who->shows = function () use ($request, $headers): string {
            return Signs::signInMark($headers) ?: $this->keyOf($request);
        };
        $things = null;
        $who->things = function () use ($request, &$things): array {
            return $things ?? ($things = $this->logins->shownIn($request->headers, $request->query));
        };
        $who->place = substr($this->digest('address', "{$this->siteKey}:$network"), 0, 16);
        $who->program = $own === 'program' ? $name('') : '';
        $who->isByHand = $own === 'program' && Signs::isOnesOwnTool($headers);
        // A browser from before browsers said all this is told from the next one by its login.
        $who->signIn = $own === 'program' || $old ? ($who->shows)() : '';
        if ($own === 'program') {
            $agent = preg_replace('/\d+(?:\.\d+)*/', '#', $headers['user-agent'] ?? '');
            $who->look = substr($this->digest('visitor', "$this->siteKey:anywhere\n$agent"), 0, 16);
        }
        if ($own === 'program' && $this->given->isRelay($who->program)) {
            // A server of the website's own asks on behalf of many. Each of them is one visitor, by their sign-in, and nothing
            // that one of them does is held against another. Those who show none cannot be told apart.
            [$who->kind, $who->along, $who->under, $who->address, $who->face, $who->shared, $who->isByHand] = ['program', [], [], '', '', $who->signIn === '', false];
            $who->visitor = $who->network = $who->crowd = $name($who->signIn === '' ? 'nobody' : $who->signIn);
            $who->together = "$who->visitor-all";
            return $who;
        }
        $who->kind = $own === 'person' && !$this->isMeant && (self::isAnothersDoing($headers) || ($browser && (Signs::isPartOfAPage($headers) || Signs::isFetchedAhead($headers)))) ? 'sent' : $own;
        // What a page of the website's has a browser fetch ahead is shown to whoever follows that link. So nothing else that pages load is held against it.
        $who->isAhead = $who->kind === 'sent' && Signs::isFetchedAhead($headers) && !self::isAnothersDoing($headers);
        // A picture on another website's page is one thing, and coming back from there another: who pays elsewhere comes back so.
        $who->visitor = $name($who->isAhead ? 'ahead' : ['program' => '', 'person' => 'browser', 'sent' => Signs::isNavigation($headers) && !Signs::isFetchedAhead($headers) ? 'led' : 'sent'][$who->kind]);
        [$who->network, $who->signedIn] = [$who->place, $who->signIn === '' ? '' : $name($who->signIn)];
        $who->crowd = substr($this->digest('address', "{$this->siteKey}:$network\nbrowsers"), 0, 16);
        $many = ($this->store->get("c-{$who->network}")['many'] ?? false) === true;
        // A hunter in a real browser may go on with a program under the same name.
        $who->along = $who->kind === 'person' ? [$name('')] : [];
        $who->under = array_merge($who->kind === 'sent' ? [$name('browser')] : [], $old ? [$name('')] : [], $who->signedIn === '' ? [] : [$who->signedIn]);
        $who->address = $many || $who->kind === 'sent' ? '' : $who->network;
        $who->shared = $many && $who->kind !== 'program';
        $who->face = $own === 'person' ? substr(hash('sha256', $headers['user-agent'] ?? ''), 0, 12) : '';
        $who->together = $own === 'person' ? $who->crowd : $who->network;
        return $who;
    }

    /**
     * Notes a browser that is counted or shows a sign: when it came, when it was last there, and when the website last turned it
     * away. Many different ones at one address within a short while are many people, for a day.
     */
    private function noteFace(Who $who, array $headers, bool $turnedAway = false): void
    {
        if ($who->face === '') {
            return;
        }
        $now = ($this->now)();
        [$face, $isSure, $isNewCrowd] = [$who->face, Signs::isBrowsers($headers), false];
        $this->store->change("c-{$who->network}", static function (array $kept) use ($now, $face, $isSure, $turnedAway, &$isNewCrowd) {
            // An older version kept nothing but the last time.
            $faces = array_filter($kept['faces'] ?? [], 'is_array');
            [$first, , $away, $wasSure] = $faces[$face] ?? [$now, $now, 0, false];
            unset($faces[$face]);
            $faces = array_slice($faces, 1 - self::MOST_FACES, null, true) + [$face => [$first, $now, $turnedAway ? $now : $away, $wasSure || $isSure]];
            $lately = array_filter($faces, static function (array $one) use ($now) {
                return $one[3] && $now - $one[1] <= self::LATELY;
            });
            $isMany = ($kept['many'] ?? false) === true;
            $isNewCrowd = !$isMany && count($lately) >= 8;
            return ['faces' => $faces] + ($isMany || $isNewCrowd ? ['many' => true] : []);
        }, self::DAY);
        if ($isNewCrowd) {
            $this->store->forget("h-{$who->network}");
        }
    }

    /**
     * Whether a browser has nothing to do with why all browsers at its address are held: it has signed in since, or it was
     * there while that was still being counted, and the website turned it away nowhere. Whoever goes by another name with every
     * request is new under each of them, or was turned away under it.
     */
    private function isBystander(Who $who): bool
    {
        $held = $this->holdOf($who->crowd);
        if ($held === null) {
            return false;
        }
        if ($this->store->get("f-{$who->visitor}") !== null) {
            return true;
        }
        $face = $this->store->get("c-{$who->network}")['faces'][$who->face] ?? null;
        $began = $held['began'] ?? 0;
        return is_array($face) && $face[0] < $began && $face[2] < $began - self::LATELY;
    }

    /** When the owner last let everybody go. Whoever was held or marked before that is not held for it any more. */
    private function letGoAt(): int
    {
        return max((int) $this->options['pardonedAt'], (int) ($this->pack()['letGo'] ?? 0));
    }

    /** What is kept here of a name that is held, or null where it is not, or no longer. */
    private function holdOf(string $name): ?array
    {
        $here = $name === '' ? null : $this->store->get("h-$name");
        return $here !== null && ($here['since'] ?? 0) > $this->letGoAt() && ($here['to'] ?? PHP_INT_MAX) > ($this->now)() ? $here + ['light' => false] : null;
    }

    /**
     * Whether another copy of the plugin on this website holds a name, and nobody has let it go here since. as is what the name stands for: a visitor or an address, or what somebody shows.
     * Nobody is held for longer than a day, so a list that is older than that names nobody. An older version did not write down when one came.
     */
    private function isListed(string $name, string $as = 'held'): bool
    {
        $pack = $this->pack();
        $since = (int) ($pack[$as][$name] ?? 0);
        $isOver = $pack['listedAt'] > 0 && ($this->now)() - $pack['listedAt'] > self::DAY;
        return $since > 0 && !$isOver && $since > max($this->letGoAt(), $this->store->get("f-$name")['at'] ?? 0);
    }

    /**
     * Whether another copy of the plugin held a name for no more than what the website refused it, before this one ever asked for the list. A website is often put up
     * anew because a version of it was broken, and then those who came by meanwhile did nothing. Nobody here can say any more whether it was so. So they are
     * let through, and it takes a third of the usual until they are held again.
     */
    private function isFromBefore(string $name): bool
    {
        return isset($this->pack()['light'][$name]) && $this->isListed($name) && ($this->pack()['heldFrom'][$name] ?? 0) === 0;
    }

    private function isNameHeld(string $name): bool
    {
        return $name !== '' && ($this->holdOf($name) !== null || ($this->isListed($name) && !$this->isFromBefore($name)));
    }

    /**
     * Forgets what was counted. It goes with letting everybody go, for which the time of it is enough
     * (letGoAt): somebody who was held by mistake would only be held again for it with their next
     * request. Whoever hunts shows it again.
     */
    public function forgetCounts(): void
    {
        foreach (['s', 'd', 't', 'y', 'a', 'w', 'l-hand'] as $kind) {
            $this->store->drop("$kind-");
        }
    }

    /** What holds a request besides its visitor's own name: for a program its network address, for a browser all browsers there. */
    private function beside(Who $who): string
    {
        return $who->kind === 'program' ? $who->network : ($this->isBystander($who) ? '' : $who->crowd);
    }

    /**
     * By what somebody may be held wherever they come from: the sign-in that they show, where that is certain to be one person's. What a tool read with it is held against tools alone: whoever
     * uses it in a browser or an app may be the one whose it is. So is what a tool made another one of, by itself where nobody saw it being handed out.
     *
     * @return string[]
     */
    private function heldAs(Who $who): array
    {
        $names = $this->logins->heldBy(($who->things)());
        return !$who->isByHand ? $names : array_merge($names, array_map([self::class, 'asATool'], array_unique(array_merge(array_slice($names, 0, 1), array_column(($who->things)(), 'mark')))));
    }

    /** What the records are counted by, and held, that a tool is given with a sign-in. */
    private static function asATool(string $signIn): string
    {
        return substr(hash('sha256', "tool $signIn"), 0, 16);
    }

    /** What of it another copy of the plugin holds. Not where they have signed in anew since this one heard of it: there are websites where whoever does goes on with the same number. */
    private function heldElsewhere(Who $who): ?string
    {
        foreach ($this->pack()['logins'] === [] ? [] : ($who->things)() as $thing) {
            if ($this->isListed($thing['mark'], 'logins') && $this->logins->signedInAt([$thing]) <= $this->pack()['logins'][$thing['mark']]) {
                return $thing['mark'];
            }
        }
        return null;
    }

    /** Whether somebody is held by what they show. As long as nobody is, which is nearly always, that is one look. */
    private function isLoginHeld(Who $who): bool
    {
        return $this->heldElsewhere($who) !== null || ($this->store->get('follows') !== null && array_filter(array_map([$this, 'holdOf'], $this->heldAs($who))) !== []);
    }

    /** Whether somebody is held by what they show, and not where they come from. Each address that they come by is somebody's home, and nobody there did anything. */
    private function isKnownByLogin(Who $who): bool
    {
        return $this->holdOf($who->visitor) === null && $this->isLoginHeld($who);
    }

    /** @return string[] What stands for whatever somebody shows that the website itself had handed out: for signing in, or to strangers, each another one. */
    private function whatIsShown(Who $who): array
    {
        $things = ($who->things)();
        return $things === [] ? [] : array_values(array_unique(array_merge($this->logins->givenOf($things), $this->logins->ownOf($things))));
    }

    /**
     * Whether a name is held for somebody else, who has the very same browser at the same address: this one is signed in, and what they were given for it was
     * not shown with anything it is held for. Whatever else they show may be the same for everybody there: the key of an app, or what they chose of the cookies. They may have signed in only since
     * then, if the website surely took that. Whoever did it can do so too, with an account of their own, and gains no more by it than by coming from another address, where nobody knows them
     * either: once they go on, nobody is let off who signs in after that. What another copy of the plugin holds a name for this one does not know.
     */
    private function isAnothers(Who $who, string $name): bool
    {
        $held = $who->kind === 'program' || $name === '' ? null : $this->store->get("h-$name");
        $things = isset($held['beside']) ? ($who->things)() : [];
        if ($things === [] || $this->options['signedInSince'] === null) {
            return $things !== [] && ($this->logins->isKnownBefore($things, $held['began'], $held['beside']) || $this->logins->isNewIn($things, $held['began'], min($held['shutAt'] ?? 0, PHP_INT_MAX - 1) + 1, $held['beside']));
        }
        // Many a website knows by itself since when somebody is signed in.
        $given = $this->logins->givenOf($things);
        $since = $given === [] || array_intersect($given, $held['beside']) !== [] ? null : ($this->options['signedInSince'])();
        return $since !== null && ($since < $held['began'] || $since <= ($held['shutAt'] ?? 0));
    }

    /** Whether somebody signed in since a hold began, and before nobody was let off any more for that. */
    private function isNewIn(Who $who, array $held): bool
    {
        [$began, $shutAt] = [$held['began'], $held['shutAt'] ?? 0];
        if ($this->options['signedInSince'] === null) {
            return $this->logins->isNewIn(($who->things)(), $began, $shutAt);
        }
        $since = ($this->options['signedInSince'])();
        return $since !== null && $since >= $began && $since < $shutAt;
    }

    /** @return string[] By which names a visitor is held for what was done with its browser, or beside it. */
    private function namesHere(Who $who): array
    {
        return array_merge([$who->visitor], $who->under, [$this->beside($who)]);
    }

    /**
     * Whether somebody who is held may be a colleague of whoever did it, with the very same browser at the same address, who is not signed in yet: the shape of a person's browser, that shows
     * nothing which only that one has. They may sign in, and that is all. Whether it is right the website says, and then they are let off (isAnothers), and nobody else is. Not where somebody guessed
     * passwords there. What another copy of the plugin holds a name for this one does not know.
     */
    private function mayBeSomebodyElse(Who $who): bool
    {
        if ($who->kind === 'program' || $who->shared) {
            return false;
        }
        [$light, $own] = [$this->pack()['light'], $this->logins->ownOf(($who->things)())];
        foreach (array_filter($this->namesHere($who), [$this, 'isNameHeld']) as $name) {
            $here = $this->holdOf($name);
            $isMoreElsewhere = $here !== null && $here['light'] && !isset($light[$name]) && $this->isListed($name);
            if ($here === null || ($here['shutAt'] ?? 0) <= ($this->now)() || $isMoreElsewhere || array_intersect($own, $here['beside'] ?? []) !== []) {
                return false;
            }
        }
        return true;
    }

    /**
     * Whether somebody who comes back from where they signed in may be somebody else than whoever is held. What the website says to that is theirs to read, and anybody can put a word and something
     * made up behind an address. So nothing may be shown with it that was shown with what was done. And the next page has to be theirs as well: that is known where the website itself says since
     * when somebody is signed in, and where they are let go for it.
     */
    private function mayBeBack(Who $who): bool
    {
        if ($who->kind === 'program') {
            return false;
        }
        [$sign, $own] = [($who->shows)(), $this->whatIsShown($who)];
        foreach (array_filter($this->namesHere($who), [$this, 'isNameHeld']) as $name) {
            $here = $this->holdOf($name);
            if (array_intersect($own, $here['beside'] ?? []) !== [] || ($sign !== '' && in_array(Given::inBrief($sign), $here['shown'] ?? [], true))) {
                return false;
            }
        }
        return $this->isHeldLightly($who) || ($this->options['signedInSince'] !== null && $this->mayBeSomebodyElse($who));
    }

    /** When somebody signed in last with what they show, or 0 where nobody knows. */
    private function signedInAt(Who $who): int
    {
        return $this->options['signedInSince'] === null ? $this->logins->signedInAt(($who->things)()) : (int) ($this->options['signedInSince'])();
    }

    private function isHeld(Who $who, Request $request): bool
    {
        return $this->isLoginHeld($who) || $this->isHeldByName($who, $request);
    }

    /** Whether nothing but the service's list holds somebody who is held, and that one has run out and is too old to be taken at its word. */
    private function isByAnOldListAlone(Who $who, Request $request): bool
    {
        $pack = $this->pack();
        if (!$this->isStale() || ($this->now)() - $pack['listedAt'] <= self::LISTED_LATELY) {
            return false;
        }
        $this->pack = ['held' => [], 'logins' => []] + $pack;
        $isHeldHere = $this->isHeld($who, $request);
        $this->pack = $pack;
        return !$isHeldHere;
    }

    /**
     * Whether somebody is let off whose browser is held at this address for nothing but what the website refused somebody else with the same one. Then everybody who has it there is let go, as
     * they are by anybody's sign-in that is right (mayComeBack), and is counted afresh.
     */
    private function letsOthersGo(Who $who): bool
    {
        $isOnesHere = $who->kind !== 'program' && array_filter($this->namesHere($who), function (string $name) use ($who): bool {
            return $this->holdOf($name) !== null && $this->isAnothers($who, $name);
        }) !== [];
        ['most' => $most, 'atOnce' => $atOnce] = self::COMES_BACK['person'];
        return $isOnesHere && $this->isHeldLightly($who) && $this->isStillRoom("y-{$who->visitor}-back-" . Given::inBrief(($who->shows)()), $most, $atOnce);
    }

    /** Whether somebody is held by a name of their own, or for what others did beside them. */
    private function isHeldByName(Who $who, Request $request): bool
    {
        $isIts = function (string $name) use ($who): bool {
            return $this->isNameHeld($name) && !$this->isAnothers($who, $name);
        };
        $isHeld = array_filter($who->shared ? [] : array_merge([$who->visitor], $who->under), $isIts) !== []
            || (!($who->kind === 'program' && $this->isCallback($request)) && $isIts($this->beside($who)));
        if (!$isHeld || $who->signedIn === '' || $this->isNameHeld($who->signedIn)) {
            return $isHeld;
        }
        // It is held for what others did beside it, or somebody who was there with the same program.
        return !$this->isSomebodys($who) && !$this->wasThereBefore($who) && !$this->isForWebsiteToSay($who, $request);
    }

    /**
     * Whether a program shows a sign-in that is somebody's: the website goes by it, or answered it so often that a system asks with it. What is done with
     * one is that one's doing, and nothing that others do beside it is: a thousand people may use the same app from one address.
     */
    private function isSomebodys(Who $who): bool
    {
        if ($who->signedIn === '') {
            return false;
        }
        ['count' => $count, 'inAll' => $inAll, 'first' => $first] = $this->answeredTo($who);
        // One that was made up was not there yesterday. A partner's is, also where the partner only reads what everybody may.
        return $this->given->isKnown($who->signIn) || $this->shownLately($who)[2] || $count >= Given::ANSWERED_ENOUGH || ($inAll >= Given::ANSWERED_ENOUGH && ($this->now)() - $first >= self::DAY);
    }

    /** What a program did lately with the sign-in it shows (Scales::shownBy). */
    private function shownLately(Who $who): array
    {
        return ($this->scales->shownBy($who->visitor)[Given::inBrief($who->signIn)] ?? []) + [0, 0, false, 0, 0];
    }

    /** How often the website answered the sign-in that a program shows, and since when (Given::answeredTo). Of a tool that is written down, and of anything else it is known for the last minutes. */
    private function answeredTo(Who $who): array
    {
        [$kept, [, $times, , $count, $first]] = [$this->given->answeredTo($who->signedIn), $this->shownLately($who)];
        return $kept['count'] >= $count ? $kept : ['count' => $count, 'inAll' => $times, 'first' => $first];
    }

    /**
     * Whether a program shows a key that has nothing to do with why it would be held: the website had answered it before anything hunted there. A partner's
     * system may ask from the same address as a hunter, and be written with the same tool. It has a key. Whoever has just signed in from
     * there with a name and a password may be the hunter itself.
     */
    private function wasThereBefore(Who $who): bool
    {
        ['count' => $count, 'first' => $first] = $this->answeredTo($who);
        if ($count < self::ANSWERED_BEFORE || $this->given->hasSignedIn($who->place)) {
            return false;
        }
        foreach ([$who->visitor, $who->network] as $name) {
            $here = $this->holdOf($name);
            if (($here !== null && $first >= $here['began']) || ($this->isListed($name) && $first >= ($this->pack()['heldFrom'][$name] ?? 0))) {
                return false;
            }
        }
        return true;
    }

    /**
     * Whether the website says of a held program itself who that is: somebody's app asks for something where whoever shows nothing is turned away. Nothing is
     * written down of an app's sign-in, so nobody else can tell. One that is made up it turns away like any stranger.
     */
    private function isForWebsiteToSay(Who $who, Request $request): bool
    {
        if ($request->method !== 'GET' || Signs::isTool($request->headers) || $this->given->isUnknown($who->signIn)) {
            return false;
        }
        $address = Signs::doorNamed($request->place);
        return $this->given->asksWho($address, self::whatIsAsked($address, $request->query));
    }

    /**
     * Whether a request is another service calling the website: a payment that went through, a parcel that left. In PHP an address with something behind the
     * name of a script runs that script, and whoever signs in at such a one calls nobody.
     */
    private function isCallback(Request $request): bool
    {
        return Signs::isCallback($request->method, $request->place) && preg_match(self::BEHIND_A_SCRIPT, rawurldecode($request->path)) !== 1;
    }

    /** Whether a held visitor is held for nothing but what the website refused it. */
    private function isHeldLightly(Who $who): bool
    {
        if ($this->isLoginHeld($who)) {
            return false;
        }
        $light = $this->pack()['light'];
        foreach (array_merge($who->shared ? [] : array_merge([$who->visitor], $who->under), [$this->beside($who)]) as $name) {
            $here = $this->holdOf($name);
            if (($here !== null && !$here['light']) || (!isset($light[$name]) && $this->isListed($name))) {
                return false;
            }
        }
        return true;
    }

    /**
     * Whether a sign-in that the website takes lets somebody go who is held for nothing but what it refused. It does where that was somebody else's doing: many a
     * company gives all of its people the very same browser, at one address. And it does for a system with a key of its own that only asked for what is not there: a
     * front end on a server of its own asks for whatever its visitors ask it for. Whoever was refused things with that very sign-in stays held in a browser, and so does a
     * program that shows one only now, or signed in with a name and a password a moment ago: that may be what hunts, with an account that it made or took. A browser goes by one
     * name for all who have the same one at one address: once one of them is let go the others are as well, and are counted afresh.
     */
    private function mayComeBack(Who $who, Request $request): bool
    {
        if (!$this->isHeldLightly($who)) {
            return false;
        }
        [$itself, $sign] = [array_merge([$who->visitor], $who->under, $who->along, [$who->signedIn]), Given::inBrief(($who->shows)())];
        if ($who->kind !== 'program') {
            // Held with another sign-in than this one, each time: it was a colleague, or somebody who went by their browser's name.
            foreach (array_merge($itself, [$this->beside($who)]) as $name) {
                $here = $this->holdOf($name);
                // Of one that an older version held nobody knows what was shown.
                if ($here === null ? $this->isNameHeld($name) : in_array($sign, $here['shown'] ?? [$sign], true)) {
                    return false;
                }
            }
            return $sign !== '';
        }
        if ($who->signedIn !== '' && array_filter($itself, [$this, 'isNameHeld']) === []) {
            return true;
        }
        foreach (array_merge($itself, [$who->network]) as $name) {
            $here = $this->holdOf($name);
            // Held by another copy of the plugin: nobody here knows with what, but this one saw it being given something with that sign-in before.
            $isIts = $here === null ? !$this->isNameHeld($name) || $this->wasGivenThings($who) : ($here['isForMissing'] ?? false) && in_array($sign, $here['shown'] ?? [], true);
            if (!$isIts) {
                return false;
            }
        }
        return $sign !== '' && (Signs::carriesKey($request->headers) || $this->keyOf($request) !== '') && !$this->given->hasSignedIn($who->place);
    }

    /**
     * Whether something that is held may be a front end on a server of its own, for all that anybody can tell: a program that asks for data and was never given a page here, did nothing
     * but ask for what is not there, and was given most of what it asked for. It asks for whatever its visitors ask it for, and one of them who goes to "/blog/admin" is enough. Many a
     * one shows no key where everybody may read what it does, and nothing else speaks for it then. The website goes on answering it what it answers anybody, and it goes on passing on
     * their orders. Once it came by too much that is not there, only what is known to work goes on: whatever else it asks for is one more guess.
     */
    private function isFrontEnd(Who $who, Request $request): bool
    {
        $asksForData = $this->isApi($request->place) || $this->scales->isGivenData($who->visitor);
        if ($who->kind !== 'program' || !$asksForData || $this->scales->isGivenPages($who->visitor) || $this->given->hasSignedIn($who->place) || !$this->isHeldLightly($who)) {
            return false;
        }
        foreach ([$who->visitor, $who->signedIn, $who->network] as $name) {
            $here = $this->holdOf($name);
            if ($here !== null && !($here['isForNames'] ?? false)) {
                return false;
            }
        }
        [$address, $method] = self::whatIsDone($request, $request->method);
        // Something that goes by another name with every request has the balance of its network address.
        return ($address !== '' && $this->given->works($address, $method)) || ($this->scales->isGivenMost($who->visitor) && $this->scales->isGivenMost($who->together));
    }

    /**
     * What a request does, for telling what is known to work: the address, and the method. The address is empty where somebody's name may stand in it: such a one is written down
     * nowhere, and that one of them is there says nothing of the others.
     *
     * @return array{0: string, 1: string}
     */
    private static function whatIsDone(Request $request, string $method): array
    {
        $address = $request->inShort();
        return [Signs::shapeOf($address)[0] === Signs::doorNamed($address) ? Signs::doorNamed($address) : '', $method === 'HEAD' ? 'GET' : $method];
    }

    /** Notes what worked, whoever did it: what a program was given, but for pages outside an API, and what anybody sent to an API. What people read under one is noted with how it is used (noteUse). */
    private function noteWorking(Request $request, string $method, Who $who, int $status, string $type): void
    {
        [$address, $method] = self::whatIsDone($request, $method);
        $isGiven = ($status >= 200 && $status < 300) || $status === 304;
        if ($isGiven && $address !== '' && ($who->kind === 'program' ? $method !== 'GET' || !Leaks::isPage($type) || $this->isApi($request->place) : $method !== 'GET' && $this->isApi($request->place))) {
            $this->given->worked($address, $method);
        }
    }

    /** What an answer gave a program (Scales::givenWith). Null for anybody else. type is what the answer says that it is. */
    private function givenWith(Request $request, Who $who, int $status, string $type): ?array
    {
        if ($who->kind !== 'program') {
            return null;
        }
        $isOneOfMany = in_array($status, [404, 410], true) && (Signs::isShownToAll($request->place) || $this->isLookedUp($request->place));
        return $this->scales->givenWith($who->together, $request->inShort(), $status, $type, Signs::isTool($request->headers), $who->signIn === '', $isOneOfMany);
    }

    /** With which status, and with what kind of thing, the website answered a stranger in the place of somebody who is held: that says as well what a program is given here. */
    public function showed(int $status, string $type): void
    {
        [$tell, $this->onShown] = [$this->onShown, null];
        $tell === null || $tell($status, $type);
    }

    /** Whether the website ever gave something to a program with the sign-in that it shows. */
    private function wasGivenThings(Who $who): bool
    {
        return $who->signedIn !== '' && max($this->answeredTo($who)['inAll'], $this->shownLately($who)[1]) > 0;
    }

    /**
     * Whether a stranger is given nothing at an address: turned away, or sent on. The website is asked as one, and its word holds for a while. Where it cannot be asked it is
     * known from strangers who came by. What somebody is given there who shows a sign-in they are given for that.
     */
    private function isClosed(Request $request): bool
    {
        // With all of the question: a list may be closed to strangers, and one of its orders open to them.
        [$address, $search] = [Signs::doorNamed($request->inShort()), Signs::strangersSearch($request->query)];
        if ($search === null) {
            return false;
        }
        $what = self::whatIsAsked($address, $request->query);
        $status = $this->saidToStrangers($request, $search);
        if ($status === null) {
            return $this->given->asksWho($address, $what);
        }
        if ($status === 401 || $status === 403) {
            $this->given->refuses($address, $what);
        }
        return $status === 401 || $status === 403 || ($status >= 300 && $status < 400);
    }

    /** With which status the website answers a stranger who asks for the same, or null where that cannot be had. */
    private function saidToStrangers(Request $request, string $search): ?int
    {
        // An address that could be read as another host is never asked about: the question would leave the website. And what WordPress is asked in its query has no path.
        if ($this->asStranger === null || $request->place !== $request->path || preg_match('~^/(?!/)[^\\\\]*$~D', $request->path) !== 1) {
            return null;
        }
        $name = 'x-' . substr(hash('sha256', $request->path . $search), 0, 20);
        $status = $this->store->get($name)[0] ?? null;
        if ($status === null && $this->view->mayAsk()) {
            $status = ($this->asStranger)($request->path . $search);
            $status === null || $this->store->put($name, [$status], in_array($status, [404, 410], true) ? self::NOTHING_FOR : self::ASKED_FOR);
        }
        return $status;
    }

    /** Lets somebody go whom the website gave something where it gives strangers nothing: their sign-in is right, and they are held for nothing but what it refused them. */
    private function cameBack(Request $request, Who $who, int $status): void
    {
        if ($status < 200 || $status >= 300) {
            return;
        }
        [$address, $signIn] = [Signs::doorNamed($request->inShort()), ($who->shows)()];
        $this->letIn($request, $who);
        // Only what came to nothing counts against a program.
        $who->kind === 'program' && $this->store->forget("y-{$who->visitor}-back");
        if ($signIn !== '') {
            $this->given->takes($address, self::whatIsAsked($address, $request->query), $signIn, $this->isWrittenDown($request, $who));
            $who->kind === 'program' && $this->scales->takes($who->visitor, Given::inBrief($signIn));
        }
    }

    /**
     * Whether this is somebody who is held, and whom a sign-in that is right lets go (mayComeBack). Where the website can say itself whether it is, it is asked
     * before this request is handled.
     */
    public function awaitsWord(Request $request): bool
    {
        if (!in_array($request->method, ['GET', 'HEAD'], true) || $this->options['hunt'] === false || !$this->pack()['hunt'] || $this->isWatching()) {
            return false;
        }
        $who = $this->whoIs($request, ...$this->visitorOf($request));
        return $who !== null && $this->isHeld($who, $request) && $this->mayComeBack($who, $request);
    }

    /**
     * Whether this is somebody who may be held for somebody else beside them, with the very same browser: the website can say since when they are signed in, once it is asked. That is known before
     * this request is handled, whatever it does.
     */
    public function awaitsWhose(Request $request): bool
    {
        if ($this->options['signedInSince'] === null || $this->options['hunt'] === false || !$this->pack()['hunt'] || $this->isWatching()) {
            return false;
        }
        $who = $this->whoIs($request, ...$this->visitorOf($request));
        if ($who === null || $this->markIn($request->headers) !== null) {
            // A mark says nothing of whoever has signed in since.
            return $who !== null;
        }
        $held = $who->kind === 'program' || $who->shared ? null : $this->store->get("h-{$who->visitor}") ?? $this->store->get("h-{$who->crowd}");
        return isset($held['beside']) && ($given = $this->logins->givenOf(($who->things)())) !== [] && array_intersect($given, $held['beside']) === [];
    }

    /**
     * Holds one name of somebody's. ground is what it is held for where only the website's answers added up to it, which may turn out to be nothing: the name of whom,
     * what that goes by (Scales::groundsOf), whether it was for nothing but asking for what is not there, and which sign-ins were shown with what was refused. Those, and the
     * one that is shown now, are written down with it, by a few letters for each. isForNames is whether it was for nothing but names that are not there, such as "/blog/admin", or
     * numbers of what a website shows to everybody, such as its articles. Whoever goes through orders by their numbers, or whatever else that may be, is held for more.
     *
     * And what else the website had handed out that was shown with anything it is held for (Logins.php), so that nobody who has the same browser there has to pay for it (isAnothers).
     *
     * @param array{of: string, goesBy: array|null, isForMissing: bool, isForNames: bool, shown: string[], beside: string[]}|null $ground goesBy is null for what cannot turn out to be nothing
     */
    private function holdName(string $name, Who $who, int $seconds, bool $light, ?array $ground = null): void
    {
        if ($name === '') {
            return;
        }
        [$now, $before] = [($this->now)(), $this->holdOf($name)];
        $until = max($before['to'] ?? 0, $now + $seconds);
        $this->heldFor = max($this->heldFor, $until - $now);
        $isStill = static function (string $what) use ($before): bool {
            return $before === null || ($before[$what] ?? false);
        };
        // Of two reasons one is enough, and one that cannot turn out to be none goes on. Of each name only what it added up to last is asked.
        $earlier = $before === null ? [] : $before['grounds'] ?? null;
        $grounds = ($ground['goesBy'] ?? null) === null || $earlier === null || count($earlier) >= self::MOST_GROUNDS ? [] : ['grounds' => [$ground['of'] => $ground['goesBy']] + $earlier];
        $shown = array_slice(array_values(array_unique(array_filter(array_merge([Given::inBrief(($who->shows)())], $ground['shown'] ?? [], $before['shown'] ?? []), 'strlen'))), 0, self::MOST_SHOWN);
        $did = array_merge(array_column($this->store->get("s-{$who->visitor}") ?? [], 2), array_column($this->store->get("d-{$who->visitor}") ?? [], 3));
        // What an older version held a name for nobody knows any more: then nobody is let off.
        $beside = $before !== null && !isset($before['beside']) ? [] : ['beside' => array_slice(array_values(array_unique(array_merge($before['beside'] ?? [], $this->whatIsShown($who), $ground['beside'] ?? [], ...$did))), 0, self::MOST_SHOWN)];
        // Somebody guesses passwords there, or was let off for signing in since and went on: from now on nobody more is.
        $shutAt = $this->isGuessing || ($before !== null && $this->isNewIn($who, $before)) ? $now : ($before === null ? PHP_INT_MAX : $before['shutAt'] ?? 0);
        $isLight = $light && $isStill('light');
        $this->store->put("h-$name", $beside + ($this->isOfMany && $isLight ? ['isOfMany' => true] : []) + [
            'shutAt' => $shutAt,
            'to' => $until, 'since' => $now, 'began' => $before['began'] ?? $now, 'light' => $isLight,
            'isForMissing' => ($ground['isForMissing'] ?? false) && $isStill('isForMissing'), 'isForNames' => ($ground['isForNames'] ?? false) && $isStill('isForNames'), 'shown' => $shown,
        ] + $grounds, max($until - $now, min(self::DAY, $until - $now + self::SOON_KNOWN)));
    }

    /**
     * Holds something that somebody shows, wherever they come from.
     *
     * @param string[] $names
     */
    private function follow(array $names, int $seconds): void
    {
        $now = ($this->now)();
        foreach ($names as $name) {
            $before = $this->holdOf($name);
            $until = max($before['to'] ?? 0, $now + $seconds);
            $this->heldFor = max($this->heldFor, $until - $now);
            $this->store->put("h-$name", ['to' => $until, 'since' => $now, 'began' => $before['began'] ?? $now, 'light' => false], $until - $now);
        }
        $names === [] || $this->store->put('follows', [true], self::HOLD);
    }

    /**
     * Holds a visitor, by what they are signed in with as well, and for a shorter while every other program at its network address. What a browser is
     * held for lightly is held against that browser alone.
     */
    private function hold(Who $who, ?int $seconds = null, bool $light = false, ?array $ground = null): void
    {
        $isKnown = $this->isKnownByLogin($who);
        $this->didNow = true;
        // Not for what the website refused somebody, and never for what a page or another website had a person's browser ask for: that goes along with their cookies.
        if (!$light && $who->kind !== 'sent') {
            $this->follow($this->logins->heldBy(($who->things)()), $seconds ?? ($who->kind === 'program' ? self::HOLD : self::HOLD_PERSON));
        }
        $isKnown || $this->holdNames($who, $seconds, $light, $ground);
    }

    /** Holds somebody where they come from, and under the name that they go by there. */
    private function holdNames(Who $who, ?int $seconds, bool $light, ?array $ground = null): void
    {
        // What it was given before it was caught is what whoever comes next will go for.
        foreach ($who->kind === 'program' ? [$who->visitor, $who->together] : [$who->visitor] as $name) {
            array_map([$this, 'guard'], $this->scales->servedAt($name));
        }
        if ($who->shared) {
            return;
        }
        $seconds = $seconds ?? ($who->kind === 'program' ? self::HOLD : self::HOLD_PERSON);
        if ($this->isSomebodys($who)) {
            $this->holdName($who->signedIn, $who, $seconds, $light, $ground);
            return;
        }
        $this->holdName($who->visitor, $who, $seconds, $light, $ground);
        $this->holdName($who->signedIn, $who, $seconds, $light, $ground);
        if ($light && $who->kind !== 'program') {
            return;
        }
        foreach ($who->along as $name) {
            $this->holdName($name, $who, $seconds, $light, $ground);
        }
        if ($who->kind === 'program') {
            $this->holdName($who->address, $who, min($seconds, self::HOLD_NEARBY), $light, $ground);
        }
    }

    /**
     * Holds a visitor for the address that it asked for. A name that is only like something worth stealing is one more thing that is not there: a front end that asks for whatever its
     * visitors ask it for comes by one before long.
     */
    private function holdForAsking(Who $who, bool $isLure): void
    {
        $isLure ? $this->hold($who, self::HOLD_COUNTED, true, ['of' => $who->visitor, 'goesBy' => null, 'isForMissing' => true, 'isForNames' => true, 'shown' => [], 'beside' => []]) : $this->hold($who);
    }

    /** Whether all that holds a visitor is what the website refused it, and the website is known by now to refuse that to everybody, or to have had a bad moment. */
    private function isOver(Who $who): bool
    {
        $held = array_filter(array_map([$this, 'holdOf'], array_merge([$who->visitor], $who->under, $who->along, [$who->signedIn, $who->address, $this->beside($who)])));
        foreach ($held as $here) {
            if (!isset($here['grounds']) || array_filter($here['grounds'], [$this->scales, 'stillAddsUp']) !== []) {
                return false;
            }
        }
        return $held !== [] && !$this->isLoginHeld($who);
    }

    /** Lets go of names, also of what the service's list says of them until there is a newer one. */
    private function free(array $names): void
    {
        foreach ($names as $name) {
            $this->store->forget("h-$name");
            $this->store->put("f-$name", ['at' => ($this->now)()], self::DAY);
        }
    }

    private function letGo(Who $who): void
    {
        $shows = array_filter(array_merge($this->heldAs($who), array_column(($who->things)(), 'mark')), function (string $name): bool {
            return $this->holdOf($name) !== null || $this->isListed($name, 'logins');
        });
        $this->free(array_merge([$who->visitor], $who->along, $who->under, $who->kind === 'program' ? [$who->network] : [], $shows));
        foreach (['s', 'd', 'y'] as $kind) {
            $this->store->forget("$kind-{$who->visitor}");
        }
        foreach (array_merge($shows, $this->heldAs($who)) as $name) {
            $this->store->forget("s-$name");
            $this->store->forget("d-$name");
        }
        $this->scales->forget($who->visitor);
        $this->scales->forget($who->kind === 'program' ? $who->together : $who->network);
    }

    /**
     * Whoever comes from another website, by the name of their own browser. For what another website has it do a browser goes by a name of its own, and once somebody has signed in it is the browser
     * itself that is let go: here, and on the service's list.
     */
    private static function asThemselves(Who $who): Who
    {
        if ($who->kind !== 'sent') {
            return $who;
        }
        $itself = clone $who;
        [$itself->kind, $itself->visitor, $itself->under] = ['person', $who->under[0], array_merge([$who->visitor], array_slice($who->under, 1))];
        return $itself;
    }

    /** Lets a visitor go that has signed in, or that did nothing after all (isOver), here and on the service's list, so that no other copy of the plugin holds it. */
    private function letIn(Request $request, Who $who, bool $over = false): void
    {
        $who = self::asThemselves($who);
        $this->letGo($who);
        $this->free($over ? [$who->network, $who->crowd] : [$who->network]);
        // What the website refused all of them together was its own doing as well.
        $over && $this->scales->forget($who->crowd);
        [$address] = $this->visitorOf($request);
        $this->options['because'] === null || $this->options['because']->letGo($address, $request->headers['user-agent'] ?? '', $over);
        if ($this->pack()['lets']) {
            $this->report($request, $address, $who, ['held' => false, 'tripped' => [], 'letIn' => true, 'over' => $over, 'query' => false]);
        }
    }

    /**
     * What a request is about, for telling whether somebody asked for three different things. What stands
     * in a header is in no link, and the same on every page: it is one thing. So is one value that is
     * carried along from page to page. Of a link only the address counts, whatever is written in it.
     */
    private static function about(Request $request, array $found, bool $opened): string
    {
        foreach ($found as $entry) {
            if ($entry['sign'] === 'tripwire') {
                // A trap of the owner's is one thing with all that is in it, however somebody gets there: one that its owner got wrong shuts out nobody who comes with a browser.
                return 'trap ' . $entry['about'];
            }
        }
        [$headers, $fields] = [array_column($found, 'header'), array_column($found, 'about')];
        if ($found !== [] && count($headers) === count($found)) {
            return 'headers ' . implode(' ', $headers);
        }
        if ($opened) {
            return $request->path;
        }
        return $found !== [] && count($headers) + count($fields) === count($found) ? 'fields ' . implode('&', array_unique($fields)) : $request->target;
    }

    /** Whether two things somebody asked for are one: the same, or what one field held while they were typing in it. */
    private static function isSameThing(string $one, string $other): bool
    {
        $begins = static function (string $long, string $short): bool {
            return strncmp($long, $short, strlen($short)) === 0;
        };
        return $one === $other || (preg_match('~^(?:fields )?[^/=]+=~', $one) === 1 && ($begins($one, $other) || $begins($other, $one)));
    }

    /** What something is remembered by: its beginning, and what stands for the rest where it is long. */
    private static function inShort(string $about): string
    {
        return strlen($about) <= 200 ? $about : substr($about, 0, 160) . ' ' . substr(hash('sha256', $about), 0, 16);
    }

    /** By which name it is counted what somebody does: whoever is let off where another is held by the same one has no part in what that one did there. */
    private function countedAs(Who $who): string
    {
        return ($this->isAnothers($who, $who->visitor) ? $this->logins->heldBy(($who->things)())[0] ?? null : null) ?? $who->visitor;
    }

    /** Whether what a person's browser asked for lately adds up: three different things that were the maze's or showed a sign. */
    private function strikesUp(Who $who, string $about, bool $areOthersWords = false): bool
    {
        [$now, $about, $shown, $isEnough] = [($this->now)(), self::inShort($about), $this->whatIsShown($who), false];
        // Of what is their own it counts too what they did with the same sign-in elsewhere. A page can have a browser show that, and a company's servers hand on what many wrote.
        foreach (array_unique(array_merge([$this->countedAs($who)], $areOthersWords || $who->kind === 'sent' ? [] : $this->logins->heldBy(($who->things)()))) as $name) {
            $lately = $this->store->change("s-$name", static function (array $kept) use ($now, $about, $shown) {
                $kept = array_values(array_filter($kept, static function ($entry) use ($now) {
                    return is_array($entry) && $now - $entry[1] <= self::LATELY;
                }));
                foreach ($kept as [$before]) {
                    if (self::isSameThing($before, $about)) {
                        return $kept;
                    }
                }
                return array_slice(array_merge($kept, [[$about, $now, $shown]]), -6);
            }, self::LATELY);
            $isEnough = count($lately) >= 3 || $isEnough;
        }
        return $isEnough;
    }

    /** Whether the odd things a visitor did lately add up: two different kinds, or one kind three times over. */
    private function addsUp(Who $who, array $odd, Request $request): bool
    {
        [$now, $shown] = [($this->now)(), $this->whatIsShown($who)];
        $lately = $this->store->change("d-{$this->countedAs($who)}", static function (array $kept) use ($now, $odd, $request, $shown) {
            $kept = array_values(array_filter($kept, static function ($entry) use ($now) {
                return is_array($entry) && $now - $entry[1] <= self::LATELY;
            }));
            foreach ($odd as $found) {
                $about = self::inShort($found['header'] ?? $found['about'] ?? $request->path);
                $twice = array_filter($kept, static function ($entry) use ($found, $about) {
                    return $entry[0] === $found['sign'] && self::isSameThing($entry[2], $about);
                });
                if ($twice === []) {
                    $kept[] = [$found['sign'], $now, $about, $shown];
                }
            }
            return array_slice($kept, -12);
        }, self::LATELY);
        $kinds = array_count_values(array_column($lately, 0));
        return count($kinds) >= 2 || ($kinds !== [] && max($kinds) >= 3);
    }

    /** Whether something is the website's own plumbing: several different visitors sent it within a short while. */
    private function isPlumbing(string $what, Who $who): bool
    {
        $now = ($this->now)();
        $name = 'p-' . substr(hash('sha256', $what), 0, 16);
        if (($this->store->get($name)['plain'] ?? false) === true) {
            return true;
        }
        $kept = $this->store->change($name, static function (array $kept) use ($now, $who) {
            $sent = array_filter($kept['sent'] ?? [], static function ($when) use ($now) {
                return $now - $when <= self::LATELY;
            });
            $sent[$who->network] = $now;
            return count($sent) >= 3 ? ['plain' => true] : ['sent' => $sent];
        }, self::DAY);
        return isset($kept['plain']);
    }

    // ---- the browsers of those who work on the website

    /**
     * What the browser gets that somebody who works on this website is signed in with, so that they are
     * never shut out of it, whatever they do or try there. It is no claim: only this website can make it,
     * and it is only given to somebody who has signed in. The value says when it was made.
     */
    public function ownersMark(): string
    {
        $when = str_pad(dechex(($this->now)()), 8, '0', STR_PAD_LEFT);
        return $when . $this->ownersSeal($when);
    }

    /** When the mark a request carries was made, or null for one that is not an owner's, or no longer. */
    public function ownerSince(array $headers): ?int
    {
        if ($this->options['ownersSecret'] === '' || preg_match('/(?:^|;\s*)' . preg_quote($this->options['ownersMark'], '/') . '=([0-9a-f]{8})([0-9a-f]{32})(?:;|$)/D', $headers['cookie'] ?? '', $said) !== 1) {
            return null;
        }
        $since = (int) hexdec($said[1]);
        $age = ($this->now)() - $since;
        return $age > -60 && $age < self::OWNERS_FOR && hash_equals($this->ownersSeal($said[1]), $said[2]) ? $since : null;
    }

    /** It hangs on a secret that stays the same when the website's key does not: that one changes when the maze is switched off and on. */
    private function ownersSeal(string $when): string
    {
        return substr(hash_hmac('sha256', "cantic-decoy-owner:$when", $this->options['ownersSecret']), 0, 32);
    }

    /**
     * Whether a request is somebody's work on the website, where they do it. Nobody looks over their
     * shoulder there: whoever writes a page may well write script into it. A link that a message or another
     * website made their browser open is not their work.
     */
    private function isOwnersWork(Request $request): bool
    {
        $at = "$request->path?" . (strncmp($request->query, 'rest_route=', 11) === 0 ? 'rest_route=' : '');
        foreach ($this->options['ownersWorkAt'] as $place) {
            if (strpos($at, $place) !== false) {
                return !Signs::isOpenedLink($request->method, $request->headers) && !self::isAnothersDoing($request->headers);
            }
        }
        return false;
    }

    // ---- the mark of a held visitor

    /** Whether a mark that was given at a time still says something: it fades within a day, and before that where it has come to many people, or everybody was let go. */
    private function isNotVoid(int $since): bool
    {
        $age = ($this->now)() - $since;
        return $age > -60 && $age < self::HOLD && $since > max($this->letGoAt(), $this->store->get('void')['before'] ?? 0);
    }

    /** @return array{since: int, of: string}|null The mark of ours that somebody shows: when it was given, and what tells it from every other one. Null for nearly everybody. */
    private function markIn(array $headers): ?array
    {
        $names = isset($headers['cookie']) ? $this->marks->names() : [];
        foreach ($names === [] ? [] : explode(';', $headers['cookie']) as $pair) {
            [$called, $value] = explode('=', trim($pair), 2) + [1 => ''];
            $since = in_array($called, $names, true) ? $this->marks->read($value) : null;
            if ($since !== null && $this->isNotVoid($since)) {
                return ['since' => $since, 'of' => $value];
            }
        }
        return null;
    }

    /**
     * The same, but for whoever has signed in since: that may be the next one at the same computer. And it says who somebody is for as long as they are held, a program for a day and a
     * person's browser for an hour.
     */
    private function markedAt(array $headers, ?Who $who): ?array
    {
        $mark = $this->markIn($headers);
        if ($mark === null || $who === null) {
            return $mark;
        }
        $isOver = $who->kind !== 'program' && ($this->now)() - $mark['since'] >= self::HOLD_PERSON;
        return $isOver || $this->signedInAt($who) > $mark['since'] ? null : $mark;
    }

    /**
     * Whether a mark has come to many people. It is made for one visitor, and what is made for one is
     * kept by nothing on the way (Site::keepOutOfCaches). Should something keep it all the same, and
     * hand it to everybody, the mark is worth nothing: it is void then, whoever was held for it is let
     * go, and no more are given for a day. A hunter gains nothing by that: it can drop a cookie any time.
     */
    private function hasSpread(string $marked, Who $who): bool
    {
        if ($who->kind === 'program') {
            return false;
        }
        $now = ($this->now)();
        $shown = $this->store->change('w-' . substr(hash('sha256', $marked), 0, 16), static function (array $kept) use ($who, $now) {
            return array_slice([$who->visitor => [$who->network, $now]] + $kept, 0, 20, true);
        }, self::HOLD);
        // On a small website somebody comes by now and then.
        $today = array_filter($shown, static function ($one) use ($now) {
            return $now - $one[1] <= self::HOLD;
        });
        if (count(array_unique(array_column($today, 0))) < self::MANY_WITH_ONE_MARK) {
            return false;
        }
        $this->store->put('void', ['before' => $now], self::DAY);
        $this->free(array_map('strval', array_keys($shown)));
        return true;
    }

    /** Since when a visitor is held for something it did itself, or null where it is not, or where somebody else may be behind it. */
    private function heldSince(?Who $who): ?int
    {
        if ($who === null || $who->shared || $who->kind === 'sent') {
            return null;
        }
        if ($this->isAnothers($who, $who->visitor)) {
            return null;
        }
        $here = $this->holdOf($who->visitor);
        if ($here !== null) {
            return $here['light'] ? null : (int) $here['since'];
        }
        return !isset($this->pack()['light'][$who->visitor]) && $this->isListed($who->visitor) ? ($this->now)() : null;
    }

    /**
     * Sees to it that a held visitor is known again: gives them a mark of ours, as a Set-Cookie line, or nothing where there is no need for one. A cookie of the website's own never does for one,
     * though nobody could see then that they were caught. Something on the way may hand the same to many, and a website may go on with it on every device of whoever signs in later. This is only
     * asked for with an answer that nobody else could get by asking for the same: any other may be kept on the way by something that
     * goes by nobody's word, and then everybody would get the mark with it. And it is only given now and
     * then: something that keeps cookies has it from the first time, and on every answer it would be noticed.
     */
    public function mark(Request $request, Outcome $outcome): string
    {
        $who = $this->who ?: null;
        if ($outcome->since === null || $who === null || $this->store->get('void') !== null || $this->markedAt($request->headers, $who) !== null) {
            return '';
        }
        // Somebody beside them may be held by the same name, who did nothing. So a person is given one with the answer to what they did, or where they show something that is theirs alone and was
        // shown with it.
        if ($who->kind !== 'program' && !$this->didNow && array_intersect($this->logins->ownOf(($who->things)()), $this->store->get("h-{$who->visitor}")['beside'] ?? []) === []) {
            return '';
        }
        if ($this->store->get("g-{$who->visitor}") !== null) {
            return '';
        }
        $this->store->put("g-{$who->visitor}", [true], self::MARK_AGAIN);
        $has = [];
        foreach (explode(';', $request->headers['cookie'] ?? '') as $pair) {
            [$name, $value] = explode('=', trim($pair), 2) + [1 => ''];
            $has[$name] = $value;
        }
        foreach ($this->marks->names() as $called) {
            // One of ours that they have already is over, and gives way to it.
            if ((!isset($has[$called]) || $this->marks->read($has[$called]) !== null) && !$this->logins->isTheirs($called)) {
                return "$called=" . $this->marks->made($outcome->since, $who->visitor) . '; ' . $this->marks->saidAlong() . ($request->https ? '; Secure' : '');
            }
        }
        return '';
    }

    /** Whether a request carries a key that was made up by the maze. What was sent is compared here, and goes nowhere. */
    private function carriesTaken(Request $request, ?Who $who): bool
    {
        $taken = $this->pack()['taken'];
        foreach ($taken === [] ? [] : Signs::keysIn($request->headers, $request->query, 128) as $key) {
            $mark = substr($this->digest('taken', "{$this->siteKey}:$key"), 0, 16);
            if (isset($taken[$mark]) && !($who !== null && $this->isPlumbing($mark, $who))) {
                return true;
            }
        }
        return false;
    }

    /**
     * A login that somebody made of one of the website's own, and null where none is shown (Tokens.php).
     *
     * @return array{mark: string, own: string, login: string, isOneOfSeveral: bool}|null
     */
    private function forgedIn(Request $request, ?Who $who): ?array
    {
        if (isset(Rules::current()->off['forged']) || !Tokens::mayBeIn($request->headers)) {
            return null;
        }
        $forged = $this->ownTokens->forgedIn($this->logins->tokensIn($request->headers), $who !== null && $who->isByHand ? $who->program : '', function () use ($who): string {
            return $this->logins->heldBy(($who->things)())[0] ?? '';
        });
        if ($forged !== null && $who !== null && $who->kind === 'person') {
            // They have the one as well that it was made of.
            $this->logins->isMadeOf($forged['mark'], $forged['own']);
        }
        return $forged;
    }

    /**
     * What shows a hunt in what was sent with a request (Sent.php). A service that calls the website passes on what its own
     * customers wrote, and has the credit of somebody who is signed in. Not in WordPress: there every address runs every plugin.
     *
     * @return array<int, array{sign: string, about: string, isSent: bool}>
     */
    private function signsSent(Request $request, bool $isOwn): array
    {
        if (!$request->hasSent() || $request->method === 'OPTIONS') {
            return [];
        }
        $isPassingOn = $this->options['kind'] !== 'wordpress' && $this->isCallback($request);
        $from = [!$isOwn && !$isPassingOn && !Signs::carriesSignIn($request->headers), !$isOwn && self::isRunByHand($request), $isPassingOn];
        if ($request->isReadOnce() && $this->parsesItself()) {
            // It is looked at when the website asks for it, as far as anybody can.
            Input::hands(function (array $fields, array $files) use ($request, $from): bool {
                return !$this->isCaughtLater($request, (new Sent($request->headers['content-type'] ?? '', ...$from))->form($fields, $files));
            });
            return [];
        }
        return Sent::in($request, ...$from);
    }

    /** What comes of a sign that is only seen once the website reads what was sent: it is given none of it, and that is held against whoever sent it as at any other time. Returns whether that is so. */
    private function isCaughtLater(Request $request, array $found): bool
    {
        $found = array_values(array_filter($found, static function (array $entry): bool {
            return !isset(Rules::current()->off[$entry['sign']]) && !isset(Rules::current()->signs['odd'][$entry['sign']]);
        }));
        if ($found === []) {
            return false;
        }
        [$signs, $watching, $who, $address] = [array_values(array_unique(array_column($found, 'sign'))), $this->isWatching(), $this->from, $this->visitorOf($request)[0]];
        $anothers = $who === null || $who->shared || $this->isCallback($request) || !$this->strikesUp($who, self::about($request, $found, false));
        if (!$watching) {
            $this->guard($request->place);
            if (!$anothers) {
                $this->hold($who, $who->kind === 'program' ? self::HOLD_COUNTED : null, $who->kind === 'program');
                $this->rememberTool($request->headers);
            }
        }
        $anothers || $this->note($request, $address, $signs);
        $this->report($request, $address, $anothers ? null : $who, ['held' => !$watching, 'tripped' => $signs, 'watch' => $watching, 'sent' => true]);
        return !$watching;
    }

    /**
     * Whether the website's own code has PHP take such a form apart (Request::isReadOnce). It is taken to until that is known, for each file that a request
     * begins in. WordPress reads it itself.
     */
    private function parsesItself(): bool
    {
        return $this->options['kind'] !== 'wordpress' && ($this->store->get('parses')[self::beganIn()] ?? true);
    }

    private static function beganIn(): string
    {
        return substr(hash('sha256', (string) ($_SERVER['SCRIPT_FILENAME'] ?? '')), 0, 12);
    }

    /** Looks for that in all the code that it took to answer such a request. That there is none only says something where the website had an answer. */
    private function learnWhoParses(int $status): void
    {
        $does = !function_exists('get_included_files') || array_filter(get_included_files(), static function (string $file): bool {
            return strncmp($file, __DIR__, strlen(__DIR__)) !== 0 && preg_match('/\brequest_parse_body\s*\(/', (string) @file_get_contents($file)) === 1;
        }) !== [];
        if ($does || $status < 400) {
            $this->store->change('parses', static function (array $kept) use ($does): array {
                return array_slice([self::beganIn() => $does] + $kept, 0, 100, true);
            }, self::DAY);
        }
    }

    /** Whether all that was found stood in what was sent, and nothing in the address or the headers. */
    private static function isAllSent(array $found): bool
    {
        return $found !== [] && count(array_column($found, 'isSent')) === count($found);
    }

    /** Whether all of it may be somebody else's words, though a program sent them: what was sent, or a search that it passed on. */
    private static function mayBePassedOn(array $found): bool
    {
        return $found !== [] && count(array_column($found, 'isSent')) + count(array_column($found, 'isPassedOn')) === count($found);
    }

    /** Whether something is a program that is given data here, and never a page. */
    private function readsData(Who $who): bool
    {
        return $who->kind === 'program' && !$this->scales->isGivenPages($who->visitor) && ($this->scales->isGivenData($who->visitor) || ($this->store->get("z-{$who->visitor}")['isGivenData'] ?? false));
    }

    /**
     * Whether a program that is given data here, and never a page, handed on what somebody else wrote: a front end that looks for what its visitors look for. Each such request is
     * refused, and that is all. After the third within ten minutes all that it hands on has to be words and nothing else, for an hour (Signs::moreThanWords): somebody uses it to
     * hunt, or it is no front end at all. about is what the request was about.
     */
    private function isOnlyHandedOn(Who $who, array $found, string $about): bool
    {
        if ($found === [] || count(array_column($found, 'isPassedOn')) !== count($found) || !$this->readsData($who)) {
            return false;
        }
        [$now, $name] = [($this->now)(), "z-{$who->visitor}"];
        $known = $this->store->get($name) ?? [];
        $sure = array_values(array_diff(array_column($found, 'sign'), array_map('strval', array_keys(Rules::current()->signs['odd']))))[0] ?? null;
        $isThird = $this->strikesUp($who, $about) && $sure !== null;
        if ($isThird || !($known['isGivenData'] ?? false)) {
            // That it is given data is known for a day of whoever hands something on, whatever it calls itself: at night a front end may have nobody but a scanner.
            $this->store->put($name, ($isThird ? ['until' => $now + self::HOLD_COUNTED, 'sign' => $sure] : []) + ['isGivenData' => true] + $known, self::DAY);
        }
        return true;
    }

    /** Whether something of what was found is enough by itself. */
    private static function hasSure(array $found): bool
    {
        return array_diff(array_column($found, 'sign'), array_map('strval', array_keys(Rules::current()->signs['odd']))) !== [];
    }

    // ---- what becomes of a request

    /** What becomes of a held visitor's request: the website answers what is read as a stranger's, and turns away what would change something. */
    private function shutOut(Request $request, ?Who $who, bool $earlier): Outcome
    {
        $this->handled = $this->caught = true;
        if ($request->playedAs !== '') {
            // The owner is having it shown to them. From what it gets nobody could tell.
            $this->store->put('played', [true], 300);
        }
        $outcome = new Outcome(in_array($request->method, ['GET', 'HEAD', 'OPTIONS'], true) ? Outcome::OUTSIDE : Outcome::REFUSE);
        $outcome->since = $earlier ? $this->heldSince($who) : null;
        return $outcome;
    }

    /** What is known of the website, for showing a held visitor what a stranger is shown. */
    public function view(): View
    {
        return $this->view;
    }

    /** What the website is asked beside a request. */
    public function questions(): Beside
    {
        return $this->questions;
    }

    /** What this request has to know, where it is one that the plugin has sent the website itself, in the place of a held visitor's (Beside.php). Null for any other. */
    public function askedBeside(Request $request): ?array
    {
        $asked = $this->questions->takeUp($request->headers['x-decoy-inner'] ?? '');
        $this->leaveAlone = $this->leaveAlone || $asked !== null;
        return $asked;
    }

    /** A name that nothing on this website has, for one that it has not got: the same one gets the same, and none is a number. */
    public function madeUpFor(string $part): string
    {
        return 'c' . substr($this->digest('beside', "$this->siteKey:$part"), 0, 9);
    }

    /** The plugin's own name for whoever sent this request, or an empty one for somebody who cannot be told from others. */
    public function visitor(): string
    {
        return $this->who ? $this->who->visitor : '';
    }

    /** Whether whoever sent this request is held: whatever goes wrong from here on, it is not answered as anybody else would be. */
    public function isCaught(): bool
    {
        return $this->caught;
    }

    private function plain(int $status, string $body, array $headers = []): Outcome
    {
        $this->leaveAlone = true;
        $outcome = new Outcome(Outcome::ANSWER);
        $outcome->status = $status;
        $outcome->headers = array_merge([['Content-Type', 'text/plain; charset=utf-8'], ['Cache-Control', 'no-store']], $headers);
        $outcome->body = $body;
        return $outcome;
    }

    /** A value only this website and the service can work out, for one purpose. */
    public function token(string $of): string
    {
        return $this->digest($of, $this->siteKey);
    }

    /**
     * Decides what becomes of a request, before the website looks at it. Null means that the website answers. asStranger says with which status the website
     * answers a stranger at one of its addresses, or null where that cannot be had (isClosed).
     */
    public function handle(Request $request, ?callable $asStranger = null): ?Outcome
    {
        $this->asStranger = $asStranger;
        if ($this->siteKey === '') {
            $this->leaveAlone = true;
            return null;
        }
        $headers = $request->headers;
        $check = $this->token('check');
        if ($request->method === 'GET' && $request->path === '/.well-known/cantic-decoy-check-' . substr($check, 0, 16)) {
            // The service looks whether the plugin is here when it has something new for it: the list is fetched once this is answered.
            $this->lookedFor = true;
            $asked = $headers['x-decoy-front'] ?? '';
            $asking = $asked !== '' && hash_equals($this->token('ask'), $headers['x-decoy-ask'] ?? '');
            // An update is in place once it is the new version that says so. And whether X-Accel-Expires gets as far as the service says whether
            // anything on the way goes by it (Site::forThisOneAlone).
            return $this->plain(200, $check, $asking ? [
                ['X-Decoy-Front', Visitors::frontSeen($asked, $request->connected, $headers, (int) $this->options['proxies'])],
                ['X-Decoy-Client', $this->client()],
                ['X-Decoy-Accel', '1'],
                ['X-Accel-Expires', '0'],
            ] : []);
        }
        // Whether this address reaches the plugin is answered everywhere, and also where the owner said to leave it alone.
        if (hash_equals($this->token('ask'), $headers['x-decoy-door'] ?? '')) {
            return $this->plain(204, '', [['X-Decoy-Door', $this->isNever($request->path) ? 'left-out' : 'here']]);
        }
        // The maze service asking which addresses this website really has: the website answers for itself.
        // And what the owner listed is never touched.
        if (hash_equals($this->token('ask'), $headers['x-decoy-ask'] ?? '') || $this->isNever($request->path) || $this->carriesListedCookie($headers)) {
            $this->leaveAlone = true;
            return null;
        }
        $owner = $this->ownerSince($headers) !== null;
        if ($owner && $this->isOwnersWork($request)) {
            $this->leaveAlone = true;
            return null;
        }
        $pack = $this->pack();
        $isTest = isset($headers['x-decoy-test']) && hash_equals($this->token('test'), $headers['x-decoy-test']);
        $hunting = $this->options['hunt'] !== false && $pack['hunt'];
        $watching = $hunting && ($this->options['hunt'] === 'watch' || $pack['watch']);
        [$address, $vouched] = $this->visitorOf($request);
        $isOwn = !$isTest && $this->isOurOwn($request, $address);
        // What comes from inside for certain is never judged: a firewall that reports a trick has to name it, and so has whoever looks one up.
        $isInside = $isOwn && $this->knowsFront();
        // The owner may try whatever they like on their own website. It is kept from it like anybody's, and held against nobody.
        $who = $hunting && !$isTest && !$owner ? $this->whoIs($request, $address, $vouched) : null;
        $this->who = $watching ? null : $who;
        $this->from = $who;
        $this->isOpen = $hunting && !$isOwn && !$owner;
        $this->kind = $who->kind ?? '';
        if ($this->options['because'] !== null && $hunting && !$isTest && !$owner) {
            $this->options['because']->comes($who !== null, $request->connected, $headers);
            if ($who === null && ($this->options['street'] ?? $this->count)->isManys($address)) {
                $this->options['because']->handsOnMany($address, $request->connected, $headers);
            }
        }
        if (!$watching && $who !== null && $this->isOver($who)) {
            $this->letIn($request, $who, true);
        }
        $byLogin = !$watching && $who !== null && $this->isLoginHeld($who);
        $held = $this->caught = $byLogin || (!$watching && $who !== null && $this->isHeldByName($who, $request));
        if ($held && $this->isByAnOldListAlone($who, $request) && $this->refreshOnce(self::LISTS_APART, 2)) {
            return $this->handle($request, $asStranger);
        }
        if (!$watching && $who !== null && !$held && $this->letsOthersGo($who)) {
            $this->letIn($request, $who);
        }
        $reads = in_array($request->method, ['GET', 'HEAD'], true);
        $asksItself = Signs::isNavigation($headers) || ($who === null ? !Signs::isBrowsers($headers) : $who->kind === 'program');
        $this->plainly = $held || ($reads && $request->query === '' && $asksItself);
        // A service that did not answer is left alone for as long as refresh() says.
        $this->behind = $this->connected && ($pack['failed'] ?? 0) === 0 && $who !== null && $who->kind === 'program' && !$held && ($this->now)() - ($pack['askedAt'] ?? 0) > ($this->scales->knows($who->visitor) ? self::RECENT_ENOUGH : self::RECENT);

        $whole = false;
        foreach ($pack['areas'] as $area) {
            $whole = $whole || strncmp($request->path, $area, strlen($area)) === 0;
        }
        $belief = $whole ? 'marked' : ($pack['addresses'][$request->path] ?? ($this->isSecretFile($request->path) ? 'secret' : ''));
        if ((!$held && self::isByNumber($request)) || ($belief !== 'marked' && !in_array($request->method, self::ASKS_LIKE_A_VISITOR, true))) {
            // And a Mac's Finder looks for "/.DS_Store" in every folder it opens. What a file server is asked in its own words is no bait, unless its name is one that only the maze gives out.
            $belief = '';
        }
        $found = $isInside ? [] : array_values(array_filter(Signs::of($request->method, $request->target, $headers, null, $isOwn), function ($entry) {
            return !in_array($entry['header'] ?? '', $this->options['hostsHeaders'], true);
        }));
        if ($who !== null && $found !== [] && $this->readsData($who)) {
            $found = Signs::inTheThingsName($found, $request->method, $request->target, $headers, $isOwn);
        }
        $goesOn = $held && $this->isFrontEnd($who, $request);
        if (in_array('bare-admin', array_column($found, 'sign'), true) && ($goesOn || $this->isLookedUp($request->place))) {
            // A thing that is called "private", or that somebody asked the website's front end for by that name, is no place for staff.
            $found = array_values(array_filter($found, static function (array $entry): bool {
                return $entry['sign'] !== 'bare-admin';
            }));
        }
        if ($hunting && !$isInside && !$owner) {
            $trap = $this->tripwireAt($request->path);
            if ($trap !== null) {
                $found[] = ['sign' => 'tripwire', 'about' => $trap];
            }
            $said = $held ? false : ($this->isMeant ? 'always' : $this->calledOut());
            if ($said === 'always' && $who !== null && $who->kind === 'sent') {
                // It is them, and not what a page had their browser ask for: once more from the beginning, as them.
                $this->isMeant = true;
                try {
                    return $this->handle($request, $asStranger);
                } finally {
                    $this->isMeant = false;
                }
            }
            if ($said !== false) {
                $found[] = ['sign' => 'called-out'];
            }
        }
        $said = $who !== null && $who->kind === 'program' && !self::hasSure($found) ? Signs::moreThanWords($request->place, $request->query) : null;
        $handsOn = $said === null ? [] : $this->store->get("z-{$who->visitor}") ?? [];
        if (($handsOn['until'] ?? 0) > ($this->now)()) {
            $found[] = ['sign' => $handsOn['sign'], 'about' => $said, 'isPassedOn' => true];
        }
        $marked = $held || $owner ? null : $this->markedAt($headers, $who);
        // Whoever comes with one may sign in anew: somebody else may have used the same computer before them.
        $beginsAnew = $marked !== null && $this->mayBeSignIn($request);
        $marked = $marked !== null && $who !== null && ($beginsAnew || $this->hasSpread($marked['of'], $who)) ? null : $marked;
        $stolen = !$owner && $this->carriesTaken($request, $who);
        $forged = $owner || !$hunting || $isInside || $belief === 'marked' || $belief === 'secret' ? null : $this->forgedIn($request, $who);
        // Held only for what the website refused it, and this may be its sign-in: that is the website's to judge.
        // And whoever is held for nothing but the sign-in that they show may sign in anew: it may have been taken from them, and somebody else did something with it.
        // And whoever is held by a name that somebody else has as well may sign in for the first time.
        $maySignIn = $held && $this->mayBeSignIn($request) && ($this->isHeldLightly($who) || ($byLogin ? !$this->isHeldByName($who, $request) : $this->isSignIn($request) && $this->mayBeSomebodyElse($who) && $this->markedAt($headers, $who) === null));
        // So may whoever comes back from signing in at somebody else's website.
        $maySignIn = $maySignIn || ($held && !$byLogin && Signs::isBackFromSigningIn($request->method, $request->path, $request->query, $headers, self::isAnothersDoing($headers)) && $this->mayBeBack($who) && $this->markedAt($headers, $who) === null);
        // One whose key the website is known to take may send something as well: it asks what is there, and puts in the rest.
        $isKnown = $held && $who->kind === 'program' && ($this->given->isKnown($who->signIn) || $this->shownLately($who)[2]) && $this->mayComeBack($who, $request);
        if ($hunting && !$isInside && $belief !== 'marked' && $belief !== 'secret' && !$stolen && $forged === null && $marked === null && (!$held || $maySignIn || $goesOn || $isKnown) && !self::hasSure($found)) {
            // Only where it may get to the website: what a held visitor sends does not.
            $found = array_merge($found, $this->signsSent($request, $isOwn));
        }
        if (!$held && $belief !== 'marked' && $belief !== 'secret' && $found === [] && $marked === null && !$stolen && $forged === null) {
            // Nothing in what it sent: nearly every request ends here. How the website answers it is looked at afterwards.
            return null;
        }
        if (!$isTest && $vouched && $this->isSearchEngine($address)) {
            // A search engine is shown this website as it is, whatever it asks for.
            $this->leaveAlone = true;
            $this->caught = false;
            return null;
        }
        if ($who !== null) {
            $this->noteFace($who, $headers);
        }
        $opened = !$this->isMeant && Signs::isOpenedLink($request->method, $headers);
        // Whether somebody else may be behind this request, so that it is held against nobody. What a program sends may be
        // somebody else's as well: the server of a website passes on what its visitors typed, all of them under the one name of that server.
        // One with a sign-in that the website goes by may be a partner's system, with a word in it that looks like a trick. Each such
        // request is refused, and only the third says who it is. A payment service calls the website with what a customer wrote. Such a call is
        // refused too, and never held against the service.
        $notItsOwn = function (array $found) use ($who, $opened, $headers, $request, $forged): bool {
            $signs = array_column($found, 'sign');
            if (array_intersect(['tripwire', 'called-out'], $signs) !== [] && !$this->isMeant && ($who === null || $who->kind !== 'program') && self::isAnothersDoing($headers)) {
                // The owner knows their website, and not where else somebody has been. What another website had a browser ask for is not even counted. Nobody has a program do that.
                return true;
            }
            if (in_array('called-out', $signs, true)) {
                // What the website's own code says of somebody needs nothing beside it.
                return $who !== null && $who->shared;
            }
            if ($who !== null && $who->kind === 'program' && (!$who->isByHand || ($forged['isOneOfSeveral'] ?? false)) && $signs !== [] && array_diff($signs, ['forged']) === []) {
                // A front end shows whatever somebody has in their browser. The website never sees it, and that is all.
                return true;
            }
            if (self::isAllSent($found) && $this->isCallback($request)) {
                return true;
            }
            if ($who === null) {
                return $opened || Signs::isBrowsers($headers);
            }
            return $who->shared || (($who->kind !== 'program' || self::mayBePassedOn($found) || $this->isTakenAtItsWord($who, $headers) || $this->isSomebodys($who)) && ($this->isOnlyHandedOn($who, $found, self::about($request, $found, $opened)) || !$this->strikesUp($who, self::about($request, $found, $opened), self::mayBePassedOn($found))));
        };

        $earlier = $held && $this->heldSince($who) !== null;
        if ($belief === 'marked' || $belief === 'secret') {
            $anothers = $notItsOwn([]);
            // Whoever has just touched it is shut out from this very request on, whether or not there is a maze to answer it.
            $shuts = $hunting && !$watching && !$isOwn && !$isTest && ($held || !$anothers);
            $answer = $this->atTheMazes($request, $who, $held, $whole, $watching, $isTest, false, $anothers);
            return $answer ?? ($shuts && !$this->leaveAlone ? $this->shutOut($request, $who, $earlier) : null);
        }
        if (!$hunting || $isInside) {
            return null;
        }
        if ($stolen) {
            $found[] = ['sign' => 'stolen'];
        }
        if ($forged !== null) {
            $found[] = ['sign' => 'forged', 'about' => "token {$forged['mark']}"];
        }
        if ($marked !== null) {
            $found[] = ['sign' => 'marked'];
        }
        $off = Rules::current()->off;
        $found = array_values(array_filter($found, function ($entry) use ($who, $off) {
            return !isset($off[$entry['sign']]) && !($who !== null && isset($entry['header']) && $this->isPlumbing($entry['header'], $who));
        }));
        $odd = array_values(array_filter($found, static function ($entry) {
            return isset(Rules::current()->signs['odd'][$entry['sign']]);
        }));
        $sure = count($odd) < count($found);
        $anothers = $found !== [] && $marked === null && $notItsOwn($found);
        // A person who opened three links with something in them was sent them by nobody. And the third thing that a program hands on is its own as well.
        $third = ($opened || ($who !== null && $who->kind === 'program' && self::mayBePassedOn($found))) && !$anothers && count(array_column($found, 'header')) < count($found);
        $caught = $sure || $third || ($who !== null && !$anothers && $odd !== [] && ($this->addsUp($who, $odd, $request) || $this->isLikeAHunter($headers)));
        if (!$held && !$caught) {
            return null;
        }
        $signs = array_values(array_unique(array_column($found, 'sign')));
        $sent = self::isAllSent($found);
        $certain = $this->isMeant && self::isAnothersDoing($headers);
        if ($watching) {
            // The owner sees on their own website what it would have shut out.
            $who === null || $anothers || $this->note($request, $address, $signs);
            $this->report($request, $address, $anothers ? null : $who, ['held' => false, 'tripped' => $signs, 'watch' => true, 'sent' => $sent, 'certain' => $certain]);
            return null;
        }
        if (!$caught && $found === [] && $maySignIn && $this->isStillRoom('y-' . self::asThemselves($who)->visitor, self::SIGN_INS_WHILE_COUNTED, 0, $this->isOneOfMany($who) ? self::TRIES_OF_MANY : self::HOLD_COUNTED)) {
            $this->isTrying = true;
            return null;
        }
        // The same where it shows a sign-in at an address that the website gives no stranger anything at. Whether that sign-in is right the website says with this very
        // answer, and nobody gets anything by it who could not have had it. So whoever works there is let go before they notice, and so is a system with a key of its own.
        if (!$caught && $found === [] && ($isKnown || ($reads && $this->mayComeBack($who, $request)))) {
            $isRight = !$isKnown && $this->options['isSignedIn'] !== null && ($this->options['isSignedIn'])();
            // Thirty colleagues with the very same browser are thirty, by what each of them shows.
            $as = $who->kind === 'program' ? "y-{$who->visitor}-back" : "y-{$who->visitor}-back-" . Given::inBrief(($who->shows)());
            ['most' => $most, 'atOnce' => $atOnce] = self::COMES_BACK[$who->kind === 'program' ? 'program' : 'person'];
            if (($isKnown || $isRight || $this->isClosed($request)) && $this->isStillRoom($as, $most, $atOnce)) {
                // Here nothing but the website's own answer goes out.
                [$this->plainly, $this->isComingBack] = [false, !$isRight];
                if ($isRight) {
                    // This website says so at once.
                    $this->letIn($request, $who);
                    $this->caught = false;
                }
                return null;
            }
        }
        if ($goesOn && !$caught && $found === []) {
            // Nothing in what it sent. What it is given is looked at like anybody's who is not signed in, and it is given no mark.
            [$this->caught, $this->isGoingOn] = [false, true];
            return null;
        }
        if ($who !== null && !$caught) {
            $this->onShown = function (int $status, string $type) use ($request, $who): void {
                $this->scales->noteGiven([$who->visitor, $who->together], $this->givenWith($request, $who, $status, $type));
                // What is shown in the place of something that was refused is what the website says to whoever only looks.
                $this->noteWorking($request, 'GET', $who, $status, $type);
            };
        }
        $this->caught = true;
        $this->guard($request->place);
        // A held visitor's every sign holds it anew. Where the maze may answer, that is seen to once the website has said that it has nothing there.
        if ($who !== null && !$anothers && $found !== [] && ($sure || !$held || !$this->mayBeTheMazes($request))) {
            $itself = array_diff($signs, ['marked']) !== [];
            if ($itself || $marked === null) {
                $isLight = $who->kind === 'program' && self::mayBePassedOn($found);
                if ($who->kind === 'program' && $this->isHeldLightly($who) && array_diff(array_column($found, 'sign'), ['bare-admin']) === []) {
                    // It asked for a place for staff by its name, and that is all that it did.
                    $this->holdForAsking($who, true);
                } else {
                    $this->hold($who, $isLight ? self::HOLD_COUNTED : null, $isLight);
                }
            } elseif ($who->kind === 'program') {
                // Known again by its mark alone, it is held for what is left of its day, and no longer. A person's
                // browser shows the mark every time: nobody beside them is held for that.
                $this->holdNames($who, max(1, $marked['since'] + self::HOLD - ($this->now)()), false);
            }
            if ($itself) {
                $this->rememberTool($headers);
                $this->note($request, $address, $signs);
            }
        }
        if ($forged !== null && $who !== null && $who->isByHand) {
            // The login that it was made of is held in tools: whoever has it in a browser may be the one whose it is.
            $this->follow([self::asATool($forged['login'] ?: $forged['own'])], self::HOLD);
        }
        // The service is told, and waited for by nobody: the website says all there is to say. Only the
        // owner's own scanner waits: it sees the website as it is, and the service knows whether it is that.
        $names = $anothers && !$held ? null : $who;
        // Whoever is known by what they show was caught before, as somebody else.
        $told = ['held' => true, 'tripped' => $signs === [] && $byLogin && $this->isKnownByLogin($who) ? ['marked'] : $signs, 'sent' => $sent, 'certain' => $certain, 'shows' => $names];
        if (!isset($headers['x-decoy-scanner'])) {
            $this->report($request, $address, $names, $told);
        } elseif (($this->ask($request, $address, $names, $told)['free'] ?? false) === true) {
            $this->isOwners($who);
            return null;
        }
        if ($who !== null && $who->isAhead) {
            // What was fetched ahead is shown once somebody follows that link. A browser doesn't keep what failed: it asks once more then, as whoever it is.
            $outcome = $this->plain(503, '{"error":"service_unavailable"}', [['Content-Type', 'application/json; charset=utf-8'], ['Retry-After', '30']]);
            [$this->handled, $this->leaveAlone] = [true, false];
            return $outcome;
        }
        return $this->shutOut($request, $who, $earlier);
    }

    /** This is the owner's own scanner: it is let go, and shown the website as it is. */
    private function isOwners(?Who $who): void
    {
        $this->leaveAlone = true;
        $this->caught = false;
        if ($who !== null) {
            $this->letGo($who);
        }
    }

    /**
     * A request for one of the maze's own addresses, or for one the website has nothing at that is named like
     * something worth stealing: what the maze says to it, or null where it says nothing.
     */
    private function atTheMazes(Request $request, ?Who $who, bool $held, bool $whole, bool $watching, bool $isTest, bool $lure, bool $anothers): ?Outcome
    {
        [$address] = $this->visitorOf($request);
        if ($who !== null && !$anothers && $this->options['hunt'] !== false) {
            if (!$watching) {
                // A name that is only like something worth stealing may be one that an app was made to ask for, years
                // ago: whoever signs in after that is let go.
                $this->holdForAsking($who, $lure);
                $lure ? $this->scales->noteGiven([$who->visitor, $who->together], $this->givenWith($request, $who, 404, '')) : $this->rememberTool($request->headers);
            }
            $this->note($request, $address, ['bait'], false, $who !== null && !$anothers);
        }
        if (!$this->connected || $request->playedAs !== '') {
            // Without a maze there is nothing to hand out. And a visitor whom the owner has made up is no intruder that the service has to hear of.
            return null;
        }
        $body = '';
        if ($whole && !in_array($request->method, ['GET', 'HEAD'], true) && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) <= 65536) {
            $body = (string) @file_get_contents('php://input', false, null, 0, 65537);
            $body = strlen($body) > 65536 ? '' : $body;
        }
        $answer = $this->ask($request, $address, $anothers && !$held ? null : $who, ['held' => $held, 'tripped' => ['bait'], 'lure' => $lure, 'observe' => false, 'watch' => $watching, 'whole' => $whole], $body);
        if (($answer['free'] ?? false) === true) {
            $this->isOwners($who);
        }
        if (!is_int($answer['status'] ?? null) || ($answer['pass'] ?? false) === true) {
            return null;
        }
        $isProgram = $who === null ? !Signs::isBrowsers($request->headers) && !Signs::isOldBrowsers($request->headers, $request->https) : $who->kind === 'program';
        return $this->fromTheMaze($answer, $request, $watching || $isTest ? null : $who, $whole || ($this->pack()['addresses'][$request->path] ?? '') === 'marked', $isProgram);
    }

    /**
     * Whether the website is asked for by its network address, and not by a name. Whoever does that goes
     * through all numbers there are. What looks like a leak would be written down there under the company's
     * address, in maps of the internet and in reports to its owner.
     */
    private static function isByNumber(Request $request): bool
    {
        return Visitors::isPublic(trim((string) preg_replace('/:\d{1,5}$/D', '', $request->headers['host'] ?? ''), '[]'));
    }

    /** Whether an address is the maze's if the website has nothing there: the service listed it, or it is named like something worth stealing. */
    public function mayBeTheMazes(Request $request): bool
    {
        if ($this->leaveAlone || !$this->plainly || !$this->connected || $this->who === false || Signs::isAskedForByItself($request->path) || (!$this->caught && self::isByNumber($request))) {
            return false;
        }
        if (($this->pack()['addresses'][$request->path] ?? '') === 'ask' && in_array($request->method, self::ASKS_LIKE_A_VISITOR, true)) {
            return true;
        }
        $who = $this->who ?: null;
        return $this->pack()['hunt'] && $this->options['hunt'] !== false && Signs::isLure($request->path) && !$this->isLookedUp($request->place)
            && (($who !== null && $this->isHeld($who, $request)) || !(Signs::carriesSignIn($request->headers) || $this->keyOf($request) !== ''));
    }

    /** The website has said that there is nothing at an address. Null leaves it at "not found". */
    public function nothingThere(Request $request): ?Outcome
    {
        if (!$this->mayBeTheMazes($request)) {
            return null;
        }
        [$pack, $watching] = [$this->pack(), $this->isWatching()];
        $who = $this->who ?: null;
        $held = $who !== null && $this->isHeld($who, $request);
        $lure = ($pack['addresses'][$request->path] ?? '') !== 'ask';
        [$address, $vouched] = $this->visitorOf($request);
        if ($this->isOurOwn($request, $address) || ($vouched && $this->isSearchEngine($address))) {
            return null;
        }
        $anothers = $who === null ? Signs::isBrowsers($request->headers) : $who->shared || ($who->kind !== 'program' && !$this->strikesUp($who, $request->target));
        // Of one that was held already the service was to be told: now it is asked, which says the same.
        $this->afterwards = array_values(array_filter($this->afterwards, static function (array $told): bool {
            return $told[0] !== '/v1/maze';
        }));
        $isPersons = $who === null ? Signs::isBrowsers($request->headers) || Signs::isOldBrowsers($request->headers, $request->https) : $who->kind !== 'program';
        if (!$held && $isPersons && (Signs::carriesSignIn($request->headers) || $this->keyOf($request) !== '')) {
            // Somebody who is signed in may have an old bookmark. The website's own answer goes out to them, and with it whatever it sets anew: only that they went there is noted.
            if ($who !== null && !$anothers && !$watching) {
                $this->holdForAsking($who, $lure);
            }
            $this->note($request, $address, ['bait'], false, $who !== null && !$anothers);
            $this->report($request, $address, $anothers ? null : $who, ['held' => false, 'tripped' => ['bait'], 'lure' => $lure, 'query' => $lure, 'watch' => $watching]);
            return null;
        }
        return $this->atTheMazes($request, $who, $held, false, $watching, false, $lure, $anothers);
    }

    /**
     * How the website answered a request it was left with: only the status is taken. signingIn says
     * "right", "wrong" or "none" where the website says in another way than by its status whether
     * somebody signed in, and wrong stands for the sign-in that was wrong then, where it is known which it
     * was. isSignedIn is whether the website says of whoever asked that they are signed in, isChallenge whether it asks for a sign-in in the words
     * of HTTP, type what kind of thing the answer says that it is, to where it sends its visitor on to, wrongFor what stands for the name that the wrong sign-in was tried for, and
     * said all that stands beside the answer: what the website says with everything, a made-up answer says as well (House.php).
     * For once the visitor has their answer.
     */
    public function answered(Request $request, int $status, array $cookies = [], ?string $signingIn = null, string $wrong = '', bool $isSignedIn = false, bool $isChallenge = false, string $type = '', string $to = '', string $wrongFor = '', array $said = []): void
    {
        [$who, $pack, $watching] = [$this->from, $this->pack(), $this->isWatching()];
        if ($this->handled) {
            // The plugin, or the maze, has answered this one: it says nothing of the website.
            return;
        }
        $isTyped = $signingIn === null && $this->options['kind'] !== 'wordpress' && $request->method === 'POST' && Signs::isSignInAddress($request->place) && $request->hasSent()
            && Logins::typesAPassword($request->headers['content-type'] ?? '', $request->sent(Sent::LOOKED_AT), $request->form()[0] ?? null);
        if ($isTyped && $status < 500) {
            // Where a password was typed the website says in its own way whether it was wrong (Signed.php).
            $signingIn = ($status >= 400 ? in_array($status, [400, 401, 403, 422, 429], true) : ($status >= 300 ? Signed::leadsBack($request->path, $to) : $this->saysNo)) ? 'wrong' : ($status >= 400 ? null : 'right');
        }
        if ($request->isReadOnce() && $this->options['kind'] !== 'wordpress' && ($this->store->get('parses')[self::beganIn()] ?? false) === false) {
            $this->learnWhoParses($status);
        }
        if ($this->leaveAlone || $who === null || $this->options['hunt'] === false || !$pack['hunt'] || $request->method === 'OPTIONS' || (isset($pack['addresses'][$request->path]) && in_array($status, [404, 410], true)) || (!$this->isTrying && $this->isCallback($request) && in_array($signingIn, [null, 'none'], true))) {
            return;
        }
        if ($this->options['kind'] !== 'wordpress' && $status < 500 && !in_array($request->method, ['GET', 'HEAD'], true) && !Signs::carriesSignIn($request->headers)) {
            // How the website answers a stranger who sends something there. Who it was does not matter.
            $this->view->note($request->method, $request->path, $status);
        }
        if ($status === 200 && $request->method === 'GET' && !Signs::carriesSignIn($request->headers)) {
            $this->house->hears($type, $request->path, $who->place, $said);
        }
        $tokens = $this->tokens;
        $this->handedOut($request, $who, $status, $cookies, $type, $to);
        $file = preg_match('~^/(?:_next/static/|static/|assets/|favicon)|\.(?:js|mjs|css|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|eot|mp4|webm|mp3|wasm)$~i', $request->path) === 1;
        if ($file && !Signs::isApi($request->path)) {
            return;
        }
        $this->noteWorking($request, $request->method, $who, $status, $type);
        $signedIn = $signingIn === 'right' || ($signingIn === null && !in_array($request->method, ['GET', 'HEAD'], true) && Signs::isSignedInBy($request->path, $status, $cookies));
        $isSaid = $signingIn !== null && !$isTyped;
        // They go on with something new that they were handed, or with the number that they had as a guest.
        // Whoever comes back from elsewhere is often sent on to the very same page, without what proved it. After a form that would be the page that it was typed on.
        $typedOn = $request->method === 'GET' ? '' : $request->path;
        $isRight = $this->isTrying && $signingIn !== 'wrong' && ($isSaid ? $signingIn === 'right' : Signs::tookSignIn($typedOn, $status, $type, $to) && ($tokens !== [] || Signs::setsALogin($cookies) || ($who->things)() !== []));
        $tries = 'y-' . self::asThemselves($who)->visitor;
        if ($isRight && $this->isStillRoom("$tries-right", self::SIGN_INS_BESIDE)) {
            // The website took what somebody signed in with beside one who is held: the next one there has as many tries again.
            $this->store->forget($tries);
        }
        $signingIn = $signingIn === 'none' ? null : $signingIn;
        $wasHeld = $this->isComingBack || (!$watching && $this->isHeld($who, $request));
        if ($wasHeld) {
            $this->scales->noteGiven([$who->visitor, $who->together], $this->givenWith($request, $who, $status, $type));
        }
        if ($this->isComingBack) {
            $this->cameBack($request, $who, $status);
            if ($status !== 401) {
                return;
            }
            // One made-up sign-in after the other is guessing, also of somebody who is held.
        } elseif ($wasHeld && !$this->isGoingOn) {
            // What a held visitor sends only gets here where it may still sign in. Whoever is only held for what the website refused them is let go, as often in an hour as they may try without that.
            if (($signedIn || $isRight) && $this->isHeldLightly($who) && $this->isStillRoom("$tries-in", self::SIGN_INS_WHILE_COUNTED)) {
                $this->letIn($request, $who);
            }
            return;
        }
        $program = $who->kind === 'program';
        if ($program && $signedIn && !$wasHeld && ($signingIn === 'right' || Signs::isSignIn($request->place))) {
            $this->given->signsIn($who->place, $who->program);
        }
        $shows = $this->isTheirOwn || $wasHeld ? null : $this->noteUse($request, $who, $status, $isSignedIn);
        // Of an ordinary visit nothing is kept. Counting begins with the first answer that turns somebody away.
        $turnedAway = $status >= 400 || $signingIn === 'wrong';
        if (!$program && !$turnedAway && !$this->scales->knows($who->visitor) && !$this->scales->knows($who->crowd)) {
            return;
        }
        [$address, $vouched] = $this->visitorOf($request);
        if ($turnedAway && $vouched && $this->isSearchEngine($address)) {
            return;
        }
        // Forty people who follow a dead link each, from a search or a message, are no hunt. What is wrong with a link is its writer's.
        $deadLink = !$program && ($status === 404 || $status === 410) && !Signs::isApi($request->place) && Signs::isFromElsewhere($request->method, $request->headers);
        if (($signingIn === null || $isTyped) && $wrong === '' && $turnedAway && $request->method === 'POST' && ($isTyped || Signs::isSignIn($request->place))) {
            [$wrong, $wrongFor] = [$this->whichSignIn($request), $this->whoSignsIn($request)];
        }
        // A key may stand in the address, in a header under a name of the website's own, or in what is sent.
        $signIn = Signs::signInMark($request->headers);
        $isInWhatIsSent = $request->method === 'POST' && $signIn === '' && !Signs::isSignIn($request->place) && Signs::showsKeyIn($request->sent(8000));
        $bare = !$isInWhatIsSent && $this->isNobodys($request);
        $hasKey = Signs::carriesKey($request->headers) || (!$bare && $signIn === '');
        $isSystems = $hasKey && $program && !$this->given->hasSignedIn($who->place);
        $asked = [
            'method' => $request->method, 'path' => $request->inShort(), 'bare' => $bare, 'hasKey' => $hasKey, 'isSystems' => $isSystems, 'isProven' => $isSystems && ($this->given->isKnown($who->signIn) || $this->shownLately($who)[2]),
            'isOnAShelf' => in_array($status, [404, 410], true) && $this->isLookedUp($request->place), 'isChallenge' => $isChallenge, 'signIn' => $signIn,
            'mark' => Given::inBrief(($who->shows)()), 'guess' => $status === 401 ? Signs::guessMark($request->headers) : '',
            'isAnApps' => !self::isRunByHand($request) && preg_match('/^basic /i', $request->headers['authorization'] ?? '') !== 1,
            'gives' => $wasHeld ? null : $this->givenWith($request, $who, $status, $type),
            'suspect' => ($program && $this->isLikeAHunter($request->headers)) || $this->isFromBefore($who->visitor) || $this->isFromBefore($program ? $who->network : $who->crowd),
            'part' => !$program && Signs::isPartOfAPage($request->headers), 'isShown' => !$program && $status >= 400 && (Signs::isPartOfAPage($request->headers) || Signs::isFetchedAhead($request->headers) || (in_array($status, [404, 410], true) && Signs::isAScripts($request->headers))), 'signingIn' => $signingIn, 'wrong' => $wrong, 'named' => $wrongFor, 'shows' => $shows,
            'beside' => function () use ($who): array {
                return $this->whatIsShown($who);
            },
        ];
        $counted = $this->harvests($request, $who, $asked, $status);
        if ($counted !== '') {
            // One person's record after another, all with one sign-in.
            $watching || array_map([$this, 'guard'], $this->scales->servedAt($counted));
            $this->holdLogins($request, $address, $who, 'harvest', [$counted => $who->signedIn]);
            $this->scales->forget($counted);
            return;
        }
        $several = $program ? $this->severalIn($request, $who, $status) : [];
        if ($several !== []) {
            // It asks as one person for what it was given as another.
            $isHeld = $this->holdLogins($request, $address, $who, 'accounts', $several);
            $this->hands->forget($who->program, $isHeld ? 0 : self::HOLD_COUNTED);
            if ($isHeld) {
                return;
            }
        }
        // Once for the name it goes by, and once for all of its kind at its address: a hunt that is spread over many names is one hunt.
        $byName = $who->shared ? null : $this->scales->answered($who->visitor, ['isOnes' => true] + $asked, $status, $who->network, $program ? 'enough' : 'people');
        $isTool = Signs::isTool($request->headers);
        if ($shows !== null && $signIn !== '' && $this->given->shows($who->program, $shows, $this->scales->shownBy($who->visitor), $isTool)) {
            // So that every copy of the plugin knows it.
            $this->tellOfDoor(['relay' => $who->program]);
        }
        if ($isTool && $signIn !== '' && ($shows[1] ?? false) && $this->given->shows($who->look, $shows, [], true)) {
            // One that asks on behalf of many may do so from another place every time: then only how it looks says so.
            $this->tellOfDoor(['relay' => $who->look]);
        }
        // Five customers who each look up two records that are not there are no walk through ten: taken together, a record counts as the address it is at.
        $together = $deadLink ? null : $this->scales->answered($who->together, ['part' => true, 'shows' => null] + $asked, $status, $who->network, $program && $who->address !== '' ? 'enough' : 'people');
        $isAway = $this->scales->turnsAway($asked, $status, $program ? 'enough' : 'people');
        if (!$program) {
            $this->noteFace($who, $request->headers, !$deadLink && $isAway);
        }
        // Whoever was answered as they should be has no part in what the others there were refused.
        $sign = $byName ?? ($isAway ? $together : null);
        if ($sign === null || isset(Rules::current()->off[$sign])) {
            return;
        }
        $itsName = $byName === null ? $who->together : $who->visitor;
        $grounds = $this->scales->groundsOf($itsName);
        if ($grounds !== null && !$this->scales->stillAddsUp($grounds)) {
            // By what is known now it was the website's doing: it was broken for some minutes, and is not any more.
            $this->scales->countAfresh($itsName);
            return;
        }
        if ($watching) {
            $this->scales->forget($who->visitor);
            $this->scales->forget($who->together);
        } else {
            $ground = $grounds === null ? null : [
                'of' => $itsName, 'goesBy' => $grounds, 'isForMissing' => in_array($sign, ['walked', 'census'], true),
                'isForNames' => $sign === 'walked' || ($sign === 'census' && Signs::isShownToAll($request->place)), 'shown' => $this->scales->refusedWith($itsName), 'beside' => $this->scales->besideOf($itsName),
            ];
            [$this->isGuessing, $this->isOfMany] = [$sign === 'sign-in', $sign === 'many-names'];
            $this->hold($who, self::HOLD_COUNTED, in_array($sign, self::LIGHT, true), $ground);
            if ($byName === null) {
                $this->holdName($program ? $who->network : $who->crowd, $who, $program ? self::HOLD_NEARBY : self::HOLD_COUNTED, true, $ground);
            }
            $this->scales->countAfresh($itsName);
            if ($byName !== null && !$program) {
                // What one person is held for by the name of their browser counts against nobody beside them: the next in that office who follows one dead link did nothing.
                $this->scales->countAfresh($who->crowd);
            }
        }
        $this->note($request, $address, [$sign]);
        $this->report($request, $address, $who, ['held' => !$watching, 'tripped' => [$sign], 'watch' => $watching]);
    }

    /**
     * Notes what the website handed out with an answer. Whoever signs in says their name at an address for that. What somebody is given at the other addresses that have to do with it, another
     * token say, may be for somebody else. Where the website itself knows since when somebody is signed in nothing is written down.
     */
    private function handedOut(Request $request, Who $who, int $status, array $cookies, string $type, string $to): void
    {
        [$said, $this->tokens] = [$this->tokens, []];
        $signsIn = !in_array($request->method, ['GET', 'HEAD'], true) && Signs::isSignInAddress($request->place) && Signs::isSignedInBy($request->path, $status, $cookies);
        if ($this->options['signedInSince'] !== null || (!$signsIn && $cookies === [] && $said === [])) {
            return;
        }
        $things = ($who->things)();
        $isIn = Signs::tookSignIn($request->path, $status, $type, $to);
        // Whoever is signed in already may be putting somebody else on the list, and their own cookie comes along with every answer.
        $isNew = !$signsIn && $isIn && ($said !== [] || Signs::setsALogin($cookies)) && $this->signsUp($request) && $this->logins->signInOf($things) === null;
        $signsIn = $signsIn || $isNew;
        $out = array_merge($this->logins->setBy($cookies, $signsIn), $said);
        // A website that hands out another one with every page a person reads would have it written down each time.
        $this->ownTokens->makes(array_column($out, 'token'), true, $signsIn || $said !== [] || Signs::isTool($request->headers));
        if (!$signsIn) {
            $out === [] || $this->logins->handsOut($things, $out, Signs::isTool($request->headers));
            return;
        }
        $name = $isNew || Signs::isSignIn($request->place) ? Logins::nameTyped($request->headers['content-type'] ?? '', $request->hasSent() ? $request->sent(Sent::LOOKED_AT) : '', $request->form()[0] ?? null) : '';
        $whose = $name !== '' && Signs::isOnesOwnTool($request->headers) ? substr($this->digest('whose', "$this->siteKey:" . strtolower($name)), 0, 16) : '';
        // That they are somebody else than whoever is held nobody can say of somebody who made an account just now.
        $this->logins->signsIn($things, $out, $name !== '', $isIn && !$isNew, $whose);
    }

    /** Whether somebody makes an account for themselves, with a name and a password. Many a website signs them in with that at once. */
    private function signsUp(Request $request): bool
    {
        return $request->method === 'POST' && Signs::isSignUp($request->place) && $request->hasSent() && Logins::typesAPassword($request->headers['content-type'] ?? '', $request->sent(Sent::LOOKED_AT), $request->form()[0] ?? null);
    }

    /** Whether somebody signs in with a request, by the address that it goes to or by what this kind of website knows of it. */
    private function isSignIn(Request $request): bool
    {
        return Signs::isSignInAddress($request->place) || ($this->options['isSignIn'] !== null && ($this->options['isSignIn'])($request));
    }

    /** Whether something that is sent may be one: it goes to an address for that, or it comes from somebody who carries none. */
    private function mayBeSignIn(Request $request): bool
    {
        return Signs::mayBeSignIn($request->method, $request->path, $request->headers) || (!in_array($request->method, ['GET', 'HEAD'], true) && $this->isSignIn($request));
    }

    /** Notes the cookie that PHP's own sessions go by here: PHP draws another one for each browser. */
    public function hasSessionsAs(string $name): void
    {
        $this->logins->isPhps($name);
    }

    /** A few letters that stand for the sign-in that somebody tried. None where nobody can see all of it: then each is another one. */
    private function whichSignIn(Request $request): string
    {
        [$typed, $form] = [$request->sent(Sent::LOOKED_AT), $request->form()[0] ?? null];
        return $typed === '' || strlen($typed) >= Sent::LOOKED_AT ? '' : substr(hash_hmac('sha256', "sign-in\n" . Sent::triedIn($typed, $form), $this->siteKey), 0, 8);
    }

    /** What stands for the name that somebody typed who signs in, or "" where none was said. It begins with a question mark where it may be something else (Logins::signsInAs). */
    private function whoSignsIn(Request $request): string
    {
        $whose = Logins::signsInAs($request->headers['content-type'] ?? '', $request->sent(Sent::LOOKED_AT), $request->form()[0] ?? null);
        return $whose === '' ? '' : ($whose[0] === '?' ? '?' : '') . substr(hash_hmac('sha256', "name\n$whose", $this->siteKey), 0, 8);
    }

    // ---- what the website gives to whom

    /** Whether this website only watches, by its owner's word here or on their private page. */
    public function isWatching(): bool
    {
        return $this->options['hunt'] === 'watch' || $this->pack()['watch'];
    }

    /** Begins the first day, in which it is learnt which programs are the website's own, where it has not begun yet. */
    public function begins(): void
    {
        $this->given->begin();
    }

    /** @return array<string, string> For the owner's page: the addresses that give people's details, or a key, to whoever asks, and who is given them (Given::doorsNow). */
    public function doorsNow(): array
    {
        return $this->given->doorsNow();
    }

    /** Whether an address is one a program talks to and a person does not go to. */
    private function isApi(string $address): bool
    {
        foreach ($this->options['api'] as $place) {
            if (strpos("$address/", $place) !== false) {
                return true;
            }
        }
        return Signs::isApi($address);
    }

    /** Whether it is certain that a request does not say who sent it. What the host adds to every request says nothing of that. */
    private function isNobodys(Request $request): bool
    {
        return Signs::isNobodys(array_diff_key($request->headers, array_flip($this->options['hostsHeaders'])), $request->query);
    }

    /** What stands for a key that only this website would know for one, by where it stands (Signs::keyMark). What the host adds to every request is none. */
    private function keyOf(Request $request): string
    {
        return Signs::keyMark(array_diff_key($request->headers, array_flip($this->options['hostsHeaders'])), $request->query);
    }

    /**
     * The folder and the name of one of many things that an address may be of (Signs::shelfOf). In WordPress's API what stands right behind a version is not one of many:
     * there such a word is what somebody tries.
     *
     * @return array{0: string, 1: string}|null
     */
    private function shelfOf(string $place): ?array
    {
        $thing = Signs::shelfOf($place, $this->options['folders']);
        $isRoute = $thing !== null && $this->options['kind'] === 'wordpress' && $this->isApi($place) && preg_match('~/(?:v\d[\w.-]*|\d+(?:\.\d+)+)/[^/]~', $thing[0]) !== 1;
        return $isRoute ? null : $thing;
    }

    /** Whether an address is that of one thing among many that anybody is given: "/blog/admin", of a website whose front end asks for whatever name it is asked for. */
    private function isLookedUp(string $place): bool
    {
        $thing = $this->shelfOf($place);
        return $thing !== null && $this->given->isAShelf($thing[0]);
    }

    /** Whether a request is a program's that a person runs by hand, and says nothing of what a browser says. */
    private static function isRunByHand(Request $request): bool
    {
        return Signs::isTool($request->headers) && !Signs::isBrowsers($request->headers);
    }

    /** An address with the names of what it was asked with: what one of its answers holds says something of the others. */
    private static function whatIsAsked(string $address, string $query): string
    {
        $names = array_unique(array_map(static function (string $field): string {
            return urldecode(explode('=', $field, 2)[0]);
        }, $query === '' ? [] : explode('&', $query)));
        sort($names, SORT_STRING);
        return "$address?" . implode('&', $names);
    }

    /** Tells the service of one of the website's addresses, or of a server of its own, where it knows what that means. The same is not told again for an hour. */
    private function tellOfDoor(array $door): void
    {
        $name = 'v-' . substr(hash('sha256', serialize($door)), 0, 20);
        if ($this->connected && $this->pack()['doors'] !== null && $this->store->get($name) === null) {
            $this->store->put($name, [true], self::HOLD_COUNTED);
            $this->afterwards[] = ['/v1/door', $door];
        }
    }

    /** Puts an address on guard, where the website gives something at it: something that hunts was there. */
    private function guard(string $served): void
    {
        $address = Signs::doorNamed($served);
        if ($this->isApi($address) && ($this->given->isThere($address) || $this->given->isOpen($address)) && $this->given->guard($address)) {
            $this->tellOfDoor(['door' => $address, 'guard' => true]);
        }
    }

    /**
     * Notes how an address is used: by how the website answered somebody who read something there. isSignedIn is whether the website
     * itself says that they are signed in. It returns what stands for the sign-in, or the key, that a program showed and was not turned away for,
     * whether the website knows it, and whether it was answered where the website does not answer everybody. Null where there is none.
     *
     * @return array{0: string, 1: bool, 2: bool}|null
     */
    private function noteUse(Request $request, Who $who, int $status, bool $isSignedIn): ?array
    {
        if ($request->method !== 'GET') {
            // Somebody may have signed in just now, and show what they showed as a guest.
            $status < 400 && $this->given->hears(Signs::signInMark($request->headers));
            return null;
        }
        $thing = $status === 200 ? $this->shelfOf($request->inShort()) : null;
        if ($thing !== null && Signs::isOneOfMany($thing[1]) && !$this->given->isAShelf($thing[0]) && $this->isNobodys($request)) {
            $this->given->putsOn(...$thing);
        }
        if (!$this->isApi($request->place) && preg_match(Rules::current()->leaks['peoples'], $request->place) !== 1) {
            return null;
        }
        [$address, $isGiven, $isProgram] = [Signs::doorNamed($request->inShort()), $status >= 200 && $status < 300, $who->kind === 'program'];
        [$what, $signIn, $shows, $how] = [self::whatIsAsked($address, $request->query), Signs::signInMark($request->headers), null, ''];
        // What everybody is given says nothing of a sign-in: anybody can write one down.
        $isEverybodys = $isProgram && $isGiven && $this->given->isGivenAnybody($address, $what);
        if ($signIn === '') {
            [$isNobody, $key] = [$this->isNobodys($request), $this->keyOf($request)];
            if ($status === 401 || $status === 403) {
                $this->given->refuses($address, $what);
            } elseif ($isGiven && $key !== '') {
                $isTaken = $this->given->takes($address, $what, $key, $this->isWrittenDown($request, $who));
                $shows = $isProgram ? [Given::inBrief($key), $isTaken, !$isEverybodys] : null;
            } elseif ($isGiven && $isNobody) {
                $this->given->givesAnybody($address, $what);
            }
            $how = $isProgram || !$isNobody ? '' : 'not signed in';
        } elseif ($status === 401) {
            $this->given->turnsAway($signIn);
        } elseif ($isProgram && $status !== 403) {
            $shows = [Given::inBrief($signIn), $isGiven && $this->given->takes($address, $what, $signIn, $this->isWrittenDown($request, $who), $isSignedIn), $isGiven && !$isEverybodys];
            if ($shows[1] && $who->isByHand && Tokens::mayBeIn($request->headers)) {
                $this->ownTokens->makes($this->logins->tokensIn($request->headers), false);
            }
        } elseif ($isGiven && $this->given->takes($address, $what, $signIn, false, $isSignedIn)) {
            // Of a person's sign-in nothing is noted.
            $how = 'signed in';
        }
        if ($shows !== null && $isGiven && $who->signedIn !== '' && Signs::isTool($request->headers)) {
            $this->given->answersTo($who->signedIn, $isEverybodys);
        }
        if ($isGiven) {
            $this->given->gave($address, $how, $who->network);
        }
        return $shows;
    }

    /** Whether it is written down that the website knows somebody's sign-in: of a tool, that asks for nobody but itself. */
    private function isWrittenDown(Request $request, ?Who $who): bool
    {
        return Signs::isTool($request->headers) && !$this->given->isRelay($who->program ?? '');
    }

    /**
     * Whether the website goes by the sign-in that a program shows, as far as anybody can tell. Of a tool that is written down. Of an app, which is
     * somebody's own, and of whoever a server asks for nothing is: they are taken at their word, as a person in a browser is, unless the
     * website said no to it within the last hour.
     */
    private function isTakenAtItsWord(Who $who, array $headers): bool
    {
        return $this->given->isKnown($who->signIn) || ($who->signIn !== '' && !$this->given->isUnknown($who->signIn) && (!Signs::isTool($headers) || $this->given->isRelay($who->program)));
    }

    /**
     * Whether a tool that a person runs by hand was given one record more now with one sign-in, at an address that is named like people's business, than a person has: few,
     * where somebody has signed in with it by name and password. That one is a person, and a person has a handful of orders. A system has a key of its own, or
     * fetches a token with one, and is given as many as it likes. So is a server that asks on behalf of many, each of whom looks through what is theirs. And so is every program but
     * those that a person runs by hand: a front end may have one customer who works through twenty orders, and a shop four tills.
     *
     * What they are counted by is the sign-in, wherever it comes from, or else what the tool shows at its address, and not whose account that is. Several people may have one, and whoever had
     * their password stolen has a script of their own.
     *
     * @return string What it was counted by, and nothing where it was not given too many.
     */
    private function harvests(Request $request, Who $who, array $asked, int $status): string
    {
        $rules = Rules::current();
        if ($who->signedIn === '' || $status < 200 || $status >= 300 || !$who->isByHand || preg_match($rules->leaks['peoples'], $request->place) !== 1 || $this->given->isRelay($who->look)) {
            return '';
        }
        // The sign-in itself says so wherever it is shown, once the website was seen to hand it out for a name and a password.
        $names = $this->logins->heldBy(($who->things)());
        if ($names === [] && !$this->given->hasSignedIn($who->place, $who->program)) {
            return '';
        }
        $most = $this->given->isGuarded(Signs::doorNamed($request->place)) ? (int) ceil($rules->enough['records'] / 3) : $rules->enough['records'];
        $name = $names === [] ? $who->signedIn : self::asATool($names[0]);
        return $this->scales->answered($name, ['mostGiven' => $most, 'shows' => null, 'gives' => null] + $asked, $status, $who->network, 'enough') === 'harvest' ? $name : '';
    }

    /**
     * Several people's logins that one tool shows, once it has asked with one of them for enough of what it was given with another (Hands.php).
     *
     * @return array<string, string> By what each is counted, what the program is called that shows it.
     */
    private function severalIn(Request $request, Who $who, int $status): array
    {
        $id = !$who->isByHand || isset(Rules::current()->off['accounts']) ? '' : $this->logins->heldBy(($who->things)())[0] ?? '';
        $whose = $id === '' ? '' : ($this->options['signedInAs'] === null ? $this->logins->whoseIs($id) : ($this->options['signedInAs'])());
        if ($whose === '') {
            return [];
        }
        $several = $this->hands->answered($who->program, $request, ['id' => $id, 'whose' => $whose, 'name' => $who->signedIn ?: $who->visitor], $status);
        return array_combine(array_map(static function ($one): string {
            return self::asATool((string) $one);
        }, array_keys($several)), $several);
    }

    /**
     * Holds logins for what a tool did with them: for tools, wherever they are shown, and nobody else who comes by the same way. The service is told of the one that was shown last.
     *
     * @param array<string, string> $logins by what each is counted, the plugin's own name for the program that shows it
     * @return bool Whether they are held: not where the website only watches, or the sign is only noted (Rules.php). Then the service is given no name for whoever showed it.
     */
    private function holdLogins(Request $request, string $address, Who $who, string $sign, array $logins): bool
    {
        $isNoted = isset(Rules::current()->noted[$sign]);
        $watching = $isNoted || $this->isWatching();
        foreach ($watching ? [] : $logins as $counted => $name) {
            $this->follow(array_diff([(string) $counted], [$name]), self::HOLD_COUNTED);
            $this->holdName($name, $who, self::HOLD_COUNTED, false);
        }
        $walker = clone $who;
        [$walker->visitor, $walker->address] = [$who->signedIn ?: $who->visitor, ''];
        $this->note($request, $address, [$sign], $isNoted);
        $this->report($request, $address, $isNoted ? null : $walker, ['held' => !$watching, 'tripped' => [$sign], 'watch' => $watching]);
        return !$watching;
    }

    /**
     * The plugin's own name for a program at an address, the same as the JavaScript plugin's, and the first word of what it calls
     * itself. Both empty for anything that nobody runs by hand. One that shows no sign-in is another one than the same with it: a system
     * of the website's own that has a key opens nothing to whoever only looks like it. And one that was brought up to date is not.
     */
    private function callerAt(Request $request, string $address): array
    {
        return !self::isRunByHand($request) ? ['', ''] : [
            substr($this->digest('caller', "$this->siteKey:$address\n" . preg_replace('/\d+(?:\.\d+)*/', '#', Signs::looksOfTool($request->headers)) . ($this->showsSignIn($request) ? "\nsigned in" : '')), 0, 16),
            substr((preg_split('~[\s/]~', $request->headers['user-agent'] ?? '') ?: [''])[0], 0, 40),
        ];
    }

    /** Whether somebody shows a sign-in that the website has not said no to within the last hour. */
    private function showsSignIn(Request $request): bool
    {
        return !$this->isNobodys($request) && !$this->given->isUnknown(Signs::signInMark($request->headers));
    }

    /**
     * Whether what the website answers to this request is looked at before it goes out (Outgoing.php). It is where its sender is not
     * signed in, for certain, and what they ask for is data: whoever is signed in is given what is theirs.
     */
    public function isDue(Request $request): bool
    {
        if ($this->maySayToken($request)) {
            return true;
        }
        $reads = $request->method === 'GET' || ($request->method === 'POST' && preg_match(Rules::current()->leaks['asks'], $request->place) === 1);
        if (!$reads || !$this->isOpen || $this->leaveAlone || ($this->caught && !$this->isTrying) || $this->handled || !Leaks::mayHoldLoot($request->place, $this->isApi($request->place)) || $this->isCallback($request)) {
            return false;
        }
        [$address, $byHand, $isNobody] = [Signs::doorNamed($request->place), self::isRunByHand($request), !$this->showsSignIn($request)];
        if (!$isNobody && $byHand && $request->method === 'GET' && $this->given->isOpen($address)) {
            // Where an address gives such things to whoever asks, showing a sign-in says nothing: anybody can write one. A person in
            // a browser is taken at their word, and so is a server of the website's own that asks on behalf of many whom it knows. And where
            // all questions go to one address, that somebody was given an answer to one says nothing of the others.
            $isNobody = !$this->given->isKnown(Signs::signInMark($request->headers)) && !$this->given->isVouchedFor($this->from->program ?? '');
            if (!$isNobody) {
                [$caller, $tool] = $this->callerAt($request, $address);
                $this->given->comesBy($caller, $this->from->network ?? '');
                $this->tellOfDoor(['door' => $address, 'gives' => 'people', 'kept' => false, 'caller' => $caller, 'tool' => $tool]);
            }
        }
        $what = self::whatIsAsked($address, $request->query);
        if (!$isNobody || !$this->given->isToBeLookedAt($address, $what, $byHand)) {
            return false;
        }
        $this->isNew = !$byHand && Signs::isAListOfPeople($request->place) && $this->given->isNew($address, $what);
        return true;
    }

    /** Whether the answer to a request may say a token: to a sign-in, to whoever comes for another one, or to somebody who makes an account. It goes out at once, whatever comes of that. */
    private function maySayToken(Request $request): bool
    {
        return $request->method === 'POST' && $this->isOpen && !$this->leaveAlone && !$this->handled && (!$this->caught || $this->isTrying) && $this->options['kind'] !== 'wordpress' && (Signs::isSignInAddress($request->place) || $this->signsUp($request));
    }

    /** Whether somebody may be signing in with a request: what it is answered with is read then, and a page as well. */
    public function isSigningIn(Request $request): bool
    {
        return Signs::isSignInAddress($request->place) && $this->maySayToken($request);
    }

    /**
     * Whether it is only to be known what the website answers to such a request: then it goes out at once, and is looked at beside it. So it is with a person's
     * browser, and with an app, but where nobody is given anything who is not signed in, or ever was.
     */
    public function isSample(Request $request): bool
    {
        return $this->maySayToken($request) || !self::isRunByHand($request) && !$this->isNew && !$this->given->isWatched(Signs::doorNamed($request->place));
    }

    /**
     * What of the website's answer to such a request is for nobody who is not signed in, "keys" or "people", where it is kept back
     * from this one: then nothing of it may go out. Null where it may. host is the website's own name, isOut whether it is out already, and isSignedIn whether
     * the website itself says of whoever asked that they are signed in.
     */
    public function keepsBack(Request $request, string $type, string $text, string $host, bool $isOut = false, bool $isSignedIn = false): ?string
    {
        if ($this->maySayToken($request)) {
            [$this->tokens, $this->saysNo] = [$this->logins->saidBy($type, $text), Signed::saysItWasWrong($type, $text)];
            return null;
        }
        $address = Signs::doorNamed($request->place);
        [$what, $signIn, $showsSignIn] = [self::whatIsAsked($address, $request->query), Signs::signInMark($request->headers), $this->showsSignIn($request)];
        // What somebody asked with is theirs: an order that they name with their mail address, in the address or in what they sent.
        $said = $request->query . "\n" . ($request->hasSent() ? $request->sent(Sent::LOOKED_AT) : '');
        // A form writes a space as "+", and JSON a "+" as it is.
        $asked = rawurldecode($said . "\n" . strtr($said, '+', ' '));
        $loot = Leaks::lootIn($request->place, $type, $text, $host, $asked, Signs::wasToldOf($request->place, $request->query));
        if ($loot === null || $loot === 'theirs') {
            $this->isTheirOwn = $loot === 'theirs';
            $this->isTheirOwn || $this->given->isClean($what);
            return null;
        }
        [$from, $vouched] = $this->visitorOf($request);
        if ($vouched && $this->isSearchEngine($from)) {
            return null;
        }
        if ($showsSignIn && $signIn !== '' && $this->given->takes($address, $what, $signIn, $this->isWrittenDown($request, $this->from))) {
            // Whoever shows nothing is turned away when they ask for this. This one was not: the website knows them.
            return null;
        }
        if ($signIn !== '' && !$showsSignIn && ($isSignedIn || $this->isClosed($request))) {
            // The website turned that sign-in away somewhere, or was broken for a moment. Here it takes it: a stranger gets nothing.
            $this->given->takes($address, $what, $signIn, $this->isWrittenDown($request, $this->from), true);
            return null;
        }
        [$caller, $tool] = $this->callerAt($request, $address);
        // Only a list that tells of more people than one is shut first.
        $isShutFirst = $this->isNew && ($loot === 'keys' || Leaks::tellsOfSeveral($text, $host, $asked));
        // Where a server in front hides who comes all of them look like one. That people are given something there hour after hour says as much as three of them.
        $hour = $caller === '' && $this->pack()['hidesVisitors'] ? substr($this->digest('address', "$this->siteKey:hour " . intdiv(($this->now)(), 3600)), 0, 16) : '';
        $isKept = $this->given->keeps($address, $caller !== '', $isShutFirst, $showsSignIn, $caller, $this->from->network ?? $hour) && !$isOut && !$this->isWatching();
        $this->tellOfDoor(['door' => $address, 'gives' => $loot, 'kept' => $isKept, 'caller' => $caller, 'tool' => $tool]);
        if ($isKept && $isShutFirst && $this->given->tell($address)) {
            // Whoever has just put up a page like that looks for the fault in their own code.
            $sets = $this->options['because'];
            ($this->options['warn'])("Cantic Maze keeps back what your website gives at $address to somebody who is not signed in: " . ($loot === 'keys' ? 'a key that opens something' : "people's details") . '. In a week nobody in a browser was given any there, so it looks forgotten. If it is meant for everybody, ' . ($this->connected ? 'say so on your private page' : ($sets === null ? 'press "This is public" beside it under Settings, Cantic Maze' : $sets->toSet("CANTIC_NEVER=$address", "'never' => ['$address']"))) . '.');
        }
        if (!$isKept) {
            if ($caller === '' && $this->given->isForEverybody($address)) {
                // It is known now what it gives, and that it is there for all. One more is looked at in an hour.
                $this->given->isClean($what);
            }
            return null;
        }
        // From here on the plugin answers this one: it says nothing of the website.
        $this->handled = true;
        // One that shows a sign-in may be a server of the website's own, with a visitor whose sign-in has run out: it is only told to sign in.
        // And an app that nobody is signed in to may be a thousand people's, all of whom come from one address.
        $who = $this->from !== null && $this->from->kind === 'program' && $caller !== '' && $this->isNobodys($request) ? $this->from : null;
        if ($who !== null) {
            // Whoever comes next, and by whatever name, will go for the same.
            $this->guard($request->place);
            $this->hold($who, self::HOLD_COUNTED, true);
            $this->rememberTool($request->headers);
            $this->note($request, $from, ['loot']);
        }
        $this->report($request, $from, $who, ['held' => true, 'tripped' => ['loot']]);
        return $loot;
    }

    /** A line of a robots.txt. Many a script does not say what kind of file it makes, and then PHP says that it is a page. */
    private const OF_ROBOTS = '/^[ \t]*(?:user-agent|disallow|allow|sitemap)[ \t]*:/im';

    /**
     * Whether what a website says at /robots.txt is one. A website that answers every address with its first page has none, and nor has an API that says something of its
     * own at each.
     */
    public static function isRobots(string $text, string $type): bool
    {
        return strncasecmp($type, 'text/plain', 10) === 0 || (strncmp(ltrim($text), '<', 1) !== 0 && preg_match(self::OF_ROBOTS, $text) === 1);
    }

    /** The website's robots.txt with one of the maze's own addresses in it, which only something that hunts goes to. */
    public function robots(string $original): string
    {
        return self::withRules($original, $this->pack()['robots']);
    }

    /**
     * A robots.txt with a few more addresses that nobody is to go to, the way whoever wrote it would add
     * them: under what it says to everybody, after the last line of that. Where it says nothing to
     * everybody, that is added at its end. An address that is in it already is not named twice.
     *
     * @param string[] $paths
     */
    public static function withRules(string $original, array $paths): string
    {
        $lines = preg_split('/\r?\n/', $original) ?: [''];
        $newline = strpos($original, "\r\n") !== false ? "\r\n" : "\n";
        $isRule = '/^\s*(?:dis)?allow\s*:/i';
        $has = array_map(static function ($line) {
            return trim(explode('#', explode(':', $line, 2)[1])[0]);
        }, preg_grep($isRule, $lines) ?: []);
        $added = array_map(static function ($path) {
            return "Disallow: $path";
        }, array_values(array_diff($paths, $has)));
        if ($added === []) {
            return $original;
        }
        [$last, $isForAll, $isNaming] = [-1, false, false];
        foreach ($lines as $at => $line) {
            if (preg_match('/^\s*user-agent\s*:\s*([^#]*)/i', $line, $named) === 1) {
                // Several names in a row are told the same.
                $isForAll = trim($named[1]) === '*' || ($isNaming && $isForAll);
                $isNaming = true;
                $last = $isForAll && $last < 0 ? $at : $last;
            } elseif (preg_match($isRule, $line) === 1) {
                $isNaming = false;
                $last = $isForAll ? $at : $last;
            }
        }
        if ($last < 0) {
            $base = rtrim($original);
            return implode($newline, array_merge($base === '' ? [] : [$base, ''], ['User-agent: *'], $added, ['']));
        }
        array_splice($lines, $last + 1, 0, $added);
        $text = implode($newline, $lines);
        return substr($text, -1) === "\n" ? $text : $text . $newline;
    }

    /**
     * Whether somebody is held for nothing but wrong sign-ins for many different names, as far as is known here. Another copy of the plugin only says that it holds somebody for little. In a browser
     * that may be an office with a broken login, and nobody gains anything by it: as many wrong ones from there, and a few more, would lock out nobody.
     */
    private function isOneOfMany(Who $who): bool
    {
        $names = $this->namesHere($who);
        $here = array_filter(array_map([$this, 'holdOf'], $names));
        $isLightElsewhere = $who->kind !== 'program' && array_intersect_key(array_flip($names), $this->pack()['light']) !== [] && $this->isHeldLightly($who);
        return $here === [] ? $isLightElsewhere : count(array_column($here, 'isOfMany')) === count($here);
    }

    /** Counts under a name what a visitor may do so many times in an hour, or within so many seconds, and says whether this is one of them. What a page asks for all at once, within atOnce seconds, is one try. */
    private function isStillRoom(string $name, int $most, int $atOnce = 0, int $within = self::HOLD_COUNTED): bool
    {
        $now = ($this->now)();
        $tried = $this->store->change($name, static function (array $kept) use ($now, $atOnce, $within) {
            $kept = $now - ($kept['since'] ?? 0) < $within ? $kept : ['since' => $now, 'count' => 0];
            return $now - ($kept['last'] ?? 0) < $atOnce ? $kept : ['count' => $kept['count'] + 1, 'last' => $now] + $kept;
        }, self::HOLD_COUNTED);
        return $tried['count'] <= $most;
    }

    private function rememberTool(array $headers): void
    {
        $mark = Signs::toolMark($headers);
        if ($mark !== '') {
            $this->store->put('a-' . substr(hash('sha256', $mark), 0, 16), [true], 7200);
        }
    }

    private function isLikeAHunter(array $headers): bool
    {
        $mark = Signs::toolMark($headers);
        return $mark !== '' && $this->store->get('a-' . substr(hash('sha256', $mark), 0, 16)) !== null;
    }

    // ---- what is told, and what comes back

    /**
     * Writes down for the owner, on their own website, what was caught: the last few dozen. Whoever goes on with the same thing stays one line, with how often it
     * was and where it began, or somebody in the maze would soon be all there is to see. With isNoted it is a sign that nobody is held for yet. isTheirs is whether it is held against
     * whoever sent it: only then the website's log says so as well, where there is nothing else that does.
     */
    private function note(Request $request, string $address, array $signs, bool $isNoted = false, bool $isTheirs = true): void
    {
        $now = ($this->now)();
        $entry = ['at' => $now, 'from' => $address, 'name' => substr($request->headers['user-agent'] ?? '', 0, 120), 'path' => substr($request->path, 0, 160), 'signs' => $signs] + ($isNoted ? ['noted' => true] : []);
        $this->store->change('caught', static function (array $kept) use ($entry, $now) {
            foreach ($kept as $place => $one) {
                if (array_diff_key($one, ['at' => 0, 'path' => 0, 'times' => 0]) == array_diff_key($entry, ['at' => 0, 'path' => 0])) {
                    $entry = ['path' => $one['path'], 'times' => ($one['times'] ?? 1) + 1] + $entry;
                    unset($kept[$place]);
                    break;
                }
            }
            array_unshift($kept, $entry);
            return array_slice(self::lately($kept, $now), 0, 50);
        }, self::CAUGHT_FOR);
        if ($this->options['street'] !== null && $this->heldFor > 0 && $address === $request->connected && !$this->isWatching()) {
            $this->options['street']->caught($address, $this->heldFor);
        }
        if ($this->options['because'] !== null && $isTheirs && $signs !== []) {
            // Of what they asked for it says as much as the service would be told, and nothing that opens a door.
            $about = [$address, $request->headers['user-agent'] ?? '', $signs[0], Signs::pathWithoutSecrets($request->path)];
            if ($isNoted) {
                $this->options['because']->noticed(...$about);
            } elseif ($this->isWatching()) {
                $this->options['because']->watched(...$about);
            } elseif ($this->heldFor > 0) {
                $this->options['because']->lockedOut(...array_merge($about, [$this->heldFor]));
            }
        }
    }

    /** @return array<int, array<string, mixed>> The latest that was caught, newest first. */
    public function caught(): array
    {
        return self::lately($this->store->get('caught') ?? [], ($this->now)());
    }

    /** What was caught is kept for thirty days, and no longer. */
    private static function lately(array $caught, int $now): array
    {
        return array_values(array_filter($caught, static function ($one) use ($now) {
            return $one['at'] > $now - self::CAUGHT_FOR;
        }));
    }

    /** What the service is told of a request: as a server's log would hold it, and inside the hidden area all of it but the cookies. */
    private function telling(Request $request, string $address, ?Who $who, array $more, string $body = ''): array
    {
        $whole = $more['whole'] ?? false;
        $headers = [];
        foreach ($request->headers as $name => $value) {
            if (count($headers) >= 60 || strlen($value) > 2048 || in_array($name, self::NOT_HANDED_OVER, true) || preg_match('/^(?:x-forwarded-|cf-|proxy-)/', $name) === 1) {
                continue;
            }
            $plain = in_array($name, self::PLAIN_HEADERS, true) || (isset(self::SHAPED_HEADERS[$name]) && preg_match(self::SHAPED_HEADERS[$name], trim($value)) === 1);
            // A stolen key is sent on purpose. What a browser attaches by itself is not.
            if (($whole || $plain) && !($name === 'authorization' && preg_match('/^(?:basic|digest|ntlm|negotiate)\b/i', trim($value)) === 1)) {
                $headers[$name] = $name === 'referer' ? (preg_split('/[?#]/', $value) ?: [''])[0] : $value;
            }
        }
        $named = $who !== null && !$who->shared && !$this->isKnownByLogin($who) ? $who : null;
        $isSomebodys = $named !== null && $this->isSomebodys($named);
        return [
            'method' => $request->method,
            // At one of the website's own addresses a part of it may open a door, and be somebody's own.
            'path' => ($more['observe'] ?? true) && !$whole ? Signs::pathWithoutSecrets($request->path) : $request->path,
            'query' => ($more['query'] ?? true) && $request->query !== '' && ($whole || ($more['lure'] ?? false) || ($more['held'] ?? false) || ($more['watch'] ?? false)) ? '?' . ($whole ? $request->query : Signs::withoutSecrets($request->query)) : '',
            'ip' => $address,
            'userAgent' => $request->headers['user-agent'] ?? '',
            'headers' => (object) $headers,
            'bodyBase64' => base64_encode($body),
            'observe' => $more['observe'] ?? true,
            'held' => $more['held'] ?? false,
            'tripped' => array_map(function (string $sign): string {
                return in_array($sign, $this->pack()['knowsSigns'], true) ? $sign : self::SAID_BEFORE[$sign] ?? $sign;
            }, array_values($more['tripped'] ?? [])),
            'lure' => $more['lure'] ?? false,
            'visitor' => $named === null ? '' : ($isSomebodys ? $named->signedIn : $named->visitor),
            'address' => $named === null || $isSomebodys || $named->kind !== 'program' ? '' : $named->address,
            'watch' => $more['watch'] ?? false,
        ] + (($more['letIn'] ?? false) ? ['letIn' => true] : []) + (($more['over'] ?? false) && ($this->pack()['doors']['knowsOver'] ?? false) ? ['over' => true] : []) + (($more['sent'] ?? false) && $this->pack()['doors'] !== null ? ['sent' => true] : []) + (($more['certain'] ?? false) && $this->pack()['knowsCertain'] ? ['certain' => true] : []) + ($this->pack()['knowsLogins'] && isset($more['shows']) ? $this->namesShown($more['shows']) : []);
    }

    /** By which name every other copy of the plugin knows somebody who is held here by the sign-in that they show. None where it takes several cookies to know it. */
    private function namesShown(Who $who): array
    {
        $things = ($who->things)();
        $isHeld = array_filter(array_map([$this, 'holdOf'], $this->logins->heldBy($things))) !== [];
        $sole = $this->heldElsewhere($who) ?? ($isHeld ? $this->logins->soleOf($things) : null);
        return $sole === null ? [] : ['login' => $sole];
    }

    /** Tells the service of a request the website answers itself, once the visitor has their answer. */
    private function report(Request $request, string $address, ?Who $who, array $more): void
    {
        if (!$this->connected || $request->playedAs !== '') {
            return;
        }
        $this->afterwards[] = ['/v1/maze', $this->telling($request, $address, $who, $more)];
    }

    /**
     * Tells the service of something. Where it does not answer, it is left alone for a minute: every
     * request of a hunter's would otherwise keep one of the website's few processes waiting for it.
     */
    private function tell(string $path, array $told, int $seconds, bool $wait): ?array
    {
        if ($this->store->get('down') !== null) {
            return null;
        }
        $answer = $this->call('POST', $path, $told, $seconds, $wait);
        if ($answer === null) {
            $this->store->put('down', [true], 60);
        }
        return $answer;
    }

    /** Asks the maze for its answer to a request. */
    private function ask(Request $request, string $address, ?Who $who, array $more, string $body = ''): array
    {
        $answer = $this->tell('/v1/maze', $this->telling($request, $address, $who, $more, $body), 4, true);
        $said = $answer !== null && $answer['status'] === 200 ? json_decode($answer['body'], true) : null;
        return is_array($said) ? $said : [];
    }

    /** Which version of the plugin this is, and in what kind of website. */
    private function client(): string
    {
        return self::VERSION . ' ' . $this->options['kind'];
    }

    /** @param array<string, string> $more what is said in a header of its own besides */
    private function call(string $method, string $path, ?array $body, int $seconds, bool $wait = true, array $more = []): ?array
    {
        if ($this->options['send'] === null) {
            return null;
        }
        $written = $body === null ? null : (string) json_encode($body, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        $said = ['X-Decoy-Client' => $this->client()] + $more;
        if ($this->options['log'] !== null) {
            $headers = implode(', ', array_map(static function (string $name, string $value): string {
                return strtolower($name) . ": $value";
            }, array_keys($said), $said));
            ($this->options['log'])("Cantic Maze sends $method $path (with your site key, $headers)" . ($written === null ? '' : " $written"));
        }
        try {
            return ($this->options['send'])($method, $this->endpoint . $path, ['Authorization' => "Bearer {$this->siteKey}"] + $said + ($written === null ? [] : ['Content-Type' => 'application/json']), $written, $seconds, $wait);
        } catch (\Throwable $error) {
            return null;
        }
    }

    /** Whether a header of a maze answer goes out. A visitor is only ever sent on to an address of this same website. */
    private static function answerHeader(string $name, string $value): bool
    {
        $name = strtolower($name);
        if (!in_array($name, self::ANSWER_HEADERS, true) && preg_match('/^(?:x-amz-|x-ratelimit-|ratelimit-)/', $name) !== 1) {
            return false;
        }
        if (strlen($value) > 2048 || preg_match('/[\r\n\0]/', $value) === 1) {
            return false;
        }
        return $name !== 'location' || (preg_match('~^/[\x21-\x7e]*$~D', $value) === 1 && strncmp($value, '//', 2) !== 0 && strpos($value, '\\') === false);
    }

    /** @return array<int, array{0: string, 1: string}> */
    public function notKept(): array
    {
        return self::NOT_KEPT[$this->options['kind']] ?? self::NOT_KEPT['php'];
    }

    /** Whether an address is the maze's by this website's own mark, and not only because the service says so. */
    private function isMarkedAsTheMazes(string $address): bool
    {
        foreach ($this->pack()['areas'] as $area) {
            if (strncmp($address, $area, strlen($area)) === 0) {
                return true;
            }
        }
        return ($this->pack()['addresses'][$address] ?? '') === 'marked';
    }

    /**
     * The maze's answer as it goes out. own is whether it stands at an address with this website's own mark: only
     * there is a form more than ink. A page is shown to a person's browser apart from the website: it runs no
     * script and has none of the website's standing, so no password is filled in by itself. A program gets one
     * that can do nothing anyway as any other (Inert.php).
     */
    private function fromTheMaze(array $answer, Request $request, ?Who $who, bool $own, bool $isProgram): Outcome
    {
        $this->handled = true;
        $outcome = new Outcome(Outcome::ANSWER);
        $outcome->isMazes = true;
        $outcome->status = $answer['status'] >= 200 && $answer['status'] <= 599 ? $answer['status'] : 200;
        $fresh = [];
        foreach (is_array($answer['headers'] ?? null) ? $answer['headers'] : [] as $pair) {
            if (is_array($pair) && is_string($pair[0] ?? null) && is_string($pair[1] ?? null)) {
                if (self::answerHeader($pair[0], $pair[1])) {
                    $fresh[strtolower($pair[0])][] = $pair[1];
                } elseif ($request->method === 'HEAD' && strtolower($pair[0]) === 'content-length' && preg_match('/^\d{1,12}$/D', $pair[1]) === 1) {
                    $outcome->length = (int) $pair[1];
                }
            }
        }
        // What the website says with everything, as this plugin heard it, and by the service's list as long as it did not.
        $asEver = $this->house->says($fresh['content-type'][0] ?? '');
        $pages = array_map(static function (string $value): array {
            return [$value];
        }, $asEver['headers'] ?? $this->pack()['headers']);
        // In the order in which web servers say things of a file.
        $headers = array_intersect_key(array_flip(['last-modified', 'etag', 'accept-ranges']), $fresh);
        $headers = array_replace($headers, $fresh) + $pages;
        $body = (string) base64_decode((string) ($answer['bodyBase64'] ?? ''), true);
        if ($request->method !== 'HEAD' && $body !== '' && isset($fresh['accept-ranges'])) {
            $outcome->length = strlen($body);
        }
        // Of what somebody has already nothing is said again, and not what it is either.
        $isNothing = $body === '' && !isset($headers['content-type']);
        if (!$isNothing && preg_match('~^(?:application/(?:json|octet-stream|gzip|x-gzip|zip|sql|pdf|x-ndjson|x-tar)|text/(?:plain|csv))\s*(?:;|$)~i', $headers['content-type'][0] ?? '') !== 1) {
            $isInert = $isProgram && Inert::isPage($headers['content-type'][0] ?? '', $body, function (string $address) use ($own): bool {
                return $own && $this->isMarkedAsTheMazes($address);
            });
            if (!$isInert) {
                $headers['content-security-policy'] = [$own ? "sandbox allow-forms; form-action 'self'" : "sandbox; form-action 'none'"];
                $headers['x-content-type-options'] = ['nosniff'];
            }
            // Many a page brings a cookie. No file does.
            $outcome->since = $this->heldSince($who);
        }
        foreach ($this->notKept() as [$name, $value]) {
            $headers[strtolower($name)] = [$value];
        }
        // In the website's letters and its order, where those are known.
        $written = [];
        foreach ($asEver['names'] ?? [] as $name) {
            $written[strtolower($name)] = $name;
        }
        foreach (array_replace(array_intersect_key($written, $headers), $headers) as $name => $values) {
            foreach ($values as $value) {
                $outcome->headers[] = [$written[$name] ?? self::SPELLED[$name] ?? implode('-', array_map('ucfirst', explode('-', $name))), $value];
            }
        }
        $outcome->body = $request->method === 'HEAD' ? '' : $body;
        return $outcome;
    }

    /** Whether there is anything left to do once the visitor has their answer (finish). letsGo is whether they can be let go before it is done. */
    public function hasMoreToDo(Request $request, bool $refreshes, bool $letsGo): bool
    {
        return $this->afterwards !== [] || ($this->options['ring'] !== null && ($letsGo || $this->isAsked($request))) || ($this->connected && ($this->lookedFor || ($letsGo && $this->behind) || ($refreshes && $this->isStale() && ($letsGo || $this->isAsked($request)))));
    }

    /** Whether a program asks for something: what can be made to wait a moment, where somebody has to. */
    public function isAsked(Request $request): bool
    {
        return $this->kind === 'program' && in_array($request->method, ['GET', 'HEAD'], true);
    }

    /**
     * Does what is left to do once the visitor has their answer: telling the service, and asking for its
     * list. refresh is whether this is the time to ask for one that is no longer fresh, seconds how long that
     * may take, and gone whether the visitor has gone already: only then is the list asked for sooner,
     * because another copy of the plugin may have caught a moment ago who has come here now.
     */
    public function finish(bool $refresh, int $seconds = 24, bool $gone = false): void
    {
        [$afterwards, $this->afterwards] = [$this->afterwards, []];
        foreach ($afterwards as [$path, $told]) {
            // However much something asks for, it does not get to keep this website busy with telling of it.
            $minute = intdiv(($this->now)(), 60);
            $reports = $this->store->change('reports', static function (array $kept) use ($minute) {
                return ($kept['minute'] ?? 0) === $minute ? ['count' => $kept['count'] + 1] + $kept : ['minute' => $minute, 'count' => 1];
            }, 120);
            $reports['count'] <= 120 && $this->tell($path, $told, 2, false);
        }
        if ($refresh && $this->options['ring'] !== null) {
            ($this->options['ring'])();
        }
        $behind = $gone && $this->behind;
        if ($this->connected && ($this->lookedFor || $behind || ($refresh && $this->isStale()))) {
            $this->refreshOnce($this->lookedFor ? 2 : ($behind ? self::RECENT : self::LISTS_APART), $this->lookedFor ? 24 : $seconds);
        }
    }

    /** Asks for the list, unless another request did within so many seconds: one of many asks, and the others go on with the one there is. Gives whether this was the one. */
    private function refreshOnce(int $gap, int $seconds): bool
    {
        [$now, $first] = [($this->now)(), false];
        $this->store->change('refreshing', static function (array $kept) use ($now, $gap, &$first) {
            $first = ($kept['at'] ?? 0) <= $now - $gap;
            return $first ? ['at' => $now] : $kept;
        }, 60);
        if ($first) {
            $this->refresh($seconds);
        }
        return $first;
    }
}
