<?php
// Shows an answer of the website's to the plugin before any of it goes out, for the few requests where
// that matters (Maze::isDue). Whoever sent those is not held: what a held visitor gets goes another way (Look.php).
// Where it is only to be known what an answer says (Maze::isSample), nobody waits for that: it goes out as it is said,
// and a copy of it is looked at once whoever asked has gone.
//
// Neither they nor the website must notice. Many a host has PHP keep the first few thousand letters of what is
// said. This buffer takes the place of that one, and keeps as much: the website finds as many of them as ever.
// What is no data goes out as it is said, from its first letter on. Data stays here until the website is through with it,
// sends it on itself, or has said enough. Then it is looked at, and goes out whole, or something else is said in its place.
//
// A website that closes every buffer first, as many a download does, says its first words past them all, and nobody can read
// those. PHP says so when it sends the headers, and this buffer comes back then: the rest goes through it.

namespace Cantic\Maze;

final class Outgoing
{
    /** So much of a sample is opened at once: a little that was compressed can be a great deal. */
    private const PIECE = 16384;

    /** @var callable(string): bool Whether an answer is one to look at, by how it begins and what was said of it. */
    private $isData;
    /** @var callable(string): ?string Looks at what was said so far, and gives what is said in its place, with its head said already. Null where it may go. */
    private $look;
    /** @var bool Whether it is only a sample. */
    private $isSample;

    /** @var string What was said, or is said in the place of that, and has not gone out yet. */
    private $waiting = '';
    /** @var string All that was said so far, opened where the website compressed it, and how much of it was looked at the last time. */
    private $said = '';
    private $looked = 0;
    /** @var (callable(string): ?string)|null Opens what the website compressed itself. Null until it is known that this is an answer to look at. */
    private $opens = null;
    /** @var bool Whether the buffer is there, and whether the headers have gone out, or some of the answer. */
    private $inPlace = false;
    private $begun = false;
    /** @var bool Whether everything goes out from here on as it is said, whether nothing of the website's does any more, and whether the website is done. */
    private $through = false;
    private $over = false;
    private $ended = false;
    /** @var string What is said in the place of an answer, and what of that PHP did not send, because the website was ended there. */
    private $instead = '';
    private $unsaid = '';

    public function __construct(callable $isData, callable $look, bool $isSample = false)
    {
        [$this->isData, $this->look, $this->isSample] = [$isData, $look, $isSample];
    }

    /** Puts the buffer in place, also where the website has closed it before it said anything. */
    public function start(): void
    {
        if ($this->inPlace || $this->through || $this->over || $this->begun || headers_sent()) {
            return;
        }
        $top = ob_get_status();
        // Where there is one of somebody else's, that one stays.
        $said = ($top['name'] ?? '') === 'default output handler' ? (string) ob_get_clean() : '';
        $this->putIn($top);
        header_register_callback([$this, 'beforeHeaders']);
        echo $said; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- what the website said before
    }

    /** Puts it in the place of the one on top, and it keeps as much as that did. Where there is none the website sends everything on at once. */
    private function putIn(array $top): void
    {
        $this->inPlace = ob_start([$this, 'take'], $top === [] ? 1 : (int) ($top['chunk_size'] ?? 0));
    }

    /**
     * What PHP hands over of the answer, and gets back for sending. Given false, it sends on what it has, and does not ask again.
     *
     * @return string|false
     */
    public function take(string $piece, int $phase)
    {
        $isLast = ($phase & PHP_OUTPUT_HANDLER_FINAL) !== 0;
        [$this->inPlace, $isKept] = [!$isLast, false];
        try {
            if ($this->through || $this->over) {
                return $this->through ? false : $this->letGo();
            }
            if ($this->isSample) {
                return $this->copied($piece, ($phase & PHP_OUTPUT_HANDLER_CLEAN) !== 0);
            }
            if (($phase & PHP_OUTPUT_HANDLER_CLEAN) !== 0) {
                // The website takes back what it had begun to say, as far as that has not gone out.
                [$this->waiting, $this->said, $this->looked, $this->opens] = ['', '', 0, null];
                return '';
            }
            if ($piece !== '' && $this->opens === null) {
                if (!($this->isData)($piece)) {
                    $this->through = true;
                    return false;
                }
                $this->opens = Look::opener($piece)[1];
            }
            $this->waiting .= $piece;
            $isKept = true;
            $this->said .= $piece === '' ? '' : (string) ($this->opens)($piece);
            $isLong = strlen($this->said) >= Leaks::LOOKED_THROUGH;
            if (!$isLast && !$isLong && ($phase & PHP_OUTPUT_HANDLER_FLUSH) === 0) {
                return '';
            }
            // A website may send its answer on bit by bit: then it is looked at each time it has become twice as long, and at the end.
            if (strlen($this->said) > ($isLast ? $this->looked : 2 * $this->looked)) {
                $this->lookAt($this->said);
            }
            $this->through = !$this->over && $isLong;
            return $this->letGo();
        } catch (\Throwable $error) {
            // Whatever goes wrong here, the website must keep working: all that it said goes out, and this piece with it.
            $this->through = true;
            $this->waiting .= $isKept ? '' : $piece;
            return $this->letGo();
        }
    }

    /**
     * Hands a piece of a sample on as it came, and keeps a copy of it. What the website takes back is not said.
     *
     * @return string|false
     */
    private function copied(string $piece, bool $isTakenBack)
    {
        if ($isTakenBack || $piece === '') {
            return '';
        }
        $isOne = $this->said !== '' || ($this->isData)($piece);
        $this->said .= $isOne ? $piece : '';
        $this->through = !$isOne || strlen($this->said) >= Leaks::LOOKED_THROUGH;
        return $this->through ? false : $piece;
    }

    public function hasSample(): bool
    {
        return $this->isSample && $this->said !== '';
    }

    /** What a sample says, opened where the website compressed it, as far as it is looked at. */
    public function sample(): string
    {
        [$text, $opens] = ['', Look::opener($this->said)[1]];
        foreach (str_split($this->said, self::PIECE) as $piece) {
            $text .= strlen($text) < Leaks::LOOKED_THROUGH ? (string) $opens($piece) : '';
        }
        return (string) substr($text, 0, Leaks::LOOKED_THROUGH);
    }

    /** Looks at what was said so far. Where it is kept back, something else is said in its place, or nothing more where some of it has gone out. */
    private function lookAt(string $said): void
    {
        $this->looked = strlen($said);
        $instead = ($this->look)(substr($said, 0, Leaks::LOOKED_THROUGH));
        if ($instead !== null) {
            [$this->over, $this->waiting] = [true, $this->instead = $this->begun || headers_sent() ? '' : $instead];
        }
    }

    private function letGo(): string
    {
        [$waiting, $this->waiting] = [$this->waiting, ''];
        $this->begun = $this->begun || $waiting !== '';
        return $waiting;
    }

    /** PHP is about to send the headers. Where the website sends them ahead of what it has said, that is looked at now: after this they cannot be changed any more. */
    public function beforeHeaders(): void
    {
        $endsHere = false;
        try {
            $here = $this->said . ($this->inPlace ? ob_get_contents() : '');
            if (!$this->isSample && !$this->begun && !$this->through && !$this->over && $here !== '' && ($this->opens !== null || ($this->isData)($here))) {
                $this->lookAt($here);
            }
            // The website has sent on the beginning of an answer that was kept back, and closes every buffer there is: the rest of it
            // would go out past us. It ends here, unless it is about to anyway.
            $endsHere = $this->over && !$this->inPlace && !$this->ended && Look::isCalledBy(Look::CLOSES) && !Later::isNow();
        } catch (\Throwable $error) {
            $this->through = true;
        }
        $this->begun = true;
        if ($endsHere) {
            // PHP 7 does not send any more then what it was about to.
            $this->unsaid = PHP_VERSION_ID < 80000 ? $this->instead : '';
            exit;
        }
        if (!$this->inPlace && !$this->through && !$this->ended) {
            // The website has closed it before it said anything. What it says first goes out past us, and what it says after that does not.
            $this->putIn(ob_get_status());
        }
    }

    /** The end of the request: whatever the website left open is closed from the top, each into the next, until this one was. */
    public function end(): void
    {
        $this->ended = true;
        echo $this->unsaid; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the website's own words for that
        while ($this->inPlace && ob_get_level() > 0 && @ob_end_flush()) {
            // It goes on until this one is closed as well.
        }
    }
}
