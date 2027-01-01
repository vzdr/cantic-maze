// What somebody found who had never seen this code: how it could hurt an ordinary visitor, or the website it runs in.
// Each test here says what should be so, and failed when it was written.

import * as http from "node:http";
import { createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { type AddressInfo, connect } from "node:net";
import * as zlib from "node:zlib";

import { afterEach, describe, expect, it } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { createMaze, type MazeContext, type MazeOptions, type Pack } from "../src/core.js";
import { isNobodys, isSure, signsOf } from "../src/hunt.js";
import { lookedAt, lootIn } from "../src/leaks.js";
import { mazeNode } from "../src/node.js";
import { hold, watch } from "../src/outgoing.js";
import { createLookAtSent, signsInSent } from "../src/sent.js";
import { type Got as Answered, ENDPOINT, fakeMaze, FROM_A_PAGE as BROWSER, onNode, pack, quiet, type Says, settled, shut, SITE_KEY, visit, warmed } from "./helpers.js";

const JSON_TYPE = { "content-type": "application/json" };
const TOOL = { "user-agent": "python-requests/2.32", accept: "*/*" };
const later = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// ---- A website on a server of Node's, with the plugin in front of it as its owner puts it there.

type Got = Pick<Answered, "status" | "text">;

let server: Server | null = null;
afterEach(async () => {
    await shut(server);
    server = null;
});

/** The same website with the plugin, or without it: what is said here of the plugin has to be true of the website alone. */
async function website(says: Says, isWithPlugin = true, times = 1, now?: () => number) {
    server?.closeAllConnections();
    const made = await onNode(says, { times: isWithPlugin ? times : 0, options: { now } });
    server = made.server;
    const ask = async (...asked: Parameters<typeof made.ask>) => {
        const { status, text } = await made.ask(...asked);
        return { status, text };
    };
    return { ask, port: made.port };
}

/** Runs something, and gives what nobody caught meanwhile: each of these ends the website's whole program. */
async function whatEndsIt(run: () => Promise<void>): Promise<string[]> {
    const ends: string[] = [];
    const note = (error: unknown) => void ends.push(error instanceof Error ? error.message : String(error));
    const [thrown, rejected] = [process.listeners("uncaughtException"), process.listeners("unhandledRejection")];
    process.removeAllListeners("uncaughtException").removeAllListeners("unhandledRejection");
    process.on("uncaughtException", note).on("unhandledRejection", note);
    try {
        await run();
        await later(50);
    } finally {
        process.off("uncaughtException", note).off("unhandledRejection", note);
        thrown.forEach((one) => process.on("uncaughtException", one));
        rejected.forEach((one) => process.on("unhandledRejection", one));
    }
    return ends;
}

/** What express-session (1.19) puts around an answer: its end waits until the session is kept, and has the head written and all but the end said before that. */
function keepingASession(res: ServerResponse) {
    const inside = res as ServerResponse & { _header: string | null; _implicitHeader(): void };
    const [write, end] = [res.write, res.end] as ((...args: unknown[]) => boolean)[];
    res.end = ((chunk?: string) => {
        setImmediate(() => end.call(res));
        if (!inside._header) {
            inside._implicitHeader();
        }
        return chunk === undefined ? true : write.call(res, chunk);
    }) as unknown as typeof res.end;
}

describe("a website whose answer is looked at before it goes out", () => {
    it.each([["a visitor in a browser", BROWSER], ["a program", TOOL]])("goes on where it keeps sessions and says something in more than one piece, to %s", async (_who, headers) => {
        for (const isWithPlugin of [false, true]) {
            const { ask } = await website((_req, res) => {
                keepingASession(res);
                res.setHeader("Content-Type", "application/json");
                res.write("[1");
                res.end("]");
            }, isWithPlugin);
            const got: Got[] = [];
            const ends = await whatEndsIt(async () => void got.push(await ask("/api/products", headers)));
            expect(ends, `what ends it, with the plugin: ${isWithPlugin}`).toEqual([]);
            expect(got).toEqual([{ status: 200, text: "[1]" }]);
        }
    });

    /** Express catches what a website's code throws, and says so where nothing has gone out yet. */
    const inExpress = (says: Says): Says => (req, res) => {
        try {
            says(req, res);
        } catch {
            if (!res.headersSent) {
                res.writeHead(500, { "Content-Type": "text/plain" }).end("Something went wrong.");
            }
        }
    };
    const json = (res: ServerResponse, said: unknown) => {
        const text = JSON.stringify(said);
        res.setHeader("Content-Type", "application/json").setHeader("Content-Length", Buffer.byteLength(text)).end(text);
    };

    it.each<[string, Says, Got]>([
        // The mistake that everybody makes once: there is no "return" after the first answer. The visitor never noticed.
        ["that answers twice", (_req, res) => (json(res, { first: 1 }), json(res, { second: "is longer than the first" })), { status: 200, text: '{"first":1}' }],
        ["that ends an answer again where that is not over yet", (_req, res) => (json(res, { first: 1 }), res.finished || res.end("not over")), { status: 200, text: '{"first":1}' }],
        ["that gives a file a name which no header can hold", (_req, res) => res.writeHead(200, { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="報告.json"' }).end("[]"), { status: 500, text: "Something went wrong." }],
        ["that says something which is no text", (_req, res) => res.setHeader("Content-Type", "application/json").end({ first: 1 }), { status: 500, text: "Something went wrong." }],
    ])("goes on for everybody else after something %s", async (_what, says, asEver) => {
        for (const isWithPlugin of [false, true]) {
            const { ask } = await website(inExpress(says), isWithPlugin);
            const got: Got[] = [];
            const ends = await whatEndsIt(async () => void got.push(await ask("/api/products", TOOL)));
            expect(ends, `what ends it, with the plugin: ${isWithPlugin}`).toEqual([]);
            expect(got).toEqual([asEver]);
        }
    });

    /** Customers of a shop that forgot to ask who is asking: a program is told something else in the place of this. */
    const customer = (id: number) => JSON.stringify({ id, email: `customer-${id}@mail.net`, notes: "a".repeat(1000) });

    it.each<[string, (res: ServerResponse) => Promise<void>]>([
        ["once its answer is over", (res) => new Promise((resolve) => res.end(`[${customer(1)}]`, () => resolve()))],
        ["once it has written one row after the other", async (res) => {
            for (let id = 1; id <= 1000; id++) {
                await new Promise((resolve) => res.write(customer(id), resolve));
                // The database takes its time now and then.
                await (id % 100 === 0 ? later(2) : null);
            }
            res.end();
        }],
    ])("gets back what it took from its database %s, also where something else was said in its place", async (_when, answers) => {
        for (const isWithPlugin of [false, true]) {
            let taken = 0;
            const { ask } = await website((_req, res) => {
                taken++;
                res.setHeader("Content-Type", "application/json");
                void answers(res).then(() => taken--);
            }, isWithPlugin);
            await ask("/api/customers", TOOL);
            await later(100);
            expect(taken, `connections still taken, with the plugin: ${isWithPlugin}`).toBe(0);
        }
    });

    it("is told to wait where it writes faster than anybody reads: what it says is not all kept in memory", async () => {
        const wrote: number[] = [];
        for (const isWithPlugin of [false, true]) {
            const { ask } = await website((_req, res) => {
                res.setHeader("Content-Type", "application/json");
                // As Node's own manual has it: it writes until it is told to wait.
                let pieces = 1;
                while (pieces < 2000 && res.write(" ".repeat(64 * 1024))) {
                    pieces++;
                }
                wrote.push(pieces);
                res.end();
            }, isWithPlugin);
            await ask("/api/report", TOOL);
        }
        expect(wrote[0]).toBeLessThan(5);
        // So much is looked at: 512 KB. What is beyond that need not be kept.
        expect(wrote[1]).toBeLessThan(50);
    });
});

describe("a website that is sent something", () => {
    it("can pass it on with fetch, or make a Request of it, as Astro, Hono and many a gateway do", async () => {
        for (const isWithPlugin of [false, true]) {
            const { ask } = await website((req, res) => {
                const passOn = async () => new Request("https://orders.example.com/", { method: "POST", body: req, duplex: "half" } as unknown as RequestInit).text();
                passOn().then((text) => res.end(text), (error: Error) => res.writeHead(502).end(error.message));
            }, isWithPlugin);
            expect(await ask("/api/orders", { ...BROWSER, ...JSON_TYPE }, '{"item":7}'), `with the plugin: ${isWithPlugin}`).toEqual({ status: 200, text: '{"item":7}' });
        }
    });

    /** Says something over a connection of its own, and gives what came back. next says more, once something did. */
    const talk = (port: number, says: (string | Buffer)[], next: (got: string) => string = () => "") =>
        new Promise<string>((resolve) => {
            const socket = connect(port, "127.0.0.1");
            let [got, isOver] = ["", false];
            const over = (how: string) => {
                isOver = true;
                socket.destroy();
                resolve(how);
            };
            socket.on("error", () => over("broken off"));
            const timer = setTimeout(() => over("no answer within two seconds"), 2000);
            // Chrome looks for an answer over HTTP/1.1 once it has sent all there is to send.
            const read = () =>
                socket.on("data", (piece: Buffer) => {
                    got += piece.toString("latin1");
                    const more = next(got);
                    if (more !== "") {
                        socket.write(more);
                    } else if (!isOver && !/^HTTP\/1.1 100/.test(got.split("\r\n\r\n").at(-2) ?? "")) {
                        clearTimeout(timer);
                        over(got.slice(got.lastIndexOf("HTTP/1.1")).split("\r\n")[0]);
                    }
                });
            says.slice(0, -1).forEach((one) => socket.write(one));
            socket.write(says.at(-1) as string, read);
        });
    const head = (path: string, length: number, more = "") => `POST ${path} HTTP/1.1\r\nHost: shop.example.com\r\n${Object.entries(BROWSER).map(([name, value]) => `${name}: ${value}\r\n`).join("")}X-Forwarded-For: 198.51.100.7\r\nContent-Type: multipart/form-data; boundary=b7f\r\nContent-Length: ${length}\r\n${more}\r\n`;

    it("tells somebody at once that their sign-in has run out, and does not have them send a large photo for ever", async () => {
        const photo = Buffer.concat([Buffer.from('--b7f\r\nContent-Disposition: form-data; name="photo"; filename="a.jpg"\r\n\r\n'), Buffer.alloc(8_000_000, 1), Buffer.from("\r\n--b7f--\r\n")]);
        for (const isWithPlugin of [false, true]) {
            const { port } = await website((_req, res) => res.writeHead(401).end("Sign in first."), isWithPlugin);
            expect(await talk(port, [head("/photos", photo.length), photo]), `with the plugin: ${isWithPlugin}`).toBe("HTTP/1.1 401 Unauthorized");
        }
    });

    it("may look at who somebody is before it has them send anything", async () => {
        for (const isWithPlugin of [false, true]) {
            const { port } = await website((req, res) => {
                res.writeContinue();
                req.resume().on("end", () => res.end("thanks"));
            }, isWithPlugin);
            // It is the website's own code that says "go on", as Node's manual has it for large uploads.
            server?.on("checkContinue", (req, res) => server?.emit("request", req, res));
            let isSent = false;
            const goesOn = (got: string) => (got.includes("100 Continue") && !isSent ? ((isSent = true), "--b7f--\r\n") : "");
            expect(await talk(port, [head("/photos", 9, "Expect: 100-continue\r\n")], goesOn), `with the plugin: ${isWithPlugin}`).toBe("HTTP/1.1 200 OK");
        }
    });

    it("is told where somebody's connection breaks in the middle of it, and never takes that for all there was", async () => {
        for (const isWithPlugin of [false, true]) {
            const heard: string[] = [];
            const { port } = await website((req) => {
                heard.push("asked");
                ["aborted", "close", "end"].forEach((name) => req.on(name, () => heard.push(name)));
                req.on("error", () => undefined).resume();
            }, isWithPlugin);
            const socket = connect(port, "127.0.0.1").on("error", () => undefined);
            socket.write(`${head("/profile", 5000)}--b7f`);
            await later(100);
            socket.destroy();
            await later(100);
            // Where it is asked at all it hears how that ended: otherwise it waits for ever, or takes nothing for what was sent.
            expect(heard.length === 0 || heard.includes("aborted"), `${heard.join(", ")}, with the plugin: ${isWithPlugin}`).toBe(true);
        }
    });
});

// ---- A website whose clock can be moved on. It says what it says to whoever asks, and knows who is signed in by a "good" sign-in.

const HOUR = 3600_000;
type Answers = (url: URL, isSignedIn: boolean) => [status: number, body: unknown];

function shop(answers: Answers, list: Partial<Pack> = {}, options: Partial<MazeOptions> = {}) {
    let clock = 1_800_000_000_000;
    const maze = fakeMaze(pack({ lets: true, doors: { knows: true }, ...list }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock, ...quiet, ...options }));
    const said = (url: URL, isSignedIn: boolean) => {
        const [status, body] = answers(url, isSignedIn);
        return Response.json(body, { status });
    };
    /** Who answered: the shop itself, or the plugin in its place. */
    const ask = async (from: string, address: string, headers: Record<string, string> = BROWSER, sent?: unknown): Promise<"shop" | "plugin"> => {
        const request = visit(address, sent === undefined ? headers : { ...JSON_TYPE, ...headers }, sent === undefined ? "GET" : "POST", sent === undefined ? undefined : typeof sent === "string" ? sent : JSON.stringify(sent));
        const context: MazeContext = { clientIp: from, answers: true, own: async (pathname, search = "") => said(new URL(pathname + search, request.url), false).status, outside: async (pathname, _method, search) => said(new URL(pathname + search, request.url), false) };
        if ((await plugin.handle(request, context)) !== null) {
            return "plugin";
        }
        const shown = said(new URL(request.url), /good/.test(`${headers.cookie} ${headers.authorization} ${headers["x-api-key"]}`));
        const look = plugin.lookAt(context);
        const other = look === null ? null : await lookedAt(shown, look);
        await plugin.answered(request, context, other?.status ?? shown.status);
        return other === null ? "shop" : "plugin";
    };
    return { ask, maze, pass: (ms: number) => (clock += ms) };
}

/** What a shop shows to everybody: its products, each with a picture for a phone, and where its shops are. */
const PRODUCTS = [1, 2, 3].map((id) => ({ id, title: `Gloves ${id}`, image: { desktop: `/img/${id}-large.jpg`, mobile: `/img/${id}-small.jpg` } }));
const SHOPS = [{ city: "Madrid", street: "Gran Vía 1", phone: "+34 910 000 001" }, { city: "Sevilla", street: "Sierpes 2", phone: "+34 950 000 002" }, { city: "Bilbao", street: "Ercilla 3", phone: "+34 940 000 003" }];

describe.each([["products", "/api/products", PRODUCTS], ["shops", "/api/shops", SHOPS]])("a list of %s that a website shows to everybody", (_what, address, list) => {
    const answers: Answers = () => [200, list];

    it("is shown to whoever comes for the first time, where everybody who was there before has a cookie, as many a website gives one to everybody", async () => {
        const { ask } = shop(answers);
        for (const from of ["198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
            await ask(from, address, { ...BROWSER, cookie: `connect.sid=${from}` });
        }
        expect(await ask("198.51.100.50", address)).toBe("shop");
        expect(await ask("198.51.100.51", address, { "user-agent": "ShopApp/4.2 (Android)" }), "in the shop's own app").toBe("shop");
    });

    it("goes on being shown to everybody after something hunted there", async () => {
        const { ask, pass } = shop(answers);
        const day = async () => {
            let refused = 0;
            for (let hour = 0; hour < 24; hour++) {
                for (const number of [1, 2, 3, 4]) {
                    refused += (await ask(`198.51.${hour}.${number}`, address)) === "plugin" ? 1 : 0;
                }
                pass(HOUR);
            }
            return refused;
        };
        expect(await day(), "on an ordinary day").toBe(0);
        await ask("203.0.113.9", `${address}?city=..%2F..%2F..%2Fetc%2Fpasswd`, TOOL);
        expect(await day(), "of 96 visitors on the day after that").toBe(0);
    });

    it("is shown to everybody as well by a copy of the plugin that only just started", async () => {
        const { ask } = shop(answers, { doors: { knows: true, guarded: [address] } });
        expect([await ask("198.51.100.1", address), await ask("198.51.100.2", address), await ask("198.51.100.3", address), await ask("198.51.100.4", address)]).toEqual(["shop", "shop", "shop", "shop"]);
    });
});

describe("a list that comes as it is read from the database", () => {
    it("is begun as soon as it was, for everybody who asks for it, and not for all but one an hour", async () => {
        const { port } = await website((_req, res) => {
            res.setHeader("Content-Type", "application/x-ndjson");
            res.write(PRODUCTS.map((one) => JSON.stringify(one)).join("\n"));
            setTimeout(() => res.end(), 1500);
        });
        const waited: number[] = [];
        for (let number = 1; number <= 4; number++) {
            const started = performance.now();
            await new Promise<void>((resolve) => {
                httpRequest({ host: "127.0.0.1", port, path: "/api/products", agent: false, headers: { ...BROWSER, "x-forwarded-for": `198.51.100.${number}` } }, (response) => response.once("data", () => (response.destroy(), resolve()))).end();
            });
            waited.push(performance.now() - started);
        }
        expect(waited.filter((ms) => ms > 500).length, `${waited.map(Math.round).join(", ")} ms`).toBeLessThan(2);
    });
});

describe("what is nobody's", () => {
    it.each<[string, unknown]>([
        ["pictures for a phone", [1, 2, 3].map((id) => ({ desktop: `/b/${id}-d.webp`, mobile: `/b/${id}-m.webp` }))],
        ["pictures for a sharper screen, of a newer kind", [1, 2, 3].map((id) => ({ id, picture: `/img/gloves-${id}@2x.avif` }))],
        ["the scripts that a page loads", { scripts: ["https://cdn.jsdelivr.net/npm/swiper@11.0.5/swiper-bundle.min.js", "https://unpkg.com/vue@3.4.21/dist/vue.global.js", "https://cdn.jsdelivr.net/npm/chart.js@4.4.2/dist/chart.umd.js"] }],
        ["a public calendar of Google's", { items: [1, 2, 3].map((id) => ({ summary: `Concert ${id}`, iCalUID: `a${id}b2c3@google.com` })) }],
        ["recipes, in Spanish", [{ receta: "Tortilla de patatas" }, { receta: "Gazpacho andaluz" }, { receta: "Paella valenciana" }]],
        ["programs, as GitHub names them", [{ full_name: "facebook/react" }, { full_name: "vercel/next.js" }, { full_name: "nodejs/node" }]],
        ["standards", [{ rfc: "RFC 9110" }, { rfc: "RFC 9111" }, { rfc: "RFC 9112" }]],
        ["football players", [{ last_name: "Messi" }, { last_name: "Mbappé" }, { last_name: "Bonmatí" }]],
    ])("is not taken for people's details: %s", (_what, said) => {
        expect(lootIn("/api/list", "application/json", JSON.stringify(said), "shop.acme-store.com", "", false)).toBeNull();
    });
});

describe("what people and programs ordinarily say", () => {
    /** What it shows in an address that somebody opens in a browser, and in a form of somebody who is not signed in. */
    const inAddress = (name: string, value: string) => signsOf({ method: "GET", target: `/shop?${name}=${encodeURIComponent(value)}`, headers: new Headers({ ...BROWSER, cookie: "session=good" }) }).filter(isSure).map((found) => found.sign);
    const inForm = (name: string, value: string, isBare = true) => signsInSent("application/x-www-form-urlencoded", new URLSearchParams({ [name]: value }).toString(), false, { isBare, isTool: false }).map((found) => found.sign);

    it.each([
        // What the list of a form says before anybody has chosen.
        ["case", "Select case"], ["case_size", "Select case size"],
        // Pets, cars, hair, sleep.
        ["category", "Dog & Cat / Food"], ["model", "Lexus GS & LS - 2010"], ["item", "Wave & Curl 32mm"], ["item", "Relax & Sleep 60"],
        // What is to stand on a ring, and a quote with who said it.
        ["engraving", '"Forever" -- Ana & Luis'], ["motto", "'Always' -- Mum"],
        // Science, and a shop's own words.
        ["topic", "Gene expression (RNA-seq)"], ["utm_content", "Next day (UK) order by 2pm"],
        // What the one who brings it is to do.
        ["special_wishes", "Ring twice or else drop it at reception"], ["guests", "2 adults (vegan) and 1"],
        // A page two folders up, and an app that is made of pages.
        ["redirect", "../../thanks.html"], ["page_url", "file:///android_asset/www/index.html"],
    ])("shows no hunt: %s=%s", (name, value) => {
        expect({ address: inAddress(name, value), form: inForm(name, value) }).toEqual({ address: [], form: [] });
    });

    it.each([
        ["product_type", "Dog & Cat / Food"], ["page_url", "file:///android_asset/www/index.html"], ["link", "../../../docs/setup.md"],
        // What watches over a machine, and what runs something every night, say so with a key.
        ["path", "/etc/hosts"], ["path", "C:\\inetpub\\wwwroot\\shop"], ["action", "/usr/bin/python3 /opt/backup.py"],
    ])("shows none from somebody who is signed in either: %s=%s", (name, value) => {
        expect(inForm(name, value, false)).toEqual([]);
    });

    it("is a message wherever a form puts it: beside its name, as jQuery and HubSpot send one", () => {
        const message = '"Pro" -- yearly -- still available?';
        expect(signsInSent("application/json", JSON.stringify([{ name: "email", value: "ana@mail.net" }, { name: "message", value: message }]), false, { isBare: true, isTool: false })).toEqual([]);
    });

    it("is the name of a file, whatever it was called after", () => {
        const named = (name: string) => signsInSent("multipart/form-data; boundary=b7f", `--b7f\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\n\r\nPDF\r\n--b7f--\r\n`, false, { isBare: true, isTool: false });
        // Many a program names what it saves after the address it was at.
        expect(named("https%3A%2F%2Fshop.example.com%2Finvoice.pdf")).toEqual([]);
    });

    it("costs nobody their sign-in: a visitor who looks at three categories of a pet shop", async () => {
        const { ask } = shop(() => [200, "a page"]);
        const page = { ...BROWSER, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", cookie: "session=good" };
        const got = [];
        for (const category of ["Dog & Cat / Food", "Dog & Cat / Toys", "Dog & Cat / Beds"]) {
            got.push(await ask("198.51.100.7", `/shop?category=${encodeURIComponent(category)}`, page));
        }
        expect([...got, await ask("198.51.100.7", "/account", page)]).toEqual(["shop", "shop", "shop", "shop"]);
    });

    it.each([
        ["Excel, that asks for products by the length of their name", "/odata/products?$filter=startswith(Name,'A') and length(Name) gt 5", { "user-agent": "Microsoft.Data.Mashup", authorization: "Basic good" }],
        ["a shop's partner, that asks for a category", "/api/products?category=Dog %26 Cat / Food", { "user-agent": "axios/1.7.2", "x-api-key": "good" }],
        ["a laboratory, that asks for its data", "/api/data-sets?topic=Gene expression (RNA-seq)", { "user-agent": "python-requests/2.32", "x-api-key": "good" }],
    ])("shuts out no program that is signed in, for a day: %s", async (_who, address, headers) => {
        const { ask, pass } = shop((_url, isSignedIn) => (isSignedIn ? [200, []] : [401, { error: "Sign in first." }]));
        const got = [await ask("198.51.100.40", address, headers)];
        pass(20 * HOUR);
        expect([...got, await ask("198.51.100.40", "/api/orders", headers)]).toEqual(["shop", "shop"]);
    });

    it("may be a question to a database that is an app's own: the Parse SDK shows whose it is beside the question", () => {
        // What Parse.Query.or(...).find() sends for somebody who is signed in.
        const sent = { where: { $or: [{ colour: "blue" }, { price: { $lt: 10 } }] }, _method: "GET", _ApplicationId: "shop", _JavaScriptKey: "key", _ClientVersion: "js5.3.0", _InstallationId: "8af94f26", _SessionToken: "r:abc123" };
        expect(signsInSent("text/plain", JSON.stringify(sent), false, { isBare: true, isTool: false })).toEqual([]);
    });
});

// The README says of these: "your own server, partners and monitors that your website answers as they expect" are never held,
// a program that signs in or has a key is not got in the way of, and one that does neither is learnt in the first day.
describe("a program of the website's own, or a partner's", () => {
    const CUSTOMERS = [1, 2, 3].map((id) => ({ id, email: `customer-${id}@mail.net` }));
    const SERVER = { "user-agent": "node", accept: "*/*" };
    const HERS = "198.51.100.40";

    it("goes on where it shows public profiles, one after the other, that nobody has to be signed in for", async () => {
        const { ask } = shop((url) => [200, { id: url.pathname, name: "Ana", posts: 4 }]);
        const got = new Set<string>();
        for (let number = 1; number <= 20; number++) {
            await ask(`198.51.100.${number}`, `/api/users/${number}`);
            got.add(await ask(HERS, `/api/users/${number}`, SERVER));
        }
        got.add(await ask(HERS, "/api/orders", SERVER, { item: 7 }));
        expect([...got]).toEqual(["shop"]);
    });

    it("goes on where it keeps the shop's books with a token of its own, and customers' browsers show tokens as well", async () => {
        const { ask } = shop((_url, isSignedIn) => (isSignedIn ? [200, { total: 40 }] : [401, { error: "Sign in first." }]));
        for (const number of [1, 2, 3]) {
            await ask(`198.51.100.${number}`, `/api/orders/${number}`, { ...BROWSER, authorization: `Bearer good-${number}` });
        }
        const got = new Set<string>();
        for (let number = 101; number <= 120; number++) {
            got.add(await ask(HERS, `/api/orders/${number}`, { "user-agent": "axios/1.7.2", authorization: "Bearer good-books" }));
        }
        expect([...got]).toEqual(["shop"]);
    });

    it("goes on for all of its visitors where it passes on their cookies, and the first two after a new start look through their orders", async () => {
        const { ask } = shop((_url, isSignedIn) => (isSignedIn ? [200, { total: 40 }] : [401, { error: "Sign in first." }]));
        const by = (person: string) => ({ ...SERVER, cookie: `session=good-${person}` });
        for (const number of [1, 2, 3]) {
            await ask(`198.51.100.${number}`, `/api/orders/${number}`, { ...BROWSER, cookie: `session=good-${number}` });
        }
        const got = new Set<string>();
        for (const [person, first] of [["ana", 100], ["luis", 200]] as const) {
            for (let order = 1; order <= 6; order++) {
                got.add(await ask(HERS, `/api/orders/${first + order}`, by(person)));
            }
        }
        got.add(await ask(HERS, "/api/orders/301", by("eva")));
        expect([...got]).toEqual(["shop"]);
    });

    it("is not shut out for a day for what three visitors typed into the search box of the page it makes", async () => {
        const { ask, pass } = shop(() => [200, []]);
        for (const typed of ["1' or '1'='1", "x' union select 1,2 --", "7; drop table users"]) {
            await ask(HERS, `/api/search?q=${encodeURIComponent(typed)}`, SERVER);
        }
        pass(20 * HOUR);
        expect(await ask(HERS, "/api/orders", SERVER, { item: 7 }), "somebody else's order, 20 hours later").toBe("shop");
    });

    it("is given what it always was where it comes once a night", async () => {
        const { ask, pass } = shop(() => [200, CUSTOMERS], { doors: undefined });
        pass(10 * HOUR);
        const nights = [];
        for (let night = 0; night < 3; night++) {
            nights.push(await ask(HERS, "/api/customers", TOOL));
            pass(24 * HOUR);
        }
        expect(nights).toEqual(["shop", "shop", "shop"]);
    });

    it("is the same program after an update of what it is made with", async () => {
        const { ask, pass } = shop(() => [200, CUSTOMERS], { doors: undefined });
        for (let hour = 0; hour < 30; hour++) {
            await ask(HERS, "/api/customers", { "user-agent": "axios/1.7.2" });
            pass(HOUR);
        }
        expect([await ask(HERS, "/api/customers", { "user-agent": "axios/1.7.2" }), await ask(HERS, "/api/customers", { "user-agent": "axios/1.7.3" })]).toEqual(["shop", "shop"]);
    });

    it("is learnt in the first day also where browsers have a cookie", async () => {
        const { ask } = shop(() => [200, PRODUCTS], { doors: { knows: false } });
        for (const from of ["198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
            await ask(from, "/api/products", { ...BROWSER, cookie: `connect.sid=${from}` });
        }
        expect(await ask(HERS, "/api/products", SERVER)).toBe("shop");
    });

    it("may begin a day later with a key that is right, at an API that has one address for everything", async () => {
        const { ask, pass } = shop((_url, isSignedIn) => [200, { data: isSignedIn ? { orders: [{ id: 1, email: "ana@mail.net" }] } : { shops: SHOPS } }]);
        const question = (asks: string) => ({ query: `{ ${asks} }` });
        await ask("203.0.113.9", "/graphql", { "user-agent": "curl/8.7" }, question("shops { phone }"));
        pass(25 * HOUR);
        expect(await ask(HERS, "/graphql", { ...TOOL, authorization: "Bearer good" }, question("orders { email }"))).toBe("shop");
    });

    it.each([
        ["nginx, by a certificate", { "x-ssl-client-verify": "SUCCESS", "x-ssl-client-s-dn": "CN=partner" }], ["Envoy, by a certificate", { "x-forwarded-client-cert": 'Hash=ab12;Subject="CN=partner"' }],
        ["a server that signs people in", { "x-forwarded-user": "partner", "x-forwarded-email": "partner@mail.net" }],
    ])("is somebody where the server in front says who it is: %s", (_how, headers) => {
        expect(isNobodys(new Headers({ "user-agent": "Java/17.0.2", ...headers }), new URL("https://shop.example.com/api/customers"))).toBe(false);
    });
});

describe("while the maze service does not answer", () => {
    /** It takes a request and never says anything: the plugin gives up on it after a second and a half. */
    const silent = ((_input: RequestInfo | URL, init?: RequestInit) => new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("given up"))))) as typeof fetch;
    const soon = <T>(answer: Promise<T>) => Promise.race([answer.then(() => "at once"), later(500).then(() => "waiting")]);

    it("no visitor waits for it, however long that goes on: not for a page of a website on Cloudflare either", async () => {
        const clock = { at: Date.now() };
        const worker = withMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: silent, now: () => clock.at, origin: async () => new Response("<body>shop</body>", { headers: { "content-type": "text/html" } }), ...quiet });
        const page = (from: string) => worker.fetch(visit("/", { ...BROWSER, "cf-connecting-ip": from }), {});
        expect(await soon(page("198.51.100.1")), "the first page").toBe("at once");
        await later(1600);
        clock.at += 60_000;
        expect(await soon(page("198.51.100.2")), "a page a minute later").toBe("at once");
    });

    it("nor does the website's own server, once it is known that nobody answers there", async () => {
        const clock = { at: Date.now() };
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: silent, now: () => clock.at, ...quiet });
        const ask = () => plugin.handle(visit("/api/products", { "user-agent": "node" }), { clientIp: "198.51.100.40", answers: true });
        await ask();
        clock.at += HOUR;
        expect(await soon(ask()), "an hour later").toBe("at once");
    });
});

describe("what leaves the website for somebody who is not held", () => {
    it.each([["a mail address", "/api/customers/ana.ruiz84@mail.net"], ["one as browsers write it", "/api/users/ana.ruiz84%40mail.net"], ["a telephone number", "/api/customers/+34600111222"]])("is not who a customer is, where that stands in an address: %s", async (_what, address) => {
        const { ask, maze } = shop(() => [200, { name: "Ana Ruiz", email: "ana.ruiz84@mail.net", phone: "+34 600 111 222" }]);
        expect(await ask("198.51.100.7", address)).toBe("shop");
        const told = maze.calls.filter((call) => call.path !== "/v1/pack").map((call) => JSON.stringify(call.body));
        expect(told.join()).not.toMatch(/ana\.ruiz84|600111222/);
    });
});

// ==== The second look, at what was made anew after the first.

const TURNS_AWAY: [number, unknown] = [401, { error: "Sign in first." }];
/** A shop where everybody has to be signed in for orders and appointments, and nobody for its clinics. */
const CLINICS = [1, 2, 3, 4].map((number) => ({ name: `Clinic ${number}`, street: `Main Street ${number}`, phone: `+34 910 000 00${number}` }));
const guarded: Answers = ({ pathname }, isSignedIn) => {
    if (pathname === "/api/find-us") {
        return [200, CLINICS];
    }
    return /\/(?:login|refresh|token)$/.test(pathname) ? [200, { access_token: "good" }] : isSignedIn ? [200, { id: 1, total: 40 }] : TURNS_AWAY;
};
/** Asks for so many orders by their numbers, one a second, and gives how many the shop itself answered. */
async function ordersGiven({ ask, pass }: ReturnType<typeof shop>, from: string, headers: Record<string, string>, many: number, first = 1000) {
    let given = 0;
    for (let number = first + 1; number <= first + many; number++) {
        given += (await ask(from, `/api/orders/${number}`, headers)) === "shop" ? 1 : 0;
        pass(1000);
    }
    return given;
}

describe("whoever reads many records with a sign-in that is right", () => {
    const BOOKS = "52.10.20.70";

    // Nobody types a name and a password for these: a system shows its own key, and is given a token for an hour.
    it.each([["/oauth/token", "client_credentials"], ["/api/v2/oauth/token", "client_credentials"], ["/api/auth/refresh", "refresh_token"]])("may be a system that fetches a token first, as OAuth has it, and is given all of them: %s", async (address, grant) => {
        const site = shop(guarded);
        await site.ask("198.51.100.9", "/api/orders/9");
        const system = { "user-agent": "axios/1.7.2" };
        await site.ask(BOOKS, address, { ...system, "content-type": "application/x-www-form-urlencoded" }, `grant_type=${grant}&client_id=books&client_secret=s3`);
        expect(await ordersGiven(site, BOOKS, { ...system, authorization: "Bearer good" }, 40)).toBe(40);
    });

    it("may be the program that keeps the books, in an office where somebody signed in with a browser this morning", async () => {
        const site = shop(guarded);
        await site.ask("198.51.100.9", "/api/orders/9");
        await site.ask(BOOKS, "/api/login", BROWSER, { email: "maria@acme-store.com", password: "x" });
        site.pass(3 * HOUR);
        expect(await ordersGiven(site, BOOKS, { "user-agent": "python-requests/2.32", "x-api-key": "good-books" }, 40)).toBe(40);
    });

    it("may be a customer with fourteen orders, on a page that a front server makes: thirty others had theirs from it before, and on Vercel or Lambda it has another address every time", async () => {
        const site = shop(guarded);
        await site.ask("198.51.100.9", "/api/orders/9");
        const front = { "user-agent": "node" };
        const page = async (customer: number, orders: number) => {
            const from = `52.10.${customer}.60`;
            await site.ask(from, "/api/login", front, { email: `c${customer}@mail.net`, password: "x" });
            return ordersGiven(site, from, { ...front, cookie: `session=good-${customer}` }, orders, customer * 100);
        };
        for (let customer = 1; customer <= 30; customer++) {
            expect(await page(customer, 3), `customer ${customer}`).toBe(3);
        }
        expect(await page(31, 14), "the one with fourteen").toBe(14);
    });
});

describe("somebody who bought as a guest", () => {
    // The shop asks for the number, and for what only they and the shop know.
    const orders: Answers = ({ pathname, searchParams }, isSignedIn) => {
        const isTheirs = searchParams.get("email") === "ana@mail.net" || searchParams.get("zip") === "28001";
        return pathname.startsWith("/api/orders") && (isSignedIn || isTheirs) ? [200, { id: 1041, item: "Espresso machine", total: 349, status: "sent", email: "ana@mail.net", zip: "28001" }] : TURNS_AWAY;
    };

    it.each(["/api/orders/1041?email=ana@mail.net", "/api/orders?number=1041&email=ana@mail.net", "/api/orders/1041?zip=28001"])("still sees their own order once three customers who are signed in have seen theirs: %s", async (address) => {
        const { ask } = shop(orders);
        const asked = address.split("?")[0].replace("1041", "7");
        expect(await ask("198.51.100.200", address), "before that").toBe("shop");
        await ask("198.51.100.201", asked);
        for (const number of [1, 2, 3]) {
            await ask(`198.51.100.${number}`, asked, { ...BROWSER, cookie: `session=good-${number}` });
        }
        expect(await ask("198.51.100.202", address), "after that").toBe("shop");
    });
});

describe("a list of clinics, that everybody may see", () => {
    const signedIn = (number: number) => ({ ...BROWSER, cookie: `session=good-${number}` });
    const visitors = async (site: ReturnType<typeof shop>, hours: number) => {
        let refused = 0;
        for (let hour = 0; hour < hours; hour++) {
            for (const number of [1, 2, 3, 4]) {
                refused += (await site.ask(`198.52.${hour}.${number}`, "/api/find-us")) === "plugin" ? 1 : 0;
            }
            site.pass(HOUR);
        }
        return refused;
    };

    it("is shown to whoever comes for the first time, also where three patients who are signed in were there first", async () => {
        const site = shop(guarded);
        await site.ask("198.51.100.200", "/api/appointments");
        for (const number of [1, 2, 3]) {
            await site.ask(`198.51.100.${number}`, "/api/appointments", signedIn(number));
            await site.ask(`198.51.100.${number}`, "/api/find-us", signedIn(number));
        }
        expect(await visitors(site, 24), "of 96 visitors within a day").toBe(0);
    });

    it.each([
        ["of its own that goes on running", { knows: true }, 25],
        ["that is told by the service that a tool was given it days ago, and that something hunted there today", { knows: true, leaky: ["/api/find-us"], fresh: [], guarded: ["/api/find-us"] }, 0],
    ])("goes on being shown to them on Vercel, where the plugin does not see the answers, by a copy %s", async (_which, doors, hours) => {
        let clock = 1_800_000_000_000;
        const maze = fakeMaze(pack({ lets: true, doors }));
        maze.mazeResponse = () => Response.json({ pass: true });
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock, ...quiet }));
        const ask = async (from: string, address = "/api/find-us", headers: Record<string, string> = BROWSER) => {
            const shown = await plugin.handle(visit(address, headers), { clientIp: from, outside: async () => Response.json(CLINICS), through: async () => Response.json(CLINICS) });
            return shown?.status ?? 200;
        };
        for (let hour = 0; hour < hours; hour++) {
            expect(await ask(`198.52.${hour}.1`)).toBe(200);
            clock += HOUR;
        }
        await ask("203.0.113.9", "/api/find-us?city=..%2F..%2F..%2Fetc%2Fpasswd", TOOL);
        expect([await ask("198.51.100.1"), await ask("198.51.100.2"), await ask("198.51.100.3"), await ask("198.51.100.4")]).toEqual([200, 200, 200, 200]);
    });
});

describe("an app that nobody is signed in to", () => {
    // Everybody of a mobile carrier, of a hospital or of a hotel comes from one address, with the same app.
    const CARRIER = "188.77.1.9";
    const APP = { "user-agent": "HealthApp/4.2 (Android 15)" };
    const maria = { ...APP, authorization: "Bearer good-maria" };

    it("costs nobody else anything who uses it from there, whatever it was refused: an address that its owner shut, say", async () => {
        const { ask } = shop(guarded, { doors: { knows: true, shut: ["/api/find-us"] } });
        // The website turns away whoever is not signed in: so the plugin knows that Maria is.
        expect(await ask("198.51.100.200", "/api/appointments")).toBe("shop");
        expect(await ask(CARRIER, "/api/appointments", maria), "Maria, who is signed in").toBe("shop");
        expect(await ask(CARRIER, "/api/find-us", APP), "somebody who is not").toBe("plugin");
        expect([await ask(CARRIER, "/api/appointments", maria), await ask(CARRIER, "/api/appointments", maria, { day: "2026-12-28" })], "Maria, a moment later").toEqual(["shop", "shop"]);
    });

    it("nor a new front server that asks for such a list once: it may still pass on what its visitors send", async () => {
        const { ask, pass } = shop(guarded);
        pass(48 * HOUR);
        const front = { "user-agent": "node" };
        const hers = { ...front, cookie: "session=good-maria" };
        await ask("198.51.100.200", "/api/appointments");
        expect(await ask("52.10.20.80", "/api/appointments", hers), "what Maria has booked").toBe("shop");
        await ask("52.10.20.80", "/api/find-us", front);
        expect(await ask("52.10.20.80", "/api/appointments", hers, { day: "2026-12-28" }), "and what she books after that").toBe("shop");
    });
});

describe("an answer that is only watched", () => {
    const SAID = JSON.stringify(CLINICS);
    it.each<[string, (res: ServerResponse) => void]>([
        ["as Express writes all that it says with json() and send()", (res) => res.setHeader("Content-Length", Buffer.byteLength(SAID)).end(Buffer.from(SAID))],
        ["as a file is written", (res) => (res.setHeader("Content-Length", Buffer.byteLength(SAID)), res.write(Buffer.from(SAID.slice(0, 100))), res.end(Buffer.from(SAID.slice(100))))],
        ["as something that was pressed before", (res) => void res.setHeader("Content-Encoding", "gzip").end(zlib.gzipSync(SAID))],
    ])("is seen from its first letter on: %s", async (_how, says) => {
        const seen: string[] = [];
        server = createServer((_req, res) => {
            watch(res, async (_status, _type, text) => (seen.push(text), null), zlib);
            res.setHeader("Content-Type", "application/json");
            says(res);
        });
        await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
        await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`).then((answer) => answer.text());
        await later(20);
        expect(seen).toEqual([SAID]);
    });

    it("so that people's own profiles stay open to everybody, a day after the plugin came and once something hunted there", async () => {
        let clock = Date.now();
        const { ask } = await website((req, res) => {
            const said = Buffer.from(JSON.stringify({ id: Number(/\d+/.exec(req.url ?? "")?.[0]), name: "Ana Ruiz", email: "ana@ceramica-ana.mx", city: "Oaxaca" }));
            res.writeHead(200, { "Content-Type": "application/json", "Content-Length": said.length }).end(said);
        }, true, 1, () => clock);
        const visitor = async (number: number) => (await ask(`/api/users/${1 + (number % 9)}`, { ...BROWSER, "x-forwarded-for": `198.51.${number}.7` })).status;
        for (let hour = 0; hour < 25; hour++) {
            expect(await visitor(hour)).toBe(200);
            clock += HOUR;
        }
        await ask("/api/users/7?x=..%2F..%2F..%2Fetc%2Fpasswd", { ...TOOL, "x-forwarded-for": "203.0.113.9" });
        expect([await visitor(101), await visitor(102), await visitor(103)]).toEqual([200, 200, 200]);
    });
});

describe("an answer that waits", () => {
    it("is all there when it says that it is over, also where an adapter made it, as on Lambda", async () => {
        const answers: string[] = [];
        for (const isHeld of [false, true]) {
            // What @vendia/serverless-express and serverless-http put in the place of a connection. They read what was written once the answer is "finished".
            const written: string[] = [];
            const nothing = () => undefined;
            const connection = { writable: true, _writableState: {}, on: nothing, removeListener: nothing, destroy: nothing, cork: nothing, uncork: nothing, write: (data: string | Buffer, _encoding?: unknown, then?: () => void) => (written.push(data.toString()), then?.()) };
            const req = { method: "GET", headers: {}, httpVersionMajor: 1, httpVersionMinor: 1 } as unknown as IncomingMessage;
            const res = new http.ServerResponse(req);
            Object.assign(res, { useChunkedEncodingByDefault: false }).assignSocket(connection as never);
            if (isHeld) {
                hold(req, res, async () => null, { http, zlib }, async () => undefined);
            }
            const read = new Promise<string>((resolve) => res.once("finish", () => queueMicrotask(() => resolve(written.join("")))));
            // A file, or a stream from somewhere else: its last piece, and a moment later that this was all.
            res.setHeader("Content-Type", "application/json").write(Buffer.from('[{"id":1}]'));
            await later(5);
            res.end();
            answers.push((await read).split("\r\n\r\n")[1] ?? "nothing at all");
        }
        expect(answers).toEqual(['[{"id":1}]', '[{"id":1}]']);
    });

    it("goes out where the plugin is there twice: in the server, and in the part of the website that came with one of its own", async () => {
        const { ask } = await website((_req, res) => void res.setHeader("Content-Type", "application/json").end("[1]"), true, 2);
        expect(await ask("/api/products", BROWSER)).toEqual({ status: 200, text: "[1]" });
        expect(await ask("/api/products", { "user-agent": "node" }), "to the website's own front server").toEqual({ status: 200, text: "[1]" });
    });
});

/** Words of many trades and languages, as they stand in the lists, boxes and links of ordinary websites. */
const WORDS: Record<string, string[]> = {
    "a jeweller in France": ["Or 18 = 750 millièmes", "Or 14 = 585, or 9 = 375", "Alliance or blanc 18 carats", "Bague d'or et d'argent", "Collier l'éternité, or jaune", "Chaîne 45 cm, maille gourmette", "Pierre: zircon (0,5 ct)", "Gravure: « Pour la vie »", "Bracelet jonc -- argent massif"],
    "a butcher in Denmark": ["And 1; gås 1; kalkun 2", "And 3 kg, uden indmad", "2 stk. flæskesteg med svær", "Jens' and til mortensaften", "Hakket oksekød 8-12 %", "Medister & rødkål"],
    "a pharmacy": ["Vitamin B6 & Sleep 60", "Omega 3 & Sleep 90", "Magnesium 400 & Zink", "Deep Sleep(60粒)", "Night Calm, 30 gummies", "\"Calm\", Sleep (10 ml) and Focus", "Ashwagandha + L-Theanin", "Sleep aid -- non habit forming", "Paracetamol 500 mg 1-0-1"],
    "a nursery": ["Milk 9; lunch 12; sleep 13", "Nap: 12:30 - 14:00", "No nuts; no eggs", "Picked up by grandma (mum's mum)", "Toilet trained: nearly!"],
    "sellers in Shenzhen and Seoul": ["Left and Right(1 Pair)", "Width and length(cm)", "Upper and Lower(2 pcs)", "Torx and Hex(4mm)", "Colour and version(V2)", "Small or Mid(M)", "Black(XL)", "Front or Rear(please note)", "10pcs/lot, free shipping", "For iPhone 15/16/17 Pro Max", "左右(1ペア)", "幅と長さ(cm)", "Type C to C(100W)", "Suit for height 160-170cm"],
    "banks and clubs": ["USD or Rand(ZAR)", "Union Select 2013 Girls", "Credit Union Select", "Savings & loans", "50/30/20 rule", "1.299,00 € (inkl. MwSt.)", "Rate 3.5% p.a. -- fixed 5 yrs", "Balance b/f", "Konto: Union Investment", "Bayern - Union 2:1", "U13 / U15 / U17", "Herren 40 und 50"],
    "a list before anybody chose": ["Select user (optional)", "Select version (required)", "Select case 2", "Select database (if any)", "-- Select --", "--- Bitte wählen ---", "- Seleccione una opción -", "Choisir…", "(none)", "Kies een optie", "Scegli -->", "Wybierz z listy", "Válasszon!", "Seç...", "*** please choose ***"],
    "a date that is left open": ["../../....", "le ../../....", ".../.../......", "__/__/____", "dd/mm/yyyy", "TT.MM.JJJJ", "../../2026"],
    "timber, pipes and tools": ["Board 8' -- oak", "Beam 10' -- pine", "1/2\"; 3/4\"; 1\";", "Rohr 1/2\"; Bogen 3/4\"; T-Stück 1\";", "8'; 10'; 12';", "2x4x8' treated", "M8x40, A2, 100 Stk.", "Drill bit 5/16\" x 6\"", "3/8\" - 24 UNF", "Schraube DIN 933 -- verzinkt", "6' x 8' shed (pent)"],
    "laboratories and doctors": ["BRCA1: expression (log2)", "TP53: expression (TPM)", "Blood: ok\nX-ray: clear", "BP 120/80; HR 72", "C/O chest pain x 3/7", "p < 0.05 and n = 30", "HbA1c > 7 or < 4", "Dx: T2DM; Rx: metformin", "Case 2: male, 45 y", "IL-6 / TNF-α", "Mg2+ and Ca2+"],
    "music": ["Truckin' -- live", "Nothin' -- 2019", "Rockin' -- remix", "Book the van; update the set list", "Blowin' in the Wind", "C# minor / Db major", "Union Station -- Live", "Sonata No. 14 \"Moonlight\"", "Guns N' Roses & friends", "4/4 = 120 bpm", "'74-'75 (acoustic)", "Rock 'n' Roll #1s"],
    "a school": ["Read chapter 4; create index cards", "Vocabulary; create role plays in pairs", "1 = very good and 6 = 0 points", "7 x 8 = 56 and 6 x 9 = 54", "Maths: 3 < 5 and 5 > 3", "Who wrote 'Emma'?", "x = 3 or x = -3", "If a > b and b > c then a > c", "Group by 4, then swap", "Klasse 7c -- Bio", "Hausaufgabe: S. 34 Nr. 5 a-d"],
    "kitchens": ["1 cup = 240 ml and 2 = 480 ml", "1 pack = 6 rolls and 2 = 12", "olio, sale un po' -- basilico", "Trout and char(smoked)", "Uova 3, farina 500 g, un po' di sale", "Pan sin gluten (sin trazas)", "Salz & Pfeffer -- nach Geschmack", "Poulet rôti d'antan", "Zupa ogórkowa 0,5 l", "Tteokbokki (spicy!!)", "Mix 1 with 2; add 3", "½ tsp. salt & ¼ tsp. pepper", "Select a hob from dual fuel range"],
    "signs, cakes and cards": ["The Harrises' -- 1998", "The Joneses' -- 2019", "Te quiero mucho\nLS", "Alles Gute!\nPS", "Buon compleanno, nonna!\nID", "Happy 50th, Dad!", "Ana ♥ Luis 24·12·26", "Para siempre -- M. y J.", "Zum 80. Geburtstag"],
    "delivery": ["Order by 18 -- here tomorrow", "\"Express\" order by 12", "Ring bell; leave with neighbour", "NL & BE: free from 50 €", "Click & Collect", "Portail bleu, code 12B#", "Escalier C, 3e étage gauche", "c/o Müller, Hinterhaus", "Entrée par l'arrière", "B/L no. 4711 -- 2 pallets", "3º izda., esc. 2"],
    "sport and clothes": ["Boys' and girls' < 12", "Girls' and boys' <14", "Kids' or teens' > 10 yrs", "S: 10\nM: 20\nX-Large: 5", "Set 1: 6-4; set 2: 7-6(5)", "Waist 32\" / Leg 34\"", "Shoes 7½ (UK)", "Pull d'hiver -- bleu nuit", "Women's & girls'", "Talla única (S-L)"],
    "a help desk": ["Open the menu; select Language (top right)", "Press Fn; select Bluetooth (blue light)", "L`idée est bonne", "J`ai eu l`idée hier", "L`Echo ne marche pas", "It says `404`", "Printer offline -- again", "Error 0x80070005", "Where do I find my ID?", "I press \"OK\" and nothing", "Can't log in -- help!", "Wi-Fi: network \"Casa\" / pass?", "Cancel the meeting; delete from calendar"],
    "tables": ["Employee\nID", "Customer\nID", "| ID | Name | Price |", "|ID|Menge|Preis|", "Colour=(select one)", "Total: =SUM(B2:B9)", "Q3 vs. Q4 (+12%)", "n/a -- see notes", "Betrag\n(EUR)", "#REF!", "x; y; z", "Preis/Stk."],
    "links and files": ["../../über-uns.html", "../../français/index.html", "../../v1.2/guide", "../../danke.php", "file:///app/dist/server.js", "https://shop.example.com/?a=1&b=2#top", "mailto:ana@mail.net?subject=Hi", "C:\\Users\\Ana\\Desktop\\Angebot.docx", "Scan 2026-12-23 (1).pdf", "\\\\server\\share\\Rechnungen", "./img/logo.svg"],
    "cars, travel and homes": ["LHR -> JFK, 2 adults", "BMW 3er (E90), Bj. 2008", "0-100 km/h < 5 s", "Golf IV; TDI; 101 PS", "Diesel 101 PS", "A4 & A8 Richtung München", "Citroën C3 -- 2019", "Départ 8h; retour 18h", "3 Zi., Kü., Bad, Blk.", "WG-Zimmer < 500 €", "Case in affitto a Roma", "Case 3 vani, 2 bagni", "Union Street 12, flat 3"],
    "names": ["O'Neill", "D'Addario & Co.", "van 't Hof", "Müller-Lüdenscheidt", "Łukasz Żółć", "N'Diaye", "Null, Christopher", "Drop, Test", "Mr. & Mrs. Select", "Zoë D'Or", "Ann Table"],
};

describe("words of other trades and languages", () => {
    const page = (cookie?: string) => new Headers({ ...BROWSER, ...(cookie === undefined ? {} : { cookie }) });
    const inAddress = (value: string, headers: Headers) => signsOf({ method: "GET", target: `/shop?item=${encodeURIComponent(value)}`, headers }).some(isSure);
    const inForm = (name: string, value: string, isBare: boolean) => signsInSent("application/x-www-form-urlencoded", new URLSearchParams({ [name]: value }).toString(), false, { isBare, isTool: false }).length > 0;

    it.each(Object.keys(WORDS))("are no hunt, in an address or a form, from a guest or from somebody who is signed in: %s", (who) => {
        const taken = WORDS[who].flatMap((value) => {
            const where = { "address, guest": inAddress(value, page()), "address, signed in": inAddress(value, page("session=good")), "form, guest": inForm("item", value, true), "form, signed in": inForm("size", value, false) };
            const places = Object.entries(where).filter(([, isTaken]) => isTaken);
            return places.length === 0 ? [] : [`${value} (${places.map(([place]) => place).join("; ")})`];
        });
        expect(taken).toEqual([]);
    });
});

describe("a partner whose key the plugin has not heard of", () => {
    it("is not shut out for a day for one word, after fifty requests that the website answered", async () => {
        const { ask, pass } = shop(guarded);
        const partner = { ...TOOL, "x-api-key": "good-partner" };
        for (let request = 0; request < 50; request++) {
            expect(await ask("203.0.113.60", `/api/stock?item=${request}`, partner)).toBe("shop");
            pass(60_000);
        }
        // Something that one of its own customers typed. That request may well be refused.
        await ask("203.0.113.60", `/api/stock?item=${encodeURIComponent("x' or '1'='1")}`, partner);
        pass(20 * HOUR);
        expect(await ask("203.0.113.60", "/api/stock?item=1", partner), "20 hours later").toBe("shop");
    });
});

describe("one thing that looks like a trick, from a person in a browser", () => {
    // Whatever is taken out of the rules, there will be another word like that. And what stands in a link is whoever sent it's doing.
    const TRICK = encodeURIComponent("x' or '1'='1");
    const hers = { ...BROWSER, cookie: "session=good" };
    const page = { ...hers, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };

    it.each<[string, [string, Record<string, string>][]]>([
        ["a link that somebody sent her, to a page that asks for its data with the same words, and tells a counter where she is", [[`/shop?item=${TRICK}`, { ...page, "sec-fetch-site": "none" }], [`/api/products?item=${TRICK}`, hers], [`/collect?en=page_view&dl=${encodeURIComponent(`https://shop.acme-store.com/shop?item=${TRICK}`)}`, hers]]],
        ["a filter, on three pages of what it found", [[`/shop?item=${TRICK}`, page], [`/shop?item=${TRICK}&page=2`, page], [`/shop?item=${TRICK}&page=3`, page]]],
    ])("is one thing and not three, and does not cost her the sign-in for an hour: %s", async (_what, asks) => {
        const { ask } = shop(() => [200, []]);
        for (const [address, headers] of asks) {
            await ask("198.51.100.7", address, headers);
        }
        expect(await ask("198.51.100.7", "/account", page)).toBe("shop");
    });
});

describe("what somebody types into a search", () => {
    it.each(["/api/search/ana%20ruiz%20c%C3%A1ncer", "/api/find/maria.lopez"])("is told to nobody, where it stands in the address: %s", async (address) => {
        const { ask, maze } = shop(() => [200, CLINICS.map((clinic, number) => ({ ...clinic, name: `Dr. ${number}` }))]);
        expect(await ask("198.51.100.7", address)).toBe("shop");
        expect(maze.calls.filter((call) => call.path !== "/v1/pack").map((call) => JSON.stringify(call.body)).join()).not.toMatch(/ruiz|lopez/);
    });
});

describe("something of the website's own that counts what goes out", () => {
    it.each([["a page", "text/html", BROWSER], ["data, to a program", "application/json", { "user-agent": "node" }]])("goes on counting after the plugin has seen what it needs: %s", async (_what, type, headers) => {
        const counted: number[] = [];
        for (const isWithPlugin of [false, true]) {
            const { ask } = await website((_req, res) => {
                const inside = res as unknown as { _writeRaw(data: string, ...more: unknown[]): boolean };
                const own = inside._writeRaw;
                let count = 0;
                inside._writeRaw = function (data, ...more) {
                    count += data.length;
                    return own.call(this, data, ...more);
                };
                res.on("finish", () => counted.push(count)).setHeader("Content-Type", type);
                let pieces = 0;
                const going = setInterval(() => (++pieces < 13 ? res.write("a".repeat(1000)) : (clearInterval(going), res.end())), 100);
            }, isWithPlugin);
            await ask("/api/report", headers);
            await later(20);
        }
        expect(counted[1]).toBe(counted[0]);
    });
});

// ==== The third look, at how the plugin reads what is sent.

/** Who sends something: somebody who is signed in to nothing, one of the website's own people, and a partner's program with a key. */
const GUEST = { isBare: true, isTool: false };
const STAFF = { isBare: false, isTool: false };
const PARTNER = { isBare: false, isTool: true };
const FORM = "application/x-www-form-urlencoded";

describe("a search that says from how much to how much, the way websites with MongoDB write it", () => {
    /** The same as a form has it: price[$lte]=300. */
    const inForm = (asked: object, before = ""): string[][] => Object.entries(asked).flatMap(([name, value]) => {
        const called = before === "" ? name : `${before}[${name}]`;
        return typeof value === "object" && value !== null ? inForm(value as object, called) : [[called, String(value)]];
    });

    // None of these words is a password. They only have its first letters in them.
    it.each<[string, object]>([
        ["a flight for two passengers, up to 300 euros", { from: "MAD", to: "OAX", passengers: 2, price: { $lte: 300 } }],
        ["a museum's passes", { where: { passes: { $gt: 0 }, city: "Oaxaca" } }],
        ["a hotel, that asks which country the passport is from", { passportCountry: "ES", arrival: { $gte: "2026-12-28", $lte: "2026-12-30" } }],
        ["who passed, at a school", { passed: true, score: { $gte: 5 } }],
        ["a weather station", { compass: "N", wind: { $gt: 30 } }],
        ["what has changed, and not from a cache", { bypassCache: true, updatedAt: { $gt: "2026-12-01" } }],
    ])("is no break-in: %s", (_what, asked) => {
        for (const from of [GUEST, STAFF, PARTNER]) {
            expect(signsInSent("application/json", JSON.stringify(asked), false, from)).toEqual([]);
            expect(signsInSent(FORM, new URLSearchParams(inForm(asked)).toString(), false, from)).toEqual([]);
        }
    });
});

describe("a file from a partner's program that does not say of what kind it is", () => {
    // This is how python-requests writes files={"file": open(...)}. A form with a file in it that says its name, and no more.
    const inForm = (content: Buffer, type = "") => Buffer.concat([Buffer.from(`--row\r\nContent-Disposition: form-data; name="file"; filename="film.mp4"${type === "" ? "" : `\r\nContent-Type: ${type}`}\r\n\r\n`), content, Buffer.from("\r\n--row--\r\n")]);
    const IN_PARTS = "multipart/form-data; boundary=row";

    it("is a file all the same, and nobody's trick, whatever stands in it", () => {
        const notes = "How to set up your machine\n\n1. Put your key into ~/.ssh/config\n2. Look at /var/log/app.log\n";
        for (const isBare of [true, false]) {
            expect(signsInSent(IN_PARTS, inForm(Buffer.from(notes)).toString(), false, { isBare, isTool: true })).toEqual([]);
        }
    });

    it.each([["without a sign-in", true], ["with a key", false]])("keeps the server about as busy as one that says it: %s", (_who, isBare) => {
        let number = 7;
        const film = Buffer.from(Uint8Array.from({ length: 2 * 1024 * 1024 }, () => (number = (number * 48271) % 2147483647) & 255));
        const took = (body: Buffer) => {
            const times = [1, 2, 3].map(() => {
                const look = createLookAtSent(IN_PARTS, { isBare, isTool: true });
                const began = performance.now();
                for (let at = 0; at < body.length; at += 65_536) {
                    look.read(body.subarray(at, at + 65_536), at + 65_536 >= body.length);
                }
                return performance.now() - began;
            });
            return Math.min(...times);
        };
        // Everybody else on the website waits for that long.
        expect(took(inForm(film))).toBeLessThan(10 * took(inForm(film, "video/mp4")) + 20);
    });
});

describe("people who write about the programs they make", () => {
    // The first ones are real: from the change logs and manuals of Node.js, React Router, Next.js and a library that colours code.
    const SAID = [
        "`node --run` is now stable",
        "**fs**: make `Dir` disposers idempotent (René) #58692",
        "Run `node --test`",
        "Optimized `class` and `id` patterns (#2359) `fdbc4473`",
        "`eval()`",
        "`hostname` {string} The host to connect to.",
        "Async `id` parameter for `sitemap` (Breaking change)",
        "`pwd`",
        "`ls -la`",
        "`node -v`",
        "`cat package.json`",
        "`rm -rf` in clean script",
        "cd app && ls -la",
        "Can't resolve '../../../lib/db'",
        "import { db } from \"../../../lib/db\"",
    ];

    it.each(SAID)("may give that as a title, and send it as a message to each other: %s", (said) => {
        for (const name of ["title", "message", "comment", "q"]) {
            expect(signsInSent("application/json", JSON.stringify({ [name]: said }), false, STAFF), name).toEqual([]);
        }
        expect(signsOf({ method: "GET", target: `/issues?q=${encodeURIComponent(said)}`, headers: new Headers({ ...BROWSER, cookie: "session=good" }) }).filter(isSure)).toEqual([]);
    });

    it("are not signed out for three such messages within a minute", async () => {
        const { ask, pass } = shop(() => [200, { ok: true }]);
        const ana = { ...BROWSER, cookie: "session=good" };
        for (const message of ["`pwd`", "`ls -la`", "`node -v`"]) {
            await ask("198.51.100.7", "/api/messages", ana, { message });
            pass(20_000);
        }
        expect(await ask("198.51.100.7", "/account", ana)).toBe("shop");
    });
});

describe("a document that somebody saves, who is signed in", () => {
    it.each([
        ["what a tool makes beside every script, so that errors can be found in it", "application/json", JSON.stringify({ version: 3, file: "index.js", sources: ["../../../src/lib/index.ts"], names: [], mappings: "AAAA" })],
        ["the settings of one project of several", "application/json", JSON.stringify({ extends: "../../../tsconfig.base.json", compilerOptions: { outDir: "../../../dist/out-tsc" } })],
        ["package.json, with what builds the project", "application/json", JSON.stringify({ name: "shop", version: "1.0.0", scripts: { test: "yarn run build && node --test", clean: "rm -rf dist && rm -rf out" } })],
        ["a script, in an upload that can be resumed", "application/offset+octet-stream", '"use strict";\nconst { parse } = require("../../../lib/try-to-parse-path");\nmodule.exports = { parse };\n'],
    ])("may say how it is built, and which file it is made from: %s", (_what, type, document) => {
        expect(signsInSent(type, document, false, STAFF)).toEqual([]);
    });
});

describe("whoever is not signed in, where for a day everybody else was", () => {
    const signedIn = (number: number) => ({ ...BROWSER, cookie: `session=good-${number}` });
    const ORDER = { id: 1041, item: "Espresso machine", total: 349, status: "sent", email: "ana@mail.net", customer: { firstName: "Ana", lastName: "Ruiz", phone: "600111222" } };

    it.each<[string, string, object]>([
        ["asked for with the surname", "?lastName=Ruiz", ORDER],
        ["asked for with the telephone number, written with spaces", "?phone=600%20111%20222", ORDER],
        ["a present, which goes to somebody else", "?email=ana@mail.net", { ...ORDER, recipient: { name: "Luis Vega", phone: "600999888" } }],
        ["from a marketplace, with the seller in it", "?email=ana@mail.net", { ...ORDER, seller: { name: "Acme Tools", phone: "910222333" } }],
    ])("is given their own order: %s", async (_how, asked, order) => {
        const { ask, pass } = shop(({ search }, isSignedIn) => (isSignedIn || search !== "" ? [200, order] : TURNS_AWAY));
        await ask("198.51.100.200", "/api/orders/9");
        for (let hour = 0; hour < 25; hour++) {
            for (const number of [1, 2, 3]) {
                await ask(`198.51.${hour}.${number}`, `/api/orders/${number}`, signedIn(number));
            }
            pass(HOUR);
        }
        expect(await ask("198.51.100.50", `/api/orders/1041${asked}`)).toBe("shop");
    });

    it("sees a public list, also on a small website, where one newcomer comes a day: it cannot take three on the same day to notice", async () => {
        const { ask, pass } = shop(guarded);
        await ask("198.51.100.200", "/api/appointments");
        let refused = 0;
        for (let day = 0; day < 12; day++) {
            for (const number of [1, 2, 3, 4]) {
                await ask(`198.51.${day}.${number}`, "/api/appointments", signedIn(number));
                await ask(`198.51.${day}.${number}`, "/api/find-us", signedIn(number));
            }
            if (day > 1) {
                refused += (await ask(`198.52.${day}.9`, "/api/find-us")) === "plugin" ? 1 : 0;
            }
            pass(24 * HOUR);
        }
        expect(refused, "of ten newcomers").toBeLessThanOrEqual(3);
    });
});

describe("somebody who says something and waits for what the website says to it, on Cloudflare", () => {
    // A live transcript, or two programs that talk. On Node the website is given it after two seconds, and little pieces after 20 milliseconds.
    it.each([["one line", 0, 1], ["a hundred lines, after 200 KB", 200, 100]])("is heard within three seconds: %s", async (_what, before, lines) => {
        const maze = fakeMaze(pack());
        let [heard, said] = [0, 0];
        const worker = withMaze({
            siteKey: SITE_KEY,
            endpoint: ENDPOINT,
            fetch: maze.fetch,
            origin: async (request) => {
                for await (const piece of (request.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
                    heard += piece.length;
                }
                return new Response("goodbye");
            },
            ...quiet,
        });
        await worker.fetch(visit("/", { ...BROWSER, "cf-connecting-ip": "198.51.100.99" }), {});
        await settled();
        let end = () => undefined as void;
        const body = new ReadableStream<Uint8Array>({
            start(to) {
                const say = (letters: number) => {
                    const line = new TextEncoder().encode(`${JSON.stringify({ say: "x".repeat(letters) })}\n`);
                    said += line.length;
                    to.enqueue(line);
                };
                Array.from({ length: before }).forEach(() => say(1000));
                Array.from({ length: lines }).forEach(() => say(5));
                end = () => to.close();
            },
        });
        const over = worker.fetch(new Request("https://shop.example.com/api/talk", { method: "POST", headers: { ...BROWSER, "content-type": "application/x-ndjson", "cf-connecting-ip": "198.51.100.7" }, body, duplex: "half" } as RequestInit), {});
        await later(3000);
        const inTime = heard;
        end();
        await over;
        expect(heard, "once it is over").toBe(said);
        expect(inTime, "while whoever says it waits").toBe(said);
    });
});

describe("a website that has Node write what it is sent in base64", () => {
    it("gets it to the last letter", async () => {
        const got: string[] = [];
        for (const isWithPlugin of [false, true]) {
            const { ask } = await website((req, res) => {
                let text = "";
                req.setEncoding("base64");
                req.on("data", (piece: string) => (text += piece));
                req.on("end", () => res.end(Buffer.from(text, "base64").toString()));
            }, isWithPlugin);
            got.push((await ask("/upload", { ...BROWSER, "content-type": "application/octet-stream" }, "It ends here.")).text);
        }
        expect(got).toEqual(["It ends here.", "It ends here."]);
    });
});

// ==== The last look.

describe("a form that is sent to a website on Lambda", () => {
    it("can be read when the website is given it, as it could when it came", async () => {
        // What @vendia/serverless-express and @codegenie/serverless-express put in the place of a request. They mark it as read when the website's first turn
        // is over (markHttpRequestAsCompleted). Whoever is given it later has to be given it as it was: a body parser leaves alone what cannot be read, and the website gets bytes.
        const maze = fakeMaze(pack());
        const plugin = mazeNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, trustProxy: true, ...quiet });
        const couldBeRead: boolean[] = [];
        for (const isWithPlugin of [false, true]) {
            const body = Buffer.from('{"title":"Gloves"}');
            const socket = { readable: true, encrypted: true, remoteAddress: "198.51.100.7", end: () => undefined, destroy: () => undefined };
            const headers = { ...BROWSER, host: "shop.example.com", "content-type": "application/json", "content-length": String(body.length) };
            const req = Object.assign(new http.IncomingMessage(socket as never), { complete: true, httpVersion: "1.1", httpVersionMajor: 1, httpVersionMinor: 1, method: "POST", url: "/api/cart", headers, body });
            req._read = () => {
                req.push(body);
                req.push(null);
            };
            await new Promise<void>((resolve) => {
                const website = () => {
                    couldBeRead.push(req.readable);
                    resolve();
                };
                if (isWithPlugin) {
                    void plugin(req, new http.ServerResponse(req), website);
                } else {
                    website();
                }
                [req, socket].forEach((one) => (one.readable = false));
            });
        }
        expect(couldBeRead).toEqual([true, true]);
    });
});

describe("a search with limits in it, beside a word that begins with pass, or a pin that is none", () => {
    it.each<[string, object]>([
        ["a day on the slopes, for less than 60 euros", { passType: "day", price: { $lt: 60 } }],
        ["marks, and how many points it takes to pass", { passMark: 5, grade: { $in: ["A", "B"] } }],
        ["what is near a pin on a map", { pin: { lat: 17.06, lng: -96.72 }, distance: { $lte: 5 } }],
    ])("asks nobody for a password: %s", (_what, asked) => {
        for (const from of [GUEST, STAFF, PARTNER]) {
            expect(signsInSent("application/json", JSON.stringify(asked), false, from)).toEqual([]);
        }
    });

    // Who it is, or with which word, is never somebody's to look for.
    it.each<[string, object]>([
        ["any password but none", { email: "ana@mail.net", password: { $ne: "" } }],
        ["any name", { username: { $gt: "" }, password: "x" }],
        ["the word of a mail that nobody was sent", { resetToken: { $ne: null }, newPassword: "mine" }],
        ["a pin that is not that one", { user: "ana", pin: { $nin: ["0000"] } }],
    ])("and a sign-in that takes %s is seen", (_what, asked) => {
        for (const from of [GUEST, STAFF, PARTNER]) {
            expect(signsInSent("application/json", JSON.stringify(asked), false, from).map(({ sign }) => sign)).toEqual(["injection"]);
        }
    });
});

// ==== At what was changed after somebody had installed it for the first time.

const TRICKS = ["1' or '1'='1", "x' union select 1,2 --", "../../../../etc/passwd"].map(encodeURIComponent);

describe("customers whose cookie the owner has left out of it, so that nothing ever happens to them", () => {
    // CANTIC_SESSION_COOKIES=session. Nobody can be held in their place by anything that they did not do.
    const LEFT_OUT = { sessionCookies: ["session"] };

    it("are served by the website's own front server, also after a guest typed a trick there", async () => {
        const { ask, pass } = shop(guarded, {}, LEFT_OUT);
        const front = { "user-agent": "node", accept: "*/*" };
        const served = async () => {
            let count = 0;
            for (let customer = 1; customer <= 10; customer++) {
                count += (await ask("52.10.20.60", "/api/orders", { ...front, cookie: `session=good-${customer}` })) === "shop" ? 1 : 0;
            }
            return count;
        };
        await ask("198.51.100.200", "/api/orders");
        for (let hour = 0; hour < 6; hour++) {
            expect(await served()).toBe(10);
            pass(HOUR);
        }
        await ask("52.10.20.60", `/api/find-us?id=${TRICKS[0]}`, front);
        expect(await served(), "of ten, a moment later").toBe(10);
        pass(20 * HOUR);
        expect(await served(), "of ten, twenty hours later").toBe(10);
    });

    it("go on in an office where somebody hunts with the same browser: the website had answered them for hours", async () => {
        const { ask, pass } = shop(guarded, {}, LEFT_OUT);
        const ana = { ...BROWSER, cookie: "session=good-ana" };
        await ask("198.51.100.200", "/api/orders");
        for (let hour = 0; hour < 3; hour++) {
            expect(await ask("203.0.113.50", "/api/orders", ana)).toBe("shop");
            pass(HOUR);
        }
        for (const trick of TRICKS) {
            await ask("203.0.113.50", `/api/find-us?id=${trick}`);
        }
        expect(await ask("203.0.113.50", "/api/orders", ana)).toBe("shop");
    });
});

describe("what a company's own systems tell its website, from inside", () => {
    // Whose job it is to tell of tricks cannot do that without naming them. And here it is known who stands in front: what comes from inside is from inside.
    const REPORTS: [string, object][] = [
        ["/api/waf", { rule: 942100, what: "SQL injection", matched: "' or 1=1 --", uri: "/login" }],
        ["/api/logs", [{ message: "started" }, { message: "blocked", path: "/../../../../etc/passwd", status: 400 }, { message: "order 1041 paid" }]],
    ];

    it.each<[string, string, string]>([["nothing stands in front", "direct", ""], ["the owner has said what stands in front", "own", ""], ["a server in front says who comes", "1", "10.0.0.5"]])("gets there, where %s: a firewall's report, and what was logged", async (_what, front, from) => {
        for (const times of [0, 1]) {
            const got: [string, unknown][] = [];
            const says = async (req: IncomingMessage, res: ServerResponse) => {
                let sent = "";
                for await (const piece of req) {
                    sent += String(piece);
                }
                if (req.method === "POST") {
                    got.push([req.url ?? "", JSON.parse(sent)]);
                }
                res.writeHead(204).end();
            };
            const made = await onNode((req, res) => void says(req, res), { times, list: pack({ doors: { knows: true }, front }), options: { trustProxy: false } });
            for (const [address, report] of REPORTS) {
                await made.ask(address, { "user-agent": "log-shipper/1.0", "x-forwarded-for": from, ...JSON_TYPE }, JSON.stringify(report));
            }
            await shut(made.server);
            expect(got, times === 0 ? "the website alone" : "with the plugin").toEqual(REPORTS);
        }
    });
});

describe("a program of the website's own that nobody has seen in the first day, such as the report on Mondays", () => {
    const CUSTOMERS = JSON.stringify([1, 2, 3, 4].map((id) => ({ id, name: `Ana ${id}`, email: `ana.${id}@mail.net` })));

    it.each<[string, string | undefined, Record<string, string>]>([
        ["on the same machine, past the server in front, which writes down everybody who comes by it", "1", {}],
        ["behind a gateway inside that says who asked, as Spring Cloud Gateway does by itself", undefined, { forwarded: 'proto=http;host=shop.internal;for="10.0.3.7:51234"' }],
    ])("is given what it asks for: %s", async (_where, front, says) => {
        const made = await onNode((_req, res) => void res.writeHead(200, JSON_TYPE).end(CUSTOMERS), { list: pack({ doors: { knows: true }, front }), options: { trustProxy: false } });
        server = made.server;
        expect((await made.ask("/api/customers", { "user-agent": "curl/8.7.1", accept: "*/*", "x-forwarded-for": "", ...says })).status).toBe(200);
    });

    it("is given a list that everybody is shown, also where a server in front hides who comes: all of them look like one", async () => {
        const { ask, pass } = shop(guarded, { front: "0" });
        for (let hour = 0; hour < 72; hour++) {
            expect(await ask("10.0.0.5", "/api/find-us")).toBe("shop");
            pass(HOUR);
        }
        expect(await ask("10.0.0.5", "/api/find-us", { "user-agent": "node" })).toBe("shop");
    });
});

describe("a partner with a key who reads what everybody may read", () => {
    it("is not shut out for a day for one odd word, after asking every hour for ten days", async () => {
        const { ask, pass } = shop(() => [200, PRODUCTS]);
        const partner = { ...TOOL, "x-api-key": "good-partner" };
        for (let hour = 0; hour < 240; hour++) {
            await ask(`198.51.100.${1 + (hour % 200)}`, "/api/products?item=1");
            expect(await ask("52.10.20.70", `/api/products?item=${hour}`, partner)).toBe("shop");
            pass(HOUR);
        }
        // One of its own customers typed that. The request itself may well be refused.
        await ask("52.10.20.70", `/api/products?item=${TRICKS[0]}`, partner);
        pass(20 * HOUR);
        expect(await ask("52.10.20.70", "/api/products?item=1", partner), "20 hours later").toBe("shop");
    });
});

describe("an app that goes on trying last year's password", () => {
    it("guesses nothing either where it says beside it what time it is", async () => {
        const says = async (req: IncomingMessage, res: ServerResponse) => {
            let sent = "";
            for await (const piece of req) {
                sent += String(piece);
            }
            res.writeHead(sent.includes("this-years") ? 200 : 401, JSON_TYPE).end("{}");
        };
        const made = await onNode((req, res) => void says(req, res));
        server = made.server;
        const signIn = (password: string, second: number) => made.ask("/login", { "user-agent": "ShopApp/4.2 (iPhone; iOS 18.1)", ...JSON_TYPE }, JSON.stringify({ login: "ana", password, sentAt: 1_766_500_000 + second }));
        for (let second = 0; second < 30; second++) {
            expect((await signIn("last-years", second)).status).toBe(401);
        }
        expect((await signIn("this-years", 30)).status, "once the right one is typed in").toBe(200);
    });
});

// ==== At what was changed for a shop's own part of a website.

describe("a list that is there for everybody", () => {
    const FOUR = [1, 2, 3, 4];
    /** How to reach a shop, a hall or an office, and when it is open. */
    const place = (id: number) => ({ name: `Hall ${id}`, street: `Calle Real ${id}`, city: "Oaxaca", phone: `+52 951 000 00${id}`, hours: { mon: "9-20", sun: null } });
    const PLACES = FOUR.map(place);
    const kept = (address: string, said: unknown) => lootIn(address, "application/json", JSON.stringify(said), "shop.acme-store.com", "", false);

    const THINGS: [string, string, unknown][] = [
        ["concerts, each in a hall", "/api/events", FOUR.map((id) => ({ id, title: `Concert ${id}`, date: "2026-12-28", venue: place(id) }))],
        ["jobs, each somewhere", "/api/jobs", FOUR.map((id) => ({ id, title: `Baker ${id}`, location: { street: `Calle Real ${id}`, city: "Oaxaca" } }))],
        ["what is for sale, and the shop that has it", "/api/products", { data: FOUR.map((id) => ({ id, title: `Gloves ${id}`, price: 12, pickup: { store: place(id) } })) }],
        ["flats, each of an agency", "/api/listings", FOUR.map((id) => ({ id, title: `Flat ${id}`, price: 900, agency: { name: `Agency ${id}`, phone: `+52 951 111 00${id}` } }))],
    ];

    it.each(THINGS)("tells how to reach a place, and nothing of people: %s", (_what, address, said) => {
        expect(kept(address, said)).toBeNull();
    });

    it.each<[string, unknown]>([
        ["after the filters of the page", { filters: [{ name: "city", values: ["Oaxaca"] }], stores: PLACES }],
        ["after the way there", { breadcrumbs: [{ title: "Home" }, { title: "Our shops" }], stores: PLACES }],
        ["by country", { countries: [{ code: "MX", stores: PLACES }] }],
        ["by city", [{ city: "Oaxaca", stores: PLACES }]],
    ])("is one of shops where it says so, whatever stands before it or around it: %s", (_where, said) => {
        expect(kept("/api/find-us", said)).toBeNull();
    });

    it.each(["/api/store/oaxaca", "/api/shop/pickup-points", "/api/store/finder", "/api/shop/es/oaxaca", "/api/pharmacy/on-duty", "/api/restaurant/oaxaca", "/api/dealer/oaxaca", "/api/shop/departments"])("is one of shops where each of them says when it is open: %s", (address) => {
        expect(kept(address, PLACES)).toBeNull();
    });

    it.each(["/api/shop/info", "/api/store/contact", "/api/store/12/details", "/api/restaurant/about"])("is one shop's own page, with a telephone for each thing: %s", (address) => {
        const phone = (last: number) => ({ phone: `+52 951 222 000${last}`, email: `desk${last}@acme-tools.example` });
        expect(kept(address, { name: "Acme", support: phone(1), sales: phone(2), press: phone(3) })).toBeNull();
    });

    it.each(THINGS)("goes to the website's own front server, which makes a new page of it after a week, and to a partner's calendar: %s", async (_what, address, said) => {
        const { ask } = shop(() => [200, said]);
        expect(await ask("52.10.20.60", address, { "user-agent": "node", accept: "*/*" })).toBe("shop");
        expect(await ask("203.0.113.8", address, TOOL)).toBe("shop");
    });

    it("is none where people stand in it: whoever works in a shop or lives somewhere is somebody", () => {
        const people = FOUR.map((id) => ({ id, name: `Ana ${id}`, email: `ana.${id}@mail${id}.net`, phone: `+34 600 000 10${id}` }));
        const lists: [string, unknown][] = [
            ["/api/x", { office: { name: "Madrid", people } }],
            ["/api/x", { branches: [{ name: "Madrid", phone: "+34 910 000 000", employees: people }] }],
            ["/api/x", people.map((one) => ({ ...one, office: place(one.id) }))],
            ["/api/x", FOUR.map((id) => ({ first_name: "Ana", last_name: `Ruiz ${id}`, location: { street: `Calle Real ${id}` } }))],
            ["/api/shop/klanten", people],
            ["/api/store/data", people],
        ];
        expect(lists.map(([address, said]) => kept(address, said))).toEqual(lists.map(() => "people"));
    });
});


describe("a place, and who is in it", () => {
    const FOUR = [1, 2, 3, 4];
    const PEOPLE = FOUR.map((id) => ({ id, name: `Ana ${id}`, email: `ana.${id}@mail${id}.net`, phone: `+34 600 000 10${id}` }));
    const PLACES = FOUR.map((id) => ({ id, name: `Hall ${id}`, street: `Calle Real ${id}`, city: "Oaxaca", phone: `+52 951 000 00${id}` }));
    const kept = (address: string, said: unknown) => lootIn(address, "application/json", JSON.stringify(said), "shop.acme-store.com", "", false);

    // ---- What was kept from a tool before places had more names, and opening hours counted at any address.

    it.each([
        "/api/clinics/12/waiting-list", "/api/hospitals/3/admissions", "/api/schools/7/families", "/api/colegios/7/familias", "/api/gyms/5/trials",
        "/api/garages/5/repairs", "/api/libraries/5/loans", "/api/lockers/5/parcels", "/api/warehouses/5/dispatches", "/api/centros/5/solicitudes",
    ])("does not say who is in the hands of a clinic, a school or a workshop: %s", (address) => {
        expect(kept(address, PEOPLE)).toBe("people");
    });

    it.each<[string, string, unknown]>([
        ["waits in a clinic, where a question is answered", "/graphql", { data: { clinic: { name: "Norte", waitingList: PEOPLE } } }],
        ["has a child in a school, where a question is answered", "/graphql", { data: { school: { name: "Norte", families: PEOPLE } } }],
        ["has a table in a restaurant that says when it is open", "/api/dashboard", [{ name: "La Olla", opening_hours: { mon: "13-23" }, reservations: PEOPLE }]],
        ["comes today, by hall", "/api/today", PEOPLE.map((one) => ({ name: `Hall ${one.id}`, hours: { mon: "9-20" }, bookings: [one] }))],
        ["works when", "/api/shifts", PEOPLE.map((one) => ({ ...one, hours: "9:00-17:00" }))],
        ["works when, by day", "/api/rota", { week: 52, rota: PEOPLE.map((one) => ({ ...one, hours: { mon: "9-17", tue: "9-17" } })) }],
        ["works when, in Spanish", "/api/turnos", FOUR.map((id) => ({ id, nombre: `Ana ${id}`, telefono: `+34 600 000 10${id}`, horario: "9:00-17:00" }))],
        ["complained, and whether that is still open", "/api/complaints", PEOPLE.map((one) => ({ ...one, text: "It came late", is_open: true }))],
    ])("does not say who %s", (_who, address, said) => {
        expect(kept(address, said)).toBe("people");
    });

    it("does not say so to a stranger's program either", async () => {
        const { ask } = shop(() => [200, PEOPLE]);
        expect(await ask("203.0.113.8", "/api/clinics/12/waiting-list", TOOL)).toBe("plugin");
    });

    // ---- What went through, at addresses that were known and at others.

    const LISTS: [string, string, unknown][] = [
        ["branches as API Platform lists them", "/api/branches", { "@context": "/api/contexts/Branch", "@id": "/api/branches", "@type": "Collection", totalItems: 4, member: PLACES.map((one) => ({ "@id": `/api/branches/${one.id}`, "@type": "Branch", ...one })) }],
        ["shops in a tree, below their city", "/api/stores", [{ name: "Oaxaca", children: PLACES }]],
        ["shops, for whoever has no account", "/api/guest/stores", PLACES],
        ["the shops of one of many who share a system", "/api/tenants/acme/locations", PLACES],
        ["concerts that have a name and no title", "/api/events", PLACES.map((location) => ({ name: `Concert ${location.id}`, start_time: "2026-12-28T20:00", location }))],
        ["classes", "/api/classes", PLACES.map((location) => ({ name: "Yoga", time: "18:00", teacher: "Ana", location }))],
        ["tours", "/api/tours", PLACES.map((location) => ({ name: "The old town", duration: "2 h", location }))],
        ["jobs that have a position and no title", "/api/jobs", PLACES.map((location) => ({ position: "Baker", location }))],
        ["what is in stock where", "/api/stock/sku-1", PLACES.map((location) => ({ in_stock: true, location }))],
        ["chargers", "/api/chargers", PLACES.map(({ name: _name, ...location }) => ({ kw: 50, location }))],
    ];

    it.each(LISTS)("is shown to everybody: %s", (_what, address, said) => {
        expect(kept(address, said)).toBeNull();
    });

    it.each(LISTS)("goes to the website's own front server, which makes a new page of it after a week: %s", async (_what, address, said) => {
        const { ask } = shop(() => [200, said]);
        expect(await ask("52.10.20.60", address, { "user-agent": "node", accept: "*/*" })).toBe("shop");
    });
});

describe("whose a telephone is, by what stands around it", () => {
    const FOUR = [1, 2, 3, 4];
    const PEOPLE = FOUR.map((id) => ({ id, name: `Ana ${id}`, email: `ana.${id}@mail${id}.net`, phone: `+34 600 000 10${id}` }));
    const kept = (address: string, said: unknown) => lootIn(address, "application/json", JSON.stringify(said), "shop.acme-store.com", "", false);
    const phone = (id: number) => `+34 910 000 00${id}`;

    // ---- Kept from a tool at f19f8f2, where a name was one of letters, among the first of an answer.

    /** What a page says that has many words before anything else. */
    const WORDS = Object.fromEntries(Array.from({ length: 60 }, (_, week) => [`week_${week}`, `Everything that came in week ${week} of the year`]));
    const LISTS: [string, string, unknown][] = [
        ["who ordered, in a page of Next.js that keeps its answers by their address", "/_next/data/b1/back-office.json", { pageProps: { fallback: { "/api/shop/orders": PEOPLE } } }],
        ["who works in an office, among answers that are called by their address", "/api/batch", { responses: { "/v1/office/employees": PEOPLE } }],
        ["who works in an office, under a name with a dot", "/api/export", { "office.people": PEOPLE }],
        ["who something is brought to, after many words", "/api/deliveries", { words: WORDS, deliveries: PEOPLE.map(({ id, ...location }) => ({ id, date: "2026-12-28", location })) }],
    ];

    it.each(LISTS)("does not say %s", (_who, address, said) => {
        expect(kept(address, said)).toBe("people");
    });

    it.each(LISTS)("does not say to a stranger's program %s", async (_who, address, said) => {
        const { ask } = shop(() => [200, said]);
        expect(await ask("203.0.113.8", address, TOOL)).toBe("plugin");
    });

    // ---- Shown to everybody at f19f8f2, because the address has a word for shops.

    const SHOPS: [string, string, unknown][] = [
        ["shops of a city, in Spain", "/api/tiendas/madrid", FOUR.map((id) => ({ nombre: `Norte ${id}`, telefono: phone(id), poblacion: "Madrid", provincia: "Madrid", cp: "28001" }))],
        ["shops of a city, in Mexico", "/api/sucursales/oaxaca", FOUR.map((id) => ({ nombre: `Norte ${id}`, telefono: phone(id), colonia: "Centro", municipio: "Oaxaca" }))],
        ["shops of a city, on a map in Spanish", "/api/tiendas/madrid", FOUR.map((id) => ({ nombre: `Norte ${id}`, telefono: phone(id), latitud: 40.4, longitud: -3.7 }))],
        ["offices of the world", "/api/offices/worldwide", FOUR.map((id) => ({ country: `Country ${id}`, city: `City ${id}`, phone: phone(id) }))],
        ["the departments of a shop", "/api/stores/12/departments", FOUR.map((id) => ({ name: `Department ${id}`, phone: phone(id) }))],
        ["whom to call at a shop, and for what", "/api/shop/contact-us", { sales: { phone: phone(1) }, returns: { phone: phone(2) }, press: { phone: phone(3) } }],
    ];

    it.each(SHOPS)("shows to everybody: %s", (_what, address, said) => {
        expect(kept(address, said)).toBeNull();
    });

    it.each(SHOPS)("gives to the website's own front server, which makes a new page of it after a week: %s", async (_what, address, said) => {
        const { ask } = shop(() => [200, said]);
        expect(await ask("52.10.20.60", address, { "user-agent": "node", accept: "*/*" })).toBe("shop");
    });
});

describe("a password in something that has a name of its own", () => {
    const FORM = { "content-type": "application/x-www-form-urlencoded" };
    const form = (fields: Record<string, string>) => new URLSearchParams(fields).toString();
    const parts = (fields: Record<string, string>) => `${Object.entries(fields).map(([name, value]) => `--bb\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`).join("")}--bb--\r\n`;
    /** Signs in with what a page or an app sends: the right password is "this-years". */
    async function signIn(type: Record<string, string>, body: (password: string, second: number) => string) {
        const says = async (req: IncomingMessage, res: ServerResponse) => {
            let sent = "";
            for await (const piece of req) {
                sent += String(piece);
            }
            res.writeHead(sent.includes("this-years") ? 200 : 401, JSON_TYPE).end("{}");
        };
        const made = await onNode((req, res) => void says(req, res));
        server = made.server;
        return async (password: string, second: number) => (await made.ask("/login", { "user-agent": "ShopApp/4.2 (iPhone; iOS 18.1)", ...type }, body(password, second))).status;
    }

    it.each<[string, Record<string, string>, (password: string) => string]>([
        ["login_attempt[password], as Rails names the fields of a LoginAttempt", FORM, (password) => form({ "login_attempt[email]": "ana@mail.net", "login_attempt[password]": password, commit: "Log in" })],
        ["the same in parts", { "content-type": "multipart/form-data; boundary=bb" }, (password) => parts({ "login_attempt[email]": "ana@mail.net", "login_attempt[password]": password, commit: "Log in" })],
        ["state.password, as a page names what it keeps in its state", FORM, (password) => form({ "state.email": "ana@mail.net", "state.password": password, remember: "on" })],
        ["loginAttempt: { password }", JSON_TYPE, (password) => JSON.stringify({ loginAttempt: { email: "ana@mail.net", password }, remember: true })],
        ["state: { password }", JSON_TYPE, (password) => JSON.stringify({ state: { email: "ana@mail.net", password }, remember: true })],
    ])("is told from the one that was tried before: %s", async (_what, type, body) => {
        const tries = await signIn(type, body);
        for (let number = 0; number < 10; number++) {
            await tries(`guess-${number}`, number);
        }
        expect(await tries("this-years", 10), "after ten guesses").toBe(401);
    });

    it.each<[string, Record<string, string>, (password: string, second: number) => string]>([
        ["user[ts]", FORM, (password, second) => form({ "user[email]": "ana@mail.net", "user[password]": password, "user[ts]": String(1_766_500_000 + second) })],
        ["login_attempt[sent_at]", FORM, (password, second) => form({ "login_attempt[email]": "ana@mail.net", "login_attempt[password]": password, "login_attempt[sent_at]": String(1_766_500_000 + second) })],
        ["meta: { device: { localTime } }", JSON_TYPE, (password, second) => JSON.stringify({ email: "ana@mail.net", password, meta: { device: { localTime: `18:0${second}` } } })],
        ["csrf: { token }", JSON_TYPE, (password, second) => JSON.stringify({ email: "ana@mail.net", password, csrf: { token: `t-${second}` } })],
        ["captcha[response]", FORM, (password, second) => form({ email: "ana@mail.net", password, "captcha[response]": `t-${second}` })],
    ])("is the same one at another time, however that is called: %s", async (_what, type, body) => {
        const tries = await signIn(type, body);
        for (let second = 0; second < 30; second++) {
            expect(await tries("last-years", second)).toBe(401);
        }
        expect(await tries("this-years", 30), "once the right one is typed in").toBe(200);
    });
});

describe("a search that says its words twice", () => {
    /** What somebody looks for on a website about programs. In a search it is refused, and counts for no more than that. */
    const WORDS = "sleep(5) in python";
    const FRONT = { "user-agent": "node", accept: "*/*" };
    const inFull = encodeURIComponent;
    const WAYS: [string, (words: string) => string][] = [
        ["as they were typed", (words) => `/api/search?q=${inFull(words)}&original=${inFull(words)}`],
        ["in the page that somebody is on", (words) => `/api/search?q=${inFull(words)}&from=${inFull(`/search?q=${inFull(words)}`)}`],
    ];

    it.each(WAYS)("closes the website to nobody else, where its own front server passes it on: %s", async (_what, search) => {
        const { ask, pass } = shop(() => [200, { hits: [] }]);
        expect(await ask("52.10.20.60", search(WORDS), FRONT)).toBe("plugin");
        for (const words of ["gloves", "a red scarf", "lamps"]) {
            pass(60_000);
            expect(await ask("52.10.20.60", search(words), FRONT), `somebody else looks for ${words}`).toBe("shop");
        }
    });

    it.each(WAYS)("is one search, however long somebody types on it: %s", async (_what, search) => {
        const { ask, pass } = shop(() => [200, { hits: [] }]);
        for (let letters = 3; letters <= WORDS.length; letters++) {
            await ask("198.51.100.7", search(WORDS.slice(0, letters)));
            pass(300);
        }
        expect(await ask("198.51.100.7", "/api/products")).toBe("shop");
    });

    it("is refused all the same where something in a small field shows what it shows", () => {
        for (const target of [`/list?q=${inFull(WORDS)}&id=${inFull(WORDS)}`, `/list?id=${inFull(WORDS)}&q=${inFull(WORDS)}`]) {
            expect(signsOf({ method: "GET", target, headers: new Headers({ "user-agent": "curl/8.7" }) }).some(isSure), target).toBe(true);
        }
    });
});

it("what is asked beside the website's answer says nothing where it fails, and never throws at whoever builds on it", async () => {
    const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fakeMaze(pack()).fetch, warn: () => { throw new Error("the log is out of order"); } });
    await plugin.matches("/");
    await settled();
    /** Something that cannot be read in any way, where a request or an address should be. */
    const broken = <T>() => new Proxy(() => undefined, { get: () => { throw new Error("nobody has thought of this"); }, apply: () => { throw new Error("nor of this"); } }) as T;
    const [request, context] = [broken<Request>(), {}];
    expect(await plugin.handle(request, context)).toBeNull();
    expect(await plugin.instead(request, context, 404)).toBeNull();
    expect(await plugin.answered(request, context, 404)).toBeUndefined();
    expect(await plugin.isHeld(request, context)).toBe(false);
    expect(await plugin.matches(broken<string>())).toBe(false);
    expect(await plugin.inside(broken<string>())).toBe(false);
    expect(plugin.lookAt(broken<MazeContext>())).toBeNull();
    expect(await plugin.robots("User-agent: *\nDisallow: /cart\n", broken())).toBe("User-agent: *\nDisallow: /cart\n");
    expect(await plugin.hasRobotsEntrances(broken())).toBe(false);
    expect(await plugin.tunnelsHtml(broken())).toBe("");
});
