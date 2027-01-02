// One Worker in front of many websites, each with its own key.

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { keysOfMany } from "../src/keys.js";
import { ENDPOINT, pack, settled } from "./helpers.js";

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
        expect(await ask(worker, "blog.ana.example", "/?q=1+union+select+1,2,3--")).toBe("Ana's page");
        expect(await ask(worker, "uat.ben.example", "/?q=1+union+select+1,2,3--")).toBe("Ana's page");
    }
    expect(warned).toEqual(["Cantic Maze does nothing for blog.ana.example: CANTIC_SITE_KEY has keys for www.ana.example, shop.ben.example, uat.ben.example, and none for this one."]);
    expect(asked).toEqual([]);
    // Anybody can come by a name that they made up, where a Worker stands in front of all names there are.
    for (let nth = 0; nth < 100; nth++) {
        await ask(worker, `made-up-${nth}.ben.example`, "/");
    }
    expect(warned).toHaveLength(20);
});

it("takes a website for the same one with and without www, unless the line has both", async () => {
    const warned: string[] = [];
    const worker = withMaze({ warn: (said) => said.includes("does nothing") && warned.push(said) });
    const packs = () => [...new Set(asked.filter((one) => one.endsWith("/v1/pack")).map((one) => one.split(" ")[0]))].sort();
    for (const host of ["ana.example", "www.shop.ben.example", "www.uat.ben.example"]) {
        await ask(worker, host, "/");
    }
    await vi.waitFor(() => expect(packs()).toEqual([ANAS, BENS]));
    expect(warned).toEqual([]);
    // Whoever is caught at the one name is no stranger at the other.
    await ask(worker, "ana.example", "/pricing?ref=1+union+select+1,2,3--");
    expect(await ask(worker, "www.ana.example", "/account")).toBe("sign in first");
    expect(await ask(worker, "www.uat.ben.example", "/?q=1+union+select+1,2,3--"), "it is switched off").toBe("Ana's page");
    asked.length = 0;
    const apart = `${BOTH} ana.example=off www.shop.ben.example=cd_others`;
    expect(await ask(worker, "ana.example", "/?q=1+union+select+1,2,3--", apart)).toBe("Ana's page");
    await ask(worker, "www.shop.ben.example", "/", apart);
    await vi.waitFor(() => expect(packs()).toEqual(["cd_others"]));
});

it("knows whoever it caught at every name that has the same key, and at no other website", async () => {
    const worker = withMaze({ warn: () => undefined });
    const set = `www.ana.example=${ANAS},ana.test=${ANAS},one.example=alone:the same long text,two.example=alone:the same long text`;
    for (const host of ["www.ana.example", "one.example"]) {
        await ask(worker, host, "/", set);
        await settled();
        await ask(worker, host, "/pricing?ref=1+union+select+1,2,3--", set);
        expect(await ask(worker, host, "/account", set), host).toBe("sign in first");
    }
    expect(await ask(worker, "ana.test", "/account", set)).toBe("sign in first");
    expect(await ask(worker, "two.example", "/account", set)).toBe("Ana's page");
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

it("reads the keys out of as many variables as there are, for more websites than Cloudflare takes in one", async () => {
    const worker = withMaze({ warn: () => undefined });
    const env = { CANTIC_SITE_KEY: `"www.ana.example=${ANAS}"`, CANTIC_SITE_KEY_2: `shop.ben.example=${BENS}`, CANTIC_SITE_KEY_9: "last.example=cd_last", CANTIC_SITE_KEY_10: "never.example=cd_never", CANTIC_ENDPOINT: ENDPOINT };
    for (const host of ["www.ana.example", "shop.ben.example", "last.example", "never.example"]) {
        await worker.fetch(new Request(`https://${host}/`), env);
    }
    await vi.waitFor(() => expect(asked.filter((one) => one.endsWith("/v1/pack")).sort()).toEqual([`${ANAS} /v1/pack`, `${BENS} /v1/pack`, "cd_last /v1/pack"]));
    // What stands in the first one alone goes for all of it: that is how the plugin is switched off.
    asked.length = 0;
    expect(await (await worker.fetch(new Request("https://shop.ben.example/?q=1+union+select+1,2,3--"), { ...env, CANTIC_SITE_KEY: "off" })).text()).toBe("sign in first");
    expect(asked).toEqual([]);
});

it("says once where a Worker's own code leaves out ctx: without it the plugin is stopped in the middle of its work", async () => {
    const warned: string[] = [];
    const worker = withMaze({ warn: (said) => said.includes("ctx") && warned.push(said) });
    const env = { CANTIC_SITE_KEY: BOTH, CANTIC_ENDPOINT: ENDPOINT };
    const tasks: Promise<unknown>[] = [];
    await worker.fetch(new Request("https://www.ana.example/"), env, { waitUntil: (task) => void tasks.push(task) });
    expect(tasks.length).toBeGreaterThan(0);
    await Promise.all(tasks);
    expect(warned).toEqual([]);
    for (let nth = 0; nth < 3; nth++) {
        await worker.fetch(new Request("https://www.ana.example/"), env);
    }
    expect(warned).toEqual([expect.stringContaining("Pass on all three: maze.fetch(request, env, ctx).")]);
    // One that is switched off has nothing to finish.
    await worker.fetch(new Request("https://uat.ben.example/"), env);
    expect(warned).toHaveLength(1);
});

it.each([true, false])("hears how the website answered: with ctx %s", async (isGiven) => {
    const worker = withMaze({ origin: async () => new Response("Not here", { status: 404 }), warn: () => undefined });
    const env = { CANTIC_SITE_KEY: ANAS, CANTIC_ENDPOINT: ENDPOINT };
    const tasks: Promise<unknown>[] = [];
    const ctx = { waitUntil: (task: Promise<unknown>) => void tasks.push(task) };
    for (const name of ["search", "health", "version", "status", "metrics"]) {
        await worker.fetch(new Request(`https://www.ana.example/api/${name}`, { headers: { "user-agent": "curl/8.7.1", "cf-connecting-ip": "198.51.100.9" } }), env, isGiven ? ctx : undefined);
        await Promise.all(tasks.splice(0));
        await settled();
    }
    // Nothing is there of what it asks for, one thing after the other: that is how one who only guesses is known.
    expect(asked).toContain(`${ANAS} /v1/maze`);
});
