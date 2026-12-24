// What stands in a website's code, as far as the installer has to know it: read, and never run.

const PIECES = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[^])*`|\/\*[^]*?\*\/|\/\/[^\n]*/g;
const isNote = (piece: string): boolean => piece.startsWith("/*") || piece.startsWith("//");
const blank = (piece: string): string => piece.replace(/[^\n]/g, " ");

/** What a file's code says, at the same places: what is only a comment in it is blank. */
export const codeOf = (source: string): string => source.replace(PIECES, (piece) => (isNote(piece) ? blank(piece) : piece));

/** The same without what its strings say: only there is a bracket sure to be one. */
export const skeletonOf = (source: string): string => source.replace(PIECES, (piece) => (isNote(piece) ? blank(piece) : `${piece[0]}${blank(piece.slice(1, -1))}${piece[0]}`));

/** Where the bracket is closed that opens at a place in a skeleton, or -1. */
export function closedAt(skeleton: string, open: number): number {
    let depth = 0;
    for (let at = open; at < skeleton.length; at++) {
        if ("([{".includes(skeleton[at])) {
            depth++;
        } else if (")]}".includes(skeleton[at]) && --depth === 0) {
            return at;
        }
    }
    return -1;
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** Whether a name is used in code: as itself, and not as the end of another or as a part of something. */
export const isUsed = (name: string, code: string): boolean => new RegExp(`(?<![\\w$.])${escaped(name)}(?![\\w$])`).test(code);

/** Code without the brackets that a formatter puts around what is returned over several lines. It is given without any spaces. */
function unbracketed(code: string): string {
    const open = code.lastIndexOf("return(") + "return".length;
    const end = open < "return".length ? -1 : closedAt(code, open);
    return end < 0 || !/^(?:\}|$)/.test(code.slice(end + 1)) ? code : code.slice(0, open) + code.slice(open + 1, end) + code.slice(end + 1);
}

/** Whether two pieces of code are the same but for how a formatter lays them out, and for the words that keep a linter away. */
export function sameCode(one: string, other: string): boolean {
    const bare = (code: string) =>
        unbracketed(
            code
                .replace(/^\s*\/\* eslint-disable \*\//, "")
                .replace(/^[ \t]*(?:\{?\/\* biome-ignore .*\*\/\}?|\/\/ biome-ignore .*)\n/gm, "")
                .replace(/\s+/g, "")
                .replace(/'/g, '"')
                .replace(/,(?=[\]})])/g, "")
                .replace(/;/g, ""),
        );
    return bare(one) === bare(other);
}

/** A pattern for a piece of code however a formatter lays it out: broken over lines, with other quotes, with or without semicolons and last commas. */
export function laidOut(piece: string): RegExp {
    const pieces = piece.match(/"[^"]*"|[\w$]+|\S/g) ?? [];
    const each = pieces.map((one) => {
        if (one.startsWith('"')) {
            return `["']${escaped(one.slice(1, -1))}["']`;
        }
        // What is returned over several lines is put in brackets.
        return one === ";" ? "\\)?\\s*;?" : one === "return" ? "return\\s*\\(?" : /[)\]}]/.test(one) ? `,?\\s*${escaped(one)}` : escaped(one);
    });
    return new RegExp(each.join("\\s*"));
}

/** Takes a piece out of a text, and its line where nothing else is on it. */
export function cutOut(source: string, start: number, end: number): string {
    const [before, after] = [source.slice(0, start), source.slice(end)];
    const isAlone = /(?:^|\n)[ \t]*$/.test(before) && /^[ \t]*(?:\n|$)/.test(after);
    return isAlone ? before.replace(/[ \t]*$/, "") + after.replace(/^[ \t]*\n?/, "") : before + after;
}

/** How a file is written: with which sign its strings begin, what its lines end in, and how far each step goes in. */
export interface Style {
    quote: string;
    end: string;
    step: string;
}

/** Goes by the lines that load something: a file of a website's has few others in which every way of writing shows. */
export function styleOf(source: string): Style {
    const code = codeOf(source);
    const loads = [...code.matchAll(/(?:\bfrom\s*|\bimport\s*|\brequire\(\s*)(["'])[^"'\n]*\1[^\n]*$/gm)];
    const most = (is: (load: RegExpMatchArray) => boolean) => loads.filter(is).length * 2 > loads.length;
    const isEnded = loads.length > 0 ? !most(([line]) => !/;\s*$/.test(line)) : /;[ \t]*$/m.test(code) || code.trim() === "";
    const steps = code.split("\n").flatMap((line) => /^(\t| {2,})(?=\S)/.exec(line)?.[1] ?? []);
    return { quote: most((load) => load[1] === "'") ? "'" : '"', end: isEnded ? ";" : "", step: steps.some((one) => one === "\t") ? "\t" : (steps.sort((one, other) => one.length - other.length)[0]?.slice(0, 4) ?? "  ") };
}

/** Code as a file writes it. It is given with double quotes, semicolons and steps of four, and what is only noted in it on a line of its own stays as it is. */
export const inStyle = (code: string, { quote, end, step }: Style): string =>
    code
        .split("\n")
        .map((line) => (isNote(line) ? line : line.replace(/^(?: {4})+/, (indent) => step.repeat(indent.length / 4)).replace(/"/g, quote).replace(/;(?=\s*(?:\/\/.*)?$)/, end)))
        .join("\n");

/** A line that loads something, however many lines it is written over. */
const AN_IMPORT = /^import\s*(?:[\w$*{}\s,]+?\s*from\s*)?(?:"[^"\n]*"|'[^'\n]*')[^\n]*$/gm;
/** What says at the top of a file how all of it is to be run: "use cache", say. Below it nothing says so any more. */
const HOW_IT_RUNS = /\s*(?:"use [^"\n]+"|'use [^'\n]+')[ \t]*;?[ \t]*(?:\n|$)/y;

/** Puts lines that load something after the last of a file's own, and before the first where one is written in a way that is not known here. */
export function withImport(source: string, load: string): string {
    const code = codeOf(source);
    const known = [...code.matchAll(AN_IMPORT)];
    const all = [...code.matchAll(/^import\b(?!\s*[(.])/gm)];
    const last = known.at(-1);
    if (last !== undefined && known.length === all.length) {
        const at = last.index + last[0].length;
        return `${source.slice(0, at)}\n${load}${source.slice(at)}`;
    }
    let at = all[0]?.index;
    if (at === undefined) {
        at = /^(?:#![^\n]*\n)?/.exec(code)?.[0].length ?? 0;
        for (HOW_IT_RUNS.lastIndex = at; HOW_IT_RUNS.test(code); ) {
            at = HOW_IT_RUNS.lastIndex;
        }
    }
    return `${source.slice(0, at)}${load}\n${source.slice(at)}`;
}

/** A line that loads something: what that is called in the file, from where it comes, and where the line stands. */
export interface Loaded {
    names: string[];
    from: string;
    start: number;
    end: number;
}

const BY_IMPORT = /^[ \t]*import\s+([\w$*{}\s,]+?)\s*from\s*(["'])([^"'\n]*)\2[ \t]*;?/gm;
const BY_REQUIRE = /^[ \t]*(?:const|let|var)\s+(\{[\w$\s,:]*\}|[\w$]+)\s*=\s*require\(\s*(["'])([^"'\n]*)\2\s*\)[ \t]*;?/gm;

export function loadsIn(source: string): Loaded[] {
    const code = codeOf(source);
    // "a as b" and "a: b" are b here.
    const called = (names: string) => names.replace(/[{}*]/g, ",").split(",").flatMap((one) => /(?:^|[\s:])([\w$]+)$/.exec(one.trim())?.[1] ?? []);
    return [BY_IMPORT, BY_REQUIRE].flatMap((way) => [...code.matchAll(way)].map((found) => ({ names: called(found[1]), from: found[3], start: found.index, end: found.index + found[0].length })));
}

/** Takes out the lines that load something, as far as nothing in the file uses it any more. */
export function withoutLoads(source: string, isMeant: (load: Loaded) => boolean): string {
    const spent = loadsIn(source).filter((load) => {
        const code = codeOf(source);
        return isMeant(load) && load.names.length > 0 && !load.names.some((name) => isUsed(name, code.slice(0, load.start) + code.slice(load.end)));
    });
    // From the last to the first: so the places of the others stay true.
    return spent.sort((one, other) => other.start - one.start).reduce((rest, { start, end }) => cutOut(rest, start, end), source);
}

/** Spaces and comments between what code says. */
const NOTHING = /(?:\s+|\/\*[^]*?\*\/|\/\/[^\n]*)*/y;
const A_WORD = /[A-Za-z_$][\w$]*/y;
const A_STRING = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\$]|\\.|\$(?!\{))*`/y;
const LETTERS: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", "0": "\0" };

/**
 * The value that code writes out from a place on: strings, true and false, lists, and objects of them.
 * Undefined where anything in it has to be worked out.
 */
export function valueAt(code: string, from: number): unknown {
    let at = from;
    const take = (pattern: RegExp): string | null => {
        pattern.lastIndex = at;
        const found = pattern.exec(code)?.[0] ?? null;
        at += found?.length ?? 0;
        return found;
    };
    const next = (sign: string): boolean => {
        take(NOTHING);
        const is = code[at] === sign;
        at += is ? 1 : 0;
        return is;
    };
    const unreadable = new Error("not written out");
    /** Reads one after another, up to the sign that ends them. */
    const upTo = (end: string, one: () => void) => {
        while (!next(end)) {
            one();
            if (!next(",")) {
                if (!next(end)) {
                    throw unreadable;
                }
                return;
            }
        }
    };
    const text = (): string | null => {
        const written = take(A_STRING);
        return written === null ? null : written.slice(1, -1).replace(/\\(?:u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|(.))/gs, (_, four?: string, two?: string, letter = "") => (four ?? two) !== undefined ? String.fromCharCode(parseInt((four ?? two) as string, 16)) : (LETTERS[letter] ?? letter));
    };
    const value = (): unknown => {
        take(NOTHING);
        if (next("[")) {
            const list: unknown[] = [];
            upTo("]", () => void list.push(value()));
            return list;
        }
        if (next("{")) {
            const fields: [string, unknown][] = [];
            upTo("}", () => {
                take(NOTHING);
                const name = text() ?? take(A_WORD);
                if (name === null || !next(":")) {
                    throw unreadable;
                }
                fields.push([name, value()]);
            });
            return Object.fromEntries(fields);
        }
        const written = text();
        if (written !== null) {
            return written;
        }
        const word = take(A_WORD);
        if (word !== "true" && word !== "false") {
            throw unreadable;
        }
        return word === "true";
    };
    try {
        const found = value();
        // A string that something is added to is not all there is.
        take(NOTHING);
        return /[.+([?`]/.test(code[at] ?? "") ? undefined : found;
    } catch {
        return undefined;
    }
}
