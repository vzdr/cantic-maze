<?php
// Something that is done after everything of the website's.
//
// When a request ends, PHP first does what was registered for that, and then lets every object go. Many a
// website still saves something then, a cart into the visitor's session say, or even prints its page.
// So whatever takes the plugin a while, and whatever ends the visitor's request, waits until that is over.

namespace Cantic\Maze;

final class Later
{
    /** @var self|null */
    private static $waiting = null;
    /** @var callable(): void */
    private $task;

    private function __construct(callable $task)
    {
        $this->task = $task;
    }

    /** Has something done last. It is not done where the website ends with a fatal error. */
    public static function last(callable $task): void
    {
        // PHP lets objects go in the order of their places. One that is made now may get the place of one that
        // went long ago: so all of those are taken first, until the places come one after the other.
        $taken = [];
        for ($row = 0, $before = 0; $row < 100 && count($taken) < 50000; $before = $place) {
            $taken[] = $one = new \stdClass();
            $place = spl_object_id($one);
            $row = $place === $before + 1 ? $row + 1 : 0;
        }
        self::$waiting = new self($task);
    }

    /** Whether the website itself is over, and only what was registered for its end still runs: nobody in its own code has called that. */
    public static function isNow(): bool
    {
        // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_debug_backtrace -- tells whether WordPress has ended this request itself, and says nothing
        $calls = debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS);
        return !isset(end($calls)['file']);
    }

    public function __destruct()
    {
        try {
            ($this->task)();
        } catch (\Throwable $error) {
            // Whatever goes wrong here, the website has answered already.
        }
    }
}
