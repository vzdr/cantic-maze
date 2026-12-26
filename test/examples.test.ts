// The examples that start with "docker compose up": what each promises about itself is so in its files.

import * as fs from "node:fs";
import * as path from "node:path";

import { describe, expect, it } from "vitest";

import { VERSION } from "../src/core.js";

const EXAMPLES = path.join(import.meta.dirname, "..", "examples");
const all = fs.readdirSync(EXAMPLES, { withFileTypes: true }).filter((one) => one.isDirectory()).map((one) => one.name);
/** Those that somebody starts on their own computer. */
const names = all.filter((name) => fs.existsSync(path.join(EXAMPLES, name, "compose.yaml")));
const read = (...parts: string[]) => fs.readFileSync(path.join(EXAMPLES, ...parts), "utf8");

describe("the examples", () => {
    it("are all in the list of them", () => {
        expect(names).toEqual(["express", "flask", "in-front"]);
        expect(all.filter((name) => !names.includes(name))).toEqual(["cloudflare"]);
        for (const name of all) {
            expect(read("README.md")).toContain(`[${name}](${name})`);
        }
    });

    it.each(names)("%s says in a few lines what to do, and says it as the others do", (name) => {
        const lines = read(name, "README.md").trim().split("\n");
        expect(lines.length).toBeLessThanOrEqual(15);
        expect(lines).toContain("1. `docker compose up`");
        expect(lines.slice(4)).toEqual(read(names[0], "README.md").trim().split("\n").slice(4));
        expect(read(name, "README.md")).not.toMatch(/\u2014/);
    });

    it.each(names)("%s can be reached from its own computer alone, and the plugin in it reaches nobody", (name) => {
        const compose = read(name, "compose.yaml");
        const published = [...compose.matchAll(/^ {4}ports: \[(.+)\]$/gm)].flatMap(([, all]) => all.split(", "));
        expect(published).toEqual(['"127.0.0.1:4001:4001"', '"127.0.0.1:4002:4002"']);
        // Only what stands in the street has a way out, and the plugin is not in there.
        const services = compose.split(/^services:\n/m)[1].split(/^networks:\n/m)[0].split(/^(?= {2}[\w-]+:$)/m);
        const isInside = services.filter((one) => /^ {2}[\w-]+:$/m.test(one)).map((one) => [/^ {2}([\w-]+):$/m.exec(one)?.[1], /^ {4}networks: \[(.+)\]$/m.exec(one)?.[1]]);
        expect(isInside.filter(([, networks]) => networks !== "inside")).toEqual([["street", "inside, default"]]);
        expect(compose).toMatch(/^ {2}inside:\n {4}internal: true$/m);
        // It guards by itself, and says so in one of the places where that can be said. Nobody is given a key that they could copy.
        const all = [compose, ...(fs.existsSync(path.join(EXAMPLES, name, "Dockerfile")) ? [read(name, "Dockerfile")] : [])].join("\n");
        expect(all).toMatch(/CANTIC_SITE_KEY: alone\n|"cs_alone"|command: cs_alone /);
        expect(all).not.toMatch(/\bcd_|CANTIC_ENDPOINT|CANTIC_SITE_KEY: (?!alone\n|"off"\n)/);
        expect(compose).toContain('CANTIC_TRUST_PROXY: "1"\n');
    });

    it("has a Worker that asks for its key, and has none in it", () => {
        const { cloudflare } = JSON.parse(read("cloudflare", "package.json"));
        expect(Object.keys(cloudflare.bindings)).toEqual(["CANTIC_SITE_KEY"]);
        expect(read("cloudflare", ".dev.vars.example")).toBe("CANTIC_SITE_KEY=\n");
        expect(read("cloudflare", "src/index.js")).toContain('export { default } from "@cantic/maze/cloudflare";');
        expect(read("cloudflare", "wrangler.jsonc")).toContain('"nodejs_compat"');
        expect(fs.readdirSync(path.join(EXAMPLES, "cloudflare")).map((name) => read("cloudflare", name === "src" ? "src/index.js" : name)).join("\n")).not.toMatch(/\bc[dos]_[0-9a-f]/);
    });

    it("have the plugin of this version in them", () => {
        expect(JSON.parse(read("express", "package.json")).dependencies["@cantic/maze"]).toBe(VERSION);
        expect(JSON.parse(read("cloudflare", "package.json")).dependencies["@cantic/maze"]).toBe(VERSION);
        expect(read("flask", "Dockerfile")).toContain(`COPY --from=ghcr.io/vzdr/cantic-maze:${VERSION} /maze /maze\n`);
        expect(read("in-front", "compose.yaml")).toContain(`image: ghcr.io/vzdr/cantic-maze:${VERSION}\n`);
    });
});
