<?php
// Who works on a website that is not a WordPress.
//
// Whoever keeps a shop or writes for a club puts script into pages, explains how a database is asked, and changes templates. All of that looks
// like an attack. In a WordPress the plugin knows who works there (WordPress.php). Here it stands in front of the website and knows nobody:
// so it waits until the website has made its page, and asks it then, in the way of each system, whether somebody is signed in to its back
// office. If so, their browser gets the owner's mark (Maze::ownersMark). From then on nobody looks over their shoulder there, and
// they cannot be shut out.
//
// The website is only asked at its back office, where somebody sent cookies, and only for what it has at hand by then.

namespace Cantic\Maze;

final class Staff
{
    /** @var string What the marks are made with. */
    private $secret;
    /** @var string What the cookie is called. Two websites on one host each have their own. */
    private $name;

    public function __construct(string $siteKey)
    {
        $this->secret = hash_hmac('sha256', 'cantic-maze staff', $siteKey);
        $this->name = 'cantic_owner_' . substr(hash('sha256', $this->secret), 0, 8);
    }

    /** @return array{ownersMark: string, ownersSecret: string, ownersWorkAt: string[]} What the plugin has to know beforehand (Maze). */
    public function settings(): array
    {
        return ['ownersMark' => $this->name, 'ownersSecret' => $this->secret, 'ownersWorkAt' => array_filter([self::office()])];
    }

    /**
     * The back office, as far as this request is one to it: the folder of the file that answers, where that is not the website's own. A
     * Drupal has no such folder. There it is all over the website.
     */
    private static function office(): string
    {
        $folder = rtrim(strtr(dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/')), '\\', '/'), '/') . '/';
        $on = dirname((string) ($_SERVER['SCRIPT_FILENAME'] ?? ''));
        return $folder !== '/' || is_file("$on/core/lib/Drupal.php") || is_file("$on/includes/bootstrap.inc") ? $folder : '';
    }

    /** Has the browser of somebody who works here get their mark with the website's answer, and a new one each day. */
    public function know(Maze $maze, Request $request): void
    {
        $since = $maze->ownerSince($request->headers);
        if (!isset($request->headers['cookie']) || self::office() === '' || ($since !== null && $since > time() - 86400)) {
            return;
        }
        // PHP tells only one that the headers go out, the last one who asked. Where that is somebody else, the next page brings the mark.
        header_register_callback(function () use ($maze): void {
            try {
                // A page that is kept for others as well has nothing in it for one browser alone.
                if (preg_grep('~^Cache-Control:.*(?:public|s-maxage)~i', headers_list()) === [] && self::isHere()) {
                    setcookie($this->name, $maze->ownersMark(), ['expires' => time() + Maze::OWNERS_FOR, 'path' => '/', 'secure' => !in_array(strtolower((string) ($_SERVER['HTTPS'] ?? '')), ['', 'off'], true), 'httponly' => true, 'samesite' => 'Lax']);
                }
            } catch (\Throwable $error) {
                // Whatever the website is like by now, its page goes out.
            }
        });
    }

    /** Whether somebody is signed in to the back office of this website. Nothing is loaded for that. */
    private static function isHere(): bool
    {
        if (defined('_PS_ADMIN_DIR_') && class_exists('Context', false)) {
            $employee = \Context::getContext()->employee ?? null;
            return is_object($employee) && $employee->isLoggedBack();
        }
        if (defined('JPATH_ADMINISTRATOR') && class_exists('Joomla\CMS\Factory', false)) {
            $website = \Joomla\CMS\Factory::getApplication();
            $user = method_exists($website, 'getIdentity') ? $website->getIdentity() : \Joomla\CMS\Factory::getUser();
            return $website->isClient('administrator') && is_object($user) && $user->id > 0;
        }
        if (class_exists('Drupal', false)) {
            return \Drupal::hasContainer() && \Drupal::currentUser()->isAuthenticated() && \Drupal::currentUser()->hasPermission('access administration pages');
        }
        if (defined('DRUPAL_ROOT') && function_exists('user_access') && function_exists('user_is_logged_in')) {
            return user_is_logged_in() && user_access('access administration pages');
        }
        if (defined('HTTP_CATALOG')) {
            // An OpenCart. Its shop itself says nothing of a catalog.
            $user = is_object($GLOBALS['registry'] ?? null) ? $GLOBALS['registry']->get('user') : null;
            // Versions 2.3 and 3 keep all of that to themselves. There only a page for somebody who is signed in brings the menu beside it.
            return is_object($user) ? (bool) $user->isLogged() : preg_grep('~[\\\\/]controller[\\\\/]common[\\\\/]column_left\.php$~', get_included_files()) !== [];
        }
        if (defined('MOODLE_INTERNAL') && function_exists('isloggedin') && function_exists('is_siteadmin')) {
            return isloggedin() && is_siteadmin();
        }
        return false;
    }
}
