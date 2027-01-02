<?php
// What the owner of a website in PHP has set: in the environment, and in a file, which goes first where both say something. Only two words in the key's place go before that file: "off", which start.php
// asks for before it reads any, and "alone". That file is written by hand, it is PHP, and it is read before every page. So it may say things in whatever way somebody would think of. A mistake in it costs
// the website no page, or a single one where nobody can know of it before. Many a one writes it to calm the plugin down: so with a mistake in it the plugin only watches, and the log says what is wrong.

namespace Cantic\Maze;

final class Settings
{
    /** What may be set, by its name in that file or in the environment (CANTIC_SITE_KEY): in small letters, and without what stands between its words. */
    private const NAMES = [
        'key' => 'key', 'sitekey' => 'key', 'site' => 'site', 'endpoint' => 'endpoint', 'hunt' => 'hunt', 'proxies' => 'proxies', 'trustproxy' => 'proxies', 'never' => 'never', 'tripwires' => 'tripwires',
        'isattacker' => 'isAttacker', 'sessioncookies' => 'sessionCookies', 'scanners' => 'scanners', 'folder' => 'folder', 'log' => 'log', 'freshrules' => 'freshRules',
    ];
    private const LISTS = ['never' => 'CANTIC_NEVER', 'tripwires' => 'CANTIC_TRIPWIRES', 'sessionCookies' => 'CANTIC_SESSION_COOKIES', 'scanners' => 'CANTIC_SCANNERS'];
    private const TEXTS = ['key' => 'CANTIC_SITE_KEY', 'endpoint' => 'CANTIC_ENDPOINT', 'folder' => 'CANTIC_FOLDER'];
    private const NO = ['off', 'false', '0', 'no'];
    private const YES = ['on', 'true', '1', 'yes', 'lock', 'locks', 'active', 'enable', 'enabled', 'block'];
    private const DAY = 86400;

    /** @var array{0: string, 1: string, 2: string[]}|null the file that PHP is reading at this moment, what stands for it in a note, and where such a note may lie */
    private static $reading = null;

    /** What the environment says under a name. Some tools hand on the quotation marks that stand around a setting in a file. */
    public static function said(string $name): string
    {
        // Some hosts take that function away.
        $value = function_exists('getenv') ? getenv($name) : false;
        $value = trim($value === false ? (string) ($_SERVER[$name] ?? '') : $value);
        return trim((string) preg_replace('/^(["\'])(.*)\\1$/Ds', '$2', $value));
    }

    /** Whether one word in the key's place switches all of it off. */
    public static function isOff(string $key): bool
    {
        return in_array(strtolower($key), self::NO, true);
    }

    /** Whether that word has it guard without the maze service. Some text of the owner's may stand behind it (keys.ts). */
    private static function isAlone(string $key): bool
    {
        return preg_match('/^(?:cs_)?alone(?::|$)/Di', $key) === 1;
    }

    /**
     * All that is set, and what is wrong with it: the rest of a sentence, or an empty text. Where something is, nobody is locked out.
     *
     * @param string $file what the owner says
     * @param string $number the file with the website's number or its key, where somebody else has put that in (site-key.php)
     * @param callable(string): string $said what the environment says under a name
     * @param string[] $folders where it may be written down that a page ended in the owner's file, the best first
     * @return array{0: array<string, mixed>, 1: string}
     */
    public static function of(string $file, string $number, callable $said, array $folders = []): array
    {
        [$own, $wrong] = is_file($file) ? self::in($file, $folders) : [[], ''];
        if (is_file($number) && $said('CANTIC_SITE_KEY') === '') {
            $own += (array) @include $number;
        }
        $is = ['isAttacker' => $own['isAttacker'] ?? null, 'log' => array_key_exists('log', $own) ? !in_array(self::word($own['log']), array_merge(self::NO, ['']), true) : $said('CANTIC_LOG') === '1'];
        foreach (self::TEXTS as $name => $setting) {
            $is[$name] = trim(is_scalar($own[$name] ?? null) ? (string) $own[$name] : '') ?: $said($setting);
        }
        $is['key'] = self::isAlone($said('CANTIC_SITE_KEY')) || self::isAlone($is['key']) ? 'alone' : $is['key'];
        $is['freshRules'] = !in_array(self::word($own['freshRules'] ?? null), self::NO, true);
        foreach (self::LISTS as $name => $setting) {
            $is[$name] = self::listed($own[$name] ?? $said($setting));
        }
        $is['proxies'] = self::inFront($own['proxies'] ?? $said('CANTIC_TRUST_PROXY'));
        $word = self::word($own['hunt'] ?? $said('CANTIC_HUNT'));
        if (!in_array($word, array_merge(self::NO, self::YES, ['watch', '']), true) && $wrong === '') {
            $wrong = (isset($own['hunt']) ? "'hunt' in " . basename($file) : 'CANTIC_HUNT') . ' is set to "' . self::plainly($word, 40) . '", which it does not know. Set it to on, watch or off.';
        }
        // Nothing said is not the same as a yes: the maze service may know better then.
        $is['hunt'] = $wrong !== '' || $word === 'watch' ? 'watch' : ($word === '' ? null : in_array($word, self::YES, true));
        return [$is, $wrong];
    }

    /** What an owner's file says, each by the name that counts here, and what is wrong with it. */
    private static function in(string $file, array $folders): array
    {
        $code = is_readable($file) ? @file_get_contents($file) : false;
        // Saved once more it is another one, also with the same in it.
        $mark = substr(hash('sha256', @filemtime($file) . "\n$code"), 0, 16);
        [$there, $ended] = self::endedAPage($folders);
        $why = $code === false ? 'PHP may not read it' : (self::whyNotRun($code) ?: (($ended['in'] ?? '') === $mark ? (string) $ended['why'] : ''));
        $list = [];
        if ($why === '') {
            // Somebody has mended it. PHP may still have it in its memory as it was before.
            $ended === [] || !function_exists('opcache_invalidate') || @opcache_invalidate($file, true);
            self::$reading = [$file, $mark, $folders];
            function_exists('register_shutdown_function') && register_shutdown_function([self::class, 'pageEnds']);
            // What stands there before or after the list, such as an empty line, is not for the page.
            $buffers = ob_get_level();
            ob_start();
            try {
                $list = self::given($file);
                $why = is_array($list) ? '' : 'it gives back no list';
            } catch (\Throwable $error) {
                $why = $error->getMessage() . ' on line ' . $error->getLine();
            }
            self::$reading = null;
            while (ob_get_level() > $buffers) {
                ob_end_clean();
            }
            $ended === [] || $there->forget('ended');
        }
        if ($why !== '') {
            return [[], "it can't use your settings in $file (" . self::plainly($why, 160) . "). That file has to look like this: <?php return ['hunt' => 'on'];"];
        }
        [$own, $wrong] = [[], ''];
        foreach ($list as $said => $value) {
            $name = self::NAMES[str_replace(['cantic_', '_', '-', ' '], '', strtolower((string) $said))] ?? null;
            if ($name === null) {
                $wrong = "it does not know the setting '" . self::plainly((string) $said, 40) . "' in $file. These it knows: " . implode(', ', array_diff(array_unique(self::NAMES), ['site'])) . '.';
            } elseif (!array_key_exists($name, $own) || $said === $name) {
                // The name as the guide has it goes before any other.
                $own[$name] = $value;
            }
        }
        return [$own, $wrong];
    }

    /** What a file gives back. Whatever it calls something in it, that is nothing of ours. */
    private static function given()
    {
        return @include func_get_arg(0);
    }

    /**
     * The page is over, and PHP was still reading that file: so it ended there. Something that the file loads may say "exit", it may take for ever, and there are mistakes that PHP finds before it begins.
     * Nobody can catch any of that. So it is written down, and the file is left alone from then on: all of that costs the website this one page.
     */
    public static function pageEnds(): void
    {
        if (self::$reading === null) {
            return;
        }
        [$file, $mark, $folders] = self::$reading;
        $last = error_get_last() ?? ['type' => 0, 'message' => '', 'line' => 0];
        $isPhps = in_array($last['type'], [E_ERROR, E_CORE_ERROR, E_COMPILE_ERROR, E_RECOVERABLE_ERROR, E_USER_ERROR], true);
        $why = 'a page of your website ended in it' . ($isPhps ? ": $last[message] on line $last[line]" : '');
        // What PHP finds before it begins is there each time. Anything else may have been this once, also that a file it loads was not there.
        $isForGood = $last['type'] === E_COMPILE_ERROR && strpos($last['message'], 'Failed opening') === false;
        foreach ($folders as $folder) {
            $there = new Files($folder);
            if ($there->ready() && $there->isOurs()) {
                $there->put('ended', ['in' => $mark, 'why' => $why], ($isForGood ? 30 : 1) * self::DAY);
                break;
            }
        }
        Log::now("Cantic Maze: with your settings in $file " . self::plainly($why, 200) . '. Mend that and save the file once more, or delete it.');
    }

    /** @return array{0: Files|null, 1: array} what was written down when a page ended in such a file, and where: what stands for the file (in), and why. Nothing where none did. */
    private static function endedAPage(array $folders): array
    {
        foreach ($folders as $folder) {
            $there = new Files($folder);
            $kept = $there->get('ended');
            if (isset($kept['in'], $kept['why']) && $there->isOurs()) {
                return [$there, $kept];
            }
        }
        return [null, []];
    }

    /**
     * Why PHP must not be given a file: with some mistakes the page ends there, and nobody can catch that. One is a file that says "die" or "exit" for whoever opens it by itself, as the files of many a
     * system do. Another is something before "<?php", such as the mark that some editors put there, which nobody sees: then PHP takes no "declare" and no "namespace". And there is the comma that stays
     * behind where somebody has taken out what stood before it. Whatever else there may be costs one page (pageEnds).
     */
    private static function whyNotRun(string $code): string
    {
        $all = function_exists('token_get_all') ? token_get_all(self::withoutGuards($code)) : [];
        $isLate = is_array($all[0] ?? null) && $all[0][0] === T_INLINE_HTML;
        // What stands in a function is not run now. It is what the next "{" after that word opens, down to its "}".
        [$depth, $function, $isFunction, $before, $line, $isGivenBack] = [0, null, false, '', 1, []];
        foreach ($all as $token) {
            [$is, $text, $line] = is_array($token) ? $token : [$token, $token, $line];
            // Only in what is given back: where a list is taken apart, "[, $second] = ..." is right.
            if ($is === ',' && ($isGivenBack[$depth] ?? false) && in_array($before, [',', '[', '('], true)) {
                return "there is a comma too many on line $line";
            }
            if ($is === T_RETURN || $is === ';') {
                $isGivenBack[$depth] = $is === T_RETURN;
            }
            $before = in_array($is, [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true) ? $before : $is;
            $line += substr_count($text, "\n");
            if ($is === T_FUNCTION) {
                $isFunction = true;
            } elseif (in_array($is, ['{', T_CURLY_OPEN, T_DOLLAR_OPEN_CURLY_BRACES], true)) {
                $depth++;
                $function = $function ?? ($isFunction ? $depth : null);
                $isFunction = false;
            } elseif ($is === '}') {
                $function = $function === $depth ? null : $function;
                $depth--;
            } elseif ($is === T_EXIT && $function === null) {
                return "\"$text\" on line $line could end every page of your website";
            } elseif ($isLate && ($is === T_DECLARE || $is === T_NAMESPACE)) {
                return 'there is something before "<?php", maybe a mark that your editor puts there';
            }
        }
        return '';
    }

    /**
     * A file as it is without the guards in it that let this plugin pass, with every line where it was: "defined('CANTIC_MAZE') || exit;", or the same with "if" or "&&". Such a one ends the page for whoever
     * opens the file by itself, and for nobody else.
     */
    private static function withoutGuards(string $code): string
    {
        [$isDefined, $ends] = ['\\\\?defined\s*\(\s*([\'"])(\w+)\2\s*\)\s*', '\s*(?:exit|die)\b'];
        foreach (["~(!?)\s*$isDefined(?:\|\||or\b)$ends~i", "~()!\s*$isDefined(?:&&|and\b)$ends~i", "~\bif\s*\(\s*()!\s*$isDefined\)\s*(?:\{[^{}]*\}|[^;{}]*;)~i"] as $guard) {
            $code = preg_replace_callback($guard, static function (array $is): string {
                return $is[1] === '' && defined($is[3]) ? str_repeat("\n", substr_count($is[0], "\n")) : $is[0];
            }, $code) ?? $code;
        }
        return $code;
    }

    /** A yes, a no or another word, however somebody wrote it. */
    private static function word($said): string
    {
        return is_bool($said) ? ($said ? 'on' : 'off') : ($said === null || is_scalar($said) ? strtolower(trim((string) $said)) : gettype($said));
    }

    /** A list, also where it is one text. Each of them may stand in quotation marks. */
    private static function listed($said): array
    {
        $all = is_array($said) ? array_map('strval', array_filter($said, 'is_scalar')) : explode(',', is_scalar($said) ? (string) $said : '');
        return array_values(array_filter(array_map(static function (string $entry): string {
            return trim($entry, " \t\r\n\"'");
        }, $all)));
    }

    /** How many servers stand in front, and null where nobody said so in a way that can be read: that is not the same as none. */
    private static function inFront($said): ?int
    {
        $word = self::word($said);
        if (preg_match('/^\d{1,2}$/D', $word) === 1) {
            return (int) $word;
        }
        return in_array($word, self::NO, true) ? 0 : (in_array($word, ['on', 'true', 'yes'], true) ? 1 : null);
    }

    /** Something that somebody wrote, as it may stand in a log: on one line, in plain letters, and not for ever. */
    private static function plainly(string $text, int $most): string
    {
        return substr((string) preg_replace('/[^\x20-\x7e]/', '?', $text), 0, $most);
    }
}
