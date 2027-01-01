import { createHash } from "node:crypto";
import { createServer, get, request as httpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import {
    answerHeader,
    areaMark,
    ASK_HEADER,
    BODY_LIMIT,
    carriesCookie,
    createMaze,
    type MazeContext,
    entranceMark,
    firstForwarded,
    forwardedHeaders,
    huntSetting,
    listed,
    markPiece,
    proxiesInFront,
    reachedFrom,
    visitorBehind,
    type Pack,
    TEST_HEADER,
    VERSION,
    weekOf,
    withRules,
} from "../src/core.js";
import { INNER_HEADER, innerTokenAt, isInnerToken, outsideAnswer, ownAddress, ownStatus, readOwnRobots, sentAnswer } from "../src/inner.js";
import { mazeFirst, mazeProxy, mazeTunnels, middleware, proxy, tunnels } from "../src/next.js";
import { mazeNode } from "../src/node.js";
import { leftBehind } from "../src/page.js";

import { ADMIN, ALL_ENTRANCES, answer, AREA_MARK, BACKUP, BAIT, checkAddress, ENDPOINT, fakeMaze, type FakeMaze, HIDDEN, inTime, ITS_MARK, KEYS, MARK_A, mazeCalls, pack, quiet, settled, sha256, SITE_KEY, STAGING, visit, warmed, WEEK, WITH_ENTRANCES, within } from "./helpers.js";

/** What a person's browser says when it goes somewhere. */
const PERSONS = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
/** Somebody's request to a website that has nothing at the address. */
const NOTHING_THERE: MazeContext = { clientIp: "203.0.113.9", own: async () => 404, outside: async () => new Response("the site's own not found", { status: 404, headers: { "content-type": "text/html" } }) };

describe("the plugin's core", () => {
    it("does nothing at all without a site key, and is no reason for a website not to start", async () => {
        const said: string[] = [];
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: "  ", endpoint: ENDPOINT, fetch: maze.fetch, warn: (message) => said.push(message) });
        expect(said).toEqual(["Cantic Maze does nothing here: CANTIC_SITE_KEY is not set where this website runs."]);
        expect(await plugin.handle(visit("/.env"), NOTHING_THERE)).toBeNull();
        expect([await plugin.matches("/.env"), await plugin.inside("/.env"), await plugin.hasRobotsEntrances(), await plugin.tunnelsHtml({ waits: true }), await plugin.isInner(new Headers({ [INNER_HEADER]: "" }))]).toEqual([false, false, false, "", false]);
        expect(await plugin.robots("User-agent: *\n")).toBe("User-agent: *\n");
        expect([await plugin.answered(visit("/x"), NOTHING_THERE, 404), plugin.passedBy("/login", "somebody"), maze.calls]).toEqual([undefined, undefined, []]);
    });

    it("knows its own questions again after the clock was set back", async () => {
        let clock = Date.now();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fakeMaze().fetch, now: () => clock, ...quiet });
        const isKnown = async () => plugin.isInner(new Headers({ [INNER_HEADER]: await plugin.innerToken() }));
        expect(await isKnown()).toBe(true);
        for (const minutes of [-60, 24 * 60, -5, 0]) {
            clock += minutes * 60_000;
            expect(await isKnown(), String(minutes)).toBe(true);
        }
    });

    it("answers the installation check itself, before it has ever reached the maze service", async () => {
        const maze = fakeMaze();
        // A service that never answers: the check does not wait for it.
        maze.packResponse = () => new Promise(() => {});
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet });
        const check = await checkAddress(SITE_KEY);

        const response = await plugin.handle(visit(check.path));
        expect(response?.status).toBe(200);
        expect(await response?.text()).toBe(check.text);
        expect(response?.headers.get("cache-control")).toBe("no-store");
        expect(maze.calls.map((call) => call.path).filter((path) => path !== "/v1/pack")).toEqual([]);

        expect(await plugin.handle(visit(check.path, {}, "POST"))).toBeNull();
        const other = await checkAddress("cd_other-key");
        expect(await plugin.handle(visit(other.path))).toBeNull();
    });

    it("lets a real visitor's request through and sends nothing about it anywhere", async () => {
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, kind: "next" });

        expect(await plugin.handle(visit("/pricing", { cookie: "session=abc" }), { clientIp: "198.51.100.7" })).toBeNull();
        expect(await plugin.handle(visit("/", {}, "POST", "card=4111"), { clientIp: "198.51.100.7" })).toBeNull();
        expect(await plugin.handle(visit("/api/ops"), { clientIp: "198.51.100.7" })).toBeNull();
        expect(maze.calls.map((call) => call.path)).toEqual(["/v1/pack"]);
        expect(maze.calls[0].auth).toBe(`Bearer ${SITE_KEY}`);
        expect(maze.calls[0].client).toBe(`${VERSION} next`);
    });

    it("answers a maze address with what the maze returns, dressed in the site's own headers", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => answer("SECRET=fake_123", 200, [["content-type", "text/plain; charset=utf-8"], ["cache-control", "no-store"], ["x-frame-options", "SAMEORIGIN"]]);
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });

        const response = await plugin.handle(visit("/.env?x=1", { cookie: "session=the-real-site's", accept: "*/*" }), { clientIp: "203.0.113.9" });
        expect(response?.status).toBe(200);
        expect(await response?.text()).toBe("SECRET=fake_123");
        expect(response?.headers.get("content-type")).toBe("text/plain; charset=utf-8");
        expect(response?.headers.get("x-powered-by")).toBe("Express");
        expect(response?.headers.get("x-frame-options")).toBe("SAMEORIGIN");
        // A plain file is left as any website would send it: without a cookie, too.
        expect(response?.headers.get("set-cookie")).toBeNull();
        expect(response?.headers.get("content-security-policy")).toBeNull();
        // A single address is handed over as a server's log would hold it: no query, no body.
        expect(mazeCalls(maze)[0].body).toEqual({
            method: "GET",
            path: "/.env",
            query: "",
            ip: "203.0.113.9",
            userAgent: "agent/1.0",
            headers: { accept: "*/*" },
            bodyBase64: "",
            observe: false,
            ...BAIT,
        });
    });

    it("hands over everything under the hidden area, with the keys and the body the intruder sent", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => answer('{"access_token":"fake"}', 200, [["content-type", "application/json"]]);
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });

        const response = await plugin.handle(
            visit(`${HIDDEN}auth/token`, { authorization: "Bearer stolen", "content-type": "application/json", cookie: "a=b" }, "POST", '{"password":"stolen"}'),
            { clientIp: "203.0.113.9" },
        );
        expect(await response?.json()).toEqual({ access_token: "fake" });
        const sent = mazeCalls(maze)[0].body;
        expect(sent).toMatchObject({ method: "POST", path: `${HIDDEN}auth/token`, bodyBase64: btoa('{"password":"stolen"}') });
        expect(sent?.headers).toMatchObject({ authorization: "Bearer stolen", "content-type": "application/json" });
        expect(sent?.headers).not.toHaveProperty("cookie");
        expect(await plugin.matches(`${HIDDEN}anything/at/all`)).toBe(true);
        expect(await plugin.matches(HIDDEN.slice(0, -1))).toBe(false);
        expect(await plugin.matches("/pricing")).toBe(false);
        expect(await plugin.inside(`${HIDDEN}anything/at/all`)).toBe(true);
        expect(await plugin.inside("/.env")).toBe(false);
        expect(await plugin.inside(ADMIN)).toBe(false);
    });

    it("lets the site answer when the maze has nothing at that address, as it answers any stranger", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        for (const address of [`${HIDDEN}no-such-room`, "/xmlrpc.php"]) {
            const said = await plugin.handle(visit(address), NOTHING_THERE);
            expect([said?.status, await said?.text()], address).toEqual([404, "the site's own not found"]);
        }
        // What this machine asks itself is judged by nobody.
        expect(await plugin.handle(visit("/.env"), { ...NOTHING_THERE, clientIp: "127.0.0.1" })).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(3);
    });

    it("leaves a body that is too large out, and still hands the request over", async () => {
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        await plugin.handle(visit(`${HIDDEN}upload`, {}, "POST", "a".repeat(BODY_LIMIT + 1)), { clientIp: "203.0.113.9" });
        expect(mazeCalls(maze)[0].body?.bodyBase64).toBe("");
        await plugin.handle(visit(`${HIDDEN}upload`, {}, "POST", "ignored"), { clientIp: "203.0.113.9", body: new TextEncoder().encode("given by the adapter") });
        expect(mazeCalls(maze)[1].body?.bodyBase64).toBe(btoa("given by the adapter"));
    });

    it("in watch mode reports what walks in but changes nothing for anyone", async () => {
        const maze = fakeMaze(pack({ mode: "watch" }));
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });

        expect(await plugin.handle(visit("/.env"), { clientIp: "203.0.113.9" })).toBeNull();
        expect(mazeCalls(maze)[0].body).toMatchObject({ path: "/.env", observe: true });
        expect(await plugin.handle(visit("/pricing"), { clientIp: "203.0.113.9" })).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(1);
    });

    it("in watch mode does not make the site's answer wait when the platform can finish the report later", async () => {
        const maze = fakeMaze(pack({ mode: "watch" }));
        let release: () => void = () => undefined;
        maze.mazeResponse = () => new Promise<Response>((resolve) => (release = () => resolve(Response.json({ pass: true }))));
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const later: Promise<unknown>[] = [];

        expect(await plugin.handle(visit("/.env"), { clientIp: "203.0.113.9", waitUntil: (task) => later.push(task) })).toBeNull();
        // The list that was fetched for it, and the report.
        expect(later).toHaveLength(2);
        release();
        await Promise.all(later);
        expect(mazeCalls(maze)).toHaveLength(1);
    });

    it("shows the owner's own test intruder the maze even while the site only watches", async () => {
        const maze = fakeMaze(pack({ mode: "watch" }));
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const token = await sha256(`cantic-decoy-test:${SITE_KEY}`);

        const response = await plugin.handle(visit("/.env", { [TEST_HEADER]: token }), { clientIp: "203.0.113.9" });
        expect(await response?.text()).toBe("SECRET=fake_123");
        expect(mazeCalls(maze)[0].body).toMatchObject({ observe: false });
        expect((mazeCalls(maze)[0].body?.headers as Record<string, string>)[TEST_HEADER]).toBe(token);

        expect(await plugin.handle(visit("/.env", { [TEST_HEADER]: "guessed" }), { clientIp: "203.0.113.9" })).toBeNull();
        expect(await plugin.handle(visit("/.env", { [TEST_HEADER]: await sha256("cantic-decoy-test:cd_other") }), { clientIp: "203.0.113.9" })).toBeNull();
    });

    it("answers a HEAD request to an entrance without a body", async () => {
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const response = await plugin.handle(visit("/.env", {}, "HEAD"), { clientIp: "203.0.113.9" });
        expect(response?.status).toBe(200);
        expect(await response?.text()).toBe("");
    });

    it("keeps several values of one header from the maze, and survives odd answers", async () => {
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        maze.mazeResponse = () => answer("x", 401, [["www-authenticate", "Bearer"], ["www-authenticate", "Basic"], ["bad name", "v"], ["x-request-id", "1"]]);
        const response = await plugin.handle(visit("/.env"), { clientIp: "203.0.113.9" });
        expect(response?.status).toBe(401);
        expect(response?.headers.get("www-authenticate")).toBe("Bearer, Basic");
        expect(response?.headers.get("x-request-id")).toBe("1");

        maze.mazeResponse = () => Response.json({ pass: false, status: 999, bodyBase64: "***not base64***" });
        const odd = await plugin.handle(visit("/.env"), { clientIp: "203.0.113.9" });
        expect(odd?.status).toBe(200);
        expect(await odd?.text()).toBe("");
    });

    it.each([
        ["is down", () => Promise.reject(new Error("connect refused"))],
        ["answers with an error", () => new Response("oops", { status: 500 })],
        ["answers with something that is not JSON", () => new Response("<html>", { status: 200 })],
        ["answers without saying what to do", () => Response.json({})],
    ])("leaves it to the website when the maze service %s", async (_name, mazeResponse) => {
        const maze = fakeMaze();
        maze.mazeResponse = mazeResponse as FakeMaze["mazeResponse"];
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const said = await plugin.handle(visit("/.env"), NOTHING_THERE);
        expect([said?.status, await said?.text()]).toEqual([404, "the site's own not found"]);
        // Everybody else's request goes on as it came.
        expect(await plugin.handle(visit("/pricing?plan=pro", { cookie: "session=1" }), { ...NOTHING_THERE, clientIp: "198.51.100.7" })).toBeNull();
    });

    it("goes on without a maze, and says why once, while the service gives no list of entrances", async () => {
        const maze = fakeMaze();
        const warnings: string[] = [];
        let clock = 1_000_000;
        maze.packResponse = () => Response.json({ error: "Create a free account to keep this website protected." }, { status: 403 });
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, hunt: true, fetch: maze.fetch, now: () => clock, warn: (message) => warnings.push(message) });

        const hunter = { ...NOTHING_THERE, clientIp: "203.0.113.9" };
        // There is nothing of the maze's to say. Whoever asks for that is known by it all the same, and shut out from then on.
        expect((await plugin.handle(visit("/.env"), hunter))?.status).toBe(404);
        expect(await (await plugin.handle(visit("/pricing?plan=pro"), hunter))?.text()).toBe("the site's own not found");
        expect(await plugin.handle(visit("/pricing?plan=pro"), { ...NOTHING_THERE, clientIp: "198.51.100.7" })).toBeNull();
        expect(maze.calls).toHaveLength(1);
        clock += 31_000;
        await plugin.handle(visit("/.env"), hunter);
        await settled();
        expect(maze.calls).toHaveLength(2);
        expect(warnings).toEqual(["Cantic Maze goes on without news from the maze service: Create a free account to keep this website protected.. What hunts your website is shut out all the same."]);

        maze.packResponse = () => Promise.reject(new Error("offline"));
        clock += 31_000;
        await plugin.handle(visit("/.env"), hunter);
        await settled();
        expect(warnings.at(-1)).toContain("could not be reached");
    });

    it("says nothing of a first try that fails, which is over at the next, but of a wrong key at once", async () => {
        const warnings: string[] = [];
        let clock = Date.now();
        const start = (response: () => Response) => {
            const maze = fakeMaze();
            maze.packResponse = response;
            const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock, warn: (message) => warnings.push(message) });
            return { maze, plugin };
        };
        const early = start(() => Response.json({ error: "The plugin was not found on https://shop.example. Install it there, then try again." }, { status: 409 }));
        await early.plugin.handle(visit("/.env"));
        await settled();
        early.maze.packResponse = () => Response.json(pack());
        clock += 31_000;
        await early.plugin.handle(visit("/.env"));
        await settled();
        expect(warnings).toEqual([]);
        const wrongKey = start(() => Response.json({ error: "unknown site key" }, { status: 401 }));
        await wrongKey.plugin.handle(visit("/.env"));
        await settled();
        expect(warnings).toEqual(["Cantic Maze is letting everything through: unknown site key"]);
    });

    it("asks again soon after the first failures and then rests, and says nothing of what is over by then", async () => {
        const maze = fakeMaze();
        const warnings: string[] = [];
        let clock = Date.now();
        const began = clock;
        const asked: number[] = [];
        // Right after a website's start the service has not seen the plugin there yet.
        const refused = () => (asked.push((clock - began) / 1000), Response.json({ error: "The plugin was not found on https://shop.example. Install it there, then try again." }, { status: 409 }));
        maze.packResponse = refused;
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, hunt: true, fetch: maze.fetch, now: () => clock, warn: (message) => warnings.push(message) });
        const until = async (second: number) => {
            for (; clock < began + second * 1000; clock += 500) {
                await plugin.handle(visit("/pricing"), NOTHING_THERE);
                await settled();
            }
        };
        await until(29);
        expect(asked).toEqual([0, 2, 6, 14]);
        expect(warnings).toEqual([]);
        await until(100);
        expect(asked).toEqual([0, 2, 6, 14, 30, 60, 90]);
        expect(warnings).toEqual(["Cantic Maze goes on without news from the maze service: The plugin was not found on https://shop.example. Install it there, then try again.. What hunts your website is shut out all the same."]);
        // Once it had its list, it begins anew.
        maze.packResponse = () => Response.json(pack({ ttlSeconds: 10 }));
        await until(121);
        maze.packResponse = refused;
        asked.length = 0;
        await until(160);
        expect(asked.slice(0, 3).map((at) => at - asked[0])).toEqual([0, 2, 6]);
        expect(warnings).toHaveLength(1);
    });

    it("asks again soon, and quietly, while the service is still building the first maze", async () => {
        const maze = fakeMaze();
        const warnings: string[] = [];
        let clock = Date.now();
        maze.packResponse = () => Response.json({ status: "building" }, { status: 202 });
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, hunt: true, fetch: maze.fetch, now: () => clock, warn: (message) => warnings.push(message) });
        expect((await plugin.handle(visit("/.env"), NOTHING_THERE))?.status).toBe(404);
        clock += 1_000;
        expect((await plugin.handle(visit("/.env"), NOTHING_THERE))?.status).toBe(404);
        expect(maze.calls).toHaveLength(1);
        maze.packResponse = () => Response.json(pack());
        clock += 1_500;
        expect((await plugin.handle(visit("/.env"), NOTHING_THERE))?.status).toBe(200);
        expect(warnings).toEqual([]);
    });

    it("fetches its list when the service looks whether it is there, but not for each of many looks", async () => {
        const maze = fakeMaze();
        let clock = Date.now();
        const later: Promise<unknown>[] = [];
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock });
        const { path, text } = await checkAddress(SITE_KEY);
        const look = async () => {
            const answer = await plugin.handle(visit(path), { waitUntil: (work) => void later.push(work) });
            expect(await answer?.text()).toBe(text);
            await Promise.all(later);
        };
        const lists = () => maze.calls.filter((call) => call.path === "/v1/pack").length;
        await look();
        expect(lists()).toBe(1);
        await look();
        expect(lists()).toBe(1);
        // The list it has is good for minutes yet. Being looked for means that there is a newer one.
        clock += 3_000;
        maze.packResponse = () => Response.json(pack({ traps: ["/newer.sql"] }));
        await look();
        expect(lists()).toBe(2);
        expect(await plugin.matches("/newer.sql")).toBe(true);
        expect(lists()).toBe(2);
    });

    it("does not wait longer than its timeout for the maze service", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
            const maze = fakeMaze();
            maze.fetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
                new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as typeof fetch;
            const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, hunt: true, fetch: maze.fetch, timeoutMs: 200, ...quiet });
            const pending = plugin.handle(visit("/.env"), NOTHING_THERE);
            // The plugin first works out its check address; the timer starts once it calls the service.
            while (vi.getTimerCount() === 0) {
                await new Promise((resolve) => setImmediate(resolve));
            }
            await vi.advanceTimersByTimeAsync(199);
            let settled = false;
            void pending.then(() => (settled = true));
            await new Promise((resolve) => setImmediate(resolve));
            expect(settled).toBe(false);
            await vi.advanceTimersByTimeAsync(1);
            expect((await pending)?.status).toBe(404);
        } finally {
            vi.useRealTimers();
        }
    });

    it("ignores a pack it cannot use, and an unusable part of a good one", async () => {
        const maze = fakeMaze();
        maze.packResponse = () => Response.json({ mode: "sideways", traps: ["/.env"] });
        const broken = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, hunt: true, fetch: maze.fetch });
        expect((await broken.handle(visit("/.env"), NOTHING_THERE))?.status).toBe(404);

        maze.packResponse = () => Response.json({ version: "1", mode: "active", ttlSeconds: 300, traps: ["/.env", 7, null, "no-slash", "/has space"], prefixes: ["/", "", 7, HIDDEN] });
        const partial = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet });
        expect(await partial.matches("/pricing")).toBe(false);
        expect(await partial.matches(`${HIDDEN}deeper`)).toBe(true);
        expect(await partial.matches("/.env")).toBe(true);
        expect(await partial.matches("/has space")).toBe(false);
        expect(await partial.tunnelsHtml({ waits: true })).toBe("");
        expect(await partial.robots("User-agent: *\n")).toBe("User-agent: *\n");
    });

    it("keeps using a pack while a fresh one is fetched, and picks up changes", async () => {
        let current = pack();
        const maze = fakeMaze();
        maze.packResponse = () => Response.json(current);
        let clock = 1_000_000;
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock });
        expect(await plugin.matches("/.env")).toBe(true);
        current = pack({ traps: ["/new-entrance"] });
        clock += 301_000;
        expect(await plugin.matches("/.env")).toBe(true);
        await Promise.resolve();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(await plugin.matches("/new-entrance")).toBe(true);
        expect(await plugin.matches("/.env")).toBe(false);
    });

    it("adds this week's entrances to robots.txt and leaves the rest of the file alone", async () => {
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        expect(await plugin.robots("User-agent: *\nDisallow: /cart\n")).toBe(WITH_ENTRANCES);
        // Put in by two that both have the plugin, a Worker in front and the website behind it, they are in there once.
        expect(await plugin.robots(WITH_ENTRANCES)).toBe(WITH_ENTRANCES);
        expect(await plugin.robots("")).toBe(`User-agent: *\nDisallow: ${ADMIN}\nDisallow: ${BACKUP}\n`);
        // For sites whose pages cannot be changed, every entrance goes into robots.txt.
        expect(await plugin.robots("", { everything: true })).toBe(ALL_ENTRANCES);
        expect(await plugin.hasRobotsEntrances()).toBe(true);
    });

    it.each([
        ["WordPress's own", "User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n\nSitemap: https://shop.example/sitemap.xml\n", "User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\nDisallow: /x/\n\nSitemap: https://shop.example/sitemap.xml\n"],
        ["Next.js's own", "User-Agent: *\nAllow: /\nDisallow: /private/\n\nSitemap: https://shop.example/sitemap.xml", "User-Agent: *\nAllow: /\nDisallow: /private/\nDisallow: /x/\n\nSitemap: https://shop.example/sitemap.xml\n"],
        ["one that speaks to somebody else last", "User-agent: *\nDisallow: /a\n\nUser-agent: GPTBot\nDisallow: /\n", "User-agent: *\nDisallow: /a\nDisallow: /x/\n\nUser-agent: GPTBot\nDisallow: /\n"],
        ["one that speaks to several at once", "User-agent: Googlebot\nUser-agent: *\nUser-agent: Bingbot\nDisallow: /a # not this\nCrawl-delay: 5\n", "User-agent: Googlebot\nUser-agent: *\nUser-agent: Bingbot\nDisallow: /a # not this\nDisallow: /x/\nCrawl-delay: 5\n"],
        ["one that says nothing to everybody", "User-agent: GPTBot\nDisallow: /\n", "User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /x/\n"],
        ["one that names everybody and says nothing", "User-agent: *\n", "User-agent: *\nDisallow: /x/\n"],
        ["one written on Windows", "User-agent: *\r\nDisallow: /a\r\n", "User-agent: *\r\nDisallow: /a\r\nDisallow: /x/\r\n"],
        ["one that has it already", "User-agent: *\nDisallow: /x/ # ours\n", "User-agent: *\nDisallow: /x/ # ours\n"],
        ["none", "", "User-agent: *\nDisallow: /x/\n"],
    ])("adds a line to a robots.txt where whoever wrote it would: %s", (_whose, original, is) => {
        expect(withRules(original, ["/x/"])).toBe(is);
        expect(withRules(is, ["/x/"])).toBe(is);
        expect(withRules(original, [])).toBe(original);
    });

    it("leaves the ways in behind in a page's source, in the website's own words and never the service's", async () => {
        const maze = fakeMaze();
        const markup = await createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch }).tunnelsHtml({ waits: true });
        expect(markup).toBe(leftBehind(createHash("sha256").update(`cantic-decoy-page:${SITE_KEY}`).digest("hex"), pack().advertise.links, pack().advertise.comments));
        expect(markup).toContain(`"${KEYS}"`);
        expect(markup).toContain(`<!-- TODO: remove ${STAGING} before launch -->`);
        // A service that says how it is to be written is not listened to.
        const styled = fakeMaze({ ...pack(), advertise: { ...pack().advertise, style: 2 } } as never);
        expect(await createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: styled.fetch }).tunnelsHtml({ waits: true })).toBe(markup);
    });

    it("holds no page up: until the list is there, there is nothing to leave behind in one", async () => {
        const maze = fakeMaze();
        let isSilent = true;
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, ...quiet, fetch: ((input: RequestInfo | URL, init?: RequestInit) => (isSilent ? new Promise(() => undefined) : maze.fetch(input, init))) as typeof fetch });
        const started = performance.now();
        expect(await plugin.tunnelsHtml()).toBe("");
        expect(performance.now() - started).toBeLessThan(within(200));
        isSilent = false;
        const other = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        expect(await other.tunnelsHtml()).toBe("");
        await inTime(async () => expect(await other.tunnelsHtml()).toContain(KEYS));
    });

    it("cannot be made to break out of the page it is planted in", async () => {
        // Markup never gets as far as the page: it carries no mark, and is not an address at all.
        const hostile = { robots: [`${ADMIN}\nDisallow: /`], links: [`${KEYS}"><script>alert(1)</script>`], comments: [`--> <script>alert(1)</script> ${STAGING}`] };
        const maze = fakeMaze(pack({ advertise: hostile }));
        const warnings: string[] = [];
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, warn: (message) => warnings.push(message) });
        expect(await plugin.tunnelsHtml({ waits: true })).toBe("");
        expect(await plugin.robots("User-agent: *\n", { everything: true })).toBe("User-agent: *\n");
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toContain("left out part of the maze service's list");
    });

    it("never hands over cookies or what the platform added", () => {
        const headers = new Headers({
            cookie: "session=secret",
            authorization: "Bearer x",
            "x-forwarded-for": "1.2.3.4",
            "cf-connecting-ip": "1.2.3.4",
            "x-vercel-id": "abc",
            host: "shop.acme-store.com",
            "x-api-key": "k",
            "x-huge": "a".repeat(9000),
        });
        expect(forwardedHeaders(headers)).toEqual({ authorization: "Bearer x", "x-api-key": "k" });
        // With a request for a single address, only the plain few go along.
        expect(forwardedHeaders(new Headers({ accept: "*/*", authorization: "Bearer x", "x-api-key": "k", referer: "https://shop.acme-store.com/a" }), false)).toEqual({ accept: "*/*" });
        // A number the visitor made up to mark a request goes along too, and only as a plain UUID: nothing else can ride in it.
        const made = "3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b";
        expect(forwardedHeaders(new Headers({ accept: "*/*", "idempotency-key": made }), false)).toEqual({ accept: "*/*", "idempotency-key": made });
        expect(forwardedHeaders(new Headers({ "Idempotency-Key": ` ${made.toUpperCase()} ` }), false)).toEqual({ "idempotency-key": made.toUpperCase() });
        for (const other of ["sk_live_51Hsecret", `${made}; token=abc`, `Bearer ${made}`, "", "a".repeat(36)]) {
            expect(forwardedHeaders(new Headers({ accept: "*/*", "idempotency-key": other }), false)).toEqual({ accept: "*/*" });
        }
        const many = new Headers();
        for (let index = 0; index < 100; index++) {
            many.set(`x-h-${index}`, "v");
        }
        expect(Object.keys(forwardedHeaders(many))).toHaveLength(64);
        expect(firstForwarded("203.0.113.9, 10.0.0.1")).toBe("203.0.113.9");
        expect(firstForwarded(null)).toBe("");
        // Behind the owner's own proxies it is counted from the end: what stands before is the sender's to write.
        expect(reachedFrom("198.51.100.50, 203.0.113.9", 1)).toBe("203.0.113.9");
        expect(reachedFrom(" 198.51.100.50 ,203.0.113.9 , 10.0.0.2", 2)).toBe("203.0.113.9");
        expect([reachedFrom("203.0.113.9", 2), reachedFrom(null, 1), reachedFrom("203.0.113.9", 0)]).toEqual(["", "", ""]);
        expect([true, 1, "1", "true", 2, " 3 "].map(proxiesInFront)).toEqual([1, 1, 1, 1, 2, 3]);
        expect([false, undefined, 0, -1, 1.5, "", "no", "0"].map(proxiesInFront)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
        const logged: string[] = [];
        const saidOf = (line: string) => void logged.push(line);
        // One setting switches the hunt off, and nothing else does.
        expect(["off", "OFF", " false ", "0", "no"].map((said) => huntSetting(said, saidOf))).toEqual([false, false, false, false, false]);
        expect(["on", "yes", "1", " TRUE "].map((said) => huntSetting(said, saidOf))).toEqual([true, true, true, true]);
        // Where nothing is said it is on as well, as soon as it is known that the owner wants that (alone.test.ts).
        expect([undefined, "", "  "].map((said) => huntSetting(said, saidOf))).toEqual([undefined, undefined, undefined]);
        expect(["lock", "Enabled", "active", "block"].map((said) => huntSetting(said, saidOf))).toEqual([true, true, true, true]);
        // And one makes it only watch. So does whatever this does not know: nobody is locked out on a guess, and the log says so.
        expect(["watch", " WATCH "].map((said) => huntSetting(said, saidOf))).toEqual(["watch", "watch"]);
        expect(logged).toEqual([]);
        expect(["watching", "observe\nx"].map((said) => huntSetting(said, saidOf))).toEqual(["watch", "watch"]);
        expect(logged[0]).toBe('Cantic Maze only watches, and locks out nobody: CANTIC_HUNT is set to "watching", which it does not know. Set it to on, watch or off.');
        expect(logged[1]).not.toContain("\n");
        // "docker run --env-file" and others hand on the quotation marks that stand in the file. An owner who asked for no lock gets none.
        expect(['"watch"', "'off'", '"0"', '""'].map((said) => huntSetting(said, saidOf))).toEqual(["watch", false, false, undefined]);
        expect(['"2"', "'true'", '"no"'].map(proxiesInFront)).toEqual([2, 1, 0]);
        // A Worker's settings may be no text at all: in wrangler.toml somebody writes false, 1 or a list as such.
        const asWritten = [false, 0, true, 1, null, ["/a", " /b"]] as never[];
        expect(asWritten.slice(0, 5).map((said) => huntSetting(said, saidOf))).toEqual([false, false, true, true, undefined]);
        expect(listed(asWritten[5])).toEqual(["/a", "/b"]);
        expect(['"/a, /b"', "'/a','/b'", '"/a", "/b"', " /a ,, /b,", '""', undefined].map(listed)).toEqual([["/a", "/b"], ["/a", "/b"], ["/a", "/b"], ["/a", "/b"], [], []]);
        // What came through Cloudflare is Cloudflare's to say; from anywhere else that header is the sender's.
        expect(visitorBehind("203.0.113.9", new Headers({ "cf-connecting-ip": "198.51.100.50" }))).toEqual({ clientIp: "203.0.113.9", vouched: true });
        expect(visitorBehind("172.71.10.10", new Headers({ "cf-connecting-ip": "198.51.100.50" }))).toEqual({ clientIp: "198.51.100.50", vouched: true });
        expect(visitorBehind("172.71.10.10", new Headers())).toEqual({ clientIp: "172.71.10.10", vouched: false });
        expect(visitorBehind("", new Headers({ "cf-connecting-ip": "198.51.100.50" }))).toEqual({ clientIp: "", vouched: false });
    });
});

describe("a maze service that is not well, or is no maze service", () => {
    it("is not read to the end where there is none", async () => {
        // Four megabytes are read of anything, and what goes on is dropped there and then.
        let sent = 0;
        let isDropped = false;
        const endless = () => new Response(new ReadableStream<Uint8Array>({ pull: (to) => (sent++, to.enqueue(new Uint8Array(256 * 1024))), cancel: () => void (isDropped = true) }, { highWaterMark: 0 }));
        let clock = 1_800_000_000_000;
        const warnings: string[] = [];
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, hunt: true, fetch: (async () => endless()) as typeof fetch, now: () => clock, warn: (message) => warnings.push(message) });
        for (let again = 0; again < 3; again++) {
            sent = 0;
            isDropped = false;
            expect(await plugin.handle(visit("/pricing"), NOTHING_THERE)).toBeNull();
            await inTime(() => expect(isDropped).toBe(true));
            expect(sent).toBe(17);
            clock += 60_000;
        }
        expect(warnings).toEqual(["Cantic Maze goes on without news from the maze service: the maze service could not be reached. What hunts your website is shut out all the same."]);
    });

    it("is told to the owner where something else answers in its place, and only once", async () => {
        let clock = 1_800_000_000_000;
        const warnings: string[] = [];
        // A company's own network shows a page of its own to whoever goes where it does not want them to.
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, hunt: true, fetch: (async () => new Response("<h1>Blocked by policy</h1>", { headers: { "content-type": "text/html" } })) as typeof fetch, now: () => clock, warn: (message) => warnings.push(message) });
        for (let again = 0; again < 4; again++) {
            expect(await plugin.handle(visit("/pricing"), NOTHING_THERE)).toBeNull();
            await settled();
            clock += 60_000;
        }
        expect(warnings).toEqual(["Cantic Maze goes on without news from the maze service: something answered in the maze service's place, or it is not well: that was no list. A company's own network may show a page of its own there. What hunts your website is shut out all the same."]);
    });

    it("costs a visitor that comes with ten requests at once no more work than one", async () => {
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fakeMaze().fetch, ...quiet }));
        await plugin.handle(visit("/", { "user-agent": "the first" }), { ...NOTHING_THERE, clientIp: "198.51.100.1" });
        const digest = vi.spyOn(crypto.subtle, "digest");
        await Promise.all(Array.from({ length: 10 }, (_, number) => plugin.handle(visit(`/page-${number}`, { "user-agent": "the second" }), { ...NOTHING_THERE, clientIp: "198.51.100.2" })));
        const atOnce = digest.mock.calls.length;
        digest.mockClear();
        await plugin.handle(visit("/", { "user-agent": "the third" }), { ...NOTHING_THERE, clientIp: "198.51.100.3" });
        expect(atOnce).toBe(digest.mock.calls.length);
        digest.mockRestore();
    });
});

describe("what the plugin believes of the service's list", () => {
    const from = { clientIp: "203.0.113.9" };
    const make = (current: Pack, more: Partial<Parameters<typeof createMaze>[0]> = {}) => {
        const maze = fakeMaze(current);
        return { maze, plugin: warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet, ...more })) };
    };

    it("works out the website's marks from its key alone, exactly as the maze service does", async () => {
        // The same examples are in the service's own tests.
        expect(await areaMark("cd_test-key")).toBe("9a0a09ea");
        expect(await areaMark("cd_other-key")).toBe("f5ee29b0");
        expect(await entranceMark("cd_test-key", 2971, 0)).toBe("6ad788");
        expect(await entranceMark("cd_test-key", 2971, 15)).toBe("2c8ad5");
        expect(await entranceMark("cd_site_one", 2972, 3)).toBe("10b26d");
        // A mark always has a letter in it, so a row of digits in a real address can never be one.
        expect(await areaMark("probe-150")).toBe("6ced3774");
        expect(await entranceMark("cd_test-key", 2971, 33)).toBe("75c982");
        expect(markPiece("0123456789".repeat(7), 8)).toBe("01234567");
        expect(weekOf(2972 * 604_800_000)).toBe(2972);
        expect(weekOf(2972 * 604_800_000 - 1)).toBe(2971);
    });

    it("hands over a whole area only when it carries this website's own mark", async () => {
        const anothers = await areaMark("cd_other-key");
        const refused = ["/", "/api/", "/api/internal-3f9a2c/", `/api/ops-${anothers}/`, `/api/ops-${AREA_MARK}`, `/api/ops-${AREA_MARK}/?x=/`, `/a/b/c/d/e/f/${AREA_MARK}/`, `//evil.example/${AREA_MARK}/`];
        for (const prefix of refused) {
            const warnings: string[] = [];
            const { maze, plugin } = make(pack({ prefixes: [prefix], traps: [] }), { warn: (message) => warnings.push(message) });
            expect(await plugin.matches(`${prefix}orders`), prefix).toBe(false);
            expect(await plugin.handle(visit(`${prefix}orders`, { authorization: "Bearer real" }, "POST", "card=4111"), from), prefix).toBeNull();
            expect(mazeCalls(maze), prefix).toHaveLength(0);
            expect(warnings, prefix).toHaveLength(1);
        }
        for (const prefix of [`/api/ops-${AREA_MARK}/`, `/_svc/${AREA_MARK}/`, `/backend-${AREA_MARK}/api/`, `/svc-${AREA_MARK}/v1/`]) {
            const { maze, plugin } = make(pack({ prefixes: [prefix] }));
            expect(await plugin.handle(visit(`${prefix}orders`), from), prefix).not.toBeNull();
            expect(mazeCalls(maze), prefix).toHaveLength(1);
        }
        // And no more than two of them.
        const { plugin } = make(pack({ prefixes: [`/a-${AREA_MARK}/`, `/b-${AREA_MARK}/`, `/c-${AREA_MARK}/`] }));
        expect([await plugin.inside(`/a-${AREA_MARK}/x`), await plugin.inside(`/b-${AREA_MARK}/x`), await plugin.inside(`/c-${AREA_MARK}/x`)]).toEqual([true, true, false]);
    });

    it("believes the marks of last week's entrances and next week's, and nobody else's", async () => {
        const last = `/admin-${await entranceMark(SITE_KEY, WEEK - 1, 5)}/`;
        const next = `/admin-${await entranceMark(SITE_KEY, WEEK + 1, 5)}/`;
        const old = `/admin-${await entranceMark(SITE_KEY, WEEK - 4, 5)}/`;
        const anothers = `/admin-${await entranceMark("cd_other-key", WEEK, 0)}/`;
        const beyond = `/admin-${await entranceMark(SITE_KEY, WEEK, 16)}/`;
        // One visitor asks for all of them: this is about what is believed, so nobody is held here.
        const { maze, plugin } = make(pack({ traps: [last, next, old, anothers, beyond] }), { hunt: false });
        expect(await plugin.handle(visit(last), from)).not.toBeNull();
        expect(await plugin.handle(visit(next), from)).not.toBeNull();
        // The others carry no mark of this website's: without the website's own word they are left alone.
        expect(await plugin.handle(visit(old), from)).toBeNull();
        expect(await plugin.handle(visit(anothers), from)).toBeNull();
        expect(await plugin.handle(visit(beyond), from)).toBeNull();
        expect(mazeCalls(maze).map((call) => call.body?.path)).toEqual([last, next]);
    });

    it.each(["/.env", "/.env.production", "/.git/config", "/.git/logs/refs/heads/main", "/.aws/credentials", "/.ssh/id_rsa", "/.htpasswd", "/.DS_Store", "/.dockerenv"])(
        "takes %s for a secrets file, which no website serves on purpose",
        async (address) => {
            const own = vi.fn(async () => 200);
            const { maze, plugin } = make(pack({ traps: [address] }));
            expect(await plugin.handle(visit(address), { ...from, own })).not.toBeNull();
            expect(own).not.toHaveBeenCalled();
            expect(mazeCalls(maze)).toHaveLength(1);
        },
    );

    it.each(["/.well-known/security.txt", "/.well-known/acme-challenge/abc", "/.netlify/functions/checkout", "/.auth/me", "/.envoy", "/.git", "/.env/keys", "/shop/.env", "/backup.zip", "/wp-login.php"])(
        "does not take %s for one",
        async (address) => {
            const { maze, plugin } = make(pack({ traps: [address] }));
            expect(await plugin.handle(visit(address), from)).toBeNull();
            expect(await plugin.handle(visit(address), { ...from, own: async () => 200 })).toBeNull();
            expect(mazeCalls(maze)).toHaveLength(0);
        },
    );

    it("believes an address without a mark only once the website itself says it has nothing there", async () => {
        let clock = Date.now();
        // One visitor asks for all of them: this is about what is believed, so nobody is held here.
        const { maze, plugin } = make(pack({ traps: ["/swagger.json", "/openapi.json", "/old/backup.sql"] }), { now: () => clock, hunt: false });
        const site: Record<string, number> = { "/swagger.json": 200, "/openapi.json": 404, "/old/backup.sql": 410 };
        const asked: string[] = [];
        const own = async (pathname: string) => {
            asked.push(pathname);
            return site[pathname];
        };

        // The website has a real /swagger.json. It is never handed over and never answered for.
        expect(await plugin.handle(visit("/swagger.json"), { ...from, own })).toBeNull();
        // What is sent somewhere, or asked with a query, is the website's, whatever it says of the plain address:
        // an address for payments, or for one invoice, says that there is nothing to whoever asks for it plainly.
        for (const request of [visit("/swagger.json", { authorization: "Bearer real" }, "POST", '{"query":"{ me { email } }"}'), visit("/openapi.json", {}, "POST", "{}"), visit("/openapi.json?token=abc")]) {
            expect(await plugin.handle(request, { ...from, own })).toBeNull();
        }
        expect(asked).toEqual(["/swagger.json"]);
        expect(mazeCalls(maze)).toHaveLength(0);
        // It has nothing at the other two: those are the maze's.
        expect(await (await plugin.handle(visit("/openapi.json"), { ...from, own }))?.text()).toBe("SECRET=fake_123");
        expect(await plugin.handle(visit("/old/backup.sql"), { ...from, own })).not.toBeNull();
        expect(mazeCalls(maze)).toHaveLength(2);

        // The website is asked once, and what it said is remembered for a while.
        await plugin.handle(visit("/swagger.json"), { ...from, own });
        await plugin.handle(visit("/openapi.json"), { ...from, own });
        expect(asked).toEqual(["/swagger.json", "/openapi.json", "/old/backup.sql"]);
        expect(mazeCalls(maze)).toHaveLength(3);

        // Later the owner adds a page where the maze had one, and takes the old one down.
        site["/openapi.json"] = 200;
        site["/swagger.json"] = 404;
        clock += 10 * 60_000 + 1;
        expect(await plugin.handle(visit("/openapi.json"), { ...from, own })).toBeNull();
        expect(await plugin.handle(visit("/swagger.json"), { ...from, own })).not.toBeNull();
        expect(asked).toHaveLength(5);
    });

    it("never asks the website for what is under its API: its answer to the visitor's own request says whether anything is there", async () => {
        const asked: string[] = [];
        const own = async (pathname: string) => {
            asked.push(pathname);
            return 404;
        };
        // What stands there may do something every time it is asked: send the month's invoices, say.
        const { maze, plugin } = make(pack({ traps: ["/graphql", "/api/old"] }), { hunt: false });
        for (const address of ["/graphql", "/api/old"]) {
            const [request, context]: [Request, MazeContext] = [visit(address), { ...from, own, answers: true }];
            expect(await plugin.handle(request, context), address).toBeNull();
            expect(mazeCalls(maze), address).toHaveLength(0);
        }
        // Nor where nobody can say how the website answered.
        expect(await plugin.handle(visit("/graphql"), { ...from, own })).toBeNull();
        expect(asked).toEqual([]);
    });

    it("leaves an address without a mark alone while the website cannot be asked", async () => {
        let clock = Date.now();
        const { maze, plugin } = make(pack({ traps: ["/openapi.json", "/swagger.json"] }), { now: () => clock });
        // No way of asking at all.
        expect(await plugin.handle(visit("/openapi.json"), from)).toBeNull();
        // Asking fails: it is not tried again for a minute, for any address.
        let tries = 0;
        const failing = async () => {
            tries++;
            return null;
        };
        expect(await plugin.handle(visit("/openapi.json"), { ...from, own: failing })).toBeNull();
        expect(await plugin.handle(visit("/swagger.json"), { ...from, own: failing })).toBeNull();
        expect(tries).toBe(1);
        clock += 60_001;
        const throwing = async () => {
            tries++;
            throw new Error("offline");
        };
        expect(await plugin.handle(visit("/openapi.json"), { ...from, own: throwing })).toBeNull();
        expect(tries).toBe(2);
        expect(mazeCalls(maze)).toHaveLength(0);
        // Once it can be asked again, it is.
        clock += 60_001;
        expect(await plugin.handle(visit("/openapi.json"), { ...from, own: async () => 404 })).not.toBeNull();
    });

    it("asks nothing of the website about an address with a mark, or inside the hidden area", async () => {
        const own = vi.fn(async () => 200);
        const { maze, plugin } = make(pack());
        await plugin.handle(visit(ADMIN), { ...from, own });
        await plugin.handle(visit(KEYS), { ...from, own });
        await plugin.handle(visit(`${HIDDEN}records?page=2`), { ...from, own });
        expect(own).not.toHaveBeenCalled();
        expect(mazeCalls(maze)).toHaveLength(3);
    });

    it("while watching, asks the website first too, and after it has answered its visitor", async () => {
        const { maze, plugin } = make(pack({ mode: "watch", traps: ["/graphql", "/swagger.json"] }));
        const later: Promise<unknown>[] = [];
        const own = async (pathname: string) => (pathname === "/graphql" ? 200 : 404);
        expect(await plugin.handle(visit("/graphql"), { ...from, own, waitUntil: (task) => later.push(task) })).toBeNull();
        expect(await plugin.handle(visit("/swagger.json"), { ...from, own, waitUntil: (task) => later.push(task) })).toBeNull();
        await Promise.all(later);
        expect(mazeCalls(maze).map((call) => call.body?.path)).toEqual(["/swagger.json"]);
        expect(mazeCalls(maze)[0].body).toMatchObject({ observe: true });
    });

    it("lets the website answer the service's own questions for itself, and hands nothing over", async () => {
        const { maze, plugin } = make(pack({ traps: ["/.env", ADMIN, "/graphql"] }));
        const own = vi.fn(async () => 404);
        const token = await sha256(`cantic-decoy-ask:${SITE_KEY}`);
        for (const address of ["/.env", ADMIN, "/graphql", `${HIDDEN}records`, "/robots.txt-is-not-listed"]) {
            expect(await plugin.handle(visit(address, { [ASK_HEADER]: token }), { ...from, own }), address).toBeNull();
        }
        expect(mazeCalls(maze)).toHaveLength(0);
        expect(own).not.toHaveBeenCalled();
        // Anybody else's guess at the mark is an ordinary visit.
        expect(await plugin.handle(visit("/.env", { [ASK_HEADER]: "guessed" }), from)).not.toBeNull();
        expect(await plugin.handle(visit("/.env", { [ASK_HEADER]: await sha256("cantic-decoy-ask:cd_other-key") }), from)).not.toBeNull();
        expect(mazeCalls(maze)).toHaveLength(2);
    });

    it("forgets what the website said about addresses long gone", async () => {
        const many = Array.from({ length: 500 }, (_unused, index) => `/old-${index}.sql`);
        // Lists that go stale in half a minute, so that all of this happens well within the time an answer is kept.
        let current = pack({ ttlSeconds: 30, traps: many });
        const maze = fakeMaze();
        maze.packResponse = () => Response.json(current);
        let clock = Date.now();
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock, ...quiet }));
        let asked = 0;
        const own = async () => {
            asked++;
            return 404;
        };
        for (const address of many) {
            await plugin.handle(visit(address), { ...from, own });
        }
        // A new list, twice over: more answers than two lists' worth are never kept.
        for (const round of [1, 2]) {
            current = pack({ ttlSeconds: 30, traps: many.map((address) => `${address}.${round}`) });
            clock += 31_000;
            await plugin.matches("/");
            await new Promise((resolve) => setTimeout(resolve, 0));
            for (const address of current.traps) {
                await plugin.handle(visit(address), { ...from, own });
            }
        }
        expect(asked).toBe(1500);
        // The first list's answers are gone by now: asked about one of them again, the website is asked again.
        current = pack({ ttlSeconds: 30, traps: many });
        clock += 31_000;
        await plugin.matches("/");
        await new Promise((resolve) => setTimeout(resolve, 0));
        await plugin.handle(visit(many[0]), { ...from, own });
        expect(asked).toBe(1501);
    });

    it("takes no more than five hundred addresses from one list", async () => {
        const many = Array.from({ length: 700 }, (_unused, index) => `/file-${index}-${MARK_A}.sql`);
        const { plugin } = make(pack({ traps: many }));
        expect(await plugin.matches(many[499])).toBe(true);
        expect(await plugin.matches(many[500])).toBe(false);
    });
});

describe("what leaves a website", () => {
    const from = { clientIp: "203.0.113.9" };

    it("hands over a single address as a server's log would hold it, and never touches what was sent to it", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const sent = { authorization: "Bearer real", "x-api-key": "k", "content-type": "application/x-www-form-urlencoded", referer: "https://shop.acme-store.com/reset?token=abc", cookie: "session=real" };
        const request = visit(`${ADMIN}?next=/account&token=abc`, sent, "POST", "user=a&password=real");

        expect((await plugin.handle(request, { ...NOTHING_THERE, body: new TextEncoder().encode("user=a&password=real") }))?.status).toBe(404);
        expect(mazeCalls(maze)[0].body).toEqual({
            method: "POST",
            path: ADMIN,
            query: "",
            ip: "203.0.113.9",
            userAgent: "agent/1.0",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            bodyBase64: "",
            observe: false,
            ...BAIT,
        });
        expect(request.bodyUsed).toBe(false);
        expect(await request.text()).toBe("user=a&password=real");
    });

    it("inside the hidden area leaves out what a browser attaches by itself", async () => {
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        for (const signIn of ["Basic dXNlcjpwYXNz", "basic dXNlcjpwYXNz", "Digest username=\"a\"", "NTLM TlRMTVNTUAAB", "Negotiate YIIB"]) {
            await plugin.handle(visit(`${HIDDEN}records`, { authorization: signIn, referer: "https://shop.acme-store.com/reset?token=abc#top" }), from);
            const headers = mazeCalls(maze).at(-1)?.body?.headers as Record<string, string>;
            expect(headers, signIn).not.toHaveProperty("authorization");
            expect(headers.referer).toBe("https://shop.acme-store.com/reset");
        }
        // A key that was stolen is sent on purpose, and is the point of the maze.
        for (const key of ["Bearer stolen", "AWS4-HMAC-SHA256 Credential=AKIAFAKE/20261220/eu-west-1/s3/aws4_request"]) {
            await plugin.handle(visit(`${HIDDEN}records?page=2`, { authorization: key }), from);
            expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ query: "?page=2", headers: { authorization: key } });
        }
    });

    it("knows an address the owner listed however it is written, and none that leads out of it", async () => {
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, never: ["/магазин/", "/caf%C3%A9/", "/api/"], ...quiet });
        const trick = "?ref=..%2F..%2F..%2Fetc%2Fpasswd";
        const outside = { ...from, outside: async () => new Response("outside") };
        await plugin.matches("/");
        for (const address of ["/%D0%BC%D0%B0%D0%B3%D0%B0%D0%B7%D0%B8%D0%BD/x", "/%d0%bc%d0%b0%d0%b3%d0%b0%d0%b7%d0%b8%d0%bd/", "/café/x", "/api/x"]) {
            expect(await plugin.handle(visit(address + trick), outside), address).toBeNull();
        }
        for (const address of ["/%D0%BC%D0%B0%D0%B3/x", "/api/..%2f..%2fadmin", "/api%2/x"]) {
            expect(await plugin.handle(visit(address + trick), outside), address).not.toBeNull();
        }
    });

    it("never hands over what the owner listed, whatever the service says", async () => {
        const maze = fakeMaze(pack({ traps: ["/.env", ADMIN, KEYS, "/account/export.sql"] }));
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, never: ["/api/", " /.env ", "relative", "/"], sessionCookies: ["__session", " sid "], ...quiet });

        // The hidden area and one entrance lie under /api/, which the owner said never to hand over.
        expect(await plugin.matches(`${HIDDEN}records`)).toBe(false);
        expect(await plugin.handle(visit(`${HIDDEN}records`), from)).toBeNull();
        expect(await plugin.handle(visit(KEYS), from)).toBeNull();
        expect(await plugin.handle(visit("/.env"), from)).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(0);
        // Neither is planted in the website.
        expect(await plugin.robots("", { everything: true })).toBe(`User-agent: *\nDisallow: ${ADMIN}\nDisallow: ${BACKUP}\n`);

        // A request with one of the owner's cookies is never handed over either.
        expect(await plugin.handle(visit(ADMIN, { cookie: "theme=dark; __session=abc" }), from)).toBeNull();
        expect(await plugin.handle(visit(ADMIN, { cookie: "sid=1" }), from)).toBeNull();
        expect(mazeCalls(maze)).toHaveLength(0);
        expect(await plugin.handle(visit(ADMIN, { cookie: "theme=dark; session=abc" }), from)).not.toBeNull();
        expect(mazeCalls(maze)).toHaveLength(1);

        // What the owner names can lie inside the hidden area too: the rest of the area stays the maze's.
        const inner = fakeMaze();
        const partly = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: inner.fetch, never: [`${HIDDEN}private/`], ...quiet });
        expect(await partly.handle(visit(`${HIDDEN}private/notes`), from)).toBeNull();
        expect(await partly.inside(`${HIDDEN}private/notes`)).toBe(false);
        expect(await partly.handle(visit(`${HIDDEN}records`), from)).not.toBeNull();
        expect(mazeCalls(inner).map((call) => call.body?.path)).toEqual([`${HIDDEN}records`]);

        expect(listed(" /api/, /account ,, ")).toEqual(["/api/", "/account"]);
        expect(listed(undefined)).toEqual([]);
        expect(carriesCookie("a=1; b=2", ["b"])).toBe(true);
        expect(carriesCookie("ab=1", ["b"])).toBe(false);
        expect(carriesCookie(null, ["b"])).toBe(false);
        expect(carriesCookie("b=2", [])).toBe(false);
    });

    it("by itself keeps nobody out for being signed in: an intruder with an account is still seen", async () => {
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        expect(await plugin.handle(visit("/.env", { cookie: "next-auth.session-token=abc; sessionid=1" }), from)).not.toBeNull();
        expect(mazeCalls(maze)[0].body?.headers).toEqual({});
    });
});

describe("what an answer from the maze may do", () => {
    const from = { clientIp: "203.0.113.9" };

    it("sets no cookie, changes nothing for the rest of the website, and runs no script", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () =>
            answer("<html><script>steal()</script></html>", 200, [
                ["content-type", "text/html; charset=utf-8"],
                ["set-cookie", "session=attacker; Path=/"],
                ["clear-site-data", '"*"'],
                ["strict-transport-security", "max-age=0"],
                ["alt-svc", 'h3="evil.example:443"'],
                ["nel", '{"report_to":"x"}'],
                ["report-to", "{}"],
                ["content-security-policy", "script-src *"],
                ["access-control-allow-credentials", "true"],
                ["refresh", "0;url=https://evil.example"],
                ["link", "<https://evil.example/x.js>; rel=preload"],
                ["location", "https://evil.example/"],
                ["x-amz-request-id", "C777A4D415A5E314"],
                ["retry-after", "120"],
            ]);
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const response = await plugin.handle(visit(ADMIN), from);
        expect([...(response?.headers.keys() ?? [])].sort()).toEqual(["cache-control", "content-security-policy", "content-type", "retry-after", "set-cookie", "x-amz-request-id", "x-content-type-options", "x-frame-options", "x-powered-by"]);
        expect(response?.headers.getSetCookie(), "the maze sets none: this is the plugin's own").toEqual([expect.stringMatching(ITS_MARK)]);
        // The page is shown apart from the website: no script, and none of the website's standing.
        expect(response?.headers.get("content-security-policy")).toBe("sandbox allow-forms; form-action 'self'");
        expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
    });

    it("takes the website's own headers from the service's list by the same rule", async () => {
        const maze = fakeMaze(pack({ headers: { "x-powered-by": "Express", "strict-transport-security": "max-age=0", "set-cookie": "a=b", "content-security-policy": "default-src *", "referrer-policy": "no-referrer" } }));
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const response = await plugin.handle(visit("/.env"), from);
        expect([...(response?.headers.keys() ?? [])].sort()).toEqual(["cache-control", "content-type", "referrer-policy", "x-powered-by"]);
    });

    it.each(["text/html", "TEXT/HTML; charset=utf-8", "application/xhtml+xml", "image/svg+xml", "application/xml", "text/xml; charset=utf-8", "text/javascript", "application/jsonp", "text/plainer", ""])(
        "shows an answer of the kind '%s' apart from the website",
        async (kind) => {
            const maze = fakeMaze();
            maze.mazeResponse = () => answer('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>', 200, kind === "" ? [] : [["content-type", kind]]);
            const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
            for (const headers of [{}, PERSONS] as Record<string, string>[]) {
                const response = await plugin.handle(visit(ADMIN, headers), from);
                expect(response?.headers.get("content-security-policy")).toBe("sandbox allow-forms; form-action 'self'");
                expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
            }
        },
    );

    it("sends a page that can do nothing as any website sends one, to whatever is no person's browser", async () => {
        const maze = fakeMaze(pack({ headers: {} }));
        const page = (action: string) => `<!DOCTYPE html><html lang="en"><head><title>Sign in</title></head><body><form method="post" action="${action}"><input name="user"><input type="password" name="password"><button>Go</button></form></body></html>`;
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const headersOf = async (path: string, text: string, headers: Record<string, string> = {}, context: MazeContext = from) => {
            maze.mazeResponse = () => answer(text, 200, [["content-type", "text/html; charset=utf-8"]]);
            const { "content-type": _, "set-cookie": __, ...others } = Object.fromEntries((await plugin.handle(visit(path, headers), context))?.headers ?? []);
            return others;
        };
        const plain = { "cache-control": "no-store" };
        const apart = { ...plain, "content-security-policy": "sandbox allow-forms; form-action 'self'", "x-content-type-options": "nosniff" };
        for (const action of [`${HIDDEN}token`, ADMIN]) {
            expect(await headersOf(ADMIN, page(action)), action).toEqual(plain);
        }
        // One that would send what is written in it to the website, or anywhere else, is not one of those.
        for (const action of ["/api/login", "/", "https://evil.example/", `${ADMIN}../account`]) {
            expect(await headersOf(ADMIN, page(action)), action).toEqual(apart);
        }
        // A person's browser is told all the same: no password of the website's is to be filled in there by itself.
        expect(await headersOf(ADMIN, page(ADMIN), PERSONS)).toEqual(apart);
        expect(await headersOf(ADMIN, page(ADMIN), PERSONS, { clientIp: "", vouched: false })).toEqual(apart);
        expect(await headersOf(ADMIN, page(ADMIN), {}, { clientIp: "", vouched: false })).toEqual(plain);
        // At an address that is the maze's only because the website has nothing there, no form is anything but ink.
        expect(await headersOf("/xmlrpc.php", page(ADMIN), {}, { ...from, own: async () => 404 })).toEqual({ ...apart, "content-security-policy": "sandbox; form-action 'none'" });
    });

    it.each(["application/json", "application/json; charset=utf-8", "text/plain; charset=utf-8", "application/octet-stream", "application/gzip", "application/sql", "application/pdf", "text/csv"])(
        "leaves an answer of the kind '%s' as any website would send it",
        async (kind) => {
            const maze = fakeMaze();
            maze.mazeResponse = () => answer("x", 200, [["content-type", kind]]);
            const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
            const response = await plugin.handle(visit(ADMIN), from);
            expect(response?.headers.get("content-security-policy")).toBeNull();
        },
    );

    it("sends a visitor on only to an address of the same website", async () => {
        expect(answerHeader("Location", "/api/x?page=2")).toBe("/api/x?page=2");
        for (const elsewhere of ["https://evil.example/", "//evil.example/", "/\\evil.example", "\\\\evil.example", "javascript:alert(1)", "evil", "/a b", "/a\nb", ""]) {
            expect(answerHeader("location", elsewhere), JSON.stringify(elsewhere)).toBeNull();
        }
        expect(answerHeader("x-amz-id-2", "abc")).toBe("abc");
        expect(answerHeader("X-RateLimit-Remaining", "0")).toBe("0");
        expect(answerHeader("set-cookie", "a=b")).toBeNull();
        expect(answerHeader("etag", "a".repeat(9000))).toBeNull();

        const maze = fakeMaze();
        maze.mazeResponse = () => answer("", 307, [["location", `${HIDDEN}graphql`]]);
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const moved = await plugin.handle(visit(ADMIN), from);
        expect(moved?.status).toBe(307);
        expect(moved?.headers.get("location")).toBe(`${HIDDEN}graphql`);
    });
});

describe("how the plugin asks its own website", () => {
    const INNER = "inner-token";
    const site = (answers: Record<string, () => Response>) => {
        const asked: string[] = [];
        const doFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            asked.push(String(input));
            expect(new Headers(init?.headers).get(INNER_HEADER)).toBe(INNER);
            expect(init?.redirect).toBe("manual");
            const answer = answers[String(input)];
            if (answer === undefined) {
                throw new Error("offline");
            }
            return answer();
        }) as typeof fetch;
        return { asked, doFetch };
    };

    it("gives the status of the website's own answer, and nothing when it cannot be asked", async () => {
        const { asked, doFetch } = site({
            "https://shop.example/graphql": () => new Response("{}", { status: 400 }),
            "https://shop.example/openapi.json": () => new Response("not found", { status: 404 }),
            "https://shop.example/account": () => new Response(null, { status: 307, headers: { location: "/sign-in" } }),
        });
        expect(await ownStatus(new URL("https://shop.example/"), "/graphql", INNER, new Headers({ "user-agent": "agent/1.0" }), doFetch)).toBe(400);
        expect(await ownStatus(new URL("https://shop.example/"), "/openapi.json", INNER, new Headers(), doFetch)).toBe(404);
        // Being sent to a sign-in page is the website answering.
        expect(await ownStatus(new URL("https://shop.example/"), "/account", INNER, new Headers(), doFetch)).toBe(307);
        expect(await ownStatus(new URL("https://shop.example/"), "/unreachable", INNER, new Headers(), doFetch)).toBeNull();
        expect(asked).toHaveLength(4);
    });

    it("takes a challenge from a network in front of the website for no answer at all", async () => {
        const { doFetch } = site({
            "https://shop.example/api/orders": () => new Response("Just a moment...", { status: 403, headers: { "cf-mitigated": "challenge" } }),
            "https://shop.example/api/staff": () => new Response("no", { status: 403 }),
        });
        // Not "refused": the website itself was never asked. Counted as that, every address would look refused.
        expect(await ownStatus(new URL("https://shop.example/"), "/api/orders", INNER, new Headers(), doFetch)).toBeNull();
        expect(await ownStatus(new URL("https://shop.example/"), "/api/staff", INNER, new Headers(), doFetch)).toBe(403);
    });

    it("follows a website that sends its own plain question on to the same address over https", async () => {
        const { asked, doFetch } = site({
            "http://shop.example/robots.txt": () => new Response(null, { status: 301, headers: { location: "https://shop.example/robots.txt" } }),
            "https://shop.example/robots.txt": () => new Response("User-agent: *\nDisallow: /cart\n", { headers: { "content-type": "text/plain" } }),
            "http://shop.example/openapi.json": () => new Response(null, { status: 308, headers: { location: "https://shop.example/openapi.json" } }),
            "https://shop.example/openapi.json": () => new Response("nothing", { status: 404 }),
            "http://shop.example/elsewhere": () => new Response(null, { status: 301, headers: { location: "https://other.example/elsewhere" } }),
            "http://shop.example/renamed": () => new Response(null, { status: 301, headers: { location: "https://shop.example/new-name" } }),
        });
        expect((await readOwnRobots(new URL("http://shop.example/anything"), INNER, new Headers(), doFetch))?.text).toBe("User-agent: *\nDisallow: /cart\n");
        expect(await ownStatus(new URL("http://shop.example/"), "/openapi.json", INNER, new Headers(), doFetch)).toBe(404);
        // Anywhere else it is sent is the website's own answer, and is not followed.
        expect(await ownStatus(new URL("http://shop.example/"), "/elsewhere", INNER, new Headers(), doFetch)).toBe(301);
        expect(await ownStatus(new URL("http://shop.example/"), "/renamed", INNER, new Headers(), doFetch)).toBe(301);
        expect(asked).toEqual([
            "http://shop.example/robots.txt",
            "https://shop.example/robots.txt",
            "http://shop.example/openapi.json",
            "https://shop.example/openapi.json",
            "http://shop.example/elsewhere",
            "http://shop.example/renamed",
        ]);
    });
});

describe("a website's own robots.txt", () => {
    it.each<[what: string, type: string | null, text: string, is: string]>([
        ["plain text", "text/plain; charset=utf-8", "User-agent: *\nDisallow: /cart\n", "User-agent: *\nDisallow: /cart\n"],
        ["with nothing in it but a note", "text/plain", "# nothing to say\n", "# nothing to say\n"],
        ["from a server that does not know what it is", "application/octet-stream", "Sitemap: https://shop.example/sitemap.xml\n", "Sitemap: https://shop.example/sitemap.xml\n"],
        ["from one that does not say", null, "User-agent: *\nAllow: /\n", "User-agent: *\nAllow: /\n"],
        // An API that has something to say at every address has none, and neither has a website that shows its first page there.
        ["an API's word", "application/json", '{"message":"Hello robots.txt!"}', ""],
        ["an API's word in several lines", "application/json", '{\n  "disallow": "/cart"\n}', ""],
        ["another kind of file", "application/xml", "<urlset></urlset>", ""],
        ["a page", "text/html", "<p>User-agent: *</p>", ""],
        ["a page that shows one", "text/html", "\n  <!doctype html>\n<pre>\nUser-agent: *\nDisallow: /cart\n</pre>", ""],
        ["a word in place of one", "text/html", "There is nothing here.", ""],
        // Many a website makes it with a script, and its server then calls it a page.
        ["one that its server calls a page", "text/html; charset=utf-8", "\ufeffUser-agent: *\r\nDisallow: /cart\r\n", "User-agent: *\r\nDisallow: /cart\r\n"],
    ])("is only what is one: %s", async (_what, type, text, is) => {
        const doFetch = (async () => new Response(new TextEncoder().encode(text), { headers: type === null ? {} : { "content-type": type } })) as typeof fetch;
        const own = await readOwnRobots(new URL("http://shop.example/"), "inner", new Headers(), doFetch);
        expect([own?.text, own?.its === null]).toEqual([is, is === ""]);
    });
});

describe("what nobody reads of the website's answer to a question", () => {
    it("is let go of, so that no connection stays open", async () => {
        let open = 0;
        const endless = (status: number, type: string) => {
            open++;
            return new Response(new ReadableStream({ start: (sends) => sends.enqueue(new TextEncoder().encode("\n<html>")), cancel: () => void open-- }), { status, headers: { "content-type": type } });
        };
        for (const [status, type, is] of [[200, "text/html", ""], [404, "text/plain", ""], [410, "text/html", ""], [500, "text/plain", null], [403, "text/html", null]] as const) {
            const doFetch = (async () => endless(status, type)) as typeof fetch;
            expect((await readOwnRobots(new URL("http://shop.example/"), "inner", new Headers(), doFetch))?.text ?? null, `${status} ${type}`).toBe(is);
            expect(await ownStatus(new URL("http://shop.example/"), "/x", "inner", new Headers(), doFetch)).toBe(status);
            expect(open, `${status} ${type}`).toBe(0);
        }
    });
});

describe("the word that the plugin's own questions carry", () => {
    it("is worth something for two minutes, on this website alone, and is no word of anybody else's", async () => {
        const at = 1_800_000_000_000;
        const word = await innerTokenAt(SITE_KEY, at).value;
        for (const [later, isTaken] of [[0, true], [29_000, true], [120_000, true], [150_000, false], [3_600_000, false], [-120_000, true], [-150_000, false]] as [number, boolean][]) {
            expect(await isInnerToken(SITE_KEY, word, at + later), String(later)).toBe(isTaken);
        }
        expect(await innerTokenAt(SITE_KEY, at + 30_000).value).not.toBe(word);
        for (const guess of [null, "", "guessed", word.slice(0, -1), `${word}0`, word.toUpperCase(), `zzzzzzzzz-${word.split("-")[1]}`, `0-${word.split("-")[1]}`]) {
            expect(await isInnerToken(SITE_KEY, guess, at), String(guess)).toBe(false);
        }
        expect(await isInnerToken("cd_another", word, at)).toBe(false);
    });

    it("is changed by a plugin that runs for days, and taken from another copy of it", async () => {
        let clock = 1_800_000_000_000;
        const [one, other] = [0, 1].map(() => createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fakeMaze().fetch, now: () => clock, ...quiet }));
        const early = await one.innerToken();
        expect(await one.innerToken()).toBe(early);
        expect(await other.isInner(new Headers({ [INNER_HEADER]: early }))).toBe(true);
        clock += 86_400_000;
        const late = await one.innerToken();
        expect(late).not.toBe(early);
        expect([await other.isInner(new Headers({ [INNER_HEADER]: late })), await other.isInner(new Headers({ [INNER_HEADER]: early })), await other.isInner(new Headers())]).toEqual([true, false, false]);
    });
});

describe("where the plugin's own questions can go", () => {
    const SHOP = new URL("https://shop.example/some/page?x=1");
    const NOBODY = { address: "", site: "" };

    it("only ever to the website itself", () => {
        expect(ownAddress(SHOP, "/api/admin/export")?.href).toBe("https://shop.example/api/admin/export");
        expect(ownAddress(new URL("http://127.0.0.1:3100/"), "/x.js.map")?.href).toBe("http://127.0.0.1:3100/x.js.map");
        // What could be mistaken for a query or the end of the address stays part of the path.
        expect(ownAddress(SHOP, "/a?b#c")?.href).toBe("https://shop.example/a%3Fb%23c");
        // A path that could be read as another host is not asked for at all.
        for (const elsewhere of ["//evil.example/x.js.map", "///evil.example/x", "/\\evil.example/x", "\\\\evil.example", "https://evil.example/x", "evil.example/x", "", "/a b"]) {
            expect(ownAddress(SHOP, elsewhere), elsewhere).toBeNull();
        }
    });

    it("never carries the plugin's own mark to another host, whatever address is asked for", async () => {
        const asked: string[] = [];
        const doFetch = (async (input: RequestInfo | URL) => {
            asked.push(String(input));
            return new Response("not found", { status: 404 });
        }) as typeof fetch;
        for (const elsewhere of ["//evil.example/x.js.map", "/\\evil.example/x.js.map", "https://evil.example/x.js.map"]) {
            expect(await ownStatus(SHOP, elsewhere, "inner-token", new Headers(), doFetch)).toBeNull();
            expect(await outsideAnswer(SHOP, elsewhere, "GET", "", NOBODY, "inner-token", new Headers(), doFetch)).toBeNull();
            expect(await sentAnswer(SHOP, elsewhere, "application/json", "{}", NOBODY, undefined, "inner-token", new Headers(), doFetch)).toBeNull();
        }
        expect(asked).toEqual([]);
    });

    it("asks the website about no address that could be read as another host, and is not put off asking by one", async () => {
        const maze = fakeMaze(pack({ traps: ["/openapi.json", "//evil.example/openapi.json"] }));
        const asked: string[] = [];
        const own = async (pathname: string) => {
            asked.push(pathname);
            return 404;
        };
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet });
        const from = { clientIp: "203.0.113.9", own };
        // Named like something worth stealing, on the way to another host: the website's to answer, and nobody is asked.
        expect(await plugin.handle(visit("//evil.example/main.js.map"), from)).toBeNull();
        expect(await plugin.handle(visit("//evil.example/openapi.json"), from)).toBeNull();
        expect(asked).toEqual([]);
        expect(mazeCalls(maze)).toHaveLength(0);
        // Asking about a real one still works straight after.
        expect(await plugin.handle(visit("/openapi.json"), from)).not.toBeNull();
        expect(asked).toEqual(["/openapi.json"]);
    });

    it("passes on only the kind of answer and the language a browser asks for, written the way browsers write them", async () => {
        const sent: Headers[] = [];
        const doFetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
            sent.push(new Headers(init?.headers));
            return new Response("page");
        }) as typeof fetch;
        const from = new Headers({
            accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
            "accept-language": "es-MX,es;q=0.9,en;q=0.8",
            rsc: "anything at all",
            "next-router-state-tree": '["",{"children":["x"]}]',
            cookie: "session=its-own; NEXT_LOCALE=es; theme=<b>; _csrf=abcdefgh1234; xsrf='--",
            authorization: "Bearer stolen",
            "x-forwarded-for": "127.0.0.1",
            "x-api-key": "k",
            "user-agent": "agent/1.0",
        });
        await outsideAnswer(SHOP, "/pricing", "GET", "?page=2", { address: "203.0.113.9", site: "" }, "inner-token", from, doFetch);
        expect(Object.fromEntries(sent[0].entries())).toEqual({
            accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
            "accept-language": "es-MX,es;q=0.9,en;q=0.8",
            // And what goes with the website's own forms: a page is made for the one that is shown.
            cookie: "NEXT_LOCALE=es; _csrf=abcdefgh1234",
            rsc: "1",
            "user-agent": "agent/1.0",
            // Whose request it is, by the word of whoever vouches for it, and not by the visitor's own.
            "x-forwarded-for": "203.0.113.9",
            [INNER_HEADER]: "inner-token",
        });
        // Written any other way, it is left out.
        await outsideAnswer(SHOP, "/pricing", "GET", "", NOBODY, "inner-token", new Headers({ accept: "text/html\"><script>", "accept-language": "${jndi:x}", "user-agent": "agent/1.0 ${jndi:ldap://x}'\"<b>" }), doFetch);
        expect([sent[1].get("accept"), sent[1].get("accept-language"), sent[1].get("user-agent"), sent[1].get("x-forwarded-for")]).toEqual([null, null, "agent/1.0 jndi:ldap://xb", "192.0.2.1"]);
    });
});

describe("Next.js proxy", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("does nothing at all until a site key is set", async () => {
        const maze = fakeMaze();
        const run = mazeProxy({ endpoint: ENDPOINT, fetch: maze.fetch });
        expect(await run(visit("/.env"))).toBeUndefined();
        expect(maze.calls).toEqual([]);
        expect(await proxy(visit("/.env"))).toBeUndefined();
    });

    it("gives the root layout its hidden markup, and never holds a page up or breaks one", async () => {
        // Not set up yet: nothing.
        expect(await tunnels()).toBe("");

        // What a page carries once the maze's list is at hand. The first page of a plugin that
        // has just started may go out without it: nobody is made to wait for the list.
        const carried = async (page: () => Promise<string>) => {
            for (let tries = 0; tries < 200; tries++) {
                const markup = await page();
                if (markup !== "") {
                    return markup;
                }
                await new Promise((resolve) => setTimeout(resolve, 10));
            }
            return "";
        };
        const maze = fakeMaze();
        const page = mazeTunnels({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const markup = await carried(page);
        expect(markup).toContain(`"${KEYS}"`);
        expect(markup).toContain(`<!-- TODO: remove ${STAGING} before launch -->`);

        // A page somebody is waiting for never waits for the maze service, however soon it would answer:
        // it goes out without the markup, and the next one has it.
        const slow = fakeMaze();
        slow.packResponse = () => new Promise((resolve) => setTimeout(() => resolve(Response.json(pack())), 60));
        const waitedFor = mazeTunnels({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: slow.fetch });
        const began = Date.now();
        expect(await waitedFor()).toBe("");
        expect(Date.now() - began).toBeLessThan(40);
        expect(await carried(waitedFor)).toContain(`"${KEYS}"`);

        // While the website is built nobody is waiting: a page made then waits for the list and carries it from the start.
        vi.stubEnv("NEXT_PHASE", "phase-production-build");
        const built = fakeMaze();
        built.packResponse = () => new Promise((resolve) => setTimeout(() => resolve(Response.json(pack())), 400));
        expect(await mazeTunnels({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: built.fetch })()).toContain(`"${KEYS}"`);
        vi.unstubAllEnvs();

        // And one that fails: the page goes out without it.
        const broken = fakeMaze();
        broken.packResponse = () => {
            throw new Error("down");
        };
        expect(await mazeTunnels({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: broken.fetch, ...quiet })()).toBe("");
    });

    it("is offered under the names both old and new Next.js look for", () => {
        expect(middleware).toBe(proxy);
    });

    it("reads the key from the environment, answers entrances and lets pages through", async () => {
        vi.stubEnv("CANTIC_SITE_KEY", SITE_KEY);
        vi.stubEnv("CANTIC_ENDPOINT", ENDPOINT);
        const maze = fakeMaze();
        const run = mazeProxy({ fetch: maze.fetch });

        expect(await run(visit("/pricing"))).toBeUndefined();
        const response = await run(visit("/.env", { "x-forwarded-for": "203.0.113.9, 10.0.0.1" }));
        expect(await response?.text()).toBe("SECRET=fake_123");
        expect(mazeCalls(maze)[0].body?.ip).toBe("203.0.113.9");
        expect(maze.calls[0].client).toBe(`${VERSION} next`);
    });

    it("hands the platform the report to finish later while watching", async () => {
        const maze = fakeMaze(pack({ mode: "watch" }));
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const later: Promise<unknown>[] = [];
        expect(await run(visit("/.env"), { waitUntil: (task) => void later.push(task) })).toBeUndefined();
        // The list that was fetched for it, and the report.
        expect(later).toHaveLength(2);
        await Promise.all(later);
    });

    it("tells the platform of a newer list that is on its way, so that it is not cut off when the visitor is served", async () => {
        let clock = Date.now();
        const maze = fakeMaze();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock });
        await plugin.matches("/");
        await settled();
        clock += 301_000;
        // The platform stops everything it was not told of. A list that never comes is given up on.
        const answer = maze.packResponse;
        maze.packResponse = () => new Promise<Response>(() => undefined);
        const later: Promise<unknown>[] = [];
        const context = { clientIp: "203.0.113.9", waitUntil: (task: Promise<unknown>) => void later.push(task) };
        expect(await plugin.handle(visit("/pricing"), context)).toBeNull();
        expect(later).toHaveLength(1);
        const lists = () => maze.calls.filter((call) => call.path === "/v1/pack").length;
        expect(lists()).toBe(2);
        await plugin.handle(visit("/pricing"), context);
        expect(lists()).toBe(2);
        clock += 31_000;
        maze.packResponse = answer;
        await plugin.handle(visit("/pricing"), context);
        expect(lists()).toBe(3);
    });

    it("shows a held visitor the site's own answer as an outsider gets it, and reports without making it wait", async () => {
        const maze = fakeMaze();
        const asked: Request[] = [];
        const fetchBoth = (async (input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).startsWith(ENDPOINT)) {
                return maze.fetch(input, init);
            }
            const request = new Request(String(input), init);
            asked.push(request);
            return new URL(request.url).pathname === "/account"
                ? new Response(null, { status: 307, headers: { location: "/login" } })
                : new Response("<h1>Pricing</h1>", { headers: { "content-type": "text/html", "set-cookie": "anon=1" } });
        }) as typeof fetch;
        // On Vercel, which writes whose request it is into X-Real-IP itself.
        vi.stubEnv("VERCEL", "1");
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fetchBoth });
        const later: Promise<unknown>[] = [];
        const event = { waitUntil: (task: Promise<unknown>) => void later.push(task) };
        const intruder = { "x-real-ip": "203.0.113.9", cookie: "session=its-own", "accept-language": "es", rsc: "1" };

        const shown = await run(visit("/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", intruder), event);
        expect(await shown?.text()).toBe("<h1>Pricing</h1>");
        expect(shown?.headers.get("set-cookie")).toBe("anon=1");
        // The site was asked for the plain address: no cookie, no query, only what kind of answer is wanted.
        expect(asked).toHaveLength(1);
        expect(asked[0].url).toBe("https://shop.acme-store.com/pricing");
        expect(await isInnerToken(SITE_KEY, asked[0].headers.get(INNER_HEADER), Date.now())).toBe(true);
        expect(asked[0].headers.get("cookie")).toBeNull();
        expect(asked[0].headers.get("accept-language")).toBe("es");
        expect(asked[0].headers.get("rsc")).toBe("1");
        // The report is the platform's to finish, as the very first list may be: the visitor did not wait for it.
        expect(later.length).toBeGreaterThanOrEqual(1);
        await Promise.all(later);
        expect(mazeCalls(maze)[0].body).toMatchObject({ path: "/pricing", held: true, observe: true, tripped: ["traversal"] });

        // Where the site sends an outsider on, the address is made whole for Next.js.
        const moved = await run(visit("/account", intruder), event);
        expect([moved?.status, moved?.headers.get("location")]).toEqual([307, "https://shop.acme-store.com/login"]);

        // The plugin's own question to the site is the site's to answer.
        expect(await run(visit("/pricing", { [INNER_HEADER]: asked[0].headers.get(INNER_HEADER) ?? "", "x-real-ip": "203.0.113.9" }))).toBeUndefined();
    });

    /** A site that answers every address, and a proxy in front of it: whether a visitor is held shows in whether it is asked signed out. */
    function heldOrNot(options: Parameters<typeof mazeProxy>[0] = {}) {
        const maze = fakeMaze();
        const fetchBoth = (async (input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : new Response("the outside view"))) as typeof fetch;
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fetchBoth, ...quiet, ...options });
        const trick = (headers: Record<string, string>) => run(visit("/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", headers));
        const isHeld = async (headers: Record<string, string>) => (await run(visit("/pricing", headers))) !== undefined;
        return { maze, trick, isHeld };
    }

    it("leaves the website's own addresses alone when the owner's setting says so", async () => {
        vi.stubEnv("VERCEL", "1");
        vi.stubEnv("CANTIC_HUNT", "off");
        const { maze, trick, isHeld } = heldOrNot();
        expect(await trick({ "x-real-ip": "203.0.113.9" })).toBeUndefined();
        expect(await isHeld({ "x-real-ip": "203.0.113.9" })).toBe(false);
        expect(mazeCalls(maze)).toHaveLength(0);
    });

    it("only watches when the owner's setting says so: the trick goes through, and the service is told", async () => {
        vi.stubEnv("VERCEL", "1");
        vi.stubEnv("CANTIC_HUNT", "watch");
        const { maze, trick, isHeld } = heldOrNot();
        expect(await trick({ "x-real-ip": "203.0.113.9" })).toBeUndefined();
        expect(await isHeld({ "x-real-ip": "203.0.113.9" })).toBe(false);
        expect(mazeCalls(maze)[0].body).toMatchObject({ path: "/pricing", held: false, watch: true, observe: true, tripped: ["traversal"] });
    });

    it("takes whose request it is from Vercel's own word, and from nothing the sender wrote", async () => {
        vi.stubEnv("VERCEL", "1");
        const { maze, trick, isHeld } = heldOrNot();
        // The sender claims to be somebody else, three ways. Vercel says where it really came from.
        const forged = { "x-real-ip": "203.0.113.9", "cf-connecting-ip": "198.51.100.50", "x-forwarded-for": "198.51.100.50", "true-client-ip": "198.51.100.50" };
        await trick(forged);
        expect(mazeCalls(maze)[0].body?.ip).toBe("203.0.113.9");
        expect(await isHeld({ "x-real-ip": "203.0.113.9" })).toBe(true);
        // The visitor it tried to get held is untouched.
        expect(await isHeld({ "x-real-ip": "198.51.100.50" })).toBe(false);
    });

    it("takes Cloudflare's word for whose request it is only when the request came through Cloudflare", async () => {
        vi.stubEnv("VERCEL", "1");
        const { maze, trick, isHeld } = heldOrNot();
        const throughCloudflare = { "x-real-ip": "172.71.10.10", "cf-connecting-ip": "203.0.113.9" };
        await trick(throughCloudflare);
        expect(mazeCalls(maze)[0].body?.ip).toBe("203.0.113.9");
        expect(await isHeld(throughCloudflare)).toBe(true);
        // Another visitor through the very same Cloudflare address is somebody else.
        expect(await isHeld({ "x-real-ip": "172.71.10.10", "cf-connecting-ip": "198.51.100.7" })).toBe(false);
        // Through Cloudflare but without its word: nobody in particular, so nobody is held.
        await trick({ "x-real-ip": "172.71.10.11" });
        expect(await isHeld({ "x-real-ip": "172.71.10.11" })).toBe(false);
    });

    it("holds nobody on a host that does not say whose request it is, until the owner says how many proxies stand in front", async () => {
        vi.stubEnv("CANTIC_SITE_URL", "https://shop.acme-store.com");
        const anywhere = heldOrNot();
        const claimed = { "x-forwarded-for": "203.0.113.9", "x-real-ip": "203.0.113.9" };
        // The sure sign is still shown only the outside view.
        expect(await (await anywhere.trick(claimed))?.text()).toBe("the outside view");
        expect(mazeCalls(anywhere.maze)[0].body).toMatchObject({ ip: "203.0.113.9", visitor: "", address: "" });
        expect(await anywhere.isHeld(claimed)).toBe(false);

        // One proxy of the owner's own: it adds the address it was reached from at the end, after whatever the sender wrote.
        for (const told of [heldOrNot({ trustProxy: true }), heldOrNot({ trustProxy: 1 }), (vi.stubEnv("CANTIC_TRUST_PROXY", "1"), heldOrNot())]) {
            await told.trick({ "x-forwarded-for": "198.51.100.50, 203.0.113.9" });
            expect(mazeCalls(told.maze)[0].body?.ip).toBe("203.0.113.9");
            expect(await told.isHeld({ "x-forwarded-for": "203.0.113.9" })).toBe(true);
            expect(await told.isHeld({ "x-forwarded-for": "198.51.100.50" })).toBe(false);
        }
        vi.stubEnv("CANTIC_TRUST_PROXY", undefined);
        // Two of them: the one before last.
        const two = heldOrNot({ trustProxy: 2 });
        await two.trick({ "x-forwarded-for": "198.51.100.50, 203.0.113.9, 10.0.0.2" });
        expect(mazeCalls(two.maze)[0].body?.ip).toBe("203.0.113.9");
        expect(await two.isHeld({ "x-forwarded-for": "203.0.113.9, 10.0.0.2" })).toBe(true);
    });

    it("hands a question of its own on without the word that it is one, also through a proxy of the website's own", async () => {
        const options = { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fakeMaze().fetch, ...quiet };
        /** One such question, the way Next.js hands it to a proxy. It has all that a visitor's own request had. */
        const question = async () => {
            const headers = { [INNER_HEADER]: await innerTokenAt(SITE_KEY, Date.now()).value, cookie: "session=1", "x-anything": "else" };
            return Object.assign(visit("/debug", headers), { cookies: { getAll: () => [{ name: "session" }], delete: vi.fn(), set: vi.fn() } });
        };
        // The website's code may show its visitor all that it was sent.
        const says = (answer: Response | null | undefined | void) => [...(answer?.headers ?? [])].filter(([name]) => name !== "x-guard" && name !== "set-cookie").sort();
        const WITHOUT = [
            ["x-middleware-next", "1"],
            ["x-middleware-override-headers", "cookie,user-agent,x-anything"],
            ["x-middleware-request-cookie", "session=1"],
            ["x-middleware-request-user-agent", "agent/1.0"],
            ["x-middleware-request-x-anything", "else"],
        ];
        expect(says(await mazeProxy(options)(await question()))).toEqual(WITHOUT);

        const seen: (string | null)[] = [];
        const guard = mazeFirst((request: Request) => {
            seen.push(request.headers.get(INNER_HEADER), request.headers.get("cookie"));
            return new Response(null, { headers: { "x-middleware-next": "1", "x-guard": "was here", "set-cookie": "session=2" } });
        }, undefined, options);
        const guarded = await guard(await question());
        expect(seen).toEqual([null, "session=1"]);
        expect(says(guarded)).toEqual(WITHOUT);
        // It is asked as about any other request: what it says itself, and a sign-in it gives anew, stay as they are.
        expect([guarded?.headers.get("x-guard"), guarded?.headers.get("set-cookie")]).toEqual(["was here", "session=2"]);
        const refuses = mazeFirst(() => new Response("no", { status: 403 }), undefined, options);
        expect(await (await refuses(await question()))?.text()).toBe("no");
    });

    it("adds every entrance to the site's own robots.txt, which it asks the site for", async () => {
        vi.stubEnv("CANTIC_SITE_URL", "https://shop.acme-store.com");
        const maze = fakeMaze();
        const asked: Request[] = [];
        let site: () => Response = () => new Response("User-agent: *\nDisallow: /cart\n", { headers: { "content-type": "text/plain" } });
        const fetchBoth = (async (input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).startsWith(ENDPOINT)) {
                return maze.fetch(input, init);
            }
            asked.push(new Request(String(input), init));
            return site();
        }) as typeof fetch;
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fetchBoth });

        const merged = await run(visit("/robots.txt"));
        expect(await merged?.text()).toBe(WITH_ENTRANCES);
        expect(asked[0].url).toBe("https://shop.acme-store.com/robots.txt");
        expect(await isInnerToken(SITE_KEY, asked[0].headers.get(INNER_HEADER), Date.now())).toBe(true);

        // Its own inner request, and anybody's with a wrong mark, is not answered a second time.
        expect(await run(visit("/robots.txt", { [INNER_HEADER]: asked[0].headers.get(INNER_HEADER) ?? "" }))).toBeUndefined();
        expect(await (await run(visit("/robots.txt", { [INNER_HEADER]: "guessed" })))?.text()).toContain(ADMIN);

        site = () => new Response("not found", { status: 404 });
        expect(await (await run(visit("/robots.txt")))?.text()).toBe(ALL_ENTRANCES);
        site = () => new Response("<html>home</html>", { headers: { "content-type": "text/html" } });
        expect(await (await run(visit("/robots.txt")))?.text()).not.toContain("<html>");
        // When the site cannot be asked, its robots.txt is left exactly as it is.
        site = () => new Response("oops", { status: 502 });
        expect(await run(visit("/robots.txt"))).toBeUndefined();
        site = () => {
            throw new Error("offline");
        };
        expect(await run(visit("/robots.txt"))).toBeUndefined();
        expect(await run(visit("/robots.txt", {}, "POST"))).toBeUndefined();
    });

    it("asks the website itself before it believes an address without a mark", async () => {
        vi.stubEnv("CANTIC_SITE_URL", "https://shop.acme-store.com");
        const maze = fakeMaze(pack({ traps: ["/openapi.json", "/graphql"] }));
        const asked: Request[] = [];
        const fetchBoth = (async (input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).startsWith(ENDPOINT)) {
                return maze.fetch(input, init);
            }
            asked.push(new Request(String(input), init));
            return String(input).endsWith("/graphql") ? new Response('{"errors":[]}', { status: 400 }) : new Response("not found", { status: 404 });
        }) as typeof fetch;
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fetchBoth });
        // A plugin that has just started lets its first visitor through and fetches its list meanwhile.
        expect(await run(visit("/"))).toBeUndefined();
        await settled();
        asked.length = 0;

        expect(await (await run(visit("/openapi.json")))?.text()).toBe("SECRET=fake_123");
        expect(await run(visit("/graphql", {}, "POST", "{}"))).toBeUndefined();
        // Under its API the website answers the request itself, once, and that is what goes back.
        expect(await (await run(visit("/graphql")))?.text()).toBe('{"errors":[]}');
        expect(asked.map((request) => request.url)).toEqual(["https://shop.acme-store.com/openapi.json", "https://shop.acme-store.com/graphql"]);
        expect(await isInnerToken(SITE_KEY, asked[0].headers.get(INNER_HEADER), Date.now())).toBe(true);
        expect(asked[0].headers.get("user-agent")).toBe("agent/1.0");
        expect(mazeCalls(maze).map((call) => call.body?.path)).toEqual(["/openapi.json"]);
    });

    it("never asks anything of an address that only the visitor's request names", async () => {
        const run = async (settings: Record<string, string>, options: Parameters<typeof mazeProxy>[0] = {}) => {
            for (const name of ["VERCEL", "PORT", "__NEXT_PRIVATE_ORIGIN", "NETLIFY", "SITE_ID", "URL", "CF_PAGES_URL", "CANTIC_SITE_URL"]) {
                vi.stubEnv(name, settings[name]);
            }
            const maze = fakeMaze(pack({ traps: ["/openapi.json", "/.env"] }));
            const asked: string[] = [];
            const said: string[] = [];
            const doFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
                if (String(input).startsWith(ENDPOINT)) {
                    return maze.fetch(input, init);
                }
                asked.push(String(input));
                return new Response("not found", { status: 404 });
            }) as typeof fetch;
            const proxied = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: doFetch, trustProxy: true, warn: (line) => void said.push(line), ...options });
            const from = { "x-forwarded-for": "203.0.113.9", "user-agent": "curl/8.7" };
            const claimed = (path: string, headers: Record<string, string> = {}) => new Request(`https://elsewhere.example${path}`, { headers: { ...from, ...headers } });
            await proxied(claimed("/"));
            await settled();
            const answers = [await proxied(claimed("/openapi.json")), await proxied(claimed("/robots.txt")), await proxied(claimed("/.env")), await proxied(claimed("/account?x=1", { cookie: "session=its-own" }))];
            return { asked, said: said.filter((line) => line.includes("CANTIC_SITE_URL")), answers };
        };
        // Nobody vouches for an address: nothing is asked, and nothing that only the asking could tell is believed.
        const nowhere = await run({});
        expect(nowhere.asked).toEqual([]);
        expect(nowhere.said).toHaveLength(1);
        expect(nowhere.answers[0]).toBeUndefined();
        expect(await nowhere.answers[2]?.text()).toBe("SECRET=fake_123");
        expect(nowhere.answers[3]?.status, "held, and there is no outside view to be had").toBe(503);
        // The owner's word, or the platform's: that address, whatever the request says.
        for (const [settings, own] of [
            [{ CANTIC_SITE_URL: "https://shop.acme-store.com" }, "https://shop.acme-store.com"],
            // On a server of one's own it is asked there, and not from outside: past what stands in front every visitor would look like the server itself.
            [{ CANTIC_SITE_URL: "https://shop.acme-store.com", __NEXT_PRIVATE_ORIGIN: "http://localhost:3000" }, "http://localhost:3000"],
            [{ CANTIC_SITE_URL: "http://127.0.0.1:4000", __NEXT_PRIVATE_ORIGIN: "http://localhost:3000" }, "http://127.0.0.1:4000"],
            [{ CANTIC_SITE_URL: "http://web:4000", PORT: "3000" }, "http://web:4000"],
            [{ CANTIC_SITE_URL: "https://www.acme-store.com", VERCEL: "1" }, "https://www.acme-store.com"],
            [{ PORT: "3000" }, "http://127.0.0.1:3000"],
            [{ __NEXT_PRIVATE_ORIGIN: "http://localhost:3000", PORT: "4000" }, "http://localhost:3000"],
            [{ NETLIFY: "true", URL: "https://shop.netlify.example" }, "https://shop.netlify.example"],
            [{ CF_PAGES_URL: "https://abc.pages.example" }, "https://abc.pages.example"],
        ] as [Record<string, string>, string][]) {
            const known = await run(settings);
            expect(known.asked.length, own).toBeGreaterThan(1);
            expect(known.asked.filter((address) => !address.startsWith(`${own}/`)), own).toEqual([]);
            expect(known.said).toEqual([]);
        }
        expect((await run({ CANTIC_SITE_URL: "javascript:alert(1)" })).asked).toEqual([]);
        expect((await run({ URL: "https://some.other.setting" })).asked).toEqual([]);
        expect((await run({}, { siteUrl: "https://shop.acme-store.com" })).asked[0]).toMatch(/^https:\/\/shop\.acme-store\.com\//);
    });

    it("sends a visitor on with a whole address, as Next.js wants it, and only ever on this same website", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => answer("", 307, [["location", `${HIDDEN}graphql?x=1`]]);
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const moved = await run(visit(ADMIN, {}, "POST", "{}"));
        expect(moved?.status).toBe(307);
        expect(moved?.headers.get("location")).toBe(`https://shop.acme-store.com${HIDDEN}graphql?x=1`);
        // Elsewhere is not somewhere the maze can send anybody: the header is gone before it gets here.
        maze.mazeResponse = () => answer("", 307, [["location", "https://evil.example/"]]);
        expect((await run(visit(ADMIN)))?.headers.get("location")).toBeNull();
        maze.mazeResponse = () => answer("", 307, [["location", "//evil.example/x"]]);
        expect((await run(visit(ADMIN)))?.headers.get("location")).toBeNull();
        // An answer that sends nobody anywhere is passed on as it is.
        maze.mazeResponse = () => answer("SECRET=fake_123");
        expect(await (await run(visit(ADMIN)))?.text()).toBe("SECRET=fake_123");
    });

    it("reads what the owner said never to hand over from the website's settings", async () => {
        vi.stubEnv("CANTIC_SITE_KEY", SITE_KEY);
        vi.stubEnv("CANTIC_ENDPOINT", ENDPOINT);
        vi.stubEnv("CANTIC_NEVER", "/api/, /.env");
        vi.stubEnv("CANTIC_SESSION_COOKIES", "__session");
        const maze = fakeMaze();
        const run = mazeProxy({ fetch: maze.fetch, ...quiet });
        expect(await run(visit("/.env"))).toBeUndefined();
        expect(await run(visit(`${HIDDEN}records`))).toBeUndefined();
        expect(await run(visit(ADMIN, { cookie: "__session=abc" }))).toBeUndefined();
        expect(mazeCalls(maze)).toHaveLength(0);
        expect(await run(visit(ADMIN))).not.toBeUndefined();
    });

    it("goes in front of a proxy the website already has, which then runs only where it used to", async () => {
        const maze = fakeMaze();
        const seen: string[] = [];
        const events: unknown[] = [];
        const signInFirst = (request: Request, event?: { waitUntil?(task: Promise<unknown>): void }) => {
            seen.push(new URL(request.url).pathname);
            events.push(event);
            return Response.redirect("https://shop.acme-store.com/sign-in", 307);
        };
        const run = mazeFirst(signInFirst, (pathname) => pathname.startsWith("/dashboard"), { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });

        // An intruder walks into the maze before anything sends it to a sign-in page.
        expect(await (await run(visit("/.env")))?.text()).toBe("SECRET=fake_123");
        expect(await (await run(visit(`${HIDDEN}records`)))?.text()).toBe("SECRET=fake_123");
        expect(seen).toEqual([]);
        // The website's own function still runs where it used to, with what Next.js gave it,
        const event = { waitUntil: () => undefined };
        expect((await run(visit("/dashboard/orders"), event))?.status).toBe(307);
        expect(seen).toEqual(["/dashboard/orders"]);
        expect(events).toEqual([event]);
        // and nowhere else, though every address now passes through this file.
        expect(await run(visit("/pricing"))).toBeUndefined();
        expect(seen).toHaveLength(1);

        // Without the second argument it runs everywhere, as a file without a matcher does.
        const everywhere = mazeFirst(signInFirst, undefined, { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        expect((await everywhere(visit("/pricing")))?.status).toBe(307);
        expect(await (await everywhere(visit("/.env")))?.text()).toBe("SECRET=fake_123");
        // A function that answers with nothing lets Next.js carry on.
        const quietly = mazeFirst(async () => undefined, undefined, { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        expect(await quietly(visit("/pricing"))).toBeUndefined();
    });

    it("never breaks the site, whatever goes wrong inside", async () => {
        const run = mazeProxy({
            siteKey: SITE_KEY,
            endpoint: ENDPOINT,
            fetch: (() => {
                throw new Error("boom");
            }) as unknown as typeof fetch,
            ...quiet,
        });
        expect(await run(visit("/"))).toBeUndefined();
        expect(await run(visit("/api/orders", { cookie: "session=1" }, "POST", '{"email":"ana@mail.net"}'))).toBeUndefined();
        // What nobody asks for but to look for a way in is not given to anybody, whatever else is broken.
        expect((await run(visit("/.env")))?.status).toBe(503);
    });
});

describe("Cloudflare Worker", () => {
    const sitePage = () => new Response("<html><body><h1>Shop</h1></body></html>", { headers: { "content-type": "text/html; charset=utf-8" } });

    afterEach(() => {
        delete (globalThis as { HTMLRewriter?: unknown }).HTMLRewriter;
    });

    it("passes everything to the site until a key is set", async () => {
        const worker = withMaze({ origin: async () => sitePage() });
        expect(await (await worker.fetch(visit("/.env"), {})).text()).toContain("Shop");
    });

    it("keeps nobody waiting for its list, however long the service takes", async () => {
        const maze = fakeMaze();
        let arrives: (list: Response) => void = () => undefined;
        maze.packResponse = () => new Promise<Response>((resolve) => (arrives = resolve));
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin: async () => sitePage() });
        const page = async (address: string) => (await worker.fetch(visit(address), { CANTIC_SITE_KEY: SITE_KEY })).text();
        expect(await page("/")).toContain("Shop");
        arrives(Response.json(pack()));
        await settled();
        await settled();
        expect(await page("/.env")).toBe("SECRET=fake_123");
    });

    it("answers entrances itself and passes pages to the site", async () => {
        const maze = fakeMaze();
        const origin = vi.fn(async () => sitePage());
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin });

        const trapped = await worker.fetch(visit("/.env", { "cf-connecting-ip": "203.0.113.9" }), { CANTIC_SITE_KEY: SITE_KEY });
        expect(await trapped.text()).toBe("SECRET=fake_123");
        expect(origin).not.toHaveBeenCalled();
        expect(mazeCalls(maze)[0].body?.ip).toBe("203.0.113.9");
        expect(maze.calls[0].client).toBe(`${VERSION} cloudflare`);

        expect(await (await worker.fetch(visit("/pricing"), { CANTIC_SITE_KEY: SITE_KEY })).text()).toContain("Shop");
        expect(origin).toHaveBeenCalledTimes(1);
    });

    it("may be the website itself, which answers with all that it was given", async () => {
        const maze = fakeMaze(pack({ traps: ["/openapi.json"] }));
        const kept: Promise<unknown>[] = [];
        const ctx = { waitUntil: (task: Promise<unknown>) => void kept.push(task) };
        const env = { CANTIC_SITE_KEY: SITE_KEY, SHOP: "Acme" };
        const site = {
            fetch(request: Request, given: { SHOP: string }, context: typeof ctx) {
                context.waitUntil(Promise.resolve());
                const { pathname } = new URL(request.url);
                return new Response(`${given.SHOP} at ${pathname}`, { status: pathname === "/openapi.json" ? 404 : 200 });
            },
        };
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin: (request, given, context) => site.fetch(request, given, context) });
        expect(await (await worker.fetch(visit("/pricing"), env, ctx)).text()).toBe("Acme at /pricing");
        await settled();
        // Its own answer to a question of the plugin's decides that this address is the maze's.
        const before = kept.length;
        expect(await (await worker.fetch(visit("/openapi.json"), env, ctx)).text()).toBe("SECRET=fake_123");
        expect(kept.length).toBeGreaterThan(before);
        expect(await (await withMaze({ origin: site.fetch }).fetch(visit("/.env"), { ...env, CANTIC_SITE_KEY: "" }, ctx)).text()).toBe("Acme at /.env");
    });

    it("shows a held visitor the website behind it as an outsider gets it", async () => {
        const maze = fakeMaze();
        const asked: Request[] = [];
        const origin = async (request: Request) => {
            asked.push(request);
            return new Response(`the site at ${new URL(request.url).pathname}${new URL(request.url).search}`, { headers: { "set-cookie": "anon=1" } });
        };
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin });
        const intruder = { "cf-connecting-ip": "203.0.113.9", cookie: "session=its-own", "accept-language": "es" };

        const shown = await worker.fetch(visit("/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", intruder), { CANTIC_SITE_KEY: SITE_KEY });
        expect(await shown.text()).toBe("the site at /pricing");
        expect(shown.headers.get("set-cookie")).toBe("anon=1");
        expect(asked).toHaveLength(1);
        expect([asked[0].headers.has(INNER_HEADER), asked[0].headers.get("x-forwarded-for")]).toEqual([false, "203.0.113.9"]);
        expect([asked[0].headers.get("cookie"), asked[0].headers.get("accept-language")]).toEqual([null, "es"]);
        expect(mazeCalls(maze)[0].body).toMatchObject({ path: "/pricing", held: true, observe: true, tripped: ["traversal"] });

        // Somebody else gets the site as it is, query and cookie and all.
        const real = await worker.fetch(visit("/pricing?plan=pro", { "cf-connecting-ip": "198.51.100.7", cookie: "session=real" }), { CANTIC_SITE_KEY: SITE_KEY });
        expect(await real.text()).toBe("the site at /pricing?plan=pro");
        expect(asked[1].headers.get("cookie")).toBe("session=real");
    });

    it("asks the website behind it before it believes an address without a mark", async () => {
        const maze = fakeMaze(pack({ traps: ["/openapi.json", "/graphql"] }));
        const asked: Request[] = [];
        const origin = async (request: Request) => {
            asked.push(request);
            return new URL(request.url).pathname === "/graphql" ? new Response("the real API") : new Response("the site's own not found", { status: 404 });
        };
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin });
        // A plugin that has just started lets its first visitor through and fetches its list meanwhile.
        await worker.fetch(visit("/"), { CANTIC_SITE_KEY: SITE_KEY });
        await settled();
        asked.length = 0;

        expect(await (await worker.fetch(visit("/openapi.json"), { CANTIC_SITE_KEY: SITE_KEY })).text()).toBe("SECRET=fake_123");
        expect(await (await worker.fetch(visit("/graphql"), { CANTIC_SITE_KEY: SITE_KEY })).text()).toBe("the real API");
        expect(await (await worker.fetch(visit("/graphql", {}, "POST", "{}"), { CANTIC_SITE_KEY: SITE_KEY })).text()).toBe("the real API");
        expect(mazeCalls(maze).map((call) => call.body?.path)).toEqual(["/openapi.json"]);
        // Asked once, and then the real request itself. Under its API there is only that one, and what is sent somewhere is the website's without a question.
        expect(asked.map((request) => `${request.method} ${new URL(request.url).pathname}`)).toEqual(["GET /openapi.json", "GET /graphql", "POST /graphql"]);

        // Where the website turns out to have nothing under its API, the maze answers in its place: that has not gone out yet.
        asked.length = 0;
        maze.mazeResponse = () => Response.json({ status: 200, headers: [["content-type", "application/json"]], bodyBase64: btoa('{"data":[]}') });
        expect(await (await worker.fetch(visit("/api/admin/export", { "cf-connecting-ip": "198.51.100.40" }), { CANTIC_SITE_KEY: SITE_KEY })).text()).toBe('{"data":[]}');
        expect(asked.map((request) => `${request.method} ${new URL(request.url).pathname}`)).toEqual(["GET /api/admin/export"]);

        const down = withMaze({
            endpoint: ENDPOINT,
            fetch: maze.fetch,
            origin: async (request: Request) => {
                if (request.method === "GET") {
                    throw new Error("origin unreachable");
                }
                return new Response("the real API");
            },
        });
        expect(await (await down.fetch(visit("/graphql", {}, "POST", "{}"), { CANTIC_SITE_KEY: SITE_KEY, CANTIC_NEVER: "/openapi.json" })).text()).toBe("the real API");
        expect(mazeCalls(maze)).toHaveLength(2);
    });

    it("finishes the report after answering while watching", async () => {
        const maze = fakeMaze(pack({ mode: "watch" }));
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin: async () => new Response("the site's own not found", { status: 404 }) });
        const later: Promise<unknown>[] = [];
        const response = await worker.fetch(visit("/.env"), { CANTIC_SITE_KEY: SITE_KEY }, { waitUntil: (task) => void later.push(task) });
        expect(response.status).toBe(404);
        // What is left to finish: the list, the report of what walked in, and the note of how the website answered.
        expect(later).toHaveLength(3);
        await Promise.all(later);
        expect(mazeCalls(maze)).toHaveLength(1);
    });

    it("adds the entrances to the site's robots.txt, or supplies one when the site has none", async () => {
        const maze = fakeMaze();
        let robots: Response = new Response("User-agent: *\nDisallow: /cart\n", { headers: { "content-type": "text/plain" } });
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin: async () => robots });

        const merged = await worker.fetch(visit("/robots.txt"), { CANTIC_SITE_KEY: SITE_KEY });
        expect(await merged.text()).toBe(WITH_ENTRANCES);

        robots = new Response("not found", { status: 404 });
        const supplied = await worker.fetch(visit("/robots.txt"), { CANTIC_SITE_KEY: SITE_KEY });
        expect(supplied.status).toBe(200);
        expect(await supplied.text()).toBe(`User-agent: *\nDisallow: ${ADMIN}\nDisallow: ${BACKUP}\n`);

        // Many a website has one that its server calls a page.
        robots = new Response("User-agent: *\nDisallow: /cart\n", { headers: { "content-type": "text/html; charset=utf-8" } });
        const called = await worker.fetch(visit("/robots.txt"), { CANTIC_SITE_KEY: SITE_KEY });
        expect([await called.text(), called.headers.get("content-type")]).toEqual([WITH_ENTRANCES, "text/html; charset=utf-8"]);

        // A website that answers every address with its home page has none.
        robots = new Response("<html>home</html>", { headers: { "content-type": "text/html" } });
        const instead = await worker.fetch(visit("/robots.txt"), { CANTIC_SITE_KEY: SITE_KEY });
        expect([await instead.text(), instead.headers.get("content-type")]).toEqual([`User-agent: *\nDisallow: ${ADMIN}\nDisallow: ${BACKUP}\n`, "text/plain; charset=utf-8"]);
        // That it moved, or cannot be had, is said as it is.
        for (const status of [301, 403, 500]) {
            robots = new Response(null, { status });
            expect(await worker.fetch(visit("/robots.txt"), { CANTIC_SITE_KEY: SITE_KEY })).toBe(robots);
        }
    });

    it("says of the site's robots.txt what the site says of it, but not that it is that very text", async () => {
        const its = { "content-type": "text/plain", "cache-control": "public, max-age=3600", "x-shop": "yes", etag: '"abc"', "last-modified": "Tue, 01 Dec 2026 10:00:00 GMT", "content-encoding": "gzip", "content-length": "9" };
        const origin = async () => new Response("User-agent: *\nDisallow: /cart\n", { headers: its });
        const merged = await withMaze({ endpoint: ENDPOINT, fetch: fakeMaze().fetch, origin, ...quiet }).fetch(visit("/robots.txt"), { CANTIC_SITE_KEY: SITE_KEY });
        expect(await merged.text()).toBe(WITH_ENTRANCES);
        expect(Object.fromEntries(merged.headers)).toEqual({ "content-type": "text/plain", "cache-control": "public, max-age=3600", "x-shop": "yes" });
        // Where there is nothing to add it is the site's own to the letter.
        const own = await origin();
        const none = fakeMaze(pack({ advertise: { robots: [], links: [], comments: [] } }));
        expect(await withMaze({ endpoint: ENDPOINT, fetch: none.fetch, origin: async () => own, ...quiet }).fetch(visit("/robots.txt"), { CANTIC_SITE_KEY: SITE_KEY })).toBe(own);
    });

    it("hands on every page of the site just as it is, whatever Cloudflare could do to it on the way", async () => {
        const rewriter = vi.fn();
        (globalThis as { HTMLRewriter?: unknown }).HTMLRewriter = rewriter;
        const maze = fakeMaze();
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin: async () => sitePage() });
        for (const headers of [{}, { "user-agent": "curl/8.7" }] as Record<string, string>[]) {
            const page = await worker.fetch(visit("/", { "cf-connecting-ip": "203.0.113.9", ...headers }), { CANTIC_SITE_KEY: SITE_KEY });
            expect(await page.text()).toBe("<html><body><h1>Shop</h1></body></html>");
        }
        // Somebody who is locked out is shown what a stranger gets, and that is the site's own page as well.
        await worker.fetch(visit(`/pricing?x=1%27+OR+%271%27%3D%271`, { "cf-connecting-ip": "203.0.113.9", "user-agent": "curl/8.7" }), { CANTIC_SITE_KEY: SITE_KEY });
        const held = await worker.fetch(visit("/", { "cf-connecting-ip": "203.0.113.9", "user-agent": "curl/8.7", cookie: "session=1" }), { CANTIC_SITE_KEY: SITE_KEY });
        expect(await held.text()).toBe("<html><body><h1>Shop</h1></body></html>");
        expect(rewriter).not.toHaveBeenCalled();
    });

    it("passes the request to the site when anything inside goes wrong", async () => {
        const worker = withMaze({
            endpoint: ENDPOINT,
            fetch: (() => {
                throw new Error("boom");
            }) as unknown as typeof fetch,
            origin: async () => sitePage(),
            ...quiet,
        });
        expect(await (await worker.fetch(visit("/"), { CANTIC_SITE_KEY: SITE_KEY })).text()).toContain("Shop");
        expect(await (await worker.fetch(visit("/.env"), { CANTIC_SITE_KEY: SITE_KEY })).text()).toContain("Shop");
    });

    it("works with settings that are no text in wrangler.toml", async () => {
        for (const [name, value] of [["CANTIC_FOLLOW", false], ["CANTIC_FOLLOW", 0], ["CANTIC_LOG", true], ["CANTIC_LOG", 1], ["CANTIC_HUNT", true], ["CANTIC_NEVER", ["/api/"]], ["CANTIC_TRIPWIRES", ["/old/"]]] as [string, unknown][]) {
            const worker = withMaze({ endpoint: ENDPOINT, fetch: fakeMaze().fetch, origin: async () => sitePage(), ...quiet });
            const shown = await worker.fetch(visit("/", { "content-type": "text/plain" }, "POST", "hello"), { CANTIC_SITE_KEY: SITE_KEY, [name]: value } as never);
            expect(await shown.text(), `${name} = ${JSON.stringify(value)}`).toContain("Shop");
        }
    });

    it("keeps near it what the owner chose, for the next copy of the Worker that starts while the service is away", async () => {
        const kept = new Map<string, Response>();
        const opened: string[] = [];
        const place = { match: async (address: string) => kept.get(address)?.clone(), put: async (address: string, answer: Response) => void kept.set(address, answer) };
        vi.stubGlobal("caches", { open: async (name: string) => (opened.push(name), place) });
        try {
            const maze = fakeMaze(pack({ watch: false }));
            const copy = (doFetch: typeof fetch, env = {}) => {
                const worker = withMaze({ endpoint: ENDPOINT, fetch: doFetch, origin: async (request) => new Response(request.headers.has("cookie") ? "Ben's page" : "Sign in first."), ...quiet });
                return async (address: string) => {
                    const tasks: Promise<unknown>[] = [];
                    const shown = await worker.fetch(visit(address, { "user-agent": "curl/8", "cf-connecting-ip": "203.0.113.9", cookie: "session=ben" }), { CANTIC_SITE_KEY: SITE_KEY, ...env }, { waitUntil: (task: Promise<unknown>) => void tasks.push(task) });
                    await Promise.all(tasks);
                    return shown.text();
                };
            };
            const caught = async (ask: (address: string) => Promise<string>) => {
                await ask("/.env");
                await ask("/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd");
                return (await ask("/")) === "Sign in first.";
            };
            const DOWN = (async () => Promise.reject(new Error("connect refused"))) as typeof fetch;
            expect(await caught(copy(DOWN)), "nobody has said anything yet").toBe(false);
            await copy(maze.fetch)("/");
            // It lies in a cache of its own, which no visitor is given anything from, under a name that says nothing of the key.
            expect([...new Set(opened)]).toEqual(["cantic-maze"]);
            expect([...kept.keys()]).toEqual([expect.stringMatching(/^https:\/\/maze\.cantic\.ai\/cs_[0-9a-f]{32}\/chosen$/)]);
            // Whichever of the website's names a copy's first visitor comes by, it is one website, and the owner chose once.
            await copy(maze.fetch)("https://www.shop.example.org/");
            expect(kept.size).toBe(1);
            expect(kept.values().next().value?.headers.get("cache-control")).toBe("max-age=2592000");
            maze.packResponse = () => Response.json(pack({ watch: true }));
            await copy(maze.fetch)("/");
            expect(await caught(copy(DOWN)), "watch").toBe(false);
            maze.packResponse = () => Response.json(pack({ watch: false }));
            await copy(maze.fetch)("/");
            expect(await Promise.all([...kept.values()].map((answer) => answer.clone().text()))).toEqual(["lock"]);
            expect(await caught(copy(DOWN)), "lock").toBe(true);
        } finally {
            vi.unstubAllGlobals();
        }
    });
});

describe("Node middleware", () => {
    let server: Server | null = null;
    let parsedBodies: unknown[] = [];
    /** Every request that reached the site itself: its address as sent, and the cookie it carried. */
    let reached: { url: string; cookie: string | undefined }[] = [];

    afterEach(async () => {
        await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
        server = null;
        parsedBodies = [];
        reached = [];
        vi.unstubAllEnvs();
    });

    /** A small site: the plugin first, then something that reads bodies the way a body parser does. */
    async function start(options: Parameters<typeof mazeNode>[0]) {
        const middleware = mazeNode(options);
        server = createServer((req, res) => {
            void middleware(req, res, () => {
                reached.push({ url: req.url ?? "", cookie: req.headers.cookie });
                const marked = req as typeof req & { _body?: boolean; body?: unknown };
                const finish = () => {
                    if (req.url === "/robots.txt") {
                        res.setHeader("content-type", "text/plain");
                        res.end("User-agent: *\nDisallow: /cart\n");
                        return;
                    }
                    res.statusCode = req.url === "/pricing" ? 200 : 404;
                    res.setHeader("content-type", "text/html");
                    res.end(req.url === "/pricing" ? "the real pricing page" : "the site's own not found");
                };
                if (marked._body) {
                    parsedBodies.push(marked.body);
                    finish();
                    return;
                }
                let text = "";
                req.on("data", (chunk: Buffer) => (text += chunk.toString()));
                req.on("end", () => {
                    parsedBodies.push(text);
                    finish();
                });
            });
        });
        await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
        return `http://127.0.0.1:${(server?.address() as AddressInfo).port}`;
    }

    /** Sends the site's own requests to the site and the plugin's to the fake maze. */
    const both = (maze: FakeMaze) =>
        ((input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : fetch(input, init))) as typeof fetch;

    it("answers entrances and hands everything else to the site", async () => {
        const maze = fakeMaze();
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });

        const trapped = await fetch(`${base}/.env`);
        expect(await trapped.text()).toBe("SECRET=fake_123");
        expect(trapped.headers.get("x-powered-by")).toBe("Express");
        expect(await (await fetch(`${base}/pricing`)).text()).toBe("the real pricing page");
        expect(mazeCalls(maze)[0].body?.ip).toBe("127.0.0.1");
        expect(maze.calls[0].client).toBe(`${VERSION} node`);
    });

    it("says of a file of the maze's what a server in Node says of a file, in the order and the spelling it has", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => answer("ref: refs/heads/main", 200, [["accept-ranges", "bytes"], ["content-type", "application/octet-stream"], ["etag", 'W/"14-1a"'], ["last-modified", "Tue, 22 Dec 2026 10:00:00 GMT"], ["www-authenticate", "Basic"]]);
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const said = await new Promise<string[]>((resolve, reject) => {
            get(`${base}/.env`, (got) => {
                got.resume();
                resolve(got.rawHeaders.filter((_, at) => at % 2 === 0));
            }).on("error", reject);
        });
        expect(said.slice(0, 8)).toEqual(["X-Powered-By", "WWW-Authenticate", "X-Frame-Options", "Accept-Ranges", "Cache-Control", "Last-Modified", "ETag", "Content-Type"]);
    });

    it("hands over the body an intruder posts, and leaves a real visitor's body untouched", async () => {
        const maze = fakeMaze();
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });

        await fetch(`${base}${HIDDEN}auth/token`, { method: "POST", body: '{"password":"stolen"}', headers: { "content-type": "application/json" } });
        expect(mazeCalls(maze)[0].body?.bodyBase64).toBe(btoa('{"password":"stolen"}'));

        const real = await fetch(`${base}/pricing`, { method: "POST", body: "a real form" });
        expect(await real.text()).toBe("the real pricing page");
        expect(parsedBodies).toEqual(["a real form"]);
    });

    it("never touches the body of a request for a single address, and asks itself about one without a mark", async () => {
        const maze = fakeMaze(pack({ traps: [ADMIN, "/pricing", "/swagger.json"] }));
        maze.mazeResponse = () => Response.json({ pass: true });
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: both(maze) });

        // An entrance with a mark: handed over without its body, which the site then reads itself.
        await fetch(`${base}${ADMIN}`, { method: "POST", body: "user=a&password=b" });
        expect(mazeCalls(maze)[0].body).toMatchObject({ path: ADMIN, bodyBase64: "", query: "" });
        expect(parsedBodies).toEqual(["user=a&password=b"]);

        // The service lists a page the website really has. The website says so, and nothing leaves.
        const real = await fetch(`${base}/pricing`, { method: "POST", body: "a real form" });
        expect(await real.text()).toBe("the real pricing page");
        expect(mazeCalls(maze)).toHaveLength(1);
        // It has nothing at the other address: that one is the maze's.
        await fetch(`${base}/swagger.json`);
        expect(mazeCalls(maze).map((call) => call.body?.path)).toEqual([ADMIN, "/swagger.json"]);
    });

    it("leaves a body it has read whole for whoever reads it next", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });

        const passed = await fetch(`${base}${HIDDEN}no-such-room`, { method: "POST", body: '{"a":1}' });
        expect(passed.status).toBe(404);
        expect(await passed.text()).toBe("the site's own not found");
        expect(parsedBodies).toEqual(['{"a":1}']);
    });

    it("hands over nothing of a body that is larger than the maze would look at", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch });
        const large = "a".repeat(BODY_LIMIT + 10);
        await fetch(`${base}${HIDDEN}upload`, { method: "POST", body: large });
        expect(mazeCalls(maze)[0].body?.bodyBase64).toBe("");
        expect(parsedBodies).toEqual([large]);
    });

    it("adds every entrance to the site's own robots.txt", async () => {
        const maze = fakeMaze();
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: both(maze) });
        const robots = await (await fetch(`${base}/robots.txt`)).text();
        expect(robots).toBe(WITH_ENTRANCES);
    });

    it("uses the forwarded address only when told the proxy in front is trusted", async () => {
        const maze = fakeMaze();
        const trusting = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true });
        await fetch(`${trusting}/.env`, { headers: { "x-forwarded-for": "203.0.113.9" } });
        expect(mazeCalls(maze)[0].body?.ip).toBe("203.0.113.9");
    });

    it("leaves the site untouched without a key, and when the maze service is down", async () => {
        const said: string[] = [];
        const noKey = await start({ endpoint: ENDPOINT, warn: (message: string) => said.push(message) });
        for (let again = 0; again < 3; again++) {
            expect((await fetch(`${noKey}/.env`)).status).toBe(404);
        }
        // Whoever forgot the key is told, once, on every kind of website.
        const forgot = "Cantic Maze does nothing here: CANTIC_SITE_KEY is not set where this website runs.";
        const onNext = mazeProxy({ endpoint: ENDPOINT, warn: (message) => said.push(message) });
        const onCloudflare = withMaze({ endpoint: ENDPOINT, warn: (message) => said.push(message), origin: async () => new Response("the site") });
        for (let again = 0; again < 3; again++) {
            expect(await onNext(visit("/.env"))).toBeUndefined();
            expect(await (await onCloudflare.fetch(visit("/.env"))).text()).toBe("the site");
        }
        expect(said).toEqual([forgot, forgot, forgot]);
        await new Promise<void>((resolve) => server?.close(() => resolve()));

        const down = await start({
            siteKey: SITE_KEY,
            endpoint: ENDPOINT,
            fetch: (() => Promise.reject(new Error("offline"))) as typeof fetch,
            ...quiet,
        });
        expect(await (await fetch(`${down}/.env`)).text()).toBe("the site's own not found");
        expect(await (await fetch(`${down}/pricing`)).text()).toBe("the real pricing page");
        const check = await checkAddress(SITE_KEY);
        expect(await (await fetch(`${down}${check.path}`)).text()).toBe(check.text);
    });

    /** Sends a request exactly as written: an address is not tidied, and any method goes. */
    const raw = (base: string, method: string, target: string, headers: Record<string, string> = {}) =>
        new Promise<{ status: number; text: string }>((resolve, reject) => {
            const { hostname, port } = new URL(base);
            const request = httpRequest({ hostname, port, method, path: target, headers }, (response) => {
                let text = "";
                response.on("data", (chunk: Buffer) => (text += chunk.toString()));
                response.on("end", () => resolve({ status: response.statusCode ?? 0, text }));
            });
            request.on("error", reject);
            request.end();
        });

    it("holds a visitor that shows a sign, and shows it the website's own answer to the plain address", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: both(maze), trustProxy: true });
        const intruder = { "x-forwarded-for": "203.0.113.9", cookie: "session=its-own" };

        // Asked for directly, this address is the site's "not found": it only knows /pricing without a query.
        const tricked = await fetch(`${base}/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd`, { headers: intruder });
        expect(await tricked.text()).toBe("the real pricing page");
        // The site itself was asked once, for the plain address, with no cookie.
        expect(reached).toEqual([{ url: "/pricing", cookie: undefined }]);
        expect(mazeCalls(maze)[0].body).toMatchObject({ path: "/pricing", ip: "203.0.113.9", held: true, observe: true, tripped: ["traversal"] });

        // What it posts never reaches the site. It is told what a stranger is told of the page: here it is not there for that.
        const posted = await fetch(`${base}/pricing`, { method: "POST", body: "card=4111", headers: intruder });
        expect(await posted.text()).toBe("the real pricing page");
        expect(reached.slice(1).map(({ url, cookie }) => [url, cookie])).toEqual([["/pricing", undefined], ["/pricing", undefined]]);
        expect(parsedBodies.filter((body) => body !== "")).toEqual([]);
        expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ method: "POST", bodyBase64: "", held: true, observe: true });
        parsedBodies.length = 0;

        // A visitor from somewhere else posts to the same site, and the site reads every byte.
        const real = await fetch(`${base}/pricing`, { method: "POST", body: "a real form", headers: { "x-forwarded-for": "198.51.100.7", cookie: "session=real" } });
        expect(await real.text()).toBe("the real pricing page");
        expect(parsedBodies).toEqual(["a real form"]);
    });

    it("reads an address as it was sent, and a method a browser cannot send", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: both(maze), trustProxy: true });

        // "One folder up", written out: by the time a Request holds the address it is gone. This website has nothing at such an address.
        const climbed = await raw(base, "GET", "/static/../../pricing", { "x-forwarded-for": "203.0.113.9" });
        expect(climbed.text).toBe("the site's own not found");
        expect(mazeCalls(maze)[0].body).toMatchObject({ path: "/pricing", tripped: ["traversal"], held: true });

        // A method no Request can carry is odd, and with a second odd thing it holds.
        const other = { "x-forwarded-for": "198.51.100.20", "user-agent": "other/1.0" };
        expect((await raw(base, "TRACE", "/pricing", other)).text).toBe("the real pricing page");
        const second = await raw(base, "GET", "/pricing?x=1", { ...other, "x-client-ip": "127.0.0.1" });
        expect(second.text).toBe("the real pricing page");
        expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ path: "/pricing", query: "?x=1", tripped: ["disguise"], held: true });
    });

    it("holds whoever its own proxy says sent the request, not whoever the sender claims to be", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: both(maze), trustProxy: 1 });
        // The sender writes somebody else's address first. The proxy adds, at the end, where the request really came from.
        const tricked = await fetch(`${base}/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd`, { headers: { "x-forwarded-for": "198.51.100.50, 203.0.113.9" } });
        expect(await tricked.text()).toBe("the real pricing page");
        expect(mazeCalls(maze)[0].body).toMatchObject({ ip: "203.0.113.9", held: true });
        // The address it tried to get held is somebody else's, and is untouched.
        const framed = await fetch(`${base}/pricing?plan=pro`, { headers: { "x-forwarded-for": "198.51.100.50" } });
        expect(await framed.text()).toBe("the site's own not found");
        // The one that sent it is held: asked for the same address, it gets the plain page.
        const itself = await fetch(`${base}/pricing?plan=pro`, { headers: { "x-forwarded-for": "203.0.113.9" } });
        expect(await itself.text()).toBe("the real pricing page");
    });

    it("holds nobody when every request reaches it from this machine, and lets no trick through", async () => {
        const maze = fakeMaze();
        const base = await start({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: both(maze), warn: () => undefined });
        // The website was asked for the page without the trick: with it, it has nothing there.
        const tricked = await fetch(`${base}/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd`);
        expect(await tricked.text()).toBe("the real pricing page");
        expect(mazeCalls(maze).map(({ body }) => [body?.ip, body?.visitor, body?.tripped])).toEqual([["127.0.0.1", "", ["traversal"]]]);
        expect(await (await fetch(`${base}/pricing?ref=mail`)).text()).toBe("the site's own not found");
        expect(mazeCalls(maze)).toHaveLength(1);
    });
});
