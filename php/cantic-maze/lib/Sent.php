<?php
// What was sent with a request: a form, or what a page's own script or a program sends as data. The same as
// sent.ts of the JavaScript plugin, and php/test checks that both come to the same.
//
// The very first request of something that knows its way can be the one that breaks in, and then the trick
// is seldom in the address: it is in the form. So what is sent is looked at for the same signs as an
// address (Signs.php), here, on the website's own machine. Nothing of it is written down or told to
// anybody: that there was a sign is all that is ever said of it.
//
// People write all kinds of things into forms: an apostrophe, a price in inches, a question about a
// database, a page of code. None of that may ever cost them anything. So a sign counts in a field that
// nobody writes a sentence in: a number, a mail address, a date, the order of a list. In a message, a title, a
// search, and in a field whose name says nothing, it counts only where the trick is all that the field says: whoever
// tells of one, or asks about one, says more than that. A password is never looked at, whoever sends it.
//
// Which fields are which is in rules.json. How a form is read, whichever way it is written, is in Reading.php. A form that
// PHP takes apart by itself is looked at as PHP has it: that is what the website reads, whatever else it looks like.

namespace Cantic\Maze;

final class Sent
{
    /** What was sent is looked at in pieces of this size, to its end. */
    public const LOOKED_AT = 131072;
    /** So much is opened of what was pressed on its way: a little of it can become very much. */
    private const MOST_OPENED = 524288;
    /** What one field says is looked at in steps of this. */
    private const A_STEP = 16384;
    /** So much of each stands in the next one too. */
    private const TWICE = 2000;
    /**
     * So many fields of a piece are read one by one. Where there are more, the others are read as a few texts: nobody can keep a server busy
     * with a form, and nobody can hide a trick behind a thousand others.
     */
    private const READ_ONE_BY_ONE = 500;
    /** What stands between two of them then. No trick goes on over it. */
    private const BETWEEN = ' _ ';
    /** Whoever is signed in may keep whole texts in a field that is named like a small one: the words of a message that the shop sends, under "order_email". */
    private const LONGEST_SHORT = 1000;
    private const IS_A_TEXT = '~[\r\n]|<[a-z!/]~i';
    /** A whole question to a database, from its first word on. A trick never begins like that: it goes on where somebody else's question stops. Staff keep them in tools of their own. */
    private const IS_A_STATEMENT = '/^\s*(?:select|insert|update|delete|with|create|alter|drop|explain|show|call|merge|truncate)\s/i';
    /** A file's name that leads out of the folder it is put in. A browser sends the name alone, or with the folders below the one that was chosen. */
    private const LEADS_OUT = '~(?:^|[\\\\/]|%2f|%5c)(?:\.|%2e){2}(?:[\\\\/]|%2f|%5c|$)|%00|\0~iD';
    /**
     * An ordinary form, as people fill it in. What pages send by themselves all day, with pieces of themselves in it, comes as something else, or as JSON
     * in one of its fields. So more counts in what somebody writes into a form who is signed in to nothing, whatever they send it with.
     */
    public const IS_A_FORM = '~^\s*(?:application/x-www-form-urlencoded|multipart/form-data)\b~i';
    /** Where JSON begins its fields say all that is in it, and XML that somebody tells of is no XML that is sent. */
    private const IS_IN_JSON = '/^(?:\s|\xef\xbb\xbf){0,1000}+[\[{"]/';
    /** A film, a song or a map of another website's, in the words in which those services hand them out: many a form asks for one. It can do nothing on the page that shows it. */
    private const AN_EMBEDDED_PAGE = '~<iframe\s(?=[^<>]{0,2000}\bsrc\s{0,5}=\s{0,5}["\']?(?:https?:)?//)(?![^<>]{0,2000}[\s"\'/](?:on[a-z]{1,30}|srcdoc)\s{0,5}=)[^<>]{0,2000}>~i';
    /** A program in the place of a form. There are holes that run whatever is sent to them like that. */
    private const IS_A_PROGRAM = '/^\s*+<\?(?:php\b|=)/i';
    /** So much of a piece is looked at once more with the next one, for what stands in no field. */
    private const TAIL = 500;
    /**
     * Very many letters in a row, and spaces. A picture that is sent as text has them, and so has whoever wants to hide what comes after. They say
     * nothing: what counts are the last of them. A letter counts as one, however many bytes it has, and is taken once: in a word that is shorter PHP would
     * try each letter as one and as its bytes, in every combination there is.
     */
    private const A_LONG_ROW = '/(?<![^\s\'"`<>{}$\\\\%])(?>[^\s\'"`<>{}$\\\\%\x80-\xff]|[\xc2-\xf4][\x80-\xbf]++|[\x80-\xff]){300,}+|(?<!\s)\s{30,}+/';

    /** @var Rules */
    private $rules;
    /** @var string What it says it is. */
    private $type;
    /** @var bool Whether whoever sent it carries nothing that could be a sign-in, whether it is a program that somebody runs by hand, and whether it is a service that calls the website with what its own customers wrote. */
    private $isBare;
    private $isTool;
    private $isPassingOn;
    /** @var array{0: string, 1: string, 2: array<string, string>}|null The rest of the request, where a hole that everybody knows of is looked for too: its method, its address and its headers. */
    private $asked;
    /** @var Reading */
    private $reading;
    /** @var string[] The last letters of the piece before, in each of the letters it was read in. */
    private $tails = [];
    private $isBegun = false;
    private $isDeclared = false;
    /** @var bool|null Whether it began as JSON, once anything of it was read. */
    private $isInJson = null;
    /** @var array<string, array{0: string, 1: bool, 2: bool, 3: bool}|false> Of the names in this piece, what counts in the fields that are called so. */
    private $counts = [];
    /** @var array<string, array{sign: string, about: string, isSent: bool}> What the last piece showed, once for each sign. */
    private $found = [];

    /** type is the Content-Type it came with, and isForm whether PHP took it for a form (form). */
    public function __construct(string $type, bool $isBare, bool $isTool, bool $isPassingOn = false, ?Rules $rules = null, ?array $asked = null, bool $isForm = false)
    {
        [$this->type, $this->rules, $this->isBare, $this->isTool, $this->isPassingOn, $this->asked] = [$type, $rules ?? Rules::current(), $isBare, $isTool, $isPassingOn, $asked];
        $this->reading = new Reading($type, $this->rules, $isForm);
    }

    /**
     * What shows a hunt in something that is there as text. isCut is whether there was more of it. An empty list is what nearly everybody sends.
     *
     * @return array<int, array{sign: string, about: string, isSent: bool}>
     */
    public static function signs(string $type, string $sent, bool $isCut, bool $isBare, bool $isTool, bool $isPassingOn = false, ?Rules $rules = null): array
    {
        return (new self($type, $isBare, $isTool, $isPassingOn, $rules))->read($sent, !$isCut);
    }

    /**
     * What shows a hunt in all that was sent with a request, to its end. Nothing after the first piece that shows something is read.
     *
     * @return array<int, array{sign: string, about: string, isSent: bool}>
     */
    public static function in(Request $request, bool $isBare, bool $isTool, bool $isPassingOn): array
    {
        [$type, $form] = [$request->headers['content-type'] ?? '', $request->form()];
        $look = static function () use ($request, $type, $form, $isBare, $isTool, $isPassingOn): self {
            return new self($type, $isBare, $isTool, $isPassingOn, null, [$request->method, $request->target, $request->headers], $form !== null);
        };
        $found = $form === null ? [] : $look()->form(...$form);
        $how = strtolower(trim($request->headers['content-encoding'] ?? ''));
        // Some websites do not care whether something says that it was pressed, and read it as it is. And some open it.
        foreach ($how === '' || $how === 'identity' ? [$request->pieces()] : [$request->pieces(), self::opened($request->pieces(), $how)] as $pieces) {
            [$one, $isNoText] = [$look(), null];
            foreach ($found === [] ? $pieces : [] as [$piece, $isLast]) {
                // Of a picture or a film nobody reads any more than how it begins.
                $isNoText = $isNoText ?? Reading::isNoText($type, $piece);
                $found = $one->read($isNoText ? substr($piece, 0, self::A_STEP) : $piece, $isLast);
                if ($found !== [] || $isNoText) {
                    break;
                }
            }
        }
        return $found;
    }

    /** So many bytes of something pressed are opened at a time: they may hold a thousand times as many. */
    private const OPENED_AT_ONCE = 512;

    /** @return \Generator<array{0: string, 1: bool}> What was pressed on its way, opened as far as somebody would, in pieces like anything else that is long. Nothing where nobody here can. */
    private static function opened(iterable $pieces, string $how): \Generator
    {
        [$inflate, $opened, $size, $given] = [null, '', 0, 0];
        foreach (in_array($how, ['gzip', 'x-gzip', 'deflate'], true) && function_exists('inflate_init') ? $pieces : [] as [$piece]) {
            // Some readers do not mind which of the two it says it is.
            $inflate = $inflate ?? inflate_init(strncmp($piece, "\x1f\x8b", 2) === 0 ? ZLIB_ENCODING_GZIP : ZLIB_ENCODING_DEFLATE);
            for ($at = 0; $at < strlen($piece); $at += $taken) {
                // Where one is over another may begin: several may stand one after the other.
                $before = inflate_get_status($inflate) === ZLIB_STREAM_END ? 0 : inflate_get_read_len($inflate);
                $more = @inflate_add($inflate, substr($piece, $at, self::OPENED_AT_ONCE), ZLIB_SYNC_FLUSH);
                $taken = inflate_get_read_len($inflate) - $before;
                [$opened, $size] = [$opened . $more, $size + strlen((string) $more)];
                while (strlen($opened) > self::LOOKED_AT && $given < self::MOST_OPENED) {
                    yield [substr($opened, 0, self::LOOKED_AT), false];
                    [$opened, $given] = [substr($opened, self::LOOKED_AT), $given + self::LOOKED_AT];
                }
                if ($more === false || $taken <= 0 || $size >= self::MOST_OPENED) {
                    break 2;
                }
            }
        }
        yield [(string) substr($opened, 0, self::MOST_OPENED - $given), $size < self::MOST_OPENED];
    }

    private function add(string $sign, string $about): void
    {
        $this->found += [$sign => ['sign' => $sign, 'about' => $about, 'isSent' => true]];
    }

    /**
     * Gives what shows a hunt in the next piece. isLast is whether that is all of it.
     *
     * @return array<int, array{sign: string, about: string, isSent: bool}>
     */
    public function read(string $piece, bool $isLast): array
    {
        return $this->lookAt($this->reading->read($piece, $isLast));
    }

    /**
     * Gives what shows a hunt in a form as PHP has it, that takes it apart by itself: in its fields and the names of its files, as they are in
     * $_POST and $_FILES. Whatever was sent before one hides nothing.
     *
     * @return array<int, array{sign: string, about: string, isSent: bool}>
     */
    public function form(array $fields, array $files): array
    {
        [$itsOwn, $taken, $text, $size] = [new Fields($this->rules, true), new Taken($this->rules), '', 0];
        // One in a line is there as it was sent, for whatever stands in no field. Of one in parts there is nothing but this.
        $isInParts = stripos($this->type, 'multipart') !== false;
        foreach (self::named($files) as [$name, $called, $isWhole]) {
            $taken->files[] = Letters::scrubbed($called);
            $text .= $isWhole || !$isInParts ? '' : self::part($name, '', $called);
        }
        foreach (self::eachIn($fields) as [$name, $value]) {
            $name = Letters::scrubbed($name);
            $json = strlen($value) > self::LOOKED_AT && Taken::mayBeJson($value) ? $itsOwn->json($name, $taken) : null;
            // What is longer than a piece is looked at in several. JSON remembers itself where it was, and any other text is given its last letters again.
            for ($at = 0; $at === 0 || $at + ($json === null ? self::TWICE : 0) < strlen($value); $at += self::LOOKED_AT - ($json === null ? self::TWICE : 0)) {
                $some = Letters::scrubbed(strlen($value) <= self::LOOKED_AT ? $value : substr($value, $at, self::LOOKED_AT));
                $json === null ? $itsOwn->take($name, $some, $taken) : $json->read($some, $at + self::LOOKED_AT >= strlen($value), $taken);
                // In letters of two bytes: PHP hands them on as they are.
                strpos($some, "\0") === false || $itsOwn->take($name, str_replace("\0", '', $some), $taken);
                [$text, $size] = [$isInParts ? $text . self::part($name, $some) : '', $size + strlen($name) + strlen($some)];
                if ($size >= self::LOOKED_AT) {
                    $taken->texts[] = $text;
                    $found = $this->lookAt($taken);
                    if ($found !== []) {
                        return $found;
                    }
                    [$taken, $text, $size] = [new Taken($this->rules), '', 0];
                }
            }
        }
        $taken->texts[] = $text;
        return $this->lookAt($taken);
    }

    /** One part of a form as it may have been sent. */
    private static function part(string $name, string $value, ?string $file = null): string
    {
        return "----\r\nContent-Disposition: form-data; name=\"" . addcslashes($name, '"\\') . '"' . ($file === null ? '' : '; filename="' . addcslashes($file, '"\\') . '"') . "\r\n\r\n$value\r\n";
    }

    /** @return \Generator<array{0: string, 1: string, 2: bool}> The files of a form as PHP has them, each by the name of its field, its own, and whether that is the one with its folders. */
    private static function named(array $files): \Generator
    {
        foreach ($files as $field => $file) {
            // The whole name, with its folders, PHP has since version 8.1. The last part of it a website always gets.
            $whole = array_column(iterator_to_array(self::eachIn([$field => $file['full_path'] ?? '']), false), 1);
            foreach (iterator_to_array(self::eachIn([$field => $file['name'] ?? '']), false) as $at => [$name, $called]) {
                if ($called !== '') {
                    ($whole[$at] ?? '') === '' || $whole[$at] === $called || yield [$name, $whole[$at], true];
                    yield [$name, $called, false];
                }
            }
        }
    }

    /** @return \Generator<array{0: string, 1: string}> The fields of a form as PHP has it, each by the name it was sent under: user[email]. */
    private static function eachIn(array $fields, string $within = ''): \Generator
    {
        foreach ($fields as $name => $value) {
            $called = $within === '' ? (string) $name : "{$within}[$name]";
            if (is_array($value)) {
                yield from self::eachIn($value, $called);
            } else {
                yield [$called, (string) $value];
            }
        }
    }

    /** The beginning of a form that was sent in parts, as it may have been sent: PHP keeps nothing of it but what it made of it. */
    public static function asItWas(array $fields, array $files): string
    {
        $text = '';
        foreach (self::named($files) as [$name, $called, $isWhole]) {
            $text .= $isWhole ? '' : self::part($name, '', $called);
        }
        foreach (self::eachIn($fields) as [$name, $value]) {
            if (strlen($text) >= self::LOOKED_AT) {
                break;
            }
            $text .= self::part($name, substr($value, 0, self::LOOKED_AT));
        }
        return $text;
    }

    /**
     * What somebody tries who signs in, without what an app says anew each time beside it: what time it is, or a number for this one
     * request. An app that goes on trying last year's password tries the same thing every time. Everything else counts, by whatever name: a password
     * is called something else in every language. form are the fields where PHP took it for a form.
     */
    public static function triedIn(string $typed, ?array $form = null): string
    {
        $fields = $form ?? json_decode($typed, true);
        if (!is_array($fields) && substr_count($typed, '&') >= (int) (ini_get('max_input_vars') ?: 1000)) {
            // PHP takes no more fields than it is told to, and says nothing of the others.
            return $typed;
        }
        is_array($fields) || parse_str($typed, $fields);
        ['everyTime' => $everyTime, 'everyTimeIn' => $everyTimeIn] = Rules::current()->sent;
        $without = static function (array $fields) use ($everyTime, $everyTimeIn, &$without): array {
            $left = array_filter($fields, static function ($value, $name) use ($everyTime, $everyTimeIn): bool {
                if (is_array($value)) {
                    // An attempt, or a state, may hold the whole sign-in.
                    return preg_match($everyTimeIn, Signs::asRuled((string) $name)) !== 1;
                }
                // "user.ts" is the time that stands in the user, as it would in JSON, and "state.password" is no state.
                $around = array_map([Signs::class, 'asRuled'], preg_split('/[[\].]+/', substr((string) $name, 0, 200), -1, PREG_SPLIT_NO_EMPTY) ?: [(string) $name]);
                return preg_match($everyTime, (string) array_pop($around)) !== 1 && preg_grep($everyTimeIn, $around) === [];
            }, ARRAY_FILTER_USE_BOTH);
            return array_map(static function ($value) use ($without) {
                return is_array($value) ? $without($value) : $value;
            }, $left);
        };
        $said = $without($fields);
        // Where nothing else is said it may be that by which somebody signs in.
        return $said === [] ? $typed : serialize($said);
    }

    /** Something that was said as whatever reads it has it: without the mark that some put before a text, and with something else in the place of what is no letter in any alphabet. */
    public static function asText(string $said): string
    {
        return Letters::scrubbed(strncmp($said, "\xef\xbb\xbf", 3) === 0 ? (string) substr($said, 3) : $said);
    }

    // ---- what counts

    /**
     * What counts in the fields of a name: the list in the rules that says which signs do, whether what the field says has to be nothing but a trick
     * for that, whether it is named so, and not only ends like that, and whether that may be a piece of a page. False where nothing does.
     *
     * @return array{0: string, 1: bool, 2: bool, 3: bool}|false
     */
    private function whatCountsIn(string $name)
    {
        [$ruled, $sent] = [Signs::asRuled($name), $this->rules->sent];
        // A password that is called something else beside is still one.
        if (Rules::finds($sent['secret'], $ruled)) {
            return false;
        }
        $isNarrow = Signs::isOneOf($sent['narrow'], $ruled);
        if ($isNarrow || Signs::isOneOf($sent['places'], $ruled)) {
            return [$isNarrow ? 'inNarrow' : 'inPlaces', false, isset($sent['narrow'][$ruled]), false];
        }
        // What a service passes on that calls the website is what its own customers wrote. And staff write in languages that machines read.
        if ($this->isPassingOn || (!$this->isBare && Signs::isOneOf($sent['programs'], $ruled))) {
            return false;
        }
        [$isByHand, $isSearch, $isAPage] = [$this->isBare && $this->isTool, Signs::isOneOf($sent['searches'], $ruled), Signs::isOneOf($sent['pages'], $ruled)];
        if ($isSearch || Signs::isOneOf($sent['texts'], $ruled) || Signs::isOneOf($this->rules->signs['freeText'], $ruled)) {
            return [$isByHand && $isSearch ? 'inSearches' : 'inWords', true, false, $isAPage || $isSearch || Signs::isOneOf($sent['programs'], $ruled)];
        }
        // Pieces of a page are what many a page sends by itself. A program that somebody runs by hand has none to send. And whoever is signed in may
        // save the settings of a program, with the commands and the files in them.
        return [$isByHand ? 'inToolsOthers' : ($this->isBare ? 'inOthers' : 'inTexts'), true, false, $isAPage];
    }

    /** Whether a field that is named like a small one holds a whole text, of somebody who is signed in. */
    private function isTheirText(string $value, bool $isIt): bool
    {
        $isLong = Signs::isLongerThan($value, self::LONGEST_SHORT);
        return $isIt ? $isLong && Signs::isASentence($value, $this->rules) : $isLong || preg_match(self::IS_A_TEXT, $value) === 1;
    }

    /** A text without what only makes it long. */
    private static function shortened(string $value): string
    {
        if (!Signs::isLongerThan($value, self::LONGEST_SHORT)) {
            return $value;
        }
        $value = Signs::withPlainSpaces($value);
        return preg_replace_callback(self::A_LONG_ROW, static function (array $is): string {
            if (trim($is[0]) === '') {
                return strpbrk($is[0], "\r\n") !== false ? "\n" : ' ';
            }
            [$first, $last] = [preg_match('/^.{100}/su', $is[0], $one) === 1 ? $one[0] : substr($is[0], 0, 100), preg_match('/.{100}$/suD', substr($is[0], -400), $one) === 1 ? $one[0] : substr($is[0], -100)];
            return "$first $last";
        }, $value) ?? $value;
    }

    /** @return \Generator<string> A long text in steps. Each begins with the quotes that are still open there: a trick goes by whether one is. */
    private static function stepsOf(string $text): \Generator
    {
        $open = ["'" => false, '"' => false, '`' => false];
        for ($at = 0; $at === 0 || $at + self::TWICE < strlen($text); $at += self::A_STEP - self::TWICE) {
            yield implode('', array_keys(array_filter($open))) . substr($text, $at, self::A_STEP);
            foreach (strlen($text) > self::A_STEP ? $open : [] as $quote => $isOpen) {
                $open[$quote] = $isOpen !== (substr_count($text, $quote, $at, min(self::A_STEP - self::TWICE, strlen($text) - $at)) % 2 === 1);
            }
        }
    }

    /**
     * Many values as a few texts. None is cut in two, and none begins a text: an address there would be taken for all of it.
     *
     * @param string[] $values
     */
    private static function together(array $values): \Generator
    {
        $text = '';
        foreach ($values as $value) {
            $next = self::BETWEEN . $value;
            if ($text !== '' && strlen($text) + strlen($next) > self::A_STEP) {
                yield $text;
                $text = '';
            }
            $text .= $next;
        }
        if ($text !== '') {
            yield $text;
        }
    }

    /** Whether a field holds nothing but an XML document. Somebody who writes about one begins with something else. */
    private const IS_XML = '/^\s{0,100}+<(?:\?xml|!DOCTYPE)\s/i';

    /**
     * The signs in a field without those that only an embedded page of another website's shows. counts are those that count there in any case.
     *
     * @param string[] $signs
     * @return string[]
     */
    private function withoutEmbedded(array $signs, string $value, array $counts): array
    {
        if (stripos($value, '<iframe') === false || array_diff_key(array_flip($signs), $counts) === []) {
            return $signs;
        }
        $rest = preg_replace(self::AN_EMBEDDED_PAGE, '', Signs::withPlainSpaces($value)) ?? $value;
        return array_values(array_intersect($signs, array_merge(array_map('strval', array_keys($counts)), Signs::inValue($rest, $this->rules, $this->isBare, $this->isTool, array_flip($signs)))));
    }

    /** What shows a hunt in the fields of one piece. */
    private function lookAtFields(Taken $taken): void
    {
        /** The values that were read already, as they were sent and without what only makes them long, and those that are read together in the end: by the list of what counts in them. */
        [$seen, $read, $others, $count, $sent, $plain] = [[], [], [], 0, $this->rules->sent, $this->rules->signs['plain']];
        $isTheirs = $this->isBare && ($this->isTool || preg_match(self::IS_A_FORM, $this->type) === 1);
        foreach ($taken->fields as [$name, $whole]) {
            // Nothing shorter is a trick.
            if (strlen($whole) < 3 || preg_match($plain, $whole) === 1) {
                continue;
            }
            $counts = $this->counts[$name] ?? $this->counts[$name] = $this->whatCountsIn((string) $name);
            if ($counts === false) {
                continue;
            }
            [$list, $isAll, $isIt, $isAPage] = $counts;
            if (isset($seen[$list][$isIt][$isAPage][$whole])) {
                continue;
            }
            $seen[$list][$isIt][$isAPage][$whole] = true;
            // Whoever takes it apart does so as if it had come by itself.
            if (preg_match(self::IS_XML, $whole) === 1 && Rules::finds($sent['outside'], $whole)) {
                $this->add('traversal', 'what stands outside');
            }
            $value = self::shortened($whole);
            /** What counts beside, in what somebody wrote who is signed in to nothing: nobody's name is a piece of a page, and whoever writes to a website about one writes more than that. */
            $countsToo = static function (string $value) use ($isTheirs, $isAPage, $sent): array {
                return $isTheirs && !$isAPage && preg_match(self::IS_IN_JSON, Signs::withPlainSpaces($value)) !== 1 ? $sent['inForms'] : [];
            };
            if ($list === 'inWords') {
                $too = $isTheirs && Signs::isNothingElse($value, $this->rules) ? $countsToo($value) : [];
                $more = $too === [] ? [] : $this->withoutEmbedded(Signs::inValue($value, $this->rules, $this->isBare, $this->isTool, $too, (string) $name, true), $value, []);
                $isTold = !$this->isBare && !$this->isTool && Signs::tellsOfIt($value);
                $shown = $isTold ? array_diff(Signs::inWords($value, $this->rules), ['injection']) : Signs::inWords($value, $this->rules);
                foreach (array_merge($shown, $more) as $sign) {
                    $this->add($sign, "$name=" . Signs::beginningOf($value, 200));
                }
                continue;
            }
            if ($isAll ? !Signs::isAllItSays($value, $this->rules) || (!$this->isBare && preg_match(self::IS_A_STATEMENT, $value) === 1) : !$this->isBare && $this->isTheirText($value, $isIt)) {
                continue;
            }
            if (isset($read[$list][$isAPage][$value])) {
                continue;
            }
            if ($count >= self::READ_ONE_BY_ONE) {
                $others[$list][$value] = true;
                continue;
            }
            [$read[$list][$isAPage][$value], $count] = [true, $count + 1];
            foreach (self::stepsOf($value) as $step) {
                foreach ($this->withoutEmbedded(Signs::inValue($step, $this->rules, $this->isBare, $this->isTool, $sent[$list] + $countsToo($step), (string) $name, $isAll), $step, $sent[$list]) as $sign) {
                    $this->add($sign, "$name=" . Signs::beginningOf($step, 200));
                }
            }
        }
        foreach ($others as $list => $values) {
            foreach (self::together(array_map('strval', array_keys($values))) as $text) {
                foreach (self::stepsOf($text) as $step) {
                    foreach (Signs::inValue($step, $this->rules, $this->isBare, $this->isTool, $sent[$list] + ($isTheirs ? $sent['inForms'] : [])) as $sign) {
                        $this->add($sign, 'one of very many fields');
                    }
                }
            }
        }
    }

    /** What shows a hunt in what no field says: something that is wrong with it whatever its fields say. */
    private function lookAtText(string $text): void
    {
        $this->isInJson = $this->isInJson ?? preg_match(self::IS_IN_JSON, $text) === 1;
        $this->isDeclared = $this->isDeclared || (!$this->isInJson && stripos($text, '<!DOCTYPE') !== false);
        if ($this->isDeclared && Rules::finds($this->rules->sent['outside'], $text)) {
            $this->add('traversal', 'what stands outside');
        }
        if (!$this->isBegun && $this->isBare && preg_match(self::IS_A_PROGRAM, $text) === 1) {
            $this->add('command', 'a program');
        }
        if ($this->asked !== null && Signs::goesThroughKnownHole($this->asked[0], $this->asked[1], $this->asked[2], $text, $this->rules)) {
            $this->add('exploit', 'a known hole');
        }
    }

    /** @return array<int, array{sign: string, about: string, isSent: bool}> */
    private function lookAt(Taken $taken): array
    {
        [$this->found, $this->counts] = [[], []];
        if ($taken->isEndless) {
            // Nobody has read all of it. That is never taken for nothing found.
            $this->add('exploit', 'far more than stands in it');
            return array_values($this->found);
        }
        $taken->reaches === null || $this->add('pollution', $taken->reaches);
        $taken->asks === null || $this->add('injection', $taken->asks);
        foreach ($taken->texts as $way => $said) {
            $text = ($this->tails[$way] ?? '') . $said;
            $this->tails[$way] = substr($text, -self::TAIL);
            $this->lookAtText($text);
        }
        $this->isBegun = true;
        foreach ($taken->files as $name) {
            if (preg_match(self::LEADS_OUT, $name) === 1) {
                $this->add('traversal', substr($name, -200));
            }
            // Whoever is signed in may put up a theme, or a page of their own. Nobody else has a program to put on a website.
            if ($this->isBare && Rules::finds($this->rules->sent['runs'], Signs::withPlainSpaces($name))) {
                $this->add('exploit', substr($name, -200));
            }
        }
        foreach ($this->isPassingOn ? [] : $taken->names as $name => $_) {
            foreach (Signs::inName((string) $name, $this->rules) as $sign) {
                $this->add($sign, 'a name: ' . Signs::beginningOf((string) $name, 200));
            }
        }
        $this->lookAtFields($taken);
        return array_values($this->found);
    }
}
