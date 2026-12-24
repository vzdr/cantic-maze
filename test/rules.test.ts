// Newer rules: that they arrive by themselves, and that no rules, ours or anybody's, can harm a website.

import * as fs from "node:fs";

import { afterEach, describe, expect, it } from "vitest";

import { createMaze } from "../src/core.js";
import { goesThroughKnownHole, huntInOrdinary, signsOf } from "../src/hunt.js";
import { BUILT_IN } from "../src/built-in.js";
import { isSigned, ORDINARY, readRules, rules, RULES_KEY, speaksAgainst, takeRules, useBuiltIn } from "../src/rules.js";
import { huntInOrdinarySent } from "../src/sent.js";
import { ENDPOINT, fakeMaze, mazeCalls, pack, quiet, settled, SITE_KEY, visit, within } from "./helpers.js";

const toBase64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const KEY = toBase64(await crypto.subtle.exportKey("spki", pair.publicKey));
const signed = async (text: string) => toBase64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, new TextEncoder().encode(text)));

type Written = ReturnType<typeof written>;
const written = () => JSON.parse(BUILT_IN) as { number: number; known?: { hole?: string; method?: string; address?: string; header?: string; says?: string; sent?: string }[]; signs: { inText: [string, string][]; tools: string; [name: string]: unknown }; leaks: { inside: string[] }; enough: Record<string, number>; people: Record<string, number>; addresses: { lures: string[]; [name: string]: unknown } };
const newer = (change: (rules: Written) => void) => {
    const made = written();
    made.number = rules().number + 1;
    change(made);
    return JSON.stringify(made);
};
const take = async (text: string) => takeRules(text, await signed(text), (goBy) => huntInOrdinary(goBy) ?? huntInOrdinarySent(goBy), KEY);
const BREW = "/pricing?brew=teapot-418-now";
const seen = () => signsOf({ method: "GET", target: BREW, headers: new Headers({ "user-agent": "x/1" }) }).map((found) => found.sign);
const withTeapot = () =>
    newer((made) => {
        made.signs.inText.push(["exploit", "teapot-418"]);
        // It is a plain word, and those are not looked at otherwise.
        made.signs.plain = "^[a-z]{0,20}$";
    });

afterEach(useBuiltIn);

describe("the rules a plugin comes with", () => {
    it("are the ones in rules.json: run npm run rules after changing it", () => {
        expect(BUILT_IN).toBe(JSON.stringify(JSON.parse(fs.readFileSync(new URL("../rules.json", import.meta.url), "utf8"))));
    });

    it("stand up to what newer ones have to stand up to", () => {
        expect(speaksAgainst(readRules(BUILT_IN), huntInOrdinary)).toBeNull();
    });

    it("are known by a key that this plugin carries only one half of", () => {
        expect(RULES_KEY).toMatch(/^[A-Za-z0-9+/]{120,}={0,2}$/);
    });
});

describe("newer rules", () => {
    it("take the place of the old ones, and are gone by from then on", async () => {
        expect(seen()).toEqual([]);
        expect(await take(withTeapot())).toBeNull();
        expect(seen()).toEqual(["exploit"]);
        // The same ones again are nothing new, and older ones never come back.
        const again = newer((made) => {
            made.number = rules().number;
        });
        expect(await take(again)).toBe("they are not newer");
    });

    it("keep every website from a hole that became known this morning, before anybody has mended it", async () => {
        const asks = (target: string, headers: Record<string, string> = {}, method = "GET") => signsOf({ method, target, headers: new Headers({ "user-agent": "x/1", ...headers }) }).map((found) => found.sign);
        const sends = (sent: string, headers: Record<string, string> = {}, target = "/") => goesThroughKnownHole({ method: "POST", target, headers: new Headers(headers) }, sent);
        expect([asks("/plug/tea?cup=7"), asks("/", { "x-tea": "milk:first" }), sends("a teapot"), sends("a teapot", { "x-tea": "1" })]).toEqual([[], [], false, false]);
        const known = [{ hole: "an address", address: "^/plug/tea\\?cup=" }, { hole: "a header", header: "X-Tea", says: "^milk:" }, { hole: "what is sent, with a header", header: "x-tea", sent: "teapot" }, { hole: "only by one method", method: "^TRACE$", address: "." }];
        expect(await take(newer((made) => (made.known = known)))).toBeNull();
        expect([asks("/plug/tea?cup=7"), asks("/plug%2Ftea%3Fcup=7"), asks("/plug/coffee"), asks("/", { "x-tea": "milk:first" }), asks("/", { "x-tea": "black" })]).toEqual([["exploit"], ["exploit"], [], ["exploit"], []]);
        expect([sends("a teapot"), sends("a teapot", { "x-tea": "1" }), sends("a cup", { "x-tea": "1" })]).toEqual([false, true, false]);
        expect(asks("/pricing", {}, "TRACE")).toContain("exploit");
        // One that would be found in what ordinary visitors ask for or send, or that says nothing at all, is not taken.
        for (const wrong of [[{ hole: "all", address: "." }], [{ hole: "all", sent: "email" }], [{ hole: "nothing" }], [{ hole: "nothing", method: "POST" }], [{ hole: "x", says: "x" }], [{ address: "^/x$" }], [{ hole: "slow", sent: "^(?:a+)+$" }], "x"]) {
            expect(await take(newer((made) => (made.known = wrong as Written["known"]))), JSON.stringify(wrong)).toMatch(/see a hunt in|cannot be read|too slow/);
        }
    });

    it("are left alone when they are not signed with our key, or were changed after that", async () => {
        const text = withTeapot();
        const signature = await signed(text);
        expect(await isSigned(text, signature, KEY)).toBe(true);
        for (const [what, given, by, key] of [
            ["changed", text.replace("teapot-418", "."), signature, KEY],
            ["one letter more", `${text} `, signature, KEY],
            ["no signature", text, "", KEY],
            ["nonsense", text, "%%%", KEY],
            ["signed by somebody else", text, signature, RULES_KEY],
        ] as const) {
            expect(await takeRules(given, by, huntInOrdinary, key), what).toBe("they are not signed by us");
        }
        expect(rules().number).toBe(written().number);
    });

    it("are left alone when they would see a hunt in what ordinary visitors do", async () => {
        const wrong: [string, (made: Written) => void][] = [
            ["everything", (made) => made.signs.inText.push(["injection", ""])],
            ["any address", (made) => made.signs.inText.push(["injection", "."])],
            ["an apostrophe", (made) => made.signs.inText.push(["injection", "'"])],
            ["the word select", (made) => made.signs.inText.push(["injection", "\\bselect\\b"])],
            ["every phone", (made) => (made.signs.tools = "iphone")],
            ["the shop's own cart", (made) => made.addresses.lures.push("^/api/cart$")],
        ];
        for (const [what, change] of wrong) {
            expect(await take(newer(change)), what).toMatch(/see a hunt in|cannot be read/);
            expect(rules().number, what).toBe(written().number);
        }
        expect(ORDINARY.addresses.length + ORDINARY.values.length).toBeGreaterThan(30);
    });

    it("are left alone when a pattern in them could be made to take for ever, and are not stuck over it", async () => {
        for (const slow of ["a*a*a*a*b", "^(?:a+)+$", "(?:a|a)*b", "(?:[a-z0-9]+[_-]?)*password", "(?:'\\s*)*;x", "(?:.*,)*y"]) {
            const started = performance.now();
            const against = await take(newer((made) => made.leaks.inside.push(slow)));
            expect(performance.now() - started, slow).toBeLessThan(within(3000));
            if (against === null) {
                // It got through, so it has to be one that never takes long.
                const text = "a".repeat(20_000);
                const asked = performance.now();
                rules().leaks.inside.at(-1)?.test(text);
                expect(performance.now() - asked, slow).toBeLessThan(within(200));
                useBuiltIn();
            } else {
                expect(against, slow).toMatch(/too slow/);
            }
        }
        expect(await take(newer((made) => made.leaks.inside.push("^(?:a+)+$")))).toMatch(/too slow/);
    }, 30_000);

    it("are not left alone because the machine was busy for a moment", () => {
        const slowly = (busy: (times: number) => boolean) => {
            let [at, times] = [0, 0];
            // Every second look at the clock ends a pattern's turn.
            return () => (at += ++times % 2 === 0 && busy(times / 2) ? 20 : 0.001);
        };
        expect(speaksAgainst(readRules(BUILT_IN), huntInOrdinary, slowly((turn) => turn % 40 < 2)), "two bad moments in a row").toBeNull();
        expect(speaksAgainst(readRules(BUILT_IN), huntInOrdinary, slowly((turn) => turn > 100)), "always").toMatch(/too slow/);
    });

    it("are tried out in small steps: a website goes on answering meanwhile", async () => {
        let longest = 0;
        let last = performance.now();
        const beat = setInterval(() => {
            longest = Math.max(longest, performance.now() - last);
            last = performance.now();
        }, 1);
        const steps: number[] = [];
        // Forty things to look at, of three milliseconds each.
        const busy = function* (): Generator<undefined, string | null> {
            for (let step = 0; step < 40; step++) {
                const until = performance.now() + 3;
                while (performance.now() < until);
                steps.push(step);
                yield;
            }
            return null;
        };
        const text = withTeapot();
        expect(await takeRules(text, await signed(text), busy, KEY)).toBeNull();
        clearInterval(beat);
        expect(steps).toHaveLength(40);
        expect(longest).toBeLessThan(within(90));
    });

    it("are taken as they are, by their signature and their numbers alone, where trying them out takes more than a platform allows", async () => {
        const text = withTeapot();
        expect(await takeRules(text, await signed(text), null, KEY)).toBeNull();
        expect(rules().number).toBe(written().number + 1);
        useBuiltIn();
        const wild = newer((made) => ((made as unknown as { enough: Record<string, number> }).enough.missing = 1));
        expect(await takeRules(wild, await signed(wild), null, KEY)).toMatch(/missing is 1/);
    });

    it("that were too slow are tried once more on another day", async () => {
        let clock = Date.now();
        const maze = fakeMaze();
        const slow = newer((made) => made.leaks.inside.push("^(?:a+)+$"));
        const signature = await signed(slow);
        let asked = 0;
        const doFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).includes("/v1/rules/")) {
                asked++;
                return Response.json({ text: slow, signature });
            }
            return String(input).endsWith("/v1/pack") ? Response.json(pack({ ttlSeconds: 60, rules: JSON.parse(slow).number })) : maze.fetch(input, init);
        }) as typeof fetch;
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: doFetch, now: () => clock, rulesKey: KEY, ...quiet });
        for (const [later, times] of [[0, 1], [3600_000, 1], [25 * 3600_000, 2]]) {
            clock += later;
            await plugin.handle(visit("/"));
            for (let tick = 0; tick < within(40); tick++) await new Promise((resolve) => setTimeout(resolve, 10));
            expect(asked, `${later}`).toBe(times);
        }
    }, 30_000);

    it("cannot make the plugin hold people for next to nothing, nor nobody for anything", async () => {
        for (const [name, count] of [["missing", 1], ["refusedBare", 1], ["signIns", 2], ["records", 1000], ["timesServed", 100]] as const) {
            expect(await take(newer((made) => (made.enough[name] = count))), name).toMatch(new RegExp(`^${name} is ${count}`));
        }
        // Nor people in their browsers, whom it takes a good deal more to hold.
        for (const [name, count] of [["missing", 5], ["signIns", 3], ["records", 500]] as const) {
            expect(await take(newer((made) => (made.people[name] = count))), name).toMatch(new RegExp(`^${name} is ${count}`));
        }
        expect(await take(newer((made) => (made.enough.missing = 4)))).toBeNull();
        expect(rules().enough.missing).toBe(4);
    });

    it("are left alone when they are broken in any way", async () => {
        for (const text of ["", "{}", "[]", "null", '{"number":99}', newer((made) => delete made.enough.missing), newer((made) => (made.signs.tools = "(")), newer((made) => (made.signs.freeText = "all")), newer((made) => made.leaks.inside.push("x".repeat(3000)))]) {
            expect(await take(text), text.slice(0, 40)).toMatch(/cannot be read/);
        }
        expect(rules().number).toBe(written().number);
    });
});

describe("how newer rules arrive", () => {
    const start = async (answer: () => Response | Promise<Response>, options: Partial<Parameters<typeof createMaze>[0]> = {}) => {
        const maze = fakeMaze(pack({ rules: written().number + 1 }));
        const asked: string[] = [];
        const said: string[] = [];
        const doFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).includes("/v1/rules/")) {
                asked.push(String(input));
                return answer();
            }
            return maze.fetch(input, init);
        }) as typeof fetch;
        let clock = Date.now();
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: doFetch, now: () => clock, rulesKey: KEY, ...quiet, warn: (line) => void said.push(line), ...options });
        await plugin.matches("/");
        await settled();
        // Newer rules are tried out in small steps.
        for (let turn = 0; turn < 300 && asked.length > 0 && rules().number === written().number && said.length === 0; turn++) {
            await new Promise((resolve) => setTimeout(resolve, 5));
        }
        const caught = async () => (await plugin.handle(visit(BREW), { clientIp: "203.0.113.9", own: async () => 200, outside: async () => new Response("outside") })) !== null;
        return { asked, said, maze, caught, later: async () => ((clock += 10 * 60_000), await plugin.matches("/"), await settled()) };
    };

    it("by themselves, with the list the plugin asks for anyway", async () => {
        const text = withTeapot();
        const signature = await signed(text);
        const site = await start(() => Response.json({ text, signature }));
        expect(await site.caught()).toBe(true);
        expect(site.asked).toEqual([`${ENDPOINT}/v1/rules/${written().number + 1}`]);
        await site.later();
        expect(site.asked, "once is enough").toHaveLength(1);
        expect(site.said).toEqual([]);
        expect(mazeCalls(site.maze)).toHaveLength(1);
    });

    it("and where something is wrong with them the plugin says so once, and goes on as before", async () => {
        const text = withTeapot();
        const site = await start(() => Response.json({ text, signature: "AAAA" }));
        expect(await site.caught()).toBe(false);
        await site.later();
        expect(site.asked).toHaveLength(1);
        expect(site.said).toEqual([`Cantic Maze goes on by the rules it has. Newer ones, number ${written().number + 1}, are not used: they are not signed by us.`]);
        for (const answer of [() => new Response("down", { status: 503 }), () => Promise.reject(new Error("offline")), () => Response.json([1]), () => new Response("not json")]) {
            expect(await (await start(answer)).caught()).toBe(false);
        }
    }, 30_000);

    it("not at all where the owner says so", async () => {
        const site = await start(() => new Response("never asked"), { freshRules: false });
        expect(site.asked).toEqual([]);
    });
});
