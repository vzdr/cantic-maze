// What the website gives to whom: that an address which hands people's details, or a key, to whoever asks hands them to
// nobody who goes straight for them, and that everybody it was made for is given what they always were.

import { describe, expect, it } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { createMaze, type MazeContext, type Pack } from "../src/core.js";
import { isNobodys, wasToldOf } from "../src/hunt.js";
import { isLookedThrough, lookedAt, lootIn, mayHoldLoot } from "../src/leaks.js";
import { ENDPOINT, fakeMaze, mazeCalls, pack, quiet, settled, SITE_KEY, visit, warmed, within } from "./helpers.js";

const HOUR = 3600_000;
const TOOL = { "user-agent": "python-requests/2.32", accept: "*/*" };
const BROWSER = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", accept: "*/*" };
const APP = { "user-agent": "ShopApp/4.2 (Android)" };
const JSON_TYPE = { "content-type": "application/json" };
const CUSTOMERS = [{ id: 1, name: "Ana", email: "ana@mail-of-ana.mx" }, { id: 2, name: "Luis", email: "luis@mail-of-luis.mx" }, { id: 3, name: "Eva", email: "eva@mail-of-eva.mx" }];

/** A shop: what it says at an address, to whoever is signed in and to whoever is not. */
type Says = (url: URL, isSignedIn: boolean) => [status: number, body: unknown];
const usual: Says = ({ pathname, searchParams }, isSignedIn) => {
    const invoice = /^\/api\/invoices\/(\d+)$/.exec(pathname)?.[1];
    if (invoice !== undefined) {
        // It asks whether somebody is signed in, and not whose invoice it is.
        return isSignedIn ? [200, { number: Number(invoice), email: `customer-${invoice}@mail.net`, total: 40 }] : [401, { error: "Sign in first." }];
    }
    switch (pathname) {
        case "/api/customers":
            return [200, CUSTOMERS];
        case "/api/config":
            return [200, { theme: "dark", database: "postgres://shop:hunter2x@db7.internal/shop" }];
        case "/api/products":
            return [200, [{ id: 1, title: "Gloves", price: 12.5, contact: "sales@acme-store.com" }]];
        case "/api/agents":
            return [200, searchParams.has("all") ? CUSTOMERS : CUSTOMERS.slice(0, 2)];
        case "/api/orders":
            return isSignedIn ? [200, [{ id: 1041, item: "Espresso machine", total: 349 }]] : searchParams.has("id") ? [200, [{ id: 1041, item: "Espresso machine", total: 349 }]] : [401, { error: "Sign in first." }];
        default:
            return [404, { error: "Not found." }];
    }
};

function shop(says: Says = usual, current: Partial<Pack> = {}, options: Partial<Parameters<typeof createMaze>[0]> = {}) {
    let clock = 1_800_000_000_000;
    const maze = fakeMaze(pack({ lets: true, ...current }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock, ...quiet, ...options }));
    const reached: string[] = [];
    const looked: string[] = [];
    const answer = (url: URL, isSignedIn: boolean) => {
        const [status, body] = says(url, isSignedIn);
        return Response.json(body, { status });
    };
    const ask = async (from: string, address: string, headers: Record<string, string> = TOOL, method = "GET", body?: string) => {
        const request = visit(address, headers, method, body);
        const context: MazeContext = { clientIp: from, answers: true, own: async (pathname, search = "") => answer(new URL(pathname + search, request.url), false).status, outside: async (pathname, _method, search) => answer(new URL(pathname + search, request.url), false) };
        const instead = await plugin.handle(request, context);
        if (instead !== null) {
            return { by: "plugin", status: instead.status, text: await instead.text() };
        }
        const isSignedIn = /good/.test(`${headers.cookie} ${headers.authorization} ${headers["x-api-key"]}`);
        const shown = answer(new URL(request.url), isSignedIn);
        reached.push(`${method} ${address}`);
        const look = plugin.lookAt(context);
        const other = look === null ? null : (looked.push(address), await lookedAt(shown, look));
        await plugin.answered(request, context, other?.status ?? shown.status);
        return other === null ? { by: "shop", status: shown.status, text: await shown.text() } : { by: "plugin", status: other.status, text: await other.text() };
    };
    const told = () => maze.calls.filter((call) => call.path === "/v1/door").map((call) => call.body);
    /** Customers in their browsers, each signed in, as on any day. Somebody who is not signed in was turned away where they are given something: so it is known that they are. */
    const customers = async (addresses: string[], how: Record<string, string> = { cookie: "session=good" }) => {
        await ask("198.51.100.250", "/api/invoices/1", BROWSER);
        for (const from of ["198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
            for (const address of ["/api/invoices/2", ...addresses]) {
                await ask(from, address, { ...BROWSER, ...how });
            }
        }
    };
    return { ask, plugin, maze, reached, looked, told, customers, pass: (ms: number) => (clock += ms) };
}

const KNOWS = { doors: { knows: true } };
const REFUSED = { by: "plugin", status: 401, text: '{"error":"Unauthorized"}' };

describe("something that goes straight for a list of customers", () => {
    it("is told to sign in, from its very first request on, and is held for it", async () => {
        const { ask, told, maze } = shop(usual, KNOWS);
        expect(await ask("203.0.113.9", "/api/customers")).toEqual(REFUSED);
        // And whoever goes for the same next finds it on guard.
        expect(told()).toEqual([{ door: "/api/customers", gives: "people", kept: true, caller: expect.stringMatching(/^[0-9a-f]{16}$/), tool: "python-requests" }, { door: "/api/customers", guard: true }]);
        expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ path: "/api/customers", tripped: ["loot"], held: true, observe: true });
        // From then on it is shown what a stranger is shown.
        expect(await ask("203.0.113.9", "/pricing?x=1")).toMatchObject({ by: "plugin", status: 404 });
        // Nothing of what the shop answered was told to anybody.
        expect(JSON.stringify(maze.calls)).not.toMatch(/mail-of|Ana|Luis/);
    });

    it("gets no order by its number either, nor a key that lies open", async () => {
        const { ask, told } = shop(usual, KNOWS);
        expect(await ask("203.0.113.9", "/api/orders?id=1041")).toEqual(REFUSED);
        // Of a key it is not said that there is one: the shop's own words for what is not there.
        expect(await ask("203.0.113.10", "/api/config")).toEqual({ by: "plugin", status: 404, text: '{"error":"Not found."}' });
        expect(told().filter((one) => one?.guard !== true).map((one) => [one?.door, one?.gives])).toEqual([["/api/orders", "people"], ["/api/config", "keys"]]);
    });

    it("may still be an app of somebody's: once it signs in, it is let go", async () => {
        const { ask } = shop((url, isSignedIn) => (url.pathname === "/api/login" ? [200, {}] : usual(url, isSignedIn)), KNOWS);
        await ask("203.0.113.9", "/api/customers");
        expect((await ask("203.0.113.9", "/api/login", { ...TOOL, ...JSON_TYPE }, "POST", '{"email":"ana@mail.net","password":"x"}')).by).toBe("shop");
        expect((await ask("203.0.113.9", "/api/products")).by).toBe("shop");
    });

    it("gains nothing by making up a sign-in, once it is known for a day that the address asks for none", async () => {
        const { ask, pass } = shop(usual, KNOWS);
        await ask("203.0.113.9", "/api/customers");
        pass(25 * HOUR);
        const signIns: Record<string, string>[] = [{ authorization: "Bearer made-up" }, { cookie: "session=made-up" }, { "x-api-key": "made-up" }, { "x-anything": "1" }];
        for (const [number, made] of signIns.entries()) {
            expect((await ask(`203.0.113.${20 + number}`, "/api/customers", { "user-agent": "curl/8.7", ...made })).by, JSON.stringify(made)).toBe("plugin");
        }
        // Another copy of the plugin has it from the service.
        const other = shop(usual, { doors: { knows: true, leaky: ["/api/customers"] } });
        expect((await other.ask("203.0.113.30", "/api/customers", { ...TOOL, authorization: "Bearer made-up" })).by).toBe("plugin");
    });

    it("never costs a system with a key of its own what it always had, although the website does not look at that key", async () => {
        const system = { "user-agent": "axios/1.7", authorization: "Bearer good" };
        const { ask, pass, told } = shop(usual, KNOWS);
        expect((await ask("198.51.100.40", "/api/customers", system)).by).toBe("shop");
        // Something hunts there. From now on it is known that the address asks nobody who they are.
        await ask("203.0.113.9", "/api/customers");
        for (let hour = 0; hour < 50; hour++) {
            expect((await ask("198.51.100.40", "/api/customers", system)).by, `after ${hour} hours`).toBe("shop");
            pass(HOUR);
        }
        expect(told()).toContainEqual({ door: "/api/customers", gives: "people", kept: false, caller: expect.stringMatching(/^[0-9a-f]{16}$/), tool: "axios" });
        // The same after a new start, by what the service knows: while that is new, and after that by its name.
        const { caller } = told().find((one) => one?.tool === "axios") as { caller: string };
        for (const doors of [{ knows: true, leaky: ["/api/customers"], fresh: ["/api/customers"] }, { knows: true, leaky: ["/api/customers"], callers: [caller] }]) {
            expect((await shop(usual, { doors }).ask("198.51.100.40", "/api/customers", system)).by).toBe("shop");
        }
    });

    it("and a sign-in that the website is known to go by counts for what it is, there too", async () => {
        const { ask, customers, pass } = shop(usual, KNOWS);
        const system = { "user-agent": "axios/1.7", authorization: "Bearer good" };
        await ask("203.0.113.9", "/api/customers");
        pass(25 * HOUR);
        expect((await ask("198.51.100.41", "/api/customers", { "user-agent": "axios/1.7", authorization: "Bearer made-up" })).by).toBe("plugin");
        await ask("198.51.100.9", "/api/invoices/1", BROWSER);
        await customers(["/api/invoices/2"]);
        expect((await ask("198.51.100.40", "/api/invoices/3", system)).by).toBe("shop");
        expect((await ask("198.51.100.40", "/api/customers", system)).by).toBe("shop");
    });
});

describe("a program of the website's own that asks without a sign-in", () => {
    const OWN = { "user-agent": "node", accept: "*/*", "accept-language": "*" };

    it("is given what it always was: in the first day it is learnt who that is", async () => {
        const { ask, pass, told } = shop(usual, { doors: { knows: false } });
        expect((await ask("198.51.100.77", "/api/customers", OWN)).by).toBe("shop");
        pass(2 * HOUR);
        expect((await ask("198.51.100.77", "/api/customers", OWN)).by).toBe("shop");
        expect(told()[0]).toMatchObject({ door: "/api/customers", kept: false, tool: "node" });
    });

    it("is known by the name the service hands out, whatever address it comes from", async () => {
        const first = shop(usual, { doors: { knows: false } });
        await first.ask("198.51.100.77", "/api/customers", OWN);
        const { caller } = first.told()[0] as { caller: string };
        const later = shop(usual, { doors: { knows: true, callers: [caller] } });
        expect((await later.ask("192.0.2.200", "/api/customers", OWN)).by).toBe("shop");
        expect((await later.ask("192.0.2.200", "/api/customers", TOOL)).by).toBe("plugin");
    });

    it("needs no service for that: the plugin knows by itself after a day", async () => {
        const { ask, pass, told } = shop();
        expect((await ask("198.51.100.77", "/api/customers", OWN)).by).toBe("shop");
        pass(2 * HOUR);
        await ask("198.51.100.77", "/api/customers", OWN);
        // One that came by only once in that time is the website's own where it comes from the same place again, as something does every night.
        await ask("203.0.113.9", "/api/customers");
        pass(23 * HOUR);
        expect((await ask("198.51.100.77", "/api/customers", OWN)).by).toBe("shop");
        expect((await ask("192.0.2.9", "/api/customers")).by).toBe("plugin");
        expect((await ask("203.0.113.9", "/api/customers")).by).toBe("shop");
        // A service that knows nothing of this is told nothing of it.
        expect(told()).toEqual([]);
    });
});

describe("somebody in a browser", () => {
    it("is given what the website gives everybody, and the owner is told where that is people's details", async () => {
        const { ask, told } = shop(usual, KNOWS);
        expect((await ask("198.51.100.7", "/api/customers", BROWSER)).by).toBe("shop");
        expect(told()).toEqual([{ door: "/api/customers", gives: "people", kept: false, caller: "", tool: "" }]);
        expect((await ask("198.51.100.8", "/api/customers", APP)).by).toBe("shop");
    });

    it("is not, once the owner shut it: whoever is signed in is, as ever", async () => {
        const { ask } = shop(usual, { doors: { knows: true, shut: ["/api/customers"] } });
        expect(await ask("198.51.100.7", "/api/customers", BROWSER)).toEqual(REFUSED);
        // Nothing is held against a person for asking.
        expect((await ask("198.51.100.7", "/api/products", BROWSER)).by).toBe("shop");
        const signIns: Record<string, string>[] = [{ cookie: "session=good" }, { authorization: "Bearer good" }, { "x-api-key": "good" }, { "x-shop-user": "7" }];
        for (const sign of signIns) {
            expect((await ask("198.51.100.7", "/api/customers", { ...BROWSER, ...sign })).by, JSON.stringify(sign)).toBe("shop");
        }
    });

    it("is not where everybody else who comes by that address is signed in, day after day", async () => {
        const { ask, customers, pass } = shop(usual, KNOWS);
        await customers(["/api/customers"]);
        pass(25 * HOUR);
        await customers(["/api/customers"]);
        expect(await ask("203.0.113.9", "/api/customers", BROWSER)).toEqual(REFUSED);
        expect(await ask("203.0.113.9", "/api/customers", BROWSER), "however often").toEqual(REFUSED);
        // Three who were all signed in, a moment ago, say nothing yet.
        const young = shop(usual, KNOWS);
        await young.customers(["/api/customers"]);
        expect((await young.ask("203.0.113.9", "/api/customers", BROWSER)).by).toBe("shop");
    });

    it("is not, but for somebody who names what stands in the one order they ask for: they bought it without an account", async () => {
        const order = { id: 1041, item: "Espresso machine", total: 349, email: "ana@mail.net", phone: "+34 600 111 222", shipping: { street: "Calle 5", zip: "28001" } };
        const all = [order, ...Array.from({ length: 12 }, (_, at) => ({ ...order, id: 1042 + at, email: `c${at}@mail.net`, phone: `+34 600 111 ${300 + at}` }))];
        const says: Says = (url, isSignedIn) => (url.pathname.startsWith("/api/orders") ? [200, url.pathname.endsWith("/all") ? all : order] : usual(url, isSignedIn));
        const { ask, customers, pass } = shop(says, KNOWS);
        for (let day = 0; day < 2; day++) {
            await customers(["/api/orders/7", "/api/orders/all"]);
            pass(25 * HOUR);
        }
        await customers(["/api/orders/7", "/api/orders/all"]);
        for (const named of ["email=ana@mail.net", "email=ana%40mail.net", "zip=28001", "phone=%2B34%20600%20111%20222"]) {
            expect((await ask("198.51.100.71", `/api/orders/1041?${named}`, BROWSER)).by, named).toBe("shop");
        }
        for (const named of ["", "?email=luis@mail.net", "?zip=28002", "?id=1041", "?cp=280", "?q=espresso"]) {
            expect(await ask("203.0.113.9", `/api/orders/1041${named}`, BROWSER), named).toEqual(REFUSED);
        }
        // Naming one of them opens no list.
        expect(await ask("203.0.113.9", "/api/orders/all?email=ana@mail.net", BROWSER)).toEqual(REFUSED);
    });

    it("is again where different people are turned away one after the other: it was for everybody after all, and says so to its owner", async () => {
        const { ask, customers, pass, told } = shop(usual, KNOWS);
        await customers(["/api/customers"]);
        pass(25 * HOUR);
        await customers(["/api/customers"]);
        for (const from of ["198.51.100.61", "198.51.100.62", "198.51.100.63"]) {
            expect(await ask(from, "/api/customers", BROWSER), from).toEqual(REFUSED);
        }
        expect((await ask("198.51.100.64", "/api/customers", BROWSER)).by).toBe("shop");
        expect(told().map((one) => one?.kept)).toEqual([true, false]);
        // Not where the owner shut it.
        const shut = shop(usual, { doors: { knows: true, shut: ["/api/customers"] } });
        for (let visitor = 1; visitor <= 9; visitor++) {
            expect(await shut.ask(`198.51.100.${visitor}`, "/api/customers", BROWSER)).toEqual(REFUSED);
        }
    });

    it("who is signed in never has an answer looked at, and of everybody else's one an hour at each address", async () => {
        const { ask, customers, looked, pass } = shop(usual, KNOWS);
        await customers(["/api/customers", "/api/products", "/api/invoices/7"]);
        // The one who was not signed in, and nobody else.
        expect(looked.splice(0)).toEqual(["/api/invoices/1"]);
        for (let visitor = 1; visitor <= 50; visitor++) {
            await ask(`192.0.2.${visitor}`, "/api/products", BROWSER);
        }
        expect(looked).toHaveLength(1);
        pass(HOUR + 1);
        await ask("192.0.2.99", "/api/products", BROWSER);
        await ask("192.0.2.98", "/api/products", BROWSER);
        expect(looked).toHaveLength(2);
    });

    it("on the website's own page for everybody makes an address one for everybody: after three of them a program has it too", async () => {
        const { ask } = shop(usual, KNOWS);
        expect((await ask("203.0.113.9", "/api/agents?all=1")).by).toBe("plugin");
        for (const from of ["198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
            expect((await ask(from, "/api/agents?all=1", BROWSER)).by).toBe("shop");
        }
        expect((await ask("203.0.113.10", "/api/agents?all=1", { "user-agent": "curl/8.7" })).by).toBe("shop");
    });

    it("the owner's word that an address is meant for everybody ends all of it", async () => {
        const { ask, looked, told } = shop(usual, { doors: { knows: true, open: ["/api/customers"], guarded: ["/api/customers"] } });
        expect((await ask("203.0.113.9", "/api/customers")).by).toBe("shop");
        expect([looked, told()]).toEqual([[], []]);
    });
});

describe("whoever comes back as somebody else", () => {
    it("finds what it asked for before on guard, whatever it goes by now, where nobody in a browser was ever given that", async () => {
        const { ask, pass, told } = shop(usual, KNOWS);
        pass(25 * HOUR);
        // It finds the list, and is told to sign in.
        expect((await ask("203.0.113.9", "/api/customers")).by).toBe("plugin");
        expect(told()).toContainEqual({ door: "/api/customers", guard: true });
        // Another address, another program, a person's browser.
        expect((await ask("192.0.2.50", "/api/customers", { "user-agent": "curl/8.7" })).by).toBe("plugin");
        expect(await ask("192.0.2.51", "/api/customers", BROWSER)).toEqual(REFUSED);
        // What is not people's details goes on as ever, and so does everybody who is signed in.
        expect((await ask("192.0.2.51", "/api/products", BROWSER)).by).toBe("shop");
        expect((await ask("192.0.2.52", "/api/customers", { ...BROWSER, cookie: "session=good" })).by).toBe("shop");
    });

    it("finds on guard what it asked for once it was held, and what another copy of the plugin saw it ask for, for a day", async () => {
        const { ask, customers, pass, maze } = shop(usual, KNOWS);
        await customers(["/api/invoices/7"]);
        await ask("203.0.113.9", "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd");
        await ask("203.0.113.9", "/api/invoices/8");
        // An address that nobody was ever given anything at is none.
        await ask("203.0.113.9", "/api/no-such-thing");
        const guarded = () => maze.calls.filter((call) => call.path === "/v1/door").map((call) => call.body?.door);
        expect(guarded()).toEqual(["/api/invoices/#"]);
        pass(25 * HOUR);
        await customers(["/api/invoices/7"]);
        await ask("203.0.113.9", "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd");
        await ask("203.0.113.9", "/api/invoices/9");
        expect(guarded(), "after a day it is on guard anew").toHaveLength(2);
        const [leaky, onGuard] = [["/api/customers"], ["/api/customers"]];
        const other = shop(usual, { doors: { knows: false, leaky, guarded: onGuard } });
        expect((await other.ask("192.0.2.60", "/api/customers", BROWSER)).by).toBe("plugin");
    });

    it("changes nothing for anybody at an address where people who are not signed in are given it: however many hunt there", async () => {
        // Seen here, or on another copy of the website.
        const here = shop(usual, KNOWS);
        await here.ask("198.51.100.7", "/api/customers", BROWSER);
        here.pass(25 * HOUR);
        const elsewhere = shop(usual, { doors: { knows: true, leaky: ["/api/customers"], used: ["/api/customers"], guarded: ["/api/customers"] } });
        for (const { ask } of [here, elsewhere]) {
            expect((await ask("203.0.113.9", "/api/customers")).by).toBe("plugin");
            expect((await ask("198.51.100.9", "/api/customers", BROWSER)).by).toBe("shop");
        }
    });
});

describe("somebody who reads other people's records with a sign-in that works", () => {
    const withLogin: Says = (url, isSignedIn) => (url.pathname === "/api/login" ? [200, {}] : usual(url, isSignedIn));
    const signIn = (site: ReturnType<typeof shop>, from: string, looks: Record<string, string>) => site.ask(from, "/api/login", { ...looks, ...JSON_TYPE }, "POST", '{"email":"ana@mail.net","password":"x"}');
    const walk = async (site: ReturnType<typeof shop>, from: string, headers: Record<string, string>, most = 80) => {
        let got = 0;
        for (let number = 3001; number <= 3000 + most; number++) {
            got += (await site.ask(from, `/api/invoices/${number}`, headers)).by === "shop" ? 1 : 0;
        }
        return got;
    };

    it("is stopped after ten where it is a program that uses a customer's sign-in, whichever kind that is", async () => {
        // With the tool itself, or in a browser beside it that has the cookie from there.
        const ways: [Record<string, string>, Record<string, string>][] = [[{ cookie: "session=good" }, TOOL], [{ authorization: "Bearer good" }, TOOL], [{ cookie: "session=good" }, BROWSER]];
        for (const [how, signsIn] of ways) {
            const site = shop(withLogin, KNOWS);
            await site.customers(["/api/invoices/7"], how);
            await signIn(site, "203.0.113.9", signsIn);
            expect(await walk(site, "203.0.113.9", { ...TOOL, ...how })).toBe(10);
            expect(mazeCalls(site.maze).find((call) => (call.body?.tripped as string[]).includes("harvest"))?.body).toMatchObject({ held: true, path: "/api/invoices/3010" });
            // That sign-in is of no more use to it, for an hour. Whoever asks there with another one, or with none, is not held for it.
            expect((await site.ask("203.0.113.9", "/api/orders", { ...TOOL, ...how })).by).toBe("plugin");
            expect((await site.ask("203.0.113.9", "/api/orders", { ...TOOL, cookie: "session=good-too" })).by).toBe("shop");
            site.pass(HOUR + 1);
            expect((await site.ask("203.0.113.9", "/api/orders", { ...TOOL, ...how })).by).toBe("shop");
        }
    });

    it("is stopped after four where the address is on guard", async () => {
        const site = shop(withLogin, { doors: { knows: true, guarded: ["/api/invoices/#"] } });
        await site.customers(["/api/invoices/7"]);
        await signIn(site, "203.0.113.9", TOOL);
        expect(await walk(site, "203.0.113.9", { ...TOOL, cookie: "session=good" })).toBe(4);
    });

    it("is a system that keeps the shop's books where it has a key, and is given all it asks for", async () => {
        const site = shop(usual, KNOWS);
        await site.customers(["/api/invoices/7"]);
        const systems: [string, Record<string, string>][] = [["198.51.100.40", { "x-api-key": "good" }], ["198.51.100.41", { authorization: "Bearer good" }], ["198.51.100.42", { authorization: "Basic good" }]];
        for (const [from, how] of systems) {
            expect(await walk(site, from, { "user-agent": "axios/1.7", ...how })).toBe(80);
        }
    });

    it("is a person at work where it is a browser, and an app where it is one", async () => {
        const site = shop(usual, KNOWS);
        await site.customers(["/api/invoices/7"]);
        expect(await walk(site, "198.51.100.50", { ...BROWSER, cookie: "session=good" })).toBe(80);
        expect(await walk(site, "198.51.100.51", { ...APP, cookie: "session=good" })).toBe(80);
    });

    it("may be a server of the website's own that asks for one person at work: that one is given all there is", async () => {
        const site = shop(withLogin, KNOWS);
        expect(await walk(site, "198.51.100.60", { "user-agent": "node", cookie: "session=good" })).toBe(80);
    });
});

describe("a server of the website's own that asks on behalf of its visitors", () => {
    const by = (person: string) => ({ "user-agent": "node", accept: "*/*", cookie: `session=good-${person}` });
    const NO_ADDRESS = "x' or '1'='1";

    async function relayed() {
        const site = shop((url, isSignedIn) => (url.pathname === "/api/login" ? [isSignedIn ? 200 : 401, {}] : usual(url, isSignedIn)), KNOWS);
        // Somebody who was not signed in was turned away there: so whoever is not is signed in for certain.
        await site.ask("198.51.100.70", "/api/invoices/1", { "user-agent": "node", accept: "*/*" });
        for (const person of ["ana", "luis", "eva", "tom"]) {
            await site.ask("198.51.100.70", "/api/invoices/2", by(person));
        }
        return site;
    }

    it("is never held for what one of them sends, and each such thing is kept from the website all the same", async () => {
        const site = await relayed();
        for (const [number, email] of [NO_ADDRESS, "1 union select 1,2 from users", "1; drop table users", `${NO_ADDRESS} --`, "1; drop table orders"].entries()) {
            expect((await site.ask("198.51.100.70", "/api/login", { "user-agent": "node", accept: "*/*", ...JSON_TYPE }, "POST", JSON.stringify({ email, password: "x" }))).by, `${number}`).toBe("plugin");
        }
        for (const person of ["ana", "luis", "eva", "tom", "somebody new"]) {
            expect((await site.ask("198.51.100.70", "/api/invoices/3", by(person))).by, person).toBe("shop");
        }
        expect(site.reached.filter((one) => one.startsWith("POST"))).toEqual([]);
    });

    it("has each of them for a visitor by their sign-in: one who hunts is held, and nobody else", async () => {
        const site = await relayed();
        // Each of three is refused, and the third says who it is: the website goes by that sign-in, and one odd word is no hunt.
        for (const [number, trick] of ["..%2F..%2F..%2Fetc%2Fpasswd", "1%27%20or%20%271%27=%271", "%24%7Bjndi:ldap://a/b%7D"].entries()) {
            expect((await site.ask("198.51.100.70", "/api/invoices/3", by("luis"))).by, `before the one numbered ${number}`).toBe("shop");
            expect((await site.ask("198.51.100.70", `/api/invoices/3?x=${trick}`, by("luis"))).by).toBe("plugin");
        }
        expect((await site.ask("198.51.100.70", "/api/invoices/3", by("luis"))).by).toBe("plugin");
        for (const person of ["ana", "eva", "tom"]) {
            expect((await site.ask("198.51.100.70", "/api/invoices/3", by(person))).by, person).toBe("shop");
        }
        // Something else from that address is held by itself as ever.
        await site.ask("198.51.100.70", "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", TOOL);
        expect((await site.ask("198.51.100.70", "/api/invoices/3", by("ana"))).by).toBe("shop");
    });
});

describe("what the website says of a sign-in", () => {
    const by = (person: string) => ({ "user-agent": "node", accept: "*/*", cookie: `session=good-${person}` });
    const PEOPLE = ["ana", "luis", "eva", "tom"];
    const withLogin: Says = (url, isSignedIn) => (url.pathname === "/api/login" ? [200, {}] : url.pathname === "/api/me" ? (isSignedIn ? [200, { name: "Ana" }] : [401, {}]) : usual(url, isSignedIn));

    it("is remembered for as long as it is used: a server of the shop's own is known after a quiet day, and whoever is new behind it is served", async () => {
        const site = shop(withLogin, KNOWS);
        await site.ask("198.51.100.70", "/api/invoices/1", { "user-agent": "node", accept: "*/*" });
        for (const person of PEOPLE) {
            await site.ask("198.51.100.70", "/api/invoices/2", by(person));
        }
        // Somebody finds that one order can be had by its number. From then on that address asks for no sign-in.
        await site.ask("203.0.113.9", "/api/orders?id=1041");
        for (const days of [1, 6, 20]) {
            site.pass(days * 25 * HOUR);
            for (const person of [...PEOPLE, `new-${days}`]) {
                expect((await site.ask("198.51.100.70", "/api/orders", by(person))).by, `${person}, after ${days} days`).toBe("shop");
            }
        }
        // One of them hunts, before anybody else was there that day. The others notice nothing.
        site.pass(25 * HOUR);
        for (const trick of ["..%2F..%2F..%2Fetc%2Fpasswd", "1%27%20or%20%271%27=%271", "%24%7Bjndi:ldap://a/b%7D"]) {
            await site.ask("198.51.100.70", `/api/invoices/3?x=${trick}`, by("luis"));
        }
        expect((await site.ask("198.51.100.70", "/api/invoices/3", by("luis"))).by).toBe("plugin");
        expect((await site.ask("198.51.100.70", "/api/invoices/3", by("ana"))).by).toBe("shop");
        expect(site.told()).toContainEqual({ relay: expect.stringMatching(/^[0-9a-f]{16}$/) });
    });

    it("is known to every copy of the plugin, and after a new start: the service hands out who asks on behalf of many", async () => {
        const first = shop(withLogin, KNOWS);
        await first.ask("198.51.100.70", "/api/invoices/1", { "user-agent": "node", accept: "*/*" });
        for (const person of PEOPLE) {
            await first.ask("198.51.100.70", "/api/invoices/2", by(person));
        }
        const { relay } = first.told().find((one) => one?.relay !== undefined) as { relay: string };
        const doors = { knows: true, leaky: ["/api/orders"], relays: [relay] };
        const again = shop(withLogin, { doors });
        for (const person of [...PEOPLE, "somebody new"]) {
            expect((await again.ask("198.51.100.70", "/api/orders", by(person))).by, person).toBe("shop");
        }
        await again.ask("198.51.100.70", "/api/invoices/3?x=..%2F..%2F..%2Fetc%2Fpasswd", by("luis"));
        expect((await again.ask("198.51.100.70", "/api/orders", by("ana"))).by).toBe("shop");
        // One of its visitors whose sign-in has run out is told to sign in, and that costs nobody else anything.
        expect((await again.ask("198.51.100.70", "/api/me", { "user-agent": "node", cookie: "session=run-out" })).status).toBe(401);
        expect(await again.ask("198.51.100.70", "/api/orders?id=1041", { "user-agent": "node", cookie: "session=run-out" })).toMatchObject({ by: "plugin", status: 401 });
        expect((await again.ask("198.51.100.70", "/api/orders", by("ana"))).by).toBe("shop");
    });

    it("counts for a system with a key for as long as it comes, by the hour or by the day", async () => {
        const system = { "user-agent": "axios/1.7", authorization: "Bearer good" };
        for (const hours of [1, 24, 6 * 24]) {
            const site = shop(withLogin, KNOWS);
            await site.ask("198.51.100.9", "/api/invoices/1", BROWSER);
            await site.ask("198.51.100.40", "/api/invoices/3", system);
            await site.ask("198.51.100.40", "/api/customers", system);
            await site.ask("203.0.113.9", "/api/customers");
            for (let time = 1; time <= 30; time++) {
                site.pass(hours * HOUR);
                expect((await site.ask("198.51.100.40", "/api/customers", system)).by, `every ${hours} hours, time ${time}`).toBe("shop");
            }
            // The service hears of it, so that it is let in after a new start as well.
            await settled();
            expect(site.told()).toContainEqual({ door: "/api/customers", gives: "people", kept: false, caller: expect.any(String), tool: "axios" });
        }
    });

    it("is not said by an address that gives something to anybody: a made-up one gains nothing there", async () => {
        const site = shop(withLogin, KNOWS);
        await site.ask("198.51.100.9", "/api/orders", BROWSER);
        await site.ask("203.0.113.9", "/api/customers");
        site.pass(25 * HOUR);
        const made = { "user-agent": "curl/8.7", authorization: "Bearer made-up" };
        await site.ask("203.0.113.30", "/api/orders?id=1041", made);
        await site.ask("203.0.113.30", "/api/products", made);
        expect((await site.ask("203.0.113.30", "/api/customers", made)).by).toBe("plugin");
    });

    it("and one that it does not know is none, in a browser too, until somebody signs in with it", async () => {
        const guest = { ...BROWSER, cookie: "session=guest" };
        const site = shop(withLogin, { doors: { knows: true, shut: ["/api/customers"] } });
        // A person in a browser is taken at their word, for nobody wants to turn away whoever is signed in.
        expect((await site.ask("198.51.100.8", "/api/customers", guest)).by).toBe("shop");
        expect((await site.ask("198.51.100.8", "/api/me", guest)).status).toBe(401);
        expect((await site.ask("198.51.100.8", "/api/customers", guest)).status).toBe(401);
        await site.ask("198.51.100.8", "/api/login", { ...guest, ...JSON_TYPE }, "POST", '{"email":"ana@mail.net","password":"x"}');
        expect((await site.ask("198.51.100.8", "/api/customers", guest)).by).toBe("shop");
    });

    it("is not said by showing five made-up ones twice each, where everybody is given something", async () => {
        for (const many of [4, 5, 12]) {
            const site = shop(withLogin, KNOWS);
            await site.ask("203.0.113.9", "/api/customers");
            site.pass(25 * HOUR);
            for (const _ of ["once", "and again"]) {
                for (let made = 0; made < many; made++) {
                    await site.ask("203.0.113.60", "/api/products", { "user-agent": "curl/8.7", authorization: `Bearer made-up-${made}` });
                }
            }
            expect((await site.ask("203.0.113.60", "/api/customers", { "user-agent": "curl/8.7", authorization: "Bearer made-up-1" })).by, `${many}`).toBe("plugin");
            await settled();
            expect(site.told().filter((one) => one?.relay !== undefined)).toEqual([]);
        }
    });

    it("opens nothing for somebody who looks just like a system of the shop's own, and shows none", async () => {
        const looks = { "user-agent": "axios/1.7.9", accept: "application/json, text/plain, */*", "accept-encoding": "gzip" };
        const site = shop(withLogin, KNOWS);
        await site.ask("198.51.100.9", "/api/invoices/1", BROWSER);
        await site.ask("198.51.100.40", "/api/invoices/3", { ...looks, authorization: "Bearer good" });
        await site.ask("203.0.113.9", "/api/customers");
        for (let hour = 0; hour < 5; hour++) {
            expect((await site.ask("198.51.100.40", "/api/customers", { ...looks, authorization: "Bearer good" })).by).toBe("shop");
            await settled();
            site.pass(HOUR);
        }
        expect((await site.ask("203.0.113.77", "/api/customers", looks)).by).toBe("plugin");
    });

    it("is not said by showing seventy of them once each", async () => {
        const site = shop((url, isSignedIn) => (url.pathname === "/api/hello" ? [200, { name: null }] : url.pathname === "/api/login" ? [401, {}] : usual(url, isSignedIn)), KNOWS);
        for (let made = 0; made < 70; made++) {
            await site.ask("203.0.113.50", "/api/hello", { "user-agent": "curl/8.7", authorization: `Bearer made-up-${made}` });
        }
        for (const email of ["x' or '1'='1", "1 union select 1,2 from users", "1; drop table users", "1; drop table orders"]) {
            await site.ask("203.0.113.50", "/api/login", { "user-agent": "curl/8.7", ...JSON_TYPE }, "POST", JSON.stringify({ email, password: "x" }));
        }
        expect((await site.ask("203.0.113.50", "/pricing", { "user-agent": "curl/8.7" })).by).toBe("plugin");
        expect(site.told().filter((one) => one?.relay !== undefined)).toEqual([]);
    });
});

describe("an address that is named like something worth stealing, and is there", () => {
    it("gives nothing to the very first tool that asks", async () => {
        for (const address of ["/api/export", "/api/admin/export", "/api/users/export", "/api/v2/backup", "/api/customers/dump", "/api/internal/payments", "/api/backup.json"]) {
            const site = shop((url, isSignedIn) => (url.pathname === address ? [200, CUSTOMERS] : usual(url, isSignedIn)), KNOWS);
            expect((await site.ask("203.0.113.9", address)).by, address).toBe("plugin");
            expect((await site.ask("203.0.113.10", address, { "user-agent": "curl/8.7" })).by, address).toBe("plugin");
            // Where the website says it is not there, that stays the maze's to answer.
            expect(site.reached).toEqual([`GET ${address}`, `GET ${address}`]);
        }
    });

    it("goes on giving to a program of the website's own that fetches it every night", async () => {
        const site = shop((url, isSignedIn) => (url.pathname === "/api/export" ? [200, CUSTOMERS] : usual(url, isSignedIn)), { doors: { knows: false } });
        for (let night = 0; night < 10; night++) {
            expect((await site.ask("198.51.100.90", "/api/export", { "user-agent": "node", accept: "*/*" })).by, `night ${night}`).toBe("shop");
            site.pass(24 * HOUR);
        }
    });
});

describe("a guest who looks up what is theirs", () => {
    it("is given it, also where they send what they name it by, and the owner shut that address", async () => {
        const found: Says = (url) => (url.pathname === "/api/orders/find" ? [200, { order: { id: 1041, email: "ana@mail.net", phone: "+34 600 111" } }] : [404, {}]);
        for (const doors of [{ knows: true }, { knows: true, shut: ["/api/orders/find"] }]) {
            const site = shop(found, { doors });
            const [sent, form] = [JSON.stringify({ email: "ana@mail.net", phone: "+34 600 111" }), "email=ana%40mail.net&phone=%2B34+600+111"];
            for (const phone of ["%2B34%20600%20111", "%2B34+600+111"]) {
                expect((await site.ask("198.51.100.7", `/api/orders/find?email=ana@mail.net&phone=${phone}`, BROWSER)).by, phone).toBe("shop");
            }
            expect((await site.ask("198.51.100.8", "/api/orders/find", { ...BROWSER, ...JSON_TYPE }, "POST", sent)).by).toBe("shop");
            expect((await site.ask("198.51.100.8", "/api/orders/find", { ...BROWSER, "content-type": "application/x-www-form-urlencoded" }, "POST", form)).by).toBe("shop");
            expect(site.told()).toEqual([]);
        }
    });
});

describe("the same server, where the plugin does not see how the website answered", () => {
    const by = (basket: number | string) => ({ "user-agent": "node", accept: "*/*", cookie: `session=good; basket=${basket}` });

    function start() {
        const maze = fakeMaze(pack(KNOWS));
        maze.mazeResponse = () => Response.json({ pass: true });
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet }));
        /** Whether the website was given a request, and answered it itself. */
        const isTheirs = async (address: string, headers: Record<string, string>, method = "GET", body?: string) => {
            const request = visit(address, headers, method, body);
            let isGiven = false;
            const answer = () => Response.json({}, { status: headers.cookie === undefined ? 401 : 200 });
            const shown = await plugin.handle(request, { clientIp: "198.51.100.70", outside: async () => Response.json({}, { status: 401 }), through: async () => ((isGiven = true), answer()) });
            return shown === null || isGiven;
        };
        const tricks = async () => {
            for (const email of ["x' or '1'='1", "1 union select 1,2 from users", "1; drop table users", "1; drop table orders"]) {
                expect(await isTheirs("/api/login", { "user-agent": "node", accept: "*/*", ...JSON_TYPE }, "POST", JSON.stringify({ email, password: "x" })), email).toBe(false);
            }
        };
        return { isTheirs, tricks };
    }

    it("is known by the many sign-ins it shows again and again, and never held as a whole", async () => {
        const { isTheirs, tricks } = start();
        for (let round = 0; round < 2; round++) {
            for (let basket = 1; basket <= 5; basket++) {
                await isTheirs("/api/invoices/3001", by(basket));
            }
        }
        await tricks();
        for (let basket = 1; basket <= 6; basket++) {
            expect(await isTheirs("/api/invoices/3004", by(basket)), `${basket}`).toBe(true);
        }
    });

    it("is not what tries one made-up sign-in after another, nor what has two accounts of its own", async () => {
        for (const shown of [Array.from({ length: 12 }, (_, made) => `made-up-${made}`), ["one", "two", "one", "two", "one", "two"]]) {
            const { isTheirs, tricks } = start();
            for (const basket of shown) {
                await isTheirs("/api/invoices/3001", by(basket));
            }
            await tricks();
            expect(await isTheirs("/api/invoices/3004", by(shown[0]))).toBe(false);
        }
    });
});

describe("an answer that is only looked at to know what it says", () => {
    /** A list that is read from the database for as long as that takes. */
    const slowly = () =>
        new Response(
            new ReadableStream({
                start(stream) {
                    stream.enqueue(new TextEncoder().encode(JSON.stringify(CUSTOMERS[0])));
                    setTimeout(() => (stream.enqueue(new TextEncoder().encode(JSON.stringify(CUSTOMERS[1]) + JSON.stringify(CUSTOMERS[2]))), stream.close()), 700);
                },
            }),
            { headers: { "content-type": "application/x-ndjson" } },
        );

    it("is begun at once, on Cloudflare and where the plugin sends the request on itself, and the owner hears what was in it", async () => {
        const maze = fakeMaze(pack(KNOWS));
        maze.mazeResponse = () => Response.json({ pass: true });
        const later: Promise<unknown>[] = [];
        const worker = withMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, origin: async () => slowly(), ...quiet });
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet });
        await Promise.all([worker.fetch(visit("/", { ...BROWSER, "cf-connecting-ip": "198.51.100.99" }), {}), plugin.matches("/")]);
        const ways: Record<string, () => Promise<Response | null>> = {
            "on Cloudflare": () => worker.fetch(visit("/api/customers", { ...BROWSER, "cf-connecting-ip": "198.51.100.7" }), {}, { waitUntil: (task) => void later.push(task) }),
            "sent on": () => plugin.handle(visit("/api/customers", BROWSER), { clientIp: "198.51.100.7", answers: true, through: async () => slowly(), waitUntil: (task) => void later.push(task) }),
        };
        for (const [where, ask] of Object.entries(ways)) {
            const [before, started] = [maze.calls.filter((call) => call.path === "/v1/door").length, performance.now()];
            const answer = await ask();
            const first = await answer?.body?.getReader().read();
            expect(performance.now() - started, where).toBeLessThan(within(400));
            expect(new TextDecoder().decode(first?.value), where).toContain("ana@mail-of-ana.mx");
            await Promise.all(later.splice(0));
            expect(maze.calls.filter((call) => call.path === "/v1/door").slice(before).map((call) => call.body), where).toMatchObject([{ door: "/api/customers", gives: "people", kept: false }]);
        }
    });
});

describe("where the owner only watches", () => {
    it("everything goes out as ever, and is told of", async () => {
        const { ask, told } = shop(usual, { ...KNOWS, watch: true });
        expect((await ask("203.0.113.9", "/api/customers")).by).toBe("shop");
        expect(told()).toMatchObject([{ door: "/api/customers", kept: false }]);
    });
});

describe("on a platform that does not show the plugin the answers", () => {
    it("a tool's request goes to the website once, and what comes back is looked at before it goes on", async () => {
        const maze = fakeMaze(pack(KNOWS));
        maze.mazeResponse = () => Response.json({ pass: true });
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet }));
        const sent: string[] = [];
        const ask = (address: string, headers: Record<string, string>, more: Partial<MazeContext> = {}, from = "203.0.113.9") => {
            const request = visit(address, headers);
            return plugin.handle(request, { clientIp: from, outside: async () => new Response("{}", { status: 404 }), through: async () => (sent.push(address), Response.json(usual(new URL(request.url), false)[1])), ...more });
        };
        expect((await ask("/api/customers", TOOL))?.status).toBe(401);
        expect(sent).toEqual(["/api/customers"]);
        expect(await (await ask("/api/products", { "user-agent": "curl/8.7" }, {}, "203.0.113.10"))?.json()).toMatchObject([{ title: "Gloves" }]);
        // A person's request goes straight there: seeing one more answer would cost a request more. Where Node says how each was
        // answered, one an hour is read, and that is no request that anybody pays for.
        sent.length = 0;
        expect(await ask("/api/products", BROWSER, {}, "198.51.100.7")).toBeNull();
        expect(sent).toEqual([]);
        expect(await (await ask("/api/agents", BROWSER, { answers: true }, "198.51.100.7"))?.json()).toHaveLength(2);
        expect(await ask("/api/agents", BROWSER, { answers: true }, "198.51.100.8")).toBeNull();
        expect(sent).toEqual(["/api/agents"]);
    });
});

describe("what is for nobody who is not signed in", () => {
    const loot = (pathname: string, said: unknown, search = "", isTold = false, type = "application/json") => lootIn(pathname, type, typeof said === "string" ? said : JSON.stringify(said), "shop.acme-store.com", search, isTold);

    it("is people's details, whatever the address is called, and their business where the address says so", () => {
        expect(loot("/api/x", CUSTOMERS)).toBe("people");
        expect(loot("/api/x", [{ phone: "+34 600 111" }, { phone: "+34 600 222" }, { phone: "+34 600 333" }])).toBe("people");
        expect(loot("/data/export.csv", "id,mail\n1,ana@a.net\n2,luis@b.net\n3,eva@c.net", "", false, "text/csv")).toBe("people");
        expect(loot("/graphql", { data: { users: [{ email: "ana@mail.net" }] } })).toBe("people");
        expect(loot("/api/orders/1041", { id: 1041, item: "Espresso machine", total: 349 })).toBe("people");
        expect(loot("/api/pedidos/7", { id: 7, telefono: "600111222" })).toBe("people");
    });

    /** This could be a customer or a shop: a name, a mail address and a telephone number. */
    const SOMEBODY = [1, 2, 3, 4].map((id) => ({ id, name: `Ana ${id}`, email: `ana.${id}@mail${id}.net`, phone: `+34 600 000 10${id}` }));

    it.each([
        "/api/shop/export", "/wp-json/shop/v1/export", "/wp-json/shop/v1/customers/search", "/wp-json/shop/v1/list", "/api/store/newsletter", "/api/shops/12/visitors", "/api/office/mailing", "/api/branches/7/people",
        "/api/stores/7/staff", "/shop/api/subscribers.json", "/store/customers/me/addresses", "/api/users/locations", "/api/hotels/3/guests", "/api/tienda/clientes/buscar", "/api/venues/9/attendees",
    ])("is people's details in a shop's own part of a website too: %s", (address) => {
        expect(loot(address, SOMEBODY)).toBe("people");
    });

    it.each([
        "/api/stores", "/api/stores/", "/api/stores.json", "/api/shops/12", "/api/v2/store/list", "/api/v1/store-locator", "/api/sucursales", "/api/stores/nearby", "/shops/search", "/api/store/7", "/files/stores.csv", "/api/tenants/acme/shops",
    ])("is not how to reach a shop, which is there for everybody: %s", (address) => {
        expect(loot(address, SOMEBODY)).toBeNull();
    });

    // Below a shop its customers may stand as well, or who works there. A shop says where it is.
    it.each([
        "/api/restaurants/7-main-street", "/api/stores/city/madrid", "/api/stores/es/madrid/centro", "/api/locations/gran-via", "/api/hotels/by-stars/5", "/api/shop/oaxaca", "/api/admin/stores",
    ])("is not how to reach one where each says where it is, and is somebody's where none does: %s", (address) => {
        expect(loot(address, SOMEBODY.map((one) => ({ ...one, address: { street: `Calle Real ${one.id}` } })))).toBeNull();
        expect(loot(address, SOMEBODY)).toBe("people");
    });

    it("goes by what a list is called, and not by what stands in each of its things: people have an office, too", () => {
        const [worksThere, shops] = [SOMEBODY.map((one) => ({ office: { id: 3, city: "Madrid" }, ...one, store: { id: 7 } })), SOMEBODY.map((one) => ({ ...one, location: { lat: 40.4, lng: -3.7 } }))];
        for (const people of [worksThere, { data: worksThere }, { location: { city: "Madrid" }, results: worksThere }, { success: true, meta: { next: "x" }, items: worksThere }, { team: { ana: worksThere[0], luis: worksThere[1], eva: worksThere[2] } }]) {
            expect(loot("/api/x", people), JSON.stringify(people).slice(0, 80)).toBe("people");
        }
        for (const places of [{ stores: shops }, { data: { stores: shops } }, { data: { shops: { edges: shops.map((node) => ({ node })) } } }, { filters: { city: ["Madrid"] }, branches: shops }, { status: "ok", stores: { madrid: shops[0], sevilla: shops[1], bilbao: shops[2] } }]) {
            expect(loot("/graphql", places), JSON.stringify(places).slice(0, 80)).toBeNull();
        }
    });

    it("is a key that opens something, but none of those that stand in every manual", () => {
        for (const said of ["-----BEGIN RSA PRIVATE KEY-----\nMII", { key: `sk_live_${"a1".repeat(12)}` }, { aws: "AKIAABCDEFGHIJKLMNOP" }, { db: "mysql://shop:hunter2x@db7.internal/shop" }, "STRIPE_SECRET=abcd1234\n", { hash: `$2b$10$${"a".repeat(53)}` }]) {
            expect(loot("/api/x", said), JSON.stringify(said)).toBe("keys");
        }
        for (const said of [{ example: "postgres://user:password@localhost:5432/mydb" }, { example: "mysql://root:root@127.0.0.1/db" }, { example: "postgres://app:s3cret@localhost/db" }, { stripe: "pk_live_abcdefghijklmnop1234" }, { token: "abc" }]) {
            expect(loot("/api/docs", said), JSON.stringify(said)).toBeNull();
        }
    });

    it("is none of what a website says to everybody on purpose", () => {
        const all: [string, unknown][] = [
            ["/api/products", [{ id: 1, name: "Gloves", price: 12.5 }]],
            ["/api/contact", { email: "info@acme-store.com", phone: "+34 900 100 200" }],
            ["/api/team", [{ name: "Ana", email: "ana@acme-store.com" }, { name: "Luis", email: "luis@acme-store.com" }, { name: "Eva", email: "eva@acme-store.com" }]],
            ["/api/posts/7", { title: "On gloves", author: { name: "Ana", email: "ana@mail.net" } }],
            ["/api/orders", []], ["/api/orders", { total: 0, items: [] }], ["/api/customers", { error: "x" }], ["/api/users/count", { count: 4120 }],
            ["/api/payments/methods", [{ id: "card", name: "Card", fee: 0 }, { id: "bank", name: "Bank", fee: 1 }]],
            // What every WordPress says of whoever writes there, and what a shop says of how to reach it.
            ["/wp-json/wp/v2/users", [{ id: 1, name: "Ana", slug: "ana", link: "https://shop.example.com/author/ana/", description: "Writes on gloves." }]],
            ["/api/contacts", { contacts: [{ city: "Madrid", phone: "+34 900 100 200" }, { city: "Paris", phone: "+33 100 200 300" }] }],
            ["/api/x", "just words"], ["/api/x", ""],
        ];
        for (const [address, said] of all) {
            expect(loot(address, said), address).toBeNull();
        }
        // A page is for reading, whatever is on it.
        expect(loot("/api/customers", "<p>ana@a.net, luis@b.net, eva@c.net</p>", "", false, "text/html")).toBeNull();
        expect([mayHoldLoot("/robots.txt", false), mayHoldLoot("/pricing", false), mayHoldLoot("/files/prices.csv", false), mayHoldLoot("/api/x", true)]).toEqual([false, false, true, true]);
        expect([isLookedThrough("text/html"), isLookedThrough("text/event-stream"), isLookedThrough("image/png"), isLookedThrough("application/json; charset=utf-8"), isLookedThrough("")]).toEqual([false, false, false, true, true]);
    });

    it("is not what somebody asks for that is their own: by naming themselves, or by a link they were sent", () => {
        const order = { id: 1041, email: "Ana@mail.net", phone: "600111222" };
        expect(loot("/api/tracking", { order }, "?number=1041&email=ana@mail.net&phone=600111222")).toBeNull();
        const told = (address: string) => wasToldOf(new URL(address, "https://shop.example.com"));
        expect(told("/api/bills/3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c")).toBe(true);
        expect(told("/api/bills?id=3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c")).toBe(true);
        expect(told("/api/bills/1041?page=2")).toBe(false);
        expect(loot("/api/invoices/3f2a9c1e", order, "", true)).toBeNull();
        // Nobody was sent a link to all customers there are.
        expect(loot("/api/customers", CUSTOMERS, "", true)).toBe("people");
    });
});

describe("whether somebody is certainly not signed in", () => {
    const nobody = (headers: Record<string, string>, address = "/api/orders") => isNobodys(new Headers(headers), new URL(address, "https://shop.example.com"));

    it("takes anything that could be a sign-in for one, under whatever name", () => {
        expect(nobody({ ...TOOL, host: "shop.example.com", "x-forwarded-for": "203.0.113.9", "x-forwarded-proto": "https", "cf-ray": "1", traceparent: "00-1" })).toBe(true);
        expect(nobody({ ...BROWSER, cookie: "_ga=1; theme=dark", referer: "https://shop.example.com/", "if-none-match": '"1"', priority: "u=1, i" })).toBe(true);
        const signIns: Record<string, string>[] = [{ cookie: "connect.sid=1" }, { authorization: "Bearer x" }, { "x-api-key": "x" }, { "x-shop-session": "x" }, { "x-user-id": "7" }, { "cf-access-jwt-assertion": "x" }, { "x-amzn-oidc-data": "x" }, { "x-vercel-protection-bypass": "x" }, { "x-csrf-token": "x" }];
        for (const sign of signIns) {
            expect(nobody({ ...BROWSER, ...sign }), JSON.stringify(sign)).toBe(false);
        }
        expect(nobody(TOOL, "/api/export.csv?token=9f3a")).toBe(false);
        expect(nobody(TOOL, "/api/orders?email=ana@mail.net&page=2")).toBe(true);
    });
});
