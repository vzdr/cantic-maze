// What must not get out to a visitor that is held, even where the website shows it to anyone.
//
// A held visitor is shown the website as a stranger sees it. That is safe only as far as the
// website is: one that lists its customers to whoever asks would list them to a hunter as well.
// So what the website answers a held visitor is looked through on its way out, on the website's
// own machine. A page of a shop goes through. A file of customers, a backup, a key or the inside
// of an error does not.
//
// The last part of this file is for somebody who is not held, and not signed in either: some of what the
// website gives such a one by mistake it gives to nobody on purpose (given.ts). Whoever is signed in is given
// what the website gives them, and nobody looks at that.

import type { Loot } from "./given.js";
import { type InData, type Rules, rules } from "./rules.js";
import { readSoFar } from "./small.js";
import { withoutPlaces } from "./whose.js";

/** The most of an answer that is read. What a hole gives away, it gives away from the start. */
export const LOOKED_THROUGH = 512 * 1024;

// What such things look like is in rules.json, under "leaks". Every pattern there is bounded: however
// an answer is made up, looking through it takes a few thousandths of a second. It runs on the
// website's own machine, and nobody may slow that down.

/** The most places that could be an email address that are looked at. */
const MOST_PLACES = 5000;

/** The email addresses in a text, one after another. It goes from one @ to the next, and looks only around each. */
function* emailsIn(text: string): Generator<{ address: string; host: string; at: number }> {
    let at = text.indexOf("@");
    for (let places = 0; at >= 0 && places < MOST_PLACES; places++, at = text.indexOf("@", at + 1)) {
        const name = /[a-z0-9._%+-]{1,64}$/i.exec(text.slice(Math.max(0, at - 64), at))?.[0];
        const host = /^[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,5}/i.exec(text.slice(at + 1, at + 200))?.[0];
        // "vue@3.4.21" is a program, and "gloves@2x.avif" a picture.
        if (name !== undefined && host !== undefined && /\.[a-z]{2,24}$/i.test(host) && !/^\d+(?:\.\d+)*(?:x|-|\.|$)/i.test(host)) {
            yield { address: `${name}@${host}`.toLowerCase(), host, at: at - name.length };
        }
    }
}

/** Whether an email address is the website's own, or one that stands for nobody. */
function isNobodys(host: string, own: string): boolean {
    const plain = host.toLowerCase();
    const site = own.toLowerCase().replace(/^www\./, "").replace(/:\d+$/, "");
    return plain === site || plain.endsWith(`.${site}`) || site.endsWith(`.${plain}`) || /(?:^|\.)(?:example\.(?:com|org|net)|example|test|invalid|localhost|sentry\.io|schema\.org|w3\.org)$/.test(plain) || /\.(?:png|jpe?g|gif|svg|webp|avif|css|js|mjs|cjs|ts|map|json|html?|woff2?|mp4|webm|pdf)$/.test(plain);
}

/** Whether an answer is a page: written out, or as the pages of Next.js fetch one another. */
export const isPage = (type: string): boolean => /\bhtml\b|^text\/x-component\b/i.test(type.trim());

/** Whether an answer goes on for as long as somebody listens. */
export const isStream = (type: string): boolean => /^(?:text\/event-stream|multipart\/x-mixed-replace)\b/i.test(type.trim());

/**
 * Whether an answer of the website's holds something that a held visitor must not get. type is its
 * Content-Type, pathname the address it is at, host the website's own name, and text its
 * beginning, where the answer is text at all. isPublic is whether the website's own pages lead
 * there: a price list or a brochure is there for everybody then, whatever kind of file it is.
 */
export function givesAway(pathname: string, type: string, text: string, host: string, isPublic = false, goBy: Rules = rules()): boolean {
    const { leaks } = goBy;
    if (leaks.forAnyone.test(pathname)) {
        return false;
    }
    if (!isPublic && (leaks.toKeep.test(type.trim()) || leaks.keptInside.test(pathname))) {
        return true;
    }
    // Of a copy of a database all the parts have to be there: a page about databases has one of them.
    if (leaks.inside.some((looksLike) => looksLike.test(text)) || leaks.dump.every((looksLike) => looksLike.test(text))) {
        return true;
    }
    const page = isPage(type);
    if (!page && leaks.field.test(text) && !HOLDS_WORDS.test(pathname)) {
        return true;
    }
    const people = new Set<string>();
    for (const found of emailsIn(text)) {
        if (!isNobodys(found.host, host)) {
            people.add(found.address);
            if (people.size >= (page ? leaks.people.page : leaks.people.data)) {
                return true;
            }
        }
    }
    return false;
}

/** Where the words of a website stand in each language: "password" is called "Password" there, and nobody's is in it. */
const HOLDS_WORDS = /\/(?:locales?|i18n|lang(?:uage)?s?|translations?)(?:\/|$)/i;

/** So many things said of somebody or something are a record. Fewer are "nothing here", or "yes". */
const A_RECORD = 3;

/** How many values an answer in JSON holds that say something: no emptiness, no zero and no plain yes or no. What lies too deep is not looked for. */
function valuesIn(value: unknown, most: number, depth = 0): number {
    if (typeof value === "string") {
        return value.trim().length > 1 ? 1 : 0;
    }
    if (typeof value === "number") {
        return value === 0 ? 0 : 1;
    }
    let count = 0;
    for (const inner of value !== null && typeof value === "object" && depth < 8 ? Object.values(value) : []) {
        count += valuesIn(inner, most - count, depth + 1);
        if (count >= most) {
            break;
        }
    }
    return count;
}

/**
 * Whether an address that is named like people's business, or the staff's, says something of it to a
 * stranger: an order, an invoice, a list of customers. A website that does so forgot to ask who is
 * asking, more often than not. api is whether the address is under an API: a page of that name is
 * only somebody's business where it is of one record. An answer that says next to nothing is none.
 */
export function isPeoples(pathname: string, api: boolean, record: string, type: string, text: string, goBy: Rules = rules()): boolean {
    // What costs nothing is asked first. The list of names is long, and to get it ready takes a copy that has only just started as much time as all the rest together.
    const page = isPage(type);
    if ((page ? api || record === "" : !api) || !goBy.leaks.peoples.test(pathname)) {
        return false;
    }
    if (page) {
        return true;
    }
    try {
        return valuesIn(JSON.parse(text), A_RECORD) >= A_RECORD;
    } catch {
        // No JSON: as many words say something.
        return text.split(/\s+/, 2 * A_RECORD).length >= 2 * A_RECORD;
    }
}

/** Whether an answer of this kind is read through as text. */
export function isText(type: string): boolean {
    return rules().leaks.read.test(type.trim());
}

// ---- What is for nobody who is not signed in.

/** A list, or a record, that JSON holds under a name of its own: a question to an API can be answered with anything, whatever its address is called. */
const NAMED_IN_IT = /"([A-Za-z_-]{2,40})"\s{0,10}:\s{0,10}[[{]/g;
const LOOKED_FOR_NAMES = 2000;

/** The most of what may be people's details that is counted. */
const MOST_DETAILS = 5000;

/** What stands in a text before a mail address that is only the name of a thing: the days of a calendar have such names. */
const NAMES_A_THING = /"(?:i?cal_?uid|uid|guid|message_?id|event_?id)"\s{0,10}:\s{0,10}"$/i;

/** Where somebody lives, as shops ask for it beside the number of an order that was bought without an account. */
const A_POSTAL_CODE = /"(?:zip|postal|postcode|plz|cp|codigo_?postal|code_?postal)[a-z_]{0,12}"\s{0,10}:\s{0,10}"?([a-z0-9][a-z0-9 -]{2,9})/gi;
/** What is shorter than this somebody may have named by chance. */
const SAYS_WHO = 4;
/** So many digits are a telephone number. */
const A_NUMBER = 7;
const IS_A_SURNAME = /last|sur|family|apellido|nachname|cognome|sobrenome|^nom$/i;
/** An order may have more people in it than whoever ordered: who it goes to, and who sold it. */
const MOST_IN_AN_ORDER = 3;

/** All that anything is called in an answer, each once: a list of a thousand things has the same few names a thousand times. */
function namesIn(text: string): Set<string> {
    const names = new Set<string>();
    for (const [, name] of text.matchAll(/"([^"\\\s]{1,80})"\s{0,20}:/g)) {
        names.add(name);
    }
    return names;
}

/** A pattern as it is looked for from one place on. It is made once: a new one is slow for its first few thousand letters. */
const everywhere = new WeakMap<RegExp, RegExp>();

/** Whether anything in an answer is called the way a pattern looks for. The same is asked several times for one answer. */
const calledSo = new WeakMap<Set<string>, Map<RegExp, boolean>>();
function isCalled(names: Set<string>, pattern: InData): boolean {
    const known = calledSo.get(names) ?? new Map<RegExp, boolean>();
    calledSo.set(names, known);
    let is = known.get(pattern);
    if (is === undefined) {
        is = [...names].some((name) => pattern.called.test(name));
        known.set(pattern, is);
    }
    return is;
}

/** Each detail of somebody that an answer holds, under a name that says so. names are all that there are in it. */
function* detailsIn(text: string, patterns: InData[], names: Set<string>): Generator<{ pattern: RegExp; name: string; value: string }> {
    for (const pattern of patterns) {
        if (!isCalled(names, pattern)) {
            continue;
        }
        const each = everywhere.get(pattern) ?? new RegExp(pattern.source, `${pattern.flags}g`);
        everywhere.set(pattern, each);
        for (let at = 0; ; ) {
            each.lastIndex = at;
            const found = each.exec(text);
            if (found === null) {
                break;
            }
            at = each.lastIndex;
            const [, name, inWords, inNumbers] = found;
            yield { pattern, name: name.toLowerCase(), value: (inWords ?? inNumbers).trim().toLowerCase() };
        }
    }
}

/** Says whether a value stands in what somebody asked with. */
type IsSaid = (value: string) => boolean;

/**
 * The same for the thousands of values of one answer: each different one is looked for once, and one that is a word there by itself is found without going over all that was said.
 */
function saidIn(said: string): IsSaid {
    const [words, known] = [new Set(said.length < 500 ? [] : said.split(/[\s"',;:(){}[\]<>=&?|\\]+/)), new Map<string, boolean>()];
    return (value) => {
        const is = known.get(value) ?? (words.has(value) || said.includes(value));
        known.set(value, is);
        return is;
    };
}

/** So many different ones are looked for. An answer that holds more of them is not about one person. */
const MOST_LOOKED_FOR = 200;

function isAnyOf(all: Iterable<string>, is: IsSaid): boolean {
    const different = new Set<string>();
    for (const one of all) {
        if (!different.has(one)) {
            if (is(one)) {
                return true;
            }
            if (different.add(one).size >= MOST_LOOKED_FOR) {
                break;
            }
        }
    }
    return false;
}

function* addressesIn(text: string): Generator<string> {
    for (const { address } of emailsIn(text)) {
        yield address;
    }
}

function* postalCodesIn(text: string): Generator<string> {
    for (const [, code] of text.matchAll(A_POSTAL_CODE)) {
        yield code.trim().toLowerCase();
    }
}

/**
 * Whether whoever asks named something in the answer that says who they are: a mail address, a telephone number, where they live. Shops ask
 * for that beside the number of an order that was bought without an account. said is all that they asked with, in small letters.
 */
export function namesThemselves(text: string, said: string, goBy: Rules = rules(), names: Set<string> | null = null): boolean {
    if (said.trim() === "") {
        return false;
    }
    const isIn = saidIn(said);
    const isSaid = (value: string) => value.length >= SAYS_WHO && isIn(value);
    // A telephone number is written in many ways, and is the same one.
    const [digitsOf, isInNumbers] = [(one: string) => one.replace(/\D/g, ""), saidIn(said.replace(/(\d)[\s().+/-]{1,3}(?=\d)/g, "$1"))];
    let count = 0;
    for (const { name, value } of detailsIn(text, [...goBy.leaks.details, ...goBy.leaks.contacts, ...goBy.leaks.names], names ?? namesIn(text))) {
        if (goBy.leaks.names.some((looksLike) => looksLike.test(`"${name}":"${value}"`)) ? IS_A_SURNAME.test(name) && isSaid(value) : isSaid(value) || (digitsOf(value).length >= A_NUMBER && isInNumbers(digitsOf(value)))) {
            return true;
        }
        if (++count > MOST_DETAILS) {
            break;
        }
    }
    return isAnyOf(addressesIn(text), isIn) || isAnyOf(postalCodesIn(text), isSaid);
}

/** Whether so many different mail addresses stand in a text, but for the website's own and what the visitor said itself. */
function hasMails(many: number, text: string, host: string, isSaid: IsSaid): boolean {
    const mails = new Set<string>();
    for (const found of emailsIn(text)) {
        if (!isNobodys(found.host, host) && !isSaid(found.address) && !NAMES_A_THING.test(text.slice(Math.max(0, found.at - 40), found.at)) && mails.add(found.address).size >= many) {
            return true;
        }
    }
    return false;
}

/** Whether one and the same detail says so many different things in a text, but for what the visitor said itself: each of them is of somebody else. */
function hasDetails(many: number, text: string, patterns: InData[], isSaid: IsSaid, names: Set<string>): boolean {
    const byName = new Map<string, Set<string>>();
    let count = 0;
    for (const { pattern, name, value } of detailsIn(text, patterns, names)) {
        if (++count > MOST_DETAILS) {
            break;
        }
        if (!isSaid(value)) {
            const called = `${pattern.source} ${name}`;
            const values = (byName.get(called) ?? new Set()).add(value);
            if (values.size >= many) {
                return true;
            }
            byName.set(called, values);
        }
    }
    return false;
}

/** Whether something at an address may be such a thing: what an API says, or a file of data. A page is for reading. */
export const mayHoldLoot = (pathname: string, api: boolean, goBy: Rules = rules()): boolean => (api || goBy.leaks.data.test(pathname)) && !goBy.leaks.forAnyone.test(pathname) && !goBy.leaks.feeds.test(pathname);

/**
 * What in an answer is for nobody who is not signed in: a key that opens something, people's details, or their
 * business. Of people it takes several, or one where the address or the answer itself says that it is about them. said is all
 * that its visitor asked with: what somebody names is theirs, as an order is that they ask for with their mail address. And
 * isTold is whether they were told of the address: one's own bill is behind such a link, and never a list of customers.
 */
export function lootIn(pathname: string, type: string, text: string, host: string, said: string, isTold: boolean, goBy: Rules = rules()): Loot | null {
    const { leaks } = goBy;
    if (isPage(type) || (type.trim() !== "" && !leaks.read.test(type.trim()))) {
        return null;
    }
    if (leaks.keys.some((looksLike) => looksLike.test(text))) {
        return "keys";
    }
    const isBusiness = leaks.business.test(pathname);
    const named = [pathname, ...[...text.slice(0, LOOKED_FOR_NAMES).matchAll(NAMED_IN_IT)].map(([, name]) => `/${name}`)];
    const isNamed = named.some((name) => leaks.business.test(name) || leaks.persons.test(name));
    /** Whether anything there is called a shop. Where nothing is, every telephone is somebody's. */
    const hasPlaces = named.some((name) => leaks.places.test(name));
    let withoutThem: string | undefined;
    const names = namesIn(text);
    /** Whether it tells of so many people. Whose the telephones in it are is only looked for where there are so many. */
    const tellsOf = (many: number, isTheirs: IsSaid) => {
        const isReached = (one: string) => hasMails(many, one, host, isTheirs) || hasDetails(many, one, leaks.contacts, isTheirs, names);
        return (
            (isReached(text) && (isNamed || !hasPlaces || isReached((withoutThem ??= withoutPlaces(text, pathname, goBy))))) || hasDetails(many, text, isNamed ? [...leaks.details, ...leaks.names] : leaks.details, isTheirs, names)
        );
    };
    if (said.trim() !== "" && !tellsOf(MOST_IN_AN_ORDER + 1, saidIn("")) && namesThemselves(text, said.toLowerCase(), goBy, names)) {
        // One order, of somebody who said who they are.
        return null;
    }
    if (tellsOf(isNamed && !isTold ? leaks.people.data : leaks.people.many, saidIn(said.toLowerCase()))) {
        return "people";
    }
    return isBusiness && !isTold && isPeoples(pathname, true, "", type, text, goBy) ? "people" : null;
}

/** Whether an answer tells of more people than one: a list of them, and not one order, nor the page of a company with its own mail address. said is all that its visitor asked with. */
export function tellsOfSeveral(text: string, host: string, said: string, goBy: Rules = rules()): boolean {
    const { details, contacts, names } = goBy.leaks;
    const isSaid = saidIn(said);
    return hasMails(2, text, host, isSaid) || hasDetails(2, text, [...details, ...contacts, ...names], isSaid, namesIn(text));
}

/**
 * Is told what the website answers: the status, the kind and the text. Gives what goes out in its place, or null where it may go. That it may is said at
 * once, and not a moment later: some websites end the connection as soon as they have said all.
 */
export interface Look {
    (status: number, type: string, text: string): Promise<Response | null> | null;
    /** Whether it is only to be known what the answer says: it goes out at once, whatever comes of the look. */
    isSample?: boolean;
    /** Whether a page is looked at as well: that of an address where somebody signs in may be the one again that they typed their password on. */
    ofPages?: boolean;
}

/**
 * How long an answer is waited for before what there is of it is looked at. Most are there at once. Others go on for as long as somebody listens, such as the
 * words of a chat, and nobody is to wait for those. Only where a list was opened and nothing is in it yet is more of it waited for.
 */
export const WAITED_FOR_MS = 100;
export const WAITED_AT_MOST_MS = 1000;
export const isOnlyBegun = (text: string): boolean => /^\s*(?:[[{][^]*[[{:]\s*|[[{]\s*)?$/.test(text);

/** Whether an answer of this kind is looked at before it goes out: one that is no page and no stream, and can be read. */
export const isLookedThrough = (type: string, ofPages = false): boolean => (ofPages || !isPage(type)) && !isStream(type) && (type.trim() === "" || isText(type));

/** Shows an answer to whoever looks at it. The answer itself is whole afterwards. */
export async function lookedAt(answer: Response, look: Look): Promise<Response | null> {
    const type = answer.headers.get("content-type") ?? "";
    const { body } = answer.body !== null && isLookedThrough(type, look.ofPages) ? answer.clone() : { body: null };
    const textOf = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
    const text = body === null ? "" : textOf((await readSoFar(body, LOOKED_THROUGH, WAITED_FOR_MS, { withinMs: WAITED_AT_MOST_MS, where: (bytes) => isOnlyBegun(textOf(bytes)) })).bytes);
    return look(answer.status, type, text);
}
