import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { createMaze, type MazeContext, type Pack, TEST_HEADER } from "../src/core.js";
import { INNER_HEADER, isInnerToken, sendThrough } from "../src/inner.js";
import { mazeProxy } from "../src/next.js";
import { mazeNode } from "../src/node.js";
import { CLEAN_ENOUGH } from "../src/weigh.js";
import { ENDPOINT, type FakeMaze, fakeMaze, mazeCalls, NAME, pack, quiet, settled, sha256, SITE_KEY, visit, warmed } from "./helpers.js";

/** What a browser says of a request one of this website's own pages made. */
const PAGE = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/131", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
/** A program: a script, an app, an agent's tools. It says none of that. */
const PROGRAM = { "user-agent": "python-requests/2.32" };

/** The demo shop: a few pages, a few addresses for the signed-in, and its own "not found" for the rest. */
function shopAnswer(pathname: string, signedIn: boolean): Response {
    if (pathname === "/" || pathname === "/pricing") {
        return new Response("<h1>Shop</h1>", { headers: { "content-type": "text/html" } });
    }
    if (/^\/api\/(?:orders|profile|wishlist|cart|messages|team|reviews|reports)(?:\/|$)/.test(pathname)) {
        return signedIn ? new Response("[]", { headers: { "content-type": "application/json" } }) : new Response('{"error":"Sign in first."}', { status: 401 });
    }
    return new Response("the shop's own not-found page", { status: 404 });
}

interface Site {
    context: MazeContext;
    askedAbout: string[];
    shown: [string, string][];
    /** What was sent on to the website through the plugin, and the context of one request that can be. */
    sentOn: string[];
    of: (request: Request) => MazeContext;
}

function website(clientIp = "203.0.113.9"): Site {
    const site: Site = {
        askedAbout: [],
        shown: [],
        context: { clientIp },
        sentOn: [],
        of: (request) => ({
            ...site.context,
            through: async () => {
                const url = new URL(request.url);
                site.sentOn.push(url.pathname + url.search);
                return shopAnswer(url.pathname, request.headers.has("cookie"));
            },
        }),
    };
    site.context.own = async (pathname) => {
        site.askedAbout.push(pathname);
        return shopAnswer(pathname, false).status;
    };
    site.context.outside = async (pathname, method) => {
        site.shown.push([pathname, method]);
        return shopAnswer(pathname, false);
    };
    return site;
}

function start(current: Pack = pack(), more: Partial<Parameters<typeof createMaze>[0]> = {}) {
    const maze = fakeMaze(current);
    maze.mazeResponse = () => Response.json({ pass: true });
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet, ...more }));
    return { maze, plugin };
}

const lastTold = (maze: FakeMaze) => mazeCalls(maze).at(-1)?.body;
const GUESSES = ["search", "health", "version", "status", "metrics"].map((name) => `/api/${name}`);
const GATED = ["orders", "profile", "wishlist", "cart", "messages"].map((name) => `/api/${name}`);

describe("one of the website's own pages, in a person's browser", () => {
    it("holds nobody, where a careless page asks for a dozen things that are not there or not its visitor's", async () => {
        const { maze, plugin } = start();
        const site = website();
        const addresses = [...GUESSES, ...GATED, "/api/a", "/api/b"];
        for (const address of [...addresses, ...addresses]) {
            const request = visit(address, PAGE);
            const shown = await plugin.handle(request, site.of(request));
            // The first few go straight to the website. What comes after them does so through the plugin, and is answered the same (people.test.ts).
            expect(shown === null ? null : await shown.text(), address).toBe(shown === null ? null : await (await site.of(request).through?.())?.text());
        }
        expect(site.askedAbout).toEqual([]);
        expect(mazeCalls(maze)).toHaveLength(0);
    });
});

describe("a program with no sign-in", () => {
    it("is held once it has asked for five different addresses under the API that are not there", async () => {
        const { maze, plugin } = start();
        const site = website();
        const ask = (request: Request) => plugin.handle(request, site.of(request));
        for (const address of [...GUESSES.slice(0, 4), `${GUESSES[4]}?debug=1`]) {
            expect(mazeCalls(maze)).toHaveLength(0);
            // Each is the website's own answer, to the very question that was asked.
            const shown = await ask(visit(address, PROGRAM));
            expect([shown?.status, await shown?.text()], address).toEqual([404, "the shop's own not-found page"]);
        }
        // The fifth is the one that makes it a hunt.
        expect(lastTold(maze)).toEqual({
            method: "GET",
            path: GUESSES[4],
            query: "?debug=1",
            ip: "203.0.113.9",
            userAgent: "python-requests/2.32",
            headers: {},
            bodyBase64: "",
            observe: true,
            held: true,
            tripped: ["walked"],
            lure: false,
            visitor: NAME,
            address: NAME,
            watch: false,
        });
        // Each reached the website once, as it was asked, and the website was asked nothing else.
        expect(site.sentOn).toEqual([...GUESSES.slice(0, 4), `${GUESSES[4]}?debug=1`]);
        expect(site.askedAbout).toEqual([]);
        // From now on it is held.
        expect((await ask(visit("/api/orders?id=1041", { ...PROGRAM, cookie: "session=stolen" })))?.status).toBe(401);
        expect(site.shown.map(([address]) => address)).toEqual(["/api/orders", "/"]);
        expect(site.sentOn).toHaveLength(5);
    });

    it("is held once it has been refused at five different addresses", async () => {
        const { maze, plugin } = start();
        const site = website();
        for (const address of GATED) {
            expect(mazeCalls(maze)).toHaveLength(0);
            const request = visit(address, PROGRAM);
            expect((await plugin.handle(request, site.of(request)))?.status).toBe(401);
        }
        expect(lastTold(maze)).toMatchObject({ path: GATED[4], held: true, tripped: ["refused"] });
    });

    it("may ask for the same thing as often as it likes, and for what the website has", async () => {
        const { maze, plugin } = start();
        const site = website();
        for (let again = 0; again < 30; again++) {
            // A monitor that asks whether the shop is up, and something that keeps asking for an address that is gone.
            for (const [address, status] of [["/api/search", 404], ["/api/orders", 401], ["/pricing", null]] as const) {
                const request = visit(address, PROGRAM);
                expect((await plugin.handle(request, site.of(request)))?.status ?? null).toBe(status);
            }
        }
        expect(mazeCalls(maze)).toHaveLength(0);
        expect(site.askedAbout).toEqual([]);
    });

    it("never has what it sends to change something touched, or sent twice", async () => {
        const { maze, plugin } = start();
        const site = website();
        for (const address of [...GUESSES, ...GATED]) {
            for (const method of ["POST", "PUT", "DELETE"]) {
                const request = visit(address, PROGRAM, method, method === "DELETE" ? undefined : "{}");
                expect(await plugin.handle(request, site.of(request))).toBeNull();
            }
        }
        expect([site.sentOn, site.askedAbout, mazeCalls(maze)]).toEqual([[], [], []]);
    });

    it("is left be over pages until it roams, and then held only after a good many that are not there", async () => {
        const { maze, plugin } = start();
        const site = website();
        const ask = (page: string) => {
            const request = visit(page, PROGRAM);
            return plugin.handle(request, site.of(request));
        };
        // Four pages: something that fetches a page or two is not looked at.
        for (const page of ["/old-1", "/old-2", "/old-3", "/old-4"]) {
            expect(await ask(page)).toBeNull();
        }
        expect(site.sentOn).toEqual([]);
        // From the fifth on its answers are. A crawler following old links finds a dozen gone and is still left be.
        for (let number = 5; number <= 19; number++) {
            expect(mazeCalls(maze)).toHaveLength(0);
            expect((await ask(`/old-${number}`))?.status, `/old-${number}`).toBe(404);
        }
        // Fifteen that the website does not have: that is walking it.
        expect(lastTold(maze)).toMatchObject({ path: "/old-19", tripped: ["walked"] });
    });

    it("is only asked about once it roams, where nothing can be sent on, and never with a question it did not ask", async () => {
        const { maze, plugin } = start();
        const site = website();
        // A job that calls one address every minute is never asked for twice.
        for (let again = 0; again < 9; again++) {
            expect(await plugin.handle(visit("/api/cron", PROGRAM), site.context)).toBeNull();
        }
        // Without its query the address says "wrong", or "not there". That is no answer to what was asked.
        for (const address of [...GUESSES, ...GATED]) {
            expect(await plugin.handle(visit(`${address}?q=x`, { "user-agent": "app/1" }), site.context)).toBeNull();
        }
        expect(site.askedAbout).toEqual([]);
        const hunter = { "user-agent": "python-httpx/0.27" };
        const names = ["notes", "jobs", "queue", "cache", "mail", "tasks", "events", "hooks", "plans"];
        // What is under the API may do something every time it is asked: that is never asked for beside the visitor's own request.
        for (const name of names) {
            expect(await plugin.handle(visit(`/api/${name}`, { "user-agent": "app/2" }), site.context), name).toBeNull();
        }
        expect(site.askedAbout).toEqual([]);
        const guesses = Array.from({ length: 19 }, (_, number) => `/old/${names[number % names.length]}-${"abcdefghijklmnopqrs"[number]}`);
        for (const address of guesses.slice(0, 18)) {
            expect(await plugin.handle(visit(address, hunter), site.context), address).toBeNull();
        }
        // From here on it is held, and this one is answered as an outsider is.
        expect((await plugin.handle(visit(guesses[18], hunter), site.context))?.status).toBe(404);
        expect(site.askedAbout).toEqual(guesses.slice(4));
        expect(lastTold(maze)).toMatchObject({ path: guesses[18], tripped: ["walked"], held: true });
    });

    it("is not weighed where the plugin cannot tell who it is, or it is the owner's own check", async () => {
        const mark = await sha256(`cantic-decoy-test:${SITE_KEY}`);
        for (const from of [{ clientIp: "10.0.0.5" }, { clientIp: "203.0.113.9", vouched: false }, { clientIp: "" }]) {
            const { maze, plugin } = start();
            const site = website();
            for (const address of [...GUESSES, ...GATED]) {
                expect(await plugin.handle(visit(address, PROGRAM), { ...site.context, ...from })).toBeNull();
            }
            expect(mazeCalls(maze)).toHaveLength(0);
        }
        const { maze, plugin } = start();
        const site = website();
        for (const address of [...GUESSES, ...GATED]) {
            expect(await plugin.handle(visit(address, { ...PROGRAM, [TEST_HEADER]: mark }), site.context)).toBeNull();
        }
        expect(mazeCalls(maze)).toHaveLength(0);
    });
});

describe("a signed-in program, where the platform does not show the plugin the answer", () => {
    /** A website whose answers the plugin only sees for what it sends on through itself. */
    function behind(statusOf: (pathname: string) => number) {
        const site = website();
        const through: { asked: string[] } = { asked: [] };
        const sentOn = (request: Request) => async () => {
            const url = new URL(request.url);
            through.asked.push(`${request.method} ${url.pathname}${url.search}`);
            return new Response(`the shop's answer to ${url.pathname}`, { status: statusOf(url.pathname), headers: { "set-cookie": "seen=1", "content-encoding": "gzip", "x-shop": "yes" } });
        };
        const ask = (plugin: ReturnType<typeof createMaze>, request: Request) => plugin.handle(request, { ...site.context, through: sentOn(request) });
        return { site, through, ask };
    }
    const signedIn = { ...PROGRAM, cookie: "session=low-privilege" };
    const STAFF = ["stats", "doctors", "users", "plans", "roles", "exports", "logs", "queue"].map((name) => `/api/staff-${name}`);

    it("has its requests sent on through the plugin, and is held once it has been refused at eight different addresses", async () => {
        const { maze, plugin } = start();
        const { site, through, ask } = behind(() => 403);
        for (const address of STAFF.slice(0, 7)) {
            const shown = await ask(plugin, visit(`${address}?x=1`, signedIn));
            // The website's own answer comes back whole: what it said, and the cookie it set.
            expect([shown?.status, await shown?.text(), shown?.headers.get("set-cookie"), shown?.headers.get("x-shop")], address).toEqual([403, `the shop's answer to ${address}`, "seen=1", "yes"]);
            expect(shown?.headers.get("content-encoding")).toBeNull();
        }
        expect(mazeCalls(maze)).toHaveLength(0);
        // The eighth is still the website's own answer: the website had already given it.
        expect((await ask(plugin, visit(STAFF[7], signedIn)))?.status).toBe(403);
        expect(lastTold(maze)).toMatchObject({ path: STAFF[7], held: true, observe: true, tripped: ["refused"] });
        expect(through.asked).toEqual([...STAFF.slice(0, 7).map((address) => `GET ${address}?x=1`), `GET ${STAFF[7]}`]);
        // After that nothing of its goes through: it is shown the outside view, and what it posts is turned away as a stranger's is.
        expect((await ask(plugin, visit("/api/orders?id=7", signedIn)))?.status).toBe(401);
        expect(site.shown.map(([address]) => address)).toEqual(["/api/orders", "/"]);
        expect((await ask(plugin, visit("/api/orders", signedIn, "POST", "{}")))?.status).toBe(401);
        expect(through.asked).toHaveLength(8);
        expect(site.shown.slice(-2)).toEqual([["/api/orders", "GET"], ["/api/orders", "OPTIONS"]]);
    });

    it("is left alone once the website has given it what it asked for often enough", async () => {
        const { maze, plugin } = start();
        const { through, ask } = behind(() => 200);
        // An app, signed in, using the shop: every answer is a yes.
        const read = async (address: string) => {
            const shown = await ask(plugin, visit(address, signedIn));
            expect(shown === null || shown.status === 200).toBe(true);
        };
        for (let number = 0; number < CLEAN_ENOUGH; number++) {
            await read("/api/orders");
        }
        expect(through.asked).toHaveLength(CLEAN_ENOUGH);
        for (let again = 0; again < 50; again++) {
            await read("/api/orders");
        }
        // Only the first twenty went through the plugin. The rest went straight to the shop.
        expect(through.asked).toHaveLength(CLEAN_ENOUGH);
        expect(mazeCalls(maze)).toHaveLength(0);
    });

    it("is still looked at where it goes on to what nobody was given before, and at one in eight of its records after the third", async () => {
        const { maze, plugin } = start();
        let mayHave = true;
        const { through, ask } = behind((pathname) => (mayHave || pathname === "/api/orders" ? 200 : 403));
        for (let number = 0; number < CLEAN_ENOUGH; number++) {
            await ask(plugin, visit("/api/orders", signedIn));
        }
        await ask(plugin, visit("/api/orders/1", signedIn));
        through.asked.length = 0;
        for (let number = 1; number <= 40; number++) {
            await ask(plugin, visit(`/api/orders/${number}`, signedIn));
        }
        // The first three of a walk are anybody's.
        expect(through.asked).toHaveLength(4);
        // Behaving well first does not buy it half an hour to look around in.
        through.asked.length = 0;
        mayHave = false;
        for (const address of STAFF) {
            await ask(plugin, visit(address, signedIn));
        }
        expect(through.asked).toHaveLength(STAFF.length);
        expect(lastTold(maze)).toMatchObject({ path: STAFF[7], held: true, tripped: ["refused"] });
    });

    it("is handed what Next.js has lying ready by Next.js itself, and has it counted all the same", async () => {
        const { plugin, maze } = start();
        const { site } = behind(() => 404);
        const ready = async () => new Response("not here", { status: 404, headers: { "x-nextjs-cache": "HIT", "content-length": "8" } });
        for (const number of [1, 2, 3, 4]) {
            expect(await plugin.handle(visit(`/api/none-${number}`, signedIn), { ...site.context, through: ready })).toBeNull();
        }
        expect(mazeCalls(maze)).toHaveLength(0);
        await plugin.handle(visit("/api/none-5", signedIn), { ...site.context, through: ready });
        expect(lastTold(maze)).toMatchObject({ held: true, tripped: ["walked"] });
        // What was made for it alone is only made once, and says how long it is where the website did.
        const made = await start().plugin.handle(visit("/api/report", signedIn), { ...site.context, through: async () => new Response("a report", { headers: { "content-length": "8" } }) });
        expect([await made?.text(), made?.headers.get("content-length")]).toEqual(["a report", "8"]);
        const pressed = await start().plugin.handle(visit("/api/report", signedIn), { ...site.context, through: async () => new Response("a report", { headers: { "content-length": "3", "content-encoding": "gzip" } }) });
        expect([pressed?.headers.get("content-length"), pressed?.headers.get("content-encoding")]).toEqual([null, null]);
    });

    it("has the website's own proxy run once: what that gave along with a page that lies ready goes out", async () => {
        const { site } = behind(() => 200);
        // It made the sign-in new, and the old one is good for nothing now.
        const renewed = async () => new Response("orders", { headers: { "x-nextjs-prerender": "1", "x-nextjs-cache": "HIT", "set-cookie": "session=renewed; HttpOnly" } });
        const own = await start().plugin.handle(visit("/api/orders", signedIn), { ...site.context, through: renewed, hasProxy: true });
        expect([await own?.text(), own?.headers.getSetCookie()]).toEqual(["orders", ["session=renewed; HttpOnly"]]);
        // Without one nothing of the website's ran, and Next.js hands it out itself.
        expect(await start().plugin.handle(visit("/api/orders", signedIn), { ...site.context, through: renewed })).toBeNull();
    });

    it("steps out of the way when a request it sends on does not reach the website", async () => {
        let clock = Date.now();
        const { maze, plugin } = start(pack(), { now: () => clock });
        const site = website();
        let tried = 0;
        const lost = async () => {
            tried++;
            return null;
        };
        // The request is still whole: it goes the usual way. And the next ones are not sent on at all.
        expect(await plugin.handle(visit("/api/staff-stats", signedIn), { ...site.context, through: lost })).toBeNull();
        expect(await plugin.handle(visit("/api/staff-users", signedIn), { ...site.context, through: lost })).toBeNull();
        expect(tried).toBe(1);
        // One may get lost on its way: a moment later it is tried again, and after more in a row it is left alone for longer.
        const triedAfter = async (seconds: number) => {
            clock += seconds * 1000;
            await plugin.handle(visit("/api/staff-stats", signedIn), { ...site.context, through: lost });
            return tried;
        };
        expect([await triedAfter(5), await triedAfter(19), await triedAfter(1), await triedAfter(79), await triedAfter(1)]).toEqual([2, 2, 3, 3, 4]);
        // A network in front of the website that asks who is there is no answer of the website's either.
        clock += 10 * 60_000 + 1;
        const challenged = async () => new Response("Just a moment...", { status: 403, headers: { "cf-mitigated": "challenge" } });
        expect(await plugin.handle(visit("/api/staff-stats", signedIn), { ...site.context, through: challenged })).toBeNull();
        expect(await plugin.handle(visit("/api/staff-users", signedIn), { ...site.context, through: async () => Promise.reject(new Error("down")) })).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(0);
    });

    it("sends on nothing of a page's own doing, of a visitor it holds, or where it was told the answers are shown", async () => {
        const { plugin } = start();
        const { through, ask } = behind(() => 403);
        const site = website();
        expect(await ask(plugin, visit("/api/staff-stats", { ...PAGE, cookie: "session=a-customer" }))).toBeNull();
        expect(await ask(plugin, visit("/logo.png", signedIn))).toBeNull();
        expect(await plugin.handle(visit("/api/staff-stats", signedIn), { ...site.context, answers: true, through: async () => new Response("no") })).toBeNull();
        expect(through.asked).toEqual([]);
    });
});

describe("a platform that shows the plugin how the website answered", () => {
    const told = (plugin: ReturnType<typeof createMaze>, site: Site, request: Request, status: number, more: Partial<MazeContext> = {}) => plugin.answered(request, { ...site.context, answers: true, ...more }, status);

    it("has every answer to a program counted, with nothing asked and nothing sent on", async () => {
        const { maze, plugin } = start();
        const site = website();
        await plugin.handle(visit("/", PROGRAM), { ...site.context, answers: true });
        for (const address of GUESSES) {
            const request = visit(address, PROGRAM);
            expect(await plugin.handle(request, { ...site.context, answers: true })).toBeNull();
            await told(plugin, site, request, 404);
        }
        expect(site.askedAbout).toEqual([]);
        expect(lastTold(maze)).toMatchObject({ path: GUESSES[4], held: true, observe: true, tripped: ["walked"] });
        expect((await plugin.handle(visit("/api/orders", PROGRAM), { ...site.context, answers: true }))?.status).toBe(401);
    });

    it("takes ten wrong sign-ins for hammering the sign-in, and ten records it was not given for walking through records", async () => {
        const one = start();
        const site = website();
        await one.plugin.handle(visit("/", PROGRAM), { ...site.context, answers: true });
        for (let attempt = 0; attempt < 10; attempt++) {
            await told(one.plugin, site, visit("/api/login", PROGRAM, "POST", "{}"), 401);
        }
        expect(lastTold(one.maze)).toMatchObject({ method: "POST", path: "/api/login", bodyBase64: "", tripped: ["sign-in"], held: true });

        const two = start();
        await two.plugin.handle(visit("/", PROGRAM), { ...site.context, answers: true });
        for (let record = 0; record < 10; record++) {
            await told(two.plugin, site, visit(`/api/patients/${500 + record}/history`, { ...PROGRAM, cookie: "session=its-own" }), 403);
        }
        expect(lastTold(two.maze)).toMatchObject({ path: "/api/patients/509/history", tripped: ["census"], held: true });
    });

    it("counts nothing of what the handler leaves alone", async () => {
        const mark = await sha256(`cantic-decoy-test:${SITE_KEY}`);
        const { maze, plugin } = start(pack(), { never: ["/api/never/"], sessionCookies: ["sid"] });
        const site = website();
        await plugin.handle(visit("/", PROGRAM), { ...site.context, answers: true });
        const quietly: [string, Record<string, string>, Partial<MazeContext>][] = [
            ["/api/a", PAGE, {}],
            ["/assets/a.js", PROGRAM, {}],
            ["/api/never/a", PROGRAM, {}],
            ["/api/a", { ...PROGRAM, cookie: "sid=abc" }, {}],
            ["/api/a", { ...PROGRAM, [TEST_HEADER]: mark }, {}],
            ["/api/a", { ...PAGE, "sec-fetch-site": "cross-site" }, {}],
            ["/.env", PROGRAM, {}],
            ["/api/a", PROGRAM, { clientIp: "10.0.0.5" }],
            ["/api/a", PROGRAM, { vouched: false }],
        ];
        for (const [address, headers, more] of quietly) {
            for (let number = 0; number < 12; number++) {
                await told(plugin, site, visit(`${address}${address.endsWith("a") ? number : ""}`, headers), 404, more);
            }
        }
        expect(mazeCalls(maze)).toHaveLength(0);
        // And before the plugin has its list, or with the hunt off, it counts nothing at all.
        const off = start(pack({ hunt: false }));
        await off.plugin.handle(visit("/", PROGRAM), { ...site.context, answers: true });
        // One that has just started, and has asked for no list yet.
        const coldMaze = fakeMaze(pack());
        const cold = { maze: coldMaze, plugin: createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: coldMaze.fetch, ...quiet }) };
        for (const address of GUESSES) {
            await told(off.plugin, site, visit(address, PROGRAM), 404);
            await told(cold.plugin, site, visit(address, PROGRAM), 404);
        }
        expect(mazeCalls(off.maze)).toHaveLength(0);
        expect(mazeCalls(cold.maze)).toHaveLength(0);
    });
});

describe("a request sent on to the website itself", () => {
    const SHOP = new URL("https://shop.example/");

    it("goes as it came, to the website's own address, and leaves the request whole", async () => {
        const sent: Request[] = [];
        const doFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            sent.push(new Request(String(input), init));
            expect(init?.redirect).toBe("manual");
            return new Response("ok");
        }) as typeof fetch;
        const request = new Request("https://shop.example/api/orders?id=7&x=%27", {
            method: "POST",
            headers: { cookie: "session=abc", authorization: "Bearer t", "content-type": "application/json", "content-length": "10", "x-custom": "kept", connection: "keep-alive" },
            body: '{"item":3}',
        });
        expect(await (await sendThrough(request, SHOP, "inner-token", doFetch))?.text()).toBe("ok");
        expect(sent[0].url).toBe("https://shop.example/api/orders?id=7&x=%27");
        expect(sent[0].method).toBe("POST");
        expect(await sent[0].text()).toBe('{"item":3}');
        expect([sent[0].headers.get("cookie"), sent[0].headers.get("authorization"), sent[0].headers.get("x-custom"), sent[0].headers.get(INNER_HEADER)]).toEqual(["session=abc", "Bearer t", "kept", "inner-token"]);
        expect(sent[0].headers.get("connection")).toBeNull();
        // The request can still go the usual way.
        expect(request.bodyUsed).toBe(false);
        expect(await request.text()).toBe('{"item":3}');
    });

    it("goes nowhere but the website: not where the request says it is for, and not where its address could be read as", async () => {
        const sent: string[] = [];
        const doFetch = (async (input: RequestInfo | URL) => {
            sent.push(String(input));
            return new Response("ok");
        }) as typeof fetch;
        // The request names another website as the one it is for. The website's own address is what counts.
        await sendThrough(new Request("https://evil.example/api/orders?id=7", { headers: { cookie: "session=abc" } }), SHOP, "inner-token", doFetch);
        expect(sent).toEqual(["https://shop.example/api/orders?id=7"]);
        expect(await sendThrough(new Request("https://shop.example//evil.example/api/x"), SHOP, "inner-token", doFetch)).toBeNull();
        expect(sent).toHaveLength(1);
    });

    it("leaves what is no text as it is", async () => {
        const sent: unknown[] = [];
        const doFetch = (async (_: RequestInfo | URL, init?: RequestInit) => {
            sent.push(init?.body);
            return new Response("ok");
        }) as typeof fetch;
        await sendThrough(new Request("https://shop.example/api/login", { method: "POST", body: new Uint8Array([31, 139, 0, 255]) }), SHOP, "inner-token", doFetch);
        expect(sent).toEqual([new Uint8Array([31, 139, 0, 255])]);
    });

    it("is not sent when what it carries is too large to hold, or when sending fails", async () => {
        const doFetch = (async () => new Response("ok")) as typeof fetch;
        const large = new Request("https://shop.example/api/login", { method: "POST", body: "x".repeat(64 * 1024 + 1) });
        expect(await sendThrough(large, SHOP, "inner-token", doFetch)).toBeNull();
        expect(large.bodyUsed).toBe(false);
        const declared = new Request("https://shop.example/api/upload", { method: "POST", headers: { "content-length": "99999999" }, body: "x" });
        expect(await sendThrough(declared, SHOP, "inner-token", doFetch)).toBeNull();
        const failing = (async () => Promise.reject(new Error("down"))) as typeof fetch;
        expect(await sendThrough(new Request("https://shop.example/api/x"), SHOP, "inner-token", failing)).toBeNull();
    });
});

describe("Next.js: a program's request goes through the proxy to the website itself", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    /** A Next.js website: the maze service on one side, the site's own answers on the other. */
    function nextSite(statusOf: (url: URL, request: Request) => number, options: Parameters<typeof mazeProxy>[0] = {}) {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const reached: Request[] = [];
        const fetchBoth = (async (input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).startsWith(ENDPOINT)) {
                return maze.fetch(input, init);
            }
            const request = new Request(String(input), init);
            reached.push(request);
            return new Response(`the site at ${new URL(request.url).pathname}`, { status: statusOf(new URL(request.url), request) });
        }) as typeof fetch;
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fetchBoth, ...quiet, ...options });
        return { maze, reached, run };
    }
    const program = { "x-real-ip": "203.0.113.9", "user-agent": "python-requests/2.32", cookie: "session=low-privilege" };

    it("counts what a signed-in program is refused on Vercel, and holds it", async () => {
        vi.stubEnv("VERCEL", "1");
        const { maze, reached, run } = nextSite(() => 403);
        // A plugin that has just started lets its first visitor through and fetches its list meanwhile.
        await run(visit("/", { "x-real-ip": "198.51.100.200" }));
        await settled();
        reached.length = 0;
        // What it sends to change something is the website's alone.
        expect(await run(visit("/api/staff-0?x=1", { ...program, "content-length": "16" }, "POST", '{"role":"admin"}'))).toBeUndefined();
        expect(reached).toHaveLength(0);
        const first = await run(visit("/api/staff-0?x=1", program));
        expect([first?.status, await first?.text()]).toEqual([403, "the site at /api/staff-0"]);
        // It went on as it came: to this website, with its cookie and its query, and the plugin's own mark.
        expect(reached[0].url).toBe("https://shop.acme-store.com/api/staff-0?x=1");
        expect([reached[0].method, reached[0].headers.get("cookie"), await isInnerToken(SITE_KEY, reached[0].headers.get(INNER_HEADER), Date.now())]).toEqual(["GET", "session=low-privilege", true]);
        for (let number = 1; number < 8; number++) {
            expect((await run(visit(`/api/staff-${number}`, program)))?.status).toBe(403);
        }
        expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ path: "/api/staff-7", held: true, tripped: ["refused"] });
        // Held: the next thing it asks for is fetched for it signed out, and without what could be more than it looks like.
        await run(visit("/api/orders?page=2&id=7", program));
        // (The first page is read after it, for whether the website links to what was left out.)
        expect(reached.slice(-2).map((request) => request.url)).toEqual(["https://shop.acme-store.com/api/orders?page=2", "https://shop.acme-store.com/"]);
        expect(reached.at(-1)?.headers.get("cookie")).toBeNull();
    });

    it("never sends one of the website's own pages' requests through, nor anything when told not to", async () => {
        vi.stubEnv("VERCEL", "1");
        const pages = nextSite(() => 403);
        expect(await pages.run(visit("/api/staff-0", { ...PAGE, "x-real-ip": "203.0.113.9", cookie: "session=a-customer" }))).toBeUndefined();
        expect(pages.reached).toEqual([]);
        for (const told of [nextSite(() => 403, { watch: false }), (vi.stubEnv("CANTIC_WATCH", "off"), nextSite(() => 403))]) {
            expect(await told.run(visit("/api/staff-0", program))).toBeUndefined();
            expect(told.reached).toEqual([]);
        }
    });

    it("asks a Next.js server run by hand at the address it listens on, whatever website a request says it is for", async () => {
        vi.stubEnv("__NEXT_PRIVATE_ORIGIN", "http://localhost:3000");
        const { reached, run } = nextSite(() => 403, { trustProxy: 1 });
        // A plugin that has just started lets its first visitor through and fetches its list meanwhile.
        await run(visit("/", { "x-forwarded-for": "198.51.100.200" }));
        await settled();
        reached.length = 0;
        const forged = new Request("https://evil.example/api/staff-0?x=1", { headers: { "user-agent": "python-requests/2.32", cookie: "session=low-privilege", "x-forwarded-for": "203.0.113.9" } });
        expect((await run(forged))?.status).toBe(403);
        // The cookie went to the server itself, not to the name the request gave.
        expect(reached.map((request) => request.url)).toEqual(["http://localhost:3000/api/staff-0?x=1"]);
        vi.unstubAllEnvs();
        vi.stubEnv("PORT", "4100");
        const byPort = nextSite(() => 403, { trustProxy: 1 });
        await byPort.run(visit("/", { "x-forwarded-for": "198.51.100.200" }));
        await settled();
        byPort.reached.length = 0;
        await byPort.run(forged);
        expect(byPort.reached.map((request) => request.url)).toEqual(["http://127.0.0.1:4100/api/staff-0?x=1"]);
    });

    it("asks such a server under the name its visitors use, where that works, and is told so by nobody but itself", async () => {
        vi.stubEnv("__NEXT_PRIVATE_ORIGIN", "http://localhost:3000");
        const said: string[] = [];
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        /** What the server got, by address: as fetch sends it when it lets a request have a name. */
        const got: { url: string; host: string | null; from: string | null; body: string }[] = [];
        let keepsNames = false;
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, trustProxy: 1, warn: (message) => void said.push(message) });
        vi.stubGlobal("process", { env: process.env });
        vi.stubGlobal("fetch", (async (input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).startsWith(ENDPOINT)) {
                return maze.fetch(input, init);
            }
            const headers = new Headers(init?.headers);
            if (!keepsNames) {
                headers.set("host", "localhost:3000");
            }
            const body = init?.body instanceof Uint8Array ? Array.from(init.body).join(" ") : String(init?.body ?? "");
            got.push({ url: String(input), host: headers.get("host"), from: headers.get("x-forwarded-for"), body });
            // The plugin's own question comes back to the plugin, as everything does.
            const own = await run(new Request(String(input), { method: init?.method, headers, body: init?.body }));
            return own !== undefined && !own.headers.has("x-middleware-next") ? own : new Response("no", { status: 403 });
        }) as typeof fetch);
        try {
            const visitor = { host: "shop.example", "x-forwarded-for": "203.0.113.9", "user-agent": "python-requests/2.32", cookie: "session=low-privilege" };
            const ask = async (path: string, method = "GET", body?: Uint8Array<ArrayBuffer>) => (await run(new Request(`http://localhost:3000${path}`, { method, headers: { ...visitor, ...(body === undefined ? {} : { "content-type": "application/x-protobuf" }) }, body })))?.status;
            await ask("/");
            await settled();
            expect(got.map(({ url, from }) => [url, from])).toEqual([["http://localhost:3000/robots.txt", "192.0.2.1"]]);
            // Here it is asked under another name than its visitors use. It may be another website by that one: nothing is sent on, and the owner is told, once.
            expect(await ask("/api/staff-0")).toBeUndefined();
            expect(got).toHaveLength(1);
            expect(said).toHaveLength(1);
            expect(said[0]).toContain("does not see how your website answers");
            keepsNames = true;
            vi.setSystemTime(Date.now() + 10 * 60_000 + 1);
            await ask("/");
            await settled();
            got.length = 0;
            expect(await ask("/api/staff-0?x=1")).toBe(403);
            expect(got).toEqual([{ url: "http://localhost:3000/api/staff-0?x=1", host: "shop.example", from: "203.0.113.9", body: "" }]);
            // What an app signs in with goes on as it came, whatever letters it is written in.
            got.length = 0;
            expect(await ask("/api/login", "POST", new Uint8Array([0, 255, 254, 65]))).toBe(403);
            expect(got.at(-1)).toMatchObject({ url: "http://localhost:3000/api/login", body: "0 255 254 65" });
            expect(said).toHaveLength(1);
        } finally {
            vi.useRealTimers();
            vi.unstubAllGlobals();
        }
    });

    it("sends nothing through where nothing vouches for the website's own address", async () => {
        const { reached, run } = nextSite(() => 403, { trustProxy: 1 });
        expect(await run(new Request("https://evil.example/api/staff-0", { headers: { "user-agent": "python-requests/2.32", cookie: "session=low-privilege", "x-forwarded-for": "203.0.113.9" } }))).toBeUndefined();
        expect(reached).toEqual([]);
    });
});

describe("Cloudflare Worker: the website's answer comes back through it", () => {
    it("counts what a program is answered, and holds it", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const asked: Request[] = [];
        const origin = async (request: Request) => {
            asked.push(request);
            return shopAnswer(new URL(request.url).pathname, (request.headers.get("cookie") ?? "").includes("session="));
        };
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin, ...quiet });
        const later: Promise<unknown>[] = [];
        const ctx = { waitUntil: (task: Promise<unknown>) => void later.push(task) };
        const program = { ...PROGRAM, "cf-connecting-ip": "203.0.113.9" };
        for (const address of GUESSES) {
            expect((await worker.fetch(visit(address, program), { CANTIC_SITE_KEY: SITE_KEY }, ctx)).status).toBe(404);
            await Promise.all(later);
        }
        expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ path: GUESSES[4], held: true, tripped: ["walked"] });
        // Held: its stolen sign-in is not passed on, so the shop turns it away as it turns away any outsider.
        const after = await worker.fetch(visit("/api/orders", { ...program, cookie: "session=stolen" }), { CANTIC_SITE_KEY: SITE_KEY }, ctx);
        expect(after.status).toBe(401);
        expect(asked.at(-1)?.headers.get("cookie")).toBeNull();
        // A customer's own page, from somewhere else, is given what it asks for.
        const customer = await worker.fetch(visit("/api/orders", { ...PAGE, "cf-connecting-ip": "198.51.100.7", cookie: "session=real" }), { CANTIC_SITE_KEY: SITE_KEY }, ctx);
        expect(customer.status).toBe(200);
    });
});

describe("Node server: the website's answer is there to be seen", () => {
    let server: Server | null = null;

    afterEach(async () => {
        await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
        server = null;
    });

    async function shop(options: Parameters<typeof mazeNode>[0]) {
        const middleware = mazeNode(options);
        const reached: { url: string; cookie: string | undefined }[] = [];
        server = createServer((req, res) => {
            void middleware(req, res, () => {
                reached.push({ url: req.url ?? "", cookie: req.headers.cookie });
                const answer = shopAnswer((req.url ?? "/").split("?")[0], (req.headers.cookie ?? "").includes("session="));
                res.statusCode = answer.status;
                void answer.text().then((text) => res.end(text));
            });
        });
        await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
        return { base: `http://127.0.0.1:${(server?.address() as AddressInfo).port}`, reached };
    }
    const both = (maze: FakeMaze) => ((input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : fetch(input, init))) as typeof fetch;
    /** Waits until the maze service has been told this many things. */
    const tellings = async (maze: FakeMaze, count: number) => {
        for (let waited = 0; waited < 100 && mazeCalls(maze).length < count; waited++) {
            await new Promise((resolve) => setTimeout(resolve, 10));
        }
        return mazeCalls(maze);
    };

    it("counts what a program is answered, with no trick anywhere, and holds it", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const { base, reached } = await shop({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: both(maze), trustProxy: true, ...quiet });
        const hunter = { ...PROGRAM, "x-forwarded-for": "203.0.113.9", cookie: "session=low" };
        // Signed in as a customer, it asks for one staff address after another that the shop does not have.
        for (const address of GUESSES) {
            expect((await fetch(`${base}${address}`, { headers: hunter })).status).toBe(404);
        }
        expect((await tellings(maze, 1))[0].body).toMatchObject({ path: GUESSES[4], ip: "203.0.113.9", held: true, tripped: ["walked"] });
        // Held: its own orders, which it could read a moment ago, are now what an outsider gets.
        const before = reached.length;
        const after = await fetch(`${base}/api/orders?page=7`, { headers: hunter });
        expect(after.status).toBe(401);
        // The shop is asked how it looks to a stranger, and need not do the same twice.
        expect(reached.slice(before)).toEqual([{ url: "/api/orders?page=7", cookie: undefined }]);

        // A customer's own page in a browser, asking for the very same missing addresses, is given the shop as it is.
        const customer = { ...PAGE, "x-forwarded-for": "198.51.100.7", cookie: "session=real" };
        for (const address of [...GUESSES, "/api/x", "/api/y"]) {
            expect((await fetch(`${base}${address}`, { headers: customer })).status).toBe(404);
        }
        expect((await fetch(`${base}/api/orders`, { headers: customer })).status).toBe(200);
        expect(mazeCalls(maze).filter((call) => call.body?.ip === "198.51.100.7")).toEqual([]);
    });
});
