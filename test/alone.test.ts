// The maze service cannot be reached, or not yet: a new copy of the plugin has never heard from it. The website goes on as
// ever, and what hunts there is shut out all the same where the owner is known to want that ("on").

import { describe, expect, it } from "vitest";

import { createMaze, type MazeContext, type MazeOptions } from "../src/core.js";
import { lookedAt } from "../src/leaks.js";
import { ENDPOINT, fakeMaze, mazeCalls, pack, settled, SITE_KEY, visit } from "./helpers.js";

const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
const TOOL = { "user-agent": "python-requests/2.32" };
const CRAWLER = { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" };
const BROWSER = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
const CUSTOMERS = [1, 2, 3].map((id) => ({ id, email: `customer-${id}@mail.net` }));

const said = (pathname: string) => (pathname === "/pricing" ? new Response("prices") : pathname === "/api/customers" ? Response.json(CUSTOMERS) : new Response("not here", { status: 404 }));

function start(packResponse: () => Response | Promise<Response>, options: Partial<MazeOptions> = { hunt: true }) {
    let clock = Date.now();
    const maze = fakeMaze();
    maze.packResponse = packResponse;
    maze.mazeResponse = () => Response.json({ pass: true });
    const warnings: string[] = [];
    const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock, warn: (line) => void warnings.push(line), ...options });
    const ask = async (from: string, address: string, headers: Record<string, string> = TOOL, method = "GET", body?: string) => {
        const request = visit(address, headers, method, body);
        const { pathname } = new URL(request.url);
        const context: MazeContext = { clientIp: from, answers: true, own: async (asked) => said(asked).status, outside: async (asked) => said(asked) };
        const instead = await plugin.handle(request, context);
        if (instead !== null) {
            return "plugin";
        }
        const shown = said(pathname);
        const look = plugin.lookAt(context);
        const other = look === null ? null : await lookedAt(shown, look);
        await plugin.answered(request, context, other?.status ?? shown.status);
        return other === null ? "shop" : "plugin";
    };
    return { ask, plugin, maze, warnings, pass: (ms: number) => (clock += ms) };
}

describe.each<[string, () => Response | Promise<Response>]>([
    ["cannot be reached", () => Promise.reject(new Error("connect refused"))],
    ["is not well", () => new Response("oops", { status: 500 })],
    ["still makes the maze", () => Response.json({ status: "building" }, { status: 202 })],
])("while the service %s", (_what, packResponse) => {
    it("whoever shows a sign is held, and everybody else is not", async () => {
        const { ask, maze } = start(packResponse);
        await ask("198.51.100.7", "/pricing", BROWSER);
        await settled();
        expect(await ask("203.0.113.9", TRICK)).toBe("plugin");
        expect(await ask("203.0.113.9", "/pricing?plan=pro")).toBe("plugin");
        expect(await ask("203.0.113.10", "/.env")).toBe("plugin");
        expect(await ask("203.0.113.10", "/pricing?plan=pro")).toBe("plugin");
        expect(await ask("203.0.113.11", "/api/login", { ...TOOL, "content-type": "application/json" }, "POST", '{"email":"x\' or \'1\'=\'1"}')).toBe("plugin");
        for (let page = 0; page < 60; page++) {
            expect(await ask("198.51.100.7", `/pricing?page=${page}`, BROWSER)).toBe("shop");
        }
        // It is not told of any of that: there is nobody to tell.
        expect(mazeCalls(maze)).toEqual([]);
    });

    it("a tool that goes through what is not there is held, and no search engine", async () => {
        const { ask } = start(packResponse);
        await ask("198.51.100.7", "/pricing", BROWSER);
        await settled();
        for (let guess = 0; guess < 30; guess++) {
            expect(await ask("66.249.66.1", `/api/old-${guess}`, CRAWLER)).toBe("shop");
        }
        for (let guess = 0; guess < 5; guess++) {
            expect(await ask("203.0.113.9", `/api/guess-${String.fromCharCode(97 + guess)}`)).toBe("shop");
        }
        expect(await ask("203.0.113.9", "/pricing?x=1")).toBe("plugin");
        expect(await ask("66.249.66.1", "/pricing?x=1", CRAWLER)).toBe("shop");
    });
});

describe("while the service cannot be reached", () => {
    it("somebody in a browser is held on a count as well, and no search engine: the list of them that the plugin came with does until there is a newer one", async () => {
        let response = (): Response => new Response("oops", { status: 500 });
        const { ask, maze, pass } = start(() => response());
        await ask("198.51.100.7", "/pricing", BROWSER);
        await settled();
        for (let guess = 0; guess < 45; guess++) {
            await ask("203.0.113.9", `/api/guess-${guess}`, BROWSER);
            expect(await ask("66.249.66.1", `/api/old-${guess}`, CRAWLER)).toBe("shop");
        }
        expect(await ask("203.0.113.9", "/pricing?x=1", BROWSER)).toBe("plugin");
        expect(await ask("198.51.100.7", "/pricing?x=1", BROWSER)).toBe("shop");
        // The service is back, and knows another one.
        maze.mazeResponse = () => Response.json({ version: "2", ranges: ["192.0.2.0/24"] });
        response = () => Response.json(pack({ known: "2" }));
        pass(31_000);
        await ask("198.51.100.7", "/pricing", BROWSER);
        await settled();
        for (let guess = 0; guess < 45; guess++) {
            expect(await ask("192.0.2.9", `/api/old-${guess}`, CRAWLER)).toBe("shop");
        }
    });
});

describe("a key that the service does not know, or no more", () => {
    it("is a website that has left it: the plugin does nothing at all", async () => {
        const { ask, warnings } = start(() => Response.json({ error: "unknown site key" }, { status: 401 }));
        for (const address of [TRICK, "/.env", "/pricing?x=1", "/api/customers"]) {
            expect(await ask("203.0.113.9", address), address).toBe("shop");
        }
        expect(warnings).toEqual(["Cantic Maze is letting everything through: unknown site key"]);
    });
});

describe("a plugin that has only just started", () => {
    it("has nobody in a browser wait for its list, and has a tool that asks for data without a sign-in wait", async () => {
        let arrive: () => void = () => undefined;
        const { ask } = start(() => new Promise((resolve) => (arrive = () => resolve(Response.json(pack({ doors: { knows: true } }))))));
        const soon = (answer: Promise<string>) => Promise.race([answer, new Promise<string>((resolve) => setTimeout(() => resolve("waiting"), 30))]);
        expect(await soon(ask("198.51.100.7", "/api/customers", BROWSER))).toBe("shop");
        expect(await soon(ask("198.51.100.8", "/pricing"))).toBe("shop");
        expect(await soon(ask("198.51.100.9", "/api/customers", { ...TOOL, authorization: "Bearer good" }))).toBe("shop");
        const straight = ask("203.0.113.9", "/api/customers");
        expect(await soon(straight)).toBe("waiting");
        arrive();
        expect(await straight).toBe("plugin");
    });

    it("goes by the service's list as soon as there is one", async () => {
        let response = () => new Response("oops", { status: 500 });
        const { ask, maze, pass, warnings } = start(() => response());
        expect(await ask("203.0.113.9", "/.env")).toBe("plugin");
        expect(mazeCalls(maze)).toHaveLength(0);
        response = () => Response.json(pack());
        pass(31_000);
        // Whoever was held before that still is, and now the service hears of it.
        expect(await ask("203.0.113.9", "/pricing?x=1")).toBe("plugin");
        await settled();
        expect(await ask("203.0.113.9", "/pricing?x=2")).toBe("plugin");
        expect(mazeCalls(maze).length).toBeGreaterThan(0);
        expect(warnings).toEqual([]);
    });
});

describe("as long as it is not known what the owner chose", () => {
    /** Something that is caught at once, and what it is given after that. */
    const caught = async (ask: ReturnType<typeof start>["ask"], from = "203.0.113.9") => {
        await ask(from, "/.env");
        await ask(from, TRICK);
        return ask(from, "/pricing?x=1");
    };
    const DOWN = () => Promise.reject(new Error("connect refused"));
    const memory = (kept: string | null) => {
        const written: string[] = [];
        return { written, read: async () => written.at(-1) ?? kept, write: async (word: string) => void written.push(word) };
    };

    it("nobody is locked out, whatever keeps the service from saying it", async () => {
        const silent: [string, () => Response | Promise<Response>][] = [
            ["it cannot be reached", DOWN],
            ["it is not well", () => new Response("oops", { status: 500 })],
            ["something else answers", () => new Response("<h1>Please sign in to the network</h1>")],
            ["an older one still makes the maze", () => Response.json({ status: "building" }, { status: 202 })],
        ];
        for (const [why, response] of silent) {
            const { ask } = start(response, {});
            expect(await caught(ask), why).toBe("shop");
        }
    });

    it("the service says it also while it has no list to give, and is believed", async () => {
        for (const [status, watch, given] of [[202, false, "plugin"], [202, true, "shop"], [409, false, "plugin"], [502, false, "plugin"], [403, true, "shop"]] as [number, boolean, string][]) {
            const { ask } = start(() => Response.json({ error: "not yet", watch }, { status }), {});
            expect(await caught(ask), `${status} ${watch}`).toBe(given);
        }
    });

    it("goes by what an earlier copy of the plugin kept of it", async () => {
        for (const [kept, given] of [["lock", "plugin"], ["watch", "shop"], ["something else", "shop"], [null, "shop"]] as [string | null, string][]) {
            const { ask } = start(DOWN, { memory: memory(kept) });
            expect(await caught(ask), `${kept}`).toBe(given);
            // The website's own setting is for where nothing is known. What was chosen on the page goes before it, there as well.
            expect(await caught(start(DOWN, { memory: memory(kept), hunt: true }).ask), `${kept}, and on`).toBe(kept === "watch" ? "shop" : "plugin");
            expect(await caught(start(DOWN, { memory: memory(kept), hunt: "watch" }).ask), `${kept}, and watch`).toBe("shop");
        }
        // A place that does not answer, or breaks off, says nothing.
        for (const read of [() => new Promise<string>(() => undefined), () => Promise.reject(new Error("no disk"))]) {
            const { ask } = start(DOWN, { memory: { read, write: () => Promise.reject(new Error("no disk")) } });
            expect(await caught(ask)).toBe("shop");
        }
    });

    it("keeps it for the next copy, once each time that it changes", async () => {
        const place = memory(null);
        let watch = true;
        const { ask, pass } = start(() => Response.json(pack({ watch })), { memory: place });
        const again = async () => {
            pass(301_000);
            await ask("198.51.100.7", "/pricing", BROWSER);
            await settled();
            await ask("198.51.100.7", "/pricing", BROWSER);
            await settled();
        };
        await again();
        await again();
        expect(place.written).toEqual(["watch"]);
        watch = false;
        await again();
        await again();
        expect(place.written).toEqual(["watch", "lock"]);
        // That one is started while the service is away, and does as its owner chose.
        expect(await caught(start(DOWN, { memory: place }).ask)).toBe("plugin");
    });

    it("puts right what another copy kept, and what it could not write itself at first", async () => {
        const place = memory(null);
        const comesBy = async ({ ask, pass }: ReturnType<typeof start>) => {
            for (let nth = 0; nth < 2; nth++) {
                pass(301_000);
                await ask("198.51.100.7", "/pricing", BROWSER);
                await settled();
            }
        };
        const [watches, locks] = [true, false].map((watch) => () => Response.json(pack({ watch })));
        const first = start(watches, { memory: place });
        await comesBy(first);
        // The owner tries the lock for a moment. Only a copy that is stopped soon after hears of it.
        await comesBy(start(locks, { memory: place }));
        expect(place.written).toEqual(["watch", "lock"]);
        await comesBy(first);
        expect(place.written).toEqual(["watch", "lock", "watch"]);
        expect(await caught(start(DOWN, { memory: place }).ask)).toBe("shop");

        // The disk was full.
        let isFull = true;
        const full = { ...place, write: async (word: string) => (isFull ? Promise.reject(new Error("no space left on device")) : place.write(word)) };
        const second = start(locks, { memory: full });
        await comesBy(second);
        expect(place.written.at(-1)).toBe("watch");
        isFull = false;
        await comesBy(second);
        expect(place.written.at(-1)).toBe("lock");
    });

    it("stands still where the website was paused, also with a list that it has already", async () => {
        let response = () => Response.json(pack({ watch: false }));
        const { ask, pass } = start(() => response(), {});
        expect(await caught(ask)).toBe("plugin");
        response = () => Response.json({ error: "Write to us to go on.", watch: true }, { status: 403 });
        pass(301_000);
        await ask("198.51.100.7", "/pricing", BROWSER);
        await settled();
        expect(await caught(ask)).toBe("shop");
        expect(await caught(ask, "203.0.113.10")).toBe("shop");
    });

    it("says in the website's log which of these it is, once that goes on", async () => {
        const said = async (options: Partial<MazeOptions>) => {
            const { ask, pass, warnings } = start(DOWN, options);
            for (let nth = 0; nth < 6; nth++) {
                await ask("198.51.100.7", "/pricing", BROWSER);
                await settled();
                pass(31_000);
            }
            expect(warnings).toHaveLength(1);
            return warnings[0];
        };
        expect(await said({})).toContain("It locks out nobody until it has heard what you chose. To lock out all the same, set CANTIC_HUNT=on.");
        expect(await said({ hunt: true })).toContain("What hunts your website is shut out all the same.");
        expect(await said({ memory: memory("lock") })).toContain("What hunts your website is shut out all the same.");
    });
});
