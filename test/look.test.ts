// How the installer on a Linux server looks at a website before and after something is put in front of it (look.ts): by the door that it is given, at the addresses that the first page leads to, and
// only by what is the same twice.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as http from "node:http";
import * as https from "node:https";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { ask, type At, known, pagesAt, whatChanged } from "../src/look.js";
import type { Place } from "../src/place.js";

const NAME = "shop.com";
type Says = { status?: number; type?: string; to?: string; text?: string };
type Site = Record<string, Says | ((nth: number) => Says | null)>;

const closes: (() => unknown)[] = [];
afterEach(() => closes.splice(0).forEach((close) => close()));

/** A website, and all that it was asked. null from it is no answer at all. */
async function open(site: Site, { at = 0 as number | string, secret = undefined as { key: string; cert: string } | undefined } = {}): Promise<{ port: number; asked: http.IncomingMessage[]; site: Site }> {
    const [asked, times] = [[] as http.IncomingMessage[], new Map<string, number>()];
    const answer = (req: http.IncomingMessage, res: http.ServerResponse) => {
        asked.push(req);
        const path_ = req.url ?? "";
        const nth = (times.get(path_) ?? 0) + 1;
        times.set(path_, nth);
        const its = site[path_] ?? { status: 404, type: "text/plain", text: "no such page" };
        const says = typeof its === "function" ? its(nth) : its;
        if (says === null) {
            req.socket.destroy();
            return;
        }
        const { status = 200, type = "text/html; charset=utf-8", to, text = "" } = says;
        res.writeHead(status, { ...(type === "" ? {} : { "content-type": type }), ...(to === undefined ? {} : { location: to }) }).end(text);
    };
    const server = secret === undefined ? http.createServer(answer) : https.createServer(secret, answer);
    await new Promise<void>((resolve) => (typeof at === "string" ? server.listen(at, resolve) : server.listen(at, "127.0.0.1", resolve)));
    closes.push(() => (server.closeAllConnections(), server.close()));
    return { port: typeof at === "string" ? 0 : (server.address() as net.AddressInfo).port, asked, site };
}
const door = (port: number, more = {}): At => ({ host: "127.0.0.1", port, isTls: false, saysWho: false, ...more });
const straight = async (): Promise<void> => undefined;

describe("a website is asked", () => {
    it("by its own name at the door that is given, as somebody who says what it is", async () => {
        const { port, asked } = await open({ "/about": { text: "<p>About us</p>" }, "/app.js": { type: "text/javascript", text: "1" }, "/old": { status: 301, to: "/about", type: "" } });
        expect(await ask(door(port), NAME, "/about")).toEqual({ status: 200, type: "text/html", to: "", holds: "", page: "<p>About us</p>", sendsTo: "" });
        expect(await ask(door(port), NAME, "/app.js")).toEqual({ status: 200, type: "text/javascript", to: "", holds: "6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b", page: "", sendsTo: "" });
        expect(await ask(door(port), `${NAME}:8443`, "/old")).toMatchObject({ status: 301, type: "", to: "/about" });
        expect(asked.map(({ headers }) => headers.host)).toEqual([NAME, NAME, `${NAME}:8443`]);
        expect(asked[0].headers["user-agent"]).toBe("Mozilla/5.0 (compatible; Cantic-Maze-Installer)");
        // At the door the web server says itself what it was asked by. Unless somebody in front of the machine speaks HTTPS, and tells it so.
        expect(asked[0].headers).not.toHaveProperty("x-forwarded-proto");
        await ask(door(port, { isBehindTls: true }), NAME, "/about");
        expect(asked.at(-1)?.headers).toMatchObject({ host: NAME, "x-forwarded-proto": "https" });
        expect(asked.at(-1)?.headers).not.toHaveProperty("x-forwarded-host");
    });

    it("at its own place, the way a web server hands visitors over", async () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "maze-look-"));
        closes.push(() => fs.rmSync(folder, { recursive: true }));
        const file = path.join(folder, "shop.sock");
        const [{ port, asked }, atFile] = [await open({ "/": {} }), await open({ "/": {} }, { at: file })];
        const place = { protocol: "http:", host: "127.0.0.1", port } as unknown as Place;
        expect((await ask(place, NAME, "/"))?.status).toBe(200);
        expect((await ask({ ...place, socketPath: file }, NAME, "/"))?.status).toBe(200);
        for (const { headers } of [asked[0], atFile.asked[0]]) {
            expect(headers).toMatchObject({ host: NAME, "x-forwarded-proto": "https", "x-forwarded-host": NAME });
        }
    });

    it("by HTTPS, whatever name is on the certificate of the machine", async () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "maze-look-"));
        closes.push(() => fs.rmSync(folder, { recursive: true }));
        expect(spawnSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "key", "-out", "cert", "-days", "2", "-subj", "/CN=another.test"], { cwd: folder }).status).toBe(0);
        const [key, cert] = ["key", "cert"].map((name) => fs.readFileSync(path.join(folder, name), "utf8"));
        const { port, asked } = await open({ "/": { text: "secret" } }, { secret: { key, cert } });
        expect(await ask(door(port, { isTls: true }), NAME, "/")).toMatchObject({ status: 200, page: "secret" });
        expect((asked[0].socket as unknown as { servername: string }).servername).toBe(NAME);
        // A door that speaks HTTPS says nothing to somebody who does not.
        expect((await ask(door(port), NAME, "/"))?.status ?? 400).toBe(400);
    });

    it("after a word on who asks, where the door wants one", async () => {
        const heard: string[] = [];
        const server = net.createServer((socket) => void socket.on("error", () => undefined).on("data", (part) => (heard.push(part.toString()), heard.join("").includes("\r\n\r\n") && socket.end("HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n"))));
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        closes.push(() => server.close());
        const { port } = server.address() as net.AddressInfo;
        expect((await ask(door(port, { saysWho: true }), NAME, "/"))?.status).toBe(200);
        expect(heard.join("")).toMatch(new RegExp(`^PROXY TCP4 127\\.0\\.0\\.1 127\\.0\\.0\\.1 40000 ${port}\\r\\nGET / HTTP/1\\.1\\r\\n`));
    });

    it("and says nothing where nobody answers, or somebody goes in the middle", async () => {
        const { port } = await open({ "/": () => null });
        expect([await ask(door(port), NAME, "/"), await ask(door(1), NAME, "/")]).toEqual([null, null]);
    });

    it("for no more than it takes to know a file by", async () => {
        const { port } = await open({ "/film": { type: "video/mp4", text: "x".repeat(5_000_000) } });
        expect((await ask(door(port), NAME, "/film"))?.holds).toMatch(/^[0-9a-f]{64}$/);
    });
});

describe("the addresses that are looked at", () => {
    const pages = async (site: Site): Promise<string[] | null> => pagesAt(door((await open(site)).port), NAME);
    const NOWHERE = "/cantic-maze-looks-for-nothing";

    it("are the first page, one that is not there, and two pages and two files that it leads to", async () => {
        const links = ["/", "about", "/style.css", "https://shop.com/prices", "/contact", "/app.js", "/logo.svg"].map((link) => `<a href="${link}">x</a>`).join("");
        expect(await pages({ "/": { text: links } })).toEqual(["/", NOWHERE, "/about", "/prices", "/style.css", "/app.js"]);
    });

    it("are none that lead away, are asked something, or do something", async () => {
        const links = ["https://other.com/a", "//cdn.com/b.js", "/search?q=1", "/log-out", "/users/logout", "/cart/add/7", "/orders/3/cancel", "/newsletter/unsubscribe", "mailto:us@shop.com", "javascript:go()", "#top", "http://[", "/fine"];
        expect(await pages({ "/": { text: links.map((link) => `<a href='${link}'>x</a>`).join("") } })).toEqual(["/", NOWHERE, "/fine"]);
    });

    it("go on from where the first page sends everybody", async () => {
        expect(await pages({ "/": { status: 302, to: "/en" }, "/en": { text: '<a href="/en/about">x</a><script src="/main.js"></script>' } })).toEqual(["/", NOWHERE, "/en", "/en/about", "/main.js"]);
        expect(await pages({ "/": { status: 302, to: "https://elsewhere.com/" } })).toEqual(["/", NOWHERE]);
    });

    it("are not known where the website does not answer", async () => {
        expect(await pages({ "/": () => null })).toBeNull();
    });
});

describe("what a website answered before is compared", () => {
    it("by what is the same twice", async () => {
        const { port } = await open({
            "/": (nth) => ({ text: `page ${nth}` }),
            "/time": (nth) => ({ type: "text/plain", text: String(nth) }),
            "/moved": (nth) => ({ status: 302, to: `/moved/${nth}`, type: "text/plain" }),
            "/busy": (nth) => ({ status: nth === 1 ? 500 : 200 }),
            "/gone": (nth) => (nth === 1 ? {} : null),
            "/style.css": { type: "text/css", text: "a{}" },
        });
        const before = await known(door(port), NAME, ["/", "/time", "/moved", "/busy", "/gone", "/style.css"], straight);
        const page = { status: 200, type: "text/html", to: "", holds: "" };
        expect(before.get("/")).toEqual(page);
        expect(before.get("/time")).toEqual({ status: 200, type: "text/plain", to: "" });
        expect(before.get("/moved")).toEqual({ status: 302, type: "text/plain", holds: expect.any(String) as string });
        expect(before.get("/style.css")).toEqual({ status: 200, type: "text/css", to: "", holds: expect.any(String) as string });
        expect([...before.keys()]).toEqual(["/", "/time", "/moved", "/style.css"]);
        expect(await whatChanged(door(port), NAME, before, straight)).toBe("");
    });

    it.each([
        ["another status", { status: 403 }, "/a answered 200 before, and now 403"],
        ["nothing", () => null, "/a answered 200 before, and now nothing at all"],
        ["another kind", { type: "text/plain" }, "/a answered with text/html before, and now with text/plain"],
        ["another way", { to: "/b" }, "/a answered with the way to nowhere before, and now with the way to /b"],
    ] as [string, Site[string], string][])("and said in words: %s", async (_what, now, words) => {
        const { port, site } = await open({ "/a": {} });
        const before = await known(door(port), NAME, ["/a"], straight);
        site["/a"] = now;
        expect(await whatChanged(door(port), NAME, before, straight)).toBe(words);
    });

    it("a file with another content", async () => {
        const { port, site } = await open({ "/a.css": { type: "text/css", text: "a{}" } });
        const before = await known(door(port), NAME, ["/a.css"], straight);
        site["/a.css"] = { type: "text/css", text: "b{}" };
        expect(await whatChanged(door(port), NAME, before, straight)).toBe("/a.css answered the same each time before, and now with another content");
    });

    it("only once a web server gets to it again, that says something of its own in its place for a while", async () => {
        let waited = 0;
        const wait = async (ms: number) => void (waited += ms);
        const down = (from: number, to: number, status: number) => (nth: number) => ({ status: nth >= from && nth <= to ? status : 200 });
        const { port, site } = await open({ "/a": down(1, 6, 502), "/b": down(1, 1, 504), "/c": {} });
        const before = await known(door(port), NAME, ["/a", "/b", "/c"], wait);
        expect([[...before.values()].map(({ status }) => status), waited]).toEqual([[200, 200, 200], 4_000]);
        // One that is closed for a while says so everywhere, and is only waited for once.
        [waited, site["/a"], site["/b"]] = [0, { status: 503 }, { status: 503 }];
        const closed = await known(door(port), NAME, ["/a", "/b", "/c"], wait);
        expect([[...closed.values()].map(({ status }) => status), waited]).toEqual([[503, 503, 200], 12_000]);
    });

    it("three times, before it counts", async () => {
        const { port, site } = await open({ "/a": {} });
        const before = await known(door(port), NAME, ["/a"], straight);
        let waited = 0;
        const wait = async (ms: number) => void (waited += ms);
        let left = 2;
        site["/a"] = () => (left-- > 0 ? { status: 502 } : {});
        expect([await whatChanged(door(port), NAME, before, wait), waited]).toEqual(["", 1_400]);
        left = 3;
        expect([await whatChanged(door(port), NAME, before, wait), waited]).toEqual(["/a answered 200 before, and now 502", 3_500]);
    });
});

describe("a web server that has only just read its settings anew", () => {
    const SIGN = { path: "/sign", holds: createHash("sha256").update("it is me").digest("hex") };
    const BEFORE: Site = { "/a": {}, "/b": {}, "/c": {} };
    type Helper = "older" | "newer";
    /** It has two helpers for a while, and each connection stays with the one that took it: takes says who that is for the nth one. Only the newer one goes by the new settings, and answers with what is in now. */
    async function helped(takes: (nth: number) => Helper, now: Site, { secret = undefined as { key: string; cert: string } | undefined, answersEach = Infinity } = {}) {
        const [who, heard, answered] = [new Map<net.Socket, Helper>(), [] as string[], new Map<net.Socket, number>()];
        let nth = 0;
        const answer = (req: http.IncomingMessage, res: http.ServerResponse) => {
            const [helper, path_, times] = [who.get(req.socket) ?? "older", req.url ?? "", (answered.get(req.socket) ?? 0) + 1];
            heard.push(`${helper} ${path_}`);
            answered.set(req.socket, times);
            const its = path_ === SIGN.path && helper === "newer" ? { type: "text/plain", text: "it is me" } : ((helper === "newer" ? now : BEFORE)[path_] ?? { status: 404, type: "text/plain", text: "no such page" });
            const { status = 200, type = "text/html", text = "" } = its as Says;
            res.writeHead(status, { "content-type": type, ...(times >= answersEach ? { connection: "close" } : {}) }).end(text);
        };
        const server = secret === undefined ? http.createServer(answer) : https.createServer(secret, answer);
        server.on(secret === undefined ? "connection" : "secureConnection", (socket: net.Socket) => who.set(socket, takes(++nth)));
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        closes.push(() => (server.closeAllConnections(), server.close()));
        let waited = 0;
        const at = door((server.address() as net.AddressInfo).port, { isTls: secret !== undefined });
        const before = new Map(Object.keys(BEFORE).map((page) => [page, { status: 200, type: "text/html", to: "", holds: "" }]));
        const differs = (sign?: typeof SIGN) => whatChanged(at, NAME, before, async (ms) => void (waited += ms), sign);
        return { differs, heard, connections: () => nth, waited: () => waited };
    }
    const byTurns = (nth: number): Helper => (nth % 2 === 0 ? "older" : "newer");
    const ANOTHER: Site = { ...BEFORE, "/b": { status: 403 } };

    it("is not believed what a helper says that still goes by the old ones", async () => {
        const { differs, heard } = await helped(byTurns, ANOTHER);
        expect(await differs(), "without a sign nobody would know who answers").toBe("");
        heard.length = 0;
        expect(await differs(SIGN)).toBe("/b answered 200 before, and now 403");
        expect(heard.filter((one) => one.startsWith("older ") && !one.endsWith(SIGN.path))).toEqual([]);
    });

    it("is asked for everything by one connection, once somebody has given their sign there", async () => {
        const { differs, heard, connections, waited } = await helped((nth) => (nth > 3 ? "newer" : "older"), BEFORE);
        expect(await differs(SIGN)).toBe("");
        expect(heard).toEqual(["older /sign", "older /sign", "older /sign", "newer /sign", "newer /a", "newer /b", "newer /c"]);
        expect([connections(), waited()]).toEqual([4, 750]);
    });

    it("gives the sign once more where that connection was ended meanwhile", async () => {
        const { differs, heard } = await helped(() => "newer", ANOTHER, { answersEach: 2 });
        expect(await differs(SIGN)).toBe("/b answered 200 before, and now 403");
        expect(heard.slice(0, 5)).toEqual(["newer /sign", "newer /a", "newer /b", "newer /sign", "newer /b"]);
    });

    it("gets a moment where it ends each connection after one answer, because nobody can see then who gave the next one", async () => {
        const { differs, heard, waited } = await helped((nth) => (nth < 5 ? byTurns(nth) : "newer"), ANOTHER, { answersEach: 1 });
        expect(await differs(SIGN)).toBe("/b answered 200 before, and now 403");
        // Twice the page came by another connection than the sign. Then it was waited, and since then that is enough.
        expect(heard.slice(0, 6)).toEqual(["newer /sign", "older /a", "newer /sign", "older /a", "newer /sign", "newer /a"]);
        expect(waited()).toBeGreaterThanOrEqual(2_000);
        const fine = await helped(() => "newer", BEFORE, { answersEach: 1 });
        expect([await fine.differs(SIGN), fine.waited()]).toEqual(["", 2_000]);
    });

    it("is not waited for without an end", async () => {
        const { differs, heard, waited } = await helped(() => "older", BEFORE);
        expect(await differs(SIGN)).toBe("/a is still answered past it now and then");
        expect([new Set(heard), heard.length, waited()]).toEqual([new Set(["older /sign"]), 60, 15_000]);
    });

    it("gets a moment where somebody else stands in front of the machine, and is asked as before then", async () => {
        let waited = 0;
        const before = new Map([["/a", { status: 200 }]]);
        // Nobody is there by that name, and nobody else is asked.
        const differs = (sign?: typeof SIGN) => whatChanged("outside", "127.0.0.1:1", before, async (ms) => void (waited += ms), sign);
        expect([await differs(), waited]).toEqual(["/a answered 200 before, and now nothing at all", 2_100]);
        waited = 0;
        expect([await differs(SIGN), waited]).toEqual(["/a answered 200 before, and now nothing at all", 4_100]);
    });

    it("is asked the same way by HTTPS", async () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "maze-look-"));
        closes.push(() => fs.rmSync(folder, { recursive: true }));
        expect(spawnSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "key", "-out", "cert", "-days", "2", "-subj", "/CN=another.test"], { cwd: folder }).status).toBe(0);
        const [key, cert] = ["key", "cert"].map((name) => fs.readFileSync(path.join(folder, name), "utf8"));
        const { differs, heard } = await helped((nth) => (nth > 1 ? "newer" : "older"), ANOTHER, { secret: { key, cert } });
        expect(await differs(SIGN)).toBe("/b answered 200 before, and now 403");
        expect(heard.slice(0, 4)).toEqual(["older /sign", "newer /sign", "newer /a", "newer /b"]);
    });
});
