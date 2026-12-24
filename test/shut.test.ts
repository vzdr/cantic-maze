// Nothing that a held visitor sends reaches the website, whatever it is and however it is written.
//
// A real server, and requests written by hand into its connection: with names that are none, with
// methods nobody has heard of, half broken, all but broken. Everything the visitor sends says one
// word that nothing else says. The website writes down all it is given, and must never read it.

import { createServer, type IncomingMessage, type Server } from "node:http";
import * as http from "node:http";
import * as http2 from "node:http2";
import * as net from "node:net";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import * as zlib from "node:zlib";

import { afterEach, describe, expect, it } from "vitest";

import { decoyNode } from "../src/node.js";
import { ENDPOINT, fakeMaze, pack, quiet, settled, SITE_KEY } from "./helpers.js";

const WORD = "zzbluebirdzz";
const HELD = "203.0.113.9";
const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";

let running: { close: (done: () => void) => unknown } | null = null;
afterEach(async () => {
    await new Promise<void>((resolve) => (running === null ? resolve() : running.close(() => resolve())));
    running = null;
});

/** What the website was given of one request: all there is to read in it. */
async function readAll(req: IncomingMessage): Promise<string> {
    let body = "";
    for await (const piece of req) {
        body += String(piece);
    }
    return JSON.stringify([req.method, req.url, req.headers, req.rawHeaders, req.headersDistinct, body]);
}

function shop(listen: (server: Server) => void) {
    const maze = fakeMaze(pack({ traps: ["/.env"], site: "https://shop.example" }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const middleware = decoyNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, trustProxy: true, ...quiet });
    // The maze service is made up, and the shop's questions to itself are real.
    const really = globalThis.fetch;
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : really(input, init))) as typeof fetch;
    const given: string[] = [];
    const server = createServer((req, res) => {
        void middleware(req, res, () => {
            void readAll(req).then((all) => {
                given.push(all);
                const pathname = (req.url ?? "/").split("?")[0];
                const signedIn = (req.headers.cookie ?? "").includes("session=");
                res.statusCode = pathname === "/nothing" ? 404 : pathname.startsWith("/api/") && !signedIn ? 401 : 200;
                res.setHeader("content-type", pathname.startsWith("/api/") ? "application/json" : "text/html");
                res.end(pathname.startsWith("/api/") ? (signedIn ? '{"yours":true}' : '{"error":"Sign in first."}') : `<h1>${pathname}</h1><a href="/pricing?plan=pro">Pro</a>`);
            });
        });
    });
    server.requestTimeout = 2000;
    listen(server);
    running = { close: (done) => ((globalThis.fetch = really), server.closeAllConnections(), server.close(done)) };
    return { given };
}

/** Writes a request into a connection as it is, and gives what came back within a moment. */
const raw = (to: net.NetConnectOpts, text: string) =>
    new Promise<string>((resolve) => {
        const socket = net.connect(to);
        let said = "";
        const done = () => {
            socket.destroy();
            resolve(said);
        };
        socket.setTimeout(700, done);
        socket.on("data", (piece) => {
            said += String(piece);
        });
        socket.on("error", done);
        socket.on("close", done);
        socket.write(text);
    });

const head = (method: string, target: string, headers: Record<string, string | string[]>) =>
    `${method} ${target} HTTP/1.1\r\n${Object.entries({ Host: "shop.example", "X-Forwarded-For": HELD, "User-Agent": "agent/1.0", Connection: "close", ...headers })
        .flatMap(([name, value]) => [value].flat().map((one) => `${name}: ${one}\r\n`))
        .join("")}\r\n`;

const SAYS = { Cookie: `session=${WORD}; theme=${WORD}`, Authorization: `Bearer ${WORD}`, "X-Api-Key": WORD, Referer: `https://shop.example/?${WORD}`, "X-Anything": WORD };
const body = `{"email":"a@b.co","password":"${WORD}","note":"${WORD}'"}`;
const sends = (extra: Record<string, string> = {}) => ({ ...SAYS, "Content-Type": "application/json", "Content-Length": String(body.length), ...extra });

const HOSTS = ["shop:99999", "user:pass@shop.example", "", " ", "[::1", "sh op", "shop.example:80:80", "%00", "a".repeat(300), "shop.example/../..", "*", "http://shop.example", "🦆".normalize()];
const TARGETS = [
    "/", "/pricing", `/pricing?x=${WORD}%27`, "/api/orders", "/api/orders/1", "/account", "/nothing", `/?a=1&b=${WORD}%27&c=%`, "//evil.example/pricing", "http://shop.example/pricing", "http://shop:99999/pricing", "https://user:pw@shop.example/account",
    `/pricing#${WORD}`, "/static/../../account", "/%2e%2e/account", "/account/.", "/account;x=1", "/account%00", "/account%0a", "/a%ff%fe", "/%", "?x", "*", "account", "/pricing?", `/pricing?plan=pro&next=${WORD}%27`,
];
const METHODS = ["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE", "TRACE", "PROPFIND", "PURGE", "SEARCH", "M-SEARCH", "LINK"];

describe("a held visitor's requests, written by hand", () => {
    it("bring nothing of its own to the website, however they are written", async () => {
        let port = 0;
        const { given } = shop((server) => server.listen(0, "127.0.0.1", () => (port = (server.address() as AddressInfo).port)));
        await settled();
        const to = { host: "127.0.0.1", port };
        // The list is there after the first request, and after the trick it is held.
        await raw(to, head("GET", "/", { "X-Forwarded-For": "198.51.100.7" }));
        await settled();
        await raw(to, head("GET", TRICK, {}));
        given.length = 0;

        const requests: string[] = [];
        for (const host of HOSTS) {
            for (const target of ["/account", "/api/orders", `/pricing?x=${WORD}%27`]) {
                requests.push(head("GET", target, { ...SAYS, Host: host }));
            }
            requests.push(head("POST", "/api/orders", sends({ Host: host })) + body);
        }
        for (const target of TARGETS) {
            for (const method of METHODS) {
                requests.push(["GET", "HEAD", "OPTIONS", "TRACE"].includes(method) ? head(method, target, SAYS) : head(method, target, sends()) + body);
            }
        }
        // What is sent along with a question, and what says how it is sent.
        requests.push(
            head("GET", "/pricing", sends()) + body,
            `${head("GET", "/pricing", { ...SAYS, "Transfer-Encoding": "chunked" })}${WORD.length.toString(16)}\r\n${WORD}\r\n0\r\n\r\n`,
            `${head("POST", "/api/orders", { ...SAYS, "Transfer-Encoding": "chunked" })}${WORD.length.toString(16)}\r\n${WORD}\r\n0\r\n\r\n`,
            head("POST", "/api/login", sends()) + body,
            head("POST", "/login", { ...SAYS, "Content-Type": "application/x-www-form-urlencoded", "Content-Length": "38" }) + `email=x&password=${WORD}&z=${WORD}`.slice(0, 38),
            head("POST", "/api/orders", sends({ Expect: "100-continue" })) + body,
            head("GET", "/pricing", { ...SAYS, Upgrade: "h2c", "HTTP2-Settings": WORD, Connection: "Upgrade, HTTP2-Settings" }),
            head("GET", "/pricing", { ...SAYS, Cookie: [`session=${WORD}`, `a=${WORD}`], "X-Forwarded-For": [WORD, HELD] }),
            head("GET", "/pricing", { ...SAYS, "X-Forwarded-Host": `${WORD}.example`, "X-Forwarded-Proto": WORD, "X-Real-IP": WORD, "Accept-Language": `\${jndi:${WORD}}`, Accept: `text/html"${WORD}`, "If-None-Match": `"${WORD}" <`, Range: WORD }),
            head("GET", "/api/orders", { ...SAYS, "Next-Action": WORD, RSC: WORD, "Next-Router-State-Tree": WORD, "X-Middleware-Subrequest": WORD, "X-Decoy-Inner": WORD, "X-Decoy-Ask": WORD, "X-Decoy-Test": WORD }),
        );
        for (let at = 0; at < requests.length; at += 40) {
            await Promise.all(requests.slice(at, at + 40).map((request) => raw(to, request)));
        }
        expect(requests.length).toBeGreaterThan(380);
        // The website answered most of them itself, as it answers a stranger.
        expect(given.length).toBeGreaterThan(200);
        expect(given.filter((all) => all.includes(WORD)).slice(0, 3)).toEqual([]);
        expect(given.filter((all) => /session=|authorization|x-anything/i.test(all)).slice(0, 3)).toEqual([]);
        // Nor does the website's code hear which of them are questions of the plugin's own: it may show a visitor all it was sent.
        expect(given.filter((all) => /x-decoy/i.test(all)).slice(0, 3)).toEqual([]);
        // Nothing but reading ever got there, but for a sign-in that is wrong.
        const changing = given.map((all) => JSON.parse(all) as [string, string]).filter(([method]) => !["GET", "HEAD", "OPTIONS"].includes(method));
        expect(new Set(changing.map(([method, url]) => `${method} ${url}`))).toEqual(new Set(["POST /api/login", "POST /login"]));

        // Everybody else brings all they have.
        const own = await raw(to, head("POST", "/api/orders", sends({ "X-Forwarded-For": "198.51.100.8" })) + body);
        expect(own).toContain('{"yours":true}');
        expect(given.at(-1)).toContain(WORD);
    }, 60_000);

    it("bring nothing to a website that listens at a file, and are not asked about at anybody else's door", async () => {
        const socketPath = path.join(os.tmpdir(), `decoy-${process.pid}.sock`);
        const { given } = shop((server) => server.listen(socketPath));
        await settled();
        const to = { path: socketPath };
        await raw(to, head("GET", "/", { "X-Forwarded-For": "198.51.100.7" }));
        await settled();
        await raw(to, head("GET", TRICK, {}));
        given.length = 0;
        const page = await raw(to, head("GET", `/pricing?x=${WORD}%27`, SAYS));
        expect(page).toContain("<h1>/pricing</h1>");
        expect(await raw(to, head("GET", "/api/orders", SAYS))).toContain("Sign in first.");
        expect(given.length).toBeGreaterThan(0);
        expect(given.filter((all) => all.includes(WORD))).toEqual([]);
    });

    it("are answered in the very way the website writes its own answers", async () => {
        // It was looked up that no nginx stands in front: then its own word is not said.
        const maze = fakeMaze(pack({ traps: ["/.env"], site: "https://shop.example", accel: "seen", headers: {} }));
        maze.mazeResponse = () => Response.json({ pass: false, status: 200, headers: [["content-type", "text/plain"]], bodyBase64: btoa("made up") });
        const middleware = decoyNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, trustProxy: true, ...quiet });
        const really = globalThis.fetch;
        globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : really(input, init))) as typeof fetch;
        const LONG = `<h1>Shop</h1>${"<p>gloves</p>".repeat(500)}`;
        const server = createServer((req, res) => {
            // As Express does: something is said of every answer before anything of the website's has run, and the website takes it back.
            res.setHeader("X-Powered-By", "Express");
            void middleware(req, res, () => {
                res.removeHeader("X-Powered-By");
                res.setHeader("Link", ["</a.css>; rel=preload", "</b.js>; rel=preload"]);
                res.setHeader("X-Shop", "1");
                res.setHeader("Content-Type", "text/html");
                const press = /\b(gzip|br)\b/.exec(String(req.headers["accept-encoding"] ?? ""))?.[1];
                if (press !== undefined) {
                    res.setHeader("Content-Encoding", press);
                    res.end(press === "br" ? zlib.brotliCompressSync(LONG) : zlib.gzipSync(LONG));
                    return;
                }
                res.end(LONG);
            });
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        running = { close: (done) => ((globalThis.fetch = really), server.closeAllConnections(), server.close(done)) };
        const { port } = server.address() as AddressInfo;
        const ask = (target: string, from: string, headers: Record<string, string> = {}) =>
            new Promise<{ headers: string[]; body: Buffer }>((resolve, reject) => {
                const asked = http.request({ host: "127.0.0.1", port, path: target, headers: { host: "shop.example", "x-forwarded-for": from, "user-agent": "agent/1.0", ...headers } }, (got) => {
                    const pieces: Buffer[] = [];
                    got.on("data", (piece: Buffer) => pieces.push(piece));
                    got.on("end", () => resolve({ headers: got.rawHeaders.flatMap((one, at) => (at % 2 === 0 ? [`${one}: ${got.rawHeaders[at + 1]}`] : [])).filter((line) => !/^(?:Date|Connection|Keep-Alive|Content-Length|Transfer-Encoding|Cache-Control|Set-Cookie)/.test(line)), body: Buffer.concat(pieces) }));
                });
                asked.on("error", reject);
                asked.end();
            });
        await ask("/", "198.51.100.7");
        await settled();
        await ask(TRICK, HELD);
        for (const [press, open] of [["", (body: Buffer) => body], ["gzip", zlib.gunzipSync], ["br", zlib.brotliDecompressSync]] as const) {
            const headers: Record<string, string> = press === "" ? {} : { "accept-encoding": press };
            const [stranger, held] = [await ask("/pricing", "198.51.100.8", headers), await ask("/pricing?x=%27", HELD, headers)];
            expect(held.headers, press).toEqual(stranger.headers);
            expect(open(held.body).toString(), press).toBe(LONG);
        }
        expect((await ask("/.env", HELD)).headers.join("\n")).not.toContain("X-Powered-By");
    });

    it("are recognised over HTTP/2 as well", async () => {
        const maze = fakeMaze(pack());
        maze.mazeResponse = () => Response.json({ pass: true });
        const middleware = decoyNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, trustProxy: true, fetch: ((input, init) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : Promise.resolve(new Response("<h1>as a stranger</h1>", { headers: { "content-type": "text/html" } })))) as typeof fetch, ...quiet });
        const given: string[] = [];
        const server = http2.createServer((req, res) => {
            void middleware(req as unknown as IncomingMessage, res as never, () => {
                given.push(JSON.stringify([req.url, req.headers]));
                res.end("the website");
            });
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const client = http2.connect(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
        running = { close: (done) => (client.destroy(), server.close(done)) };
        const get = (target: string, headers: Record<string, string> = {}) =>
            new Promise<string>((resolve, reject) => {
                const asked = client.request({ ":path": target, "x-forwarded-for": HELD, "user-agent": "agent/1.0", ...headers });
                let said = "";
                asked.on("data", (piece) => (said += String(piece)));
                asked.on("end", () => resolve(said));
                asked.on("error", reject);
                asked.end();
            });
        expect(await get("/")).toBe("the website");
        await settled();
        given.length = 0;
        expect(await get(TRICK, { cookie: `session=${WORD}` })).toBe("<h1>as a stranger</h1>");
        // From then on the website answers it as a stranger, here too.
        expect(await get("/pricing", { cookie: `session=${WORD}` })).toBe("the website");
        expect(given).toHaveLength(1);
        expect(given[0]).not.toContain(WORD);
    });
});
