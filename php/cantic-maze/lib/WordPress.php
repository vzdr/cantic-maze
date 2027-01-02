<?php
// The plugin inside WordPress: when it looks at a request, what it learns from whoever runs the website,
// what they see and press, and the lines for a command line.

namespace Cantic\Maze;

if (!defined('ABSPATH')) {
    exit;
}

/** What is WordPress's own in how a request is seen to. */
final class WordPressSite extends Site
{
    protected $refreshedElsewhere = true;
    protected $saysNothingThere = true;
    /** @var string|null WordPress says itself who signs in. As long as it says nothing, nobody tried to. */
    public $signingIn = 'none';

    /** WordPress says some things in the query of its front page that other websites say in the address. They count as what they are. */
    public function __construct(Maze $maze, Request $request)
    {
        parent::__construct($maze, $request);
        if ($request->query === '' || !in_array($request->path, [self::front(), self::front() . 'index.php'], true)) {
            return;
        }
        if (preg_match('~(?:^|&)rest_route=(?:/|%2F)([^&]*)~i', $request->query, $said) === 1) {
            // Without addresses that can be read, the query says which part of the REST API is asked for.
            $request->place = self::front() . rest_get_url_prefix() . '/' . rawurldecode($said[1]);
        } elseif ($request->method === 'POST') {
            // A payment service telling a shop of a payment: /?wc-api=..., /?edd-listener=IPN
            $request->place = '/' . substr(strtr($request->query, '=&', '//'), 0, 300);
        } elseif (preg_match('/(?:^|&)author=(\d{1,9})(?:&|$)/D', $request->query, $said) === 1 && get_option('permalink_structure') !== '') {
            // Which users there are is asked by their numbers, one after another. On a website whose own
            // links have names in them no visitor does that, whatever it is answered.
            $request->place = '/author/' . $said[1];
            $this->comesTo = 404;
        }
    }

    /** The address of this website's front page. */
    private static function front(): string
    {
        return rtrim((string) wp_parse_url(home_url(), PHP_URL_PATH), '/') . '/';
    }

    protected function firstPage(): string
    {
        return self::front();
    }

    /** What WordPress says in a query of its own accord: which page, which month, which category. It asks itself who may see what is named there. */
    protected function harmless(): array
    {
        $number = '/^\d{1,10}$/D';
        $word = '/^[A-Za-z0-9_-]{1,200}$/D';
        $its = [
            ['/^(?:p|page_id|attachment_id|cat|author|m|year|monthnum|day|w|cpage|replytocom|ver)$/D', $number],
            ['/^(?:name|pagename|category_name|tag|author_name|feed|orderby|order|post_type)$/D', $word],
            ['/^ver$/D', '/^[A-Za-z0-9.-]{1,40}$/D'],
        ];
        if (substr($this->request->path, -13) === '/wp-login.php') {
            array_push($its, ['/^action$/D', '/^(?:login|logout|lostpassword|retrievepassword|register|checkemail)$/D'], ['/^(?:reauth|loggedout|interim-login|checkemail|registration)$/D', '/^[a-z0-9]{1,12}$/D'], ['/^redirect_to$/D', $this->ownPlace()], ['/^wp_lang$/D', '/^[A-Za-z_]{2,12}$/D']);
        }
        if (substr($this->request->path, -12) === '/wp-cron.php') {
            $its[] = ['/^doing_wp_cron$/D', '/^[\d.]{0,40}$/D'];
        }
        // What WordPress's own part of its REST API takes, it looks at itself before it goes by it. And without
        // addresses that can be read, the query says which part of it is asked for.
        if ($this->isRest()) {
            $its[] = ['/^rest_route$/D', '~^/[A-Za-z0-9_/.-]{0,200}$~D'];
            if ($this->isCoreRest()) {
                array_push($its, ['/^(?:context|_fields|_embed|slug|status|type|include|exclude|categories|tags|parent|author|after|before|url|format|maxwidth)$/D', '~^(?!.*//.*//)[A-Za-z0-9_,.:/%-]{0,200}$~D']);
            }
        }
        return $its;
    }

    /** What WordPress takes off the end of an address, before it sends whoever asked for it on to what is left. */
    private const LEFT_OUT = ' |%20|!|%21|"|%22|\'|%27|\(|%28|\)|%29|,|%2C|\.|%2E|;|%3B|\{|%7B|\}|%7D|%E2%80%9C|%E2%80%9D';
    /** All of that at the end of an address. A row of it is gone over once, and not again from each letter of it. */
    private const AT_THE_END = '/(?<!' . self::LEFT_OUT . ')(?:' . self::LEFT_OUT . ')++$/D';

    protected function workOut(): void
    {
        parent::workOut();
        // WordPress wants to see whether cookies come back at all, and gives everybody this one who signs in.
        if (preg_match('/(?:^|;\s*)wordpress_test_cookie=WP(?:%20|\+| )Cookie(?:%20|\+| )check(?:;|$)/', $this->request->headers['cookie'] ?? '') === 1) {
            $this->cookiesToo = 'wordpress_test_cookie=WP%20Cookie%20check';
        }
        // phpcs:ignore WordPress.Security.ValidatedSanitizedInput, WordPress.Security.NonceVerification -- nothing is done by it: what was asked for is taken out of the request of somebody who was shut out
        if (preg_match('~/admin-(?:ajax|post)\.php$~D', $this->path) === 1 && is_string($action = $_POST['action'] ?? $_GET['action'] ?? null) && $action !== '') {
            // What may be done here is a plugin's, and by its name nobody can tell what it does. The one it is asked for is none.
            $this->search = 'action=' . $this->maze->madeUpFor($action);
        }
        $rest = (string) preg_replace(self::AT_THE_END, '', $this->request->path);
        if ($this->names !== [] && $rest !== $this->request->path && in_array($this->request->method, ['GET', 'HEAD'], true)) {
            $place = Held::placeOf($rest, $this->maze->view()->links(), [$this->maze, 'madeUpFor']);
            $query = Held::harmlessPart($this->request->query, $place['plain'], $this->maze->view()->links(), $this->harmless());
            $this->how += $place['names'] === [] ? ['to' => $rest . ($query === '' ? '' : "?$query")] : [];
        }
    }

    /** What WordPress has to be told for it to answer a held visitor as it answers a stranger, by itself and in its own words. */
    protected function arrange(array $how): void
    {
        if ($how !== []) {
            $this->keepOutOfCaches();
        }
        if (isset($how['to'])) {
            // It sends everybody on who asked for an address with one letter too many at its end.
            add_action('template_redirect', Plugin::safely(static function () use ($how): void {
                if (is_404() && has_action('template_redirect', 'redirect_canonical') !== false) {
                    $home = (array) wp_parse_url(home_url());
                    wp_redirect("{$home['scheme']}://{$home['host']}" . (isset($home['port']) ? ":{$home['port']}" : '') . $how['to'], 301); // phpcs:ignore WordPress.Security.SafeRedirect.wp_redirect_wp_redirect -- to an address of this very website, with nothing in it that is not plain
                    exit;
                }
            }), 9);
        }
        if (isset($how['method'])) {
            $this->asksRest($how['method']);
        }
        if (isset($how['post'])) {
            $this->comments($how['post']);
        }
        if (isset($how['sent'])) {
            // Somebody who sends something is not sent on to where the page would rather be read.
            add_action('template_redirect', Plugin::safely(static function (): void {
                remove_action('template_redirect', 'redirect_canonical');
            }), 0);
        }
        if (isset($how['untried'])) {
            // A password is not tried where it cannot be right anyway.
            add_filter('wp_authenticate_user', Plugin::safely(static function ($user) {
                if ($user instanceof \WP_User) {
                    $user = clone $user;
                    $user->data = clone $user->data;
                    $user->data->user_pass = '*';
                }
                return $user;
            }), PHP_INT_MAX);
            add_action('login_init', Plugin::safely(static function (): void {
                remove_all_actions('wp_login_failed');
            }), PHP_INT_MAX);
        }
    }

    /** What an address of this very website looks like, with nothing in it that could be more. */
    private function ownPlace(): string
    {
        return '~^(?:https?://' . preg_quote((string) wp_parse_url(home_url(), PHP_URL_HOST), '~') . '(?::\d{1,5})?)?/(?!/)[A-Za-z0-9_./-]{0,200}$~D';
    }

    /** Whether a request is for WordPress's REST API, and whether for the part of it that is WordPress's own: that tells nobody what is not public. */
    private function isRest(): bool
    {
        return preg_match('~/' . preg_quote(rest_get_url_prefix(), '~') . '(?:/|$)~D', $this->request->path) === 1 || strpos($this->request->query, 'rest_route=') !== false;
    }

    private function isCoreRest(): bool
    {
        return preg_match('~(?:^|/)(?:wp/v2|oembed/1\.0)(?:/|$)~D', $this->request->path) === 1 || preg_match('~(?:^|&)rest_route=(?:/|%2F)(?:wp(?:/|%2F)v2|oembed(?:/|%2F)1\.0)(?:/|%2F|&|$)~iD', $this->request->query) === 1;
    }

    protected function isApi(): bool
    {
        return ($this->isRest() && !$this->isCoreRest()) || parent::isApi();
    }

    /** What WordPress tells everybody on purpose: what was published here. Who writes here, and whatever a plugin keeps in the same place, is looked at like anything else. */
    private const PUBLISHED = '~/(?:oembed/1\.0|wp/v2/(?:posts|pages|media|comments|categories|tags|search|types|taxonomies|statuses))(?:/|$)~D';

    /** WordPress and its plugins say something in many places, and some close every buffer before they do. Each time this one is put in place again. */
    protected function showFirst(bool $isSample): void
    {
        if (preg_match(self::PUBLISHED, $this->request->place) === 1) {
            return;
        }
        parent::showFirst($isSample);
        foreach (['init', 'wp_loaded', 'template_redirect', 'rest_api_init'] as $moment) {
            add_action($moment, Plugin::safely([$this->outgoing, 'start']), 0, 0);
        }
        add_filter('rest_pre_serve_request', Plugin::safely(function ($served) {
            $this->outgoing->start();
            return $served;
        }), PHP_INT_MAX);
    }

    /**
     * WordPress closes every buffer at its end, and there are plugins that say something after that. Others
     * close them all before they hand out a file, and end there. Each time this one is put in place again.
     */
    protected function lookThrough(Outcome $outcome): void
    {
        parent::lookThrough($outcome);
        foreach (['init', 'wp_loaded', 'template_redirect', 'rest_api_init'] as $moment) {
            add_action($moment, Plugin::safely([$this->look, 'again']), 0, 0);
        }
        add_action('shutdown', Plugin::safely([$this->look, 'websiteIsDone']), 2, 0);
    }

    /**
     * Turns away what would have changed something. WordPress says no itself, in its own words: nothing that
     * was sent is there any more by the time it looks. A sign-in is given a password that cannot be right,
     * and what else is sent is taken for somebody who only opens the page.
     */
    protected function refuse(Outcome $outcome): void
    {
        $this->workOut();
        $this->keepOutOfCaches();
        [$path, $method, $this->for] = [$this->path, $this->request->method, 'sent'];
        if ($method === 'POST' && substr($path, -13) === '/wp-login.php' && preg_match('/(?:^|&)action=(?!login(?:&|$))/', $this->request->query) !== 1) {
            $this->signsInWrongly($outcome);
        } elseif ($method === 'POST' && substr($path, -11) === '/xmlrpc.php') {
            $this->leaveOutQuery();
            // What it asks for is asked with nothing it wrote: WordPress says to it what it says to anybody whose password is wrong.
            $this->askBeside($outcome, 'POST', ['content-type' => 'text/xml'] + $this->strangers(), Held::wrongCall((string) @file_get_contents('php://input', false, null, 0, 65536), static function (): string {
                return bin2hex(random_bytes(7));
            }));
        } elseif ($method === 'POST' && substr($path, -21) === '/wp-comments-post.php') {
            $this->leaveOutQuery();
            // phpcs:ignore WordPress.Security.ValidatedSanitizedInput, WordPress.Security.NonceVerification -- made a number at once, and only looked up
            $this->how = ['post' => (int) (is_scalar($_POST['comment_post_ID'] ?? null) ? $_POST['comment_post_ID'] : 0)];
            // To anything but a POST it says so before it even looks whether there is a plugin. This one has nothing in it.
            $this->askBeside($outcome, 'POST', ['content-type' => 'application/x-www-form-urlencoded'] + $this->strangers());
        } else {
            $this->isRest() || $this->leaveOutQuery();
            $this->how = $this->isRest() ? ['method' => $method] : ['sent' => true];
            if ($this->isRest()) {
                // What is kept of this address is what is said to somebody who reads it. A script that wants no page like that says so.
                $this->search .= ($this->search === '' ? '' : '&') . '_=' . random_int(1700000000, 1999999999) . '000';
            }
            $this->askBeside($outcome, 'GET', $this->strangers());
        }
        // On this host the website cannot be asked beside a request. This one it does not get to see.
        $this->answer($this->plainNo($outcome));
    }

    /** What stands in the query of something that is sent says what to do with it. It is left out, but for what WordPress itself goes by there. */
    private function leaveOutQuery(): void
    {
        $this->search = preg_match('~/(?:wp-login|admin-ajax|admin-post)\.php$~D', $this->path) === 1 ? $this->search : '';
    }

    /**
     * How a wrong sign-in looks depends on this website, and on what else is installed on it. So WordPress is
     * given one: the name that was sent, and a made-up password. After a few of them it does no more
     * work for that than for any page, and nobody counts them.
     */
    private function signsInWrongly(Outcome $outcome): void
    {
        $fields = [];
        foreach (['log' => '/^[A-Za-z0-9 _.@+-]{0,60}$/D', 'pwd' => '/^$/D', 'redirect_to' => $this->ownPlace(), 'rememberme' => '/^\w{1,12}$/D', 'testcookie' => '/^1$/D', 'wp-submit' => '/^[\p{L} -]{1,40}$/uD', 'interim-login' => '/^1$/D'] as $name => $looks) {
            // phpcs:ignore WordPress.Security.ValidatedSanitizedInput, WordPress.Security.NonceVerification -- only whether it is there
            if (!is_string($_POST[$name] ?? null)) {
                continue;
            }
            // phpcs:ignore WordPress.Security.ValidatedSanitizedInput, WordPress.Security.NonceVerification -- what does not look like it should is left out in the next line, and none of it is acted upon here: this is somebody who was shut out
            $said = (string) wp_unslash($_POST[$name]);
            $fields[$name] = preg_match($looks, $said) === 1 ? $said : (['log' => 'user', 'pwd' => bin2hex(random_bytes(7))][$name] ?? '');
        }
        $this->how = $this->maze->view()->mayAskWrongly($this->maze->visitor(), $this->path) ? [] : ['untried' => true];
        $this->askBeside($outcome, 'POST', ['content-type' => 'application/x-www-form-urlencoded'] + $this->strangers(), http_build_query($fields));
    }

    /** WordPress's REST API says itself who may do what. It is asked, and nothing is done, whatever it says. */
    private function asksRest(string $method): void
    {
        // Only the API hears of it that something was to be done. Everything else sees somebody who reads.
        add_action('parse_request', Plugin::safely(static function () use ($method): void {
            $_SERVER['REQUEST_METHOD'] = $method;
        }), 9);
        // This one stands without a net on purpose: where it fails nothing may be done either.
        add_filter('rest_dispatch_request', static function () {
            return new \WP_Error('rest_forbidden', __('Sorry, you are not allowed to do that.', 'default'), ['status' => 401]); // phpcs:ignore WordPress.WP.I18n.TextDomainMismatch -- WordPress's own words, in WordPress's own translation
        }, PHP_INT_MAX);
    }

    /** A comment is turned away with one of WordPress's own reasons: it is closed, or it takes somebody who is signed in, or they come too fast. */
    private function comments(int $post): void
    {
        add_action('init', Plugin::safely(static function () use ($post): void {
            if (get_post($post) === null) {
                return; // WordPress says nothing to that.
            }
            // phpcs:disable WordPress.WP.I18n.TextDomainMismatch -- WordPress's own words, in WordPress's own translation
            [$said, $status] = !comments_open($post) ? [__('Sorry, comments are closed for this item.', 'default'), 403] : (get_option('comment_registration') ? [__('Sorry, you must be logged in to comment.', 'default'), 403] : [__('You are posting comments too quickly. Slow down.', 'default'), 429]);
            wp_die('<p>' . esc_html($said) . '</p>', esc_html__('Comment Submission Failure', 'default'), ['response' => (int) $status, 'back_link' => true]);
            // phpcs:enable
        }), PHP_INT_MAX);
    }

    /** What WordPress says where there is nothing: in its REST API in a few words, and everywhere else with this website's own page. */
    protected function nothingAt(): array
    {
        if (!$this->isRest()) {
            return parent::nothingAt();
        }
        return [[['Content-Type', 'application/json; charset=UTF-8']], (string) wp_json_encode(['code' => 'rest_no_route', 'message' => __('No route was found matching the URL and request method.', 'default'), 'data' => ['status' => 404]])]; // phpcs:ignore WordPress.WP.I18n.TextDomainMismatch -- WordPress's own words, in WordPress's own translation
    }

    protected function inItsWords(int $status, string $type, ?Outcome $outcome): array
    {
        if (!$this->isRest()) {
            return parent::inItsWords($status, $type, $outcome);
        }
        // Where it is WordPress's API says with every answer.
        $this->sayInstead(401, [['Content-Type', 'application/json; charset=UTF-8'], ['Link', '<' . esc_url_raw(get_rest_url()) . '>; rel="https://api.w.org/"']]);
        $this->for === 'shown' && $this->keepToItself();
        return [false, (string) wp_json_encode(['code' => 'rest_forbidden', 'message' => __('Sorry, you are not allowed to do that.', 'default'), 'data' => ['status' => 401]])]; // phpcs:ignore WordPress.WP.I18n.TextDomainMismatch -- WordPress's own words, in WordPress's own translation
    }

    /** WordPress says itself who is signed in, once it has looked. */
    protected function isSignedIn(): bool
    {
        return did_action('set_current_user') > 0 && is_user_logged_in();
    }

    /** At an address WordPress has nothing at: the maze's, or left as it is. */
    public function nothingThere(): void
    {
        $outcome = $this->maze->nothingThere($this->request);
        if ($outcome !== null) {
            $this->keepOutOfCaches();
            $this->answer($outcome);
        }
    }
}

final class Plugin
{
    private const OPTION = 'cantic_maze';
    private const REFRESH = 'cantic_maze_refresh';
    /** Where the made-up visitors come from that are shown to the owner (play): addresses that are nobody's. */
    private const PLAYED_FROM = ['203.0.113.77', '203.0.113.78'];
    /** @var string The plugin's main file. */
    private static $file = '';
    /** @var array<string, mixed> */
    private $settings;
    /** @var Files */
    private $store;
    /** @var Maze */
    private $maze;
    /** @var WordPressSite|null */
    private $site = null;

    public static function start(string $file): void
    {
        self::$file = $file;
        $plugin = new self();
        register_activation_hook($file, self::safely([$plugin, 'activate']));
        register_deactivation_hook($file, self::safely([self::class, 'deactivate']));
        try {
            $plugin->load();
            $plugin->hook();
            $plugin->see();
        } catch (\Throwable $error) {
            // Whatever goes wrong here, the website must keep working.
        }
    }

    // ---- what it goes by

    private function load(): void
    {
        $kept = get_option(self::OPTION);
        $this->settings = (isset($kept['key']) ? $kept : self::firstSettings()) + ['connected' => false, 'endpoint' => '', 'owner' => '', 'had' => null, 'taken' => '', 'secret' => '', 'hosts' => [], 'learnedAt' => 0, 'hunt' => 'on', 'never' => '', 'public' => [], 'log' => false, 'pardoned' => 0, 'seen' => false];
        // Until version 0.7.2 there was one word of what stands in front of the website, and until 0.7.1 no secret.
        $this->settings += ['fronts' => empty($this->settings['front']) ? [] : [$this->settings['front'] => [intdiv(time(), DAY_IN_SECONDS)]]];
        $this->settings['secret'] === '' ? $this->save(['secret' => bin2hex(random_bytes(24))]) : $this->make();
    }

    /**
     * A key of the website's own, and a folder whose name nobody can guess. Only what the database has
     * really kept is gone by: otherwise there would be another folder with every page. It is asked
     * itself first, because a cache that has lost the settings says the same as one that never had them.
     */
    private static function firstSettings(): array
    {
        global $wpdb;
        $kept = maybe_unserialize($wpdb->get_var($wpdb->prepare("SELECT option_value FROM $wpdb->options WHERE option_name = %s", self::OPTION))); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- past the cache, on purpose
        if (isset($kept['key'])) {
            return $kept;
        }
        $first = ['key' => 'own_' . bin2hex(random_bytes(24)), 'folder' => 'cache-' . bin2hex(random_bytes(12)), 'secret' => bin2hex(random_bytes(24)), 'since' => time()];
        if (!update_option(self::OPTION, $first, true)) {
            throw new \RuntimeException('the settings cannot be kept');
        }
        return $first;
    }

    private function make(): void
    {
        $this->store = new Files(Files::inWordPress($this->settings['folder']));
        $this->maze = new Maze($this->store, [
            'key' => $this->settings['key'],
            'connected' => $this->settings['connected'],
            'endpoint' => $this->settings['endpoint'],
            'kind' => 'wordpress',
            'api' => ['/' . rest_get_url_prefix() . '/'],
            // WordPress itself may lie in another one than its pages.
            'folders' => array_filter(array_unique(array_map(static function (string $address): string {
                return rtrim((string) wp_parse_url($address, PHP_URL_PATH), '/');
            }, [home_url(), site_url()])), 'strlen'),
            // "on" is what stands here when nobody chose anything. With the maze on it is chosen on the private page.
            'hunt' => ['watch' => 'watch', 'off' => false][$this->settings['hunt']] ?? null,
            'never' => array_filter(array_map('trim', explode("\n", (string) $this->settings['never']))),
            'scanners' => defined('CANTIC_SCANNERS') ? array_map('trim', explode(',', (string) CANTIC_SCANNERS)) : [],
            'tripwires' => defined('CANTIC_TRIPWIRES') ? array_map('trim', explode(',', (string) CANTIC_TRIPWIRES)) : [],
            'isAttacker' => static function () {
                /** Says whether code of the owner's takes whoever asks for an attacker, or 'always' (Maze). It is asked as soon as this plugin is loaded, so it belongs into wp-content/mu-plugins. */
                return apply_filters('cantic_maze_is_attacker', false);
            },
            'open' => $this->settings['public'],
            'isSignIn' => static function (Request $request): bool {
                // On its own page for that, and in the forms of a shop that is made with WooCommerce.
                $sent = $request->form()[0] ?? [];
                $isItsOwn = basename($request->path) === 'wp-login.php' && isset($sent['log'], $sent['pwd']) && in_array($sent['action'] ?? $_GET['action'] ?? 'login', ['', 'login'], true); // phpcs:ignore WordPress.Security.NonceVerification -- it is only asked for what this is a form
                return $isItsOwn || isset($sent['woocommerce-login-nonce'], $sent['username'], $sent['password']);
            },
            'isSignedIn' => static function (): bool {
                return function_exists('wp_validate_auth_cookie') && wp_validate_auth_cookie('', 'logged_in') !== false;
            },
            'signedInSince' => static function (): ?int {
                // WordPress writes down itself when each sign-in was, and says so of one that is right.
                static $since = false;
                if ($since === false && function_exists('wp_validate_auth_cookie')) {
                    $user = wp_validate_auth_cookie('', 'logged_in');
                    $session = $user ? \WP_Session_Tokens::get_instance((int) $user)->get((string) (wp_parse_auth_cookie('', 'logged_in')['token'] ?? '')) : null;
                    $since = isset($session['login']) ? (int) $session['login'] : null;
                }
                return $since ?: null;
            },
            'signIns' => array_map('constant', array_filter(['LOGGED_IN_COOKIE', 'AUTH_COOKIE', 'SECURE_AUTH_COOKIE'], 'defined')),
            'signedInAs' => static function (): string {
                return function_exists('wp_validate_auth_cookie') ? (string) (wp_validate_auth_cookie('', 'logged_in') ?: '') : '';
            },
            'proxies' => defined('CANTIC_TRUST_PROXY') ? (int) CANTIC_TRUST_PROXY : 0,
            // What the owner says goes before what their pages have shown.
            'front' => defined('CANTIC_TRUST_PROXY') ? '' : Visitors::frontFrom($this->settings['fronts']),
            // phpcs:ignore WordPress.Security.ValidatedSanitizedInput, WordPress.Security.NonceVerification -- this server's own address, which nobody sends
            'itself' => (string) ($_SERVER['SERVER_ADDR'] ?? ''),
            'hostsHeaders' => $this->settings['hosts'],
            'ownersMark' => self::ownersMark(),
            'ownersSecret' => $this->settings['secret'],
            'ownersWorkAt' => ['/wp-admin/', '/' . rest_get_url_prefix() . '/', '?rest_route='],
            'pardonedAt' => $this->settings['pardoned'],
            'log' => $this->settings['log'] ? 'error_log' : null,
            'send' => [self::class, 'send'],
            // WordPress asks without cURL where one of these is switched off, and then there is nothing to be set.
            'line' => function_exists('curl_init') && function_exists('curl_exec') ? [self::class, 'line'] : null,
        ]);
    }

    /** What somebody may do who has a hand in the website: write in it. Where anybody can sign up as such a one, it takes more: to change what others wrote. */
    private static function worksHere(): string
    {
        $newcomer = get_option('users_can_register') ? get_role((string) get_option('default_role')) : null;
        return $newcomer !== null && $newcomer->has_cap('edit_posts') ? 'edit_others_posts' : 'edit_posts';
    }

    /** What the cookie of whoever works here is called. In a network of websites each has its own: who works on one may be a stranger on the next. */
    private static function ownersMark(): string
    {
        return 'cantic_owner' . (is_multisite() ? '_' . get_current_blog_id() : '');
    }

    private function save(array $changes): void
    {
        $this->settings = $changes + $this->settings;
        update_option(self::OPTION, $this->settings, true);
        $this->make();
    }

    /** Asks the maze service something the plugin's core has no part in: signing up, and how it stands. */
    private function askService(string $method, string $address, string $key, ?string $body = null, int $seconds = 20): ?array
    {
        if ($this->settings['log']) {
            error_log(rtrim("Cantic Maze sends $method " . wp_parse_url($address, PHP_URL_PATH) . ' ' . $body)); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- the owner has asked for it
        }
        return self::send($method, $address, ($key === '' ? [] : ['Authorization' => "Bearer $key"]) + ($body === null ? [] : ['Content-Type' => 'application/json']), $body, $seconds, true);
    }

    public static function send(string $method, string $address, array $headers, ?string $body, int $seconds, bool $wait): ?array
    {
        $answer = wp_remote_request($address, ['method' => $method, 'headers' => $headers, 'body' => $body, 'timeout' => $seconds, 'blocking' => $wait, 'redirection' => 0, 'user-agent' => 'CanticMaze-WordPress/' . Maze::VERSION]);
        if (is_wp_error($answer)) {
            return null;
        }
        return $wait ? ['status' => (int) wp_remote_retrieve_response_code($answer), 'body' => wp_remote_retrieve_body($answer)] : ['status' => 202, 'body' => ''];
    }

    /**
     * Sends a request with settings of cURL's: with it this website asks itself something, on its own machine. What it says is handed on piece by piece while it comes (Beside.php), so there is nothing
     * left that WordPress could give back.
     */
    public static function line(array $how): void
    {
        $tell = static function ($line, $asked) use (&$tell, $how): void {
            if (isset($asked['cantic_maze'])) {
                remove_action('http_api_curl', $tell, PHP_INT_MAX);
                curl_setopt_array($line, $how); // phpcs:ignore WordPress.WP.AlternativeFunctions.curl_curl_setopt_array -- this hook is there for that
            }
        };
        add_action('http_api_curl', $tell, PHP_INT_MAX, 2);
        // Where it goes stands in the settings. This is the address at which WordPress lets a website ask itself, whatever else it is told to keep away from.
        wp_remote_request((string) get_option('siteurl'), ['timeout' => $how[CURLOPT_TIMEOUT], 'redirection' => 0, 'blocking' => false, 'sslverify' => false, 'cantic_maze' => true]);
        remove_action('http_api_curl', $tell, PHP_INT_MAX);
    }

    // ---- what it sees to

    /** Looks at this request, before WordPress works out who is asking. */
    private function see(): void
    {
        if (PHP_SAPI === 'cli' || !isset($_SERVER['REQUEST_METHOD']) || self::isOff() || wp_installing() || !$this->store->ready()) {
            return;
        }
        $request = Request::now();
        // The owner is having it shown to them (play): a made-up visitor, from an address that is nobody's.
        foreach (isset($request->headers['x-decoy-play']) ? self::PLAYED_FROM : [] as $which => $from) {
            if (hash_equals($this->maze->token("play $which"), $request->headers['x-decoy-play'])) {
                $request->playedAs = $from;
                // Something in front of WordPress may answer before it is asked: then this is not written.
                $this->store->put('came', [true], 300);
            }
        }
        if (isset($request->headers['x-decoy-host']) && hash_equals($this->maze->token('ask'), $request->headers['x-decoy-ask'] ?? '')) {
            $this->learnHosts($request);
            return;
        }
        $this->site = new WordPressSite($this->maze, $request);
        if (defined('LOGGED_IN_COOKIE') && isset($_COOKIE[LOGGED_IN_COOKIE]) && did_action('plugins_loaded') === 0 && ($this->maze->awaitsWord($request) || $this->maze->awaitsWhose($request))) {
            // Somebody is held beside a colleague, say, who has the same browser. Whether they are signed in, and since when, WordPress can say once all plugins are there.
            add_action('plugins_loaded', self::safely([$this->site, 'begin']), PHP_INT_MIN);
            return;
        }
        $this->site->begin();
    }

    /** Whether a line in wp-config.php switches all of it off. Its settings page is still there, and says so. */
    private static function isOff(): bool
    {
        return defined('CANTIC_MAZE_OFF') && CANTIC_MAZE_OFF;
    }

    private function hook(): void
    {
        add_filter('cron_schedules', self::safely(static function ($schedules) {
            return $schedules + ['cantic_maze' => ['interval' => 300, 'display' => 'Every five minutes (Cantic Maze)']];
        }));
        if (!self::isOff()) {
            add_action('template_redirect', self::safely(function (): void {
                if ($this->site !== null && is_404()) {
                    $this->site->nothingThere();
                }
            }), 0);
            add_filter('robots_txt', self::safely(function ($text) {
                return $this->maze->robots((string) $text);
            }), 99);
            $this->hearOfSignIns();
            add_action(self::REFRESH, self::safely(function (): void {
                $this->store->tidy();
                self::hideFiles();
                $this->learnFromItself();
                $this->maze->begins();
                if ($this->settings['connected']) {
                    $this->maze->refresh();
                }
            }));
        }
        $this->hearOfLeavers();
        if (defined('WP_CLI') && WP_CLI) {
            $this->commands();
        }
        if (is_admin()) {
            add_action('admin_init', self::safely(function (): void {
                $this->knowOwner();
                if (!wp_doing_ajax()) {
                    $this->settle();
                    $this->privacyWords();
                }
            }));
            add_action('admin_menu', self::safely(function (): void {
                add_options_page('Cantic Maze', 'Cantic Maze', 'manage_options', 'cantic-maze', self::safely([$this, 'page']));
            }));
            add_action('admin_notices', self::safely([$this, 'notice']));
            add_action('admin_post_cantic_maze', function (): void {
                try {
                    $this->act();
                } catch (\Throwable $error) {
                    // Whoever pressed a button is told, and not left with an empty page.
                    set_transient('cantic_maze_why', __('That didn\'t work. Your website isn\'t affected. Please try again, and write to team@cantic.ai if it happens again.', 'cantic-maze'), 5 * MINUTE_IN_SECONDS);
                    wp_safe_redirect(admin_url('options-general.php?page=cantic-maze&said=failed'));
                    exit;
                }
            });
            add_filter('plugin_action_links_' . plugin_basename(self::$file), self::safely(function ($links) {
                return array_merge(['<a href="' . esc_url($this->pageUrl()) . '">' . esc_html__('Settings', 'cantic-maze') . '</a>'], (array) $links);
            }));
        }
    }

    /**
     * A wrong sign-in is answered with a page like any other: WordPress says in this way what it was. An
     * app that goes on trying an old password is no guesser, so which one it was is remembered for ten
     * minutes, by a few letters that only this website can make and nobody can read a password from.
     */
    private function hearOfSignIns(): void
    {
        [$which, $whose] = ['', ''];
        $inBrief = function (string $what): string {
            return substr(hash_hmac('sha256', $what, $this->settings['secret']), 0, 8);
        };
        add_filter('authenticate', self::safely(static function ($user, $name = '', $password = '') use (&$which, &$whose, $inBrief) {
            [$which, $whose] = is_string($name) && is_string($password) ? [$inBrief("sign-in\n$name\n$password"), trim($name) === '' ? '' : $inBrief("name\n" . strtolower(trim($name)))] : ['', ''];
            return $user;
        }), PHP_INT_MAX, 3);
        add_action('wp_login_failed', self::safely(function () use (&$which, &$whose): void {
            if ($this->site !== null) {
                [$this->site->signingIn, $this->site->wrongSignIn, $this->site->wrongFor] = ['wrong', $which, $whose];
            }
        }));
        add_action('wp_login', self::safely(function (): void {
            if ($this->site !== null) {
                [$this->site->signingIn, $this->site->wrongSignIn] = ['right', ''];
            }
        }));
    }

    /** Somebody who worked here does so no longer: every mark given until now is worth nothing. Whoever still does gets another one with the next page. */
    private function hearOfLeavers(): void
    {
        $renew = static function (): void {
            // In a network of websites this may be about another one than the one that was asked for.
            $kept = get_option(self::OPTION);
            if (isset($kept['key'])) {
                update_option(self::OPTION, ['secret' => bin2hex(random_bytes(24))] + $kept, true);
            }
        };
        $worked = static function ($roles): bool {
            foreach ((array) $roles as $role) {
                $role = get_role((string) $role);
                if ($role !== null && $role->has_cap(self::worksHere())) {
                    return true;
                }
            }
            return false;
        };
        foreach (['delete_user', 'remove_user_from_blog'] as $leaving) {
            add_action($leaving, self::safely(static function ($user) use ($renew): void {
                if (user_can((int) $user, self::worksHere())) {
                    $renew();
                }
            }));
        }
        add_action('set_user_role', self::safely(static function ($user, $role, $before = []) use ($renew, $worked): void {
            if ($worked($before) && !$worked($role)) {
                $renew();
            }
        }), 10, 3);
        add_action('remove_user_role', self::safely(static function ($user, $role) use ($renew, $worked): void {
            if ($worked($role)) {
                $renew();
            }
        }), 10, 2);
    }

    /** A hook that does no harm when something in it goes wrong: the website must keep working. What a filter was given goes on as it came. */
    public static function safely(callable $task): callable
    {
        return static function (...$given) use ($task) {
            try {
                return $task(...$given);
            } catch (\Throwable $error) {
                return $given[0] ?? null;
            }
        };
    }

    public function activate(): void
    {
        $this->load();
        $this->store->ready();
        $this->settle();
    }

    /** What has to be there once it was activated, and again after every update of its files. */
    private function settle(): void
    {
        if (!wp_next_scheduled(self::REFRESH)) {
            wp_schedule_event(time() + 60, 'cantic_maze', self::REFRESH);
        }
        self::hideFiles();
        $this->learnFromOwner();
        $this->takeKey();
    }

    /** That this plugin is here is for nobody to see. A copy from wordpress.org has no file that sees to it. */
    private static function hideFiles(): void
    {
        if (class_exists(Updater::class, false)) {
            Updater::hide();
        }
    }

    /**
     * Gives the browser of somebody who works on this website, and is signed in here, a mark that says so.
     * Whoever writes a page may write script into it, and whoever has just put in a plugin like this one
     * tries it out. Neither must find themselves shut out of their own website.
     */
    private function knowOwner(): void
    {
        if (PHP_SAPI === 'cli' || headers_sent() || $this->settings['secret'] === '' || !current_user_can(self::worksHere())) {
            return;
        }
        $since = $this->maze->ownerSince(Request::now()->headers);
        if ($since === null || $since < time() - DAY_IN_SECONDS) {
            setcookie(self::ownersMark(), $this->maze->ownersMark(), ['expires' => time() + Maze::OWNERS_FOR, 'path' => COOKIEPATH ?: '/', 'domain' => (string) COOKIE_DOMAIN, 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Lax']);
        }
    }

    /**
     * What a website with this plugin may want to say in its privacy policy: WordPress offers it to the owner there. It says what is written down (Store::put
     * and Store::change), of whom and for how long, the way the plugin is set now, so that it can be published as it is.
     */
    private function privacyWords(): void
    {
        if (!function_exists('wp_add_privacy_policy_content')) {
            return;
        }
        [$looks, $sends, $words] = [!self::isOff() && $this->settings['hunt'] !== 'off', !self::isOff() && $this->settings['connected'], []];
        if ($looks) {
            $words = [
                __('To keep attackers out, this website checks each request on its own server: the address that is asked for, what is sent, and what the browser or program says about itself.', 'cantic-maze'),
                __('About visitors who only read its pages, nothing is written down by which they could be recognised. A note is made in three cases: when the website turns a request away, for example because a page doesn\'t exist or a password is wrong; when a request looks like an attack; and when it comes from a program and not from a person\'s browser. The note says when that was and what was asked for. In place of the visitor it has a code, which is worked out from their network address and the name of their browser or program with a secret key. If they showed a login, another code stands for that. Nobody can log in with it. Most of these notes are kept for ten minutes, the others for a day at most.', 'cantic-maze'),
                __('Some notes are kept longer, with codes of the same kind. The time counts from the last time it happened. Eight days: that someone keeps asking for something that doesn\'t exist. Two to four weeks: which login tokens this website signed itself. 30 days: that a program has a password or a key of its own here. A year: that a program was given people\'s details. For 30 days, it is also noted how some addresses are used: those where programs and scripts get their data, and those that are named like people\'s records. There, three characters stand for each visitor, and a million network addresses share the same three. And of eight pages and eight answers to programs, it is noted for 30 days what the server said along with them, without cookies. There, four characters stand for the visitor, and 65,000 network addresses share the same four.', 'cantic-maze')
                    . (defined('CANTIC_TRUST_PROXY') && !$sends ? ' ' . __('To check how many servers stand in front of this website, such four characters are also noted of some visitors and of their browsers, for a day.', 'cantic-maze') : ''),
                __('Anyone who is taken for an attacker is put on a list, with their network address, the time, how often it was, the address they asked for, and the name of their browser or program. They are taken off it 30 days after the last time. The cookies that the website gave them are kept for two hours. They may be given one more cookie, by which their browser is recognised for a day. A code for the login they showed does the same. Nobody else who visits this website gets a cookie for any of this.', 'cantic-maze'),
            ];
        }
        if ($sends) {
            $words[] = ($looks ? __('Requests that look like an attack, and everything else that is asked for by someone who is taken for an attacker, are also sent to a service of Cantic Ltd in the United States. This includes their network address, the name of their browser or program, and a code for the login they showed.', 'cantic-maze') : __('Requests for addresses that only attackers ask for, such as a file with passwords, are sent to a service of Cantic Ltd in the United States. This includes the network address and the name of the browser or program.', 'cantic-maze'))
                . ' ' . __('They are kept there for up to 30 days after whoever sent them was last seen.', 'cantic-maze') . ' ' . ($looks ? __('When a program is given people\'s details, the first word of its name is sent, and a code.', 'cantic-maze') . ' ' : '') . __('Nothing is sent about anyone else.', 'cantic-maze')
                . ($this->settings['log'] ? ' ' . __('Everything that is sent is also written into the log of this website\'s own server.', 'cantic-maze') : '');
        }
        $words[] = __('People who work on this website get a cookie that says so, and are never taken for attackers. It is kept for 30 days after they last did.', 'cantic-maze');
        if ($looks) {
            $words[] = $sends ? __('Everything else stays on this website\'s own server.', 'cantic-maze') : __('All of this stays on this website\'s own server. It is not sent to anyone.', 'cantic-maze');
        }
        wp_add_privacy_policy_content('Cantic Maze', '<p class="privacy-policy-tutorial">' . esc_html__('This is what the plugin writes down and sends, the way it\'s set now. You can publish it as it is. If you switch the maze on or off, or change what happens to attackers, this text changes too.', 'cantic-maze') . '</p><p>' . implode('</p><p>', array_map('esc_html', $words)) . '</p>');
    }

    /**
     * Learns from a page the owner opens how a visitor's address gets here, and which headers the host adds
     * by itself: a browser sends none of either. The maze service tries the first out by itself, but
     * without it nobody else does. Only a page counts that the owner's browser went to. WordPress itself,
     * and plugins, ask for some with the owner's cookies, and not by the way everybody else comes.
     */
    private function learnFromOwner(): void
    {
        // phpcs:ignore WordPress.Security.ValidatedSanitizedInput, WordPress.Security.NonceVerification -- compared with one word, and only for somebody who may manage this website
        if (PHP_SAPI === 'cli' || ($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET' || !current_user_can('manage_options')) {
            return;
        }
        $request = Request::now();
        $headers = $request->headers;
        $opened = Signs::isBrowsers($headers) ? strtolower($headers['sec-fetch-dest']) === 'document' : Signs::isOldBrowsers($headers, $request->https) && strpos($headers['accept'] ?? '', 'text/html') !== false;
        if (!$opened) {
            return;
        }
        $learned = [];
        $front = Visitors::shownBy($request->connected, $headers);
        $fronts = $front === '' ? $this->settings['fronts'] : Visitors::alsoSeen($this->settings['fronts'], $front, intdiv(time(), DAY_IN_SECONDS));
        if ($fronts !== $this->settings['fronts']) {
            $learned['fronts'] = $fronts;
        }
        $hosts = array_unique(array_merge($this->settings['hosts'], array_column(Signs::of('GET', $request->target, $headers), 'header')));
        if (count($hosts) > count($this->settings['hosts'])) {
            $learned['hosts'] = array_slice(array_values($hosts), 0, 12);
        }
        if ($learned !== []) {
            $this->save($learned);
        }
    }

    /**
     * Learns which headers the host adds from a question of the website's to itself, once a week: whatever came
     * with it that was not sent is the host's. So an app that comes before the owner has opened a page is not
     * taken for something odd. Only this website can ask so.
     */
    private function learnFromItself(): void
    {
        if ($this->settings['learnedAt'] < time() - WEEK_IN_SECONDS) {
            $this->save(['learnedAt' => time()]);
            // Whatever keeps this website's pages cannot know this address.
            wp_remote_get(home_url('/?_=' . random_int(1000000, 9999999)), ['timeout' => 4, 'redirection' => 0, 'headers' => ['X-Decoy-Ask' => $this->maze->token('ask'), 'X-Decoy-Host' => '1', 'User-Agent' => 'made-up-visitor/1.0']]);
        }
    }

    private function learnHosts(Request $request): void
    {
        $hosts = array_values(array_unique(array_merge($this->settings['hosts'], array_column(Signs::of('GET', $request->target, $request->headers), 'header'))));
        if (count($hosts) > count($this->settings['hosts'])) {
            $this->save(['hosts' => array_slice($hosts, 0, 12)]);
        }
    }

    /** Whether this very request, the owner's, can be told from everybody else's: where it cannot, nobody can be shut out. */
    private function tellsApart(): bool
    {
        if (PHP_SAPI === 'cli' || !isset($_SERVER['REQUEST_METHOD'])) {
            return true;
        }
        [$address, $vouched] = $this->maze->visitorOf(Request::now());
        return $vouched && Visitors::isPublic($address);
    }

    /**
     * A key that came with this copy of the plugin: the owner got it on their private page, for this very
     * website, so there is nothing left to ask them. It is taken once.
     */
    private function takeKey(): void
    {
        $file = dirname(self::$file) . '/site-key.php';
        $came = is_file($file) ? include $file : null;
        $key = is_array($came) ? (string) ($came['key'] ?? '') : '';
        if (strncmp($key, 'cd_', 3) !== 0 || $this->settings['taken'] === hash('sha256', $key) || self::nameIn((string) ($came['site'] ?? '')) !== self::nameIn(home_url())) {
            return;
        }
        $this->save(['key' => $key, 'endpoint' => (string) ($came['endpoint'] ?? ''), 'connected' => true, 'owner' => '', 'taken' => hash('sha256', $key)]);
        wp_delete_file($file);
        $this->refreshSoon();
    }

    /** The name in an address, without the "www" that many a website answers with and without. */
    private static function nameIn(string $address): string
    {
        return (string) preg_replace('/^www\./', '', strtolower((string) wp_parse_url($address, PHP_URL_HOST)));
    }

    /**
     * The service looks whether the plugin is here before it makes a maze, and the maze takes a few
     * seconds to make. WordPress does nothing twice within ten minutes unless it is given a word of its own.
     */
    private function refreshSoon(): void
    {
        // The first is due already when WordPress shows the owner the next page.
        foreach ([0, 20, 60] as $seconds) {
            wp_schedule_single_event(time() + $seconds, self::REFRESH, ["after $seconds"]);
        }
    }

    // ---- for a command line: assistants, agencies and hosts

    private function commands(): void
    {
        $mayWrite = function (string $command): void {
            if (!$this->store->ready()) {
                \WP_CLI::error("It cannot write into your uploads folder. Run this as the user your website runs as, for example: sudo -u www-data wp cantic-maze $command");
            }
        };
        \WP_CLI::add_command('cantic-maze on', function (array $words, array $named) use ($mayWrite): void {
            $key = (string) ($named['key'] ?? '');
            if ($key !== '' && preg_match('/^cd_\w+$/D', $key) !== 1) {
                \WP_CLI::error('A key begins with cd_. It is on your private page.');
            }
            $mayWrite('on');
            $this->settle();
            if ($this->connect($key) === 'failed') {
                \WP_CLI::error((string) get_transient('cantic_maze_why'));
            }
            $this->sayOwner();
            for ($try = 0; !$this->isReady() && $try < 25; $try++) {
                sleep(4);
                $this->maze->refresh();
            }
            $this->isReady() ? \WP_CLI::success('Connected. The maze is on.') : \WP_CLI::warning($this->whyNotReady());
        }, ['shortdesc' => 'Switches the maze on, and waits until it is there.', 'synopsis' => [['type' => 'assoc', 'name' => 'key', 'description' => 'The key from your private page. Without one the website is signed up, and you are told where its private page is.', 'optional' => true]]]);
        \WP_CLI::add_command('cantic-maze off', function (): void {
            $this->disconnect();
            \WP_CLI::success('The maze is off, and nothing is sent any more. The website is protected all the same.');
        }, ['shortdesc' => 'Switches the maze off. What hunts is shut out all the same.']);
        \WP_CLI::add_command('cantic-maze status', function () use ($mayWrite): void {
            $mayWrite('status');
            \WP_CLI::log($this->state());
            \WP_CLI::log($this->settings['connected'] ? ($this->isReady() ? 'The maze is on.' : $this->whyNotReady()) : 'The maze is off: wp cantic-maze on');
            \WP_CLI::log(sprintf('Caught in the last 30 days: %d', count($this->maze->caught())));
            $this->sayOwner();
        }, ['shortdesc' => 'Says how it stands.']);
    }

    private function sayOwner(): void
    {
        if ($this->settings['owner'] !== '') {
            \WP_CLI::log("The owner's private page, for the owner alone: " . $this->settings['owner']);
        }
    }

    public static function deactivate(): void
    {
        wp_unschedule_hook(self::REFRESH);
    }

    // ---- what the owner sees and does

    private function pageUrl(array $more = []): string
    {
        return add_query_arg($more + ['page' => 'cantic-maze'], admin_url('options-general.php'));
    }

    /** @param string $of what it is about, where there are several that say the same: it is sent along, and said to whoever hears the button and does not see where it stands */
    private function button(string $do, string $text, string $class = 'button', string $of = ''): string
    {
        return '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="margin:0"><input type="hidden" name="action" value="cantic_maze"><input type="hidden" name="do" value="' . esc_attr($do) . '">' . ($of === '' ? '' : '<input type="hidden" name="of" value="' . esc_attr($of) . '">') . wp_nonce_field('cantic-maze', '_wpnonce', true, false) . '<button class="' . esc_attr($class) . '"' . ($of === '' ? '' : ' aria-label="' . esc_attr("$text: $of") . '"') . '>' . esc_html($text) . '</button></form>';
    }

    /** Things to press, and what is said about them, on one line. */
    private static function row(string ...$parts): string
    {
        return '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:12px 0">' . implode('', $parts) . '</div>';
    }

    private function mazeWords(): string
    {
        return __('Attackers who are locked out end up in a maze of made-up files, and you can watch them on a private page. If you press the button, your website\'s address is sent to Cantic. Cantic\'s server then asks your website for about seventy addresses, and again once a week, to see which ones are free. A security plugin may well call that a scan. From then on, Cantic is told what attackers ask for, with their network address and the name of their browser. It\'s also told which addresses of your website give people\'s details to anyone who asks, with the first word of the name of the program that asked. Nothing is sent about anyone else.', 'cantic-maze');
    }

    /** Once, after it was activated: what is true now, and the one thing there is to decide. */
    public function notice(): void
    {
        if ($this->settings['seen'] || !current_user_can('manage_options') || (function_exists('get_current_screen') && get_current_screen() !== null && get_current_screen()->id === 'settings_page_cantic-maze')) {
            return;
        }
        if (self::isOff() || !$this->store->ready() || !$this->tellsApart()) {
            echo '<div class="notice notice-warning"><p><strong>Cantic Maze</strong> ' . esc_html($this->state()) . '</p>' . self::row($this->button('seen', __('All right', 'cantic-maze'), 'button-link')) . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- made of escaped parts above
            return;
        }
        $words = $this->settings['connected']
            ? __('From now on, attackers are locked out without being told, and end up in the maze. It\'s ready within a minute or two, and your private page tells you when. There\'s nothing else to do.', 'cantic-maze')
            : __('From now on, attackers are locked out without being told. Nothing about your website has been sent anywhere, and there\'s nothing else to do.', 'cantic-maze');
        if (class_exists(Updater::class, false) && Updater::isOn() && current_user_can('update_plugins')) {
            /* translators: %s: what WordPress calls the column in its list of plugins */
            $words .= ' ' . sprintf(__('The plugin updates itself. You can switch that off in the list of plugins, under "%s".', 'cantic-maze'), __('Automatic Updates', 'default')); // phpcs:ignore WordPress.WP.I18n.TextDomainMismatch -- WordPress's own words, in WordPress's own translation
        }
        echo '<div class="notice notice-success"><p><strong>' . esc_html__('Your website is protected.', 'cantic-maze') . '</strong> ' . esc_html($words) . '</p>'
            . self::row($this->button('play', __('See it work', 'cantic-maze'), 'button button-primary'), $this->button('seen', __('All right', 'cantic-maze'), 'button-link')) . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- made of escaped parts above
    }

    /** What a button does. */
    public function act(): void
    {
        if (!current_user_can('manage_options')) {
            wp_die(esc_html__('Sorry, you are not allowed to do that.', 'cantic-maze'), 403);
        }
        check_admin_referer('cantic-maze');
        $do = isset($_POST['do']) ? sanitize_key(wp_unslash($_POST['do'])) : '';
        $said = '';
        switch ($do) {
            case 'seen':
                $this->save(['seen' => true]);
                wp_safe_redirect(wp_get_referer() ?: admin_url());
                exit;
            case 'connect':
                $said = $this->connect();
                break;
            case 'disconnect':
                $this->disconnect();
                $said = 'disconnected';
                break;
            case 'play':
                $this->save(['seen' => true]);
                set_transient('cantic_maze_played_' . get_current_user_id(), $this->play(), 5 * MINUTE_IN_SECONDS);
                $said = 'played';
                break;
            case 'letgo':
                $this->letEverybodyGo();
                $said = 'letgo';
                break;
            case 'public':
            case 'notpublic':
                $address = isset($_POST['of']) ? wp_check_invalid_utf8((string) wp_unslash($_POST['of'])) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- only one that the plugin has listed itself is taken
                if (isset($this->maze->doorsNow()[$address])) {
                    $this->save(['public' => array_merge($do === 'public' ? [$address] : [], array_values(array_diff($this->settings['public'], [$address])))]);
                    $said = 'saved';
                }
                break;
            case 'save':
                $hunt = isset($_POST['hunt']) ? sanitize_key(wp_unslash($_POST['hunt'])) : 'on';
                $never = isset($_POST['never']) ? wp_check_invalid_utf8((string) wp_unslash($_POST['never'])) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- read line by line below: WordPress's own function takes every letter out that is not plain
                [$addresses, $others] = self::addressesIn($never);
                $this->save([
                    'hunt' => in_array($hunt, ['on', 'watch', 'off'], true) ? $hunt : 'on',
                    'never' => implode("\n", $addresses),
                    'log' => isset($_POST['log']),
                ]);
                if ($this->settings['hunt'] !== 'on') {
                    $this->letEverybodyGo();
                }
                set_transient('cantic_maze_left_out_' . get_current_user_id(), $others, 5 * MINUTE_IN_SECONDS);
                $said = $others === [] ? 'saved' : 'partly';
                break;
        }
        wp_safe_redirect($this->pageUrl($said === '' ? [] : ['said' => $said]));
        exit;
    }

    /**
     * The addresses an owner wrote down, one to a line: how each begins, in whatever alphabet. Of one that was copied from the browser that is what follows
     * the website's name. Nothing else goes in, and never the front page alone, which every address begins with.
     *
     * @return array{0: string[], 1: string[]} those, and the lines that are none
     */
    private static function addressesIn(string $text): array
    {
        [$addresses, $others, $front] = [[], [], rtrim((string) wp_parse_url(home_url(), PHP_URL_PATH), '/')];
        foreach (array_filter(array_map('trim', explode("\n", $text)), 'strlen') as $line) {
            $whole = preg_match('~^https?://~i', $line) === 1 ? $line : "//$line";
            $isOwn = $line[0] !== '/' && self::nameIn($whole) === self::nameIn(home_url());
            // What an address is asked with is not how it begins.
            $begins = (preg_split('/[?#]/', $isOwn ? (string) wp_parse_url($whole, PHP_URL_PATH) : $line) ?: [''])[0];
            if (preg_match('~^/[^\s<>"\'`\\\\]{1,300}$~Du', $begins) === 1 && rtrim($begins, '/') !== $front) {
                $addresses[] = $begins;
            } else {
                $others[] = $line;
            }
        }
        return [array_values(array_unique($addresses)), $others];
    }

    /** Whoever is held is let go, and what they were marked with or counted for no longer counts. */
    private function letEverybodyGo(): void
    {
        $this->maze->forgetCounts();
        $this->save(['pardoned' => time()]);
    }

    /**
     * Signs the website up with the maze service, or goes by a key it has there: one it is given, or
     * the one it had before the maze was switched off, so that the private page stays the same.
     */
    private function connect(string $key = ''): string
    {
        $endpoint = (defined('CANTIC_ENDPOINT') ? (string) CANTIC_ENDPOINT : '') ?: Maze::ENDPOINT;
        $had = $this->settings['connected'] ? $this->settings : $this->settings['had'];
        $had = isset($had['key']) && ($key === '' || $key === $had['key']) ? $had : null;
        if ($had !== null && ($key !== '' || ($this->askService('GET', ($had['endpoint'] ?: $endpoint) . '/v1/check', $had['key'])['status'] ?? 0) !== 401)) {
            $this->save(['key' => $had['key'], 'endpoint' => $had['endpoint'], 'owner' => $had['owner'], 'connected' => true, 'had' => null, 'seen' => true]);
        } elseif ($key !== '') {
            $this->save(['key' => $key, 'endpoint' => $endpoint, 'connected' => true, 'owner' => '', 'seen' => true]);
        } elseif (trim((string) wp_parse_url(home_url(), PHP_URL_PATH), '/') !== '') {
            set_transient('cantic_maze_why', __('The maze only works for a website with an address of its own, and this one is in a folder of another. Your website is protected all the same.', 'cantic-maze'), MINUTE_IN_SECONDS);
            return 'failed';
        } else {
            $answer = $this->askService('POST', $endpoint . '/v1/sites', '', (string) wp_json_encode(['site' => home_url('/')]));
            $signed = $answer === null ? null : json_decode($answer['body'], true);
            if ($answer === null || $answer['status'] !== 200 || strncmp((string) ($signed['siteKey'] ?? ''), 'cd_', 3) !== 0) {
                set_transient('cantic_maze_why', is_string($signed['error'] ?? null) ? $signed['error'] : __('The maze service couldn\'t be reached. Your website is protected all the same. Please try again in a few minutes.', 'cantic-maze'), MINUTE_IN_SECONDS);
                return 'failed';
            }
            $this->save(['key' => $signed['siteKey'], 'endpoint' => $endpoint, 'connected' => true, 'owner' => esc_url_raw((string) ($signed['ownerUrl'] ?? '')), 'seen' => true]);
        }
        $this->maze->refresh();
        $this->refreshSoon();
        return 'connected';
    }

    /** Its own key again: what it does by itself goes on. */
    private function disconnect(): void
    {
        if ($this->settings['connected']) {
            $this->save(['connected' => false, 'key' => 'own_' . bin2hex(random_bytes(24)), 'owner' => '', 'had' => ['key' => $this->settings['key'], 'endpoint' => $this->settings['endpoint'], 'owner' => $this->settings['owner']]]);
        }
    }

    private function isReady(): bool
    {
        return ($this->store->get('pack')['addresses'] ?? []) !== [];
    }

    /** Asks the service what it found here: whether the plugin answers, and if not, what is in the way. */
    private function whyNotReady(): string
    {
        $answer = $this->askService('GET', ($this->settings['endpoint'] ?: Maze::ENDPOINT) . '/v1/check', $this->settings['key'], null, 12);
        if (($answer['status'] ?? 0) === 401) {
            return __('The maze service doesn\'t know this website any more, because it was removed there. Your website is protected all the same. To add it again, switch the maze off and on.', 'cantic-maze');
        }
        $found = $answer === null ? null : json_decode($answer['body'], true);
        if (!is_array($found)) {
            return __('The maze service can\'t be reached right now. The plugin tries again every five minutes.', 'cantic-maze');
        }
        return is_string($found['finding'] ?? null) && $found['finding'] !== '' ? $found['finding'] : __('The maze is being built. It\'s ready within a minute or two.', 'cantic-maze');
    }

    /** How it stands, in one sentence. */
    private function state(): string
    {
        if (self::isOff()) {
            return __('The plugin is switched off by a line in wp-config.php: CANTIC_MAZE_OFF.', 'cantic-maze');
        }
        if (!$this->store->ready()) {
            return __('The plugin can\'t work, because WordPress can\'t write to your uploads folder.', 'cantic-maze');
        }
        if ($this->settings['hunt'] !== 'off' && !$this->tellsApart()) {
            return __('The plugin is on, but your visitors all seem to come from the same network address. So nobody can be locked out, or listed below.', 'cantic-maze') . ' ' . (defined('CANTIC_TRUST_PROXY')
                ? __('That\'s because of the number in wp-config.php, after CANTIC_TRUST_PROXY. Take that line out. Then the plugin finds out by itself what stands in front of your website.', 'cantic-maze')
                : __('On your own computer that\'s normal. Online, the server in front of your website has to pass on each visitor\'s address, in X-Forwarded-For.', 'cantic-maze'));
        }
        if ($this->settings['hunt'] === 'on' && $this->maze->isWatching()) {
            return __('The plugin only watches, because "Hold attackers" is switched off on your private page. It lists below who it would lock out, and lets them in.', 'cantic-maze');
        }
        return [
            'on' => __('Your website is protected. Attackers are locked out without being told.', 'cantic-maze'),
            'watch' => __('The plugin only watches. It lists below who it would lock out, and lets them in.', 'cantic-maze'),
            'off' => __('The plugin is switched off.', 'cantic-maze'),
        ][$this->settings['hunt']];
    }

    /**
     * Shows the owner what it does: made-up visitors open this website over the network. One sends a trick and then asks once more, and another asks
     * for a file with passwords. They are known by a word only this website can make, come from addresses that are nobody's, and are forgotten
     * again afterwards. Of each step the owner is told what came of it, in the way the plugin is set, also where that is not as it should be.
     *
     * @return array<int, array{0: ?bool, 1: string}> whether it is as it should be, or null where there was nothing for the plugin to do, and what it was
     */
    private function play(): array
    {
        if (self::isOff() || $this->settings['hunt'] === 'off' || !$this->store->ready()) {
            return [[false, $this->state()]];
        }
        $this->forgetPlayed();
        $watches = $this->maze->isWatching();
        [$before, $isAsked] = $this->playAs(0, '/');
        if ($before === 0) {
            return [[null, __('Your host doesn\'t let your website open itself, so we can\'t show it here. It works all the same.', 'cantic-maze')]];
        }
        if ($before >= 400 && !$isAsked) {
            return [[null, sprintf(/* translators: %d: a status such as 401 */ __('Something in front of WordPress turned our made-up visitor away (%d), such as a firewall, or a password that your server asks for. So we can\'t show it here. It works all the same.', 'cantic-maze'), $before)]];
        }
        /* translators: %d: a status such as 200 */
        $steps = [[$before < 400, sprintf($before < 300 ? __('A made-up visitor opened your home page and got it, like everyone else (%d).', 'cantic-maze') : ($before < 400 ? __('A made-up visitor opened your home page and was sent on, like everyone else (%d).', 'cantic-maze') : __('A made-up visitor opened your home page and got an error, like everyone who opens it now (%d).', 'cantic-maze')), $before)]];

        [, $isAsked, $isCaught] = $this->playAs(0, '/?p=1&file=..%2F..%2F..%2Fetc%2Fpasswd');
        $steps[] = self::step(__('Then it tried to reach a file outside your website, the way attackers do.', 'cantic-maze'), [
            [!$isAsked, null, __('Something in front of WordPress already stopped that.', 'cantic-maze')],
            [!$isCaught, false, __('The plugin didn\'t notice. That shouldn\'t happen: please tell us.', 'cantic-maze')],
            [$watches, true, __('The plugin noticed, but let it through, because you\'ve set it to only watch.', 'cantic-maze')],
            [true, true, __('It was caught, and WordPress never got to see that.', 'cantic-maze')],
        ]);
        if ($isCaught) {
            [$after, $isAsked, , $isShutOut] = $this->playAs(0, '/', ['Cookie' => 'wordpress_logged_in_0=made-up']);
            $steps[] = self::step(__('It came back, this time as if it were logged in.', 'cantic-maze'), [
                [!$isAsked, null, __('It got a stored copy of your home page from something in front of WordPress, as any stranger does.', 'cantic-maze')],
                [$watches, true, __('It was let in, because nobody is locked out while the plugin only watches.', 'cantic-maze')],
                [!$isShutOut, false, __('It was let in. That shouldn\'t happen: please tell us.', 'cantic-maze')],
                /* translators: 1: a status such as 500, 2: a status such as 200 */
                [$after !== $before, false, sprintf(__('It\'s locked out, but it can tell, because the answer was a different one (%1$d, and %2$d before).', 'cantic-maze'), $after, $before)],
                [true, true, __('It\'s locked out now. It only gets what any stranger gets, and nobody told it.', 'cantic-maze')],
            ]);
        }

        // The bait. On many hosts the web server answers for such a file itself: then nobody who asks for one is noticed for that.
        [$status, $isAsked, $isCaught, $isShutOut] = $this->playAs(1, '/.env');
        /* translators: %s: an address such as /.env */
        $steps[] = self::step(sprintf(__('Another one asked for %s, a file in which many websites keep passwords.', 'cantic-maze'), (string) wp_parse_url(home_url('/.env'), PHP_URL_PATH)), [
            [!$isAsked && $status === 200, false, __('Your server handed something over without asking WordPress. If that\'s a file of yours, anyone can read it, so take it away from there.', 'cantic-maze')],
            [!$isAsked, null, __('Your server turned that away itself, without asking WordPress. So the plugin can\'t see who asks for such a file. It sees everything else.', 'cantic-maze')],
            [!$isCaught, false, __('The plugin didn\'t notice. If that address isn\'t on your list of addresses that are never touched, please tell us.', 'cantic-maze')],
            [$watches, true, __('The plugin noticed, but let it in, because you\'ve set it to only watch.', 'cantic-maze')],
            [!$isShutOut, false, __('The plugin noticed, but didn\'t lock it out. That shouldn\'t happen: please tell us.', 'cantic-maze')],
            [true, true, __('You don\'t have that file, and it was locked out just for asking.', 'cantic-maze')],
        ]);
        if (!$this->tellsApart()) {
            $steps[] = [false, __('The plugin can tell these two apart, but not your real visitors yet. So none of this happens to them. What has to change is written above.', 'cantic-maze')];
        }
        $this->forgetPlayed();
        return $steps;
    }

    /**
     * What is said of one step: what was tried, and the first of these that is so.
     *
     * @param array<int, array{0: bool, 1: ?bool, 2: string}> $cases whether it is so, whether that is as it should be, and how it is said
     * @return array{0: ?bool, 1: string}
     */
    private static function step(string $tried, array $cases): array
    {
        foreach ($cases as [$isSo, $isRight, $said]) {
            if ($isSo) {
                return [$isRight, "$tried $said"];
            }
        }
        return [null, $tried];
    }

    /**
     * Has one of the made-up visitors ask for something.
     *
     * @return array{0: int, 1: bool, 2: bool, 3: bool} the status it got, 0 where there was no answer, and whether the plugin was asked at all, has caught it, and has shut it out
     */
    private function playAs(int $which, string $address, array $headers = []): array
    {
        $this->store->forget('came');
        $this->store->forget('played');
        $answer = wp_remote_get(home_url($address), ['timeout' => 8, 'redirection' => 0, 'headers' => $headers + ['X-Decoy-Play' => $this->maze->token("play $which"), 'User-Agent' => 'made-up-visitor/1.0']]);
        // Another process has seen to that: what this one has read before is out of date.
        $this->make();
        return [is_wp_error($answer) ? 0 : (int) wp_remote_retrieve_response_code($answer), $this->store->get('came') !== null, in_array(self::PLAYED_FROM[$which], array_column($this->maze->caught(), 'from'), true), $this->store->get('played') !== null];
    }

    private function forgetPlayed(): void
    {
        $this->store->change('caught', static function (array $kept): array {
            return array_values(array_filter($kept, static function ($entry) {
                return !in_array($entry['from'] ?? '', self::PLAYED_FROM, true);
            }));
        }, 30 * DAY_IN_SECONDS);
        foreach (self::PLAYED_FROM as $from) {
            foreach ([hash('sha256', 'cantic-decoy-visitor:' . $this->settings['key'] . ":$from\nmade-up-visitor/1.0"), hash('sha256', 'cantic-decoy-address:' . $this->settings['key'] . ":$from")] as $name) {
                $this->store->forget('h-' . substr($name, 0, 16));
            }
        }
        $this->store->forget('came');
        $this->store->forget('played');
    }

    public function page(): void
    {
        $said = isset($_GET['said']) ? sanitize_key(wp_unslash($_GET['said'])) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
        $words = [
            'saved' => __('Saved.', 'cantic-maze'),
            'letgo' => __('Everybody was let go. Whoever attacks again is locked out again.', 'cantic-maze'),
            'connected' => __('The maze is on. It\'s ready within a minute or two.', 'cantic-maze'),
            'disconnected' => __('The maze is off, and nothing is sent any more. Your website is still protected.', 'cantic-maze'),
            'failed' => (string) get_transient('cantic_maze_why'),
        ];
        $others = get_transient('cantic_maze_left_out_' . get_current_user_id());
        if (is_array($others) && $others !== []) {
            $words['partly'] = sprintf(/* translators: %s: lines that the owner wrote */ __('Saved, except for this: %s. It\'s either not an address of this website, or just its home page. Write how an address begins, starting with the first slash after your website\'s name, such as /wp-json/my-app/.', 'cantic-maze'), implode(', ', array_map(static function (string $line): string {
                return mb_substr($line, 0, 80);
            }, array_slice($others, 0, 10))));
        }
        echo '<div class="wrap"><h1>Cantic Maze</h1>';
        if (isset($words[$said]) && $words[$said] !== '') {
            echo '<div class="notice notice-' . (in_array($said, ['failed', 'partly'], true) ? 'warning' : 'success') . ' inline"><p>' . esc_html($words[$said]) . '</p></div>';
        }
        echo '<p style="font-size:15px"><strong>' . esc_html($this->state()) . '</strong></p>';

        $played = get_transient('cantic_maze_played_' . get_current_user_id());
        echo self::row($this->button('play', __('See it work', 'cantic-maze'), 'button button-primary'), '<span class="description">' . esc_html__('Two made-up visitors try something on your website. It takes a few seconds and changes nothing.', 'cantic-maze') . '</span>'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
        if ($said === 'played' && is_array($played)) {
            echo '<ol>';
            foreach ($played as [$right, $text]) {
                echo '<li>' . ($right === null ? '' : ($right ? '&#10003; ' : '&#10007; ')) . esc_html($text) . '</li>';
            }
            echo '</ol>';
        }

        echo '<h2>' . esc_html__('The maze and your private page', 'cantic-maze') . '</h2>';
        if ($this->settings['connected']) {
            // Where WordPress's own clock does not run, looking here is what fetches it.
            $ready = $this->isReady() || ($this->maze->refresh() && $this->isReady());
            echo '<p>' . esc_html($ready ? __('The maze is on.', 'cantic-maze') : $this->whyNotReady()) . '</p>';
            // With a key from there the plugin does not know the page's address, which is a secret. There the owner's browser does.
            $page = $this->settings['owner'] ?: ($this->settings['endpoint'] ?: Maze::ENDPOINT) . '/';
            echo self::row('<a class="button button-primary" href="' . esc_url($page) . '" target="_blank" rel="noopener noreferrer">' . esc_html__('Open my private page', 'cantic-maze') . '</a>', $this->button('disconnect', __('Switch the maze off', 'cantic-maze'))); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
        } else {
            echo '<p style="max-width:46em">' . esc_html($this->mazeWords()) . '</p>' . self::row($this->button('connect', __('Switch the maze on', 'cantic-maze'))); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
        }

        echo '<h2>' . esc_html__('Caught recently', 'cantic-maze') . '</h2>';
        $caught = $this->maze->caught();
        if ($caught === []) {
            echo '<p>' . esc_html__('Nobody yet. Most websites are probed within a day.', 'cantic-maze') . '</p>';
        } else {
            echo '<table class="widefat striped" style="max-width:60em"><tbody>';
            foreach (array_slice($caught, 0, 15) as $one) {
                $did = ($one['times'] ?? 1) > 1 ? sprintf(/* translators: 1: what an attacker did, 2: how often */ __('%1$s, %2$d times', 'cantic-maze'), self::sentence($one['signs']), $one['times']) : self::sentence($one['signs']);
                echo '<tr><td style="white-space:nowrap">' . esc_html(sprintf(/* translators: %s: a length of time */ __('%s ago', 'cantic-maze'), human_time_diff((int) $one['at']))) . '</td><td><code>' . esc_html($one['from']) . '</code></td><td>' . esc_html($did . (isset($one['noted']) ? '. ' . __('Nobody is locked out for that alone.', 'cantic-maze') : '')) . '</td><td><code>' . esc_html(strlen($one['path']) > 60 ? substr($one['path'], 0, 59) . '…' : $one['path']) . '</code></td></tr>';
            }
            echo '</tbody></table>' . self::row($this->button('letgo', __('Let everybody go', 'cantic-maze')), '<span class="description">' . esc_html__('In case someone was locked out by mistake. Everyone else is let go within a day of their last attack.', 'cantic-maze') . '</span>'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
        }

        $this->showDoors();

        echo '<h2>' . esc_html__('Settings', 'cantic-maze') . '</h2><form method="post" action="' . esc_url(admin_url('admin-post.php')) . '"><input type="hidden" name="action" value="cantic_maze"><input type="hidden" name="do" value="save">';
        wp_nonce_field('cantic-maze');
        echo '<table class="form-table" role="presentation"><tr><th scope="row">' . esc_html__('When it catches an attacker', 'cantic-maze') . '</th><td><fieldset>';
        foreach (['on' => __('Lock them out', 'cantic-maze'), 'watch' => __('Only watch, and list them here', 'cantic-maze'), 'off' => __('Do nothing', 'cantic-maze')] as $value => $text) {
            echo '<label><input type="radio" name="hunt" value="' . esc_attr($value) . '"' . checked($this->settings['hunt'], $value, false) . '> ' . esc_html($text) . '</label><br>';
        }
        echo '</fieldset></td></tr><tr><th scope="row"><label for="cantic-never">' . esc_html__('Never touch these addresses', 'cantic-maze') . '</label></th><td><textarea id="cantic-never" name="never" rows="3" class="regular-text code" placeholder="/wp-json/my-app/">' . esc_textarea($this->settings['never']) . '</textarea><p class="description">' . esc_html__('One per line: how each address begins. You\'ll hardly ever need this.', 'cantic-maze') . '</p></td></tr>';
        echo '<tr><th scope="row">' . esc_html__('What is sent', 'cantic-maze') . '</th><td><label><input type="checkbox" name="log"' . checked($this->settings['log'], true, false) . '> ' . esc_html__('Write everything that\'s sent to the maze service into the PHP error log, word for word', 'cantic-maze') . '</label></td></tr></table>';
        submit_button(__('Save', 'cantic-maze'));
        echo '</form></div>';
    }

    /** The addresses that give people's details to whoever asks: who gets them now, and the button with which the owner says that it is as it should be. */
    private function showDoors(): void
    {
        [$doors, $isOn] = [$this->maze->doorsNow(), !self::isOff() && $this->settings['hunt'] === 'on' && !$this->maze->isWatching()];
        echo '<h2 id="cantic-doors">' . esc_html__('Lists of people\'s details', 'cantic-maze') . '</h2><p style="max-width:46em">' . esc_html($isOn
            ? __('Lists of people\'s details only go to browsers, and to programs that already asked on the first day. Anyone who\'s logged in gets them as before.', 'cantic-maze')
            : __('The way the plugin is set now, lists of people\'s details go to everyone who asks. If you let it lock attackers out, they only go to browsers, and to programs that already asked on the first day.', 'cantic-maze')) . '</p>';
        if ($doors === []) {
            echo '<p>' . esc_html__('So far, your website hasn\'t given one to anyone who wasn\'t logged in.', 'cantic-maze') . '</p>';
            return;
        }
        echo '<p style="max-width:46em">' . esc_html__('These addresses gave such a list to someone who wasn\'t logged in. Is one of them meant for everyone, such as a calendar with its organisers? Then press "This is public", and every program gets it.', 'cantic-maze')
            . (strpos(implode('', array_keys($doors)), '#') === false ? '' : ' ' . esc_html__('A # stands for the number or name of any one record.', 'cantic-maze')) . '</p>';
        $says = [
            'open' => __('Everyone gets it, as you said on your private page.', 'cantic-maze'),
            'shut' => __('Only people who are logged in get it, as you said on your private page.', 'cantic-maze'),
            'learning' => __('Everyone gets it on this first day. After that, only browsers do, and the programs that asked for it by then.', 'cantic-maze'),
            'everybody' => __('Everyone gets it, because several people got it in their browsers today.', 'cantic-maze'),
            'nobody' => __('Only people who are logged in get it, until three people have come across it in their browsers.', 'cantic-maze'),
            'browsers' => __('Browsers get it, and the programs that already asked on the first day.', 'cantic-maze'),
        ];
        echo '<table class="widefat striped" style="max-width:60em"><tbody>';
        foreach ($doors as $address => $now) {
            $isSaidHere = $now === 'open' && in_array($address, $this->settings['public'], true);
            echo '<tr><td><code>' . esc_html($address) . '</code></td><td>' . esc_html($isSaidHere ? __('Everyone gets it, as you said.', 'cantic-maze') : ($isOn || in_array($now, ['open', 'shut'], true) ? $says[$now] : '')) . '</td><td>'
                . ($isSaidHere ? $this->button('notpublic', __('Undo', 'cantic-maze'), 'button-link', $address) : (in_array($now, ['open', 'shut'], true) ? '' : $this->button('public', __('This is public', 'cantic-maze'), 'button', $address))) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- made of escaped parts above
        }
        echo '</tbody></table>';
    }

    /** What something did, in the owner's words. */
    private static function sentence(array $signs): string
    {
        $words = [
            'injection' => __('Sent a database command', 'cantic-maze'), 'traversal' => __('Tried to reach files outside your website', 'cantic-maze'), 'script' => __('Sent a script', 'cantic-maze'), 'command' => __('Sent a system command', 'cantic-maze'), 'template' => __('Sent a piece of code', 'cantic-maze'),
            'exploit' => __('Sent a known exploit', 'cantic-maze'), 'cloud-keys' => __('Tried to get your server\'s own keys', 'cantic-maze'), 'header-split' => __('Tried to write into your website\'s answers', 'cantic-maze'), 'pollution' => __('Tried to change how your code works', 'cantic-maze'), 'tool' => __('Gave the name of a tool for breaking in', 'cantic-maze'),
            'walked' => __('Asked for one address after another that doesn\'t exist', 'cantic-maze'), 'refused' => __('Kept asking for what it isn\'t allowed to see', 'cantic-maze'), 'rejected' => __('Kept sending what your website rejects', 'cantic-maze'), 'census' => __('Went through records one after another', 'cantic-maze'), 'sign-in' => __('Tried one wrong login after another', 'cantic-maze'),
            'many-names' => __('Tried a wrong login for one name after another', 'cantic-maze'),
            'bait' => __('Asked for a file with secrets in it', 'cantic-maze'), 'loot' => __('Asked for people\'s details, or a key, without logging in', 'cantic-maze'), 'harvest' => __('Read one person\'s record after another', 'cantic-maze'), 'accounts' => __('Used one person\'s login to ask for another person\'s things', 'cantic-maze'), 'forged' => __('Used a login that it had made up or changed', 'cantic-maze'), 'marked' => __('Came back as someone else, and was recognised', 'cantic-maze'), 'stolen' => __('Came with a key it took from the maze', 'cantic-maze'),
            'tripwire' => __('Walked into a trap of your own', 'cantic-maze'), 'called-out' => __('Was called an attacker by your own code', 'cantic-maze'),
        ];
        foreach ($signs as $sign) {
            if (isset($words[$sign])) {
                return $words[$sign];
            }
        }
        return __('Did several odd things in a row', 'cantic-maze');
    }
}
