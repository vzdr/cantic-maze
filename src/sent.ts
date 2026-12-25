// What was sent with a request: a form, or what a page's own script or a program sends as data.
//
// The very first request of something that knows its way can be the one that breaks in, and then the trick
// is seldom in the address: it is in the form. So what is sent is looked at for the same signs as an
// address (hunt.ts), here, on the website's own machine. Nothing of it is written down or told to
// anybody: that there was a sign is all that is ever said of it.
//
// People write all kinds of things into forms: an apostrophe, a price in inches, a question about a
// database, a page of code. None of that may ever cost them anything. So a sign counts in a field that
// nobody writes a sentence in: a number, a mail address, a date, the order of a list. In a message, a title, a
// search, and in a field whose name says nothing, it counts only where the trick is all that the field says: whoever
// tells of one, or asks about one, says more than that. A password is never looked at, whoever sends it.
//
// Which fields are which is in rules.json. How a form is read, whichever way it is written, is in reading.ts. The same
// is in php/cantic-maze/lib/Sent.php.

import { asRuled, type Asked, type Found, goesThroughKnownHole, isAllItSays, isASentence, isNothingElse, oneOf, type Sender, type Sign, signsInName, signsInValue, signsInWords, tellsOfIt } from "./hunt.js";
import { createReading, type Taken } from "./reading.js";
import { ORDINARY, type Rules, rules, type Steps, toTheEnd } from "./rules.js";
import { fieldsIn } from "./small.js";

/** So much of what is sent is waited for before the website is given any of it. What comes after that is looked at as it goes by. */
export const LOOKED_AT = 128 * 1024;
/** What one field says is looked at in steps of this. */
const A_STEP = 16 * 1024;
/** So much of each stands in the next one too. */
const TWICE = 2000;
/**
 * So many fields of a piece are read one by one. Where there are more, the others are read as one text: nobody can keep a server busy
 * with a form, and nobody can hide a trick behind a thousand others.
 */
const READ_ONE_BY_ONE = 500;
/** What stands between two of them then. No trick goes on over it. */
const BETWEEN = " _ ";
/** Whoever is signed in may keep whole texts in a field that is named like a small one: the words of a message that the shop sends, under "order_email". */
const LONGEST_SHORT = 1000;
const IS_A_TEXT = /[\r\n]|<[a-z!/]/i;

/** A file's name that leads out of the folder it is put in. A browser sends the name alone, or with the folders below the one that was chosen. */
const LEADS_OUT = /(?:^|[\\/]|%2f|%5c)(?:\.|%2e){2}(?:[\\/]|%2f|%5c|$)|%00|\0/i;
/** Where JSON begins its fields say all that is in it, and XML that somebody tells of is no XML that is sent. */
const IS_IN_JSON = /^[\s\ufeff]{0,1000}[[{"]/;
/** A film, a song or a map of another website's, in the words in which those services hand them out: many a form asks for one. It can do nothing on the page that shows it. */
const AN_EMBEDDED_PAGE = /<iframe\s(?=[^<>]{0,2000}\bsrc\s{0,5}=\s{0,5}["']?(?:https?:)?\/\/)(?![^<>]{0,2000}[\s"'/](?:on[a-z]{1,30}|srcdoc)\s{0,5}=)[^<>]{0,2000}>/gi;
/** A program in the place of a form. There are holes that run whatever is sent to them like that. */
const IS_A_PROGRAM = /^\s*<\?(?:php\b|=)/i;
/** So much of a piece is looked at once more with the next one, for what stands in no field. */
const TAIL = 500;

/**
 * Which signs count in the fields of one name, and whether what they say has to be nothing but a trick for that. isIt is whether it is named
 * so, and not only ends like that, isWords whether people write there as they like, and isAPage whether that may be a piece of a page.
 */
interface Counts {
    signs: Set<string>;
    isAll: boolean;
    isIt: boolean;
    isWords?: boolean;
    isAPage?: boolean;
}

/** What counts in a field, by its name. Null where nothing does. */
function whatCountsIn(name: string, { isBare, isTool, isPassingOn }: Sender, goBy: Rules): Counts | null {
    const { narrow, places, searches, texts, programs, pages, secret, inNarrow, inPlaces, inSearches, inTexts, inOthers, inToolsOthers } = goBy.sent;
    // A password that is called something else beside is still one.
    if (secret.test(asRuled(name))) {
        return null;
    }
    const isIn = oneOf(name);
    if (isIn(narrow) || isIn(places)) {
        return { signs: isIn(narrow) ? inNarrow : inPlaces, isAll: false, isIt: narrow.has(asRuled(name)) };
    }
    // What a service passes on that calls the website is what its own customers wrote. And staff write in languages that machines read.
    if (isPassingOn === true || (isIn(programs) && !isBare)) {
        return null;
    }
    const isByHand = isBare && isTool;
    if (isIn(texts) || isIn(searches) || isIn(goBy.signs.freeText)) {
        const isAPage = isIn(programs) || isIn(pages) || isIn(searches);
        return isByHand && isIn(searches) ? { signs: inSearches, isAll: true, isIt: false, isAPage } : { signs: inTexts, isAll: true, isIt: false, isWords: true, isAPage };
    }
    // Pieces of a page are what many a page sends by itself. A program that somebody runs by hand has none to send. And whoever is signed in may
    // save the settings of a program, with the commands and the files in them.
    return { signs: isByHand ? inToolsOthers : isBare ? inOthers : inTexts, isAll: true, isIt: false, isAPage: isIn(pages) };
}

/** A whole question to a database, from its first word on. A trick never begins like that: it goes on where somebody else's question stops. Staff keep them in tools of their own. */
const IS_A_STATEMENT = /^\s*(?:select|insert|update|delete|with|create|alter|drop|explain|show|call|merge|truncate)\s/i;

/** Whether a field that is named like a small one holds a whole text, of somebody who is signed in. */
const isTheirText = (value: string, isIt: boolean, goBy: Rules): boolean => (isIt ? value.length > LONGEST_SHORT && isASentence(value, goBy) : value.length > LONGEST_SHORT || IS_A_TEXT.test(value));

/** Very many letters in a row, and spaces. A picture that is sent as text has them, and so has whoever wants to hide what comes after. They say nothing: what counts are the last of them. */
const A_LONG_ROW = /(?<![^\s'"`<>{}$\\%])[^\s'"`<>{}$\\%]{300,}|(?<!\s)\s{30,}/g;
const shortened = (value: string): string => (value.length <= LONGEST_SHORT ? value : value.replace(A_LONG_ROW, (row) => (/^\s/.test(row) ? (/[\r\n]/.test(row) ? "\n" : " ") : `${row.slice(0, 100)} ${row.slice(-100)}`)));

/** A long text in steps. Each begins with the quotes that are still open there: a trick goes by whether one is. */
function stepsOf(text: string): string[] {
    const steps: string[] = [];
    const open = new Map(["'", '"', "`"].map((quote) => [quote, false]));
    for (let at = 0; at === 0 || at + TWICE < text.length; at += A_STEP - TWICE) {
        steps.push([...open].map(([quote, isOpen]) => (isOpen ? quote : "")).join("") + text.slice(at, at + A_STEP));
        const passed = text.slice(at, at + A_STEP - TWICE);
        open.forEach((isOpen, quote) => open.set(quote, isOpen !== (passed.split(quote).length % 2 === 0)));
    }
    return steps;
}

/** Many values as a few texts. None is cut in two, and none begins a text: an address there would be taken for all of it. */
function inOneText(values: string[]): string[] {
    const texts: string[] = [];
    let text = "";
    for (const value of values) {
        const next = BETWEEN + value;
        if (text.length + next.length > A_STEP && text !== "") {
            texts.push(text);
            text = "";
        }
        text += next;
    }
    return text === "" ? texts : [...texts, text];
}

/**
 * An ordinary form, as people fill it in. What pages send by themselves all day, with pieces of themselves in it, comes as something else, or as JSON
 * in one of its fields. So more counts in what somebody writes into a form who is signed in to nothing, whatever they send it with.
 */
const IS_A_FORM = /^\s*(?:application\/x-www-form-urlencoded|multipart\/form-data)\b/i;

/** Whether a field holds nothing but an XML document. Somebody who writes about one begins with something else. */
const IS_XML = /^\s{0,100}<(?:\?xml|!DOCTYPE)\s/i;

/** What shows a hunt in the fields of one piece. */
function signsInFields({ fields }: Taken, from: Sender & { isForm: boolean }, goBy: Rules, add: (sign: Sign, about: string) => void) {
    const { inForms } = goBy.sent;
    const isTheirs = from.isBare && (from.isForm || from.isTool);
    /** What counts beside, in what somebody wrote who is signed in to nothing: nobody's name is a piece of a page, and whoever writes to a website about one writes more than that. */
    const countsToo = (sign: Sign, { isAPage }: Counts, value: string) => isTheirs && isAPage !== true && inForms.has(sign) && !IS_IN_JSON.test(value) && (!/<iframe\s/i.test(value) || signsInValue(value.replace(AN_EMBEDDED_PAGE, ""), goBy, from).includes(sign));
    /** What counts in the fields of a name, once for each: a list of a thousand things has the same few names a thousand times. */
    const byName = new Map<string, (Counts & { seen: Set<string> }) | null>();
    /** The values that were seen already, by what counts in them and how: a form that can be read in many ways says the same in each. */
    const seen = new Map<string, Set<string>>();
    /** Those that were read, without what only makes them long, and those that are read as one text in the end. */
    const values = new Map<Set<string>, { read: Set<string>; others: string[] }>();
    let count = 0;
    for (const { name, value: whole } of fields) {
        // Nothing shorter is a trick.
        if (whole.length < 3 || goBy.signs.plain.test(whole)) {
            continue;
        }
        let counts = byName.get(name);
        if (counts === undefined) {
            const those = whatCountsIn(name, from, goBy);
            const how = those === null ? "" : `${those.isAll} ${those.isIt} ${those.isWords === true} ${those.isAPage === true} ${[...those.signs].join()}`;
            const alikes = seen.get(how) ?? new Set<string>();
            seen.set(how, alikes);
            counts = those === null ? null : { ...those, seen: alikes };
            byName.set(name, counts);
        }
        if (counts === null || counts.seen.has(whole)) {
            continue;
        }
        counts.seen.add(whole);
        // Whoever takes it apart does so as if it had come by itself.
        if (IS_XML.test(whole) && goBy.sent.outside.test(whole)) {
            add("traversal", "what stands outside");
        }
        const value = shortened(whole);
        if (counts.isWords === true) {
            const those = counts;
            const more = isTheirs && isNothingElse(value, goBy) ? signsInValue(value, goBy, from, name, true).filter((sign) => countsToo(sign, those, value)) : [];
            const isTold = !from.isBare && !from.isTool && tellsOfIt(value);
            [...signsInWords(value, goBy).filter((sign) => sign !== "injection" || !isTold), ...more].forEach((sign) => add(sign, `${name}=${value.slice(0, 200)}`));
            continue;
        }
        if (counts.isAll ? !isAllItSays(value, goBy) || (!from.isBare && IS_A_STATEMENT.test(value)) : !from.isBare && isTheirText(value, counts.isIt, goBy)) {
            continue;
        }
        const alike = values.get(counts.signs) ?? { read: new Set(), others: [] };
        values.set(counts.signs, alike);
        if (alike.read.has(value)) {
            continue;
        }
        if (count >= READ_ONE_BY_ONE) {
            alike.others.push(value);
            continue;
        }
        count++;
        alike.read.add(value);
        for (const step of stepsOf(value)) {
            for (const sign of signsInValue(step, goBy, from, name, counts.isAll)) {
                if (counts.signs.has(sign) || countsToo(sign, counts, step)) {
                    add(sign, `${name}=${step.slice(0, 200)}`);
                }
            }
        }
    }
    for (const [signs, { others }] of values) {
        for (const text of inOneText(others).flatMap(stepsOf)) {
            signsInValue(text, goBy, from)
                .filter((sign) => signs.has(sign) || (isTheirs && inForms.has(sign)))
                .forEach((sign) => add(sign, "one of very many fields"));
        }
    }
}

/** Looks at what is sent with one request, from its first byte on. */
export interface LookAtSent {
    /** Gives what shows a hunt in the next piece. An empty list is what nearly everybody sends. */
    read(piece: Uint8Array, isLast: boolean): Found[];
    /** The first piece as text. */
    beginning(): string;
}

/** type is the Content-Type it came with, and asked the rest of the request, where a hole that everybody knows of is looked for too. */
export function createLookAtSent(type: string, from: Sender, asked: Asked | null = null, goBy: Rules = rules()): LookAtSent {
    const reading = createReading(type, goBy);
    let [beginning, isDeclared] = [undefined as string | undefined, false];
    /** The last letters of the piece before, in each of the letters it was read in. */
    const tails: string[] = [];
    return {
        beginning: () => beginning ?? "",
        read(piece, isLast) {
            const found: Found[] = [];
            // Written anew: a piece of a text holds on to all of it, and what somebody showed is remembered for longer than what they sent.
            const add = (sign: Sign, about: string) => void (found.some((other) => other.sign === sign) || found.push({ sign, about: [...about].join(""), isSent: true }));
            const taken = reading(piece, isLast);
            if (taken.reaches !== undefined) {
                add("pollution", taken.reaches);
            }
            if (taken.asks !== undefined) {
                add("injection", taken.asks);
            }
            taken.texts.forEach((said, way) => {
                const text = (tails[way] ?? "") + said;
                tails[way] = text.slice(-TAIL);
                isDeclared ||= !IS_IN_JSON.test(beginning ?? taken.texts[0]) && /<!DOCTYPE/i.test(text);
                if (isDeclared && goBy.sent.outside.test(text)) {
                    add("traversal", "what stands outside");
                }
                if (beginning === undefined && from.isBare && IS_A_PROGRAM.test(text)) {
                    add("command", "a program");
                }
                if (asked !== null && goesThroughKnownHole(asked, text, goBy)) {
                    add("exploit", "a known hole");
                }
            });
            beginning ??= taken.texts[0] ?? "";
            for (const name of taken.files) {
                if (LEADS_OUT.test(name)) {
                    add("traversal", name.slice(-200));
                }
                // Whoever is signed in may put up a theme, or a page of their own. Nobody else has a program to put on a website.
                if (from.isBare && goBy.sent.runs.test(name)) {
                    add("exploit", name.slice(-200));
                }
            }
            if (from.isPassingOn !== true) {
                taken.names.forEach((name) => signsInName(name, goBy).forEach((sign) => add(sign, `a name: ${name.slice(0, 200)}`)));
            }
            signsInFields(taken, { ...from, isForm: IS_A_FORM.test(type) }, goBy, add);
            return found;
        },
    };
}

/**
 * What somebody tries who signs in, without what an app says anew each time beside it: what time it is, or a number for this one
 * request. An app that goes on trying last year's password tries the same thing every time. Everything else counts, by whatever name: a password
 * is called something else in every language.
 */
export function triedIn(type: string, typed: string, goBy: Rules = rules()): string {
    const { everyTime, everyTimeIn } = goBy.sent;
    // An attempt, or a state, may hold the whole sign-in.
    const holdsNews = (name: string) => everyTimeIn.test(asRuled(name));
    // "user[ts]" is the time that stands in the user, as it would in JSON, and "login_attempt[password]" is no attempt.
    const isNews = (name: string) => {
        const around = name.slice(0, 200).split(/[[\].]+/).filter((part) => part !== "");
        return everyTime.test(asRuled(around.pop() ?? name)) || around.some(holdsNews);
    };
    const border = /^multipart\/form-data\b.*\bboundary="?([^";]{1,200})/i.exec(type)?.[1];
    if (border !== undefined) {
        // What stands between the parts is drawn by lot.
        return typed.split(`--${border}`).filter((part) => !isNews(/\bname="([^"]*)"/i.exec(part)?.[1] ?? "x")).join("\n");
    }
    let said: string;
    try {
        said = JSON.stringify(JSON.parse(typed), (name, value: unknown) => ((typeof value === "object" && value !== null ? holdsNews(name) : isNews(name)) ? undefined : value));
    } catch {
        said = fieldsIn(typed).filter(([name]) => !isNews(name)).map((field) => field.join("=")).join("\n");
    }
    // Where nothing else is said it may be that by which somebody signs in.
    return said === "" || said === "{}" ? typed : said;
}

/** The same for something that is there as text. isCut is whether there was more of it. */
export const signsInSent = (type: string, sent: string, isCut: boolean, from: Sender, goBy: Rules = rules()): Found[] => createLookAtSent(type, from, null, goBy).read(new TextEncoder().encode(sent), !isCut);

/** What of the things ordinary visitors send a set of rules takes for a hunt, or null when it takes none of them for one (rules.ts). */
export const huntInOrdinarySent = (goBy: Rules): string | null => toTheEnd(huntInOrdinarySentSteps(goBy));
export function* huntInOrdinarySentSteps(goBy: Rules): Steps {
    const isHunt = ([type, text]: [string, string], isTool: boolean) =>
        [true, false].some((isBare) => signsInSent(type, text, false, { isBare, isTool }, goBy).length > 0) || ORDINARY.addresses.some((target) => goesThroughKnownHole({ method: "POST", target, headers: new Headers({ "content-type": type, "next-action": "40a1" }) }, text, goBy));
    for (const [all, by] of [[ORDINARY.sent, [true, false]], [ORDINARY.sentByPages, [false]]] as const) {
        for (const one of all) {
            if (by.some((isTool) => isHunt(one, isTool))) {
                return one[1].slice(0, 60);
            }
            yield;
        }
    }
    return null;
}
