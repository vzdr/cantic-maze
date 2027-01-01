import { describe, expect, it, vi } from "vitest";

import { createMaze, type MazeContext, HOLD_MS, HOLD_NEARBY_MS, type Pack, TEST_HEADER } from "../src/core.js";
import { answer, ENDPOINT, fakeMaze, type FakeMaze, HIDDEN, ITS_MARK, KEYS, mazeCalls, NAME, OTHER_TRICKS, pack, settled, sha256, SITE_KEY, visit, warmed, within } from "./helpers.js";

// One request that is enough alone (hunt.test.ts has the rest), and the plain address it was sent to.
const TRICK = "/api/users?id=1%27+OR+%271%27%3D%271";
const TRICKED = "/api/users";

interface Site {
    context: MazeContext;
    /** Every address the website itself was asked for as an outsider, with the method. */
    shown: [string, string][];
    /** Every address the website was asked about. */
    askedAbout: string[];
    /** Every request that was sent on through the plugin, on a platform that does not show it how the website answers. */
    sentOn: string[];
    /** The same website, for one request on such a platform. */
    to: (request: Request, clientIp?: string) => MazeContext;
}

/** A website: what it answers an outsider at each address. Anything else is its "not found". */
function website(pages: Record<string, Response | (() => Response)> = {}, clientIp = "203.0.113.9"): Site {
    const site: Site = {
        shown: [],
        askedAbout: [],
        sentOn: [],
        context: { clientIp },
        to: (request, address = clientIp) => ({
            ...site.context,
            clientIp: address,
            through: async () => {
                const { pathname } = new URL(request.url);
                site.sentOn.push(pathname);
                return at(pathname);
            },
        }),
    };
    const at = (pathname: string) => {
        const page = pages[pathname];
        return page === undefined ? new Response("the website's own not-found page", { status: 404 }) : typeof page === "function" ? page() : page.clone();
    };
    site.context.outside = async (pathname, method, search) => {
        site.shown.push([pathname + search, method]);
        return at(pathname);
    };
    site.context.own = async (pathname) => {
        site.askedAbout.push(pathname);
        return at(pathname).status;
    };
    return site;
}

const PAGES = {
    "/": new Response("<h1>Shop</h1>", { headers: { "content-type": "text/html" } }),
    "/pricing": new Response("<h1>Pricing</h1>", { headers: { "content-type": "text/html" } }),
    "/account": new Response(null, { status: 302, headers: { location: "/login" } }),
    [TRICKED]: new Response('{"error":"Unauthorized"}', { status: 401, headers: { "content-type": "application/json", "set-cookie": "anon=1", "content-encoding": "gzip" } }),
    "/api/admin/stats": new Response('{"error":"Unauthorized"}', { status: 401 }),
};

function start(current: Pack = pack(), more: Partial<Parameters<typeof createMaze>[0]> = {}) {
    const maze = fakeMaze(current);
    const warn = vi.fn();
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, warn, ...more }));
    return { maze, plugin, warn };
}

const lastTold = (maze: FakeMaze) => mazeCalls(maze).at(-1)?.body;

describe("a visitor using the website", () => {
    it("is never told to the service, whatever it asks for and however often", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        const asks = [
            visit("/"),
            visit("/pricing?plan=pro", { cookie: "session=abc" }),
            visit("/api/orders", { cookie: "session=abc" }, "POST", '{"item":3}'),
            visit("/api/orders/12", { authorization: "Bearer real" }, "DELETE"),
            visit("/search?q=men%27s+shoes"),
            visit("/_next/static/chunks/main-1a2b.js"),
        ];
        for (const request of [...asks, ...asks]) {
            expect(await plugin.handle(request, site.context), request.url).toBeNull();
        }
        expect(maze.calls.map((call) => call.path)).toEqual(["/v1/pack"]);
        expect(site.shown).toEqual([]);
    });

    it("is left alone after one odd thing, and after the same odd thing over and over", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        for (let again = 0; again < 5; again++) {
            // A browser behind a proxy on the visitor's own machine says this on every request.
            expect(await plugin.handle(visit("/pricing", { "x-forwarded-for": "127.0.0.1" }), site.context)).toBeNull();
            // And a page that asks for a staff address after its visitor's sign-in ran out asks again and again.
            expect(await plugin.handle(visit("/api/admin/stats", { cookie: "session=old" }), site.context)).toBeNull();
        }
        expect(mazeCalls(maze)).toHaveLength(0);
    });
});

describe("something hunting for a way in", () => {
    it("is held from its first sure sign, and from then on sees the website as an outsider does", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);

        // The trick is answered with what an outsider gets at the plain address: it changed nothing.
        const first = await plugin.handle(visit(TRICK, { cookie: "session=its-own", accept: "application/json" }), site.context);
        expect(first?.status).toBe(401);
        expect(await first?.text()).toBe('{"error":"Unauthorized"}');
        expect(site.shown).toEqual([[TRICKED, "GET"]]);
        expect(first?.headers.getSetCookie(), "what the website gives a stranger, and nothing of the plugin's").toEqual(["anon=1"]);
        expect(lastTold(maze)).toEqual({
            method: "GET",
            path: TRICKED,
            query: "?id=1%27+OR+%271%27%3D%271",
            ip: "203.0.113.9",
            userAgent: "agent/1.0",
            headers: { accept: "application/json" },
            bodyBase64: "",
            observe: true,
            held: true,
            tripped: ["injection"],
            lure: false,
            visitor: NAME,
            address: NAME,
            watch: false,
        });

        // An ordinary page, asked for signed in and with a query: shown signed out and without it.
        const page = await plugin.handle(visit("/pricing?plan=pro", { cookie: "session=its-own" }), site.context);
        expect(await page?.text()).toBe("<h1>Pricing</h1>");
        // The website's first page is read once an hour, for whether it links to such an address.
        expect(site.shown.slice(1)).toEqual([["/pricing", "GET"], ["/", "GET"]]);
        expect(lastTold(maze)).toMatchObject({ path: "/pricing", query: "?plan=pro", observe: true, held: true, tripped: [] });

        // Where the website sends an outsider to its sign-in page, so is this visitor.
        const account = await plugin.handle(visit("/account", { cookie: "session=its-own" }), site.context);
        expect([account?.status, account?.headers.get("location")]).toEqual([302, "/login"]);

        // What the website was built into, it still hands over itself, and the service is not told.
        const told = mazeCalls(maze).length;
        expect(await plugin.handle(visit("/_next/static/chunks/main-1a2b.js"), site.context)).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(told);
        // Whatever only ends like a file is shown as an outsider sees it, like everything else.
        expect(await plugin.handle(visit("/logo.png", { cookie: "session=its-own" }), site.context)).not.toBeNull();
        expect(site.shown.at(-1)).toEqual(["/logo.png", "GET"]);
    });

    it("has nothing it sends reach the website: not its sign-in, not its query, not what a form carried", async () => {
        const { maze, plugin } = start();
        const site = website({ ...PAGES, "/api/orders": new Response('{"error":"Sign in first."}', { status: 401, headers: { "content-type": "application/json" } }) });
        await plugin.handle(visit(TRICK), site.context);

        const request = visit("/api/orders", { cookie: "session=its-own", authorization: "Bearer stolen", "content-type": "application/json" }, "POST", '{"item":3,"note":"x"}');
        const denied = await plugin.handle(request, site.context);
        // It is told what a stranger is told there, and nobody was asked for more than that.
        expect([denied?.status, await denied?.text()]).toEqual([401, '{"error":"Sign in first."}']);
        expect(site.shown).toEqual([[TRICKED, "GET"], ["/api/orders", "GET"], ["/api/orders", "OPTIONS"]]);
        // The service is told of it as a server's log would hold it. The body stays where it was.
        expect(lastTold(maze)).toMatchObject({ method: "POST", path: "/api/orders", headers: { "content-type": "application/json" }, bodyBase64: "", observe: true, held: true });
        expect(request.bodyUsed).toBe(false);
    });

    it("is asked for plainly, and by a name that is not there wherever it is not a plain one", async () => {
        const { plugin } = start();
        const site = website(PAGES);
        await plugin.handle(visit(TRICK), site.context);
        const NONE = "c[0-9a-f]{9}";
        for (const [sent, plain] of [
            ["/api/admin;/stats", `/api/${NONE}/stats`],
            ["/api/admin/stats%00.png", `/api/admin/${NONE}\\.png`],
            ["/pricing?x=%3Cscript%3E", "/pricing"],
            ["/a%2f%2e%2e%2fb", `/${NONE}`],
            // A letter is a letter in every alphabet, however it is written.
            ["/%D0%BA%D0%BE%D1%82/%D1%81%D0%B8%D0%BD%D0%B8%D0%B9-1/", "/%D0%BA%D0%BE%D1%82/%D1%81%D0%B8%D0%BD%D0%B8%D0%B9-1/"],
            ["/caf%C3%A9-men%C3%BA%27", `/${NONE}`],
            ["/%e6%97%a5%e6%9c%ac/%E2%80%99x", `/%e6%97%a5%e6%9c%ac/${NONE}`],
            ["/%61dmin/x%ff%fey", `/admin/${NONE}`],
            ["/a/%%32e%%32e/b", `/a/${NONE}/b`],
        ]) {
            const said = await plugin.handle(visit(sent), site.context);
            expect(site.shown.at(-1), sent).toEqual([expect.stringMatching(new RegExp(`^${plain}$`)), "GET"]);
            expect(await said?.text(), sent).not.toMatch(new RegExp(NONE));
        }
        // The same one is asked for by the same name again. The website may say something else of every name.
        await plugin.handle(visit("/caf%C3%A9-men%C3%BA%27"), site.context);
        await plugin.handle(visit("/caf%C3%A9-men%C3%BA%27"), site.context);
        expect(site.shown.at(-1)).toEqual(site.shown.at(-2));
    });

    it("gets nothing that would make it more than an outsider, and is told nothing of the maze", async () => {
        const { plugin } = start();
        const site = website(PAGES);
        const turnedAway = await plugin.handle(visit(TRICK), site.context);
        expect(turnedAway?.headers.get("content-encoding")).toBeNull();
        expect(turnedAway?.headers.get("link")).toBeNull();
        // It is given the cookies any stranger is. The next time it is known already, and a page may bring the plugin's mark, and not again for a while.
        expect((await plugin.handle(visit(TRICK), site.context))?.headers.getSetCookie()).toEqual(["anon=1"]);
        expect((await plugin.handle(visit("/pricing?x='"), site.context))?.headers.getSetCookie()).toEqual([expect.stringMatching(ITS_MARK)]);
        expect((await plugin.handle(visit("/pricing?x='"), site.context))?.headers.getSetCookie()).toEqual([]);
        // Somebody who shows a cookie of the website's is not given it anew with every page.
        expect((await plugin.handle(visit(TRICK, { cookie: "anon=7" }), site.context))?.headers.getSetCookie()).toEqual([]);

        const missing = await plugin.handle(visit("/nothing-here"), site.context);
        expect(missing?.status).toBe(404);
        expect(await missing?.text()).toBe("the website's own not-found page");
        expect(missing?.headers.get("link")).toBeNull();
        // A page it is let into names nothing.
        expect((await plugin.handle(visit("/pricing"), site.context))?.headers.get("link")).toBeNull();
    });

    it("answers a HEAD with no body, and as it would answer the same thing asked for whole", async () => {
        const { plugin } = start();
        const site = website(PAGES);
        await plugin.handle(visit(TRICK), site.context);
        const head = await plugin.handle(visit("/pricing", {}, "HEAD"), site.context);
        expect(head?.status).toBe(200);
        expect(head?.body).toBeNull();
        expect(site.shown.at(-1)).toEqual(["/pricing", "GET"]);
    });

    it("is held by taking the bait", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        expect(await (await plugin.handle(visit("/.env"), site.context))?.text()).toBe("SECRET=fake_123");
        expect(await (await plugin.handle(visit("/pricing?x=1", { cookie: "session=abc" }), site.context))?.text()).toBe("<h1>Pricing</h1>");
        expect(lastTold(maze)).toMatchObject({ path: "/pricing", held: true, observe: true });
    });

    it("is held by two different odd things, or by three of one kind", async () => {
        // A staff address with no sign-in, then a header that claims to come from inside.
        const one = start();
        const site = website(PAGES);
        expect(await plugin(one).handle(visit("/api/admin/stats"), site.context)).toBeNull();
        const caught = await plugin(one).handle(visit("/api/admin/stats", { cookie: "session=low", "x-custom-ip-authorization": "127.0.0.1" }), site.context);
        expect(caught?.status).toBe(401);
        expect(lastTold(one.maze)).toMatchObject({ held: true, tripped: ["disguise"] });

        // Three different staff addresses the website really has, with no sign-in at all.
        const two = start();
        const gated = () => new Response('{"error":"Unauthorized"}', { status: 401 });
        const staff = website({ ...PAGES, "/api/admin/users": gated, "/api/admin/doctors": gated });
        expect(await plugin(two).handle(visit("/api/admin/stats"), staff.context)).toBeNull();
        expect(await plugin(two).handle(visit("/api/admin/users"), staff.context)).toBeNull();
        expect((await plugin(two).handle(visit("/api/admin/doctors"), staff.context))?.status).toBe(401);
        expect(lastTold(two.maze)).toMatchObject({ held: true, observe: true, tripped: ["bare-admin"], lure: false });

        // Three different probing strings in a search box.
        const three = start();
        expect(await plugin(three).handle(visit("/search?q=%3Cscript%3Ea%3C/script%3E"), site.context)).toBeNull();
        expect(await plugin(three).handle(visit("/search?q=%3Cscript%3Ea%3C/script%3E"), site.context)).toBeNull();
        expect(await plugin(three).handle(visit("/search?q=%3Cscript%3Eb%3C/script%3E"), site.context)).toBeNull();
        expect(await plugin(three).handle(visit("/search?q=%3Cscript%3Ec%3C/script%3E"), site.context)).not.toBeNull();
    });

    it("is not held on odd things that lie far apart", async () => {
        let clock = Date.now();
        const { maze, plugin } = start(pack(), { now: () => clock });
        const site = website(PAGES);
        expect(await plugin.handle(visit("/api/admin/stats"), site.context)).toBeNull();
        clock += 10 * 60_000 + 1;
        expect(await plugin.handle(visit("/pricing", { "x-custom-ip-authorization": "127.0.0.1" }), site.context)).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(0);
    });
});

const plugin = (started: ReturnType<typeof start>) => started.plugin;

describe("how long a visitor is held, and who with it", () => {
    it("holds it for a day after its last sign, and for half an hour whatever else comes from its network address", async () => {
        let clock = Date.now();
        const { plugin } = start(pack(), { now: () => clock });
        const site = website(PAGES);
        const other = website(PAGES, "198.51.100.77");
        const browser = { "user-agent": "Mozilla/5.0 Chrome/131" };
        await plugin.handle(visit(TRICK), site.context);

        // The same network address under another browser name is the same visitor in another coat.
        expect(await plugin.handle(visit("/pricing", browser), site.context)).not.toBeNull();
        // Somebody else, somewhere else, is not.
        expect(await plugin.handle(visit("/pricing"), other.context)).toBeNull();

        clock += HOLD_NEARBY_MS + 1;
        expect(await plugin.handle(visit("/pricing", browser), site.context)).toBeNull();
        expect(await plugin.handle(visit("/pricing"), site.context)).not.toBeNull();

        clock += HOLD_MS - HOLD_NEARBY_MS;
        expect(await plugin.handle(visit("/pricing"), site.context)).toBeNull();
    });

    it("holds it anew on every sign it shows while held, an odd one too", async () => {
        let clock = Date.now();
        const { plugin } = start(pack(), { now: () => clock });
        const site = website(PAGES);
        await plugin.handle(visit(TRICK), site.context);
        clock += HOLD_MS - 1000;
        await plugin.handle(visit("/api/admin/stats"), site.context);
        clock += HOLD_MS - 1000;
        expect(await plugin.handle(visit("/pricing"), site.context)).not.toBeNull();
    });

    it("counts the first half of an IPv6 address as one visitor", async () => {
        const { plugin } = start();
        await plugin.handle(visit(TRICK), website(PAGES, "2001:db8:1:2:aaaa::1").context);
        expect(await plugin.handle(visit("/pricing"), website(PAGES, "2001:db8:1:2:bbbb::2").context)).not.toBeNull();
        expect(await plugin.handle(visit("/pricing"), website(PAGES, "2001:db8:1:3::1").context)).toBeNull();
    });

    it("asks soon whether another copy has caught somebody, when a program comes, and sooner while somebody is held", async () => {
        let clock = Date.now();
        const visitor = (await sha256(`cantic-decoy-visitor:${SITE_KEY}:203.0.113.9\nagent/1.0`)).slice(0, 16);
        const { maze, plugin } = start(pack(), { now: () => clock });
        const site = website(PAGES);
        const lists = () => maze.calls.filter((call) => call.path === "/v1/pack").length;
        const person = { "user-agent": "Mozilla/5.0 (X11) Chrome/143", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
        const tool = (number: number) => plugin.handle(visit("/", { "user-agent": `tool/${number}` }), website(PAGES, `198.51.100.${number}`).context);
        await plugin.handle(visit("/pricing", person), site.context);
        // The list is good for minutes. Where nobody is held it is asked for again after half a minute, however many programs come.
        clock += 15_000;
        for (let number = 0; number < 10; number++) {
            await tool(number);
        }
        expect(lists()).toBe(1);
        clock += 16_000;
        maze.packResponse = () => Response.json(pack({ held: [visitor] }));
        expect(await plugin.handle(visit("/pricing"), site.context), "nobody waits").toBeNull();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(await plugin.handle(visit("/pricing"), site.context)).not.toBeNull();
        expect(lists()).toBe(2);
        // Now somebody is held. Whoever is new may be the same one under another name: it is asked for after ten seconds, once.
        clock += 5_000;
        await tool(20);
        expect(lists()).toBe(2);
        clock += 6_000;
        for (let number = 21; number < 50; number++) {
            await tool(number);
        }
        expect(lists()).toBe(3);
        // For one that was here before half a minute is enough, and a person's browser asks for nothing.
        clock += 12_000;
        await tool(21);
        expect(lists()).toBe(3);
        clock += 20_000;
        await plugin.handle(visit("/", person), website(PAGES, "198.51.100.200").context);
        expect(lists()).toBe(3);
        await tool(21);
        expect(lists()).toBe(4);
    });

    it("holds who another copy of the plugin on this website is holding", async () => {
        const visitor = (await sha256(`cantic-decoy-visitor:${SITE_KEY}:203.0.113.9\nagent/1.0`)).slice(0, 16);
        const address = (await sha256(`cantic-decoy-address:${SITE_KEY}:198.51.100.77`)).slice(0, 16);
        const { maze, plugin } = start(pack({ held: [visitor, address, "not-a-name", "ABCDEF0123456789"] }));
        expect(await (await plugin.handle(visit("/pricing"), website(PAGES).context))?.text()).toBe("<h1>Pricing</h1>");
        expect(lastTold(maze)).toMatchObject({ visitor, held: true, observe: true, tripped: [] });
        expect(await plugin.handle(visit("/pricing", { "user-agent": "anything" }), website(PAGES, "198.51.100.77").context)).not.toBeNull();
        expect(await plugin.handle(visit("/pricing"), website(PAGES, "198.51.100.78").context)).toBeNull();
    });

    it("lets the owner's own scanner go when the service says so", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        maze.mazeResponse = () => Response.json({ pass: true, free: true });
        // The scanner's trick is told to the service, which knows the scanner: it sees the website as it is.
        // Only something that says it is one waits for the service's word.
        const later: Promise<unknown>[] = [];
        const scanner = { ...site.context, waitUntil: (task: Promise<unknown>) => void later.push(task) };
        const known = { "x-decoy-scanner": "its key" };
        expect(await plugin.handle(visit(TRICK, known), scanner)).toBeNull();
        expect(await plugin.handle(visit(`${TRICK}&n=2`, known), scanner)).toBeNull();
        expect(await plugin.handle(visit("/api/login", known, "POST", "{}"), scanner)).toBeNull();
        expect(later).toHaveLength(0);
        const told = mazeCalls(maze).length;
        expect(await plugin.handle(visit("/pricing"), site.context)).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(told);
        expect(site.shown).toEqual([]);
    });
});

describe("what the plugin never does", () => {
    it("holds nobody for what reaches the website from this machine or a private network, says so once, and lets no trick through", async () => {
        for (const clientIp of ["127.0.0.1", "10.0.0.5", "::1"]) {
            const { maze, plugin, warn } = start();
            const site = website(PAGES, clientIp);
            for (let again = 0; again < 25; again++) {
                // A server in front may keep to itself who comes, and the website's own server passes on what its visitors type.
                expect((await plugin.handle(visit(TRICK), site.context))?.status, clientIp).toBe(401);
                expect(await plugin.handle(visit("/pricing?x=1", { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" }), site.context), clientIp).toBeNull();
            }
            expect(lastTold(maze), clientIp).toMatchObject({ held: true, observe: true, tripped: ["injection"], visitor: "", address: "" });
            expect(mazeCalls(maze), clientIp).toHaveLength(25);
            expect(site.shown.every(([address]) => address === TRICKED), clientIp).toBe(true);
            expect(warn, clientIp).toHaveBeenCalledTimes(1);
            expect(warn.mock.calls[0][0], clientIp).toContain("locks out nobody yet");
        }
        // What only asks whether the server is well, before anybody has come, asks it directly.
        const { plugin, warn } = start();
        const site = website(PAGES, "10.0.0.5");
        for (let again = 0; again < 200; again++) {
            await plugin.handle(visit("/health", { "user-agent": "kube-probe/1.33" }), site.context);
        }
        expect(warn).not.toHaveBeenCalled();
    });

    it("holds nobody by an address nobody vouches for, and still lets no sure sign through to the website", async () => {
        for (const from of [{ clientIp: "203.0.113.9", vouched: false }, { clientIp: "" }]) {
            const { maze, plugin } = start();
            const site = website(PAGES);
            const context = { ...site.context, ...from, vouched: "vouched" in from ? from.vouched : undefined };
            // The request with the sign is shown the outside view, and the service is told, with no name for anyone.
            const shown = await plugin.handle(visit(TRICK, { cookie: "session=its-own" }), context);
            expect([shown?.status, shown?.headers.getSetCookie()]).toEqual([401, ["anon=1"]]);
            expect(site.shown).toEqual([[TRICKED, "GET"]]);
            expect(lastTold(maze)).toMatchObject({ held: true, observe: true, tripped: ["injection"], visitor: "", address: "" });
            // The sender could have written that address, or many visitors may share it: the next request is an ordinary one.
            expect(await plugin.handle(visit("/pricing?x=1", { cookie: "session=abc" }), context)).toBeNull();
            // And odd things are counted against nobody.
            expect(await plugin.handle(visit("/api/admin/stats"), context)).toBeNull();
            expect(await plugin.handle(visit("/pricing", { "x-custom-ip-authorization": "127.0.0.1" }), context)).toBeNull();
            expect(mazeCalls(maze)).toHaveLength(1);
        }
    });

    it("holds nobody by an address many different browsers come from, and lets go whoever it held by it", async () => {
        const { plugin, warn } = start();
        const site = website(PAGES, "198.51.100.200");
        await plugin.handle(visit(TRICK), site.context);
        expect(await plugin.handle(visit("/pricing"), site.context)).not.toBeNull();
        expect(await plugin.handle(visit("/pricing", { "user-agent": "another/1.0" }), site.context)).not.toBeNull();
        // The address turns out to be a proxy or an office: many different browsers behind it, for real.
        const real = (number: number) => ({ "user-agent": `Mozilla/5.0 Browser/${number}`, "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" });
        for (let number = 0; number < 8; number++) {
            expect(await plugin.handle(visit("/pricing", real(number)), site.context)).toBeNull();
        }
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toContain("198.51.100.200");
        // Nothing is held any more for being at that address. What hunted is, by its own name.
        expect(await plugin.handle(visit("/pricing", { "user-agent": "another/1.0" }), site.context)).toBeNull();
        expect(await plugin.handle(visit("/pricing"), site.context)).not.toBeNull();
        // A sure sign in one of the browsers there is still shown only the outside view, and holds nobody.
        expect((await plugin.handle(visit(TRICK, real(3)), site.context))?.status).toBe(401);
        expect(await plugin.handle(visit("/pricing", real(3)), site.context)).toBeNull();
    });

    it("keeps a hunter that goes by another name with every request, however many names it has", async () => {
        const { plugin, warn } = start();
        const site = website(PAGES);
        await plugin.handle(visit(TRICK, { "user-agent": "tool/0" }), site.context);
        for (let number = 1; number <= 60; number++) {
            expect(await plugin.handle(visit("/pricing?x=1", { "user-agent": `tool/${number}` }), site.context), `${number}`).not.toBeNull();
        }
        // Nor does it help to go by the names of sixty browsers without being one.
        for (let number = 1; number <= 60; number++) {
            const agent = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${100 + number}.0.0.0 Safari/537.36`;
            expect(await plugin.handle(visit("/pricing?x=1", { "user-agent": agent }), site.context), agent).not.toBeNull();
        }
        expect(warn).not.toHaveBeenCalled();
    });

    it("does not say so over one request from inside, among visitors it can tell apart", async () => {
        const { plugin, warn } = start();
        await plugin.handle(visit("/"), website(PAGES).context);
        for (let again = 0; again < 25; again++) {
            await plugin.handle(visit("/health"), website(PAGES, "10.0.0.5").context);
        }
        expect(warn).not.toHaveBeenCalled();
    });

    it("takes a header for the website's own plumbing once several visitors send it", async () => {
        const { maze, plugin, warn } = start();
        const plumbing = { "x-remote-addr": "127.0.0.1" };
        for (const clientIp of ["198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
            expect(await plugin.handle(visit("/pricing", plumbing), website(PAGES, clientIp).context)).toBeNull();
        }
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toContain("x-remote-addr");
        // From now on it is no sign: with one other odd thing a visitor is still left alone.
        const site = website(PAGES, "198.51.100.9");
        expect(await plugin.handle(visit("/api/admin/stats", plumbing), site.context)).toBeNull();
        expect(await plugin.handle(visit("/api/admin/stats", plumbing), site.context)).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(0);
    });

    it("never holds the owner's own check, and still tells the service what it recognised", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        const mark = await sha256(`cantic-decoy-test:${SITE_KEY}`);
        const checked = await plugin.handle(visit("/?ref=..%2f..%2f..%2fetc%2fpasswd", { [TEST_HEADER]: mark }), site.context);
        expect(await checked?.text()).toBe("<h1>Shop</h1>");
        expect(lastTold(maze)).toMatchObject({ path: "/", held: true, observe: true, tripped: ["traversal"], visitor: "", address: "" });
        // Nothing stays behind: the next request from there is an ordinary one.
        expect(await plugin.handle(visit("/pricing"), site.context)).toBeNull();
        // And the check's ordinary requests are ordinary.
        expect(await plugin.handle(visit("/", { [TEST_HEADER]: mark }), site.context)).toBeNull();
    });

    it("holds nobody over what a page on another website made a visitor's browser ask for", async () => {
        for (const said of ["cross-site", "same-site"]) {
            const { maze, plugin } = start();
            const site = website(PAGES);
            // A real browser says all of this of a request another website made it send.
            const browser = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/131", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image" };
            const made = { ...browser, "sec-fetch-site": said, cookie: "session=a-real-customer" };
            // The trick still never reaches the website, and the service is told of it with no name for anyone.
            expect((await plugin.handle(visit(TRICK, made), site.context))?.status).toBe(401);
            expect(lastTold(maze)).toMatchObject({ held: true, tripped: ["injection"], visitor: "", address: "" });
            // So is the bait.
            expect(await (await plugin.handle(visit("/.env", made), site.context))?.text()).toBe("SECRET=fake_123");
            expect(lastTold(maze)).toMatchObject({ tripped: ["bait"], visitor: "", address: "" });
            // Odd things asked for that way are held against nobody's own visit either, and neither is any number of them.
            await plugin.handle(visit("/api/admin/stats", { ...browser, "sec-fetch-site": said }), site.context);
            await plugin.handle(visit("/pricing", { ...browser, "sec-fetch-site": said, "x-custom-ip-authorization": "127.0.0.1" }), site.context);
            for (const more of [`${TRICK}&n=3`, `${TRICK}&n=2`]) {
                await plugin.handle(visit(more, made), site.context);
            }
            // By now what another website makes that browser ask for is shown only the outside view.
            expect(await plugin.handle(visit("/pricing?x=1", made), site.context), said).not.toBeNull();
            // The customer whose browser was used goes on as before.
            const own = { ...browser, "sec-fetch-site": "same-origin", "sec-fetch-dest": "document", cookie: "session=a-real-customer" };
            expect(await plugin.handle(visit("/pricing?plan=pro", own), site.context), said).toBeNull();
            expect(await plugin.handle(visit("/api/orders", { ...own, "sec-fetch-dest": "empty" }, "POST", "{}"), site.context), said).toBeNull();
        }
    });

    it("keeps a held visitor held, whatever it says about where its requests come from", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        await plugin.handle(visit(TRICK), site.context);
        const claims = { "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", cookie: "session=its-own" };
        for (const from of ["same-origin", "same-site", "cross-site", "none"]) {
            expect(await (await plugin.handle(visit(`/pricing?x=${from}`, { ...claims, "sec-fetch-site": from }), site.context))?.text(), from).toBe("<h1>Pricing</h1>");
            expect(lastTold(maze)).toMatchObject({ held: true, observe: true, visitor: NAME });
        }
        expect((await plugin.handle(visit(TRICKED, { ...claims, "sec-fetch-site": "same-origin" }), site.context))?.status).toBe(401);
    });

    it("does what it did before, and no more, with a service that does not know of holding", async () => {
        const older = pack();
        delete older.hunt;
        const { maze, plugin } = start(older);
        const site = website(PAGES);
        // The maze's own addresses are handed over exactly as an older plugin handed them over.
        await plugin.handle(visit("/.env?x=1", { accept: "*/*" }), site.context);
        expect(lastTold(maze)).toEqual({ method: "GET", path: "/.env", query: "", ip: "203.0.113.9", userAgent: "agent/1.0", headers: { accept: "*/*" }, bodyBase64: "", observe: false });
        // Nobody is held, no sign is looked for, and no address is taken for a lure.
        expect(await plugin.handle(visit("/pricing"), site.context)).toBeNull();
        expect(await plugin.handle(visit(TRICK), site.context)).toBeNull();
        expect(await plugin.handle(visit("/api/admin/export"), site.context)).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(1);
        expect(site.shown).toEqual([]);
        expect(site.askedAbout).toEqual([]);
    });

    it("hands over nothing the owner said never to, and no request that carries the owner's sign-in cookie", async () => {
        const { maze, plugin } = start(pack(), { never: ["/api/"], sessionCookies: ["sid"] });
        const site = website(PAGES);
        expect(await plugin.handle(visit(TRICK), site.context)).toBeNull();
        expect(await plugin.handle(visit("/pricing?x=..%2f..%2f..%2fetc%2fpasswd", { cookie: "sid=abc" }), site.context)).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(0);
    });

    it("hunts for nothing when the owner or the service switched the hunt off, or the service only watches", async () => {
        for (const { maze, plugin } of [start(pack(), { hunt: false }), start(pack({ hunt: false })), start(pack({ mode: "watch" }))]) {
            const site = website(PAGES);
            expect(await plugin.handle(visit(TRICK), site.context)).toBeNull();
            expect(await plugin.handle(visit("/api/admin/export"), site.context)).toBeNull();
            expect(mazeCalls(maze)).toHaveLength(0);
            // The maze's own addresses are handed over as ever, and hold nobody.
            await plugin.handle(visit("/.env"), site.context);
            expect(mazeCalls(maze)).toHaveLength(1);
            expect(await plugin.handle(visit("/pricing"), site.context)).toBeNull();
        }
    });

    it.each([["off", "off"], [" OFF ", "off"], ["false", "off"], [0, "off"], ["Watch", "watch"], ["observe", "watch"], ["on", "locks"], ["Lock", "locks"], [1, "locks"], ["", "locks"]])("takes %j in the website's code as it takes that in the setting", async (word, means) => {
        const { maze, plugin, warn } = start(pack(), { hunt: word as never });
        const site = website(PAGES);
        expect((await plugin.handle(visit(TRICK), site.context)) === null).toBe(means !== "locks");
        expect((await plugin.handle(visit("/pricing"), site.context)) === null).toBe(means !== "locks");
        // The private page goes by what the plugin says of it.
        expect(maze.calls[0].set).toBe(means === "locks" ? null : means);
        expect(warn.mock.calls.flat()).toEqual(word === "observe" ? ['Cantic Maze only watches, and locks out nobody: hunt is set to "observe", which it does not know. Set it to on, watch or off.'] : []);
    });
});

describe("somebody whom nothing but an old list of the service's holds", () => {
    const HOUR = 60 * 60_000;
    const PERSON = { "user-agent": "Mozilla/5.0 (X11) Chrome/143", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
    const SESSION = "Zk3vQ8xW1pLr6TnY4sBd";
    const named = async (what: string, of: string) => (await sha256(`cantic-decoy-${what}:${SITE_KEY}:${of}`)).slice(0, 16);
    /** A copy of the plugin that knows whom the others hold, as of now. Whom that is the service says with its next list. */
    async function heard(more: Partial<Parameters<typeof createMaze>[0]> = {}) {
        const clock = { at: Date.now() };
        const HELD = { ttlSeconds: 60, held: [await named("visitor", "203.0.113.9\nagent/1.0"), await named("address", "198.51.100.77")], logins: [await named("login", SESSION)] };
        const { maze, plugin } = start(pack(HELD), { now: () => clock.at, ...more });
        const site = website(PAGES);
        const comes = async (clientIp = "203.0.113.9", headers: Record<string, string> = {}) => ((await plugin.handle(visit("/pricing?x=1", headers), { ...site.context, clientIp })) === null ? "goes through" : "shut out");
        const lists = () => maze.calls.filter((call) => call.path === "/v1/pack").length;
        expect(await comes()).toBe("shut out");
        return { clock, maze, plugin, comes, lists, HELD };
    }
    /** All three ways to be on a list: by one's own name, by an address that somebody else hunted from, and by a sign-in, wherever that is shown. */
    const LISTED: [from: string, headers: Record<string, string>][] = [["203.0.113.9", {}], ["198.51.100.77", { "user-agent": "monitor/1.0" }], ["192.0.2.44", { ...PERSON, cookie: `sid=${SESSION}` }]];

    it.each(LISTED)("waits for the newer one, and goes through where that no longer names them (%s)", async (from, headers) => {
        const { clock, maze, comes, lists } = await heard();
        expect(await comes(from, headers)).toBe("shut out");
        const told = mazeCalls(maze).length;
        // Nobody came by for hours. What each of them was held for is over since.
        clock.at += 3 * HOUR;
        maze.packResponse = () => new Promise((resolve) => setTimeout(() => resolve(Response.json(pack({ ttlSeconds: 60, logins: [] }))), 20));
        expect(await comes(from, headers)).toBe("goes through");
        expect(lists()).toBe(2);
        expect(mazeCalls(maze), "and nothing is told of them").toHaveLength(told);
    });

    it.each(LISTED)("stays shut out where the newer one names them still (%s)", async (from, headers) => {
        const { clock, comes, lists } = await heard();
        clock.at += 3 * HOUR;
        expect(await comes(from, headers)).toBe("shut out");
        expect(lists()).toBe(2);
    });

    it("is the only one who waits: neither does anybody else, nor whoever is held here as well, nor anybody at all for a list of a moment ago", async () => {
        // Whoever waited would wait for a minute here, and the test for ever.
        const { clock, maze, plugin, comes } = await heard({ timeoutMs: 60_000 });
        let says: (list: Response) => void = () => undefined;
        const never = () => new Promise<Response>((resolve) => (says = resolve));
        await plugin.handle(visit(TRICK, { "user-agent": "tool/1" }), { ...website(PAGES).context, clientIp: "198.51.100.5" });
        maze.packResponse = never;
        clock.at += 90_000;
        expect(await comes(), "a minute and a half is no age").toBe("shut out");
        says(Response.json(pack({ ttlSeconds: 60, held: [await named("visitor", "203.0.113.9\nagent/1.0")] })));
        await settled();
        clock.at += 3 * HOUR;
        expect(await comes("192.0.2.1", PERSON)).toBe("goes through");
        expect(await comes("192.0.2.2", { "user-agent": "monitor/1.0" })).toBe("goes through");
        expect(await comes("198.51.100.5", { "user-agent": "tool/1" }), "it hunted here").toBe("shut out");
        says(Response.json(pack({ ttlSeconds: 60 })));
        await settled();
        expect(await comes()).toBe("goes through");
    });

    it("is shut out by the old one where there is no newer to be had, waits no longer than anybody ever does, and never for more than a day", async () => {
        for (const answers of [() => new Response("", { status: 503 }), () => new Promise<Response>(() => undefined)]) {
            const { clock, maze, comes, HELD } = await heard({ timeoutMs: 30 });
            const since = clock.at;
            maze.packResponse = answers;
            clock.at += 3 * HOUR;
            const asked = performance.now();
            expect(await comes()).toBe("shut out");
            expect(performance.now() - asked).toBeLessThan(within(1000));
            clock.at = since + HOLD_MS - 1000;
            for (const [from, headers] of LISTED) {
                expect(await comes(from, headers), from).toBe("shut out");
            }
            // Nobody is held for longer than that by anything. What somebody shows is held here for a minute each time that a list says so.
            clock.at = since + HOLD_MS + 61_000;
            for (const [from, headers] of LISTED) {
                expect(await comes(from, headers), from).toBe("goes through");
            }
            maze.packResponse = () => Response.json(pack(HELD));
            clock.at += HOUR;
            await comes("192.0.2.1", PERSON);
            await settled();
            expect(await comes(), "a list that names them now holds them again").toBe("shut out");
        }
    });

    it("waits as well at a copy that nobody came by for more than a day, however many come at once", async () => {
        const { clock, comes, lists } = await heard();
        for (const hours of [23, 25, 24 * 9]) {
            const asked = lists();
            clock.at += hours * HOUR;
            const said = await Promise.all(Array.from({ length: 6 }, () => comes()));
            expect(said, `idle for ${hours} hours`).toEqual(Array(6).fill("shut out"));
            expect(lists()).toBe(asked + 1);
        }
    });

    it("waits in a browser as well, however long nobody came by: whoever goes on hunting elsewhere is named anew", async () => {
        const browser = await named("visitor", "203.0.113.70\nMozilla/5.0 (X11) Chrome/143\nbrowser");
        const { clock, maze, comes, HELD } = await heard({ timeoutMs: 1000 });
        const names = pack({ ...HELD, held: [...HELD.held, browser] });
        maze.packResponse = () => Response.json(names);
        clock.at += 61_000;
        await vi.waitFor(async () => expect(await comes("203.0.113.70", PERSON)).toBe("shut out"));
        maze.packResponse = () => new Promise((resolve) => setTimeout(() => resolve(Response.json(names)), 5));
        for (const hours of [1.1, 3, 25]) {
            clock.at += hours * HOUR;
            const said = await Promise.all(Array.from({ length: 6 }, () => comes("203.0.113.70", { ...PERSON, cookie: "sid=anything" })));
            expect(said, `idle for ${hours} hours`).toEqual(Array(6).fill("shut out"));
        }
        maze.packResponse = () => new Response("", { status: 503 });
        clock.at += 23 * HOUR;
        expect(await comes("203.0.113.70", PERSON), "and while the service is away").toBe("shut out");
        clock.at += 1.1 * HOUR;
        expect(await comes("203.0.113.70", PERSON)).toBe("goes through");
    });

    it("hears of it soon that they are let go, also where the clock was ahead when the last list came", async () => {
        const { clock, maze, comes } = await heard();
        clock.at -= 2 * HOUR;
        maze.packResponse = () => Response.json(pack({ ttlSeconds: 60, logins: [] }));
        await comes("192.0.2.1", PERSON);
        await settled();
        expect(await comes()).toBe("goes through");
    });
});

describe("a website that only watches", () => {
    const GUESSES = ["search", "health", "version", "status", "metrics"].map((name) => `/api/${name}`);
    const PROGRAM = { "user-agent": "python-requests/2.32" };

    it("lets go of whoever it held when holding is switched off, and does not hold them again when it is switched back on", async () => {
        let clock = 1_800_000_000_000;
        const { maze, plugin } = start(pack({ ttlSeconds: 60 }), { now: () => clock });
        const site = website(PAGES);
        await plugin.handle(visit(TRICK), site.context);
        // Held: what it posts is answered by the maze and never reaches the website.
        expect(await plugin.handle(visit("/api/orders", {}, "POST", "{}"), site.context)).not.toBeNull();

        // A list that has gone stale is used once more while the fresh one is fetched.
        const nextList = async (next: Pack) => {
            maze.packResponse = () => Response.json(next);
            clock += 61_000;
            await plugin.handle(visit("/styles.css"), site.context);
            await new Promise((resolve) => setTimeout(resolve, 0));
        };

        // The owner switches holding off. The next list says so, and the visitor is let go.
        await nextList(pack({ ttlSeconds: 60, watch: true }));
        expect(await plugin.handle(visit("/api/orders", {}, "POST", "{}"), site.context)).toBeNull();

        // Switched back on within the time it was held for: it starts clean, as the service's own list does.
        await nextList(pack({ ttlSeconds: 60 }));
        expect(await plugin.handle(visit("/api/orders", {}, "POST", "{}"), site.context)).toBeNull();
        // And it is held again the moment it shows a sign again.
        await plugin.handle(visit(TRICK), site.context);
        expect(await plugin.handle(visit("/api/orders", {}, "POST", "{}"), site.context)).not.toBeNull();
    });

    it("lets go for good, though it never heard that holding was off for a moment, and whatever mark somebody has", async () => {
        let clock = 1_800_000_000_000;
        const { maze, plugin } = start(pack({ ttlSeconds: 60 }), { now: () => clock });
        const site = website(PAGES);
        const given = async () => {
            await plugin.handle(visit(TRICK), site.context);
            const shown = await plugin.handle(visit("/pricing?x='"), site.context);
            return shown?.headers.getSetCookie().find((line) => ITS_MARK.test(line))?.split(";")[0] ?? "";
        };
        const mark = await given();
        expect(mark).not.toBe("");
        const later = { ...site.context, clientIp: "198.51.100.123" };
        const comesBack = async () => (await plugin.handle(visit("/api/orders", { cookie: mark, "user-agent": "axios/1.7" }, "POST", "{}"), later)) !== null;

        clock += 5_000;
        const letGo = Math.floor(clock / 1000);
        maze.packResponse = () => Response.json(pack({ ttlSeconds: 60, letGo }));
        clock += 61_000;
        await plugin.handle(visit("/styles.css"), site.context);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(await plugin.handle(visit("/api/orders", {}, "POST", "{}"), site.context), "who was held").toBeNull();
        expect(await comesBack(), "who comes with a mark from before").toBe(false);

        // Whoever hunts after that is held and marked as ever, and the same list again changes nothing.
        clock += 10 * 60_000;
        const anew = await given();
        expect(anew).not.toBe("");
        expect(anew).not.toBe(mark);
        clock += 61_000;
        await plugin.handle(visit("/styles.css"), site.context);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(await plugin.handle(visit("/api/orders", {}, "POST", "{}"), site.context)).not.toBeNull();
    });

    it("recognises a trick, tells the service, and lets the request through as it came", async () => {
        for (const { maze, plugin } of [start(pack(), { hunt: "watch" }), start(pack({ watch: true }))]) {
            const site = website(PAGES);
            // The website answers it itself: nothing is shown in its place, and nothing is asked of the website.
            expect(await plugin.handle(visit(TRICK, { cookie: "session=its-own" }), site.context)).toBeNull();
            expect(site.shown).toEqual([]);
            expect(lastTold(maze)).toMatchObject({ path: TRICKED, query: "?id=1%27+OR+%271%27%3D%271", observe: true, held: false, watch: true, tripped: ["injection"], visitor: NAME, bodyBase64: "" });
            // Nobody is held: what it asks for next is nobody's business, and what it posts reaches the website.
            const told = mazeCalls(maze).length;
            expect(await plugin.handle(visit("/pricing?x=1", { cookie: "session=its-own" }), site.context)).toBeNull();
            expect(await plugin.handle(visit("/api/login", {}, "POST", "{}"), site.context)).toBeNull();
            expect(mazeCalls(maze)).toHaveLength(told);
        }
    });

    it("holds nobody the service's list names, and nobody that takes the bait", async () => {
        const visitor = (await sha256(`cantic-decoy-visitor:${SITE_KEY}:203.0.113.9\nagent/1.0`)).slice(0, 16);
        const { maze, plugin } = start(pack({ watch: true, held: [visitor] }));
        const site = website(PAGES);
        expect(await plugin.handle(visit("/pricing?x=1"), site.context)).toBeNull();
        // The maze's own addresses are answered as ever, and the service is told it was only watched.
        expect(await (await plugin.handle(visit("/.env"), site.context))?.text()).toBe("SECRET=fake_123");
        expect(lastTold(maze)).toMatchObject({ path: "/.env", tripped: ["bait"], held: false, watch: true });
        expect(await plugin.handle(visit("/pricing?x=1"), site.context)).toBeNull();
        expect(site.shown).toEqual([]);
    });

    it("tells the service once what a program's answers came to, and counts afresh", async () => {
        const { maze, plugin } = start(pack({ watch: true }));
        const site = website({});
        const context = { ...site.context, answers: true };
        const ask = async (address: string) => {
            const request = visit(address, PROGRAM);
            // Every one of them is the website's to answer, the fifth too.
            expect(await plugin.handle(request, context), address).toBeNull();
            await plugin.answered(request, context, 404);
        };
        for (const address of GUESSES) {
            await ask(address);
        }
        expect(mazeCalls(maze)).toHaveLength(1);
        expect(lastTold(maze)).toMatchObject({ path: GUESSES[4], tripped: ["walked"], held: false, watch: true, observe: true });
        // Not told again with every request that follows: only when it has added up anew.
        for (const address of ["/api/a", "/api/b", "/api/c", "/api/d"]) {
            await ask(address);
        }
        expect(mazeCalls(maze)).toHaveLength(1);
        await ask("/api/e");
        expect(mazeCalls(maze)).toHaveLength(2);
        expect(site.shown).toEqual([]);
    });

    it("says nothing of a trick to a service that does not know of watching, and still hands over the maze's own addresses", async () => {
        const older = pack();
        delete older.watch;
        const { maze, plugin } = start(older, { hunt: "watch" });
        const site = website(PAGES);
        expect(await plugin.handle(visit(TRICK), site.context)).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(0);
        expect(await (await plugin.handle(visit("/.env"), site.context))?.text()).toBe("SECRET=fake_123");
        expect(lastTold(maze)).not.toHaveProperty("watch");
        // And it still holds nobody.
        expect(await plugin.handle(visit("/pricing?x=1"), site.context)).toBeNull();
    });
});

describe("when something is out of reach", () => {
    it("still shows a held visitor only the outside view when the maze service is", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        await plugin.handle(visit(TRICK), site.context);
        maze.mazeResponse = () => {
            throw new Error("unreachable");
        };
        expect(await (await plugin.handle(visit("/pricing?x=1"), site.context))?.text()).toBe("<h1>Pricing</h1>");
        // What would change something on the website never gets there, and it is told what a stranger is told there.
        for (const reply of [maze.mazeResponse, () => Response.json({ pass: true })]) {
            // A service that does not know about holding says "pass": that is no leave to go through either.
            maze.mazeResponse = reply;
            const write = await plugin.handle(visit("/api/users", {}, "POST", "{}"), site.context);
            expect([write?.status, await write?.text()]).toEqual([401, '{"error":"Unauthorized"}']);
        }
    });

    it("lets nobody who is held through at the maze's addresses either, with nothing there to answer for the maze", async () => {
        const silent = [
            () => {
                throw new Error("unreachable");
            },
            () => new Response(null, { status: 500 }),
            () => new Response("no answer at all"),
            () => Response.json(null),
            () => Response.json({ pass: true }),
        ];
        for (const reply of silent) {
            const { maze, plugin } = start(pack({ traps: ["/.env", "/config.json", KEYS] }));
            const site = website(PAGES);
            await plugin.handle(visit(TRICK), site.context);
            maze.mazeResponse = reply;
            site.shown.length = 0;
            // Read there is nothing at any of these. What is sent to them, or asked with a query, may be the website's all the same.
            for (const address of ["/api/admin/export", "/config.json", "/.env", KEYS, `${HIDDEN}users`]) {
                for (const [method, body] of [["POST", "{}"], ["DELETE"], ["GET"]]) {
                    const said = await plugin.handle(visit(`${address}?id=1`, { cookie: "session=abc" }, method, body), site.context);
                    expect(said, `${method} ${address}, ${String(reply)}`).not.toBeNull();
                    expect(said?.status, `${method} ${address}, ${String(reply)}`).toBe(404);
                }
            }
            expect(site.shown.map(([address]) => address).filter((address) => address.includes("?"))).toEqual([]);
        }
    });

    it("keeps to itself what the website should never have served, for whoever comes for it, when the maze cannot answer", async () => {
        const env = new Response("DATABASE_URL=postgres://shop:real-password@db.internal/shop", { headers: { "content-type": "text/plain" } });
        const { maze, plugin } = start();
        const site = website({ ...PAGES, "/.env": env });
        maze.mazeResponse = () => {
            throw new Error("unreachable");
        };
        const said = await plugin.handle(visit("/.env"), site.context);
        expect([said?.status, await said?.text()]).toEqual([404, "the website's own not-found page"]);
        // It has shown what it is, and is held from then on.
        expect(await plugin.handle(visit("/pricing", { cookie: "session=abc" }), site.context)).not.toBeNull();
        // Where nobody is held, or nobody but the owner asks, the website answers as ever.
        for (const asks of [start(pack(), { hunt: false }), start(pack({ watch: true }))]) {
            asks.maze.mazeResponse = maze.mazeResponse;
            expect(await asks.plugin.handle(visit("/.env"), site.context)).toBeNull();
        }
        const own = start();
        own.maze.mazeResponse = maze.mazeResponse;
        expect(await own.plugin.handle(visit("/.env", { [TEST_HEADER]: await sha256(`cantic-decoy-test:${SITE_KEY}`) }), site.context)).toBeNull();
    });

    it("never lets a held visitor through because something went wrong", async () => {
        const { plugin } = start();
        const site = website(PAGES);
        await plugin.handle(visit(TRICK), site.context);
        const broken = () =>
            new Response(
                new ReadableStream({
                    pull(stream) {
                        stream.error(new Error("cut off"));
                    },
                }),
                { headers: { "content-type": "text/html" } },
            );
        for (const method of ["GET", "POST"]) {
            const shown = await plugin.handle(visit("/pricing", {}, method, method === "POST" ? "{}" : undefined), { ...site.context, outside: async () => broken() });
            expect(shown?.status, method).toBe(503);
        }
    });

    it("tells a held visitor the website is busy when the website cannot be asked", async () => {
        const { plugin } = start();
        const from = { clientIp: "203.0.113.9" };
        expect((await plugin.handle(visit(TRICK), from))?.status).toBe(503);
        const failing: MazeContext = { ...from, outside: async () => Promise.reject(new Error("down")) };
        expect((await plugin.handle(visit("/pricing"), failing))?.status).toBe(503);
        expect((await plugin.handle(visit("/pricing"), { ...from, outside: async () => null }))?.status).toBe(503);
    });
});

describe("an address named like something worth stealing", () => {
    it("is the maze's where the website has nothing, for a visitor that is not signed in", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        maze.mazeResponse = () => answer('{"data":[]}', 200, [["content-type", "application/json"]]);
        // What is sent there, or asked with a query, may be something the website has for whoever asks it so: a payment, say, or one invoice.
        for (const other of [visit("/api/payments/create-intent", {}, "POST", '{"amount":10}'), visit("/api/billing/invoice?token=abc"), visit("/api/payments", {}, "OPTIONS")]) {
            expect(await plugin.handle(other, site.context), other.url).toBeNull();
        }
        expect([site.askedAbout, mazeCalls(maze)]).toEqual([[], []]);
        const asks = visit("/api/admin/export", { cookie: "_ga=GA1.2.3" });
        const lure = await plugin.handle(asks, site.to(asks));
        expect(await lure?.text()).toBe('{"data":[]}');
        // The website was asked for it once: by whoever came for it.
        expect([site.sentOn, site.askedAbout]).toEqual([["/api/admin/export"], []]);
        expect(lastTold(maze)).toMatchObject({ path: "/api/admin/export", query: "", bodyBase64: "", held: false, lure: true, tripped: ["bait"], observe: false });
        // It took the bait: it is held. From now on every way of asking there leads into the maze.
        expect(await plugin.handle(visit("/pricing"), site.context)).not.toBeNull();
        await plugin.handle(visit("/api/admin/export?page=2"), site.context);
        expect(lastTold(maze)).toMatchObject({ path: "/api/admin/export", query: "?page=2", held: true, lure: true });
    });

    it("is judged after the website has answered, where the plugin sees how it does", async () => {
        const { maze, plugin } = start();
        maze.mazeResponse = () => answer('{"data":[]}', 200, [["content-type", "application/json"]]);
        const site = website(PAGES);
        const goes = async (address: string, status: number, headers: Record<string, string> = {}, clientIp = "203.0.113.9") => {
            const [request, context]: [Request, MazeContext] = [visit(address, headers), { ...site.context, clientIp, answers: true }];
            const shown = await plugin.handle(request, context);
            if (shown === null) {
                await plugin.answered(request, context, status);
                await settled();
            }
            return shown;
        };
        // The first of them gets the website's own answer. That it asked is a sign all the same: it is held from then on.
        expect(await goes("/api/admin/export", 404)).toBeNull();
        expect(lastTold(maze)).toMatchObject({ path: "/api/admin/export", held: false, lure: true, tripped: ["bait"], observe: true, bodyBase64: "" });
        expect(await goes("/pricing", 200), "held").not.toBeNull();
        expect(await (await goes("/api/backup", 404))?.text()).toBe('{"data":[]}');
        // What it was once told is not there stays so. Everybody else finds the maze there.
        expect((await goes("/api/admin/export", 404))?.status).toBe(404);
        expect(await (await goes("/api/admin/export", 404, {}, "198.51.100.60"))?.text()).toBe('{"data":[]}');
        // Where the website has something it says so itself, whoever asks for it, as often as they like.
        for (let again = 0; again < 5; again++) {
            expect(await goes("/api/internal/invoices", 200, { "user-agent": "nightly-job/1" }, "198.51.100.61")).toBeNull();
        }
        expect(await goes("/pricing", 200, { "user-agent": "nightly-job/1" }, "198.51.100.61"), "not held").toBeNull();
        expect(site.askedAbout.filter((address) => address.startsWith("/api/"))).toEqual(["/api/backup"]);
    });

    it("does not make a job run twice, whoever starts it", async () => {
        // Such an address does its work every time it is asked: a nightly job somebody set up years ago, with no key.
        for (const isSeen of [true, false]) {
            const { maze, plugin } = start();
            const site = website({ "/api/jobs/invoices": new Response('{"sent":214}'), "/api/jobs/backup": new Response("done") });
            for (const headers of [{ "user-agent": "curl/8.7" }, { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" }] as Record<string, string>[]) {
                for (const address of ["/api/jobs/invoices", "/api/jobs/backup", "/api/jobs/invoices"]) {
                    site.sentOn.length = 0;
                    const request = visit(address, headers);
                    const context = isSeen ? { ...site.context, answers: true } : site.to(request);
                    const shown = await plugin.handle(request, context);
                    // It runs once: either the request goes on to it, or the plugin has sent it on and has its answer.
                    expect((shown === null ? 1 : 0) + site.sentOn.length, address).toBe(1);
                    if (shown === null) {
                        await plugin.answered(request, context, 200);
                    }
                }
            }
            expect([site.askedAbout, site.shown, mazeCalls(maze)]).toEqual([[], [], []]);
        }
    });

    it("is not one to a page of the website's own that looks for something which is not there", async () => {
        const { maze, plugin } = start(pack({ traps: ["/config.json"] }));
        const site = website(PAGES);
        const page = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
        for (const address of ["/api/backup", "/config.json"]) {
            expect(await plugin.handle(visit(address, page), site.context), address).toBeNull();
            // Whoever goes there, in whatever, is after it.
            const goes = visit(address, { ...page, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" });
            expect(await plugin.handle(goes, site.to(goes)), address).not.toBeNull();
        }
        expect(mazeCalls(maze)).toHaveLength(2);
    });

    it("is no lure to the tools for developers in a person's browser, which ask for the map of every script", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        const browser = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
        for (const name of ["a", "b", "c", "d"]) {
            expect(await plugin.handle(visit(`/assets/${name}.js.map`, browser), site.context)).toBeNull();
        }
        expect(mazeCalls(maze)).toHaveLength(0);
        expect(await plugin.handle(visit("/assets/a.js.map", { "user-agent": "python-requests/2.32" }), site.context)).not.toBeNull();
    });

    it("is the website's where the website has something, and for anyone who may be signed in", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        // The website has a real staff address there: nothing is handed over.
        expect(await plugin.handle(visit("/api/admin/stats", { "x-api-key": "k" }), site.context)).toBeNull();
        // A signed-in visitor asks for an address the website hides from outsiders: the website is not even asked.
        expect(await plugin.handle(visit("/api/admin/export", { cookie: "session=abc" }), site.context)).toBeNull();
        expect(site.askedAbout).toEqual([]);
        expect(mazeCalls(maze)).toHaveLength(0);
    });

    it("opens for a held visitor even when it carries a sign-in", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        await plugin.handle(visit(TRICK), site.context);
        maze.mazeResponse = () => answer('{"data":[]}', 200, [["content-type", "application/json"]]);
        expect(await (await plugin.handle(visit("/api/v1/payments", { cookie: "session=its-own" }), site.context))?.text()).toBe('{"data":[]}');
        expect(lastTold(maze)).toMatchObject({ lure: true, held: true });
    });

    it("has the website asked about no more than sixty such addresses a minute, and about none under its API", async () => {
        let clock = Date.now();
        const { plugin } = start(pack(), { now: () => clock, hunt: true });
        const site = website(PAGES, "10.0.0.5");
        for (let number = 0; number < 100; number++) {
            await plugin.handle(visit(`/api/shop-${number}/export`), site.context);
        }
        expect(site.askedAbout).toEqual([]);
        for (let number = 0; number < 100; number++) {
            await plugin.handle(visit(`/assets/shop-${number}.js.map`), site.context);
        }
        expect(site.askedAbout).toHaveLength(60);
        // What was asked is remembered: asking again costs the website nothing.
        await plugin.handle(visit("/assets/shop-3.js.map"), site.context);
        expect(site.askedAbout).toHaveLength(60);
        clock += 60_000;
        await plugin.handle(visit("/assets/shop-100.js.map"), site.context);
        expect(site.askedAbout).toHaveLength(61);
    });

    it("is never asked about before its visitor asks where it may be a link that works once, or what an app asks for", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        let number = 0;
        for (const address of ["/api/exports/4f3a2b1c9d", "/api/payments/8812/confirm", "/api/orders/1041/export", "/api/export/9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f", "/api/v1/config", "/api/settings", "/api/keys", "/api/tokens", "/api/env"]) {
            for (const headers of [{}, { "user-agent": "Mozilla/5.0 Chrome/143", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" }] as Record<string, string>[]) {
                expect(await plugin.handle(visit(address, headers), { ...site.context, clientIp: `198.51.100.${++number}` }), address).toBeNull();
            }
        }
        expect(site.askedAbout.splice(0)).toEqual([]);
        // Nor of something that roams the website, on a platform where that is asked beside its own request.
        for (const address of ["/a", "/b", "/c", "/d", "/e", "/exports/4f3a2b1c9d", "/pay/8812/confirm", "/api/files/8812", "/invite/xK9f2", "/join/aBcDeF", "/i/k3"]) {
            await plugin.handle(visit(address), site.context);
        }
        expect(site.askedAbout.splice(0)).toEqual(["/e"]);
        expect([site.askedAbout, site.shown, mazeCalls(maze)]).toEqual([[], [], []]);
    });

    it("is nothing to whoever asks for the website by its number, as maps of the whole internet are made", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        const ask = (host: string, address: string, clientIp = "198.51.100.40") => plugin.handle(visit(address, { host }), { ...site.context, clientIp });
        for (const host of ["203.0.113.80", "203.0.113.80:8443", "[2a00:1450:4001:81b::200e]", "[2a00:1450:4001:81b::200e]:443"]) {
            expect(await ask(host, "/.env"), host).toBeNull();
            expect(await ask(host, "/api/backup"), host).toBeNull();
        }
        expect(mazeCalls(maze)).toEqual([]);
        // By its name it is there, and on one's own machine too.
        expect(await ask("shop.acme-store.com", "/.env", "198.51.100.41")).not.toBeNull();
        expect(await ask("127.0.0.1:3000", "/.env", "198.51.100.42")).not.toBeNull();
        // What shows a hunt is a hunt all the same, and whoever is held stays so.
        expect(await ask("203.0.113.80", "/pricing?id=1%27%20OR%20%271%27=%271", "198.51.100.43")).not.toBeNull();
        expect(await ask("203.0.113.80", "/pricing", "198.51.100.43")).not.toBeNull();
    });

    it("costs whoever asked for it no sign-in: an app may ask for what was there years ago", async () => {
        const { maze, plugin } = start(pack({ traps: ["/openapi.json"] }));
        maze.mazeResponse = () => answer('{"data":[]}', 200, [["content-type", "application/json"]]);
        const site = website(PAGES);
        const signIn = () => visit("/api/login", {}, "POST", '{"email":"ana@shop.example","password":"right"}');
        const asks = visit("/api/backup");
        expect(await plugin.handle(asks, site.to(asks))).not.toBeNull();
        expect(await plugin.handle(visit("/pricing", { cookie: "x=1" }), site.context), "held").not.toBeNull();
        // The website judges the sign-in itself. Once it is right the visitor is let go.
        const context = { ...site.context, answers: true };
        expect(await plugin.handle(signIn(), context)).toBeNull();
        await plugin.answered(signIn(), context, 200, ["session=1; HttpOnly"]);
        expect(await plugin.handle(visit("/pricing", { cookie: "x=1" }), site.context), "let go").toBeNull();
        // What nobody's app asks for is another matter.
        const other = { ...site.context, clientIp: "198.51.100.31" };
        await plugin.handle(visit("/openapi.json"), other);
        expect(await plugin.handle(signIn(), other)).not.toBeNull();
    });
});

describe("what somebody else can make a person's own programs ask for", () => {
    const BROWSER = "Mozilla/5.0 (Macintosh) Chrome/131";
    // What a browser says of an address a person went to from outside any page: a link in a
    // mail or chat program, a bookmark, an address typed. Somebody else may have written it.
    const OPENED = { "user-agent": BROWSER, "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-user": "?1" };
    // What the same browser says of what this website's own pages ask for.
    const OWN_PAGE = { "user-agent": BROWSER, "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", cookie: "session=a-real-customer" };
    // A mail program that loads the pictures in a message by itself, and says nothing a browser says.
    const MAIL = { "user-agent": "Mozilla/4.0 (compatible; ms-office; MSOffice 16)" };
    const nameOf = async (agent: string) => (await sha256(`cantic-decoy-visitor:${SITE_KEY}:203.0.113.9\n${agent}`)).slice(0, 16);
    const order = () => visit("/api/orders", OWN_PAGE, "POST", '{"item":3}');

    it("holds nobody for one link somebody sent them, whatever is in it", async () => {
        const { maze, plugin } = start();
        const site = website(PAGES);
        // The trick in the link still never reaches the website, and nobody is named to the service.
        expect((await plugin.handle(visit(TRICK, { ...OPENED, cookie: "session=a-real-customer" }), site.context))?.status).toBe(401);
        expect(lastTold(maze)).toMatchObject({ held: true, tripped: ["injection"], visitor: "", address: "" });
        // The person goes on as before: what their pages send reaches the website.
        expect(await plugin.handle(order(), site.context)).toBeNull();
        // The same for a link to one of the maze's own addresses, and for the same link opened again.
        expect(await (await plugin.handle(visit("/.env", OPENED), site.context))?.text()).toBe("SECRET=fake_123");
        expect(lastTold(maze)).toMatchObject({ tripped: ["bait"], visitor: "", address: "" });
        for (let again = 0; again < 5; again++) {
            await plugin.handle(visit(TRICK, OPENED), site.context);
            await plugin.handle(visit("/.env", OPENED), site.context);
        }
        expect(await plugin.handle(order(), site.context)).toBeNull();
        expect(await plugin.handle(visit("/pricing", OPENED), site.context)).toBeNull();
    });

    it("holds whoever opens three such addresses within ten minutes: that is nobody's message", async () => {
        let clock = Date.now();
        const { maze, plugin } = start(pack(), { now: () => clock });
        const site = website(PAGES);
        await plugin.handle(visit(TRICK, OPENED), site.context);
        await plugin.handle(visit("/.env", OPENED), site.context);
        expect(await plugin.handle(order(), site.context)).toBeNull();
        // Odd things in a link are whoever wrote the link's too: they are one more link, not a sign each.
        expect(await plugin.handle(visit("/api/admin/stats", { ...OPENED, "x-custom-ip-authorization": "127.0.0.1" }), site.context)).not.toBeNull();
        expect(lastTold(maze)).toMatchObject({ held: true, visitor: await nameOf(`${BROWSER}\nbrowser`) });
        // From here on it is held like anything else.
        expect(await plugin.handle(order(), site.context)).not.toBeNull();

        // Three links that lie far apart are three messages.
        const later = start(pack(), { now: () => clock });
        const other = website(PAGES, "198.51.100.77");
        for (const address of [TRICK, "/.env", "/api/admin/stats?file=..%2f..%2f..%2fetc%2fpasswd"]) {
            await later.plugin.handle(visit(address, OPENED), other.context);
            clock += 10 * 60_000 + 1;
        }
        expect(await later.plugin.handle(order(), other.context)).toBeNull();
    });

    it("holds a mail program that loaded a picture somebody planted, and not the person's browser beside it", async () => {
        const { plugin } = start();
        const site = website(PAGES);
        expect((await plugin.handle(visit(TRICK, MAIL), site.context))?.status).toBe(401);
        expect(await (await plugin.handle(visit("/.env", MAIL), site.context))?.text()).toBe("SECRET=fake_123");
        // The mail program itself is held: it is a program, and it asked.
        expect(await plugin.handle(visit("/pricing", MAIL), site.context)).not.toBeNull();
        // The person's browser at the same network address is not: where they go and what their pages send reaches the website.
        expect(await plugin.handle(visit("/pricing", OPENED), site.context)).toBeNull();
        expect(await plugin.handle(visit("/account", { ...OPENED, cookie: "session=a-real-customer" }), site.context)).toBeNull();
        expect(await plugin.handle(order(), site.context)).toBeNull();
        // Another program at that address is the same visitor in another coat, as ever.
        expect(await plugin.handle(visit("/pricing", { "user-agent": "curl/8.7" }), site.context)).not.toBeNull();
        expect(await plugin.handle(visit("/pricing", { "user-agent": BROWSER }), site.context)).not.toBeNull();
    });

    it("holds a hunter's network address against programs only: a colleague's browser there is left alone", async () => {
        let clock = Date.now();
        const { plugin } = start(pack(), { now: () => clock });
        const site = website(PAGES);
        await plugin.handle(visit(TRICK), site.context);
        // Somebody else's browser behind the same address, in an office or on a phone network.
        const colleague = { ...OWN_PAGE, "user-agent": "Mozilla/5.0 (Windows NT 10.0) Firefox/133" };
        expect(await plugin.handle(visit("/api/orders", colleague, "POST", "{}"), site.context)).toBeNull();
        expect(await plugin.handle(visit("/pricing", { ...OPENED, "user-agent": colleague["user-agent"] }), site.context)).toBeNull();
        // The hunter is held whatever it says of itself: it is held by its own name.
        expect(await plugin.handle(visit("/pricing", { ...OWN_PAGE, "user-agent": "agent/1.0" }), site.context)).not.toBeNull();
        // And a browser that shows three signs itself is held on that, like anybody.
        for (const [number, trick] of [TRICK, ...OTHER_TRICKS].entries()) {
            expect(await plugin.handle(visit("/api/orders", colleague, "POST", "{}"), site.context), `after ${number}`).toBeNull();
            await plugin.handle(visit(trick, colleague), site.context);
        }
        expect(await plugin.handle(visit("/api/orders", colleague, "POST", "{}"), site.context)).not.toBeNull();
        clock += HOLD_MS + 1;
        expect(await plugin.handle(visit("/api/orders", colleague, "POST", "{}"), site.context)).toBeNull();
    });

    it("holds nobody over a request that says another website's page sent it, with or without a browser's marks", async () => {
        // A browser from before those marks still says where the page was that sent a request.
        const OLD = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) Version/15.6 Mobile Safari/604.1";
        const phone = { "user-agent": OLD, "accept-language": "es-MX" };
        const elsewhere: Record<string, string>[] = [{ origin: "https://evil.example" }, { origin: "null" }, { referer: "https://evil.example/page?x=1" }, { referer: "not an address" }];
        for (const said of elsewhere) {
            const { maze, plugin } = start();
            const site = website(PAGES);
            expect((await plugin.handle(visit(TRICK, { ...phone, ...said }), site.context))?.status, JSON.stringify(said)).toBe(401);
            expect(lastTold(maze), JSON.stringify(said)).toMatchObject({ held: true, tripped: ["injection"], visitor: "", address: "" });
            await plugin.handle(visit("/.env", { ...phone, ...said }), site.context);
            expect(lastTold(maze), JSON.stringify(said)).toMatchObject({ tripped: ["bait"], visitor: "", address: "" });
            expect(await plugin.handle(visit("/pricing", phone), site.context), JSON.stringify(said)).toBeNull();
        }
        // Said by a program it is no excuse: one is held for what it asks for, whoever told it to.
        const told = start();
        await told.plugin.handle(visit(TRICK, { "user-agent": "curl/8.7", referer: "https://evil.example/", "sec-fetch-site": "cross-site" }), website(PAGES).context);
        expect(await told.plugin.handle(visit("/pricing", { "user-agent": "curl/8.7" }), website(PAGES).context)).not.toBeNull();
        // Said of this website's own pages, it is the visitor's own doing, once there are three of them.
        const here: Record<string, string>[] = [{ origin: "https://shop.acme-store.com" }, { referer: "https://shop.acme-store.com/cart?x=1" }, { referer: "https://SHOP.acme-store.com/" }];
        for (const said of here) {
            const { maze, plugin } = start();
            const site = website(PAGES);
            for (const trick of [TRICK, ...OTHER_TRICKS]) {
                expect(await plugin.handle(visit("/pricing", phone), site.context), JSON.stringify(said)).toBeNull();
                await plugin.handle(visit(trick, { ...phone, ...said }), site.context);
            }
            expect(lastTold(maze), JSON.stringify(said)).toMatchObject({ held: true, visitor: await nameOf(`${OLD}\nbrowser`) });
            expect(await plugin.handle(visit("/pricing", phone), site.context), JSON.stringify(said)).not.toBeNull();
        }
        // A browser's own marks are believed before either: they cannot be written by a page.
        const { plugin } = start();
        const site = website(PAGES);
        for (const trick of [TRICK, ...OTHER_TRICKS]) {
            await plugin.handle(visit(trick, { ...OWN_PAGE, referer: "https://evil.example/" }), site.context);
        }
        expect(await plugin.handle(order(), site.context)).not.toBeNull();
    });
});

describe("a visitor never waits for the maze service", () => {
    const BROWSER = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/131", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };

    /** A plugin that has just started, and a service whose list arrives only when the test says so. */
    function cold(more: Partial<Parameters<typeof createMaze>[0]> = {}) {
        const maze = fakeMaze(pack());
        let arrive: () => void = () => {};
        const arrived = new Promise<void>((resolve) => (arrive = resolve));
        const asked = { times: 0 };
        maze.packResponse = async () => {
            asked.times++;
            await arrived;
            return Response.json(pack());
        };
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, warn: vi.fn(), ...more });
        return { maze, plugin, arrive, asked };
    }

    /** What a request comes to within a moment, or "waiting" when it is still held back. */
    async function soon(answer: Promise<Response | null>): Promise<Response | null | "waiting"> {
        return Promise.race([answer, new Promise<"waiting">((resolve) => setTimeout(() => resolve("waiting"), 40))]);
    }

    it("lets everything a visitor asks for through at once while its list is still on the way", async () => {
        const { maze, plugin, arrive, asked } = cold();
        const site = website(PAGES);
        const kept: Promise<unknown>[] = [];
        const context = { ...site.context, waitUntil: (task: Promise<unknown>) => void kept.push(task) };
        for (const request of [
            visit("/pricing?plan=pro", BROWSER),
            visit("/api/cart", { ...BROWSER, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" }, "POST", "{}"),
            // A program that asks for an ordinary address, and one for an address named like something worth stealing.
            visit("/api/products"),
            visit("/api/admin/export"),
            // An odd thing is not worth a visitor's wait either: an older browser shows one by itself.
            visit("/pricing", { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) Version/15.6 Mobile Safari/604.1" }),
        ]) {
            expect(await soon(plugin.handle(request, context))).toBeNull();
        }
        expect(mazeCalls(maze)).toHaveLength(0);
        expect(asked.times).toBe(1);
        // The list is fetched behind the visitor's back, and the platform is told to let that finish.
        expect(kept.length).toBeGreaterThan(0);

        // Once it is there, everything is as ever.
        arrive();
        await Promise.all(kept);
        expect(await (await plugin.handle(visit("/.env"), site.context))?.text()).toBe("SECRET=fake_123");
        expect((await plugin.handle(visit(TRICK), site.context))?.status).toBe(401);
    });

    it("holds back only what no visitor asks for: the maze's own addresses and a request that shows a sure sign", async () => {
        for (const address of ["/.env", KEYS, TRICK]) {
            const { plugin, arrive } = cold();
            const site = website(PAGES);
            const answer = plugin.handle(visit(address), site.context);
            expect(await soon(answer), address).toBe("waiting");
            arrive();
            expect(await answer, address).not.toBeNull();
        }
    });

    it("lets a visitor through at once when the service cannot be reached, and tries again only later", async () => {
        let clock = Date.now();
        const maze = fakeMaze(pack());
        let asked = 0;
        maze.packResponse = async () => {
            asked++;
            throw new Error("unreachable");
        };
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, hunt: true, fetch: maze.fetch, warn: vi.fn(), now: () => clock });
        const site = website(PAGES);
        expect(await soon(plugin.handle(visit("/pricing", BROWSER), site.context))).toBeNull();
        await new Promise((resolve) => setTimeout(resolve, 0));
        for (let again = 0; again < 20; again++) {
            expect(await soon(plugin.handle(visit(`/pricing?n=${again}`, BROWSER), site.context))).toBeNull();
        }
        expect(asked).toBe(1);
        // One of the maze's own addresses is the website's to answer while there is no list, as it answers a stranger.
        expect((await plugin.handle(visit("/.env"), site.context))?.status).toBe(404);
        clock += 30_001;
        await plugin.handle(visit("/pricing", BROWSER), site.context);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(asked).toBe(2);
    });
});
