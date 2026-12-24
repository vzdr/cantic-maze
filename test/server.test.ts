// A web server that is made with the plugin in front of it (decoyServer in node.ts), what Fastify hands to whoever makes its server, and a framework that puts parts of its own in the place of Node's.

import { createServer, type IncomingMessage, request, type Server, type ServerResponse } from "node:http";
import * as http2 from "node:http2";
import * as https from "node:https";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { decoyServer } from "../src/node.js";
import { answer, ENDPOINT, fakeMaze, mazeCalls, quiet, SITE_KEY, settled } from "./helpers.js";

const open: { close(): unknown }[] = [];
afterEach(() => void open.splice(0).forEach((server) => server.close()));

describe("a web server made with the plugin in front", () => {
    const own = () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => answer("SECRET=fake_123");
        return { maze, options: { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, ...quiet } };
    };
    const ask = (server: Server, path: string, body?: string) =>
        new Promise<string>((resolve) => {
            const asked = request({ host: "127.0.0.1", port: (server.address() as AddressInfo).port, path, method: body === undefined ? "GET" : "POST", agent: false, headers: { "user-agent": "curl/8.7.1", "x-forwarded-for": "198.51.100.7" } }, (res) => {
                let text = "";
                res.on("data", (piece: Buffer) => (text += piece.toString())).on("end", () => resolve(`${res.statusCode} ${text}`));
            });
            asked.end(body);
        });

    it("answers as the website does, and has everything looked at before that", async () => {
        const { maze, options } = own();
        const reached: string[] = [];
        const server = decoyServer((req: IncomingMessage, res: ServerResponse) => {
            let sent = "";
            req.on("data", (piece: Buffer) => (sent += piece.toString())).on("end", () => (reached.push(`${req.method} ${req.url}`), res.end(`the website's own ${sent}`)));
        }, {}, options);
        open.push(server);
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        await ask(server, "/");
        await settled();
        expect([await ask(server, "/contact", "name=Ana"), await ask(server, "/.env")]).toEqual(["200 the website's own name=Ana", "200 SECRET=fake_123"]);
        expect(reached).toEqual(["GET /", "POST /contact"]);
        expect(mazeCalls(maze)).toHaveLength(1);
    });

    it("is set as Node sets one where nothing is said, and as it is told otherwise", () => {
        const settings = ({ keepAliveTimeout, requestTimeout, timeout, maxRequestsPerSocket, headersTimeout }: Server) => ({ keepAliveTimeout, requestTimeout, timeout, maxRequestsPerSocket, headersTimeout });
        const { options } = own();
        const plain = decoyServer(() => undefined, undefined, options);
        expect(settings(plain)).toEqual(settings(createServer()));
        expect(plain.listenerCount("request")).toBe(1);
        // What Fastify hands over where its owner says nothing. A load balancer keeps a connection for a minute: a server that ends it after five seconds loses what is on its way there.
        const fastifys = { connectionTimeout: 0, keepAliveTimeout: 72_000, maxRequestsPerSocket: 0, requestTimeout: 0, http2SessionTimeout: 72_000, bodyLimit: 1_048_576, serverFactory: decoyServer };
        expect(settings(decoyServer(() => undefined, fastifys, options))).toEqual({ ...settings(createServer()), keepAliveTimeout: 72_000, requestTimeout: 0 });
        expect(settings(decoyServer(() => undefined, { connectionTimeout: 20_000, requestTimeout: 30_000, maxRequestsPerSocket: 1000, http: { headersTimeout: 9000 } }, options))).toMatchObject({ timeout: 20_000, requestTimeout: 30_000, maxRequestsPerSocket: 1000, headersTimeout: 9000 });
    });

    it("speaks HTTPS and HTTP/2 where it is told to", async () => {
        const { options } = own();
        const kind = (its: Parameters<typeof decoyServer>[1]) => Object.getPrototypeOf(decoyServer(() => undefined, its, options)) as unknown;
        const [plain, secure, two, both] = [createServer(), https.createServer(), http2.createServer(), http2.createSecureServer({})].map((server) => Object.getPrototypeOf(server) as unknown);
        expect([kind({}), kind({ https: null }), kind({ https: true }), kind({ https: {} }), kind({ http2: true }), kind({ http2: true, https: {} })].map((one) => [plain, secure, two, both].indexOf(one as object))).toEqual([0, 0, 1, 1, 2, 3]);
        const server = decoyServer<http2.Http2Server>((_req: http2.Http2ServerRequest, res: http2.Http2ServerResponse) => void res.end("the website's own"), { http2: true, http2SessionTimeout: 50 }, options);
        open.push(server);
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const client = http2.connect(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
        const text = await new Promise<string>((resolve) => {
            let said = "";
            client.request({ ":path": "/" }).setEncoding("utf8").on("data", (piece) => (said += piece)).on("end", () => resolve(said)).end();
        });
        expect(text).toBe("the website's own");
        // Nobody has anything to say on it any more.
        await new Promise<void>((resolve) => client.once("close", () => resolve()));
    });
});

describe("a website on Remix 2, which puts a Headers of its own in the place of Node's", () => {
    const { getSetCookie } = Headers.prototype;
    afterEach(() => void Object.assign(Headers.prototype, { getSetCookie, raw: undefined }));

    it("answers whoever is held in its own words, with each of its cookies, and not that it is busy", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => answer("SECRET=fake_123");
        const COOKIES = ["theme=dark; Path=/; Expires=Thu, 21 Oct 2027 07:28:00 GMT", "seen=1; Path=/"];
        const server = decoyServer(
            (req: IncomingMessage, res: ServerResponse) => {
                res.writeHead(req.url === "/" ? 200 : 404, [["content-type", "text/html"], ...COOKIES.map((line) => ["set-cookie", line])].flat());
                res.end(`<!doctype html><html><body><h1>${req.url === "/" ? "The shop" : "Not found"}</h1></body></html>`);
            },
            {},
            // What the plugin asks the website itself goes there, and the rest to the service.
            { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: (input, init) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : fetch(input, init)), trustProxy: true, ...quiet },
        );
        open.push(server);
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const ask = async (path: string, method = "GET", body?: string) => {
            const asked = await new Promise<IncomingMessage>((resolve) => {
                const headers = { "user-agent": "curl/8.7.1", "x-forwarded-for": "198.51.100.7", ...(body === undefined ? {} : { "content-type": "application/x-www-form-urlencoded" }) };
                request({ host: "127.0.0.1", port: (server.address() as AddressInfo).port, path, method, agent: false, headers }, resolve).end(body);
            });
            let text = "";
            for await (const piece of asked) {
                text += String(piece);
            }
            return { status: asked.statusCode, text, cookies: asked.headers["set-cookie"] };
        };
        await ask("/");
        await settled();
        Object.assign(Headers.prototype, {
            getSetCookie: undefined,
            raw(this: Headers) {
                return { "set-cookie": getSetCookie.call(this) };
            },
        });
        // A trick at an address that is not there, and then a file of secrets: that holds whoever asked.
        expect(await ask("/contact", "POST", "email=1%27%20or%20%271%27=%271")).toEqual({ status: 404, text: expect.stringContaining("Not found"), cookies: COOKIES });
        expect((await ask("/.env")).text).toBe("SECRET=fake_123");
        const { status, text, cookies } = await ask("/");
        expect([status, text]).toEqual([200, expect.stringContaining("The shop")]);
        expect(cookies).toEqual(expect.arrayContaining(COOKIES));
    });
});
