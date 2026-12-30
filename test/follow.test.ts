// Whoever is held is held by what they are signed in with, wherever they come from. And nobody is held for somebody else: not for the address and the
// browser that they share with them, not for what a page had their browser ask for, and not for what a thief did with their password.

import { afterEach, describe, expect, it, vi } from "vitest";

import { createMaze, HOLD_COUNTED_MS, HOLD_MS, HOLD_PERSON_MS, type MazeContext, type MazeOptions, type Pack } from "../src/core.js";
import { ENDPOINT, fakeMaze, ITS_MARK, mazeCalls, OTHER_TRICKS, pack, SITE_KEY, visit, warmed, within } from "./helpers.js";

const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
const TRICKS = [TRICK, ...OTHER_TRICKS];
const CHROME = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
/** Somebody goes to an address themselves. What a script on a page asks for is told apart from that. */
const GOES = { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const FIREFOX = { ...CHROME, "user-agent": "Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0" };
const PYTHON = { "user-agent": "python-requests/2.32" };
const APP = { "user-agent": "ShopApp/4.2 (iOS)" };
const OFFICE = "203.0.113.77";

let nth = 0;
/** Another address every time. */
const anywhere = () => `198.${18 + Math.floor(nth / 62_500)}.${Math.floor(nth / 250) % 250}.${1 + (nth++ % 250)}`;
const random = (bytes: number) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, "a").replace(/\//g, "B").replace(/=/g, "");
const in64 = (what: unknown) => btoa(JSON.stringify(what)).replace(/=/g, "");
const jwt = (said: Record<string, unknown>) => `${in64({ alg: "HS256", typ: "JWT" })}.${in64(said)}.${random(32)}`;

type Headers_ = Record<string, string>;
interface Answer {
    by: "website" | "plugin";
    status: number;
    text: string;
    /** Name and value of each cookie that it sets, and the whole lines. */
    cookies: string[];
    lines: string[];
}
/** Where somebody comes back to who signed in at somebody else's website, or by a link in a mail. */
const COMES_BACK_TO = ["/auth/callback", "/saml/acs", "/verify", "/start"];
/** Somebody's browser is sent back by another website, and what a form of that one's is. */
const SENT_BACK = { "sec-fetch-site": "cross-site", ...GOES };
const A_FORM = { "content-type": "application/x-www-form-urlencoded" };

interface Way {
    list?: Partial<Pack>;
    options?: Partial<MazeOptions>;
    /** How the platform tells the plugin what the website answered: by itself, or by having the request sent on through the plugin. */
    isSentThrough?: boolean;
    /** Or not at all. */
    isNeverTold?: boolean;
    /** How long the website takes. */
    takesMs?: number;
}

/**
 * A shop with real sessions. It has one hole on purpose: it asks whether somebody is signed in, and not whose invoice it is. How it hands out what
 * somebody is signed in with is said when they sign in: as a cookie, as a token, as one that says whose it is, or with another one to change it for.
 */
function shop({ list = {}, options = {}, isSentThrough = false, isNeverTold = false, takesMs = 0 }: Way = {}) {
    const clock = { at: Date.now() };
    const sessions = new Map<string, string>();
    const refreshes = new Map<string, string>();
    const guests = new Map<string, string>();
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
        if (pathname === "/api/login" && method === "POST") {
            const { email = "", password, as = "cookie" } = JSON.parse(body) as Record<string, string>;
            const who = email.trim().toLowerCase();
            if (password !== `right-${who}`) {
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
        if (pathname.startsWith("/api/staff")) {
            return data(me === undefined ? 401 : 403, {});
        }
        // Whoever comes without one is given a number of their own, as many a website does.
        const visited = headers.get("cookie")?.match(/visit=([^;]+)/)?.[1];
        const visit_ = visited ?? random(18);
        guests.set(visit_, "");
        return new Response(`<h1>${pathname}</h1>`, { status: pathname === "/" || pathname === "/pricing" ? 200 : 404, headers: visited === undefined ? [["content-type", "text/html"], ["set-cookie", `visit=${visit_}; Path=/; HttpOnly`]] : [["content-type", "text/html"]] });
    }

    async function ask(from: string, address: string, headers: Headers_ = {}, body?: unknown): Promise<Answer> {
        clock.at += 20;
        const method = body === undefined ? "GET" : "POST";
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
    async function signsIn(from: string, who: string, headers: Headers_ = CHROME, as = "cookie", email = `${who}@mail.test`): Promise<Headers_> {
        const said = await ask(from, "/api/login", headers, { email, password: `right-${who}@mail.test`, as });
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
type Shop = ReturnType<typeof shop>;
const told = (site: Shop) => mazeCalls(site.maze).map((call) => call.body ?? {});
/** The mark in an answer, and "" where there is none. */
const markOf = ({ lines }: { lines: string[] }) => lines.find((line) => ITS_MARK.test(line))?.split(";")[0] ?? "";

afterEach(() => vi.useRealTimers());

const WAYS: [name: string, way: Way][] = [
    ["where the platform says how the website answered", {}],
    ["where requests are sent on through the plugin", { isSentThrough: true }],
];

describe.each(WAYS)("something that was caught, %s", (_, way) => {
    it.each(["cookie", "token", "jwt"])("is known by what it is signed in with, from any address and by any name (%s)", async (as) => {
        const site = shop(way);
        await site.opened();
        const eve = await site.signsIn(anywhere(), "eve", PYTHON, as);
        expect(await site.isIn(anywhere(), { ...PYTHON, ...eve })).toBe(true);
        // The website knows the sign-in: one word that looks like a trick may be a customer's of theirs. Three are its own, wherever each of them came from.
        for (const [nth, trick] of TRICKS.entries()) {
            expect((await site.ask(anywhere(), trick, { ...PYTHON, ...eve })).by).toBe("plugin");
            // Where not every answer is seen the sign-in may not be known yet: then the first is enough.
            if (nth === 2 || way.isSentThrough !== true) {
                expect(await site.isIn(anywhere(), { ...PYTHON, ...eve }), `after ${nth + 1}`).toBe(nth < 2);
            }
        }
        expect(await site.reads({ ...PYTHON, ...eve })).toBe(0);
        for (const name of [PYTHON, APP, CHROME, FIREFOX, { "user-agent": "curl/8.7" }]) {
            expect(await site.isIn(anywhere(), { ...name, ...eve }), name["user-agent"]).toBe(false);
        }
        // For as long as it is held today, and no longer.
        site.clock.at += HOLD_MS + 1000;
        expect(await site.isIn(anywhere(), { ...PYTHON, ...eve })).toBe(true);
    });

    it("holds nobody else who comes by the addresses that it went through", async () => {
        const site = shop(way);
        await site.opened();
        const eve = await site.signsIn(anywhere(), "eve", PYTHON);
        await site.hunts({ ...PYTHON, ...eve });
        const homes = Array.from({ length: 5 }, anywhere);
        for (const home of homes) {
            expect(await site.isIn(home, { ...PYTHON, ...eve })).toBe(false);
            // It goes on hunting there, too.
            await site.ask(home, TRICK, { ...PYTHON, ...eve });
        }
        for (const home of homes) {
            expect((await site.ask(home, "/pricing", PYTHON)).by, "the same program there, that shows nothing").toBe("website");
        }
    });

    it("is somebody new once it has signed in again, or has its token changed for another: nobody can tell that from whoever has the same account", async () => {
        const site = shop(way);
        await site.opened();
        const said = JSON.parse((await site.ask(anywhere(), "/api/login", APP, { email: "eve@mail.test", password: "right-eve@mail.test", as: "refresh" })).text) as Record<string, string>;
        const eve = { ...APP, authorization: `Bearer ${said.accessToken}` };
        await site.hunts(eve);
        expect(await site.isIn(anywhere(), eve)).toBe(false);
        const { accessToken } = JSON.parse((await site.ask(anywhere(), "/api/token/refresh", APP, { refreshToken: said.refreshToken })).text) as Record<string, string>;
        for (const anew of [{ authorization: `Bearer ${accessToken}` }, await site.signsIn(anywhere(), "eve", APP, "token")]) {
            expect(await site.isIn(anywhere(), { ...APP, ...anew })).toBe(true);
            await site.hunts({ ...APP, ...anew });
            expect(await site.isIn(anywhere(), { ...APP, ...anew }), "what it does then is held against it as ever").toBe(/^Bearer \S+$/.test(anew.authorization ?? "") && anew.authorization === `Bearer ${accessToken}`);
        }
    });
});

// Where requests are only sent on through the plugin it does not see how the website answers a browser: nobody in one is kept waiting for that. There all is as it was.
describe("a browser that something was done with", () => {
    it("is known by what it is signed in with, once three things there were its own", async () => {
        const site = shop();
        await site.opened();
        const eve = await site.signsIn(OFFICE, "eve", CHROME);
        await site.ask(OFFICE, TRICKS[0], { ...CHROME, ...eve });
        await site.ask(anywhere(), TRICKS[1], { ...CHROME, ...eve });
        expect(await site.isIn(anywhere(), { ...CHROME, ...eve }), "two may be somebody's message").toBe(true);
        await site.ask(anywhere(), TRICKS[2], { ...CHROME, ...eve });
        expect(await site.reads({ ...FIREFOX, ...eve })).toBe(0);
        site.clock.at += HOLD_PERSON_MS + 1000;
        expect(await site.isIn(anywhere(), { ...CHROME, ...eve })).toBe(true);
    });

    it("is known by the mark that it is given and by its sign-in, for the hour that a person is held", async () => {
        const site = shop();
        await site.opened();
        const eve: Headers_ = { ...CHROME, ...(await site.signsIn(OFFICE, "eve", CHROME)) };
        // Before that: whoever signs in after a mark was given may be the next one at that computer, and is let in.
        const other = await site.signsIn(anywhere(), "ben", FIREFOX);
        await site.hunts(eve, () => OFFICE);
        const mark = markOf(await site.ask(OFFICE, "/pricing?x=1", eve));
        expect(mark).not.toBe("");
        site.clock.at += HOLD_PERSON_MS - 60_000;
        expect(await site.isIn(anywhere(), { ...CHROME, cookie: `${other.cookie}; ${mark}` })).toBe(false);
        expect(await site.isIn(anywhere(), { ...CHROME, ...other }), "without it").toBe(true);
        site.clock.at += 61_000;
        for (const cookie of [eve.cookie, other.cookie]) {
            expect(await site.isIn(anywhere(), { ...CHROME, cookie: `${cookie}; ${mark}` }), "whoever sits at that computer next did nothing").toBe(true);
        }
        // A program that goes on with what was in that browser is no person.
        expect(await site.isIn(anywhere(), { ...PYTHON, cookie: `${eve.cookie}; ${mark}` })).toBe(false);
        site.clock.at += HOLD_MS;
        expect(await site.isIn(anywhere(), { ...PYTHON, cookie: `${eve.cookie}; ${mark}` })).toBe(true);
    });
});

describe.each(WAYS)("records of other people's that a program is given, %s", (_, way) => {
    it.each(["cookie", "token", "jwt"])("are ten, from however many addresses (%s)", async (as) => {
        const site = shop(way);
        await site.opened();
        const eve = await site.signsIn(anywhere(), "eve", PYTHON, as);
        expect(await site.reads({ ...PYTHON, ...eve })).toBe(10);
    });

    it.each(["cookie", "token", "jwt"])("are ten again, once the hour is over that it is held for that (%s)", async (as) => {
        const site = shop(way);
        await site.opened();
        const eve = await site.signsIn(anywhere(), "eve", PYTHON, as);
        expect(await site.reads({ ...PYTHON, ...eve })).toBe(10);
        // It is held for that as long as for anything else that adds up, and then begins anew: at an address that is on guard since then, where a third as many are enough.
        site.clock.at += HOLD_COUNTED_MS + 1000;
        expect(await site.reads({ ...PYTHON, ...eve })).toBe(4);
    });

    it("are not counted for one that says nothing of a person's own: a shop's tills and a front end are written in the same", async () => {
        const site = shop(way);
        await site.opened();
        for (const name of ["axios/1.7", "undici", "node", "Java/21", "Go-http-client/2.0", "GuzzleHttp/7", ""]) {
            const front = { "user-agent": name };
            expect(await site.reads({ ...front, ...(await site.signsIn(OFFICE, "ana", front)) }, () => OFFICE), name).toBe(40);
        }
        for (const name of ["curl/8.7", "Wget/1.24", "python-httpx/0.27", "HTTPie/3.2", "PowerShell/7.4"]) {
            const tool = { "user-agent": name };
            expect(await site.reads({ ...tool, ...(await site.signsIn(anywhere(), "eve", tool)) }), name).toBeLessThan(11);
        }
    });

    it("are ten where the password was typed in a browser somewhere else", async () => {
        const site = shop(way);
        await site.opened();
        const eve = await site.signsIn(OFFICE, "eve", CHROME);
        expect(await site.reads({ ...PYTHON, ...eve })).toBe(way.isSentThrough === true ? 40 : 10);
    });

    it("are different ones, and only those that it was handed", async () => {
        const site = shop();
        await site.opened();
        const ana = { ...PYTHON, ...(await site.signsIn(anywhere(), "ana", PYTHON)) };
        for (let time = 0; time < 30; time++) {
            expect((await site.ask(anywhere(), "/api/invoices/3001", ana)).status, "her own, once more").toBe(200);
            expect((await site.ask(anywhere(), `/api/invoices/${4001 + time}`, { ...ana, "if-none-match": '"1"' })).status, "nothing new in it").toBe(304);
        }
        for (let one = 0; one < 9; one++) {
            expect((await site.ask(anywhere(), `/api/invoices/${3001 + one}`, ana)).status).toBe(200);
        }
    });

    it("say nothing against whoever else is signed in to the same account, in a browser, with an app or with a script of their own", async () => {
        const site = shop(way);
        await site.opened();
        const [home, phone, box] = [anywhere(), anywhere(), anywhere()];
        const signedIn: [string, Headers_][] = [];
        for (const [from, headers] of [[home, CHROME], [phone, APP], [box, PYTHON]] as [string, Headers_][]) {
            signedIn.push([from, { ...headers, ...(await site.signsIn(from, "ana", headers)) }]);
        }
        const thief = { ...PYTHON, ...(await site.signsIn(anywhere(), "ana", PYTHON)) };
        expect(await site.reads(thief)).toBe(10);
        await site.hunts(thief);
        for (const [from, headers] of signedIn) {
            expect(await site.isIn(from, headers), headers["user-agent"]).toBe(true);
            expect(await site.isIn(from, { ...headers, ...(await site.signsIn(from, "ana", headers)) }), `${headers["user-agent"]}, signed in anew`).toBe(true);
        }
        // Her own session, read out of her browser by a script of hers: the script is stopped, and she is not.
        const other = shop(way);
        await other.opened();
        const hers = await other.signsIn(home, "ana", CHROME);
        await other.signsIn(home, "ana", PYTHON);
        await other.reads({ ...PYTHON, ...hers }, () => home);
        expect(await other.isIn(home, { ...CHROME, ...hers })).toBe(true);
    });
});

describe("a hundred requests at the same moment", () => {
    it.each(WAYS)("get no more than one after the other would, %s", async (_, way) => {
        const site = shop({ ...way, takesMs: 15 });
        await site.opened();
        const eve = { ...PYTHON, ...(await site.signsIn(anywhere(), "eve", PYTHON)) };
        const all = await Promise.all(Array.from({ length: 100 }, (_, n) => site.ask(anywhere(), `/api/invoices/${3001 + n}`, eve)));
        expect(all.filter(({ text }) => text.includes("customers.test.mx"))).toHaveLength(10);
        expect(all.every(({ status }) => status === 200 || status === 401)).toBe(true);
    });

    it("wait for nobody else, and nobody else waits", async () => {
        const site = shop({ takesMs: 40 });
        await site.opened();
        const [eve, ana, max] = [{ ...PYTHON, ...(await site.signsIn(anywhere(), "eve", PYTHON)) }, { ...CHROME, ...(await site.signsIn(anywhere(), "ana", CHROME)) }, { ...PYTHON, ...(await site.signsIn(anywhere(), "max", PYTHON)) }];
        const burst = Array.from({ length: 30 }, (_, n) => site.ask(anywhere(), `/api/invoices/${3001 + n}`, eve));
        const timed = async (headers: Headers_, address: string) => {
            const began = performance.now();
            const { status } = await site.ask(anywhere(), address, headers);
            return [status, performance.now() - began] as const;
        };
        for (const [headers, address] of [[ana, "/api/invoices/3100"], [max, "/api/invoices/3101"], [CHROME, "/pricing"]] as [Headers_, string][]) {
            const [status, took] = await timed(headers, address);
            expect(status, address).toBe(200);
            expect(took, address).toBeLessThan(within(70));
        }
        await Promise.all(burst);
    });

    it("of which many bring nothing new do not wait for each other", async () => {
        const site = shop({ takesMs: 40 });
        await site.opened();
        const eve = { ...PYTHON, ...(await site.signsIn(anywhere(), "eve", PYTHON)) };
        // Twelve that she has already: more than ten are on their way for a moment, and then there is nothing to wait for.
        const began = performance.now();
        const all = await Promise.all(Array.from({ length: 12 }, (_, n) => site.ask(OFFICE, `/api/invoices/${3001 + n}`, { ...eve, "if-none-match": '"1"' })));
        expect(all.map(({ status }) => status)).toEqual(Array.from({ length: 12 }, () => 304));
        expect(performance.now() - began).toBeLessThan(within(160));
        // Some that are not there leave room for others.
        const mixed = await Promise.all(Array.from({ length: 14 }, (_, n) => site.ask(OFFICE, `/api/invoices/${n < 6 ? 9000 + n : 3001 + n}`, eve)));
        expect(mixed.map(({ status }) => status)).toEqual(Array.from({ length: 14 }, (_, n) => (n < 6 ? 404 : 200)));
    });

    it("are not held up for good where the website never answers one", async () => {
        const site = shop();
        await site.opened();
        const eve = { ...PYTHON, ...(await site.signsIn(anywhere(), "eve", PYTHON)) };
        vi.useFakeTimers({ toFake: ["setTimeout"] });
        const context = (): MazeContext => ({ clientIp: anywhere(), answers: true, own: async () => 200, outside: async () => new Response("") });
        // Ten that somebody never waited for.
        for (let n = 0; n < 10; n++) {
            expect(await site.plugin.handle(visit(`/api/invoices/${3001 + n}`, eve), context())).toBeNull();
        }
        let isThere = false;
        const next = site.plugin.handle(visit("/api/invoices/3020", eve), context()).then((answer) => ((isThere = true), answer));
        await vi.advanceTimersByTimeAsync(5000);
        expect(isThere).toBe(false);
        await vi.advanceTimersByTimeAsync(6000);
        expect(isThere).toBe(true);
        expect(await next).toBeNull();
    });
});

describe("somebody who has the same browser at the same address", () => {
    /** A customer who has been here, and somebody beside them who is caught. */
    async function office(as = "cookie") {
        const site = shop();
        await site.opened();
        const ana = { ...CHROME, ...(await site.signsIn(OFFICE, "ana", CHROME, as)) };
        expect(await site.isIn(OFFICE, ana)).toBe(true);
        const eve = { ...CHROME, ...(await site.signsIn(OFFICE, "eve", CHROME, as)) };
        return { site, ana, eve };
    }

    it.each(["cookie", "token", "jwt"])("stays signed in, and whoever was caught is not (%s)", async (as) => {
        const { site, ana, eve } = await office(as);
        await site.hunts(eve, () => OFFICE);
        expect(await site.isIn(OFFICE, ana)).toBe(true);
        expect((await site.ask(OFFICE, "/api/invoices/3001", ana)).status).toBe(200);
        expect(await site.isIn(OFFICE, eve)).toBe(false);
        // Nor is Ana marked, or known again by anything of hers, all day.
        expect(markOf(await site.ask(OFFICE, "/pricing?x=1", ana))).toBe("");
        for (let hour = 0; hour < 30; hour++) {
            site.clock.at += 60 * 60_000;
            expect(await site.isIn(hour % 2 === 0 ? OFFICE : anywhere(), ana), `${hour + 1} hours later`).toBe(true);
        }
    });

    it("is somebody else only by a sign-in: whoever is not signed in there may be the one who was caught, and has thrown it away", async () => {
        const { site, eve } = await office();
        await site.hunts(eve, () => OFFICE);
        expect((await site.ask(OFFICE, "/pricing?x=1", CHROME)).by).toBe("plugin");
        expect((await site.ask(OFFICE, "/api/contact", CHROME, { text: "Hello" })).by).toBe("plugin");
        // What nobody can say of whose it is says nothing for anybody.
        site.sessions.set("n3wN3wn3wN3wn3wN3wn3wN3wn3w", "somebody new");
        for (const cookie of ["sid=n3wN3wn3wN3wn3wN3wn3wN3wn3w", "sid=short"]) {
            expect(await site.isIn(OFFICE, { ...CHROME, cookie })).toBe(false);
        }
    });

    it("is not somebody else who shows what was shown with any of the three things", async () => {
        const { site, ana, eve } = await office();
        // One thing with each: whoever has both was both.
        await site.ask(OFFICE, TRICKS[0], ana);
        await site.ask(OFFICE, TRICKS[1], eve);
        await site.ask(OFFICE, TRICKS[2], eve);
        expect(await site.isIn(OFFICE, ana)).toBe(false);
        expect(await site.isIn(OFFICE, eve)).toBe(false);
    });

    it("lets everybody go who has it there, where that is only for what the website refused them, as ever", async () => {
        const { site, ana, eve } = await office();
        /** Somebody follows a list of links that lead nowhere. */
        const looks = async (round: number) => {
            for (let nth = 0; nth < 45; nth++) {
                site.clock.at += 1000;
                await site.ask(OFFICE, `/list/page-${String.fromCharCode(97 + (nth % 26))}${nth > 25 ? "x" : ""}-${"abcdefgh"[round]}-gone`, { ...eve, ...GOES });
            }
        };
        await looks(0);
        expect(await site.isIn(OFFICE, eve)).toBe(false);
        expect(await site.isIn(OFFICE, ana)).toBe(true);
        expect(await site.isIn(OFFICE, eve), "Ana has come by since").toBe(true);
        // That is not without end.
        const goesOn: boolean[] = [];
        for (let round = 1; round < 8; round++) {
            await looks(round);
            site.clock.at += 11_000;
            await site.isIn(OFFICE, ana);
            goesOn.push(await site.isIn(OFFICE, eve));
        }
        expect(goesOn.slice(0, 3)).toEqual([true, true, true]);
        expect(goesOn.slice(-1)).toEqual([false]);
        expect(await site.isIn(OFFICE, ana), "and Ana is let off all the same").toBe(true);
    });

    it("lets nobody go who did something", async () => {
        const { site, ana, eve } = await office();
        await site.hunts(eve, () => OFFICE);
        for (let nth = 0; nth < 5; nth++) {
            expect(await site.isIn(OFFICE, ana)).toBe(true);
            expect(await site.isIn(OFFICE, eve)).toBe(false);
            expect((await site.ask(OFFICE, "/pricing", CHROME)).by, "nor whoever shows nothing").toBe("plugin");
        }
    });

    it("is let off for good, though the other one goes on and on", async () => {
        const { site, ana, eve } = await office();
        for (let round = 0; round < 6; round++) {
            await site.hunts(eve, () => OFFICE);
            await site.hunts(CHROME, () => OFFICE);
            expect(await site.isIn(OFFICE, ana)).toBe(true);
            site.clock.at += 8 * 60_000;
        }
    });
});

// Internet Explorer, that many a company has Edge open its own pages with, and tablets that get no newer version say nothing of what they are doing.
describe.each([
    ["Internet Explorer", "Mozilla/5.0 (Windows NT 10.0; WOW64; Trident/7.0; rv:11.0) like Gecko"],
    ["an old iPad", "Mozilla/5.0 (iPad; CPU OS 12_5_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1"],
])("an office where everybody has %s", (_, name) => {
    const OLD = { "user-agent": name, "accept-language": "en-GB" };

    it("goes on, and whoever hunts there is out, by what each of them is signed in with", async () => {
        const site = shop();
        await site.opened();
        const ana = { ...OLD, ...(await site.signsIn(OFFICE, "ana", OLD)) };
        const eve = { ...OLD, ...(await site.signsIn(OFFICE, "eve", OLD)) };
        // Signed in since yesterday, or by their company's login: the plugin has not seen it, and only that the website takes it.
        const ben = { ...OLD, cookie: `sid=${random(24)}` };
        site.sessions.set(ben.cookie.slice(4), "ben@mail.test");
        expect([await site.isIn(OFFICE, ana), await site.isIn(OFFICE, ben)]).toEqual([true, true]);
        await site.hunts(eve, () => OFFICE);
        for (let nth = 0; nth < 4; nth++) {
            expect(await site.isIn(OFFICE, ana)).toBe(true);
            expect(await site.isIn(OFFICE, ben)).toBe(true);
            expect(await site.isIn(OFFICE, eve)).toBe(false);
            expect((await site.ask(OFFICE, "/pricing?x=1", OLD)).by, "whoever shows nothing").toBe("plugin");
            site.clock.at += 10 * 60_000;
        }
    });
});

describe("an office where the website refused somebody too often", () => {
    const PARTS = [..."abcdefghijklmnopqrst"].map((letter) => `/api/${letter.repeat(3)}-part`);
    /** One of them has an old app that asks for what is gone. */
    async function refused(shows: Headers_ = {}) {
        const site = shop({ list: { lets: true } });
        await site.opened();
        for (const address of PARTS) {
            await site.ask(OFFICE, address, { ...CHROME, ...shows });
        }
        expect((await site.ask(OFFICE, "/pricing?x=1", CHROME)).by).toBe("plugin");
        return site;
    }

    it.each([
        ["a password", CHROME, "/api/login", { email: "ana@mail.test", password: "right-ana@mail.test" }],
        ["a code in the address", { ...CHROME, ...SENT_BACK }, "/auth/callback?code=right-ana@mail.test"],
        ["a form that their company's website sends", { ...CHROME, ...SENT_BACK, ...A_FORM }, "/saml/acs", "SAMLResponse=right-ana%40mail.test"],
        ["a link in a mail", { ...CHROME, ...GOES, "sec-fetch-site": "none" }, "/verify?token=right-ana@mail.test"],
        ["a code at a page of any name", { ...CHROME, ...SENT_BACK }, "/start?code=right-ana@mail.test&state=Wd3Yb8Nc"],
    ] as [string, Headers_, string, unknown?][])("is let go by the first who signs in there, with %s", async (_, headers, path, body) => {
        const site = await refused();
        const answer = await site.ask(OFFICE, path, headers, body);
        const ana = { ...CHROME, cookie: answer.cookies.filter((pair) => pair.startsWith("sid=")).join() };
        expect(await site.isIn(OFFICE, ana)).toBe(true);
        expect((await site.ask(OFFICE, "/pricing?x=1", CHROME)).by, "nobody else is held either").toBe("website");
        const calls = told(site);
        const [held, letIn] = [calls.find(({ held }) => held === true), calls.filter((call) => call.letIn === true)];
        expect(letIn.map(({ visitor }) => visitor), "the service hears of it by the name that it was told").toEqual([held?.visitor]);
    });

    it("is not let go by something made up", async () => {
        const site = await refused();
        for (const [path, headers, body] of [["/auth/callback?code=aaaaaaaaaaaa", SENT_BACK], ["/verify?token=aaaaaaaaaaaa", GOES], ["/saml/acs", { ...SENT_BACK, ...A_FORM }, "SAMLResponse=aaaaaaaaaaaa"]] as [string, Headers_, string?][]) {
            await site.ask(OFFICE, path, { ...CHROME, ...headers }, body);
            expect((await site.ask(OFFICE, "/pricing?x=1", CHROME)).by, path).toBe("plugin");
        }
        expect(told(site).some(({ letIn }) => letIn === true)).toBe(false);
    });

    it("is let go three times an hour by that, and no more: whoever has an account could go on looking for ever", async () => {
        const site = await refused();
        const isLetGo: boolean[] = [];
        for (let round = 0; round < 6; round++) {
            await site.signsIn(OFFICE, "eve", CHROME);
            isLetGo.push((await site.ask(OFFICE, "/pricing?x=1", CHROME)).by === "website");
            for (const address of PARTS) {
                await site.ask(OFFICE, `${address}-${"abcdef"[round]}`, CHROME);
            }
        }
        expect(isLetGo).toEqual([true, true, true, false, false, false]);
    });

    it("tells people apart who are signed in by Cloudflare Access, and have nothing of the website's own", async () => {
        const [ana, eve] = ["ana", "eve"].map((who) => ({ "cf-access-jwt-assertion": jwt({ sub: who }) }));
        const site = await refused(eve);
        // The website itself goes by what Access says of them.
        site.sessions.set("by-access", "ana@mail.test");
        const asks = async (shows: Headers_) => (await site.ask(OFFICE, "/api/orders", { ...CHROME, ...shows })).by;
        expect(await asks(eve)).toBe("plugin");
        expect(await asks(ana)).toBe("website");
    });
});

describe.each(WAYS)("a colleague of whoever was caught, with the very same browser at the same address, %s", (_, way) => {
    const right = (who: string) => ({ email: `${who}@mail.test`, password: `right-${who}@mail.test` });
    const wrong = (who: string) => ({ email: `${who}@mail.test`, password: "mistyped" });
    const session = ({ cookies }: Answer) => cookies.filter((pair) => pair.startsWith("sid=")).join();
    const caught = async () => {
        const site = shop(way);
        await site.opened();
        const eve: Headers_ = { ...CHROME, ...(await site.signsIn(OFFICE, "eve", CHROME)) };
        await site.hunts(eve, () => OFFICE);
        expect(await site.isIn(OFFICE, eve)).toBe(false);
        return { site, eve };
    };

    it("may sign in for the first time, and is somebody else from then on", async () => {
        const { site, eve } = await caught();
        expect((await site.ask(OFFICE, "/api/login", CHROME, wrong("luis"))).status, "as anybody is told").toBe(401);
        expect((await site.ask(OFFICE, "/api/orders", CHROME)).by).toBe("plugin");
        const luis = { ...CHROME, cookie: session(await site.ask(OFFICE, "/api/login", CHROME, right("luis"))) };
        for (let nth = 0; nth < 4; nth++) {
            site.clock.at += 10 * 60_000;
            expect(await site.isIn(OFFICE, luis)).toBe(true);
            expect((await site.ask(OFFICE, "/api/contact", luis, { text: "Hello" })).by).toBe("website");
            expect(markOf(await site.ask(OFFICE, "/pricing?x=1", luis))).toBe("");
        }
        // Everybody else there stays held, and so does whoever was caught.
        expect((await site.ask(OFFICE, "/pricing", CHROME)).by).toBe("plugin");
        expect(await site.isIn(OFFICE, eve)).toBe(false);
        expect(await site.isIn(anywhere(), luis), "at home, too").toBe(true);
    });

    it("is somebody else as well who signed in at home in the meantime", async () => {
        const { site } = await caught();
        const luis = await site.signsIn(anywhere(), "luis", APP);
        expect(await site.isIn(OFFICE, { ...CHROME, ...luis })).toBe(true);
    });

    it("has three tries an hour, all of those together who may be a colleague", async () => {
        const { site } = await caught();
        const answers: Answer[] = [];
        for (let nth = 0; nth < 8; nth++) {
            answers.push(await site.ask(OFFICE, "/api/login", CHROME, nth < 5 ? wrong(`somebody-${nth}`) : right("luis")));
        }
        expect(answers.map(({ status }) => status), "it is told the same as ever").toEqual(Array(8).fill(401));
        expect(answers.map((answer) => session(answer)).join("")).toBe("");
        site.clock.at += 60 * 60_000 + 1000;
        expect(session(await site.ask(OFFICE, "/api/login", CHROME, right("luis")))).not.toBe("");
    });

    it("may be one of twenty, who sign in one after the other", async () => {
        const { site, eve } = await caught();
        for (let nth = 0; nth < 20; nth++) {
            site.clock.at += 60_000;
            // Every third of them mistypes it first.
            if (nth % 3 === 0) {
                expect((await site.ask(OFFICE, "/api/login", CHROME, wrong(`p${nth}`))).status).toBe(401);
            }
            const one = { ...CHROME, cookie: session(await site.ask(OFFICE, "/api/login", CHROME, right(`p${nth}`))) };
            expect(await site.isIn(OFFICE, one), `number ${nth + 1}`).toBe(true);
        }
        expect(await site.isIn(OFFICE, eve)).toBe(false);
    });

    it("may sign in with a form on another website of theirs", async () => {
        const { site, eve } = await caught();
        const luis = { ...CHROME, cookie: session(await site.ask(OFFICE, "/api/login", { ...CHROME, ...SENT_BACK }, right("luis"))) };
        expect(await site.isIn(OFFICE, luis)).toBe(true);
        expect(await site.isIn(OFFICE, eve)).toBe(false);
    });

    it.each([
        ["a code in the address", (who: string) => [`/auth/callback?code=right-${who}@mail.test&state=x`]],
        ["a form that their company's website sends", (who: string) => ["/saml/acs", `SAMLResponse=${encodeURIComponent(`right-${who}@mail.test`)}`]],
        ["a link in a mail", (who: string) => [`/verify?token=right-${who}@mail.test`]],
        ["a code at a page of any name", (who: string) => [`/start?code=right-${who}@mail.test&state=Wd3Yb8Nc`]],
    ] as [string, (who: string) => [string, string?]][])("may come back from signing in elsewhere, where the owner named the login: with %s", async (_, comes) => {
        const site = shop({ ...way, options: { loginCookies: ["sid"] } });
        await site.opened();
        const eve: Headers_ = { ...CHROME, ...(await site.signsIn(OFFICE, "eve", CHROME)) };
        await site.hunts(eve, () => OFFICE);
        const goes = async (who: string, shows: Headers_ = {}) => {
            const [path, body] = comes(who);
            return session(await site.ask(OFFICE, path, { ...CHROME, ...SENT_BACK, ...(body === undefined ? {} : A_FORM), ...shows }, body));
        };
        for (const who of ["luis", "ana", "ben", "cleo", "dora"]) {
            expect(await site.isIn(OFFICE, { ...CHROME, cookie: await goes(who) }), who).toBe(true);
        }
        expect(await site.isIn(OFFICE, eve)).toBe(false);
        expect(await goes("eve", { cookie: eve.cookie }), "with what was shown then").toBe("");
        // Where nobody named it, nobody could tell whose the next page is: so they are not sent there either, back and forth.
        const { site: other } = await caught();
        const [path, body] = comes("luis");
        expect((await other.ask(OFFICE, path, { ...CHROME, ...SENT_BACK, ...(body === undefined ? {} : A_FORM) }, body)).by).toBe("plugin");
    });

    it("has none where somebody guessed passwords", async () => {
        const site = shop(way);
        await site.opened();
        for (let nth = 0; nth < 40; nth++) {
            await site.ask(OFFICE, "/api/login", CHROME, { ...wrong("luis"), password: `guess-${nth}` });
        }
        const before = site.timesAsked();
        expect(session(await site.ask(OFFICE, "/api/login", CHROME, right("luis")))).toBe("");
        expect(site.timesAsked() - before, "the website is only asked what it says to a wrong one").toBeLessThan(2);
        // Nor where that comes on top of what somebody is held for.
        const { site: other } = await caught();
        for (let nth = 0; nth < 40; nth++) {
            await other.ask(OFFICE, "/api/login", { ...CHROME, "user-agent": `${CHROME["user-agent"]} v${nth % 2}` }, { ...wrong("luis"), password: `guess-${nth}` });
        }
        expect(session(await other.ask(OFFICE, "/api/login", CHROME, right("luis"))), "it was not done by this browser").not.toBe("");
        // And whoever guesses first and hunts then has no try more by that, once those of the first hour are over.
        site.clock.at += 50 * 60_000;
        await site.hunts(CHROME, () => OFFICE);
        site.clock.at += 15 * 60_000;
        const asked = site.timesAsked();
        expect(session(await site.ask(OFFICE, "/api/login", CHROME, right("luis")))).toBe("");
        expect(site.timesAsked() - asked).toBe(0);
    });

    it("has none once somebody who was let in did it again, however many tries are left", async () => {
        const { site } = await caught();
        const again = { ...CHROME, cookie: session(await site.ask(OFFICE, "/api/login", CHROME, right("eve"))) };
        expect(await site.isIn(OFFICE, again)).toBe(true);
        await site.hunts(again, () => OFFICE);
        expect(await site.isIn(OFFICE, again)).toBe(false);
        expect(session(await site.ask(OFFICE, "/api/login", CHROME, right("luis")))).toBe("");
        // For as long as the browser is held there, and no longer.
        site.clock.at += HOLD_PERSON_MS + 1000;
        expect(session(await site.ask(OFFICE, "/api/login", CHROME, right("luis")))).not.toBe("");
    });

    it("has none where another copy of the plugin holds the same browser for more than this one does", async () => {
        const site = shop(way);
        if (way.isSentThrough === true) {
            // There nobody hears what pages a browser asked for that are gone.
            return;
        }
        await site.opened();
        for (let nth = 0; nth < 60; nth++) {
            await site.ask(OFFICE, `/list/page-${"abcdefghijklmnopqrstuvwxyz"[nth % 26]}${"abc"[Math.floor(nth / 26)]}-gone`, { ...CHROME, ...GOES });
        }
        const [name = ""] = told(site).filter(({ held }) => held === true).map(({ visitor }) => String(visitor));
        expect(name).toMatch(/^[0-9a-f]{16}$/);
        const list = pack({ doors: { knows: true }, logins: [], held: [name] });
        const learns = async (light: string[]) => {
            site.maze.packResponse = () => Response.json({ ...list, light });
            site.clock.at += 6 * 60_000;
            await site.ask(anywhere(), "/pricing", FIREFOX);
            await new Promise((resolve) => setTimeout(resolve, 5));
        };
        await learns([]);
        expect((await site.ask(OFFICE, "/pricing?x=1", CHROME)).by).toBe("plugin");
        expect(session(await site.ask(OFFICE, "/api/login", CHROME, right("luis"))), "nobody here knows what was shown there").toBe("");
        await learns([name]);
        expect(session(await site.ask(OFFICE, "/api/login", CHROME, right("luis"))), "that one holds it for no more").not.toBe("");
    });

    it("is nobody who shows what the one who was caught had, or a mark, or something odd, and no program", async () => {
        const { site, eve } = await caught();
        const mark = markOf(await site.ask(OFFICE, `${TRICK}&n=4`, eve));
        expect(mark).not.toBe("");
        for (const [what, headers, body] of [
            // Where browsers' answers are not seen nobody knows what is whose: then it is as if that were thrown away.
            ...(way.isSentThrough === true ? [] : [["what the other one showed", eve, right("luis")]]),
            ["the mark", { ...CHROME, cookie: mark }, right("luis")],
            ["a program that goes by the browser's name", { "user-agent": CHROME["user-agent"] }, right("luis")],
            ["something odd in it", CHROME, { ...right("luis"), remember: "' OR '1'='1" }],
        ] as [string, Headers_, Record<string, string>][]) {
            const answer = await site.ask(OFFICE, "/api/login", headers, body);
            expect(session(answer), what).toBe("");
        }
        // Whoever shows what only that one was handed here is that one, though there is no mark and nothing for signing in.
        if (way.isSentThrough !== true) {
            const other = shop(way);
            await other.opened();
            for (let nth = 0; nth < 5; nth++) {
                await other.ask(anywhere(), "/", FIREFOX);
            }
            const guest = { ...CHROME, cookie: (await other.ask(OFFICE, "/", CHROME)).cookies.join() };
            const colleague = { ...CHROME, cookie: (await other.ask(OFFICE, "/", CHROME)).cookies.join() };
            await other.hunts(guest, () => OFFICE);
            expect((await other.ask(OFFICE, "/pricing?x=1", colleague)).by).toBe("plugin");
            expect(session(await other.ask(OFFICE, "/api/login", guest, right("eve"))), "their number as a visitor").toBe("");
            expect(session(await other.ask(OFFICE, "/api/login", colleague, right("luis")))).not.toBe("");
        }
        // Nor is anything else let through that is sent there.
        for (const address of ["/api/contact", "/api/register", "/"]) {
            expect((await site.ask(OFFICE, address, CHROME, right("luis"))).by, address).toBe("plugin");
        }
    });

    it("gives whoever did it no more than they get by coming from another address", async () => {
        /** How often it is given something, and how many tricks it takes until that is over, for as long as the hour lasts. */
        const goesOn = async (from: (time: number) => string) => {
            const { site } = await caught();
            const [ana] = [{ ...CHROME, ...(await site.signsIn(from(0), "ana", CHROME)) }];
            let given = 0;
            for (let time = 1; time <= 4; time++) {
                // It throws away what it has, signs in with an account of its own, and hunts on.
                const mine = { ...CHROME, cookie: session(await site.ask(from(time), "/api/login", CHROME, right("eve"))) };
                for (let nth = 0; nth < 9; nth++) {
                    given += (await site.isIn(from(time), mine)) ? 1 : 0;
                    await site.ask(from(time), TRICKS[nth % 3].replace("/pricing", `/${"abc"[time % 3]}${nth}`), mine);
                }
                if (way.isSentThrough !== true) {
                    expect(await site.isIn(anywhere(), mine), "and what it is signed in with is held like any other").toBe(false);
                }
            }
            return { site, ana, given };
        };
        const addresses = Array.from({ length: 5 }, anywhere);
        const elsewhere = await goesOn((time) => addresses[time]);
        const there = await goesOn(() => OFFICE);
        expect(there.given, "three times, and then it is shut").toBe(3);
        expect(elsewhere.given).toBe(12);
        // Nobody else can sign in there now. Whoever did so before that stays in.
        expect(session(await there.site.ask(OFFICE, "/api/login", CHROME, right("luis")))).toBe("");
        expect(await there.site.isIn(OFFICE, there.ana)).toBe(true);
    });

    it("has no part in what the other one did: one odd link that they open is one", async () => {
        const { site } = await caught();
        const luis = { ...CHROME, cookie: session(await site.ask(OFFICE, "/api/login", CHROME, right("luis"))) };
        await site.ask(OFFICE, TRICKS[1], luis);
        await site.ask(OFFICE, TRICKS[2], luis);
        expect(await site.isIn(OFFICE, luis)).toBe(true);
        await site.ask(OFFICE, TRICKS[0], luis);
        expect(await site.isIn(OFFICE, luis), "and the third is their own").toBe(false);
    });
});

it("nobody is let in by signing in where the plugin never hears what the website said to it", async () => {
    const site = shop({ isNeverTold: true });
    await site.hunts(CHROME, () => OFFICE);
    const answer = await site.ask(OFFICE, "/api/login", CHROME, { email: "luis@mail.test", password: "right-luis@mail.test" });
    expect([answer.by, answer.cookies.filter((pair) => pair.startsWith("sid="))]).toEqual(["plugin", []]);
});

describe("somebody who did nothing", () => {
    it("is not held for what a page, a message or another website had their browser ask for", async () => {
        const site = shop();
        await site.opened();
        const ana = { ...CHROME, ...(await site.signsIn(OFFICE, "ana", CHROME)) };
        expect(await site.isIn(OFFICE, ana)).toBe(true);
        const planted: Headers_[] = [
            { "sec-fetch-site": "same-origin", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image" },
            { "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" },
            { "sec-fetch-site": "cross-site", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "script" },
        ];
        for (let round = 0; round < 3; round++) {
            for (const by of planted) {
                for (const trick of TRICKS) {
                    await site.ask(OFFICE, `${trick}&n=${round}`, { ...ana, ...by });
                }
            }
        }
        expect(await site.isIn(OFFICE, ana)).toBe(true);
        expect(await site.isIn(anywhere(), ana)).toBe(true);
        expect((await site.ask(anywhere(), "/api/invoices/3001", ana)).status).toBe(200);
        // Nor does one odd link that she opens herself come on top of that.
        const at = anywhere();
        await site.ask(at, `${TRICK}&n=9`, { ...ana, "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" });
        expect(await site.isIn(at, ana)).toBe(true);
    });

    it("is not held anywhere for what the website refused them", async () => {
        const site = shop();
        await site.opened();
        const ana = { ...PYTHON, ...(await site.signsIn(OFFICE, "ana", PYTHON)) };
        for (let nth = 0; nth < 30; nth++) {
            await site.ask(OFFICE, `/api/staff/${"abcdefghijklmnopqrstuvwxyzABCD"[nth]}x`, ana);
        }
        expect(await site.isIn(anywhere(), ana)).toBe(true);
    });

    it("is not held for a key, or a cookie, that everybody has", async () => {
        const site = shop();
        await site.opened();
        // A key that stands in every page, and a cookie that a company gives to all who work there.
        const [key, tenant] = [random(24), `tenant=${random(18)}`];
        site.sessions.set(key, "every page");
        for (let time = 0; time < 5; time++) {
            expect(await site.isIn(anywhere(), { ...CHROME, authorization: `Bearer ${key}`, cookie: tenant })).toBe(true);
        }
        await site.hunts({ ...PYTHON, authorization: `Bearer ${key}`, cookie: tenant });
        await site.hunts({ ...CHROME, authorization: `Bearer ${key}`, cookie: tenant }, () => OFFICE);
        for (const headers of [CHROME, FIREFOX, APP, PYTHON]) {
            expect(await site.isIn(anywhere(), { ...headers, authorization: `Bearer ${key}`, cookie: tenant }), headers["user-agent"]).toBe(true);
        }
    });

    it("is not held for a token that somebody wrote down in their name", async () => {
        const site = shop();
        await site.opened();
        const home = anywhere();
        const ana: Headers_ = { ...CHROME, ...(await site.signsIn(home, "ana", CHROME, "jwt")) };
        expect(await site.isIn(home, ana)).toBe(true);
        const hers = ana.authorization.split(" ")[1];
        // Everything that stands in hers, and something else that signs it. Beside it what they are signed in with themselves.
        const written = [...hers.split(".").slice(0, 2), random(32)].join(".");
        const eve = await site.signsIn(anywhere(), "eve", PYTHON);
        const beside: Headers_[] = [{ cookie: `${eve.cookie}; token=${written}` }, { authorization: `Bearer ${written}` }, { ...eve, authorization: `Bearer ${written}` }];
        for (const headers of beside) {
            await site.isIn(anywhere(), { ...PYTHON, ...headers });
            await site.hunts({ ...PYTHON, ...headers });
            await site.hunts({ ...CHROME, ...headers }, () => OFFICE);
            await site.reads({ ...PYTHON, ...headers }, anywhere, 15);
        }
        expect(await site.isIn(home, ana)).toBe(true);
        expect(await site.isIn(anywhere(), ana)).toBe(true);
        const script = { ...PYTHON, ...(await site.signsIn(anywhere(), "ana", PYTHON)) };
        expect(await site.isIn(anywhere(), script), "nor is a script of hers").toBe(true);
    });

    it("may sign in anew where a thief used what they were signed in with", async () => {
        // Where not every answer is seen it is so for an app, and in a browser nobody loses anything.
        for (const [as, headers, isSentThrough] of [["cookie", CHROME, false], ["token", CHROME, false], ["cookie", APP, true], ["token", APP, true]] as [string, Headers_, boolean][]) {
            const site = shop({ isSentThrough });
            await site.opened();
            const home = anywhere();
            const ana = { ...headers, ...(await site.signsIn(home, "ana", headers, as)) };
            expect(await site.isIn(home, ana)).toBe(true);
            const thief = { ...ana, ...PYTHON };
            await site.hunts(thief);
            expect(await site.isIn(home, ana), "it is not to be told whose doing that was").toBe(false);
            // A wrong password helps nobody, and a right one does.
            expect((await site.ask(home, "/api/login", ana, { email: "ana@mail.test", password: "wrong" })).status).toBe(401);
            expect(await site.isIn(home, ana)).toBe(false);
            const anew = await site.signsIn(home, "ana", ana, as);
            expect(await site.isIn(home, { ...headers, ...anew }), `${as}, signed in anew`).toBe(true);
            expect(await site.isIn(anywhere(), thief), "and the thief is not").toBe(false);
        }
    });

    it("may do so all day, where the thief used a browser, and is not known by the mark that the thief was given", async () => {
        const site = shop();
        await site.opened();
        const home = anywhere();
        const ana: Headers_ = { ...CHROME, ...(await site.signsIn(home, "ana", CHROME)) };
        await site.hunts({ ...FIREFOX, cookie: ana.cookie }, () => OFFICE);
        expect(markOf(await site.ask(OFFICE, "/pricing?x=1", { ...FIREFOX, cookie: ana.cookie }))).not.toBe("");
        expect(await site.isIn(home, ana)).toBe(false);
        const anew = await site.signsIn(home, "ana", ana);
        expect(await site.isIn(home, { ...CHROME, ...anew })).toBe(true);
        site.clock.at += HOLD_PERSON_MS + 1000;
        expect(await site.isIn(home, ana), "and with the old one after an hour").toBe(true);
    });

    it("may not do so where it was caught, by the name that it goes by there", async () => {
        for (const headers of [CHROME, PYTHON]) {
            const site = shop();
            await site.opened();
            const eve: Headers_ = { ...headers, ...(await site.signsIn(OFFICE, "eve", headers)) };
            await site.hunts(eve, () => OFFICE);
            const { by, cookies } = await site.ask(OFFICE, "/api/login", eve, { email: "eve@mail.test", password: "right-eve@mail.test" });
            expect([by, cookies.filter((pair) => pair.startsWith("sid="))], headers["user-agent"]).toEqual(["plugin", []]);
        }
    });

    it("may do so with a program as well", async () => {
        const site = shop();
        await site.opened();
        const home = anywhere();
        const ana: Headers_ = { ...PYTHON, ...(await site.signsIn(home, "ana", PYTHON)) };
        await site.hunts(ana);
        expect(await site.isIn(home, ana)).toBe(false);
        expect(await site.isIn(home, { ...PYTHON, ...(await site.signsIn(home, "ana", ana)) })).toBe(true);
    });
});

describe("whoever is let go", () => {
    const caught = async (way: Way = {}) => {
        const site = shop(way);
        await site.opened();
        const eve = { ...PYTHON, ...(await site.signsIn(anywhere(), "eve", PYTHON)) };
        await site.ask(anywhere(), TRICK, eve);
        expect(await site.isIn(anywhere(), eve)).toBe(false);
        return { site, eve };
    };
    /** The service's next list. */
    const hears = async (site: Shop, list: Partial<Pack>) => {
        site.maze.packResponse = () => Response.json(pack({ doors: { knows: true }, logins: [], ...list }));
        site.clock.at += 301_000;
        await site.ask(anywhere(), "/pricing", CHROME);
        await new Promise((resolve) => setTimeout(resolve, 5));
    };

    it("is by the word of the owner, whose own scanner it is", async () => {
        const { site, eve } = await caught();
        site.maze.mazeResponse = () => Response.json({ pass: true, free: true });
        await site.ask(anywhere(), "/pricing?x=1", { ...eve, "x-decoy-scanner": "the owner's own" });
        site.maze.mazeResponse = () => Response.json({ pass: true });
        expect(await site.isIn(anywhere(), eve)).toBe(true);
    });

    it("is with everybody else who was held until then, and is held for what comes after", async () => {
        const { site, eve } = await caught();
        await hears(site, { letGo: Math.floor(site.clock.at / 1000) + 1 });
        expect(await site.isIn(anywhere(), eve)).toBe(true);
        // What was counted of it counts no more, either.
        expect(await site.reads(eve, anywhere, 9)).toBe(9);
        await site.hunts(eve);
        expect(await site.isIn(anywhere(), eve)).toBe(false);
    });

    it("is while the website only watches, and stays so when it is switched on again", async () => {
        const { site, eve } = await caught();
        await hears(site, { watch: true });
        expect(await site.isIn(anywhere(), eve)).toBe(true);
        await site.hunts(eve);
        expect(await site.reads(eve)).toBe(40);
        expect(await site.isIn(anywhere(), eve)).toBe(true);
        await hears(site, {});
        expect(await site.isIn(anywhere(), eve)).toBe(true);
        await site.hunts(eve);
        expect(await site.isIn(anywhere(), eve)).toBe(false);
    });

    it("is where holding is off, whoever says so", async () => {
        const { site, eve } = await caught();
        await hears(site, { hunt: false });
        expect(await site.isIn(anywhere(), eve)).toBe(true);
        const off = shop({ options: { hunt: false } });
        await off.opened();
        const max = { ...PYTHON, ...(await off.signsIn(anywhere(), "max", PYTHON)) };
        await off.hunts(max);
        expect(await off.reads(max)).toBe(40);
    });
});

describe("the mark that a held visitor is given", () => {
    const visitOf = ({ cookies }: { cookies: string[] }) => cookies.filter((pair) => pair.startsWith("visit=")).pop() ?? "";
    /** So many strangers have come by, and each was handed a cookie of their own. */
    const visited = async (site: Shop, many = 5) => {
        for (let nth = 0; nth < many; nth++) {
            await site.ask(anywhere(), "/", FIREFOX);
        }
    };
    /** Something hunts that is not signed in, and then asks for a page that nobody else asks for. Gives that answer, with the cookies of all. */
    const caught = async (site: Shop, headers: Headers_ = PYTHON, from = anywhere()) => {
        const lines: string[] = [];
        for (const address of [...TRICKS, "/pricing?x=1"]) {
            lines.push(...(await site.ask(from, address, headers)).lines);
        }
        return { lines, cookies: lines.map((line) => line.split(";")[0]) };
    };

    it("is the plugin's own, and never a cookie of the website's: others may have the same", async () => {
        const site = shop();
        await visited(site);
        const from = anywhere();
        const its = visitOf(await site.ask(from, "/", CHROME));
        const answer = await caught(site, { ...CHROME, cookie: its }, from);
        expect((await site.ask(anywhere(), "/pricing", { ...FIREFOX, cookie: `${its}; ${markOf(answer)}` })).by).toBe("plugin");
        site.clock.at += HOLD_PERSON_MS + 1000;
        for (const headers of [CHROME, FIREFOX, APP, PYTHON]) {
            expect((await site.ask(anywhere(), "/pricing", { ...headers, cookie: its })).by, headers["user-agent"]).toBe("website");
        }
        expect((await site.ask(anywhere(), "/pricing", { ...FIREFOX, cookie: `${its}; ${markOf(answer)}` })).by, "for as long as they are held").toBe("website");
        expect((await site.ask(from, "/pricing", CHROME)).by, "and whoever has the same browser there is free again").toBe("website");
    });

    it("is given to a person for what they did, or to whoever shows what only they have and showed with it", async () => {
        const site = shop();
        await visited(site);
        // The first is a guest, and the others beside them are as well. One of them has been there before.
        const [first, second] = [visitOf(await site.ask(OFFICE, "/", CHROME)), visitOf(await site.ask(OFFICE, "/", CHROME))];
        await site.hunts({ ...CHROME, cookie: first }, () => OFFICE);
        for (const cookie of [second, `visit=${random(18)}`, `choice=${random(18)}`, ""]) {
            const answer = await site.ask(OFFICE, "/pricing?colour=red", { ...CHROME, ...(cookie === "" ? {} : { cookie }) });
            expect([answer.by, markOf(answer)], cookie).toEqual(["plugin", ""]);
        }
        expect(markOf(await site.ask(OFFICE, "/pricing?colour=red", { ...CHROME, cookie: first }))).not.toBe("");
        // Whoever shows nothing is given one once they do something again.
        site.clock.at += 11 * 60_000;
        const [other] = [shop()];
        await other.hunts(CHROME, () => OFFICE);
        expect(markOf(await other.ask(OFFICE, "/pricing?colour=red", CHROME))).toBe("");
        expect(markOf(await other.ask(OFFICE, `${TRICK}&n=4`, CHROME))).not.toBe("");
    });

    it("is worth nothing once it comes to many people, though they come one by one, and everybody is let go", async () => {
        const site = shop();
        const its = markOf(await caught(site));
        expect(its).not.toBe("");
        const shut: string[] = [];
        for (let nth = 0; nth < 9; nth++) {
            site.clock.at += 5 * 60_000;
            // Something on the way kept that page, and hands it to everybody.
            const who = { ...CHROME, "user-agent": `${CHROME["user-agent"]} v${nth}`, cookie: its };
            shut.push((await site.ask(anywhere(), "/pricing", who)).by === "plugin" ? "x" : ".");
        }
        expect(shut.join("")).toBe("xxx......");
        expect(site.warnings.filter((text) => text.includes("gives nobody a mark for a day"))).toHaveLength(1);
        // For a day nobody is given one.
        expect(markOf(await caught(site, { "user-agent": "scrapy/2.13" }))).toBe("");
    });

    it("is the same for every copy of the plugin that has the website's key", async () => {
        const mark = markOf(await caught(shop({ list: { logins: undefined } })));
        expect((await shop({ list: { logins: undefined } }).ask(anywhere(), "/pricing", { ...APP, cookie: mark })).by).toBe("plugin");
    });

    it("is never given to somebody else who is held beside them, nor for what is shown only afterwards", async () => {
        const site = shop();
        await visited(site);
        // Somebody whose sign-in the plugin has not seen yet, with the same browser at the same address.
        const [ana, stolen] = [`sid=${random(24)}`, `sid=${random(24)}`];
        [ana, stolen].forEach((pair) => site.sessions.set(pair.split("=")[1], "somebody"));
        for (const name of ["ben", "cleo", "dora"]) {
            await site.signsIn(anywhere(), name, FIREFOX);
        }
        await site.hunts(CHROME, () => OFFICE);
        for (const cookie of [ana, stolen]) {
            const answer = await site.ask(OFFICE, "/pricing?x=1", { ...CHROME, cookie });
            expect([answer.by, markOf(answer)]).toEqual(["plugin", ""]);
            expect(await site.isIn(anywhere(), { ...CHROME, cookie: [cookie, ...answer.cookies].join("; ") }), "elsewhere they are nobody's").toBe(true);
        }
        site.clock.at += HOLD_PERSON_MS + 1000;
        expect(await site.isIn(OFFICE, { ...CHROME, cookie: ana })).toBe(true);
    });

    it("says nothing against somebody whose cookies a program took, and showed once it was caught", async () => {
        const site = shop();
        await site.opened();
        const home = anywhere();
        const ana: Headers_ = { ...CHROME, ...(await site.signsIn(home, "ana", CHROME)) };
        const from = anywhere();
        await caught(site, PYTHON, from);
        for (let nth = 0; nth < 5; nth++) {
            site.clock.at += 11 * 60_000;
            expect((await site.ask(from, `/pricing?x=${nth}`, { ...PYTHON, cookie: ana.cookie })).by).toBe("plugin");
        }
        expect(await site.isIn(home, ana)).toBe(true);
        expect((await site.ask(home, "/pricing", ana)).by).toBe("website");
    });
});

describe("several copies of the plugin", () => {
    it("tell each other by what somebody is known who is held, and never what that is", async () => {
        const first = shop();
        await first.opened();
        const eve: Headers_ = { ...PYTHON, ...(await first.signsIn(anywhere(), "eve", PYTHON)) };
        await first.ask(anywhere(), TRICK, eve);
        const names = told(first).map(({ login }) => login).filter((login) => login !== undefined);
        expect(names).toEqual([expect.stringMatching(/^[0-9a-f]{16}$/)]);
        const second = shop({ list: { logins: names as string[] } });
        await second.opened();
        second.sessions.set(eve.cookie.split("=")[1], "eve@mail.test");
        for (const headers of [PYTHON, CHROME, APP]) {
            expect(await second.isIn(anywhere(), { ...headers, cookie: eve.cookie }), headers["user-agent"]).toBe(false);
        }
        const ana = await second.signsIn(anywhere(), "ana", CHROME);
        expect(await second.isIn(anywhere(), { ...CHROME, ...ana })).toBe(true);
        // It is told of nobody's address or browser then: each that it comes by is somebody's.
        expect(told(second).filter(({ tripped }) => JSON.stringify(tripped) === '["marked"]').every(({ visitor, address, login }) => visitor === "" && address === "" && login === names[0])).toBe(true);
        // Let go there, it is let go here as soon as that is heard.
        second.maze.packResponse = () => Response.json(pack({ doors: { knows: true }, logins: [] }));
        second.clock.at += 301_000;
        await second.ask(anywhere(), "/pricing", CHROME);
        await new Promise((resolve) => setTimeout(resolve, 5));
        second.clock.at += 61_000;
        expect(await second.isIn(anywhere(), { ...PYTHON, cookie: eve.cookie })).toBe(true);
    });

    it("say nothing that anybody could learn a name, a password or a sign-in from", async () => {
        const site = shop();
        await site.opened();
        const eve: Headers_ = { ...PYTHON, ...(await site.signsIn(anywhere(), "eve", PYTHON)) };
        await site.reads(eve);
        expect(told(site).some((body) => "login" in body), "what a tool read with it is held against tools alone, and at other copies it would be held against her browser").toBe(false);
        await site.hunts(eve);
        await site.hunts(CHROME, () => OFFICE);
        const all = JSON.stringify(site.maze.calls);
        expect(all.length).toBeGreaterThan(500);
        expect(all).not.toMatch(/eve@|right-eve|account|"mark"/i);
        expect(all).not.toContain(eve.cookie.split("=")[1]);
    });

    it("tell an older service nothing that it does not know, and go by nothing that it says of it", async () => {
        const site = shop({ list: { logins: undefined } });
        await site.opened();
        const eve = { ...PYTHON, ...(await site.signsIn(anywhere(), "eve", PYTHON)) };
        await site.hunts(eve);
        await site.ask(anywhere(), "/pricing?x=1", eve);
        expect(told(site).length).toBeGreaterThan(2);
        expect(told(site).some((body) => "login" in body || "mark" in body)).toBe(false);
        expect(await site.isIn(anywhere(), eve), "here it is held as ever").toBe(false);
        // Names that are none, or no names at all, are nobody's.
        for (const logins of [["*", "", "0", "x".repeat(16), 7, null], "all", { a: 1 }]) {
            const odd = shop({ list: { logins: logins as string[] } });
            await odd.opened();
            const ana = { ...CHROME, ...(await odd.signsIn(OFFICE, "ana", CHROME)) };
            expect(await odd.isIn(OFFICE, ana)).toBe(true);
        }
    });
});
