<?php
// Cantic Maze puts itself into this website with this file.
//
// Put it into your website's folder, the one with index.php in it, and go back to your private page. The rest goes on there by itself: the maze
// service has this file fetch the plugin and add the one line that loads it, looks whether your website is as it was, and puts everything back
// if it is not. In the end this file deletes itself. Where the plugin is in your website already, it is brought up to date, and your settings
// stay as they are.
//
// It does nothing for anybody else. Whoever asks it for something has to prove each time that they are the one this copy was made for, and
// after a week it does nothing at all. Your website's key is not in it: the service sends that along, and nobody on the way can read it.
//
// What it needs on the way lies in a folder beside it, cantic-maze-under-way: the new plugin, the one from before, and a note of what was changed
// in your files. That folder goes in the end as well.
//
// It says nothing that PHP 5.3 does not know, so that it can tell you on an old PHP as well what is in the way. And it does without most of what
// hosts like to switch off in PHP.

// The maze service fills this in when you download the file.
$maze = array('site' => '', 'secret' => '', 'service' => '', 'plugin' => '', 'sum' => '', 'until' => 0);

error_reporting(0);
function_exists('ini_set') && ini_set('display_errors', '0');
function_exists('set_time_limit') && set_time_limit(90);
// A step that has begun goes on to its end, whether or not somebody still waits for it.
function_exists('ignore_user_abort') && ignore_user_abort(true);
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

$asked = array();
$isGood = time() < $maze['until'];
$isService = $maze['secret'] !== '' && $isGood
    && preg_match('/^([a-z]{2,8}) ([0-9a-f]{32}) ([0-9a-f]{64})$/D', isset($_SERVER['HTTP_X_MAZE_SETUP']) ? $_SERVER['HTTP_X_MAZE_SETUP'] : '', $asked) === 1
    && maze_seal($maze, $asked[3]) === maze_seal($maze, maze_seal($maze, "$asked[1] $asked[2]"));
if (!$isService) {
    header('Content-Type: text/html; charset=utf-8');
    // From the third of these the service can tell what is the matter where somebody has the file of another website there, or an old one.
    echo '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="cantic-maze-setup" content="' . ($isGood ? 'ready ' : 'old ') . htmlspecialchars($maze['site'], ENT_QUOTES) . '"><title>Cantic Maze</title><body style="font:17px/1.5 system-ui,sans-serif;max-width:32em;margin:15vh auto;padding:0 1em">';
    echo $isGood ? '<p>This file is in the right place.</p><p>Go back to your private page: the rest goes on there by itself.</p>' : '<p>This file is too old to do anything.</p><p>Delete it, and get a new one from your private page.</p>';
    exit;
}

// Two steps at once would be in each other's way. Only taking everything back waits until the one before it has ended. Where the place that files are kept in
// knows nothing of locks, nobody is waited for.
$lock = false;
if ($asked[1] !== 'hello' && function_exists('flock')) {
    $lock = fopen(__FILE__, 'r+');
    $lock = $lock === false ? fopen(__FILE__, 'r') : $lock;
    $isTaken = 0;
    if ($lock !== false && !flock($lock, $asked[1] === 'off' ? LOCK_EX : LOCK_EX | LOCK_NB, $isTaken) && $isTaken) {
        maze_say($maze, $asked[2], array('trouble' => 'This is being done already.'));
    }
}
try {
    $said = maze_do($maze, $asked[1], $asked[2]);
} catch (Exception $error) {
    $said = array('trouble' => $error->getMessage());
} catch (Throwable $error) {
    $said = array('trouble' => 'PHP says: ' . $error->getMessage());
}
if ($asked[1] === 'done') {
    // Not every system deletes a file that somebody has open.
    $lock === false || fclose($lock);
    $said['gone'] = unlink(__FILE__);
}
maze_say($maze, $asked[2], $said);

/** What only somebody with the secret can make of a text. */
function maze_seal($maze, $text)
{
    return hash_hmac('sha256', $text, $maze['secret']);
}

/** Answers the service, with a proof that it is this file that does. Some hosts add something of their own to every page: so all of it stands in lines of its own. */
function maze_say($maze, $question, $said)
{
    $text = (string) json_encode($said, defined('JSON_INVALID_UTF8_SUBSTITUTE') ? JSON_INVALID_UTF8_SUBSTITUTE : 0);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'cantic-maze-setup ' . maze_seal($maze, "$question\n$text") . "\n$text\n";
    exit;
}

/** Does one step, and returns what there is to say of it. */
function maze_do($maze, $step, $question)
{
    switch ($step) {
        case 'hello':
            return array('php' => PHP_VERSION);
        case 'on':
            // Only who has the secret can read the key out of this.
            $sent = isset($_SERVER['HTTP_X_MAZE_KEY']) ? $_SERVER['HTTP_X_MAZE_KEY'] : '';
            if (preg_match('/^[0-9a-f]{64}$/D', $sent) !== 1) {
                throw new Exception('The key of your website did not arrive here.');
            }
            return maze_put_in($maze, 'cd_' . bin2hex(pack('H*', $sent) ^ pack('H*', maze_seal($maze, "key $question"))));
        case 'try':
            return maze_try();
        case 'missing':
        case 'plain':
            return maze_tell($step === 'plain');
        case 'off':
            return maze_end(false);
        case 'done':
            return maze_end(true);
    }
    throw new Exception('This file is older than the service. Get a new one from your private page.');
}

/** A place in the folder for what is needed on the way. */
function maze_aside($name = '')
{
    return dirname(__FILE__) . '/cantic-maze-under-way' . ($name === '' ? '' : "/$name");
}

/** Fetches the plugin, puts it into its folder with the website's key, and has the website load it. If something is in the way, everything stays as it was. */
function maze_put_in($maze, $key)
{
    if (PHP_VERSION_ID < 70400) {
        throw new Exception('Your website runs on PHP ' . PHP_VERSION . ', and Cantic Maze needs 7.4 or newer. At most hosts you choose the version in their control panel. See first whether your website is made for a newer one.');
    }
    foreach (array('base64_decode', 'debug_backtrace', 'fopen', 'header_register_callback', 'ob_start', 'parse_str', 'register_shutdown_function') as $name) {
        if (!function_exists($name)) {
            throw new Exception("Your host has switched off $name() in PHP, and Cantic Maze cannot do without it. Ask them to allow it.");
        }
    }
    if (!is_writable(dirname(__FILE__))) {
        throw new Exception('PHP may not write into your website\'s folder here, so this file cannot put the plugin there.');
    }
    // Whatever is left of the last time goes first.
    maze_end(true);
    if (file_exists(maze_aside())) {
        throw new Exception('Delete the folder ' . basename(maze_aside()) . ' in your website\'s folder, then try again. It is left of the last time, and PHP may not delete it.');
    }
    // Nothing is changed before it is here.
    $plugin = maze_fetch($maze['plugin']);
    if (hash('sha256', $plugin) !== $maze['sum']) {
        throw new Exception('What came as the plugin is not what it should be, so it was not used. Try it once more.');
    }
    try {
        return maze_put_there($maze, $key, $plugin);
    } catch (Exception $error) {
        $why = $error;
    } catch (Throwable $error) {
        $why = $error;
    }
    maze_end(false);
    throw $why;
}

/** The same, once the plugin has been fetched. */
function maze_put_there($maze, $key, $zip)
{
    $website = dirname(__FILE__);
    $new = maze_aside('new');
    maze_make(maze_aside());
    maze_unpack($zip, $new);
    maze_make($new);
    maze_make("$new/lib");
    $own = maze_names($new);
    // These are for a WordPress.
    foreach (array('cantic-maze.php', 'readme.txt', 'uninstall.php', 'updater.php', 'lib/WordPress.php') as $name) {
        unlink("$new/$name");
    }
    // What knows how to put the line in and how to take it out stays here, whatever becomes of the plugin's folder.
    foreach (array('Setup.php', 'Store.php') as $name) {
        maze_write(maze_aside($name), file_get_contents("$new/lib/$name"));
    }
    $class = maze_library();
    $there = $class::there($website);
    maze_look_for_others($there === null ? null : "$website/$there", $key);
    if ($there !== null && preg_match('~^(?:/|[A-Za-z]:)~', $there) === 1) {
        throw new Exception("Cantic Maze is in your website already, and lies outside of this folder: in $there. Bring it up to date the way it came there. With the command that is npx @cantic/maze@latest in your website's code, and then you put that live.");
    }
    maze_write("$new/site-key.php", "<?php\n// The key of this one website. It is a secret.\nreturn " . var_export(array('site' => $maze['site'], 'key' => $key, 'endpoint' => $maze['service']), true) . ";\n");
    // Nobody has any business in here but PHP itself, and a web server that is on its way to say no (missing.php).
    maze_write("$new/.htaccess", "<IfModule mod_rewrite.c>\nRewriteEngine On\nRewriteCond %{ENV:REDIRECT_STATUS} ^$\nRewriteRule .* - [R=404,L]\n</IfModule>\n");
    if ($there !== null) {
        // What is not the plugin's own goes along: what its owner has set, and what it has to remember.
        foreach (array_diff(maze_names("$website/$there"), $own, array('site-key.php', '.htaccess')) as $name) {
            maze_copy("$website/$there/$name", "$new/$name");
        }
    }
    $folder = $there === null ? 'cantic-maze-' . bin2hex(random_bytes(6)) : $there;
    $setup = new $class($website, "$website/$folder");
    $plan = $setup->plan();
    // Whatever happens from here on, it can be taken back.
    maze_note($folder, $plan['changes']);
    $setup->change($plan['changes']);
    if (($there !== null && !rename("$website/$folder", maze_aside('old'))) || !rename($new, "$website/$folder")) {
        throw new Exception("PHP could not put the plugin's folder in its place here.");
    }
    maze_anew("$website/$folder");
    return array('php' => PHP_VERSION, 'system' => $plan['system'], 'files' => $plan['files'], 'folder' => $folder, 'others' => $setup->others($plan['files']));
}

/**
 * Ends what is under way. If the plugin is to stay, only what was needed on the way goes. Otherwise everything is as it was before: the older version is
 * back, if there was one, and so is every file, to the letter. It does the same wherever the steps before it were cut short, and a second time it does no harm.
 */
function maze_end($isToStay)
{
    $isBack = false;
    $note = maze_noted();
    if ($note !== null) {
        list($folder, $changes) = $note;
        $at = dirname(__FILE__) . "/$folder";
        // The new one is in its place once it is not here any more.
        $isIn = !is_dir(maze_aside('new')) && is_dir($at);
        if (!$isIn || !$isToStay) {
            if (($isIn && !rename($at, maze_aside('new'))) || (is_dir(maze_aside('old')) && !is_dir($at) && !rename(maze_aside('old'), $at))) {
                throw new Exception("PHP could not take the folder $folder out again.");
            }
            maze_anew($at);
            $class = maze_library();
            $setup = new $class(dirname(__FILE__), $at);
            $stay = $setup->undo($changes);
            if ($stay !== array()) {
                throw new Exception('PHP could not put back what was in ' . implode(' and in ', $stay) . ' before.');
            }
            $isBack = is_file("$at/standalone.php");
            if (!$isBack) {
                $kept = include maze_aside('new/site-key.php');
                $class::forgetAll($at, isset($kept['key']) ? $kept['key'] : '');
            }
        }
        // Without the note, all the rest is only what is left lying about.
        unlink(maze_aside('note.php'));
    }
    maze_delete(maze_aside());
    return array('isBack' => $isBack, 'left' => file_exists(maze_aside()) ? basename(maze_aside()) : '');
}

/**
 * Some hosts do not let a website tell its web server anything, and answer every request with an error once it tries. So the two ways to do that are each tried
 * out in a folder of their own first, and the service asks for a page there.
 */
function maze_try()
{
    $class = maze_library();
    $said = array('says' => bin2hex(random_bytes(16)));
    foreach (array('at' => false, 'atPlain' => true) as $name => $isPlain) {
        $folder = maze_aside($isPlain ? 'try-plain' : 'try-if');
        maze_make($folder);
        maze_write("$folder/.htaccess", $class::linesForMissing('/' . basename(maze_aside()), $isPlain));
        maze_write("$folder/index.php", "<?php echo '$said[says]';\n");
        $said[$name] = '/' . basename(maze_aside()) . '/' . basename($folder) . '/index.php';
    }
    return $said;
}

/** Has the web server hand on to the plugin what is asked for and is not there. */
function maze_tell($isPlain)
{
    $note = maze_noted();
    if ($note === null) {
        throw new Exception('The plugin is not under way into your website any more. Begin again from your private page.');
    }
    list($folder, $changes) = $note;
    $class = maze_library();
    // The page that came so far for an address that is not there, as the service saw it.
    $page = isset($_SERVER['HTTP_X_MAZE_PAGE']) && function_exists('gzdecode') ? json_decode((string) gzdecode((string) base64_decode($_SERVER['HTTP_X_MAZE_PAGE'], true)), true) : null;
    $page = isset($page['text'], $page['type']) ? $page : null;
    $setup = new $class(dirname(__FILE__), dirname(__FILE__) . "/$folder");
    if (!$class::hasHtaccess()) {
        // Only its owner can tell this one. Once they have, that page is what the website goes on saying.
        $setup->keepNotFound(null, $page);
        return array('file' => '');
    }
    $plan = $setup->planForMissing($page, $isPlain);
    maze_note($folder, array_merge($changes, $plan['changes']));
    $setup->change($plan['changes']);
    return array('file' => $plan['file']);
}

/** What puts the line into a website, and takes it out again (lib/Setup.php). It returns the name of the class. */
function maze_library()
{
    require_once maze_aside('Setup.php');
    return 'Cantic\\Maze\\Setup';
}

/** Whether something is here already that the plugin would not get past: another copy that PHP itself loads first, or another key. $folder is the plugin's, if it is here. */
function maze_look_for_others($folder, $key)
{
    foreach (get_included_files() as $file) {
        if (basename($file) === 'standalone.php' && is_file(dirname($file) . '/lib/Maze.php') && ($folder === null || realpath(dirname($file)) !== realpath($folder))) {
            throw new Exception('PHP loads a copy of Cantic Maze before every page of your website already, from ' . dirname($file) . '. That is set as auto_prepend_file, in php.ini, .user.ini or your host\'s control panel. Take it out there, then try again.');
        }
    }
    $said = getenv('CANTIC_SITE_KEY');
    $said = trim($said === false && isset($_SERVER['CANTIC_SITE_KEY']) ? $_SERVER['CANTIC_SITE_KEY'] : (string) $said, " \t\r\n\"'");
    if (in_array(strtolower($said), array('off', 'false', '0', 'no'), true)) {
        throw new Exception("CANTIC_SITE_KEY is set to \"$said\" for your website, and that switches Cantic Maze off. Take the setting out, then try again.");
    }
    if ($said !== '' && $said !== $key && strncmp($said, 'cs_', 3) !== 0) {
        throw new Exception('CANTIC_SITE_KEY is set for your website, to another key than the one on your private page. Take the setting out, then try again: the right one is put in by itself.');
    }
    $set = $folder !== null && is_file("$folder/config.php") ? include "$folder/config.php" : array();
    if (isset($set['key']) && !in_array($set['key'], array('', $key), true)) {
        throw new Exception('In ' . basename($folder) . '/config.php there is another key than the one on your private page. Take the key out of that file, then try again: the right one is put in by itself.');
    }
}

/**
 * Notes what was changed in the website's files. They are in there as they were, and what is in some of them is secret: so PHP shows nothing of it, and nobody
 * else on this server may read it. There is always a whole note: the new one takes the old one's place in one go.
 */
function maze_note($folder, $changes)
{
    $next = maze_aside('next.php');
    $text = '<?php // ' . base64_encode(serialize(array($folder, $changes))) . "\n";
    if (file_put_contents($next, '') !== 0 || (function_exists('chmod') && !chmod($next, 0600)) || file_put_contents($next, $text) !== strlen($text) || !rename($next, maze_aside('note.php'))) {
        throw new Exception('PHP could not write everything here that it has to. Is there room left?');
    }
}

/** The note, or null where nothing was changed yet. It is read as a text: PHP would keep what was in it before. */
function maze_noted()
{
    $note = is_file(maze_aside('note.php')) ? unserialize((string) base64_decode(substr((string) file_get_contents(maze_aside('note.php')), strlen('<?php // ')))) : null;
    return is_array($note) ? $note : null;
}

/** Fetches the plugin over an encrypted connection. */
function maze_fetch($address)
{
    $said = false;
    $status = 0;
    $why = '';
    if (function_exists('curl_init') && function_exists('curl_exec')) {
        $call = curl_init($address);
        curl_setopt_array($call, array(CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 40, CURLOPT_USERAGENT => 'cantic-maze-setup'));
        $said = curl_exec($call);
        $status = (int) curl_getinfo($call, CURLINFO_HTTP_CODE);
        $why = curl_error($call);
    } elseif (($open = fopen($address, 'r', false, stream_context_create(array('http' => array('timeout' => 40, 'ignore_errors' => true, 'user_agent' => 'cantic-maze-setup'))))) !== false) {
        $about = stream_get_meta_data($open);
        $status = isset($about['wrapper_data'][0]) && preg_match('~^HTTP/\S+ (\d{3})~', $about['wrapper_data'][0], $is) === 1 ? (int) $is[1] : 0;
        $said = stream_get_contents($open);
        fclose($open);
    }
    if (!is_string($said) || $status !== 200) {
        $host = parse_url($address, PHP_URL_HOST);
        throw new Exception($status > 0 ? "$host answered with status $status. Try it once more." : "Your website cannot reach $host" . ($why === '' ? '' : " ($why)") . '. Ask your host to let PHP open other addresses: the plugin needs that too.');
    }
    return $said;
}

/** Unpacks the plugin into a folder. PHP opens a zip with one of two extensions, and has one of them nearly everywhere. */
function maze_unpack($zip, $into)
{
    $file = maze_aside('plugin.zip');
    maze_write($file, $zip);
    $isDone = false;
    if (class_exists('ZipArchive')) {
        $open = new ZipArchive();
        $isDone = $open->open($file) === true && $open->extractTo(maze_aside()) && $open->close();
    } elseif (class_exists('PharData')) {
        $open = new PharData($file);
        $isDone = $open->extractTo(maze_aside(), null, true);
    } else {
        throw new Exception('PHP cannot open a zip here. Ask your host to switch on its extension "zip".');
    }
    if (!$isDone || !is_file(maze_aside('cantic-maze/standalone.php')) || !rename(maze_aside('cantic-maze'), $into)) {
        throw new Exception('PHP could not unpack the plugin here. Is there room left?');
    }
}

/**
 * Makes a folder, if it is not there, and opens it to whoever has to get in. At some hosts what PHP makes is shut to all others, and the web server is one of
 * those. And where PHP is somebody else on the server than the website's owner, the owner could not delete the plugin: there its folders are as open as the
 * website's own.
 */
function maze_make($folder)
{
    if (!is_dir($folder) && !mkdir($folder, 0755)) {
        throw new Exception('PHP could not make a folder for the plugin here.');
    }
    $website = dirname(__FILE__);
    function_exists('chmod') && chmod($folder, fileowner($folder) === fileowner($website) ? 0755 : fileperms($website) & 0777 | 0700);
}

/** Writes a file that the web server may have to read. */
function maze_write($file, $text)
{
    if (file_put_contents($file, $text) !== strlen($text)) {
        throw new Exception('PHP could not write all of the plugin here. Is there room left?');
    }
    function_exists('chmod') && chmod($file, 0644);
}

/** What is in a folder, by its names. */
function maze_names($folder)
{
    $names = array();
    try {
        foreach (new DirectoryIterator($folder) as $entry) {
            if (!$entry->isDot()) {
                $names[] = $entry->getFilename();
            }
        }
    } catch (Exception $error) {
        // It is not there, or nobody may look into it.
    }
    return $names;
}

/** Copies a file, or a folder with all that is in it. Whoever may not read the one may not read the other. */
function maze_copy($from, $to)
{
    if (is_dir($from) ? !is_dir($to) && !mkdir($to, 0700) : !copy($from, $to)) {
        throw new Exception('PHP could not take ' . basename($from) . ' along, which lies in the plugin\'s folder. Is there room left, and may PHP read it?');
    }
    function_exists('chmod') && chmod($to, fileperms($from) & 0777);
    foreach (is_dir($from) ? maze_names($from) : array() as $name) {
        maze_copy("$from/$name", "$to/$name");
    }
}

/** Deletes a file, or a folder with all that is in it. Where something in there only leads to another place, that stays as it is. */
function maze_delete($at)
{
    if (is_link($at) || !is_dir($at)) {
        unlink($at);
        return;
    }
    foreach (maze_names($at) as $name) {
        maze_delete("$at/$name");
    }
    rmdir($at);
}

/**
 * Has PHP read a folder's files anew. What it keeps of them is good for some seconds otherwise, and at some hosts until PHP is started again:
 * the website would run on something of the old version and something of the new one.
 */
function maze_anew($folder)
{
    clearstatcache(true);
    foreach (array($folder, "$folder/lib") as $in) {
        foreach (maze_names($in) as $name) {
            if (substr($name, -4) === '.php' && function_exists('opcache_invalidate')) {
                opcache_invalidate("$in/$name", true);
            }
        }
    }
}
