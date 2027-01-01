// What the installer puts into a website's code, and takes out of it again.
//
// Two things are held to everywhere here. Nothing of the website's own is written anew: a file gets a line more, or stands beside
// one of the plugin's. And a line only goes out together with whatever uses it: what is still used stays, and is
// left to whoever wrote that. A website that does not start is worse than one with a line too many.

import * as path from "node:path";

import { closedAt, codeOf, cutOut, inStyle, isUsed, laidOut, loadsIn, sameCode, skeletonOf, styleOf, valueAt, withImport, withoutLoads } from "./code.js";
import { withWord } from "./keys.js";
import { whereOf } from "./where.js";

/** The package's name, as a website's code imports it. */
export const PACKAGE = "@cantic/maze";
/** What it was called up to version 0.10.0. */
export const OLD_PACKAGE = "@cantic/decoy";
const OLD_TUNNELS_FILE = "decoy-tunnels";

/** A file of a website's in which the plugin still has its earlier name, with the one it has now. Any other is given back as it is. */
export const renamed = (text: string): string =>
    text.includes(OLD_PACKAGE) || text.includes(OLD_TUNNELS_FILE) || text.includes("Cantic Decoy")
        ? text
              .replaceAll(OLD_PACKAGE, PACKAGE)
              .replaceAll("Cantic Decoy", "Cantic Maze")
              .replaceAll(OLD_TUNNELS_FILE, TUNNELS_FILE)
              .replace(/\bdecoyMiddleware\b/g, "mazeProxy")
              .replace(/\bdecoy(Node|Server|First|Proxy|Tunnels)\b/g, "maze$1")
              .replace(/\bwithDecoy\b/g, "withMaze")
              .replace(/\bcreateDecoy\b/g, "createMaze")
        : text;

/** Where the plugin's own file beside a layout goes from its earlier name. Null for any other file. */
export const renamedFile = (file: string): string | null => {
    const at = new RegExp(`(^|[\\\\/])${OLD_TUNNELS_FILE}(\\.(?:js|[jt]sx))$`).exec(file);
    return at === null ? null : `${file.slice(0, at.index)}${at[1]}${TUNNELS_FILE}${at[2]}`;
};

/**
 * Many a website is not built while its linter finds fault with a file. Where one goes by more than Next.js's own rules, the plugin's files begin
 * with this: they are nobody's to mend. Anywhere else it would itself be found fault with, as a word that does nothing.
 */
export const QUIET = "/* eslint-disable */\n";

// ---- The file Next.js asks about every request.

/**
 * The addresses a Next.js website's file runs for, as it is written in that file. The start page stands there by itself: where a website
 * has its languages in its settings (i18n), Next.js puts the language in front of each of these, and "/en" has nothing behind it that the second could mean.
 */
export const NEXT_MATCHER = String.raw`["/", "/((?!_next/static|_next/image).*)", "/_next/static/(.*\\.map)"]`;
/** The same as it was written up to version 0.9.0. */
const MATCHER_BEFORE = String.raw`["/((?!_next/static|_next/image).*)", "/_next/static/(.*\\.map)"]`;

/** Has the older kind of file run in Node, where the plugin hears how the website answers. */
const IN_NODE = `    runtime: "nodejs",\n`;

/** The same with the files Next.js hands out itself, for a website whose own proxy is asked for those too. */
const EVERY_ADDRESS = `["/:path*"]`;

/** For which addresses a file runs: one that is asked for the files Next.js hands out as well, and any other. */
export interface Matchers {
    usual: string;
    every: string;
}

/** The word "upgrade" by itself among those of a header, as Node reads it: "keep-alive, Upgrade", and not "no-upgrade". What only looks like one is a page for Node, and is asked about. */
const THE_WORD = String.raw`(?:.*,)?[ \\t]*[Uu][Pp][Gg][Rr][Aa][Dd][Ee][ \\t]*(?:,.*)?`;

/**
 * Up to version 14 Next.js ends every live connection (WebSocket) with an error that such a file is asked about, whatever is in it: those that a rewrite hands on to a server behind it, and
 * those of a server of the website's own. This has the file asked about all but what says both words that Node goes by for one: each address stands there twice, once for each.
 */
const butLive = (sources: string[], ...others: string[]): string =>
    `[\n        // Next.js 13 and 14 end a live connection (WebSocket) that comes by a file like this. So whatever asks for one is left out.\n        // If you keep somebody out in here yourself, name those addresses once more below, without "missing".\n${[
        ...sources.flatMap((source) => [`{ source: ${source}, missing: [{ type: "header", key: "upgrade" }] }`, `{ source: ${source}, missing: [{ type: "header", key: "connection", value: "${THE_WORD}" }] }`]),
        ...others,
    ]
        .map((one) => `        ${one},\n`)
        .join("")}    ]`;
const [START_PAGE, REST, MAPS] = [`"/"`, `"/((?!_next/static|_next/image).*)"`, String.raw`"/_next/static/(.*\\.map)"`];
const FOR_ALL: Matchers = { usual: NEXT_MATCHER, every: EVERY_ADDRESS };
const BUT_LIVE: Matchers = { usual: butLive([START_PAGE, REST], MAPS), every: butLive([`"/:path*"`]) };
/** The addresses as they are written for a website, by whether its Next.js ends the live connections that it has. */
export const matchersFor = (endsLive: boolean): Matchers => (endsLive ? BUT_LIVE : FOR_ALL);
const ALL_MATCHERS: Matchers[] = [FOR_ALL, BUT_LIVE, { usual: MATCHER_BEFORE, every: EVERY_ADDRESS }];

/** What the plugin is told of itself in a website's code: its number at the maze service, which is no secret (keys.ts). */
const told = (number: string): string => `{ site: "${number}" }`;
/** Every website has a number of its own. A file is known without it. */
const ANY_NUMBER = `cs_${"0".repeat(32)}`;
const withoutNumber = (content: string): string => withWord(content, ANY_NUMBER);

/**
 * The whole of the file a Next.js website gets. It runs for every address but the files
 * Next.js itself hands out, and of those for the source maps: something reading a website
 * before it attacks asks for them. With its number in it the website gets its key by itself once it is live.
 */
export function nextFile(name: "proxy" | "middleware", inNode = false, matcher = NEXT_MATCHER, number = ""): string {
    return `// Cantic Maze: recognises something hunting for a way in, and answers it from the maze.
// A real visitor's request goes straight through. https://cantic.ai
${number === "" ? `export { ${name} } from "${PACKAGE}/next";` : `import { mazeProxy } from "${PACKAGE}/next";\n\nexport const ${name} = mazeProxy(${told(number)});`}

export const config = {
${inNode ? IN_NODE : ""}    matcher: ${matcher},
};
`;
}

/** The files the installer writes and wrote. One of these, untouched, is written anew, and taken away again without asking. */
const OUR_NEXT_FILES = (["proxy", "middleware"] as const).flatMap((name) => [
    ...ALL_MATCHERS.flatMap(({ usual }) => ["", ANY_NUMBER].flatMap((number) => [nextFile(name, false, usual, number), nextFile(name, true, usual, number)])),
    `// Cantic Maze: answers attackers who ask for addresses this website does not have.
// Real visitors never reach it. https://cantic.ai
export { ${name} } from "${PACKAGE}/next";

export const config = {
    matcher: ["/((?!_next/static|_next/image).*)"],
};
`,
]);

/** Whether such a file is as it is written now, whatever number is in it. */
export const isAsNow = (content: string, name: "proxy" | "middleware", inNode: boolean, matcher: string): boolean => ["", ANY_NUMBER].some((number) => sameCode(withoutNumber(content), nextFile(name, inNode, matcher, number)));

export const isOurNextFile = (content: string): boolean => OUR_NEXT_FILES.some((one) => sameCode(withoutNumber(content), one));

// ---- In front of a proxy the website already has.
//
// The website's file is not touched: it gets another name beside its old place, and a small file of the
// plugin's stands there instead (inFrontOf in next.ts). The website's own proxy is still asked for the
// addresses it was asked for before, and the plugin for all of them. Done by hand this is easily half done:
// then whoever is caught still has the login, or the API, all to itself.

/** What such a file gives to Next.js: its proxy, in one of the ways to write that. */
const GIVES_A_PROXY =
    /\bexport\s+default\b|\bexport\s+(?:async\s+)?function\s+(?:middleware|proxy)\b|\bexport\s+(?:const|let|var)\s+(?:(?:middleware|proxy)\b|\{[^}]*\b(?:middleware|proxy)\b[^}]*\})|\bexport\s*\{[^}]*\b(?:middleware|proxy|default)\b[^}]*\}/;
/** What else Next.js reads in that very file and nowhere else. */
const READ_THERE = /\bexport\s+(?:const|let|var)\s+(?:runtime|regions|preferredRegion|maxDuration|dynamic)\b/;
const SAYS_WHERE = /\bexport\s+(?:const|let|var)\s+config\b[^=]*=/;

/** The name the website's own file gets: middleware.ts is middleware.site.ts from then on. */
export const siteFile = (file: string): string => file.replace(/(\.[cm]?[jt]sx?)$/, ".site$1");

/** How a file beside another one is named where it is loaded. One in TypeScript is loaded without its ending. Any other is found in every website with it. */
export const besides = (file: string): string => `./${path.basename(file).replace(/\.[cm]?tsx?$/, "")}`;

/** What a proxy file says of where it runs. Undefined where that has to be worked out. */
export function configIn(content: string): Record<string, unknown> | undefined {
    const code = codeOf(content);
    const found = SAYS_WHERE.exec(code);
    if (found === null) {
        return /\bconfig\b/.test(code.replace(/\bimport\b[^;]*;/g, "")) && /\bexport\s*(?:\{[^}]*\bconfig\b|\*)/.test(code) ? undefined : {};
    }
    const value = valueAt(content, found.index + found[0].length);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

/** Why the plugin is not put in front of a website's own proxy file by itself, or nothing where it is. isTaken is whether there is a file already by the name that one would get. */
export function whyNotInFront(file: string, content: string, isTaken: boolean): string {
    const code = codeOf(content);
    const config = configIn(content);
    // Where the older kind of file runs goes along into the one in front of it.
    const others = Object.entries(config ?? {}).filter(([name, value]) => name !== "matcher" && !(name === "runtime" && ["nodejs", "edge", "experimental-edge"].includes(String(value))));
    try {
        whereOf(config);
    } catch {
        return `${file} says for which addresses it runs in a way the installer does not know`;
    }
    if (config === undefined || others.length > 0 || READ_THERE.test(code)) {
        return `${file} has settings in it that Next.js reads there`;
    }
    return !GIVES_A_PROXY.test(code) || isTaken ? `${file} already has code of yours in it` : "";
}

/** What Next.js takes out of a request before it asks any proxy: the words by which its own pages fetch one another. */
const NOT_SEEN = ["rsc", "next-router-prefetch", "next-router-state-tree", "next-router-segment-prefetch", "next-hmr-refresh"];

/** Such words that a proxy file goes by in its matcher. Next.js itself looks at them there, and no proxy can. */
export function notSeenBy(content: string): string[] {
    const matcher = configIn(content)?.matcher;
    const conditions = [matcher ?? []].flat().flatMap((one: { has?: unknown; missing?: unknown }) => [one.has ?? [], one.missing ?? []].flat() as { type?: unknown; key?: unknown }[]);
    return [...new Set(conditions.filter((one) => one.type === "header").map((one) => String(one.key).toLowerCase()))].filter((key) => NOT_SEEN.includes(key));
}

/** Whether a proxy file says that it runs in Node: the older kind may, and the newer always does. */
export const saysInNode = (content: string): boolean => configIn(content)?.runtime === "nodejs";

/** What stands above the addresses of a website's own file, where that is named in the one in front of it. */
const WHERE_THEIRS_RUNS = `// Where your own file runs nothing is left out: there it is asked as before. Whenever you change its addresses: npx ${PACKAGE}@latest update`;
/** A value as somebody writes it in code. No quote is left in it: a file may be written with either. */
const written = (value: unknown): string =>
    Array.isArray(value)
        ? `[${value.map(written).join(", ")}]`
        : typeof value === "object" && value !== null
          ? `{ ${Object.entries(value).map(([name, one]) => `${name}: ${written(one)}`).join(", ")} }`
          : JSON.stringify(value).replace(/\\"/g, "\\u0022").replace(/'/g, "\\u0027");

/**
 * The addresses that a website's own file names, where the one in front of it leaves live connections out. That one has to name them once more: Next.js asks it alone, and whoever says both
 * words of a live connection would go by what the website keeps them out of itself. Undefined where it names none, or not in a way that can be read here: then it may run for every
 * address, each live connection ends there already, and nothing is left out.
 */
export function namedByTheirs(content: string, endsLive: boolean): unknown[] | undefined {
    const matcher = endsLive ? configIn(content)?.matcher : undefined;
    return matcher === undefined ? undefined : [matcher].flat();
}

/** For which addresses the file in front of a website's own runs, as code. note stands above that one's. */
export function matcherWith(theirs: unknown[] | undefined, everywhere: boolean, note = WHERE_THEIRS_RUNS, { usual, every } = matchersFor(theirs !== undefined)): string {
    const matcher = everywhere ? every : usual;
    return theirs === undefined ? matcher : matcher.replace(/ {4}\]$/, () => `${[note, ...theirs.map((one) => `${written(one)},`)].map((line) => `        ${line}\n`).join("")}    ]`);
}

/** The file that stands in front of a website's own, which has the name own. Where that one's addresses stand in it too, it sees to it that they are the same still (inFrontOf in next.ts). */
export function frontFile(name: "proxy" | "middleware", own: string, everywhere: boolean, inNode = false, theirs?: unknown[], matchers?: Matchers, number = ""): string {
    const config = `export const config = {
${inNode ? IN_NODE : ""}    matcher: ${matcherWith(theirs, everywhere, undefined, matchers)},
};
`;
    return `// Cantic Maze stands in front of this website's own ${name}, which is in ${path.basename(own)} now, just as it was.
// That one runs for the same addresses as before. https://cantic.ai
import { inFrontOf } from "${PACKAGE}/next";

import * as site from "${besides(own)}";

${theirs === undefined ? `export const ${name} = inFrontOf(site${number === "" ? "" : `, ${told(number)}`});\n\n${config}` : `${config}\nexport const ${name} = inFrontOf(site, ${number === "" ? "{}" : told(number)}, config);\n`}`;
}

/** Every such file that an installer writes or wrote, without the addresses of the website's own. */
const frontFiles = (own: string): string[] =>
    (["proxy", "middleware"] as const).flatMap((name) =>
        [false, true].flatMap((inNode) =>
            [false, true].flatMap((everywhere) =>
                ["", ANY_NUMBER].flatMap((number) => [
                    frontFile(name, own, everywhere, inNode, [], undefined, number),
                    ...ALL_MATCHERS.map((matchers) => frontFile(name, own, everywhere, inNode, undefined, matchers, number)),
                ]),
            ),
        ),
    ).map(withoutTheirs);

/** Such a file without the addresses of the website's own: those are others in every website. */
function withoutTheirs(content: string): string {
    const at = content.indexOf(WHERE_THEIRS_RUNS);
    return at < 0 ? content : content.slice(0, at) + content.slice(content.lastIndexOf("]"));
}

/** Whether a file is one that stands in front of the website's own. */
export const isFrontFile = (file: string, content: string): boolean => frontFiles(siteFile(file)).some((one) => sameCode(withoutTheirs(withoutNumber(content)), one));

/** The file that stands in front of a website's own as it is written now, by what the website's own says of itself. */
export const frontFor = (file: string, own: string, content: string, endsLive: boolean, number = ""): string =>
    frontFile(path.basename(file).startsWith("proxy") ? "proxy" : "middleware", own, isAskedForFiles(content), saysInNode(content), namedByTheirs(content, endsLive), undefined, number);

/** Such a file brought up to date. Any other is given back as it is, and so is one whose neighbour says in a way that is not known here for which addresses it runs. */
export function renewedFront(file: string, content: string, theirs: string | null, endsLive: boolean, number = ""): string {
    if (theirs === null || !isFrontFile(file, content)) {
        return content;
    }
    try {
        const anew = frontFor(file, siteFile(file), theirs, endsLive, number);
        return sameCode(content, anew) ? content : anew;
    } catch {
        return content;
    }
}

/** Whether a proxy file of the website's that has other addresses in its matcher was asked for the files Next.js hands out as well. */
export const isAskedForFiles = (content: string): boolean => {
    const file = "/_next/static/chunks/a.css";
    return whereOf(configIn(content))?.(file, new Request(`https://website.example${file}`)) ?? true;
};

/**
 * The code of a file, with whatever it loads from one of the website's files loaded from another one. at, from and to are
 * those files' addresses in the website's folder, written with "/".
 */
export function loadingFrom(source: string, at: string, from: string, to: string): string {
    const plain = (file: string) => file.replace(/\.[cm]?[jt]sx?$/, "");
    const [old, anew] = [plain(from), plain(path.posix.basename(to))];
    const loads = [...codeOf(source).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*|\b(?:mock|importActual|requireActual)\(\s*)(["'])([^"'\n]+)\1/g)];
    const isIt = (place: string) =>
        (place.startsWith(".") ? [path.posix.join(path.posix.dirname(at), plain(place))] : /^[@~]\//.test(place) ? [plain(place).slice(2), `src/${plain(place).slice(2)}`] : []).includes(old);
    return loads.reverse().reduce((rest, load) => {
        const [place, start] = [load[2], load.index + load[0].length - 1 - load[2].length];
        return isIt(place) ? `${rest.slice(0, start)}${place.replace(/[^/]+$/, (name) => `${anew}${name.slice(plain(name).length)}`)}${rest.slice(start + place.length)}` : rest;
    }, source);
}

// ---- The ways into the maze, in every page of a Next.js website.

/** The hidden line itself. Up to version 0.8.0 it stood in the layout. */
const TUNNELS_LINE = "<div hidden dangerouslySetInnerHTML={{ __html: await tunnels() }} />";
/** How a layout shows what the file beside it gives. */
const SHOWN = "<Tunnels />";
/** What that file is called, without its ending. */
export const TUNNELS_FILE = "maze-tunnels";

/** In a website whose pages are put together from kept parts (cacheComponents), what is fetched for a page has to be one of them, or it cannot be built. A page is kept no
 * longer than any of its parts. This one is kept for good, in the number Next.js writes that with, so that every page is kept as it was. */
const KEPT_FOR_GOOD = "cacheLife({ stale: 4294967294, revalidate: 4294967294, expire: 4294967294 }); // How your pages are cached stays as it was.";
/** Noted in the plugin's own file, so that the layout can be put back as it was. */
const WAS_ONE_LINE = "// (The <body> of the layout stood on one line before.)\n";

/** The small file beside the layout around all pages. keepsParts is whether the website keeps parts of its pages, and wasOneLine whether its <body> was opened for this. */
export function tunnelsFile(keepsParts: boolean, wasOneLine = false): string {
    return `// Cantic Maze: ways into the maze, for whoever reads the source of a page. Nobody sees them. https://cantic.ai
${wasOneLine ? WAS_ONE_LINE : ""}import { tunnels } from "${PACKAGE}/next";
${keepsParts ? 'import { cacheLife } from "next/cache";\n' : ""}
export async function Tunnels() {
${keepsParts ? `    "use cache";\n    ${KEPT_FOR_GOOD}\n` : ""}    return ${TUNNELS_LINE};
}
`;
}

/** Whether a file is that one: null for any other, or whether the layout's <body> stood on one line. */
export function wasOneLineIn(content: string): boolean | null {
    const known = [true, false].flatMap((keepsParts) => [true, false].map((wasOneLine) => ({ wasOneLine, text: tunnelsFile(keepsParts, wasOneLine) })));
    return known.find((one) => sameCode(content, one.text))?.wasOneLine ?? null;
}

/** The function that stood at the end of such a website's layout up to version 0.8.0, and the one an update put in its place. */
const partKeptFor = (life: string) => `/** Cantic Maze: ways into the maze, for whoever reads the source of a page. */
async function Tunnels() {
    "use cache";
    ${life}
    return ${TUNNELS_LINE};
}
`;
const TUNNELS_PART = partKeptFor(KEPT_FOR_GOOD);
/** It had every page of a website made anew each hour. */
const TUNNELS_PART_BEFORE = partKeptFor('cacheLife("hours");');

/** A layout that an earlier installer has been in, brought up to date, however it was laid out since. Any other is given back as it is. */
export function renewedLayout(source: string): string {
    const part = laidOut(TUNNELS_PART_BEFORE).exec(source);
    if (part === null) {
        return source;
    }
    const anew = part[0].replace(/cacheLife\(\s*["']hours["']\s*\)\s*;?/, () => inStyle(KEPT_FOR_GOOD, styleOf(source)));
    return `${source.slice(0, part.index)}${anew}${source.slice(part.index + part[0].length)}`;
}

/** A layout with the ways into the maze in it, and whether its <body> had to be opened for them. */
export interface WiredLayout {
    text: string;
    wasOneLine: boolean;
}

/**
 * Has the layout around a website's pages show what the plugin's file beside it gives: just before the end of the
 * body, and in no function of the website's anything is changed. from is where that file is loaded from. Null when the layout is not
 * written the usual way: then nothing is edited.
 */
export function wireLayout(source: string, from: string): WiredLayout | null {
    const [code, skeleton] = [codeOf(source), skeletonOf(source)];
    const ends = [...skeleton.matchAll(/<\/body>/g)];
    // One with two bodies or none is not the usual one.
    if (/^\s*["']use client["']/m.test(code) || ends.length !== 1 || isUsed("Tunnels", code)) {
        return null;
    }
    const style = styleOf(source);
    const lines = source.split("\n");
    const end = skeleton.slice(0, ends[0].index).split("\n").length - 1;
    const indent = /^[ \t]*/.exec(lines[end])?.[0] ?? "";
    // A whole body on one line, with nothing in it but the pages, is opened first.
    const oneLine = /^[ \t]*(<body\b[^>]*>)(\{[\w$.]+\})<\/body>[ \t]*$/.exec(lines[end]);
    if (oneLine !== null) {
        lines.splice(end, 1, `${indent}${oneLine[1]}`, ...[oneLine[2], SHOWN].map((line) => `${indent}${style.step}${line}`), `${indent}</body>`);
    } else if (lines[end].trim() === "</body>") {
        const before = /^[ \t]*/.exec(lines.slice(0, end).filter((line) => line.trim() !== "").at(-1) ?? "")?.[0] ?? "";
        lines.splice(end, 0, `${before.length > indent.length ? before : `${indent}${style.step}`}${SHOWN}`);
    } else {
        // Anything else on that line is somebody's own way of writing it.
        return null;
    }
    return { text: withImport(lines.join("\n"), inStyle(`import { Tunnels } from "${from}";`, style)), wasOneLine: oneLine !== null };
}

/** Whether a function that waits for something says so in what it gives back. */
function saysItWaits(code: string, at: number): boolean {
    const skeleton = skeletonOf(code);
    const ends = closedAt(skeleton, skeleton.indexOf("(", at));
    return ends < 0 || skeleton.slice(ends, skeleton.indexOf("{", ends)).includes("Promise");
}

/** What the installer put into a layout, taken out again. from says of an address whether the plugin's own file is there. */
function unwiredLayout(source: string, from: (address: string) => boolean, wasOneLine: boolean): string {
    let rest = source;
    // From version 0.9.0 on.
    if (loadsIn(rest).some((load) => from(load.from))) {
        // From the last to the first: so the places of the others stay true.
        for (const { index, 0: shown } of [...skeletonOf(rest).matchAll(/<Tunnels\s*\/>/g)].reverse()) {
            // What somebody has made a part of something they wrote, "live ? <Tunnels /> : null" say, cannot go without the rest of that.
            const isPart = /(?:[?:&|(=,[{]|=>|\breturn)\s*$/.test(skeletonOf(rest).slice(0, index));
            rest = isPart ? rest : cutOut(rest, index, index + shown.length);
        }
        rest = wasOneLine ? rest.replace(/(<body\b[^>]*>)\s*(\{[\w$.]+\})\s*<\/body>/, "$1$2</body>") : rest;
    }
    // Before that. The function first: the hidden line is in it as well.
    for (const part of [TUNNELS_PART, TUNNELS_PART_BEFORE]) {
        const found = laidOut(part).exec(rest);
        if (found !== null) {
            rest = `${rest.slice(0, found.index)}${rest.slice(found.index + found[0].length)}`.trimEnd() + "\n";
            rest = rest.replace(/^[ \t]*<Tunnels \/>\n/m, "");
            rest = withoutLoads(rest, (load) => load.from === "next/cache" && load.names.join() === "cacheLife");
        }
    }
    const line = laidOut(TUNNELS_LINE).exec(rest);
    if (line !== null) {
        rest = cutOut(rest, line.index, line.index + line[0].length);
        // A layout that waited for nothing but that need not wait any more.
        const at = rest.search(/^export default async function\b/m);
        const code = codeOf(rest);
        rest = at < 0 || /\bawait\b/.test(code) || saysItWaits(code, at) ? rest : rest.replace(/^export default async function\b/m, "export default function");
    }
    // It opened a <body> that stood on one line by a step of four. Where the file's own steps are shorter, that shows.
    return rest === source || styleOf(source).step.length !== 2 ? rest : rest.replace(/^( *)(<body\b[^>\n]*>)\n\1 {4}(\{children\})\n\1<\/body>$/m, "$1$2$3</body>");
}

// ---- Files that people send to a Next.js website.
//
// Next.js reads what is sent to a website with a proxy file into memory, and keeps no more than the
// first 10 MB of it: a larger file arrives cut off, and nobody is told. A website that had no such
// file before never knew that limit. So where one is made, and the website takes files, it is raised: as far as the website's own
// code speaks of, and no further. Whatever fits is held in memory, whoever sends it.

/** How large a file may be that goes through, in megabytes: where the website's code says nothing, and at the most. */
export const USUAL_FILE = 30;
export const LARGEST_FILE = 100;
/** The ways a size is written in code: 25 * 1024 * 1024, 1024 * 1024 * 25, 25 * 1024 ** 2, 25 * MB, 25e6, 25 << 20, "25mb". */
const SIZES = [
    /\b(\d{1,5})\s*\*\s*1_?0(?:24|00)\s*\*(?:\s*1_?0(?:24|00)\b|\*\s*2\b)/g,
    /\b1_?0(?:24|00)\s*\*\s*1_?0(?:24|00)\s*\*\s*(\d{1,5})\b/g,
    /\b(\d{1,5})(?:\s*\*\s*(?:1e6|\w*MB|\w*MEGABYTES?)|e6|\s*<<\s*20|\s?mi?b)\b/gi,
];

/** The largest size of a file that a piece of the website's code names, in megabytes. 0 where it names none. */
export function sizeIn(source: string): number {
    const code = codeOf(source);
    const plain = [...code.matchAll(/\b\d{7,9}\b/g)].map(([bytes]) => Number(bytes) / 1024 ** 2).filter(Number.isInteger);
    return Math.max(0, ...plain, ...SIZES.flatMap((way) => [...code.matchAll(way)].map((found) => Number(found[1]))));
}

/** How much goes through for files of that size: a little of what is sent is not the file. */
export const limitFor = (named: number): number => Math.min(LARGEST_FILE, Math.max(USUAL_FILE, named + 1));

const WHY = "// Cantic Maze: files that people send arrive whole, up to this size.";

/** What a website's settings for Next.js are: the object it is given, by where its "{" stands. -1 where that cannot be told. */
function settingsIn(source: string): number {
    const [code, skeleton] = [codeOf(source), skeletonOf(source)];
    const given = /\bexport\s+default\s+|\bmodule\.exports\s*=\s*/.exec(skeleton);
    if (given === null) {
        return -1;
    }
    const at = given.index + given[0].length;
    if (skeleton[at] === "{") {
        return at;
    }
    // Given to a plugin's own function, after the settings of that plugin: withThing({ its own })({ the website's }).
    const last = /\)\s*\(\s*(?=\{)/.exec(skeleton.slice(at));
    const inline = last === null ? -1 : at + last.index + last[0].length;
    if (inline >= 0 && /^\s*\)\s*;?\s*$/.test(skeleton.slice(closedAt(skeleton, inline) + 1))) {
        return inline;
    }
    /** Where the objects start that names stand for. */
    const objectsOf = (names: string[]) =>
        [...new Set(names)].flatMap((name) => [...skeleton.matchAll(new RegExp(`\\b(?:const|let|var)\\s+${name.replace(/\$/g, "\\$")}\\s*(?::[^=;]*)?=\\s*(?=\\{)`, "g"))].map((found) => found.index + found[0].length));
    const [typed, noted] = [/\b(?:const|let|var)\s+([\w$]+)\s*:\s*NextConfig\b/g, /NextConfig\s*\}\s*\*\/\s*(?:export\s+)?(?:const|let|var)\s+([\w$]+)/g];
    const named = [...code.matchAll(typed), ...source.matchAll(noted)].map((found) => found[1]);
    const alone = /^([\w$]+)\s*(?:;|$|\n|satisfies\b|as\b)/.exec(skeleton.slice(at))?.[1];
    // By what it is given as, by what it says it is, and by what everybody calls it.
    for (const names of [alone === undefined ? [] : [alone], named, ["nextConfig"], isUsed("config", skeleton.slice(at)) ? ["config"] : []]) {
        const objects = objectsOf(names);
        if (objects.length > 0) {
            return objects.length === 1 ? objects[0] : -1;
        }
    }
    return -1;
}

/** What an object says itself, at the same places: what stands in another one inside it is blank. */
function ownIn(skeleton: string, open: number, end: number): string {
    let [own, depth] = ["", 0];
    for (const sign of skeleton.slice(open + 1, end)) {
        const before = depth;
        depth += "([{".includes(sign) ? 1 : ")]}".includes(sign) ? -1 : 0;
        own += before === 0 || depth === 0 || sign === "\n" ? sign : " ";
    }
    return own;
}

/** What a website's settings for Next.js say themselves under a name. Undefined where that has to be worked out, or is not there. */
export function settingOf(source: string, name: string): unknown {
    const skeleton = skeletonOf(source);
    const open = settingsIn(source);
    const end = open < 0 ? -1 : closedAt(skeleton, open);
    const found = end < 0 ? null : new RegExp(`(?<![\\w$.])${name}\\s*:`).exec(ownIn(skeleton, open, end));
    return found === null ? undefined : valueAt(source, open + 1 + found.index + found[0].length);
}

/** How far the line goes in on which a place is. */
const indentAt = (source: string, at: number): string => /^[ \t]*/.exec(source.slice(source.lastIndexOf("\n", at - 1) + 1))?.[0] ?? "";

/**
 * Puts an entry first into an object, on a line of its own, below what it is for. at is just behind the object's "{". Where the object
 * went on on that line, the rest of it goes on below, no further in than the line itself: by that unwiredConfig knows it again.
 */
function withEntry(source: string, at: number, entry: string): string {
    const [style, indent, after] = [styleOf(source), indentAt(source, at), source.slice(at)];
    return `${source.slice(0, at)}\n${indent}${style.step}${WHY}\n${indent}${style.step}${entry.replace(/"/g, style.quote)}${after.startsWith("\n") ? "" : `\n${indent}`}${after}`;
}

/** Raises the limit in a website's own settings for Next.js. Null where they are not written the usual way: then nothing is edited. */
export function wireConfig(source: string, name: string, megabytes: number): string | "already" | null {
    const skeleton = skeletonOf(source);
    if (/\b(?:proxy|middleware)ClientMaxBodySize\b/.test(skeleton)) {
        return "already";
    }
    const open = settingsIn(source);
    const end = open < 0 ? -1 : closedAt(skeleton, open);
    // Written down in another place, or put in later on, settings of that kind would undo these.
    if (end < 0 || /\.experimental\b/.test(skeleton) || /["']experimental["']/.test(codeOf(source))) {
        return null;
    }
    const own = ownIn(skeleton, open, end);
    const limit = `${name}: "${megabytes}mb"`;
    const there = /(?<![\w$.])experimental\b(\s*:\s*\{)?/.exec(own);
    if (there === null) {
        // What another object brings along may have such settings in it.
        return own.includes("...") ? null : withEntry(source, open + 1, `experimental: { ${limit} },`);
    }
    return there[1] === undefined ? null : withEntry(source, open + 1 + there.index + there[0].length, `${limit},`);
}

const LIMIT = String.raw`(?:proxy|middleware)ClientMaxBodySize\s*:\s*["']\d+mb["']`;
const OUR_ENTRY = new RegExp(String.raw`\{\n([ \t]*)${WHY.replace(/[./]/g, "\\$&")}\n[ \t]*(?:experimental\s*:\s*\{\s*${LIMIT}\s*,?\s*\}|${LIMIT})\s*,?`);

function unwiredConfig(source: string): string {
    const found = OUR_ENTRY.exec(source);
    if (found === null) {
        // Into settings of that kind version 0.8.0 put it without a word.
        return source.replace(/ (?:proxy|middleware)ClientMaxBodySize: "100mb",/, "");
    }
    const open = found.index + 1;
    const [indent, rest] = [indentAt(source, open), source.slice(found.index + found[0].length)];
    // An object that stood on one line goes back there. Version 0.8.0 had another way to know it again.
    const sameLine = new RegExp(`^\\n${indent}(?! {2}|[\\t\\n/])`).exec(rest) ?? (indent === "" && found[1] === "    " ? /^\n {4}(?=[ }])/.exec(rest) : null);
    return source.slice(0, open) + rest.slice(sameLine?.[0].length ?? 0);
}

/** The settings a website gets that had none. */
export const ownConfig = (name: string, megabytes: number): string => `${WHY}\nexport default {\n    experimental: { ${name}: "${megabytes}mb" },\n};\n`;

export function isOwnConfig(content: string): boolean {
    const megabytes = Number(/["'](\d+)mb["']/.exec(content)?.[1] ?? 0);
    return ["proxyClientMaxBodySize", "middlewareClientMaxBodySize"].some((name) => sameCode(content, ownConfig(name, megabytes)));
}

// ---- Any other server in Node.js: a line in the file that starts it.

const START = `${PACKAGE}/start`;
/**
 * What has the plugin stand in front of every server of a program (start.ts). Loaded like this the website starts without it where it cannot be had: many a build tool makes one piece of a
 * website's code and leaves some packages outside, and that piece may be shipped alone.
 */
export const START_LINE = `import("${START}").catch(console.error);`;
const NOTE = " // Cantic Maze: in front of this server";

/** Puts that line into the file that starts a website's server, below what that loads. */
export function wireStart(source: string): string {
    const style = styleOf(source);
    const line = inStyle(START_LINE, style).replace(/;$/, "");
    const wired = withImport(source, `${line};${NOTE}`);
    const next = codeOf(wired).slice(wired.indexOf(line) + line.length + 1);
    // Without a semicolon a line that starts with a bracket would belong to this one.
    return style.end === ";" || /^\s*[([`/+-]/.test(next) ? wired : wired.replace(`${line};`, line);
}

/** The same in any of the ways to write it, on a line of its own. */
const STARTS_IT = new RegExp(String.raw`^[ \t]*(?:import\s*["']${START}["']|(?:(?:void|await)\s+)?(?:import|require)\s*\(\s*["']${START}["']\s*,?\s*\)(?:\s*\.catch\s*\(\s*[\w$.]+\s*,?\s*\))?)[ \t]*;?[ \t]*$`, "gm");

function unwiredStart(source: string): string {
    // What is noted beside it goes with it.
    return [...codeOf(source).matchAll(STARTS_IT)].reverse().reduce((rest, found) => cutOut(rest, found.index, found.index + found[0].length), source);
}

/** Code, as somebody reads it under a step of the installer's. */
export const lines = (code: string): string => code.split("\n").map((line) => (line === "" ? "" : `       ${line}`)).join("\n");

/** The plugin around a Worker that is the website itself. */
export const AROUND_THE_APP = `import { withMaze } from "${PACKAGE}/cloudflare";\n\nexport default withMaze({ origin: (request, env, ctx) => app.fetch(request, env, ctx) });`;

/** What puts the plugin into a Worker of Cloudflare's. Null for a website that is none. */
export const forAWorker = (deps: Record<string, string>): string | null =>
    !("wrangler" in deps) || ["@sveltejs/kit", "nuxt", "astro", "koa", "fastify", "@nestjs/core", "@hono/node-server"].some((name) => name in deps)
        ? null
        : `Where your Worker is the website itself, put the plugin around its answers, in place of export default app:\n${lines(AROUND_THE_APP)}\n` +
          `     One that only stands in front of your website is this line alone:\n${lines(`export { default } from "${PACKAGE}/cloudflare";`)}\n` +
          `     Give that one all of your website (yourwebsite.com/*). Whoever is caught could still use what it never sees.\n` +
          `     Put compatibility_flags = ["nodejs_compat"] into its wrangler.toml as well: only then can it read a form that was compressed with Brotli.\n` +
          `     On Cloudflare's free plan a Worker answers 100,000 requests a day, and after that your visitors get an error. Set the route to "Fail open" in Cloudflare's dashboard, and add it there, not in wrangler.toml: each deployment from there sets it back. Or take the paid plan.\n` +
          `     More: https://github.com/vzdr/cantic-maze/blob/main/docs/cloudflare.md`;

// ---- An Express server.

const EXPRESS_APP = /^([ \t]*)(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::\s*[\w.]+\s*)?=\s*(?:\(?\s*(?:module\.)?exports(?:\.[\w$]+)?\s*=\s*)?(?:express|require\(\s*["']express["']\s*\))\(\s*\)\s*\)?\s*;?[ \t]*$/gm;

/** Where the app is made that a file's server answers with: the only one in it, or of several the one that is served. Null where that cannot be told. */
export function appIn(source: string): RegExpExecArray | null {
    const code = codeOf(source);
    const all = [...code.matchAll(EXPRESS_APP)];
    const isServed = (app: string) => new RegExp(`(?<![\\w$.])${app}\\.listen\\s*\\(|\\bcreateServer\\s*\\([^)]*(?<![\\w$.])${app}(?![\\w$])|(?:\\bmodule\\.exports\\s*=|\\bexport\\s+default)\\s*${app}(?![\\w$])`).test(code);
    const served = all.length > 1 ? all.filter((one) => isServed(one[2].replace(/\$/g, "\\$"))) : all;
    return served.length === 1 ? served[0] : null;
}

/** Adds the plugin to the file that starts an Express server, right after the app is made. */
export function wireExpress(source: string, moduleSyntax: boolean): string | null {
    const app = appIn(source);
    if (app === null) {
        return null;
    }
    const code = codeOf(source);
    const style = styleOf(source);
    // Up to the end of the app's own line, with whatever is noted beside it.
    const own = source.slice(app.index).split("\n", 1)[0];
    const [before, after] = [source.slice(0, app.index), source.slice(app.index + own.length)];
    // Without a semicolon a line that starts with a bracket would belong to this one.
    const end = /^\s*[([`/+-]/.test(code.slice(app.index + own.length)) ? ";" : style.end;
    const use = `${app[1]}${app[2]}.use(mazeNode())${end} // Cantic Maze: must stay first`;
    if (moduleSyntax || /^import\b(?!\s*[(.])/m.test(code)) {
        return withImport(`${before}${own}\n${use}${after}`, inStyle(`import { mazeNode } from "${PACKAGE}/node";`, style));
    }
    // Right above the app, where the app can see it: other places may lie in a function of their own, or in the middle of a line.
    return `${before}${app[1]}${inStyle(`const { mazeNode } = require("${PACKAGE}/node");`, style)}\n${own}\n${use}${after}`;
}

/** Takes out what puts the plugin in front of an app, whatever settings it is given there and over however many lines. In any other place it is left alone. */
function unwiredExpress(source: string): string {
    let rest = source;
    for (const name of loadsIn(source).flatMap((load) => (load.from === `${PACKAGE}/node` ? load.names : []))) {
        const uses = new RegExp(`^[ \\t]*[\\w$.]+\\.use\\(\\s*${name.replace(/\$/g, "\\$")}\\s*\\(`, "gm");
        for (const found of [...skeletonOf(rest).matchAll(uses)].reverse()) {
            const skeleton = skeletonOf(rest);
            const [end, own] = [found[0].indexOf("("), found[0].length - 1].map((at) => closedAt(skeleton, found.index + at));
            const newline = skeleton.indexOf("\n", end);
            const lineEnd = newline < 0 ? skeleton.length : newline;
            const isWhole = end >= 0 && /^[\s,]*$/.test(skeleton.slice(own + 1, end)) && /^[ \t]*;?[ \t]*$/.test(skeleton.slice(end + 1, lineEnd));
            // What an "if" is about without brackets around it cannot go without the "if".
            const isAbout = /(?:^|[\n;{}])\s*(?:(?:if|for|while)\s*\([^\n]*\)|[^\n]*\belse)\s*$/.test(skeleton.slice(0, found.index));
            if (isWhole && !isAbout) {
                rest = cutOut(rest, found.index, lineEnd);
            }
        }
    }
    return rest;
}

// ---- All of it, taken out again.

/** Whether something is loaded from the plugin's own file beside the layout. */
export const isTunnelsFile = (from: string): boolean => new RegExp(`(?:^|/)${TUNNELS_FILE}(?:\\.[jt]sx?)?$`).test(from);

/**
 * What the installer put into a file, taken out again, however that was laid out since. What is written in another way
 * stays, with the line that loads it. wasOneLine is whether the <body> of a layout was opened for it.
 */
export function unwired(source: string, wasOneLine = false): string {
    if (![PACKAGE, TUNNELS_FILE, "ClientMaxBodySize"].some((word) => source.includes(word))) {
        return source;
    }
    const rest = unwiredConfig(unwiredStart(unwiredExpress(unwiredLayout(source, isTunnelsFile, wasOneLine))));
    return withoutLoads(rest, (load) => load.from.startsWith(`${PACKAGE}/`) || isTunnelsFile(load.from));
}
