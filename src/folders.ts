// The files of a website, and the folders around its own: many a website is one of several packages in one repository.

import { isUtf8 } from "node:buffer";
import * as fs from "node:fs";
import * as path from "node:path";

/** What a file says, and how it is written down: in which letters, with which mark in front of them, and with which end to its lines. */
export interface Written {
    text: string;
    letters: "utf8" | "latin1";
    mark: "" | "\uFEFF";
    lineEnd: "\n" | "\r\n";
}

/**
 * Reads what a file says, with every line ended the same way whatever computer it was written on. An old file may be in letters that
 * are not known here: then each byte is taken for a letter, so that all of them come back as they were (inBytes).
 */
export function asWritten(bytes: Buffer): Written {
    const letters = isUtf8(bytes) ? "utf8" : "latin1";
    const all = bytes.toString(letters);
    const mark = all.startsWith("\uFEFF") ? "\uFEFF" : "";
    const said = all.slice(mark.length);
    // Where only some of the lines end so, they are left as they are.
    const isOfWindows = said.includes("\r\n") && !/(?:^|[^\r])\n/.test(said);
    return { text: isOfWindows ? said.replace(/\r\n/g, "\n") : said, letters, mark, lineEnd: isOfWindows ? "\r\n" : "\n" };
}

/** The bytes of a text, written down the way a file was. */
export const inBytes = (text: string, { letters, mark, lineEnd }: Omit<Written, "text">): Buffer => Buffer.from(mark + (lineEnd === "\n" ? text : text.replace(/\r?\n/g, lineEnd)), letters);

export function read(file: string): string | null {
    try {
        return asWritten(fs.readFileSync(file)).text;
    } catch {
        return null;
    }
}

export const exists = (file: string): boolean => fs.existsSync(file);

/** Whether two folders are the same one. It may be written in another way: through a link to it, or in other capitals on a disk that makes no difference between them. */
export function isSameFolder(one: string, other: string): boolean {
    if (one === other) {
        return true;
    }
    try {
        const [its, theirs] = [one, other].map((folder) => fs.statSync(folder, { bigint: true }));
        return its.ino === theirs.ino && its.dev === theirs.dev;
    } catch {
        return false;
    }
}

export interface PackageFile {
    name?: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    type?: string;
    engines?: { node?: string };
    bin?: string | Record<string, string>;
    scripts?: Record<string, string>;
    workspaces?: string[] | { packages?: string[] };
}

/** A folder's package.json, or null for one that has none or whose own cannot be read. */
export function packageOf(folder: string): PackageFile | null {
    try {
        return JSON.parse(read(path.join(folder, "package.json")) ?? "null") as PackageFile | null;
    } catch {
        return null;
    }
}

/** Where a repository says that its packages lie, such as "apps/*". Nothing for a folder that holds no packages. */
function packagesIn(folder: string): string[] {
    const { workspaces } = packageOf(folder) ?? {};
    const named = Array.isArray(workspaces) ? workspaces : (workspaces?.packages ?? []);
    const pnpms = [...(read(path.join(folder, "pnpm-workspace.yaml")) ?? "").matchAll(/^\s*-\s*["']?([^"'#\n]+?)["']?\s*(?:#.*)?$/gm)].map((line) => line[1]);
    // Nx and others name them nowhere: they lie where they always do.
    return named.length + pnpms.length > 0 ? [...named, ...pnpms] : exists(path.join(folder, "nx.json")) || exists(path.join(folder, "turbo.json")) || exists(path.join(folder, "lerna.json")) ? ["apps/*", "packages/*"] : [];
}

/** How far up a repository is looked for. */
const MOST_UP = 8;

/**
 * A website's folder and the ones above it, up to the top of its repository. Where no repository and no
 * set of packages is above it, it is alone: what lies further up is somebody's, and not this website's.
 */
export function foldersUp(dir: string): string[] {
    const up = [path.resolve(dir)];
    while (up.length <= MOST_UP && !exists(path.join(up[up.length - 1], ".git"))) {
        const parent = path.dirname(up[up.length - 1]);
        if (parent === up[up.length - 1]) {
            break;
        }
        up.push(parent);
    }
    if (exists(path.join(up[up.length - 1], ".git"))) {
        return up;
    }
    const top = up.map((folder, number) => number > 0 && packagesIn(folder).length > 0).lastIndexOf(true);
    return up.slice(0, Math.max(0, top) + 1);
}

/** The first of these folders in which a file is, as a whole address, or null. A package manager may put what a website loads above it. */
export const findUp = (dir: string, ...file: string[]): string | null => foldersUp(dir).map((folder) => path.join(folder, ...file)).find(exists) ?? null;

/** The file behind a command that an installed package has, as a whole address. Null where it is not there, or lies in no folder at all, as with Yarn's Plug'n'Play. */
export function binOf(dir: string, name: string, command: string): string | null {
    const from = findUp(dir, "node_modules", name, "package.json");
    const { bin } = (from === null ? null : packageOf(path.dirname(from))) ?? {};
    const file = typeof bin === "string" ? bin : bin?.[command];
    return from === null || file === undefined ? null : path.join(path.dirname(from), file);
}

const NEXT_SETTINGS = ["next.config.ts", "next.config.mjs", "next.config.js"];
const IN_A_NEXT_WEBSITE = ["app", "pages", path.join("src", "app"), path.join("src", "pages"), ...NEXT_SETTINGS];

/** Whether a folder has in it what a Next.js website has. */
export const looksLikeNext = (folder: string): boolean => IN_A_NEXT_WEBSITE.some((name) => exists(path.join(folder, name)));

/**
 * The folder of the package.json that a website goes by: its own, or for a website with none, as some
 * repositories have it, the next one above it.
 */
export function packageFolder(dir: string): string | null {
    if (exists(path.join(dir, "package.json"))) {
        return dir;
    }
    return looksLikeNext(dir) ? (foldersUp(dir).find((folder) => exists(path.join(folder, "package.json"))) ?? null) : null;
}

/** The websites among the packages of a repository, by their folders in it. Empty for a folder that holds no packages. isNoWebsite is for a folder that is none itself: there they may lie side by side, and nothing says so. */
export function websitesIn(dir: string, isNoWebsite = false): string[] {
    const named = packagesIn(dir);
    const folders = (named.length === 0 && isNoWebsite ? ["*"] : named).filter((where) => !where.startsWith("!")).flatMap((where) => {
        const [plain, any] = /^([^*]*?)\/?(\*{1,2})?$/.exec(where.replace(/^\.\//, "").replace(/\/$/, ""))?.slice(1) ?? [];
        if (plain === undefined) {
            return [];
        }
        try {
            return any === undefined ? [plain] : fs.readdirSync(path.join(dir, plain), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => path.join(plain, entry.name));
        } catch {
            return [];
        }
    });
    const isWebsite = (folder: string) => {
        const { dependencies = {} } = packageOf(path.join(dir, folder)) ?? {};
        return "next" in dependencies || "express" in dependencies || NEXT_SETTINGS.some((name) => exists(path.join(dir, folder, name)));
    };
    return [...new Set(folders)].filter(isWebsite).sort();
}

// ---- Whether a file gets into the website's repository.

/** Runs git in a folder, and gives how it ended: null where there is no git. */
export type Git = (args: string[], cwd: string) => number | null;

/** Which files a line of a .gitignore means, by their address from its folder on. */
function meantBy(line: string): RegExp {
    const [glob, isFolder] = [line.replace(/^\//, "").replace(/\/$/, ""), line.endsWith("/")];
    const isFromHere = line.startsWith("/") || glob.includes("/");
    const signs: Record<string, string> = { "**/": "(?:.*/)?", "**": ".*", "*": "[^/]*", "?": "[^/]" };
    const pattern = glob.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*\*\/|\*\*|\*|\?/g, (sign) => signs[sign]);
    return new RegExp(`^${isFromHere ? "" : "(?:.*/)?"}${pattern}${isFolder ? "/.*" : "(?:/.*)?"}$`);
}

/** What a .gitignore says of a file: that it is kept out of the repository, that it is not, or nothing. The last line that means it counts. */
function saysOf(gitignore: string, file: string): boolean | undefined {
    let says: boolean | undefined;
    for (const line of gitignore.split("\n").map((one) => one.trimEnd())) {
        const undoes = line.startsWith("!");
        try {
            if (line !== "" && !line.startsWith("#") && meantBy(undoes ? line.slice(1) : line).test(file)) {
                says = !undoes;
            }
        } catch {
            // It is written in a way that is not known here.
        }
    }
    return says;
}

/** Whether a .gitignore keeps a file out of the repository. file is its address from the .gitignore's folder on. */
export const ignores = (gitignore: string, file: string): boolean => saysOf(gitignore, file) === true;

/** The same by every .gitignore there is above a file. The nearest one that says anything of it counts. */
export function isIgnored(dir: string, file: string): boolean {
    const says = foldersUp(dir).map((folder) => saysOf(read(path.join(folder, ".gitignore")) ?? "", path.relative(folder, path.join(dir, file)).split(path.sep).join("/")));
    return says.find((one) => one !== undefined) === true;
}

/**
 * Whether a file beside a website's code is part of its repository already, and whether it is kept out of it. git itself
 * says so, where it is there and knows the folder. A file that is part of it goes on being so, whatever a .gitignore says.
 */
export function inRepository(dir: string, file: string, git: Git): { isPart: boolean; isKeptOut: boolean } {
    const isKeptOut = git(["check-ignore", "-q", "--no-index", "--", file], dir);
    return { isPart: git(["ls-files", "--error-unmatch", "--", file], dir) === 0, isKeptOut: isKeptOut === 0 || (isKeptOut !== 1 && isIgnored(dir, file)) };
}
