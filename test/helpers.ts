// What the plugin's tests share: a website's key and marks, a made-up maze service, and a visitor.

import { EventEmitter } from "node:events";
import { createServer, type IncomingMessage, request as httpRequest, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { expect, vi } from "vitest";

import { areaMark, type Maze, entranceMark, type Pack, SET_HEADER, VERSION, weekOf } from "../src/core.js";
import { markNames, saidAlong } from "../src/marks.js";
import { mazeNode } from "../src/node.js";
import { inProgram } from "../src/small.js";

export const SITE_KEY = "cd_test-key";
/** The parts of the plugin that only ever read the files of whoever installs it, and nothing of a visitor's. */
export const READS_ITS_OWNERS_FILES = /^(?:apache|caddy|changes|cli|code|compose|dockerfile|folders|kept|lists|look|machine|manifest|nginx|other|ports|project|scripts|server|service|starts|webserver|wiring|yaml)\.ts$/;
export const ENDPOINT = "https://maze.test";
/** Two more tricks that have nothing to do with each other, nor with one that climbs out of a folder. The same one three times may be one link. */
export const OTHER_TRICKS = ["/pricing?ref=1+union+select+1,2,3--", "/pricing?ref=%24%7Bjndi:ldap://x.example/a%7D"];

// This website's own marks. The plugin works them out for itself from the key, and so do these
// tests: an address without one is not believed, whatever the service says.
export const AREA_MARK = await areaMark(SITE_KEY);
export const WEEK = weekOf(Date.now());
export const [MARK_A, MARK_B, MARK_C, MARK_D] = await Promise.all([0, 1, 2, 3].map((number) => entranceMark(SITE_KEY, WEEK, number)));
export const HIDDEN = `/api/ops-${AREA_MARK}/`;
export const ADMIN = `/admin-${MARK_A}/`;
export const KEYS = `/api/private/${MARK_B}/keys`;
export const BACKUP = `/backup-${MARK_C}.sql`;
export const STAGING = `/staging-${MARK_D}/.env`;
const ENTRANCES = `Disallow: ${ADMIN}\nDisallow: ${BACKUP}\n`;
export const ALL_ENTRANCES = `User-agent: *\n${ENTRANCES}`;
/** The same in the robots.txt of a website that has one. */
export const WITH_ENTRANCES = `User-agent: *\nDisallow: /cart\n${ENTRANCES}`;

export function pack(overrides: Partial<Pack> = {}): Pack {
    return {
        version: "1-abc",
        mode: "active",
        ttlSeconds: 300,
        traps: ["/.env", ADMIN, KEYS, "/xmlrpc.php"],
        prefixes: [HIDDEN],
        headers: { "x-powered-by": "Express", "x-frame-options": "DENY" },
        advertise: {
            robots: [ADMIN, BACKUP],
            links: [KEYS],
            comments: [`TODO: remove ${STAGING} before launch`],
        },
        latest: VERSION,
        hunt: true,
        watch: false,
        ...overrides,
    };
}

export interface Call {
    path: string;
    auth: string | null;
    client: string | null;
    /** What a setting of the website's own says of holding. */
    set: string | null;
    body: Record<string, unknown> | null;
}

export interface FakeMaze {
    fetch: typeof fetch;
    calls: Call[];
    packResponse: () => Response | Promise<Response>;
    mazeResponse: (body: Record<string, unknown>) => Response | Promise<Response>;
}

export const answer = (text: string, status = 200, headers: [string, string][] = [["content-type", "text/plain; charset=utf-8"]]) =>
    Response.json({ pass: false, status, headers, bodyBase64: btoa(text) });

export function fakeMaze(current: Pack = pack()): FakeMaze {
    const maze: FakeMaze = {
        calls: [],
        packResponse: () => Response.json(current),
        mazeResponse: () => answer("SECRET=fake_123"),
        fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = new URL(String(input));
            const headers = new Headers(init?.headers);
            const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
            maze.calls.push({ path: url.pathname, auth: headers.get("authorization"), client: headers.get("x-decoy-client"), set: headers.get(SET_HEADER), body });
            if (url.origin !== ENDPOINT) {
                throw new Error(`unexpected call to ${url.origin}`);
            }
            return url.pathname === "/v1/pack" ? maze.packResponse() : maze.mazeResponse(body ?? {});
        }) as typeof fetch,
    };
    return maze;
}

export const visit = (path: string, headers: Record<string, string> = {}, method = "GET", body?: string) =>
    new Request(`https://shop.acme-store.com${path}`, { method, headers: { "user-agent": "agent/1.0", ...headers }, body });

export async function sha256(text: string) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** What the plugin calls whoever comes from an address with that program or browser. kind is "\nbrowser" for a person's. */
export const nameOf = async (from: string, { "user-agent": agent }: Record<string, string>, kind = "") => (await sha256(`cantic-decoy-visitor:${SITE_KEY}:${from}\n${agent}${kind}`)).slice(0, 16);

export async function checkAddress(siteKey: string) {
    const text = await sha256(`cantic-decoy-check:${siteKey}`);
    return { path: `/.well-known/cantic-decoy-check-${text.slice(0, 16)}`, text };
}

export const mazeCalls = (maze: FakeMaze) => maze.calls.filter((call) => call.path === "/v1/maze");
/** What goes along with every request for one of the maze's addresses: it took the bait, and who it was, by the plugin's own names. */
export const NAME = expect.stringMatching(/^[0-9a-f]{16}$/);
export const BAIT = { held: false, tripped: ["bait"], lure: false, visitor: NAME, address: NAME, watch: false };
export const quiet = { warn: () => undefined };
/** All that an answer to a held visitor may set: the plugin's own mark, by one of the names that this website has for it, written as it writes them. */
export const markOfSite = async (siteKey: string): Promise<RegExp> => new RegExp(`^(?:${(await markNames(siteKey)).join("|")})=[\\w-]{22,40}; ${(await saidAlong(siteKey)).replace(/[/=;]/g, "\\$&")}(?:; Secure)?$`);
export const ITS_MARK = await markOfSite(SITE_KEY);

/**
 * A plugin has no list for a moment after it starts, and lets through what a visitor asks for
 * meanwhile (hold.test.ts, "a visitor never waits for the maze service"). Most tests are about
 * what it does with its list: this one has it before its first request is looked at. The list
 * is asked for at the first request and not before, as ever.
 */
export function warmed(made: Maze): Maze {
    let ready: Promise<unknown> | undefined;
    const first = () => (ready ??= made.matches("/").then(settled));
    return {
        ...made,
        handle: async (request, context) => {
            await first();
            return made.handle(request, context);
        },
        answered: async (...said) => {
            await first();
            return made.answered(...said);
        },
    };
}

/** Lets what was started behind a request's back finish: the list a plugin fetches while it lets its first visitor through. */
export async function settled() {
    // A digest is made on another thread, and is done later where many tests run at once: one of our own comes after those before it.
    for (let round = 0; round < 3; round++) {
        await crypto.subtle.digest("SHA-256", new Uint8Array(1));
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
}

// ---- A website on a server of Node's, with the plugin in front of it as its owner puts it there.

export type Says = (req: IncomingMessage, res: ServerResponse) => void;

export interface Got {
    status: number;
    text: string;
    headers: Record<string, string | string[] | undefined>;
}

/** What a browser says when one of the website's own pages asks for something. */
export const FROM_A_PAGE = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", accept: "*/*" };

export interface OnNode {
    /** How often the plugin is there: twice is what somebody does by mistake, and never is the website alone. */
    times?: number;
    /** Whether it stands in front of the server as well, as it does in a program that was started with it (start.ts). A test that asks for this has to load that. */
    isStarted?: boolean;
    /** Whether nobody has been there yet: the plugin has no list, and asks for one when the first visitor comes. */
    isCold?: boolean;
    list?: Pack;
    options?: NonNullable<Parameters<typeof mazeNode>[0]>;
}

/** So many milliseconds, on a computer of one's own. The machines that try out every change of a repository are slower, and several share one. */
export const within = (ms: number): number => ms * (process.env.CI === undefined ? 1 : 6);

export interface Shop {
    /** Asks for something, and says so where there is no answer within two seconds. It comes from 198.51.100.7, unless it says another. */
    ask: (path: string, headers?: Record<string, string>, body?: string) => Promise<Got>;
    port: number;
    server: Server;
    maze: FakeMaze;
}

/** By the time somebody comes there the plugin has its list. "/first" is not the website's: it is how the list is fetched. */
export async function onNode(says: Says, { times = 1, isStarted = false, isCold = false, list = pack({ doors: { knows: true } }), options = {} }: OnNode = {}): Promise<Shop> {
    const maze = fakeMaze(list);
    maze.mazeResponse = () => Response.json({ pass: true });
    const doFetch = ((input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : fetch(input, init))) as typeof fetch;
    const said = { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: doFetch, trustProxy: true, ...quiet, ...options };
    const plugins = Array.from({ length: times }, () => mazeNode(said));
    const itself = (req: IncomingMessage, res: ServerResponse) => (req.url === "/first" ? res.end() : says(req, res));
    const server = createServer((req, res) => plugins.reduceRight<() => void>((next, plugin) => () => void plugin(req, res, next), () => itself(req, res))());
    if (isStarted) {
        inProgram().options = said;
    } else {
        // Whatever stands in front of all servers here has nothing to do with this one.
        server.emit = EventEmitter.prototype.emit;
    }
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const ask: Shop["ask"] = (path, headers = FROM_A_PAGE, body) =>
        new Promise((resolve) => {
            const request = httpRequest({ host: "127.0.0.1", port, path, method: body === undefined ? "GET" : "POST", headers: { "x-forwarded-for": "198.51.100.7", connection: "close", ...headers } }, (response) => {
                let text = "";
                const said = (status: number) => ({ status, text, headers: response.headers });
                response.on("data", (piece: Buffer) => (text += piece.toString()));
                response.on("end", () => resolve(said(response.statusCode ?? 0)));
                response.on("error", () => resolve({ ...said(0), text: `${text} and there it broke off` }));
            });
            request.on("error", (error) => resolve({ status: 0, text: error.message, headers: {} }));
            request.setTimeout(2000, () => request.destroy(new Error("no answer")));
            request.end(body);
        });
    if (!isCold) {
        await ask("/first", { ...FROM_A_PAGE, "x-forwarded-for": "198.51.100.99" });
        await settled();
    }
    return { ask, port, server, maze };
}

export async function shut(server: Server | null) {
    server?.closeAllConnections();
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
}

/** The least of three times: the machine may have been busy with something else. */
export function quickest(work: () => void): number {
    let least = Number.POSITIVE_INFINITY;
    for (let time = 0; time < 3 && least > 2; time++) {
        const started = performance.now();
        work();
        least = Math.min(least, performance.now() - started);
    }
    return least;
}

/** Waits until something is so. A machine that is busy gets ten seconds for it, and not the one second that vitest gives it. */
export const inTime = <T>(check: () => T | Promise<T>): Promise<T> => vi.waitFor(check, { timeout: 10_000, interval: 25 });
