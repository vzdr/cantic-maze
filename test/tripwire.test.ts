// What a website's owner knows better than we do: addresses that nobody has any business at (tripwires), and what their own code says of a visitor (isAttacker).

import { expect, it, vi } from "vitest";

import withWorker, { withMaze } from "../src/cloudflare.js";
import { createMaze, type MazeContext, type MazeOptions, type SeenRequest } from "../src/core.js";
import { mazeFirst } from "../src/next.js";
import { ENDPOINT, fakeMaze, FROM_A_PAGE, mazeCalls, nameOf, onNode, OTHER_TRICKS, pack, SITE_KEY, shut, visit, warmed } from "./helpers.js";

type Said = Record<string, string>;
const CURL: Said = { "user-agent": "curl/8.7.1" };
const CHROME: Said = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", accept: "text/html" };
const GOES_THERE: Said = { ...CHROME, "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-user": "?1" };
const ITS_PAGE_ASKS: Said = { ...CHROME, "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
const ANOTHER_WEBSITE_ASKS: Said = { ...CHROME, "sec-fetch-site": "cross-site", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image" };
const IN: Said = { cookie: "session=ana" };

/** A website with the plugin in it. It has something at every address, and more for whoever is signed in. */
function start(options: Partial<MazeOptions>, list = pack({ doors: { knows: true } })) {
    const clock = { at: Date.now() };
    const maze = fakeMaze(list);
    maze.mazeResponse = () => Response.json({ pass: true });
    const warned: string[] = [];
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock.at, warn: (said) => warned.push(said), ...options }));
    const website = (cookie: string | null) => new Response(cookie?.includes("session=ana") ? "Ana's page" : "sign in first", { headers: { "content-type": "text/html" } });
    async function ask(from: string, address: string, headers: Said, method = "GET") {
        clock.at += 50;
        const request = visit(address, headers, method);
        const context: MazeContext = { clientIp: from, vouched: true, answers: true, own: async () => 200, outside: async () => website(null) };
        const shown = await plugin.handle(request, context);
        return (shown ?? website(request.headers.get("cookie"))).text();
    }
    return { ask, maze, clock, warned, told: () => mazeCalls(maze).map(({ body }) => body?.tripped) };
}

it("catches a program at the first of its owner's traps, and locks it out from then on", async () => {
    const { ask, told, clock } = start({ tripwires: ["/old-admin/", " /export.csv "] });
    expect(await ask("198.51.100.1", "/account", { ...CURL, ...IN })).toBe("Ana's page");
    expect(await ask("198.51.100.1", "/old-admin/users?page=2", { ...CURL, ...IN }), "from this very request on").toBe("sign in first");
    expect(await ask("198.51.100.1", "/account", { ...CURL, ...IN })).toBe("sign in first");
    expect(told()[0]).toEqual(["tripwire"]);
    clock.at += 23 * 60 * 60_000;
    expect(await ask("198.51.100.1", "/account", { ...CURL, ...IN }), "for a day").toBe("sign in first");
    // Nobody else is.
    expect(await ask("198.51.100.2", "/account", { ...CURL, ...IN })).toBe("Ana's page");
    // A table of data goes out to nobody who is caught, whatever the website says to a stranger there.
    expect(await ask("198.51.100.3", "/export.csv", { ...CURL, ...IN })).toBe("Not Found");
});

it("takes a trap for the address it is, and one that ends in a slash for all that is in it", async () => {
    const { ask } = start({ tripwires: ["/old-admin/", "/export.csv", "/", "//", " ///", "no address", "/caf%C3%A9"] });
    const isCaught = async (address: string, nth: number) => {
        await ask(`203.0.113.${nth}`, address, { ...CURL, ...IN });
        return (await ask(`203.0.113.${nth}`, "/account", { ...CURL, ...IN })) === "sign in first";
    };
    const [traps, others] = [
        ["/old-admin", "/old-admin/", "/old-admin/a/b", "/old%2Dadmin/a", "/export.csv", "/export.csv/", "/export.csv?all=1", "/café"],
        ["/", "/old-administration", "/old-admin.html", "/export.csv.bak", "/export.csv/old", "/export", "/about/old-admin/", "/pricing"],
    ];
    for (const [nth, address] of traps.entries()) {
        expect(await isCaught(address, nth + 1), address).toBe(true);
    }
    for (const [nth, address] of others.entries()) {
        expect(await isCaught(address, nth + 101), address).toBe(false);
    }
});

it("shuts out nobody in a browser for one trap, whatever its owner got wrong there", async () => {
    const { ask } = start({ tripwires: ["/app/", "/old", "/older"] });
    const ana = { ...GOES_THERE, ...IN };
    // The owner meant something else than the whole of their app. Its own pages work on, and only what is in there is a stranger's: whether she gets there by a link of the
    // website's own, by one in a message or on another website, by typing it, or with something odd behind it.
    const ways: Said[] = [{}, { "sec-fetch-site": "none" }, { "sec-fetch-site": "cross-site" }];
    for (let nth = 0; nth < 40; nth++) {
        expect(await ask("192.0.2.7", `/app/page-${nth}${nth % 5 === 4 ? `?q=${nth}%27+or+1=1--` : ""}`, { ...ana, ...ways[nth % 3] })).toBe("sign in first");
        expect(await ask("192.0.2.7", "/account", ana)).toBe("Ana's page");
    }
    // Three different ones within ten minutes are no mistake.
    await ask("192.0.2.7", "/old", ana);
    expect(await ask("192.0.2.7", "/account", ana)).toBe("Ana's page");
    await ask("192.0.2.7", "/older", ana);
    expect(await ask("192.0.2.7", "/account", ana)).toBe("sign in first");
    expect(await ask("192.0.2.8", "/account", ana), "somebody else at another address").toBe("Ana's page");
});

it("believes no program that says another website had it ask", async () => {
    const curl: Said = { "user-agent": "curl/8.7.1", "sec-fetch-site": "cross-site", referer: "https://elsewhere.example/" };
    for (const options of [{ tripwires: ["/old-admin/"] }, { isAttacker: ({ url }) => url.endsWith("/old-admin/login") }] satisfies Partial<MazeOptions>[]) {
        const { ask } = start(options);
        expect(await ask("198.51.100.31", "/old-admin/login", curl)).not.toBe("Ana's page");
        expect(await ask("198.51.100.31", "/account", { ...curl, ...IN })).toBe("sign in first");
    }
});

it("holds nothing against somebody whose browser another website had ask for a trap", async () => {
    const comesFromThere: Said = { ...GOES_THERE, "sec-fetch-site": "cross-site" };
    // By traps alone, by what the website's own code says alone, and by both.
    const [tripwires, isAttacker]: [string[], MazeOptions["isAttacker"]] = [["/a", "/b", "/c", "/d", "/e"], ({ url }) => /\/[a-e]$/.test(url)];
    for (const [nth, options] of [{ tripwires }, { isAttacker }, { tripwires, isAttacker }].entries()) {
        for (const theirs of [ANOTHER_WEBSITE_ASKS, comesFromThere]) {
            const { ask } = start(options);
            for (const address of ["/a", "/b", "/c", "/d", "/e"]) {
                await ask("192.0.2.9", address, { ...theirs, ...IN });
            }
            expect(await ask("192.0.2.9", "/account", { ...GOES_THERE, ...IN }), `${nth}`).toBe("Ana's page");
            // Nor against what the website's own pages have that browser load after that, or when they come back from paying elsewhere.
            expect(await ask("192.0.2.9", "/photo", { ...ANOTHER_WEBSITE_ASKS, ...IN, "sec-fetch-site": "same-origin" }), `${nth}`).toBe("Ana's page");
            expect(await ask("192.0.2.9", "/paid", { ...comesFromThere, ...IN }), `${nth}`).toBe("Ana's page");
        }
    }
});

it("holds it against them all the same where the website's own code is sure that it is them (always)", async () => {
    const comesFromThere: Said = { ...GOES_THERE, "sec-fetch-site": "cross-site" };
    const knows = pack({ doors: { knows: true }, takes: ["certain"] });
    for (const theirs of [ANOTHER_WEBSITE_ASKS, comesFromThere, GOES_THERE, ITS_PAGE_ASKS]) {
        const isAttacker = vi.fn<NonNullable<MazeOptions["isAttacker"]>>(({ url }) => (url.endsWith("/nobody-knows-this") ? "always" : false));
        const { ask, maze } = start({ isAttacker }, knows);
        const [ana, luis] = [{ ...GOES_THERE, ...IN }, { ...GOES_THERE, ...IN, "user-agent": "Mozilla/5.0 (Macintosh) Firefox/146.0" }];
        expect(await ask("192.0.2.9", "/account", ana)).toBe("Ana's page");
        expect(await ask("192.0.2.9", "/nobody-knows-this", { ...theirs, ...IN }), "from this very request on").toBe("sign in first");
        expect(isAttacker, "asked once of each request").toHaveBeenCalledTimes(2);
        // Whatever their browser says after that of where it comes from.
        for (const next of [ana, { ...comesFromThere, ...IN }, { ...ITS_PAGE_ASKS, ...IN }]) {
            expect(await ask("192.0.2.9", "/account", next)).toBe("sign in first");
        }
        expect(await ask("192.0.2.9", "/account", luis), "another browser there").toBe("Ana's page");
        expect(await ask("192.0.2.10", "/account", ana), "the same browser somewhere else").toBe("Ana's page");
        const [told] = mazeCalls(maze);
        const name = await nameOf("192.0.2.9", CHROME, "\nbrowser");
        expect(told.body).toMatchObject({ held: true, tripped: ["called-out"], visitor: name });
        // Only where nobody could tell that from what the request says of itself is it said.
        expect(told.body?.certain).toBe(theirs["sec-fetch-site"] === "cross-site" ? true : undefined);
    }
});

it("says that it is sure of them only to a service that knows what that means, and locks out nobody while its owner watches", async () => {
    const isAttacker = () => "always" as const;
    const older = start({ isAttacker });
    expect(await older.ask("192.0.2.9", "/x", { ...ANOTHER_WEBSITE_ASKS, ...IN })).toBe("sign in first");
    expect(Object.keys(mazeCalls(older.maze)[0].body ?? {})).not.toContain("certain");
    const watches = start({ isAttacker, hunt: "watch" }, pack({ doors: { knows: true }, takes: ["certain"], watch: true }));
    for (const theirs of [ANOTHER_WEBSITE_ASKS, GOES_THERE]) {
        expect(await watches.ask("192.0.2.9", "/x", { ...theirs, ...IN })).toBe("Ana's page");
    }
    expect(mazeCalls(watches.maze)[0].body).toMatchObject({ watch: true, held: false, certain: true, visitor: await nameOf("192.0.2.9", CHROME, "\nbrowser") });
});

it("lets search engines, the owner's scanner and what the owner had left alone go where they like", async () => {
    const isAttacker = vi.fn(() => true);
    const { ask } = start({ tripwires: ["/old-admin/"], never: ["/old-admin/open"], scanners: ["198.51.100.77"], isAttacker: ({ ip }) => ip === "198.51.100.77" && isAttacker() });
    await ask("198.51.100.77", "/old-admin/", { ...CURL, ...IN });
    expect(await ask("198.51.100.77", "/account", { ...CURL, ...IN })).toBe("Ana's page");
    await ask("198.51.100.78", "/old-admin/open", { ...CURL, ...IN });
    expect(await ask("198.51.100.78", "/account", { ...CURL, ...IN })).toBe("Ana's page");
    expect(isAttacker).not.toHaveBeenCalled();
});

it("believes the website's own code at once, of a browser too", async () => {
    const seen: SeenRequest[] = [];
    const { ask, told } = start({
        isAttacker: (request) => {
            seen.push(request);
            // Whatever it does to what it is shown, the request stays as it came.
            request.headers.delete("cookie");
            return request.headers.get("x-seen") === "yes";
        },
    });
    expect(await ask("192.0.2.20", "/account", { ...GOES_THERE, ...IN })).toBe("Ana's page");
    expect(await ask("192.0.2.20", "/account?tab=2", { ...ITS_PAGE_ASKS, ...IN, "x-seen": "yes" }, "GET")).toBe("sign in first");
    expect(await ask("192.0.2.20", "/account", { ...GOES_THERE, ...IN })).toBe("sign in first");
    expect(told()[0]).toEqual(["called-out"]);
    expect(seen.map(({ method, url, ip }) => [method, new URL(url).pathname, ip])).toEqual([
        ["GET", "/account", "192.0.2.20"],
        ["GET", "/account", "192.0.2.20"],
    ]);
    // Whoever is held already is not asked about: that is the last line of the list above.
    expect(await ask("192.0.2.21", "/account", { ...GOES_THERE, ...IN })).toBe("Ana's page");
});

it("catches nobody by code that breaks off, says nothing in time, or says something else than yes", async () => {
    for (const isAttacker of [
        () => {
            throw new Error("no such table");
        },
        async () => Promise.reject(new Error("no such table")),
        () => new Promise<boolean>(() => undefined),
        // Some libraries have promises of their own.
        () => ({ then: () => undefined }) as unknown as Promise<boolean>,
    ]) {
        const { ask, warned } = start({ isAttacker });
        const began = Date.now();
        expect(await ask("192.0.2.30", "/account", { ...GOES_THERE, ...IN })).toBe("Ana's page");
        expect(Date.now() - began).toBeLessThan(2500);
        expect(await ask("192.0.2.30", "/pricing", { ...GOES_THERE, ...IN })).toBe("Ana's page");
        expect(warned, "said once").toHaveLength(1);
        expect(warned[0]).toMatch(/isAttacker function gave no answer \((?:no such table|it took longer than 1 second)\)/);
    }
    const { ask, warned } = start({ isAttacker: (() => "yes") as unknown as () => boolean });
    expect(await ask("192.0.2.31", "/account", { ...GOES_THERE, ...IN })).toBe("Ana's page");
    expect(warned).toEqual([]);
}, 15_000);

it("only says so while its owner watches", async () => {
    const { ask, told } = start({ hunt: "watch", tripwires: ["/old-admin/"], isAttacker: ({ headers }) => headers.has("x-seen") }, pack({ doors: { knows: true }, watch: true }));
    expect(await ask("198.51.100.40", "/old-admin/", { ...CURL, ...IN })).toBe("Ana's page");
    expect(await ask("198.51.100.41", "/account", { ...GOES_THERE, ...IN, "x-seen": "1" })).toBe("Ana's page");
    expect(await ask("198.51.100.41", "/account", { ...GOES_THERE, ...IN })).toBe("Ana's page");
    expect(told()).toEqual([["tripwire"], ["called-out"]]);
});

it("says a plainer thing beside it as well", async () => {
    const { ask, told } = start({ tripwires: ["/pricing"] });
    await ask("198.51.100.50", OTHER_TRICKS[0], { ...CURL, ...IN });
    expect(told()[0]).toEqual(expect.arrayContaining(["tripwire", "injection"]));
});

it("is set in a Worker by a variable, or in its code with what Cloudflare knows of the visitor", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        const { origin, pathname } = new URL(request.url);
        if (origin === ENDPOINT) {
            return pathname === "/v1/pack" ? Response.json(pack({ doors: { knows: true } })) : Response.json({ pass: true });
        }
        asked.push(pathname);
        return new Response(request.headers.get("cookie") === null ? "sign in first" : "Ana's page");
    });
    try {
        const env = { CANTIC_SITE_KEY: SITE_KEY, CANTIC_ENDPOINT: ENDPOINT, CANTIC_TRIPWIRES: "/old-admin/, /export.csv" };
        const from = (ip: string, path: string, cf?: object) => Object.assign(visit(path, { ...CURL, ...IN, "cf-connecting-ip": ip }), cf === undefined ? {} : { cf });
        await withWorker.fetch(from("198.51.100.60", "/"), env);
        await (await withWorker.fetch(from("198.51.100.60", "/export.csv"), env)).text();
        expect(await (await withWorker.fetch(from("198.51.100.60", "/account"), env)).text()).toBe("sign in first");

        const theirs = withMaze({ isAttacker: ({ cf }) => cf?.asn === 64500 });
        await theirs.fetch(from("198.51.100.61", "/"), env);
        expect(await (await theirs.fetch(from("198.51.100.61", "/account", { asn: 64501 }), env)).text()).toBe("Ana's page");
        expect(await (await theirs.fetch(from("198.51.100.62", "/account", { asn: 64500 }), env)).text()).toBe("sign in first");
    } finally {
        vi.unstubAllGlobals();
    }
});

it("is set on a server in Node by a variable of its own, or in its code", async () => {
    const says = (req: { headers: { cookie?: string } }, res: { setHeader(name: string, value: string): unknown; end(text: string): unknown }) => {
        res.setHeader("content-type", "text/html");
        res.end(req.headers.cookie === undefined ? "sign in first" : "Ana's page");
    };
    vi.stubEnv("CANTIC_TRIPWIRES", "/old-admin/,/export.csv");
    const shops = [];
    try {
        const byVariable = await onNode(says);
        const inCode = await onNode(says, { options: { tripwires: ["/other/"], isAttacker: ({ ip, method }) => ip === "198.51.100.71" && method === "GET" } });
        shops.push(byVariable, inCode);
        const asks = async (shop: typeof inCode, path: string, ip: string) => (await shop.ask(path, { ...CURL, ...IN, "x-forwarded-for": ip })).text;
        await asks(byVariable, "/old-admin/x", "198.51.100.70");
        expect(await asks(byVariable, "/account", "198.51.100.70")).toBe("sign in first");
        expect(await asks(byVariable, "/account", "198.51.100.71")).toBe("Ana's page");
        // What stands in the code comes before what is set.
        await asks(inCode, "/old-admin/x", "198.51.100.70");
        expect(await asks(inCode, "/account", "198.51.100.70")).toBe("Ana's page");
        expect((await inCode.ask("/account", { ...FROM_A_PAGE, ...IN, "x-forwarded-for": "198.51.100.71" })).text).toBe("sign in first");
    } finally {
        vi.unstubAllEnvs();
        await Promise.all(shops.map(({ server }) => shut(server)));
    }
});

it("is set in Next.js the same way", async () => {
    const maze = fakeMaze(pack({ doors: { knows: true } }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const doFetch = (async (input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : new Response("sign in first", { headers: { "content-type": "text/html" } }))) as typeof fetch;
    const proxy = mazeFirst(() => undefined, undefined, { siteKey: SITE_KEY, endpoint: ENDPOINT, trustProxy: 1, fetch: doFetch, warn: () => undefined, isAttacker: ({ headers }) => headers.get("x-seen") === "yes" });
    const asks = (more: Said = {}) => proxy(visit("/account", { ...CURL, ...IN, "x-forwarded-for": "198.51.100.80", ...more }));
    await asks();
    await vi.waitFor(() => expect(maze.calls.some(({ path }) => path === "/v1/pack")).toBe(true));
    await asks({ "x-seen": "yes" });
    await vi.waitFor(() => expect(mazeCalls(maze).map(({ body }) => body?.tripped)).toContainEqual(["called-out"]));
});
