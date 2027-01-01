// Keeps what stands in front of a website running (front.ts), come what may: every visitor comes by there.
//
//   cantic-maze cs_<the website's number> app:3000                   // the website runs somewhere else, and listens there
//   cantic-maze cs_<the website's number> -- bundle exec puma        // or it is started from here, and has its place taken at PORT
//
// There are two processes. One does the work. The other one starts it again at once when it ends, or when it does not answer any more, and holds the port meanwhile: whoever comes
// then waits for a moment and is not turned away. Where the one that works ends again and again, or cannot be started, everybody is passed on unseen for a while (relay.ts), and
// so they are for good where the website speaks something else than HTTP. The website comes before what guards it.

import { type ChildProcess, fork, spawn } from "node:child_process";
import * as net from "node:net";
import * as os from "node:os";

import type { StandOptions } from "./front.js";
import { aloneWith, isNumber } from "./keys.js";
import type { Listens } from "./moved.js";
import { type Place, placeFrom, placeSaid } from "./place.js";
import { portIn, portSet, settingsWith, withPort } from "./ports.js";
import { ownAddress, relayTo } from "./relay.js";

/** What is asked for on the command line. */
export interface Keeping {
    /** The website's number. It is empty where its key is set instead. */
    site: string;
    /** Where the website listens, as it was typed, and empty where it is started from here. */
    place: string;
    /** Where this listens. 0 where nobody has said it. */
    port: number;
    /** The setting that says it, and then the port above only holds where nothing else does: neither what starts the website, nor that. Empty where it holds in any case. */
    portName: string;
    host: string;
    /** What the website hears as its name from a web server that calls this by the place where it listens (front.ts). */
    called: string;
    /** What starts the website. */
    command: string[];
}

export const KEEPING = `Put in front of a website in any language

  cantic-maze <your website's number> <where it listens>       for example 3000, or app:3000
  cantic-maze <your website's number> -- <what starts it>      for example -- bundle exec puma

  cs_alone in place of the number: only the lock, and nothing is ever sent to us

  --port <number>      where to listen: 8080, or what PORT says. With PORT:3000 it is what the setting PORT says, or 3000
  --host <address>     at which address of this machine: all of them
`;

export function keepingFrom(argv: string[]): Keeping {
    const asked: Keeping = { site: "", place: "", port: 0, portName: "", host: "", called: "", command: [] };
    const rest = argv[0] === "front" ? argv.slice(1) : [...argv];
    const end = rest.indexOf("--");
    if (end >= 0) {
        asked.command = rest.splice(end).slice(1);
        if (asked.command.length === 0) {
            throw new Error("What starts your website goes after --");
        }
    }
    while (rest.length > 0) {
        const one = rest.shift() as string;
        if (one === "--called") {
            asked.called = rest.shift() ?? "";
        } else if (one === "--port" || one === "--host") {
            const value = rest.shift() ?? "";
            const [said, name = "", port = "0"] = /^(?:([A-Z][A-Z0-9_]*)(?::(?=\d)|$))?(\d{1,5})?$/.exec(value) ?? [];
            if (one === "--host") {
                asked.host = value;
            } else if (Number(port) < 65536 && (Number(port) > 0 || (name !== "" && said === name))) {
                [asked.port, asked.portName] = [Number(port), name];
            } else {
                throw new Error(`--port needs a number, and "${value}" is none`);
            }
        } else if (isNumber(one) || aloneWith(one) !== null) {
            asked.site = one;
        } else if (one.startsWith("-") || asked.place !== "") {
            throw new Error(`"${one}" is nothing that this knows`);
        } else if (placeFrom(one) === null) {
            throw new Error(`"${one}" is no place where a website listens. Give its port, such as 3000, or its name and port, such as app:3000`);
        } else {
            asked.place = one;
        }
    }
    if ((asked.place === "") === (asked.command.length === 0)) {
        throw new Error(asked.place === "" ? "Say where your website listens, such as 3000 or app:3000" : "Give either where your website listens, or what starts it after --");
    }
    return asked;
}

// ---- The website's own program, started from here.

/** What the first program of the container has taken aside: settings that are said to every program, or to every Node, and are only the website's (launcher/main.go). */
const itsOwn = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(env).map(([name, value]) => [name.replace(/^MAZE_ASIDE_/, ""), value]));

/** Where this listens, and 0 where nobody can say. A website that is started from here is asked for its own word first: what starts it, what is set for its kind alone, and then the setting that is named. */
function portFor({ port, portName, command }: Keeping, env: NodeJS.ProcessEnv): number {
    if (port !== 0 && portName === "") {
        return port;
    }
    const its = command.length > 0 ? portIn(command) || portSet(env, command) : 0;
    return its || Number(env[portName || "PORT"]) || port || (command.length > 0 ? 0 : 8080);
}

/** Whom alone the website believes who its visitors are, as servers in Python do, and "" where that may as well be this machine. It would believe nobody any more with something in between. */
export function believesOnly(command: string[], env: NodeJS.ProcessEnv, own = ownAddress()): string {
    const said = /--forwarded-allow-ips[\s=]+["']?([^\s"']+)/.exec(command.join(" "))?.[1] ?? env.FORWARDED_ALLOW_IPS ?? "";
    const all = said.split(",").map((one) => one.trim());
    const believed = new net.BlockList();
    for (const [address, bits] of all.map((one) => one.split("/")).filter(([address]) => net.isIPv4(address))) {
        believed.addSubnet(address, Math.min(Number(bits ?? 32), 32) || 0, "ipv4");
    }
    return all.every((one) => /^(?:127\.0\.0\.1|::1|localhost|)$/.test(one)) || all.includes("*") || (own !== "" && believed.check(own, "ipv4")) ? "" : said;
}

/** Ports that no machine hands out by itself, neither to a server nor to somebody who connects from there. A website that first goes to its database would now and then find its own port taken by that. */
const [FROM_PORT, PORTS] = [20_000, 10_000];
/** A port at which nobody listens. */
async function freePort(): Promise<number> {
    for (;;) {
        const port = FROM_PORT + Math.floor(Math.random() * PORTS);
        const isFree = await new Promise<boolean>((resolve) => {
            const server = net.createServer();
            server.once("error", () => resolve(false));
            server.listen(port, () => server.close(() => resolve(true)));
        });
        if (isFree) {
            return port;
        }
    }
}

// ---- The process that does the work.

/** So long it goes on with what is underway once it is told to stop. Docker waits for ten seconds, and then nobody is asked any more. */
const GOES_ON_FOR_MS = 8_000;
/** And so long where the website itself is over without having been told to stop. */
const SAYS_ON_FOR_MS = 2_000;
const HEARD_EVERY_MS = 1_000;

/** What says to a process that it is the one that works: where the website listens, and whether that is started from here: "new", or "known" where it was seen to speak HTTP before. */
const [PLACE, STARTS] = ["MAZE_PLACE", "MAZE_STARTS"];
/** And what the one that worked before has seen of where it moved to (moved.ts). */
const SEEN = "MAZE_SEEN";
/** And which process the website is. Should the one that started both be ended by force, nobody else would end it. */
const WEBSITE = "MAZE_WEBSITE";
/** The word by which whoever put this in front of a website sees that it is there (server.ts). */
export const HERE = "MAZE_HERE";
/** And the file that is there for as long as somebody is let in (front.ts). */
export const SIGN = "MAZE_SIGN";
/** And which web server there hands visitors over. */
export const BEHIND = "MAZE_BEHIND";
/** And whether that one leaves a place out for a while that has hung up on it (webserver.ts). */
export const LEAVES_OUT = "MAZE_LEAVES_OUT";
/** And which of its settings say where the website listens, which may be somewhere else tomorrow (moved.ts). */
export const SAID_IN = "MAZE_SETTINGS";

/** Where the website is to be looked for, where somebody writes that down. */
async function movesBy(settings: string, was: Place, { port, behind }: Pick<Listens, "port" | "behind">, tell: (word: string) => void): Promise<StandOptions["moves"]> {
    const { placesOf, seenFrom, seenSaid, settingsFrom } = await import("./moved.js");
    const { to, went } = placesOf(settingsFrom(settings), { was, saw: seenFrom(process.env[SEEN] ?? ""), port, behind, sees: (seen) => tell(`saw ${seenSaid(seen)}`) });
    return { to, went: (place) => (went(place), tell(`at ${placeSaid(place)}`)) };
}

async function work({ site, place: typed, port, host, called }: Keeping) {
    const { standBefore } = await import("./front.js");
    const [place, was] = [process.env[PLACE] ?? "", typed].map(placeFrom);
    if (place === null) {
        return;
    }
    // The other one may have ended just now. That is what "disconnect" says.
    const tell = (word: string) => void process.send?.(word, undefined, undefined, () => undefined);
    const [settings = "", behind = ""] = [process.env[SAID_IN], process.env[BEHIND]];
    const moves = settings === "" || was === null ? undefined : await movesBy(settings, was, { port, behind }, tell);
    let given = (_handle: object | null) => {};
    const held = { take: () => new Promise<object | null>((resolve) => ((given = resolve), tell("take"))), leave: () => tell("leave") };
    const starts = process.env[STARTS] ?? "";
    const isStarting = starts === "" ? undefined : { speaksElse: (what: string) => tell(`speaks ${what}`), isKnown: starts === "known" };
    const standing = standBefore({ place, moves, port, host: host || undefined, held, isStarting, called, here: process.env[HERE], sign: process.env[SIGN], behind, leavesOut: process.env[LEAVES_OUT] === "1", maze: site === "" ? {} : { site } });
    setInterval(() => tell("here"), HEARD_EVERY_MS).unref();
    process.on("message", (word, handle) => {
        if (word === "stop") {
            setTimeout(() => process.exit(), GOES_ON_FOR_MS).unref();
            void standing.close().then(() => process.exit());
        } else if (word === "ends soon") {
            standing.endsSoon();
        } else if (word === "port") {
            given(handle ?? { port, host: host || undefined });
        } else if (word === "no port") {
            given(null);
        }
    });
    // Each request has a net of its own (front.ts). Should something fall through all the same, it is one visitor's trouble, and no reason to break off what everybody else is doing.
    process.on("uncaughtException", (error) => console.log(`Something went wrong that nobody had thought of, and Cantic Maze goes on. Please tell team@cantic.ai: ${error.stack ?? String(error)}`));
    // The other one is gone, and nobody would start this one again.
    const isLeft = () => {
        const website = Number(process.env[WEBSITE]);
        try {
            if (website > 0) {
                process.kill(website, "SIGTERM");
            }
        } catch {
            // It has ended by itself.
        }
        process.exit();
    };
    process.on("disconnect", isLeft);
    if (!process.connected) {
        // It was gone before anybody here could hear of it.
        isLeft();
    }
    // What a signal means is for the other one to say. A terminal, and some platforms, send it to both.
    ["SIGTERM", "SIGINT", "SIGHUP"].forEach((signal) => process.on(signal, () => undefined));
}

// ---- The process that keeps it running.

/** Without a word for so long it is stuck. */
const STUCK_AFTER = 15;
/** What strangers send is read by a process that may do nothing else in the container: it goes by a number that nobody there has. */
const NOBODY = 65_532;
/** So many ends within so long are no accident. */
const [ENDS, WITHIN_MS] = [3, 60_000];
/** For so long everybody is passed on unseen then: a minute at first, twice as long each time after that, and never longer than ten. */
const [UNSEEN_MS, UNSEEN_AT_MOST_MS] = [60_000, 10 * 60_000];
/** One that ended right after its start is given a moment before the next. */
const [TOO_SOON_MS, A_MOMENT_MS] = [1_000, 1_000];
/** Signals that say something to a website's own server, such as to start its workers anew. */
const PASSED_ON = ["SIGHUP", "SIGQUIT", "SIGUSR1", "SIGUSR2", "SIGTTIN", "SIGTTOU", "SIGWINCH"] as const;

/** The port, taken by this process and listened at by the other one. The machine keeps whoever comes in a row for as long as one of the two has it. */
interface Handle {
    close(): void;
    getsockname(into: { port?: number }): number;
}
/** Node has this for processes that share a port among them, and says so only by its name. Without it the port is lost for the moment in which the other process starts. */
function taken(host: string, port: number): Handle | "busy" | undefined {
    const made = (net as { _createServerHandle?: (address: string | null, port: number, family: number, fd: number) => Handle | number })._createServerHandle?.(host || null, port, net.isIP(host), -1);
    if (typeof made !== "object") {
        return made === -os.constants.errno.EADDRINUSE ? "busy" : undefined;
    }
    // Where something else has the port that is only said once somebody listens, and to nobody where the handle was given away by then.
    const at: { port?: number } = {};
    made.getsockname(at);
    if (at.port === port) {
        return made;
    }
    made.close();
    return "busy";
}

async function hold(asked: Keeping) {
    const say = (line: string) => console.log(line);
    const isOwn = asked.command.length > 0;
    const env = itsOwn(process.env);
    const port = portFor(asked, env);
    let [place, seen] = [asked.place, ""];
    let website: ChildProcess | undefined;
    let worker: ChildProcess | undefined;
    /** One that is to end as soon as nobody is passed on unseen any more. */
    let relay: net.Server | undefined;
    let handle: Handle | undefined;
    let [isStopping, isToldToStop, isKnown, isAside] = [false, false, false, false];

    /** Nobody is let in any more, here or there. */
    const letGo = () => {
        handle?.close();
        relay?.close();
        [handle, relay] = [undefined, undefined];
    };
    /** Passes everybody on unseen: the website is there for them while nothing else works. */
    const passAll = () => {
        const to = placeFrom(place);
        if (relay !== undefined || to === null) {
            return;
        }
        const made = relayTo(to, isOwn);
        made.on("error", () => {
            // Something else has the port for now.
            relay = relay === made ? undefined : relay;
            setTimeout(() => worker?.connected === true || isStopping || passAll(), A_MOMENT_MS);
        });
        made.listen(handle ?? { port, host: asked.host || undefined });
        // It is closed with that one from here on.
        [relay, handle] = [made, undefined];
    };

    const run = ([program, ...words]: string[], settings: NodeJS.ProcessEnv) => {
        website = spawn(program, words, { stdio: "inherit", env: settings });
        website.on("error", (error: NodeJS.ErrnoException) => {
            if (website?.pid === undefined) {
                say(`"${program}" cannot be started: ${error.code === "ENOENT" ? "there is no such program here" : error.message}`);
                process.exit(127);
            }
        });
        // With the website all of it ends, and the way it did: whoever started this sees what they would have seen. What it had said to somebody by then still gets there.
        website.on("exit", (code, signal) => finish(() => process.exit(signal === null ? (code ?? 0) : 128 + os.constants.signals[signal]), isToldToStop ? GOES_ON_FOR_MS : SAYS_ON_FOR_MS));
    };
    /** Goes on with what is underway for so long, takes nothing new, and then it is over. */
    const finish = (end: () => void, within: number) => {
        const open = relay;
        isStopping = true;
        letGo();
        if (worker?.connected === true) {
            worker.once("exit", end);
            worker.send("stop");
        } else if (open !== undefined) {
            open.once("close", end);
        } else {
            end();
        }
        setTimeout(end, within);
    };

    const believed = isOwn ? believesOnly(asked.command, env) : "";
    const why = isOwn && port === 0 ? "Nobody said at which port it listens. Say it before the --, with --port 8000" : believed !== "" ? `It believes only ${believed} who its visitors are, and would hear it from Cantic Maze` : "";
    if (isOwn && why === "") {
        const other = await freePort();
        place = `http://localhost:${other}`;
        run(withPort(asked.command, port, other, asked.port !== 0 && asked.portName === ""), settingsWith(env, port, other, asked.command, asked.portName || undefined));
    } else if (isOwn) {
        say(`Your website is started the way it was before, and nobody stands in front of it. ${why}.`);
        run(asked.command, env);
    }

    const ends: number[] = [];
    let [unseenFor, isTried] = [UNSEEN_MS, false];
    let isNobody = process.getuid?.() === 0 && process.argv[1].startsWith("/maze/");
    const words = ["front", ...(asked.site === "" ? [] : [asked.site]), place, "--port", String(port), ...(asked.host === "" ? [] : ["--host", asked.host]), ...(asked.called === "" ? [] : ["--called", asked.called])];
    const start = () => {
        if (isStopping || isAside) {
            return;
        }
        const started = Date.now();
        let [silent, isOver] = [0, false];
        const over = (how: string) => {
            clearInterval(heard);
            if (isOver || isStopping || isAside) {
                return;
            }
            isOver = true;
            const now = Date.now();
            if (isNobody && !isKnown && now - started < TOO_SOON_MS) {
                // Not every machine lets one be nobody.
                isNobody = false;
                start();
                return;
            }
            ends.push(now);
            if ((ends.length >= ENDS && now - ends[ends.length - ENDS] < WITHIN_MS) || (isTried && now - started < WITHIN_MS)) {
                say(`Cantic Maze ended again and again (${how}). For ${unseenFor === UNSEEN_MS ? "a minute" : `${unseenFor / UNSEEN_MS} minutes`} it passes everybody on without looking at them, and then it is tried again. Please tell team@cantic.ai what stands above.`);
                passAll();
                ends.length = 0;
                isTried = true;
                setTimeout(start, unseenFor);
                unseenFor = Math.min(2 * unseenFor, UNSEEN_AT_MOST_MS);
                return;
            }
            if (now - started > UNSEEN_AT_MOST_MS) {
                [unseenFor, isTried] = [UNSEEN_MS, false];
            }
            say(`Cantic Maze ended (${how}), and is started again.`);
            setTimeout(start, now - started < TOO_SOON_MS ? A_MOMENT_MS : 0);
        };
        const heard = setInterval(() => {
            silent++;
            if (silent > STUCK_AFTER) {
                say("Cantic Maze did not answer any more, and is started again.");
                worker?.kill("SIGKILL");
            }
        }, HEARD_EVERY_MS);
        let made: ChildProcess;
        try {
            made = fork(process.argv[1], words, { ...(isNobody ? { uid: NOBODY, gid: NOBODY } : {}), env: { ...process.env, [PLACE]: place, [SEEN]: seen, [STARTS]: !isOwn ? "" : isKnown ? "known" : "new", [WEBSITE]: String(website?.pid ?? "") } });
        } catch (error) {
            over((error as Error).message);
            return;
        }
        worker = made;
        made.on("message", (word: string) => {
            silent = 0;
            if (word.startsWith("speaks ")) {
                say(`Your website ${word}, and Cantic Maze understands HTTP alone. So every connection is passed on to it unseen, and nobody is guarded. Put Cantic Maze behind whatever speaks HTTPS with your visitors, or take it out again.`);
                isAside = true;
                made.kill("SIGKILL");
                passAll();
            } else if (word.startsWith("at ")) {
                // The next one begins there, and so does whoever passes everybody on unseen.
                place = word.slice("at ".length);
            } else if (word.startsWith("saw ")) {
                seen = word.slice("saw ".length);
            } else if (word === "take") {
                isKnown = true;
                if (relay !== undefined) {
                    letGo();
                }
                const its = handle ?? taken(asked.host, port);
                if (its === "busy") {
                    made.send("no port");
                    return;
                }
                handle = its;
                made.send("port", handle as net.Server | undefined);
            } else if (word === "leave" && worker === made) {
                handle?.close();
                handle = undefined;
            }
        });
        // One that was never started ends with a word alone. What is said to one that has just ended is heard by nobody.
        made.on("error", (error) => made.pid === undefined && over(error.message));
        made.on("exit", (code, signal) => over(String(signal ?? code)));
    };
    if (why === "") {
        start();
    }

    const stop = (signal: "SIGTERM" | "SIGINT") => {
        if (isOwn) {
            // It ends as it would have, and is passed what is still underway until it has. Whoever says it twice means it: that is for the website to hear.
            isToldToStop = true;
            if (worker?.connected === true) {
                worker.send("ends soon");
            }
            if (!isSentToAll(signal)) {
                website?.kill(signal);
            }
            return;
        }
        if (isStopping) {
            // Whoever says it twice does not want to wait.
            process.exit();
        }
        finish(() => process.exit(), GOES_ON_FOR_MS + 1_000);
    };
    process.on("SIGTERM", () => stop("SIGTERM"));
    process.on("SIGINT", () => stop("SIGINT"));
    if (isOwn) {
        PASSED_ON.forEach((signal) => process.on(signal, () => isSentToAll(signal) || website?.kill(signal)));
    }
    // Without this process there is no website either.
    process.on("uncaughtException", (error) => say(`Something went wrong that nobody had thought of, and Cantic Maze goes on. Please tell team@cantic.ai: ${error.stack ?? String(error)}`));
}

/** Whether the website has such a signal already: a terminal gives it to everybody who was started from it, and Heroku to every process there is. Some servers take a second one for a last word. */
const isSentToAll = (signal: string): boolean => (["SIGINT", "SIGQUIT", "SIGWINCH"].includes(signal) && process.stdin.isTTY === true) || (signal === "SIGTERM" && process.env.DYNO !== undefined);

/**
 * Goes on where nobody reads any more what is said here: the log is gone, or the line to the server. That is no reason to end, and nothing to say a word about either. Nobody would read
 * that one, which would be the next thing to say, and so on without an end.
 */
export const goOnUnheard = () => [process.stdout, process.stderr].forEach((out) => out.on("error", () => undefined));

/** Runs until it is stopped. */
export async function keep(argv: string[]): Promise<void> {
    goOnUnheard();
    await (process.env[PLACE] === undefined || process.send === undefined ? hold : work)(keepingFrom(argv));
}

/** The same from a command line: what is wrong with it is said there. */
export const standAs = (argv: string[]): Promise<void> =>
    keep(argv).catch((error: unknown) => {
        console.log(`${(error as Error).message}\n\n${KEEPING}`);
        process.exitCode = 1;
    });
