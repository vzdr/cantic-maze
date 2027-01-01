<?php
// Between the plugin and PHP itself: making a request a stranger's, looking through an answer on its
// way out, and doing what is left once the visitor has their answer.
//
// Whoever is held must get the very answer a stranger gets, and must not be able to tell that it is
// held (view.ts of the JavaScript plugin says more):
//
//   - What came as a stranger would send it is answered by the website, and nothing of that is changed.
//   - Where there is anything in a request that a stranger's does not have, the website never sees that
//     request. It is sent another one in its place, which has nothing else in it (Beside.php). Where a
//     host does not let a website open itself, it sees this one, with all of that taken out as far as PHP
//     lets anybody.
//   - Where something had to be left out of the address, the answer is one that is made for this visitor
//     alone. It says that nothing on the way may keep it, and may carry the visitor's mark.
//   - What would change something never reaches the website in any way. It is asked for the same address
//     as if somebody only read it, and what it says to that decides how it says no.

namespace Cantic\Maze;

// phpcs:disable WordPress.Security.ValidatedSanitizedInput, WordPress.Security.NonceVerification -- what came with a request is looked at here letter by letter, as it came, for
// tricks in it. Put right first, there would be nothing left to see. None of it is printed, stored or acted upon as somebody's wish.

class Site
{
    /** What the website says of its own answer, and no longer holds where something else is said in its place. */
    /** Addresses that something is only ever sent to, by their names: signing up, and what one does with an account. */
    private const OF_AN_ACCOUNT = '~(?:^|/)(?:(?:update|change|delete|edit)-?(?:user|account|profile|email|password)|sign-?out|log-?out)(?:/|$)~iD';
    private const ONLY_TAKES = '~(?:^|/)(?:sign-?up|register|registration|join|create-?(?:user|account)|(?:forgot|forget|reset|request)-?password(?:-reset)?|(?:update|change|delete|edit)-?(?:user|account|profile|email|password)|sign-?out|log-?out)(?:/|$)~iD';
    private const ITS_OWN = ['Set-Cookie', 'ETag', 'Last-Modified', 'Expires', 'Age', 'Content-Length', 'CDN-Cache-Control', 'Cloudflare-CDN-Cache-Control', 'CF-Edge-Cache', 'Surrogate-Control', 'Surrogate-Key', 'Cache-Tag', 'Edge-Cache-Tag', 'X-LiteSpeed-Cache-Control', 'X-Accel-Expires', 'X-Cache-Enabled'];
    /** What it says to whatever stands between it and its visitors, and keeps pages. */
    private const TO_CACHES = ['CDN-Cache-Control', 'Cloudflare-CDN-Cache-Control', 'CF-Edge-Cache', 'Surrogate-Control', 'Surrogate-Key', 'Cache-Tag', 'Edge-Cache-Tag', 'X-LiteSpeed-Cache-Control', 'X-LiteSpeed-Tag', 'X-Accel-Expires', 'X-Cache-Enabled', 'Age'];
    /** Where servers and frameworks write down the address once more. */
    private const ADDRESS_TOO = ['PATH_INFO', 'ORIG_PATH_INFO', 'PHP_SELF', 'PATH_TRANSLATED', 'REDIRECT_URL', 'REDIRECT_SCRIPT_URL', 'SCRIPT_URL', 'SCRIPT_URI', 'DOCUMENT_URI', 'UNENCODED_URL'];
    private const REASONS = [
        200 => 'OK', 201 => 'Created', 202 => 'Accepted', 204 => 'No Content', 206 => 'Partial Content', 301 => 'Moved Permanently', 302 => 'Found', 303 => 'See Other', 304 => 'Not Modified', 307 => 'Temporary Redirect', 308 => 'Permanent Redirect',
        400 => 'Bad Request', 401 => 'Unauthorized', 403 => 'Forbidden', 404 => 'Not Found', 405 => 'Method Not Allowed', 406 => 'Not Acceptable', 408 => 'Request Timeout', 409 => 'Conflict', 410 => 'Gone', 412 => 'Precondition Failed', 413 => 'Payload Too Large', 415 => 'Unsupported Media Type', 422 => 'Unprocessable Entity', 429 => 'Too Many Requests',
        500 => 'Internal Server Error', 501 => 'Not Implemented', 502 => 'Bad Gateway', 503 => 'Service Unavailable', 504 => 'Gateway Timeout',
    ];
    /** What tells a web server to hand out a file in the place of an answer. */
    private const FILES = ['X-Accel-Redirect', 'X-Sendfile', 'X-LiteSpeed-Location', 'X-Lighttpd-Send-File'];
    /** So much of an answer is waited for before it is decided whether it is the website's or the maze's. */
    private const PIECE = 1048576;

    /** @var Maze */
    protected $maze;
    /** @var Request */
    protected $request;
    /** @var string|null "right" or "wrong", where the website says so in another way than by its status. */
    public $signingIn = null;
    /** @var int|null What the answer comes to, where it says less than that by its status. */
    protected $comesTo = null;
    /** @var bool Whether the website says by itself when it has nothing at an address. Where it does not, that is seen from its answer. */
    protected $saysNothingThere = false;
    /** @var bool Whether there is something else that asks for the service's list behind the visitors' backs. */
    protected $refreshedElsewhere = false;
    /** @var string What stands for the sign-in that was wrong, where it is known which it was. */
    public $wrongSignIn = '';
    /** @var string By the same few letters, the name that it was tried for. */
    public $wrongFor = '';
    /** @var Look|null What a held visitor is answered, on its way out. */
    protected $look = null;
    /** @var Outgoing|null What somebody is answered who is not held, where that is looked at before it goes out. */
    protected $outgoing = null;
    /** @var string The address the website is asked for on account of a held visitor, the way it is put to the website, and its query. */
    protected $path = '/';
    protected $asks = '/';
    protected $search = '';
    /** @var array<int, array{0: string, 1: string}> The names in it that were made up, each with what it stands for. */
    protected $names = [];
    /** @var bool Whether something had to be left out of the address that was sent. */
    protected $leftOut = false;
    /**
     * @var string What is done with what the website says: it is "shown", it decides how it says "no", it
     * answers a "sign-in" that is wrong, or it is what the website itself says to something that was "sent".
     */
    protected $for = 'shown';
    /** @var string Cookies that go along besides, because the website asks for them back before it says anything else. */
    protected $cookiesToo = '';
    /** @var string All the cookies that the website has seen. */
    private $passed = '';
    /** @var array<string, mixed> What the website has to be told besides, for it to answer this visitor (arrange). */
    protected $how = [];
    /** @var bool Whether the website sent its answer on in pieces, and did not say how long it is. */
    private $isInPieces = false;
    /** @var array{body: string, kind: string, names: array<string, string>}|null The sign-in that the website is given in the place of the one that was sent, and what it is remembered by. */
    private $wrong = null;
    private $about = '';

    public function __construct(Maze $maze, Request $request)
    {
        $this->maze = $maze;
        $this->request = $request;
    }

    /** Decides what becomes of the request, and sees to it. When it returns, the website goes on. */
    public function begin(): void
    {
        $asked = $this->maze->askedBeside($this->request);
        // What only the plugin's own questions say is nothing for the website: many a one that breaks shows every header there was.
        unset($_SERVER['HTTP_X_DECOY_ASK'], $_SERVER['HTTP_X_DECOY_INNER']);
        if (isset($asked['how']['only'])) {
            // It is only to be seen that the plugin is here.
            http_response_code(204);
            header('Cache-Control: no-store');
            exit;
        }
        if ($asked !== null) {
            $this->standForStranger($asked);
            return;
        }
        try {
            $outcome = $this->maze->handle($this->request, function (string $path): ?int {
                return $this->askOwn($path)['status'] ?? null;
            });
            if ($outcome !== null) {
                $this->follow($outcome);
            } elseif (!$this->saysNothingThere && $this->request->path === '/robots.txt') {
                ob_start([$this, 'withRobots']);
            } elseif (!$this->saysNothingThere && $this->maze->mayBeTheMazes($this->request)) {
                $this->standIn();
            }
            if ($outcome === null && $this->maze->isDue($this->request)) {
                $this->showFirst($this->maze->isSample($this->request));
            }
        } catch (\Throwable $error) {
            if (!$this->maze->isCaught()) {
                throw $error;
            }
            // Whatever went wrong, whoever is held is not answered as anybody else would be.
            $this->answer(self::made(503, 'application/json; charset=utf-8', '{"error":"service_unavailable"}', [['Retry-After', '30'], ['Cache-Control', 'no-store']]));
        }
        register_shutdown_function(function (): void {
            // Once more from within, so that this comes after everything the website does at its end.
            register_shutdown_function([$this, 'end']);
        });
    }

    protected function follow(Outcome $outcome): void
    {
        if ($outcome->do === Outcome::ANSWER) {
            $this->answer($outcome);
        }
        if ($outcome->do === Outcome::REFUSE) {
            $this->refuse($outcome);
            return;
        }
        $this->workOut();
        $strangers = $this->strangers();
        if (!$this->isAsItCame($strangers)) {
            $this->askBeside($outcome, $this->request->method, $strangers);
            if ($this->isApi() && preg_grep('/auth|key|token|secret/', array_keys(array_diff_key($this->request->headers + Request::asPhpHasThem(), $strangers))) !== []) {
                // Many an API reads a key past every plugin. This one is wrong, as far as anybody here is told.
                $this->answer($this->plainNo($outcome, 401));
            }
            $this->emptyOut($strangers);
        }
        $this->arrange($this->how);
        $this->lookThrough($outcome);
    }

    /** An answer that is given in the website's place. */
    protected static function made(int $status, string $type, string $body, array $headers = []): Outcome
    {
        $said = new Outcome(Outcome::ANSWER);
        [$said->status, $said->headers, $said->body] = [$status, array_merge([['Content-Type', $type]], $headers), $body];
        return $said;
    }

    /** Sets the status for good. Once the website has written the status line itself, as WordPress does, http_response_code changes nothing any more. */
    private static function status(int $status, ?string $reason = null): void
    {
        $protocol = (string) ($_SERVER['SERVER_PROTOCOL'] ?? '');
        // PHP beside a web server has no words for this one.
        $reason = $reason ?? ($status === 422 && strncmp(PHP_SAPI, 'fpm', 3) === 0 ? '' : (self::REASONS[$status] ?? ''));
        header(rtrim((preg_match('~^HTTP/\d(?:\.\d)?$~D', $protocol) === 1 ? $protocol : 'HTTP/1.1') . " $status $reason"), true, $status);
    }

    /** Answers in the website's place, and ends there. */
    protected function answer(Outcome $outcome, bool $isAlone = true): void
    {
        if ($this->look !== null) {
            $this->look->standBack();
        }
        $squeezes = (string) ini_get('zlib.output_compression');
        while (ob_get_level() > 0 && @ob_end_clean()) {
            // What the website had begun to say is not said.
        }
        $isOff = in_array($squeezes, ['', '0'], true);
        // How long a file is can be said where nothing but this code decides what goes out of it.
        $this->say($outcome, $isAlone, $isOff || !$this->takesSqueezed());
        if (!$isOff && !headers_sent()) {
            // As the host had it before: it goes with the buffers.
            header_remove('Vary');
            // phpcs:ignore WordPress.PHP.IniSet -- as the host had it before
            // phpcs:ignore Squiz.PHP.DiscouragedFunctions.Discouraged -- for this one answer, so that it is not compressed twice
            function_exists('ini_set') && @ini_set('zlib.output_compression', $squeezes);
        } else {
            self::besides(function () use ($outcome): void {
                if ($this->maze->view()->squeezes() && !headers_sent() && function_exists('gzencode') && $this->takesSqueezed()) {
                    // The website compresses its own answers, and this one is to look like them.
                    $squeezed = (string) gzencode($outcome->body);
                    self::saySqueezed('gzip');
                    $outcome->body = $squeezed;
                }
            });
        }
        if ($isOff && !headers_sent() && !in_array($outcome->status, [204, 304], true)) {
            $isAlone && self::besides(function (): void {
                // What the website itself said once says whether it does. Anything else goes by what it does as a rule.
                $this->maze->view()->measures(self::kind()) && self::said('content-length') === '' && header('Content-Length: 0');
            });
            self::besides(static function () use ($outcome): void {
                Look::sayLength($outcome->body === '' ? ($outcome->length ?? 0) : strlen($outcome->body));
            });
        }
        echo $outcome->body; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- a whole page or file, which cannot run script or be sent on (Maze::fromTheMaze)
        self::besides(function (): void {
            $this->finish();
        });
        exit;
    }

    /** Does what an answer can do without. Whatever goes wrong in it, the answer goes out, and nobody else begins another one behind it. */
    private static function besides(callable $work): void
    {
        try {
            $work();
        } catch (\Throwable $error) {
            // It goes out without that.
        }
    }

    private function takesSqueezed(): bool
    {
        return Held::takesSqueezed($this->request->headers['accept-encoding'] ?? '');
    }

    /** The status and the headers of an answer that is given in the website's place. isAlone is whether it is for this visitor and nobody else. */
    private function say(Outcome $outcome, bool $isAlone = true, bool $isMeasured = false): void
    {
        if (headers_sent()) {
            return;
        }
        $lines = $outcome->headers;
        if ($isMeasured && $outcome->length !== null) {
            // Where web servers say it of a file: after what they say of all of it, and before what they say of a part.
            $before = array_keys(array_intersect(array_column($lines, 0), ['Last-Modified', 'ETag', 'Accept-Ranges']));
            array_splice($lines, $before === [] ? 0 : max($before) + 1, 0, [['Content-Length', (string) $outcome->length]]);
        }
        if ($outcome->status === 206 && self::isBesideNginx()) {
            // With a part of a file nginx does not say that there are parts to be had.
            $lines = array_values(array_filter($lines, static function (array $line): bool {
                return $line[0] !== 'Accept-Ranges';
            }));
        }
        self::status($outcome->status);
        foreach ($lines as $at => [$name, $value]) {
            header("$name: $value", !in_array($name, array_column(array_slice($lines, 0, $at), 0), true));
        }
        $isAlone && $this->forThisOneAlone();
        self::besides(function () use ($outcome): void {
            // PHP says what it is with every page it makes, unless the website takes that back. On a file nobody says so.
            if (($outcome->isMazes || $this->maze->view()->isQuiet()) && preg_grep('/^x-powered-by$/iD', array_column($outcome->headers, 0)) === []) {
                header_remove('X-Powered-By');
            }
        });
        self::besides(function () use ($outcome, $isAlone): void {
            $this->giveMark($outcome, !$isAlone);
        });
    }

    /** Gives a held visitor its mark with this answer, where it is time for that. Many a page brings a cookie, and so does the answer to a sign-in. Hardly anything else does. */
    protected function giveMark(Outcome $outcome, bool $toSignIn = false): void
    {
        $mark = headers_sent() || !($toSignIn || Leaks::isPage(self::kind())) ? '' : $this->maze->mark($this->request, $outcome);
        if ($mark !== '') {
            header("Set-Cookie: $mark", false);
        }
    }

    /**
     * Many a website has nginx keep its pages, and tells it to do so whatever the page says of it, with
     * the cookies that are in it. This is the one word nginx goes by even then. It keeps the word to
     * itself, so where nothing in front takes it out, it would only be seen.
     */
    private function forThisOneAlone(): void
    {
        try {
            $isSaid = self::isBesideNginx() || ($this->maze->accel() ?? (isset($this->request->headers['x-forwarded-for']) || isset($this->request->headers['x-real-ip'])));
        } catch (\Throwable $error) {
            // Said for nothing it is an odd word. Kept by nginx this answer would be everybody's.
            $isSaid = true;
        }
        $isSaid && header('X-Accel-Expires: 0');
    }

    private static function isBesideNginx(): bool
    {
        return stripos((string) ($_SERVER['SERVER_SOFTWARE'] ?? ''), 'nginx') !== false;
    }

    /** What the maze answers in the place of the website's "not found", if it has something there: the text, with everything else already said. */
    private function mazeInstead(): ?string
    {
        $outcome = $this->saysNothingThere || headers_sent() || http_response_code() !== 404 ? null : $this->maze->nothingThere($this->request);
        if ($outcome === null) {
            return null;
        }
        array_map('header_remove', self::ITS_OWN);
        header_remove('Content-Encoding');
        $this->say($outcome);
        return $outcome->body;
    }

    /** The website's robots.txt with the maze's address in it, where PHP answers for it. Where there is none, that is all there is. */
    public function withRobots(string $text): string
    {
        try {
            $status = http_response_code() ?: 200;
            $isOne = $status === 200 && Maze::isRobots($text, self::said('content-type'));
            $more = !headers_sent() && self::said('content-encoding') === '' && in_array($status, [200, 404], true) ? $this->maze->robots($isOne ? $text : '') : '';
            if ($more === '' || $more === $text) {
                return $text;
            }
            array_map('header_remove', self::ITS_OWN);
            if (!$isOne) {
                self::status(200);
                header('Content-Type: text/plain; charset=utf-8');
            }
            return $more;
        } catch (\Throwable $error) {
            return $text;
        }
    }

    /** Lets the website answer, and the maze in its place where the website turns out to have nothing. */
    private function standIn(): void
    {
        $instead = null;
        ob_start(function (string $piece) use (&$instead): string {
            try {
                if ($instead === null) {
                    $said = $this->mazeInstead();
                    $instead = $said !== null;
                    return $said ?? $piece;
                }
            } catch (\Throwable $error) {
                $instead = false;
            }
            return $instead ? '' : $piece;
        }, self::PIECE);
    }

    // ---- what is for nobody who is not signed in

    /**
     * Has the plugin see what the website answers before any of it goes out, where somebody who is not signed in asks for data: some of
     * what a website gives such a one by mistake it gives to nobody on purpose (Given.php). Where it is only to be known what it says,
     * it goes out as ever, and is looked at in the end (finish).
     */
    protected function showFirst(bool $isSample): void
    {
        $before = headers_list();
        $ofPages = $this->maze->isSigningIn($this->request);
        $this->outgoing = new Outgoing(static function (string $start) use ($ofPages): bool {
            [$status, $type] = [(int) (http_response_code() ?: 200), self::said('content-type')];
            // What does not say what it is could be anything. PHP says of it that it is a page, and that is what it is where it begins like one.
            // The page that a sign-in is answered with may be the one again that a wrong password was typed on (Signed.php).
            return $status >= 200 && $status < 300 && Leaks::isLookedThrough($type, $ofPages) && ($ofPages || !($type === '' && strncmp(ltrim($start), '<', 1) === 0));
        }, function (string $text) use ($before): ?string {
            $loot = $this->maze->keepsBack($this->request, self::said('content-type'), $text, $this->ownHost(), false, $this->isSignedIn());
            return $loot === null ? null : $this->saysInstead($loot, $before);
        }, $isSample);
        $this->outgoing->start();
    }

    /** What a website says of itself, and of what a browser may do with whatever it is given. Nothing of that is about one answer. */
    private const OF_THE_WEBSITE = '/^(?:server|vary|p3p|nel|report-to|reporting-endpoints|x-frame-options|x-content-type-options|x-xss-protection|x-robots-tag|x-permitted-cross-domain-policies|content-security-policy(?:-report-only)?|strict-transport-security|referrer-policy|permissions-policy|feature-policy|cross-origin-[a-z-]+|access-control-[a-z-]+):/i';

    /**
     * What is said in the place of such a thing: that it is not there, or that whose business it is has to be asked first, as is said
     * there where nobody forgot. Nothing of the website's own answer is in it, not in its head either. before is what was said there
     * before the website began.
     *
     * @param string[] $before
     */
    private function saysInstead(string $loot, array $before): string
    {
        [$type, $status, $had] = [self::kind(), (int) (http_response_code() ?: 200), headers_list()];
        $says = static function (array $lines): void {
            if (!headers_sent()) {
                header_remove();
                foreach ($lines as $line) {
                    header($line, false);
                }
            }
        };
        $says(array_filter($had, static function (string $line) use ($before): bool {
            return in_array($line, $before, true) || preg_match(self::OF_THE_WEBSITE, $line) === 1;
        }));
        try {
            $this->path = Held::placeOf($this->request->path, $this->maze->view()->links(), [$this->maze, 'madeUpFor'])['plain'];
            return (string) ($loot === 'people' ? $this->inItsWords(401, $type, null) : $this->nothingHere())[1];
        } catch (\Throwable $error) {
            // The website's own answer goes out after all: then with all that it says about it.
            $says($had);
            headers_sent() || http_response_code($status);
            throw $error;
        }
    }

    // ---- making a request a stranger's

    /** Whether this request is for something a program talks to, and no person goes to. */
    protected function isApi(): bool
    {
        return Signs::isApi($this->path);
    }

    /** What else than a page number and the like is harmless in a query of this kind of website: how its name reads, and how its value does. */
    protected function harmless(): array
    {
        return [];
    }

    /**
     * Works out what the website is asked for on account of a held visitor: what of the address can be no more
     * than it looks like, and a made-up name in the place of any other (Held::placeOf).
     */
    protected function workOut(): void
    {
        [$sent, $query, $view] = [$this->request->path, $this->request->query, $this->maze->view()];
        // Two slashes at the beginning could be read as another host by whoever asks for them. Here nobody does.
        $slashes = max(0, strspn($sent, '/') - 1);
        $sent = (string) substr($sent, $slashes);
        $place = $search = null;
        $work = function () use (&$place, &$search, $sent, $query, $view): void {
            $links = $view->links();
            $place = Held::placeOf($sent, $links, [$this->maze, 'madeUpFor']);
            // Of what is not there nothing in particular is asked.
            $search = $place['names'] === [] ? Held::harmlessPart($query, $place['plain'], $links, $this->harmless()) : '';
        };
        $work();
        if (($place['names'] !== [] || $search !== Held::harmlessPart($query, $place['plain'], null, $this->harmless())) && $view->wantsFirstPage()) {
            // What was left out may be the website's own after all: a link on its first page says so.
            try {
                $this->readFirstPage();
            } catch (\Throwable $error) {
                // Then it stays left out.
            }
            $work();
        }
        // An address that says the same in another way is asked for as it was sent: the website itself reads it.
        $bare = (string) preg_replace('~(?<!%20)(?:%20)++(?=/|$)|(?<=/)(?:%20)++~D', '', $sent);
        $isSpaced = $place['names'] !== [] && $bare !== $sent && Held::placeOf($bare, [], [$this->maze, 'madeUpFor'])['names'] === [];
        [$this->path, $this->names, $this->search] = [$isSpaced ? $bare : $place['plain'], $isSpaced ? [] : $place['names'], (string) $search];
        $this->asks = str_repeat('/', $slashes) . ($isSpaced ? $sent : ($place['spelled'] ?? $place['plain']));
        $this->leftOut = (string) preg_replace('/\?$/D', '', $this->request->target) !== $this->asks . ($this->search === '' ? '' : "?$this->search");
    }

    /** The address the website is asked for on account of a held visitor. */
    private function target(): string
    {
        return $this->asks . ($this->search === '' ? '' : "?$this->search");
    }

    /**
     * What a stranger's request says in its headers, made from this one: signed out, and with nothing else that
     * was sent but what a stranger's says as well.
     *
     * @return array<string, string> by name, in small letters
     */
    protected function strangers(): array
    {
        $headers = $this->request->headers;
        [$address, $vouched] = $this->maze->visitorOf($this->request);
        $kept = Held::strangersHeaders($headers, $vouched && Visitors::isPublic($address) ? $address : '', $this->maze->site());
        $cookies = implode('; ', array_filter([$kept['cookie'] ?? '', $this->cookiesToo]));
        // Where it shows a cookie that the website has given it since it is held, the website gets that one.
        $jar = $this->maze->view()->jar($this->maze->visitor());
        foreach ($jar === [] ? [] : array_unique(Held::namesOf(explode(';', $headers['cookie'] ?? ''))) as $name) {
            if (isset($jar[$name]) && !in_array($name, Held::namesOf(explode(';', $cookies)), true)) {
                $cookies .= ($cookies === '' ? '' : '; ') . "$name={$jar[$name]}";
            }
        }
        $this->passed = $cookies;
        return $cookies === '' ? $kept : ['cookie' => $cookies] + $kept;
    }

    /** Whether this request is a stranger's as it came, to the letter: then the website may see it. */
    private function isAsItCame(array $strangers): bool
    {
        $came = $this->request->headers + Request::asPhpHasThem();
        return ($_SERVER['REQUEST_URI'] ?? '') === $this->target() && array_diff_assoc($came, $strangers) === [] && array_diff_assoc($strangers, $came) === [];
    }

    /**
     * Takes everything out of this very request that a stranger's does not have, before the website looks at it. This
     * is for something that is read, on a host where the website cannot be asked beside it: PHP's own copies
     * stay as they are.
     */
    private function emptyOut(array $strangers): void
    {
        foreach (array_keys($_SERVER) as $name) {
            $name = (string) $name;
            if (strncmp($name, 'HTTP_', 5) === 0) {
                $says = strtolower(str_replace('_', '-', substr($name, 5)));
                if (isset($strangers[$says])) {
                    $_SERVER[$name] = $strangers[$says];
                } elseif ($_SERVER[$name] !== '') {
                    unset($_SERVER[$name]);
                }
            } elseif (strncmp($name, 'PHP_AUTH_', 9) === 0 || preg_match('/^(?:REDIRECT_)*(?:HTTP_[A-Z_]+|QUERY_STRING|REMOTE_USER|AUTH_TYPE)$|^CONTENT_(?:TYPE|LENGTH)$/D', $name) === 1) {
                if ($name !== 'QUERY_STRING' && $_SERVER[$name] !== '') {
                    unset($_SERVER[$name]);
                }
            }
        }
        $_SERVER['REQUEST_URI'] = $this->target();
        $_SERVER['QUERY_STRING'] = $this->search;
        if (isset($_SERVER['argv'])) {
            $_SERVER['argv'] = $this->search === '' ? [] : explode('+', $this->search);
            $_SERVER['argc'] = count($_SERVER['argv']);
        }
        foreach ($this->asks === $this->request->path ? [] : self::ADDRESS_TOO as $name) {
            if (is_string($_SERVER[$name] ?? null) && $_SERVER[$name] !== '') {
                $_SERVER[$name] = self::readAnew($_SERVER[$name], rawurldecode($this->request->path), rawurldecode($this->asks));
            }
        }
        parse_str($this->search, $_GET);
        $_COOKIE = [];
        foreach (($strangers['cookie'] ?? '') === '' ? [] : explode('; ', $strangers['cookie']) as $pair) {
            [$name, $value] = explode('=', $pair, 2) + [1 => ''];
            $_COOKIE[strtr($name, '. ', '__')] = rawurldecode($value);
        }
        [$_POST, $_FILES, $_REQUEST] = [[], [], $_GET];
        unset($_ENV['HTTP_COOKIE'], $GLOBALS['HTTP_RAW_POST_DATA']);
        Input::shut();
    }

    /** What a server wrote down of the address that was sent, as it would have written it of the one the website is asked for. */
    private static function readAnew(string $written, string $before, string $now): string
    {
        if (strpos($written, $before) !== false) {
            return str_replace($before, $now, $written);
        }
        // The part of it that follows the name of the script: /index.php/this/part
        return strlen($before) > strlen($written) && substr($before, -strlen($written)) === $written
            ? (string) substr($now, (int) strrpos($before, $written))
            : (string) preg_replace('/[^\p{L}\p{M}\p{Nd}._\~\/:-]+/u', '', $written);
    }

    // ---- asking the website itself

    /**
     * Asks the website itself for one of its addresses, past the plugin and as nobody in particular. This is done
     * only on account of somebody who is held, and only for what is then remembered. Null where that cannot be had.
     *
     * @return array{status: int, headers: array<int, array{0: string, 1: string}>, text: string}|null
     */
    private function askOwn(string $address, string $method = 'GET'): ?array
    {
        $said = ['text' => ''];
        $headers = ['accept' => 'text/html,application/xhtml+xml,*/*;q=0.8', 'user-agent' => Held::plainAgent($this->request->headers['user-agent'] ?? '')];
        $proto = $this->request->headers['x-forwarded-proto'] ?? '';
        $question = ['method' => $method, 'target' => $address, 'host' => $this->host(), 'headers' => $headers + (preg_match('/^https?$/D', $proto) === 1 ? ['x-forwarded-proto' => $proto] : []), 'seconds' => 3];
        return $this->maze->questions()->hears() && $this->maze->questions()->ask($question, static function (array $head) use (&$said): void {
            $said += $head;
        }, static function (string $piece) use (&$said): bool {
            $said['text'] .= $piece;
            return strlen($said['text']) <= self::PIECE;
        }) ? $said : null;
    }

    /**
     * Has the website answer another request in the place of this one, which is a stranger's to the letter, and
     * says here what it says there, as if the website had said it to this one (lookThrough). Where that can be
     * had, this does not come back.
     */
    protected function askBeside(Outcome $outcome, string $method, array $strangers, string $sent = ''): void
    {
        $questions = $this->maze->questions();
        // Where the answer has begun to go out, or is out already as WordPress has it at wp-cron.php, nothing can be said in its place.
        if (headers_sent() || !$questions->hears()) {
            return;
        }
        $place = bin2hex(random_bytes(4));
        if (!$questions->takePlace($place)) {
            // What any website says that has too much to do.
            $this->answer($this->plainNo($outcome, 429));
        }
        $question = ['method' => $method, 'target' => $this->target(), 'host' => $this->host(), 'headers' => $strangers, 'sent' => $sent, 'how' => $this->how, 'seconds' => 300];
        [$isHeard, $only] = [true, null];
        if ($method === 'HEAD') {
            // What would have come with the headers is looked through all the same.
            $isHeard = $questions->ask($question, static function (array $head) use (&$only): void {
                $only = $head;
            }, static function (): bool {
                return false;
            });
            $question['method'] = 'GET';
        }
        $isHeard = $isHeard && $questions->ask($question, function (array $head) use ($outcome, &$only): void {
            while (ob_get_level() > 0 && @ob_end_clean()) {
                // Whatever was said here before the plugin came was said there as well.
            }
            // Whether it has something at an address, the website has said by now.
            $this->saysNothingThere = false;
            $this->lookThrough($outcome);
            $head = $only ?? $head;
            $this->isInPieces = $head['isInPieces'];
            if ($only !== null && !$only['hasText']) {
                // To this the website said its headers, and nothing else.
                $this->look->saysNothing();
            }
            $this->repeat($head);
        }, function (string $piece): bool {
            echo $piece; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the website's own answer
            return !$this->look->isOver();
        });
        $questions->leavePlace($place);
        if ($isHeard) {
            $this->end();
            exit;
        }
    }

    /** Says first what the website said first, to the letter. */
    private function repeat(array $head): void
    {
        if (headers_sent()) {
            return;
        }
        header_remove();
        foreach ($head['headers'] as [$name, $value]) {
            header("$name: $value", false);
        }
        self::status($head['status'], $head['reason']);
    }

    /**
     * This request is one that the plugin has sent the website itself, in the place of a held visitor's. The website
     * answers it as anybody's. What PHP says in its headers is written down for the one that waits.
     *
     * @param array{from: array<string, string>, headers: array<string, string>, how: array<string, mixed>} $asked
     */
    private function standForStranger(array $asked): void
    {
        // Many a website lets its own server see more. This is somebody else's question, whatever the way here has written on it.
        $_SERVER = $asked['from'] + array_filter($_SERVER, static function ($name): bool {
            return strncmp((string) $name, 'HTTP_', 5) !== 0;
        }, ARRAY_FILTER_USE_KEY);
        foreach ($asked['headers'] as $name => $value) {
            if (!in_array($name, ['content-type', 'host'], true)) {
                $_SERVER['HTTP_' . strtoupper(strtr($name, '-', '_'))] = $value;
            }
        }
        $_SERVER['HTTP_HOST'] = $this->request->headers['host'] ?? '';
        $this->arrange($asked['how']);
        $isSent = false;
        $tell = function () use (&$isSent): void {
            $isSent || self::besides(function (): void {
                $this->maze->questions()->tell($this->request->headers['x-decoy-inner'], (int) (http_response_code() ?: 200), headers_list());
            });
        };
        header_register_callback(static function () use ($tell, $asked, &$isSent): void {
            $tell();
            $isSent = true;
            if ($asked['how'] !== []) {
                // This is not what anybody else gets who asks for the same.
                header('Cache-Control: no-store');
                header('X-Accel-Expires: 0');
            }
        });
        // PHP tells only one that the headers go out, the last one who asked to be told. That may be the website by then.
        register_shutdown_function(static function () use ($tell): void {
            register_shutdown_function($tell);
        });
    }

    /** Arranges in the website what it takes for it to answer a held visitor, besides what the request itself says. */
    protected function arrange(array $how): void
    {
    }

    /** The name the website was asked by, where it is written like one. */
    private function host(): string
    {
        $host = $this->request->headers['host'] ?? (string) ($_SERVER['SERVER_NAME'] ?? '');
        return preg_match(Held::NAMED, $host) === 1 ? $host : '';
    }

    /** The address of the website's first page. */
    protected function firstPage(): string
    {
        return '/';
    }

    /** Reads the website's first page for what it links to. Many a one sends everybody on to the page in their language. */
    private function readFirstPage(): void
    {
        $address = $this->firstPage();
        for ($step = 0; $step < 2 && $address !== null; $step++) {
            $page = $this->maze->view()->mayAsk() ? $this->askOwn($address) : null;
            $to = $page === null ? '' : Beside::lastOf($page['headers'], 'location');
            if ($page !== null && $page['status'] < 300) {
                $this->maze->view()->learnLinks($page['text'], $address, $this->host());
            }
            $address = preg_match('~^(?:https?://' . preg_quote($this->host(), '~') . ')?(/(?!/)[A-Za-z0-9._\~/-]*)$~D', $to, $on) === 1 ? $on[1] : null;
        }
    }

    // ---- what is sent

    /**
     * Turns away what would have changed something. None of it reaches the website, and the website still
     * says no in its own words. A sign-in is answered by the website itself, given one that cannot be right.
     * For everything else it is asked for the same address as if somebody only read it.
     */
    protected function refuse(Outcome $outcome): void
    {
        $this->workOut();
        [$this->search, $this->leftOut] = ['', true];
        $this->keepOutOfCaches();
        if ($this->request->method !== 'POST' || !Signs::isSignIn($this->path) || !$this->signInWrongly($outcome)) {
            $this->for = 'no';
            $this->askBeside($outcome, 'GET', $this->strangers());
        }
        // On this host the website cannot be asked beside a request. This one it does not get to see.
        $this->answer($this->plainNo($outcome));
    }

    /** A refusal that asks the website nothing. */
    protected function plainNo(Outcome $outcome, int $status = 0): Outcome
    {
        $status = $status ?: (Signs::isSignIn($this->path) ? 401 : 403);
        if (Signs::isApi($this->path) || strpos($this->request->headers['accept'] ?? '', 'json') !== false) {
            $said = self::made($status, '', '');
            [$said->headers, $said->body] = $this->maze->view()->refusal($status, $this->written());
        } else {
            $reason = self::REASONS[$status];
            $said = self::made($status, 'text/html; charset=utf-8', "<!doctype html><title>$status $reason</title><h1>$reason</h1>" . ($status === 403 ? '<p>You are not allowed to do that.</p>' : ''));
        }
        $said->headers = array_merge($said->headers, $status === 429 ? [['Retry-After', '5']] : [], $this->maze->notKept());
        $said->since = $outcome->since;
        return $said;
    }

    /**
     * Has the website answer a sign-in that cannot be right: made up from the one that was sent, and not for
     * every one. It returns whether there is anything to make one of.
     */
    private function signInWrongly(Outcome $outcome): bool
    {
        $view = $this->maze->view();
        [$type, $sent] = [strtolower(trim(explode(';', $this->request->headers['content-type'] ?? '')[0])), (string) @file_get_contents('php://input', false, null, 0, Leaks::LOOKED_THROUGH)];
        if ($type === 'multipart/form-data') {
            // PHP has read it already, and says no more of how it was sent.
            [$type, $sent] = ['application/x-www-form-urlencoded', http_build_query($_POST)];
        }
        $this->wrong = Held::wrongSignIn($type, $sent, static function (): string {
            return bin2hex(random_bytes(7));
        });
        if ($this->wrong === null) {
            return false;
        }
        // The same name at the same address is answered the same.
        $this->about = "$type\n" . (Held::wrongSignIn($type, $sent, static function (): string {
            return '';
        })['body'] ?? '');
        $known = $view->wrongAnswer($this->path, $this->about);
        if ($known === null && !$view->mayAskWrongly($this->maze->visitor(), $this->path)) {
            // At one address one answer to a wrong sign-in is much like another. Without any, there is nothing of the website's to say.
            $known = $view->wrongAnswer($this->path, $this->wrong['kind']) ?? $view->wrongAnswer($this->path, '');
            if ($known === null) {
                return false;
            }
        }
        if ($known !== null) {
            // Whom it speaks to is whoever signs in here.
            $text = $known['text'];
            foreach ($known['names'] as $field => $name) {
                $text = str_replace($name, $this->wrong['names'][$field] ?? $name, $text);
            }
            $said = self::made($known['status'], 'text/html', $text);
            [$said->headers, $said->since] = [$known['headers'], $outcome->since];
            $this->answer($said, false);
        }
        $this->for = 'sign-in';
        $this->askBeside($outcome, 'POST', ['content-type' => preg_match('~^[a-z0-9_.+-]{1,60}/[a-z0-9_.+-]{1,80}$~D', $type) === 1 ? $type : ''] + $this->strangers(), $this->wrong['body']);
        return true;
    }

    /** What the website said, as it says it of the address that was sent. Null where that is the same. */
    private function saidAnew(string $text, string $type): ?string
    {
        $said = Held::saidOf($text, $this->names, $this->request->method, Leaks::isPage($type), View::APOSTROPHE);
        return $said === $text ? null : $said;
    }

    /** The address that was sent, as servers write it. */
    private function written(): string
    {
        return implode('/', array_map([Held::class, 'writtenOut'], explode('/', $this->request->path)));
    }

    /** What is said to a held visitor that sent something, by what the website says to somebody who only reads the address. */
    private function no(string $is, string $type, int $status, string $text, Outcome $outcome): array
    {
        [$view, $method] = [$this->maze->view(), $this->request->method];
        // What the website said lately to a stranger who did the same. A name that was made up is nobody's record.
        $usual = $this->names === [] ? $view->usual($method, $this->path) : 0;
        $again = $this->saidAnew($text, $type);
        if ($is === View::AWAY || $is === View::PEOPLES) {
            return $this->inItsWords($usual >= 400 ? $usual : ($is === View::PEOPLES ? 401 : 400), $type, $outcome);
        }
        // An address that only takes something says of reading it that nothing is there. Whoever signed up here a moment
        // ago would know better. Of an account somebody is told what they are told of it everywhere else: that they are not signed in.
        if ($status === 404 && ($usual === 0 ? preg_match(self::ONLY_TAKES, $this->path) === 1 : $usual < 400 && $this->isApi())) {
            return $this->inItsWords(preg_match(self::OF_AN_ACCOUNT, $this->path) === 1 ? 401 : 400, $type, $outcome);
        }
        if (($status === 404 && ($usual < 400 || $usual === 404)) || (Leaks::isPage($type) && $status < 400 && $usual < 400 && $this->mayBe($method))) {
            // Where there is nothing, there is nothing for whoever sends something either. And a page that something was sent to is shown again.
            $this->onlyNewCookies();
            return [true, $again];
        }
        if (in_array($usual, [404, 405, 501], true) || ($status !== 404 && !$this->mayBe($method))) {
            if ($status === 405 && $usual !== 404) {
                // It said so of reading, and says it alike of anything else.
                return [true, $again];
            }
            return $usual === 404 ? $this->nothingHere() : $this->noSuchMethod($type, $outcome);
        }
        if (Leaks::isPage($type) && $status < 400 && $usual >= 400) {
            // Many a page is shown again to whoever sent something wrong, and says so by its status.
            headers_sent() || self::status($usual);
            $this->onlyNewCookies();
            $this->giveMark($outcome);
            return [true, $again];
        }
        $turnedAway = in_array($status, [401, 403, 404, 410], true);
        $no = $usual >= 400 ? $usual : ($turnedAway ? $status : ($status < 400 ? 401 : 400));
        if ($turnedAway && $status === $no) {
            $this->onlyNewCookies();
            return [true, $again];
        }
        return $this->inItsWords($no, $type, $outcome);
    }

    /**
     * Whether something may be done at an address, as far as the website says: it is taken to be, where it
     * says nothing. Where it says that something may not, it is asked what it says to that: nothing of it
     * answers to a method that it has not got there.
     */
    private function mayBe(string $method): bool
    {
        $view = $this->maze->view();
        $known = $view->allowed($this->path);
        if ($known === null) {
            $ask = function (string $method) use ($view): ?array {
                try {
                    return $view->mayAsk() ? $this->askOwn($this->path, $method) : null;
                } catch (\Throwable $error) {
                    return null;
                }
            };
            $methods = self::said('allow');
            if ($methods === '') {
                $said = $ask('OPTIONS');
                $methods = $said !== null && $said['status'] < 300 ? Beside::lastOf($said['headers'], 'allow') : ($said !== null && in_array($said['status'], [404, 405], true) && Leaks::isPage(self::kind()) ? 'GET, HEAD, POST' : '');
            }
            $otherwise = $methods === '' || self::isAmong($method, $methods) ? null : $ask($method);
            $view->learnAllowed($this->path, $methods, ($otherwise['status'] ?? 0) === 405 ? $otherwise : null);
            $known = $view->allowed($this->path) ?? ['methods' => ''];
        }
        return $known['methods'] === '' || self::isAmong($method, $known['methods']);
    }

    private static function isAmong(string $method, string $methods): bool
    {
        return in_array($method, preg_split('/[\s,]+/', strtoupper($methods)) ?: [], true);
    }

    /** What the website says to a method it has not got at an address: its own words where it was asked, or written like what it says of an address it has not got. */
    private function noSuchMethod(string $type, Outcome $outcome): array
    {
        [$view, $method] = [$this->maze->view(), $this->request->method];
        $this->mayBe($method);
        $known = $view->allowed($this->path) ?? ['methods' => ''];
        if (isset($known['text'], $known['headers'])) {
            $this->sayInstead(405, $known['headers'], true);
            return [false, $known['text']];
        }
        $page = Leaks::isPage($type) ? $view->nothingAt($this->written(), $this->isApi(), $method) : null;
        if ($page === null) {
            [$more, $said] = $this->inItsWords(405, $type, $outcome);
        } else {
            $this->sayInstead(405, $page['headers'], true);
            [$more, $said] = [false, Held::asAnother($page['text'])];
        }
        if ($known['methods'] !== '' && !headers_sent()) {
            header("Allow: {$known['methods']}");
        }
        return [$more, $said];
    }

    // ---- what goes out

    /** What is made for one visitor alone is not kept by whatever keeps this website's pages. */
    protected function keepOutOfCaches(): void
    {
        if (!defined('DONOTCACHEPAGE')) {
            // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- the name that plugins which keep pages go by
            define('DONOTCACHEPAGE', true);
        }
    }

    /** Looks through what the website answers a held visitor, on its way out (Look.php). */
    protected function lookThrough(Outcome $outcome): void
    {
        $this->look = new Look(function (?string $text, bool $whole) use ($outcome): array {
            return $this->judged($text, $whole, $outcome);
        }, function (string $piece): bool {
            $type = self::kind();
            return ($type !== '' && !Leaks::isText($type)) || $this->maze->view()->mayGoOut($this->path, $type, $piece, $this->ownHost());
        }, function (): void {
            $this->leftOut && $this->for === 'shown' ? $this->keepToItself() : null;
            $this->onlyNewCookies();
        }, function (): bool {
            return $this->letGoOfVisitor();
        });
        $this->look->start();
    }

    /** What the website has said in a header so far, by its name in small letters. The last one counts. */
    protected static function said(string $name): string
    {
        return Beside::lastOf(self::headers(), $name);
    }

    /** @return array<int, array{0: string, 1: string}> What the website has said in its headers so far. */
    private static function headers(): array
    {
        return array_map([Beside::class, 'split'], headers_list());
    }

    /** @return string[] The lines of the answer that set a cookie. */
    private static function cookies(): array
    {
        return array_values(array_column(array_filter(self::headers(), static function ($header) {
            return strcasecmp($header[0], 'Set-Cookie') === 0;
        }), 1));
    }

    /** What kind of answer it is. PHP says so by itself where the website does not. */
    private static function kind(): string
    {
        return self::said('content-type') ?: (string) ini_get('default_mimetype');
    }

    /** The name this website is known by. A visitor can write any: whose addresses are the website's own people goes by this one. */
    private function ownHost(): string
    {
        return $this->maze->site() ?: $this->host();
    }

    /** Says that nothing on the way may keep this answer. What says so already is left as it is. */
    protected function keepToItself(): void
    {
        if (headers_sent()) {
            return;
        }
        array_map('header_remove', self::TO_CACHES);
        if (preg_match('/\b(?:no-store|private)\b/i', self::said('cache-control')) !== 1) {
            foreach ($this->maze->notKept() as [$name, $value]) {
                header("$name: $value");
            }
        }
        $this->forThisOneAlone();
    }

    /** Takes out the cookies the website gives anew because this visitor's were kept from it: somebody who has one is not given it with every answer. */
    private function onlyNewCookies(): void
    {
        $given = [];
        foreach (headers_sent() ? [] : self::headers() as [$name, $value]) {
            strcasecmp($name, 'Set-Cookie') === 0 && $given[] = $value;
        }
        $this->maze->view()->learnJar($this->maze->visitor(), $given);
        $new = Held::newCookies($given, $this->request->headers['cookie'] ?? '', $this->passed);
        if (count($new) < count($given)) {
            header_remove('Set-Cookie');
            foreach ($new as $line) {
                header("Set-Cookie: $line", false);
            }
        }
    }

    /**
     * What goes out of an answer, by its beginning: whether the rest may follow, and what is said in the
     * place of the beginning, or null for the answer as the website said it. One that could not be read
     * is none, and does not go out.
     *
     * @return array{0: bool, 1: ?string}
     */
    private function judged(?string $text, bool $whole, Outcome $outcome): array
    {
        $instead = $this->mazeInstead();
        if ($instead !== null) {
            return [false, $instead];
        }
        [$type, $status, $view] = [self::kind(), (int) (http_response_code() ?: 200), $this->maze->view()];
        $this->maze->showed($status, $type);
        $is = $view->judge($this->path, $type, $status, $text, $whole, $this->handsOut($type), $this->ownHost(), $this->isApi());
        // Where the website itself sends somebody is one of its own links.
        $to = self::said('location');
        $to === '' || $view->learnLinks(' href="' . str_replace(['"', '<', '>'], '', $to) . '"', $this->path, $this->ownHost());
        if ($this->for === 'sign-in') {
            return $this->wronglySignedIn($is, $type, $status, (string) $text, $outcome);
        }
        if ($is === View::FINE && $text !== '') {
            $view->learnWords($this->path, $type, $status, self::headers(), (string) $text);
            $view->learnNothing($this->path, $this->names !== [], $this->isApi(), $status, self::headers(), (string) $text);
            $status < 300 && (Leaks::isPage($type) || $this->isApi()) && $view->learnLinks((string) $text, $this->path, $this->ownHost());
        }
        if ($this->for === 'no') {
            return $this->no($is, $type, $status, (string) $text, $outcome);
        }
        if ($is === View::AWAY || ($is === View::PEOPLES && !$this->isApi())) {
            return $this->nothingHere();
        }
        if ($is === View::PEOPLES) {
            // Whose business it is has to be asked first: that is what is said there where nobody forgot.
            return $this->inItsWords(401, $type, null);
        }
        $this->onlyNewCookies();
        if ($is === View::BARE) {
            return [false, ''];
        }
        // An address with something odd in it may be somebody else's page. And where something was left out of
        // the query, what is said at an address that is there is not what is said to anybody else. Nor is one
        // that is read piece by piece on its way out: it may end early.
        if ($this->for === 'shown' && (!$whole || ($this->leftOut && ($status < 400 || $this->names !== [])))) {
            $this->keepToItself();
        }
        if ($this->leftOut || $this->for === 'sent') {
            $this->giveMark($outcome);
        }
        if (!$this->saysNothingThere && $this->path === '/robots.txt') {
            // It says to this one, too, what it says to everybody.
            $said = $this->withRobots((string) $text);
            return [true, $said === $text ? null : $said];
        }
        return [true, $this->saidAnew((string) $text, $type)];
    }

    /** What the website said to a sign-in that is wrong. That may be that it has nothing there. */
    private function wronglySignedIn(string $is, string $type, int $status, string $text, Outcome $outcome): array
    {
        if ($is !== View::FINE || $status >= 500) {
            return $this->inItsWords(401, $type, $outcome);
        }
        $this->maze->view()->learnWrong($this->path, $this->about, (array) $this->wrong, $status, self::headers(), $text);
        $this->onlyNewCookies();
        $this->giveMark($outcome, true);
        return [true, null];
    }

    /**
     * Says something else than the website did: its status, and the headers that go with it. isWhole is
     * whether those are all that the website says then. Otherwise what it says with every answer stays.
     */
    protected function sayInstead(int $status, array $headers, bool $isWhole = false): void
    {
        if (headers_sent()) {
            return;
        }
        self::status($status);
        // Look.php sees to it that this is compressed as well, where the website compresses what it says.
        $squeezed = self::said('content-encoding');
        $stay = ['set-cookie' => true, 'x-powered-by' => true];
        foreach (self::headers() as [$name]) {
            isset($stay[strtolower($name)]) || (!$isWhole && preg_match(View::OF_THIS_ONE, $name) !== 1) || header_remove($name);
        }
        $said = [];
        foreach ($headers as [$name, $value]) {
            // A header that is said twice is said twice.
            header("$name: $value", !isset($said[strtolower($name)]));
            $said[strtolower($name)] = true;
        }
        $squeezed === '' || self::saySqueezed($squeezed);
        $this->onlyNewCookies();
    }

    /** Says that an answer is compressed, the way PHP does: after everything else that the website says. */
    private static function saySqueezed(string $how): void
    {
        $varies = [];
        foreach (self::headers() as [$name, $value]) {
            strcasecmp($name, 'Vary') === 0 && strcasecmp($value, 'Accept-Encoding') !== 0 && $varies[] = $value;
        }
        header_remove('Vary');
        foreach ($varies as $value) {
            header("Vary: $value", false);
        }
        header("Content-Encoding: $how");
        header('Vary: Accept-Encoding', false);
    }

    /** The plugin's own refusal, in the website's words. */
    protected function inItsWords(int $status, string $type, ?Outcome $outcome): array
    {
        [$headers, $said] = $this->maze->view()->refusal($status, $this->written(), $type);
        $this->sayInstead($status, $headers, count($headers) > 1);
        $outcome === null ? $this->keepToItself() : $this->giveMark($outcome);
        return [false, $said];
    }

    /** What the website says of an address that is not there, in the place of an answer that would give something away. */
    protected function nothingHere(): array
    {
        [$headers, $text] = $this->nothingAt();
        // What only this answer said of itself would tell that there was one.
        $this->sayInstead(404, $headers, true);
        // What is said to whoever sends something is kept by nothing on the way. Of what is read, this address has something else to say.
        $this->for === 'shown' && $this->keepToItself();
        return [false, $text];
    }

    /**
     * What this website says of an address that is not there: the headers that come with it, and the text.
     *
     * @return array{0: array<int, array{0: string, 1: string}>, 1: string}
     */
    protected function nothingAt(): array
    {
        $view = $this->maze->view();
        $said = $view->nothingAt($this->written(), $this->isApi(), $this->request->method);
        if ($said === null && $view->mayAsk()) {
            // Nobody who is held has come by one yet. The website is asked for an address beside this one.
            $beside = (string) preg_replace('~[^/]*(/?)$~D', $this->maze->madeUpFor($this->path) . '$1', $this->path, 1);
            try {
                $answer = $this->askOwn($beside);
            } catch (\Throwable $error) {
                $answer = null;
            }
            if ($answer !== null && $answer['status'] === 404) {
                $view->learnNothing($beside, true, $this->isApi(), 404, $answer['headers'], $answer['text']);
                $said = $view->nothingAt($this->written(), $this->isApi(), $this->request->method);
            }
        }
        if ($said !== null) {
            return [$said['headers'], $said['text']];
        }
        return $this->isApi() ? $view->refusal(404, $this->written()) : [[['Content-Type', 'text/html; charset=UTF-8']], "<!DOCTYPE html>\n<html><head><title>404 Not Found</title></head><body><h1>Not Found</h1><p>The requested URL was not found on this server.</p></body></html>\n"];
    }

    /** Whether the web server is told to hand out a file in this answer's place. Nobody reads that on its way, so it is only done for what is no more than shown. */
    private function handsOut(string $type): bool
    {
        return implode('', array_map(static function ($name) {
            return self::said(strtolower($name));
        }, self::FILES)) !== '' && preg_match('~^(?:(?:image|video|audio|font)/|text/css|(?:text|application)/javascript)~i', $type) !== 1;
    }

    /** The end of a request the website answered. What its objects do when they go is still to come. */
    public function end(): void
    {
        try {
            if ($this->look !== null) {
                // Whatever they still say is looked through with the rest.
                $this->look->websiteIsDone();
                Later::last(function (): void {
                    $this->look->end();
                    // Many a web server says how long an answer is, unless some of it was sent on before the rest.
                    $this->isInPieces && ob_get_level() === 0 && flush();
                    // It goes by the last answer: some compress a page or two themselves, and others all they say.
                    $this->takesSqueezed() && $this->maze->view()->learnManner('squeezes', $this->look->isSqueezed());
                    $this->maze->view()->learnMeasures(self::kind(), self::said('content-length') !== '');
                    $this->finish();
                });
                return;
            }
            if ($this->outgoing !== null) {
                // What it says is not over before its objects are gone.
                Later::last(function (): void {
                    $this->outgoing->end();
                    ($this->outgoing->hasSample() || $this->isAnswered()) && $this->finish();
                });
            } elseif ($this->isAnswered()) {
                Later::last(function (): void {
                    $this->finish();
                });
            }
        } catch (\Throwable $error) {
            // Whatever goes wrong here, the website has answered already.
        }
    }

    /** Tells the plugin how the website answered. It returns whether there is anything left to do. */
    private function isAnswered(): bool
    {
        if (ini_get('expose_php') && self::said('x-powered-by') === '') {
            // PHP says with every answer what it is, and this website takes that back.
            $this->maze->view()->learnManner('quiet');
        }
        $status = $this->comesTo ?? (int) (http_response_code() ?: 200);
        $isChallenge = $status === 401 && self::said('www-authenticate') !== '';
        if (function_exists('session_status') && session_status() === PHP_SESSION_ACTIVE && ini_get('session.use_cookies')) {
            $this->maze->hasSessionsAs((string) session_name());
        }
        $this->maze->answered($this->request, $status, self::cookies(), $this->signingIn, $this->wrongSignIn, $this->isSignedIn(), $isChallenge, self::kind(), self::said('location'), $this->wrongFor, self::headers());
        return $this->maze->hasMoreToDo($this->request, !$this->refreshedElsewhere, self::letsGo() !== []);
    }

    /** Whether the website itself says of whoever asked that they are signed in. Here nothing says so but what it gives them (Given.php). */
    protected function isSignedIn(): bool
    {
        return false;
    }

    /** @return string[] What lets a visitor go with their answer before PHP is done, where there is something that does. */
    private static function letsGo(): array
    {
        return array_values(array_filter(['fastcgi_finish_request', 'litespeed_finish_request'], 'function_exists'));
    }

    /** Lets the visitor go with their answer, where PHP can do that. */
    private function letGoOfVisitor(): bool
    {
        foreach (self::letsGo() as $finish) {
            $finish();
            return true;
        }
        return false;
    }

    /** Does what is left to do. Everything of the website's is over by now. */
    protected function finish(): void
    {
        if (function_exists('session_status') && session_status() === PHP_SESSION_ACTIVE) {
            // The visitor's next click waits until this is written down.
            session_write_close();
        }
        $gone = $this->letGoOfVisitor();
        if ($this->outgoing !== null && $this->outgoing->hasSample()) {
            $this->maze->keepsBack($this->request, self::said('content-type'), $this->outgoing->sample(), $this->ownHost(), true, $this->isSignedIn());
            // Only now: whose it was what they were given says whether that is how the address is used.
            $this->isAnswered();
        }
        // Where the visitor cannot be let go first, no person is made to wait for the list, and nothing that
        // sends something, such as a payment service. A program that reads is, now and then, for two seconds at most.
        $this->maze->finish(!$this->refreshedElsewhere && ($gone || $this->maze->isAsked($this->request)), $gone ? 24 : 2, $gone);
    }
}
