<?php
// What only the copy of the plugin that comes from Cantic does, until it is on wordpress.org. The copy
// that is there has no such file: wordpress.org updates plugins itself.
//
// WordPress asks for new versions by itself and shows them like any other plugin's. A new version is
// only ever put in place if it is signed with our key, which no server of ours can use: somebody who took
// over the service that hands it out could not put anything of theirs on a website with it.

namespace Cantic\Maze;

if (!defined('ABSPATH')) {
    exit;
}

final class Updater
{
    private const PLUGIN = 'cantic-maze/cantic-maze.php';
    /** What the questions about versions come under. Left to itself, WordPress says which website asks. */
    private const AGENT = 'CanticMaze-WordPress/' . Maze::VERSION;

    /** What is out: its version, where it is, and what it is signed with. */
    private static function newest(): ?array
    {
        $known = get_site_transient('cantic_maze_newest');
        if (is_array($known)) {
            return $known === [] ? null : $known;
        }
        $from = (defined('CANTIC_ENDPOINT') ? (string) CANTIC_ENDPOINT : '') ?: Maze::ENDPOINT;
        $answer = wp_remote_get($from . '/pkg/wordpress.json', ['timeout' => 4, 'redirection' => 0, 'user-agent' => self::AGENT]);
        $newest = is_wp_error($answer) || wp_remote_retrieve_response_code($answer) !== 200 ? null : json_decode(wp_remote_retrieve_body($answer), true);
        $usable = is_array($newest) && preg_match('/^\d+\.\d+\.\d+$/D', (string) ($newest['version'] ?? '')) === 1 && ($newest['package'] ?? null) === "$from/pkg/cantic-maze-{$newest['version']}.zip" && is_string($newest['signature'] ?? null);
        set_site_transient('cantic_maze_newest', $usable ? $newest : [], $usable ? 6 * HOUR_IN_SECONDS : HOUR_IN_SECONDS);
        return $usable ? $newest : null;
    }

    /** A version, in WordPress's own terms. */
    private static function entry(array $version): array
    {
        return ['id' => 'https://maze.cantic.ai/pkg/wordpress.json', 'slug' => 'cantic-maze', 'version' => $version['version'], 'url' => 'https://maze.cantic.ai', 'package' => $version['package'], 'tested' => $version['tested'] ?? '', 'requires_php' => $version['requires_php'] ?? '7.4'];
    }

    /** Whether WordPress puts new versions in place by itself. */
    public static function isOn(): bool
    {
        return in_array(self::PLUGIN, (array) get_site_option('auto_update_plugins', []), true) && function_exists('wp_is_auto_update_enabled_for_type') && wp_is_auto_update_enabled_for_type('plugin');
    }

    /** What there is to say of the plugin, as WordPress shows it under "View details": what its own readme says. */
    private static function details(): array
    {
        $readme = (string) @file_get_contents(__DIR__ . '/readme.txt');
        $named = static function (string $name) use ($readme): string {
            return preg_match("/^$name: *(\S+)/m", $readme, $said) === 1 ? $said[1] : '';
        };
        [$newest, $tested, $here, $sections] = [self::newest(), $named('Tested up to'), (string) get_bloginfo('version'), []];
        $isOutdated = $newest !== null && version_compare($newest['version'], Maze::VERSION, '>');
        foreach (array_chunk(array_slice(preg_split('/^== (.+) ==$/m', $readme, -1, PREG_SPLIT_DELIM_CAPTURE) ?: [], 1), 2) as [$heading, $text]) {
            $sections[$heading === 'Frequently Asked Questions' ? 'faq' : strtolower(str_replace(' ', '_', $heading))] = self::asPage($text);
        }
        if ($isOutdated) {
            /* translators: 1: the newest version, 2: the one that is installed */
            $sections['changelog'] = '<p>' . esc_html(sprintf(__('Version %1$s is out. What is new in it stands here once you have it. This is what was new up to %2$s, the one you have.', 'cantic-maze'), $newest['version'], Maze::VERSION)) . '</p>' . ($sections['changelog'] ?? '');
        }
        return [
            'version' => $isOutdated ? $newest['version'] : Maze::VERSION, 'download_link' => $isOutdated ? $newest['package'] : '',
            // WordPress compares them to the letter, and 7.2.1 is a 7.2.
            'requires' => $named('Requires at least'), 'requires_php' => $named('Requires PHP'), 'tested' => strncmp("$here.", "$tested.", strlen($tested) + 1) === 0 ? $here : $tested,
            'sections' => $sections,
        ];
    }

    /** A part of the readme, written the way WordPress has its plugins write one: headings, lists, and paragraphs of one line each. */
    private static function asPage(string $text): string
    {
        [$page, $list] = ['', ''];
        foreach (array_merge(explode("\n", trim($text)), ['']) as $line) {
            preg_match('/^(?:(\*)|(\d+\.)|=) (.*?)(?: =)?$/D', $line, $is);
            $in = ($is[1] ?? '') !== '' ? 'ul' : (($is[2] ?? '') !== '' ? 'ol' : '');
            $page .= $in === $list ? '' : ($list === '' ? '' : "</$list>") . ($in === '' ? '' : "<$in>");
            $list = $in;
            $said = (string) preg_replace(['/\*\*(.+?)\*\*/', '/`(.+?)`/'], ['<strong>$1</strong>', '<code>$1</code>'], esc_html($is[3] ?? $line));
            $as = $in !== '' ? 'li' : ($is === [] ? 'p' : 'h4');
            $page .= $said === '' ? '' : "<$as>$said</$as>";
        }
        return make_clickable($page);
    }

    /**
     * That this plugin is here is for nobody to see: whoever asks for a file in its folder gets what
     * they get for a plugin that is not there. Apache and LiteSpeed go by this file. For nginx the
     * readme has a line.
     */
    public static function hide(): void
    {
        // A network of websites has one such folder for all of them.
        $file = __DIR__ . '/.htaccess';
        $to = get_option('permalink_structure') !== '' || is_multisite() ? rtrim((string) wp_parse_url(network_home_url(), PHP_URL_PATH), '/') . '/index.php [L]' : '- [R=404,L]';
        $text = "<IfModule mod_rewrite.c>\nRewriteEngine On\nRewriteRule .* $to\n</IfModule>\n";
        if ((is_file($file) ? (string) @file_get_contents($file) : '') !== $text && wp_is_writable(__DIR__)) {
            // A new file takes the place of the old one, whoever that belongs to.
            $new = $file . '.' . bin2hex(random_bytes(4));
            // phpcs:ignore WordPress.WP.AlternativeFunctions -- one line for the web server, in the plugin's own folder
            if (@file_put_contents($new, $text) !== false && !@rename($new, $file)) {
                wp_delete_file($new);
            }
        }
    }

    public static function start(): void
    {
        // WordPress asks the host named in the plugin's Update URI, and nobody else, about this plugin.
        add_filter('update_plugins_maze.cantic.ai', Plugin::safely(static function ($update, $data, $file) {
            $newest = $file === self::PLUGIN ? self::newest() : null;
            if ($newest === null) {
                return $update;
            }
            return self::entry($newest);
        }), 10, 3);
        // What there is to say of a plugin WordPress asks wordpress.org, which does not know this one.
        add_filter('plugins_api', static function ($said, $what = '', $about = null) {
            if ($said !== false || $what !== 'plugin_information' || ($about->slug ?? '') !== 'cantic-maze') {
                return $said;
            }
            $basics = ['name' => 'Cantic Maze', 'slug' => 'cantic-maze', 'external' => true, 'author' => '<a href="https://cantic.ai">Cantic</a>', 'homepage' => 'https://maze.cantic.ai',
                'version' => Maze::VERSION, 'sections' => ['description' => '<p><a href="https://maze.cantic.ai">maze.cantic.ai</a></p>']];
            try {
                return (object) (self::details() + $basics);
            } catch (\Throwable $error) {
                return (object) $basics;
            }
        }, 10, 3);
        // By itself, from the start: a lock that is out of date is a poor one. It is WordPress's own switch
        // that is put on here, once, so the owner sees it in the list of plugins and can put it off.
        register_activation_hook(__DIR__ . '/cantic-maze.php', Plugin::safely(static function (): void {
            $on = (array) get_site_option('auto_update_plugins', []);
            if (!in_array(self::PLUGIN, $on, true)) {
                update_site_option('auto_update_plugins', array_merge($on, [self::PLUGIN]));
            }
            // It shows that switch only for plugins it has asked about, which it does twice a day. This is what the answer will be.
            $known = get_site_transient('update_plugins');
            if (is_object($known) && !isset($known->response[self::PLUGIN])) {
                $known->no_update = [self::PLUGIN => (object) (self::entry(['version' => Maze::VERSION, 'package' => '']) + ['new_version' => Maze::VERSION, 'plugin' => self::PLUGIN])] + (array) ($known->no_update ?? []);
                set_site_transient('update_plugins', $known);
            }
        }));
        // An update replaces every file, this one's work along with them.
        add_action('upgrader_process_complete', Plugin::safely([self::class, 'hide']), 10, 0);
        // Whatever is to take this plugin's place, whatever it is called and wherever it lies, is one that we have signed.
        add_filter('upgrader_pre_download', static function ($reply, $package, $upgrader = null, $about = []) {
            $ours = ($about['plugin'] ?? '') === self::PLUGIN || (is_string($package) && preg_match('~/pkg/cantic-maze-[^/]*$~D', $package) === 1);
            if ($reply !== false || !$ours) {
                return $reply;
            }
            try {
                return self::fetched($package);
            } catch (\Throwable $error) {
                // Left to itself, WordPress would fetch it and put it in place without a look at who signed it.
                return self::unsigned();
            }
        }, 10, 4);
    }

    /** @return string|\WP_Error where the new version lies now, or why it is not put in place */
    private static function fetched(string $package)
    {
        $newest = self::newest();
        if ($newest === null || $newest['package'] !== $package) {
            return new \WP_Error('cantic_maze_unknown', __('This version of Cantic Maze is not one that was offered.', 'cantic-maze'));
        }
        require_once ABSPATH . 'wp-admin/includes/file.php';
        $agent = static function (): string {
            return self::AGENT;
        };
        add_filter('http_headers_useragent', $agent);
        try {
            $file = download_url($package, 60);
        } finally {
            remove_filter('http_headers_useragent', $agent);
        }
        if (is_wp_error($file)) {
            return $file;
        }
        // The version is signed along with the file: an old one, with a hole in it that is known by now, cannot be passed off as new.
        if (!Rules::isSigned('cantic-decoy-plugin:' . $newest['version'] . ':' . hash_file('sha256', $file), $newest['signature'])) {
            wp_delete_file($file);
            return self::unsigned();
        }
        return $file;
    }

    private static function unsigned(): \WP_Error
    {
        return new \WP_Error('cantic_maze_unsigned', __('This version of Cantic Maze is not signed by Cantic, so it was not installed.', 'cantic-maze'));
    }
}

Updater::start();
