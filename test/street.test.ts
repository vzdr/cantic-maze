// Whose request it is where nobody finds out what stands in front of a website, and its owner did not say. Anybody can write that they came by a server on the
// way. If that were believed, nobody could be held who writes it.

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { mazeNode } from "../src/node.js";
import { createStreet, isInTheStreet } from "../src/street.js";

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
