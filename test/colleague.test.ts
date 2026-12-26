// Somebody in an office is caught, and a colleague of theirs with the very same browser signs in only then (follow.test.ts has all that belongs to it). Here it is played on each kind of
// server, with a website that says nothing but where to go next: to one's own page where the password was right, and back to where it was typed where it was not.

import { createHash } from "node:crypto";
import { createServer, request as ask, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { mazeFirst } from "../src/next.js";
import { ENDPOINT, fakeMaze, onNode, OTHER_TRICKS, pack, quiet, settled, shut, SITE_KEY, visit } from "./helpers.js";

const OFFICE = "203.0.113.77";
const CHROME = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", accept: "text/html,*/*;q=0.8", "accept-language": "en", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const FORM = { "content-type": "application/x-www-form-urlencoded" };

type Said = [status: number, headers: Record<string, string>, text: string];
/** Next.js has a proxy say a whole address, and sends its visitor the same without the name. */
const leads = (to: string | null | undefined): string => (to ? to.replace(/^https?:\/\/[^/]+/, "") : "");
type Ask = (path: string, headers?: Record<string, string>, body?: string) => Promise<{ status: number; to: string; cookies: string[]; text: string }>;

const servers: Server[] = [];
afterEach(async () => {
    await Promise.all(servers.splice(0).map(shut));
    vi.unstubAllEnvs();
});

/** What was sent to the website at any other address than the one for signing in. */
const messages: string[] = [];

function shop() {
    const sessions = new Map<string, string>();
    return (method: string, address: string, cookie: string, body: string): Said => {
        const { pathname } = new URL(address, "https://shop.acme-store.com");
        if (method === "POST" && pathname !== "/login") {
            messages.push(`${pathname} ${body}`);
        }
        if (pathname === "/login" && method === "POST") {
            const sent = new URLSearchParams(body);
            if (sent.get("password") !== `right-${sent.get("email")}`) {
                return [302, { location: "/login?error=1" }, ""];
            }
            const session = createHash("sha256").update(`${sent.get("email")} ${sessions.size}`).digest("base64url");
            sessions.set(session, String(sent.get("email")));
            return [302, { location: "/account", "set-cookie": `sid=${session}; Path=/; HttpOnly` }, ""];
        }
        const who = sessions.get(/\bsid=([\w-]+)/.exec(cookie)?.[1] ?? "");
        return pathname !== "/account" ? [200, { "content-type": "text/html" }, `<h1>${pathname}</h1>`] : who === undefined ? [401, { "content-type": "text/html" }, "<h1>Sign in first</h1>"] : [200, { "content-type": "text/html" }, `<h1>Hello ${who}</h1>`];
    };
}

async function started(server: Server): Promise<number> {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    servers.push(server);
    return (server.address() as AddressInfo).port;
}

const onAServer = (port: number): Ask => (path, headers = {}, body) =>
    new Promise((resolve, reject) => {
        const request = ask({ host: "127.0.0.1", port, path, method: body === undefined ? "GET" : "POST", headers: { ...CHROME, "x-forwarded-for": OFFICE, connection: "close", ...headers } }, (response) => {
            let text = "";
            response.setEncoding("utf8").on("data", (piece: string) => (text += piece));
            response.on("end", () => resolve({ status: response.statusCode ?? 0, to: leads(response.headers.location), cookies: response.headers["set-cookie"] ?? [], text }));
        });
        request.on("error", reject);
        request.end(body);
    });

/** The way Next.js runs a website: its proxy is asked first, and then it answers. hears is whether the plugin is told how, as it is in Node itself, and not on a platform such as Vercel, nor where a test asks for it in a way of its own. */
async function onNext(hears: boolean): Promise<Ask> {
    const website = shop();
    const service = await started(createServer((req, res) => void req.resume().on("end", () => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(req.url === "/v1/pack" ? pack({ doors: { knows: true } }) : { pass: true })))));
    const proxy = mazeFirst(() => null, undefined, { siteKey: SITE_KEY, endpoint: `http://127.0.0.1:${service}`, trustProxy: 1, ...(hears ? {} : { fetch: (...asked: Parameters<typeof fetch>) => fetch(...asked) }), ...quiet });
    const server = createServer(async (req, res) => {
        // Node knows which request something belongs to as long as it is waited for, and Next.js does.
        let body = "";
        for await (const piece of req) {
            body += String(piece);
        }
        const said = await proxy(new Request(`http://127.0.0.1:${port}${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: body === "" ? undefined : body }));
        if (said) {
            res.writeHead(said.status, [...said.headers].filter(([name]) => name !== "content-length").flat()).end(await said.text());
            return;
        }
        const [status, headers, text] = website(req.method ?? "", req.url ?? "", req.headers.cookie ?? "", body);
        res.writeHead(status, headers).end(text);
    });
    const port = await started(server);
    vi.stubEnv("__NEXT_PRIVATE_ORIGIN", `http://127.0.0.1:${port}`);
    return onAServer(port);
}

const RUN: [name: string, run: () => Promise<Ask>][] = [
    ["a server in Node", async () => {
        const website = shop();
        const { server, port } = await onNode((req, res) => {
            let body = "";
            req.on("data", (piece) => (body += String(piece)));
            req.on("end", () => {
                const [status, headers, text] = website(req.method ?? "", req.url ?? "", req.headers.cookie ?? "", body);
                res.writeHead(status, headers).end(text);
            });
        });
        servers.push(server);
        return onAServer(port);
    }],
    ["Next.js on a server of the website's own", () => onNext(true)],
    ["Next.js where nobody says how it answered", () => onNext(false)],
    ["a Worker on Cloudflare", async () => {
        const website = shop();
        const maze = fakeMaze(pack({ doors: { knows: true } }));
        maze.mazeResponse = () => Response.json({ pass: true });
        const worker = withMaze({
            endpoint: ENDPOINT,
            fetch: maze.fetch,
            origin: async (request) => {
                const [status, headers, text] = website(request.method, request.url, request.headers.get("cookie") ?? "", await request.text());
                return new Response(text, { status, headers });
            },
            ...quiet,
        });
        return async (path, headers = {}, body) => {
            const later: Promise<unknown>[] = [];
            const answer = await worker.fetch(visit(path, { ...CHROME, "cf-connecting-ip": OFFICE, ...headers }, body === undefined ? "GET" : "POST", body), { CANTIC_SITE_KEY: SITE_KEY }, { waitUntil: (work) => void later.push(work) });
            const said = { status: answer.status, to: leads(answer.headers.get("location")), cookies: answer.headers.getSetCookie(), text: await answer.text() };
            await Promise.all(later);
            return said;
        };
    }],
];

describe.each(RUN)("a colleague who signs in only after somebody was caught beside them, on %s", (name, run) => {
    const caught = async () => {
        const get = await run();
        await get("/");
        await settled();
        for (const trick of ["/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", ...OTHER_TRICKS]) {
            await get(trick);
        }
        await settled();
        expect((await get("/account")).status).toBe(401);
        return { get, types: (email: string, password = `right-${email}`, more = {}) => get("/login", { ...FORM, ...more }, new URLSearchParams({ email, password }).toString()) };
    };

    it.skipIf(name.includes("nobody says"))("is let off as well where they did so at home", async () => {
        const { get, types } = await caught();
        const right = await types("luis@mail.test", undefined, { "x-forwarded-for": "198.51.100.23", "cf-connecting-ip": "198.51.100.23" });
        await settled();
        expect([right.status, right.to, right.cookies.length]).toEqual([302, "/account", 1]);
        expect((await get("/account", { cookie: right.cookies[0].split(";")[0] })).status).toBe(200);
    });

    it("is told what the website says, and is let off once it was right. Nobody else is", async () => {
        const { get, types } = await caught();
        const wrong = await types("luis@mail.test", "mistyped");
        expect([wrong.status, wrong.to, wrong.cookies]).toEqual([302, "/login?error=1", []]);
        await settled();
        const right = await types("luis@mail.test");
        await settled();
        expect([right.status, right.to, right.cookies.length]).toEqual([302, "/account", 1]);
        const cookie = right.cookies[0].split(";")[0];
        for (let nth = 0; nth < 3; nth++) {
            expect(await get("/account", { cookie })).toMatchObject({ status: 200, text: "<h1>Hello luis@mail.test</h1>" });
        }
        // Whoever comes without it may still be the one who did it: what they send goes nowhere.
        await get("/contact", FORM, "text=Hello");
        await get("/contact", { ...FORM, cookie }, "text=Hello+from+Luis");
        expect(messages.splice(0)).toEqual(["/contact text=Hello+from+Luis"]);
        expect((await get("/account")).status).toBe(401);
    });
});
