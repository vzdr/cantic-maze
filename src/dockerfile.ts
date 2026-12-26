// A website in another language that is made into a container. What stands in front of it (front.ts) goes into that same container, and starts the website the way the
// container did until now: two small changes in the Dockerfile, and nothing else of the website's is touched.
//
//   COPY --from=ghcr.io/vzdr/cantic-maze:0.11.0 /maze /maze
//   CMD ["/maze/cantic-maze", "cs_…", "--", "gunicorn", "-b", "0.0.0.0:8000", "shop:app"]
//
// Many a container has a script that is started first, and goes by what it is given: "if it is the server, prepare the database". That one still has to see what it saw
// before, and so it is started from here with the same words. The same container may do something else with other words, such as work off a queue: then it does just that.
//
//   ENTRYPOINT ["/maze/cantic-maze", "cs_…", "--when", "bin/rails server", "--port", "PORT:3000", "--", "bin/docker-entrypoint"]
//   CMD ["bin/rails", "server"]
//
// Only what can be read with certainty is changed, and it can be taken out again to the letter. Everything else is said to the owner instead (whyNot).

import { withWord } from "./keys.js";
import { portIn, serverOf } from "./ports.js";
import { type Folder, type Not, type Start, startOf, websiteIn, wordsIn } from "./starts.js";

export const IMAGE = "ghcr.io/vzdr/cantic-maze";
export const PROGRAM = "/maze/cantic-maze";
/** The line that brings it along, whatever version. */
const BROUGHT = /^COPY --from=ghcr\.io\/vzdr\/cantic-maze:\S+ \/maze \/maze\r?\n/m;
/** What stands before the words that start the website, as a list has it, as a line does, and as a list with a line for each. Whoever tidies a file up may have moved it a little. */
const IN_A_LIST = /"\/maze\/cantic-maze"\s*,\s*"cs_(?:[0-9a-f]{32}|alone(?::(?:[^"\\]|\\.)*)?)"\s*,\s*(?:"--(?:port|when)"\s*,\s*"(?:[^"\\]|\\.)*"\s*,\s*)*"--"\s*,\s*/;
const IN_A_LINE = /\/maze\/cantic-maze\s+cs_(?:[0-9a-f]{32}|alone(?::\S*)?)\s+(?:--port\s+\S+\s+)?--\s+/;
const ON_LINES = /^([ \t]*)- ["']?\/maze\/cantic-maze["']?\r?\n\1- ["']?cs_(?:[0-9a-f]{32}|alone(?::[^"'\s]*)?)["']?\r?\n(?:\1- ["']?--port["']?\r?\n\1- \S+\r?\n)?\1- ["']?--["']?\r?\n/m;

interface Instruction {
    word: string;
    /** What is said after the word, with the lines that it goes on over. */
    said: string;
    /** Where that begins in the file, and where the instruction does. */
    at: number;
    from: number;
}

/** What a Dockerfile says, instruction by instruction. */
export function instructionsOf(text: string): Instruction[] {
    const all: Instruction[] = [];
    const lines = text.split(/(?<=\n)/);
    let at = 0;
    for (let nth = 0; nth < lines.length; nth++) {
        const from = at;
        let whole = lines[nth];
        const [, word] = /^\s*([a-z]+)\s/i.exec(whole) ?? [];
        // It goes on where a line ends so, and a remark in between is no end of it.
        for (let last = whole; word !== undefined && nth + 1 < lines.length && (/\\[ \t]*\r?\n$/.test(last) || /^\s*#/.test(last)); last = lines[nth]) {
            whole += lines[++nth];
        }
        const [, end] = /<<-?["']?(\w+)["']?/.exec(word === undefined ? "" : whole) ?? [];
        while (end !== undefined && nth + 1 < lines.length && lines[nth].trim() !== end) {
            whole += lines[++nth];
        }
        if (word !== undefined) {
            const before = whole.search(/[a-z]/i) + word.length;
            const begins = before + (/^\s+/.exec(whole.slice(before))?.[0].length ?? 0);
            all.push({ word: word.toUpperCase(), said: whole.slice(begins).trimEnd(), at: from + begins, from });
        }
        at = from + whole.length;
    }
    return all;
}

/** The words of an instruction that has them in a list, or null where it is a line for a shell. */
export function listIn(said: string): string[] | null {
    try {
        const list: unknown = JSON.parse(said.replace(/\\\r?\n/g, "\n"));
        return Array.isArray(list) && list.every((one) => typeof one === "string") ? list : null;
    } catch {
        return null;
    }
}
/** Where one of the words of a list stands in it. */
const placeIn = (said: string, nth: number): number => [...said.matchAll(/"(?:[^"\\]|\\.)*"/g)][nth]?.index ?? said.length;

/** How many of the words that a container starts with belong to a program that only looks after another one, or starts it as somebody else. */
function keepersIn(words: string[]): number {
    const [first = "", ...rest] = words;
    if (/(?:^|\/)(?:tini(?:-static)?|dumb-init|catatonit)$/.test(first)) {
        const end = rest.findIndex((word) => word === "--" || !word.startsWith("-"));
        return end < 0 ? words.length : end + (rest[end] === "--" ? 2 : 1);
    }
    return /(?:^|\/)(?:gosu|su-exec)$/.test(first) ? 2 : 0;
}

/** Where a script starts just what it was given, and where it looks at that. */
const STARTS_WHAT_IT_IS_GIVEN = /^[ \t]*(?:exec[ \t]+)?(?:(?:\S*\/)?(?:gosu|su-exec)[ \t]+\S+[ \t]+|(?:\S*\/)?(?:tini|dumb-init)[ \t]+(?:--[ \t]+)?)?"?\$(?:@|\{@\})"?[ \t]*;?[ \t]*$/m;
const LOOKS_AT_IT = /\$(?:[1-9#*@]|\{[1-9#*@])|\bshift\b/;

/** Where the words of a line begin that start the website: after whatever is done first, and after settings that are made for it. -1 where it is more than one command. */
export function startsIn(line: string): number {
    const last = [...line.matchAll(/&&|;/g)].at(-1);
    const first = last === undefined ? 0 : last.index + last[0].length;
    const at = first + (/^(?:\s|\\\r?\n)*(?:exec\s+)?(?:[A-Za-z_]\w*=(?:"[^"]*"|'[^']*'|[^\s"'$`]*)\s+)*(?:exec\s+)?/.exec(line.slice(first))?.[0].length ?? 0);
    const command = line.slice(at);
    return /[|<>()`&]|\$\(|^\w+=/.test(command) || (line.slice(0, at).split(/["']/).length + command.split(/["']/).length) % 2 !== 0 ? -1 : at;
}

/** What stands before the words that start the website. when says by which words it is started, where the same container is started with others as well. */
export const before = (number: string, { flag }: Start, when = ""): string[] => [PROGRAM, number, ...(when === "" ? [] : ["--when", when]), ...flag, "--"];

export interface Placed extends Start {
    text: string;
    /** Whether what stands in front comes before the words that others may give the container, and not among them. */
    isFirst: boolean;
}

interface Place {
    line: Instruction;
    /** Where in it, whether that is a list, and the words that start the website, for them alone. */
    at: number;
    isList: boolean;
    when: string;
    its: Start;
}

function placeFor(entry: Instruction | undefined, cmd: Instruction | undefined, folder: Folder, exposed: number): Place | Not {
    const [first, given] = [entry, cmd].map((one) => (one === undefined ? null : listIn(one.said)));
    if ([entry, cmd].some((one, nth) => one?.said.startsWith("[") === true && [first, given][nth] === null)) {
        return { whyNot: "it has a list that is not written as one" };
    }
    /** Puts it before the words that others may give the container. */
    const inCmd = (): Place | Not => {
        if (cmd === undefined) {
            return { whyNot: "it does not say what starts your website" };
        }
        const at = given === null ? startsIn(cmd.said) : placeIn(cmd.said, 0);
        if (at < 0) {
            return { whyNot: "what starts your website is more than one command" };
        }
        const its = startOf(given ?? wordsIn(cmd.said.slice(at)), folder, exposed);
        return "whyNot" in its ? its : { line: cmd, at, isList: given !== null, when: "", its };
    };
    if (entry === undefined) {
        return inCmd();
    }
    if (first === null) {
        // A shell starts it, and what else the container is given is heard by nobody.
        const at = startsIn(entry.said);
        const its = at < 0 ? { whyNot: "what starts your website is more than one command" } : startOf(wordsIn(entry.said.slice(at)), folder, exposed);
        return "whyNot" in its ? its : { line: entry, at, isList: false, when: "", its };
    }
    const nth = keepersIn(first);
    const [program, ...more] = first.slice(nth);
    if (program === undefined) {
        return inCmd();
    }
    const script = folder.read(program);
    const isScript = script !== null || /\.(?:sh|bash)$|entry-?point/i.test(program);
    if (isScript && script === null) {
        return { whyNot: `a script starts your website that is not in this folder (${program})` };
    }
    const rest = (script ?? "").replace(/^\s*#.*$/gm, "");
    if (isScript && cmd !== undefined && STARTS_WHAT_IT_IS_GIVEN.test(rest) && !LOOKS_AT_IT.test(rest.replace(new RegExp(STARTS_WHAT_IT_IS_GIVEN, "gm"), "")) && given?.[0]?.startsWith("-") !== true) {
        return inCmd();
    }
    if (cmd !== undefined && given === null) {
        return { whyNot: "what starts your website stands in two places, and one of them is a line for a shell" };
    }
    // What it is given may be the words that start the website, more words for its program, or only a name that the script knows.
    const words = given ?? [];
    const isMore = isScript && portIn(words) > 0 && serverOf(words.join(" ")) === undefined;
    const tries = !isScript ? [[program, ...more, ...words]] : isMore ? [[...wordsIn(websiteIn(rest).replace(/\s*"?\$(?:@|\{@\})"?/g, "")), ...words]] : [words, [program]].filter((one) => one.length > 0);
    const all = tries.map((one) => startOf(one, folder, exposed));
    const its = all.find((one) => !("whyNot" in one)) ?? all.at(-1) ?? { whyNot: "it cannot be told what starts your website" };
    return "whyNot" in its ? its : { line: entry, at: placeIn(entry.said, nth), isList: true, when: (given ?? []).join(" "), its };
}

/** Puts it into a Dockerfile, or says why not. target is the part of it that the website is made from, and "" for the last one. */
export function placedIn(text: string, number: string, version: string, folder: Folder, target = ""): Placed | Not {
    const all = instructionsOf(text);
    const starts = all.flatMap(({ word }, nth) => (word === "FROM" ? [nth] : []));
    const nth = target === "" ? starts.length - 1 : starts.findIndex((at) => new RegExp(`\\sAS\\s+${target.replace(/[^\w.-]/g, "")}$`, "i").test(all[at].said));
    if (nth < 0) {
        return { whyNot: target === "" ? "it does not say what it is made from" : `there is no part in it that is called ${target}` };
    }
    const stage = all.slice(starts[nth], starts[nth + 1]);
    if (/^#\s*escape\s*=\s*`/im.test(text) || /windows|nanoserver/i.test(stage[0].said)) {
        return { whyNot: "it is made for Windows", first: "There is no Cantic Maze for Windows containers yet. In a Linux image it goes in by itself." };
    }
    // An empty list says that there is none after all.
    const [entry, cmd] = ["ENTRYPOINT", "CMD"].map((name): Instruction | undefined => stage.filter(({ word }) => word === name).at(-1)).map((one) => (one !== undefined && listIn(one.said)?.length === 0 ? undefined : one));
    const exposed = stage.filter(({ word }) => word === "EXPOSE").flatMap(({ said }) => said.split(/\s+/)).map((port) => Number(/^(\d+)(?:\/tcp)?$/.exec(port)?.[1] ?? 0)).find((port) => port > 0) ?? 0;
    const place = placeFor(entry, cmd, folder, exposed);
    if ("whyNot" in place) {
        return place;
    }
    const words = before(number, place.its, place.when);
    const put = place.isList ? `${words.map((word) => JSON.stringify(word)).join(", ")}, ` : `${words.join(" ")} `;
    const at = place.line.at + place.at;
    const withIt = text.slice(0, at) + put + text.slice(at);
    const first = Math.min(...[entry, cmd].filter((one) => one !== undefined).map(({ from }) => from));
    const anew = withIt.slice(0, first) + bring(version) + withIt.slice(first);
    return takenOut(anew) === text ? { ...place.its, text: anew, isFirst: place.line === entry } : { whyNot: "it could not be taken out of it again to the letter" };
}
const bring = (version: string): string => `COPY --from=${IMAGE}:${version} /maze /maze\n`;

/** Whether it is in a file. */
export const isIn = (text: string): boolean => [BROUGHT, IN_A_LIST, IN_A_LINE, ON_LINES].some((one) => one.test(text));

/** Takes it out again, to the letter. */
export const takenOut = (text: string): string => all(text, () => "");

/** The same with a newer version, and with a number that may be another one. */
export const renewedIn = (text: string, number: string, version: string): string => all(text, (was) => withWord(was.replace(BROUGHT, bring(version)), number));

/** Everything of it in a file made something else, however often it is in there. */
const all = (text: string, anew: (was: string) => string): string => [BROUGHT, IN_A_LIST, IN_A_LINE, ON_LINES].reduce((said, one) => said.replace(new RegExp(one.source, `g${one.flags}`), anew), text);
