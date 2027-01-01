// Whose request it is where nobody finds out what stands in front of a website, and its owner did not say. Anybody can write that they came by a server on the
// way. If that were believed, nobody could be held who writes it.

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { mazeNode } from "../src/node.js";
import { createCount, createStreet, isInTheStreet } from "../src/street.js";

const HUNTER = "203.0.113.9";
const PERSON = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "accept-language": "en" };
const VIA = { via: "1" };
const headers = (more: Record<string, string> = {}) => new Headers({ "user-agent": "curl/8.7", ...more });
const from = (count: number) => Array.from({ length: count }, (_, number) => `198.51.${number}.7`);

describe("whose request it is, by how people come", () => {
    it("is whoever connected, whatever they wrote, once people come with nothing of a server in front", () => {
        const whose = createStreet();
        expect(whose(HUNTER, headers(VIA)).vouched).toBe(false);
        from(3).forEach((person) => whose(person, headers(PERSON)));
        for (const wrote of [VIA, { "x-forwarded-for": "66.249.66.1" }, { "x-real-ip": "66.249.66.1" }, { forwarded: "for=66.249.66.1" }, { "x-forwarded-proto": "https" }] as Record<string, string>[]) {
            expect(whose(HUNTER, headers(wrote)), JSON.stringify(wrote)).toEqual({ clientIp: HUNTER, vouched: true });
        }
        expect(whose(HUNTER, headers())).toEqual({ clientIp: HUNTER, vouched: true });
    });

    it("is nobody's where people come by a server in front, however many programs come past it", () => {
        const whose = createStreet();
        const front = "192.0.2.10";
        from(40).forEach((scanner) => whose(scanner, headers()));
        for (let page = 0; page < 5; page++) {
            whose(front, headers({ ...PERSON, "x-forwarded-for": `198.51.100.${page}` }));
        }
        expect(whose(front, headers({ "x-forwarded-for": HUNTER })).vouched).toBe(false);
        // One in a hundred who says that they are a person's browser changes nothing about it.
        from(5).forEach((scanner) => whose(scanner, headers(PERSON)));
        expect(whose(front, headers({ "x-forwarded-for": HUNTER })).vouched).toBe(false);
    });

    it("some people do come by a server of their company's, and that says nothing of the website", () => {
        const whose = createStreet();
        from(30).forEach((person) => whose(person, headers(PERSON)));
        whose("192.0.2.10", headers({ ...PERSON, via: "1.1 proxy.company.test" }));
        expect(whose(HUNTER, headers(VIA))).toEqual({ clientIp: HUNTER, vouched: true });
    });

    it("goes by a day and no longer, and what comes from inside is no matter of its", () => {
        const clock = { at: 1_800_000_000_000 };
        const whose = createStreet(() => clock.at);
        from(3).forEach((person) => whose(person, headers(PERSON)));
        clock.at += 25 * 60 * 60_000;
        expect(whose(HUNTER, headers(VIA)).vouched).toBe(false);
        expect(whose("127.0.0.1", headers({ "x-forwarded-for": HUNTER })).vouched).toBe(false);
        expect(whose("10.0.0.4", headers())).toEqual({ clientIp: "10.0.0.4", vouched: true });
    });

    it.each([[0, true], ["0", true], [" 0 ", true], [false, true], ["false", true], [undefined, false], ["", false], [1, false], ["1", false], [true, false]])("its owner says that nothing stands in front with %j: %s", (setting, is) => expect(isInTheStreet(setting)).toBe(is));
});

describe("whose request it is, by how many servers its owner counted", () => {
    const BALANCER = "192.0.2.10";
    const nobody = (clientIp: string) => ({ clientIp, vouched: false });
    const is = (clientIp: string) => ({ clientIp, vouched: true });
    /** What a program sends, and what a person's browser sends, with what the servers on the way wrote down. */
    const program = (...forwarded: string[]) => headers({ "x-forwarded-for": forwarded.join(", ") });
    const person = (...forwarded: string[]) => headers({ ...PERSON, "x-forwarded-for": forwarded.join(", ") });

    it("is theirs from the very first request on, where there are as many as were counted", () => {
        const whose = createCount();
        expect(whose(1, program(HUNTER))).toEqual(is(HUNTER));
        expect(whose(2, program(HUNTER, BALANCER))).toEqual(is(HUNTER));
        expect(whose(1, program(`${HUNTER}:4711`))).toEqual(is(HUNTER));
    });

    it("is nobody's where the load balancer writes down itself as well, and nobody counted that: one attacker would have everybody locked out", () => {
        const whose = createCount();
        expect(whose(1, program(HUNTER, BALANCER))).toEqual(nobody(BALANCER));
        for (const one of from(30)) {
            expect(whose(1, person(one, BALANCER))).toEqual(nobody(BALANCER));
        }
        // Nor does anybody change that who writes the load balancer's address into their own request, or asks the website past it.
        expect(whose(1, person(BALANCER, HUNTER, BALANCER))).toEqual(nobody(BALANCER));
        whose(1, person("198.18.0.1"));
        whose(1, person("198.18.0.2"));
        expect(whose(1, program(HUNTER, BALANCER))).toEqual(nobody(BALANCER));
        // Counted as it is, each of them is somebody.
        expect(whose(2, person(HUNTER, BALANCER))).toEqual(is(HUNTER));
    });

    it("is nobody's behind a network with many servers that nobody counted, also where a few come past it", () => {
        const whose = createCount();
        from(40).forEach((one, number) => whose(1, person(one, `192.0.2.${number % 20}`)));
        from(5).forEach((one) => whose(1, person(one)));
        expect(whose(1, program(HUNTER, "192.0.2.1"))).toEqual(nobody("192.0.2.1"));
    });

    it("is nobody's where the web server keeps to itself that it was reached by another one, and only Via says so", () => {
        const whose = createCount();
        const by = (via: string, sent: Record<string, string> = {}) => headers({ ...sent, "x-forwarded-for": BALANCER, via });
        expect(whose(1, by("1.1 a1b2.cdn.test (CDN), 1.1 Caddy", PERSON))).toEqual(nobody(BALANCER));
        expect(whose(1, by("1.1 Caddy"))).toEqual(is(BALANCER));
    });

    it("is theirs where the web server was told of those before it, and writes the visitor down once more", () => {
        const whose = createCount();
        expect(whose(1, program(HUNTER, HUNTER))).toEqual(is(HUNTER));
        expect(whose(1, program(HUNTER, "192.0.2.77", HUNTER))).toEqual(is(HUNTER));
        expect(whose(1, program("2001:db8:1:2::1", "2001:db8:1:2::9"))).toEqual(is("2001:db8:1:2::9"));
    });

    it("is theirs whatever they write into their own request, once people come as it was counted", () => {
        const whose = createCount();
        expect(whose(1, program("1.1.1.1", HUNTER))).toEqual(nobody(HUNTER));
        from(3).forEach((one) => whose(1, person(one)));
        for (const wrote of [["1.1.1.1"], ["127.0.0.1"], ["1.1.1.1", "8.8.8.8", "9.9.9.9"]]) {
            expect(whose(1, program(...wrote, HUNTER)), wrote.join()).toEqual(is(HUNTER));
        }
        expect(whose(1, headers({ "x-forwarded-for": HUNTER, via: "1.1 a, 1.1 b, 1.1 c" }))).toEqual(is(HUNTER));
        // However much somebody writes, they come from one network.
        for (let number = 0; number < 300; number++) {
            whose(1, person(`1.1.${number % 200}.${number % 7}`, HUNTER));
        }
        expect(whose(1, program("1.1.1.1", HUNTER))).toEqual(is(HUNTER));
    });

    it("counts who is signed in, where nobody comes with a browser, and not what only asks whether the website is well", () => {
        const whose = createCount();
        from(9).forEach((one) => whose(1, headers({ "x-forwarded-for": one, "user-agent": "GoogleHC/1.0" })));
        expect(whose(1, program("1.1.1.1", HUNTER))).toEqual(nobody(HUNTER));
        from(3).forEach((one) => whose(1, headers({ "x-forwarded-for": one, authorization: "Bearer of-a-phone" })));
        expect(whose(1, program("1.1.1.1", HUNTER))).toEqual(is(HUNTER));
    });

    it("leaves it to Cloudflare to say who came through it, however many servers there are", () => {
        const whose = createCount();
        const edge = "104.16.1.1";
        expect(whose(1, headers({ "x-forwarded-for": `${HUNTER}, ${edge}`, "cf-connecting-ip": HUNTER }))).toEqual(is(HUNTER));
        expect(whose(1, headers({ "x-forwarded-for": `${HUNTER}, ${edge}` })).vouched).toBe(false);
    });

    it("goes by a day and no longer, and where more were counted than there are it is nobody's", () => {
        const clock = { at: 1_800_000_000_000 };
        const whose = createCount(() => clock.at);
        from(3).forEach((one) => whose(1, person(one)));
        expect(whose(1, program("1.1.1.1", HUNTER)).vouched).toBe(true);
        clock.at += 25 * 60 * 60_000;
        expect(whose(1, program("1.1.1.1", HUNTER)).vouched).toBe(false);
        expect(whose(2, program(HUNTER))).toEqual(nobody(""));
        expect(whose(1, headers())).toEqual(nobody(""));
    });
});

describe("a server in Node that guards by itself", () => {
    let server: Server | undefined;
    afterEach(() => void server?.close());

    /** Whether somebody who says that they came by a server on the way is still held after a trick. */
    async function isHeld(options: { site?: string; trustProxy?: boolean | number }, peopleBefore: number, first: Record<string, string> = VIA, then: Record<string, string> = VIA): Promise<boolean> {
        const plugin = mazeNode({ site: "cs_alone", warn: () => undefined, ...options });
        server = createServer((req, res) => {
            Object.defineProperty(req.socket, "remoteAddress", { value: String(req.headers["x-test-from"]), configurable: true });
            delete req.headers["x-test-from"];
            void plugin(req, res, () => res.end((req.headers.cookie ?? "").includes("session=") ? "hers" : "public"));
        });
        await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
        const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        const ask = async (who: string, address: string, more: Record<string, string>) => (await fetch(at + address, { headers: { "x-test-from": who, connection: "close", ...more } })).text();
        for (const person of from(peopleBefore)) {
            await ask(person, "/", PERSON);
        }
        const hunter = { "user-agent": "python-requests/2.32", cookie: "session=ana" };
        await ask(HUNTER, "/api/orders?id=1%27+OR+%271%27%3D%271", { ...hunter, ...first });
        const shown = await ask(HUNTER, "/account", { ...hunter, ...then });
        server.close();
        return shown === "public";
    }

    it("lets nobody go who was caught and writes from then on that they came by a server on the way, also where nobody else ever comes", async () => {
        for (const wrote of [VIA, { "x-forwarded-for": "1.1.1.1" }, { "x-real-ip": "66.249.66.1" }, { "cf-connecting-ip": "66.249.66.1" }] as Record<string, string>[]) {
            expect(await isHeld({}, 0, {}, wrote), JSON.stringify(wrote)).toBe(true);
        }
    });

    it("holds one who writes that they came by a server on the way: once people came plainly, and at once where its owner said that nothing is there", async () => {
        expect(await isHeld({}, 0)).toBe(false);
        expect(await isHeld({}, 3)).toBe(true);
        expect(await isHeld({ trustProxy: 0 }, 0)).toBe(true);
        expect(await isHeld({ trustProxy: false }, 0)).toBe(true);
    });
});
