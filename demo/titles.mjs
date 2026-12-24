// Fifty million things that somebody might type.
//
// Wikipedia publishes the titles of all its articles: names, films, songs, products, places, in every language and with every
// sign there is. None of them was written with this plugin in mind. Each is put into a field here, in an address and in a form, as a
// person's browser would send it. What is refused is written down word for word.
//
//   mkdir titles && cd titles
//   for l in en de sv fr es it nl pt pl ca tr da; do curl -O "https://dumps.wikimedia.org/${l}wiki/latest/${l}wiki-latest-all-titles-in-ns0.gz"; done
//   npm run titles -- titles        # writes demo/titles.md, in about ten minutes

import * as fs from "node:fs";
import * as path from "node:path";
import * as readline from "node:readline";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import * as zlib from "node:zlib";

import { isSure, signsOf } from "../dist/hunt.js";
import { rules } from "../dist/rules.js";
import { signsInSent } from "../dist/sent.js";

const BROWSER = new Headers({ "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" });

/** Whether the website would refuse somebody who types this into a field. */
function isRefused(title) {
    const said = encodeURIComponent(title);
    return signsOf({ method: "GET", target: `/shop?item=${said}`, headers: BROWSER }).some(isSure) || signsInSent("application/x-www-form-urlencoded", `size=${said}`, false, { isBare: false, isTool: false }).length > 0;
}

if (!isMainThread) {
    const { plain } = rules().signs;
    const refused = [];
    let count = -1;
    for await (const line of readline.createInterface({ input: fs.createReadStream(workerData).pipe(zlib.createGunzip()) })) {
        // The first line says what the others are.
        const title = line.replace(/_/g, " ");
        if (count++ >= 0 && !plain.test(title) && isRefused(title)) refused.push(title);
    }
    parentPort.postMessage({ count, refused });
} else {
    const folder = process.argv[2] ?? "titles";
    const files = fs.readdirSync(folder).filter((name) => name.endsWith(".gz")).map((name) => path.join(folder, name)).sort((one, other) => fs.statSync(other).size - fs.statSync(one).size);
    if (files.length === 0) throw new Error(`There is no list of titles in ${folder}. The first lines of this file say where to get them.`);
    const all = { count: 0, refused: [] };
    const waiting = [...files];
    await Promise.all(Array.from({ length: Math.max(1, availableParallelism() >> 1) }, async () => {
        for (let file = waiting.shift(); file !== undefined; file = waiting.shift()) {
            const { count, refused } = await new Promise((resolve, reject) => new Worker(new URL(import.meta.url), { workerData: file }).once("message", resolve).once("error", reject));
            console.log(`${path.basename(file)}: ${count} titles, ${refused.length} refused`);
            all.count += count;
            all.refused.push(...refused);
        }
    }));
    const number = (count) => count.toLocaleString("en-GB");
    const different = [...new Set(all.refused.map((title) => title.toLowerCase()))].sort();
    fs.writeFileSync(new URL("titles.md", import.meta.url), `## ${number(Math.floor(all.count / 1e6))} million things that somebody might type

Wikipedia publishes the titles of all its articles: names, films, songs, places and products, with every sign there is. We put those in ${files.length} languages into a field, one by one, as a person's browser would send them.

| | |
|---|---|
| Titles | ${number(all.count)} |
| **Refused** | **${number(all.refused.length)}**, ${((1e6 * all.refused.length) / all.count).toFixed(1)} of a million |

All of them, each written once: ${different.map((title) => `\`${title.replace(/`/g, "ˋ")}\``).join(", ")}.
`);
    console.log(fs.readFileSync(new URL("titles.md", import.meta.url), "utf8"));
}
