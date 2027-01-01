// On a Linux server: puts the plugin in front of a website that nginx, Caddy or Apache hands its visitors to, as a service of the machine, and takes it out again.
//
//   curl -fsSL https://maze.cantic.ai/linux.sh | sh -s -- yourwebsite.com        // launcher/linux.sh
//
// The website is looked at before and after, the way its visitors see it (look.ts). Whatever goes wrong on the way, all of it is taken back, and the website is as it was. Everything of
// ours lies in two folders and one file for systemd. In the web server's settings only that is changed by which it hands the website over (webserver.ts).

import { isUtf8 } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as net from "node:net";
import * as path from "node:path";

import { hereAt } from "./front.js";
import { BEHIND, HERE, LEAVES_OUT, SAID_IN, SIGN } from "./keep.js";
import { CHECK_PREFIX } from "./keys.js";
import { type Answer, answers, type At, ask, type Known, known, pagesAt, whatChanged } from "./look.js";
import { fileOn, type Machine, NotInOrder, textOn, webServersOn, type WebServer } from "./machine.js";
import { settingsSaid } from "./moved.js";
import { isWordPress } from "./php.js";
import { type Place, placeFrom, placeSaid } from "./place.js";
import { type Door, type Handing, isIn, isNot, type Moved, movedTo, type Not, ownName, signOf, takenOut, writtenSince } from "./webserver.js";

/** Where all of it lies: the program itself, what is known of each website, and what starts it. */
export const PROGRAM = "/opt/cantic-maze";
const SETTINGS = "/etc/cantic-maze";
const UNITS = "/etc/systemd/system";
/** What takes it out again, brings it up to date and looks after it (launcher/linux.sh). */
export const COMMAND = `${PROGRAM}/cantic-maze`;

/** What is needed of a machine for this. One that runs out of memory ends whatever is the largest on it, and that may be the website or its database. */
const NEEDS_MEMORY_MB = 200;
/** Ports that no machine hands out by itself to somebody who connects from there. */
const [FROM_PORT, PORTS] = [20_000, 10_000];
/** So long the service may take to be there, and a web server to go by what it was told. */
const [STARTS_WITHIN_MS, READS_WITHIN_MS, A_MOMENT_MS] = [30_000, 15_000, 250];

/** A website that this stands in front of, as it is kept to be taken out again to the letter. */
export interface Standing {
    /** By what name it is asked, with the port where that is not the usual one. */
    name: string;
    /** What the plugin goes by there: the website's number, or the word that it guards by itself. */
    number: string;
    webServer: string;
    place: string;
    port: number;
    /** By that it is seen that visitors come by here (front.ts). */
    word: string;
    at: At[];
    /** The web server's files that were changed, with what they said before and after. */
    files: { file: string; before: string; after: string }[];
}

/** A website, and the web server that hands it its visitors. */
export interface Found {
    name: string;
    server: WebServer;
    handing: Handing;
}

/** What somebody is told, and how time goes by. */
export interface Telling {
    tell: (line: string) => void;
    wait: (ms: number) => Promise<void>;
}

export const fileFor = (name: string, kind: "json" | "env"): string => `${SETTINGS}/${name.replace(":", "_")}.${kind}`;
export const unitFor = (name: string): string => `${ownName(name)}.service`;

/** The websites that this stands in front of on a machine. */
export function standingOn(machine: Machine): Standing[] {
    const files = fs.existsSync(fileOn(machine, SETTINGS)) ? fs.readdirSync(fileOn(machine, SETTINGS)).filter((name) => name.endsWith(".json")) : [];
    return files.sort().flatMap((file) => {
        try {
            return [JSON.parse(textOn(machine, `${SETTINGS}/${file}`) ?? "") as Standing];
        } catch {
            return [];
        }
    });
}

/** What is set there for the plugin in front of a website: by the installer, and by its owner beside that. */
export const settingsOn = (machine: Machine, name: string): Record<string, string> =>
    Object.fromEntries((textOn(machine, fileFor(name, "env")) ?? "").split("\n").flatMap((line) => (/^\w+=/.test(line) ? [[line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]] : [])));

/** Those settings with some of them anew, "" for one that goes. Every other line is its owner's, and stays as it is. */
function withSettings(text: string, anew: Record<string, string>): string {
    const theirs = text.split("\n").filter((line) => line !== "" && !Object.keys(anew).some((name) => line.startsWith(`${name}=`)));
    return [...Object.entries(anew).flatMap(([name, value]) => (value === "" ? [] : [`${name}=${value}`])), ...theirs, ""].join("\n");
}

/** Leaves nothing behind on a machine where this stands in front of no website. */
export function leaveNothing(machine: Machine) {
    if (standingOn(machine).length === 0) {
        [SETTINGS, PROGRAM].forEach((folder) => fs.rmSync(fileOn(machine, folder), { recursive: true, force: true }));
    }
}

/** Why nothing can be done on this machine at all. "" where it can. */
export function whyNotHere(machine: Machine): string {
    const free = Number(/^MemAvailable:\s+(\d+) kB/m.exec(textOn(machine, "/proc/meminfo") ?? "")?.[1] ?? Infinity) / 1024;
    return !fs.existsSync(fileOn(machine, "/run/systemd/system"))
        ? "This machine is not run by systemd, which would keep Cantic Maze running"
        : free < NEEDS_MEMORY_MB && standingOn(machine).length === 0
          ? `This machine has only ${Math.round(free)} MB of memory left, and Cantic Maze needs ${NEEDS_MEMORY_MB}. Your website would be in danger`
          : "";
}

/** Finds the web server that hands a website its visitors, by the names that it may go by. */
export function findOn(machine: Machine, names: string[]): Found | Not {
    const { servers, isInContainer } = webServersOn(machine);
    const nots: Not[] = [];
    for (const name of names) {
        const [host, port = "0"] = name.split(":");
        for (const server of servers) {
            const one = server.find(host, Number(port));
            if (!isNot(one)) {
                return { name, server, handing: one };
            }
            nots.push(one);
        }
    }
    if (servers.length === 0) {
        return { whyNot: isInContainer ? "your web server runs in a container here, and is set up where that is described" : "neither nginx nor Caddy nor Apache runs on this machine" };
    }
    return nots.find(({ isUnknown }) => isUnknown !== true) ?? { ...nots[0], names: [...new Set(nots.flatMap(({ names: known_ = [] }) => known_))] };
}

const systemctl = (machine: Machine, ...words: string[]): string => {
    const ran = machine.run(["systemctl", ...words]);
    return ran?.isFine === true ? "" : (ran?.said.trim() ?? "there is no systemctl here");
};

function write(machine: Machine, file: string, text: string | null, mode = 0o644) {
    const at = fileOn(machine, file);
    if (text === null) {
        fs.rmSync(at, { force: true });
        return;
    }
    fs.mkdirSync(path.dirname(at), { recursive: true, mode: 0o755 });
    // In its place, and not beside it and then moved there: it may be a link, and it keeps whose it is and who may read it.
    const letters = fs.existsSync(at) && !isUtf8(fs.readFileSync(at)) ? "latin1" : "utf8";
    fs.writeFileSync(at, text, { mode, flush: true, encoding: letters });
}

/** Whether somebody can be reached there. */
const isTaken = (port: number): Promise<boolean> =>
    new Promise((resolve) => {
        const server = net.createServer();
        server.once("error", () => resolve(true));
        server.listen(port, "127.0.0.1", () => server.close(() => resolve(false)));
    });

/** A port for a website, the same each time where nothing else has it. */
export async function portFor(name: string, others: Standing[]): Promise<number> {
    const first = createHash("sha256").update(name).digest().readUInt32BE(0) % PORTS;
    for (let nth = 0; ; nth++) {
        const port = FROM_PORT + ((first + nth) % PORTS);
        if (!others.some((one) => one.port === port) && !(await isTaken(port))) {
            return port;
        }
    }
}

/** A word as systemd reads it in a line that starts something. */
const asWord = (word: string): string => (/^[\w@.,/:=+-]+$/.test(word) ? word : `"${word.replace(/[\\"]/g, "\\$&").replace(/%/g, "%%").replace(/\$/g, "$$$$")}"`);

/** What starts it, and keeps it running. isPlain is for machines that let no service have a room of its own, as in some containers. */
export function unitOf({ name, number, place, port }: Standing, { handing, server }: Found, program: string[], isPlain: boolean): string {
    const words = [...program, "front", number, place, "--port", String(port), "--host", "127.0.0.1", ...(handing.called === "" ? [] : ["--called", handing.called])];
    // What a website listens at may be a file, and only some may open that: whoever the web server works as.
    const isFile = place.startsWith("unix:");
    const shut = ["DynamicUser=yes", "ProtectClock=yes", "ProtectKernelTunables=yes", "ProtectKernelModules=yes", "ProtectControlGroups=yes", "PrivateDevices=yes", "RestrictSUIDSGID=yes", "RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK", "CapabilityBoundingSet=", "LimitNOFILE=65536"];
    return [
        `# Cantic Maze in front of ${name}. To take it out again: ${COMMAND} remove ${name}`,
        "[Unit]",
        `Description=Cantic Maze in front of ${name}`,
        "After=network-online.target",
        "Wants=network-online.target",
        // It is started again for as long as it takes.
        "StartLimitIntervalSec=0",
        "",
        "[Service]",
        `ExecStart=${words.map(asWord).join(" ")}`,
        `EnvironmentFile=${fileFor(name, "env")}`,
        "Restart=always",
        "RestartSec=1",
        // A folder in /run for its sign, which is gone with it. Where SELinux holds the web server, that sees nothing in there without the right label.
        `RuntimeDirectory=${ownName(name)}`,
        ...(server.signLabel === "" ? [] : [`ExecStartPre=+-/usr/bin/chcon -t ${server.signLabel} ${signOf(name).folder}`]),
        "NoNewPrivileges=yes",
        // Where a machine runs out of memory this ends first, and the website goes on.
        "OOMScoreAdjust=500",
        ...(isFile ? [`User=${server.worksAs}`, "PrivateTmp=no"] : isPlain ? ["User=nobody"] : shut),
        "",
        "[Install]",
        "WantedBy=multi-user.target",
        "",
    ].join("\n");
}

/** What a web server says to whom it lets nowhere. */
const TURNS_AWAY = new Set([400, 401, 403, 421]);

/** Whether nobody gets to the website there who has come without HTTPS: no answer is none either. */
const isSentToHttps = (answer: Answer | null): boolean => answer === null || (answer.status >= 300 && answer.status < 400 && answer.to.startsWith("https://"));

/** The ways by which a website can be looked at from its machine: at its web server's doors, or, where nobody is let in there from here, where everybody finds it. */
async function waysTo(handing: Handing, name: string, own: Answer): Promise<At[]> {
    /** What is answered there, and null where nobody gets to the website. What that itself turns away has got to it. */
    const answerAt = async (at: At): Promise<Answer | null> => {
        const answer = await ask(at, name, "/");
        return answer !== null && (!TURNS_AWAY.has(answer.status) || answer.status === own.status) ? answer : null;
    };
    const [ways, sent]: [Door[], Door[]] = [[], []];
    for (const said of handing.doors) {
        // Whether a door speaks HTTPS may be said in a file that is not read here, as Certbot has it for Apache. So it is asked the other way as well.
        for (const door of [said, { ...said, isTls: !said.isTls }]) {
            const answer = await answerAt(door);
            if (answer !== null) {
                // What only sends to where there is HTTPS gets nobody to the website. But that may end in front of this machine, and the website send those there who have come without it.
                const behind = { ...door, isBehindTls: true };
                if (door.isTls || !isSentToHttps(answer)) {
                    ways.push(door);
                } else if (!isSentToHttps(await answerAt(behind))) {
                    ways.push(behind);
                } else {
                    sent.push(door);
                }
                break;
            }
        }
    }
    // Unless it is the website that sends them there. Then it is seen at that door too whether they come by here.
    return ways.length > 0 ? ways : (await answerAt("outside")) !== null ? ["outside"] : sent;
}

/** The ways to a website that this stands in front of, as they are by now. Somebody may have given it HTTPS since, and where its visitors came in until then only sends there. */
async function waysNow(machine: Machine, { name, at }: Standing): Promise<At[]> {
    const found = findOn(machine, [name]);
    const own = isNot(found) ? null : await ask(placeFrom(found.handing.place) as Place, name, "/");
    const ways = isNot(found) || own === null ? [] : await waysTo(found.handing, name, own);
    return ways.length > 0 ? ways : at;
}

/** So often the first page may answer otherwise than it did before nobody waits any longer. */
const MOST_WRONG = 3;

/** Waits until visitors come by here, or do so no more. Nothing gets better by waiting where they find the website broken meanwhile: status is what its first page answers, where that is known. */
async function comeBy(at: At[], { name, word }: Pick<Standing, "name" | "word">, isWanted: boolean, wait: Telling["wait"], status = 0): Promise<boolean> {
    let wrong = 0;
    for (const until = Date.now() + READS_WITHIN_MS; ; await wait(A_MOMENT_MS)) {
        const heard = await Promise.all(at.map(async (one) => (await ask(one, name, hereAt(word)))?.holds === digestOf(word)));
        if (heard.every((isHeard) => isHeard === isWanted)) {
            return true;
        }
        wrong = status === 0 || (await ask(at[0], name, "/"))?.status === status ? 0 : wrong + 1;
        if (wrong === MOST_WRONG || Date.now() > until) {
            return false;
        }
    }
}
const digestOf = (text: string): string => createHash("sha256").update(text).digest("hex");

/** Why a web server does not go by what its files say now. One that has only just read them may still have somebody at work who has not. */
async function whyNotRead(machine: Machine, name: string, wait: Telling["wait"]): Promise<string> {
    for (const until = Date.now() + READS_WITHIN_MS; ; await wait(4 * A_MOMENT_MS)) {
        const why = (await webServersOn(machine).servers.find((one) => one.name === name)?.whyNotRead()) ?? "";
        if (why === "" || Date.now() > until) {
            return why;
        }
    }
}

export interface Its {
    number: string;
    /** What is set for it there, beside its number: its key, say. "" for what is set there no more. */
    settings: Record<string, string>;
    /** What starts the plugin: Node, and the file that it runs. */
    program: string[];
}

/** How a website answers, and where that was seen. */
export interface Looked {
    at: At[];
    pages: string[];
    before: Known;
}

/** Sees what has to be right before anything is done, and before anybody is signed up, and how the website answers now. */
export async function lookFirst(machine: Machine, { name, server, handing }: Found, wait: Telling["wait"]): Promise<Looked> {
    const why = server.whyNoWay() || (await whyNotRead(machine, server.name, wait));
    if (why !== "") {
        throw new NotInOrder(why);
    }
    const own = await ask(placeFrom(handing.place) as Place, name, "/");
    if (own === null) {
        throw new Error(`Your website does not answer at ${handing.place} just now. Start it, and run this again. Nothing was changed`);
    }
    const at = await waysTo(handing, name, own);
    const pages = at.length === 0 ? null : await pagesAt(at[0], name);
    const before = pages === null ? null : await known(at[0], name, pages, wait);
    if (pages === null || before === null || before.size === 0) {
        throw new Error(`${name} does not answer, or lets nobody in who comes from this machine. So nobody could see here whether it still works afterwards`);
    }
    return { at, pages, before };
}

/** Whether a WordPress lies in a folder of that machine. */
export const isWordPressAt = (machine: Machine, folder: string): boolean => isWordPress(fileOn(machine, folder));

/** Whether the plugin is in a website itself already, behind its web server: it answers there by its key (keys.ts). */
export async function isInItself({ name, handing }: Found, key: string): Promise<boolean> {
    const digest = digestOf(`cantic-decoy-check:${key}`);
    return (await ask(placeFrom(handing.place) as Place, name, CHECK_PREFIX + digest.slice(0, 16)))?.holds === digestOf(digest);
}

/** What cannot go on, with the last lines of what a program said of it. */
function throwIf(wrong: string, what: string) {
    if (wrong !== "") {
        throw new Error(`${what}:\n${wrong.trim().split("\n").slice(-8).map((line) => `  ${line}`).join("\n")}`);
    }
}

/**
 * Puts the plugin in front of a website. Where an older one stands there, that ends first, and visitors go straight to the website until the new one is there. The web server is only told to read its settings
 * anew where they have to say something else. What goes wrong is thrown, and everything is as it was then.
 */
export async function putInFront(machine: Machine, found: Found, { at, pages, before }: Looked, its: Its, { tell, wait }: Telling): Promise<void> {
    const { name, server, handing } = found;
    const place = placeFrom(handing.place) as Place;
    const old = standingOn(machine).find((one) => one.name === name);
    const unit = unitFor(name);
    /** What takes each step back, the last one first. */
    const backs: (() => Promise<unknown> | void)[] = [];
    const put = (file: string, text: string, mode?: number) => {
        const was = textOn(machine, file);
        backs.push(() => (textOn(machine, file) === was ? undefined : write(machine, file, was, mode)));
        write(machine, file, text, mode);
    };
    const aside = old === undefined ? { files: [], left: [] } : asideFrom(machine, old, server, (await movedSince(machine, old))?.to);
    if (aside.left.length > 0) {
        throw new Error(aside.left.join("\n"));
    }
    const work = async () => {
        const port = old?.port ?? (await portFor(name, standingOn(machine)));
        const wanted = handing.withMaze(port, name);
        const files = [...wanted].map(([file, after]) => ({ file, before: aside.files.find((one) => one.file === file)?.text ?? takenOut(textOn(machine, file) ?? "", name).text, after }));
        const changes = [...new Map([...aside.files.map(({ file, text }) => [file, text] as const), ...wanted])].map(([file, text]) => ({ file, text, was: textOn(machine, file) })).filter(({ text, was: said }) => said !== text);
        let was = before;
        if (old !== undefined) {
            backs.push(() => void systemctl(machine, "restart", unit));
            throwIf(systemctl(machine, "stop", unit), "systemd does not end the older one");
            if (!(await comeBy(at, old, false, wait))) {
                throw new Error(`Visitors of ${name} still come by the older Cantic Maze`);
            }
            // How the website answers by itself. What the older one did to it is no measure for the new one.
            was = await known(at[0], name, pages, wait);
        }
        const standing: Standing = { name, number: its.number, webServer: server.name, place: handing.place, port, word: randomBytes(16).toString("hex"), at, files };

        // ---- The service, beside the website. Nobody comes by there yet.
        backs.push(() => void systemctl(machine, "daemon-reload"));
        put(fileFor(name, "json"), `${JSON.stringify(standing, null, 2)}\n`, 0o600);
        const sign = signOf(name);
        put(fileFor(name, "env"), withSettings(textOn(machine, fileFor(name, "env")) ?? "", { [HERE]: standing.word, [SIGN]: `${sign.folder}/${sign.file}`, [BEHIND]: server.name, [LEAVES_OUT]: handing.leavesOut === true ? "1" : "", [SAID_IN]: settingsSaid({ name, files: [...new Set([...wanted.keys(), ...handing.saysWhere])] }), ...its.settings }), 0o600);
        const ours = pluginAt(port);
        const isThere = async (): Promise<boolean> => (await ask(ours, name, hereAt(standing.word)))?.holds === digestOf(standing.word);
        let code = 0;
        for (const isPlain of [false, true]) {
            put(`${UNITS}/${unit}`, unitOf(standing, found, its.program, isPlain));
            backs.push(() => void (old === undefined && systemctl(machine, "disable", "--now", unit)));
            throwIf(systemctl(machine, "daemon-reload") || systemctl(machine, "enable", unit) || systemctl(machine, "restart", unit), "systemd does not start it");
            for (const until = Date.now() + STARTS_WITHIN_MS; !(await isThere()) && Date.now() < until; await wait(A_MOMENT_MS)) {
                code = Number(machine.run(["systemctl", "show", "-p", "ExecMainStatus", "--value", unit])?.said.trim() ?? 0);
                if (code > 0) {
                    break;
                }
            }
            if (!NO_ROOM(code)) {
                break;
            }
        }
        if (!(await isThere())) {
            throwIf(machine.run(["journalctl", "-u", unit, "-n", "12", "--no-pager", "-o", "cat"])?.said.trim() || `It ended with ${code}, and said nothing of why`, "Cantic Maze could not be started on this machine");
        }
        const through = await whatChanged(ours, name, await known(place, name, pages, wait), wait);
        throwIf(through, "Your website answers otherwise through Cantic Maze");
        tell("Started Cantic Maze beside it, for this machine alone. Your website answers through it as it does by itself.");

        // ---- From here on visitors come by.
        if (changes.length > 0) {
            const other = changes.find(({ file, was: said }) => textOn(machine, file) !== said);
            if (other !== undefined) {
                throw new Error(`Somebody else has changed ${other.file} meanwhile. Run this again once they are done`);
            }
            backs.push(() => void server.reload(), () => changes.forEach((one) => putBack(machine, name, one)));
            changes.forEach(({ file, text }) => write(machine, file, text));
            throwIf(server.whatIsWrong(), `${server.name} does not accept what was put into its settings`);
            throwIf(server.reload(), `${server.name} could not be told to read its settings anew`);
        }
        if (!(await comeBy(at, standing, true, wait, was.get("/")?.status))) {
            throw new Error(`Visitors of ${name} do not come by Cantic Maze, although ${server.name} was told so`);
        }
        throwIf(await whatChanged(at[0], name, was, wait, { path: hereAt(standing.word), holds: digestOf(standing.word) }), "Your website answered otherwise with Cantic Maze in front of it");
        tell(`${changes.length > 0 ? `Put it in front of your website, in ${changes.map(({ file }) => file).join(" and ")}` : `It took the place of the older one, and the settings of ${server.name} stay as they were`}. ${was.size} addresses of yours were compared, and each answers as it did before.`);
    };
    await machine.through(async () => {
        try {
            await work();
        } catch (error) {
            // From here on visitors go straight to the website, whatever its web server still goes by.
            systemctl(machine, "stop", unit);
            for (const back of backs.reverse()) {
                await back();
            }
            throw new Error(`${(error as Error).message}\nSo all of it was taken back, and your website is as it was`);
        }
    });
}

/** Has a file of the web server say what it said before ours was put in. Where somebody has written into it since, only ours goes out of it. */
function putBack(machine: Machine, name: string, { file, text, was }: { file: string; text: string; was: string | null }) {
    const now = textOn(machine, file);
    const { text: theirs, isWhole } = takenOut(now ?? "", name);
    if (now === text) {
        write(machine, file, was);
    } else if (now !== null && now !== was && isWhole) {
        write(machine, file, theirs);
    }
}

/** Whether systemd itself could not make the room that a service asks for, and never got to start it. Some containers let nobody have one. */
const NO_ROOM = (code: number): boolean => code >= 200 && code < 245;

const pluginAt = (port: number): Place => ({ protocol: "http:", host: "127.0.0.1", port });

/**
 * What the web server's files say without the plugin, and in words what stands in the way of that: what somebody has written into ours since and would lose, or has taken apart. at is where the website is known to be
 * by now.
 */
function asideFrom(machine: Machine, { name, files, place, port }: Standing, server: WebServer | undefined, at: Place | null = null): { files: { file: string; text: string }[]; left: string[]; moved: Moved | null } {
    const [left, marks]: [string[], string] = [[], `"# Cantic Maze for ${name} begins." and "ends."`];
    const known = files.map(({ file }) => file);
    const after = files.map((one) => one.after).join("\n");
    // Certbot copies all that Apache is told of a website into a file of its own, and ours with it.
    const copies = (server?.files() ?? []).filter((file) => !known.includes(file) && isIn(textOn(machine, file) ?? "", name));
    const moved = movedTo([...new Set([...known, ...copies, ...(server?.files() ?? [])])].flatMap((file) => textOn(machine, file) ?? []), name, placeFrom(place), port, at);
    const places = moved === null ? [] : [moved.to, moved.was, placeFrom(place), pluginAt(port)];
    const all = [...known, ...copies].flatMap((file) => {
        const [now, was] = [textOn(machine, file), files.find((one) => one.file === file)];
        if (now === null || now === was?.after) {
            return now === null || was === undefined ? [] : [{ file, text: was.before }];
        }
        const lost = writtenSince(now, after, name, places);
        const { text, isWhole } = takenOut(now, name, moved);
        if (lost.length > 0) {
            left.push(`In ${file}, somebody has written this between ${marks}, and it would be lost:\n${lost.map((line) => `  ${line}`).join("\n")}\nTake it out of there, and write it where it stays: outside of those lines, or into the remark "Before: …", which says what comes back. Then run this again`);
        } else if (!isWhole) {
            left.push(`In ${file}, take out what stands between ${marks.replace(/\."$/, '.",')} and put back what stood there before`);
        }
        return lost.length === 0 && isWhole ? [{ file, text }] : [];
    });
    return { files: all, left, moved };
}

/** The web server that a website's visitors come by. */
const serverOf = (machine: Machine, { webServer }: Standing): WebServer | undefined => webServersOn(machine).servers.find(({ name }) => name === webServer);

/** Where the plugin sends a website's visitors by now. It has seen what was written into the web server's files, and what of it came last. Null where it does not run. */
async function sendsTo({ name, port, word }: Standing): Promise<Place | null> {
    const answer = await ask(pluginAt(port), name, hereAt(word));
    return answer?.holds === digestOf(word) ? placeFrom(decodeURI(answer.sendsTo)) : null;
}

/** Where a website has moved to since this was put in front of it, as somebody has written it into its web server's settings. Null where it has not. */
export async function movedSince(machine: Machine, standing: Standing): Promise<Moved | null> {
    const [server, at] = [serverOf(machine, standing), await sendsTo(standing)];
    const { moved } = asideFrom(machine, standing, server, at);
    // Its owner's own line names the place of before, and ours another one. Where nobody has seen which of them was written last, it is where somebody answers.
    const isBack = at === null && moved !== null && !moved.comesBack && !(await answers(moved.to, standing.name)) && (await answers(moved.was, standing.name));
    return isBack ? asideFrom(machine, standing, server, moved.was).moved : moved;
}

/** What is said where nobody answers at the place where a website should be by now, and "" where it does. Where it has moved, somebody may have mistyped that place, or has yet to start it there. */
export async function whyGone({ name, place, webServer }: Standing, moved: Moved | null): Promise<string> {
    const at = moved?.to ?? placeFrom(place);
    if (at === null || (await answers(at, name))) {
        return "";
    }
    return moved === null
        ? `Your website does not answer at ${placeSaid(at)} just now. Start it`
        : `The settings of ${webServer} name ${placeSaid(at)} for your website by now, and it does not answer there. Start it there, or put the right place into them`;
}

/**
 * Has visitors go straight to a website, where that listens by now: takes ours out of its web server's settings, and leaves the plugin running with nobody coming by. What cannot be done by itself is given in words,
 * and then nothing was changed.
 */
export async function takeOut(machine: Machine, standing: Standing, { wait }: Pick<Telling, "wait">): Promise<string> {
    const { name, webServer, port } = standing;
    const server = serverOf(machine, standing);
    const moved = await movedSince(machine, standing);
    let to = moved?.to;
    const gone = moved === null ? "" : await whyGone(standing, moved);
    if (moved !== null && gone !== "") {
        if (moved.comesBack && (await answers(moved.was, name))) {
            // By the plugin its visitors still get there. Without it they would not.
            return `${gone}, and run this again. Nothing was changed.`;
        }
        // Into its owner's own line a place is only written where the website answers. Else that line stays as they have it.
        to = moved.comesBack ? moved.to : moved.was;
    }
    const why = asideFrom(machine, standing, server, to).left.join("\n") || (await whyNotRead(machine, webServer, wait));
    if (why !== "") {
        return why;
    }
    const at = await waysNow(machine, standing);
    return machine.through(async () => {
        // Somebody may have written into them since.
        const { files, left } = asideFrom(machine, standing, server, to);
        if (left.length > 0) {
            return left.join("\n");
        }
        const changes = files.map(({ file, text }) => ({ file, text, was: textOn(machine, file) })).filter(({ text, was }) => text !== was);
        changes.forEach(({ file, text }) => write(machine, file, text));
        const wrong = changes.length === 0 ? "" : server?.whatIsWrong() || server?.reload() || "";
        if (wrong !== "") {
            changes.filter(({ file, text }) => textOn(machine, file) === text).forEach(({ file, was }) => write(machine, file, was));
            return `Without it ${webServer} does not accept its settings any more, so nothing was changed:\n${wrong.split("\n").slice(-4).map((line) => `  ${line}`).join("\n")}`;
        }
        return server !== undefined && !(await comeBy(at, standing, false, wait)) ? `Visitors of ${name} still come by Cantic Maze, by something else in the settings of ${webServer}. Look for port ${port} in them, and run this again.` : "";
    });
}

/** Takes the plugin out from in front of a website, and away from the machine. What cannot be done by itself is given in words, and then nothing was changed. */
export const standAside = (machine: Machine, standing: Standing, telling: Pick<Telling, "wait">): Promise<string> =>
    machine.through(async () => {
        const why = await takeOut(machine, standing, telling);
        if (why === "") {
            const { name } = standing;
            systemctl(machine, "disable", "--now", unitFor(name));
            [`${UNITS}/${unitFor(name)}`, fileFor(name, "env"), fileFor(name, "json")].forEach((file) => write(machine, file, null));
            systemctl(machine, "daemon-reload");
        }
        return why;
    });

/** Whether visitors of a website come by the plugin. */
export const isInFront = async (machine: Machine, standing: Standing, wait: Telling["wait"]): Promise<boolean> => comeBy(await waysNow(machine, standing), standing, true, wait);
