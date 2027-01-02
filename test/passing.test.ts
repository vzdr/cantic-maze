// What stands in front of a website in any language: every visitor is passed on to it and every answer back, to the letter, and nobody listens there while the website does not.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as http from "node:http";
import * as net from "node:net";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { setTimeout as later } from "node:timers/promises";

import { afterEach, describe, expect, it, vi } from "vitest";

import { hereAt, standBefore, type Standing, type StandOptions, toldTo } from "../src/front.js";
import { type Place, placeFrom, placeSaid } from "../src/place.js";
import { ownAddress } from "../src/relay.js";
import { ENDPOINT, fakeMaze, inTime, pack, SITE_KEY } from "./helpers.js";

const closes: (() => unknown)[] = [];
afterEach(async () => {
    await Promise.all(closes.splice(0).map((close) => close()));
    vi.unstubAllEnvs();
});

/** A website that is written by hand, connection by connection: said is what came, whole, once its head is there. */
async function website(answer: (said: string, socket: net.Socket, nth: number) => void, port = 0): Promise<{ port: number; server: net.Server; connections: () => number; stop: () => Promise<void>; heard: string[] }> {
    let connections = 0;
    const open = new Set<net.Socket>();
    const heard: string[] = [];
    const server = net.createServer((socket) => {
        connections++;
        const nth = connections;
        open.add(socket);
        let said = "";
        socket.on("error", () => undefined).on("close", () => open.delete(socket));
        socket.on("data", (bytes) => {
            said += bytes.toString("latin1");
            if (said.includes("\r\n\r\n")) {
                const whole = said;
                said = "";
                if (whole.includes("x-maze-self: ")) {
                    // It is asked once whether it is the very server that stands in front of it.
                    socket.end("HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n");
                    return;
                }
                heard.push(whole);
                answer(whole, socket, nth);
            }
        });
    });
    await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
    const stop = () =>
        new Promise<void>((resolve) => {
            open.forEach((socket) => socket.destroy());
            server.close(() => resolve());
        });
    closes.push(stop);
    return { port: (server.address() as AddressInfo).port, server, connections: () => connections, stop, heard };
}

async function stands(port: number, more: Partial<StandOptions> = {}): Promise<{ at: number; standing: Standing; said: string[] }> {
    const said: string[] = [];
    const standing = standBefore({ place: { protocol: "http:", host: "127.0.0.1", port }, port: 0, host: "127.0.0.1", maze: null, say: (line) => said.push(line), ...more });
    closes.push(() => standing.close());
    await vi.waitFor(() => expect(standing.address()).not.toBeNull(), { timeout: 5_000, interval: 10 });
    return { at: standing.address()?.port ?? 0, standing, said };
}

/** Says something on a connection, and gives all that comes back until it ends, or until there is enough. */
function say(port: number, text: string | (string | number)[], enough?: (heard: string) => boolean, isThere?: () => void): Promise<string> {
    return new Promise((resolve, reject) => {
        const socket = net.connect(port, "127.0.0.1", isThere);
        let heard = "";
        socket.on("data", (bytes) => {
            heard += bytes.toString("latin1");
            if (enough?.(heard) === true) {
                socket.destroy();
                resolve(heard);
            }
        });
        socket.on("error", (error) => (heard === "" ? reject(error) : resolve(heard)));
        socket.on("close", () => resolve(heard));
        void (async () => {
            for (const part of [text].flat()) {
                if (typeof part === "number") {
                    await new Promise((later) => setTimeout(later, part));
                } else {
                    socket.write(part, "latin1");
                }
            }
        })();
    });
}
const CLOSE = "Connection: close\r\n\r\n";

describe("where a website listens", () => {
    it("is said in any of the usual ways", () => {
        for (const [typed, is] of [
            ["3000", "http://localhost:3000"],
            [":3000", "http://localhost:3000"],
            ["app:3000", "http://app:3000"],
            ["app", "http://app:80"],
            ["127.0.0.1:8000", "http://127.0.0.1:8000"],
            ["http://app:3000/", "http://app:3000"],
            ["https://app.internal", "https://app.internal:443"],
            ["http://[::1]:3000", "http://[::1]:3000"],
            ["unix:/run/gunicorn.sock", "unix:/run/gunicorn.sock"],
            ["http://unix:/run/gunicorn.sock:/", "unix:/run/gunicorn.sock"],
        ]) {
            const place = placeFrom(typed);
            expect(place === null ? null : placeSaid(place), typed).toBe(is);
        }
        for (const typed of ["", "0", "99999", "http://app:3000/shop", "ftp://app", "http://", "app:port", "a b"]) {
            expect(placeFrom(typed), typed).toBeNull();
        }
    });
});

describe("what a website hears of a request", () => {
    it("is what was sent, name by name and in its order, but for what was between two servers", async () => {
        const site = await website((_said, socket) => socket.end("HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n"));
        const { at } = await stands(site.port);
        await say(at, `GET /a%2Fb/../c?x=1&x=%zz&y=[1] HTTP/1.1\r\nHost: shop.example.com\r\nX-ODD-name: one\r\ncookie: a=1\r\nCookie: b=2\r\nAccept:  */*\r\nX-Forwarded-For: 203.0.113.9, 10.0.0.2\r\nX-Latin: caf\xe9\r\nKeep-Alive: timeout=5\r\nUpgrade: h2c\r\nHTTP2-Settings: AAMAAABkAARAAAAAAAIAAAAA\r\nConnection: close, Upgrade, HTTP2-Settings\r\n\r\n`);
        expect(site.heard).toEqual(["GET /a%2Fb/../c?x=1&x=%zz&y=[1] HTTP/1.1\r\nHost: shop.example.com\r\nX-ODD-name: one\r\ncookie: a=1\r\nCookie: b=2\r\nAccept: */*\r\nX-Forwarded-For: 203.0.113.9, 10.0.0.2\r\nX-Latin: caf\xe9\r\nConnection: close\r\n\r\n"]);
    });

    it("has what was sent along in it, as long as it was and in pieces where it came in pieces", async () => {
        const site = await website((said, socket) => {
            // On a busy machine the pieces come after the head: what comes in pieces is only answered with its last one.
            if (said.includes("chunked") ? /0\r\n(?:X-Sum: 1\r\n)?\r\n$/.test(said) : true) {
                socket.end("HTTP/1.1 201 Created\r\nContent-Length: 2\r\n\r\nok");
            }
        });
        const { at } = await stands(site.port);
        expect(await say(at, `POST /a HTTP/1.1\r\nHost: x\r\nContent-Type: text/plain\r\nContent-Length: 5\r\n${CLOSE}hello`)).toMatch(/^HTTP\/1\.1 201 Created\r\nContent-Length: 2\r\n/);
        expect(await say(at, ["POST /b HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n", 50, "6\r\nhello \r\n", 50, "5\r\nworld\r\n0\r\n\r\n"])).toContain("201 Created");
        expect(await say(at, `PUT /c HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).toContain("201 Created");
        const [first] = site.heard;
        expect(first).toContain("Content-Length: 5\r\n");
        expect(site.heard.join("")).toContain("Transfer-Encoding: chunked\r\n");
        // Whoever sends nothing says so, as every browser does. Some servers understand nothing else.
        expect(site.heard.at(-1)).toBe("PUT /c HTTP/1.1\r\nHost: x\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        // What is said after the last piece as well, and what somebody expects of the website.
        await say(at, "POST /d HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\nTrailer: X-Sum\r\nExpect: a miracle\r\nConnection: close\r\n\r\n6\r\nhello \r\n0\r\nX-Sum: 1\r\n\r\n");
        expect(site.heard.join("")).toMatch(/Expect: a miracle\r\n[^]*6\r\nhello \r\n0\r\nX-Sum: 1\r\n\r\n$/);
    });

    it("has its address in letters that every website understands, whatever they were sent in", async () => {
        const site = await website((_said, socket) => socket.write("HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok"));
        const { at } = await stands(site.port);
        const said = await say(at, [Buffer.from("GET /ürün?q=café HTTP/1.1\r\nHost: x\r\n\r\n").toString("latin1"), 60, "GET /second HTTP/1.1\r\nHost: x\r\n\r\n"], (heard) => heard.split("ok").length === 3);
        expect(said.match(/HTTP\/1\.1 200 OK/g)).toHaveLength(2);
        expect(site.heard.map((one) => one.split("\r\n")[0])).toEqual(["GET /%C3%BCr%C3%BCn?q=caf%C3%A9 HTTP/1.1", "GET /second HTTP/1.1"]);
        // What is no question at all is told so.
        expect(await say(at, "GET /a b HTTP/1.1\r\nHost: x\r\n\r\n")).toBe("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
        expect(await say(at, `GET / HTTP/1.1\r\nHost: x\r\nA: ${"b".repeat(300_000)}\r\n\r\n`)).toMatch(/^HTTP\/1\.1 431 /);
    });

    it("says who it was where somebody comes from the open internet, and leaves alone what a server in front has said", () => {
        const place = { protocol: "http:", host: "app", port: 3000 } as const;
        const told = (remoteAddress: string | undefined, ...rawHeaders: string[]) => toldTo({ method: "GET", rawHeaders, httpVersion: "1.0", socket: { remoteAddress } }, place, false);
        const HOST = ["Host", "shop.example.com"];
        expect(told("::ffff:198.51.100.7", ...HOST)).toEqual([...HOST, "X-Forwarded-For", "198.51.100.7"]);
        expect(told("2001:db8::7", ...HOST, "x-forwarded-for", "1.2.3.4", "A", "b")).toEqual([...HOST, "x-forwarded-for", "1.2.3.4, 2001:db8::7", "A", "b"]);
        for (const inside of ["127.0.0.1", "::1", "::ffff:172.17.0.1", "10.0.0.2", "192.168.1.9", undefined]) {
            expect(told(inside, ...HOST, "X-Forwarded-For", "1.2.3.4"), inside).toEqual([...HOST, "X-Forwarded-For", "1.2.3.4"]);
        }
        // Where nobody in front has said anything the website would take everybody for this server.
        expect(told("::ffff:172.17.0.1", ...HOST)).toEqual([...HOST, "X-Forwarded-For", "172.17.0.1"]);
        for (const here of ["127.0.0.1", "::1", "::ffff:127.0.0.1", undefined]) {
            expect(told(here, ...HOST), here).toEqual(HOST);
        }
        // Version 1.0 of HTTP has no name in it. Whoever leaves it out of a newer one is for the website to judge.
        expect(told("127.0.0.1")).toEqual(["Host", "app:3000"]);
        expect(toldTo({ method: "GET", rawHeaders: [], httpVersion: "1.1", socket: { remoteAddress: "127.0.0.1" } }, place, false)).toEqual([]);
    });
});

describe("what a visitor hears of an answer", () => {
    const answered = async (answer: string | string[], ask = `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`) => {
        const site = await website((_said, socket) => {
            void (async () => {
                for (const part of [answer].flat()) {
                    socket.write(part, "latin1");
                    await new Promise((resolve) => setTimeout(resolve, 30));
                }
                socket.end();
            })();
        });
        const { at } = await stands(site.port);
        return say(at, ask);
    };

    it("is what the website said, name by name and in its order", async () => {
        const said = await answered("HTTP/1.1 200 Very Fine\r\nserver: Puma 6\r\nX-Frame-Options: DENY\r\nSet-Cookie: a=1; Path=/\r\nset-cookie: b=caf\xe9\r\nETag: W/\"x\"\r\nDate: Thu, 01 Jan 2026 00:00:00 GMT\r\nContent-Length: 5\r\n\r\nhello");
        expect(said).toBe("HTTP/1.1 200 Very Fine\r\nserver: Puma 6\r\nX-Frame-Options: DENY\r\nSet-Cookie: a=1; Path=/\r\nset-cookie: b=caf\xe9\r\nETag: W/\"x\"\r\nDate: Thu, 01 Jan 2026 00:00:00 GMT\r\nContent-Length: 5\r\nConnection: close\r\n\r\nhello");
    });

    it("says no more than the website did: neither the time nor how long a connection stays", async () => {
        const site = await website((_said, socket) => socket.write("HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok"));
        const { at } = await stands(site.port);
        expect(await say(at, "GET / HTTP/1.1\r\nHost: x\r\n\r\n", (heard) => heard.endsWith("ok"))).toBe("HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: keep-alive\r\n\r\nok");
    });

    it("comes in pieces where it did, with what is said after them, and whole to whoever knows no pieces", async () => {
        const inPieces = ["HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nTrailer: X-Sum\r\n\r\n", "5\r\nhello\r\n", "6\r\n world\r\n", "0\r\nX-Sum: 11\r\n\r\n"];
        expect(await answered(inPieces)).toBe("HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nTrailer: X-Sum\r\nConnection: close\r\n\r\n5\r\nhello\r\n6\r\n world\r\n0\r\nX-Sum: 11\r\n\r\n");
        expect(await answered(inPieces, "GET / HTTP/1.0\r\n\r\n")).toBe("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\nhello world");
        // As servers of long ago said it: it is over when the connection is.
        expect(await answered("HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\n\r\nto the end")).toContain("\r\n\r\na\r\nto the end\r\n0\r\n\r\n");
    });

    it("has no body where there is none, and says what the website says of it", async () => {
        expect(await answered("HTTP/1.1 304 Not Modified\r\nETag: \"a\"\r\n\r\n")).toBe('HTTP/1.1 304 Not Modified\r\nETag: "a"\r\nConnection: close\r\n\r\n');
        expect(await answered("HTTP/1.1 204 No Content\r\n\r\n")).toBe("HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n");
        expect(await answered("HTTP/1.1 200 OK\r\nContent-Length: 12345\r\n\r\n", `HEAD / HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).toBe("HTTP/1.1 200 OK\r\nContent-Length: 12345\r\nConnection: close\r\n\r\n");
    });

    it("gets there also where the website's server is careless in how it writes", async () => {
        const large = "a".repeat(100_000);
        expect(await answered(`HTTP/1.1 200 OK\r\nX-Large: ${large}\r\nContent-Length: 2\r\n\r\nok`)).toContain(`X-Large: ${large}\r\nContent-Length: 2`);
        const bell = await answered("HTTP/1.1 200 OK\r\nX-Bell: a\x07b\r\nX-Fine: yes\r\nContent-Length: 2\r\n\r\nok");
        expect(bell).toContain("X-Fine: yes\r\n");
        expect(bell.endsWith("\r\n\r\nok")).toBe(true);
        const both = await answered("HTTP/1.1 200 OK\r\nContent-Length: 99\r\nTransfer-Encoding: chunked\r\n\r\n2\r\nok\r\n0\r\n\r\n");
        expect(both).toBe("HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n2\r\nok\r\n0\r\n\r\n");
    });

    it("comes at once, piece by piece", async () => {
        const site = await website((_said, socket) => {
            socket.write("HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n");
            setTimeout(() => socket.write("8\r\ndata: 1\n\r\n"), 150);
        });
        const { at } = await stands(site.port);
        const began = Date.now();
        await say(at, "GET /live HTTP/1.1\r\nHost: x\r\n\r\n", (heard) => heard.includes("\r\n\r\n"));
        expect(Date.now() - began).toBeLessThan(120);
        expect(await say(at, "GET /live HTTP/1.1\r\nHost: x\r\n\r\n", (heard) => heard.includes("data: 1"))).toContain("8\r\ndata: 1\n\r\n");
    });

    it("breaks off where the website's broke off, after what there was of it", async () => {
        const said = await answered(["HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\n", "only this"]);
        expect(said.endsWith("\r\n\r\nonly this")).toBe(true);
        const pieces = await answered(["HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n", "4\r\nonly\r\n"]);
        expect(pieces.endsWith("4\r\nonly\r\n")).toBe(true);
    });

    it("is none where the website closes without a word, and a 502 where what it says is nothing at all like HTTP", async () => {
        const silent = await website((_said, socket) => socket.end());
        const one = await stands(silent.port);
        await expect(say(one.at, `POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 1\r\n${CLOSE}a`)).resolves.toBe("");
        const other = await stands((await website((_said, socket) => socket.end("SSH-2.0-OpenSSH_9.9\r\n"))).port);
        expect(await say(other.at, `GET /admin?token=abc HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).toMatch(/^HTTP\/1\.1 502 Bad Gateway\r\n/);
        expect(other.said.at(-1)).toMatch(/^What your website at http:\/\/127\.0\.0\.1:\d+ answered to GET \/admin is not HTTP as it is written/);
    });

    it("that never comes is told to a web server on the same machine as that understands it: it asks once, and shows the page that its owner has for that", async () => {
        const UNREADABLE = "HTTP/1.1 502 Bad Gateway\r\nyour-website-hung-up-without-an-answer\0\r\n\r\n";
        // What each of them makes of that was tried on real ones.
        const EMPTY = /^HTTP\/1\.1 502 Bad Gateway\r\ncontent-length: 0\r\n(?:[^\r\n]+\r\n)*\r\n$/;
        const all = [["nginx", UNREADABLE, UNREADABLE], ["Caddy", UNREADABLE, UNREADABLE], ["Caddy", EMPTY, EMPTY, true], ["Apache", "", ""], ["", "", /^HTTP\/1\.1 502 Bad Gateway\r\n[^]*\nBad Gateway\n/]] as const;
        const tried = all.map(async ([behind, silent, odd, leavesOut = false]) => {
            const site = await website((said, socket) => void (said.startsWith("GET /odd ") ? socket.end("nothing like it\r\n\r\n") : socket.end()));
            const { at } = await stands(site.port, { behind, leavesOut });
            const asked = (path: string): Promise<string> => say(at, `GET ${path} HTTP/1.1\r\nHost: shop.example.com\r\n${CLOSE}`).catch(() => "");
            for (const [path, wanted] of [["/", silent], ["/odd", odd]] as const) {
                const heard = await asked(path);
                expect(typeof wanted === "string" ? heard === wanted : wanted.test(heard), `${behind || "nobody"} hears of ${path}: ${JSON.stringify(heard)}`).toBe(true);
            }
            expect(site.heard.map((said) => said.split(" ")[1])).toEqual(["/", "/odd"]);
            // Whoever comes while nobody is there has asked nobody yet. So they may be handed on.
            await site.stop();
            expect(await asked("/late")).toBe("");
        });
        await Promise.all(tried);
    });

    it("tells of what a page will need before the page is there", async () => {
        const said = await answered(["HTTP/1.1 103 Early Hints\r\nLink: </app.css>; rel=preload; as=style\r\n\r\n", "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok"]);
        expect(said).toBe("HTTP/1.1 103 Early Hints\r\nLink: </app.css>; rel=preload; as=style\r\n\r\nHTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok");
    });
});

describe("the connections to a website", () => {
    const OK = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok";
    const ASK = "GET / HTTP/1.1\r\nHost: x\r\n\r\n";
    const times = (heard: string, word: string) => heard.split(word).length - 1;

    it("are as many as visitors have, and what is asked on one of theirs is asked on one", async () => {
        const site = await website((_said, socket) => socket.write(OK));
        const { at } = await stands(site.port);
        const before = site.connections();
        const twice = () => say(at, [ASK, 60, ASK], (heard) => times(heard, "ok") === 2);
        await Promise.all([twice(), twice(), twice()]);
        expect(site.heard).toHaveLength(6);
        expect(site.connections() - before).toBe(3);
        // A visitor who has left has none.
        await inTime(async () => expect(await new Promise((resolve) => net.connect(at, "127.0.0.1", function (this: net.Socket) { this.destroy(); resolve("open"); }))).toBe("open"));
    });

    it("are not used again for what changes something: it could not be told whether that was done", async () => {
        const site = await website((_said, socket) => socket.write(OK));
        const { at } = await stands(site.port);
        const before = site.connections();
        await say(at, [ASK, 60, "POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 1\r\n\r\na", 60, ASK], (heard) => times(heard, "ok") === 3);
        expect(site.connections() - before).toBe(2);
    });

    it("may be closed by the website whenever it likes, and no visitor sees anything of it", async () => {
        // It answers the first question on each connection, and at the second it hangs up: that is how it looks where it had closed it just then.
        const asked = new Map<net.Socket, number>();
        const site = await website((_said, socket) => {
            const nth = (asked.get(socket) ?? 0) + 1;
            asked.set(socket, nth);
            if (nth === 1) {
                socket.write(OK);
            } else {
                socket.resetAndDestroy();
            }
        });
        const { at } = await stands(site.port);
        expect(times(await say(at, [ASK, 60, ASK, 60, ASK], (heard) => times(heard, "ok") === 3), "ok")).toBe(3);
    });

    it("answer one after the other to whoever does not wait for the answers", async () => {
        let nth = 0;
        const site = await website((said, socket) => {
            const mine = ++nth;
            setTimeout(() => socket.write(`HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\n${/GET \/(\w\w)/.exec(said)?.[1]}`), 60 - 20 * mine);
        });
        const { at } = await stands(site.port);
        const said = await say(at, ["aa", "bb", "cc"].map((one) => `GET /${one} HTTP/1.1\r\nHost: x\r\n\r\n`).join(""), (heard) => heard.endsWith("cc"));
        expect(said.match(/\r\n\r\n(\w\w)/g)?.map((one) => one.trim())).toEqual(["aa", "bb", "cc"]);
    });

    it("end with a visitor who leaves in the middle, and what is large gets there whole and no faster than it is taken", async () => {
        const body = crypto.randomBytes(8 * 1024 * 1024);
        const sum = (bytes: Buffer) => crypto.createHash("sha256").update(bytes).digest("hex");
        let ended = 0;
        let isLeft = false;
        const site = http.createServer((req, res) => {
            if (req.url === "/endless") {
                const timer = setInterval(() => res.write("more"), 10);
                res.on("close", () => {
                    clearInterval(timer);
                    ended++;
                });
                return;
            }
            if (req.url === "/large") {
                res.writeHead(200, { "content-length": body.length }).end(body);
                return;
            }
            const got: Buffer[] = [];
            req.on("data", (bytes: Buffer) => got.push(bytes)).on("end", () => res.end(sum(Buffer.concat(got)))).on("aborted", () => (isLeft = true));
        });
        await new Promise<void>((resolve) => site.listen(0, "127.0.0.1", resolve));
        closes.push(() => (site.closeAllConnections(), new Promise((resolve) => site.close(resolve))));
        const { at } = await stands((site.address() as AddressInfo).port);
        await say(at, "GET /endless HTTP/1.1\r\nHost: x\r\n\r\n", (heard) => heard.includes("more"));
        await inTime(() => expect(ended).toBe(1));
        expect(sum(Buffer.from(await (await fetch(`http://127.0.0.1:${at}/large`)).arrayBuffer()))).toBe(sum(body));
        expect(await (await fetch(`http://127.0.0.1:${at}/upload`, { method: "POST", body })).text()).toBe(sum(body));
        const socket = net.connect(at, "127.0.0.1", () => socket.write("POST /upload HTTP/1.1\r\nHost: x\r\nContent-Length: 1000\r\n\r\nonly a little"));
        setTimeout(() => socket.destroy(), 50);
        await inTime(() => expect(isLeft).toBe(true));
    });
});

describe("a website that is not there", () => {
    const OK = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok";
    const free = async () => {
        const server = net.createServer();
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address() as AddressInfo;
        await new Promise((resolve) => server.close(resolve));
        return port;
    };
    const knock = (port: number) => new Promise<string>((resolve) => net.connect(port, "127.0.0.1", function (this: net.Socket) { this.destroy(); resolve("open"); }).on("error", (error: NodeJS.ErrnoException) => resolve(error.code ?? "")));

    it("has nobody listen in front of it either, until it is there, and again when it is gone", async () => {
        const [port, at] = [await free(), await free()];
        const said: string[] = [];
        const standing = standBefore({ place: { protocol: "http:", host: "127.0.0.1", port }, port: at, host: "127.0.0.1", maze: null, say: (line) => said.push(line) });
        closes.push(() => standing.close());
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect([await knock(at), standing.address()]).toEqual(["ECONNREFUSED", null]);

        const first = await website((_said, socket) => socket.end(OK), port);
        await inTime(async () => expect(await knock(at)).toBe("open"));
        expect(await say(at, `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).toContain("ok");
        await first.stop();
        // Whoever comes first finds out. They are kept waiting for a moment, for a website that only starts anew is there again by then. Everybody after them finds nobody.
        const since = Date.now();
        const waited = say(at, `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`);
        await inTime(async () => expect(await knock(at)).toBe("ECONNREFUSED"));
        expect(Date.now() - since).toBeLessThan(1_000);
        // Nobody has said anything to them in the end, as nobody would have without what stands in front.
        expect(await waited).toBe("");

        await website((_said, socket) => socket.end(OK), port);
        await inTime(async () => expect(await knock(at)).toBe("open"));
        expect(await say(at, `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).toContain("ok");
        const place = `http://127.0.0.1:${port}`;
        expect(said).toEqual([
            `Your website answers at ${place}, and Cantic Maze stands in front of it at port ${at}.`,
            `Your website cannot be reached at ${place} any more: nobody listens there. Cantic Maze goes on as soon as it can.`,
            `Your website answers at ${place}, and Cantic Maze stands in front of it at port ${at}.`,
        ]);
    });

    it("says after a while why it cannot be reached", async () => {
        const said: string[] = [];
        const standing = standBefore({ place: { protocol: "http:", host: "no-such-name.invalid", port: 3000 }, port: 0, maze: null, say: (line) => said.push(line) });
        closes.push(() => standing.close());
        await vi.waitFor(() => expect(said).toHaveLength(1), { timeout: 8_000 });
        expect(said[0]).toMatch(/^Your website cannot be reached at http:\/\/no-such-name\.invalid:3000: (?:there is no such name|the name cannot be looked up just now)\. Until it can, nobody is let in here either\.$/);
    }, 10_000);

    it("is told where its address leads back to the server in front of it: every request would go round for ever", async () => {
        const at = await free();
        // Something else in front of it that hands everything on to it, as a web server does.
        const round = await website(() => undefined);
        await round.stop();
        const web = net.createServer((socket) => {
            const on = net.connect(at, "127.0.0.1");
            socket.pipe(on).pipe(socket);
            [socket, on].forEach((one) => one.on("error", () => undefined));
        });
        await new Promise<void>((resolve) => web.listen(0, "127.0.0.1", resolve));
        closes.push(() => new Promise((resolve) => web.close(resolve)));
        const said: string[] = [];
        const standing = standBefore({ place: { protocol: "http:", host: "127.0.0.1", port: (web.address() as AddressInfo).port }, port: at, host: "127.0.0.1", maze: null, say: (line) => said.push(line) });
        closes.push(() => standing.close());
        await inTime(() => expect(said).toHaveLength(2));
        expect(said[1]).toMatch(/ leads back to Cantic Maze itself, so it is not where your website listens\./);
        await inTime(async () => expect(await knock(at)).toBe("ECONNREFUSED"));
    });

    it("may listen at a file in the place of a port", async () => {
        const file = `${await import("node:os").then((os) => os.tmpdir())}/maze-${process.pid}.sock`;
        const server = http.createServer((req, res) => res.end(`${req.headers.host} ${req.url}`));
        await new Promise<void>((resolve) => server.listen(file, resolve));
        closes.push(() => new Promise((resolve) => server.close(resolve)));
        const { at } = await stands(0, { place: placeFrom(`unix:${file}`) as NonNullable<ReturnType<typeof placeFrom>> });
        expect(await say(at, `GET /a HTTP/1.1\r\nHost: shop.example.com\r\n${CLOSE}`)).toContain("shop.example.com /a");
    });
});

describe("a website that moves to another place, as somebody has written it down (moved.ts)", () => {
    /** A website that says which one it is, and by what name it was asked. */
    const version = async (name: string, port = 0) => {
        const its = await website((said, socket) => {
            const text = `${name} for ${/host: (\S+)/i.exec(said)?.[1] ?? ""}`;
            socket.end(`HTTP/1.1 200 OK\r\nContent-Length: ${text.length}\r\n\r\n${text}`);
        }, port);
        return { ...its, place: { protocol: "http:", host: "127.0.0.1", port: its.port } as Place };
    };
    const free = async () => {
        const its = await version("");
        await its.stop();
        return its.port;
    };
    const get = async (at: number, host = "shop.com") => /\r\n\r\n(.*)$/.exec(await say(at, `GET / HTTP/1.1\r\nHost: ${host}\r\n${CLOSE}`))?.[1] ?? "nothing";
    /** What stands in front of the first of them. places is where it is to be looked for from now on, and went where it was found, one after another. */
    const before = async (first: Place, more: Partial<StandOptions> = {}) => {
        const its = { places: [first], went: [] as string[] };
        const went = (place: Place) => void (placeSaid(place) !== its.went.at(-1) && its.went.push(placeSaid(place)));
        const { at, said, standing } = await stands(first.port, { moves: { to: async () => its.places, went }, behind: "nginx", ...more });
        return { its, at, said, standing };
    };
    /** Somebody comes every few milliseconds until this is over, and all of them are to be answered. between does something while none of them is there. */
    const allTheWhile = async (at: number, does: (between: (what: () => Promise<unknown>) => Promise<unknown>) => Promise<unknown>) => {
        let isOver = false;
        let next = async (): Promise<unknown> => undefined;
        const answers: string[] = [];
        const coming = (async () => {
            while (!isOver) {
                answers.push(await get(at));
                await new Promise((resolve) => setTimeout(resolve, 5));
                await next();
            }
        })();
        await does((what) => new Promise((resolve, reject) => (next = () => ((next = async () => undefined), what().then(resolve, reject)))));
        isOver = true;
        await coming;
        return [...new Set(answers)];
    };

    it("is found there from then on, and back again, with nobody turned away", async () => {
        const [one, two] = [await version("one"), await version("two")];
        const { its, at, said } = await before(one.place);
        const answers = await allTheWhile(at, async () => {
            its.places = [two.place];
            await inTime(async () => expect(await get(at)).toBe("two for shop.com"));
            await one.stop();
            await new Promise((resolve) => setTimeout(resolve, 200));
            const again = await version("one", one.port);
            its.places = [again.place];
            await inTime(async () => expect(await get(at)).toBe("one for shop.com"));
        });
        expect(answers).toEqual(["one for shop.com", "two for shop.com"]);
        expect(its.went).toEqual([one, two, one].map(({ place }) => placeSaid(place)));
        expect(said.slice(1)).toEqual([two, one].map(({ place }) => `Your website listens at ${placeSaid(place)} by now, as nginx has it in its settings. Cantic Maze goes along.`));
    });

    it("stays where it is until somebody listens at the other place", async () => {
        const [one, port] = [await version("one"), await free()];
        const { its, at } = await before(one.place);
        its.places = [{ ...one.place, port }];
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        expect([await get(at), its.went]).toEqual(["one for shop.com", [placeSaid(one.place)]]);
        await version("two", port);
        await inTime(async () => expect(await get(at)).toBe("two for shop.com"));
    });

    it("is looked for much more often once another place is written down, for the old version is ended soon after that", async () => {
        const [one, two] = [await version("one"), await version("two")];
        let looks = 0;
        const its = { places: [one.place] };
        const { at } = await stands(one.port, { moves: { to: async () => (looks++, its.places), went: () => undefined }, behind: "nginx" });
        /** How long it takes until it was looked so many times more. */
        const takes = async (more: number) => {
            const [began, before] = [performance.now(), looks];
            await vi.waitFor(() => expect(looks).toBeGreaterThanOrEqual(before + more), { timeout: 10_000, interval: 5 });
            return performance.now() - began;
        };
        expect(await takes(3), "nobody has written anything").toBeGreaterThan(450);
        // Its web server has not read that yet, and nobody knows when it will.
        its.places = [one.place, two.place];
        await takes(1);
        expect(await takes(12)).toBeLessThan(2_500);
        expect(await takes(2), "and a little less often the longer that is ago").toBeGreaterThan(450);
        expect(await get(at)).toBe("one for shop.com");
        its.places = [two.place];
        const began = performance.now();
        await vi.waitFor(async () => expect(await get(at)).toBe("two for shop.com"), { timeout: 5_000, interval: 5 });
        expect(performance.now() - began).toBeLessThan(900);
    }, 20_000);

    it("has everybody whom Apache lets in by its new settings, from the very first on: the old version may be ended right then", async () => {
        const [one, two] = [await version("one"), await version("two")];
        const { its, at } = await before(one.place, { behind: "Apache" });
        for (const [from, to, old, next] of [[one, two, "one", "two"], [two, one, "two", "one"], [one, two, "one", "two"]] as const) {
            its.places = [from.place, to.place];
            await new Promise((resolve) => setTimeout(resolve, 330));
            expect(await get(at)).toBe(`${old} for shop.com`);
            its.places = [to.place];
            expect(await get(at)).toBe(`${next} for shop.com`);
        }
    });

    it("keeps nobody waiting who comes while nobody can say where it is", async () => {
        const [one, two] = [await version("one"), await version("two")];
        let says = async () => [one.place, two.place];
        const { at } = await stands(one.port, { moves: { to: () => says(), went: () => undefined }, behind: "Apache" });
        await new Promise((resolve) => setTimeout(resolve, 330));
        says = () => new Promise(() => undefined);
        const began = performance.now();
        expect(await get(at)).toBe("one for shop.com");
        expect(performance.now() - began).toBeLessThan(1_500);
    });

    it("is at the other place at once where the first is gone, though its web server has not heard of that yet", async () => {
        const [one, two] = [await version("one"), await version("two")];
        const { its, at, said } = await before(one.place);
        its.places = [one.place, two.place];
        await new Promise((resolve) => setTimeout(resolve, 1_200));
        expect(await get(at)).toBe("one for shop.com");
        expect(await allTheWhile(at, async (between) => {
            await new Promise((resolve) => setTimeout(resolve, 100));
            // Whoever it was just answering would get nothing more from it, wherever it is by then.
            await between(() => one.stop());
            await inTime(() => expect(its.went).toHaveLength(2));
        })).toEqual(["one for shop.com", "two for shop.com"]);
        expect(said.join("\n")).not.toContain("any more");
        // As long as nobody has read the new settings, the first is the right one.
        await version("one again", one.port);
        await inTime(async () => expect(await get(at)).toBe("one again for shop.com"));
    });

    it("is looked for at both places from the start on where nobody knows which is the right one", async () => {
        const [one, port] = [await version("one"), await free()];
        const nobody = { ...one.place, port };
        const { its, at, said } = await before(one.place, { moves: undefined });
        expect([await get(at), its.went]).toEqual(["one for shop.com", []]);
        for (const [first, places] of [[one.place, [nobody, one.place]], [nobody, [nobody, one.place]], [nobody, [one.place, nobody]]] as const) {
            const went: string[] = [];
            const { at, said } = await stands(first.port, { moves: { to: async () => [...places], went: (place) => void went.push(placeSaid(place)) }, behind: "nginx" });
            expect([await get(at), went]).toEqual(["one for shop.com", [placeSaid(one.place)]]);
            expect(said.some((line) => line.startsWith("Your website listens at"))).toBe(first !== one.place);
        }
        expect(said.join("\n")).not.toContain("goes along");
    });

    it("has nobody in front of it while it is nowhere, and is waited for where it should be", async () => {
        const [one, port] = [await version("one"), await free()];
        const { its, at, standing } = await before(one.place, { port: await free() });
        its.places = [{ ...one.place, port }];
        await one.stop();
        await get(at).catch(() => "");
        await inTime(() => expect(standing.address()).toBeNull());
        // Something else may listen at the old place by now.
        await version("somebody else", one.port);
        await new Promise((resolve) => setTimeout(resolve, 500));
        expect(standing.address()).toBeNull();
        await version("two", port);
        await inTime(async () => expect(await get(at)).toBe("two for shop.com"));
    });

    it("is told by its owner's log where it is waited for", async () => {
        const [first, second] = [await free(), await free()];
        const said: string[] = [];
        const place = (port: number): Place => ({ protocol: "http:", host: "127.0.0.1", port });
        const standing = standBefore({ place: place(first), moves: { to: async () => [place(second)], went: () => undefined }, port: 0, host: "127.0.0.1", maze: null, say: (line) => said.push(line) });
        closes.push(() => standing.close());
        await vi.waitFor(() => expect(said).toEqual([`Your website cannot be reached at http://127.0.0.1:${second}: nobody listens there. Until it can, nobody is let in here either.`]), { timeout: 8_000 });
    }, 10_000);

    it("hears itself called by the place where it is, where its web server calls it so", async () => {
        const [one, two] = [await version("one"), await version("two")];
        const { its, at } = await before(one.place, { called: `127.0.0.1:${one.port}` });
        const byPlace = `127.0.0.1:${at}`;
        expect([await get(at, byPlace), await get(at)]).toEqual([`one for 127.0.0.1:${one.port}`, "one for shop.com"]);
        its.places = [two.place];
        await inTime(async () => expect(await get(at, byPlace)).toBe(`two for 127.0.0.1:${two.port}`));
        // A name that its owner has given it stays.
        const other = await before(one.place, { called: "app.internal" });
        other.its.places = [two.place];
        await inTime(async () => expect(await get(other.at, `127.0.0.1:${other.at}`)).toBe("two for app.internal"));
    });

    it("ends what it has begun where that began", async () => {
        const parts: (() => void)[] = [];
        const one = await website((_said, socket) => (socket.write("HTTP/1.1 200 OK\r\nContent-Length: 6\r\n\r\none"), parts.push(() => socket.end("one"))));
        const two = await version("two");
        const place: Place = { protocol: "http:", host: "127.0.0.1", port: one.port };
        const { its, at } = await before(place);
        const slow = say(at, `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`);
        await inTime(() => expect(parts).toHaveLength(1));
        its.places = [two.place];
        await inTime(() => expect(its.went).toHaveLength(2));
        expect(await get(at)).toBe("two for shop.com");
        parts[0]();
        expect(await slow).toMatch(/oneone$/);
    });

    it("stays where it is where nobody can say more", async () => {
        const one = await version("one");
        const { at } = await stands(one.port, { moves: { to: () => Promise.reject(new Error("no such file")), went: () => undefined } });
        expect(await allTheWhile(at, () => new Promise((resolve) => setTimeout(resolve, 1_200)))).toEqual(["one for shop.com"]);
    });

    it("is never this very server: every request would go round for ever", async () => {
        const one = await version("one");
        const { its, at, said, standing } = await before(one.place);
        // Something in between that hands everything on to it.
        const web = net.createServer((socket) => {
            const on = net.connect(at, "127.0.0.1");
            socket.pipe(on).pipe(socket);
            [socket, on].forEach((end) => end.on("error", () => undefined));
        });
        await new Promise<void>((resolve) => web.listen(0, "127.0.0.1", resolve));
        closes.push(() => new Promise((resolve) => web.close(resolve)));
        its.places = [{ ...one.place, port: (web.address() as AddressInfo).port }];
        await inTime(() => expect(standing.address()).toBeNull());
        expect(said.at(-1)).toContain("leads back to Cantic Maze itself");
    });
});

describe("with the website's own web server in front, on a Linux server (server.ts)", () => {
    const OK = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok";
    const folder = () => {
        const made = fs.mkdtempSync(path.join(os.tmpdir(), "maze-sign-"));
        closes.push(() => fs.rmSync(made, { recursive: true, force: true }));
        return made;
    };

    it("a sign is there for as long as somebody is let in, and goes first", async () => {
        const sign = path.join(folder(), "here");
        const site = await website((_said, socket) => socket.end(OK));
        const { at, standing } = await stands(site.port, { sign });
        expect(fs.existsSync(sign)).toBe(true);
        await site.stop();
        // The first one to come finds out that the website is gone.
        await say(at, `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`).catch(() => "");
        await inTime(() => expect(fs.existsSync(sign)).toBe(false));
        await website((_said, socket) => socket.end(OK), site.port);
        await inTime(() => expect(fs.existsSync(sign)).toBe(true));

        const over = standing.close();
        expect(fs.existsSync(sign), "from here on nobody is sent here").toBe(false);
        expect(await say(standing.address()?.port ?? at, `POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 2\r\n${CLOSE}hi`), "whoever saw it a moment ago is on their way").toContain("ok");
        await over;
        await expect(say(at, `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).rejects.toThrow("ECONNREFUSED");
    });

    it("whoever comes at the very moment in which it ends is answered, or finds nobody there, and is never thrown out in the middle of what they say", async () => {
        const site = await website((_said, socket) => socket.end(OK));
        const { at, standing } = await stands(site.port);
        let atTheDoor = 0;
        const form = () =>
            say(at, `POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 2\r\n${CLOSE}hi`, undefined, () => atTheDoor++).then(
                (said) => (said.includes("ok") ? "answered" : `lost with "${said}"`),
                (error: Error) => (error.message.includes("ECONNREFUSED") ? "sent on" : `lost with ${error.message}`)
            );
        const came = Array.from({ length: 60 }, form);
        // On Linux whoever asks for a connection on the same machine is at the door at once. macOS takes them there later, with much to do by a tenth of a second, and nobody can see them coming.
        if (process.platform !== "linux") {
            await vi.waitFor(() => expect(atTheDoor).toBe(60), { timeout: 5_000, interval: 1 });
        }
        const over = standing.close();
        const how = await Promise.all(came);
        expect(how.filter((one) => one.startsWith("lost"))).toEqual([]);
        expect(how.filter((one) => one === "answered").length, "they were there before it was closed").toBeGreaterThan(30);
        await over;
    });

    it("one that cannot be put up is no reason to let nobody in", async () => {
        const site = await website((_said, socket) => socket.end(OK));
        const { at } = await stands(site.port, { sign: path.join(folder(), "no-such-folder", "here") });
        expect(await say(at, `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).toContain("ok");
    });

    it("says a word at an address of its own to whoever put it there, and the website hears nothing of that", async () => {
        const site = await website((_said, socket) => socket.end(OK));
        const { at } = await stands(site.port, { here: "a-word" });
        const said = await say(at, `GET ${hereAt("a-word")} HTTP/1.1\r\nHost: x\r\n${CLOSE}`);
        expect([said.split("\r\n")[0], /\r\na-word(?:\r\n|$)/.test(said), site.heard]).toEqual(["HTTP/1.1 200 OK", true, []]);
        // And where it sends the website's visitors, or will by the last word on it.
        expect(said).toContain(`\r\nx-maze-sends-to: http://127.0.0.1:${site.port}\r\n`);
        const [socket, moved] = [{ protocol: "http:", host: "localhost", port: 80, socketPath: "/run/a shop.sock" } as const, { protocol: "http:", host: "127.0.0.1", port: site.port } as const];
        const { at: moving } = await stands(site.port, { here: "a-word", moves: { to: async () => [moved, socket], went: () => undefined } });
        expect(await say(moving, `GET ${hereAt("a-word")} HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).toContain("\r\nx-maze-sends-to: unix:/run/a%20shop.sock\r\n");
        await say(at, `GET ${hereAt("another")} HTTP/1.1\r\nHost: x\r\n${CLOSE}`);
        expect(site.heard).toHaveLength(1);
        // Without a word there is no such address.
        const { at: other } = await stands(site.port);
        await say(other, `GET ${hereAt("")} HTTP/1.1\r\nHost: x\r\n${CLOSE}`);
        expect(site.heard).toHaveLength(2);
    });

    it("the website hears the name that it has heard until now, where Apache calls it by the place where it asks", async () => {
        const site = await website((_said, socket) => socket.end(OK));
        const { at } = await stands(site.port, { called: "localhost:3000" });
        for (const name of [`127.0.0.1:${at}`, "shop.example.com", "127.0.0.1:1"]) {
            await say(at, `GET / HTTP/1.1\r\nHost: ${name}\r\n${CLOSE}`);
        }
        expect(site.heard.map((one) => /Host: (.*)\r/.exec(one)?.[1])).toEqual(["localhost:3000", "shop.example.com", "127.0.0.1:1"]);
    });
});

describe("a connection that goes on as a wire", () => {
    const SHAKE = (more = "") => `GET /cable HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n${more}\r\n`;

    it("is one from the visitor to the website, with nobody in between who reads along", async () => {
        const site = await website((said, socket) => {
            socket.write("HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=\r\n\r\nfirst");
            socket.removeAllListeners("data");
            socket.on("data", (bytes) => socket.write(`echo ${bytes.toString()}`));
            expect(said).toBe(SHAKE("Origin: https://shop.example.com\r\n"));
        });
        const { at } = await stands(site.port);
        const said = await say(at, [SHAKE("Origin: https://shop.example.com\r\n"), 60, "one", 60, "two"], (heard) => heard.includes("echo two"));
        expect(said).toBe("HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=\r\n\r\nfirstecho oneecho two");
        // What is sent along with the question itself is not lost either.
        expect(await say(at, `${SHAKE("Origin: https://shop.example.com\r\n")}at once`, (heard) => heard.includes("at once"))).toContain("firstecho at once");
    });

    it("ends on both sides when one of them ends it", async () => {
        const ended: string[] = [];
        const site = await website((said, socket) => {
            socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n");
            socket.on("close", () => ended.push("website"));
            if (said.includes("X-Short")) {
                socket.end();
            }
        });
        const { at } = await stands(site.port);
        await say(at, SHAKE(), (heard) => heard.includes("101"));
        await inTime(() => expect(ended).toEqual(["website"]));
        // It resolves as the connection ends.
        expect(await say(at, SHAKE("X-Short: yes\r\n"))).toContain("101");
    });

    it("is answered like any other request where the website wants none, and so is what only looks like one", async () => {
        const site = await website((said, socket) => socket.end(said.includes("Sec-WebSocket-Key") ? "HTTP/1.1 426 Upgrade Required\r\nUpgrade: websocket\r\nContent-Length: 2\r\n\r\nno" : "HTTP/1.1 200 OK\r\nContent-Length: 4\r\n\r\npage"));
        const { at } = await stands(site.port);
        expect(await say(at, SHAKE())).toBe("HTTP/1.1 426 Upgrade Required\r\nUpgrade: websocket\r\nContent-Length: 2\r\nConnection: close\r\n\r\nno");
        // What curl says of itself where it could do a newer version, and what somebody writes who hopes to be taken for something else.
        for (const word of ["h2c", "websocket", "x"]) {
            expect(await say(at, `GET / HTTP/1.1\r\nHost: x\r\nConnection: Upgrade, close\r\nUpgrade: ${word}\r\n\r\n`), word).toContain("page");
        }
        expect(site.heard.slice(1).join("")).not.toContain("pgrade");
    });
});

describe("with the plugin in between", () => {
    const TRICK = "/search?id=1%27%20OR%20%271%27=%271";
    const [HUNTER, PERSON] = ["User-Agent: python-requests/2.32\r\nX-Forwarded-For: 203.0.113.9\r\n", "User-Agent: Mozilla/5.0 (Macintosh) Chrome/143 Safari/537.36\r\nX-Forwarded-For: 198.51.100.7\r\nSec-Fetch-Site: same-origin\r\nSec-Fetch-Mode: navigate\r\nSec-Fetch-Dest: document\r\n"];
    const SHAKE = "Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n";
    /** A shop with a page that says who is signed in, and a live connection that only they get. */
    async function shop() {
        const site = await website((said, socket) => {
            const [, address = ""] = /^\w+ (\S+)/.exec(said) ?? [];
            const who = /cookie: session=staff/i.test(said) ? "staff" : "nobody";
            if (address.startsWith("/live") && who === "staff" && /upgrade: websocket/i.test(said)) {
                socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\nlive");
                return;
            }
            const [status, body] = address === "/account" || address.startsWith("/search") ? ["200 OK", `for ${who}`] : address.startsWith("/live") ? ["403 Forbidden", "sign in"] : ["404 Not Found", "nothing here"];
            socket.write(`HTTP/1.1 ${status}\r\nX-Runtime: 0.01\r\ncontent-type: text/plain\r\nContent-Length: ${body.length}\r\n\r\n${body}`);
        });
        const maze = fakeMaze();
        maze.packResponse = () => Response.json(pack());
        const its = await stands(site.port, { maze: { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, warn: () => undefined } });
        await say(its.at, `GET / HTTP/1.1\r\nHost: shop\r\n${PERSON}${CLOSE}`);
        const ask = (address: string, who: string, more = "") => say(its.at, `GET ${address} HTTP/1.1\r\nHost: shop\r\n${who}Cookie: session=staff\r\n${more === "" ? CLOSE : `${more}\r\n`}`, (heard) => heard.includes("\r\n\r\nlive"));
        return { ...its, site, maze, ask };
    }

    it("whoever hunts is shut out of a website in any language, and sees it as a stranger does, to the letter", async () => {
        const { at, ask, site } = await shop();
        expect(await ask("/account", HUNTER)).toMatch(/\r\n\r\nfor staff$/);
        await ask(TRICK, HUNTER);
        expect(site.heard.filter((one) => one.includes("OR%20")), "the trick itself never got there").toEqual([]);
        const [held, stranger] = [await ask("/account", HUNTER), await say(at, `GET /account HTTP/1.1\r\nHost: shop\r\n${PERSON}${CLOSE}`)];
        expect(stranger).toBe("HTTP/1.1 200 OK\r\nX-Runtime: 0.01\r\ncontent-type: text/plain\r\nContent-Length: 10\r\nConnection: close\r\n\r\nfor nobody");
        // But for the mark that it is known again by.
        expect(held.replace(/set-cookie: [^\r]*\r\n/i, "")).toBe(stranger);
        for (let page = 0; page < 30; page++) {
            expect(await ask(`/account`, PERSON)).toMatch(/for staff$/);
        }
    });

    it("whoever is shut out does not get in by asking for a page as if it were a live connection", async () => {
        const { ask, site } = await shop();
        expect(await ask("/live", PERSON, SHAKE), "whoever may has it").toMatch(/^HTTP\/1\.1 101 [^]*live$/);
        expect(await ask("/live", HUNTER, SHAKE)).toMatch(/^HTTP\/1\.1 101 /);
        await ask(TRICK, HUNTER);
        for (const [address, more, says] of [
            ["/account", SHAKE, /for nobody$/],
            ["/live", SHAKE, /^HTTP\/1\.1 403 Forbidden[^]*sign in$/],
            ["/account", "Connection: Upgrade, close\r\nUpgrade: h2c\r\n", /for nobody$/],
            ["/account", "Connection: Upgrade, close\r\nUpgrade: x\r\nSec-WebSocket-Key: x\r\n", /for nobody$/],
        ] as [string, string, RegExp][]) {
            expect(await ask(address, HUNTER, more), `${address} ${more}`).toMatch(says);
        }
        // The first word of somebody who starts with a trick is looked at in the same way.
        const before = site.heard.length;
        await ask(TRICK, HUNTER.replace("203.0.113.9", "203.0.113.77"), SHAKE);
        expect(site.heard.slice(before).filter((one) => one.includes("OR%20"))).toEqual([]);
    });

    it("the website's own answers that hand out what they should not are kept back from a tool", async () => {
        const people = JSON.stringify(Array.from({ length: 5 }, (_one, id) => ({ id, name: `Ana ${id}`, email: `ana${id}@mail.example`, phone: "+34 600 000 000" })));
        const site = await website((_said, socket) => socket.write(`HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${people.length}\r\n\r\n${people}`));
        const maze = fakeMaze();
        maze.packResponse = () => Response.json({ ...pack(), doors: { open: [], shut: ["/api/customers"], leaky: [], guarded: [], callers: [] } });
        const { at } = await stands(site.port, { maze: { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, warn: () => undefined } });
        await say(at, `GET / HTTP/1.1\r\nHost: shop\r\n${PERSON}${CLOSE}`);
        const said = await say(at, `GET /api/customers HTTP/1.1\r\nHost: shop\r\n${HUNTER}${CLOSE}`);
        expect(said).not.toContain("ana1@");
    });
});

describe("whatever somebody sends", () => {
    const OK = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok";
    const thrown: unknown[] = [];
    const note = (error: unknown) => void thrown.push(error);
    const calmly = async (play: () => Promise<void>) => {
        thrown.length = 0;
        const [theirs] = [process.listeners("uncaughtException")];
        process.removeAllListeners("uncaughtException");
        process.on("uncaughtException", note);
        try {
            await play();
            await new Promise((resolve) => setTimeout(resolve, 50));
        } finally {
            process.removeListener("uncaughtException", note);
            theirs.forEach((one) => process.on("uncaughtException", one));
        }
        expect(thrown).toEqual([]);
    };

    it("is that request's alone: what is to come after the last piece, where there are no pieces", async () => {
        await calmly(async () => {
            const site = await website((_said, socket) => socket.write(OK));
            const { at } = await stands(site.port);
            expect(await say(at, `GET / HTTP/1.1\r\nHost: x\r\nTrailer: X-Sum\r\n${CLOSE}`)).toContain("ok");
            expect(await say(at, `POST / HTTP/1.1\r\nHost: x\r\nTrailer: X-Sum\r\nContent-Length: 1\r\n${CLOSE}a`)).toContain("ok");
            expect(site.heard.join("")).not.toContain("Trailer");
        });
    });

    it("may name a file in any letters, on its way in and out, whichever comes first", async () => {
        // As bytes: a name in French, in Turkish and in Russian, the way servers write them that do not know better.
        const names = ["caf\u00e9.pdf", "sipari\u015f.pdf", "\u043e\u0442\u0447\u0451\u0442.pdf"].flatMap((name) => [Buffer.from(name, "utf8").toString("latin1"), ...(name === "caf\u00e9.pdf" ? [name] : [])]);
        await calmly(async () => {
            for (const name of names) {
                const disposition = `Content-Disposition: attachment; filename="${name}"\r\n`;
                for (const lines of [`Content-Length: 2\r\n${disposition}`, `${disposition}Content-Length: 2\r\n`]) {
                    const site = await website((_said, socket) => socket.end(Buffer.from(`HTTP/1.1 200 OK\r\nServer: x\r\n${lines}ETag: "a"\r\n\r\nok`, "latin1")));
                    const { at } = await stands(site.port);
                    const heard = await say(at, `POST /up HTTP/1.1\r\nHost: x\r\n${lines}A: b\r\n${CLOSE}ok`);
                    expect(heard, name).toBe(`HTTP/1.1 200 OK\r\nServer: x\r\n${disposition}Content-Length: 2\r\nETag: "a"\r\nConnection: close\r\n\r\nok`);
                    expect(site.heard[0], name).toContain(disposition);
                }
            }
            // Where the name is plain, all of it stays in its order.
            const plain = 'Content-Length: 2\r\nContent-Disposition: attachment; filename="a.pdf"\r\n';
            const { at } = await stands((await website((_said, socket) => socket.end(`HTTP/1.1 200 OK\r\n${plain}\r\nok`))).port);
            expect(await say(at, `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).toContain(plain);
        });
    });

    it("may want a wire before the answer to its first question is there: it has that answer, and then it is over", async () => {
        await calmly(async () => {
            const site = await website((_said, socket) => setTimeout(() => socket.write(OK), 100));
            const { at } = await stands(site.port);
            const said = await say(at, "GET / HTTP/1.1\r\nHost: x\r\n\r\nGET /live HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: x\r\n\r\n");
            expect(said.split("ok")).toHaveLength(2);
            expect(site.heard).toHaveLength(1);
        });
    });

    it("may be put together by lot from everything that is odd: this server goes on, and so does everybody else", async () => {
        // The same lot each time.
        let seed = 20261225;
        const lot = (below: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % below);
        const one = <T>(of: T[]): T => of[lot(of.length)];
        const HEADERS = [
            "Trailer: X", "TE: trailers", "Transfer-Encoding: chunked", "Transfer-Encoding: gzip, chunked", "Transfer-Encoding: identity", "Content-Length: 0", "Content-Length: 3", "Content-Length: 5", "Connection: close", "Connection: keep-alive, X", "Connection: Upgrade", "Upgrade: websocket", "Upgrade: h2c", "Upgrade:",
            "Sec-WebSocket-Key: x", "Sec-WebSocket-Version: 13", "Expect: 100-continue", "Expect: x", "Host: x", "Host: ", "Host: a b", "Cookie: a=\xff", "Cookie: session=1", "X-Forwarded-For: 203.0.113.9, x", "X-Forwarded-For:", "Content-Disposition: x; filename=\xc5\x9f", "Content-Type: multipart/form-data; boundary=x", "Content-Type: application/json",
            "Content-Encoding: gzip", "Content-Encoding: br", "Range: bytes=0-1", "If-None-Match: *", "Keep-Alive: x", "Proxy-Connection: x", "HTTP2-Settings: x", "x-decoy-inner: x", "x-maze-self: x", "X-Maze-Ticket: x", ":method: GET", "A:", `B: ${"b".repeat(3000)}`, "Date: x", "Accept-Encoding: br;q=x",
        ];
        const ADDRESSES = ["/", "/a?b=c", "*", "//", "/%", "/%ff", "http://x/y", "http://", "/?__proto__=1", `/${"a/".repeat(500)}`, "/.well-known/cantic-decoy-check-key", "/robots.txt", "/a;b=c", "/\u007f"];
        const ANSWERS = [OK, "HTTP/1.1 204 No Content\r\n\r\n", "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nTrailer: X\r\n\r\n2\r\nok\r\n0\r\nX: y\r\n\r\n", "HTTP/1.0 200 OK\r\n\r\nok", "HTTP/1.1 101 Switching Protocols\r\nUpgrade: x\r\nConnection: Upgrade\r\n\r\n", "HTTP/1.1 103 Early Hints\r\nLink: x\r\n\r\nHTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok", "HTTP/1.1 304 Not Modified\r\nContent-Length: 9\r\n\r\n", "no HTTP at all\r\n\r\n", "", "HTTP/1.1 200 OK\r\nContent-Length: 9\r\n\r\nok", "HTTP/1.1 999 \xff\r\nContent-Length: 0\r\n\r\n", "HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok"];
        await calmly(async () => {
            const site = await website((said, socket) => (/^GET \/calm /.test(said) ? socket.write(OK) : socket.end(Buffer.from(one(ANSWERS), "latin1"))));
            const maze = fakeMaze();
            const { at } = await stands(site.port, { maze: { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, warn: () => undefined } });
            const odd = () => {
                const request = () => `${one(["GET", "POST", "HEAD", "PUT", "DELETE", "OPTIONS", "PATCH", "CONNECT", "TRACE", "PROPFIND"])} ${one(ADDRESSES)} HTTP/1.${one([1, 1, 1, 0])}\r\n${Array.from({ length: lot(7) }, () => `${one(HEADERS)}\r\n`).join("")}\r\n${one(["", "", "abc", "3\r\nabc\r\n0\r\n\r\n", "3\r\nabc\r\n0\r\nX: y\r\n\r\n"])}`;
                return request() + (lot(4) === 0 ? request() : "");
            };
            const send = (text: string) =>
                new Promise<void>((resolve) => {
                    const socket = net.connect(at, "127.0.0.1", () => socket.write(text, "latin1"));
                    socket.on("error", () => resolve()).on("close", () => resolve()).resume();
                    setTimeout(() => (socket.destroy(), resolve()), 20 + lot(60));
                });
            for (let round = 0; round < 40; round++) {
                await Promise.all(Array.from({ length: 40 }, () => send(odd())));
                expect(await say(at, `GET /calm HTTP/1.1\r\nHost: x\r\nUser-Agent: Mozilla/5.0 (Macintosh) Chrome/143 Safari/537.36\r\nX-Forwarded-For: 198.51.100.${1 + round}\r\nSec-Fetch-Site: same-origin\r\nSec-Fetch-Mode: navigate\r\n${CLOSE}`), `round ${round}`).toMatch(/ok$/);
            }
        });
    }, 60_000);
});

describe("an answer that comes before all of the question is there", () => {
    const LARGE = 6 * 1024 * 1024;
    /** Sends something large, and says what was answered to it, or how the connection ended without that. */
    const upload = (port: number, connection: string) =>
        new Promise<string>((resolve) => {
            const socket = net.connect(port, "127.0.0.1");
            let [heard, left] = ["", LARGE];
            const piece = Buffer.alloc(65_536, 97);
            const more = () => {
                while (left > 0 && !socket.destroyed && socket.write(piece)) {
                    left -= piece.length;
                }
                left -= left > 0 ? piece.length : 0;
            };
            socket.on("connect", () => (socket.write(`POST / HTTP/1.1\r\nHost: x\r\nContent-Length: ${LARGE}\r\nConnection: ${connection}\r\n\r\n`), more()));
            socket.on("drain", more);
            socket.on("data", (bytes) => (heard += bytes.toString()));
            socket.on("error", () => undefined).on("close", () => resolve(/^HTTP\/1\.1 (\d+)/.exec(heard)?.[1] ?? "nothing"));
            setTimeout(() => socket.destroy(), 1_500);
        });

    it("gets to whoever is still sending, whether the website hears them out or not", async () => {
        // It refuses at once, and goes on reading for a moment, as careful servers do.
        const site = await website((_said, socket) => (socket.end("HTTP/1.1 413 Too Large\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"), setTimeout(() => socket.destroy(), 1_000)));
        const { at } = await stands(site.port);
        const heard = await Promise.all(Array.from({ length: 8 }, (_one, nth) => upload(at, nth % 2 === 0 ? "close" : "keep-alive")));
        expect(heard).toEqual(Array(8).fill("413"));
    }, 15_000);

    it("does not end the question: a website that goes on listening hears all of it", async () => {
        const got: number[] = [];
        const site = http.createServer((req, res) => {
            let length = 0;
            req.on("data", (part: Buffer) => (length += part.length)).on("end", () => got.push(length)).on("error", () => got.push(-1));
            res.writeHead(202).end("taken in");
        });
        await new Promise<void>((resolve) => site.listen(0, "127.0.0.1", resolve));
        closes.push(() => (site.closeAllConnections(), new Promise((resolve) => site.close(resolve))));
        const { at } = await stands((site.address() as AddressInfo).port);
        expect(await Promise.all([upload(at, "close"), upload(at, "keep-alive")])).toEqual(["202", "202"]);
        expect(got.filter((one) => one > 0)).toEqual([LARGE, LARGE]);
    }, 15_000);

    const MUCH = Buffer.alloc(700_000, 97);
    /**
     * A website that takes its time with what it is sent, and answers before that or never. heard says how each went: how much of it there is until now, "all", or "cut" where it broke off.
     * It listens at a file: between two at a port the machine itself holds megabytes, and here next to nothing, so that the end is still with us when the one who sent it is done.
     */
    async function slow(isAnswered = true) {
        const heard: Record<string, number | "all" | "cut"> = {};
        const server = net.createServer((socket) => {
            let [name, claimed, length] = ["", 0, 0];
            socket.on("data", (bytes) => {
                if (claimed === 0) {
                    const said = bytes.toString("latin1");
                    [name, claimed, length] = [/^\w+ \/(\S*)/.exec(said)?.[1] ?? "", Number(/content-length: (\d+)/i.exec(said)?.[1] ?? 0), bytes.length - said.indexOf("\r\n\r\n") - 4];
                    if (claimed === 0 || isAnswered) {
                        socket.write("HTTP/1.1 202 Accepted\r\nContent-Length: 8\r\n\r\ntaken in");
                    }
                } else {
                    length += bytes.length;
                }
                if (claimed > 0) {
                    heard[name] = length === claimed ? "all" : length;
                    socket.pause();
                    setTimeout(() => socket.resume(), 10);
                }
            });
            socket.on("error", () => undefined).on("close", () => {
                if (typeof heard[name] === "number") {
                    heard[name] = "cut";
                }
            });
        });
        const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "slow-")), "s");
        await new Promise<void>((resolve) => server.listen(file, resolve));
        closes.push(() => new Promise((resolve) => server.close(resolve)));
        return { at: (await stands(0, { place: placeFrom(`unix:${file}`) as Place })).at, heard };
    }
    /** Sends something large. leaves is how they go once they have sent all of it, and have their answer where they wait for one. */
    const sends = (port: number, name: string, { connection = "keep-alive", more = "", what = MUCH, claims = MUCH.length, waits = true, leaves }: { connection?: string; more?: string; what?: Buffer; claims?: number; waits?: boolean; leaves?: (socket: net.Socket) => void }) =>
        new Promise<void>((resolve) => {
            let [isSent, isAnswered] = [false, !waits];
            const goes = () => isSent && isAnswered && leaves?.(socket);
            const socket = net.connect(port, "127.0.0.1", () => {
                socket.write(`POST /${name} HTTP/1.1\r\nHost: x\r\n${more}Content-Length: ${claims}\r\nConnection: ${connection}\r\n\r\n`);
                socket.write(what, () => ((isSent = true), goes()));
            });
            socket.on("data", () => ((isAnswered = true), goes()));
            socket.on("error", () => undefined).on("close", () => resolve());
        });
    const SIGNED_IN = "Authorization: Negotiate x\r\n";

    it("takes nothing of the question's end along: a website that reads slowly gets all of it, though whoever sent it has left", async () => {
        const { at, heard } = await slow();
        await Promise.all([
            sends(at, "asked-to-close", { connection: "close" }),
            sends(at, "signed-in", { connection: "close", more: SIGNED_IN }),
            sends(at, "leaves", { leaves: (socket) => socket.end() }),
            sends(at, "signed-in-and-leaves", { more: SIGNED_IN, leaves: (socket) => socket.end() }),
            sends(at, "is-gone", { leaves: (socket) => socket.destroy() }),
        ]);
        await vi.waitFor(() => expect(heard).toEqual({ "asked-to-close": "all", "signed-in": "all", leaves: "all", "signed-in-and-leaves": "all", "is-gone": "all" }), { timeout: 15_000 });
    }, 25_000);

    it("nor does whoever waits for none", async () => {
        const { at, heard } = await slow(false);
        await Promise.all([sends(at, "leaves", { waits: false, leaves: (socket) => socket.end() }), sends(at, "is-gone", { waits: false, leaves: (socket) => socket.destroy() })]);
        await vi.waitFor(() => expect(heard).toEqual({ leaves: "all", "is-gone": "all" }), { timeout: 15_000 });
    }, 25_000);

    it("and the website hears at once of whoever leaves in the middle", async () => {
        for (const isAnswered of [true, false]) {
            const { at, heard } = await slow(isAnswered);
            await sends(at, "half", { what: MUCH.subarray(0, 300_000), waits: isAnswered, leaves: (socket) => socket.destroy() });
            await vi.waitFor(() => expect(heard).toEqual({ half: "cut" }), { timeout: 2_000 });
        }
    }, 15_000);

    it("and nothing is held for a website that does not read on", async () => {
        const { at, heard } = await slow();
        const connections = vi.spyOn(http.Agent.prototype, "createConnection");
        const client = net.connect(at, "127.0.0.1");
        let upstream: net.Socket | undefined;
        try {
            // Let one byte through and get the website's early answer.
            await new Promise<void>((resolve, reject) => {
                client.once("error", reject).once("data", () => resolve());
                client.write("POST /stalled HTTP/1.1\r\nHost: x\r\nContent-Length: 2\r\n\r\na");
            });
            expect(heard.stalled).toBe(1);
            const socket = connections.mock.results.at(-1)?.value;
            if (!(socket instanceof net.Socket)) throw new Error("No connection to the website");
            upstream = socket;

            // Hold the last byte in Node. A paused reader alone can still accept an entire upload in the kernel's buffers.
            socket.cork();
            vi.spyOn(socket, "uncork").mockImplementation(() => {});
            vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
            client.end("b");
            await vi.waitFor(() => expect(socket.writableLength).toBeGreaterThan(0));
            await vi.advanceTimersByTimeAsync(6_000);
            expect(socket.destroyed).toBe(false);
            await vi.advanceTimersByTimeAsync(31_000);
            await vi.waitFor(() => expect(heard.stalled).toBe("cut"));
            expect(socket.destroyed).toBe(true);
        } finally {
            vi.useRealTimers();
            vi.restoreAllMocks();
            client.destroy();
            upstream?.destroy();
        }
    }, 15_000);

    it("nor is anything of theirs left at a website that hangs up on what it is sent: one that never ends a connection itself would have it for good", async () => {
        // A page first, and then something large on the same connection: to the website these are two, and the one of the page has nothing more to do.
        const sizes = Array.from({ length: 24 }, (_, nth) => 50_000 + nth * 10_000);
        const TOO_LARGE = "HTTP/1.1 413 Payload Too Large\r\nContent-Length: 0\r\n";
        for (const [how, says, after] of [
            ["says that it hangs up, and does", `${TOO_LARGE}Connection: close\r\n\r\n`, 0],
            ["has not said so, and does once its answer is there", `${TOO_LARGE}\r\n`, 50],
            ["hangs up once they have left", "", 0],
        ] as const) {
            const open = new Set<net.Socket>();
            const uploads: net.Socket[] = [];
            const server = net.createServer((socket) => {
                open.add(socket);
                socket.on("error", () => undefined).on("close", () => open.delete(socket));
                socket.on("data", (bytes) => {
                    if (!bytes.toString("latin1").startsWith("POST ")) {
                        socket.write("HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nhi");
                        return;
                    }
                    socket.pause();
                    uploads.push(socket);
                    if (says !== "") {
                        socket.write(says, () => void later(after).then(() => socket.destroy()));
                    }
                });
            });
            const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hangs-up-")), "s");
            await new Promise<void>((resolve) => server.listen(file, resolve));
            closes.push(() => new Promise((resolve) => (open.forEach((socket) => socket.destroy()), server.close(resolve))));
            const { at } = await stands(0, { place: placeFrom(`unix:${file}`) as Place });
            await Promise.all(
                sizes.map(
                    (size) =>
                        new Promise<void>((resolve) => {
                            const socket = net.connect(at, "127.0.0.1", () => socket.write("GET / HTTP/1.1\r\nHost: x\r\n\r\n"));
                            socket.on("error", () => undefined).on("close", () => resolve());
                            socket.once("data", () => {
                                socket.write(`POST /up HTTP/1.1\r\nHost: x\r\nContent-Length: ${size}\r\n\r\n`);
                                socket.write(MUCH.subarray(0, size), () => void later(200).then(() => socket.destroy()));
                            });
                        }),
                ),
            );
            expect(uploads).toHaveLength(sizes.length);
            await later(100);
            uploads.forEach((socket) => socket.destroy());
            await vi.waitFor(() => expect(open.size, how).toBe(0), { timeout: 5_000 });
        }
    }, 20_000);
});

describe("one visitor", () => {
    const OK_NOW = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok";

    it("who leaves takes nothing along: neither the port that everybody comes by, nor a connection to the website", async () => {
        let open = 0;
        const site = net.createServer((socket) => {
            open++;
            socket.on("error", () => undefined).on("close", () => open--);
            socket.on("data", (bytes) => (bytes.includes("/slow") ? setTimeout(() => socket.write(OK_NOW), 300) : socket.write(bytes.includes("/large") ? `HTTP/1.1 200 OK\r\nContent-Length: 4000000\r\n\r\n${"a".repeat(4_000_000)}` : OK_NOW)));
        });
        await new Promise<void>((resolve) => site.listen(0, "127.0.0.1", resolve));
        closes.push(() => new Promise((resolve) => site.close(resolve)));
        const { at, said } = await stands((site.address() as AddressInfo).port);
        for (const asks of [
            "GET / HTTP/1.1\r\nHost: x\r\n\r\nPOST / HTTP/1.1\r\nHost: x\r\nContent-Length: 900\r\n\r\nthe beginning",
            "GET /slow HTTP/1.1\r\nHost: x\r\n\r\nGET /large HTTP/1.1\r\nHost: x\r\n\r\nGET /large HTTP/1.1\r\nHost: x\r\n\r\n",
            "GET /large HTTP/1.1\r\nHost: x\r\n\r\n",
        ]) {
            await Promise.all(
                Array.from({ length: 30 }, (_one, nth) => new Promise<void>((resolve) => {
                    const socket = net.connect(at, "127.0.0.1", () => (socket.write(asks), setTimeout(() => (socket.resetAndDestroy(), resolve()), nth % 7)));
                    socket.on("error", () => undefined);
                })),
            );
            expect(await say(at, `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).toContain("ok");
        }
        expect(said).toHaveLength(1);
        await vi.waitFor(() => expect(open).toBe(0), { timeout: 5_000 });
    }, 15_000);

    it("who wants a wire and leaves before the website has answered is noticed", async () => {
        const site = await website(() => undefined);
        const { at } = await stands(site.port);
        const socket = net.connect(at, "127.0.0.1", () => socket.write("GET /live HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: a\r\n\r\n"));
        await inTime(() => expect(site.heard).toHaveLength(1));
        const count = () => new Promise((resolve) => site.server.getConnections((_error, open) => resolve(open)));
        expect(await count()).toBe(1);
        socket.end();
        await inTime(async () => expect(await count()).toBe(0));
    });

    it("who does not wait for an answer is answered in turn: the second question may go by what the first has changed", async () => {
        const order: string[] = [];
        const site = await website((said, socket) => {
            const [, what = ""] = /^(\w+)/.exec(said) ?? [];
            order.push(`${what} comes`);
            setTimeout(() => (order.push(`${what} is done`), socket.write(OK_NOW)), what === "DELETE" ? 80 : 0);
        });
        const { at } = await stands(site.port);
        await say(at, "DELETE /order/7 HTTP/1.1\r\nHost: x\r\n\r\nGET /orders HTTP/1.1\r\nHost: x\r\n\r\n", (heard) => heard.split("ok").length === 3);
        expect(order).toEqual(["DELETE comes", "DELETE is done", "GET comes", "GET is done"]);
    });

    it("who ends their side after the question is answered all the same", async () => {
        const site = await website((_said, socket) => setTimeout(() => socket.write(OK_NOW), 100));
        const { at } = await stands(site.port);
        const heard = await new Promise<string>((resolve) => {
            let text = "";
            const socket = net.connect({ port: at, host: "127.0.0.1", allowHalfOpen: true }, () => socket.end("GET / HTTP/1.1\r\nHost: x\r\n\r\n"));
            socket.on("data", (bytes) => (text += bytes.toString())).on("end", () => (socket.destroy(), resolve(text)));
        });
        expect(heard).toContain("ok");
    });

    it("who signs in by the connection, as Windows networks do, stays signed in on it whatever they send", async () => {
        const site = await website((_said, socket, nth) => socket.write(`HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\n#${nth}`));
        const { at } = await stands(site.port);
        const post = "POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 1\r\n\r\na";
        const said = await say(at, ["GET / HTTP/1.1\r\nHost: x\r\nAuthorization: NTLM TlRMTVNTUAAB\r\n\r\n", 60, post, 60, "GET /a HTTP/1.1\r\nHost: x\r\n\r\n"], (heard) => heard.split("#").length === 4);
        expect(new Set(said.match(/#\d+/g))).toHaveProperty("size", 1);
    });

    it("who comes while the website starts anew waits for a moment, and is not turned away", async () => {
        const first = await website((_said, socket) => socket.write(OK_NOW));
        const { at } = await stands(first.port);
        await first.stop();
        const asked = [`GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`, `POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 3\r\n${CLOSE}abc`].map((one) => say(at, one));
        await new Promise((resolve) => setTimeout(resolve, 600));
        const again = await website((_said, socket) => socket.write(OK_NOW), first.port);
        for (const heard of await Promise.all(asked)) {
            expect(heard).toContain("ok");
        }
        expect(again.heard.find((one) => one.startsWith("POST"))).toMatch(/abc$/);
    });
});

describe("a website that was started together with what stands in front", () => {
    it("takes nobody from elsewhere for somebody on its own machine, which it may let do more", async () => {
        const own = ownAddress();
        if (own === "") {
            return;
        }
        const seen: string[] = [];
        const site = http.createServer((req, res) => (seen.push(`${(req.socket.remoteAddress ?? "").replace("::ffff:", "")} ${req.headers["x-forwarded-for"] ?? "says nothing"}`), res.end("ok")));
        await new Promise<void>((resolve) => site.listen(0, "127.0.0.1", resolve));
        closes.push(() => (site.closeAllConnections(), new Promise((resolve) => site.close(resolve))));
        const { at } = await stands((site.address() as AddressInfo).port, { host: "0.0.0.0", isStarting: { speaksElse: () => undefined, isKnown: true } });
        for (const from of ["127.0.0.1", own]) {
            await new Promise((resolve) => http.get({ host: from, port: at, localAddress: from, agent: false }, (res) => res.resume().on("end", resolve)));
        }
        expect(seen).toEqual(["127.0.0.1 says nothing", `${own} ${own}`]);
    });

    it("is seen to speak something else than HTTP, and is asked for it no longer than a moment where it is only slow", async () => {
        const what: string[] = [];
        const wire = net.createServer((socket) => socket.on("error", () => undefined).on("data", () => socket.end("\x00\x01what is this")));
        await new Promise<void>((resolve) => wire.listen(0, "127.0.0.1", resolve));
        closes.push(() => new Promise((resolve) => wire.close(resolve)));
        const standing = standBefore({ place: { protocol: "http:", host: "localhost", port: (wire.address() as AddressInfo).port }, port: 0, maze: null, say: () => undefined, isStarting: { speaksElse: (one) => what.push(one), isKnown: false } });
        closes.push(() => standing.close());
        await vi.waitFor(() => expect(what).toEqual(["something else than HTTP"]), { timeout: 5_000 });
        expect(standing.address()).toBeNull();

        const slow = await website((said, socket) => setTimeout(() => socket.write(OK_LATE), said.startsWith("HEAD") ? 3_000 : 0));
        const since = Date.now();
        const { at } = await stands(slow.port, { isStarting: { speaksElse: (one) => what.push(one), isKnown: false } });
        expect(Date.now() - since).toBeLessThan(1_500);
        expect(await say(at, `GET / HTTP/1.1\r\nHost: x\r\n${CLOSE}`)).toContain("ok");
        expect(what).toHaveLength(1);
    }, 15_000);
});
const OK_LATE = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok";
