// Cloudflare Workers: the whole Worker is one line.
//
//   export { default } from "@cantic/maze/cloudflare";       // reads the CANTIC_SITE_KEY secret
//
// Put the Worker on a route in front of the site. It needs no change to the site itself. A Worker that is the site has the plugin around its own answers:
//
//   export default withMaze({ origin: (request, env, ctx) => site.fetch(request, env, ctx) });

import { createMaze, DEFAULT_ENDPOINT, type Maze, type MazeContext, type MazeOptions, type Follow, KEPT_BACK_MS, settingsIn } from "./core.js";
import { aloneWith, createKeys, isKey, isOff, keyOfItsOwn, keysOfMany, keysSetIn, type Memory, nameIn, numberOf, SAY_SO_IN_COPIES } from "./keys.js";
import { leadsTo } from "./hunt.js";
import { INNER_HEADER, ownAddress, robotsIn, sentAnswer, strangersHeaders, tellsOfRobots } from "./inner.js";
import { lookedAt } from "./leaks.js";
import { cookiesIn, isNo, orElse, piecesFrom, sayer, unquoted, withoutKey } from "./small.js";
import { dropped } from "./view.js";

export interface WorkerEnv {
    /**
     * The website's key. Where one Worker stands in front of several, one for each: "www.yoursite.com=cd_..., app.yoursite.com=cd_...". Cloudflare takes five kilobytes in one
     * variable, so there may be more of them: CANTIC_SITE_KEY_2 to CANTIC_SITE_KEY_9. They are named one by one, because TypeScript takes nobody's own interface for something
     * with an index signature.
     */
    CANTIC_SITE_KEY?: string;
    CANTIC_SITE_KEY_2?: string;
    CANTIC_SITE_KEY_3?: string;
    CANTIC_SITE_KEY_4?: string;
    CANTIC_SITE_KEY_5?: string;
    CANTIC_SITE_KEY_6?: string;
    CANTIC_SITE_KEY_7?: string;
    CANTIC_SITE_KEY_8?: string;
    CANTIC_SITE_KEY_9?: string;
    CANTIC_ENDPOINT?: string;
    /** Addresses that are never handed over, separated by commas: "/api/,/account". */
    CANTIC_NEVER?: string;
    CANTIC_SCANNERS?: string;
    /** Addresses that nobody has any business at, separated by commas: "/old-admin/,/export.csv". Whoever asks for one is caught. */
    CANTIC_TRIPWIRES?: string;
    /** Addresses that the website does not use and never will, separated by commas: "/db.sql,/old-backup.zip". They are the maze's, and the website is not asked about them. */
    CANTIC_DECOYS?: string;
    /** Names of cookies whose requests are never handed over, separated by commas. */
    CANTIC_SESSION_COOKIES?: string;
    /** The name of the cookie that says who is logged in, or several, separated by commas: whoever is caught is known by it from then on, wherever they come from. */
    CANTIC_LOGIN_COOKIE?: string;
    /** "off" leaves the website's own addresses alone: nobody is held. */
    CANTIC_HUNT?: string;
    /** "wait" has whoever comes to a copy of the Worker that has only just started wait until it knows who is locked out at the others: a second and a half at the most. */
    CANTIC_START?: string;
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

const asksForRobots = (request: Request): boolean => request.method === "GET" && new URL(request.url).pathname === "/robots.txt";

/** What a website is asked for a request that goes on to it, and whether follow has ended that since. */
function askedOf(request: Request, follow: Follow | null): ReturnType<typeof followedBy> {
    if (asksForRobots(request)) {
        // "It is as it was when you last asked" is said of the website's own file, and not of what is added to it.
        const plain = new Headers(request.headers);
        ["if-none-match", "if-modified-since", "range"].forEach((name) => plain.delete(name));
        return { request: new Request(request, { headers: plain }), wasEnded: () => false };
    }
    return follow === null || request.body === null ? { request, wasEnded: () => false } : followedBy(request, follow);
}

/** What goes out in the place of a website's answer that is there, and has not gone out yet. Null for that answer itself. */
async function inPlaceOf(response: Response, maze: Maze, request: Request, context: MazeContext): Promise<Response | null> {
    // It may be the maze's to answer after all.
    const cookies = cookiesIn(response.headers);
    const to = leadsTo((name) => response.headers.get(name));
    const instead = await maze.instead(request, context, response.status, cookies, to);
    if (instead !== null) {
        dropped(response.body);
        return instead;
    }
    const look = maze.lookAt(context);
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
    const told = maze.answered(request, context, response.status, cookies, response.headers.has("www-authenticate"), response.headers.get("content-type") ?? "", to, () => [...response.headers]);
    context.waitUntil?.(told);
    // A site without a robots.txt still gets one that points into the maze. Whatever else the website says of it, that it moved or that it cannot be had, is said as it is.
    if (!asksForRobots(request) || !tellsOfRobots(response) || !(await maze.hasRobotsEntrances({ everything: false }))) {
        return null;
    }
    const pointing = await maze.robotsAnswer(await robotsIn(response.clone()));
    dropped(response.body);
    return pointing;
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
    /** One for each website, by its key, where the keys of several are set together. What it knows of a visitor to one it does not know at another. */
    const each = new Map<string, ReturnType<typeof inFrontOf>>();
    const said = new Set<string>();
    let [read, keys]: [string, Map<string, string> | null] = ["", null];

    /** What stands in front of the website that a request is for. */
    function inFront(request: Request, env: WorkerEnv): ReturnType<typeof inFrontOf> {
        const set = options.siteKey === undefined ? keysSetIn(env as Record<string, unknown>) : unquoted(options.siteKey);
        if (set !== read) {
            [read, keys] = [set, keysOfMany(set)];
            each.clear();
        }
        if (keys === null) {
            return itself;
        }
        const { hostname } = new URL(request.url);
        const name = nameIn(keys, hostname.toLowerCase());
        if (name === undefined) {
            if (!said.has(hostname) && said.size < SAID_OF) {
                said.add(hostname);
                sayer(options.warn)(`Cantic Maze does nothing for ${hostname}: CANTIC_SITE_KEY has keys for ${[...keys.keys()].join(", ")}, and none for this one.`);
            }
            return leftAlone;
        }
        const siteKey = keys.get(name) ?? "";
        // A website may have several names, each with the same key. A word such as "off" or "alone" may stand behind several websites.
        const its = isKey(siteKey) ? siteKey : name;
        const inFrontOfIt = each.get(its) ?? inFrontOf({ ...options, siteKey });
        each.set(its, inFrontOfIt);
        return inFrontOfIt;
    }

    return {
        async fetch(request: Request, env: WorkerEnv = {}, ctx?: WorkerContext): Promise<Response> {
            return orElse(() => inFront(request, env), leftAlone).fetch(request, env, ctx);
        },
        /**
         * Whether whoever sent a request is locked out right now, for addresses that your own code keeps away from the plugin, such as a sign-in by SAML:
         *
         *   if (await maze.isHeld(request, env, ctx)) return new Response(null, { status: 404 });
         *
         * It is only looked up. The request is not judged, not counted and not sent anywhere, and nobody is locked out for it. Give it the request as it came. Somebody in a browser who
         * is only locked out for what your website refused them, such as wrong passwords, or for what was done with their login elsewhere, is not: signing in is how they get back. Where
         * anything goes wrong the answer is false.
         */
        async isHeld(request: Request, env: WorkerEnv = {}, ctx?: WorkerContext): Promise<boolean> {
            try {
                return await inFront(request, env).isHeld(request, env, ctx);
            } catch {
                return false;
            }
        },
    };
}

/** Said where a Worker's own code calls the plugin and leaves something out. */
const withoutCtx = (called: string): string =>
    `Cantic Maze was called without ctx, so Cloudflare ends whatever it still does as soon as an answer is out, and it may never know who is a search engine or who was caught elsewhere. Pass on all three: maze.${called}(request, env, ctx).`;

/** The plugin in front of one website. */
function inFrontOf(options: WorkerMazeOptions) {
    let plugin: Maze | null = null;
    let isToldOfCtx = false;
    const sayWithoutKey = withoutKey(options.warn);
    /** What the plugin guards with here where it does so by itself, as long as this copy of the Worker runs. */
    let ownKey = "";
    /** What is set for this Worker, as the last request brought it along. */
    let set = "";
    const keys = createKeys({ siteKey: () => set, endpoint: "", fetch, warn: options.warn });

    /** The plugin by what is set now, made with the first request that takes one. Null where there is to be none: it is switched off, or was given no key. */
    function pluginFor(env: WorkerEnv): Maze | null {
        set = unquoted(options.siteKey ?? env.CANTIC_SITE_KEY);
        if (isOff(set)) {
            return null;
        }
        /** Set where the plugin is to guard by itself, and talk to nobody. */
        const text = aloneWith(set === "" ? options.site : set);
        const siteKey = keys.now();
        if (text === null && siteKey === "") {
            sayWithoutKey();
            return null;
        }
        if (text !== null && ownKey === "") {
            ownKey = keyOfItsOwn(text);
            if (text === "") {
                sayer(options.warn)(SAY_SO_IN_COPIES);
            }
        }
        plugin ??= createMaze({
            kind: "cloudflare",
            ...options,
            siteKey: text === null ? siteKey : ownKey,
            isByItself: text !== null,
            memory: text === null ? memoryNear(siteKey) : undefined,
            ...settingsIn((name) => (env as Record<string, string | undefined>)[name], options),
        });
        return plugin;
    }

    /** Whose request it is, which a Worker is told by Cloudflare itself, and what has the plugin's work go on once the answer is out. called is what it is that a Worker's own code calls. */
    function cameBy(request: Request, ctx: WorkerContext | undefined, called: "fetch" | "isHeld"): MazeContext {
        const clientIp = request.headers.get("cf-connecting-ip") ?? "";
        const waitUntil = typeof ctx?.waitUntil === "function" ? (task: Promise<unknown>) => ctx.waitUntil?.(task) : undefined;
        if (waitUntil === undefined && !isToldOfCtx) {
            isToldOfCtx = true;
            sayer(options.warn)(withoutCtx(called));
        }
        return { clientIp, vouched: clientIp !== "", waitUntil };
    }

    return {
        async isHeld(request: Request, env: WorkerEnv, ctx?: WorkerContext): Promise<boolean> {
            const maze = pluginFor(env);
            return maze !== null && maze.isHeld(request, cameBy(request, ctx, "isHeld"));
        },
        async fetch(request: Request, env: WorkerEnv = {}, ctx?: WorkerContext): Promise<Response> {
            const origin = async (incoming: Request): Promise<Response> => (options.origin === undefined ? fetch(incoming) : options.origin(incoming, env, ctx));
            let maze: Maze | null = null;
            let mazeResponse: Response | null = null;
            let context: MazeContext = {};
            try {
                maze = pluginFor(env);
                if (maze === null) {
                    // A Worker runs in many places at once, and in each only for a while: it has to be given its key.
                    return (isOff(set) ? null : await keys.answer(new URL(request.url).pathname, null)) ?? origin(request);
                }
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
                context = { ...cameBy(request, ctx, "fetch"), own, outside, send, answers: true };
                mazeResponse = await maze.handle(request, context);
            } catch {
                // Whatever goes wrong here, the site itself must keep working.
                return origin(request);
            }
            if (mazeResponse !== null) {
                return mazeResponse;
            }

            const asked = orElse(() => askedOf(request, (options.follow ?? !isNo(env.CANTIC_FOLLOW)) ? (maze?.follow(context) ?? null) : null), { request, wasEnded: () => false });
            const response = await origin(asked.request).catch(async (error: unknown) => {
                if (asked.wasEnded()) {
                    return new Response(null, { status: 400 });
                }
                // Whoever is only being tried is answered as a stranger is, also where the website breaks off.
                const instead = await maze.instead(request, context, 503);
                if (instead === null) {
                    throw error;
                }
                return instead;
            });
            // The website has answered, and that is what its visitor came for: whatever goes wrong from here on, they are given it.
            return (await inPlaceOf(response, maze, request, context).catch(() => null)) ?? response;
        },
    };
}

export default withMaze();
