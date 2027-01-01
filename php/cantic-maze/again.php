<?php
// With some websites it is Composer that writes the first page, anew each time it installs: with Drupal, TYPO3 and Magento. The line that
// loads the plugin is gone with it then. So the installer has the website's composer.json run this right after that, with the name of the
// folder that page is in, or of each where there are several: Magento has two. It puts the line back. Where this folder is gone,
// composer.json runs nothing.

if (PHP_SAPI === 'cli' && PHP_VERSION_ID >= 70400 && is_file(__DIR__ . '/lib/Setup.php')) {
    require_once __DIR__ . '/lib/Setup.php';
    foreach (array_slice($argv, 1) ?: ['.'] as $folder) {
        $in = rtrim($folder, '/') === '.' ? '' : rtrim($folder, '/') . '/';
        try {
            if (!is_file("{$in}index.php")) {
                throw new \Exception("there is no {$in}index.php.");
            }
            $done = (new \Cantic\Maze\Setup(getcwd() . "/$in", __DIR__))->put();
            echo "Cantic Maze is loaded first in $in", implode(", $in", $done['files']), ".\n";
        } catch (\Throwable $error) {
            // Composer goes on, and so does the website.
            echo 'Cantic Maze was not put back into this website: ', $error->getMessage(), "\n";
        }
    }
}
