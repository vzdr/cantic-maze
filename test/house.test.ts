// What a website says along with whatever it answers, a made-up file says as well. First of all, what must never be in there: anything about a visitor, and anything that does more
// than stand beside an answer.

import * as http from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { linesIn } from "../src/answers.js";
import { withMaze } from "../src/cloudflare.js";
import { createHouse, type Lines } from "../src/house.js";
import { mazeNode } from "../src/node.js";
import { answer, ENDPOINT, fakeMaze, pack, quiet, SITE_KEY } from "./helpers.js";

const PAGE = "text/html; charset=utf-8";
const DATA = "application/json";
const FILE = "text/plain";
const uuid = () => crypto.randomUUID();

/** A website that says something along with each answer, and visitors that come one after the other, each from an address of their own and to one of their own. */
function heardFrom(answers: { type?: string; whom?: string; pathname?: string; lines: Lines }[], everyMs = 1000) {
    let at = 1_800_000_000_000;
    const house = createHouse(() => at);
    const comes = ({ type = PAGE, whom, pathname, lines }: (typeof answers)[number], number: number) => {
        at += everyMs;
        house.hears(type, pathname ?? `/page-${number}`, () => whom ?? `198.51.100.${number}`, () => lines);
    };
    answers.forEach(comes);
    return { house, comes, says: (type = PAGE) => Object.fromEntries(house.says(type)?.headers ?? []), later: (ms: number) => (at += ms) };
}
const three = (lines: (number: number) => Lines, type = PAGE) => [1, 2, 3].map((number) => ({ type, lines: lines(number) }));

describe("what a website says along with its answers", () => {
    it("is not known from one visitor, however much they open, nor from one page, however many open it", () => {
        const lines: Lines = [["X-Shop", "yes"]];
        expect(heardFrom([1, 2, 3, 4, 5].map((number) => ({ whom: "198.51.100.1", pathname: `/${number}`, lines }))).house.says(PAGE)).toBeUndefined();
        expect(heardFrom([1, 2, 3, 4, 5].map((number) => ({ whom: `198.51.100.${number}`, pathname: "/", lines }))).house.says(PAGE)).toBeUndefined();
        // Nor where nobody knows who comes.
        expect(heardFrom([1, 2, 3, 4, 5].map(() => ({ whom: "", lines }))).house.says(PAGE)).toBeUndefined();
        expect(heardFrom(three(() => lines).slice(1)).house.says(PAGE)).toBeUndefined();
        expect(heardFrom(three(() => lines)).says()).toEqual({ "x-shop": "yes" });
    });

    it("holds nothing about a visitor", () => {
        const own = (number: number): Lines => [
            ["X-Client-IP", `203.0.113.${number}`],
            ["X-Seen-From", `2001:db8:${number}::1`],
            ["X-Forwarded-For", `203.0.113.1${number}, 10.0.0.1`],
            ["X-Country", ["RS", "GB", "ES"][number - 1]],
            ["X-City", ["Belgrade", "London", "Madrid"][number - 1]],
            ["X-User", ["anna", "ben", "cleo"][number - 1]],
            ["X-Customer", String(4710 + number)],
            ["Set-Cookie", `session=${number}`],
            ["X-Path", `/page-${number}`],
            ["X-Shop", "yes"],
        ];
        expect(heardFrom(three(own)).says()).toEqual({ "x-shop": "yes" });
    });

    it("holds nothing that does more than stand beside an answer", () => {
        const does: Lines = [
            ["Set-Cookie", "a=b"], ["Location", "/x"], ["Refresh", "0;url=/x"], ["Clear-Site-Data", '"*"'], ["Link", "</a.js>; rel=preload"], ["Cache-Control", "public, max-age=600"], ["Expires", "0"], ["Age", "3"],
            ["CDN-Cache-Control", "max-age=600"], ["Cloudflare-CDN-Cache-Control", "max-age=600"], ["Surrogate-Control", "max-age=600"], ["Surrogate-Key", "a b"], ["Cache-Tag", "a"], ["X-Accel-Expires", "600"], ["X-Accel-Redirect", "/files/a"],
            ["X-Accel-Buffering", "no"], ["X-Sendfile", "/files/a"], ["X-LiteSpeed-Cache-Control", "public"], ["X-Lighttpd-Send-File", "/files/a"], ["X-Reproxy-URL", "http://a"], ["X-Cache-Enabled", "True"], ["X-Middleware-Next", "1"], ["X-Middleware-Rewrite", "/a"],
            ["X-Nextjs-Cache", "HIT"], ["X-Matched-Path", "/a"], ["Content-Type", PAGE], ["Content-Length", "12"], ["Content-Encoding", "gzip"], ["Content-Range", "bytes 0-1/2"], ["Content-Disposition", "attachment"], ["Transfer-Encoding", "chunked"],
            ["ETag", '"1"'], ["Last-Modified", "Tue, 01 Dec 2026 10:00:00 GMT"], ["Accept-Ranges", "bytes"], ["Allow", "GET"], ["WWW-Authenticate", "Basic"], ["Retry-After", "1"], ["Connection", "keep-alive"], ["Keep-Alive", "timeout=5"],
            ["Upgrade", "h2c"], ["Trailer", "x"], ["Proxy-Authenticate", "Basic"], ["Date", "Tue, 01 Dec 2026 10:00:00 GMT"], ["Service-Worker-Allowed", "/"], ["Speculation-Rules", '"/a.json"'], ["SourceMap", "/a.map"], ["X-RateLimit-Remaining", "99"], ["RateLimit", "99"],
        ];
        expect(heardFrom(three(() => [...does, ["X-Shop", "yes"]])).says()).toEqual({ "x-shop": "yes" });
    });

    it("is what every one of the last answers said, in the website's letters and its order", () => {
        const usual: Lines = [["X-Powered-By", "Express"], ["strict-transport-security", "max-age=31536000"], ["Vary", "Origin"], ["Vary", "Accept-Encoding"], ["Content-Language", "en"], ["Server", "gunicorn/21.2.0"]];
        const { house } = heardFrom([{ lines: [...usual, ["X-Only-Here", "1"]] }, { lines: usual }, { lines: [...usual].reverse() }, { lines: [["X-New", "1"], ...usual] }]);
        expect(house.says(PAGE)).toEqual({
            // Two lines of one name are read as one, in their order. That was another one the third time, and three were told this.
            headers: [["x-powered-by", "Express"], ["strict-transport-security", "max-age=31536000"], ["vary", "Origin, Accept-Encoding"], ["content-language", "en"], ["server", "gunicorn/21.2.0"]],
            like: [["X-New", "1"], ...usual],
        });
        // Whatever is too long to be a header of every answer is left out.
        expect(heardFrom(three(() => [["X-Long", "a".repeat(3000)]])).says()).toEqual({});
    });

    it("is another thing for pages, for data and for files, and what they have in common where one of them was not seen yet", () => {
        const page: Lines = [["X-Powered-By", "Next.js"], ["Referrer-Policy", "no-referrer"]];
        const data: Lines = [["Access-Control-Allow-Origin", "*"], ["Referrer-Policy", "no-referrer"]];
        const { says, comes } = heardFrom([...three(() => page), ...[4, 5, 6].map(() => ({ type: DATA, lines: data }))]);
        expect(says("text/html")).toEqual({ "x-powered-by": "Next.js", "referrer-policy": "no-referrer" });
        expect(says("application/problem+json; charset=utf-8")).toEqual({ "access-control-allow-origin": "*", "referrer-policy": "no-referrer" });
        expect(says("application/sql")).toEqual({ "referrer-policy": "no-referrer" });
        [7, 8, 9].forEach((number) => comes({ type: ["text/css", "image/png", "text/plain"][number - 7], lines: [["X-File", "1"]] }, number));
        expect(says("application/sql")).toEqual({ "x-file": "1" });
        // One visitor who opened a page, a file and an address of the API is still one.
        expect(heardFrom([PAGE, DATA, FILE].map((type) => ({ type, whom: "198.51.100.1", lines: page }))).house.says(PAGE)).toBeUndefined();
        expect(heardFrom([PAGE, DATA, FILE].map((type) => ({ type, lines: page }))).says(FILE)).toEqual({ "x-powered-by": "Next.js", "referrer-policy": "no-referrer" });
    });

    it("has a number of its own for each answer, drawn like the website's", () => {
        const given = Array.from({ length: 8 }, () => ({ id: uuid(), trace: `00-${uuid().replaceAll("-", "")}-${uuid().replaceAll("-", "").slice(16)}-01`, nonce: btoa(uuid().slice(0, 12)) }));
        const { house } = heardFrom(
            given.map(({ id, trace, nonce }, at) => ({ lines: [["X-Request-Id", id], ["Traceparent", trace], ["Content-Security-Policy", `default-src 'self'; script-src 'nonce-${nonce}' 'strict-dynamic'`], ["X-Runtime", `0.0${12340 + at}`]] })),
        );
        const seen = new Set(given.flatMap(({ id, trace, nonce }) => [id, trace, nonce]));
        for (let time = 0; time < 200; time++) {
            const { "x-request-id": id, traceparent, "content-security-policy": policy, "x-runtime": took } = Object.fromEntries(house.says(PAGE)?.headers ?? []);
            expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
            expect(traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
            const [, nonce] = /^default-src 'self'; script-src 'nonce-([\w+/]{16})' 'strict-dynamic'$/.exec(policy) ?? [];
            expect(took).toMatch(/^0\.01\d{4}$/);
            for (const one of [id, traceparent, nonce]) {
                expect(one !== undefined && !seen.has(one), one).toBe(true);
                seen.add(one);
            }
        }
    });

    it.each([
        ["12.3ms", /^1\d\.\dms$/],
        ["7 ms", /^7 ms$/],
        ["0.004213", /^0\.004\d{3}$/],
        ["0.5s", /^0\.5s$/],
    ])("says how long something took as the website writes it: %s", (took, like) => {
        const { says } = heardFrom([took, took, "3.0"].map((value) => ({ lines: [["X-Response-Time", value]] })));
        const all = new Set(Array.from({ length: 60 }, () => says()["x-response-time"]));
        expect([...all].every((one) => like.test(one) || /^3\.\d$/.test(one)), [...all].join(" ")).toBe(true);
    });

    it("names one of several machines where more than one visitor was told of it", () => {
        const { house } = heardFrom(["web-1", "web-2", "web-1", "web-2", "web-3"].map((machine) => ({ lines: [["X-Served-By", machine], ["X-Cache", machine === "web-3" ? "MISS" : "HIT"]] })));
        const named = Array.from({ length: 60 }, () => Object.fromEntries(house.says(PAGE)?.headers ?? []));
        expect(new Set(named.map((one) => one["x-served-by"]))).toEqual(new Set(["web-1", "web-2"]));
        expect(new Set(named.map((one) => one["x-cache"]))).toEqual(new Set(["HIT"]));
    });

    it("changes with the website within minutes, and costs a busy one nothing", () => {
        const { comes, says, house, later } = heardFrom(Array.from({ length: 8 }, () => ({ lines: [["X-App-Version", "1.0"]] })), 10);
        expect(says()).toEqual({ "x-app-version": "1.0" });
        let looked = 0;
        for (let visitor = 0; visitor < 1000; visitor++) {
            house.hears(PAGE, `/${visitor}`, () => `10.0.${visitor % 250}.1`, () => (looked++, []));
        }
        expect(looked).toBe(0);
        for (let minute = 0; minute < 8; minute++) {
            later(60_000);
            comes({ whom: `192.0.2.${minute}`, pathname: `/new-${minute}`, lines: [["X-App-Version", "1.1"]] }, 0);
        }
        expect(says()).toEqual({ "x-app-version": "1.1" });
        // Where only the same few visitors come to the same few pages it changes as well, and is never forgotten on the way.
        for (let minute = 0; minute < 8; minute++) {
            later(60_000);
            comes({ whom: `192.0.2.${minute}`, pathname: `/new-${minute}`, lines: [["X-App-Version", "1.2"]] }, 0);
            expect(house.says(PAGE)).toBeDefined();
        }
        expect(says()).toEqual({ "x-app-version": "1.2" });
        // Somebody new at one page and known at another would take the place of two.
        later(60_000);
        comes({ whom: "192.0.2.1", pathname: "/new-2", lines: [["X-Other", "1"]] }, 0);
        expect(says()).toEqual({ "x-app-version": "1.2" });
    });
});

describe("a made-up file", () => {
    const servers: http.Server[] = [];
    afterEach(async () => {
        await Promise.all(servers.splice(0).map((server) => (server.closeAllConnections(), new Promise((resolve) => server.close(resolve)))));
    });
    const PEOPLE = { "sec-fetch-dest": "document", "sec-fetch-mode": "navigate", "sec-fetch-site": "none", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36" };

    /** A website on a server of its own that writes its headers all at once or one by one, with the plugin in front. */
    async function websiteThatSays(lines: (type: string) => Lines, isAtOnce: boolean, last: (body: string) => Lines = () => []) {
        const maze = fakeMaze(pack({ headers: { "x-powered-by": "Express", "x-frame-options": "DENY", "x-content-type-options": "nosniff" } }));
        maze.mazeResponse = () => answer("DB_PASSWORD=made-up", 200, [["content-type", FILE], ["last-modified", "Tue, 01 Dec 2026 10:00:00 GMT"], ["cache-control", "no-store"]]);
        const plugin = mazeNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: 1, ...quiet });
        const site = (req: http.IncomingMessage, res: http.ServerResponse) => {
            const [type, body] = req.url?.endsWith(".txt") ? [FILE, "plain"] : [PAGE, "<h1>Shop</h1>"];
            const said: Lines = [...lines(type), ["Content-Type", type], ...last(body)];
            if (isAtOnce) {
                return void res.writeHead(200, said.flat()).end(body);
            }
            said.forEach(([name, value]) => res.setHeader(name, value));
            res.end(body);
        };
        const server = http.createServer((req, res) => void plugin(req, res, () => site(req, res)));
        servers.push(server);
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address() as AddressInfo;
        return (from: string, path: string, headers: Record<string, string> = PEOPLE) =>
            new Promise<{ status: number; names: string[]; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
                http.get({ host: "127.0.0.1", port, path, agent: false, headers: { ...headers, host: "shop.acme-store.com", "x-forwarded-for": from } }, (res) => {
                    let body = "";
                    res.on("data", (piece) => (body += piece)).on("end", () => resolve({ status: res.statusCode ?? 0, names: res.rawHeaders.filter((_, at) => at % 2 === 0), headers: res.headers, body }));
                }).on("error", reject);
            });
    }
    const TOOL = { "user-agent": "python-requests/2.32" };

    it.each([
        ["all at once, with their length", true, (body: string): Lines => [["content-length", String(body.length)]], ["content-length"], []],
        ["one by one, and Node says how long it is", false, () => [], [], ["Content-Length"]],
        ["behind a server that says the time itself", true, (body: string): Lines => [["Date", new Date().toUTCString()], ["Server", "gunicorn"], ["Content-Length", String(body.length)]], ["Date", "Server", "Content-Length"], []],
    ])("says what the website's own files say, in their letters and their order: %s", async (_how, isAtOnce, last, itsLast, nodesLast) => {
        const ask = await websiteThatSays(
            (type) => [
                ["x-request-id", uuid()],
                ["Strict-Transport-Security", "max-age=31536000"],
                ["content-security-policy", "default-src 'self'"],
                ["X-App", "shop 4.2"],
                ...(type === PAGE ? ([["X-Powered-By", "Express"]] as Lines) : []),
            ],
            isAtOnce,
            last,
        );
        await ask("198.51.100.1", "/a.txt");
        // Until three have come, it says what the service was told from outside.
        const early = await ask("203.0.113.1", "/.env", TOOL);
        expect([early.body, early.headers["x-frame-options"], early.headers["x-powered-by"], early.headers["x-app"]]).toEqual(["DB_PASSWORD=made-up", "DENY", "Express", undefined]);
        const real = await ask("198.51.100.2", "/b.txt");
        await ask("198.51.100.3", "/c.txt");
        const fake = await ask("203.0.113.2", "/.env", TOOL);
        expect(fake.body).toBe("DB_PASSWORD=made-up");
        const own = ["x-request-id", "Strict-Transport-Security", "content-security-policy", "X-App"];
        expect(real.names.slice(0, 4)).toEqual(own);
        expect(fake.names.slice(0, 4)).toEqual(own);
        const nodes = [...((itsLast as string[]).includes("Date") ? [] : ["Date"]), "Connection", ...nodesLast];
        expect(real.names).toEqual([...own, "Content-Type", ...itsLast, ...nodes]);
        // Beside them only what a file says of itself. A server in front goes by the first of these and takes it out.
        expect(fake.names).toEqual([...own, "Content-Type", ...itsLast, "X-Accel-Expires", "Cache-Control", "Last-Modified", ...nodes]);
        expect(fake.headers["content-length"]).toBe(String("DB_PASSWORD=made-up".length));
        expect(fake.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
        expect(fake.headers["x-request-id"]).not.toBe(real.headers["x-request-id"]);
        // What stands in front of the plugin says it, and will say it here as well.
        expect([fake.headers["x-frame-options"], fake.headers["x-content-type-options"], fake.headers["x-powered-by"]]).toEqual([undefined, undefined, undefined]);
    });

    it("learns nothing from somebody who is signed in, from what is not there, or from what was sent", async () => {
        const ask = await websiteThatSays(() => [["X-App", "shop"]], true);
        for (const number of [1, 2, 3, 4]) {
            await ask(`198.51.100.${number}`, `/${number}.txt`, { ...PEOPLE, cookie: "session=0123456789abcdef0123" });
            await ask(`198.51.101.${number}`, `/${number}.txt`, { ...PEOPLE, authorization: "Bearer 0123456789abcdef0123" });
        }
        expect((await ask("203.0.113.2", "/.env", TOOL)).headers["x-app"]).toBeUndefined();
        for (const number of [1, 2, 3]) {
            await ask(`198.51.100.${number}`, `/${number}.txt`, { ...PEOPLE, cookie: "_ga=GA1.1.123.456" });
        }
        expect((await ask("203.0.113.3", "/.env", TOOL)).headers["x-app"]).toBe("shop");
    });

    it("is written over HTTP/2 as well, where Node only keeps a list", () => {
        const list = { "x-app": "shop", vary: ["a", "b"], "x-none": undefined };
        expect(linesIn({ getHeaders: () => list } as unknown as http.ServerResponse)).toEqual([["x-app", "shop"], ["vary", "a"], ["vary", "b"]]);
    });

    it("says on Cloudflare what the website's answers say there", async () => {
        const maze = fakeMaze(pack({ headers: { "x-frame-options": "DENY" } }));
        maze.mazeResponse = () => answer("DB_PASSWORD=made-up", 200, [["content-type", FILE]]);
        const origin = async () => new Response("plain", { headers: { "content-type": FILE, "cf-cache-status": "DYNAMIC", server: "cloudflare", "x-app": "shop", "cf-ray": `${uuid().replaceAll("-", "").slice(16)}-VIE` } });
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin, ...quiet } as Parameters<typeof withMaze>[0]);
        const waiting: Promise<unknown>[] = [];
        const ctx = { waitUntil: (task: Promise<unknown>) => void waiting.push(task), passThroughOnException: () => undefined };
        const ask = async (from: string, path: string, headers: Record<string, string>) => {
            const got = await worker.fetch(new Request(`https://shop.acme-store.com${path}`, { headers: { ...headers, "cf-connecting-ip": from } }), { CANTIC_SITE_KEY: SITE_KEY } as never, ctx as never);
            await Promise.all(waiting.splice(0));
            return got;
        };
        for (const number of [0, 1, 2, 3]) {
            await ask(`198.51.100.${number}`, `/${number}.txt`, PEOPLE);
        }
        const fake = await ask("203.0.113.2", "/.env", TOOL);
        expect(await fake.text()).toBe("DB_PASSWORD=made-up");
        expect(Object.fromEntries(fake.headers)).toEqual({ "cache-control": "no-store", "cf-cache-status": "DYNAMIC", "cf-ray": expect.stringMatching(/^[0-9a-f]{16}-VIE$/), "content-type": FILE, server: "cloudflare", "x-app": "shop" });
    });
});
