<?php
// The rules the plugin goes by: the very same file the JavaScript plugin has (rules.json).
//
// It says what a hunt looks like and nothing else: it cannot make the plugin send anything, name
// a visitor or run anything. A newer one can come with the maze service's list. It is taken only
// with a signature made with a key that no server of ours can use, and only after it was tried out: every
// pattern has to be quick, and none may see a hunt in what ordinary visitors do.

namespace Cantic\Maze;

// Some versions of PCRE cannot be trusted with the machine code that they make of patterns on ARM. A host may not say what kind of machine it is:
// then it is taken for one, since this only costs the plugin a little time.
if ((float) PCRE_VERSION >= 10.34 && (float) PCRE_VERSION < 10.42 && in_array(function_exists('php_uname') ? strtolower(php_uname('m')) : '', ['aarch64', 'arm64', ''], true)) {
    is_file(__DIR__ . '/Patterns.php') && require_once __DIR__ . '/Patterns.php';
}

final class Rules
{
    /** The public half of the key that rules, and new versions of this plugin, are signed with. */
    public const KEY = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEYvHm4sEg4CAoulD1pBpgNncaNC9Kdur3LD6Gvhq4vN9cNlBX4RPsWyMBAA99v7AFs1FjsUtXxJaraevCk12tJA==';

    /** The rules this plugin came with. */
    private const BUILT = __DIR__ . '/../rules.json';
    private const LONGEST = 200000;
    private const BARS = ['missing', 'missingPages', 'refusedBare', 'refused', 'rejected', 'signIns', 'records', 'together', 'timesServed'];
    private const PARTS = ['signs', 'known', 'sent', 'addresses', 'visitors', 'leaks', 'enough', 'people', 'off', 'noted'];

    /** @var array<string, mixed> The rules as they are written. PHP reads them anew with every request, and an ordinary one takes few of them: so each part is made ready once somebody asks for it. */
    private $written;
    /** @var bool Whether these have been read before, and every pattern in them was seen to work. */
    private $areTried;

    /** @var int */
    public $number;
    /** @var array<string, mixed> The signs, what is looked at of what was sent (Sent.php), the addresses, the visitors and the leaks, with every pattern ready to run. */
    public $signs;
    public $sent;
    public $addresses;
    public $visitors;
    public $leaks;
    /** @var array<int, array<string, string>> Holes that everybody knows of: for each, what a request has to say to go through it. What is left out may be anything. */
    public $known;
    /** @var array<string, int> How much is a hunt: in a program, and in what has the shape of a person's browser. */
    public $enough;
    public $people;
    /** @var array<string, bool> Signs that are switched off. */
    public $off;
    /** @var array<string, bool> Signs that are only noted: the owner is told, and nobody is locked out for it. */
    public $noted;

    /** @var self|null */
    private static $current = null;

    public static function current(): self
    {
        if (self::$current === null) {
            self::$current = self::tried((string) @file_get_contents(self::BUILT));
        }
        return self::$current;
    }

    public static function goBy(self $rules): void
    {
        self::$current = $rules;
    }

    /** Reads rules as they are written. It throws when anything in them is not what it should be. */
    public static function read(string $text): self
    {
        $rules = new self($text, false);
        foreach (self::PARTS as $part) {
            $rules->$part;
        }
        return $rules;
    }

    /** The same for rules that were read before: those this plugin came with, and newer ones that it has taken. */
    public static function tried(string $text): self
    {
        return new self($text, true);
    }

    private function __construct(string $text, bool $areTried)
    {
        $written = strlen($text) <= self::LONGEST ? json_decode($text, true) : null;
        if (!is_array($written) || !is_int($written['number'] ?? null) || $written['number'] < 1) {
            throw new \RuntimeException('they cannot be read');
        }
        foreach (['signs', 'addresses', 'visitors', 'leaks'] as $part) {
            if (!is_array($written[$part] ?? null)) {
                throw new \RuntimeException("they have no $part"); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- caught here, and shown to nobody
            }
        }
        [$this->number, $this->written, $this->areTried] = [$written['number'], self::filledIn($written), $areTried];
        // What is not there is asked for in another way: __get.
        unset($this->signs, $this->known, $this->sent, $this->addresses, $this->visitors, $this->leaks, $this->enough, $this->people, $this->off, $this->noted);
    }

    /** Makes a part ready, the first time that it is asked for. */
    public function __get(string $part)
    {
        $written = $this->written[$part] ?? null;
        switch ($part) {
            case 'signs':
                return $this->signs = $this->signsOf($written);
            case 'known':
                return $this->known = $written === [] ? [] : array_map([$this, 'hole'], self::entries($written));
            case 'sent':
                return $this->sent = $this->patterns($written, ['read', 'secret', 'signIn', 'signInBy', 'everyTime', 'everyTimeIn', 'outside', 'runs', 'hook']) + $this->sets($written, ['narrow', 'places', 'searches', 'texts', 'programs', 'pages', 'words', 'inNarrow', 'inPlaces', 'inSearches', 'inTexts', 'inOthers', 'inForms', 'inToolsOthers']);
            case 'addresses':
                return $this->addresses = ['lures' => $this->patternsIn($written['lures'] ?? null)] + $this->patterns($written, ['api', 'signIn', 'signInToo', 'record', 'callback', 'byThemselves', 'common', 'things']) + $this->sets($written, ['guessed']);
            case 'visitors':
                return $this->visitors = ['keyHeaders' => $this->texts($written['keyHeaders'] ?? null)] + $this->patterns($written, ['byHand', 'notASignIn', 'keyFields', 'saysNothing']);
            case 'leaks':
                return $this->leaks = $this->leaksOf($written);
            case 'enough':
            case 'people':
                return $this->$part = self::counts($written, self::BARS);
            case 'off':
            case 'noted':
                return $this->$part = $written === [] ? [] : $this->set($written);
        }
        throw new \LogicException("rules have no $part"); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- caught here, and shown to nobody
    }

    private function signsOf(array $signs): array
    {
        $inText = function ($entry): array {
            return [self::text($entry[0] ?? null), $this->pattern($entry[1] ?? null)];
        };
        return [
            'inText' => array_map($inText, self::entries($signs['inText'] ?? null)),
            'inBare' => $signs['inBare'] === [] ? [] : array_map($inText, self::entries($signs['inBare'])),
            'methodHeaders' => $this->texts($signs['methodHeaders'] ?? null),
            'addressHeaders' => $this->texts($signs['addressHeaders'] ?? null),
            'claims' => $this->texts($signs['claims'] ?? null),
        ] + $this->sets($signs, ['freeText', 'usualMethods', 'odd']) + $this->patterns($signs, ['climbInPath', 'climbInQuery', 'lineInPath', 'exploit', 'pollution', 'loneQuote', 'plain', 'staffOnly', 'tools', 'itself']);
    }

    private function leaksOf(array $leaks): array
    {
        $made = ['people' => self::counts($leaks['people'] ?? null, ['data', 'page', 'many'])];
        foreach (['inside', 'keys', 'dump'] as $name) {
            $made[$name] = $this->patternsIn($leaks[$name] ?? null);
        }
        foreach (['details', 'contacts', 'names'] as $name) {
            [$made[$name], $made['called'][$name]] = $this->inData($leaks[$name] ?? null);
        }
        // Names in an answer: some have letters that are more than one byte in PHP.
        $inUtf8 = static function (string $looksLike): string {
            return $looksLike . 'u';
        };
        $made['places'] = $inUtf8($this->pattern($leaks['places'] ?? null));
        $made['whose'] = array_map($inUtf8, $this->patterns((array) ($leaks['whose'] ?? []), ['follows', 'at', 'person']));
        return $made + $this->patterns($leaks, ['forAnyone', 'feeds', 'toKeep', 'keptInside', 'peoples', 'business', 'persons', 'data', 'asks', 'read', 'field']);
    }

    /**
     * What is said of people, each detail as it stands in data: "customer_phone": "+34 600 111 222". And how the name alone looks: where nothing is called
     * like that nothing has to be looked for. Some of it has letters that are more than one byte in PHP. So these are looked for in a text that is written in
     * UTF-8 (Leaks::detailsIn).
     *
     * @return array{0: string[], 1: string[]}
     */
    private function inData($written): array
    {
        [$inData, $byName] = [[], []];
        foreach ($written === [] ? [] : self::entries($written) as $detail) {
            [$called, $looksLike] = [self::text($detail[0] ?? null), self::text($detail[1] ?? null)];
            $inData[] = $this->pattern('(?i)"([a-z0-9_-]{0,40}' . $called . ')"\s{0,20}:\s{0,20}(?:"(' . $looksLike . ')"|(\d{7,20}))') . 'u';
            $byName[] = $this->pattern('(?i)^[a-z0-9_-]{0,40}(?:' . $called . ')$') . 'u';
        }
        return [$inData, $byName];
    }

    /** @return array<string, string> Those with these names, each ready to run. */
    private function patterns(array $written, array $names): array
    {
        $made = [];
        foreach ($names as $name) {
            $made[$name] = $this->pattern($written[$name] ?? null);
        }
        return $made;
    }

    /** @return string[] */
    private function patternsIn($written): array
    {
        return array_map([$this, 'pattern'], $this->texts($written));
    }

    /** @return array<string, array<string, bool>> */
    private function sets(array $written, array $names): array
    {
        $made = [];
        foreach ($names as $name) {
            $made[$name] = $this->set($written[$name] ?? null);
        }
        return $made;
    }

    /** @return array<string, int> */
    private static function counts($written, array $names): array
    {
        $made = [];
        foreach ($names as $name) {
            $made[$name] = self::count($written[$name] ?? null);
        }
        return $made;
    }

    /** Rules from before there were some of these parts say nothing of them, and what the plugin came with goes on. */
    private static function filledIn(array $written): array
    {
        $built = null;
        $usual = static function (string $part) use (&$built): array {
            $built = $built ?? json_decode((string) @file_get_contents(self::BUILT), true);
            return $built[$part] ?? [];
        };
        $written['known'] = $written['known'] ?? [];
        $written['noted'] = $written['noted'] ?? $usual('noted');
        $written['signs']['plain'] = $written['signs']['plain'] ?? $usual('signs')['plain'] ?? null;
        $written['signs']['inBare'] = $written['signs']['inBare'] ?? [];
        $written['sent'] = $written['sent'] ?? $usual('sent');
        foreach (['signInBy', 'everyTime', 'everyTimeIn', 'hook', 'inForms', 'pages'] as $name) {
            $written['sent'][$name] = $written['sent'][$name] ?? $usual('sent')[$name] ?? null;
        }
        foreach (['common', 'guessed', 'things'] as $name) {
            $written['addresses'][$name] = $written['addresses'][$name] ?? $usual('addresses')[$name] ?? null;
        }
        $written['visitors']['saysNothing'] = $written['visitors']['saysNothing'] ?? $usual('visitors')['saysNothing'] ?? null;
        foreach (['feeds', 'peoples', 'business', 'persons', 'data', 'asks', 'places', 'whose', 'keys', 'details', 'contacts', 'names'] as $name) {
            $written['leaks'][$name] = $written['leaks'][$name] ?? $usual('leaks')[$name] ?? null;
        }
        $written['leaks']['people']['many'] = $written['leaks']['people']['many'] ?? $usual('leaks')['people']['many'] ?? null;
        return $written;
    }

    /** A hole that everybody knows of. One that names nothing would be found in everything. */
    private function hole($written): array
    {
        if (!is_array($written) || !is_string($written['hole'] ?? null) || array_intersect(['address', 'header', 'sent'], array_keys($written)) === [] || (array_key_exists('says', $written) && !array_key_exists('header', $written))) {
            throw new \RuntimeException('a known hole says nothing of what goes through it');
        }
        $made = array_key_exists('header', $written) ? ['header' => strtolower(self::text($written['header']))] : [];
        foreach (['method', 'address', 'says', 'sent'] as $name) {
            if (array_key_exists($name, $written)) {
                $made[$name] = $this->pattern($written[$name]);
            }
        }
        return $made;
    }

    /** PHP steps over the second of two letters that end a line, unless a pattern names one of them. This names one, and looks for nothing. */
    private const NAMES_AN_END = '(?(DEFINE)\r)';

    /**
     * A pattern as it is written for both languages, as this one runs it: there "any letter" is neither of the two that end a line. And
     * what stands for something that a bracket held is nothing at all in JavaScript where that bracket held nothing. PHP has to be told so.
     */
    private function pattern($written): string
    {
        $written = $this->areTried ? $written : self::text($written);
        $flags = 'D';
        if (strncmp($written, '(?i)', 4) === 0) {
            $written = substr($written, 4);
            $flags .= 'i';
        }
        if (preg_match('/\\\\[1-9]/', $written) === 1) {
            $written = (string) preg_replace('/\\\\[^1-9](*SKIP)(*F)|\\\\([1-9])/s', '(?($1)\\\\$1)', $written);
        }
        $pattern = '~(*ANYCRLF)' . str_replace('~', '\~', $written) . self::NAMES_AN_END . "~$flags";
        if (!$this->areTried && @preg_match($pattern, '') === false) {
            throw new \RuntimeException('a pattern is broken');
        }
        return $pattern;
    }

    /** What a trick is at most as long as, and how much of a text is read at once where PHP gives up on the whole of it. */
    public const LONGEST_TRICK = 1000;
    private const A_PIECE = 2 * self::LONGEST_TRICK;

    /**
     * Whether a pattern finds something in a text. PHP gives up on one that takes too long, or too much memory, and says neither yes nor
     * no then (pcre.backtrack_limit, which many a host sets low). That is never taken for a no: the text is read again piece by piece, and
     * whatever is as long as a trick at most stands whole in one of them. Where it gives up on such a piece as well, that counts as found.
     */
    public static function finds(string $pattern, string $text): bool
    {
        $is = @preg_match($pattern, $text);
        if ($is !== false || !self::hasGivenUp()) {
            return $is === 1;
        }
        foreach (self::piecesOf($text) as $piece) {
            if (@preg_match($pattern, $piece) !== 0) {
                return true;
            }
        }
        return false;
    }

    /**
     * Hands over what a pattern finds in a text, one after another and no more than so many, in the same way. It returns how many
     * those were. Where PHP gives up on the whole of it, some may be handed over twice.
     *
     * @param callable(string[]): void $take is given what was found, and what each of the pattern's brackets holds
     */
    public static function each(string $pattern, string $text, int $most, callable $take): int
    {
        $hand = static function (array $found) use ($take): string {
            $take($found);
            return '';
        };
        if (@preg_replace_callback($pattern, $hand, $text, $most, $count) !== null || !self::hasGivenUp()) {
            return (int) $count;
        }
        $all = 0;
        foreach (self::piecesOf($text) as $piece) {
            if ($all < $most) {
                @preg_replace_callback($pattern, $hand, $piece, $most - $all, $count);
                $all += (int) $count;
            }
        }
        return $all;
    }

    /** Whether PHP gave up on the last pattern, and it is not the pattern that is broken. */
    private static function hasGivenUp(): bool
    {
        return in_array(preg_last_error(), [PREG_BACKTRACK_LIMIT_ERROR, PREG_RECURSION_LIMIT_ERROR, PREG_JIT_STACKLIMIT_ERROR], true);
    }

    /** @return \Generator<string> A text in pieces, each beginning in the middle of the one before. */
    private static function piecesOf(string $text): \Generator
    {
        for ($at = 0; $at === 0 || $at + self::LONGEST_TRICK < strlen($text); $at += self::A_PIECE - self::LONGEST_TRICK) {
            yield substr($text, $at, self::A_PIECE);
        }
    }

    private static function text($written): string
    {
        if (!is_string($written) || $written === '' || strlen($written) > 2000) {
            throw new \RuntimeException('something is missing or too long');
        }
        return $written;
    }

    private static function entries($written): array
    {
        if (!is_array($written) || $written === [] || count($written) > 300) {
            throw new \RuntimeException('a list is missing or too long');
        }
        return array_values($written);
    }

    /** @return string[] */
    private function texts($written): array
    {
        return $this->areTried ? $written : array_map([self::class, 'text'], self::entries($written));
    }

    /** @return array<string, bool> */
    private function set($written): array
    {
        return array_fill_keys($this->texts($written), true);
    }

    private static function count($written): int
    {
        if (!is_int($written) || $written < 1 || $written > 10000) {
            throw new \RuntimeException('a number is missing');
        }
        return $written;
    }

    // ---- newer ones

    /** What ordinary visitors ask for. No rule may see a hunt in any of it. */
    private const ORDINARY_ADDRESSES = [
        '/', '/products/blue-gloves-medium', '/es/productos/guantes-de-nitrilo', '/blog/2026/12/our-new-shop', '/cart', '/checkout/step-2', '/account/orders/1041', '/api/cart', '/api/products', '/search',
        '/wp-content/uploads/2026/12/photo.jpg', '/category/men%27s-shoes', '/caf%C3%A9-men%C3%BA', '/a/b/c/d/e', '/_next/data/build/index.json', '/users/9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
        // Milk, in the way older Korean shops write it, and a word in Latin letters of an older website.
        '/shop/search?keyword=%BF%EC%C0%AF', '/shop/%C0%AF%C0%AE', '/buscar?palabra=se%F1ora%20%26%20caf%E9',
        // Links as they stand on websites, found among thirty million of them: with the end of a line in the middle, a letter that was written as a word, a folder called
        // root, the window around a larger picture in TYPO3, and words without a name.
        '/papers/w22682%0Ahttp:/www.example.org/papers/w22682.ack', '/index.php/About_the_open_web_%0Aproject', '/houses/mount-royal%0D/new', '/staff/Meyer,Andr_eacute;/index.php', '/view/5:field=services;/documents',
        '/index.php?eID=tx_cms_showpic&file=uploads%2Fpics%2Fa.jpg&width=800m&bodyTag=%3Cbody%20bgColor%3D%22white%22%3E&wrap=%3Ca%20href%3D%22javascript%3Aclose%28%29%3B%22%3E%20%7C%20%3C%2Fa%3E',
        '/search?men%27s+shoes', '/view?2026/12/a.jpg', '/go?https://shop.example.com/a?b=c', '/?print&page', '/list?a,b;c',
        // A page's own script asks its server in a language, and tells a counter which page somebody was on and what they pressed.
        '/api/graphql?query=query+Me%28%24a%3A+Int%21%29+%7B%0A++customer%28a%3A+%24a%29+%7B%0A++++id%0A++++email%0A++%7D%0A%7D&variables=%7B%22a%22%3A1%7D',
        '/collect?dl=https%3A%2F%2Fshop.example.com%2Fa%3Fsize%3D42%26sort%3D-price&rl=https%3A%2F%2Fwww.example.net%2F&el=%7B%22destination%22%3A%22javascript%3Avoid(0)%3B%22%2C%22id%22%3A%22%22%7D',
        '/log.gif?v=%7B%22filters%22%3A%22---%22%2C%22article%22%3Anull%2C%22text%22%3A%22-------%22%7D', '/cart?_dargs=/web-inf/fragments/product/list.jspf.cartform', '/suggest?prefix=ha&last=%00&n=11', '/pixel;r=1;image.https%3A%2F%2Fassets%252Eexample%252Ecom%2Fphotos%2Fa.jpg',
        '/wp-admin/post.php?post=12&action=edit', '/wp-json/wp/v2/posts?per_page=10', '/?p=12', '/?s=gloves', '/wp-login.php?redirect_to=https%3A%2F%2Fshop.example.com%2Fwp-admin%2F&reauth=1',
    ];
    private const ORDINARY_VALUES = [
        'blue gloves', "men's shoes size 42", 'rock and roll', 'select a colour', "O'Brien & Sons", 'https://shop.example.com/pricing?ref=mail', '2026-12-22T10:00:00Z', 'ana@example.com', '100% cotton', 'drop-shipping', 'union jack flag',
        'script writing course', 'C:/photos', '{"a":1}', '<3', '1=1 table for two',
        // Names of products, courses and campaigns, what an address says of a filter, and what people paste.
        'Wave & Curl Cream', 'Relax & Sleep 60 caps', 'Deep Sleep (60 capsules)', 'Rest & Sleep (24h)', 'Men\'s & Women\'s', 'Kids\' and Women\'s shoes', 'Alert (3)', 'R&D', 'Nuts, Bolts & Screws',
        'Dunkin\'', 'TV 55"', '2" x 4" x 8\'', '7\' or 8\' boards', 'Drill 1/2" -- 20V', '"Best of" Vinyl', 'C# in Depth', 'Dyson & Curl attachment', 'JavaScript: The Good Parts',
        'SQL: Union Select and Joins', 'Linux: sleep, cat & curl basics', 'Select * From Life', 'Drop Table Tennis', 'CPU Benchmark (2026)', 'c++;c#', 'Shoes; create account later',
        'status="open" AND priority="high"', 'name eq \'Milk\' and price lt 5', '(status=\'active\' && created>\'2026-01-01\')', 'price>10 and price<20', 'color:\'red\' or size:\'M\'',
        'project = "ABC" AND status in ("Open")', 'startswith(Name,\'Al\') or City eq \'Rome\'', 'file:///C:/Users/me/page.html', '../../dashboard', 'com.shop.app://oauth', '{{contact.EMAIL}}',
        'Calle 5 # 23-40, Apt 3', '123 "B" St', "When: 5pm\nLocation: Madrid", '=SUM(A1:A3)', '-price,name', 'Spring -- Sale',
        'boys\'', 'girls\'', 'Ladies\'', 'return event.key != \'Enter\';', 'javascript:addToCart(\'btn_2886613\');', '$set', '#1 (24h); #2 (48h)',
        '../../assets/photo.png', '../../../uploads/2026/12/photo 1.jpg', 'javascript:void(0)', 'javascript:void(0);', 'javascript://', 'https%3A%2F%2Fshop%2Eexample%2Ecom%2Foffers',
    ];
    /** The same of what they send: by which kind, and what. */
    private const ORDINARY_SENT = [
        ['application/json', '{"email":"ana.o\'brien+shop@mail.net","password":"x\' or \'1\'=\'1","remember":true}'],
        ['application/json', '{"items":[{"id":1041,"sku":"TV-55\\"","quantity":2,"price":"1,299.00"}],"date":"2026-12-24","phone":"+52 (55) 1234-5678 ext. 9","note":"rock \'n\' roll; select from the menu -- thanks"}'],
        ['application/json', '{"query":"mutation($email: String!) { signUp(email: $email, plan: \\"pro\\") { id } }","variables":{"email":"ana@mail.net"}}'],
        ['application/json', '{"title":"How to read /etc/passwd?","content":"My form was sent <script>alert(1)</script> and \' or 1=1 -- and ${jndi:x}. What was that?","type":"question","url":"https://shop.example.com/a?b=1&c=../d"}'],
        ['application/x-www-form-urlencoded', 'email=ana%40mail.net&name=O%27Brien+%26+Sons&message=What%27s+the+%22price%22+or+is+it+%3D+0%3F&page=2&sort=-price'],
        ['application/xml', '<?xml version="1.0"?><!DOCTYPE order SYSTEM "http://example.com/order.dtd"><order><id>7</id><email>ana@mail.net</email></order>'],
        ['text/plain;charset=UTF-8', '["$undefined",{"email":"ana@mail.net","quantity":"$n12"}]'],
        ['application/x-www-form-urlencoded', 'name=Ana&website=www.example.com&about=I+make+%3Cb%3Echairs%3C%2Fb%3E+and+tables&message=Your+page+says+%3Cscript%3Ealert(1)%3C%2Fscript%3E+at+the+top%2C+what+is+that%3F&rating=%3C3'],
        // How a form of WordPress's comes, and what its own pages and a shop send.
        ['application/x-www-form-urlencoded', 'log=ana&pwd=x%27+or+%271%27%3D%271&wp-submit=Log+In&redirect_to=https%3A%2F%2Fshop.example.com%2Fwp-admin%2F&testcookie=1'],
        ['application/x-www-form-urlencoded; charset=UTF-8', 'action=add_to_cart&product_id=1041&quantity=2&security=0a1b2c3d4e&billing_email=ana%40mail.net&billing_phone=%2B34+600+111+222&url=https%3A%2F%2Fana.example%2F&comment=Isn%27t+it+%22great%22%3F'],
    ];
    /** And what pages send by themselves: a recording of what somebody did, pieces of the page, and the words of a counter. No program that a person runs by hand sends any of that. */
    private const ORDINARY_SENT_BY_PAGES = [
        ['application/json', '{"root":"<html><head></head><body onload=\"a.b();\"></body></html>","onkeydown":"return event.key != \'Enter\';","destination":"javascript:void(0);","path":"C:\\\\Windows\\\\System32\\\\app.exe"}'],
        ['application/x-www-form-urlencoded', 'data={"$token":"a1","$distinct_id":"b2","$set":{"$os":"iOS","plan":"pro"}}'],
        ['application/x-www-form-urlencoded', 'ev=click&button=%7B%22innerText%22%3A%22Buy%22%2C%22html%22%3A%22%3Cimg+src%3D%5C%22a.jpg%5C%22+onload%3D%5C%22a.b()%5C%22%3E%22%7D'],
        ['text/plain;charset=UTF-8', '{"Args":["content-length: 29\\r\\ncontent-type: application/json\\r\\n"]}'],
        ['', "\x06\u{fffd}=\x01`ls\\c'; \"--\x1f&\x02\$pass=\x03\$ne"],
    ];
    private const NASTY = ['a', '0', '/', '../', '%2e', "'", '"a_', "' or ", ' ', "\n", '<a ', '@a.', 'A_', '=', '(', 'x-'];
    /** How long one pattern may take over one text, in seconds. The built-in ones take a hundredth of it. */
    private const QUICK = 0.05;
    /** What is said of rules that took too long. On another day the same machine may be less busy. */
    public const TOO_SLOW = 'they are too slow';

    /** Why a set of rules must not be used, or null when nothing speaks against it. */
    public static function speaksAgainst(self $rules, self $usual): ?string
    {
        foreach (['enough', 'people'] as $whose) {
            foreach ($usual->$whose as $name => $was) {
                $now = $rules->$whose[$name];
                if ($now < max(1, intdiv($was, 2)) || $now > 2 * $was) {
                    return "$name is $now, and was $was";
                }
            }
        }
        $headers = [
            'user-agent' => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
            'accept' => 'text/html,application/xhtml+xml', 'accept-language' => 'es-MX,es;q=0.9', 'sec-fetch-site' => 'same-origin', 'sec-fetch-mode' => 'navigate', 'sec-fetch-dest' => 'document',
            'cookie' => 'session=abc; _ga=GA1.2.3', 'x-forwarded-for' => '203.0.113.9',
        ];
        $targets = self::ORDINARY_ADDRESSES;
        foreach (self::ORDINARY_VALUES as $value) {
            $value = rawurlencode($value);
            array_push($targets, "/search?q=$value", "/pricing?note=$value", "/checkout?city=$value&page=2");
        }
        foreach ($targets as $target) {
            foreach (array_merge(Signs::of('GET', $target, $headers, $rules), Signs::of('POST', $target, $headers, $rules)) as $found) {
                if (!isset($rules->signs['odd'][$found['sign']])) {
                    return "they see a hunt in $target";
                }
            }
            foreach ($rules->addresses['lures'] as $lure) {
                if (preg_match($lure, $target) === 1) {
                    return "they see a hunt in $target";
                }
            }
        }
        foreach (array_merge(self::ORDINARY_SENT, self::ORDINARY_SENT_BY_PAGES) as $at => [$type, $text]) {
            foreach ([[true, false], [false, false], [true, true], [false, true]] as [$isBare, $isTool]) {
                if (!($isTool && $at >= count(self::ORDINARY_SENT)) && Sent::signs($type, $text, false, $isBare, $isTool, false, $rules) !== []) {
                    return 'they see a hunt in ' . substr($text, 0, 60);
                }
            }
            foreach (self::ORDINARY_ADDRESSES as $target) {
                if (Signs::goesThroughKnownHole('POST', $target, ['content-type' => $type, 'next-action' => '40a1'], $text, $rules)) {
                    return 'they see a hunt in ' . substr($text, 0, 60);
                }
            }
        }
        // PHP gives up on a pattern that gets out of hand, and says so. Such a one is not taken.
        foreach ([$rules->signs, $rules->known, $rules->sent, $rules->addresses, $rules->visitors, $rules->leaks] as $part) {
            foreach (self::everyPattern($part) as $pattern) {
                foreach (self::NASTY as $piece) {
                    $text = substr(str_repeat($piece, 6000), 0, 6000) . '!';
                    // Three times, before it is held against the pattern: the machine may have been busy with something else.
                    for ($try = 1; !self::isQuick($pattern, $text); $try++) {
                        if ($try === 3) {
                            return self::TOO_SLOW . ', at ' . substr($pattern, 0, 60);
                        }
                    }
                }
            }
        }
        return null;
    }

    private static function isQuick(string $pattern, string $text): bool
    {
        $started = microtime(true);
        return @preg_match($pattern, $text) !== false && microtime(true) - $started <= self::QUICK;
    }

    private static function everyPattern(array $part): array
    {
        $found = [];
        array_walk_recursive($part, static function ($value) use (&$found) {
            if (is_string($value) && strncmp($value, '~', 1) === 0) {
                $found[] = $value;
            }
        });
        return $found;
    }

    /** Whether something was signed with our key: two numbers of 32 bytes, one after the other, as browsers write a signature. */
    public static function isSigned(string $bytes, string $signature, string $key = self::KEY): bool
    {
        $raw = base64_decode($signature, true);
        if ($raw === false || strlen($raw) !== 64 || !function_exists('openssl_verify')) {
            return false;
        }
        $whole = '';
        foreach (str_split($raw, 32) as $number) {
            $number = ltrim($number, "\0");
            if ($number === '' || ord($number[0]) > 127) {
                $number = "\0" . $number;
            }
            $whole .= "\x02" . chr(strlen($number)) . $number;
        }
        $pem = "-----BEGIN PUBLIC KEY-----\n" . chunk_split($key, 64, "\n") . "-----END PUBLIC KEY-----\n";
        return @openssl_verify($bytes, "\x30" . chr(strlen($whole)) . $whole, $pem, OPENSSL_ALGO_SHA256) === 1;
    }

    /** Takes newer rules, or says why not. */
    public static function take(string $text, string $signature, string $key = self::KEY): ?string
    {
        if (!self::isSigned($text, $signature, $key)) {
            return 'they are not signed by us';
        }
        try {
            $newer = self::read($text);
            if ($newer->number <= self::current()->number) {
                return 'they are not newer';
            }
            $against = self::speaksAgainst($newer, self::tried((string) @file_get_contents(self::BUILT)));
        } catch (\Throwable $error) {
            return 'they cannot be read: ' . $error->getMessage();
        }
        if ($against === null) {
            self::$current = $newer;
        }
        return $against;
    }
}
