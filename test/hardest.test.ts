// Each pattern is tried with the text that is hardest for it. quick.test.ts has a list of texts that somebody thought of, and what is slow on a text that nobody thought of gets
// past that. Here the texts are made of the pattern itself: every word, letter and sign that stands in it, and every two of them, again and again, behind each way it can begin and
// before an end that lets it fail. So there is no list to keep up, and a new pattern brings its own texts along.
//
// A pattern that goes over a text once takes four times as long for four times as much. One that begins anew at each letter takes sixteen times as long, and with a long
// address or a long form anybody can keep a website busy with it.

import * as fs from "node:fs";
import * as vm from "node:vm";

import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { READS_ITS_OWNERS_FILES } from "./helpers.js";

const SOURCE = new URL("../src/", import.meta.url);
/** These are slow for a text that cannot get to them, by how they begin, and why it cannot. */
const NEVER_GETS_THERE: Record<string, string> = {
    "/^([\\w-]+)\\s+(.+)$/": "it needs a new line behind many spaces, and a header has none",
    "/^(?:accept|accept-(?!language$).*": "it needs a new line in the name of a header",
};

/** So few letters keep only a pattern busy that takes twice as long for each letter more. The others are tried with a short text first, and then with a longer one. */
const [FEW, SHORT, LONG] = [24, 600, 128 * 1024];
/** No pattern takes a fifth of a millisecond for so few. */
const FOR_A_FEW_MS = 0.2;
/** The power by which the time grows with the length of the text: 1 for a pattern that goes over it once, 2 for one that begins anew at each letter. */
const TOO_FAST = 1.6;
/** A letter may take so many millionths of a millisecond. The slowest of today takes 650. */
const FOR_A_LETTER = 5000;
/** No pattern needs so long for all of its texts, unless one of them would take days. */
const GIVEN_UP_MS = 4000;

// ---- What stands in a pattern.

/** One of each kind of letter, to see which of them a class such as [\w.-] takes. */
const KINDS = ["a", "1", " ", "\t", "\n", "-", ".", "/", "\\", ":", ";", ",", "'", '"', "`", "(", "[", "<", "=", "+", "%", "$", "@", "_", "Z", "유"];
const WRITTEN: Record<string, string> = { n: "\n", r: "\r", t: "\t", 0: "\0" };

function takes(one: string, flags: string): (letter: string) => boolean {
    try {
        const looksLike = new RegExp(`^${one}$`, flags.replace(/[gy]/g, ""));
        return (letter) => looksLike.test(letter);
    } catch {
        return () => false;
    }
}

/** Where a class ends that begins at a place: behind its "]". */
function endOfClass(source: string, from: number): number {
    let at = from + (source[from + 1] === "^" ? 2 : 1);
    while (source[at] !== "]") {
        at += source[at] === "\\" ? 2 : 1;
    }
    return at + 1;
}

/** The words, letters and signs that stand in a pattern, and those that it can begin with. */
function piecesOf(source: string, flags: string): { words: string[]; signs: string[]; starts: string[] } {
    const [words, signs, starts] = [new Set<string>(), new Set<string>(), new Set<string>()];
    let [run, isFirst] = ["", true];
    const isOver = () => {
        if (run !== "") {
            (run.length > 1 ? words : signs).add(run);
            if (isFirst) {
                starts.add(run);
            }
            isFirst = false;
        }
        run = "";
    };
    const oneOf = (written: string) => {
        isOver();
        const [inIt, notInIt] = [KINDS.filter(takes(written, flags)), KINDS.filter((letter) => !takes(written, flags)(letter))];
        [...inIt.slice(0, 2), ...inIt.slice(-1), ...notInIt.slice(0, 1)].forEach((letter) => signs.add(letter));
        if (isFirst && inIt.length > 0) {
            starts.add(inIt[0]);
        }
        isFirst = false;
    };
    for (let at = 0; at < source.length; at++) {
        const sign = source[at];
        if (sign === "\\") {
            const next = source[++at];
            if (/[dDwWsS]/.test(next)) {
                oneOf(`\\${next}`);
            } else if (/[bBk1-9]/.test(next)) {
                isOver();
            } else if (/[pP]/.test(next)) {
                const end = source.indexOf("}", at);
                oneOf(source.slice(at - 1, end + 1));
                at = end;
            } else if (next === "x" || next === "u") {
                const digits = next === "x" ? 2 : 4;
                run += String.fromCharCode(parseInt(source.slice(at + 1, at + 1 + digits), 16));
                at += digits;
            } else {
                run += WRITTEN[next] ?? next;
            }
        } else if (sign === "[") {
            const end = endOfClass(source, at);
            oneOf(source.slice(at, end));
            at = end - 1;
        } else if (sign === "(") {
            isOver();
            at += /^\?(?:<?[=!:]|<\w+>)/.exec(source.slice(at + 1))?.[0].length ?? 0;
        } else if (/[*+?]/.test(sign) || /^\{\d+(?:,\d*)?\}/.test(source.slice(at))) {
            // Only the last letter of a word is there several times, or not at all.
            const [before, last] = [run.slice(0, -1), run.slice(-1)];
            if (before !== "") {
                words.add(run);
            }
            if (last !== "") {
                signs.add(last);
            }
            run = before;
            isOver();
            at = sign === "{" ? source.indexOf("}", at) : at;
        } else if (sign === "|") {
            isOver();
            isFirst = true;
        } else if (/[)^$.]/.test(sign)) {
            isOver();
        } else {
            run += sign;
        }
    }
    isOver();
    return { words: [...words], signs: [...signs], starts: [...starts] };
}

/**
 * How a text begins that a pattern goes along with, as far as each of its parts, and by each of the ways that "|" gives it: "Version/", "Version/1", "Version/1." and so on. Some
 * patterns only get to work behind that, and some are a list of a hundred names with a slow one among them.
 */
function beginningsOf(source: string, flags: string): string[] {
    const found = new Set<string>();
    let at = 0;
    const one = (written: string) => KINDS.find(takes(written, flags)) ?? "";
    /** Goes along with a part of the pattern that begins behind before, up to its end or to the ")" of its group. What it gives is the text for the first of its ways. */
    function along(before: string): string {
        let [first, soFar] = [undefined as string | undefined, before];
        const isOver = () => {
            found.add(soFar);
            first ??= soFar;
            soFar = before;
        };
        while (at < source.length && source[at] !== ")") {
            const sign = source[at++];
            let some = "";
            if (sign === "|") {
                isOver();
                continue;
            }
            if (sign === "(") {
                found.add(soFar);
                const kind = /^\?(?:<?[=!:]|<\w+>)/.exec(source.slice(at))?.[0] ?? "";
                at += kind.length;
                const behind = along(soFar);
                at++;
                some = /[=!]/.test(kind) ? "" : behind.slice(soFar.length);
            } else if (sign === "[") {
                const from = at - 1;
                at = endOfClass(source, from);
                some = one(source.slice(from, at));
            } else if (sign === "\\") {
                const next = source[at++];
                if (/[pP]/.test(next)) {
                    const from = at - 2;
                    at = source.indexOf("}", at) + 1;
                    some = one(source.slice(from, at));
                } else if (next === "x" || next === "u") {
                    const digits = next === "x" ? 2 : 4;
                    some = String.fromCharCode(parseInt(source.slice(at, at + digits), 16));
                    at += digits;
                } else {
                    some = /[bBk1-9]/.test(next) ? "" : /[dDwWsS]/.test(next) ? one(`\\${next}`) : (WRITTEN[next] ?? next);
                }
            } else {
                some = /[\^$]/.test(sign) ? "" : sign === "." ? "a" : sign;
            }
            const often = /^(?:[*+?]|\{(\d+)(?:,\d*)?\})\??/.exec(source.slice(at));
            if (often !== null || /[[\\.]/.test(sign)) {
                found.add(soFar);
            }
            at += often?.[0].length ?? 0;
            soFar += some.repeat(Math.min(40, Number(often?.[1] ?? 1) || 1));
            if (often !== null || /[([\\.]/.test(sign)) {
                found.add(soFar);
            }
        }
        isOver();
        return first ?? before;
    }
    along("");
    return [...found].filter((begins) => begins !== "").slice(0, 400);
}

// ---- The text that is hardest for it.

interface Tried {
    front: string;
    again: string;
    end: string;
}

const textOf = ({ front, again, end }: Tried, letters: number) => front + again.repeat(Math.ceil(letters / again.length)).slice(0, letters) + end;

/** Has a pattern look at a text the way the code does: once, or at every place that it finds. */
function look(pattern: RegExp, text: string) {
    pattern.lastIndex = 0;
    let before = -1;
    while (pattern.test(text) && pattern.global) {
        pattern.lastIndex += pattern.lastIndex === before ? 1 : 0;
        before = pattern.lastIndex;
    }
}

function timeOf(pattern: RegExp, tried: Tried, letters: number, times: number): number {
    const text = textOf(tried, letters);
    let least = Number.POSITIVE_INFINITY;
    for (let time = 0; time < times; time++) {
        const began = performance.now();
        look(pattern, text);
        least = Math.min(least, performance.now() - began);
    }
    return least;
}

/** What is wrong with a pattern on a text that keeps it busy, or null. A time of less than two milliseconds says little: the text is made longer until it takes that, or is as long as they come. */
function wrongWith(pattern: RegExp, tried: Tried): string | null {
    const said = `on ${JSON.stringify(tried.front + tried.again.repeat(3)).slice(0, 80)}… ${JSON.stringify(tried.end)}`;
    for (let letters = 4 * SHORT; ; letters = Math.min(LONG, letters * 2)) {
        const ms = timeOf(pattern, tried, letters, 3);
        if (ms < 2 && letters < LONG) {
            continue;
        }
        const power = Math.log(ms / timeOf(pattern, tried, letters / 4, 5)) / Math.log(4);
        // Twice, for a computer that has something else to do meanwhile.
        if (ms > 2 && power > TOO_FAST && Math.log(timeOf(pattern, tried, letters, 5) / timeOf(pattern, tried, letters / 4, 9)) / Math.log(4) > TOO_FAST) {
            return `takes ${ms.toFixed(0)} ms for ${letters} letters, and ${(2 ** power).toFixed(1)} times as long for twice as many, ${said}`;
        }
        return (ms * 1e6) / letters > FOR_A_LETTER ? `takes ${((ms * 1e6) / letters).toFixed(0)} ns for each letter ${said}` : null;
    }
}

/** What a pattern is never done with, where there is something: each letter more takes twice as long. */
function neverDoneWith(pattern: RegExp): string | null {
    const { words, signs } = piecesOf(pattern.source, pattern.flags);
    const some = [...new Set([...signs.slice(0, 30), ...words.slice(0, 60)])];
    // The first few thousand letters are always slow: it is only made into fast code after that.
    timeOf(pattern, { front: "", again: "a1 ", end: "" }, 6000, 3);
    for (const front of ["", ...beginningsOf(pattern.source, pattern.flags)]) {
        for (const again of some) {
            const tried = { front, again, end: "\0" };
            if (timeOf(pattern, tried, FEW, 1) > FOR_A_FEW_MS && timeOf(pattern, tried, FEW, 5) > FOR_A_FEW_MS) {
                return `takes ${timeOf(pattern, tried, FEW, 3).toFixed(1)} ms for ${FEW} letters, and ${timeOf(pattern, tried, FEW - 2, 3).toFixed(1)} ms for ${FEW - 2}, on ${JSON.stringify(front + again.repeat(3)).slice(0, 80)}…`;
            }
        }
    }
    return null;
}

function slowOn(pattern: RegExp): string | null {
    const never = neverDoneWith(pattern);
    if (never !== null) {
        return never;
    }
    const { words, signs, starts } = piecesOf(pattern.source, pattern.flags);
    const begins = beginningsOf(pattern.source, pattern.flags);
    const some = [...new Set([...signs.slice(0, 30), ...words.slice(0, 60)])];
    let hardest: (Tried & { took: number })[] = [];
    const tryOut = (tried: Tried) => {
        hardest.push({ ...tried, took: timeOf(pattern, tried, SHORT, 1) });
        if (hardest.length > 200) {
            hardest = hardest.sort((a, b) => b.took - a.took).slice(0, 40);
        }
    };
    for (const again of new Set([...some, ...some.slice(0, 40).flatMap((one) => some.slice(0, 14).map((other) => one + other)), ...starts.slice(0, 20).flatMap((one) => signs.slice(0, 6).map((other) => one + other.repeat(12)))])) {
        ["", ...starts.slice(0, 2)].forEach((front) => tryOut({ front, again, end: "\0" }));
    }
    for (const front of begins) {
        some.slice(0, 40).forEach((again) => ["\0", "\n"].forEach((end) => tryOut({ front, again, end })));
    }
    // The best of those with every beginning and every end.
    for (const { front, again } of hardest.sort((a, b) => b.took - a.took).slice(0, 40)) {
        for (const begins of new Set([front, ...starts.slice(0, 5), ...words.slice(0, 3).map((word) => `${word} `)])) {
            ["!", "\n", ...words.slice(0, 2)].forEach((end) => tryOut({ front: begins, again, end }));
        }
    }
    // Which of them is the hardest one short text does not say for certain, and a longer one says it better.
    const best = hardest.sort((a, b) => b.took - a.took).slice(0, 16);
    const longer = best.map((tried) => ({ tried, took: timeOf(pattern, tried, 4 * SHORT, 3) })).sort((a, b) => b.took - a.took);
    for (const { tried } of longer.slice(0, 4)) {
        const wrong = wrongWith(pattern, tried);
        if (wrong !== null) {
            return wrong;
        }
    }
    return null;
}

/** The same, and an end to it where one text alone would take days: nothing else ends a pattern that is at work. */
function wrongWithin(pattern: RegExp, looks = slowOn): string | null {
    const shared = globalThis as { looksForTheHardest?: () => string | null };
    shared.looksForTheHardest = () => looks(pattern);
    try {
        return vm.runInThisContext("looksForTheHardest()", { timeout: GIVEN_UP_MS }) as string | null;
    } catch (error) {
        return (error as { code?: string }).code === "ERR_SCRIPT_EXECUTION_TIMEOUT" ? `is not done after ${GIVEN_UP_MS} ms with texts of a few hundred letters` : String(error);
    }
}

// ---- All the patterns.

/** Those that are written in the code. */
function writtenInTheCode(isOwners = false): Map<string, string> {
    const found = new Map<string, string>();
    for (const file of fs.readdirSync(SOURCE).filter((name) => name.endsWith(".ts") && READS_ITS_OWNERS_FILES.test(name) === isOwners)) {
        const source = ts.createSourceFile(file, fs.readFileSync(new URL(file, SOURCE), "utf8"), ts.ScriptTarget.Latest, true);
        const walk = (node: ts.Node) => {
            if (node.kind === ts.SyntaxKind.RegularExpressionLiteral) {
                found.set(node.getText(source), `${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
            }
            ts.forEachChild(node, walk);
        };
        walk(source);
    }
    return found;
}

/** Those that the code puts together while it is loaded, and those in the rules. */
async function madeWhileLoading(): Promise<Map<string, string>> {
    const found = new Map<string, string>();
    const Plain = globalThis.RegExp;
    vi.resetModules();
    globalThis.RegExp = new Proxy(Plain, {
        construct(target, args, anew) {
            const made = Reflect.construct(target, args, anew) as RegExp;
            const from = /\/src\/([\w-]+\.ts):\d+/.exec(new Error().stack ?? "")?.[1];
            if (from !== undefined && !READS_ITS_OWNERS_FILES.test(from)) {
                found.set(String(made), `made in ${from}`);
            }
            return made;
        },
    });
    try {
        await import("../src/core.js");
        await import("../src/node.js");
    } finally {
        globalThis.RegExp = Plain;
    }
    return found;
}

const patternOf = (written: string) => new RegExp(written.slice(1, written.lastIndexOf("/")), written.slice(written.lastIndexOf("/") + 1));

describe("the text that is hardest for a pattern", () => {
    it("is found where there is one", () => {
        // All of these stood in the plugin at some time, or in its rules. The last one is never done with forty digits.
        const slow = [
            /(?!^)\[.*$/,
            /\bVersion\/(\d+)\.(\d+)\S* (?:Mobile\/\S+ )?Safari\//,
            /\((?:iPhone|iPad|iPod)[^)]*? OS (\d+)_(\d+)/,
            /<style[^>]*>([^<]*)<\/style>/gi,
            /^[\w.-]*(?:csrf|xsrf)[\w.-]*=/i,
            /^(?:_ga$|_gid$|theme$|lang$|_fbp$|_fbc$|_clck$|_clsk$|__gads$|__gpi$|cookies?(?:[._-]?(?:consent|law|info|v?\d+))*$)/i,
        ];
        expect(slow.filter((pattern) => wrongWithin(pattern) === null)).toEqual([]);
        expect([/^[^[]*\[/, /<style[^<>]*>([^<]*)<\/style>/gi, /^cookies?(?:[._-]?(?:consent|law|info|v?\d+(?!\d)))*$/i].map((one) => wrongWithin(one))).toEqual([null, null, null]);
    }, 60_000);

    it("does not keep it busy for long, whatever pattern it is", async () => {
        const all = new Map([...(await madeWhileLoading()), ...writtenInTheCode()]);
        expect(all.size).toBeGreaterThan(450);
        const slow: string[] = [];
        for (const [written, where] of all) {
            const wrong = Object.keys(NEVER_GETS_THERE).some((begins) => written.startsWith(begins)) ? null : wrongWithin(patternOf(written));
            // On a computer that has other things to do any pattern takes its time once.
            if (wrong !== null && wrongWithin(patternOf(written)) !== null && wrongWithin(patternOf(written)) !== null) {
                slow.push(`${where}: ${written.slice(0, 120)} ${wrong}`);
            }
        }
        expect(slow).toEqual([]);
    }, 120_000);

    it("keeps the installer busy for a moment at most: what is in somebody's folder may be odd as well", () => {
        const all = writtenInTheCode(true);
        expect(all.size).toBeGreaterThan(250);
        const never = [...all].flatMap(([written, where]) => {
            const wrong = wrongWithin(patternOf(written), neverDoneWith);
            return wrong !== null && wrongWithin(patternOf(written), neverDoneWith) !== null ? [`${where}: ${written.slice(0, 120)} ${wrong}`] : [];
        });
        expect(never).toEqual([]);
    }, 120_000);
});
