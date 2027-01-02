// What kind of website a folder holds, and where the plugin goes in it. This reads; it changes nothing.

import * as fs from "node:fs";
import * as path from "node:path";

import { codeOf, isUsed, loadsIn, skeletonOf, type Style, styleOf, valueAt } from "./code.js";
import { DEFAULT_ENDPOINT } from "./core.js";
import { binOf, exists, findUp, foldersUp, isIgnored, looksLikeNext, type PackageFile, packageFolder, packageOf, read, websitesIn } from "./folders.js";
import { isWordPress, LINE_BY_HAND, phpBelow, phpIn, PLACE_BY_HAND } from "./php.js";
import { FIRST, filesStarted, HOSTS_GO_BY, NEEDS_THE_PACKAGE, pluginFirst, TOOLS } from "./scripts.js";
import { appIn, INTO_A_WORKER, isAsNow, isFrontFile, isOurNextFile, lines, matchersFor, namedByTheirs, PACKAGE, settingOf, siteFile, sizeIn, START_LINE, whyNotInFront } from "./wiring.js";

/** A file's address in the website's folder as code writes it, on any computer. */
export const inCode = (file: string): string => file.split(path.sep).join("/");

/** The start of every line that runs this installer: the newest there is, also where an older one is installed. */
export const RUN = `npx ${PACKAGE}@latest`;

type Manager = "npm" | "pnpm" | "yarn" | "bun";

/** What kind of website a folder holds, and where the plugin goes in it. */
export interface Project {
    kind: "next" | "express" | "unknown";
    /** The file the plugin is wired into, relative to the folder. */
    file: string;
    /**
     * "create" a new file, "already" wired, "renew" a file an earlier installer wrote, "front": stand in front of
     * a proxy the website already has, "edit" one line into the file of an Express server, "line": one into the file that
     * starts any other, "script": have a program that is the whole server load the plugin first, or "manual".
     */
    action: "create" | "already" | "renew" | "front" | "edit" | "line" | "script" | "manual";
    /** Why the installer will not edit, when it will not. */
    reason: string;
    envFile: string;
    /** Whether the website reads that file by itself when it starts. */
    readsEnvFile: boolean;
    manager: Manager;
    /** Where the package.json is that names what the website loads, and the file in which its package manager notes what it put in. */
    packageDir: string;
    lock: string;
    installed: boolean;
    /** What package.json says of where the plugin comes from, "" where it does not name it. */
    from: string;
    module: boolean;
    /** The website's proxy file runs where Node's own parts are to be had, once it says so: there the plugin hears how the website answers. */
    inNode: boolean;
    /** Whether the website runs on a server of its own, as far as its folder says. */
    hasOwnServer: boolean;
    /** Whether its Next.js ends the live connections (WebSocket) that its code speaks of, once there is a file like the plugin's. */
    endsLive: boolean;
    /** An earlier file of the installer's own that the new one takes the place of. */
    replaces?: string;
    /** Something its owner should know before the website goes live. */
    note?: string;
    /** Something that only they can know, and that matters where the plugin's file is new. */
    unseen?: string;
    /** What puts the plugin in where the installer does not do it. */
    byHand?: string;
}

/** Nothing in a folder can take the plugin in. There may be another way to the website all the same, which needs nothing of its code. short is why, and no more. */
export class NoWayIn extends Error {
    constructor(
        readonly short: string,
        message = short,
    ) {
        super(message);
    }
}

/** Why there is none, and what else there is. Nothing was changed by then. */
const noWay = (why: string, how = ""): NoWayIn => new NoWayIn(`${why}.`, `${why}, so nothing was changed.${how === "" ? "" : ` ${how}`}`);

/** A website that runs on PHP, into whose folder this installer cannot put the plugin. It says how that is done. */
export class RunsOnPhp extends NoWayIn {
    /** isSealed is whether nothing can be added to its first page, by whomever: neither by its owner, nor by the file that is uploaded. */
    constructor(
        readonly wordpress: boolean,
        why = "",
        readonly isSealed = false,
    ) {
        super(wordpress ? "This is a WordPress website." : `This website runs on PHP${why}.`);
    }

    /** What to do instead. key is the website's own, when there is one already. */
    how(endpoint: string, key: string): string {
        const zip = `${endpoint}/cantic-maze.zip`;
        const theirs = key === "" ? "" : ` --key=${key}`;
        if (this.isSealed) {
            return `${this.message} Nothing was changed, and nobody was signed up.\nThe plugin can stand in front of your website instead, and needs nothing of its code:\n  ${RUN} yourwebsite.com --in-front`;
        }
        return this.wordpress
            ? `${this.message} It has a plugin of its own. With WordPress's command line:\n\n  wp plugin install ${zip} --activate\n  wp cantic-maze on${theirs}\n\nWithout it, get the plugin as a file at ${endpoint}, upload it under Plugins, Add New, and press Activate.`
            : `${this.message} It has a plugin of its own:\n\n  1. Unpack ${zip} beside your website's files, outside the public folder.\n  2. Put your website's key into CANTIC_SITE_KEY where PHP runs.\n  3. In the file that answers every request, usually index.php, ${PLACE_BY_HAND}, with the way from there to that folder in it:\n\n     ${LINE_BY_HAND}\n\nAt ${endpoint} you get the same file with your website's key already in it.`;
    }
}

function throwIfPhp(dir: string) {
    const wordpress = isWordPress(dir);
    const php = wordpress ? null : phpIn(dir);
    // A composer.json at the top may be there for tools, or for several websites below it.
    if (php !== null && php.places.length === 0 && !php.isThere && phpBelow(dir).length > 0) {
        throw new HoldsWebsites(websitesBelow(dir));
    }
    if (wordpress || php !== null) {
        throw new RunsOnPhp(wordpress);
    }
}

/** The file each package manager writes down in what it has installed. In a repository of several packages it lies at the top. */
const LOCKS: [file: string, manager: Manager][] = [
    ["pnpm-lock.yaml", "pnpm"],
    ["yarn.lock", "yarn"],
    ["bun.lock", "bun"],
    ["bun.lockb", "bun"],
    ["package-lock.json", "npm"],
];

/** The folder is no website itself. The ones that it holds lie in these folders of it. */
export class HoldsWebsites extends Error {
    constructor(readonly folders: string[]) {
        super(`This folder holds several packages. Go to the one of your website, and run this again there:\n${folders.map((one) => `  cd ${one}`).join("\n")}`);
    }

    /** The one that is meant, where there is no other. What only shows or tells something about a website is a website as well, and mostly another one. */
    get only(): string | null {
        const [first, ...others] = this.folders;
        return others.length === 0 && !/(?:^|[/_-])(?:docs?|documentation|storybook|styleguide|examples?|samples?|demos?|playground|sandbox|tests?|e2e)$/i.test(first) ? first : null;
    }
}

/** The websites below a folder that is none itself, by their folders in it: those in Node.js, and those in PHP. */
export const websitesBelow = (dir: string): string[] => [...new Set([...websitesIn(dir, true), ...phpBelow(dir)])].sort();

/** Stops where a folder only holds several packages, and says where the websites among them are. isNoWebsite is whether it is certain that it is none itself. */
function throwIfAbove(dir: string, isNoWebsite = false) {
    const inside = isNoWebsite ? websitesBelow(dir) : websitesIn(dir);
    if (inside.length > 0) {
        throw new HoldsWebsites(inside);
    }
}

// ---- The website's own code.

/** Beside a website's code there may be what was made of it, and what is handed out as it is. Further in, a folder by such a name is as good as any. */
const NOT_THEIR_CODE = ["dist", "build", "out", "coverage", "public", "static", "vendor"];
const MOST_FILES_READ = 4000;

/** The website's own code, as far as there is no end to it, nearest first. Not what a tool wrote there for itself, such as .pnp.cjs. */
export function codeFiles(dir: string): string[] {
    const files: string[] = [];
    const folders = [""];
    for (let folder = folders.shift(); folder !== undefined && files.length < MOST_FILES_READ; folder = folders.shift()) {
        let entries: fs.Dirent[] = [];
        try {
            entries = fs.readdirSync(path.join(dir, folder), { withFileTypes: true }).filter((entry) => !entry.name.startsWith("."));
        } catch {
            // A folder that may not be read has nothing to say.
        }
        files.push(...entries.filter((entry) => entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name)).map((entry) => path.join(folder, entry.name)));
        folders.push(...entries.filter((entry) => entry.isDirectory() && entry.name !== "node_modules" && !(folder === "" && NOT_THEIR_CODE.includes(entry.name))).map((entry) => path.join(folder, entry.name)));
    }
    return files.slice(0, MOST_FILES_READ);
}

/** The files of the website's that load something of the plugin's by one of these names. */
const loadingOurs = (dir: string, part: "next" | "node", names: string[]): string[] =>
    codeFiles(dir).filter((file) => {
        const code = codeOf(read(path.join(dir, file)) ?? "");
        return code.includes(`${PACKAGE}/${part}`) && names.some((name) => isUsed(name, code));
    });

/** What takes in something that may be large: a form with files, a page that reads what is sent to it itself, and a limit that somebody raised. */
const TAKES_MUCH = /type=(?:"file"|'file'|\{"file"\})|\bformData\(\)|multipart\/form-data|\b(?:busboy|formidable|multer|multiparty|raw-body|graphql-upload)\b|\bbodyParser\s*:\s*false\b|\b(?:sizeLimit|bodySizeLimit)\b/;
/** A file of the App Router that answers requests, and what it does so by where they bring something. Next.js sets no limit there. What signs people in has names and passwords sent to it, and no more. */
const ANSWERS = /(?:^|[/\\])route\.(?:\w+\.)*[jt]sx?$/;
const SIGNS_IN = /[/\\]auth[/\\]\[/;
const TAKES_A_BODY = /\bexport\s+(?:(?:async\s+)?function\s+|(?:const|let|var)\s+(?:\{[^}]*)?|\{[^}]*)\b(?:POST|PUT|PATCH)\b/;
/** What hands requests on to a server elsewhere, with all that they bring: any address but one of the website's own. */
const LEADS_AWAY = /\bdestination\s*:(?!\s*["'`]\/)/;
/** What stands on a line that says how large something may be. */
const HOW_LARGE = /size|limit|m[aá]x|larger|bigger|exceed/i;

/** Next.js 13 copies what is sent byte by byte for a middleware file, whatever is in that, and does nothing else meanwhile. Version 14 does not any more. */
const HOLDS_UP = " And people can send it files: with any middleware file Next.js 13 stands still for about two seconds over one of 12 MB, so this website is better off on a newer Next.js.";

/** Whether a Next.js website hands requests on to a server elsewhere, by its settings. */
const leadsAway = (dir: string): boolean => settingsOf(dir).some(({ code }) => /\brewrites\b/.test(code) && LEADS_AWAY.test(code));

/** Whether a Next.js website takes in what may be large, as far as its own code says, and the largest size for it that this names, in megabytes. */
export function uploadsIn(dir: string): { takes: boolean; named: number } {
    const all = codeFiles(dir).map((file) => ({ file, source: read(path.join(dir, file)) ?? "" }));
    const isAnswer = ({ file, source }: { file: string; source: string }) => ANSWERS.test(file) && !SIGNS_IN.test(file) && TAKES_A_BODY.test(codeOf(source));
    return {
        takes: all.some((one) => TAKES_MUCH.test(one.source) || isAnswer(one)) || leadsAway(dir),
        named: Math.max(0, ...all.map(({ source }) => sizeIn(source.split("\n").filter((line) => HOW_LARGE.test(line)).join("\n")))),
    };
}

/** Whether the ways into the maze are loaded anywhere in the website's code already. */
export const hasTunnels = (dir: string): boolean => loadingOurs(dir, "next", ["tunnels", "mazeTunnels"]).length > 0;

// ---- What the plugin's own files have to be like.

const LINTS = ["eslint.config.js", "eslint.config.mjs", "eslint.config.cjs", "eslint.config.ts", "eslint.config.mts", "eslint.config.cts", ".eslintrc.json", ".eslintrc.js", ".eslintrc.cjs", ".eslintrc.yml", ".eslintrc.yaml", ".eslintrc"];

/** The tools that a website has for how its files are written, and what is wrong in them. */
export interface Tools {
    /** What puts a file into the website's own way of writing: how it is run on a text, for a file of that name. */
    format: ((file: string) => string[]) | null;
    /** Biome's own file, where it is that. */
    biome: string | null;
    /** The folder of ESLint's package. */
    eslint: string | null;
}

/** Which of these a website has itself: named in its package.json, or at the top of its repository, set up, and installed. */
export function toolsIn(dir: string): Tools {
    const folders = foldersUp(dir);
    const all = folders.map((folder) => packageOf(folder) as (PackageFile & { eslintConfig?: unknown }) | null);
    const isSetUp = (files: string[]) => folders.some((folder) => files.some((file) => exists(path.join(folder, file))));
    const bin = (name: string, command: string) => (all.some((one) => name in { ...one?.dependencies, ...one?.devDependencies }) ? binOf(dir, name, command) : null);
    const biome = isSetUp(["biome.json", "biome.jsonc"]) ? bin("@biomejs/biome", "biome") : null;
    const prettier = biome === null ? bin("prettier", "prettier") : null;
    const eslint = isSetUp(LINTS) || all.some((one) => one?.eslintConfig !== undefined) ? bin("eslint", "eslint") : null;
    return {
        format: biome !== null ? (file) => [biome, "check", "--write", `--stdin-file-path=${inCode(file)}`] : prettier !== null ? (file) => [prettier, "--stdin-filepath", file] : null,
        biome,
        eslint: eslint === null ? null : path.dirname(findUp(dir, "node_modules", "eslint", "package.json") ?? eslint),
    };
}

/** How the website's code is written, by the first of its files that shows it. What lies at the top is often some tool's, and is asked last. Null where nothing shows it. */
export function styleHere(dir: string): Style | null {
    const files = codeFiles(dir);
    const inside = files.filter((file) => file.includes(path.sep));
    for (const file of [...inside, ...files.filter((one) => !inside.includes(one))]) {
        const source = read(path.join(dir, file)) ?? "";
        if (/(?:\bfrom|\brequire\()\s*["']/.test(source) && /^(?:\t| {2})/m.test(source) && !source.includes("Cantic Maze")) {
            return styleOf(source);
        }
    }
    return null;
}

// ---- Next.js.

export const NEXT_CONFIGS = ["next.config.ts", "next.config.mjs", "next.config.js", "next.config.cjs", "next.config.mts"];
/** What Next.js takes for code where a website says nothing else. */
const NEXT_ENDINGS = ["ts", "tsx", "js", "jsx"];
const KEEPS_PARTS = /\b(?:cacheComponents|dynamicIO)\s*:\s*true\b/;
/** What says that a website runs at a host which puts its proxy file somewhere else than the rest. */
const HOSTED_ELSEWHERE = [".vercel", "vercel.json", "netlify.toml", ".netlify", "wrangler.toml", "wrangler.jsonc", "open-next.config.ts"];
/** The oldest Next.js that lets a proxy answer, and the oldest that the plugin is tried out with. */
const OLDEST_NEXT = 1301;
const OLDEST_TRIED = 1400;

/** The first two numbers in a version or version range, as one: 15.5 comes to 1505. 0 where there are none. */
function versionOf(version: string | undefined): number {
    const match = /(\d+)(?:\.(\d+))?/.exec(version ?? "");
    return match ? Number(match[1]) * 100 + Number(match[2] ?? 0) : 0;
}

/** Which version of a package lies in the website's folder, or nothing. */
export function installedVersion(dir: string, name: string): string {
    try {
        return String((JSON.parse(read(findUp(dir, "node_modules", name, "package.json") ?? "") ?? "{}") as { version?: unknown }).version ?? "");
    } catch {
        return "";
    }
}

/** What a website's settings for Next.js say, each with its file. */
const settingsOf = (dir: string): { file: string; code: string; source: string }[] =>
    NEXT_CONFIGS.flatMap((file) => {
        const source = read(path.join(dir, file));
        return source === null ? [] : [{ file, source, code: codeOf(source) }];
    });

/** Whether a website keeps parts of its pages (cacheComponents). */
export const keepsParts = (dir: string): boolean => settingsOf(dir).some(({ code }) => KEEPS_PARTS.test(code));

/** The endings of the files that Next.js takes for the website's code, where it says so itself. */
function endingsOf(dir: string): string[] {
    for (const { code, source } of settingsOf(dir)) {
        const found = /\bpageExtensions\s*:/.exec(code);
        const said = found === null ? undefined : valueAt(source, found.index + found[0].length);
        if (Array.isArray(said)) {
            return said.filter((one): one is string => typeof one === "string" && /^(?:[\w-]+\.)*[jt]sx?$/.test(one));
        }
    }
    return NEXT_ENDINGS;
}

/** What stands at a place in code for a text: that text, "" for nothing at all, or null where it has to be worked out. A name counts for what it is given in the same file. */
function textAt(source: string, at: number, isName = false): string | null {
    const written = valueAt(source, at);
    if (typeof written === "string") {
        return written;
    }
    const code = codeOf(source);
    const word = /^\s*([\w$]+)\s*(?=[,;}\n]|$)/.exec(code.slice(at))?.[1] ?? "";
    if (["undefined", "null", "false"].includes(word)) {
        return "";
    }
    const given = word === "" || isName ? null : new RegExp(`\\b(?:const|let|var)\\s+${word.replace(/\$/g, "\\$")}\\s*(?::[^=;\\n]*)?=(?!=)`).exec(code);
    return given === null ? null : textAt(source, given.index + given[0].length, true);
}

/** Where settings give something by this name: "name: x", "name" alone among others, or "settings.name = x". What only declares or reads it is none. */
function placesOf(name: string, code: string): number[] {
    const after = (pattern: RegExp) => [...code.matchAll(pattern)].map((found) => found.index + found[0].length);
    return [
        ...after(new RegExp(`(?<![\\w$.])(?<!\\b(?:const|let|var)\\s+)(?<!\\?\\s*)(["']?)${name}\\1\\s*:`, "g")),
        ...after(new RegExp(`\\.${name}\\s*=(?!=)`, "g")),
        ...[...code.matchAll(new RegExp(`[{,]\\s*(?=${name}\\s*[,}])`, "g"))].map((found) => found.index + found[0].length),
    ];
}

/** Under which path of a larger website this one lives (basePath): "" where it certainly has its address to itself, and null for what only shows once it is built. */
function pathOf(source: string): string | null {
    const said = placesOf("basePath", codeOf(source)).map((at) => textAt(source, at));
    return said.includes(null) ? null : (said.find((one) => one !== "") ?? "");
}

/**
 * The file in which Next.js runs behind a server of the website's own that speaks HTTP/2. Next.js itself, up to 16.5 at the least, answers every request there with an
 * error as soon as a website has a proxy file, whatever is in it: it takes ":method" and the like for headers.
 */
function serverOverHttp2(dir: string): string | undefined {
    const files = codeFiles(dir).map((file) => ({ file, code: codeOf(read(path.join(dir, file)) ?? "") }));
    const loads = /(?:\bimport\s+(?:\*\s*as\s+)?|\b(?:const|let|var)\s+)(?:([\w$]+)|\{([^}]*)\})\s*(?:=\s*(?:await\s+import|require)\s*\(\s*|from\s*)["'](?:node:)?http2["']/g;
    const isOne = (code: string) =>
        [...code.matchAll(loads)].some(([, all, some]) => (all !== undefined ? new RegExp(`(?<![\\w$.])${all.replace(/\$/g, "\\$")}\\s*\\.\\s*create(?:Secure)?Server\\s*\\(`).test(code) : /\bcreate(?:Secure)?Server\b/.test(some)));
    const runsNext = ({ code }: { code: string }) => loadsIn(code).some((load) => load.from === "next" && load.names.some((name) => new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}\\s*\\(`).test(code)));
    return files.some(runsNext) ? files.find(({ code }) => isOne(code))?.file : undefined;
}

/** What keeps a live connection (WebSocket), by the names of packages and in code. */
const LIVE_PACKAGES =
    /^(?:ws|websocket|socket\.io(?:-client)?|engine\.io(?:-client)?|sockjs(?:-client)?|reconnecting-websocket|react-use-websocket|partysocket|graphql-ws|subscriptions-transport-ws|@microsoft\/signalr|@rails\/actioncable|phoenix|colyseus(?:\.js)?|@colyseus\/.+|centrifuge|mqtt|y-websocket|@hocuspocus\/.+|laravel-echo|faye(?:-websocket)?|primus|@feathersjs\/socketio.*)$/;
const LIVE_IN_CODE = /\bnew\s+WebSocket\b|\bWebSocketServer\b|\bwsLink\b|\bwss?:\/\/|["'`]upgrade["'`]|["'`/]socket\.io\b|\bsource\s*:\s*["'`][^"'`\n]*\/(?:ws|wss|websockets?|sockets?|cable)\b/;

/** Whether a website's packages or its code speak of live connections. */
const speaksOfLive = (dir: string): boolean => {
    const { dependencies, devDependencies } = packageOf(dir) ?? {};
    return Object.keys({ ...dependencies, ...devDependencies }).some((name) => LIVE_PACKAGES.test(name)) || codeFiles(dir).some((file) => LIVE_IN_CODE.test(codeOf(read(path.join(dir, file)) ?? "")));
};

/** What there is for a website without a server, and for one that has a server which this installer does not see: whoever put the package in means it. */
const HOW = `where you run its web server yourself this says how: ${RUN} yourwebsite.com --in-front. Behind Cloudflare it is a Worker: https://www.npmjs.com/package/${PACKAGE}`;
const IN_FRONT = `It can stand in front of it instead: ${HOW}`;
const IF_BEHIND = `If this is a website all the same, the plugin can stand in front of it: ${HOW}`;
/** Many an application is one package with a command that starts it, and nothing here says so. */
const IF_STARTED = `\nIs it an application that a command starts? Install ${PACKAGE} in this folder, and start it with this before the command: NODE_OPTIONS="${FIRST}". ${NEEDS_THE_PACKAGE}`;
const NEVERTHELESS = `\nDoes it run on a server of its own as well? Install ${PACKAGE} there first, and run this again.`;

/** Stops where Next.js would never ask the plugin, or not at the addresses the maze service knocks at. isMeant is whether somebody put the package in already. */
function throwIfNeverAsked(dir: string, version: number, isInstalled: boolean, isMeant: boolean) {
    const settings = settingsOf(dir);
    const nothing = "so nothing was changed.";
    if (version > 0 && (version < 1300 || (version < OLDEST_NEXT && isInstalled))) {
        throw noWay(`This website runs on Next.js ${Math.floor(version / 100)}.${version % 100}. The plugin needs version 13.1 or newer, and is tried out with 14, 15 and 16`);
    }
    // However it is written: by a condition, or by way of a name.
    const putOut = settings.find(({ code }) => /["'`]export["'`]/.test(code) && /\boutput\b/.test(code));
    const isAlways = putOut !== undefined && settingOf(putOut.source, "output") === "export";
    if (putOut !== undefined && (isAlways || !isMeant)) {
        throw noWay(`This website ${isAlways ? "is" : "can be"} put out as plain files (output: "export" in ${putOut.file}), and there is no server then that the plugin could run in`, `${IN_FRONT}${isAlways ? "" : NEVERTHELESS}`);
    }
    // Next.js asks its proxy for nothing outside of that path, and the maze service knocks at the top.
    const alone = "The plugin only works on a website that has its address to itself";
    const under = settings.map(({ file, source }) => ({ file, at: pathOf(source) }));
    const certain = under.find(({ at }) => at !== null && at !== "");
    if (certain !== undefined) {
        throw new Error(`This website lives under ${certain.at} of a larger one (basePath). ${alone}, ${nothing}`);
    }
    const unsure = under.find(({ at }) => at === null);
    if (unsure !== undefined && !isMeant) {
        throw new Error(`This website may live under a path of a larger one: what basePath is in ${unsure.file} only shows once it is built. ${alone}, ${nothing}\nIs it empty where your website runs? Install ${PACKAGE} there first, and run this again.`);
    }
    const http2 = serverOverHttp2(dir);
    if (http2 !== undefined && !isMeant) {
        throw noWay(
            `This website runs behind a server of its own that speaks HTTP/2 (${inCode(http2)}). Next.js answers every request there with an error as soon as a website has a proxy file, and the plugin is one`,
            `${IN_FRONT}\nIs that another server, and Next.js answers over HTTP/1.1? Install ${PACKAGE} there first, and run this again.`,
        );
    }
}

function nextProject(dir: string, base: Omit<Project, "kind" | "file" | "action" | "envFile" | "readsEnvFile">, asked: string, isStaying: boolean): Project {
    const installed = installedVersion(dir, "next");
    // A version that cannot be read ("latest", "canary") is a recent one.
    const version = versionOf(installed) || versionOf(asked);
    if (isStaying) {
        throwIfNeverAsked(dir, version, installed !== "", base.installed);
    }
    const name = version === 0 || version >= 1600 ? "proxy" : "middleware";
    // Next.js looks for the file beside the folder the pages are in, and at the top first.
    const has = (folder: string) => ["app", "pages"].some((pages) => exists(path.join(dir, folder, pages)));
    const folders = has("") ? [""] : has("src") ? ["src"] : ["", "src"];
    const endings = endingsOf(dir);
    const wanted = exists(path.join(dir, "tsconfig.json")) ? "ts" : "js";
    const ending = [wanted, "ts", "js", "tsx", "jsx"].flatMap((one) => endings.find((other) => other === one || other.endsWith(`.${one}`)) ?? [])[0];
    if (ending === undefined && isStaying) {
        throw new Error("The settings of this website (pageExtensions) name no ending that a file with code in it could have, so nothing was changed.");
    }
    const hasOwnServer = !HOSTED_ELSEWHERE.some((file) => exists(path.join(dir, file)));
    // Mended in version 15. What a host answers for a website it may leave to another server altogether.
    const mayEndLive = version > 0 && version < 1500 && hasOwnServer;
    const endsLive = mayEndLive && speaksOfLive(dir);
    const project: Project = {
        ...base,
        kind: "next",
        file: path.join(folders[0], `${name}.${ending}`),
        action: "create",
        envFile: ".env.local",
        readsEnvFile: true,
        // The newer kind of file always runs in Node. The older one can since version 15.5, where the website has a server of its own.
        inNode: name === "middleware" && version >= 1505 && hasOwnServer,
        hasOwnServer,
        endsLive,
        ...(mayEndLive && !endsLive && leadsAway(dir)
            ? {
                  unseen: `Does an app keep a live connection (WebSocket) open to this website? Nothing in your code speaks of one, and Next.js ${Math.floor(version / 100)} ends each one that a middleware file is asked about: the plugin's is asked about all. If one does, the matcher for that is in the README, under "Live connections on Next.js 13 and 14": https://www.npmjs.com/package/${PACKAGE}`,
              }
            : {}),
        ...(version > 0 && version < OLDEST_TRIED
            ? { note: `This website runs on Next.js 13. The plugin is tried out with 14, 15 and 16: look through your website once before it goes live.${uploadsIn(dir).takes ? HOLDS_UP : ""}` }
            : {}),
    };
    // A file called "proxy" means nothing to an older Next.js: it may be anything of the website's.
    const known = name === "proxy" ? ["proxy", "middleware"] : ["middleware"];
    const candidates = folders.flatMap((folder) => known.flatMap((called) => endings.map((one) => path.join(folder, `${called}.${one}`))));
    for (const candidate of candidates) {
        const content = read(path.join(dir, candidate));
        if (content === null) {
            continue;
        }
        const isOurs = isOurNextFile(content);
        const isOlderKind = name === "proxy" && path.basename(candidate).startsWith("middleware");
        if (isOurs && isOlderKind) {
            // Next.js has another name for this file now, and nothing of the website's is in it.
            return { ...project, replaces: candidate, file: path.join(path.dirname(candidate), path.basename(candidate).replace(/^middleware/, "proxy")), action: "renew" };
        }
        project.file = candidate;
        if (isOurs) {
            // Untouched since the installer wrote it: it is written again as it is written now.
            project.action = isAsNow(content, isOlderKind ? "middleware" : name, project.inNode, matchersFor(endsLive).usual) ? "already" : "renew";
        } else if (content.includes(PACKAGE)) {
            project.action = "already";
        } else {
            if (namedByTheirs(content, true) === undefined) {
                // Theirs is asked about every address already.
                project.unseen = undefined;
            }
            // Somebody may have put the plugin in front in a file of its own.
            const elsewhere = loadingOurs(dir, "next", ["mazeFirst", "mazeProxy", "inFrontOf"]).filter((file) => !isFrontFile(file, read(path.join(dir, file)) ?? ""));
            const why = elsewhere.length > 0 ? "" : whyNotInFront(candidate, content, exists(path.join(dir, siteFile(candidate))));
            project.action = elsewhere.length > 0 ? "already" : why === "" ? "front" : "manual";
            project.reason = why;
        }
        break;
    }
    return project;
}

/** The layouts of a website with the pages' <body> in them, and the folder they are all in. A website without one keeps its pages another way. */
export function layoutsOf(dir: string): { app: string; files: string[] } {
    const app = ["app", path.join("src", "app")].find((folder) => exists(path.join(dir, folder))) ?? "";
    const all = app === "" ? [] : codeFiles(dir).filter((file) => file.startsWith(`${app}${path.sep}`) && /^layout\.(?:[\w-]+\.)*[jt]sx?$/.test(path.basename(file)));
    const withBody = all.filter((file) => skeletonOf(read(path.join(dir, file)) ?? "").includes("</body>"));
    // Where the body is made in another file, the first layout is where to look for it.
    return { app, files: withBody.length > 0 ? withBody : all.filter((file) => path.dirname(file) === app).slice(0, 1) };
}

// ---- Everything else.

const EXPRESS_ENTRIES = ["server.js", "server.mjs", "server.ts", "app.js", "app.mjs", "app.ts", "index.js", "index.mjs", "index.ts", "src/server.js", "src/server.ts", "src/app.js", "src/app.ts", "src/index.js", "src/index.ts"];

/** What makes plain files for a browser out of a website's code. They need no server of their own. What the others are built with comes last. */
const MAKES_FILES: [name: string, called: string][] = [
    ["astro", "Astro"],
    ["@sveltejs/kit", "SvelteKit"],
    ["@docusaurus/core", "Docusaurus"],
    ["vitepress", "VitePress"],
    ["vuepress", "VuePress"],
    ["hexo", "Hexo"],
    ["react-scripts", "Create React App"],
    ["gatsby", "Gatsby"],
    ["@angular/core", "Angular"],
    ["@vue/cli-service", "Vue CLI"],
    ["parcel", "Parcel"],
    ["@11ty/eleventy", "Eleventy"],
    ["vite", "Vite"],
];
/** What makes an app out of it, for a phone or a desk. The server that it talks to is another project. */
const MAKES_APPS: [name: string, called: string][] = [["expo", "Expo"], ["react-native", "React Native"], ["electron", "Electron"]];
/** What answers requests on a server, by the names of the packages that do. */
const SERVES =
    /^(?:n8n|directus|node-red|verdaccio|fastify|koa|hono|elysia|polka|restify|connect|h3|srvx|nitro|nitropack|nuxt|astro|vike|micro|sails|ws|wrangler|graphql-yoga|apollo-server.*|@apollo\/server|@hapi\/hapi|@hono\/.+|@nestjs\/.+|@sveltejs\/kit|@remix-run\/.+|@react-router\/(?:node|serve|express|cloudflare)|@tanstack\/.*start|@adonisjs\/core|@feathersjs\/.+|@angular\/ssr|@solidjs\/start|@builder\.io\/qwik-city)$/;
const RUNS_A_SERVER = /(?:^|[\s&;|])(?:node|nodemon|tsx|ts-node|bun|deno|pm2)\s/;
/** What starts a server in code, and where that says nothing of the website itself. */
const LISTENS = /\bcreate(?:Secure)?Server\s*\(|\.listen\s*\(/;
const ONLY_TRIES = /(?:^|[/\\])(?:tests?|__tests__|e2e|examples?|fixtures|mocks?|__mocks__)[/\\]|\.(?:test|spec)\.\w+$/;

/** Whether what can have a server makes plain files here all the same: Astro where its settings name no adapter, SvelteKit where they load the one for files. */
function isPutOut(dir: string, name: string): boolean {
    const settings = (called: string) => ["js", "mjs", "cjs", "ts", "mts", "cts"].map((ending) => codeOf(read(path.join(dir, `${called}.config.${ending}`)) ?? "")).join("\n");
    return name === "astro" ? !/\badapter\b/.test(settings("astro")) : name === "@sveltejs/kit" && `${settings("svelte")}\n${settings("vite")}`.includes("@sveltejs/adapter-static");
}

/** What puts a website on a host that starts no server for it, and only calls pieces of it. What puts it on a server in Node has another name. */
const PUTS_ELSEWHERE = /^@(?:sveltejs\/adapter-|astrojs\/|react-router\/)(vercel|netlify|cloudflare)$|^@(vercel|netlify)\/.*react-router$/;
const PUTS_ON_NODE = /^(?:@sveltejs\/adapter-node|@astrojs\/node|@react-router\/(?:serve|express))$/;

/** A website's own code without what only tries it out, as far as it says something (codeOf). */
const codeIn = (dir: string): string[] => codeFiles(dir).filter((file) => !ONLY_TRIES.test(file)).map((file) => codeOf(read(path.join(dir, file)) ?? ""));

// ---- A Worker at Cloudflare.

const WORKERS_SETTINGS = ["wrangler.jsonc", "wrangler.json", "wrangler.toml"];
/** Where such settings name its code. Those of a website of plain files name none, and the plugin has no place in code of another language. */
const WORKERS_CODE = /(?:^|[{,])[ \t]*"?main"?[ \t]*[:=][ \t]*["'][^"'\n]*\.[cm]?[jt]sx?["']/m;
/** What makes a website for Cloudflare as well, and puts its Worker together by itself, and what runs in Node. */
const MAKES_ITS_OWN = ["@sveltejs/kit", "nuxt", "astro", "koa", "fastify", "@nestjs/core", "@hono/node-server"];

/**
 * Whether there is a Worker in a folder. The tool that makes one says so. Many do not have that among the packages of this folder, but on their computer or at the top of their repository. Then the Worker's
 * settings say it, where nothing else in the folder starts a server: beside a website in Node they are those of something else.
 */
export function holdsWorker(dir: string, deps?: Record<string, string>): boolean {
    const { dependencies = {}, devDependencies = {} } = deps === undefined ? (packageOf(dir) ?? {}) : { dependencies: deps };
    const has = (name: string) => name in dependencies || name in devDependencies;
    if (MAKES_ITS_OWN.some(has)) {
        return false;
    }
    const namesCode = () => !exists(path.join(dir, "Cargo.toml")) && WORKERS_SETTINGS.some((file) => WORKERS_CODE.test(read(path.join(dir, file)) ?? ""));
    return has("wrangler") || (namesCode() && !codeIn(dir).some((one) => LISTENS.test(one)));
}

/** Stops where nothing runs that the plugin could stand in: a website of plain files, an app, a library, or a website in another language. */
function throwIfNoServer(dir: string, deps: Record<string, string>, scripts: Record<string, string>) {
    const code = codeIn(dir);
    const isServed = holdsWorker(dir, deps) || Object.keys(deps).some((name) => SERVES.test(name) && !isPutOut(dir, name)) || Object.entries(scripts).some(([name, script]) => /^(?:start|serve|server|prod)/.test(name) && RUNS_A_SERVER.test(script));
    if (PACKAGE in deps) {
        return;
    }
    if (code.some((one) => /\bBun\s*\.\s*serve\s*\(/.test(one))) {
        throw noWay("This website runs on Bun's own server (Bun.serve), and the plugin runs in Node.js", `${IN_FRONT}${NEVERTHELESS}`);
    }
    const hosts = Object.keys(deps).flatMap((name) => PUTS_ELSEWHERE.exec(name)?.slice(1).filter(Boolean) ?? []);
    if (hosts.length > 0 && !Object.keys(deps).some((name) => PUTS_ON_NODE.test(name))) {
        const host = `${hosts[0][0].toUpperCase()}${hosts[0].slice(1)}`;
        throw noWay(`This website is put on ${host}, which starts no server for it that the plugin could stand in front of`, `On ${host} it works with Next.js only. ${IN_FRONT}${NEVERTHELESS}`);
    }
    if (isServed) {
        return;
    }
    const made = MAKES_FILES.find(([name]) => name in deps);
    if (made !== undefined) {
        throw noWay(`This website is made into plain files by ${made[1]}, and there is no server here that the plugin could run in`, `${IN_FRONT}${NEVERTHELESS}`);
    }
    const app = MAKES_APPS.find(([name]) => name in deps);
    if (app !== undefined) {
        throw noWay(`This is an app made with ${app[1]}, and no website`, `Run this in the folder of the website or the API that it talks to.${NEVERTHELESS}`);
    }
    if (!code.some((one) => LISTENS.test(one))) {
        throwIfAbove(dir, true);
        throw noWay("Nothing in this folder starts a server in Node.js that the plugin could run in", `${IF_BEHIND}${IF_STARTED}${NEVERTHELESS}`);
    }
}

function expressProject(dir: string, base: Omit<Project, "kind" | "file" | "action" | "envFile" | "readsEnvFile">, deps: Record<string, string>, scripts: string): Project {
    const project: Project = {
        ...base,
        kind: "express",
        file: "",
        action: "manual",
        reason: "the file that starts your server could not be picked out with certainty",
        envFile: ".env",
        readsEnvFile: "dotenv" in deps || scripts.includes("--env-file"),
    };
    // The plugin may stand in a file of its own as well.
    const wired = [...loadingOurs(dir, "node", ["mazeNode"]), ...EXPRESS_ENTRIES.filter((file) => (read(path.join(dir, file)) ?? "").includes(PACKAGE))][0];
    if (wired !== undefined) {
        return { ...project, file: wired, action: "already", reason: "" };
    }
    const matches = EXPRESS_ENTRIES.filter((file) => appIn(read(path.join(dir, file)) ?? "") !== null);
    if (matches.length === 1) {
        return { ...project, file: matches[0], action: "edit", reason: "" };
    }
    if (matches.length === 0) {
        throwIfAbove(dir);
    }
    return startedProject(dir, project, deps);
}

// ---- Any other server in Node.js.

/** The file behind the command of a program out of node_modules, from the website's folder on. */
export function fileOfTool(dir: string, tool: string): string | null {
    const file = binOf(dir, TOOLS[tool].from, tool);
    const at = file === null ? "" : inCode(path.relative(dir, file));
    return file === null ? null : at.startsWith(".") ? at : `./${at}`;
}

/** The files in the website's folder that a host starts it by. */
const hostsFiles = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile() && HOSTS_GO_BY.test(entry.name)).map((entry) => entry.name);

const byNode = (file: string) => `${NEEDS_THE_PACKAGE}\n${lines(`node ${FIRST} ${file}`)}`;

/** What frameworks make out of a website to start it by, and what of its code runs in that before anybody comes. The server itself is nowhere in it. */
const MADE_TO_START: [name: string, called: string, file: string, place: string][] = [
    ["nuxt", "Nuxt", ".output/server/index.mjs", `Make a file server/plugins/maze.ts of these lines:\n${lines(`${START_LINE}\n\nexport default defineNitroPlugin(() => undefined);`)}`],
    ["@sveltejs/kit", "SvelteKit", "build", `Put this into src/hooks.server.ts, or make that file of it:\n${lines(START_LINE)}`],
    ["astro", "Astro", "dist/server/entry.mjs", ""],
];

/** Why nothing is edited where a website is started in a way that is not known here, and what is left to its owner: a line in the code, or a word to Node. */
function startByHand(dir: string, deps: Record<string, string>): Pick<Project, "reason" | "byHand"> {
    const program = Object.keys(TOOLS).find((tool) => TOOLS[tool].from in deps);
    if (program !== undefined) {
        const file = `${fileOfTool(dir, program) ?? `<the file of ${program}>`}${TOOLS[program].given}`;
        return { reason: `the whole server is ${program}, and none of it is in your code`, byHand: `Have Node load the plugin before it. ${byNode(file)}` };
    }
    const made = MADE_TO_START.find(([name]) => name in deps);
    if (made === undefined) {
        const place = `Put this into the file that starts your server, below what it loads:\n${lines(START_LINE)}`;
        return { reason: "it is not certain which of your files starts the server", byHand: `${place}\n     Or have Node load it before your code. ${byNode("<the file that starts your server>")}` };
    }
    const [, called, file, place] = made;
    return { reason: `${called} makes the server when it builds your website`, byHand: `${place === "" ? "Have Node load the plugin before your code." : `${place}\n     Or have Node load it before your code.`} ${byNode(file)}` };
}

/** What was made from other code: that says so itself, and is made anew with the next change. */
const WAS_MADE = /\bsourceMappingURL=|Object\.defineProperty\(exports, ["']__esModule["']/;

/**
 * The file of the website's own that starts its server: what its scripts have Node run, or what that was made from. Null where that is not certain, and then nobody's code is
 * touched. A page may have a script by the same name: that is none of a server's, and is loaded by a page.
 */
function startingFile(dir: string, manifest: string): string | null {
    const files = codeFiles(dir);
    const without = (file: string) => file.replace(/\.[cm]?[jt]sx?$/, "");
    const named = (name: string) => files.filter((file) => without(inCode(file)) === name);
    const pages = read(path.join(dir, "index.html")) ?? "";
    const isServer = (file: string) => /\bserve\s*\(/.test(codeOf(read(path.join(dir, file)) ?? "")) || LISTENS.test(codeOf(read(path.join(dir, file)) ?? ""));
    const all = filesStarted(manifest).map((said) => {
        const main = (packageOf(dir) as { main?: string } | null)?.main ?? "index.js";
        const started = path.posix.normalize(said.replace(/\\/g, "/")).replace(/\/$/, "");
        const name = without(started === "." ? path.posix.normalize(main) : started);
        const own = [...named(name), ...(name === started ? named(`${name}/index`) : [])].filter((file) => !isIgnored(dir, file) && !WAS_MADE.test(read(path.join(dir, file)) ?? ""));
        // Of two by the same name one was made from the other.
        const [written] = [own.filter((file) => /\.[cm]?tsx?$/.test(file)), own].filter((some) => some.length === 1).flat();
        if (own.length > 0) {
            return written;
        }
        const [folder, ...inside] = name.split("/");
        const from = inside.length === 0 ? [] : [["src", ...inside], inside].flatMap((parts) => named(parts.join("/"))).filter((file) => isServer(file) && !pages.includes(inCode(file)));
        return folder !== "" && from.length === 1 ? from[0] : undefined;
    });
    const [file, ...others] = new Set(all);
    return file === undefined || others.length > 0 ? null : file;
}

/** The oldest Node.js that the plugin runs in, and that can load something first. */
const OLDEST_NODE = 20;

/** Where the website's folder says that it runs on an older Node.js: with something to load first that would not even start. */
function onOlderNode(dir: string): string | undefined {
    const said = [".nvmrc", ".node-version"].map((file) => ({ file, version: /^v?(\d+)/.exec((read(path.join(dir, file)) ?? "").trim())?.[1] }));
    const images = hostsFiles(dir).flatMap((file) => [...(read(path.join(dir, file)) ?? "").matchAll(/^FROM\s+(?:--\S+\s+)*(?:\S+\/)?node:(\d+)/gim)].map(([, version]) => ({ file, version })));
    const asked = { file: "package.json", version: /^[v^~]?(\d+)(?:\.[\dx*]+)*$/.exec(packageOf(dir)?.engines?.node ?? "")?.[1] };
    const found = [...said, ...images, asked].find(({ version }) => version !== undefined && Number(version) < OLDEST_NODE);
    return found === undefined ? undefined : `it runs on Node.js ${found.version} (${found.file}), and the plugin needs version ${OLDEST_NODE} or newer`;
}

/** The files of that kind in which the plugin is named. */
export const hostsNaming = (dir: string, name: string): string[] => hostsFiles(dir).filter((file) => (read(path.join(dir, file)) ?? "").includes(name));

/** Whether a build that is known by this can take the line: Rollup, and what took its place, makes no single file of code that loads something later on, and TypeScript that writes modules of 2015 knows no such word. */
const takesLine = (dir: string, deps: Record<string, string>): boolean => !["rollup", "rolldown"].some((name) => name in deps) && !/"module"\s*:\s*"es(?:6|2015)"/i.test(codeOf(read(path.join(dir, "tsconfig.json")) ?? ""));

/** A website on any other server: the plugin goes into the file that starts it (start.ts), or in front of a program that is all of the server. */
function startedProject(dir: string, project: Project, deps: Record<string, string>): Project {
    const wired = codeFiles(dir).find((file) => codeOf(read(path.join(dir, file)) ?? "").includes(`${PACKAGE}/start`));
    const source = read(path.join(dir, "package.json")) ?? "";
    if (wired !== undefined || source.includes(`${PACKAGE}/start`)) {
        return { ...project, file: wired ?? "package.json", action: "already", reason: "" };
    }
    const older = onOlderNode(dir);
    if (older !== undefined) {
        return { ...project, reason: older, byHand: "Once your website runs on a newer one, run this again." };
    }
    if (pluginFirst(source, (tool) => fileOfTool(dir, tool)).names.length > 0) {
        return { ...project, file: "package.json", action: "script", reason: "" };
    }
    // A framework's own server is nowhere in the website's code, whatever its scripts say.
    const file = MADE_TO_START.some(([name]) => name in deps) || !takesLine(dir, deps) ? null : startingFile(dir, source);
    if (file !== null) {
        return { ...project, file, action: "line", reason: "" };
    }
    // For Express there are lines of its own (manualStep in cli.ts).
    return project.kind === "express" ? project : { ...project, ...startByHand(dir, deps) };
}

/**
 * Looks at a folder and decides where the plugin goes. isStaying is whether the plugin is to
 * run there: where it could do nothing this stops, but for somebody who takes it out again.
 */
export function detect(dir: string, isStaying = true): Project {
    const packageDir = packageFolder(dir);
    if (packageDir === null) {
        throwIfPhp(dir);
        throwIfAbove(dir, true);
        if (isStaying && holdsWorker(dir, {})) {
            throw new Error(`This is a Cloudflare Worker without a package.json. The plugin is a package, so it needs one. Run this here, and then the same line again:\n  npm init -y\nNothing was changed.`);
        }
        const short = `There is no website in ${dir} that is known here.`;
        throw new NoWayIn(
            short,
            `${short} Run it in the folder with your website's code, whatever language that is in.\n` +
                `To see it at work on this computer first, with nothing to set up:\n  ${RUN} demo\n` +
                `If you have no code here, as with a WordPress or a shop, add your website on this page. It finds the way that fits:\n  ${DEFAULT_ENDPOINT}\nIf your website's code is somewhere else, this says how to put the plugin in front of it:\n  ${RUN} yourwebsite.com --in-front`,
        );
    }
    let pkg: PackageFile;
    try {
        pkg = JSON.parse(read(path.join(packageDir, "package.json")) ?? "") as PackageFile;
    } catch {
        throw new Error(`The package.json in ${packageDir} cannot be read.`);
    }
    const deps = { ...pkg.devDependencies, ...pkg.dependencies };
    const locks = foldersUp(dir).flatMap((folder) => LOCKS.filter(([file]) => exists(path.join(folder, file))).map(([file, manager]) => ({ lock: path.join(folder, file), manager })));
    const { lock, manager } = locks[0] ?? { lock: path.join(packageDir, "package-lock.json"), manager: "npm" as const };
    const base = { manager, lock, packageDir, installed: PACKAGE in deps, from: deps[PACKAGE] ?? "", module: pkg.type === "module", reason: "", inNode: false, hasOwnServer: true, endsLive: false };

    // The top of a repository may name what all of its packages load, and be no website itself.
    if ("next" in deps && !looksLikeNext(dir)) {
        throwIfAbove(dir);
    }
    if ("next" in deps) {
        return nextProject(dir, base, deps.next, isStaying);
    }
    if ("express" in deps) {
        return expressProject(dir, base, deps, Object.values(pkg.scripts ?? {}).join("\n"));
    }
    // Many a website in PHP has a package.json as well, for its styles and scripts.
    throwIfPhp(dir);
    throwIfAbove(dir);
    if (isStaying) {
        throwIfNoServer(dir, deps, pkg.scripts ?? {});
    }
    const scripts = Object.values(pkg.scripts ?? {}).join("\n");
    const project: Project = {
        ...base,
        kind: "unknown",
        file: "",
        action: "manual",
        envFile: ".env",
        // Fastify's own command does, and so does what loads dotenv.
        readsEnvFile: "dotenv" in deps || "fastify-cli" in deps || scripts.includes("--env-file"),
    };
    if (holdsWorker(dir, deps)) {
        return { ...project, reason: "this is not a kind of website the installer sets up by itself yet", byHand: INTO_A_WORKER };
    }
    // Whoever put it in by hand is told so, and not how to do it once more.
    const [wired] = loadingOurs(dir, "node", ["mazeNode"]);
    return wired === undefined ? startedProject(dir, project, deps) : { ...project, file: wired, action: "already", reason: "" };
}

/** Whether what a website is written in is too old for a page's part that waits for something, by its own word. By hand it can be done another way. */
export function isTooOldForParts(dir: string): boolean {
    const isBefore = (version: string, ...than: number[]) => {
        const parts = version.split(/[.+-]/).slice(0, 3).map(Number);
        const at = parts.findIndex((part, place) => part !== than[place]);
        // What is not there is taken to be new.
        return version !== "" && at >= 0 && parts[at] < than[at];
    };
    return isBefore(installedVersion(dir, "typescript"), 5, 1, 3) || isBefore(installedVersion(dir, "@types/react"), 18, 2, 8);
}
