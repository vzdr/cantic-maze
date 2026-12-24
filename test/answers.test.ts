import { createServer, type IncomingMessage, request as ask, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import { listen, saidAtFirst } from "../src/answers.js";
import { UNSEEN_HEADER } from "../src/core.js";
import { INNER_HEADER } from "../src/inner.js";
import { decoyFirst, type NextAnswer } from "../src/next.js";
import { whereOf } from "../src/where.js";
import { pack, SITE_KEY } from "./helpers.js";

const servers: Server[] = [];
afterEach(() => {
    servers.splice(0).forEach((server) => server.close());
    vi.unstubAllEnvs();
});

async function serve(answer: (req: IncomingMessage, res: ServerResponse) => void): Promise<number> {
    const server = createServer(answer);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return (server.address() as AddressInfo).port;
}

const get = (port: number, path: string, headers: Record<string, string> = {}, method = "GET") =>
    new Promise<{ status: number; text: string }>((resolve, reject) => {
        const sent = ask({ host: "127.0.0.1", port, path, method, headers }, (got) => {
            let text = "";
            got.setEncoding("utf8").on("data", (piece: string) => (text += piece));
            got.on("end", () => resolve({ status: got.statusCode ?? 0, text }));
        });
        sent.on("error", reject);
        sent.end();
    });
const soon = (ms = 20) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe("hearing how a website answers", () => {
    it("tells each request's own answer, with its cookies, however many are under way at once", async () => {
        const heard: string[] = [];
        const underway = listen(() => undefined);
        const port = await serve(async (req, res) => {
            // The website takes its time, and longer for the first than for the last.
            await soon(30 - Number(req.url?.split("=")[1] ?? 0));
            const one = underway?.();
            if (one !== undefined) {
                one.seen = true;
                one.then = (status, cookies) => void heard.push(`${req.url} ${status} ${cookies.join()}`);
            }
            await soon(5);
            const number = Number(req.url?.split("=")[1]);
            res.writeHead(200 + number, number % 2 === 0 ? { "set-cookie": `n=${number}` } : {}).end("said");
        });
        await Promise.all(Array.from({ length: 20 }, (_, number) => get(port, `/?n=${number}`)));
        await soon();
        expect(heard.sort()).toEqual(Array.from({ length: 20 }, (_, number) => `/?n=${number} ${200 + number} ${number % 2 === 0 ? `n=${number}` : ""}`).sort());
    });

    it("tells what was answered without asking the plugin, and only of a server that asks it at all", async () => {
        const unseen: string[] = [];
        const underway = listen((request, status) => void unseen.push(`${request.url} ${status}`));
        const port = await serve((req, res) => {
            const one = underway?.();
            if (one !== undefined && !req.url?.startsWith("/api/auth")) {
                one.seen = true;
            }
            res.writeHead(req.url === "/api/auth/none" ? 404 : 200).end();
        });
        // The figures of this program, for whoever runs it: no part of the website.
        const figures = await serve((_, res) => void res.end("up 1"));
        await get(port, "/");
        await get(port, "/api/auth/session");
        await get(figures, "/admin/figures");
        await get(port, "/api/auth/none");
        await soon();
        expect(unseen).toEqual(["/api/auth/session 200", "/api/auth/none 404"]);
    });

    it("never lets what goes wrong in the plugin get to the website, and is heard by the newest copy only", async () => {
        const [older, newer]: [string[], string[]] = [[], []];
        listen((request) => void older.push(request.url ?? ""));
        const underway = listen((request) => {
            newer.push(request.url ?? "");
            throw new Error("broken");
        });
        const port = await serve((req, res) => {
            const one = underway?.();
            if (one !== undefined && req.url === "/asked") {
                one.seen = true;
                one.then = () => {
                    throw new Error("broken");
                };
            }
            res.end("fine");
        });
        expect([(await get(port, "/asked")).text, (await get(port, "/not-asked")).text, (await get(port, "/asked")).text]).toEqual(["fine", "fine", "fine"]);
        await soon();
        expect([older, newer]).toEqual([[], ["/not-asked"]]);
    });

    it("hears nothing where Node is not there to say it", () => {
        const { getBuiltinModule } = process;
        const ears = Symbol.for("cantic-decoy.ears");
        const kept = (globalThis as Record<symbol, unknown>)[ears];
        delete (globalThis as Record<symbol, unknown>)[ears];
        try {
            process.getBuiltinModule = undefined as never;
            expect(listen(() => undefined)).toBeNull();
            process.getBuiltinModule = (() => {
                throw new Error("not here");
            }) as never;
            expect(listen(() => undefined)).toBeNull();
        } finally {
            process.getBuiltinModule = getBuiltinModule;
            (globalThis as Record<symbol, unknown>)[ears] = kept;
        }
    });
});

describe("what a request said when it arrived", () => {
    it("is known where Next.js took it out before it asked the plugin, and nowhere else", async () => {
        const seen: (string | undefined)[] = [];
        const isAsked = whereOf({ matcher: { source: "/x", missing: [{ type: "header", key: "Next-Router-Prefetch" }] } });
        listen(() => undefined);
        const port = await serve((req, res) => {
            // Next.js shows a proxy the request without this word.
            const shown = new Request(`http://127.0.0.1${req.url}`);
            seen.push(saidAtFirst("next-router-prefetch"), String(isAsked?.("/x", shown)));
            res.end();
        });
        await get(port, "/x", { "next-router-prefetch": "1" });
        await get(port, "/x");
        expect(seen).toEqual(["1", "false", undefined, "true"]);
        expect(saidAtFirst("host")).toBeUndefined();
    });
});

describe("Next.js on a server of the website's own", () => {
    const CUSTOMER = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "accept-language": "en", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", cookie: "session=a-customer" };

    /** A website the way Next.js runs one: its proxy is asked first, and then it answers, in one program. */
    async function website(theirs: (request: Request) => NextAnswer, isShown = (_: string) => true) {
        const told: Record<string, unknown>[] = [];
        const [unseen, inner]: [string[], string[]] = [[], []];
        const service = await serve(async (req, res) => {
            let sent = "";
            for await (const piece of req) {
                sent += piece;
            }
            if (req.url === "/v1/pack") {
                unseen.push(String(req.headers[UNSEEN_HEADER] ?? ""));
            } else if (req.url === "/v1/maze") {
                told.push(JSON.parse(sent) as Record<string, unknown>);
            }
            res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(req.url === "/v1/pack" ? pack({ ttlSeconds: 10 }) : { pass: true }));
        });
        const clock = { ahead: 0 };
        const proxy = decoyFirst(theirs, undefined, { siteKey: SITE_KEY, endpoint: `http://127.0.0.1:${service}`, trustProxy: 1, warn: () => undefined, now: () => Date.now() + clock.ahead });
        const port = await serve(async (req, res) => {
            const { pathname } = new URL(req.url ?? "/", "http://shop.example");
            if (req.headers[INNER_HEADER] !== undefined) {
                inner.push(`${req.method} ${pathname}`);
            }
            const said = isShown(pathname) ? await proxy(new Request(`http://127.0.0.1:${port}${req.url}`, { method: req.method, headers: req.headers as Record<string, string> })) : null;
            if (said) {
                res.writeHead(said.status, Object.fromEntries(said.headers)).end(await said.text());
                return;
            }
            if (pathname.startsWith("/slashed") || pathname.startsWith("/api/slashed")) {
                // As Next.js does before it asks anybody, where addresses end in a slash.
                res.writeHead(308, { Location: `${pathname}/` }).end();
                return;
            }
            const status = pathname.startsWith("/api/staff") ? (req.headers.cookie === undefined ? 401 : 403) : pathname.startsWith("/api/none") ? 404 : 200;
            res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ at: pathname }));
        });
        vi.stubEnv("__NEXT_PRIVATE_ORIGIN", `http://127.0.0.1:${port}`);
        await get(port, "/", { "x-forwarded-for": "198.51.100.1" });
        await soon(60);
        return { port, told, unseen, inner, clock };
    }

    it("counts what a signed-in browser is refused, sends nothing on and asks nothing, and shuts it out", async () => {
        const { port, told, inner } = await website(() => null);
        const as = { ...CUSTOMER, "x-forwarded-for": "203.0.113.9" };
        for (let number = 0; number < 25; number++) {
            expect((await get(port, `/api/staff/${"abcdefghijklmnopqrstuvwxy"[number]}`, as)).status, String(number)).toBe(403);
            await soon(2);
        }
        await soon();
        // Not one request more than its visitor's came to the website.
        expect(inner).toEqual([]);
        expect(told.at(-1)).toMatchObject({ held: true, tripped: ["refused"] });
        expect((await get(port, "/api/staff/z", as)).status, "as a stranger is told").toBe(401);
        // Somebody else at another address goes on as ever.
        expect((await get(port, "/api/orders", { ...CUSTOMER, "x-forwarded-for": "198.51.100.7" })).status).toBe(200);
    });

    it("counts a browser's wrong sign-ins as well, and what the website's own proxy says", async () => {
        const signIns = await website((request) => (request.method === "POST" && new URL(request.url).pathname === "/api/login" ? new Response(null, { status: 401 }) : null));
        for (let attempt = 0; attempt < 26; attempt++) {
            await get(signIns.port, "/api/login", { ...CUSTOMER, "x-forwarded-for": "203.0.113.9" }, "POST");
            await soon(2);
        }
        await soon();
        expect(signIns.told.some(({ tripped }) => String(tripped) === "sign-in")).toBe(true);
    });

    it("finds out which doors the website never shows it, and says so with its next question for the list", async () => {
        const { port, unseen, clock } = await website(() => null, (pathname) => !/^\/(?:api\/auth|dashboard|api\/slashed)/.test(pathname));
        // Where it is only sent on to the same address with a slash behind it, whoever follows that comes by the plugin: so nobody can write a word of theirs on the owner's page.
        for (const from of ["203.0.113.9", "203.0.113.10", "203.0.113.11"]) {
            for (const path of ["/pricing", "/api/auth/session", "/dashboard/orders/12", "/api/none/x", "/_next/static/a.js", "/api/slashed-by-somebody", "/api/slashed?x=1"]) {
                await get(port, path, { ...CUSTOMER, "x-forwarded-for": from });
            }
        }
        await get(port, "/api/auth-of-maria/x", { ...CUSTOMER, "x-forwarded-for": "203.0.113.12" });
        await soon();
        clock.ahead = 60_000;
        await get(port, "/pricing", { ...CUSTOMER, "x-forwarded-for": "203.0.113.9" });
        await soon(60);
        // A part of the API is named once several visitors asked for it: until then it could be one of their names.
        expect(unseen.at(-1)).toBe("/dashboard,/api/auth");
    });
});
