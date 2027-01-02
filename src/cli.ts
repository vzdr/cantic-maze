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
import { randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

import { type Changes, changesIn, difference } from "./changes.js";
import { codeOf, inStyle, sameCode } from "./code.js";
import { byComposer, COMPOSERS_NAME, putsBack, putsItBack, withAgain, writesFirstPage } from "./composer.js";
import { DEFAULT_ENDPOINT, VERSION } from "./core.js";
import { IMAGE, isIn, takenOut } from "./dockerfile.js";
import { asWritten, exists, findUp, type Git, inBytes, inRepository, packageOf, read, websitesIn } from "./folders.js";
import { alsoAt, isInAnotherLanguage, isRunElsewhere, type Other, otherIn, stepsFor } from "./other.js";
import { asItWas, withNumber, withoutNumber } from "./manifest.js";
import { codeFiles, detect, fileOfTool, hasTunnels, holdsWorker, hostsNaming, inCode, installedVersion, isTooOldForParts, keepsParts, layoutsOf, HoldsWebsites, NEXT_CONFIGS, NoWayIn, type Project, RUN, RunsOnPhp, styleHere, toolsIn, uploadsIn, websitesBelow } from "./project.js";
import {
    copiesAt,
    everyPlace,
    filesNaming,
    hearsOfMissing,
    installsWithoutLine,
    isSealed,
    keptLoadedBy,
    leftOutOf,
    LINE_BY_HAND,
    linesForMissing,
    linkedTo,
    MADE,
    namedIn,
    notFoundFile,
    pageForMissing,
    type Php,
    phpIn,
    PLACE_BY_HAND,
    pluginFrom,
    pluginsIn,
    putFolder,
    saidOfMissing,
    saysNotFound,
    setUpAbove,
    SHUT,
    siteKeyFile,
    theLineIn,
    withLine,
    withoutOurs,
    withoutTheirs,
} from "./php.js";
import { FIRST, NEEDS_THE_PACKAGE, pluginAnew, pluginFirst, pluginGone, scriptsOf } from "./scripts.js";
import { forget, inShort, isBehindWorker, isKeptDamaged, isNotedFor, keep, type Kept, kept, keptFile, manyHere, markOf, numberOf, renew, serviceFor, serviceOf, serviceWith, whyShut } from "./kept.js";
import { ALONE, aloneWith, isKey, isNumber, isOff, keysInLines, keysOfMany, MOST_AT_ONE_WORKER, nameIn, withWord, wordIn } from "./keys.js";
import { type Machine, textOn } from "./machine.js";
import { answers } from "./look.js";
import { placeSaid } from "./place.js";
import { agrees, cannotBePut, gather, inTens, linesNaming, listNamed, MOST_AT_ONCE, named as inWords, notOn, noun, onIt, type Onto, openList, openNamed, type Place, placeForNew, putOn, throwIfNotMeant, throwIfThere, upToDate, WAITS_MS, withNumberOn } from "./lists.js";
import { addressBy, call, enroll, listPage, Refused, withKey } from "./service.js";
import { COMMAND, fileFor, findOn, type Found, isInFront, isInItself, isWordPressAt, leaveNothing, lookFirst, movedSince, portFor, PROGRAM, putInFront, settingsOn, type Standing, standAside, standingOn, takeOut, unitFor, whyGone, whyNotHere } from "./server.js";
import { unquoted } from "./small.js";
import { isNot, type Moved, type Not } from "./webserver.js";
import {
    AROUND_THE_APP,
    besides,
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
    /** What the plugin for PHP is signed with, where that is not our own key: in a test. */
    signedWith?: string;
    /** The Linux server that this runs on. Left out on any other computer. */
    machine?: Machine;
    /** The key that came beside the words of the line for that server (MAZE_KEY), where not everybody on it can read it. */
    keyBeside?: string;
    /** Where somebody ends up who asks for an address, for all that were asked for so far (endsUp). */
    known?: Map<string, Promise<URL | null>>;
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
    /** Whether it is about the server that this runs on, and not about a folder (server.ts). */
    isServer: boolean;
    /** The private link of the list that the website is to be on, as it was typed. */
    list: string;
    /** That list, once it was looked at (lists.ts). */
    onto?: Onto;
}

interface Enrollment {
    site: string;
    siteKey: string;
    ownerUrl: string;
    endpoint: string;
    package: string;
    /** The page of the list that it was signed up onto, and whether it only watches for now, because new ones begin like that there. */
    groupUrl?: string;
    onlyWatches?: boolean;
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
    /** The address that the website sends its visitors on to, where that is another one of its own than it was signed up with. */
    sentTo?: string;
    entrances: number;
    building: boolean;
    mode: string;
    /** Something that works less well than it could, on a website that is connected. */
    note?: string;
    /** The addresses that never reach the plugin, though it is there. */
    unguarded?: string[];
}

/** What may be a website's address: a name with a dot in it, or this very machine. A word alone was meant for something else. */
const AN_ADDRESS = /^(?:https?:\/\/)?(?:localhost|\[[0-9a-f:.]+\]|[^\s/:?#.]+(?:\.[^\s/:?#.]+)+\.?)(?::\d{1,5})?(?:[/?#]\S*)?$/i;

export function parse(argv: string[]): Options {
    const options: Options = { command: "init", site: "", others: [], key: "", endpoint: "", dir: "", package: "", install: true, wait: false, dryRun: false, inFront: false, dockerfile: "", isAlone: false, isServer: false, list: "" };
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
        /** Whoever gives a key or a list wants that website, or that list. Where there is nothing in it, a variable was not set as a rule, and the website would be signed up anew, or be on no list. */
        const some = () => {
            const next = value();
            if (next.trim() === "") {
                throw new Error(`${arg} needs a value, and this one is empty`);
            }
            return next;
        };
        if (arg === "--key") {
            options.key = some();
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
        } else if (arg === "--list") {
            options.list = some();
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
    if (rest[0] === "server") {
        options.isServer = true;
        rest.shift();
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
    if (options.list !== "" && (options.isAlone || options.isServer || !["init", "update", "open"].includes(options.command))) {
        throw new Error(
            options.isAlone
                ? "With alone nobody is signed up, so it takes no list."
                : options.isServer
                  ? `On a server others could read the list's private link while this runs. Add the website on the list's page, and take the line for your server from there.`
                  : `--list goes with setting a website up, with update, or with open.`,
        );
    }
    options.site = rest[0] ?? "";
    if (options.list !== "" && options.command === "open" && options.site !== "") {
        throw new Error("With --list the page for all your websites is opened, so it takes no address.");
    }
    const most = options.command === "demo" || (options.isAlone && !options.isServer) ? 0 : options.command === "init" && options.key === "" ? MOST_AT_ONCE : 1;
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
      take it out of this folder again; with an address, only that website out of the line
      for a Cloudflare Worker that stands in front of several
  ${RUN} demo
      see it at work on this computer first: nothing is set up, and nothing is sent anywhere

Options
  --dry-run            show every change it would make, and make none
  --dir <folder>       your website's code folder (default: this folder)
  --key <site key>     use a website that is already signed up; with check, also the one
                       line with the keys of several
  --list <link>        put it on your list: the one private link that opens all your websites;
                       with open, open that page and remember the link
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
    /** The website, where nothing in the folder says which one that is, and this computer only remembers what was set up there. */
    remembered?: Kept;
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
    return { key: here?.siteKey ?? "", endpoint: "", number, ...(number === "" && here !== undefined ? { remembered: here } : {}) };
}

/** So many pages are opened at once at the most: nobody wants thirty windows. */
const MOST_OPENED = 5;
/** Opens the private pages of all of them. From then on that browser shows them in one list. */
function openAll(around: Surroundings, many: Kept[]): number {
    if (many.length > MOST_OPENED) {
        around.out(`These are the private pages of ${many.length} websites. Keep the links to yourself:\n${listed(many)}\nTo open one of them: ${RUN} open ${inShort(many[0].site)}`);
        return 0;
    }
    around.out(`Opening the private pages of ${many.length} websites. Keep these links to yourself:\n${listed(many)}\nFrom now on "All websites" on each of these pages shows all of them.`);
    many.forEach(({ ownerUrl }) => around.browse(ownerUrl));
    return 0;
}
/** Websites and their private pages, one under the other. Of one that came with its key from its own page this computer has no link. */
function listed(many: { site: string; ownerUrl: string }[]): string {
    const width = Math.max(...many.map(({ site }) => inShort(site).length));
    return many.map(({ site, ownerUrl }) => `  ${inShort(site).padEnd(width)}  ${ownerUrl || "on the private page that its key came from"}`).join("\n");
}

async function openPage(options: Options, around: Surroundings, key: string): Promise<number> {
    const all = kept(around).filter(({ ownerUrl }) => ownerUrl !== "");
    const asked = inShort(options.site).toLowerCase();
    const byName = (those: Kept[], as = (name: string) => name) => those.filter(({ site }) => as(inShort(site)) === as(asked));
    let found = asked !== "" ? byName(all) : key !== "" ? all.filter((one) => one.key === markOf(key)) : all;
    if (found.length === 0 && asked !== "") {
        // Its address may have changed at the service since it was kept here, and somebody may still go by the old one.
        const now = await upToDate(around, all);
        found = [byName(now), byName(now, withoutWWW)].find((those) => those.length > 0) ?? [];
    }
    if (found.length === 0) {
        if (isKeptDamaged(around)) {
            around.out(`What this computer has kept of your websites is damaged, and cannot be read: ${keptFile(around)}`);
        }
        around.out(
            `The private page of ${asked === "" ? "this website" : asked} was not made on this computer.\nOpen ${DEFAULT_ENDPOINT} and press "Open my page with a passkey", or look for the link you sent yourself.\nIf both are gone, take ${KEY_NAME} out of the website's settings file and set it up again: it gets a new page.`,
        );
        return 1;
    }
    if (found.length > 1 && (await openList(around, found))) {
        return 0;
    }
    if (found.length > 1) {
        around.out("Which one?");
        found.forEach(({ site }) => around.out(`  ${RUN} open ${inShort(site)}`));
        return 0;
    }
    around.out(`Opening the private page of ${inShort(found[0].site)}. Keep this link to yourself:\n  ${found[0].ownerUrl}`);
    around.browse(found[0].ownerUrl);
    return 0;
}

function ask(around: Surroundings, endpoint: string, key: string, isInstalled = false): Promise<Check> {
    return call<Check>(around.fetch, `${endpoint}/v1/check`, withKey(key, isInstalled ? { "X-Maze-Installed": "1" } : {}));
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

/** What there is to say of a website that is not connected. */
const notYet = ({ finding = "", sentTo = "" }: Check): string => `Not connected yet. ${finding}${sentTo === "" ? "" : " On your private page that takes one press, and nothing has to be installed again."}`.trim();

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
            around.out(notYet(result));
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
    const its = wanted === null ? undefined : nameIn(keys, wanted);
    const each = [...keys].filter(([name]) => wanted === null || name === its);
    if (wanted !== null && each.length === 0) {
        around.out(`${wanted} is not in this line. It has keys for ${[...keys.keys()].join(", ")}.`);
        return false;
    }
    let isAllFine = true;
    for (const [name, key] of each) {
        if (isKey(key)) {
            isAllFine = (await checkAll(options, around, [{ name, endpoint, key }], how)) && isAllFine;
        } else if (isOff(key) || aloneWith(key) !== null) {
            around.out(`\n${name}\n${isOff(key) ? "It is switched off there." : GUARDS_BY_ITSELF + IN_ITS_LOG}`);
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
    if (options.isServer) {
        const isForKey = ["init", "update"].includes(options.command) && !options.isAlone;
        return onServer({ ...options, key: options.key || (isForKey ? (around.keyBeside ?? "") : "") }, around, end);
    }
    const why = await whyNotThisKey(options, around);
    if (why !== "") {
        around.out(`Stopped: ${why}.`);
        return 1;
    }
    // Without them a website that is set up already would be signed up once more, with another key. Whoever takes the plugin out needs none.
    const shut = options.command === "remove" || options.isAlone || options.key !== "" ? "" : whyShut(around);
    if (shut !== "") {
        around.out(`Stopped: ${shut}`);
        return 1;
    }
    if (options.list !== "") {
        try {
            options = { ...options, onto: await listNamed(options, around) };
        } catch (error) {
            around.out(`Stopped: ${(error as Error).message} Nothing was changed.`);
            return 1;
        }
    }
    if (options.command === "open" && options.onto !== undefined) {
        openNamed(around, options.onto);
        return 0;
    }
    const dir = itsFolder(path.resolve(around.cwd, options.dir || "."), options, around);
    if (options.command === "open") {
        // From anywhere: the folder only says which website is meant.
        let key = options.key;
        const many = options.site === "" && key === "" ? manyHere(around, dir) : [];
        if (many.length > 1) {
            return (await openList(around, many)) ? 0 : openAll(around, many);
        }
        key ||= many[0]?.siteKey ?? "";
        try {
            key ||= findKey(dir, detect(dir), around).key;
        } catch {
            // The website in it is in another language, or nothing of it is there.
            key ||= mineIn(around, dir, "")?.siteKey ?? "";
        }
        return openPage(options, around, key);
    }
    try {
        if (options.command === "check" && options.key !== "") {
            return (await checkByKeys(options, around, howToGuard(dir, null))) ? 0 : 2;
        }
        const found = whatIsIn(dir, options);
        if (options.others.length > 0 && (isOther(found) || isPhp(found) || !isWorker(found, dir))) {
            throw new Error("Several addresses at once are for one Cloudflare Worker that stands in front of all those websites, and there is none in this folder. Set up one website at a time.");
        }
        if (isOther(found)) {
            const number = () => naming(dir, found).map((name) => wordIn(read(path.join(dir, name)) ?? "")).find((one) => one !== "") ?? "";
            return await (options.command === "check" ? checkByNumber(options, around, dir, number()) : options.command === "remove" ? removeOther(options, around, dir, found) : initOther(options, around, dir, found, end));
        }
        if (isPhp(found) && options.command !== "check" && composersFolder(dir, found) !== undefined) {
            return await withComposer(options, around, dir, found, end);
        }
        if (isPhp(found)) {
            return await (options.command === "check" ? checkPhp(options, around, dir, found) : options.command === "remove" ? removePhp(options, around, dir, found) : initPhp(options, around, dir, found, end));
        }
        let project = found;
        if (options.command !== "check" && hasOldName(dir, project)) {
            const isGiven = await giveNewName(options, around, dir, project);
            if (!isGiven || options.dryRun) {
                return isGiven ? 0 : 1;
            }
            project = detect(dir, options.command !== "remove");
        }
        // Whoever takes the plugin out of a folder names nothing, and asks nobody.
        const isForIts = isWorker(project, dir) && !options.isAlone && !(options.command === "remove" && options.site === "");
        const noted: Noted = isForIts ? await notedFor(options, around, dir, project) : { its: [], earlier: [] };
        const { its, handed } = noted;
        if (options.command === "check" && (its.length > 1 || (its.length === 1 && options.site !== ""))) {
            const one = options.site === "" ? undefined : await meantBy(options.site, its, options, around);
            if (options.site !== "" && one === undefined) {
                around.out(isNoneOf(options.site, its));
                return 2;
            }
            const all = (one === undefined ? its : [one]).map((each) => ({ name: inShort(each.site), endpoint: options.endpoint || serviceOf(each), key: each.siteKey ?? "" }));
            return (await checkAll(options, around, all, howToGuard(dir, project))) ? 0 : 2;
        }
        if (options.command === "check") {
            const saved = findKey(dir, project, around);
            const { key } = saved;
            if (saved.number === ALONE && key === "") {
                around.out(GUARDS_BY_ITSELF + IN_ITS_LOG);
                return 0;
            }
            if (saved.number === ALONE) {
                around.out(`It stands in this website's code that it guards by itself, and a key is set in ${project.envFile} all the same. What is set comes first.`);
            }
            if (key === "" && saved.number !== "") {
                throw new Error("This website is set up, but not on this computer. Whether it is connected stands on its private page, which whoever set it up has the link to.");
            }
            if (key === "") {
                throw new Error(`${noKeyIn(around, dir, project)} (${RUN} ${EXAMPLE}), or pass --key.`);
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
            return (its.length === 0 ? null : await removeOne(options, around, dir, project, its)) ?? remove(options, around, dir, project);
        }
        if (options.key !== "" && handed === undefined && its.length > 0) {
            // The line goes by the names.
            throw new Error(`This Worker is there for ${inWords(its, 10)} already, so its line needs the name that goes with this key, and ${options.dryRun ? "with --dry-run nobody is asked for it" : "nobody could be asked for it"}. Name that website as well: ${RUN} ${EXAMPLE} --key <its key>. Nothing was changed.`);
        }
        if (handed !== undefined && options.site !== "" && (await meantBy(options.site, [handed], options, around)) === undefined) {
            // The plugin goes by the names, so the one that was typed would be left open, and nobody would hear of it.
            const [keys, typed] = [inShort(handed.site), inShort(options.site)];
            around.out(`This key is for ${keys}, and not for ${typed}. Going on with ${keys}. To have ${typed} behind this Worker as well, run this after it:\n  ${RUN} ${typed}`);
        }
        // Whoever has one Worker in front of several websites means all of them, also where they only name the new one.
        const isOneMore = its.length === 1 && handed === undefined && options.site !== "" && (await meantBy(options.site, its, options, around)) === undefined;
        if (isOneMore && options.command === "update") {
            around.out(`${isNoneOf(options.site, its)} To have it behind this Worker as well, run this:\n  ${RUN} ${inShort(options.site)}`);
        }
        if (options.others.length > 0 || its.length > 1 || (isOneMore && options.command === "init")) {
            // Whoever hands a key over means the website that it is for.
            return await initMany(handed === undefined ? options : { ...options, site: handed.site }, around, dir, project, end.helps, noted);
        }
        // One that guards by itself goes on doing so until somebody signs it up.
        const isToGoOn = options.site === "" && options.key === "" && findKey(dir, project, around).number === ALONE;
        if (isToGoOn && options.onto !== undefined) {
            throw new Error(onNoList(RUN));
        }
        return options.isAlone || isToGoOn ? await initAlone(options, around, dir, project, end) : await init(options, around, dir, project, end.helps, its[0]);
    } catch (error) {
        try {
            const code = error instanceof NoWayIn ? await byPage(options, around, dir, error, end.helps) : null;
            if (code !== null) {
                return code;
            }
        } catch (other) {
            around.out(`Stopped: ${(other as Error).message}`);
            return 1;
        }
        around.out(error instanceof RunsOnPhp ? error.how((options.endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, ""), options.key) : `Stopped: ${(error as Error).message}`);
        return 1;
    }
}

/** The folder of the website that is meant. One that only holds several packages is none itself: where there is a single website among them, in whatever language, it is that one. */
function itsFolder(dir: string, options: Options, around: Surroundings): string {
    if (options.key !== "" && options.command !== "init") {
        return dir; // The key says which website is meant.
    }
    const above = options.inFront ? null : setUpAbove(dir);
    if (above !== null) {
        around.out(`This website was set up in the folder above, ${path.basename(above)}/, so this goes on there.`);
        return above;
    }
    try {
        whatIsIn(dir, options);
    } catch (error) {
        const only = error instanceof HoldsWebsites ? error.only : null;
        const beside = only === null ? [] : [...new Set([dir, path.dirname(path.join(dir, only))])].flatMap((at) => fs.readdirSync(at, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => path.join(at, entry.name)));
        if (only !== null && !beside.some(isInAnotherLanguage)) {
            around.out(`Your website is in ${only}/.`);
            return path.join(dir, only);
        }
    }
    return dir;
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

/** Which website a key was given out for, by the address that it has now. It is empty where nobody can say. */
async function siteOf(around: Surroundings, endpoint: string, key: string): Promise<string> {
    const here = keptBy(around, key);
    // It may have been set up on another computer.
    return here === undefined ? ((await addressBy(around.fetch, endpoint, key).catch(() => "")) ?? "") : (await upToDate(around, [here]))[0].site;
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

const withoutWWW = (host: string): string => host.replace(/^www\./, "");

/**
 * The one of some websites that an address is meant for. Whoever types shop.com means www.shop.com where that is what it sends its visitors on to. And one that was signed up as shop.com may be at
 * www.shop.com by now, though nobody has told the service yet: then it sends its visitors there.
 */
async function meantBy<T extends Pick<Kept, "site">>(typed: string, those: T[], { dryRun }: Options, around: Surroundings): Promise<T | undefined> {
    const said = those.find(({ site }) => isSameSite(typed, site));
    if (said !== undefined || those.length === 0 || dryRun) {
        return said;
    }
    const quiet = { around, tell: () => undefined };
    const at = await whereItIs(typed.trim(), quiet);
    for (const one of those.filter(({ site }) => withoutWWW(hostOf(site)) === withoutWWW(hostOf(at)))) {
        if (isSameSite(at, one.site) || isSameSite(at, await whereItIs(one.site, quiet))) {
            return one;
        }
    }
    return undefined;
}

/** A Worker at Cloudflare runs in many places at once, and in each only for a while. */
const isWorker = ({ kind }: Project, dir: string): boolean => kind === "unknown" && holdsWorker(dir);

/** Where somebody ends up who asks for an address, or null where nothing answers. Each is asked for once: where nothing comes back, they wait for that no more than once either. */
function endsUp(around: Surroundings, address: string, patience: number): Promise<URL | null> {
    around.known ??= new Map();
    const known = around.known.get(address);
    if (known !== undefined) {
        return known;
    }
    const asked = (async () => {
        try {
            const answer = await around.fetch(new URL(address), { redirect: "follow", signal: AbortSignal.timeout(patience) });
            void answer.body?.cancel().catch(() => undefined);
            return new URL(answer.url);
        } catch {
            // It may not be up yet.
            return null;
        }
    })();
    around.known.set(address, asked);
    return asked;
}

/**
 * The address that a website is really at. Many a one sends its visitors on from shop.com to www.shop.com, or the other way round, or from "http" to "https", and it is by the one it
 * sends them to that it has to be signed up. Any other address is left as it was given: only its owner knows what is meant.
 */
async function whereItIs(typed: string, { around, tell }: Pick<Work, "around" | "tell">): Promise<string> {
    const isSaid = /^https?:\/\//i.test(typed);
    const asked = isSaid ? typed : `https://${typed}`;
    const usual = await endsUp(around, asked, 8_000);
    // Where nobody has said that it has HTTPS, it may have none yet, or only under its name with "www." in front.
    const bare = usual === null && !isSaid ? await endsUp(around, `http://${typed}`, 5_000) : null;
    const at = usual ?? bare;
    const { host, origin } = at === null ? { host: "", origin: "" } : new URL(asked);
    if (at === null || withoutWWW(at.host) !== withoutWWW(host) || at.origin === origin || (at.protocol !== "https:" && bare === null)) {
        return typed;
    }
    if (at.host !== host) {
        tell(`${host} sends its visitors on to ${at.host}, so that is your website's address.`);
    }
    return at.origin;
}

/** Signs a website up. Its private page is kept on this computer before anything else is done: the link is only told once, and whatever stops this from here on, it is not lost. */
async function signUp(work: Pick<Work, "around" | "dir" | "tell" | "helps"> & Pick<Kept, "isByHand" | "isOneOfMany"> & { place: Place | undefined; isForWorker?: boolean }, endpoint: string, typed: string): Promise<SignedUp> {
    const { around, dir } = work;
    const site = typed !== "" ? typed : await ownAddress((await around.ask("What is your website's address? ")) ?? "", around);
    if (site.trim() === "") {
        throw new Error(`Give your website's address: ${RUN} ${EXAMPLE}${work.place === undefined ? "" : " --list <link>"}`);
    }
    const itsAddress = await whereItIs(site.trim(), work);
    if (work.isForWorker === true) {
        await throwIfElsewhere(around, dir, [itsAddress]);
    }
    const place = work.place ?? (await placeForNew(around, dir, endpoint, [itsAddress]));
    const { onto } = place;
    throwIfThere(onto, [itsAddress], isSameSite);
    const enrolled = await enroll<Enrollment>(around.fetch, endpoint, itsAddress, onto?.list ?? null);
    const { siteKey: key, ownerUrl } = enrolled;
    const at = (enrolled.endpoint || endpoint).replace(/\/+$/, "");
    if (enrolled.help === true) {
        work.helps.push({ endpoint: at, ownerUrl });
    }
    const isOn = onto !== null && enrolled.groupUrl !== undefined;
    const list = isOn ? { list: listPage(onto.list) } : place.isUnwanted === true ? { list: "" } : {};
    const about = { ...(work.isByHand === true ? { isByHand: true } : {}), ...(work.isForWorker === true ? { isForWorker: true } : {}), ...(work.isOneOfMany === true ? { isOneOfMany: true } : {}), ...(at === DEFAULT_ENDPOINT ? {} : { endpoint: at }), ...list };
    return {
        enrolled,
        key,
        ownerUrl,
        endpoint: at,
        isKept: keep(around, { site: enrolled.site, ownerUrl, key: markOf(key), siteKey: key, folder: dir, ...about }),
        onList: isOn ? `\n${onIt(around, onto, enrolled.onlyWatches === true)}` : place.says === undefined ? "" : `\n${place.says}`,
    };
}

/** What becomes of a website that is signed up with a list that somebody has named. Without one its owner may have to be asked (signUp). */
const placeIn = ({ onto }: Options): Place | undefined => (onto === undefined ? undefined : { onto });
/** What is said where somebody names a list for a website that is signed up nowhere. */
const onNoList = (run: string): string => `This website guards by itself and is signed up nowhere, so it can be on no list. To sign it up, and onto yours, name it:\n  ${run} ${EXAMPLE} --list <link>\nNothing was changed.`;
/** What is said where nothing in a folder says which website it holds, and only this computer remembers what was set up there. By now it may be another one. */
const goesOnAs = ({ site }: Kept, its: "key" | "number", run: string): string => `This folder was set up for ${inShort(site)} on this computer. Going on with the ${its} it has. If it holds another website by now, name that one: ${run} ${EXAMPLE}`;

/** What is said of a website that is signed up once more. isRemembered is whether nothing in the folder says which one it holds, and only this computer does. */
const signsUpAnew = (one: Kept | undefined, isRemembered = false, run = RUN): string =>
    `${one === undefined ? "This website" : inShort(one.site)} was taken off the service in the meantime. It is signed up once more, and gets a new key and a new page.${isRemembered ? ` If this folder holds another website by now, name that one: ${run} ${EXAMPLE}` : ""}`;
/** The same where it is only brought up to date: nobody is signed up by that. */
const wasTakenOffSince = (one: Kept | undefined, run = RUN): string => `It was taken off the service in the meantime, so nobody hears of attackers there any more. To sign it up once more: ${run} ${one === undefined ? EXAMPLE : inShort(one.site)}`;

interface SignedUp {
    enrolled: Enrollment;
    key: string;
    ownerUrl: string;
    endpoint: string;
    /** Whether the link to its private page could be kept on this computer. */
    isKept: boolean;
    /** What there is to say of the list that it is on now, or that its owner's other websites are on, in a line of its own. */
    onList: string;
}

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
    let typed = await around.ask(question, WAITS_MS);
    if (typed !== null && typed.trim() !== "" && !/^\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*$/.test(typed)) {
        around.out("That does not look like an email address.");
        typed = await around.ask(question, WAITS_MS);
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
    if ((await agrees(around)) !== true) {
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
        around.out(`\nYour private page, with the live view${around.isWatched ? ", opens in your browser now" : ""}. Keep this link to yourself:\n  ${ownerUrl}${isKept ? `\n  To open it again from this computer: ${run} open` : "\n  It is only told once: save it now."}`);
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
function whatIsIn(dir: string, { inFront, command, dockerfile }: Options): Project | Other | Php {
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
    // A WordPress out of a ready-made container takes the plugin as any other does, and keeps it with everything else that was uploaded there.
    if (!isInNode && /(?:^|\/)wordpress(?:[:@-]|$)/i.test(other?.compose?.service.image ?? "")) {
        throw new RunsOnPhp(true);
    }
    try {
        return detect(dir, command !== "remove");
    } catch (error) {
        const php = error instanceof RunsOnPhp && !error.wordpress ? phpIn(dir) : null;
        if (php !== null) {
            return php;
        }
        // Beside several websites a file for all of their containers says less than which folders they are in.
        if (other === null || error instanceof RunsOnPhp || (!/^in /.test(other.kind) && websitesBelow(dir).length > 0)) {
            throw error;
        }
        throwIfSeen(other);
        return other;
    }
}
const isOther = (one: Project | Other | Php): one is Other => "handsOver" in one;
const isPhp = (one: Project | Php): one is Php => "places" in one;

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
    `If one line put it on your website's server, run this there:\n       ${COMMAND} update\n     If you start it yourself, put ${VERSION} in the place of the version that is there, and start it again:\n       ${IMAGE}:${VERSION}\n     or, without Docker:\n       sudo npm install -g ${PACKAGE}@${VERSION} && sudo systemctl restart cantic-maze`,
];
/** And how it is taken out again: whoever stops it first has a website that nobody can reach. */
const goneByHand = (): string[] => [
    `If one line put it on your website's server, run this there, and that is all:\n       ${COMMAND} remove`,
    "If you start it yourself, have your web server, or whatever else hands your website its visitors, go to your website itself again first, as before. Only then stop it:\n       docker rm -f cantic-maze\n     or, without Docker:\n       sudo systemctl disable --now cantic-maze",
];

/** Which website a folder is set up as from now on. */
interface Which extends Pick<Enrollment, "ownerUrl" | "endpoint"> {
    /** Its address, as far as that is known here. */
    site: string;
    /** What stands for it in its files: its number, or the word that it guards by itself. */
    its: string;
    /** Its key, where that is known here. */
    key: string;
    isKept: boolean;
    isAlone: boolean;
    /** The one that this computer remembers for this folder, and whether that is still the one that is meant. */
    mine: Kept | undefined;
    isSame: boolean;
}

/** What this computer remembers of the website in a folder: by the number in its files, or, where there is none yet, by the folder. */
const mineIn = (around: Surroundings, dir: string, number: string): Kept | undefined =>
    kept(around).find(({ siteKey, folder }) => siteKey !== undefined && (number !== "" ? numberOf(siteKey) === number : folder === dir));

/** What it remembers of a website by its address, whichever folder it was signed up from. */
const knownAs = (around: Surroundings, site: string): Kept | undefined => (site.trim() === "" ? undefined : kept(around).find((one) => one.siteKey !== undefined && isSameSite(site, one.site)));

/**
 * Finds out which website a folder is meant to be, and signs it up where it is none yet. number is what stands in its files until now, and site the website that they name with it.
 * setIn is a file of the owner's own that says which one it is: that one comes before what is written here.
 */
async function whichWebsite(options: Options, around: Surroundings, dir: string, { number, site = "", setIn = "", tell, run, helps, isByHand }: { number: string; site?: string; setIn?: string; run: string; isByHand: boolean } & Pick<Work, "tell" | "helps">): Promise<Which> {
    /** One that guards by itself goes on doing so until somebody signs it up. */
    const isAlone = options.isAlone || (number === ALONE && options.site === "" && options.key === "");
    if (isAlone && options.onto !== undefined) {
        throw new Error(onNoList(run));
    }
    const typed = isAlone ? "" : await ownAddress(options.site, around);
    const noted = mineIn(around, dir, number);
    const isAsked = noted !== undefined && !isAlone && !options.dryRun;
    /** The service does not have it any more: its owner has taken it off, or the plugin was not seen there for days. */
    const isLost = isAsked && options.key === "" && (await isGone(around, serviceOf(noted), noted.siteKey ?? ""));
    const mine = isAsked && !isLost ? (await upToDate(around, [noted]))[0] : noted;
    const was = mine?.site ?? site;
    // Whoever gives another address than before means that one now.
    const isMeant = typed === "" || options.command === "update" || was === "" || (await meantBy(typed, [{ site: was }], options, around)) !== undefined;
    const isAnew = isLost && isMeant && options.command !== "update";
    const isSame = isMeant && !isAnew;
    let [key, ownerUrl, isKept, its] = isAlone ? ["", "", false, ALONE] : [options.key || (isSame ? (mine?.siteKey ?? "") : ""), "", false, isSame && number !== ALONE ? number : ""];
    let endpoint = serviceFor(options.endpoint, key !== "" && key === mine?.siteKey ? mine : undefined);
    if (options.command === "update" && number === "" && key === "") {
        throw new Error(`This website is not set up in this folder yet. Set it up first: ${run} ${EXAMPLE}`);
    }
    if (setIn !== "" && (number === "" || (key !== "" ? numberOf(key) : its) !== number)) {
        throw new Error(`${setIn} says already which website this is${was === "" ? "" : ` (${inShort(was)})`}, and that comes first. Take the key out of it, and run this again. Nothing was changed, and nobody was signed up.`);
    }
    let address = isMeant ? was || typed : typed;
    /** The website, where only this computer says that it is the one in this folder. */
    const remembered = number === "" && typed === "" && options.key === "" && (key !== "" || isAnew) ? mine : undefined;
    if (remembered !== undefined) {
        await throwIfNotMeant(options, around, [remembered]);
    }
    if (its === "" && key === "" && !options.dryRun) {
        if (isAnew) {
            tell(signsUpAnew(mine, remembered !== undefined, run));
        }
        const signed = await signUp({ around, dir, tell, helps, isByHand, place: placeIn(options) }, endpoint, typed || (isAnew ? was : ""));
        ({ key, ownerUrl, endpoint, isKept } = signed);
        address = signed.enrolled.site;
        if (isAnew && mine !== undefined) {
            forget(around, mine);
        }
        tell(`Signed up ${signed.enrolled.site}. No account needed.${number === "" || isAnew ? "" : number === ALONE ? "\nIt guarded by itself until now." : `\nThis folder was set up for ${was || "another website"} until now.`}${signed.onList}`);
    } else if (!options.dryRun && !isAlone) {
        tell(`${remembered === undefined ? "This website is signed up already. Going on with the number it has." : goesOnAs(remembered, "number", run)}${isLost ? `\n${wasTakenOffSince(mine, run)}` : ""}`);
        await alsoOnList(options, around, key !== "" ? keptBy(around, key) : mine, its);
    }
    return { its: key !== "" ? numberOf(key) : its || "cs_<your website's number>", key, site: address, ownerUrl, endpoint, isKept, isAlone, mine, isSame };
}

async function initOther(options: Options, around: Surroundings, dir: string, other: Other, end: AtTheEnd): Promise<number> {
    const changes = changesIn(dir, options.dryRun);
    const tell = options.dryRun ? () => undefined : around.out;
    const run = runOther(around, options);
    const isPut = other.puts.length > 0;
    tell(`This folder is a website ${other.kind}: ${path.basename(dir)}`);
    const number = naming(dir, other).map((name) => wordIn(changes.read(name) ?? "")).find((one) => one !== "") ?? "";
    if (!options.dryRun && (isPut || other.procfile === "") && (await isImageMissing(around.fetch))) {
        throw new Error(`Version ${VERSION} of the container is not out yet, and your website could not be built with it. Try again in a while. Nothing was changed, and nobody was signed up.`);
    }
    const which = await whichWebsite(options, around, dir, { number, tell, run, helps: end.helps, isByHand: !isPut });
    const { its, key, endpoint, isAlone, mine, isSame } = which;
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
    const isOnServer = !isDone && isRunElsewhere(other);
    if (isDone && !isPut && /cantic-maze/.test(other.procfile)) {
        left.push(`Bring the plugin itself up to date, and commit package.json and package-lock.json:\n       npm install ${PACKAGE}@${VERSION}`);
    } else if (!isDone && mine?.isByHand === true && isSame && !isAlone) {
        left.push(...newerByHand());
    } else if (!isDone) {
        left.push(...(isOnServer ? [stepOnServer(which)] : stepsFor(other, its, VERSION)));
    }
    if (endpoint !== DEFAULT_ENDPOINT && !isOnServer) {
        left.push(`Add these settings where it runs:\n       ${KEY_NAME}=${key || NO_KEY}\n       ${ENDPOINT_NAME}=${endpoint}`);
    }
    if (isPut) {
        left.push(...alsoAt(other, its));
        const others = other.others.filter((one) => !/dev|test|ci\b|worker|base/i.test(one));
        if (others.length > 0) {
            tell(`Your live website is taken to be made from ${other.file}. If it is ${others.join(" or ")}, say so: ${run} --dockerfile ${others[0]}`);
        }
    }
    if (isAlone && number !== ALONE && !isOnServer) {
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
        around.out(`\n${number === ALONE ? "It goes on guarding by itself, as before." : NOBODY_ELSE + IN_ITS_LOG}\n${isPut ? `\nTo take it out again: ${run} remove\n` : ""}`);
        sayLeft(around, left);
        end.isAloneNow = number !== ALONE;
        return 0;
    }
    await showPage(around, dir, which, run, isDone);
    if (isPut) {
        around.out(`To take it out again: ${run} remove\n`);
    } else {
        around.out(isDone ? "" : "Your private page says by itself once it is connected. There is no key to set.\n");
    }
    sayLeft(around, left);
    return 0;
}

/** Says where the owner watches and how the website is, and opens that page. isDone is whether nothing is left but to put the website live. */
async function showPage(around: Surroundings, dir: string, { ownerUrl, isKept, key, endpoint }: Which, run: string, isDone: boolean): Promise<void> {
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
}

/** Asks how a website is that has its number in its files, and no key. */
async function checkByNumber(options: Options, around: Surroundings, dir: string, number: string, isPhp = false): Promise<number> {
    if (number === ALONE) {
        around.out(GUARDS_BY_ITSELF + (isPhp ? IN_PHPS_LOG : IN_ITS_LOG));
        return 0;
    }
    const mine = mineIn(around, dir, number) ?? (number === "" ? knownAs(around, options.site) : undefined);
    if (mine?.siteKey === undefined) {
        const notHere = around.home === "" ? "This website is set up. Whether it is connected stands on its private page: nothing of that is kept where this runs." : "This website is set up, but not on this computer. Whether it is connected stands on its private page, which whoever set it up has the link to.";
        throw new Error(number === "" ? `This website is not set up in this folder yet. Set it up first: ${runOther(around, options)} ${EXAMPLE}` : notHere);
    }
    return (await check(options, around, serviceFor(options.endpoint, mine), mine.siteKey, howToGuard(dir, null))) ? 0 : 2;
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
    sayTakenOut(options, around, changes);
    sayLeft(around, left);
    around.out(`${wasAlone ? "" : "\nWhat the service keeps of this website you delete on your private page, under Settings."}${options.dryRun ? "\nNothing was changed. Run it again without --dry-run to do it." : ""}`);
    return 0;
}

// ---- A Linux server without Docker: the plugin stands in front of a website that nginx, Caddy or Apache hands its visitors to (server.ts).

/** The one line for that, wherever somebody reads it. */
export const serverLine = (endpoint: string, words: string, key = ""): string => `curl -fsSL ${endpoint}/linux.sh | ${key === "" ? "" : `MAZE_KEY=${key} `}sh -s -- ${words}`;
/** How it is done by hand, for whatever this does not know. */
const SERVER_BY_HAND = "https://github.com/vzdr/cantic-maze/blob/main/docs/any-language.md#on-a-server-without-docker";

/** What is left to do for a website that a server runs: that line, with all of it in it. */
const stepOnServer = ({ isAlone, site, key, endpoint }: Which): string =>
    `Run this on the Linux server that your website runs on, behind nginx, Caddy or Apache. It does the rest, and takes itself out again if your website answers otherwise than before:\n       ${serverLine(endpoint, `${isAlone ? "alone " : ""}${hostOf(site) || EXAMPLE}`, isAlone ? "" : key || NO_KEY)}\n     With another web server, or none, it is done by hand:\n       ${SERVER_BY_HAND}`;

/** The files of the plugin itself, as they lie on that server. Whoever runs it from somewhere else has the program that starts it in a folder that may be gone tomorrow. */
const programHere = (): string[] => [process.execPath, fileURLToPath(new URL("./cli.js", import.meta.url))];

async function onServer(options: Options, around: Surroundings, end: AtTheEnd): Promise<number> {
    const { machine, out } = around;
    const endpoint = (options.endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, "");
    const again = serverLine(endpoint, [options.command === "init" ? "" : options.command, options.isAlone ? "alone" : "", options.site || (options.command === "init" ? EXAMPLE : "")].filter((word) => word !== "").join(" "));
    const program = programHere();
    if (machine === undefined || !machine.isRoot || (machine.root === "" && !program[1].startsWith(`${PROGRAM}/`))) {
        out(`This is for the Linux server that your website runs on. Run this line there:\n  ${again}`);
        return 1;
    }
    try {
        const why = whyNotHere(machine);
        if (why !== "") {
            throw new Error(`${why}. Nothing was changed`);
        }
        const whyNot = await whyNotThisKey(options, around);
        if (whyNot !== "") {
            throw new Error(whyNot);
        }
        if (options.command === "init" || (options.command === "update" && options.key !== "")) {
            const sites = [options.site || (await ownAddress((await around.ask("What is your website's address? ")) ?? "", around)), ...options.others];
            return await eachOf(sites, out, (site) => initServer({ ...options, site, others: [] }, around, machine, program, end));
        }
        const asked = options.site === "" ? "" : hostOf(options.site);
        const all = standingOn(machine).filter(({ name }) => asked === "" || name === asked || name === `www.${asked}`);
        if (all.length === 0) {
            const names = standingOn(machine).map(({ name }) => name);
            throw new Error(names.length > 0 ? `Cantic Maze does not stand in front of ${asked} on this server. It stands in front of ${names.join(", ")}` : `Cantic Maze stands in front of no website on this server. Put it there first:\n  ${serverLine(endpoint, asked || EXAMPLE)}`);
        }
        if (options.command === "remove" && asked === "" && all.length > 1) {
            throw new Error(`Say which one:\n${all.map(({ name }) => `  ${COMMAND} remove ${name}`).join("\n")}`);
        }
        return await eachOf(all, out, (one) =>
            options.command === "update"
                ? initServer({ ...options, site: one.name }, around, machine, program, end)
                : options.command === "remove"
                  ? removeServer(options, around, machine, one)
                  : options.command === "check"
                    ? checkServer(options, around, machine, one)
                    : Promise.resolve(openPage({ ...options, site: one.name }, { ...around, browse: () => undefined }, "")),
        );
    } catch (error) {
        out(stoppedBy(error));
        return 1;
    } finally {
        leaveNothing(machine);
    }
}

/** What stopped it, in words. A line to run or an address at the end of them has no full stop: it is copied as it stands there. */
function stoppedBy(error: unknown): string {
    const { message } = error as Error;
    return `Stopped: ${message}${/\.$|\n {2,}\S[^\n]*$/.test(message) ? "" : "."}`;
}

/** Does something for one after the other, and gives the first word of one with which it did not go well. What goes wrong with one is said, and says nothing of the others. */
async function eachOf<T>(all: T[], out: Surroundings["out"], does: (one: T) => Promise<number>): Promise<number> {
    let code = 0;
    for (const one of all) {
        try {
            code = (await does(one)) || code;
        } catch (error) {
            out(stoppedBy(error));
            code = 1;
        }
    }
    return code;
}

/** The name that a website is asked for by, as a Worker with the keys of several knows it. */
const nameOf = ({ site }: Pick<Kept, "site">): string => new URL(/^https?:/i.test(site) ? site : `https://${site}`).hostname;

/** The name in an address, as visitors ask for it: with a port where that is not the usual one. */
function hostOf(typed: string): string {
    const said = typed.trim().toLowerCase();
    return URL.canParse(said.includes("://") ? said : `https://${said}`) ? new URL(said.includes("://") ? said : `https://${said}`).host.replace(/:(?:80|443)$/, "") : said;
}

/** What somebody is told whose website the plugin cannot be put in front of here. */
function whatElse(machine: Machine, { whyNot, isUnknown, names = [], root = "", isPhp, isFiles }: Not, endpoint: string, key: string): string {
    if (isUnknown === true) {
        return `${whyNot}.${names.length > 0 ? ` It knows: ${names.slice(0, 20).join(", ")}. Run this again with one of these` : ` Is this the server that it runs on? If so, here is how to do it by hand:\n  ${SERVER_BY_HAND}`}`;
    }
    if (isPhp === true) {
        const from = key === "" ? `at ${endpoint}: type its address there` : "on your website's private page";
        return root !== "" && isWordPressAt(machine, root)
            ? `It is a WordPress, and that takes Cantic Maze as a plugin, like any other. Get the file ${from}, and upload it in your WordPress. Nothing is needed on this server`
            : `${whyNot}. There it takes one file, and the rest goes by itself. Get the file ${from}, and put it into ${root === "" ? "your website's folder" : root}`;
    }
    return `${whyNot}. ${isFiles === true ? "Where it stands behind Cloudflare it can be put in front of it there. Your website's private page has the button for that" : `Here is how to do it by hand:\n  ${SERVER_BY_HAND}`}`;
}

/** What a website's web server hands to others is not seen by the plugin. Its owner has to know. */
const besideOf = ({ handing: { beside } }: Found): string => (beside.length === 0 ? "" : `\nThis goes elsewhere in the same settings, past Cantic Maze, and was left as it is:\n${beside.map((line) => `  ${line}`).join("\n")}`);

async function initServer(options: Options, around: Surroundings, machine: Machine, program: string[], end: AtTheEnd): Promise<number> {
    const typed = await ownAddress(options.site, around);
    const at = hostOf(await whereItIs(typed.trim(), { around, tell: () => undefined }));
    const plain = hostOf(typed);
    const find = (names: string[]): Found => {
        const found = findOn(machine, [...new Set(names)]);
        if (isNot(found)) {
            throw new Error(whatElse(machine, found, (options.endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, ""), options.key));
        }
        return found;
    };
    const found = find([at, plain, plain.startsWith("www.") ? plain.slice(4) : `www.${plain}`]);
    const old = standingOn(machine).find((one) => one.name === found.name);
    const moved = old === undefined ? null : await movedSince(machine, old);
    const goes = (its: Found): Promise<number> => putBefore(options, around, machine, its, { typed, program, end });
    return old !== undefined && moved?.isHalf === true ? putAnew(options, around, machine, { old, moved }, () => goes(find([found.name]))) : goes(found);
}

/**
 * Where a website listens elsewhere by now, and its web server's settings only say so in part. With the old place still in there visitors would find nobody for the moment in which a newer plugin takes the place of
 * the older one. So what was put in there goes out first, and they go straight to the website meanwhile.
 */
async function putAnew(options: Options, { out, wait }: Surroundings, machine: Machine, { old, moved }: { old: Standing; moved: Moved }, goes: () => Promise<number>): Promise<number> {
    const { webServer } = old;
    const [to, was] = [moved.to, moved.was].map(placeSaid);
    const gone = await whyGone(old, moved);
    if (gone !== "") {
        throw new Error(`${gone}, and run this again. Nothing was changed`);
    }
    if (options.dryRun) {
        out(`Your website listens at ${to} by now, and the settings of ${webServer} still name ${was} as well.\n\nThis is all that would change on this server: Cantic Maze would be taken out of ${old.files.map(({ file }) => file).join(" and ")}, and put in there anew for ${to}.\n\nNothing was changed. Run it again without --dry-run to do it.`);
        return 0;
    }
    const why = await takeOut(machine, old, { wait });
    if (why !== "") {
        throw new Error(why.replace(/\.$/, ""));
    }
    out(`Your website listens at ${to} by now, and the settings of ${webServer} still named ${was} as well. So Cantic Maze was taken out of them, and is put in anew.`);
    try {
        return await goes();
    } catch (error) {
        throw new Error(`${(error as Error).message.replace(/\. Nothing was changed$/, "")}.\nUntil this has run through, ${webServer} sends your visitors straight to your website, and Cantic Maze sees none of them`);
    }
}

/** Puts the plugin in front of a website that was found on a server, and signs that up where nobody has yet. */
async function putBefore(options: Options, around: Surroundings, machine: Machine, found: Found, { typed, program, end }: { typed: string; program: string[]; end: AtTheEnd }): Promise<number> {
    const { out, wait } = around;
    const tell = options.dryRun ? () => undefined : out;
    const { name, server, handing } = found;
    out(`${server.name} hands visitors of ${name} to ${handing.place}.${besideOf(found)}`);
    const old = standingOn(machine).find((one) => one.name === name);
    const looked = await lookFirst(machine, found, wait);
    if (options.dryRun) {
        const changes = [...handing.withMaze(old?.port ?? (await portFor(name, standingOn(machine))), name)].map(([file, after]) => `  Change ${file}\n${difference(textOn(machine, file) ?? "", after).join("\n")}`);
        out(`\nThis is all that would change on this server:\n\n  New service ${unitFor(name)}, for this machine alone, and its files in ${PROGRAM} and ${path.posix.dirname(fileFor(name, "json"))}\n${changes.join("\n")}\n\nNothing was changed, and nothing was sent anywhere. Run it again without --dry-run to do it.`);
        return 0;
    }
    // Brought up to date it stays what it is: one that guards by itself goes on doing so, and one with a key keeps that.
    const stays = { isAlone: options.isAlone || (options.command === "update" && options.key === "" && old?.number === ALONE), key: options.key || (settingsOn(machine, name)[KEY_NAME] ?? "") };
    const which = await whichWebsite({ ...options, ...stays, site: hostOf(typed) === name ? typed : name }, around, fileFor(name, "json"), { number: old?.number ?? "", tell, run: COMMAND, helps: end.helps, isByHand: false });
    const { its, key, isAlone } = which;
    if (key !== "" && old === undefined && (await isInItself(found, key))) {
        throw new Error(`Your website has Cantic Maze in it already, and once is enough. Nothing was changed. To have it on this server instead, take it out of your website's code first:\n  ${runFrom(specAt(which.endpoint))} remove`);
    }
    const settings: Record<string, string> = {
        [KEY_NAME]: isAlone ? "" : key,
        [ENDPOINT_NAME]: isAlone || which.endpoint === DEFAULT_ENDPOINT ? "" : which.endpoint,
        // With the maze service it is found out from outside whose word on a visitor counts. By itself it has to be told: the web server's, which stands right in front.
        ...(isAlone ? { CANTIC_TRUST_PROXY: settingsOn(machine, name).CANTIC_TRUST_PROXY || "1" } : old?.number === ALONE ? { CANTIC_TRUST_PROXY: "" } : {}),
    };
    await putInFront(machine, found, looked, { number: its, settings, program }, { tell, wait });
    out(`If it ever stops, ${server.name} sends your visitors straight to your website.`);
    out(`To take it out again: ${COMMAND} remove ${name}`);
    if (isAlone) {
        out(`\n${old?.number === ALONE ? "It goes on guarding by itself, as before." : NOBODY_ELSE + IN_ITS_LOG}`);
        end.isAloneNow = old?.number !== ALONE;
        return 0;
    }
    // An update may be the last step of every deployment, and what that says is kept where others read it as well.
    const isRead = around.isWatched || options.command !== "update" || !which.isKept;
    sayPageOf({ ...around, isWatched: false }, { ...which, ownerUrl: isRead ? which.ownerUrl : "", run: COMMAND });
    out("");
    return (await isConnected(around, which.endpoint, key, name, handing.beside)) ? 0 : 2;
}

/** So often it is asked whether the service sees a website, with so long in between: the first time it looks at it from outside takes a moment. */
const [ASKED_TIMES, ASKED_EVERY_MS] = [8, 4_000];

/** Why the plugin does not see some of a website's addresses there. */
const HANDED_ELSEWHERE = "Your web server hands these to something else, or answers them itself.";

/** Whether the service sees a website that was put in front of just now, or before. */
async function isConnected(around: Surroundings, endpoint: string, key: string, name: string, beside: string[]): Promise<boolean> {
    for (let nth = 1; ; nth++) {
        const result = await ask(around, endpoint, key);
        if (result.connected) {
            return sayConnected(around, result, beside.length > 0 ? HANDED_ELSEWHERE : "Your web server answers these itself.");
        }
        if (nth === ASKED_TIMES) {
            around.out(`${notYet(result)}\nTo ask again: ${COMMAND} check ${name}`);
            return false;
        }
        await around.wait(ASKED_EVERY_MS);
    }
}

async function checkServer(options: Options, around: Surroundings, machine: Machine, standing: Standing): Promise<number> {
    const { name, webServer, number } = standing;
    around.out(name);
    const moved = await movedSince(machine, standing);
    const gone = await whyGone(standing, moved);
    const { [KEY_NAME]: key = "", [ENDPOINT_NAME]: endpoint = DEFAULT_ENDPOINT } = settingsOn(machine, name);
    if (!(await isInFront(machine, standing, around.wait))) {
        const anew = `Visitors do not come by Cantic Maze: ${webServer} hands them to something else, or it does not run. Put it in anew:\n  ${serverLine(serviceFor(options.endpoint || endpoint), name)}`;
        around.out(gone === "" ? anew : `${gone}.`);
        return 2;
    }
    const code = number === ALONE || key === "" ? await checkByNumber({ ...options, site: name }, around, fileFor(name, "json"), number) : (await check(options, around, endpoint, key, HANDED_ELSEWHERE)) ? 0 : 2;
    if (gone !== "") {
        const goesOn = moved !== null && (await answers(moved.was, name));
        around.out(`\n${gone}.${goesOn ? " Until then your visitors go where they went before." : ""}`);
        return 2;
    }
    if (moved?.isHalf !== true) {
        return code;
    }
    around.out(`\nYour website listens at ${placeSaid(moved.to)} by now, and Cantic Maze goes along. But the settings of ${webServer} still name ${placeSaid(moved.was)} as well, and it would send your visitors there if Cantic Maze ever stopped. To put that right:\n  ${COMMAND} update ${name}`);
    return 2;
}

async function removeServer(options: Options, around: Surroundings, machine: Machine, standing: Standing): Promise<number> {
    const { name, files, number } = standing;
    const key = settingsOn(machine, name)[KEY_NAME] ?? "";
    if (options.dryRun) {
        around.out(`This would be put back as it was: ${files.map(({ file }) => file).join(", ")}\nAnd this would be taken away: ${unitFor(name)}\nNothing was changed. Run it again without --dry-run to do it.`);
        return 0;
    }
    const why = await standAside(machine, standing, around);
    if (why !== "") {
        throw new Error(why.replace(/\.$/, ""));
    }
    const isKept = kept(around).some((one) => key !== "" && one.key === markOf(key));
    around.out(`Taken out. ${standing.webServer} hands visitors of ${name} straight to your website again, and ${isKept ? "all that is left on this server is the link to your private page" : "nothing of Cantic Maze is left for it on this server"}.`);
    if (number !== ALONE) {
        around.out(`What the service keeps of this website you delete on your private page, under Settings.${isKept ? ` The link to it is in ${keptFile(around)}` : ""}`);
    }
    return 0;
}

// ---- A website in PHP: the plugin's files go into its folder, and one line has them loaded before everything else (php.ts).

/** Where a website says what the plugin needs to know, if Composer put that there: its folder is made anew with each install (php/composer/load.php). */
const BESIDE_COMPOSER = "cantic-maze.php";
/** The plugin's folder where it is Composer's. One that lies in the website itself is loaded before that, and is the one that counts. */
const composersFolder = (dir: string, { isThere }: Php): string | undefined => (isThere ? undefined : byComposer(read(path.join(dir, "composer.json"))));

/**
 * Which website the plugin's folder in it says that it is. Where that folder came from the private page, or from the file that is uploaded, the key itself is in it. What
 * its owner wrote into config.php comes first (start.php): isOwners is whether a key stands there, also where it cannot be read from here. endpoint is the service that it names.
 */
function whoIn(dir: string, php: Php): { number: string; key: string; site: string; isOwners: boolean; endpoint: string } {
    const names = composersFolder(dir, php) === undefined ? [`${php.folder}/config.php`, `${php.folder}/site-key.php`] : [BESIDE_COMPOSER];
    const [own, its = ""] = names.map((name) => read(path.join(dir, name)) ?? "");
    const [set, said = ""] = /^(?!\s*(?:\/\/|#|\*)).*["']key["']\s*=>\s*(?:["']([^"']*)["'])?/m.exec(own) ?? [];
    const isOwners = set !== undefined;
    const [key = ""] = /\bcd_[0-9a-f]+/.exec(isOwners ? said : its) ?? [];
    const [, site = ""] = isOwners ? [] : (/["']site["']\s*=>\s*["']([^"']+)["']/.exec(its) ?? []);
    const [endpoint = ""] = [own, its].flatMap((text) => /^(?!\s*(?:\/\/|#|\*)).*["']endpoint["']\s*=>\s*["']([^"']+)["']/m.exec(text)?.[1] ?? []);
    return { number: key === "" ? wordIn(isOwners ? said : its) : numberOf(key), key, site, isOwners, endpoint };
}

/** Asks how a website in PHP is. Where the plugin's folder in it has the key, nothing more is needed for that. */
async function checkPhp(options: Options, around: Surroundings, dir: string, php: Php): Promise<number> {
    const { number, key, endpoint } = whoIn(dir, php);
    return key === "" ? checkByNumber(options, around, dir, number, true) : (await check(options, around, serviceFor(options.endpoint || endpoint, mineIn(around, dir, number)), key, howToGuard(dir, null))) ? 0 : 2;
}

/** A file with the line in it, or why there can be none in it. */
function withIt(dir: string, file: string, folder: string): { file: string; code: string } | { file: string; whyNot: Error } {
    const text = read(path.join(dir, file)) ?? MADE;
    const there = linkedTo(dir, file, folder);
    if (there !== undefined) {
        const isDrupals = /"symlink"\s*:\s*true/.test(read(path.join(dir, "composer.json")) ?? "");
        return { file, whyNot: new Error(`${file} is really in another place, ${there}, and the line would lead nowhere from there. ${isDrupals ? 'In composer.json, set "symlink" to false, and run composer install.' : "Put a file of its own in its place."} Then run this again. Nothing was changed, and nobody was signed up.`) };
    }
    const code = withLine(file, withoutTheirs(text), folder);
    const why = isSealed(text) ? `${file} is encoded, or has something behind its code, so nothing can be added to it` : `it is not certain where a line could be added to ${file}`;
    return code === null ? { file, whyNot: new RunsOnPhp(false, `, and ${why}`, isSealed(text)) } : { file, code };
}

/** How the plugin comes to see what is asked for and is not there. Whether it does already, nobody can tell from the folder. said is what the website says to that now, where its own files don't keep it. */
function forMissing({ seen, folder }: Php, isAlone: boolean, said?: string): string {
    const why = `If your web server answers by itself for addresses that are not there, send those to the plugin. ${isAlone ? "Attackers give themselves away by them" : "Without them your website cannot connect"}.`;
    // Whoever put it in by hand may have it where no web server can ask for it. Then a page of the website's own hands them on.
    const isHidden = path.posix.dirname(folder) !== path.posix.join(seen, ".");
    const page = isHidden ? "/missing.php" : `/${path.posix.basename(folder)}/missing.php`;
    const own = isHidden ? ` Make a new page for that, ${path.posix.join(seen, page)}, with this in it:\n       <?php http_response_code(404); ${said === undefined ? "" : `${saysNotFound(said)} `}@include __DIR__ . '/${path.posix.relative(path.posix.join(seen, "."), folder)}/missing.php';\n    ` : "";
    return `${why}${own} On Apache, add these two lines at the end of ${path.posix.join(seen, ".htaccess")}:\n${linesForMissing(page).map((line) => `       ${line}`).join("\n")}\n     Look at your website right after: a few hosts do not allow that.\n     On nginx, put this into the server { } of your website, in the place of any other error_page for 404:\n       error_page 404 = ${page};`;
}

const inPhp = (dir: string, { system }: Php): string => `This folder is a website ${system === "PHP" ? "in PHP" : `on ${system}`}: ${path.basename(dir)}`;

/** What is left to do for a website in PHP that is kept loaded: there the plugin has to stand in front of it. */
function forKeptLoaded(dir: string, { places }: Php, run: string): string[] {
    const keeper = keptLoadedBy(dir);
    return keeper === null ? [] : [`${keeper.file} speaks of ${keeper.name}. That keeps your website loaded, and does not run ${places[0] ?? "index.php"} for each visitor. If your website runs with it, the plugin does nothing there. Have it stand in front instead:\n       ${run} ${EXAMPLE} --in-front`];
}

/** And for one that runs in many copies: each of them comes up without a key, and none of them stays for long enough to get one. */
function forManyCopies(dir: string, { key, endpoint }: Pick<Which, "key" | "endpoint">): string[] {
    const host = copiesAt(dir);
    const setting = `${KEY_NAME}=${key || NO_KEY}${endpoint !== DEFAULT_ENDPOINT ? `\n       ${ENDPOINT_NAME}=${endpoint}` : ""}`;
    return host === undefined ? [] : [`Many copies of your website run at ${host}, so there its key is set once, for all of them. Add this ${host === "Vercel" ? "under Environment Variables" : "to the environment of your function"}:\n       ${setting}${host === "Vercel" ? `\n     That is here: ${VERCEL_SETTINGS}` : ""}`];
}

async function initPhp(options: Options, around: Surroundings, dir: string, php: Php, end: AtTheEnd): Promise<number> {
    const changes = changesIn(dir, options.dryRun);
    const tell = options.dryRun ? () => undefined : around.out;
    const run = runOther(around, options);
    const { folder, places, seen, system, isThere } = php;
    tell(inPhp(dir, php));
    const composer = changes.read("composer.json");
    // Where the web server answers for what is not there with a page of the website's own, that one takes the line in as well: so the plugin hears of it.
    const isSeenAlready = copiesAt(dir) !== undefined || hearsOfMissing(dir, php);
    const page = isSeenAlready ? undefined : pageForMissing(dir, seen);
    const all = [...new Set([...places, ...(page === undefined ? [] : [page])])].map((file) => withIt(dir, file, folder));
    const codes = all.flatMap((one) => ("code" in one ? [one] : []));
    const odd = all.flatMap((one) => ("whyNot" in one && places.includes(one.file) ? [one.whyNot] : [])).at(0) ?? (places.length === 0 ? new RunsOnPhp(false, ", and there is no index.php here that everything goes through") : undefined);
    /** Whether the plugin is loaded all the same: by a line of the owner's own, or by one that Composer puts into the first page once it has made that. */
    const [isPutBack, isLoaded] = [odd !== undefined && isThere && composer !== null && putsItBack(composer), odd !== undefined && isThere && filesNaming(dir, [folder]).some((file) => (changes.read(file) ?? "").includes("standalone.php"))];
    if (odd !== undefined && (!isThere || (places.length > 0 && !isLoaded))) {
        throw odd;
    }
    const isInGit = findUp(dir, ".git") !== null;
    const isLeftOut = (file: string) => {
        const { isPart, isKeptOut } = inRepository(dir, file, around.git);
        return isInGit && isKeptOut && !isPart;
    };
    /** The first pages that are no files of the website's own, but made where it runs, by Composer as a rule. Then Composer has to put the line into them each time. */
    const made = composer === null ? [] : codes.map(({ file }) => file).filter((file) => path.posix.basename(file) === "index.php" && (writesFirstPage(composer) || isLeftOut(file)));
    throwIfLocked(dir, [...codes.map(({ file }) => file), ...(made.length > 0 ? ["composer.json"] : []), `${folder}/standalone.php`, ...(isThere ? [] : [folder])]);
    // Before anybody is signed up: without it there is nothing to put in.
    const { number, key: itsKey, site: itsSite, isOwners, endpoint: itsService } = whoIn(dir, php);
    const from = { ...options, endpoint: options.endpoint || itsService };
    const plugin = options.dryRun ? null : await pluginFrom(around.fetch, number === "" ? serviceWith(from) : serviceFor(from.endpoint, mineIn(around, dir, number)), around.signedWith);
    /** The plugin is here, and nothing says for which website: its key is set where that runs. So it is only brought up to date. */
    const isUntold = isThere && number === "" && options.command === "update" && options.key === "" && (isOwners || mineIn(around, dir, "") === undefined);
    const which = isUntold ? null : await whichWebsite(options, around, dir, { number, site: itsSite, setIn: isOwners ? `${folder}/config.php` : "", tell, run, helps: end.helps, isByHand: false });
    const { its, key, endpoint, isAlone } = which ?? { its: number, key: "", endpoint: DEFAULT_ENDPOINT, isAlone: false };
    const isHeard = isSeenAlready || codes.some(({ file }) => file === page);
    const said = saidOfMissing(dir, seen);
    changes.note(isThere ? `Bring ${folder}/ up to date: the plugin` : `New folder ${folder}/: the plugin`);
    if (plugin !== null) {
        const site = kept(around).find(({ siteKey }) => siteKey !== undefined && numberOf(siteKey) === its)?.site ?? "";
        // A folder that says already which website it is goes on with that, and with the key where it has it.
        const own = its === number ? [] : [["site-key.php", Buffer.from(siteKeyFile(its, site, endpoint === DEFAULT_ENDPOINT ? "" : endpoint))] as const];
        const shut = isThere || !path.basename(folder).startsWith("cantic-maze-") ? [] : [[".htaccess", Buffer.from(SHUT)] as const];
        const before = isHeard || said === undefined || exists(path.join(dir, folder, "not-found.php")) ? [] : [["not-found.php", Buffer.from(notFoundFile(said))] as const];
        putFolder(dir, folder, new Map([...plugin.files, ...own, ...shut, ...before]));
        tell(isThere ? `Brought the plugin in ${folder}/ up to date (version ${plugin.version}).` : `Put the plugin into ${folder}/ (version ${plugin.version}).`);
    }
    if (isUntold) {
        tell(`Nothing in ${folder}/ says which website this is. So its key is set where it runs, and stays as it is.`);
        await alsoOnList(options, around, undefined);
    }
    /** Whether PHP itself can read a file, as far as there is one on this computer. */
    const isRead = (file: string) => options.dryRun || around.run("php", ["-l", file], dir, false) !== false;
    for (const { file, code } of codes) {
        const before = changes.read(file);
        if (before === code) {
            continue;
        }
        const wasRead = before === null || isRead(file);
        changes.put(file, code);
        if (wasRead && !isRead(file)) {
            changes.put(file, before ?? "<?php\n");
            throw new Error(`PHP could not read ${file} with one more line in it, so that was taken out again. Add the line yourself, before everything else in that file:\n  ${theLineIn(code).line}`);
        }
        tell(before === null ? `Made ${file}, which ${system} loads first of all.` : withoutOurs(file, before) === before ? `Added one line to ${file}. It loads the plugin first.` : `Brought the line in ${file} up to date.`);
    }
    if (places.length === 0 && isPutBack) {
        tell("There is no first page here yet. Composer makes it, and puts the line into it.");
    }
    const left: string[] = [];
    if (places.length === 0 && !isPutBack && !isLoaded) {
        left.push(`Nothing here loads the plugin yet. Put this line into the file that answers every request, ${PLACE_BY_HAND}, with the way from there to ${folder}/ in it:\n       ${LINE_BY_HAND}`);
    }
    left.push(...forKeptLoaded(dir, php, run));
    if (composer !== null && made.length > 0) {
        const [pages, folders] = [made.join(" and "), made.map((file) => path.posix.dirname(file))];
        const command = putsBack(folder, ...folders);
        const anew = withAgain(composer, command);
        if (anew === null) {
            left.push(`${writesFirstPage(composer) ? `Composer writes ${pages} anew each time it installs, and the line in it is gone then` : `${pages} is not in your repository, so the line in it is only on this computer`}. Have Composer put it in: in your composer.json, under "scripts", add this at "post-install-cmd" and at "post-update-cmd":\n       ${JSON.stringify(command)}`);
        } else if (anew !== composer) {
            changes.put("composer.json", anew);
            tell(`Changed composer.json: after each install, Composer puts that line into ${pages} again.`);
        }
        const [lacking] = made.flatMap((file) => installsWithoutLine(dir, folder, file, !isLeftOut(file)) ?? []);
        if (lacking !== undefined) {
            left.push(`Your ${lacking.file} has Composer install ${lacking.isTooEarly ? `before ${folder}/ is there` : "with --no-scripts"}, and then it does not put the line back. Right after your own code is there, add this:\n       RUN php ${folder}/again.php ${folders.join(" ")}`);
        }
    }
    const [outside, committed] = [changes.touched().filter((file) => isLeftOut(file) && !made.includes(file)), changes.touched().filter((file) => !isLeftOut(file))];
    if (["standalone.php", "lib/Maze.php", "rules.json"].some((name) => isLeftOut(`${folder}/${name}`))) {
        left.push(`Your .gitignore keeps files of ${folder}/ out of the repository. Add them all the same:\n       git add -f ${folder}`);
    }
    const lines = outside.map((file) => ({ file, ...theLineIn(changes.read(file) ?? "") })).map(({ file, line, where }) => ({ file, where, line: line.replaceAll("\n", "\n       ") }));
    if (lines.length === 1) {
        left.push(`${outside[0]} is not in your repository, so the change is only on this computer. Where your website runs, add this line there as well, ${lines[0].where}:\n       ${lines[0].line}`);
    } else if (lines.length > 1) {
        left.push(`${outside.join(" and ")} are not in your repository, so the change is only on this computer. Where your website runs, add a line to each of them as well:${lines.map(({ file, where, line }) => `\n     ${file}, ${where}:\n       ${line}`).join("")}`);
    }
    const dockerfile = leftOutOf(dir, folder);
    if (dockerfile !== undefined) {
        left.push(`Your ${dockerfile} names what it takes along, and ${folder} is not in that. Add a line for it, beside the one for your own code:\n       COPY ${folder} <your code's folder in the container>/${folder}`);
    }
    // Whoever only brings it up to date has done the rest already.
    const isUpdate = options.command === "update";
    if (!isHeard && !isUpdate) {
        left.push(forMissing(php, isAlone));
    }
    const host = copiesAt(dir);
    if (!isUpdate && !isAlone && itsKey === "") {
        left.push(...forManyCopies(dir, { key, endpoint }));
    }
    if (isThere && number === "" && !isUntold && !isAlone && host === undefined) {
        left.push(`If ${KEY_NAME} is set where your website runs, take it out there. A key that is set comes first.`);
    }
    const names = [`${folder}/`, ...committed];
    const deploy = isInGit ? `Commit what changed (${names.join(", ")}), and deploy your website the way you always do.` : `Put your website live the way you always do, with ${names.join(" and ")}. If this folder is the one that it runs in, it is live already.`;
    const isAll = left.length === 0 && isHeard && (host === undefined || itsKey !== "");
    left.push(isAlone || isUntold ? deploy : `${deploy} ${isAll ? "That is all: there is no key to set. " : ""}Your private page says by itself once it is connected.`);
    if (options.dryRun) {
        return sayDry(around, changes, left);
    }
    if (isAlone) {
        around.out(`\n${number === ALONE ? "It goes on guarding by itself, as before." : NOBODY_ELSE + IN_PHPS_LOG + FRONT_IN_PHP}\n\nTo take it out again: ${run} remove\n`);
        sayLeft(around, left);
        end.isAloneNow = number !== ALONE;
        return 0;
    }
    if (which !== null) {
        await showPage(around, dir, which, run, itsKey === "");
    }
    around.out(`${which === null ? "\n" : ""}To take it out again: ${run} remove\n`);
    sayLeft(around, left);
    return 0;
}

/**
 * A website that Composer has put the plugin into (php/composer). Composer brings it up to date as well, and takes it out. It guards by itself there, without anybody
 * signing up. For a private page it has to say which website it is, and the package has a command of its own that writes that down.
 */
async function withComposer(options: Options, around: Surroundings, dir: string, php: Php, end: AtTheEnd): Promise<number> {
    const folder = composersFolder(dir, php) ?? php.folder;
    const { number, key: itsKey, site, isOwners } = whoIn(dir, php);
    const run = runOther(around, options);
    const tell = options.dryRun ? () => undefined : around.out;
    if (options.command === "remove") {
        throw new Error(`Composer put the plugin into this website, and takes it out again:\n  composer remove ${COMPOSERS_NAME}\nDelete ${BESIDE_COMPOSER} too, if it is there, and deploy your website the way you always do. Nothing was changed.`);
    }
    if (options.command === "update") {
        await alsoOnList(options, around, mineIn(around, dir, number));
        // "composer update" stops before the next version that has something new: as long as a version begins with 0, Composer takes that for a break.
        around.out(`Composer put the plugin into this website, and brings it up to date as well:\n  composer require ${COMPOSERS_NAME}\nThen commit composer.json and composer.lock, and deploy your website the way you always do.`);
        return 0;
    }
    if (options.isAlone && number !== "" && number !== ALONE) {
        throw new Error(`${BESIDE_COMPOSER} says which website this is. Take the key out of it, and your website guards by itself once you have deployed it. Nothing was changed.`);
    }
    tell(`${inPhp(dir, php)}\nComposer has put the plugin into it.`);
    const which = await whichWebsite(options, around, dir, { number, site, setIn: isOwners && number === "" ? BESIDE_COMPOSER : "", tell, run, helps: end.helps, isByHand: false });
    const { its, isAlone, endpoint } = which;
    const changes = changesIn(dir, options.dryRun);
    const left: string[] = [];
    if (its !== number && !isAlone) {
        const command = ["exec", "cantic-maze", its];
        changes.note(`${exists(path.join(dir, BESIDE_COMPOSER)) ? "Change" : "New file"} ${BESIDE_COMPOSER}: which website this is`);
        if (options.dryRun || around.run("composer", ["--no-interaction", ...command], dir, false) === true) {
            tell(`Wrote into ${BESIDE_COMPOSER} which website this is.`);
        } else {
            left.push(`Run this here. It writes into ${BESIDE_COMPOSER} which website this is:\n       composer ${command.join(" ")}`);
        }
    }
    const isDone = left.length === 0;
    if (endpoint !== DEFAULT_ENDPOINT && !isAlone) {
        left.push(`Your private page is at a service of its own. Add that to the list in ${BESIDE_COMPOSER}:\n       'endpoint' => '${endpoint}',`);
    }
    left.push(...forKeptLoaded(dir, php, run));
    const isHeard = copiesAt(dir) !== undefined || hearsOfMissing(dir, php);
    if (!isHeard) {
        left.push(forMissing({ ...php, folder }, isAlone, saidOfMissing(dir, php.seen)));
    }
    if (!isAlone && itsKey === "") {
        left.push(...forManyCopies(dir, which));
    }
    const isAll = left.length === 0;
    const names = isAlone ? "composer.json and composer.lock" : `${BESIDE_COMPOSER}, composer.json and composer.lock`;
    left.push(`Commit ${names}, and deploy your website the way you always do. ${isAlone ? "" : `${isAll ? "That is all: there is no key to set. " : ""}Your private page says by itself once it is connected.`}`.trim());
    if (options.dryRun) {
        return sayDry(around, changes, left);
    }
    const out = `To take it out again: composer remove ${COMPOSERS_NAME}\n`;
    if (isAlone) {
        around.out(`\n${NOBODY_ELSE + IN_PHPS_LOG + FRONT_IN_PHP}\n\n${out}`);
        end.isAloneNow = true;
    } else {
        await showPage(around, dir, which, run, isDone);
        around.out(out);
    }
    sayLeft(around, left);
    return 0;
}

/** Takes the plugin out of the folder of a website in PHP, also where the website itself had put it in. */
function removePhp(options: Options, around: Surroundings, dir: string, php: Php): number {
    const changes = changesIn(dir, options.dryRun);
    const { number } = whoIn(dir, php);
    const folders = [...new Set([...(php.isThere ? [php.folder] : []), ...pluginsIn(dir, php.seen)])];
    const files = [...new Set([...everyPlace(php), ...filesNaming(dir, folders)])].flatMap((file) => {
        const text = changes.read(file);
        return text === null ? [] : [{ file, text, own: withoutOurs(file, text) }];
    });
    const named = files.flatMap(({ file, own }) => namedIn(file, own, folders));
    const live = named.filter(({ isLive }) => isLive);
    if (live.length > 0) {
        // PHP goes on with an older one for so long as a rule.
        const later = live.some(({ file }) => path.posix.basename(file) === ".user.ini") ? " wait five minutes, because PHP reads .user.ini only that often, and" : "";
        throw new Error(`These lines are your own, and they name the plugin's folder. Take them out first, or your website stops there once the folder is gone:\n${live.map(({ file, line, said }) => `  ${file}, line ${line}: ${said}`).join("\n")}\nThen${later} run this again. Nothing was changed.`);
    }
    for (const { file, text, own } of files) {
        // What is left of a file that was only made for this goes as well.
        if (own !== text && (own === MADE || (own === "" && path.posix.basename(file) === ".htaccess"))) {
            changes.drop(file);
        } else {
            changes.put(file, own);
        }
    }
    for (const folder of folders) {
        changes.note(`Delete ${folder}/`);
        if (!options.dryRun) {
            fs.rmSync(path.join(dir, folder), { recursive: true, force: true });
        }
    }
    const left = [...new Set(named.map(({ file }) => file))].map((file) => {
        const lines = named.filter((one) => one.file === file).map(({ said }) => `\n       ${said}`);
        return `${file} names the plugin's folder as well. Take it out of ${lines.length === 1 ? "this line" : "these lines"}, or your next deployment may fail:${lines.join("")}`;
    });
    if (php.isThere && named.length === 0 && files.every(({ text, own }) => own === text)) {
        left.push(`Nothing in this folder loaded the plugin. If auto_prepend_file does, in the settings of PHP or of your host, take it out there before you deploy. Your website stops at it otherwise.`);
    }
    if (changes.shown().length === 0 && left.length === 0) {
        around.out("There is nothing of the plugin in this folder.");
        return 0;
    }
    sayTakenOut(options, around, changes);
    sayLeft(around, [...left, "Deploy your website, the way you always do."]);
    around.out(`${number === ALONE ? "" : "\nWhat the service keeps of this website you delete on your private page, under Settings."}${options.dryRun ? "\nNothing was changed. Run it again without --dry-run to do it." : ""}`);
    return 0;
}

// ---- A folder that nothing can be done in. There may be another way to the website all the same.

/** What the private page does for a website, by what the service sees at its address. */
const BY_PAGE: Record<string, string> = {
    cloudflare: "But your website is behind Cloudflare, and there it goes in with one press.",
    wordpress: "Your website is a WordPress, and there you upload the plugin like any other.",
    prestashop: "Your website is a PrestaShop, and there you upload one file in its back office.",
    php: "Your website runs on PHP, and there you upload one file. The rest goes by itself.",
};

/**
 * Where nothing in a folder can take the plugin in, the website may have a way that needs nothing of its code: what the service sees at its address says so. Then it is
 * signed up all the same, and its private page does the rest. Null where there is no such way.
 */
async function byPage(options: Options, around: Surroundings, dir: string, why: NoWayIn, helps: Helped[]): Promise<number | null> {
    if (options.command === "check") {
        return (mineIn(around, dir, "") ?? knownAs(around, options.site)) === undefined ? null : checkByNumber(options, around, dir, "");
    }
    if (options.command !== "init" || options.dryRun || options.isAlone || options.key !== "" || options.others.length > 0 || (options.site === "" && !around.isWatched)) {
        return null;
    }
    if (options.site === "") {
        around.out(`${why.short} There may be another way to your website.`);
    }
    const typed = await ownAddress(options.site || ((await around.ask("What is its address? ")) ?? ""), around);
    if (typed.trim() === "") {
        return null;
    }
    const noted = knownAs(around, typed) ?? (await meantBy(typed, await upToDate(around, kept(around).filter(({ siteKey }) => siteKey !== undefined)), options, around));
    const isLost = noted !== undefined && (await isGone(around, serviceOf(noted), noted.siteKey ?? ""));
    const mine = isLost ? undefined : noted;
    const endpoint = serviceWith(options, noted);
    const asks = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ site: typed.trim() }) };
    const { best = "" } = await call<{ best?: string }>(around.fetch, `${endpoint}/v1/lookup`, asks).catch(() => ({ best: "" }));
    const isWordPress = why instanceof RunsOnPhp && why.wordpress;
    const says = BY_PAGE[isWordPress ? "wordpress" : why instanceof RunsOnPhp && best !== "cloudflare" ? "php" : best];
    // The file that is uploaded adds the same line, and to an encoded page nobody can.
    if (says === undefined || (why instanceof RunsOnPhp && why.isSealed && best !== "cloudflare")) {
        return null;
    }
    around.out(isWordPress || (why instanceof RunsOnPhp && best !== "cloudflare") || options.site === "" ? says : `${why.short} ${says}`);
    if (isLost) {
        around.out(signsUpAnew(noted));
    }
    const { key, ownerUrl, isKept, onList } = mine !== undefined ? { key: mine.siteKey ?? "", ownerUrl: mine.ownerUrl, isKept: true, onList: "" } : await signUp({ around, dir, tell: around.out, helps, isByHand: true, place: placeIn(options) }, endpoint, typed);
    if (isLost) {
        forget(around, noted);
    }
    around.out(mine !== undefined ? "It is signed up already." : `It is signed up now. No account needed.${onList}`);
    if (mine !== undefined) {
        await alsoOnList(options, around, mine);
    }
    sayPageOf(around, { ownerUrl, isKept, key, run: runOther(around, options) });
    if (around.isWatched) {
        around.browse(ownerUrl);
    }
    around.out("");
    const orHere = isWordPress ? `\n     Or where your website runs, with WordPress's command line:\n       wp plugin install ${endpoint}/cantic-maze.zip --activate\n       wp cantic-maze on --key=${key}` : "";
    sayLeft(around, [`Go on on that page. It has the one thing to do, and says by itself once your website is connected.${orHere}`]);
    return 0;
}

/** known is the website of a Worker, where this computer knows it though nothing in the folder says so (notedFor). */
async function init(options: Options, around: Surroundings, dir: string, project: Project, helps: Helped[], known?: Kept): Promise<number> {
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
    const inFolder = findKey(dir, project, around);
    const there = key !== "" ? { key: "", endpoint: "", number: "" } : inFolder.key === "" && inFolder.number === "" && known?.siteKey !== undefined ? { ...inFolder, key: known.siteKey } : inFolder;
    /** One that guarded by itself until now is signed up like any other. */
    const wasAlone = there.number === ALONE;
    const found = wasAlone ? { key: "", endpoint: "", number: "" } : there;
    const mine = found.key === "" ? undefined : keptBy(around, found.key);
    if (found.key !== "") {
        endpoint = serviceFor(options.endpoint || found.endpoint, mine);
    }
    /** The service does not have it any more: its owner has taken it off, or the plugin was not seen there for days. */
    const isLost = found.key !== "" && !options.dryRun && (await isGone(around, serviceFor(found.endpoint, mine), found.key));
    // The address that is given decides. Whoever gave another one before, by mistake or because the website has moved, means this one now.
    const was = found.key === "" || typed === "" || options.command === "update" ? "" : options.dryRun ? (mine?.site ?? "") : await siteOf(around, endpoint, found.key);
    if (options.dryRun && found.key !== "" && typed !== "" && mine === undefined) {
        around.out(`This computer doesn't know which website the key in this folder is for, and with --dry-run nobody is asked. This is what would be done if it's the one of ${typed.trim()}.`);
    }
    const isSame = was === "" || (await meantBy(typed, [{ site: was }], options, around)) !== undefined;
    const isAnew = isLost && isSame && options.command !== "update";
    const saved = isSame && !isAnew ? found : { key: "", endpoint: "", number: "" };
    const isKnown = saved.key !== "" || saved.number !== "";
    /** With a key and no plugin in its code something stopped the installer the last time, before it was done. */
    const isSetUp = isKnown && (project.action === "already" || project.action === "renew");
    /** The website, where only this computer says that it is the one in this folder. */
    const remembered = typed === "" ? found.remembered : undefined;
    if (remembered !== undefined) {
        await throwIfNotMeant(options, around, [remembered]);
    }
    if (isKnown) {
        key = saved.key;
    } else if (options.command === "update") {
        throw new Error(`${noKeyIn(around, dir, project)}: ${RUN} ${EXAMPLE}`);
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
        tell(remembered !== undefined ? goesOnAs(remembered, "key", RUN) : isSetUp ? "This website is set up here already. Bringing it up to date with the key it has." : "This website is signed up already. Going on with the key it has.");
    }
    if (isKnown && isLost) {
        tell(wasTakenOffSince(mine));
    }
    let spec = options.package || specAt(endpoint);

    if (!isKnown && key === "" && options.dryRun) {
        key = NO_KEY;
    } else if (!isKnown && key === "") {
        if (isAnew) {
            tell(signsUpAnew(mine, remembered !== undefined));
        }
        const signed = await signUp({ ...work, place: placeIn(options), isForWorker: isWorker(project, dir) }, endpoint, typed || (isAnew ? (mine?.site ?? "") : ""));
        const { enrolled } = signed;
        ({ key, ownerUrl, endpoint, isKept } = signed);
        if (isAnew && mine !== undefined) {
            forget(around, mine);
        }
        // By its name alone a package manager may choose an older version: what is written below is this one's.
        const named = enrolled.package === PACKAGE ? `${PACKAGE}@${VERSION}` : enrolled.package;
        spec = options.package || (endpoint === DEFAULT_ENDPOINT ? "" : named) || specAt(endpoint);
        // A Worker has it in one place, and there the new one takes its place.
        if (!wasAlone && !isWorker(project, dir) && (!isSame || isAnew || project.action === "already" || project.action === "renew")) {
            // A key that is set comes first. The old one would go on saying that this is the website from before.
            work.left.push(`Take ${KEY_NAME} out where your website is hosted, if you or somebody else once put it there: that one is from before.`);
        }
        if (wasAlone) {
            work.left.push(TAKE_THE_WORD_OUT);
        }
        tell(`Signed up ${enrolled.site}. No account needed.${wasAlone ? "\nIt guarded by itself until now." : saved.key === found.key || isAnew ? "" : `\n${isWorker(project, dir) ? staysThere(was, mine, enrolled.site) : makesWay(was)}`}${signed.onList}`);
    } else if (!options.dryRun) {
        await alsoOnList(options, around, key === "" ? undefined : keptBy(around, key), saved.number);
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

/** What is said of a website whose key makes way for a new one. */
const makesWay = (was: string): string => `This folder was set up for ${was} until now. Its key makes way for the new one.`;
/** The same in a Worker's folder. It may be a copy of the one that the website was set up in. */
const staysThere = (was: string, its: Kept | undefined, site: string): string =>
    `${its?.folder === undefined ? makesWay(was) : `This folder had the key of ${inShort(was)}, which was set up in ${its.folder}. That folder keeps it.`}${its?.isOneOfMany === true ? "" : ` To have both behind this Worker, name both in one line:\n${linesNaming([{ site: was }, { site }])}`}`;

/** What this computer remembers of the website that a key is for. */
const keptBy = (around: Surroundings, key: string): Kept | undefined => kept(around).find((one) => one.key === markOf(key));

/** Puts a website that was signed up before on the list that somebody has named. Where it was set up on another computer, its number in the code says whether it is there already. */
async function alsoOnList({ onto }: Options, around: Surroundings, one: Kept | undefined, number = ""): Promise<void> {
    if (onto === undefined) {
        return;
    }
    const there = one === undefined ? withNumberOn(onto, number) : undefined;
    if (one !== undefined) {
        await putOn(around, onto, [one]);
    } else {
        around.out(there === undefined ? cannotBePut("this website") : `${inShort(there.site)} is on your list already.`);
    }
}

/** What the service says of a key that it does not know (yet, or any more). */
const IS_GONE = "unknown site key";
/** Whether a website was taken off the service since: by its owner, or because no plugin was seen on it for days. Only the service itself can say so. What stands in between, such as a sign-in, may say no as well. */
const isGone = (around: Surroundings, endpoint: string, key: string): Promise<boolean> =>
    call(around.fetch, `${endpoint}/v1/known/0`, withKey(key)).then(
        () => false,
        (error: Error) => error instanceof Refused && error.status === 401 && error.message === IS_GONE,
    );

/** Those of some websites that were, by what they are kept as. */
async function takenOff(around: Surroundings, those: Kept[]): Promise<Set<string>> {
    const said = await inTens(those, (one) => isGone(around, serviceOf(one), one.siteKey ?? ""));
    return new Set(those.filter((_, nth) => said[nth]).map(({ key }) => key));
}

/**
 * Why a key is not taken that somebody typed: one with a letter missing would take the place of the one that a website has, and guard nothing. "" where it is fine, or where nobody can say. "check" hears of it
 * by itself.
 */
async function whyNotThisKey({ command, key, dryRun, endpoint }: Options, around: Surroundings): Promise<string> {
    const at = (endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, "");
    const isNew = ["init", "update"].includes(command) && key !== "" && !dryRun;
    return isNew && (/[^!-~]/.test(key) || (await isGone(around, at, key)))
        ? `${at} does not know this key. Copy the whole line from your website's private page once more. If that page is gone, leave the key out, and your website is signed up anew. Nothing was changed`
        : "";
}

/** What somebody is told to do with the keys of many websites: one line, or as many as Cloudflare needs for them. */
function keysToPaste(sites: Pick<Kept, "site" | "siteKey">[]): string {
    const lines = keysInLines(sites.map((one) => `${nameOf(one)}=${one.siteKey}`));
    const put = (name: string) => `       npx wrangler secret put ${name}\n`;
    if (lines.length === 1) {
        return `Give it all the keys at once. Run this in its folder:\n${put(lines[0].name)}     and paste this one line when it asks:\n       ${lines[0].line}`;
    }
    const each = lines.map(({ name, line }) => `${put(name)}     and paste this one line when it asks:\n       ${line}`);
    return `Give it all the keys. Cloudflare takes no more than 5 KB in one secret, so there are ${lines.length} of them. Run this in its folder:\n${each.join("\n     Then:\n")}`;
}

/** What changes for the only website of a Worker until now where its key goes into a line with others (keysOfMany): that goes by the names. */
const forItsNameOnly = (one: Pick<Kept, "site" | "siteKey">): string =>
    `\n     Until now the key of ${nameOf(one)} was for every name at this Worker. In this line it's only for ${nameOf(one)}, with or without "www.". If it has more names there, add each with the same key: <its other name>=${one.siteKey}`;

/** One of several websites that one Worker stands in front of. */
interface OneOfMany {
    site: string;
    ownerUrl: string;
    siteKey: string;
}

/** Whether all of their own links could be kept on this computer. */
const areKept = (around: Surroundings, sites: OneOfMany[]): boolean => sites.every(({ ownerUrl }) => kept(around).some((one) => one.ownerUrl === ownerUrl));

/**
 * Says where the owner watches several websites. together is the list that they are on, where they are on one, and fresh are those that were signed up just now. Where nobody looks on it goes into some
 * log: there a private link only has a place where it is told for the first time. isTold is whether that list's was known before.
 */
function sayPagesOf(around: Surroundings, sites: OneOfMany[], { together, fresh, run, isOpening, isTold }: { together: Onto | null; fresh: OneOfMany[]; run: string; isOpening: boolean; isTold: boolean }) {
    const isKept = areKept(around, sites);
    if ((together === null || isTold) && isKept && fresh.length === 0 && !around.isWatched) {
        around.out(`\nTo open their private pages from this computer: ${run} open`);
        return;
    }
    if (together === null) {
        const isOne = sites.length === 1;
        const again = isKept ? `To open ${isOne ? "it again" : "all of them"} from this computer: ${run} open${isOne ? ` ${inShort(sites[0].site)}` : ""}` : isOne ? "It is only told once: save it now." : "They are only told once: save them now.";
        around.out(`\n${isOne ? "Its private page" : "Their private pages"}, with the live view. Keep ${isOne ? "this link" : "these links"} to yourself:\n${listed(sites)}\n  ${again}`);
        return;
    }
    const isListKept = kept(around).some(({ list }) => list === listPage(together.list));
    const again = !isKept ? "" : `${isListKept ? `\n  To open it again from this computer: ${run} open` : "\n  It could not be kept on this computer: save it now."}\n  To open the page of one website: ${run} open ${inShort(sites[0].site)}`;
    around.out(`\nYour private page for all your websites${isOpening ? " opens in your browser now" : ""}. Keep this link to yourself:\n  ${listPage(together.list)}${again}${together.alerts.on ? "\n  Messages about them go where you chose on that page." : ""}`);
    const apart = notOn(together, sites).filter((one) => !fresh.includes(one) || around.isWatched);
    if (!isKept) {
        around.out(`Each has a link of its own as well, which is only told once: save them now. Keep them to yourself too:\n${listed(sites)}`);
        return;
    }
    if (fresh.length > 0 && !around.isWatched) {
        // It may be a machine that is gone by tomorrow. Without its own link nobody gives a website a passkey, or moves it to another list.
        around.out(`Each has a link of its own as well, which is kept on this computer. If that does not stay, save them now. Keep them to yourself too:\n${listed(fresh)}`);
    }
    if (apart.length > 0) {
        around.out(around.isWatched ? `These are not on it, and have pages of their own. Keep them to yourself too:\n${listed(apart)}` : `Not on it: ${apart.map(({ site }) => inShort(site)).join(", ")}. To open the page of one: ${run} open ${inShort(apart[0].site)}`);
    }
}

/** What is said of an address that a Worker does not stand in front of. */
const isNoneOf = (typed: string, its: Kept[]): string => `${inShort(typed)} is none of this Worker's websites: ${inWords(its, 10)}.`;

/** What is known of the websites of the Worker in a folder. */
interface Noted {
    /** Those that it stands in front of, in the order that they came in. */
    its: Kept[];
    /** Others that were set up in that folder once, and made way for one of those. */
    earlier: Kept[];
    /** The one whose key somebody hands over, as its private page says. It is one of them from now on. */
    handed?: Kept;
}

/** What there is to note of a website that came with its key: its owner has the private page already, and this computer has no link to that. */
const notedAs = (site: string, key: string, dir: string, endpoint: string): Kept => ({ site, ownerUrl: "", key: markOf(key), siteKey: key, folder: dir, ...(endpoint === DEFAULT_ENDPOINT ? {} : { endpoint }) });

/** Whether the folder that a website was noted for is gone. One without a Worker may be that of a website that has the plugin in its own code: only where the note says that the key is for a Worker is that one gone as well. */
const isFolderGone = (one: Kept): boolean => one.folder !== undefined && (isBehindWorker(one) ? !holdsWorker(one.folder) : !exists(one.folder));
/** Whether a website may be one of a Worker's under another name. Older installers did not write down whose folder it was that they set up. */
const mayBeWorkers = (one: Kept): boolean => isBehindWorker(one) || (one.siteKey !== undefined && isFolderGone(one));

/**
 * Finds the websites that the Worker in a folder stands in front of. Nothing in that folder says which ones those are, and the line to paste has to hold the keys of all of them: one too many does no harm
 * in it, and one that is missing leaves a website open. This computer has noted them, together with where that folder is. Besides those
 *  - the key of one may be in the folder's settings, and nobody here has noted whose it is: it came with the folder, or from that website's private page;
 *  - somebody may name one that was noted for another folder. Where there is no Worker any more, that was this one, under another name or at another place, and all of its websites come along.
 * But a folder may be a copy, made for somebody else's website. Whatever a Worker in another folder stands in front of stays with that one, unless it is named here.
 * Only init and update write any of it down. Whoever asks how a website is (check) may do that in another Worker's folder, while its own is on a disk that is not there.
 */
async function notedFor(options: Options, around: Surroundings, dir: string, project: Project): Promise<Noted> {
    const all = kept(around).filter(({ siteKey }) => siteKey !== undefined);
    const { key, endpoint } = findKey(dir, project, around);
    /** Whether this is to change anything, or only asks. */
    const isToNote = !options.dryRun && (options.command === "init" || options.command === "update");
    // Whoever takes one out names it, and brings none along.
    const names = [options.site, ...options.others].filter((one) => one !== "" && options.command !== "remove");
    const hasKey = ({ siteKey }: Kept) => siteKey === key;
    const isLost = (one: Kept) => one.folder === undefined || isFolderGone(one);
    const asNew = (site: string, its: string, service: string): Kept => ({ ...notedAs(site, its, dir, service), isForWorker: true });
    /** The website of a key that nobody here has noted. A key is shown to nobody but the service that it is for. */
    const whose = async (its: string, service: string): Promise<Kept | undefined> => {
        const site = options.dryRun ? undefined : await addressBy(around.fetch, service, its).catch(() => undefined);
        return site === undefined ? undefined : asNew(site, its, service);
    };

    const noted = all.filter((one) => isNotedFor(one, dir));
    // Where it is the only one, and stays that, whose it is makes no difference.
    const hasMore = names.length > 0 || noted.length > 0 || options.key !== "";
    const unknown = key !== "" && !all.some(hasKey) && hasMore ? await whose(key, serviceFor(endpoint)) : undefined;
    const here = [...noted, ...(unknown === undefined ? [] : [unknown])];
    const away = all.filter((one) => !here.includes(one));
    // Of several whose folder is there none goes with another Worker: the line for that one has to stay whole.
    const able = away.filter((one) => (one.isOneOfMany === true ? isLost(one) : mayBeWorkers(one) || hasKey(one)));
    const meant = able.filter((one) => hasKey(one) && isLost(one));
    for (const typed of able.length === 0 ? [] : names) {
        const one = (await meantBy(typed, here, options, around)) === undefined ? await meantBy(typed, able, options, around) : undefined;
        meant.push(...(one === undefined ? [] : [one]));
    }
    const gone = new Set(meant.filter(isLost).flatMap(({ folder }) => folder ?? []));
    const come = away.filter((one) => meant.includes(one) || (one.isOneOfMany === true && one.folder !== undefined && gone.has(one.folder)));
    // Where nobody can say whose a key is, whoever hands it over has.
    const service = serviceFor(options.endpoint || endpoint);
    const said = names.length === 0 ? undefined : asNew(/^https?:/i.test(names[0]) ? names[0] : `https://${names[0]}`, options.key, service);
    const handed = options.key === "" ? undefined : (all.find(({ siteKey }) => siteKey === options.key) ?? (await whose(options.key, service)) ?? said);

    // What was noted last comes first, and so does a key that is handed over: its website may have had another one here.
    const those = [...(handed === undefined ? [] : [handed]), ...[...all, ...here.slice(noted.length)].filter((one) => one.key !== handed?.key && (here.includes(one) || come.includes(one)))];
    const isIts = (one: Kept) => one === handed || one.isOneOfMany === true || hasKey(one) || come.includes(one);
    const its = those.filter((one, nth) => isIts(one) && !those.slice(0, nth).some((newer) => isIts(newer) && isSameSite(one.site, newer.site)));
    const earlier = those.filter((one) => !its.includes(one));

    if (isToNote) {
        /** What a website is noted as from now on. */
        const asNow = (one: Kept): Partial<Kept> => {
            if (handed !== undefined && earlier.includes(one) && isSameSite(one.site, handed.site)) {
                return { folder: undefined, isForWorker: undefined, isOneOfMany: undefined };
            }
            const isHere = here.includes(one) || (come.includes(one) && isLost(one));
            return isHere ? { folder: dir, ...(hasKey(one) || come.includes(one) ? { isForWorker: true } : {}) } : {};
        };
        const news = all.map((one): [Kept, Partial<Kept>] => [one, asNow(one)]);
        renew(around, news.filter(([one, what]) => Object.entries(what).some(([name, value]) => one[name as keyof Kept] !== value)));
        if (unknown !== undefined) {
            keep(around, unknown);
        }
        if (handed !== undefined) {
            keep(around, { ...handed, folder: dir, isForWorker: true, isOneOfMany: its.length > 1 ? true : undefined });
        }
    }
    const back = come.filter(isLost);
    if (back.length > 0 && (isToNote || options.dryRun)) {
        around.out(`This Worker goes on with ${inWords([...back].reverse(), 10)}: this computer knows ${noun(back, "it", "them")} from ${gone.size === 0 ? "before" : `${[...gone].join(" and ")}, where there is no Worker any more`}.`);
    }
    const asHere = (some: Kept[]) => [...some].reverse().map((one) => ({ ...one, folder: dir }));
    return { its: asHere(its), earlier: asHere(earlier), handed };
}

/**
 * Stops where a website is to be signed up that this computer knows from a Worker in another folder. With a second key it would begin from nothing, and its owner would go on looking at the page of the first,
 * where nobody is caught any more. One that is alone behind its Worker goes on with its key wherever it is named (notedFor): that only gets here where its name is the answer to a question.
 */
async function throwIfElsewhere(around: Surroundings, dir: string, news: string[], dryRun = false): Promise<void> {
    const those = kept(around).filter((one) => mayBeWorkers(one) && !isNotedFor(one, dir) && news.some((at) => isSameSite(at, one.site)));
    const off = dryRun ? new Set<string>() : await takenOff(around, those);
    const there = those.filter(({ key }) => !off.has(key)).reverse();
    if (there.length === 0) {
        return;
    }
    const several = there.filter(({ isOneOfMany }) => isOneOfMany === true);
    const folders = [...new Set(several.flatMap(({ folder }) => (folder !== undefined && holdsWorker(folder) ? [folder] : [])))];
    const [is, it] = [`${inWords(there, 10)} ${noun(there, "is", "are")} signed up already on this computer`, noun(there, "it", "them")];
    const how =
        several.length === 0
            ? `another folder. If this Worker was in that one, name ${it}, and it goes on with the key it has:\n${linesNaming(there)}\n`
            : folders.length === 0
              ? `a Worker whose folder is gone. If that was this one, name ${it}, and it goes on with all of its websites:\n${linesNaming(there)}\n`
              : `the Worker in ${folders.join(" and ")}. What you paste into that one has to hold all its keys at once, so run this line there. To have ${it} behind this one instead, remove ${it} on ${noun(there, "its page", "their pages")} first: then ${noun(there, "it gets a new key", "they get new keys")} here. `;
    throw new Error(`${is}, for ${how}Nothing was changed, and nobody was signed up.`);
}

/**
 * How to go on with the websites of a Worker whose folder is gone, for whoever is in the folder of one that this computer knows nothing of: it may be the same. "" where there is none. start is what each of
 * the lines to run begins with.
 */
function perhapsMoved(around: Surroundings, start = "  "): string {
    const lost = kept(around).filter((one) => isBehindWorker(one) && isFolderGone(one)).reverse();
    // More than the latest ones only confuse.
    const lines = [...new Set(lost.map(({ folder }) => folder))].slice(-3).map((from) => {
        const [first, ...others] = lost.filter(({ folder }) => folder === from);
        return `\n${start}${RUN} ${inShort(first.site)}   (${others.length === 0 ? "" : `with ${inWords(others)}, `}in ${from} until now)`;
    });
    return lines.length === 0 ? "" : `Was this Worker in another folder until now? Then name one of its websites, and it goes on with all of them:${lines.join("")}`;
}
/** The same for whoever is about to paste a first key into it: that takes the place of all that it has. */
function takesThePlace(around: Surroundings): string {
    const moved = perhapsMoved(around, "       ");
    return moved === "" ? "" : `\n     That takes the place of every key it has now. ${moved}`;
}
/** What is said where somebody wants to go on with a website in a folder that nothing is known of. */
function noKeyIn(around: Surroundings, dir: string, project: Project): string {
    const moved = isWorker(project, dir) ? perhapsMoved(around) : "";
    return `No site key was found in this folder. ${moved === "" ? "Set" : `${moved}\nOtherwise set`} the website up first`;
}

/**
 * Signs up several websites that one Worker stands in front of, and says how it is given all their keys at once (keysOfMany). Each is a website of its own at the
 * service, with its own key and its own page. Nothing in the folder is edited: a Worker is put together by hand. Those from before keep their keys, whether they
 * are named again or not: the line has to have all of them, because it takes the place of the one from before (notedFor).
 */
async function initMany(options: Options, around: Surroundings, dir: string, project: Project, helps: Helped[], { its, earlier, handed }: Noted): Promise<number> {
    const work: Work = { options, around, dir, project, changes: changesIn(dir, options.dryRun), tell: options.dryRun ? () => undefined : around.out, left: [], number: "", helps };
    const { tell, left } = work;
    const noted = [...its, ...earlier];
    const listsBefore = new Set(noted.map(({ list }) => list));
    // They go by their addresses from here on, and one may have another by now than when it was signed up.
    const before = options.dryRun ? noted : await upToDate(around, noted);
    const many = before.slice(0, its.length);
    /** The only one that it stood in front of until now. */
    const only = its.length === (handed === undefined ? 1 : 2) ? many.find(({ key }) => key !== handed?.key) : undefined;
    let endpoint = (options.endpoint || (many.length > 0 ? serviceOf(many[0]) : DEFAULT_ENDPOINT)).replace(/\/+$/, "");
    let spec = options.package || specAt(endpoint);
    tell(seenAs(work));
    if (new Set([...many.map(({ site }) => site), options.site, ...options.others]).size > MOST_AT_ONE_WORKER) {
        throw new Error(`One Worker takes the keys of ${MOST_AT_ONE_WORKER} websites at the most. Make another Worker, in a folder of its own, for the others.`);
    }
    // Whoever types shop.com means www.shop.com where that is what it sends its visitors on to.
    const named: string[] = [];
    for (const typed of [options.site, ...options.others].filter((one) => one !== "")) {
        if (options.dryRun) {
            named.push(typed);
            continue;
        }
        const own = (await ownAddress(typed, around)).trim();
        const known = await meantBy(own, before, options, around);
        const at = await whereItIs(known?.site ?? own, known === undefined ? work : { around, tell: () => undefined });
        named.push(known?.site ?? at);
        if (known !== undefined && hostOf(at) !== hostOf(known.site)) {
            // The plugin goes by the name that visitors ask for. At the service its owner has to say that it is another one now.
            left.push(`${inShort(known.site)} sends its visitors on to ${inShort(at)} by now. Open its page, press "Use ${inShort(at)}" there, and run this line again:\n       ${RUN} open ${inShort(known.site)}`);
        }
    }
    if (named.length === 0) {
        await throwIfNotMeant(options, around, many);
    }
    const isNamed = ({ site }: Pick<Kept, "site">) => named.some((one) => isSameSite(one, site));
    const sites: OneOfMany[] = [];
    /** Those of them that were signed up just now. */
    const fresh: OneOfMany[] = [];
    let watching = 0;
    /** Those that the service does not have any more. */
    const lost = options.dryRun ? new Set<string>() : await takenOff(around, before.filter((one) => isNamed(one) || many.includes(one)));
    // A new one goes on the list of another that is named in the same line. Where there is none, its owner is asked.
    const theirs = before.filter((one) => isNamed(one) && !lost.has(one.key));
    const news = named.filter((at) => !theirs.some(({ site }) => isSameSite(at, site)));
    await throwIfElsewhere(around, dir, news, options.dryRun);
    const place = placeIn(options) ?? (options.dryRun || news.length === 0 ? { onto: null } : await placeForNew(around, dir, endpoint, news, theirs));
    // Several that are not to be where the others are have a list of their own.
    const itsPlace: Place = place.isUnwanted === true && news.length > 1 ? { onto: null } : place;
    throwIfThere(itsPlace.onto, news, isSameSite, true);
    try {
        for (const at of [...many.map(({ site }) => site), ...named]) {
            if (sites.some(({ site }) => isSameSite(at, site))) {
                continue;
            }
            const known = before.find(({ site }) => isSameSite(at, site));
            const wasTakenOff = known !== undefined && lost.has(known.key);
            if (wasTakenOff && !isNamed(known)) {
                // Its owner may have done that on its page, and named another one here, or none.
                tell(`${inShort(known.site)} was taken off the service, and is left out. To sign it up once more, name it: ${RUN} ${inShort(known.site)}`);
                continue;
            }
            if (known?.siteKey !== undefined && !wasTakenOff) {
                sites.push({ site: known.site, ownerUrl: known.ownerUrl, siteKey: known.siteKey });
                if (known.isOneOfMany !== true && !options.dryRun) {
                    renew(around, [[known, { isOneOfMany: true, folder: dir }]]);
                }
                // That address may have been a mistake, or this folder a copy from another computer.
                tell(`${inShort(known.site)} is signed up already, and keeps its key.${known === only && !isNamed(known) ? ` If it isn't behind this Worker, take it out of the line: ${RUN} remove ${inShort(known.site)}` : ""}`);
            } else if (options.dryRun) {
                sites.push({ site: at, ownerUrl: "", siteKey: NO_KEY });
            } else {
                if (known !== undefined) {
                    tell(signsUpAnew(known));
                }
                const signed = await signUp({ around, dir, tell: () => undefined, helps, isOneOfMany: true, place: itsPlace }, endpoint, at);
                if (known !== undefined) {
                    forget(around, known);
                }
                fresh.push({ site: signed.enrolled.site, ownerUrl: signed.ownerUrl, siteKey: signed.key });
                sites.push(...fresh.slice(-1));
                spec = options.package || (signed.endpoint === DEFAULT_ENDPOINT ? specAt(DEFAULT_ENDPOINT) : signed.enrolled.package) || spec;
                endpoint = signed.endpoint;
                watching += signed.enrolled.onlyWatches === true ? 1 : 0;
                tell(`Signed up ${inShort(signed.enrolled.site)}.`);
            }
        }
    } catch (error) {
        if (sites.some(({ ownerUrl }) => ownerUrl !== "")) {
            around.out(`\nThese are signed up${areKept(around, sites) ? ", and keep their keys when you run the same line again" : ". Their links are only told once: save them now"}:\n${listed(sites)}`);
        }
        throw error;
    }
    if (sites.length === 0) {
        throw new Error(`None of this Worker's websites is at the service any more. To sign them up once more, name them:\n${linesNaming(many)}`);
    }
    if (watching > 0) {
        tell(`${watching === 1 ? "It only watches" : "They only watch"} at first, as you chose on the page for all your websites.`);
    }
    if (place.says !== undefined) {
        tell(place.says);
    }
    const asKept = ({ site, ownerUrl, siteKey }: OneOfMany): Kept => keptBy(around, siteKey) ?? { site, ownerUrl, key: markOf(siteKey), siteKey, endpoint };
    const justNamed = new Set(sites.filter((one) => isNamed(one) || fresh.includes(one)).map(({ siteKey }) => markOf(siteKey)));
    /** The list that they are on by now: the one that somebody has named, or one that they get together (lists.ts). Onto a named one go those that are named with it. Where none is, their owner has said that all of them are meant. */
    const gathered = options.dryRun
        ? null
        : options.onto !== undefined
          ? await putOn(around, options.onto, sites.filter((one) => !fresh.includes(one) && (named.length === 0 || isNamed(one))).map(asKept))
          : await gather(around, (place.isUnwanted === true ? fresh : sites).map(asKept), { isJustNamed: ({ key }) => options.command === "init" && justNamed.has(key), isUnanswered: place.isUnanswered, isTold: place.says !== undefined });
    keepOneOf(work, endpoint, sites);
    const cameFrom = await putIn(work, endpoint, spec, installedVersion(dir, PACKAGE));
    const deploys = "Deploy your Worker: npx wrangler deploy";
    if (options.command === "update" && fresh.length === 0) {
        left.push(deploys);
    } else {
        const names = sites.map(nameOf);
        left.push(
            `Put the plugin into your Worker's file. A Worker that only stands in front of your websites is this line alone:\n${underAStep(`export { default } from "${PACKAGE}/cloudflare";`)}\n     Where your Worker is the website itself, leave its code as it is, and put the plugin around its answers, in place of export default app:\n${underAStep(AROUND_THE_APP)}\n     Then put this into its settings, in wrangler.jsonc:\n       "compatibility_flags": ["nodejs_compat"]`,
            deploys,
            `${keysToPaste(sites)}${only !== undefined && sites.some(({ siteKey }) => siteKey === only.siteKey) ? forItsNameOnly(only) : ""}${endpoint === DEFAULT_ENDPOINT ? "" : `\n     And set ${ENDPOINT_NAME} to ${endpoint}, as a variable of the Worker.`}${noted.length === 0 ? takesThePlace(around) : ""}`,
            `In Cloudflare's dashboard, under Workers Routes, send your websites to this Worker: ${names.map((name) => `${name}/*`).join(", ")}\n     Choose "Fail open" there. On the free plan a Worker answers 100,000 requests a day, and after that your visitors get your websites without the plugin. Otherwise they'd get an error.`,
        );
    }
    if (options.dryRun) {
        return sayDry(around, work.changes, left);
    }
    /** The page that these are on. That of others from this folder is not theirs, where the new ones were to have pages of their own. */
    const together = gathered !== null && fresh.length > 0 && notOn(gathered, fresh).length === fresh.length ? null : gathered;
    const isOpening = together !== null && fresh.length > 0 && around.isWatched;
    if (options.command === "update" && !around.isWatched) {
        // Nobody looks on, so it goes into some log, and a private link has no place there.
        around.out(`\nTo open their private pages from the computer that they were set up on: ${runFrom(spec)} open`);
    } else {
        // Whoever names some hears of those. The others may be another client's.
        const meant = named.length === 0 ? sites : sites.filter(({ siteKey }) => justNamed.has(markOf(siteKey)));
        const isTold = together !== null && (options.onto !== undefined || listsBefore.has(listPage(together.list)));
        sayPagesOf(around, together === null && fresh.length > 0 ? fresh : meant, { together, fresh, run: runFrom(spec), isOpening, isTold });
    }
    if (isOpening) {
        around.browse(listPage(together.list));
    }
    around.out("");
    sayLeft(around, left);
    around.out(`\nWhether they are connected: ${runFrom(spec)} check`);
    return cameFrom === null ? 1 : 0;
}

/** A key in the settings of a Worker's folder says which Worker that is. So it has to be the key of one of its websites. */
function keepOneOf(work: Work, endpoint: string, sites: Pick<Kept, "siteKey">[]) {
    const { key, remembered } = findKey(work.dir, work.project, work.around);
    if (key !== "" && remembered === undefined && !sites.some(({ siteKey }) => siteKey === key)) {
        saveKey(work, endpoint, sites[0].siteKey ?? "");
    }
}

/**
 * Takes one of several websites out of what the Worker in a folder stands in front of, and says the line without it. It keeps its key and its page: it may go behind another Worker, or come back once it is
 * named. Null where it is the only one that is left: then the plugin is to go out of that folder.
 */
async function removeOne(options: Options, around: Surroundings, dir: string, project: Project, all: Kept[]): Promise<number | null> {
    const now = options.dryRun ? all : await upToDate(around, all);
    const one = await meantBy(options.site, now, options, around);
    if (one === undefined) {
        throw new Error(`${isNoneOf(options.site, now)} Nothing was changed.`);
    }
    const others = now.filter((other) => other !== one);
    const off = options.dryRun ? new Set<string>() : await takenOff(around, others);
    const sites = others.filter(({ key }) => !off.has(key));
    if (sites.length === 0) {
        return null;
    }
    const work: Work = { options, around, dir, project, changes: changesIn(dir, options.dryRun), tell: options.dryRun ? () => undefined : around.out, left: [], number: "", helps: [] };
    const { left } = work;
    left.push(keysToPaste(sites), `In Cloudflare's dashboard, under Workers Routes, take ${nameOf(one)}/* away from this Worker.`);
    if (!options.dryRun) {
        // It may have had another key here before.
        const its = kept(around).filter((other) => other.key === one.key || (isNotedFor(other, dir) && isSameSite(other.site, one.site)));
        renew(around, its.map((each) => [each, { folder: undefined, isForWorker: true, isOneOfMany: undefined }]));
    }
    keepOneOf(work, serviceOf(sites[0]), sites);
    if (options.dryRun) {
        return sayDry(around, work.changes, left);
    }
    around.out(`${inShort(one.site)} is none of this Worker's websites any more. It keeps its key and its private page.\n`);
    sayLeft(around, left);
    return 0;
}

/** What somebody is told who asks how a website is that has no private page. */
const GUARDS_BY_ITSELF = "This website guards by itself. Nothing is sent to us, so there is nothing to ask us either.";
/** The same, right after it was set up. */
const NOBODY_ELSE = "Nobody was signed up, and your website never sends anything to us or to anybody else. So there is no made-up company, no private page and no alerts.";
/** What goes on after either of them: where its owner sees who was locked out. */
const IN_ITS_LOG = " Who was locked out, and why, stands in your website's own log.";
const IN_PHPS_LOG = " Who was locked out, and why, stands in PHP's error log.";
/** The web server that runs PHP tells it who comes. With that in mind nobody is asked to say what stands in front: most would name that server, and then any visitor could write down who they are. */
const FRONT_IN_PHP = " If something else stands in front of your web server, such as a load balancer, that log says with the first visitor what to set.";
/** Where many copies of a website run, each has to know whom another locked out. */
/** The same word with a text behind it that nobody can guess, for a website of which many copies run. It is made here, so that nobody has to think of one. */
const withText = (): string => `alone:${randomBytes(16).toString("hex")}`;
/** Where the word stands in no file of the website's: somebody put the plugin in by hand, or starts it by hand. */
const SAY_IT_THERE = `Where your website runs, set this. Without it nothing changes, because the plugin was put in by hand here:\n       ${KEY_NAME}=alone`;
/** What is set comes before what stands in the code. */
const TAKE_THE_WORD_OUT = `If you set ${KEY_NAME}=alone where your website runs, take it out there. As long as it is set, it guards by itself.`;
/** With the maze service that is found out from outside. Here nobody does, and without it all visitors look like one. */
const saysWhatIsInFront = (isNext = false): string =>
    `Say what stands in front of your website. Set this where it runs if it is nginx, Caddy, Traefik, a load balancer, or a host like Railway or Render (2 if there are two of them):\n       CANTIC_TRUST_PROXY=1\n     ${isNext ? "If nothing does, put one of them there: Next.js itself does not tell the plugin who comes." : "If nothing does, set it to 0."} Not sure? Set it to 1. As long as the plugin cannot tell your visitors apart it locks out nobody, and your log says what to change.`;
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
    around.out(`\n${isNew ? NOBODY_ELSE + IN_ITS_LOG : "It goes on guarding by itself, as before."}\n\nTo take it all out again: ${runFrom(spec)} remove\n`);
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
            : `\nStopped: the package could not be installed, so your website's code was left as it was. What ${project.manager} said is above.\nDoes it say that this version is too new, or quarantined? Some package managers wait a day or longer with anything new. Then run this again tomorrow.\n`) +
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
        left.push(
            `Give your Worker its key. Run this in its folder:\n       npx wrangler secret put ${KEY_NAME}\n     and paste this when it asks:\n       ${key}${endpoint !== DEFAULT_ENDPOINT ? `\n     And set ${ENDPOINT_NAME} to ${endpoint}, as a variable of the Worker.` : ""}${ownerUrl === "" ? "" : takesThePlace(around)}`,
        );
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
        const isForWorker = isWorker(project, dir);
        if (result?.site !== undefined && (work.number !== "" || isForWorker) && !kept(around).some((one) => one.key === markOf(key))) {
            // It came with the key, from the private page: asking how the website is works from this computer as well then. And a Worker may get a second website.
            keep(around, { ...notedAs(result.site, key, dir, endpoint), ...(isForWorker ? { isForWorker } : {}) });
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

/** Says what remove has done in a folder, or would do. */
function sayTakenOut({ dryRun }: Options, around: Surroundings, changes: Changes) {
    if (changes.shown().length > 0) {
        around.out(`${dryRun ? "This is all that would change in this folder:" : "Taken out of this folder:"}\n\n${changes.shown().map((line) => `  ${line}`).join("\n")}\n`);
    }
}

function sayLeft(around: Surroundings, left: string[]) {
    around.out(left.length === 1 ? "ONE STEP LEFT:" : `${left.length} STEPS LEFT:`);
    left.forEach((step, index) => around.out(`  ${index + 1}. ${step}`));
}

/** A Worker's file as people are told to make it where it only stands in front of a website: this line alone. */
const ONLY_IN_FRONT = /^\s*export\s*\{\s*default\s*\}\s*from\s*["']@cantic\/maze\/cloudflare["']\s*;?\s*$/;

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
    const isForWorker = isWorker(project, dir);
    const isOnlyInFront = byHand.length === 1 && ONLY_IN_FRONT.test(codeOf(says(byHand[0])));
    const lines = byHand.filter((file) => ![inFront, ours, changed].some((known) => known.includes(file)));
    if (lines.length > 0 && !isOnlyInFront) {
        left.push(`${lines.join(", ")} still ${lines.length === 1 ? "names" : "name"} ${PACKAGE}, in lines of your own. Take those out.`);
    }
    if (project.installed) {
        const command = `${project.manager} ${project.manager === "npm" ? "uninstall" : "remove"} ${PACKAGE}`;
        const [program, ...args] = command.split(" ");
        if (options.install && byHand.length === 0 && (options.dryRun || managed(project, () => around.run(program, args, project.packageDir, true)) === true)) {
            changes.note(packageChange(project, dir, command));
        } else if (!isOnlyInFront) {
            left.push(`Take the package out: ${command}`);
        }
    }
    /** The websites that this folder was set up for. One Worker may stand in front of several. */
    const its = kept(around)
        .filter((one) => (key !== "" && one.key === markOf(key)) || (isForWorker && isBehindWorker(one) && isNotedFor(one, dir)))
        .reverse();
    if (changes.shown().length === 0 && !project.installed && byHand.length === 0 && !(isForWorker && its.length > 0)) {
        around.out("There is nothing of the plugin in this folder.");
        return 0;
    }
    if (isOnlyInFront) {
        const routes = its.length > 1 ? "open each of these websites and then Workers Routes. Delete their routes to this Worker." : "open your website and then Workers Routes. Delete the route to this Worker.";
        left.push(`In Cloudflare's dashboard, ${routes} From that moment everything is as it was before.`, "Delete the Worker: npx wrangler delete");
    } else if (isForWorker) {
        left.push("Deploy your Worker: npx wrangler deploy", `Take its key away: npx wrangler secret delete ${KEY_NAME}`);
    } else {
        left.push(...(had ? [`Take ${KEY_NAME} out where your website is hosted, if you put it there.`] : []), "Deploy your website, the way you always do.");
    }
    sayTakenOut(options, around, changes);
    sayLeft(around, left);
    if (isForWorker && !isOnlyInFront) {
        around.out("\nIf it only stands in front of your website, do this instead: delete its route in Cloudflare's dashboard, under Workers Routes, and then the Worker: npx wrangler delete");
    }
    if (!options.dryRun) {
        // From now on nothing here belongs to them.
        renew(around, its.filter((one) => isNotedFor(one, dir)).map((one) => [one, { folder: undefined, ...(isForWorker ? { isForWorker, isOneOfMany: undefined } : {}) }]));
    }
    const pages = its.filter(({ ownerUrl }) => ownerUrl !== "");
    around.out(
        (number === ALONE ? "" : `\nWhat the service keeps of ${its.length > 1 ? "these websites you delete on their private pages" : "this website you delete on your private page"}, under Settings.`) +
            (pages.length === 0 ? "" : ` ${noun(pages, "The link to it stays", "The links to them stay")} on this computer, in ${keptFile(around)}:\n${pages.map(({ site }) => `  ${RUN} open ${inShort(site)}`).join("\n")}`) +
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
        machine: process.platform === "linux" ? (await import("./machine.js")).thisMachine() : undefined,
        keyBeside: process.env.MAZE_KEY,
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
            // Whoever presses Ctrl+C wants it to end, and not to go on without their answer.
            prompt.once("SIGINT", () => {
                prompt.close();
                process.stdout.write("\n");
                process.exit(130);
            });
            // Ctrl+D closes it, and so does the end of what comes in. The question would then never be over.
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
