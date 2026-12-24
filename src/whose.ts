// Whose a telephone, a street or a mail address in an answer is. A customer's is for nobody who is not signed in, and a shop's is
// there for everybody. One answer may hold both: a concert has a hall, a flat has an agency, and a shop has people who work
// there. So each of them is looked at for itself. It is a shop's where what it stands in is called one, or where the address says
// so. In a shop's own part of a website, where its customers are kept as well, it takes one thing more: a shop says where it is.
// Everything else is somebody's.
//
// The text is gone over once, from one bracket or quotation mark to the next. It may end in the middle: a long answer is read
// only so far.

import { type Rules, rules } from "./rules.js";

/** A thing or a list in JSON: what it stands in, and what it is called there. */
interface Part {
    within: number;
    name: string;
    isList: boolean;
    /** It has a name as only a person has one. */
    isPerson: boolean;
    /** It says where it is. */
    isSomewhere: boolean;
}

/** Whether something is a place: all of an answer, the thing itself but not the lists in it, only what says where it is, or nothing. */
type Place = "all" | "itself" | "maybe" | "no";

/** So many things and lists are looked at. One that has more is alike from its beginning to its end. */
const MOST_PARTS = 50_000;
/** What follows a name where there is something under it: no emptiness, and no plain yes or no. In a list of those who get the news an "address" is a mail address. */
const SAYS_SOMETHING = /^\s{0,10}:\s{0,10}(?:"(?![^"]{0,200}@)[^"]|-?\d|[[{]\s{0,200}["{[\d-])/;
/** So much of what follows a name is looked at. */
const HEAD = 230;
/** Where a shop is, or where somebody lives. */
const EITHERS = "location";

/** Where a text in JSON that begins at a place ends: at the next quotation mark that has no backslash of its own before it. */
function endOfText(text: string, from: number): number {
    for (let end = text.indexOf('"', from); end >= 0; end = text.indexOf('"', end + 1)) {
        let slashes = 0;
        while (end - 1 - slashes >= from && text[end - 1 - slashes] === "\\") {
            slashes++;
        }
        if (slashes % 2 === 0) {
            return end;
        }
    }
    return text.length;
}

/** The things and lists in JSON, each after the one it stands in, and where the text goes from one of them to another. */
function partsOf(text: string, { at: where, person }: Rules["leaks"]["whose"]): { parts: Part[]; turns: [at: number, part: number][] } {
    const part = (within: number, name: string, isList: boolean): Part => ({ within, name, isList, isPerson: false, isSomewhere: false });
    const parts = [part(0, "", false)];
    const turns: [number, number][] = [[0, 0]];
    const known = new Map<string, Pick<Part, "isPerson" | "isSomewhere">>();
    /** What it says of a thing to have something of such a name. */
    const saidBy = (name: string) => {
        const said = known.get(name) ?? { isPerson: person.test(name), isSomewhere: where.test(name) };
        known.set(name, said);
        return said;
    };
    const next = /["{}[\]]/g;
    let [inside, name] = [0, ""];
    for (let found = next.exec(text); found !== null && parts.length < MOST_PARTS; found = next.exec(text)) {
        const at = found.index;
        if (found[0] === '"') {
            const end = endOfText(text, at + 1);
            const after = text.slice(end + 1, end + 1 + HEAD);
            name = /^\s{0,10}:/.test(after) ? text.slice(at + 1, end) : "";
            const { isPerson, isSomewhere } = saidBy(name);
            if ((isPerson || isSomewhere) && SAYS_SOMETHING.test(after)) {
                parts[inside].isPerson ||= isPerson;
                parts[inside].isSomewhere ||= isSomewhere;
            }
            next.lastIndex = end + 1;
        } else if (found[0] === "{" || found[0] === "[") {
            parts.push(part(inside, name, found[0] === "["));
            inside = parts.length - 1;
            turns.push([at, inside]);
            name = "";
        } else if (inside !== 0) {
            inside = parts[inside].within;
            turns.push([at + 1, inside]);
            name = "";
        }
    }
    return { parts, turns };
}

/**
 * Whether an address is about shops: "/api/stores/12". One that has a word for them somewhere else is in a shop's own part of a
 * website: "/api/shop/export". And where it has a word for people as well, they may be the ones who are somewhere.
 */
function placeAt(pathname: string, { addresses, leaks: { places, peoples, whose } }: Rules): Place {
    const parts = pathname.replace(whose.follows, "").split("/");
    while (parts.length > 1 && addresses.record.test(parts[parts.length - 1])) {
        parts.pop();
    }
    const isAboutThem = places.test(`/${parts[parts.length - 1]}`);
    if (peoples.test(pathname)) {
        return isAboutThem ? "maybe" : "no";
    }
    return isAboutThem ? "all" : places.test(pathname) ? "maybe" : "no";
}

/** What an answer says without how to reach the shops, halls and offices in it: that is there for everybody. */
export function withoutPlaces(text: string, pathname: string, goBy: Rules = rules()): string {
    const { places, whose } = goBy.leaks;
    const whole = placeAt(pathname, goBy);
    if (whole === "all") {
        return "";
    }
    const { parts, turns } = partsOf(text, whose);
    const is: Place[] = [whole];
    for (const { within, name, isList, isPerson, isSomewhere } of parts.slice(1)) {
        const around = is[within];
        if (places.test(`/${name}`) && !(name.toLowerCase() === EITHERS && parts[within].isPerson)) {
            is.push("itself");
        } else if (isList) {
            // Who works in a shop is no shop, and neither is who waits there.
            is.push(around === "no" ? "no" : "maybe");
        } else if (around === "maybe") {
            is.push(isPerson ? "no" : isSomewhere ? "itself" : "maybe");
        } else {
            is.push(around);
        }
    }
    return turns.map(([at, part], turn) => (is[part] === "itself" ? "" : text.slice(at, turns[turn + 1]?.[0]))).join(" ");
}
