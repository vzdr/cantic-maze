// An answer of the website's that is looked at before it goes out: that nobody can tell, neither whoever gets it nor
// the website, and that what is said in its place is said whole and alone.

import * as http from "node:http";
import { createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { pipeline, Readable } from "node:stream";
import * as zlib from "node:zlib";

import { afterEach, describe, expect, it } from "vitest";

import { type Look, LOOKED_THROUGH, WAITED_FOR_MS } from "../src/leaks.js";
import { hold, watch } from "../src/outgoing.js";

const SECRET = "the shop's own secret";
const JSON_TYPE = { "Content-Type": "application/json" };

let server: Server | null = null;
afterEach(async () => {
    server?.closeAllConnections();
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
    server = null;
});

interface Got {
    status: number;
    statusText: string;
    /** The headers as they were written, but for the time. */
    head: string[];
    text: string;
    pieces: number;
    ms: number;
    isWhole: boolean;
}

/** What something put around an answer's functions: it adds a header when the head is written, as sessions and timers do. */
function dressed(res: ServerResponse) {
    const { writeHead } = res;
    let isFirst = true;
    res.writeHead = function (this: ServerResponse, ...args: unknown[]) {
        if (isFirst) {
            isFirst = false;
            this.setHeader("Set-Cookie", "sid=1; HttpOnly");
        }
        return (writeHead as (...all: unknown[]) => ServerResponse).apply(this, args);
    } as typeof res.writeHead;
}

/** What presses an answer the way the usual middleware does: it looks inside to see whether the head is out, and writes from a stream of its own. */
function pressing(res: ServerResponse) {
    const { write, end } = res;
    let press: zlib.Gzip | null = null;
    const inside = res as ServerResponse & { _header: string | null; _implicitHeader(): void };
    const begin = () => {
        if (!inside._header) {
            if (press === null) {
                res.setHeader("Content-Encoding", "gzip");
                res.removeHeader("Content-Length");
                press = zlib.createGzip();
                press.on("data", (piece: Buffer) => write.call(res, piece, "utf8"));
                press.on("end", () => end.call(res, undefined as never, "utf8"));
            }
            inside._implicitHeader();
        }
    };
    res.write = ((piece: string | Buffer) => (begin(), press!.write(piece))) as typeof res.write;
    res.end = ((piece?: string | Buffer) => (begin(), press!.end(piece), res)) as typeof res.end;
}

/** Runs one way of answering, with and without somebody who looks first. */
async function both(answer: (req: IncomingMessage, res: ServerResponse) => void, look: Look = async () => null) {
    const seen: [number, string, string][] = [];
    const watched: [number, string, string][] = [];
    const told: string[] = [];
    server?.closeAllConnections();
    server = createServer((req, res) => {
        res.on("finish", () => told.push(`finish ${res.statusCode}`));
        if (req.url === "/looked") {
            hold(req, res, async (status, type, text) => (seen.push([status, type, text]), look(status, type, text)), { http, zlib }, async (to, instead) => {
                const body = Buffer.from(await instead.arrayBuffer());
                to.statusCode = instead.status;
                to.setHeader("X-Said", "instead");
                to.end(body);
            });
        }
        if (req.url === "/watched") {
            watch(res, async (status, type, text) => (watched.push([status, type, text]), new Response("never said")), zlib);
        }
        answer(req, res);
    });
    await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const get = (path: string) =>
        new Promise<Got>((resolve, reject) => {
            const started = performance.now();
            const request = httpRequest({ host: "127.0.0.1", port, path, headers: { connection: "close" } }, (response) => {
                const pieces: Buffer[] = [];
                response.on("data", (piece: Buffer) => pieces.push(piece));
                const done = () => {
                    const { rawHeaders: raw } = response;
                    const head = raw.flatMap((name, at) => (at % 2 === 0 ? [`${name}: ${name === "Date" ? "" : raw[at + 1]}`] : []));
                    resolve({ status: response.statusCode ?? 0, statusText: response.statusMessage ?? "", head, text: Buffer.concat(pieces).toString("latin1"), pieces: pieces.length, ms: performance.now() - started, isWhole: response.complete });
                };
                response.on("end", done);
                response.on("error", done);
            });
            request.on("error", reject);
            request.end();
        });
    const plain = await get("/plain");
    const looked = await get("/looked");
    return { plain, looked, seen, watched, told, get };
}

const large = JSON.stringify(Array.from({ length: 9000 }, (_, id) => ({ id, words: "Blue gloves for every kind of work, by the box and by the pallet" })));

const WAYS: Record<string, (req: IncomingMessage, res: ServerResponse) => void> = {
    "at one go": (_req, res) => res.setHeader("Content-Type", "application/json").end('{"a":"é"}'),
    "at one go, with its head": (_req, res) => void res.writeHead(200, "Fine", { ...JSON_TYPE, "Content-Length": 7, "X-One": ["1", "2"] }).end('{"a":1}'),
    "with its head in a row": (_req, res) => void res.writeHead(201, ["Content-Type", "application/json", "X-One", "1"]).end('{"a":1}'),
    "in letters of another kind": (_req, res) => res.setHeader("Content-Type", "application/json").end("7b2261223a317d", "hex"),
    "piece by piece": (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.write('{"a":');
        res.write(Buffer.from("[1,"));
        res.write(new Uint8Array(Buffer.from("2]")));
        res.end("}");
    },
    "piece by piece, each once the one before is written": (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        const piece = Buffer.from("[1]");
        res.write(piece, () => {
            // Its memory is used for something else as soon as it is written.
            piece.fill("x");
            res.write(" ", "utf8", () => res.end(" "));
        });
    },
    "with nothing in it": (_req, res) => void res.writeHead(204).end(),
    "with nothing, and nothing said of it": (_req, res) => void res.end(),
    "through a stream": (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        pipeline(Readable.from([large.slice(0, 100_000), large.slice(100_000)]), res, () => undefined);
    },
    "as a page": (_req, res) => res.setHeader("Content-Type", "text/html").end("<h1>Shop</h1>"),
    "as a page, piece by piece": (_req, res) => {
        res.writeHead(200, { "content-type": "text/html" });
        res.write("<h1>");
        setTimeout(() => res.end("Shop</h1>"), 20);
    },
    "as a mistake": (_req, res) => void res.writeHead(500, JSON_TYPE).end('{"error":"x"}'),
    "with something put around it": (_req, res) => {
        dressed(res);
        res.setHeader("Content-Type", "application/json").end("[]");
    },
    "with something put around it, and its head": (_req, res) => {
        dressed(res);
        res.writeHead(200, JSON_TYPE);
        res.end("[]");
    },
    "pressed": (_req, res) => {
        dressed(res);
        pressing(res);
        res.setHeader("Content-Type", "application/json");
        res.write(large.slice(0, 5000));
        res.end(large.slice(5000));
    },
    "with a word early that its head is out": (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.flushHeaders();
        res.end("[]");
    },
};

describe("an answer that is looked at before it goes out", () => {
    it.each(Object.keys(WAYS))("is the same to the letter: %s", async (way) => {
        const { plain, looked, told } = await both(WAYS[way]);
        for (const part of ["status", "statusText", "head", "text", "isWhole"] as const) {
            expect(looked[part], part).toEqual(plain[part]);
        }
        expect(told).toEqual([`finish ${plain.status}`, `finish ${plain.status}`]);
    });

    it("is shown opened, whole, and with what kind it is", async () => {
        const read = async (way: string) => (await both(WAYS[way])).seen;
        expect(await read("at one go")).toEqual([[200, "application/json", '{"a":"é"}']]);
        expect(await read("with its head in a row")).toEqual([[201, "application/json", '{"a":1}']]);
        expect(await read("in letters of another kind")).toEqual([[200, "application/json", '{"a":1}']]);
        expect(await read("piece by piece, each once the one before is written")).toEqual([[200, "application/json", "[1]  "]]);
        expect(await read("pressed")).toEqual([[200, "application/json", large.slice(0, LOOKED_THROUGH)]]);
        // A page, and what says that something went wrong, is not kept for a moment.
        for (const way of ["as a page", "as a page, piece by piece", "as a mistake"]) {
            expect(await read(way), way).toEqual([]);
        }
    });

    it("can be pressed in every way there is, and goes out as it is where nobody can open it", async () => {
        for (const [pressed, body] of [["br", zlib.brotliCompressSync(large)], ["deflate", zlib.deflateSync(large)], ["GZIP", zlib.gzipSync(large)]] as const) {
            const { plain, looked, seen } = await both((_req, res) => void res.writeHead(200, { ...JSON_TYPE, "Content-Encoding": pressed }).end(body));
            expect(looked.text, pressed).toBe(plain.text);
            expect(seen[0]?.[2], pressed).toBe(large.slice(0, LOOKED_THROUGH));
        }
        for (const [pressed, body] of [["gzip", "not pressed at all"], ["something-new", "x"]] as const) {
            const { plain, looked, seen } = await both((_req, res) => void res.writeHead(200, { ...JSON_TYPE, "Content-Encoding": pressed }).end(body));
            expect([looked.text, looked.head]).toEqual([plain.text, plain.head]);
            expect(seen).toEqual([]);
        }
    });

    it("tells the website what it would be told if all had gone out", async () => {
        const said: unknown[] = [];
        await both((req, res) => {
            res.setHeader("Content-Type", "application/json");
            const before = [res.headersSent, res.writableEnded];
            res.write("[");
            const between = [res.headersSent, res.writableEnded];
            res.end("]");
            said.push([req.url, before, between, [res.headersSent, res.writableEnded]]);
            res.on("finish", () => said.push([req.url, res.headersSent, res.writableEnded, res.writableFinished]));
        });
        const [plain, looked] = ["/plain", "/looked"].map((url) => said.filter((one) => (one as unknown[])[0] === url).map((one) => (one as unknown[]).slice(1)));
        expect(looked).toEqual(plain);
    });

    it("goes on where it is one that has no end: what there is of it is looked at soon, and the rest goes out as it comes", async () => {
        const { looked, seen } = await both((_req, res) => {
            res.setHeader("Content-Type", "application/json");
            res.write("[1");
            let times = 0;
            const going = setInterval(() => {
                res.write(",1");
                if (++times === 14) {
                    clearInterval(going);
                    res.end("]");
                }
            }, 100);
        });
        expect(looked.text).toBe(`[1${",1".repeat(14)}]`);
        expect(seen).toHaveLength(1);
        expect(seen[0][2].length).toBeLessThan(30);
        expect(looked.pieces).toBeGreaterThan(2);
        expect(WAITED_FOR_MS).toBeLessThanOrEqual(1000);
    }, 15_000);

    it("does not wait for the end of one that is long", async () => {
        const piece = "a".repeat(100_000);
        const { looked, seen } = await both((_req, res) => {
            res.setHeader("Content-Type", "text/plain");
            for (let time = 0; time < 20; time++) {
                res.write(piece);
            }
            setTimeout(() => res.end("b"), 50);
        });
        expect(looked.text.length).toBe(2_000_001);
        expect(seen[0][2].length).toBe(LOOKED_THROUGH);
    });
});

describe("what is said in its place", () => {
    const refuse: Look = async (_status, _type, text) => (text.includes(SECRET) ? new Response('{"error":"Sign in first."}', { status: 401 }) : null);

    it.each<[string, (req: IncomingMessage, res: ServerResponse) => void]>([
        ["at one go", (_req, res) => void res.writeHead(200, { ...JSON_TYPE, "X-Mine": "1" }).end(JSON.stringify({ SECRET }))],
        ["piece by piece", (_req, res) => {
            res.setHeader("X-Mine", "1").setHeader("Content-Type", "application/json");
            res.write("[");
            res.write(JSON.stringify({ SECRET }));
            res.end("]");
        }],
        ["pressed, with something put around it", (_req, res) => {
            dressed(res);
            pressing(res);
            res.setHeader("X-Mine", "1").setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ SECRET, large }));
        }],
    ])("is all that is said: %s", async (_way, answer) => {
        const { plain, looked, told } = await both(answer, refuse);
        expect(plain.status).toBe(200);
        expect([looked.status, looked.text]).toEqual([401, '{"error":"Sign in first."}']);
        // Nothing of the website's own answer is in it, not in its head either.
        expect(looked.head.join("\n")).not.toMatch(/X-Mine|gzip|sid=/);
        expect(looked.head).toContain("X-Said: instead");
        expect(told).toEqual(["finish 200", "finish 401"]);
    });

    it("stays all that is said, whatever the website goes on to say", async () => {
        let failed: unknown = null;
        const { looked, get } = await both((_req, res) => {
            res.on("error", (error) => (failed = error));
            res.setHeader("Content-Type", "application/json");
            res.write(JSON.stringify({ SECRET }));
            const going = setInterval(() => {
                res.write("more");
            }, 200);
            setTimeout(() => {
                clearInterval(going);
                if (!res.headersSent) {
                    res.writeHead(200);
                }
                res.flushHeaders();
                res.end("and the end");
            }, 1500);
        }, refuse);
        expect([looked.status, looked.text]).toEqual([401, '{"error":"Sign in first."}']);
        await new Promise((resolve) => setTimeout(resolve, 800));
        expect(failed).toBeNull();
        expect((await get("/plain")).status).toBe(200);
    }, 15_000);

    it("is nothing where it cannot be said, or looking fails: the website's answer goes out", async () => {
        for (const look of [() => Promise.reject(new Error("no")), async () => new Response(new ReadableStream({ start: (stream) => stream.error(new Error("broken")) }))] as Look[]) {
            const { looked, plain } = await both((_req, res) => void res.writeHead(200, JSON_TYPE).end("[1]"), look);
            expect([looked.status, looked.text, looked.head]).toEqual([plain.status, plain.text, plain.head]);
        }
    });

    it("somebody who goes away meanwhile stops nobody", async () => {
        const { get } = await both((_req, res) => {
            res.setHeader("Content-Type", "application/json");
            res.write("[");
            setTimeout(() => res.end("]"), 100);
        });
        const { port } = server?.address() as AddressInfo;
        await new Promise<void>((resolve) => {
            const request = httpRequest({ host: "127.0.0.1", port, path: "/looked" });
            request.on("error", () => resolve());
            request.end();
            setTimeout(() => request.destroy(new Error("gone")), 30);
        });
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect((await get("/looked")).text).toBe("[]");
    });
});
