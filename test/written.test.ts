// How an answer of the plugin's is written down: as the website writes its own, in its letters, its
// order and its lines. Whoever lays two answers side by side sees nothing that tells which came from the plugin.

import * as http from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import { INNER_HEADER, TRIED_HEADER } from "../src/inner.js";
import { mazeProxy } from "../src/next.js";
import { mazeNode } from "../src/node.js";
import { asWritten } from "../src/self.js";
import { answer, ENDPOINT, fakeMaze, type FakeMaze, mazeCalls, pack, quiet, SITE_KEY } from "./helpers.js";

describe("the headers of an answer, written down", () => {
    const said: [string, string][] = [["X-Frame-Options", "DENY"], ["x-shop", "yes"], ["Link", "<a>"], ["Link", "<b>"], ["Content-Type", "text/html"]];
    const usual = ["", "cache-control", "etag"];

    it("come in the website's letters, its order and its lines", () => {
        const headers = new Headers({ "content-type": "text/html", "x-shop": "yes", "x-frame-options": "DENY", link: "<a>, <b>" });
        expect(asWritten(headers, said, usual, true)).toEqual([["X-Frame-Options", "DENY"], ["x-shop", "yes"], ["Link", ["<a>", "<b>"]], ["Content-Type", "text/html"]]);
        // What is not said any more is left out, and what is said anew is said anew.
        expect(asWritten(new Headers({ "content-type": "text/plain", link: "<c>" }), said, usual, true)).toEqual([["Link", "<c>"], ["Content-Type", "text/plain"]]);
        // The same thing said twice, and read as one.
        expect(asWritten(new Headers({ "x-nextjs-prerender": "1" }), [["x-nextjs-prerender", "1"], ["x-nextjs-prerender", "1"]], usual, true)).toEqual([["x-nextjs-prerender", ["1", "1"]]]);
    });

    it("have a place and a spelling where the website did not say them itself", () => {
        const headers = new Headers({ etag: '"1"', "cache-control": "no-store", "x-other": "1", "www-authenticate": "Basic", "x-nextjs-cache": "HIT" });
        expect(asWritten(headers, [], usual, true).map(([name]) => name)).toEqual(["WWW-Authenticate", "x-nextjs-cache", "X-Other", "Cache-Control", "ETag"]);
        expect(asWritten(headers, [], usual, false).map(([name]) => name)).toEqual(["www-authenticate", "x-nextjs-cache", "x-other", "cache-control", "etag"]);
    });

    it("say each cookie in a line of its own, and what time it is only where the website says so itself", () => {
        const headers = new Headers({ date: "Tue, 22 Dec 2026 17:00:00 GMT" });
        ["a=1", "b=2"].forEach((cookie) => headers.append("set-cookie", cookie));
        expect(asWritten(headers, [], usual, true)).toEqual([["Set-Cookie", ["a=1", "b=2"]]]);
        expect(asWritten(headers, [["date", "earlier"]], usual, true)).toEqual([["date", "Tue, 22 Dec 2026 17:00:00 GMT"], ["Set-Cookie", ["a=1", "b=2"]]]);
    });
});

const HELD = "203.0.113.9";
const PAGE = "private, no-cache, no-store, max-age=0, must-revalidate";
const ROUTER = "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch";

/** A website as Next.js serves it: each kind of answer in the letters and the order of Next.js. */
const SITE: Record<string, { status?: number; heads: [string, string | string[]][]; body: string }> = {
    "/pricing": { heads: [["X-Frame-Options", "DENY"], ["Vary", ROUTER], ["X-Powered-By", "Next.js"], ["Cache-Control", PAGE], ["Content-Type", "text/html; charset=utf-8"]], body: "<html><h1>Pricing</h1><script>self.__next_f.push([1])</script></html>" },
    "/ready": { heads: [["Cache-Control", "s-maxage=31536000"], ["Vary", ROUTER], ["x-nextjs-cache", "HIT"], ["x-nextjs-prerender", ["1", "1"]], ["X-Powered-By", "Next.js"], ["ETag", '"abc"'], ["Content-Type", "text/html; charset=utf-8"], ["Content-Length", "38"]], body: "<html><h1>Made before</h1></html>12345" },
    "/no-such-page": { status: 404, heads: [["Cache-Control", PAGE], ["Vary", ROUTER], ["X-Powered-By", "Next.js"], ["Content-Type", "text/html; charset=utf-8"]], body: "<html><h1>Not found</h1></html>" },
    "/api/orders": { status: 401, heads: [["vary", ROUTER], ["content-type", "application/json"]], body: '{"error":"Sign in first."}' },
    "/api/orders/7": { status: 404, heads: [["vary", `${ROUTER}, Accept-Encoding`], ["content-type", "application/json"]], body: '{"error":"Not found."}' },
    "/account": { status: 307, heads: [["Vary", ROUTER], ["location", "/login"], ["X-Powered-By", "Next.js"], ["Cache-Control", PAGE], ["Content-Type", "text/html; charset=utf-8"]], body: "<html>This page sends you on.</html>" },
};

const NOT_ASKED: (typeof SITE)[string] = { status: 400, heads: [["vary", ROUTER]], body: "" };

/** Its robots.txt as Next.js and Express hand out a file, and what of it is so of that very text alone. */
const ROBOTS = "User-agent: *\nDisallow: /cart\n";
const AS_A_FILE: [string, string][] = [["X-Powered-By", "Express"], ["x-shop", "yes"], ["Accept-Ranges", "bytes"], ["Cache-Control", "public, max-age=0"], ["Last-Modified", "Tue, 01 Dec 2026 10:00:00 GMT"], ["ETag", 'W/"1e-1a1cbc61313"'], ["Content-Type", "text/plain; charset=UTF-8"]];
SITE["/robots.txt"] = { heads: [...AS_A_FILE, ["Content-Length", String(ROBOTS.length)]], body: ROBOTS };
const isOfThatText = (line: string) => /^(?:accept-ranges|last-modified|etag):/i.test(line);

let server: http.Server | null = null;
afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await new Promise<void>((resolve) => (server === null ? resolve() : (server.closeAllConnections(), server.close(() => resolve()))));
    server = null;
});

interface Played {
    /** What the platform goes by of a proxy's answer: its entries, as Next.js's own server does, or what any reader of it sees. */
    goesBy?: "entries" | "anything";
    /** Whether the plugin runs where Node's own means are to be had. */
    inNode?: boolean;
    maze?: FakeMaze;
}

/** Stands for Next.js's own server: it asks the proxy first, and writes down what that says the way Next.js does. */
async function nextWith({ goesBy = "entries", inNode = true, maze = fakeMaze() }: Played = {}) {
    const real = globalThis.fetch;
    const fetchBoth = ((input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : real(input, init))) as typeof fetch;
    vi.stubGlobal("fetch", fetchBoth);
    const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, trustProxy: 1, ...(inNode ? {} : { fetch: fetchBoth }), ...quiet });
    const questions: string[] = [];
    let isDown = false;
    const itself = (path: string, res: http.ServerResponse, method = "GET") => {
        // The website's own code under an API is asked for the usual methods alone. To any other Next.js says this itself.
        const { status = 200, heads, body } = method === "PROPFIND" && SITE[path]?.heads.some(([, said]) => said === "application/json") ? NOT_ASKED : (SITE[path] ?? SITE["/no-such-page"]);
        res.statusCode = status;
        heads.forEach(([name, value]) => res.setHeader(name, value));
        if (body !== "") {
            res.write(body.slice(0, 5));
        }
        res.end(body.slice(5));
    };
    server = http.createServer(async (req, res) => {
        const path = (req.url ?? "/").split("?")[0];
        if (req.headers[TRIED_HEADER] !== undefined) {
            questions.push(String(req.headers[INNER_HEADER] ?? ""));
            if (isDown) {
                req.socket.destroy();
                return;
            }
        }
        if (req.headers["x-bare"] !== undefined) {
            return itself(path, res, req.method);
        }
        const said = await run(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers as Record<string, string> }));
        if (said === undefined) {
            return itself(path, res, req.method);
        }
        // From here on it is what Next.js does (resolve-routes.js and router-server.js).
        const heads: Record<string, string | string[]> = {};
        const cookies: string[] = [];
        for (const [name, value] of goesBy === "entries" ? said.headers.entries() : [...said.headers]) {
            if (name.toLowerCase() === "set-cookie") {
                cookies.push(value);
            }
            heads[name] = name.toLowerCase() !== "set-cookie" ? value : cookies.length === 1 ? cookies[0] : cookies;
        }
        Object.entries(heads).forEach(([name, value]) => (name === "content-length" ? undefined : res.setHeader(name, value)));
        res.statusCode = said.status;
        if (heads.location !== undefined && said.status > 300 && said.status < 400) {
            return res.end(String(heads.location));
        }
        for (const reader = said.body?.getReader(); reader !== undefined; ) {
            const { done, value } = await reader.read();
            if (done) {
                break;
            }
            res.write(value);
        }
        res.end();
    });
    await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    vi.stubEnv("__NEXT_PRIVATE_ORIGIN", `http://localhost:${port}`);
    /** One request and its answer to the letter. What time it is differs; where that is said does not. */
    const ask = (path: string, from: string, more: Record<string, string> = {}, method = "GET") =>
        new Promise<{ status?: number; lines: string[]; body: string }>((resolve, reject) => {
            http.request({ host: "127.0.0.1", port, method, path, agent: false, headers: { "user-agent": "agent/1.0", "x-forwarded-for": from, host: "shop.acme-store.com", ...more } }, (got) => {
                let body = "";
                got.setEncoding("utf8").on("data", (piece) => (body += piece));
                got.on("end", () => resolve({ status: got.statusCode, lines: got.rawHeaders.flatMap((one, at, all) => (at % 2 === 0 ? [`${one}: ${/^date$/i.test(one) ? "#" : all[at + 1]}`] : [])), body }));
            })
                .on("error", reject)
                .end();
        });
    await ask("/", "198.51.100.200");
    await ask("/?ref=..%2F..%2F..%2Fetc%2Fpasswd", HELD);
    return { ask, questions, maze, setDown: (is: boolean) => (isDown = is) };
}
const BARE = { "x-bare": "1" };

describe("on a Next.js server of the owner's own", () => {
    it.each([["in Node", true], ["where nothing of Node is to be had", false]])("somebody held reads what the website writes, to the letter, %s", async (_, inNode) => {
        const { ask } = await nextWith({ inNode });
        for (const path of ["/pricing", "/no-such-page", "/api/orders"]) {
            const bare = await ask(path, "198.51.100.1", BARE);
            expect(await ask(path, HELD), path).toEqual(bare);
            // Somebody nobody has anything against gets the same, too.
            expect(await ask(path, "198.51.100.2"), path).toEqual(bare);
        }
    });

    it("says nothing at all to a method that no code under an API is asked for there, and shows its page where there is no such code", async () => {
        const { ask } = await nextWith();
        for (const [path, status] of [["/api/orders", 400], ["/api/orders/7", 400], ["/api/nothing-here", 404]] as const) {
            const bare = await ask(path, "198.51.100.1", BARE, "PROPFIND");
            expect(bare.status, path).toBe(status);
            expect(await ask(path, HELD, {}, "PROPFIND"), path).toEqual(bare);
        }
        // Any other is answered as it was.
        expect((await ask("/api/orders", HELD, {}, "PATCH")).body).toBe('{"error":"Sign in first."}');
    });

    it("says how long an answer is where the website does, and says twice what the website says twice", async () => {
        const { ask } = await nextWith();
        const bare = await ask("/ready", "198.51.100.1", BARE);
        expect(bare.lines).toContain("Content-Length: 38");
        expect(bare.lines.filter((line) => line === "x-nextjs-prerender: 1")).toHaveLength(2);
        expect(await ask("/ready", HELD)).toEqual(bare);
    });

    it("says of a robots.txt with one more address in it what the website says of its own, but not that it is that very text", async () => {
        const { ask } = await nextWith();
        const bare = await ask("/robots.txt", "198.51.100.1", BARE);
        const more = await ask("/robots.txt", "198.51.100.2");
        expect(bare.body).toBe(ROBOTS);
        expect(more.body).toMatch(/^User-agent: \*\nDisallow: \/cart\n(?:Disallow: \/\S+\n)+$/);
        expect(bare.lines.filter(isOfThatText)).toHaveLength(3);
        expect(more.lines).toEqual(bare.lines.filter((line) => !isOfThatText(line)).map((line) => line.replace(/^(Content-Length: ).*/, `$1${more.body.length}`)));
    });

    it("sends somebody on with the website's own words, once it has seen that they arrive", async () => {
        const { ask, questions } = await nextWith();
        const bare = await ask("/account", "198.51.100.1", BARE);
        const held = await ask("/account", HELD);
        expect(held.body).toBe("<html>This page sends you on.</html>");
        // One letter differs: "location" is the word Next.js goes by.
        expect(held).toEqual({ ...bare, lines: bare.lines.map((line) => line.replace(/^location/, "Location")) });
        await ask("/account", HELD);
        expect(questions).toHaveLength(1);
    });

    it("never loses where somebody is sent on to, on a platform that writes answers down in its own way", async () => {
        const { ask, questions } = await nextWith({ goesBy: "anything" });
        const held = await ask("/account", HELD);
        expect([held.status, held.lines.find((line) => line.startsWith("location"))]).toEqual([307, "location: http://shop.acme-store.com/login"]);
        expect(questions).toHaveLength(1);
    });

    it("asks again what becomes of its answers, where it could not be told", async () => {
        const { ask, questions, setDown } = await nextWith();
        setDown(true);
        expect((await ask("/account", HELD)).body).toBe("http://shop.acme-store.com/login");
        setDown(false);
        expect((await ask("/account", HELD)).body).toBe("<html>This page sends you on.</html>");
        expect(questions).toHaveLength(2);
    });

    it("answers that question to nobody else", async () => {
        const { ask } = await nextWith();
        const bare = await ask("/pricing", "198.51.100.1", BARE);
        expect(await ask("/pricing", "198.51.100.3", { [TRIED_HEADER]: "1" })).toEqual(bare);
        expect(await ask("/pricing", "198.51.100.3", { [TRIED_HEADER]: "1", [INNER_HEADER]: "guessed" })).toEqual(bare);
    });

    it("hands out a file of the maze's the way Next.js hands out a file", async () => {
        const maze = fakeMaze(pack({ headers: {} }));
        maze.mazeResponse = () => answer("PORT=3000\n", 200, [["content-type", "text/plain; charset=utf-8"], ["etag", 'W/"a-1"'], ["accept-ranges", "bytes"], ["last-modified", "Wed, 16 Dec 2026 15:32:03 GMT"]]);
        const { ask } = await nextWith({ maze });
        const { lines, body } = await ask("/.env", "198.51.100.4");
        expect(body).toBe("PORT=3000\n");
        // The word for a server in front, which takes it out, stands before all that.
        expect(lines.map((line) => line.split(":")[0]).slice(0, 8)).toEqual(["X-Accel-Expires", "Accept-Ranges", "Cache-Control", "Last-Modified", "ETag", "Content-Type", "Content-Length", "Date"]);
        expect(lines).toContain("Content-Length: 10");
    });

    it("gives the type of what an API says in a list of one where the website's own is not pressed, so that Next.js does not press it either", async () => {
        const { maze } = await nextWith();
        const typeOf = async (vary: string) => {
            const fetchBoth = (async (input: RequestInfo | URL, init?: RequestInit) =>
                String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : new Response('{"error":"Sign in first."}', { status: 401, headers: { vary, "content-type": "application/json" } })) as typeof fetch;
            const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, trustProxy: 1, fetch: fetchBoth, ...quiet });
            const from = { "x-forwarded-for": HELD, host: "shop.acme-store.com" };
            await run(new Request("http://shop.acme-store.com/?ref=..%2F..%2F..%2Fetc%2Fpasswd", { headers: from }));
            const said = await run(new Request("http://shop.acme-store.com/api/orders", { headers: from }));
            return Object.fromEntries(said?.headers.entries() ?? [])["content-type"];
        };
        expect(await typeOf(ROUTER)).toEqual(["application/json"]);
        expect(await typeOf(`${ROUTER}, Accept-Encoding`)).toBe("application/json");
    });

    it("leaves an answer as it is on a platform that writes every answer down itself", async () => {
        const { maze } = await nextWith();
        vi.stubEnv("VERCEL", "1");
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet });
        const said = await run(new Request("https://shop.acme-store.com/.env", { headers: { "x-real-ip": "198.51.100.5" } }));
        expect(await said?.text()).toBe("SECRET=fake_123");
        expect(Object.hasOwn(said?.headers ?? {}, "entries")).toBe(false);
    });
});

describe("the robots.txt of a website in Node", () => {
    /** A website that says something of its robots.txt, or has none. */
    async function websiteWith(robots: { status?: number; heads: [string, string][]; body: string }) {
        const [real, maze] = [globalThis.fetch, fakeMaze()];
        vi.stubGlobal("fetch", ((input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : real(input, init))) as typeof fetch);
        const plugin = mazeNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, trustProxy: 1, ...quiet });
        const page = { heads: [["X-Powered-By", "Express"], ["x-shop", "yes"], ["Content-Type", "text/html"]] as [string, string][], body: "<h1>Shop</h1>" };
        const itself = (req: http.IncomingMessage, res: http.ServerResponse) => {
            const { status = 200, heads, body }: typeof robots = req.url === "/robots.txt" ? robots : page;
            res.statusCode = status;
            heads.forEach(([name, value]) => res.setHeader(name, value));
            res.end(body);
        };
        server = http.createServer((req, res) => void (req.headers["x-bare"] === undefined ? plugin(req, res, () => itself(req, res)) : itself(req, res)));
        await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
        const { port } = server.address() as AddressInfo;
        const ask = (from: string, path = "/robots.txt", more: Record<string, string> = {}) =>
            new Promise<{ status?: number; lines: string[]; body: string }>((resolve, reject) => {
                http.get({ host: "127.0.0.1", port, path, agent: false, headers: { "user-agent": "agent/1.0", "x-forwarded-for": from, ...more } }, (got) => {
                    let body = "";
                    got.setEncoding("utf8").on("data", (piece) => (body += piece));
                    got.on("end", () => resolve({ status: got.statusCode, lines: got.rawHeaders.flatMap((one, at, all) => (at % 2 === 0 ? [`${one}: ${/^date$/i.test(one) ? "#" : all[at + 1]}`] : [])), body }));
                }).on("error", reject);
            });
        await ask("198.51.100.200", "/");
        return ask;
    }

    it("says with one more address in it what it said before, but not that it is that very text", async () => {
        const ask = await websiteWith({ heads: AS_A_FILE, body: ROBOTS });
        const [bare, more] = [await ask("198.51.100.1", "/robots.txt", BARE), await ask("198.51.100.2")];
        expect(more.body).toMatch(/^User-agent: \*\nDisallow: \/cart\n(?:Disallow: \/\S+\n)+$/);
        expect(more.lines).toEqual(bare.lines.filter((line) => !isOfThatText(line)).map((line) => line.replace(/^(Content-Length: ).*/, `$1${more.body.length}`)));
        // Whoever has the website's own already gets the whole of it, and not that nothing has changed.
        expect(await ask("198.51.100.3", "/robots.txt", { "if-none-match": 'W/"1e-1a1cbc61313"' })).toEqual(more);
    });

    it("is kept by others for a day at most, and nothing is said of it that the website does not say", async () => {
        const says = async (heads: [string, string][]) => {
            const ask = await websiteWith({ heads, body: ROBOTS });
            const { lines } = await ask("198.51.100.2");
            await new Promise<void>((resolve) => (server?.closeAllConnections(), server?.close(() => resolve())));
            return lines.filter((line) => /^(?:cache-control|content-type|expires|set-cookie)/i.test(line));
        };
        expect(await says([["Cache-Control", "public, max-age=3600, s-maxage=86400"]])).toEqual(["Cache-Control: public, max-age=3600, s-maxage=86400"]);
        for (const long of ["public, max-age=31536000", "s-maxage=604800", "public, max-age=60, immutable"]) {
            expect(await says([["Cache-Control", long], ["Expires", "Tue, 01 Dec 2037 10:00:00 GMT"], ["Set-Cookie", "a=b"]]), long).toEqual([]);
        }
    });

    it("is one as the website says things, where it has none", async () => {
        const ask = await websiteWith({ status: 404, heads: [["X-Only-Here", "1"], ["Content-Type", "text/html"]], body: "<h1>Nothing here</h1>" });
        for (const number of [1, 2, 3]) {
            await ask(`198.51.100.${number}`, `/page-${number}`);
        }
        const { status, lines, body } = await ask("198.51.100.4");
        expect([status, body]).toEqual([200, expect.stringMatching(/^User-agent: \*\n(?:Disallow: \/\S+\n)+$/)]);
        expect(lines).toEqual(["X-Powered-By: Express", "x-shop: yes", "Content-Type: text/plain; charset=utf-8", "Date: #", "Connection: close", `Content-Length: ${body.length}`]);
    });
});

describe("a file of the maze's", () => {
    const FILE: [string, string][] = [["content-type", "text/plain; charset=utf-8"], ["etag", 'W/"a-1"'], ["accept-ranges", "bytes"], ["last-modified", "Wed, 16 Dec 2026 15:32:03 GMT"]];

    /** A server in Node with a maze that has one file. */
    async function inNode(says: (asked: Record<string, unknown>) => Response) {
        const maze = fakeMaze(pack({ headers: {} }));
        maze.mazeResponse = says;
        const plugin = mazeNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, trustProxy: 1, fetch: maze.fetch, ...quiet });
        server = http.createServer((req, res) => void plugin(req, res, () => res.end("the website")));
        await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
        const { port } = server.address() as AddressInfo;
        const ask = (method: string, more: Record<string, string> = {}) =>
            new Promise<{ status?: number; names: string[]; length?: string; body: string }>((resolve, reject) => {
                const asked = http.request({ host: "127.0.0.1", port, path: "/.env", method, agent: false, headers: { "user-agent": "agent/1.0", "x-forwarded-for": "198.51.100.9", ...more } }, (got) => {
                    let body = "";
                    got.setEncoding("utf8").on("data", (piece) => (body += piece));
                    got.on("end", () => resolve({ status: got.statusCode, names: got.rawHeaders.filter((_, at) => at % 2 === 0), length: got.headers["content-length"], body }));
                });
                asked.on("error", reject).end();
            });
        return { ask, maze };
    }

    it("says how long it is where servers in Node say it, before the time", async () => {
        const { ask } = await inNode(() => answer("PORT=3000\n", 200, FILE));
        await ask("GET");
        const { names, length, body } = await ask("GET");
        expect([body, length]).toEqual(["PORT=3000\n", "10"]);
        expect(names.slice(-6, -1)).toEqual(["Last-Modified", "ETag", "Content-Type", "Content-Length", "Date"]);
    });

    it("tells whoever only asks about it how long it is", async () => {
        const { ask } = await inNode((asked) => answer("", 200, [...FILE, ["content-length", asked.method === "HEAD" ? "758" : "1"]]));
        await ask("GET");
        expect(await ask("HEAD")).toMatchObject({ status: 200, length: "758", body: "" });
        // Of an answer that is there, its length is what it is, whatever the service says.
        expect(await ask("GET")).toMatchObject({ status: 200, length: "0", body: "" });
    });

    it("is no page where somebody has it already: nothing is said that is said with pages alone", async () => {
        const { ask } = await inNode(() => answer("", 304, FILE.filter(([name]) => name !== "content-type")));
        await ask("GET", { "x-forwarded-for": "203.0.113.9" });
        for (let again = 0; again < 3; again++) {
            expect((await ask("GET", { "x-forwarded-for": "203.0.113.9" })).names).toEqual(["X-Accel-Expires", "Accept-Ranges", "Cache-Control", "Last-Modified", "ETag", "Date", "Connection"]);
        }
    });

    it("is asked for in parts, or only if it has changed, in the words of a browser and in no others", async () => {
        const { ask, maze } = await inNode(() => answer("PORT", 206, [...FILE, ["content-range", "bytes 0-3/10"]]));
        await ask("GET");
        const part = await ask("GET", { range: "bytes=0-3", "if-none-match": 'W/"a-1"', "if-modified-since": "Wed, 16 Dec 2026 15:32:03 GMT", "if-range": '"b"' });
        expect([part.status, part.length, part.body]).toEqual([206, "4", "PORT"]);
        expect(part.names.slice(-5, -1)).toEqual(["Content-Type", "Content-Range", "Content-Length", "Date"]);
        expect(mazeCalls(maze).at(-1)?.body?.headers).toMatchObject({ range: "bytes=0-3", "if-none-match": 'W/"a-1"', "if-modified-since": "Wed, 16 Dec 2026 15:32:03 GMT", "if-range": '"b"' });
        await ask("GET", { range: "secret=1", "if-none-match": "my password", "if-modified-since": "soon", "if-range": "a b" });
        expect(Object.keys(mazeCalls(maze).at(-1)?.body?.headers as object).filter((name) => /range|^if-/.test(name))).toEqual([]);
    });
});
