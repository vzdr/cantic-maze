// A shop with real sessions, for everything that has to do with who somebody is signed in as.

import { createMaze, type MazeContext, type MazeOptions, type Pack } from "../src/core.js";
import { ENDPOINT, fakeMaze, ITS_MARK, mazeCalls, OTHER_TRICKS, pack, SITE_KEY, visit, warmed } from "./helpers.js";

export const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
export const TRICKS = [TRICK, ...OTHER_TRICKS];
export const CHROME = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
/** Somebody goes to an address themselves. What a script on a page asks for is told apart from that. */
export const GOES = { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
export const FIREFOX = { ...CHROME, "user-agent": "Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0" };
export const PYTHON = { "user-agent": "python-requests/2.32" };
export const APP = { "user-agent": "ShopApp/4.2 (iOS)" };
export const OFFICE = "203.0.113.77";

let nth = 0;
/** Another address every time. */
export const anywhere = () => `198.${18 + Math.floor(nth / 62_500)}.${Math.floor(nth / 250) % 250}.${1 + (nth++ % 250)}`;
export const random = (bytes: number) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, "a").replace(/\//g, "B").replace(/=/g, "");
export const in64 = (what: unknown) => btoa(JSON.stringify(what)).replace(/=/g, "");
export const jwt = (said: Record<string, unknown>) => `${in64({ alg: "HS256", typ: "JWT" })}.${in64(said)}.${random(32)}`;

export type Headers_ = Record<string, string>;
export interface Answer {
    by: "website" | "plugin";
    status: number;
    text: string;
    /** Name and value of each cookie that it sets, and the whole lines. */
    cookies: string[];
    lines: string[];
}
/** Where somebody comes back to who signed in at somebody else's website, or by a link in a mail. */
export const COMES_BACK_TO = ["/auth/callback", "/saml/acs", "/verify", "/start"];
/** Somebody's browser is sent back by another website, and what a form of that one's is. */
export const SENT_BACK = { "sec-fetch-site": "cross-site", ...GOES };
export const A_FORM = { "content-type": "application/x-www-form-urlencoded" };

export interface Way {
    list?: Partial<Pack>;
    options?: Partial<MazeOptions>;
    /** How the platform tells the plugin what the website answered: by itself, or by having the request sent on through the plugin. */
    isSentThrough?: boolean;
    /** Or not at all. */
    isNeverTold?: boolean;
    /** How long the website takes. */
    takesMs?: number;
    /** What the website says to whoever asks for somebody else's letter. */
    saysNo?: number;
}

/** Whose letters are whose, by their thousands: "/api/letters/1001" is Anna's. */
export const OWNERS = ["", "anna", "ben", "cleo", "dan", "eva", "finn", "gus"];

/**
 * A shop with real sessions. It has one hole on purpose: it asks whether somebody is signed in, and not whose invoice it is. How it hands out what
 * somebody is signed in with is said when they sign in: as a cookie, as a token, as one that says whose it is, or with another one to change it for.
 */
export function shop({ list = {}, options = {}, isSentThrough = false, isNeverTold = false, takesMs = 0, saysNo = 403 }: Way = {}) {
    const clock = { at: Date.now() };
    const sessions = new Map<string, string>();
    const refreshes = new Map<string, string>();
    const guests = new Map<string, string>();
    const letters = new Map<number, "gone">();
    const maze = fakeMaze(pack({ doors: { knows: true }, logins: [], ...list }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const warnings: string[] = [];
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock.at, warn: (text) => void warnings.push(text), ...options }));
    let asked = 0;

    const whoIs = (headers: Headers) => {
        const cookies = (headers.get("cookie") ?? "").split(/;\s*/).map((pair) => pair.slice(pair.indexOf("=") + 1));
        return [(headers.get("authorization") ?? "").replace(/^Bearer /, ""), ...cookies].map((value) => sessions.get(value)).find((one) => one !== undefined);
    };
    const data = (status: number, what: unknown, cookies: string[] = []) => new Response(JSON.stringify(what), { status, headers: [["content-type", "application/json"], ...cookies.map((line) => ["set-cookie", line] as [string, string])] });
    async function website(address: string, method: string, headers: Headers, body: string): Promise<Response> {
        asked++;
        if (takesMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, takesMs));
        }
        const { pathname, searchParams } = new URL(address, "https://shop.acme-store.com");
        const me = whoIs(headers);
        if (COMES_BACK_TO.includes(pathname)) {
            const sent = method === "POST" ? new URLSearchParams(body) : searchParams;
            const who = /^right-(.+@.+)$/.exec(sent.get("code") ?? sent.get("SAMLResponse") ?? sent.get("token") ?? "")?.[1];
            if (who === undefined) {
                return data(400, {});
            }
            const session = random(24);
            sessions.set(session, who);
            // Many a website is one page: whoever comes back to it is sent on to it, without what proved it.
            return new Response(null, { status: 302, headers: [["location", pathname === "/start" ? "/start" : "/account"], ["set-cookie", `sid=${session}; Path=/; HttpOnly`]] });
        }
        if ((pathname === "/api/login" || pathname === "/api/register") && method === "POST") {
            const { email = "", password, as = "cookie" } = JSON.parse(body) as Record<string, string>;
            const who = email.trim().toLowerCase();
            if (password !== `right-${who}` && pathname === "/api/login") {
                return data(401, { error: "Wrong." });
            }
            const session = as === "jwt" ? jwt({ sub: `${who}-1`, iat: Math.floor(clock.at / 1000), exp: Math.floor(clock.at / 1000) + 900 }) : random(24);
            sessions.set(session, who);
            if (as === "refresh") {
                const again = random(24);
                refreshes.set(again, who);
                return data(200, { accessToken: session, refreshToken: again });
            }
            return as === "cookie" ? data(200, { ok: true }, [`sid=${session}; Path=/; HttpOnly`]) : data(200, { token: session });
        }
        if (pathname === "/api/token/refresh" && method === "POST") {
            const who = refreshes.get((JSON.parse(body) as { refreshToken: string }).refreshToken);
            const session = random(24);
            return who === undefined ? data(401, {}) : (sessions.set(session, who), data(200, { accessToken: session }));
        }
        const invoice = /^\/api\/invoices\/(\d+)$/.exec(pathname);
        if (me !== undefined && headers.get("if-none-match") !== null) {
            return new Response(null, { status: 304 });
        }
        if (invoice !== null || pathname === "/api/orders") {
            return me === undefined ? data(401, { error: "Sign in first." }) : Number(invoice?.[1]) >= 9000 ? data(404, {}) : data(200, { number: invoice?.[1], of: me, email: `c${invoice?.[1]}@customers.test.mx` });
        }
        const letter = Number(/^\/api\/(?:teams\/\d+\/)?letters\/(\d+)/.exec(pathname)?.[1]);
        if (letter > 0) {
            const isTheirs = me?.split("@")[0] === OWNERS[Math.floor(letter / 1000)];
            return me === undefined ? data(401, {}) : !isTheirs || letters.get(letter) === "gone" ? data(saysNo, {}) : (method === "DELETE" && letters.set(letter, "gone"), data(200, { number: letter, of: me }));
        }
        if (pathname.startsWith("/api/staff")) {
            return data(me === undefined ? 401 : 403, {});
        }
        // Whoever comes without one is given a number of their own, as many a website does.
        const visited = headers.get("cookie")?.match(/visit=([^;]+)/)?.[1];
        const visit_ = visited ?? random(18);
        guests.set(visit_, "");
        return new Response(`<h1>${pathname}</h1>`, { status: pathname === "/" || pathname === "/pricing" ? 200 : 404, headers: visited === undefined ? [["content-type", "text/html"], ["set-cookie", `visit=${visit_}; Path=/; HttpOnly`]] : [["content-type", "text/html"]] });
    }

    async function ask(from: string, address: string, headers: Headers_ = {}, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<Answer> {
        clock.at += 20;
        const sent = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
        const request = visit(address, { ...(sent === undefined ? {} : { "content-type": "application/json" }), ...headers }, method, sent);
        const later: Promise<unknown>[] = [];
        const itself = () => website(address, method, new Headers(headers), sent ?? "");
        const context: MazeContext = {
            clientIp: from,
            own: async (pathname) => (await website(pathname, "GET", new Headers(), "")).status,
            outside: (pathname) => website(pathname, "GET", new Headers(), ""),
            send: (pathname, type, wrong) => website(pathname, "POST", new Headers({ "content-type": type }), wrong),
            waitUntil: (work) => void later.push(work),
            ...(isNeverTold ? {} : isSentThrough ? { through: itself } : { answers: true }),
        };
        const shown = await plugin.handle(request, context);
        const answer = shown ?? (await itself());
        const text = await answer.text();
        if (!isSentThrough && !isNeverTold && shown === null) {
            const type = answer.headers.get("content-type") ?? "";
            await plugin.lookAt(context)?.(answer.status, type, text);
            await plugin.answered(request, context, answer.status, answer.headers.getSetCookie(), false, type, answer.headers.get("location") ?? "");
        }
        await Promise.all(later);
        const lines = answer.headers.getSetCookie();
        // What comes back through the plugin says of itself that it is the website's answer to this very request.
        const isOwn = answer.status === 200 && text.includes('"of":');
        return { by: shown === null || (isSentThrough && isOwn) ? "website" : "plugin", status: answer.status, text, cookies: lines.map((line) => line.split(";")[0]), lines };
    }
    /** Somebody signs in, and what they show from then on. */
    async function signsIn(from: string, who: string, headers: Headers_ = CHROME, as = "cookie", email = `${who}@mail.test`, at = "/api/login"): Promise<Headers_> {
        const said = await ask(from, at, headers, { email, password: `right-${who}@mail.test`, as });
        const { token, accessToken } = said.text.startsWith("{") ? (JSON.parse(said.text) as Record<string, string>) : {};
        return as === "cookie" ? { cookie: said.cookies.join("; ") } : { authorization: `Bearer ${token ?? accessToken}` };
    }
    const isIn = async (from: string, headers: Headers_) => (await ask(from, "/api/orders", headers)).status === 200;
    /** How many of so many records of other people's somebody gets, one after the other. */
    async function reads(headers: Headers_ | ((n: number) => Promise<Headers_>), from: (n: number) => string = anywhere, many = 40): Promise<number> {
        let count = 0;
        for (let n = 0; n < many; n++) {
            const shown = typeof headers === "function" ? await headers(n) : headers;
            count += (await ask(from(n), `/api/invoices/${3001 + n}`, shown)).text.includes("customers.test.mx") ? 1 : 0;
        }
        return count;
    }
    const hunts = async (headers: Headers_, from: () => string = anywhere) => {
        for (const trick of TRICKS) {
            await ask(from(), trick, headers);
        }
    };
    /** The website is known to turn strangers away there. */
    const opened = async () => {
        await ask(anywhere(), "/api/orders", FIREFOX);
    };
    return { clock, maze, plugin, warnings, sessions, refreshes, ask, signsIn, isIn, reads, hunts, opened, timesAsked: () => asked };
}
export type Shop = ReturnType<typeof shop>;
export const told = (site: Shop) => mazeCalls(site.maze).map((call) => call.body ?? {});
/** The mark in an answer, and "" where there is none. */
export const markOf = ({ lines }: { lines: string[] }) => lines.find((line) => ITS_MARK.test(line))?.split(";")[0] ?? "";
