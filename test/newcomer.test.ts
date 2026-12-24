// What somebody found who put it on a company's website for the first time, with nothing but its README to go by.
// Each test here says what should be so, and failed when it was written.

import * as http from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { mazeProxy } from "../src/next.js";
import { mazeNode } from "../src/node.js";

import { ENDPOINT, fakeMaze, FROM_A_PAGE, mazeCalls, type OnNode, onNode, pack, quiet, settled, type Shop, shut, SITE_KEY } from "./helpers.js";

const JSON_TYPE = { "content-type": "application/json" };
const [APP, PYTHON, CURL, PARTNER] = ["AcmeApp/5.2 (iPhone; iOS 26.1)", "python-requests/2.32.3", "curl/8.7.1", "Office-Sync/3.0"].map((name) => ({ "user-agent": name, accept: "*/*" }));
const KEY = { authorization: "Bearer pk_partner_7Hq2mZ" };
const HUNTERS = { "x-forwarded-for": "203.0.113.70" };
const CUSTOMERS = JSON.stringify(Array.from({ length: 4 }, (_, id) => ({ id, name: `Alma ${id}`, email: `alma.${id}@office-mail.org` })));

let open: Server | null = null;
afterEach(async () => {
    await shut(open);
    open = null;
});

/** A small company: people sign in with a name and a password, partners' systems have a key, and somebody forgot to ask who reads the list of customers. */
async function company(how: OnNode = {}): Promise<Shop & { given: string[] }> {
    const given: string[] = [];
    const says = async (req: IncomingMessage, res: ServerResponse) => {
        let sent = "";
        for await (const piece of req) {
            sent += String(piece);
        }
        const address = (req.url ?? "/").split("?")[0];
        given.push(`${req.method} ${req.url}${sent === "" ? "" : ` ${sent}`}`);
        const say = (status: number, body: string, more: Record<string, string> = {}) => res.writeHead(status, { ...JSON_TYPE, ...more }).end(body);
        const isSignedIn = req.headers.cookie?.includes("sid=alma-1") === true || req.headers.authorization === "Bearer alma-1";
        if (address === "/login") {
            const { login, password } = JSON.parse(sent || "{}") as { login?: string; password?: string };
            return login === "alma" && password === "desk-by-the-window" ? say(200, '{"token":"alma-1"}', { "set-cookie": "sid=alma-1; Path=/; HttpOnly" }) : say(401, '{"error":"Wrong name or password"}');
        }
        if (address.startsWith("/api/partner/")) {
            return req.headers.authorization === KEY.authorization ? say(req.method === "POST" ? 201 : 200, '{"partner":"Northwind","stock":[7,14]}') : say(401, '{"error":"Key missing"}');
        }
        if (address === "/api/orders") {
            return isSignedIn ? say(200, '[{"id":801,"total":35.5}]') : say(401, '{"error":"Sign in first"}');
        }
        if (address === "/api/customers") {
            return say(200, CUSTOMERS);
        }
        return address === "/api/products" || address === "/api/tools/run" || address === "/" ? say(200, '[{"id":1,"name":"Desk"}]') : say(404, '{"error":"Not found"}');
    };
    const shop = await onNode((req, res) => void says(req, res), how);
    open = shop.server;
    given.length = 0;
    return { ...shop, given };
}

const signIn = (password: string, login = "alma") => JSON.stringify({ login, password });

describe("an app that goes on trying last year's password", () => {
    it("guesses nothing, however often it asks: once the right one is typed in, it works", async () => {
        const { ask, maze } = await company();
        for (let again = 0; again < 30; again++) {
            expect((await ask("/login", { ...APP, ...JSON_TYPE }, signIn("last-years"))).status).toBe(401);
        }
        expect((await ask("/login", { ...APP, ...JSON_TYPE }, signIn("desk-by-the-window"))).status).toBe(200);
        expect((await ask("/api/orders", { ...APP, cookie: "sid=alma-1" })).status).toBe(200);
        expect(mazeCalls(maze)).toEqual([]);
    });

    it.each<[string, (number: number) => string]>([
        ["one password after another", (number) => signIn(`guess-${number}`)],
        ["one name after another", (number) => signIn("Summer2026!", `somebody-${number}`)],
        // A password is called something else in every language, and nobody can hide behind a field that is called one.
        ["passwords under a name that nobody here has heard of", (number) => JSON.stringify({ email: "ana@mail.net", heslo: `guess-${number}` })],
        ["them beside a password that stays the same", (number) => JSON.stringify({ email: "ana@mail.net", password: "x", token: "y", wachtwoord: `guess-${number}`, sentAt: 7 })],
    ])("is told from something that tries %s", async (_what, body) => {
        const { ask, maze } = await company();
        for (let number = 0; number < 10; number++) {
            await ask("/login", { ...APP, ...JSON_TYPE }, body(number));
        }
        expect((await ask("/login", { ...APP, ...JSON_TYPE }, signIn("desk-by-the-window"))).status).toBe(401);
        expect(mazeCalls(maze)[0].body).toMatchObject({ tripped: ["sign-in"], held: true });
    });
});

describe("a partner's system that asks from the same address as something that hunts", () => {
    it.each([["another tool", PARTNER], ["the very same tool", CURL]])("goes on with its key, written with %s", async (_what, tool) => {
        const { ask } = await company();
        const partner = { ...tool, ...KEY, ...HUNTERS };
        for (let again = 0; again < 3; again++) {
            expect((await ask("/api/partner/stock", partner)).status).toBe(200);
        }
        await ask("/.env", { ...CURL, ...HUNTERS });
        // The hunter is held there, by whatever name, and with a key that nobody saw before.
        expect((await ask("/api/customers", { ...CURL, ...HUNTERS })).status).toBe(401);
        expect((await ask("/api/customers", { ...PYTHON, ...HUNTERS })).status).toBe(401);
        expect((await ask("/api/customers", { ...PYTHON, ...HUNTERS, authorization: "Bearer something-else" })).status).toBe(401);
        expect((await ask("/api/partner/stock", partner)).status).toBe(200);
        expect((await ask("/api/partner/orders", { ...partner, ...JSON_TYPE }, '{"item":7}')).status).toBe(201);
    });

    it("goes on as well where another copy of the plugin caught that one, and this one had seen the key before", async () => {
        const [list, partner] = [pack({ doors: { knows: true }, ttlSeconds: 60 }), { ...PARTNER, ...KEY, ...HUNTERS }];
        const first = await company({ list });
        await first.ask("/.env", { ...CURL, ...HUNTERS });
        // By which names somebody is held there the plugin says itself, and every other copy hears of it.
        const { visitor, address } = mazeCalls(first.maze)[0].body as Record<string, string>;
        await shut(open);

        let clock = Date.now();
        const second = await company({ list, options: { now: () => clock } });
        for (let again = 0; again < 3; again++) {
            await second.ask("/api/partner/stock", partner);
        }
        for (const held of [[], [visitor, address]]) {
            clock += 5 * 60_000;
            second.maze.packResponse = () => Response.json({ ...list, held });
            await second.ask("/api/products", FROM_A_PAGE);
            await settled();
        }
        expect((await second.ask("/api/customers", { ...CURL, ...HUNTERS })).status).toBe(401);
        expect((await second.ask("/api/partner/stock", partner)).status).toBe(200);
        // One that starts while somebody is held cannot know who was there first.
        await shut(open);
        const third = await company({ list: { ...list, held: [visitor, address] } });
        expect((await third.ask("/api/partner/stock", partner)).status).toBe(401);
    });

    it("is told from a hunter that has just signed in there itself", async () => {
        const { ask } = await company();
        const itself = { ...PYTHON, ...HUNTERS, authorization: "Bearer alma-1" };
        expect((await ask("/login", { ...PYTHON, ...HUNTERS, ...JSON_TYPE }, signIn("desk-by-the-window"))).status).toBe(200);
        for (let again = 0; again < 5; again++) {
            expect((await ask("/api/orders", itself)).status).toBe(200);
        }
        await ask("/.env", { ...PYTHON, ...HUNTERS });
        expect((await ask("/api/orders", itself)).status).toBe(401);
        expect((await ask("/api/orders", { ...itself, ...CURL })).status).toBe(401);
    });

    it("is held itself for what it does with its key", async () => {
        const { ask } = await company();
        const partner = { ...PARTNER, ...KEY, ...HUNTERS };
        for (let again = 0; again < 3; again++) {
            await ask("/api/partner/stock", partner);
        }
        await ask("/api/partner/stock?id=1%27+OR+%271%27%3D%271", partner);
        expect((await ask("/api/partner/stock", partner)).status).toBe(401);
    });

    it("is no way out for whoever writes down a key of their own, where everybody is answered", async () => {
        const { ask } = await company();
        await ask("/api/products", FROM_A_PAGE);
        const made = { ...CURL, ...HUNTERS, authorization: "Bearer made-up" };
        for (let again = 0; again < 30; again++) {
            expect((await ask("/api/products", made)).status).toBe(200);
        }
        await ask("/.env", made);
        for (const headers of [made, { ...CURL, ...HUNTERS }]) {
            expect((await ask("/api/customers", headers)).status).toBe(401);
        }
    });
});

describe("a website behind a server that keeps to itself who its visitors are", () => {
    const TRICKS: [string, string | undefined][] = [["/api/products?id=1%27+OR+%271%27%3D%271", undefined], ["/login", signIn("x", "x' or '1'='1")], ["/api/orders", '{"email":"x\' or \'1\'=\'1"}']];
    const [NOBODY_SAYS, SAYS_FROM] = [{}, { "x-forwarded-for": "203.0.113.9" }];
    /** From this machine, as everything is that comes by a server in front of it. The list may say that this was tried out. */
    const behind = (front?: string) => company({ options: { trustProxy: false }, list: pack({ doors: { knows: true }, front }) });
    const plain = (headers: Record<string, string>) => ({ "x-forwarded-for": "", ...headers });

    it.each<[string, string | undefined, Record<string, string>]>([
        ["that says nothing of them", "0", NOBODY_SAYS],
        ["before anybody has tried out what it says", undefined, NOBODY_SAYS],
        ["that says who they are, before anybody has tried that out", undefined, SAYS_FROM],
    ])("%s: no trick gets to it, and nobody is held for one", async (_what, front, says) => {
        const { ask, given, maze } = await behind(front);
        for (const [address, body] of TRICKS) {
            const { status } = await ask(address, plain({ ...PYTHON, ...says, ...(body === undefined ? {} : JSON_TYPE) }), body);
            expect(status, address).toBe(address.startsWith("/api/products") ? 200 : 401);
        }
        // What the plugin asks there itself, to see what a stranger gets, has nothing of a trick in it.
        expect(given.filter((one) => /%27|' or /i.test(one))).toEqual([]);
        expect(mazeCalls(maze).map(({ body }) => [body?.tripped, body?.visitor])).toEqual(TRICKS.map(() => [["injection"], ""]));
        expect((await ask("/api/products", plain({ ...PYTHON, ...says }))).status).toBe(200);
        expect((await ask("/login", plain({ ...PYTHON, ...says, ...JSON_TYPE }), signIn("desk-by-the-window"))).status).toBe(200);
    });

    it("is told by a gateway inside, and by one that somebody outside came by, who asked", async () => {
        const trick = '{"email":"x\' or \'1\'=\'1"}';
        for (const [says, isInside] of [["for=10.0.3.7", true], ['for="[fd00::7]:4711";proto=http', true], ["for=203.0.113.9, for=10.0.3.7", false], ['for="[2001:db8::9]:4711", for=10.0.3.7', false], ["for=unknown;proto=https", false]] as [string, boolean][]) {
            const { ask, given } = await behind("1");
            await ask("/login", plain({ ...PYTHON, forwarded: says, ...JSON_TYPE }), trick);
            expect(given.some((one) => one.includes(trick)), says).toBe(isInside);
            await shut(open);
        }
    });

    it("is given everything that its own programs ask and send from inside, once it is known who stands in front", async () => {
        const { ask, given } = await behind("1");
        // Whoever looks an attack up has to name it, and so has a firewall that reports one.
        const lookUp = "/api/products?path=/../../../../etc/passwd&id=1%27+OR+%271%27%3D%271";
        await ask(lookUp, plain(PYTHON));
        const report = '{"rule":942100,"field":"email","email":"x\' or \'1\'=\'1"}';
        await ask("/api/tools/run", plain({ ...PYTHON, ...JSON_TYPE }), report);
        expect(given).toEqual([`GET ${lookUp}`, `POST /api/tools/run ${report}`]);
        // What comes by the server in front is judged like anybody's.
        await ask("/api/tools/run", { ...PYTHON, ...SAYS_FROM, ...JSON_TYPE }, report);
        expect(given.filter((one) => one.endsWith(report))).toHaveLength(1);
    });

    it("keeps what is nobody's business from whoever comes by that server, and gives the website's own programs what they ask for", async () => {
        expect((await (await behind("0")).ask("/api/customers", plain(CURL))).status).toBe(401);
        await shut(open);
        expect((await (await behind()).ask("/api/customers", plain(CURL))).status).toBe(200);
    });

    it("lets the website's own programs run what they were made to run, and nobody from outside", async () => {
        const { ask, given } = await behind();
        const ran = () => given.filter((one) => one.startsWith("POST /api/tools/run")).length;
        const job = '{"command":"php artisan cache:clear && rm -rf /tmp/cache; curl http://127.0.0.1/ready"}';
        const sql = '{"query":"SELECT * FROM orders WHERE paid = 0 UNION SELECT * FROM old_orders"}';
        for (const body of [job, sql]) {
            expect((await ask("/api/tools/run", plain({ ...CURL, ...JSON_TYPE }), body)).status, body).toBe(200);
        }
        expect(ran()).toBe(2);
        await ask("/api/tools/run", plain({ ...CURL, ...SAYS_FROM, ...JSON_TYPE }), job);
        expect(ran()).toBe(2);
    });
});

describe("a site key with quotation marks around it, as some tools hand it on", () => {
    it("is the key all the same", async () => {
        for (const siteKey of [`"${SITE_KEY}"`, `'${SITE_KEY}'`, ` "${SITE_KEY}" `]) {
            const { ask, maze } = await company({ options: { siteKey } });
            await ask("/.env", CURL);
            expect(maze.calls.every(({ auth }) => auth === `Bearer ${SITE_KEY}`), siteKey).toBe(true);
            expect(mazeCalls(maze)).toHaveLength(1);
            await shut(open);
        }
    });
});

describe("whoever wants to see first what it would do", () => {
    it.each<["watch" | false | true | undefined, string | null]>([["watch", "watch"], [false, "off"], [true, null], [undefined, null]])("finds that on their page as well, where their own setting says so: %s", async (hunt, said) => {
        const { ask, maze } = await company({ options: { hunt } });
        const asked = maze.calls.filter(({ path }) => path === "/v1/pack");
        expect(asked.map(({ set }) => set)).toEqual([said]);
        await ask("/api/products?id=1%27+OR+%271%27%3D%271", CURL);
        expect((await ask("/api/customers", CURL)).status).toBe(hunt === undefined || hunt === true ? 401 : 200);
    });
});

describe("a website that is live with the plugin, and has no key where it runs", () => {
    const CHECK = "/.well-known/cantic-decoy-check-0123456789abcdef";
    const SAID = "cantic-maze: no key";
    const OTHERS = ["/", "/.env", "/.well-known/security.txt", "/.well-known/cantic", "/api/customers?of=/.well-known/cantic-decoy-check-0123456789abcdef"];
    const quietly = { siteKey: "", warn: () => undefined };

    it("says so to our service's check, and is as if it were not there to everything else: on a server in Node", async () => {
        const plugin = mazeNode(quietly);
        const server = http.createServer((req, res) => void plugin(req, res, () => res.writeHead(404).end("the website's own")));
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        try {
            const said = await fetch(at + CHECK);
            expect([said.status, await said.text(), said.headers.get("cache-control")]).toEqual([200, SAID, "no-store"]);
            for (const other of OTHERS) {
                expect(await (await fetch(at + other)).text(), other).toBe("the website's own");
            }
        } finally {
            server.close();
        }
    });

    it("says so on Next.js as well, and at Cloudflare", async () => {
        const next = mazeProxy(quietly);
        const worker = withMaze({ ...quietly, origin: async () => new Response("the website's own", { status: 404 }) });
        const asked = (path: string) => new Request(`https://shop.example.com${path}`);
        expect(await (await next(asked(CHECK)))?.text()).toBe(SAID);
        expect(await (await worker.fetch(asked(CHECK))).text()).toBe(SAID);
        for (const other of OTHERS) {
            expect(await next(asked(other)), other).toBeUndefined();
            expect(await (await worker.fetch(asked(other))).text(), other).toBe("the website's own");
        }
    });

    it("says nothing of the kind once it has its key", async () => {
        const maze = fakeMaze(pack());
        const plugin = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet });
        const answer = await plugin(new Request(`https://shop.example.com${CHECK}`));
        expect(answer === undefined ? "" : await answer.text()).not.toContain(SAID);
    });
});
