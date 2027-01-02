// Puts the plugin for PHP into the folder of a website that runs on PHP: its files, and the one line that loads them before everything else.
//
// On a server a website does that itself, with the one file that its owner uploads there (php/setup). But one that is kept in Git, or is built into a container, is
// made anew from its folder with every deployment, and what was only uploaded is gone. There it goes into the folder. The line is the same, and so are its places
// (php/cantic-maze/lib/Setup.php): each of the two takes out what the other one put in. Both are held to php/test/websites.json.

import { createHash, randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { inflateRawSync } from "node:zlib";

import { requiredBy, withoutAgain, writesFirstPage } from "./composer.js";
import { instructionsOf, listIn } from "./dockerfile.js";
import { exists, read } from "./folders.js";
import { isSigned } from "./rules.js";

/** A website in PHP, as far as its folder says. All files are named from there. */
export interface Php {
    /** What it is made with, by the name that its owner knows, and "PHP" where that is nothing we know. */
    system: string;
    /** The folder that visitors see, the one with its first page. "" where that is the website's own. */
    seen: string;
    /** The files that everything goes through. One that is not there is made. Empty where none was found. */
    places: string[];
    /** The folder the plugin lies in, or goes into. */
    folder: string;
    isThere: boolean;
}

/** What the folder is called that visitors see, where it is not the website's own. */
const SEEN = ["public", "web", "webroot", "pub", "docroot", "htdocs", "httpdocs", "public_html", "www", "wwwroot", "html"];
/** Where nobody can ask for it, the plugin's folder is called by its name. In the one that visitors see it has some letters more, which nobody can guess. */
const FOLDER = /^cantic-maze(?:-[0-9a-f]{12})?$/;

const under = (folder: string, file: string): string => path.posix.join(folder, file);
const foldersIn = (dir: string): string[] => {
    try {
        return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    } catch {
        return [];
    }
};

/** What a website is made with, and the files that everything goes through there, where that is a system with a place of its own for it. seen is the folder with its first page. */
function systemIn(seen: string): Pick<Php, "system" | "places"> | null {
    const has = (...names: string[]) => names.every((name) => exists(path.join(seen, name)));
    const says = (name: string, word: string) => (read(path.join(seen, name)) ?? "").includes(word);
    if (says("config/config.inc.php", "defines_custom.inc.php")) {
        return { system: "PrestaShop", places: ["config/defines_custom.inc.php"] };
    }
    if (has("includes/framework.php", "administrator/index.php")) {
        return { system: "Joomla", places: ["defines.php", "administrator/defines.php", ...(has("api/index.php") ? ["api/defines.php"] : [])] };
    }
    if (has("config.php", "catalog/controller", "system")) {
        // In a folder below there may be another shop, with its own. The back office of this one names what visitors see, or says as this one does where that is.
        const its = (file: string, name: string) => new RegExp(`define\\(\\s*['"]${name}['"]\\s*,\\s*([^\\n]+?)\\s*\\)\\s*;`).exec(read(path.join(seen, file)) ?? "")?.[1];
        const shop = its("config.php", "DIR_APPLICATION");
        const isOffice = (file: string) => says(file, "HTTP_CATALOG") || (shop !== undefined && its(file, "DIR_CATALOG") === shop);
        const places = ["config.php", ...foldersIn(seen).sort().map((folder) => under(folder, "config.php")).filter(isOffice)].filter((file) => says(file, "DIR_APPLICATION"));
        if (places.length > 0) {
            return { system: "OpenCart", places };
        }
    }
    if (has("lib/moodlelib.php")) {
        const places = ["config.php", "../config.php"].filter((file) => has(file)).slice(0, 1);
        if (places.length > 0) {
            return { system: "Moodle", places };
        }
    }
    if (has("config.php", "common.php", "viewtopic.php")) {
        return { system: "phpBB", places: ["config.php"] };
    }
    if (has("LocalSettings.php", "load.php")) {
        return { system: "MediaWiki", places: ["LocalSettings.php"] };
    }
    if (has("includes/bootstrap.inc", "sites/default/settings.php")) {
        return { system: "Drupal 7", places: ["sites/default/settings.php"] };
    }
    return null;
}

/** What a folder of the website's own code is made with, for its owner to see that it is the right one. */
function madeWith(dir: string, seen: string): string {
    const named = [
        [path.join(seen, "core/lib/Drupal.php"), "Drupal"],
        [path.join(dir, "artisan"), "Laravel"],
        [path.join(dir, "bin/magento"), "Magento"],
        [path.join(dir, "bin/console"), "Symfony"],
        [path.join(dir, "bin/cake"), "CakePHP"],
        [path.join(dir, "spark"), "CodeIgniter"],
    ];
    return named.find(([file]) => exists(file))?.[1] ?? "PHP";
}

/** Whether a website in PHP is a WordPress. That takes the plugin like any other of its plugins, and there it knows who is signed in. */
export const isWordPress = (dir: string): boolean =>
    ["", ...SEEN].some((folder) => ["wp-config.php", "wp-load.php", "wp-content"].some((name) => exists(path.join(dir, folder, name))) || (read(path.join(dir, folder, "index.php")) ?? "").includes("wp-blog-header.php"));

/** The plugin's folders in a website, where it or the installer puts them: at its top, and in the folder that visitors see. */
export const pluginsIn = (dir: string, seen: string): string[] =>
    [...new Set(["", seen])].flatMap((at) => foldersIn(path.join(dir, at)).filter((name) => FOLDER.test(name)).map((name) => under(at, name))).filter((folder) => exists(path.join(dir, folder, "standalone.php")));

/** The plugin's folder that a file has it from, as its address from there on. Undefined where the file loads none, or that is not there. */
function loadedIn(dir: string, file: string): string | undefined {
    const [, , way = ""] = /__DIR__\s*\.\s*(["'])(\/[^"'\r\n]*)\/standalone\.php\1/.exec(read(path.join(dir, file)) ?? "") ?? [];
    const folder = path.posix.join(path.posix.dirname(file), way);
    return FOLDER.test(path.posix.basename(way)) && exists(path.join(dir, folder, "standalone.php")) ? folder : undefined;
}

/** The website in PHP that a folder holds. Null where there is nothing of PHP in it. */
export function phpIn(dir: string): Php | null {
    const seen = ["", ...SEEN].find((folder) => systemIn(path.join(dir, folder)) !== null) ?? SEEN.find((folder) => exists(path.join(dir, folder, "index.php"))) ?? "";
    const known = systemIn(path.join(dir, seen));
    const first = under(seen, "index.php");
    if (known === null && ![first, "index.php", "composer.json", "artisan"].some((name) => exists(path.join(dir, name))) && pluginsIn(dir, "").length === 0) {
        return null;
    }
    // Some hand on from a first page of their own to the one in the folder that visitors see. Where they do not, either of them may be the one that visitors get.
    const front = read(path.join(dir, "index.php"));
    const fronts = [...(exists(path.join(dir, first)) ? [first] : []), ...(seen !== "" && front !== null && !new RegExp(`\\b${seen}['"]?\\s*\\.?[^;]*\\bindex\\.php`).test(front) ? ["index.php"] : [])];
    // What lies above the folder is somebody else's to change.
    const places = known === null ? fronts : known.places.map((place) => under(seen, place)).filter((place) => !place.startsWith(".."));
    // Whoever put it in by hand may have it somewhere else.
    const there = places.map((file) => loadedIn(dir, file)).find((folder) => folder?.startsWith("..") === false) ?? pluginsIn(dir, seen)[0];
    const system = known?.system ?? madeWith(dir, path.join(dir, seen));
    // Outside the folder that visitors see nobody can ask for it. But where the website itself has nothing out there, that may be all that is ever put live. And where
    // the web server may answer by itself for what is not there, it has to be able to ask the plugin (missing.php).
    const isWhole = () => exists(path.join(dir, "composer.json")) || /\.\.\/|\bdirname\s*\(\s*(?:__DIR__|dirname)/.test(read(path.join(dir, first)) ?? "");
    const hidden = `cantic-maze-${randomBytes(6).toString("hex")}`;
    return {
        system,
        seen,
        places,
        folder: there ?? (seen === "" || fronts.length > 1 ? hidden : isWhole() && hearsOfMissing(dir, { system, seen }) ? "cantic-maze" : under(seen, hidden)),
        isThere: there !== undefined,
    };
}

/**
 * The folder above that a website was set up in, where this one is only the part of it that visitors see: its first page has the plugin from up there, and there is
 * all else of it as well, such as what Composer is told. Null where it was not, or where another website lies above that shares its plugin with this one.
 */
export function setUpAbove(dir: string): string | null {
    const folder = (phpIn(dir)?.places ?? []).map((file) => loadedIn(dir, file)).find((one) => one !== undefined);
    const [up = ""] = /^(?:\.\.\/)+/.exec(folder ?? "") ?? [];
    const above = up === "" ? null : phpIn(path.join(dir, up));
    return above !== null && (above.places.length === 0 || path.join(dir, up, above.seen) === path.join(dir)) ? path.join(dir, up) : null;
}

/** What nobody has a website of their own in: what others wrote, what was made of it, and what is tried out with it. */
const NO_WEBSITE = ["node_modules", "vendor", "dist", "build", "out", "coverage", "static", "assets", "tests", "test", "tmp", "cache", "storage", "logs"];

/** The websites in PHP in the folders right below one that is none itself. */
export const phpBelow = (dir: string): string[] =>
    foldersIn(dir).filter((name) => !name.startsWith(".") && !NO_WEBSITE.includes(name) && !FOLDER.test(name) && (isWordPress(path.join(dir, name)) || (phpIn(path.join(dir, name))?.places.length ?? 0) > 0));

/** What keeps a website's code loaded: its first page runs once then, at the start, and not for every visitor. In composer.json, and the words of one line that starts a website. */
const KEEPERS: [required: RegExp, started: RegExp[], name: string][] = [
    [/^laravel\/octane$/, [/\boctane:(?:start|frankenphp|roadrunner|swoole)\b/], "Laravel Octane"],
    [/^runtime\/frankenphp-symfony$/, [/\bFRANKENPHP_CONFIG\b|\bfrankenphp\s+php-server\b/, /\bworker\b/], "a worker of FrankenPHP's"],
    [/^(?:spiral\/roadrunner(?:-http)?|baldinof\/roadrunner-bundle|runtime\/roadrunner-symfony-nyholm)$/, [/\brr\s+serve\b/], "RoadRunner"],
    [/^(?:runtime\/swoole|swoole-bundle\/swoole-bundle)$/, [/\bswoole:server:(?:run|start)\b/], "Swoole"],
];
const STARTS = /^(?:(?:.+\.)?Dockerfile(?:\..+)?|(?:docker-)?compose(?:\..+)?\.ya?ml|Procfile|nixpacks\.toml|railway\.(?:json|toml)|fly\.toml|render\.ya?ml)$/i;

/** The files that start a website, by their lines. What goes on in the next line is one, and remarks are none. */
function startsOf(dir: string): { file: string; lines: string[] }[] {
    const linesOf = (text: string) => text.split(/\r?\n/).filter((line) => !line.trimStart().startsWith("#")).join("\n").replaceAll("\\\n", " ").split("\n");
    return fs.readdirSync(dir).filter((name) => STARTS.test(name)).map((file) => ({ file, lines: linesOf(read(path.join(dir, file)) ?? "") }));
}
/** The first of them that has all of these words in one line. */
const whichSays = (starts: { file: string; lines: string[] }[], words: RegExp[]): string | undefined => starts.find(({ lines }) => lines.some((line) => words.every((word) => word.test(line))))?.file;

const dockerfilesIn = (dir: string): { file: string; all: ReturnType<typeof instructionsOf> }[] =>
    startsOf(dir).filter(({ file }) => /Dockerfile/i.test(file)).map(({ file }) => ({ file, all: instructionsOf(read(path.join(dir, file)) ?? "") }));
/** Whether an instruction of a Dockerfile takes something of the website's folder along: null where it is none that does so at all. */
function takesAlong({ word, said }: { word: string; said: string }, file: string): boolean | null {
    if (!/^(?:COPY|ADD)$/.test(word) || said.includes("--from=")) {
        return null;
    }
    const sources = (listIn(said) ?? said.split(/\s+/)).slice(0, -1).filter((one) => !one.startsWith("--"));
    return sources.some((source) => /^(?:\.\/?|\*)$/.test(source) || `${file}/`.startsWith(`${source.replace(/^\.?\/|\/$/g, "")}/`));
}

/** The Dockerfile that names what it takes along, where the plugin's folder is not in that. */
export const leftOutOf = (dir: string, folder: string): string | undefined =>
    dockerfilesIn(dir).find(({ all }) => {
        const taken = all.map((one) => takesAlong(one, folder)).filter((one) => one !== null);
        return taken.length > 0 && !taken.includes(true);
    })?.file;

/** What a command has Composer do, if that is what it does. */
const saidToComposer = (command: string): string => command.split(/(?:^|[\s/])composer(?:\.phar)?(?=\s)/)[1] ?? "";

/**
 * The file that has Composer install in such a way that the line is not put back into a first page: without running what composer.json says, or where the plugin's
 * folder is not there yet. A page that is in the repository comes along with the line in it, as long as Composer does not write it anew after that.
 */
export function installsWithoutLine(dir: string, folder: string, page: string, isInRepository: boolean): { file: string; isTooEarly: boolean } | undefined {
    for (const { file, all } of dockerfilesIn(dir)) {
        let [isThere, lacks]: [boolean, "" | "scripts" | "folder"] = [false, ""];
        // A container may be made in several stages. Each begins with nothing of the website's in it, or with what another one had.
        const stages = new Map<string, boolean>();
        let stage = "";
        for (const one of all) {
            if (one.word === "FROM") {
                const [, base = "", name = ""] = /^(?:--\S+\s+)*(\S+)(?:\s+as\s+(\S+))?/i.exec(one.said) ?? [];
                [stage, isThere] = [name, stages.get(base) ?? false];
            }
            const [, from] = /--from=(\S+)/.exec(one.said) ?? [];
            isThere ||= from === undefined ? takesAlong(one, folder) === true : stages.get(from) === true;
            stages.set(stage, isThere);
            if (isInRepository && takesAlong(one, page) === true) {
                lacks = "";
            }
            for (const command of one.word === "RUN" ? one.said.split(/&&|\|\||;|(?<!\\)\n/) : []) {
                if (/\s(?:install|update)(?:\s|$)/.test(saidToComposer(command))) {
                    lacks = /\s--no-scripts\b/.test(command) ? "scripts" : isThere ? "" : "folder";
                } else if (isThere && /\bagain\.php\b|\bpost-(?:install|update)-cmd\b/.test(command)) {
                    lacks = "";
                }
            }
        }
        if (lacks !== "") {
            return { file, isTooEarly: lacks === "folder" };
        }
    }
    const file = whichSays(startsOf(dir).filter((one) => !/Dockerfile/i.test(one.file)), [/\bcomposer(?:\.phar)?\s/, /\sinstall\b/, /\s--no-scripts\b/]);
    return file === undefined ? undefined : { file, isTooEarly: false };
}

/** What keeps a website's code loaded where it runs, as far as its folder says, and the file that says so. */
export function keptLoadedBy(dir: string): { name: string; file: string } | null {
    const required = requiredBy(read(path.join(dir, "composer.json")));
    const starts = startsOf(dir);
    for (const [isRequired, isStarted, name] of KEEPERS) {
        const file = whichSays(starts, isStarted) ?? (required.some((one) => isRequired.test(one)) ? "composer.json" : undefined);
        if (file !== undefined) {
            return { name, file };
        }
    }
    return null;
}

/** The host where many copies of a website come and go, as far as its folder says. There the plugin takes no key by itself (lib/Handover.php), so it is set once for all of them. */
export const copiesAt = (dir: string): "Vercel" | "AWS Lambda" | undefined =>
    ["vercel.json", ".vercel"].some((name) => exists(path.join(dir, name))) ? "Vercel" : requiredBy(read(path.join(dir, "composer.json"))).some((name) => name.startsWith("bref/")) ? "AWS Lambda" : undefined;

/** Every file that the line may stand in: also where it was put in by an older installer, or by the website itself. */
export const everyPlace = ({ places }: Php): string[] => [...new Set([...places, "index.php", ...SEEN.map((folder) => under(folder, "index.php"))])];

// ---- The line.

const SAYS = "/* Cantic Maze. To take it out, delete its folder: then this line does nothing. */";
const SAYS_IN_TAGS = "/* Cantic Maze. To take it out, delete its folder: then these three lines do nothing. */";
/** What a file begins with that was not there before. One with nothing else in it goes when the line does. */
export const MADE = "<?php\n// This file was made for the line above. Without that, it can go.\n";
const lineTo = (folder: string): string => `@include __DIR__ . '${folder}/standalone.php'; `;
/** The line that is handed out for putting it in by hand, where the plugin's folder is beside the first page. It is the same, so it goes out like one that was put in here. */
export const LINE_BY_HAND = `${lineTo("/cantic-maze")}${SAYS}`;
/** Where it goes. PHP stops at a declare that has something before it. */
export const PLACE_BY_HAND = 'right after "<?php", and after declare(strict_types=1) if that is there';
/** The one that was handed out before. PHP stops there once the folder is gone. */
const WAS_BY_HAND = "@?(?:require|include)(?:_once)?\\s*\\(?\\s*__DIR__\\s*\\.\\s*(['\"])\\/(?:[\\w.-]+\\/)*cantic-maze(?:-[0-9a-f]{12})?\\/standalone\\.php\\1\\s*\\)?\\s*;";
const IN_A_LINE = new RegExp(`^[ \\t]*${WAS_BY_HAND}[ \\t]*(?:\\r?\\n|$)`, "m");
const IN_TAGS = new RegExp(`^<\\?php\\s+${WAS_BY_HAND}\\s*\\?>[ \\t]*(?:\\r?\\n|$)`);
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const ANY_LINE = escaped(lineTo("%")).replace("%", "[^'\\r\\n]*");
const THE_LINE = new RegExp(`<\\?php\\n${ANY_LINE}${escaped(SAYS_IN_TAGS)}\\n\\?>\\n|${ANY_LINE}${escaped(SAYS)}(?:\\r\\n|\\n| )`, "g");
/** Files that are encoded, or have something behind their code, know how long they are. One more line would break them. */
const SEALED = /ionCube|sg_load|SourceGuardian|Zend Guard|__HALT_COMPILER/i;
export const isSealed = (code: string): boolean => SEALED.test(code);

/** What says nothing between two words of code: spaces, and comments. One in a single line ends with the line, or with PHP. */
const NOTHING = /(?:\s|#(?!\[)(?:(?!\?>)[^\r\n])*|\/\/(?:(?!\?>)[^\r\n])*|\/\*[^]*?\*\/)*/y;
/** What has to stand before all other code: how a file is to be read, and whose names it speaks of. */
const FIRST_OF_ALL = /(declare\s*\([^()]*\)|namespace(?:\s+[\w\\]+)?)\s*([;{])/iy;

/** Where something can be added before all the rest of a file's code. -1 is for a page that does not begin with PHP, and null where that is not certain. */
function beginningOf(code: string): number | null {
    const [tag] = /^<\?php(?:\r\n|\s)/i.exec(code) ?? [];
    if (tag === undefined) {
        return /^<\?(?!=|xml\b)/i.test(code) ? null : -1;
    }
    const after = (pattern: RegExp, from: number): RegExpExecArray | null => {
        pattern.lastIndex = from;
        return pattern.exec(code);
    };
    for (let at = tag.length; ; ) {
        const next = at + (after(NOTHING, at)?.[0].length ?? 0);
        if (after(/(?:declare|namespace)\b(?!\s*\\)/iy, next) === null) {
            return at;
        }
        const [all, said, sign] = after(FIRST_OF_ALL, next) ?? [];
        if (all === undefined) {
            return null;
        }
        const isDeclare = /^declare/i.test(said);
        // What it says goes for what is in the brackets then, and for nothing else.
        if (isDeclare && sign === "{") {
            return at;
        }
        at = next + all.length;
        if (!isDeclare) {
            return at;
        }
    }
}

export const withoutLine = (code: string): string => code.replace(THE_LINE, "");

/** The line as it stands in a file's code, and what it stands behind, for whoever has to put it into the same file somewhere else. */
export function theLineIn(code: string): { line: string; where: string } {
    const [line = ""] = code.match(THE_LINE) ?? [];
    const before = code.slice(0, Math.max(0, code.search(THE_LINE))).trimEnd().split("\n").at(-1) ?? "";
    return { line: line.trimEnd(), where: before === "" ? "at its very top" : `right after "${before.trim()}"` };
}

/**
 * A file's code without the line that was handed out before. It is only taken out where it stands as it was meant to, on a line of its own and in front of all the
 * rest: further down it may be what somebody's condition is about.
 */
export function withoutTheirs(code: string): string {
    const from = beginningOf(code) ?? -1;
    const line = IN_A_LINE.exec(code);
    if (from < 0 || line === null || line.index < from) {
        return code.replace(IN_TAGS, "");
    }
    const before = code.slice(from, line.index);
    NOTHING.lastIndex = 0;
    return NOTHING.exec(before)?.[0] === before ? code.slice(0, line.index) + code.slice(line.index + line[0].length) : code;
}

/** The code of a file with the line in it that loads the plugin from a folder. Null where that is not sure to work. */
export function withLine(file: string, code: string, folder: string): string | null {
    const own = withoutLine(code);
    const at = beginningOf(own);
    if (at === null || isSealed(own)) {
        return null;
    }
    const line = lineTo(`/${path.posix.relative(path.posix.dirname(path.posix.normalize(`/website/${file}`)), `/website/${folder}`)}`);
    if (at === -1) {
        return `<?php\n${line}${SAYS_IN_TAGS}\n?>\n${own}`;
    }
    const [end = ""] = /^\r?\n/.exec(own.slice(at)) ?? [];
    const before = own.slice(0, at) + end;
    // Where something follows in the same line, it goes on behind this one.
    return `${before}${line}${SAYS}${before.endsWith("\n") ? (own.includes("\r\n") ? "\r\n" : "\n") : " "}${own.slice(before.length)}`;
}

/** Where a file is really, if the line would lead nowhere from there: PHP goes by that place. And a file that is a link may be another website's as well, or be made anew with the next installation. */
export function linkedTo(dir: string, file: string, folder: string): string | undefined {
    const at = path.join(dir, file);
    if (fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() === true) {
        return fs.readlinkSync(at);
    }
    const [around, beside] = [file, folder].map((one) => path.posix.dirname(one));
    const [here, there] = [around, beside].map((one) => fs.realpathSync(path.join(dir, one)));
    return path.join(here, path.posix.relative(around, folder)) === path.join(there, path.posix.basename(folder)) ? undefined : here;
}

// ---- What the web server says by itself, where PHP never hears of it.

/**
 * What has the web server hand to the plugin what is not there: put in by the file that is uploaded (Setup.php), where it may stand in a condition, or by hand.
 * The condition goes as a whole or not at all, and one around all of it is the owner's own: Apache answers every page with an error where half of one is left.
 */
const FOR_MISSING = /(^|\r?\n)[ \t]*# Cantic Maze\. [^\n]*\n(?:[ \t]*<If [^\n]*\n[ \t]*ErrorDocument 404 \S+\/missing\.php[ \t]*\r?\n[ \t]*<\/If>|[ \t]*ErrorDocument 404 \S+\/missing\.php)[ \t]*(?:\r?\n|$)/g;
/** The same two lines, for whoever puts them in by hand. page is where the plugin answers for what is not there. */
export const linesForMissing = (page: string): string[] => ["# Cantic Maze. It sees first what is asked for and is not there. To take it out, delete this line and the next.", `ErrorDocument 404 ${page}`];
/** A .htaccess without that. The line before it keeps its end: whatever somebody adds there goes into one of its own. */
const withoutMissing = (text: string): string => text.replace(FOR_MISSING, (_all, end: string, at: number) => (at > 0 && text[at - 1] !== "\n" ? end : ""));

/** The files that a website is made and served with where it runs, by what they say. Remarks are left out. */
const servedWith = (dir: string): { file: string; said: string }[] =>
    filesIn(dir, [], BUILT_WITH).filter((file) => !AT_HOME.test(file)).map((file) => ({ file, said: (read(path.join(dir, file)) ?? "").replace(/^[ \t]*#.*$/gm, "") }));

/** Whether a website has a page at an address of its own. */
const hasPage = (dir: string, seen: string, address: string): boolean => !address.includes("..") && exists(path.join(dir, seen, address.split("?")[0]));

/**
 * What a website's nginx shows for what is not there: a page of the website's own, but for the plugin's. isFree is whether the plugin could answer from there.
 * Without a "=" before the page, or with "=404", nginx says "not found" whatever comes.
 */
const saidByNginx = (dir: string, seen: string): { page: string; isFree: boolean }[] =>
    servedWith(dir)
        .flatMap(({ said }) => [...said.matchAll(/\berror_page\s([^;]*)/g)])
        .flatMap(([, said]) => {
            const words = said.trim().split(/\s+/);
            const page = words.at(-1) ?? "";
            const isOwn = /^\/\S+\.(?:html?|shtml|txt|php)(?:\?\S*)?$/i.test(page) && !/\/missing\.php(?:\?|$)/.test(page) && hasPage(dir, seen, page);
            return words.includes("404") && isOwn ? [{ page, isFree: words.includes("=") || words.includes("=200") }] : [];
        });

/** What a website's .htaccess names for what is not there. The last one counts. It is empty where that says to do as ever, and undefined where it says nothing. */
function saidByApache(dir: string, seen: string): string | undefined {
    const said = [...withoutMissing(read(path.join(dir, seen, ".htaccess")) ?? "").matchAll(/^[ \t]*ErrorDocument[ \t]+404[ \t](.+)$/gim)].at(-1)?.[1].trim();
    return said?.toLowerCase() === "default" ? "" : said;
}

/** What a website shows for what is not there, if it has something of its own for it: what its .htaccess names, or its nginx, or the page that many hosts look for by themselves. */
export const saidOfMissing = (dir: string, seen: string): string | undefined =>
    (saidByApache(dir, seen) ?? [...saidByNginx(dir, seen).map(({ page }) => page), "/404.shtml", "/404.html"].find((page) => hasPage(dir, seen, page))) || undefined;

/** The page in PHP that this is, where the website has one of its own for it, and the web server lets it answer as it likes. With the line in it the plugin hears of all that is not there. */
export function pageForMissing(dir: string, seen: string): string | undefined {
    const page = saidByApache(dir, seen) ?? saidByNginx(dir, seen).find(({ isFree }) => isFree)?.page ?? "";
    const [, file] = /^\/([^?]+\.php)(?:\?|$)/i.exec(page) ?? [];
    return file !== undefined && hasPage(dir, seen, page) ? under(seen, file) : undefined;
}

/** What is made with these works by its first page alone, whatever address somebody asks for. */
const BY_ONE_PAGE = ["Laravel", "Symfony", "Drupal", "Drupal 7", "Magento", "CakePHP", "CodeIgniter"];
/** How a web server is told to hand every address on to PHP that is not there: Apache, Caddy, and hosts that have a file of their own for it. Whoever only adds .php to it ($1.php) says something else. */
const HANDS_ON = [
    /^[ \t]*RewriteRule[ \t]+(?![ \t])(?:!\S+|"?\^?\(?(?:\.[*+]?|\[(?:\^\?|\\s\\S)\]\*)?\)?\/?\??\$?"?)[ \t]+"?(?:%\{[^}\s]*\})?[\w./-]*[\w-]\.php\b/im,
    /^[ \t]*FallbackResource[ \t]+\S+\.php\b/im,
    /^[ \t]*ErrorDocument[ \t]+404[ \t]+\/(?:index|(?:\S+\/)?missing)\.php\b/im,
    /^[ \t]*(?:php_fastcgi|php_server)\b/m,
    /^[ \t]*passthru:\s*["']?\/\S*\.php\b/m,
];
/**
 * The same for nginx, where what is said goes on to the next semicolon. The last word of try_files is what comes where nothing is there. And an error_page needs its "=":
 * without that, or with "=404", it says "not found" whatever PHP answers, and so the plugin is never found there.
 */
const nginxHandsOn = (text: string): boolean =>
    [...text.matchAll(/\b(try_files|error_page)\s([^;]*)/g)].some(([, word, said]) => {
        const [codes, to = ""] = said.split("=", 2);
        return word === "try_files" ? /^["']?[\w./-]*[\w-]\.php\b/.test(said.trimEnd().split(/\s/).at(-1) ?? "") : /\b404\b/.test(codes) && /^(?:200)?\s+\/(?:index|(?:\S+\/)?missing)\.php\b/.test(to);
    });
/** What does so by itself, as it comes: some images for containers, and PHP's own web server. That counts in the files that say what a website runs with once it is live. */
const BY_ITSELF = /\bfrankenphp\b|\b(?:serversideup|trafex|webdevops)\/php\S*nginx\b|["'\s]-S["']?,?\s+["']?(?:0\.0\.0\.0|\[::\]|\$\{?\w+\}?):/;
const RUNS_WITH = /(?:^|\/)(?:[^/]*Dockerfile[^/]*|Procfile|nixpacks\.toml|railway\.toml|fly\.toml|render\.ya?ml)$/i;
/** What a website is worked on with, on somebody's own computer: that says nothing of where it runs. */
const AT_HOME = /^\.(?:ddev|devcontainer|docksal|lando|warden)\b|(?:^|[./_-])(?:dev|development|local)(?:[./_-]|$)/i;

/** Whether a website in PHP hears of what is asked for and is not there, as far as its folder says. */
export function hearsOfMissing(dir: string, { system, seen }: Pick<Php, "system" | "seen">): boolean {
    const isByOnePage = BY_ONE_PAGE.includes(system) || writesFirstPage(read(path.join(dir, "composer.json")) ?? "");
    const isToldTo = (said: string) => HANDS_ON.some((one) => one.test(said));
    return (
        isByOnePage ||
        [".htaccess", under(seen, ".htaccess")].some((file) => isToldTo(read(path.join(dir, file)) ?? "")) ||
        servedWith(dir).some(({ file, said }) => isToldTo(said) || nginxHandsOn(said) || (RUNS_WITH.test(file) && BY_ITSELF.test(said)))
    );
}

// ---- What else in a website's own files names the plugin's folder.

/** What PHP or the web server reads there while the website runs: a line in it that leads to a folder that is gone can stop all of it. */
const READ_LIVE = /(?:^|\/)(?:[^/]*\.(?:php\d?|phtml|inc|module|theme|install|profile|engine|ini)|\.htaccess|composer\.json)$/i;
/** What the website is made with before it runs, and put live. */
const BUILT_WITH = /(?:^|\/)(?:(?:[^/]+\.)?Dockerfile(?:\.[^/]+)?|[^/]+\.(?:ya?ml|conf|nginx|template|toml|sh|mk)|Caddyfile|Procfile|Makefile|Jenkinsfile|package\.json)$/i;

/** The website's own files that are called like this. What others wrote is not looked at, nor a website below that has the plugin itself: folders are those of this one's. */
function filesIn(dir: string, folders: string[], ...called: RegExp[]): string[] {
    const found: string[] = [];
    const all = [""];
    for (const at of all) {
        let entries: fs.Dirent[] = [];
        try {
            entries = fs.readdirSync(path.join(dir, at), { withFileTypes: true });
        } catch {
            // Nobody may look into it.
        }
        const [names, files] = [true, false].map((isFolder) => entries.filter((entry) => (isFolder ? entry.isDirectory() : entry.isFile())).map((entry) => under(at, entry.name)));
        if (at !== "" && names.some((name) => FOLDER.test(path.posix.basename(name)) && !folders.includes(name) && exists(path.join(dir, name, "standalone.php")))) {
            continue;
        }
        found.push(...files.filter((file) => called.some((one) => one.test(file))));
        // The list grows while it is gone through.
        all.push(...names.filter((name) => !/(?:^|\/)(?:node_modules|\.git|cantic-maze(?:-[0-9a-f]{12})?)$/.test(name) && !(name.endsWith("vendor") && exists(path.join(dir, name, "autoload.php")))));
    }
    return found;
}

/** A line of the website's own that names the plugin's folder. */
export interface Named {
    file: string;
    line: number;
    said: string;
    /** Whether it is read while the website runs, and not only when it is made. */
    isLive: boolean;
}

/** One of the website's files without all that was put into it here, or by the file that is uploaded. */
export const withoutOurs = (file: string, text: string): string =>
    path.posix.basename(file) === ".htaccess" ? withoutMissing(text) : path.posix.basename(file) === "composer.json" ? withoutAgain(text) : READ_LIVE.test(file) ? withoutTheirs(withoutLine(text)) : text;

/** The files of the website's that say something of the plugin's folders. */
export const filesNaming = (dir: string, folders: string[]): string[] => filesIn(dir, folders, READ_LIVE, BUILT_WITH).filter((file) => (read(path.join(dir, file)) ?? "").includes("cantic-maze"));

/** The lines of a file that name one of these folders. A remark does nothing, nor does what PHP passes over once the folder is gone, and an address on the internet is no folder. */
export function namedIn(file: string, text: string, folders: string[]): Named[] {
    const names = folders.map((folder) => escaped(path.posix.basename(folder))).join("|") || "cantic-maze(?:-[0-9a-f]{12})?";
    const isNamed = new RegExp(`(?<![\\w-]|vzdr/)(?:${names})(?![\\w-]|\\.zip)`);
    const isRemark = /^\s*(?:\/\/|#(?!\[)|\*|;)/;
    const stops = (line: string) => !isRemark.test(line) && isNamed.test(line.replace(/@include(?:_once)?\b[^;]*/g, ""));
    return text.split("\n").flatMap((line, nth) => (stops(line) ? [{ file, line: nth + 1, said: line.trim().slice(0, 200), isLive: READ_LIVE.test(file) }] : []));
}

// ---- The plugin's files.

/** What keeps visitors out of its folder, where they could ask for it, and lets a web server in that is on its way to say no (missing.php). nginx reads no such file: there only its name does. */
export const SHUT = "<IfModule mod_rewrite.c>\nRewriteEngine On\nRewriteCond %{ENV:REDIRECT_STATUS} ^$\nRewriteRule .* - [R=404,L]\n</IfModule>\n";
/** What of it is for a WordPress, and nothing for any other website. */
export const FOR_WORDPRESS = ["cantic-maze.php", "readme.txt", "uninstall.php", "updater.php", "lib/WordPress.php"];
/** The first version that gets its key by itself. */
const FIRST_WITH_NUMBER = [0, 16, 0];

/** The files in a zip, by their names. */
export function unzipped(zip: Buffer): Map<string, Buffer> {
    const files = new Map<string, Buffer>();
    const end = zip.lastIndexOf("PK\x05\x06", undefined, "latin1");
    for (let left = zip.readUInt16LE(end + 10), at = zip.readUInt32LE(end + 16); left > 0; left--) {
        const [way, size, name, more, said, from] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
        const begins = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28);
        const bytes = zip.subarray(begins, begins + size);
        files.set(zip.toString("utf8", at + 46, at + 46 + name), way === 0 ? bytes : inflateRawSync(bytes));
        at += 46 + name + more + said;
    }
    return files;
}

/** The newest plugin for PHP that a maze service hands out, by the names of its files. It is only taken with our signature, whoever hands it out. key is what that is made with. */
export async function pluginFrom(doFetch: typeof fetch, endpoint: string, key?: string): Promise<{ version: string; files: Map<string, Buffer> }> {
    const get = async (at: string): Promise<Response> => {
        const answer = await doFetch(`${endpoint}${at}`, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
        if (answer === null || !answer.ok) {
            throw new Error(`The plugin could not be had from ${endpoint}. Try again in a while. Nothing was changed, and nobody was signed up.`);
        }
        return answer;
    };
    const { version, signature } = (await (await get("/pkg/wordpress.json")).json()) as { version: string; signature: string };
    const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number) ?? [0, 0, 0];
    const differs = parts.findIndex((part, place) => part !== FIRST_WITH_NUMBER[place]);
    if (differs >= 0 && parts[differs] < FIRST_WITH_NUMBER[differs]) {
        throw new Error(`The maze service at ${endpoint} hands out an older plugin (${version}), which cannot be put in this way. Bring the service up to date first. Nothing was changed.`);
    }
    const zip = Buffer.from(await (await get(`/pkg/cantic-maze-${version}.zip`)).arrayBuffer());
    if (!(await isSigned(`cantic-decoy-plugin:${version}:${createHash("sha256").update(zip).digest("hex")}`, signature, key))) {
        throw new Error(`What ${endpoint} gave as the plugin does not have our signature, so it was not used. Nothing was changed, and nobody was signed up.`);
    }
    const files = [...unzipped(zip)].map(([name, bytes]) => [name.replace(/^cantic-maze\//, ""), bytes] as const);
    return { version, files: new Map(files.filter(([name]) => !name.endsWith("/") && !name.split("/").includes("..") && !FOR_WORDPRESS.includes(name))) };
}

/** What stays where the plugin's folder is made anew: what its owner set, which website this is, and what the plugin has to remember where it can keep that nowhere else. */
const STAYS = /^(?:config\.php|site-key\.php|not-found\.php|\.htaccess|cantic-maze-[0-9a-f]{24})$/;

/** Puts the plugin's files into its folder. At every moment there is the whole old one, or the whole new one. */
export function putFolder(dir: string, folder: string, files: Map<string, Buffer>): void {
    const [at, anew, old] = ["", ".new", ".old"].map((ending) => path.join(dir, `${folder}${ending}`));
    fs.rmSync(anew, { recursive: true, force: true });
    for (const [name, bytes] of files) {
        fs.mkdirSync(path.dirname(path.join(anew, name)), { recursive: true });
        fs.writeFileSync(path.join(anew, name), bytes);
    }
    if (!exists(at)) {
        fs.renameSync(anew, at);
        return;
    }
    fs.readdirSync(at).filter((name) => STAYS.test(name) && !files.has(name)).forEach((name) => fs.cpSync(path.join(at, name), path.join(anew, name), { recursive: true, preserveTimestamps: true }));
    fs.rmSync(old, { recursive: true, force: true });
    fs.renameSync(at, old);
    fs.renameSync(anew, at);
    fs.rmSync(old, { recursive: true, force: true });
}

const inQuotes = (text: string): string => `'${text.replace(/[\\']/g, "\\$&")}'`;
/** What the website itself said until now where there is nothing (saidOfMissing): that is what the plugin goes on saying there (missing.php). */
export const notFoundFile = (said: string): string => `<?php\n// What this website says where there is nothing.\nreturn ['said' => ${inQuotes(said)}, 'page' => null];\n`;
/** The same for a page of the website's that loads missing.php where nothing can stay beside that. */
export const saysNotFound = (said: string): string => `define('CANTIC_MAZE_MISSING', ${inQuotes(said)});`;

/** The file that says which website this is. Its number is no secret. word is that, or the one that says that it guards by itself. */
export const siteKeyFile = (word: string, site: string, endpoint: string): string => {
    const said = [...(site === "" ? [] : [`'site' => ${inQuotes(site)}`]), `'key' => ${inQuotes(word)}`, ...(endpoint === "" ? [] : [`'endpoint' => ${inQuotes(endpoint)}`])];
    return `<?php\n// Which website this is at the maze service. This is no secret: the key comes by itself, once the website is live.\nreturn [${said.join(", ")}];\n`;
};
