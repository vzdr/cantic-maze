// How the plugin tells something that is hunting for a way in from a visitor using the website.
//
// Everything here is decided on the website's own machine, from the request alone: its method,
// its address and its headers. What was sent with it is looked at in sent.ts. Nothing is sent anywhere.
//
// A sign is something no visitor's browser does by itself. Some are enough alone: a database
// command in an address, an attempt to climb out of a folder. Others are only odd: a header that
// claims the request comes from inside, a method browsers never use. One odd thing holds nobody;
// core.ts adds them up.
//
// A person may type anything into a search box. What is found in a field people write in freely
// is therefore only ever odd, never enough alone.
//
// What the signs look like is in rules.json (rules.ts). The maze service can switch the hunt off; it
// cannot add a sign of its own.

import { bare } from "./address.js";
import type { Shows } from "./given.js";
import { ORDINARY, type Rules, rules, type Steps, toTheEnd } from "./rules.js";
import { fieldsIn, IS_UTF8 } from "./small.js";

export type Sign =
    | "bait"
    | "stolen"
    | "marked"
    | "tripwire"
    | "called-out"
    | "traversal"
    | "injection"
    | "script"
    | "template"
    | "command"
    | "cloud-keys"
    | "header-split"
    | "pollution"
    | "exploit"
    | "tool"
    | "loot"
    | "harvest"
    | "accounts"
    | "forged"
    | "walked"
    | "refused"
    | "rejected"
    | "sign-in"
    | "many-names"
    | "census"
    | "disguise"
    | "mask"
    | "verb"
    | "bare-admin"
    | "probe";

/** What a request showed: the sign, the header it was read from when it was read from one, and the fields it was in, for a probe and for what stood in a form. */
export interface Found {
    sign: Sign;
    header?: string;
    about?: string;
    /** Whether it stood in what was sent with the request, and not in its address or its headers. */
    isSent?: boolean;
    /** Whether it stood in a search that a program asked for. It may pass on what one of its own visitors typed. */
    isPassedOn?: boolean;
}

export interface Asked {
    method: string;
    /** The address from its first slash, with its query, as close to how it was sent as the platform gives it. */
    target: string;
    headers: Headers;
    /** Whether the website's own server or network sent it: it is given the credit of somebody who is signed in. */
    isOwn?: boolean;
}

/** Whether what was found is enough, by itself, to hold a visitor. */
export function isSure(found: Found): boolean {
    return !rules().signs.odd.has(found.sign);
}

/** The most of an address that is looked at: as much as servers let through at all. */
const PATH_LIMIT = 16 * 1024;
const QUERY_LIMIT = 16 * 1024;
/** So many different fields are read one by one. What comes after them is read as one text: nothing is hidden by what stands before it. */
const MOST_FIELDS = 240;

/** Text with something else in the place of what stands between two marks, and of the marks. One that is never closed is none, and is looked for only once. */
export function withoutBetween(text: string, opened: string, closed: string, into: (said: string) => string): string {
    let [read, at] = ["", 0];
    for (let opens = text.indexOf(opened); opens >= 0; opens = text.indexOf(opened, at)) {
        const closes = text.indexOf(closed, opens + opened.length);
        if (closes < 0) {
            break;
        }
        read += text.slice(at, opens) + into(text.slice(opens + opened.length, closes));
        at = closes + closed.length;
    }
    return read + text.slice(at);
}

/** Text without the comments a database ignores. One that begins with an exclamation mark is no comment to some databases: they do what it says. */
const withoutComments = (text: string): string => withoutBetween(text, "/*", "*/", (said) => (said.startsWith("!") ? ` ${said.slice(1).replace(/^\d{1,6}/, "")} ` : "  "));

/**
 * Other ways to write a dot, and a slash, that some servers take for one: in more bytes than it needs, or by its number.
 * In Korean, Chinese and Japanese the same bytes are ordinary letters. So they show nothing by themselves: only what they
 * spell together with what is around them does.
 */
const ODDLY_WRITTEN = /%(?:c[01]%|e0%80|f0%80|f8%80|fc%80|u[0-9a-f])/i;
const A_DOT = /%(?:c0(?:%(?:ae|2e|5e|ee|fe)|\.)|e0%80%ae|f0%80%80%ae|f8%80%80%80%ae|fc%80%80%80%80%ae|u(?:002e|ff0e|2024))/gi;
const A_SLASH = /%(?:c0%(?:af|2f|5c|9v|qf)|c1%(?:9c|1c|8s|af|pc)|e0%80%af|f0%80%80%af|f8%80%80%80%af|fc%80%80%80%80%af|u(?:002f|005c|2215|2216|ff0f|ff3c|efc8|f025))/gi;
/** Text with every dot and slash written as everybody writes them. */
export const asWritten = (raw: string): string => (ODDLY_WRITTEN.test(raw) ? raw.replace(A_DOT, ".").replace(A_SLASH, "/") : raw);

/** Text without its percent signs. One that is not written in UTF-8, as many an older website's, is read as far as anybody can: what is plain in it. */
function decoded(text: string): string {
    const plainly = () => text.replace(/%([0-7][0-9a-f]|a0)/gi, (_, hex: string) => (hex.toLowerCase() === "a0" ? " " : String.fromCharCode(parseInt(hex, 16))));
    if (!IS_UTF8.test(text)) {
        return plainly();
    }
    try {
        return decodeURIComponent(text);
    } catch {
        // Some of what looks like UTF-8 is none.
        return plainly();
    }
}

/** What each address was asked with. It is wanted several times for one request, and taken apart once. */
const queries = new WeakMap<URL, [name: string, value: string][]>();

/** The fields that an address was asked with, each with its name and what it says. */
export function queryOf(url: URL): [name: string, value: string][] {
    let fields = queries.get(url);
    if (fields === undefined) {
        fields = fieldsIn(url.search.slice(1));
        queries.set(url, fields);
    }
    return fields;
}

/** Text as it is compared: decoded, lower-cased, and with the comments and long gaps a database ignores taken out. */
function readable(raw: string): string {
    let text = asWritten(raw).replace(/\+/g, " ");
    // Twice: an address hidden by encoding it a second time is read all the same.
    for (let round = 0; round < 2 && /%[0-9a-f]{2}/i.test(text); round++) {
        text = asWritten(decoded(text));
    }
    return (
        withoutComments(text)
            .toLowerCase()
            // A database takes many a letter that nobody sees for a space. Where a new line begins stays, but only once.
            .replace(/[\0-\x09\x0b\x0c\x0e-\x20\x7f\x85\xa0]+/g, " ")
            .replace(/(?: ?\n){2,}/g, "\n")
            // Many short words in quotes, one after the other, only stand there to hide what comes after them.
            .replace(/(?:(['"`])[^'"`]{0,8}\1[ \n]?){8,}/g, "")
    );
}

/** isBare is whether whoever wrote it is signed in to nothing. */
function signsInText(text: string, goBy: Rules, isBare = true): Sign[] {
    const signs: Sign[] = [];
    for (const [sign, looksLike] of isBare ? [...goBy.signs.inText, ...goBy.signs.inBare] : goBy.signs.inText) {
        if (!signs.includes(sign as Sign) && looksLike.test(text)) {
            signs.push(sign as Sign);
        }
    }
    return signs;
}

/** Who sends something: whether they are signed in to nothing, whether it is a program that somebody runs by hand, and whether it is a service that calls the website with what its own customers wrote. */
export interface Sender {
    isBare: boolean;
    isTool: boolean;
    isPassingOn?: boolean;
}

/** A name as the rules have it: "customerId" and "Customer-ID" are customer_id. */
export const asRuled = (name: string): string =>
    name
        .slice(0, 100)
        .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
        .replace(/[\s-]+/g, "_")
        .toLowerCase();

/** Asks whether a name is one of a list, or ends in one of them as a word of its own. */
export function oneOf(name: string): (list: Set<string>) => boolean {
    const ruled = asRuled(name);
    const last = ruled.slice(ruled.lastIndexOf("_") + 1);
    return (list) => list.has(ruled) || list.has(last);
}
export const isOneOf = (list: Set<string>, name: string): boolean => oneOf(name)(list);

/** A name as a form gives it to one of many: "filter[price]" is a filter. */
function plainName(name: string): string {
    const at = name.indexOf("[", 1);
    return (at < 0 ? name : name.slice(0, at)).trim();
}

/** What somebody calls a thing, with nothing in it that could do anything. */
const A_NAME = /^[\w.[\]~-]{0,200}$/;

/** The name and the text of one field of an address, as they were sent. What stands there without a name is what somebody sent, like any other value. */
function parted(field: string): [name: string, raw: string] {
    const equals = field.indexOf("=");
    return equals < 0 ? [readable(field), A_NAME.test(field) ? "" : field] : [readable(field.slice(0, equals)), field.slice(equals + 1)];
}

/**
 * An address that stands in a field, taken apart as its own website would: its fields, and all that is none of them.
 * Null for any other text. A counter is told so of the page somebody is on, and a sign-in where they go next.
 */
function addressIn(name: string, raw: string, goBy: Rules): { itself: string; fields: string[] } | null {
    if (!/^(?:https?(?::|%(?:25)?3a)|\/|%(?:25)?2f)/i.test(raw)) {
        return null;
    }
    let text = raw;
    for (let round = 0; round < 2 && !/^(?:https?:\/)?\//i.test(text); round++) {
        text = decoded(text);
    }
    const isWhole = /^https?:\/\/[\w.-]{1,253}(?::\d{1,5})?(?:[/?#]|$)/i.test(text);
    const asks = text.indexOf("?");
    if (asks < 0 || !(isWhole || (text.startsWith("/") && isOneOf(goBy.sent.places, plainName(name))))) {
        return null;
    }
    const [query, ...after] = text.slice(asks + 1).split("#");
    const fields = query.split("&");
    return { itself: [text.slice(0, asks), ...after, ...fields.slice(MOST_FIELDS)].join(" "), fields: fields.slice(0, MOST_FIELDS) };
}

/** What one field shows: the signs that count, with what shows them, and what may be somebody's own words, such as a search, with what it says. */
interface InField {
    signs: { sign: Sign; said: string }[];
    tried: { said: string; signs: Sign[] }[];
}

const NOTHING: InField = { signs: [], tried: [] };
const eachOnce = (signs: { sign: Sign; said: string }[]) => signs.filter(({ sign }, nth) => signs.findIndex((other) => other.sign === sign) === nth);
/** So many addresses that stand in each other are taken apart. What is further in is read as one text: however deep somebody goes, it is read. */
const MOST_INSIDE = 8;

function signsInField(name: string, raw: string, goBy: Rules, from: Sender, inside = 0): InField {
    if (goBy.signs.plain.test(raw)) {
        return NOTHING;
    }
    const address = inside < MOST_INSIDE ? addressIn(name, raw, goBy) : null;
    const its = address?.fields.map((field) => signsInField(...parted(field), goBy, from, inside + 1)) ?? [];
    // What stands in an address that is carried along is what somebody asked for before, whatever it is called here.
    const signs = address === null ? [] : [...its.flatMap((one) => one.signs), ...signsInText(readable(address.itself), goBy, from.isBare).map((sign) => ({ sign, said: `${name}=${address.itself}` }))];
    const tried = its.flatMap((one) => one.tried);
    const isFree = goBy.signs.freeText.has(plainName(name));
    // Each field of an address goes by its own name: what somebody searched for on the page they are on is a search here as well. But a
    // program that somebody runs by hand is on no page, and a number is no address. There it is read both ways, and all of it counts.
    if (address !== null && !isFree && !(from.isBare && from.isTool) && !isOneOf(goBy.sent.narrow, plainName(name))) {
        return { signs, tried };
    }
    const value = readable(raw);
    const all = eachOnce([...signs, ...tried.flatMap((one) => one.signs.map((sign) => ({ sign, said: one.said }))), ...signsInText(value, goBy, from.isBare).map((sign) => ({ sign, said: `${name}=${value}` }))]);
    if (isFree) {
        return { signs: [], tried: all.length > 0 ? [{ said: `${name}=${value}`, signs: all.map(({ sign }) => sign) }] : [] };
    }
    // Six feet, seven feet: that is one question about a height, whatever the height.
    const isQuoted = all.length === 0 && goBy.signs.loneQuote.test(value);
    return { signs: all, tried: isQuoted ? [{ said: /^\d+(?:\.\d+)?'$/.test(value) ? `${name}=#'` : `${name}=${value}`, signs: [] }] : [] };
}

/** The signs in the text of one field, as it was sent. isAll is whether those in a search count as well that stands in an address there. */
export function signsInValue(value: string, goBy: Rules = rules(), from: Sender = { isBare: true, isTool: true }, name = "", isAll = false): Sign[] {
    const { signs, tried } = signsInField(name, value, goBy, from);
    return [...new Set([...signs.map(({ sign }) => sign), ...(isAll ? tried.flatMap((one) => one.signs) : [])])];
}

/** What a trick is at most as long as. */
const LONGEST_TRICK = 1000;
/** So many everyday words make a sentence. */
const A_SENTENCE = 2;
/** So many words may stand before a trick in a text. */
const MOST_BEFORE = 2;

/** Whether somebody wrote a sentence, or more than one. Two words have a space between them. */
export const isASentence = (text: string, goBy: Rules): boolean => /\s/.test(text) && text.toLowerCase().split(/[^\p{L}]+/u).filter((word) => goBy.sent.words.has(word)).length >= A_SENTENCE;

/**
 * Whether a text is no more than what it shows: short, on one line, and with no sentence around it. Whoever asks about
 * such a thing, or tells of it, says more than that.
 */
export function isAllItSays(value: string, goBy: Rules = rules()): boolean {
    const text = value.trim();
    // A database takes a new line for a space. What somebody writes on one is more than a word.
    const lines = text.split("\n").filter((line) => line.trim().split(/\s+/, 3).length >= 3);
    return text.length <= LONGEST_TRICK && lines.length <= 2 && !isASentence(text, goBy);
}

/**
 * What the name of a field shows. A website may put it into a question to its database as it is. Nearly every one is a word or two, and is
 * looked at no further.
 */
export function signsInName(name: string, goBy: Rules): Sign[] {
    if (/^[\p{L}\p{N}_.[\]$:@/-]{0,200}$/u.test(name) || !isAllItSays(name, goBy)) {
        return [];
    }
    return signsInText(readable(name), goBy, false).filter((sign) => goBy.sent.inTexts.has(sign));
}

/** Whether a text is nothing but the name of a file that leads out of a folder. */
const isAWayOut = (text: string): boolean => /\.\.[/\\]/.test(text) && !/[\s'"`]/.test(text.trim());

/** Whether a trick in a text begins at once and is all there is. */
export function isNothingElse(text: string, goBy: Rules): boolean {
    const before = text.split(/['"`;|&$(){}<>\\=]|\.\.[/\\]/, 1)[0];
    return (before.length < text.length || text.includes("..")) && before.split(/[^\p{L}]+/u).filter((word) => word.length > 1).length <= MOST_BEFORE && isAllItSays(text, goBy);
}

/**
 * What shows in a text that somebody writes as they like, such as a title or a search. It counts only where the trick begins at once
 * and is all there is: people look for "/etc/hosts" and ask "How to read /etc/passwd?", and a trick that is meant to work ends what stands before it
 * with a quote or a sign of its own. People who make programs write commands and files' names all day: those do nothing in a text, but
 * for a name that leads out of a folder and has nothing beside it.
 */
export function signsInWords(text: string, goBy: Rules): Sign[] {
    if ((!goBy.sent.hook.test(text) && !text.includes("%")) || !isNothingElse(text, goBy)) {
        return [];
    }
    const said = readable(text);
    return signsInText(said, goBy, false).filter((sign) => goBy.sent.inTexts.has(sign) || (sign === "traversal" && isAWayOut(said)));
}

/** What begins a trick, and what it may be over with. */
const A_SIGN = /['"`;|&$(){}<>\\=]/;
/** So many words after it are somebody's own. */
const WORDS_AFTER = 3;
/** Something that is looked for word by word, as search engines have it. No quote is left open in it that a trick could go on after. */
const A_PHRASE = /^\s*"\p{L}[^"]*"\s*$/u;

/**
 * Whether somebody tells of a trick in a few words of their own, such as "Login: ' OR 1=1 gets in". They stand before it with a space in between, or after the end of
 * it. What is meant to work begins at once, or ends the word that stands before it. This is only asked of what a person writes who is signed in: whoever makes a
 * website's programs writes titles like that every day, and nobody may lose what they wrote. The same is so of a phrase that they look for.
 */
export function tellsOfIt(text: string): boolean {
    // The apostrophe in a word ends nothing.
    const plain = text.replace(/(\p{L})['\u2019](?=\p{L})/gu, "$1");
    const wordsIn = (part: string) => part.split(/[^\p{L}]+/u).filter((word) => word.length > 1).length;
    const [before] = plain.split(A_SIGN, 1);
    const after = plain.split(/--|>/).pop() ?? "";
    return A_PHRASE.test(text) || (before.length < plain.length && /\s$/.test(before) && wordsIn(before) > 0) || (after.length < plain.length && !A_SIGN.test(after) && wordsIn(after) >= WORDS_AFTER);
}

/** The names of what opens a door, or says who somebody is, where that stands in an address. Not "nonce": the maze asks for a number under that name, which is worth nothing. */
const NAMES_A_SECRET = /token|secret|passw|pwd|oobcode|(?:^|[_.-])(?:code|otp|key|sig|sid|state|ticket|t)$|api_?key|signature|hash|session|auth|jwt|wpnonce|mail|phone|telefono/i;
/** What stands before a secret in an address that has no names in it: "/reset-password/9f8e…". */
const BEFORE_A_SECRET = /reset|passw|recover|verif|confirm|activat|invit|magic|token|unsubscri|one-?time|share/i;
/** Whether there is something in a part of an address that nobody made up to be read: a long row of letters and numbers. */
const hasLongRow = (part: string, least = 16): boolean => (part.match(/[A-Za-z0-9]{16,}/g) ?? []).some((row) => row.length >= least && /[A-Za-z]/.test(row) && /[0-9]/.test(row));

/**
 * A query as the maze service is told of it: without the values of what opens a door or is somebody's own,
 * by their names. A visitor may be held by mistake, and a link to a new password is theirs all the
 * same. What shows a sign stays: that is what the service is told of.
 */
export function withoutSecrets(search: string, goBy: Rules = rules()): string {
    if (search.length < 2) {
        return search;
    }
    const fields = search
        .slice(1)
        .split("&")
        .map((field) => {
            const equals = field.indexOf("=");
            if (equals < 0 || !NAMES_A_SECRET.test(readable(field.slice(0, equals)))) {
                return field;
            }
            const value = field.slice(equals + 1);
            const isSign = goBy.signs.climbInQuery.test(value.toLowerCase()) || signsInText(readable(value), goBy).length > 0;
            return value === "" || isSign ? field : `${field.slice(0, equals)}=***`;
        });
    return `?${fields.join("&")}`;
}

/** The same for the address itself, part by part. */
export function pathWithoutSecrets(pathname: string, goBy: Rules = rules()): string {
    const parts = pathname.split("/");
    return parts
        .map((part, at) => {
            const isOne = hasLongRow(part) || /@|%40/.test(part) || (part.length >= 6 && /[0-9]/.test(part) && BEFORE_A_SECRET.test(parts[at - 1] ?? ""));
            return isOne && signsInText(readable(part), goBy).length === 0 ? "***" : part;
        })
        .join("/");
}

/** The first address a header names as where the request came from. */
function claimedFrom(name: string, value: string): string {
    let first = value.split(",")[0].trim().toLowerCase();
    if (name === "forwarded") {
        first = /for=("?)([^;,"]+)\1/.exec(first)?.[2] ?? "";
    }
    // Without the port, and without the brackets an IPv6 address is written in.
    return first.replace(/^\[([^\]]+)\](?::\d+)?$/, "$1").replace(/^([^:]+):\d+$/, "$1");
}

/** Whether something is made of nothing but what sign-ins and cookies are made of, as nearly all are. */
const isAKey = (text: string): boolean => /^[\w.~+/=%:,|*!@&-]*$/.test(text) && !text.includes("../");
/** So long and without a gap it is something that was made up, in all letters there are, and any of them may stand beside any other. */
const LONGEST_WORD = 60;

/**
 * What shows a hunt in the headers. A website may look for a visitor by their key or by a cookie in its database, and a trick may stand
 * in the place of either. In a key there are no words: that counts whoever shows it. A cookie may hold what somebody typed, and their
 * browser shows it with everything they ask for from then on: there, and in all others, it only counts from a program. Of a
 * name and a password only the name is looked at.
 */
function signsInHeaders(headers: Headers, goBy: Rules): [Sign, string][] {
    const found: [Sign, string][] = [];
    const isProgram = !isFromBrowser(headers) && !(headers.has("accept-language") && /^mozilla\/5\.0 \(/i.test(headers.get("user-agent") ?? ""));
    const look = (name: string, value: string, isKey: boolean) => {
        if (value.length < 3 || value.length > LONGEST_TRICK || goBy.signs.plain.test(value) || (!value.includes("%") && isAKey(value))) {
            return;
        }
        const text = readable(value);
        if (isAKey(text) || (text.length > LONGEST_WORD && !/\s/.test(text.trim()))) {
            return;
        }
        for (const sign of signsInValue(value, goBy, { isBare: false, isTool: false }, name)) {
            // An object that a website keeps in a cookie of its own is written like one that breaks in.
            if (goBy.sent.inOthers.has(sign) && (isKey || sign !== "exploit") && !found.some(([other]) => other === sign)) {
                found.push([sign, name]);
            }
        }
    };
    headers.forEach((value, name) => {
        if (name === "authorization" || name === "proxy-authorization") {
            const [, how, said] = /^\s*(\S+)\s+([^]*)$/.exec(value) ?? ["", "", value];
            look(name, how.toLowerCase() === "basic" ? nameIn(said) : said, true);
        } else if (goBy.visitors.keyHeaders.includes(name)) {
            look(name, value, true);
        } else if (name === "cookie") {
            (isProgram ? value.split(";") : []).forEach((pair) => look(name, pair.slice(pair.indexOf("=") + 1).trim(), false));
        } else if (isProgram && !ABOUT_ITSELF.test(name)) {
            look(name, value, false);
        }
    });
    return found;
}

/** What says how a request is made, and what servers in front of the website say of it. */
const ABOUT_ITSELF = /^(?:accept|accept-(?!language$).*|content-.*|sec-.*|host|connection|cache-control|pragma|te|via|if-.*|range|date|expect|upgrade.*|transfer-encoding|origin|x-amz-.*|x-amzn-.*|cf-.*|cdn-.*|x-vercel-.*|traceparent|tracestate|baggage|sentry-trace|.*signature.*)$/;

/** The name in a sign-in that is written as browsers write one: name:password, in base64. */
function nameIn(said: string): string {
    try {
        return atob(said.trim()).split(":")[0];
    } catch {
        return "";
    }
}

/**
 * Everything a request shows. An empty list is an ordinary request, which is nearly all of them:
 * an address made of plain characters, with no query and no unusual header, is read in a few steps.
 */
export function signsOf(asked: Asked, goBy: Rules = rules()): Found[] {
    const { signs } = goBy;
    const from: Sender = { isBare: !carriesSignIn(asked.headers) && asked.isOwn !== true, isTool: isTool(asked.headers) && !isFromBrowser(asked.headers) };
    const found: Found[] = [];
    const add = (sign: Sign, header?: string, about?: string) => {
        // A sign read from two headers is listed for each: either may turn out to be the website's own plumbing. And what stands beside a
        // search and shows the same is that search once more: many a page says twice what somebody looks for.
        if (!found.some((entry) => entry.sign === sign && entry.header === header)) {
            found.push({ sign, ...(header === undefined ? {} : { header }), ...(about === undefined ? {} : { about: about.slice(0, 200) }) });
        }
    };
    const { headers } = asked;

    if (!signs.usualMethods.has(asked.method.toUpperCase())) {
        add("verb");
    }
    for (const name of signs.methodHeaders) {
        if (headers.has(name)) {
            add("verb", name);
        }
    }

    const cut = asked.target.indexOf("?");
    const rawPath = (cut < 0 ? asked.target : asked.target.slice(0, cut)).split("#")[0].slice(0, PATH_LIMIT);
    const rawQuery = cut < 0 ? "" : asked.target.slice(cut + 1).split("#")[0].slice(0, QUERY_LIMIT);
    const lowerPath = rawPath.toLowerCase();

    // A sentence that somebody writes, or looks for, may tell of such a name.
    const isToldOf = (field: string) => rawQuery !== "" && signs.freeText.has(plainName(parted(field)[0])) && /[\s'"`]/.test(readable(parted(field)[1]).trim());
    const inFields = rawQuery.split("&").filter((field) => !isToldOf(field)).join("&");
    if (signs.climbInPath.test(lowerPath) || signs.climbInQuery.test(inFields.toLowerCase())) {
        add("traversal");
    }
    if (signs.lineInPath.test(lowerPath)) {
        add("header-split");
    }
    // An address is not a field people write in: what its text shows is enough alone.
    if (/[^a-z0-9._~\/-]/.test(lowerPath)) {
        // A website reads each part of it by itself: what stands before one hides nothing in it.
        for (const part of new Set([rawPath, ...rawPath.split("/", MOST_FIELDS)])) {
            (part.length > 2 ? signsInText(readable(part), goBy, from.isBare) : []).forEach((sign) => add(sign));
        }
    }

    const probing: string[] = [];
    /** Whether all of that stands where people look for something, or write what they like. */
    let isInTexts = true;
    if (rawQuery !== "") {
        const fields = [...new Set(rawQuery.split("&"))];
        if (fields.length > MOST_FIELDS) {
            signsInText(readable(fields.slice(MOST_FIELDS).join(" ")), goBy, from.isBare).forEach((sign) => add(sign));
        }
        for (const [name, raw] of fields.slice(0, MOST_FIELDS).map(parted)) {
            if (signs.pollution.test(name)) {
                add("pollution");
            }
            signsInName(name, goBy).forEach((sign) => add(sign, undefined, `a name: ${name}`));
            const { signs: shown, tried } = signsInField(name, raw, goBy, from);
            shown.forEach(({ sign, said }) => add(sign, undefined, said));
            const { programs, searches, texts, inSearches } = goBy.sent;
            const called = plainName(name).replace(/^\$/, "");
            for (const { said, signs: inWords } of tried) {
                // Whoever is signed in may write in a language that machines read: a question to a database, in a tool made for that.
                if (programs.has(called) && !from.isBare) {
                    continue;
                }
                // People write and look for whatever they like. A program that nobody is signed in to, and that looks for nothing but a trick, looks for a way in.
                const value = said.slice(said.indexOf("=") + 1);
                const isByHand = searches.has(called) && from.isBare && from.isTool && isAllItSays(value, goBy);
                const isTold = !from.isBare && !from.isTool && tellsOfIt(value);
                const counts = isByHand ? inWords.filter((sign) => inSearches.has(sign)) : signsInWords(value, goBy).filter((sign) => sign !== "injection" || !isTold);
                counts.forEach((sign) => found.push({ sign, about: said.slice(0, 200), isPassedOn: true }));
                if (counts.length === 0) {
                    probing.push(said);
                    // An address in a field has fields of its own: what is said there goes by theirs.
                    const inner = plainName(said.split("=", 1)[0]);
                    isInTexts &&= [searches, texts, programs, signs.freeText].some((names) => names.has(called) || names.has(inner));
                }
            }
        }
    }
    if (probing.length > 0) {
        // Whoever hands on for somebody else what stands in a search, or in a text, did not write it.
        found.push({ sign: "probe", about: probing.join("&"), ...(isInTexts ? { isPassedOn: true } : {}) });
    }

    if (goesThroughKnownHole(asked, null, goBy) || (from.isBare && asked.method.toUpperCase() === "PUT" && goBy.sent.runs.test(readable(rawPath)))) {
        add("exploit");
    }
    if (signs.tools.test((headers.get("user-agent") ?? "").toLowerCase())) {
        add("tool");
    }
    headers.forEach((value, name) => {
        // A cookie and a sign-in are looked at by themselves.
        if (!["cookie", "authorization", "proxy-authorization"].includes(name) && ((value.includes("${") && signs.exploit.test(value.toLowerCase())) || /^\s*\(\)\s*\{/.test(value))) {
            add("exploit");
        }
    });
    signsInHeaders(headers, goBy).filter(([sign]) => !found.some((entry) => entry.sign === sign)).forEach(([sign, name]) => add(sign, name));

    for (const name of signs.claims) {
        const value = headers.get(name);
        if (value !== null && signs.itself.test(claimedFrom(name, value))) {
            add("disguise", name);
        }
    }
    for (const name of signs.addressHeaders) {
        const value = headers.get(name);
        if (value !== null && value.split("?")[0] !== rawPath) {
            add("disguise", name);
        }
    }

    // Before a page on another address asks for something, the browser asks whether it may: that question never carries a sign-in.
    if (signs.staffOnly.test(lowerPath) && asked.method.toUpperCase() !== "OPTIONS" && !headers.has("cookie") && !carriesKey(headers, goBy) && keyMark(headers, fieldsIn(rawQuery)) === undefined) {
        add("bare-admin");
    }
    // A part of what a browser says of a request and not the rest of it, or all of it under the name of a
    // tool. An app that shows pages by itself says it all too, whatever it is called. Only a television, or whoever else has a browser from the time when a part of it was all.
    const isAPart = !(headers.has("sec-fetch-mode") && headers.has("sec-fetch-dest")) && !isOldBrowsers(headers, true);
    if (headers.has("sec-fetch-site") && (isAPart || goBy.visitors.byHand.test(headers.get("user-agent") ?? ""))) {
        add("mask", "sec-fetch-site");
    }
    return found;
}

/**
 * Whether a request goes through a hole that everybody knows of (rules.ts): it says all that has to be said for that.
 * sent is what was sent with it, or null where nobody has looked yet: a hole that takes something sent is none then.
 */
export function goesThroughKnownHole(asked: Asked, sent: string | null, goBy: Rules = rules()): boolean {
    const holes = goBy.known.filter((one) => (one.sent !== undefined) === (sent !== null));
    if (holes.length === 0) {
        return false;
    }
    const address = readable(asked.target.slice(0, PATH_LIMIT + QUERY_LIMIT));
    return holes.some((one) => {
        const value = one.header === undefined ? "" : asked.headers.get(one.header);
        return value !== null && (one.says?.test(value) ?? true) && (one.method?.test(asked.method.toUpperCase()) ?? true) && (one.address?.test(address) ?? true) && (one.sent?.test(sent ?? "") ?? true);
    });
}

/**
 * What of the things ordinary visitors ask for a set of rules takes for a hunt, or null when it
 * takes none of them for one. Newer rules are only used when it is null (rules.ts).
 */
export const huntInOrdinary = (goBy: Rules): string | null => toTheEnd(huntInOrdinarySteps(goBy));
export function* huntInOrdinarySteps(goBy: Rules): Steps {
    const headers = new Headers({
        "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
        accept: "text/html,application/xhtml+xml",
        "accept-language": "es-MX,es;q=0.9",
        "sec-fetch-site": "same-origin",
        "sec-fetch-mode": "navigate",
        "sec-fetch-dest": "document",
        cookie: "session=abc; _ga=GA1.2.3",
        "x-forwarded-for": "203.0.113.9",
    });
    const targets = [...ORDINARY.addresses, ...ORDINARY.values.flatMap((value) => [`/search?q=${encodeURIComponent(value)}`, `/pricing?note=${encodeURIComponent(value)}`, `/checkout?city=${encodeURIComponent(value)}&page=2`])];
    for (const method of ["GET", "POST"]) {
        for (const target of targets) {
            if (signsOf({ method, target, headers }, goBy).some((found) => !goBy.signs.odd.has(found.sign))) {
                return `${method} ${target}`;
            }
            yield;
        }
    }
    return ORDINARY.addresses.find((address) => goBy.addresses.lures.some((looksLike) => looksLike.test(address))) ?? null;
}

// ---- Who is doing the asking: one of the website's own pages in a person's browser, or a program.
//
// A browser says of every request where it comes from, in headers a page's own script cannot
// write. A request that a page of this website made, or that a person went to, says so. Anything
// else that asks is a program: a script, a scanner, an app, an AI agent's tools. Programs are no
// intruders by that alone. But a website's own pages are hardly ever refused by the website, so
// what a program is refused, and how often, is worth counting (weigh.ts).

/** Whether a request has the shape of a browser's: all of what a browser says of a request, and a browser's name. */
function isBrowsers(headers: Headers): boolean {
    return /^mozilla\/\d/i.test(headers.get("user-agent") ?? "") && ((headers.has("sec-fetch-site") && headers.has("sec-fetch-mode") && headers.has("sec-fetch-dest")) || isLiveConnection(headers));
}

/** Whether a page opens a live connection (WebSocket). Chrome says no more of where that comes from than the page's origin, and whose that is is asked further on (isAnothersDoing). */
const isLiveConnection = (headers: Headers): boolean => (headers.get("upgrade") ?? "").trim().toLowerCase() === "websocket" && headers.has("origin");

/** Whether a request is a browser's own doing on this website: one of its pages asked for it, or a person went there. */
export function isPagesDoing(headers: Headers): boolean {
    const from = (headers.get("sec-fetch-site") ?? "").toLowerCase();
    return (from === "same-origin" || from === "none") && isBrowsers(headers);
}

/**
 * Whether a request is for something a page only shows: a picture, a style, a script, a frame.
 * Whoever wrote what is on the page is behind it, and that may be another visitor: a picture in
 * a review, an address in a comment. The person whose browser asks for it did nothing.
 */
export function isPartOfAPage(headers: Headers): boolean {
    return !["", "document", "empty"].includes((headers.get("sec-fetch-dest") ?? "").trim().toLowerCase());
}

/** Whether a browser fetches what a link on a page leads to before anybody follows it. That is the page's doing, and whoever wrote the link is behind it. */
export const isFetchedAhead = (headers: Headers): boolean => /\bprefetch\b/i.test(headers.get("sec-purpose") ?? headers.get("purpose") ?? "");

/** Whether a script on a page asked for something. Whoever writes a comment can have a page show a picture, or link to an address, and never do that. */
export const isAScripts = (headers: Headers): boolean => (headers.get("sec-fetch-dest") ?? "").trim().toLowerCase() === "empty" && !isFetchedAhead(headers);

/** Whether a browser says that somebody goes to an address, and does not only load something from there. */
export function isNavigation(headers: Headers): boolean {
    return (headers.get("sec-fetch-dest") ?? "").trim().toLowerCase() === "document";
}

/** Whether an address is one browsers and crawlers ask for by themselves, on every website: nobody chose to ask for it. */
export function isAskedForByItself(pathname: string): boolean {
    return rules().addresses.byThemselves.test(pathname);
}

/** Whether a request comes from a browser, whatever made the browser send it: it says all of what a browser says. */
export function isFromBrowser(headers: Headers): boolean {
    return isBrowsers(headers);
}

/** Internet Explorer, by what it says of itself in each of its ways to show a page. Many a company still has Edge open its own pages with that, and it never says where a request comes from. */
const EXPLORER = /^mozilla\/[45]\.0 \(.*\bTrident\/[4-7]\.0\b/i;

/** How the name of something ends that pages load by themselves: settings, a script, a list. */
const LOADED_BY_PAGES = /\.(?:json|m?js|css|map|xml|txt|webmanifest|wasm)$/i;
/** What stands in the name of something that no page loads. */
const NOBODY_LOADS = /credential|secret|passw|\/\./i;

/** Whether pages may load something of such a name. */
export const mayBeLoaded = (pathname: string): boolean => LOADED_BY_PAGES.test(pathname) && !NOBODY_LOADS.test(pathname);

/** Whether a person may sit before whatever sent a request: it goes by a browser's name and has a person's language. Anything can write that. */
export function mayBeAPersons(headers: Headers): boolean {
    const agent = headers.get("user-agent") ?? "";
    return headers.has("accept-language") && (/^mozilla\/5\.0 \(/i.test(agent) || EXPLORER.test(agent)) && !/headless/i.test(agent);
}

/**
 * Whether one of the website's own pages may be behind a request that says nothing of where it comes from. An old browser says nothing of that, and in some companies a server on the way takes it out:
 * everybody there would be held for what the website's page looks for by itself. Somebody who opens an address wants a page.
 */
export const mayBeAPages = (pathname: string, headers: Headers): boolean => mayBeLoaded(pathname) && !headers.has("sec-fetch-dest") && mayBeAPersons(headers) && !/text\/html/i.test(headers.get("accept") ?? "");

/** Whether something only plays a film or a recording. Safari leaves that to a part of the telephone or the Mac that goes by a name of its own and says nothing of what a browser says. */
export const isPlayer = (pathname: string, headers: Headers): boolean =>
    /^(?:AppleCoreMedia|stagefright|ExoPlayer|AndroidXMedia3)\b/i.test(headers.get("user-agent") ?? "") || (headers.has("range") && /\.(?:mp4|m4[asv]|mov|webm|mp3|aac|og[agv]|wav|m3u8|mpd|ts)$/i.test(pathname));

/** The first versions of each browser that say all of where a request comes from and what for. Chrome said a part of it from 76 on, and televisions still do. */
const SAYS_SO_FROM = { safari: [16, 4], chrome: 80, firefox: 90 } as const;

/**
 * Whether a request is an old browser's: one from before browsers said where a request comes
 * from. An iPhone that is not updated any more has one, and a person holding it. Its name is
 * all there is to go by, which anybody can write, so this only ever makes the plugin slower to
 * hold, and never keeps a visitor from being held for what it did itself. marked is whether
 * this website's visitors do say so: on a website without https no browser does.
 */
export function isOldBrowsers(headers: Headers, marked: boolean): boolean {
    const agent = headers.get("user-agent") ?? "";
    if (headers.has("sec-fetch-dest") || !mayBeAPersons(headers)) {
        return false;
    }
    if (EXPLORER.test(agent)) {
        return true;
    }
    if (!marked) {
        return /\b(?:Safari|Firefox|Mobile)\//.test(agent);
    }
    const before = (major: string, minor: string) => Number(major) < SAYS_SO_FROM.safari[0] || (Number(major) === SAYS_SO_FROM.safari[0] && Number(minor) < SAYS_SO_FROM.safari[1]);
    // On an iPhone every browser is Safari underneath, whatever its name.
    const phone = /\((?:iPhone|iPad|iPod)[^)]{0,200}? OS (\d+)_(\d+)/.exec(agent);
    if (phone !== null) {
        return before(phone[1], phone[2]);
    }
    const chrome = /\bChrome\/(\d+)/.exec(agent);
    if (chrome !== null) {
        return Number(chrome[1]) < SAYS_SO_FROM.chrome;
    }
    const firefox = /\bFirefox\/(\d+)/.exec(agent);
    if (firefox !== null) {
        return Number(firefox[1]) < SAYS_SO_FROM.firefox;
    }
    const safari = /\bVersion\/(\d+)\.(\d+)(?!\d)\S{0,60} (?:Mobile\/\S{1,60} )?Safari\//.exec(agent);
    return safari !== null && before(safari[1], safari[2]);
}

/**
 * Whether a request is another service calling the website: a payment that went through, a
 * parcel that left. Such a call is sent to an address made for it. It comes from a network the
 * service shares with thousands of others, and is refused for reasons of its own.
 */
export function isCallback(method: string, pathname: string): boolean {
    return method === "POST" && rules().addresses.callback.test(pathname) && !isSignIn(pathname);
}

/**
 * Whether a request is an address a person went to from outside any page: a link in a mail or
 * chat program, a bookmark, an address typed. A browser says so itself. Whoever wrote the link
 * is behind what is in it, not the person who opened it.
 */
export function isOpenedLink(method: string, headers: Headers): boolean {
    const reads = method === "GET" || method === "HEAD";
    return reads && (headers.get("sec-fetch-site") ?? "").toLowerCase() === "none" && (headers.get("sec-fetch-mode") ?? "").toLowerCase() === "navigate" && isBrowsers(headers);
}

/** Whether a person came to an address from outside this website: by a search, a message, a bookmark, a link on another website. */
export function isFromElsewhere(method: string, headers: Headers): boolean {
    const reads = method === "GET" || method === "HEAD";
    return reads && (headers.get("sec-fetch-mode") ?? "").toLowerCase() === "navigate" && (headers.get("sec-fetch-site") ?? "").toLowerCase() !== "same-origin" && isBrowsers(headers);
}

/** The host an address names, in lower case: "" for what is no address. */
function hostIn(address: string): string {
    try {
        return new URL(address.trim()).host.toLowerCase();
    } catch {
        return "";
    }
}

/**
 * Whether a page on another website made a visitor's browser send a request. A browser says
 * so with its own mark, which no page can write. One from before that mark, or a program that
 * loads what a message shows, still says where the page was that sent it: anywhere but one of
 * this website's own names is somebody else's doing. ownHosts are the names this website
 * was asked by.
 */
export function isAnothersDoing(headers: Headers, ownHosts: string[]): boolean {
    const from = (headers.get("sec-fetch-site") ?? "").toLowerCase();
    if (from === "cross-site" || from === "same-site") {
        return true;
    }
    if (from === "same-origin") {
        return false;
    }
    const own = ownHosts.map((host) => host.trim().toLowerCase()).filter((host) => host !== "");
    for (const name of ["origin", "referer"]) {
        const said = (headers.get(name) ?? "").trim();
        if (said !== "") {
            return !own.includes(hostIn(said));
        }
    }
    return false;
}


/** Whether an address is one a program talks to and a person does not go to: under an API. */
export function isApi(pathname: string): boolean {
    return rules().addresses.api.test(pathname);
}

/** Whether an address is where a sign-in is sent. */
export function isSignIn(pathname: string): boolean {
    return rules().addresses.signIn.test(pathname);
}

/** Where somebody makes an account for themselves. Under an API that may be the list that they are put on. */
const SIGNS_UP = /(?:^|\/)(?:sign-?up|register|registration|registro|join|create-?(?:user|account))(?:\/|$)|(?:^|\/)(?:users?|accounts?|customers?|members?)\/?$/i;
export const isSignUp = (pathname: string): boolean => SIGNS_UP.test(pathname);

/** Whether an address is for signing in or for what comes with it: a second step, or another token for the one that ran out. */
export const isAboutSignIn = (pathname: string): boolean => isSignIn(pathname) || rules().addresses.signInToo.test(pathname);

/**
 * Whether something that is sent may be a sign-in: it goes to an address for one, or it comes
 * from somebody who carries none and may be about to get one, at whatever address.
 */
export function mayBeSignIn(method: string, pathname: string, headers: Headers): boolean {
    return method !== "GET" && method !== "HEAD" && (isAboutSignIn(pathname) || !carriesSignIn(headers));
}

/**
 * An ordinary form, as people fill it in, by its Content-Type. What pages send by themselves all day, with pieces of themselves in it, comes as something else, or as JSON
 * in one of its fields. So more counts in what somebody writes into a form who is signed in to nothing, whatever they send it with (sent.ts).
 */
export const IS_A_FORM = /^\s*(?:application\/x-www-form-urlencoded|multipart\/form-data)\b/i;

/** What an address is called where somebody comes back to who signed in elsewhere, as a word of its own in it, and the field with what proves it. */
const COMES_BACK_TO = /(?:^|[/_.-])(?:(?:oauth2?)?callback|auth(?:enticated?|orize)?|oauth2?|openid|oidc|sso|saml2?|acs|cas|lti|launch|log-?in|sign-?in|verify|confirm|magic(?:[-_]?link)?|sessions?)(?:[/_.-]|$)/i;
const PROVES_IT = /(?:^|[[_.-])(?:code|ticket|token|token_hash|otp|oobcode|samlart|verifier|key|signature|sig|sso)\]?$/i;

/** Whether what stands behind an address says by itself that somebody signed in elsewhere: a code with the state that it was asked for with (OAuth), or a ticket that says what it is (CAS). That may lead to any page. */
function isProofByItself(fields: [name: string, value: string][]): boolean {
    const has = (what: string, least: number) => fields.some(([name, value]) => name === what && value.length >= least);
    return (has("code", 10) && has("state", 6)) || fields.some(([name, value]) => name === "ticket" && value.startsWith("ST-") && value.length >= 10);
}

/**
 * Whether somebody comes back from where they signed in, at somebody else's website or by a link in a mail: what proves it stands in the address, or in a form that the other website has their
 * browser send (SAML), and is only good for that. It is a page that they open, and nothing that one of them asks for.
 */
export function isBackFromSigningIn(method: string, url: URL, headers: Headers, ownHosts: string[]): boolean {
    if (!isNavigation(headers) && headers.has("sec-fetch-dest")) {
        return false;
    }
    const isThere = COMES_BACK_TO.test(url.pathname);
    if (method === "POST") {
        return isThere && IS_A_FORM.test(headers.get("content-type") ?? "") && isAnothersDoing(headers, ownHosts);
    }
    return method === "GET" && url.search !== "" && (isProofByItself(queryOf(url)) || (isThere && queryOf(url).some(([name, value]) => PROVES_IT.test(name) && value.length >= 10)));
}

/** What Cloudflare Access gives whoever signed in there. The rules take every other cookie of Cloudflare's for a counter, by how it begins. */
const ACCESS_COOKIE = /^cf_authorization$/i;
const ACCESS_HEADER = "cf-access-jwt-assertion";
/** Whether a cookie could be a sign-in, by its name: it is not plainly a counter or a consent choice. */
export const mayBeASignIn = (name: string): boolean => name !== "" && (ACCESS_COOKIE.test(name) || !rules().visitors.notASignIn.test(name));

/**
 * Whether the website's answer to something that was sent to it signed the sender in: a yes at
 * an address for signing in, or a yes with a cookie that could be a sign-in. cookies are the
 * Set-Cookie lines of the answer. Only the cookies' names are looked at.
 */
export function isSignedInBy(pathname: string, status: number, cookies: string[]): boolean {
    if (status < 200 || status >= 400) {
        return false;
    }
    return isAboutSignIn(pathname) || setsALogin(cookies);
}

/** Whether one of the cookies that an answer sets could be a login. */
export const setsALogin = (cookies: string[]): boolean => cookies.some((line) => /;\s*httponly/i.test(line) && mayBeASignIn(line.split("=")[0].trim()));

/**
 * Whether the website took a sign-in, as surely as its answer says so. To a wrong one many a website shows the page again that it was typed on, or sends its visitor back there, and says
 * in no other way that it was wrong. type is what kind of answer it is, and to where it leads.
 */
export function tookSignIn(pathname: string, status: number, type: string, to: string): boolean {
    if (status >= 200 && status < 300) {
        return !/html/i.test(type);
    }
    const [, host, there] = /^((?:https?:)?\/\/[^/?#]*)?([^?#]*)/i.exec(to) as RegExpExecArray;
    const isBack = there === "" ? host === undefined : isAboutSignIn(there) || pathname === there || pathname.endsWith(`/${there}`);
    return status >= 300 && status < 400 && !isBack;
}

/** Where an answer sends its visitor on to, or "". Next.js says it in a word of its own where a script on the page asked. */
export const leadsTo = (said: (name: "location" | "x-action-redirect") => string | null | undefined): string => said("location") ?? said("x-action-redirect")?.split(";")[0] ?? "";

/**
 * An address without what stands for one record in it, and the last such part it had. Asking for
 * order 1041 and order 1042 is asking at one address for two records.
 */
export function shapeOf(pathname: string): { shape: string; record: string } {
    let record = "";
    // A part of an address that stands for one record: a number, or a long made-up name.
    const stands = rules().addresses.record;
    const shape = pathname
        .slice(0, 300)
        .split("/")
        .map((part) => {
            if (!stands.test(part)) {
                return part;
            }
            record = part;
            return "#";
        })
        .join("/");
    return { shape, record };
}

/**
 * Whether two addresses are one of a kind: as long as each other, with no more than one part that is another, and more in common than that both are under the website's API. The pictures of forty
 * people are, whatever each of them is called.
 */
export function isOneOfAKind(one: string, other: string): boolean {
    const [parts, others] = [one, other].map((address) => address.split("/").slice(1));
    const inCommon = parts.filter((part, at) => part === others[at]);
    return parts.length === others.length && inCommon.length >= parts.length - 1 && inCommon.some((part) => !/^(?:|api|rest|v\d{1,2})$/i.test(part));
}

/**
 * An address as one of the website's doors (given.ts), the way the service is told of it: without what stands for one record,
 * and without anybody's name, mail address or telephone number. What follows a word for people is taken for a name,
 * unless it is a common word. What follows a word for a search is what somebody looks for, all of it, and so is what nobody writes into the name of an address.
 */
export function doorNamed(pathname: string): string {
    const { addresses, leaks, sent } = rules();
    const parts = shapeOf(pathname).shape.split("/");
    const searched = parts.findIndex((part) => part.length > 1 && sent.searches.has(asRuled(part)));
    const isSomebodys = (part: string, at: number) =>
        /[@%\s]|(?:\D{0,3}\d){6}/.test(part) || (searched >= 0 && at > searched) || (at > 0 && leaks.peoples.test(`/${parts[at - 1]}`) && !addresses.common.test(part));
    return parts.map((part, at) => (part !== "" && isSomebodys(part, at) ? "#" : part)).join("/");
}

/**
 * The folder that a name at the end of an address stands in, where that may be a shelf of things with names of their own: "/blog" of "/blog/red-bike". Null for one at
 * the very top, or right under an API, wherever that is: what stands there is not one of many.
 */
export function shelfOf(pathname: string): { shelf: string; name: string } | null {
    const at = pathname.replace(/\/$/, "").lastIndexOf("/");
    const [shelf, name] = [pathname.slice(0, at), pathname.slice(at + 1)];
    return at <= 0 || shelf.length > 200 || /\/(?:api|rest|public|v\d{1,2})$/i.test(shelf) ? null : { shelf, name };
}

/** Whether an address is that of one thing among those that a website shows to everybody: "/api/articles/17", and not "/api/orders/17". */
export const isShownToAll = (pathname: string): boolean => rules().addresses.things.test(pathname) && !rules().leaks.peoples.test(pathname);

/**
 * Whether an address ends in the name of some one thing, such as an article or a package, and not in words that anybody would try: "red-bike" or "@acme/button",
 * and not "api-keys". Whoever asks for such a name has it from somewhere.
 */
export function isNamedByItself(pathname: string): boolean {
    const last = (pathname.split("/").filter((part) => part !== "").at(-1) ?? "").slice(0, 200).replace(/([a-z])([A-Z])/g, "$1 $2");
    const words = readable(last).split(/[^\p{L}]+/u).filter((word) => word.length > 2);
    const { guessed } = rules().addresses;
    // "keys" and "companies" are as easily guessed as one of them.
    return words.some((word) => ![word, word.replace(/s$/, ""), word.replace(/es$/, ""), word.replace(/ies$/, "y")].some((one) => guessed.has(one)));
}

/**
 * Whether an address is that of a list, and named for those whose business it is: "/api/customers", "/v2/invoices/export", "/api/users.json". One of them, or a
 * page about somebody, is none. What gives people's details under such a name to somebody who shows nothing at all is seldom meant to.
 */
export function isAListOfPeople(pathname: string): boolean {
    const { persons, business } = rules().leaks;
    const list = pathname.replace(/(?:\/(?:all|list|export|search|find|query))?(?:\.[a-z]{2,8})?\/?$/i, "");
    return MANY_OF_THEM.test(list) && (persons.test(list) || business.test(list));
}
/** What a list is called that ends in a word for more than one. "/api/order" is the one that somebody has just paid for. */
const MANY_OF_THEM = /(?:s|people|payroll|kunden|benutzer|bestellungen|rechnungen|zahlungen|clienti|utenti|ordini|fatture)$/i;

/**
 * Whether an address is made of nothing but words. One with a number or a code in it may be a link that
 * works once, or do something for whoever opens it: nobody but its visitor may ask for that.
 */
export function isPlainlyNamed(pathname: string): boolean {
    return shapeOf(pathname).record === "" && pathname.split("/").every((part) => /^(?:v\d{1,2}|\D*)$/.test(part) && !/[a-z][A-Z]/.test(part));
}

// ---- Addresses worth stealing from.
//
// Something reading a website before it attacks asks for the same few things: the map that turns
// the website's scripts back into source, the description of its API, and addresses whose names
// promise money, staff or secrets. Where the website has nothing at such an address, the maze
// answers there instead. Which names count is decided here, and whether the website has nothing
// there is asked of the website itself (core.ts): the maze service has no say in either.

/** Whether an address is named like something worth stealing. Only ever true of a plain, short address. */
export function isLure(pathname: string): boolean {
    const path = pathname.toLowerCase();
    // One with a record in it may be a link that works once: the website is not asked about it before its visitor asks.
    if (path.length > 200 || /[^a-z0-9._~\/-]/.test(path) || path.includes("//") || shapeOf(path).record !== "") {
        return false;
    }
    return rules().addresses.lures.some((looksLike) => looksLike.test(path));
}

/** Whether a request carries a key, in any of the places where keys are carried. */
function carriesKey(headers: Headers, goBy: Rules = rules()): boolean {
    return headers.has("authorization") || headers.has("proxy-authorization") || goBy.visitors.keyHeaders.some((name) => headers.has(name));
}

/**
 * Whether a request carries anything that could be a sign-in: a key, or a cookie that is not
 * plainly a counter or a consent choice. Only names are looked at, never values.
 */
export function carriesSignIn(headers: Headers): boolean {
    // Whoever comes through Cloudflare Access is signed in there, and may have nothing of the website's own.
    if (carriesKey(headers) || headers.has(ACCESS_HEADER)) {
        return true;
    }
    const cookie = headers.get("cookie");
    if (cookie === null || cookie.trim() === "") {
        return false;
    }
    return cookie.split(";").some((pair) => mayBeASignIn(pair.split("=")[0].trim()));
}

/** How a request shows who it is from (given.ts). */
export function showsBy(headers: Headers): Shows {
    const said = (headers.get("authorization") ?? "").trim();
    if (said !== "") {
        return /^bearer\s/i.test(said) ? "a token" : "a key";
    }
    return carriesKey(headers) ? "a key" : carriesSignIn(headers) ? "a cookie" : "nothing";
}

/** A part of an address, or of its query, that nobody can guess. */
export const isUnguessable = (part: string): boolean => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(part) || hasLongRow(part);

/** A number that was drawn (UUID), alone or with an ending behind it. Others of the kind are made from the time, or count up. */
const WAS_DRAWN = /^[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\.\w{1,16})?$/i;
/**
 * Whether an address asks for something by a name that nobody comes by but whoever has it already, or was told of it: a digest, alone, with its kind in front ("sha256:9f86…") or with an ending
 * behind it ("….narinfo"), or a number that was drawn. That there is no such thing is the ordinary answer of whatever keeps things by their digest: it is asked for each before that is made or sent.
 * A shorter one may count up, and a name with a year in it was thought up by somebody.
 */
export function isNamedByDigest(pathname: string): boolean {
    const last = pathname.slice(pathname.lastIndexOf("/") + 1);
    return [last, shapeOf(pathname).record].some((name) => hasLongRow(name, 32) || WAS_DRAWN.test(name));
}

/** Whether whoever asks for an address was told of it, as with a link to one's own bill: it names something that nobody can guess. */
export const wasToldOf = (url: URL): boolean => url.pathname.split("/").some(isUnguessable) || queryOf(url).some(([, value]) => isUnguessable(value));

/**
 * Whether it is certain that a request does not say who sent it: it carries no sign-in, not in its address either,
 * and no header that could be one under a name of the website's own.
 */
export function isNobodys(headers: Headers, url: URL): boolean {
    const { saysNothing } = rules().visitors;
    return !carriesSignIn(headers) && [...headers.keys()].every((name) => saysNothing.test(name)) && !queryOf(url).some(([name]) => NAMES_A_SECRET.test(name) && !/mail|phone|telefono/i.test(name));
}

/** Whether a request is a program's that somebody runs by hand, by the name it gives itself, or gives itself none. */
export function isTool(headers: Headers): boolean {
    const agent = (headers.get("user-agent") ?? "").trim();
    return agent === "" || rules().visitors.byHand.test(agent);
}

/**
 * Whether it is one of those that a person runs by hand and hardly any website is made with. What asks an API in the name of a website's visitors, or of a shop's tills, goes by the names of the
 * others, or by none: a person who works through their own orders is behind it as often as somebody's script.
 */
export const isOnesOwnTool = (headers: Headers): boolean => isTool(headers) && /^(?:curl|wget|httpie|powershell|python)/i.test((headers.get("user-agent") ?? "").trim());

/**
 * Something that stands for the sign-in a request carries: the same for the same sign-in, and
 * nothing to learn it from. It stays in this website's memory. Undefined for a request without one.
 */
export function signInMark(headers: Headers): number | undefined {
    if (!carriesSignIn(headers)) {
        return undefined;
    }
    const cookies = (headers.get("cookie") ?? "").split(";").filter((pair) => mayBeASignIn(pair.split("=", 1)[0].trim()));
    // Only where it is there: what stands for everybody else's stays the same when the plugin is brought up to date, and a new copy next to an old one says the same.
    const access = headers.get(ACCESS_HEADER);
    const whole = [headers.get("authorization"), headers.get("proxy-authorization"), ...rules().visitors.keyHeaders.map((name) => headers.get(name)), ...cookies, ...(access === null ? [] : [access])].join("\n");
    return markOf(whole);
}

/** What a key is called in an address, or in a header under a name of the website's own: "?consumer_key=", "xc-token". */
const NAMES_A_KEY = /(?:^|_)(?:key|token|auth|secret|password)$|apikey$/;
/** One that a page is given to send along with its own forms says who somebody is no more than the page does. */
const IS_A_FORMS_OWN = /csrf|xsrf/;
/** A name and what it stands for, near the beginning of a piece of data. */
const SAID_IN_DATA = /"(_?[A-Za-z][\w-]{1,60})"\s{0,3}:\s{0,3}"[^"\\]{8,1000}"/g;

/**
 * Whether what was sent says who sends it. Some libraries send every request with POST and put into it what it means and whose it is: "_method" and "_SessionToken" of the one that
 * Parse has for JavaScript. A password is no such word: whoever sends one is only trying it.
 */
export const showsKeyIn = (sent: string): boolean => [...sent.slice(0, 8000).matchAll(SAID_IN_DATA)].map(([, name]) => asRuled(name)).some((name) => /(?:^|_)(?:key|token)$/.test(name) && !IS_A_FORMS_OWN.test(name));

/** The same as signInMark for a key that only this website would know for one, by where it stands. */
export function keyMark(headers: Headers, query: Iterable<[name: string, value: string]>): number | undefined {
    const { visitors, signs } = rules();
    // What says that its sender is somebody else is no key: "X-Custom-IP-Authorization: 127.0.0.1".
    const isNone = (name: string) => visitors.saysNothing.test(name) || signs.addressHeaders.includes(name) || signs.methodHeaders.includes(name) || signs.claims.includes(name);
    const keys = [...[...headers].filter(([name]) => !isNone(name)), ...query].filter(([name]) => NAMES_A_KEY.test(asRuled(name)) && !IS_A_FORMS_OWN.test(asRuled(name))).map(([, value]) => value);
    return keys.length === 0 ? undefined : markOf(keys.join("\n"));
}

/**
 * The same as signInMark for whoever may only be guessing: many a program signs each request anew, as for Amazon or with a token made for it, and shows another text each
 * time. What stays the same is whose it says it is.
 */
export function guessMark(headers: Headers): number | undefined {
    const said = (headers.get("authorization") ?? "").trim();
    const named = /\b(?:Credential|oauth_consumer_key|username|keyId|id)\s{0,5}=\s{0,5}"?([^",\s]{1,200})/.exec(said)?.[1];
    if (named !== undefined && !/^(?:basic|bearer)\b/i.test(said)) {
        return markOf(named);
    }
    const inside = /^bearer\s{1,5}[\w-]{2,4000}\.([\w-]{2,8000})\./i.exec(said)?.[1];
    if (inside !== undefined) {
        try {
            const { iss, sub, client_id: client, azp } = JSON.parse(atob(inside.replace(/-/g, "+").replace(/_/g, "/"))) as Record<string, unknown>;
            const whose = [iss, sub, client, azp].filter((one) => typeof one === "string");
            if (whose.length > 0) {
                return markOf(whose.join("\n"));
            }
        } catch {
            // It only looks like one.
        }
    }
    return signInMark(headers);
}

/**
 * An address as it is remembered. A long one goes by its beginning and a number that stands for all of it: what is kept of thousands of visitors must not grow with what they
 * ask for. It is made anew, letter by letter: a piece that is cut out of a text holds on to all of that text.
 */
export function inShort(url: URL): string {
    const { pathname } = url;
    if (url.href.length <= 300) {
        return pathname;
    }
    const begins = String.fromCharCode(...Array.from({ length: Math.min(200, pathname.length) }, (_, at) => pathname.charCodeAt(at)));
    return pathname.length <= 200 ? begins : `${begins}~${markOf(pathname).toString(36)}`;
}

/**
 * What a stranger would ask an address with: all that stands behind it but for keys, sign-ins and whatever is as secret. Undefined where it is too long to be asked for once
 * more.
 */
export function strangersSearch(url: URL): string | undefined {
    if (url.search.length > 500) {
        return undefined;
    }
    const isSecret = (name: string) => NAMES_A_SECRET.test(name) || NAMES_A_KEY.test(asRuled(name));
    const fields = url.search.slice(1).split("&").filter((field) => field !== "" && fieldsIn(field).every(([name]) => !isSecret(name)));
    return fields.length === 0 ? "" : `?${fields.join("&")}`;
}

/** Words, in any language, with what people write between them and beside them: 27", kids' shoes, C#, 50%, table (round). No "=", no ";", no quotation mark that begins something, and no bracket right behind a word. */
const ONLY_WORDS = /^(?:[\p{L}\p{M}\p{N}\p{Extended_Pictographic}\u200d\ufe0f\s.,:!?&+/@_#%°€£¥№©®™×½¼¾²³…–—“”„«»·•-]|(?<=\d)["*]|\$(?=\d)|(?<=\p{L})['’](?=\p{L})|(?<=s)['’](?=\s|$)|(?<=^|\s)\((?=[\p{L}\p{N}])|(?<=[\p{L}\p{N}])\))*$/u;
const NO_WORDS = /--|\.\.|&&|\/\/|%[0-9a-f]{2}/i;
/** A field that asks for a thing by the name it has in an address: "slug", and "filters[slug][$eq]". */
const NAMES_A_THING = /(?:^|[[.])(?:slug|permalink|handle)(?:[\].]|$)/i;

/**
 * What somebody looks for in a question, or writes in it, where that is more than words. What a program hands on is looked at so once three of the things that it handed on were a
 * hunt a moment ago: who looks for a chair writes no brackets.
 */
export function moreThanWords(url: URL, goBy: Rules = rules()): string | undefined {
    const { searches, texts, programs } = goBy.sent;
    // What a front end says in a language of its own, "filter" or a question in GraphQL, is on every page of it.
    const isInWords = (name: string) => {
        const called = plainName(name).replace(/^\$/, "");
        return NAMES_A_THING.test(name) || ((searches.has(called) || (texts.has(called) && !programs.has(called))) && !(called === "query" && /\/g(?:raph)?ql\b/i.test(url.pathname)));
    };
    const isMore = (value: string) => !ONLY_WORDS.test(value) || NO_WORDS.test(value);
    const name = readable(url.pathname.slice(url.pathname.lastIndexOf("/") + 1));
    return isMore(name) ? name.slice(0, 200) : queryOf(url).filter(([field, value]) => isInWords(field) && isMore(value)).map(([field, value]) => `${field}=${value}`.slice(0, 200))[0];
}

/**
 * What a request showed, where a front end sent it: what stands in the name of the thing that it asks for and nowhere else, "/api/posts/.git%2Fconfig" or "?slug=.git/config", is a
 * visitor's of it. One that has a page for every name asks what is behind it for each.
 */
export function inTheThingsName(found: Found[], asked: Asked, goBy: Rules = rules()): Found[] {
    const [path, query] = [asked.target.split("?", 1)[0], asked.target.slice(asked.target.indexOf("?") + 1 || asked.target.length)];
    const fields = query.split("&").map((field) => (NAMES_A_THING.test(readable(field.split("=", 1)[0])) ? `${field.split("=", 1)[0]}=x` : field));
    const others = new Set(signsOf({ ...asked, target: `${path.slice(0, path.lastIndexOf("/"))}/x${query === "" ? "" : `?${fields.join("&")}`}` }, goBy).map(({ sign }) => sign));
    return found.map((entry) => (others.has(entry.sign) ? entry : { ...entry, isPassedOn: true }));
}

/** Whether a name is one that somebody gave to one thing among many: "oak-chair" or "iphone-15", and not "prices" or "order-items". */
export const isOneOfMany = (name: string): boolean => /[-_\d]/.test(name) && isNamedByItself(`/${name}`);

/** A number that stands for a text: the same for the same. Nobody can read the text from it. */
export function markOf(text: string): number {
    let mark = 0x811c9dc5;
    for (let at = 0; at < text.length; at++) {
        mark = Math.imul(mark ^ text.charCodeAt(at), 0x01000193) >>> 0;
    }
    return mark;
}

/**
 * What a program run by hand looks like, whatever address it comes from: its name, and what it
 * says it takes. Undefined for a browser, an app, and whatever carries a sign-in. It is no name:
 * many people run the same program. It says only that one like it was hunting here a while ago.
 */
export function toolMark(headers: Headers): string | undefined {
    return carriesSignIn(headers) || !isTool(headers) ? undefined : looksOfTool(headers);
}

/** The name a program gives itself, and what it says it takes: the same for the same program, set up in the same way. */
export function looksOfTool(headers: Headers): string {
    return [headers.get("user-agent") ?? "", ...["accept", "accept-encoding", "accept-language", "connection"].map((name) => headers.get(name) ?? "-")].join("\n").slice(0, 400);
}

const SHORTEST_KEY = 12;
const MOST_KEYS = 8;

/** The keys a request carries where keys are carried, none longer than longest. Cookies are not looked at. */
export function keysIn(headers: Headers, url: URL, longest: number): string[] {
    const found: string[] = [];
    const authorization = (headers.get("authorization") ?? "").trim();
    const [, scheme = "", rest = ""] = /^([\w-]+)\s+(.+)$/.exec(authorization) ?? [];
    if (scheme.toLowerCase() === "basic") {
        try {
            const [name, ...password] = atob(rest).split(":");
            found.push(name, password.join(":"));
        } catch {
            // Not what it says it is.
        }
    } else {
        found.push(rest || authorization);
    }
    for (const name of rules().visitors.keyHeaders) {
        found.push((headers.get(name) ?? "").trim());
    }
    if (url.search !== "") {
        for (const [name, value] of queryOf(url)) {
            if (rules().visitors.keyFields.test(name)) {
                found.push(value.trim());
            }
        }
    }
    return [...new Set(found)].filter((key) => key.length >= SHORTEST_KEY && key.length <= longest).slice(0, MOST_KEYS);
}

// ---- Who a request is from.

/** The eight groups of an IPv6 address, each without leading zeros. */
function groupsOf(ip: string): string[] {
    const [head, tail = ""] = ip.split("::");
    const start = head === "" ? [] : head.split(":");
    const end = tail === "" ? [] : tail.split(":");
    const whole = ip.includes("::") ? [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end] : start;
    return whole.map((group) => group.replace(/^0+(?=.)/, ""));
}

/**
 * The part of a network address that stands for one visitor. A whole IPv4 address; of an IPv6
 * address the first half, because the second half is the visitor's own to change at will.
 */
export function visitorNetwork(address: string): string {
    const ip = bare(address);
    return ip.includes(":") ? groupsOf(ip).slice(0, 4).join(":") : ip;
}

/**
 * Cloudflare's own network, as Cloudflare publishes it (cloudflare.com/ips): where each range
 * starts, and how many of its leading bits are fixed.
 */
const CLOUDFLARE: [string, number][] = [
    ["173.245.48.0", 20], ["103.21.244.0", 22], ["103.22.200.0", 22], ["103.31.4.0", 22], ["141.101.64.0", 18],
    ["108.162.192.0", 18], ["190.93.240.0", 20], ["188.114.96.0", 20], ["197.234.240.0", 22], ["198.41.128.0", 17],
    ["162.158.0.0", 15], ["104.16.0.0", 13], ["104.24.0.0", 14], ["172.64.0.0", 13], ["131.0.72.0", 22],
];
/** The same for IPv6: the first two groups of each range, and how many leading bits of the second are fixed. */
const CLOUDFLARE_V6: [number, number, number][] = [
    [0x2400, 0xcb00, 16], [0x2606, 0x4700, 16], [0x2803, 0xf800, 16], [0x2405, 0xb500, 16], [0x2405, 0x8100, 16], [0x2a06, 0x98c0, 13], [0x2c0f, 0xf248, 16],
];

const asNumber = (four: string) => four.split(".").reduce((sum, part) => sum * 256 + Number(part), 0);

/**
 * Whether an address is one of Cloudflare's own. A request that reaches a host from there came
 * through Cloudflare, and Cloudflare says whose request it is in CF-Connecting-IP. From anywhere
 * else that header is whatever the sender wrote.
 */
export function isCloudflare(address: string): boolean {
    const ip = bare(address);
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
        const value = asNumber(ip);
        return CLOUDFLARE.some(([start, bits]) => Math.floor(value / 2 ** (32 - bits)) === Math.floor(asNumber(start) / 2 ** (32 - bits)));
    }
    if (!/^[0-9a-f:]+$/.test(ip) || !ip.includes(":")) {
        return false;
    }
    const [first, second] = groupsOf(ip).map((group) => parseInt(group, 16));
    return CLOUDFLARE_V6.some(([one, two, bits]) => first === one && second >> (16 - bits) === two >> (16 - bits));
}
