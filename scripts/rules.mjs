// Writes rules.json into the code, as src/built-in.ts: a plugin has its rules from the start and
// asks nobody for them. The lists of search engines, and of scanners that companies order for themselves,
// go in beside them. Run it after every change to one of them ("npm run rules"). With --check it only says
// whether that was forgotten, which a test asks.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Where the lists lie, seen from here. */
const LISTS = "php";
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, name), "utf8"));
const ranges = ["crawlers", "scanners"].flatMap((name) => Object.values(read(`${LISTS}/${name}.json`).lists).flat());
const files = {
    "built-in.ts": `// Written by scripts/rules.mjs from rules.json. Change that file, not this one.\nexport const BUILT_IN = ${JSON.stringify(JSON.stringify(read("rules.json")))};\n`,
    "known-built-in.ts": `// Written by scripts/rules.mjs from the lists of search engines and scanners. Change those files, not this one.\nexport const KNOWN_BUILT_IN = ${JSON.stringify([...new Set(ranges)].sort().join(" "))};\n`,
};
for (const [name, text] of Object.entries(files)) {
    const file = path.join(root, "src", name);
    if (!process.argv.includes("--check")) {
        fs.writeFileSync(file, text);
    } else if (fs.readFileSync(file, "utf8") !== text) {
        console.error(`src/${name} is not up to date. Run: npm run rules`);
        process.exitCode = 1;
    }
}
