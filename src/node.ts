// Node.js servers (Express, Connect, plain http): one line, before everything else.
//
//   app.use(mazeNode());                                     // reads CANTIC_SITE_KEY
//   mazeServer(answer).listen(3000);                         // in place of createServer(answer)

import * as cluster from "node:cluster";
import * as fs from "node:fs";
import * as http from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import * as http2 from "node:http2";
import * as https from "node:https";
import * as os from "node:os";
import * as path from "node:path";
import * as stream from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeStream } from "node:stream/web";
import * as zlib from "node:zlib";

import { asksForASignIn, cookiesSetBy, linesIn, typeOf, whereTo } from "./answers.js";
import { BODY_LIMIT, createMaze, endpointFrom, type Maze, type MazeContext, type MazeOptions, type Follow, KEPT_BACK_MS, proxiesInFront, reachedFrom, settingsIn, visitorBehind, visitorConnected } from "./core.js";
import { createKeys, memoryOn, runsInCopies, ticketIn } from "./keys.js";
import { numberHere, shelfHere } from "./shelf.js";
import { INNER_HEADER, outsideAnswer, ownStatus, readOwnRobots, sentAnswer, strangersHeaders } from "./inner.js";
import { hold, watch } from "./outgoing.js";
import { isNoText } from "./reading.js";
import { askSelf, asWritten, type Listens, pressesOf, writtenIn } from "./self.js";
import { LOOKED_AT } from "./sent.js";
import { aside, type Beginning, inProgram, isOne, isSeen, noteSeen, orElse, sentWithinMs, withoutKey } from "./small.js";
import { createCount, createStreet, isInTheStreet } from "./street.js";
import { originOf, type Stranger, type Website } from "./view.js";

export interface NodeMazeOptions extends Partial<MazeOptions> {
    /**
     * How many proxies of your own stand in front of this server: true or 1 for one. The
     * visitor's address is then taken from what they add to X-Forwarded-For (the
     * CANTIC_TRUST_PROXY setting does the same). Turn it on only behind your own proxy: without
     * one, that header is whatever the sender wrote. Left out, the maze service finds it out by
     * asking the website; this is only for where it cannot.
     */
    trustProxy?: boolean | number;
}

/** From so many bytes on websites press an answer. */
const WORTH_PRESSING = 1024;
/** What presses an answer again, the way servers do it. */
const PRESS: Record<string, () => stream.Duplex> = {
    gzip: () => zlib.createGzip(),
    "x-gzip": () => zlib.createGzip(),
    deflate: () => zlib.createDeflate(),
    br: () => zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }),
};

/** The order most servers in Node say things in of a file. What is not named here comes after the first, as it is. */
const AS_SAID = ["x-powered-by", "", "vary", "accept-ranges", "cache-control", "last-modified", "etag", "content-type", "content-range", "content-length", "content-encoding", "set-cookie"];

/** What presses it at one go. */
const PRESS_NOW: Record<string, (body: Buffer) => Buffer> = {
    gzip: (body) => zlib.gzipSync(body),
    "x-gzip": (body) => zlib.gzipSync(body),
    deflate: (body) => zlib.deflateSync(body),
    br: (body) => zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }),
};

/** How the body of an answer goes out, once its head is written. */
interface Body {
    isEmpty: boolean;
    pressed: string;
    isChunked: boolean;
}

/**
 * Writes the head of an answer the way the website writes its own: the names of its headers, their order, how it says
 * its length, and whether it is pressed. made is what the plugin says itself, all of it.
 */
function writeHeadOf(res: ServerResponse, answer: Response, method: string, isLater: boolean, made: Buffer | null): Body {
    const origin = originOf(answer);
    const { headers: said, pressed } = writtenIn(origin?.shown ?? answer);
    const headers = new Headers(answer.headers);
    // Where the website writes its names with capitals, so is what it did not say itself.
    const capitals = said.some(([name]) => /^[A-Z]/.test(name)) || said.length === 0;
    const isEmpty = answer.body === null || [204, 304].includes(answer.status);
    const isPressed = !isEmpty && (origin?.size ?? WORTH_PRESSING) >= WORTH_PRESSING && PRESS[pressed] !== undefined;
    const isChunked = origin?.shown.headers.has("transfer-encoding") === true || isPressed;
    // How long it is Node says by itself, unless the website did, or there is no telling before it goes out.
    const length = origin?.size === undefined ? origin?.shown.headers.get("content-length") : String(origin.size);
    const saysLength = said.some(([name]) => name.toLowerCase() === "content-length");
    if (typeof length === "string" && !isChunked && (saysLength || origin?.size === undefined || method === "HEAD") && ![204, 304].includes(answer.status)) {
        headers.set("content-length", length);
    }
    if (isPressed) {
        headers.set("content-encoding", pressed);
    }
    // What the plugin says itself lies here whole. How long it is stands before the time, as with what servers have lying there, unless the website leaves that to Node.
    if (made !== null && (saysLength || said.length === 0)) {
        headers.set("content-length", String(made.length));
    }
    // A server behind this one says what time it is in a place of its own.
    if (made !== null && said.some(([name]) => name.toLowerCase() === "date")) {
        headers.set("date", new Date().toUTCString());
    }
    res.statusCode = answer.status;
    // What a server says by itself before anything of the website's has run, the website may have taken back.
    (res.getHeaderNames?.() ?? [])
        .filter((name) => !headers.has(name) && (origin !== undefined || name === "x-powered-by"))
        .forEach((name) => res.removeHeader(name));
    for (const [name, value] of asWritten(headers, said, AS_SAID, capitals)) {
        if (!(isLater && OF_THE_CONNECTION.has(name.toLowerCase()))) {
            res.setHeader(name, value);
        }
    }
    return { isEmpty: answer.body === null || method === "HEAD", pressed: isPressed ? pressed : "", isChunked };
}

/** Writes an answer the way the website writes its own. */
async function send(res: ServerResponse, answer: Response, method: string, isLater: boolean) {
    const origin = originOf(answer);
    const made = origin === undefined && answer.body !== null && ![204, 304].includes(answer.status) ? Buffer.from(await answer.arrayBuffer()) : null;
    const { isEmpty, pressed, isChunked } = writeHeadOf(res, answer, method, isLater, made);
    if (isEmpty) {
        res.end();
    } else if (pressed !== "") {
        await pipeline(stream.Readable.fromWeb(answer.body as NodeStream), PRESS[pressed](), res);
    } else if (origin?.size === undefined && origin !== undefined) {
        await pipeline(stream.Readable.fromWeb(answer.body as NodeStream), res);
    } else {
        endWith(res, made ?? Buffer.from(await answer.arrayBuffer()), isChunked);
    }
}

function endWith(res: ServerResponse, body: Buffer, isChunked: boolean) {
    if (isChunked && body.length > 0) {
        res.write(body);
        res.end();
    } else {
        res.end(body);
    }
}

/** Half an answer is of no use to anybody, and whoever waits for the rest is told so. One that was said to its end stays, and so does the connection. */
const breakOff = (res: ServerResponse): unknown => res.writableEnded || res.destroy();

/** The same at one go: for an answer that goes out in the place of the website's own (outgoing.ts). */
async function sendWhole(res: ServerResponse, answer: Response, method: string) {
    const body = answer.body === null ? null : Buffer.from(await answer.arrayBuffer());
    const { isEmpty, pressed, isChunked } = writeHeadOf(res, answer, method, false, originOf(answer) === undefined ? body : null);
    if (isEmpty || body === null) {
        res.end();
    } else {
        endWith(res, pressed === "" ? body : PRESS_NOW[pressed](body), isChunked);
    }
}

/** What an answer to HTTP/2 says in another way. */
const OF_THE_CONNECTION = new Set(["connection", "keep-alive", "transfer-encoding", "upgrade", "proxy-connection"]);

/** A name a website can be asked by. Anybody can write anything into a Host header, and what is no name is none. */
const NAMED = /^(?:[\w.-]{1,253}|\[[0-9a-f:.]{2,45}\])(?::\d{1,5})?$/i;

/**
 * The address a request is for. Whatever somebody sends, there is one: a request that could not be
 * read here would only go on to the website unread.
 */
function addressOf(sent: string, encrypted: boolean, host: string): URL {
    const scheme = encrypted ? "https" : "http";
    // Some requests name the whole address, as they would to a proxy: only what comes after the name counts.
    const target = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*(.*)$/i.exec(sent)?.[1] ?? sent;
    for (const name of [NAMED.test(host) ? host : "localhost", "localhost"]) {
        try {
            return new URL(`${scheme}://${name}${target.startsWith("/") ? "" : "/"}${target}`);
        } catch {
            // A port that is no port, say.
        }
    }
    return new URL(`${scheme}://localhost/`);
}

/** Where this very server is reached by the machine it runs on: the address a request came in at, or the file it listens at. Null where that cannot be told. */
function listensAt(req: IncomingMessage): { host: string; port: string; listens: Listens } | null {
    const { localAddress, localPort } = req.socket;
    if (localPort !== undefined && localAddress !== undefined) {
        // Where it was reached at, and not this machine's own address where that is another: a website may show itself more than a stranger.
        const at = localAddress.replace(/^::ffff:/, "").split("%")[0];
        return { host: at.includes(":") ? `[${at}]` : at, port: String(localPort), listens: {} };
    }
    const at = (req.socket as { server?: http.Server }).server?.address();
    return typeof at === "string" ? { host: "localhost", port: "", listens: { socketPath: at } } : null;
}

/** Whether something has read this request already: a session, say, that was put before the plugin. Taking out of it what it brought would come too late then. */
const isRead = (req: IncomingMessage) => ["session", "sessionID", "cookies", "signedCookies", "user", "auth", "body"].some((name) => (req as unknown as Record<string, unknown>)[name] !== undefined);

/** What stands for the website's own answer to a request (asStranger in view.ts). */
const ITSELF = new Response(null);

/** Leaves in a request only what a stranger's has too: what is on this machine after the plugin finds nothing else in it. */
function makeStranger(req: IncomingMessage, headers: Record<string, string>) {
    // What the servers in front did not say, a stranger's request does not say either.
    const said = Object.fromEntries(Object.entries(headers).filter(([name]) => req.headers[name] !== undefined));
    const raw: string[] = [];
    for (let at = 0; at < (req.rawHeaders?.length ?? 0); at += 2) {
        const name = req.rawHeaders[at];
        if (said[name.toLowerCase()] !== undefined && !raw.some((one, place) => place % 2 === 0 && one.toLowerCase() === name.toLowerCase())) {
            raw.push(name, said[name.toLowerCase()]);
        }
    }
    // Node reads each of these from the raw ones when it is first asked for it: all three are said anew, and none is asked for in between.
    for (const [name, value] of Object.entries({ headers: said, headersDistinct: Object.fromEntries(Object.entries(said).map(([one, is]) => [one, [is]])), rawHeaders: raw })) {
        Object.defineProperty(req, name, { value, writable: true, configurable: true, enumerable: true });
    }
}

/** Takes one header out of a request. */
function takeOut(req: IncomingMessage, name: string) {
    // Node makes both of these from the raw ones when it is first asked for them, and counts on finding all of those.
    for (const made of [req.headers, req.headersDistinct] as (Record<string, unknown> | undefined)[]) {
        delete made?.[name];
    }
    const raw = req.rawHeaders ?? [];
    for (let at = raw.length - 2; at >= 0; at -= 2) {
        if (raw[at].toLowerCase() === name) {
            raw.splice(at, 2);
        }
    }
}

/** The methods a Request can be made with as they are. */
const REQUEST_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

export function mazeNode(options: NodeMazeOptions = {}) {
    let plugin: Maze | null = null;
    const [street, counted] = [createStreet(), createCount()];
    /** What it was made for: with a key, until there is one, or by itself for good. */
    let madeFor = "";
    const sayWithoutKey = withoutKey(options.warn);
    const shelf = shelfHere({ fs, os, path });
    const keys = createKeys({
        siteKey: () => options.siteKey ?? process.env.CANTIC_SITE_KEY,
        site: options.site ?? numberHere({ fs, path }),
        endpoint: endpointFrom(options.endpoint ?? process.env.CANTIC_ENDPOINT),
        fetch: options.fetch ?? ((input, init) => fetch(input, init)),
        shelf,
        log: options.log ?? isOne(process.env.CANTIC_LOG),
        warn: options.warn,
        isAtHome: process.env.NODE_ENV === "development",
        isInCopies: runsInCopies((name) => process.env[name]),
        isInCluster: (cluster as { isWorker?: boolean }).isWorker === true,
    });
    const program = inProgram();
    if (Object.keys(options).length > 0) {
        program.options ??= options;
    }

    /** Answers a request that is not the website's to answer, and says whether it did. */
    async function isAnswered(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
        // What is sent is seen from its first byte on, and its end is only said once the website is there.
        const isPlain = (req as unknown) instanceof http.IncomingMessage;
        const isSent = req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? "0") > 0 || (!isPlain && !["GET", "HEAD"].includes(req.method ?? "GET"));
        let arrival: Arrival | undefined;
        try {
            arrival = isSent ? arrivalOf(req, res, LOOKED_AT, (first) => orElse(() => isNoText(req.headers["content-type"] ?? "", first), false)) : undefined;
        } catch {
            // It is no request as Node makes them: the website may know what it is, and gets it as it came.
            return false;
        }
        try {
            return await decide(req, res, arrival);
        } finally {
            arrival?.goesOn(null);
        }
    }

    async function decide(req: IncomingMessage, res: ServerResponse, arrival: Arrival | undefined): Promise<boolean> {
        let isHeld = false;
        try {
            const siteKey = keys.now() || (await keys.look(), keys.now());
            if (siteKey === "") {
                const answer = await keys.answer((req.url ?? "/").split("?")[0] ?? "/", ticketIn((name) => [req.headers[name]].flat()[0]));
                if (answer !== null) {
                    res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
                    return true;
                }
                void keys.ring();
            }
            const isAlone = siteKey === "";
            if (isAlone && keys.meanwhile === "") {
                if (!keys.isToCome) {
                    sayWithoutKey();
                }
                return false;
            }
            const { isByItself } = keys;
            const wanted = `${isAlone} ${isByItself}`;
            if (plugin === null || wanted !== madeFor) {
                madeFor = wanted;
                plugin = createMaze({
                    kind: "node",
                    ...options,
                    siteKey: isAlone ? keys.meanwhile : siteKey,
                    isAlone,
                    isByItself,
                    inFront: isInTheStreet(options.trustProxy ?? process.env.CANTIC_TRUST_PROXY) ? 0 : proxiesInFront(options.trustProxy ?? process.env.CANTIC_TRUST_PROXY) || undefined,
                    memory: isAlone ? undefined : memoryOn(shelf, siteKey),
                    ...settingsIn((name) => process.env[name], options),
                });
            }
            // It may be another one before this request is over.
            const guard = plugin;

            const headers = new Headers();
            for (const [name, value] of Object.entries(req.headers)) {
                // HTTP/2 says the method and the address as if they were headers. They are elsewhere as well.
                if (value !== undefined && !name.startsWith(":")) {
                    headers.set(name, Array.isArray(value) ? value.join(", ") : value);
                }
            }
            const encrypted = (req.socket as { encrypted?: boolean }).encrypted === true;
            const isLater = req.httpVersionMajor > 1;
            const name = req.headers.host ?? (req.headers as Record<string, string | undefined>)[":authority"] ?? "localhost";
            if (!headers.has("host")) {
                headers.set("host", name);
            }
            const url = addressOf(req.url ?? "/", encrypted, name);
            const method = req.method ?? "GET";
            if (await guard.isInner(headers)) {
                // The plugin's own question. That it is one, the website's code is not told: it may show a visitor all it was sent.
                takeOut(req, INNER_HEADER);
                return false;
            }
            const inner = await guard.innerToken();

            // This very server, where this request arrived.
            const at = listensAt(req);
            // Another process of the website's would take a question for a visitor's, as long as each has a key of its own.
            const self = at === null || (isAlone && keys.isOneOfMany) ? null : new URL(`${encrypted ? "https" : "http"}://${at.host}${at.port === "" ? "" : `:${at.port}`}`);
            const doAsk = options.fetch ?? askSelf({ http, https, stream, zlib }, NAMED.test(name) ? name : url.host, at?.listens, pressesOf(headers.get("accept-encoding")));

            if (self !== null && method === "GET" && url.pathname === "/robots.txt" && (await guard.hasRobotsEntrances())) {
                const own = await readOwnRobots(self, inner, headers, doAsk, options.fetch === undefined);
                if (own !== null) {
                    await send(res, await guard.robotsAnswer(own, { everything: true }), method, isLater);
                }
                return own !== null;
            }

            const sent = () => arrival?.beginning() ?? Promise.resolve({ bytes: NOTHING, isWhole: true });
            // Only inside the hidden area is anything of it handed over (rule 2 in core.ts), and only where it is all there.
            const inside = method !== "GET" && method !== "HEAD" && (await guard.inside(url.pathname)) ? (await sent()).bytes : new Uint8Array(0);
            const body = inside.length > BODY_LIMIT ? new Uint8Array(0) : inside;
            // Whose request it is. Behind the owner's own proxies that is what they say. Otherwise it
            // goes by who connected.
            const proxies = proxiesInFront(options.trustProxy ?? process.env.CANTIC_TRUST_PROXY);
            const connected = req.socket.remoteAddress ?? "";
            const from =
                proxies > 0
                    ? isByItself
                        ? counted(proxies, headers)
                        : visitorBehind(reachedFrom(headers.get("x-forwarded-for"), proxies), headers)
                    : !isByItself
                      ? visitorConnected(connected, headers)
                      : isInTheStreet(options.trustProxy ?? process.env.CANTIC_TRUST_PROXY)
                        ? visitorBehind(connected, headers)
                        : street(connected, headers);

            const website: Website & Pick<MazeContext, "own"> =
                self === null
                    ? {}
                    : {
                          own: (pathname, search) => ownStatus(self, pathname, inner, headers, doAsk, search),
                          outside: (pathname, how, search, as) => outsideAnswer(self, pathname, how, search, as, inner, headers, doAsk),
                          send: (pathname, type, wrong, as, action) => sentAnswer(self, pathname, type, wrong, as, action, inner, headers, doAsk),
                      };
            // The website answers a stranger's request itself, where there is nothing in it but its address.
            let inPlaceOf: Stranger | null = null;
            const asStranger = (as: Stranger) => {
                if (!["GET", "HEAD", "OPTIONS"].includes(method) || req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? "0") > 0 || isRead(req)) {
                    return null;
                }
                inPlaceOf = as;
                return ITSELF;
            };
            // The report of a held visitor's request is sent without making that visitor wait for it.
            const waitUntil = (task: Promise<unknown>) => void task.catch(() => undefined);
            // A Request cannot carry every method a server may be sent: the method goes along beside it.
            const carried = REQUEST_METHODS.has(method.toUpperCase()) ? method : "GET";
            const asked = new Request(url, { method: carried, headers });
            const context: MazeContext = { ...from, ...website, connected, body, asStranger, sent, open: opened, waitUntil, target: req.url ?? "/", method, answers: true };
            const response = await guard.handle(asked, context);
            if (arrival !== undefined && req.destroyed && !req.complete) {
                // The connection broke while somebody was still sending. The website would take the little that came for all there was.
                return true;
            }
            if (response === null) {
                if (arrival?.goesOn(guard.follow(context)) === false) {
                    return true;
                }
                const look = guard.lookAt(context);
                if (look?.isSample === true) {
                    watch(res, look, zlib);
                } else if (look !== null) {
                    hold(req, res, look, { http, zlib }, (to, instead) => sendWhole(to, instead, method));
                }
                // The website answers it itself: how it answered is told to the plugin, which counts it for a program.
                const told = guard;
                res.once("finish", () => aside(() => told.answered(asked, context, res.statusCode, cookiesSetBy(res), asksForASignIn(res), typeOf(res), whereTo(res), () => linesIn(res))));
                return false;
            }
            isHeld = true;
            if (response === ITSELF && inPlaceOf !== null) {
                makeStranger(req, strangersHeaders(headers, inPlaceOf, true));
                return false;
            }
            await send(res, response, method, isLater);
            return true;
        } catch {
            if (!isHeld) {
                // Whatever goes wrong here, the site itself must keep working.
                return false;
            }
            // What was to be said cannot be said. That does not make the request the website's to answer as it came.
            if (res.headersSent) {
                breakOff(res);
            } else {
                res.statusCode = 503;
                res.end();
            }
            return true;
        }
    }

    /**
     * What came last on each connection. Some send one request after the other and wait for no answer, and the website is given them in that order: to delete something
     * and then to ask what is there is not the same the other way round. Over HTTP/2 all of them are at once, and none comes before another.
     */
    const lastOn = new WeakMap<object, Promise<unknown>>();

    /** What there is to know of a request before anything is decided. Null where it was looked at already: the plugin is there twice, in front of the server as well (start.ts) or in another place of the website's code. */
    function turnOf(req: IncomingMessage, next: () => void) {
        if (isSeen(req)) {
            return null;
        }
        noteSeen(req);
        const goOn = asItCame(req, next);
        const connection = req.httpVersionMajor === 1 && typeof req.socket === "object" && req.socket !== null ? req.socket : undefined;
        const before = connection && lastOn.get(connection);
        // The next one has its turn once the website was really given this one, whatever comes of it. That is a promise of its own: what goes wrong in the website is
        // for whoever listens there, and nothing is kept of it here. Each would hold the one before it, for as long as the connection is open.
        let isGiven = () => {};
        if (connection !== undefined) {
            lastOn.set(connection, new Promise<void>((resolve) => (isGiven = resolve)));
        }
        return { goOn, before, isGiven };
    }

    return (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void): Promise<void> => {
        let turn: ReturnType<typeof turnOf> = null;
        try {
            turn = turnOf(req, next);
        } catch {
            // It is no request as Node makes them, and the website gets it as it came.
        }
        if (turn === null) {
            next();
            return Promise.resolve();
        }
        const { goOn, before, isGiven } = turn;
        return (async () => {
            try {
                const isOurs = await isAnswered(req, res).catch(() => {
                    // What nobody has begun to answer is the website's to answer.
                    if (res.headersSent) {
                        breakOff(res);
                    }
                    return res.headersSent;
                });
                await before;
                // What the website makes of a request is its own: nothing is caught here, and nothing is asked of it twice.
                if (!isOurs) {
                    goOn();
                }
            } finally {
                isGiven();
            }
        })();
    };
}

/** What a web server is made with, by the names that Fastify has for it. */
export interface MazeServerSettings {
    http?: http.ServerOptions | null;
    https?: https.ServerOptions | http2.SecureServerOptions | boolean | null;
    http2?: boolean;
    http2SessionTimeout?: number;
    keepAliveTimeout?: number;
    requestTimeout?: number;
    connectionTimeout?: number;
    maxRequestsPerSocket?: number;
}

/**
 * A web server with the plugin in front of all that it answers: mazeServer(answer).listen(3000), in place of createServer(answer).listen(3000). its is what it is
 * made with. Fastify hands that to whoever makes its server, and then leaves all of it to them: Fastify({ serverFactory: mazeServer }) keeps what it would have set itself.
 */
export function mazeServer<Made = http.Server>(answer: (req: any, res: any) => unknown, its: MazeServerSettings = {}, options: NodeMazeOptions = {}): Made {
    const plugin = mazeNode(options);
    // The website answers in a turn of its own: what it throws then is said as Node always says it, and is no fault of the plugin's.
    const answers = (req: unknown, res: unknown) => void plugin(req as IncomingMessage, res as ServerResponse, () => queueMicrotask(() => void answer(req, res)));
    const secure = its.https === true ? {} : its.https || undefined;
    if (its.http2 === true) {
        const server = secure === undefined ? http2.createServer((its.http ?? {}) as http2.ServerOptions, answers) : http2.createSecureServer(secure as http2.SecureServerOptions, answers);
        if (its.http2SessionTimeout !== undefined) {
            server.on("session", (session: http2.ServerHttp2Session) => session.setTimeout(its.http2SessionTimeout as number, () => session.close()));
        }
        server.setTimeout(its.connectionTimeout ?? 0);
        return server as Made;
    }
    const server = secure === undefined ? http.createServer(its.http ?? {}, answers) : https.createServer(secure as https.ServerOptions, answers);
    server.keepAliveTimeout = its.keepAliveTimeout ?? server.keepAliveTimeout;
    server.requestTimeout = its.requestTimeout ?? server.requestTimeout;
    server.setTimeout(its.connectionTimeout ?? server.timeout);
    // For Fastify none at all is 0, and for Node that is left out.
    server.maxRequestsPerSocket = its.maxRequestsPerSocket || server.maxRequestsPerSocket;
    return server as Made;
}

/**
 * Gives a request to the website as it came. What puts a function on AWS Lambda in the place of a server (serverless-express) says of every request that it
 * was read, as soon as the website's first turn is over, and then a body parser leaves it alone. The website has its turn later here, and has to
 * find it as it would have then.
 */
function asItCame(req: IncomingMessage, next: () => void): () => void {
    const socket = req.socket as { readable?: boolean } | undefined;
    const [couldBeRead, wasOpen] = [req.readable, socket?.readable === true];
    return () => {
        if (!couldBeRead || req.readable || req.readableDidRead || req.destroyed) {
            next();
            return;
        }
        const say = (is: boolean) => {
            req.readable = is;
            if (wasOpen && socket !== undefined) {
                socket.readable = is;
            }
        };
        say(true);
        try {
            next();
        } finally {
            say(false);
        }
    };
}

/** What Node has inside of a request: what arrived and was not read yet lies in its buffer. */
interface Arriving {
    _readableState?: { buffer?: Iterable<Uint8Array | string>; bufferIndex?: number; length: number; highWaterMark: number; ended?: boolean };
    push(piece: Uint8Array | string | null, encoding?: BufferEncoding): boolean;
}

/** What is sent with a request, on its way to the website. */
interface Arrival {
    /** Waits for its beginning: all of it where that is little, and otherwise as much as came meanwhile. */
    beginning(): Promise<Beginning>;
    /**
     * The website is given the request now. What is still to come of it is shown to follow, each piece before the website has it, and
     * where that says so the request ends there. Gives false where what came meanwhile was enough for that. Only the first time counts.
     */
    goesOn(follow: Follow | null): boolean;
}

const NOTHING = new Uint8Array(0);

/** What was read already, written as JSON again. Some parsers read a very large number for what JSON has no way to write, and some objects hold themselves: those say nothing here. */
function asJson(parsed: unknown): string {
    try {
        return JSON.stringify(parsed, (_name, value: unknown) => (typeof value === "bigint" ? String(value) : value)) ?? "";
    } catch {
        return "";
    }
}

/**
 * Sees what is sent with a request. Nothing is read of it: it is only seen as it arrives, on its way into the request, and lies
 * there untouched for whoever reads the request afterwards, a body parser, an upload or a call to fetch. Where something in front of the
 * plugin has read it already, that is what is looked at. isNoWait is asked whether the first piece says that the rest is not worth the wait.
 */
function arrivalOf(req: IncomingMessage, res: ServerResponse, most: number, isNoWait: (first: Uint8Array) => boolean): Arrival {
    const { body: parsed } = req as { body?: unknown };
    const arriving = req as unknown as Arriving;
    const inside = arriving._readableState;
    // A body parser that does not know what was sent says that it is an empty object, and leaves it to the next one.
    const isLeft = !req.readableEnded && typeof parsed === "object" && parsed !== null && !Buffer.isBuffer(parsed) && Object.keys(parsed).length === 0;
    if ((parsed !== undefined && !isLeft) || req.readableEnded || req.destroyed || inside === undefined) {
        const text = Buffer.isBuffer(parsed) || typeof parsed === "string" ? parsed : asJson(parsed);
        const whole = { bytes: new Uint8Array(Buffer.from(text)), isWhole: true };
        return { beginning: () => Promise.resolve(whole), goesOn: () => true };
    }
    const { highWaterMark } = inside;
    const { push } = arriving;
    // What is there already: something in front of the plugin took its time.
    const pieces: Uint8Array[] = [...(inside.buffer ?? [])].slice(inside.bufferIndex ?? 0).map((piece) => Buffer.from(piece as Uint8Array));
    let size = pieces.reduce((sum, piece) => sum + piece.length, 0);
    let arrived = size;
    /** Whether all of it is there, how many pieces were waited for, and who sees the others: nobody as long as the website was not given the request. */
    // Over HTTP/2 the end of a request that sends nothing may have come with its first line, or right behind it.
    let isWhole = req.complete || inside.ended === true || (req as { stream?: { endAfterHeaders?: boolean } }).stream?.endAfterHeaders === true;
    let endsLater = false;
    let waitedFor: number | null = null;
    let seenBy: Follow | null | undefined;
    /** How much there is to come, where its sender says so. Some take it for whole with its last byte, and do not wait for its end. */
    const length = Number(req.headers["content-length"] ?? Number.NaN);
    const isThrough = () => isWhole || arrived >= length;
    const isDone = () => isWhole || size >= most || (pieces.length > 0 && isNoWait(pieces[0]));
    const letGo = () => void delete (arriving as Partial<Arriving>).push;
    /** Little pieces that are kept back for a moment, until they were looked at. */
    let keptBack: { piece: Uint8Array | string | null; encoding?: BufferEncoding }[] = [];
    let due: NodeJS.Timeout | undefined;
    /** Gives the website what is there, once follow has seen it. Gives whether there is room for more. */
    const giveTo = (follow: Follow, bytes: Uint8Array, isDue: boolean): boolean => {
        const isCaught = follow.look(bytes, isThrough(), isDue);
        if (isCaught === null) {
            due ??= setTimeout(() => giveTo(follow, NOTHING, true), KEPT_BACK_MS);
            return true;
        }
        clearTimeout(due);
        due = undefined;
        if (isCaught || isWhole) {
            letGo();
        }
        if (isCaught) {
            keptBack = [];
            req.destroy();
            return false;
        }
        const given = keptBack;
        keptBack = [];
        return given.map(({ piece, encoding }) => push.call(req, piece, encoding)).at(-1) ?? true;
    };

    /** Ends the wait for the beginning, while somebody waits. */
    let isEnough = () => undefined as void;
    if (!isWhole) {
        arriving.push = (piece, encoding) => {
            const bytes = typeof piece === "string" ? Buffer.from(piece, encoding) : (piece ?? NOTHING);
            arrived += bytes.length;
            isWhole ||= piece === null;
            if (seenBy) {
                keptBack.push({ piece, encoding });
                return giveTo(seenBy, bytes, false);
            }
            if (piece === null) {
                // Its end is said once the website is there to hear it: what it does to the last bytes it does then.
                endsLater = true;
                isEnough();
                return false;
            }
            pieces.push(bytes);
            size += bytes.length;
            const isRoom = push.call(req, piece, encoding);
            if (isDone()) {
                isEnough();
            }
            return isRoom;
        };
    }

    const wait = (resolve: (beginning: Beginning) => void) => {
        const done = () => {
            clearTimeout(timer);
            req.off("close", done);
            if (waitedFor === null) {
                waitedFor = pieces.length;
                inside.highWaterMark = highWaterMark;
                resolve({ bytes: new Uint8Array(Buffer.concat(pieces)), isWhole });
            }
        };
        const timer = setTimeout(done, sentWithinMs(req.headers["content-length"] !== undefined));
        const { _expect_continue: asksFirst, _sent100: isTold } = res as { _expect_continue?: boolean; _sent100?: boolean };
        isEnough = done;
        // What is only sent once the website has said "go on" is not waited for: that is the website's to say.
        if (isDone() || req.destroyed || (asksFirst === true && isTold !== true)) {
            done();
            return;
        }
        // So much may lie there before the connection is told to wait.
        inside.highWaterMark = Math.max(highWaterMark, most);
        req.once("close", done);
        const isPlain = (req as unknown) instanceof http.IncomingMessage;
        if (!isPlain) {
            // Of HTTP/2 nothing arrives before somebody asks for it, nor of what stands for a request on Lambda. This asks, and takes nothing.
            req.read(0);
            // Where a website turns something away without reading it, Node ends that as soon as the answer is out, but not once anybody has asked for it.
            const { stream: over } = req as { stream?: { destroyed: boolean; close?(): void; once?(event: "finish", then: () => void): void } };
            over?.once?.("finish", () => {
                if (over.close !== undefined && req.readableFlowing === null && !req.readableDidRead) {
                    setImmediate(() => {
                        // Some answer first, and read what was sent to them a moment later.
                        if (!over.destroyed && req.readableFlowing === null && !req.readableDidRead) {
                            // As long as something of it lies there its sender is not told that it is over.
                            req.resume();
                            setImmediate(() => over.destroyed || over.close?.());
                        }
                    });
                }
            });
        } else if ((req.socket as { _paused?: boolean })._paused !== true) {
            // The connection may have been told to wait already, with less than there is room for now.
            req.socket.resume();
        }
    };
    let beginning: Promise<Beginning> | undefined;
    return {
        beginning: () => (beginning ??= new Promise(wait)),
        goesOn(follow) {
            if (seenBy !== undefined) {
                return true;
            }
            seenBy = follow;
            const meanwhile = pieces.splice(0).slice(waitedFor ?? 0);
            // Whatever goes wrong here, the website hears the end of the request below. One that never does waits for it, and so does its visitor.
            const isEnded = follow !== null && orElse(() => meanwhile.some((piece) => follow.look(piece, false, true)) || (isThrough() && follow.look(NOTHING, true) === true), false);
            if (follow === null || isWhole || isEnded) {
                letGo();
            }
            if (isEnded) {
                req.destroy();
            } else if (endsLater) {
                setImmediate(() => req.destroyed || push.call(req, null));
            }
            return !isEnded;
        },
    };
}

/** Opens gzip and deflate, whichever of the two it says it is: so does Koa. */
const unzip = () => zlib.createUnzip({ finishFlush: zlib.constants.Z_SYNC_FLUSH });
/** What opens what was pressed. It may stop in the middle. */
const OPENS: Record<string, (() => stream.Transform) | undefined> = {
    gzip: unzip,
    "x-gzip": unzip,
    deflate: unzip,
    br: () => zlib.createBrotliDecompress({ finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH }),
    // Only newer versions of Node have this one.
    zstd: (zlib as { createZstdDecompress?: () => stream.Transform }).createZstdDecompress,
};

/** Opens what was pressed on its way, as far as it is there and no further than so many bytes. */
function opened(bytes: Uint8Array, how: string, most: number): Promise<Uint8Array> {
    return new Promise((resolve) => {
        const pieces: Uint8Array[] = [];
        let size = 0;
        const open = OPENS[how]?.();
        const done = () => {
            open?.destroy();
            resolve(new Uint8Array(Buffer.concat(pieces).subarray(0, most)));
        };
        if (open === undefined) {
            done();
            return;
        }
        open.on("data", (piece: Uint8Array) => {
            pieces.push(piece);
            size += piece.length;
            if (size >= most) {
                done();
            }
        });
        // Where it breaks off, what was opened before that counts.
        open.on("end", done);
        open.on("error", done);
        open.end(bytes);
    });
}
