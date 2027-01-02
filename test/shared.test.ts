// One Worker in front of several websites, and what its owner does later: one website more, another way to write an address, one that was taken off, an update.

import * as fs from "node:fs";

import { describe, expect, it } from "vitest";

import { DEFAULT_ENDPOINT } from "../src/core.js";
import { keysOfMany } from "../src/keys.js";
import { worker } from "./worker.js";

const [ANA, BEN, UAT] = ["www.ana.example", "shop.ben.example", "uat.ben.example"];

describe("a Worker that gets one more website", () => {
    it("a website that is signed up already in this folder keeps its key and its page when a second one is added", async () => {
        const { run, signedUp, pasted } = worker();
        await run(ANA);
        const { said } = await run(ANA, BEN);
        expect(signedUp.map(({ site }) => site)).toEqual([`https://${ANA}`, `https://${BEN}`]);
        expect(keysOfMany(pasted(said))?.get(ANA)).toBe("cd_1");
    });

    it("a website that sends its visitors on to its www keeps its key when the same line is run again", async () => {
        const { run, signedUp, pasted } = worker({ "ana.example": "www.ana.example" });
        await run("ana.example", BEN);
        const { said } = await run("ana.example", BEN, UAT);
        expect(signedUp.map(({ site }) => site)).toEqual([`https://${ANA}`, `https://${BEN}`, `https://${UAT}`]);
        expect(keysOfMany(pasted(said))?.get(ANA)).toBe("cd_1");
    });

    it("both names of one website in one line are one website", async () => {
        const { run, signedUp } = worker({ "ana.example": "www.ana.example" });
        await run("ana.example", ANA, BEN);
        expect(signedUp.map(({ site }) => site)).toEqual([`https://${ANA}`, `https://${BEN}`]);
    });

    it("the same address written in two ways is one website", async () => {
        const { run, signedUp } = worker();
        await run(ANA, `https://${ANA}/`, BEN);
        expect(signedUp.map(({ site }) => site)).toEqual([`https://${ANA}`, `https://${BEN}`]);
    });

    it("update does not have the owner put one key in the place of all of them", async () => {
        const { run, pasted } = worker();
        const { said: first } = await run(ANA, BEN, UAT);
        const { said } = await run("update");
        const line = pasted(said);
        expect(line === "" || line === pasted(first), said).toBe(true);
    });

    it("one more website by itself does not have the owner put its key in the place of all others", async () => {
        const { run, pasted } = worker();
        await run(ANA, BEN);
        const { said } = await run(UAT);
        const line = pasted(said);
        expect([...(keysOfMany(line)?.keys() ?? [line])], said).toEqual([ANA, BEN, UAT]);
    });

    it("one website that was taken off the service does not keep check from saying how the others are", async () => {
        const { run, gone } = worker();
        await run(ANA, BEN, UAT);
        gone.add("cd_1");
        const { said } = await run("check");
        expect(said).toContain(BEN);
        expect(said).toContain(UAT);
    });

    it("a key that the service does not know any more is not handed out as good", async () => {
        const { run, gone } = worker();
        await run(ANA, BEN);
        gone.add("cd_1");
        const { said } = await run(ANA, BEN, UAT);
        expect(said).not.toContain(`${ANA}=cd_1,`);
    });

    it("keys of a service of the owner's own are sent to nobody else", async () => {
        const { run, asked } = worker();
        await run(ANA, BEN, "--endpoint", "https://maze.own.example");
        await run("check");
        expect(asked.filter(({ at }) => at === DEFAULT_ENDPOINT)).toEqual([]);
    });
});

describe("what its owner did elsewhere", () => {
    it("an update signs nobody up: a website that its owner took off the service stays off it", async () => {
        const { run, signedUp, gone } = worker();
        await run(ANA, BEN, UAT);
        gone.add("cd_2");
        const { said } = await run("update");
        expect(signedUp.map(({ site }) => site), said).toEqual([`https://${ANA}`, `https://${BEN}`, `https://${UAT}`]);
    });

    it("naming one new website does not sign up another one again that its owner took off the service", async () => {
        const { run, signedUp, gone } = worker();
        await run(ANA, BEN);
        gone.add("cd_2");
        const { said } = await run(UAT);
        expect(signedUp.map(({ site }) => site), said).toEqual([`https://${ANA}`, `https://${BEN}`, `https://${UAT}`]);
    });

    it("a website that an older version signed up at a service of the owner's own keeps its key", async () => {
        const { run, signedUp, keptFile } = worker();
        const own = "https://maze.own.example";
        await run(ANA, "--endpoint", own);
        // Up to 0.12 it was not written down where a website was signed up. Its page says it.
        const kept = JSON.parse(fs.readFileSync(keptFile, "utf8")) as { endpoint?: string }[];
        kept.forEach((one) => delete one.endpoint);
        fs.writeFileSync(keptFile, JSON.stringify(kept));
        const { said } = await run(ANA, BEN);
        expect(signedUp.filter(({ site }) => site === `https://${ANA}`), said).toMatchObject([{ site: `https://${ANA}`, key: "cd_1", at: own }]);
        expect(fs.readFileSync(keptFile, "utf8")).toContain("cd_1");
    });
});

describe("a Worker that is the website itself", () => {
    const APP = { "package.json": JSON.stringify({ name: "shop", scripts: { dev: "wrangler dev" }, dependencies: { hono: "4" }, devDependencies: { wrangler: "4" } }, null, 2), "wrangler.jsonc": '{ "main": "src/index.ts" }' };
    it("is not told to put one line in the place of all of its code", async () => {
        const one = worker({}, APP);
        const { said: single } = await one.run(ANA);
        expect(single, "for one website it is said right").toContain("Where your Worker is the website itself, put the plugin around its answers");
        const many = worker({}, APP);
        const { said } = await many.run(ANA, BEN);
        expect(said).not.toContain("in place of everything that's there");
    });
});

describe("keys of many websites", () => {
    it("a name with an underscore in it, which the service signs up, does not switch the plugin off for all websites", async () => {
        const { run, pasted } = worker();
        const { said } = await run("my_shop.ana.example", ANA, BEN);
        const line = pasted(said);
        expect(line).toBe(`my_shop.ana.example=cd_1,${ANA}=cd_2,${BEN}=cd_3`);
        expect([...(keysOfMany(line)?.keys() ?? [])]).toEqual(["my_shop.ana.example", ANA, BEN]);
    });

    it("the text behind alone: is taken whole, or not at all", () => {
        const text = "alone:correct horse battery staple";
        expect(keysOfMany(`www.ana.example=${text}, shop.ben.example=cd_2`)?.get("www.ana.example")).not.toBe("alone:correct");
    });
});
