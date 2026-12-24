// What a website can read in what it was sent.
//
// One and the same form can be written in very many ways, and every website reads it with something of its own: a body
// parser, an upload library, the platform itself. Whoever wants to hide something writes it in a way that the website reads and a
// guard does not. So nobody is taken at their word here. What was sent is read by what it says it is and by what it looks
// like, in each way that one of them might read it, and all that comes out of that is looked at (sent.ts).
//
// It is read piece by piece, as it comes. Nothing is hidden by what stands before it, however much that is, and nothing by
// coming late. Of what is not finished yet only as much is kept as it takes to go on.
//
// The same is in php/cantic-decoy/lib/Reading.php.

import { asRuled, asWritten, isOneOf, withoutBetween } from "./hunt.js";
import type { Rules } from "./rules.js";
import { fieldsIn } from "./small.js";

/** One text in what was sent, and the name it goes by. */
export interface Field {
    name: string;
    value: string;
}

/** What one piece had in it: texts, the names of files, and what is wrong with it whatever its fields say. */
export interface Taken {
    fields: Field[];
    files: string[];
    /** The names of all that was sent, also of what is no text. */
    names: Set<string>;
    /** A name that reaches into the program itself. */
    reaches?: string;
    /** A question to the database where a sign-in has a word. */
    asks?: string;
    /** The piece as text, in all the letters it may be written in. */
    texts: string[];
    /** Whether it is JSON from its first letter to its last. */
    isJson?: boolean;
    /** How many texts in it began and ended like JSON, and were none. */
    onlyLikeJson?: number;
    /** What each value of a form says that has no name of its own there. One part may be read in many ways and under many names, and is taken apart once. */
    unnamed: Map<string, string[]>;
    /** The same for what the head of a part says. */
    heads: Map<string, { names: string[]; files: string[] }>;
}

/** Reads one kind of writing, piece by piece. What is not finished waits for the next one. */
interface Reading {
    read(text: string, isLast: boolean, taken: Taken): void;
    /** What has to come before anything else is worth reading: it is in the middle of a file. */
    waitsFor?(): string | null;
}

/** A text that is not finished waits for its end as long as it is no longer than this. A longer one is looked at as far as it goes. */
const WAITS = 32 * 1024;
/** So much of that is looked at once more with what comes after it: a trick may stand in both. */
const TWICE = 2000;
const MOST_NAMES = 1000;

/** How a database is asked something in the place of a word. Counters say "$set" and "$os" of their visitors, and mean nothing of the kind. */
const ASKS = /^\$(?:eq|ne|gte?|lte?|n?in|regex|exists|where|not|or|and|nor|expr|n?(?:i?like)|notlike|between|size|all|elemmatch|func(?:tion)?)$/i;
/** A name a form gives a field. What is no text at all, a recording that was pressed say, has none. */
const IS_A_NAME = /^[\w.-]{1,60}$/;
/** What was pressed, as pages press the recordings they send. A form writes none of these letters as they are. */
const IS_NO_TEXT = /[\0-\x08\x0e-\x1f\x7f\ufffd]/;
/** What nobody takes for JSON: these letters may not stand in it, neither in a text nor beside one. */
const IS_NO_JSON = /[\0-\x08\x0b\x0c\x0e-\x1f]/;

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object";
const isNumber = (name: string) => /^\d+$/.test(name);

/** Whether a sign-in asks the database something in the place of a word, however far its fields stand apart. */
function createSignIn(goBy: Rules) {
    let [isOne, asks] = [false, undefined as string | undefined];
    /** The names that were looked at already: a list of a thousand things has the same few a thousand times. */
    const seen = new Set<string>();
    return {
        named(name: string) {
            if (isOne || seen.has(name)) {
                return;
            }
            if (seen.size < MOST_NAMES) {
                seen.add(name);
            }
            isOne = IS_A_NAME.test(name) && goBy.sent.signIn.test(asRuled(name));
        },
        asked(name: string, words: string[]) {
            // A price "up to 60" beside a pass for one day is what somebody looks for. Who it is, or by which password, is nobody's to look for.
            asks ??= IS_A_NAME.test(name) && words.some((word) => ASKS.test(word)) && goBy.sent.signInBy.test(asRuled(name)) ? name : undefined;
        },
        /** What was found so far. */
        noted(taken: Taken) {
            taken.asks ??= isOne ? asks : undefined;
        },
    };
}

/** The parts of a name the way forms write them: "user[email]" and "user.email" are an email that belongs to a user. What Next.js puts in front of a form's names is left out. */
const partsOf = (name: string): string[] =>
    name
        .replace(/\0[^]*$/, "")
        .replace(/^_?\d{1,6}_/, "")
        .split(/[[\].]+/)
        .filter((part) => part !== "");

/** Notes the name of something. A few thousand are enough: nobody has more. */
function noteName(name: string, taken: Taken) {
    if (taken.names.size < 4 * MOST_NAMES) {
        taken.names.add(name.slice(0, 2000));
    }
}

// ---- JSON.

/** Takes what JSON says apart. It never goes down into itself: however deep somebody makes it, it is read. Gives what has no name in it but the one it is called by. */
function fromJson(said: unknown, goBy: Rules, taken: Taken, called = ""): string[] {
    const unnamed: string[] = [];
    const open: { name: string; value: unknown; depth: number; isNamed: boolean }[] = [{ name: called, value: said, depth: 0, isNamed: false }];
    for (let one = open.pop(); one !== undefined; one = open.pop()) {
        const { name, value, isNamed } = one;
        if (typeof value === "string") {
            // Some websites send JSON in JSON, and take it apart as well.
            const inside = one.depth < 2 && value.length > 4 ? parsed(value, taken) : undefined;
            if (inside === undefined) {
                taken.fields.push({ name, value });
                if (!isNamed) {
                    unnamed.push(value);
                }
            } else {
                open.push({ name, value: inside, depth: one.depth + 1, isNamed });
            }
        } else if (Array.isArray(value)) {
            value.forEach((each) => open.push({ name, value: each, depth: one.depth, isNamed }));
        } else if (isObject(value)) {
            const keys = Object.keys(value);
            // All of its name was looked at when it was a field itself. Here only its end can be part of a longer one.
            const around = name.length > 100 ? `x${name.slice(-100)}` : name;
            const signIn = createSignIn(goBy);
            // Many a form says a field's name beside what stands in it: { "name": "message", "value": "Hello" }.
            const says = typeof value.value === "string" ? [value.name, value.field, value.key, value.label].find((one) => typeof one === "string") : undefined;
            for (const key of keys) {
                const inner = value[key];
                noteName(key, taken);
                if (goBy.signs.pollution.test(`${around}.${key}`)) {
                    taken.reaches ??= key;
                }
                signIn.named(key);
                signIn.asked(key, isObject(inner) ? Object.keys(inner) : []);
                // What stands under a number is one of many, and goes by the name of all of them.
                open.push({ name: isNumber(key) ? name : key === "value" && typeof says === "string" ? says : key, value: inner, depth: one.depth, isNamed: isNamed || !isNumber(key) });
            }
            signIn.noted(taken);
        }
    }
    return unnamed;
}

/** So many texts of one piece are tried that begin and end like JSON, and are none. The others are looked at as the texts that they are. */
const MOST_LIKE_JSON = 200;
/** What stands in a text that is JSON itself, as forms and older pages send it. */
function parsed(text: string, taken: Taken): unknown {
    const plain = text.trim();
    if (!/^[[{][^]*[\]}]$/.test(plain) || (taken.onlyLikeJson ?? 0) >= MOST_LIKE_JSON) {
        return undefined;
    }
    try {
        return JSON.parse(plain);
    } catch {
        taken.onlyLikeJson = (taken.onlyLikeJson ?? 0) + 1;
        return undefined;
    }
}

/** One text in JSON, from the quote it begins with, and the colon after it that makes it a name. */
const A_TEXT = /"([^"\\]*(?:\\[^][^"\\]*)*)"\s{0,20}(:?)/y;
/** A name and a text the way people write them who leave quotes out, or take others. Some websites read that too. */
const LOOSELY = /(?:'([\w$.-]{1,60})'|(?<![\w$.-])([\w$.-]{1,60}))\s{0,20}:\s{0,20}(?:"([^"\\]*(?:\\[^][^"\\]*)*)"|'([^'\\]*(?:\\[^][^'\\]*)*)')/g;

/** What never stands between two texts in JSON as everybody writes it. */
const IS_LOOSE = /['$_/*`;=()<>]|[a-z]{6}/i;

/** Whether every sign in front of a letter is one that JSON knows. It is asked first: an error that is thrown and caught for every little text keeps a server busy. */
const IS_A_JSON_TEXT = /^[^"\\]*(?:\\(?:["\\/bfnrt]|u[0-9a-f]{4})[^"\\]*)*$/i;
/** A text in JSON without the ways to write a letter by its number. */
function unwritten(said: string): string {
    if (!said.includes("\\")) {
        return said;
    }
    const asSaid = said.replace(/[\0-\x1f]/g, " ").replace(/\\'/g, "'");
    if (!IS_A_JSON_TEXT.test(asSaid)) {
        return said;
    }
    try {
        return JSON.parse(`"${asSaid}"`) as string;
    } catch {
        return said;
    }
}

/** Where a text can be cut near a place, so that no sign in front of a letter is parted from it. */
function between(text: string, at: number): number {
    let signs = 0;
    while (text[at - 1 - signs] === "\\") {
        signs++;
    }
    return at + (signs % 2);
}

function asJson(goBy: Rules): Reading {
    let [rest, name, label, isFirst, isNone, isLoose] = ["", "", "", true, false, false];
    const signIn = createSignIn(goBy);
    return {
        read(text, isLast, taken) {
            // A recording that was pressed may begin like it.
            isNone ||= IS_NO_JSON.test(text);
            if (isNone) {
                return;
            }
            const whole = isFirst && isLast ? parsed(text, taken) : undefined;
            isFirst = false;
            if (whole !== undefined) {
                taken.isJson = true;
                fromJson(whole, goBy, taken);
                return;
            }
            // It goes on, or it is not written as it should be. So it is read text by text, whatever stands around them.
            rest += text;
            let [ends, at] = [0, rest.indexOf('"')];
            while (at >= 0) {
                isLoose ||= at > ends + 1 && IS_LOOSE.test(rest.slice(ends, at));
                A_TEXT.lastIndex = at;
                const found = A_TEXT.exec(rest);
                // The last one may have a colon after it that has not come yet.
                if (found === null || (!isLast && A_TEXT.lastIndex === rest.length)) {
                    break;
                }
                const said = unwritten(found[1]);
                if (found[2] === ":") {
                    noteName(said, taken);
                    if (goBy.signs.pollution.test(`${name}.${said}`)) {
                        taken.reaches ??= said;
                    }
                    signIn.named(said);
                    signIn.asked(name, [said]);
                    name = said;
                } else {
                    taken.fields.push({ name: name === "value" && label !== "" ? label : name, value: said });
                    label = /^(?:name|field|key|label)$/.test(name) ? said : name === "value" ? "" : label;
                }
                ends = A_TEXT.lastIndex;
                at = rest.indexOf('"', ends);
            }
            signIn.noted(taken);
            isLoose ||= at < 0 && IS_LOOSE.test(rest.slice(ends));
            for (const [, quoted, bare, double, single] of isLoose ? rest.matchAll(LOOSELY) : []) {
                taken.fields.push({ name: quoted ?? bare, value: unwritten(double ?? single) });
            }
            // Where quotes of two kinds stand beside each other, what is not finished may have begun earlier than it looks.
            rest = at < 0 ? (isLoose ? rest.slice(-TWICE) : "") : rest.slice(at);
            if (rest !== "" && (isLast || rest.length > WAITS)) {
                taken.fields.push({ name, value: unwritten(rest.slice(1)) });
                rest = `"${rest.slice(between(rest, Math.max(1, rest.length - TWICE)))}`;
            }
        },
    };
}

// ---- A form in one line, as an address has it.

/** Puts one field of a form with the others. parts are those of its name. One that holds JSON says what stands in that. */
function fromForm(called: string, parts: string[], value: string, goBy: Rules, taken: Taken) {
    noteName(called, taken);
    if (goBy.signs.pollution.test(called)) {
        taken.reaches ??= called;
    }
    const name = parts.filter((part) => !isNumber(part)).at(-1) ?? "";
    // Under this name what stands first in it may reach into the program.
    const before = goBy.signs.pollution.test(`${name}.prototype`) ? undefined : taken.unnamed.get(value);
    if (before !== undefined) {
        before.forEach((each) => taken.fields.push({ name, value: each }));
        return;
    }
    const inside = parsed(value, taken);
    if (inside !== undefined) {
        taken.unnamed.set(value, fromJson(inside, goBy, taken, name));
    } else {
        taken.fields.push({ name, value });
        taken.unnamed.set(value, [value]);
    }
}

/** A name that a website may have given a field, in any language. */
const IS_PROPER = /^[\p{L}\p{N}_.[\]$ -]{1,100}$/u;

/** What is noted of the fields of a form, whichever way it is written. */
function createFields(goBy: Rules) {
    const signIn = createSignIn(goBy);
    return (called: string, value: string, taken: Taken) => {
        const parts = partsOf(called);
        const [first = "", ...others] = parts;
        signIn.named(first);
        signIn.asked(first, others);
        signIn.noted(taken);
        fromForm(called, parts, value, goBy, taken);
    };
}

/** isSaid is whether it says that it is a form. Where it does not it may be what somebody wrote, and only what reads like a field is one: a short text under a proper name. */
function asForm(goBy: Rules, isSaid: boolean): Reading {
    let rest = "";
    const field = createFields(goBy);
    const take = (text: string, taken: Taken) => {
        const all = asWritten(text);
        // A recording that was pressed has all letters there are, as they are, and now and then an equals sign after two that could be a name.
        const isNoise = (raw: string, called: string) => {
            const name = partsOf(called).at(-1) ?? "";
            return IS_NO_TEXT.test(raw) && (IS_NO_TEXT.test(called) || (name.length < 4 && !isOneOf(goBy.sent.narrow, name) && !isOneOf(goBy.sent.places, name)));
        };
        const pairs = IS_NO_TEXT.test(all) ? all.split("&").flatMap((raw) => fieldsIn(raw).filter(([called]) => !isNoise(raw, called))) : fieldsIn(all);
        for (const [called, value] of pairs) {
            if (called !== "" && (isSaid || (IS_PROPER.test(called) && value.length <= 1000 && !/[\r\n]/.test(value)))) {
                field(called, value, taken);
            }
        }
    };
    return {
        read(text, isLast, taken) {
            rest += text;
            const ends = isLast ? rest.length : rest.lastIndexOf("&") + 1;
            take(rest.slice(0, ends), taken);
            rest = rest.slice(ends);
            if (rest.length > WAITS) {
                // One that goes on and on. Its name stays with what is still to come of it.
                take(rest, taken);
                rest = rest.slice(0, rest.indexOf("=") + 1).slice(-200) + rest.slice(-TWICE);
            }
        },
    };
}

/**
 * What looks like something else, and does not say what it is, may still be a form to a website that does not care for either. That is
 * looked at where it is all there, and no JSON: there an address among the texts would look like fields.
 */
function asFormToo(goBy: Rules): Reading {
    const form = asForm(goBy, false);
    let isFirst = true;
    return {
        read(text, isLast, taken) {
            if (isFirst && isLast && taken.isJson !== true) {
                form.read(text, isLast, taken);
            }
            isFirst = false;
        },
    };
}

// ---- A form in parts, as files are sent.

/** What stands between the parts, in every way that somebody could read it out of the type. Where it is said more than once some go by the first and some by the last. */
function betweenParts(type: string): string[] {
    const all: string[] = [];
    const said = [...type.matchAll(/boundary[^=;,"]{0,20}=\s{0,20}(?:"([^"\\]*(?:\\.[^"\\]*)*)"?|([^;]*))/gi)];
    for (const [, quoted, plain = ""] of new Set([said[0], said.at(-1), said[1], said.at(-2)].filter((one) => one !== undefined))) {
        all.push(...(quoted === undefined ? [plain.trim(), plain.split(",")[0].trim(), plain.trim().split(/\s/)[0]] : [quoted, quoted.replace(/\\(.)/g, "$1")]));
    }
    return [...new Set(all)].filter((one) => one !== "");
}
/** The same where the type does not say it: the line in front of the first head. */
const ITS_OWN = /(?:^|\n)--([^\r\n]{1,500}?)[ \t]{0,20}\r?\n[^\r\n]{0,200}?content-/i;
/** So much may stand around a row: a new line in front of it, and blanks and a new line behind it. */
const ROOM = 50;
/** So many ways to read what stands between are followed. */
const MOST_WAYS = 4;

/** A search in a text is quick as long as what it looks for is no longer than this. */
const QUICKLY_FOUND = 250;

/**
 * Where a row stands in a text, from a place on, or -1. A long one is looked for letter by letter, and no letter is read twice: a search compares
 * all of it anew at every place that begins alike.
 */
function rowsIn(row: string): (text: string, from?: number) => number {
    if (row.length <= QUICKLY_FOUND) {
        return (text, from = 0) => text.indexOf(row, from);
    }
    /** For each letter of the row: how much of its beginning it ends. */
    const back = new Int32Array(row.length);
    for (let at = 1, known = 0; at < row.length; at++) {
        while (known > 0 && row[at] !== row[known]) {
            known = back[known - 1];
        }
        back[at] = known += row[at] === row[known] ? 1 : 0;
    }
    return (text, from = 0) => {
        for (let at = from, known = 0; at < text.length; at++) {
            while (known > 0 && text[at] !== row[known]) {
                known = back[known - 1];
            }
            known += text[at] === row[known] ? 1 : 0;
            if (known === row.length) {
                return at - row.length + 1;
            }
        }
        return -1;
    };
}

/** What a head says that a part is called, and which file it is: with quotes, with others, without, and in letters written by number. */
const IN_HEAD = /(?<!\w)((?:file)?name)[ \t]{0,20}(?:\*\d{0,3}\*?)?[ \t]{0,20}=\s{0,20}(?:"([^"\\]*(?:\\[^][^"\\]*)*)"?|'([^'\r\n]*)'|([^;\r\n]*))/gi;

function saidInHead(head: string, word: "name" | "filename"): string[] {
    const all = new Set<string>();
    for (const [, what, double, single, plain] of head.matchAll(IN_HEAD)) {
        if (what.toLowerCase() === word) {
            const said = double ?? single ?? plain.trim();
            const simply = said.replace(/\\(.)/g, "$1");
            // utf-8'en'na%6de
            [said, simply, asWritten(simply.replace(/^[\w-]{0,40}'[\w-]{0,20}'/, "")).replace(/%([2-7][0-9a-f])/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))].forEach((one) => all.add(one));
        }
    }
    return [...all].slice(0, 8);
}

const A_WORD_OF_IT = /[ \t]{0,5};[ \t]{0,5}((?:file)?name\*?)=(?:"[^"\\\r\n]*(?:\\.[^"\\\r\n]*)*"|[^\s;"]*)/iy;

/** A file that does not say of what kind it is some take for a field. As one it would be a short text on one line. */
const MOST_OF_A_FIELD = 1000;

/**
 * Whether a part is a file, for whoever reads it. Its head says so in the way that browsers and apps write it. In any other
 * way some would take it for a file and some for a field, and then it is looked at as both. value is as much of it as is there.
 */
function isAFile(head: string, value: string): boolean {
    const lines = head.split(/\r?\n(?![ \t])/);
    const says = lines.filter((line) => /^content-disposition[ \t]*:/i.test(line));
    const begins = /^content-disposition:[ \t]{0,5}form-data/i.exec(says[0] ?? "");
    const isOfAKind = lines.some((line) => /^content-type:/i.test(line)) || value.length > MOST_OF_A_FIELD || /[\r\n]/.test(value.trim());
    if (says.length !== 1 || begins === null || !isOfAKind) {
        return false;
    }
    const words: string[] = [];
    A_WORD_OF_IT.lastIndex = begins[0].length;
    for (let [ends, word] = [begins[0].length, A_WORD_OF_IT.exec(says[0])]; ; word = A_WORD_OF_IT.exec(says[0])) {
        if (word === null) {
            return /^[ \t]{0,5};?[ \t]{0,5}$/.test(says[0].slice(ends)) && /^filename,(?:filename\*,)?name$/.test(words.sort().join());
        }
        words.push(word[1].toLowerCase());
        ends = A_WORD_OF_IT.lastIndex;
    }
}

/** What a part says, in every way that somebody could read it: some websites open what its head says is written in other letters. */
function valuesIn(head: string, value: string): string[] {
    const all = [value];
    if (value.includes("\0")) {
        all.push(value.replace(/\0/g, ""));
    }
    if (/content-transfer-encoding[ \t]*:\s*base64/i.test(head)) {
        try {
            const said = value.replace(/[^A-Za-z0-9+/]+/g, "").slice(0, WAITS);
            all.push(atob(said.length % 4 === 1 ? said.slice(0, -1) : said));
        } catch {
            // Not written so after all.
        }
    } else if (/content-transfer-encoding[ \t]*:\s*quoted-printable/i.test(head)) {
        all.push(value.replace(/=\r?\n/g, "").replace(/=([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))));
    }
    return all;
}

/** Where a head may end, and what it is about begins. Some go by the one empty line, and some by another. */
function headsIn(part: string): { head: string; value: string }[] {
    const loose = /\r?\n\r?\n/.exec(part);
    const strict = part.indexOf("\r\n\r\n");
    const all = loose === null ? [] : [{ head: part.slice(0, loose.index), value: part.slice(loose.index + loose[0].length) }];
    return strict < 0 || strict === loose?.index ? all : [...all, { head: part.slice(0, strict), value: part.slice(strict + 4) }];
}

/** Reads the parts that one row of letters stands between. */
function partsBy(row: string, goBy: Rules): Required<Reading> {
    const mark = `--${row}`;
    const placeIn = rowsIn(mark);
    const field = createFields(goBy);
    let [rest, isInFile] = ["", false];

    /** One part as far as it is there. */
    const take = (part: string, taken: Taken) => {
        for (const { head, value } of headsIn(part)) {
            const { names, files } = taken.heads.get(head) ?? { names: saidInHead(head, "name"), files: saidInHead(head, "filename") };
            taken.heads.set(head, { names, files });
            taken.files.push(...files);
            if (!isAFile(head, value)) {
                for (const said of valuesIn(head, value.replace(/\r?\n$/, ""))) {
                    names.forEach((name) => field(name, said, taken));
                }
            }
        }
    };
    /** Whether what was read may end in the middle of a row: the next piece has the rest of it then, and cannot be passed over. */
    const mayHaveBegun = () => {
        if (mark.length > QUICKLY_FOUND) {
            // No browser makes one like that. It is read to its end, whatever is in it.
            return true;
        }
        const tail = rest.slice(-mark.length - ROOM);
        for (let at = tail.indexOf("-"); at >= 0; at = tail.indexOf("-", at + 1)) {
            const some = tail.slice(at);
            if (some.length <= mark.length ? mark.startsWith(some) : some.startsWith(mark) && /^[ \t]{0,40}\r?$/.test(some.slice(mark.length))) {
                return true;
            }
        }
        return false;
    };
    return {
        waitsFor: () => (isInFile && !mayHaveBegun() ? mark : null),
        read(text, isLast, taken) {
            rest += text;
            /** Where parts begin: at, with the row itself, and from after it. Some want a whole new line in front of the row, and some do not. */
            const cuts: { at: number; from: number; isStrict: boolean }[] = [];
            for (let at = placeIn(rest); at >= 0; at = placeIn(rest, at + mark.length)) {
                const after = /^[ \t]{0,40}(?:\r?\n|--)/.exec(rest.slice(at + mark.length, at + mark.length + 44));
                // In the middle of a line it is part of what somebody wrote, for everybody.
                if (after !== null) {
                    cuts.push({ at, from: at + mark.length + after[0].length, isStrict: cuts.length === 0 || rest.slice(at - 2, at) === "\r\n" });
                }
            }
            const strict = cuts.filter((cut) => cut.isStrict);
            for (const some of strict.length === cuts.length ? [strict] : [strict, cuts]) {
                some.slice(0, -1).forEach(({ from }, nth) => take(rest.slice(from, some[nth + 1].at), taken));
            }
            const last = strict.at(-1);
            if (last === undefined) {
                // Nothing began yet. What stands in front of the first part is read by nobody.
                rest = rest.slice(-mark.length - ROOM);
                return;
            }
            rest = rest.slice(last.at);
            const begins = last.from - last.at;
            const [{ head, value } = { head: "", value: null }] = headsIn(rest.slice(begins)).slice(-1);
            isInFile = value !== null && isAFile(head, value);
            if (isLast || (!isInFile && rest.length > WAITS)) {
                take(rest.slice(begins), taken);
            } else if (isInFile) {
                taken.files.push(...saidInHead(head, "filename"));
            }
            if (value !== null && (isInFile || rest.length > WAITS)) {
                rest = `${mark}\r\n${head}\r\n\r\n${value.slice(isInFile ? -mark.length - ROOM : -TWICE)}`;
            } else if (value === null && rest.length > 2 * WAITS) {
                // Nobody reads a head of that length.
                rest = rest.slice(-WAITS);
            }
        },
    };
}

function asParts(type: string, goBy: Rules): Required<Reading> {
    let ways: Required<Reading>[] = [];
    const searches = betweenParts(type).map((row) => ({ row, placeIn: rowsIn(`--${row}`) }));
    let before = "";
    return {
        waitsFor: () => (ways.length === 1 ? ways[0].waitsFor() : null),
        read(text, isLast, taken) {
            if (ways.length > 0) {
                ways.forEach((way) => way.read(text, isLast, taken));
                return;
            }
            before += text;
            const named = searches.filter(({ placeIn }) => placeIn(before) >= 0).map(({ row }) => row);
            const rows = named.length > 0 ? named : [ITS_OWN.exec(before)?.[1] ?? ""].filter((row) => row !== "");
            ways = rows.slice(0, MOST_WAYS).map((row) => partsBy(row, goBy));
            ways.forEach((way) => way.read(before, isLast, taken));
            before = ways.length > 0 ? "" : before.slice(-WAITS);
        },
    };
}

// ---- XML.

const AN_ELEMENT = /<([\w:.-]{1,60})(?:\s[^<>]*)?>([^<>]+)<\//g;
const AN_ATTRIBUTE = /\s([\w:.-]{1,60})\s{0,5}=\s{0,5}(?:"([^"<]*)"|'([^'<]*)')/g;
/** A word that stands for a text of its own. */
const A_SHORT_FORM = /<!ENTITY\s{1,20}(?:%\s{1,20})?[\w:.-]{1,60}\s{1,20}(?:"([^"]*)"|'([^']*)')/gi;
const IN_XML: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&amp;": "&" };
const fromXml = (text: string) => text.replace(/&(?:lt|gt|quot|apos|amp);|&#(x[0-9a-f]{1,6}|\d{1,7});/gi, (one, number: string | undefined) => (number === undefined ? (IN_XML[one.toLowerCase()] ?? one) : String.fromCodePoint(Math.min(0x10ffff, Number(number.replace(/^x/i, "0x"))))));
const intoXml = (text: string) => text.replace(/[<>&]/g, (one) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[one] ?? one);

function asXml(): Reading {
    let rest = "";
    const take = (text: string, taken: Taken) => {
        const plain = withoutBetween(withoutBetween(text, "<!--", "-->", () => ""), "<![CDATA[", "]]>", intoXml);
        const push = (name: string, value: string) => void taken.fields.push({ name: name.replace(/^.*:/, ""), value: fromXml(value) });
        for (const [, name, value] of plain.matchAll(AN_ELEMENT)) {
            push(name, value);
        }
        for (const [, name, double, single] of plain.matchAll(AN_ATTRIBUTE)) {
            push(name, double ?? single);
        }
        for (const [, double, single] of plain.matchAll(A_SHORT_FORM)) {
            push("", double ?? single);
        }
    };
    return {
        read(text, isLast, taken) {
            rest += text;
            let last = isLast ? rest.length : rest.lastIndexOf("<");
            while (last > 0 && !isLast && !/\w/.test(rest[last + 1] ?? "a")) {
                last = rest.lastIndexOf("<", last - 1);
            }
            last = Math.max(0, last);
            // An element is read once its end is there: that stands behind the next sign for one.
            take(isLast ? rest : `${rest.slice(0, last)}</`, taken);
            rest = rest.slice(last);
            if (rest.length > WAITS) {
                take(`${rest}</`, taken);
                rest = rest.slice(0, rest.indexOf(">") + 1).slice(-200) + rest.slice(-TWICE);
            }
        },
    };
}

// ---- What an API is asked in a language of its own.

/** A value that stands in a question: login(email: "ana@mail.net"). */
const IN_A_QUESTION = /\b(\w{1,60})\s{0,5}:\s{0,5}(?:"""([^]*?)"""|"([^"\\]*(?:\\[^][^"\\]*)*)")/g;
const A_QUESTION = /^\s*(?:query|mutation|subscription|fragment|\{)[^]*\{/;

const asQuestion = (): Reading => ({ read: (text, _, taken) => void taken.fields.push({ name: "query", value: text }) });

/** What stands in the questions among some fields. */
function fromQuestions(taken: Taken) {
    for (const field of [...taken.fields]) {
        if (/^(?:query|mutation|operation)$/i.test(field.name) && A_QUESTION.test(field.value)) {
            for (const [, name, block, said] of field.value.matchAll(IN_A_QUESTION)) {
                taken.fields.push({ name, value: block ?? unwritten(said) });
            }
        }
    }
}

// ---- Letters.

/** Turns bytes into text, piece by piece. */
type Letters = (piece: Uint8Array, isLast: boolean) => string;

const written = (label?: string): Letters => {
    const decoder = new TextDecoder(label);
    return (piece, isLast) => decoder.decode(piece, { stream: !isLast });
};

/** Letters of two bytes or four. What people write tricks in has nothing in the others. */
const inWide = (): Letters => {
    const plain = written();
    return (piece, isLast) => plain(piece, isLast).replace(/[\0\ufffd\ufeff]/g, "");
};

/** Letters of seven bits: a plus sign, what they are, and a minus. Mail has a way of its own to write them. */
const inSeven = (sign: "+" | "&"): Letters => {
    const plain = written();
    const said = sign === "+" ? /\+([A-Za-z0-9+/]{2,})-?/g : /&([A-Za-z0-9+,]{2,})-?/g;
    let rest = "";
    return (piece, isLast) => {
        const text = rest + plain(piece, isLast);
        const open = isLast ? text.length : Math.max(text.lastIndexOf(sign), text.length - 200);
        rest = text.slice(open);
        return text.slice(0, open).replace(said, (whole, letters: string) => {
            try {
                const bytes = atob(letters.replace(/,/g, "/"));
                return Array.from({ length: bytes.length >> 1 }, (_, at) => String.fromCharCode((bytes.charCodeAt(2 * at) << 8) | bytes.charCodeAt(2 * at + 1))).join("");
            } catch {
                return whole;
            }
        });
    };
};

/**
 * All the letters something may be written in. A website goes by what its sender says they are, or does not care. So it is read as
 * everybody writes, and besides in what it says where that is something else.
 */
function lettersOf(type: string, first: Uint8Array): Letters[] {
    const named = /charset[^=;]{0,10}=\s{0,5}["']?([^"';,\s]{1,40})/i.exec(type)?.[1].toLowerCase() ?? "";
    const all = [written()];
    if (first.subarray(0, 4).includes(0) || (first[0] === 0xff && first[1] === 0xfe) || (first[0] === 0xfe && first[1] === 0xff)) {
        all.push(inWide());
    }
    if (/utf\W?7/.test(named)) {
        all.push(inSeven(named.includes("imap") ? "&" : "+"));
    } else if (!/^(?:|utf-?8|(?:us-)?ascii|iso-?8859-?1|latin-?1|windows-1252|utf\W?(?:16|32).*|ucs-?2)$/.test(named)) {
        try {
            all.push(written(named));
        } catch {
            // Nobody knows them, or not here.
        }
    }
    return all;
}

// ---- All of it.

/** The ways to read something: by what it says it is, and by what its first letter is. */
function readingsFor(type: string, text: string, goBy: Rules): Reading[] {
    const says = /x-www-form-urlencoded/i.test(type) ? "form" : /^\s*multipart\b/i.test(type) ? "parts" : /json/i.test(type) ? "json" : /\bxml\b/i.test(type) ? "xml" : /graphql/i.test(type) ? "question" : "";
    const first = /\S/.exec(text)?.[0] ?? "-";
    const looks = '{["'.includes(first) ? "json" : first === "<" ? "xml" : /^\s*--\S/.test(text) ? "parts" : "form";
    const is = (kind: string) => says === kind || looks === kind;
    return [
        ...(is("json") ? [asJson(goBy)] : []),
        ...(is("parts") ? [asParts(type, goBy)] : []),
        ...(is("xml") ? [asXml()] : []),
        ...(is("question") ? [asQuestion()] : []),
        ...(is("form") ? [asForm(goBy, says === "form")] : says === "" ? [asFormToo(goBy)] : []),
    ];
}

/**
 * Whether something is no text, by how it begins: a picture, a film, a recording that was pressed. Whoever sends one has nobody
 * wait for it. A form has all kinds of things in it, and is never taken for that.
 */
export function isNoText(type: string, first: Uint8Array): boolean {
    const begins = new TextDecoder().decode(first.subarray(0, 512), { stream: true });
    return !/x-www-form-urlencoded|multipart/i.test(type) && IS_NO_TEXT.test(begins) && !/^[\s\0\ufffd\ufeff]*[[{"<]/.test(begins);
}

/** Where some bytes stand among others, or -1. Node has a quick way to look. */
function placeOf(some: Uint8Array, all: Uint8Array): number {
    const { Buffer: quick } = globalThis as { Buffer?: { from(buffer: ArrayBufferLike, at: number, length: number): { indexOf(some: Uint8Array): number } } };
    if (quick !== undefined) {
        return quick.from(all.buffer, all.byteOffset, all.byteLength).indexOf(some);
    }
    for (let at = all.indexOf(some[0]); at >= 0 && at <= all.length - some.length; at = all.indexOf(some[0], at + 1)) {
        let same = 1;
        while (same < some.length && all[at + same] === some[same]) {
            same++;
        }
        if (same === some.length) {
            return at;
        }
    }
    return -1;
}

/** One after the other. */
function joined(one: Uint8Array, other: Uint8Array): Uint8Array {
    if (one.length === 0) {
        return other;
    }
    const both = new Uint8Array(one.length + other.length);
    both.set(one);
    both.set(other, one.length);
    return both;
}

/**
 * Reads what is sent with one request, piece by piece, from its first byte on. type is what it says it is. Gives what stands in
 * each piece, together with what of the one before was not finished.
 */
export function createReading(type: string, goBy: Rules): (piece: Uint8Array, isLast: boolean) => Taken {
    let ways: { letters: Letters; readings: Reading[] }[] | null = null;
    /** The end of what was passed over, where the next part may have begun. */
    let end = new Uint8Array(0);
    return (piece, isLast) => {
        const taken: Taken = { fields: [], files: [], texts: [], names: new Set(), unnamed: new Map(), heads: new Map() };
        // Films are large. Nothing of one is read, except where it ends.
        const waitsFor = ways?.length === 1 && ways[0].readings.length === 1 ? (ways[0].readings[0].waitsFor?.() ?? null) : null;
        if (waitsFor !== null) {
            const row = new TextEncoder().encode(waitsFor);
            const most = row.length + 2;
            // It may stand where one piece ends and the next begins.
            const border = joined(end, piece.subarray(0, most));
            const isAtBorder = placeOf(row, border) >= 0;
            const at = isAtBorder ? 0 : placeOf(row, piece);
            if (at < 0 && !isLast) {
                end = piece.length > most ? piece.slice(-most) : border.slice(-most);
                return taken;
            }
            piece = isAtBorder || at < 0 ? joined(end, piece) : piece.subarray(Math.max(0, at - 2));
        }
        end = new Uint8Array(0);
        ways ??= lettersOf(type, piece).map((letters) => ({ letters, readings: [] }));
        for (const way of ways) {
            const text = way.letters(piece, isLast);
            taken.texts.push(text);
            if (way.readings.length === 0) {
                if (!isLast && text.trim() === "") {
                    // Its first letter has not come yet.
                    continue;
                }
                way.readings = readingsFor(type, text, goBy);
            }
            way.readings.forEach((one) => one.read(text, isLast, taken));
        }
        fromQuestions(taken);
        return taken;
    };
}
