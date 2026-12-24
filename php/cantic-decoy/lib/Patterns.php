<?php
// On ARM the machine code that PCRE makes of patterns reads on behind the end of a text, from its version 10.34 until that was put right
// in 10.42. PHP 7.4 has one of those. Where there is no memory behind the text PHP breaks off, and the page with it. So the plugin's own
// patterns go without machine code there, and the website's are left as they were. PHP looks for a function in the place where it is
// asked for first: here these stand in that place, and ask PHP in their turn. Rules.php loads this file, on such a machine alone.

namespace Cantic\Decoy;

if (!\function_exists(__NAMESPACE__ . '\preg_match')) {
    /**
     * The same pattern, or each of several, with a word at its beginning that leaves it without machine code.
     *
     * @param string|string[] $pattern
     * @return string|string[]
     */
    function interpreted($pattern)
    {
        static $made = [];
        if (\is_array($pattern)) {
            return \array_map(__FUNCTION__, $pattern);
        }
        if (!isset($made[$pattern])) {
            // A few are made with the website's name in them, and one process may answer for many websites.
            $made = \count($made) < 2000 ? $made : [];
            $made[$pattern] = $pattern[0] . '(*NO_JIT)' . \substr($pattern, 1);
        }
        return $made[$pattern];
    }

    function preg_match(string $pattern, string $text, &$found = null, int $flags = 0, int $from = 0)
    {
        return \preg_match(interpreted($pattern), $text, $found, $flags, $from);
    }

    function preg_match_all(string $pattern, string $text, &$found = null, int $flags = PREG_PATTERN_ORDER, int $from = 0)
    {
        return \preg_match_all(interpreted($pattern), $text, $found, $flags, $from);
    }

    function preg_replace($pattern, $with, $text, int $most = -1, &$count = null)
    {
        return \preg_replace(interpreted($pattern), $with, $text, $most, $count);
    }

    function preg_replace_callback($pattern, callable $with, $text, int $most = -1, &$count = null)
    {
        return \preg_replace_callback(interpreted($pattern), $with, $text, $most, $count);
    }

    function preg_split(string $pattern, string $text, int $most = -1, int $flags = 0)
    {
        return \preg_split(interpreted($pattern), $text, $most, $flags);
    }

    function preg_grep(string $pattern, array $texts, int $flags = 0)
    {
        return \preg_grep(interpreted($pattern), $texts, $flags);
    }
}
