// In front of a website in any language: a server that passes every visitor on to the website and every answer back, with the plugin in between.
//
//   npx @cantic/maze cs_<the website's number> 3000          // the website listens at port 3000 of this machine (cli.ts)
//
// To the website nothing changes. It is asked what was asked, to the letter, over as many connections as visitors have here, and what it says goes out as it said
// it. Nobody listens here while the website does not listen itself, so that a web server or a load balancer in front finds what it would have found there.

import * as fs from "node:fs";
import * as http from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import * as https from "node:https";
import * as dns from "node:dns";
import * as net from "node:net";
import type { Duplex } from "node:stream";
import * as tls from "node:tls";

import { bare, isHere, isPublicAddress } from "./address.js";
import { mazeNode, type NodeMazeOptions } from "./node.js";
import { isSamePlace, type Place, placeSaid, SENDS_TO } from "./place.js";
import { LOOKED_AFTER_MS, outsideOf, ownAddresses, shownBy, together } from "./relay.js";
import { within as soon } from "./small.js";

/** More than any website takes, so that it is the website itself that says when something is too large for it. */
const MOST_HEADERS = 256 * 1024;
/** A connection without a word on it stays for as long as the slowest load balancer in front would use it again. If it was closed here first, a visitor's request would be lost on the way. */
const IDLE_MS = 620_000;
/** How often it is tried whether the website listens again, and after how long its owner is told that it does not. */
const [TRIED_EVERY_MS, SAID_AFTER_MS] = [200, 5_000];
/** How often it is looked whether somebody has written down another place for it, and how long a place may take to let somebody in there. */
const [MOVED_EVERY_MS, REACHED_WITHIN_MS] = [250, 5_000];
/**
 * Once somebody has, the web server goes there any moment, and what listens at the old place is ended soon after that, with whatever it is in the middle of. So it is looked much more often then, and a little less often
 * the longer that is ago: for all that anybody knows those settings are never read.
 */
const [SOONEST_MS, LATEST_MS] = [50, 500];
/** For so long it is also looked before whoever Apache lets in is sent on, and nobody waits longer for that than the second of these. */
const [WRITTEN_LATELY_MS, LOOKED_WITHIN_MS] = [60_000, 100];
/** The same where the website is only just started: some take a minute for that. */
const STARTED_WITHIN_MS = 60_000;
/** Whoever asks while the website is starts anew is kept waiting for so long, and it is tried again so often. Nothing of theirs has been said to it by then. */
const [KEPT_FOR_MS, ASKED_AGAIN_MS] = [2_000, 100];
/** How long a name's address is taken for the same: a container that is made anew has another one. */
const NAMED_FOR_MS = 5_000;
/** How long one of several addresses may take to answer before the next one is tried. Node would wait for a quarter of a second, and a busy machine takes that long by itself. */
const NEXT_ADDRESS_AFTER_MS = 2_500;
/** So long it may take from a look at the sign to the visitor who was sent by it. */
const SIGN_SEEN_MS = 200;
/** A look at who is at the door is over in this time where nobody is, and so long is waited at the most for one at which nobody was. */
const [QUICK_LOOK_MS, LOOKED_FOR_MS] = [0.1, 2_000];
/** Whoever is still sending something once they have their answer is heard out: until they say nothing for so long, or for so long in all where nobody listens to it any more. */
const [HEARD_OUT_MS, HEARD_OUT_AT_MOST_MS] = [5_000, 30_000];
/** Whoever ends their side after the question hears the answer if it comes within that. Most who do that have left. */
const HALF_FOR_MS = 5_000;
/** A website that is only just started is asked something first, to see what it speaks. Nobody waits longer than that for an answer that takes its time, and it is asked so often before it is believed that it speaks something else. */
const [FIRST_ASKED_MS, FIRST_ASKED_TIMES] = [300, 5];

/** What is between two servers alone, and is said anew by whoever passes a request on. */
const BETWEEN_TWO = new Set(["connection", "keep-alive", "proxy-connection"]);
/** What is said of a request besides that, and was seen to here. */
const SEEN_TO = new Set([...BETWEEN_TWO, "upgrade", "http2-settings"]);
/** What whoever sent something that is not HTTP is told, by what is wrong with it. */
const REFUSED: Record<string, string> = { HPE_HEADER_OVERFLOW: "431 Request Header Fields Too Large", HPE_CHUNK_EXTENSIONS_OVERFLOW: "413 Payload Too Large", ERR_HTTP_REQUEST_TIMEOUT: "408 Request Timeout" };
const NOTHING = Buffer.alloc(0);
/** What goes wrong on a connection to the website once what was asked on it is over. Nobody is waiting for it, and Node listens to it only until then: an error that nobody listens for ends a server. */
const concernsNobody = () => undefined;
/** What can be asked once more, where the website closed a connection at the very moment that it was used again. */
const ASKED_TWICE = new Set(["GET", "HEAD", "OPTIONS"]);

/** What says that nobody listens there. Anything else may be this machine that has too much to do. */
const GONE = new Set(["ECONNREFUSED", "ENOENT", "ENOTFOUND", "EHOSTUNREACH", "EHOSTDOWN", "ENETUNREACH"]);
const isGone = (error: NodeJS.ErrnoException & { errors?: NodeJS.ErrnoException[] }): boolean => (error.errors ?? [error]).every(({ code }) => GONE.has(code ?? ""));

const isSent = ({ headers }: IncomingMessage): boolean => headers["transfer-encoding"] !== undefined || Number(headers["content-length"] ?? "0") > 0;

/** Whether somebody means to go on with a connection as with a wire, as a WebSocket does. Anything else that says so is a request like others. */
const isLive = ({ method, headers }: IncomingMessage): boolean => method === "GET" && headers.upgrade?.toLowerCase() === "websocket" && headers["sec-websocket-key"] !== undefined;

/** Headers one by one, as they came. */
function* pairs(raw: string[]): Generator<[name: string, value: string]> {
    for (let at = 0; at + 1 < raw.length; at += 2) {
        yield [raw[at], raw[at + 1]];
    }
}

/**
 * What a file is called, before how long it is. Where the length comes first Node takes the letters of the name apart once more: one in Turkish cannot be written then, and one in
 * French comes out in other letters. Nothing goes by the order of these two.
 */
function nameFirst(said: [name: string, value: string][]): [name: string, value: string][] {
    const at = (name: string) => said.findIndex(([one]) => one.toLowerCase() === name);
    const [length, file] = [at("content-length"), at("content-disposition")];
    if (length < 0 || file < length || /^[\x20-\x7e]*$/.test(said[file][1])) {
        return said;
    }
    const others = said.filter((_one, place) => place !== file);
    return [...others.slice(0, length), said[file], ...others.slice(length)];
}

/**
 * An address with letters beyond English in it as they are, which Node does not take: the way a browser would have written it. Many a program sends them so, and nearly every
 * website understands them. Null where there is nothing of the kind.
 */
export function inLetters(first: Buffer | undefined): Buffer | null {
    const end = first?.indexOf("\n") ?? -1;
    const line = first?.toString("latin1", 0, end) ?? "";
    if (first === undefined || !/^[A-Z]{3,20} [^ ]*[\x80-\xff][^ ]* HTTP\/1\.[01]\r?$/.test(line)) {
        return null;
    }
    const written = line.replace(/[\x80-\xff]/g, (one) => `%${one.charCodeAt(0).toString(16).toUpperCase()}`);
    return Buffer.concat([Buffer.from(written, "latin1"), first.subarray(end)]);
}

/** What the website is told of a request: what came with it, and who sent it where nobody in front has said so. */
export function toldTo(req: Pick<IncomingMessage, "rawHeaders" | "method"> & { httpVersion?: string; socket: { remoteAddress?: string; localPort?: number } }, place: Place, isWire: boolean, called = ""): string[] {
    const all = [...pairs(req.rawHeaders)];
    const inPieces = all.some(([name]) => name.toLowerCase() === "transfer-encoding");
    const told = all.filter(([name, value]) => {
        const one = name.toLowerCase();
        // What comes after the last piece can only be told of where there are pieces, and whoever waits for a word before they go on was given it.
        return (isWire || !SEEN_TO.has(one)) && (one !== "trailer" || inPieces) && (one !== "expect" || value.toLowerCase() !== "100-continue");
    });
    const has = (name: string) => told.some(([one]) => one.toLowerCase() === name);
    const name = told.find(([one]) => one.toLowerCase() === "host");
    if (called !== "" && name?.[1] === `127.0.0.1:${req.socket.localPort}`) {
        name[1] = called;
    }
    if (!has("host") && req.httpVersion !== "1.1") {
        // The older way of asking does without, and the newer one that is used from here on does not.
        told.unshift(["Host", place.socketPath === undefined && place.port !== 80 ? `${place.host}:${place.port}` : place.host]);
    }
    if (!has("content-length") && !has("transfer-encoding") && !["GET", "HEAD", "OPTIONS", "DELETE", "TRACE"].includes(req.method ?? "GET")) {
        // It brought nothing. Node would say that something is to come, which not every server understands.
        told.push(["Content-Length", "0"]);
    }
    // A server of the website's own in front has written down who it was. Whoever connects from the open internet stands in no list yet, nor does anybody where there is
    // none, and the website would only see this server.
    const peer = bare(req.socket.remoteAddress ?? "");
    const last = [...told].reverse().find(([name]) => name.toLowerCase() === "x-forwarded-for");
    if (isPublicAddress(peer) || (last === undefined && peer !== "" && !isHere(peer))) {
        if (last === undefined) {
            told.push(["X-Forwarded-For", peer]);
        } else {
            last[1] = `${last[1]}, ${peer}`;
        }
    }
    return nameFirst(told).flat();
}

/** The address at which it is seen whether a website's visitors come by here. It looks like no other, so that a web server hands it over like any that it has no file for. */
export const hereAt = (word: string): string => `/cantic-maze-${word}`;

/** What a visitor is told of an answer: what the website said, but for what was between the website and this server. */
function toldBack(its: IncomingMessage, isOld: boolean): string[] {
    const inPieces = /\bchunked\b/i.test(its.headers["transfer-encoding"] ?? "");
    // Before version 1.1 of HTTP nobody understands an answer in pieces, nor anything that is said after them. One that says both how long it is and that it comes in
    // pieces is wrong about the first.
    const left = new Set([...BETWEEN_TWO, ...(inPieces ? ["content-length"] : []), ...(isOld || !inPieces ? ["transfer-encoding"] : []), ...(inPieces && !isOld ? [] : ["trailer"])]);
    return nameFirst([...pairs(its.rawHeaders)].filter(([name]) => !left.has(name.toLowerCase()))).flat();
}

/** Starts an answer the way the website did. What Node refuses to write down is left out: other servers would have passed it on, and nothing a browser needs is written like that. */
function begin(res: ServerResponse, its: IncomingMessage, said: string[]) {
    res.sendDate = false;
    try {
        res.writeHead(its.statusCode ?? 502, its.statusMessage, said);
    } catch {
        const written = [...pairs(said)].filter(([name, value]) => {
            try {
                http.validateHeaderName(name);
                http.validateHeaderValue(name, value);
                return true;
            } catch {
                return false;
            }
        });
        res.writeHead(its.statusCode ?? 502, written.flat());
    }
}

/** Finds the address of a name, and keeps it for a moment: a website is asked often, and by some names every question is one over the network as well. */
function finding(): { lookup: net.LookupFunction; hold: (name: string, address: string) => void; forget: () => void } {
    const known = new Map<string, { addresses: dns.LookupAddress[]; until: number }>();
    return {
        lookup(name, { all }, tell) {
            const say = (addresses: dns.LookupAddress[]) => (all === true ? tell(null, addresses) : tell(null, addresses[0].address, addresses[0].family));
            // This machine, whatever it takes the name for. Some websites listen by the newer way of writing its address alone.
            const here = name === "localhost" ? [{ address: "127.0.0.1", family: 4 }, { address: "::1", family: 6 }] : undefined;
            const before = known.get(name);
            const addresses = before !== undefined && Date.now() < before.until ? before.addresses : here;
            if (addresses !== undefined) {
                process.nextTick(say, addresses);
                return;
            }
            dns.lookup(name, { all: true }, (error, found) => {
                if (error !== null || found.length === 0) {
                    tell(error ?? Object.assign(new Error(`${name} has no address`), { code: "ENOTFOUND" }), "", 0);
                    return;
                }
                known.set(name, { addresses: found, until: Date.now() + NAMED_FOR_MS });
                say(found);
            });
        },
        /** The website was found at this one of them. The others need not be tried, for as long as it is there. */
        hold: (name, address) => void known.set(name, { addresses: [{ address, family: net.isIP(address) }], until: Infinity }),
        forget: () => known.clear(),
    };
}

export interface StandOptions {
    /** Where the website listens. */
    place: Place;
    /** Says where it is to be looked for by now, the first place before the others, where somebody may have written down another one since (moved.ts). went hears where it was found then. */
    moves?: { to: () => Promise<Place[]>; went: (place: Place) => void };
    /** Where this one does, in its place. */
    port: number;
    host?: string;
    /** Gives what to listen at where somebody else holds the port (keep.ts), or null where something else has it, and hears when nobody listens there any more. */
    held?: { take: () => Promise<object | null>; leave: () => void };
    /**
     * Where the website is started together with this, and has given it its place: hears that it speaks something else than HTTP, such as HTTPS. Nobody can stand in front
     * of that. Such a website was asked by others than its own machine until now, and what it lets nobody else do it must not let everybody do from now on: so whoever
     * comes from elsewhere does so for the website as well. isKnown is whether it was seen before that it speaks HTTP.
     */
    isStarting?: { speaksElse: (what: string) => void; isKnown: boolean };
    /** What the plugin goes by. Null to pass everything on without it. */
    maze: NodeMazeOptions | null;
    /** What the website hears as its name where a web server calls this by the place where it listens, as Apache does. Empty for that very word. */
    called?: string;
    /** A word that nobody else knows. Whoever put this in front of a website asks for it by the website's address, and sees that its visitors come by here (server.ts). */
    here?: string;
    /** A file that is there for as long as somebody is let in here. A web server that sends visitors on by a look at that has nobody lose a form over it: caddy.ts says why. */
    sign?: string;
    /** Which web server on the same machine hands visitors to this one: "nginx", "Caddy" or "Apache" (machine.ts). Empty where it is none of these. */
    behind?: string;
    /** Whether that one sends nobody here for a moment after a question that got no answer (webserver.ts). */
    leavesOut?: boolean;
    /** Tells the owner something, in the log. */
    say?: (line: string) => void;
}

export interface Standing {
    /** Where it listens, once the website does. */
    address(): net.AddressInfo | null;
    /** Hears that the website was told to stop: from then on it is over here as soon as it is there. */
    endsSoon(): void;
    /** Goes on with what is underway, and takes nothing new. */
    close(): Promise<void>;
}

/** What a visitor's connection has on the website's side. */
interface Theirs {
    agent: http.Agent;
    /** Whether they have signed in on this very connection, as Windows networks do. Then all of it goes over the one. */
    isSignedIn: boolean;
    /** What they asked last, and what was asked of the website for it. */
    question?: IncomingMessage;
    asked?: http.ClientRequest;
    /** Whether its answer says itself where it ends, and does not leave that to the end of the connection. */
    isMeasured?: boolean;
}

/** Why nobody could be reached at the website's place, as far as that is known. */
const whyOf = (error: NodeJS.ErrnoException): string => ({ ECONNREFUSED: "nobody listens there", ETIMEDOUT: "nobody answers there", ENOTFOUND: "there is no such name", EAI_AGAIN: "the name cannot be looked up just now", ENOENT: "there is no such file", EACCES: "that file may not be opened" })[error.code ?? ""] ?? (error.code ?? error.message);

export function standBefore({ place, moves, port, host, held, isStarting, maze, called = "", here = "", sign = "", behind = "", leavesOut = false, say = (line) => console.log(line) }: StandOptions): Standing {
    const { lookup, hold, forget } = finding();
    const scheme = place.protocol === "https:" ? https : http;
    const howToReach = (to: Place) => ({
        ...(to.socketPath !== undefined ? { socketPath: to.socketPath } : { host: to.host, port: to.port, lookup, autoSelectFamilyAttemptTimeout: NEXT_ADDRESS_AFTER_MS }),
        ...(scheme === https ? shownBy(to) : {}),
        setHost: false,
        // The website's own word is taken as it is, also where a server is not careful in how it writes.
        insecureHTTPParser: true,
        maxHeaderSize: MOST_HEADERS,
    });
    /** Where the website listens at this moment, how it is asked there, and what that place is called. */
    let [now, reach, said] = [place, howToReach(place), placeSaid(place)];
    /** What it hears as its name. Where its web server calls it by its place, that is the one of now. */
    const nameNow = (): string => {
        const [then, by] = [place, now].map((one) => (one.socketPath === undefined ? placeSaid(one).replace(/^https?:\/\//, "") : one.host));
        return called === then ? by : called;
    };
    // On a Linux server without a container it is brought up to date and taken out in a way of its own (server.ts), and the owner's page says how.
    const plugin = maze === null ? null : mazeNode({ kind: sign === "" ? "front" : "server", ...maze });
    /** What says that a request is this server's own, to see whether it comes back here. */
    const own = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    let isClosing = false;
    let isEnding = false;
    let isRound = false;
    let isOpen = false;
    let isTrying = false;
    let isLooking = false;
    let wasThere = false;
    /** The look that goes on just now whether the website is somewhere else. And since when another place is written down that its web server does not go by yet, or null. */
    let look: Promise<void> | null = null;
    let writtenSince: number | null = null;
    /** The connections that are only used after such a look. */
    const lookedFor = new WeakMap<net.Socket, Promise<void>>();
    /** The address of this machine that whoever comes from elsewhere asks the website from. Empty where that is all the same, or where it has none. */
    let outside = "";

    /**
     * What a visitor's connection has on the website's side: one of its own. The website sees as many as it did before, what it keeps by connection stays with
     * whom it is for, and one of them takes no other's turn.
     */
    const theirs = new WeakMap<net.Socket, Theirs>();
    function theirsOn(socket: net.Socket): Theirs {
        const known = theirs.get(socket);
        if (known !== undefined) {
            return known;
        }
        const made: Theirs = { agent: new scheme.Agent({ keepAlive: true, maxSockets: 1 }), isSignedIn: false };
        theirs.set(socket, made);
        // Nobody is there any more to say anything to.
        socket.once("close", () => {
            theirs.delete(socket);
            const { question, asked, agent } = made;
            const leaves = () => {
                asked?.destroy();
                agent.destroy();
            };
            if (asked?.socket?.connecting === false && !asked.destroyed && !asked.writableFinished && question?.complete === true && isSent(question)) {
                // They have sent all of it, and the end is still on its way: a website may answer before that, and go on reading. Or it hangs up on it.
                const timer = setTimeout(leaves, HEARD_OUT_AT_MOST_MS).unref();
                asked.once("finish", leaves).once("close", () => {
                    clearTimeout(timer);
                    leaves();
                });
            } else {
                leaves();
            }
        });
        return made;
    }
    /** For what is only said once, and is long: a new connection each time. It stays until both have said everything, for a website may answer before it has heard all. */
    const once = new scheme.Agent({ keepAlive: true });
    once.keepSocketAlive = () => false;

    /** Whatever goes wrong with one request is that request's alone. Nobody else is to hear of it, and nobody may stop this server with one. */
    function within<Args extends unknown[]>(req: IncomingMessage, res: ServerResponse, does: (...args: Args) => void): (...args: Args) => void {
        return (...args) => {
            try {
                does(...args);
            } catch (error) {
                say(`${req.method} ${(req.url ?? "").split("?")[0].slice(0, 200)} could not be passed on: ${(error as Error).message}`);
                try {
                    if (res.headersSent) {
                        req.socket.destroy();
                    } else {
                        res.writeHead(502, { "content-type": "text/plain" }).end("Bad Gateway\n");
                    }
                } catch {
                    req.socket.destroy();
                }
            }
        };
    }

    /** Ends a connection after a while, unless it is over by then. */
    function leaveAfter(socket: net.Socket, ms: number, isWanted = () => true) {
        if (!socket.destroyed) {
            const timer = setTimeout(() => isWanted() && socket.destroy(), ms).unref();
            socket.once("close", () => clearTimeout(timer));
        }
    }

    /** Asks the website, and answers with what it says. */
    function passOn(req: IncomingMessage, res: ServerResponse) {
        const isWire = isLive(req);
        const hasBody = isSent(req);
        const isRepeatable = ASKED_TWICE.has(req.method ?? "") && !hasBody && !isWire;
        const its = theirsOn(req.socket);
        const since = Date.now();
        const isOver = () => res.destroyed || req.socket.destroyed;
        const isFar = !isHere(req.socket.remoteAddress ?? "");
        const ask = (agent: http.Agent | false) => {
            const from = outside !== "" && isFar ? { localAddress: outside } : {};
            let isAnswered = false;
            let isThere = false;
            const up = scheme.request({ ...reach, ...from, method: req.method, path: req.url, headers: toldTo(req, now, isWire, nameNow()), agent });
            its.question = req;
            its.asked = up;
            its.isMeasured = false;
            up.maxHeadersCount = 0;
            up.setNoDelay(true);
            up.setSocketKeepAlive(true, LOOKED_AFTER_MS);
            up.on("socket", (socket) => {
                socket.off("error", concernsNobody).on("error", concernsNobody);
                const isBegun = () => {
                    isThere = true;
                    if (hasBody) {
                        send(up, socket);
                    }
                };
                if (socket.connecting) {
                    socket.once(scheme === https ? "secureConnect" : "connect", isBegun);
                } else if (!socket.destroyed) {
                    // One that failed on the spot, before anybody could listen to it, never got there.
                    isBegun();
                }
            });
            up.on("information", ({ statusCode, headers: { link } }) => {
                // What a page will need, said before the page itself.
                if (statusCode === 103 && link !== undefined && !res.headersSent) {
                    try {
                        res.writeEarlyHints({ link });
                    } catch {
                        // It was only a hint.
                    }
                }
            });
            up.on("response", within(req, res, (its: IncomingMessage) => {
                isAnswered = true;
                giveBack(req, res, its);
            }));
            up.on("upgrade", within(req, res, (its: IncomingMessage, socket: Duplex, first: Buffer) => {
                isAnswered = true;
                join(req, res, its, socket, first);
            }));
            up.on("error", (error: NodeJS.ErrnoException) => {
                if (isAnswered || isOver()) {
                    return;
                }
                if (isThere && up.reusedSocket && isRepeatable) {
                    ask(false);
                    return;
                }
                if (!isThere) {
                    void missing();
                    // It was not said a word. While a website starts anew whoever comes waits for a moment, and is not turned away.
                    if (!isEnding && Date.now() - since < KEPT_FOR_MS) {
                        setTimeout(() => isOver() || within(req, res, ask)(agent), ASKED_AGAIN_MS);
                        return;
                    }
                }
                const isUnreadable = error.code?.startsWith("HPE_") === true;
                if (isUnreadable) {
                    say(`What your website at ${said} answered to ${req.method} ${(req.url ?? "").split("?")[0]} is not HTTP as it is written (${error.code}). The visitor was told so with a 502.`);
                }
                if (isThere && leavesOut) {
                    // What it says itself where it gets no answer, and everybody still comes by here.
                    res.writeHead(502, { "content-length": "0" }).end();
                } else if (isThere && (behind === "nginx" || behind === "Caddy")) {
                    // Where somebody hangs up they hand the same request over once more, and to the website itself. With what they cannot read they do not, and show the page that its owner has for such a moment.
                    req.socket.end("HTTP/1.1 502 Bad Gateway\r\nyour-website-hung-up-without-an-answer\0\r\n\r\n");
                } else if (isUnreadable && behind === "") {
                    res.writeHead(502, { "content-type": "text/plain" }).end("Bad Gateway\n");
                } else {
                    // The website took no request, or said nothing to it, and that is what the visitor sees: nobody has said anything.
                    req.socket.destroy();
                }
            });
            if (!hasBody) {
                up.end();
            }
        };
        const send = (up: http.ClientRequest, socket: net.Socket) => {
            // Once the answer is there Node says no more when there is room for the rest, though the website may still be reading.
            const room = () => void up.emit("drain");
            socket.on("drain", room);
            up.once("close", () => socket.off("drain", room));
            req.on("error", () => up.destroy());
            req.once("end", () => {
                if (req.rawTrailers.length > 0) {
                    sayAfter(up, req.rawTrailers);
                }
            });
            // Node lets the rest go by once the answer is over, unless more was asked for until then. Where much came before the website was reached, the first of it may be all that was taken.
            req._read(0);
            req.pipe(up);
            up.once("close", () => {
                if (!req.complete) {
                    // The website had heard enough. What is still on its way here is let go by, so that its answer gets through.
                    req.unpipe(up);
                    req.resume();
                    leaveAfter(req.socket, HEARD_OUT_AT_MOST_MS, () => !req.complete);
                }
            });
        };
        its.isSignedIn ||= /^(?:ntlm|negotiate)\b/i.test(req.headers.authorization ?? "");
        // Whoever has nothing more to say has the website close the connection. The side that does so keeps its port for a minute, and here thousands a second may come by.
        ask((isRepeatable || its.isSignedIn) && res.shouldKeepAlive && !isWire ? its.agent : hasBody && !isWire ? once : false);
    }

    /** Says what comes after the last piece. What cannot be written down is left out: next to nobody reads it, and what came before is whole. */
    function sayAfter(to: ServerResponse | http.ClientRequest, raw: string[]) {
        try {
            to.addTrailers([...pairs(raw)] as unknown as http.OutgoingHttpHeaders);
        } catch {
            // Letters that Node does not write.
        }
    }

    function giveBack(req: IncomingMessage, res: ServerResponse, its: IncomingMessage) {
        let isBegun = false;
        theirsOn(req.socket).isMeasured = its.headers["content-length"] !== undefined || its.headers["transfer-encoding"] !== undefined;
        begin(res, its, toldBack(its, req.httpVersionMajor === 1 && req.httpVersionMinor === 0));
        its.on("error", () => undefined);
        its.once("data", () => (isBegun = true));
        its.once("end", () => {
            isBegun = true;
            if (its.rawTrailers.length > 0 && res.chunkedEncoding) {
                sayAfter(res, its.rawTrailers);
            }
        });
        its.once("close", () => {
            if (!its.complete) {
                // It broke off in the middle, and that is told the only way there is: the connection ends before the answer does.
                (res.socket as net.Socket | null)?.destroySoon();
            }
        });
        its.pipe(res);
        // What an answer begins with may be all there is for a long while. Node's own way of sending that ahead writes every letter beyond English in two.
        setImmediate(() => isBegun || res.writableEnded || res.destroyed || res.write(NOTHING));
    }

    /** Puts a visitor's connection and the website's together: from here on nobody reads along. */
    function join(req: IncomingMessage, res: ServerResponse, its: IncomingMessage, website: Duplex, first: Buffer) {
        const visitor = req.socket;
        res.detachSocket(visitor);
        ["readable", "end"].forEach((name) => visitor.removeAllListeners(name));
        const head = [...pairs(its.rawHeaders)].map(([name, value]) => `${name}: ${value}\r\n`).join("");
        visitor.write(`HTTP/1.1 ${its.statusCode} ${its.statusMessage}\r\n${head}\r\n`, "latin1");
        visitor.write(first);
        together(visitor, website);
    }

    /** Whoever was let in while this server only sees to it that nobody is left at the door. They are answered right after that. */
    let letIn: (() => void)[] | null = null;
    const answers = (req: IncomingMessage, res: ServerResponse) => {
        if (letIn !== null) {
            letIn.push(() => answers(req, res));
        } else if (req.headers["x-maze-self"] === own) {
            isRound = true;
            res.end();
        } else if (here !== "" && req.url === hereAt(here)) {
            // By the last word on it, also where the web server has yet to hear of that.
            void places().then((all) => res.writeHead(200, { "content-type": "text/plain", "cache-control": "no-store", [SENDS_TO]: encodeURI(placeSaid(all.at(-1) ?? now)) }).end(here));
        } else if (plugin === null) {
            goesOn(req, res);
        } else {
            void plugin(req, res, () => queueMicrotask(() => goesOn(req, res)));
        }
    };
    /** On to the website, and for some only once it was looked where that is by now. */
    function goesOn(req: IncomingMessage, res: ServerResponse) {
        const goes = () => within(req, res, passOn)(req, res);
        const isLooked = lookedFor.get(req.socket);
        if (isLooked === undefined) {
            goes();
            return;
        }
        lookedFor.delete(req.socket);
        void soon(isLooked, LOOKED_WITHIN_MS).then(goes);
    }
    /** The last answer that is not over yet on each connection. */
    const underway = new WeakMap<net.Socket, ServerResponse>();

    /**
     * Ends a connection so that what was said on it last gets there. If one is closed with something on it that nobody has read, the other side hears that it is broken, and
     * may lose the answer over that. So whoever is still sending is heard out, by the website for as long as it listens.
     */
    function endsWell(socket: net.Socket) {
        const atOnce = socket.destroySoon.bind(socket);
        socket.destroySoon = () => {
            const req = underway.get(socket)?.req;
            if (req === undefined || req.complete || socket.readableEnded || socket.destroyed) {
                atOnce();
                return;
            }
            const { asked, isMeasured } = theirsOn(socket);
            const hearsOut = () => {
                socket.end();
                socket.setTimeout(HEARD_OUT_MS);
                req.resume();
            };
            req.once("end", atOnce);
            if (asked?.closed === false && isMeasured === true) {
                asked.once("close", hearsOut);
            } else {
                hearsOut();
            }
        };
    }

    // Without a word of its own on how long a connection stays: whoever is caught would see by it that another server answers than the website's.
    const its = { maxHeaderSize: MOST_HEADERS, requestTimeout: 0, headersTimeout: LOOKED_AFTER_MS, requireHostHeader: false, keepAliveTimeout: 0, keepAlive: true, keepAliveInitialDelay: LOOKED_AFTER_MS, shouldUpgradeCallback: isLive };
    const asks = (req: IncomingMessage, res: ServerResponse) => {
        const { socket } = req;
        const before = underway.get(socket);
        socket.setTimeout(0);
        underway.set(socket, res);
        res.once("close", () => {
            if (underway.get(socket) === res) {
                underway.delete(socket);
                socket.setTimeout(IDLE_MS);
            }
        });
        if (before === undefined) {
            answers(req, res);
        } else {
            // Whoever does not wait for one answer before they ask the next thing is answered in turn: the second may go by what the first has changed.
            before.once("close", () => socket.destroyed || answers(req, res));
        }
    };
    const server = http.createServer(its, asks);
    server.maxHeadersCount = 0;
    // What somebody expects of the website is for the website to say.
    server.on("checkExpectation", asks);
    (server as http.Server & { httpAllowHalfOpen: boolean }).httpAllowHalfOpen = true;
    server.on("connection", (socket) => {
        endsWell(socket);
        if (behind === "Apache" && writtenSince !== null && performance.now() - writtenSince < WRITTEN_LATELY_MS) {
            // While it goes over to other settings it lets nobody in for up to a second, and then all of them at once. What listened at the old place may be ended at that very moment.
            lookedFor.set(socket, looks());
        }
        socket.once("end", () => {
            if (underway.get(socket)?.req.complete === false) {
                // What was only half said is never said to its end.
                socket.destroy();
            } else {
                leaveAfter(socket, HALF_FOR_MS);
            }
        });
    });
    server.on("clientError", ({ code = "", rawPacket }: NodeJS.ErrnoException & { rawPacket?: Buffer }, socket: net.Socket) => {
        const anew = code === "HPE_INVALID_URL" && underway.get(socket) === undefined ? inLetters(rawPacket) : null;
        if (anew !== null) {
            // As far as Node knows this connection is over, and another one begins with the same words in other letters.
            socket.emit("close");
            socket.removeAllListeners();
            socket.pause();
            socket.unshift(anew);
            server.emit("connection", socket);
            socket.resume();
            return;
        }
        if (socket.writable && underway.get(socket)?.headersSent !== true) {
            socket.write(`HTTP/1.1 ${REFUSED[code] ?? "400 Bad Request"}\r\nConnection: close\r\n\r\n`);
        }
        socket.destroySoon();
    });
    server.on("upgrade", (req: IncomingMessage, socket: net.Socket, first: Buffer) => {
        // Before version 24.9 and 22.21 of Node whatever names another protocol comes by here. What it brings nobody has read, and nobody can here.
        socket.on("error", () => undefined);
        const before = underway.get(socket);
        if (before !== undefined) {
            // Somebody has not waited for the answer to what they asked first, as everybody does who wants a wire. They have that one, and then it is over.
            before.once("close", () => socket.destroySoon());
            return;
        }
        if (!isLive(req) && isSent(req)) {
            socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
            return;
        }
        socket.setTimeout(0);
        if (first.length > 0) {
            socket.unshift(first);
        }
        // Nobody reads on this connection until the website has agreed. Whoever leaves before that has to be noticed all the same.
        socket.on("readable", () => void (socket.readableLength === 0 && socket.read()));
        socket.once("end", () => socket.destroy());
        const res = new http.ServerResponse(req);
        res.shouldKeepAlive = false;
        res.assignSocket(socket);
        res.once("finish", () => {
            res.detachSocket(socket);
            socket.destroySoon();
        });
        answers(req, res);
    });
    /** Puts the sign up, or takes it down. */
    const show = (isLetIn: boolean) => {
        try {
            if (sign !== "" && isLetIn) {
                fs.writeFileSync(sign, "");
            } else if (sign !== "") {
                fs.rmSync(sign, { force: true });
            }
        } catch {
            // Visitors go straight to the website then, past this one.
        }
    };
    let lastSaid = "";
    const cannotListen = ({ code, message }: { code?: string; message: string }) => {
        isOpen = false;
        show(false);
        held?.leave();
        const why = code === "EACCES" ? "may not be used here" : code === "EADDRINUSE" ? "is taken by something else" : `cannot be used (${message})`;
        if (why !== lastSaid) {
            lastSaid = why;
            say(`Port ${port} ${why}, so Cantic Maze cannot listen there. Free it, or give another one: --port ${port + 1}`);
        }
        setTimeout(() => void waitFor(), 5 * TRIED_EVERY_MS);
    };
    server.on("error", cannotListen);

    /** Tries whether somebody listens at a place, and at which of its addresses that is. */
    const reached = (at: Pick<Place, "host" | "port" | "socketPath">) =>
        new Promise<{ error: NodeJS.ErrnoException | null; address: string }>((resolve) => {
            const socket = net.connect(at.socketPath !== undefined ? { path: at.socketPath } : { host: at.host, port: at.port, lookup });
            socket.once("connect", () => {
                resolve({ error: null, address: socket.remoteAddress ?? "127.0.0.1" });
                socket.destroy();
            });
            socket.once("error", (error) => resolve({ error, address: "" }));
            socket.setTimeout(REACHED_WITHIN_MS, () => socket.destroy(Object.assign(new Error("nobody answers there"), { code: "ETIMEDOUT" })));
        });

    /** Where the website is to be looked for. Where that cannot be found out it is where it was. */
    const places = async (): Promise<Place[]> => (moves === undefined ? [now] : await moves.to().catch(() => [now]));

    /** Goes to the first of the website's places where somebody listens. Where nobody does it stays, and says why nobody can be reached where the website should be. */
    async function goAlong(): Promise<{ error: NodeJS.ErrnoException; where: string } | null> {
        let nobody: { error: NodeJS.ErrnoException; where: string } | null = null;
        for (const one of await places()) {
            const { error, address } = await reached(one);
            if (error !== null) {
                nobody ??= { error, where: placeSaid(one) };
                continue;
            }
            if (!isSamePlace(one, now)) {
                forget();
                [now, reach, said] = [one, howToReach(one), placeSaid(one)];
                say(`Your website listens at ${said} by now, as ${behind || "its web server"} has it in its settings. Cantic Maze goes along.`);
                if (isOpen) {
                    seeWhereItLeads();
                }
            }
            if (one.host === "localhost" && one.socketPath === undefined) {
                hold("localhost", address);
            }
            moves?.went(one);
            return null;
        }
        return nobody;
    }

    /** What the website speaks where that is not HTTP, and "" where it is: it has nothing to say to a plain question, or only that it is wrong. */
    async function whatItSpeaks(isSlow: () => void): Promise<string> {
        const isEncrypted = () =>
            new Promise<boolean>((resolve) => {
                const socket = tls.connect({ host: now.host, port: now.port, lookup, rejectUnauthorized: false, timeout: 5_000 });
                socket.once("secureConnect", () => (socket.destroy(), resolve(true)));
                socket.once("error", () => resolve(false));
                socket.once("close", () => resolve(false));
                socket.once("timeout", () => socket.destroy());
            });
        /** What it answers: a status, 0 for nothing that can be read, or null where nobody is there any more. */
        const answer = () =>
            new Promise<number | null>((resolve) => {
                const slow = setTimeout(isSlow, FIRST_ASKED_MS);
                const over = (what: number | null) => (clearTimeout(slow), resolve(what));
                const up = http.request({ ...reach, method: "HEAD", path: "/", headers: { host: now.host }, agent: false, timeout: 10_000 });
                up.on("response", (its) => (its.resume(), over(its.statusCode ?? 0)));
                // One that takes so long to answer has understood the question.
                up.on("timeout", () => (over(200), up.destroy()));
                up.on("error", (error) => over(isGone(error) ? null : 0));
                up.end();
            });
        for (let nth = 0; nth < FIRST_ASKED_TIMES; nth++) {
            const status = await answer();
            if (status === null || (status !== 0 && status !== 400)) {
                return "";
            }
            if (await isEncrypted()) {
                return "HTTPS";
            }
            if (status === 400) {
                return "";
            }
            await new Promise((resolve) => setTimeout(resolve, TRIED_EVERY_MS));
        }
        return "something else than HTTP";
    }

    /** Listens as soon as the website does. */
    async function waitFor() {
        if (isTrying) {
            return;
        }
        isTrying = true;
        const since = Date.now();
        const isPatient = isStarting !== undefined && !isStarting.isKnown && !wasThere;
        let isTold = false;
        for (;;) {
            const nobody = await goAlong();
            if (isClosing || isRound) {
                break;
            }
            if (nobody === null) {
                const speaks = isPatient
                    ? await new Promise<string>((resolve) => {
                          // One that is slow with its first answer is asked by its visitors meanwhile, as before.
                          void whatItSpeaks(() => resolve("")).then((what) => {
                              if (what !== "") {
                                  isStarting?.speaksElse(what);
                              }
                              resolve(what);
                          });
                      })
                    : "";
                if (speaks !== "") {
                    break;
                }
                outside = isStarting === undefined ? "" : await outsideOf(now.port);
                const at = held === undefined ? { port, host } : await held.take();
                if (isClosing) {
                    break;
                }
                if (at === null) {
                    cannotListen({ code: "EADDRINUSE", message: "" });
                    break;
                }
                server.listen(at, () => {
                    [isOpen, wasThere] = [true, true];
                    show(true);
                    say(`Your website answers at ${said}, and Cantic Maze stands in front of it at port ${(server.address() as net.AddressInfo).port}.`);
                    if (isStarting === undefined) {
                        seeWhereItLeads();
                    }
                });
                break;
            }
            forget();
            held?.leave();
            if (!isTold && Date.now() - since > SAID_AFTER_MS) {
                const isTaken = port !== 0 && (await reached({ host: host ?? "localhost", port })).error === null;
                if (isTaken) {
                    isTold = true;
                    say(
                        isStarting !== undefined
                            ? `Your website listens at port ${port} itself, whatever it is told, so its visitors come to it past Cantic Maze, and nobody stands in front of it. Have it listen at the port that the setting PORT says, and it is guarded.`
                            : `Your website cannot be reached at ${nobody.where}, and something else listens at port ${port}. If that is your website, visitors come to it past Cantic Maze: it has to listen at port ${now.port}, and leave port ${port} to Cantic Maze.`,
                    );
                } else if (!isPatient || Date.now() - since > STARTED_WITHIN_MS) {
                    isTold = true;
                    say(`Your website cannot be reached at ${nobody.where}: ${whyOf(nobody.error)}. Until it can, nobody is let in here either.`);
                }
            }
            await new Promise((resolve) => setTimeout(resolve, TRIED_EVERY_MS));
        }
        isTrying = false;
    }

    /**
     * Does something in a moment in which nobody is at the door. The machine takes people in before this server hears of them, and whoever is between the two when the port is
     * closed is thrown out in the middle of what they say: a web server in front passes a page on to the website then, but not a form, for that may have been heard already.
     * Whoever comes a moment later finds nobody listening, has said nothing yet, and is sent on. Until then everybody is only let in, or on a busy website there is always one more.
     */
    function whenNobodyIsAtTheDoor(does: () => void) {
        const since = performance.now();
        const waiting: (() => void)[] = (letIn = []);
        let [before, came] = [since, 0];
        const comes = () => void came++;
        server.on("connection", comes);
        const look = () => {
            const now = performance.now();
            const isNobodyThere = came === 0 && now - before < QUICK_LOOK_MS;
            if (!isNobodyThere && now - since < LOOKED_FOR_MS) {
                [before, came] = [now, 0];
                setImmediate(look);
                return;
            }
            try {
                does();
            } finally {
                server.off("connection", comes);
                letIn = null;
                waiting.forEach((one) => one());
            }
        };
        setImmediate(look);
    }

    /** Nobody is let in any more: whoever comes finds nobody listening, as they would without this server. */
    function shut() {
        isOpen = false;
        show(false);
        held?.leave();
        server.close();
    }

    /** One request could not be brought to the website. It is looked whether it is there at all, for a machine that has much to do lets one connection fail now and then. */
    async function missing() {
        if (!isOpen || isClosing || isLooking) {
            return;
        }
        isLooking = true;
        const { error } = await reached(now);
        if (error === null && isStarting !== undefined && !ownAddresses().includes(outside)) {
            // The website is there. It is this machine that goes by another address now.
            outside = await outsideOf(now.port);
        }
        // It may be somewhere else by now.
        const isThere = error === null || !isGone(error) || (moves !== undefined && (await goAlong()) === null);
        isLooking = false;
        if (isThere || !isOpen || isClosing) {
            return;
        }
        forget();
        shut();
        if (!isEnding) {
            say(`Your website cannot be reached at ${said} any more: ${whyOf(error)}. Cantic Maze goes on as soon as it can.`);
            void waitFor();
        }
    }

    /** Looks whether the website is to be found somewhere else by now. As long as nobody listens there, it stays where it is. */
    function looks() {
        look ??= (async () => {
            const [first, ...others] = await places();
            writtenSince = others.length === 0 ? null : (writtenSince ?? performance.now());
            if (isOpen && !isClosing && !isSamePlace(first, now)) {
                await goAlong();
            }
        })()
            .catch(() => undefined)
            .finally(() => (look = null));
        return look;
    }
    async function looksOn() {
        while (!isClosing) {
            const pause = writtenSince === null ? MOVED_EVERY_MS : Math.min(Math.max((performance.now() - writtenSince) / 4, SOONEST_MS), LATEST_MS);
            await new Promise((resolve) => setTimeout(resolve, pause).unref());
            if (isOpen && !isClosing) {
                await looks();
            }
        }
    }
    if (moves !== undefined) {
        void looksOn();
    }

    /** Asks the website once whether it is this very server, by way of others: then every request would go round for ever. */
    function seeWhereItLeads() {
        const up = scheme.request({ ...reach, method: "HEAD", path: "/", headers: { host: now.host, "x-maze-self": own }, agent: false, timeout: 10_000 });
        up.on("response", (its) => its.resume());
        up.on("timeout", () => up.destroy());
        up.on("error", () => undefined);
        up.on("close", () => {
            if (isRound) {
                say(`${said} leads back to Cantic Maze itself, so it is not where your website listens. Give the port that your website's own program listens at.`);
                shut();
            }
        });
        up.end();
    }

    void waitFor();
    return {
        address: () => (isOpen ? (server.address() as net.AddressInfo | null) : null),
        endsSoon: () => {
            isEnding = true;
            setInterval(() => void missing(), ASKED_AGAIN_MS).unref();
        },
        close: () =>
            new Promise((resolve) => {
                isClosing = true;
                show(false);
                const over = () => {
                    // The port first. An HTTP server's own way goes through all of its connections before that, and somebody may come meanwhile.
                    net.Server.prototype.close.call(server, () => {
                        clearInterval(sweep);
                        resolve();
                    });
                    const sweep = setInterval(() => server.closeIdleConnections(), 50);
                    server.closeIdleConnections();
                };
                // Whoever saw the sign a moment ago is on their way.
                setTimeout(() => whenNobodyIsAtTheDoor(over), sign === "" ? 0 : SIGN_SEEN_MS);
            }),
    };
}
