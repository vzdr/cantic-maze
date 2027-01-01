<?php
// Takes out everything the plugin kept: its settings, its folder, and its place among the plugins that WordPress updates by
// itself. In a network of websites, on each. The browser of whoever deletes it loses the cookie by which they were known here.

if (!defined('WP_UNINSTALL_PLUGIN')) {
    exit;
}

// Somebody has it here twice, or their host has put one there for all its websites. The one that is at work goes on, with the same settings.
if (class_exists('Cantic\Maze\Maze', false) && strncmp((string) (new ReflectionClass('Cantic\Maze\Maze'))->getFileName(), __DIR__ . DIRECTORY_SEPARATOR, strlen(__DIR__) + 1) !== 0) {
    return;
}

$cantic_maze_take_out = static function (): void {
    $settings = get_option('cantic_maze');
    try {
        if (preg_match('/^cache-[0-9a-f]{24}$/D', (string) ($settings['folder'] ?? '')) === 1 && is_file(__DIR__ . '/lib/Store.php')) {
            require_once __DIR__ . '/lib/Store.php';
            (new \Cantic\Maze\Files(\Cantic\Maze\Files::inWordPress($settings['folder'])))->clear();
        }
    } catch (\Throwable $error) {
        // Somebody may be deleting it because some of its files are missing, or were cut short. All the rest goes all the same.
    }
    delete_option('cantic_maze');
    delete_transient('cantic_maze_not_found');
    delete_transient('cantic_maze_why');
    wp_unschedule_hook('cantic_maze_refresh');
};
if (is_multisite()) {
    foreach (get_sites(['fields' => 'ids', 'number' => 0]) as $cantic_maze_site) {
        switch_to_blog($cantic_maze_site);
        $cantic_maze_take_out();
        restore_current_blog();
    }
} else {
    $cantic_maze_take_out();
}
delete_site_transient('cantic_maze_newest');
foreach (['played', 'left_out'] as $cantic_maze_said) {
    delete_transient("cantic_maze_{$cantic_maze_said}_" . get_current_user_id());
}
$cantic_maze_updates = (array) get_site_option('auto_update_plugins', []);
if (in_array(WP_UNINSTALL_PLUGIN, $cantic_maze_updates, true)) {
    $cantic_maze_others = array_values(array_diff($cantic_maze_updates, [WP_UNINSTALL_PLUGIN]));
    $cantic_maze_others === [] ? delete_site_option('auto_update_plugins') : update_site_option('auto_update_plugins', $cantic_maze_others);
}
foreach (PHP_SAPI === 'cli' || headers_sent() ? [] : preg_grep('/^cantic_owner(?:_\d+)?$/D', array_keys($_COOKIE)) as $cantic_maze_cookie) {
    setcookie($cantic_maze_cookie, '', ['expires' => 1, 'path' => COOKIEPATH ?: '/', 'domain' => (string) COOKIE_DOMAIN]);
}
