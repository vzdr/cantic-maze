<?php
// What has to be remembered from one request to the next.
//
// PHP forgets everything when a request is over. What the plugin has to know again, who is held
// and what the website turned away lately, is kept in small files in a folder of its own, one
// for each thing. Looking whether there is one costs a few millionths of a second and no
// question to a database, so an ordinary visitor's request costs next to nothing. Nothing is
// written for one at all until the website first turns it away.

// phpcs:disable WordPress.WP.AlternativeFunctions -- WordPress's own file functions are not there yet when this runs, and know no lock, which counting needs

namespace Cantic\Maze;

interface Store
{
    /** What is kept under a name, or null when there is nothing, or nothing any more. */
    public function get(string $name): ?array;

    /** Keeps something for so many seconds, and says whether it could. */
    public function put(string $name, array $value, int $seconds): bool;

    /** Changes what is kept under a name, with nobody in between. change is given it, or an empty list, and gives what is to be kept. */
    public function change(string $name, callable $change, int $seconds): array;

    public function forget(string $name): void;

    /** Takes out everything of one kind, by how the names begin. */
    public function drop(string $kind): void;
}

final class Files implements Store
{
    /** The first line of every file: asked for from outside, one says nothing. */
    private const NOTHING = "<?php exit; ?>\n";
    /** The most files there are, whoever makes them. */
    private const MOST = 6000;
    /** So many of them are gone through beside an ordinary request: somebody may be waiting for it. */
    private const AT_ONCE = 300;
    /** How long somebody's turn is waited for, in thousandths of a second. On some network storage it never comes. */
    private const LONGEST_WAIT = 500;

    /** @var string */
    private $folder;
    /** @var callable(): int */
    private $now;
    /** @var array<string, array|null> What was read during this request. */
    private $read = [];

    public function __construct(string $folder, ?callable $now = null)
    {
        $this->folder = rtrim($folder, '/');
        $this->now = $now ?? 'time';
    }

    /**
     * Where a WordPress keeps what this plugin has to remember: beside the pictures. It is not asked
     * of wp_upload_dir(), which remembers its first answer for everybody: other plugins, and the theme, may
     * not have had their say about it yet.
     */
    public static function inWordPress(string $name): string
    {
        return rtrim((string) (defined('CANTIC_MAZE_FOLDER') ? CANTIC_MAZE_FOLDER : (_wp_upload_dir()['basedir'] ?? '')), '/') . '/' . $name;
    }

    /**
     * Where every other website may keep it, the best first: the system's folder for such things, the one that PHP has for what is uploaded, where a host shuts the first, and the
     * plugin's own. Where there is one of ours already it goes before those that would have to be made: an older version, or the same one on another day, kept there what it knows. One copy of the
     * plugin may stand in front of several websites, with a key each: what one of them chose is nothing to the others. Some hosts put each deployment into a folder of its own,
     * releases/20270101120000. That is the same website as before, and whoever was locked out then still is.
     *
     * @return string[]
     */
    public static function outsideWordPress(string $plugin, string $key): array
    {
        $lies = (string) preg_replace('~(/releases)/\d[\w.-]*(?=/)~', '$1', $plugin);
        $name = 'cantic-maze-' . substr(hash('sha256', $lies . (preg_match('/^c[ds]_/', $key) === 1 ? "\n$key" : '')), 0, 24);
        // Some hosts take that function away.
        $all = array_map(static function (string $folder) use ($name): string {
            return "$folder/$name";
        }, array_unique(array_filter([function_exists('sys_get_temp_dir') ? sys_get_temp_dir() : '/tmp', (string) ini_get('upload_tmp_dir'), $plugin])));
        $there = array_filter($all, static function (string $folder): bool {
            return @is_dir($folder);
        });
        return array_values(array_merge($there, array_diff($all, $there)));
    }

    /** Makes the folder, for this website alone. It returns whether something can be kept there. A host may forbid even looking: then it says so in no other way. */
    public function ready(): bool
    {
        if (!@is_dir($this->folder)) {
            $in = dirname($this->folder);
            if (PHP_SAPI === 'cli' && function_exists('posix_geteuid') && @is_dir($in) && ((int) @fileperms($in) & 0002) === 0 && !in_array(posix_geteuid(), [0, @fileowner($in)], true)) {
                // Made by somebody else than the web server runs as, it would be shut to the web server.
                return false;
            }
            // What it lies in is not ours, and not only for us to read: in WordPress it is where the pictures are.
            foreach ([[$in, 0755, true], [$this->folder, 0700, false]] as [$folder, $mode, $parents]) {
                if (!@is_dir($folder) && @mkdir($folder, $mode, $parents)) {
                    self::hand($folder);
                }
            }
            foreach (['index.php' => self::NOTHING, '.htaccess' => "Require all denied\nDeny from all\n"] as $name => $text) {
                @file_put_contents("$this->folder/$name", $text);
                self::hand("$this->folder/$name");
            }
        }
        return @is_dir($this->folder) && @is_writable($this->folder);
    }

    /**
     * Whether the folder is nobody else's. In a place that many websites share, a neighbour may have made
     * one of this name first. One that is open to nobody but its owner, and that this website can write to, is its own.
     */
    public function isOurs(): bool
    {
        return DIRECTORY_SEPARATOR === '\\' || (!@is_link($this->folder) && ((int) @fileperms($this->folder) & 0077) === 0 && @is_writable($this->folder));
    }

    private function file(string $name): string
    {
        return $this->folder . '/' . preg_replace('/[^a-z0-9_-]/', '', $name) . '.php';
    }

    /** What is in a file, as long as it stands. */
    private function told(string $written): ?array
    {
        $kept = json_decode(substr($written, strlen(self::NOTHING)), true);
        return is_array($kept) && isset($kept['until'], $kept['is']) && is_array($kept['is']) && $kept['until'] > ($this->now)() ? $kept['is'] : null;
    }

    /** Whoever runs this as root, from a command line say, must not leave what the web server cannot get at: it goes to whoever has the folder it lies in. */
    private static function hand(string $path): void
    {
        if (function_exists('posix_geteuid') && posix_geteuid() === 0) {
            @chown($path, (int) @fileowner(dirname($path)));
            @chgrp($path, (int) @filegroup(dirname($path)));
        }
    }

    private function wording(array $value, int $seconds): string
    {
        return self::NOTHING . json_encode(['until' => ($this->now)() + $seconds, 'is' => $value], JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    }

    public function get(string $name): ?array
    {
        if (!array_key_exists($name, $this->read)) {
            $file = $this->file($name);
            $this->read[$name] = is_file($file) ? $this->told((string) @file_get_contents($file)) : null;
        }
        return $this->read[$name];
    }

    public function put(string $name, array $value, int $seconds): bool
    {
        $this->read[$name] = $value;
        // A new file takes the old one's place in one step: nobody ever reads half of one.
        $file = $this->file($name);
        $new = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
        $isKept = @file_put_contents($new, $this->wording($value, $seconds)) !== false;
        if ($isKept) {
            function_exists('chmod') && @chmod($new, 0600);
            self::hand($new);
            $isKept = @rename($new, $file);
        }
        $isKept || @unlink($new);
        if (random_int(1, 200) === 1) {
            $this->tidy(self::AT_ONCE);
        }
        return $isKept;
    }

    /** Waits until nobody else has a file open to change it, and says whether it came to that. Where files cannot be locked at all, nobody is waited for. */
    private static function turn($open): bool
    {
        $taken = false;
        for ($waited = 0; !@flock($open, LOCK_EX | LOCK_NB, $taken) && $taken; $waited += 2) {
            if ($waited >= self::LONGEST_WAIT) {
                return false;
            }
            usleep(2000);
        }
        return true;
    }

    public function change(string $name, callable $change, int $seconds): array
    {
        $file = $this->file($name);
        $open = @fopen($file, 'c+b');
        if ($open === false) {
            return $this->read[$name] = $change($this->get($name) ?? []);
        }
        try {
            $turn = self::turn($open);
            $value = $change($this->told((string) stream_get_contents($open)) ?? []);
            if ($turn) {
                ftruncate($open, 0);
                rewind($open);
                // On a full disk PHP would say so with every page.
                @fwrite($open, $this->wording($value, $seconds));
                fflush($open);
                self::hand($file);
            }
        } finally {
            @flock($open, LOCK_UN);
            fclose($open);
        }
        if (random_int(1, 200) === 1) {
            $this->tidy(self::AT_ONCE);
        }
        return $this->read[$name] = $value;
    }

    public function forget(string $name): void
    {
        $this->read[$name] = null;
        @unlink($this->file($name));
    }

    public function drop(string $kind): void
    {
        foreach ($this->entries() as $entry) {
            if (strncmp($entry, $kind, strlen($kind)) === 0) {
                @unlink($this->folder . '/' . $entry);
            }
        }
        $this->read = [];
    }

    /** Takes out what no longer stands, and what is oldest when there is too much of it. most is how many files are gone through, drawn by lot. */
    public function tidy(int $most = PHP_INT_MAX): void
    {
        [$kept, $held] = [[], []];
        $entries = $this->entries();
        $tooMany = count($entries) - self::MOST;
        if (count($entries) > $most) {
            shuffle($entries);
            $entries = array_slice($entries, 0, $most);
        }
        foreach ($entries as $entry) {
            $file = $this->folder . '/' . $entry;
            // What was touched a moment ago may be being written this very moment: half of it says nothing.
            $still = time() - (int) @filemtime($file) > 60;
            if (substr($entry, -4) === '.tmp' && $still) {
                @unlink($file);
            } elseif (substr($entry, -4) === '.php' && $entry !== 'index.php') {
                if ($still && $this->told((string) @file_get_contents($file)) === null) {
                    @unlink($file);
                } elseif (preg_match('/^h-/', $entry) === 1) {
                    $held[$file] = (int) @filemtime($file);
                } elseif (preg_match('/^[a-z]-/', $entry) === 1) {
                    // What is about one visitor. What is about the website itself is never one of too many.
                    $kept[$file] = (int) @filemtime($file);
                }
            }
        }
        if ($tooMany > 0) {
            asort($kept);
            asort($held);
            // Whoever is held stays held for as long as anything else can go. Where only some were gone through, nobody
            // knows whether these are the oldest: so they go only where there are far too many.
            $files = array_merge(array_keys($kept), count($entries) < $most || $tooMany > self::MOST ? array_keys($held) : []);
            foreach (array_slice($files, 0, $tooMany) as $file) {
                @unlink($file);
            }
        }
    }

    /** Takes out everything. */
    public function clear(): void
    {
        $this->read = [];
        foreach ($this->entries() as $entry) {
            @unlink($this->folder . '/' . $entry);
        }
        @rmdir($this->folder);
    }

    /** What is in the folder. Some hosts switch off scandir() and the like, but not this. @return string[] */
    private function entries(): array
    {
        $names = [];
        try {
            foreach (new \DirectoryIterator($this->folder) as $entry) {
                if (!$entry->isDot()) {
                    $names[] = $entry->getFilename();
                }
            }
        } catch (\Throwable $error) {
            // It is gone, or shut.
        }
        return $names;
    }
}
