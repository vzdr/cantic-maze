// Cloudflare Workers: the whole Worker is one line.
//
//   export { default } from "@cantic/maze/cloudflare";       // reads the CANTIC_SITE_KEY secret
//
// Put the Worker on a route in front of the site. It needs no change to the site itself. A Worker that is the site has the plugin around its own answers:
//
//   export default withMaze({ origin: (request, env, ctx) => site.fetch(request, env, ctx) });

import { createMaze, DEFAULT_ENDPOINT, type Maze, type MazeContext, type MazeOptions, type Follow, huntSetting, KEPT_BACK_MS, listed } from "./core.js";
import { aloneWith, createKeys, isOff, keyOfItsOwn, keysOfMany, type Memory, numberOf, SAY_SO_IN_COPIES } from "./keys.js";
import { leadsTo } from "./hunt.js";
import { INNER_HEADER, ownAddress, sentAnswer, strangersHeaders } from "./inner.js";
import { lookedAt } from "./leaks.js";
import { isNo, isOne, piecesFrom, unquoted, withoutKey } from "./small.js";
import { dropped } from "./view.js";

export interface WorkerEnv {
    /** The website's key. Where one Worker stands in front of several, one for each: "www.yoursite.com=cd_..., app.yoursite.com=cd_...". */
    CANTIC_SITE_KEY?: string;
    CANTIC_ENDPOINT?: string;
    /** Addresses that are never handed over, separated by commas: "/api/,/account". */
    CANTIC_NEVER?: string;
    CANTIC_SCANNERS?: string;
    /** Addresses that nobody has any business at, separated by commas: "/old-admin/,/export.csv". Whoever asks for one is caught. */
    CANTIC_TRIPWIRES?: string;
    /** Names of cookies whose requests are never handed over, separated by commas. */
    CANTIC_SESSION_COOKIES?: string;
    /** "off" leaves the website's own addresses alone: nobody is held. */
    CANTIC_HUNT?: string;
    /** "off" looks at the first 128 KB of what is sent and no further. On Cloudflare's free plan a request may take ten milliseconds, and large uploads take about that. */
    CANTIC_FOLLOW?: string;
    CANTIC_LOG?: string;
}

export interface WorkerMazeOptions extends Partial<MazeOptions> {
    /** How to reach the real site. Defaults to passing the request on to the origin. A Worker that is the site itself answers here, with all that it was given. */
    origin?: (request: Request, env: any, ctx: any) => Response | Promise<Response>;
    /** Whether the rest of what is sent is looked at as well where it is longer than 128 KB (the CANTIC_FOLLOW setting does the same). */
    follow?: boolean;
}

export interface WorkerContext {
    waitUntil?(task: Promise<unknown>): void;
}

/**
 * A request as the website is given it, where the plugin has to see the rest of what is sent with it before that. It breaks off where the plugin
 * says so, and wasEnded says whether it did.
 */
function followedBy(request: Request, { known, look }: Follow): { request: Request; wasEnded: () => boolean } {
    const length = Number(request.headers.get("content-length") ?? "");
    const isSaid = Number.isInteger(length) && length > 0;
    const { FixedLengthStream: OfLength } = globalThis as { FixedLengthStream?: new (length: number) => TransformStream<Uint8Array, Uint8Array> };
    // A website that was told how much there is to come still is.
    const { readable, writable } = isSaid && OfLength !== undefined ? new OfLength(length) : new TransformStream<Uint8Array, Uint8Array>();
    const to = writable.getWriter();
    // A body that breaks off ends there for Cloudflare as if that was all of it, and the website would take it for whole. This ends the request itself.
    const stop = new AbortController();
    let isEnded = false;
    /** What the website is not given before it was looked at. */
    let keptBack: Uint8Array[] = [];
    let due: ReturnType<typeof setTimeout> | undefined;
    const give = (isCaught: boolean | null) => {
        if (isCaught === null) {
            // Whoever sends little pieces may wait for what the website says to them.
            due ??= setTimeout(() => give(look(new Uint8Array(0), false, true)), KEPT_BACK_MS);
            return;
        }
        clearTimeout(due);
        due = undefined;
        const pieces = isCaught ? [] : keptBack;
        keptBack = [];
        if (isCaught) {
            isEnded = true;
            stop.abort(new Error("Cantic Maze: what is sent here goes no further."));
            void to.abort(stop.signal.reason).catch(() => undefined);
        }
        pieces.forEach((piece) => void to.write(piece).catch(() => undefined));
    };
    const pass = async () => {
        const pieces = piecesFrom(request.body as ReadableStream<Uint8Array>, isSaid);
        let [at, isThrough] = [0, false];
        for (;;) {
            const { done, value: piece = new Uint8Array(0) } = await pieces.read();
            if (isEnded) {
                return;
            }
            const later = piece.subarray(Math.max(0, known - at));
            at += piece.length;
            if (piece.length > 0) {
                keptBack.push(piece);
            }
            // Whoever was told how much there is to come takes it for whole with its last byte, and does not wait for its end.
            const isLast = done || (isSaid && at >= length);
            if (!isThrough && (later.length > 0 || isLast)) {
                give(look(later, isLast));
            } else {
                give(false);
            }
            isThrough ||= isLast;
            if (done) {
                await (isEnded ? undefined : to.close());
                return;
            }
            await to.ready;
        }
    };
    void pass().catch((error: unknown) => {
        // Whoever sent it is gone in the middle of it.
        stop.abort(error);
        return to.abort(error).catch(() => undefined);
    });
    const signal = request.signal === undefined || AbortSignal.any === undefined ? stop.signal : AbortSignal.any([request.signal, stop.signal]);
    return { request: new Request(request, { body: readable, signal, duplex: "half" } as RequestInit), wasEnded: () => isEnded };
}

/** What a Worker is given to keep something in, where it runs. */
interface Caches {
    open(name: string): Promise<{ match(address: string): Promise<Response | undefined>; put(address: string, answer: Response): Promise<void> }>;
}
const KEPT_FOR_S = 30 * 86_400;

/**
 * A place for what the owner chose (createMaze), for the Worker's next copy in the same city: a cache by itself, that no visitor is given anything from. It goes by the
 * key alone. A website has several names, and whoever comes first by one of them must not find another word than the rest. The address is only a name: nobody asks there.
 */
function memoryNear(siteKey: string): Memory | undefined {
    const caches = Reflect.get(globalThis, "caches") as Caches | undefined;
    if (typeof caches?.open !== "function") {
        return undefined;
    }
    const cache = () => caches.open("cantic-maze");
    const address = async () => `${DEFAULT_ENDPOINT}/${await numberOf(siteKey)}/chosen`;
    return {
        read: async () => (await (await cache()).match(await address()))?.text() ?? null,
        write: async (word) => (await cache()).put(await address(), new Response(word, { headers: { "cache-control": `max-age=${KEPT_FOR_S}` } })),
    };
}

/** So many websites at the most it is said of that they have no key. Whoever comes by a name that somebody made up is not to fill a log. */
const SAID_OF = 20;

export function withMaze(options: WorkerMazeOptions = {}) {
    const [itself, leftAlone] = [inFrontOf(options), inFrontOf({ ...options, siteKey: "off" })];
    /** One for each website, where their keys are set together. What it knows of a visitor to one it does not know at another. */
    const each = new Map<string, ReturnType<typeof inFrontOf>>();
    const said = new Set<string>();
    let [read, keys]: [string, Map<string, string> | null] = ["", null];
    return {
        async fetch(request: Request, env: WorkerEnv = {}, ctx?: WorkerContext): Promise<Response> {
            const set = unquoted(options.siteKey ?? env.CANTIC_SITE_KEY);
            if (set !== read) {
                [read, keys] = [set, keysOfMany(set)];
                each.clear();
            }
            if (keys === null) {
                return itself.fetch(request, env, ctx);
            }
            const { hostname } = new URL(request.url);
            const siteKey = keys.get(hostname.toLowerCase());
            if (siteKey === undefined && !said.has(hostname) && said.size < SAID_OF) {
                said.add(hostname);
                (options.warn ?? console.warn)(`Cantic Maze does nothing for ${hostname}: CANTIC_SITE_KEY has keys for ${[...keys.keys()].join(", ")}, and none for this one.`);
            }
            if (siteKey !== undefined && !each.has(hostname)) {
                each.set(hostname, inFrontOf({ ...options, siteKey }));
            }
            return (each.get(hostname) ?? leftAlone).fetch(request, env, ctx);
        },
    };
}

/** The plugin in front of one website. */
function inFrontOf(options: WorkerMazeOptions) {
    let plugin: Maze | null = null;
    const sayWithoutKey = withoutKey(options.warn);
    /** What the plugin guards with here where it does so by itself, as long as this copy of the Worker runs. */
    let ownKey = "";
    /** What is set for this Worker, as the last request brought it along. */
    let set = "";
    const keys = createKeys({ siteKey: () => set, endpoint: "", fetch, warn: options.warn });
    return {
        async fetch(request: Request, env: WorkerEnv = {}, ctx?: WorkerContext): Promise<Response> {
            const origin = async (incoming: Request): Promise<Response> => (options.origin === undefined ? fetch(incoming) : options.origin(incoming, env, ctx));
            set = unquoted(options.siteKey ?? env.CANTIC_SITE_KEY);
            if (isOff(set)) {
                return origin(request);
            }
            /** Set where the plugin is to guard by itself, and talk to nobody. */
            const text = aloneWith(set === "" ? options.site : set);
            const siteKey = keys.now();
            if (text === null && siteKey === "") {
                sayWithoutKey();
                // A Worker runs in many places at once, and in each only for a while: it has to be given its key.
                return (await keys.answer(new URL(request.url).pathname, null)) ?? origin(request);
            }
            if (text !== null && ownKey === "") {
                ownKey = keyOfItsOwn(text);
                if (text === "") {
                    (options.warn ?? console.warn)(SAY_SO_IN_COPIES);
                }
            }
            let mazeResponse: Response | null = null;
            let context: MazeContext = {};
            try {
                plugin ??= createMaze({
                    kind: "cloudflare",
                    ...options,
                    siteKey: text === null ? siteKey : ownKey,
                    isByItself: text !== null,
                    memory: text === null ? memoryNear(siteKey) : undefined,
                    endpoint: options.endpoint ?? env.CANTIC_ENDPOINT,
                    never: options.never ?? listed(env.CANTIC_NEVER),
                    sessionCookies: options.sessionCookies ?? listed(env.CANTIC_SESSION_COOKIES),
                    scanners: options.scanners ?? listed(env.CANTIC_SCANNERS),
                    tripwires: options.tripwires ?? listed(env.CANTIC_TRIPWIRES),
                    hunt: options.hunt ?? huntSetting(env.CANTIC_HUNT, options.warn),
                    log: options.log ?? isOne(env.CANTIC_LOG),
                });
                const waitUntil = typeof ctx?.waitUntil === "function" ? (task: Promise<unknown>) => ctx.waitUntil?.(task) : undefined;
                // The website is behind this Worker: it is asked directly.
                const own = async (pathname: string, search = "") => {
                    try {
                        const address = ownAddress(new URL(request.url), pathname, search);
                        if (address === null) {
                            return null;
                        }
                        const asked = await origin(new Request(address, { headers: { "user-agent": request.headers.get("user-agent") ?? "" }, redirect: "manual" }));
                        dropped(asked.body);
                        return asked.status;
                    } catch {
                        return null;
                    }
                };
                // What an outsider is shown: the website's answer to what a stranger's request says.
                const outside: MazeContext["outside"] = async (pathname, method, search, as) => {
                    const address = ownAddress(new URL(request.url), pathname, search);
                    try {
                        if (address === null) {
                            return null;
                        }
                        return await origin(new Request(address, { method, headers: strangersHeaders(request.headers, as), redirect: "manual" }));
                    } catch {
                        return null;
                    }
                };
                const send: MazeContext["send"] = (pathname, type, body, as, action) =>
                    sentAnswer(new URL(request.url), pathname, type, body, as, action, "", request.headers, ((address: string, init: RequestInit) => {
                        // Behind a Worker nothing has to be let past the plugin.
                        const headers = new Headers(init.headers);
                        headers.delete(INNER_HEADER);
                        return origin(new Request(address, { ...init, headers }));
                    }) as typeof fetch);
                // A Worker is told whose request it is by Cloudflare itself.
                const clientIp = request.headers.get("cf-connecting-ip") ?? "";
                context = { clientIp, vouched: clientIp !== "", waitUntil, own, outside, send, answers: true };
                mazeResponse = await plugin.handle(request, context);
            } catch {
                // Whatever goes wrong here, the site itself must keep working.
                return origin(request);
            }
            if (mazeResponse !== null) {
                return mazeResponse;
            }

            const url = new URL(request.url);
            const isRobots = request.method === "GET" && url.pathname === "/robots.txt";
            // "It is as it was when you last asked" is said of the website's own file, and not of what is added to it.
            const plain = new Headers(request.headers);
            ["if-none-match", "if-modified-since", "range"].forEach((name) => plain.delete(name));
            const follow = (options.follow ?? !isNo(env.CANTIC_FOLLOW)) ? plugin.follow(context) : null;
            const followed = follow === null || request.body === null ? null : followedBy(request, follow);
            const response = await origin(isRobots ? new Request(request, { headers: plain }) : (followed?.request ?? request)).catch((error: unknown) => {
                if (followed?.wasEnded() === true) {
                    return new Response(null, { status: 400 });
                }
                throw error;
            });
            // It has not gone out yet: where it is the maze's to answer after all, it does.
            const instead = await plugin.instead(request, context, response.status);
            if (instead !== null) {
                dropped(response.body);
                return instead;
            }
            const look = plugin.lookAt(context);
            const looked = look === null ? null : lookedAt(response, look).catch(() => null);
            if (looked !== null && look?.isSample === true) {
                // It is only to be known what it says: nobody waits for that.
                context.waitUntil?.(looked);
            }
            const other = look?.isSample === true ? null : await looked;
            if (other !== null) {
                dropped(response.body);
                return other;
            }
            // How the website answered is told to the plugin, which counts it for a program.
            const told = plugin.answered(request, context, response.status, response.headers.getSetCookie(), response.headers.has("www-authenticate"), response.headers.get("content-type") ?? "", leadsTo((name) => response.headers.get(name)));
            ctx?.waitUntil?.(told);
            // Whatever else the website says of it, that it moved or that it cannot be had, is said as it is.
            if (isRobots && (response.status === 200 || response.status === 404 || response.status === 410)) {
                // A site without a robots.txt still gets one that points into the maze.
                const original = response.ok ? await response.text() : "";
                const merged = await plugin.robots(original);
                if (merged === original) {
                    return response.ok ? new Response(original, response) : response;
                }
                if (!response.ok) {
                    dropped(response.body);
                }
                return new Response(merged, { status: 200, headers: { "content-type": "text/plain; charset=utf-8" } });
            }

            return response;
        },
    };
}

export default withMaze();
