// One Worker in front of many websites, each with its own key.

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { keysOfMany } from "../src/keys.js";
import { ENDPOINT, pack } from "./helpers.js";

const [ANAS, BENS] = ["cd_anas", "cd_bens"];
const BOTH = `www.ana.example=${ANAS}, https://Shop.Ben.example/=${BENS}\n uat.ben.example=off`;
/** Which key the maze service was asked with, and which addresses the websites themselves were asked for. */
let [asked, reached]: [string[], string[]] = [[], []];

beforeEach(() => {
    [asked, reached] = [[], []];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        const { origin, pathname, host } = new URL(request.url);
        if (origin === ENDPOINT) {
            asked.push(`${request.headers.get("authorization")?.replace("Bearer ", "")} ${pathname}`);
            return pathname === "/v1/pack" ? Response.json(pack({ doors: { knows: true } })) : Response.json({ pass: true });
        }
        reached.push(`${host}${pathname}`);
        return new Response(request.headers.get("cookie") === null ? "sign in first" : "Ana's page");
    });
});
afterEach(() => vi.unstubAllGlobals());

const ask = async (worker: ReturnType<typeof withMaze>, host: string, path: string, set: string = BOTH) =>
    (await worker.fetch(new Request(`https://${host}${path}`, { headers: { "user-agent": "curl/8.7.1", cookie: "session=ana", "cf-connecting-ip": "198.51.100.9" } }), { CANTIC_SITE_KEY: set, CANTIC_ENDPOINT: ENDPOINT })).text();

it("reads which key is for which website, however somebody writes that down", () => {
    expect([...(keysOfMany(BOTH) ?? [])]).toEqual([
        ["www.ana.example", ANAS],
        ["shop.ben.example", BENS],
        ["uat.ben.example", "off"],
    ]);
    expect([...(keysOfMany("a.example=cd_1\nb.example=cd_2") ?? [])]).toEqual([
        ["a.example", "cd_1"],
        ["b.example", "cd_2"],
    ]);
    expect([...(keysOfMany('a.example:8443="cd_1" , nonsense') ?? [])]).toEqual([["a.example", "cd_1"]]);
    // One key, one word, and a text of somebody's own with such a mark in it.
    for (const one of ["cd_0123", "", "off", "alone", "alone:a=b", "alone:123=x", "cs_alone:123=x y=z", "cs_0123"]) {
        expect(keysOfMany(one), one).toBeNull();
    }
});

it("guards each website with its own key, and what is caught at one is a stranger's at that one alone", async () => {
    const worker = withMaze({ warn: () => undefined });
    await ask(worker, "www.ana.example", "/");
    await ask(worker, "shop.ben.example", "/");
    await vi.waitFor(() => expect(asked.filter((one) => one.endsWith("/v1/pack")).sort()).toEqual([`${ANAS} /v1/pack`, `${BENS} /v1/pack`]));
    await ask(worker, "www.ana.example", "/pricing?ref=1+union+select+1,2,3--");
    expect(await ask(worker, "www.ana.example", "/account")).toBe("sign in first");
    expect(await ask(worker, "shop.ben.example", "/account")).toBe("Ana's page");
    expect(asked.filter((one) => one.endsWith("/v1/maze")).every((one) => one.startsWith(ANAS))).toBe(true);
});

it("passes everybody on where a website has no key, or where that says off, and says of the first that it does", async () => {
    const warned: string[] = [];
    const worker = withMaze({ warn: (said) => warned.push(said) });
    for (let nth = 0; nth < 3; nth++) {
        expect(await ask(worker, "ana.example", "/?q=1+union+select+1,2,3--")).toBe("Ana's page");
        expect(await ask(worker, "uat.ben.example", "/?q=1+union+select+1,2,3--")).toBe("Ana's page");
    }
    expect(warned).toEqual(["Cantic Maze does nothing for ana.example: CANTIC_SITE_KEY has keys for www.ana.example, shop.ben.example, uat.ben.example, and none for this one."]);
    expect(asked).toEqual([]);
    // Anybody can come by a name that they made up, where a Worker stands in front of all names there are.
    for (let nth = 0; nth < 100; nth++) {
        await ask(worker, `made-up-${nth}.ben.example`, "/");
    }
    expect(warned).toHaveLength(20);
});

it("goes by the keys that are set now", async () => {
    const worker = withMaze({ warn: () => undefined });
    await ask(worker, "www.ana.example", "/");
    await ask(worker, "www.ana.example", "/", "www.ana.example=cd_newer");
    await vi.waitFor(() => expect(asked).toContain("cd_newer /v1/pack"));
    // And one key alone is for whatever comes, as ever.
    await ask(worker, "anything.example", "/", "cd_one");
    await vi.waitFor(() => expect(asked).toContain("cd_one /v1/pack"));
});
