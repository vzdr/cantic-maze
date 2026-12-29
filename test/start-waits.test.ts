// A copy of the plugin that has only just started does not know who is locked out at the others: that stands in the service's list, which is still on its way. Where its owner wants that, whoever
// comes meanwhile waits for it (waitsAtStart, CANTIC_START=wait): for one and the same list, and never for longer than the service is given for it.

import { afterEach, describe, expect, it, vi } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { createMaze, type MazeContext, type MazeOptions, type Pack } from "../src/core.js";
import { mazeFirst } from "../src/next.js";
import { ENDPOINT, fakeMaze, nameOf, onNode, pack, settled, SITE_KEY, shut, visit, within } from "./helpers.js";

type Said = Record<string, string>;
const PYTHON: Said = { "user-agent": "python-requests/2.32" };
const CHROME: Said = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const [HERE, ELSEWHERE] = ["203.0.113.9", "198.51.100.44"];
const later = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A copy of the plugin that has only just started. Somebody is locked out at another one already. The service's list takes a moment. */
async function fresh(options: Partial<MazeOptions> = {}, list: Partial<Pack> = {}, takesMs = 30) {
    const maze = fakeMaze(pack({ held: [await nameOf(HERE, PYTHON)], ...list }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const itself = maze.packResponse;
    maze.packResponse = async () => {
        await later(takesMs);
        return itself();
    };
    const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, warn: vi.fn(), waitsAtStart: true, ...options });
    /** Who answers, and how long that took. */
    async function ask(from: string, headers: Said, path = "/account") {
        const context: MazeContext = { clientIp: from, answers: true, own: async () => 200, outside: async () => new Response("a stranger's page") };
        const began = performance.now();
        const shown = await plugin.handle(visit(path, headers), context);
        return { by: shown === null ? "website" : "plugin", tookMs: performance.now() - began };
    }
    const lists = () => maze.calls.filter((call) => call.path === "/v1/pack").length;
    return { ask, maze, plugin, lists };
}

describe("whoever comes first", () => {
    it("waits until it is known who is locked out elsewhere, where the owner wants that, and goes straight through where not", async () => {
        const waits = await fresh();
        expect((await waits.ask(HERE, PYTHON)).by).toBe("plugin");
        const goes = await fresh({ waitsAtStart: undefined });
        expect((await goes.ask(HERE, PYTHON)).by).toBe("website");
        // Nobody else is locked out for having waited.
        for (const [from, headers] of [[ELSEWHERE, PYTHON], [HERE, CHROME]] as [string, Said][]) {
            expect((await (await fresh()).ask(from, headers)).by).toBe("website");
        }
    });

    it("waits for one list, however many come at once, and nobody waits after that", async () => {
        const { ask, lists } = await fresh({}, {}, 60);
        const all = await Promise.all([...Array.from({ length: 12 }, () => ask(HERE, PYTHON)), ...Array.from({ length: 12 }, () => ask(ELSEWHERE, CHROME))]);
        expect(all.map(({ by }) => by)).toEqual([...Array(12).fill("plugin"), ...Array(12).fill("website")]);
        expect(lists()).toBe(1);
        expect((await ask(ELSEWHERE, CHROME)).tookMs).toBeLessThan(within(20));
    });

    it("never waits for a newer list: the one there is goes on being used until that has come", async () => {
        let at = Date.now();
        const { ask, maze, lists } = await fresh({ now: () => at });
        await ask(ELSEWHERE, CHROME);
        at += 10 * 60_000;
        maze.packResponse = () => new Promise<Response>(() => undefined);
        expect((await ask(ELSEWHERE, CHROME)).tookMs).toBeLessThan(within(20));
        expect(lists()).toBe(2);
    });
});

describe("where the service does not answer", () => {
    it("they go through once its time is up, and whoever comes then does not wait at all", async () => {
        const { ask, maze } = await fresh({ timeoutMs: 80 });
        // It never says anything, and does not notice that nobody listens any more.
        maze.packResponse = () => new Promise<Response>(() => undefined);
        const [first, second] = await Promise.all([ask(HERE, PYTHON), later(30).then(() => ask(ELSEWHERE, CHROME))]);
        for (const { by, tookMs } of [first, second]) {
            expect(by).toBe("website");
            expect(tookMs).toBeGreaterThan(30);
            expect(tookMs).toBeLessThan(within(200));
        }
        // It is over at the same time for both of them: who comes late waits for the rest of it.
        expect(second.tookMs).toBeLessThan(first.tookMs);
        expect((await ask(ELSEWHERE, CHROME)).tookMs).toBeLessThan(within(20));
    });

    it("they go through at once when it says that it is not well, and nobody asks it again for every visitor", async () => {
        for (const breaks of [() => Promise.reject(new Error("no network")), () => new Response("", { status: 503 }), () => new Response("not json")]) {
            const { ask, maze, lists } = await fresh();
            maze.packResponse = breaks as () => Response | Promise<Response>;
            for (let time = 0; time < 10; time++) {
                const { by, tookMs } = await ask(HERE, PYTHON);
                expect(by).toBe("website");
                expect(tookMs).toBeLessThan(within(60));
            }
            expect(lists()).toBe(1);
        }
    });
});

it("waits while the service is still at work on the list, but only for an answer that is on its way", async () => {
    let at = Date.now();
    const { ask, maze, lists } = await fresh({ now: () => at });
    const itself = maze.packResponse;
    maze.packResponse = () => later(30).then(() => Response.json({ status: "building", watch: false }, { status: 202 }));
    const [first, next] = [await ask(HERE, PYTHON), await ask(HERE, PYTHON)];
    expect([first.by, next.by]).toEqual(["website", "website"]);
    expect(first.tookMs).toBeGreaterThan(25);
    expect(next.tookMs).toBeLessThan(within(20));
    expect(lists()).toBe(1);
    maze.packResponse = itself;
    at += 2_001;
    expect((await ask(HERE, PYTHON)).by).toBe("plugin");
    expect(lists()).toBe(2);
});

it("waits for nothing where nobody is to be locked out", async () => {
    for (const hunt of [false, "watch"] as const) {
        const { ask, maze } = await fresh({ hunt, timeoutMs: 60_000 });
        maze.packResponse = () => new Promise<Response>(() => undefined);
        const { by, tookMs } = await ask(HERE, PYTHON);
        expect(by).toBe("website");
        expect(tookMs).toBeLessThan(within(60));
    }
});

it("does not hold up the service's own question, nor what the owner had left alone", async () => {
    const { ask, maze, plugin } = await fresh({ never: ["/health"], timeoutMs: 60_000 });
    maze.packResponse = () => new Promise<Response>(() => undefined);
    expect((await ask(HERE, PYTHON, "/health")).tookMs).toBeLessThan(within(60));
    void plugin.handle(visit("/account", CHROME), { clientIp: ELSEWHERE });
    await settled();
});

describe("the setting for it", () => {
    afterEach(() => vi.unstubAllEnvs());
    const slow = async () => {
        const maze = fakeMaze(pack({ held: [await nameOf("198.51.100.7", PYTHON)] }));
        maze.mazeResponse = () => Response.json({ pass: true });
        const itself = maze.packResponse;
        maze.packResponse = async () => {
            await later(30);
            return itself();
        };
        return maze;
    };

    it("is read in a Cloudflare Worker, for each of its websites", async () => {
        for (const [set, by] of [["wait", "a stranger"], [" Wait ", "a stranger"], ["on", "a stranger"], ["", "ana"], ["off", "ana"]]) {
            const maze = await slow();
            const worker = withMaze({ fetch: maze.fetch, warn: vi.fn(), origin: (request) => new Response(request.headers.has("cookie") ? "ana" : "a stranger") });
            const env = { CANTIC_SITE_KEY: `shop.acme-store.com=${SITE_KEY}`, CANTIC_ENDPOINT: ENDPOINT, CANTIC_START: set };
            const answer = await worker.fetch(visit("/account", { ...PYTHON, "cf-connecting-ip": "198.51.100.7", cookie: "session=ana" }), env, { waitUntil: () => undefined });
            expect(await answer.text(), set).toBe(by);
        }
    });

    it("is read on a server of one's own, and in Next.js", async () => {
        for (const [set, isIn] of [["wait", false], ["", true]] as [string, boolean][]) {
            vi.stubEnv("CANTIC_START", set);
            const { server, maze, port } = await onNode((req, res) => res.end(req.headers.cookie === undefined ? "a stranger" : "ana"), { isCold: true });
            maze.packResponse = (await slow()).packResponse;
            const answer = await fetch(`http://127.0.0.1:${port}/account`, { headers: { ...PYTHON, "x-forwarded-for": "198.51.100.7", cookie: "session=ana" } });
            expect(await answer.text(), `node, ${set}`).toBe(isIn ? "ana" : "a stranger");
            await shut(server);

            const next = mazeFirst((_request: Request, _event: unknown) => undefined, undefined, { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: (await slow()).fetch, trustProxy: true, warn: vi.fn() });
            const shown = await next(visit("/account", { ...PYTHON, "x-forwarded-for": "198.51.100.7", cookie: "session=ana" }) , { waitUntil: () => undefined });
            expect(shown === undefined || shown === null || (shown as Response).headers.has("x-middleware-next"), `next, ${set}`).toBe(isIn);
        }
    });
});
