<?php
// Composer runs this together with the website's own autoloader, before anything of the website's ("autoload" in composer.json). maze/missing.php comes by here too.
//
// It makes the plugin's folder anew with each install. So what a website has to say to the plugin stands in a file of its own, cantic-maze.php beside its
// composer.json:
//
//   <?php return ['key' => 'cs_...'];
//
// That one takes every setting that maze/standalone.php names. Without it the plugin guards by itself. Like that one, this says nothing that PHP 5.3 does not know.

if (!defined('CANTIC_MAZE_CONFIG')) {
    define('CANTIC_MAZE_CONFIG', call_user_func(function () {
        $vendor = dirname(dirname(__DIR__));
        $website = dirname($vendor);
        try {
            if (!@is_file("$website/cantic-maze.php") && !@is_file("$website/composer.json")) {
                // It may have the folder for what Composer installs somewhere else. Composer knows where the website itself is, and has to be asked by hand where nothing has loaded it.
                if (!class_exists('Composer\InstalledVersions') && @is_file("$vendor/composer/InstalledVersions.php")) {
                    include_once "$vendor/composer/InstalledVersions.php";
                }
                $its = is_callable(array('Composer\InstalledVersions', 'getRootPackage')) ? \Composer\InstalledVersions::getRootPackage() : array();
                $website = isset($its['install_path']) ? rtrim($its['install_path'], '/') : $website;
            }
        } catch (Throwable $error) {
            unset($error);
        }
        return "$website/cantic-maze.php";
    }));
}
@include __DIR__ . '/maze/standalone.php';
call_user_func(function () {
    // The plugin may lie in the website as a folder of its own too, from before. Then the one that is loaded first is the one that runs, and whoever set something for this one would wait for it for ever.
    if (PHP_SAPI === 'cli' || !class_exists('Cantic\Maze\Maze', false)) {
        return;
    }
    try {
        $class = new ReflectionClass('Cantic\Maze\Maze');
        $other = dirname(dirname((string) $class->getFileName()));
        if (realpath($other) === realpath(__DIR__ . '/maze')) {
            return;
        }
        $mark = sys_get_temp_dir() . '/cantic-maze-twice-' . md5(__FILE__);
        if (@filemtime($mark) < time() - 86400 && @touch($mark)) {
            error_log("Cantic Maze is in this website twice. The one in $other runs, and the one from Composer does nothing. Delete that folder, and the one from Composer takes over.");
        }
    } catch (Throwable $error) {
        // Some hosts take such functions away.
        unset($error);
    }
});
