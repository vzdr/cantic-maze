// The maze service cannot be reached, or not yet: a new copy of the plugin has never heard from it. The website goes on as
// ever, and what hunts there is shut out all the same.

import { describe, expect, it } from "vitest";

import { createDecoy, type DecoyContext } from "../src/core.js";
import { lookedAt } from "../src/leaks.js";
import { ENDPOINT, fakeMaze, mazeCalls, pack, settled, SITE_KEY, visit } from "./helpers.js";

const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
const TOOL = { "user-agent": "python-requests/2.32" };
const CRAWLER = { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" };
const BROWSER = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
const CUSTOMERS = [1, 2, 3].map((id) => ({ id, email: `customer-${id}@mail.net` }));

const said = (pathname: string) => (pathname === "/pricing" ? new Response("prices") : pathname === "/api/customers" ? Response.json(CUSTOMERS) : new Response("not here", { status: 404 }));

function start(packResponse: () => Response | Promise<Response>) {
    let clock = Date.now();
    const maze = fakeMaze();
    maze.packResponse = packResponse;
    maze.mazeResponse = () => Response.json({ pass: true });
    const warnings: string[] = [];
    const decoy = createDecoy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock, warn: (line) => void warnings.push(line) });
    const ask = async (from: string, address: string, headers: Record<string, string> = TOOL, method = "GET", body?: string) => {
        const request = visit(address, headers, method, body);
        const { pathname } = new URL(request.url);
        const context: DecoyContext = { clientIp: from, answers: true, own: async (asked) => said(asked).status, outside: async (asked) => said(asked) };
        const instead = await decoy.handle(request, context);
        if (instead !== null) {
            return "plugin";
        }
        const shown = said(pathname);
        const look = decoy.lookAt(context);
        const other = look === null ? null : await lookedAt(shown, look);
        await decoy.answered(request, context, other?.status ?? shown.status);
        return other === null ? "shop" : "plugin";
    };
    return { ask, decoy, maze, warnings, pass: (ms: number) => (clock += ms) };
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

    it("a tool that goes through what is not there is held, and nobody else on a count: any of them may be a search engine", async () => {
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

describe("a key that the service does not know, or no more", () => {
    it("is a website that has left it: the plugin does nothing at all", async () => {
        const { ask, warnings } = start(() => Response.json({ error: "unknown site key" }, { status: 401 }));
        for (const address of [TRICK, "/.env", "/pricing?x=1", "/api/customers"]) {
            expect(await ask("203.0.113.9", address), address).toBe("shop");
        }
        expect(warnings).toEqual(["Cantic Decoy is letting everything through: unknown site key"]);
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
