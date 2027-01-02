<?php
// Whom the plugin locked out, and why, in the website's own log. That is for a website where it guards by itself: there is no private page then, and only
// WordPress has a list of its own. The log is read by people, and what stands in it was partly written by whoever was caught: so it is plain letters on one
// line, once for each of them, and nobody can fill it. The words are the JavaScript plugin's (because.ts).

namespace Cantic\Maze;

final class Because
{
    /** What a visitor did, for each thing the plugin goes by. It stands after "because it". PATH is what was asked for. */
    private const BECAUSE = [
        'bait' => 'asked for PATH. That is only there as bait: nobody who uses your site asks for it',
        'stolen' => 'used a key that it took from the made-up company',
        'marked' => 'came back with the cookie it was given when it was caught',
        'tripwire' => 'went to PATH, which you set as a trap',
        'called-out' => 'was called an attacker by your own code',
        'traversal' => "tried to climb out of the website's folder",
        'injection' => 'sent a database command',
        'script' => "sent a script that is meant for somebody else's browser",
        'template' => 'sent a formula to see if the server would run it',
        'command' => 'sent a system command',
        'cloud-keys' => "asked for the server's cloud keys",
        'header-split' => 'tried to slip in headers of its own',
        'pollution' => "tried to rewrite the server's own objects",
        'exploit' => 'sent something that is known for breaking into other software',
        'tool' => 'says itself that it is a program for breaking in',
        'loot' => "asked for people's details without signing in. Your site would have handed them out, and the plugin kept them back",
        'harvest' => "read one person's record after another",
        'accounts' => "tried to reach one person's things with another person's login",
        'forged' => 'showed a login that it had made up or changed',
        'walked' => "kept asking for addresses that don't exist",
        'refused' => 'kept asking for what it is refused',
        'rejected' => 'kept sending what your site rejects',
        'sign-in' => 'tried one wrong password after another',
        'many-names' => 'tried a wrong password for one name after another. If those were your own people, the first right password lets all of them back in',
        'census' => 'went through the records one after another',
        'disguise' => "claimed to come from inside your site's own network",
        'mask' => "pretended to be one of your site's own pages",
        'verb' => 'used a kind of request that no browser uses',
        'bare-admin' => 'asked for an admin address without signing in',
        'probe' => 'kept sending things that only test for holes',
    ];
    /** So many lines each network is worth in an hour. Somebody who goes by another name with every request fills nobody's log. */
    private const LINES_AN_HOUR = 5;
    /** So many people, and none of them can be told from another: then it is no owner who looks at the website from beside it. */
    private const MANY = 20;
    /** From so many networks they have to come, if each of them is at home where they connect from. */
    private const APART = 3;
    /** So many more servers may stand in front than the owner said. */
    private const MOST_MORE = 4;
    private const PASSES_ON = "has to pass on who comes, in X-Forwarded-For. In nginx that's one line: proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;";
    private const HOUR = 3600;
    private const DAY = 86400;
    /** So long it is known that visitors can be told apart. */
    private const SEEN_FOR = 7 * self::DAY;

    /** @var Store */
    private $store;
    /** @var callable(): int */
    private $now;
    /** @var callable(string): mixed */
    private $writes;
    /** @var string */
    private $letsAllGo;
    /** @var string */
    private $file;
    /** @var int|null */
    private $servers;

    /**
     * @param callable(): int $now
     * @param callable(string): mixed $writes writes one line into the website's log
     * @param string $letsAllGo what the owner does to let everybody go, as the end of a sentence
     * @param string $file where the owner's settings are
     * @param int|null $servers how many servers the owner said stand in front of the website
     */
    public function __construct(Store $store, callable $now, callable $writes, string $letsAllGo, string $file, ?int $servers = null)
    {
        [$this->store, $this->now, $this->writes, $this->letsAllGo, $this->file, $this->servers] = [$store, $now, $writes, $letsAllGo, $file, $servers];
    }

    /** What the owner does to set something: in the environment, or in that file. */
    public function toSet(string $environment, string $inFile): string
    {
        return "set $environment where PHP runs, or $inFile in $this->file";
    }

    /** The end of the sentence "It is locked out, because it ...". */
    public static function did(string $sign, string $path): string
    {
        return str_replace('PATH', self::plainly($path, 120), self::BECAUSE[$sign] ?? 'did what only an attacker does');
    }

    /** Somebody was locked out for so many seconds. */
    public function lockedOut(string $address, string $name, string $sign, string $path, int $seconds): void
    {
        $hours = (int) round($seconds / self::HOUR);
        $held = $hours > 1 ? "$hours hours" : 'an hour';
        $this->says($address, $name, 'locked out', $seconds, static function (string $whom) use ($sign, $path, $held): string {
            return "Cantic Maze locked out $whom for $held, because it " . self::did($sign, $path) . '.';
        }, $this->letsAllGo === '' ? '' : " It isn't told. To let everybody go, $this->letsAllGo.");
    }

    /** Somebody would have been, if the plugin did not only watch. */
    public function watched(string $address, string $name, string $sign, string $path): void
    {
        $this->says($address, $name, 'would lock out', self::HOUR, static function (string $whom) use ($sign, $path): string {
            return "Cantic Maze would lock out $whom, because it " . self::did($sign, $path) . '. It only watches, so nothing happened.';
        });
    }

    /** Somebody did something that the plugin locks out nobody for yet. */
    public function noticed(string $address, string $name, string $sign, string $path): void
    {
        $this->says($address, $name, 'noticed', self::DAY, static function (string $whom) use ($sign, $path): string {
            return "Cantic Maze noticed $whom, because it " . self::did($sign, $path) . '. It locks out nobody for that alone, so nothing happened.';
        });
    }

    /** Somebody is let go. isOver is whether what they were held for turned out to be nothing. It is no news of one who was never named. */
    public function letGo(string $address, string $name, bool $isOver): void
    {
        $note = self::noteOf($address);
        $whom = self::whom($address, $name);
        $who = self::markOf('locked out', $whom);
        if (!isset(($this->store->get($note) ?? [])['who'][$who])) {
            return;
        }
        $this->store->change($note, static function (array $kept) use ($who): array {
            unset($kept['who'][$who]);
            return $kept;
        }, self::DAY);
        ($this->writes)("Cantic Maze let $whom back in: " . ($isOver ? 'it had only been refused what everybody was refused' : 'it signed in properly, and had only been refused things before') . '.');
    }

    /**
     * Somebody comes. Where nobody can be told from anybody else nobody is locked out, and the owner has to hear of that, and of what to set: with the first who came by a server in front, or once
     * many people have come. One who can be told from others says that all is well.
     *
     * @param bool $isKnown whether it is known who it is
     * @param string $connected where the request came from
     */
    public function comes(bool $isKnown, string $connected, array $headers): void
    {
        if ($this->isKept('seen-one')) {
            return;
        }
        if ($isKnown) {
            $this->keep('seen-one', self::SEEN_FOR);
            return;
        }
        $shown = Visitors::shownBy($connected, $headers);
        // Where nothing stands in front, as the owner said, and nothing shows that something does, these are people in their own network.
        if ($this->servers === 0 && !ctype_digit($shown)) {
            return;
        }
        // From a public address whoever says that they came by a server may have made it up.
        $isByServer = $this->servers === null && Visitors::isFromOutside($headers) && !Visitors::isPublic($connected);
        // What only looks whether the website is well comes past the servers in front, often long before anybody else.
        if ((!$isByServer && !Signs::isBrowsers($headers) && !Signs::carriesSignIn($headers)) || $this->isKept('told-unseen')) {
            return;
        }
        $from = 'n' . substr(hash('sha256', 'street ' . Visitors::network($connected)), 0, 4);
        $came = $this->store->change('unseen', static function (array $kept) use ($shown, $from): array {
            $of = $kept['shown'] ?? [];
            return ['count' => ($kept['count'] ?? 0) + 1, 'shown' => [$shown => ($of[$shown] ?? 0) + 1] + $of, 'from' => array_slice([$from => 1] + ($kept['from'] ?? []), 0, self::APART)];
        }, self::DAY);
        if (!$isByServer && $came['count'] < self::MANY) {
            return;
        }
        if (!Log::mayBeSaid($this->keep('told-unseen', self::DAY))) {
            return;
        }
        // One of them may have written something into that header. Most of them have not.
        arsort($came['shown']);
        ($this->writes)("Cantic Maze locks out nobody yet: it can't tell your visitors apart" . $this->toTellApart((string) key($came['shown']), count($came['from']) >= self::APART, $connected));
    }

    /**
     * Somebody came by an address that turned out to be a server on the way, and nobody is locked out behind it until the owner says so. They may have put it there today. Where nobody was ever told
     * from anybody else it has always been there, and that is said already (comes).
     */
    public function handsOnMany(string $address, string $connected, array $headers): void
    {
        if (!$this->isKept('seen-one') || $this->isKept('told-many')) {
            return;
        }
        // So many have to be counted for the visitor to be found. Where none does it, that server says nothing of who comes.
        [$first, $servers] = [($this->servers ?? 0) + 1, null];
        for ($more = $first; $more < $first + self::MOST_MORE && $servers === null; $more++) {
            $servers = Visitors::isPublic(Visitors::told($connected, $headers, $more)[0]) ? $more : null;
        }
        Log::mayBeSaid($this->keep('told-many', self::DAY)) && ($this->writes)('Cantic Maze locks out nobody who comes by ' . self::plainly($address, 60) . ": many people do, so that's a server on the way. Did you put it in front of your site, such as a load balancer or a CDN? Then "
            . $this->toTrust($servers ?? $first) . '.' . ($servers === null ? ' It also ' . self::PASSES_ON : ''));
    }

    /** Whether such a note is there, and was written by what the owner says now of the servers in front: once they say something else all of that is found out anew. */
    private function isKept(string $note): bool
    {
        $kept = $this->store->get($note);
        return $kept !== null && ($kept['servers'] ?? null) === $this->servers;
    }

    private function keep(string $note, int $seconds): bool
    {
        return $this->store->put($note, ['servers' => $this->servers], $seconds);
    }

    /** What an owner does to say how many servers stand in front. */
    private function toTrust(int $servers): string
    {
        return $this->toSet("CANTIC_TRUST_PROXY=$servers", "'proxies' => $servers");
    }

    /** What an owner does about that, as the end of the sentence. shown is what most of the requests say of what stands in front (Visitors::shownBy), and areApart whether they connect from many places. */
    private function toTellApart(string $shown, bool $areApart, string $connected): string
    {
        // A web server that puts each visitor's address in the place of its own may take the addresses out that came along. Then only the name of the server in front is left.
        if ($areApart && in_array($shown, ['direct', ''], true) && Visitors::isPublic($connected)) {
            return '. Their requests say that a server handed them on, but your web server seems to know each of them by their own address already. If so, ' . $this->toTrust(0) . '.';
        }
        // Each server in front adds the address that it was reached from.
        $addresses = ctype_digit($shown) ? (int) $shown : 0;
        $count = $addresses . ($addresses === 1 ? ' address comes' : ' addresses come') . ' with each request';
        if ($this->servers !== null) {
            return $addresses > 0 && $addresses !== $this->servers
                ? ". The number of servers in front is set to $this->servers, but $count. So " . $this->toTrust($addresses) . '.'
                : '. What stands in front of your web server ' . self::PASSES_ON . ' If nothing does, ' . $this->toTrust(0) . '.';
        }
        return ', because all of them reach your web server from ' . ($connected === '' ? 'no address at all' : self::plainly($connected, 60)) . '. If something stands in front of it, such as Caddy, Traefik, a load balancer or another nginx, '
            . $this->toTrust(max(1, $addresses)) . ($addresses === 0 ? ' (2 if there are two of them). It also ' . self::PASSES_ON : ($addresses === 1 ? '.' : ", because $count.")) . ' If nothing does, set it to 0.';
    }

    /**
     * Says something of somebody, once for so many seconds.
     *
     * @param callable(string): string $line given whom it is about
     * @param string $hint what is said along with it once a day
     */
    private function says(string $address, string $name, string $what, int $seconds, callable $line, string $hint = ''): void
    {
        [$now, $whom, $note] = [($this->now)(), self::whom($address, $name), self::noteOf($address)];
        $who = self::markOf($what, $whom);
        if ((($this->store->get($note) ?? [])['who'][$who] ?? 0) > $now) {
            return;
        }
        $count = 0;
        $this->store->change($note, static function (array $kept) use ($now, $who, $seconds, &$count): array {
            $named = array_filter($kept['who'] ?? [], static function (int $until) use ($now): bool {
                return $until > $now;
            });
            if (isset($named[$who])) {
                // Another request of theirs has just said it.
                return $kept;
            }
            $kept = $now - ($kept['since'] ?? 0) < self::HOUR ? $kept : ['since' => $now, 'count' => 0];
            $count = $kept['count'] + 1;
            return ['count' => $count, 'who' => $count > self::LINES_AN_HOUR ? $named : $named + [$who => $now + $seconds]] + $kept;
        }, self::DAY);
        if ($count === self::LINES_AN_HOUR + 1) {
            ($this->writes)("Cantic Maze $what more of them at " . self::plainly($address, 60) . '. For an hour nothing more is written down of that address.');
        } elseif ($count > 0 && $count <= self::LINES_AN_HOUR) {
            $isNew = $hint !== '' && $this->store->get('told-hint') === null;
            $isNew && $this->store->put('told-hint', [true], self::DAY);
            ($this->writes)($line($whom) . ($isNew ? $hint : ''));
        }
    }

    private static function whom(string $address, string $name): string
    {
        return self::plainly($address, 60) . ' (' . (self::plainly($name, 80) ?: 'it says no name') . ')';
    }

    /** By what it is kept who was named already. */
    private static function markOf(string $what, string $whom): string
    {
        return 'w' . substr(hash('sha256', "$what $whom"), 0, 16);
    }

    private static function noteOf(string $address): string
    {
        return 'l-said-' . substr(hash('sha256', Visitors::network($address)), 0, 16);
    }

    /** Something that somebody else wrote, as it may stand in a log: on one line, in plain letters, and not for ever. */
    private static function plainly(string $text, int $most): string
    {
        $plain = (string) preg_replace('/[^\x20-\x7e]/', '?', $text);
        return strlen($plain) > $most ? substr($plain, 0, $most) . '...' : $plain;
    }
}
