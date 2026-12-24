<?php
// What a held visitor's request comes to, as far as it can be worked out from what it sent and from
// what the website says. Nothing here asks anybody anything. The same as held.ts of the JavaScript
// plugin, and php/test checks that both come to the same.
//
// Being held must not be felt. Whoever is held gets, at each of the website's addresses, the very
// answer a stranger gets there: the same words, the same headers, and no more of them. So the
// website itself answers (Site.php), and what a held visitor sent is taken out of its request before
// that. A page number, a word it looks for, or what one of the website's own links says is not taken
// out: it can be no more than it looks like, and a website that forgets which page somebody is on
// would be noticed.

namespace Cantic\Decoy;

final class Held
{
    // ---- the address

    /** What of a query says no more than it looks like: how its name reads, and how its value does. */
    private const HARMLESS = [
        // A place in a list: hundreds of them, and never a whole table at once.
        ['/^(?:page|p|pg|paged|offset|start)$/iD', '/^\d{1,4}$/D'],
        ['/^(?:limit|per_page|perpage|page_size|pagesize|size)$/iD', '/^(?:\d{1,2}|100)$/D'],
        ['/^(?:q|query|search|s|term|keyword|keywords)$/iD', '/^[\p{L}\p{Nd}]+(?:[ -][\p{L}\p{Nd}]+){0,4}$/uD'],
        ['/^(?:lang|language|locale|hl)$/iD', '/^[a-z]{2}(?:[-_][a-z]{2})?$/iD'],
        ['/^(?:utm_[a-z]{1,20}|gclid|fbclid|msclkid)$/iD', '/^[A-Za-z0-9_.-]{1,200}$/D'],
        // What the pages of Next.js put behind an address of their own when they fetch it.
        ['/^_rsc$/D', '/^[A-Za-z0-9_-]{1,24}$/D'],
    ];
    private const LONGEST_QUERY = 1000;
    private const MOST_PAIRS = 20;

    /** What a piece of an address says, or null for one that cannot be read. */
    private static function readAs(string $written): ?string
    {
        $said = preg_match('/%(?![0-9a-f]{2})/i', $written) === 1 ? null : rawurldecode($written);
        return $said === null || preg_match('//u', $said) !== 1 ? null : $said;
    }

    /** The same in a query, where a plus stands for a space. */
    private static function readInQuery(string $written): ?string
    {
        return self::readAs(str_replace('+', ' ', $written));
    }

    /** A trick is a trick, also where somebody planted it as a link. */
    private static function isTrick(string $target): bool
    {
        return Signs::of('GET', $target, []) !== [];
    }

    /** A part of an address that can be no more than it looks like: letters in whatever alphabet, numbers and plain marks, and a name with an @ in front. */
    private const PLAIN_PART = '/^@?[\p{L}\p{M}\p{Nd}._~-]*$/uD';
    /** What kind of file a name says it is of. */
    private const KIND_OF_FILE = '/\.[a-z0-9]{1,5}$/iD';
    private const MOST_PARTS = 60;

    /** A part of an address as servers write it: whatever could be more than a part of an address stands in numbers. */
    public static function writtenOut(string $part): string
    {
        return (string) preg_replace_callback('/%(?![0-9a-f]{2})|[^A-Za-z0-9._~%!$&\'()*+,;=:@|-]/i', static function (array $one): string {
            return rawurlencode($one[0]);
        }, $part);
    }

    /**
     * What the website is asked for in the place of an address. A plain one is asked for as it was sent, and
     * so is one that the website's own pages lead to. A part of any other that is not plain never gets to
     * the website. It is a name the website has not got: in its place goes one that was made up, so
     * that the website says what it says to anybody who asks for what is not there.
     *
     * What comes back is the address, the names in it that were made up, each with what it stands for as
     * servers write that, and the address as it was sent, where it says the same in another way.
     *
     * @param array<string, true> $linked what the website's own pages link to
     * @param callable(string): string $madeUp
     * @return array{plain: string, names: array<int, array{0: string, 1: string}>, spelled: ?string}
     */
    public static function placeOf(string $sent, array $linked, callable $madeUp): array
    {
        if (isset($linked[$sent]) && !self::isTrick($sent)) {
            return ['plain' => $sent, 'names' => [], 'spelled' => null];
        }
        $parts = array_slice(explode('/', (string) preg_replace('~^/~', '', $sent)), 0, self::MOST_PARTS);
        [$plain, $names, $isSpelled] = [[], [], false];
        foreach ($parts as $at => $part) {
            $said = self::readAs($part);
            $isLast = $at === count($parts) - 1;
            if ($part === '' && $at > 0) {
                // Two slashes together say no more than one. At the very beginning they could be read as another host.
                $isSpelled = $isSpelled || !$isLast;
                if ($isLast) {
                    $plain[] = '';
                }
            } elseif ($said === null || $said === '.' || $said === '..' || preg_match(self::PLAIN_PART, $said) !== 1 || ($part === '' && count($parts) > 1)) {
                $name = $madeUp($part) . (preg_match(self::KIND_OF_FILE, $part, $kind) === 1 ? $kind[0] : '');
                $plain[] = $name;
                $names[] = [$name, self::writtenOut($part)];
            } else {
                $usual = (string) preg_replace('/^%40/', '@', rawurlencode($said));
                $isUsual = strcasecmp($usual, $part) === 0;
                $isSpelled = $isSpelled || !$isUsual;
                $plain[] = $isUsual ? $part : $usual;
            }
        }
        return ['plain' => '/' . implode('/', $plain), 'names' => $names, 'spelled' => $isSpelled && $names === [] ? $sent : null];
    }

    /** @return array{0: ?string, 1: ?string} The name and the value of one field of a query. */
    private static function pair(string $written): array
    {
        $parts = explode('=', $written, 2);
        return [self::readInQuery($parts[0]), self::readInQuery($parts[1] ?? '')];
    }

    /** Whether one of the website's own links says the same at this address. Where they name one number, another is as good. */
    private static function isLinked(?array $linked, string $path, string $name, string $value): bool
    {
        return $linked === null || isset($linked["$path?$name=$value"]) || (preg_match('/^\d{1,12}$/D', $value) === 1 && isset($linked["$path?$name=#"]));
    }

    /**
     * What of a query a held visitor may still ask at an address, as it was sent, without its question
     * mark. Letters and spaces alone can still be a trick: those the plugin knows never stay. And a number
     * that names one record stays only where the website's own pages lead to such records: many a hole is
     * an address that forgets to ask who is asking, once it is told which record.
     *
     * linked is what the website's own pages link to, as linksIn found it. Null stands for a website that
     * links to everything: what is left out even then can never be its own. And more is what else is harmless
     * on this kind of website: like each entry above, how a name reads and how its value does.
     */
    public static function harmlessPart(string $query, string $path, ?array $linked, array $more = []): string
    {
        if ($query === '' || strlen($query) >= self::LONGEST_QUERY) {
            return '';
        }
        $kept = [];
        foreach (array_slice(explode('&', $query), 0, self::MOST_PAIRS) as $written) {
            [$name, $value] = self::pair($written);
            if ($name === null || $value === null) {
                continue;
            }
            $harmless = self::isLinked($linked, $path, $name, $value);
            foreach ($harmless ? [] : array_merge(self::HARMLESS, $more) as [$called, $looks]) {
                if (preg_match($called, $name) === 1 && preg_match($looks, $value) === 1) {
                    $harmless = true;
                    break;
                }
            }
            if ($harmless && !self::isTrick("/?$written")) {
                $kept[] = $written;
            }
        }
        return implode('&', $kept);
    }

    private const MOST_LINKS = 500;
    private const LONGEST_VALUE = 200;
    /** A link in a page: in what leads somewhere, in what is loaded, and in what a page's data says. */
    private const LINKS = '~\s(?:href|src|action)\s{0,3}=\s{0,3}(?:"([^"<>]{1,1000})"|\'([^\'<>]{1,1000})\')|\ssrcset\s{0,3}=\s{0,3}"([^"<>]{1,8000})"|"((?:https?:(?:\\\\?/){2}[^"\\\\\s/<>]{1,253})?\\\\?/(?:[^"\\\\\s<>]++|\\\\u0026|\\\\/)++)"~i';
    private const LONGEST_LINK = 1000;
    /** What a website hands out as a file of its own, and not as a page. */
    private const DOCUMENT = '/\.(?:pdf|docx?|xlsx?|pptx?|odt|ods|csv|zip|gz|7z|rar|epub|txt)$/iD';

    /**
     * What a link of the website's says, for telling later that somebody asks for no more than that: each
     * part of its query with the address it belongs to (isLinked), and the address itself where it is a
     * file's, or is not plain. at is the address of what the link stands in, and host the website's name.
     *
     * @return string[]
     */
    public static function saidByLink(string $written, string $at, string $host): array
    {
        $written = str_replace('\/', '/', (string) preg_replace('/&(?:amp|#38|#x26);|\\\\u0026/i', '&', $written));
        // As browsers read an address: without what stands around it, and without breaks in it.
        $written = str_replace(["\t", "\n", "\r"], '', trim($written, "\0..\x20"));
        if (preg_match('~^(?:http(s)?:)?//(?:[^/?#]*@)?([^/?#]*)(.*)$~isD', $written, $is) === 1) {
            if ($host !== '' && strtolower((string) preg_replace($is[1] === '' ? '/:80$/D' : '/:443$/D', '', $is[2])) !== strtolower($host)) {
                return [];
            }
            $written = $is[3] === '' || $is[3][0] !== '/' ? "/{$is[3]}" : $is[3];
        } elseif (preg_match('/^[a-z][a-z0-9+.-]*:/i', $written) === 1) {
            return [];
        }
        [$path, $query] = explode('?', explode('#', $written, 2)[0], 2) + [1 => ''];
        if ($path === '') {
            $path = $at;
        } elseif ($path[0] !== '/') {
            $path = substr($at, 0, (int) strrpos($at, '/') + 1) . $path;
        }
        $path = self::asWritten($path);
        $isPlain = true;
        foreach (explode('/', $path) as $part) {
            $isPlain = $isPlain && preg_match(self::PLAIN_PART, self::readAs($part) ?? '%') === 1;
        }
        $said = preg_match(self::DOCUMENT, $path) === 1 || !$isPlain ? [$path] : [];
        foreach ($query === '' ? [] : array_slice(explode('&', substr($query, 0, self::LONGEST_QUERY - 1)), 0, self::MOST_PAIRS) as $pair) {
            [$name, $value] = self::pair($pair);
            if ($name !== null && $value !== null && strlen($name) <= self::LONGEST_VALUE && strlen($value) <= self::LONGEST_VALUE) {
                $said[] = "$path?$name=" . (preg_match('/^\d{1,12}$/D', $value) === 1 ? '#' : $value);
            }
        }
        return $said;
    }

    /** @return array<string, true> The same of every link in a page of the website's. */
    public static function linksIn(string $text, string $at, string $host): array
    {
        $found = [];
        for ($from = 0; count($found) < self::MOST_LINKS && preg_match(self::LINKS, $text, $said, PREG_OFFSET_CAPTURE, $from) === 1; $from = $said[0][1] + strlen($said[0][0])) {
            $several = ($said[3][0] ?? '') === '' ? [($said[1][0] ?? '') . ($said[2][0] ?? '') . ($said[4][0] ?? '')] : array_map(static function ($entry) {
                return (preg_split('/\s+/', trim($entry)) ?: [''])[0];
            }, preg_split('/,\s+/', $said[3][0]) ?: []);
            foreach ($several as $written) {
                $found += strlen($written) > self::LONGEST_LINK ? [] : array_fill_keys(self::saidByLink($written, $at, $host), true);
            }
        }
        return $found;
    }

    /** The address of a link the way a browser sends it: what is no plain letter goes in numbers, and steps are worked out. */
    private static function asWritten(string $path): string
    {
        $sent = (string) preg_replace_callback('/[\x00-\x20"<>`{}^\x7f-\xff]/', static function (array $letter): string {
            return rawurlencode($letter[0]);
        }, str_replace('\\', '/', $path));
        $plain = [];
        $steps = explode('/', $sent);
        foreach ($steps as $number => $part) {
            $is = strtolower(str_ireplace('%2e', '.', $part));
            if ($is === '..') {
                count($plain) > 1 && array_pop($plain);
                $number === count($steps) - 1 && $plain[] = '';
            } elseif ($is === '.') {
                $number === count($steps) - 1 && $plain[] = '';
            } else {
                $plain[] = $part;
            }
        }
        return implode('/', $plain);
    }

    // ---- what else a request says

    /** What a name may be made of that a browser, or a program, goes by. Nothing in it can be more than a name. */
    public static function plainAgent(string $agent): string
    {
        return substr((string) preg_replace('~[^A-Za-z0-9_ .,;:()/+@\[\]|=&*\~#!?%-]~', '', $agent), 0, 400);
    }

    /** Cookies that only say how somebody likes the website: without them it would change its language under their eyes. */
    private const PREFERENCES = [
        ['/^(?:next_locale|locale|lang|language|i18n|i18next|i18n_redirected|django_language|pll_language|wp-wpml_current_language)$/iD', '/^[a-z]{2,3}(?:[-_][a-z]{2,4})?$/iD'],
        ['/^(?:theme|color[-_]?(?:mode|scheme|theme))$/iD', '/^(?:dark|light|system|auto)$/iD'],
        ['/^(?:currency|country)$/iD', '/^[a-z]{2,3}$/iD'],
    ];

    /** What of a visitor's cookies says no more than how it likes the website. */
    public static function preferencesIn(string $cookies): string
    {
        return implode('; ', array_filter(array_map('trim', explode(';', $cookies)), static function ($pair) {
            [$name, $value] = explode('=', $pair) + [1 => ''];
            foreach (self::PREFERENCES as [$called, $looks]) {
                if (preg_match($called, $name) === 1 && preg_match($looks, $value) === 1) {
                    return true;
                }
            }
            return false;
        }));
    }

    /** @return string[] What cookies are called, or the lines that give them. */
    public static function namesOf(array $pairs): array
    {
        return array_map(static function ($pair) {
            return trim(explode('=', $pair)[0]);
        }, $pairs);
    }

    /**
     * The cookies the website gives a stranger, without those this visitor shows already: somebody who has one
     * is not given it again with every page. passed is what of them the website has seen: what it gives all
     * the same, it gives to everybody who has it. And some websites give everybody theirs anew every time.
     */
    public static function newCookies(array $given, string $cookies, string $passed = ''): array
    {
        if (in_array('XSRF-TOKEN', self::namesOf($given), true)) {
            // As Laravel does.
            return $given;
        }
        $has = array_diff_key(array_fill_keys(self::namesOf(explode(';', $cookies)), true), array_fill_keys(self::namesOf(explode(';', $passed)), true));
        return array_values(array_filter($given, static function ($line) use ($has) {
            return !isset($has[self::namesOf([$line])[0]]);
        }));
    }

    /**
     * What a stranger's request says as well: what kind of answer it wants, in which language, how a page
     * asked for it, and what the connection and the servers on the way say of it. Each is passed on when it
     * is written the way browsers and servers write it. Nothing else a visitor sent is.
     */
    private const STRANGERS_TOO = [
        ['/^accept$/D', '~^[A-Za-z0-9*/+.;=, -]{1,300}$~D'],
        ['/^accept-language$/D', '/^[A-Za-z0-9*;=,. -]{1,120}$/D'],
        ['/^(?:sec-fetch-[a-z]{1,10}|upgrade-insecure-requests|dnt|save-data|sec-gpc)$/D', '/^[a-z0-9?-]{1,20}$/D'],
        ['/^(?:cache-control|pragma)$/D', '/^(?:no-cache|max-age=0)$/D'],
        ['/^x-requested-with$/D', '/^XMLHttpRequest$/D'],
        ['/^(?:cf-ipcountry|cloudfront-viewer-country|x-vercel-ip-country|x-country-code)$/D', '/^[A-Z0-9]{2}$/D'],
        ['/^x-forwarded-proto$/D', '/^https?$/D'],
        // From which website's page a browser asks, and what for: a website may say to each what it may read.
        ['/^origin$/D', '/^(?:null|https?:\/\/[a-z0-9.-]{1,120}(?::\d{1,5})?)$/iD'],
        ['/^access-control-request-method$/D', '/^[A-Z]{3,10}$/D'],
        ['/^access-control-request-headers$/D', '/^[a-z0-9, -]{1,200}$/iD'],
        ['/^host$/D', self::NAMED],
        ['/^(?:connection|accept-encoding|via|x-forwarded-(?:port|ssl|scheme|server))$/D', '~^[A-Za-z0-9_.,;:=*/() -]{1,200}$~D'],
        ['/^if-none-match$/D', '~^(?:(?:W/)?"[A-Za-z0-9_.+/=:-]{1,120}"(?:, ?)?){1,5}$~D'],
        ['/^if-modified-since$/D', '/^[A-Za-z]{3}, [A-Za-z0-9_ :]{10,30}GMT$/D'],
        ['/^(?:x-request-id|x-correlation-id|x-amzn-trace-id|x-cloud-trace-context|traceparent|cf-ray|cdn-loop)$/D', '~^[A-Za-z0-9_=;:./-]{1,200}$~D'],
        ['/^cf-visitor$/D', '/^\{"scheme":"https?"\}$/D'],
    ];
    /**
     * What a request says that a page on another website sends, or somebody who tries out whether one could. Many a
     * website says the name back that stands in there, and would be noticed if it did so no more.
     */
    private const FROM_ANOTHER = [
        ['/^origin$/D', '~^(?:https?://[A-Za-z0-9.-]{1,253}(?::\d{1,5})?|null)$~D'],
        ['/^access-control-request-method$/D', '/^[A-Z]{1,20}$/D'],
        ['/^access-control-request-headers$/D', '/^[A-Za-z0-9, _-]{1,300}$/D'],
    ];
    /** A website's name as a stranger may ask for it. */
    public const NAMED = '/^[A-Za-z0-9.-]{1,253}(?::\d{1,5})?$/D';
    /** Where servers in front of a website write down whose request it is. */
    private const WHOSE = '/^(?:x-real-ip|cf-connecting-ip|true-client-ip|x-client-ip|x-cluster-client-ip|fastly-client-ip|fly-client-ip|do-connecting-ip)$/D';
    /** An address that is nobody's: it is set aside for examples (RFC 5737). */
    private const NOBODYS = '192.0.2.1';

    /**
     * What a stranger's request says, made from this visitor's: what of its headers a stranger's has as
     * well, and nothing else. Whose request it is stands in there as whoever vouches for it says it, and
     * never as the visitor does. address is that one, or empty where nobody vouches, and site the name the
     * website is known by, or empty where it is not known.
     *
     * @param array<string, string> $headers by name, in small letters
     * @return array<string, string>
     */
    public static function strangersHeaders(array $headers, string $address, string $site = '', bool $fromAnother = true): array
    {
        $kept = [];
        $known = array_merge(self::STRANGERS_TOO, $fromAnother ? self::FROM_ANOTHER : []);
        foreach ($headers as $name => $value) {
            $name = (string) $name;
            if (preg_match(self::WHOSE, $name) === 1) {
                $kept[$name] = $address === '' ? self::NOBODYS : $address;
                continue;
            }
            foreach ($known as [$called, $looks]) {
                if (preg_match($called, $name) === 1 && preg_match($looks, $value) === 1) {
                    $kept[$name] = $value;
                    break;
                }
            }
        }
        if (isset($headers['x-forwarded-for'])) {
            $kept['x-forwarded-for'] = self::forwardedFrom($headers['x-forwarded-for'], $address);
        }
        if (isset($headers['user-agent'])) {
            $kept['user-agent'] = self::plainAgent($headers['user-agent']);
        }
        // The proof that goes with the website's own forms goes along with everything: a page is made for the one that is shown.
        $cookies = implode('; ', array_filter([self::preferencesIn($headers['cookie'] ?? ''), self::proofCookies($headers['cookie'] ?? '')]));
        if ($cookies !== '') {
            $kept['cookie'] = $cookies;
        }
        $host = $headers['x-forwarded-host'] ?? '';
        // A server's word, and not a visitor's: not where the website was asked by its own name, and another one stands beside it.
        if (preg_match(self::NAMED, $host) === 1 && ($site === '' || ($headers['host'] ?? '') !== $site || $host === $site)) {
            $kept['x-forwarded-host'] = $host;
        }
        return $kept;
    }

    /** Whether whoever sends this in Accept-Encoding takes an answer compressed. */
    public static function takesSqueezed(string $accepts): bool
    {
        return preg_match('/\bgzip\b(?!\s*;\s*q=0(?:\.0*)?(?:,|$))/i', $accepts) === 1;
    }

    /** The part of an X-Forwarded-For list that a visitor did not write itself: from its own address on. */
    private static function forwardedFrom(string $list, string $address): string
    {
        $hops = array_map('trim', explode(',', $list));
        $own = array_keys($hops, $address, true);
        return $address === '' ? self::NOBODYS : ($own === [] ? $address : implode(', ', array_slice($hops, end($own))));
    }

    // ---- what would have changed something

    /** What a website says in the same words wherever it says it: why somebody is turned away, and not what is wrong with what was sent. */
    private const SAID_ALIKE = [401, 403, 405, 429];

    private const REASONS = [
        400 => ['bad_request', 'Invalid request'],
        401 => ['unauthorized', 'Unauthorized'],
        403 => ['forbidden', 'Forbidden'],
        404 => ['not_found', 'Not found'],
        405 => ['method_not_allowed', 'Method not allowed'],
        409 => ['conflict', 'Conflict'],
        415 => ['unsupported_media_type', 'Unsupported media type'],
        422 => ['unprocessable_entity', 'Invalid request'],
        429 => ['too_many_requests', 'Too many requests'],
    ];

    /** The same in other languages, each with what tells that a website speaks it when it turns somebody away. */
    private const IN_ITS_LANGUAGE = [
        // Catalan
        ['/(?<!\p{L})(?:autoritzat|autoritzada|accés|sessió|trobat|sol·licitud|usuari|contrasenya|permís)(?!\p{L})/iu', [400 => 'Sol·licitud no vàlida', 401 => 'No autoritzat', 403 => 'Accés denegat', 404 => 'No trobat', 405 => 'Mètode no permès', 409 => 'Conflicte', 415 => 'Tipus de contingut no admès', 422 => 'Dades no vàlides', 429 => 'Massa sol·licituds']],
        // Portuguese
        ['/(?<!\p{L})(?:não|acesso|sessão|usuário|utilizador|senha|solicitação|você)(?!\p{L})/iu', [400 => 'Solicitação inválida', 401 => 'Não autorizado', 403 => 'Acesso negado', 404 => 'Não encontrado', 405 => 'Método não permitido', 409 => 'Conflito', 415 => 'Tipo de conteúdo não suportado', 422 => 'Dados inválidos', 429 => 'Muitas solicitações']],
        // Spanish
        ['/(?<!\p{L})(?:autorizado|autorizada|sesión|sesion|acceso|solicitud|contraseña|permisos?|denegado|debes|usuario|inicia|iniciar|encontrado|válid[oa]|inválid[oa]|credenciales|requerid[oa])(?!\p{L})/iu', [400 => 'Solicitud no válida', 401 => 'No autorizado', 403 => 'Acceso denegado', 404 => 'No encontrado', 405 => 'Método no permitido', 409 => 'Conflicto', 415 => 'Tipo de contenido no admitido', 422 => 'Datos no válidos', 429 => 'Demasiadas solicitudes']],
        // Italian
        ['/(?<!\p{L})(?:autorizzato|autorizzata|accesso|sessione|utente|richiesta|negato|devi|effettua|credenziali)(?!\p{L})/iu', [400 => 'Richiesta non valida', 401 => 'Non autorizzato', 403 => 'Accesso negato', 404 => 'Non trovato', 405 => 'Metodo non consentito', 409 => 'Conflitto', 415 => 'Tipo di contenuto non supportato', 422 => 'Dati non validi', 429 => 'Troppe richieste']],
        // French
        ['/(?<!\p{L})(?:autorisée?|accès|utilisateur|requête|connexion|connecter|connectée?|refusée?|introuvable|veuillez|identifiants)(?!\p{L})/iu', [400 => 'Requête invalide', 401 => 'Non autorisé', 403 => 'Accès refusé', 404 => 'Introuvable', 405 => 'Méthode non autorisée', 409 => 'Conflit', 415 => 'Type de contenu non pris en charge', 422 => 'Données invalides', 429 => 'Trop de requêtes']],
        // German
        ['/(?<!\p{L})(?:nicht|zugriff|anmelden|anmeldung|sitzung|ungültige?|anfrage|benutzer|berechtigung|verweigert)(?!\p{L})/iu', [400 => 'Ungültige Anfrage', 401 => 'Nicht autorisiert', 403 => 'Zugriff verweigert', 404 => 'Nicht gefunden', 405 => 'Methode nicht erlaubt', 409 => 'Konflikt', 415 => 'Nicht unterstützter Medientyp', 422 => 'Ungültige Daten', 429 => 'Zu viele Anfragen']],
        // Dutch
        ['/(?<!\p{L})(?:niet|toegang|sessie|gebruiker|ongeldige?|aanvraag|inloggen|geweigerd)(?!\p{L})/iu', [400 => 'Ongeldige aanvraag', 401 => 'Niet geautoriseerd', 403 => 'Toegang geweigerd', 404 => 'Niet gevonden', 405 => 'Methode niet toegestaan', 409 => 'Conflict', 415 => 'Niet-ondersteund mediatype', 422 => 'Ongeldige gegevens', 429 => 'Te veel verzoeken']],
        // Polish
        ['/(?<!\p{L})(?:brak|dostępu?|zaloguj|sesja|użytkownik|nieautoryzowany|nieprawidłow[ye]|odmowa)(?!\p{L})/iu', [400 => 'Nieprawidłowe żądanie', 401 => 'Brak autoryzacji', 403 => 'Odmowa dostępu', 404 => 'Nie znaleziono', 405 => 'Niedozwolona metoda', 409 => 'Konflikt', 415 => 'Nieobsługiwany typ danych', 422 => 'Nieprawidłowe dane', 429 => 'Zbyt wiele żądań']],
        // Turkish
        ['/(?<!\p{L})(?:yetkisiz|yetkiniz|erişim|oturum|giriş|geçersiz|kullanıcı)(?!\p{L})/iu', [400 => 'Geçersiz istek', 401 => 'Yetkisiz erişim', 403 => 'Erişim engellendi', 404 => 'Bulunamadı', 405 => 'Yönteme izin verilmiyor', 409 => 'Çakışma', 415 => 'Desteklenmeyen içerik türü', 422 => 'Geçersiz veri', 429 => 'Çok fazla istek']],
    ];

    /** A reason in the language of a sentence that the website says itself, and with a small letter first where it does so. */
    private static function inTheWordsOf(string $sentence, int $status): string
    {
        $said = (self::REASONS[$status] ?? self::REASONS[400])[1];
        foreach (self::IN_ITS_LANGUAGE as [$spokenWith, $own]) {
            if (preg_match($spokenWith, $sentence) === 1) {
                $said = $own[$status] ?? $own[400];
                break;
            }
        }
        return (preg_match('/^\p{Ll}/u', $sentence) === 1 ? lcfirst($said) : $said) . (preg_match('/[.!]$/D', $sentence) === 1 ? '.' : '');
    }

    /** Writes a code the way another one is written: not_found, NOT_FOUND, not-found, NotFound. */
    private static function inTheStyleOf(string $like, string $code): string
    {
        if (preg_match('/^[A-Z0-9_]+$/D', $like) === 1) {
            return strtoupper($code);
        }
        if (preg_match('/^(?:[A-Z][a-z0-9]+)+$/D', $like) === 1) {
            return str_replace(' ', '', ucwords(str_replace('_', ' ', $code)));
        }
        return strpos($like, '-') !== false ? str_replace('_', '-', $code) : $code;
    }

    /** What is a code in an answer, and no sentence. */
    private const A_CODE = '/^[A-Za-z0-9]+(?:[_-][A-Za-z0-9]+)+$|^[A-Z]{4,}$|^(?:[A-Z][a-z0-9]+){2,}$/D';

    /**
     * A refusal in the website's own words: like one it gave at another address, for another reason.
     * Null where that one is not written in a way that can be followed.
     *
     * @param array{status: int, type: string, body: string, path: string}|null $words what the website says when it turns something away under its API, and how it writes it
     * @param float $at the time, in seconds
     */
    public static function refusalLike(?array $words, int $status, string $path, float $at): ?string
    {
        $written = $words === null ? null : json_decode($words['body']);
        $count = $written instanceof \stdClass ? count((array) $written) : 0;
        if ($count === 0 || $count > 8) {
            return null;
        }
        [$code] = self::REASONS[$status] ?? self::REASONS[400];
        $anew = static function ($value, int $depth) use (&$anew, $words, $status, $path, $at, $code) {
            if ($value === $words['status'] || $value === (string) $words['status']) {
                return is_int($value) ? $status : (string) $status;
            }
            if (is_string($value)) {
                if ($value === $words['path']) {
                    return $path;
                }
                if (preg_match('/^\d{4}-\d\d-\d\dT[\d:.]+Z$/D', $value) === 1) {
                    $thousandths = (int) floor($at * 1000 + 0.0005);
                    return substr(gmdate('Y-m-d\TH:i:s', intdiv($thousandths, 1000)) . sprintf('.%03dZ', $thousandths % 1000), 0, strlen($value) - 1) . 'Z';
                }
                if ($status === $words['status'] && in_array($status, self::SAID_ALIKE, true)) {
                    return $value;
                }
                return preg_match(self::A_CODE, $value) === 1 ? self::inTheStyleOf($value, $code) : self::inTheWordsOf($value, $status);
            }
            if (is_array($value)) {
                return [];
            }
            if ($value instanceof \stdClass && $depth < 2) {
                $all = new \stdClass();
                foreach (get_object_vars($value) as $name => $inner) {
                    $all->{$name} = $anew($inner, $depth + 1);
                }
                return $all;
            }
            return $value;
        };
        $how = self::howWritten($words['body']);
        $spaces = preg_match('/^\{\n( +)/', $words['body'], $is) === 1 ? $is[1] : '';
        $text = (string) json_encode($anew($written, 0), $how | ($spaces === '' ? 0 : JSON_PRETTY_PRINT));
        return $spaces === '' ? $text : (string) preg_replace_callback('/^(?: {4})+/m', static function (array $before) use ($spaces): string {
            return str_repeat($spaces, intdiv(strlen($before[0]), 4));
        }, $text);
    }

    /** How a website writes its JSON: PHP writes a slash, and every letter that is not plain, in its own way, unless it is told not to. */
    private static function howWritten(string $json): int
    {
        return (strpos($json, '\/') === false ? JSON_UNESCAPED_SLASHES : 0) | (preg_match('/\\\\u[0-9a-f]{4}/i', $json) === 1 ? 0 : JSON_UNESCAPED_UNICODE);
    }

    /**
     * The very words of a refusal, said of another address, for the same reason and a moment later.
     *
     * @param array{status: int, type: string, body: string, path: string} $words
     */
    public static function refusalAgain(array $words, string $path, float $at): string
    {
        $written = static function (string $address) use ($words): string {
            return (string) json_encode($address, self::howWritten($words['body']));
        };
        $said = str_replace($written($words['path']), $written($path), $words['body']);
        return (string) preg_replace_callback('/(?<=")\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?=[.Z+-])/', static function () use ($at): string {
            return gmdate('Y-m-d\TH:i:s', (int) $at);
        }, $said);
    }

    /**
     * What the website says of the address it was asked for, as it would say it of the one that was sent: with
     * what was sent in the place of the names that were made up (placeOf), and with the method. apostrophe is
     * how the website writes one in a page.
     *
     * @param array<int, array{0: string, 1: string}> $names
     */
    public static function saidOf(string $text, array $names, string $method, bool $isHtml, string $apostrophe = '&#39;'): string
    {
        $told = $method === 'GET' ? $text : (string) preg_replace('/\b((?:Cannot|Route|Method|method) )GET\b/', '${1}' . $method, $text);
        $put = static function (string $piece, callable $as) use ($names): string {
            foreach ($names as [$name, $asked]) {
                for ($at = strpos($piece, $name); $at !== false; $at = strpos($piece, $name, $at + strlen($so))) {
                    $so = $as($asked, substr($piece, max(0, $at - 2), min(2, $at)));
                    $piece = substr_replace($piece, $so, $at, strlen($name));
                }
            }
            return $piece;
        };
        if (!$isHtml) {
            return $put($told, static function (string $asked): string {
                return $asked;
            });
        }
        // What of an address as servers write it has a meaning of its own in a page, and in a script.
        $inPage = static function (string $asked) use ($apostrophe): string {
            return str_replace(['&', "'"], ['&amp;', $apostrophe], $asked);
        };
        $inScript = static function (string $asked, string $before): string {
            // Some websites have it in a text that stands in a string of its own.
            return $before === '\\"' ? str_replace(['&', '<', '>'], ['\u0026', '\u003c', '\u003e'], $asked) : strtr($asked, ['&' => '%26', "'" => '%27', '(' => '%28', ')' => '%29', '*' => '%2A']);
        };
        $said = '';
        $isInScript = false;
        foreach (preg_split('~(?=</?script\b)~i', $told) ?: [$told] as $piece) {
            if (preg_match('~^<(/?)script\b~i', $piece, $is) === 1) {
                $isInScript = $is[1] === '';
            }
            $said .= $put($piece, $isInScript ? $inScript : $inPage);
        }
        return $said;
    }

    /** What a website says of an address it has not got, as it would say of one where the method is wrong: most write both alike. */
    public static function asAnother(string $text): string
    {
        return (string) preg_replace_callback('/\b(?:404|not found)\b/i', static function (array $said): string {
            $like = $said[0];
            return $like === '404' ? '405' : ($like === strtoupper($like) ? 'METHOD NOT ALLOWED' : ($like === ucwords($like) ? 'Method Not Allowed' : ($like === ucfirst($like) ? 'Method not allowed' : 'method not allowed')));
        }, $text);
    }

    /** What is no more than a name somebody signs in with. */
    private const PLAIN_NAME = '/^[A-Za-z0-9_.@+-]{1,60}$/D';
    private const PASSWORD = '/pass|pwd|secret|pin|token|otp|code/i';
    /** Fields that say a form is the website's own, by the names that frameworks give them. */
    private const PROOF_NAME = '/csrf|xsrf|authenticity|nonce|^_token$|^form_(?:key|token)$|requestverification/iD';
    /** What the same is called in many a website in PHP. It is that only beside a password: alone it may be what somebody signs in with. */
    private const PROOF_BESIDE = '/^(?:_?token|form_key|form_token|form_build_id|login_token|user_token)$/iD';
    private const PASSWORD_ITSELF = '/pass|pwd/i';
    private const PROOF_OF_FORM = '/^(?!.*(?:\.\.|\/\/|%2e%2e|%00|%0[ad]))[A-Za-z0-9_|%.~+\/=:-]{8,300}$/iD';
    private const MOST_SENT = 20;

    /**
     * A sign-in that cannot be right, made from the one that was sent: with the same fields, and a made-up
     * password. The website then says what it says to anybody whose password is wrong. Nothing of what was
     * sent goes along but a plain name, and what the website's own form put in. Where it holds no password
     * it is one with nothing in it at all: with a name alone many a website sends somebody a message. Null
     * for one that is sent in pieces, as files are.
     *
     * kind is "wrong", "empty" or "broken": one without a password is answered in another way than one with a
     * wrong one, and so is one that cannot be read. names are the mail addresses in it, by field: the
     * website may say them back.
     *
     * @param callable(): string $madeUp
     * @return array{body: string, kind: string, names: array<string, string>}|null
     */
    public static function wrongSignIn(string $type, string $sent, callable $madeUp): ?array
    {
        $isForm = preg_match('~^application/x-www-form-urlencoded\b~i', trim($type)) === 1;
        $isJson = preg_match('~^application/json\b~i', trim($type)) === 1;
        $empty = ['body' => '', 'kind' => 'empty', 'names' => []];
        if (preg_match('~^multipart/~i', trim($type)) === 1) {
            return null;
        }
        if ((!$isForm && !$isJson) || trim($sent) === '') {
            return $empty;
        }
        $fields = [];
        if ($isForm) {
            foreach (explode('&', $sent) as $pair) {
                if ($pair !== '') {
                    $fields[] = array_map('urldecode', explode('=', $pair, 2) + [1 => '']);
                }
            }
        } else {
            $said = json_decode($sent);
            if ($said === null && strtolower(trim($sent)) !== 'null') {
                return ['body' => '{', 'kind' => 'broken', 'names' => []];
            }
            foreach ($said instanceof \stdClass ? get_object_vars($said) : [] as $name => $value) {
                $fields[] = [(string) $name, $value];
            }
        }
        $beside = preg_grep(self::PASSWORD_ITSELF, array_column($fields, 0)) !== [];
        $isProof = static function (string $name) use ($beside): bool {
            return preg_match(self::PROOF_NAME, $name) === 1 || ($beside && preg_match(self::PROOF_BESIDE, $name) === 1);
        };
        $isPassword = static function (string $name) use ($isProof): bool {
            return preg_match(self::PASSWORD, $name) === 1 && !$isProof($name);
        };
        if (count($fields) > self::MOST_SENT || array_filter(array_column($fields, 0), $isPassword) === []) {
            return $isForm ? $empty : ['body' => '{}'] + $empty;
        }
        $wrong = [];
        foreach ($fields as [$name, $value]) {
            if (preg_match('/^[A-Za-z0-9_.\[\]-]{1,60}$/D', $name) !== 1 || $name === '__proto__') {
                continue;
            }
            if ($isProof($name)) {
                if (is_string($value) && preg_match(self::PROOF_OF_FORM, $value) === 1) {
                    $wrong[] = [$name, $value];
                }
            } elseif ($isPassword($name)) {
                $wrong[] = [$name, $madeUp()];
            } elseif (is_string($value)) {
                $wrong[] = [$name, $value === '' || preg_match(self::PLAIN_NAME, $value) === 1 ? $value : 'user'];
            } elseif (is_bool($value) || is_int($value)) {
                $wrong[] = [$name, $value];
            }
        }
        $names = array_filter(array_column($wrong, 1, 0), static function ($value) {
            return is_string($value) && strpos($value, '@') !== false;
        });
        if (!$isForm) {
            return ['body' => (string) json_encode((object) array_column($wrong, 1, 0), JSON_UNESCAPED_SLASHES), 'kind' => 'wrong', 'names' => $names];
        }
        return ['body' => implode('&', array_map(static function (array $field): string {
            return str_replace('%2A', '*', urlencode($field[0]) . '=' . urlencode((string) $field[1]));
        }, $wrong)), 'kind' => 'wrong', 'names' => $names];
    }

    /**
     * A call over XML-RPC that asks for the same and says nothing: the method that was called, and in the place
     * of everything that was written something made up. Numbers stay, and so does how many things were said.
     * What cannot be read is answered as something that cannot be read.
     *
     * @param callable(): string $madeUp
     */
    public static function wrongCall(string $xml, callable $madeUp): string
    {
        $method = '~<methodName>\s*([A-Za-z0-9_.]{1,80})\s*</methodName>~';
        if (preg_match($method, $xml, $is) !== 1 || strpos($xml, '</methodCall>') === false) {
            return '<methodCall>';
        }
        $said = static function (string $value) use ($madeUp): string {
            return preg_match('~^\s*<(int|i4|boolean)>\s*(-?\d{1,10})\s*</\1>\s*$~D', $value, $number) === 1 ? "<$number[1]>$number[2]</$number[1]>" : '<string>' . $madeUp() . '</string>';
        };
        $calls = static function (string $params) use ($said): string {
            preg_match_all('~<param>\s*<value>(.*?)</value>\s*</param>~s', $params, $each);
            return implode('', array_map(static function ($value) use ($said) {
                return '<param><value>' . $said($value) . '</value></param>';
            }, array_slice($each[1], 0, 20)));
        };
        $params = $calls($xml);
        if ($is[1] === 'system.multicall') {
            // Many calls in one. Each of them is as wrong as the next.
            preg_match_all('~<name>\s*methodName\s*</name>\s*<value>\s*(?:<string>\s*)?([A-Za-z0-9_.]{1,80})~', $xml, $each);
            $params = '<param><value><array><data>' . implode('', array_map(static function ($name) use ($madeUp) {
                $two = '<value><string>' . $madeUp() . '</string></value><value><string>' . $madeUp() . '</string></value>';
                return "<value><struct><member><name>methodName</name><value><string>$name</string></value></member><member><name>params</name><value><array><data>$two</data></array></value></member></struct></value>";
            }, array_slice($each[1], 0, 50))) . '</data></array></value></param>';
        }
        return "<?xml version=\"1.0\"?><methodCall><methodName>$is[1]</methodName><params>$params</params></methodCall>";
    }

    /** The cookies that go with a form's own proof that it is the website's: a sign-in without them is turned away for another reason than its password. */
    public static function proofCookies(string $cookies): string
    {
        return implode('; ', array_slice(array_filter(array_map('trim', explode(';', $cookies)), static function ($pair) {
            [$name, $value] = explode('=', $pair, 2) + [1 => ''];
            return preg_match('/csrf|xsrf/i', $name) === 1 && preg_match('/^[A-Za-z0-9_.-]+$/D', $name) === 1 && preg_match(self::PROOF_OF_FORM, $value) === 1;
        }), 0, 4));
    }
}
