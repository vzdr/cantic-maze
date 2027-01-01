<?php
// How the plugin tells something that is hunting for a way in from a visitor using the website.
//
// Everything here is decided from the request alone: its method, its address and its headers. What
// was sent with it is looked at in Sent.php. Nothing is sent anywhere. It is the same as hunt.ts of the
// JavaScript plugin, and php/test checks that both come to the same.

namespace Cantic\Maze;

final class Signs
{
    /** The most of an address that is looked at: as much as servers let through at all. */
    private const PATH_LIMIT = 16384;
    private const QUERY_LIMIT = 16384;
    /** So many different fields are read one by one. What comes after them is read as one text: nothing is hidden by what stands before it. */
    private const MOST_FIELDS = 240;
    /** So many addresses that stand in each other are taken apart. What stands in there beyond that is read as one text: nobody has so many, and nothing is hidden by it. */
    private const MOST_IN_EACH_OTHER = 8;
    /** The first versions of each browser that say where a request comes from. */
    private const SAYS_SO_FROM = ['safari' => [16, 4], 'chrome' => 80, 'firefox' => 90];

    /**
     * Text with something else in the place of what stands between two marks, and of the marks. One that is never closed is none, and is
     * looked for only once.
     *
     * @param callable(string): string $into
     */
    public static function withoutBetween(string $text, string $opened, string $closed, callable $into): string
    {
        [$read, $at] = ['', 0];
        while (($opens = strpos($text, $opened, $at)) !== false && ($closes = strpos($text, $closed, $opens + strlen($opened))) !== false) {
            $begins = $opens + strlen($opened);
            $read .= substr($text, $at, $opens - $at) . $into(substr($text, $begins, $closes - $begins));
            $at = $closes + strlen($closed);
        }
        return $at === 0 ? $text : $read . substr($text, $at);
    }

    /** Text without the comments a database ignores. One that begins with an exclamation mark is no comment to some databases: they do what it says. */
    private static function withoutComments(string $text): string
    {
        return self::withoutBetween($text, '/*', '*/', static function (string $said): string {
            return strncmp($said, '!', 1) === 0 ? ' ' . preg_replace('/^!\d{0,6}/', '', $said) . ' ' : '  ';
        });
    }

    /**
     * Other ways to write a dot, and a slash, that some servers take for one: in more bytes than it needs, or by its number.
     * In Korean, Chinese and Japanese the same bytes are ordinary letters. So they show nothing by themselves: only what they
     * spell together with what is around them does.
     */
    private const ODDLY_WRITTEN = '/%(?:c[01]%|e0%80|f0%80|f8%80|fc%80|u[0-9a-f])/i';
    private const A_DOT = '/%(?:c0(?:%(?:ae|2e|5e|ee|fe)|\.)|e0%80%ae|f0%80%80%ae|f8%80%80%80%ae|fc%80%80%80%80%ae|u(?:002e|ff0e|2024))/i';
    private const A_SLASH = '/%(?:c0%(?:af|2f|5c|9v|qf)|c1%(?:9c|1c|8s|af|pc)|e0%80%af|f0%80%80%af|f8%80%80%80%af|fc%80%80%80%80%af|u(?:002f|005c|2215|2216|ff0f|ff3c|efc8|f025))/i';

    /** Text with every dot and slash written as everybody writes them. */
    public static function asWritten(string $raw): string
    {
        return preg_match(self::ODDLY_WRITTEN, $raw) === 1 ? (string) preg_replace([self::A_DOT, self::A_SLASH], ['.', '/'], $raw) : $raw;
    }

    /** Text without its percent signs. One that is not written in UTF-8, as many an older website's, is read as far as anybody can: what is plain in it. */
    private static function decoded(string $text): string
    {
        $decoded = preg_match('/%(?![0-9a-f]{2})/i', $text) === 1 ? null : rawurldecode($text);
        return $decoded !== null && preg_match('//u', $decoded) === 1 ? $decoded : rawurldecode((string) preg_replace(['/%a0/i', '/%(?=[89a-f][0-9a-f])/i'], ['%20', '%25'], $text));
    }

    /** Whether a text has nothing in it but the letters that take one byte. */
    private static function isPlain(string $text): bool
    {
        return preg_match('/[\x80-\xff]/', $text) !== 1;
    }

    public static function inSmallLetters(string $text): string
    {
        return self::isPlain($text) || !function_exists('mb_strtolower') ? strtolower($text) : mb_strtolower($text, 'UTF-8');
    }

    /** What a database takes for a space, of all the letters that nobody sees. Where a new line begins is left as it is. */
    private const UNSEEN = '/(?:[\x00-\x09\x0b\x0c\x0e-\x20\x7f]++|\xc2[\x85\xa0])++/';
    /** The other spaces there are. To the patterns, which are written for JavaScript too, each is one that is not an ordinary one. */
    private const WIDE = '\xe1\x9a\x80|\xe2\x80[\x80-\x8a\xa8\xa9\xaf]|\xe2\x81\x9f|\xe3\x80\x80|\xef\xbb\xbf';

    /** Text with an ordinary space in the place of every other one. JavaScript takes them all for one by itself. */
    public static function withPlainSpaces(string $text): string
    {
        return self::isPlain($text) ? $text : (string) preg_replace('/\xc2\xa0|' . self::WIDE . '/', ' ', $text);
    }

    /** Text without the spaces it begins and ends with, whichever they are. A zero is none. */
    public static function trimmed(string $text): string
    {
        $text = trim($text, " \t\n\r\v\f");
        if ($text === '' || (ord($text[0]) < 128 && ord(substr($text, -1)) < 128)) {
            return $text;
        }
        $one = '\s|\xc2\xa0|' . self::WIDE;
        return (string) preg_replace(["/^(?:$one)++/", "/(?<!$one)(?:$one)++$/D"], '', $text);
    }

    /** The beginning of a text, as far as so many bytes, and with none of its letters cut in two. */
    public static function beginningOf(string $text, int $most): string
    {
        while (strlen($text) > $most && $most > 0 && (ord($text[$most]) & 0xc0) === 0x80) {
            $most--;
        }
        return substr($text, 0, $most);
    }

    /** Where a new line begins, more than once: once is as good. */
    private const EMPTY_LINES = '/(?: ?\n){2,}+/';
    /** Many short words in quotes, one after the other, only stand there to hide what comes after them. A letter counts as one, however many bytes it has. */
    private const A_ROW_OF_WORDS = '/(?:([\'"`])(?:[^\'"`\x80-\xff]|[\xc2-\xf4][\x80-\xbf]++|[\x80-\xff]){0,8}+\1[ \n]?+){8,}+/';

    /** Text as it is compared: decoded, in small letters, and without the comments and long gaps a database ignores. */
    public static function readable(string $raw): string
    {
        $text = str_replace('+', ' ', self::asWritten($raw));
        if (preg_match('//u', $text) !== 1) {
            // Sent as it is by something that writes as older websites do: there this one is a space as well.
            $text = str_replace("\xa0", ' ', $text);
        }
        // Twice: an address hidden by encoding it a second time is read all the same.
        for ($round = 0; $round < 2 && preg_match('/%[0-9a-f]{2}/i', $text) === 1; $round++) {
            $text = self::asWritten(self::decoded($text));
        }
        $text = self::inSmallLetters(self::withoutComments($text));
        foreach ([self::UNSEEN => ' ', '/' . self::WIDE . '/' => "\v", self::EMPTY_LINES => "\n", self::A_ROW_OF_WORDS => ''] as $some => $with) {
            // Where PHP gives up on one of them, the text stays as it is.
            $text = preg_replace($some, $with, $text) ?? $text;
        }
        return $text;
    }

    /**
     * isBare is whether whoever wrote it is signed in to nothing. Where only some signs count (one of the lists in the rules), no others
     * are looked for.
     *
     * @return string[]
     */
    private static function inText(string $text, Rules $rules, bool $isBare = true, ?array $counts = null): array
    {
        $signs = [];
        foreach ($isBare ? array_merge($rules->signs['inText'], $rules->signs['inBare']) : $rules->signs['inText'] as [$sign, $looksLike]) {
            // Nearly always there is nothing: that is asked for once, and whatever else PHP says a second time.
            if (!isset($signs[$sign]) && ($counts === null || isset($counts[$sign])) && preg_match($looksLike, $text) !== 0 && Rules::finds($looksLike, $text)) {
                $signs[$sign] = true;
            }
        }
        return array_keys($signs);
    }

    /** A name as the rules have it: "customerId" and "Customer-ID" are customer_id. */
    public static function asRuled(string $name): string
    {
        return self::inSmallLetters((string) preg_replace(['/([a-z0-9])([A-Z])/', '/[\s-]+/'], ['$1_$2', '_'], self::withPlainSpaces(self::beginningOf($name, 100))));
    }

    /** Whether a name, as the rules have it, is one of a list, or ends in one of them as a word of its own. */
    public static function isOneOf(array $list, string $ruled): bool
    {
        return isset($list[$ruled]) || isset($list[(string) substr((string) strrchr($ruled, '_'), 1)]);
    }

    /** A name as a form gives it to one of many: "filter[price]" is a filter. */
    private static function plainName(string $name): string
    {
        $at = $name === '' ? false : strpos($name, '[', 1);
        return self::trimmed($at === false ? $name : substr($name, 0, $at));
    }

    /** What somebody calls a thing, with nothing in it that could do anything. */
    private const A_NAME = '/^[\w.\[\]~-]{0,200}$/D';

    /**
     * The name and the text of one field of an address, as they were sent. What stands there without a name is what somebody sent, like any other value.
     *
     * @return array{0: string, 1: string}
     */
    private static function parted(string $field): array
    {
        $parts = explode('=', $field, 2);
        return [self::readable($parts[0]), $parts[1] ?? (preg_match(self::A_NAME, $field) === 1 ? '' : $field)];
    }

    /**
     * An address that stands in a field, taken apart as its own website would: all that is none of its fields, and those. Null for
     * any other text. A counter is told so of the page somebody is on, and a sign-in where they go next.
     *
     * @return array{0: string, 1: string[]}|null
     */
    private static function addressIn(string $plainName, string $raw, Rules $rules): ?array
    {
        if (preg_match('~^(?:https?(?::|%(?:25)?3a)|/|%(?:25)?2f)~i', $raw) !== 1) {
            return null;
        }
        $text = $raw;
        for ($round = 0; $round < 2 && preg_match('~^(?:https?:/)?/~i', $text) !== 1; $round++) {
            $text = self::decoded($text);
        }
        $asks = strpos($text, '?');
        $isWhole = preg_match('~^https?://[\w.-]{1,253}(?::\d{1,5})?(?:[/?#]|$)~iD', $text) === 1;
        if ($asks === false || !($isWhole || ($text[0] === '/' && self::isOneOf($rules->sent['places'], self::asRuled($plainName))))) {
            return null;
        }
        $after = explode('#', (string) substr($text, $asks + 1));
        $fields = explode('&', (string) array_shift($after));
        return [implode(' ', array_merge([substr($text, 0, $asks)], $after, array_slice($fields, self::MOST_FIELDS))), array_slice($fields, 0, self::MOST_FIELDS)];
    }

    /**
     * What one field shows: the signs that count, each with what shows it, and what may be somebody's own words, such as a search: what it
     * says, with the signs in it. isBare is whether its sender is signed in to nothing, isTool whether that is a program that somebody runs by
     * hand, counts which signs do where not all of them do, and inside how many addresses it stands in.
     *
     * @return array{0: array<string, string>, 1: array<int, array{0: string, 1: string[]}>}
     */
    private static function inField(string $name, string $raw, Rules $rules, bool $isBare, bool $isTool, ?array $counts = null, int $inside = 0): array
    {
        if (preg_match($rules->signs['plain'], $raw) === 1) {
            return [[], []];
        }
        [$plainName, $shown, $tried] = [self::plainName($name), [], []];
        $address = $inside < self::MOST_IN_EACH_OTHER ? self::addressIn($plainName, $raw, $rules) : null;
        if ($address !== null) {
            foreach ($address[1] as $field) {
                [$its, $words] = self::parted($field);
                [$its, $words] = self::inField($its, $words, $rules, $isBare, $isTool, $counts, $inside + 1);
                $shown += $its;
                array_push($tried, ...$words);
            }
            // What stands in an address that is carried along is what somebody asked for before, whatever it is called here.
            $shown += array_fill_keys(self::inText(self::readable($address[0]), $rules, $isBare, $counts), "$name=$address[0]");
        }
        $isFree = isset($rules->signs['freeText'][$plainName]);
        // Each field of an address goes by its own name: what somebody searched for on the page they are on is a search here as well. But a
        // program that somebody runs by hand is on no page, and a number is no address. There it is read both ways, and all of it counts.
        if ($address !== null && !$isFree && !($isBare && $isTool) && !self::isOneOf($rules->sent['narrow'], self::asRuled($plainName))) {
            return [$shown, $tried];
        }
        [$value, $all] = [self::readable($raw), $shown];
        foreach ($tried as [$said, $inWords]) {
            $all += array_fill_keys($inWords, $said);
        }
        $all += array_fill_keys(self::inText($value, $rules, $isBare, $counts), "$name=$value");
        if ($isFree) {
            return [[], $all === [] ? [] : [["$name=$value", array_keys($all)]]];
        }
        // Six feet, seven feet: that is one question about a height, whatever the height.
        $isQuoted = $all === [] && preg_match($rules->signs['loneQuote'], $value) === 1;
        return [$all, $isQuoted ? [[preg_match("/^\\d+(?:\\.\\d+)?'$/D", $value) === 1 ? "$name=#'" : "$name=$value", []]] : []];
    }

    /**
     * The signs in the text of one field, as it was sent, of those that count there: one of the lists in the rules. isAll is whether those in a
     * search count as well that stands in an address there.
     *
     * @param array<string, bool> $counts
     * @return string[]
     */
    public static function inValue(string $value, Rules $rules, bool $isBare, bool $isTool, array $counts, string $name = '', bool $isAll = false): array
    {
        [$shown, $tried] = self::inField($name, $value, $rules, $isBare, $isTool, $counts);
        return array_values(array_unique(array_merge(array_keys($shown), ...($isAll ? array_column($tried, 1) : []))));
    }

    /** So many everyday words make a sentence. */
    private const A_SENTENCE = 2;
    /** So many words may stand before a trick in a text. */
    private const MOST_BEFORE = 2;

    /** Whether a text has more letters than so many, counted as JavaScript does. In PHP one that is not plain has a length of two, three or four. */
    public static function isLongerThan(string $text, int $most): bool
    {
        return strlen($text) > $most && (strlen($text) > 3 * $most || preg_match_all('/[^\x80-\xbf]|(?<=[\xf0-\xf4])./s', $text) > $most);
    }

    /** Whether somebody wrote a sentence, or more than one. */
    public static function isASentence(string $text, Rules $rules): bool
    {
        if (preg_match('/\s|\xc2\xa0|' . self::WIDE . '/', $text) !== 1) {
            // Two words have a space between them.
            return false;
        }
        $text = self::inSmallLetters($text);
        // A text that is not written in UTF-8 PHP does not take apart by its letters. What is plain in it is left then.
        $words = (self::isPlain($text) ? false : preg_split('/[^\p{L}]+/u', $text)) ?: preg_split('/[^a-z]+/', $text) ?: [];
        return array_sum(array_intersect_key(array_count_values($words), $rules->sent['words'])) >= self::A_SENTENCE;
    }

    /** Three words or more on one line. */
    private const A_LINE = '/(?:^|\n)[^\S\n]*+\S++[^\S\n]++\S++[^\S\n]++\S/';

    /**
     * Whether a text is no more than what it shows: short, on a line or two, and with no sentence around it. Whoever asks about
     * such a thing, or tells of it, says more than that.
     */
    public static function isAllItSays(string $value, Rules $rules): bool
    {
        $text = self::trimmed($value);
        if (self::isLongerThan($text, Rules::LONGEST_TRICK)) {
            return false;
        }
        // A database takes a new line for a space. What somebody writes on one is more than a word.
        return (substr_count($text, "\n") < 2 || preg_match_all(self::A_LINE, self::withPlainSpaces($text)) <= 2) && !self::isASentence($text, $rules);
    }

    /**
     * What the name of a field shows. A website may put it into a question to its database as it is. Nearly every one is a word or two, and is
     * looked at no further.
     *
     * @return string[]
     */
    public static function inName(string $name, Rules $rules): array
    {
        if (preg_match('/^[a-z0-9_.[\]$:@\/-]{0,200}$/iD', $name) === 1 || preg_match('/^[\p{L}\p{N}_.[\]$:@\/-]{0,200}$/uD', $name) === 1 || !self::isAllItSays($name, $rules)) {
            return [];
        }
        return self::inText(self::readable($name), $rules, false, $rules->sent['inTexts']);
    }

    /** Whether a trick in a text begins at once and is all there is. */
    public static function isNothingElse(string $text, Rules $rules): bool
    {
        $before = (preg_split('~[\'"`;|&$(){}<>\\\\=]|\.\.[/\\\\]~', $text, 2) ?: [$text])[0];
        // A letter by itself is no word. Some letters are as long as two others.
        $words = '/\p{L}{2,}|(?=\p{L})[\x{10000}-\x{10ffff}]/u';
        return ($before !== $text || strpos($text, '..') !== false) && (preg_match_all($words, $before) ?: 0) <= self::MOST_BEFORE && self::isAllItSays($text, $rules);
    }

    /**
     * What shows in a text that somebody writes as they like, such as a title or a search. It counts only where the trick begins at once
     * and is all there is: people look for "/etc/hosts" and ask "How to read /etc/passwd?", and a trick that is meant to work ends what stands
     * before it with a quote or a sign of its own. People who make programs write commands and files' names all day: those do nothing in a
     * text, but for a name that leads out of a folder and has nothing beside it.
     *
     * @return string[]
     */
    public static function inWords(string $text, Rules $rules): array
    {
        if ((strpos($text, '%') === false && !Rules::finds($rules->sent['hook'], self::withPlainSpaces($text))) || !self::isNothingElse($text, $rules)) {
            return [];
        }
        $said = self::readable($text);
        $isAWayOut = preg_match('~\.\.[/\\\\]~', $said) === 1 && preg_match('/[\s\'"`]/', trim($said)) !== 1;
        return self::inText($said, $rules, false, $rules->sent['inTexts'] + ($isAWayOut ? ['traversal' => true] : []));
    }

    /** What begins a trick, and what it may be over with. */
    private const A_SIGN = '~[\'"`;|&$(){}<>\\\\=]~';
    /** So many words after it are somebody's own. */
    private const WORDS_AFTER = 3;
    /** Something that is looked for word by word, as search engines have it. No quote is left open in it that a trick could go on after. */
    private const A_PHRASE = '/^\s*"\p{L}[^"]*"\s*$/uD';

    /**
     * Whether somebody tells of a trick in a few words of their own, such as "Login: ' OR 1=1 gets in". They stand before it with a space in between, or after the end of
     * it. What is meant to work begins at once, or ends the word that stands before it. This is only asked of what a person writes who is signed in: whoever makes a
     * website's programs writes titles like that every day, and nobody may lose what they wrote. The same is so of a phrase that they look for.
     */
    public static function tellsOfIt(string $text): bool
    {
        // The apostrophe in a word ends nothing.
        $plain = preg_replace('/(\p{L})[\'\x{2019}](?=\p{L})/u', '$1', $text) ?? $text;
        $wordsIn = static function (string $part): int {
            return preg_match_all('/\p{L}{2,}|(?=\p{L})[\x{10000}-\x{10ffff}]/u', $part) ?: 0;
        };
        $before = (preg_split(self::A_SIGN, $plain, 2) ?: [$plain])[0];
        $parts = preg_split('/--|>/', $plain) ?: [$plain];
        $after = $parts[count($parts) - 1];
        return preg_match(self::A_PHRASE, $text) === 1 || ($before !== $plain && preg_match('/\s$/D', self::withPlainSpaces($before)) === 1 && $wordsIn($before) > 0)
            || (count($parts) > 1 && preg_match(self::A_SIGN, $after) !== 1 && $wordsIn($after) >= self::WORDS_AFTER);
    }

    /** The names of what opens a door, or says who somebody is, where that stands in an address. Not "nonce": the maze asks for a number under that name, which is worth nothing. */
    private const NAMES_A_SECRET = '/token|secret|passw|pwd|oobcode|(?:^|[_.-])(?:code|otp|key|sig|sid|state|ticket|t)$|api_?key|signature|hash|session|auth|jwt|wpnonce|mail|phone|telefono/iD';

    /**
     * A query as the maze service is told of it: without the values of what opens a door or is somebody's own,
     * by their names. A visitor may be held by mistake, and a link to a new password is theirs all the
     * same. What shows a sign stays: that is what the service is told of.
     */
    public static function withoutSecrets(string $query): string
    {
        $rules = Rules::current();
        return implode('&', array_map(static function (string $field) use ($rules): string {
            $equals = strpos($field, '=');
            if ($equals === false || preg_match(self::NAMES_A_SECRET, self::readable(substr($field, 0, $equals))) !== 1) {
                return $field;
            }
            $value = substr($field, $equals + 1);
            $isSign = Rules::finds($rules->signs['climbInQuery'], strtolower($value)) || self::inText(self::readable($value), $rules) !== [];
            return $value === '' || $isSign ? $field : substr($field, 0, $equals) . '=***';
        }, explode('&', $query)));
    }

    /** What stands before a secret in an address that has no names in it: "/reset-password/9f8e…". */
    private const BEFORE_A_SECRET = '/reset|passw|recover|verif|confirm|activat|invit|magic|token|unsubscri|one-?time|share/i';

    /** Whether there is something in a part of an address that nobody made up to be read: a long row of letters and numbers. */
    private static function hasLongRow(string $part, int $least = 16): bool
    {
        preg_match_all('/[A-Za-z0-9]{16,}/', $part, $rows);
        foreach ($rows[0] ?? [] as $row) {
            if (strlen($row) >= $least && preg_match('/[A-Za-z]/', $row) === 1 && preg_match('/[0-9]/', $row) === 1) {
                return true;
            }
        }
        return false;
    }

    /** The same for the address itself, part by part. */
    public static function pathWithoutSecrets(string $path): string
    {
        $rules = Rules::current();
        $parts = explode('/', $path);
        return implode('/', array_map(static function (string $part, int $at) use ($rules, $parts): string {
            $isOne = self::hasLongRow($part) || preg_match('/@|%40/', $part) === 1
                || (strlen($part) >= 6 && preg_match('/[0-9]/', $part) === 1 && preg_match(self::BEFORE_A_SECRET, $parts[$at - 1] ?? '') === 1);
            return $isOne && self::inText(self::readable($part), $rules) === [] ? '***' : $part;
        }, $parts, array_keys($parts)));
    }

    /** The first address a header names as where the request came from. */
    private static function claimedFrom(string $name, string $value): string
    {
        $first = strtolower(trim(explode(',', $value)[0]));
        if ($name === 'forwarded') {
            $first = preg_match('/for=("?)([^;,"]+)\1/', $first, $said) === 1 ? $said[2] : '';
        }
        $first = (string) preg_replace('/^\[([^\]]+)\](?::\d+)?$/D', '$1', $first);
        return (string) preg_replace('/^([^:]+):\d+$/D', '$1', $first);
    }

    /** Whether something is made of nothing but what sign-ins and cookies are made of, as nearly all are. */
    private static function isAKey(string $text): bool
    {
        return preg_match('~^[\w.\~+/=%:,|*!@&-]*$~D', $text) === 1 && strpos($text, '../') === false;
    }

    /** So long and without a gap it is something that was made up, in all letters there are, and any of them may stand beside any other. */
    private const LONGEST_WORD = 60;
    /** What says how a request is made, and what servers in front of the website say of it. */
    private const ABOUT_ITSELF = '/^(?:accept|accept-(?!language$).*|content-.*|sec-.*|host|connection|cache-control|pragma|te|via|if-.*|range|date|expect|upgrade.*|transfer-encoding|origin|x-amz-.*|x-amzn-.*|cf-.*|cdn-.*|x-vercel-.*|traceparent|tracestate|baggage|sentry-trace|.*signature.*)$/D';

    /**
     * What shows a hunt in the headers, each sign with the first header that has it. A website may look for a visitor by their key or by a
     * cookie in its database, and a trick may stand in the place of either. In a key there are no words: that counts whoever shows it. A cookie
     * may hold what somebody typed, and their browser shows it with everything they ask for from then on: there, and in all others, it only
     * counts from a program. Of a name and a password only the name is looked at.
     *
     * @return array<string, string>
     */
    private static function inHeaders(array $headers, Rules $rules): array
    {
        $found = [];
        $isProgram = !self::isBrowsers($headers) && !(isset($headers['accept-language']) && preg_match('~^mozilla/5\.0 \(~i', $headers['user-agent'] ?? '') === 1);
        $look = static function (string $name, string $value, bool $isKey) use ($rules, &$found): void {
            if (strlen($value) < 3 || self::isLongerThan($value, Rules::LONGEST_TRICK) || (strpos($value, '%') === false && self::isAKey($value)) || preg_match($rules->signs['plain'], $value) === 1) {
                return;
            }
            $text = self::readable($value);
            if (self::isAKey($text) || (self::isLongerThan($text, self::LONGEST_WORD) && preg_match('/\s/', trim($text)) !== 1)) {
                return;
            }
            // An object that a website keeps in a cookie of its own is written like one that breaks in.
            $found += array_fill_keys(self::inValue($value, $rules, false, false, array_diff_key($rules->sent['inOthers'], $isKey ? [] : ['exploit' => true]), $name), $name);
        };
        ksort($headers, SORT_STRING);
        foreach ($headers as $name => $value) {
            $name = (string) $name;
            if ($name === 'authorization' || $name === 'proxy-authorization') {
                [, $how, $said] = preg_match('/^\s*(\S+)\s+(.*)$/sD', $value, $is) === 1 ? $is : ['', '', $value];
                $look($name, strtolower($how) === 'basic' ? explode(':', (string) base64_decode(trim($said), true))[0] : $said, true);
            } elseif (in_array($name, $rules->visitors['keyHeaders'], true)) {
                $look($name, $value, true);
            } elseif ($name === 'cookie') {
                foreach ($isProgram ? explode(';', $value) : [] as $pair) {
                    $look($name, trim((string) (explode('=', $pair, 2)[1] ?? $pair)), false);
                }
            } elseif ($isProgram && preg_match(self::ABOUT_ITSELF, $name) !== 1) {
                $look($name, $value, false);
            }
        }
        return $found;
    }

    /** The fields of a query without those where somebody writes a sentence, or looks for one: it may tell of a file that leads out of its folder. */
    private static function withoutWhatIsToldOf(string $query, Rules $rules): string
    {
        return implode('&', array_filter(explode('&', $query), static function (string $field) use ($rules): bool {
            [$name, $raw] = self::parted($field);
            return !isset($rules->signs['freeText'][self::plainName($name)]) || preg_match('/[\s\'"`]/', trim(self::readable($raw))) !== 1;
        }));
    }

    /**
     * Everything a request shows: a list of signs, each with the header it was read from when it was read from one, or else with what
     * shows it where that is a field of the address, and a probe with the fields it was in. isPassedOn is whether it stood in what a program
     * searched for, or wrote as people do: it may pass on what one of its own visitors typed. isOwn is whether the website's own server or
     * network sent it: it is given the credit of somebody who is signed in. An empty list is an ordinary request, which is nearly all of them.
     *
     * @param array<string, string> $headers by name, in small letters
     * @return array<int, array{sign: string, header?: string, about?: string, isPassedOn?: bool}>
     */
    public static function of(string $method, string $target, array $headers, ?Rules $rules = null, bool $isOwn = false): array
    {
        $rules = $rules ?? Rules::current();
        $signs = $rules->signs;
        [$isBare, $isTool] = [!$isOwn && !self::carriesSignIn($headers), self::isTool($headers) && !self::isBrowsers($headers)];
        $found = [];
        // isInTexts is whether all that is probing stands where people look for something, or write what they like.
        [$probing, $passedOn, $isInTexts] = [[], [], true];
        $add = static function (string $sign, ?string $header = null, ?string $about = null) use (&$found, &$passedOn): void {
            // What stands beside a search and shows the same is that search once more: many a page says twice what somebody looks for.
            if ($header === null && in_array($sign, array_column($passedOn, 'sign'), true)) {
                return;
            }
            // A sign read from two headers is listed for each: either may turn out to be the website's own plumbing.
            $found += ["$sign $header" => ['sign' => $sign] + ($header === null ? [] : ['header' => $header]) + ($about === null ? [] : ['about' => self::beginningOf($about, 200)])];
        };
        if (!isset($signs['usualMethods'][strtoupper($method)])) {
            $add('verb');
        }
        foreach ($signs['methodHeaders'] as $name) {
            if (isset($headers[$name])) {
                $add('verb', $name);
            }
        }
        $cut = strpos($target, '?');
        $rawPath = substr(explode('#', $cut === false ? $target : substr($target, 0, $cut))[0], 0, self::PATH_LIMIT);
        $rawQuery = $cut === false ? '' : substr(explode('#', substr($target, $cut + 1))[0], 0, self::QUERY_LIMIT);
        $lowerPath = strtolower($rawPath);
        if (Rules::finds($signs['climbInPath'], $lowerPath) || (Rules::finds($signs['climbInQuery'], strtolower($rawQuery)) && Rules::finds($signs['climbInQuery'], strtolower(self::withoutWhatIsToldOf($rawQuery, $rules))))) {
            $add('traversal');
        }
        if (Rules::finds($signs['lineInPath'], $lowerPath)) {
            $add('header-split');
        }
        // An address is not a field people write in: what its text shows is enough alone.
        if (preg_match('~[^a-z0-9._\~/-]~', $lowerPath) === 1) {
            // A website reads each part of it by itself: what stands before one hides nothing in it.
            foreach (array_unique(array_merge([$rawPath], array_slice(explode('/', $rawPath), 0, self::MOST_FIELDS))) as $part) {
                foreach (strlen($part) > 2 ? self::inText(self::readable($part), $rules, $isBare) : [] as $sign) {
                    $add($sign);
                }
            }
        }
        if ($rawQuery !== '') {
            $fields = array_values(array_unique(explode('&', $rawQuery)));
            foreach (count($fields) > self::MOST_FIELDS ? self::inText(self::readable(implode(' ', array_slice($fields, self::MOST_FIELDS))), $rules, $isBare) : [] as $sign) {
                $add($sign);
            }
            foreach (array_slice($fields, 0, self::MOST_FIELDS) as $field) {
                [$name, $raw] = self::parted($field);
                if (Rules::finds($signs['pollution'], $name)) {
                    $add('pollution');
                }
                foreach (self::inName($name, $rules) as $sign) {
                    $add($sign, null, "a name: $name");
                }
                [$shown, $tried] = self::inField($name, $raw, $rules, $isBare, $isTool);
                foreach ($shown as $sign => $said) {
                    $add($sign, null, $said);
                }
                $called = $tried === [] ? '' : (string) preg_replace('/^\$/', '', self::plainName($name));
                // Whoever is signed in may write in a language that machines read: a question to a database, in a tool made for that.
                foreach (!$isBare && isset($rules->sent['programs'][$called]) ? [] : $tried as [$said, $inWords]) {
                    // People write and look for whatever they like. A program that nobody is signed in to, and that looks for nothing but a trick, looks for a way in.
                    $value = (string) substr((string) strstr($said, '='), 1);
                    $isByHand = isset($rules->sent['searches'][$called]) && $isBare && $isTool && self::isAllItSays($value, $rules);
                    $isTold = !$isBare && !$isTool && self::tellsOfIt($value);
                    $counts = $isByHand ? array_intersect($inWords, array_keys($rules->sent['inSearches'])) : array_diff(self::inWords($value, $rules), $isTold ? ['injection'] : []);
                    foreach ($counts as $sign) {
                        $passedOn[] = ['sign' => $sign, 'about' => self::beginningOf($said, 200), 'isPassedOn' => true];
                    }
                    if ($counts === []) {
                        $probing[] = $said;
                        // An address in a field has fields of its own: what is said there goes by theirs.
                        $names = [$called => true, self::plainName(explode('=', $said, 2)[0]) => true];
                        $isInTexts = $isInTexts && array_intersect_key($names, $rules->sent['searches'] + $rules->sent['texts'] + $rules->sent['programs'] + $signs['freeText']) !== [];
                    }
                }
            }
        }
        $found = array_merge($found, $passedOn);
        if ($probing !== []) {
            // Whoever hands on for somebody else what stands in a search, or in a text, did not write it.
            $found['probe'] = ['sign' => 'probe', 'about' => implode('&', $probing)] + ($isInTexts ? ['isPassedOn' => true] : []);
        }
        if (self::goesThroughKnownHole($method, $target, $headers, null, $rules) || ($isBare && strtoupper($method) === 'PUT' && preg_match($rules->sent['runs'], self::readable($rawPath)) === 1)) {
            $add('exploit');
        }
        if (preg_match($signs['tools'], strtolower($headers['user-agent'] ?? '')) === 1) {
            $add('tool');
        }
        foreach ($headers as $name => $value) {
            // A cookie and a sign-in are looked at by themselves.
            if ($name === 'cookie' || $name === 'authorization' || $name === 'proxy-authorization') {
                continue;
            }
            if ((strpos($value, '${') !== false && Rules::finds($signs['exploit'], strtolower($value))) || preg_match('/^\s*\(\)\s*\{/', $value) === 1) {
                $add('exploit');
            }
        }
        foreach (array_diff_key(self::inHeaders($headers, $rules), array_flip(array_column($found, 'sign'))) as $sign => $name) {
            $add($sign, $name);
        }
        foreach ($signs['claims'] as $name) {
            if (isset($headers[$name]) && preg_match($signs['itself'], self::claimedFrom($name, $headers[$name])) === 1) {
                $add('disguise', $name);
            }
        }
        foreach ($signs['addressHeaders'] as $name) {
            if (isset($headers[$name]) && explode('?', $headers[$name])[0] !== $rawPath) {
                $add('disguise', $name);
            }
        }
        // Before a page on another address asks for something, the browser asks whether it may: that question never carries a sign-in.
        if (preg_match($signs['staffOnly'], $lowerPath) === 1 && strtoupper($method) !== 'OPTIONS' && !isset($headers['cookie']) && !self::carriesKey($headers, $rules) && self::keyMark($headers, explode('?', $target, 2)[1] ?? '') === '') {
            $add('bare-admin');
        }
        // A part of what a browser says of a request and not the rest of it, or all of it under the name of a
        // tool. An app that shows pages by itself says it all too, whatever it is called. Only a television, or whoever else has a browser from the time when a part of it was all.
        $isAPart = !isset($headers['sec-fetch-mode'], $headers['sec-fetch-dest']) && !self::isOldBrowsers($headers, true);
        if (isset($headers['sec-fetch-site']) && ($isAPart || preg_match($rules->visitors['byHand'], $headers['user-agent'] ?? '') === 1)) {
            $add('mask', 'sec-fetch-site');
        }
        return array_values($found);
    }

    /**
     * Whether a request goes through a hole that everybody knows of (Rules.php): it says all that has to be said for that.
     * sent is what was sent with it, or null where nobody has looked yet: a hole that takes something sent is none then.
     *
     * @param array<string, string> $headers by name, in small letters
     */
    public static function goesThroughKnownHole(string $method, string $target, array $headers, ?string $sent, ?Rules $rules = null): bool
    {
        $holes = array_filter(($rules ?? Rules::current())->known, static function (array $hole) use ($sent): bool {
            return isset($hole['sent']) === ($sent !== null);
        });
        $address = $holes === [] ? '' : self::readable(substr($target, 0, self::PATH_LIMIT + self::QUERY_LIMIT));
        foreach ($holes as $hole) {
            $says = isset($hole['header']) ? $headers[$hole['header']] ?? null : '';
            $isAll = $says !== null;
            foreach (['says' => $says, 'method' => strtoupper($method), 'address' => $address, 'sent' => $sent] as $part => $is) {
                $isAll = $isAll && (!isset($hole[$part]) || Rules::finds($hole[$part], (string) $is));
            }
            if ($isAll) {
                return true;
            }
        }
        return false;
    }

    // ---- how a request came about

    /** Whether a request has the shape of a browser's: all of what a browser says of a request, and a browser's name. */
    public static function isBrowsers(array $headers): bool
    {
        return isset($headers['sec-fetch-site'], $headers['sec-fetch-mode'], $headers['sec-fetch-dest']) && preg_match('~^mozilla/\d~i', $headers['user-agent'] ?? '') === 1;
    }

    /** Whether a request is for something a page only shows: a picture, a style, a script, a frame. */
    public static function isPartOfAPage(array $headers): bool
    {
        return !in_array(strtolower(trim($headers['sec-fetch-dest'] ?? '')), ['', 'document', 'empty'], true);
    }

    /** Whether a browser fetches what a link on a page leads to before anybody follows it. That is the page's doing, and whoever wrote the link is behind it. */
    public static function isFetchedAhead(array $headers): bool
    {
        return preg_match('~\bprefetch\b~i', $headers['sec-purpose'] ?? $headers['purpose'] ?? '') === 1;
    }

    /** Whether a script on a page of this website asked for something. Whoever writes a comment can have a page show a picture, or link to an address, and never do that. */
    public static function isAScripts(array $headers): bool
    {
        return strtolower(trim($headers['sec-fetch-dest'] ?? '')) === 'empty' && in_array(strtolower($headers['sec-fetch-site'] ?? ''), ['same-origin', 'none'], true) && self::isBrowsers($headers) && !self::isFetchedAhead($headers);
    }

    /** Whether a browser says that somebody goes to an address, and does not only load something from there. */
    public static function isNavigation(array $headers): bool
    {
        return strtolower(trim($headers['sec-fetch-dest'] ?? '')) === 'document';
    }

    /** Whether a person went to an address from outside any page: a link in a message, a bookmark, an address typed. */
    public static function isOpenedLink(string $method, array $headers): bool
    {
        return in_array($method, ['GET', 'HEAD'], true) && strtolower($headers['sec-fetch-site'] ?? '') === 'none' && strtolower($headers['sec-fetch-mode'] ?? '') === 'navigate' && self::isBrowsers($headers);
    }

    /** Whether a person came to an address from outside this website: by a search, a message, a bookmark, a link on another website. */
    public static function isFromElsewhere(string $method, array $headers): bool
    {
        return in_array($method, ['GET', 'HEAD'], true) && strtolower($headers['sec-fetch-mode'] ?? '') === 'navigate' && strtolower($headers['sec-fetch-site'] ?? '') !== 'same-origin' && self::isBrowsers($headers);
    }

    /** Whether a page on another website made a visitor's browser send a request. */
    public static function isAnothersDoing(array $headers, array $ownHosts): bool
    {
        $from = strtolower($headers['sec-fetch-site'] ?? '');
        if ($from === 'cross-site' || $from === 'same-site') {
            return true;
        }
        if ($from === 'same-origin') {
            return false;
        }
        $own = array_filter(array_map(static function ($host) {
            return strtolower(trim((string) $host));
        }, $ownHosts));
        foreach (['origin', 'referer'] as $name) {
            $said = trim($headers[$name] ?? '');
            if ($said !== '') {
                $parts = parse_url($said); // phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url -- this runs without WordPress as well
                $host = strtolower(($parts['host'] ?? '') . (isset($parts['port']) && !(($parts['scheme'] ?? '') === 'https' && $parts['port'] === 443) && !(($parts['scheme'] ?? '') === 'http' && $parts['port'] === 80) ? ':' . $parts['port'] : ''));
                return !in_array($host, $own, true);
            }
        }
        return false;
    }

    /** Whether a request is an old browser's: one from before browsers said where a request comes from. */
    public static function isOldBrowsers(array $headers, bool $marked): bool
    {
        $agent = $headers['user-agent'] ?? '';
        // Internet Explorer, by what it says of itself in each of its ways to show a page. It never said where a request comes from, and many a company still has Edge open its own pages with that.
        $isExplorer = preg_match('~^mozilla/[45]\.0 \(.*\bTrident/[4-7]\.0\b~i', $agent) === 1;
        if (isset($headers['sec-fetch-dest']) || !isset($headers['accept-language']) || (!$isExplorer && preg_match('~^mozilla/5\.0 \(~i', $agent) !== 1) || stripos($agent, 'headless') !== false) {
            return false;
        }
        if ($isExplorer) {
            return true;
        }
        if (!$marked) {
            return preg_match('~\b(?:Safari|Firefox|Mobile)/~', $agent) === 1;
        }
        [$safari, $chrome, $firefox] = [self::SAYS_SO_FROM['safari'], self::SAYS_SO_FROM['chrome'], self::SAYS_SO_FROM['firefox']];
        $before = static function (string $major, string $minor) use ($safari): bool {
            return (int) $major < $safari[0] || ((int) $major === $safari[0] && (int) $minor < $safari[1]);
        };
        // On an iPhone every browser is Safari underneath, whatever its name.
        if (preg_match('/\((?:iPhone|iPad|iPod)[^)]{0,200}? OS (\d+)_(\d+)/', $agent, $is) === 1) {
            return $before($is[1], $is[2]);
        }
        if (preg_match('~\bChrome/(\d+)~', $agent, $is) === 1) {
            return (int) $is[1] < $chrome;
        }
        if (preg_match('~\bFirefox/(\d+)~', $agent, $is) === 1) {
            return (int) $is[1] < $firefox;
        }
        return preg_match('~\bVersion/(\d+)\.(\d+)(?!\d)\S{0,60} (?:Mobile/\S{1,60} )?Safari/~', $agent, $is) === 1 && $before($is[1], $is[2]);
    }

    // ---- addresses

    public static function isApi(string $path): bool
    {
        return preg_match(Rules::current()->addresses['api'], $path) === 1;
    }

    public static function isSignIn(string $path): bool
    {
        return preg_match(Rules::current()->addresses['signIn'], $path) === 1;
    }

    /** The same with the other addresses where somebody signs in, such as by a link that was sent to them. */
    public static function isSignInAddress(string $path): bool
    {
        return self::isSignIn($path) || preg_match(Rules::current()->addresses['signInToo'], $path) === 1;
    }

    /** Where somebody makes an account for themselves. Under an API that may be the list that they are put on. */
    public static function isSignUp(string $path): bool
    {
        return preg_match('~(?:^|/)(?:sign-?up|register|registration|registro|join|create-?(?:user|account))(?:/|$)|(?:^|/)(?:users?|accounts?|customers?|members?)/?$~iD', $path) === 1;
    }

    /** Whether a request is another service calling the website: a payment that went through, a parcel that left. */
    public static function isCallback(string $method, string $path): bool
    {
        return $method === 'POST' && preg_match(Rules::current()->addresses['callback'], $path) === 1 && !self::isSignIn($path);
    }

    /** Whether an address is one browsers and crawlers ask for by themselves, on every website. */
    public static function isAskedForByItself(string $path): bool
    {
        return preg_match(Rules::current()->addresses['byThemselves'], $path) === 1;
    }

    /** Whether an address is named like something worth stealing. Only ever true of a plain, short address. */
    public static function isLure(string $path): bool
    {
        $path = strtolower($path);
        // One with a record in it may be a link that works once, or a customer's own.
        if (strlen($path) > 200 || preg_match('~[^a-z0-9._\~/-]~', $path) === 1 || strpos($path, '//') !== false || self::shapeOf($path)[1] !== '') {
            return false;
        }
        foreach (Rules::current()->addresses['lures'] as $looksLike) {
            if (preg_match($looksLike, $path) === 1) {
                return true;
            }
        }
        return false;
    }

    /** Whether two addresses are one of a kind: as long as each other, with no more than one part that is another, and more in common than that both are under the website's API. */
    public static function isOneOfAKind(string $one, string $other): bool
    {
        [$parts, $others] = [array_slice(explode('/', $one), 1), array_slice(explode('/', $other), 1)];
        $inCommon = array_filter($parts, static function (string $part, int $at) use ($others): bool {
            return $part === ($others[$at] ?? null);
        }, ARRAY_FILTER_USE_BOTH);
        return count($parts) === count($others) && count($inCommon) >= count($parts) - 1 && preg_grep('~^(?:|api|rest|v\d{1,2})$~iD', $inCommon, PREG_GREP_INVERT) !== [];
    }

    /** An address without what stands for one record in it, and the last such part it had. */
    public static function shapeOf(string $path): array
    {
        $record = '';
        $stands = Rules::current()->addresses['record'];
        $parts = explode('/', substr($path, 0, 300));
        foreach ($parts as $at => $part) {
            if (preg_match($stands, $part) === 1) {
                $record = $part;
                $parts[$at] = '#';
            }
        }
        return [implode('/', $parts), $record];
    }

    /**
     * An address as one of the website's doors (Given.php), the way the service is told of it: without what stands for one record,
     * and without anybody's name, mail address or telephone number. What follows a word for people is taken for a name,
     * unless it is a common word. What follows a word for a search is what somebody looks for, all of it, and so is what nobody writes into
     * the name of an address.
     */
    public static function doorNamed(string $path): string
    {
        [$parts, $rules, $isSearched] = [explode('/', self::shapeOf($path)[0]), Rules::current(), false];
        foreach ($parts as $at => $part) {
            $isSomebodys = $isSearched || preg_match('/[@%\s]|(?:\D{0,3}\d){6}/', $part) === 1
                || ($at > 0 && $part !== '' && preg_match($rules->leaks['peoples'], '/' . $before) === 1 && preg_match($rules->addresses['common'], $part) !== 1);
            $isSearched = $isSearched || (strlen($part) > 1 && isset($rules->sent['searches'][self::asRuled($part)]));
            $before = $part;
            $parts[$at] = $isSomebodys && $part !== '' ? '#' : $part;
        }
        return implode('/', $parts);
    }

    /**
     * The folder that a name at the end of an address stands in, where that may be a shelf of things with names of their own: "/blog" of "/blog/red-bike". Null for one at
     * the very top, or right under an API, wherever that is: what stands there is not one of many. folders are those that the website itself stands in, "/blog" of
     * "example.com/blog": what is right in one of them stands at the very top as well.
     *
     * @param string[] $folders
     * @return array{0: string, 1: string}|null the folder and the name
     */
    public static function shelfOf(string $path, array $folders = []): ?array
    {
        $at = (int) strrpos((string) preg_replace('~/$~D', '', $path), '/');
        [$shelf, $name] = [substr($path, 0, $at), (string) substr($path, $at + 1)];
        return $at <= 0 || strlen($shelf) > 200 || in_array($shelf, $folders, true) || preg_match('~/(?:api|rest|public|v\d{1,2})$~iD', $shelf) === 1 ? null : [$shelf, $name];
    }

    /** Whether an address is that of one thing among those that a website shows to everybody: "/api/articles/17", and not "/api/orders/17". */
    public static function isShownToAll(string $path): bool
    {
        $rules = Rules::current();
        return preg_match($rules->addresses['things'], $path) === 1 && preg_match($rules->leaks['peoples'], $path) !== 1;
    }

    /**
     * Whether an address ends in the name of some one thing, such as an article or a package, and not in words that anybody would try: "red-bike" or "@acme/button",
     * and not "api-keys", nor "apiKeys". Whoever asks for such a name has it from somewhere.
     */
    public static function isNamedByItself(string $path): bool
    {
        $parts = array_filter(explode('/', $path), 'strlen');
        $last = self::readable((string) preg_replace('/([a-z])([A-Z])/', '$1 $2', self::beginningOf((string) end($parts), 200)));
        foreach (preg_split('/[^\p{L}]+/u', $last) ?: preg_split('/[^a-z]+/', $last) ?: [] as $word) {
            // "keys" and "companies" are as easily guessed as one of them.
            $ones = [$word => true, preg_replace('/s$/D', '', $word) => true, preg_replace('/es$/D', '', $word) => true, preg_replace('/ies$/D', 'y', $word) => true];
            if (self::isLongerThan($word, 2) && array_intersect_key($ones, Rules::current()->addresses['guessed']) === []) {
                return true;
            }
        }
        return false;
    }

    /** Whether a name is one that somebody gave to one thing among many: "oak-chair" or "iphone-15", and not "prices" or "order-items". */
    public static function isOneOfMany(string $name): bool
    {
        return preg_match('/[-_\d]/', $name) === 1 && self::isNamedByItself("/$name");
    }

    /**
     * An address as it is remembered. A long one goes by its beginning and a number that stands for all of it: what is written down of visitors must not grow with what they
     * ask for. all is how long everything is that was asked for, with the website's name and what stands behind the address.
     */
    public static function inShort(string $path, int $all): string
    {
        return $all <= 300 || strlen($path) <= 200 ? $path : substr($path, 0, 200) . '~' . base_convert(hash('fnv1a32', $path), 16, 36);
    }

    /**
     * Whether an address is that of a list, and named for those whose business it is: "/api/customers", "/v2/invoices/export", "/api/users.json". One of them, or a
     * page about somebody, is none. What gives people's details under such a name to somebody who shows nothing at all is seldom meant to.
     */
    public static function isAListOfPeople(string $path): bool
    {
        [$leaks, $list] = [Rules::current()->leaks, (string) preg_replace('~(?:/(?:all|list|export|search|find|query))?(?:\.[a-z]{2,8})?/?$~iD', '', $path, 1)];
        return preg_match(self::MANY_OF_THEM, $list) === 1 && (preg_match($leaks['persons'], $list) === 1 || preg_match($leaks['business'], $list) === 1);
    }
    /** What a list is called that ends in a word for more than one. "/api/order" is the one that somebody has just paid for. */
    private const MANY_OF_THEM = '/(?:s|people|payroll|kunden|benutzer|bestellungen|rechnungen|zahlungen|clienti|utenti|ordini|fatture)$/iD';

    // ---- sign-ins and keys

    /**
     * Whether a cookie could be a sign-in, by its name: it is not plainly a counter or a consent choice. What Cloudflare Access gives
     * whoever signed in there is one. The rules take every other cookie of Cloudflare's for a counter, by how it begins.
     */
    public static function mayBeASignIn(string $name): bool
    {
        return $name !== '' && (strtolower($name) === 'cf_authorization' || preg_match(Rules::current()->visitors['notASignIn'], $name) !== 1);
    }

    /** Whether a request carries a key, in any of the places where keys are carried. */
    public static function carriesKey(array $headers, ?Rules $rules = null): bool
    {
        return isset($headers['authorization']) || isset($headers['proxy-authorization']) || array_intersect_key(array_flip(($rules ?? Rules::current())->visitors['keyHeaders']), $headers) !== [];
    }

    /** What Cloudflare Access adds for whoever signed in there. */
    private const ACCESS_HEADER = 'cf-access-jwt-assertion';

    /** Whether a request carries anything that could be a sign-in. Only names are looked at, never values. */
    public static function carriesSignIn(array $headers): bool
    {
        // Whoever comes through Cloudflare Access is signed in there, and may have nothing of the website's own.
        if (self::carriesKey($headers) || isset($headers[self::ACCESS_HEADER])) {
            return true;
        }
        foreach (explode(';', $headers['cookie'] ?? '') as $pair) {
            if (self::mayBeASignIn(trim(explode('=', $pair)[0]))) {
                return true;
            }
        }
        return false;
    }

    /** @return array<int, array{0: string, 1: string}> The fields of a query, each with its name and its value as they are read. */
    public static function fieldsIn(string $query): array
    {
        return array_map(static function (string $field): array {
            return array_map('urldecode', explode('=', $field, 2) + [1 => '']);
        }, $query === '' ? [] : explode('&', $query));
    }

    /**
     * Whether nothing is there under a name that nobody comes by but whoever has the thing already, or was told of it: a digest, alone, with its kind in front ("sha256:9f86...") or with an ending
     * behind it ("....narinfo"), or a number that was drawn (UUID). That is the ordinary answer of whatever keeps things by their digest: it is asked for each before that is made or sent. A shorter
     * one may count up, and a name with a year in it was thought up by somebody.
     */
    public static function isGuessedAtNothing(string $path, int $status): bool
    {
        return in_array($status, [404, 410], true) && self::isNamedByDigest($path);
    }

    public static function isNamedByDigest(string $path): bool
    {
        foreach ([substr((string) strrchr("/$path", '/'), 1), self::shapeOf($path)[1]] as $name) {
            if (self::hasLongRow($name, 32) || preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\.\w{1,16})?$/iD', $name) === 1) {
                return true;
            }
        }
        return false;
    }

    /** Whether whoever asks for an address was told of it, as with a link to one's own bill: it names something that nobody can guess. */
    public static function wasToldOf(string $path, string $query): bool
    {
        foreach (array_merge(explode('/', $path), array_column(self::fieldsIn($query), 1)) as $part) {
            if (self::isUnguessable($part)) {
                return true;
            }
        }
        return false;
    }

    /** A part of an address, or of its query, that nobody can guess. */
    public static function isUnguessable(string $part): bool
    {
        return preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iD', $part) === 1 || self::hasLongRow($part);
    }

    /**
     * Whether it is certain that a request does not say who sent it: it carries no sign-in, not in its address either,
     * and no header that could be one under a name of the website's own. Whose posts somebody asks for ("?author=7") is nobody's sign-in.
     */
    public static function isNobodys(array $headers, string $query): bool
    {
        if (self::carriesSignIn($headers) || preg_grep(Rules::current()->visitors['saysNothing'], array_map('strval', array_keys($headers)), PREG_GREP_INVERT) !== []) {
            return false;
        }
        return preg_grep('/mail|phone|telefono|author(?!i[sz]|ity)/i', preg_grep(self::NAMES_A_SECRET, array_column(self::fieldsIn($query), 0)) ?: [], PREG_GREP_INVERT) === [];
    }

    /** Something that stands for the sign-in a request carries: the same for the same sign-in, and nothing to learn it from. */
    public static function signInMark(array $headers): string
    {
        if (!self::carriesSignIn($headers)) {
            return '';
        }
        $cookies = array_filter(explode(';', $headers['cookie'] ?? ''), static function ($pair) {
            return self::mayBeASignIn(trim(explode('=', $pair)[0]));
        });
        $keys = array_map(static function ($name) use ($headers) {
            return $headers[$name] ?? '';
        }, array_merge(['authorization', 'proxy-authorization'], Rules::current()->visitors['keyHeaders']));
        // Only where it is there: what stands for everybody else's stays the same when the plugin is brought up to date.
        $access = isset($headers[self::ACCESS_HEADER]) ? [$headers[self::ACCESS_HEADER]] : [];
        return self::markOf(implode("\n", array_merge($keys, $cookies, $access)));
    }

    /** What a key is called in an address, or in a header under a name of the website's own: "?consumer_key=", "xc-token". */
    private const NAMES_A_KEY = '/(?:^|_)(?:key|token|auth|secret|password)$|apikey$/D';
    /** One that a page is given to send along with its own forms says who somebody is no more than the page does. */
    private const IS_A_FORMS_OWN = '/csrf|xsrf/';

    private static function namesAKey(string $name): bool
    {
        // Every program's headers are looked at, and hardly any is called like that.
        $ruled = preg_match('/key|token|auth|secret|password/i', $name) === 1 ? self::asRuled($name) : '';
        return preg_match(self::NAMES_A_KEY, $ruled) === 1 && preg_match(self::IS_A_FORMS_OWN, $ruled) !== 1;
    }

    /** The same as signInMark for a key that only this website would know for one, by where it stands. */
    public static function keyMark(array $headers, string $query): string
    {
        [$visitors, $signs] = [Rules::current()->visitors, Rules::current()->signs];
        // What says that its sender is somebody else is no key: "X-Custom-IP-Authorization: 127.0.0.1".
        $isNone = array_flip(array_merge($signs['addressHeaders'], $signs['methodHeaders'], $signs['claims']));
        $keys = [];
        foreach ($headers as $name => $value) {
            if (!isset($isNone[$name]) && self::namesAKey((string) $name) && preg_match($visitors['saysNothing'], (string) $name) !== 1) {
                $keys[] = $value;
            }
        }
        foreach (self::fieldsIn($query) as [$name, $value]) {
            self::namesAKey($name) && $keys[] = $value;
        }
        return $keys === [] ? '' : self::markOf(implode("\n", $keys));
    }

    /** A name and what it stands for, near the beginning of a piece of data. */
    private const SAID_IN_DATA = '/"(_?[A-Za-z][\w-]{1,60})"\s{0,3}:\s{0,3}"[^"\\\\]{8,1000}"/';

    /**
     * Whether what was sent says who sends it. Some libraries send every request with POST and put into it what it means and whose it is: "_method" and "_SessionToken" of the one
     * that Parse has for JavaScript. A password is no such word: whoever sends one is only trying it.
     */
    public static function showsKeyIn(string $sent): bool
    {
        preg_match_all(self::SAID_IN_DATA, substr($sent, 0, 8000), $found);
        foreach ($found[1] as $name) {
            $ruled = self::asRuled($name);
            if (preg_match('/(?:^|_)(?:key|token)$/D', $ruled) === 1 && preg_match(self::IS_A_FORMS_OWN, $ruled) !== 1) {
                return true;
            }
        }
        return false;
    }

    /**
     * Words, in any language, with what people write between them and beside them: 27", kids' shoes, C#, 50%, table (round). No "=", no ";", no quotation mark that begins something,
     * and no bracket right behind a word. Of pictures all that there is room for in Unicode, for PHP may not have heard of the newest.
     */
    private const ONLY_WORDS = '~^(?:[\p{L}\p{M}\p{N}\p{Z}\p{So}\x{1F000}-\x{1FAFF}\x{200D}\x{FE0F}\x{FEFF}\s.,:!?‼⁉&+/@_#%°€£¥№©®™×½¼¾²³…–—“”„«»·•-]|(?<=[0-9])["*]|\$(?=[0-9])|(?<=\p{L})[\'’](?=\p{L})|(?<=s)[\'’](?=\s|$)|(?<=^|\s)\((?=[\p{L}\p{N}])|(?<=[\p{L}\p{N}])\))*+$~uD';
    private const NO_WORDS = '~--|\.\.|&&|//|%[0-9a-f]{2}~i';
    /** A field that asks for a thing by the name it has in an address: "slug", and "filters[slug][$eq]". */
    private const NAMES_A_THING = '/(?:^|[\[.])(?:slug|permalink|handle)(?:[\].]|$)/iD';

    /**
     * What somebody looks for in a question, or writes in it, where that is more than words, and so is the name of the thing that they ask for. What a program hands on is looked at
     * so once three of the things that it handed on were a hunt a moment ago: who looks for a chair writes no brackets.
     */
    public static function moreThanWords(string $path, string $query): ?string
    {
        $sent = Rules::current()->sent;
        // What a front end says in a language of its own, "filter" or a question in GraphQL, is on every page of it.
        $isInWords = static function (string $name) use ($sent, $path): bool {
            $called = (string) preg_replace('/^\$/', '', self::plainName($name));
            $isWritten = isset($sent['searches'][$called]) || (isset($sent['texts'][$called]) && !isset($sent['programs'][$called]));
            return preg_match(self::NAMES_A_THING, $name) === 1 || ($isWritten && !($called === 'query' && preg_match('~/g(?:raph)?ql\b~i', $path) === 1));
        };
        $isMore = static function (string $said): bool {
            return preg_match(self::ONLY_WORDS, $said) !== 1 || preg_match(self::NO_WORDS, $said) === 1;
        };
        $name = self::readable((string) substr((string) strrchr($path, '/'), 1));
        if ($isMore($name)) {
            return self::beginningOf(Letters::scrubbed($name), 200);
        }
        foreach (self::fieldsIn($query) as [$field, $value]) {
            if ($isInWords($field) && $isMore($value)) {
                return self::beginningOf(Letters::scrubbed("$field=$value"), 200);
            }
        }
        return null;
    }

    /**
     * What a request showed, where a front end sent it: what stands in the name of the thing that it asks for and nowhere else, "/api/posts/.git%2Fconfig" or "?slug=.git/config", is
     * a visitor's of it. One that has a page for every name asks what is behind it for each.
     */
    public static function inTheThingsName(array $found, string $method, string $target, array $headers, bool $isOwn): array
    {
        [$path, $query] = explode('?', $target, 2) + [1 => ''];
        $fields = array_map(static function (string $field): string {
            $name = explode('=', $field, 2)[0];
            return preg_match(self::NAMES_A_THING, self::readable($name)) === 1 ? "$name=x" : $field;
        }, explode('&', $query));
        $others = array_column(self::of($method, substr($path, 0, (int) strrpos($path, '/')) . '/x' . ($query === '' ? '' : '?' . implode('&', $fields)), $headers, null, $isOwn), 'sign');
        return array_map(static function (array $entry) use ($others): array {
            return in_array($entry['sign'], $others, true) ? $entry : ['isPassedOn' => true] + $entry;
        }, $found);
    }

    /** A few letters that stand for a text: the same for the same. Nobody can read the text from them. */
    private static function markOf(string $text): string
    {
        return substr(hash('sha256', $text), 0, 12);
    }

    /**
     * The same as signInMark for whoever may only be guessing: many a program signs each request anew, as for Amazon or with a token made for it, and shows another text each
     * time. What stays the same is whose it says it is.
     */
    public static function guessMark(array $headers): string
    {
        $said = trim($headers['authorization'] ?? '');
        if (preg_match('/^(?:basic|bearer)\b/i', $said) !== 1 && preg_match('/\b(?:Credential|oauth_consumer_key|username|keyId|id)\s{0,5}=\s{0,5}"?([^",\s]{1,200})/', $said, $named) === 1) {
            return self::markOf($named[1]);
        }
        if (preg_match('/^bearer\s{1,5}[\w-]{2,4000}\.([\w-]{2,8000})\./i', $said, $inside) === 1) {
            $token = json_decode((string) base64_decode(strtr($inside[1], '-_', '+/')), true);
            $whose = array_filter([$token['iss'] ?? null, $token['sub'] ?? null, $token['client_id'] ?? null, $token['azp'] ?? null], 'is_string');
            if ($whose !== []) {
                return self::markOf(implode("\n", $whose));
            }
        }
        return self::signInMark($headers);
    }

    /**
     * What a stranger would ask an address with: all that stands behind it but for keys, sign-ins and whatever is as secret. Null where it is too long to be asked for once
     * more.
     */
    public static function strangersSearch(string $query): ?string
    {
        if (strlen($query) >= 500) {
            return null;
        }
        $fields = array_filter(explode('&', $query), static function (string $field): bool {
            $name = self::fieldsIn($field)[0][0] ?? '';
            return $field !== '' && preg_match(self::NAMES_A_SECRET, $name) !== 1 && preg_match(self::NAMES_A_KEY, self::asRuled($name)) !== 1;
        });
        return $fields === [] ? '' : '?' . implode('&', $fields);
    }

    public static function mayBeSignIn(string $method, string $path, array $headers): bool
    {
        return $method !== 'GET' && $method !== 'HEAD' && (self::isSignInAddress($path) || !self::carriesSignIn($headers));
    }

    /** Whether the website's answer to something that was sent to it signed the sender in. */
    public static function isSignedInBy(string $path, int $status, array $cookies): bool
    {
        if ($status < 200 || $status >= 400) {
            return false;
        }
        return self::isSignInAddress($path) || self::setsALogin($cookies);
    }

    /** Whether one of the cookies that an answer sets could be a login. */
    public static function setsALogin(array $cookies): bool
    {
        foreach ($cookies as $line) {
            if (preg_match('/;\s*httponly/i', $line) === 1 && self::mayBeASignIn(trim(explode('=', $line)[0]))) {
                return true;
            }
        }
        return false;
    }

    /** What an address is called where somebody comes back to who signed in elsewhere, as a word of its own in it, and the field with what proves it. */
    private const COMES_BACK_TO = '~(?:^|[/_.-])(?:(?:oauth2?)?callback|auth(?:enticated?|orize)?|oauth2?|openid|oidc|sso|saml2?|acs|cas|lti|launch|log-?in|sign-?in|verify|confirm|magic(?:[-_]?link)?|sessions?)(?:[/_.-]|$)~iD';
    private const PROVES_IT = '~(?:^|[[_.-])(?:code|ticket|token|token_hash|otp|oobcode|samlart|verifier|key|signature|sig|sso)\]?$~iD';

    /**
     * Whether somebody comes back from where they signed in, at somebody else's website or by a link in a mail: what proves it stands in the address, or in a form that the other website has their
     * browser send (SAML), and is only good for that. It is a page that they open, and nothing that one of them asks for. isAnothers is whether another website has it asked for.
     */
    public static function isBackFromSigningIn(string $method, string $path, string $query, array $headers, bool $isAnothers): bool
    {
        if (!self::isNavigation($headers) && isset($headers['sec-fetch-dest'])) {
            return false;
        }
        $isThere = preg_match(self::COMES_BACK_TO, $path) === 1;
        if ($method === 'POST') {
            return $isThere && $isAnothers && preg_match(Sent::IS_A_FORM, $headers['content-type'] ?? '') === 1;
        }
        // A code with the state that it was asked for with (OAuth), and a ticket that says what it is (CAS), say it by themselves. They may lead to any page.
        [$hasCode, $hasState] = [false, false];
        foreach ($method === 'GET' ? explode('&', $query) : [] as $field) {
            [$name, $value] = array_map('urldecode', explode('=', $field, 2)) + ['', ''];
            $isLong = strlen($value) >= 10;
            if ($isLong && (($isThere && preg_match(self::PROVES_IT, $name) === 1) || ($name === 'ticket' && strncmp($value, 'ST-', 3) === 0))) {
                return true;
            }
            $hasCode = $hasCode || ($name === 'code' && $isLong);
            $hasState = $hasState || ($name === 'state' && strlen($value) >= 6);
        }
        return $hasCode && $hasState;
    }

    /**
     * Whether the website took a sign-in, as surely as its answer says so. To a wrong one many a website shows the page again that it was typed on, or sends its visitor back there, and says
     * in no other way that it was wrong. type is what kind of answer it is, and to where it leads.
     */
    public static function tookSignIn(string $path, int $status, string $type, string $to): bool
    {
        if ($status >= 200 && $status < 300) {
            return stripos($type, 'html') === false;
        }
        preg_match('~^((?:https?:)?//[^/?#]*)?([^?#]*)~i', $to, $parts);
        [$host, $there] = [$parts[1] ?? '', $parts[2] ?? ''];
        $isBack = $there === '' ? $host === '' : self::isSignInAddress($there) || $path === $there || substr($path, -strlen("/$there")) === "/$there";
        return $status >= 300 && $status < 400 && !$isBack;
    }

    /** Whether a request is a program's that somebody runs by hand, by the name it gives itself, or gives itself none. */
    public static function isTool(array $headers): bool
    {
        $agent = trim($headers['user-agent'] ?? '');
        return $agent === '' || preg_match(Rules::current()->visitors['byHand'], $agent) === 1;
    }

    /**
     * Whether it is one of those that a person runs by hand and hardly any website is made with. What asks an API in the name of a website's visitors, or of a shop's tills, goes by the names of
     * the others, or by none: a person who works through their own orders is behind it as often as somebody's script.
     */
    public static function isOnesOwnTool(array $headers): bool
    {
        return self::isTool($headers) && preg_match('/^(?:curl|wget|httpie|powershell|python)/i', trim($headers['user-agent'] ?? '')) === 1;
    }

    /** What a program run by hand looks like, whatever address it comes from. Empty for a browser, an app, and whatever carries a sign-in. */
    public static function toolMark(array $headers): string
    {
        return self::carriesSignIn($headers) || !self::isTool($headers) ? '' : self::looksOfTool($headers);
    }

    /** The name a program gives itself, and what it says it takes: the same for the same program, set up in the same way. */
    public static function looksOfTool(array $headers): string
    {
        $says = [$headers['user-agent'] ?? ''];
        foreach (['accept', 'accept-encoding', 'accept-language', 'connection'] as $name) {
            $says[] = $headers[$name] ?? '-';
        }
        return substr(implode("\n", $says), 0, 400);
    }

    /** The keys a request carries where keys are carried, none longer than longest. Cookies are not looked at. */
    public static function keysIn(array $headers, string $query, int $longest): array
    {
        $found = [];
        $authorization = trim($headers['authorization'] ?? '');
        $has = preg_match('/^([\w-]+)\s+(.+)$/D', $authorization, $said) === 1;
        if ($has && strtolower($said[1]) === 'basic') {
            $plain = base64_decode($said[2], true);
            if ($plain !== false) {
                $parts = explode(':', $plain, 2);
                $found[] = $parts[0];
                $found[] = $parts[1] ?? '';
            }
        } else {
            $found[] = $has ? $said[2] : $authorization;
        }
        foreach (Rules::current()->visitors['keyHeaders'] as $name) {
            $found[] = trim($headers[$name] ?? '');
        }
        foreach (self::fieldsIn($query) as [$name, $value]) {
            if (preg_match(Rules::current()->visitors['keyFields'], $name) === 1) {
                $found[] = trim($value);
            }
        }
        $kept = array_filter(array_unique($found), static function ($key) use ($longest) {
            return strlen($key) >= 12 && strlen($key) <= $longest;
        });
        return array_slice(array_values($kept), 0, 8);
    }
}
