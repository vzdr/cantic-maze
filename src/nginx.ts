// What nginx does for one website on this machine, and its settings with the plugin in between (webserver.ts).
//
// The settings are read the way nginx reads them: every file with what it includes, and for an address the server { } and the location { } that nginx would choose. Then as
// little as possible is changed. Where the website is handed over, the plugin comes first, and the website itself comes in at once whenever the plugin is not there: that is
// what nginx has "backup" for. Whatever nginx does by itself, such as files and what they are kept for, stays as it is. This changes no file; it gives what they would say.

import * as path from "node:path";

import { isSamePlace, placeSaid } from "./place.js";
import { type Door, editsIn, type Handing, type Not, type Part, patternOf, placeOf, reading, Unreadable, whoseAlready, whoseElse } from "./webserver.js";

/** One setting: a line, or a block of them. */
interface Said extends Part {
    name: string;
    args: string[];
    /** What is in its block, with what is included there, and where that begins in the file. */
    inner?: Said[];
    opens?: number;
}

/** The settings in one file, one after the other. */
function saidIn(text: string, file: string): Said[] {
    let at = 0;
    const word = (): string => {
        const quote = text[at];
        let said = "";
        if (quote === '"' || quote === "'") {
            for (at++; at < text.length && text[at] !== quote; at++) {
                // Before anything but a quote or itself a backslash is a letter like others, as in a pattern.
                at += text[at] === "\\" && ['"', "'", "\\"].includes(text[at + 1]) ? 1 : 0;
                said += text[at];
            }
            at++;
            return said;
        }
        // A name may stand in brackets: ${name}.
        for (; at < text.length && !/[\s;]/.test(text[at]) && (text[at] !== "{" || text[at - 1] === "$"); at++) {
            said += text[at] === "\\" && at + 1 < text.length ? text[at++] + text[at] : text[at];
        }
        return said;
    };
    const block = (isInside: boolean): Said[] => {
        const all: Said[] = [];
        let [words, from]: [string[], number] = [[], 0];
        for (;;) {
            while (at < text.length && /\s/.test(text[at])) {
                at++;
            }
            const one = text[at];
            if (one === undefined || one === "}") {
                if (words.length > 0 || (one === undefined) === isInside) {
                    throw new Unreadable(`${file} is not written as nginx has it`);
                }
                at++;
                return all;
            }
            if (one === "#") {
                const end = text.indexOf("\n", at);
                at = end < 0 ? text.length : end;
            } else if (one === ";") {
                at++;
                if (words.length > 0) {
                    all.push({ name: words[0], args: words.slice(1), file, from, to: at });
                }
                words = [];
            } else if (one === "{") {
                const opens = ++at;
                const [name = "", ...args] = words;
                if (name.endsWith("_by_lua_block")) {
                    throw new Unreadable(`${file} has a program of its own in it (${name})`);
                }
                words = [];
                const inner = block(true);
                all.push({ name, args, file, from, to: at, inner, opens });
            } else {
                from = words.length === 0 ? at : from;
                words.push(word());
            }
        }
    };
    return block(false);
}

/** Which files an "include" means, among those that nginx has read, and in the order in which nginx takes them. */
function included(pattern: string, main: string, files: string[]): string[] {
    const whole = path.posix.resolve(path.posix.dirname(main), pattern);
    if (!/[*?[]/.test(whole)) {
        return files.includes(whole) ? [whole] : [];
    }
    const meant = new RegExp(`^${whole.replace(/\[!?[^\]/]+\]|[*?]|[^\w/]/g, (one) => (one === "*" ? "[^/]*" : one === "?" ? "[^/]" : one.length > 1 ? one.replace("[!", "[^") : `\\${one}`))}$`);
    // One that begins with a dot is only meant where the pattern begins with one.
    return files.filter((one) => meant.test(one) && (!path.posix.basename(one).startsWith(".") || path.posix.basename(whole).startsWith("."))).sort();
}

const each = (all: Said[], name: string): Said[] => all.filter((one) => one.name === name);
const lastOf = (all: Said[], name: string): Said | undefined => each(all, name).at(-1);
/** What a setting says last, as the name of a location or the fallback of "try_files". */
const endOf = ({ args }: Said): string => args.at(-1) ?? "";

/** One server { }: by which names it goes, and at which doors it is asked. */
interface Block {
    its: Said;
    inner: Said[];
    names: string[];
    doors: { key: string; isDefault: boolean; door: Door }[];
}

/** Where a "listen" has nginx listen. Null where nobody comes in over the network with HTTP as it was. */
function doorOf([at = "80", ...rest]: string[], isSecure: boolean): Block["doors"][number] | null {
    if (at.startsWith("unix:") || rest.includes("quic")) {
        return null;
    }
    const [, named, said] = /^(\[[^\]]*\]|[^:]*?)(?::?(\d+))?$/.exec(at) ?? [];
    const [host, port] = /^[\d.]+\.\d+$/.test(at) ? [at, 80] : [named ?? "", Number(said ?? 80)];
    const isAll = ["", "*", "0.0.0.0"].includes(host);
    return {
        key: `${isAll ? "*" : host}:${port}`,
        isDefault: rest.includes("default_server") || rest.includes("default"),
        door: { host: isAll ? "127.0.0.1" : host === "[::]" ? "::1" : host.replace(/^\[|\]$/g, ""), port, isTls: isSecure || rest.includes("ssl"), saysWho: rest.includes("proxy_protocol") },
    };
}

/** How well a name of a server { } means a host, as nginx weighs it: the whole name first, then the longest that begins with a star, then one that ends with it, then a pattern. 0 where it does not. */
function meant(name: string, host: string): number {
    const said = name.toLowerCase();
    if (said.startsWith("~")) {
        return patternOf(name.slice(1), true)?.test(host) === true ? 1 : 0;
    }
    if (said === host || said === `.${host}`) {
        return 1_000_000;
    }
    if (/^\*?\./.test(said) && host.endsWith(said.replace("*", ""))) {
        return 10_000 + said.length;
    }
    return said.endsWith(".*") && host.startsWith(said.slice(0, -1)) ? 100 + said.length : 0;
}

/** Which location { } nginx takes for an address, among those of a block. isFinal is whether no pattern further out is looked at any more. */
function locationFor(address: string, all: Said[]): { its: Said; isFinal: boolean } | null {
    const locations = each(all, "location").map((its) => ({ its, sign: its.args.length > 1 ? its.args[0] : "", says: endOf(its) }));
    const exact = locations.find(({ sign, says }) => sign === "=" && says === address);
    if (exact !== undefined) {
        return { its: exact.its, isFinal: true };
    }
    const [longest] = locations.filter(({ sign, says }) => (sign === "" || sign === "^~") && says.startsWith("/") && address.startsWith(says)).sort((one, another) => another.says.length - one.says.length);
    const within = longest === undefined ? null : locationFor(address, longest.its.inner ?? []);
    if (within?.isFinal === true) {
        return within;
    }
    const best = within?.its ?? longest?.its;
    if (longest?.sign !== "^~") {
        for (const { its, sign, says } of locations.filter((one) => one.sign === "~" || one.sign === "~*")) {
            const pattern = patternOf(says, sign === "~*");
            if (pattern === null) {
                throw new Unreadable(`${its.file} has a pattern in it that is not known here (${says})`);
            }
            if (pattern.test(address)) {
                return { its: locationFor(address, its.inner ?? [])?.its ?? its, isFinal: true };
            }
        }
    }
    return best === undefined ? null : { its: best, isFinal: longest?.sign === "^~" };
}

const HANDS_OVER = new Set(["proxy_pass", "uwsgi_pass", "fastcgi_pass", "scgi_pass", "grpc_pass", "memcached_pass", "passenger_enabled"]);
const isHandedOver = ({ name, args }: Said): boolean => HANDS_OVER.has(name) && args[0] !== "off";

/** What hands an address over that no file is there for. Null where nginx answers by itself. */
function handedBy(address: string, block: Said[]): Said | null {
    const inner = (said: Said | undefined): Said[] => said?.inner ?? [];
    const here = locationFor(address, block)?.its.inner ?? block;
    /** Straight away, or where there is no such file: "if (!-f $request_filename) { proxy_pass … }". */
    const overIn = (all: Said[]): Said | undefined => all.find(isHandedOver) ?? each(all, "if").filter(({ args }) => /^\(?!-[fe]$/.test(args[0])).flatMap(inner).find(isHandedOver);
    const over = overIn(here);
    if (over !== undefined) {
        return over;
    }
    // "try_files $uri @app", and "error_page 404 = @app".
    const next = [...each(here, "try_files"), ...each(here, "error_page").filter(({ args }) => args.includes("404"))].map(endOf).find((one) => one.startsWith("@"));
    return overIn(inner(each(block, "location").find((one) => endOf(one) === next))) ?? null;
}

/** Everything in a block, each with the blocks that it is in, from the outermost to the one right around it. */
function* within(all: Said[], around: Said[]): Generator<{ its: Said; around: Said[] }> {
    for (const its of all) {
        yield { its, around };
        yield* within(its.inner ?? [], [...around, its]);
    }
}

/** Whether a server is named by where it is, and not by a name that is looked up. */
const isAddress = (at: string): boolean => /^(?:unix:|[\d.]+(?::|$)|\[)/.test(at);

/** Blocks in which nginx takes where to hand somebody, and nothing of how. */
const ONLY_WHERE = new Set(["if", "limit_except"]);
const isCondition = ({ around }: { around: Said[] }): boolean => ONLY_WHERE.has(around.at(-1)?.name ?? "");

export interface NginxFiles {
    /** The file that nginx begins with, and all that it has read. */
    main: string;
    files: string[];
    read: (file: string) => string | null;
}

/** The files that "nginx -T" names. The first is the one that it begins with. */
export const filesSaid = (said: string): string[] => [...new Set([...said.matchAll(/^# configuration file (\/.+):$/gm)].map(([, file]) => file))];
/** And what those include, by a name or by a pattern. */
export const includesSaid = (said: string): string[] =>
    said.split("\n").flatMap((line) => [...line.replace(/(?:^|\s)#.*$/, "").matchAll(/(?<![^\s;{}])include\s+["']?([^;"']+?)["']?\s*;/g)].map(([, pattern]) => pattern));

/** What nginx does for the website at a host, and at a port where that is not 0. */
export const nginxFor = (files: NginxFiles, host: string, port = 0): Handing | Not => reading(() => find(files, host.toLowerCase(), port));

function find({ main, files, read }: NginxFiles, host: string, atPort: number): Handing | Not {
    const texts = new Map<string, string>();
    const textOf = (file: string): string => {
        const text = texts.get(file) ?? read(file);
        if (text === null) {
            throw new Unreadable(`${file} cannot be read`);
        }
        texts.set(file, text);
        return text;
    };
    /** A file with all that it includes, which is read once for each place that does. */
    const whole = (file: string, depth = 0): Said[] => {
        if (depth > 12) {
            throw new Unreadable(`${file} includes itself`);
        }
        const opened = (all: Said[]): Said[] =>
            all.flatMap((one) => (one.name === "include" ? included(endOf(one), main, files).flatMap((its) => whole(its, depth + 1)) : one.inner === undefined ? one : { ...one, inner: opened(one.inner) }));
        return opened(saidIn(textOf(file), file));
    };
    const top = whole(main);
    const http = each(top, "http").flatMap(({ inner = [] }) => inner);
    const blocks = each(http, "server").map((its): Block => {
        const { inner = [] } = its;
        const listens = each(inner, "listen").map(({ args }) => args);
        const isSecure = lastOf(inner, "ssl")?.args[0] === "on";
        return { its, inner, names: each(inner, "server_name").flatMap(({ args }) => args), doors: (listens.length === 0 ? [[]] : listens).map((args) => doorOf(args, isSecure)).filter((one) => one !== null) };
    });

    // ---- Which server { } the website's visitors get. Each door has its own, and one of them for whoever names none.
    const doors = new Map<string, { block: Block; door: Door; isDefault: boolean }[]>();
    for (const block of blocks) {
        block.doors.filter(({ door }) => atPort === 0 || door.port === atPort).forEach(({ key, isDefault, door }) => doors.set(key, [...(doors.get(key) ?? []), { block, door, isDefault }]));
    }
    const weight = ({ names }: Block): number => Math.max(0, ...names.map((name) => meant(name, host)));
    const byDoor = [...doors.values()].map((all) => {
        const best = all.reduce((one, other) => (weight(other.block) > weight(one.block) ? other : one));
        return weight(best.block) > 0 ? { ...best, isNamed: true } : { ...(all.find(({ isDefault }) => isDefault) ?? all[0]), isNamed: false };
    });
    const isKnown = byDoor.some(({ isNamed }) => isNamed);
    const isNobodys = ({ names }: Block): boolean => names.every((name) => /^(?:|_|-|localhost|[\d.]+)$/.test(name));
    const chosen = byDoor.filter(({ block, isNamed }) => isNamed || (!isKnown && isNobodys(block))).sort((one, another) => Number(another.door.isTls) - Number(one.door.isTls));
    const names = [...new Set(blocks.flatMap((block) => block.names).filter((name) => /^[\w*.-]+\.[a-z]{2,}$/i.test(name)))];
    const unknown: Not = { whyNot: `nginx knows no website by the name ${host}`, isUnknown: true, names };

    // ---- Where it hands them to. Most of what answers without HTTPS only sends to where there is some.
    const asked = chosen.map(({ block }) => ({ block, page: handedBy("/", block.inner), rest: handedBy("/cantic-maze-is-looking", block.inner) }));
    const isByHttp = (one: Said | null): boolean => one?.name === "proxy_pass";
    const first = asked.find(({ rest }) => isByHttp(rest)) ?? asked.find(({ page, rest }) => page !== null || rest !== null) ?? asked[0];
    if (first === undefined || (!isKnown && !isByHttp(first.rest))) {
        return unknown;
    }
    const { block: its, page, rest: over } = first;
    const root = lastOf(its.inner, "root")?.args[0] ?? lastOf(locationFor("/", its.inner)?.its.inner ?? [], "root")?.args[0] ?? "";
    if (over === null || !isByHttp(over)) {
        const all = [...within(its.inner, [])].filter((one) => isHandedOver(one.its));
        const passes = all.map((one) => one.its);
        const condition = all.find(isCondition)?.around.at(-1);
        const isPhp = passes.some(({ name }) => name === "fastcgi_pass");
        const how = over?.name === "passenger_enabled" ? "Passenger" : over?.name.replace("_pass", "");
        const some = page ?? passes[0];
        return over !== null && !isPhp
            ? { whyNot: `nginx hands it over by ${how}, and not by HTTP`, root }
            : isPhp
              ? { whyNot: "it runs on PHP, and nginx hands it over by FastCGI", root, isPhp }
              : page === null && condition !== undefined
                ? { whyNot: `whether nginx hands somebody over depends on a condition there (${condition.name} ${condition.args.join(" ")})`, root }
                : { whyNot: some === undefined ? "nginx answers with files alone, and there is no program behind it" : `nginx answers with files for most of it, and hands only some addresses over (to ${some.args[0]})`, root, isFiles: some === undefined };
    }

    const groups = new Map(each(http, "upstream").map((one) => [one.args[0], one]));
    /** Where a "proxy_pass" leads: the group of servers that it names, if it is one. */
    const targetOf = ({ args: [said = ""] }: Said) => {
        const [, scheme = "", named = "", uri = ""] = /^(https?):\/\/(unix:[^:]+|[^/$]+)(?::(?=\/|$))?([/$].*)?$/.exec(said) ?? [];
        // What is only known while nginx runs may go on with the address (http://app$request_uri), or with the name (http://app-$host).
        const at = uri.startsWith("$") && !/:\d+$/.test(named) && !/^\$(?:request_uri|uri|document_uri)\b/.test(uri) ? "" : named;
        return { scheme, at, uri, group: groups.get(at) };
    };
    const serversOf = (group: Said): Said[] => each(group.inner ?? [], "server");
    const target = targetOf(over);
    const servers = target.group === undefined ? [] : serversOf(target.group);
    const already = [over, ...servers.slice(0, 1)].map((one) => whoseAlready(textOf(one.file), one)).find((why) => why !== "");
    if (already !== undefined) {
        return { whyNot: already };
    }
    if (target.at === "") {
        return { whyNot: `where nginx hands it to is only known while it runs (proxy_pass ${over.args[0]})` };
    }
    if (target.group !== undefined && servers.length !== 1) {
        return { whyNot: `nginx shares its visitors out among ${servers.length} servers (upstream ${target.at})` };
    }
    const at = servers[0]?.args[0] ?? target.at;
    const place = at.includes("$") ? null : placeOf(target.scheme, at);
    if (place === null) {
        return { whyNot: `where nginx hands it to is no place that is known here (${at})` };
    }
    if (target.scheme === "https") {
        return { whyNot: `nginx speaks HTTPS with it there (${over.args[0]}), and could not send visitors on by itself whenever Cantic Maze is not there` };
    }
    const leadsThere = (one: Said): boolean => {
        const other = targetOf(one);
        const all = other.group === undefined ? [] : serversOf(other.group);
        return other.at !== "" && all.length < 2 && isSamePlace(placeOf(other.scheme, all[0]?.args[0] ?? other.at), place);
    };

    // ---- What hands somebody over in the website's own blocks: to where it listens, or to somebody else.
    const mine = [...new Set(chosen.map(({ block }) => block))];
    /** What nginx asks on its own account, such as whether somebody is signed in ("auth_request"). No visitor asks that, and it goes where it went. */
    const isItsOwn = ({ around }: { around: Said[] }): boolean => around.some(({ inner = [] }) => each(inner, "internal").length > 0);
    const handsOver = mine.flatMap((block) => [...within(block.inner, [block.its])]).filter((one) => isHandedOver(one.its));
    const passes = handsOver.filter((one) => !isItsOwn(one));
    const here = passes.filter((one) => one.its.name === "proxy_pass" && leadsThere(one.its));
    const others = blocks.filter((block) => !mine.includes(block)).flatMap((block) => [...within(block.inner, [block.its])]);
    const isSame = (one: Said, other: Said): boolean => one.file === other.file && one.from === other.from;
    const shared = others.find((one) => here.some((pass) => isSame(pass.its, one.its)));
    if (shared !== undefined) {
        return { whyNot: `another website includes the same file (${shared.its.file}), and would get the plugin as well` };
    }
    const lost = target.group === undefined && !isAddress(target.at) ? losesItsName() : undefined;
    if (lost !== undefined) {
        const wayOut = /^localhost\b/.test(target.at) ? `. Write 127.0.0.1 in the place of localhost there, have nginx read it, and run this again` : "";
        return { whyNot: `nginx also goes by the name of your website in "${[lost.name, ...lost.args].join(" ")}" (${lost.file}), and would not find it any more with Cantic Maze in between${wayOut}` };
    }
    /**
     * Who would lose the website's name. nginx looks a name up when it starts, and only for a "proxy_pass" that has nothing in it which is known later. One that has goes by what was found for such a one, and
     * ends with an error where there is none.
     */
    function losesItsName(): Said | undefined {
        const stay = [...others, ...handsOver].map((one) => one.its).filter((one) => one.name === "proxy_pass" && !here.some((pass) => pass.its === one));
        const isLate = (one: Said): boolean => endOf(one).includes("$");
        if (stay.some((one) => targetOf(one).at === target.at && !isLate(one))) {
            return undefined;
        }
        const [itsName] = target.at.split(":");
        const words = stay.some((one) => targetOf(one).at === "") ? [...within(http, [])].filter(({ its: one, around }) => one.name === "set" || around.at(-1)?.name === "map").map((one) => one.its) : [];
        return stay.find((one) => targetOf(one).at === target.at) ?? words.find((one) => new RegExp(`(?:^|/)${itsName.replace(/[^\w]/g, "\\$&")}(?:[:/]|$)`).test(endOf(one)));
    }
    /** What counts at a place: nginx takes all of a kind from the innermost block that says anything of it, and nothing from further out. */
    const countsAt = (around: Said[], name: string): { all: Said[]; isHere: boolean } => {
        const levels = [http, ...around.map(({ inner = [] }) => inner)];
        const nth = levels.map((level) => each(level, name).length > 0).lastIndexOf(true);
        return { all: nth < 0 ? [] : each(levels[nth], name), isHere: nth === levels.length - 1 };
    };
    for (const { around } of here) {
        const isKept = (lastOf(countsAt(around, "proxy_cache").all, "proxy_cache")?.args[0] ?? "off") !== "off";
        if (isKept && countsAt(around, "proxy_ignore_headers").all.some(({ args }) => args.some((one) => one.toLowerCase() === "cache-control"))) {
            return { whyNot: "nginx keeps its pages whatever they say of that (proxy_ignore_headers Cache-Control), and would show everybody what is only meant for somebody who is locked out" };
        }
    }

    /** Whether nobody but this website is handed to its group of servers. Then the plugin goes into that, and stays out of it again if a deployment writes it anew. */
    const isOwnGroup =
        target.group !== undefined &&
        ["hash", "ip_hash", "random", "sticky"].every((name) => each(target.group?.inner ?? [], name).length === 0) &&
        here.every(({ its: one }) => targetOf(one).group === target.group) &&
        ![...others, ...handsOver.filter(isItsOwn)].some((one) => one.its.name === "proxy_pass" && targetOf(one.its).group === target.group);
    const written = [...new Set([...here.map(({ its: one }) => one.file), isOwnGroup ? servers[0].file : here[0].around[0].file])];
    const elses = written.map((file) => whoseElse(file, textOf(file))).find((why) => why !== "");
    if (elses !== undefined) {
        return { whyNot: elses };
    }

    const handing: Handing = {
        place: placeSaid(place),
        doors: chosen.filter(({ block }) => here.some(({ around }) => around[0] === block.its)).map(({ door }) => door),
        beside: [...new Set(passes.filter((one) => !here.includes(one)).map(({ its: one, around }) => `${endOf(around.at(-1) ?? one)} goes to ${one.args[0]}`))],
        saysWhere: isOwnGroup ? [] : servers.map(({ file }) => file),
        user: lastOf(top, "user")?.args[0] ?? "",
        called: "",
        withMaze(port, name) {
            const edits = editsIn(textOf, name);
            const raw = ({ file, from, to }: Part): string => textOf(file).slice(from, to);
            const [group, ours] = [`cantic_maze_${port}`, `server 127.0.0.1:${port} max_fails=0;`];
            const spare = (args: string[]): string => `server ${args.filter((one) => !/^(?:weight=|max_fails=|slow_start=|down$|backup$)/.test(one)).join(" ")} max_fails=0 backup;`;
            if (isOwnGroup) {
                edits.instead(servers[0], [ours, spare(servers[0].args)]);
            } else {
                const keeps = (target.group?.inner ?? []).filter(({ name }) => name.startsWith("keepalive")).map(raw);
                edits.add(here[0].around[0], ["# It looks at every visitor first. Whenever it is not there, nginx sends them straight to your website.", `upstream ${group} {`, ...[ours, spare(servers[0]?.args ?? [target.at]), ...keeps].map((line) => `    ${line}`), "}"]);
            }
            /** What is said from now on at each place in the files. All who go by it have to hear the same. */
            const said = new Map<string, string>();
            const isFirst = (where: Pick<Part, "file" | "from">, lines: string[]): boolean => {
                const [key, text] = [`${where.file}:${where.from}`, lines.join("\n")];
                const before = said.get(key);
                if ((before ?? text) !== text) {
                    throw new Unreadable(`nginx goes by the same lines of ${where.file} for several ways to it, and they would have to say something else for each`);
                }
                said.set(key, text);
                return before === undefined;
            };
            /** Which settings say something in each location that is there for the website alone. */
            const meantForIt = new Map<Said, Set<string>>();
            // What a condition leads to goes by its location. So that comes first.
            for (const { its: one, around } of [...here].sort((one, another) => Number(isCondition(one)) - Number(isCondition(another)))) {
                handOn(one, around);
            }
            const stray = handsOver.find((one) => one.its.name === "proxy_pass" && !here.includes(one) && one.around.some((block, nth) => isToldWith(one.its, block, one.around.slice(nth + 1))));
            if (stray !== undefined) {
                throw new Unreadable(`one place in ${stray.its.file} also hands visitors to ${stray.its.args[0]}, which would be told what is meant for this website`);
            }
            return edits.done();

            /** Whether nginx knows one server alone where it hands somebody, or has the plugin there for another website. Then it is no matter there what is said here of trying the next one. */
            function isAlone(other: Said): boolean {
                const { at, group: its } = targetOf(other);
                const all = its === undefined ? [] : serversOf(its);
                return its === undefined ? isAddress(at) || /^localhost(?::|$)/.test(at) : all.length === 1 || all.some((one) => whoseAlready(textOf(one.file), one) !== "");
            }

            /** Whether what is said in a block for the website counts for somebody else in there as well, and was not so before. */
            function isToldWith(other: Said, block: Said, further: Said[]): boolean {
                const isNoMatter: Record<string, boolean> = { proxy_next_upstream: isAlone(other), proxy_next_upstream_tries: isAlone(other), proxy_redirect: each(block.inner ?? [], "proxy_pass").length > 0 };
                return [...(meantForIt.get(block) ?? [])].some((setting) => isNoMatter[setting] !== true && further.every(({ inner = [] }) => each(inner, setting).length === 0));
            }

            /** Has one "proxy_pass" lead to the plugin, and the website hear what it has heard until now. */
            function handOn(one: Said, around: Said[]) {
                const { at: named, uri } = targetOf(one);
                const levels = around.slice(0, around.map((block) => !ONLY_WHERE.has(block.name)).lastIndexOf(true) + 1);
                const location = levels.at(-1) as Said;
                const [headers, ways, nexts] = ["proxy_set_header", "proxy_redirect", "proxy_next_upstream"].map((name) => countsAt(levels, name));
                /** What nginx has called the website until now, where nothing else is said: the name in "proxy_pass". */
                const heard = named.startsWith("unix:") ? "localhost" : named.replace(/:80$/, "");
                const inWords = (its: Said): string => (isOwnGroup ? raw(its) : raw(its).replace(/\$(?:proxy_host\b|\{proxy_host\})/g, heard));
                const says = (header: string): boolean => headers.all.some(({ args }) => args[0]?.toLowerCase() === header);
                /** What stands in the place of a setting, and what is said beside them all. */
                const turned = new Map<Said, string[]>();
                const more: string[] = [];

                // It says what is to be tried again elsewhere. Only where nobody answers at all there is something to try.
                const next = "proxy_next_upstream error;";
                if (nexts.all.map(({ args }) => args.join(" ")).join() !== "error") {
                    if (nexts.isHere) {
                        nexts.all.forEach((its, nth) => turned.set(its, nth === 0 ? [next] : []));
                    } else {
                        more.push(next);
                    }
                }
                // Where only so many may be tried, there has to be one left for the website. By a name it may be two: nginx takes each address of it for a server.
                const tries = countsAt(levels, "proxy_next_upstream_tries");
                const [most, needed] = [Number(lastOf(tries.all, "proxy_next_upstream_tries")?.args[0] ?? 0), isAddress(at) ? 2 : 3];
                if (most > 0 && most < needed) {
                    const enough = `proxy_next_upstream_tries ${needed};`;
                    if (tries.isHere) {
                        tries.all.forEach((its) => turned.set(its, [enough]));
                    } else {
                        more.push(enough);
                    }
                }
                // Where the website sends somebody to its own place, nginx puts the website's address there. By itself it only does so for the name in "proxy_pass", and further in for the outermost of these.
                const [first = one] = levels.flatMap(({ inner = [] }) => each(inner, "proxy_pass")).filter(({ args: [to = ""] }) => !to.includes("$"));
                const { at: itsName, uri: itsUri } = targetOf(first);
                const isSaidHere = (first === one || (location.inner ?? []).includes(first)) && here.some(({ its }) => its === first);
                if (!isOwnGroup && isSaidHere && !itsName.startsWith("unix:") && !itsUri.includes("$")) {
                    const back = `proxy_redirect http://${itsName}${itsUri || "/"} ${itsUri === "" || !endOf(location).startsWith("/") ? "/" : endOf(location)};`;
                    if (ways.isHere) {
                        ways.all.filter(({ args }) => args[0] === "default").forEach((its) => turned.set(its, [back]));
                    } else if (ways.all.length === 0) {
                        more.push(back);
                    }
                }
                const added = [...(isOwnGroup || says("host") ? [] : [`proxy_set_header Host ${heard};`]), ...(says("x-forwarded-for") ? [] : ["proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;"])];
                const others = headers.all.filter((its) => inWords(its) !== raw(its));
                if (headers.isHere) {
                    others.forEach((its) => turned.set(its, [inWords(its)]));
                } else if (added.length > 0 || others.length > 0) {
                    // One of these here, and none from further out counts any more. So they come along.
                    more.push(...headers.all.map((its) => inWords(its).replace(/\s*\n\s*/g, " ")));
                }
                more.push(...added);

                const isNew = isFirst(location, [...more, ...[...turned.values()].flat()]);
                meantForIt.set(location, new Set([...[...turned.keys()].map(({ name }) => name), ...more.map((line) => line.split(" ")[0])]));
                for (const [its, lines] of turned) {
                    turn(its, lines);
                }
                const pass = isOwnGroup ? raw(one) : `proxy_pass http://${group}${uri};`;
                if (!isCondition({ around })) {
                    if (isFirst(one, [pass, ...more])) {
                        edits.instead(one, [pass, ...more]);
                    }
                    return;
                }
                if (isFirst(one, [pass]) && !isOwnGroup) {
                    edits.instead(one, [pass]);
                }
                if (isNew && more.length > 0 && location.opens !== undefined) {
                    edits.add({ file: location.file, from: location.opens }, more, "    ");
                }
            }

            /** Has a setting say something else, unless anybody else goes by it. */
            function turn(one: Said, lines: string[]) {
                /** Whether nobody who goes by it there has a next one to be sent on to, so that it says nothing to them. */
                const isNoMatter = (around: Said[]): boolean => one.name.startsWith("proxy_next_upstream") && [...within(around.at(-1)?.inner ?? http, [])].every(({ its }) => its.name !== "proxy_pass" || isAlone(its));
                const isAnothers = [...within(http, [])].some(({ its, around }) => isSame(its, one) && !here.some((pass) => pass.around.includes(around.at(-1) as Said)) && !isNoMatter(around));
                const why = isAnothers ? `${one.file} is included in other places as well, and they would be changed with it` : whoseElse(one.file, textOf(one.file));
                if (why !== "") {
                    throw new Unreadable(why);
                }
                if (isFirst(one, lines)) {
                    edits.instead(one, lines);
                }
            }
        },
    };
    // Whether anybody else goes by a line that has to say something else is only known once that is tried.
    handing.withMaze(1, host);
    return handing;
}
