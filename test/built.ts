// The plugin as it is run: each file of src/ as a script of its own. Building it with tsc takes many times as long.

import * as fs from "node:fs";
import * as path from "node:path";

import ts from "typescript";

const SRC = path.join(import.meta.dirname, "..", "src");

/** Writes all of it into a folder, which is made where it is not there. */
export function buildInto(folder: string, module = ts.ModuleKind.ESNext) {
    fs.mkdirSync(folder, { recursive: true });
    for (const name of fs.readdirSync(SRC)) {
        const { outputText } = ts.transpileModule(fs.readFileSync(path.join(SRC, name), "utf8"), { compilerOptions: { module, target: ts.ScriptTarget.ES2022 } });
        fs.writeFileSync(path.join(folder, name.replace(/\.ts$/, ".js")), outputText);
    }
}
