<?php
// What the website answers a held visitor, read before any of it goes out.
//
// A website may take back what it has begun to say, send it ahead in pieces, or close every buffer
// there is before it begins, as many a download does. Whatever it does, nothing leaves for a held visitor
// that was not looked through. What the website says past this buffer is stopped where PHP sends the
// headers, and the visitor is told that there is nothing here. Nobody else's answers come through here.

namespace Cantic\Maze;

// phpcs:disable WordPress.Security.ValidatedSanitizedInput, WordPress.Security.NonceVerification -- what came with a request is looked at here letter by letter, as it came, for
// tricks in it. Put right first, there would be nothing left to see. None of it is printed, stored or acted upon as somebody's wish.

final class Look
{
    /** An answer goes out in pieces of this size at least, and each is looked through before it does. */
    private const PIECE = 1048576;
    /** What closes a buffer before the website is done, by the name of PHP's own function. Where PHP ends the request, or the website lets the visitor go, it is done. */
    public const CLOSES = ['ob_end_flush', 'ob_get_flush'];

    /** @var callable(?string, bool): array{0: bool, 1: ?string} Given the beginning of an answer, or null where it cannot be read, and whether that is all of it: whether more may follow, and what is said in its place. Null for that is the answer itself, as the website said it. */
    private $begin;
    /** @var callable(string): bool Whether a later piece may go out. */
    private $goOn;
    /** @var callable(): void Takes out of the headers what no longer holds, for when they have to go ahead of everything else. */
    private $ahead;
    /** @var callable(): bool Lets the visitor go with what they have, where PHP can do that. */
    private $letGo;

    /** @var string What the website has said and nobody has looked through yet. */
    private $waiting = '';
    /** @var string The same as the website compressed it, where it did that itself. */
    private $squeezed = '';
    /** @var (callable(string): ?string)|null Opens what the website compressed itself, and says nothing of anything else. */
    private $opens = null;
    private $isSqueezed = false;
    /** @var string How it was compressed. */
    private $how = '';
    /** @var bool Whether the answer goes out as the website said it. */
    private $asItIs = false;
    /** @var string What was looked through already, and goes out with the next piece. */
    private $ready = '';
    /** @var bool Whether the website has sent on what it said so far. It cannot take that back any more. */
    private $isSentOn = false;
    /** @var bool Whether there was something in it that cannot be opened. */
    private $closed = false;
    /** @var bool Whether the buffer is there. */
    private $inPlace = false;
    /** @var bool Whether something has gone out, and whether that was all. */
    private $begun = false;
    private $over = false;
    /** @var bool Whether the website is done. */
    private $ended = false;
    /** @var bool Whether the website said nothing but its headers. */
    private $isMute = false;
    /** @var string How PHP itself was to compress what goes out, on hosts that have it do so. */
    private $squeezes = '';

    public function __construct(callable $begin, callable $goOn, callable $ahead, callable $letGo)
    {
        [$this->begin, $this->goOn, $this->ahead, $this->letGo] = [$begin, $goOn, $ahead, $letGo];
    }

    /**
     * Many a host has PHP keep what is said for a while, or compress it, in a buffer of its own. That one
     * has to go: below this one it would take whatever the website says past it.
     */
    public function start(): void
    {
        $this->squeezes = (string) ini_get('zlib.output_compression');
        $varies = preg_grep('/^vary:/i', headers_list()) !== [];
        $this->waiting = self::takenOut();
        if (!$varies && !headers_sent()) {
            // The one that compresses has said so already. It says it again when it is at work.
            header_remove('Vary');
        }
        header_register_callback([$this, 'beforeHeaders']);
        $this->again();
    }

    /** Takes what is in the buffers there are, and closes them. */
    private static function takenOut(): string
    {
        $said = '';
        while (ob_get_level() > 0) {
            $said = ob_get_contents() . $said;
            if (!@ob_end_clean()) {
                // One that cannot be closed is emptied at least.
                @ob_clean();
                break;
            }
        }
        return $said;
    }

    /** Puts the buffer in place, where the website has closed it. */
    public function again(): void
    {
        if (!$this->inPlace && !$this->over) {
            $this->inPlace = ob_start([$this, 'take'], self::PIECE);
        }
    }

    /** Something else answers in the website's place, and says all there is to say. */
    public function standBack(): void
    {
        $this->begun = $this->over = true;
        $this->waiting = '';
    }

    /** The website has said nothing but its headers. What is looked through in the place of a text does not go out. */
    public function saysNothing(): void
    {
        $this->isMute = true;
    }

    /** The website is done. What it said last goes out now, or as soon as somebody closes the buffer. */
    public function websiteIsDone(): void
    {
        $this->ended = true;
        $this->again();
    }

    /** The end of the request: whatever the website has said and nobody has read is put together, read, and goes out. */
    public function end(): void
    {
        // What is closed now goes to what is waiting, and not out.
        [$this->ended, $wasInPlace] = [false, $this->inPlace];
        while (ob_get_level() > 1 && @ob_end_flush()) {
            // What the website left open is closed from the top, each into the next.
        }
        if ($this->inPlace && ob_get_level() > 1) {
            // What compresses cannot be closed any more once it has begun. PHP does that when all is over, and then it comes here.
            $this->ended = true;
            return;
        }
        // The last one is this one, or the website has closed this one and opened its own.
        $this->inPlace && @ob_end_flush();
        $said = self::takenOut();
        $this->waiting = $wasInPlace ? $said . $this->waiting : $this->waiting . $said;
        $this->squeezed .= $this->isSqueezed ? $said : '';
        $this->ended = true;
        $isFirst = !$this->begun;
        try {
            $said = $this->say();
        } catch (\Throwable $error) {
            // As in take: what could not be looked through does not go out.
            $this->standBack();
            $said = '';
        }
        // Where the website says how long its answer is, or that it is a picture, PHP does not compress it any more.
        $squeezes = $this->asItIs ? (string) ini_get('zlib.output_compression') : $this->squeezes;
        if ($isFirst && !in_array($squeezes, ['', '0'], true) && !headers_sent()) {
            // phpcs:ignore WordPress.PHP.IniSet -- as the host had it before
            // phpcs:ignore Squiz.PHP.DiscouragedFunctions.Discouraged -- for this one answer, so that it is not compressed twice
            function_exists('ini_set') && @ini_set('zlib.output_compression', $squeezes);
        }
        echo $said; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the website's own answer
    }

    /** What PHP hands over of the answer, and gets back for sending. */
    public function take(string $piece, int $phase): string
    {
        try {
            $last = ($phase & PHP_OUTPUT_HANDLER_FINAL) !== 0;
            $this->inPlace = !$last;
            if ($last && !$this->ended && !$this->begun) {
                // PHP tells only one that the headers go out, the last one who asked to be told. That may be the website by now.
                header_register_callback([$this, 'beforeHeaders']);
            }
            // Where PHP compresses all that is said, it takes nothing back any more once some of it was sent on.
            if (($phase & PHP_OUTPUT_HANDLER_CLEAN) !== 0 && !($this->isSentOn && !in_array($this->squeezes, ['', '0'], true))) {
                // The website takes back what it had begun to say, as far as it can.
                if (!$this->isSentOn) {
                    [$this->waiting, $this->squeezed, $this->opens, $this->isSqueezed, $this->how, $this->closed] = ['', '', null, false, '', false];
                }
                return '';
            }
            if ($piece !== '') {
                if ($this->opens === null) {
                    [$this->how, $this->opens] = self::opener($piece);
                    $this->isSqueezed = $this->how !== '';
                }
                $opened = ($this->opens)($piece);
                $this->closed = $this->closed || $opened === null;
                $this->waiting .= (string) $opened;
                $this->squeezed .= $this->isSqueezed ? $piece : '';
            }
            $this->isSentOn = $this->isSentOn || $last || ($phase & PHP_OUTPUT_HANDLER_FLUSH) !== 0;
            if ($last ? !$this->ended && self::isCalledBy(self::CLOSES) : strlen($this->waiting) < self::PIECE) {
                return '';
            }
            return $this->say();
        } catch (\Throwable $error) {
            // What could not be looked through does not go out.
            $this->standBack();
            return '';
        }
    }

    /** Whether one of these functions of PHP's own is why we are here. */
    public static function isCalledBy(array $functions): bool
    {
        // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_debug_backtrace -- tells whether WordPress has ended this answer itself, and says nothing
        foreach (debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS, 5) as $call) {
            if (!isset($call['class']) && in_array($call['function'], $functions, true)) {
                return true;
            }
        }
        return false;
    }

    /** What goes out now: what was looked through already, and what was said since. */
    private function say(): string
    {
        [$ready, $this->ready] = [$this->ready, ''];
        return $ready . $this->read();
    }

    /** What goes out of what was said since the last time. */
    private function read(): string
    {
        [$text, $squeezed, $this->waiting, $this->squeezed] = [$this->waiting, $this->squeezed, '', ''];
        if ($this->over) {
            return '';
        }
        if (!$this->begun) {
            $this->begun = true;
            $whole = strlen($text) < self::PIECE;
            [$more, $said] = ($this->begin)($this->closed ? null : $text, $whole);
            [$this->over, $this->asItIs] = [!$more, $said === null];
            if ($said !== null) {
                $said = $this->isSqueezed ? $this->squeezedAgain($said, $whole) : $said;
                self::sayLength($more && !$whole ? null : strlen($said));
                return $said;
            }
            $this->over = $this->over || $this->isMute;
        } else {
            $this->over = $this->closed || !($this->goOn)($text);
        }
        return $this->over ? '' : ($this->asItIs && $this->isSqueezed ? $squeezed : $text);
    }

    /** What is said in the place of an answer that the website compressed, the way it compressed that. Where that cannot be had it goes out as it is. */
    private function squeezedAgain(string $said, bool $whole): string
    {
        $kinds = ['gzip' => ZLIB_ENCODING_GZIP, 'x-gzip' => ZLIB_ENCODING_GZIP, 'deflate' => ZLIB_ENCODING_DEFLATE];
        $squeezed = $whole && isset($kinds[$this->how]) && !headers_sent() ? @zlib_encode($said, $kinds[$this->how]) : false;
        if ($squeezed === false && !headers_sent()) {
            header_remove('Content-Encoding');
        }
        return $squeezed === false ? $said : $squeezed;
    }

    /** Says how long an answer is, or not where that is not known, in the place where the website had said so of another one. */
    public static function sayLength(?int $length): void
    {
        [$lines, $status] = [headers_list(), http_response_code()];
        if (headers_sent() || preg_grep('/^content-length:/i', $lines) === []) {
            return;
        }
        header_remove();
        foreach ($lines as $line) {
            $isLength = stripos($line, 'content-length:') === 0;
            $isLength && $length === null ? null : header($isLength ? "Content-Length: $length" : $line, false);
        }
        // PHP takes some headers for a word about the status.
        http_response_code() === $status || http_response_code($status);
    }

    /** Whether the website compressed what it said itself. */
    public function isSqueezed(): bool
    {
        return $this->isSqueezed;
    }

    /** Whether nothing more of what the website says goes out. */
    public function isOver(): bool
    {
        return $this->over;
    }

    /** PHP is about to send the headers. */
    public function beforeHeaders(): void
    {
        if ($this->begun) {
            return;
        }
        try {
            if ($this->inPlace) {
                // The website sends them ahead, and has said nothing yet: what it says is still looked through.
                ($this->ahead)();
                return;
            }
            if (self::isCalledBy(['flush'])) {
                // The website has closed every buffer and sends on what it said, as many a framework does with every page. What
                // it said is here, and is looked through now, while something can still be said about it in the headers.
                $this->ready = $this->read();
                $this->again();
                return;
            }
        } catch (\Throwable $error) {
            // What could not be looked through does not go out: it is as if the website had said it past this buffer.
        }
        // The website closed this buffer and says something past it, which nobody has read. The visitor is
        // told that there is nothing here, and the website ends with that.
        $this->standBack();
        while (ob_get_level() > 0 && @ob_end_clean()) {
            // Nor does anything go out that lies in other buffers.
        }
        try {
            $page = (string) ($this->begin)(null, true)[1];
        } catch (\Throwable $error) {
            $page = '';
        }
        header_remove('Content-Encoding');
        if (PHP_VERSION_ID < 80000 || function_exists('fastcgi_finish_request') || function_exists('litespeed_finish_request')) {
            if (ob_get_level() === 0) {
                // Where PHP itself compresses what goes out, it is another length.
                header('Content-Length: ' . strlen($page));
            }
            echo $page; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the website's own "not found" page
            try {
                ($this->letGo)();
            } catch (\Throwable $error) {
                // The visitor waits a little longer then.
            }
        } else {
            // Here PHP still sends what it was about to, whatever is done about it. After an answer that
            // has nothing in it by its status, the web server lets nothing more out.
            header(($_SERVER['SERVER_PROTOCOL'] ?? '') === 'HTTP/1.0' ? 'HTTP/1.0 204 No Content' : 'HTTP/1.1 204 No Content', true, 204);
            header_remove('Content-Type');
        }
        exit;
    }

    /**
     * Opens what the website compressed itself, piece by piece: it has to be read before it goes out.
     * PHP compresses for whoever takes it, whatever was made of the request since.
     *
     * @return array{0: string, 1: callable(string): ?string} how it is compressed, if it is, and what opens it: that gives null for what cannot be opened
     */
    public static function opener(string $start): array
    {
        $how = strncmp($start, "\x1f\x8b", 2) === 0 ? 'gzip' : '';
        foreach (headers_list() as $line) {
            if (stripos($line, 'content-encoding:') === 0) {
                $how = strtolower(trim(substr($line, 17)));
            }
        }
        if ($how === '' || $how === 'identity') {
            return ['', static function (string $piece): string {
                return $piece;
            }];
        }
        $kinds = ['gzip' => 31, 'x-gzip' => 31, 'deflate' => 15];
        $inflate = isset($kinds[$how]) && function_exists('inflate_init') ? inflate_init($kinds[$how]) : false;
        return [$how, static function (string $piece) use ($inflate): ?string {
            $opened = $inflate === false ? false : @inflate_add($inflate, $piece, ZLIB_SYNC_FLUSH);
            return $opened === false ? null : $opened;
        }];
    }
}
