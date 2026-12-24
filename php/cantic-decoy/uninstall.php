<?php
// Takes out everything the plugin kept: its settings, its folder, and its place among the plugins that WordPress updates by
// itself. In a network of websites, on each. The browser of whoever deletes it loses the cookie by which they were known here.

if (!defined('WP_UNINSTALL_PLUGIN')) {
    exit;
}

// Somebody has it here twice, or their host has put one there for all its websites. The one that is at work goes on, with the same settings.
if (class_exists('Cantic\Decoy\Decoy', false) && strncmp((string) (new ReflectionClass('Cantic\Decoy\Decoy'))->getFileName(), __DIR__ . DIRECTORY_SEPARATOR, strlen(__DIR__) + 1) !== 0) {
    return;
}

require_once __DIR__ . '/lib/Store.php';

$cantic_decoy_take_out = static function (): void {
    $settings = get_option('cantic_decoy');
    if (preg_match('/^cache-[0-9a-f]{24}$/D', (string) ($settings['folder'] ?? '')) === 1) {
        (new \Cantic\Decoy\Files(\Cantic\Decoy\Files::inWordPress($settings['folder'])))->clear();
    }
    delete_option('cantic_decoy');
    delete_transient('cantic_decoy_not_found');
    delete_transient('cantic_decoy_why');
    wp_unschedule_hook('cantic_decoy_refresh');
};
if (is_multisite()) {
    foreach (get_sites(['fields' => 'ids', 'number' => 0]) as $cantic_decoy_site) {
        switch_to_blog($cantic_decoy_site);
        $cantic_decoy_take_out();
        restore_current_blog();
    }
} else {
    $cantic_decoy_take_out();
}
delete_site_transient('cantic_decoy_newest');
foreach (['played', 'left_out'] as $cantic_decoy_said) {
    delete_transient("cantic_decoy_{$cantic_decoy_said}_" . get_current_user_id());
}
$cantic_decoy_updates = (array) get_site_option('auto_update_plugins', []);
if (in_array(WP_UNINSTALL_PLUGIN, $cantic_decoy_updates, true)) {
    $cantic_decoy_others = array_values(array_diff($cantic_decoy_updates, [WP_UNINSTALL_PLUGIN]));
    $cantic_decoy_others === [] ? delete_site_option('auto_update_plugins') : update_site_option('auto_update_plugins', $cantic_decoy_others);
}
foreach (PHP_SAPI === 'cli' || headers_sent() ? [] : preg_grep('/^cantic_owner(?:_\d+)?$/D', array_keys($_COOKIE)) as $cantic_decoy_cookie) {
    setcookie($cantic_decoy_cookie, '', ['expires' => 1, 'path' => COOKIEPATH ?: '/', 'domain' => (string) COOKIE_DOMAIN]);
}
