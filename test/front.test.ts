// Telling visitors apart behind somebody's own servers (rule 11 in core.ts): the maze service asks
// from an address it knows, with a forged one beside it, the plugin says where it found the
// service's, and from then on whoever hunts is held by its own address and by nobody else's.

import type { IncomingMessage, ServerResponse } from "node:http";

import { afterEach, describe, expect, it, vi } from "vitest";

import { ASK_HEADER, CLIENT_HEADER, type MazeContext, FRONT_HEADER, frontFrom, frontSeen, type Pack, VERSION, visitorConnected } from "../src/core.js";
import { mazeProxy } from "../src/next.js";
import { mazeNode } from "../src/node.js";
import { checkAddress, ENDPOINT, fakeMaze, mazeCalls, NAME, pack, quiet, sha256, SITE_KEY, visit } from "./helpers.js";

const SERVICE = "192.0.2.10";
const FORGED = "203.0.113.77";
const HUNTER = "198.51.100.9";
const VICTIM = "198.51.100.50";
const CLOUDFLARE = "172.71.10.10";

type Sent = Record<string, string>;
/** What one kind of server in front of a website passes on of a request that reached it from an address. */
type Before = (sent: Sent, from: string) => Sent;

const listed = (...hops: (string | undefined)[]) => hops.filter((hop) => hop !== undefined && hop !== "").join(", ");

/** The ways websites are really run, and what the plugin has to find there. */
const RUN: Record<string, { before: Before; found: string }> = {
    "one server that adds to the list, as nginx is usually set up": { before: (sent, from) => ({ ...sent, "x-forwarded-for": listed(sent["x-forwarded-for"], from), "x-real-ip": from }), found: "1" },
    "one server that writes the list anew": { before: (sent, from) => ({ ...sent, "x-forwarded-for": from }), found: "1" },
    "one that writes the port along": { before: (sent, from) => ({ ...sent, "x-forwarded-for": listed(sent["x-forwarded-for"], `${from}:50712`) }), found: "1" },
    "a load balancer, and a server behind it": { before: (sent, from) => ({ ...sent, "x-forwarded-for": listed(sent["x-forwarded-for"], from, "10.0.0.2"), "x-real-ip": "10.0.0.2" }), found: "2" },
    "a network such as Fastly's, and a server behind it": { before: (sent, from) => ({ ...sent, "x-forwarded-for": listed(sent["x-forwarded-for"], from, "151.101.1.7") }), found: "2" },
    "Cloudflare, and a server behind it that adds to the list": {
        before: (sent, from) => ({ ...sent, "x-forwarded-for": listed(sent["x-forwarded-for"], from, CLOUDFLARE), "cf-connecting-ip": from }),
        found: "1",
    },
    "Cloudflare, and a server behind it that writes the list anew": { before: (sent, from) => ({ ...sent, "x-forwarded-for": CLOUDFLARE, "x-real-ip": CLOUDFLARE, "cf-connecting-ip": from }), found: "1" },
    "one that only writes X-Real-IP, and lets the list through as it came": { before: (sent, from) => ({ ...sent, "x-real-ip": from }), found: "real" },
};

/** A Next.js website that is not on Vercel, behind one of those, and a maze service that says what the plugin found. */
function website(before: Before, options: Parameters<typeof mazeProxy>[0] = {}, overrides: Partial<Pack> = {}) {
    const said = pack(overrides);
    const maze = fakeMaze(said);
    const fetchBoth = (async (input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : new Response("the outside view"))) as typeof fetch;
    // Another copy of the plugin on the same website, started once the service knows.
    const run = () => mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fetchBoth, ...quiet, ...options });
    let now = run();
    const from = (address: string, path: string, sent: Sent = {}) => now(visit(path, before(sent, address)));
    return {
        maze,
        /** The service's own question, and the plugin's answer to it. */
        tried: async (sent: Sent = { "x-forwarded-for": FORGED, "x-real-ip": FORGED }) => {
            const { path, text } = await checkAddress(SITE_KEY);
            const answer = await from(SERVICE, path, { [ASK_HEADER]: await sha256(`cantic-decoy-ask:${SITE_KEY}`), [FRONT_HEADER]: `${SERVICE} ${FORGED}`, ...sent });
            expect(await answer?.text()).toBe(text);
            return answer?.headers.get(FRONT_HEADER);
        },
        learns: (front: string) => {
            said.front = front;
            now = run();
        },
        hunts: (address: string, sent: Sent = {}) => from(address, "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", sent),
        isHeld: async (address: string, sent: Sent = {}) => (await from(address, "/pricing", sent)) !== undefined,
    };
}

afterEach(() => vi.unstubAllEnvs());

describe("telling visitors apart behind a website's own servers", () => {
    for (const [name, { before, found }] of Object.entries(RUN)) {
        it(`${name}: finds out how, then holds whoever hunts and nobody else`, async () => {
            const site = website(before);
            // Until it was tried out nobody is held, as ever.
            await site.hunts(HUNTER);
            expect(await site.isHeld(HUNTER)).toBe(false);

            expect(await site.tried()).toBe(found);
            site.learns(found);

            // The hunter says it is somebody else, in every header there is.
            const lies = { "x-forwarded-for": VICTIM, "x-real-ip": VICTIM, "cf-connecting-ip": VICTIM, "true-client-ip": VICTIM };
            await site.hunts(HUNTER, lies);
            expect(mazeCalls(site.maze).at(-1)?.body).toMatchObject({ ip: expect.stringContaining(HUNTER), visitor: NAME, address: NAME });
            expect(await site.isHeld(HUNTER)).toBe(true);
            expect(await site.isHeld(HUNTER, lies), "a lie does not get it out either").toBe(true);
            expect(await site.isHeld(VICTIM), "whoever it named is left alone").toBe(false);
            expect(await site.isHeld("198.51.100.51")).toBe(false);

            // Asked again, now that it knows, it still says the same.
            expect(await site.tried()).toBe(found);
        });
    }

    it("says so where nothing tells a visitor's own word from anybody else's", async () => {
        // A Next.js server with nothing in front writes the list itself, unless the sender did.
        const bare = website((sent, from) => ({ ...sent, "x-forwarded-for": sent["x-forwarded-for"] ?? from }));
        expect(await bare.tried()).toBe("0");
        bare.learns("0");
        await bare.hunts(HUNTER);
        expect(await bare.isHeld(HUNTER)).toBe(false);
        // Without the forged address it would have looked like something to go by.
        expect(await bare.tried({})).toBe("1");
    });

    it("needs nothing tried out where the platform or the owner says it", async () => {
        const nginx = RUN["one server that adds to the list, as nginx is usually set up"].before;
        expect(await website(nginx, { trustProxy: 1 }).tried()).toBe("own");
        vi.stubEnv("VERCEL", "1");
        expect(await website((sent, from) => ({ ...sent, "x-forwarded-for": from, "x-real-ip": from })).tried()).toBe("own");
    });

    it("goes by what was found where the owner's own setting turns out wrong", async () => {
        const { before } = RUN["a load balancer, and a server behind it"];
        const site = website(before, { trustProxy: 1 });
        expect(await site.tried()).toBe("2");
        site.learns("2");
        await site.hunts(HUNTER);
        expect(await site.isHeld(HUNTER)).toBe(true);
        expect(await site.isHeld(VICTIM)).toBe(false);
    });

    it("tells only the maze service, and only at its own check", async () => {
        const maze = fakeMaze();
        const run = mazeProxy({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet });
        const { path, text } = await checkAddress(SITE_KEY);
        const question = { [FRONT_HEADER]: `${SERVICE} ${FORGED}`, "x-forwarded-for": SERVICE };
        for (const headers of [question, { ...question, [ASK_HEADER]: "a guess" }]) {
            const answer = await run(visit(path, headers));
            expect(await answer?.text()).toBe(text);
            expect(answer?.headers.get(FRONT_HEADER)).toBeNull();
            expect(answer?.headers.get(CLIENT_HEADER)).toBeNull();
        }
        const own = await run(visit(path, { ...question, [ASK_HEADER]: await sha256(`cantic-decoy-ask:${SITE_KEY}`) }));
        expect(own?.headers.get(CLIENT_HEADER), "an update is in place once the new version says so").toBe(`${VERSION} next`);
        const elsewhere = await run(visit("/pricing", { ...question, [ASK_HEADER]: await sha256(`cantic-decoy-ask:${SITE_KEY}`) }));
        expect(elsewhere).toBeUndefined();
    });

    it("believes of the service's word only what the plugin itself could have said", () => {
        expect(["1", "5", "real", "direct"].map(frontFrom)).toEqual([1, 5, "real", "direct"]);
        for (const other of ["0", "6", "12", "-1", "own", "", " 1", "1, 2", "REAL", 1, 0, null, undefined, {}, ["1"]]) {
            expect(frontFrom(other), JSON.stringify(other)).toBeNull();
        }
    });

    it("reads the addresses as they come: written as IPv6, with a port, and with more than one to ask from", () => {
        const none: MazeContext = { clientIp: "", vouched: false };
        const seen = (asked: string, forwarded: string, context: MazeContext = none) => frontSeen(asked, new Headers({ "x-forwarded-for": forwarded }), context);
        expect(seen(`${SERVICE},2001:db8:1:2::10 ${FORGED}`, `${FORGED}, 2001:db8:1:2::10`)).toBe("1");
        expect(seen(`${SERVICE},2001:db8:1:2::10 ${FORGED}`, `${FORGED}, [2001:db8:1:2::10]:443`)).toBe("1");
        expect(seen(`${SERVICE} ${FORGED}`, `::ffff:${SERVICE}`)).toBe("1");
        // The forged address was believed: whatever stands before it is the sender's as well.
        expect(seen(`${SERVICE} ${FORGED}`, `${SERVICE}, ${FORGED}`)).toBe("0");
        // More servers than anybody has.
        expect(seen(`${SERVICE} ${FORGED}`, [SERVICE, ...Array<string>(6).fill("10.0.0.2")].join(", "))).toBe("0");
        for (const nothing of ["", " ", ",", FORGED]) {
            expect(seen(nothing, `${FORGED}, ${SERVICE}`)).toBe("0");
        }
        expect(seen("", "", { clientIp: "", vouched: true })).toBe("0");
    });
});

describe("telling visitors apart on a Node server", () => {
    /** One request to a Node server from an address, and what was answered: the website itself says "the website". */
    async function asks(middleware: ReturnType<typeof mazeNode>, from: string, url: string, headers: Sent = {}) {
        const sent: { status: number; headers: Record<string, string>; body: string } = { status: 200, headers: {}, body: "" };
        const req = { url, method: "GET", headers: { host: "shop.acme-store.com", "user-agent": "agent/1.0", ...headers }, socket: { remoteAddress: from, localAddress: "10.0.0.9", localPort: 3000 }, on: () => req } as unknown as IncomingMessage;
        await new Promise<void>((resolve, reject) => {
            const res = {
                once: () => res,
                setHeader: (name: string, value: string) => void (sent.headers[name.toLowerCase()] = String(value)),
                writeHead: (status: number) => ((sent.status = status), res),
                set statusCode(status: number) {
                    sent.status = status;
                },
                get statusCode() {
                    return sent.status;
                },
                end: (body?: Uint8Array | string) => {
                    sent.body = body === undefined ? "" : typeof body === "string" ? body : new TextDecoder().decode(body);
                    resolve();
                },
            } as unknown as ServerResponse;
            middleware(req, res, () => ((sent.body = "the website"), resolve())).catch(reject);
        });
        return sent;
    }

    function server(front: string | undefined, options: Parameters<typeof mazeNode>[0] = {}) {
        const maze = fakeMaze(pack({ front }));
        const fetchBoth = (async (input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : new Response("the outside view"))) as typeof fetch;
        return mazeNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fetchBoth, ...quiet, ...options });
    }

    const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
    /** Something in the address that is not the website's own: what a held visitor is answered then comes from the plugin. */
    const ASKED = "/pricing?x=1";
    const question = async () => ({ [ASK_HEADER]: await sha256(`cantic-decoy-ask:${SITE_KEY}`), [FRONT_HEADER]: `${SERVICE} ${FORGED}`, "x-forwarded-for": FORGED, "x-real-ip": FORGED });

    it("finds that nothing stands in front, and then a made-up header no longer gets a hunter out", async () => {
        const { path } = await checkAddress(SITE_KEY);
        expect((await asks(server(undefined), SERVICE, path, await question())).headers[FRONT_HEADER]).toBe("direct");

        // It says it came through somebody's proxy, which until now was enough not to be held.
        const claim = { "x-forwarded-for": VICTIM };
        const before = server(undefined);
        await asks(before, HUNTER, TRICK, claim);
        expect((await asks(before, HUNTER, ASKED, claim)).body).toBe("the website");

        const knows = server("direct");
        await asks(knows, HUNTER, TRICK, claim);
        expect((await asks(knows, HUNTER, ASKED, claim)).body).toBe("the outside view");
        expect((await asks(knows, HUNTER, ASKED)).body).toBe("the outside view");
        expect((await asks(knows, VICTIM, ASKED)).body).toBe("the website");
    });

    it("does not take a server on the same machine for nothing in front, and then goes by the owner's setting", async () => {
        // The service and the website on one machine, as on a developer's own: whatever connects is this machine.
        const { path } = await checkAddress(SITE_KEY);
        const asked = { ...(await question()), [FRONT_HEADER]: `127.0.0.1 ${FORGED}` };
        for (const from of ["127.0.0.1", "::1", "10.0.0.2"]) {
            expect((await asks(server(undefined), from, path, { ...asked, [FRONT_HEADER]: `${from} ${FORGED}` })).headers[FRONT_HEADER], from).toBe("0");
        }
        const told = server("0", { trustProxy: 1 });
        await asks(told, "127.0.0.1", TRICK, { "x-forwarded-for": HUNTER });
        expect((await asks(told, "127.0.0.1", ASKED, { "x-forwarded-for": HUNTER })).body).toBe("the outside view");
        expect((await asks(told, "127.0.0.1", ASKED, { "x-forwarded-for": VICTIM })).body).toBe("the website");
    });

    it("finds the server in front of it, and reads the owner's setting where that was not tried out", async () => {
        const { path } = await checkAddress(SITE_KEY);
        const asked = await question();
        expect((await asks(server(undefined), "10.0.0.2", path, { ...asked, "x-forwarded-for": `${FORGED}, ${SERVICE}` })).headers[FRONT_HEADER]).toBe("1");
        vi.stubEnv("CANTIC_TRUST_PROXY", "1");
        for (const made of [server("1"), server(undefined)]) {
            await asks(made, "10.0.0.2", TRICK, { "x-forwarded-for": `${VICTIM}, ${HUNTER}` });
            expect((await asks(made, "10.0.0.2", ASKED, { "x-forwarded-for": HUNTER })).body).toBe("the outside view");
            expect((await asks(made, "10.0.0.2", ASKED, { "x-forwarded-for": VICTIM })).body).toBe("the website");
        }
        expect((await asks(server(undefined), "10.0.0.2", path, { ...asked, "x-forwarded-for": `${FORGED}, ${SERVICE}` })).headers[FRONT_HEADER]).toBe("own");
    });
});

describe("a web server that puts the visitor's address in the place of its own", () => {
    const by = (connected: string, headers: Record<string, string>) => visitorConnected(connected, new Headers(headers));

    it("is believed where what it wrote down is the very address that connected", () => {
        expect(by(HUNTER, { "x-forwarded-for": HUNTER })).toEqual({ clientIp: HUNTER, vouched: true });
        expect(by(HUNTER, { "x-forwarded-for": `${FORGED}, ${HUNTER}`, "x-forwarded-proto": "https" })).toEqual({ clientIp: HUNTER, vouched: true });
        expect(by(HUNTER, { "x-real-ip": HUNTER })).toEqual({ clientIp: HUNTER, vouched: true });
    });

    it("and not where it is anything else: that may be a server many visitors come through", () => {
        const others: Record<string, string>[] = [{ "x-forwarded-for": VICTIM }, { "x-forwarded-for": `${HUNTER}, ${VICTIM}` }, { "x-forwarded-for": VICTIM, "x-real-ip": HUNTER }, { via: "1.1 x" }, { "x-forwarded-proto": "https" }];
        for (const headers of others) {
            expect(by(HUNTER, headers), JSON.stringify(headers)).toEqual({ clientIp: HUNTER, vouched: false });
        }
    });

    it("takes a header with nothing in it for none", () => {
        expect(by(HUNTER, { "x-forwarded-for": "" })).toEqual({ clientIp: HUNTER, vouched: true });
    });
});
