// The code that stands in the documents for owners to copy, run as it stands there.

import * as fs from "node:fs";

import { afterEach, expect, it, vi } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { createMaze, type MazeContext } from "../src/core.js";
import { answer, ENDPOINT, fakeMaze, OTHER_TRICKS, pack, SITE_KEY, visit } from "./helpers.js";

type Worker = ReturnType<typeof withMaze>;
const CHROME = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const SAFARI = { ...CHROME, "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15" };
const [OFFICE, HOME] = ["203.0.113.77", "198.51.100.5"];
const [ANA, LUIS] = ["Hf5Js8Dk2Pa6Ge9Tu1Xo4Zm7", "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3"];
/** A login with something in it that means something else where one text takes the place of another. And what many a website has there for everybody who is not logged in. */
const [EVA, NOBODY] = ["$&Js8Dk2$1Pa6Ge9Tu1Xo4$$", "eyJwYXNzcG9ydCI6e319"];

/** The first piece of code in a document that has some words in it, as the Worker that it is, with what its reader is to fill in. */
function workerIn(document: string, words: string, [blank, filled]: [string, string]): Worker {
    const text = fs.readFileSync(new URL(`../docs/${document}`, import.meta.url), "utf8");
    const code = [...text.matchAll(/```js\n([\s\S]*?)```/g)].map(([, one]) => one).find((one) => one.includes(words)) ?? "";
    expect(code, words).toContain("export default");
    expect(code).toContain(blank);
    return new Function("withMaze", code.replace(blank, filled).replace(/^import .*$/m, "").replace("export default", "return")).call(null, withMaze) as Worker;
}

afterEach(() => vi.unstubAllGlobals());

it("cloudflare.md, a code in the place of the login", async () => {
    const maze = fakeMaze(pack({ doors: { knows: true }, logins: [], takes: ["shown", "certain", "also"] }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const [seen, sessions] = [[] as string[], new Map([[ANA, "ana"], [LUIS, "luis"], [EVA, "eva"]])];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        const { hostname, pathname } = new URL(request.url);
        if (hostname !== "shop.acme-store.com") {
            return maze.fetch(input, init);
        }
        const cookie = request.headers.get("cookie");
        seen.push(`${request.method} ${pathname} ${cookie}`);
        const who = sessions.get(/(?:^|; )session=([^;]*)/.exec(cookie ?? "")?.[1] ?? "");
        return pathname === "/account" && who === undefined ? new Response(null, { status: 302, headers: { location: "/login" } }) : new Response(`${who ?? "a guest"} ${request.method === "POST" ? await request.text() : ""}`, { headers: { "content-type": "text/html" } });
    });
    const worker = workerIn("cloudflare.md", "withCode", ['const NOBODY = "";', `const NOBODY = "${NOBODY}";`]);
    const ask = async (from: string, headers: Record<string, string>, path: string, body?: string) => {
        const later: Promise<unknown>[] = [];
        const answer = await worker.fetch(visit(path, { ...headers, "cf-connecting-ip": from }, body === undefined ? "GET" : "POST", body), { CANTIC_SITE_KEY: SITE_KEY, CANTIC_ENDPOINT: ENDPOINT, CANTIC_LOGIN_COOKIE: "session" }, { waitUntil: (task) => void later.push(task) });
        const text = await answer.text();
        await Promise.all(later);
        return text;
    };
    const as = (session: string) => ({ cookie: `theme=dark; session=${session}` });
    expect(await ask(HOME, { ...SAFARI, ...as(ANA) }, "/account")).toBe("ana ");
    expect(await ask(HOME, { ...SAFARI, ...as(ANA), "content-type": "text/plain" }, "/order", "two chairs")).toBe("ana two chairs");
    expect(await ask(HOME, SAFARI, "/")).toBe("a guest ");
    expect(await ask(HOME, { ...SAFARI, ...as("") }, "/"), "whoever is not logged in").toBe("a guest ");
    expect(seen).toContain(`GET /account theme=dark; session=${ANA}`);
    expect(await ask(HOME, { ...SAFARI, ...as(EVA) }, "/account")).toBe("eva ");
    expect(await ask(HOME, { ...SAFARI, cookie: `old-session=${"0a1b2c3d".repeat(8)}; session=${ANA}` }, "/account"), "another cookie of that name").toBe("ana ");
    expect(await ask(HOME, { ...SAFARI, cookie: `old-session=nobody; theme=nobody; session=${NOBODY}` }, "/")).toBe("a guest ");
    expect(seen.at(-1)).toBe(`GET / old-session=nobody; theme=nobody; session=${NOBODY}`);

    // The plugin sees the code and nothing else, and whoever is caught is known by it.
    for (const trick of ["/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", ...OTHER_TRICKS]) {
        await ask(OFFICE, { ...CHROME, ...as(LUIS) }, trick);
    }
    expect(await ask(HOME, { ...SAFARI, ...as(LUIS) }, "/")).toBe("a guest ");
    expect(await ask(HOME, { ...SAFARI, ...as(ANA) }, "/")).toBe("ana ");
    expect(await ask(HOME, { ...SAFARI, ...as("") }, "/order", "one chair")).toBe("a guest one chair");
    expect(JSON.stringify(maze.calls)).not.toContain(LUIS);

    // What one script does with what everybody has who is not logged in costs nobody their order.
    await ask("192.0.2.66", { "user-agent": "python-requests/2.32", ...as(NOBODY) }, OTHER_TRICKS[0]);
    expect(await ask(HOME, { ...SAFARI, ...as(NOBODY), "content-type": "text/plain" }, "/order", "one lamp")).toBe("a guest one lamp");
});

/** The website of the examples: it knows Ana and Luis by their session, sends everybody else from their account to where one logs in, and whoever types a wrong password back to there. */
function shopFor(maze: ReturnType<typeof fakeMaze>) {
    const sessions = new Map([[ANA, "ana"], [LUIS, "luis"]]);
    return async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        const { hostname, pathname } = new URL(request.url);
        if (hostname !== "shop.acme-store.com") {
            return maze.fetch(input, init);
        }
        const who = sessions.get(/(?:^|; )session=([^;]*)/.exec(request.headers.get("cookie") ?? "")?.[1] ?? "");
        if ((pathname === "/account" && who === undefined) || (pathname === "/login" && request.method === "POST")) {
            return new Response(null, { status: 302, headers: { location: pathname === "/login" ? "/login?wrong=1" : "/login" } });
        }
        return new Response(who ?? "a guest", { status: pathname.startsWith("/status-") ? 404 : 200, headers: { "content-type": "text/html", ...(who === undefined ? { "set-cookie": "guest=0a1b2c3d4e5f6a7b8c9d0e1f; Path=/" } : {}) } });
    };
}
const inEnv = { CANTIC_SITE_KEY: SITE_KEY, CANTIC_ENDPOINT: ENDPOINT };

it("your-own-traps.md, always for whoever isn't logged in", async () => {
    const TRAP = "/status-a91f07c3";
    const FROM_ELSEWHERE = { "sec-fetch-site": "cross-site" };
    const PICTURE = { ...FROM_ELSEWHERE, "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image" };
    for (const [words, isForAll] of [["isLoggedIn ? true", false], ['"/status-a91f07c3" ? "always" : false', true]] as const) {
        const maze = fakeMaze(pack({ doors: { knows: true }, logins: [], takes: ["shown", "certain", "also"] }));
        maze.mazeResponse = () => Response.json({ pass: true });
        vi.stubGlobal("fetch", shopFor(maze));
        const worker = workerIn("your-own-traps.md", words, ["export default", "export default"]);
        const ask = async (from: string, path: string, headers: Record<string, string>) => {
            const later: Promise<unknown>[] = [];
            const answer = await worker.fetch(visit(path, { ...headers, "cf-connecting-ip": from }), { ...inEnv, CANTIC_LOGIN_COOKIE: "session" }, { waitUntil: (task) => void later.push(task) });
            const text = await answer.text();
            await Promise.all(later);
            return text;
        };
        const ana = { ...SAFARI, cookie: `session=${ANA}` };
        expect(await ask(HOME, "/account", ana)).toBe("ana");
        // A picture on somebody else's page: her browser sends no login along with that.
        await ask(HOME, TRAP, { ...SAFARI, ...PICTURE });
        expect(await ask(HOME, "/account", ana), "a picture").toBe("ana");
        // A link there that she opens: with that it does.
        await ask(HOME, TRAP, { ...ana, ...FROM_ELSEWHERE });
        expect(await ask(HOME, "/account", ana), "a link").toBe(isForAll ? "" : "ana");
        // Whoever comes from nowhere is caught with a login as well.
        const luis = { ...CHROME, cookie: `session=${LUIS}` };
        await ask(OFFICE, TRAP, { ...luis, "sec-fetch-site": "none" });
        expect(await ask(OFFICE, "/account", luis)).toBe("");
        // And a script that says it was sent there, and shows no login, is out from then on.
        const script = { ...CHROME, "accept-language": "en-US,en;q=0.9" };
        await ask("192.0.2.66", TRAP, { ...script, ...FROM_ELSEWHERE });
        expect(await ask("192.0.2.66", "/account", { ...script, cookie: `session=${LUIS}` })).toBe("");
        vi.unstubAllGlobals();
    }
});

it("cloudflare.md, what a Worker written by hand has to tell and to pass on", async () => {
    const page = fs.readFileSync(new URL("../docs/cloudflare.md", import.meta.url), "utf8");
    const line = /await maze\.answered\(.*\);/.exec(page)?.[0] ?? "";
    expect(line).toContain("location");
    expect(line).toContain("[...answer.headers]");
    const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as new (...names: string[]) => (...given: unknown[]) => Promise<void>;
    for (const [tells, isNoticed] of [[new AsyncFunction("maze", "copy", "context", "answer", line), true], [new AsyncFunction("maze", "copy", "context", "answer", "await maze.answered(copy, context, answer.status);"), false]] as const) {
        const service = fakeMaze(pack({ doors: { knows: true }, logins: [], takes: ["shown", "certain", "also"] }));
        service.mazeResponse = () => Response.json({ pass: true });
        const shop = shopFor(service);
        const website: typeof shop = async (...asked) => {
            const its = await shop(...asked);
            its.headers.set("x-made-with", "our own shop");
            return its;
        };
        const maze = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: service.fetch, kind: "cloudflare", warn: vi.fn() });
        const ask = async (from: string, path: string, headers: Record<string, string>, body?: string) => {
            const later: Promise<unknown>[] = [];
            const copy = visit(path, headers, body === undefined ? "GET" : "POST", body);
            const stranger = async (address: string, method = "GET") => {
                const { status, headers: its, body: says } = await website(new URL(address, copy.url), { method });
                const kept = new Headers(its);
                kept.delete("set-cookie");
                return new Response(says, { status, headers: kept });
            };
            const context: MazeContext = { clientIp: from, answers: true, waitUntil: (task) => void later.push(task), own: async (address) => (await stranger(address)).status, outside: async (address, method) => stranger(address, method) };
            const shown = await maze.handle(copy.clone(), context);
            const answer = shown ?? (await website(copy));
            if (shown === null) {
                await tells(maze, copy, context, answer);
            }
            await Promise.all(later);
            return { by: shown === null ? "website" : "plugin", cookies: answer.headers.getSetCookie(), madeWith: answer.headers.get("x-made-with") };
        };
        await ask(HOME, "/", SAFARI);
        // What is made up says the same as the website's own pages, once some strangers were given those.
        for (const [at, path] of ["/", "/pricing", "/login", "/about"].entries()) {
            await ask(`192.0.2.${80 + at}`, path, SAFARI);
        }
        service.mazeResponse = () => answer("SECRET=fake_123", 200, [["content-type", "text/plain"]]);
        const { by: whose, madeWith } = await ask("192.0.2.90", "/.env", { "user-agent": "python-requests/2.32" });
        expect([whose, madeWith], line).toEqual(["plugin", isNoticed ? "our own shop" : null]);
        service.mazeResponse = () => Response.json({ pass: true });
        const script = { "user-agent": "python-requests/2.32", "content-type": "application/x-www-form-urlencoded" };
        const by: string[] = [];
        for (let time = 0; time < 40; time++) {
            by.push((await ask(OFFICE, "/login", script, `username=ana&password=wrong-${time}`)).by);
        }
        expect(by.includes("plugin"), line).toBe(isNoticed);

        // Whoever does something in a browser is given a cookie of ours, and none of the website's for strangers.
        const given: string[] = [];
        for (const path of ["/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", ...OTHER_TRICKS, "/", "/account"]) {
            given.push(...(await ask("192.0.2.70", path, CHROME)).cookies);
        }
        expect((await ask("192.0.2.70", "/", CHROME)).by).toBe("plugin");
        expect(given.filter((one) => one.startsWith("guest="))).toEqual([]);
        const [pair = ""] = given[0]?.split(";") ?? [];
        expect((await ask("192.0.2.71", "/", { ...CHROME, cookie: pair })).by, "on another network").toBe("plugin");
        expect((await ask("192.0.2.72", "/", CHROME)).by, "where it was taken off").toBe("website");
    }
});
