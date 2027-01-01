// The same shop and the same visitors twice: once without the plugin, and once with it.
//
//   npm install && npm run build
//   node demo/next-shop.mjs .next-shop
//   node demo/worker-shop.mjs .worker-shop
//   node demo/compare.mjs [the file to write the results to] [.next-shop] [.worker-shop]
//
// It is played on a plain Node server, in front of a shop in Python, and on Next.js and as a Cloudflare Worker as well where the folder
// of a shop that is ready is given (the second and the third line make one each). The maze service is not open, so a small stand-in takes
// its part here: being shut out is the plugin's own work. With MAZE_SERVICE=<path to a built cantic-maze> the real one is used.
//
// The demo shop (demo/next-shop/lib/shop.js) has holes on purpose, such as an address that hands over
// more than it should, and a list of its customers that anybody can read who finds it. Something
// goes for them in two ways: straight, with its very first request (FIRST), and after it has looked
// around and shown what it is (HUNTERS). Each comes from an address of its own, and what counts is whether
// it gets what it came for. Then visitors who must never notice anything use the shop. What is written
// down is what was really answered, nothing else. It runs on this machine only, and touches no website
// but the demo shop.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { aPageTakes, caughtAfter, FIRST, HUNTERS, NAME, pause, play, sentFrom, VISITORS, visitor } from "./scenes.mjs";

const out = process.argv[2] ?? "";
const [nextFolder, workerFolder] = [process.argv[3], process.argv[4]].map((folder) => (folder === undefined || folder === "" ? "" : path.resolve(folder)));
const binary = process.env.MAZE_SERVICE ?? "";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const MAZE = "http://127.0.0.1:47770";
let site = "";
const started = [];
process.on("exit", () => started.forEach((child) => child.kill("SIGTERM")));
async function until(what, ready) {
    for (let attempt = 0; attempt < 200; attempt++) {
        try {
            if (await ready()) {
                return;
            }
        } catch {
            // Not up yet.
        }
        await pause(150);
    }
    throw new Error(`${what} did not come up`);
}

/** The website's key where there is no real service, and what lies in its made-up settings file. By the second key the stand-in knows a shop that has the plugin since today. */
const [KEY, SINCE_TODAY, TAKEN] = ["cd_" + "0".repeat(64), "cd_" + "1".repeat(64), "made-up-for-this-shop"];
/** The addresses that the owner wants shut for whoever is not signed in, and how often a plugin has asked for its list. */
const shutByOwner = [];
let listsAsked = 0;
/** Lets the plugin know that there is something new, the way the service does, and waits until it has asked for it. A shop without the plugin never does. */
async function tellPlugin(at, key) {
    const before = listsAsked;
    for (let tries = 0; tries < 12 && listsAsked === before; tries++) {
        await at("the service", {}, "192.0.2.9").ask(`/.well-known/cantic-decoy-check-${createHash("sha256").update(`cantic-decoy-check:${key}`).digest("hex").slice(0, 16)}`);
        await pause(300);
    }
}
/** The owner's part: the plugin hears of them, and they press the button for an address. */
const ownerWith = (key) => ({
    before: async (at) => {
        shutByOwner.length = 0;
        await tellPlugin(at, key);
    },
    shut: async (at, address) => {
        shutByOwner.push(address);
        await tellPlugin(at, key);
    },
});
/** Takes the maze service's part, as far as the plugin asks anything of it: a list, the search engines, and an answer in the maze's name. */
function standIn() {
    const json = (response, status, body) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    const maze = (status, text, kind = "application/json") => ({ pass: false, status, headers: [["content-type", kind]], bodyBase64: Buffer.from(text).toString("base64") });
    http.createServer(async (request, response) => {
        let sent = "";
        for await (const piece of request) {
            sent += piece;
        }
        if (request.url === "/v1/pack") {
            listsAsked++;
            // In a week the service has seen which programs and pages of the shop's read there. On the first day it has not.
            const key = (request.headers.authorization ?? "").replace("Bearer ", "");
            const isSettled = key !== SINCE_TODAY;
            return json(response, 200, { version: "1", mode: "active", ttlSeconds: 300, traps: ["/.env"], prefixes: [], headers: {}, advertise: { robots: [], links: [], comments: [] }, latest: version, site, hunt: true, watch: false, held: [], lets: true, doors: { open: [], shut: shutByOwner, leaky: [], guarded: [], callers: [], knows: isSettled, settled: isSettled }, known: "1", taken: [createHash("sha256").update(`cantic-decoy-taken:${key}:${TAKEN}`).digest("hex").slice(0, 16)] });
        }
        if (request.url === "/v1/door") {
            return response.writeHead(204).end();
        }
        if (request.url.startsWith("/v1/known/")) {
            return json(response, 200, { version: "1", ranges: ["66.249.64.0/19"] });
        }
        const { path: address = "", observe = false, tripped = [], ip = "" } = sent === "" ? {} : JSON.parse(sent);
        if (tripped.length > 0 && !caughtAfter.has(ip)) {
            caughtAfter.set(ip, sentFrom.get(ip));
        }
        return json(response, 200, observe ? { pass: true } : address === "/.env" ? maze(200, `DB_PASSWORD=${TAKEN}\n`, "text/plain") : maze(address.endsWith("/login") ? 401 : 403, '{"error":"refused"}'));
    }).listen(Number(new URL(MAZE).port), "127.0.0.1").unref();
    return KEY;
}

const data = fs.mkdtempSync(path.join(os.tmpdir(), "compare-"));
const quiet = ["ignore", fs.openSync(path.join(data, "log"), "w"), fs.openSync(path.join(data, "err"), "w")];
/** The kinds of server the shop runs on: what starts it, and on which ports it runs without the plugin and with it. */
const KINDS = [
    { name: "Node", ports: { without: 47771, with: 47772 }, start: (port, env) => spawn("node", [path.join(root, "demo/site.mjs")], { env: { PATH: process.env.PATH, PORT: String(port), DEMO_TRUST_PROXY: "1", ...env }, stdio: quiet }) },
];
/** A website in another language, which the plugin stands in front of. Where there is no Python on this machine it is left out. */
if (spawnSync("python3", ["--version"]).status === 0) {
    const shop = ["python3", path.join(root, "demo/python-shop.py")];
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, CANTIC_TRUST_PROXY: "1" };
    const start = (port, more) => {
        const [program, ...words] = "CANTIC_SITE_KEY" in more ? ["node", path.join(root, "dist/cli.js"), "front", "--", ...shop] : shop;
        return spawn(program, words, { env: { ...env, PORT: String(port), ...more }, stdio: quiet });
    };
    KINDS.push({ name: "Python", ports: { without: 47777, with: 47778 }, start });
}
if (nextFolder !== "") {
    const { version: running } = JSON.parse(fs.readFileSync(path.join(nextFolder, "node_modules/next/package.json"), "utf8"));
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, NEXT_TELEMETRY_DISABLED: "1", CANTIC_TRUST_PROXY: "1" };
    KINDS.push({ name: `Next.js ${running.split(".")[0]}`, ports: { without: 47773, with: 47774 }, start: (port, more) => spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(port)], { cwd: nextFolder, env: { ...env, ...more }, stdio: quiet }) });
}
if (workerFolder !== "") {
    const env = { PATH: process.env.PATH, HOME: process.env.HOME };
    KINDS.push({ name: "Cloudflare", ports: { without: 47775, with: 47776 }, start: (port, more) => spawn("node", [path.join(root, "demo/worker-shop.mjs"), workerFolder, "run"], { env: { ...env, PORT: String(port), ...more }, stdio: quiet }) });
}

if (binary === "") {
    KINDS.push({ ...KINDS[0], isFirstDay: true, ports: { with: 47779 } });
}

let siteKey = "";
if (binary === "") {
    siteKey = standIn();
} else {
    started.push(spawn(binary, ["maze", "--addr", new URL(MAZE).host, "--data-dir", data, "--open-enrollment", "--allow-local-sites"], { stdio: quiet }));
    await until("the maze service", async () => (await fetch(`${MAZE}/v1/legal`)).ok);
}

const played = [];
for (const { name, ports, start, isFirstDay = false } of KINDS) {
    if (binary !== "") {
        ({ siteKey } = await (await fetch(`${MAZE}/v1/sites`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ site: `http://127.0.0.1:${ports.with}` }) })).json());
    }
    site = `http://${NAME}`;
    const key = isFirstDay ? SINCE_TODAY : siteKey;
    const owner = ownerWith(key);
    started.push(...(isFirstDay ? [] : [start(ports.without, {})]), start(ports.with, { CANTIC_SITE_KEY: key, CANTIC_ENDPOINT: MAZE }));
    if (!isFirstDay) {
        await until("the shop without it", async () => (await fetch(`http://127.0.0.1:${ports.without}/pricing`)).ok);
    }
    await until("the maze", async () => /^[A-Z0-9_]+=/m.test((await visitor(ports.with, "192.0.2.1", { "user-agent": "warm-up" }).ask("/.env")).text));
    // The shop without the plugin is the same on any day.
    played.push({ name, isFirstDay, title: isFirstDay ? "With it, on its first day" : `With it, on ${name}`, without: isFirstDay ? played[0].without : await play(ports.without, owner), withIt: await play(ports.with, owner), takes: isFirstDay ? [] : await aPageTakes([ports.without, ports.with]) });
}

const count = (list) => list.filter(({ got }) => got).length;
/** One line for each of them, with a column for the shop without the plugin, and one for it with the plugin on each kind of server. */
const table = (what, list, of, said) =>
    [
        `| ${what} | Without the plugin | ${played.map(({ title }) => title).join(" | ")} |`,
        `|---|---|${played.map(() => "---|").join("")}`,
        ...list.map(([does], index) => `| ${does[0].toUpperCase()}${does.slice(1)} | ${said(of(played[0].without)[index], true)} | ${played.map(({ withIt }) => said(of(withIt)[index], false)).join(" | ")} |`),
    ].join("\n");
const inARow = new Intl.ListFormat("en", { type: "conjunction" });
const grown = played.filter(({ isFirstDay }) => !isFirstDay);
const each = (of, list) => inARow.format(grown.map(({ name, withIt }) => `${count(of(withIt))} of ${list.length} on ${name}`));
const firstDay = (of) => played.filter(({ isFirstDay }) => isFirstDay).map(({ withIt }) => count(of(withIt)))[0] ?? 0;
const [first, hunters, visitors] = [(one) => one.first, (one) => one.hunters, (one) => one.visitors];
const longest = Math.max(...played.flatMap(({ withIt }) => withIt.hunters.map(({ after = 0 }) => after)));
const text = `# Test results

Version ${version}, ${new Date().toISOString().slice(0, 10)}. Nothing here is typed in by hand. \`demo/compare.mjs\` plays all of it against a small shop on one computer, once without the plugin and once with it, on each kind of server, and writes this file. Run it yourself:

\`\`\`sh
npm install
npm run compare
\`\`\`

${binary === "" ? "The maze service is not open, so a small stand-in takes its part. Being shut out is the plugin's own work. The shop has had the plugin for a week, except in the last column." : "The real maze service took part in this."}

The shop has holes on purpose. One address hands over more than it should. A list of its customers can be read by anybody who finds it. Whoever is signed in can read everybody's invoices. And its sign-in takes some things for a mail address that are none. The plugin has been there for more than a week, and a few customers have used the shop before anything else comes.

Every request of it and every answer are in [demo/log.txt](demo/log.txt).

## Something goes straight for a hole

It comes from an address of its own, and has shown nothing before. Did it get what it came for?

${table("What its first request does", FIRST, first, ({ got }) => (got ? "got it" : "shut out"))}

**${count(played[0].without.first)} of ${FIRST.length} got what they came for without the plugin. With it: ${each(first, FIRST)}.**${firstDay(first) > 0 ? ` On the first day ${firstDay(first)} of ${FIRST.length} still do. What gets out then is what the shop hands to anybody who asks. The plugin has to see first which programs and pages of the shop's own read there, or it would stop those. Once the owner has pressed "Shut it" for the list, it is shut for all who come after that, in the next table as well.` : ""} The last one asks, as a person's browser would, for something the shop gives to everybody. It is kept back because it is named for customers, tells of several, and nobody in a browser had been given it for a week. In the first week after the plugin is put in it goes out, and so it does wherever people do use such an address: whether that is meant only the owner knows. They are told at once, and one press shuts the address for everybody who is not signed in.

## Something hunts

Did it get what it came for, after it had first shown what it is? The number says after how many of its requests it was caught.

${table("What it does", HUNTERS, hunters, ({ got, after }, isWithout) => (got ? "got it" : isWithout || after === undefined ? "shut out" : `shut out, after ${after}`))}

**${count(played[0].without.hunters)} of ${HUNTERS.length} got what they came for without the plugin. With it: ${each(hunters, HUNTERS)}.**${firstDay(hunters) > 0 ? ` On the first day ${firstDay(hunters)} of ${HUNTERS.length}, for the same reason.` : ""}${longest > 0 ? ` The slowest to be caught had sent ${longest} requests: what looks like a person in a browser is given more room than a program, so that no real person is shut out.` : ""}

## Somebody just uses the shop

Was everything answered as it should be?

${table("Who it is", VISITORS, visitors, ({ got }) => (got ? "yes" : "NO"))}

**With the plugin, everything was as it should be for ${each(visitors, VISITORS)}.**

${fs.readFileSync(new URL("real.md", import.meta.url), "utf8").trim()}

\`npm run real\` plays all of that again, and says where to get the two files.

${fs.readFileSync(new URL("titles.md", import.meta.url), "utf8").trim()} \`npm run titles\` plays them again.

${fs.readFileSync(new URL("readers.md", import.meta.url), "utf8").trim()} \`npm run readers\` sends all of them again.

${fs.readFileSync(new URL("beside.md", import.meta.url), "utf8").trim()}

## What it costs

${grown.map(({ name, takes: [without, withIt] }) => `On ${name} the shop answers a page in ${without.toFixed(2)} milliseconds without the plugin, and in ${withIt.toFixed(2)} with it.`).join(" ")} That is the middle one of three thousand. An ordinary visitor waits for nothing else.

## What this does not show

- The plugin mends no hole. It keeps most of what comes for one away from it. Mend the hole all the same.
- What your website gives to every browser goes out to a browser until you shut that address. You are told of it at once. Only a list that is named for people or their orders is kept back by itself, and only where nobody in a browser was given it for a week.
- One request that looks like any other gets what it asks for: one customer who reads one other customer's bill, once. Nobody can tell that from outside. Going through many of them is stopped.
- Whoever has somebody's password, or their stolen sign-in, is that person to your website.
- A hole in what your website is built with has to be closed by updating that. Some of them are open before any plugin is asked. The installer tells you where it knows of one.
- A trick that nobody has seen before may be recognised by nothing. Once we know one, every website looks for it within the hour, without an update.
- Something that comes back from another address, under another name, and carries nothing over starts afresh. The next sign it shows ends that.
- The shop is ours, and so are the tests on it. If you know a way round, please tell us (SECURITY.md).
- An AI agent can tell the fakes for what they are. One that we tried soon did. That is why being shut out does not depend on what it believes. The bait is only there to be touched.
`;
/** Every request of every scene, with the answer of the shop without the plugin, and of the one with it. */
function writtenDown({ name, without, withIt }) {
    const short = (said, most) => {
        const plain = said.replace(/[^\x20-\x7e]+/g, " ").trim();
        return plain.length > most ? `${plain.slice(0, most)}... (${said.length} letters)` : plain;
    };
    const told = ({ status, text: answer }) => `${status} ${short(answer, 90)}`.trim();
    const scenes = (title, list, of) => [
        `${title}\n${"=".repeat(title.length)}`,
        ...list.map(([does], index) => {
            const [bare, guarded] = [of(without)[index], of(withIt)[index]];
            const lines = bare.asked.map((asked, at) => {
                const other = guarded.asked[at];
                return [`${String(at + 1).padStart(4)}. ${asked.method} ${short(asked.address, 160)}${asked.body === undefined ? "" : `\n      sends:   ${short(asked.body, 160)}`}`, `      as:      ${short(asked.name, 60)}, from ${asked.from}`, `      without: ${told(asked)}`, `      with:    ${other === undefined ? "(not asked)" : told(other)}`].join("\n");
            });
            return `${does[0].toUpperCase()}${does.slice(1)}\n${"-".repeat(does.length)}\n${lines.join("\n")}`;
        }),
    ];
    return [
        `Every request of npm run compare, and every answer, on ${name}. Version ${version}, ${new Date().toISOString().slice(0, 10)}.\n\ndemo/compare.mjs wrote this file. "without" is the shop as it is, and "with" the same shop with the plugin.\nBoth were asked the same, one after the other. Long answers are cut. All names in them are made up.`,
        ...scenes("Something goes straight for a hole", FIRST, first),
        ...scenes("Something hunts", HUNTERS, hunters),
        ...scenes("Somebody just uses the shop", VISITORS, visitors),
    ].join("\n\n");
}
if (out !== "") {
    fs.writeFileSync(out, text);
    fs.writeFileSync(path.join(root, "demo/log.txt"), `${writtenDown(played[0])}\n`);
}
console.log(text);
const wrong = played.map(({ isFirstDay, without, withIt }) => (isFirstDay ? 0 : count(withIt.hunters)) + VISITORS.length - count(withIt.visitors) + (HUNTERS.length - count(without.hunters))).reduce((sum, one) => sum + one, 0);
process.exit(wrong === 0 ? 0 : 1);
