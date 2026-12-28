// Who must never be held, each as it really behaves, and that none of what spares them is of any
// use to something that hunts. If the plugin ever holds a visitor of yours that belongs in this
// file, add it here.

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { createMaze, type MazeContext, type Pack, VERSION } from "../src/core.js";
import { knownBuiltIn, knownFrom, knownReady } from "../src/known.js";
import { mazeProxy } from "../src/next.js";
import { ENDPOINT, fakeMaze, mazeCalls, OTHER_TRICKS, pack, settled, sha256, SITE_KEY, visit, warmed } from "./helpers.js";

const SEARCH_ENGINE = "66.249.66.1";
const SEARCH_ENGINE_SIX = "2001:4860:4801:10::23";
const RANGES = ["66.249.66.0/27", "157.55.39.0/24", "2001:4860:4801:10::/64"];
const HOME = "198.51.100.7";
const OFFICE = "203.0.113.9";

const marks = (from: string) => ({ "sec-fetch-site": from, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", "accept-language": "es-MX,es;q=0.9" });
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const OLD_PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1";
const NEW_PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const CRAWLER = { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", accept: "*/*" };
const APP = { "user-agent": "ShopApp/4.2 (iOS)" };
const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
const GATED = ["me", "cart", "orders", "notifications", "wishlist", "addresses", "points", "coupons", "messages", "settings", "devices", "returns"].map((name) => `/api/${name}`);

/** What the shop itself answers. Its sign-in is "session=good" or the key "good-token". */
function shopAnswers(request: Request): Response {
    const { pathname } = new URL(request.url);
    const signedIn = (request.headers.get("cookie") ?? "").includes("session=good") || request.headers.get("authorization") === "Bearer good-token";
    if (request.method === "POST" && /\/(?:login|token)$/.test(pathname)) {
        return request.headers.get("x-password") === "right" ? new Response("{}", { headers: { "set-cookie": "session=good; HttpOnly" } }) : new Response("{}", { status: 401 });
    }
    if (request.method === "POST" && pathname.includes("webhook")) {
        return new Response("{}", { status: request.headers.has("x-valid") ? 200 : 400 });
    }
    if (GATED.includes(pathname) || /^\/api\/orders\/\d+$/.test(pathname)) {
        return new Response("[]", { status: signedIn ? 200 : 401 });
    }
    if (pathname.startsWith("/api/staff-")) {
        return new Response("{}", { status: signedIn ? 403 : 401 });
    }
    return new Response("a page", { status: pathname === "/" || /^\/(?:pricing|products?)(?:\/|$)/.test(pathname) ? 200 : 404 });
}

interface Asked {
    /** Who answered: the shop itself, or the plugin in its place. */
    by: "shop" | "plugin";
    status: number;
    address: string;
}

function shop(overrides: Partial<Pack> = {}, options: Partial<Parameters<typeof createMaze>[0]> = {}) {
    const said: string[] = [];
    const maze = fakeMaze(pack({ known: "7", lets: true, ...overrides }));
    maze.mazeResponse = () => Response.json({ pass: false, status: 401, headers: [["content-type", "application/json"]], bodyBase64: btoa("{}") });
    let list: () => Response = () => Response.json({ version: "7", ranges: RANGES });
    const doFetch = (async (input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(`${ENDPOINT}/v1/known/`) ? list() : maze.fetch(input, init))) as typeof fetch;
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: doFetch, warn: (line) => void said.push(line), ...options }));
    const ask = async (from: string, address: string, headers: Record<string, string> = {}, method = "GET"): Promise<Asked> => {
        const request = visit(address, headers, method, method === "GET" || method === "HEAD" ? undefined : "{}");
        const context: MazeContext = {
            clientIp: from,
            answers: true,
            own: async (pathname) => shopAnswers(visit(pathname)).status,
            outside: async (pathname) => shopAnswers(visit(pathname)),
        };
        const shown = await plugin.handle(request, context);
        if (shown !== null) {
            return { by: "plugin", status: shown.status, address };
        }
        const answer = shopAnswers(request);
        await plugin.answered(request, context, answer.status, answer.headers.getSetCookie());
        return { by: "shop", status: answer.status, address };
    };
    return {
        ask,
        plugin,
        maze,
        said,
        /** The list of search engines does not arrive. */
        withoutList: () => void (list = () => new Response("down", { status: 503 })),
        /** Asks for one address after another, and says which of them the shop did not answer itself. */
        all: async (from: string, addresses: string[], headers: Record<string, string> = {}, method = "GET") => {
            const turned: string[] = [];
            for (const address of addresses) {
                if ((await ask(from, address, headers, method)).by !== "shop") {
                    turned.push(address);
                }
            }
            return turned;
        },
        /** Something hunts from an address, under any name, and is held for it. */
        hunter: async (from: string, agent = "python-requests/2.32") => {
            await ask(from, TRICK, { "user-agent": agent });
            expect((await ask(from, "/pricing?x=1", { "user-agent": agent })).by).toBe("plugin");
        },
    };
}

const many = (count: number, address: (number: number) => string) => Array.from({ length: count }, (_, number) => address(number));

describe("who is never held", () => {
    it("a search engine, after the shop has moved to other addresses", async () => {
        const { ask, all, maze } = shop();
        for (const from of [SEARCH_ENGINE, SEARCH_ENGINE_SIX, "157.55.39.77"]) {
            expect(await all(from, many(60, (number) => `/old-page-${number}`), CRAWLER)).toEqual([]);
            expect(await all(from, many(20, (number) => `/api/old-${number}`), CRAWLER)).toEqual([]);
            // The next page of the products is the next page, not the first one over again.
            expect(await ask(from, "/products?page=2", CRAWLER)).toMatchObject({ by: "shop", status: 200 });
            // Somebody links to the shop with a trick in the link, and the search engine follows it.
            expect((await ask(from, TRICK, CRAWLER)).by).toBe("shop");
            expect((await ask(from, "/pricing", CRAWLER)).by).toBe("shop");
        }
        expect(mazeCalls(maze)).toHaveLength(0);
    });

    it("a search engine is shown the shop's own answer where the maze is, so that no fake is ever found by searching", async () => {
        const { ask, maze } = shop();
        for (const address of ["/.env", "/api/admin/export", "/assets/app.js.map"]) {
            expect(await ask(SEARCH_ENGINE, address, CRAWLER), address).toMatchObject({ by: "shop", status: 404 });
        }
        expect(mazeCalls(maze)).toHaveLength(0);
    });

    it("a scanner that tests the shop at its owner's order, whatever it sends, by the address the owner gave", async () => {
        const { ask, all, maze } = shop({}, { scanners: ["198.51.100.70", " 192.0.2.128/25", "2a02:4780:9::/48", "nonsense", "0.0.0.0/0"] });
        for (const from of ["198.51.100.70", "192.0.2.200", "2a02:4780:9:1::5"]) {
            // It sees what is there: a hole it does not find is one nobody closes. And of the maze it sees nothing, or that would be in its report.
            expect(await all(from, [TRICK, "/.env", "/api/admin/export", ...many(40, (number) => `/api/guess-${number}`)], { "user-agent": "scanner/1.0" }), from).toEqual([]);
        }
        expect(mazeCalls(maze)).toHaveLength(0);
        // The address beside it is somebody else's.
        expect((await ask("198.51.100.71", "/.env", { "user-agent": "scanner/1.0" })).by).toBe("plugin");
    });

    it("anybody, on a count, before the list of search engines has arrived", async () => {
        const site = shop();
        site.withoutList();
        expect(await site.all(SEARCH_ENGINE, many(60, (number) => `/old-page-${number}`), CRAWLER)).toEqual([]);
        // A trick is a trick all the same.
        await site.hunter(OFFICE);
    });

    it("the owner's own link checker, which finds a good many dead links among many more that work", async () => {
        const { all } = shop();
        const checker = { "user-agent": "Screaming Frog SEO Spider/22.0" };
        const links = many(200, (number) => (number % 4 === 0 ? `/gone-${number}` : `/products/item-${number}`));
        expect(await all(HOME, links, checker)).toEqual([]);
    });

    it("an app that is opened in the morning with last night's sign-in", async () => {
        const { all, ask } = shop();
        const lastNight = { ...APP, authorization: "Bearer last-nights-token" };
        expect(await all(HOME, GATED, lastNight)).toEqual([]);
        expect(await ask(HOME, "/api/login", { ...APP, "x-password": "right" }, "POST")).toMatchObject({ by: "shop", status: 200 });
        expect(await all(HOME, GATED, { ...APP, authorization: "Bearer good-token" })).toEqual([]);
    });

    it("an app that asks for everything before anybody has signed in: it may still sign in, and is then let go", async () => {
        const { all, ask, maze } = shop();
        const turned = await all(HOME, GATED, APP);
        expect(turned.length, "it is held after a while").toBeGreaterThan(0);
        expect(await ask(HOME, "/api/login", { ...APP, "x-password": "wrong" }, "POST"), "a wrong password is the shop's to refuse").toMatchObject({ by: "shop", status: 401 });
        expect(await ask(HOME, "/api/login", { ...APP, "x-password": "right" }, "POST")).toMatchObject({ by: "shop", status: 200 });
        // From the very next request on it is anybody's app, and the service has let it go as well.
        expect(await all(HOME, GATED, { ...APP, authorization: "Bearer good-token" })).toEqual([]);
        expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ letIn: true, held: false, tripped: [], path: "/api/login", observe: true });
    });

    it("the same on Next.js, where the plugin sends the sign-in on to the website itself", async () => {
        const maze = fakeMaze(pack({ lets: true }));
        maze.mazeResponse = () => Response.json({ pass: false, status: 401, headers: [], bodyBase64: btoa("{}") });
        const reached: string[] = [];
        const both = (async (input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).startsWith(ENDPOINT)) {
                return maze.fetch(input, init);
            }
            const request = new Request(String(input), init);
            reached.push(`${request.method} ${new URL(request.url).pathname}`);
            return shopAnswers(request);
        }) as typeof fetch;
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: both, warn: () => undefined, trustProxy: 1 });
        process.env.PORT = "3000";
        try {
            const from = { "x-forwarded-for": HOME, ...APP };
            await run(visit("/", { ...from, "user-agent": "warm" }));
            for (const address of GATED) {
                await run(visit(address, from));
            }
            expect((await run(visit("/pricing?x=1", from)))?.status, "it is held").toBe(200);
            const login = (password: string) => run(visit("/api/login", { ...from, "x-password": password, "content-length": "2" }, "POST", "{}"));
            const wrong = await login("wrong");
            expect([wrong?.status, reached.at(-1)]).toEqual([401, "POST /api/login"]);
            const right = await login("right");
            expect([right?.status, right?.headers.get("set-cookie")]).toEqual([200, "session=good; HttpOnly"]);
            expect(await run(visit("/pricing?x=1", from)), "it is let go").toBeUndefined();
        } finally {
            delete process.env.PORT;
        }
    });

    it("a person with an old phone, signed out, on a page that asks for what only the signed-in may have", async () => {
        const { ask, all } = shop();
        const phone = { "user-agent": OLD_PHONE, "accept-language": "es-MX", referer: "https://shop.acme-store.com/" };
        // Somebody else's browser has been here: this website's visitors do say where they come from.
        await ask(HOME, "/", { "user-agent": CHROME, ...marks("none") });
        expect((await ask("198.51.100.8", "/", phone)).by).toBe("shop");
        expect(await all("198.51.100.8", GATED.slice(0, 7), phone)).toEqual([]);
    });

    it("anybody beside a hunter in the same office or on the same phone network, whatever browser they have", async () => {
        const site = shop();
        // The hunter is a program that goes by the name of the browser most people have.
        await site.hunter(OFFICE, CHROME);
        const people: [string, Record<string, string>][] = [
            ["the very same browser, for real", { "user-agent": CHROME, ...marks("same-origin") }],
            ["the same, coming from a search result", { "user-agent": CHROME, ...marks("cross-site"), referer: "https://www.google.com/" }],
            ["the same, having typed the address", { "user-agent": CHROME, ...marks("none") }],
            ["a new phone", { "user-agent": NEW_PHONE, ...marks("same-origin") }],
            ["an old phone, which says nothing of where it comes from", { "user-agent": OLD_PHONE, "accept-language": "es-MX" }],
        ];
        for (const [who, headers] of people) {
            expect(await site.ask(OFFICE, "/pricing?colour=blue", headers), who).toMatchObject({ by: "shop", status: 200 });
            expect(await site.ask(OFFICE, "/api/login", { ...headers, "x-password": "right" }, "POST"), who).toMatchObject({ by: "shop", status: 200 });
            expect(await site.all(OFFICE, GATED, { ...headers, cookie: "session=good" }), who).toEqual([]);
        }
    });

    it("anybody beside a hunter on a website without https, where no browser says where it comes from", async () => {
        const site = shop();
        await site.hunter(OFFICE);
        expect((await site.ask(OFFICE, "/pricing?colour=blue", { "user-agent": CHROME, "accept-language": "es-MX" })).by).toBe("shop");
    });

    it("a payment service that calls the shop, from a network a hunter uses as well, and is refused for reasons of its own", async () => {
        const site = shop();
        await site.hunter(OFFICE);
        const service = { "user-agent": "Stripe/1.0 (+https://stripe.com/docs/webhooks)" };
        expect(await site.ask(OFFICE, "/api/webhooks/stripe", { ...service, "x-valid": "1" }, "POST")).toMatchObject({ by: "shop", status: 200 });
        const calls = many(40, (number) => `/api/webhooks/kind-${number % 12}`);
        expect(await site.all("198.51.100.60", calls, service, "POST")).toEqual([]);
        expect(await site.ask("198.51.100.60", "/pricing?x=1", service)).toMatchObject({ by: "shop" });
    });

    it("forty people's apps behind one address of a phone network, some of them signed out", async () => {
        const { all } = shop();
        for (let person = 0; person < 40; person++) {
            const app = { "user-agent": `ShopApp/4.${person % 7} (Android ${10 + (person % 5)}; build ${person})` };
            const signedIn = person % 4 !== 0;
            expect(await all(OFFICE, ["/", "/products", ...(signedIn ? GATED : GATED.slice(0, 3))], signedIn ? { ...app, authorization: "Bearer good-token" } : app), `person ${person}`).toEqual([]);
        }
    });

    it("a monitor that asks for the same few pages all day, through a bad hour as well", async () => {
        const { all } = shop();
        const monitor = { "user-agent": "UptimeRobot/2.0" };
        expect(await all(HOME, many(300, (number) => ["/", "/pricing", "/status", "/health"][number % 4]), monitor, "HEAD")).toEqual([]);
    });

    it("a partner's system that reads its own records by the hundred, some of which are gone", async () => {
        const { all } = shop();
        const partner = { "user-agent": "okhttp/4.12", authorization: "Bearer good-token" };
        expect(await all(HOME, many(300, (number) => `/api/orders/${1000 + number}`), partner)).toEqual([]);
        expect(await all(HOME, GATED, partner)).toEqual([]);
    });
});

describe("who was once held, and is not any more", () => {
    // Each of these was found by reading the plugin with other eyes, and by trying it out.
    const person = { "user-agent": CHROME, ...marks("same-origin") };
    const opened = { ...person, "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };

    it("a shopper who looks for a size in feet or inches, and goes through the pages of what there is", async () => {
        const { all, maze } = shop();
        for (const size of ["55%22", "6%27"]) {
            expect(await all(HOME, many(30, (page) => `/products?size=${size}&orderby=price&page=${page}`), person)).toEqual([]);
            expect(await all(HOME, many(12, (page) => `/products?size=${size}&page=${page}`), { ...APP, authorization: "Bearer good-token" })).toEqual([]);
        }
        expect(await all("198.51.100.20", many(40, (inches) => `/products?sku=TV-${inches}%22`), APP), "a warehouse that asks for one screen after another").toEqual([]);
        expect(mazeCalls(maze)).toHaveLength(0);
    });

    it("anybody whose requests get a strange header from the shop's own host, whatever they open", async () => {
        const { all } = shop();
        for (const strange of [{ "x-real-ip": "127.0.0.1" }, { "x-original-url": "/index.php" }] as Record<string, string>[]) {
            const bookmarks = ["/", "/pricing", "/products/a", "/products/b", "/products/c", "/pricing?plan=pro", "/product/9", "/products?page=2"];
            expect(await all(HOME, bookmarks, { ...opened, ...strange })).toEqual([]);
            expect(await all(HOME, bookmarks, { ...person, ...strange })).toEqual([]);
        }
    });

    it("three links with a trick in them are still too many, whatever the host adds", async () => {
        const { ask } = shop();
        const strange = { ...opened, "x-real-ip": "127.0.0.1" };
        for (const address of ["/", "/pricing", "/products/a"]) {
            expect((await ask(HOME, `${address}?ref=..%2F..%2F..%2Fetc%2Fpasswd`, strange)).by).toBe("plugin");
        }
        expect((await ask(HOME, "/pricing?x=1", strange)).by).toBe("plugin");
    });

    it("forty people behind one address who follow a dead link each, after the shop has moved", async () => {
        for (const from of ["cross-site", "none"]) {
            const { ask } = shop();
            for (let number = 0; number < 60; number++) {
                await ask(OFFICE, `/old/article-${number}-${"abcdefghij"[number % 10]}`, { ...opened, "user-agent": `${CHROME} v${number}`, "sec-fetch-site": from });
            }
            expect((await ask(OFFICE, "/pricing?x=1", { ...opened, "user-agent": `${CHROME} somebody else` })).by, from).toBe("shop");
        }
    });

    it("one person who follows forty of them alone still is", async () => {
        const { all } = shop();
        const gone = await all(HOME, many(60, (number) => `/old/article-${"abcdefghijklmnopqrstuvwxyz"[number % 26]}${number > 25 ? "x" : ""}${number > 51 ? "y" : ""}`), { ...opened, "sec-fetch-site": "cross-site" });
        expect(gone.length).toBeGreaterThan(0);
    });

    it("whoever was let go: what they were counted for before is forgotten with it", async () => {
        let clock = Date.now();
        const site = shop({ ttlSeconds: 60 }, { now: () => clock });
        const walks = () => site.all(OFFICE, many(9, (number) => `/api/gone-${"abcdefghi"[number]}`), APP);
        expect((await walks()).length, "it is held on what it was refused").toBeGreaterThan(0);
        expect((await site.ask(OFFICE, "/pricing?x=1", APP)).by).toBe("plugin");
        // The owner lets everybody go, and the plugin hears of it.
        site.maze.packResponse = () => Response.json(pack({ known: "7", lets: true, ttlSeconds: 60, letGo: Math.floor(clock / 1000) }));
        clock += 61_000;
        await site.ask(HOME, "/", APP);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect((await site.ask(OFFICE, "/pricing?x=1", APP)).by).toBe("shop");
        expect((await site.ask(OFFICE, "/api/gone-z", APP)).by).toBe("shop");
        expect((await site.ask(OFFICE, "/pricing?x=1", APP)).by, "one more dead address does not bring it all back").toBe("shop");
        // It goes on, and is held again for what it does from here on.
        await walks();
        expect((await site.ask(OFFICE, "/pricing?x=1", APP)).by).toBe("plugin");
    });
});

describe("staff of a website that tells outsiders there is nothing", () => {
    const LISTED = ["/xmlrpc.php", "/intranet", "/api/exports/all"];
    const STAFF = { "user-agent": CHROME, ...marks("none"), "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", cookie: "session=good" };
    const SCRIPT = { "user-agent": "python-requests/2.32", authorization: "Bearer good-token" };
    const THIEF = { "user-agent": "curl/8.7" };

    /** The service asked about these addresses as an outsider, and was told that nothing is there. isStaffs is whether staff is told the same. */
    async function backOffice(answers: boolean, isStaffs: boolean) {
        const maze = fakeMaze(pack({ traps: LISTED }));
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, warn: () => undefined }));
        const says = (request: Request) => new Response("the shop's", { status: isStaffs && shopAnswers(visit("/api/orders", Object.fromEntries(request.headers))).status === 200 ? 200 : LISTED.includes(new URL(request.url).pathname) ? 404 : 200 });
        const ask = async (from: string, address: string, headers: Record<string, string>) => {
            const request = visit(address, headers);
            const context: MazeContext = { clientIp: from, answers, own: async (pathname) => says(visit(pathname)).status, outside: async (pathname) => says(visit(pathname)), ...(answers ? {} : { through: async () => says(request) }) };
            const shown = await plugin.handle(request, context);
            if (shown !== null) {
                return `${shown.status} ${await shown.text()}`;
            }
            await plugin.answered(request, context, says(request).status);
            return `${says(request).status} the shop's`;
        };
        return { ask, maze };
    }

    it.each([["hears how it answers", true], ["does not", false]])("are shown what is there, also when somebody else was just told there is nothing, where the plugin %s", async (_, answers) => {
        const { ask } = await backOffice(answers, true);
        for (const address of LISTED) {
            // Somebody who hunts asks for it first, from somewhere else.
            await ask(OFFICE, address, THIEF);
            expect(await ask(HOME, address, STAFF), address).toBe("200 the shop's");
            expect(await ask("198.51.100.8", address, SCRIPT), address).toBe("200 the shop's");
        }
        expect(await ask("198.51.100.8", "/pricing?x=1", SCRIPT)).toBe("200 the shop's");
    });

    it("but where there is nothing for them either, a program that asks for it is a hunter as any other", async () => {
        for (const [answers, first] of [[true, "404 the shop's"], [false, "200 SECRET=fake_123"]] as const) {
            const { ask, maze } = await backOffice(answers, false);
            expect(await ask(OFFICE, "/xmlrpc.php", SCRIPT), "its own answer says so, and nobody else's").toBe(first);
            expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ path: "/xmlrpc.php", tripped: ["bait"] });
            await ask(OFFICE, "/pricing?x=1", SCRIPT);
            expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ path: "/pricing", held: true });
        }
    });
});

describe("what spares them hides nothing that hunts", () => {
    it("the name of a search engine, from anywhere else", async () => {
        const { ask, all } = shop();
        const turned = await all(OFFICE, many(40, (number) => `/guess-${number}`), CRAWLER);
        expect(turned.length).toBeGreaterThan(0);
        expect((await ask(OFFICE, "/pricing?x=1", CRAWLER)).by).toBe("plugin");
    });

    it("a search engine's address that only the sender speaks for", async () => {
        const { plugin } = shop();
        const context: MazeContext = { clientIp: SEARCH_ENGINE, vouched: false, own: async () => 200, outside: async () => new Response("the outside view") };
        await plugin.handle(visit("/", CRAWLER), context);
        expect(await (await plugin.handle(visit(TRICK, CRAWLER), context))?.text()).toBe("the outside view");
        expect(await plugin.handle(visit(TRICK, CRAWLER), { ...context, vouched: true }), "where the platform says so, it is").toBeNull();
    });

    it("the name of a new browser, by something that says nothing of what a new browser says", async () => {
        const site = shop();
        await site.ask(HOME, "/", { "user-agent": NEW_PHONE, ...marks("none") });
        await site.hunter(OFFICE);
        for (const agent of [CHROME, NEW_PHONE]) {
            expect((await site.ask(OFFICE, "/pricing?x=1", { "user-agent": agent, "accept-language": "en" })).by, agent).toBe("plugin");
        }
    });

    it("the name of an old phone: what it does itself it is held for", async () => {
        const site = shop();
        await site.ask(HOME, "/", { "user-agent": CHROME, ...marks("none") });
        const phone = { "user-agent": OLD_PHONE, "accept-language": "es-MX" };
        for (const trick of [TRICK, ...OTHER_TRICKS]) {
            expect((await site.ask(OFFICE, trick, phone)).by, "each one is stopped by itself").toBe("plugin");
        }
        expect((await site.ask(OFFICE, "/pricing?x=1", phone)).by).toBe("plugin");
        const slower = shop();
        const refused = [..."abcdefghijklmnopqrstuvwxyz"].flatMap((letter) => [`/api/staff-${letter}`, `/api/staff-${letter}${letter}`]);
        expect((await slower.all(OFFICE, refused, phone)).length, "refused again and again, later than others").toBeGreaterThan(20);
    });

    it("another name with every request: a hunt that is spread over many names is one hunt", async () => {
        const { all, ask } = shop();
        const turned: string[] = [];
        for (let number = 0; number < 12; number++) {
            turned.push(...(await all(OFFICE, [GATED[number]], { "user-agent": `tool/${number}` })));
        }
        expect(turned.length, "it is held after a while").toBeGreaterThan(0);
        expect((await ask(OFFICE, "/pricing?x=1", { "user-agent": "tool/999" })).by).toBe("plugin");
        // And its many names do not make what it is refused look like what everybody is refused.
        const site = shop();
        for (let number = 0; number < 5; number++) {
            await site.all(OFFICE, GATED.slice(0, 4), { "user-agent": `tool/${number}` });
        }
        expect((await site.all("198.51.100.90", GATED, { "user-agent": "tool/1" })).length).toBeGreaterThan(0);
    });

    it("an address that sounds like a call from a service, with a trick in it", async () => {
        const { ask } = shop();
        const caller = { "user-agent": "curl/8.7" };
        await ask(OFFICE, "/api/webhooks/x?file=..%2F..%2F..%2Fetc%2Fpasswd", caller, "POST");
        expect((await ask(OFFICE, "/api/webhooks/x", caller, "POST")).by, "by its own name it is held, whatever it calls").toBe("plugin");
    });

    it("one made-up key after another is guessing them, not a sign-in that ran out: ten of a tool's, and hundreds of an app's, which has as many as people have it on one network", async () => {
        for (const [looks, enough] of [[{ "user-agent": "curl/8.7", accept: "*/*" }, 10], [APP, 500]] as [Record<string, string>, number][]) {
            const { ask, maze } = shop();
            for (let number = 0; number < enough + 2; number++) {
                await ask(OFFICE, GATED[number % 3], { ...looks, authorization: `Bearer guess-${number}` });
            }
            expect(mazeCalls(maze).some((call) => (call.body?.tripped as string[]).includes("sign-in"))).toBe(true);
            expect((await ask(OFFICE, "/api/login", { ...looks, "x-password": "right" }, "POST")).by, "and what guesses does not get to sign in").toBe("plugin");
        }
    });

    it("being held only for refusals lets nothing through but three tries to sign in", async () => {
        const { ask, all } = shop();
        const staff = { ...APP, authorization: "Bearer good-token" };
        await all(OFFICE, many(9, (number) => `/api/staff-${String.fromCharCode(97 + number)}`), staff);
        expect((await ask(OFFICE, "/api/orders", staff, "POST")).by, "it is signed in: this is no sign-in").toBe("plugin");
        for (const by of ["shop", "shop", "shop", "plugin", "plugin"]) {
            expect((await ask(OFFICE, "/api/login", { ...staff, "x-password": "wrong" }, "POST")).by).toBe(by);
        }
    });

    it("and none at all once there was a trick or bait in it", async () => {
        const { ask, all } = shop();
        await all(OFFICE, GATED, APP);
        await ask(OFFICE, "/.env", APP);
        expect((await ask(OFFICE, "/api/login", { ...APP, "x-password": "right" }, "POST")).by).toBe("plugin");
        const other = shop();
        await other.ask(OFFICE, TRICK, APP);
        expect((await other.ask(OFFICE, "/api/login", { ...APP, "x-password": "right" }, "POST")).by).toBe("plugin");
    });

    it("a hunter in a real browser, which goes on with a program under the same name", async () => {
        const { ask } = shop();
        const browser = { "user-agent": CHROME, ...marks("same-origin") };
        for (const trick of [TRICK, ...OTHER_TRICKS]) {
            expect((await ask(OFFICE, trick, browser)).by, "each one is stopped by itself").toBe("plugin");
        }
        expect((await ask(OFFICE, "/pricing?x=1", browser)).by).toBe("plugin");
        expect((await ask(OFFICE, "/pricing?x=1", { "user-agent": CHROME })).by).toBe("plugin");
    });

    it("a held visitor that says it was let go elsewhere: the service's list still names it", async () => {
        const name = (await sha256(`cantic-decoy-visitor:${SITE_KEY}:${OFFICE}\n${APP["user-agent"]}`)).slice(0, 16);
        const strict = shop({ held: [name] });
        expect((await strict.ask(OFFICE, "/api/login", { ...APP, "x-password": "right" }, "POST")).by).toBe("plugin");
        // Held lightly by another copy of the plugin while this one was there already: this copy lets it sign in as well.
        let clock = Date.now();
        const light = shop({ ttlSeconds: 60 }, { now: () => clock });
        expect((await light.ask(OFFICE, "/pricing?x=1", APP)).by).toBe("shop");
        light.maze.packResponse = () => Response.json(pack({ known: "7", lets: true, held: [name], light: [name] }));
        clock += 2 * 60_000;
        await light.ask(OFFICE, "/pricing", APP);
        await settled();
        expect((await light.ask(OFFICE, "/pricing?x=1", APP)).by).toBe("plugin");
        expect((await light.ask(OFFICE, "/api/login", { ...APP, "x-password": "right" }, "POST")).by).toBe("shop");
        expect((await light.ask(OFFICE, "/pricing?x=1", APP)).by).toBe("shop");
    });
});

describe("a key that was taken from the maze", () => {
    const KEY = "svc_9f86d081884c7d659a2f";
    const digest = async (key: string) => (await sha256(`cantic-decoy-taken:${SITE_KEY}:${key}`)).slice(0, 16);

    it("is known again on the shop's own addresses, from wherever it is sent, and by any name", async () => {
        const ways: [string, string, Record<string, string>][] = [
            ["a bearer key", "/api/orders", { authorization: `Bearer ${KEY}` }],
            ["a bare one", "/api/orders", { authorization: KEY }],
            ["a header for keys", "/pricing", { "x-api-key": KEY }],
            ["a password", "/api/orders", { authorization: `Basic ${btoa(`admin:${KEY}`)}` }],
            ["in the address", `/api/orders?api_key=${KEY}`, {}],
        ];
        for (const [way, address, headers] of ways) {
            const { ask, maze } = shop({ taken: [await digest("another-one-entirely"), await digest(KEY)] });
            // An address nothing was ever seen from.
            const thief = { "user-agent": "curl/8.7" };
            expect((await ask("198.51.100.99", address, { ...thief, ...headers })).by, way).toBe("plugin");
            expect(mazeCalls(maze)[0].body, way).toMatchObject({ tripped: ["stolen"], held: true });
            expect((await ask("198.51.100.99", "/pricing?x=1", thief)).by, way).toBe("plugin");
        }
    });

    it("is never mistaken: nobody else's key is, and none is sent anywhere", async () => {
        const { ask, maze, said } = shop({ taken: [await digest(KEY)] }, { log: true });
        const others: Record<string, string>[] = [{ authorization: "Bearer good-token" }, { authorization: `Bearer ${"x".repeat(400)}` }, { authorization: "Basic %%%" }, { "x-api-key": "short" }];
        for (const headers of others) {
            expect((await ask(HOME, "/api/orders", { ...APP, ...headers })).by).toBe("shop");
        }
        expect(mazeCalls(maze)).toHaveLength(0);
        expect(said.join("\n")).not.toContain("good-token");
        // What the service hands over is believed only in the plugin's own form.
        const odd = shop({ taken: ["*", "", KEY, 7 as unknown as string] });
        expect((await odd.ask(HOME, "/api/orders", { ...APP, authorization: `Bearer ${KEY}` })).by).toBe("shop");
    });
});

describe("what leaves the website", () => {
    it("is written down word for word where the owner asks for it", async () => {
        let clock = Date.now();
        const { ask, said, maze, plugin } = shop({}, { log: true, now: () => clock });
        await ask(HOME, "/pricing", { "user-agent": CHROME, ...marks("same-origin"), cookie: "session=good" });
        const before = said.length;
        expect(said.join("\n")).toContain(`GET ${ENDPOINT}/v1/pack (with your site key, x-decoy-client: ${VERSION} custom)`);
        await ask(HOME, "/api/orders", { "user-agent": CHROME, ...marks("same-origin"), cookie: "session=good" });
        expect(said, "nothing of an ordinary visitor's").toHaveLength(before);
        await ask(OFFICE, "/.env", { ...APP, cookie: "session=mine", authorization: "Bearer mine" });
        expect(said).toHaveLength(before + 1);
        expect(said.at(-1)).toContain(JSON.stringify(mazeCalls(maze)[0].body));
        expect(said.at(-1)).not.toContain("mine");
        // The key that opens the owner's page is never written down.
        expect(said.join("\n")).not.toContain(SITE_KEY);
        // Nor is anything that goes along beside it left out.
        expect(said.at(-1)).toContain("content-type: application/json");
        plugin.passedBy("/login", "somebody");
        clock += 60 * 60_000;
        await plugin.matches("/");
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(said.at(-1)).toMatch(/\/v1\/pack \(with your site key, .*x-decoy-unseen: \/login\)$/);
    });
});

describe("a list of ranges", () => {
    it("is read for what it says, and nothing in it that is not a range", () => {
        const known = knownFrom(["192.0.2.0/24", "192.0.3.128/25", "2001:db8:1:2::/64", "10.0.0.0/8", "0.0.0.0/0", "::/0", "192.0.2.0", "192.0.2.0/33", "x/24", "1.2.3.4/24/5", 7, null, "300.1.1.1/24"]);
        expect(known.size).toBe(3);
        for (const inside of ["192.0.2.0", "192.0.2.255", "::ffff:192.0.2.9", "192.0.3.128", "192.0.3.255", "2001:db8:1:2::", "2001:db8:1:2:ffff:ffff:ffff:ffff", "[2001:DB8:1:2::9]"]) {
            expect(known.includes(inside), inside).toBe(true);
        }
        for (const outside of ["192.0.1.255", "192.0.3.0", "192.0.3.127", "192.0.4.0", "2001:db8:1:1:ffff::", "2001:db8:1:3::", "10.0.0.1", "", "nonsense", "192.0.2.256", "::1"]) {
            expect(known.includes(outside), outside).toBe(false);
        }
        for (const nothing of [undefined, null, "192.0.2.0/24", {}, []]) {
            expect(knownFrom(nothing).size).toBe(0);
        }
    });

    it("comes with the plugin: the search engines and the scanners that companies order, as they were when it was made, and up to date", () => {
        const known = knownBuiltIn();
        expect(known.size).toBeGreaterThan(700);
        expect(knownBuiltIn()).toBe(known);
        for (const [who, address] of [["Google", "66.249.66.1"], ["Google", "2001:4860:4801:10::1"], ["Bing", "157.55.39.77"], ["Apple", "17.166.21.9"], ["Qualys", "64.39.97.3"], ["Censys", "66.132.159.8"]]) {
            expect(known.includes(address), who).toBe(true);
        }
        // Where people sit, and where anybody can rent a machine, is none of them.
        for (const address of ["203.0.113.9", "8.8.8.8", "1.1.1.1", "127.0.0.1", "192.168.1.5", "2a02:4780:9:1::5"]) {
            expect(known.includes(address), address).toBe(false);
        }
        const { status, stderr } = spawnSync("node", [fileURLToPath(new URL("../scripts/rules.mjs", import.meta.url)), "--check"], { encoding: "utf8" });
        expect([status, stderr]).toEqual([0, ""]);
    });

    it("may come ready to be looked through, and then says the same", () => {
        const number = (address: string) => address.split(".").reduce((sum, part) => sum * 256 + Number(part), 0);
        const ready = knownReady({
            version: "7",
            four: [number("66.249.66.0"), number("66.249.66.31"), number("157.55.39.0"), number("157.55.39.255")],
            six: ["20014860480100100000000000000000", "2001486048010010ffffffffffffffff"],
        } as object);
        const read = knownFrom(RANGES);
        expect(ready?.size).toBe(read.size);
        for (const address of ["66.249.65.255", "66.249.66.0", SEARCH_ENGINE, "66.249.66.31", "66.249.66.32", "157.55.38.255", "157.55.39.0", "157.55.39.255", "157.55.40.0", SEARCH_ENGINE_SIX, "2001:4860:4801:f:ffff::", "2001:4860:4801:11::", "::ffff:66.249.66.1", "0.0.0.0", "255.255.255.255", "::", "", "nonsense"]) {
            expect(ready?.includes(address), address).toBe(read.includes(address));
        }
        // An older service has none, and what is no such list is none.
        for (const none of [{}, { ranges: RANGES }, { four: [1, 2] }, { six: [] }, { four: [1], six: [] }, { four: ["a", "b"], six: [] }, { four: [], six: [1, 2] }, { four: "12", six: "" }, { four: many(10_002, String), six: [] }]) {
            expect(knownReady(none as object), JSON.stringify(none).slice(0, 40)).toBeNull();
        }
        expect(knownReady({ four: [], six: [] })?.includes("1.2.3.4")).toBe(false);
        // One that is far too wide lets nobody pass who would not have been let pass before.
        const wide = knownReady({ four: [0, 2 ** 32 - 1], six: ["0".repeat(32), "f".repeat(32)] });
        for (const address of ["1.2.3.4", "2001:db8::1"]) {
            expect(wide?.includes(address), address).toBe(false);
        }
        expect(knownReady({ four: [number("10.1.0.0"), number("10.1.255.255")], six: [] })?.includes("10.1.7.7")).toBe(true);
        expect(knownReady({ four: [number("10.1.0.0"), number("10.2.0.0")], six: [] })?.includes("10.1.7.7")).toBe(false);
        // Should there ever be more than are read, the first of them count, as in a list that is not ready: a plugin that is out there cannot be changed any more.
        const long = knownReady({ four: Array.from({ length: 6000 }, (_, nth) => [number("20.0.0.0") + nth * 512, number("20.0.0.0") + nth * 512 + 255]).flat(), six: [] });
        expect([long?.size, long?.includes("20.0.0.7"), long?.includes("20.0.1.7")]).toEqual([5000, true, false]);
    });

    it("is fetched once for all websites that one Worker stands in front of", async () => {
        const asked: string[] = [];
        const doFetch = ((service: string) => async (input: RequestInfo | URL) => {
            const address = String(input);
            asked.push(address);
            return Response.json(address.includes("/v1/known/") ? { version: "7", four: [], six: ["20014860480100100000000000000000", "2001486048010010ffffffffffffffff"], ranges: service } : address.endsWith("/v1/pack") ? pack({ known: "7" }) : { pass: true });
        })("one") as typeof fetch;
        const at = (siteKey: string, endpoint = ENDPOINT, way = doFetch) => createMaze({ siteKey, endpoint, fetch: way, warn: () => {} });
        const lists = () => asked.filter((address) => address.includes("/v1/known/"));
        for (const key of ["1", "2", "3"]) {
            const plugin = at(`cd_${key.repeat(64)}`);
            // From a search engine's own address the maze is not shown, from the very first request on where the list is there already.
            await plugin.handle(visit("/.env"), { clientIp: SEARCH_ENGINE_SIX });
            await settled();
            expect(await plugin.handle(visit("/.env"), { clientIp: SEARCH_ENGINE_SIX }), key).toBeNull();
        }
        expect(lists()).toEqual([`${ENDPOINT}/v1/known/7?as=ready`]);
        // Another service has a list of its own, and so has whoever fetches things in a way of their own.
        await at(`cd_${"4".repeat(64)}`, "https://another.example").handle(visit("/.env"), { clientIp: HOME });
        await at(`cd_${"5".repeat(64)}`, ENDPOINT, ((input: RequestInfo | URL) => doFetch(input)) as typeof fetch).handle(visit("/.env"), { clientIp: HOME });
        await settled();
        expect(lists()).toEqual([`${ENDPOINT}/v1/known/7?as=ready`, "https://another.example/v1/known/7?as=ready", `${ENDPOINT}/v1/known/7?as=ready`]);
    });

    it("is searched no slower for being long", () => {
        const known = knownFrom(many(5000, (number) => `${100 + (number >> 16)}.${(number >> 8) & 255}.${number & 255}.0/24`));
        expect(known.size).toBe(5000);
        expect(known.includes("100.19.135.77")).toBe(true);
        expect(known.includes("100.19.136.77")).toBe(false);
    });
});
