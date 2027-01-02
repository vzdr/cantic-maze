// What somebody is signed in with.
//
// A network address and the name of a browser are changed in a moment. What somebody is signed in with is not: to be anybody on a website they have to
// show what the website itself handed them for that, a cookie or a token. So this file knows a sign-in again, from whatever address it is shown and under
// whatever name. What was done with it is held against it there as well (core.ts), and what is read with it is counted together wherever it is read from.
//
// Whoever is taken for somebody else here would be shut out for them. So nothing is followed that is not certain to be one person's own:
//
//   - A sign-in is what the website was seen to hand out to somebody who said their name and signed in, or what it had handed them before, where it goes on by
//     that. No key in a page is one, no token from elsewhere, and none that somebody had made for another.
//   - Where several cookies came with it, one of them may be the same for a whole company, or for everybody. So all of them have to be shown together, but for
//     those that stay the same when somebody signs in anew.
//   - What was handed out twice, or was in use before it was handed out, is several people's, and then so is all that goes by that name.
//   - Whoever signs in anew begins anew, whatever they go on showing beside it. And whose account it is does not matter: twenty people may have one.
//   - What somebody could guess stands for nobody.
//
// A website's owner may say which of its cookies is the one that signs somebody in. That one is followed as well where nobody saw it being handed out, as where a login by
// Google goes around the plugin: whoever does something with it is held by it. Nobody is let off for it, because whether it is worth anything nobody here knows. And it adds to what this
// file finds out by itself, and takes nothing away from that.
//
// Many a website has the same in that cookie for whoever is not signed in, and an owner may name the wrong one. Everybody who has it would be shut out for one of them. So what the website hands to
// whoever comes is no login, nor is what it turns several people away with, or what so many have that it cannot be one person's (isNoLogin).
//
// For letting somebody off it takes less: there it is enough that whoever was caught did not show it.
//
// What stands for each of them stays in the memory of this program, and is forgotten with it. Nothing here is written down or sent anywhere (core.ts says by
// which names other copies are told of it).

import { asRuled, mayBeASignIn, queryOf } from "./hunt.js";
import { rules } from "./rules.js";
import { createCommon, fieldsIn, remember } from "./small.js";

/** One thing that a request shows, or that an answer hands out, by which the website may know who somebody is. */
export interface Thing {
    /** What stands for it. */
    mark: number;
    text: string;
    /** The name of the cookie it stands in, or of the field where it was said with a colon behind it, and "" for one that stands in a header. */
    called: string;
}

/** What came with one sign-in, and whatever the website has handed out in the place of that since. */
export interface SignIn {
    /** What it is held by. */
    id: number;
    at: number;
    /** Whether somebody said their name for it. No other one is followed. */
    isNamed: boolean;
    /** What stands for that name: two sign-ins with the same are one person's. */
    whose: number;
    /** Whether it is certain that the website took it (tookSignIn in hunt.ts). */
    isSure: boolean;
    /** The names of its cookies. */
    cookies: Set<string>;
}

export interface Logins {
    /**
     * Notes what the website handed out to somebody who signed in. shown is what the request showed, name what they typed to say who they are, and "" where that is not known. isSure is
     * whether it is certain that the website took it, and also is given where some of what this sign-in brought is noted already.
     */
    signsIn(shown: Thing[], out: Thing[], name: string, isSure: boolean, also?: SignIn): SignIn | undefined;
    /** Notes what it handed out at any other time. */
    handsOut(shown: Thing[], out: Thing[]): void;
    /** Notes that somebody made something of what came with a sign-in (tokens.ts): whoever shows it has that one as well. The first few are enough, because whoever makes many is held by then. */
    isMadeOf(mark: number, own: number): void;
    /** Notes what was shown by somebody whom the website gave something that it gives no stranger. */
    takes(shown: Thing[]): void;
    /** Notes what was shown by somebody whom it turned away, or sent to where one signs in. whose is the plugin's own name for them. */
    turnsAway(shown: Thing[], whose: string): void;
    /** Notes what it hands to a stranger. */
    givesAnybody(out: Thing[]): void;
    /** Notes from where something is shown and by what kind of browser or program, and gives the name of the cookie that the owner named by mistake, once: so many have the same in it. */
    comes(shown: Thing[], network: string, look: string): string | undefined;
    /** Whether something that stands in a cookie which the owner named is no login all the same. */
    isNoLogin(mark: number): boolean;
    /** What is shown that the owner says is a login, and whether there is any. */
    namedIn(shown: Thing[]): Thing[];
    isNamed(shown: Thing[]): boolean;
    /** What stands for the login that is shown, where the website was seen to hand it out here since a time to somebody who signed in anew. */
    newOf(shown: Thing[], since: number): number | undefined;
    /** What stands for the login that is shown, where the website was seen to take it here, whenever that was. Undefined for any other. */
    takenOf(shown: Thing[]): number | undefined;
    /** What is shown, and first of all what the website is known to go by: nobody hides that behind a hundred cookies of their own. */
    foremost(shown: Thing[]): Thing[];
    /** The sign-in that is shown, where it is certain that only one person has it: the one that this program saw being handed out, or else what the owner says is one. */
    signInOf(shown: Thing[]): SignIn | undefined;
    /** The same as far as this program saw it being handed out. */
    seenIn(shown: Thing[]): SignIn | undefined;
    /** What every sign-in is held by that is shown: several, where the owner named several cookies. */
    idsOf(shown: Thing[]): number[];
    /** The one thing that by itself stands for the sign-in that is shown, wherever it is. Undefined where it takes several. */
    soleOf(shown: Thing[]): Thing | undefined;
    /** When somebody signed in last with what is shown, as far as this program knows. */
    signedInAt(shown: Thing[]): number;
    /** What stands for each thing that came with a sign-in. It stays the same where the website changes one for the next. Several people may have the same. */
    givenOf(shown: Thing[]): number[];
    /** What stands for whatever is certain to be this one visitor's: their sign-in, or a cookie that the website handed out here once, to one stranger. */
    ownOf(shown: Thing[]): number[];
    /** Whether something is shown that somebody was given for signing in before a time, and that is none of the others. */
    isKnownBefore(shown: Thing[], before: number, others: ReadonlySet<number>): boolean;
    /** Whether something is shown that somebody was given from one time to another for a sign-in that the website surely took, and that is none of the others. */
    isNewIn(shown: Thing[], since: number, until: number, others?: ReadonlySet<number>): boolean;
    /** Whether the website hands out a cookie of that name itself. */
    isTheirs(name: string): boolean;
}

/** So much is kept: things that came with a sign-in, things that were in use, names of cookies and fields, and of each what was handed out under it lately. */
const MOST_HANDED = 10_000;
/** Of what takes each other's place with every answer the last few are known: a browser asks for several things at once. */
const MOST_OF_ONE = 8;
const MOST_IN_USE = 5000;
const MOST_NAMES = 60;
const MOST_LATELY = 1000;
/** With fewer different ones that were handed out under a name nobody knows whether everybody is given another one. */
const DIFFERENT_ENOUGH = 3;
/** Whoever presses twice may be handed the very same twice: a token has the second in it when it was made. */
const A_MOMENT_MS = 10_000;
/** What so many networks show within a day, with so many kinds of browsers and programs, is no one person's. And what was turned away from so many networks is no login. */
const MANY = { networks: 12, looks: 4 };
const TURNED_AWAY = 3;
const A_DAY_MS = 24 * 60 * 60_000;
/** No request shows more than so many, of so many cookies, and nothing is looked at that is longer, or so short that it could be guessed. */
const MOST_SHOWN = 16;
const MOST_COOKIES = 500;
const LONGEST = 8000;
const SHORTEST = 20;
/** So much is read of what is sent to sign in, and of the answer. */
const MOST_READ = 64 * 1024;

/** A number that stands for a text. It is long enough that no two things on one website have the same. */
export function longMarkOf(text: string): number {
    let [one, two] = [0xdeadbeef, 0x41c6ce57];
    for (let at = 0; at < text.length; at++) {
        const letter = text.charCodeAt(at);
        one = Math.imul(one ^ letter, 2654435761);
        two = Math.imul(two ^ letter, 1597334677);
    }
    one = Math.imul(one ^ (one >>> 16), 2246822507) ^ Math.imul(two ^ (two >>> 13), 3266489909);
    two = Math.imul(two ^ (two >>> 16), 2246822507) ^ Math.imul(one ^ (one >>> 13), 3266489909);
    return 4294967296 * (2097151 & two) + (one >>> 0);
}

/** Whether nobody can guess a value: there is a long row in it of letters and digits as they were drawn. One in thirty has hardly a digit in it. */
export const isDrawn = (value: string): boolean =>
    (value.slice(0, LONGEST).match(/[A-Za-z0-9_-]{20,}/g) ?? []).some((row) => {
        const [digits, small, large] = [/\d/g, /[a-z]/g, /[A-Z]/g].map((kind) => row.match(kind)?.length ?? 0);
        return new Set(row.slice(0, 200)).size >= 9 && ((digits >= 1 && small + large >= 2) || (small >= 3 && large >= 3));
    });

/** A form's own number stands on the page for whoever sends the form: it says nothing of who that is. */
const A_FORMS_OWN = /csrf|xsrf|nonce/i;

/** What stands for one value, or null for one that somebody could guess. */
const thingOf = (value: string, called: string): Thing | null => (value.length < SHORTEST || value.length > LONGEST || !isDrawn(value) ? null : { mark: longMarkOf(value), text: value, called });

/** A value as a website reads it: without the quotation marks around it and the percent signs in it. */
function asRead(raw: string): string {
    const bare = raw.trim().replace(/^"(.*)"$/, "$1");
    try {
        return bare.includes("%") ? decodeURIComponent(bare) : bare;
    } catch {
        return bare;
    }
}

/** One cookie: what it is called, and its value. */
function parted(pair: string): [name: string, value: string] {
    const at = pair.indexOf("=");
    return at < 0 ? ["", ""] : [pair.slice(0, at).trim(), asRead(pair.slice(at + 1))];
}

const isNoSignIn = (name: string): boolean => A_FORMS_OWN.test(name) || !mayBeASignIn(name);

/** Keys without the word before each that says of what kind it is. One with a name and a password in it is another sign-in every time, and left out. */
const keysOf = (said: string[]): string[] =>
    said
        .map((key) => key.trim())
        .filter((key) => key.length >= SHORTEST && !/^(?:basic|digest)\b/i.test(key))
        .map((key) => key.replace(/^[\w-]{1,20}\s+/, "").trim());

/** What stands in the headers of a request by which the website may know who somebody is: each value, and the name of its cookie. */
export function valuesShown(headers: Headers): [value: string, called: string][] {
    const cookies = (headers.get("cookie") ?? "").split(";", MOST_COOKIES).map(parted);
    const keys = keysOf([headers.get("authorization") ?? "", ...rules().visitors.keyHeaders.map((name) => headers.get(name) ?? "")]);
    return [...cookies.flatMap(([name, value]): [string, string][] => (value.length < SHORTEST || isNoSignIn(name) ? [] : [[value, name]])), ...keys.map((key): [string, string] => [key, ""])];
}

/** All that a request shows by which the website may know who somebody is. */
export function thingsIn(headers: Headers, url: URL): Thing[] {
    const { keyFields } = rules().visitors;
    const fields = url.search === "" ? [] : queryOf(url).filter(([name]) => keyFields.test(name));
    const shown = [...valuesShown(headers), ...keysOf(fields.map(([, value]) => value)).map((key) => [key, ""])];
    return [...new Map(shown.flatMap(([value, called]) => thingOf(value, called) ?? []).map((thing) => [thing.mark, thing])).values()];
}

/** What the lines of an answer hand out that set a cookie. What a script on a page can read may be anything, but for what somebody is given for signing in. */
export const thingsSet = (cookies: string[], signsIn: boolean): Thing[] =>
    cookies
        .filter((line) => signsIn || /;\s*httponly/i.test(line))
        .map((line) => parted(line.split(";", 1)[0]))
        .map(([name, value]) => (isNoSignIn(name) ? null : thingOf(value, name)))
        .filter((thing) => thing !== null);

/** What stands in some data, each with the name nearest to it. */
function valuesIn(text: string): [name: string, value: string][] {
    const found: [string, string][] = [];
    const walk = (said: unknown, name: string, depth: number) => {
        if (typeof said === "string" || typeof said === "number") {
            found.push([name, String(said)]);
        } else if (typeof said === "object" && said !== null && depth < 6) {
            Object.entries(said)
                .slice(0, 60)
                .forEach(([called, inside]) => walk(inside, Array.isArray(said) ? name : called, depth + 1));
        }
    };
    walk(JSON.parse(text), "", 0);
    return found.slice(0, 200);
}

/** What a token is called in an answer. */
const A_TOKEN = /(?:^|_)(?:token|jwt|session|session_id|sid|bearer|access|auth|credential)$/;

/** The tokens that an answer to a sign-in hands out in what it says. type is what kind of answer it says that it is. */
export function thingsSaid(type: string, text: string): Thing[] {
    if (!/\bjson\b/i.test(type) || text.length > MOST_READ) {
        return [];
    }
    try {
        return valuesIn(text)
            .map(([name, value]) => (A_TOKEN.test(asRuled(name)) && !A_FORMS_OWN.test(name) ? thingOf(value, `${name}:`) : null))
            .filter((thing) => thing !== null)
            .slice(0, MOST_SHOWN);
    } catch {
        // Not all of it is there.
        return [];
    }
}

/** What stands in something that was sent, each with the name of its field. type is the kind of it. */
function fieldsSent(type: string, sent: string): [name: string, value: string][] {
    if (sent === "" || sent.length > MOST_READ) {
        return [];
    }
    const border = /^multipart\/form-data\b.*\bboundary="?([^";]{1,200})/i.exec(type)?.[1];
    if (border !== undefined) {
        return sent.split(`--${border}`, 60).map((part) => {
            const [head, ...said] = part.replace(/\r\n/g, "\n").split("\n\n");
            return [/\bname="([^"]{0,200})"/i.exec(head)?.[1] ?? "", said.join("\n\n")];
        });
    }
    try {
        return valuesIn(sent);
    } catch {
        return fieldsIn(sent).slice(0, 60);
    }
}

/** What the field is called in which somebody says who they are: by one of its words, by how it ends, or by all of it or its last word. */
const [MAIL, A_USERS_NAME, OR_SO] = [
    ["mail", "email", "correo", "courriel", "posta"],
    ["username", "userlogin", "loginname", "usuario", "usuari", "benutzer", "benutzername", "utente", "utilisateur", "identifiant", "kennung"],
    [
        ...["user", "login", "log", "account", "accountname", "accountnumber", "accountid", "identifier", "identity", "principal", "handle", "member", "memberid", "customerid", "customernumber", "userid", "uid", "uname", "phone", "phonenumber", "mobile", "telefono", "name"],
        // The number of an identity card, or of somebody who studies or pays taxes.
        ...["dni", "nif", "nie", "rut", "rfc", "curp", "cpf", "cedula", "matricula", "codicefiscale", "documentnumber", "numerodocumento", "numdocumento", "nrodocumento"],
    ],
];

/** A field's own name: "user[email]", and "1_email" as Next.js writes the fields of its own forms. */
const fieldOf = (name: string): string => asRuled((name.split(/[[\].]+/).filter((part) => part !== "").pop() ?? "").replace(/^\d+_/, ""));

/** Whether somebody typed a password in what was sent. */
export const typesAPassword = (type: string, sent: string): boolean => fieldsSent(type, sent).some(([name, value]) => value.trim() !== "" && rules().sent.signIn.test(fieldOf(name)));

/**
 * What somebody typed to say who they are when they signed in, and "" where nothing says so. Where only a password is asked for, everybody who knows it may be handed the same. type is the
 * kind of what was sent.
 */
export function nameTyped(type: string, sent: string): string {
    const { secret } = rules().sent;
    const typed = fieldsSent(type, sent).find(([name, value]) => {
        const field = fieldOf(name);
        const [words, whole] = [field.split("_"), field.replace(/_/g, "")];
        const isSo = words.some((word) => MAIL.includes(word)) || A_USERS_NAME.some((each) => whole.endsWith(each)) || OR_SO.includes(whole) || OR_SO.includes(words[words.length - 1]);
        return isSo && value.trim() !== "" && !secret.test(field);
    });
    return typed?.[1].trim() ?? "";
}

/**
 * Who somebody says they are who signs in: all that they typed but the password, and without what an app says anew each time. "" where there is nothing of the kind. More than the name counts,
 * because a company's own may stand beside it that all of its people type. Where none of it goes by a word for a name that is known here it begins with a question mark: then it may be a name by
 * another word, in any language there is, or something of the page's that stands beside the password.
 */
export function signsInAs(type: string, sent: string): string {
    const isNamed = nameTyped(type, sent) !== "";
    if (!isNamed && !typesAPassword(type, sent)) {
        return "";
    }
    const { secret, everyTime, everyTimeIn } = rules().sent;
    const isTheirs = (field: string) => !secret.test(field) && !everyTime.test(field) && !everyTimeIn.test(field);
    const said = fieldsSent(type, sent)
        .map(([name, value]) => [fieldOf(name), value.trim().replace(/[A-Z]+/g, (letters) => letters.toLowerCase())])
        .filter(([field, value]) => value !== "" && isTheirs(field))
        .map((field) => field.join("="))
        .join("\n");
    return isNamed || said === "" ? said : `?${said}`;
}

/** Something that came with a sign-in, or that the website handed out later in its place: since when whoever shows it is known. */
interface Handed {
    signIn: SignIn;
    called: string;
    since: number;
    /** What stands for the first of all that took each other's place, and for the latest of them. */
    chain: number;
    latest: number[];
    /** Whether nobody saw it being handed out for signing in: only the owner's word says that it is a sign-in. */
    isBySaying?: boolean;
    /** How many that somebody made of it are known. */
    made?: number;
}

/** What is known of what the website hands out under a name. */
interface Named {
    different: number;
    /** What was handed out lately, when, and what stands for the name that somebody had typed for it. */
    lately: Map<number, { at: number; whose: number }>;
    /** Whether it is several people's, whether whoever signs in anew is given another one, and whether it was seen to stay then. */
    isShared: boolean;
    isRenewed: boolean;
    stays: boolean;
}

const isCookie = (called: string): boolean => called !== "" && !called.endsWith(":");
const NOBODY = longMarkOf("");

/** loginCookies are the names of cookies that sign somebody in by the owner's own word. */
export function createLogins(now: () => number, loginCookies: string[] = []): Logins {
    /** By what stands for it. */
    const handed = new Map<number, Handed>();
    const inUse = new Map<number, true>();
    /** What was shown by whoever the website gave something that it gives no stranger. */
    const taken = new Map<number, true>();
    /** Of the cookies that the owner named: what was shown in them, what of it is no login and why, and what is known of who has it. */
    const shownNamed = new Map<number, true>();
    /** Who showed each of those first, and which of them somebody else has shown since: another network, or another kind of browser. */
    const [firstShownBy, shownByTwo] = [new Map<number, string>(), new Map<number, true>()];
    const noLogins = new Map<number, "many" | "anybody's" | "turned away">();
    const [byNetwork, byLook, turned] = [MANY.networks, MANY.looks, TURNED_AWAY].map((visitors) => createCommon(now, { visitors, withinMs: A_DAY_MS, forMs: A_DAY_MS, most: MOST_LATELY }));
    const names = new Map<string, Named>();
    let signIns = 0;

    /** What is known of a name. One that is new makes room for itself: many a website makes a name up for every visitor, and those never come to more than one. */
    function namedSo(called: string): Named {
        const known = names.get(called) ?? { different: 0, lately: new Map(), isShared: false, isRenewed: false, stays: false };
        if (!names.has(called) && names.size >= MOST_NAMES) {
            names.delete([...names].find(([, one]) => one.different < DIFFERENT_ENOUGH)?.[0] ?? (names.keys().next().value as string));
        }
        names.set(called, known);
        return known;
    }

    /** Notes that something was handed out, and whether that is more than one person's by now. */
    function note({ mark, called }: Thing, whose = NOBODY) {
        const [name, at] = [namedSo(called), now()];
        const before = name.lately.get(mark);
        const isTwice = before !== undefined && !(whose !== NOBODY && before.whose === whose && at - before.at <= A_MOMENT_MS);
        name.isShared ||= isTwice || inUse.has(mark);
        if (before === undefined) {
            name.different++;
            remember(name.lately, mark, { at, whose }, MOST_LATELY);
        }
    }

    /** Whether every visitor is handed another one under a name, as far as that was seen. */
    const isAnotherForEach = (called: string): boolean => {
        const name = names.get(called);
        return name !== undefined && !name.isShared && name.different >= DIFFERENT_ENOUGH;
    };
    const isFollowed = (called: string): boolean => {
        const { isShared = false, isRenewed = false, stays = false } = names.get(called) ?? {};
        return !isShared && (isRenewed || !stays);
    };
    /** What of it came with a sign-in, and by what of that whoever shows it may be known. */
    const givenIn = (shown: Thing[]): Handed[] => shown.flatMap(({ mark }) => handed.get(mark) ?? []);
    const followedIn = (shown: Thing[]): Handed[] => givenIn(shown).filter((one) => isFollowed(one.called));

    /** Notes that something in a cookie which the owner named is no login. Whatever took its place is somebody's from then on, and not of all who had it. */
    function isNone(mark: number, why: "many" | "anybody's" | "turned away") {
        remember(noLogins, mark, why, MOST_IN_USE);
        handed.delete(mark);
        // Nor does anything go on from it.
        [...handed].filter(([, one]) => one.isBySaying === true && one.signIn.id === mark).forEach(([other]) => handed.delete(other));
    }
    /** What a stranger is handed, and somebody has already, is what whoever comes there has. */
    const givesAnybody = (out: Thing[]) => out.filter(({ mark, called }) => loginCookies.includes(called) && shownNamed.has(mark)).forEach(({ mark }) => isNone(mark, "anybody's"));

    /** Every sign-in that is shown whole. Of a token it takes no more: it is only shown where it opens something. */
    function wholeIn(its: Handed[]): SignIn[] {
        return [...new Set(its.map(({ signIn }) => signIn))].filter((signIn) => {
            const has = new Set(its.filter((one) => one.signIn === signIn).map(({ called }) => called));
            return signIn.isNamed && ([...has].some((called) => !isCookie(called)) || [...signIn.cookies].filter(isFollowed).every((called) => has.has(called)));
        });
    }

    /** The cookies that are sign-ins by the owner's own word, in the order in which they were named, and what is known of each. */
    const saidIn = (shown: Thing[]): { thing: Thing; its: Handed }[] =>
        shown
            .filter(({ mark, called }) => loginCookies.includes(called) && !noLogins.has(mark))
            .sort((one, other) => loginCookies.indexOf(one.called) - loginCookies.indexOf(other.called))
            .map((thing) => {
                const { mark, called } = thing;
                // Nobody knows since when it is theirs. What stands for it is a number for it as well, and no other sign-in has such a long one.
                const itself = { signIn: { id: mark, at: Number.NEGATIVE_INFINITY, isNamed: false, whose: NOBODY, isSure: false, cookies: new Set([called]) }, called, since: now(), chain: mark, latest: [mark], isBySaying: true };
                return { thing, its: handed.get(mark) ?? itself };
            });

    /** Every sign-in that is shown. A server may show its own beside that of each customer it asks for: then nobody knows whose doing it is, and there is none. */
    function signInsIn(shown: Thing[]): SignIn[] {
        const seen = wholeIn(followedIn(shown));
        return seen.length > 1 ? [] : [...new Set([...seen, ...saidIn(shown).map(({ its }) => its.signIn)])];
    }
    const signInOf = (shown: Thing[]): SignIn | undefined => signInsIn(shown)[0];

    return {
        signsIn(shown, out, name, isSure, also) {
            const at = now();
            const its = givenIn(shown);
            const news = out.filter(({ mark }) => !shown.some((thing) => thing.mark === mark));
            for (const { called } of name === "" ? [] : its.filter((one) => isCookie(one.called))) {
                // What stays when somebody signs in is not what they are signed in with: a company, a device, or a number that whoever uses this browser goes on with. If it were followed
                // nobody could get rid of what somebody else did with it.
                Object.assign(namedSo(called), news.some((thing) => thing.called === called) ? { isRenewed: true } : { stays: true });
            }
            news.forEach((thing) => note(thing, longMarkOf(name)));
            // Many a website goes on by what it handed somebody when they first came, once they have signed in.
            const brought = news.length > 0 || also !== undefined ? news : shown.filter(({ called }) => isCookie(called) && isAnotherForEach(called));
            if (brought.length === 0) {
                return also;
            }
            const signIn = also ?? { id: ++signIns, at, isNamed: name !== "", whose: longMarkOf(name.toLowerCase()), isSure, cookies: new Set<string>() };
            signIn.isSure ||= isSure;
            // Whoever was known before is known still: a token lives for some minutes, and what it is changed for says nothing new of them.
            const since = Math.min(at, ...its.map((one) => one.since));
            for (const { mark, called } of brought) {
                handed.delete(mark);
                remember(handed, mark, { signIn, called, since, chain: mark, latest: [mark] }, MOST_HANDED);
                if (isCookie(called)) {
                    signIn.cookies.add(called);
                }
            }
            return signIn;
        },
        handsOut(shown, out) {
            const said = saidIn(shown);
            givesAnybody(out.filter(({ called }) => !shown.some((one) => one.called === called)));
            for (const thing of out.filter(({ mark }) => !shown.some((one) => one.mark === mark))) {
                // What takes the place of a cookie that came with a sign-in goes on for it. What is handed out beside it may be for somebody else.
                const named = said.find(({ its }) => its.called === thing.called);
                // By the owner's word alone it may be what everybody has who is not signed in. Once two have shown it nothing goes on from it: what somebody signs in with then is their own.
                const before = givenIn(shown).find((one) => one.called === thing.called) ?? (named !== undefined && !shownByTwo.has(named.thing.mark) ? named.its : undefined);
                if (named !== undefined && before !== undefined && before === named.its) {
                    remember(handed, named.thing.mark, before, MOST_HANDED);
                }
                const already = handed.get(thing.mark)?.signIn;
                if (before !== undefined && already === before.signIn) {
                    // Two pages that were asked for at once.
                    continue;
                }
                if (already !== undefined && loginCookies.includes(thing.called)) {
                    // It has taken the place of somebody else's as well: that is what is left once somebody has signed out.
                    isNone(thing.mark, "anybody's");
                    continue;
                }
                note(thing);
                if (before !== undefined) {
                    remember(handed, thing.mark, before, MOST_HANDED);
                    before.latest.push(thing.mark);
                    before.latest.splice(0, before.latest.length - MOST_OF_ONE).forEach((mark) => handed.delete(mark));
                }
            }
        },
        givesAnybody,
        isMadeOf(mark, own) {
            const its = handed.get(own);
            if (its !== undefined && !handed.has(mark) && (its.made ?? 0) < MOST_OF_ONE) {
                its.made = (its.made ?? 0) + 1;
                remember(handed, mark, its, MOST_HANDED);
            }
        },
        turnsAway(shown, whose) {
            for (const { mark } of saidIn(shown).map(({ thing }) => thing)) {
                if (!taken.has(mark) && turned.note(String(mark), whose)) {
                    isNone(mark, "turned away");
                }
            }
        },
        comes(shown, network, look) {
            let mistaken: string | undefined;
            for (const { mark, called } of saidIn(shown).map(({ thing }) => thing)) {
                remember(shownNamed, mark, true, MOST_IN_USE);
                const whose = `${network} ${look}`;
                if ((firstShownBy.get(mark) ?? whose) !== whose) {
                    remember(shownByTwo, mark, true, MOST_IN_USE);
                }
                if (!firstShownBy.has(mark)) {
                    remember(firstShownBy, mark, whose, MOST_IN_USE);
                }
                if ([byNetwork.note(String(mark), network), byLook.note(String(mark), look)].every(Boolean)) {
                    isNone(mark, "many");
                    mistaken = called;
                }
            }
            return mistaken;
        },
        isNoLogin: (mark) => noLogins.has(mark),
        namedIn: (shown) => saidIn(shown).map(({ thing }) => thing),
        isNamed: (shown) => saidIn(shown).length > 0,
        takes(shown) {
            for (const { mark } of shown) {
                if (noLogins.get(mark) === "turned away") {
                    noLogins.delete(mark);
                }
                remember(taken, mark, true, MOST_IN_USE);
                if (!handed.has(mark)) {
                    remember(inUse, mark, true, MOST_IN_USE);
                }
            }
        },
        newOf: (shown, since) => followedIn(shown).find((one) => one.isBySaying !== true && one.signIn.isSure && one.since >= since)?.signIn.id,
        takenOf: (shown) => followedIn(shown).find((one) => one.isBySaying !== true && one.signIn.isSure)?.signIn.id ?? shown.find(({ mark }) => taken.has(mark))?.mark,
        foremost(shown) {
            const goesFirst = ({ mark, called }: Thing) => (loginCookies.includes(called) ? 2 : Number(handed.has(mark)));
            return shown.length <= MOST_SHOWN ? shown : [...shown].sort((one, other) => goesFirst(other) - goesFirst(one)).slice(0, MOST_SHOWN);
        },
        signInOf,
        seenIn: (shown) => signInsIn(shown).find((signIn) => wholeIn(followedIn(shown)).includes(signIn)),
        idsOf: (shown) => signInsIn(shown).map(({ id }) => id),
        soleOf(shown) {
            const signIn = signInOf(shown);
            const its = signIn === undefined ? [] : shown.filter((thing) => followedIn([thing])[0]?.signIn === signIn);
            const sole = its.find(({ mark }) => !isCookie(handed.get(mark)?.called ?? "")) ?? (its.length === 1 ? its[0] : undefined);
            return sole ?? saidIn(shown)[0]?.thing;
        },
        signedInAt: (shown) => Math.max(...shown.map(({ mark }) => handed.get(mark)?.signIn.at ?? Number.NEGATIVE_INFINITY)),
        givenOf: (shown) => givenIn(shown).map(({ chain }) => chain),
        ownOf(shown) {
            const signIn = signInOf(shown);
            const asAStranger = shown.filter(({ mark, called }) => !handed.has(mark) && isAnotherForEach(called) && names.get(called)?.lately.has(mark) === true);
            return [...(signIn === undefined ? [] : [longMarkOf(`sign-in ${signIn.id}`)]), ...asAStranger.map(({ mark }) => mark)];
        },
        isKnownBefore: (shown, before, others) => givenIn(shown).some((one) => one.isBySaying !== true && one.since < before && !others.has(one.chain)),
        isNewIn: (shown, since, until, others) => givenIn(shown).some((one) => one.since >= since && one.since < until && one.signIn.isSure && others?.has(one.chain) !== true),
        isTheirs: (name) => names.has(name),
    };
}
