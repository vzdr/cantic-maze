// Clients that somebody had written for the website's own API, most often by an AI agent that watched what a browser asks for. There are many of them, and each is a customer's script. They say of
// themselves what the browser said, or a part of it, whichever program they really are. All that they do is read what they may, page after page, and come back tomorrow for the same.

import { describe, expect, it } from "vitest";

import { anywhere, type Headers_, shop } from "./sessions.js";

const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const SITE = "https://shop.acme-store.com";
const USUAL = { accept: "*/*", "accept-encoding": "gzip, deflate, br", "accept-language": "en-US,en;q=0.9" };
const A_SCRIPTS = { "sec-fetch-dest": "empty", "sec-fetch-mode": "cors", "sec-fetch-site": "same-origin" };
/** What such clients were seen to say, from none of it to all. */
const CLIENTS: [string, Headers_][] = [
    ["all that a browser says", { "user-agent": CHROME, ...USUAL, origin: SITE, referer: `${SITE}/search`, ...A_SCRIPTS }],
    ["a browser's name, and where it says it comes from", { "user-agent": CHROME, ...USUAL, origin: SITE, referer: `${SITE}/` }],
    ["a browser's name", { "user-agent": CHROME, accept: "application/json", "accept-language": "es-ES,es;q=0.9" }],
    ["its own name, and what a script on a page says", { "user-agent": "python-requests/2.32.3", ...USUAL, origin: SITE, ...A_SCRIPTS }],
    ["its own name", { "user-agent": "python-requests/2.32.3", accept: "*/*", "accept-encoding": "gzip, deflate" }],
    ["the name of another program", { "user-agent": "node", accept: "*/*", ...A_SCRIPTS }],
];

describe.each([
    ["where the platform says how the website answered", {}],
    ["where requests are sent on through the plugin", { isSentThrough: true }],
])("a client that says %s", (_, way) => {
    it.each(CLIENTS)("of itself %s reads all that it may, today and tomorrow", async (_name, headers) => {
        const site = shop(way);
        const from = anywhere();
        await site.opened();
        const turnedAway: string[] = [];
        const reads = async (address: string, also: Headers_ = {}) => {
            const { status, text } = await site.ask(from, address, { ...headers, ...also });
            // The website says with every answer of which address that is, or whose.
            if (!text.includes(`<h1>${address.split("?")[0]}</h1>`) && !text.includes('"of":"anna@mail.test"')) {
                turnedAway.push(`${address} ${status}`);
            }
        };
        for (let day = 0; day < 2; day++) {
            // It finds out first whether there is an easier way.
            for (const address of ["/", "/robots.txt", "/sitemap.xml", "/feed"]) {
                await reads(address);
            }
            for (let page = 1; page <= 40; page++) {
                await reads(`/pricing?page=${page}`);
            }
            const mine = await site.signsIn(from, "anna", headers, "token");
            await reads("/api/orders", mine);
            for (let letter = 1001; letter <= 1060; letter++) {
                await reads(`/api/letters/${letter}`, mine);
            }
            site.clock.at += 24 * 60 * 60_000;
        }
        expect(turnedAway).toEqual([]);
    });
});
