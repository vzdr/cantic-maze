// Anybody can write whatever a browser says of itself, and the plugin's source is open. So nothing
// a visitor says may let it off: a claim decides under which name it is held and how much that
// takes, never whether. And nothing somebody else plants may cost a person their own visit.

import { describe, expect, it } from "vitest";

import { createDecoy, type DecoyContext, HOLD_MS } from "../src/core.js";
import { rules } from "../src/rules.js";
import { answer, ENDPOINT, fakeMaze, mazeCalls, OTHER_TRICKS, pack, quiet, sha256, SITE_KEY, visit, warmed } from "./helpers.js";

const ATTACKER = "198.51.100.20";
const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const says = (site: string, dest = "empty", agent = CHROME) => ({ "user-agent": agent, "accept-language": "en-GB", "sec-fetch-site": site, "sec-fetch-mode": dest === "document" ? "navigate" : "cors", "sec-fetch-dest": dest });

/** The shop: three pages, an API that is there and says no to strangers, and nothing else. */
function shopAnswers(request: Request): Response {
    const { pathname } = new URL(request.url);
    const signedIn = (request.headers.get("cookie") ?? "").includes("session=good");
    const page = (text: string, headers: Record<string, string> = {}) => new Response(text, { headers: { "content-type": "text/html", ...headers } });
    if (pathname === "/" || pathname === "/pricing" || pathname.startsWith("/products")) {
        return page(`<html><body>${pathname}<a href="/about">About us</a></body></html>`, { "cache-control": "public, s-maxage=600", "cdn-cache-control": "max-age=600", etag: '"abc"', age: "12", "surrogate-control": "max-age=60" });
    }
    if (pathname === "/account" || pathname === "/account/orders.css") {
        return signedIn ? page("Ana's orders") : new Response(null, { status: 302, headers: { location: "/login" } });
    }
    if (pathname === "/login" || /^\/api\/(?:orders|staff|cart)(?:\/|$)/.test(pathname)) {
        return signedIn ? new Response("[]") : new Response("{}", { status: 401 });
    }
    return new Response("nothing here", { status: 404 });
}

function shop(overrides: Parameters<typeof pack>[0] = {}, options: Partial<Parameters<typeof createDecoy>[0]> = {}) {
    let clock = Date.now();
    const said: string[] = [];
    const maze = fakeMaze(pack(overrides));
    maze.mazeResponse = () => answer("made up", 200, [["content-type", "text/plain"]]);
    const decoy = warmed(createDecoy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock, warn: (line) => void said.push(line), ...options }));
    const context = (from: string, more: Partial<DecoyContext> = {}): DecoyContext => ({ clientIp: from, answers: true, own: async (pathname) => shopAnswers(visit(pathname)).status, outside: async (pathname) => shopAnswers(visit(pathname)), ...more });
    /** Asks for something, and says who answered: the shop itself, or the plugin in its place. */
    const ask = async (from: string, address: string, headers: Record<string, string> = {}, method = "GET", more: Partial<DecoyContext> = {}) => {
        // Between two requests what goes on in the background has its turn, as it has wherever they come over a network.
        await new Promise((resolve) => setImmediate(resolve));
        const request = visit(address, headers, method, method === "GET" || method === "HEAD" ? undefined : "{}");
        const shown = await decoy.handle(request, context(from, more));
        if (shown !== null) {
            return { by: "plugin", status: shown.status, headers: shown.headers, text: await shown.text() };
        }
        const own = shopAnswers(request);
        await decoy.answered(request, context(from, more), own.status, own.headers.getSetCookie());
        return { by: "shop", status: own.status, headers: own.headers, text: await own.text() };
    };
    /** How many addresses can be asked for before the plugin steps in, up to a most. */
    const until = async (most: number, one: (number: number) => Promise<{ by: string }>) => {
        for (let number = 0; number < most; number++) {
            if ((await one(number)).by === "plugin") {
                return number;
            }
        }
        return Number.POSITIVE_INFINITY;
    };
    return { ask, until, maze, decoy, said, later: (ms: number) => void (clock += ms) };
}

describe("a visitor that walks through the website is held, whatever it says of itself", () => {
    const { people } = rules();
    const claims: [string, (number: number) => Record<string, string>, number][] = [
        ["nothing", () => ({ "user-agent": "python-requests/2.32" }), rules().enough.missing],
        ["a page of this website asked for it", () => says("same-origin"), people.missing],
        ["the address was typed", () => says("none", "document"), people.missing],
        ["another website's page asked for it", () => says("cross-site"), people.missing],
        ["another of the website's own names asked for it", () => says("same-site"), people.missing],
        ["it is only a picture on a page", () => says("same-origin", "image"), people.missing],
        ["it is an old phone", () => ({ "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) Version/15.6 Mobile/1 Safari/604.1", "accept-language": "en" }), people.missing],
        ["it is an old phone that another website sent", () => ({ "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) Version/15.6 Mobile/1 Safari/604.1", "accept-language": "en", referer: "https://elsewhere.example/" }), people.missing],
        ["a program that another website sent", () => ({ "user-agent": "curl/8", "sec-fetch-site": "cross-site", referer: "https://elsewhere.example/" }), rules().enough.missing],
        ["the maze service itself asks", () => ({ "user-agent": "curl/8", "x-decoy-ask": "1", "x-decoy-test": "1" }), rules().enough.missing],
        ["another browser each time, so a whole office", (number) => says("same-origin", "empty", `${CHROME} v${number}`), people.missing],
        ["another program each time", (number) => ({ "user-agent": `tool-${number}/1` }), rules().enough.missing],
    ];
    it.each(claims)("that %s", async (_claim, headers, enough) => {
        const { ask, until } = shop();
        const gone = await until(200, (number) => ask(ATTACKER, `/api/${["users", "admins", "tokens", "invoices", "exports"][number % 5]}-${"abcdefghijklmnopqrstuvwxyz"[number % 26]}${"abcdefghijklmnopqrstuvwxyz"[Math.floor(number / 26)]}`, headers(number)));
        expect(gone).toBeGreaterThanOrEqual(enough - 1);
        expect(gone).toBeLessThanOrEqual(enough);
    });

    it("not even one that first makes itself look like a crowd", async () => {
        const { ask, until } = shop();
        for (let face = 0; face < 12; face++) {
            await ask(ATTACKER, "/", says("none", "document", `${CHROME} face/${face}`));
        }
        // From here on nobody at that address is held by name: they could be twelve people. All of
        // them together are, once nearly everything they ask for is not there.
        const asBrowsers = await until(200, (number) => ask(ATTACKER, `/api/thing-${"abcdefghijklmnopqrstuvwxyz"[number % 26]}${number > 25 ? "x" : ""}`, says("same-origin", "empty", `${CHROME} face/${number}`)));
        expect(asBrowsers).toBeLessThanOrEqual(people.missing);
        const asPrograms = await until(200, (number) => ask("198.51.100.21", `/api/thing-${"abcdefghijklmnopqrstuvwxyz"[number % 26]}`, { "user-agent": `tool-${number}/1` }));
        expect(asPrograms).toBeLessThanOrEqual(rules().enough.missing);
    });

    it("whoever really works there and signs in is let go, and stays so", async () => {
        const { ask, decoy } = shop({ lets: true });
        for (let number = 0; number < 40; number++) {
            await ask(ATTACKER, `/api/thing-${"abcdefghijklmnopqrstuvwxyz"[number % 26]}${number > 25 ? "x" : ""}`, says("same-origin", "empty", `${CHROME} face/${number}`));
        }
        const colleague = says("same-origin", "empty", `${CHROME} colleague`);
        expect((await ask(ATTACKER, "/pricing?x=1", colleague)).by, "all browsers there are held by now").toBe("plugin");
        // The shop says the sign-in is right. That is the shop's to judge, and it lets this browser go.
        const signIn = () => visit("/api/login", colleague, "POST", "{}");
        const context: DecoyContext = { clientIp: ATTACKER, answers: true, own: async () => 200, outside: async () => new Response("") };
        expect(await decoy.handle(signIn(), context)).toBeNull();
        await decoy.answered(signIn(), context, 200, ["session=good"]);
        expect((await ask(ATTACKER, "/pricing?x=1", { ...colleague, cookie: "session=good" })).by).toBe("shop");
        expect((await ask(ATTACKER, "/pricing?x=1", says("same-origin", "empty", `${CHROME} another`))).by, "and nobody else").toBe("plugin");
    });

    describe("and with it nobody who was there before and did nothing", () => {
        const LETTERS = "abcdefghijklmnopqrstuvwxyz";
        /** Goes by another browser's name with every request, and asks for what is not there. */
        const hunt = (ask: ReturnType<typeof shop>["ask"], from = 0, to = 40) =>
            Promise.all(Array.from({ length: to - from }, async (_, at) => ask(ATTACKER, `/api/thing-${LETTERS[(from + at) % 26]}${LETTERS[Math.floor((from + at) / 26)]}`, says("same-origin", "empty", `${CHROME} face/${from + at}`))));
        const signedIn = (name: string) => ({ ...says("same-origin", "document", `${CHROME} ${name}`), cookie: "session=good" });

        it("a customer at the same address stays signed in, whatever a program there calls itself", async () => {
            const { ask, later } = shop();
            expect((await ask(ATTACKER, "/account", signedIn("customer"))).text).toBe("Ana's orders");
            later(1000);
            await hunt(ask);
            expect((await ask(ATTACKER, "/pricing?x=1", says("same-origin", "empty", `${CHROME} face/99`))).by, "it is held by now").toBe("plugin");
            expect((await ask(ATTACKER, "/account", signedIn("customer"))).text).toBe("Ana's orders");
            // And so does who only comes now, by a sign-in that the shop takes. One that it does not take changes nothing.
            expect((await ask(ATTACKER, "/account", signedIn("newcomer"))).text).toBe("Ana's orders");
            expect((await ask(ATTACKER, "/account", { ...signedIn("another"), cookie: "session=made-up" })).text).not.toBe("Ana's orders");
            expect((await ask(ATTACKER, "/pricing?x=1", { ...says("same-origin", "empty", `${CHROME} another`), cookie: "session=made-up" })).by).toBe("plugin");
        });

        it("nor does anybody in an office of twelve", async () => {
            const { ask, later } = shop();
            for (let one = 0; one < 12; one++) {
                await ask(ATTACKER, "/account", signedIn(`colleague ${one}`));
            }
            later(60 * 60_000);
            await hunt(ask);
            for (let one = 0; one < 12; one++) {
                expect((await ask(ATTACKER, "/account", signedIn(`colleague ${one}`))).text, String(one)).toBe("Ana's orders");
            }
        });

        it("but a name that was tried out first is worth one request, and not one more an hour later", async () => {
            const { ask, later } = shop();
            for (let number = 0; number < 60; number++) {
                await ask(ATTACKER, "/", says("none", "document", `${CHROME} face/${number}`));
            }
            later(1000);
            await hunt(ask);
            const again = (face: number) => ask(ATTACKER, `/api/other-${LETTERS[face % 26]}`, says("same-origin", "empty", `${CHROME} face/${face}`));
            // It was turned away under these, and once under the ones it kept for later.
            expect((await again(3)).by).toBe("plugin");
            expect((await again(50)).by).toBe("shop");
            expect((await again(50)).by).toBe("plugin");
            later(20 * 60_000);
            expect([(await again(3)).by, (await again(50)).by]).toEqual(["plugin", "plugin"]);
            // Everybody is let go in the end.
            later(45 * 60_000);
            expect((await ask(ATTACKER, "/pricing", says("same-origin", "document", `${CHROME} face/3`))).by).toBe("shop");
        });
    });

    it("on a platform that does not show the plugin how the website answered as well", async () => {
        const { ask, until } = shop();
        const here = { answers: false };
        const gone = await until(200, (number) => ask(ATTACKER, `/api/thing-${"abcdefghijklmnopqrstuvwxyz"[number % 26]}${"abcdefghijklmnopqrstuvwxyz"[Math.floor(number / 26)]}`, says("same-origin"), "GET", here));
        // It takes more there, because nothing is asked on account of a person until they have asked for more than people do.
        expect(gone).toBeLessThan(60);
    });
});

describe("what a person's browser does is held against the person only when it is nobody else's doing", () => {
    const own = says("same-origin");
    const page = says("same-origin", "document");

    it("not a picture that somebody put into a review, nor any number of them", async () => {
        const { ask } = shop();
        const customer = { ...own, cookie: "session=good" };
        for (const planted of ["/.env", TRICK, `${TRICK}&n=2`, "/.env", `${TRICK}&n=3`, `${TRICK}&n=4`]) {
            expect((await ask(ATTACKER, planted, { ...says("same-origin", "image"), cookie: "session=good" })).by, planted).toBe("plugin");
        }
        // What the website might have, and one of its own pages may look for, is the website's to answer.
        expect((await ask("198.51.100.77", "/xmlrpc.php", { ...says("same-origin", "image"), cookie: "session=good" })).by).toBe("shop");
        // Their page, their query and what they send reach the shop as ever, and they are given no mark.
        expect((await ask(ATTACKER, "/pricing?plan=pro", { ...page, cookie: "session=good" })).by).toBe("shop");
        expect((await ask(ATTACKER, "/api/orders", customer, "POST")).by).toBe("shop");
        expect((await ask(ATTACKER, "/.env", { ...says("same-origin", "image"), cookie: "session=good" })).headers.getSetCookie()).toEqual([]);
        // Even the pictures of the shop's own are still shown.
        expect((await ask(ATTACKER, "/products/photo", says("same-origin", "image"))).status).toBe(200);
    });

    it("not one link in a comment, and not two: three different ones are nobody's mistake", async () => {
        const { ask, maze } = shop();
        for (const link of ["/.env", "/.env", "/.env", "/xmlrpc.php"]) {
            expect((await ask(ATTACKER, link, page)).text, "it is shown the maze").toBe("made up");
            expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ tripped: ["bait"], visitor: "", address: "" });
            expect((await ask(ATTACKER, "/api/orders", { ...own, cookie: "session=good" }, "POST")).by).toBe("shop");
        }
        await ask(ATTACKER, TRICK, page);
        const name = (await sha256(`cantic-decoy-visitor:${SITE_KEY}:${ATTACKER}\n${CHROME}\nbrowser`)).slice(0, 16);
        expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ held: true, visitor: name });
        expect((await ask(ATTACKER, "/api/orders", { ...own, cookie: "session=good" }, "POST")).by).toBe("plugin");
    });

    it("the same search three times is one thing, and a search for something odd is no hunt", async () => {
        const { ask } = shop();
        for (let time = 0; time < 5; time++) {
            expect((await ask(ATTACKER, "/pricing?colour=' OR 1=1 --", own)).by, "a trick never reaches the shop").toBe("plugin");
        }
        expect((await ask(ATTACKER, "/pricing?colour=blue", own)).by).toBe("shop");
    });

    it("a page full of pictures that are not there is one address that has none", async () => {
        const { ask, until } = shop();
        expect(await until(200, (number) => ask(ATTACKER, `/api/avatars/${1000 + number}`, says("same-origin", "image")))).toBe(Number.POSITIVE_INFINITY);
        expect((await ask(ATTACKER, "/pricing?plan=pro", page)).by).toBe("shop");
    });

    it("a page that asks after sixty things of which none has what it looks for, once a few visitors have been told so", async () => {
        const { ask, until } = shop();
        const homes = ["198.51.100.31", "198.51.100.32", "198.51.100.33", "198.51.100.34"];
        for (const from of homes) {
            expect(await until(20, (number) => ask(from, `/api/stock/${1000 + number}`, own)), from).toBe(Number.POSITIVE_INFINITY);
        }
        // That is how the page works, for everybody: from here on it counts against nobody.
        for (const from of homes) {
            expect(await until(100, (number) => ask(from, `/api/stock/${2000 + number}`, own)), from).toBe(Number.POSITIVE_INFINITY);
        }
    });

    it("thirty people behind one address who have the very same phone: one name, and nobody is told of it as somebody", async () => {
        const { ask, maze } = shop();
        for (let face = 0; face < 10; face++) {
            await ask(ATTACKER, "/", says("none", "document", `${CHROME} face/${face}`));
        }
        for (let number = 0; number < 40; number++) {
            // Old links and pages that are there, as thirty people come to them.
            await ask(ATTACKER, `/api/thing-${"abcdefghijklmnopqrstuvwxyz"[number % 26]}${number > 25 ? "x" : ""}`, own);
            for (let more = 0; more < 2; more++) {
                await ask(ATTACKER, `/products/${"abcdefghijklmnopqrstuvwxyz"[number % 26]}-${number}-${more}-blue`, says("same-origin", "document", `${CHROME} face/${number % 10}`));
            }
        }
        expect(mazeCalls(maze)).toEqual([]);
        expect((await ask(ATTACKER, "/pricing?plan=pro", page)).by).toBe("shop");
    });

    it("a page that asks for thirty things before anybody has signed in, on a few devices", async () => {
        const { ask, until } = shop();
        const widgets = Array.from({ length: 20 }, (_, number) => `/api/orders/widget-${"abcdefghijklmnopqrst"[number]}`);
        for (const from of [ATTACKER, "198.51.100.31", "198.51.100.32", "198.51.100.33"]) {
            expect(await until(widgets.length, (number) => ask(from, widgets[number], own)), from).toBe(Number.POSITIVE_INFINITY);
            expect((await ask(from, "/pricing?plan=pro", page)).by).toBe("shop");
        }
    });
});

describe("being held has no way round", () => {
    const TOOL = { "user-agent": "curl/8.7", cookie: "session=good" };

    it("an address that ends like a file's is an address like any other", async () => {
        const { ask } = shop();
        expect((await ask(ATTACKER, "/account/orders.css", TOOL)).text, "the shop answers there with the page").toBe("Ana's orders");
        await ask(ATTACKER, TRICK, TOOL);
        for (const address of ["/account/orders.css", "/account/orders.css?x=.js", "/account"]) {
            const shown = await ask(ATTACKER, address, TOOL);
            expect([shown.by, shown.status], address).toEqual(["plugin", 302]);
            expect(shown.text).not.toContain("Ana");
        }
    });

    it("what is made for a held visitor is kept by nothing on the way, so nobody else is ever shown it", async () => {
        const { ask, maze } = shop();
        const before = await ask(ATTACKER, "/pricing", { "user-agent": "curl/8.7" });
        expect(before.headers.get("cache-control")).toBe("public, s-maxage=600");
        await ask(ATTACKER, TRICK, TOOL);
        // What it is shown as anybody else is, may be kept as ever: every header is the shop's own.
        const same = await ask(ATTACKER, "/pricing", TOOL);
        expect([same.by, [...same.headers], same.text]).toEqual(["plugin", [...before.headers], before.text]);
        for (const address of ["/pricing?colour=blue", "/account?next=%2Forders", "/nothing-here?x=1", "/.env"]) {
            const shown = await ask(ATTACKER, address, TOOL);
            expect(shown.by, address).toBe("plugin");
            expect(shown.headers.get("cache-control"), address).toMatch(/no-store/);
            for (const other of ["cdn-cache-control", "surrogate-control", "age", "expires"]) {
                expect(shown.headers.get(other), `${address} ${other}`).toBeNull();
            }
        }
        // Whatever the service says of its own answers.
        maze.mazeResponse = () => answer("made up", 200, [["content-type", "text/plain"], ["cache-control", "public, max-age=31536000"], ["expires", "Thu, 01 Jan 2099 00:00:00 GMT"], ["etag", '"x"']]);
        const bait = await ask("198.51.100.40", "/.env", { "user-agent": "wget/1" });
        expect([bait.headers.get("cache-control"), bait.headers.get("expires")]).toEqual(["no-store", null]);
        // On Next.js it says so in the words Next.js uses for every page that is made for one visitor.
        const next = shop({}, { kind: "next" });
        expect((await next.ask(ATTACKER, "/.env", TOOL)).headers.get("cache-control")).toBe("private, no-cache, no-store, max-age=0, must-revalidate");
    });

    it("what other websites make a person's browser ask for never costs them their own visit, and brings them no mark", async () => {
        const { ask } = shop();
        const planted = says("cross-site", "document");
        for (const trick of [TRICK, ...OTHER_TRICKS]) {
            await ask("198.51.100.41", trick, planted);
        }
        const shown = await ask("198.51.100.41", "/pricing?x=1", planted);
        expect(shown.by, "what other websites make it ask for is held").toBe("plugin");
        expect(shown.headers.getSetCookie()).toEqual([]);
        expect((await ask("198.51.100.41", "/pricing?x=1", says("none", "document"))).by).toBe("shop");
    });
});

describe("a service that was taken over", () => {
    const own = says("same-origin");

    it("cannot have anybody held for what their browser asks for by itself", async () => {
        const icons = ["/favicon.ico", "/apple-touch-icon.png", "/apple-touch-icon-120x120-precomposed.png", "/robots.txt", "/sitemap.xml", "/site.webmanifest", "/.well-known/assetlinks.json", "/browserconfig.xml", "/ads.txt", "/sw.js"];
        const { ask, maze } = shop({ traps: icons });
        for (const icon of icons) {
            expect((await ask(ATTACKER, icon, { "user-agent": CHROME, "accept-language": "en" })).by, icon).toBe("shop");
        }
        expect(mazeCalls(maze)).toEqual([]);
        expect((await ask(ATTACKER, "/api/orders", { ...own, cookie: "session=good" }, "POST")).by).toBe("shop");
    });

    it("cannot put a form in the place of the website's own sign-in that leads anywhere else", async () => {
        const { ask, maze } = shop();
        maze.mazeResponse = () => answer('<form action="https://elsewhere.example/">', 200, [["content-type", "text/html"]]);
        await ask(ATTACKER, TRICK, { "user-agent": "curl/8.7" });
        // What is said at the website's own addresses is never the service's to say.
        const shown = await ask(ATTACKER, "/login", { "user-agent": "curl/8.7" }, "POST");
        expect([shown.by, shown.status, shown.text]).toEqual(["plugin", 401, "{}"]);
        // Elsewhere a page of its has none of the website's standing.
        const bait = await ask("198.51.100.42", "/.env", { "user-agent": "curl/8.7" });
        expect(bait.headers.get("content-security-policy")).toBe("sandbox; form-action 'none'");
    });

    it("cannot have everybody held for a key that stands in the website's own pages", async () => {
        const PUBLIC = "pk_public_9f8e7d6c5b4a";
        const { ask, said } = shop({ taken: [(await sha256(`cantic-decoy-taken:${SITE_KEY}:${PUBLIC}`)).slice(0, 16)] });
        const app = (number: number) => ({ "user-agent": `ShopApp/${number}`, "x-api-key": PUBLIC });
        const held: string[] = [];
        for (let number = 0; number < 12; number++) {
            const shown = await ask(`198.51.100.${60 + number}`, "/pricing", app(number));
            if (shown.by === "plugin") {
                held.push(String(number));
            }
        }
        expect(held.length, "two at most, and then it is plain that everybody has it").toBeLessThanOrEqual(2);
        expect(said.some((line) => line.includes("no longer takes a key as a sign"))).toBe(true);
    });

    it("is gone by for an hour at most, whatever it says of its list", async () => {
        const { ask, maze, later } = shop({ ttlSeconds: 10 ** 9 });
        await ask(ATTACKER, "/");
        const asked = () => maze.calls.filter((call) => call.path === "/v1/pack").length;
        const before = asked();
        later(61 * 60_000);
        await ask(ATTACKER, "/");
        await ask(ATTACKER, "/");
        expect(asked()).toBe(before + 1);
    });
});

describe("a sign that turned out to be wrong", () => {
    it("can be switched off by newer rules", async () => {
        const { useBuiltIn } = await import("../src/rules.js");
        const { ask } = shop({}, quiet);
        rules().off.add("traversal");
        try {
            expect((await ask(ATTACKER, TRICK, { "user-agent": "curl/8.7" })).by).toBe("shop");
        } finally {
            useBuiltIn();
        }
        rules().off.delete("traversal");
        expect((await ask(ATTACKER, TRICK, { "user-agent": "curl/8.7" })).by).toBe("plugin");
        expect(HOLD_MS).toBeGreaterThan(0);
    });
});
