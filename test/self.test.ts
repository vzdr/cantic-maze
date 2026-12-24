// Asking a website something on its own machine, by Node's own means.

import * as http from "node:http";
import * as https from "node:https";
import type { AddressInfo } from "node:net";
import * as stream from "node:stream";
import * as zlib from "node:zlib";

import { afterEach, describe, expect, it } from "vitest";

import { askSelf, nodesHere, pressesOf, writtenIn } from "../src/self.js";

const NODES = { http, https, stream, zlib };
let server: http.Server | null = null;
afterEach(() => new Promise<void>((resolve) => (server === null ? resolve() : (server.closeAllConnections(), server.close(() => resolve())))));

async function site(answer: http.RequestListener): Promise<string> {
    server = http.createServer(answer);
    await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
    return `http://127.0.0.1:${(server?.address() as AddressInfo).port}`;
}

describe("a website's question to itself", () => {
    it("is asked by the name its visitor used, and brings what fetch would", async () => {
        const base = await site((req, res) => {
            res.writeHead(201, { "X-Shop": "yes", "set-cookie": ["a=1", "b=2"], "Content-Type": "application/json" });
            res.end(JSON.stringify([req.method, req.url, req.headers.host, req.headers["x-forwarded-host"], req.headers["x-one"], req.headers["accept-encoding"]]));
        });
        const answer = await askSelf(NODES, "tenant-a.example")(`${base}/a/b?c=%20d`, { headers: { "x-one": "1", "accept-encoding": "gzip" } });
        expect([answer.status, answer.headers.get("x-shop"), answer.headers.getSetCookie()]).toEqual([201, "yes", ["a=1", "b=2"]]);
        expect(await answer.json()).toEqual(["GET", "/a/b?c=%20d", "tenant-a.example", null, "1", null]);
        // How the website wrote it, up to where Node's own words begin.
        expect(writtenIn(answer)).toEqual({ headers: [["X-Shop", "yes"], ["set-cookie", "a=1"], ["set-cookie", "b=2"], ["Content-Type", "application/json"]], pressed: "" });
        // What a server in front says of the name stays beside it, unless it says the same.
        const beside = await askSelf(NODES, "inside.example")(`${base}/`, { headers: { "x-forwarded-host": "shop.example" } });
        expect((await beside.json()).slice(2, 4)).toEqual(["inside.example", "shop.example"]);
        const same = await askSelf(NODES, "shop.example")(`${base}/`, { headers: { "x-forwarded-host": "shop.example" } });
        expect((await same.json()).slice(2, 4)).toEqual(["shop.example", null]);
        const sent = await askSelf(NODES, "")(`${base}/`, { method: "POST", body: "x=1" });
        expect(((await sent.json()) as string[])[0]).toBe("POST");
    });

    it("sends what is no text as it is", async () => {
        const base = await site(async (req, res) => {
            const parts: Buffer[] = [];
            for await (const part of req) {
                parts.push(part as Buffer);
            }
            res.end(Buffer.concat(parts).toString("hex"));
        });
        expect(await (await askSelf(NODES, "")(`${base}/`, { method: "POST", body: new Uint8Array([31, 139, 0, 255]) })).text()).toBe("1f8b00ff");
    });

    it("looks at the certificate where the way there leaves this machine and its network, and only there", async () => {
        const looked: Record<string, unknown> = {};
        const nodes = { ...NODES, https: { ...https, request: (to: https.RequestOptions) => {
            looked[String(to.host ?? to.socketPath)] = to.rejectUnauthorized;
            throw new Error("not asked");
        } } } as unknown as typeof NODES;
        for (const host of ["shop.example", "8.8.8.8", "[2606:4700::1]", "127.0.0.1", "localhost", "10.0.0.7", "[::1]", "web"]) {
            await expect(askSelf(nodes, "shop.example")(`https://${host}/`)).rejects.toThrow("not asked");
        }
        await expect(askSelf(nodes, "shop.example", { socketPath: "/run/shop.sock" })("https://shop.example/")).rejects.toThrow("not asked");
        expect(looked).toEqual({ "shop.example": true, "8.8.8.8": true, "2606:4700::1": true, "127.0.0.1": false, localhost: false, "10.0.0.7": false, "::1": false, web: false, "/run/shop.sock": false });
    });

    it("names the server it asks by the website's name, and by none where all it has is a number: newer versions of Node stop there", async () => {
        const named: unknown[] = [];
        const nodes = { ...NODES, https: { ...https, request: (to: https.RequestOptions) => {
            named.push(to.servername);
            throw new Error("not asked");
        } } } as unknown as typeof NODES;
        for (const name of ["shop.example", "shop.example:8443", "127.0.0.1", "203.0.113.9:8443", "[::1]:8443"]) {
            await expect(askSelf(nodes, name)("https://127.0.0.1:8443/")).rejects.toThrow("not asked");
        }
        expect(named).toEqual(["shop.example", "shop.example", "", "", ""]);
    });

    it("tells what a website says of the time itself from what Node says", async () => {
        const base = await site((req, res) => {
            if (req.url === "/itself") {
                res.setHeader("date", "Tue, 22 Dec 2026 17:00:00 GMT");
            }
            res.setHeader("x-shop", "yes");
            res.end("1");
        });
        expect(writtenIn(await askSelf(NODES, "")(`${base}/`)).headers).toEqual([["x-shop", "yes"]]);
        expect(writtenIn(await askSelf(NODES, "")(`${base}/itself`)).headers.slice(0, 2)).toEqual([["date", "Tue, 22 Dec 2026 17:00:00 GMT"], ["x-shop", "yes"]]);
    });

    it("gives what the website pressed as it was before, whether or not it was asked to", async () => {
        const text = "orders ".repeat(500);
        const presses = { gzip: zlib.gzipSync, br: zlib.brotliCompressSync, deflate: zlib.deflateSync };
        const base = await site((req, res) => {
            const how = (req.url ?? "").slice(1) as keyof typeof presses;
            res.setHeader("content-encoding", how);
            res.end((presses[how] ?? Buffer.from)(text));
        });
        for (const how of Object.keys(presses)) {
            const answer = await askSelf(NODES, "")(`${base}/${how}`);
            expect([await answer.text(), writtenIn(answer).pressed], how).toEqual([text, how]);
        }
        expect(await (await askSelf(NODES, "")(`${base}/identity`)).text()).toBe(text);
        // What nobody here can open is no answer: it is never handed on as if it were one.
        await expect(askSelf(NODES, "")(`${base}/own-way`)).rejects.toThrow("not known");
    });

    it("says what whoever asks can open, and nothing that nobody here can", async () => {
        const base = await site((req, res) => res.end(String(req.headers["accept-encoding"])));
        expect(await (await askSelf(NODES, "", {}, "gzip, br;q=0.5")(`${base}/`)).text()).toBe("gzip, br;q=0.5");
        for (const [says, is] of [["gzip, deflate, br, zstd", "gzip, deflate, br"], ["br;q=1.0, gzip;q=0.8, *;q=0.1", "br;q=1.0, gzip;q=0.8"], ["identity", ""], ["gzip;x=${jndi}", ""], [null, ""]] as const) {
            expect(pressesOf(says)).toBe(is);
        }
    });

    it("ends when it is told to, and when the website breaks off", async () => {
        const base = await site((req, res) => {
            if (req.url === "/half") {
                res.writeHead(200, { "content-length": "100" });
                res.write("half");
                setTimeout(() => res.destroy(), 20);
            }
        });
        const abort = new AbortController();
        setTimeout(() => abort.abort(), 30);
        await expect(askSelf(NODES, "")(`${base}/never`, { signal: abort.signal })).rejects.toThrow();
        await expect((await askSelf(NODES, "")(`${base}/half`)).text()).rejects.toThrow();
        await expect(askSelf(NODES, "")("http://127.0.0.1:1/")).rejects.toThrow();
    });

    it("has nothing to read where there is nothing", async () => {
        const base = await site((_req, res) => {
            res.statusCode = 204;
            res.end();
        });
        expect((await askSelf(NODES, "")(`${base}/`)).body).toBeNull();
        expect((await askSelf(NODES, "")(`${base}/`, { method: "HEAD" })).body).toBeNull();
    });

    it("finds Node's own parts by itself, where there are any", () => {
        expect(nodesHere()?.http).toBeDefined();
        const { process: before } = globalThis;
        try {
            (globalThis as { process?: unknown }).process = { env: {} };
            expect(nodesHere()).toBeNull();
        } finally {
            globalThis.process = before;
        }
    });
});
