// How the plugin asks its own website a question without answering it itself.

import { plainAgent, preferencesIn, proofCookies } from "./held.js";
import { IN_PART, readBody, sha256Hex } from "./small.js";
import { dropped, isBetween, type Stranger } from "./view.js";

/** Marks a request the plugin made to its own site. Its value is one only this installation knows, for a moment (innerTokenAt). */
export const INNER_HEADER = "x-decoy-inner";

/**
 * How long one such value is given, and for how many of these after it, or before it on a machine whose
 * clock is behind, it is still taken. Whoever carries it is let past the plugin. It never gets as far as
 * the website's own code, which may show a visitor all that was sent. Should it get out in another
 * way, it is worth nothing two minutes later.
 */
const INNER_FOR_MS = 30_000;
const INNER_TAKEN = 4;

const innerIn = async (siteKey: string, at: number) => `${at.toString(36)}-${(await sha256Hex(`cantic-decoy-inner:${siteKey}:${at}`)).slice(0, 32)}`;

/** What the plugin's own requests carry at a moment, and from when until when. */
export function innerTokenAt(siteKey: string, now: number): { value: Promise<string>; from: number; until: number } {
    const at = Math.floor(now / INNER_FOR_MS);
    return { value: innerIn(siteKey, at), from: at * INNER_FOR_MS, until: (at + 1) * INNER_FOR_MS };
}

/** Whether that is what a request carries: one this plugin made a moment ago, or another copy of it. */
export async function isInnerToken(siteKey: string, said: string | null, now: number): Promise<boolean> {
    const at = Number.parseInt(/^([0-9a-z]{1,9})-[0-9a-f]{32}$/.exec(said ?? "")?.[1] ?? "", 36);
    return Math.abs(Math.floor(now / INNER_FOR_MS) - at) <= INNER_TAKEN && said === (await innerIn(siteKey, at));
}

const INNER_TIMEOUT_MS = 1500;
/** A whole page may take longer to make than a status. */
const OUTSIDE_TIMEOUT_MS = 8000;
/** A website's name as a stranger may ask for it. */
const NAMED = /^[A-Za-z0-9.-]{1,253}(?::\d{1,5})?$/;
/**
 * What a stranger's request says as well: what kind of answer it wants, in which language, and how a
 * page asked for it. It is passed on when it is written the way browsers write it, so it is
 * answered with the page a stranger would get. What the servers in front say of where in the world somebody is
 * goes along too. Nothing else a visitor sent does.
 */
const STRANGERS_TOO: [name: RegExp, value: RegExp][] = [
    [/^accept$/, /^[A-Za-z0-9*\/+.;=, -]{1,300}$/],
    [/^accept-language$/, /^[A-Za-z0-9*;=,. -]{1,120}$/],
    [/^(?:sec-fetch-[a-z]{1,10}|upgrade-insecure-requests|dnt|save-data|sec-gpc)$/, /^[a-z0-9?-]{1,20}$/],
    [/^(?:cache-control|pragma)$/, /^(?:no-cache|max-age=0)$/],
    [/^x-requested-with$/, /^XMLHttpRequest$/],
    [/^(?:cf-ipcountry|cloudfront-viewer-country|x-vercel-ip-country|x-country-code)$/, /^[A-Z0-9]{2}$/],
    [/^x-forwarded-proto$/, /^https?$/],
    // From which website's page a browser asks, and what for: a website may say to each what it may read.
    [/^origin$/, /^(?:null|https?:\/\/[a-z0-9.-]{1,120}(?::\d{1,5})?)$/i],
    [/^access-control-request-method$/, /^[A-Z]{3,10}$/],
    [/^access-control-request-headers$/, /^[a-z0-9, -]{1,200}$/i],
];
/** What the connection, and the servers on the way, say of a request that the website answers itself. */
const TRAVELS_ALONG: [name: RegExp, value: RegExp][] = [
    [/^host$/, NAMED],
    [/^(?:connection|accept-encoding|via|x-forwarded-(?:port|ssl|scheme|server))$/, /^[\w.,;:=*\/() -]{1,200}$/],
    ...Object.entries(IN_PART).map(([name, looks]): [RegExp, RegExp] => [new RegExp(`^${name}$`), looks]),
    [/^(?:x-request-id|x-correlation-id|x-amzn-trace-id|x-cloud-trace-context|traceparent|cf-ray|cdn-loop)$/, /^[\w=;:.\/-]{1,200}$/],
    [/^cf-visitor$/, /^\{"scheme":"https?"\}$/],
];
/** Where servers in front of a website write down whose request it is. */
const WHOSE = /^(?:x-real-ip|cf-connecting-ip|true-client-ip|x-client-ip|x-cluster-client-ip|fastly-client-ip|fly-client-ip|do-connecting-ip)$/;
/** An address that is nobody's: it is set aside for examples (RFC 5737). */
const NOBODYS = "192.0.2.1";
/** What Next.js's own pages say when they fetch another page's contents. Only that it was said is passed on. */
const SAID = ["rsc", "next-router-prefetch"];
const MOVED = [301, 302, 307, 308];

/**
 * The website's own address for a path: the scheme, host and port of `site`, and nothing else.
 * The plugin's own questions carry a mark that lets them past the plugin, so they must never
 * leave the website: a path that could be read as another host gives null. search is what is asked there, from its "?" on.
 */
export function ownAddress(site: URL, pathname: string, search = ""): URL | null {
    if (!/^\/(?!\/)/.test(pathname) || /[\\\s]/.test(pathname)) {
        return null;
    }
    const target = new URL(site.origin);
    target.pathname = pathname;
    target.search = search;
    return target.origin === site.origin && !target.pathname.startsWith("//") ? target : null;
}

/**
 * Asks the website itself for an address, past the plugin, and returns what read makes of its
 * answer. Returns null when the website could not be asked.
 */
async function askOwn<T>(
    url: URL | null,
    innerToken: string,
    doFetch: typeof fetch,
    read: (response: Response) => Promise<T>,
    more: { method?: string; headers: Record<string, string>; body?: string; host?: string; timeoutMs?: number },
): Promise<T | null> {
    if (url === null) {
        return null;
    }
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), more.timeoutMs ?? INNER_TIMEOUT_MS);
    const ask = (target: URL) =>
        doFetch(target.toString(), {
            method: more.method ?? "GET",
            body: more.body,
            headers: { ...more.headers, [INNER_HEADER]: innerToken, ...(more.host && more.host !== target.host ? { "x-forwarded-host": more.host } : {}) },
            redirect: "manual",
            signal: abort.signal,
        });
    try {
        let response = await ask(url);
        // A website behind a proxy that only speaks https sends its own plain question on to
        // the same address over https. That is still the website answering: it is asked there.
        const secure = new URL(url.toString());
        secure.protocol = "https:";
        const to = response.headers.get("location");
        if (url.protocol === "http:" && MOVED.includes(response.status) && to !== null && new URL(to, url).href === secure.href) {
            dropped(response.body);
            response = await ask(secure);
        }
        return await read(response);
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

/**
 * What a question of the plugin's own says, that is asked on nobody's account in particular: the
 * name of the browser of whoever it is asked for, and by which scheme and name the website was asked.
 */
function onNobodysAccount(from: Headers): Record<string, string> {
    const headers: Record<string, string> = { "x-forwarded-for": NOBODYS };
    const [agent, scheme] = [from.get("user-agent"), from.get("x-forwarded-proto") ?? ""];
    if (agent !== null) {
        headers["user-agent"] = plainAgent(agent);
    }
    if (/^https?$/.test(scheme)) {
        headers["x-forwarded-proto"] = scheme;
    }
    return headers;
}

/** A line of a robots.txt. Some servers do not say what kind of file it is, or call it by another name. */
const OF_ROBOTS = /^[ \t]*(?:user-agent|disallow|allow|sitemap)[ \t]*:/im;
/** What keeps every search engine away from a whole website. */
const KEEPS_ALL_AWAY = /^[ \t]*disallow[ \t]*:[ \t]*\/[ \t]*\r?$/im;

/** What stands in a website's robots.txt, and the answer it came in. A website that has none has nothing in it, and no such answer. */
export interface OwnRobots {
    text: string;
    its: Response | null;
}

/** Whether what a website answers at /robots.txt tells that it has one, or that it has none. */
export const tellsOfRobots = (answer: Response) => (answer.ok || answer.status === 404 || answer.status === 410) && !isBetween(answer);

/** What an answer says, or nothing as soon as it begins like a page: nobody needs the rest of one. */
async function saidUnlessPage(answer: Response): Promise<string> {
    const reader = answer.body?.getReader();
    const decoder = new TextDecoder();
    let text = "";
    for (let piece = await reader?.read(); piece?.done === false; piece = await reader?.read()) {
        text += decoder.decode(piece.value, { stream: true });
        if (text.trimStart().startsWith("<")) {
            void reader?.cancel().catch(() => undefined);
            return "";
        }
    }
    return text + decoder.decode();
}

/** Reads it, where it does. */
export async function robotsIn(answer: Response): Promise<OwnRobots> {
    const none: OwnRobots = { text: "", its: null };
    const type = answer.headers.get("content-type") ?? "";
    if (!answer.ok) {
        dropped(answer.body);
        return none;
    }
    if (type.startsWith("text/plain")) {
        return { text: await answer.text(), its: answer };
    }
    // A site that answers every address with its home page has no robots.txt either, and nor has an API that says something of its own at each. But many a website has one and calls it a page.
    const text = await saidUnlessPage(answer);
    return OF_ROBOTS.test(text) ? { text, its: answer } : none;
}

/**
 * Fetches the site's own robots.txt. Returns null when the site could not be asked, in which case
 * robots.txt is best left alone. byName is whether it is asked under the name its visitors use:
 * under another one it may say what it says for a test copy.
 */
export function readOwnRobots(site: URL, innerToken: string, from: Headers, doFetch: typeof fetch, byName = true): Promise<OwnRobots | null> {
    return askOwn<OwnRobots | null>(
        ownAddress(site, "/robots.txt"),
        innerToken,
        doFetch,
        async (response) => {
            if (!tellsOfRobots(response)) {
                dropped(response.body);
                return null;
            }
            const own = await robotsIn(response);
            return !byName && (KEEPS_ALL_AWAY.test(own.text) || own.text.includes(site.host)) ? null : own;
        },
        { headers: onNobodysAccount(from), host: askedName(from) },
    );
}

/**
 * The status the site itself answers an address with, or null when it could not be asked. The
 * answer's body is not read.
 */
export function ownStatus(site: URL, pathname: string, innerToken: string, from: Headers, doFetch: typeof fetch, search = ""): Promise<number | null> {
    return askOwn<number | null>(
        ownAddress(site, pathname, search),
        innerToken,
        doFetch,
        async (response) => {
            dropped(response.body);
            return isBetween(response) ? null : response.status;
        },
        { headers: onNobodysAccount(from), host: askedName(from) },
    );
}

/** Marks the one question that the plugin answers itself, to see what the platform makes of its answer. */
export const TRIED_HEADER = "x-decoy-tried";

/**
 * Whether the platform writes an answer of the plugin's down the way the plugin tells it to (inItsWords in
 * next.ts): the plugin asks its own website, and answers that itself with a header that is in nothing but the
 * telling. Null where the website could not be asked.
 */
export function isWrittenAsTold(site: URL, innerToken: string, from: Headers, doFetch: typeof fetch): Promise<boolean | null> {
    return askOwn<boolean>(
        ownAddress(site, "/"),
        innerToken,
        doFetch,
        async (response) => {
            dropped(response.body);
            return response.headers.has(TRIED_HEADER);
        },
        { headers: { ...onNobodysAccount(from), [TRIED_HEADER]: "1" }, host: askedName(from) },
    );
}

/** Asks the plugin itself, on its own machine, by which name its own questions get there. */
export const KNOCK_HEADER = "x-decoy-knock";

/** fetch under the name that a visitor asked for the website by. Next.js's own server lets a request have one. Not every platform does (isAskedBy). */
export const underName =
    (name: string): typeof fetch =>
    (input, init = {}) => {
        const { "x-forwarded-host": beside, ...headers } = Object.fromEntries(new Headers(init.headers));
        return fetch(input, { ...init, headers: { ...headers, ...(beside !== undefined && beside !== name ? { "x-forwarded-host": beside } : {}), host: name } });
    };

/**
 * Whether the plugin's own questions get to it under a name, with the mark that tells them from a visitor's: it asks
 * itself, and says by which name it was asked. False where they get there under another one, or not at all.
 */
export async function isAskedBy(name: string, site: URL, innerToken: string, from: Headers): Promise<boolean> {
    const heard = await askOwn<string | null>(
        ownAddress(site, "/robots.txt"),
        innerToken,
        underName(name),
        async (response) => {
            dropped(response.body);
            return response.headers.get(KNOCK_HEADER);
        },
        { headers: { ...onNobodysAccount(from), [KNOCK_HEADER]: "1" } },
    );
    return heard === name;
}

/** The part of an X-Forwarded-For list that a visitor did not write itself: from its own address on. */
function forwardedFrom(list: string | null, address: string): string {
    const hops = (list ?? "").split(",").map((hop) => hop.trim());
    const own = hops.lastIndexOf(address);
    return address === "" ? NOBODYS : own < 0 ? address : hops.slice(own).join(", ");
}

/**
 * What a stranger's request says, made from this visitor's: what of its headers a stranger's has as
 * well, the way browsers write it, and nothing else. Whose request it is stands in there as whoever
 * vouches for it says it, and never as the visitor does. With whole set it is all that a request has
 * when it arrives, for one that the website answers itself.
 */
export function strangersHeaders(from: Headers, as: Stranger, whole = false): Record<string, string> {
    const headers: Record<string, string> = {};
    const known = whole ? [...STRANGERS_TOO, ...TRAVELS_ALONG] : STRANGERS_TOO;
    from.forEach((value, name) => {
        if (known.some(([called, looks]) => called.test(name) && looks.test(value))) {
            headers[name] = value;
        } else if (WHOSE.test(name)) {
            headers[name] = as.address || NOBODYS;
        }
    });
    headers["x-forwarded-for"] = forwardedFrom(from.get("x-forwarded-for"), as.address);
    const agent = from.get("user-agent");
    if (agent !== null) {
        headers["user-agent"] = plainAgent(agent);
    }
    // The proof that goes with the website's own forms goes along with everything: a page is made for the one that is shown.
    const cookies = [preferencesIn(from.get("cookie")), proofCookies(from.get("cookie"))].filter((one) => one !== "").join("; ");
    if (cookies !== "") {
        headers.cookie = cookies;
    }
    if (whole && from.has("x-forwarded-host") && isServersWord(from, as.site)) {
        headers["x-forwarded-host"] = askedName(from, as.site);
    }
    return headers;
}

/** Whether the name in X-Forwarded-Host is a server's word: not where the website was asked by its own name, and another one stands beside it. */
function isServersWord(from: Headers, site: string): boolean {
    const said = from.get("x-forwarded-host") ?? "";
    return NAMED.test(said) && (site === "" || from.get("host") !== site || said === site);
}

/** The name a visitor asks the website by, where it is written like one. */
export function askedName(from: Headers, site = ""): string {
    const said = isServersWord(from, site) ? (from.get("x-forwarded-host") ?? "") : (from.get("host") ?? "");
    return NAMED.test(said) ? said : "";
}

/**
 * The website's own answer to an address as an outsider gets it: no cookie, no sign-in, nothing a form
 * carried, and of a query only what can be no more than it looks like. Returns null when the website
 * could not be asked.
 */
export function outsideAnswer(site: URL, pathname: string, method: "GET" | "HEAD" | "OPTIONS", search: string, as: Stranger, innerToken: string, from: Headers, doFetch: typeof fetch): Promise<Response | null> {
    const headers = strangersHeaders(from, as);
    for (const name of SAID) {
        if (from.has(name)) {
            headers[name] = "1";
        }
    }
    return askOwn<Response>(ownAddress(site, pathname, search), innerToken, doFetch, async (response) => response, { method, headers, host: askedName(from, as.site), timeoutMs: OUTSIDE_TIMEOUT_MS });
}

/** How a type is written that says what is sent, and in which letters. */
const A_TYPE = /^[\w.+-]{1,60}\/[\w.+-]{1,80}(?=;|$)/;

/**
 * Sends the website something as a stranger, and gives its answer. body is what can change nothing: a
 * sign-in that cannot be right (wrongSignIn in held.ts), or nothing much, for an action of Next.js's
 * that there is not, by its name.
 */
export function sentAnswer(site: URL, pathname: string, type: string, body: string, as: Stranger, action: string | undefined, innerToken: string, from: Headers, doFetch: typeof fetch): Promise<Response | null> {
    const headers = strangersHeaders(from, as);
    const written = A_TYPE.exec(type.trim())?.[0];
    if (written !== undefined) {
        headers["content-type"] = written;
    }
    if (action !== undefined) {
        headers["next-action"] = action;
    }
    const [origin, host] = [from.get("origin") ?? "", askedName(from, as.site)];
    if (host !== "" && /^https?:\/\//.test(origin) && origin.replace(/^https?:\/\//, "") === host) {
        // The website's own page says where it is. Many a website turns away a sign-in that does not.
        headers.origin = origin;
    }
    return askOwn<Response>(ownAddress(site, pathname), innerToken, doFetch, async (response) => response, { method: "POST", headers, body, host, timeoutMs: OUTSIDE_TIMEOUT_MS });
}

/** The most of what a sign-in's form carried that is held in memory to be sent on. */
const THROUGH_LIMIT = 64 * 1024;
/** What describes how a request travelled, not what it says: it travels anew from here. */
const TRAVEL = ["host", "content-length", "connection", "keep-alive", "transfer-encoding", "upgrade", "te", "trailer", "expect"];

/**
 * Sends a request on to the website itself, past the plugin, exactly as it came: the same
 * method, address, query, cookies and sign-in, and what the form of a sign-in carried, unread. It
 * goes to the website's own address and nowhere else. Gives the website's answer, or null when the
 * request was not sent or did not get there, in which case it is still whole and can go the usual way.
 */
export async function sendThrough(request: Request, site: URL, innerToken: string, doFetch: typeof fetch): Promise<Response | null> {
    const asked = new URL(request.url);
    const target = ownAddress(site, asked.pathname, asked.search);
    if (target === null) {
        return null;
    }
    const headers = new Headers(request.headers);
    TRAVEL.forEach((name) => headers.delete(name));
    headers.set(INNER_HEADER, innerToken);
    const body = await readBody(request, THROUGH_LIMIT);
    if (body.length === 0 && !["GET", "HEAD"].includes(request.method)) {
        // Nothing was sent, or more than a sign-in is.
        return null;
    }
    try {
        return await doFetch(target.toString(), { method: request.method, headers, body: body.length === 0 ? undefined : new Uint8Array(body), redirect: "manual" });
    } catch {
        return null;
    }
}
