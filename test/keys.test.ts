import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHECK_PREFIX, createKeys, numberOf, onlyKey, runsInCopies, type Shelf } from "../src/keys.js";
import { mazeProxy } from "../src/next.js";
import { mazeNode } from "../src/node.js";
import { numberHere, shelfHere } from "../src/shelf.js";
import { sha256Hex } from "../src/small.js";

import { ENDPOINT, inTime, pack } from "./helpers.js";

const KEY = `cd_${"5a".repeat(32)}`;
const OTHERS_KEY = `cd_${"77".repeat(32)}`;
const TICKET = "ab".repeat(32);
const HANDOVER = `${CHECK_PREFIX}key`;
const NUMBER = await numberOf(KEY);

const handed = () => (globalThis as { [name: symbol]: Map<string, string> | undefined })[Symbol.for("cantic-maze.keys")];
let folder = "";
beforeEach(() => {
    handed()?.clear();
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "maze-keys-"));
    vi.stubEnv("TMPDIR", folder);
    vi.stubEnv("CANTIC_SITE_KEY", "");
});
afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(folder, { recursive: true, force: true });
});

/** The maze service, as far as a key is concerned. gives is what it has for a good ticket. */
function service(gives = KEY) {
    const calls: { path: string; body: Record<string, unknown>; auth: string | null }[] = [];
    let isUp = true;
    const doFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const at = new URL(String(input)).pathname;
        calls.push({ path: at, body: init?.body ? JSON.parse(String(init.body)) : {}, auth: new Headers(init?.headers).get("authorization") });
        if (!isUp) {
            throw new TypeError("fetch failed");
        }
        if (at === "/v1/claim") {
            return calls.at(-1)?.body.ticket === TICKET ? Response.json({ key: gives }) : Response.json({ error: "That ticket is not good." }, { status: 403 });
        }
        return at === "/v1/pack" ? Response.json(pack()) : Response.json({ comes: true });
    }) as typeof fetch;
    return { calls, fetch: doFetch, count: (at: string) => calls.filter((call) => call.path === at).length, down: () => (isUp = false), up: () => (isUp = true) };
}

function shelf(): Shelf & { all: Map<string, string> } {
    const all = new Map<string, string>();
    return { all, read: (number) => all.get(number) ?? null, write: (number, key) => void all.set(number, key) };
}

describe("a website's key", () => {
    it("is had for a ticket, and kept for the website's other processes and the next start", async () => {
        const [maze, kept] = [service(), shelf()];
        const keys = createKeys({ siteKey: () => undefined, site: NUMBER, endpoint: ENDPOINT, fetch: maze.fetch, shelf: kept });
        expect(keys.now()).toBe("");
        await keys.ring();
        expect(maze.calls).toEqual([{ path: "/v1/live", body: { site: NUMBER }, auth: null }]);

        const answer = await keys.answer(HANDOVER, TICKET);
        expect([answer?.status, await answer?.text(), answer?.headers.get("cache-control")]).toEqual([200, "cantic-maze: got its key", "no-store"]);
        expect(maze.calls.at(-1)).toEqual({ path: "/v1/claim", body: { site: NUMBER, ticket: TICKET }, auth: null });
        expect(keys.now()).toBe(KEY);
        expect(onlyKey()).toBe(KEY);

        // Another process on the same machine, and this one after a start, have it without asking anybody.
        handed()?.clear();
        const next = createKeys({ siteKey: () => undefined, site: NUMBER, endpoint: ENDPOINT, fetch: maze.fetch, shelf: kept });
        await next.look();
        expect(next.now()).toBe(KEY);
        expect(maze.calls).toHaveLength(2);
    });

    it("is taken from nobody else: not for a made-up ticket, not another website's, and not one that lies about", async () => {
        const kept = shelf();
        const made = (maze: ReturnType<typeof service>) => createKeys({ siteKey: () => undefined, site: NUMBER, endpoint: ENDPOINT, fetch: maze.fetch, shelf: kept });
        const said = `cantic-maze: no key ${NUMBER}`;
        const maze = service();
        for (const ticket of [null, "", "short", "cd".repeat(32), `${TICKET}0`, TICKET.toUpperCase()]) {
            expect(await (await made(maze).answer(HANDOVER, ticket))?.text(), String(ticket)).toBe(said);
        }
        expect(maze.count("/v1/claim"), "only what looks like a ticket is taken to the service").toBe(1);
        expect(await (await made(service(OTHERS_KEY)).answer(HANDOVER, TICKET))?.text()).toBe(said);
        kept.write(NUMBER, OTHERS_KEY);
        const keys = made(maze);
        await keys.look();
        expect([keys.now(), onlyKey()]).toEqual(["", ""]);
    });

    it("is asked for less and less often, not again once it is there, and never from somebody's own computer", async () => {
        const maze = service();
        let time = 0;
        const options = { siteKey: () => undefined, site: NUMBER, endpoint: ENDPOINT, fetch: maze.fetch, now: () => time };
        const keys = createKeys(options);
        for (let second = 0; second < 60 * 60; second++) {
            time = second * 1000;
            await keys.ring();
        }
        expect(maze.count("/v1/live")).toBeGreaterThan(10);
        expect(maze.count("/v1/live")).toBeLessThan(20);
        await keys.answer(HANDOVER, TICKET);
        const before = maze.calls.length;
        time += 24 * 60 * 60 * 1000;
        expect(keys.ring()).toBeUndefined();
        expect(maze.calls).toHaveLength(before);

        handed()?.clear();
        expect(createKeys({ ...options, isAtHome: true }).ring()).toBeUndefined();
        expect(createKeys({ ...options, site: "cs_short" }).ring()).toBeUndefined();
        expect(createKeys({ ...options, site: undefined }).isToCome).toBe(false);
    });

    it("is what was set, where one was set", async () => {
        const maze = service();
        const keys = createKeys({ siteKey: () => ` ${OTHERS_KEY} `, site: NUMBER, endpoint: ENDPOINT, fetch: maze.fetch });
        expect(keys.now()).toBe(OTHERS_KEY);
        expect(keys.ring()).toBeUndefined();
    });

    it("is set once where many copies of a website come and go, and handed to none of them", async () => {
        const maze = service();
        const keys = createKeys({ siteKey: () => undefined, site: NUMBER, endpoint: ENDPOINT, fetch: maze.fetch, isInCopies: true });
        expect(keys.ring()).toBeUndefined();
        expect(await (await keys.answer(HANDOVER, TICKET))?.text()).toBe(`cantic-maze: no key ${NUMBER} in copies`);
        expect(maze.calls).toEqual([]);
        for (const [name, is] of [["VERCEL", true], ["NETLIFY", true], ["AWS_LAMBDA_FUNCTION_NAME", true], ["PORT", false]] as [string, boolean][]) {
            expect(runsInCopies((asked) => (asked === name ? "1" : undefined)), name).toBe(is);
        }
    });

    it("is asked for in the website's own log where that is wanted, and an owner hears of a number that nobody knows", async () => {
        const [maze, said] = [service(), [] as string[]];
        const options = { siteKey: () => undefined, site: NUMBER, endpoint: ENDPOINT, warn: (line: string) => void said.push(line) };
        const keys = createKeys({ ...options, fetch: maze.fetch, log: true });
        await keys.ring();
        await keys.answer(HANDOVER, TICKET);
        expect(said).toEqual([`Cantic Maze sends POST ${ENDPOINT}/v1/live {"site":"${NUMBER}"}`, `Cantic Maze sends POST ${ENDPOINT}/v1/claim {"site":"${NUMBER}","ticket":"${TICKET}"}`]);
        expect(said.join("")).not.toContain(KEY);

        handed()?.clear();
        said.length = 0;
        let time = 0;
        const unknown = createKeys({ ...options, fetch: (async () => Response.json({ error: "There is no website with that number here." }, { status: 404 })) as typeof fetch, now: () => time });
        for (let round = 0; round < 4; round++) {
            await unknown.ring();
            time += 10 * 60_000;
        }
        expect(said).toHaveLength(1);
        expect(said[0]).toContain("does not know this website's number any more");
    });

    it("is not asked for, and nothing is said, where somebody switched the plugin off", async () => {
        for (const word of ["off", "OFF", " 0 ", "false", '"off"']) {
            const maze = service();
            const kept = shelf();
            kept.write(NUMBER, KEY);
            const keys = createKeys({ siteKey: () => word, site: NUMBER, endpoint: ENDPOINT, fetch: maze.fetch, shelf: kept });
            await keys.look();
            expect(keys.now(), word).toBe("");
            expect(keys.ring()).toBeUndefined();
            expect(await keys.answer(HANDOVER, TICKET)).toBeNull();
            expect(maze.calls).toEqual([]);
        }
    });

    it("comes all the same where many made-up tickets come at once, and while the service is away for a while", async () => {
        const maze = service();
        const keys = createKeys({ siteKey: () => undefined, site: NUMBER, endpoint: ENDPOINT, fetch: maze.fetch });
        maze.down();
        await keys.ring();
        expect(await (await keys.answer(HANDOVER, TICKET))?.text()).toContain("no key");
        maze.up();
        const all = await Promise.all([...Array.from({ length: 30 }, () => keys.answer(HANDOVER, "cd".repeat(32))), keys.answer(HANDOVER, TICKET)]);
        expect(await all.at(-1)?.text()).toBe("cantic-maze: got its key");
    });
});

describe("where a website's middleware runs apart from Node", () => {
    it("the plugin works all the same, with a key that is set and with one that is handed over", async () => {
        // Next.js 14 and 15 put something of that name there, which fails when it is called.
        const real = process.getBuiltinModule;
        Object.defineProperty(process, "getBuiltinModule", { configurable: true, writable: true, value: () => { throw new Error("A Node.js API is used which is not supported in the Edge Runtime."); } });
        try {
            expect(shelfHere()).toBeUndefined();
            expect(numberHere()).toBe("");
            const asked = (pathname: string, headers: Record<string, string> = {}) => new Request(`https://shop.example.com${pathname}`, { headers });
            const [set, bare] = [service(), service()];
            const withKey = mazeProxy({ siteKey: KEY, endpoint: ENDPOINT, fetch: set.fetch, warn: () => undefined });
            const check = `${CHECK_PREFIX}${(await sha256Hex(`cantic-decoy-check:${KEY}`)).slice(0, 16)}`;
            expect((await withKey(asked(check)))?.status).toBe(200);
            const withNumber = mazeProxy({ site: NUMBER, endpoint: ENDPOINT, fetch: bare.fetch, warn: () => undefined });
            expect(await (await withNumber(asked(HANDOVER, { "x-maze-ticket": TICKET })))?.text()).toBe("cantic-maze: got its key");
            expect((await withNumber(asked(check)))?.status).toBe(200);
        } finally {
            Object.defineProperty(process, "getBuiltinModule", { configurable: true, writable: true, value: real });
        }
    });
});

describe("on this machine a key", () => {
    it("is one for all the processes that the same one started: whoever is first makes it, and it is nobody else's to read", () => {
        const [one, other] = [shelfHere(), shelfHere()];
        const first = one?.share?.(KEY);
        expect(first).toBe(KEY);
        expect(other?.share?.(`cd_${"9".repeat(64)}`)).toBe(KEY);
        const own = path.join(folder, fs.readdirSync(folder)[0] ?? "");
        const [there] = fs.readdirSync(own).filter((name) => name.startsWith("by-itself-"));
        expect(there).toBe(`by-itself-${process.ppid}`);
        if (process.getuid !== undefined) {
            expect(fs.statSync(path.join(own, there)).mode & 0o077).toBe(0);
            // Somebody else may look into the folder: nothing of it is believed.
            fs.chmodSync(own, 0o755);
            expect(one?.share?.(KEY)).toBeNull();
            fs.chmodSync(own, 0o700);
        }
        fs.rmSync(path.join(own, there));
    });

    it.skipIf(process.getuid === undefined)("is not waited for where somebody else put something in its place", () => {
        const here = shelfHere();
        here?.write(NUMBER, KEY);
        const own = path.join(folder, fs.readdirSync(folder)[0] ?? "");
        fs.rmSync(path.join(own, NUMBER));
        // Whoever opens a pipe waits for the other end.
        expect(spawnSync("mkfifo", [path.join(own, NUMBER)]).status).toBe(0);
        expect(here?.read(NUMBER)).toBeNull();
        fs.rmSync(path.join(own, NUMBER));
        here?.write(NUMBER, KEY);
        fs.chmodSync(own, 0o755);
        expect(here?.read(NUMBER)).toBeNull();
    });

    it.skipIf(process.getuid === undefined)("lies where nobody else can read it, and not at all where somebody else could", () => {
        const here = shelfHere();
        here?.write(NUMBER, KEY);
        expect(here?.read(NUMBER)).toBe(KEY);
        const [name = ""] = fs.readdirSync(folder);
        const own = path.join(folder, name);
        expect(fs.statSync(own).mode & 0o777).toBe(0o700);
        expect(fs.statSync(path.join(own, NUMBER)).mode & 0o777).toBe(0o600);
        expect(fs.readdirSync(own)).toEqual([NUMBER]);

        // Somebody else on the machine made the folder first, so as to read along.
        fs.rmSync(own, { recursive: true });
        fs.mkdirSync(own, { mode: 0o777 });
        fs.chmodSync(own, 0o777);
        here?.write(NUMBER, KEY);
        expect(fs.readdirSync(own)).toEqual([]);
        expect(here?.read(NUMBER)).toBeNull();
    });

    it("goes by the number in the package.json beside the program or above it", () => {
        const [app, elsewhere] = [path.join(folder, "app"), path.join(folder, "elsewhere")];
        fs.mkdirSync(path.join(app, "dist/server"), { recursive: true });
        fs.mkdirSync(elsewhere);
        const [argv, cwd] = [process.argv[1], process.cwd()];
        try {
            process.chdir(elsewhere);
            process.argv[1] = path.join(app, "dist/server/main.js");
            expect(numberHere()).toBe("");
            fs.writeFileSync(path.join(app, "dist/package.json"), "{ no json");
            fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ name: "app", cantic: { site: NUMBER } }));
            expect(numberHere()).toBe(NUMBER);
            process.argv[1] = "/usr/lib/pm2/ProcessContainerFork.js";
            expect(numberHere()).toBe("");
            process.chdir(app);
            expect(numberHere()).toBe(NUMBER);
        } finally {
            process.chdir(cwd);
            process.argv[1] = argv ?? "";
        }
    });
});

describe("a website that goes live with nothing but its number", () => {
    const quietly = { site: NUMBER, endpoint: ENDPOINT, warn: () => undefined };

    it("on a server in Node answers everybody as ever, rings, gets its key, and guards from then on", async () => {
        const maze = service();
        const plugin = mazeNode({ ...quietly, fetch: maze.fetch });
        const server = http.createServer((req, res) => void plugin(req, res, () => res.writeHead(req.url === "/" ? 200 : 404).end("the website's own")));
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        try {
            expect(await (await fetch(`${at}/`)).text()).toBe("the website's own");
            await inTime(() => expect(maze.count("/v1/live")).toBe(1));
            expect(await (await fetch(at + HANDOVER)).text()).toBe(`cantic-maze: no key ${NUMBER}`);
            expect(await (await fetch(at + HANDOVER, { headers: { "x-maze-ticket": TICKET } })).text()).toBe("cantic-maze: got its key");
            await fetch(`${at}/`);
            await inTime(() => expect(maze.calls.find((call) => call.path === "/v1/pack")?.auth).toBe(`Bearer ${KEY}`));
            // The address where a ticket is left is an address like any other from now on.
            const after = await fetch(at + HANDOVER, { headers: { "x-maze-ticket": TICKET } });
            expect([after.status, await after.text()]).toEqual([404, "the website's own"]);
        } finally {
            server.close();
        }
    });

    it("does so on Next.js too, and nobody waits for it", async () => {
        const maze = service();
        const proxy = mazeProxy({ ...quietly, fetch: maze.fetch });
        const later: Promise<unknown>[] = [];
        const event = { waitUntil: (task: Promise<unknown>) => void later.push(task) };
        const asked = (pathname: string, headers: Record<string, string> = {}) => new Request(`https://shop.example.com${pathname}`, { headers });
        expect(await proxy(asked("/"), event as never)).toBeUndefined();
        expect(later.length).toBeGreaterThanOrEqual(1);
        await Promise.all(later);
        expect(maze.count("/v1/live")).toBe(1);
        expect(await (await proxy(asked(HANDOVER, { "x-maze-ticket": TICKET }), event as never))?.text()).toBe("cantic-maze: got its key");
        await proxy(asked("/"), event as never);
        await inTime(() => expect(maze.count("/v1/pack")).toBe(1));
    });
});

describe("a website that is still to get its key", () => {
    const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
    const [TOOL, PERSON] = [{ "user-agent": "python-requests/2.32", "x-forwarded-for": "203.0.113.9" }, { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143 Safari/537.36", "x-forwarded-for": "198.51.100.7", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" }];
    const DEAD = (async () => {
        throw new TypeError("fetch failed");
    }) as typeof fetch;

    async function onNode(options: Parameters<typeof mazeNode>[0], play: (ask: (address: string, headers: Record<string, string>) => Promise<string>, given: string[]) => Promise<void>) {
        const given: string[] = [];
        const plugin = mazeNode({ site: NUMBER, endpoint: ENDPOINT, warn: () => undefined, trustProxy: true, ...options });
        const server = http.createServer((req, res) => void plugin(req, res, () => (given.push(String(req.url)), res.writeHead(["/", "/pricing"].includes((req.url ?? "").split("?")[0] ?? "") ? 200 : 404).end("the website's own"))));
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        try {
            await play(async (address, headers) => (await fetch(at + address, { headers })).text(), given);
        } finally {
            server.close();
        }
    }

    it("is guarded from its very first request where its owner says so, also where the service cannot be reached at all", async () => {
        await onNode({ fetch: DEAD, hunt: true }, async (ask, given) => {
            await ask(TRICK, TOOL);
            await ask("/.env", TOOL);
            expect(given.filter((address) => address.includes("passwd")), "the trick never gets to the website").toEqual([]);
            for (let page = 0; page < 40; page++) {
                expect(await ask(`/pricing?page=${page}`, PERSON)).toBe("the website's own");
            }
        });
    });

    it("goes on with its own key once that is there, and knows then whom the service holds", async () => {
        const maze = service();
        await onNode({ fetch: maze.fetch }, async (ask) => {
            await ask("/", PERSON);
            expect(maze.count("/v1/pack"), "nobody is asked for a list with a key that was made up").toBe(0);
            expect(await ask(HANDOVER, { "x-maze-ticket": TICKET })).toBe("cantic-maze: got its key");
            await ask("/", PERSON);
            await inTime(() => expect(maze.calls.find((call) => call.path === "/v1/pack")?.auth).toBe(`Bearer ${KEY}`));
            // Not one of the calls was made with the other one.
            expect(maze.calls.map(({ auth }) => auth).filter((auth) => auth !== null && auth !== `Bearer ${KEY}`)).toEqual([]);
        });
    });

    it("asks itself nothing where its other processes would take that for a visitor", async () => {
        for (const [name, value, asks] of [["VERCEL", "1", false], ["PORT", "3000", true]] as [string, string, boolean][]) {
            vi.stubEnv(name, value);
            await onNode({ fetch: DEAD, hunt: true }, async (ask, given) => {
                await ask("/orders-of-last-year", TOOL);
                await ask(TRICK, { ...TOOL, "x-forwarded-for": "203.0.113.77" });
                await ask("/pricing", { ...TOOL, "x-forwarded-for": "203.0.113.77" });
                const own = given.filter((address) => address === "/pricing").length;
                expect(own > 0 || !asks, name).toBe(true);
                expect(given.some((address) => address.includes("passwd")), name).toBe(false);
            });
            vi.unstubAllEnvs();
            vi.stubEnv("TMPDIR", folder);
            vi.stubEnv("CANTIC_SITE_KEY", "");
        }
    });

    it("is guarded on Next.js as well, and in every copy where many come and go", async () => {
        for (const copies of [false, true]) {
            if (copies) {
                vi.stubEnv("VERCEL", "1");
            }
            const proxy = mazeProxy({ site: NUMBER, endpoint: ENDPOINT, fetch: DEAD, hunt: true, warn: () => undefined, trustProxy: true });
            const asked = (address: string, headers: Record<string, string>) => new Request(`https://shop.example.com${address}`, { headers: { ...headers, "x-vercel-forwarded-for": headers["x-forwarded-for"] ?? "", "x-real-ip": headers["x-forwarded-for"] ?? "" } });
            expect(await proxy(asked("/", PERSON)), `copies: ${copies}`).toBeUndefined();
            expect(await proxy(asked(TRICK, TOOL)), `copies: ${copies}`).toBeInstanceOf(Response);
        }
    });

    it("locks out nobody until it is known that its owner wants that: they may have chosen to watch first", async () => {
        await onNode({ fetch: DEAD }, async (ask, given) => {
            for (const address of [TRICK, "/.env", "/pricing?page=1", TRICK]) {
                expect(await ask(address, TOOL)).toBe("the website's own");
            }
            expect(given).toEqual([TRICK, "/.env", "/pricing?page=1", TRICK]);
        });
    });

    it("knows from the last start on that machine what its owner chose, while the service is away", async () => {
        const [saysWatch, saysLock] = [true, false].map((watch) => (async (input: RequestInfo | URL) => (String(input).endsWith("/v1/pack") ? Response.json(pack({ watch })) : Response.json({}))) as typeof fetch);
        const kept = () => fs.readdirSync(folder, { recursive: true }).map(String).filter((file) => file.endsWith(".chosen")).map((file) => [path.basename(file), fs.readFileSync(path.join(folder, file), "utf8")]);
        // Whether a trick gets to the website.
        const onNodeWith = async (doFetch: typeof fetch) => {
            let isLetThrough = true;
            await onNode({ siteKey: KEY, fetch: doFetch }, async (ask, given) => {
                await ask("/", PERSON);
                await ask(TRICK, TOOL);
                isLetThrough = given.includes(TRICK);
            });
            return isLetThrough;
        };
        const onNextWith = async (doFetch: typeof fetch) => {
            const later: Promise<unknown>[] = [];
            const proxy = mazeProxy({ siteKey: KEY, endpoint: ENDPOINT, fetch: doFetch, warn: () => undefined, trustProxy: true });
            const headers = { ...TOOL, "x-real-ip": "203.0.113.9" };
            const isLetThrough = (await proxy(new Request(`https://shop.example.com${TRICK}`, { headers }), { waitUntil: (task: Promise<unknown>) => void later.push(task) } as never)) === undefined;
            await Promise.all(later);
            return isLetThrough;
        };
        for (const starts of [onNodeWith, onNextWith]) {
            expect(await starts(DEAD), "nobody ever said anything").toBe(true);
            await starts(saysLock);
            await inTime(() => expect(kept()).toEqual([[`${NUMBER}.chosen`, "lock"]]));
            expect(await starts(DEAD), "lock").toBe(false);
            await starts(saysWatch);
            await inTime(() => expect(kept()).toEqual([[`${NUMBER}.chosen`, "watch"]]));
            expect(await starts(DEAD), "watch").toBe(true);
            fs.readdirSync(folder, { recursive: true }).map(String).filter((file) => file.endsWith(".chosen")).forEach((file) => fs.rmSync(path.join(folder, file)));
        }
    });

    it("keeps something in the folder also where an earlier start left half of it behind", () => {
        const place = shelfHere() as Shelf;
        place.write("a-word", "lock");
        const at = path.join(folder, fs.readdirSync(folder)[0] ?? "");
        // The disk was full, or the machine stopped in that moment. In a container the website has the same number after each start.
        fs.writeFileSync(path.join(at, `a-word.${process.pid}`), "wat");
        place.write("a-word", "watch");
        expect(place.read("a-word")).toBe("watch");
        fs.writeFileSync(path.join(at, `by-itself-${process.ppid}.${process.pid}`), "ha");
        expect(place.share?.("own_key")).toBe("own_key");
        expect(fs.readdirSync(at).sort()).toEqual(["a-word", `by-itself-${process.ppid}`]);
    });

    it("does nothing on somebody's own computer, nor where it was switched off", async () => {
        vi.stubEnv("NODE_ENV", "development");
        await onNode({ fetch: DEAD }, async (ask, given) => {
            expect(await ask(TRICK, TOOL)).toBe("the website's own");
            expect(given).toEqual([TRICK]);
        });
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("CANTIC_SITE_KEY", "off");
        await onNode({ fetch: DEAD }, async (ask) => expect(await ask(TRICK, TOOL)).toBe("the website's own"));
    });
});
