// Marks the installer as something that can be run.
//
// The package manager marks it so when it first links the command, but not when the link is
// already there from before. Packed as runnable, it runs either way.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.chmodSync(path.join(root, "dist", "cli.js"), 0o755);

// The same code once more, for a website whose own code loads things with require: Node before
// version 22.12 cannot load the other kind that way. Only this says which kind a file is.
fs.writeFileSync(path.join(root, "dist", "cjs", "package.json"), '{ "type": "commonjs" }\n');
