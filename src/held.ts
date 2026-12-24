// What a held visitor's request comes to, as far as it can be worked out from what it sent and from
// what the website says. Nothing here asks anybody anything.
//
// Being held must not be felt. Whoever is held gets, at each of the website's addresses, the very
// answer a stranger gets there: the same words, the same headers, and no more of them. So the
// website itself answers wherever that can be had (view.ts). What a held visitor sends is taken out
// of its request before that. A page number, a word it looks for, or what one of the website's own
// links says is not taken out: it can be no more than it looks like, and a website that forgets
// which page somebody is on would be noticed.
//
// The same is in php/cantic-decoy/lib/Held.php.

import { signsOf } from "./hunt.js";
import { fieldsIn } from "./small.js";

// ---- The address.

/** What of a query says no more than it looks like: how its name reads, and how its value does. */
const HARMLESS: [name: RegExp, value: RegExp][] = [
    // A place in a list: hundreds of them, and never a whole table at once.
    [/^(?:page|p|pg|paged|offset|start)$/i, /^\d{1,4}$/],
    [/^(?:limit|per_page|perpage|page_size|pagesize|size)$/i, /^(?:\d{1,2}|100)$/],
    [/^(?:q|query|search|s|term|keyword|keywords)$/i, /^[\p{L}\p{Nd}]+(?:[ -][\p{L}\p{Nd}]+){0,4}$/u],
    [/^(?:lang|language|locale|hl)$/i, /^[a-z]{2}(?:[-_][a-z]{2})?$/i],
    [/^(?:utm_[a-z]{1,20}|gclid|fbclid|msclkid)$/i, /^[\w.-]{1,200}$/],
    // What the pages of Next.js put behind an address of their own when they fetch it.
    [/^_rsc$/, /^[\w-]{1,24}$/],
];
const LONGEST_QUERY = 1000;
const MOST_PAIRS = 20;

/** What a piece of an address says, or null for one that cannot be read. */
function readAs(written: string): string | null {
    try {
        return decodeURIComponent(written);
    } catch {
        return null;
    }
}

/** The same in a query, where a plus stands for a space. */
const readInQuery = (written: string) => readAs(written.replace(/\+/g, " "));

/** What the website's own pages link to, as linksIn found it: these say no more than the website does. */
export interface Linked {
    has(key: string): boolean;
}

/** A trick is a trick, also where somebody planted it as a link. */
const isTrick = (target: string) => signsOf({ method: "GET", target, headers: new Headers() }).length > 0;

/** A part of an address that can be no more than it looks like: letters in whatever alphabet, numbers and plain marks, and a name with an @ in front. */
const PLAIN_PART = /^@?[\p{L}\p{M}\p{Nd}._~-]*$/u;
/** What kind of file a name says it is of. */
const KIND_OF_FILE = /\.[a-z0-9]{1,5}$/i;
const MOST_PARTS = 60;

/** What the website is asked for in the place of the address that was sent. */
export interface Place {
    plain: string;
    /** The names in it that were made up, each with what it stands for, as servers write that. */
    names: [madeUp: string, asked: string][];
    /** The address as it was sent, where it says the same in another way. */
    spelled?: string;
}

/** A part of an address as servers write it: whatever could be more than a part of an address stands in numbers. */
export const writtenOut = (part: string): string =>
    part.replace(/%(?![0-9a-f]{2})|[^A-Za-z0-9._~%!$&'()*+,;=:@|-]/giu, (one) => Array.from(new TextEncoder().encode(one), (byte) => `%${byte.toString(16).toUpperCase().padStart(2, "0")}`).join(""));

/**
 * What the website is asked for in the place of an address. A plain one is asked for as it was sent, and
 * so is one that the website's own pages lead to. A part of any other that is not plain never gets to
 * the website. It is a name the website has not got: in its place goes one that was made up, so
 * that the website says what it says to anybody who asks for what is not there.
 */
export async function placeOf(sent: string, linked: Linked, madeUp: (part: string) => Promise<string>): Promise<Place> {
    if (linked.has(sent) && !isTrick(sent)) {
        return { plain: sent, names: [] };
    }
    const parts = sent.replace(/^\//, "").split("/").slice(0, MOST_PARTS);
    const [plain, names]: [string[], Place["names"]] = [[], []];
    let isSpelled = false;
    for (const [at, part] of parts.entries()) {
        const said = readAs(part);
        if (part === "" && at > 0) {
            // Two slashes together say no more than one. At the very beginning they could be read as another host.
            const isLast = at === parts.length - 1;
            isSpelled ||= !isLast;
            plain.push(...(isLast ? [""] : []));
        } else if (said === null || said === "." || said === ".." || !PLAIN_PART.test(said) || (part === "" && parts.length > 1)) {
            const name = (await madeUp(part)) + (KIND_OF_FILE.exec(part)?.[0] ?? "");
            plain.push(name);
            names.push([name, writtenOut(part)]);
        } else {
            const usual = encodeURIComponent(said).replace(/^%40/, "@");
            const isUsual = usual.toLowerCase() === part.toLowerCase();
            isSpelled ||= !isUsual;
            plain.push(isUsual ? part : usual);
        }
    }
    return { plain: `/${plain.join("/")}`, names, ...(isSpelled && names.length === 0 ? { spelled: sent } : {}) };
}

/** Whether one of the website's own links says the same at this address. Where they name one number, another is as good. */
const isLinked = (linked: Linked, pathname: string, name: string, value: string) => linked.has(`${pathname}?${name}=${value}`) || (/^\d{1,12}$/.test(value) && linked.has(`${pathname}?${name}=#`));

/**
 * What of a query a held visitor may still ask at an address, as it was sent: with its question mark,
 * or nothing. Letters and spaces alone can still be a trick: those the plugin knows never stay. And a
 * number that names one record stays only where the website's own pages lead to such records: many a
 * hole is an address that forgets to ask who is asking, once it is told which record.
 */
export function harmlessPart(search: string, pathname: string, linked: Linked): string {
    if (search.length < 2 || search.length > LONGEST_QUERY) {
        return "";
    }
    const kept = search
        .slice(1)
        .split("&")
        .slice(0, MOST_PAIRS)
        .filter((pair) => {
            const equals = pair.indexOf("=");
            const [name, value] = [readInQuery(equals < 0 ? pair : pair.slice(0, equals)), readInQuery(equals < 0 ? "" : pair.slice(equals + 1))];
            return name !== null && value !== null && (HARMLESS.some(([called, looks]) => called.test(name) && looks.test(value)) || isLinked(linked, pathname, name, value)) && !isTrick(`/?${pair}`);
        });
    return kept.length === 0 ? "" : `?${kept.join("&")}`;
}

const MOST_LINKS = 500;
const LONGEST_VALUE = 200;
/** A link in a page: in what leads somewhere, in what is loaded, and in what a page's data says. */
const LINKS = /\s(?:href|src|action)\s{0,3}=\s{0,3}(?:"([^"<>]{1,1000})"|'([^'<>]{1,1000})')|\ssrcset\s{0,3}=\s{0,3}"([^"<>]{1,8000})"|"((?:https?:(?:\\?\/){2}[^"\\\s\/<>]{1,253})?\\?\/(?:[^"\\\s<>]|\\u0026|\\\/){1,1000})"/gi;
/** What a website hands out as a file of its own, and not as a page. */
const DOCUMENT = /\.(?:pdf|docx?|xlsx?|pptx?|odt|ods|csv|zip|gz|7z|rar|epub|txt)$/i;

/**
 * What a link of the website's says, for telling later that somebody asks for no more than that: each
 * part of its query with the address it belongs to (isLinked), and the address itself where it is a
 * file's, or is not plain. at is the address of what the link stands in, and host the website's name.
 */
export function saidByLink(written: string, at: string, host: string): string[] {
    let link: URL;
    try {
        link = new URL(written.replace(/&(?:amp|#38|#x26);|\\u0026/gi, "&").replace(/\\\//g, "/"), `http://${host === "" ? "plain.invalid" : host}${at}`);
    } catch {
        return [];
    }
    if (!/^https?:$/.test(link.protocol) || (host !== "" && link.host.toLowerCase() !== host.toLowerCase())) {
        return [];
    }
    const isPlain = link.pathname.split("/").every((part) => PLAIN_PART.test(readAs(part) ?? "%"));
    const said = DOCUMENT.test(link.pathname) || !isPlain ? [link.pathname] : [];
    for (const pair of link.search.length > 1 ? link.search.slice(1, LONGEST_QUERY).split("&").slice(0, MOST_PAIRS) : []) {
        const equals = pair.indexOf("=");
        const [name, value] = [readInQuery(equals < 0 ? pair : pair.slice(0, equals)), readInQuery(equals < 0 ? "" : pair.slice(equals + 1))];
        if (name !== null && value !== null && name.length <= LONGEST_VALUE && value.length <= LONGEST_VALUE) {
            said.push(`${link.pathname}?${name}=${/^\d{1,12}$/.test(value) ? "#" : value}`);
        }
    }
    return said;
}

/** The same of every link in a page of the website's. */
export function linksIn(text: string, at: string, host: string): Set<string> {
    const found = new Set<string>();
    for (const [, one, other, several, said] of text.matchAll(LINKS)) {
        if (found.size >= MOST_LINKS) {
            break;
        }
        for (const link of several?.split(/,\s+/).map((entry) => entry.trim().split(/\s+/)[0]) ?? [one ?? other ?? said]) {
            saidByLink(link, at, host).forEach((key) => found.add(key));
        }
    }
    return found;
}

// ---- What else a request says.

/** What a name may be made of that a browser, or a program, goes by. Nothing in it can be more than a name. */
const NOT_IN_A_NAME = /[^\w .,;:()\/+@\[\]|=&*~#!?%-]/g;

export const plainAgent = (agent: string): string => agent.replace(NOT_IN_A_NAME, "").slice(0, 400);

/** Cookies that only say how somebody likes the website: without them it would change its language under their eyes. */
const PREFERENCES: [name: RegExp, value: RegExp][] = [
    [/^(?:next_locale|locale|lang|language|i18n|i18next|i18n_redirected|django_language|pll_language|wp-wpml_current_language)$/i, /^[a-z]{2,3}(?:[-_][a-z]{2,4})?$/i],
    [/^(?:theme|color[-_]?(?:mode|scheme|theme))$/i, /^(?:dark|light|system|auto)$/i],
    [/^(?:currency|country)$/i, /^[a-z]{2,3}$/i],
];

/** What of a visitor's cookies says no more than how it likes the website. */
export function preferencesIn(cookies: string | null): string {
    return (cookies ?? "")
        .split(";")
        .map((pair) => pair.trim())
        .filter((pair) => {
            const [name, value = ""] = pair.split("=");
            return PREFERENCES.some(([called, looks]) => called.test(name) && looks.test(value));
        })
        .join("; ");
}

/** The cookies the website gives a stranger, without those this visitor shows already: somebody who has one is not given it again with every page. */
export function newCookies(given: string[], cookies: string | null): string[] {
    const has = new Set((cookies ?? "").split(";").map((pair) => pair.split("=")[0].trim()));
    return given.filter((line) => !has.has(line.split("=")[0].trim()));
}

// ---- What would have changed something.

/** What a website says when it turns something away under its API, and how it writes it. */
export interface Words {
    status: number;
    type: string;
    body: string;
    pathname: string;
}

/** What a website says in the same words wherever it says it: why somebody is turned away, and not what is wrong with what was sent. */
const SAID_ALIKE = [401, 403, 405, 429];

const REASONS: Record<number, [code: string, said: string]> = {
    400: ["bad_request", "Invalid request"],
    401: ["unauthorized", "Unauthorized"],
    403: ["forbidden", "Forbidden"],
    404: ["not_found", "Not found"],
    405: ["method_not_allowed", "Method not allowed"],
    409: ["conflict", "Conflict"],
    415: ["unsupported_media_type", "Unsupported media type"],
    422: ["unprocessable_entity", "Invalid request"],
    429: ["too_many_requests", "Too many requests"],
};

/** The same in other languages, each with what tells that a website speaks it when it turns somebody away. */
const IN_ITS_LANGUAGE: [spokenWith: RegExp, said: Record<number, string>][] = [
    // Catalan
    [/(?<!\p{L})(?:autoritzat|autoritzada|accés|sessió|trobat|sol·licitud|usuari|contrasenya|permís)(?!\p{L})/iu, { 400: "Sol·licitud no vàlida", 401: "No autoritzat", 403: "Accés denegat", 404: "No trobat", 405: "Mètode no permès", 409: "Conflicte", 415: "Tipus de contingut no admès", 422: "Dades no vàlides", 429: "Massa sol·licituds" }],
    // Portuguese
    [/(?<!\p{L})(?:não|acesso|sessão|usuário|utilizador|senha|solicitação|você)(?!\p{L})/iu, { 400: "Solicitação inválida", 401: "Não autorizado", 403: "Acesso negado", 404: "Não encontrado", 405: "Método não permitido", 409: "Conflito", 415: "Tipo de conteúdo não suportado", 422: "Dados inválidos", 429: "Muitas solicitações" }],
    // Spanish
    [/(?<!\p{L})(?:autorizado|autorizada|sesión|sesion|acceso|solicitud|contraseña|permisos?|denegado|debes|usuario|inicia|iniciar|encontrado|válid[oa]|inválid[oa]|credenciales|requerid[oa])(?!\p{L})/iu, { 400: "Solicitud no válida", 401: "No autorizado", 403: "Acceso denegado", 404: "No encontrado", 405: "Método no permitido", 409: "Conflicto", 415: "Tipo de contenido no admitido", 422: "Datos no válidos", 429: "Demasiadas solicitudes" }],
    // Italian
    [/(?<!\p{L})(?:autorizzato|autorizzata|accesso|sessione|utente|richiesta|negato|devi|effettua|credenziali)(?!\p{L})/iu, { 400: "Richiesta non valida", 401: "Non autorizzato", 403: "Accesso negato", 404: "Non trovato", 405: "Metodo non consentito", 409: "Conflitto", 415: "Tipo di contenuto non supportato", 422: "Dati non validi", 429: "Troppe richieste" }],
    // French
    [/(?<!\p{L})(?:autorisée?|accès|utilisateur|requête|connexion|connecter|connectée?|refusée?|introuvable|veuillez|identifiants)(?!\p{L})/iu, { 400: "Requête invalide", 401: "Non autorisé", 403: "Accès refusé", 404: "Introuvable", 405: "Méthode non autorisée", 409: "Conflit", 415: "Type de contenu non pris en charge", 422: "Données invalides", 429: "Trop de requêtes" }],
    // German
    [/(?<!\p{L})(?:nicht|zugriff|anmelden|anmeldung|sitzung|ungültige?|anfrage|benutzer|berechtigung|verweigert)(?!\p{L})/iu, { 400: "Ungültige Anfrage", 401: "Nicht autorisiert", 403: "Zugriff verweigert", 404: "Nicht gefunden", 405: "Methode nicht erlaubt", 409: "Konflikt", 415: "Nicht unterstützter Medientyp", 422: "Ungültige Daten", 429: "Zu viele Anfragen" }],
    // Dutch
    [/(?<!\p{L})(?:niet|toegang|sessie|gebruiker|ongeldige?|aanvraag|inloggen|geweigerd)(?!\p{L})/iu, { 400: "Ongeldige aanvraag", 401: "Niet geautoriseerd", 403: "Toegang geweigerd", 404: "Niet gevonden", 405: "Methode niet toegestaan", 409: "Conflict", 415: "Niet-ondersteund mediatype", 422: "Ongeldige gegevens", 429: "Te veel verzoeken" }],
    // Polish
    [/(?<!\p{L})(?:brak|dostępu?|zaloguj|sesja|użytkownik|nieautoryzowany|nieprawidłow[ye]|odmowa)(?!\p{L})/iu, { 400: "Nieprawidłowe żądanie", 401: "Brak autoryzacji", 403: "Odmowa dostępu", 404: "Nie znaleziono", 405: "Niedozwolona metoda", 409: "Konflikt", 415: "Nieobsługiwany typ danych", 422: "Nieprawidłowe dane", 429: "Zbyt wiele żądań" }],
    // Turkish
    [/(?<!\p{L})(?:yetkisiz|yetkiniz|erişim|oturum|giriş|geçersiz|kullanıcı)(?!\p{L})/iu, { 400: "Geçersiz istek", 401: "Yetkisiz erişim", 403: "Erişim engellendi", 404: "Bulunamadı", 405: "Yönteme izin verilmiyor", 409: "Çakışma", 415: "Desteklenmeyen içerik türü", 422: "Geçersiz veri", 429: "Çok fazla istek" }],
];

/** A reason in the language of a sentence that the website says itself, and with a small letter first where it does so. */
function inTheWordsOf(sentence: string, status: number): string {
    const own = IN_ITS_LANGUAGE.find(([spokenWith]) => spokenWith.test(sentence))?.[1];
    const said = own === undefined ? (REASONS[status] ?? REASONS[400])[1] : (own[status] ?? own[400]);
    return (/^\p{Ll}/u.test(sentence) ? said.replace(/^[A-Z]/, (letter) => letter.toLowerCase()) : said) + (/[.!]$/.test(sentence) ? "." : "");
}

/** Writes a code the way another one is written: not_found, NOT_FOUND, not-found, NotFound. */
function inTheStyleOf(like: string, code: string): string {
    if (/^[A-Z0-9_]+$/.test(like)) {
        return code.toUpperCase();
    }
    if (/^(?:[A-Z][a-z0-9]+)+$/.test(like)) {
        return code.replace(/(?:^|_)([a-z])/g, (_, letter: string) => letter.toUpperCase());
    }
    return like.includes("-") ? code.replace(/_/g, "-") : code;
}

/** What is a code in an answer, and no sentence. */
const A_CODE = /^[A-Za-z0-9]+(?:[_-][A-Za-z0-9]+)+$|^[A-Z]{4,}$|^(?:[A-Z][a-z0-9]+){2,}$/;

/**
 * A refusal in the website's own words: like one it gave at another address, or for another reason.
 * Null where that one is not written in a way that can be followed.
 */
export function refusalLike(words: Words | null, status: number, pathname: string, at: number): string | null {
    let written: unknown;
    try {
        written = words === null ? null : JSON.parse(words.body);
    } catch {
        return null;
    }
    if (words === null || written === null || typeof written !== "object" || Array.isArray(written) || Object.keys(written).length === 0 || Object.keys(written).length > 8) {
        return null;
    }
    const [code] = REASONS[status] ?? REASONS[400];
    const anew = (value: unknown, depth: number): unknown => {
        if (value === words.status || value === String(words.status)) {
            return typeof value === "number" ? status : String(status);
        }
        if (typeof value === "string") {
            if (value === words.pathname) {
                return pathname;
            }
            if (/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value)) {
                return `${new Date(at).toISOString().slice(0, value.length - 1)}Z`;
            }
            if (status === words.status && SAID_ALIKE.includes(status)) {
                return value;
            }
            return A_CODE.test(value) ? inTheStyleOf(value, code) : inTheWordsOf(value, status);
        }
        if (Array.isArray(value)) {
            return [];
        }
        return value !== null && typeof value === "object" && depth < 2 ? Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, anew(inner, depth + 1)])) : value;
    };
    return JSON.stringify(anew(written, 0), null, /^\{\n( +)/.exec(words.body)?.[1].length);
}

/** What of an address as servers write it has a meaning of its own in a page, and in a script. */
const inPage = (asked: string) => asked.replace(/&/g, "&amp;").replace(/'/g, "&#39;");
const inScript = (asked: string) => asked.replace(/[&'()*]/g, (one) => `%${one.charCodeAt(0).toString(16).toUpperCase()}`);
/** What could end a script, or a line of it, the way Next.js writes that. */
const escaped = (text: string) => text.replace(/[&<>\u2028\u2029]/g, (one) => `\\u${one.charCodeAt(0).toString(16).padStart(4, "0")}`);

/** A value the way Next.js writes one into the script of a page: as JSON, in a string of its own. */
const inNextsScript = (value: unknown) => escaped(JSON.stringify(JSON.stringify(value)).slice(1, -1));

/** The parts of a query by name, the way Next.js goes by them: several of one name are together. */
function fieldsOf(query: string): [name: string, values: string[]][] {
    const byName = new Map<string, string[]>();
    for (const [name, value] of fieldsIn(query.replace(/^\?/, ""))) {
        const values = byName.get(name);
        if (values !== undefined) {
            values.push(value);
        } else if (name !== "__proto__") {
            byName.set(name, [value]);
        }
    }
    return [...byName];
}

/**
 * Next.js writes into the script of a page which address it was asked for. In a copy that is the one
 * that was sent, written as Next.js writes it: nothing in it can be more than text there. kept is what
 * of its query the website was asked with, and search all of it.
 */
export function nextsAddress(text: string, pathname: string, kept: string, search: string): string {
    const pairs = (query: string) => fieldsOf(query).flatMap(([name, values]) => values.map((value): [string, string] => [name, value]));
    const query = (said: string) => (said === "" ? "" : `?${said}`);
    const inOrder = (from: string) => query(new URLSearchParams(pairs(from)).toString());
    const byItself = (from: string) => query(pairs(from).map((pair) => pair.map(encodeURIComponent).join("=")).join("&"));
    const parts = (from: string) => inNextsScript((pathname + from).split("/"));
    // Version 16 has the query beside the address.
    const newest = (from: string) => `\\"c\\":${parts(inOrder(from))},\\"q\\":${inNextsScript(byItself(from))}`;
    if (text.includes(newest(kept))) {
        return text.replace(newest(kept), () => newest(search));
    }
    // Versions 15 and 14 have it in the name of the page's own part as well.
    const own = (from: string) => {
        const said = Object.fromEntries(fieldsOf(from).map(([name, values]) => [name, values.length > 1 ? values : values[0]]));
        return `${inNextsScript(Object.keys(said).length === 0 ? "__PAGE__" : `__PAGE__?${JSON.stringify(said)}`)},{}]`;
    };
    const older = [(from: string) => `\\"c\\":${parts(inOrder(from))}`, (from: string) => `\\"urlParts\\":${parts(from)}`].find((address) => text.includes(address(kept)));
    return older === undefined ? text : text.replace(older(kept), () => older(search)).replaceAll(own(kept), () => own(search));
}

/**
 * What the website says of the address it was asked for, as it would say it of the one that was sent:
 * with what was sent in the place of the names that were made up (placeOf), and with the method.
 */
export function saidOf(text: string, names: Place["names"], method: string, isHtml: boolean): string {
    const told = method === "GET" ? text : text.replace(/\b((?:Cannot|Route|Method|method) )GET\b/g, (_, before: string) => before + method);
    if (!names.some(([name]) => told.includes(name))) {
        return told;
    }
    const put = (piece: string, as: (asked: string, before: string) => string) => names.reduce((so, [name, asked]) => so.replaceAll(name, (_, at: number, whole: string) => as(asked, whole.slice(Math.max(0, at - 2), at))), piece);
    if (!isHtml) {
        return put(told, (asked) => asked);
    }
    // Next.js has it in a text that stands in a string of its own.
    const scripted = (asked: string, before: string) => (before === '\\"' ? escaped(asked) : inScript(asked));
    const pieces: string[] = [];
    let [from, isInScript] = [0, false];
    for (const found of told.matchAll(/<(\/?)script\b/gi)) {
        if ((found[1] === "/") === isInScript) {
            pieces.push(put(told.slice(from, found.index), isInScript ? scripted : inPage));
            [from, isInScript] = [found.index, !isInScript];
        }
    }
    return [...pieces, put(told.slice(from), isInScript ? scripted : inPage)].join("");
}

/** What is no more than a name somebody signs in with. */
const PLAIN_NAME = /^[\w.@+-]{1,60}$/;
const PASSWORD = /pass|pwd|secret|pin|token|otp|code/i;
/** Fields that say a form is the website's own, by the names that frameworks give them. */
const PROOF_NAME = /csrf|xsrf|authenticity|nonce|^_token$|^form_(?:key|token)$|requestverification/i;
const PROOF_OF_FORM = /^(?!.*(?:\.\.|\/\/|%2e%2e|%00|%0[ad]))[\w|%.~+\/=:-]{8,300}$/i;
const MOST_FIELDS = 20;

/** A sign-in that cannot be right. */
export interface Wrong {
    body: string;
    /** One without a password is answered in another way than one with a wrong one, and so is one that cannot be read. */
    kind: "wrong" | "empty" | "broken";
    /** The mail addresses in it, by field: the website may say them back. */
    names: Record<string, string>;
}
const EMPTY_SIGN_IN: Wrong = { body: "", kind: "empty", names: {} };

/**
 * A sign-in that cannot be right, made from the one that was sent: with the same fields, and a made-up
 * password. The website then says what it says to anybody whose password is wrong. Nothing of what was
 * sent goes along but a plain name, and what the website's own form put in. Where it holds no password
 * it is one with nothing in it at all: with a name alone many a website sends somebody a message. Null
 * for one that is sent in pieces, as files are.
 */
export function wrongSignIn(type: string, sent: string, madeUp: () => string): Wrong | null {
    const [isForm, isJson] = [/^application\/x-www-form-urlencoded\b/i.test(type.trim()), /^application\/json\b/i.test(type.trim())];
    if (/^multipart\//i.test(type.trim())) {
        return null;
    }
    if ((!isForm && !isJson) || sent.trim() === "") {
        return EMPTY_SIGN_IN;
    }
    let fields: [string, unknown][];
    try {
        const said: unknown = isForm ? null : JSON.parse(sent);
        fields = isForm ? fieldsIn(sent) : said !== null && typeof said === "object" && !Array.isArray(said) ? Object.entries(said) : [];
    } catch {
        return { body: "{", kind: "broken", names: {} };
    }
    const isPassword = (name: string) => PASSWORD.test(name) && !PROOF_NAME.test(name);
    if (fields.length > MOST_FIELDS || !fields.some(([name]) => isPassword(name))) {
        return isForm ? EMPTY_SIGN_IN : { ...EMPTY_SIGN_IN, body: "{}" };
    }
    const wrong: [string, unknown][] = [];
    for (const [name, value] of fields) {
        if (!/^[\w.\[\]-]{1,60}$/.test(name) || name === "__proto__") {
            continue;
        }
        if (PROOF_NAME.test(name)) {
            if (typeof value === "string" && PROOF_OF_FORM.test(value)) {
                wrong.push([name, value]);
            }
        } else if (isPassword(name)) {
            wrong.push([name, madeUp()]);
        } else if (typeof value === "string") {
            wrong.push([name, value === "" || PLAIN_NAME.test(value) ? value : "user"]);
        } else if (typeof value === "boolean" || Number.isSafeInteger(value)) {
            wrong.push([name, value]);
        }
    }
    const names = Object.fromEntries(wrong.filter((field): field is [string, string] => typeof field[1] === "string" && field[1].includes("@")));
    return { body: isForm ? new URLSearchParams(wrong as [string, string][]).toString() : JSON.stringify(Object.fromEntries(wrong)), kind: "wrong", names };
}

/** The cookies that go with a form's own proof that it is the website's: a sign-in without them is turned away for another reason than its password. */
export function proofCookies(cookies: string | null): string {
    return (cookies ?? "")
        .split(";")
        .map((pair) => pair.trim())
        .filter((pair) => {
            const [name, value] = [pair.slice(0, Math.max(0, pair.indexOf("="))), pair.slice(pair.indexOf("=") + 1)];
            return /csrf|xsrf/i.test(name) && /^[\w.-]+$/.test(name) && PROOF_OF_FORM.test(value);
        })
        .slice(0, 4)
        .join("; ");
}
