// Draws docs/demo.svg, the picture on the front page. It starts the demo (npx @cantic/maze demo), asks both of its shops the four things that the demo has somebody
// try, and writes down what they really answered: node scripts/picture.mjs, after npm run build.
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const demo = spawn(process.execPath, [path.join(root, "dist/cli.js"), "demo"], { stdio: ["ignore", "pipe", "inherit"] });
process.on("exit", () => demo.kill("SIGINT"));
let said = "";
demo.stdout.on("data", (text) => (said += text));
const until = async (what) => {
    for (let tries = 0; tries < 100; tries++, await new Promise((resolve) => setTimeout(resolve, 100))) {
        const found = what();
        if (found) return found;
    }
    throw new Error(`The demo did not come up:\n${said}`);
};
const shops = await until(() => (said.includes("WHAT THE PLUGIN DOES") ? [...new Set(said.match(/http:\/\/127\.0\.0\.1:\d+/g))].slice(0, 2) : null));
/** As curl asks, by which the demo knows it. */
const ask = (shop, address) =>
    new Promise((resolve, reject) => {
        http.get(`${shop}${address}`, { headers: { "user-agent": "curl/8.7.1", accept: "*/*", cookie: "session=demo-ben" } }, (response) => {
            let text = "";
            response.on("data", (piece) => (text += piece)).on("end", () => resolve(text));
        }).on("error", reject);
    });
/** What stands in an answer, in few words, and nothing that does not. */
const cut = (line) => (line.length > 24 ? `${line.slice(0, 22)}...` : line);
const inShort = (text) => {
    const read = text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : null;
    if (Array.isArray(read)) {
        return read[0].item !== undefined ? read.map(({ item, total }) => `${item}, ${total}`) : read.slice(0, 2).map(({ name, phone }) => `${name}, ${phone}`);
    }
    return read === null ? [cut(text.split("\n").find((line) => line.includes("KEY")))] : [read.error];
};
const ASKED = [
    { address: "/api/orders", says: "Signed in as Ben, a program asks for the orders.", looks: ["", ""] },
    { address: "/.env", says: "Then it looks for the shop's settings.", looks: ["", "bait"], note: "made up, as bait" },
    { address: "/api/orders", says: "And asks for the orders again.", looks: ["open", "shut"], note: "logged out, and not told" },
    { address: "/api/customers", says: "And finds a list that the shop forgot to lock.", looks: ["open", "shut"], note: "kept back" },
];
const rows = [];
for (const asked of ASKED) {
    rows.push({ ...asked, answers: [inShort(await ask(shops[0], asked.address)), inShort(await ask(shops[1], asked.address))] });
}
const why = await until(() => /curl is LOCKED OUT now, (because it [^.]*\/\.env)\./.exec(said)?.[1]);

const [WIDTH, LEFT, FIRST, SECOND, TOP, ROW] = [900, 28, 372, 642, 92, 76];
const escaped = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const text = (x, y, kind, words) => `<text x="${x}" y="${y}" class="${kind}">${escaped(words)}</text>`;
const drawn = rows.map(({ address, says, looks, note, answers }, at) => {
    const y = TOP + at * ROW;
    const answer = (x, lines, look) => lines.map((line, number) => text(x, y + 24 + number * 19, `code ${look}`.trim(), line)).join("");
    return [
        `<line x1="${LEFT}" x2="${WIDTH - LEFT}" y1="${y}" y2="${y}" class="rule"/>`,
        `<g style="animation-delay:${(0.4 + at * 2.4).toFixed(1)}s">${text(LEFT, y + 24, "code", `curl shop${address}`)}${text(LEFT, y + 45, "small", says)}</g>`,
        `<g style="animation-delay:${(1.3 + at * 2.4).toFixed(1)}s">${answer(FIRST, answers[0], looks[0])}</g>`,
        `<g style="animation-delay:${(1.7 + at * 2.4).toFixed(1)}s">${answer(SECOND, answers[1], looks[1])}${note === undefined ? "" : text(SECOND, y + 45, "small", note)}</g>`,
    ].join("");
});
const height = TOP + rows.length * ROW + 52;
const all = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}" width="${WIDTH}" height="${height}" role="img" aria-label="The same four requests to the same shop, without the plugin and with it. With it, whoever looked for the settings is logged out from then on.">
<style>
text{font:15px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;fill:#e6edf3}
.head{font-weight:600;font-size:16px}.small{font-size:13px;fill:#8d96a0}.code{font:14px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.shut{fill:#7ee787}.open{fill:#ff7b72}.bait{fill:#e3b341}.rule{stroke:#30363d}
g{animation:come .5s ease-out both}@keyframes come{from{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:reduce){g{animation:none}}
</style>
<rect width="${WIDTH}" height="${height}" rx="12" fill="#0d1117"/>
${text(LEFT, 50, "head", "The same requests to the same shop")}${text(FIRST, 50, "head", "Without")}${text(SECOND, 50, "head", "With Cantic Maze")}
${text(LEFT, 72, "small", "from npx @cantic/maze demo")}
${drawn.join("\n")}
<g style="animation-delay:${(1.2 + rows.length * 2.4).toFixed(1)}s"><line x1="${LEFT}" x2="${WIDTH - LEFT}" y1="${height - 52}" y2="${height - 52}" class="rule"/>${text(LEFT, height - 21, "small", `The shop's log: curl is locked out, ${why}. It isn't told.`)}</g>
</svg>
`;
fs.writeFileSync(path.join(root, "docs/demo.svg"), all);
console.log(`docs/demo.svg: ${all.length} letters`);
process.exit(0);
