<?php
// What a website can read in what it was sent. The same as reading.ts of the JavaScript plugin, and php/test checks that
// both come to the same.
//
// One and the same form can be written in very many ways, and every website reads it with something of its own: $_POST, what
// a framework makes of php://input, a library for XML. Whoever wants to hide something writes it in a way that the website reads and
// a guard does not. So nobody is taken at their word here. What was sent is read by what it says it is and by what it looks
// like, in each way that one of them might read it, and all that comes out of that is looked at (Sent.php).
//
// PHP has all of it before anybody asks for any of it. It is read in pieces all the same: a long one is looked at to its end, and
// no more of it is held at any time than two pieces. Nothing is hidden by what stands before it, however much that is.

namespace Cantic\Decoy;

/** What one piece of it had in it. */
final class Taken
{
    /** @var array<int, array{0: string, 1: string}> Its texts, each with the name it goes by. */
    public $fields = [];
    /** @var string[] The names of its files. */
    public $files = [];
    /** @var array<string, bool> The names of all that was sent, also of what is no text. */
    public $names = [];
    /** @var string|null A name that reaches into the program itself. */
    public $reaches = null;
    /** @var string|null A question to the database where a sign-in has a word. */
    public $asks = null;
    /** @var string[] The piece as text, in all the letters it may be written in. */
    public $texts = [];
    /** @var bool Whether it is JSON from its first letter to its last. */
    public $isJson = false;
    /** @var bool Whether far more comes out of it than stands in it (Room). */
    public $isEndless = false;

    /** So many names are looked at. Nobody has more. */
    private const MOST_NAMES = 4000;
    /** So deep PHP goes down into JSON by itself, and a website in PHP with it. */
    private const DEEPEST = 512;
    /** So deep is JSON taken apart that stands in JSON. */
    private const MOST_INSIDE = 2;
    /** What JSON may begin with: nearly every text begins with something else. */
    private const BEGINS_JSON = ['{' => true, '[' => true, ' ' => true, "\t" => true, "\n" => true, "\r" => true, "\v" => true, "\f" => true, "\xc2" => true, "\xe1" => true, "\xe2" => true, "\xe3" => true, "\xef" => true];

    /** @var Rules */
    private $rules;
    /** @var array<string, bool> The names that were seen to reach nowhere, each with the one before it. */
    private $harmless = [];
    /** @var array<string, string[]> The texts that hold JSON, each with what stands in it under no name of its own. */
    private $inside = [];

    public function __construct(Rules $rules)
    {
        $this->rules = $rules;
    }

    /** Notes the name of something. */
    public function name(string $name): void
    {
        if (count($this->names) < self::MOST_NAMES) {
            $this->names[strlen($name) > 2000 ? Signs::beginningOf($name, 2000) : $name] = true;
        }
    }

    /** The name that others stand under, as far as it can be part of a longer one: all of it was looked at when it was a field itself. */
    public static function around(string $name): string
    {
        return strlen($name) > 100 ? 'x' . substr($name, -100) : $name;
    }

    /** Notes a name that reaches into the program, by all that it is called. */
    public function reach(string $whole, string $name): void
    {
        // A list of a thousand things has the same few names a thousand times.
        if ($this->reaches !== null || isset($this->harmless[$whole])) {
            return;
        }
        if (Rules::finds($this->rules->signs['pollution'], $whole)) {
            $this->reaches = $name;
        } elseif (count($this->harmless) < self::MOST_NAMES) {
            $this->harmless[$whole] = true;
        }
    }

    /** Puts a text with the others. One that holds JSON says what stands in that. */
    public function text(string $name, string $value): void
    {
        if (!self::mayBeJson($value)) {
            $this->fields[] = [$name, $value];
            return;
        }
        if (isset($this->inside[$value])) {
            // One part of a form may be read in many ways, and under many names. All else that stands in it is there already.
            foreach ($this->inside[$value] as $said) {
                $this->fields[] = [$name, $said];
            }
            return;
        }
        [$inside, $from] = [self::parsed($value), count($this->fields)];
        if (is_array($inside)) {
            $this->json($inside, $name);
        } elseif ($inside === false) {
            (new AsJson($this->rules, $name))->read($value, true, $this);
        } else {
            $this->fields[] = [$name, $value];
        }
        $this->inside[$value] = [];
        for ($many = count($this->fields); $from < $many; $from++) {
            $this->fields[$from][0] === $name && $this->inside[$value][] = $this->fields[$from][1];
        }
    }

    /** Whether a text begins as JSON does that has more in it than one text. */
    public static function mayBeJson(string $text): bool
    {
        return $text !== '' && isset(self::BEGINS_JSON[$text[0]]) && preg_match('/^(?:\s|\xc2\xa0|\xe1\x9a\x80|\xe2[\x80\x81][\x80-\xaf]|\xe3\x80\x80|\xef\xbb\xbf)*+[\[{]/', $text) === 1;
    }

    /**
     * What stands in a text that is JSON itself, as forms and older pages send it: null where it is none, and false where it is
     * and PHP does not read it. It goes further down than PHP does then, or has half a letter in it. Something else may read it all the same.
     *
     * @return array|false|null
     */
    public static function parsed(string $text)
    {
        if (!self::mayBeJson($text)) {
            return null;
        }
        $plain = Signs::trimmed($text);
        if (strpos(']}', substr($plain, -1)) === false) {
            return null;
        }
        $said = json_decode($plain, true, self::DEEPEST, JSON_INVALID_UTF8_SUBSTITUTE);
        return is_array($said) ? $said : (json_last_error() === JSON_ERROR_SYNTAX ? null : false);
    }

    /** Whether something asks the database a question in the place of a word: {"$gt": ""}. */
    private static function isAsked($inner): bool
    {
        foreach (is_array($inner) ? $inner : [] as $word => $_) {
            if (is_string($word) && strncmp($word, '$', 1) === 0 && preg_match(SignIn::ASKS, $word) === 1) {
                return true;
            }
        }
        return false;
    }

    /** Takes what JSON says apart. It never goes down into itself: however deep somebody makes it, it is read. depth is in how much other JSON it stands. */
    public function json(array $said, string $called = '', int $depth = 0): void
    {
        for ($open = [[$called, $said, $depth]]; $open !== [];) {
            [$name, $value, $depth] = array_pop($open);
            if (is_string($value)) {
                // Some websites send JSON in JSON, and take it apart as well.
                $inside = $depth < self::MOST_INSIDE && strlen($value) > 4 ? self::parsed($value) : null;
                if (is_array($inside)) {
                    $open[] = [$name, $inside, $depth + 1];
                } elseif ($inside === false) {
                    (new AsJson($this->rules, $name))->read($value, true, $this);
                } else {
                    $this->fields[] = [$name, $value];
                }
                continue;
            }
            [$asked, $around] = [[], self::around($name)];
            // Many a form says a field's name beside what stands in it: { "name": "message", "value": "Hello" }.
            $says = is_string($value['value'] ?? null) ? array_filter([$value['name'] ?? null, $value['field'] ?? null, $value['key'] ?? null, $value['label'] ?? null], 'is_string') : [];
            foreach ($value as $key => $inner) {
                if (is_int($key) || ctype_digit($key)) {
                    // What stands under a number is one of many, and goes by the name of all of them.
                    (is_string($inner) || is_array($inner)) && $open[] = [$name, $inner, $depth];
                    continue;
                }
                isset($this->names[$key]) || $this->name($key);
                isset($this->harmless["$around.$key"]) || $this->reach("$around.$key", $key);
                if (is_array($inner)) {
                    self::isAsked($inner) && $asked[] = $key;
                    $open[] = [$key, $inner, $depth];
                } elseif (is_string($inner)) {
                    $open[] = [$key === 'value' && $says !== [] ? reset($says) : $key, $inner, $depth];
                }
            }
            if ($asked !== [] && $this->asks === null) {
                $signIn = new SignIn($this->rules);
                array_map([$signIn, 'named'], array_map('strval', array_keys($value)));
                array_map([$signIn, 'asked'], $asked);
                $signIn->noted($this);
            }
        }
    }
}

/** Whether a sign-in asks the database something in the place of a word, however far its fields stand apart. */
final class SignIn
{
    /** How a database is asked something in the place of a word. Counters say "$set" and "$os" of their visitors, and mean nothing of the kind. */
    public const ASKS = '/^\$(?:eq|ne|gte?|lte?|n?in|regex|exists|where|not|or|and|nor|expr|n?(?:i?like)|notlike|between|size|all|elemmatch|func(?:tion)?)$/iD';
    /** A name a form gives a field. What is no text at all, a recording that was pressed say, has none. */
    private const IS_A_NAME = '/^[\w.-]{1,60}$/D';
    private const MOST_NAMES = 1000;

    /** @var Rules */
    private $rules;
    /** @var bool Whether it is one, by one of its names. */
    private $isOne = false;
    /** @var string|null Under which name it asks. */
    private $asks = null;
    /** @var array<string, bool> The names that were looked at already. */
    private $seen = [];

    public function __construct(Rules $rules)
    {
        $this->rules = $rules;
    }

    public function named(string $name): void
    {
        if ($this->isOne || isset($this->seen[$name])) {
            return;
        }
        if (count($this->seen) < self::MOST_NAMES) {
            $this->seen[$name] = true;
        }
        $this->isOne = preg_match(self::IS_A_NAME, $name) === 1 && Rules::finds($this->rules->sent['signIn'], Signs::asRuled($name));
    }

    /** What stands under a name asks something. A price "up to 60" beside a pass for one day is what somebody looks for: who it is, or by which password, is nobody's to look for. */
    public function asked(string $name): void
    {
        if ($this->asks === null && preg_match(self::IS_A_NAME, $name) === 1 && Rules::finds($this->rules->sent['signInBy'], Signs::asRuled($name))) {
            $this->asks = $name;
        }
    }

    /** What was found so far. */
    public function noted(Taken $taken): void
    {
        $taken->asks = $taken->asks ?? ($this->isOne ? $this->asks : null);
    }
}

/** What is noted of the fields of a form, whichever way it is written. */
final class Fields
{
    /** @var Rules */
    private $rules;
    /** @var SignIn */
    private $signIn;
    /** @var bool Whether PHP took the form apart. JSON that comes as a form is one long name to PHP, with somebody's own words in it: that is read as JSON, and no name. */
    private $isPhps;

    public function __construct(Rules $rules, bool $isPhps = false)
    {
        [$this->rules, $this->signIn, $this->isPhps] = [$rules, new SignIn($rules), $isPhps];
    }

    public function take(string $called, string $value, Taken $taken): void
    {
        $parts = self::partsOf($called);
        $this->signIn->named($parts[0] ?? '');
        if (count($parts) > 1 && preg_grep(SignIn::ASKS, array_slice($parts, 1)) !== []) {
            $this->signIn->asked($parts[0]);
        }
        $this->signIn->noted($taken);
        $this->note($called, $taken);
        $taken->text(self::lastOf($parts), $value);
    }

    /** The same for a field with JSON in it that is too long to be read at once: what reads it piece by piece. */
    public function json(string $called, Taken $taken): AsJson
    {
        $this->note($called, $taken);
        return new AsJson($this->rules, self::lastOf(self::partsOf($called)));
    }

    private function note(string $called, Taken $taken): void
    {
        if (!$this->isPhps || strpbrk(substr($called, 0, 3), '"{<') === false) {
            $taken->name($called);
            $taken->reach($called, $called);
        }
    }

    /** The last part of a name, that says what it is. One of many goes by the name of all of them. */
    private static function lastOf(array $parts): string
    {
        while ($parts !== [] && ctype_digit((string) end($parts))) {
            array_pop($parts);
        }
        return (string) end($parts);
    }

    /**
     * The parts of a name the way forms write them: "user[email]" and "user.email" are an email that belongs to a user. What
     * Next.js puts in front of a form's names is left out.
     *
     * @return string[]
     */
    public static function partsOf(string $name): array
    {
        if (preg_match('/^[a-z][\w-]*$/iD', $name) === 1) {
            // Nearly every name is one word.
            return [$name];
        }
        return array_values(array_filter(preg_split('/[\[\].]+/', (string) preg_replace('/^_?\d{1,6}_/', '', explode("\0", $name, 2)[0])) ?: [], 'strlen'));
    }
}

/** Reads JSON. One that is all there is read as PHP reads it, and any other text by text, whatever stands around them. */
final class AsJson
{
    /** What nobody takes for JSON: these letters may not stand in it, neither in a text nor beside one. */
    private const IS_NONE = '/[\x00-\x08\x0b\x0c\x0e-\x1f]/';
    /** What never stands between two texts in JSON as everybody writes it. */
    private const IS_LOOSE = '~[\'$_/*`;=()<>]|[a-z]{6}~i';
    /** A name and a text the way people write them who leave quotes out, or take others. Some websites read that too. */
    private const LOOSELY = '/(?:\'([\w$.-]{1,60}+)\'|(?<![\w$.-])([\w$.-]{1,60}+))\s{0,20}+:\s{0,20}+(?:"([^"\\\\]*+(?:\\\\.[^"\\\\]*+)*+)"|\'([^\'\\\\]*+(?:\\\\.[^\'\\\\]*+)*+)\')/s';
    /** Half of a letter that takes two, by its number. */
    private const HALF_A_LETTER = '/\\\\(?:ud[89ab][0-9a-f]{2}\\\\ud[c-f][0-9a-f]{2}(*SKIP)(*F)|ud[89a-f][0-9a-f]{2}|.(*SKIP)(*F))/is';

    /** @var Rules */
    private $rules;
    /** @var SignIn */
    private $signIn;
    /** @var string What is not finished yet. */
    private $rest = '';
    /** @var string The last name there was, and the one that a field was said to have beside its text. */
    private $name;
    private $label = '';
    private $isFirst = true;
    private $isNone = false;
    private $isLoose = false;

    /** called is what it goes by where it stands in something else. */
    public function __construct(Rules $rules, string $called = '')
    {
        [$this->rules, $this->signIn, $this->name] = [$rules, new SignIn($rules), $called];
    }

    /** A text in JSON without the ways to write a letter by its number. */
    public static function unwritten(string $said): string
    {
        if (strpos($said, '\\') === false) {
            return $said;
        }
        $written = '"' . str_replace("\\'", "'", (string) preg_replace('/[\x00-\x1f]/', ' ', $said)) . '"';
        $plain = json_decode($written) ?? json_decode((string) preg_replace(self::HALF_A_LETTER, '\\ufffd', $written));
        return is_string($plain) ? $plain : $said;
    }

    /** Where a text ends that begins behind a quote, or null where it does not. */
    private static function closes(string $text, int $at): ?int
    {
        for ($length = strlen($text); ($at += strcspn($text, '"\\', $at)) < $length; $at += 2) {
            if ($text[$at] === '"') {
                return $at;
            }
            if ($at + 2 > $length) {
                break;
            }
        }
        return null;
    }

    public function read(string $text, bool $isLast, Taken $taken): void
    {
        // A recording that was pressed may begin like it.
        $this->isNone = $this->isNone || preg_match(self::IS_NONE, $text) === 1;
        if ($this->isNone) {
            return;
        }
        $whole = $this->isFirst && $isLast ? Taken::parsed($text) : null;
        $this->isFirst = false;
        $taken->isJson = $taken->isJson || is_array($whole) || $whole === false;
        if (is_array($whole)) {
            $taken->json($whole, $this->name);
            return;
        }
        [$rest, $ends] = [$this->rest . $text, 0];
        $length = strlen($rest);
        while (($at = strpos($rest, '"', $ends)) !== false) {
            $this->isLoose = $this->isLoose || ($at > $ends + 1 && preg_match(self::IS_LOOSE, substr($rest, $ends, $at - $ends)) === 1);
            $closes = self::closes($rest, $at + 1);
            if ($closes === null) {
                break;
            }
            $next = $closes + 1 + strspn($rest, " \t\n\r\v\f", $closes + 1, 20);
            $isName = $next < $length && $rest[$next] === ':';
            $next += $isName ? 1 : 0;
            if (!$isLast && $next === $length) {
                // The last one may have a colon after it that has not come yet.
                break;
            }
            $said = self::unwritten(substr($rest, $at + 1, $closes - $at - 1));
            if ($isName) {
                isset($taken->names[$said]) || $taken->name($said);
                $taken->reach(Taken::around($this->name) . ".$said", $said);
                $this->signIn->named($said);
                strncmp($said, '$', 1) === 0 && preg_match(SignIn::ASKS, $said) === 1 && $this->signIn->asked($this->name);
                $this->name = $said;
            } else {
                $isValue = $this->name === 'value';
                $called = $isValue && $this->label !== '' ? $this->label : $this->name;
                $inside = strlen($said) > 4 ? Taken::parsed($said) : null;
                is_array($inside) ? $taken->json($inside, $called, 1) : $taken->fields[] = [$called, $said];
                $this->label = in_array($this->name, ['name', 'field', 'key', 'label'], true) ? $said : ($isValue ? '' : $this->label);
            }
            $ends = $next;
        }
        $this->signIn->noted($taken);
        $this->isLoose = $this->isLoose || ($at === false && preg_match(self::IS_LOOSE, (string) substr($rest, $ends)) === 1);
        if ($this->isLoose) {
            Rules::each(self::LOOSELY, Signs::withPlainSpaces($rest), PHP_INT_MAX, static function (array $is) use ($taken): void {
                $taken->fields[] = [$is[1] !== '' ? $is[1] : $is[2], self::unwritten($is[4] ?? $is[3])];
            });
        }
        // Where quotes of two kinds stand beside each other, what is not finished may have begun earlier than it looks.
        $rest = $at !== false ? substr($rest, $at) : ($this->isLoose ? substr($rest, Reading::lastOf($rest)) : '');
        if ($rest !== '' && ($isLast || strlen($rest) > Reading::WAITS)) {
            $taken->fields[] = [$this->name, self::unwritten((string) preg_replace('/^.[\x80-\xbf]*+/s', '', $rest))];
            // No sign in front of a letter is parted from it.
            $cut = max(1, Reading::lastOf($rest));
            $signs = $cut - strlen(rtrim(substr($rest, 0, $cut), '\\'));
            $rest = '"' . substr($rest, $cut + $signs % 2);
        }
        $this->rest = $rest;
    }
}

/**
 * Reads a form in one line, as an address has it. isSaid is whether it says that it is one. Where it does not it may be what somebody
 * wrote, and only what reads like a field is one: a short text under a proper name.
 */
final class AsForm
{
    /** What was pressed, as pages press the recordings they send. A form writes none of these letters as they are. */
    public const IS_NO_TEXT = '/[\x00-\x08\x0e-\x1f\x7f]|\xef\xbf\xbd/';
    /** A name that a website may have given a field, in any language. */
    private const IS_PROPER = '/^[\p{L}\p{N}_.[\]$ -]{1,100}$/uD';

    /** @var Rules */
    private $rules;
    /** @var bool */
    private $isSaid;
    /** @var Fields */
    private $fields;
    /** @var string */
    private $rest = '';

    public function __construct(Rules $rules, bool $isSaid)
    {
        [$this->rules, $this->isSaid, $this->fields] = [$rules, $isSaid, new Fields($rules)];
    }

    public function read(string $text, bool $isLast, Taken $taken): void
    {
        $rest = $this->rest . $text;
        $ends = $isLast ? strlen($rest) : (int) strrpos("&$rest", '&');
        $this->take(substr($rest, 0, $ends), $taken);
        $rest = (string) substr($rest, $ends);
        if (strlen($rest) > Reading::WAITS) {
            // One that goes on and on. Its name stays with what is still to come of it.
            $this->take($rest, $taken);
            $equals = strpos($rest, '=');
            $rest = ($equals === false ? '' : substr(substr($rest, 0, $equals + 1), -200)) . substr($rest, Reading::lastOf($rest));
        }
        $this->rest = $rest;
    }

    private function take(string $text, Taken $taken): void
    {
        $all = strtr(Signs::asWritten($text), '+', ' ');
        $isOdd = preg_match(self::IS_NO_TEXT, $all) === 1;
        // What is said twice in the same words says nothing more.
        foreach (array_unique(explode('&', $all)) as $raw) {
            if ($raw === '') {
                continue;
            }
            [$called, $value] = explode('=', $raw, 2) + [1 => ''];
            if (strpos($raw, '%') !== false) {
                [$called, $value] = [Letters::scrubbed(rawurldecode($called)), Letters::scrubbed(rawurldecode($value))];
            }
            if ($called === '' || ($isOdd && $this->isNoise($raw, $called)) || (!$this->isSaid && !self::isLikeAField($called, $value))) {
                continue;
            }
            $this->fields->take($called, $value, $taken);
        }
    }

    private static function isLikeAField(string $called, string $value): bool
    {
        return preg_match(self::IS_PROPER, $called) === 1 && strpbrk($value, "\r\n") === false && !Signs::isLongerThan($value, 1000);
    }

    /** A recording that was pressed has all letters there are, as they are, and now and then an equals sign after two that could be a name. */
    private function isNoise(string $raw, string $called): bool
    {
        if (preg_match(self::IS_NO_TEXT, $raw) !== 1) {
            return false;
        }
        $parts = Fields::partsOf($called);
        $name = (string) end($parts);
        return preg_match(self::IS_NO_TEXT, $called) === 1 || (!Signs::isLongerThan($name, 3) && !Signs::isOneOf($this->rules->sent['narrow'], Signs::asRuled($name)) && !Signs::isOneOf($this->rules->sent['places'], Signs::asRuled($name)));
    }
}

/**
 * What looks like something else, and does not say what it is, may still be a form to a website that does not care for either. That is
 * looked at where it is all there, and no JSON: there an address among the texts would look like fields.
 */
final class AsFormToo
{
    /** @var AsForm */
    private $form;
    private $isFirst = true;

    public function __construct(Rules $rules)
    {
        $this->form = new AsForm($rules, false);
    }

    public function read(string $text, bool $isLast, Taken $taken): void
    {
        if ($this->isFirst && $isLast && !$taken->isJson) {
            $this->form->read($text, $isLast, $taken);
        }
        $this->isFirst = false;
    }
}

/** Reads the parts of a form that one row of letters stands between, as files are sent. */
final class AsPartsBy
{
    /** What a head says that a part is called, and which file it is: with quotes, with others, without, and in letters written by number. */
    private const IN_HEAD = '/(?<!\w)((?:file)?name)[ \t]{0,20}(?:\*\d{0,3}\*?)?[ \t]{0,20}=\s{0,20}(?:"([^"\\\\]*+(?:\\\\.[^"\\\\]*+)*+)"?|\'([^\'\r\n]*+)\'|([^;\r\n]*+))/is';
    /** The same as it is written by browsers and apps, one word after the other. */
    private const A_WORD_OF_IT = '/\G[ \t]{0,5};[ \t]{0,5}((?:file)?name\*?)=(?:"[^"\\\\\r\n]*+(?:\\\\[^\r\n][^"\\\\\r\n]*+)*+"|[^\s;"]*+)/i';
    /** A file that does not say of what kind it is some take for a field. As one it would be a short text on one line. */
    private const MOST_OF_A_FIELD = 1000;

    /** @var string */
    private $mark;
    /** @var Fields */
    private $fields;
    /** @var string */
    private $rest = '';
    /** @var bool */
    private $isInFile = false;

    public function __construct(string $row, Rules $rules)
    {
        [$this->mark, $this->fields] = ["--$row", new Fields($rules)];
    }

    /** PHP looks for something quickly as long as it is no longer than this. */
    private const QUICKLY_FOUND = 250;

    /**
     * Where a row stands in a text, from a place on, or null. A long one is compared as a whole wherever it may begin: PHP itself would compare it letter by letter
     * at every place that begins alike, and there may be as many as there are letters.
     */
    public static function placeOf(string $row, string $text, int $from = 0): ?int
    {
        $size = strlen($row);
        $begins = $size > self::QUICKLY_FOUND ? substr($row, 0, 8) : $row;
        $at = $from <= strlen($text) ? strpos($text, $begins, $from) : false;
        while ($at !== false && $size > self::QUICKLY_FOUND && substr_compare($text, $row, $at, $size) !== 0) {
            $at = strpos($text, $begins, $at + 1);
        }
        return $at === false ? null : $at;
    }

    /** What has to come before anything else is worth reading: it is in the middle of a file. */
    public function waitsFor(): ?string
    {
        return $this->isInFile ? $this->mark : null;
    }

    /** @return string[] The names in a head, in every way that somebody could read them. */
    private static function saidIn(string $head, string $word): array
    {
        $all = [];
        preg_match_all(self::IN_HEAD, $head, $found, PREG_SET_ORDER);
        foreach ($found ?: [] as $is) {
            if (strcasecmp($is[1], $word) === 0) {
                $said = isset($is[4]) ? trim($is[4]) : ($is[3] ?? $is[2]);
                $simply = (string) preg_replace('/\\\\([^\r\n])/', '$1', $said);
                // utf-8'en'na%6de
                $plain = (string) preg_replace_callback('/%([2-7][0-9a-f])/i', static function (array $is): string {
                    return chr((int) hexdec($is[1]));
                }, Signs::asWritten((string) preg_replace('/^[\w-]{0,40}\'[\w-]{0,20}\'/', '', $simply)));
                $all += [" $said" => $said, " $simply" => $simply, " $plain" => $plain];
            }
        }
        return array_slice(array_values($all), 0, 8);
    }

    /**
     * Whether a part is a file, for whoever reads it. Its head says so in the way that browsers and apps write it. In any other
     * way some would take it for a file and some for a field, and then it is looked at as both. value is as much of it as is there.
     */
    private static function isAFile(string $head, string $value): bool
    {
        $lines = preg_split('/\r?\n(?![ \t])/', $head) ?: [];
        $says = array_values(preg_grep('/^content-disposition[ \t]*:/i', $lines) ?: []);
        if (count($says) !== 1 || preg_match('/^content-disposition:[ \t]{0,5}form-data/i', $says[0], $begins) !== 1) {
            return false;
        }
        if (preg_grep('/^content-type:/i', $lines) === [] && !Signs::isLongerThan($value, self::MOST_OF_A_FIELD) && strpbrk(Signs::trimmed($value), "\r\n") === false) {
            return false;
        }
        [$words, $at] = [[], strlen($begins[0])];
        while (preg_match(self::A_WORD_OF_IT, $says[0], $is, 0, $at) === 1) {
            [$words[], $at] = [strtolower($is[1]), $at + strlen($is[0])];
        }
        sort($words, SORT_STRING);
        return preg_match('/^[ \t]{0,5};?[ \t]{0,5}$/D', substr($says[0], $at)) === 1 && preg_match('/^filename,(?:filename\*,)?name$/D', implode(',', $words)) === 1;
    }

    /** @return string[] What a part says, in every way that somebody could read it: some websites open what its head says is written in other letters. */
    private static function valuesIn(string $head, string $value): array
    {
        $all = strpos($value, "\0") === false ? [$value] : [$value, str_replace("\0", '', $value)];
        if (preg_match('/content-transfer-encoding[ \t]*:\s*(base64|quoted-printable)/i', $head, $is) === 1) {
            $all[] = Letters::scrubbed(strtolower($is[1]) === 'base64' ? (string) base64_decode(substr($value, 0, Reading::WAITS)) : quoted_printable_decode($value));
        }
        return $all;
    }

    /** @return array<int, array{0: string, 1: string}> Where a head may end, and what it is about begins. Some go by the one empty line, and some by another. */
    private static function headsIn(string $part): array
    {
        $all = preg_match('/\r?\n\r?\n/', $part, $is, PREG_OFFSET_CAPTURE) === 1 ? [$is[0][1] => [substr($part, 0, $is[0][1]), (string) substr($part, $is[0][1] + strlen($is[0][0]))]] : [];
        $strict = strpos($part, "\r\n\r\n");
        return array_values($strict === false ? $all : $all + [$strict => [substr($part, 0, $strict), (string) substr($part, $strict + 4)]]);
    }

    /** One part as far as it is there. */
    private function take(string $part, Taken $taken): void
    {
        foreach (self::headsIn($part) as [$head, $value]) {
            array_push($taken->files, ...self::saidIn($head, 'filename'));
            if (self::isAFile($head, $value)) {
                continue;
            }
            $names = self::saidIn($head, 'name');
            foreach (self::valuesIn($head, (string) preg_replace('/\r?\n$/D', '', $value)) as $said) {
                foreach ($names as $name) {
                    $this->fields->take($name, $said, $taken);
                }
            }
        }
    }

    public function read(string $text, bool $isLast, Taken $taken): void
    {
        [$rest, $size] = [$this->rest . $text, strlen($this->mark)];
        // Where parts begin: with the row itself, and from after it. Some want a whole new line in front of the row, and some do not.
        [$strict, $cuts] = [[], []];
        for ($at = self::placeOf($this->mark, $rest); $at !== null; $at = self::placeOf($this->mark, $rest, $at + $size)) {
            // In the middle of a line it is part of what somebody wrote, for everybody.
            if (preg_match('/^[ \t]{0,40}(?:\r?\n|--)/', substr($rest, $at + $size, 44), $after) === 1) {
                $cut = [$at, $at + $size + strlen($after[0])];
                ($cuts === [] || ($at > 1 && substr($rest, $at - 2, 2) === "\r\n")) && $strict[] = $cut;
                $cuts[] = $cut;
            }
        }
        foreach (count($strict) === count($cuts) ? [$strict] : [$strict, $cuts] as $some) {
            for ($nth = 1; $nth < count($some); $nth++) {
                $this->take(substr($rest, $some[$nth - 1][1], max(0, $some[$nth][0] - $some[$nth - 1][1])), $taken);
            }
        }
        if ($strict === []) {
            // Nothing began yet. What stands in front of the first part is read by nobody.
            $this->rest = (string) substr($rest, -$size - 50);
            return;
        }
        [$at, $from] = end($strict);
        $part = (string) substr($rest, $from);
        $isLong = strlen($rest) - $at > Reading::WAITS;
        $heads = self::headsIn($part);
        [$head, $value] = end($heads) ?: ['', null];
        $this->isInFile = $value !== null && self::isAFile($head, $value);
        if ($isLast || (!$this->isInFile && $isLong)) {
            $this->take($part, $taken);
        } elseif ($this->isInFile) {
            array_push($taken->files, ...self::saidIn($head, 'filename'));
        }
        if ($value !== null && ($this->isInFile || $isLong)) {
            $this->rest = "$this->mark\r\n$head\r\n\r\n" . substr($value, $this->isInFile ? -$size - 50 : Reading::lastOf($value));
        } else {
            // Nobody reads a head of a length without end.
            $this->rest = $value === null && strlen($rest) - $at > 2 * Reading::WAITS ? substr($rest, -Reading::WAITS) : substr($rest, $at);
        }
    }
}

/** Reads a form in parts, by whatever stands between them. */
final class AsParts
{
    /** What stands between the parts, where the type does not say it: the line in front of the first head. */
    private const ITS_OWN = '/(?:^|\n)--([^\r\n]{1,500}?)[ \t]{0,20}\r?\n[^\r\n]{0,200}?content-/i';
    /** So many ways to read what stands between are followed. */
    private const MOST_WAYS = 4;

    /** @var Rules */
    private $rules;
    /** @var string */
    private $type;
    /** @var AsPartsBy[] */
    private $ways = [];
    /** @var string */
    private $before = '';

    public function __construct(string $type, Rules $rules)
    {
        [$this->type, $this->rules] = [$type, $rules];
    }

    public function waitsFor(): ?string
    {
        return count($this->ways) === 1 ? $this->ways[0]->waitsFor() : null;
    }

    /** @return string[] What stands between the parts, in every way that somebody could read it out of the type. Where it is said more than once some go by the first and some by the last. */
    private static function between(string $type): array
    {
        $all = [];
        preg_match_all('/boundary[^=;,"]{0,20}=\s{0,20}(?:"([^"\\\\]*+(?:\\\\.[^"\\\\]*+)*+)"?|([^;]*+))/i', $type, $found, PREG_SET_ORDER);
        foreach (array_filter([$found[0] ?? null, end($found), $found[1] ?? null, $found[count($found) - 2] ?? null]) as $is) {
            $plain = $is[2] ?? '';
            array_push($all, ...(isset($is[2]) ? [trim($plain), trim(explode(',', $plain)[0]), (preg_split('/\s/', trim($plain)) ?: [''])[0]] : [$is[1], (string) preg_replace('/\\\\(.)/', '$1', $is[1])]));
        }
        return array_values(array_unique(array_filter($all, 'strlen')));
    }

    public function read(string $text, bool $isLast, Taken $taken): void
    {
        if ($this->ways === []) {
            $text = $this->before . $text;
            $rows = array_filter(self::between($this->type), static function (string $row) use ($text): bool {
                return AsPartsBy::placeOf("--$row", $text) !== null;
            }) ?: (preg_match(self::ITS_OWN, $text, $is) === 1 ? [$is[1]] : []);
            foreach (array_slice($rows, 0, self::MOST_WAYS) as $row) {
                $this->ways[] = new AsPartsBy($row, $this->rules);
            }
            $this->before = $this->ways === [] ? (string) substr($text, -Reading::WAITS) : '';
        }
        foreach ($this->ways as $way) {
            $way->read($text, $isLast, $taken);
        }
    }
}

/**
 * How much may come out of a text in XML that does not stand in it: a short form may stand for a long text, and elements that stand in each
 * other say all that is in the last one over again. Nobody writes more than this, but to keep a machine busy. Then nobody reads on.
 */
final class Room
{
    /** So much there is whatever was sent, and so many times as much as was sent besides. PHP's own parser takes less. */
    private const AT_FIRST = 4 * Sent::LOOKED_AT;
    private const TIMES = 8;

    private $left = self::AT_FIRST;

    public function sent(string $text): void
    {
        $this->left += self::TIMES * strlen($text);
    }

    public function take(string $more): void
    {
        $this->left -= strlen($more);
        if ($this->left < 0) {
            throw new \LengthException('far more comes out of it than stands in it');
        }
    }
}

/** What stands in elements that have more in them than one text. A website is given all of it as one: x' OR <a/>1=1. */
final class Elements
{
    /** An element that begins or ends, but for the sign at its end: PHP would look for that all the way through, once for each. */
    private const A_TAG = '~\G<(/?)([\w:.-]{1,60}+)((?:[^<>"\']++|"[^"]*+"|\'[^\']*+\')*+)~';
    /** Something that has begun, and may go on in the next piece. */
    private const HALF_A_TAG = '~\G<(?:[!?][^<>]{0,8}|/?[\w:.-]*+(?:[^<>"\']++|"[^"]*+"|\'[^\']*+\')*+(?:"[^"]*+|\'[^\']*+)?)$~D';
    /** What says nothing, or is a text whatever stands in it, and where it ends. */
    private const GOES_ON = ['<!--' => '-->', '<![CDATA[' => ']]>', '<?' => '?>'];
    /** So many stand in each other at most: PHP reads none that goes further down than 256. */
    private const DEEPEST = 300;

    /** @var Room */
    private $room;
    /** @var array<int, array{0: string, 1: string, 2: string, 3: bool}> Those that are open: how each is called, its own text, that with the texts of those in it, and whether it has more than one. */
    private $open = [];
    /** @var int How many are open below these. */
    private $deeper = 0;
    /** @var string Where something ends that began in the piece before, and what of that is not read yet. */
    private $until = '';
    private $rest = '';

    public function __construct(Room $room)
    {
        $this->room = $room;
    }

    /** Notes what an element says: by itself, and with what stands in those within it. One that says nothing itself only holds the others. */
    private function note(string $name, string $own, string $all, Taken $taken): void
    {
        if (Signs::trimmed($own) === '') {
            return;
        }
        $taken->fields[] = [$name, $own];
        if ($all !== $own) {
            $this->room->take($all);
            $taken->fields[] = [$name, $all];
        }
    }

    /** Puts a text with one that is open: what that says itself of it, and all of it. */
    private function put(int $at, string $own, string $all, Taken $taken): void
    {
        // In its place: a copy for each of very many short texts would take longer than all the rest.
        $one = &$this->open[$at];
        $one[3] = $one[3] || $one[2] !== '' || $own === '';
        if (strlen($one[2]) + strlen($all) > Reading::WAITS) {
            // One that goes on and on is looked at as far as it goes.
            [$own, $all] = [$one[1] . $own, $one[2] . $all];
            $this->note($one[0], $own, $all, $taken);
            [$one[1], $one[2], $own, $all] = ['', '', substr($own, Reading::lastOf($own)), substr($all, Reading::lastOf($all))];
        }
        $one[1] .= $own;
        $one[2] .= $all;
    }

    /** Puts a text with the one that is open last. */
    private function say(string $some, Taken $taken): void
    {
        if ($some !== '' && $this->open !== [] && $this->deeper === 0) {
            $this->put(count($this->open) - 1, $some, $some, $taken);
        }
    }

    private function close(Taken $taken): void
    {
        [$name, $own, $all, $isMore] = array_pop($this->open);
        $isMore && $this->note($name, $own, $all, $taken);
        $this->open === [] || $this->put(count($this->open) - 1, '', $all, $taken);
    }

    /** @param callable(string): string $plain gives a text as it is read */
    public function read(string $text, bool $isLast, callable $plain, Taken $taken): void
    {
        [$text, $this->rest] = [$this->rest . $text, ''];
        // A text goes from one of these to the other.
        [$from, $at, $length] = [0, 0, strlen($text)];
        while ($at < $length) {
            if ($this->until !== '') {
                $ends = strpos($text, $this->until, $at);
                // Its end may be cut in two.
                $goes = $ends === false ? max($at, $length - ($isLast ? 0 : strlen($this->until) - 1)) : $ends;
                $this->until === ']]>' && $this->say(substr($text, $at, $goes - $at), $taken);
                if ($ends === false) {
                    $this->rest = (string) substr($text, $goes);
                    return;
                }
                $from = $at = $ends + strlen($this->until);
                $this->until = '';
                continue;
            }
            $opens = strpos($text, '<', $at);
            if ($opens === false) {
                break;
            }
            $at = $opens;
            foreach (isset($text[$at + 1]) && strpos('!?', $text[$at + 1]) !== false ? self::GOES_ON : [] as $begins => $ends) {
                if (substr_compare($text, $begins, $at, strlen($begins)) === 0) {
                    $this->say($plain(substr($text, $from, $at - $from)), $taken);
                    $from = $at += strlen($begins);
                    $this->until = $ends;
                    continue 2;
                }
            }
            if (preg_match(self::A_TAG, $text, $is, 0, $at) !== 1 || ($text[$at + strlen($is[0])] ?? '') !== '>') {
                if (!$isLast && $length - $at < Reading::WAITS && preg_match(self::HALF_A_TAG, $text, $is, 0, $at) === 1) {
                    $this->say($plain(substr($text, $from, $at - $from)), $taken);
                    $this->rest = substr($text, $at);
                    return;
                }
                // It is a sign like any other.
                $at++;
                continue;
            }
            $this->say($plain(substr($text, $from, $at - $from)), $taken);
            $from = $at += strlen($is[0]) + 1;
            if ($is[1] === '/') {
                $this->deeper > 0 ? $this->deeper-- : ($this->open === [] || $this->close($taken));
            } elseif ($this->deeper > 0 || count($this->open) >= self::DEEPEST) {
                $this->deeper += substr($is[3], -1) === '/' ? 0 : 1;
            } else {
                $this->open[] = [(string) preg_replace('/^.*:/', '', $is[2]), '', '', strpos($is[3], '>') !== false];
                substr($is[3], -1) === '/' && $this->close($taken);
            }
        }
        $some = (string) substr($text, $from);
        if (!$isLast && preg_match('/&[\w:.#-]{0,60}$/D', substr($some, -61), $is) === 1) {
            // A letter by its name or its number may be cut in two as well.
            [$some, $this->rest] = [substr($some, 0, -strlen($is[0])), $is[0]];
        }
        $this->say($plain($some), $taken);
    }
}

/** Reads XML: what stands in its elements, and beside their names. */
final class AsXml
{
    private const AN_ELEMENT = '~<([\w:.-]{1,60}+)(?:\s[^<>]*+)?>([^<>]++)</~';
    private const AN_ATTRIBUTE = '/\s([\w:.-]{1,60}+)\s{0,5}=\s{0,5}(?:"([^"<]*+)"|\'([^\'<]*+)\')/';
    /** A word that stands for a text of its own, and one that stands for such words. */
    private const A_SHORT_FORM = '/<!ENTITY\s{1,20}(%\s{1,20})?([\w:.-]{1,60})\s{1,20}(?:"([^"]*+)"|\'([^\']*+)\')/i';
    private const IN_XML = ['lt' => '<', 'gt' => '>', 'quot' => '"', 'apos' => "'", 'amp' => '&'];
    private const MOST_SHORT_FORMS = 100;

    /** @var string */
    private $rest = '';
    /** @var Room */
    private $room;
    /** @var bool Whether far more came out of it than stands in it. */
    private $isEndless = false;
    /** @var Elements */
    private $elements;
    /** @var array<string, string> The words that stand for a text, each with that. */
    private $short = [];

    public function __construct()
    {
        $this->room = new Room();
        $this->elements = new Elements($this->room);
    }

    /** A text with every letter as itself that is written by its name or its number. */
    private static function decoded(string $text): string
    {
        return strpos($text, '&') === false ? $text : (string) preg_replace_callback('/&(lt|gt|quot|apos|amp|#x[0-9a-f]{1,6}|#\d{1,7});/i', static function (array $is): string {
            $said = strtolower($is[1]);
            $code = $said[0] !== '#' ? 0 : (int) ($said[1] === 'x' ? hexdec(substr($said, 2)) : substr($said, 1));
            return self::IN_XML[$said] ?? ($code < 128 ? chr($code) : html_entity_decode("&#$code;", ENT_QUOTES, 'UTF-8'));
        }, $text);
    }

    /** The same, with what its short forms stand for: one may stand for others. */
    private function plain(string $text): string
    {
        $isMore = $this->short !== [] && strpos($text, '&') !== false;
        for ($round = 0; $isMore && $round < 8; $round++) {
            $longer = (string) preg_replace_callback('/&([\w:.-]{1,60});/', function (array $is): string {
                if (!isset($this->short[$is[1]])) {
                    return $is[0];
                }
                $this->room->take($this->short[$is[1]]);
                return $this->short[$is[1]];
            }, $text);
            [$isMore, $text] = [$longer !== $text, $longer];
        }
        return self::decoded($text);
    }

    /** Notes the short forms that a text has, and what each stands for. Of some it is only said which others there are. */
    private function learn(string $text, array &$fields): void
    {
        stripos($text, '<!ENTITY') !== false && Rules::each(self::A_SHORT_FORM, $text, self::MOST_SHORT_FORMS, function (array $is) use (&$fields): void {
            $said = (string) end($is);
            $fields[] = ['', self::decoded($said)];
            if ($is[1] === '' && count($this->short) < self::MOST_SHORT_FORMS) {
                // It is read once where it is said, and once more where it is used.
                $this->short += [$is[2] => preg_match('/&#/', $said) === 1 ? (string) preg_replace_callback('/&#[^;]{1,8};/', static function (array $is): string {
                    return self::decoded($is[0]);
                }, $said) : $said];
            } elseif ($is[1] !== '') {
                $this->learn($said, $fields);
            }
        });
    }

    /** end is what stands behind it for whoever reads on: the next sign for an element. */
    private function take(string $text, string $end, Taken $taken): void
    {
        $nothing = static function (): string {
            return '';
        };
        $plainly = Signs::withoutBetween(Signs::withoutBetween($text, '<!--', '-->', $nothing), '<![CDATA[', ']]>', static function (string $said): string {
            return strtr($said, ['<' => '&lt;', '>' => '&gt;', '&' => '&amp;']);
        });
        $shorts = [];
        $this->learn($plainly, $shorts);
        foreach ([self::AN_ELEMENT, self::AN_ATTRIBUTE] as $looksLike) {
            Rules::each($looksLike, $plainly . $end, PHP_INT_MAX, function (array $is) use ($taken): void {
                $taken->fields[] = [(string) preg_replace('/^.*:/', '', $is[1]), $this->plain((string) end($is))];
            });
        }
        array_push($taken->fields, ...$shorts);
    }

    public function read(string $text, bool $isLast, Taken $taken): void
    {
        if ($this->isEndless) {
            return;
        }
        $this->room->sent($text);
        try {
            $this->readTexts($this->rest . $text, $isLast, $taken);
            $this->elements->read($text, $isLast, function (string $some): string {
                return $this->plain($some);
            }, $taken);
        } catch (\LengthException $error) {
            $this->isEndless = $taken->isEndless = true;
        }
    }

    /** Reads each text that stands alone, whatever stands around it. */
    private function readTexts(string $rest, bool $isLast, Taken $taken): void
    {
        if ($isLast) {
            $this->take($rest, '', $taken);
            return;
        }
        // An element is read once its end is there: that stands behind the next sign for one.
        for ($last = strrpos($rest, '<'); $last !== false && preg_match('/^\w/', substr($rest, $last + 1, 1) . 'a') !== 1;) {
            $last = $last === 0 ? false : strrpos($rest, '<', $last - strlen($rest) - 1);
        }
        $last = (int) $last;
        $this->take(substr($rest, 0, $last), '</', $taken);
        $rest = substr($rest, $last);
        if (strlen($rest) > Reading::WAITS) {
            $this->take($rest, '</', $taken);
            $ends = strpos($rest, '>');
            $rest = ($ends === false ? '' : substr(substr($rest, 0, $ends + 1), -200)) . substr($rest, Reading::lastOf($rest));
        }
        $this->rest = $rest;
    }
}

/** Reads a question to an API that is asked in a language of its own. */
final class AsQuestion
{
    /** A value that stands in one: login(email: "ana@mail.net"). */
    private const IN_IT = '/\b(\w{1,60})\s{0,5}:\s{0,5}(?:"""(.*?)"""|"([^"\\\\]*+(?:\\\\.[^"\\\\]*+)*+)")/s';
    private const IS_ONE = '/^\s*+(?:query|mutation|subscription|fragment|\{).*\{/s';

    public function read(string $text, bool $isLast, Taken $taken): void
    {
        $taken->fields[] = ['query', $text];
    }

    /** Puts what stands in the questions among some fields with the others. */
    public static function askedIn(Taken $taken): void
    {
        foreach ($taken->fields as [$name, $value]) {
            if (strlen($name) < 10 && in_array(strtolower($name), ['query', 'mutation', 'operation'], true) && Rules::finds(self::IS_ONE, $value)) {
                Rules::each(self::IN_IT, $value, PHP_INT_MAX, static function (array $is) use ($taken): void {
                    $taken->fields[] = [$is[1], isset($is[3]) ? AsJson::unwritten($is[3]) : $is[2]];
                });
            }
        }
    }
}

/** Turns bytes into text, piece by piece, by the letters that they are written in. */
final class Letters
{
    /**
     * Letters of two bytes, of which the second may look like a sign that says something: a quote is none any more behind it. In
     * all others that somebody may name a sign is the same as everywhere. The names are these few: nobody who sends something gets to
     * choose what else PHP knows.
     */
    private const OF_TWO = '/^(?:(?:x-)?sjis|shift[-_]?jis|ms_kanji|windows-31j|cp932|gbk|cp936|gb18030|gb2312|big-?5|euc-?kr|uhc|cp949|ks_c_5601-1987|iso-2022-jp)$/D';
    /** How an XML text says itself what it is written in. What reads it goes by that, whatever else was said. */
    private const IN_XML = '/^\s{0,100}<\?xml\s[^>]{0,200}?\bencoding\s{0,5}=\s{0,5}["\']([\w.:-]{1,40})/i';

    /** How "<?xm" begins in the letters of very large machines, which PHP's own parser reads, and what each of these is for everybody else. */
    private const OF_MACHINES = "\x4c\x6f\xa7\x94";
    private const FROM_MACHINES = "?????\t???????\r???????\n???????????????\n?????????????????????????? ?????????[.<(+|&?????????!\$*);?-/?????????,%_>??????????`:#@'=\"?abcdefghi???????jklmnopqr???????~stuvwxyz???[??^?????????[]?]??{ABCDEFGHI??????}JKLMNOPQR??????\\?STUVWXYZ??????0123456789??????";

    /** @var string As everybody writes where it is empty, "wide" for letters of two bytes or four, "+" and "&" for those of seven bits, "machine", or a name. */
    private $in;
    /** @var string The beginning of a letter that goes on in the next piece. */
    private $rest = '';
    private $isFirst = true;

    private function __construct(string $in)
    {
        $this->in = $in;
    }

    /**
     * All the letters something may be written in, by what it says and by its first piece. A website goes by what its sender says they are,
     * or does not care. So it is read as everybody writes, and besides in what it says where that is something else.
     *
     * @return self[]
     */
    public static function of(string $type, string $first): array
    {
        $all = [new self('')];
        if (strpos(substr($first, 0, 4), "\0") !== false || strncmp($first, "\xff\xfe", 2) === 0 || strncmp($first, "\xfe\xff", 2) === 0) {
            $all[] = new self('wide');
        }
        if (strncmp($first, self::OF_MACHINES, 4) === 0) {
            $all[] = new self('machine');
        }
        $names = [preg_match('/charset[^=;]{0,10}=\s{0,5}["\']?([^"\';,\s]{1,40})/i', $type, $is) === 1 ? strtolower($is[1]) : '', preg_match(self::IN_XML, $first, $is) === 1 ? strtolower($is[1]) : ''];
        foreach (array_unique(array_filter($names, 'strlen')) as $name) {
            if (preg_match('/utf\W?7/', $name) === 1) {
                $all[] = new self(strpos($name, 'imap') === false ? '+' : '&');
            } elseif (preg_match(self::OF_TWO, $name) === 1 && self::from($name, 'a') !== null) {
                $all[] = new self($name);
            }
        }
        return $all;
    }

    /** Something as whatever reads it has it: with something else in the place of what is no letter in any alphabet. */
    public static function scrubbed(string $said): string
    {
        return preg_match('//u', $said) === 1 ? $said : (string) json_decode((string) json_encode($said, JSON_INVALID_UTF8_SUBSTITUTE));
    }

    /** What is written in letters of that name, or null where nobody here knows them: PHP has two ways to that, and may have neither. */
    private static function from(string $name, string $said): ?string
    {
        try {
            $text = function_exists('mb_convert_encoding') ? @mb_convert_encoding($said, 'UTF-8', $name) : false;
        } catch (\Throwable $error) {
            $text = false;
        }
        $text = is_string($text) || !function_exists('iconv') ? $text : @iconv($name, 'UTF-8', $said);
        return is_string($text) ? $text : null;
    }

    /** Letters of seven bits: a sign, what they are, and a minus. */
    private function outOfSeven(string $text, bool $isLast): string
    {
        $text = $this->rest . $text;
        // Whatever stands behind the last sign may go on in the next piece.
        [$at, $length] = [strrpos($text, $this->in), strlen($text)];
        $open = $isLast ? $length : max($at === false ? $length - 1 : $at, $length - 200, 0);
        $this->rest = substr($text, $open);
        return (string) preg_replace_callback($this->in === '+' ? '~\+([A-Za-z0-9+/]{2,}+)-?~' : '~&([A-Za-z0-9+,]{2,}+)-?~', static function (array $is): string {
            $bytes = strlen($is[1]) % 4 === 1 ? '' : (string) base64_decode(strtr($is[1], ',', '/'));
            return strlen($bytes) < 2 ? $is[0] : AsJson::unwritten('\u' . implode('\u', str_split(bin2hex(substr($bytes, 0, strlen($bytes) & ~1)), 4)));
        }, substr($text, 0, $open));
    }

    public function read(string $piece, bool $isLast): string
    {
        if ($this->in === '+' || $this->in === '&') {
            return $this->outOfSeven(self::scrubbed($piece), $isLast);
        }
        if ($this->in === 'machine') {
            return strtr($piece, implode('', array_map('chr', range(0, 255))), self::FROM_MACHINES);
        }
        $piece = $this->rest . $piece;
        // The last letter may go on in the next piece. Behind a plain sign none does, whatever they are.
        $half = $this->in === '' || $this->in === 'wide' ? '/(?:[\xc2-\xdf]|[\xe0-\xef][\x80-\xbf]?|[\xf0-\xf4][\x80-\xbf]{0,2})$/D' : '/[^\x00-\x2f]{1,100}$/D';
        $this->rest = !$isLast && preg_match($half, substr($piece, -100), $is) === 1 ? $is[0] : '';
        $piece = $this->rest === '' ? $piece : substr($piece, 0, -strlen($this->rest));
        if ($this->isFirst && strncmp($piece, "\xef\xbb\xbf", 3) === 0) {
            // The mark that some put before a text.
            $piece = (string) substr($piece, 3);
        }
        $this->isFirst = $this->isFirst && $piece === '';
        if ($this->in !== '' && $this->in !== 'wide') {
            return self::scrubbed((string) self::from($this->in, $piece));
        }
        $text = self::scrubbed($piece);
        // What people write tricks in has nothing in the other bytes of such a letter.
        return $this->in === '' ? $text : str_replace(["\0", "\u{fffd}", "\u{feff}"], '', $text);
    }
}

/** Reads what is sent with one request, piece by piece, from its first byte on. */
final class Reading
{
    /** A text that is not finished waits for its end as long as it is no longer than this. A longer one is looked at as far as it goes. */
    public const WAITS = 32768;
    /** So much of that is looked at once more with what comes after it: a trick may stand in both. */
    private const TWICE = 2000;

    /** @var string What it says it is. */
    private $type;
    /** @var Rules */
    private $rules;
    /** @var bool Whether PHP took it for a form. That is looked at as PHP has it (Sent.php): here it is only read for what else it may be. */
    private $isForm;
    /** @var array<int, array{0: Letters, 1: object[]}>|null For all the letters it may be written in, the ways to read it. */
    private $ways = null;
    /** So much of the end of each piece is kept while a file goes by: the row that the next part begins with may stand in two of them. */
    private const AN_END = 1000;
    /** @var string */
    private $end = '';
    /** @var bool Whether nobody has read the piece before. */
    private $isPassed = false;

    public function __construct(string $type, Rules $rules, bool $isForm = false)
    {
        [$this->type, $this->rules, $this->isForm] = [$type, $rules, $isForm];
    }

    /** Where the last letters of a text begin, that are looked at once more. */
    public static function lastOf(string $text): int
    {
        for ($at = max(0, strlen($text) - self::TWICE); isset($text[$at]) && (ord($text[$at]) & 0xc0) === 0x80; $at++) {
            // None of them is cut in two.
        }
        return $at;
    }

    /**
     * Whether something is no text, by how it begins: a picture, a film, a recording that was pressed. A form has all kinds of things in
     * it, and is never taken for that.
     */
    public static function isNoText(string $type, string $first): bool
    {
        if (preg_match('/x-www-form-urlencoded|multipart/i', $type) === 1) {
            return false;
        }
        $begins = Letters::of('', '')[0]->read(substr($first, 0, 512), false);
        return preg_match(AsForm::IS_NO_TEXT, $begins) === 1 && preg_match('/^(?:[\s\x00]|\xc2\xa0|\xef\xbf\xbd|\xef\xbb\xbf)*+[\[{"<]/', $begins) !== 1;
    }

    /** @return object[] The ways to read something: by what it says it is, and by what its first letter is. */
    private function readingsFor(string $text): array
    {
        $says = '';
        foreach (['form' => '/x-www-form-urlencoded/i', 'parts' => '/^\s*multipart\b/i', 'json' => '/json/i', 'xml' => '/\bxml\b/i', 'question' => '/graphql/i'] as $kind => $looksLike) {
            $says = $says === '' && preg_match($looksLike, $this->type) === 1 ? $kind : $says;
        }
        $begins = Signs::trimmed(substr($text, strspn($text, " \t\n\r\v\f"), 100));
        $first = $begins === '' ? '-' : $begins[0];
        $looks = strpos('{["', $first) !== false ? 'json' : ($first === '<' ? 'xml' : (preg_match('/^--\S/', $begins) === 1 ? 'parts' : 'form'));
        $all = [];
        foreach (['json', 'parts', 'xml', 'question', 'form'] as $kind) {
            if ($says !== $kind && $looks !== $kind) {
                $kind === 'form' && $says === '' && $all[] = new AsFormToo($this->rules);
                continue;
            }
            switch ($kind) {
                case 'json':
                    $all[] = new AsJson($this->rules);
                    break;
                case 'parts':
                    $all[] = new AsParts($this->type, $this->rules);
                    break;
                case 'xml':
                    $all[] = new AsXml();
                    break;
                case 'question':
                    $all[] = new AsQuestion();
                    break;
                default:
                    $this->isForm || $all[] = new AsForm($this->rules, $says === 'form');
            }
        }
        return $all;
    }

    /** Gives what stands in the next piece, together with what of the one before was not finished. */
    public function read(string $piece, bool $isLast): Taken
    {
        $taken = new Taken($this->rules);
        // Films are large. Nothing of one is read, except where it ends.
        $row = $this->waitsFor();
        if ($row !== null) {
            [$all, $begins] = [$this->end . $piece, strlen($this->end)];
            $at = AsPartsBy::placeOf($row, $all);
            if ($at === null && !$isLast) {
                [$this->end, $this->isPassed] = [substr($all, -max(self::AN_END, strlen($row) + 50)), true];
                return $taken;
            }
            // What was read of the piece before is still known there.
            $piece = substr($all, max($this->isPassed ? 0 : $begins, (int) $at - 2));
        }
        $this->ways = $this->ways ?? array_map(static function (Letters $letters): array {
            return [$letters, []];
        }, Letters::of($this->type, $piece));
        foreach ($this->ways as $nth => [$letters, $readings]) {
            $text = $letters->read($piece, $isLast);
            $taken->texts[] = $text;
            if ($readings === []) {
                if (!$isLast && Signs::trimmed($text) === '') {
                    // Its first letter has not come yet.
                    continue;
                }
                $readings = $this->ways[$nth][1] = $this->readingsFor($text);
            }
            foreach ($readings as $one) {
                $one->read($text, $isLast, $taken);
            }
        }
        AsQuestion::askedIn($taken);
        $row = $this->waitsFor();
        [$this->end, $this->isPassed] = [$row === null ? '' : substr($piece, -max(self::AN_END, strlen($row) + 50)), false];
        return $taken;
    }

    /** What has to come before anything else is worth reading, where it is in the middle of a file and there is one way to read it. */
    private function waitsFor(): ?string
    {
        $one = $this->ways !== null && count($this->ways) === 1 && count($this->ways[0][1]) === 1 ? $this->ways[0][1][0] : null;
        return $one instanceof AsParts ? $one->waitsFor() : null;
    }
}
