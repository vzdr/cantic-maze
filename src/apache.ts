// What Apache does for one website on this machine, and its settings with the plugin in between (webserver.ts).
//
// Apache itself says which <VirtualHost> a name belongs to, and in which file that begins (apachectl -S). In there "ProxyPass" hands the website over, and "RewriteRule" with [P] does so for what
// goes on as a wire. Both get a group of two in the place of the website: the plugin, and the website itself as the spare for whenever that is not there. Apache can do that by three parts of
// its own that come with it, and that many have not loaded. Those are loaded in the same file then.

import { isSamePlace, type Place, placeSaid } from "./place.js";
import { type Door, editsIn, type Handing, type Not, type Part, patternOf, placeOf, reading, Unreadable, whoseAlready, whoseElse } from "./webserver.js";

/** The parts of Apache that share visitors out among several places, and what file each is in. */
export const PARTS = [["slotmem_shm_module", "mod_slotmem_shm.so"], ["proxy_balancer_module", "mod_proxy_balancer.so"], ["lbmethod_byrequests_module", "mod_lbmethod_byrequests.so"]] as const;

/** One website as Apache names it: by which names it goes, at which door, and where it begins. */
interface Host {
    names: string[];
    door: Door;
    file: string;
    line: number;
}

/** The websites that "apachectl -S" names. */
export function hostsSaid(said: string): Host[] {
    const all: Host[] = [];
    let address = "*";
    const door = (at: string, port: string): Door => ({ host: /^(?:\*|_default_|0\.0\.0\.0|\[::\])$/.test(at) ? "127.0.0.1" : at.replace(/^\[|\]$/g, ""), port: Number(port) || 80, isTls: false, saysWho: false });
    for (const line of said.split("\n")) {
        const [, at, port, rest] = /^(\S+):(\d+|\*)\s+(.+)$/.exec(line) ?? [];
        const [, name = "", file = "", nth = ""] = /^(\S+) \((.+):(\d+)\)$/.exec(rest ?? "") ?? [];
        const [, itsPort = "", itsName = "", itsFile = "", itsLine = ""] = /^\s+port (\d+|\*) namevhost (\S+) \((.+):(\d+)\)$/.exec(line) ?? [];
        const [, alias = ""] = /^\s+(?:wild )?alias (\S+)$/.exec(line) ?? [];
        address = at ?? address;
        if (file !== "") {
            all.push({ names: [name], door: door(at, port), file, line: Number(nth) });
        } else if (itsFile !== "") {
            all.push({ names: [itsName], door: door(address, itsPort), file: itsFile, line: Number(itsLine) });
        } else if (alias !== "") {
            all.at(-1)?.names.push(alias);
        }
    }
    // The first of several at one address is named twice.
    return all.filter((one, nth) => all.findIndex((other) => other.file === one.file && other.line === one.line && other.door.port === one.door.port) === nth).map((one) => ({ ...one, names: one.names.map((name) => name.toLowerCase()) }));
}

/** A line of the settings, and the sections that it is in. */
interface Line extends Part {
    words: string[];
    around: string[][];
}

/** The line that opens a <VirtualHost>. */
function headOf(text: string, file: string, first: number): Part {
    const said = text.split("\n");
    const [before, line] = [said.slice(0, first - 1).join("\n").length + (first > 1 ? 1 : 0), said[first - 1] ?? ""];
    return { file, from: before + line.length - line.trimStart().length, to: before + line.trimEnd().length };
}

/** The lines of a <VirtualHost>, from the one that opens it on. */
function linesOf(text: string, file: string, first: number): Line[] {
    const starts = [0, ...[...text.matchAll(/\n/g)].map(({ index }) => index + 1)];
    const all: Line[] = [];
    let around: string[][] = [];
    for (let nth = first - 1; nth < starts.length; nth++) {
        const from = starts[nth];
        let end = (starts[nth + 1] ?? text.length + 1) - 1;
        while (text[end - 1] === "\\" && nth + 1 < starts.length) {
            nth++;
            end = (starts[nth + 1] ?? text.length + 1) - 1;
        }
        const said = text.slice(from, end);
        const line = said.trim();
        const words = [...line.replace(/\\\n/g, " ").matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g)].map(([whole, one, other]) => one ?? other ?? whole);
        if (line.startsWith("</")) {
            around = around.slice(0, -1);
            if (around.length === 0) {
                return all;
            }
        } else if (line.startsWith("<")) {
            around = [...around, line.slice(1).replace(/>$/, "").split(/\s+/).map((word) => word.replace(/^["']|["']$/g, ""))];
        } else if (line !== "" && !line.startsWith("#")) {
            const starting = from + said.length - said.trimStart().length;
            all.push({ words, file, from: starting, to: starting + line.length, around });
        }
    }
    throw new Unreadable(`${file} is not written as Apache has it`);
}

/** Where a line hands somebody to: a path that it is for, and the place. */
interface Pass {
    line: Line;
    path: string;
    url: string;
}

const isRule = ({ words }: Line): boolean => words[0].toLowerCase() === "rewriterule";

/** Whether a line hands on whatever is asked for. */
const isForAll = ({ line, path }: Pass): boolean => (line.words[0].toLowerCase() === "proxypass" ? path === "/" : /^\^?\/?\??(?:\(?\.\*\)?)?\$?$/.test(path)) && line.around.every(([section]) => /^(?:virtualhost|location|ifmodule)/i.test(section));

/** Where a line hands somebody to, if it does: "ProxyPass" by itself or in a <Location>, and "RewriteRule" with [P]. What is held back from that with a ! is handed to nobody. */
function passesOf(line: Line): Pass[] {
    const [name, first = "", second = "", flags = ""] = line.words;
    const location = line.around.find(([section]) => /^location/i.test(section))?.at(-1);
    const [path, url] = location === undefined || isRule(line) ? [first, second] : [location, first];
    const isPass = /^proxypass(?:match)?$/i.test(name) || (isRule(line) && /^\[(?:.*,)?\s*(?:P|proxy)\s*(?:,.*)?\]$/.test(flags));
    return isPass && url !== "!" ? [{ line, path, url }] : [];
}

/** The place in an address that a line hands somebody to. It may be a file of the machine's: unix:/run/shop.sock|http://localhost/ */
function placeIn(url: string): Place | null {
    const [, socket, scheme = "", at = ""] = /^(?:(unix:[^|]+)\|)?(https?|wss?):\/\/([^/$]+)/i.exec(url) ?? [];
    return at === "" || /\$\{|%\{/.test(url) ? null : placeOf(/^(?:https|wss)$/i.test(scheme) ? "https" : "http", socket ?? at);
}

/** The place in an address, without what comes after it. */
const PLACE = /^(?:unix:[^|]+\|)?(?:https?|wss?):\/\/[^/$]+/i;
const isWire = (url: string): boolean => /^(?:unix:[^|]+\|)?wss?:/i.test(url);
/** The plugin's own place, for whoever is handed over that way. */
const ofOurs = (url: string, port: number): string => `${isWire(url) ? "ws" : "http"}://127.0.0.1:${port}`;
/** What a line says of the place behind its address: timeout=60, keepalive=On. */
const SAID_OF_PLACE = /\s+[a-z]+=(?:"[^"]*"|\S+)/gi;
const saidOfPlace = ({ line, url }: Pass): string[] => (isRule(line) ? [] : line.words.slice(line.words.indexOf(url) + 1).filter((word) => /^[a-z]+=/i.test(word)));

/** The plugin and the website, for all lines that say the same of the place. */
interface Group {
    /** Apache takes no name for it that has an underscore in it. */
    name: string;
    said: string[];
    passes: Pass[];
}

/** So many seconds Apache waits for an answer where nothing else is said. */
const WAITS = 60;

/** What counts for a rule. It can say nothing of the place itself, and goes by the line for all that it hands over. Of lines for some of that it only takes that an answer may take longer. */
function saidForRule({ url }: Pass, lines: Pass[]): string[] {
    const fixed = (its: string): string => its.replace(/\$[^]*$/, "").replace(/\/$/, "");
    const [whole] = lines.filter((line) => fixed(url).startsWith(fixed(line.url))).sort((one, another) => another.url.length - one.url.length);
    if (whole !== undefined) {
        return saidOfPlace(whole);
    }
    const longest = Math.max(WAITS, ...lines.flatMap(saidOfPlace).map((word) => Number(/^timeout=(\d+)$/i.exec(word)?.[1] ?? 0)));
    return longest > WAITS ? [`timeout=${longest}`] : [];
}

/** The groups that a website's lines need. What one says of the place, such as how long to wait for it, counts for that line alone. */
function groupsOf(its: Pass[], port: number): Group[] {
    return [false, true].flatMap((isOfWires) => {
        const all = its.filter(({ url }) => isWire(url) === isOfWires);
        const lines = all.filter(({ line }) => !isRule(line));
        const saidFor = (pass: Pass): string[] => (isRule(pass.line) ? saidForRule(pass, lines) : saidOfPlace(pass));
        const kinds = [...new Set(all.map((pass) => saidFor(pass).join(" ")))];
        return kinds.map((kind, nth) => {
            const passes = all.filter((pass) => saidFor(pass).join(" ") === kind);
            return { name: `balancer://cantic-maze-${port}${isOfWires ? "-wire" : ""}${nth === 0 ? "" : `-${nth + 1}`}`, said: saidFor(passes[0]), passes };
        });
    });
}

/** Whether a section only lets everybody in, or says nothing: it is no loss where that does not count any more. */
function onlyOpens(inner: string[]): boolean {
    const said = inner.filter((line) => line !== "" && !line.startsWith("#"));
    const [opens, order] = [/^(?:require\s+all\s+granted|allow\s+from\s+all)$/i, /^order\s+\S+$/i];
    return said.length === 0 || (said.some((line) => opens.test(line)) && said.every((line) => opens.test(line) || order.test(line)));
}

/** Whether something that is said for some of the addresses which Apache hands visitors to is said for a place, and not for a group as well. */
function isOnlyFor(address: string, isPattern: boolean, place: string): boolean {
    if (isPattern) {
        const pattern = patternOf(address, false);
        return pattern === null || !(pattern.test("balancer://cantic-maze-1/") || /^\^?\(?(?:fcgi|scgi|uwsgi|ajp|ftp|balancer):/i.test(address));
    }
    const [head, its] = [address.replace(/[*?[][^]*$/, "").toLowerCase(), place.toLowerCase()];
    return address !== "*" && (`${head}/`.startsWith(`${its}/`) || its.startsWith(head));
}

/**
 * What Apache is told for one of those places by its address, as who may go there (<Proxy "http://127.0.0.1:3000/*">) or how long to wait for it (ProxySet). None of that would count any more for whoever is
 * handed to a group of two. "" where it is told nothing of the kind. In the <VirtualHost> of another website it is no matter.
 */
function toldOf(places: string[], text: string, isTheirs: (line: number) => boolean): string {
    const lines = text.split("\n").map((line) => line.trim());
    let isSkipped = false;
    return (
        lines.find((line, nth) => {
            if (/^<\/?VirtualHost\b/i.test(line)) {
                isSkipped = !line.startsWith("</") && isTheirs(nth + 1);
            }
            const [section, isMatch, isPattern, of = ""] = /^<Proxy(Match)?\s+(~\s*)?["']?(.+?)["']?\s*>$/i.exec(line) ?? [];
            const address = section === undefined ? /^ProxySet\s+["']?([^\s"'=]+:\/\/[^\s"']+)/i.exec(line)?.[1] : of;
            if (isSkipped || address === undefined || !places.some((place) => isOnlyFor(address, (isMatch ?? isPattern) !== undefined, place))) {
                return false;
            }
            return section === undefined || !onlyOpens(lines.slice(nth + 1, lines.findIndex((one, at) => at > nth && /^<\/Proxy/i.test(one))));
        }) ?? ""
    );
}

export interface ApacheFiles {
    /** What "apachectl -S" says. */
    said: string;
    /** All that it has read. */
    files: string[];
    read: (file: string) => string | null;
    /** Where a part of Apache lies that is not loaded, or only by ours. "" where it is, and null where there is no such part. */
    part: (name: string, file: string) => string | null;
}

/** What Apache does for the website at a host, and at a port where that is not 0. */
export const apacheFor = (files: ApacheFiles, host: string, port = 0): Handing | Not => reading(() => find(files, host.toLowerCase(), port));

/** Whether a name in the settings means a host. It may have stars in it. */
const isMeant = (name: string, host: string): boolean => name === host || (/[*?]/.test(name) && patternOf(`^${name.replace(/[*?]|[^\w]/g, (one) => (one === "*" ? ".*" : one === "?" ? "." : `\\${one}`))}$`, true)?.test(host) === true);

function find({ said, files, read, part }: ApacheFiles, host: string, atPort: number): Handing | Not {
    const texts = new Map<string, string>();
    const textOf = (file: string): string => {
        const text = texts.get(file) ?? read(file);
        if (text === null) {
            throw new Unreadable(`${file} cannot be read`);
        }
        texts.set(file, text);
        return text;
    };
    /** A website with what stands in its file: where it is alone at its door, Apache names no more than its first name. */
    const whole = (one: Host) => {
        const lines = linesOf(textOf(one.file), one.file, one.line);
        const says = (name: string): Line[] => lines.filter(({ words }) => words[0].toLowerCase() === name);
        const isNamed = says("servername").length > 0;
        return { ...one, head: headOf(textOf(one.file), one.file, one.line), lines, says, isNamed, names: [...one.names, ...says("serveralias").flatMap(({ words }) => words.slice(1))].map((name) => name.toLowerCase()), door: { ...one.door, isTls: says("sslengine").some(({ words }) => words[1]?.toLowerCase() === "on") || says("sslcertificatefile").length > 0 } };
    };
    /** The same where that can be read. What stands elsewhere, as in a macro, is no matter as long as it is another website's. */
    const all = hostsSaid(said).filter(({ door }) => atPort === 0 || door.port === atPort).flatMap((one) => {
        try {
            return [whole(one)];
        } catch (error) {
            if (one.names.some((name) => isMeant(name, host))) {
                throw error;
            }
            return [];
        }
    });
    const named = all.filter(({ names }) => names.some((name) => isMeant(name, host)));
    // Whoever asks for a name that nobody has gets the first website at a door. It is this one where it says nothing of whose it is.
    const first = all.filter((one, nth) => all.findIndex(({ door }) => door.port === one.door.port && door.host === one.door.host) === nth && !one.isNamed);
    const chosen = (named.length > 0 ? named : first).map((one) => ({ ...one, passes: one.lines.flatMap(passesOf) })).sort((one, another) => Number(another.door.isTls) - Number(one.door.isTls));
    const over = chosen.flatMap(({ passes }) => passes).find((pass) => isForAll(pass) && !/^wss?:/i.test(pass.url));
    if (named.length === 0 && over === undefined) {
        return { whyNot: `Apache knows no website by the name ${host}`, isUnknown: true, names: [...new Set([...hostsSaid(said), ...all].flatMap(({ names }) => names).filter((name) => /\.[a-z]{2,}$/.test(name)))] };
    }
    const passes = chosen.flatMap((one) => one.passes.map((pass) => ({ ...pass, of: one })));
    const says = (name: string): Line[] => chosen.flatMap((one) => one.says(name));
    if (over === undefined) {
        const root = says("documentroot")[0]?.words[1] ?? "";
        const brought = chosen.flatMap(({ lines }) => lines).find(({ words }) => /^(?:include|includeoptional|use)$/i.test(words[0]) && !/letsencrypt|ssl/i.test(words[1] ?? ""));
        return passes.length > 0
            ? { whyNot: `Apache answers for most of it by itself, and hands only some addresses over (${passes[0].path})`, root }
            : brought !== undefined
              ? { whyNot: `what Apache does for it stands elsewhere (${brought.words.join(" ")})`, root }
              : says("wsgiscriptalias").length + says("passengerapproot").length > 0
                ? { whyNot: "it runs inside of Apache, and is handed over to nobody", root }
                : { whyNot: "Apache answers for it by itself, as it does for PHP and for files", root, isPhp: true };
    }
    const already = whoseAlready(textOf(over.line.file), over.line);
    if (already !== "") {
        return { whyNot: already };
    }
    const place = placeIn(over.url);
    if (place === null) {
        return { whyNot: `where Apache hands it to is no place that is known here (${over.url})` };
    }
    const here = passes.filter(({ url }) => isSamePlace(placeIn(url), place));
    const elses = [...new Set(here.map(({ line }) => line.file))].map((file) => whoseElse(file, textOf(file))).find((why) => why !== "");
    if (elses !== undefined) {
        return { whyNot: elses };
    }
    const places = [...new Set(here.flatMap(({ url }) => [PLACE.exec(url)?.[0] ?? url, (PLACE.exec(url)?.[0] ?? url).replace(/^unix:[^|]+\|/i, "")]))];
    const told = files.map((file) => toldOf(places, read(file) ?? "", (line) => !chosen.some((one) => one.file === file && one.line === line))).find((line) => line !== "");
    if (told !== undefined) {
        return { whyNot: `Apache has rules of its own for that address (${told}), and with Cantic Maze in between they might no longer count` };
    }
    if (says("cacheenable").length > 0) {
        return { whyNot: "Apache keeps its pages for everybody (CacheEnable), and might show them what is only meant for somebody who is locked out" };
    }
    if (says("proxyaddheaders").some(({ words }) => words[1]?.toLowerCase() === "off")) {
        return { whyNot: "Apache does not say who its visitors are (ProxyAddHeaders Off), and the plugin would take all of them for one" };
    }
    const parts = PARTS.map(([name, file]) => ({ name, file, at: part(name, file) }));
    const lacks = parts.find(({ at }) => at === null);
    if (lacks !== undefined) {
        return { whyNot: `this Apache lacks a part that it needs to send visitors on by itself whenever Cantic Maze is not there (${lacks.file})` };
    }

    return {
        place: placeSaid(place),
        doors: chosen.filter((one) => here.some((pass) => pass.of === one)).map(({ door }) => door),
        beside: [...new Set(passes.filter((one) => !here.includes(one)).map(({ path, url }) => `${path} goes to ${url}`))],
        saysWhere: [],
        user: "",
        // Apache calls a website by the address that it hands it over to, unless it is told to keep the name (ProxyPreserveHost).
        called: /^(?:unix:[^|]+\|)?https?:\/\/([^/$]+)/i.exec(over.url)?.[1].replace(/:80$/, "") ?? "",
        withMaze(port, name) {
            const edits = editsIn(textOf, name);
            const raw = ({ file, from, to }: Part): string => textOf(file).slice(from, to);
            const toLoad = parts.filter(({ at }) => at !== "");
            for (const one of chosen) {
                const its = here.filter(({ of }) => of === one);
                const groups = groupsOf(its, port);
                if (groups.length === 0) {
                    continue;
                }
                if (toLoad.length > 0) {
                    edits.add(one.head, toLoad.flatMap(({ name: module, at }) => [`<IfModule !${module}>`, `    LoadModule ${module} ${at}`, "</IfModule>"]));
                }
                const lines = groups.flatMap(({ name: group, said: all_, passes: [{ url }] }) => {
                    // What is said of the place goes for both. It stands behind the address, and Apache would take it for something else at a group.
                    const more = all_.filter((word) => !/^(?:retry|status)=/i.test(word));
                    const retry = all_.find((word) => /^retry=/i.test(word)) ?? "retry=1";
                    return [`<Proxy ${group}>`, `    BalancerMember ${[ofOurs(url, port), ...more, "retry=1"].join(" ")}`, `    BalancerMember ${[PLACE.exec(url)?.[0], ...more, retry, "status=+H"].join(" ")}`, "</Proxy>"];
                });
                edits.add({ file: one.file, from: one.head.to }, ["# It looks at every visitor first. Whenever it is not there, Apache sends them straight to your website.", ...lines], "    ");
                for (const { name: group, passes: all_ } of groups) {
                    for (const { line, url } of all_) {
                        const at = raw(line).indexOf(url);
                        const [ahead, behind] = [raw(line).slice(0, at), raw(line).slice(at + url.length)];
                        edits.instead(line, [`${ahead}${url.replace(PLACE, group)}${isRule(line) ? behind : behind.replace(SAID_OF_PLACE, "")}`]);
                    }
                }
            }
            // Where the website sends somebody to its own place, Apache puts the website's address there. What the plugin says may name its own.
            for (const line of says("proxypassreverse")) {
                const url = line.words.at(-1) ?? "";
                if (isSamePlace(placeIn(url), place)) {
                    edits.instead(line, [raw(line), raw(line).replace(url, url.replace(PLACE, ofOurs(url, port)))]);
                }
            }
            return edits.done();
        },
    };
}
