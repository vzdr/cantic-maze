import { describe, expect, it } from "vitest";

import { byComposer, putsBack, requiredBy, withAgain, withoutAgain, writesFirstPage } from "../src/composer.js";

const RUNS = putsBack("cantic-maze", "web");
const SAID = JSON.stringify(RUNS);
const scriptsOf = (text: string | null) => (JSON.parse(text ?? "{}") as { scripts: Record<string, string | string[]> }).scripts;

describe("a composer.json that has the line put back after each install", () => {
    it("runs it with PHP itself, and nothing where the folder is gone", () => {
        expect(RUNS).toBe(`@php -r "@include './cantic-maze/again.php';" web`);
    });

    it.each([
        ["no scripts", '{\n    "name": "a/b",\n    "require": {\n        "drupal/core-recommended": "^11"\n    }\n}\n', [RUNS], [RUNS]],
        ["none, and two steps in", '{\n  "require": {}\n}', [RUNS], [RUNS]],
        ["other scripts", '{\n    "scripts": {\n        "test": "phpunit",\n        "post-autoload-dump": ["@clear"]\n    },\n    "extra": {}\n}\n', RUNS, RUNS],
        ["an empty list of them", '{\n    "scripts": {},\n    "extra": { "a": [1, 2] }\n}\n', RUNS, RUNS],
        ["a single one there already", '{\n    "scripts": {\n        "post-install-cmd": "@auto-scripts"\n    }\n}\n', ["@auto-scripts", RUNS], RUNS],
        ["several there already", '{\n    "scripts": {\n        "post-install-cmd": [\n            "@auto-scripts",\n            "npm run build -- \\"a, b\\""\n        ],\n        "post-update-cmd": ["@auto-scripts"],\n        "auto-scripts": {\n            "cache:clear": "symfony-cmd"\n        }\n    }\n}\n', ["@auto-scripts", 'npm run build -- "a, b"', RUNS], ["@auto-scripts", RUNS]],
        ["an empty one there already", '{\n\t"scripts": {\n\t\t"post-update-cmd": []\n\t}\n}\n', RUNS, [RUNS]],
    ])("has it among %s, and is as before without it, to the letter", (_what, before, install, update) => {
        const after = withAgain(before, RUNS);
        const all = scriptsOf(after);
        expect([all["post-install-cmd"], all["post-update-cmd"]].map((one) => [one].flat())).toEqual([[install].flat(), [update].flat()]);
        expect(withoutAgain(after ?? "")).toBe(before);
        // Once more, also for another folder: it is there once.
        expect(withAgain(after ?? "", RUNS)).toBe(after);
        expect(withAgain(after ?? "", putsBack("web/cantic-maze-0123456789ab", "web"))).toBe(after?.replaceAll("./cantic-maze/again.php", "./web/cantic-maze-0123456789ab/again.php"));
        // All the rest says what it said.
        const { scripts, ...rest } = JSON.parse(after ?? "") as Record<string, unknown>;
        const { scripts: were, ...others } = JSON.parse(before) as Record<string, unknown>;
        expect(rest).toEqual(others);
        expect(scripts).toMatchObject(Object.fromEntries(Object.entries((were ?? {}) as object).filter(([name]) => !name.startsWith("post-"))));
    });

    it("reads as somebody would have written it", () => {
        expect(withAgain('{\n    "name": "a/b"\n}\n', RUNS)).toBe(`{\n    "name": "a/b",\n    "scripts": {\n        "post-install-cmd": ${SAID},\n        "post-update-cmd": ${SAID}\n    }\n}\n`);
        expect(withAgain('{\n    "scripts": {\n        "post-install-cmd": [\n            "@one"\n        ]\n    }\n}\n', RUNS)).toBe(
            `{\n    "scripts": {\n        "post-install-cmd": [\n            "@one",\n            ${SAID}\n        ],\n        "post-update-cmd": ${SAID}\n    }\n}\n`,
        );
    });

    it("is left alone where that is not certain", () => {
        for (const odd of ["", "{", "[]", '{"scripts": "none"}', '{\n  "scripts": { }\n}', '{"scripts": {"post-install-cmd": {"a": "b"}}}', '{"name":"on/one-line"}']) {
            expect(withAgain(odd, RUNS), odd).toBeNull();
        }
    });

    it("says where Composer has put the plugin, and nothing where it has not", () => {
        expect(byComposer('{"require":{"cantic/maze":"^0.17"}}')).toBe("vendor/cantic/maze/maze");
        expect(byComposer('{"require":{"cantic/maze":"*"},"config":{"vendor-dir":"lib/others"}}')).toBe("lib/others/cantic/maze/maze");
        // What is only there for working on the website is not there where it runs.
        for (const none of [null, "{not json", "null", "{}", '{"require":{"cantic/other":"*"}}', '{"require-dev":{"cantic/maze":"*"}}']) {
            expect(byComposer(none), String(none)).toBeUndefined();
        }
    });

    it("says whether Composer writes the website's first page", () => {
        const needing = (...names: string[]) => JSON.stringify({ require: Object.fromEntries(names.map((name) => [name, "*"])), "require-dev": { "drupal/core-composer-scaffold": "*" } });
        for (const name of ["drupal/core-composer-scaffold", "typo3/cms-core", "magento/product-community-edition", "mage-os/product-community-edition"]) {
            expect(writesFirstPage(needing("php", name)), name).toBe(true);
        }
        expect([writesFirstPage(needing("laravel/framework", "symfony/runtime")), writesFirstPage("{not json"), writesFirstPage("null"), requiredBy(null)]).toEqual([false, false, false, []]);
    });
});
