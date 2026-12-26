// Where a website's key lies on the machine that it runs on, once it was handed over (keys.ts): in the folder for passing things, readable by nobody but whom the
// website runs as. A key that lies there and is not this website's is not taken: its number tells.

import type * as Fs from "node:fs";
import type * as Os from "node:os";
import type * as Path from "node:path";

import type { Shelf } from "./keys.js";

interface Program {
    getBuiltinModule?: (name: string) => unknown;
    getuid?: () => number;
    cwd: () => string;
    argv: string[];
    pid: number;
    ppid: number;
}
/** What Node says of the program, where that is to be had. Written like this Next.js finds no word in it that it would warn of while a website is built. */
const program = (): Program | undefined => Reflect.get(globalThis, "process") as Program | undefined;
/** Where a website's middleware runs apart from Node, Next.js has something of that name there which only fails when it is called. */
function part<T>(name: string): T | undefined {
    try {
        return program()?.getBuiltinModule?.(name) as T | undefined;
    } catch {
        return undefined;
    }
}

/** What of Node's this needs. A server in Node hands it over: versions before 20.16 and 22.3 have no other way to it. */
export interface Parts {
    fs?: typeof Fs;
    os?: typeof Os;
    path?: typeof Path;
}
/** Whether this is one of several processes that answer at the same port. Node takes what says so out of the environment as such a process starts, and only this part of it knows then. */
export const isInCluster = (): boolean => part<{ isWorker?: boolean }>("node:cluster")?.isWorker === true;

const partsHere = (): Parts => ({ fs: part<typeof Fs>("node:fs"), os: part<typeof Os>("node:os"), path: part<typeof Path>("node:path") });

export function shelfHere({ fs, os, path }: Parts = partsHere()): Shelf | undefined {
    const node = program();
    if (node === undefined || fs?.readFileSync === undefined || os?.tmpdir === undefined || path?.join === undefined) {
        return undefined;
    }
    const folder = () => path.join(os.tmpdir(), `cantic-maze-${node.getuid?.() ?? os.userInfo().username.replace(/\W/g, "_")}`);
    /** Whether the folder is the website's own, and nobody else's to look into. Somebody else on the machine may have made one of that name, to read along or to have the website wait for ever. */
    const isOurs = (): boolean => {
        const { mode, uid } = fs.lstatSync(folder());
        return node.getuid === undefined || (uid === node.getuid() && (mode & 0o077) === 0);
    };
    /** Where something is written before it is put in its place. One that lies there was left when a disk was full, or the machine stopped: in a container each start has the same number. */
    const halfOf = (file: string): string => {
        const half = `${file}.${node.pid}`;
        fs.rmSync(half, { force: true });
        return half;
    };
    return {
        read(number) {
            try {
                const file = path.join(folder(), number);
                return isOurs() && fs.lstatSync(file).isFile() ? fs.readFileSync(file, "utf8").trim() : null;
            } catch {
                return null;
            }
        },
        write(number, key) {
            try {
                fs.mkdirSync(folder(), { recursive: true, mode: 0o700 });
                if (!isOurs()) {
                    return;
                }
                const file = path.join(folder(), number);
                // Written beside it first: another process never reads half a key.
                const half = halfOf(file);
                fs.writeFileSync(half, key, { mode: 0o600, flag: "wx" });
                fs.renameSync(half, file);
            } catch {
                // Then every process gets it by itself.
            }
        },
        share(key) {
            try {
                fs.mkdirSync(folder(), { recursive: true, mode: 0o700 });
                const file = path.join(folder(), `by-itself-${node.ppid}`);
                if (!isOurs()) {
                    return null;
                }
                const half = halfOf(file);
                fs.writeFileSync(half, key, { mode: 0o600, flag: "wx" });
                try {
                    // It is there whole or not at all, and never in the place of another one.
                    fs.linkSync(half, file);
                } catch {
                    // Another process was first.
                } finally {
                    fs.unlinkSync(half);
                }
                const there = fs.readFileSync(file, "utf8").trim();
                return there === "" ? null : there;
            } catch {
                return null;
            }
        },
    };
}

/** The website's number as its package.json says it, for a server in Node: beside the program that was started or above it, or where it was started from. */
export function numberHere({ fs, path }: Parts = partsHere()): string {
    const node = program();
    if (node === undefined || fs?.readFileSync === undefined || path?.join === undefined) {
        return "";
    }
    const starts = [node.argv[1] === undefined ? [] : path.dirname(node.argv[1]), node.cwd()].flat();
    for (const start of starts) {
        for (let folder = start, up = 0; up < 6; folder = path.dirname(folder), up++) {
            try {
                const { cantic } = JSON.parse(fs.readFileSync(path.join(folder, "package.json"), "utf8")) as { cantic?: { site?: unknown } };
                if (typeof cantic?.site === "string") {
                    return cantic.site;
                }
            } catch {
                // There is none here, or it is none.
            }
        }
    }
    return "";
}
