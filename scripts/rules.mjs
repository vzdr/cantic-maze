// Writes rules.json into the code, as src/built-in.ts: a plugin has its rules from the start and
// asks nobody for them. Run it after every change to rules.json ("npm run rules"). A test says so
// when it was forgotten.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const text = JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, "rules.json"), "utf8")));
fs.writeFileSync(path.join(root, "src", "built-in.ts"), `// Written by scripts/rules.mjs from rules.json. Change that file, not this one.\nexport const BUILT_IN = ${JSON.stringify(text)};\n`);
