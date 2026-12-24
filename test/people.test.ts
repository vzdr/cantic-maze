import { describe, expect, it } from "vitest";

import { createMaze, type MazeContext, DOOR_HEADER, doorOf, type Pack, UNSEEN_HEADER } from "../src/core.js";
import { createCommon, createLately } from "../src/small.js";
import { ENDPOINT, type FakeMaze, fakeMaze, mazeCalls, pack, quiet, settled, sha256, SITE_KEY, visit, warmed } from "./helpers.js";

// What has the shape of a person's browser, on a platform that does not show the plugin how the website
// answered it (Next.js on Vercel, or in its older place for a proxy). Anybody can write what a browser
// says of itself. So it is counted as well, and nobody waits for that.

const BROWSER = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
const GOES_THERE = { ...BROWSER, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const CUSTOMER = { ...BROWSER, cookie: "session=a-customer" };
const words = "abcdefghijklmnopqrstuvwxyz".split("").flatMap((one) => ["x", "y"].map((other) => `${one}${other}`));

interface Shop {
    context: MazeContext;
    /** Which addresses the website was asked about behind a visitor's back, and which requests were sent on through the plugin. */
    askedAbout: string[];
    sentOn: string[];
}

/** A shop that has what is said, and says "not there" to all else. */
function shop(statusOf: (pathname: string, isSignedIn: boolean, method: string) => number, clientIp = "203.0.113.9") {
    const it: Shop = { askedAbout: [], sentOn: [], context: { clientIp } };
    const waiting: Promise<unknown>[] = [];
    it.context.waitUntil = (task) => void waiting.push(task);
    it.context.own = async (pathname) => {
        it.askedAbout.push(pathname);
        return statusOf(pathname, false, "GET");
    };
    it.context.outside = async (pathname) => new Response("as a stranger", { status: statusOf(pathname, false, "GET") });
    const from = (request: Request, address = clientIp): MazeContext => ({
        ...it.context,
        clientIp: address,
        through: async () => {
            const { pathname } = new URL(request.url);
            it.sentOn.push(`${request.method} ${pathname}`);
            return new Response(`the shop at ${pathname}`, { status: statusOf(pathname, request.headers.has("cookie"), request.method) });
        },
    });
    return { ...it, from, done: async () => void (await Promise.all(waiting.splice(0))) };
}

function start(current: Pack = pack(), more: Partial<Parameters<typeof createMaze>[0]> = {}) {
    const maze = fakeMaze(current);
    maze.mazeResponse = () => Response.json({ pass: true });
    return { maze, plugin: warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet, ...more })) };
}
const lastTold = (maze: FakeMaze) => mazeCalls(maze).at(-1)?.body;

describe("a browser that guesses names under the API", () => {
    it("is looked at from the fifth on that nobody was given yet, and shut out after fifteen more that are not there", async () => {
        const { maze, plugin } = start();
        const site = shop((pathname) => (pathname === "/api/customers" ? 200 : 404));
        for (const [number, word] of words.slice(0, 19).entries()) {
            const request = visit(`/api/${word}`, BROWSER);
            const shown = await plugin.handle(request, site.from(request));
            // The website answers each of them itself, once.
            expect(shown === null ? null : await shown.text(), word).toBe(number < 4 ? null : `the shop at /api/${word}`);
            await site.done();
        }
        expect(site.sentOn).toHaveLength(15);
        expect(site.askedAbout).toEqual([]);
        expect(lastTold(maze)).toMatchObject({ held: true, tripped: ["walked"] });
        const request = visit("/api/customers", BROWSER);
        expect(await plugin.handle(request, site.from(request)), "held").not.toBeNull();
    });

    it("is caught all the same where every name has a number in it, and every request another browser's name", async () => {
        const { maze, plugin } = start();
        const site = shop((pathname) => (pathname === "/api/customers" ? 200 : 404));
        for (const [number, word] of words.slice(0, 45).entries()) {
            const request = visit(`/api/${word}${number}`, { ...BROWSER, "user-agent": `Mozilla/5.0 (Macintosh) Chrome/${number}` });
            await plugin.handle(request, site.from(request));
        }
        // The website is never asked about any of it. The visitor's own requests are looked at instead.
        expect(site.askedAbout).toEqual([]);
        expect(site.sentOn.length).toBeGreaterThan(10);
        expect(lastTold(maze)).toMatchObject({ held: true });
        const request = visit("/api/customers", { ...BROWSER, "user-agent": "Mozilla/5.0 (Macintosh) Chrome/999" });
        expect(await (await plugin.handle(request, site.from(request)))?.text(), "held").toBe("as a stranger");
    });

    it("costs the website nothing: it is asked for what its visitors asked for, once, and for nothing else", async () => {
        const { plugin, maze } = start();
        const site = shop(() => 200);
        for (let visitor = 1; visitor <= 20; visitor++) {
            for (const name of ["products", "cart", "prices", "news", "stock", "offers"]) {
                const request = visit(`/api/${name}`, BROWSER);
                await plugin.handle(request, site.from(request, `198.51.100.${visitor}`));
                await site.done();
            }
        }
        expect(site.askedAbout).toEqual([]);
        // Where a page asks for more than four things nobody was given yet, its first visitor's fifth and sixth go
        // through the plugin. After that they are known to be there, and nobody else's do.
        expect(site.sentOn).toEqual(["GET /api/stock", "GET /api/offers"]);
        expect(mazeCalls(maze)).toEqual([]);
    });

    it("is not looked at for each of a thousand articles: where five lie side by side, one more is no news", async () => {
        const { plugin } = start();
        const site = shop(() => 200);
        const read = async (address: string) => {
            const request = visit(address, BROWSER);
            await plugin.handle(request, site.from(request));
        };
        for (const word of words) {
            await read(`/api/products/${word}`);
        }
        expect(site.sentOn).toHaveLength(5);
        // What stands at the top of the API are names, however many there are: each has to be known by itself, with a version in front too.
        site.sentOn.length = 0;
        for (const word of words.slice(0, 12)) {
            await read(`/api/${word}`);
            await read(`/api/v1/${word}`);
        }
        expect(site.sentOn).toHaveLength(24);
        expect(site.askedAbout).toEqual([]);
    });

    it("never has the website asked for what may do something every time", async () => {
        const { plugin } = start();
        const site = shop(() => 200);
        for (const address of ["/api/jobs/send-invoices", "/api/backup", "/api/cron", "/api/invite/xK9f2", "/api/files/8812", "/api/confirmOrder", "/api/orders?confirm=1", "/api/exports/4f3a2b1c9d"]) {
            await plugin.handle(visit(address, BROWSER), site.context);
            await site.done();
        }
        // Nor for somebody who is signed in: what a stranger is told says nothing of what they are.
        await plugin.handle(visit("/api/staff", CUSTOMER), site.context);
        await site.done();
        expect(site.askedAbout).toEqual([]);
    });

    it("is asked about pages only once it has opened fifteen, and only of those somebody goes to", async () => {
        const { plugin, maze } = start();
        const site = shop(() => 200);
        for (const word of words.slice(0, 30)) {
            await plugin.handle(visit(`/${word}`, { ...GOES_THERE, "sec-fetch-dest": "empty" }), site.context);
        }
        expect(site.askedAbout).toEqual([]);
        for (const word of words.slice(0, 17)) {
            await plugin.handle(visit(`/${word}`, GOES_THERE), site.context);
            await site.done();
        }
        expect(site.askedAbout).toHaveLength(3);
        expect(mazeCalls(maze)).toEqual([]);
    });
});

describe("a signed-in browser", () => {
    it("is never made to wait for what customers commonly ask for", async () => {
        const { plugin } = start();
        const site = shop(() => 200);
        for (let visitor = 1; visitor <= 6; visitor++) {
            for (const word of words.slice(0, 12)) {
                const request = visit(`/api/${word}`, CUSTOMER);
                await plugin.handle(request, site.from(request, `198.51.100.${visitor}`));
            }
        }
        // The first two customers of the day were each looked at from their ninth address on. After the third, it is what this website is used for.
        expect(site.sentOn).toHaveLength(2 * 4);
    });

    it("is shut out once it was refused at what only staff ask for", async () => {
        const { maze, plugin } = start();
        const site = shop((pathname) => (pathname.startsWith("/api/staff-") ? 403 : 200));
        let held = 0;
        for (const word of words.slice(0, 40)) {
            const request = visit(`/api/staff-${word}`, CUSTOMER);
            const shown = await plugin.handle(request, site.from(request));
            if (shown === null) {
                continue;
            }
            // Its own answer comes back as the website gave it, until it is held.
            held += site.sentOn.at(-1) === `GET /api/staff-${word}` ? 0 : 1;
        }
        expect(lastTold(maze)).toMatchObject({ held: true });
        expect(held).toBeGreaterThan(5);
    });

    it("is looked at once it goes through one record after another", async () => {
        const { maze, plugin } = start();
        const site = shop(() => 403);
        for (let number = 1; number <= 80; number++) {
            const request = visit(`/api/orders/${2000 + number}`, CUSTOMER);
            await plugin.handle(request, site.from(request));
        }
        expect(site.sentOn[0]).toBe("GET /api/orders/2011");
        expect(lastTold(maze)).toMatchObject({ held: true });
        // Somebody who opens ten orders of their own is not.
        const other = shop(() => 200);
        for (let number = 1; number <= 10; number++) {
            const request = visit(`/api/orders/${3000 + number}`, CUSTOMER);
            await plugin.handle(request, other.from(request, "198.51.100.77"));
        }
        expect(other.sentOn).toEqual([]);
    });
});

describe("a browser that signs in", () => {
    const signIn = (attempt: number) => visit("/api/login", BROWSER, "POST", JSON.stringify({ email: "ana@shop.example", password: `guess-${attempt}` }));

    it("is left alone for ten tries, and shut out once it has guessed many times", async () => {
        const { maze, plugin } = start();
        const site = shop(() => 401);
        for (let attempt = 1; attempt <= 60; attempt++) {
            const request = signIn(attempt);
            await plugin.handle(request, site.from(request));
        }
        expect(site.sentOn[0]).toBe("POST /api/login");
        expect(site.sentOn.length).toBeLessThan(30);
        expect(mazeCalls(maze)[0]?.body).toMatchObject({ held: true, tripped: ["sign-in"] });
        // What it sends from then on is told, and reaches the website no more.
        const reached = site.sentOn.length;
        const request = signIn(99);
        expect((await plugin.handle(request, site.from(request)))?.status).toBe(401);
        expect(site.sentOn).toHaveLength(reached);
    });

    it("has a mistyped password go straight to the website, and never twice", async () => {
        const { maze, plugin } = start();
        const site = shop(() => 401);
        for (let attempt = 1; attempt <= 10; attempt++) {
            const request = signIn(attempt);
            expect(await plugin.handle(request, site.from(request))).toBeNull();
        }
        expect([site.sentOn, site.askedAbout, mazeCalls(maze)]).toEqual([[], [], []]);
    });
});

describe("an office behind one address", () => {
    it("is not slowed down by all it does together", async () => {
        const { maze, plugin } = start();
        const site = shop(() => 200);
        // Twelve people with twelve browsers, each signed in, each reading a dozen records and signing in once.
        for (let person = 0; person < 12; person++) {
            const as = { ...CUSTOMER, "user-agent": `Mozilla/5.0 (Windows NT 10.0) Chrome/${100 + person}`, cookie: `session=${person}` };
            for (let number = 0; number < 10; number++) {
                const request = visit(`/api/orders/${person}${1000 + number}`, as);
                expect(await plugin.handle(request, site.from(request))).toBeNull();
            }
            const request = visit("/api/login", as, "POST", '{"email":"a@b.example","password":"right"}');
            expect(await plugin.handle(request, site.from(request))).toBeNull();
        }
        expect(site.sentOn).toEqual([]);
        expect(mazeCalls(maze)).toEqual([]);
    });
});

describe("whether an address reaches the plugin", () => {
    it("is said at every address to whoever knows the website's key, and to nobody else", async () => {
        const { plugin } = start(pack(), { never: ["/api/webhooks"] });
        const token = await sha256(`cantic-decoy-ask:${SITE_KEY}`);
        const knock = async (address: string, word = token) => (await plugin.handle(visit(address, { [DOOR_HEADER]: word }), { clientIp: "203.0.113.9" })) ?? null;
        for (const address of ["/", "/login", "/api/auth/session", "/dashboard/x"]) {
            const said = await knock(address);
            expect([said?.status, said?.headers.get(DOOR_HEADER)], address).toEqual([204, "here"]);
        }
        expect((await knock("/api/webhooks/payments"))?.headers.get(DOOR_HEADER)).toBe("left-out");
        expect(await knock("/login", "a guess")).toBeNull();
    });

    it("is told to the service and to the owner's log where the website answered without asking the plugin", async () => {
        const said: string[] = [];
        let clock = Date.now();
        const sent: (string | null)[] = [];
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, never: ["/api/webhooks"], now: () => clock, warn: (message) => void said.push(message), fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
            sent.push(new Headers(init?.headers).get(UNSEEN_HEADER));
            return maze.fetch(input, init);
        }) as typeof fetch });
        await plugin.matches("/");
        await settled();
        const visitors = ["one", "another", "a third"];
        ["/api/auth/session", "/api/auth/csrf", "/dashboard/orders/12", "/pictures/cat.png", "/ana-maria", "/api/webhooks/pay", "/api/41", "/"].forEach((pathname) => visitors.forEach((from) => plugin.passedBy(pathname, from)));
        // What only this customer and her friend ask for may have her name in it, however often they do.
        ["one", "another", "one", "one"].forEach((from) => plugin.passedBy("/api/maria-lopez/orders", from));
        clock += 60 * 60_000;
        await plugin.matches("/");
        await settled();
        // Which part of the website it is in, and nothing else of the address. No visitor's page is named.
        expect(sent.filter((names) => names !== null)).toEqual(["/api/auth,/dashboard,/api"]);
        expect(said).toHaveLength(1);
        expect(said[0]).toContain("not asked about these addresses of your website: /api/auth, /dashboard, /api. Whoever is caught can still use them.");
        clock += 60 * 60_000;
        await plugin.matches("/");
        expect(said, "said once").toHaveLength(1);
    });

    it("knows a part of an API and the pages behind a sign-in, and names no other", () => {
        expect(["/api/users/12", "/api/v1/orders", "/login", "/sign-in/x", "/account", "/admin/a/b"].map(doorOf)).toEqual(["/api/users", "/api/v1", "/login", "/sign-in", "/account", "/admin"]);
        expect(["/", "/blog/my-secret-post", "/ana", "/api/webhooks/pay", "/%2e%2e/admin", "/9f3a"].map(doorOf)).toEqual(["", "", "", "", "", ""]);
    });
});

describe("who did what lately", () => {
    it("is counted once for each thing, within the while, and for no more than there is room", () => {
        let clock = 0;
        const lately = createLately(() => clock, 1000, 2, 3);
        expect([lately.add("a", "x"), lately.add("a", "y"), lately.add("a", "x")]).toEqual([1, 2, 2]);
        clock = 900;
        lately.add("a", "x");
        clock = 1500;
        // y is over. x was done again meanwhile.
        expect(lately.add("a", "z")).toBe(2);
        expect([lately.add("a", "p"), lately.add("a", "q"), lately.add("a", "r")]).toEqual([3, 3, 3]);
        lately.add("b", "x");
        lately.add("c", "x");
        expect(lately.add("a", "z"), "a made room").toBe(1);
        lately.clear();
        expect(lately.add("c", "y")).toBe(1);
    });

    it("is usual once several did it, and stays so for as long as is said", () => {
        let clock = 0;
        const usual = createCommon(() => clock, { visitors: 3, withinMs: 1000, forMs: 5000 });
        expect([usual.note("x", "a"), usual.note("x", "a"), usual.note("x", "b"), usual.is("x")]).toEqual([false, false, false, false]);
        expect([usual.note("x", "c"), usual.is("x"), usual.is("y")]).toEqual([true, true, false]);
        clock = 5001;
        expect([usual.is("x"), usual.note("x", "a")]).toEqual([false, false]);
    });
});
