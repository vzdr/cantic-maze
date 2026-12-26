// What came to light when the plugin was tried on other people's work, and not on a shop of ours: on thirty million links from all over
// the web, on what a million people's browsers sent, and on the tests that Node and forty libraries come with. Each stands here once.

import { createHash } from "node:crypto";
import { Agent, createServer, get as httpGet } from "node:http";
import * as http2 from "node:http2";
import { connect } from "node:net";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";

import { afterEach, describe, expect, it } from "vitest";

import { createMaze, type MazeContext, type Pack } from "../src/core.js";
import { carriesSignIn, isNamedByItself, isSure, showsKeyIn, signsOf } from "../src/hunt.js";
import { ownStatus } from "../src/inner.js";
import { isOnlyBegun, lookedAt, mayHoldLoot, WAITED_AT_MOST_MS, WAITED_FOR_MS } from "../src/leaks.js";
import { mazeNode } from "../src/node.js";
import { signsInSent } from "../src/sent.js";
import { ENDPOINT, fakeMaze, FROM_A_PAGE, onNode, pack, quiet, settled, type Shop, shut, SITE_KEY, visit, warmed } from "./helpers.js";

const PERSON = new Headers({ "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", accept: "text/html,*/*;q=0.8", "accept-language": "en", "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" });
const PROGRAM = new Headers({ "user-agent": "LinkChecker/2.1", accept: "*/*" });
const PERSON_LOOKS = Object.fromEntries(PERSON);
const showIn = (target: string, headers = PROGRAM) => signsOf({ method: "GET", target, headers }).filter(isSure).map(({ sign }) => sign);

describe("a link as it stands on somebody's website", () => {
    it.each([
        ["with the end of a line in the middle, and another address behind it", "/papers/w22682%0Ahttp:/www.example.org/papers/w22682.ack"],
        ["with the end of a line in a word", "/index.php/About_The_Open_Web_%0AApplication_Security_Project"],
        ["with the end of a line and spaces", "/collections/all-products%0A%09%09%09%09%09/products/tan-mousse"],
        ["with the end of a line as Windows writes it", "/2025/11/09/what-it-tells-us%0D%0A-about-freedom/"],
        ["with a page's own code behind it, which somebody copied along", "/recycled/%3EOK%20Recycled%3C/a%3E%0A%20%20%20%3C/p%3E%0A%20%20"],
        ["with a letter that was written as a word", "/staff/Meyer,Andr_eacute;/index.en.php"],
        ["with a semicolon at the end of a folder", "/content/departments/View/5:field=services;/content/View/216"],
        ["to a larger picture in TYPO3", "/index.php?eID=tx_cms_showpic&file=uploads%2Fpics%2FP1063.JPG&width=800m&bodyTag=%3Cbody%20bgColor%3Dwhite%20leftmargin%3D%220%22%3E&wrap=%3Ca%20href%3D%22javascript%3Aclose%28%29%3B%22%3E%20%7C%20%3C%2Fa%3E"],
        ["that closes its own window", "/help?back=%3Ca%20href%3D%22javascript%3Aself.close()%22%3E"],
        ["with words that have no name", "/search?men%27s+shoes"],
        ["with the place of a file that has no name", "/viewer?2026/12/photo.jpg"],
        ["with another address that has no name", "/go?https://shop.example.com/a?b=c&d=e"],
        ["with nothing but names", "/list?print&page&a,b;c"],
    ])("%s is a link", (_what, target) => {
        expect(showIn(target)).toEqual([]);
        expect(showIn(target, PERSON)).toEqual([]);
    });

    it.each([
        ["a header behind the end of a line", "/go/%0d%0aSet-Cookie:%20a=b", "header-split"],
        ["the same with nothing between", "/a%0aX-Any:1", "header-split"],
        ["a page behind the end of the head", "/a%0d%0a%0d%0a%3Chtml%3E", "header-split"],
        ["a folder that is only a semicolon", "/app/;/admin", "traversal"],
        ["two dots and a semicolon", "/app/..;/admin", "traversal"],
        ["a way out of a folder, without a name", "/stats.cgi?../../../../../../etc/passwd", "traversal"],
        ["a question to a database, without a name", "/item?1%27%20or%20%271%27=%271", "injection"],
        ["code for a browser, without a name", "/a.cfc?%3Cscript%3Ealert(1)%3C/script%3E", "script"],
        ["a link that does more than close a window", "/help?back=%3Ca%20href%3D%22javascript%3Aclose();fetch(1)%22%3E", "script"],
    ])("%s is none", (_what, target, sign) => {
        expect(showIn(target)).toContain(sign);
        expect(showIn(target, PERSON)).toContain(sign);
    });
});

describe("code for somebody else's browser, in a form", () => {
    const FORM = "application/x-www-form-urlencoded";
    const PARTS = "multipart/form-data; boundary=b7";
    const CODE = "<script>alert(1)</script>";
    const parts = (name: string, value: string) => `--b7\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n--b7--\r\n`;
    const signs = (type: string, sent: string, isBare = true, isTool = false) => signsInSent(type, sent, false, { isBare, isTool }).map(({ sign }) => sign);

    it("counts whoever sends it, where nobody is signed in: a program can say that it is a browser", () => {
        for (const name of ["nickname2", "email", "website", "p", "name", "your-name", "company", "subject", "message", "comment", "form_fields[message]"]) {
            expect(signs(FORM, `${name}=${encodeURIComponent(CODE)}`), name).toEqual(["script"]);
            expect(signs(PARTS, parts(name, CODE)), name).toEqual(["script"]);
            // What a program sends counts in data as well. Pages send pieces of themselves like that all day, so what a browser sends does not.
            expect(signs("application/json", JSON.stringify({ [name]: CODE }), true, true), name).toEqual(["script"]);
            expect(signs("application/json", JSON.stringify({ [name]: CODE })), name).toEqual([]);
        }
        // Behind more fields than are read one by one.
        expect(signs(FORM, `${Array.from({ length: 700 }, (_, at) => `f${at}=v${at}'x`).join("&")}&p=${encodeURIComponent(CODE)}`)).toContain("script");
    });

    it("does not where it is the code of a film, a song or a map, which many a form asks for", () => {
        const codes = [
            '<iframe width="560" height="315" src="https://www.youtube.com/embed/dQw4w9WgXcQ" title="YouTube video player" frameborder="0" allow="autoplay; encrypted-media" allowfullscreen></iframe>',
            '<iframe src="https://player.vimeo.com/video/76979871?h=8272103f6e" width="640" height="360" frameborder="0" allow="autoplay; fullscreen" allowfullscreen></iframe>',
            '<iframe width="425" height="350" src="https://www.openstreetmap.org/export/embed.html?bbox=-0.004%2C51.47" style="border: 1px solid black"></iframe><br/><small><a href="https://www.openstreetmap.org/#map=19">View Larger Map</a></small>',
            "<iframe src='//docs.example.com/forms/viewform?embedded=true'>Loading</iframe>",
        ];
        for (const name of ["video", "map", "music", "message", "website", "field_12"]) {
            for (const code of codes) {
                expect(signs(FORM, `${name}=${encodeURIComponent(code)}`), `${name}: ${code.slice(0, 60)}`).toEqual([]);
            }
            // One that brings something along that runs is none of those.
            for (const code of ['<iframe src="https://a.example" onload="alert(1)"></iframe>', '<iframe src="javascript:alert(1)"></iframe>', '<iframe srcdoc="<script>alert(1)</script>"></iframe>', `${codes[1]}${CODE}`]) {
                expect(signs(FORM, `${name}=${encodeURIComponent(code)}`), `${name}: ${code.slice(0, 60)}`).toEqual(["script"]);
            }
        }
    });

    it("does not in what somebody writes to a website, nor of whoever is signed in, nor in what pages send by themselves", () => {
        const TOLD = `Your page says ${CODE} at the top, what is that?`;
        for (const name of ["p", "message", "comment", "name", "title"]) {
            expect(signs(FORM, `${name}=${encodeURIComponent(TOLD)}`), name).toEqual([]);
        }
        for (const told of ["This code must work:\n\n<a href=\"#contact\" onclick=\"count()\">Contact</a>", "Is this tag inside an <iframe src=\"a\"> tag", "Use a frame breaker script: \n\n<script>top.location = location</script>"]) {
            expect(signs(FORM, `message=${encodeURIComponent(told)}`), told).toEqual([]);
        }
        // Where people look for such a thing, or put a page of theirs to have it checked, tried out or shown.
        for (const name of ["q", "title", "text", "html", "content", "fragment", "code"]) {
            expect(signs(FORM, `${name}=${encodeURIComponent(CODE)}`), name).toEqual([]);
        }
        expect(signs(FORM, `widget=${encodeURIComponent(CODE)}`, false)).toEqual([]);
        expect(signs("application/json", JSON.stringify({ html: CODE, node: CODE }))).toEqual([]);
        expect(signs("text/plain;charset=UTF-8", JSON.stringify({ node: CODE }))).toEqual([]);
        // A counter's own form, with a piece of the page as JSON in one of its fields.
        expect(signs(FORM, `ev=click&button=${encodeURIComponent(JSON.stringify({ innerText: "Buy", html: '<img src="a.jpg" onload="a.b()">' }))}`)).toEqual([]);
    });
});

/** A website that is asked one thing after the other from one address, with the plugin in front. Every answer is the website's own, or the plugin's. A stranger gets toStrangers wherever the plugin asks as one. */
function website(current: Partial<Pack> = {}, options: Partial<Parameters<typeof createMaze>[0]> = {}, toStrangers = 200, shows = () => Response.json({ error: "Sign in first." }, { status: 401 })) {
    let clock = 1_800_000_000_000;
    const maze = fakeMaze(pack({ lets: true, ...current }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const warned: string[] = [];
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock, warn: (message) => void warned.push(message), ...options }));
    const ask = async (from: string, path: string, says: () => Response, headers: Record<string, string> = {}, method = "GET", sent?: string) => {
        clock += 1000;
        const request = visit(path, headers, ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"].includes(method) ? method : "GET", sent);
        const context: MazeContext = { clientIp: from, answers: true, method, own: async () => toStrangers, outside: async () => shows() };
        const instead = await plugin.handle(request, context);
        if (instead !== null) {
            return { by: "plugin", status: instead.status, isWaitedFor: false };
        }
        const look = plugin.lookAt(context);
        const other = look === null ? null : await lookedAt(says(), look);
        const { headers: said, status } = says();
        await plugin.answered(request, context, other?.status ?? status, [], said.has("www-authenticate"), said.get("content-type") ?? "");
        // An answer that is only a sample goes out at once, whatever comes of the look.
        const isWaitedFor = look !== null && look.isSample !== true;
        return isWaitedFor && other !== null ? { by: "plugin", status: other.status, isWaitedFor } : { by: "website", status: says().status, isWaitedFor };
    };
    return { ask, maze, warned, pass: (ms: number) => void (clock += ms), told: () => maze.calls.filter((call) => call.path === "/v1/door").map((call) => call.body) };
}

const missing = () => Response.json({ error: "Cannot GET" }, { status: 404 });
const fine = () => Response.json({ ok: true });

describe("a program that speaks more of HTTP than browsers do", () => {
    const listing = () => new Response("<d:multistatus/>", { status: 207, headers: { "content-type": "application/xml" } });
    const SIGNED_IN = { authorization: "Basic YW5hOmdhcmRlbg==" };

    it.each([
        ["the folders of a website, in a Mac's Finder", { "user-agent": "WebDAVFS/3.0.0 (03008000) Darwin/25.4.0 (arm64)", ...SIGNED_IN }, ["PROPFIND", "LOCK", "PUT", "UNLOCK", "MKCOL", "MOVE"]],
        ["a calendar, on a telephone", { "user-agent": "iOS/26.1 (23B85) dataaccessd/1.0", ...SIGNED_IN }, ["PROPFIND", "REPORT", "PROPPATCH", "MKCALENDAR"]],
        ["an app that asks with QUERY", { "user-agent": "GardenApp/3.1" }, ["QUERY"]],
        ["what empties a cache", { "user-agent": "CacheTool/1.0" }, ["PURGE"]],
    ])("opens %s, however many there are", async (_what, headers, methods) => {
        const { ask } = website();
        for (let folder = 0; folder < 20; folder++) {
            for (const method of methods) {
                expect((await ask("198.51.100.7", `/files/folder-${folder}/`, listing, headers, method)).by, `${method} ${folder}`).toBe("website");
            }
        }
        expect((await ask("198.51.100.7", "/files/letters/june.txt", listing, headers)).by).toBe("website");
    });

    it("is noticed where it uses what no ordinary program does", async () => {
        const { ask } = website();
        const all: string[] = [];
        for (const method of ["TRACE", "TRACK", "DEBUG", "TRACE"]) {
            all.push((await ask("198.51.100.8", `/${all.length}`, () => new Response("ok"), { "user-agent": "curl/8.9.1" }, method)).by);
        }
        expect(all.at(-1)).toBe("plugin");
    });
});

describe("somebody whose requests are turned away through no fault of their own", () => {
    const PARTNER = { "user-agent": "AcmeERP/2.1", "x-api-key": "partner-7f3a91c2d4e85b60" };
    const MINUTE = 60_000;
    const HOUR = 60 * MINUTE;

    it("is a partner's system with a key of its own, which asks for a hundred things that are not there yet", async () => {
        const { ask } = website();
        for (let article = 1; article <= 100; article++) {
            expect((await ask("198.51.100.7", `/api/articles/${70_000 + article}`, missing, PARTNER)).by, String(article)).toBe("website");
        }
        expect((await ask("198.51.100.7", "/api/articles/70001", fine, PARTNER, "PUT")).by).toBe("website");
        // A program with a cookie, as somebody has it who took one from a browser, is noticed as ever.
        const other = website();
        const all: string[] = [];
        for (let order = 1; order <= 70; order++) {
            all.push((await other.ask("198.51.100.7", `/api/orders/${order}`, missing, { "user-agent": "python-requests/2.32", cookie: "session=low" })).by);
        }
        expect(all.at(-1)).toBe("plugin");
    });

    it("is somebody who writes a program for the website, with a key, and mistypes six addresses", async () => {
        const { ask } = website();
        const DEVELOPER = { "user-agent": "PostmanRuntime/7.43.0", authorization: "Bearer a-token-of-somebodys-9" };
        for (const name of ["orders-list", "order_list", "orderlist", "listorders", "getorders", "allorders"]) {
            await ask("198.51.100.7", `/api/${name}`, missing, DEVELOPER);
        }
        expect((await ask("198.51.100.7", "/api/orders", fine, DEVELOPER)).by).toBe("website");
        // Without one it is a guess after the other.
        const guesses = website();
        for (const name of ["orders-list", "order_list", "orderlist", "listorders", "getorders"]) {
            await guesses.ask("198.51.100.8", `/api/${name}`, missing, { "user-agent": "curl/8.9.1" });
        }
        expect((await guesses.ask("198.51.100.8", "/api/orders", fine, { "user-agent": "curl/8.9.1" })).by).toBe("plugin");
    });

    it("is whoever still has an old app, which asks every morning for what was taken away last year", async () => {
        const { ask, pass } = website();
        const OLD = (person: number) => ({ "user-agent": "ShopApp/1.2 (Android 9)", cookie: `session=of-${person}` });
        const start = async (person: number) => {
            const from = `203.0.113.${person}`;
            for (const gone of ["news", "badges", "tips", "polls", "stories", "themes"]) {
                await ask(from, `/api/old-${gone}`, missing, OLD(person));
            }
            return (await ask(from, "/api/cart", fine, OLD(person))).by;
        };
        // Two people have it, one opens it in the morning, the other in the evening. From the third time on it is known.
        const days: string[] = [];
        for (let day = 0; day < 4; day++) {
            for (const person of [1, 2]) {
                days.push(await start(person));
                pass(12 * HOUR);
            }
        }
        expect(days.slice(2)).toEqual(Array(6).fill("website"));
    });

    it("is a build server with a key that asks whether twenty new packages are there yet, and then sends them", async () => {
        const PUBLISHER = { "user-agent": "pnpm/10.34 npm/? node/v24.14.0 linux x64", authorization: "Bearer of-the-build-server" };
        for (const at of ["", "/api/packages"]) {
            const { ask } = website();
            const names = Array.from({ length: 20 }, (_, nth) => `${at}/${nth % 2 === 0 ? "@acme%2f" : ""}button-${String.fromCharCode(97 + nth)}x`);
            for (const name of names) {
                expect((await ask("192.0.2.40", name, missing, PUBLISHER)).by, name).toBe("website");
            }
            for (const name of names) {
                expect((await ask("192.0.2.40", name, fine, PUBLISHER, "PUT")).by, name).toBe("website");
            }
        }
    });

    it("is git, or a file server's client, that asks without a sign-in first and with one after that, as HTTP has it", async () => {
        const GIT = { "user-agent": "git/2.52.0", accept: "*/*" };
        const signedIn = { ...GIT, authorization: "Basic YW5hOmdhcmRlbg==" };
        const { ask, pass } = website();
        const turnedAway = () => new Response("", { status: 401, headers: { "www-authenticate": 'Basic realm="git"' } });
        const names = Array.from({ length: 12 }, (_, nth) => `/team/shop-${"abcdefghijkl"[nth]}.git/info/refs`);
        // A build server starts all of them at once: every first question is answered before the first of them comes back.
        for (const name of names) {
            // Ten milliseconds after the one before.
            pass(-990);
            expect((await ask("192.0.2.50", name, turnedAway, GIT)).by, name).toBe("website");
        }
        for (const name of names) {
            expect((await ask("192.0.2.50", name, fine, signedIn)).by, name).toBe("website");
        }
        // One after the other, where half of them are no longer there.
        for (const name of names.map((one) => one.replace("shop", "old"))) {
            expect((await ask("192.0.2.51", name, turnedAway, GIT)).by, name).toBe("website");
            expect((await ask("192.0.2.51", name, missing, signedIn)).by, name).toBe("website");
        }
        // Whoever never comes back with one goes through the doors, and is held once they had time to.
        const by: string[] = [];
        for (const name of names) {
            by.push((await ask("192.0.2.52", name, turnedAway, GIT)).by);
            pass(1000);
        }
        expect(by.at(-1)).toBe("plugin");
    });

    it("is a Mac's Finder that opens a file server, and looks for its own files in every folder", async () => {
        const FINDER = { "user-agent": "WebDAVFS/3.0.0 (03008000) Darwin/25.4.0 (arm64)", authorization: "Basic YW5hOmdhcmRlbg==" };
        for (const traps of [["/.DS_Store", "/.env"], []]) {
            const { ask } = website({ traps });
            for (const path of ["/", "/.DS_Store", "/", "/._.", "/photos/", "/photos/.DS_Store", "/photos/"]) {
                expect((await ask("192.0.2.53", path, path.includes(".") ? missing : fine, FINDER, "PROPFIND")).by, path).toBe("website");
            }
        }
        // Whoever asks for that as a visitor does is looking for what somebody forgot there.
        const { ask } = website({ traps: ["/.DS_Store"] });
        expect((await ask("192.0.2.54", "/.DS_Store", missing, { "user-agent": "curl/8.9.1" })).by).toBe("plugin");
    });

    /** A system behind the website, or in front of it, that the website gives to nobody without a key. */
    const isRight = (key: string) => (key === "right" ? Response.json([{ id: 1, title: "Hello" }]) : Response.json({ error: "Say who you are." }, { status: 401 }));

    it.each([
        ["in the address", (key: string) => ({ query: `?key=${key}`, headers: {} })],
        ["in a header that the system named itself", (key: string) => ({ query: "", headers: { "xc-token": key } })],
        ["as a token", (key: string) => ({ query: "", headers: { authorization: `Bearer ${key}` } })],
    ])("is a front end on a server of its own, with its key %s, whose visitors and scanners ask for a great deal that is not there", async (_where, shows) => {
        const NODE = { "user-agent": "node", accept: "*/*" };
        const words = ["admin", "config", "backup", "users", "login", "test", "api", "env", "debug", "private", "secrets", "old", "tmp", "staging", "logs", "keys", "root", "server-status", "info", "setup"];
        const by: string[] = [];
        const { ask } = website({}, {}, 401);
        for (let round = 0; round < 6; round++) {
            for (const word of words) {
                const { query, headers } = shows("right");
                await ask("192.0.2.80", `/api/content/posts/slug/${word}${round === 0 ? "" : `-${"abcdef"[round]}`}${query}`, missing, { ...NODE, ...headers });
            }
            const { query, headers } = shows("right");
            by.push((await ask("192.0.2.80", `/api/content/posts${query}`, () => isRight("right"), { ...NODE, ...headers })).by);
        }
        expect(by).toEqual(["website", "website", "website", "website", "website", "website"]);

        // With a key that the website does not take nothing of that helps.
        const other = website({}, {}, 401);
        for (const word of words) {
            const { query, headers } = shows("made-up");
            await other.ask("192.0.2.81", `/api/content/posts/slug/${word}${query}`, missing, { ...NODE, ...headers });
        }
        const { query, headers } = shows("made-up");
        await other.ask("192.0.2.81", `/api/content/posts${query}`, () => isRight("made-up"), { ...NODE, ...headers });
        const told = other.maze.calls.map((call) => call.body as { held?: boolean; letIn?: boolean } | null);
        expect(told.some((one) => one?.held === true)).toBe(true);
        expect(told.some((one) => one?.letIn === true)).toBe(false);
    });

    it("is a front end without any key, in front of things that everybody may read, whose visitors ask for things that are gone", async () => {
        const NODE = { "user-agent": "node", accept: "*/*" };
        const words = ["admin", "backup", "exports", "private", "internal", "debug", "staging", "secrets", "red-bike", "old", "test", "config", "users", "logs", "audit"];
        const { ask, maze } = website({ traps: [] });
        for (const name of ["oak-chair", "blue-lamp", "desk-2"]) {
            expect((await ask("192.0.2.84", `/api/products/${name}`, fine, NODE)).by).toBe("website");
        }
        for (const word of words) {
            expect((await ask("192.0.2.84", `/api/products/${word}`, missing, NODE)).by, word).toBe("website");
            expect((await ask("192.0.2.85", `/api/products/${word}`, missing, FROM_A_PAGE)).by, `${word}, from a page`).toBe("website");
        }
        expect((await ask("192.0.2.84", "/api/orders", fine, NODE, "POST")).by, "and it goes on passing on what they order").toBe("website");
        expect(maze.calls.filter((call) => call.path === "/v1/maze")).toEqual([]);
        // Right under the API nothing is one of many: there such a word is what somebody tries.
        const by: string[] = [];
        for (const word of words) {
            by.push((await ask("192.0.2.86", `/api/${word}`, missing, NODE)).by);
        }
        expect(by.at(-1)).toBe("plugin");
    });

    it("is a front end without any key whose very first visitor goes to a place for staff: it goes on giving everybody the right thing, and passing on their orders", async () => {
        const NODE = { "user-agent": "node", accept: "*/*" };
        const words = ["admin", "login", "backup", "config", "test", "old", "dev", "dashboard", "phpinfo", "staging", "wp-login", "console", "users", "private", "debug", "setup", "install", "status"];
        for (const [nth, folder] of ["/api/blog", "/api", "/content/pages"].entries()) {
            const { ask } = website({ traps: ["/.env"] });
            const from = `192.0.2.${100 + nth}`;
            for (let hour = 0; hour < 5; hour++) {
                for (const word of words.slice(0, 4 + hour)) {
                    await ask(from, `${folder}/${word}`, missing, NODE);
                    for (const page of ["/api/products?slug=ash-table", "/api/products?slug=oak-chair", "/api/blog/spring", "/api/menu"]) {
                        expect((await ask(from, page, fine, NODE)).by, `${page} after ${folder}/${word}`).toBe("website");
                    }
                    expect((await ask(from, "/api/orders", fine, { ...NODE, "content-type": "application/json" }, "POST", '{"name":"Anna O\'Hara","note":"The blue one; not the red."}')).by, word).toBe("website");
                }
            }
            // A trick in an order goes no further, and whoever sends one is held for it.
            expect((await ask(from, "/api/orders", fine, { ...NODE, "content-type": "application/json" }, "POST", '{"email":"1\' OR \'1\'=\'1"}')).by).toBe("plugin");
        }
    });

    it("is a front end that has a page for every name, and hands on whatever a scanner tries there, in whichever way it writes that", async () => {
        const NODE = { "user-agent": "node", accept: "*/*" };
        const names = ".env .env.local .git/config wp-login.php xmlrpc.php phpinfo.php admin admin.php administrator login backup.zip backup.sql dump.sql config.json id_rsa .aws/credentials .DS_Store server-status actuator/env users private secrets swagger.json graphql ../../etc/passwd 1'OR'1'='1 <script>alert(1)</script> a;id owa/auth.owa solr/admin/info old new test dev staging".split(" ");
        const there = ["red-bike", "oak-chair", "spring"];
        for (const [nth, ways] of [(name: string) => `/api/posts/${encodeURIComponent(name)}`, (name: string) => `/items/posts/${encodeURIComponent(name)}`, (name: string) => `/wp-json/wp/v2/posts?slug=${encodeURIComponent(name)}`].entries()) {
            const { ask } = website({ traps: ["/.env"] });
            const from = `192.0.2.${140 + nth}`;
            await ask(from, ways("spring"), fine, NODE);
            for (const name of names) {
                await ask(from, ways(name), missing, NODE);
                for (const one of there) {
                    expect((await ask(from, ways(one), fine, NODE)).by, `${one} after ${name}`).toBe("website");
                }
                expect((await ask(from, "/api/orders", fine, { ...NODE, "content-type": "application/json" }, "POST", '{"name":"Ana"}')).by, `an order after ${name}`).toBe("website");
            }
            // What is a trick by itself reaches the website from there no more than from anywhere else.
            expect((await ask(from, ways("../../etc/passwd"), missing, NODE)).by).toBe("plugin");
        }
    });

    it("is a front end in front of a folder with a name that nobody thought of, whose visitors follow many dead links: what is there goes on, and so do their orders", async () => {
        const NODE = { "user-agent": "node", accept: "*/*" };
        const { ask } = website();
        const names = ["roses", "tulips", "lilies", "daisies"];
        for (const name of names) {
            await ask("192.0.2.149", `/api/bouquets/${name}`, fine, NODE);
        }
        await ask("192.0.2.149", "/api/guest-orders", fine, { ...NODE, "content-type": "application/json" }, "POST", '{"name":"Ana"}');
        for (let nth = 0; nth < 60; nth++) {
            await ask("192.0.2.149", `/api/bouquets/${["admin", "offer", "news", "sale"][nth % 4]}${"abcdefghijklmno"[Math.floor(nth / 4)]}`, missing, NODE);
            expect((await ask("192.0.2.149", `/api/bouquets/${names[nth % 4]}`, fine, NODE)).by, `a page, ${nth}`).toBe("website");
            expect((await ask("192.0.2.149", "/api/guest-orders", fine, { ...NODE, "content-type": "application/json" }, "POST", '{"name":"Ana"}')).by, `an order, ${nth}`).toBe("website");
        }
    });

    it("is a front end whose visitors ask for files by their digest: that many of those are gone says nothing of it", async () => {
        const NODE = { "user-agent": "node", accept: "*/*" };
        const { ask, maze } = website({ traps: ["/.env"] });
        const isHeld = () => maze.calls.some((call) => (call.body as { held?: boolean } | null)?.held === true);
        for (const name of ["menu", "prices", "stock", "news"]) {
            await ask("192.0.2.151", `/api/${name}`, fine, NODE);
        }
        for (let nth = 0; nth < 60; nth++) {
            const digest = createHash("sha256").update(`file ${nth}`).digest("hex");
            expect((await ask("192.0.2.151", nth % 2 === 0 ? `/api/files/${digest}` : `/api/files/${digest}.pdf`, missing, NODE)).by).toBe("website");
        }
        expect(isHeld()).toBe(false);
        // One of its visitors goes through names for staff, and it is held for that.
        for (const word of ["admin", "login", "backup", "config", "test", "old"]) {
            await ask("192.0.2.151", `/api/${word}`, missing, NODE);
        }
        expect(isHeld()).toBe(true);
        expect((await ask("192.0.2.151", "/api/openings", fine, NODE)).by, "what it never asked for before goes on").toBe("website");
    });

    it("is nobody who sends something to an address where nothing was ever sent, once they guessed too much: that it was refused is no word that it worked", async () => {
        const NODE = { "user-agent": "node", accept: "*/*", "content-type": "application/json" };
        const { ask } = website({}, {}, 200, fine);
        await ask("192.0.2.143", "/api/menu", fine, NODE);
        for (let nth = 0; nth < 40; nth++) {
            await ask("192.0.2.143", `/api/hidden${"abcdefghij"[nth % 10]}${"klmn"[Math.floor(nth / 10)]}`, missing, NODE);
        }
        // Three times in an hour something that is sent may be a sign-in.
        for (let time = 0; time < 4; time++) {
            await ask("192.0.2.143", "/api/none", missing, NODE, "POST", "{}");
        }
        for (let time = 0; time < 3; time++) {
            expect((await ask("192.0.2.143", "/api/prices", fine, NODE, "POST", '{"oak":1}')).by, String(time)).toBe("plugin");
        }
    });

    it("is no script that looks like one: what it guesses under the API, or goes through by its number, ends after a few, whatever it asks for in between", async () => {
        const NODE = { "user-agent": "node", accept: "*/*" };
        const many = async (from: string, path: (nth: number) => string, says: (nth: number) => () => Response, between?: string) => {
            const { ask } = website();
            let got = 0;
            for (let nth = 0; nth < 300; nth++) {
                got += (await ask(from, path(nth), says(nth), NODE)).by === "website" ? 1 : 0;
                if (between !== undefined) {
                    await ask(from, between, fine, NODE);
                }
            }
            return got;
        };
        const letters = (nth: number) => `${"abcdefghijklmnopqrstuvwxyz"[nth % 26]}${"abcdefghijklmnopqrstuvwxyz"[Math.floor(nth / 26)]}`;
        expect(await many("192.0.2.144", (nth) => `/api/hidden${letters(nth)}`, () => missing, "/api/menu")).toBeLessThan(30);
        expect(await many("192.0.2.145", (nth) => `/api/shop/hidden${letters(nth)}`, () => missing, "/api/shop/oak-chair")).toBeLessThan(30);
        // Orders without any sign-in, one in five is there: somebody forgot to ask who is asking.
        expect(await many("192.0.2.146", (nth) => `/api/orders/${7001 + nth}`, (nth) => (nth % 5 === 0 ? fine : missing))).toBeLessThan(20);
        expect(await many("192.0.2.147", (nth) => `/api/documents/${7001 + nth}`, (nth) => (nth % 5 === 0 ? fine : missing))).toBeLessThan(20);
        // Articles are there for everybody.
        expect(await many("192.0.2.148", (nth) => `/api/articles/${7001 + nth}`, (nth) => (nth % 5 === 0 ? fine : missing))).toBe(300);
    });

    it("is none that reads pages, or is given little of what it asks for, or goes by another name each time", async () => {
        const page = () => new Response("<h1>Garden chairs</h1>", { headers: { "content-type": "text/html; charset=utf-8" } });
        const reads = website();
        const TOOL = { "user-agent": "python-requests/2.32", accept: "*/*" };
        await reads.ask("192.0.2.110", "/", page, TOOL);
        await reads.ask("192.0.2.110", "/api/products", fine, TOOL);
        await reads.ask("192.0.2.110", "/api/blog/admin", missing, TOOL);
        expect((await reads.ask("192.0.2.110", "/api/products", fine, TOOL)).by, "it has read a page").toBe("plugin");

        for (const name of [() => "node", (nth: number) => `agent-${"abcdefghijklmnopqrst"[nth]}/1.0`]) {
            const guesses = website();
            const by: string[] = [];
            for (const [nth, word] of ["actuator", "heapdump", "adminer", "horizon", "telescope", "jolokia", "kibana", "jenkins", "grafana", "nagios", "phpinfo", "solr", "swagger", "graphiql", "metrics", "trace", "dump", "env", "beans", "mappings"].entries()) {
                by.push((await guesses.ask("192.0.2.111", `/api/${word}`, missing, { "user-agent": name(nth), accept: "*/*" })).by);
            }
            expect(by.at(-1), name(0)).toBe("plugin");
        }
    });

    it("is a front end whose visitors look for tricks, one after the other: it goes on, and none of them gets through any more, in whatever way it is written", async () => {
        const NODE = { "user-agent": "node", accept: "*/*" };
        const { ask, pass } = website();
        const searches = (words: string, headers: Record<string, string> = NODE) => ask("192.0.2.112", `/api/search?q=${encodeURIComponent(words)}`, fine, headers);
        await ask("192.0.2.112", "/api/products", fine, NODE);
        expect((await searches("chair (oak) = ?")).by, "before").toBe("website");
        for (let nth = 1; nth <= 6; nth++) {
            expect((await searches(`${nth}' OR '${nth}'='${nth}`)).by, String(nth)).toBe("plugin");
            expect((await ask("192.0.2.112", "/api/products", fine, NODE)).by, "and what stands beside it").toBe("website");
        }
        for (const words of ["oak chair", "O'Hara", "Café-Tisch, rund", "стул", "椅子", "50 cm & more?", "ana@mail.net", '27" monitor', "C#", "kids' shoes", "50% off", "table (round)", "sofa – grey", "$50", "1/2 inch", "size 38.5"]) {
            expect((await searches(words)).by, words).toBe("website");
        }
        // What a front end says in a language of its own stands on every page of it.
        for (const query of ['filter={"status":{"_eq":"published"}}', "$filter=Status eq 'published'", "filters[status][$eq]=published&populate=*", "where[price][lt]=50"]) {
            expect((await ask("192.0.2.112", `/api/products?${encodeURI(query)}`, fine, NODE)).by, query).toBe("website");
        }
        expect((await ask("192.0.2.112", `/graphql?query=${encodeURIComponent("{ products(first: 3) { title } }")}`, fine, NODE)).by).toBe("website");
        // What is more than words might be another way to write the same.
        for (const words of ["chair (oak) = ?", "a'||'b", "chair--", "<b>chair</b>", "%27", "{{7*7}}", "../chair"]) {
            expect((await searches(words)).by, words).toBe("plugin");
        }
        pass(61 * MINUTE);
        expect((await searches("chair (oak) = ?")).by, "an hour later").toBe("website");
    });

    it("is no script that reads the website's pages and tries tricks in its search: the third shuts it out", async () => {
        const page = () => new Response("<h1>Garden chairs</h1>", { headers: { "content-type": "text/html; charset=utf-8" } });
        const { ask } = website();
        const TOOL = { "user-agent": "python-requests/2.32", accept: "*/*" };
        const by: string[] = [];
        await ask("192.0.2.113", "/", page, TOOL);
        for (let nth = 1; nth <= 4; nth++) {
            await ask("192.0.2.113", `/search?q=${encodeURIComponent(`${nth}' OR '${nth}'='${nth}`)}`, page, TOOL);
            by.push((await ask("192.0.2.113", "/chairs", page, TOOL)).by);
        }
        expect(by).toEqual(["website", "website", "plugin", "plugin"]);
    });

    it("is a partner's system that is told it may not have what is not there, asks for a hundred things by their numbers, and then makes them", async () => {
        const refused = () => Response.json({ errors: [{ message: "You don't have permission to access this." }] }, { status: 403 });
        for (const [nth, [query, headers]] of ([["", { authorization: "Bearer 0f8e7d6c5b4a39281706f5e4d3c2b1a0" }], ["", { "xc-token": "0f8e7d6c5b4a39281706f5e4d3c2b1a0" }], ["?access_token=0f8e7d6c5b4a39281706f5e4d3c2b1a0", {}]] as [string, Record<string, string>][]).entries()) {
            const { ask, maze } = website({}, {}, 403);
            for (let number = 5001; number <= 5100; number++) {
                expect((await ask(`192.0.2.${114 + nth}`, `/items/orders/${number}${query}`, refused, { "user-agent": "node", ...headers })).by, String(number)).toBe("website");
            }
            for (let made = 0; made < 100; made++) {
                expect((await ask(`192.0.2.${114 + nth}`, `/items/orders${query}`, fine, { "user-agent": "node", ...headers }, "POST")).by, String(made)).toBe("website");
            }
            expect(maze.calls.filter((call) => call.path === "/v1/maze")).toEqual([]);
        }
        // With the sign-in that a name and a password were given for a moment ago it is a person's doing, and a person has a handful of orders.
        const { ask } = website({}, {}, 401);
        await ask("192.0.2.117", "/api/login", fine, { "user-agent": "node" }, "POST");
        const by: string[] = [];
        for (let number = 5001; number <= 5020; number++) {
            by.push((await ask("192.0.2.117", `/api/orders/${number}`, refused, { "user-agent": "node", authorization: "Bearer of-luis" })).by);
        }
        expect(by.at(-1)).toBe("plugin");
    });

    it("is a system with the right key that is held for what is not there, at every address and whatever it does: the website's word for its key lets it go, and a wrong key gets it nowhere", async () => {
        const words = ["admin", "backup", "exports", "private", "internal", "debug", "staging", "secrets", "old", "test", "config", "users", "logs", "audit", "dump", "env", "root", "console", "setup", "install"];
        const system = (key: string) => ({ "user-agent": "node", authorization: `Bearer ${key}` });
        const guess = async (ask: ReturnType<typeof website>["ask"], from: string, key: string) => {
            for (const word of words) {
                await ask(from, `/api/${word}`, missing, system(key));
            }
        };
        const { ask } = website({}, {}, 401);
        await guess(ask, "192.0.2.118", "right");
        expect((await ask("192.0.2.118", "/api/orders?page=2&status=open", fine, system("right"))).by).toBe("website");
        await guess(ask, "192.0.2.118", "right");
        // The website is known to take that key: it may send something at once.
        expect((await ask("192.0.2.118", "/api/orders", fine, system("right"), "POST")).by).toBe("website");

        // What comes to nothing is let through to the website twenty times in an hour, and no more.
        const other = website({}, {}, 401);
        await guess(other.ask, "192.0.2.119", "wrong");
        const refused = () => Response.json({ error: "Who are you?" }, { status: 401 });
        const by: string[] = [];
        for (let time = 0; time < 40; time++) {
            by.push((await other.ask("192.0.2.119", "/api/orders", refused, system("wrong"))).by);
        }
        expect(by.filter((one) => one === "website").length).toBeLessThanOrEqual(20);
        expect(by.at(-1)).toBe("plugin");
        expect((await other.ask("192.0.2.119", "/api/orders", fine, system("wrong"), "POST")).by).toBe("plugin");
        // Whoever signed in there with a name and a password a moment ago does not come back by it.
        const person = website({}, {}, 401);
        await person.ask("192.0.2.120", "/api/login", fine, { "user-agent": "node" }, "POST");
        await guess(person.ask, "192.0.2.120", "of-luis");
        expect((await person.ask("192.0.2.120", "/api/orders", fine, system("of-luis"))).by).toBe("plugin");
    });

    it("is forty people with the same app on one mobile network, whose sign-ins a broken version of the website has forgotten", async () => {
        const APP = { "user-agent": "GardenApp/3.1 (Android 16; Pixel 10)", accept: "application/json" };
        const { ask, maze } = website({}, {}, 401);
        const refused = () => Response.json({ error: "Sign in." }, { status: 401 });
        for (let round = 0; round < 3; round++) {
            for (let person = 0; person < 40; person++) {
                expect((await ask("192.0.2.150", "/api/me", refused, { ...APP, authorization: `Bearer of-${person}` })).by, `${round}, ${person}`).toBe("website");
            }
        }
        for (let person = 0; person < 40; person++) {
            expect((await ask("192.0.2.150", "/api/login", fine, APP, "POST")).by, `${person} signs in again`).toBe("website");
        }
        expect(maze.calls.filter((call) => call.path === "/v1/maze")).toEqual([]);
        // One name after the other with a password is guessing, under an app's name too, and so are ten tokens of something that somebody runs by hand.
        for (const [from, made] of [["192.0.2.151", (nth: number) => ({ ...APP, authorization: `Basic ${btoa(`ana:${nth}`)}` })], ["192.0.2.152", (nth: number) => ({ "user-agent": "curl/8.7", authorization: `Bearer made-up-${nth}` })]] as [string, (nth: number) => Record<string, string>][]) {
            const by: string[] = [];
            for (let nth = 0; nth < 14; nth++) {
                by.push((await website().ask(from, "/", fine)).by, (await ask(from, "/api/me", refused, made(nth))).by);
            }
            expect(by.at(-1), from).toBe("plugin");
        }
    });

    it("is not somebody who tries hundreds of sign-ins one after the other, though they look like a browser", async () => {
        const { ask, pass } = website();
        const refused = () => Response.json({ error: "Sign in." }, { status: 401 });
        const by: string[] = [];
        for (let tried = 0; tried < 520; tried++) {
            by.push((await ask("192.0.2.121", "/api/me", refused, { ...FROM_A_PAGE, cookie: `session=guess-${tried}` })).by);
            // Faster than one a second, all within ten minutes.
            pass(-600);
        }
        expect(by.slice(0, 400).every((one) => one === "website"), "a large company on a Monday morning").toBe(true);
        expect(by.at(-1)).toBe("plugin");
    });

    it("is an app that brings its list up to date, and asks for things that were deleted meanwhile, whatever it signs in with", async () => {
        const APP = { "user-agent": "GardenApp/3.1 (iPhone; iOS 19.1)", accept: "application/json", cookie: "session=of-ana" };
        const { ask } = website({}, {}, 401);
        // The first thing that is gone, and then a list of which some are there.
        await ask("192.0.2.87", "/parse/classes/Post/aBcDeFgHiJ", missing, APP);
        for (const id of ["kLmNoPqRsT", "uVwXyZaBcD", "eFgHiJkLmN"]) {
            await ask("192.0.2.87", `/parse/classes/Post/${id}`, fine, APP);
        }
        for (let gone = 0; gone < 20; gone++) {
            expect((await ask("192.0.2.87", `/parse/classes/Post/gone${"abcdefghijklmnopqrst"[gone]}Xyz`, missing, APP)).by, String(gone)).toBe("website");
        }
        expect((await ask("192.0.2.87", "/parse/classes/Post", fine, APP)).by).toBe("website");
    });

    it("is an app whose library sends every question with POST, and says in there whose it is: what it asks for one by one was deleted meanwhile", async () => {
        const said = (key: Record<string, string>) => JSON.stringify({ _method: "GET", _ApplicationId: "garden", ...key });
        const looks: [string, Record<string, string>][] = [
            ["in Node", { "user-agent": "node" }],
            ["on a phone", { "user-agent": "GardenApp/3 CFNetwork/1568.200.51 Darwin/24.1.0" }],
            ["on a web page", FROM_A_PAGE],
        ];
        for (const [nth, [how, headers]] of looks.entries()) {
            const { ask } = website({}, {}, 403);
            const from = `192.0.2.${130 + nth}`;
            for (let gone = 0; gone < 20; gone++) {
                const answer = await ask(from, `/parse/classes/Post/gone${"abcdefghijklmnopqrst"[gone]}Xyz`, missing, { ...headers, "content-type": "text/plain" }, "POST", said({ _JavaScriptKey: "0f8e7d6c5b4a3928", _SessionToken: "r:0f8e7d6c5b4a39281706" }));
                expect(answer.by, `${how}, ${gone}`).toBe("website");
            }
            expect((await ask(from, "/parse/classes/Post", fine, { ...headers, "content-type": "text/plain" }, "POST", said({ _JavaScriptKey: "0f8e7d6c5b4a3928" }))).by, how).toBe("website");
        }
        // A password in there is no key: somebody tries it.
        expect([said({ _SessionToken: "r:0f8e7d6c" }), said({ apiKey: "0f8e7d6c5b4a" }), said({ password: "0f8e7d6c5b4a" }), said({ csrfToken: "0f8e7d6c5b4a" }), said({})].map(showsKeyIn)).toEqual([true, true, false, false, false]);
    });

    it("is not somebody who was given the parts of an API, and guesses its others", async () => {
        const { ask } = website();
        const TOOL = { "user-agent": "python-requests/2.32", cookie: "session=of-luis" };
        for (const part of ["products", "prices", "stores"]) {
            await ask("192.0.2.89", `/api/shop/${part}`, fine, TOOL);
        }
        const by: string[] = [];
        for (const part of ["actuator", "heapdump", "adminer", "horizon", "telescope", "jolokia", "kibana", "jenkins", "grafana", "nagios", "phpinfo", "solr"]) {
            by.push((await ask("192.0.2.89", `/api/shop/${part}`, missing, TOOL)).by);
        }
        expect(by.at(-1)).toBe("plugin");
    });

    it("is thirty colleagues on a Monday morning, whose sign-ins have run out over the weekend", async () => {
        const { ask, maze } = website();
        const refused = () => Response.json({ error: "Sign in." }, { status: 401 });
        for (let person = 0; person < 30; person++) {
            for (const path of ["/api/me", "/api/cart", "/api/news"]) {
                expect((await ask("192.0.2.90", path, refused, { ...FROM_A_PAGE, cookie: `session=friday-${person}` })).by, String(person)).toBe("website");
            }
        }
        for (let person = 0; person < 30; person++) {
            expect((await ask("192.0.2.90", "/api/login", fine, { ...FROM_A_PAGE, cookie: `session=friday-${person}` }, "POST")).by, String(person)).toBe("website");
        }
        expect(maze.calls.filter((call) => call.path === "/v1/maze")).toEqual([]);
    });

    it("is a partner that signs each request anew, while its clock is wrong", async () => {
        const { ask } = website();
        const refused = () => Response.json({ error: "Too old." }, { status: 401 });
        const signed: [string, (at: number) => string][] = [
            ["as for Amazon", (at) => `AWS4-HMAC-SHA256 Credential=AKPARTNER/20261224/eu/api/aws4_request, SignedHeaders=host, Signature=${String(at).padStart(64, "0")}`],
            ["OAuth 1.0a", (at) => `OAuth oauth_consumer_key="partner-7", oauth_nonce="n${at}", oauth_signature="s${at}", oauth_timestamp="${1_800_000_000 + at}"`],
            ["a token for each request", (at) => `Bearer ${btoa('{"alg":"HS256"}').replace(/=/g, "")}.${btoa(JSON.stringify({ iss: "partner-7", iat: at })).replace(/=/g, "")}.s${at}`],
        ];
        for (const [nth, [how, made]] of signed.entries()) {
            const from = `192.0.2.${91 + nth}`;
            for (let at = 0; at < 20; at++) {
                expect((await ask(from, "/api/stock", refused, { "user-agent": "python-requests/2.32", authorization: made(at) })).by, `${how}, ${at}`).toBe("website");
            }
            expect((await ask(from, "/api/stock", fine, { "user-agent": "python-requests/2.32", authorization: made(99) })).by, how).toBe("website");
        }
    });

    it("is a box of machines whose numbers the website does not know yet: once somebody has entered them their readings arrive", async () => {
        const { ask } = website();
        const BOX = { "user-agent": "ESP32HTTPClient" };
        for (let round = 0; round < 3; round++) {
            for (let machine = 61; machine < 76; machine++) {
                expect((await ask("192.0.2.88", `/api/sensors/${machine}/readings`, round < 2 ? missing : fine, BOX, "POST")).by, `${round}, ${machine}`).toBe("website");
            }
        }
    });

    it("is a colleague with the very same browser, whose own sign-in the website takes", async () => {
        const { ask, maze } = website({}, {}, 401);
        const colleague = (name: string) => ({ ...FROM_A_PAGE, cookie: `session=of-${name}` });
        await ask("192.0.2.82", "/api/me", () => isRight("right"), colleague("ana"));
        for (let page = 0; page < 24; page++) {
            await ask("192.0.2.82", `/api/part-${"abcdefghijklmnopqrstuvwx"[page]}`, missing, colleague("luis"));
        }
        expect((await ask("192.0.2.82", "/api/me", () => isRight("right"), colleague("luis"))).by, "the one who did it").toBe("plugin");
        expect((await ask("192.0.2.82", "/api/me", () => isRight("right"), colleague("ana"))).by, "and the one who did not").toBe("website");
        expect(maze.calls.some((call) => (call.body as { letIn?: boolean } | undefined)?.letIn === true)).toBe(true);
        expect((await ask("192.0.2.82", "/pricing?x=1", fine, colleague("ana"))).by).toBe("website");
    });

    it("is not a program that was held, and shows a sign-in only then: it may have taken it", async () => {
        const { ask } = website({}, {}, 401);
        const TOOL = { "user-agent": "python-requests/2.32" };
        for (const word of ["users", "admin", "keys", "config", "backups", "internal"]) {
            await ask("192.0.2.83", `/api/${word}`, missing, TOOL);
        }
        for (let time = 0; time < 3; time++) {
            expect((await ask("192.0.2.83", "/api/orders", () => isRight("right"), { ...TOOL, cookie: "session=stolen" })).by).toBe("plugin");
        }
    });

    it("is not somebody who writes a key down and tries what anybody would", async () => {
        const { ask } = website();
        const words = ["users", "admin", "api-keys", "config", "backups", "internal", "debug", "invoices", "exports", "secrets", "tokens", "logs", "env", "staging", "webhooks", "userAccounts"];
        const by: string[] = [];
        for (const word of words) {
            by.push((await ask("192.0.2.41", `/api/v1/${word}`, missing, { "user-agent": "python-requests/2.32", authorization: "Bearer made-up" })).by);
        }
        expect(by.at(-1)).toBe("plugin");
    });

    it("is whoever comes by while a new version of the website is broken: they are let go as soon as others are told the same", async () => {
        const { ask, maze, pass } = website({ doors: { knows: true, settled: false } });
        const parts = Array.from({ length: 8 }, (_, at) => `/api/part-${"abcdefgh"[at]}`);
        const open = async (person: number, says: () => Response) => {
            const by: string[] = [];
            for (const part of parts) {
                by.push((await ask(`192.0.2.${person}`, part, says, { "user-agent": "python-requests/2.32", cookie: `session=of-${person}` })).by);
            }
            return by;
        };
        expect((await open(1, missing)).at(-1), "the first looks like somebody who guesses").toBe("plugin");
        for (const person of [2, 3, 4, 5]) {
            await open(person, missing);
        }
        pass(3 * MINUTE);
        // All is well again. The first is let go with their next request, and the service is told why.
        expect((await open(1, fine)).at(-1)).toBe("website");
        expect(maze.calls.some((call) => (call.body as { over?: boolean } | undefined)?.over === true)).toBe(true);
    });

    it("is nobody of an office for longer than the website was broken, also a quarter of an hour later", async () => {
        const { ask, maze, pass } = website();
        const person = (number: number) => ({ ...FROM_A_PAGE, cookie: `session=of-${number}` });
        const parts = Array.from({ length: 24 }, (_, at) => `/api/part-${"abcdefghijklmnopqrstuvwx"[at]}`);
        const everybody = async (says: () => Response, many = 30) => {
            let away = 0;
            for (let number = 0; number < many; number++) {
                let isAway = false;
                for (const part of parts) {
                    pass(-990);
                    isAway = (await ask("192.0.2.70", part, says, person(number))).by === "plugin" || isAway;
                }
                away += isAway ? 1 : 0;
            }
            return away;
        };
        await everybody(fine);
        await everybody(missing, 12);
        pass(5 * MINUTE);
        // The first request after that may still be the one that shows it.
        await everybody(fine);
        const before = maze.calls.length;
        for (const minutes of [4, 6, 5, 15, 25]) {
            pass(minutes * MINUTE);
            expect(await everybody(fine), `${minutes} minutes later`).toBe(0);
        }
        expect(maze.calls.length - before, "and the service hears nothing more of them").toBeLessThan(5);
    });

    it("is whoever a broken version refused so much, once the next one is started in its place", async () => {
        const PERSON_THERE = { ...FROM_A_PAGE, cookie: "session=good" };
        const first = website();
        for (let part = 0; part < 20; part++) {
            await first.ask("192.0.2.71", `/api/part-${"abcdefghijklmnopqrst"[part]}`, missing, PERSON_THERE);
        }
        const held = first.maze.calls.map((call) => call.body as { held?: boolean; visitor?: string }).find((told) => told?.held === true);
        const name = held?.visitor ?? "";
        expect(name).not.toBe("");
        // The service still names them, and the new process knows nothing of why.
        const again = website({ held: [name], light: [name] });
        expect((await again.ask("192.0.2.71", "/api/news", fine, PERSON_THERE)).by).toBe("website");
        // It takes a third of the usual until they are held again.
        const by: string[] = [];
        for (let part = 0; part < 7; part++) {
            by.push((await again.ask("192.0.2.71", `/api/guess-${"abcdefg"[part]}`, missing, PERSON_THERE)).by);
        }
        expect(by.at(-1)).toBe("plugin");
        // Whoever was held for something they did stays held.
        expect((await website({ held: [name] }).ask("192.0.2.71", "/api/news", fine, PERSON_THERE)).by).toBe("plugin");
    });

    it("is whoever was the only one to come by then, once somebody else is given what was not there", async () => {
        const { ask, pass } = website();
        const parts = Array.from({ length: 6 }, (_, at) => `/api/piece-${"abcdef"[at]}`);
        const LOW = { "user-agent": "python-requests/2.32", cookie: "session=of-1" };
        for (const part of parts) {
            await ask("192.0.2.1", part, missing, LOW);
        }
        expect((await ask("192.0.2.1", "/api/cart", fine, LOW)).by).toBe("plugin");
        pass(5 * MINUTE);
        for (const part of parts) {
            expect((await ask("198.51.100.9", part, fine, FROM_A_PAGE)).by).toBe("website");
        }
        expect((await ask("192.0.2.1", "/api/cart", fine, LOW)).by).toBe("website");
    });

    it("is nobody whose guesses are only taken to be there, on a platform where the plugin does not see the answers", async () => {
        const maze = fakeMaze();
        maze.mazeResponse = () => Response.json({ pass: true });
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet }));
        let gone = 0;
        for (; gone < 100; gone++) {
            const answer = await plugin.handle(visit(`/api/thing-${String.fromCharCode(97 + (gone % 26))}${String.fromCharCode(97 + Math.floor(gone / 26))}`, FROM_A_PAGE), { clientIp: "192.0.2.77", answers: false, own: async () => 404, outside: async () => new Response("as a stranger", { status: 404 }), through: async () => new Response("as it is", { status: 404 }) });
            if (answer !== null && (await answer.text()) !== "as it is") {
                break;
            }
        }
        expect(gone).toBeLessThan(60);
    });

    it("is nobody who goes through other people's records, which are there for the others", async () => {
        const { ask } = website();
        const refused = () => Response.json({ error: "Not yours." }, { status: 403 });
        const CUSTOMER = { "user-agent": "node-fetch/3.3", cookie: "session=low" };
        await ask("198.51.100.9", "/api/orders/2001", fine, { ...FROM_A_PAGE, cookie: "session=of-somebody-else" });
        for (let order = 2001; order <= 2010; order++) {
            await ask("192.0.2.66", `/api/orders/${order}`, refused, CUSTOMER);
        }
        expect((await ask("192.0.2.66", "/api/orders/1041", fine, CUSTOMER)).by).toBe("plugin");
    });

    it("is nobody who guesses, also where one guess in a few is right", async () => {
        const { ask } = website();
        const HUNTER = { "user-agent": "python-requests/2.32", cookie: "session=low" };
        for (const [at, guess] of ["admin", "users", "export", "backup", "config", "internal"].entries()) {
            await ask("192.0.2.66", `/api/${guess}`, missing, HUNTER);
            if (at < 2) {
                // The staff is given something there.
                await ask("198.51.100.9", `/api/${guess}`, fine, { ...FROM_A_PAGE, cookie: "session=staff" });
            }
        }
        expect((await ask("192.0.2.66", "/api/cart", fine, HUNTER)).by).toBe("plugin");
    });
});

describe("a door that nobody uses", () => {
    const PEOPLE = [{ name: "Ana", email: "ana@mail-of-ana.mx" }, { name: "Luis", email: "luis@mail-of-luis.mx" }, { name: "Eva", email: "eva@mail-of-eva.mx" }];
    const customers = () => Response.json(PEOPLE);
    const products = () => Response.json([{ id: 1, title: "Gloves", price: 12.5 }]);
    const DAY = 24 * 3600_000;
    const doors = (more: object = {}) => ({ doors: { knows: true, settled: true, ...more } });

    it("is shut to whoever comes by first, also in a browser, and the owner and the log are told", async () => {
        const { ask, told, warned } = website(doors());
        expect(await ask("198.51.100.7", "/api/customers", customers, FROM_A_PAGE)).toMatchObject({ by: "plugin", status: 401 });
        expect(told()).toMatchObject([{ door: "/api/customers", gives: "people", kept: true }]);
        expect(warned.filter((one) => one.includes("/api/customers"))).toHaveLength(1);
        await ask("198.51.100.7", "/api/customers", customers, FROM_A_PAGE);
        expect(warned.filter((one) => one.includes("/api/customers")), "said once").toHaveLength(1);
        // Nothing is held against whoever asked.
        expect((await ask("198.51.100.7", "/api/products", products, FROM_A_PAGE)).by).toBe("website");
    });

    it("opens where different people come by it one after the other, and where the owner says that it is for everybody", async () => {
        const { ask } = website(doors());
        const all: string[] = [];
        for (const from of ["198.51.100.61", "198.51.100.62", "198.51.100.63", "198.51.100.64"]) {
            all.push((await ask(from, "/api/clients", customers, FROM_A_PAGE)).by);
        }
        expect(all).toEqual(["plugin", "plugin", "plugin", "website"]);
        const open = website(doors({ open: ["/api/clients"] }));
        expect((await open.ask("198.51.100.7", "/api/clients", customers, FROM_A_PAGE)).by).toBe("website");
    });

    it("is not known yet in the first week, nor where somebody in a browser was given something at it", async () => {
        const young = website({ doors: { knows: true } });
        expect((await young.ask("198.51.100.7", "/api/customers", customers, FROM_A_PAGE)).by).toBe("website");
        const used = website(doors({ leaky: ["/api/customers"], used: ["/api/customers"] }));
        expect((await used.ask("198.51.100.7", "/api/customers", customers, FROM_A_PAGE)).by).toBe("website");
        // Without a service it is known after a week of the plugin's own.
        const alone = website({ doors: undefined });
        await alone.ask("198.51.100.7", "/api/products", products, FROM_A_PAGE);
        alone.pass(6 * DAY);
        expect((await alone.ask("198.51.100.7", "/api/customers", customers, FROM_A_PAGE)).by).toBe("website");
        alone.pass(1.1 * DAY);
        expect((await alone.ask("198.51.100.8", "/api/clients", customers, FROM_A_PAGE)).by).toBe("plugin");
    });

    it("costs nobody a wait but one visitor a day, at such a list where there is nothing of the kind", async () => {
        for (const [path, often] of [["/api/products", 0], ["/api/customers", 1]] as const) {
            const { ask, pass } = website(doors());
            const waits: boolean[] = [];
            for (let hour = 0; hour < 23; hour++) {
                waits.push((await ask(`198.51.100.${hour}`, path, () => Response.json([]), FROM_A_PAGE)).isWaitedFor);
                pass(3600_000);
            }
            expect(waits.filter(Boolean), path).toHaveLength(often);
        }
    });

    it("stays shut to a tool that asks with POST, however often: a question is no try to sign in", async () => {
        const people = () => Response.json(Array.from({ length: 30 }, (_, id) => ({ id, name: `Person ${id}`, email: `person.${id}@mail-${id % 7}.com` })));
        const TOOL = { "user-agent": "curl/8.9.1", accept: "*/*", "content-type": "application/json" };
        for (const path of ["/api/customers/search", "/api/search"]) {
            const { ask } = website({ doors: { knows: true, settled: true } as Pack["doors"] });
            for (let time = 0; time < 7; time++) {
                expect((await ask("192.0.2.160", path, people, TOOL, "POST", '{"query":"a"}')).by, `${path}, ${time}`).toBe("plugin");
            }
        }
    });

    it("is none of the pages that have a name of their own: somebody is always the first at a new advertisement, club or order", async () => {
        const contact = { name: "Ana", phone: "+34 612 345 678", email: "ana@mail-of-ana.mx" };
        const { ask, told } = website(doors());
        for (const [path, says] of [
            ["/api/listings/red-bike", { title: "Red bike", user: contact }],
            ["/api/plumbers/leeds", { town: "Leeds", results: PEOPLE }],
            ["/api/clubs/chess-club", { club: "Chess club", board: PEOPLE }],
            ["/api/users/ana", { user: contact }],
            ["/api/users/1041", { user: contact }],
            ["/api/team", PEOPLE],
            // What somebody opens who has just bought something as a guest.
            ["/api/orders/9f8e7d6c-1b2a-4c3d-8e9f-0a1b2c3d4e5f", { order: 1041, customer: contact }],
        ] as [string, object][]) {
            expect((await ask("198.51.100.7", path, () => Response.json(says), FROM_A_PAGE)).by, path).toBe("website");
        }
        // The owner hears of them all the same.
        expect(told().length).toBeGreaterThan(3);
        expect(told().every((door) => (door as { kept?: boolean }).kept === false)).toBe(true);
        for (const path of ["/api/customers", "/api/v2/users/export", "/api/users.json", "/v1/invoices/list", "/api/clientes/"]) {
            expect((await ask("198.51.100.7", path, customers, FROM_A_PAGE)).by, path).toBe("plugin");
        }
        // Nor what is no list of people, whatever its address is called: ways to pay, one order, the page of an agency.
        for (const [path, says] of [
            ["/api/payments", [{ id: "card", label: "Card" }, { id: "paypal", label: "PayPal" }, { id: "transfer", label: "Transfer" }]],
            ["/api/order?number=K7X2M9", { number: "K7X2M9", customer: contact, seller: { email: "shop@garden-shop.net" } }],
            ["/api/pages/clients", { title: "Our clients", foot: "hello@agency-group.com" }],
            ["/api/bills", [{ title: "Water bill", passed: true }, { title: "School bill", passed: false }]],
            ["/api/refunds", { text: "Send it back within 30 days." }],
        ] as [string, object][]) {
            expect((await ask("198.51.100.8", path, () => Response.json(says), FROM_A_PAGE)).by, path).toBe("website");
        }
    });

    it("is none where a file is made for programs: what an API can do, and news or jobs one after the other", () => {
        for (const path of ["/api/openapi.json", "/openapi.yaml", "/openapi/rest-api.json", "/v2/swagger.json", "/docs/api-docs.json", "/jobs.feed.json", "/feed.json", "/news/feed.json"]) {
            expect(mayHoldLoot(path, true), path).toBe(false);
        }
        for (const path of ["/api/customers", "/export/customers.json", "/api/feedback", "/data.csv", "/api/docs/customers"]) {
            expect(mayHoldLoot(path, true), path).toBe(true);
        }
    });
});

describe("what counters, banners and load balancers write down in a browser", () => {
    it("is no sign-in, and what signs somebody in is", () => {
        const nobodys = "_ga _ga_5PXQ8RTL2J _gac_UA-12345-1 _gaexp __utma __gads _fbp _ttp _tt_enable_cookie _pin_unauth _rdt_uuid _scid _hjSessionUser_1 _clck _vwo_uuid _ym_uid AMP_TOKEN AMP_abc123 AMP_MKTG_abc123 ajs_user_id mp_abc123_mixpanel _hp2_id.123 AMCV_ABC cookieyes-consent CookieScriptConsent consentUUID cmplz_marketing borlabs-cookie didomi_token usprivacy axeptio_cookies crisp-client __zlcmid twk_uuid_abc AWSALB AWSALBCORS AWSALBTG AWSELB ARRAffinity ARRAffinitySameSite __cf_bm visid_incap_4 _abck bm_sz datadome _px3 __ddg1_ __stripe_mid __stripe_sid sbjs_current _shopify_y _shopify_sa_t";
        const somebodys = "session sessionid sid connect.sid PHPSESSID JSESSIONID .AspNetCore.Cookies laravel_session remember_token wordpress_logged_in_abc next-auth.session-token __Secure-authjs.session-token sb-abc-auth-token __session appSession access_token jwt user_session _myshop_session _secure_session_id ci_session frontend SSESSabc ory_kratos_session KEYCLOAK_IDENTITY user_id customer_token better-auth.session_token strapi_jwt wixSession account amp-session cmpl_session optimize_session bm_session awsaccess";
        const taken = (names: string) => names.split(" ").filter((name) => carriesSignIn(new Headers({ cookie: `${name}=4f1c2a9be07d4e55aa019c3b7d21e8f0` })));
        expect(taken(nobodys)).toEqual([]);
        expect(taken(somebodys)).toEqual(somebodys.split(" "));
    });
});

describe("a name that anybody would try", () => {
    it("is none that somebody gave to one thing", () => {
        for (const name of ["analytics", "healthz", "www", "yml", "admin", "users", "backups"]) {
            expect(isNamedByItself(`/api/${name}`), name).toBe(false);
        }
        for (const name of ["spring", "oak-chair", "red-bike"]) {
            expect(isNamedByItself(`/api/${name}`), name).toBe(true);
        }
    });
});

describe("a question that the plugin asks the website as a stranger", () => {
    it("goes along with all that stood behind the address, as it stood there", async () => {
        const asked: string[] = [];
        const doFetch = (async (input: RequestInfo | URL) => (asked.push(String(input)), new Response(null, { status: 401 }))) as typeof fetch;
        expect(await ownStatus(new URL("https://shop.example"), "/api/orders", "token", new Headers(), doFetch, "?page=2&status=open")).toBe(401);
        await ownStatus(new URL("https://shop.example"), "/api/orders", "token", new Headers(), doFetch);
        expect(asked).toEqual(["https://shop.example/api/orders?page=2&status=open", "https://shop.example/api/orders"]);
    });

    it("lets a partner with the right key go on at an address with a question, on a website that looks for the address first", async () => {
        const KEY = "Bearer 0f8e7d6c5b4a39281706f5e4d3c2b1a0";
        const asked: string[] = [];
        const website = await onNode((req, res) => {
            const { pathname } = new URL(req.url ?? "/", "http://x");
            asked.push(req.url ?? "");
            res.setHeader("content-type", "application/json");
            res.statusCode = pathname !== "/api/orders" ? 404 : req.headers.authorization === KEY ? 200 : 401;
            res.end("{}");
        });
        try {
            const system = { "user-agent": "node", authorization: KEY, "x-forwarded-for": "198.51.100.44" };
            const get = (path: string) => fetch(`http://127.0.0.1:${website.port}${path}`, { headers: system }).then((answer) => answer.status);
            for (const word of ["admin", "backup", "exports", "private", "internal", "debug", "staging", "secrets", "old", "test", "config", "users", "logs", "audit", "dump", "env", "root", "console", "setup", "install"]) {
                await get(`/api/${word}`);
            }
            expect(await get("/api/orders?page=2&status=open")).toBe(200);
            expect(asked.some((one) => one.includes("%3F"))).toBe(false);
        } finally {
            await shut(website.server);
        }
    });
});

describe("a long look at what somebody sends", () => {
    const FORM = { "content-type": "application/x-www-form-urlencoded", "content-length": "102400", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143" };
    const long = `message=${"It is a nice garden chair. ".repeat(3800)}`;

    it("waits for nobody whose visitor has gone, where a timer is gone with the request that set it", async () => {
        const maze = fakeMaze();
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, kind: "cloudflare", ...quiet }));
        const send = (from: string) => plugin.handle(visit("/contact", FORM, "POST", long), { clientIp: from });
        await plugin.handle(visit("/", PERSON_LOOKS), { clientIp: "198.51.100.61" });
        await settled();
        const setTimer = globalThis.setTimeout;
        let isGone = true;
        // The first one's visitor closes the page: what it waits for never comes.
        globalThis.setTimeout = ((run: () => void, ms?: number) => (isGone && ms === 0 ? ((isGone = false), 0) : setTimer(run, ms))) as typeof setTimeout;
        try {
            void send("198.51.100.62");
            await settled();
            expect(isGone, "it had to wait for its turn").toBe(false);
            const late = new Promise<string>((resolve) => setTimer(() => resolve("still waiting"), 2000));
            expect(await Promise.race([send("198.51.100.63"), late])).toBeNull();
        } finally {
            globalThis.setTimeout = setTimer;
        }
    });

    it("lets others have their turn also in what was sent pressed, however short that was, and finds what stands at its end", async () => {
        const press = (text: string) => new Uint8Array(gzipSync(text));
        const maze = fakeMaze();
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, kind: "node", ...quiet }));
        const send = (from: string, text: string) => {
            const body = press(text);
            const headers = { ...FORM, "content-encoding": "gzip", "content-length": String(body.length) };
            return plugin.handle(new Request("https://shop.example/contact", { method: "POST", headers, body }), { clientIp: from });
        };
        const setTimer = globalThis.setTimeout;
        let turns = 0;
        globalThis.setTimeout = ((run: () => void, ms?: number) => ((turns += ms === 0 ? 1 : 0), setTimer(run, ms))) as typeof setTimeout;
        try {
            expect(await send("198.51.100.64", `${"a&".repeat(200_000)}b=1`)).toBeNull();
            expect(turns).toBeGreaterThanOrEqual(4);
            for (const letters of [131_060, 262_130, 400_000]) {
                expect(await send(`198.51.100.${65 + (letters % 7)}`, `${"a".repeat(letters)}&email=${encodeURIComponent("1' OR '1'='1")}`), String(letters)).not.toBeNull();
            }
        } finally {
            globalThis.setTimeout = setTimer;
        }
    });
});

describe("whoever is held, by mistake too", () => {
    it("is given what a page is made of, however long it is and whatever stands in it: without it they see nothing, and cannot sign in", async () => {
        const script = `/* by ana@mail-of-ana.mx */ const icon = {"phone":"6123456"}; ${"x".repeat(600_000)}`;
        const says: Record<string, [string, string]> = {
            "/assets/app-4f2a.js": [script, "text/javascript; charset=utf-8"],
            "/assets/vendor.js": [script, "application/javascript"],
            "/assets/app.css": [".fa-phone{content:'6123456'}".repeat(30_000), "text/css"],
            "/locales/en.json": ['{"password":"Password","phone":"Phone number"}', "application/json"],
            "/api/customers.js": [`show([{"name":"Ana","email":"ana@mail-of-ana.mx"},{"name":"Luis","email":"luis@mail-of-luis.mx"}])`, "text/javascript"],
        };
        const shop = await onNode((req, res) => {
            const [text, type] = says[(req.url ?? "").split("?")[0]] ?? ["<h1>Sign in</h1>", "text/html"];
            res.setHeader("content-type", type);
            res.end(text);
        });
        try {
            const HUNTER = { "user-agent": "curl/8.9.1", accept: "*/*" };
            await shop.ask("/pricing?id=1%27%20or%20%271%27=%271", HUNTER);
            for (const path of ["/", "/assets/app-4f2a.js", "/assets/vendor.js", "/assets/app.css", "/locales/en.json"]) {
                const { status, text } = await shop.ask(path, HUNTER);
                expect([status, text.length], path).toEqual([200, says[path]?.[0].length ?? 16]);
            }
            // What an API says is no script, whatever it calls itself.
            expect((await shop.ask("/api/customers.js", HUNTER)).text).not.toContain("mail-of-ana");
        } finally {
            await shut(shop.server);
        }
    });
});

describe("what a parser in front of the plugin has read already", () => {
    it.each([
        ["a number that is larger than JSON can write", () => ({ account: 90071992547409931n })],
        ["something that holds itself", () => { const it: Record<string, unknown> = {}; it.itself = it; return it; }],
        ["something that throws", () => ({ get a() { throw new Error("no"); } })],
    ])("reaches the website, also where it is %s", async (_what, made) => {
        const failed: unknown[] = [];
        const note = (reason: unknown) => void failed.push(reason);
        process.on("unhandledRejection", note);
        const maze = fakeMaze(pack({ doors: { knows: true } }));
        const plugin = mazeNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, ...quiet });
        const server = createServer((req, res) => {
            req.resume();
            req.on("end", () => {
                (req as { body?: unknown }).body = made();
                void plugin(req, res, () => res.end("the website"));
            });
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        try {
            const { port } = server.address() as AddressInfo;
            for (let time = 0; time < 2; time++) {
                const answer = await fetch(`http://127.0.0.1:${port}/api/pay`, { method: "POST", body: "{}", headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.7" } });
                expect([answer.status, await answer.text()]).toEqual([200, "the website"]);
            }
            await settled();
            expect(failed).toEqual([]);
        } finally {
            process.off("unhandledRejection", note);
            await shut(server);
        }
    });
});

describe("a large answer to a program that shows no sign-in", () => {
    it.each([
        [16 * 1024, true],
        [16 * 1024, false],
        [1024 * 1024, true],
        [1024 * 1024, false],
    ])("arrives whole where the server has room for %i bytes, and the website waits until it is told to go on (it says how long it is: %s)", async (highWaterMark, isLengthSaid) => {
        const maze = fakeMaze(pack({ doors: { knows: true } }));
        const plugin = mazeNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, ...quiet });
        const piece = `${"x".repeat(65_535)}\n`;
        const server = createServer({ highWaterMark }, (req, res) =>
            void plugin(req, res, () => {
                res.setHeader("content-type", "text/csv");
                if (isLengthSaid) {
                    res.setHeader("content-length", 48 * 65_536);
                }
                let left = 48;
                const goOn = (): void => {
                    while (left-- > 0) {
                        if (!res.write(piece)) {
                            res.once("drain", goOn);
                            return;
                        }
                    }
                    res.end();
                };
                goOn();
            }),
        );
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address() as AddressInfo;
        try {
            const ask = () =>
                new Promise<number>((resolve, reject) => {
                    httpGet({ host: "127.0.0.1", port, path: "/api/prices.csv", headers: { "user-agent": "curl/8.9.1", "x-forwarded-for": "198.51.100.7" }, timeout: 4000 }, (response) => {
                        let size = 0;
                        response.on("data", (part: Buffer) => (size += part.length));
                        response.on("end", () => resolve(size));
                    })
                        .on("timeout", () => reject(new Error("it never ended")))
                        .on("error", reject);
                });
            await ask();
            expect(await ask()).toBe(48 * 65_536);
        } finally {
            await shut(server);
        }
    });
});

describe("an office behind one address, where a new version of the website is broken for some", () => {
    it("is told of once, however long the others go on", async () => {
        const { ask, maze } = website();
        const person = (number: number) => ({ ...FROM_A_PAGE, "user-agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${130 + number}.0.0.0 Safari/537.36`, cookie: `session=of-${number}` });
        const all = Array.from({ length: 12 }, (_, number) => person(number));
        for (const one of all) {
            await ask("192.0.2.60", "/api/news", fine, one);
        }
        for (const one of all.slice(0, 6)) {
            for (let part = 0; part < 20; part++) {
                await ask("192.0.2.60", `/api/part-${"abcdefghijklmnopqrst"[part]}x`, missing, one);
            }
        }
        const reports = () => maze.calls.filter((call) => call.path === "/v1/maze").length;
        const before = reports();
        for (let time = 0; time < 300; time++) {
            expect((await ask("192.0.2.60", "/api/news", fine, all[6 + (time % 6)])).by).toBe("website");
        }
        expect(reports() - before).toBeLessThan(5);
    });
});

describe("an office of which one person was held", () => {
    it("goes on, also where the next one there follows a dead link or their sign-in ran out", async () => {
        const { ask, pass } = website();
        const browser = (version: number, name: string) => ({ ...FROM_A_PAGE, "user-agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0.0.0 Safari/537.36`, cookie: `session=of-${name}` });
        const people = ["ana", "luis", "eva", "tom", "ines"].map((name, nth) => browser(139 + nth, name));
        for (const one of people) {
            expect((await ask("192.0.2.170", "/api/me", fine, one)).by).toBe("website");
        }
        // One of them has an old page open, which asks for what the new version calls by other names.
        const by: string[] = [];
        for (let part = 0; part < 45; part++) {
            by.push((await ask("192.0.2.170", `/api/part-${"abcdefghij"[part % 10]}${"klmno"[Math.floor(part / 10)]}`, missing, people[0])).by);
        }
        expect(by.at(-1), "that one is held").toBe("plugin");
        await ask("192.0.2.170", "/api/last-years-report", missing, people[1]);
        await ask("192.0.2.170", "/api/me", () => Response.json({ error: "Sign in." }, { status: 401 }), people[2]);
        for (const minutes of [0, 5, 20]) {
            pass(minutes * 60_000);
            for (const [nth, one] of people.slice(1).entries()) {
                expect((await ask("192.0.2.170", "/pricing?x=1", fine, { ...one, cookie: `session=new-${nth}` })).by, `${nth + 1} after ${minutes} minutes`).toBe("website");
            }
        }
    });
});

describe("a connection that stays open for days, as those of a load balancer do", () => {
    it("costs no memory for each request that came over it", async () => {
        setFlagsFromString("--expose_gc");
        const tidy = runInNewContext("gc") as () => void;
        // Node keeps some hundred kilobytes more or less for reasons of its own. Over so many requests that is next to nothing for each.
        const OFTEN = 15_000;
        /** How many bytes are held on to for each request, with so many plugins in front of a website. */
        const grows = async (times: number) => {
            const shop = await onNode((_req, res) => void res.end("hello"), { times });
            const agent = new Agent({ keepAlive: true, maxSockets: 1 });
            const askOften = async (often: number) => {
                for (let time = 0; time < often; time++) {
                    await new Promise<void>((resolve, reject) => {
                        httpGet({ host: "127.0.0.1", port: shop.port, path: "/", agent, headers: { ...FROM_A_PAGE, "x-forwarded-for": "198.51.100.7" } }, (response) => response.resume().on("end", resolve)).on("error", reject);
                    });
                }
                await settled();
                tidy();
                return process.memoryUsage().heapUsed;
            };
            try {
                // Node goes on compiling what is used often for a while, and of two in a row only one has anything to do.
                await askOften(2200);
                const before = await askOften(300);
                return ((await askOften(OFTEN)) - before) / OFTEN;
            } finally {
                agent.destroy();
                await shut(shop.server);
            }
        };
        // What the test itself holds on to is in both. With two of them in a row it was 128 more. Older versions of Node tidy up when they like: the less of two is what counts.
        const least = async (times: number) => Math.min(await grows(times), await grows(times));
        const without = await least(0);
        expect((await least(2)) - without, "bytes for each request").toBeLessThan(70);
    }, 240_000);
});

describe("an answer to a program that shows no sign-in", () => {
    const TOOL = { "user-agent": "python-requests/2.32", accept: "*/*" };
    let shop: Shop | null = null;
    afterEach(async () => {
        await shut(shop?.server ?? null);
        shop = null;
    });

    it("arrives where the website ends the connection in the very moment it has said all", async () => {
        shop = await onNode((req, res) => {
            res.setHeader("content-type", "application/json");
            res.end('{"ok":true}');
            // What Express does where a website answers a second time by mistake.
            req.socket.destroySoon();
            req.socket.destroy();
        });
        expect(await shop.ask("/api/shops", TOOL)).toMatchObject({ status: 200, text: '{"ok":true}' });
    });

    it("arrives where the server is closed right after it", async () => {
        shop = await onNode((_req, res) => {
            res.setHeader("content-type", "application/json");
            res.end('{"status":"bye"}');
            shop?.server.close();
        });
        expect(await shop.ask("/api/stop", TOOL)).toMatchObject({ status: 200, text: '{"status":"bye"}' });
    });

    it.each(["application/x-ndjson", "text/plain", "application/json"])("begins at once where it comes word by word: %s", async (type) => {
        shop = await onNode((_req, res) => {
            res.setHeader("content-type", type);
            res.write('{"word":"Hello"}\n');
            const goesOn = setInterval(() => res.write('{"word":"there"}\n'), 40);
            setTimeout(() => (clearInterval(goesOn), res.end('{"word":"bye"}\n')), 900);
        });
        const { port } = shop;
        const first = await new Promise<number>((resolve) => {
            const began = performance.now();
            const socket = connect(port, "127.0.0.1", () => socket.write("GET /api/chat HTTP/1.1\r\nHost: a.test\r\nUser-Agent: curl/8.9.1\r\nX-Forwarded-For: 198.51.100.7\r\nConnection: close\r\n\r\n"));
            socket.once("data", () => {
                resolve(performance.now() - began);
                socket.destroy();
            });
        });
        expect(first).toBeLessThan(600);
    });

    it("is waited for a little longer only where a list was opened and nothing is in it yet", () => {
        expect(WAITED_FOR_MS).toBeLessThanOrEqual(150);
        expect(WAITED_AT_MOST_MS).toBeLessThanOrEqual(1000);
        for (const text of ["", " \n", "[", "{", '{"data":[', '{"data":', "[\n  {"]) {
            expect(isOnlyBegun(text), text).toBe(true);
        }
        for (const text of ['{"word":0}\n', '[{"id":1},', "Hello, ", "Dear all:", '{"a":1', "id,name\n"]) {
            expect(isOnlyBegun(text), text).toBe(false);
        }
    });

    it("is kept back all the same where a list of people comes a moment after its beginning", async () => {
        const people = Array.from({ length: 12 }, (_, at) => ({ name: `Ana ${at}`, email: `ana${at}@mail-of-${at}.mx` }));
        shop = await onNode((_req, res) => {
            res.setHeader("content-type", "application/json");
            res.write("[");
            setTimeout(() => res.end(`${people.map((one) => JSON.stringify(one)).join(",")}]`), 300);
        });
        expect((await shop.ask("/api/customers", TOOL)).text).not.toContain("mail-of");
    });
});

describe("several requests on one connection, which wait for no answer", () => {
    let shop: Shop | null = null;
    afterEach(async () => {
        await shut(shop?.server ?? null);
        shop = null;
    });

    it.each([
        ["one that deletes, and one that asks", "DELETE /cart/4 HTTP/1.1\r\nHost: a.test\r\n\r\nGET /cart HTTP/1.1\r\nHost: a.test\r\nConnection: close\r\n\r\n", ["DELETE", "GET"]],
        ["a form, and one that asks", "POST /cart HTTP/1.1\r\nHost: a.test\r\nContent-Type: application/x-www-form-urlencoded\r\nContent-Length: 8\r\n\r\nitem=444GET /cart HTTP/1.1\r\nHost: a.test\r\nConnection: close\r\n\r\n", ["POST", "GET"]],
    ])("are given to the website in the order they were sent: %s", async (_what, sent, order) => {
        const asked: string[] = [];
        shop = await onNode((req, res) => {
            asked.push(req.method ?? "");
            res.end("ok");
        });
        const { port } = shop;
        for (let round = 0; round < 10; round++) {
            asked.length = 0;
            await new Promise<void>((resolve) => {
                const socket = connect(port, "127.0.0.1", () => socket.write(sent));
                socket.resume();
                socket.on("close", () => resolve());
            });
            expect(asked).toEqual(order);
        }
        // The usual connection has carried a request before.
        for (let round = 0; round < 10; round++) {
            asked.length = 0;
            await new Promise<void>((resolve) => {
                const socket = connect(port, "127.0.0.1", () => socket.write("HEAD /hello HTTP/1.1\r\nHost: a.test\r\n\r\n"));
                socket.once("data", () => socket.write(sent));
                socket.on("close", () => resolve());
            });
            expect(asked, "on a connection that was used before").toEqual(["HEAD", ...order]);
        }
    });
});

describe("a large upload over HTTP/2 that the website turns away unread", () => {
    it("ends as soon as its sender has the answer", async () => {
        const maze = fakeMaze();
        const plugin = mazeNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, ...quiet });
        const server = http2.createServer((req, res) => void plugin(req as never, res as never, () => (res.writeHead(413), res.end("too large"))));
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const client = http2.connect(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
        const send = (bytes: number) =>
            new Promise<string>((resolve) => {
                const request = client.request({ ":method": "POST", ":path": "/photos", "x-forwarded-for": "198.51.100.7", "content-type": "image/jpeg", "content-length": bytes });
                const late = setTimeout(() => resolve("never ended"), 3000);
                request.on("error", () => undefined);
                request.on("close", () => (clearTimeout(late), resolve("ended")));
                request.resume();
                request.end(Buffer.alloc(bytes, 0xff));
            });
        try {
            await send(10);
            await settled();
            expect(await send(200_000)).toBe("ended");
            expect(await send(3_000_000)).toBe("ended");
        } finally {
            client.destroy();
            server.close();
        }
    });
});
