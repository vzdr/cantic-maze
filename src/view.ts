// What a held visitor is shown: the website, as any stranger sees it.
//
// Who is held is decided in core.ts. From then on everything it asks for comes here. It must get
// the very answer a stranger gets, and must not be able to tell that it is held. There are three
// ways to answer, and the first that can be had is taken:
//
//   1. The website answers the request itself, after all has been taken out of it that a stranger's
//      does not have. Nothing of the answer is the plugin's. For addresses as a stranger would ask
//      for them, on platforms where a request can be changed on its way.
//   2. The website is asked for the plain address, past the plugin and as a stranger, and its answer
//      is passed on. For addresses that had something in them, and for what was sent.
//   3. The plugin says no in the website's own words. For what would have changed something.
//
// Before the website answers itself, its answer was looked through (leaks.ts): what a website gives
// away to anyone, it does not give to a held visitor. That one is told what is said of an address
// that is not there.

import { harmlessPart, linksIn, newCookies, nextsAddress, type Place, placeOf, refusalLike, saidByLink, saidOf, type Words, type Wrong, writtenOut, wrongSignIn } from "./held.js";
import { carriesSignIn, isApi, isSignIn, shapeOf } from "./hunt.js";
import { givesAway, isPage, isPeoples, isStream, isText, LOOKED_THROUGH, lootIn } from "./leaks.js";
import { writtenIn, writtenLike } from "./self.js";
import { type Beginning, cookiesIn, IN_PART, joined, readBody, remember, saidOnce, sha256Hex } from "./small.js";

/** The scripts and the styles of a page. */
const MAKES_A_PAGE = /^\s*(?:(?:text|application)\/(?:x-)?(?:javascript|ecmascript)|text\/css)\b/i;

/** In whose place the website is asked: the visitor's network address, where somebody vouches for it, and the website's own name, where it is known. */
export interface Stranger {
    address: string;
    site: string;
}

/** The ways a platform lets the plugin ask the website. Each one is left out where it cannot be had. */
export interface Website {
    /**
     * Asks the website itself for an address, past the plugin, as an outsider would: signed out, and
     * with no more of a query than search. Gives its whole answer, or null when it could not be asked.
     */
    outside?: (pathname: string, method: "GET" | "HEAD" | "OPTIONS", search: string, as: Stranger) => Promise<Response | null>;
    /**
     * Has the website answer this very request itself, as it answers a stranger's: signed out, and
     * without anything else that was sent but its address, and what more says in the place of that.
     * What it gives is handed back to the platform as it is. Null where that cannot be had.
     */
    asStranger?: (as: Stranger, more?: Record<string, string>) => Response | null;
    /** Sends the website something that can change nothing, past the plugin and as a stranger: a sign-in that cannot be right, or the name of what there is not (action). Gives its answer. */
    send?: (pathname: string, type: string, body: string, as: Stranger, action?: string) => Promise<Response | null>;
    /** The beginning of what was sent with this request, on platforms where the request itself does not carry it. It stays there for whoever reads it next. */
    sent?: () => Promise<Beginning>;
    /** Whether the website is given a request as a whole, and nothing of it can be stopped any more after that. Then all of it is looked at before. */
    isGivenWhole?: boolean;
    /** Opens what was pressed on its way, as far as it is there and no further than so many bytes. */
    open?: (bytes: Uint8Array, how: string, most: number) => Promise<Uint8Array>;
}

/** One request of a held visitor's. */
export interface Asking {
    request: Request;
    url: URL;
    /** The address as it was sent, from its first slash and with its query. "One folder up" is already worked out in url, and still stands in here. */
    target: string;
    method: string;
    website: Website;
    /** The plugin's own name for whoever asks, and its network address. Empty for one that cannot be told from others. */
    visitor: string;
    address: string;
    /** Whether it was held before this request, for something it did itself: only then is it given a mark. */
    earlier: boolean;
}

export interface ViewOptions {
    siteKey: string;
    /** Which kind of website this is ("next", "node", "cloudflare"). */
    kind: string;
    now: () => number;
    warn: (message: string) => void;
    /** An address under the website's API where it is known to turn strangers away, if there is one. */
    refusedAt: () => string | undefined;
    /** Whether something in front of the website goes by X-Accel-Expires, and takes it out: undefined where that is not known. */
    accel: () => boolean | undefined;
    /** The website's own name, as the service knows it. Empty where it does not say. */
    site: () => string;
    /** Answers that nobody else could get by asking for the same: only such a one may carry a mark. */
    alone: WeakSet<Response>;
}

export interface View {
    /** What a held visitor is answered. */
    answer(asking: Asking): Promise<Response>;
    /** What somebody is told in the place of what the website gave them and is not for them (given.ts). shown is that answer, without what it says. */
    instead(asking: Asking, shown: Response, isPeoples: boolean): Promise<Response>;
    /** Tells how the website itself answered something that was sent to it, by whom does not matter. */
    note(method: string, pathname: string, status: number, headers: Headers): void;
    /** Sees to it that an answer made for one visitor is kept by nothing between the website and that visitor. */
    keepOut(headers: Headers, asked: Headers): void;
}

/** How long an address that was looked through is known to give nothing away. */
const LOOKED_FOR_MS = 30_000;
/** How long the status that the website answers a write with is remembered. */
const USUAL_FOR_MS = 24 * 60 * 60_000;
/** How long it is known what may be done at an address. */
const ALLOWED_FOR_MS = 10 * 60_000;
/** How often the website's first page is read for what it links to. */
const FIRST_PAGE_MS = 60 * 60_000;
const MOST_LINKED = 5000;
/** How many wrong sign-ins reach the website within an hour: of one held visitor's at one address, of that visitor's in all, and of all of them. After that the same answer is given again. */
const WRONG_SIGN_INS_HERE = 3;
const WRONG_SIGN_INS = 10;
const WRONG_SIGN_INS_OF_ALL = 30;
const AN_HOUR_MS = 60 * 60_000;
/** How long an answer may take to be read through. One that is not over by then is not shown. */
const READ_FOR_MS = 10_000;
/** So much of what was read last is read again with the next stretch: what is looked for may lie across. */
const ALONG = 1024;
/** What is in every page that Next.js makes: with its newer router, and with its older one. */
const NEXTS_NEWER = /self\.__next_f/;
const NEXTS_OLDER = /<script id="__NEXT_DATA__"/;
/** What a page of the older one says of itself where it was made before anybody asked for it. */
const MADE_BEFORE = /"(?:gsp|autoExport|nextExport)":(?:true|1)\b/;
/** What the newer router says with everything that it answers, its pages and what the website's own code answers under an API. That code is asked for these methods alone. */
const OF_THE_NEWER = /\bnext-router-state-tree\b/i;
const NEXTS_METHODS = new Set(["GET", "HEAD", "OPTIONS", "POST", "PUT", "DELETE", "PATCH"]);
/** What Next.js takes for a form. */
const A_FORM = /^(?:multipart\/form-data|application\/x-www-form-urlencoded$)/;
/** What an answer says that nobody between the website and the visitor may keep, in the words of what the website is built with, and what else it could say to them. */
const KEPT_BY_NOBODY: Record<string, string> = { next: "private, no-cache, no-store, max-age=0, must-revalidate" };
const NOT_KEPT = "no-store";
export const KEEPING = ["cdn-cache-control", "vercel-cdn-cache-control", "cloudflare-cdn-cache-control", "cf-edge-cache", "surrogate-control", "surrogate-key", "cache-tag", "edge-cache-tag", "x-accel-expires", "expires", "age"];
/** What tells a server in front to hand out a file in the place of an answer, and what of that is no more than shown. */
const HANDS_OUT = ["x-accel-redirect", "x-sendfile"];
const SHOWN_ONLY = /^(?:(?:image|video|audio|font)\/|text\/css|(?:text|application)\/javascript)/i;
/** What an answer says of itself alone. Everything else a website says with every answer: who made it, and what a browser may do with it. */
export const OF_THIS_ONE = /^(?:content-(?!security-policy).*|set-cookie|(?:.+-)?cache-control|cache-tag|edge-cache-tag|cf-edge-cache|surrogate-.*|etag|last-modified|expires|age|location|allow|accept-ranges|link|retry-after|www-authenticate|x-accel-.*|x-sendfile|x-next.*|x-matched-path|transfer-encoding|connection|keep-alive)$/;
/** What of it is certain to be said with every answer of Next.js's too. */
export const WITH_EVERY_PAGE = /^(?:vary|content-security-policy.*|strict-transport-security|x-frame-options|x-content-type-options|x-xss-protection|x-dns-prefetch-control|x-permitted-cross-domain-policies|x-download-options|referrer-policy|permissions-policy|origin-agent-cluster|cross-origin-.*)$/;
/** What only says how an answer travelled: it travels anew from here. */
export const TRAVELLED = ["content-encoding", "content-length", "transfer-encoding", "connection", "keep-alive"];

const isJson = (type: string) => /^application\/(?:json|[a-z0-9.+-]*\+json)\b/i.test(type.trim());
const isRead = (method: string) => method === "GET" || method === "HEAD" || method === "OPTIONS";
/** What is done at an address, whichever record it is done to. */
/** Addresses that something is only ever sent to, by their names: signing up, and what one does with an account. */
const OF_AN_ACCOUNT = /(?:^|\/)(?:(?:update|change|delete|edit)-?(?:user|account|profile|email|password)|sign-?out|log-?out)(?:\/|$)/i;
const ONLY_TAKES = new RegExp(`(?:^|\\/)(?:sign-?up|register|registration|join|create-?(?:user|account)|(?:forgot|forget|reset|request)-?password(?:-reset)?)(?:\\/|$)|${OF_AN_ACCOUNT.source}`, "i");
const alikeName = (method: string, pathname: string) => `${method} ${shapeOf(pathname).shape}`;
const typeOf = (answer: Response | null) => answer?.headers.get("content-type") ?? "";
/** What an address of an API is called where something may be done each time that it is asked: its answer is passed on as it was, and nothing runs again to have it said anew. */
const DOES_SOMETHING = /(?:^|[/_.-])(?:cron|jobs?|tasks?|run|execute|trigger|send|sync|import|process|notify|mail|newsletters?|invoices?|payouts?|charge|refund|queue|workers?|deploy|build|rebuild|purge|flush|revalidate|clean-?up|back-?up|seed|migrations?|migrate|reset|generate|reindex|start|stop|restart|webhooks?)(?:$|[/_.-])/i;
/** Whether a page is the same whatever is asked with it: Next.js says so, one way or another, of one that was made before anybody asked for it, and has no part left open. */
export const isFixed = (shown: Response) => (/\b1\b/.test(shown.headers.get("x-nextjs-prerender") ?? "") || shown.headers.has("x-nextjs-cache")) && !shown.headers.has("x-nextjs-postponed");
/** Whether an address was sent just as it is now asked for: nothing was taken out of it, and nothing had to be worked out. */
const isAsItCame = (asking: Asking, plain: string, search: string) => asking.target.replace(/\?$/, "") === plain + search;
/** The address as it was sent, without its query. Some requests name the whole address, as they would to a proxy. */
const pathSent = (target: string) => target.replace(/^[a-z][a-z0-9+.-]*:\/\/[^\/?#]*/i, "").replace(/[?#].*$/s, "") || "/";
/** The last part of an address, with what stands before it, and the slash after it where there is one. */
function lastPart(pathname: string): [before: string, last: string, after: string] {
    const bare = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
    const at = bare.lastIndexOf("/") + 1;
    return [bare.slice(0, at), bare.slice(at), pathname.slice(bare.length)];
}
/** A website that links to everything: what would be left out even then can never be its own. */
const ANYTHING = { has: () => true };
const isEmpty = (method: string, status: number) => method === "HEAD" || [204, 205, 304].includes(status);

/** Which answer of the website's own an answer was made from, and how long it is, where that is known: a platform that can writes it the way the website does. */
export interface Origin {
    shown: Response;
    size?: number;
}
const origins = new WeakMap<Response, Origin>();
export const originOf = (answer: Response): Origin | undefined => origins.get(answer);
/** Notes that an answer is the website's own, as it was given to the plugin. */
export function isTheWebsites(answer: Response, shown: Response): Response {
    origins.set(answer, { shown });
    return answer;
}
/** The same answer with something about it changed: it still comes from where the other one did, and is written down as that one is. */
export function madeAnew(answer: Response, body: BodyInit | null, init: ResponseInit): Response {
    const anew = writtenLike(new Response(body, init), writtenIn(answer));
    const origin = origins.get(answer);
    if (origin !== undefined) {
        origins.set(anew, origin);
    }
    return anew;
}

/** Whether an answer is no answer of the website's, but of a network in front of it that asks who is there. */
export const isBetween = (answer: Response): boolean => answer.headers.has("cf-mitigated") || answer.headers.has("x-vercel-mitigated");

/** What a held visitor is told when the website cannot be asked: nothing it can use. */
export function busy(): Response {
    return new Response('{"error":"service_unavailable"}', {
        status: 503,
        headers: { "content-type": "application/json; charset=utf-8", "retry-after": "30", "cache-control": NOT_KEPT },
    });
}

/** Lets go of what nobody reads any more, such as an answer that is not passed on. That is waited for by nobody: it may take as long as it likes. */
export function dropped(body: BodyInit | null | undefined) {
    if (body instanceof ReadableStream && !body.locked) {
        void body.cancel().catch(() => undefined);
    }
}

/** An answer of the website's to a stranger, after it was looked through. */
interface Look {
    shown: Response;
    givesAway: boolean;
    body: BodyInit | null;
    /** What it says, where it is text and all of it was read. */
    text?: string;
    /** Set where something was left out of it: the website itself must not say it then. */
    cut?: boolean;
    /** Set where only its beginning was read yet. The rest is read on its way out, and may end early. */
    partly?: boolean;
    /** Set where it is somebody's business that it gives away, under the API. */
    peoples?: boolean;
}

/** What the website said to a wrong sign-in at an address, and to whom first. */
interface WrongAnswer {
    pathname: string;
    wrong: Wrong;
    status: number;
    headers: [string, string][];
    cookies: string[];
    text: string;
    shown: Response;
    first: string;
}

/** What is remembered of an address that was looked through: whether the page there is the same whatever is asked with it, whether the website may say it itself, and the cookies that come with it. */
interface Clean {
    until: number;
    fixed: boolean;
    own: boolean;
    cookies: string[];
}

export function createView(options: ViewOptions): View {
    const { siteKey, now } = options;
    const notKept = KEPT_BY_NOBODY[options.kind] ?? NOT_KEPT;
    const clean = new Map<string, Clean>();
    const linked = new Map<string, true>();
    let firstPageAt = Number.NEGATIVE_INFINITY;
    /** How the website lately answered what a stranger sent to an address: only the status. */
    const usual = new Map<string, { status: number; until: number }>();
    /** What may be done at an address, as the website says it. */
    const allowed = new Map<string, { methods: string; until: number }>();
    /** How the website writes it when it turns somebody away under its API, and the answer that was. */
    let words: Words | null = null;
    let wordsFrom: Response | null = null;
    /** What the website said to wrong sign-ins, and how many were sent to it on account of whom. */
    const wrongAnswers = new Map<string, WrongAnswer>();
    const wrongSent = new Map<string, { since: number; count: number }>();
    let told = false;

    /** The name the website was asked by. A visitor can write any: whose addresses are the website's own people goes by the name it is known by. */
    const hostOf = (asking: Asking) => asking.request.headers.get("x-forwarded-host") ?? asking.request.headers.get("host") ?? asking.url.host;
    const ownHost = (asking: Asking) => options.site() || hostOf(asking);
    const inPlaceOf = (asking: Asking): Stranger => ({ address: asking.address, site: options.site() });

    /** A name that nothing on this website has, for one that it has not got: the same one gets the same, and none is a number. */
    const madeUpFor = async (part: string) => `c${(await sha256Hex(`cantic-decoy-beside:${siteKey}:${part}`)).slice(0, 9)}`;

    /** What the website is asked for in the place of the address that was sent. */
    async function placeFor(asking: Asking): Promise<Place> {
        const place = await placeOf(pathSent(asking.target), linked, madeUpFor);
        if (place.spelled === undefined) {
            return place;
        }
        // An address that only says the same in another way some websites know, and others do not.
        const shown = await ask(asking, place.spelled);
        dropped(shown?.body);
        return shown !== null && (shown.status === 404 || shown.status === 410) ? { plain: place.spelled, names: [] } : place;
    }

    // ---- Asking the website.

    async function ask(asking: Asking, pathname: string, search = "", method: "GET" | "OPTIONS" = "GET"): Promise<Response | null> {
        let answer: Response | null = null;
        try {
            answer = (await asking.website.outside?.(pathname, method, search, inPlaceOf(asking))) ?? null;
        } catch {
            answer = null;
        }
        if (answer !== null && (answer.status < 200 || answer.status > 599 || isBetween(answer))) {
            dropped(answer.body);
            answer = null;
        }
        if (answer === null && !told && asking.website.outside !== undefined) {
            told = true;
            options.warn("Cantic Maze cannot ask your website how it looks to a stranger. It needs that for whoever it holds. If a website on Next.js is not reached at the address the plugin knows of, say which one it is: CANTIC_SITE_URL.");
        }
        return answer;
    }

    async function look(asking: Asking, pathname: string, search: string, method: "GET" | "OPTIONS" = asking.method === "OPTIONS" ? "OPTIONS" : "GET"): Promise<Look | null> {
        const shown = await ask(asking, pathname, search, method);
        if (shown === null) {
            return null;
        }
        await learnWords(shown, pathname);
        return lookedThrough(asking, shown, pathname);
    }

    /**
     * Looks through what the website answers a held visitor (rule 14). What is no text, or goes on for
     * longer than is read, goes out as it came, unless it is a kind of answer that never does.
     */
    async function lookedThrough(asking: Asking, shown: Response, pathname: string): Promise<Look> {
        const [type, host, found, to] = [typeOf(shown), ownHost(asking), shown.status < 300, shown.headers.get("location")];
        // Where the website itself sends somebody is one of its own links.
        (to === null ? [] : saidByLink(to, pathname, hostOf(asking))).forEach((key) => remember(linked, key, true, MOST_LINKED));
        if (shown.body === null) {
            return { shown, givesAway: false, body: null };
        }
        // A file that the website's own pages lead to is there for everybody. And where there is none, its name gives nothing away.
        const isPublic = linked.has(pathname) || shown.status >= 400;
        // A file that a server in front hands out in the answer's place is read by nobody on its way, and what never ends is never read through.
        const unread = (HANDS_OUT.some((name) => shown.headers.has(name)) && !SHOWN_ONLY.test(type)) || isStream(type);
        // What a page is made of everybody gets, however long it is and whatever stands in it. Without it whoever is held by mistake sees an empty page, and nowhere to sign in.
        if (found && MAKES_A_PAGE.test(type) && !isApi(pathname)) {
            return { shown, givesAway: false, body: shown.body };
        }
        // What does not say what it is could be anything.
        if ((!isText(type) && type !== "") || unread) {
            return { shown, givesAway: found && (unread || givesAway(pathname, type, "", host, isPublic)), body: shown.body };
        }
        // Somebody who is turned away is told so in a few words, or on a page: in there the website may show its inside too.
        const tells = (text: string) => givesAway(pathname, shown.status < 400 ? type : "text/html", text, host, isPublic);
        const reader = shown.body.getReader();
        /** The next stretch of the answer, and whether it is the last. */
        const next = async (): Promise<{ stretch: Uint8Array<ArrayBuffer>; whole: boolean }> => {
            const read: Uint8Array[] = [];
            let size = 0;
            while (size < LOOKED_THROUGH) {
                const { done, value } = await reader.read();
                if (done) {
                    return { stretch: joined(read, size), whole: true };
                }
                read.push(value);
                size += value.length;
            }
            return { stretch: joined(read, size), whole: false };
        };
        let late = false;
        const timer = setTimeout(() => {
            late = true;
            void reader.cancel().catch(() => undefined);
        }, READ_FOR_MS);
        const { stretch, whole } = await next().finally(() => clearTimeout(timer));
        const text = new TextDecoder().decode(stretch);
        // A page may be long. A list that is longer than half a million characters is no page.
        if (late || tells(text) || (!whole && !isPage(type))) {
            void reader.cancel().catch(() => undefined);
            // Where somebody is sent on to is no secret. What came along with that goes nowhere.
            const isSentOn = shown.status >= 300 && shown.status < 400;
            // Whoever is not held is told to sign in first where people's details are kept from them, and so is this one.
            return { shown, givesAway: !isSentOn, body: null, cut: true, peoples: found && !late && isApi(pathname) && lootIn(pathname, type, text, host, "", false) === "people" };
        }
        const { record } = shapeOf(pathname);
        if (found && !isPublic && isPeoples(pathname, isApi(pathname), record, type, text)) {
            void reader.cancel().catch(() => undefined);
            return { shown, givesAway: true, body: null, peoples: isApi(pathname) };
        }
        if (found) {
            linksIn(text, pathname, hostOf(asking)).forEach((key) => remember(linked, key, true, MOST_LINKED));
        }
        if (whole) {
            return { shown, givesAway: false, body: stretch, text };
        }
        // Each further stretch is read before it goes out. Where one gives something away, the page ends there.
        let along = text.slice(-ALONG);
        const rest = new ReadableStream<Uint8Array>({
            start(stream) {
                stream.enqueue(stretch);
            },
            async pull(stream) {
                const further = await next();
                const said = new TextDecoder().decode(further.stretch);
                const over = tells(along + said);
                along = said.slice(-ALONG);
                if (!over && further.stretch.length > 0) {
                    stream.enqueue(further.stretch);
                }
                if (over || further.whole) {
                    stream.close();
                    void reader.cancel().catch(() => undefined);
                }
            },
            cancel: () => reader.cancel(),
        });
        return { shown, givesAway: false, body: rest, partly: true };
    }

    // ---- Passing an answer on.

    function keepOut(headers: Headers, asked: Headers) {
        KEEPING.forEach((name) => headers.delete(name));
        if (!/\b(?:no-store|private)\b/i.test(headers.get("cache-control") ?? "")) {
            headers.set("cache-control", notKept);
        }
        // Many a website has nginx in front keep its pages, whatever a page says of it and with the
        // cookies that are in it. This is the one word nginx goes by even then, and it keeps the word to
        // itself. Where nothing in front takes it out, it would only be seen.
        if (options.accel() ?? ((asked.has("x-forwarded-for") || asked.has("x-real-ip")) && !asked.has("x-vercel-id"))) {
            headers.set("x-accel-expires", "0");
        }
    }

    /** Says how long an answer is, where the website said so. Next.js does that only where it is told; elsewhere it is seen to when the answer goes out. */
    function sayLength(headers: Headers, shown: Response, status: number, size?: number) {
        if (options.kind === "next" && size !== undefined && shown.headers.has("content-length") && status !== 304) {
            headers.set("content-length", String(size));
        }
    }

    /** An answer of the website's to a stranger, as it goes on to this visitor. asEver says that it is what anybody gets there, and not made for this one alone. */
    function passedOn(asking: Asking, shown: Response, body: BodyInit | null, asEver: boolean, as = shown.status): Response {
        const { request, method } = asking;
        const headers = new Headers(shown.headers);
        [...TRAVELLED, "set-cookie"].forEach((name) => headers.delete(name));
        saidOnce(headers);
        newCookies(cookiesIn(shown.headers), request.headers.get("cookie")).forEach((line) => headers.append("set-cookie", line));
        let status = as;
        const etag = headers.get("etag");
        if (!asEver) {
            keepOut(headers, request.headers);
        } else if (status === 200 && etag !== null && (method === "GET" || method === "HEAD") && isSameTag(request.headers.get("if-none-match"), etag)) {
            // It has the page already, and says so.
            status = 304;
            headers.delete("content-type");
        }
        const empty = isEmpty(method, status);
        if (empty) {
            dropped(body);
        }
        const size = typeof body === "string" ? new TextEncoder().encode(body).length : body instanceof Uint8Array ? body.length : undefined;
        sayLength(headers, shown, status, size);
        const answer = new Response(empty ? null : body, { status, headers });
        origins.set(answer, { shown, size });
        return answer;
    }

    /** The same for an answer that is made for one visitor and may carry its mark. Many a page brings a cookie, and hardly any other answer does. */
    function aloneFor(asking: Asking, answer: Response): Response {
        if (asking.earlier && isPage(typeOf(answer))) {
            options.alone.add(answer);
        }
        return answer;
    }

    /** What was read of an answer, as it is said of the address that was sent. search is what of its query the website was asked with. */
    function saidFor(asking: Asking, { plain, names }: Place, shown: Response, text: string, search = ""): string {
        const page = isPage(typeOf(shown));
        const said = options.kind === "next" && page && isRead(asking.method) ? nextsAddress(text, plain, search, asking.url.search) : text;
        return saidOf(said, names, asking.method, page);
    }

    // ---- What is read.

    async function show(asking: Asking): Promise<Response> {
        const { url, method, request, website } = asking;
        const place = await placeFor(asking);
        const { plain } = place;
        const samePath = plain === asking.target.split("?")[0];
        // Of what is not there nothing in particular is asked.
        let search = place.names.length > 0 ? "" : harmlessPart(url.search, plain, linked);
        /** What of its query could be the website's own at the most. */
        const most = harmlessPart(url.search, plain, ANYTHING);
        const isAsSent = () => isAsItCame(asking, plain, search);
        const nameOf = () => `${method === "OPTIONS" ? "OPTIONS " : ""}${plain}${search}`;
        /** The website itself, where nothing had to be taken out of the address, or no more than makes no difference. */
        const itself = (known: Clean): Response | null =>
            known.own && (isAsSent() || (samePath && known.fixed && most === url.search)) && newCookies(known.cookies, request.headers.get("cookie")).length === known.cookies.length ? (website.asStranger?.(inPlaceOf(asking)) ?? null) : null;

        // What an API answers may be another thing the next moment: that is looked through every time.
        const before = isApi(plain) ? undefined : clean.get(nameOf());
        if (before !== undefined && now() < before.until) {
            const answer = itself(before);
            if (answer !== null) {
                return answer;
            }
        }
        let seen = await look(asking, plain, search);
        if (seen === null) {
            return unasked(asking, plain, isAsSent());
        }
        if (!seen.givesAway && search !== most && place.names.length === 0) {
            // What was taken out may be the website's own after all: a link on this very page, or on its first one, says so.
            let more = harmlessPart(url.search, plain, linked);
            if (more === search && (await learnFirstPage(asking))) {
                more = harmlessPart(url.search, plain, linked);
            }
            if (more !== search) {
                const again = await look(asking, plain, more);
                if (again !== null) {
                    dropped(seen.body);
                    [seen, search] = [again, more];
                }
            }
        }
        const { shown } = seen;
        if (seen.givesAway) {
            dropped(seen.body);
            return keptBack(asking, place, shown, seen.peoples === true);
        }
        const known: Clean = { until: now() + LOOKED_FOR_MS, fixed: isFixed(shown), own: maySayItself(shown) && seen.cut !== true && seen.partly !== true, cookies: cookiesIn(shown.headers) };
        remember(clean, nameOf(), known);
        // What is at hand already is passed on: the website need not do the same thing twice, nor the visitor wait for it
        // twice. What Next.js has lying ready costs nothing, and how long an answer is it says only of its own.
        const isAtHand = seen.text !== undefined && method === "GET" && !Object.keys(IN_PART).some((name) => request.headers.has(name)) && (options.kind !== "next" || (!known.fixed && (!shown.headers.has("content-length") || (isApi(plain) && DOES_SOMETHING.test(plain)))));
        const answer = isAtHand ? null : itself(known);
        if (answer !== null) {
            dropped(seen.body);
            return answer;
        }
        if (isAsSent()) {
            return passedOn(asking, shown, seen.body, seen.partly !== true);
        }
        const body = seen.text === undefined ? seen.body : saidFor(asking, place, shown, seen.text, search);
        return aloneFor(asking, passedOn(asking, shown, body, false));
    }

    /** What is said in the place of something that is for nobody who is not signed in: that it is not there, or that whose business it is has to be asked first, as is said there where nobody forgot. */
    async function keptBack(asking: Asking, place: Place, shown: Response, isPeoples: boolean): Promise<Response> {
        if (!isPeoples) {
            return notThere(asking, place);
        }
        await findWords(asking);
        const said = refusal(asking, shown, 401);
        keepOut(said.headers, asking.request.headers);
        return said;
    }

    /**
     * Whether the website may say to a held visitor itself what it just said to a stranger. Next.js puts
     * back what its own pages send when one fetches a part of another, after everything was taken out of
     * a request, and a plugin is not shown that it did. Asked so, it leaves out what stands around a
     * page: and with it, on many a website, what keeps strangers out. So it only says itself what was
     * made before anybody asked, what is no page, and that a page takes nothing of the kind.
     */
    const maySayItself = (shown: Response) => options.kind !== "next" || isFixed(shown) || shown.status === 405 || (typeOf(shown) !== "" && !isPage(typeOf(shown)));

    /** Reads the website's first page for what it links to. Gives whether there was something to read. */
    async function learnFirstPage(asking: Asking): Promise<boolean> {
        if (now() - firstPageAt < FIRST_PAGE_MS) {
            return false;
        }
        firstPageAt = now();
        const shown = await ask(asking, "/");
        if (shown !== null) {
            dropped((await lookedThrough(asking, shown, "/")).body);
        }
        return shown !== null;
    }

    /**
     * What is said where the website cannot be asked. A page it may show itself: that is there for
     * anybody. What an API says, or what is named like something to keep, nobody has looked through.
     */
    function unasked(asking: Asking, plain: string, asSent: boolean): Response {
        const itself = options.kind !== "next" && asSent && !isApi(plain) && !givesAway(plain, "text/html", "", "") ? (asking.website.asStranger?.(inPlaceOf(asking)) ?? null) : null;
        return itself ?? busy();
    }

    /** What the website says of an address beside this one, where there is nothing: in the place of an answer that would give something away. */
    async function notThere(asking: Asking, { plain, names }: Place): Promise<Response> {
        const [before, last, after] = lastPart(plain);
        const beside = await madeUpFor(plain);
        const place = { plain: before + beside + after, names: [...names, [beside, names.find(([name]) => name === last)?.[1] ?? last]] as Place["names"] };
        const seen = await look(asking, place.plain, "", "GET");
        if (seen === null || seen.givesAway || (seen.shown.status !== 404 && seen.shown.status !== 410)) {
            dropped(seen?.body);
            const headers = new Headers({ "content-type": "text/plain; charset=utf-8", "cache-control": notKept });
            return new Response(asking.method === "HEAD" ? null : "Not Found", { status: 404, headers });
        }
        // What is said to whoever sends something is kept by nothing on the way. Of what is read, this address has something else to say.
        return passedOn(asking, seen.shown, seen.text === undefined ? seen.body : saidFor(asking, place, seen.shown, seen.text), !isRead(asking.method));
    }

    // ---- What is sent.

    /**
     * What a held visitor is told that sent something. None of it reaches the website, and the
     * website still says no in its own words. A sign-in is answered by the website itself, given one
     * that cannot be right. A page that something was sent to is shown again. What strangers may not
     * have, or is not there, is said to be so. Everything else is wrong in some way it is not told.
     */
    async function refuse(asking: Asking): Promise<Response> {
        const { method } = asking;
        const place = await placeFor(asking);
        const { plain } = place;
        const signedIn = method === "POST" && isSignIn(plain) ? await wrongAnswer(asking, plain) : null;
        if (signedIn !== null) {
            return signedIn;
        }
        const seen = await look(asking, plain, "");
        if (seen === null) {
            return busy();
        }
        const { shown, text } = seen;
        /** What the website said lately to a stranger who did the same. */
        // To a name that was made up nobody did anything lately.
        const lately = place.names.length === 0 ? usual.get(alikeName(method, plain)) : undefined;
        const said = lately !== undefined && now() < lately.until ? lately.status : 0;
        if (seen.givesAway) {
            dropped(seen.body);
            await findWords(asking);
            return aloneFor(asking, refusal(asking, shown, said >= 400 ? said : seen.peoples === true ? 401 : 400));
        }
        // An address that only takes something says of reading it that nothing is there. Whoever signed up here a
        // moment ago would know better, and so would anybody who tries it from elsewhere.
        const isThere = shown.status === 404 && (said === 0 ? ONLY_TAKES.test(plain) : said < 400 && isApi(plain));
        if (!isThere && text !== undefined && isPage(typeOf(shown)) && (shown.status < 400 || shown.status === 404) && (said < 400 || said === shown.status)) {
            return aPageAgain(asking, place, shown, text);
        }
        const goesBy = shown.headers.get("vary") ?? "";
        if (options.kind === "next" && !NEXTS_METHODS.has(method) && !isPage(typeOf(shown)) && OF_THE_NEWER.test(goesBy)) {
            // Next.js answers in the place of that code, and says nothing at all. So there is nothing to press either.
            dropped(seen.body);
            return plainly(asking, shown, 400, null, { vary: goesBy.replace(/,\s*accept-encoding\b/i, "") });
        }
        if ([404, 405, 501].includes(said) || (shown.status !== 404 && !(await mayBe(asking, plain, shown)))) {
            return noSuchMethod(asking, place, seen, said);
        }
        if (text !== undefined && isPage(typeOf(shown)) && shown.status < 400 && said >= 400) {
            // Many a page is shown again to whoever sent something wrong, and says so by its status.
            return aloneFor(asking, passedOn(asking, shown, saidFor(asking, place, shown, text), true, said));
        }
        const turnedAway = !isThere && [401, 403, 404, 410].includes(shown.status);
        // Of its account it is told what it is told of it everywhere else: that it is not signed in. Otherwise something is wrong with what was sent.
        const refused = isThere ? (OF_AN_ACCOUNT.test(plain) ? 401 : 400) : shown.status < 400 ? 401 : 400;
        const status = said >= 400 ? said : turnedAway ? shown.status : refused;
        if (turnedAway && shown.status === status) {
            return aloneFor(asking, passedOn(asking, shown, text === undefined ? seen.body : saidFor(asking, place, shown, text), true));
        }
        dropped(seen.body);
        await findWords(asking);
        return aloneFor(asking, refusal(asking, shown, status));
    }

    /** What is said to whoever sends something to a page, or to where there is nothing. */
    async function aPageAgain(asking: Asking, place: Place, shown: Response, text: string): Promise<Response> {
        const { url, method, request, website } = asking;
        const { plain } = place;
        const isForm = method === "POST" && A_FORM.test(request.headers.get("content-type") ?? "");
        const isAction = method === "POST" && request.headers.has("next-action");
        if (isAsItCame(asking, plain, harmlessPart(url.search, plain, linked)) && NEXTS_NEWER.test(text) && (isAction || isFixed(shown))) {
            // No page of the newer router reads what is sent to it, without the words that say what to do with
            // it. So Next.js may answer that itself. The words it is given name nothing it has, and then it makes no page at all.
            const itself = website.asStranger?.(inPlaceOf(asking), isAction ? { "content-type": "text/plain;charset=UTF-8", "next-action": madeUp(42) } : isForm ? { "content-type": "application/x-www-form-urlencoded" } : {}) ?? null;
            if (itself !== null) {
                return itself;
            }
        }
        if (isAction && NEXTS_NEWER.test(text)) {
            // Where the website has something of its own in front, it is asked beside this request.
            const said = (await website.send?.(plain, "text/plain;charset=UTF-8", "[]", inPlaceOf(asking), madeUp(42)).catch(() => null)) ?? null;
            if (said !== null && said.status < 500 && !isBetween(said)) {
                const seen = await lookedThrough(asking, said, plain);
                if (!seen.givesAway) {
                    return passedOn(asking, said, seen.body, true);
                }
            }
            dropped(said?.body);
        }
        if (shown.status !== 404) {
            const madeBefore = NEXTS_NEWER.test(text) ? isFixed(shown) : NEXTS_OLDER.test(text) && MADE_BEFORE.test(text);
            if (madeBefore && !isForm) {
                // A page that Next.js made before anybody asked for it takes nothing but a form.
                return plainly(asking, shown, 405, "Method Not Allowed", { allow: "GET, HEAD" });
            }
            if (!(await mayBe(asking, plain, shown))) {
                return noSuchMethod(asking, place, { shown, givesAway: false, body: text, text });
            }
        }
        return passedOn(asking, shown, saidFor(asking, place, shown, text), true);
    }

    /**
     * Whether a method may be there at an address, as far as the website says: it is taken to be, where it
     * says nothing. Of a page that has nothing to say to whoever asks what may be done with it, one thing
     * is known all the same: at the most something is sent to it.
     */
    async function mayBe(asking: Asking, plain: string, shown: Response): Promise<boolean> {
        let known = allowed.get(plain);
        if (known === undefined || now() >= known.until) {
            let methods = shown.headers.get("allow") ?? "";
            if (methods === "") {
                const said = await ask(asking, plain, "", "OPTIONS");
                methods = said === null ? "" : said.status < 300 ? (said.headers.get("allow") ?? "") : isPage(typeOf(shown)) && (said.status === 404 || said.status === 405) ? "GET, HEAD, POST" : "";
                dropped(said?.body);
            }
            known = { methods: methods.toUpperCase(), until: now() + ALLOWED_FOR_MS };
            remember(allowed, plain, known);
        }
        return known.methods === "" || known.methods.split(/[\s,]+/).includes(asking.method);
    }

    /** What the website says to a method it has not got at an address. */
    async function noSuchMethod(asking: Asking, place: Place, seen: Look, said = 0): Promise<Response> {
        if (seen.shown.status === 405 && said !== 404) {
            // It said so of reading, and says it alike of anything else.
            return passedOn(asking, seen.shown, seen.text === undefined ? seen.body : seen.text.replace(/\bGET\b/g, asking.method), true);
        }
        dropped(seen.body);
        if (options.kind === "next" && said !== 404) {
            return plainly(asking, seen.shown, 405, null, {});
        }
        if (said === 405 || said === 501) {
            // Somebody was told so lately who tried the same.
            await findWords(asking);
            return refusal(asking, seen.shown, said);
        }
        return notThere(asking, place);
    }

    /** An answer with few words of its own, that otherwise says what another answer at the address does. */
    function plainly(asking: Asking, shown: Response, status: number, body: string | null, other: Record<string, string>): Response {
        const answer = new Response(asking.method === "HEAD" ? null : body, { status, headers: { ...Object.fromEntries([...shown.headers].filter(([name]) => WITH_EVERY_PAGE.test(name))), ...other } });
        if (other["content-type"] === undefined) {
            // A Response says by itself that text is text. The website does not.
            answer.headers.delete("content-type");
        }
        return answer;
    }

    /** The plugin's own refusal, in the website's words. here is what the website says at the address itself. */
    function refusal(asking: Asking, here: Response | null, status: number): Response {
        // What it says elsewhere under its API is a better likeness than a page that says there is nothing here, and
        // what it says next door is the best: what signs people in often speaks in a way of its own.
        const beside = lastPart(lastPart(pathSent(asking.target))[0].slice(0, -1))[0];
        const near = [...wrongAnswers.values()].filter((one) => beside.length > 1 && one.pathname.startsWith(beside) && isJson(typeOf(one.shown))).at(-1);
        const spoken = near === undefined ? words : { status: near.status, type: typeOf(near.shown), body: near.text, pathname: near.pathname };
        const like = isJson(typeOf(here)) ? here : (near?.shown ?? wordsFrom ?? here);
        const plainly = JSON.stringify({ error: { 401: "Unauthorized", 403: "Forbidden", 404: "Not found" }[status] ?? "Invalid request" });
        const said = refusalLike(spoken, status, pathSent(asking.target).split("/").map(writtenOut).join("/"), now()) ?? plainly;
        const headers = new Headers([...(like?.headers ?? [])].filter(([name]) => !OF_THIS_ONE.test(name)));
        headers.set("content-type", spoken?.type ?? (isJson(typeOf(like)) ? typeOf(like) : "application/json"));
        const answer = new Response(asking.method === "HEAD" ? null : said, { status, headers });
        if (like !== null) {
            origins.set(answer, { shown: like, size: new TextEncoder().encode(said).length });
        }
        return answer;
    }

    /** Remembers how the website writes it when it turns somebody away under its API: what a stranger was told there. */
    async function learnWords(shown: Response, pathname: string) {
        const type = typeOf(shown);
        if (shown.status < 400 || shown.status >= 500 || !isApi(pathname) || !isJson(type) || shown.bodyUsed) {
            return;
        }
        try {
            const body = await shown.clone().text();
            const said = { status: shown.status, type, body, pathname };
            if (body.length <= 1000 && refusalLike(said, 400, pathname, now()) !== null) {
                words = said;
                wordsFrom = shown;
            }
        } catch {
            // The words there are do as well.
        }
    }

    /** Asks once for such words, where none are known yet and the website is known to turn strangers away somewhere. */
    async function findWords(asking: Asking) {
        const where = words === null ? options.refusedAt() : undefined;
        const shown = where === undefined ? null : await ask(asking, where);
        if (shown !== null) {
            await learnWords(shown, where as string);
            dropped(shown.body);
        }
    }

    /** What the website itself says to a sign-in that is wrong. It is asked with one that was made up from what was sent, and not for every one. */
    async function wrongAnswer(asking: Asking, pathname: string): Promise<Response | null> {
        const { request, website, visitor } = asking;
        if (website.send === undefined) {
            return null;
        }
        const type = request.headers.get("content-type") ?? "";
        const sent = new TextDecoder().decode(website.sent !== undefined ? (await website.sent()).bytes : await readBody(request, LOOKED_THROUGH));
        const wrong = wrongSignIn(type, sent, () => madeUp(14));
        if (wrong === null) {
            return null;
        }
        // The same name at the same address is answered the same.
        const about = await sha256Hex(`${pathname}\n${type}\n${wrongSignIn(type, sent, () => "")?.body}`);
        let known = wrongAnswers.get(about);
        if (known === undefined && !mayAskWrongly(visitor, pathname)) {
            // At one address one answer to a wrong sign-in is much like another. Without any, there is nothing of the website's to say.
            const alike = [...wrongAnswers.values()].filter((one) => one.pathname === pathname);
            known = alike.filter((one) => one.wrong.kind === wrong.kind).at(-1) ?? alike.at(-1);
            if (known === undefined) {
                return null;
            }
        }
        if (known === undefined) {
            const said = await website.send(pathname, type, wrong.body, inPlaceOf(asking)).catch(() => null);
            if (said === null || said.status === 404 || said.status >= 500 || isBetween(said)) {
                dropped(said?.body);
                return null;
            }
            const text = await said.text();
            if (text.length > LOOKED_THROUGH || (said.status < 300 && givesAway(pathname, typeOf(said), text, ownHost(asking)))) {
                return null;
            }
            const { headers } = passedOn(asking, said, text, true);
            ["set-cookie", "content-length"].forEach((name) => headers.delete(name));
            known = { pathname, wrong, status: said.status, headers: [...headers], cookies: cookiesIn(said.headers), text, shown: said, first: visitor };
            remember(wrongAnswers, about, known, 200);
        }
        const headers = new Headers(known.headers);
        // What the website gave to one visitor is that one's, and nobody else's.
        newCookies(known.first === visitor ? known.cookies : [], request.headers.get("cookie")).forEach((line) => headers.append("set-cookie", line));
        // Whom it speaks to is whoever signs in here.
        const text = Object.entries(known.wrong.names).reduce((so, [field, name]) => so.replaceAll(name, () => wrong.names[field] ?? name), known.text);
        const size = new TextEncoder().encode(text).length;
        sayLength(headers, known.shown, known.status, size);
        const answer = new Response(isEmpty(asking.method, known.status) ? null : text, { status: known.status, headers });
        if (known.headers.every(([name]) => name !== "content-type")) {
            // A Response says by itself that text is text. The website did not.
            answer.headers.delete("content-type");
        }
        origins.set(answer, { shown: known.shown, size });
        if (asking.earlier) {
            options.alone.add(answer);
        }
        return answer;
    }

    /** Whether one more wrong sign-in may be sent to the website on account of this visitor. */
    function mayAskWrongly(visitor: string, pathname: string): boolean {
        const counts = [[`${visitor} ${pathname}`, WRONG_SIGN_INS_HERE], [visitor, WRONG_SIGN_INS], ["*", WRONG_SIGN_INS_OF_ALL]] as const;
        const lately = counts.map(([whose]) => {
            const counted = wrongSent.get(whose);
            return counted !== undefined && now() - counted.since < AN_HOUR_MS ? counted : { since: now(), count: 0 };
        });
        if (counts.some(([, most], at) => lately[at].count >= most)) {
            return false;
        }
        counts.forEach(([whose], at) => remember(wrongSent, whose, { since: lately[at].since, count: lately[at].count + 1 }));
        return true;
    }

    return {
        // Reading, and asking what may be done at an address, is answered by the website. What would change something never reaches it.
        answer: (asking) => (isRead(asking.method) ? show(asking) : refuse(asking)),
        instead: async (asking, shown, isPeoples) => keptBack(asking, await placeFor(asking), shown, isPeoples),
        note(method, pathname, status, headers) {
            // What somebody who is signed in is answered says nothing of what a stranger would be. And what Next.js says to
            // an action of its own it says of that action, and not of the page it was sent to.
            if (!isRead(method) && status < 500 && !carriesSignIn(headers) && !headers.has("next-action")) {
                remember(usual, alikeName(method, pathname), { status, until: now() + USUAL_FOR_MS });
            }
        },
        keepOut,
    };
}

/** So many characters that name nothing. */
function madeUp(length: number): string {
    return Array.from(crypto.getRandomValues(new Uint8Array(Math.ceil(length / 2))), (byte) => byte.toString(16).padStart(2, "0"))
        .join("")
        .slice(0, length);
}

/** Whether a browser has the very page already that a website would send, by the mark the website puts on it. */
function isSameTag(has: string | null, etag: string): boolean {
    const bare = (tag: string) => tag.trim().replace(/^W\//, "");
    return has !== null && has.split(",").some((tag) => bare(tag) === bare(etag));
}
