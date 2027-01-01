// The Linux server that a website runs on, as far as the installer has to do with it: which web servers run there, what they go by, and how they are told to read it anew.
//
// A web server is asked through its own program, with the words, the settings and the rights that it runs with. So what is read here is what it goes by. And it has to have read its files as they are now: what
// somebody has changed in them and never put to use would come to life with the first word of ours, and be taken for our doing.

import { isUtf8 } from "node:buffer";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";

import { type ApacheFiles, apacheFor, PARTS } from "./apache.js";
import { caddyFor } from "./caddy.js";
import { goOnUnheard } from "./keep.js";
import { filesSaid, includesSaid, nginxFor } from "./nginx.js";
import { type Handing, lineWithout, type Not, takenOut, withoutOurs } from "./webserver.js";

/** What a program said, and whether it was content. */
export interface Ran {
    isFine: boolean;
    said: string;
}

/** A Linux server, as far as this has to do with it. In a test another one stands in for it. */
export interface Machine {
    /** Where its files begin: "" but in a test. */
    root: string;
    /** Whether whoever runs this may do everything there. */
    isRoot: boolean;
    /** Runs a program, as whom and with which settings it is said, or else as this one. Null where there is no such program. */
    run: (words: string[], as?: { env: NodeJS.ProcessEnv; uid: number; gid: number }) => Ran | null;
    /** What Caddy goes by at this moment, asked at the address where it answers its owner. Null where it says nothing there. */
    askCaddy: (at: string) => Promise<unknown>;
    /** Goes through with something, whatever somebody types meanwhile, and also where the line to them is lost. */
    through: <T>(does: () => Promise<T>) => Promise<T>;
}

/** So long a program may take that is only asked something. */
const ANSWERS_WITHIN_MS = 60_000;

/** The machine that this runs on. */
export const thisMachine = (): Machine => ({
    root: "",
    isRoot: process.getuid?.() === 0,
    run([command, ...words], as) {
        // Apart from the terminal ("detached"), so that nothing that is typed there breaks it off in the middle.
        const how = { ...as, encoding: "utf8" as const, stdio: "pipe" as const, input: "", detached: true, maxBuffer: 64 * 1024 * 1024, timeout: ANSWERS_WITHIN_MS };
        const { error, status, stdout, stderr } = spawnSync(command, words, how);
        return (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT" ? null : { isFine: status === 0, said: `${stdout ?? ""}${stderr ?? ""}` };
    },
    askCaddy(at) {
        const file = /^unix\/+(.+)$/.exec(at)?.[1];
        const [, host = "", port = ""] = /^(?:tcp\/)?(.*?)(?::(\d+))?$/.exec(at) ?? [];
        return new Promise((resolve) => {
            const asked = http.get({ ...(file === undefined ? { host: host || "localhost", port: Number(port) || 2019 } : { socketPath: `/${file}` }), path: "/config/", agent: false, timeout: 5_000 }, (res) => {
                let said = "";
                res.setEncoding("utf8").on("data", (part: string) => (said += part));
                res.on("end", () => resolve(jsonIn(said)));
            });
            asked.on("timeout", () => asked.destroy());
            asked.on("error", () => resolve(null));
        });
    },
    async through(does) {
        const nothing = () => undefined;
        const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
        // Where the line to the server is lost nobody reads any more what is said here, and that is no reason to stop in the middle.
        goOnUnheard();
        signals.forEach((signal) => process.on(signal, nothing));
        try {
            return await does();
        } finally {
            signals.forEach((signal) => process.off(signal, nothing));
        }
    },
});

/** By what name a website is asked: its host, and the port where that is not the usual one. */
export const nameOf = (host: string, port: number): string => (port === 0 ? host : `${host}:${port}`);

export const fileOn = ({ root }: Machine, file: string): string => (root === "" ? file : path.join(root, file));

/** What a file says, and null where it cannot be read. */
export function textOn(machine: Machine, file: string): string | null {
    try {
        const bytes = fs.readFileSync(fileOn(machine, file));
        // An old file may be in letters that are not known here. Then each byte is taken for one, and comes back as it was.
        return bytes.toString(isUtf8(bytes) ? "utf8" : "latin1");
    } catch {
        return null;
    }
}

// ---- What runs there.

/** One program that runs. */
interface Program {
    pid: number;
    parent: number;
    /** Its file, and the words that it was started with. */
    exe: string;
    words: string[];
    /** When it was started, in milliseconds since 1970. */
    since: number;
    uid: number;
    gid: number;
    /** What systemd calls it: "nginx.service", or "" where it does not know it. */
    unit: string;
    /** The folder that it works in, which short names of files are meant from. */
    cwd: string;
}

/** The kernel counts the time since the start of the machine in hundredths of a second, whatever it is built with. */
const TICKS_A_SECOND = 100;

const pidsOn = (machine: Machine): number[] => (fs.existsSync(fileOn(machine, "/proc")) ? fs.readdirSync(fileOn(machine, "/proc")) : []).filter((name) => /^\d+$/.test(name)).map(Number);
/** The words that a program was started with. Some write there what they are: "nginx: worker process". */
const wordsOf = (machine: Machine, pid: number): string[] => (textOn(machine, `/proc/${pid}/cmdline`) ?? "").split("\0").filter((word) => word !== "");
/** The numbers that the kernel tells of a program, behind its name. That may have anything in it, also a bracket. Null where it is over by now. */
function numbersOf(machine: Machine, pid: number): number[] | null {
    const stat = textOn(machine, `/proc/${pid}/stat`) ?? "";
    const numbers = stat.slice(stat.lastIndexOf(")") + 2).split(" ").map(Number);
    return numbers.length < 20 ? null : numbers;
}
/** When a program was started by these, in milliseconds since 1970. */
function startOn(machine: Machine): (numbers: number[]) => number {
    const began = Number(/^btime (\d+)$/m.exec(textOn(machine, "/proc/stat") ?? "")?.[1] ?? 0);
    return (numbers) => (began + numbers[19] / TICKS_A_SECOND) * 1000;
}

/** The programs that run there. What runs in a container has numbers of its own, and is told apart by that. */
function programsOn(machine: Machine): { all: Program[]; inContainers: string[] } {
    const link = (file: string): string => {
        try {
            return fs.readlinkSync(fileOn(machine, file));
        } catch {
            return "";
        }
    };
    const since = startOn(machine);
    const own = link("/proc/self/ns/pid");
    const [all, inContainers]: [Program[], string[]] = [[], []];
    for (const pid of pidsOn(machine)) {
        const read = (name: string): string => textOn(machine, `/proc/${pid}/${name}`) ?? "";
        const [words, numbers] = [wordsOf(machine, pid), numbersOf(machine, pid)];
        const id = (name: string): number => Number(new RegExp(`^${name}:\\s+\\d+\\s+(\\d+)`, "m").exec(read("status"))?.[1] ?? 0);
        if (words.length === 0 || numbers === null) {
            continue;
        }
        const itsNumbers = link(`/proc/${pid}/ns/pid`);
        if (itsNumbers !== "" && own !== "" && itsNumbers !== own) {
            inContainers.push(words[0]);
            continue;
        }
        all.push({
            pid,
            parent: numbers[1],
            // One that was brought up to date while it runs has a file that is there no more.
            exe: link(`/proc/${pid}/exe`).replace(/ \(deleted\)$/, ""),
            words,
            since: since(numbers),
            uid: id("Uid"),
            gid: id("Gid"),
            unit: /\/system\.slice\/(?:[^\n]*\/)?([^/\n]+\.service)(?:\/|$)/m.exec(read("cgroup"))?.[1] ?? "",
            cwd: link(`/proc/${pid}/cwd`) || "/",
        });
    }
    return { all, inContainers };
}

// ---- The web servers among them.

const NGINX_WORKER = "nginx: worker process";
const APACHE = /^(?:apache2|httpd)(?:[.-](?:prefork|worker|event))?$/;

/** So much earlier than it was a program may seem to have been started: that of the machine is told in whole seconds. */
const EARLIER_MS = 1_000;

/**
 * Whether a web server has read its files since a moment, for somebody who may not ask it that: it makes its workers anew then. nginx gives those another name that only finish what they have begun. Apache does not,
 * and there one that is younger has to be enough. Null where none can be seen, as with Caddy, which has none.
 */
export function hasReadSince(machine: Machine, webServer: string, moment: number): boolean | null {
    const isWorker = (title: string): boolean => (webServer === "nginx" ? title.trim() === NGINX_WORKER : webServer === "Apache" && APACHE.test(path.basename(title)));
    const start = startOn(machine);
    const areYounger = pidsOn(machine).flatMap((pid) => {
        const numbers = isWorker(wordsOf(machine, pid)[0] ?? "") ? numbersOf(machine, pid) : null;
        return numbers === null ? [] : [start(numbers) > moment - EARLIER_MS];
    });
    return areYounger.length === 0 ? null : webServer === "nginx" ? areYounger.every((isYounger) => isYounger) : areYounger.some((isYounger) => isYounger);
}

export interface WebServer {
    name: string;
    /** The files that it reads its settings from, as far as it says which. */
    files: () => string[];
    /** What it does for a website, by what its files say without that which was put in for this website before. Port 0 stands for any. */
    find: (host: string, port: number) => Handing | Not;
    /** Why it does not go by what its files say now, and "" where it does. */
    whyNotRead: () => Promise<string>;
    /** Why it could not reach another program on this machine, and "" where it can. */
    whyNoWay: () => string;
    /** What is wrong with what its files say, and "" where that is nothing. */
    whatIsWrong: () => string;
    /** Has it read its files anew. What went wrong with that, or "". */
    reload: () => string;
    /** As whom it does its work: whoever may open what the website listens at. */
    worksAs: string;
    /** What SELinux has to call the folder with the plugin's sign before this one can see it there, and "" where it looks for no sign or sees everything. */
    signLabel: string;
}

/** Something that has to be put right by the owner before anything can be done. */
export class NotInOrder extends Error {}

/** So much later than a file a program may have been started, and still have read it: one of the two is only known to the second. */
const SLACK_MS = 2_000;

/** The web servers that run on a machine, the one that is asked first in front. inContainers is whether there is one in a container, which is set up otherwise. */
export function webServersOn(machine: Machine): { servers: WebServer[]; isInContainer: boolean } {
    const { all, inContainers } = programsOn(machine);
    const isRoot = ({ parent, exe }: Program): boolean => !all.some((one) => one.pid === parent && one.exe === exe);
    const servers = [
        ...all.filter(({ words }) => words[0].startsWith("nginx: master process ")).map((one) => nginxOn(machine, one, all)),
        ...all.filter((one) => /^caddy/.test(path.basename(one.exe)) && one.words.includes("run")).map((one) => caddyOn(machine, one)),
        ...all.filter((one) => APACHE.test(path.basename(one.exe)) && isRoot(one)).map((one) => apacheOn(machine, one, all)),
    ];
    return { servers, isInContainer: inContainers.some((word) => /^nginx: master|(?:^|\/)(?:caddy|apache2|httpd|traefik)$/.test(word)) };
}

const settingsIn = (lines: string[]): Record<string, string> => Object.fromEntries(lines.filter((line) => line.includes("=")).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));

/** What two web servers have in common that stand with one parent and many workers. later says what has become of its environment since it was started. */
function inCommon(machine: Machine, one: Program, workers: Program[], later = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => env) {
    const env = later(settingsIn((textOn(machine, `/proc/${one.pid}/environ`) ?? "").split("\0")));
    /** Asks its own program, as it runs. */
    const ask = (...words: string[]): Ran => machine.run([one.exe, ...words], { env, uid: one.uid, gid: one.gid }) ?? { isFine: false, said: `${one.exe} is not there any more` };
    const { uid } = workers[0] ?? one;
    /** By what name systemd runs it, and "" where something else does, that systemd runs in its turn: to tell that to read anew would mean something quite different. */
    const unit = (): string => (one.unit !== "" && machine.run(["systemctl", "show", "-p", "MainPID", "--value", one.unit])?.said.trim() === String(one.pid) ? one.unit : "");
    /** Whether SELinux holds it: then it reaches and sees of others only what a web server is allowed to. */
    const isHeld = /:httpd_t:/.test(textOn(machine, `/proc/${one.pid}/attr/current`) ?? "");
    /** When it has read its files last: its workers are made anew each time. */
    const since = Math.min(...(workers.length > 0 ? workers : [one]).map((its) => its.since));
    return {
        ask,
        isHeld,
        whyNoWay: (): string =>
            isHeld && machine.run(["getenforce"])?.said.trim() === "Enforcing" && /--> off/.test(machine.run(["getsebool", "httpd_can_network_connect"])?.said ?? "")
                ? "SELinux does not let your web server reach other programs on this machine. Allow it, and run this again:\n  sudo setsebool -P httpd_can_network_connect 1"
                : "",
        worksAs: (textOn(machine, "/etc/passwd") ?? "").split("\n").map((line) => line.split(":")).find(([, , id]) => id === String(uid))?.[0] ?? "root",
        /** The first of some files that was changed since it has read them, or else of the folders that it reads whatever lies in there from: something was put in there, or taken out. */
        changedSince(files: string[], folders: string[], readAt = since): string {
            const changed = (file: string, look: (at: string) => fs.Stats): boolean => {
                try {
                    return look(fileOn(machine, file)).ctimeMs > readAt + SLACK_MS;
                } catch {
                    return false;
                }
            };
            return files.find((file) => changed(file, fs.statSync) || changed(file, fs.lstatSync)) ?? folders.find((folder) => changed(folder, fs.statSync)) ?? "";
        },
        reload(otherwise: () => Ran): string {
            const its = unit();
            const { isFine, said } = (its === "" ? null : machine.run(["systemctl", "reload", its])) ?? otherwise();
            return isFine ? "" : said.trim() || "it said nothing of why";
        },
        /** How its owner has it read its files. Where its service says which file that is, it has to be this one: with another all of the websites would be gone. */
        reloadsBy(otherwise: string, main = ""): string {
            const its = unit();
            const isIts = main === "" || (machine.run(["systemctl", "show", "-p", "ExecReload", "--value", its])?.said ?? "").split(/\s+/).includes(main);
            return `sudo ${its === "" || !isIts ? otherwise : `systemctl reload ${its.replace(/\.service$/, "")}`}`;
        },
    };
}

/** The folders that patterns such as "sites-enabled/*" mean. Of a file that is named by itself nothing has to be seen but that file: others keep things of their own beside it, as Certbot does. */
const foldersOf = (patterns: string[], from: string): string[] =>
    [...new Set(patterns.filter((one) => /[*?[]/.test(one)).map((one) => path.posix.dirname(path.posix.resolve(from, one).replace(/[*?[][^]*$/, "-"))))];

const notYetRead = (name: string, file: string, reload: () => string): string =>
    file === "" ? "" : `${name} has not read ${file} since it was changed. Have it do so first, and see that all of your websites are fine:\n  ${reload()}\nThen run this again.`;

/** The word after one of several in a line, and "" where none of them is there. */
const after = (words: string[], ...names: string[]): string => words.find((_word, nth) => nth > 0 && names.includes(words[nth - 1])) ?? "";
const has = (words: string[], ...names: string[]): boolean => words.some((word) => names.includes(word));

function nginxOn(machine: Machine, one: Program, all: Program[]): WebServer {
    // It says itself what it was started with, in one word.
    const words = one.words[0].split(" ").slice(3);
    const own = ["-c", "-p"].flatMap((name) => (has(words, name) ? [name, after(words, name)] : []));
    const { ask, worksAs, whyNoWay, changedSince, reload, reloadsBy } = inCommon(machine, one, all.filter(({ parent, words: [title] }) => parent === one.pid && title.trim() === NGINX_WORKER));
    const settings = (): { files: string[]; folders: string[] } => {
        const { isFine, said } = ask(...own, "-T");
        const files = filesSaid(said);
        if (!isFine || files.length === 0) {
            throw new NotInOrder(`nginx does not accept its own settings as they are now, so they were left alone:\n${said.trim().split("\n").slice(-4).map((line) => `  ${line}`).join("\n")}`);
        }
        return { files, folders: foldersOf(includesSaid(said), path.posix.dirname(files[0])) };
    };
    return {
        name: "nginx",
        files: () => settings().files,
        find(host, port) {
            const { files } = settings();
            return nginxFor({ main: files[0], files, read: (file) => cleanOn(machine, file, host, port) }, host, port);
        },
        async whyNotRead() {
            const { files, folders } = settings();
            return notYetRead("nginx", changedSince(files, folders), () => reloadsBy("nginx -s reload"));
        },
        whyNoWay,
        whatIsWrong: () => wrongIn(ask(...own, "-t")),
        reload: () => reload(() => ask(...own, "-s", "reload")),
        worksAs,
        signLabel: "",
    };
}

/** What Caddy takes into its environment from a file of settings ("--envfile"), between whichever of these quotes. From a "#" on it is a remark, wherever that stands. */
const envFrom = (text: string, quoted: RegExp): Record<string, string> =>
    settingsIn(
        text.split("\n").map((line) => {
            const [, name = "", value = ""] = /^\s*(?:export )?([^\s=#]+)=(.*?)\s*$/.exec(line) ?? [];
            return name === "" ? "" : `${name}=${value.replace(/\s*#.*$/, "").replace(quoted, "$2")}`;
        }),
    );
/** Which Caddy it is: 2.06 for its version 2.6, and 2.11. One that does not say was made by its owner, and is taken for a new one. */
function versionOf(machine: Machine, { exe, uid, gid }: Program): number {
    const [, major, minor] = /^v?(\d+)\.(\d+)\b/.exec(machine.run([exe, "version"], { env: {}, uid, gid })?.said.trim() ?? "") ?? [];
    return major === undefined ? Infinity : Number(major) + Number(minor) / 100;
}
/** The first one that knows all of what is put into its settings (caddy.ts). */
const OLDEST_CADDY = 2.06;

function caddyOn(machine: Machine, one: Program): WebServer {
    const words = one.words.flatMap((word) => (/^--\w+=/.test(word) ? [word.slice(0, word.indexOf("=")), word.slice(word.indexOf("=") + 1)] : [word]));
    const { ask, worksAs, isHeld, whyNoWay, reloadsBy } = inCommon(machine, one, [], (env) => {
        const more = words.filter((_word, nth) => words[nth - 1] === "--envfile").flatMap((all) => all.split(",")).map((file) => textOn(machine, path.posix.resolve(one.cwd, file)) ?? "");
        // Before 2.7 such a file went before what was there already. Since then the first word on something stays.
        const isOlder = more.length > 0 && versionOf(machine, one) < 2.07;
        const all = more.map((text) => envFrom(text, isOlder ? /^(")(.*?)\1?$/ : /^(["'])(.*?)\1?$/));
        return Object.assign({}, ...(isOlder ? [env, ...all] : [...all.reverse(), env])) as NodeJS.ProcessEnv;
    });
    const said = after(words, "--config", "-c");
    const main = path.posix.resolve(one.cwd, said || "Caddyfile");
    const isOther = has(words, "--resume") || !["", "caddyfile"].includes(after(words, "--adapter", "-a")) || /\.json$/.test(main) || textOn(machine, main) === null;
    const own = ["--config", main, "--adapter", "caddyfile"];
    const files = (pattern: string): string[] => {
        const folder = path.posix.dirname(pattern);
        const meant = new RegExp(`^${path.posix.basename(pattern).replace(/[*?]|[^\w]/g, (letter) => (letter === "*" ? ".*" : letter === "?" ? "." : `\\${letter}`))}$`);
        try {
            return fs.readdirSync(fileOn(machine, folder)).filter((name) => meant.test(name)).sort().map((name) => path.posix.join(folder, name));
        } catch {
            return [];
        }
    };
    return {
        name: "Caddy",
        files: () => [main],
        find(host, port) {
            if (isOther) {
                return { whyNot: "Caddy was not started with a Caddyfile here, and goes by settings of another kind" };
            }
            return versionOf(machine, one) < OLDEST_CADDY ? { whyNot: "Caddy is older than 2.6 here. Bring it up to date, and run this again" } : caddyFor({ main, files, read: (file) => cleanOn(machine, file, host, port) }, host, port);
        },
        whyNoWay,
        async whyNotRead() {
            const { isFine, said: adapted } = ask("adapt", ...own);
            const settings = isFine ? jsonIn(adapted) : null;
            if (settings === null) {
                throw new NotInOrder(`Caddy does not accept its own settings as they are now, so they were left alone:\n${adapted.trim().split("\n").slice(-3).map((line) => `  ${line}`).join("\n")}`);
            }
            const { disabled, listen } = (settings as { admin?: { disabled?: boolean; listen?: string } }).admin ?? {};
            if (disabled === true) {
                throw new NotInOrder("Caddy can only read its settings anew by being started again (admin off), and every visitor would notice that. So they were left alone.");
            }
            return inOrder(await machine.askCaddy(listen ?? "localhost:2019")) === inOrder(settings) ? "" : notYetRead("Caddy", main, () => reloadsBy(`caddy reload --config ${main}`, main));
        },
        whatIsWrong: () => wrongIn(ask("validate", ...own)),
        // Not by systemd: whoever tells Caddy names the file to it, and a service may name another one there than it was started with.
        reload: () => wrongIn(ask("reload", ...own)),
        worksAs,
        signLabel: isHeld ? "httpd_var_run_t" : "",
    };
}

function apacheOn(machine: Machine, one: Program, all: Program[]): WebServer {
    const own = one.words.slice(1).flatMap((word, nth, words) => (["-f", "-d", "-D"].includes(word) ? [word, words[nth + 1] ?? ""] : /^-D(?!FOREGROUND$)./.test(word) ? [word] : []));
    const { ask, worksAs, whyNoWay, changedSince, reload, reloadsBy } = inCommon(machine, one, all.filter(({ parent, exe }) => parent === one.pid && exe === one.exe));
    const said = (): string => {
        const ran = ask(...own, "-S");
        if (!ran.isFine) {
            throw new NotInOrder(`Apache does not accept its own settings as they are now, so they were left alone:\n${ran.said.trim().split("\n").slice(-4).map((line) => `  ${line}`).join("\n")}`);
        }
        return ran.said;
    };
    /** When it has read its files last: it writes its number down each time. Its workers do not tell, because one of before stays until the last of its visitors is done. */
    const readAt = (): number | undefined => {
        const file = /^PidFile: "(.+)"$/m.exec(said())?.[1] ?? "";
        return textOn(machine, file)?.trim() === String(one.pid) ? fs.statSync(fileOn(machine, file), { throwIfNoEntry: false })?.mtimeMs : undefined;
    };
    const files = (): string[] => [...ask(...own, "-t", "-D", "DUMP_INCLUDES").said.matchAll(/^\s*\([\d*]+\) (\/.+)$/gm)].map(([, file]) => file);
    const textOfAll = (): string => files().map((file) => textOn(machine, file) ?? "").join("\n");
    const rootIn = (all: string): string => /^\s*ServerRoot\s+"?([^"\s]+)/im.exec(all)?.[1] ?? "/";
    const folders = (): string[] => {
        const all = textOfAll();
        return foldersOf([...all.matchAll(/^\s*Include(?:Optional)?\s+["']?([^"'\s]+)/gim)].map(([, pattern]) => pattern), rootIn(all));
    };
    /** The parts that it has loaded, and whether each of them is built into it. */
    const loaded = () => new Map([...ask(...own, "-M").said.matchAll(/^\s+(\w+_module) \((\w+)\)/gm)].map(([, name, how]) => [name, how === "static"]));
    /** Its parts lie together. Where that is, the line says that loads the one which hands visitors on. What only ours has loaded is gone again with ours. */
    const partOf = (): ApacheFiles["part"] => {
        const [now, all] = [loaded(), withoutOurs(textOfAll())];
        const root = rootIn(all);
        const folder = /^\s*LoadModule\s+proxy_module\s+"?([^"\s]+)\/mod_proxy\.so/im.exec(all)?.[1];
        const isTheirs = (name: string): boolean => now.get(name) === true || (now.has(name) && new RegExp(`^\\s*LoadModule\\s+${name}\\s`, "im").test(all));
        return (name, file) => (isTheirs(name) ? "" : folder !== undefined && fs.existsSync(fileOn(machine, path.posix.resolve(root, folder, file))) ? `${folder}/${file}` : null);
    };
    /** Apache itself is content with a group that none of its parts can share visitors out in, and says so to every visitor afterwards. */
    const lacksSome = (): string => {
        const now = loaded();
        const lacking = /balancer:\/\/cantic-maze-/.test(textOfAll()) ? PARTS.filter(([name]) => !now.has(name)).map(([, file]) => file) : [];
        return lacking.length === 0 ? "" : `It would not load ${lacking.join(", ")}`;
    };
    /** What it says of its websites, with the lines as they are once ours are out. */
    const saidWithout = (host: string, port: number): string => said().replace(/\((\/.+):(\d+)\)$/gm, (_all, file: string, line: string) => `(${file}:${lineWithout(textOn(machine, file) ?? "", Number(line), nameOf(host, port))})`);
    return {
        name: "Apache",
        files,
        find: (host, port) => apacheFor({ said: saidWithout(host, port), files: files(), read: (file) => cleanOn(machine, file, host, port), part: partOf() }, host, port),
        whyNoWay,
        whyNotRead: async () => notYetRead("Apache", changedSince(files(), folders(), readAt()), () => reloadsBy(`${one.exe} -k graceful`)),
        whatIsWrong: () => wrongIn(ask(...own, "-t")) || lacksSome(),
        reload: () => reload(() => ask(...own, "-k", "graceful")),
        worksAs,
        signLabel: "",
    };
}

/** What a file says without that which was put into it for a website before. */
const cleanOn = (machine: Machine, file: string, host: string, port: number): string | null => {
    const text = textOn(machine, file);
    return text === null ? null : takenOut(text, nameOf(host, port)).text;
};
const wrongIn = ({ isFine, said }: Ran): string => (isFine ? "" : said.trim() || "it said nothing of why");

/** The settings in what a program said, which may have a word of warning before or after them. */
function jsonIn(said: string): unknown {
    for (const line of said.split("\n").filter((one) => one.startsWith("{"))) {
        try {
            return JSON.parse(line);
        } catch {
            // It was a word of warning.
        }
    }
    return null;
}

/** What settings say, all of it in one order. Where a website goes by several names Caddy puts those in another order each time that it reads them. */
function inOrder(said: unknown): string {
    if (typeof said !== "object" || said === null) {
        return JSON.stringify(said) ?? "";
    }
    return Array.isArray(said) ? `[${said.map(inOrder).sort().join()}]` : `{${Object.entries(said).map(([name, one]) => `${JSON.stringify(name)}:${inOrder(one)}`).sort().join()}}`;
}
