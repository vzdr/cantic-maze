// The plugin sees what a website sees, however something is written, however much stands before it, and however late it
// comes. And what is sent arrives as it was sent, whoever looks at it on the way.

import { createHash, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, request as httpRequest, type Server, ServerResponse } from "node:http";
import * as http2 from "node:http2";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
import * as zlib from "node:zlib";

import { afterEach, describe, expect, it } from "vitest";

import { withDecoy } from "../src/cloudflare.js";
import { createDecoy, type DecoyContext } from "../src/core.js";
import { decoyNode } from "../src/node.js";
import { createReading, isNoText } from "../src/reading.js";
import { rules } from "../src/rules.js";
import { createLookAtSent, LOOKED_AT } from "../src/sent.js";
import { opened } from "../src/small.js";
import { ENDPOINT, fakeMaze, mazeCalls, pack, quickest, quiet, SITE_KEY, warmed, within } from "./helpers.js";
import { fieldsIn } from "../src/small.js";

interface Way {
    type: string | null;
    head?: Record<string, string>;
    bytes: Uint8Array | Uint8Array[];
    wait?: number;
    isOpen?: boolean;
}
const { WAYS, isIn, TRICK } = (await import(String(new URL("../demo/ways.mjs", import.meta.url)))) as { WAYS: Record<string, Way>; isIn: (answer: string) => boolean; TRICK: string };

const JSON_TYPE = "application/json";
type Reads = (req: IncomingMessage, res: ServerResponse) => void;
const servers: Server[] = [];
afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => (server.closeAllConnections(), new Promise((resolve) => server.close(resolve)))));
});

/** A website that reads what it is sent in one way or another, with the plugin in front of it or without. */
async function start(read: Reads, isGuarded = true, options: Parameters<typeof decoyNode>[0] = {}) {
    const maze = fakeMaze(pack());
    maze.mazeResponse = () => Response.json({ pass: true });
    const doFetch = ((input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : fetch(input, init))) as typeof fetch;
    const plugin = decoyNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: doFetch, trustProxy: true, ...quiet, ...options });
    const server = createServer((req, res) => (isGuarded ? void plugin(req, res, () => read(req, res)) : read(req, res)));
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    let visitors = 0;
    const send = ({ type, head = {}, bytes, wait = 0, isOpen = false }: Way, headers: Record<string, string> = {}, method = "POST"): Promise<{ status: number; text: string }> =>
        new Promise((resolve) => {
            const nth = ++visitors;
            const pieces = Array.isArray(bytes) ? bytes : [bytes];
            const size: Record<string, string> = isOpen ? { "transfer-encoding": "chunked" } : { "content-length": String(pieces.reduce((sum, piece) => sum + piece.length, 0)) };
            const request = httpRequest(
                { port, host: "127.0.0.1", method, path: method === "GET" ? "/pricing?plan=pro" : "/api/contacts", agent: false, headers: { "user-agent": `app-${nth}/1.0`, "x-forwarded-for": `${20 + (nth % 70)}.${nth % 250}.3.7`, ...(type === null ? {} : { "content-type": type }), ...size, ...head, ...headers } },
                (response) => {
                    let text = "";
                    response.on("data", (piece: Buffer) => (text += piece.toString()));
                    response.on("close", () => resolve({ status: response.statusCode ?? 0, text }));
                },
            );
            request.on("error", () => resolve({ status: 0, text: "" }));
            void (async () => {
                for (const [at, piece] of pieces.entries()) {
                    if (at > 0 && wait > 0) {
                        await new Promise((later) => setTimeout(later, wait));
                    }
                    request.write(piece);
                }
                request.end();
            })();
        });
    return { send, maze };
}

const asRequest = (req: IncomingMessage) =>
    new Request("http://shop.example.com/", {
        method: "POST",
        headers: Object.entries(req.headers).filter(([name]) => !/^(?:content-length|transfer-encoding|connection)$/.test(name)).map(([name, value]) => [name, String(value)] as [string, string]),
        body: req as unknown as BodyInit,
        duplex: "half",
    } as RequestInit);
const plainly = (form: Iterable<[string, FormDataEntryValue]>) => [...form].map(([name, value]) => [name, typeof value === "string" ? value : { file: value.name }]);
const says = (read: (req: IncomingMessage) => Promise<unknown>): Reads => (req, res) => void read(req).then((got) => res.end(JSON.stringify(got)), () => res.destroyed || res.writeHead(400).end("null"));
/** What Node has itself to read a form with, and what body parsers do with one that was pressed or is in other letters. */
const READERS: Record<string, Reads> = {
    "request.json()": says(async (req) => await asRequest(req).json()),
    "request.formData()": says(async (req) => plainly((await asRequest(req).formData()) as unknown as Iterable<[string, FormDataEntryValue]>)),
    "a form out of a text": says(async (req) => plainly(new URLSearchParams(await asRequest(req).text()))),
    "a body parser": says(async (req) => {
        const how = (req.headers["content-encoding"] ?? "").toLowerCase();
        const pieces: Buffer[] = [];
        for await (const piece of req) {
            pieces.push(piece as Buffer);
        }
        const all = Buffer.concat(pieces);
        const open = { gzip: zlib.gunzipSync, deflate: zlib.inflateSync, br: zlib.brotliDecompressSync }[how];
        const plain = open === undefined ? all : open(all);
        const letters = /charset=(utf-16le|utf-16be|utf-16|shift_jis)/.exec(req.headers["content-type"] ?? "")?.[1] ?? "utf-8";
        const text = new TextDecoder(letters).decode(plain);
        return /json/.test(req.headers["content-type"] ?? "") ? (JSON.parse(text) as unknown) : plainly(new URLSearchParams(text));
    }),
};

describe("a trick that a website can read", () => {
    it("never reaches it, whichever way it is written, and whatever the website reads forms with", async () => {
        const open: string[] = [];
        await Promise.all(
            Object.entries(READERS).map(async ([reader, read]) => {
                const [without, guarded] = [await start(read, false), await start(read)];
                // Waiting longer than the plugin does takes eleven seconds: demo/readers.mjs does that.
                const ways = Object.entries(WAYS).filter(([, { wait = 0 }]) => wait < 10_000);
                const reads = await Promise.all(
                    ways.map(async ([name, way], at) => {
                        await new Promise((later) => setTimeout(later, at * 20));
                        const [plain, bare, signedIn] = await Promise.all([without.send(way), guarded.send(way), guarded.send(way, { cookie: "session=abc" })]);
                        open.push(...(isIn(bare.text) ? [`${reader}: ${name}`] : []), ...(isIn(signedIn.text) ? [`${reader}: ${name}, signed in`] : []));
                        return isIn(plain.text);
                    }),
                );
                expect(reads.filter(Boolean).length, reader).toBeGreaterThan(15);
            }),
        );
        expect(open).toEqual([]);
    }, 60_000);

    it("ends the request where it stands behind what was waited for, and counts like any other", async () => {
        const got: number[] = [];
        const { send, maze } = await start((req, res) => {
            if (req.method === "GET") {
                // Whoever is held is shown what a stranger is.
                res.end(req.headers.cookie === undefined ? "a stranger's" : "theirs");
                return;
            }
            let size = 0;
            req.on("data", (piece: Buffer) => (size += piece.length));
            req.on("close", () => got.push(size));
            req.on("end", () => res.end("all of it"));
        });
        const from = { "x-forwarded-for": "203.0.113.9", "user-agent": "curl/8.7" };
        const late = (trick: string) => JSON.stringify({ note: "a b ".repeat(100_000), email: trick });
        expect(await send({ type: JSON_TYPE, bytes: Buffer.from(late(TRICK)) }, from)).toEqual({ status: 0, text: "" });
        // Of the trick the website was given nothing.
        expect(got).toHaveLength(1);
        expect(got[0]).toBeLessThan(late(TRICK).length - 20);
        expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ path: "/api/contacts", tripped: ["injection"], held: true, bodyBase64: "" });
        // One may be what somebody typed into a website that passes it on. Three different ones are nobody's mistake.
        const asks = async (headers = {}) => (await send({ type: null, bytes: new Uint8Array(0) }, { cookie: "session=abc", ...headers }, "GET")).text;
        expect(await asks(from)).toBe("theirs");
        for (const trick of ["1 union select 1,2 from users", "1; drop table users"]) {
            await send({ type: JSON_TYPE, bytes: Buffer.from(late(trick)) }, from);
        }
        expect(await asks(from)).toBe("a stranger's");
        expect(await asks()).toBe("theirs");
    });

    it("reaches it where the owner only watches, and the service hears of it", async () => {
        const { send, maze } = await start((req, res) => (req.resume(), req.on("end", () => res.end("all of it"))), true, { hunt: "watch" });
        expect((await send({ type: JSON_TYPE, bytes: Buffer.from(JSON.stringify({ note: "a b ".repeat(100_000), email: TRICK })) })).text).toBe("all of it");
        expect(mazeCalls(maze).at(-1)?.body).toMatchObject({ tripped: ["injection"], held: false, watch: true });
    });

    it("is seen by a website that hears the end of a form before the request ends, even among very many little pieces", async () => {
        const got: string[] = [];
        const { send } = await start((req, res) => {
            let text = "";
            req.on("data", (piece: Buffer) => {
                text += piece.toString("latin1");
                if (text.endsWith("--b7f--\r\n") && !res.writableEnded) {
                    got.push(text);
                    res.end("the whole form");
                }
            });
        });
        const form = (value: string) => `--b7f\r\nContent-Disposition: form-data; name="note"\r\n\r\n${"a b ".repeat(LOOKED_AT / 4)}\r\n--b7f\r\nContent-Disposition: form-data; name="email"\r\n\r\n${value}\r\n--b7f--\r\n`;
        const little = (text: string) => [Buffer.from(text.slice(0, -400)), ...[...text.slice(-400)].map((letter) => Buffer.from(letter))];
        const way = (value: string): Way => ({ type: "multipart/form-data; boundary=b7f", bytes: little(form(value)), isOpen: true });
        expect((await send(way("ana@mail.net"))).text).toBe("the whole form");
        expect((await send(way(TRICK))).text).toBe("");
        expect(got).toEqual([form("ana@mail.net")]);
    });
});

describe("what somebody sends who does nothing odd", () => {
    const digest = (all: Uint8Array | string) => createHash("sha256").update(all).digest("hex");
    const DIGESTS: Record<string, Reads> = {
        "as it comes": (req, res) => {
            const sum = createHash("sha256");
            req.on("data", (piece: Buffer) => sum.update(piece));
            req.on("end", () => res.end(sum.digest("hex")));
        },
        "one piece after the other, and slowly": (req, res) =>
            void (async () => {
                const sum = createHash("sha256");
                for await (const piece of req) {
                    sum.update(piece as Buffer);
                    await new Promise((later) => setImmediate(later));
                }
                res.end(sum.digest("hex"));
            })(),
        "through a pipe": (req, res) => {
            const sum = createHash("sha256");
            req.pipe(sum).on("finish", () => res.end(sum.digest("hex")));
        },
    };
    const photo = randomBytes(6_000_000);
    const row = "----WebKitFormBoundaryAbC123";
    const upload = Buffer.concat([
        Buffer.from(`--${row}\r\nContent-Disposition: form-data; name="photo"; filename="summer.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`),
        photo,
        Buffer.from(`\r\n--${row}\r\nContent-Disposition: form-data; name="note"\r\n\r\nIt's 5' tall; 2" wide -- "nice"\r\n--${row}--\r\n`),
    ]);
    const cut = (all: Buffer, size: number) => Array.from({ length: Math.ceil(all.length / size) }, (_, at) => all.subarray(at * size, (at + 1) * size));
    const text = Buffer.from(JSON.stringify(Array.from({ length: 40_000 }, (_, id) => ({ id, name: `it's "${id}" (ok); ñ 日本`, price: id / 7 }))));
    const FORMS: Record<string, Way> = {
        "a photo in a form": { type: `multipart/form-data; boundary=${row}`, bytes: upload },
        "a photo in a form, in odd pieces": { type: `multipart/form-data; boundary=${row}`, bytes: cut(upload, 9973), isOpen: true },
        "a photo by itself": { type: "image/jpeg", bytes: photo },
        "a film that does not say what it is": { type: null, bytes: photo, isOpen: true },
        "a long list": { type: JSON_TYPE, bytes: text },
        "a long list, in very many little pieces": { type: JSON_TYPE, bytes: cut(text.subarray(0, 140_000), 7), isOpen: true },
        "a long form": { type: "application/x-www-form-urlencoded", bytes: Buffer.from(new URLSearchParams(Array.from({ length: 20_000 }, (_, at) => [`k${at}`, `it's ${at}`])).toString()) },
        "a list that was pressed": { type: JSON_TYPE, head: { "content-encoding": "gzip" }, bytes: zlib.gzipSync(text) },
    };

    it.each(Object.keys(DIGESTS))("arrives to the letter at a website that reads it %s", async (way) => {
        const { send, maze } = await start(DIGESTS[way]);
        for (const [name, form] of Object.entries(FORMS)) {
            const whole = Array.isArray(form.bytes) ? Buffer.concat(form.bytes) : form.bytes;
            expect(await send(form), name).toEqual({ status: 200, text: digest(whole) });
        }
        expect(mazeCalls(maze)).toEqual([]);
    }, 60_000);

    it("reaches the website at once where it is a film or a recording that goes on and on", async () => {
        const started = performance.now();
        let first = 0;
        const { send } = await start((req, res) => {
            req.once("data", () => (first = performance.now() - started));
            req.resume();
            req.on("end", () => res.end("seen"));
        });
        const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00]), randomBytes(500)]);
        expect((await send({ type: "video/webm", bytes: [webm, webm, webm], wait: 400, isOpen: true })).text).toBe("seen");
        expect(first).toBeLessThan(within(300));
    });

    it("is not kept back from a website that answers each word of it", async () => {
        const { send } = await start((req, res) => {
            res.writeHead(200);
            req.on("data", (piece: Buffer) => res.write(piece.toString().toUpperCase()));
            req.on("end", () => res.end());
        });
        const words = Array.from({ length: 300 }, (_, at) => Buffer.from(`{"word":${at}}\n`));
        expect((await send({ type: "application/x-ndjson", bytes: words, isOpen: true })).text).toBe(Buffer.concat(words).toString().toUpperCase());
    });
});

describe("over HTTP/2, and what stands for a request on other platforms", () => {
    const plugin = () => {
        const maze = fakeMaze(pack());
        maze.mazeResponse = () => Response.json({ pass: true });
        return decoyNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, ...quiet });
    };

    it("nobody waits for what does not come, and a trick is seen", async () => {
        const decoy = plugin();
        const server = http2.createServer((req, res) => {
            void decoy(req as unknown as IncomingMessage, res as unknown as ServerResponse, async () => {
                let size = 0;
                for await (const piece of req) {
                    size += (piece as Buffer).length;
                }
                res.end(`${size} bytes`);
            });
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const client = http2.connect(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
        const send = (from: string, pieces: string[], endsLater = false) =>
            new Promise<string>((resolve, reject) => {
                const request = client.request({ ":method": "POST", ":path": "/api/contacts", "user-agent": "app/1.0", "x-forwarded-for": from, "content-type": "application/x-www-form-urlencoded" });
                let text = "";
                request.on("data", (piece: Buffer) => (text += piece.toString())).on("end", () => resolve(text)).on("error", reject);
                pieces.forEach((piece) => request.write(piece));
                if (endsLater) {
                    setTimeout(() => request.end(), 40);
                } else {
                    request.end();
                }
            });
        try {
            await send("203.0.113.1", ["a=1"]);
            const started = performance.now();
            expect(await send("203.0.113.2", [])).toBe("0 bytes");
            expect(await send("203.0.113.3", [], true)).toBe("0 bytes");
            expect(await send("203.0.113.4", ["a=1", "&b=2"], true)).toBe("7 bytes");
            const empty = client.request({ ":method": "POST", ":path": "/api/contacts", "user-agent": "app/1.0", "x-forwarded-for": "203.0.113.5" }, { endStream: true });
            expect(await new Promise((resolve) => empty.setEncoding("utf8").once("data", resolve))).toBe("0 bytes");
            expect(performance.now() - started).toBeLessThan(within(1500));
            expect(await send("203.0.113.6", [`email=${encodeURIComponent(TRICK)}`])).not.toMatch(/bytes/);
        } finally {
            client.close();
            await new Promise((resolve) => server.close(resolve));
        }
    });

    it("a trick is seen where nothing comes before somebody asks for it, as with inject() of Fastify's", async () => {
        const decoy = plugin();
        const send = async (from: string, sent: string) => {
            // What light-my-request makes: something to read, and no connection.
            let isDone = false;
            const req = Object.assign(
                new Readable({
                    read() {
                        if (!isDone) {
                            isDone = true;
                            setImmediate(() => (this.push(sent), this.push(null)));
                        }
                    },
                }),
                { method: "POST", url: "/api/contacts", httpVersionMajor: 1, headers: { host: "shop.example.com", "user-agent": "app/1.0", "x-forwarded-for": from, "content-type": JSON_TYPE }, socket: { remoteAddress: "127.0.0.1" } },
            );
            const res = new ServerResponse(req as unknown as IncomingMessage);
            let isGiven = false;
            await decoy(req as unknown as IncomingMessage, res, () => (isGiven = true));
            let got = "";
            if (isGiven) {
                for await (const piece of req) {
                    got += String(piece);
                }
            }
            return isGiven ? got : null;
        };
        expect(await send("203.0.113.9", '{"email":"ana@mail.net"}')).toBe('{"email":"ana@mail.net"}');
        expect(await send("203.0.113.10", JSON.stringify({ email: TRICK }))).toBeNull();
    });
});

describe("where a request is given to the website as a whole", () => {
    /** A request whose body comes piece by piece, as it does from a network. */
    const comes = (headers: Record<string, string>, sent: string) => {
        const all = new TextEncoder().encode(sent);
        let at = 0;
        const body = new ReadableStream<Uint8Array>({ pull: (to) => (at < all.length ? to.enqueue(all.slice(at, (at += 16_384))) : to.close()) });
        return new Request("https://shop.example.com/api/contacts", { method: "POST", headers: { "user-agent": "app/1.0", "content-type": JSON_TYPE, "content-length": String(all.length), ...headers }, body, duplex: "half" } as RequestInit);
    };

    it("all of it is looked at before that, however long it is", async () => {
        const maze = fakeMaze(pack());
        maze.mazeResponse = () => Response.json({ pass: true });
        const decoy = warmed(createDecoy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet }));
        const context = (clientIp: string, isGivenWhole: boolean): DecoyContext => ({ clientIp, answers: true, isGivenWhole, outside: async () => new Response("a stranger's", { status: 401 }) });
        const send = async (from: string, sent: string, isGivenWhole = true) => {
            const asked = context(from, isGivenWhole);
            const request = comes({}, sent);
            const answer = await decoy.handle(request, asked);
            // The request is still whole for whoever reads it next.
            expect(await request.text()).toBe(sent);
            return { status: answer?.status ?? null, follow: decoy.follow(asked) };
        };
        const long = (email: string) => JSON.stringify({ a: "It is nice. ".repeat(100_000), email });
        expect(await send("203.0.113.9", long(TRICK))).toMatchObject({ status: 401, follow: null });
        expect(await send("203.0.113.10", long("ana@mail.net"))).toEqual({ status: null, follow: null });
        // Elsewhere the rest is looked at on its way.
        const { status, follow } = await send("203.0.113.11", long(TRICK), false);
        expect(status).toBeNull();
        expect(follow?.look(new TextEncoder().encode(long(TRICK)).subarray(follow.known), true)).toBe(true);
    });

    it("a website is not given the last byte before it was looked at as the last one: some do not wait for the end", async () => {
        const long = (email: string) => `a=${"b".repeat(LOOKED_AT + 5000)}&email=${encodeURIComponent(email)}`;
        // Behind Cloudflare.
        const maze = fakeMaze(pack());
        maze.mazeResponse = () => Response.json({ pass: true });
        const got: string[] = [];
        const origin = async (request: Request) => {
            let text = "";
            const letters = new TextDecoder();
            try {
                for await (const piece of (request.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
                    text += letters.decode(piece, { stream: true });
                }
            } catch {
                // It broke off.
            }
            got.push(text);
            return new Response("thanks");
        };
        const worker = withDecoy({ endpoint: ENDPOINT, fetch: maze.fetch, origin });
        const form = { "content-type": "application/x-www-form-urlencoded" };
        for (const [from, email] of [["203.0.113.9", "ana@mail.net"], ["203.0.113.10", TRICK]]) {
            await worker.fetch(comes({ "cf-connecting-ip": from, ...form }, long(email)), { CANTIC_SITE_KEY: SITE_KEY });
        }
        expect(got[0]).toBe(long("ana@mail.net"));
        expect(got[1]?.length ?? 0).toBeLessThan(long(TRICK).length);
        // And on a server in Node.
        const counted: string[] = [];
        const { send } = await start((req, res) => {
            let text = "";
            req.on("error", () => undefined);
            req.on("data", (piece: Buffer) => {
                text += piece.toString();
                if (text.length === Number(req.headers["content-length"])) {
                    counted.push(text);
                    res.end("whole");
                }
            });
        });
        expect((await send({ type: form["content-type"], bytes: Buffer.from(long("ana@mail.net")) })).text).toBe("whole");
        expect((await send({ type: form["content-type"], bytes: Buffer.from(long(TRICK)) })).text).toBe("");
        expect(counted).toEqual([long("ana@mail.net")]);
    });

    it("on Cloudflare the rest is left alone where its owner has little time there", async () => {
        const maze = fakeMaze(pack());
        maze.mazeResponse = () => Response.json({ pass: true });
        let got = "";
        const worker = withDecoy({ endpoint: ENDPOINT, fetch: maze.fetch, origin: async (request) => ((got = await request.text()), new Response("thanks")) });
        const late = JSON.stringify({ a: "It is nice. ".repeat(60_000), email: TRICK });
        const send = (from: string, more: Record<string, string>) => worker.fetch(comes({ "cf-connecting-ip": from }, late), { CANTIC_SITE_KEY: SITE_KEY, ...more });
        expect((await send("203.0.113.9", { CANTIC_FOLLOW: "off" })).status).toBe(200);
        expect(got).toBe(late);
        const early = JSON.stringify({ email: TRICK, a: "It is nice. ".repeat(60_000) });
        expect((await worker.fetch(comes({ "cf-connecting-ip": "203.0.113.10" }, early), { CANTIC_SITE_KEY: SITE_KEY, CANTIC_FOLLOW: "off" })).status).not.toBe(200);
    });

    it("a website on Cloudflare is given nothing of a trick, and everything else as it was sent", async () => {
        const maze = fakeMaze(pack());
        maze.mazeResponse = () => Response.json({ pass: true });
        const got: (string | null)[] = [];
        const origin = async (request: Request) => {
            const text = request.method === "POST" ? await request.text().catch(() => null) : null;
            if (request.method === "POST") {
                got.push(text);
                if (text === null) {
                    throw new Error("Cantic Decoy: what is sent here goes no further.");
                }
            }
            return new Response("thanks", { status: request.method === "POST" ? 200 : 401 });
        };
        const worker = withDecoy({ endpoint: ENDPOINT, fetch: maze.fetch, origin });
        const send = (from: string, sent: string) => worker.fetch(comes({ "cf-connecting-ip": from }, sent), { CANTIC_SITE_KEY: SITE_KEY });
        const long = (email: string) => JSON.stringify({ a: "It is nice. ".repeat(60_000), email });
        expect((await send("203.0.113.9", long("ana@mail.net"))).status).toBe(200);
        expect((await send("203.0.113.10", long(TRICK))).status).toBe(400);
        expect(got).toEqual([long("ana@mail.net"), null]);
    });
});

/** Readers do not agree on what stands between the parts, where a head ends, and which of its names counts. So a part may be read in many ways. */
describe("a form that can be read in many ways", () => {
    const TYPE = "multipart/form-data; boundary=x,y z; boundary=q; charset=shift_jis";
    const part = (names: string, value: string) => `--x,y z\r\n--x,y\r\n--x\r\n--q\r\nContent-Disposition: form-data; ${names}\r\nContent-Transfer-Encoding: quoted-printable\r\n\n\nx: y\r\n\r\n${value}`;
    const form = (...parts: string[]) => new TextEncoder().encode(`${parts.join("\r\n")}\r\n--x,y z--\r\n--x,y--\r\n--x--\r\n--q--\r\n`);
    const signs = (sent: Uint8Array) => createLookAtSent(TYPE, { isBare: true, isTool: false }).read(sent, true).map(({ sign }) => sign);
    const EIGHT = `name="a"; name='b'; name=c; name="d\\e"; name="f"; name="g"; name="h"; name="i"`;
    const many = (count: number, one: (n: number) => string, between = ",") => Array.from({ length: count }, (_, n) => one(n)).join(between);

    it.each<[string, Uint8Array]>([
        ["a long list in JSON", form(part(EIGHT, `[${many(4500, (n) => `{"a":"b${n}","c":"d e"}`)}]`))],
        ["a long list of nothing but texts", form(part(EIGHT, `[${many(9000, (n) => `"it's ${n}"`)}]`))],
        ["one that ends wrongly", form(part(EIGHT, `[${many(4500, (n) => `{"a":"b${n}","c":"d e"}`)}]x`))],
        ["very many short parts", form(...Array.from({ length: 330 }, (_, n) => part(EIGHT, `it's ${n}`)))],
    ])("keeps nobody busy: %s", (_what, sent) => {
        // It took up to half a second, and 40 thousandths of one now.
        expect(quickest(() => void signs(sent))).toBeLessThan(within(160));
    });

    it("shows its trick under whichever of its names it counts, and however often it was read before", () => {
        // In a note it is what somebody writes, and nobody's mail address has it in it.
        const said = `Do you know what ${TRICK} does?`;
        const list = JSON.stringify([["see you"], [said]]);
        for (const value of [said, list, JSON.stringify({ a: 1, 7: [said] }), JSON.stringify(list)]) {
            expect(signs(form(part(`name="note"; name="text"`, value))), value).toEqual([]);
            for (const names of [`name="note"; name='email'`, `name="email"; name='note'`, `name="note"; name="text"; name=email`]) {
                expect(signs(form(part(names, value))), `${names} ${value}`).toContain("injection");
                // Here nobody can disagree but on the name.
                expect(signs(new TextEncoder().encode(`--q\r\nContent-Disposition: form-data; ${names}\r\n\r\n${value}\r\n--q--\r\n`)), `${names}, and nothing else odd: ${value}`).toContain("injection");
            }
            expect(signs(form(part(`name="note"`, value), part(`name="email"`, value))), `the same in two parts: ${value}`).toContain("injection");
        }
    });

    it("is seen to reach into the program under any of its names", () => {
        for (const names of [`name="a"; name="constructor"`, `name="constructor"; name="a"`]) {
            expect(signs(form(part(names, '{"prototype":{"isAdmin":true}}'))), names).toContain("pollution");
        }
        expect(signs(form(part(`name="a"; name="b"`, '{"prototype":{"isAdmin":true}}')))).toEqual([]);
    });
});

/** What an upload is cut into is up to whoever sends it, and a file in it is passed over piece by piece. */
describe("a field behind a file", () => {
    const [row, space] = ["b7f0c1", " \t  "];
    const file = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(3000), Buffer.from("\r\n--b7f0\r\n--b7-"), randomBytes(300)]);
    const upload = (after: string, more = "") =>
        Buffer.concat([
            Buffer.from(`--${row}\r\nContent-Disposition: form-data; name="photo"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`),
            file,
            Buffer.from(`\r\n--${row}${after}\r\nContent-Disposition: form-data; name="email"\r\n\r\n${TRICK}\r\n${more}--${row}--\r\n`),
        ]);
    const others = `--${row}\r\nContent-Disposition: form-data; name="note"\r\n\r\nsee you\r\n`.repeat(3);
    /** Whether the trick in it is seen, cut at these places. */
    const isSeen = (sent: Buffer, cuts: number[], type = `multipart/form-data; boundary=${row}`) => {
        const look = createLookAtSent(type, { isBare: true, isTool: false });
        const at = [...new Set([0, ...cuts, sent.length])].filter((cut) => cut <= sent.length).sort((one, other) => one - other);
        return at.slice(1).flatMap((end, nth) => look.read(sent.subarray(at[nth], end), end === sent.length)).some(({ sign }) => sign === "injection");
    };

    it.each([["", ""], ["", others], [space, ""], [space, others]])("is seen wherever the row in front of it is cut, with %j behind the row and %j behind the field", (after, more) => {
        const sent = upload(after, more);
        const begins = sent.lastIndexOf(`--${row}${after}\r\nContent-Disposition: form-data; name="email"`);
        for (let cut = begins - 12; cut < begins + 60; cut++) {
            for (const before of [[], [1000], [1000, 2000], [cut - 1], [cut - 2, cut - 1], [cut - 900, cut - 3]]) {
                for (const behind of [[], [cut + 1], [cut + 1, cut + 2, cut + 3], [sent.length - 2]]) {
                    const cuts = [...before, cut, ...behind];
                    expect(isSeen(sent, cuts), `cut at ${cuts.map((one) => one - begins).join(" ")} from where the row begins`).toBe(true);
                    expect(isSeen(sent, cuts, "multipart/form-data"), "the same where the type does not say what stands between").toBe(true);
                }
            }
        }
    });

    it("is seen in whatever pieces it comes, of one byte each among them", () => {
        let seed = 5;
        const any = (most: number) => (seed = (seed * 48_271) % 2_147_483_647) % most;
        for (let time = 0; time < 1500; time++) {
            const sent = upload(any(2) ? "" : space, any(2) ? "" : others);
            const cuts = Array.from({ length: 1 + any(12) }, () => (any(3) === 0 ? any(sent.length) : sent.length - any(600)));
            expect(isSeen(sent, cuts), cuts.join(" ")).toBe(true);
        }
        const sent = upload(space, others);
        expect(isSeen(sent, Array.from({ length: sent.length }, (_, at) => at))).toBe(true);
    });
});

describe("reading", () => {
    const read = (type: string, text: string, size = 0) => {
        const reading = createReading(type, rules());
        const bytes = new TextEncoder().encode(text);
        const fields: string[] = [];
        for (let at = 0; at < bytes.length; at += size || bytes.length) {
            const ends = at + (size || bytes.length);
            fields.push(...reading(bytes.subarray(at, ends), ends >= bytes.length).fields.map(({ name, value }) => `${name}=${value}`));
        }
        return new Set(fields);
    };

    it("finds the same fields in little pieces as in one", () => {
        const texts: [string, string][] = [
            [JSON_TYPE, '{"a":"b\\"c","list":["one","two"],"in":{"email":"ana@mail.net"},"n":1,"last":"\\u0041"}'],
            ["application/x-www-form-urlencoded", "a=1&b=two+words&email=ana%40mail.net&last=x"],
            ["multipart/form-data; boundary=b7f", '--b7f\r\nContent-Disposition: form-data; name="a"\r\n\r\none\r\ntwo\r\n--b7f\r\nContent-Disposition: form-data; name="email"\r\n\r\nana@mail.net\r\n--b7f--\r\n'],
            ["text/xml", "<all><a>one</a><email kind='work'>ana@mail.net</email></all>"],
        ];
        for (const [type, text] of texts) {
            for (const size of [1, 2, 3, 7, 50]) {
                const inPieces = read(type, text, size);
                for (const field of read(type, text)) {
                    expect(inPieces, `${type} in pieces of ${size}`).toContain(field);
                }
            }
        }
    });

    it("takes apart what is JSON in JSON, and goes no deeper than that", () => {
        const inside = (text: string, times: number): string => (times === 0 ? text : JSON.stringify({ data: inside(text, times - 1) }));
        expect(read(JSON_TYPE, JSON.stringify({ data: JSON.stringify({ email: "it's" }) }))).toContain("email=it's");
        expect(read(JSON_TYPE, inside('{"email":"it\'s"}', 2))).toContain("email=it's");
        expect([...read(JSON_TYPE, inside('{"email":"it\'s"}', 5))].join()).toMatch(/^data=/);
    });

    it("keeps only as much of what is not finished as it needs", () => {
        const look = createLookAtSent(JSON_TYPE, { isBare: true, isTool: false });
        const piece = new TextEncoder().encode("a b; 'c' ".repeat(7000));
        look.read(new TextEncoder().encode('{"note":"'), false);
        const started = performance.now();
        for (let time = 0; time < 200; time++) {
            expect(look.read(piece, false)).toEqual([]);
        }
        // Twelve megabytes in one text.
        expect(performance.now() - started).toBeLessThan(within(3000));
        expect(look.read(new TextEncoder().encode(`","email":${JSON.stringify(TRICK)}}`), true).map(({ sign }) => sign)).toEqual(["injection"]);
    });

    it("reads what is written in XML in every way that XML has for it", () => {
        for (const said of ["<email>it&apos;s</email>", "<email><![CDATA[it's]]></email>", "<email><!-- a -->it's</email>", '<user email="it&#39;s"/>', "<m:email a='1'>it&#x27;s</m:email>"]) {
            expect(read("text/xml", said), said).toContain("email=it's");
        }
        expect(read("text/xml", '<!DOCTYPE a [<!ENTITY x "it\'s">]><a>&x;</a>')).toContain("=it's");
    });

    it("knows a picture, a film and a recording by how they begin, and takes no form for one", () => {
        for (const first of [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], [0xff, 0xd8, 0xff, 0xe0, 0, 16], [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70], [0x1a, 0x45, 0xdf, 0xa3], [0, 0, 0, 0, 5, 1]]) {
            expect(isNoText("application/octet-stream", new Uint8Array(first)), String(first)).toBe(true);
            expect(isNoText("multipart/form-data; boundary=x", new Uint8Array(first))).toBe(false);
            expect(isNoText("application/x-www-form-urlencoded", new Uint8Array(first))).toBe(false);
        }
        for (const text of ['{"a":1}', "  \n[1]", "a=1&b=2", "Hello there", "", '{\0"\0a\0', "\ufeff{", "<a/>"]) {
            expect(isNoText("image/png", new TextEncoder().encode(text)), JSON.stringify(text)).toBe(false);
        }
    });

    it("opens what was pressed only as far as it has to, and what is broken as far as it goes", async () => {
        const text = "It is nice here. ".repeat(100_000);
        expect(new TextDecoder().decode(await opened(zlib.gzipSync(text), "gzip", 1000))).toBe(text.slice(0, 1000));
        expect(new TextDecoder().decode(await opened(zlib.deflateSync("short"), "deflate", 1000))).toBe("short");
        expect(new TextDecoder().decode(await opened(zlib.brotliCompressSync(text.slice(0, 5000)), "br", 1000))).toBe(text.slice(0, 1000));
        expect(await opened(new TextEncoder().encode("not pressed"), "gzip", 1000)).toHaveLength(0);
        expect(await opened(new TextEncoder().encode("a"), "a way nobody knows", 1000)).toHaveLength(0);
    });
});

describe("the fields of a form", () => {
    it("are read as Node reads them, and as everybody else does, also where not all of it is UTF-8", () => {
        // A row of chance that is the same every time.
        let seed = 7;
        const next = (most: number) => (seed = (seed * 48271) % 2147483647) % most;
        const pieces = ["%", "%c3%a9", "%ff", "%e9", "+", "a", "=", "&", "\u00e9", "\uc720", "\u0127", "%2", "%zz", "%ed%a0%80", "%f0%9f%98%80", "%00", "%EF%BB%BF", "\ufeff", "%26", "%3d", "%25", "B", " ", "\ud83d\ude00", "%c0%ae", "%e2%82", "\n", "%C3", "%A9"];
        for (let round = 0; round < 20_000; round++) {
            const text = Array.from({ length: 1 + next(12) }, () => pieces[next(pieces.length)]).join("");
            const read = new Set(fieldsIn(text).map((field) => JSON.stringify(field)));
            for (const field of new URLSearchParams(text)) {
                expect(read.has(JSON.stringify(field)), JSON.stringify(text)).toBe(true);
            }
        }
        // Half of this letter is a quote, and Node takes only that half where something beside it is no UTF-8. Others read the letter.
        expect(fieldsIn("id=1\u0127%ff")).toEqual([
            ["id", "1\u0127\ufffd"],
            ["id", "1'\ufffd"],
        ]);
    });
});
