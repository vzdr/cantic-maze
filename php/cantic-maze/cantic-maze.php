<?php
/**
 * Plugin Name:       Cantic Maze
 * Plugin URI:        https://maze.cantic.ai
 * Description:       Locks attackers out of your website without telling them. Your visitors never notice. It works from the moment you activate it, with nothing to set up.
 * Version:           0.17.0
 * Requires at least: 5.8
 * Requires PHP:      7.4
 * Author:            Cantic
 * Author URI:        https://cantic.ai
 * License:           Apache-2.0
 * License URI:       https://www.apache.org/licenses/LICENSE-2.0
 * Update URI:        https://maze.cantic.ai/pkg/wordpress.json
 * Text Domain:       cantic-maze
 */

namespace Cantic\Maze;

if (!defined('ABSPATH')) {
    exit;
}

// Nothing is declared in this file. PHP would do so before it reads the first line of it, and with two
// copies of the plugin on one website the second would take the website down.
if (defined('CANTIC_MAZE')) {
    add_action('admin_notices', static function (): void {
        // Only for whoever can do something about it. Customers may have an account here, too.
        if (!current_user_can('activate_plugins')) {
            return;
        }
        echo '<div class="notice notice-info"><p>' . esc_html__('Another copy of Cantic Maze protects this website already, so this one has nothing to do. You can deactivate it.', 'cantic-maze') . '</p></div>';
    });
    return;
}

(static function (): void {
    $missing = static function (): void {
        // The website goes on without it. Whoever runs it is told, where they look after their plugins.
        add_action('admin_notices', static function (): void {
            if (!current_user_can('activate_plugins')) {
                return;
            }
            echo '<div class="notice notice-warning"><p>' . esc_html__('Cantic Maze is not at work: some of its files are missing or were cut short. Install it once more. Your settings are kept.', 'cantic-maze') . '</p></div>';
        });
    };
    $parts = ['Rules', 'Signs', 'Reading', 'Sent', 'Visitors', 'Whose', 'Leaks', 'Held', 'Store', 'Scales', 'View', 'Inert', 'Beside', 'Given', 'Logins', 'Hands', 'Tokens', 'House', 'Marks', 'Signed', 'Carriers', 'Count', 'Maze', 'Input', 'Later', 'Look', 'Outgoing', 'Site', 'WordPress'];
    foreach ($parts as $part) {
        if (!is_file(__DIR__ . "/lib/$part.php")) {
            // Somebody is just copying the files here, or some were lost on the way.
            $missing();
            return;
        }
    }
    define('CANTIC_MAZE', true);
    try {
        // Without a word: PHP would say on the page what is wrong with a file that was cut short.
        foreach ($parts as $part) {
            @require_once __DIR__ . "/lib/$part.php";
        }
        if (is_file(__DIR__ . '/updater.php')) {
            @require_once __DIR__ . '/updater.php';
        }
        Plugin::start(__FILE__);
    } catch (\Throwable $error) {
        $missing();
    }
})();
