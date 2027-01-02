// The private pages of the websites that were signed up on this computer.
//
// A page has no account: its link is all there is, and it used to scroll away with the rest of
// what the installer says. So it is kept, where only this person can read it, and never in the
// website's folder: that is copied to servers and into repositories.
//
// Several installers may run at the same time, as in an agency's script, and a disk may be full. So one of them
// writes at a time, and what is kept is only ever replaced as a whole.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import type { Options, Surroundings } from "./cli.js";
import { DEFAULT_ENDPOINT } from "./core.js";
import { exists, isSameFolder, read } from "./folders.js";

/** What a website goes by where anybody may read it (keys.ts, where this is worked out as every platform can). */
export const numberOf = (key: string): string => `cs_${createHash("sha256").update(`cantic-maze-site:${key}`).digest("hex").slice(0, 32)}`;

export interface Kept {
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
    /** Whether its key is for the Worker in that folder, which stands in front of it, and not for the website's own code. */
    isForWorker?: boolean;
    /** Whether that Worker stands in front of other websites as well. */
    isOneOfMany?: boolean;
    /** The maze service that it is signed up at, where that is not ours. */
    endpoint?: string;
    /** The private link of the list that it is on, as far as this computer knows. It is empty where its owner wants it on none, and left out as long as nobody has asked. */
    list?: string;
}

export const markOf = (key: string): string => createHash("sha256").update(`cantic-decoy-kept:${key}`).digest("hex").slice(0, 16);
export const keptFile = (around: Surroundings): string => path.join(around.home, "websites.json");
/** Where they were kept up to version 0.10.0, when the plugin had another name. */
const keptBefore = (around: Surroundings): string => path.join(path.dirname(around.home), "cantic-decoy", "websites.json");

export function kept(around: Surroundings): Kept[] {
    if (around.home === "") {
        return [];
    }
    const now = keptIn(keptFile(around)) ?? [];
    return [...now, ...(keptIn(keptBefore(around)) ?? []).filter((one) => !now.some(({ key }) => key === one.key))];
}

/** What such a file holds. Null where it makes no sense: an older version left half of it on a full disk, or somebody has changed it by hand. */
function keptIn(file: string): Kept[] | null {
    const text = read(file)?.trim() ?? "";
    try {
        const list: unknown = JSON.parse(text === "" ? "[]" : text);
        return Array.isArray(list) ? list.filter((one): one is Kept => typeof one?.site === "string" && typeof one?.key === "string" && /^(?:https?:\/\/[^\s"'<>]+)?$/.test(one?.ownerUrl)) : null;
    } catch {
        return null;
    }
}

/** Why somebody does not get at what is kept here, and what gives it back to them. "" where they do, and where nothing is kept. */
export function whyShut(around: Surroundings): string {
    const isRefused = (at: string, how: number) => {
        try {
            fs.accessSync(at, how);
            return false;
        } catch (error) {
            return (error as NodeJS.ErrnoException).code === "EACCES";
        }
    };
    if (around.home === "" || !isRefused(keptFile(around), fs.constants.R_OK)) {
        return "";
    }
    // Where not even our folder can be looked for, it is the one around it that is shut.
    const folder = isRefused(around.home, fs.constants.F_OK) ? path.dirname(around.home) : around.home;
    const [uid, gid] = [process.getuid?.(), process.getgid?.()];
    return (
        `the links to your websites' private pages are kept in ${around.home}, and you may not read them there.` +
        (uid === undefined ? " Once you may, run the same line again." : ` That happens when this was run with sudo once. This gives them back to you:\n  sudo chown -R ${uid}:${gid} "${folder}"\nThen run the same line again.`)
    );
}

/** Whether the file with them is there and makes no sense. */
export const isKeptDamaged = (around: Surroundings): boolean => around.home !== "" && keptIn(keptFile(around)) === null;

/** Writing takes a few thousandths of a second. A lock that is still the same one after this was left behind, by an installer that was stopped in the middle of it. */
const A_LOCK_LASTS_MS = 3_000;
const pause = (ms: number) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** What tells one lock from the next. It is empty where there is none. */
function lockIn(file: string): string {
    const { ino, mtimeMs } = fs.statSync(file, { throwIfNoEntry: false }) ?? { ino: "", mtimeMs: "" };
    return `${ino}${mtimeMs}`;
}

/** Does something that only one installer may do at a time. */
function alone<T>(lock: string, work: () => T): T {
    for (let [seen, since] = ["", Date.now()]; ; ) {
        try {
            fs.closeSync(fs.openSync(lock, "wx", 0o600));
            break;
        } catch (error) {
            // Windows says EPERM or EBUSY of a file that is just being deleted.
            if (!["EEXIST", "EPERM", "EBUSY"].includes((error as NodeJS.ErrnoException).code ?? "")) {
                throw error;
            }
            const is = lockIn(lock);
            if (is !== seen) {
                [seen, since] = [is, Date.now()];
            } else if (Date.now() - since > A_LOCK_LASTS_MS) {
                if (is === "") {
                    throw error;
                }
                fs.rmSync(lock, { force: true });
            }
        }
        pause(5 + Math.random() * 20);
    }
    try {
        return work();
    } finally {
        fs.rmSync(lock, { force: true });
    }
}

/** Whose a folder is, or the first one above it that is not root's. Null where all of them are. */
function personOf(folder: string): fs.Stats | null {
    const its = fs.statSync(folder, { throwIfNoEntry: false });
    const above = path.dirname(folder);
    return its !== undefined && its.uid !== 0 ? its : above === folder ? null : personOf(above);
}

/** The folders that are not there yet on the way to one, with that one. */
const missingFor = (folder: string): string[] => (exists(folder) ? [] : [...missingFor(path.dirname(folder)), folder]);

/**
 * Makes the folder that the file goes into. What root makes there, or had made there before, is given to the person. That goes by what is open, and never by its name: a name may lead
 * somewhere else by then.
 */
function makeFolder(home: string, person: fs.Stats | null) {
    const missing = missingFor(home);
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    if (person === null) {
        return;
    }
    // One that is only a link has its owner already, who keeps all of it in another place.
    for (const folder of new Set([...missing, home].filter((one) => fs.lstatSync(one).isDirectory()))) {
        const at = fs.openSync(folder, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
        try {
            fs.fchownSync(at, person.uid, person.gid);
        } finally {
            fs.closeSync(at);
        }
    }
}

/** Puts a file in the place of another as a whole. It is written beside it first: where the disk is full, or the machine stops, the one from before is still there. */
function replace(file: string, text: string, person: fs.Stats | null) {
    const half = `${file}.${process.pid}`;
    fs.rmSync(half, { force: true });
    try {
        const at = fs.openSync(half, "wx", 0o600);
        try {
            fs.writeFileSync(at, text);
            if (person !== null) {
                fs.fchownSync(at, person.uid, person.gid);
            }
            fs.fsyncSync(at);
        } finally {
            fs.closeSync(at);
        }
        fs.renameSync(half, file);
    } catch (error) {
        fs.rmSync(half, { force: true });
        throw error;
    }
}

/** Changes what is kept. It returns whether that worked: nothing that guards a website depends on it, and whoever was to keep a link here is told to save it. */
function change(around: Surroundings, how: (all: Kept[]) => Kept[]): boolean {
    if (around.home === "") {
        return false;
    }
    try {
        // With sudo this runs as root, and a Mac leaves it the person's own home folder. What root writes there nobody else may read: the person would have lost their links.
        const person = process.getuid?.() === 0 ? personOf(around.home) : null;
        makeFolder(around.home, person);
        // Somebody may keep it in another place, with a link to it here.
        const file = exists(keptFile(around)) ? fs.realpathSync(keptFile(around)) : keptFile(around);
        alone(`${file}.lock`, () => {
            if (exists(file)) {
                fs.accessSync(file, fs.constants.R_OK);
            }
            if (isKeptDamaged(around)) {
                const aside = `${file}.damaged-${Date.now()}`;
                fs.renameSync(file, aside);
                around.out(`What this computer had kept of your websites is damaged, and could not be read. It is here now: ${aside}`);
            }
            replace(file, `${JSON.stringify(how(kept(around)), null, 2)}\n`, person);
        });
        return true;
    } catch {
        return false;
    }
}

/** Keeps a website's private page. */
export const keep = (around: Surroundings, one: Kept): boolean => change(around, (all) => [one, ...all.filter(({ key }) => key !== one.key)]);

/** Keeps a website's private page no longer: it is there no more. */
export const forget = (around: Surroundings, gone: Kept): boolean => change(around, (all) => all.filter(({ key }) => key !== gone.key));

/** Writes down what has changed of websites that are kept. Everything else of them stays as it is by now: another installer may have changed that. */
export const renew = (around: Surroundings, news: [one: Kept, what: Partial<Kept>][]): boolean =>
    news.length === 0 ||
    change(around, (all) => {
        const of = new Map(news.map(([{ key }, what]) => [key, what]));
        return all.map((one) => ({ ...one, ...of.get(one.key) }));
    });

/** Notes which list websites are on, or that their owner wants them on none. */
export const noteList = (around: Surroundings, those: Kept[], list: string): boolean => renew(around, those.map((one) => [one, { list }]));

/** Whether a Worker stands in front of a website, and has its key. */
export const isBehindWorker = ({ isForWorker, isOneOfMany, siteKey }: Kept): boolean => siteKey !== undefined && (isForWorker === true || isOneOfMany === true);
/** Whether a website was last noted for this folder, in whatever way that is written. */
export const isNotedFor = ({ folder }: Kept, dir: string): boolean => folder !== undefined && isSameFolder(folder, dir);
/** Those that one Worker stands in front of together and that have a private page here, as they were given. */
export const manyHere = (around: Surroundings, dir: string): Kept[] => kept(around).filter((one) => one.isOneOfMany === true && one.ownerUrl !== "" && isNotedFor(one, dir)).reverse();
/** The maze service that a website was signed up at. An older version did not write that down, but its private page is there. */
export const serviceOf = ({ endpoint, ownerUrl }: Kept): string => endpoint ?? (URL.canParse(ownerUrl) ? new URL(ownerUrl).origin : DEFAULT_ENDPOINT);
/** The one to ask about a website: the one that was named, or else the one that it was signed up at, where this computer remembers it. No other has anything to do with its key. */
export const serviceFor = (named: string, mine?: Kept): string => (named || (mine === undefined ? DEFAULT_ENDPOINT : serviceOf(mine))).replace(/\/+$/, "");
/** The one to ask about a website: where it is a new one, and is to go onto a list, that is where the list is kept. */
export const serviceWith = ({ endpoint, onto }: Options, mine?: Kept): string => serviceFor(endpoint || (mine === undefined ? (onto?.list.endpoint ?? "") : ""), mine);
/** A website's address without what everybody leaves out. */
export const inShort = (site: string): string => site.replace(/^https?:\/\//, "").replace(/\/+$/, "");
