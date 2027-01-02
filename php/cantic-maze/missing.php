<?php
// What is asked for and is not there. On a website that never hears of such addresses the web server comes here with them, if Setup.php or its owner told
// it to: so the plugin sees them as well. Where one is nothing of the maze's, the answer is what the website said before.
//
// What the website said is in not-found.php beside this file. Where nothing stays beside it, as in Composer's folder, the page that loads this one says so: define('CANTIC_MAZE_MISSING', '/404.html').
//
// Like standalone.php this says nothing that an old PHP cannot read.

if (isset($_SERVER['REDIRECT_REQUEST_METHOD'])) {
    // A web server that is on its way to say no asks for this page as if somebody only read it.
    $_SERVER['REQUEST_METHOD'] = $_SERVER['REDIRECT_REQUEST_METHOD'];
}

require __DIR__ . '/standalone.php';

$canticMazePage = call_user_func(static function () {
    $is = (is_file(__DIR__ . '/not-found.php') ? (array) require __DIR__ . '/not-found.php' : array()) + array('said' => defined('CANTIC_MAZE_MISSING') ? CANTIC_MAZE_MISSING : null, 'page' => null);
    $said = (string) $is['said'];
    http_response_code(404);
    $address = (string) strtok($said, '?#');
    $file = rtrim(isset($_SERVER['DOCUMENT_ROOT']) ? (string) $_SERVER['DOCUMENT_ROOT'] : '', '/') . $address;
    $kind = preg_match('~^/(?!.*\.\.).*\.(html?|shtml|txt|php)$~iD', $address, $found) === 1 && is_file($file) ? strtolower($found[1]) : '';
    // A page of the website's own in PHP is run as if the web server had asked for it. One that is running already may be what called this file.
    if ($kind === 'php' && !in_array(realpath($file), get_included_files(), true)) {
        if (isset($_SERVER['REDIRECT_REQUEST_METHOD'])) {
            $_SERVER['REQUEST_METHOD'] = 'GET';
        }
        $_SERVER['SCRIPT_NAME'] = $_SERVER['PHP_SELF'] = $address;
        $_SERVER['SCRIPT_FILENAME'] = $file;
        function_exists('chdir') && @chdir(dirname($file));
        return $file;
    }
    // PHP says two things by itself that the web server did not.
    header_remove('X-Powered-By');
    function_exists('ini_set') && @ini_set('default_charset', '');
    if (preg_match('~^https?://~i', $said) === 1) {
        header("Location: $said", true, 302);
        return null;
    }
    if ($kind !== '' && $kind !== 'php') {
        header('Content-Type: ' . ($kind === 'txt' ? 'text/plain' : 'text/html'));
        echo file_get_contents($file);
        return null;
    }
    $page = $is['page'];
    header('Content-Type: ' . (isset($page['type']) ? $page['type'] : 'text/html; charset=iso-8859-1'));
    $asked = htmlspecialchars((string) strtok(isset($_SERVER['REQUEST_URI']) ? (string) $_SERVER['REQUEST_URI'] : '/', '?'), ENT_QUOTES);
    echo str_replace('{address}', $asked, isset($page['text']) ? $page['text'] : "<!DOCTYPE HTML PUBLIC \"-//IETF//DTD HTML 2.0//EN\">\n<html><head>\n<title>404 Not Found</title>\n</head><body>\n<h1>Not Found</h1>\n<p>The requested URL was not found on this server.</p>\n</body></html>\n");
    return null;
});
if ($canticMazePage !== null) {
    require $canticMazePage;
}
