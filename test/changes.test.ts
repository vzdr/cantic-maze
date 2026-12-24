import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { changesIn, difference } from "../src/changes.js";
import { valueAt } from "../src/code.js";

let dir = "";
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
const folder = (files: Record<string, string>) => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-changes-"));
    Object.entries(files).forEach(([name, text]) => fs.writeFileSync(path.join(dir, name), text));
    return dir;
};
const all = () => Object.fromEntries(fs.readdirSync(dir).map((name) => [name, fs.statSync(path.join(dir, name)).isFile() ? fs.readFileSync(path.join(dir, name), "utf8") : "a folder"]));

describe("the changes in a website's folder", () => {
    const make = (isDry: boolean) => {
        const changes = changesIn(folder({ "a.js": "one\ntwo\nthree\n", "b.js": "b\n" }), isDry);
        changes.put("a.js", "one\nTWO\nthree\nfour\n");
        changes.put("a.js", "one\nTWO\nthree\nfour\n");
        changes.move("b.js", "c.js");
        changes.put("b.js", "new\n");
        changes.put("in/d.js", "d\n");
        changes.drop("c.js");
        return changes;
    };

    it("are made, or only shown, and read the same either way", () => {
        const should = ["Change a.js", "    - two", "    + TWO", "    + four", "Rename b.js to c.js, unchanged", "New file b.js", "    + new", "New file in/d.js", "    + d", "Delete c.js"];
        const [shown, made] = [make(true).shown(), [] as string[]];
        expect(shown).toEqual(should);
        expect(all()).toEqual({ "a.js": "one\ntwo\nthree\n", "b.js": "b\n" });
        const dry = make(true);
        expect([dry.read("a.js"), dry.read("b.js"), dry.read("c.js"), dry.read("in/d.js"), dry.read("none")]).toEqual(["one\nTWO\nthree\nfour\n", "new\n", null, "d\n", null]);
        const real = make(false);
        made.push(...real.shown());
        expect(made).toEqual(should);
        expect(all()).toEqual({ "a.js": "one\nTWO\nthree\nfour\n", "b.js": "new\n", in: "a folder" });
        expect([real.read("in/d.js"), real.read("c.js")]).toEqual(["d\n", null]);
    });

    it("are said once for each file, however often it is written", () => {
        for (const isDry of [true, false]) {
            const changes = changesIn(folder({ "a.js": "one\ntwo\n", "b.js": "b\n" }), isDry);
            changes.put("a.js", "ONE\ntwo\n");
            changes.put("new.js", "1\n");
            changes.put("b.js", "B\n");
            changes.put("new.js", "1\n2\n");
            changes.put("a.js", "ONE\ntwo\nthree\n");
            expect(changes.shown()).toEqual(["Change a.js", "    - one", "    + ONE", "    + three", "New file new.js", "    + 1", "    + 2", "Change b.js", "    - b", "    + B"]);
            expect(changes.written()).toEqual([{ file: "a.js", before: "one\ntwo\n" }, { file: "new.js", before: null }, { file: "b.js", before: "b\n" }]);
            // Written as it was, there is nothing to say of it.
            changes.put("a.js", "one\ntwo\n");
            expect(changes.shown().slice(0, 1)).toEqual(["New file new.js"]);
        }
    });

    it("name only the lines that differ, wherever they stand", () => {
        const before = ["import a", "", "function b() {", "  return 1;", "}", ""].join("\n");
        expect(difference(before, before.replace("import a", "import a\nimport t").replace("function", "async function").replace("  return 1;", "  return 1;\n  t();"))).toEqual(["    + import t", "    - function b() {", "    + async function b() {", "    +   t();"]);
        expect(difference("", "")).toEqual([]);
    });
});

describe("a value that code writes out", () => {
    it("is read as it is meant", () => {
        const code = String.raw`{ // where it runs
            matcher: ['/a', "/((?!_next|[^?]*\\.(?:css|js)).*)", /* and */ { source: "/x\u0041\'", missing: [{ type: 'header', key: "p" },], locale: false }, ${"`/t`"}],
        } satisfies Config;`;
        expect(valueAt(code, 0)).toEqual({ matcher: ["/a", "/((?!_next|[^?]*\\.(?:css|js)).*)", { source: "/xA'", missing: [{ type: "header", key: "p" }], locale: false }, "/t"] });
        expect(valueAt('x = "/a"', 4)).toBe("/a");
    });

    it("is not guessed at where it has to be worked out", () => {
        for (const code of ["[...all]", "[paths]", '{ matcher }', '"/a" + b', "[`/${a}`]", '["/a"].concat(b)', "{ a: 1 }", '["/a"', "{ 'a' }", "", '["/a" "/b"]']) {
            expect(valueAt(code, 0), code).toBeUndefined();
        }
    });
});
