// What becomes of something that hunts once it is known: it is known again when it comes back as
// somebody else, and nothing of worth gets out to it, even where the website would show it to anyone.

import { describe, expect, it } from "vitest";

import { createMaze, type MazeContext, HOLD_MS, HOLD_PERSON_MS, type Pack, TEST_HEADER } from "../src/core.js";
import { givesAway, isPeoples, isText } from "../src/leaks.js";
import { markMade, markNames, markRead } from "../src/marks.js";
import { ENDPOINT, fakeMaze, ITS_MARK, markOfSite, mazeCalls, OTHER_TRICKS, pack, quiet, sha256, SITE_KEY, visit, warmed, within } from "./helpers.js";

const FIRST = "203.0.113.9";
const LATER = "198.51.100.77";
const SOMEBODY = "192.0.2.44";
const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
const HOME_PAGE = '<!DOCTYPE html><html lang="es"><body><footer><ul><li><a class="link" href="/precios" title="Precios">Precios</a></li><li><a class="link" data-id="7" href="/ayuda">Ayuda</a></li></ul></footer></body></html>';
const CUSTOMERS = '[{"id":1,"name":"Ana","email":"ana.lopez@correo-de-ana.mx"},{"id":2,"name":"Luis","email":"luis@otro-correo.mx"}]';
const PERSON = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };

/** A website with a hole in it: it lists its customers to whoever asks, and left a backup lying about. */
const SITE: Record<string, [type: string, body: string]> = {
    "/": ["text/html; charset=utf-8", HOME_PAGE],
    "/pricing": ["text/html; charset=utf-8", "<h1>Pricing</h1>"],
    "/api/customers": ["application/json", CUSTOMERS],
    "/api/products": ["application/json", '[{"id":1,"name":"Guantes","price":120}]'],
    "/old.zip": ["application/zip", "PK..."],
    "/status": ["text/html", "<pre>Traceback (most recent call last)\n  File \"/srv/app/main.py\", line 3</pre>"],
};
const answers = (pathname: string) => {
    const [type, body] = SITE[pathname] ?? ["text/html", "<h1>No encontrado</h1>"];
    return new Response(body, { status: pathname in SITE ? 200 : 404, headers: { "content-type": type, "set-cookie": "session=new" } });
};

function start(overrides: Partial<Pack> = {}, clock: { at: number } = { at: Date.now() }) {
    const maze = fakeMaze(pack(overrides));
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock.at, ...quiet }));
    const ask = async (from: string, address: string, headers: Record<string, string> = {}, method = "GET") => {
        const context: MazeContext = { clientIp: from, answers: true, own: async (pathname) => answers(pathname).status, outside: async (pathname) => answers(pathname) };
        const shown = await plugin.handle(visit(address, headers, method, method === "GET" ? undefined : "{}"), context);
        const answer = shown ?? answers(address.split("?")[0]);
        return { by: shown === null ? "website" : "plugin", status: answer.status, text: await answer.text(), mark: markIn(shown), cookies: shown?.headers.getSetCookie() ?? [] };
    };
    /** Has somebody hunt, and gives the mark it is given for that: with the next thing it asks for that nobody else does. */
    const hunts = async (from: string, headers: Record<string, string>) => {
        await ask(from, TRICK, headers);
        return (await ask(from, "/pricing?x=1", headers)).mark;
    };
    return { maze, plugin, ask, hunts, clock };
}
/** The mark in an answer, and none of the cookies that are the website's own. */
const markIn = (shown: Response | null, itsMark = ITS_MARK) => shown?.headers.getSetCookie().find((line) => itsMark.test(line))?.split(";")[0] ?? "";
const lastTold = (maze: ReturnType<typeof fakeMaze>) => mazeCalls(maze).at(-1)?.body;

describe("something that hunted, coming back as somebody else", () => {
    it("is known by the mark it was given, from another address and by another name", async () => {
        const { ask, maze } = start();
        const python = { "user-agent": "python-requests/2.32" };
        // No file brings a cookie, and neither does the answer that it is held from.
        expect((await ask(FIRST, "/.env", python)).cookies).toEqual([]);
        const bait = await ask(FIRST, "/pricing?x=1", python);
        expect(bait.cookies).toEqual(["session=new", expect.stringMatching(ITS_MARK)]);

        const back = await ask(LATER, "/pricing?x=1", { "user-agent": "node-fetch/3.3", cookie: `theme=dark; ${bait.mark}` });
        expect([back.by, back.text]).toEqual(["plugin", "<h1>Pricing</h1>"]);
        expect(lastTold(maze)).toMatchObject({ ip: LATER, tripped: ["marked"], held: true });
        // From here on it is held there too, whether or not it goes on showing the mark.
        expect((await ask(LATER, "/pricing?x=1", { "user-agent": "node-fetch/3.3" })).by).toBe("plugin");
        // It has the mark already: it is not given another.
        expect(back.cookies).toEqual(["session=new"]);
        // The mark itself is told to nobody.
        expect(JSON.stringify(mazeCalls(maze))).not.toContain(bait.mark.split("=")[1]);
    });

    it("is known in a real browser as well, which keeps its cookies by itself", async () => {
        const { ask } = start();
        // One thing may be somebody else's doing: nobody is given a mark for it. Three are its own.
        expect((await ask(FIRST, TRICK, PERSON)).mark).toBe("");
        expect((await ask(FIRST, `${TRICK}&n=2`, PERSON)).mark, "the same thing once more").toBe("");
        for (const trick of OTHER_TRICKS) {
            expect((await ask(FIRST, trick, PERSON)).mark).toBe("");
        }
        const { mark } = await ask(FIRST, `${TRICK}&n=4`, PERSON);
        expect(mark).not.toBe("");
        expect((await ask(LATER, "/pricing", { ...PERSON, cookie: mark })).by).toBe("plugin");
        // Whoever has the same browser there, and no mark, is somebody else.
        expect((await ask(LATER, "/pricing", PERSON)).by).toBe("website");
    });

    it("is a person who is known all day, while whoever works beside them with the same browser is free again after an hour", async () => {
        const { ask, clock } = start();
        for (const trick of [TRICK, ...OTHER_TRICKS]) {
            await ask(FIRST, trick, PERSON);
        }
        const { mark } = await ask(FIRST, `${TRICK}&n=4`, PERSON);
        expect(mark).not.toBe("");
        const colleague = { ...PERSON, cookie: "session=a-colleague" };
        expect((await ask(FIRST, "/pricing", colleague)).by, "nothing tells them apart at first").toBe("plugin");
        clock.at += HOLD_PERSON_MS + 1;
        expect((await ask(FIRST, "/pricing", colleague)).by).toBe("website");
        expect((await ask(FIRST, "/pricing", { ...PERSON, cookie: mark })).by).toBe("plugin");
        expect((await ask(FIRST, "/pricing", colleague)).by, "nor are they held for the mark of another").toBe("website");
        clock.at += HOLD_MS;
        expect((await ask(FIRST, "/pricing", { ...PERSON, cookie: mark })).by).toBe("website");
    });

    it("sees every page to the letter as the website has it, with nothing of the plugin's in it", async () => {
        const { ask } = start();
        await ask(FIRST, TRICK, { "user-agent": "curl/8.7" });
        for (const address of ["/", "/?x=1", "/?ref=..%2F..%2F..%2Fetc%2Fpasswd", "/?q=gloves&x='"]) {
            expect((await ask(FIRST, address, { "user-agent": "curl/8.7" })).text, address).toBe(HOME_PAGE);
        }
    });

    it("is held at its first odd step, when a program just like it was hunting a short while ago", async () => {
        const { ask, clock } = start();
        const tool = { "user-agent": "curl/8.7", accept: "*/*" };
        const odd = { "x-custom-ip-authorization": "127.0.0.1" };
        // Without a hunt before it, one odd thing is no more than odd.
        expect((await ask(SOMEBODY, "/pricing", { ...tool, ...odd })).by).toBe("website");
        await ask(FIRST, TRICK, tool);
        // The same program from another address does nothing odd: nothing happens to it.
        for (const address of ["/", "/pricing", "/api/products", "/pricing?x=1"]) {
            expect((await ask(LATER, address, tool)).by, address).toBe("website");
        }
        expect((await ask(LATER, "/pricing", { ...tool, ...odd })).by).toBe("plugin");
        // Another program is another program, and after a while so is this one.
        expect((await ask("192.0.2.50", "/pricing", { "user-agent": "Wget/1.21", ...odd })).by).toBe("website");
        clock.at += 2 * 60 * 60_000 + 1;
        expect((await ask("192.0.2.51", "/pricing", { ...tool, ...odd })).by).toBe("website");
    });

    it("is not held on an address alone: whoever comes to it later is anybody", async () => {
        const { ask } = start();
        await ask(FIRST, TRICK, { "user-agent": "curl/8.7" });
        expect((await ask(FIRST, "/pricing?x=1", { ...PERSON, cookie: "session=a-customer" })).by).toBe("website");
    });
});

describe("the mark", () => {
    it("fades a day after what it was given for, and is not renewed by being shown", async () => {
        const { ask, hunts, clock } = start();
        const mark = await hunts(FIRST, { "user-agent": "curl/8.7" });
        expect(mark).not.toBe("");
        clock.at += HOLD_MS - 60_000;
        expect((await ask(LATER, "/pricing", { "user-agent": "axios/1.7", cookie: mark })).by).toBe("plugin");
        clock.at += 120_000;
        expect((await ask(LATER, "/pricing", { "user-agent": "axios/1.7", cookie: mark })).by, "a day is a day").toBe("website");
        expect((await ask(SOMEBODY, "/pricing", { "user-agent": "axios/1.7", cookie: mark })).by).toBe("website");
    });

    it("is this website's own: none that is made up, or changed, or another website's, is believed", async () => {
        const { ask, hunts, clock } = start();
        const mark = await hunts(FIRST, { "user-agent": "curl/8.7" });
        const [name, value] = mark.split("=");
        const now = Math.floor(clock.at / 1000);
        const changed = `${value[0] === "a" ? "b" : "a"}${value.slice(1)}`;
        const others = [changed, `${now.toString(16)}${"0".repeat(value.length - 8)}`, await markMade("cd_another", now, "somebody"), "", "x".repeat(value.length), value.slice(1)];
        for (const other of others) {
            expect((await ask(SOMEBODY, "/pricing", { "user-agent": "axios/1.7", cookie: `${name}=${other}` })).by, other).toBe("website");
        }
    });

    it("is given to nobody but whoever is held for something it did", async () => {
        const { ask, plugin } = start();
        for (const headers of [PERSON, { "user-agent": "curl/8.7" }] as Record<string, string>[]) {
            expect((await ask(SOMEBODY, "/pricing", headers)).cookies).toEqual([]);
        }
        // The owner's own check.
        const test = await plugin.handle(visit("/.env", { [TEST_HEADER]: await sha256(`cantic-decoy-test:${SITE_KEY}`) }), { clientIp: SOMEBODY });
        expect(test?.headers.getSetCookie()).toEqual([]);
        // Something that was only refused a lot may turn out to be somebody's app.
        const app = start();
        const gated = ["a", "b", "c", "d", "e", "f"].map((name) => `/api/${name}`);
        for (const address of gated) {
            const context: MazeContext = { clientIp: SOMEBODY, answers: true, own: async () => 401, outside: async () => new Response("no", { status: 401 }) };
            const request = visit(address, { "user-agent": "ShopApp/4.2" });
            expect((await app.plugin.handle(request, context))?.headers.getSetCookie() ?? []).toEqual([]);
            await app.plugin.answered(request, context, 401);
        }
        // Nor is anybody while the website only watches.
        const watched = start({ watch: true });
        expect((await watched.ask(FIRST, TRICK, { "user-agent": "curl/8.7" })).by).toBe("website");
        expect((await watched.ask(FIRST, "/.env", { "user-agent": "curl/8.7" })).cookies).toEqual([]);
    });

    it("has a name of its own on every website", async () => {
        const [names, shapes] = [new Set<string>(), new Set<string>()];
        for (let site = 0; site < 40; site++) {
            const maze = fakeMaze();
            const plugin = createMaze({ siteKey: `cd_${site}`, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet });
            const context: MazeContext = { clientIp: FIRST, outside: async (pathname) => answers(pathname) };
            await plugin.handle(visit("/.env"), context);
            const mark = markIn(await plugin.handle(visit("/pricing?x=1"), context), await markOfSite(`cd_${site}`));
            expect(mark).not.toBe("");
            names.add(mark.split("=")[0]);
            shapes.add(String(mark.split("=")[1].length));
        }
        expect(names.size).toBeGreaterThan(30);
        expect(shapes.size).toBeGreaterThan(2);
        expect([...names].join(" ")).not.toMatch(/cantic|plugin|maze|mark|decoy/i);
    });

    it("says nothing to whoever has read this: no two are alike in anything, and the time is not to be seen in it", async () => {
        const now = Math.floor(Date.now() / 1000);
        const begins = new Set<string>();
        for (let site = 0; site < 60; site++) {
            const [one, other, later] = [await markMade(`cd_${site}`, now, "one"), await markMade(`cd_${site}`, now, "other"), await markMade(`cd_${site}`, now + 1, "one")];
            expect(new Set([one, other, later].map((mark) => mark.slice(0, 6))).size, "given in the same second, or a second later").toBe(3);
            expect(one).not.toContain(now.toString(16));
            begins.add(one.slice(0, 2));
            // Only this website can tell when it was.
            expect(await markRead(`cd_${site}`, one)).toBe(now);
            expect(await markRead(`cd_${site + 1}`, one)).toBeNull();
        }
        expect(begins.size).toBeGreaterThan(40);
    });

    it("is never called what a cookie of the website's own is", async () => {
        const [first, second] = await markNames(SITE_KEY);
        const { plugin } = start();
        const context: MazeContext = { clientIp: FIRST, answers: true, own: async (pathname) => answers(pathname).status, outside: async (pathname) => answers(pathname) };
        // The website gives everybody one by the very name.
        await plugin.answered(visit("/pricing", PERSON), { ...context, clientIp: SOMEBODY }, 200, [`${first}=9f86d081884c7d659a2feaa0c55ad015; Path=/; HttpOnly`]);
        await plugin.handle(visit(TRICK, { "user-agent": "curl/8.7" }), context);
        const shown = await plugin.handle(visit("/pricing?x=1", { "user-agent": "curl/8.7" }), context);
        expect(shown?.headers.getSetCookie().map((line) => line.split("=")[0])).toEqual(["session", second]);
    });
});

describe("something on the way that keeps what it must not", () => {
    const PAIR = /^[\w-]+=[\w-]{22,40}$/;
    const customer = (number: number, mark = "") => ({ ...PERSON, "user-agent": `${PERSON["user-agent"]} v${number}`, ...(mark === "" ? {} : { cookie: mark }) });

    it("never gets a mark with a page that anybody asks for", async () => {
        const { ask, clock } = start();
        const python = { "user-agent": "python-requests/2.32" };
        await ask(FIRST, "/.env", python);
        // Nor with one that there is something else at for anybody but it.
        expect(await ask(FIRST, "/api/customers", python)).toMatchObject({ by: "plugin", status: 401, cookies: [] });
        for (const address of ["/pricing", "/", "/api/products?page=2", "/nothing-here"]) {
            const page = await ask(FIRST, address, python);
            expect([page.by, page.cookies], address).toEqual(["plugin", ["session=new"]]);
        }
        // What an API says never does, whatever is asked of it: hardly any brings a cookie.
        for (const [address, method] of [["/api/products?x=1", "GET"], ["/api/products", "POST"]]) {
            expect((await ask(FIRST, address, python, method)).mark, address).toBe("");
        }
        // A page that nobody else asks for may carry it. Once in a while is enough.
        const { mark } = await ask(FIRST, "/pricing?x=1", python);
        expect(mark).toMatch(PAIR);
        expect((await ask(FIRST, "/pricing?x=2", python)).mark).toBe("");
        clock.at += 10 * 60_000;
        expect((await ask(FIRST, "/pricing?x=2", python)).mark).toBe(mark);
    });

    it("is told not to in the one word nginx always goes by, where there may be an nginx", async () => {
        const { plugin, maze } = start();
        const context = (clientIp: string): MazeContext => ({ clientIp, answers: true, own: async (pathname) => answers(pathname).status, outside: async (pathname) => answers(pathname) });
        const word = async (address: string, headers: Record<string, string>) => {
            const answer = await plugin.handle(visit(address, { "user-agent": "python-requests/2.32", ...headers }), context(FIRST));
            return answer === null ? "the website's own" : answer.headers.get("x-accel-expires");
        };
        for (const address of ["/.env", "/pricing?x=1", "/api/customers"]) {
            expect(await word(address, { "x-forwarded-for": FIRST }), address).toBe("0");
            expect(await word(address, { "x-real-ip": FIRST }), address).toBe("0");
            expect(await word(address, {}), address).toBeNull();
            expect(await word(address, { "x-forwarded-for": FIRST, "x-vercel-id": "fra1::x" }), address).toBeNull();
        }
        // What anybody else would get as well may be kept as ever.
        expect(await word("/pricing", { "x-forwarded-for": FIRST })).toBeNull();
        expect((await plugin.handle(visit("/pricing", { ...PERSON, "x-forwarded-for": SOMEBODY }), context(SOMEBODY))) === null).toBe(true);
        expect(mazeCalls(maze).length).toBeGreaterThan(0);
        // The service looks whether something in front goes by the word: it takes it out then. Where it came through, it is not said again.
        for (const [accel, said] of [["taken", "0"], ["seen", null]] as const) {
            const known = start({ accel });
            const answer = await known.plugin.handle(visit("/.env", { "x-forwarded-for": FIRST }), context(FIRST));
            expect(answer?.headers.get("x-accel-expires"), accel).toBe(said);
        }
    });

    it("makes a mark worth nothing once it hands it to everybody, and everybody is let go", async () => {
        const clock = { at: Date.now() };
        const maze = fakeMaze(pack());
        const warnings: string[] = [];
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock.at, warn: (text) => warnings.push(text) }));
        const ask = async (from: string, address: string, headers: Record<string, string>) => {
            const shown = await plugin.handle(visit(address, headers), { clientIp: from, answers: true, own: async (pathname) => answers(pathname).status, outside: async (pathname) => answers(pathname) });
            return { by: shown === null ? "website" : "plugin", mark: markIn(shown) };
        };
        await ask(FIRST, "/.env", { "user-agent": "python-requests/2.32" });
        const { mark } = await ask(FIRST, "/pricing?x=1", { "user-agent": "python-requests/2.32" });
        expect(mark).toMatch(PAIR);
        // It comes back as programs from five places: that is what the mark is for.
        for (let place = 1; place <= 5; place++) {
            expect((await ask(`192.0.2.${place}`, "/pricing", { "user-agent": `tool/${place}`, cookie: mark })).by).toBe("plugin");
        }
        const shut: string[] = [];
        for (let number = 1; number <= 9; number++) {
            clock.at += 5_000;
            shut.push((await ask(`198.51.100.${number}`, "/pricing", customer(number, mark))).by === "plugin" ? "x" : ".");
        }
        expect(shut.join("")).toBe("xxx......");
        for (const number of [1, 2, 3]) {
            expect((await ask(`198.51.100.${number}`, "/pricing", customer(number, mark))).by, `customer ${number}`).toBe("website");
        }
        expect(warnings.filter((text) => text.includes("gives nobody a mark for a day"))).toHaveLength(1);

        // Something that hunts is held as ever. It gets no mark for a day.
        const hunter = { "user-agent": "scrapy/2.13" };
        expect(await ask(SOMEBODY, "/.env", hunter)).toEqual({ by: "plugin", mark: "" });
        expect(await ask(SOMEBODY, "/pricing?x=1", hunter)).toEqual({ by: "plugin", mark: "" });
        clock.at += HOLD_MS + 1_000;
        await ask(LATER, "/.env", hunter);
        expect((await ask(LATER, "/pricing?x=1", hunter)).mark).toMatch(PAIR);
    });
});

describe("what a held visitor never gets, wherever the website leaves it lying", () => {
    it("is told what the website says of an address that is not there", async () => {
        const { ask } = start();
        await ask(FIRST, TRICK, { "user-agent": "curl/8.7" });
        for (const address of ["/old.zip", "/status"]) {
            const got = await ask(FIRST, address, { "user-agent": "curl/8.7" });
            expect([got.by, got.status, got.text], address).toEqual(["plugin", 404, "<h1>No encontrado</h1>"]);
        }
        // Of people's details under the API it is told to sign in first, as everybody is where those are kept from them.
        for (const address of ["/api/customers", "/api/customers?page=2"]) {
            const got = await ask(FIRST, address, { "user-agent": "curl/8.7" });
            expect([got.by, got.status, got.text], address).toEqual(["plugin", 401, '{"error":"Unauthorized"}']);
        }
        // What belongs to nobody it is shown as before: nothing about the website looks any different.
        expect((await ask(FIRST, "/api/products", { "user-agent": "curl/8.7" })).text).toBe(SITE["/api/products"][1]);
        // Everybody else is answered by the website, holes and all: this looks at nobody else's answers.
        expect(await ask(SOMEBODY, "/api/customers", PERSON)).toMatchObject({ by: "website", text: CUSTOMERS });
        expect(await ask(SOMEBODY, "/api/customers", { "user-agent": "okhttp/4.12" })).toMatchObject({ by: "website", text: CUSTOMERS });
    });

    it.each([
        ["a list of customers", "/api/users", "application/json", CUSTOMERS],
        ["one customer", "/api/users/7", "application/json; charset=utf-8", '{"name":"Ana","mobile":"5512345678"}'],
        ["a password in data", "/api/config", "application/json", '{"smtp":{"smtp_password":"hunter2"}}'],
        ["a settings file", "/config.txt", "text/plain", "APP=1\nDB_PASSWORD=hunter22\n"],
        ["a private key", "/id", "text/plain", "-----BEGIN RSA PRIVATE KEY-----\nabc"],
        ["a connection string", "/x", "text/plain", "url postgres://app:secret@10.0.0.5/shop"],
        ["the inside of a Python error", "/x", "text/html", "<pre>Traceback (most recent call last)"],
        ["the inside of a Node error", "/x", "text/html", "Error: no\n    at Object.run (/srv/app/server.js:10:5)"],
        ["the inside of a PHP error", "/x", "text/html; charset=UTF-8", "<b>Fatal error</b>: Uncaught Error: no in <b>/var/www/html/index.php</b> on line <b>12</b>"],
        ["a database's complaint", "/x", "text/html", "You have an error in your SQL syntax; check the manual"],
        ["a database's complaint in data", "/api/x", "application/json", '{"error":"relation \\"customers\\" does not exist"}'],
        ["what a database was asked", "/api/x", "application/json", '{"message":"failed","query":"select * from customers where id = $1"}'],
        ["the complaint of what asks a database", "/api/x", "application/json", '{"name":"PrismaClientKnownRequestError","code":"P2025"}'],
        ["where somebody lives", "/api/x", "application/json", '{"for":"Ana","delivery_address":"3 Mill Lane, Leeds"}'],
        ["a folder laid open", "/files/", "text/html", "<html><head><title>Index of /files</title>"],
        ["a page with a list of people", "/team", "text/html", "ab1@a.mx ab2@b.mx ab3@c.mx ab4@d.mx ab5@e.mx"],
        ["a database dump", "/x", "text/plain", "CREATE TABLE users (id int);\nINSERT INTO users VALUES (1);"],
        ["an archive", "/x", "application/zip", ""],
        ["a table to keep", "/x", "text/csv; charset=utf-8", "a,b"],
        ["a file by its name", "/backup/site.sql", "text/html", "x"],
        ["a map of a script", "/app.js.map", "application/json", "{}"],
        ["a document that may be anybody's", "/invoices/1041", "application/pdf", ""],
    ])("holds back %s", (_, address, type, text) => {
        expect(givesAway(address, type, text, "shop.acme-store.com")).toBe(true);
    });

    it.each([
        ["a page of the shop", "/", "text/html; charset=utf-8", HOME_PAGE],
        ["a contact page", "/contact", "text/html", "Write to hello@acme-store.com, press@mail.acme-store.com or our agency, team@agency.mx"],
        ["the products", "/api/products", "application/json", '[{"name":"Gloves","price":120,"image":"/img/a@2x.png"}]'],
        ["a sign-in form", "/login", "text/html", '<input type="password" name="password">'],
        ["what a website says to every crawler", "/robots.txt", "text/plain", "User-agent: *\nDisallow: /cart"],
        ["a map of the website", "/sitemap.xml", "application/xml", "<urlset>a1@x.mx a2@x.mx a3@x.mx</urlset>"],
        ["the news", "/blog/feed/", "application/rss+xml", "<author>ana@paper.mx (Ana)</author>"],
        ["what a phone needs to keep the website", "/site.webmanifest", "application/manifest+json", '{"name":"Shop"}'],
        ["an empty field", "/api/form", "application/json", '{"password":"","phone":null}'],
        ["a refusal", "/api/orders", "application/json", '{"error":"Sign in first.","token":null}'],
        ["a picture", "/x", "image/png", ""],
        ["where the shop itself is", "/api/shops", "application/json", '[{"name":"Shop Leeds","address":"3 Mill Lane, Leeds"}]'],
        ["a page about databases", "/blog/sql", "text/html", "<p>Relations and tables: when a query does not find a column, look at its name.</p>"],
    ])("lets %s through", (_, address, type, text) => {
        expect(givesAway(address, type, text, "shop.acme-store.com")).toBe(false);
    });

    it("is told nothing of people wherever they are listed, and is shown what only sounds like it", () => {
        const [people, record] = [JSON.stringify([{ id: 1, name: "Ana", town: "Leeds" }, { id: 2, name: "Ben", town: "York" }]), ""];
        for (const address of ["/api/customers", "/api/customer-list", "/api/export-customers", "/api/getAllUsers", "/api/v1/userList", "/api/crm/contacts", "/api/orders/search", "/api/order_details", "/data/clientes.json"]) {
            expect(isPeoples(address, true, record, "application/json", people), address).toBe(true);
        }
        for (const address of ["/api/user-agents", "/api/client-config", "/api/order-status", "/api/products", "/api/membership-levels", "/api/staffing", "/api/contact", "/api/borders", "/api/peoples-choice"]) {
            expect(isPeoples(address, true, record, "application/json", people), address).toBe(false);
        }
    });

    it("is read to its end: a page that gives something away far down ends before that", async () => {
        const [line, people] = ["<p>an ordinary line of a very long page</p>\n", Array.from({ length: 9 }, (_, number) => `person${number}@mail${number}.net `).join("")];
        const pages: Record<string, [body: string, shown: boolean]> = {
            "/long": [line.repeat(60_000), true],
            "/people-at-the-end": [line.repeat(60_000) + people + line, false],
            // Across the place where one stretch ends and the next begins.
            "/people-in-between": ["x".repeat(512 * 1024 - 80) + people + line.repeat(20_000), false],
        };
        // As a server sends it: a little at a time.
        const inPieces = (body: string) => {
            const bytes = new TextEncoder().encode(body);
            let at = 0;
            return new ReadableStream<Uint8Array>({ pull: (stream) => (at < bytes.length ? stream.enqueue(bytes.slice(at, (at += 16_384))) : stream.close()) });
        };
        const { plugin } = start();
        const context: MazeContext = { clientIp: FIRST, answers: true, outside: async (pathname) => new Response(inPieces(pages[pathname]?.[0] ?? "<h1>No</h1>"), { status: pathname in pages ? 200 : 404, headers: { "content-type": "text/html" } }) };
        await plugin.handle(visit(TRICK), context);
        for (const [address, [body, whole]] of Object.entries(pages)) {
            const text = (await (await plugin.handle(visit(address), context))?.text()) ?? "";
            expect(text === body, address).toBe(whole);
            // As many as may stand on any page, and no more.
            expect((text.match(/person\d@mail\d\.net/g) ?? []).length, address).toBeLessThan(5);
        }
    });

    it("does not go out where a server in front is told to hand out a file nobody has read", async () => {
        const { plugin } = start();
        const context: MazeContext = { clientIp: FIRST, answers: true, outside: async (pathname) => (pathname === "/logo" ? new Response("", { headers: { "x-accel-redirect": "/kept/logo.png", "content-type": "image/png" } }) : pathname === "/export" ? new Response("", { headers: { "x-accel-redirect": "/kept/customers", "content-type": "text/plain" } }) : new Response("no such page", { status: 404 })) };
        await plugin.handle(visit(TRICK), context);
        const kept = await plugin.handle(visit("/export"), context);
        expect([kept?.status, kept?.headers.get("x-accel-redirect"), await kept?.text()]).toEqual([404, null, "no such page"]);
        expect((await plugin.handle(visit("/logo"), context))?.headers.get("x-accel-redirect")).toBe("/kept/logo.png");
    });

    it("takes no time to look through, whatever an answer is made of", () => {
        const size = 512 * 1024;
        const nasty = ["a", "@", "a@", "\n", "\n ", "<a ", '"a_', '"password', "A", "A_", "at (", "CREATE TABLE ", "postgres://a:", "Fatal error ", "\\", " ", "x.y@z."];
        for (const piece of nasty) {
            const text = piece.repeat(Math.ceil(size / piece.length)).slice(0, size);
            const takes = () => {
                const started = performance.now();
                givesAway("/x", "application/json", text, "shop.acme-store.com");
                givesAway("/x", "text/html", text, "shop.acme-store.com");
                return performance.now() - started;
            };
            // The quickest of three: this machine may be busy with something else.
            expect(Math.min(takes(), takes(), takes()), JSON.stringify(piece)).toBeLessThan(within(250));
        }
    });

    it("knows which answers are text", () => {
        expect(["text/html", "text/x-component", "application/json", "application/ld+json", "application/xhtml+xml"].every(isText)).toBe(true);
        expect(["image/png", "application/zip", "", "font/woff2", "video/mp4"].some(isText)).toBe(false);
    });
});
