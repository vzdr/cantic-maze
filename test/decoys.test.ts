// Addresses that a website's owner gives to the maze (decoys, CANTIC_DECOYS). They know that nothing of theirs is there, so whoever asks for one is caught, and what is there is the maze's to say. An
// owner can make a slip: where the website has a page of its own there, and has none at an address that cannot be, it stays the website's.

import { afterEach, describe, expect, it, vi } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { createMaze, type MazeContext, type MazeOptions, oneLike, type Pack } from "../src/core.js";
import { mazeFirst } from "../src/next.js";
import { answer, ENDPOINT, fakeMaze, mazeCalls, onNode, OTHER_TRICKS, pack, settled, SITE_KEY, shut, visit, warmed } from "./helpers.js";

type Said = Record<string, string>;
const CURL: Said = { "user-agent": "curl/8.7.1" };
const CHROME: Said = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const IN: Said = { cookie: "session=ana" };
/** Whoever signed in at Cloudflare Access, which stands in front of the website: it goes by what they are given there. */
const IN_BY_ACCESS: Said = { cookie: "_ga=1; CF_Authorization=ana" };
const GIVEN = ["/db.sql", "/backup.zip", "/old-admin/", "/config.json"];

interface Way {
    options?: Partial<MazeOptions>;
    list?: Partial<Pack>;
    /** What the website answers a stranger at an address: 200 everywhere, unless it is said. */
    says?: (path: string) => number;
    /** Whether it has nothing for Ana at an address that is on the list. */
    isBare?: boolean;
}

/** A website with something at every address, and more for whoever is signed in. The maze has something at two of those that were given to it. */
function site({ options = {}, list = {}, says = () => 200, isBare = false }: Way = {}) {
    const clock = { at: Date.now() };
    const maze = fakeMaze(pack({ doors: { knows: true }, ...list }));
    const headers: Headers[] = [];
    const itself = maze.fetch;
    maze.fetch = ((input: RequestInfo | URL, init?: RequestInit) => (String(input).endsWith("/v1/pack") && headers.push(new Headers(init?.headers)), itself(input, init))) as typeof fetch;
    maze.mazeResponse = ({ path }) => (path === "/db.sql" ? answer("-- a made-up dump") : path === "/old-admin/" ? answer('<form method="post" action="/old-admin/"><input name="user"></form>', 200, [["content-type", "text/html; charset=utf-8"]]) : Response.json({ pass: true }));
    const warned: string[] = [];
    const cold = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock.at, warn: (said) => warned.push(said), decoys: GIVEN, ...options });
    const plugin = warmed(cold);
    /** What the website is asked beside a visitor's own request, as what, and what it says. */
    const asked: string[] = [];
    const website = (cookie: string | null) => new Response(/(?:session|CF_Authorization)=ana/.test(cookie ?? "") ? "Ana's page" : "sign in first", { headers: { "content-type": "text/html" } });
    const context = (from: string): MazeContext => ({
        clientIp: from,
        answers: true,
        own: async (path) => (asked.push(`own ${path}`), says(path)),
        outside: async (path) => (asked.push(`outside ${path}`), website(null)),
    });
    async function ask(from: string, path: string, said: Said, method = "GET", its = plugin) {
        clock.at += 50;
        const [request, came, its404] = [visit(path, said, method), context(from), isBare && GIVEN.includes(path)];
        // As every way in does it: where the website has nothing the plugin is asked once more.
        const shown = (await its.handle(request, came)) ?? (its404 ? await its.instead(request, came, 404) : null);
        const itself = its404 ? new Response("Not Found", { status: 404 }) : website(request.headers.get("cookie"));
        return { by: shown === null ? "website" : "plugin", text: await (shown ?? itself).text(), headers: shown?.headers };
    }
    const told = () => mazeCalls(maze).map(({ body }) => body ?? {});
    return { ask, asked, cold, told, maze, headers, warned, clock };
}

describe("an address that its owner gave to the maze", () => {
    it("is the maze's, and the website is asked once whether it has something there after all", async () => {
        const { ask, asked, told } = site();
        const { text, by } = await ask("198.51.100.1", "/db.sql", { ...CURL, ...IN });
        expect([by, text]).toEqual(["plugin", "-- a made-up dump"]);
        expect(asked, "and at an address like it that nobody has").toEqual(["own /db.sql", expect.stringMatching(/^own \/[0-9a-f]{10}\.sql$/)]);
        await ask("198.51.100.44", "/db.sql", { ...CURL, ...IN });
        expect(asked).toHaveLength(2);
        expect(told()[0]).toMatchObject({ path: "/db.sql", tripped: ["bait"], lure: false, observe: false });
        expect((await ask("198.51.100.1", "/account", { ...CURL, ...IN })).text, "whoever asked for it is locked out").toBe("sign in first");
        expect((await ask("198.51.100.2", "/account", { ...CURL, ...IN })).text, "nobody else is").toBe("Ana's page");
    });

    it("catches whoever asks also where the maze has nothing to say, and gives them what a stranger gets", async () => {
        const { ask } = site();
        expect((await ask("198.51.100.3", "/backup.zip", { ...CURL, ...IN })).text).toBe("Not Found");
        expect((await ask("198.51.100.3", "/account", { ...CURL, ...IN })).text).toBe("sign in first");
    });

    it("is so however it is asked for, and also before the service has it on its list", async () => {
        for (const [path, method] of [["/db.sql?download=1", "GET"], ["/db.sql", "HEAD"], ["/db.sql", "POST"], ["/db.sql", "PROPFIND"], ["/config.json", "DELETE"]]) {
            const { ask } = site();
            await ask("198.51.100.4", path, CURL, method);
            expect((await ask("198.51.100.4", "/account", { ...CURL, ...IN })).text, `${method} ${path}`).toBe("sign in first");
        }
        // Another address is what it was: one like it, or one below it.
        const { ask } = site();
        for (const path of ["/db.sql.old", "/db.sql/x", "/DB.sql", "/old-admin", "/api/db.sql"]) {
            expect((await ask("198.51.100.5", path, { ...CURL, ...IN })).text, path).toBe("Ana's page");
        }
    });

    it("takes three different ones for somebody in a browser, and says nothing against whom another website sent there", async () => {
        const { ask } = site({ isBare: true });
        const ana = { ...CHROME, ...IN };
        await ask("192.0.2.7", "/db.sql", ana);
        await ask("192.0.2.7", "/backup.zip", ana);
        expect((await ask("192.0.2.7", "/account", ana)).text).toBe("Ana's page");
        await ask("192.0.2.7", "/config.json", ana);
        expect((await ask("192.0.2.7", "/account", ana)).text).toBe("sign in first");
        for (const path of GIVEN) {
            await ask("192.0.2.8", path, { ...ana, "sec-fetch-site": "cross-site", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image" });
        }
        expect((await ask("192.0.2.8", "/account", ana)).text).toBe("Ana's page");
    });

    // A page may look for its settings on every visit, and go on without them. Made up ones could keep it from working.
    it("is the website's own where one of its pages asks for it by itself, however often, and that counts against nobody", async () => {
        const loads: [string, Said][] = [
            ["a script", { "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", accept: "*/*" }],
            ["a script of a sister domain's", { "sec-fetch-site": "same-site", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" }],
            ["one that is loaded", { "sec-fetch-site": "same-origin", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "script" }],
            ["a frame", { "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "iframe" }],
        ];
        for (const [name, how] of loads) {
            const { ask, asked, told, warned } = site();
            const ana = { ...CHROME, ...IN };
            for (let time = 0; time < 5; time++) {
                for (const path of GIVEN) {
                    expect((await ask("192.0.2.50", path, { ...ana, ...how })).text, `${name} at ${path}`).toBe("Ana's page");
                }
            }
            expect([asked, told()], `${name}: nobody is asked or told anything for that`).toEqual([[], []]);
            // Two odd things are two, and no three.
            for (const trick of OTHER_TRICKS.slice(0, 2)) {
                await ask("192.0.2.50", trick, ana);
            }
            expect((await ask("192.0.2.50", "/account", ana)).text, name).toBe("Ana's page");
            // Its owner hears of it once. Of what another domain asks for they do not: that may be anybody's. And of a script only where a page may have one for that.
            const theirs = how["sec-fetch-site"] !== "same-origin" ? [] : how["sec-fetch-dest"] === "empty" ? ["/config.json"] : GIVEN;
            expect(warned, name).toEqual(theirs.map((path) => expect.stringContaining(`a page of your website seems to ask for ${path} by itself, and CANTIC_DECOYS names it`)));
            // Whoever opens it is where they were, and so is a program.
            expect((await ask("192.0.2.53", "/db.sql", CHROME)).text).toBe("-- a made-up dump");
            expect((await ask("198.51.100.50", "/db.sql", CURL)).text).toBe("-- a made-up dump");
            expect((await ask("198.51.100.50", "/account", { ...CURL, ...IN })).text).toBe("sign in first");
        }
        // A browser from before they said what a request is for.
        const { ask, told } = site();
        const old = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1", "accept-language": "en-GB", accept: "*/*", ...IN };
        for (let time = 0; time < 5; time++) {
            expect((await ask("192.0.2.51", "/config.json", old)).text).toBe("Ana's page");
        }
        expect(told()).toEqual([]);
    });

    // On 29 December 2026 a scanner went through the websites of one owner that said all that a browser says: that a script on their own page wanted /config.json, and /docker-compose.yml.
    it("is the maze's all the same where whoever is not signed in says that a script on the page asks for what no page loads", async () => {
        const { ask, told } = site({ options: { decoys: [...GIVEN, "/docker-compose.yml"] } });
        const says = { ...CHROME, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
        expect((await ask("192.0.2.57", "/config.json", says)).text, "its settings a page may look for").toBe("sign in first");
        expect(told()).toEqual([]);
        for (const path of ["/docker-compose.yml", "/db.sql", "/backup.zip"]) {
            await ask("192.0.2.57", path, says);
        }
        expect(told().map(({ path }) => path)).toEqual(["/docker-compose.yml", "/db.sql", "/backup.zip"]);
        expect((await ask("192.0.2.57", "/account", { ...CHROME, ...IN })).text, "three of them are a lock").toBe("sign in first");
        // Whoever reads a comment did nothing: somebody else put the picture there, or the link that is fetched ahead.
        for (const how of [{ "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image" }, { "sec-fetch-mode": "no-cors", "sec-fetch-dest": "empty", "sec-purpose": "prefetch" }] as Said[]) {
            const before = told().length;
            for (const path of ["/docker-compose.yml", "/db.sql", "/backup.zip"]) {
                await ask("192.0.2.58", path, { ...CHROME, ...how });
            }
            expect(told()).toHaveLength(before);
            expect((await ask("192.0.2.58", "/account", { ...CHROME, ...IN })).text).toBe("Ana's page");
        }
    });

    // One list may be for a hundred websites, and many of those say the same to every stranger: at every address the way to the login, or 401, or that there is nothing.
    it("is asked for as whoever is signed in with a browser, before anything is said of it", async () => {
        const ana = { ...CHROME, ...IN };
        for (const status of [302, 401, 404]) {
            const { ask, told } = site({ says: () => status });
            for (let time = 0; time < 3; time++) {
                for (const path of GIVEN) {
                    expect((await ask("192.0.2.54", path, ana)).text, `${path}, and ${status} for every stranger`).toBe("Ana's page");
                }
            }
            expect((await ask("192.0.2.54", "/account", ana)).text, "nobody is held for their own work").toBe("Ana's page");
            expect(told()).toEqual([]);
            // Whoever isn't signed in, and a program with a login that somebody took, are answered by the maze.
            expect((await ask("192.0.2.55", "/db.sql", CHROME)).text, String(status)).toBe("-- a made-up dump");
            expect((await ask("198.51.100.55", "/db.sql", { ...CURL, ...IN })).text, String(status)).toBe("-- a made-up dump");
        }
        // Whoever signed in at Cloudflare Access may have nothing of the website's own.
        const behindAccess = site({ says: () => 302 });
        expect((await behindAccess.ask("192.0.2.54", "/db.sql", { ...CHROME, ...IN_BY_ACCESS })).text).toBe("Ana's page");
        expect(behindAccess.told()).toEqual([]);
        // Where the website has nothing for them either, it is one odd thing, and the website's own answer: with that may come the next login, in the place of the one that they have.
        const bare = site({ isBare: true });
        expect((await bare.ask("192.0.2.54", "/db.sql", ana)).text).toBe("Not Found");
        expect(bare.told()).toMatchObject([{ path: "/db.sql", tripped: ["bait"], observe: true }]);
        expect((await bare.ask("198.51.100.56", "/db.sql", { ...CURL, ...IN })).text, "a program that shows a login gets what the maze has there").toBe("-- a made-up dump");
    });

    // In some companies a server on the way takes out what a browser says of where a request comes from, and Internet Explorer says nothing of it.
    it("is the website's own for a whole office whose browsers say nothing, where pages load such a file", async () => {
        const MODERN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
        for (const agent of [MODERN, "Mozilla/5.0 (Windows NT 10.0; WOW64; Trident/7.0; rv:11.0) like Gecko"]) {
            const { ask, told } = site({ options: { decoys: [...GIVEN, "/api-keys.json", "/credentials.json"] } });
            // Browsers elsewhere say it, so the plugin knows that they do here.
            await ask("192.0.2.1", "/", CHROME);
            const silent = { "user-agent": agent, "accept-language": "en-GB", accept: "*/*", ...IN };
            for (let time = 0; time < 4; time++) {
                expect((await ask("192.0.2.60", "/config.json", silent)).text, agent).toBe("Ana's page");
            }
            expect((await ask("192.0.2.60", "/account", silent)).text, agent).toBe("Ana's page");
            expect(told()).toEqual([]);
        }
        // No page loads a database dump or a list of passwords, and no person's browser is without a language.
        for (const [path, headers] of [["/db.sql", { "user-agent": MODERN, "accept-language": "en-GB", accept: "*/*" }], ["/credentials.json", { "user-agent": MODERN, "accept-language": "en-GB", accept: "*/*" }], ["/config.json", { "user-agent": MODERN, accept: "*/*" }], ["/config.json", CURL]] as [string, Said][]) {
            const { ask } = site({ options: { decoys: [...GIVEN, "/credentials.json"] } });
            await ask("192.0.2.1", "/", CHROME);
            await ask("198.51.100.61", path, headers);
            expect((await ask("198.51.100.61", "/account", { ...headers, ...IN })).text, `${path} ${JSON.stringify(headers)}`).toBe("sign in first");
        }
    });

    it("is waited for by nobody whose page asks for it: only a program that comes for it waits, and whoever opens it", async () => {
        const { ask, maze, cold } = site();
        maze.packResponse = () => new Promise(() => undefined);
        const loads = { ...CHROME, ...IN, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
        const quick = await Promise.race([ask("192.0.2.62", "/config.json", loads, "GET", cold).then(({ text }) => text), new Promise((soon) => setTimeout(() => soon("waits"), 300))]);
        expect(quick).toBe("Ana's page");
    });

    it("holds nobody anew with each page who is held along with a colleague, and gives them nothing made up", async () => {
        const { ask, told, clock } = site({ options: { decoys: [...GIVEN, "/settings.json"] } });
        for (const trick of ["/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", ...OTHER_TRICKS]) {
            await ask("192.0.2.63", trick, CHROME);
        }
        // Somebody beside them with the same browser, who has not signed in yet. Their page looks for its settings, with the time behind it.
        const beside = { ...CHROME, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
        const before = told().length;
        for (let minute = 5; minute < 60; minute += 5) {
            clock.at += 5 * 60_000;
            expect((await ask("192.0.2.63", `/settings.json?t=${minute}`, beside)).text).toBe("sign in first");
        }
        expect(told().slice(before).flatMap(({ tripped }) => tripped as string[])).toEqual([]);
        clock.at += 10 * 60_000;
        expect((await ask("192.0.2.63", "/account", { ...CHROME, ...IN })).text, "the hour is over").toBe("Ana's page");
    });

    it("stays the maze's for whoever is held already, where no page would ask for it", async () => {
        const { ask } = site();
        const eve = { ...CHROME, ...IN };
        for (const trick of ["/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", ...OTHER_TRICKS]) {
            await ask("192.0.2.52", trick, eve);
        }
        expect((await ask("192.0.2.52", "/account", eve)).text).toBe("sign in first");
        expect((await ask("192.0.2.52", "/db.sql", { ...eve, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" })).text).toBe("-- a made-up dump");
    });

    it("stays the website's own where it says something else there than at one like it that cannot be", async () => {
        const isHere = (status: number, nowhere = 404) => (path: string) => (path === "/db.sql" ? status : nowhere);
        // What refuses all that ends in ".sql" says nothing of this one, and neither does a firewall that knows its name.
        const byItsEnding = (path: string) => (path.endsWith(".sql") ? 403 : 404);
        const own = [isHere(200), isHere(302), isHere(200, 410), isHere(401), isHere(405), isHere(400), isHere(200, 403), isHere(200, 302)];
        const mazes = [isHere(404), isHere(410), isHere(403), byItsEnding, isHere(429), isHere(503), isHere(200, 200), isHere(302, 302), isHere(403, 403), isHere(404, 200), isHere(200, 503)];
        for (const [says, isIts] of [...own.map((one) => [one, true]), ...mazes.map((one) => [one, false])] as [(path: string) => number, boolean][]) {
            const { ask, warned } = site({ says });
            const said = `${says("/db.sql")} there and ${says("/nowhere.sql")} elsewhere`;
            for (let time = 0; time < 2; time++) {
                expect((await ask("198.51.100.1", "/db.sql", { ...CURL, ...IN })).text, said).toBe(isIts ? "Ana's page" : "-- a made-up dump");
                expect((await ask("198.51.100.1", "/account", { ...CURL, ...IN })).text, said).toBe(isIts ? "Ana's page" : "sign in first");
            }
            expect(warned, said).toEqual(isIts ? [expect.stringContaining("leaves /db.sql to your website: CANTIC_DECOYS names it, and your website answers there.")] : []);
        }
    });

    it("stays the website's own where only some may see the page there: a browser's staff are not kept out of it", async () => {
        for (const status of [401, 403, 405]) {
            const { ask, warned } = site({ says: (path) => (path === "/old-admin/" ? status : 404) });
            expect((await ask("192.0.2.31", "/old-admin/", { ...CHROME, ...IN })).text, String(status)).toBe("Ana's page");
            // Its owner hears of it with the first one who isn't signed in.
            expect((await ask("192.0.2.32", "/old-admin/", CHROME)).text, String(status)).toBe("sign in first");
            expect(warned).toEqual([expect.stringContaining("leaves /old-admin/ to your website")]);
        }
    });

    it("is compared with one under the same folder and with the same ending", () => {
        expect(["/db.sql", "/old-admin/", "/staff", "/.env", "/.aws/credentials", "/.env.bak", "/logs/app.log", "/backup.tar.gz"].map((path) => oneLike(path, "x"))).toEqual(["/x.sql", "/x/", "/x", "/.x", "/.aws/x", "/.x.bak", "/logs/x.log", "/x.gz"]);
    });

    it("is one where the owner's own code can say more of whoever asks", async () => {
        const visits: [string, Said][] = [["the first of somebody in a browser", CHROME], ["one that another website sent there", { ...CHROME, "sec-fetch-site": "cross-site" }]];
        for (const [said, caught] of [[true, [true, false]], ["always", [true, true]], [false, [false, false]]] as [boolean | "always", boolean[]][]) {
            for (const [at, [name, headers]] of visits.entries()) {
                const { ask, told } = site({ options: { isAttacker: ({ url }) => new URL(url).pathname === "/db.sql" && said } });
                expect((await ask("192.0.2.20", "/db.sql", headers)).text).toBe("-- a made-up dump");
                expect((await ask("192.0.2.20", "/account", { ...CHROME, ...IN })).text, `${name}, ${said}`).toBe(caught[at] ? "sign in first" : "Ana's page");
                expect(told()[0].tripped, `${name}, ${said}`).toEqual(said === false ? ["bait"] : ["bait", "called-out"]);
            }
        }
    });

    it.each([
        ["names them to the plugin", { options: { decoys: GIVEN } }],
        ["has the service alone say which are bait", { options: { decoys: [] }, list: { traps: GIVEN } }],
    ] as [string, Way][])("is so for a Worker that an owner wrote by hand, which answers there by itself, keeps the logins from the plugin, and %s", async (_, way) => {
        const { cold, told, asked } = site(way);
        const [plugin, reached] = [warmed(cold), [] as string[]];
        /** What somebody is shown who is signed in: the plugin sees nothing of that, and the website gets what they sent. */
        async function worker(from: string, path: string, headers = CURL) {
            const context: MazeContext = { clientIp: from, vouched: true, outside: async () => (asked.push(`outside ${path}`), new Response("sign in first")) };
            if (GIVEN.includes(path) && (await plugin.matches(path))) {
                context.own = async (at, search = "") => (at === path && search === "" ? 404 : null);
            }
            const request = visit(path, headers);
            let decision = await plugin.handle(request, context);
            if (decision === null && context.own !== undefined) {
                decision = await plugin.instead(request, context, 404);
            }
            if (decision === null && GIVEN.includes(path)) {
                return "404 of the Worker's";
            }
            return decision === null ? (reached.push(path), "Ana's page") : decision.text();
        }
        for (const [at, path] of GIVEN.entries()) {
            const from = `198.51.100.${20 + at}`;
            const text = await worker(from, path);
            expect(text, path).toBe({ "/db.sql": "-- a made-up dump", "/old-admin/": '<form method="post" action="/old-admin/"><input name="user"></form>' }[path] ?? text);
            expect(text, path).not.toMatch(/Ana|Worker/);
            expect(await worker(from, "/account"), path).toBe("sign in first");
        }
        expect(told().filter(({ tripped }) => (tripped as string[]).includes("bait"))).toHaveLength(GIVEN.length);
        expect(await worker("198.51.100.40", "/account"), "nobody else is held").toBe("Ana's page");
        // What one of its pages asks for by itself gets what that Worker says there, and nobody asks the website for it as a stranger.
        const before = [asked.length, told().length];
        for (let time = 0; time < 5; time++) {
            expect(await worker("192.0.2.41", "/config.json", { ...CHROME, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" })).toBe("404 of the Worker's");
        }
        expect([asked.length, told().length]).toEqual(before);
        expect(reached, "whoever is held gets nothing of the website's with a login").toEqual(["/account"]);
    });

    it("has no form on it that a browser would send, held or not: a colleague of theirs may be held along with them, and has a password of their own", async () => {
        const { ask } = site();
        const { headers } = await ask("192.0.2.9", "/old-admin/", CHROME);
        expect(headers?.get("content-security-policy")).toBe("sandbox; form-action 'none'");
        for (const trick of ["/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", ...OTHER_TRICKS]) {
            await ask("192.0.2.9", trick, CHROME);
        }
        expect((await ask("192.0.2.9", "/old-admin/", CHROME)).headers?.get("content-security-policy")).toBe("sandbox; form-action 'none'");
        // To a program it looks like any page of the website's.
        const other = await site().ask("198.51.100.6", "/old-admin/", CURL);
        expect(other.headers?.get("content-security-policy")).toBeNull();
    });

    it("is waited for by whoever asks for it first, and by nobody else", async () => {
        const { cold, ask, maze } = site();
        const itself = maze.packResponse;
        maze.packResponse = async () => {
            await new Promise((resolve) => setTimeout(resolve, 30));
            return itself();
        };
        const [first, other] = await Promise.all([ask("198.51.100.7", "/db.sql", CURL, "GET", cold), ask("192.0.2.10", "/account", { ...CHROME, ...IN }, "GET", cold)]);
        expect([first.text, other.text]).toEqual(["-- a made-up dump", "Ana's page"]);
    });

    it("is bait as well where the plugin guards by itself, and leaves alone whom nothing is held against", async () => {
        const alone = site({ options: { isByItself: true, hunt: true } });
        await alone.ask("198.51.100.8", "/backup.zip", { ...CURL, ...IN });
        expect((await alone.ask("198.51.100.8", "/account", { ...CURL, ...IN })).text).toBe("sign in first");
        const { ask, told } = site({ options: { scanners: ["198.51.100.77"], never: ["/config.json"] } });
        for (const [from, path] of [["198.51.100.77", "/db.sql"], ["198.51.100.9", "/config.json"]]) {
            expect((await ask(from, path, { ...CURL, ...IN })).text).toBe("Ana's page");
            expect((await ask(from, "/account", { ...CURL, ...IN })).text).toBe("Ana's page");
        }
        expect(told()).toEqual([]);
        const watches = site({ options: { hunt: "watch" }, list: { watch: true } });
        await watches.ask("198.51.100.8", "/backup.zip", { ...CURL, ...IN });
        expect((await watches.ask("198.51.100.8", "/account", { ...CURL, ...IN })).text).toBe("Ana's page");
    });
});

describe("the service", () => {
    it("is told of them with each question for its list, and of nothing where there are none", async () => {
        for (const [decoys, said] of [[GIVEN, "/db.sql,/backup.zip,/old-admin/,/config.json"], [undefined, null], [[], null]] as [string[] | undefined, string | null][]) {
            const { ask, headers } = site({ options: { decoys } });
            await ask("192.0.2.1", "/", CHROME);
            expect(headers[0].get("x-decoy-given")).toBe(said);
        }
    });

    it("hears of none that is no plain address, and its owner of those", async () => {
        const { ask, headers, warned } = site({ options: { decoys: ["db.sql", " /a.sql ", "/a.sql", "/", "//x", "/a/../b", "/a b", "/a?b=1", "https://x.example/a", `/${"x".repeat(300)}`, "/caf%C3%A9"] } });
        await ask("192.0.2.1", "/", CHROME);
        expect(headers[0].get("x-decoy-given")).toBe("/a.sql");
        expect(warned).toEqual([expect.stringMatching(/^Cantic Maze leaves out part of CANTIC_DECOYS: db\.sql, \/, \/\/x/)]);
        const many = site({ options: { decoys: Array.from({ length: 150 }, (_, at) => `/given-${at}`) } });
        await many.ask("192.0.2.1", "/", CHROME);
        expect(many.headers[0].get("x-decoy-given")?.split(",")).toHaveLength(100);
        expect(many.warned[0]).toMatch(/: \/given-100, .*, and 30 more\. .* There can be 100 of them/);
    });

    it("hears of none that every browser and every crawler asks for by itself", async () => {
        const { ask, headers, warned } = site({ options: { decoys: ["/favicon.ico", "/robots.txt", "/sitemap.xml", "/index.html", "/index.php", "/a.sql"] } });
        for (const path of ["/favicon.ico", "/robots.txt", "/index.html"]) {
            await ask("198.51.100.1", path, { ...CURL, ...IN });
        }
        expect((await ask("198.51.100.1", "/account", { ...CURL, ...IN })).text).toBe("Ana's page");
        expect(headers[0].get("x-decoy-given")).toBe("/a.sql");
        expect(warned).toEqual([expect.stringContaining("/favicon.ico, /robots.txt, /sitemap.xml, /index.html, /index.php.")]);
    });

    it("is told of them where they stand in the website's code as one text", async () => {
        const { ask, headers } = site({ options: { decoys: "/a.sql, /b.sql" as unknown as string[], loginCookies: "session" as unknown as string[], tripwires: "/old/" as unknown as string[], never: "/webhooks/" as unknown as string[], scanners: "198.51.100.77" as unknown as string[] } });
        await ask("192.0.2.1", "/", CHROME);
        expect(headers[0].get("x-decoy-given")).toBe("/a.sql,/b.sql");
        await ask("198.51.100.1", "/old/x", { ...CURL });
        expect((await ask("198.51.100.1", "/account", CURL)).by, "the plugin is there").toBe("plugin");
    });
});

describe("an address on the service's list that is the website's own all the same", () => {
    it("has the wrong passwords counted that somebody tries there", async () => {
        const maze = fakeMaze(pack({ doors: { knows: true }, traps: ["/wp-login.php"] }));
        maze.mazeResponse = () => Response.json({ pass: true });
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, warn: vi.fn() }));
        const context: MazeContext = { clientIp: "198.51.100.61", answers: true, own: async () => 200, outside: async () => new Response("sign in first") };
        const by: string[] = [];
        for (let guess = 0; guess < 14; guess++) {
            const request = visit("/wp-login.php", { ...CURL, "content-type": "application/x-www-form-urlencoded" }, "POST", `log=admin&pwd=guess-${guess}`);
            const its = { ...context };
            const shown = await plugin.handle(request, its);
            by.push(shown === null ? "website" : "plugin");
            if (shown === null) {
                await plugin.answered(request, its, 401, [], false, "text/html");
            }
        }
        expect([by[0], by.at(-1)]).toEqual(["website", "plugin"]);
    });
});

describe("the setting for it", () => {
    afterEach(() => vi.unstubAllEnvs());
    const made = () => {
        const maze = fakeMaze(pack({ doors: { knows: true } }));
        maze.mazeResponse = () => answer("-- a made-up dump");
        return maze;
    };

    it("is read in a Cloudflare Worker, on a server of one's own and in Next.js", async () => {
        const origin = vi.fn(() => new Response("the website's"));
        const worker = withMaze({ fetch: made().fetch, warn: vi.fn(), origin });
        const env = { CANTIC_SITE_KEY: SITE_KEY, CANTIC_ENDPOINT: ENDPOINT, CANTIC_DECOYS: "/x.sql, /db.sql" };
        const fromWorker = await worker.fetch(visit("/db.sql", { ...CURL, "cf-connecting-ip": "198.51.100.20" }), env, { waitUntil: () => undefined });
        expect(await fromWorker.text()).toBe("-- a made-up dump");
        expect(origin, "once there, and once where nothing can be").toHaveBeenCalledTimes(2);

        vi.stubEnv("CANTIC_DECOYS", "/db.sql");
        const node = await onNode((_req, res) => res.end("the website's"));
        node.maze.mazeResponse = () => answer("-- a made-up dump");
        expect((await node.ask("/db.sql", CURL)).text).toBe("-- a made-up dump");
        await shut(node.server);

        const next = mazeFirst((_request: Request, _event: unknown) => undefined, undefined, { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: made().fetch, trustProxy: true, warn: vi.fn() });
        const shown = (await next(visit("/db.sql", { ...CURL, "x-forwarded-for": "198.51.100.21" }), { waitUntil: () => undefined })) as Response;
        expect(await shown.text()).toBe("-- a made-up dump");
        await settled();
    });
});
