// Next.js: one small file in the website's code.
//
//   // proxy.ts (Next.js 16 and later)
//   export { proxy } from "@cantic/maze/next";               // reads CANTIC_SITE_KEY
//
//   // middleware.ts (Next.js 15 and earlier)
//   export { middleware } from "@cantic/maze/next";
//
// or, in front of a proxy or middleware the website already has:
//
//   export const proxy = mazeFirst(yourProxy);               // see mazeFirst below
//
// And one line in the root layout, so that something reading the website's pages comes across
// a way into the maze (see tunnels below).

import type { IncomingMessage } from "node:http";

import { listen, type Underway } from "./answers.js";
import { createMaze, endpointFrom, type Maze, type MazeContext, type MazeOptions, firstForwarded, huntSetting, listed, proxiesInFront, reachedFrom, type Visitor, visitorBehind } from "./core.js";
import { createKeys, type Keys, memoryOn, runsInCopies, ticketIn } from "./keys.js";
import { isInCluster, shelfHere } from "./shelf.js";
import { askedName, INNER_HEADER, isAskedBy, isWrittenAsTold, KNOCK_HEADER, outsideAnswer, ownStatus, readOwnRobots, sendThrough, sentAnswer, strangersHeaders, TRIED_HEADER, underName } from "./inner.js";
import { isPage } from "./leaks.js";
import { askSelf, asWritten, isNearby, nodesHere, writtenIn } from "./self.js";
import { isNo, isOne, unquoted, withoutKey } from "./small.js";
import { isFixed, madeAnew, originOf, type Stranger, type Website, WITH_EVERY_PAGE } from "./view.js";
import { whereOf } from "./where.js";

export interface NextMazeOptions extends Partial<MazeOptions> {
    /**
     * How many proxies of your own stand in front of the website, on a host that is not Vercel:
     * true or 1 for one. The plugin then takes a visitor's address from what they say (the
     * CANTIC_TRUST_PROXY setting does the same). Left out, the maze service finds it out by
     * asking the website; this is only for where it cannot.
     */
    trustProxy?: boolean | number;
    /**
     * Set to false to never send a program's request on through the plugin (the CANTIC_WATCH=off
     * setting does the same). How the website answers a signed-in program is then not counted.
     */
    watch?: boolean;
    /**
     * Where the website's server listens, such as http://127.0.0.1:3000, or on a platform the plugin does
     * not know the website's own address. Also read from CANTIC_SITE_URL. The plugin asks the website itself a few things,
     * and never at an address that only the visitor's request names.
     */
    siteUrl?: string;
}

/** The part of Next.js's second argument that is used here. */
export interface NextEvent {
    waitUntil?(task: Promise<unknown>): void;
}

function env(name: string): string | undefined {
    return (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[name];
}

/**
 * The address this website is asked its own questions at, or null where nobody vouches for one. A
 * request says which website it is for, and off a platform that checks that, it can say any name
 * it likes: the plugin's own questions, and a request sent on through it with its cookies, must
 * never follow such a name.
 */
function ownSite(asked: URL, said: string | undefined): URL | null {
    const port = env("PORT") ?? "";
    // A Next.js server run by hand says where it listens.
    const here = env("VERCEL") !== undefined ? "" : env("__NEXT_PRIVATE_ORIGIN") || (/^\d+$/.test(port) ? `http://127.0.0.1:${port}` : "");
    const told = addressIn(said);
    // Otherwise the owner's word comes first, and it does too where it names this machine or one beside it. By its public address the
    // website would be asked from outside, past all that stands in front of it: every visitor would look like this server then.
    if (told !== null && (here === "" || isNearby(told.hostname))) {
        return told;
    }
    // Vercel only hands a request to a project under a name that is the project's own. Other platforms say what the website is called there.
    return addressIn((env("VERCEL") !== undefined ? asked.origin : "") || here || ((env("NETLIFY") ?? env("SITE_ID")) !== undefined ? env("URL") : "") || env("CF_PAGES_URL"));
}

function addressIn(text: string | undefined): URL | null {
    try {
        const site = new URL(unquoted(text));
        return /^https?:$/.test(site.protocol) ? site : null;
    } catch {
        return null;
    }
}

/** After this long it is tried again whether the plugin's own questions get to it under the name its visitors use. */
const KNOCK_AGAIN_MS = 10 * 60_000;

/**
 * Whose request this is, and whether the platform or the owner vouches for that. A header only
 * counts where the platform writes it itself: anywhere else it is whatever the sender wrote, or
 * what the maze service has to try out first (rule 11 in core.ts).
 */
function visitorOf(request: Request, options: NextMazeOptions): Visitor {
    const said = (name: string) => request.headers.get(name)?.trim() ?? "";
    // Vercel writes the address it was reached from into X-Real-IP, over anything the sender put there.
    if (env("VERCEL") !== undefined) {
        return visitorBehind(said("x-real-ip"), request.headers);
    }
    const proxies = proxiesInFront(options.trustProxy ?? env("CANTIC_TRUST_PROXY"));
    if (proxies > 0) {
        return visitorBehind(reachedFrom(request.headers.get("x-forwarded-for"), proxies), request.headers);
    }
    // Nothing vouches for an address here. One is noted for the owner's page; nobody is held by it.
    return { clientIp: said("cf-connecting-ip") || said("x-real-ip") || firstForwarded(request.headers.get("x-forwarded-for")), vouched: false };
}

/** What the hosting itself adds to a request, over anything the sender put there, and what of that is somebody's to try. */
const PLATFORMS: [env: string, name: RegExp][] = [
    ["VERCEL", /^(?:forwarded|x-vercel-(?!protection|set-bypass|skip|cron)[a-z0-9-]+)$/],
    ["NETLIFY", /^x-nf-[a-z0-9-]+$/],
    ["AWS_EXECUTION_ENV", /^(?:cloudfront|x-amz)-[a-z0-9-]+$/],
];

/**
 * Has Next.js answer a request itself, as a stranger's: without cookies, a sign-in, the words that say
 * what to do with something that was sent, or anything else but what every request has. It is what
 * NextResponse.next() says to Next.js when it is given other headers for the request. Null where there
 * is something to take out and Next.js is too old to do that (before version 13), and for what the
 * pages of Next.js fetch from one another: those have their own way of asking for it.
 */
function asStranger(request: Request, as: Stranger, more: Record<string, string> = {}): Response | null {
    if (request.headers.has("rsc") || !mayGoOnWith(request)) {
        return null;
    }
    const kept = strangersHeaders(request.headers, as, true);
    const platforms = PLATFORMS.filter(([name]) => env(name) !== undefined).map(([, called]) => called);
    request.headers.forEach((value, name) => {
        if (platforms.some((called) => called.test(name))) {
            kept[name] = value;
        }
    });
    return goingOnWith({ ...kept, ...more });
}

/** Whether Next.js can be told to go on with other headers than a request came with: since version 13. */
const mayGoOnWith = (request: Request): boolean => typeof (request as { cookies?: { getAll?: unknown } }).cookies?.getAll === "function";

function goingOnWith(kept: Record<string, string>): Response {
    const headers = new Headers({ "x-middleware-next": "1", "x-middleware-override-headers": Object.keys(kept).join(",") });
    Object.entries(kept).forEach(([name, value]) => headers.set(`x-middleware-request-${name}`, value));
    return new Response(null, { headers });
}

/** Has a question of the plugin's own go on to the website without the word that it is one: the website's code may show its visitor all it was sent. */
function itsOwn(request: Request): Decided {
    return mayGoOnWith(request) ? { answer: goingOnWith(Object.fromEntries([...request.headers].filter(([name]) => name !== INNER_HEADER))), goesOn: "without our word" } : GOES_ON;
}

/** The part of what Next.js adds to a request that is used here. */
interface OfNext {
    headers: Headers;
    cookies: { getAll(): { name: string }[]; delete(name: string): unknown; set(name: string, value: string): unknown };
}

/**
 * The same where the website has a proxy of its own: that one has its say as well, on a request that
 * has nothing in it any more but what a stranger's has. What it says is what a stranger is told. Where
 * it lets the request go on, what was taken out of it stays out.
 */
async function asStrangerTo<R extends Request>(theirs: (request: R) => NextAnswer | Promise<NextAnswer>, request: R, itself: Response): Promise<Response> {
    const asked = request as unknown as OfNext;
    const names = (itself.headers.get("x-middleware-override-headers") ?? "").split(",");
    const had = asked.cookies.getAll().map((cookie) => cookie.name);
    had.forEach((name) => asked.cookies.delete(name));
    [...asked.headers.keys()].filter((name) => !names.includes(name)).forEach((name) => asked.headers.delete(name));
    names.forEach((name) => asked.headers.set(name, itself.headers.get(`x-middleware-request-${name}`) ?? ""));
    for (const pair of (asked.headers.get("cookie") ?? "").split("; ").filter((one) => one !== "")) {
        asked.cookies.set(pair.split("=")[0], pair.slice(pair.indexOf("=") + 1));
    }
    const said = (await theirs(request)) ?? null;
    if (said === null) {
        return itself;
    }
    leaveOut(said, itself);
    // What it gives to whoever comes for the first time, this visitor may have.
    const given = said.headers.getSetCookie();
    if (given.some((line) => had.includes(line.split("=")[0]))) {
        said.headers.delete("set-cookie");
        given.filter((line) => !had.includes(line.split("=")[0])).forEach((line) => said.headers.append("set-cookie", line));
    }
    return said;
}

/** Where the website's own proxy lets a request go on, what was taken out of it stays out. */
function leaveOut(said: Response, itself: Response) {
    const goesOn = said.headers.has("x-middleware-next") || said.headers.has("x-middleware-rewrite");
    if (goesOn && !said.headers.has("x-middleware-override-headers")) {
        itself.headers.forEach((value, name) => (name.startsWith("x-middleware-") && name !== "x-middleware-next" ? said.headers.set(name, value) : undefined));
    }
}

/** The website's own proxy is asked about a question of the plugin's own as about any other request, without the word that it is one. */
async function withoutOurWordTo<R extends Request>(theirs: (request: R) => NextAnswer | Promise<NextAnswer>, request: R, itself: Response): Promise<Response> {
    if (canChange(request.headers)) {
        request.headers.delete(INNER_HEADER);
    }
    const said = (await theirs(request)) ?? null;
    if (said !== null) {
        leaveOut(said, itself);
    }
    return said ?? itself;
}

/** The order in which Next.js says things of a page it makes. The first stands for what the website says with everything. */
const OF_A_PAGE = ["", "vary", "x-nextjs-cache", "x-nextjs-prerender", "x-nextjs-stale-time", "location", "x-powered-by", "cache-control", "etag", "content-type", "content-length"];
/** The same of a page that lies ready, and of one that says there is nothing. */
const OF_A_READY_ONE = ["", "cache-control", ...OF_A_PAGE.slice(1).filter((name) => name !== "cache-control")];
/** Of a file. */
const OF_A_FILE = ["", "accept-ranges", "cache-control", "last-modified", "etag", "content-type", "content-range", "content-length"];

/** The order that fits an answer, and whether its names are written with capitals: a page's and a file's are, and what the website's own code says of an answer under its API is not. */
function usualOrder(answer: Response): { order: readonly string[]; capitals: boolean } {
    const { headers, status } = answer;
    if (headers.has("accept-ranges")) {
        return { order: OF_A_FILE, capitals: true };
    }
    if (headers.has("x-powered-by") || isPage(headers.get("content-type") ?? "")) {
        return { order: status === 404 || isFixed(answer) ? OF_A_READY_ONE : OF_A_PAGE, capitals: true };
    }
    const first = [...headers.keys()].filter((name) => name === "set-cookie" || (name !== "vary" && WITH_EVERY_PAGE.test(name)));
    return { order: [...first, "vary", ""], capitals: false };
}

/**
 * Next.js writes down what a proxy answers in small letters and by the alphabet, and does not say how long it
 * is. What it answers itself it writes in other letters and in another order: whoever laid the two side by side
 * would see which of them a proxy gave. It takes the headers of a proxy's answer from its entries, one after
 * the other, and keeps their letters and their order. So those are given here as the website writes them. to is
 * where the answer sends somebody on to, where Next.js is not to see that: it would put words of its own in the
 * place of what the website says along with it.
 */
function inItsWords(answer: Response, to: string | null = null): Response {
    const headers = new Headers(answer.headers);
    if (to !== null) {
        headers.set("location", to);
    }
    const origin = originOf(answer);
    const { headers: said } = writtenIn(origin?.shown ?? answer);
    const { order, capitals } = usualOrder(new Response(null, { status: answer.status, headers }));
    // What the website's own code says under its API older versions do not press, because it has its type in a list of one.
    const isUnpressed = origin !== undefined && !capitals && !/\baccept-encoding\b/i.test(headers.get("vary") ?? "");
    const lines = asWritten(headers, said, order, capitals).flatMap(([name, value]) => {
        // "location" is the word Next.js goes by.
        const called = name === "location" && to !== null ? "Location" : name;
        const lower = name.toLowerCase();
        return lower === "set-cookie" ? [value].flat().map((one) => [called, one]) : [[called, lower === "content-type" && isUnpressed ? [value].flat() : value]];
    });
    Object.defineProperty(answer.headers, "entries", { value: () => lines.values(), configurable: true });
    return answer;
}

/** An answer that is made at one go, with its length where Next.js says it: of a file. */
async function withItsLength(answer: Response): Promise<Response> {
    if (originOf(answer) !== undefined || !answer.headers.has("accept-ranges") || answer.headers.has("content-length") || answer.body === null) {
        return answer;
    }
    const body = await answer.arrayBuffer();
    const headers = new Headers(answer.headers);
    headers.set("content-length", String(body.byteLength));
    return new Response(body, { status: answer.status, headers });
}

/**
 * Next.js takes "go to this address" from a proxy only as a whole address, with the website's
 * name in it, and hands it on without the name where that is the one it knows itself by. An address
 * of this same website is written from the first slash; here that is made whole, at the address this
 * request came in on. Started for its own machine alone, by a number, Next.js does not know itself
 * again by that address, and would send people to "localhost": there it is the name they asked for.
 */
function withWholeLocation(response: Response, request: Request, cameInOn: URL): Response {
    const to = response.headers.get("location");
    if (to === null || !/^\/(?!\/)/.test(to)) {
        return response;
    }
    const byNumber = /^https?:\/\/(?:127\.|\[::1\])/.test(env("__NEXT_PRIVATE_ORIGIN") ?? "");
    const host = (byNumber ? askedName(new Headers({ host: request.headers.get("host") ?? "" })) : "") || cameInOn.host;
    const scheme = (request.headers.get("x-forwarded-proto") ?? "").startsWith("https") ? "https:" : cameInOn.protocol;
    const headers = new Headers(response.headers);
    headers.set("location", new URL(to, `${scheme}//${host}`).toString());
    return new Response(response.body, { status: response.status, headers });
}

/**
 * Returns a function for a Next.js proxy (or middleware). It resolves to a Response when the
 * request belongs to the maze, and to undefined when Next.js should carry on as usual.
 */
/**
 * Makes the plugin from the options and the website's settings, once. Gives null until a site
 * key is set: the site then works exactly as before.
 */
function mazeFrom(options: NextMazeOptions): { keys: () => Keys; make: () => Maze | null } {
    let plugin: Maze | null = null;
    /** What guards the website until it has its key. */
    let meanwhile: { guard: Maze; isByItself: boolean } | null = null;
    let known: Keys | undefined;
    const keys = () =>
        (known ??= createKeys({
            siteKey: () => options.siteKey ?? env("CANTIC_SITE_KEY"),
            site: options.site,
            endpoint: endpointFrom(options.endpoint ?? env("CANTIC_ENDPOINT")),
            fetch: options.fetch ?? ((input, init) => fetch(input, init)),
            shelf: shelfHere(),
            log: options.log ?? isOne(env("CANTIC_LOG")),
            warn: options.warn,
            isAtHome: env("NODE_ENV") === "development",
            isInCopies: runsInCopies(env),
            isInCluster: isInCluster(),
        }));
    const made = (siteKey: string, isAlone: boolean) =>
        createMaze({
            kind: "next",
            ...options,
            siteKey,
            isAlone,
            isByItself: keys().isByItself,
            memory: isAlone ? undefined : memoryOn(shelfHere(), siteKey),
            endpoint: options.endpoint ?? env("CANTIC_ENDPOINT"),
            never: options.never ?? listed(env("CANTIC_NEVER")),
            sessionCookies: options.sessionCookies ?? listed(env("CANTIC_SESSION_COOKIES")),
            scanners: options.scanners ?? listed(env("CANTIC_SCANNERS")),
            tripwires: options.tripwires ?? listed(env("CANTIC_TRIPWIRES")),
            hunt: options.hunt ?? huntSetting(env("CANTIC_HUNT"), options.warn),
            log: options.log ?? isOne(env("CANTIC_LOG")),
        });
    const make = () => {
        const siteKey = keys().now();
        if (siteKey !== "") {
            meanwhile = null;
            return (plugin ??= made(siteKey, false));
        }
        const { meanwhile: own, isByItself } = keys();
        if (own === "") {
            return null;
        }
        if (meanwhile?.isByItself !== isByItself) {
            meanwhile = { guard: made(own, true), isByItself };
        }
        return meanwhile.guard;
    };
    return { keys, make };
}

export function mazeProxy(options: NextMazeOptions = {}): (request: Request, event?: NextEvent) => Promise<Response | undefined> {
    const decide = deciding(options);
    return async (request, event) => (await decide(request, event, false)).answer;
}

/**
 * What becomes of a request: the answer to it, or nothing where it goes on to the website as it is. With goesOn
 * the answer only tells Next.js with what in it the request goes on: as a stranger's, or without
 * the word that it is a question of the plugin's own. A proxy of the website's is asked as well then.
 */
interface Decided {
    answer?: Response;
    goesOn?: "as a stranger's" | "without our word";
}
const GOES_ON: Decided = {};

/** Whether what a request says can be changed where it stands. */
function canChange(headers: Headers): boolean {
    try {
        headers.set("x-decoy-tried", "1");
        headers.delete("x-decoy-tried");
        return !headers.has("x-decoy-tried");
    } catch {
        return false;
    }
}

/** isTheirs is whether a proxy of the website's own runs for a request as well. */
function deciding(options: NextMazeOptions): (request: Request, event: NextEvent | undefined, isTheirs: boolean) => Promise<Decided> {
    const { keys, make } = mazeFrom(options);
    const sayWithoutKey = withoutKey(options.warn);
    const say = options.warn ?? ((message: string) => console.warn(message));
    let warned = false;
    // A platform that is not Next.js's own server writes every answer down in its own way.
    const isHosted = PLATFORMS.some(([name]) => env(name) !== undefined);
    let toldIs: Promise<boolean | null> | null = null;
    /** Whether the plugin's own questions get to it under the name its visitors use, where it does not run in Node, and when that is tried again. */
    let named = { gets: false, until: 0 };
    let saidDeaf = false;
    let underway: (() => Underway | undefined) | null | undefined;
    return async (request, event, isTheirs) => {
        try {
            if (keys().now() === "") {
                await keys().look();
            }
            const isWithoutKey = keys().now() === "";
            if (isWithoutKey) {
                const answer = await keys().answer(new URL(request.url).pathname, ticketIn((name) => request.headers.get(name)));
                if (answer !== null) {
                    return { answer };
                }
                const rung = keys().ring();
                if (rung !== undefined && typeof event?.waitUntil === "function") {
                    event.waitUntil(rung);
                }
            }
            const plugin = make();
            if (plugin === null) {
                if (!keys().isToCome) {
                    sayWithoutKey();
                }
                return GOES_ON;
            }
            if (underway === undefined) {
                // On a server of the website's own the plugin hears how each request was answered (answers.ts).
                underway = isHosted || options.fetch !== undefined ? null : listen((unseen, status, to) => (isDoor(unseen, status, to) ? make()?.passedBy(unseen.url?.split("?")[0] ?? "", whoseIs(unseen)) : undefined));
            }
            const heard = underway?.();
            if (heard !== undefined) {
                heard.seen = true;
            }
            if (await plugin.isInner(request.headers)) {
                if (request.headers.has(KNOCK_HEADER)) {
                    return { answer: new Response(null, { status: 204, headers: { [KNOCK_HEADER]: request.headers.get("host") ?? "", "cache-control": "no-store" } }) };
                }
                // The plugin's own request: for the website's word, or for what becomes of the plugin's.
                return request.headers.has(TRIED_HEADER) ? { answer: tried() } : itsOwn(request);
            }
            const inner = await plugin.innerToken();
            const url = new URL(request.url);
            // Another process of the website's would take a question for a visitor's, as long as each has a key of its own.
            const asksItself = !isWithoutKey || !keys().isOneOfMany;
            const site = asksItself ? ownSite(url, options.siteUrl ?? env("CANTIC_SITE_URL")) : null;
            if (site === null && asksItself && !warned) {
                warned = true;
                say("Cantic Maze does not know this website's own address here, so it can do only half of its work. Set CANTIC_SITE_URL to where your server listens, such as http://127.0.0.1:3000.");
            }
            // Where Next.js runs the proxy in Node, the website can be asked under the very name its visitor
            // used, and it is seen how it writes its answers. On a server of the website's own it can elsewhere too: that is
            // tried out once, behind everybody's back. It is this very machine that is asked, whatever a visitor calls it.
            const waitUntil = typeof event?.waitUntil === "function" ? (task: Promise<unknown>) => event.waitUntil?.(task) : undefined;
            const name = request.headers.get("host") ?? url.host;
            const nodes = options.fetch === undefined && site !== null && (site.host !== name || !isHosted) ? nodesHere() : null;
            const isReached = options.fetch !== undefined || nodes !== null || site?.host === name;
            if (!isReached && !isHosted && site !== null && !named.gets && Date.now() >= named.until) {
                named = { gets: false, until: Date.now() + KNOCK_AGAIN_MS };
                const tried = isAskedBy(name, site, inner, request.headers).then((gets) => {
                    named.gets = gets;
                    if (!gets && !saidDeaf) {
                        saidDeaf = true;
                        say(`Cantic Maze asked your website something at ${site.origin}, and that did not come back to it. So it does not see how your website answers, and recognises less. Set CANTIC_SITE_URL to where your server listens, such as http://127.0.0.1:3000, and let every address reach this file.`);
                    }
                });
                waitUntil?.(tried);
            }
            const doFetch = options.fetch ?? (nodes !== null ? askSelf(nodes, name) : isReached || !named.gets ? fetch : underName(name));
            const isByName = isReached || named.gets;
            if (site !== null && request.method === "GET" && url.pathname === "/robots.txt" && (await plugin.hasRobotsEntrances())) {
                // A proxy cannot change the pages Next.js renders, so every entrance goes here.
                const original = await readOwnRobots(site, inner, request.headers, doFetch, isByName);
                if (original === null) {
                    return GOES_ON;
                }
                return { answer: new Response(await plugin.robots(original, { everything: true }), { headers: { "content-type": "text/plain; charset=utf-8" } }) };
            }
            const own = site === null ? undefined : (pathname: string, search?: string) => ownStatus(site, pathname, inner, request.headers, doFetch, search);
            // And so is what an outsider is shown there.
            let itself: Response | null = null;
            const website: Website = {
                outside: site === null ? undefined : (pathname, method, search, as) => outsideAnswer(site, pathname, method, search, as, inner, request.headers, doFetch),
                send: site === null ? undefined : (pathname, type, body, as, action) => sentAnswer(site, pathname, type, body, as, action, inner, request.headers, doFetch),
                // A proxy of the website's own is handed the request too: one that something was sent with is not.
                asStranger: (as, more) => (itself = !isTheirs || (["GET", "HEAD", "OPTIONS"].includes(request.method) && canChange(request.headers)) ? asStranger(request, as, more) : null),
            };
            // Where the plugin does not hear how Next.js answers, what may be news is sent on through it, to this website's own
            // address and under the name it was asked by: under another one it may be another website. Where it does hear, only what is
            // to be read before it goes out is (rule 17): of an answer Node says how it was, and not what is in it.
            const watching = options.watch ?? !isNo(env("CANTIC_WATCH"));
            // A live connection cannot be sent on through here: what came back would be an ordinary answer, and its visitor would wait for ever.
            const isLive = request.headers.has("upgrade");
            const through = watching && site !== null && isByName && !isLive ? () => sendThrough(request, site, inner, doFetch) : undefined;
            const context: MazeContext = { ...visitorOf(request, options), waitUntil, own, through, isGivenWhole: true, answers: heard !== undefined, hasProxy: isTheirs, ...website };
            const answer = await plugin.handle(request, context);
            if (answer === null && heard !== undefined) {
                heard.then = (status, cookies, isChallenge, type, to) => void plugin.answered(request, context, status, cookies, isChallenge, type, to);
            }
            if (answer === null || answer === itself) {
                return answer === null ? GOES_ON : { answer, goesOn: "as a stranger's" };
            }
            const to = answer.headers.get("location");
            if (isHosted || (to === null && site === null)) {
                return { answer: withWholeLocation(answer, request, url) };
            }
            if (to === null) {
                return { answer: inItsWords(await withItsLength(answer)) };
            }
            // Where somebody is sent on to is the one thing that must not get lost on the way.
            toldIs ??= site === null ? Promise.resolve(false) : isWrittenAsTold(site, inner, request.headers, doFetch);
            const isTold = await toldIs;
            if (isTold === null) {
                toldIs = null;
            }
            return { answer: isTold === true ? sentOn(answer, to) : withWholeLocation(answer, request, url) };
        } catch {
            // Whatever goes wrong here, the site itself must keep working.
            return GOES_ON;
        }
    };
}

/**
 * Whether a request that the plugin was not asked about came in by a door: not for what every page is made of, nor for
 * something that is not there, and not the plugin's own. Nor where Next.js itself only adds the slash at the end of an address, or takes
 * it off, before it asks anybody: whoever follows that comes by the plugin.
 */
function isDoor(request: { url?: string; headers: Record<string, unknown> }, status: number, to: string): boolean {
    const plain = (address: string) => address.replace(/^https?:\/\/[^/]+/, "").split(/[?#]/)[0].replace(/\/$/, "");
    const isOnlyASlash = to !== "" && plain(to) === plain(request.url ?? "");
    return status !== 404 && !isOnlyASlash && request.headers[INNER_HEADER] === undefined && !/^\/_next\//.test(request.url ?? "");
}

/** What stands for whoever sent a request that the plugin was not asked about. It is only compared, and never leaves this program. */
const whoseIs = ({ headers, socket }: IncomingMessage): string => [headers["x-forwarded-for"], headers["x-real-ip"], socket.remoteAddress].join(" ");

/** The answer to the plugin's own question what becomes of its answers: what is asked about is in nothing but the telling. */
function tried(): Response {
    const answer = new Response(null, { status: 204 });
    const lines = [[TRIED_HEADER, "1"], ["cache-control", "no-store"]];
    Object.defineProperty(answer.headers, "entries", { value: () => lines.values(), configurable: true });
    return answer;
}

/** An answer that sends somebody on, with all that the website says along with it: Next.js is told where to only when it writes that down. */
function sentOn(answer: Response, to: string): Response {
    const headers = new Headers(answer.headers);
    headers.delete("location");
    return inItsWords(madeAnew(answer, answer.body, { status: answer.status, headers }), to);
}

/** What a Next.js proxy or middleware may answer with. */
export type NextAnswer = Response | null | undefined | void;

/**
 * Puts the plugin in front of a proxy or middleware the website already has: one that signs
 * people in, say, or picks a language.
 *
 *   // proxy.ts (or middleware.ts)
 *   import { mazeFirst } from "@cantic/maze/next";
 *
 *   function mine(request: NextRequest) { ... what the file did before ... }
 *
 *   export const proxy = mazeFirst(mine, (pathname) => pathname.startsWith("/dashboard"));
 *   export const config = { matcher: ["/", "/((?!_next/static|_next/image).*)"] };
 *
 * Two things matter. The matcher has to let every address through to this file: the plugin
 * must see /robots.txt, its own check, and the addresses the website does not have. And the
 * plugin has to come first: a function that sends signed-out visitors to a sign-in page would
 * otherwise send an intruder there too, before the maze ever sees it.
 *
 * The website's own function then runs only where the second argument says, which is where its
 * own matcher used to let it run. Left out, it runs everywhere.
 */
export function mazeFirst<R extends Request, Rest extends unknown[]>(
    // What it answers with is Next.js's to understand: every login library says that in a type of its own.
    theirs: (request: R, ...rest: Rest) => unknown,
    only?: (pathname: string, request: R) => boolean,
    options: NextMazeOptions = {},
): (request: R, ...rest: Rest) => Promise<NextAnswer> {
    const decide = deciding(options);
    return async (request, ...rest) => {
        const isTheirs = only === undefined || only(new URL(request.url).pathname, request);
        const { answer, goesOn } = await decide(request, rest[0] as NextEvent | undefined, isTheirs);
        if (isTheirs && answer !== undefined && goesOn !== undefined) {
            const ask = (asked: R) => theirs(asked, ...rest) as NextAnswer | Promise<NextAnswer>;
            return goesOn === "as a stranger's" ? asStrangerTo(ask, request, answer) : withoutOurWordTo(ask, request, answer);
        }
        return answer ?? (isTheirs ? ((await theirs(request, ...rest)) as NextAnswer) : undefined);
    };
}

/**
 * The same in a file of the plugin's own, with the website's file left as it was, beside it:
 *
 *   // middleware.ts
 *   import { inFrontOf } from "@cantic/maze/next";
 *   import * as site from "./middleware.site";
 *
 *   export const middleware = inFrontOf(site);
 *   export const config = { matcher: ["/", "/((?!_next/static|_next/image).*)"] };
 *
 * The website's file goes on being asked for the addresses that its own config.matcher names, and for no
 * other (where.ts). This is how the installer does it. Where that file has no proxy in it any more, the website
 * does not start: a door that somebody guarded is not to stand open without a word.
 *
 * On Next.js 13 and 14 the config may leave live connections out. Then it names the addresses of the website's
 * file once more, and is given as asked: where that file runs for others by now, this says so.
 */
export function inFrontOf(site: object, options: NextMazeOptions = {}, asked?: { matcher: unknown }): (request: Request, ...rest: unknown[]) => Promise<NextAnswer> {
    const { proxy: asProxy, middleware: asMiddleware, default: otherwise, config } = site as Record<"proxy" | "middleware" | "default" | "config", unknown>;
    const theirs = asProxy ?? asMiddleware ?? otherwise;
    if (typeof theirs !== "function") {
        throw new Error("Cantic Maze stands in front of a file that has no proxy or middleware in it. Put it back there, or take the plugin's file away.");
    }
    const only = whereOf(config);
    const written = (matcher: unknown) => [matcher ?? "/:path*"].flat().map((one) => JSON.stringify(one));
    const others = asked === undefined ? [] : written((config as { matcher?: unknown } | undefined)?.matcher).filter((one) => !written(asked.matcher).includes(one));
    if (others.length > 0) {
        (options.warn ?? ((message: string) => console.warn(message)))(
            `Cantic Maze: your own middleware runs for ${others.join(", ")} by now, and the file in front of it does not name that. Whoever asks for a live connection there goes by both of them. Bring it up to date: npx @cantic/maze@latest update`,
        );
    }
    return mazeFirst(theirs as (request: Request, ...rest: unknown[]) => unknown, only, options);
}

/**
 * How long a page that is made while the website is built waits for the maze's list before it
 * is made without the hidden markup. Nobody is waiting for a page then. A page somebody IS
 * waiting for never waits at all: it carries what is at hand, and the list is fetched behind it.
 */
const TUNNELS_BUILD_WAIT_MS = 3000;

/**
 * Returns a function that gives the hidden markup for the website's pages: links nobody sees
 * and a block of settings nothing runs, each naming a way into the maze. A proxy cannot change
 * the pages Next.js renders, so the website's root layout carries it:
 *
 *   // app/layout.tsx
 *   import { tunnels } from "@cantic/maze/next";
 *
 *   export default async function RootLayout({ children }: { children: React.ReactNode }) {
 *       return (
 *           <html lang="en">
 *               <body>
 *                   {children}
 *                   <div hidden dangerouslySetInnerHTML={{ __html: await tunnels() }} />
 *               </body>
 *           </html>
 *       );
 *   }
 *
 * It never holds a page up and never breaks one: a page somebody is waiting for carries the
 * markup only once the maze's list is at hand, and whenever anything goes wrong it carries
 * nothing. Pages made while the website is built wait a moment for the list, so that they
 * carry it from the start.
 */
export function mazeTunnels(options: NextMazeOptions = {}): () => Promise<string> {
    // Next.js keeps what a page asks for while a website is built, for a year, and a server that builds websites keeps that from one build to the next. The ways into the
    // maze change every week. So each day asks in a way of its own.
    const today = () => `day=${Math.floor(Date.now() / 86_400_000)}`;
    const { make } = mazeFrom({ ...options, fetch: options.fetch ?? ((input, init) => fetch(`${String(input)}${String(input).includes("?") ? "&" : "?"}${today()}`, init)) });
    return async () => {
        try {
            const plugin = make();
            if (plugin === null) {
                return "";
            }
            const building = env("NEXT_PHASE") === "phase-production-build";
            let timer: ReturnType<typeof setTimeout> | undefined;
            const tooLate = new Promise<string>((resolve) => {
                timer = setTimeout(() => resolve(""), building ? TUNNELS_BUILD_WAIT_MS : 0);
            });
            try {
                return await Promise.race([plugin.tunnelsHtml({ waits: building }), tooLate]);
            } finally {
                clearTimeout(timer);
            }
        } catch {
            return "";
        }
    };
}

/** Ready-made hidden markup for the root layout of a Next.js website. */
export const tunnels = mazeTunnels();

/** Ready-made proxy for Next.js 16 and later, for sites with no proxy of their own. */
export const proxy = mazeProxy();

/** The same under the name Next.js 15 and earlier look for. */
export const middleware = proxy;
