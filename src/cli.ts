#!/usr/bin/env node
// The one-line installer.
//
//   npx @cantic/maze yourwebsite.com
//   npx @cantic/maze demo                                    // shows it at work on this computer, with nothing set up (demo.ts)
//
// It signs the website up (no account), installs the package, adds the one small file the
// website needs, saves the key where the website reads it, and says plainly what is left to do,
// as a short numbered list. The package manager's own chatter is kept out of the way.
// It changes nothing it is not sure about: where it cannot tell what a file does, it says what to add
// instead of editing. With --dry-run it shows every change and makes none, and "remove" takes them back.

import { spawn, spawnSync, type SpawnSyncOptionsWithStringEncoding } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

import { type Changes, changesIn } from "./changes.js";
import { codeOf, inStyle, sameCode } from "./code.js";
import { DEFAULT_ENDPOINT, VERSION } from "./core.js";
import { IMAGE, isIn, takenOut } from "./dockerfile.js";
import { asWritten, exists, findUp, type Git, inBytes, inRepository, packageOf, read, websitesIn } from "./folders.js";
import { alsoAt, type Other, otherIn, stepsFor } from "./other.js";
import { asItWas, withNumber, withoutNumber } from "./manifest.js";
import { codeFiles, detect, fileOfTool, hasTunnels, hostsNaming, inCode, installedVersion, isTooOldForParts, keepsParts, layoutsOf, NEXT_CONFIGS, type Project, RUN, RunsOnPhp, styleHere, toolsIn, uploadsIn } from "./project.js";
import { FIRST, NEEDS_THE_PACKAGE, pluginAnew, pluginFirst, pluginGone, scriptsOf } from "./scripts.js";
import { ALONE, aloneWith, isKey, isNumber, isOff, keysInLines, keysOfMany, MOST_AT_ONE_WORKER, withWord, wordIn } from "./keys.js";
import { unquoted } from "./small.js";
import {
    AROUND_THE_APP,
    besides,
    forAWorker,
    frontFor,
    isFrontFile,
    isOurNextFile,
    isOwnConfig,
    isTunnelsFile,
    LARGEST_FILE,
    limitFor,
    lines as underAStep,
    loadingFrom,
    matchersFor,
    matcherWith,
    namedByTheirs,
    nextFile,
    notSeenBy,
    OLD_PACKAGE,
    ownConfig,
    PACKAGE,
    QUIET,
    renamed,
    renamedFile,
    renewedFront,
    renewedLayout,
    saysInNode,
    siteFile,
    TUNNELS_FILE,
    tunnelsFile,
    unwired,
    wasOneLineIn,
    wireConfig,
    wireExpress,
    wireLayout,
    wireStart,
} from "./wiring.js";

const KEY_NAME = "CANTIC_SITE_KEY";
const ENDPOINT_NAME = "CANTIC_ENDPOINT";
/** Vercel's own link to a project's settings: it asks which project, then opens the right page. */
const VERCEL_SETTINGS = "https://vercel.com/d?to=%2F%5Bteam%5D%2F%5Bproject%5D%2Fsettings%2Fenvironment-variables";

/** Everything the installer touches outside itself, so tests can stand in for it. */
export interface Surroundings {
    cwd: string;
    out: (line: string) => void;
    fetch: typeof fetch;
    /** Runs a command in a folder and reports whether it succeeded, or that there is none such. What it said is shown where it did not succeed, unless there is another way still. */
    run: (command: string, args: string[], cwd: string, isLast: boolean) => boolean | "missing";
    git: Git;
    /** Runs a file in Node with a text given to it, in a folder, and gives what it says. Null where it ends in an error, or takes very long. */
    tool: (args: string[], text: string, cwd: string) => string | null;
    /** Asks the person a question, or returns null when there is nobody to ask. Where a time is given it is also null when nobody has begun to type by then. */
    ask: (question: string, withinMs?: number) => Promise<string | null>;
    /** The person's own folder for this program: what is kept there is theirs, and in no website's code. "" where there is none that lasts, as in a container. */
    home: string;
    /** Opens an address in the person's browser, as far as there is one. */
    browse: (address: string) => void;
    /** Whether a person is looking on, and not a build or a script. */
    isWatched: boolean;
    /** The version of Node on this computer. */
    node: string;
    wait: (ms: number) => Promise<void>;
    /** Stays until the person ends the program, and hands over what they type at each Enter. */
    stay: (onEnter: (typed: string) => void) => Promise<void>;
}

export interface Options {
    command: "init" | "update" | "remove" | "check" | "open" | "demo" | "help" | "version";
    site: string;
    /** More websites that the same Worker stands in front of. */
    others: string[];
    key: string;
    endpoint: string;
    dir: string;
    /** What to install, when it is not the published package. */
    package: string;
    install: boolean;
    wait: boolean;
    /** Only show what would be changed. */
    dryRun: boolean;
    /** Whether the plugin is to stand in front of the website, whatever is in the folder. */
    inFront: boolean;
    /** The Dockerfile that the website is made from, where there are several. */
    dockerfile: string;
    /** Whether the plugin is to guard by itself: nobody is signed up, and nothing is ever asked of the maze service (keys.ts). */
    isAlone: boolean;
}

interface Enrollment {
    site: string;
    siteKey: string;
    ownerUrl: string;
    endpoint: string;
    package: string;
    /** Whether there is somebody at the service who writes to whoever wants help. */
    help?: boolean;
}

/** A website that was signed up just now, whose owner can leave an email address there (offerHelp). */
interface Helped {
    endpoint: string;
    ownerUrl: string;
}

/** What is left to ask once everything is done. */
interface AtTheEnd {
    helps: Helped[];
    /** Whether a website guards by itself from now on, and did not before (askToCount). */
    isAloneNow: boolean;
}

interface Check {
    /** The website that the key is for. */
    site?: string;
    connected: boolean;
    finding?: string;
    entrances: number;
    building: boolean;
    mode: string;
    /** Something that works less well than it could, on a website that is connected. */
    note?: string;
    /** The addresses that never reach the plugin, though it is there. */
    unguarded?: string[];
}

/** So many websites are signed up by one line at the most. The service has a limit of its own as well. */
const MOST_AT_ONCE = 50;

/** What may be a website's address: a name with a dot in it, or this very machine. A word alone was meant for something else. */
const AN_ADDRESS = /^(?:https?:\/\/)?(?:localhost|\[[0-9a-f:.]+\]|[^\s/:?#.]+(?:\.[^\s/:?#.]+)+\.?)(?::\d{1,5})?(?:[/?#]\S*)?$/i;

export function parse(argv: string[]): Options {
    const options: Options = { command: "init", site: "", others: [], key: "", endpoint: "", dir: "", package: "", install: true, wait: false, dryRun: false, inFront: false, dockerfile: "", isAlone: false };
    const rest: string[] = [];
    for (let index = 0; index < argv.length; index++) {
        const arg = argv[index];
        const value = () => {
            const next = argv[++index];
            if (next === undefined) {
                throw new Error(`${arg} needs a value`);
            }
            return next;
        };
        if (arg === "--key") {
            options.key = value();
        } else if (arg === "--endpoint") {
            options.endpoint = value();
        } else if (arg === "--dir") {
            options.dir = value();
        } else if (arg === "--package") {
            options.package = value();
        } else if (arg === "--no-install") {
            options.install = false;
        } else if (arg === "--dry-run") {
            options.dryRun = true;
        } else if (arg === "--wait") {
            options.wait = true;
        } else if (arg === "--in-front") {
            options.inFront = true;
        } else if (arg === "--dockerfile") {
            [options.dockerfile, options.inFront] = [value(), true];
        } else if (arg === "--help" || arg === "-h") {
            options.command = "help";
        } else if (arg === "--version" || arg === "-v") {
            options.command = "version";
        } else if (arg.startsWith("-")) {
            throw new Error(`unknown option ${arg}`);
        } else {
            rest.push(arg);
        }
    }
    if (options.command === "init" && ["init", "update", "remove", "check", "open", "demo", "help"].includes(rest[0])) {
        options.command = rest.shift() as Options["command"];
    }
    if (options.command === "init" && rest[0] === "alone") {
        rest.shift();
        options.isAlone = true;
        if (options.key !== "" || options.endpoint !== "") {
            throw new Error("With alone nobody is signed up, so it takes no key and no service.");
        }
    }
    options.site = rest[0] ?? "";
    const most = options.command === "demo" || options.isAlone ? 0 : options.command === "init" && options.key === "" ? MOST_AT_ONCE : 1;
    if (rest.length > most) {
        throw new Error(most === MOST_AT_ONCE ? `that is more than ${MOST_AT_ONCE} websites at once` : `unexpected "${rest[most]}"`);
    }
    const unknown = rest.find((one) => !AN_ADDRESS.test(one.trim()));
    if (unknown !== undefined) {
        throw new Error(`"${unknown}" is no website's address, and nothing that this can do.`);
    }
    options.others = [...new Set(rest.slice(1))].filter((one) => one !== options.site);
    return options;
}

/**
 * What is installed: this very version, by its name, from the public registry. That is where everybody can
 * read it, where it is seen whether somebody changed it, and the only place that newer package managers
 * take packages from at all. Only a maze service of one's own hands out its own copy.
 */
export function specAt(endpoint: string): string {
    const at = endpoint.replace(/\/+$/, "");
    return at === DEFAULT_ENDPOINT ? `${PACKAGE}@${VERSION}` : copyAt(at);
}

/** The copy that a maze service hands out itself. */
export const copyAt = (endpoint: string): string => `${endpoint}/pkg/maze-${VERSION}.tgz`;

/** The start of a line that runs this installer again, from where the plugin was installed. */
const runFrom = (spec: string): string => (spec.startsWith(PACKAGE) ? RUN : `npx -y ${spec}`);

export const USAGE = `Cantic Maze ${VERSION}

  ${RUN} <your website's address>
      set it up in this folder
  ${RUN} <address> <address> ...
      set up one Cloudflare Worker in front of several websites
  ${RUN} alone
      set it up without our server: only the lock, and your website never sends anything to anybody
  ${RUN} update
      bring a website that is already set up in this folder up to date
  ${RUN} check
      ask whether your website is connected
  ${RUN} open
      open your private page, for a website that was signed up on this computer
  ${RUN} remove
      take it out of this folder again
  ${RUN} demo
      see it at work on this computer first: nothing is set up, and nothing is sent anywhere

Options
  --dry-run            show every change it would make, and make none
  --dir <folder>       your website's code folder (default: this folder)
  --key <site key>     use a website that is already signed up; with check, also the one
                       line with the keys of several
  --endpoint <url>     the maze service to use (default: ${DEFAULT_ENDPOINT})
  --package <what>     what to install, when it is not the published package
  --no-install         do not run the package manager
  --in-front           set it up to stand in front of a website in any language, whatever is in this folder
  --dockerfile <file>  the same, and the Dockerfile that your website is made from, where there are several
  --wait               with check: keep asking until the website is connected
`;

/** Leaves lines out of a text. */
const without = (source: string, isOurs: (line: string) => boolean): string => source.split("\n").filter((line) => !isOurs(line)).join("\n");

/** What keeps the key out of a repository. It says whose it is, so that it can be taken out again and nobody's own line is. */
const keptOut = (file: string): string => `# Cantic Maze: the site key stays out of the repository.\n${file}`;
/** A .gitignore with that in it. One whose last line has no end goes on having none: by that it can be put back to the letter. */
const withKeptOut = (gitignore: string, file: string): string => (gitignore === "" || gitignore.endsWith("\n") ? `${gitignore}${keptOut(file)}\n` : `${gitignore}\n${keptOut(file)}`);
const withoutKeptOut = (gitignore: string, file: string): string => (gitignore.endsWith(`\n${keptOut(file)}`) ? gitignore.slice(0, -keptOut(file).length - 1) : gitignore.replace(`${keptOut(file)}\n`, ""));

/** Sets a name in a settings file, replacing the line that is there or adding one. Where its last line has no end the new one goes in front: so nothing of the others' is changed. */
export function setEnv(content: string, name: string, value: string): string {
    const line = `${name}=${value}`;
    const pattern = new RegExp(`^${name}=.*$`, "m");
    if (pattern.test(content)) {
        return content.replace(pattern, line);
    }
    return content === "" || content.endsWith("\n") ? `${content}${line}\n` : `${line}\n${content}`;
}

/** Somebody is waiting for it. Knocking at a website's doors is what takes longest. */
const ANSWERS_WITHIN_MS = 30_000;

async function call<T>(doFetch: typeof fetch, url: string, init: RequestInit): Promise<T> {
    let response: Response;
    try {
        response = await doFetch(url, { ...init, signal: AbortSignal.timeout(ANSWERS_WITHIN_MS) });
    } catch (error) {
        throw new Error(`The maze service at ${new URL(url).origin} ${(error as Error).name === "TimeoutError" ? "does not answer" : "could not be reached"}. Try again in a while.`);
    }
    let body: unknown = null;
    try {
        body = await response.json();
    } catch {
        // The status alone is the answer.
    }
    if (!response.ok) {
        const reason = (body as { error?: string } | null)?.error;
        throw new Error(reason ?? `The maze service answered with status ${response.status}.`);
    }
    return body as T;
}

/** Whether the public registry says that it does not have this version. Where nobody can say, it is taken to be there. */
async function isNotOutYet(doFetch: typeof fetch): Promise<boolean> {
    try {
        const answer = await doFetch(`https://registry.npmjs.org/${PACKAGE}/${VERSION}`, { signal: AbortSignal.timeout(5_000) });
        void answer.body?.cancel();
        return answer.status === 404;
    } catch {
        return false;
    }
}

/** What npm says of a version of a package that something is wrong with. */
interface Advisory {
    severity?: string;
    vulnerable_versions?: string;
}

/**
 * What npm knows to be critically wrong with the Next.js that a website runs on, as a step to be done, or "" where
 * there is nothing, or npm cannot be asked. Most of it lets anybody run programs on the server with a single request,
 * and some of that never comes by the plugin. It is asked what "npm audit" asks: for the name of a package and its version.
 */
async function nextsHoles(doFetch: typeof fetch, dir: string, manager: Project["manager"]): Promise<string> {
    const version = installedVersion(dir, "next");
    if (version === "") {
        return "";
    }
    try {
        const body = JSON.stringify({ next: [version] });
        const answer = await doFetch("https://registry.npmjs.org/-/npm/v1/security/advisories/bulk", { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(5_000) });
        const { next: known = [] } = answer.ok ? ((await answer.json()) as { next?: Advisory[] }) : {};
        const critical = known.filter((one) => one.severity === "critical");
        if (critical.length === 0) {
            return "";
        }
        // Each says up to which version it goes. The first one after all of them is good, and it may be of a later kind.
        const ends = critical.flatMap(({ vulnerable_versions: range = "" }) => [...range.matchAll(/<=?\s*(\d+\.\d+\.\d+)/g)].map(([, end]) => end).filter((end) => !isNewer(version, end)).slice(0, 1));
        const last = ends.reduce((one, other) => (isNewer(other, one) ? other : one), version);
        const it = critical.length === 1 ? "a hole" : `${critical.length} holes`;
        const [from, to] = [version, last].map((one) => one.split(".")[0]);
        const step = from === to ? "" : `\n     That is a step from version ${from} to ${to}, and some of your code may have to change with it: https://nextjs.org/docs/app/guides/upgrading\n     Look through your website before it goes live.`;
        return `Update Next.js. Yours is ${version}, and npm knows ${it} in it that ${critical.length === 1 ? "is" : "are"} critical: often one request is enough to run programs on\n     your server, and no plugin can stop that. This gets you past ${critical.length === 1 ? "it" : "them"}:\n       ${installCommand(manager, `next@${to}`)}${step}`;
    } catch {
        return "";
    }
}

/** Whether one version comes after another. */
function isNewer(one: string, other: string): boolean {
    const [a, b] = [one, other].map((version) => version.split(/[.+-]/).slice(0, 3).map(Number));
    const at = a.findIndex((part, place) => part !== b[place]);
    return at >= 0 && a[at] > (b[at] ?? 0);
}

interface Saved {
    key: string;
    endpoint: string;
    /** The website's number, where it stands in its code. With that alone the website is set up as well: its key may be on another computer. */
    number: string;
}

function findKey(dir: string, project: Project, around: Surroundings): Saved {
    const number = [project.file, "package.json"].map((file) => (file === "" ? "" : wordIn(read(path.join(dir, file)) ?? ""))).find((one) => one !== "") ?? "";
    for (const file of [project.envFile, ".env.local", ".env"]) {
        const content = read(path.join(dir, file)) ?? "";
        const settingOf = (name: string) => unquoted(new RegExp(`^${name}=(.+)$`, "m").exec(content)?.[1]);
        const key = settingOf(KEY_NAME);
        // What stands in the code is the same for everybody who works on the website. A key in somebody's settings may be from before.
        if (key.startsWith("cd_") && (number === "" || number === ALONE || numberOf(key) === number)) {
            return { key, endpoint: settingOf(ENDPOINT_NAME), number };
        }
    }
    const here = kept(around).find(({ siteKey, folder }) => siteKey !== undefined && (number !== "" ? numberOf(siteKey) === number : folder === dir));
    return { key: here?.siteKey ?? "", endpoint: "", number };
}

/** What a website goes by where anybody may read it (keys.ts, where this is worked out as every platform can). */
const numberOf = (key: string): string => `cs_${createHash("sha256").update(`cantic-maze-site:${key}`).digest("hex").slice(0, 32)}`;

// ---- The private pages of the websites that were signed up on this computer.
//
// A page has no account: its link is all there is, and it used to scroll away with the rest of
// what the installer says. So it is kept, where only this person can read it, and never in the
// website's folder: that is copied to servers and into repositories.

interface Kept {
    site: string;
    ownerUrl: string;
    /** What the website's key is told by. */
    key: string;
    /** The key itself. A website gets it by itself once it is live, and nothing of it is in the website's folder: here it is for asking how the website is. */
    siteKey?: string;
    /** The folder that it was signed up from. Until its number is in the code there nothing else says which website that is: the package manager may stop everything. */
    folder?: string;
    /** Whether its owner was told what to do, and nothing in that folder says that it was done. */
    isByHand?: boolean;
    /** Whether the Worker in that folder stands in front of other websites as well. */
    isOneOfMany?: boolean;
    /** The maze service that it is signed up at, where that is not ours. */
    endpoint?: string;
}

const markOf = (key: string): string => createHash("sha256").update(`cantic-decoy-kept:${key}`).digest("hex").slice(0, 16);
const keptFile = (around: Surroundings): string => path.join(around.home, "websites.json");
/** Where they were kept up to version 0.10.0, when the plugin had another name. */
const keptBefore = (around: Surroundings): string => path.join(path.dirname(around.home), "cantic-decoy", "websites.json");

function kept(around: Surroundings): Kept[] {
    if (around.home === "") {
        return [];
    }
    const now = keptIn(keptFile(around));
    return [...now, ...keptIn(keptBefore(around)).filter((one) => !now.some(({ key }) => key === one.key))];
}

function keptIn(file: string): Kept[] {
    try {
        const list: unknown = JSON.parse(read(file) ?? "[]");
        return Array.isArray(list) ? list.filter((one): one is Kept => typeof one?.site === "string" && typeof one?.key === "string" && /^(?:https?:\/\/[^\s"'<>]+)?$/.test(one?.ownerUrl)) : [];
    } catch {
        return [];
    }
}

/** Keeps a website's private page. It returns whether that worked: nothing depends on it. */
function keep(around: Surroundings, one: Kept): boolean {
    if (around.home === "") {
        return false;
    }
    try {
        fs.mkdirSync(around.home, { recursive: true, mode: 0o700 });
        fs.writeFileSync(keptFile(around), `${JSON.stringify([one, ...kept(around).filter((other) => other.key !== one.key)], null, 2)}\n`, { mode: 0o600 });
        return true;
    } catch {
        return false;
    }
}

/** Keeps a website's private page no longer: it is there no more. */
function forget(around: Surroundings, gone: Kept) {
    try {
        fs.writeFileSync(keptFile(around), `${JSON.stringify(kept(around).filter(({ key }) => key !== gone.key), null, 2)}\n`, { mode: 0o600 });
    } catch {
        // Then it is in the list still, and leads nowhere.
    }
}

/** The websites that were signed up for one Worker together (initMany), as they were given. */
const manyHere = (around: Surroundings, dir: string): Kept[] =>
    kept(around)
        .filter(({ folder, isOneOfMany, siteKey }) => folder === dir && isOneOfMany === true && siteKey !== undefined)
        .reverse();
/** The maze service that a website was signed up at. An older version did not write that down, but its private page is there. */
const serviceOf = ({ endpoint, ownerUrl }: Kept): string => endpoint ?? (URL.canParse(ownerUrl) ? new URL(ownerUrl).origin : DEFAULT_ENDPOINT);
/** A website's address without what everybody leaves out. */
const inShort = (site: string): string => site.replace(/^https?:\/\//, "").replace(/\/+$/, "");

/** Opens the private pages of all of them. From then on that browser shows them in one list. */
function openAll(around: Surroundings, many: Kept[]): number {
    around.out(`Opening the private pages of ${many.length} websites. Keep these links to yourself:\n${listed(many)}\nFrom now on "All websites" on each of these pages shows all of them.`);
    many.forEach(({ ownerUrl }) => around.browse(ownerUrl));
    return 0;
}
/** Websites and their private pages, one under the other. */
function listed(many: { site: string; ownerUrl: string }[]): string {
    const width = Math.max(...many.map(({ site }) => inShort(site).length));
    return many.map(({ site, ownerUrl }) => `  ${inShort(site).padEnd(width)}  ${ownerUrl}`).join("\n");
}

function openPage(options: Options, around: Surroundings, key: string): number {
    const all = kept(around).filter(({ ownerUrl }) => ownerUrl !== "");
    const asked = options.site.replace(/^https?:\/\//, "").replace(/\/+$/, "").toLowerCase();
    const plain = (one: Kept) => one.site.replace(/^https?:\/\//, "");
    const found = asked !== "" ? all.filter((one) => plain(one) === asked) : key !== "" ? all.filter((one) => one.key === markOf(key)) : all;
    if (found.length === 0) {
        around.out(
            `The private page of ${asked === "" ? "this website" : asked} was not made on this computer.\nOpen ${DEFAULT_ENDPOINT} and press "Open my page with a passkey", or look for the link you sent yourself.\nIf both are gone, take ${KEY_NAME} out of the website's settings file and set it up again: it gets a new page.`,
        );
        return 1;
    }
    if (found.length > 1) {
        around.out("Which one?");
        found.forEach((one) => around.out(`  ${RUN} open ${plain(one)}`));
        return 0;
    }
    around.out(`Opening the private page of ${plain(found[0])}. Keep this link to yourself:\n  ${found[0].ownerUrl}`);
    around.browse(found[0].ownerUrl);
    return 0;
}

function ask(around: Surroundings, endpoint: string, key: string, isInstalled = false): Promise<Check> {
    return call<Check>(around.fetch, `${endpoint}/v1/check`, { headers: { Authorization: `Bearer ${key}`, ...(isInstalled ? { "X-Maze-Installed": "1" } : {}) } });
}

/** Why some addresses never get to the plugin, and what to do about it, as far as the website's folder says. */
function howToGuard(dir: string, project: Project | null): string {
    const content = project === null ? "" : (read(path.join(dir, project.file)) ?? "");
    if (project?.kind === "next" && (isOurNextFile(content) || isFrontFile(project.file, content))) {
        return project.action === "renew" || renewedFront(project.file, content, read(path.join(dir, siteFile(project.file))), project.endsLive, wordIn(content)) !== content
            ? `The plugin's own file in this folder, ${project.file}, is an older one that Next.js does not ask about all of them. Bring it up to date, and put your website live:\n  ${RUN} update`
            : `The plugin's own file in this folder, ${project.file}, is there for all of them. So something in front of your website answers these itself: a web server such as nginx, or a rule at a CDN. Let them through to your website.`;
    }
    if (project !== null && project.kind !== "next") {
        return "Usually something in your code, or a web server in front of it, answers them first. Put the plugin before everything else.";
    }
    return "Usually your own proxy or middleware answers first, or its matcher leaves them out.\nPut the plugin in front of all of it: mazeFirst(yourFunction), with a matcher for every address.";
}

/** Says what a connected website's check found, and whether that counts as protected. how is what to do about addresses that never get to the plugin. */
function sayConnected(around: Surroundings, result: Check, how: string): boolean {
    if (result.building) {
        around.out("Connected. The maze is being built; it is ready within a minute.");
        return true;
    }
    if (result.entrances === 0 && result.finding) {
        // The plugin is there, but nothing could be placed. That is not "protected".
        around.out(`Connected, but there is no maze yet. ${result.finding}`);
        return false;
    }
    around.out(`Connected. ${result.entrances} entrances are armed.`);
    if (result.note) {
        // What somebody has set themselves is nothing to fix.
        around.out(`${result.note.startsWith("CANTIC_HUNT=") ? "Good to know" : "One thing to fix"}: ${result.note}`);
    }
    if (result.unguarded?.length === 0) {
        around.out("Every address that was tried reaches the plugin: your pages, the sign-in and the API.");
    } else if (result.unguarded !== undefined) {
        around.out(
            `One thing to fix: the plugin is never asked about these addresses: ${result.unguarded.join(", ")}\nSomebody who is caught can still use them. ${how}`,
        );
        return false;
    }
    return true;
}

/** When a robots.txt without the ways in is looked at once more. A website that was only just started may not have been told of them yet. */
const LOOKS_AGAIN_AFTER_MS = [2_000, 4_000, 8_000];

async function check(options: Options, around: Surroundings, endpoint: string, key: string, how: string): Promise<boolean> {
    const deadline = Date.now() + 10 * 60_000;
    const later = [...LOOKS_AGAIN_AFTER_MS];
    for (;;) {
        const result = await ask(around, endpoint, key);
        if (result.connected && result.building && options.wait && Date.now() <= deadline) {
            await around.wait(2000);
            continue;
        }
        const again = result.connected && !result.building && result.note?.includes("robots.txt") === true ? later.shift() : undefined;
        if (again !== undefined) {
            if (later.length === LOOKS_AGAIN_AFTER_MS.length - 1) {
                around.out("Connected. Your robots.txt does not show the ways in yet: looking again in a moment.");
            }
            await around.wait(again);
            continue;
        }
        if (result.connected) {
            return sayConnected(around, result, how);
        }
        if (!options.wait || Date.now() > deadline) {
            around.out(`Not connected yet. ${result.finding ?? ""}`.trim());
            return false;
        }
        await around.wait(5000);
    }
}

/** Asks about several websites, each by its key, and gives whether all of them are fine. That one of them cannot be asked about says nothing of the others. */
async function checkAll(options: Options, around: Surroundings, all: { name: string; endpoint: string; key: string }[], how: string): Promise<boolean> {
    let isAllFine = true;
    for (const { name, endpoint, key } of all) {
        around.out(`\n${name}`);
        const isFine = await check(options, around, endpoint.replace(/\/+$/, ""), key, how).catch((error: Error) => {
            around.out(error.message === IS_GONE ? `The service does not know this website any more. To sign it up once more: ${RUN} ${name}` : error.message);
            return false;
        });
        isAllFine = isFine && isAllFine;
    }
    return isAllFine;
}

/**
 * Checks what a key was given for: it says which website is meant, wherever this is run. In front of several there is one for each, all in one line. Whoever runs this after each deployment has to
 * hear of a website that has none, or only part of one: the plugin does nothing there.
 */
async function checkByKeys(options: Options, around: Surroundings, how: string): Promise<boolean> {
    const endpoint = options.endpoint || DEFAULT_ENDPOINT;
    const line = unquoted(unquoted(options.key).replace(/^CANTIC_SITE_KEY(?:_\d)?=/, ""));
    const keys = keysOfMany(line);
    if (keys === null) {
        if (/=\s*cd_/.test(line)) {
            around.out(`The first key in this line has no name of a website before it. Each needs one: ${WITH_NAMES}`);
            return false;
        }
        return check(options, around, endpoint.replace(/\/+$/, ""), line.replace(/[\s,]+$/, ""), how);
    }
    const wanted = options.site === "" ? null : inShort(options.site).toLowerCase();
    const each = [...keys].filter(([name]) => wanted === null || name === wanted);
    if (wanted !== null && each.length === 0) {
        around.out(`${wanted} is not in this line. It has keys for ${[...keys.keys()].join(", ")}.`);
        return false;
    }
    let isAllFine = true;
    for (const [name, key] of each) {
        if (isKey(key)) {
            isAllFine = (await checkAll(options, around, [{ name, endpoint, key }], how)) && isAllFine;
        } else if (isOff(key) || aloneWith(key) !== null) {
            around.out(`\n${name}\n${isOff(key) ? "It is switched off there." : GUARDS_BY_ITSELF}`);
        } else {
            around.out(`\n${name}\nThere is no whole key for it in this line, so the plugin does nothing there. A key begins with cd_.`);
            isAllFine = false;
        }
    }
    if (wanted === null && (line.match(/\bcd_\w+/g) ?? []).length > [...keys.values()].filter(isKey).length) {
        around.out(`\nA key in this line has no name of a website before it, or its website is in it twice. Each needs its own: ${WITH_NAMES}`);
        isAllFine = false;
    }
    return isAllFine;
}

const WITH_NAMES = "www.yoursite.com=cd_..., app.yoursite.com=cd_...";

/** As package.json has it. An older npm only warns of that, and goes on. */
const OLDEST_NODE = 20;

export async function main(argv: string[], around: Surroundings): Promise<number> {
    const end: AtTheEnd = { helps: [], isAloneNow: false };
    const code = await carryOut(argv, around, end);
    await offerHelp(around, end.helps, code !== 0);
    if (end.isAloneNow) {
        await askToCount(around);
    }
    return code;
}

/** Does what somebody typed, and notes what is left to ask of them. */
async function carryOut(argv: string[], around: Surroundings, end: AtTheEnd): Promise<number> {
    let options: Options;
    try {
        options = parse(argv);
    } catch (error) {
        around.out(`${(error as Error).message}\n\n${USAGE}`);
        return 1;
    }
    if (options.command === "help") {
        around.out(USAGE);
        return 0;
    }
    if (options.command === "version") {
        around.out(VERSION);
        return 0;
    }
    if (Number(around.node.split(".")[0]) < OLDEST_NODE) {
        around.out(`Stopped: this needs Node.js ${OLDEST_NODE} or newer, and this computer has ${around.node}. Get a newer one from https://nodejs.org and run the line again. Where your website runs it has to be that new as well. Nothing was changed.`);
        return 1;
    }
    if (options.command === "demo") {
        if (around.home === "") {
            around.out(`The demo listens on 127.0.0.1 alone, and inside a container nobody could reach it there. With Node.js on your computer: ${RUN} demo\nWith Docker, take one of these: https://github.com/vzdr/cantic-maze/tree/main/examples`);
            return 1;
        }
        try {
            return await (await import("./demo.js")).runDemo(around.out, around.stay);
        } catch (error) {
            around.out(`Stopped: ${(error as Error).message}`);
            return 1;
        }
    }
    const dir = path.resolve(around.cwd, options.dir || ".");
    if (options.command === "open") {
        // From anywhere: the folder only says which website is meant.
        let key = options.key;
        const many = options.site === "" && key === "" ? manyHere(around, dir) : [];
        if (many.length > 1) {
            return openAll(around, many);
        }
        try {
            key ||= findKey(dir, detect(dir), around).key;
        } catch {
            // No website's folder.
        }
        return openPage(options, around, key);
    }
    try {
        if (options.command === "check" && options.key !== "") {
            return (await checkByKeys(options, around, howToGuard(dir, null))) ? 0 : 2;
        }
        const found = whatIsIn(dir, options);
        if (options.others.length > 0 && (isOther(found) || !isWorker(found, dir))) {
            throw new Error("Several addresses at once are for one Cloudflare Worker that stands in front of all those websites, and there is none in this folder. Set up one website at a time.");
        }
        if (isOther(found)) {
            return await (options.command === "check" ? checkOther(options, around, dir, found) : options.command === "remove" ? removeOther(options, around, dir, found) : initOther(options, around, dir, found, end));
        }
        let project = found;
        if (options.command !== "check" && hasOldName(dir, project)) {
            const isGiven = await giveNewName(options, around, dir, project);
            if (!isGiven || options.dryRun) {
                return isGiven ? 0 : 1;
            }
            project = detect(dir, options.command !== "remove");
        }
        const many = isWorker(project, dir) ? manyHere(around, dir) : [];
        if (options.command === "check" && many.length > 1 && options.site === "") {
            const all = many.map((one) => ({ name: inShort(one.site), endpoint: options.endpoint || serviceOf(one), key: one.siteKey ?? "" }));
            return (await checkAll(options, around, all, howToGuard(dir, project))) ? 0 : 2;
        }
        if (options.command === "check") {
            const saved = findKey(dir, project, around);
            const { key } = saved;
            if (saved.number === ALONE && key === "") {
                around.out(GUARDS_BY_ITSELF);
                return 0;
            }
            if (saved.number === ALONE) {
                around.out(`It stands in this website's code that it guards by itself, and a key is set in ${project.envFile} all the same. What is set comes first.`);
            }
            if (key === "" && saved.number !== "") {
                throw new Error("This website is set up, but not on this computer. Whether it is connected stands on its private page, which whoever set it up has the link to.");
            }
            if (key === "") {
                throw new Error(`No site key was found in this folder. Set the website up first (${RUN} ${EXAMPLE}), or pass --key.`);
            }
            const endpoint = (options.endpoint || saved.endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, "");
            const isFine = await check(options, around, endpoint, key, howToGuard(dir, project));
            const holes = project.kind === "next" ? await nextsHoles(around.fetch, dir, project.manager) : "";
            if (holes !== "") {
                around.out(`One thing to do before anything else:\n  ${holes}`);
            }
            return isFine && holes === "" ? 0 : 2;
        }
        if (options.command === "remove") {
            return remove(options, around, dir, project);
        }
        // Whoever has one Worker in front of several websites means all of them, also where they only name the new one.
        if (options.others.length > 0 || (many.length > 1 && options.key === "" && !options.isAlone)) {
            return await initMany(options, around, dir, project, end.helps);
        }
        // One that guards by itself goes on doing so until somebody signs it up.
        const isToGoOn = options.site === "" && options.key === "" && findKey(dir, project, around).number === ALONE;
        return options.isAlone || isToGoOn ? await initAlone(options, around, dir, project, end) : await init(options, around, dir, project, end.helps);
    } catch (error) {
        around.out(error instanceof RunsOnPhp ? error.how((options.endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, ""), options.key) : `Stopped: ${(error as Error).message}`);
        return 1;
    }
}

/** What stands in the place of a key where nobody was signed up: nothing is sent anywhere while changes are only shown. */
const NO_KEY = "<your website's key>";

/** What goes from one step of setting a website up to the next. */
interface Work {
    options: Options;
    around: Surroundings;
    dir: string;
    project: Project;
    changes: Changes;
    /** Says what was done. While changes are only shown nothing is: they are all listed at the end. */
    tell: (line: string) => void;
    /** What is left to be done by hand, in its order. */
    left: string[];
    /** The website's number, to go into its code. It is empty where the website cannot get its key by itself, and has to be given it. */
    number: string;
    /** The websites that were signed up on the way, and can be helped. */
    helps: Helped[];
}

/** Stops before anything is done where a file could not be changed in the end: whoever is signed up by then would be so for nothing. */
function throwIfLocked(dir: string, files: string[]) {
    /** Why a file, or the folder it is in, cannot be written to. */
    const why = (file: string, isFolder: boolean): string[] => {
        const at = path.join(dir, file);
        const name = file === "." ? "This folder" : file;
        try {
            fs.accessSync(at, fs.constants.W_OK);
            // Docker makes a folder where it is given a file that is not there.
            return fs.statSync(at).isDirectory() && !isFolder ? [`${name} is a folder, and a file has to be there`] : [];
        } catch (error) {
            return (error as NodeJS.ErrnoException).code === "ENOENT" ? [] : [`${name} may not be written to`];
        }
    };
    const [reason] = files.flatMap((file) => [...why(file, false), ...why(path.dirname(file), true)]);
    if (reason !== undefined) {
        throw new Error(`${reason}. So nothing was changed, and nobody was signed up.`);
    }
}

/** Runs a package manager, and leaves the package.json that it writes anew as its owner wrote it, but for the one line that it is about. */
function managed<T>({ packageDir }: Project, run: () => T): T {
    const file = path.join(packageDir, "package.json");
    const before = asWritten(fs.readFileSync(file));
    const done = run();
    const after = fs.readFileSync(file);
    // With the line ends it had, too: some package managers know only one kind.
    const own = inBytes(asItWas(before.text, asWritten(after).text, PACKAGE), before);
    if (!own.equals(after)) {
        fs.writeFileSync(file, own);
    }
    return done;
}

/** What the package manager writes down when it puts the package in, or takes it out. */
const packageChange = ({ packageDir, lock }: Project, dir: string, command: string): string =>
    `Change ${path.relative(dir, path.join(packageDir, "package.json"))} and ${path.relative(dir, lock)}, and what is in node_modules: ${command}`;

/**
 * The last step of all, which only the owner can do. Nothing of the plugin runs before it. What was changed is named: whoever leaves a new file out of the commit puts
 * a website live without the plugin, and nothing says so.
 */
function deployStep({ dir, project, changes, number }: Work, isNew: boolean, isAll: boolean): string {
    const files = [...changes.touched(), ...(changes.touched().length > 0 ? ["package.json", path.relative(dir, project.lock)] : [])];
    const names = [...new Set(files)].filter((file) => !path.basename(file).startsWith(".env"));
    return `${findUp(dir, ".git") !== null && names.length > 0 ? `Commit what changed (${names.join(", ")}), and deploy` : "Deploy"} your website the way you always do.${!isNew ? "" : number === ALONE ? " It does nothing before that." : ` ${isAll ? "That is all: there is no key to set. " : ""}It does nothing before that. Your private page says by itself once it is connected.`}`;
}

/** Stands for a website's own address wherever we say what to type. */
const EXAMPLE = "yourwebsite.com";
/** That one, and those that the internet keeps for examples. */
const EXAMPLES = /^(?:https?:\/\/)?(?:www\.)?(yourwebsite\.com|example\.(?:com|net|org))\/?$/i;

/** The address that was given. An example is nobody's who runs this: a person is asked for theirs, and a script stops before anything is done. */
async function ownAddress(typed: string, around: Surroundings): Promise<string> {
    const [, example] = EXAMPLES.exec(typed.trim()) ?? [];
    if (example === undefined) {
        return typed;
    }
    const stands = `${example.toLowerCase()} stands for your own website's address.`;
    const own = (await around.ask(`${stands} What is yours? `)) ?? "";
    if (own.trim() === "" || EXAMPLES.test(own.trim())) {
        throw new Error(`${stands} Put that in its place. Nothing was changed.`);
    }
    return own;
}

/** What the folder was seen to be, for whoever wonders whether it is the right one. */
const seenAs = ({ dir, project }: Work): string =>
    `This folder is a website ${{ next: "on Next.js", express: "on Express", unknown: "in Node.js" }[project.kind]}: ${packageOf(dir)?.name ?? path.basename(dir)}`;

/** Which website a key was given out for. It is empty where nobody can say. */
async function siteOf(around: Surroundings, endpoint: string, key: string): Promise<string> {
    const here = kept(around).find((one) => one.key === markOf(key));
    // It may have been set up on another computer.
    return here?.site ?? (await ask(around, endpoint, key).catch(() => null))?.site ?? "";
}

/** Whether what somebody typed is the address that a website goes by. With www it is another one, and so it is with another scheme where one was typed. */
function isSameSite(typed: string, site: string): boolean {
    try {
        const known = new URL(site);
        return new URL(/^https?:\/\//i.test(typed.trim()) ? typed.trim() : `${known.protocol}//${typed.trim()}`).origin === known.origin;
    } catch {
        return false;
    }
}

/** A Worker at Cloudflare runs in many places at once, and in each only for a while. */
const isWorker = ({ kind }: Project, dir: string): boolean => {
    const { dependencies = {}, devDependencies = {} } = packageOf(dir) ?? {};
    return kind === "unknown" && forAWorker({ ...dependencies, ...devDependencies }) !== null;
};

/**
 * The address that a website is really at. Many a one sends its visitors on from shop.com to www.shop.com, or the other way round, and it is by the one it sends them to that it
 * has to be signed up. Any other address is left as it was given: only its owner knows what is meant.
 */
async function whereItIs(typed: string, { around, tell }: Pick<Work, "around" | "tell">): Promise<string> {
    const plain = (host: string) => host.replace(/^www\./, "");
    try {
        const asked = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
        const answer = await around.fetch(asked, { redirect: "follow", signal: AbortSignal.timeout(8_000) });
        void answer.body?.cancel().catch(() => undefined);
        const at = new URL(answer.url);
        if (at.host !== asked.host && plain(at.host) === plain(asked.host) && at.protocol === "https:") {
            tell(`${asked.host} sends its visitors on to ${at.host}, so that is your website's address.`);
            return at.origin;
        }
    } catch {
        // It may not be up yet.
    }
    return typed;
}

/** Signs a website up. Its private page is kept on this computer before anything else is done: the link is only told once, and whatever stops this from here on, it is not lost. */
async function signUp(work: Pick<Work, "around" | "dir" | "tell" | "helps"> & Pick<Kept, "isByHand" | "isOneOfMany">, endpoint: string, typed: string): Promise<{ enrolled: Enrollment; key: string; ownerUrl: string; endpoint: string; isKept: boolean }> {
    const { around, dir } = work;
    const site = typed !== "" ? typed : await ownAddress((await around.ask("What is your website's address? ")) ?? "", around);
    if (site.trim() === "") {
        throw new Error(`Give your website's address: ${RUN} ${EXAMPLE}`);
    }
    const enrolled = await call<Enrollment>(around.fetch, `${endpoint}/v1/sites`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ site: await whereItIs(site.trim(), work) }),
    });
    const { siteKey: key, ownerUrl } = enrolled;
    const at = (enrolled.endpoint || endpoint).replace(/\/+$/, "");
    if (enrolled.help === true) {
        work.helps.push({ endpoint: at, ownerUrl });
    }
    const about = { ...(work.isByHand === true ? { isByHand: true } : {}), ...(work.isOneOfMany === true ? { isOneOfMany: true } : {}), ...(at === DEFAULT_ENDPOINT ? {} : { endpoint: at }) };
    return { enrolled, key, ownerUrl, endpoint: at, isKept: keep(around, { site: enrolled.site, ownerUrl, key: markOf(key), siteKey: key, folder: dir, ...about }) };
}

/** So long a question at the end waits for a first key: an assistant with a terminal of its own, or somebody who has gone, is not held up by it for good. */
const LAST_WAITS_MS = 60_000;

/**
 * The very last thing after a sign-up: whether they want to leave an email address, to be helped. Everything is done by then and nothing depends on it. Where nobody looks on it is not asked,
 * Enter is a no, and what goes wrong with it is one line.
 */
async function offerHelp(around: Surroundings, helps: Helped[], isStuck: boolean): Promise<void> {
    if (helps.length === 0 || !around.isWatched) {
        return;
    }
    const [website, page] = helps.length === 1 ? ["this website", "private page"] : ["these websites", "private pages"];
    around.out(`\nWant help ${isStuck ? "with this" : "if you get stuck"}? Leave your email address. We only write to you about ${website}, never a newsletter.`);
    const question = "Email, or just Enter for no: ";
    let typed = await around.ask(question, LAST_WAITS_MS);
    if (typed !== null && typed.trim() !== "" && !/^\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*$/.test(typed)) {
        around.out("That does not look like an email address.");
        typed = await around.ask(question, LAST_WAITS_MS);
    }
    if (typed === null) {
        around.out(`You can still leave one on your ${page}.`);
    }
    const email = typed?.trim() ?? "";
    if (email === "") {
        return;
    }
    try {
        for (const { endpoint, ownerUrl } of helps) {
            const headers = { "content-type": "application/json", authorization: `Bearer ${ownerUrl.split("/").pop()}` };
            await call(around.fetch, `${endpoint}/v1/help`, { method: "POST", headers, body: JSON.stringify({ email, now: isStuck }) });
        }
    } catch (error) {
        around.out(`${(error as Error).message}\nYour address was not saved. You can write to us: team@cantic.ai`);
        return;
    }
    around.out(`Thank you. ${isStuck ? "We will write to you" : `If ${helps.length === 1 ? "your website is" : "one of them is"} not connected by tomorrow, we will write to you`}. You can take the address back on your ${page}.`);
}

/** What is sent of somebody who runs it without our service, beside the version. The service knows no other word. */
const RUNS_ALONE = "alone";

/**
 * The same for whoever runs it without our service, and is known to nobody: whether we may count them. Only a yes sends anything: the version and that word, this one time.
 */
async function askToCount(around: Surroundings): Promise<void> {
    if (!around.isWatched) {
        return;
    }
    around.out(`\nMay we count you? If you say yes, this installer sends us two words, once: "${VERSION}" and "${RUNS_ALONE}". Nothing about you or your website.`);
    if (!/^\s*y(es)?\s*$/i.test((await around.ask("y for yes, or just Enter for no: ", LAST_WAITS_MS)) ?? "")) {
        return;
    }
    try {
        await call(around.fetch, `${DEFAULT_ENDPOINT}/v1/count`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version: VERSION, runs: RUNS_ALONE }) });
        around.out("Thank you.");
    } catch {
        around.out("That did not get through, so you are not counted. Nothing depends on it.");
    }
}

/** Says where the owner watches. */
function sayPageOf(around: Surroundings, { ownerUrl, isKept, key, run }: { ownerUrl: string; isKept: boolean; key: string; run: string }) {
    if (ownerUrl !== "") {
        around.out(`\nYour private page, with the live view${around.isWatched ? ", opens in your browser now" : ""}. Keep this link to yourself:\n  ${ownerUrl}${isKept ? `\n  To open it again from this computer: ${run} open` : around.home === "" ? "\n  It is only told once: save it now." : ""}`);
    } else if (kept(around).some((one) => one.key === markOf(key) && one.ownerUrl !== "")) {
        around.out(`\nTo open your private page: ${run} open`);
    } else {
        // Set up with a key that was handed over: its owner already has the page it came from.
        around.out("\nThe live view is on the private page this website's key came from.");
    }
}

// ---- A website in another language: the plugin stands in front of it (front.ts), in the same container or beside it.

/**
 * What a folder holds. A website in another language may have a package.json as well, for its styles and scripts. By what it is built with it is known all the same, unless
 * that file names what makes websites too.
 */
function whatIsIn(dir: string, { inFront, command, dockerfile }: Options): Project | Other {
    const other = otherIn(dir, inFront, dockerfile);
    const { dependencies = {}, devDependencies = {} } = packageOf(dir) ?? {};
    const isInNode = [PACKAGE, OLD_PACKAGE, "next", "express", "fastify", "koa", "hono", "@nestjs/core", "nuxt", "@remix-run/node"].some((name) => name in dependencies || name in devDependencies);
    /** Many a website has the part that visitors see beside it, in a folder of its own. */
    const seen = inFront || other?.isThere === true || command === "remove" ? [] : websitesIn(dir, true).filter((folder) => "next" in (packageOf(path.join(dir, folder))?.dependencies ?? {}));
    const throwIfSeen = ({ kind }: Other) => {
        if (seen.length > 0) {
            throw new Error(`This folder holds more than one website. Go to the one that your visitors see, and run this again there:\n${seen.map((one) => `  cd ${one}`).join("\n")}\nIf they see the one ${kind.split(",")[0]} that is here, say so:\n  ${RUN} ${EXAMPLE} --in-front`);
        }
    };
    if (other !== null && (inFront || other.isThere || (/, on /.test(other.kind) && !isInNode))) {
        throwIfSeen(other);
        return other;
    }
    try {
        return detect(dir, command !== "remove");
    } catch (error) {
        // Beside several websites a file for all of their containers says less than which folders they are in.
        if (other === null || error instanceof RunsOnPhp || (!/^in /.test(other.kind) && websitesIn(dir, true).length > 0)) {
            throw error;
        }
        throwIfSeen(other);
        return other;
    }
}
const isOther = (one: Project | Other): one is Other => "handsOver" in one;

/** The files in which the website's number may stand, and the version of what stands in front of it. */
const naming = (dir: string, { puts, file, compose }: Other): string[] => [...new Set([...puts.map((one) => one.file), file, compose?.file ?? "", "Procfile"])].filter((name) => name !== "" && exists(path.join(dir, name)));

/** Whether the container of this version is not out yet, by the word of whoever hands it out: a Dockerfile that names it could not be built. Where nobody can say, it is taken to be there. */
async function isImageMissing(doFetch: typeof fetch): Promise<boolean> {
    const [, host, name] = /^([^/]+)\/(.+)$/.exec(IMAGE) ?? [];
    try {
        const signal = AbortSignal.timeout(5_000);
        const { token } = (await (await doFetch(`https://${host}/token?scope=repository:${name}:pull`, { signal })).json()) as { token?: string };
        const accept = "application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json";
        const { status } = await doFetch(`https://${host}/v2/${name}/manifests/${VERSION}`, { method: "HEAD", headers: { authorization: `Bearer ${token ?? ""}`, accept }, signal });
        return [401, 403, 404].includes(status);
    } catch {
        return false;
    }
}

/** How this is run once more: by npx, and out of the container where it was run from that, for whoever has no Node.js. */
const runOther = ({ home }: Surroundings, { package: given, endpoint }: Options): string => (home === "" ? `docker run --rm -u "$(id -u):$(id -g)" -v "$PWD:/site" -w /site ${IMAGE}` : runFrom(given || specAt((endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, ""))));

/** Where a website was set up by hand, what is to be done with a newer version. Nothing here says at which port it is, or who hands it its visitors by now. */
const newerByHand = (): string[] => [
    `Where you start it, put ${VERSION} in the place of the version that is there, and start it again:\n       ${IMAGE}:${VERSION}\n     or, without Docker:\n       sudo npm install -g ${PACKAGE}@${VERSION} && sudo systemctl restart cantic-maze`,
];
/** And how it is taken out again: whoever stops it first has a website that nobody can reach. */
const goneByHand = (): string[] => [
    "Have your web server, or whatever else hands your website its visitors, go to your website itself again, as before.",
    "Only then stop it where you started it:\n       docker rm -f cantic-maze\n     or, without Docker:\n       sudo systemctl disable --now cantic-maze",
];

async function initOther(options: Options, around: Surroundings, dir: string, other: Other, end: AtTheEnd): Promise<number> {
    const changes = changesIn(dir, options.dryRun);
    const tell = options.dryRun ? () => undefined : around.out;
    const run = runOther(around, options);
    const isPut = other.puts.length > 0;
    tell(`This folder is a website ${other.kind}: ${path.basename(dir)}`);
    const number = naming(dir, other).map((name) => wordIn(changes.read(name) ?? "")).find((one) => one !== "") ?? "";
    /** One that guards by itself goes on doing so until somebody signs it up. */
    const isAlone = options.isAlone || (number === ALONE && options.site === "" && options.key === "");
    const typed = isAlone ? "" : await ownAddress(options.site, around);
    if (!options.dryRun && (isPut || other.procfile === "") && (await isImageMissing(around.fetch))) {
        throw new Error(`Version ${VERSION} of the container is not out yet, and your website could not be built with it. Try again in a while. Nothing was changed, and nobody was signed up.`);
    }
    const mine = kept(around).find(({ siteKey, folder }) => siteKey !== undefined && (number !== "" ? numberOf(siteKey) === number : folder === dir));
    let endpoint = (options.endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, "");
    const was = mine?.site ?? "";
    // Whoever gives another address than before means that one now.
    const isSame = typed === "" || options.command === "update" || was === "" || isSameSite(typed, was) || (!options.dryRun && isSameSite(await whereItIs(typed.trim(), { around, tell: () => undefined }), was));
    let [key, ownerUrl, isKept, its] = isAlone ? ["", "", false, ALONE] : [options.key || (isSame ? (mine?.siteKey ?? "") : ""), "", false, isSame && number !== ALONE ? number : ""];
    if (options.command === "update" && number === "" && key === "") {
        throw new Error(`This website is not set up in this folder yet. Set it up first: ${run} ${EXAMPLE}`);
    }
    if (its === "" && key === "" && !options.dryRun) {
        const signed = await signUp({ around, dir, tell, helps: end.helps, isByHand: !isPut }, endpoint, typed);
        ({ key, ownerUrl, endpoint, isKept } = signed);
        tell(`Signed up ${signed.enrolled.site}. No account needed.${number === "" ? "" : number === ALONE ? "\nIt guarded by itself until now." : `\nThis folder was set up for ${was || "another website"} until now.`}`);
    } else if (!options.dryRun && !isAlone) {
        tell("This website is signed up already. Going on with the number it has.");
    }
    its = key !== "" ? numberOf(key) : its || "cs_<your website's number>";
    const left: string[] = [];
    for (const { file, put } of other.puts) {
        const before = changes.read(file) ?? "";
        const isRenewed = isIn(before);
        changes.put(file, put(its, VERSION));
        tell(isRenewed ? `Brought ${file} up to date.` : file === other.file ? `Changed ${file}: Cantic Maze comes along in your website's container, stands in front of it at the same port, and starts it the way the container did.` : `Changed ${file}, which has words of its own that start your website.`);
    }
    for (const name of naming(dir, other)) {
        const content = changes.read(name) ?? "";
        const anew = withWord(content, its).replace(new RegExp(`(${IMAGE.replaceAll(".", "\\.")}:)\\d+\\.\\d+\\.\\d+`, "g"), `$1${VERSION}`);
        if (anew !== content) {
            changes.put(name, anew);
            tell(`Brought ${name} up to date.`);
        }
    }
    /** Whether it stands in the files here, so that nothing but deploying is left. */
    const isDone = isPut || (number !== "" && naming(dir, other).some((name) => (changes.read(name) ?? "").includes(its)));
    if (isDone && !isPut && /cantic-maze/.test(other.procfile)) {
        left.push(`Bring the plugin itself up to date, and commit package.json and package-lock.json:\n       npm install ${PACKAGE}@${VERSION}`);
    } else if (!isDone && mine?.isByHand === true && isSame && !isAlone) {
        left.push(...newerByHand());
    } else if (!isDone) {
        left.push(...stepsFor(other, its, VERSION));
    }
    if (endpoint !== DEFAULT_ENDPOINT) {
        left.push(`Add these settings where it runs:\n       ${KEY_NAME}=${key || NO_KEY}\n       ${ENDPOINT_NAME}=${endpoint}`);
    }
    if (isPut) {
        left.push(...alsoAt(other, its));
        const others = other.others.filter((one) => !/dev|test|ci\b|worker|base/i.test(one));
        if (others.length > 0) {
            tell(`Your live website is taken to be made from ${other.file}. If it is ${others.join(" or ")}, say so: ${run} --dockerfile ${others[0]}`);
        }
    }
    if (isAlone && number !== ALONE) {
        left.push(saysWhatIsInFront());
    } else if (!isAlone && number === ALONE) {
        left.push(TAKE_THE_WORD_OUT);
    }
    const touched = changes.touched();
    const commit = findUp(dir, ".git") !== null && touched.length > 0 ? `Commit what changed (${touched.join(", ")}), and deploy` : "Deploy";
    if (isDone) {
        left.push(`${commit} your website the way you always do. ${endpoint === DEFAULT_ENDPOINT && left.length === 0 && !isAlone ? "That is all: there is no key to set. " : ""}It does nothing before that.${isAlone ? "" : " Your private page says by itself once it is connected."}`);
    }
    if (options.dryRun) {
        return sayDry(around, changes, left);
    }
    if (isAlone) {
        around.out(`\n${number === ALONE ? "It goes on guarding by itself, as before." : NOBODY_ELSE}\n${isPut ? `\nTo take it out again: ${run} remove\n` : ""}`);
        sayLeft(around, left);
        end.isAloneNow = number !== ALONE;
        return 0;
    }
    sayPageOf(around, { ownerUrl, isKept, key, run });
    try {
        const result = key === "" ? null : await ask(around, endpoint, key, isDone);
        if (result?.connected) {
            around.out("");
            sayConnected(around, result, howToGuard(dir, null));
        }
    } catch (error) {
        around.out(`\n${(error as Error).message}`);
    }
    if (ownerUrl !== "" && around.isWatched) {
        around.browse(ownerUrl);
    }
    if (isPut) {
        around.out(`To take it out again: ${run} remove\n`);
    } else {
        around.out(isDone ? "" : "Your private page says by itself once it is connected. There is no key to set.\n");
    }
    sayLeft(around, left);
    return 0;
}

async function checkOther(options: Options, around: Surroundings, dir: string, other: Other): Promise<number> {
    const number = naming(dir, other).map((name) => wordIn(read(path.join(dir, name)) ?? "")).find((one) => one !== "") ?? "";
    if (number === ALONE) {
        around.out(GUARDS_BY_ITSELF);
        return 0;
    }
    const mine = kept(around).find(({ siteKey, folder }) => siteKey !== undefined && (number !== "" ? numberOf(siteKey) === number : folder === dir));
    if (mine?.siteKey === undefined) {
        const notHere = around.home === "" ? "This website is set up. Whether it is connected stands on its private page: nothing of that is kept where this runs." : "This website is set up, but not on this computer. Whether it is connected stands on its private page, which whoever set it up has the link to.";
        throw new Error(number === "" ? `This website is not set up in this folder yet. Set it up first: ${runOther(around, options)} ${EXAMPLE}` : notHere);
    }
    return (await check(options, around, (options.endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, ""), mine.siteKey, howToGuard(dir, null))) ? 0 : 2;
}

/** Takes out of the folder of a website in another language what stands in front of it. */
function removeOther(options: Options, around: Surroundings, dir: string, other: Other): number {
    const changes = changesIn(dir, options.dryRun);
    const wasAlone = naming(dir, other).some((name) => wordIn(changes.read(name) ?? "") === ALONE);
    for (const name of naming(dir, other)) {
        const text = changes.read(name) ?? "";
        if (isIn(text)) {
            changes.put(name, takenOut(text));
        }
    }
    const left = naming(dir, other).filter((name) => [IMAGE, "cantic-maze"].some((word) => (changes.read(name) ?? "").includes(word))).map((name) =>
        name === "Procfile"
            ? `In the Procfile, take out what stands before the command that starts your website: all from "node_modules/.bin/cantic-maze" to the "--". Then: npm uninstall ${PACKAGE}`
            : `In ${name}, have your visitors go to your website itself again: give it its "ports:" back, or its line in your web server's settings. Then take the service out that is made from ${IMAGE}.`,
    );
    const isByHand = left.length === 0 && changes.shown().length === 0 && kept(around).some(({ folder, isByHand: its }) => folder === dir && its === true);
    if (isByHand) {
        left.push(...goneByHand());
    } else if (changes.shown().length === 0 && left.length === 0) {
        around.out("There is nothing of the plugin in this folder.");
        return 0;
    } else {
        left.push("Deploy your website, the way you always do.");
    }
    if (changes.shown().length > 0) {
        around.out(`${options.dryRun ? "This is all that would change in this folder:" : "Taken out of this folder:"}\n\n${changes.shown().map((line) => `  ${line}`).join("\n")}\n`);
    }
    sayLeft(around, left);
    around.out(`${wasAlone ? "" : "\nWhat the service keeps of this website you delete on your private page, under Settings."}${options.dryRun ? "\nNothing was changed. Run it again without --dry-run to do it." : ""}`);
    return 0;
}

async function init(options: Options, around: Surroundings, dir: string, project: Project, helps: Helped[]): Promise<number> {
    let endpoint = (options.endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, "");
    let key = options.key;
    let ownerUrl = "";
    /** Whether the link to the private page could be kept on this computer. */
    let isKept = false;
    const has = installedVersion(dir, PACKAGE);
    if (options.package === "" && isNewer(has, VERSION)) {
        throw new Error(`Version ${has} of the plugin is here already, and this installer is older (${VERSION}). Run the newest one: ${RUN} update`);
    }
    const work: Work = { options, around, dir, project, changes: changesIn(dir, options.dryRun), tell: options.dryRun ? () => undefined : around.out, left: [], number: "", helps };
    const { tell } = work;
    tell(seenAs(work));
    const typed = await ownAddress(options.site, around);
    // A website that is set up here already keeps its key: it is brought up to date, not signed up again.
    const there = key === "" ? findKey(dir, project, around) : { key: "", endpoint: "", number: "" };
    /** One that guarded by itself until now is signed up like any other. */
    const wasAlone = there.number === ALONE;
    const found = wasAlone ? { key: "", endpoint: "", number: "" } : there;
    if (found.key !== "") {
        endpoint = (options.endpoint || found.endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, "");
    }
    // The address that is given decides. Whoever gave another one before, by mistake or because the website has moved, means this one now.
    const was = found.key !== "" && typed !== "" && options.command !== "update" ? await siteOf(around, endpoint, found.key) : "";
    // Whoever types shop.com once more means the website that was signed up as www.shop.com, because that is where it sends its visitors.
    const isSame = was === "" || isSameSite(typed, was) || (!options.dryRun && isSameSite(await whereItIs(typed.trim(), { ...work, tell: () => undefined }), was));
    const saved = isSame ? found : { key: "", endpoint: "", number: "" };
    const isKnown = saved.key !== "" || saved.number !== "";
    /** With a key and no plugin in its code something stopped the installer the last time, before it was done. */
    const isSetUp = isKnown && (project.action === "already" || project.action === "renew");
    if (isKnown) {
        key = saved.key;
    } else if (options.command === "update") {
        throw new Error(`No site key was found in this folder. Set the website up first: ${RUN} ${EXAMPLE}`);
    }
    /** Our own service hands a website its key once it is live. One of somebody's own, and a Worker at Cloudflare, have theirs set by hand. */
    const numberFor = (its: string): string => (endpoint !== DEFAULT_ENDPOINT || isWorker(project, dir) ? "" : its === "" ? saved.number : its === NO_KEY ? "cs_<your website's number>" : numberOf(its));
    // It is gone through once without doing it, to see which files it comes to.
    const trial: Work = { ...work, changes: changesIn(dir, true), tell: () => undefined, left: [], number: numberFor(key || NO_KEY) };
    saveKey(trial, endpoint, key || NO_KEY);
    wire(trial);
    throwIfLocked(dir, trial.changes.touched());
    if (isKnown && key === "" && typed !== "" && options.command !== "update") {
        // Which address goes with a number only the service knows, and it tells nobody who has no key.
        tell(`This website was set up on another computer, and that stays as it is. If ${typed.trim()} is another address than it was set up for, take it out first: ${RUN} remove`);
    }
    if (isKnown) {
        tell(isSetUp ? "This website is set up here already. Bringing it up to date with the key it has." : "This website is signed up already. Going on with the key it has.");
    }
    let spec = options.package || specAt(endpoint);

    if (!isKnown && key === "" && options.dryRun) {
        key = NO_KEY;
    } else if (!isKnown && key === "") {
        const signed = await signUp(work, endpoint, typed);
        const { enrolled } = signed;
        ({ key, ownerUrl, endpoint, isKept } = signed);
        // By its name alone a package manager may choose an older version: what is written below is this one's.
        const named = enrolled.package === PACKAGE ? `${PACKAGE}@${VERSION}` : enrolled.package;
        spec = options.package || (endpoint === DEFAULT_ENDPOINT ? "" : named) || specAt(endpoint);
        if (!wasAlone && (!isSame || project.action === "already" || project.action === "renew")) {
            // A key that is set comes first. The old one would go on saying that this is the website from before.
            work.left.push(`Take ${KEY_NAME} out where your website is hosted, if you or somebody else once put it there: that one is from before.`);
        }
        if (wasAlone) {
            work.left.push(TAKE_THE_WORD_OUT);
        }
        tell(`Signed up ${enrolled.site}. No account needed.${wasAlone ? "\nIt guarded by itself until now." : saved.key === found.key ? "" : `\nThis folder was set up for ${was} until now. Its key makes way for the new one.`}`);
    }

    const sayPage = () => sayPageOf(around, { ownerUrl, isKept, key, run: runFrom(spec) });

    work.number = numberFor(key);
    try {
        saveKey(work, endpoint, key);
        const cameFrom = await putIn(work, endpoint, spec, has);
        if (cameFrom === null) {
            sayPage();
            return 1;
        }
        spec = cameFrom;
        const isWhole = wire(work);
        /** Somebody has the plugin in lines of their own, which are never touched: those do not say which website this is. */
        // Vercel, Netlify and their like start a website many times over and stop it again: there all of those are given the key once, by a setting.
        const isInCopies = !project.hasOwnServer;
        const isUntold = work.number !== "" && project.action !== "manual" && ![project.file, "package.json"].some((file) => file !== "" && work.changes.read(file)?.includes(work.number));
        tidy(work);
        const holes = project.kind === "next" && !options.dryRun ? await nextsHoles(around.fetch, dir, project.manager) : "";
        if (holes !== "") {
            work.left.unshift(holes);
        }
        const setting = `${KEY_NAME}=${key}${endpoint !== DEFAULT_ENDPOINT ? `\n       ${ENDPOINT_NAME}=${endpoint}` : ""}`;
        return await sayWhatIsLeft(work, { endpoint, key, ownerUrl, spec, isNew: !isSetUp, setting: isSetUp || (work.number !== "" && !isUntold && !isInCopies) ? "" : setting, isWhole: isWhole && options.install, sayPage });
    } catch (error) {
        if (ownerUrl !== "") {
            sayPage();
        }
        throw error;
    }
}

/** What the service says of a key that it does not know (yet, or any more). */
const IS_GONE = "unknown site key";
/** Whether a website was taken off the service since: by its owner, or because no plugin was seen on it for days. Where nobody can say, it was not. */
const isGone = async (around: Surroundings, endpoint: string, key: string): Promise<boolean> =>
    around.fetch(`${endpoint}/v1/known/0`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(ANSWERS_WITHIN_MS) }).then(
        ({ status }) => status === 401,
        () => false,
    );

/**
 * Signs up several websites that one Worker stands in front of, and says how it is given all their keys at once (keysOfMany). Each is a website of its own at the
 * service, with its own key and its own page. Nothing in the folder is edited: a Worker is put together by hand. Those from before keep their keys, whether they
 * are named again or not: the line has to have all of them, because it takes the place of the one from before.
 */
/** What somebody is told to do with the keys of many websites: one line, or as many as Cloudflare needs for them. */
function keysToPaste(entries: string[]): string {
    const lines = keysInLines(entries);
    const put = (name: string) => `       npx wrangler secret put ${name}\n`;
    if (lines.length === 1) {
        return `Give it all the keys at once. Run this in its folder:\n${put(lines[0].name)}     and paste this one line when it asks:\n       ${lines[0].line}`;
    }
    const each = lines.map(({ name, line }) => `${put(name)}     and paste this one line when it asks:\n       ${line}`);
    return `Give it all the keys. Cloudflare takes no more than 5 KB in one secret, so there are ${lines.length} of them. Run this in its folder:\n${each.join("\n     Then:\n")}`;
}

async function initMany(options: Options, around: Surroundings, dir: string, project: Project, helps: Helped[]): Promise<number> {
    const work: Work = { options, around, dir, project, changes: changesIn(dir, options.dryRun), tell: options.dryRun ? () => undefined : around.out, left: [], number: "", helps };
    const { tell, left } = work;
    const many = manyHere(around, dir);
    const before = kept(around).filter(({ folder, siteKey }) => folder === dir && siteKey !== undefined);
    let endpoint = (options.endpoint || (many.length > 0 ? serviceOf(many[0]) : DEFAULT_ENDPOINT)).replace(/\/+$/, "");
    let spec = options.package || specAt(endpoint);
    tell(seenAs(work));
    if (new Set([...many.map(({ site }) => site), options.site, ...options.others]).size > MOST_AT_ONE_WORKER) {
        throw new Error(`One Worker takes the keys of ${MOST_AT_ONE_WORKER} websites at the most. Make another Worker, in a folder of its own, for the others.`);
    }
    const isOneOfThese = (at: string) => many.some(({ site }) => site === at);
    // Whoever types shop.com means www.shop.com where that is what it sends its visitors on to.
    const named: string[] = [];
    for (const typed of [options.site, ...options.others].filter((one) => one !== "")) {
        named.push(options.dryRun || isOneOfThese(typed) ? typed : await whereItIs((await ownAddress(typed, around)).trim(), work));
    }
    const sites: { site: string; ownerUrl: string; siteKey: string }[] = [];
    let signedUp = 0;
    try {
        for (const at of [...many.map(({ site }) => site), ...named]) {
            if (sites.some(({ site }) => isSameSite(at, site))) {
                continue;
            }
            const known = before.find(({ site }) => isSameSite(at, site));
            const wasTakenOff = known?.siteKey !== undefined && !options.dryRun && (await isGone(around, serviceOf(known), known.siteKey));
            if (wasTakenOff && !named.some((one) => isSameSite(one, known.site))) {
                // Its owner may have done that on its page, and named another one here, or none.
                tell(`${inShort(known.site)} was taken off the service, and is left out. To sign it up once more, name it: ${RUN} ${inShort(known.site)}`);
                continue;
            }
            if (known?.siteKey !== undefined && !wasTakenOff) {
                sites.push({ site: known.site, ownerUrl: known.ownerUrl, siteKey: known.siteKey });
                if (known.isOneOfMany !== true && !options.dryRun) {
                    keep(around, { ...known, isOneOfMany: true });
                }
                tell(`${inShort(known.site)} is signed up already, and keeps its key.`);
            } else if (options.dryRun) {
                sites.push({ site: at, ownerUrl: "", siteKey: NO_KEY });
            } else {
                if (known !== undefined) {
                    tell(`${inShort(known.site)} was taken off the service in the meantime. It is signed up once more, and gets a new key and a new page.`);
                    forget(around, known);
                }
                const signed = await signUp({ around, dir, tell: () => undefined, helps, isOneOfMany: true }, endpoint, at);
                sites.push({ site: signed.enrolled.site, ownerUrl: signed.ownerUrl, siteKey: signed.key });
                spec = options.package || (signed.endpoint === DEFAULT_ENDPOINT ? specAt(DEFAULT_ENDPOINT) : signed.enrolled.package) || spec;
                endpoint = signed.endpoint;
                signedUp++;
                tell(`Signed up ${inShort(signed.enrolled.site)}.`);
            }
        }
    } catch (error) {
        if (sites.some(({ ownerUrl }) => ownerUrl !== "")) {
            around.out(`\nThese are signed up, and keep their keys when you run the same line again:\n${listed(sites)}`);
        }
        throw error;
    }
    if (sites.length === 0) {
        throw new Error(`None of this Worker's websites is at the service any more. To sign them up once more, name them: ${RUN} ${many.map(({ site }) => inShort(site)).join(" ")}`);
    }
    const cameFrom = await putIn(work, endpoint, spec, installedVersion(dir, PACKAGE));
    const deploys = "Deploy your Worker: npx wrangler deploy";
    if (options.command === "update" && signedUp === 0) {
        left.push(deploys);
    } else {
        const names = sites.map(({ site }) => new URL(/^https?:/i.test(site) ? site : `https://${site}`).hostname);
        left.push(
            `Put the plugin into your Worker's file. A Worker that only stands in front of your websites is this line alone:\n${underAStep(`export { default } from "${PACKAGE}/cloudflare";`)}\n     Where your Worker is the website itself, leave its code as it is, and put the plugin around its answers, in place of export default app:\n${underAStep(AROUND_THE_APP)}\n     Then put this into its settings, in wrangler.jsonc:\n       "compatibility_flags": ["nodejs_compat"]`,
            deploys,
            `${keysToPaste(sites.map(({ siteKey }, at) => `${names[at]}=${siteKey}`))}${endpoint === DEFAULT_ENDPOINT ? "" : `\n     And set ${ENDPOINT_NAME} to ${endpoint}, as a variable of the Worker.`}`,
            `In Cloudflare's dashboard, under Workers Routes, send your websites to this Worker: ${names.map((name) => `${name}/*`).join(", ")}\n     Choose "Fail open" there. On the free plan a Worker answers 100,000 requests a day, and after that your visitors get your websites without the plugin. Otherwise they'd get an error.`,
        );
    }
    if (options.dryRun) {
        return sayDry(around, work.changes, left);
    }
    around.out(`\nTheir private pages, with the live view. Keep these links to yourself:\n${listed(sites)}\n  To open all of them from this computer: ${runFrom(spec)} open\n`);
    sayLeft(around, left);
    around.out(`\nWhether they are connected: ${runFrom(spec)} check`);
    return cameFrom === null ? 1 : 0;
}

/** What somebody is told who asks how a website is that has no private page. */
const GUARDS_BY_ITSELF = "This website guards by itself. Nothing is sent to us, so there is nothing to ask us either. Who was locked out, and why, stands in your website's own log.";
/** The same, right after it was set up. */
const NOBODY_ELSE = "Nobody was signed up, and your website never sends anything to us or to anybody else. So there is no made-up company, no private page and no alerts. Who was locked out, and why, stands in your website's own log.";
/** Where many copies of a website run, each has to know whom another locked out. */
/** The same word with a text behind it that nobody can guess, for a website of which many copies run. It is made here, so that nobody has to think of one. */
const withText = (): string => `alone:${randomBytes(16).toString("hex")}`;
/** Where the word stands in no file of the website's: somebody put the plugin in by hand, or starts it by hand. */
const SAY_IT_THERE = `Where your website runs, set this. Without it nothing changes, because the plugin was put in by hand here:\n       ${KEY_NAME}=alone`;
/** What is set comes before what stands in the code. */
const TAKE_THE_WORD_OUT = `If you set ${KEY_NAME}=alone where your website runs, take it out there. As long as it is set, it guards by itself.`;
/** With the maze service that is found out from outside. Here nobody does, and without it all visitors look like one. */
const saysWhatIsInFront = (isNext = false): string =>
    `Say what stands in front of your website. Set this where it runs if it is nginx, Caddy, Traefik, a load balancer, or a host like Railway or Render (2 if there are two of them):\n       CANTIC_TRUST_PROXY=1\n     ${isNext ? "If nothing does, put one of them there: Next.js itself does not tell the plugin who comes." : "If nothing does, set it to 0."} As long as the plugin cannot tell your visitors apart it locks out nobody, and your log says so.`;
const BY_THAT_TEXT = "By that text they know each other. Keep it to yourself, like a password: whoever has it gets past the plugin. The lock is still weaker there than on one server. With our service every copy knows at once.";

/** Puts the plugin into a website's code where it is to guard by itself (keys.ts). Nobody is signed up, and the maze service is asked nothing. */
async function initAlone(options: Options, around: Surroundings, dir: string, project: Project, end: AtTheEnd): Promise<number> {
    const has = installedVersion(dir, PACKAGE);
    if (options.package === "" && isNewer(has, VERSION)) {
        throw new Error(`Version ${has} of the plugin is here already, and this installer is older (${VERSION}). Run the newest one: ${RUN} update`);
    }
    const work: Work = { options, around, dir, project, changes: changesIn(dir, options.dryRun), tell: options.dryRun ? () => undefined : around.out, left: [], number: ALONE, helps: [] };
    const { tell, left } = work;
    tell(seenAs(work));
    const before = findKey(dir, project, around);
    const isNew = before.number !== ALONE;
    const trial: Work = { ...work, changes: changesIn(dir, true), tell: () => undefined, left: [] };
    wire(trial);
    throwIfLocked(dir, trial.changes.touched());
    const spec = await putIn(work, DEFAULT_ENDPOINT, options.package || specAt(DEFAULT_ENDPOINT), has);
    if (spec === null) {
        return 1;
    }
    wire(work);
    tidy(work);
    const holes = project.kind === "next" && !options.dryRun ? await nextsHoles(around.fetch, dir, project.manager) : "";
    if (holes !== "") {
        left.unshift(holes);
    }
    if (before.key !== "" || (isNew && before.number !== "")) {
        left.push(`${isNew ? "This website was signed up until now. " : ""}Take ${KEY_NAME} out where it runs, if a key stands there, and out of ${project.envFile}: a key that is set comes first.${isNew ? " What we keep of it you delete on its private page, under Settings." : ""}`);
    }
    if (isNew && isWorker(project, dir)) {
        left.push(`Tell your Worker so. Run this in its folder:\n       npx wrangler secret put ${KEY_NAME}\n     and paste this when it asks:\n       ${withText()}\n     Many copies of a Worker run, and each only knows whom it locked out itself. ${BY_THAT_TEXT}`);
    } else if (isNew && !project.hasOwnServer) {
        left.push(`Many copies of your website run there, and each only knows whom it locked out itself. Add this setting. ${BY_THAT_TEXT}\n       ${KEY_NAME}=${withText()}`);
    } else if (![project.file, "package.json"].some((file) => file !== "" && wordIn(work.changes.read(file) ?? "") === ALONE)) {
        left.push(SAY_IT_THERE);
    }
    if (isNew && project.hasOwnServer && !isWorker(project, dir)) {
        left.push(saysWhatIsInFront(project.kind === "next"));
    }
    left.push(deployStep(work, isNew, true));
    if (options.dryRun) {
        return sayDry(around, work.changes, left);
    }
    around.out(`\n${isNew ? NOBODY_ELSE : "It goes on guarding by itself, as before."}\n\nTo take it all out again: ${runFrom(spec)} remove\n`);
    sayLeft(around, left);
    end.isAloneNow = isNew;
    return 0;
}

/** Where a website's folder still has the plugin by its earlier name, and what each of those files says with the new one. */
function byOldName(dir: string): { file: string; anew: string }[] {
    const files = [...new Set([...codeFiles(dir), "package.json", ".gitignore", ...hostsNaming(dir, `${OLD_PACKAGE}/start`)])];
    return files.flatMap((file) => {
        const text = read(path.join(dir, file)) ?? "";
        // Which packages there are is the package manager's to write down. What the website is started with is not.
        const anew = file === "package.json" ? text.replaceAll(`${OLD_PACKAGE}/`, `${PACKAGE}/`) : renamed(text);
        return anew === text ? [] : [{ file, anew }];
    });
}

const hasOldPackage = ({ packageDir }: Project): boolean => {
    const { dependencies = {}, devDependencies = {} } = packageOf(packageDir) ?? {};
    return OLD_PACKAGE in dependencies || OLD_PACKAGE in devDependencies;
};
const hasOldName = (dir: string, project: Project): boolean => hasOldPackage(project) || byOldName(dir).length > 0;

/**
 * Gives the plugin the name that it has now, before anything else is done: first the new package, then every line that loads it, and then the old package goes. Where the
 * new one cannot be had nothing is changed. Says whether it was done.
 */
async function giveNewName(options: Options, around: Surroundings, dir: string, project: Project): Promise<boolean> {
    const changes = changesIn(dir, options.dryRun);
    const work: Work = { options, around, dir, project, changes, tell: options.dryRun ? () => undefined : around.out, left: [], number: "", helps: [] };
    const endpoint = (options.endpoint || findKey(dir, project, around).endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, "");
    around.out(`The plugin is called ${PACKAGE} now, and was ${OLD_PACKAGE} before.`);
    if (options.command !== "remove" && (await putIn(work, endpoint, options.package || specAt(endpoint), installedVersion(dir, PACKAGE))) === null) {
        return false;
    }
    byOldName(dir).forEach(({ file, anew }) => changes.put(file, anew));
    for (const file of codeFiles(dir)) {
        const to = renamedFile(file);
        if (to !== null) {
            changes.move(file, to);
        }
    }
    const command = `${project.manager} ${project.manager === "npm" ? "uninstall" : "remove"} ${OLD_PACKAGE}`;
    const [program, ...args] = command.split(" ");
    if (!hasOldPackage(project)) {
        // Somebody has taken it out already.
    } else if (options.dryRun) {
        changes.note(packageChange(project, dir, command));
    } else if (!options.install || managed(project, () => around.run(program, args, project.packageDir, true)) !== true) {
        around.out(`Take the old package out: ${command}`);
    }
    if (options.dryRun) {
        const all = changes.shown().map((line) => `  ${line}`).join("\n");
        around.out(`First of all it would be given that name in this folder:\n\n${all}\n\nNothing was changed. Run it again without --dry-run to do it.`);
    } else {
        around.out("Everything in this folder that loads it goes by the new name.");
    }
    return true;
}

/** Saves the key where the website reads it. By itself it does nothing, and whatever stops the rest goes on from it. */
function saveKey({ around, dir, project, changes, tell, left, number }: Work, endpoint: string, key: string) {
    const file = [project.envFile, ".env.local", ".env"].find((one) => new RegExp(`^${KEY_NAME}=`, "m").test(changes.read(one) ?? "")) ?? project.envFile;
    if (number !== "" && (key === "" || !new RegExp(`^${KEY_NAME}=["']?cd_`, "m").test(changes.read(file) ?? ""))) {
        // It gets there by itself. One that was put there before is kept right, because a key that is set comes first. And whoever switched the plugin off there meant that.
        return;
    }
    let env = setEnv(changes.read(file) ?? "", KEY_NAME, key);
    if (endpoint !== DEFAULT_ENDPOINT) {
        env = setEnv(env, ENDPOINT_NAME, endpoint);
    }
    changes.put(file, env, 0o600);
    tell(`Saved the site key in ${file}.`);
    const { isPart, isKeptOut } = inRepository(dir, file, around.git);
    const gitignore = changes.read(".gitignore");
    if (!isKeptOut && (gitignore !== null || isPart || findUp(dir, ".git") !== null)) {
        changes.put(".gitignore", withKeptOut(gitignore ?? "", file));
        tell(`Added ${file} to .gitignore${isPart ? "" : ", so the key stays out of your repository"}.`);
    }
    if (isPart) {
        // What is in a repository already stays in it, whatever .gitignore says.
        left.push(
            `Keep the site key out of your repository: it is in ${file}, and that file is part of the repository already. Whoever has the key can get past the plugin. Take the file out of git, which leaves it on this computer, and commit that:\n       git rm --cached ${file}\n     Or take the line with ${KEY_NAME} out of it again, and set it only where your website runs.`,
        );
    }
}

/** Puts the package in. Gives where it came from, or null where it could not be had. What the website's code is made to load is only in this very version of it. */
async function putIn({ options, around, dir, project, changes, tell, left }: Work, endpoint: string, spec: string, has: string): Promise<string | null> {
    // One that came by an address is put in once more, by its name: newer package managers take nothing from an address.
    const isAsAsked = !/^https?:/.test(project.from) || project.from === spec;
    if (project.installed && has === VERSION && isAsAsked && options.package === "") {
        tell("The package is already installed.");
        return spec;
    }
    if (!options.install) {
        left.push(`Install the package: ${installCommand(project.manager, spec)}`);
        return spec;
    }
    if (options.dryRun) {
        changes.note(packageChange(project, dir, installCommand(project.manager, spec)));
        return spec;
    }
    around.out(`Installing the package with ${project.manager}…`);
    let isMissing = false;
    const installs = (from: string, isLast: boolean) => {
        const [command, ...args] = installWords(project.manager, from);
        // npm's own advice about other packages is not what the person came for.
        const done = managed(project, () => around.run(command, project.manager === "npm" ? [...args, "--no-audit", "--no-fund"] : args, project.packageDir, isLast));
        isMissing = done === "missing";
        // A package manager may end in complaints about somebody else's package, with this one put in all the same.
        return done === true || (installedVersion(dir, PACKAGE) === VERSION && PACKAGE in (packageOf(project.packageDir)?.dependencies ?? {}));
    };
    // A version may be out here a little before it is in the public registry. Where it is there and was not
    // taken, somebody has a reason: a package manager may have to wait some days with anything new. That is not to be got around.
    const ours = copyAt(endpoint);
    const hasAnother = options.package === "" && spec === `${PACKAGE}@${VERSION}` && (await isNotOutYet(around.fetch));
    if (installs(spec, !hasAnother)) {
        around.out("Installed the package.");
        return spec;
    }
    if (hasAnother && !isMissing && installs(ours, true)) {
        around.out(`Installed the package from ${endpoint}: this version was not to be had from the public registry.`);
        return ours;
    }
    // A website whose code asks for a package that is not there does not start.
    around.out(
        (isMissing
            ? `\nStopped: ${project.manager} is not installed on this computer, and this website's packages are put in with it (${path.basename(project.lock)}). Your website's code was left as it was.\n`
            : `\nStopped: the package could not be installed, so your website's code was left as it was. What ${project.manager} said is above.\nMany a company has its package manager wait some days before it takes a new version. Then it goes in once those are over.\n`) +
            `This goes on from here${isMissing ? " once it is there" : ""}:\n  ${runFrom(spec)} update`,
    );
    return null;
}

/** A whole file of the plugin's, written the way the website's own are: with the same quotes and steps. */
function asTheirs({ dir }: Work, text: string): string {
    const style = styleHere(dir);
    return style === null ? text : inStyle(text, style);
}

/** Whether a file is the plugin's own and nothing else's, however a formatter laid it out. */
const isPlugins = (file: string, content: string): boolean => isOurNextFile(content) || wasOneLineIn(content) !== null || (NEXT_CONFIGS.includes(file) && isOwnConfig(content));

const WHY_MARKUP = "The plugin's own markup, and nothing that anybody sent.";
/** What one of the website's own tools makes of a text. Null where it does not run, or says nothing. */
function asked({ around, dir }: Work, args: string[], text: string): string | null {
    const said = around.tool(args, text, dir)?.replace(/\r\n/g, "\n") ?? "";
    return said.trim() === "" ? null : said;
}

/** What keeps Biome from finding fault with a file. It says itself where that has to stand, but for versions before 2: those are told what they all ask for. */
function quietForBiome(work: Work, biome: string, file: string, text: string): string {
    const said = asked(work, [biome, "lint", "--suppress", `--reason=${WHY_MARKUP}`, `--stdin-file-path=${inCode(file)}`], text);
    return said !== null
        ? said.replaceAll("<explanation>", WHY_MARKUP)
        : text.replace(/^([ \t]*)(?=.*dangerouslySetInnerHTML)/m, (_, indent: string) => `${indent}// biome-ignore lint/security/noDangerouslySetInnerHtml: ${WHY_MARKUP}\n${indent}`);
}

/** Has ESLint look through texts, for the files they go by. It puts right what it can, and says what is left. */
const LOOKS_THROUGH = `
const { loadESLint, ESLint } = require(process.argv[1]);
let said = "";
process.stdin.on("data", (piece) => (said += piece)).on("end", async () => {
    const eslint = new (loadESLint === undefined ? ESLint : await loadESLint())({ cwd: process.cwd(), fix: true });
    const all = [];
    for (const { file, text } of JSON.parse(said)) {
        const [one = {}] = await eslint.lintText(text, { filePath: file, warnIgnored: false });
        all.push({ text: one.output ?? text, faults: (one.messages ?? []).filter(({ ruleId }) => ruleId !== null).map(({ ruleId }) => ruleId) });
    }
    process.stdout.write("\\n" + JSON.stringify(all));
});`;

/** What ESLint says of each of these texts, or null where it does not run. */
function askEslint(work: Work, eslint: string, texts: { file: string; text: string }[]): { text: string; faults: string[] }[] | null {
    try {
        return JSON.parse(asked(work, ["-e", LOOKS_THROUGH, eslint], JSON.stringify(texts))?.split("\n").at(-1) ?? "null") as { text: string; faults: string[] }[] | null;
    } catch {
        return null;
    }
}

/**
 * Has the website's own tools look over the files that were changed. The plugin's own are put into the website's way of writing, and get a word for its linter only
 * where that finds fault with them. One of the website's is put right where a tool was content with it before and is not any more, and left alone otherwise.
 */
function tidy(work: Work) {
    const { dir, changes, left } = work;
    const isKnown = (file: string, content: string) => isPlugins(file, content) || isFrontFile(file, content);
    const files = changes.written().flatMap(({ file, before }) => (/\.[cm]?[jt]sx?$/.test(file) ? [{ file, before, isOwn: isKnown(file, changes.read(file) ?? "") }] : []));
    const { format, biome, eslint } = files.length > 0 ? toolsIn(dir) : { format: null, biome: null, eslint: null };
    const formatted = (file: string, text: string): string => (format === null ? null : asked(work, format(file), text)) ?? text;
    for (const { file, before, isOwn } of format === null ? [] : files) {
        const after = changes.read(file) ?? "";
        const anew = isOwn && biome !== null ? formatted(file, quietForBiome(work, biome, file, formatted(file, after))) : isOwn || (before !== null && formatted(file, before) === before) ? formatted(file, after) : after;
        // Whatever is not known again could not be taken out again.
        if (!isOwn || isKnown(file, anew)) {
            changes.put(file, anew);
        }
    }
    if (eslint === null) {
        return;
    }
    const texts = files.flatMap(({ file, before, isOwn }) => [{ file, text: changes.read(file) ?? "" }, ...(isOwn || before === null ? [] : [{ file, text: before }])]);
    const said = askEslint(work, eslint, texts);
    for (const { file, before, isOwn } of said === null ? [] : files) {
        const [now, was] = texts.flatMap((one, at) => (one.file === file ? [{ ...one, ...said?.[at], given: one.text }] : [])) as { text: string; faults: string[]; given: string }[];
        if (isOwn) {
            changes.put(file, now.faults.length > 0 || now.text !== now.given ? `${QUIET}${now.given}` : now.given);
        } else if (before !== null && was.faults.length === 0 && was.text === was.given) {
            if (now.faults.length === 0) {
                changes.put(file, now.text);
            } else {
                left.push(`ESLint finds fault with ${file} since the change, by its rule ${now.faults[0]}. See to that once.`);
            }
        }
    }
}

/** Makes the small changes to the website's code. Gives whether the plugin runs once the website is live: whether nothing of it is left to be put in by hand. */
function wire(work: Work): boolean {
    const { project, changes, tell, left, number } = work;
    const { file, action } = project;
    const named = path.basename(file).startsWith("proxy") ? "proxy" : "middleware";
    const wired = action === "edit" ? wireExpress(changes.read(file) ?? "", project.module) : null;
    /** Whether the plugin's file stands there because of the installer: the website had none, or a narrower one. */
    let isOurs = action !== "already";
    if (action === "script" || (action === "already" && file === "package.json")) {
        loadFirst(work);
    } else if (action === "already") {
        const content = changes.read(file) ?? "";
        isOurs = isOurNextFile(content) || isFrontFile(file, content);
        const mine = nextFile(named, project.inNode, matchersFor(project.endsLive).usual, number);
        const anew = !isOurNextFile(content) ? renewedFront(file, content, changes.read(siteFile(file)), project.endsLive, number) : sameCode(content, mine) ? content : mine;
        if (anew === content) {
            tell(`${file} already has the plugin.`);
        } else {
            changes.put(file, asTheirs(work, anew));
            tell(`Brought ${file} up to date.`);
        }
        if (project.kind === "next" && !isOurs) {
            // Put in by hand: whether every address gets to it only the website itself can say.
            left.push(`Once your website is live, see whether every address of it reaches the plugin: ${RUN} check`);
        }
    } else if (action === "create" || action === "renew") {
        if (project.replaces !== undefined) {
            changes.drop(project.replaces);
        }
        changes.put(file, asTheirs(work, nextFile(named, project.inNode, matchersFor(project.endsLive).usual, number)));
        tell(project.replaces !== undefined ? `Brought ${project.replaces} up to date: it is ${file} now, as Next.js calls it.` : action === "renew" ? `Brought ${file} up to date.` : `Added ${file}.`);
    } else if (action === "front") {
        standInFront(work);
    } else if (action === "line") {
        changes.put(file, wireStart(changes.read(file) ?? ""));
        tell(`Added the plugin to ${file}.`);
    } else if (wired !== null) {
        changes.put(file, wired);
        tell(`Added the plugin to ${file}.`);
    } else {
        left.push(manualStep(project, changes.read(file) ?? "", number));
    }
    if (project.kind !== "next" && number !== "") {
        const manifest = changes.read("package.json") ?? "";
        const numbered = withNumber(manifest, number);
        if (numbered !== manifest) {
            changes.put("package.json", numbered);
            tell(number === ALONE ? "Wrote into package.json that it guards by itself." : "Added the website's number to package.json. It is no secret: with it your live website gets its key by itself.");
        }
    } else if (number === "" && wordIn(changes.read("package.json") ?? "") === ALONE) {
        // It is given a key by hand from now on, and guards by itself no more.
        changes.put("package.json", withoutNumber(changes.read("package.json") ?? ""));
    }
    const isWhole = action !== "manual" && !(action === "edit" && wired === null);
    if (project.kind === "next") {
        if (isWhole) {
            keepFilesWhole(work, isOurs);
        }
        if (number !== ALONE) {
            // Without a maze there are no ways into one.
            showWaysIn(work);
        }
    }
    left.push(...[project.note ?? [], action === "already" ? [] : (project.unseen ?? [])].flat());
    return isWhole;
}

/** Has the scripts that start a program which is the whole server load the plugin before it. */
function loadFirst({ dir, project, changes, tell, left }: Work) {
    const source = changes.read(project.file) ?? "";
    const fileOf = (tool: string) => fileOfTool(dir, tool);
    const { text, names } = project.action === "script" ? pluginFirst(source, fileOf) : pluginAnew(source, fileOf);
    changes.put(project.file, text);
    const all = names.map((name) => `"${name}"`).join(" and ");
    tell(names.length === 0 ? `${project.file} has your website started with the plugin already.` : `Changed ${project.file}: ${all} ${names.length === 1 ? "loads" : "load"} the plugin before the server.`);
    const [started] = scriptsOf(text).filter(({ script }) => [FIRST, FIRST.replace(" ", "=")].some((word) => script.includes(word)));
    if (started !== undefined) {
        left.push(`Have your website started by "${started.name}" of your package.json, or like this. ${NEEDS_THE_PACKAGE}\n       ${started.script}`);
    }
}

/** Said where a website's own file may run for every address, as far as the installer can read it. The plugin's leaves nothing out then either. */
const LIVE_ENDS = "Live connections (WebSocket) end there, as before: Next.js 13 and 14 end each one that any middleware file is asked about, and yours may be asked about every address.";

/** Puts the plugin's file in the place of the website's own proxy, which gets another name beside it. */
function standInFront(work: Work) {
    const { dir, project, changes, tell, left } = work;
    const { file } = project;
    const own = siteFile(file);
    const content = changes.read(file) ?? "";
    changes.move(file, own);
    changes.put(file, asTheirs(work, frontFor(file, own, content, project.endsLive, work.number)));
    tell(`Put the plugin in front of your own ${file}. Yours is in ${own} now, unchanged, and runs for the same addresses as before.`);
    if (project.endsLive && namedByTheirs(content, true) === undefined) {
        tell(LIVE_ENDS);
    }
    const moved = loadElsewhere(dir, changes, file, own);
    if (moved.length > 0) {
        tell(`What ${moved.join(", ")} loaded from ${path.basename(file)} is loaded from ${path.basename(own)} now.`);
    }
    // Where the plugin's file runs in Node, on a server of the website's own, it can tell which requests those are.
    const notSeen = (path.basename(file).startsWith("proxy") || saysInNode(content)) && project.hasOwnServer ? [] : notSeenBy(content);
    if (notSeen.length > 0) {
        left.push(
            `Look at ${own} once: its matcher leaves out what Next.js loads ahead of time (${notSeen.join(", ")}). Next.js tells no proxy which requests those are, so yours is asked for them as well now. That only matters if it counts visits, or changes something each time.`,
        );
    }
}

/** Has the website's code load from one file what it loaded from another. Gives the files that did. */
function loadElsewhere(dir: string, changes: Changes, from: string, to: string): string[] {
    return codeFiles(dir).filter((file) => {
        const content = changes.read(file) ?? "";
        const anew = loadingFrom(content, inCode(file), inCode(from), inCode(to));
        if (anew !== content) {
            changes.put(file, anew);
        }
        return anew !== content;
    });
}

/** What the installed Next.js calls the limit on what is sent to a website with a proxy file, or nothing where it has none. */
function limitName(dir: string): string {
    const known = read(findUp(dir, "node_modules", "next", "dist", "server", "config-schema.js") ?? "") ?? "";
    return ["proxyClientMaxBodySize", "middlewareClientMaxBodySize"].find((name) => known.includes(name)) ?? "";
}

/** Sees to it that files people send to the website are not cut off by its proxy file, as far as its own code speaks of them. */
function keepFilesWhole(work: Work, isOurs: boolean) {
    const { dir, changes, tell, left } = work;
    const name = limitName(dir);
    const { takes, named } = name === "" ? { takes: false, named: 0 } : uploadsIn(dir);
    if (!takes) {
        return;
    }
    const megabytes = limitFor(named);
    const file = NEXT_CONFIGS.find((candidate) => changes.read(candidate) !== null);
    const wired = file === undefined ? asTheirs(work, ownConfig(name, megabytes)) : wireConfig(changes.read(file) ?? "", name, megabytes);
    const at = file ?? "next.config.mjs";
    if (wired === "already") {
        return;
    }
    if (wired === null || !isOurs) {
        left.push(
            `People can send your website what is large. With a proxy file Next.js cuts off all beyond 10 MB, where its settings say nothing else. In ${at}, allow what you need:\n       experimental: { ${name}: "${megabytes}mb" }\n     Next.js holds all of it in memory on its way, so allow no more than that.`,
        );
        return;
    }
    changes.put(at, wired);
    tell(`${file === undefined ? "Added" : "Changed"} ${at}: what people send to your website arrives whole up to ${megabytes} MB. With a proxy file Next.js cuts off what is larger, and holds all of it in memory on its way.`);
    if (named > LARGEST_FILE) {
        left.push(`Your code speaks of files of up to ${named} MB, and from now on Next.js cuts off what is larger than ${LARGEST_FILE} MB: all of a file is held in memory on its way. If larger ones come through your website itself, raise ${name} in ${at}.`);
    }
}

/** Has every page of a Next.js website carry the ways into the maze: from a small file of the plugin's, which the layout around them all shows. */
function showWaysIn(work: Work) {
    const { dir, changes, tell, left } = work;
    const { app, files } = layoutsOf(dir);
    for (const file of files) {
        const content = changes.read(file) ?? "";
        const renewed = renewedLayout(content);
        if (renewed !== content) {
            changes.put(file, renewed);
            tell(`Brought ${file} up to date: your pages are cached as they were before the plugin.`);
        }
    }
    const isKept = keepsParts(dir);
    const there = codeFiles(dir).find((file) => isTunnelsFile(inCode(file)) && wasOneLineIn(changes.read(file) ?? "") !== null);
    if (there !== undefined) {
        // It is written another way once the website keeps parts of its pages. The layout is left alone: whoever took the line out of it meant to.
        const content = changes.read(there) ?? "";
        const anew = tunnelsFile(isKept, wasOneLineIn(content) === true);
        if (!sameCode(content, anew)) {
            changes.put(there, asTheirs(work, anew));
            tell(`Brought ${there} up to date.`);
        }
        return;
    }
    if (files.length === 0 || hasTunnels(dir)) {
        return;
    }
    const inBrowser = files.filter((file) => /^\s*["']use client["']/m.test(codeOf(changes.read(file) ?? "")));
    const others = files.filter((file) => !inBrowser.includes(file));
    if (inBrowser.length > 0) {
        tell(`${inBrowser.join(", ")} ${inBrowser.length === 1 ? "runs" : "run"} in the browser ("use client"), so the pages in there carry no way into the maze. Your robots.txt does.`);
    }
    if (others.length === 0) {
        return;
    }
    const own = path.join(app, `${TUNNELS_FILE}${path.extname(others[0])}`);
    if (changes.read(own) !== null || (/\.tsx?$/.test(own) && isTooOldForParts(dir))) {
        others.forEach((file) => left.push(layoutByHand(file, null)));
        return;
    }
    const from = (file: string) => besides(own).replace(".", path.posix.relative(path.posix.dirname(inCode(file)), inCode(app)) || ".");
    const wired = others.map((file) => ({ file, layout: wireLayout(changes.read(file) ?? "", from(file)) }));
    const done = wired.filter((one) => one.layout !== null);
    changes.put(own, asTheirs(work, tunnelsFile(isKept, done.some((one) => one.layout?.wasOneLine))));
    done.forEach((one) => changes.put(one.file, one.layout?.text ?? ""));
    tell(`Added ${own}${done.length > 0 ? `, and put it into ${done.map((one) => one.file).join(", ")}` : ""}.`);
    wired.filter((one) => one.layout === null).forEach(({ file }) => left.push(layoutByHand(file, from(file))));
}

/** What goes into a layout by hand, when the installer will not edit it: what the plugin's own file gives, or without one the hidden line itself. */
function layoutByHand(file: string, from: string | null): string {
    const why = `So that something reading your pages comes across a way into the maze, add to ${file}:\n       `;
    return from !== null
        ? `${why}import { Tunnels } from "${from}";\n     and, just before </body>:\n       <Tunnels />`
        : `${why}import { tunnels } from "${PACKAGE}/next";\n     and, just before </body>, in a layout written as an async function:\n       <div hidden dangerouslySetInnerHTML={{ __html: await tunnels() }} />`;
}

/** Says what is left to do, and where the private page is. It ends with whether the website is connected. */
async function sayWhatIsLeft(work: Work, about: { endpoint: string; key: string; ownerUrl: string; spec: string; isNew: boolean; setting: string; isWhole: boolean; sayPage: () => void }): Promise<number> {
    const { options, around, dir, project, changes, left } = work;
    const { endpoint, key, ownerUrl, spec, isNew, setting, isWhole, sayPage } = about;
    // The same for everybody, after anything the installer could not do itself: the key where the website runs, and putting
    // the website live. Where it is only brought up to date the key is there already.
    if (setting !== "" && isWorker(project, dir)) {
        left.push(`Give your Worker its key. Run this in its folder:\n       npx wrangler secret put ${KEY_NAME}\n     and paste this when it asks:\n       ${key}${endpoint !== DEFAULT_ENDPOINT ? `\n     And set ${ENDPOINT_NAME} to ${endpoint}, as a variable of the Worker.` : ""}`);
    } else if (setting !== "") {
        left.push(
            project.readsEnvFile
                ? `Add this setting where your website is hosted. On Vercel, Netlify, Render, Railway and most others it goes under Environment Variables, and on a server of your own into its ${project.envFile}:\n       ${setting}` + (project.kind === "next" ? `\n     On Vercel that is here: ${VERCEL_SETTINGS}` : "")
                : `Your website does not read ${project.envFile} by itself. Where it runs, set:\n       ${setting}`,
        );
    }
    left.push(deployStep(work, isNew, setting === ""));

    if (options.dryRun) {
        return sayDry(around, changes, left);
    }
    sayPage();
    try {
        if (key === "") {
            // It is on another computer, and so is the page.
            around.out("");
        }
        // Once all of it is in the website's code the private page says what comes next, and not how to put it in.
        const result = key === "" ? null : await ask(around, endpoint, key, isWhole);
        if (result?.site !== undefined && work.number !== "" && !kept(around).some((one) => one.key === markOf(key))) {
            // It came with the key, from the private page: asking how the website is works from this computer as well then.
            keep(around, { site: result.site, ownerUrl: "", key: markOf(key), siteKey: key, folder: dir });
        }
        if (result?.connected) {
            around.out("");
            sayConnected(around, result, howToGuard(dir, project));
        }
    } catch (error) {
        around.out(`\n${(error as Error).message}`);
    }
    if (ownerUrl !== "" && around.isWatched) {
        around.browse(ownerUrl);
    }
    around.out(`To take it all out again: ${runFrom(spec)} remove\n`);
    // Whoever looks at a terminal looks at its end. What is to be done now stands there, and nothing after it.
    sayLeft(around, left);
    return 0;
}

/** Says what would have been changed, and what would be left. */
function sayDry(around: Surroundings, changes: Changes, left: string[]): number {
    around.out(changes.shown().length > 0 ? `This is all that would change in this folder:\n\n${changes.shown().map((line) => `  ${line}`).join("\n")}\n` : "Nothing would change in this folder.");
    around.out(`And this would be left for you:\n${left.map((step, index) => `  ${index + 1}. ${step}`).join("\n")}\n`);
    around.out("Nothing was changed, nothing was installed, and nothing was sent anywhere. Run it again without --dry-run to do it.");
    return 0;
}

function sayLeft(around: Surroundings, left: string[]) {
    around.out(left.length === 1 ? "ONE STEP LEFT:" : `${left.length} STEPS LEFT:`);
    left.forEach((step, index) => around.out(`  ${index + 1}. ${step}`));
}

/** Takes out of a website's folder what init put into it. What somebody wrote by hand is named, and left to them. */
function remove(options: Options, around: Surroundings, dir: string, project: Project): number {
    const changes = changesIn(dir, options.dryRun);
    const left: string[] = [];
    const { key, number } = findKey(dir, project, around);
    const says = (file: string) => changes.read(file) ?? "";
    const isOwn = (file: string) => isPlugins(file, says(file));

    // What stands in front of the website's own proxy goes first, and that gets its name back.
    for (const file of codeFiles(dir).filter((one) => isFrontFile(one, says(one)) && changes.read(siteFile(one)) !== null)) {
        changes.drop(file);
        changes.move(siteFile(file), file);
        loadElsewhere(dir, changes, siteFile(file), file);
    }
    const files = codeFiles(dir);
    const ours = files.filter(isOwn);
    // One of the plugin's own that somebody has changed is taken for theirs, and never taken apart.
    const changed = files.filter((one) => !ours.includes(one) && isTunnelsFile(inCode(one)));
    // The <body> of a layout may have been opened for the plugin.
    const wasOneLine = ours.some((file) => wasOneLineIn(says(file)) === true);
    for (const file of files.filter((one) => !ours.includes(one) && !changed.includes(one))) {
        changes.put(file, unwired(says(file), wasOneLine));
    }
    const manifest = says("package.json");
    if (manifest !== "") {
        changes.put("package.json", withoutNumber(pluginGone(manifest)));
    }
    left.push(...changed.map((file) => `${file} is the plugin's own file, and somebody has changed it. Delete it once there is nothing in it that you need.`));
    // A file of the plugin's goes only once nothing loads it any more.
    for (const file of ours) {
        const users = files.filter((one) => one !== file && loadingFrom(says(one), inCode(one), inCode(file), "a") !== says(one));
        if (users.length === 0) {
            changes.drop(file);
        } else {
            left.push(`Take out of ${users.join(", ")} what is loaded from ${file} there, and then delete ${file}. It is the plugin's.`);
        }
    }

    let had = false;
    for (const file of [...new Set([project.envFile, ".env.local", ".env"])]) {
        const content = changes.read(file);
        const rest = without(content ?? "", (line) => /^CANTIC_[A-Z_]+=/.test(line));
        if (content !== null && rest !== content) {
            had = true;
            if (rest.trim() === "") {
                changes.drop(file);
            } else {
                changes.put(file, rest, 0o600);
            }
        }
    }

    const gitignore = changes.read(".gitignore") ?? "";
    const others = [project.envFile, ".env.local", ".env"].reduce(withoutKeptOut, gitignore);
    // As long as there are settings in that file, they stay out of the repository.
    if (others !== gitignore && changes.read(project.envFile) === null) {
        if (others.trim() === "") {
            changes.drop(".gitignore");
        } else {
            changes.put(".gitignore", others);
        }
    }

    const byHand = [
        ...files.filter((file) => codeOf(says(file)).includes(PACKAGE)),
        ...(scriptsOf(says("package.json")).some(({ script }) => script.includes(PACKAGE)) ? ["package.json"] : []),
        ...hostsNaming(dir, `${PACKAGE}/start`),
    ];
    const inFront = byHand.filter((file) => /\binFrontOf\b/.test(says(file)) && changes.read(siteFile(file)) !== null);
    left.push(...inFront.map((file) => `${file} stands in front of your own ${path.basename(siteFile(file))}, and somebody has changed it. Delete it, and give that one its name back.`));
    const lines = byHand.filter((file) => ![inFront, ours, changed].some((known) => known.includes(file)));
    if (lines.length > 0) {
        left.push(`${lines.join(", ")} still ${lines.length === 1 ? "names" : "name"} ${PACKAGE}, in lines of your own. Take those out.`);
    }
    if (project.installed) {
        const command = `${project.manager} ${project.manager === "npm" ? "uninstall" : "remove"} ${PACKAGE}`;
        const [program, ...args] = command.split(" ");
        if (options.install && byHand.length === 0 && (options.dryRun || managed(project, () => around.run(program, args, project.packageDir, true)) === true)) {
            changes.note(packageChange(project, dir, command));
        } else {
            left.push(`Take the package out: ${command}`);
        }
    }
    if (changes.shown().length === 0 && !project.installed && byHand.length === 0) {
        around.out("There is nothing of the plugin in this folder.");
        return 0;
    }
    if (had) {
        left.push(`Take ${KEY_NAME} out where your website is hosted, if you put it there.`);
    }
    left.push("Deploy your website, the way you always do.");
    around.out(`${options.dryRun ? "This is all that would change in this folder:" : "Taken out of this folder:"}\n\n${changes.shown().map((line) => `  ${line}`).join("\n")}\n`);
    sayLeft(around, left);
    const page = kept(around).find((one) => key !== "" && one.key === markOf(key));
    if (page?.folder !== undefined && !options.dryRun) {
        // From now on nothing here belongs to that website.
        keep(around, { ...page, folder: undefined });
    }
    around.out(
        (number === ALONE ? "" : `\nWhat the service keeps of this website you delete on your private page, under Settings.`) +
            (page === undefined ? "" : ` The link to it stays on this computer, in ${keptFile(around)}:\n  ${RUN} open ${page.site.replace(/^https?:\/\//, "")}`) +
            (options.dryRun ? "\nNothing was changed. Run it again without --dry-run to do it." : ""),
    );
    return 0;
}

/** What puts a package in, word by word. */
const installWords = (manager: Project["manager"], spec: string): string[] =>
    // Yarn wants to be told the name of what lies at an address.
    manager === "npm" ? ["npm", "install", spec] : [manager, "add", `${manager === "yarn" && spec.startsWith("http") ? `${PACKAGE}@` : ""}${spec}`];

/** A command as a shell is given it, on any computer: a folder with a space in its name in quotes. */
export const asOneLine = (words: string[]): string => words.map((word) => (/^[\w@.,/:\\=~+-]+$/.test(word) ? word : `"${word.replace(/"/g, "")}"`)).join(" ");
const installCommand = (manager: Project["manager"], spec: string): string => asOneLine(installWords(manager, spec));

function manualStep(project: Project, content: string, number: string): string {
    if (project.kind === "next") {
        const name = path.basename(project.file).startsWith("proxy") ? "proxy" : "middleware";
        const theirs = namedByTheirs(content, project.endsLive);
        const [first, narrow] = number === "" ? ["mazeFirst(yourFunction)", ""] : [`mazeFirst(yourFunction, undefined, { site: "${number}" })`, `, { site: "${number}" }`];
        return (
            `${project.reason}, so it was left alone. Put the plugin in front of what is there:\n` +
            `       import { mazeFirst } from "${PACKAGE}/next";\n` +
            `       export const ${name} = ${first};\n` +
            `     in place of exporting your function itself (or: export default ${first}).\n` +
            `     Then let every address reach this file. The plugin has to see the addresses your website does not have:\n` +
            `       export const config = { matcher: ${matcherWith(theirs, false, "// Yours, as they are now.").replace(/\n(?=.)/g, "\n       ")} };\n` +
            (project.endsLive && theirs === undefined ? `     ${LIVE_ENDS}\n` : "") +
            `     If your own matcher was narrower, keep your function to its addresses with a second argument:\n` +
            `       mazeFirst(yourFunction, (pathname) => pathname.startsWith("/dashboard")${narrow})`
        );
    }
    if (project.byHand === undefined) {
        return `Because ${project.reason}, nothing was edited. In the file where you call express(), add right after it:\n       app.use(mazeNode());\n     and at the top:\n       ${project.module ? `import { mazeNode } from "${PACKAGE}/node";` : `const { mazeNode } = require("${PACKAGE}/node");`}`;
    }
    return `Because ${project.reason}, nothing was edited. ${project.byHand}`;
}

/** Whether a file is the one that was started, and not one that another file loads. Any folder may have a space in its name, and on Windows a letter in front. */
export function isStarted(started: string | undefined, url: string): boolean {
    try {
        const [one, other] = [started ?? "", fileURLToPath(url)].map((file) => fs.realpathSync.native(file));
        return one === other;
    } catch {
        return false;
    }
}

/** Whether this is to stand in front of a website (keep.ts), and not to look at a folder with one. "alone" is a word for the installer, and "cs_alone" stands in the place of a number. */
export const isKeeping = ([first = ""]: string[]): boolean => first === "front" || isNumber(first) || first === ALONE || first.startsWith(`${ALONE}:`);

/* v8 ignore start -- the part that only runs from a real terminal */
if (isStarted(process.argv[1], import.meta.url) && isKeeping(process.argv.slice(2))) {
    void (await import("./keep.js")).standAs(process.argv.slice(2));
} else if (isStarted(process.argv[1], import.meta.url)) {
    const isWindows = process.platform === "win32";
    void main(process.argv.slice(2), {
        cwd: process.cwd(),
        out: (line) => console.log(line),
        fetch,
        run: (command, args, cwd, isLast) => {
            const how: SpawnSyncOptionsWithStringEncoding = { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };
            // npm and its like are scripts on Windows, which only its shell can start. That is something that is always there.
            const result = isWindows ? spawnSync(asOneLine([command, ...args]), { ...how, shell: true }) : spawnSync(command, args, how);
            if (isWindows ? result.status !== 0 && spawnSync("where", [command]).status !== 0 : (result.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") {
                return "missing";
            }
            if (result.status !== 0 && isLast) {
                console.log(`${result.stdout ?? ""}${result.stderr ?? ""}`.trimEnd());
            }
            return result.status === 0;
        },
        git: (args, cwd) => {
            const { error, status } = spawnSync("git", args, { cwd, stdio: "ignore" });
            return error === undefined ? status : null;
        },
        tool: (args, text, cwd) => {
            const { error, status, stdout } = spawnSync(process.execPath, args, { cwd, input: text, encoding: "utf8", timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
            return error === undefined && status === 0 ? stdout : null;
        },
        home: process.env.MAZE_IN_IMAGE === "1" ? "" : path.join(os.homedir(), ".config", "cantic-maze"),
        browse: (address) => {
            const [command, args] = process.platform === "darwin" ? ["open", [address]] : isWindows ? ["rundll32", ["url.dll,FileProtocolHandler", address]] : ["xdg-open", [address]];
            // Where there is no browser the link has been printed, and that is enough.
            spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => undefined).unref();
        },
        node: process.versions.node,
        isWatched: process.stdin.isTTY === true && process.stdout.isTTY === true && !process.env.CI,
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        stay: async (onEnter) => {
            const isListening = process.stdin.isTTY === true;
            if (isListening) {
                process.stdin.setEncoding("utf8").on("data", onEnter);
            }
            // npx passes a Ctrl+C on that the terminal has said already. The second one must not break off what the first one ends.
            await new Promise<void>((resolve) => (["SIGINT", "SIGTERM", "SIGHUP"] as const).forEach((signal) => process.on(signal, () => resolve())));
            if (isListening) {
                process.stdin.pause();
            }
        },
        ask: async (question, withinMs) => {
            if (!process.stdin.isTTY) {
                return null;
            }
            const prompt = createInterface({ input: process.stdin, output: process.stdout });
            // It is closed by Ctrl+C as well. The question would then never be over.
            const closed = new Promise<null>((resolve) => prompt.once("close", () => resolve(null)));
            const timer = withinMs === undefined ? undefined : setTimeout(() => prompt.close(), withinMs);
            // Whoever has begun to type is there, and is not hurried.
            process.stdin.once("keypress", () => clearTimeout(timer));
            try {
                const typed = await Promise.race([prompt.question(question).catch(() => null), closed]);
                if (typed === null) {
                    process.stdout.write("\n");
                }
                return typed;
            } finally {
                clearTimeout(timer);
                prompt.close();
            }
        },
    }).then((code) => {
        process.exitCode = code;
    });
}
/* v8 ignore stop */
