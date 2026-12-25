// In front of a website in any language: a server that passes every visitor on to the website and every answer back, with the plugin in between.
//
//   npx @cantic/maze cs_<the website's number> 3000          // the website listens at port 3000 of this machine (cli.ts)
//
// To the website nothing changes. It is asked what was asked, to the letter, over as many connections as visitors have here, and what it says goes out as it said
// it. Nobody listens here while the website does not listen itself, so that a web server or a load balancer in front finds what it would have found there.

import * as http from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import * as https from "node:https";
import * as dns from "node:dns";
import * as net from "node:net";
import type { Duplex } from "node:stream";
import * as tls from "node:tls";

import { bare, isHere, isPublicAddress } from "./address.js";
import { mazeNode, type NodeMazeOptions } from "./node.js";
import { type Place, placeSaid } from "./place.js";
import { LOOKED_AFTER_MS, outsideOf, shownBy, together } from "./relay.js";

/** More than any website takes, so that it is the website itself that says when something is too large for it. */
const MOST_HEADERS = 256 * 1024;
/** A connection without a word on it stays for as long as the slowest load balancer in front would use it again. If it was closed here first, a visitor's request would be lost on the way. */
const IDLE_MS = 620_000;
/** How often it is tried whether the website listens again, and after how long its owner is told that it does not. */
const [TRIED_EVERY_MS, SAID_AFTER_MS] = [200, 5_000];
/** The same where the website is only just started: some take a minute for that. */
const STARTED_WITHIN_MS = 60_000;
/** Whoever asks while the website is starts anew is kept waiting for so long, and it is tried again so often. Nothing of theirs has been said to it by then. */
const [KEPT_FOR_MS, ASKED_AGAIN_MS] = [2_000, 100];
/** How long a name's address is taken for the same: a container that is made anew has another one. */
const NAMED_FOR_MS = 5_000;
/** How long one of several addresses may take to answer before the next one is tried. Node would wait for a quarter of a second, and a busy machine takes that long by itself. */
const NEXT_ADDRESS_AFTER_MS = 2_500;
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
export function toldTo(req: Pick<IncomingMessage, "rawHeaders" | "method"> & { httpVersion?: string; socket: { remoteAddress?: string } }, place: Place, isWire: boolean): string[] {
    const all = [...pairs(req.rawHeaders)];
    const inPieces = all.some(([name]) => name.toLowerCase() === "transfer-encoding");
    const told = all.filter(([name, value]) => {
        const one = name.toLowerCase();
        // What comes after the last piece can only be told of where there are pieces, and whoever waits for a word before they go on was given it.
        return (isWire || !SEEN_TO.has(one)) && (one !== "trailer" || inPieces) && (one !== "expect" || value.toLowerCase() !== "100-continue");
    });
    const has = (name: string) => told.some(([one]) => one.toLowerCase() === name);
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
    /** What was asked for it last. */
    asked?: http.ClientRequest;
    /** Whether its answer says itself where it ends, and does not leave that to the end of the connection. */
    isMeasured?: boolean;
}

/** Why nobody could be reached at the website's place, as far as that is known. */
const whyOf = (error: NodeJS.ErrnoException): string => ({ ECONNREFUSED: "nobody listens there", ENOTFOUND: "there is no such name", EAI_AGAIN: "the name cannot be looked up just now", ENOENT: "there is no such file", EACCES: "that file may not be opened" })[error.code ?? ""] ?? (error.code ?? error.message);

export function standBefore({ place, port, host, held, isStarting, maze, say = (line) => console.log(line) }: StandOptions): Standing {
    const { lookup, hold, forget } = finding();
    const said = placeSaid(place);
    const scheme = place.protocol === "https:" ? https : http;
    const reach = {
        ...(place.socketPath !== undefined ? { socketPath: place.socketPath } : { host: place.host, port: place.port, lookup, autoSelectFamilyAttemptTimeout: NEXT_ADDRESS_AFTER_MS }),
        ...(scheme === https ? shownBy(place) : {}),
        setHost: false,
        // The website's own word is taken as it is, also where a server is not careful in how it writes.
        insecureHTTPParser: true,
        maxHeaderSize: MOST_HEADERS,
    };
    const plugin = maze === null ? null : mazeNode({ kind: "front", ...maze });
    /** What says that a request is this server's own, to see whether it comes back here. */
    const own = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    let isClosing = false;
    let isEnding = false;
    let isRound = false;
    let isOpen = false;
    let isTrying = false;
    let isLooking = false;
    let wasThere = false;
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
            made.asked?.destroy();
            made.agent.destroy();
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
        const headers = toldTo(req, place, isWire);
        const its = theirsOn(req.socket);
        const since = Date.now();
        const isOver = () => res.destroyed || req.socket.destroyed;
        const from = outside !== "" && !isHere(req.socket.remoteAddress ?? "") ? { localAddress: outside } : {};
        const ask = (agent: http.Agent | false) => {
            let isAnswered = false;
            let isThere = false;
            const up = scheme.request({ ...reach, ...from, method: req.method, path: req.url, headers, agent });
            its.asked = up;
            its.isMeasured = false;
            up.maxHeadersCount = 0;
            up.setNoDelay(true);
            up.setSocketKeepAlive(true, LOOKED_AFTER_MS);
            up.on("socket", (socket) => {
                const isBegun = () => {
                    isThere = true;
                    if (hasBody) {
                        send(up, socket);
                    }
                };
                if (socket.connecting) {
                    socket.once(scheme === https ? "secureConnect" : "connect", isBegun);
                } else {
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
                if (error.code?.startsWith("HPE_") === true) {
                    say(`What your website at ${said} answered to ${req.method} ${(req.url ?? "").split("?")[0]} is not HTTP as it is written (${error.code}). The visitor was told so with a 502.`);
                    res.writeHead(502, { "content-type": "text/plain" }).end("Bad Gateway\n");
                    return;
                }
                // The website took no request, or said nothing to it, and that is what the visitor sees: nobody has said anything.
                req.socket.destroy();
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

    const answers = (req: IncomingMessage, res: ServerResponse) => {
        if (req.headers["x-maze-self"] === own) {
            isRound = true;
            res.end();
        } else if (plugin === null) {
            within(req, res, passOn)(req, res);
        } else {
            void plugin(req, res, () => queueMicrotask(() => within(req, res, passOn)(req, res)));
        }
    };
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
    let lastSaid = "";
    const cannotListen = ({ code, message }: { code?: string; message: string }) => {
        isOpen = false;
        held?.leave();
        const why = code === "EACCES" ? "may not be used here" : code === "EADDRINUSE" ? "is taken by something else" : `cannot be used (${message})`;
        if (why !== lastSaid) {
            lastSaid = why;
            say(`Port ${port} ${why}, so Cantic Maze cannot listen there. Free it, or give another one: --port ${port + 1}`);
        }
        setTimeout(() => void waitFor(), 5 * TRIED_EVERY_MS);
    };
    server.on("error", cannotListen);

    const isReached = (at: { host: string; port: number; lookup?: net.LookupFunction; localAddress?: string } | { path: string } = place.socketPath !== undefined ? { path: place.socketPath } : { host: place.host, port: place.port, lookup }) =>
        new Promise<NodeJS.ErrnoException | null>((resolve) => {
            const socket = net.connect(at);
            socket.once("connect", () => {
                if ("host" in at && at.host === "localhost" && at.port === place.port) {
                    hold("localhost", socket.remoteAddress ?? "127.0.0.1");
                }
                socket.destroy();
                resolve(null);
            });
            socket.once("error", resolve);
        });


    /** What the website speaks where that is not HTTP, and "" where it is: it has nothing to say to a plain question, or only that it is wrong. */
    async function whatItSpeaks(isSlow: () => void): Promise<string> {
        const isEncrypted = () =>
            new Promise<boolean>((resolve) => {
                const socket = tls.connect({ host: place.host, port: place.port, lookup, rejectUnauthorized: false, timeout: 5_000 });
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
                const up = http.request({ ...reach, method: "HEAD", path: "/", headers: { host: place.host }, agent: false, timeout: 10_000 });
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
            const error = await isReached();
            if (isClosing || isRound) {
                break;
            }
            if (error === null) {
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
                outside = isStarting === undefined ? "" : await outsideOf(place.port);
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
                const isTaken = port !== 0 && (await isReached({ host: host ?? "localhost", port, lookup })) === null;
                if (isTaken) {
                    isTold = true;
                    say(
                        isStarting !== undefined
                            ? `Your website listens at port ${port} itself, whatever it is told, so its visitors come to it past Cantic Maze, and nobody stands in front of it. Have it listen at the port that the setting PORT says, and it is guarded.`
                            : `Your website cannot be reached at ${said}, and something else listens at port ${port}. If that is your website, visitors come to it past Cantic Maze: it has to listen at port ${place.port}, and leave port ${port} to Cantic Maze.`,
                    );
                } else if (!isPatient || Date.now() - since > STARTED_WITHIN_MS) {
                    isTold = true;
                    say(`Your website cannot be reached at ${said}: ${whyOf(error)}. Until it can, nobody is let in here either.`);
                }
            }
            await new Promise((resolve) => setTimeout(resolve, TRIED_EVERY_MS));
        }
        isTrying = false;
    }

    /** Nobody is let in any more: whoever comes finds nobody listening, as they would without this server. */
    function shut() {
        isOpen = false;
        held?.leave();
        server.close();
    }

    /** One request could not be brought to the website. It is looked whether it is there at all, for a machine that has much to do lets one connection fail now and then. */
    async function missing() {
        if (!isOpen || isClosing || isLooking) {
            return;
        }
        isLooking = true;
        const error = await isReached();
        isLooking = false;
        if (error === null || !isGone(error) || !isOpen || isClosing) {
            return;
        }
        forget();
        shut();
        if (!isEnding) {
            say(`Your website cannot be reached at ${said} any more: ${whyOf(error)}. Cantic Maze goes on as soon as it can.`);
            void waitFor();
        }
    }

    /** Asks the website once whether it is this very server, by way of others: then every request would go round for ever. */
    function seeWhereItLeads() {
        const up = scheme.request({ ...reach, method: "HEAD", path: "/", headers: { host: place.host, "x-maze-self": own }, agent: false, timeout: 10_000 });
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
                const sweep = setInterval(() => server.closeIdleConnections(), 50);
                server.close(() => {
                    clearInterval(sweep);
                    resolve();
                });
            }),
    };
}
