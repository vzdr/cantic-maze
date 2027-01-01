// Makes the Next.js form of the demo shop ready in a folder: a copy of demo/next-shop, with this very plugin
// put in the way the installer does it, and built.
//
//   npm run build
//   node demo/next-shop.mjs <folder> [version of Next.js]
//
// compare.mjs, prove.mjs and alike.mjs then play on it.
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { nextFile, TUNNELS_FILE, tunnelsFile, wireLayout } from "../dist/wiring.js";

const [folder, version = ""] = process.argv.slice(2);
if (folder === undefined) {
    console.error("Say which folder to make it in.");
    process.exit(1);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const shop = path.resolve(folder);
const run = (command, args, cwd) => {
    const { status, stdout, stderr } = spawnSync(command, args, { cwd, encoding: "utf8", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
    if (status !== 0) {
        console.error(`${command} ${args.join(" ")}\n${stdout}${stderr}`);
        process.exit(1);
    }
    return stdout;
};

fs.mkdirSync(shop, { recursive: true });
for (const part of ["app", "lib", "package.json"]) {
    fs.cpSync(path.join(root, "demo/next-shop", part), path.join(shop, part), { recursive: true });
}
const [{ filename }] = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", shop], root));
run("npm", ["install", "--no-audit", "--no-fund", `./${filename}`, ...(version === "" ? [] : [`next@${version}`, ...(Number.parseInt(version, 10) < 15 ? ["react@18", "react-dom@18"] : [])])], shop);
const { version: installed } = JSON.parse(fs.readFileSync(path.join(shop, "node_modules/next/package.json"), "utf8"));
const name = Number(installed.split(".")[0]) >= 16 ? "proxy" : "middleware";
fs.writeFileSync(path.join(shop, `${name}.js`), nextFile(name));
fs.writeFileSync(path.join(shop, "app", `${TUNNELS_FILE}.js`), tunnelsFile(false));
const layout = path.join(shop, "app", "layout.js");
fs.writeFileSync(layout, wireLayout(fs.readFileSync(layout, "utf8"), `./${TUNNELS_FILE}`).text);
run("node", ["node_modules/next/dist/bin/next", "build"], shop);
console.log(`The shop is ready in ${shop}, on Next.js ${installed}.`);
