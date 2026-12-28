// Whether a visitor is locked out right now, for the addresses that a website keeps away from the plugin (isHeld): its sign-in by SAML, say. That is only looked up. Nothing of such a
// request is judged, counted or told to anybody.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import withWorker, { withMaze, type WorkerContext, type WorkerEnv } from "../src/cloudflare.js";
import { ASK_HEADER, createMaze, DOOR_HEADER, HOLD_COUNTED_MS, HOLD_MS, HOLD_PERSON_MS, type MazeContext, type MazeOptions, type Pack, TEST_HEADER } from "../src/core.js";
import { cookiesIn } from "../src/small.js";
import { ENDPOINT, fakeMaze, mazeCalls, OTHER_TRICKS, pack, settled, sha256, SITE_KEY, visit, warmed, within } from "./helpers.js";

type Said = Record<string, string>;
const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
const TRICKS = [TRICK, ...OTHER_TRICKS];
const PYTHON: Said = { "user-agent": "python-requests/2.32" };
const CHROME: Said = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const FIREFOX: Said = { ...CHROME, "user-agent": "Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0" };
/** What the browser says of the form that an identity provider has it send back here. */
const FROM_THE_PROVIDER: Said = { ...CHROME, "sec-fetch-site": "cross-site", origin: "https://login.provider.example", "content-type": "application/x-www-form-urlencoded" };
const ASSERTION = "SAMLResponse=PHNhbWxwOlJlc3BvbnNlPg%3D%3D&RelayState=%2Fcourses";
const [HERE, ELSEWHERE] = ["203.0.113.9", "198.51.100.44"];
const MINUTE = 60_000;

interface Way {
    list?: Partial<Pack>;
    options?: Partial<MazeOptions>;
    clock?: { at: number };
}

/** One copy of the plugin on a website that has a page at "/", at "/pricing" and at "/courses", and nothing else. */
function copy({ list = {}, options = {}, clock = { at: Date.now() } }: Way = {}) {
    const maze = fakeMaze(pack({ ttlSeconds: 60, lets: true, logins: [], doors: { knows: true }, ...list }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const warnings: string[] = [];
    const itself = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock.at, warn: (said) => warnings.push(said), ...options });
    const plugin = warmed(itself);
    const page = (pathname: string) => new Response(`<h1>${pathname}</h1>`, { status: ["/", "/pricing", "/courses"].includes(pathname) ? 200 : 404, headers: { "content-type": "text/html" } });
    /** Who answers a request, the website or the plugin, and the cookies that come with it. */
    async function comes(from: string, path: string, headers: Said = PYTHON, method = "GET") {
        clock.at += 20;
        const request = visit(path, headers, method);
        const context: MazeContext = { clientIp: from, answers: true, own: async (pathname) => page(pathname).status, outside: async (pathname) => page(pathname) };
        const shown = await plugin.handle(request, context);
        if (shown !== null) {
            return { by: "plugin", cookies: shown.headers.getSetCookie().map((line) => line.split(";")[0]) };
        }
        await plugin.answered(request, context, page(new URL(request.url).pathname).status, [], false, "text/html");
        return { by: "website", cookies: [] };
    }
    const ask = async (from: string, path: string, headers?: Said, method?: string) => (await comes(from, path, headers, method)).by;
    /** Somebody in a browser does what takes three things to be shut out for. */
    const hunts = async (from: string, headers: Said) => {
        for (const trick of TRICKS) {
            await ask(from, trick, headers);
        }
    };
    const isHeld = (from: string, headers: Said = PYTHON, path = "/saml/login", method = "GET", body?: string) => itself.isHeld(visit(path, headers, method, body), { clientIp: from });
    /** The service says this from now on, and enough time goes by for it to be asked. */
    const says = (next: Partial<Pack>) => {
        maze.packResponse = () => Response.json(pack({ ttlSeconds: 60, lets: true, logins: [], doors: { knows: true }, ...next }));
        clock.at += 61_000;
    };
    return { ask, comes, hunts, isHeld, says, maze, warnings, clock };
}

const nameOf = async (from: string, { "user-agent": agent }: Said, kind = "") => (await sha256(`cantic-decoy-visitor:${SITE_KEY}:${from}\n${agent}${kind}`)).slice(0, 16);
/** What the service was sent, but for the question for its list. */
const toldOf = ({ maze }: ReturnType<typeof copy>) => maze.calls.filter((call) => call.path !== "/v1/pack");

describe("whoever is locked out", () => {
    it("is so at any address from the moment they are caught, and nobody else is", async () => {
        const { ask, isHeld } = copy();
        await ask(HERE, "/pricing");
        expect(await isHeld(HERE)).toBe(false);
        await ask(HERE, TRICK);
        for (const [path, method] of [["/saml/login", "GET"], ["/saml/acs", "POST"], ["/", "HEAD"], ["/pricing?x=1", "GET"], ["/api/export", "DELETE"]]) {
            expect(await isHeld(HERE, PYTHON, path, method), `${method} ${path}`).toBe(true);
        }
        expect(await isHeld(ELSEWHERE)).toBe(false);
        expect(await isHeld(HERE, CHROME), "a person at the same address").toBe(false);
    });

    it("is so at an address that the plugin is to leave alone", async () => {
        const { ask, isHeld } = copy({ options: { never: ["/saml/"] } });
        await ask(HERE, TRICK);
        expect(await ask(HERE, "/saml/login"), "the plugin does").toBe("website");
        expect(await isHeld(HERE)).toBe(true);
    });

    it("is so in their browser, whichever website had it send something", async () => {
        const { ask, hunts, isHeld } = copy();
        await ask(HERE, "/", CHROME);
        await hunts(HERE, CHROME);
        expect(await isHeld(HERE, CHROME)).toBe(true);
        expect(await isHeld(HERE, FROM_THE_PROVIDER, "/saml/acs", "POST", ASSERTION)).toBe(true);
        expect(await isHeld(HERE, { ...CHROME, "sec-fetch-mode": "no-cors", "sec-fetch-dest": "iframe" }), "and whatever part of a page it is for").toBe(true);
        expect(await isHeld(HERE, FIREFOX), "a colleague's browser").toBe(false);
        expect(await isHeld(ELSEWHERE, FROM_THE_PROVIDER, "/saml/acs", "POST", ASSERTION)).toBe(false);
    });

    it("is not in a browser that only another website had send something, however much that was", async () => {
        const { ask, hunts, isHeld } = copy();
        const picture: Said = { ...CHROME, "sec-fetch-site": "cross-site", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image" };
        await hunts(HERE, picture);
        expect(await ask(HERE, "/pricing?x=1", picture), "what is sent like that is held apart").toBe("plugin");
        for (const headers of [CHROME, picture, FROM_THE_PROVIDER]) {
            expect(await isHeld(HERE, headers)).toBe(false);
        }
    });

    it("is so by a mark of the plugin's, from wherever they come, but for signing in anew", async () => {
        const { ask, comes, isHeld } = copy();
        await ask(HERE, TRICK);
        const [mark = ""] = (await comes(HERE, "/pricing?x=1")).cookies;
        expect(mark).not.toBe("");
        const again: Said = { "user-agent": "curl/8.7.1", cookie: mark };
        expect(await isHeld(ELSEWHERE, again)).toBe(true);
        expect(await isHeld(ELSEWHERE, { ...CHROME, cookie: mark })).toBe(true);
        // Somebody else may have used the same computer before them.
        expect(await isHeld(ELSEWHERE, { ...FROM_THE_PROVIDER, cookie: mark }, "/auth/login", "POST", ASSERTION)).toBe(false);
        expect(await isHeld(ELSEWHERE, { ...again, cookie: `${mark}x` })).toBe(false);
    });

    it("is so until their time is over, however often that is asked, and not a moment longer", async () => {
        for (const [headers, forMs] of [[CHROME, HOLD_PERSON_MS], [PYTHON, HOLD_MS]] as [Said, number][]) {
            const { ask, hunts, isHeld, clock } = copy();
            await hunts(HERE, headers);
            const since = clock.at;
            for (const part of [0.25, 0.5, 0.75, 0.99]) {
                clock.at = since + part * forMs;
                expect(await isHeld(HERE, headers), `${part}`).toBe(true);
            }
            clock.at = since + forMs + 1000;
            expect(await isHeld(HERE, headers)).toBe(false);
            expect(await ask(HERE, "/pricing?x=1", headers)).toBe("website");
        }
    });

    it("is not any more once the owner lets them go, or lets everybody go", async () => {
        for (const letsGo of [(at: number) => ({ letGo: Math.floor(at / 1000) }), () => ({ watch: true })]) {
            const { ask, isHeld, says, clock } = copy();
            await ask(HERE, TRICK);
            clock.at += MINUTE;
            expect(await isHeld(HERE)).toBe(true);
            says(letsGo(clock.at));
            expect(await isHeld(HERE)).toBe(false);
        }
    });

    it("is not where all that they are held for turns out to have been the website's own fault", async () => {
        const { ask, isHeld, clock } = copy({ list: { doors: { knows: true, settled: false } } });
        const parts = Array.from({ length: 8 }, (_, at) => `/api/part-${"abcdefgh"[at]}`);
        const goesThrough = async (person: number) => {
            for (const part of parts) {
                await ask(`192.0.2.${person}`, part, { ...PYTHON, cookie: `session=of-${person}` });
            }
        };
        const first = () => isHeld("192.0.2.1", { ...PYTHON, cookie: "session=of-1" });
        await goesThrough(1);
        expect(await first()).toBe(true);
        for (const person of [2, 3, 4, 5]) {
            await goesThrough(person);
        }
        clock.at += 3 * MINUTE;
        expect(await first()).toBe(false);
    });
});

describe("somebody whom the website only refused things", () => {
    const missing = Array.from({ length: 60 }, (_, nth) => `/list/page-${"abcdefghijklmnopqrstuvwxyz"[nth % 26]}${"abc"[Math.floor(nth / 26)]}-gone`);

    it("is let through in a browser, because signing in is how they get back, and is not as a program", async () => {
        for (const [headers, should] of [[CHROME, false], [PYTHON, true]] as [Said, boolean][]) {
            const { ask, isHeld } = copy();
            for (const address of missing) {
                await ask(HERE, address, headers);
            }
            expect(await ask(HERE, "/pricing?x=1", headers), "they are locked out").toBe("plugin");
            expect(await isHeld(HERE, headers), String(headers["user-agent"])).toBe(should);
        }
    });

    it("is locked out in a browser as well where they did more than that, here or at another copy", async () => {
        const { ask, hunts, isHeld, says } = copy();
        for (const address of missing) {
            await ask(HERE, address, CHROME);
        }
        expect(await isHeld(HERE, CHROME)).toBe(false);
        const name = await nameOf(HERE, CHROME, "\nbrowser");
        says({ held: [name], light: [name] });
        expect(await isHeld(HERE, CHROME), "the other one holds them for no more").toBe(false);
        says({ held: [name] });
        expect(await isHeld(HERE, CHROME)).toBe(true);
        says({});
        expect(await isHeld(HERE, CHROME)).toBe(false);
        await hunts(HERE, CHROME);
        expect(await isHeld(HERE, CHROME)).toBe(true);
    });
});

describe("asking", () => {
    it("judges nothing: whatever stands in the request, nobody is held for it", async () => {
        let isAsked = 0;
        const site = copy({ options: { tripwires: ["/trap"], isAttacker: () => (isAsked++, true) } });
        for (const headers of [PYTHON, CHROME]) {
            for (const path of [...TRICKS, "/.env", "/trap", "/api/admin/users", "/%2e%2e/%2e%2e/etc/passwd"]) {
                expect(await site.isHeld(HERE, headers, path), path).toBe(false);
                expect(await site.isHeld(HERE, { ...headers, "content-type": "application/x-www-form-urlencoded" }, path, "POST", "q=1+union+select+1,2,3--"), path).toBe(false);
            }
        }
        expect(isAsked).toBe(0);
        expect(toldOf(site)).toEqual([]);
        const other = copy();
        await other.isHeld(HERE, PYTHON, TRICK);
        expect(await other.ask(HERE, "/pricing?x=1")).toBe("website");
    });

    /** Some of all that the plugin counts and remembers: who answered each request, and what the service was told. */
    async function aDay(isAskedInBetween: boolean) {
        const site = copy({ options: { tripwires: ["/trap"] } });
        const by: string[] = [];
        const began = site.clock.at;
        let nth = 0;
        /** Questions about whoever comes next, about others at the same address, and about somebody behind a proxy that keeps them to itself. */
        const between = async (from: string, headers: Said) => {
            for (let time = 0; isAskedInBetween && time < 100; time++) {
                const path = [TRICK, "/trap", "/.env", `/list/gone-${nth}`, "/saml/acs"][time % 5];
                const another = { ...CHROME, "user-agent": `Mozilla/5.0 Browser/${nth} ${time}` };
                await site.isHeld(time % 7 === 6 ? "10.0.0.5" : from, [headers, another, CHROME][time % 3], path, time % 2 === 0 ? "GET" : "POST");
                nth++;
            }
        };
        const step = async (from: string, path: string, headers: Said) => {
            await between(from, headers);
            by.push(`${path} ${await site.ask(from, path, headers)}`);
        };
        // As long as no browser has said where its request came from, one that does not say so is a browser all the same, as on a website without https.
        for (const trick of TRICKS) {
            await step("192.0.2.9", trick, { "user-agent": CHROME["user-agent"] });
            await step("192.0.2.9", "/pricing?x=1", { "user-agent": CHROME["user-agent"] });
        }
        // Two tricks in a browser are not enough, and the third is. An hour later it is over.
        await step("192.0.2.1", TRICKS[0], CHROME);
        await step("192.0.2.1", TRICKS[1], CHROME);
        await step("192.0.2.1", "/pricing?x=1", CHROME);
        await step("192.0.2.1", TRICKS[2], CHROME);
        await step("192.0.2.1", "/pricing?x=1", CHROME);
        // One address after the other that is not there, until that is enough.
        for (let at = 0; at < 24; at++) {
            await step("192.0.2.2", `/api/part-${"abcdefghijklmnopqrstuvwx"[at]}`, PYTHON);
        }
        // Seven browsers at one address are no crowd yet: whoever is held there stays held.
        await step("192.0.2.3", TRICK, PYTHON);
        for (let at = 0; at < 7; at++) {
            await step("192.0.2.3", "/", { ...CHROME, "user-agent": `Mozilla/5.0 Browser/${at}` });
        }
        await step("192.0.2.3", "/pricing?x=1", { "user-agent": "another/1.0" });
        site.clock.at = began + 50 * MINUTE;
        await step("192.0.2.1", "/pricing?x=1", CHROME);
        site.clock.at = began + HOLD_PERSON_MS + 2 * MINUTE;
        await step("192.0.2.1", "/pricing?x=1", CHROME);
        await step("192.0.2.3", "/pricing?x=1", PYTHON);
        return { by, told: toldOf(site).map(({ path, body }) => [path, body]), warnings: site.warnings };
    }

    it("changes nothing: the same day goes the same way with a hundred questions before each request", async () => {
        const [without, with_] = [await aDay(false), await aDay(true)];
        expect(new Set(without.by.map((one) => one.split(" ").at(-1)))).toEqual(new Set(["website", "plugin"]));
        expect(without.told.length).toBeGreaterThan(5);
        expect(with_).toEqual(without);
    });

    it("speaks for nobody: whether the website's visitors can be told apart is only learnt from those who come", async () => {
        const site = copy();
        for (let time = 0; time < 100; time++) {
            await site.isHeld("10.0.0.5", CHROME);
        }
        await site.isHeld(ELSEWHERE, CHROME);
        expect(site.warnings).toEqual([]);
        for (let time = 0; time < 25; time++) {
            await site.ask("10.0.0.5", "/", CHROME);
        }
        expect(site.warnings).toEqual([expect.stringContaining("locks out nobody yet")]);
    });

    it("makes nobody known: a program that was only asked about is as new to the plugin as before", async () => {
        const lists = async (isAsked: boolean) => {
            const site = copy({ list: { ttlSeconds: 300 } });
            await site.ask(HERE, TRICK);
            site.clock.at += 15_000;
            await (isAsked ? site.isHeld(ELSEWHERE, { "user-agent": "tool/1" }) : undefined);
            await site.ask(ELSEWHERE, "/", { "user-agent": "tool/1" });
            await settled();
            return site.maze.calls.filter((call) => call.path === "/v1/pack").length;
        };
        // While somebody is held a newer list is fetched for whoever is new, because it may be the same one under another name.
        expect(await lists(false)).toBe(2);
        expect(await lists(true)).toBe(2);
    });

    it("tells the service nothing of the request: all that goes out is the plugin's own question for its list", async () => {
        const site = copy({ options: { log: true } });
        await site.ask(HERE, TRICK);
        const before = [toldOf(site).length, site.warnings.length];
        for (let time = 0; time < 20; time++) {
            site.clock.at += 61_000;
            await site.isHeld(HERE, { ...PYTHON, cookie: "session=Zk3vQ8xW1pLr6TnY4sBd" }, "/saml/acs", "POST", ASSERTION);
            await site.isHeld(ELSEWHERE, FROM_THE_PROVIDER, "/saml/acs", "POST", ASSERTION);
        }
        expect(toldOf(site)).toHaveLength(before[0]);
        const said = site.warnings.slice(before[1]);
        expect(said.length).toBeGreaterThan(10);
        expect(said.filter((line) => !line.startsWith(`Cantic Maze sends GET ${ENDPOINT}/v1/pack (with your site key, x-decoy-client: `))).toEqual([]);
        expect(said.join()).not.toMatch(/saml|Zk3v|203\.0\.113|198\.51|python|Chrome/i);
    });

    it("leaves what was sent with the request for whoever it is passed on to", async () => {
        const { ask, isHeld } = copy();
        await ask(HERE, TRICK);
        const request = visit("/saml/acs", FROM_THE_PROVIDER, "POST", ASSERTION);
        expect(await createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fakeMaze().fetch }).isHeld(request, { clientIp: HERE })).toBe(false);
        expect(request.bodyUsed).toBe(false);
        expect(await request.text()).toBe(ASSERTION);
        expect(await isHeld(HERE)).toBe(true);
    });
});

describe("nobody is locked out", () => {
    const held = async (more: Way = {}) => {
        const list = { held: [await nameOf(HERE, PYTHON)], ...more.list };
        return copy({ ...more, list });
    };

    it("where the website only watches, or leaves its own addresses alone", async () => {
        for (const way of [{ list: { watch: true } }, { options: { hunt: "watch" as const } }, { options: { hunt: false } }, { list: { hunt: false } }]) {
            const site = await held(way);
            await site.ask(HERE, TRICK);
            expect(await site.isHeld(HERE), JSON.stringify(way)).toBe(false);
        }
        expect(await (await held()).isHeld(HERE)).toBe(true);
    });

    it("and nobody waits to be told so, where the website's own setting has nobody held", async () => {
        for (const hunt of [false, "watch"] as const) {
            // Whoever waited would wait for a minute here, and the test for ever.
            const site = copy({ options: { hunt, timeoutMs: 60_000 } });
            site.maze.packResponse = () => new Promise<Response>(() => undefined);
            expect(await site.isHeld(HERE), String(hunt)).toBe(false);
        }
    });

    it("who is left alone anyway: search engines, the owner's scanners, the service itself, and whoever shows a cookie that the owner listed", async () => {
        const scanner = await held({ options: { scanners: [HERE] } });
        expect(await scanner.isHeld(HERE)).toBe(false);
        const known = await held({ list: { known: "7" } });
        const doFetch = known.maze.fetch;
        const engine = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: (async (input: RequestInfo | URL, init?: RequestInit) => (String(input).includes("/v1/known/") ? Response.json({ version: "7", ranges: ["203.0.113.0/27"] }) : doFetch(input, init))) as typeof fetch });
        await engine.matches("/");
        await settled();
        expect(await engine.isHeld(visit("/saml/login", PYTHON), { clientIp: HERE })).toBe(false);
        const site = await held({ options: { sessionCookies: ["staff"] } });
        const [asks, tests] = [await sha256(`cantic-decoy-ask:${SITE_KEY}`), await sha256(`cantic-decoy-test:${SITE_KEY}`)];
        for (const [name, value, should] of [[ASK_HEADER, asks, false], [DOOR_HEADER, asks, false], [TEST_HEADER, tests, false], ["cookie", "staff=1", false], [ASK_HEADER, "made up", true], [TEST_HEADER, "made up", true], ["cookie", "other=1", true]] as [string, string, boolean][]) {
            expect(await site.isHeld(HERE, { ...PYTHON, [name]: value }), `${name}: ${value.slice(0, 8)}`).toBe(should);
        }
    });

    it("whom nobody can tell from others", async () => {
        const site = await held();
        await site.isHeld(ELSEWHERE);
        for (const context of [{}, { clientIp: "" }, { clientIp: "10.0.0.5" }, { clientIp: HERE, vouched: false }]) {
            expect(await createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: site.maze.fetch, warn: () => undefined }).isHeld(visit("/saml/login", PYTHON), context), JSON.stringify(context)).toBe(false);
        }
        // Many people in one office are nobody's address, and none of them is held by the name of a browser that others have as well.
        const office = await held({ list: { held: [await nameOf(HERE, CHROME, "\nbrowser")] } });
        expect(await office.isHeld(HERE, CHROME)).toBe(true);
        for (let nth = 0; nth < 8; nth++) {
            await office.ask(HERE, "/", { ...CHROME, "user-agent": `Mozilla/5.0 Browser/${nth}` });
        }
        expect(await office.isHeld(HERE, CHROME)).toBe(false);
    });

    it("whenever something goes wrong, and nothing of that is thrown", async () => {
        const broken: ((site: Awaited<ReturnType<typeof held>>) => void)[] = [
            ({ maze }) => (maze.packResponse = () => Promise.reject(new Error("no network"))),
            ({ maze }) => (maze.packResponse = () => new Response("", { status: 503 })),
            ({ maze }) => (maze.packResponse = () => new Response("not json")),
            ({ maze }) => (maze.packResponse = () => new Response("", { status: 401 })),
            ({ maze }) => (maze.packResponse = () => Response.json({ status: "building", watch: false }, { status: 202 })),
        ];
        for (const [nth, breaks] of broken.entries()) {
            const site = await held();
            breaks(site);
            expect(await site.isHeld(HERE), String(nth)).toBe(false);
        }
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: (await held()).maze.fetch, warn: () => undefined });
        expect(await plugin.isHeld({ url: "no address", method: "GET", headers: new Headers() } as Request, { clientIp: HERE })).toBe(false);
        expect(await plugin.isHeld({} as Request)).toBe(false);
        // A plugin without a key does nothing at all.
        expect(await createMaze({ siteKey: "", warn: () => undefined }).isHeld(visit("/saml/login"), { clientIp: HERE })).toBe(false);
    });
});

describe("a hold of another copy's", () => {
    it("is known at the first question, also to a copy that has only just started", async () => {
        const site = copy({ list: { held: [await nameOf(HERE, PYTHON)] } });
        site.maze.packResponse = ((at) => () => new Promise<Response>((resolve) => setTimeout(() => resolve(at() as Response), 20)))(site.maze.packResponse);
        expect(await site.isHeld(HERE)).toBe(true);
        expect(site.maze.calls.map(({ path }) => path)).toEqual(["/v1/pack"]);
    });

    it("is waited for once the list has run out, both when somebody comes on it and when they go", async () => {
        const site = copy();
        const name = await nameOf(HERE, PYTHON);
        expect(await site.isHeld(HERE)).toBe(false);
        site.says({ held: [name] });
        expect(await site.isHeld(HERE)).toBe(true);
        site.says({});
        expect(await site.isHeld(HERE)).toBe(false);
        const lists = site.maze.calls.length;
        await site.isHeld(HERE);
        expect(site.maze.calls, "and is asked for no sooner than that").toHaveLength(lists);
    });

    it("goes by what somebody is signed in with as well, wherever they come from", async () => {
        const session = "Zk3vQ8xW1pLr6TnY4sBd";
        const site = copy({ list: { ttlSeconds: 10, logins: [(await sha256(`cantic-decoy-login:${SITE_KEY}:${session}`)).slice(0, 16)] } });
        expect(await site.isHeld(ELSEWHERE, { ...PYTHON, cookie: `sid=${session}` })).toBe(true);
        expect(await site.isHeld(ELSEWHERE, PYTHON)).toBe(false);
        // That it was asked holds nobody here: with the next list it is over.
        site.maze.packResponse = () => Response.json(pack({ ttlSeconds: 60, logins: [] }));
        site.clock.at += 11_000;
        expect(await site.isHeld(ELSEWHERE, { ...PYTHON, cookie: `sid=${session}` })).toBe(false);
    });

    it("lets somebody in a browser sign in anew whom nothing but their login is held against: it may have been taken from them", async () => {
        const session = "Zk3vQ8xW1pLr6TnY4sBd";
        const logins = [(await sha256(`cantic-decoy-login:${SITE_KEY}:${session}`)).slice(0, 16)];
        const site = copy({ list: { logins } });
        const theirs = { ...CHROME, cookie: `sid=${session}` };
        expect(await site.ask(ELSEWHERE, "/pricing?x=1", theirs), "until then they are locked out").toBe("plugin");
        expect(await site.isHeld(ELSEWHERE, theirs)).toBe(false);
        // Not where that very browser did something itself.
        site.says({ logins, held: [await nameOf(ELSEWHERE, CHROME, "\nbrowser")] });
        expect(await site.isHeld(ELSEWHERE, theirs)).toBe(true);
    });

    it("lets somebody in a browser sign in anew against whom both of that is held, before they open a page and after", async () => {
        const session = "Zk3vQ8xW1pLr6TnY4sBd";
        const name = await nameOf(ELSEWHERE, CHROME, "\nbrowser");
        const site = copy();
        const theirs = { ...CHROME, cookie: `sid=${session}` };
        await site.isHeld(HERE);
        site.says({ logins: [(await sha256(`cantic-decoy-login:${SITE_KEY}:${session}`)).slice(0, 16)], held: [name], light: [name] });
        expect(await site.isHeld(ELSEWHERE, theirs)).toBe(false);
        expect(await site.ask(ELSEWHERE, "/pricing?x=1", theirs)).toBe("plugin");
        expect(await site.isHeld(ELSEWHERE, theirs)).toBe(false);
    });

    it("is over after an hour for a person and after a day for a program, also while the service is away", async () => {
        const site = copy({ list: { held: [await nameOf(HERE, CHROME, "\nbrowser"), await nameOf(HERE, PYTHON)] }, options: { timeoutMs: 30 } });
        const both = async () => [await site.isHeld(HERE, CHROME), await site.isHeld(HERE, PYTHON)];
        expect(await both()).toEqual([true, true]);
        const since = site.clock.at;
        site.maze.packResponse = () => new Response("", { status: 503 });
        for (const [hours, person, program] of [[0.9, true, true], [1.1, false, true], [23, false, true], [25, false, false]] as [number, boolean, boolean][]) {
            site.clock.at = since + hours * 60 * MINUTE;
            expect(await both(), `${hours} hours`).toEqual([person, program]);
        }
    });

    it("is known at the first question at a copy that nobody came by for days", async () => {
        const site = copy({ list: { held: [await nameOf(HERE, PYTHON)] } });
        expect(await site.isHeld(HERE)).toBe(true);
        site.clock.at += 3 * HOLD_MS;
        expect(await Promise.all([site.isHeld(HERE), site.isHeld(HERE), site.isHeld(ELSEWHERE)])).toEqual([true, true, false]);
    });

    it("is waited for no longer than the service is ever given, and then it goes by what is known here", async () => {
        const { ask, isHeld, maze, clock } = copy({ options: { timeoutMs: 30 } });
        await ask(HERE, TRICK);
        maze.packResponse = () => new Promise<Response>(() => undefined);
        clock.at += 2 * MINUTE;
        const asked = performance.now();
        expect(await isHeld(HERE)).toBe(true);
        expect(await isHeld(ELSEWHERE)).toBe(false);
        expect(performance.now() - asked).toBeLessThan(within(1000));
        // And while the service is left alone for a while nobody waits at all.
        const calls = maze.calls.length;
        expect(await isHeld(HERE)).toBe(true);
        expect(maze.calls).toHaveLength(calls);
    });
});

describe("a list that was cut off on its way", () => {
    it("is waited for by nobody, once it should have been here long since", async () => {
        // A platform may stop whatever goes on once a visitor is served. Whoever waited for that here would do so for twenty seconds, and the test for ever.
        const { ask, isHeld, maze, clock } = copy({ options: { timeoutMs: 20_000 } });
        await ask(HERE, TRICK);
        maze.packResponse = () => new Promise<Response>(() => undefined);
        clock.at += 61_000;
        await ask(ELSEWHERE, "/");
        clock.at += 21_000;
        expect(await isHeld(HERE)).toBe(true);
        expect(await isHeld(ELSEWHERE)).toBe(false);
    });

    it("has nobody wait for longer than the service is given either, where the clock was set back meanwhile", async () => {
        const { ask, isHeld, maze, clock } = copy({ options: { timeoutMs: 30 } });
        await ask(HERE, TRICK);
        maze.packResponse = () => new Promise<Response>(() => undefined);
        clock.at += 61_000;
        await ask(ELSEWHERE, "/");
        clock.at -= 45 * MINUTE;
        expect(await isHeld(HERE)).toBe(true);
    });
});

describe("a plugin that guards by itself", () => {
    it("knows whom it locked out itself, and asks nobody", async () => {
        const { ask, isHeld, maze, clock } = copy({ options: { siteKey: "alone", isByItself: true } });
        expect(await isHeld(HERE)).toBe(false);
        await ask(HERE, TRICK);
        expect(await isHeld(HERE)).toBe(true);
        clock.at += HOLD_MS + HOLD_COUNTED_MS;
        expect(await isHeld(HERE)).toBe(false);
        expect(maze.calls).toEqual([]);
    });
});

it("is told to the service for whoever goes on at the website's own addresses, as ever", async () => {
    const site = copy();
    await site.ask(HERE, TRICK);
    await site.isHeld(HERE);
    await site.ask(HERE, "/courses");
    expect(mazeCalls(site.maze).map(({ body }) => [body?.path, body?.held])).toEqual([["/pricing", true], ["/courses", true]]);
});

describe("in a Worker on Cloudflare", () => {
    interface Seen {
        address: string;
        method: string;
        headers: Said;
        body: string;
    }
    /** What the websites themselves were asked for, and what the maze service was. */
    let [reached, asked]: [Seen[], Seen[]] = [[], []];
    beforeEach(() => {
        [reached, asked] = [[], []];
        vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
            const request = new Request(input, init);
            const { origin, pathname } = new URL(request.url);
            const isServices = origin === ENDPOINT;
            (isServices ? asked : reached).push({ address: request.url, method: request.method, headers: Object.fromEntries(request.headers), body: await request.text() });
            return !isServices ? new Response(`the website's own ${pathname}`) : pathname === "/v1/pack" ? Response.json(pack({ ttlSeconds: 60, logins: [] })) : Response.json({ pass: true });
        });
    });
    afterEach(() => vi.unstubAllGlobals());

    type Plugin = ReturnType<typeof withMaze>;
    /** As somebody writes it who keeps SAML away from the plugin, and whoever is locked out away from SAML. */
    const samlAround = (maze: Plugin) => async (request: Request, env: WorkerEnv, ctx: WorkerContext) => {
        if (new URL(request.url).pathname.startsWith("/saml/")) {
            return (await maze.isHeld(request, env, ctx)) ? new Response(null, { status: 404 }) : fetch(request);
        }
        return maze.fetch(request, env, ctx);
    };
    const sent = (host: string, path: string, headers: Said, body?: string) => new Request(`https://${host}${path}`, { method: body === undefined ? "GET" : "POST", headers: { "cf-connecting-ip": HERE, ...headers }, body });
    /** What comes back, once all is done that the Worker goes on with. */
    async function comes(worker: ReturnType<typeof samlAround>, request: Request, set: string): Promise<[status: number, text: string]> {
        const tasks: Promise<unknown>[] = [];
        const answer = await worker(request, { CANTIC_SITE_KEY: set, CANTIC_ENDPOINT: ENDPOINT }, { waitUntil: (task) => void tasks.push(task) });
        const said: [number, string] = [answer.status, await answer.text()];
        await Promise.all(tasks);
        return said;
    }
    const quietly = { warn: () => undefined };

    it("keeps whoever is locked out away from SAML, and passes everybody else's request on just as it came", async () => {
        const worker = samlAround(withMaze(quietly));
        const posts = (headers: Said) => comes(worker, sent("www.ana.example", "/saml/acs", { ...headers, cookie: "session=ana" }, ASSERTION), SITE_KEY);
        expect(await posts(FROM_THE_PROVIDER)).toEqual([200, "the website's own /saml/acs"]);
        const { "sec-fetch-site": from, ...others } = FROM_THE_PROVIDER;
        expect(reached).toEqual([{ address: "https://www.ana.example/saml/acs", method: "POST", headers: { ...others, "sec-fetch-site": from, "cf-connecting-ip": HERE, cookie: "session=ana" }, body: ASSERTION }]);
        for (const trick of TRICKS) {
            await comes(worker, sent("www.ana.example", trick, CHROME), SITE_KEY);
        }
        reached.length = 0;
        expect(await posts(FROM_THE_PROVIDER)).toEqual([404, ""]);
        expect(await comes(worker, sent("www.ana.example", "/saml/login", CHROME), SITE_KEY)).toEqual([404, ""]);
        expect(reached).toEqual([]);
        expect(await posts({ ...FROM_THE_PROVIDER, "cf-connecting-ip": ELSEWHERE })).toEqual([200, "the website's own /saml/acs"]);
        // Of all that nothing went to the service, and one plugin answered both: its list was asked for once.
        expect(asked.filter(({ address, body }) => /saml/i.test(address + body))).toEqual([]);
        expect(asked.filter(({ address }) => address.endsWith("/v1/pack"))).toHaveLength(1);
    });

    it("takes a Worker's settings the way people write them down, with others among them", async () => {
        // Most Workers have an interface for that. TypeScript takes none for something that may have any further setting, and a Worker that does not compile is not deployed.
        interface Env {
            CANTIC_SITE_KEY: string;
            CANTIC_ENDPOINT: string;
            ORDERS: { count: number };
        }
        const maze = withMaze(quietly);
        const own = {
            async fetch(request: Request, env: Env, ctx: { waitUntil(task: Promise<unknown>): void; passThroughOnException(): void }): Promise<Response> {
                return (await maze.isHeld(request, env, ctx)) ? new Response(null, { status: 404 }) : maze.fetch(request, env, ctx);
            },
        };
        const env: Env = { CANTIC_SITE_KEY: SITE_KEY, CANTIC_ENDPOINT: ENDPOINT, ORDERS: { count: 3 } };
        const answer = await own.fetch(sent("www.ana.example", "/", CHROME), env, { waitUntil: () => undefined, passThroughOnException: () => undefined });
        expect(await answer.text()).toBe("the website's own /");
    });

    it("does its work in a Worker from before 2023 as well, whose headers have another word for the cookies in them", async () => {
        const { getSetCookie } = Headers.prototype;
        Object.assign(Headers.prototype, { getAll: getSetCookie, getSetCookie: undefined });
        try {
            const maze = withMaze(quietly);
            const tasks: Promise<unknown>[] = [];
            const answer = await maze.fetch(sent("www.ana.example", "/", CHROME), { CANTIC_SITE_KEY: SITE_KEY, CANTIC_ENDPOINT: ENDPOINT }, { waitUntil: (task) => void tasks.push(task) });
            await Promise.all(tasks);
            expect([answer.status, await answer.text()]).toEqual([200, "the website's own /"]);
            const signsIn = new Headers();
            signsIn.append("set-cookie", "session=one; HttpOnly");
            signsIn.append("set-cookie", "theme=dark");
            expect(cookiesIn(signsIn)).toEqual(["session=one; HttpOnly", "theme=dark"]);
        } finally {
            Object.assign(Headers.prototype, { getSetCookie });
            Reflect.deleteProperty(Headers.prototype, "getAll");
        }
    });

    it("says it of each website by itself, and of none that has no key or is switched off", async () => {
        const warned: string[] = [];
        const maze = withMaze({ warn: (said) => warned.push(said) });
        const worker = samlAround(maze);
        const set = "www.ana.example=cd_anas, shop.ben.example=cd_bens, uat.ben.example=off";
        for (const host of ["www.ana.example", "uat.ben.example", "ana.example"]) {
            await comes(worker, sent(host, TRICK, PYTHON), set);
        }
        const saml = async (host: string) => (await comes(worker, sent(host, "/saml/login", PYTHON), set))[0];
        expect([await saml("www.ana.example"), await saml("WWW.ana.example"), await saml("shop.ben.example"), await saml("uat.ben.example"), await saml("ana.example")]).toEqual([404, 404, 200, 200, 200]);
        expect(asked.every(({ headers }) => ["Bearer cd_anas", "Bearer cd_bens"].includes(headers.authorization))).toBe(true);
        expect(warned.filter((line) => line.includes("does nothing"))).toEqual([expect.stringContaining("Cantic Maze does nothing for ana.example")]);
    });

    it("goes by the key that is set now, also where that is only asked", async () => {
        const maze = withMaze(quietly);
        const asks = (set: string) => maze.isHeld(sent("www.ana.example", "/saml/login", PYTHON), { CANTIC_SITE_KEY: set, CANTIC_ENDPOINT: ENDPOINT }, { waitUntil: () => undefined });
        await asks("www.ana.example=cd_first");
        await asks("www.ana.example=cd_second");
        expect(asked.map(({ headers }) => headers.authorization)).toEqual(["Bearer cd_first", "Bearer cd_second"]);
    });

    it("knows whom it locked out where it guards by itself", async () => {
        const worker = samlAround(withMaze(quietly));
        for (const set of ["alone", "alone:a text of their own"]) {
            const from = set === "alone" ? HERE : ELSEWHERE;
            const saml = async () => (await comes(worker, sent("www.ana.example", "/saml/login", { ...PYTHON, "cf-connecting-ip": from }), set))[0];
            expect(await saml(), set).toBe(200);
            await comes(worker, sent("www.ana.example", TRICK, { ...PYTHON, "cf-connecting-ip": from }), set);
            expect(await saml(), set).toBe(404);
        }
        expect(asked).toEqual([]);
    });

    it("is no without a key, and says once that there is none", async () => {
        const warned: string[] = [];
        const maze = withMaze({ warn: (said) => warned.push(said) });
        for (let time = 0; time < 3; time++) {
            expect(await maze.isHeld(sent("www.ana.example", "/saml/login", PYTHON), {}, { waitUntil: () => undefined })).toBe(false);
        }
        expect(await maze.isHeld(sent("www.ana.example", "/saml/login", PYTHON), { CANTIC_SITE_KEY: "off" })).toBe(false);
        expect(await withWorker.isHeld(sent("www.ana.example", "/saml/login", PYTHON), { CANTIC_SITE_KEY: "off" })).toBe(false);
        expect(warned).toEqual(["Cantic Maze does nothing here: CANTIC_SITE_KEY is not set where this website runs."]);
        expect(asked).toEqual([]);
    });

    it("is no, and nothing is thrown, whatever goes wrong", async () => {
        const [request, env] = [sent("www.ana.example", "/saml/login", PYTHON), { CANTIC_SITE_KEY: SITE_KEY, CANTIC_ENDPOINT: ENDPOINT }];
        const broken = withMaze({ ...quietly, never: 5 as unknown as string[] });
        expect(await broken.isHeld(request, env)).toBe(false);
        expect(await (await broken.fetch(request, env)).text(), "and the website goes on").toBe("the website's own /saml/login");
        const maze = withMaze(quietly);
        expect(await maze.isHeld({} as Request, env)).toBe(false);
        expect(await maze.isHeld(request, null as unknown as WorkerEnv)).toBe(false);
        expect(await maze.isHeld(request, env, { waitUntil: () => { throw new Error("too late"); } })).toBe(false);
        vi.stubGlobal("fetch", () => Promise.reject(new Error("no network")));
        expect(await withMaze(quietly).isHeld(request, env)).toBe(false);
    });

    it("says it where somebody leaves out ctx here as well", async () => {
        const warned: string[] = [];
        const maze = withMaze({ warn: (said) => warned.push(said) });
        const env = { CANTIC_SITE_KEY: SITE_KEY, CANTIC_ENDPOINT: ENDPOINT };
        await maze.isHeld(sent("www.ana.example", "/saml/login", PYTHON), env);
        await maze.isHeld(sent("www.ana.example", "/saml/login", PYTHON), env);
        await maze.fetch(sent("www.ana.example", "/", PYTHON), env);
        expect(warned).toEqual([expect.stringContaining("Pass on all three: maze.isHeld(request, env, ctx).")]);
    });
});
