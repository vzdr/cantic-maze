<?php
// On ARM some versions of PCRE read on behind the end of a text, and PHP breaks off where it has no memory there (Patterns.php). So every
// pattern of the plugin's is given a text that ends exactly where PHP's memory does. If one of them reads on, nothing here says so:
// the whole test breaks off with it.

namespace Cantic\Decoy;

(static function () use ($root): void {
    $patterns = [];
    $rules = Rules::tried((string) file_get_contents("$root/rules.json"));
    foreach (['signs', 'known', 'sent', 'addresses', 'visitors', 'leaks'] as $part) {
        $of = $rules->$part;
        array_walk_recursive($of, static function ($value) use (&$patterns): void {
            is_string($value) && strncmp($value, '~', 1) === 0 && $patterns[$value] = true;
        });
    }
    foreach (glob("$root/lib/*.php") as $file) {
        foreach (token_get_all((string) file_get_contents($file)) as $token) {
            if (is_array($token) && $token[0] === T_CONSTANT_ENCAPSED_STRING && $token[1][0] === "'") {
                $value = str_replace(["\\'", '\\\\'], ["'", '\\'], substr($token[1], 1, -1));
                preg_match('{^([/~]).{3,}\1[a-zA-Z]*$}Ds', $value) === 1 && @preg_match($value, '') !== false && $patterns[$value] = true;
            }
        }
    }
    check('the patterns of the plugin were found, in its rules and in its files', count($patterns) > 400, true);
    if (!is_readable('/proc/self/maps')) {
        return;
    }
    // A text of more than two million letters has memory of its own, in steps of 4096. PHP puts 24 bytes before it, and one behind it.
    [$long, $texts, $edge] = [str_repeat('e', 3 * 1024 * 1024), [], null];
    for ($size = 2 * 1024 * 1024 + 4096; $size < 2 * 1024 * 1024 + 40 * 4096; $size += 4096) {
        $texts[$size] = substr($long, 0, $size - 25);
    }
    preg_match_all('/^([0-9a-f]+)-([0-9a-f]+)/m', (string) file_get_contents('/proc/self/maps'), $lies, PREG_SET_ORDER);
    foreach ($lies as $at => [, $from, $to]) {
        $size = hexdec($to) - hexdec($from);
        // With so much room behind it that nothing else is put there meanwhile.
        if (isset($texts[$size], $lies[$at + 1]) && hexdec($lies[$at + 1][1]) - hexdec($to) > 1024 * 1024) {
            $edge = $size;
        }
    }
    check('and there is a text with nothing behind it', $edge !== null, true);
    foreach ($edge === null ? [] : array_keys($patterns) as $pattern) {
        for ($left = 40; $left >= 0; $left--) {
            @preg_match($pattern, $texts[$edge], $found, 0, $edge - 25 - $left);
        }
    }
    check('none of them reads on behind it', true, true);
})();
