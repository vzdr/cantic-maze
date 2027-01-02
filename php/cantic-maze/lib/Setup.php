<?php
// Puts the one line that loads the plugin into a website in PHP, and takes it out again.
//
// A WordPress needs none of this: there the plugin is one like any other. Every other website loads standalone.php with one line, and that
// line has to stand where everything begins that the website does. Each system has its own place for that, and most have one that belongs to
// the website's owner: a new version of the system leaves it alone.
//
// Nothing is changed that cannot be put back to the letter: what is about to change is planned first, and whoever does it can write that down before
// it is done. A file is only written once PHP has read the new one and found nothing wrong with it, and at every moment there is either the old one
// or the new one. The line does nothing where the plugin's folder is gone. So whoever deletes that folder has taken the plugin out, whatever else
// they forget.
//
// Hosts switch off some of what PHP can do. Where that is so for something in here that only makes it better, it is done without.
//
// Of the others this file needs none but the one that knows where the plugin keeps what it has to remember.

namespace Cantic\Maze;

/** Why a website stays as it is, in words for its owner. */
final class Stuck extends \RuntimeException
{
}

final class Setup
{
    /** What stands behind the line, and behind one that brings its own PHP tags. By this they are known again. */
    private const SAYS = '/* Cantic Maze. To take it out, delete its folder: then this line does nothing. */';
    private const SAYS_IN_TAGS = '/* Cantic Maze. To take it out, delete its folder: then these three lines do nothing. */';
    /** What a file begins with that was not there before. One with nothing else in it goes when the line does. */
    private const MADE = "<?php\n// This file was made for the line above. Without that, it can go.\n";
    /** The line itself, with the way to the plugin's folder left out. */
    private const LINE = "@include __DIR__ . '%s/standalone.php'; ";
    /**
     * What the web server is told where it never asks PHP for an address that is not there. It does nothing any more once the plugin's folder is
     * gone, but not every web server knows <If>, and not every host allows it. The plain way is for those.
     */
    private const FOR_MISSING = "\n# Cantic Maze. It sees first what is asked for and is not there. To take it out, delete its folder: then this does nothing.\n<If \"-f '%{DOCUMENT_ROOT}FOLDER/missing.php'\">\nErrorDocument 404 FOLDER/missing.php\n</If>\n";
    private const FOR_MISSING_PLAIN = "\n# Cantic Maze. It sees first what is asked for and is not there. To take it out, delete this line and the next.\nErrorDocument 404 FOLDER/missing.php\n";
    /**
     * Either of them, whichever folder it leads to, and whoever put it there. A condition goes as a whole or not at all: half of one that stays behind is an
     * error on every page of the website. The one around the plain lines is the owner's.
     */
    private const ANY_FOR_MISSING = '~(\A|\r?\n)[ \t]*# Cantic Maze\. [^\n]*\n(?:[ \t]*<If [^\n]*\n[ \t]*ErrorDocument 404 \S+/missing\.php[ \t]*\r?\n[ \t]*</If>|[ \t]*ErrorDocument 404 \S+/missing\.php)[ \t]*(?:\r?\n|\z)~';
    /** A line that loads the plugin, as somebody may have put it in by hand: with it PHP stops once the folder is gone. */
    private const BY_HAND = '@?(?:require|include)(?:_once)?\s*\(?\s*__DIR__\s*\.\s*([\'"])/(?:[\w.-]+/)*cantic-maze(?:-[0-9a-f]{12})?/standalone\.php\1\s*\)?\s*;';
    /** Files that are encoded, or have something behind their code, know how long they are. One more line would break them. */
    private const SEALED = '~ionCube|sg_load|SourceGuardian|Zend Guard|__HALT_COMPILER~i';

    /** @var string The website's folder, the one with its index.php, and the plugin's. */
    private $website;
    private $folder;

    public function __construct(string $website, string $folder)
    {
        $this->website = self::real($website);
        // The folder itself may be about to be made, or to take the place of a link.
        $this->folder = self::real(dirname($folder)) . '/' . basename($folder);
    }

    /** Puts the line in everywhere it belongs. @return array{system: string, files: string[]} what the website is made with, and where the line is now */
    public function put(): array
    {
        ['system' => $system, 'files' => $files, 'changes' => $changes] = $this->plan();
        $this->change($changes);
        return ['system' => $system, 'files' => $files];
    }

    /**
     * The plugin's folder that a website has already, seen from the website's own, or the whole way to it where it lies outside of that. Null where
     * there is none.
     */
    public static function there(string $website): ?string
    {
        $setup = new self($website, "$website/cantic-maze");
        // The one that the website loads, wherever somebody put it.
        foreach (array_unique(array_merge($setup->places()[1], ['index.php'])) as $place) {
            if (preg_match('~__DIR__\s*\.\s*([\'"])(/[^\'"\r\n]*)/standalone\.php\1~', (string) @file_get_contents("$setup->website/$place"), $is) === 1) {
                $folder = self::straight("$setup->website/" . dirname($place) . $is[2]);
                if (@is_file("$folder/lib/Maze.php")) {
                    return strpos($folder, "$setup->website/") === 0 ? substr($folder, strlen($setup->website) + 1) : $folder;
                }
            }
        }
        // Or one that it does not load any more: a new version of the website may have come without the line. One that was not put here by hand goes first.
        foreach (['~^cantic-maze-[0-9a-f]{12}$~D', '~^cantic-maze$~D'] as $called) {
            foreach (preg_grep($called, self::names($setup->website)) as $name) {
                if (@is_file("$setup->website/$name/lib/Maze.php")) {
                    return $name;
                }
            }
        }
        return null;
    }

    /**
     * What it takes for the website to load the plugin. Nothing is done yet.
     *
     * @return array{system: string, files: string[], changes: array<int, array{0: string, 1: ?string, 2: string}>} what the website is made with, where the line
     *     belongs, and each file that has to change for it: its name, what is in it, or null where it is not there, and what is to be in it. All names are
     *     seen from the website's folder.
     */
    public function plan(): array
    {
        [$system, $places] = $this->places();
        $changes = [];
        // A line from before may stand in the first page, also where the website has a better place for it.
        foreach (array_unique(array_merge($places, ['index.php'])) as $place) {
            $now = $this->now($place);
            $own = $now === null ? null : self::withoutByHand(self::withoutLine($now));
            $then = in_array($place, $places, true) ? $this->withLine($place, $own ?? self::MADE) : $own;
            if ($then !== $now) {
                $changes[] = [$place, $now, $then];
            }
        }
        return ['system' => $system, 'files' => $places, 'changes' => $changes];
    }

    /** Whether the web server may go by a .htaccess. Some do not, and say who they are. One that says nothing we know can be tried out. */
    public static function hasHtaccess(): bool
    {
        return preg_match('~nginx|caddy|frankenphp|microsoft-iis|lighttpd|development server|^unit~i', (string) ($_SERVER['SERVER_SOFTWARE'] ?? '')) !== 1;
    }

    /** What the web server is told there, where the page for what is not there lies in a folder. $at is its address. */
    public static function linesForMissing(string $at, bool $isPlain): string
    {
        return str_replace('FOLDER', $at, $isPlain ? self::FOR_MISSING_PLAIN : self::FOR_MISSING);
    }

    /**
     * What it takes for the web server to hand to the plugin whatever is asked for and is not there. Many a website never hears of such addresses: its
     * web server says no by itself. What it has said so far is written down in the plugin's folder, so that missing.php goes on saying it.
     *
     * @param array{text: string, type: string}|null $page the page that came so far, with "{address}" for what was asked for
     * @return array{file: string, changes: array<int, array{0: string, 1: ?string, 2: string}>} the file that does it, and what has to change, as in plan()
     */
    public function planForMissing(?array $page = null, bool $isPlain = false): array
    {
        $now = $this->now('.htaccess');
        $rest = self::withoutMissing((string) $now);
        $said = self::saidOfMissing($rest);
        $own = self::pageOf($said);
        if ($own !== null && is_file(dirname("$this->website/$own") . '/standalone.php')) {
            // That is the plugin's own already, put in by hand.
            [$said, $own] = [null, null];
        }
        $code = $own === null ? null : $this->now($own);
        if ($code !== null) {
            // The website has a page of its own for that, in PHP. So it only takes the line in there.
            $all = [[$own, $code, $this->withLine($own, self::withoutByHand(self::withoutLine($code)))], ['.htaccess', $now, $rest]];
        } else {
            $this->keepNotFound($said, $page);
            $all = [['.htaccess', $now, $rest . self::linesForMissing('/' . $this->seen(), $isPlain)]];
        }
        return ['file' => $all[0][0], 'changes' => array_values(array_filter($all, static function (array $change): bool {
            return $change[1] !== $change[2];
        }))];
    }

    /**
     * Keeps what the website says where there is nothing, for missing.php to go on saying it: what its web server is told to say, and the page that came.
     *
     * @param array{text: string, type: string}|null $page
     */
    public function keepNotFound(?string $said, ?array $page): void
    {
        self::write("$this->folder/not-found.php", "<?php\n// What this website says where there is nothing: what its .htaccess names for that, and the page that came.\nreturn " . var_export(['said' => $said, 'page' => $page], true) . ";\n", 'not-found.php');
    }

    /** Does what was planned. If one of the files cannot be written, those before it are put back. */
    public function change(array $changes): void
    {
        $done = [];
        try {
            foreach ($changes as [$place, $before, $after]) {
                self::write("$this->website/$place", $after, $place);
                $done[] = [$place, $before, $after];
            }
        } catch (Stuck $stuck) {
            $this->undo($done);
            throw $stuck;
        }
    }

    /**
     * Puts every file back as it was, the last change first. Where somebody has changed one since, only what was added goes out of it.
     *
     * @return string[] the files that could not be put back
     */
    public function undo(array $changes): array
    {
        $stay = [];
        foreach (array_reverse($changes) as [$place, $before, $after]) {
            foreach ([$before, $after] as $text) {
                // PHP may have been ended by force just before the new one took its place.
                $text === null || @unlink(self::beside("$this->website/$place", $text));
            }
            try {
                $now = $this->now($place);
                if ($now === null || $now === $before) {
                    continue;
                }
                $then = $before;
                if ($now !== $after) {
                    $then = self::withoutMissing(self::withoutLine($now));
                    $then = $before === null && in_array($then, ['', self::MADE], true) ? null : $then;
                }
                if ($then === null) {
                    @unlink("$this->website/$place");
                    self::forget("$this->website/$place");
                } elseif ($then !== $now) {
                    self::write("$this->website/$place", $then, $place);
                }
            } catch (Stuck $stuck) {
                $stay[] = $place;
            }
        }
        return array_values(array_unique($stay));
    }

    /** Files of the website that load another copy of the plugin, or may do so. @param string[] $places where this one is loaded @return string[] */
    public function others(array $places): array
    {
        return array_values(array_filter(array_unique(array_merge($places, ['index.php', '.user.ini', 'php.ini', '.htaccess'])), function (string $place): bool {
            preg_match_all('~([\w.-]+)[/\\\\]standalone\.php\b~', self::withoutLine((string) @file_get_contents("$this->website/$place")), $all);
            return array_diff($all[1], [basename($this->folder)]) !== [];
        }));
    }

    /** Deletes what the plugin had to remember, for when it goes. $folder is where it was, and $key the website's. */
    public static function forgetAll(string $folder, string $key): void
    {
        // The website may have loaded an older copy of the plugin already, which knows less.
        if (!class_exists(Files::class, false)) {
            require_once __DIR__ . '/Store.php';
        }
        $at = self::real(dirname($folder)) . '/' . basename($folder);
        // What is wrong with the settings is written down without the key, which stands in them (Settings.php).
        foreach (method_exists(Files::class, 'outsideWordPress') ? array_unique(array_merge(Files::outsideWordPress($at, $key), Files::outsideWordPress($at, ''))) : [] as $kept) {
            $there = new Files($kept);
            if (@is_dir($kept) && $there->isOurs()) {
                $there->clear();
            }
        }
    }

    /** What the website is made with. */
    public function system(): string
    {
        return $this->places()[0];
    }

    /**
     * What the website is made with, and the files that everything goes through there, seen from its folder.
     *
     * @return array{0: string, 1: string[]}
     */
    private function places(): array
    {
        $has = function (string ...$names): bool {
            foreach ($names as $name) {
                if (!file_exists("$this->website/$name")) {
                    return false;
                }
            }
            return true;
        };
        if ($has('wp-load.php') || $has('wp-config.php')) {
            throw new Stuck('This is a WordPress. It takes Cantic Maze like any other plugin: your private page has the file for it.');
        }
        if ($has('config/config.inc.php') && strpos((string) @file_get_contents("$this->website/config/config.inc.php"), 'defines_custom.inc.php') !== false) {
            // For the owner's own settings, and the first thing of all that a shop loads. That it does so is what tells a PrestaShop here: little else is the same from 1.6 to 9.
            return ['PrestaShop', ['config/defines_custom.inc.php']];
        }
        if ($has('includes/framework.php', 'administrator/index.php')) {
            // The same, in each of the three parts of it.
            return ['Joomla', array_merge(['defines.php', 'administrator/defines.php'], $has('api/index.php') ? ['api/defines.php'] : [])];
        }
        if ($has('config.php', 'catalog/controller', 'system')) {
            // The shop has one, and its back office another, in a folder that its owner may have given another name. In a folder below there may be another
            // shop as well, with its own. The back office of this one names what visitors see, or says as this one does where that is.
            $its = function (string $file, string $name): ?string {
                return preg_match('~define\(\s*[\'"]' . $name . '[\'"]\s*,\s*([^\n]+?)\s*\)\s*;~', (string) @file_get_contents("$this->website/$file"), $is) === 1 ? $is[1] : null;
            };
            $says = function (string $file, string $word): bool {
                return strpos((string) @file_get_contents("$this->website/$file"), $word) !== false;
            };
            $shop = $its('config.php', 'DIR_APPLICATION');
            $all = ['config.php'];
            foreach (self::names($this->website) as $name) {
                $file = "$name/config.php";
                if (@is_file("$this->website/$file") && ($says($file, 'HTTP_CATALOG') || ($shop !== null && $its($file, 'DIR_CATALOG') === $shop))) {
                    $all[] = $file;
                }
            }
            $all = array_filter($all, static function (string $file) use ($says): bool {
                return $says($file, 'DIR_APPLICATION');
            });
            if ($all !== []) {
                return ['OpenCart', array_values($all)];
            }
        }
        if ($has('config.php', 'lib/moodlelib.php')) {
            return ['Moodle', ['config.php']];
        }
        if ($has('../config.php', 'lib/moodlelib.php')) {
            return ['Moodle', ['../config.php']];
        }
        if ($has('config.php', 'common.php', 'viewtopic.php')) {
            return ['phpBB', ['config.php']];
        }
        if ($has('LocalSettings.php', 'load.php')) {
            return ['MediaWiki', ['LocalSettings.php']];
        }
        if ($has('includes/bootstrap.inc', 'sites/default/settings.php')) {
            return ['Drupal 7', ['sites/default/settings.php']];
        }
        if (!$has('index.php')) {
            throw new Stuck('There is no index.php in this folder. Put the file into the one that has it: at most hosts it is called public_html, www or htdocs.');
        }
        return [$has('core/lib/Drupal.php') ? 'Drupal' : 'PHP', ['index.php']];
    }

    /** What a web server that reads .htaccess is told there to say where there is nothing, if it is told so. The last of them counts. */
    private static function saidOfMissing(string $text): ?string
    {
        if (preg_match_all('~^[ \t]*ErrorDocument[ \t]+404[ \t]+(.+?)[ \t]*$~im', str_replace("\r", '', $text), $all) < 1) {
            return null;
        }
        $said = (string) end($all[1]);
        return strcasecmp($said, 'default') === 0 ? null : $said;
    }

    /** The website's own page in PHP that says it, where that is what it is told. */
    private static function pageOf(?string $said): ?string
    {
        return preg_match('~^/([^?]+\.php)(?:\?|$)~iD', (string) $said, $is) === 1 && strpos($is[1], '..') === false ? $is[1] : null;
    }

    /** A file's code with the line in it, right where it begins. Only what has to stand before everything else stays before it. */
    private function withLine(string $place, string $code): string
    {
        if (preg_match(self::SEALED, $code) === 1) {
            throw new Stuck("$place is encoded, or has something behind its code, so nothing can be added to it. Nothing was changed.");
        }
        if (!function_exists('token_get_all')) {
            throw new Stuck('PHP lacks its extension "tokenizer" here, which is needed to add a line safely. Ask your host to switch it on. Nothing was changed.');
        }
        if (!self::isReadable($code)) {
            throw new Stuck("PHP cannot read $place as it is, so nothing was changed.");
        }
        $line = sprintf(self::LINE, $this->from(dirname("$this->website/$place")));
        $at = self::beginning($code);
        if ($at === null) {
            $new = "<?php\n$line" . self::SAYS_IN_TAGS . "\n?>\n$code";
        } else {
            $before = substr($code, 0, $at);
            $rest = substr($code, $at);
            $ends = strpos($code, "\r\n") !== false ? "\r\n" : "\n";
            if (preg_match('~^\r?\n~', $rest, $next) === 1) {
                [$before, $rest] = [$before . $next[0], substr($rest, strlen($next[0]))];
            }
            // Where something follows in the same line, it goes on behind this one.
            $new = $before . $line . self::SAYS . (preg_match('~\n$~D', $before) === 1 ? $ends : ' ') . $rest;
        }
        if (!self::isReadable($new) || self::withoutLine($new) !== $code) {
            throw new Stuck("The line could not be added to $place in a way that is sure to work. Nothing was changed.");
        }
        return $new;
    }

    /** Where in a file's code something can be added before everything else: behind the first tag, and behind declare and namespace. Null where a page begins without PHP. */
    private static function beginning(string $code): ?int
    {
        $parts = token_get_all($code);
        if (!is_array($parts[0] ?? null) || $parts[0][0] !== T_OPEN_TAG) {
            return null;
        }
        $reached = $at = strlen($parts[0][1]);
        $within = null;
        foreach (array_slice($parts, 1) as $part) {
            [$is, $text] = is_array($part) ? $part : [null, $part];
            $reached += strlen($text);
            if ($within === null) {
                if (in_array($is, [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true)) {
                    continue;
                }
                if ($is !== T_DECLARE && $is !== T_NAMESPACE) {
                    break;
                }
                $within = $is;
            } elseif ($text === ';' || $text === '{') {
                if ($within === T_DECLARE && $text === '{') {
                    break; // What it says goes for what is in the brackets, and for nothing else.
                }
                $at = $reached;
                if ($within === T_NAMESPACE) {
                    break;
                }
                $within = null;
            }
        }
        return $at;
    }

    /** Whether PHP can read some code. It is not run. */
    private static function isReadable(string $code): bool
    {
        try {
            token_get_all($code, TOKEN_PARSE);
            return true;
        } catch (\ParseError $error) {
            return false;
        }
    }

    /** Code without the line, whichever folder it leads to. */
    private static function withoutLine(string $code): string
    {
        $line = str_replace('%s', "[^'\\r\\n]*", preg_quote(self::LINE, '~'));
        return (string) preg_replace('~<\?php\n' . $line . preg_quote(self::SAYS_IN_TAGS, '~') . '\n\?>\n|' . $line . preg_quote(self::SAYS, '~') . '(?:\r\n|\n| )~', '', $code);
    }

    /**
     * Code without a line that somebody put in by hand. It is only taken out where it stands in front of all the rest, as it was meant to: further down
     * it may be what somebody's condition is about.
     */
    private static function withoutByHand(string $code): string
    {
        $from = self::beginning($code);
        if ($from !== null && preg_match('~^[ \t]*' . self::BY_HAND . '[ \t]*(?:\r?\n|\z)~m', $code, $is, PREG_OFFSET_CAPTURE, $from) === 1) {
            [$line, $at] = $is[0];
            foreach (array_slice(token_get_all('<?php ' . substr($code, $from, $at - $from)), 1) as $part) {
                if (!is_array($part) || !in_array($part[0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true)) {
                    return $code;
                }
            }
            return substr($code, 0, $at) . substr($code, $at + strlen($line));
        }
        // Or it brings its own tags, in front of a page.
        return (string) preg_replace('~\A<\?php\s+' . self::BY_HAND . '\s*\?>[ \t]*(?:\r?\n|\z)~', '', $code);
    }

    private static function withoutMissing(string $text): string
    {
        return (string) preg_replace_callback(self::ANY_FOR_MISSING, static function (array $is) use ($text): string {
            [$found, $at] = $is[0];
            // What stands behind it goes on in a line of its own, with the line ends that the file has.
            return $at > 0 && $text[$at - 1] !== "\n" && $at + strlen($found) < strlen($text) ? $is[1][0] : '';
        }, $text, -1, $count, PREG_OFFSET_CAPTURE);
    }

    /** The plugin's folder, seen from the website's. */
    private function seen(): string
    {
        return strpos($this->folder, "$this->website/") === 0 ? substr($this->folder, strlen($this->website) + 1) : basename($this->folder);
    }

    /** The way from a folder to the plugin's, as it follows __DIR__. */
    private function from(string $folder): string
    {
        $here = explode('/', self::real($folder));
        $there = explode('/', $this->folder);
        while ($here !== [] && $there !== [] && $here[0] === $there[0]) {
            array_shift($here);
            array_shift($there);
        }
        return str_repeat('/..', count($here)) . '/' . implode('/', $there);
    }

    private static function real(string $folder): string
    {
        $real = realpath($folder);
        return rtrim(str_replace('\\', '/', $real === false ? $folder : $real), '/');
    }

    /** A way to a folder without the detours in it. What is a link stays one. */
    private static function straight(string $way): string
    {
        $parts = [];
        foreach (explode('/', $way) as $at => $part) {
            if ($part === '..') {
                array_pop($parts);
            } elseif ($at === 0 || ($part !== '' && $part !== '.')) {
                $parts[] = $part;
            }
        }
        return implode('/', $parts);
    }

    /** What is in a folder, in the order of the alphabet. @return string[] */
    private static function names(string $folder): array
    {
        $names = [];
        try {
            foreach (new \DirectoryIterator($folder) as $entry) {
                if (!$entry->isDot()) {
                    $names[] = $entry->getFilename();
                }
            }
        } catch (\Throwable $error) {
            // Nobody may look into it.
        }
        sort($names, SORT_STRING);
        return $names;
    }

    /** One of the website's files as it is now. Null where there is none. */
    private function now(string $place): ?string
    {
        $file = "$this->website/$place";
        if (!is_file($file)) {
            return null;
        }
        $text = @file_get_contents($file);
        if ($text === false) {
            throw new Stuck("PHP may not read $place here. Nothing was changed.");
        }
        return $text;
    }

    /** Writes a file. $place is what its owner knows it by. */
    private static function write(string $file, string $text, string $place): void
    {
        clearstatcache(true, $file);
        $isThere = is_file($file);
        if (is_link($file)) {
            throw new Stuck("$place leads to a file somewhere else, which other websites may use as well. Nothing was changed.");
        }
        $isOurs = !$isThere || (function_exists('posix_geteuid') && @fileowner($file) === posix_geteuid());
        if (!($isOurs && self::replace($file, $text, $isThere)) && !self::overwrite($file, $text, $isOurs)) {
            throw new Stuck("PHP may not write $place here, and that is where the plugin is loaded. Let it write that file (most hosts have \"Permissions\" for that in their file manager), then try again. Nothing was changed.");
        }
        self::forget($file);
        if (@file_get_contents($file) !== $text) {
            throw new Stuck("$place could not be written as it should be.");
        }
    }

    /**
     * Puts a new file in the place of the old one, in one go. It has the same owner then, so that is only done where the old one is ours. Whoever could
     * read the old one can read the new one, and nobody else.
     */
    private static function replace(string $file, string $text, bool $isThere): bool
    {
        if (!@is_writable(dirname($file))) {
            return false;
        }
        // It is empty until it is shut to all others.
        $new = self::beside($file, $text);
        $isLike = @file_put_contents($new, '') === 0;
        [$mode, $group] = $isThere ? [(int) @fileperms($file) & 0777, @filegroup($file)] : [0644, @filegroup($new)];
        if ($isLike && @filegroup($new) !== $group) {
            $isLike = function_exists('chgrp') && @chgrp($new, $group);
        }
        if ($isLike && ((int) @fileperms($new) & 0777) !== $mode) {
            $isLike = function_exists('chmod') && @chmod($new, $mode | 0600);
        }
        if ($isLike && @file_put_contents($new, $text) === strlen($text) && ($mode === ($mode | 0600) || @chmod($new, $mode)) && @rename($new, $file)) {
            return true;
        }
        @unlink($new);
        return false;
    }

    /**
     * Where a new file lies until it takes the old one's place. Nobody can guess the name who does not know what is in it, and it ends in .php: whoever asks
     * the website for it in that moment does not get to read it.
     */
    private static function beside(string $file, string $text): string
    {
        return dirname($file) . '/' . substr(hash('sha256', $text), 0, 24) . '.php';
    }

    /** Writes into the file that is there. It is never empty meanwhile, and if there is no room for all of it, it is as it was. */
    private static function overwrite(string $file, string $text, bool $isOurs): bool
    {
        $mode = (int) @fileperms($file) & 0777;
        $isShut = !@is_writable($file);
        if ($isShut && !($isOurs && function_exists('chmod') && @chmod($file, $mode | 0200))) {
            return false;
        }
        $open = @fopen($file, 'c+b');
        $isDone = false;
        if ($open !== false) {
            // Not every place where files are kept knows how to do that.
            function_exists('flock') && @flock($open, LOCK_EX);
            $before = (string) stream_get_contents($open);
            $isDone = self::fill($open, $text);
            if (!$isDone) {
                self::fill($open, $before);
            }
            fclose($open);
        }
        if ($isShut) {
            @chmod($file, $mode);
        }
        return $isDone;
    }

    /** Puts a text into an open file, in the place of all that is in it. */
    private static function fill($open, string $text): bool
    {
        return rewind($open) && @fwrite($open, $text) === strlen($text) && fflush($open) && ftruncate($open, strlen($text));
    }

    /** PHP keeps what it has read of a file, on some hosts until it is started again. */
    private static function forget(string $file): void
    {
        clearstatcache(true, $file);
        if (function_exists('opcache_invalidate')) {
            @opcache_invalidate($file, true);
        }
    }
}
