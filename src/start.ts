// In front of every web server that a program in Node.js starts, without a line in its code:
//
//   node --import @cantic/maze/start server.js               // reads CANTIC_SITE_KEY
//
// What a server of http, https or HTTP/2 hands out goes through mazeNode first, the way tools for monitoring do it. So the plugin comes before any
// middleware, also where the server is part of a framework and nowhere in the website's own code. WebSockets are left alone, and so is Next.js.
//
// A website has to start, whatever goes wrong in here: the part that decides is loaded beside it, and where that cannot be the website runs without.

import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";

import type { mazeNode, NodeMazeOptions } from "./node.js";
import { numberHere } from "./shelf.js";
import { inProgram, isSeen, orElse, sayInLog, withoutKey } from "./small.js";

type Decides = ReturnType<typeof mazeNode>;

/** What a server hands a request out by. Whoever says themselves whether something may be sent at all listens to the others. */
const HANDS_OUT = new Set<string | symbol>(["request", "checkContinue", "checkExpectation"]);

const program = inProgram();
/** One for each server: two of them in a program need not have the same addresses. */
const decides = new WeakMap<object, Decides>();
const sayWithoutKey = withoutKey();
let isNextSaid = false;
let part: Promise<typeof mazeNode | null> | undefined;

const load = () =>
    (part ??= import("./node.js").then(
        (loaded) => loaded.mazeNode,
        (error: unknown) => {
            sayInLog(`Cantic Maze cannot be loaded, and this website runs without it: ${String(error)}`);
            return null;
        },
    ));

/** What the website's own code says where it has the plugin in it as well. That holds here too. */
const options = () => (program.options ?? {}) as NodeMazeOptions;
const hasKey = () => (options().siteKey ?? process.env.CANTIC_SITE_KEY ?? "").trim() !== "";
/** Whether there is a key, or one is to come once the website is live: then its package.json says which website it is (keys.ts). */
const number = numberHere({ fs, path });
const isOurs = () => hasKey() || (options().site ?? number) !== "";

/** Next.js has a place of its own for the plugin. From there it asks the website now and then, and what stands in front of that as well would take each question for a visitor's. */
function isNext(): boolean {
    const is = process.env.NEXT_RUNTIME !== undefined || "_traceGlobals" in globalThis;
    if (is && !isNextSaid) {
        isNextSaid = true;
        sayInLog(`Cantic Maze does nothing here: this website runs on Next.js, and there its place is the proxy file. This puts it there: npx @cantic/maze@latest yourwebsite.com`);
    }
    return is;
}

/** Whether the plugin is to look at a request here. */
function isToBeAsked(req: IncomingMessage): boolean {
    if (isSeen(req)) {
        return false;
    }
    if (!isOurs()) {
        sayWithoutKey();
        return false;
    }
    return !isNext();
}

/** Has the plugin look at a request before anybody else does. goOn hands it out, as if nothing had been in between. */
function askFirst(server: http.Server, req: IncomingMessage, res: ServerResponse, goOn: () => boolean): boolean {
    let isOn = false;
    const next = () => {
        if (!isOn) {
            isOn = true;
            // In a turn of its own: what the website throws then is said as Node always says it, and is no fault of the plugin's.
            queueMicrotask(goOn);
        }
    };
    const decide = async (known: Decides) => known(req, res, next);
    const known = decides.get(server);
    const isDecided = known !== undefined ? decide(known) : load().then((make) => {
        if (make === null) {
            next();
            return;
        }
        const made = decides.get(server) ?? make(options());
        decides.set(server, made);
        return decide(made);
    });
    isDecided.catch(() => (res as ServerResponse | undefined)?.headersSent === true || next());
    return true;
}

/** Has every server of a kind come by here with what it hands out. Something that stands there already, such as a tool for monitoring, goes on being told. */
function standBefore(kind: http.Server) {
    const theirs = Object.hasOwn(kind, "emit") ? kind.emit : undefined;
    const above = Object.getPrototypeOf(kind) as http.Server;
    const emit = function (this: http.Server, name: string | symbol, ...said: unknown[]): boolean {
        const goOn = () => Reflect.apply(theirs ?? above.emit, this, [name, ...said]) as boolean;
        if (name === "listening" && orElse(isOurs, false)) {
            // The key may only have come with the website's own settings.
            void load();
        }
        const [req, res] = said as [IncomingMessage, ServerResponse];
        return HANDS_OUT.has(name) && this.listenerCount(name) > 0 && orElse(() => isToBeAsked(req), false) ? askFirst(this, req, res, goOn) : goOn();
    };
    Object.defineProperty(kind, "emit", { value: emit, writable: true, configurable: true });
}

async function start() {
    standBefore(http.Server.prototype);
    // A Node that was made without encryption has none of these.
    standBefore((await import("node:https")).Server.prototype as unknown as http.Server);
    const { createSecureServer, createServer } = await import("node:http2");
    [createServer(), createSecureServer({})].forEach((one) => standBefore(Object.getPrototypeOf(one) as http.Server));
}

if (!program.isStarted) {
    program.isStarted = true;
    start().catch(() => undefined);
    if (orElse(isOurs, false)) {
        void load();
    }
}
