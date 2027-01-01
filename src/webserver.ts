// What a web server on a Linux server does for one website there: at which doors its visitors come in, and where it hands them to. nginx.ts, caddy.ts and apache.ts read
// that out of its settings, each in its own way, and give the same settings with the plugin in between. server.ts puts them in place.
//
// Whatever is put into somebody's file stands between two remarks, with what stood there before in the first of them. So everybody sees what it is and for which website, and it
// can be taken out again whatever else was changed in that file since.

import { isSamePlace, type Place, placeFrom } from "./place.js";

/** Where a web server listens for a website's visitors, as this machine itself can knock there. */
export interface Door {
    host: string;
    port: number;
    isTls: boolean;
    /** Whether somebody in front of this machine speaks HTTPS with the visitors, a balancer say, and tells the website so. */
    isBehindTls?: boolean;
    /** Whether whoever stands in front of it says first who the visitor is, before a word of HTTP (the PROXY protocol). */
    saysWho: boolean;
}

/** A website that its web server hands on to a program which speaks HTTP. */
export interface Handing {
    /** Where the website listens, as keep.ts is told it. */
    place: string;
    /** The one that speaks HTTPS comes first. */
    doors: Door[];
    /** What of the website the same web server gives to somebody else, and the plugin never sees: "/api/ goes to http://127.0.0.1:8000". */
    beside: string[];
    /** The files that say where the website listens without being changed, as a group of servers does in nginx that others go to as well. */
    saysWhere: string[];
    /** Whom the web server's own work is done as, where its settings say so. */
    user: string;
    /** What the website is to hear as its name from a web server that calls it by the place where it asks. "" where the settings see to that. */
    called: string;
    /**
     * Whether it sends nobody to a place for a moment that has just hung up on it. There the plugin has an answer for everything: whoever knows an address at which the website hangs
     * up could have everybody go past the plugin with that.
     */
    leavesOut?: boolean;
    /** What its files say with the plugin in between, which listens at a port of this machine. name is by what the owner knows the website. Whenever nobody listens there, visitors go straight to the website. */
    withMaze: (port: number, name: string) => Map<string, string>;
}

/** Why nothing can be put in between, in words that go on after "because". */
export interface Not {
    whyNot: string;
    /** Whether this web server knows of no such website, and by which names it knows others. */
    isUnknown?: boolean;
    names?: string[];
    /** The folder that the website is in, where it is in PHP or only files. */
    root?: string;
    isPhp?: boolean;
    isFiles?: boolean;
}

/** What everything of ours is called on a machine that is there for a website. */
export const ownName = (name: string): string => `cantic-maze-${name.replace(":", "_")}`;
/** The folder in which a sign lies for as long as the plugin lets visitors in (front.ts). systemd makes it, and takes it away with the service. */
export const signOf = (name: string): { folder: string; file: string } => ({ folder: `/run/${ownName(name)}`, file: "here" });

export const isNot = (one: object): one is Not => "whyNot" in one;

/** Something in the settings that is not read here. */
export class Unreadable extends Error {}

/** What a reader found, or that it met something which it does not read. */
export function reading(read: () => Handing | Not): Handing | Not {
    try {
        return read();
    } catch (error) {
        if (error instanceof Unreadable) {
            return { whyNot: error.message };
        }
        throw error;
    }
}

/** Where a website listens by the words of a web server, such as "127.0.0.1:3000" or "unix:/run/shop.sock". Null where that is no such place. */
export function placeOf(scheme: string, at: string): Place | null {
    return placeFrom(at.startsWith("unix:") ? at : `${scheme}://${at}`);
}

/** A pattern as a regular expression in JavaScript. Web servers write a few things otherwise. Null where it is none that is known here. */
export function patternOf(said: string, isEveryCase: boolean): RegExp | null {
    const isAnyCase = isEveryCase || said.startsWith("(?i)");
    try {
        return new RegExp(said.replace(/^\(\?i\)/, "").replace(/\(\?P</g, "(?<"), isAnyCase ? "i" : "");
    } catch {
        return null;
    }
}

/** Who writes such files besides their owner. What says so of a single line, as Certbot does, is no matter. */
const SAYS_SO = /^[ \t]*#.*(?:\bdo not (?:edit|modify|change)\b|\bdon'?t (?:edit|modify|change)\b|\bauto(?:matically)?[- ]?generated\b|\bgenerated (?:by|automatically)\b|\b(?:ansible|puppet|chef|salt)[- ]managed\b|\bmanaged by (?!certbot)|\bwill be overwritten\b|\bchanges .{0,40}\blost\b).*$/im;
/** The same by where a file lies: with Plesk, cPanel, Hestia, RunCloud and Dokku. */
const LIES_WITH = /^\/(?:var\/www\/vhosts\/system|etc\/nginx\/conf\.d\/users|etc\/nginx-rc|etc\/apache2\/conf\.d\/userdata|home\/[^/]+\/conf\/web|home\/dokku)\//;

/** Why a file is not changed: another program writes it, and would undo that. "" where nothing says so. */
export function whoseElse(file: string, text: string): string {
    const said = SAYS_SO.exec(text)?.[0].replace(/^[\s#]+/, "").trim() ?? "";
    return LIES_WITH.test(file) || said !== "" ? `another program writes ${file}${said === "" ? "" : ` ("${said.slice(0, 120)}")`}, and would undo whatever is changed there` : "";
}

// ---- What is put into somebody's file.

const begins = (name: string): string => `# Cantic Maze for ${name} begins.`;
const ends = (name: string): string => `# Cantic Maze for ${name} ends.`;
/** So many lines are between the two at the most. If the second one is missing, nothing after that is taken for ours. */
const MOST_LINES = 60;

/** A part of a file, from its first letter to behind its last. */
export interface Part {
    file: string;
    from: number;
    to: number;
}

export interface Edits {
    /** Lines in the place of a part of a file. What stood there is kept in the remark above them. */
    instead(part: Part, lines: string[]): void;
    /** Lines of our own before something, as far from the edge as that is, or by so much further in. */
    add(at: Pick<Part, "file" | "from">, lines: string[], further?: string): void;
    /** What every file says that is changed by this. */
    done(): Map<string, string>;
}

export function editsIn(textOf: (file: string) => string, name: string): Edits {
    const all = new Map<string, Part & { text: string }>();
    /** What stands before something on its line, and whether that is nothing but space. */
    const before = ({ file, from }: Pick<Part, "file" | "from">) => {
        const line = textOf(file).slice(textOf(file).lastIndexOf("\n", from - 1) + 1, from);
        return { edge: /^[ \t]*/.exec(line)?.[0] ?? "", isFirst: line.trim() === "" };
    };
    return {
        instead({ file, from, to }, lines) {
            const { edge, isFirst } = before({ file, from });
            const text = textOf(file);
            const isLast = /^[ \t]*(?:\n|$)/.test(text.slice(to));
            const said = [`${begins(name)} Before: ${text.slice(from, to).replace(/\s*\\?\n\s*/g, " ")}`, ...lines, ends(name)];
            all.set(`${file}:${from}`, { file, from, to, text: `${isFirst ? "" : `\n${edge}`}${said.join(`\n${edge}`)}${isLast ? "" : `\n${edge}`}` });
        },
        add({ file, from }, lines, further = "") {
            const { edge, isFirst } = before({ file, from });
            const said = [begins(name), ...lines, ends(name)].join(`\n${edge}${further}`);
            // Right behind a { the rest of that line goes on after it.
            all.set(`${file}:${from}`, { file, from, to: from, text: isFirst ? `${said}\n${edge}` : `\n${edge}${further}${said}` });
        },
        done() {
            const texts = new Map<string, string>();
            for (const { file } of all.values()) {
                const text = textOf(file);
                let [said, at] = ["", 0];
                for (const edit of [...all.values()].filter((one) => one.file === file).sort((one, another) => one.from - another.from)) {
                    said += text.slice(at, edit.from) + edit.text;
                    at = edit.to;
                }
                texts.set(file, said + text.slice(at));
            }
            return texts;
        },
    };
}

/** What stands in a file for a website: what was there before, and what its web server is told instead. Remarks and space are no matter. */
function standsIn(text: string, name: string): { before: string[]; told: string[] } {
    const lines = text.split("\n").map((line) => line.trim().replace(/\s+/g, " "));
    const parts = lines.flatMap((line, at) => {
        const end = line.startsWith(begins(name)) ? lines.indexOf(ends(name), at) : -1;
        return end < 0 ? [] : [{ before: line.slice(begins(name).length + " Before: ".length), told: lines.slice(at + 1, end).filter((one) => one !== "" && !one.startsWith("#")) }];
    });
    return { before: parts.map(({ before }) => before), told: parts.flatMap(({ told }) => told) };
}

// ---- A website that listens elsewhere since. Whoever starts a new version at another port writes that over the old one wherever they find it: in all of ours, in the remark alone, in the line that
// counts, or in a group of servers that nginx has for several websites.

/** What names a place in a line, by the words of all three web servers: 127.0.0.1:3000, :3000, [::1]:3000, unix:/run/shop.sock or unix//run/shop.sock. */
const NAMED = /(?<![\w.:\]-])(?:unix[:/]\/[^\s;|:"'{}]+|(?:\[[\da-f:]+\]|[\w.-]*):\d{1,5}(?![\w.:-]))/gi;
const placeNamed = (said: string): Place | null => placeOf("http", said.replace(/^unix\/+/, "unix:/").replace(/^:/, "localhost:"));
const isAt = (place: Place | null) => (said: string): boolean => isSamePlace(placeNamed(said), place);
/** What hands visitors on by HTTP, by the words of all three, and where to. */
const HANDS_ON = new RegExp(`^(?:proxy_pass|server|reverse_proxy|to|ProxyPass(?:Match)?|RewriteRule)\\s(?:.*?(?:\\s|\\b(?:http|ws)://))??["']?(${NAMED.source})`, "i");
/** The lines of ours that say where they go whenever the plugin is not there. */
const COUNTS = /^(?:server|vars|reverse_proxy|BalancerMember)\s/;

/** Where a line hands visitors to. It may name a group of servers, which stands somewhere in the rest. */
function handedTo(line: string, rest: string): string[] {
    const [, group] = /^proxy_pass http:\/\/([\w.-]+)(?=[/;$])/.exec(line) ?? [];
    const servers = group === undefined ? [line] : (new RegExp(`(?:^|[\\s;}])upstream\\s+${group.replaceAll(".", "\\.")}\\s*\\{([^}]*)\\}`).exec(rest)?.[1] ?? "").split(";").map((one) => one.trim());
    const said = servers.map((one) => HANDS_ON.exec(one)?.[1]).find((one) => one !== undefined);
    return said === undefined ? [] : [said];
}

/** Every place that ours names for a website. What comes back once it is out again is what its owner has written. The lines that count are our own, and lead there whenever the plugin is not there. */
export interface Named {
    comesBack: string[];
    counts: string[];
}
/** The same by all the files that say something of it. port is the plugin's own. */
export function namedIn(texts: string[], name: string, port: number): Named {
    const parts = texts.map((text) => standsIn(text, name));
    const rest = texts.map((text) => takenOut(text, name).text.replace(/#.*$/gm, "")).join("\n");
    const isTheirs = (one: string): boolean => !isAt(placeFrom(`127.0.0.1:${port}`))(one);
    return {
        comesBack: parts.flatMap(({ before }) => before).flatMap((line) => handedTo(line, rest)).filter(isTheirs),
        counts: parts.flatMap(({ told }) => told).filter((line) => COUNTS.test(line)).flatMap((line) => line.match(NAMED) ?? []).filter(isTheirs),
    };
}
/** Whether a place is among them. */
export const isNamed = (place: Place, all: string[]): boolean => all.some(isAt(place));

/** The one place that each of the two names. Null where that is none, or more than one: a part of the website may have a server of its own by now, and nobody can say here where the rest of it is then. */
export type Before = Record<keyof Named, Place | null>;
const oneOf = (all: string[]): Place | null => {
    const first = placeNamed(all[0] ?? "");
    return all.every(isAt(first)) ? first : null;
};
/** What they name now, for whoever looks again later. */
export const nowBefore = (now: Named, before: Before): Before => ({ comesBack: oneOf(now.comesBack) ?? before.comesBack, counts: oneOf(now.counts) ?? before.counts });

/** Where a website has gone since they named something else. Null where that is nowhere. What its owner has written goes before our own lines, and those only count where that is as it was. */
export function goneTo(now: Named, before: Before): Place | null {
    const [comesBack, counts] = [oneOf(now.comesBack), oneOf(now.counts)];
    const isElsewhere = (one: Place | null, than: Place | null): boolean => one !== null && !isSamePlace(one, than);
    return isElsewhere(comesBack, before.comesBack) ? comesBack : now.comesBack.every(isAt(before.comesBack)) && isElsewhere(counts, before.counts) ? counts : null;
}

/** Where a website listens by now, as somebody has written it into its web server's files. */
export interface Moved {
    to: Place;
    /** The same as it is written there. */
    said: string;
    /** Where it listened before: at a place that is still named there, if there is one. */
    was: Place;
    /** Whether that is what comes back once ours is out again. Else it only stands in the lines that count. */
    comesBack: boolean;
    /** Whether there is. Then visitors go to one of the two by the plugin, and to the other one whenever that is not there. */
    isHalf: boolean;
}

/** The same by all the files that say something of it. Null where it is where it was when ours was put in. at is where it is by now, for whoever knows that: the files do not say what was written into them last. */
export function movedTo(texts: string[], name: string, was: Place | null, port: number, at: Place | null = null): Moved | null {
    const now = namedIn(texts, name, port);
    const all = [...now.comesBack, ...now.counts];
    const [back, counts] = [oneOf(now.comesBack), oneOf(now.counts)];
    const to = at !== null && [back, counts].some((one) => isSamePlace(one, at)) ? at : goneTo(now, { comesBack: was, counts: was });
    const said = all.find(isAt(to));
    const left = [back, counts, was].find((one) => one !== null && !isSamePlace(one, to) && isNamed(one, all)) ?? null;
    if (to === null || said === undefined || was === null || (isSamePlace(to, was) && left === null)) {
        return null;
    }
    const comesBack = isSamePlace(back, to);
    // What only stands in the lines that count is to be written into the remark as well, over the one place that stands there. A file has no port to go there in its place, nor the other way round.
    const isPossible = comesBack || (now.comesBack.every(isAt(back)) && (back === null || (to.socketPath === undefined) === (back.socketPath === undefined)));
    return isPossible ? { to, said, was: left ?? was, comesBack, isHalf: left !== null } : null;
}

/** What somebody has written since into what was put there (after), and would be lost with it. One of these places in the place of another is no such thing: that is where the website has listened, and the plugin. */
export function writtenSince(now: string, after: string, name: string, places: (Place | null)[]): string[] {
    const [its, ours] = [now, after].map((text) => standsIn(text, name).told);
    const [plain, named] = [(line: string): string => line.replace(NAMED, "\0"), (line: string): string[] => line.match(NAMED) ?? []];
    const isKnown = (one: string): boolean => places.some((place) => isAt(place)(one));
    const isOurs = (line: string, one: string): boolean => plain(line) === plain(one) && named(one).every((place, nth) => place === named(line)[nth] || (isKnown(place) && isKnown(named(line)[nth])));
    return its.filter((line) => !ours.some((one) => isOurs(line, one)));
}

/** A file without what was put into it for a website. isWhole is false where something of that is left, because somebody has changed the remarks around it. What comes back names the place that it has moved to. */
export function takenOut(text: string, name: string, moved: Moved | null = null): { text: string; isWhole: boolean } {
    const [first, last] = [begins(name), ends(name)];
    const lines = text.split("\n");
    const left: string[] = [];
    let isWhole = true;
    for (let at = 0; at < lines.length; at++) {
        const line = lines[at].trim();
        const rest = lines.slice(at + 1, at + 1 + MOST_LINES).map((one) => one.trim());
        const [end, next] = [rest.indexOf(last), rest.findIndex((one) => one.startsWith(first))];
        if (!line.startsWith(first)) {
            // One that ends something without a beginning: what stands before it is ours, and nobody can say from where on.
            isWhole &&= line !== last;
            left.push(lines[at]);
        } else if (end < 0 || (next >= 0 && next < end)) {
            isWhole = false;
            left.push(lines[at]);
        } else {
            const said = line.slice(first.length + " Before: ".length);
            const was = moved === null || moved.comesBack ? said : said.replace(NAMED, (one) => (isAt(moved.was)(one) ? moved.said : one));
            left.push(...(was === "" ? [] : [`${lines[at].slice(0, lines[at].indexOf(first))}${was}`]));
            at += end + 1;
        }
    }
    return { text: left.join("\n"), isWhole };
}

/** Whether something in a file was put there for a website. */
export const isIn = (text: string, name: string): boolean => text.includes(begins(name));

/** A file without anything of ours, for whichever website that is. */
export const withoutOurs = (text: string): string => [...new Set([...text.matchAll(/# Cantic Maze for (\S+) begins\./g)].map(([, name]) => name))].reduce((left, name) => takenOut(left, name).text, text);

/** Which line of a file it is, once what was put into it for a website is out again: a web server counts them all. */
export function lineWithout(text: string, line: number, name: string): number {
    const mark = "\0";
    return takenOut([...text.split("\n").slice(0, line - 1), mark].join("\n"), name).text.split("\n").indexOf(mark) + 1;
}

/** Why the plugin is not put in where it stands for another website already: the last remark above a line tells. "" where there is none. */
export function whoseAlready(text: string, { from }: Pick<Part, "from">): string {
    const above = text.slice(0, from).split("\n").slice(-MOST_LINES).reverse();
    const [, name = "", word = ""] = above.map((line) => /^\s*# Cantic Maze for (\S+) (begins|ends)\./.exec(line)).find((said) => said !== null) ?? [];
    return word === "begins" ? `Cantic Maze stands in front of it already, for ${name}` : "";
}
