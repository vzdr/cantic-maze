// A package.json that a package manager wrote anew, as its owner wrote it (manifest.ts).

import { describe, expect, it } from "vitest";

import { asItWas } from "../src/manifest.js";

const NAME = "@cantic/decoy";
type Json = Record<string, unknown> & { dependencies?: Record<string, string> };
/** What a package manager makes of it: all of it written anew, and its lists in the order of the alphabet. */
const byManager = (source: string, change: (json: Json) => void) => {
    const json = JSON.parse(source) as Json;
    change(json);
    for (const list of ["dependencies", "devDependencies"]) {
        if (json[list] !== undefined) {
            json[list] = Object.fromEntries(Object.entries(json[list] as object).sort(([one], [other]) => (one < other ? -1 : 1)));
        }
    }
    return `${JSON.stringify(json, null, 2)}\n`;
};
const put = (source: string, version = "^0.10.0") => asItWas(source, byManager(source, (json) => (json.dependencies = { ...json.dependencies, [NAME]: version })), NAME);
const taken = (source: string) => asItWas(source, byManager(source, (json) => delete json.dependencies?.[NAME]), NAME);

describe("a package.json that a package manager wrote anew", () => {
    it.each<[what: string, source: string, line: string]>([
        ["in the order of the alphabet", '{\n  "name": "shop",\n  "dependencies": {\n    "@babel/core": "7",\n    "koa": "3"\n  }\n}\n', '    "@babel/core": "7",\n    "@cantic/decoy": "^0.10.0",\n    "koa": "3"\n'],
        ["in no order", '{\n  "dependencies": {\n    "react": "19",\n    "next": "16"\n  },\n  "devDependencies": {\n    "typescript": "^5",\n    "@types/node": "^20"\n  }\n}\n', '    "next": "16",\n    "@cantic/decoy": "^0.10.0"\n  },'],
        ["with tabs, two things on a line, and no end to its last line", '{\n\t"files": ["dist", "a, }b"], "private": true,\n\n\t"dependencies": {\n\t\t"koa": "3"\n\t}\n}', '\t\t"@cantic/decoy": "^0.10.0",\n\t\t"koa": "3"\n'],
        ["on one line", '{ "name": "shop", "dependencies": { "koa": "3", "zod": "4" } }', '{ "@cantic/decoy": "^0.10.0", "koa": "3", "zod": "4" }'],
        ["without a list", '{\n    "name": "shop",\n    "scripts": {\n        "start": "node server.js"\n    }\n}\n', '    },\n    "dependencies": {\n        "@cantic/decoy": "^0.10.0"\n    }\n}\n'],
        ["with nothing in its list", '{\n  "dependencies": {},\n  "name": "shop"\n}\n', '  "dependencies": { "@cantic/decoy": "^0.10.0" },\n'],
        ["with signs written out that need not be", '{\n  "name": "caf\\u00e9",\n  "homepage": "https:\\/\\/shop.example",\n  "dependencies": {\n    "zod": "4"\n  }\n}\n', '    "@cantic/decoy": "^0.10.0",\n    "zod": "4"\n'],
    ])("has one line more, and is as it was once that is out: %s", (_what, source, line) => {
        const with_ = put(source);
        expect(with_).toContain(line);
        expect(with_.replace(/\s/g, "").length - source.replace(/\s/g, "").length).toBeLessThan(60);
        expect(JSON.parse(with_).dependencies[NAME]).toBe("^0.10.0");
        expect(taken(with_)).toBe(source);
        // Brought up to date only its version is another.
        expect(put(with_, "0.11.0")).toBe(with_.replace("^0.10.0", "0.11.0"));
    });

    it("is what the package manager wrote where that did more than this, or where it cannot be read", () => {
        const source = '{\n  "dependencies": {\n    "react": "19",\n    "next": "16"\n  }\n}\n';
        for (const more of [(json: Json) => (json.packageManager = "yarn@4"), (json: Json) => (json.dependencies = { next: "16.5.3", react: "19" })]) {
            const after = byManager(source, (json) => {
                more(json);
                json.dependencies = { ...json.dependencies, [NAME]: "1" };
            });
            expect(asItWas(source, after, NAME)).toBe(after);
        }
        expect(asItWas(source, "{ this is not JSON", NAME)).toBe("{ this is not JSON");
        expect(asItWas("", source, NAME)).toBe(source);
        // Nothing was done at all.
        expect(asItWas(source, source, NAME)).toBe(source);
    });
});
