<?php
// What a held visitor sent, for whoever asks PHP itself for it.
//
// PHP keeps a copy of its own of what came with a request, and hands it to any code that opens
// php://input. Emptying $_POST does nothing to that. So for a held visitor's request, and for nobody
// else's, the plugin stands in the place of "php://": php://input is empty then, and everything else
// goes on to PHP as ever. A host may forbid that.
//
// And what anybody sent, where PHP hands it out only once: the plugin looks at it as the website is given it.

// phpcs:disable WordPress.WP.AlternativeFunctions, WordPress.NamingConventions.ValidFunctionName -- a stream has to be a stream, and PHP says what its methods are called

namespace Cantic\Decoy;

final class Input
{
    /** @var (callable(array, array): bool)|null Looks at a form that the website has PHP take apart, and says whether it may have it. */
    private static $isClean = null;
    /** @var resource|null What it was opened with. PHP puts it there. */
    public $context;
    /** @var resource|null PHP's own stream, for everything but php://input. */
    private $own = null;

    /** From here on whoever asks PHP for what was sent gets nothing, where the host allows that. */
    public static function shut(): void
    {
        foreach (['stream_wrapper_unregister', 'stream_wrapper_register', 'stream_wrapper_restore'] as $needed) {
            if (!function_exists($needed)) {
                return;
            }
        }
        self::stand();
    }

    /**
     * From here on a form that was not posted is looked at when the website has PHP take it apart (Parsed.php). Whoever reads one before that leaves
     * nothing of it for the website.
     *
     * @param callable(array, array): bool $isClean is given its fields and its files
     */
    public static function hands(callable $isClean): void
    {
        self::$isClean = $isClean;
        is_file(__DIR__ . '/Parsed.php') && require_once __DIR__ . '/Parsed.php';
    }

    /** What PHP makes of such a form, or nothing where the website may not have it. */
    public static function parsed(?array $options): array
    {
        $said = request_parse_body($options);
        return self::$isClean === null || (self::$isClean)(...$said) ? $said : [[], []];
    }

    private static function stand(): void
    {
        @stream_wrapper_unregister('php') && @stream_wrapper_register('php', self::class);
    }

    public function stream_open(string $path, string $mode, int $options, ?string &$opened): bool
    {
        if (strcasecmp((string) substr($path, 6), 'input') === 0) {
            return true;
        }
        // PHP opens the rest itself.
        stream_wrapper_restore('php');
        try {
            // Where that comes to nothing, PHP says so itself.
            $open = is_resource($this->context) ? @fopen($path, $mode, false, $this->context) : @fopen($path, $mode);
        } finally {
            self::stand();
        }
        $this->own = $open === false ? null : $open;
        return $this->own !== null;
    }

    /** @return string|false */
    public function stream_read(int $count)
    {
        return $this->own === null ? '' : fread($this->own, $count);
    }

    public function stream_write(string $data): int
    {
        return $this->own === null ? 0 : (int) fwrite($this->own, $data);
    }

    public function stream_eof(): bool
    {
        return $this->own === null || feof($this->own);
    }

    public function stream_tell(): int
    {
        return $this->own === null ? 0 : (int) ftell($this->own);
    }

    public function stream_seek(int $to, int $from = SEEK_SET): bool
    {
        return $this->own === null ? $to === 0 : fseek($this->own, $to, $from) === 0;
    }

    /** @return array<int|string, int>|false */
    public function stream_stat()
    {
        return $this->own === null ? ['mode' => 0100444, 'size' => 0] : fstat($this->own);
    }

    public function stream_flush(): bool
    {
        return $this->own === null || fflush($this->own);
    }

    public function stream_truncate(int $size): bool
    {
        return $this->own !== null && ftruncate($this->own, $size);
    }

    public function stream_lock(int $how): bool
    {
        return $this->own !== null && flock($this->own, $how);
    }

    public function stream_set_option(int $option, int $one, ?int $other): bool
    {
        return false;
    }

    /** @return resource|false */
    public function stream_cast(int $as)
    {
        return $this->own ?? false;
    }

    public function stream_close(): void
    {
        if ($this->own !== null) {
            fclose($this->own);
        }
    }

    /** There is no file of any such name. */
    public function url_stat(string $path, int $flags): bool
    {
        return false;
    }
}
