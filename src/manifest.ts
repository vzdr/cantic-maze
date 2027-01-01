// A website's package.json, as its owner wrote it. A package manager writes all of it anew when it puts something in or takes it out, with what the website
// loads in the order of the alphabet. Here one line goes in or out, and every other letter stays where it is.

import { withWord, wordIn } from "./keys.js";

/** The pieces that JSON is made of. */
const PIECES = /"(?:[^"\\]|\\.)*"|[{}[\]:,]|[^\s{}[\]:,"]+/g;

export interface Entry {
    name: string;
    /** Where its name begins, and where its value begins and ends. */
    at: number;
    from: number;
    to: number;
}

/** What stands in an object of a JSON text, in its order. open is where the object begins. */
export function entriesAt(source: string, open: number): Entry[] {
    const entries: Entry[] = [];
    let depth = 0;
    let name: { is: string; at: number } | undefined;
    let from = open;
    for (const { 0: piece, index } of source.slice(open).matchAll(PIECES)) {
        const [at, isOpen, isClosed] = [open + index, "{[".includes(piece), "}]".includes(piece)];
        depth -= isClosed ? 1 : 0;
        if (depth === 0 && isClosed) {
            break;
        }
        if (depth === 1 && !",:".includes(piece)) {
            if (name === undefined) {
                name = { is: JSON.parse(piece) as string, at };
                continue;
            }
            from = isClosed ? from : at;
            if (!isOpen) {
                entries.push({ name: name.is, at: name.at, from, to: at + piece.length });
                name = undefined;
            }
        }
        depth += isOpen ? 1 : 0;
    }
    return entries;
}

/** The same for a list: where each of the things in it begins and ends. */
export function itemsAt(source: string, open: number): { from: number; to: number }[] {
    const items: { from: number; to: number }[] = [];
    let depth = 0;
    let from = open;
    for (const { 0: piece, index } of source.slice(open).matchAll(PIECES)) {
        const [at, isOpen, isClosed] = [open + index, "{[".includes(piece), "}]".includes(piece)];
        depth -= isClosed ? 1 : 0;
        if (depth === 0 && isClosed) {
            break;
        }
        if (depth === 1 && piece !== ",") {
            from = isClosed ? from : at;
            if (!isOpen) {
                items.push({ from, to: at + piece.length });
            }
        }
        depth += isOpen ? 1 : 0;
    }
    return items;
}

/** An entry of the whole, by its name. Of two by the same name the last counts, as for everybody who reads JSON. */
export const entryOf = (source: string, name: string): Entry | undefined => entriesAt(source, source.indexOf("{")).filter((entry) => entry.name === name).at(-1);

/** What stands between an entry and what is before it: a line's end and the steps it goes in by, as a rule. */
export const gapBefore = (source: string, at: number): string => /\s*$/.exec(source.slice(0, at))?.[0] ?? "";

/** The same package.json with a package among what the website loads: where the alphabet has it, or last where that was not kept to. */
function withPackage(source: string, name: string, version: string): string {
    const line = `${JSON.stringify(name)}: ${JSON.stringify(version)}`;
    const own = entryOf(source, "dependencies");
    if (own === undefined) {
        const last = entriesAt(source, source.indexOf("{")).at(-1);
        const gap = last === undefined ? "\n  " : gapBefore(source, last.at);
        const at = last?.to ?? source.indexOf("{") + 1;
        // A step further in than the names of the whole are.
        const step = gap.includes("\n") ? `${gap}${gap.slice(gap.lastIndexOf("\n") + 1)}` : gap;
        return `${source.slice(0, at)}${last === undefined ? "" : ","}${gap}"dependencies": {${step}${line}${gap}}${source.slice(at)}`;
    }
    const all = entriesAt(source, own.from);
    const there = all.find((entry) => entry.name === name);
    if (there !== undefined) {
        return source.slice(0, there.from) + JSON.stringify(version) + source.slice(there.to);
    }
    if (all.length === 0) {
        // On one line: by that it is known that there was a list before, with nothing in it.
        return `${source.slice(0, own.from)}{ ${line} }${source.slice(own.to)}`;
    }
    const isSorted = all.every((entry, at) => at === 0 || all[at - 1].name <= entry.name);
    const next = isSorted ? all.find((entry) => entry.name > name) : undefined;
    const last = all[all.length - 1];
    return next !== undefined ? `${source.slice(0, next.at)}${line},${gapBefore(source, next.at)}${source.slice(next.at)}` : `${source.slice(0, last.to)},${gapBefore(source, last.at)}${line}${source.slice(last.to)}`;
}

/** Takes an entry out of a list, with what stands between it and its neighbour. */
const cutFrom = (source: string, list: Entry[], at: number): string =>
    at + 1 < list.length ? source.slice(0, list[at].at) + source.slice(list[at + 1].at) : source.slice(0, list[at - 1].to) + source.slice(list[at].to);

/** What a package.json tells the plugin on a server in Node: which website this is (shelf.ts). */
const NUMBER_IN = "cantic";
const numberEntry = (source: string): Entry | undefined => {
    const own = entryOf(source, NUMBER_IN);
    return own === undefined || source[own.from] !== "{" ? undefined : entriesAt(source, own.from).find(({ name }) => name === "site");
};

/** The same package.json with the website's number in it, as its last entry. */
export function withNumber(source: string, number: string): string {
    const there = numberEntry(source);
    if (there !== undefined) {
        const was = source.slice(there.from, there.to);
        const now = withWord(was, number);
        return source.slice(0, there.from) + (now === was && wordIn(was) !== number ? JSON.stringify(number) : now) + source.slice(there.to);
    }
    const open = source.indexOf("{");
    if (open < 0 || entryOf(source, NUMBER_IN) !== undefined) {
        return source;
    }
    const last = entriesAt(source, open).at(-1);
    const at = last?.to ?? open + 1;
    return `${source.slice(0, at)}${last === undefined ? "" : ","}${last === undefined ? "\n  " : gapBefore(source, last.at)}"${NUMBER_IN}": { "site": "${number}" }${source.slice(at)}`;
}

/** The same without it. */
export function withoutNumber(source: string): string {
    const all = entriesAt(source, Math.max(0, source.indexOf("{")));
    const at = all.findIndex(({ name }) => name === NUMBER_IN);
    const isOurs = at >= 0 && /^\{\s*"site"\s*:\s*"cs_(?:[0-9a-f]{32}|alone(?::[^"]*)?)"\s*\}$/.test(source.slice(all[at].from, all[at].to));
    return isOurs && all.length > 1 ? cutFrom(source, all, at) : source;
}

/** The same package.json without a package. */
function withoutPackage(source: string, name: string): string {
    const own = entryOf(source, "dependencies");
    const all = own === undefined ? [] : entriesAt(source, own.from);
    const place = all.findIndex((entry) => entry.name === name);
    if (own === undefined || place < 0) {
        return source;
    }
    if (all.length > 1) {
        return cutFrom(source, all, place);
    }
    const whole = entriesAt(source, source.indexOf("{"));
    const at = whole.findIndex((entry) => entry.at === own.at);
    // On lines of its own the list came with the package, and goes with it.
    return whole.length > 1 && source.slice(own.from, own.to).includes("\n") ? cutFrom(source, whole, at) : `${source.slice(0, own.from)}{}${source.slice(own.to)}`;
}

/** Two pieces of JSON as one text each, whatever order they are in. A list of packages with nothing in it is none. */
const inOrder = (value: unknown): unknown =>
    Array.isArray(value)
        ? value.map(inOrder)
        : typeof value === "object" && value !== null
          ? Object.fromEntries(
                Object.entries(value)
                    .filter(([name, is]) => !(/dependencies$/i.test(name) && typeof is === "object" && Object.keys(is as object).length === 0))
                    .sort(([one], [other]) => (one < other ? -1 : 1))
                    .map(([name, is]) => [name, inOrder(is)]),
            )
          : value;

/**
 * A package.json as it was, with one package put in or taken out, where that is all that its package manager did to it. Otherwise what that wrote: a
 * package manager may have more to say, and no two texts are made one here.
 */
export function asItWas(before: string, after: string, name: string): string {
    try {
        const { dependencies: now = {} } = JSON.parse(after) as { dependencies?: Record<string, string> };
        const own = name in now ? withPackage(before, name, now[name]) : withoutPackage(before, name);
        return JSON.stringify(inOrder(JSON.parse(own))) === JSON.stringify(inOrder(JSON.parse(after))) ? own : after;
    } catch {
        return after;
    }
}
