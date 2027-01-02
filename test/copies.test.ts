// A website that runs in many copies, as every Cloudflare Worker does. One of them catches somebody in a browser, and the others hear of it by the name of that browser at that network address. Everybody
// in the same office has that name. So the others are told as well what was shown with what was done: whoever shows none of that, and is signed in, is somebody else, at every copy. That they are signed in
// the website itself has to say. Whoever was caught is given a new cookie by many a website before long, and could make up any number of them. They are known by the mark that they were given with the answer.

import { describe, expect, it } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { createMaze, type MazeContext, type MazeOptions, type Pack } from "../src/core.js";
import { strangersHeaders } from "../src/inner.js";
import { markNames } from "../src/marks.js";
import { LOOKED_AT } from "../src/sent.js";
import { ENDPOINT, nameOf, OTHER_TRICKS, pack, SITE_KEY, visit } from "./helpers.js";

type Said = Record<string, string>;
const TRICKS = ["/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", ...OTHER_TRICKS];
const CHROME: Said = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const [OFFICE, HOME] = ["203.0.113.77", "198.51.100.5"];
const OFFICES_CHROME = await nameOf(OFFICE, CHROME, "\nbrowser");
const COPIES = [0, 1, 2];
const MARKS = await markNames(SITE_KEY);
let drawn = 0;
/** Another one every time, that nobody could guess. */
const draw = () => `Kq7Zp2Vx9Lm4Rt6Yb8Nc${(drawn++).toString(36).padStart(3, "0")}Wd3`;

interface Told {
    visitor: string;
    held: boolean;
    watch?: boolean;
    lure: boolean;
    tripped: string[];
    shown?: string[];
    login?: string;
    letIn?: boolean;
}
interface Held {
    until: number;
    shown?: Set<string>;
    isOpen: boolean;
    isLight: boolean;
}
/** What adds up over many requests: the service says of none of it who did it. */
const COUNTED = ["sign-in", "harvest"];
const REFUSED = ["walked", "refused", "rejected", "census", "loot", "many-names"];
/** A service that knows of that last one as well. */
const knowsOfMany = () => service({ says: (list) => ({ ...list, takes: ["certain", "shown", "many-names"] }) });

/**
 * A maze service as far as this goes: who is held, what they showed and what they are signed in with (maze_hold.go). knows is whether it is one that knows of the second. Everybody here is in a browser, and held
 * for an hour. What somebody was only refused says nothing of who did more than that.
 */
function service({ knows = true, says = (list: Pack): object => list } = {}) {
    const held = new Map<string, Held>();
    const [logins, told, clock] = [new Set<string>(), [] as Told[], { at: Date.now() }];
    const list = (): object => {
        [...held].filter(([, { until }]) => until <= clock.at).forEach(([name]) => held.delete(name));
        return says({
            ...pack({ ttlSeconds: 20, doors: { knows: true }, lets: true, held: [...held.keys()], light: [...held].filter(([, one]) => one.isLight).map(([name]) => name), logins: [...logins] }),
            ...(knows ? { takes: ["certain", "shown"], shown: Object.fromEntries([...held].filter(([, one]) => one.shown !== undefined && !one.isOpen).map(([name, { shown = [] }]) => [name, [...shown]])) } : {}),
        });
    };
    const doFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const { pathname } = new URL(String(input));
        if (pathname === "/v1/pack") {
            return Response.json(list());
        }
        if (pathname === "/v1/maze") {
            const said = JSON.parse(String(init?.body)) as Told;
            told.push(said);
            if (said.watch !== true && said.tripped.length > 0 && said.visitor !== "") {
                const isLight = said.tripped.every((sign) => REFUSED.includes(sign)) || (said.lure && said.tripped.join() === "bait");
                const was: Held = held.get(said.visitor) ?? { until: 0, isOpen: false, isLight: true };
                const before: Held = was.isLight && !isLight ? { until: 0, isOpen: false, isLight } : was;
                const isNoted = isLight === before.isLight;
                const isOpen = before.isOpen || (isNoted && (said.shown === undefined || said.tripped.some((sign) => COUNTED.includes(sign))));
                held.set(said.visitor, { until: clock.at + 60 * 60_000, isLight: before.isLight, isOpen, shown: isNoted ? new Set([...(before.shown ?? []), ...(said.shown ?? [])]) : before.shown });
            }
            if (said.letIn === true && held.get(said.visitor)?.isLight === true) {
                held.delete(said.visitor);
            }
            if (said.held && said.login !== undefined && said.tripped.some((sign) => sign !== "marked")) {
                logins.add(said.login);
            }
        }
        return Response.json({ pass: true });
    }) as typeof fetch;
    return { fetch: doFetch, told, held, logins, clock };
}

type Asked = (request: Request) => Promise<Response>;

/**
 * A Worker that an owner wrote around the plugin itself, without our wrapper. It never asks whether something else is to go out in the place of the website's answer (instead), and it tells
 * the plugin what the website answered, or does not even do that.
 */
const byHand = (tells: boolean) => (options: MazeOptions, origin: Asked) => {
    const maze = createMaze({ ...options, kind: "cloudflare" });
    return {
        async fetch(request: Request, _: unknown, ctx: { waitUntil(task: Promise<unknown>): void }): Promise<Response> {
            const at = (path: string, search = "") => new URL(path + search, request.url);
            const context: MazeContext = {
                clientIp: request.headers.get("cf-connecting-ip") ?? "",
                vouched: true,
                waitUntil: (task) => ctx.waitUntil(task),
                own: async (path, search) => (await origin(new Request(at(path, search)))).status,
                outside: async (path, method, search, as) => origin(new Request(at(path, search), { method, headers: strangersHeaders(request.headers, as) })),
                ...(tells ? { answers: true } : {}),
            };
            const decision = await maze.handle(request, context);
            if (decision !== null) {
                return decision;
            }
            const answer = await origin(request);
            if (tells) {
                ctx.waitUntil(maze.answered(request, context, answer.status, answer.headers.getSetCookie(), false, answer.headers.get("content-type") ?? "", answer.headers.get("location") ?? ""));
            }
            return answer;
        },
    };
};

interface Kind {
    /** How the Worker is made, where it is not by our wrapper. */
    worker?: ReturnType<typeof byHand>;
    /** Whether another login takes the place of the one that is shown with every answer, as with Laravel and Rails. */
    isRolling?: boolean;
    /** Whether the login is a token that a script on the page sends along with what it asks for, and that no browser shows where somebody types in an address. */
    isToken?: boolean;
    /** Whether a login is good for one answer, that brings the next one with it: the one before is worth nothing from then on. */
    isSpent?: boolean;
    /** Whether whoever is not signed in is given another guest's session with every answer, in the very cookie that a login stands in. */
    hasGuests?: boolean;
    /** Whether whoever signs in goes on with the number that they had as a guest, and is handed nothing new. */
    isKeptNumber?: boolean;
    /** Addresses where there is nothing, for whoever asks. */
    gone?: string[];
    /** Whether whoever comes without a cookie is sent on to where they get one first. */
    hasDoor?: boolean;
    /** Whether whoever is not signed in is sent to where one signs in, wherever they go: nobody can tell then what there is. */
    isWalled?: boolean;
    /** Whether the website says of every answer that anything on the way may keep it for everybody. */
    isKept?: boolean;
    its?: ReturnType<typeof service>;
    copies?: number;
    options?: Partial<MazeOptions>;
    /** Where the website sends whoever is not signed in. */
    signsInAt?: string | (() => string);
}

/** Where somebody comes back to who signed in at somebody else's website, or by a link in a mail. */
const COMES_BACK_TO = ["/auth/callback", "/saml/acs", "/signin-oidc", "/verify", "/start"];
const ELSEWHERE: Said = { "sec-fetch-site": "cross-site" };

/** A website that runs in so many copies. It has its people sign in with a name and a password, gives nothing to anybody else at "/account" and "/api/me", and a number of their own to whoever comes without one. */
function website({ isRolling = false, isToken = false, isSpent = false, hasGuests = false, isKeptNumber = false, gone = [], hasDoor = false, isWalled = false, isKept = false, options = {}, signsInAt = "/login", its = service(), copies = COPIES.length, worker = (options, origin) => withMaze({ ...options, origin }) }: Kind = {}) {
    const { clock } = its;
    const sessions = new Map<string, string>();
    /** What got as far as the website from somebody: whom it took them for, or what they showed for a login where it took it for nothing. */
    const [came, forNothing] = [[] as string[], [] as string[]];
    /** All that it was asked, by whomever. */
    const asked: string[] = [];
    const sendsTo = () => (typeof signsInAt === "string" ? signsInAt : signsInAt());
    const cookieIn = (request: Request, name: string) => new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(request.headers.get("cookie") ?? "")?.[1];
    async function origin(request: Request): Promise<Response> {
        const [{ pathname }, session] = [new URL(request.url), isToken ? request.headers.get("authorization")?.replace("Bearer ", "") : cookieIn(request, "session")];
        const who = sessions.get(session ?? "");
        asked.push(`${request.method} ${pathname}`);
        const headers: [string, string][] = [["content-type", pathname.startsWith("/api/") ? "application/json" : "text/html"], ...(isKept ? [["cache-control", "public, max-age=3600"], ["cdn-cache-control", "max-age=86400"]] as [string, string][] : [])];
        const sets = (name: string, value: string) => void headers.push(["set-cookie", `${name}=${value}; Path=/; HttpOnly`]);
        const said = (status: number, text: string, to?: string) => new Response(status === 304 ? null : text, { status, headers: to === undefined ? headers : [...headers, ["location", to]] });
        if (session !== undefined) {
            (who === undefined ? forNothing : came).push(who === undefined ? session : `${who} ${request.method} ${pathname}`);
        }
        if (cookieIn(request, "visit") === undefined) {
            sets("visit", draw());
        }
        if (hasDoor && cookieIn(request, "visit") === undefined && pathname !== "/login") {
            return said(302, "", pathname);
        }
        const signsIn = (name: string, to = "/account") => {
            const next = isKeptNumber && session !== undefined ? session : draw();
            sessions.set(next, name);
            if (next !== session) {
                sets("session", next);
            }
            return said(303, "", to);
        };
        if (pathname === "/login" && request.method === "POST") {
            const sent = new URLSearchParams(await request.text());
            return sent.get("password") !== "right" ? said(401, "wrong") : signsIn(String(sent.get("user")));
        }
        if (COMES_BACK_TO.includes(pathname)) {
            const sent = request.method === "POST" ? new URLSearchParams(await request.text()) : new URL(request.url).searchParams;
            const name = /^right-for-([\w-]+)/.exec(sent.get("code") ?? sent.get("SAMLResponse") ?? sent.get("token") ?? "")?.[1];
            // Many a website is one page: whoever comes back to it is sent on to it, without what proved it.
            return name === undefined ? said(400, "try again") : signsIn(name, pathname === "/start" ? pathname : undefined);
        }
        if (isWalled && who === undefined && pathname !== "/login") {
            return said(302, "", sendsTo());
        }
        if (who === undefined && hasGuests) {
            sets("session", draw());
        }
        if (who !== undefined && (isRolling || isSpent)) {
            const next = draw();
            if (isSpent) {
                sessions.delete(session ?? "");
            }
            sessions.set(next, who);
            sets("session", next);
        }
        if (gone.includes(pathname)) {
            return said(404, "nothing here");
        }
        if (pathname === "/file") {
            return said(302, "", who === undefined ? sendsTo() : "https://storage.example.net/file-of-theirs");
        }
        if (pathname === "/broken") {
            if (who === undefined) {
                return said(401, "{}");
            }
            throw new Error("the website broke off");
        }
        if (pathname === "/message" && request.method === "POST") {
            return said(200, `${who ?? "a stranger"} says ${await request.text()}`);
        }
        if (pathname === "/api/me") {
            return who === undefined ? said(401, "{}") : said(200, JSON.stringify({ name: who }));
        }
        if (pathname === "/api/basket") {
            return cookieIn(request, "visit") === undefined ? said(401, "{}") : said(200, "[]");
        }
        if (pathname === "/closed" || pathname === "/account" || pathname === "/mine") {
            if (who === undefined) {
                return said(302, "", sendsTo());
            }
            if (pathname === "/closed") {
                return said(403, "not yours");
            }
            if (request.headers.get("if-none-match") === `"${who}"`) {
                return said(304, "");
            }
            if (pathname === "/mine") {
                return said(302, "", `/people/${who}`);
            }
        }
        return said(200, who ?? "a stranger");
    }
    const workers = Array.from({ length: copies }, () => worker({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: its.fetch, now: () => clock.at, warn: () => undefined, ...options }, origin));

    /** Somebody in a browser, that keeps the cookies it is given. */
    function somebody(from: string, says = CHROME, jar = new Map<string, string>()) {
        /** What a script on the page sends along with what it asks for, where the website goes by a token. */
        const token = { is: "" };
        async function asks(copy: number, path: string, body?: string, more: Said = {}) {
            clock.at += 20;
            const cookie = [...jar].map((pair) => pair.join("=")).join("; ");
            const byScript: Said = isToken && token.is !== "" && (path.startsWith("/api/") || body !== undefined) ? { "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", authorization: `Bearer ${token.is}` } : {};
            const headers = { ...says, ...byScript, ...more, "cf-connecting-ip": from, ...(cookie === "" ? {} : { cookie }), ...(body === undefined ? {} : { "content-type": "application/x-www-form-urlencoded" }) };
            const later: Promise<unknown>[] = [];
            const answer = await workers[copy].fetch(visit(path, headers, body === undefined ? "GET" : "POST", body), {}, { waitUntil: (task) => void later.push(task) });
            const text = await answer.text();
            await Promise.all(later);
            for (const line of answer.headers.getSetCookie()) {
                const [, name, value] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
                jar.set(name, value);
            }
            return { status: answer.status, text, to: answer.headers.get("location") ?? "", lines: answer.headers.getSetCookie(), keeps: answer.headers.get("cache-control") };
        }
        /** Whom the website takes them for at each copy. */
        async function isSeenAs() {
            const all: string[] = [];
            for (let copy = 0; copy < copies; copy++) {
                const { status, text } = await asks(copy, isToken ? "/api/me" : "/account");
                all.push(status !== 200 ? "a stranger" : isToken ? (JSON.parse(text) as { name: string }).name : text);
            }
            return all;
        }
        async function hunts(copy: number) {
            for (const trick of TRICKS) {
                await asks(copy, trick);
            }
        }
        const signsIn = async (copy: number, name: string, password = "right") => (await asks(copy, "/login", `user=${name}&password=${password}`)).status;
        return { jar, token, asks, isSeenAs, hunts, signsIn };
    }
    /** Somebody who signed in where no copy that runs now has seen it: at one that is gone, or around all of them. */
    function signedIn(name: string, also: Said = {}, from = OFFICE, says = CHROME) {
        const session = draw();
        sessions.set(session, name);
        const one = somebody(from, says, new Map([...Object.entries(also), ["visit", draw()], ...(isToken ? [] : [["session", session] as [string, string]])]));
        one.token.is = session;
        return one;
    }
    /** Every copy hears of whatever is new. */
    const settles = async () => {
        clock.at += 61_000;
        for (let copy = 0; copy < copies; copy++) {
            const passer = somebody("192.0.2.200");
            await passer.asks(copy, "/");
            await passer.asks(copy, "/");
        }
    };
    return { somebody, signedIn, settles, clock, sessions, its, came, forNothing, asked, workers };
}
const EVERYWHERE = (who: string) => COPIES.map(() => who);

type Somebody = ReturnType<ReturnType<typeof website>["somebody"]>;
/** How people sign in: with a password, at their company's or at Google, which has their browser open an address or send a form, and by a link in a mail. */
const WAYS_IN: [string, (one: Somebody, copy: number, name: string) => Promise<unknown>][] = [
    ["a password", (one, copy, name) => one.signsIn(copy, name)],
    ["a code in the address", (one, copy, name) => one.asks(copy, `/auth/callback?code=right-for-${name}&state=x`, undefined, ELSEWHERE)],
    ["a form of the company's own website", (one, copy, name) => one.asks(copy, "/saml/acs", `SAMLResponse=right-for-${name}&RelayState=x`, ELSEWHERE)],
    ["a code in a form", (one, copy, name) => one.asks(copy, "/signin-oidc", `code=right-for-${name}&state=x`, ELSEWHERE)],
    ["a link in a mail", (one, copy, name) => one.asks(copy, `/verify?token=right-for-${name}`, undefined, { "sec-fetch-site": "none" })],
    ["a code at a page of any name", (one, copy, name) => one.asks(copy, `/start?code=right-for-${name}&state=Wd3Yb8Nc`, undefined, ELSEWHERE)],
];

describe("a colleague with the very same browser at the same address", () => {
    it.each([
        ["that keeps to one login", {}],
        ["that hands out another login with every answer", { isRolling: true }],
        ["that goes by a token", { isToken: true }],
    ] as [string, Kind][])("is signed in at every copy of a website %s, wherever they signed in, and whoever was caught is out at all of them", async (_, kind) => {
        const { signedIn, settles, its } = website(kind);
        await settles();
        const [ana, luis] = [signedIn("ana"), signedIn("luis")];
        await luis.hunts(0);
        await settles();
        expect(its.held.has(OFFICES_CHROME), "all of them know the name").toBe(true);
        for (let hour = 0; hour < 3; hour++) {
            expect(await ana.isSeenAs()).toEqual(EVERYWHERE("ana"));
            expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
        }
    });

    // Whoever is signed in gets the website's own answer at an address of the maze's, and another login with it where the website renews that every time. Whoever is not gets the maze's. However it
    // went, it has to be told what was shown with it, and in a way that is still true with the next request.
    const [GIVEN, LISTED] = [["/old-admin/", "/backup.zip", "/our-notes/"], ["/db.sql", "/docker-compose.yml", "/old-site.tar"]];
    const LONG = ["1 union select 1,2,3--", "../../../../etc/passwd", "${jndi:ldap://x.example/a}"].map((trick) => `/message?text=${"so ".repeat(LOOKED_AT / 3)}&email=${encodeURIComponent(trick)}`);
    const between = (addresses: string[]) => addresses.flatMap((address) => ["/account", address]);
    describe.each([
        ["three tricks", TRICKS],
        ["three addresses that the owner gave", GIVEN],
        ["three addresses on the service's list", LISTED],
        ["a trick and two addresses", [TRICKS[1], GIVEN[0], LISTED[0]]],
        ["two addresses and a trick", [GIVEN[0], LISTED[0], TRICKS[1]]],
        ["one address after the other", [...GIVEN, ...LISTED]],
        ["three tricks at the end of something long", LONG],
        ["tricks, with the website's own pages between them", between(TRICKS)],
        ["addresses, with the website's own pages between them", between([...GIVEN, LISTED[0]])],
        ["tricks at the end of something long, with the website's own pages between them", between(LONG)],
    ])("whatever the other one was caught at: %s", (_, did) => {
        it.each([
            ["keeps to one login", {}],
            ["renews it with every answer", { isRolling: true }],
            ["renews it, and takes no older one", { isSpent: true }],
            ["goes by a token", { isToken: true }],
        ] as [string, Kind][])("stays signed in where the website %s", async (_, kind) => {
            for (const isIn of [true, false]) {
                for (const order of [COPIES, [...COPIES].reverse()]) {
                    const { signedIn, somebody, settles, its } = website({ ...kind, gone: [...GIVEN, ...LISTED], options: { decoys: GIVEN }, its: service({ says: (list) => ({ ...list, traps: LISTED }) }) });
                    await settles();
                    const [ana, luis] = [signedIn("ana"), isIn ? signedIn("luis") : somebody(OFFICE)];
                    for (const address of did) {
                        const [path, body] = address.startsWith("/message?") ? address.split("?") : [address];
                        await luis.asks(0, path, body);
                    }
                    const isIns = async (one: typeof ana) => {
                        const all: boolean[] = [];
                        for (const copy of order) {
                            all.push((await one.asks(copy, kind.isToken ? "/api/me" : "/account")).status === 200);
                        }
                        return all;
                    };
                    const when = `the other one ${isIn ? "signed in" : "a stranger"}, copies ${order}`;
                    expect(await isIns(ana), `from the first moment, ${when}`).toEqual([true, true, true]);
                    await settles();
                    expect(its.held.has(OFFICES_CHROME), "all of them know the name").toBe(true);
                    expect(await isIns(ana), when).toEqual([true, true, true]);
                    expect(await isIns(luis), when).toEqual([false, false, false]);
                }
            }
        });
    });

    // That one is held as well, and lightly. At the copy that saw it a colleague's next page lets everybody go. The others have to know of it by what is told.
    it.each([
        ["keeps to one login", {}],
        ["renews it with every answer", { isRolling: true }],
        ["renews it, and takes no older one", { isSpent: true }],
        ["goes by a token", { isToken: true }],
        ["gives every guest another session in the same cookie", { hasGuests: true }],
    ] as [string, Kind][])("stays signed in where the other one only followed one dead link after another, also at the copies that did not see that, and the website %s", async (_, kind) => {
        const gone = [...Array(50).keys()].map((at) => `/old-page-${at}`);
        for (const isIn of [true, false]) {
            const { signedIn, somebody, settles, its } = website({ ...kind, gone });
            await settles();
            const own = kind.isToken ? "/api/me" : "/account";
            const [dora, ana, eve] = [signedIn("dora"), signedIn("ana"), isIn ? signedIn("eve") : somebody(OFFICE)];
            expect(await dora.isSeenAs(), "one of them was there before").toEqual(EVERYWHERE("dora"));
            for (const address of gone) {
                await eve.asks(0, address);
            }
            await settles();
            const when = `the other one ${isIn ? "signed in" : "a stranger"}`;
            expect([its.held.get(OFFICES_CHROME)?.isLight, its.told.flatMap(({ tripped }) => tripped)], when).toEqual([true, ["walked"]]);
            for (const copy of [1, 2, 1]) {
                expect([(await dora.asks(copy, own)).status, (await ana.asks(copy, own)).status, (await eve.asks(copy, own)).status === 200], `${when}, at copy ${copy}`).toEqual([200, 200, false]);
            }
            expect(its.held.get(OFFICES_CHROME)?.isLight, "nobody was let go for that").toBe(true);
            await ana.asks(0, own);
            expect(its.held.size, "but where it was seen").toBe(0);
        }
    });

    it("stays signed in at every copy where one of them only followed dead links, and another one did more after that", async () => {
        const gone = [...Array(50).keys()].map((at) => `/old-page-${at}`);
        for (const kind of [{}, { isRolling: true }, { isToken: true }]) {
            const { signedIn, settles, its } = website({ ...kind, gone });
            await settles();
            const [ana, eve, luis] = [signedIn("ana"), signedIn("eve"), signedIn("luis")];
            for (const address of gone) {
                await eve.asks(0, address);
            }
            await settles();
            await luis.hunts(0);
            await settles();
            expect(its.held.get(OFFICES_CHROME)?.isLight).toBe(false);
            expect(await ana.isSeenAs(), "no copy has seen them before").toEqual(EVERYWHERE("ana"));
            expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
        }
    });

    it("is signed in from the first moment at the copy that caught the other one, which knows at once what was shown", async () => {
        for (const kind of [{}, { isRolling: true }, { isToken: true }]) {
            const { signedIn, settles } = website({ ...kind, copies: 1 });
            await settles();
            const [ana, luis] = [signedIn("ana"), signedIn("luis")];
            await luis.hunts(0);
            for (let time = 0; time < 3; time++) {
                expect(await ana.isSeenAs(), JSON.stringify(kind)).toEqual(["ana"]);
                expect(await luis.isSeenAs()).toEqual(["a stranger"]);
            }
            await settles();
            expect(await ana.isSeenAs()).toEqual(["ana"]);
            // Where somebody's password was guessed nobody can say any more who it was. One wrong name after another may be a whole office's, and says nothing of who did more than that.
            for (const [isOnes, sign, is] of [[true, "sign-in", "a stranger"], [false, "many-names", "eva"]] as [boolean, string, string][]) {
                const guesses = website({ ...kind, copies: 1, its: knowsOfMany() });
                await guesses.settles();
                const [eva, max] = [guesses.signedIn("eva"), guesses.somebody(OFFICE)];
                for (let guess = 0; guess < 30; guess++) {
                    await max.signsIn(0, isOnes ? "customer" : `customer-${guess}`, isOnes ? `summer-${guess}` : "summer");
                }
                expect(guesses.its.told.flatMap(({ tripped }) => tripped)).toEqual([sign]);
                await max.hunts(0);
                expect(await eva.isSeenAs(), `${sign}, and then more`).toEqual([is]);
                expect(await max.isSeenAs()).toEqual(["a stranger"]);
            }
        }
    });

    it.each([
        ["never tells the plugin what the website answered", false],
        ["tells it, and asks for nothing else", true],
    ])("holds for a Worker that an owner wrote by hand, which %s", async (_, tells) => {
        const { signedIn, settles, came } = website({ worker: byHand(tells) });
        await settles();
        const [ana, luis] = [signedIn("ana"), signedIn("luis")];
        await luis.hunts(0);
        await settles();
        const before = came.length;
        for (let round = 0; round < 12; round++) {
            expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
            // Where the plugin is not told what the website says of a login, it does not have it tried either: somebody would be in eight times, and then out.
            expect(await ana.isSeenAs(), `round ${round}`).toEqual(EVERYWHERE(tells ? "ana" : "a stranger"));
        }
        expect(came.slice(before).filter((one) => one.startsWith("luis"))).toEqual([]);
    });

    it("is themselves on every page and in all that they send, once a copy has seen that the website takes their login", async () => {
        const { signedIn, settles, came } = website();
        await settles();
        const ana = signedIn("ana");
        await signedIn("luis").hunts(0);
        await settles();
        for (const copy of COPIES) {
            expect((await ana.asks(copy, "/")).text, "until then the plugin knows no better").toBe("a stranger");
            expect((await ana.asks(copy, "/message", "text=Early")).text).not.toContain("ana");
            expect(JSON.parse((await ana.asks(copy, "/api/me")).text)).toEqual({ name: "ana" });
            expect((await ana.asks(copy, "/")).text).toBe("ana");
            expect((await ana.asks(copy, "/message", "text=Hello")).text).toBe("ana says text=Hello");
        }
        expect(came.filter((one) => one === "ana POST /message")).toHaveLength(COPIES.length);
    });

    it("stays in with something open that they send, where the copy saw them before", async () => {
        const { signedIn, settles } = website();
        await settles();
        const ana = signedIn("ana");
        for (const copy of COPIES) {
            // The copy learns first that nobody gets in there without a login.
            await signedIn("nobody", {}, HOME).asks(copy, "/api/me");
            await website().somebody(HOME).asks(0, "/api/me");
        }
        const passer = { asks: async (copy: number) => (await signedIn("eva", {}, HOME).asks(copy, "/account")).text };
        for (const copy of COPIES) {
            expect(await passer.asks(copy)).toBe("eva");
            expect((await ana.asks(copy, "/account")).text).toBe("ana");
        }
        await signedIn("luis").hunts(0);
        await settles();
        expect(await ana.isSeenAs()).toEqual(EVERYWHERE("ana"));
    });

    it("may log in at any copy who had not yet, and is in at all of them from then on", async () => {
        for (const isRolling of [false, true]) {
            for (const copy of COPIES) {
                const { somebody, signedIn, settles } = website({ isRolling });
                await settles();
                await signedIn("luis").hunts(0);
                await settles();
                const ana = somebody(OFFICE);
                expect(await ana.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
                expect(await ana.signsIn(copy, "ana", "mistyped"), "as anybody is told").toBe(401);
                expect(await ana.signsIn(copy, "ana"), `at copy ${copy}`).toBe(303);
                expect((await ana.asks(copy, "/")).text, "at once").toBe("ana");
                expect((await ana.asks(copy, "/account")).text).toBe("ana");
                expect((await ana.asks(copy, "/message", "text=Hello")).text).toBe("ana says text=Hello");
                expect(await ana.isSeenAs()).toEqual(EVERYWHERE("ana"));
            }
        }
    });

    it("may log in though both show something that all of the company does", async () => {
        const company = { company: draw() };
        for (const copy of COPIES) {
            const { somebody, signedIn, settles } = website();
            await settles();
            await signedIn("luis", company).hunts(0);
            await settles();
            const ana = somebody(OFFICE, CHROME, new Map(Object.entries(company)));
            expect(await ana.signsIn(copy, "ana")).toBe(303);
            expect((await ana.asks(copy, "/account")).text, `at copy ${copy}`).toBe("ana");
        }
    });

    it("is signed in for all that a page of theirs asks for as well, with a key of its own that everybody's shows", async () => {
        for (const kind of [{}, { isToken: true }]) {
            const { signedIn, settles } = website(kind);
            await settles();
            const app = { ...CHROME, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", "x-api-key": "pk9Xv2Lm7Qr4Tz6Wb1Nc8Yd" };
            const [ana, luis] = [signedIn("ana", {}, OFFICE, app), signedIn("luis", {}, OFFICE, app)];
            await luis.hunts(0);
            await settles();
            for (const copy of COPIES) {
                expect(JSON.parse((await ana.asks(copy, "/api/me")).text)).toEqual({ name: "ana" });
                expect((await luis.asks(copy, "/api/me")).status).toBe(401);
            }
        }
    });

    it("is signed in beside something that did it without a login", async () => {
        const { somebody, signedIn, settles } = website();
        await settles();
        const [ana, nobody] = [signedIn("ana"), somebody(OFFICE)];
        await nobody.hunts(0);
        await settles();
        expect(await ana.isSeenAs()).toEqual(EVERYWHERE("ana"));
        expect(await nobody.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
    });

    it("begins at nothing: one odd link of theirs is one, and three are theirs", async () => {
        const { signedIn, settles } = website();
        await settles();
        const [ana, luis] = [signedIn("ana"), signedIn("luis")];
        await luis.hunts(0);
        await settles();
        expect(await ana.isSeenAs()).toEqual(EVERYWHERE("ana"));
        for (const copy of COPIES) {
            await ana.asks(copy, TRICKS[0]);
        }
        expect(await ana.isSeenAs()).toEqual(EVERYWHERE("ana"));
        await ana.hunts(1);
        expect((await ana.asks(1, "/account")).text, "at once where they did it").not.toBe("ana");
        await settles();
        expect(await ana.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
        expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
        // Now it was two of them, or one who goes on with one login after the other.
        expect(await signedIn("eva").isSeenAs()).toEqual(EVERYWHERE("a stranger"));
    });

    it("is in again an hour later, whatever was done", async () => {
        const { signedIn, settles, clock, its } = website({ its: service({ knows: false }) });
        await settles();
        const ana = signedIn("ana");
        await signedIn("luis").hunts(0);
        await settles();
        expect((await ana.isSeenAs()).slice(1)).toEqual(["a stranger", "a stranger"]);
        its.held.clear();
        clock.at += 60 * 60_000;
        await settles();
        expect(await ana.isSeenAs()).toEqual(EVERYWHERE("ana"));
    });
});

describe("a morning in an office where somebody was caught, and everybody has the very same browser", () => {
    const KINDS: [string, Kind][] = [
        ["hands out a number only then", {}],
        ["gives every guest one", { hasGuests: true }],
        ["has whoever signs in go on with their number as a guest", { hasGuests: true, isKeptNumber: true }],
        ["hands out another login with every answer", { isRolling: true }],
    ];
    describe.each(KINDS)("at a website that %s", (_, kind) => {
        it.each(WAYS_IN)("lets fourteen of them sign in one after the other, each with %s, and not the one who did it", async (by, comes) => {
            const { somebody, signedIn, settles } = website(kind);
            await settles();
            const luis = signedIn("luis");
            await luis.hunts(0);
            await settles();
            for (let nth = 0; nth < 14; nth++) {
                const [one, name, copy] = [somebody(OFFICE), `p${nth}`, nth % COPIES.length];
                await one.asks(copy, "/");
                await comes(one, copy, name);
                expect((await one.asks(copy, "/account", undefined, ELSEWHERE)).text, `${name}, where they land`).toBe(name);
                expect(await one.isSeenAs(), `${name}, at copy ${copy}`).toEqual(EVERYWHERE(name));
                await one.asks(copy, "/account");
                expect((await one.asks(copy, "/message", "text=Hello")).text).toBe(`${name} says text=Hello`);
            }
            // With a password the copy that caught them lets them sign in anew, as ever: whoever sits down next at that computer has the mark as well.
            for (const copy of COPIES.filter((copy) => copy > 0 || by !== "a password")) {
                await comes(luis, copy, "luis");
                expect(await luis.isSeenAs(), `with the mark, at copy ${copy}`).toEqual(EVERYWHERE("a stranger"));
            }
        });
    });

    it("gives whoever did it nothing for a word behind an address, with the mark and without", async () => {
        for (const kind of [{}, { hasGuests: true }]) {
            const { somebody, signedIn, settles, came } = website(kind);
            await settles();
            const luis = signedIn("luis");
            const thief = somebody(OFFICE, CHROME, new Map(luis.jar));
            await luis.hunts(0);
            await settles();
            const before = came.length;
            for (const path of ["/auth/session?key=aaaaaaaaaaaa", "/verify/me?token=aaaaaaaaaaaa", "/account?code=aaaaaaaaaaaa", "/oauth/userinfo?signature=aaaaaaaaaaaa"]) {
                for (const copy of COPIES) {
                    for (const [who, one] of [["with the mark", luis], ["without", thief]] as const) {
                        expect((await one.asks(copy, path)).text, `${path} ${who}`).not.toContain("luis");
                        expect((await one.asks(copy, path, undefined, ELSEWHERE)).text, `${path} ${who}, from elsewhere`).not.toContain("luis");
                    }
                }
            }
            expect(came.slice(before)).toEqual([]);
        }
    });

    it("gives whoever guesses passwords no more tries than anybody else has, also with a login of their own to put in between", async () => {
        const { somebody, signedIn, settles, clock, asked } = website();
        await settles();
        await signedIn("luis").hunts(0);
        await settles();
        const guesses = async (isInBetween: boolean) => {
            const before = asked.filter((one) => one === "POST /login").length;
            for (let nth = 0; nth < 300; nth++) {
                clock.at += 11_000 - 20;
                await somebody(OFFICE).signsIn(1, isInBetween && nth % 3 === 2 ? "luis" : "customer", isInBetween && nth % 3 === 2 ? "right" : `guess-${nth}`);
            }
            return asked.filter((one) => one === "POST /login").length - before;
        };
        // The website is asked once more what it says to a wrong one, so that whoever has no try left is told the same.
        expect(await guesses(false)).toBeLessThan(10);
        expect(await guesses(true), "forty times two, and those that were right").toBeLessThan(140);
    });

    describe("a whole office, each of whom is told that their password is wrong, for the website knew nobody for a while", () => {
        /** It is held for that, and the three tries that it has beside that are used up. */
        async function office() {
            const its = knowsOfMany();
            const site = website({ its });
            await site.settles();
            const wasIn = site.signedIn("dora");
            expect(await wasIn.isSeenAs()).toEqual(EVERYWHERE("dora"));
            for (let person = 0; person < 30; person++) {
                expect(await site.somebody(OFFICE).signsIn(0, `person-${person}`, "right-but-nobody-knows-it")).toBe(401);
            }
            await site.settles();
            expect(its.told.filter(({ tripped }) => tripped.length > 0).map(({ tripped, held }) => [tripped, held])).toEqual([[["many-names"], true]]);
            expect(its.held.get(OFFICES_CHROME)).toMatchObject({ isLight: true, isOpen: false });
            return { ...site, wasIn };
        }

        it("has those of them signed in at every copy who were before, from the first moment", async () => {
            const { signedIn, settles, its, wasIn } = await office();
            const ana = signedIn("ana");
            for (const copy of [1, 2, 1]) {
                expect([(await wasIn.asks(copy, "/account")).text, (await ana.asks(copy, "/account")).text], `at copy ${copy}`).toEqual(["dora", "ana"]);
            }
            await settles();
            expect(its.held.get(OFFICES_CHROME)?.isLight).toBe(true);
        });

        it("is back in by the first right one, and has three more tries every ten minutes", async () => {
            const { somebody, settles, clock, its, wasIn } = await office();
            expect(await somebody(OFFICE).signsIn(0, "ana")).not.toBe(303);
            clock.at += 10 * 60_000;
            const ana = somebody(OFFICE);
            expect(await ana.signsIn(0, "ana")).toBe(303);
            await settles();
            expect(its.held.size).toBe(0);
            expect([await ana.isSeenAs(), await wasIn.isSeenAs()]).toEqual([EVERYWHERE("ana"), EVERYWHERE("dora")]);
            for (const copy of COPIES) {
                expect(await somebody(OFFICE).signsIn(copy, `another-${copy}`), `at copy ${copy}`).toBe(303);
            }
        });

        // A copy goes away as soon as it has nothing to do. The others know no more of it than that the office is held for little.
        it("is back in as soon where the copy that caught it is gone, and more of them tried in vain at the others", async () => {
            const { somebody, settles, clock, its } = await office();
            for (let person = 0; person < 16; person++) {
                expect(await somebody(OFFICE).signsIn(1 + (person % 2), `person-${person}`, "right-but-nobody-knows-it")).not.toBe(303);
                clock.at += 20_000;
            }
            const since = clock.at;
            let refused = 0;
            for (let person = 0; (await somebody(OFFICE).signsIn(1 + (person % 2), `person-${person}`)) !== 303; person++) {
                refused++;
                clock.at += 20_000;
            }
            expect([clock.at - since <= 90_000, refused <= 4]).toEqual([true, true]);
            await settles();
            expect(its.held.size).toBe(0);
            for (const copy of COPIES) {
                expect(await somebody(OFFICE).signsIn(copy, `another-${copy}`), `at copy ${copy}`).toBe(303);
            }
        });

        it("gives a program that a copy holds for little no more tries than it always had", async () => {
            const its = knowsOfMany();
            const site = website({ its });
            await site.settles();
            const CURL = { "user-agent": "curl/8.7" };
            its.held.set(await nameOf(OFFICE, CURL), { until: site.clock.at + 60 * 60_000, isOpen: false, isLight: true });
            await site.settles();
            /** How many of nine got as far as the website. */
            const tries = async () => {
                const seen = site.asked.length;
                for (let guess = 0; guess < 9; guess++) {
                    await site.somebody(OFFICE, CURL).signsIn(1, "ana", `guess-${guess}`);
                }
                return site.asked.slice(seen).filter((one) => one === "POST /login").length;
            };
            const first = await tries();
            site.clock.at += 10 * 60_000;
            await site.settles();
            expect([first, await tries()], "three, and one by which the plugin itself finds out how the website says no").toEqual([4, 0]);
        });

        it("is back in by the first page of somebody who was signed in before, too", async () => {
            const { somebody, settles, its, wasIn } = await office();
            expect((await wasIn.asks(0, "/account")).text).toBe("dora");
            expect(its.held.size).toBe(0);
            await settles();
            expect(await somebody(OFFICE).signsIn(1, "ana")).toBe(303);
            expect(await wasIn.isSeenAs()).toEqual(EVERYWHERE("dora"));
        });
    });

    it("tells a service that does not know that sign yet what it always did, and is as strict as it was", async () => {
        const { somebody, settles, its } = website();
        await settles();
        for (let person = 0; person < 30; person++) {
            await somebody(OFFICE).signsIn(0, `person-${person}`, "wrong");
        }
        await settles();
        expect(its.told.filter(({ tripped }) => tripped.length > 0).map(({ tripped }) => tripped)).toEqual([["sign-in"]]);
        expect(its.held.get(OFFICES_CHROME)?.isLight).toBe(false);
    });

    it("lets a colleague sign in who opened the portal's own page for its staff before, right after somebody was caught", async () => {
        // The owner put it on the list. Whoever is not signed in is sent on to sign in there, as everywhere: the plugin can't tell that it is their own.
        const ADMINS = "/closed";
        for (const copy of COPIES) {
            const { somebody, signedIn, settles } = website({ isWalled: true, options: { decoys: [ADMINS], tripwires: ["/old-export/"] }, its: service({ says: (list) => ({ ...list, traps: [ADMINS] }) }) });
            await settles();
            const luis = signedIn("luis");
            // Two odd things, and then a trap: one more that is odd would be the third of somebody's.
            for (const path of [TRICKS[0], TRICKS[1], "/old-export/"]) {
                await luis.asks(0, path);
            }
            await settles();
            const ana = somebody(OFFICE);
            // From a bookmark.
            await ana.asks(0, ADMINS, undefined, { "sec-fetch-site": "none" });
            expect([...ana.jar.keys()].filter((name) => MARKS.includes(name))).toEqual([]);
            expect(await ana.signsIn(copy, "ana"), `at copy ${copy}`).toBe(303);
            expect(await ana.isSeenAs()).toEqual(EVERYWHERE("ana"));
            expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
        }
    });

    it("lets everybody go by the first sign-in that is right, where the website only refused somebody too often, and tells the service whom", async () => {
        for (const [way, comes] of WAYS_IN) {
            const gone = [..."abcdefghijklmnopqrst"].map((letter) => `/api/${letter.repeat(3)}-part`);
            const { somebody, signedIn, settles, its } = website({ gone });
            await settles();
            const eve = signedIn("eve");
            for (const address of gone) {
                await eve.asks(0, address);
            }
            await settles();
            expect(its.held.get(OFFICES_CHROME)?.isLight, way).toBe(true);
            const ana = somebody(OFFICE);
            await comes(ana, 1, "ana");
            expect((await ana.asks(1, "/account", undefined, ELSEWHERE)).text, way).toBe("ana");
            expect(its.held.has(OFFICES_CHROME), `${way}: the browser itself, by whatever name it came`).toBe(false);
            await settles();
            expect(await ana.isSeenAs(), way).toEqual(EVERYWHERE("ana"));
            expect((await somebody(OFFICE).asks(2, "/message", "text=Hello")).text, way).toBe("a stranger says text=Hello");
        }
    });
});

describe("what the website says to a login that may be a colleague's", () => {
    it("is asked for by all that a page of theirs asks for at once, and none of it is refused", async () => {
        const { signedIn, settles, workers } = website();
        await settles();
        const ana = signedIn("ana");
        await signedIn("luis").hunts(0);
        await settles();
        const cookie = [...ana.jar].map((pair) => pair.join("=")).join("; ");
        const all = await Promise.all(Array.from({ length: 30 }, () => workers[1].fetch(visit("/api/me", { ...CHROME, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", cookie, "cf-connecting-ip": OFFICE }), {}, { waitUntil: () => undefined })));
        expect(all.map(({ status }) => status)).toEqual(Array(30).fill(200));
    });

    it.each([
        ["a page of the website's own has the browser fetch ahead", { "sec-purpose": "prefetch;prerender" }],
        ["a link in a mail or on the intranet opens", ELSEWHERE],
        ["a page elsewhere shows in a frame", { ...ELSEWHERE, "sec-fetch-dest": "iframe" }],
        ["a script of a sister website asks for", { "sec-fetch-site": "same-site", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" }],
    ] as [string, Said][])("is asked for by what %s, too: they would be logged out there", async (_, how) => {
        const { signedIn, settles } = website();
        await settles();
        const [ana, luis] = [signedIn("ana"), signedIn("luis")];
        await luis.hunts(0);
        await settles();
        for (const copy of COPIES) {
            expect((await ana.asks(copy, "/account", undefined, how)).text).toBe("ana");
            expect((await ana.asks(copy, "/", undefined, how)).text).toBe("ana");
            expect((await luis.asks(copy, "/account", undefined, how)).text).not.toBe("luis");
        }
    });

    it("is asked for a few made-up ones in an hour and no more, also where they all come at once", async () => {
        const { signedIn, settles, workers, forNothing } = website();
        await settles();
        await signedIn("luis").hunts(0);
        await settles();
        const all = await Promise.all(Array.from({ length: 200 }, () => workers[1].fetch(visit("/api/me", { ...CHROME, cookie: `session=${draw()}`, "cf-connecting-ip": OFFICE }), {}, { waitUntil: () => undefined })));
        expect(all.map(({ status }) => status)).toEqual(Array(200).fill(401));
        expect(forNothing.length).toBeLessThanOrEqual(50);
    });

    it.each([
        ["whose script asks, and is refused", "/api/me", { "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" }, 401],
        // Whoever signs in at Microsoft or Google is given a number for it, and that is another each time.
        ["that loads itself anew, and is sent on to sign in somewhere else", "/account", { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" }, 302],
    ] as [string, string, Said, number][])("is asked for though somebody left a tab open that shows another guest's cookie every half minute, %s", async (_, path, how, status) => {
        const { signedIn, somebody, settles, clock, forNothing } = website({ hasGuests: true, signsInAt: () => `https://login.elsewhere.example/authorize?state=${draw()}` });
        await settles();
        const colleagues = Array.from({ length: 12 }, (_, at) => signedIn(`colleague-${at}`));
        await signedIn("luis").hunts(0);
        await settles();
        const tab = somebody(OFFICE, CHROME, new Map([["session", draw()], ["visit", draw()]]));
        const before = forNothing.length;
        for (let time = 0; time < 60; time++) {
            clock.at += 30_000;
            expect((await tab.asks(1, path, undefined, how)).status).toBe(status);
        }
        expect(forNothing.length - before, "it is tried a few times, as anybody is, and no more").toBeLessThanOrEqual(9);
        for (const [at, one] of colleagues.entries()) {
            expect((await one.asks(1, "/account")).text).toBe(`colleague-${at}`);
        }
    });

    it("costs nobody their login where it leads to a file that lies with somebody else, and the next login came with that", async () => {
        const { signedIn, settles } = website({ isRolling: true });
        await settles();
        const [ana, luis] = [signedIn("ana"), signedIn("luis")];
        await luis.hunts(0);
        await settles();
        expect((await ana.asks(1, "/file")).status).toBe(302);
        for (let time = 0; time < 12; time++) {
            expect((await ana.asks(1, "/account")).text).toBe("ana");
        }
    });

    it("is asked for at an address that stands on the owner's list as well, before anything there is the maze's", async () => {
        // One list for many websites, and this one has a page there.
        const { signedIn, settles, its } = website({ options: { decoys: ["/account", "/mine", "/closed"] } });
        await settles();
        const [ana, luis] = [signedIn("ana"), signedIn("luis")];
        await luis.hunts(0);
        await settles();
        const before = its.told.length;
        for (const copy of [1, 2, 0]) {
            expect((await ana.asks(copy, "/account")).text, `copy ${copy}`).toBe("ana");
            expect((await luis.asks(copy, "/account")).text).not.toBe("luis");
        }
        expect(its.told.slice(before).filter(({ shown = [], tripped }) => tripped.includes("bait") && shown.length > 0).length, "none of it is held against her").toBeLessThanOrEqual(3);
    });

    it("is asked for in an office that has Internet Explorer show the pages, too", async () => {
        const EXPLORER: Said = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; WOW64; Trident/7.0; rv:11.0) like Gecko", "accept-language": "en-GB" };
        const { signedIn, settles } = website();
        await settles();
        const [ana, ida, luis] = ["ana", "ida", "luis"].map((who) => signedIn(who, {}, OFFICE, EXPLORER));
        await luis.hunts(0);
        await settles();
        for (let round = 0; round < 3; round++) {
            expect([await ana.isSeenAs(), await ida.isSeenAs(), await luis.isSeenAs()]).toEqual([EVERYWHERE("ana"), EVERYWHERE("ida"), EVERYWHERE("a stranger")]);
        }
    });

    it("is asked for though a mark of ours may be called what the website calls its login", async () => {
        let siteKey = "";
        for (let nth = 0; siteKey === "" && nth < 5000; nth++) {
            siteKey = (await markNames(`cd_called-${nth}`)).includes("session") ? `cd_called-${nth}` : "";
        }
        expect(siteKey).not.toBe("");
        for (const options of [{ siteKey }, { siteKey, loginCookies: ["session"] }]) {
            const { signedIn, settles } = website({ options });
            await settles();
            const [ana, luis] = [signedIn("ana"), signedIn("luis")];
            await luis.hunts(0);
            await settles();
            expect(await ana.isSeenAs(), JSON.stringify(options)).toEqual(EVERYWHERE("ana"));
            expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
        }
    });

    it("is what a stranger is told where the website breaks off", async () => {
        const { signedIn, settles } = website();
        await settles();
        const ana = signedIn("ana");
        await signedIn("luis").hunts(0);
        await settles();
        expect((await ana.asks(1, "/broken")).status).toBe(401);
        expect(await ana.isSeenAs(), "and nothing is held against them for it").toEqual(EVERYWHERE("ana"));
        await expect(signedIn("eva", {}, HOME).asks(1, "/broken"), "anybody else hears of it as ever").rejects.toThrow("broke off");
    });

    it("is asked for wherever strangers are sent to sign in, in the website's own language", async () => {
        for (const signsInAt of ["/acceso", "/es/entrar/", "/anmelden", "/se-connecter"]) {
            const { signedIn, settles } = website({ signsInAt });
            await settles();
            const ana = signedIn("ana");
            await signedIn("luis").hunts(0);
            await settles();
            expect(await ana.isSeenAs(), signsInAt).toEqual(EVERYWHERE("ana"));
        }
    });

    /** Somebody was caught at the first copy, and a colleague opens something at the second. */
    async function caught(kind: Kind = {}) {
        const site = website(kind);
        await site.settles();
        const [ana, luis] = [site.signedIn("ana"), site.signedIn("luis")];
        await luis.hunts(0);
        await site.settles();
        site.asked.length = 0;
        return { ...site, ana, luis };
    }

    it("is a yes where it is that they have the page already, or that theirs is elsewhere", async () => {
        const { ana } = await caught();
        expect((await ana.asks(1, "/account", undefined, { "if-none-match": '"ana"' })).status).toBe(304);
        expect((await ana.asks(1, "/")).text).toBe("ana");
        const second = await caught();
        expect((await second.ana.asks(1, "/mine")).to).toBe("/people/ana");
        expect((await second.ana.asks(1, "/")).text).toBe("ana");
    });

    it("is neither where that one thing is not theirs, and goes to nobody", async () => {
        const { ana, luis } = await caught();
        const { status, to } = await ana.asks(1, "/closed");
        expect([status, to], "what a stranger is told").toEqual([302, "/login"]);
        expect((await ana.asks(1, "/account")).text).toBe("ana");
        expect((await ana.asks(1, "/closed")).status).toBe(403);
        expect((await luis.asks(1, "/closed")).status).toBe(302);
    });

    it("costs nobody their login, where each is good for one answer", async () => {
        const { ana, luis, clock, settles, its } = await caught({ isSpent: true });
        expect((await ana.asks(1, "/closed")).status).toBe(302);
        expect((await ana.asks(1, "/account")).text).toBe("ana");
        expect(await ana.isSeenAs()).toEqual(EVERYWHERE("ana"));
        expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
        its.held.clear();
        its.logins.clear();
        clock.at += 25 * 60 * 60_000;
        await settles();
        expect(await luis.isSeenAs(), "nor him his, for the day after").toEqual(EVERYWHERE("luis"));
    });

    it("is asked for once, and what a stranger is told there as well", async () => {
        const { ana, asked } = await caught();
        await ana.asks(1, "/account");
        expect(asked).toEqual(["GET /account", "GET /account"]);
        await ana.asks(1, "/account");
        await ana.asks(2, "/pricing");
        expect(asked).toEqual(["GET /account", "GET /account", "GET /account", "GET /pricing"]);
    });
});

describe("whoever was caught", () => {
    const KINDS: [name: string, kind: Kind][] = [
        ["that keeps to one login", {}],
        ["that hands out another login with every answer", { isRolling: true }],
        ["that sends whoever has no cookie on to where they get one", { hasDoor: true }],
        ["that does both", { isRolling: true, hasDoor: true }],
        ["that goes by a token", { isToken: true }],
    ];

    it.each(KINDS)("stays out at every copy of a website %s, whatever cookies they are given meanwhile", async (_, kind) => {
        for (const hears of ["at once", "late"]) {
            const { signedIn, settles, came } = website(kind);
            await settles();
            const luis = signedIn("luis");
            await luis.asks(0, "/account");
            await luis.hunts(0);
            if (hears === "late") {
                // The others hear of it only after a while, and answer him until then.
                await luis.isSeenAs();
                await luis.isSeenAs();
            }
            await settles();
            const before = came.length;
            for (let round = 0; round < 5; round++) {
                expect(await luis.isSeenAs(), hears).toEqual(EVERYWHERE("a stranger"));
                for (const copy of COPIES) {
                    expect((await luis.asks(copy, "/")).text).not.toContain("luis");
                    expect((await luis.asks(copy, "/message", "text=x")).text).not.toContain("luis");
                }
            }
            expect(came.slice(before).filter((one) => one.includes("POST")), "nothing that he sends gets there").toEqual([]);
            expect(came.slice(before), "and nothing that he asks for").toEqual([]);
        }
    });

    it("stays out at the copy where he signed in as well as at the one that caught him", async () => {
        for (const kind of KINDS.map(([, one]) => one).filter(({ isToken }) => isToken !== true)) {
            const { somebody, settles, came } = website(kind);
            await settles();
            const luis = somebody(OFFICE);
            await luis.asks(1, "/");
            expect(await luis.signsIn(1, "luis")).toBe(303);
            expect(await luis.isSeenAs()).toEqual(EVERYWHERE("luis"));
            await luis.hunts(0);
            // The copy that saw him sign in has not heard of it yet, and goes on with him.
            await luis.asks(1, "/account");
            await luis.asks(1, "/");
            await settles();
            const before = came.length;
            for (let round = 0; round < 3; round++) {
                expect(await luis.isSeenAs(), JSON.stringify(kind)).toEqual(EVERYWHERE("a stranger"));
            }
            expect(came.slice(before)).toEqual([]);
            expect(await luis.signsIn(2, "luis"), "nor may he sign in there with the mark").not.toBe(303);
        }
    });

    it("gets nothing by a new private window, where the website gives every guest a basket", async () => {
        const { signedIn, somebody, settles } = website();
        await settles();
        await signedIn("luis").hunts(0);
        await settles();
        const again = somebody(OFFICE);
        await again.asks(1, "/");
        expect(again.jar.has("visit"), "a number of his own, as any stranger").toBe(true);
        for (let time = 0; time < 3; time++) {
            expect((await again.asks(1, "/api/basket")).status).toBe(401);
            expect((await again.asks(1, "/message", "text=order")).text).not.toContain("says");
        }
    });

    it("stays out where a script in his browser has fetched another login meanwhile, and nothing of that came by here", async () => {
        for (const isToken of [false, true]) {
            const { signedIn, settles, sessions } = website({ isToken });
            await settles();
            const luis = signedIn("luis");
            await luis.isSeenAs();
            await luis.hunts(0);
            for (let minute = 0; minute < 5; minute++) {
                const next = draw();
                sessions.set(next, "luis");
                luis.token.is = next;
                if (!isToken) {
                    luis.jar.set("session", next);
                }
                await settles();
                expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
            }
        }
    });

    it("stays out as a script that says it is a browser, and shows one login all along and nothing that it is given", async () => {
        const { signedIn, settles, sessions, somebody } = website();
        await settles();
        const { session = "" } = Object.fromEntries(signedIn("luis").jar);
        expect(sessions.get(session)).toBe("luis");
        const script = () => somebody(OFFICE, CHROME, new Map([["session", session]]));
        for (const trick of TRICKS) {
            await script().asks(0, trick);
        }
        for (let round = 0; round < 3; round++) {
            await settles();
            expect(await script().isSeenAs()).toEqual(EVERYWHERE("a stranger"));
        }
    });

    it.each(KINDS)("gets nowhere at a website %s with an empty browser, or with something else beside the login", async (_, kind) => {
        const { signedIn, somebody, settles, came } = website(kind);
        await settles();
        const luis = signedIn("luis");
        const { session = "", visit: number = "" } = Object.fromEntries(luis.jar);
        await luis.hunts(0);
        await settles();
        const before = came.length;
        for (const jar of [{}, { session }, { cart: draw(), session }, { session, cart: draw() }, { visit: draw(), session }, { visit: number }, { visit: draw() }, { visit: number, session: draw() }, { session: draw() }, { theme: "dark" }]) {
            const again = somebody(OFFICE, CHROME, new Map(Object.entries(jar)));
            expect(await again.isSeenAs(), JSON.stringify(jar)).toEqual(EVERYWHERE("a stranger"));
            for (const copy of COPIES) {
                expect((await again.asks(copy, "/message", "text=x")).text, "what they send").not.toContain("says");
            }
            expect(await again.isSeenAs(), "nor with what they were given since").toEqual(EVERYWHERE("a stranger"));
        }
        expect(came.slice(before)).toEqual([]);
    });

    it("gets no further where some of it was done without the login", async () => {
        for (const without of [0, 1, 2]) {
            const { signedIn, somebody, settles } = website();
            await settles();
            const luis = signedIn("luis");
            for (const [nth, trick] of TRICKS.entries()) {
                await (nth === without ? somebody(OFFICE) : luis).asks(0, trick);
            }
            await settles();
            expect(await luis.isSeenAs(), `the ${without + 1}. of three`).toEqual(EVERYWHERE("a stranger"));
        }
    });

    it("has only so many made-up logins tried, and none with the mark they were given", async () => {
        const { somebody, settles, forNothing } = website();
        await settles();
        const caught = somebody(OFFICE);
        await caught.signsIn(0, "luis");
        await caught.hunts(0);
        const mark = [...caught.jar].filter(([name]) => MARKS.includes(name));
        expect(mark, "he was given one with the answer to the third").toHaveLength(1);
        await settles();
        const guess = async (also: Said) => {
            for (let nth = 0; nth < 100; nth++) {
                await somebody(OFFICE, CHROME, new Map(Object.entries({ ...also, session: draw() }))).asks(1, "/account");
            }
        };
        await guess(Object.fromEntries(mark));
        expect(forNothing).toEqual([]);
        await guess({});
        expect(forNothing.length).toBeGreaterThan(0);
        expect(forNothing.length).toBeLessThanOrEqual(50);
    });

    it("can begin again with a new login of their own once, and not one after the other", async () => {
        const { signedIn, settles } = website();
        await settles();
        const seen: string[] = [];
        for (const name of ["luis", "luis-2", "luis-3", "luis-4"]) {
            const luis = signedIn(name);
            seen.push(...(await luis.isSeenAs()));
            await luis.hunts(0);
            await settles();
            expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
        }
        expect(seen).toEqual([...EVERYWHERE("luis"), ...EVERYWHERE("luis-2"), ...EVERYWHERE("a stranger"), ...EVERYWHERE("a stranger")]);
    });

    it("stays out as a program whatever it shows: a program is one, and no office", async () => {
        const python = { "user-agent": "python-requests/2.32" };
        const { signedIn, settles } = website();
        await settles();
        await signedIn("luis", {}, OFFICE, python).asks(0, TRICKS[0]);
        await settles();
        expect(await signedIn("ana", {}, OFFICE, python).isSeenAs()).toEqual(EVERYWHERE("a stranger"));
    });

    it("leaves nobody in who shows nothing the website takes, where they guessed passwords", async () => {
        const { somebody, signedIn, settles, its } = website();
        await settles();
        const guesser = somebody(OFFICE);
        for (let nth = 0; nth < 40; nth++) {
            await guesser.signsIn(0, "ana", `guess-${nth}`);
        }
        await settles();
        expect(its.held.get(OFFICES_CHROME)?.isOpen).toBe(true);
        for (const copy of [1, 2]) {
            expect(await somebody(OFFICE).signsIn(copy, "ana"), `at copy ${copy}`).not.toBe(303);
            expect((await signedIn("eva").asks(copy, "/account")).status).not.toBe(200);
        }
    });
});

describe("the mark that whoever was caught is given", () => {
    const marksOf = ({ jar }: { jar: Map<string, string> }) => [...jar.keys()].filter((name) => MARKS.includes(name));

    it.each([
        ["whoever did it, as they were", {}, false],
        ["whoever did it, where each answer brings another login", { isRolling: true }, false],
        ["the next one at the same computer, who logs in", {}, true],
    ] as [string, Kind, boolean][])("counts for an hour, as they are held: %s, is in at every copy then, and stays in", async (_, kind, isNext) => {
        const { signedIn, settles, clock, its } = website(kind);
        await settles();
        const luis = signedIn("luis");
        await luis.hunts(0);
        await settles();
        expect(marksOf(luis)).toHaveLength(1);
        expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
        if (isNext) {
            luis.jar.delete("session");
        }
        clock.at += 61 * 60_000;
        await settles();
        if (isNext) {
            expect(await luis.signsIn(1, "ana")).toBe(303);
        }
        const name = isNext ? "ana" : "luis";
        for (let hour = 0; hour < 25; hour++) {
            expect(await luis.isSeenAs(), `${hour} hours later`).toEqual(EVERYWHERE(name));
            expect((await luis.asks(hour % COPIES.length, "/message", "text=x")).text).toBe(`${name} says text=x`);
            clock.at += 60 * 60_000;
            await settles();
        }
        expect(its.held.size).toBe(0);
    });

    it("is given anew to whoever goes on, and takes the place of the one before", async () => {
        const { signedIn, settles, clock, sessions } = website();
        await settles();
        const luis = signedIn("luis");
        const given = new Set<string>();
        for (const copy of COPIES) {
            await luis.hunts(copy);
            await settles();
            expect(marksOf(luis)).toHaveLength(1);
            given.add(luis.jar.get(marksOf(luis)[0]) ?? "");
            clock.at += 50 * 60_000;
            await settles();
            // Another login of theirs, that nobody saw with what they did: by the mark alone they are known.
            const other = draw();
            sessions.set(other, "luis");
            const again = new Map([...luis.jar, ["session", other]]);
            again.forEach((value, name) => luis.jar.set(name, value));
            expect(await luis.isSeenAs(), "fifty minutes after the last thing they did").toEqual(EVERYWHERE("a stranger"));
        }
        expect(given.size).toBe(COPIES.length);
        clock.at += 11 * 60_000;
        await settles();
        expect(await luis.isSeenAs()).toEqual(EVERYWHERE("luis"));
    });

    it("keeps nobody out at home who has the same browser there and is signed in, and is over there as well before long", async () => {
        const { signedIn, settles, somebody, its, clock } = website();
        await settles();
        const luis = signedIn("luis");
        await luis.hunts(0);
        await settles();
        const [atHome, eva] = [somebody(HOME, CHROME, luis.jar), signedIn("eva", {}, HOME)];
        for (let time = 0; time < 3; time++) {
            expect(await atHome.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
            await settles();
            expect(await eva.isSeenAs()).toEqual(EVERYWHERE("eva"));
        }
        expect(its.held.size, "their owner sees both").toBe(2);
        clock.at += 61 * 60_000;
        await settles();
        expect(await atHome.isSeenAs()).toEqual(EVERYWHERE("luis"));
        expect(its.held.size).toBe(0);
    });

    it("is not given for what a browser fetches ahead: whoever wrote the links on that page is behind it", async () => {
        const { signedIn, settles } = website();
        await settles();
        const eva = signedIn("eva");
        for (const trick of [...TRICKS, ...TRICKS]) {
            expect((await eva.asks(0, trick, undefined, { "sec-purpose": "prefetch", purpose: "prefetch" })).text).not.toBe("eva");
        }
        await settles();
        expect(marksOf(eva)).toEqual([]);
        expect(await eva.isSeenAs()).toEqual(EVERYWHERE("eva"));
        expect((await eva.asks(0, "/account", undefined, { "sec-fetch-site": "cross-site" })).text, "nor when they come back from where they paid").toBe("eva");
    });

    it("is none of what they show, so that whoever goes on for a while is still one person, and a colleague stays in", async () => {
        const { signedIn, settles, clock } = website();
        await settles();
        const [ana, luis] = [signedIn("ana"), signedIn("luis")];
        for (let quarter = 0; quarter < 4; quarter++) {
            await luis.hunts(quarter % 2);
            await settles();
            expect(await ana.isSeenAs(), `after ${quarter} quarters of an hour`).toEqual(EVERYWHERE("ana"));
            expect(await luis.isSeenAs()).toEqual(EVERYWHERE("a stranger"));
            clock.at += 14 * 60_000;
            await settles();
        }
        // He throws it away now and then, and is given another one.
        marksOf(luis).forEach((name) => luis.jar.delete(name));
        await luis.hunts(1);
        await settles();
        expect(await ana.isSeenAs()).toEqual(EVERYWHERE("ana"));
    });

    it.each(["the plugin saw him log in", "it did not"])("gets nobody past that they are held by a word behind an address, where %s", async (seen) => {
        const { somebody, signedIn, settles, came } = website();
        await settles();
        const isSeen = seen === "the plugin saw him log in";
        const luis = isSeen ? somebody(OFFICE) : signedIn("luis");
        if (isSeen) {
            expect(await luis.signsIn(0, "luis")).toBe(303);
        }
        await luis.hunts(0);
        await settles();
        const before = came.length;
        for (const copy of COPIES) {
            for (const path of ["/account/logout", "/message/logout", "/logout", "/api/me?key=aaaaaaaaaa", "/api/auth/session?code=aaaaaaaaaa", "/account/verify?token=aaaaaaaaaa"]) {
                await luis.asks(copy, path);
                await luis.asks(copy, path, "text=x");
            }
        }
        // An address for signing in is a door for whoever comes next at that computer. Only the copy that caught him, and never saw what he is signed in with, takes him for that one, a few times in an hour.
        expect(came.slice(before).filter((one) => !isSeen && /^luis POST \/(?:api\/auth\/session|account\/verify)$/.test(one)).length).toBeLessThanOrEqual(3);
        expect(came.slice(before).filter((one) => isSeen || !/^luis POST \/(?:api\/auth\/session|account\/verify)$/.test(one))).toEqual([]);
    });

    it("lets the next one at the same computer log in at the copy that caught the one before, once nothing of that login is left there", async () => {
        const { signedIn, settles } = website();
        await settles();
        const luis = signedIn("luis");
        await luis.asks(0, "/account");
        await luis.hunts(0);
        await settles();
        luis.jar.delete("session");
        expect(await luis.signsIn(0, "ana")).toBe(303);
        expect((await luis.asks(0, "/account")).text).toBe("ana");
        expect((await luis.asks(0, "/message", "text=x")).text).toBe("ana says text=x");
    });

    it("goes out with nothing that may be kept on the way for somebody else", async () => {
        for (const [paths, options] of [[[...TRICKS, ...TRICKS, "/", "/account"], {}], [["/old-shop/", "/", "/account"], { isAttacker: ({ url }) => url.includes("/old-shop/") }], [["/old-1/", "/old-2/", "/old-3/"], { tripwires: ["/old-1/", "/old-2/", "/old-3/"] }]] as [string[], Partial<MazeOptions>][]) {
            const { signedIn, somebody, settles } = website({ isKept: true, options });
            await settles();
            const luis = signedIn("luis");
            const given = [];
            for (const path of paths) {
                const answer = await luis.asks(0, path);
                if (answer.lines.some((line) => MARKS.some((name) => line.startsWith(`${name}=`)))) {
                    given.push(answer.keeps);
                }
            }
            expect(given, paths[0]).toHaveLength(1);
            expect(given[0], paths[0]).toMatch(/no-store|private/);
            expect(given[0], paths[0]).not.toContain("public");
            expect((await somebody(HOME).asks(0, "/")).keeps, "everybody else's is as the website says").toBe("public, max-age=3600");
        }
    });
});

describe("what is told of that", () => {
    it("is told only of whoever is locked out, by codes that nobody can read, and never of a colleague", async () => {
        const { signedIn, settles, its } = website();
        await settles();
        const [ana, luis] = [signedIn("ana", { theme: "dark" }), signedIn("luis")];
        const [anas, his] = [ana, luis].map(({ jar }) => [...jar.values()].filter((value) => value.length > 20));
        await ana.asks(0, TRICKS[0]);
        expect(its.told.every((one) => one.shown === undefined), "one odd link is held against nobody").toBe(true);
        its.told.length = 0;
        // Ten minutes later nobody counts that any more.
        for (let minute = 0; minute < 11; minute++) {
            await settles();
        }
        await luis.hunts(0);
        await settles();
        await ana.isSeenAs();
        await luis.isSeenAs();
        const shown = new Set(its.told.flatMap((one) => one.shown ?? []));
        expect(shown.size, "his login and his number").toBe(2);
        expect([...shown].every((code) => /^[0-9a-f]{16}$/.test(code))).toBe(true);
        const all = JSON.stringify(its.told);
        [...anas, ...his].forEach((value) => expect(all).not.toContain(value));
    });

    it("is told to no service that does not know of it, and then everybody with that name is out at the others, as before", async () => {
        const { signedIn, settles, its } = website({ its: service({ knows: false }) });
        await settles();
        const ana = signedIn("ana");
        await signedIn("luis").hunts(0);
        await settles();
        expect(its.told.every((one) => one.shown === undefined)).toBe(true);
        expect((await ana.isSeenAs()).slice(1)).toEqual(["a stranger", "a stranger"]);
    });

    it("counts for nothing where the service says something odd", async () => {
        const odd = [null, "all", 7, [], true, { "not a name": ["x"] }, { [OFFICES_CHROME]: "none" }, { [OFFICES_CHROME]: [7, null, "x"] }, { [OFFICES_CHROME]: null }, { [OFFICES_CHROME]: ["session=9f86d081"] }];
        for (const shown of odd) {
            const { signedIn, settles } = website({ its: service({ says: (list) => ({ ...list, shown }) }) });
            await settles();
            const [ana, luis] = [signedIn("ana"), signedIn("luis")];
            await luis.hunts(0);
            await settles();
            expect(await luis.isSeenAs(), JSON.stringify(shown)).toEqual(EVERYWHERE("a stranger"));
            expect((await ana.isSeenAs()).slice(1), JSON.stringify(shown)).toEqual(["a stranger", "a stranger"]);
        }
    });
});

describe("somebody who is signed in, with an old bookmark to an address on the owner's list", () => {
    it.each([["hands out another login with every answer, and forgets the last one", { isSpent: true }], ["keeps to one", {}]] as [string, Kind][])("sees the website's own answer and stays signed in, where it %s", async (_, kind) => {
        const { signedIn, settles, its } = website({ ...kind, gone: ["/old-admin/", "/backup.zip"], options: { decoys: ["/old-admin/", "/backup.zip"] } });
        await settles();
        const ana = signedIn("ana");
        expect((await ana.asks(0, "/account")).text).toBe("ana");
        const before = its.told.length;
        const opened = await ana.asks(0, "/old-admin/", undefined, { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" });
        expect([opened.status, opened.text]).toEqual([404, "nothing here"]);
        expect((await ana.asks(0, "/account")).text, "the login that came with it is there").toBe("ana");
        expect(its.told.slice(before).map(({ tripped }) => tripped), "its owner sees that somebody went there").toEqual([["bait"]]);
    });
});
