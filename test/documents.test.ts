// The code that stands in the documents for owners to copy, run as it stands there.

import * as fs from "node:fs";

import { afterEach, expect, it, vi } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { ENDPOINT, fakeMaze, OTHER_TRICKS, pack, SITE_KEY, visit } from "./helpers.js";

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
