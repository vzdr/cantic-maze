// Reads YAML as files of Docker Compose are written in it, and keeps where each thing stands: so that one thing can be changed in such a file, and everything else stays to
// the letter. Whatever is not known here makes all of the file unread. Nobody is to be told something that was only guessed.

export interface YamlText {
    kind: "text";
    text: string;
    /** Where it begins in the file, behind what it is quoted with. */
    from: number;
    /** What it is quoted with: nothing, a quotation mark, or the sign for lines that go on below. */
    quote: string;
}
export interface YamlList {
    kind: "list";
    items: Yaml[];
    /** Where the first of them begins, with its dash where it has one. */
    from: number;
    /** Whether it stands in brackets. */
    isFlow: boolean;
}
export interface YamlMap {
    kind: "map";
    /** Each name with what goes with it, and where the name stands. */
    entries: [key: string, value: Yaml, at: number][];
}
export type Yaml = YamlText | YamlList | YamlMap;

/** What a plain word may begin with, and what goes on in it: a colon or a # is part of it where nothing blank is beside it. */
const BEGINS = "(?:[^\\s\"'#&*!|>%@`\\[\\]{},:?-]|[:?-](?=[^\\s,\\[\\]{}]))";
const PLAIN = new RegExp(`${BEGINS}(?:[^\\n\\r#:]|:(?=\\S)|(?<=\\S)#)*`, "y");
const PLAIN_IN_BRACKETS = new RegExp(`${BEGINS}(?:[^\\n\\r#:,\\[\\]{}]|:(?=[^\\s,\\[\\]{}])|(?<=\\S)#)*`, "y");
const DOUBLE = /"(?:[^"\\]|\\[^])*"/y;
const SINGLE = /'(?:[^']|'')*'/y;
const KEY = new RegExp(`(?:"(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\n]|'')*'|${BEGINS}(?:[^\\n\\r#:]|:(?=\\S)|(?<=\\S)#)*?)[ \\t]*:(?=\\s|$)`, "y");
const ESCAPED: Record<string, string> = { n: "\n", t: "\t", r: "\r", "0": "\0", " ": " ", '"': '"', "/": "/", "\\": "\\" };

class Reader {
    private at = 0;
    private readonly named = new Map<string, Yaml>();

    constructor(private readonly text: string) {}

    whole(): Yaml {
        this.taken(/\uFEFF?(?:[ \t]*(?:#[^\n]*)?\r?\n)*---(?=\s)/y);
        const all = this.below(-1);
        this.taken(/\s*\.\.\.(?=\s|$)/y);
        if (this.next() >= 0) {
            throw new Error(`nothing is known here that looks like this: ${this.text.slice(this.at, this.at + 40)}`);
        }
        return all;
    }

    /** Takes what a pattern says from here on, and "" where there is nothing like it. */
    private taken(pattern: RegExp): string {
        pattern.lastIndex = this.at;
        const [found = ""] = pattern.exec(this.text) ?? [];
        this.at += found.length;
        return found;
    }
    private isAhead(pattern: RegExp): boolean {
        pattern.lastIndex = this.at;
        return pattern.test(this.text);
    }
    /** How far in the line it stands here. */
    private column(): number {
        return this.at - (this.text.lastIndexOf("\n", this.at - 1) + 1);
    }
    /** Goes to where something is said next, and gives how far in its line that is: -1 at the end. */
    private next(): number {
        while (this.taken(/\s+/y) !== "" || (this.isAhead(/#/y) && (this.at === 0 || /\s/.test(this.text[this.at - 1])) && this.taken(/#[^\n]*/y) !== "")) {
            // On to the next.
        }
        if (this.at >= this.text.length || this.isAhead(/\.\.\.\s/y)) {
            return -1;
        }
        const column = this.column();
        if (this.text.slice(this.at - column, this.at).includes("\t")) {
            throw new Error("a line begins with a tab");
        }
        return column;
    }
    private empty = (): YamlText => ({ kind: "text", text: "", from: this.at, quote: "" });
    private isDash = () => this.isAhead(/-(?=\s|$)/y);
    private isKey = () => this.isAhead(KEY);

    /** What stands further in than something: a list, names with something to each, or a text. isList is whether a list may also begin just as far in. */
    private below(than: number, isList = false): Yaml {
        const from = this.at;
        const column = this.next();
        if (column > than || (isList && column === than && this.isDash())) {
            return this.node(column, than);
        }
        this.at = from;
        return this.empty();
    }
    private node(column: number, than: number): Yaml {
        return this.isDash() ? this.list(column) : this.isKey() ? this.map(column) : this.value(than);
    }

    private list(column: number): YamlList {
        const list: YamlList = { kind: "list", items: [], from: this.at, isFlow: false };
        do {
            this.at++;
            this.taken(/[ \t]*/y);
            list.items.push(this.isAhead(/\r?\n|#|$/y) ? this.below(column) : this.node(this.column(), column));
        } while (this.next() === column && this.isDash());
        return list;
    }

    private map(column: number): YamlMap {
        const map: YamlMap = { kind: "map", entries: [] };
        do {
            const at = this.at;
            const key = this.taken(KEY).replace(/[ \t]*:$/, "");
            const name = key.startsWith('"') || key.startsWith("'") ? key.slice(1, -1) : key;
            map.entries.push([name, this.value(column, true), at]);
        } while (this.next() === column && this.isKey());
        return map;
    }

    /** One thing: with a name that it goes by elsewhere, in brackets, in quotation marks, on lines of its own, or just so. */
    private value(than: number, isList = false): Yaml {
        this.taken(/[ \t]*/y);
        let name = "";
        for (let sign = this.taken(/[&!][^\s,[\]{}]*[ \t]*/y); sign !== ""; sign = this.taken(/[&!][^\s,[\]{}]*[ \t]*/y)) {
            name = sign.startsWith("&") ? sign.slice(1).trim() : name;
        }
        const its = this.bare(than, isList);
        if (name !== "") {
            this.named.set(name, its);
        }
        return its;
    }
    private bare(than: number, isList: boolean): Yaml {
        if (this.isAhead(/\r?\n|#|$/y)) {
            return this.below(than, isList);
        }
        if (this.isAhead(/[|>]/y)) {
            return this.lines(than);
        }
        const its = this.inBrackets() ?? this.plain(PLAIN);
        if (its.kind === "text" && its.quote === "") {
            // It goes on in the next line where that stands further in.
            for (let from = this.at; ; from = this.at) {
                const column = this.next();
                if (column <= than || this.isKey() || !this.isAhead(PLAIN) || !/^[ \t]*\r?\n[ \t]*$/.test(this.text.slice(from, this.at))) {
                    if (column > than) {
                        throw new Error("a text goes on in a way that is not known here");
                    }
                    this.at = from;
                    break;
                }
                its.text += ` ${this.taken(PLAIN).trimEnd()}`;
            }
        } else if (!this.isAhead(/[ \t]*(?:\r?\n|$|(?<=\s)#)/y)) {
            throw new Error("something comes after it");
        }
        return its;
    }

    private plain(pattern: RegExp): YamlText {
        const from = this.at;
        const text = this.taken(pattern).trimEnd();
        if (text === "") {
            throw new Error("nothing that is known here");
        }
        return { kind: "text", text, from, quote: "" };
    }

    /** What may stand anywhere: another thing's name, a quoted text, or something in brackets. Null where it is none of them. */
    private inBrackets(): Yaml | null {
        const from = this.at;
        const sign = this.text[this.at];
        if (sign === "*") {
            const its = this.named.get(this.taken(/\*[^\s,[\]{}]+/y).slice(1));
            if (its === undefined) {
                throw new Error("a name that stands for nothing");
            }
            return its;
        }
        if (sign === '"') {
            const text = this.taken(DOUBLE).slice(1, -1);
            const unfolded = text.replace(/[ \t]*\r?\n[ \t]*/g, " ").replace(/\\(?:x([0-9a-f]{2})|u([0-9a-f]{4})|([^]))/gi, (_all, x: string, u: string, one: string) => (x ?? u) !== undefined ? String.fromCharCode(parseInt(x ?? u, 16)) : (ESCAPED[one] ?? one));
            return { kind: "text", text: unfolded, from: from + 1, quote: sign };
        }
        if (sign === "'") {
            return { kind: "text", text: this.taken(SINGLE).slice(1, -1).replace(/[ \t]*\r?\n[ \t]*/g, " ").replaceAll("''", "'"), from: from + 1, quote: sign };
        }
        if (sign !== "[" && sign !== "{") {
            return null;
        }
        const ends = sign === "[" ? "]" : "}";
        const items: Yaml[] = [];
        const entries: YamlMap["entries"] = [];
        this.at++;
        this.next();
        const first = this.at;
        while (this.text[this.at] !== ends) {
            const at = this.at;
            const one = this.inBrackets() ?? this.plain(PLAIN_IN_BRACKETS);
            this.next();
            if (this.text[this.at] === ":" && one.kind === "text") {
                this.at++;
                this.next();
                const its = /[,\]}]/.test(this.text[this.at] ?? "") ? this.empty() : (this.inBrackets() ?? this.plain(PLAIN_IN_BRACKETS));
                entries.push([one.text, its, at]);
                items.push({ kind: "map", entries: [[one.text, its, at]] });
            } else {
                entries.push([one.kind === "text" ? one.text : "", this.empty(), at]);
                items.push(one);
            }
            this.next();
            if (this.text[this.at] === ",") {
                this.at++;
                this.next();
            } else if (this.text[this.at] !== ends) {
                throw new Error("brackets that do not end");
            }
        }
        this.at++;
        return sign === "[" ? { kind: "list", items, from: first, isFlow: true } : { kind: "map", entries };
    }

    /** A text on lines of its own: as they are after a |, and as one line after a >. */
    private lines(than: number): YamlText {
        const [, sign, how] = /^([|>])([-+\d]*)/.exec(this.taken(/[|>][-+\d]*[ \t]*(?:#[^\n]*)?\r?\n/y)) ?? [];
        if (sign === undefined || /\d/.test(how)) {
            throw new Error("a text on lines of its own that is not known here");
        }
        const all: string[] = [];
        let [from, depth] = [-1, -1];
        while (this.at < this.text.length) {
            const line = /[^\n]*\n?/y;
            line.lastIndex = this.at;
            const whole = line.exec(this.text)?.[0] ?? "";
            const said = whole.replace(/\r?\n$/, "");
            const column = said.search(/\S/);
            if (column >= 0 && column <= (depth < 0 ? than : depth - 1)) {
                break;
            }
            if (depth < 0 && column >= 0) {
                [depth, from] = [column, this.at + column];
            }
            all.push(column < 0 ? "" : said.slice(depth));
            this.at += whole.length;
        }
        while (all.at(-1) === "") {
            all.pop();
        }
        const text = sign === "|" ? all.join("\n") : all.reduce((before, one) => (before === "" ? one : one === "" || before.endsWith("\n") || /^\s/.test(one) ? `${before}${one === "" ? "\n" : /^\s/.test(one) && !before.endsWith("\n") ? `\n${one}` : one}` : `${before} ${one}`), "");
        return { kind: "text", text: how === "-" || all.length === 0 ? text : `${text}\n`, from: from < 0 ? this.at : from, quote: sign };
    }
}

/** What a file says, or null where it is written in a way that is not known here. */
export function yamlOf(text: string): Yaml | null {
    try {
        return new Reader(text).whole();
    } catch {
        return null;
    }
}

/** What goes with a name, also where that was taken over from another place ("<<"). */
export function under(yaml: Yaml | undefined, ...names: string[]): Yaml | undefined {
    const [name, ...rest] = names;
    if (name === undefined || yaml?.kind !== "map") {
        return name === undefined ? yaml : undefined;
    }
    const own = yaml.entries.filter(([key]) => key === name).at(-1)?.[1];
    const from = yaml.entries.filter(([key]) => key === "<<").flatMap(([, its]) => (its.kind === "list" ? its.items : [its]));
    const its = own ?? from.map((one) => under(one, name)).find((one) => one !== undefined);
    return under(its, ...rest);
}

export const textOf = (yaml: Yaml | undefined): string => (yaml?.kind === "text" ? yaml.text : "");
/** The texts of a list, or the one that stands in its place. */
export const textsOf = (yaml: Yaml | undefined): string[] => (yaml?.kind === "list" ? yaml.items.map(textOf) : yaml === undefined || textOf(yaml) === "" ? [] : [textOf(yaml)]);
/** The names that something goes with. */
export const namesOf = (yaml: Yaml | undefined): string[] => (yaml?.kind === "map" ? yaml.entries.map(([key]) => key) : textsOf(yaml));
