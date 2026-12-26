// The plugin in front of every server that a program starts, and nothing of it in the website's code (start.ts).

import { createServer, IncomingMessage, request, Server, ServerResponse } from "node:http";
import * as http2 from "node:http2";
import * as https from "node:https";
import { type AddressInfo, connect, Socket } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import { inProgram } from "../src/small.js";
import "../src/start.js";
import { answer, ENDPOINT, fakeMaze, FROM_A_PAGE, inTime, mazeCalls, onNode, quiet, type Says, settled, type Shop, shut, SITE_KEY } from "./helpers.js";

const CURL = { "user-agent": "curl/8.7.1", accept: "*/*" };
const FORM = { "content-type": "application/x-www-form-urlencoded" };

/** Says all that it was asked for, once it has read what was sent. */
const echo: Says = (req, res) => {
    let sent = "";
    req.on("data", (piece: Buffer) => (sent += piece.toString("latin1")));
    req.on("end", () => {
        res.setHeader("content-type", "text/html");
        res.statusCode = ["/there-is-none", "/.env"].includes(req.url ?? "") ? 404 : 200;
        res.end(`<h1>${req.method} ${req.url}</h1>${sent.length} ${sent.slice(0, 40)} ${req.headers.cookie ?? ""} ${req.headers.host}`);
    });
};

const shops: Shop[] = [];
const shop = async (...said: Parameters<typeof onNode>) => {
    const made = await onNode(...said);
    shops.push(made);
    return made;
};
afterEach(async () => {
    await Promise.all(shops.splice(0).map(({ server }) => shut(server)));
    inProgram().options = undefined;
    vi.unstubAllEnvs();
});

describe("a program that is started with the plugin", () => {
    it("has every request decided as the plugin in the website's code decides it", async () => {
        const [inCode, inFront] = [await shop(echo), await shop(echo, { times: 0, isStarted: true })];
        const requests: [path: string, headers: Record<string, string>, body?: string][] = [
            ["/", FROM_A_PAGE],
            ["/pricing?utm_source=mail", CURL],
            ["/robots.txt", CURL],
            ["/there-is-none", FROM_A_PAGE],
            ["/contact", { ...FROM_A_PAGE, ...FORM, cookie: "theme=dark" }, "name=Ana&message=Hello+there"],
            ["/api/orders", { ...CURL, "content-type": "application/json" }, '{"item":4}'],
            ["/photos", { ...FROM_A_PAGE, "content-type": "image/jpeg" }, "\xff\xd8\xff".repeat(20_000)],
            ["/.env", { ...CURL, "x-forwarded-for": "203.0.113.5" }],
            ["/contact", { ...CURL, ...FORM, "x-forwarded-for": "203.0.113.6" }, "email=1%27%20or%20%271%27=%271"],
            ["/shop?id=1%27%20or%20%271%27=%271", { ...CURL, "x-forwarded-for": "203.0.113.7" }],
            // It has shown what it is, and is held from here on.
            ["/shop?file=..%2f..%2fetc%2fpasswd", { ...CURL, "x-forwarded-for": "203.0.113.5" }],
            ["/api/orders", { ...CURL, "x-forwarded-for": "203.0.113.5" }],
        ];
        for (const [path, headers, body] of requests) {
            const [one, other] = [await inCode.ask(path, headers, body), await inFront.ask(path, headers, body)];
            const plain = ({ status, text, headers: { date: _, ...rest } }: typeof one, { port }: Shop) => ({ status, text: text.replace(String(port), "PORT"), headers: JSON.stringify(rest).replace(/=[\w-]{22,40};/, "=MARK;") });
            expect(plain(other, inFront), path).toEqual(plain(one, inCode));
        }
        const asked = ({ maze }: Shop) => mazeCalls(maze).map(({ body }) => body?.path);
        expect(asked(inFront)).toEqual(asked(inCode));
        expect(asked(inFront)).toContain("/.env");
        // Without the plugin at all the trick is with the website.
        const alone = await shop(echo, { times: 0 });
        const trick = "email=1%27%20or%20%271%27=%271";
        expect((await alone.ask("/contact", { ...CURL, ...FORM }, trick)).text).toContain(trick);
        expect((await inFront.ask("/contact", { ...CURL, ...FORM, "x-forwarded-for": "203.0.113.8" }, trick)).text).not.toContain(trick);
    });

    it("has nothing decided twice where the plugin is in the website's code as well, and goes by what that says", async () => {
        const asked: string[] = [];
        const both = await shop((req, res) => (asked.push(req.url ?? ""), echo(req, res)), { times: 2, isStarted: true, options: { never: ["/xmlrpc.php"] } });
        both.maze.mazeResponse = () => answer("SECRET=fake_123");
        expect((await both.ask("/.env", CURL)).text).toBe("SECRET=fake_123");
        expect(mazeCalls(both.maze)).toHaveLength(1);
        // An address of the maze's that the website's own code has kept from it.
        expect((await both.ask("/xmlrpc.php", { ...CURL, "x-forwarded-for": "203.0.113.9" })).text).toContain("GET /xmlrpc.php");
        expect(mazeCalls(both.maze)).toHaveLength(1);
        await both.ask("/contact", { ...FROM_A_PAGE, ...FORM }, "name=Ana");
        expect(asked).toEqual(["/xmlrpc.php", "/contact"]);
    });

    it("has every kind of server covered, one of somebody's own making too", async () => {
        class Theirs extends Server {
            said: string[] = [];
            override emit(name: string, ...rest: unknown[]): boolean {
                this.said.push(name);
                return super.emit(name, ...rest);
            }
        }
        const maze = fakeMaze();
        inProgram().options = { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, ...quiet };
        for (const make of [createServer, https.createServer, http2.createServer, http2.createSecureServer, () => new Theirs()] as unknown as (() => Server)[]) {
            const server = make();
            const reached: string[] = [];
            server.on("request", (req: IncomingMessage) => reached.push(req.url ?? ""));
            const hand = (url: string) => {
                const req = Object.assign(new IncomingMessage(new Socket()), { method: "GET", url, headers: { host: "shop.acme-store.com", ...CURL } });
                const res = new ServerResponse(req);
                expect(server.emit("request", req, res)).toBe(true);
                return new Promise<number>((resolve) => {
                    const look = setInterval(() => {
                        if (res.writableEnded || reached.at(-1) === url) {
                            clearInterval(look);
                            resolve(res.writableEnded ? res.statusCode : 0);
                        }
                    }, 1);
                });
            };
            await hand("/first");
            await settled();
            maze.mazeResponse = () => answer("SECRET=fake_123", 200);
            expect([await hand("/.env"), await hand("/pricing")], server.constructor.name).toEqual([200, 0]);
            expect(reached, server.constructor.name).toEqual(["/first", "/pricing"]);
        }
    });

    it("answers over HTTP/2 as over any other", async () => {
        const maze = fakeMaze();
        inProgram().options = { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, ...quiet };
        const server = http2.createServer((req, res) => res.end(`the website's own ${req.url}`));
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const client = http2.connect(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
        const ask = (path: string) =>
            new Promise<string>((resolve) => {
                let text = "";
                client.request({ ":path": path, ...CURL }).setEncoding("utf8").on("data", (piece) => (text += piece)).on("end", () => resolve(text)).end();
            });
        try {
            await ask("/first");
            await settled();
            expect([await ask("/pricing"), await ask("/.env")]).toEqual(["the website's own /pricing", "SECRET=fake_123"]);
        } finally {
            client.destroy();
            server.close();
        }
    });

    it("leaves it to the website to say whether something may be sent, and has it looked at once", async () => {
        const reached: string[] = [];
        const { server, port, ask, maze } = await shop((req, res) => (reached.push(`request ${req.url}`), echo(req, res)), { times: 0, isStarted: true });
        const send = (path: string, body: string) =>
            new Promise<string>((resolve) => {
                const asked = request({ port, host: "127.0.0.1", method: "POST", path, headers: { ...CURL, ...FORM, expect: "100-continue", "content-length": body.length, "x-forwarded-for": "203.0.113.20" } }, (res) => {
                    res.resume();
                    res.on("end", () => resolve(`${wasTold ? "told to go on, " : ""}${res.statusCode}`));
                });
                let wasTold = false;
                asked.on("continue", () => ((wasTold = true), asked.end(body)));
                asked.flushHeaders();
            });
        // Node says it by itself, as long as nobody listens.
        expect(await send("/upload", "a=1")).toBe("told to go on, 200");
        server.on("checkContinue", (req: IncomingMessage, res: ServerResponse) => {
            reached.push(`asked first ${req.url}`);
            if (req.url === "/too-large") {
                res.writeHead(413).end();
                return;
            }
            res.writeContinue();
            server.emit("request", req, res);
        });
        expect([await send("/too-large", "a=1"), await send("/upload", "a=1")]).toEqual(["413", "told to go on, 200"]);
        expect(reached).toEqual(["request /upload", "asked first /too-large", "asked first /upload", "request /upload"]);
        maze.mazeResponse = () => answer("SECRET=fake_123");
        expect(await send("/.env", "a=1")).toBe("200");
        expect(reached).toHaveLength(4);
        expect((await ask("/", FROM_A_PAGE)).status).toBe(200);
    });

    it("leaves WebSockets alone, and a server that hands out nothing", async () => {
        const { server, port } = await shop(echo, { times: 0, isStarted: true });
        server.on("upgrade", (req, socket) => socket.end(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n${req.url}`));
        const said = await new Promise<string>((resolve) => {
            let text = "";
            const socket = connect(port, "127.0.0.1", () => socket.write("GET /socket HTTP/1.1\r\nHost: a.test\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n"));
            socket.on("data", (piece) => (text += piece.toString())).on("close", () => resolve(text));
        });
        expect(said).toMatch(/^HTTP\/1\.1 101 [^]*\/socket$/);
        const req = new IncomingMessage(new Socket());
        expect(createServer().emit("request", req, new ServerResponse(req))).toBe(false);
        // Some hand out something else by the same name. That is theirs, whatever it is, and however often.
        const odd: unknown[] = [];
        const other = createServer();
        other.on("request", (...said: unknown[]) => void odd.push(said));
        const things = [[], [7], [{ of: "somebody's own" }], [null, null]];
        for (let round = 1; round < 3; round++) {
            things.forEach((said) => (other as unknown as { emit(name: string, ...said: unknown[]): boolean }).emit("request", ...said));
            await inTime(() => expect(odd).toHaveLength(round * things.length));
        }
        // Each of them is handed out in a turn of its own.
        things.forEach((said) => expect(odd.filter((one) => JSON.stringify(one) === JSON.stringify(said)), JSON.stringify(said)).toHaveLength(2));
    });

    it("changes nothing without a key: a request is there in the very same turn, and the log says so once", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        for (const key of ["", undefined]) {
            vi.stubEnv("CANTIC_SITE_KEY", key);
            const reached: IncomingMessage[] = [];
            const server = createServer((asked) => void reached.push(asked));
            const req = Object.assign(new IncomingMessage(new Socket()), { method: "GET", url: "/.env", headers: {} });
            const before = Object.getOwnPropertyNames(req);
            server.emit("request", req, new ServerResponse(req));
            expect(reached).toEqual([req]);
            expect(Object.getOwnPropertyNames(req)).toEqual(before);
        }
        expect(warn.mock.calls).toEqual([["Cantic Maze does nothing here: CANTIC_SITE_KEY is not set where this website runs."]]);
        warn.mockRestore();
    });

    it("leaves Next.js to the plugin in its proxy file, which would take its questions for a visitor's, and says so once", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const reached: string[] = [];
        const { ask, maze } = await shop((req, res) => (reached.push(req.url ?? ""), echo(req, res)), { times: 0, isStarted: true });
        vi.stubGlobal("_traceGlobals", new Map());
        await ask("/.env", CURL);
        vi.unstubAllGlobals();
        vi.stubEnv("NEXT_RUNTIME", "nodejs");
        await ask("/.env", CURL);
        expect(reached).toEqual(["/.env", "/.env"]);
        expect(mazeCalls(maze)).toEqual([]);
        expect(warn.mock.calls).toEqual([["Cantic Maze does nothing here: this website runs on Next.js, and there its place is the proxy file. This puts it there: npx @cantic/maze@latest yourwebsite.com"]]);
        warn.mockRestore();
    });
});
