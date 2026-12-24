// What the installer changes in a website's folder: made at once, or only shown.

import * as fs from "node:fs";
import * as path from "node:path";

import { asWritten, inBytes, read as readText } from "./folders.js";

/** The changes in one folder. All files are named from there. */
export interface Changes {
    /** What a file says, with every change up to now. Null where there is none. */
    read(file: string): string | null;
    put(file: string, text: string, mode?: number): void;
    move(from: string, to: string): void;
    drop(file: string): void;
    /** Another change, which something else makes: the package manager, say. */
    note(change: string): void;
    /** Every change as somebody would want to see it before it is made: which file, and which lines. */
    shown(): string[];
    /** The files that are changed, made or taken away. */
    touched(): string[];
    /** The files that say something else now, with what they said at first: null for one that was not there. */
    written(): { file: string; before: string | null }[];
}

export function changesIn(dir: string, isDry: boolean): Changes {
    /** What files say that were only changed here, so far. */
    const now = new Map<string, string | null>();
    /** What is said of each change, and for a file that was written its lines, however often that was. */
    const said: { file?: string; lines: string[] }[] = [];
    const first = new Map<string, string | null>();
    const touched = new Set<string>();
    const read = (file: string): string | null => {
        if (now.has(file)) {
            return now.get(file) ?? null;
        }
        return readText(path.join(dir, file));
    };
    return {
        read,
        put(file, text, mode) {
            const before = read(file);
            if (before === text) {
                return;
            }
            touched.add(file);
            if (!first.has(file)) {
                first.set(file, before);
                said.push({ file, lines: [] });
            }
            const old = first.get(file) ?? null;
            // A site key is nobody's to read who looks over somebody's shoulder, or into what a program has written down.
            const lines = difference(old ?? "", text).map((line) => line.replace(/^( +[+-] CANTIC_SITE_KEY=)["']?cd_.*$/, "$1cd_\u2026"));
            said.filter((one) => one.file === file).slice(-1)[0].lines = old === text ? [] : [`${old === null ? "New file" : "Change"} ${file}`, ...lines];
            if (isDry) {
                now.set(file, text);
                return;
            }
            const at = path.join(dir, file);
            fs.mkdirSync(path.dirname(at), { recursive: true });
            // A line more, and not a letter or a line end of the others changed. A new file of code ends its lines as the website's own do: on Windows git gives them other ends.
            const like = before !== null ? file : /\.[cm]?[jt]sx?$/.test(file) && fs.existsSync(path.join(dir, "package.json")) ? "package.json" : undefined;
            const way = like === undefined ? undefined : asWritten(fs.readFileSync(path.join(dir, like)));
            fs.writeFileSync(at, way === undefined ? text : inBytes(text, before === null ? { letters: "utf8", mark: "", lineEnd: way.lineEnd } : way), mode === undefined ? {} : { mode });
        },
        move(from, to) {
            [from, to].forEach((file) => (touched.add(file), first.delete(file)));
            said.push({ lines: [`Rename ${from} to ${to}, unchanged`] });
            if (isDry) {
                now.set(to, read(from));
                now.set(from, null);
                return;
            }
            fs.renameSync(path.join(dir, from), path.join(dir, to));
        },
        drop(file) {
            touched.add(file);
            first.delete(file);
            said.push({ lines: [`Delete ${file}`] });
            if (isDry) {
                now.set(file, null);
                return;
            }
            fs.rmSync(path.join(dir, file), { force: true });
        },
        note: (change) => void said.push({ lines: [change] }),
        shown: () => said.flatMap(({ lines }) => lines),
        touched: () => [...touched],
        written: () => [...first].map(([file, before]) => ({ file, before })),
    };
}

/** The lines that are taken out of a text and put into it, in their order. */
export function difference(before: string, after: string): string[] {
    const [old, anew] = [before, after].map((text) => (text === "" ? [] : text.replace(/\n$/, "").split("\n")));
    // How many lines both have in common from each place on: the longest way through both that they share.
    const common = Array.from({ length: old.length + 1 }, () => new Uint32Array(anew.length + 1));
    for (let at = old.length - 1; at >= 0; at--) {
        for (let to = anew.length - 1; to >= 0; to--) {
            common[at][to] = old[at] === anew[to] ? common[at + 1][to + 1] + 1 : Math.max(common[at + 1][to], common[at][to + 1]);
        }
    }
    const lines: string[] = [];
    for (let at = 0, to = 0; at < old.length || to < anew.length; ) {
        if (at < old.length && to < anew.length && old[at] === anew[to]) {
            at++;
            to++;
        } else if (at < old.length && (to === anew.length || common[at + 1][to] >= common[at][to + 1])) {
            lines.push(`    - ${old[at++]}`);
        } else {
            lines.push(`    + ${anew[to++]}`);
        }
    }
    return lines;
}
