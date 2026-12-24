// Plays requests that real people's browsers sent through the plugin, a million of them, and tricks that somebody
// collected. Our own shop (compare.mjs) shows only what we thought of ourselves.
//
//   npm run real -- legitimate.zip malicious.zip older
//
// The two files are open-appsec's, which makes a firewall and published them so that firewalls can be compared. They are
// in https://github.com/openappsec/waf-comparison-project (under Data). "older" is a folder with two older collections:
// normalTrafficTraining.txt and normalTrafficTest.txt of CSIC 2010, from https://www.tic.itefi.csic.es/dataset/, and
// payload_full.csv from https://github.com/Morzeux/HttpParamsDataset.
//
// The plugin's look is all that is tried here: the recordings do not say how the websites answered. It takes about three
// minutes, and needs the command unzip. What comes out is written to demo/real.md, and is part of the published results.

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";

import { createMaze } from "../dist/core.js";
import { goesThroughKnownHole, isSure, signsOf } from "../dist/hunt.js";
import { signsInSent } from "../dist/sent.js";

const [people, tricks, older] = process.argv.slice(2);
if (older === undefined) {
    console.error("Say where they are: npm run real -- legitimate.zip malicious.zip older");
    process.exit(1);
}

const LOOKED_AT = 128 * 1024;
const LIST = { version: "1", mode: "active", ttlSeconds: 3600, traps: ["/.env", "/.git/config", "/backup.zip", "/admin.php"], prefixes: [], headers: {}, advertise: { robots: [], links: [], comments: [] }, hunt: true, watch: false, held: [], lets: true, doors: { knows: true } };

const namesIn = (zip) =>
    spawnSync("unzip", ["-Z1", zip], { encoding: "utf8", maxBuffer: 1e8 })
        .stdout.split("\n")
        .filter((name) => name.endsWith(".json"));

/** The requests of one recording. Some are longer than any text can be, and are taken apart as they lie there. */
function* requestsIn(zip, name) {
    const bytes = spawnSync("unzip", ["-p", zip, name], { maxBuffer: 2 ** 31 - 1 }).stdout;
    if (bytes.length < 4e8) {
        yield* JSON.parse(bytes.toString("utf8"));
        return;
    }
    const [QUOTE, BACKSLASH, OPENS, CLOSES] = [...'"\\{}'].map((letter) => letter.charCodeAt(0));
    let [depth, begins, inText] = [0, 0, false];
    for (let at = 0; at < bytes.length; at++) {
        const one = bytes[at];
        if (inText) {
            if (one === BACKSLASH) {
                at++;
            } else if (one === QUOTE) {
                inText = false;
            }
        } else if (one === QUOTE) {
            inText = true;
        } else if (one === OPENS && depth++ === 0) {
            begins = at;
        } else if (one === CLOSES && --depth === 0 && at - begins < 4e8) {
            yield JSON.parse(bytes.subarray(begins, at + 1).toString("utf8"));
        }
    }
}

/** A recorded request as a server would have it. */
function asked({ method = "GET", url, headers = {}, data = "" }) {
    const said = new Headers();
    for (const [name, value] of Object.entries(headers)) {
        try {
            said.append(name, String(value));
        } catch {
            // No server takes a header like that.
        }
    }
    return { method: String(method).toUpperCase(), target: String(url).startsWith("/") ? url : `/${String(url).replace(/^https?:\/\/[^/]*\/?/i, "")}`, headers: said, sent: String(data).slice(0, LOOKED_AT) };
}

const SITE = "https://shop.example.com";
const outside = async () => new Response("as a stranger");

/** A website of its own, for one visitor who asks for something once a second. ask says whether they were refused. */
async function openWebsite() {
    let clock = Date.now();
    const fetch = async (input) => Response.json(String(input).endsWith("/v1/pack") ? LIST : { pass: true });
    const plugin = createMaze({ siteKey: "cd_x", endpoint: "https://maze.example", fetch, now: () => clock, warn: () => {} });
    await plugin.matches("/");
    return async function ask({ method, target, headers, sent }) {
        clock += 1000;
        let request;
        try {
            request = new Request(new URL(target, SITE), { method: /^(?:HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/.test(method) ? method : "GET", headers });
        } catch {
            request = new Request(SITE, { headers });
        }
        return (await plugin.handle(request, { clientIp: "198.51.100.7", answers: true, target, method, sent: async () => ({ bytes: new TextEncoder().encode(sent), isWhole: true }), own: async () => 200, outside, send: outside })) !== null;
    };
}

/** Whoever is shut out stays so, whatever they ask for next: their own browser asking for the front page tells. */
const isShutOut = (ask, { headers }) => ask({ method: "GET", target: "/", headers, sent: "" });

async function playPeople() {
    const all = { people: 0, requests: 0, forms: 0, refused: 0, shutOut: 0, hosts: {} };
    for (const name of namesIn(people)) {
        const ask = await openWebsite();
        let last = null;
        for (const one of requestsIn(people, name)) {
            last = asked(one);
            all.requests++;
            all.forms += last.sent === "" ? 0 : 1;
            if (await ask(last)) {
                all.refused++;
                const host = last.headers.get("host") ?? "";
                all.hosts[host] = (all.hosts[host] ?? 0) + 1;
                console.error(`refused: ${last.method} ${host}${last.target.slice(0, 100)}, for ${shownBy(last)}`);
            }
        }
        all.people++;
        all.shutOut += last !== null && (await isShutOut(ask, last)) ? 1 : 0;
        if (all.people % 50 === 0) {
            console.error(`${all.people} people, ${all.requests} requests, ${all.refused} refused, ${all.shutOut} shut out`);
        }
    }
    return all;
}

/** What shows a hunt in a request, for whoever reads along. */
const shownBy = (one) => [...signsOf(one).filter(isSure), ...(one.sent === "" ? [] : signsInSent(one.headers.get("content-type") ?? "", one.sent, false, { isBare: true, isTool: false }))].map(({ sign, about }) => `${sign} in ${JSON.stringify((about ?? "").slice(0, 160))}`).join(" and ");

/** A nought is worth something only where the count can be anything else: somebody who does hunt has to be shut out here. */
async function tryTheCount() {
    const ask = await openWebsite();
    const hunts = asked({ url: "/item?id=1%27%20or%20%271%27=%271", headers: { "user-agent": "curl/8.9.1" } });
    if (await isShutOut(ask, hunts) || !(await ask(hunts)) || !(await isShutOut(ask, hunts))) {
        throw new Error("Somebody who hunts is not shut out here: what is counted means nothing.");
    }
}

/** What each kind of trick is called there, and here. */
const KINDS = { sqli: "A question to the database in a field", cmdexe: "A command in a field", traversal: "A way out of a folder", xxe: "XML that reaches for a file", log4shell: "The hole in Log4j", shellshock: "The hole in Bash", xss: "A script for somebody else's browser" };

function playTricks() {
    const isSeen = ({ method, target, headers, sent }, isTool) =>
        signsOf({ method, target, headers }).some(isSure) || (sent !== "" && (signsInSent(headers.get("content-type") ?? "", sent, false, { isBare: true, isTool }).length > 0 || goesThroughKnownHole({ method, target, headers }, sent)));
    const rows = namesIn(tricks).map((name) => {
        const all = [...requestsIn(tricks, name)].map(asked);
        return { kind: /(\w+)\.json$/.exec(name)[1], of: all.length, byProgram: all.filter((one) => isSeen(one, true)).length, byBrowser: all.filter((one) => isSeen(one, false)).length };
    });
    const order = Object.keys(KINDS);
    return rows.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

/** Whether one request by itself would be refused, whoever sends it. */
const isRefused = (one, isTool) => signsOf(one).some(isSure) || (one.sent !== "" && signsInSent(one.headers.get("content-type") ?? "", one.sent, false, { isBare: true, isTool }).length > 0);

/** Requests that researchers in Spain made up for a shop of theirs, as a text of them one after another. Its cookies are left out, so that nobody counts as signed in. */
function playShop() {
    const all = { of: 0, refused: 0 };
    for (const file of ["normalTrafficTraining.txt", "normalTrafficTest.txt"]) {
        for (const text of fs.readFileSync(`${older}/${file}`, "latin1").split(/\r?\n(?=(?:GET|POST|PUT) http)/)) {
            const [head, ...rest] = text.split(/\r?\n\r?\n/);
            const [first, ...lines] = head.trim().split(/\r?\n/);
            const [, method, url] = /^(\S+) http:\/\/[^/]+(\/\S*)? HTTP/.exec(first) ?? [];
            if (method !== undefined) {
                const headers = Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1).trim()]).filter(([name]) => !/^cookie$/i.test(name)));
                all.of++;
                all.refused += isRefused(asked({ method, url: url ?? "/", headers, data: rest.join("\n").trim() }), false) ? 1 : 0;
            }
        }
    }
    return all;
}

/** Things that people put into the fields of forms: names, streets, numbers. Each is tried in an address and in a form, from a program too. */
function playValues() {
    const all = { of: 0, refused: 0 };
    for (const [, quoted] of fs.readFileSync(`${older}/payload_full.csv`, "utf8").matchAll(/^"((?:[^"]|"")*)","\d+","norm","norm"\r?$/gm)) {
        const field = `p=${encodeURIComponent(quoted.replaceAll('""', '"'))}`;
        all.of++;
        all.refused += isRefused(asked({ url: `/x?${field}` }), true) || isRefused(asked({ method: "POST", url: "/x", headers: { "content-type": "application/x-www-form-urlencoded" }, data: field }), true) ? 1 : 0;
    }
    return all;
}

const number = (count) => count.toLocaleString("en-GB");
const orNone = (count) => (count === 0 ? "none" : number(count));
const share = (part, whole) => `${((100 * part) / whole).toFixed(1)}%`;

await tryTheCount();
const seen = await playPeople();
const rows = playTricks();
const [shop, values] = [playShop(), playValues()];
if (shop.of === 0 || values.of === 0) {
    throw new Error("The older collections could not be read.");
}
const together = rows.reduce((sum, row) => ({ of: sum.of + row.of, byProgram: sum.byProgram + row.byProgram, byBrowser: sum.byBrowser + row.byBrowser }), { of: 0, byProgram: 0, byBrowser: 0 });
const asRow = (name, { of, byProgram, byBrowser }) => `| ${name} | ${number(of)} | ${share(byProgram, of)} | ${share(byBrowser, of)} |`;
const hosts = Object.keys(seen.hosts).sort((a, b) => seen.hosts[b] - seen.hosts[a]);
const ADS = "ad.doubleclick.net";

const text = `## A million requests of real people

open-appsec makes a firewall. It recorded what people's browsers sent while they used well-known websites, and [published it](https://github.com/openappsec/waf-comparison-project) so that firewalls can be compared. We play every recording through the plugin, as one visitor of one website.

| | |
|---|---|
| Recordings, each of one person who browses for a while | ${number(seen.people)} |
| Requests in them | ${number(seen.requests)} |
| Those that send something, such as a form | ${number(seen.forms)} |
| **People who were shut out** | **${number(seen.shutOut)}** |
| Requests that were refused | ${number(seen.refused)}${seen.refused === 0 ? "" : ` (${((100 * seen.refused) / seen.requests).toFixed(4)}%)`} |
${hosts.length === 0 ? "" : `\nThey went to ${hosts.map((host) => `${host} (${number(seen.hosts[host])})`).join(", ")}.${hosts.includes(ADS) ? ` ${ADS} is a server for advertisements that is sent whole web pages inside an address.` : ""}\n`}
The same source has requests with a known trick in them. So many of those are recognised at the very first one, before the website has seen anything of it:

| The trick | Requests | Sent by a program | Sent by a browser |
|---|---|---|---|
${rows.map((row) => asRow(KINDS[row.kind] ?? row.kind, row)).join("\n")}
${asRow("Together", together)}

A script for somebody else's browser counts in a form that somebody fills in who is not signed in, and in what a tool sends that somebody runs by hand. It does not in data that a page sends by itself, because pages send pieces of themselves all day, nor in fields where people put pages of theirs. The recordings do not say how the websites answered, so what the plugin goes by in the answers is not tried here.

What went wrong in this set we have put right, so it is no longer one that the plugin has never seen. Two older collections are: nothing went wrong in them, and so nothing was changed because of them. The plugin would refuse ${orNone(shop.refused)} of the ${number(shop.of)} ordinary requests that [Spain's research council](https://www.tic.itefi.csic.es/dataset/) made up for a shop, and ${orNone(values.refused)} of ${number(values.of)} [ordinary values of form fields](https://github.com/Morzeux/HttpParamsDataset).
`;
fs.writeFileSync(new URL("real.md", import.meta.url), text);
console.log(text);
