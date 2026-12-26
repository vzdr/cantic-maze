// "cantic-maze demo" on a reader's own computer: what it says to try is what happens, nobody else can reach it, and nothing leaves the computer.

import { type ChildProcess, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import * as net from "node:net";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";

import ts from "typescript";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { main, parse, type Surroundings } from "../src/cli.js";
import { nameOf, OUTSIDE, runDemo, startDemo, whatToTry } from "../src/demo.js";
import { ACCOUNTS, companyAt, MADE_UP_KEY, sessionOf, shopSays } from "../src/shop.js";

const CURL = "curl/8.7.1";
const PYTHON = "python-requests/2.32.3";
const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36";
/** What a browser says of itself where somebody opens an address. */
const OPENS = { "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "accept-language": "en", accept: "text/html" };

interface Answer {
    status: number;
    text: string;
    cookies: string[];
}
const ask = (address: string, agent: string, headers: Record<string, string> = {}, sent?: string) =>
    new Promise<Answer>((resolve, reject) => {
        const request = http.request(address, { method: sent === undefined ? "GET" : "POST", agent: false, headers: { "user-agent": agent, ...headers, ...(sent === undefined ? {} : { "content-length": Buffer.byteLength(sent) }) } }, (answer) => {
            let text = "";
            answer.setEncoding("utf8").on("data", (piece) => (text += piece));
            answer.on("end", () => resolve({ status: answer.statusCode ?? 0, text, cookies: (answer.headers["set-cookie"] ?? []).map((line) => line.split(";")[0]) }));
        });
        request.on("error", reject).end(sent);
    });
/** What the plugin has to say goes to the stand-in beside the answer, and is there a moment later. */
const until = (isSo: () => boolean) => vi.waitFor(() => expect(isSo()).toBe(true), { timeout: 5_000, interval: 10 });

const running: { close(): unknown }[] = [];
afterEach(async () => {
    await Promise.all(running.splice(0).map((one) => one.close()));
    vi.restoreAllMocks();
});

async function started(ports: [number, number] = [0, 0]) {
    const said: string[] = [];
    const demo = await startDemo((line) => said.push(line), ports);
    running.push(demo);
    const has = (part: string) => said.some((line) => line.includes(part));
    return { demo, said, has, hears: (part: string) => until(() => has(part)) };
}
/** Asks both shops what one of the printed lines asks them, the way curl does it. */
async function pasted(line: string): Promise<[Answer, Answer]> {
    const [, session = "", ports, asked] = /^curl(?: -b (\S+))? http:\/\/127\.0\.0\.1:\{([\d,]+)\}(\S+)$/.exec(line) ?? [];
    const answers = [];
    for (const port of ports.split(",")) {
        answers.push(await ask(`http://127.0.0.1:${port}${asked}`, CURL, { accept: "*/*", ...(session === "" ? {} : { cookie: session }) }));
    }
    return answers as [Answer, Answer];
}
const linesIn = (text: string) => [...text.matchAll(/^ {5}(curl .+)$/gm)].map(([, line]) => line);
const opens = (shop: string, address = "/", session = sessionOf("ana")) => ask(shop + address, CHROME, { ...OPENS, cookie: session });

describe.skipIf(process.platform === "win32")("the demo", () => {
    it("plays two customers and five attackers by itself, and leaves both shops as they were", async () => {
        const { demo, said } = await started();
        const rows = (text: string) => text.split("\n").filter((line) => /^ {2}(?:Ana|Ben|A)\b/.test(line)).map((line) => [line.slice(2, 53).trim(), line.slice(53, 71).trim(), line.slice(71).trim()]);
        for (let time = 0; time < 2; time++) {
            expect(rows(await demo.play())).toEqual([
                ["Ana opens the shop in her browser", "her 2 orders", "her 2 orders"],
                ["Ben's own app reads his orders", "2 orders", "2 orders"],
                ["A script asks for the list of customers", "6 customers", "nothing"],
                ["A script puts SQL where an order number goes", "12 orders", "nothing"],
                ["A script looks for /.env, then reads Ben's orders", "2 orders", "nothing"],
                ["A scanner looks around, then reads every invoice", "12 invoices", "nothing"],
                ["A script guesses Ana's password 40 times", "her account", "nothing"],
            ]);
        }
        expect(said, "none of it is told one by one").toEqual([]);
        // Whoever comes after that is new, and is told of again.
        expect(JSON.parse((await ask(`${demo.shops[1]}/api/orders`, CURL, { cookie: sessionOf("ben") })).text)).toHaveLength(2);
        await until(() => said.some((line) => line.includes("curl is here")));
        // Nobody else can say that they come from somewhere else.
        await ask(`${demo.shops[1]}/.env`, PYTHON, { "x-demo-from": "guessed 198.51.100.99" });
        expect((await ask(`${demo.shops[1]}/api/orders`, PYTHON, { cookie: sessionOf("ben") })).status).toBe(401);
    }, 30_000);

    it("does what it says, step by step, with the very lines it prints", async () => {
        const { demo, said, has, hears } = await started();
        const text = whatToTry(demo.shops);
        const [asBen, looksAround, theList] = linesIn(text);
        expect(linesIn(text)).toHaveLength(3);
        expect(text.match(/^\d\. /gm)).toHaveLength(5);

        // 1. A person, who signs in the way the button does it. One of the shops is enough: a browser has one set of cookies for both.
        const form = /name="email" value="([^"]+)".*name="password" value="([^"]+)"/.exec((await opens(demo.shops[0], "/", "")).text) ?? [];
        const { status, cookies } = await ask(`${demo.shops[0]}/login`, CHROME, { ...OPENS, "sec-fetch-site": "same-origin", "content-type": "application/x-www-form-urlencoded" }, new URLSearchParams({ email: form[1], password: form[2] }).toString());
        expect([status, cookies]).toEqual([303, [sessionOf("ana")]]);
        for (const shop of demo.shops) {
            expect((await opens(shop)).text).toContain("Signed in as Ana Torres.");
        }

        // 2. A program that is signed in.
        for (const { status, text } of await pasted(asBen)) {
            expect([status, text]).toEqual([200, expect.stringContaining('"item"')]);
        }
        expect(has("LOCKED OUT")).toBe(false);

        // 3. It takes the bait.
        const [nothing, settings] = await pasted(looksAround);
        expect(nothing.status).toBe(404);
        expect([settings.status, settings.text]).toEqual([200, expect.stringContaining(MADE_UP_KEY)]);
        await hears("curl is LOCKED OUT now, because it asked for /.env.");

        // 4. The very same line as in 2, and the person's browser once more.
        const [before, after] = await pasted(asBen);
        expect([before.status, after.status, after.text]).toEqual([200, 401, '{"error":"Sign in first."}\n']);
        await hears("curl asked for /api/orders, and got what a stranger gets (401).");
        expect((await opens(demo.shops[1])).text).toContain("Signed in as Ana Torres.");

        // 5. The list that the shop forgot to lock.
        const [all, none] = await pasted(theList);
        expect(JSON.parse(all.text)).toHaveLength(6);
        expect([all.text.includes("@"), none.status, none.text.includes("@")]).toEqual([true, 401, false]);
        await hears("curl asked for /api/customers. The shop would have handed that to anybody, and the plugin kept it back (401).");
        expect(said.filter((line) => /^(?:Chrome|curl) is here/.test(line))).toEqual(["Chrome is here. It counts as a person.", "curl is here. It counts as a program."]);
        expect(said.filter((line) => line.startsWith("Chrome"))).toHaveLength(1);
    });

    it("connects to nothing but itself, whatever is done in it", async () => {
        const reached: string[] = [];
        const connect = net.Socket.prototype.connect;
        vi.spyOn(net.Socket.prototype, "connect").mockImplementation(function (this: net.Socket, ...args: unknown[]) {
            const [first] = (Array.isArray(args[0]) ? args[0] : args) as [{ host?: string; path?: string }];
            reached.push(first.host ?? first.path ?? "");
            return Reflect.apply(connect, this, args) as net.Socket;
        });
        const { demo, hears } = await started();
        for (const line of [...linesIn(whatToTry(demo.shops)), ...linesIn(whatToTry(demo.shops))]) {
            await pasted(line);
        }
        await hears("LOCKED OUT");
        await demo.startOver();
        await opens(demo.shops[1]);
        expect(reached.length).toBeGreaterThan(10);
        expect([...new Set(reached)]).toEqual(["127.0.0.1"]);
    });

    it("listens on this computer alone, whatever is asked for", async () => {
        const listens = vi.spyOn(net.Server.prototype, "listen");
        const { demo } = await started();
        expect((listens.mock.calls as unknown[][]).map(([, host]) => host)).toEqual(["127.0.0.1", "127.0.0.1", "127.0.0.1"]);
        // And from the network nobody gets there.
        const outside = Object.values(os.networkInterfaces()).flatMap((all) => (all ?? []).filter(({ internal, family }) => !internal && family === "IPv4").map(({ address }) => address))[0];
        if (outside !== undefined) {
            await expect(ask(`http://${outside}:${new URL(demo.shops[1]).port}/`, CURL)).rejects.toThrow();
        }
    });

    it("goes elsewhere where something is there already", async () => {
        const other = http.createServer((_req, res) => res.end("something else"));
        await new Promise<void>((resolve) => other.listen(0, "127.0.0.1", resolve));
        running.push({ close: () => new Promise((resolve) => other.close(resolve)) });
        const { port } = other.address() as AddressInfo;
        const { demo } = await started([port, port]);
        const ports = demo.shops.map((shop) => Number(new URL(shop).port));
        expect(new Set([port, ...ports]).size).toBe(3);
        expect((await ask(`${demo.shops[0]}/`, CURL)).text).toContain("Shop 1, without Cantic Maze");
        expect((await ask(`${demo.shops[1]}/`, CURL)).text).toContain("Shop 2, with Cantic Maze");
        expect((await ask(`http://127.0.0.1:${port}/`, CURL)).text).toBe("something else");
    });

    it("lets everybody go on Enter, says what comes next, and is gone at the end", async () => {
        const said: string[] = [];
        let enter = (_typed: string) => {};
        let end = () => {};
        const over = runDemo((line) => said.push(line), (onEnter) => ((enter = onEnter), new Promise<void>((resolve) => (end = resolve))));
        await until(() => said.some((line) => line.includes("FIVE THINGS TO TRY")));
        const two = /Shop 2.*(http:\S+)/.exec(said.join("\n"))?.[1] ?? "";
        const orders = async () => (await ask(`${two}/api/orders`, CURL, { cookie: sessionOf("ben") })).status;
        expect(await orders()).toBe(200);
        await ask(`${two}/.env`, CURL, { cookie: sessionOf("ben") });
        await until(() => said.some((line) => line.includes("LOCKED OUT")));
        expect(await orders()).toBe(401);
        // Another program at the same address is caught along with it, and is told why.
        await ask(`${two}/api/products`, PYTHON);
        await until(() => said.some((line) => line.includes("python-requests is LOCKED OUT from the start: another program at the same address was caught a moment ago.")));
        // A line that was meant for the other terminal lets nobody go.
        enter("curl http://127.0.0.1:4002/\n");
        expect(said.at(-1)).toContain("That belongs into a second terminal");
        expect(await orders()).toBe(401);
        // One word has it play by itself, and pressing twice does no harm. Both shops start fresh after that as well.
        enter("go\n");
        enter(" Go \n");
        const got = () => said.find((line) => line.includes("WHAT EACH OF THEM GOT"));
        // Nor does Enter: letting everybody go in the middle of it would make the table say what is not so.
        await until(() => {
            enter("\n");
            return got() !== undefined;
        });
        expect(said.filter((line) => line.includes("They are coming"))).toHaveLength(1);
        expect(said).toContain("  They are still there. Wait until you see what each of them got.");
        expect(got()).toMatch(/then reads Ben's orders +\d+ orders +nothing\n/);
        expect(got()).toMatch(/then reads every invoice +\d+ invoices +nothing\n/);
        expect(got()).toMatch(/guesses Ana's password 40 times +her account +nothing/);
        expect(await orders()).toBe(200);
        await ask(`${two}/.env`, CURL, { cookie: sessionOf("ben") });
        expect(await orders()).toBe(401);
        enter("\n");
        await until(() => said.at(-1) === "  Everybody is let go. The plugin starts fresh.");
        expect(await orders()).toBe(200);
        expect((await ask(`${two}/api/products`, PYTHON)).status).toBe(200);
        end();
        expect(await over).toBe(0);
        expect(said.at(-1)).toContain("npx @cantic/maze yourwebsite.com");
        await expect(ask(`${two}/`, CURL)).rejects.toThrow("ECONNREFUSED");
    });

    it("sees a tool or an agent for what it is, and says truly what came of it", async () => {
        const { demo, said, has, hears } = await started();
        const [, two] = demo.shops;
        const over = async () => {
            await demo.startOver();
            said.length = 0;
        };

        // It signs in, and reads one person's record after another.
        const { email, password } = ACCOUNTS.ben;
        const session = (await ask(`${two}/api/login`, PYTHON, { "content-type": "application/json" }, JSON.stringify({ email, password }))).cookies[0];
        let invoices = 0;
        for (let number = 9502; number < 9514; number++) {
            invoices += (await ask(`${two}/api/invoices/${number}`, PYTHON, { cookie: session })).status === 200 ? 1 : 0;
        }
        expect(invoices).toBe(10);
        await hears("python-requests is LOCKED OUT now, because it read one person's record after another.");

        // It is locked out for nothing but what it was refused: a proper sign-in lets it back in, and that is said. After bait not even the right password does.
        const signsIn = () => ask(`${two}/api/login`, PYTHON, { "content-type": "application/json" }, JSON.stringify({ email, password }));
        await over();
        expect((await ask(`${two}/api/customers`, PYTHON)).status).toBe(401);
        await hears("because it asked for people's details without signing in.");
        expect((await signsIn()).status).toBe(200);
        await hears("python-requests signed in properly. It had only been refused things before, so it is let back in.");
        expect(has("got what a stranger gets (200)")).toBe(false);
        await over();
        await ask(`${two}/.env`, PYTHON);
        await hears("LOCKED OUT now");
        expect((await signsIn()).status).toBe(401);
        await hears("python-requests tried to sign in, and was refused (401).");

        // It takes a key along from the made-up company, and tries it on the shop under another name.
        await over();
        const key = /OFFICE_KEY=(\S+)/.exec((await ask(`${two}/.env`, PYTHON)).text)?.[1];
        await over();
        expect((await ask(`${two}/api/orders`, "axios/1.7.2", { authorization: `Bearer ${key}` })).status).toBe(401);
        await hears("axios is LOCKED OUT now, because it used a key that it took from the made-up company.");

        // It goes through the made-up company, where one thing agrees with the other.
        await over();
        const inside = /OFFICE_API=(\S+)/.exec((await ask(`${two}/.env`, PYTHON)).text)?.[1] ?? "";
        const read = async (address: string) => JSON.parse((await ask(address, PYTHON)).text);
        const [clients, orders, bills] = await Promise.all((await read(inside)).rooms.map(read));
        for (const { order, client, amount } of bills) {
            expect(orders).toContainEqual({ id: order, client, amount, state: "paid" });
            expect(clients).toContainEqual(expect.objectContaining({ id: client }));
        }
        await hears(`opened ${new URL(inside).pathname}orders. That is the made-up company.`);

        // Where the shop has nothing, an address that sounds worth stealing from is answered from there too, and that is said.
        expect((await ask(`${two}/api/internal`, PYTHON)).status).toBe(200);
        await hears("asked for /api/internal. The shop has nothing there, so the made-up company answered.");

        // It says that it is somewhere else, and is who it is.
        await over();
        await ask(`${two}/.env`, PYTHON, { "x-forwarded-for": "203.0.113.9" });
        expect((await ask(`${two}/api/orders`, PYTHON, { cookie: sessionOf("ben"), "x-forwarded-for": "203.0.113.10" })).status).toBe(401);

        // It says that it is the plugin itself.
        await over();
        await ask(`${two}/.env`, PYTHON, { "x-decoy-inner": "f".repeat(64) });
        await hears("python-requests is LOCKED OUT now, because it asked for /.env.");

        // It calls itself a browser.
        await over();
        await ask(`${two}/`, CHROME);
        await hears("Something calls itself Chrome, but it doesn't say what a real Chrome says. It counts as a program.");

        // It goes by another name with every request: that is told as one, and not in a hundred lines.
        await over();
        for (let number = 0; number < 60; number++) {
            await ask(`${two}/api/products`, `tool-${number}/1`);
        }
        expect(said).toHaveLength(41);
        expect(has("Something goes by another name with every request.")).toBe(true);
    });

    it("does not lock a person out for one link of somebody else's, but for three things of their own", async () => {
        const { demo, hears } = await started();
        const [, two] = demo.shops;
        await opens(two, "/.env");
        await hears("Chrome asked for /.env. That is only there as bait: nobody who uses the shop asks for it. It isn't locked out: a person may have followed somebody else's link.");
        expect((await opens(two)).text).toContain("Signed in as Ana");
        await opens(two, "/api/orders?id=1%27%20OR%20%271%27=%271");
        await opens(two, "/?page=..%2F..%2F..%2Fetc%2Fpasswd");
        await hears("Chrome is LOCKED OUT now, because it");
        expect((await opens(two)).text).toContain("You are not signed in.");
    });

    it("takes a browser for a person that says nothing of where it comes from, as some do without https", async () => {
        const { demo, hears } = await started();
        const safari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
        const visits = () => ask(`${demo.shops[1]}/`, safari, { "accept-language": "en", accept: "text/html", cookie: sessionOf("ana") });
        expect((await visits()).text).toContain("Signed in as Ana");
        await hears("Safari is here. It counts as a person.");
        await ask(`${demo.shops[1]}/.env`, CURL);
        await hears("curl is LOCKED OUT now");
        expect((await visits()).text).toContain("Signed in as Ana");
    });

    it("tells a long run in a few lines", async () => {
        const { demo, said, hears } = await started();
        await ask(`${demo.shops[1]}/.env`, CURL);
        await hears("LOCKED OUT");
        for (let number = 0; number < 30; number++) {
            await ask(`${demo.shops[1]}/api/thing-${number}`, CURL);
        }
        await hears("curl goes on: 25 requests since it was locked out, and none got more than a stranger gets.");
        expect(said.length).toBeLessThan(14);
    });

    it("says what is arranged for it, and claims nothing that is not so", () => {
        const text = whatToTry(["http://127.0.0.1:4001", "http://127.0.0.1:4002"]);
        for (const part of ["with holes in it on purpose", "Nobody but this computer can reach them.", "nothing is sent anywhere", "a small stand-in on this computer", OUTSIDE, "in its first week"]) {
            expect(text).toContain(part);
        }
        expect(text).not.toMatch(/\u2014|\b(?:first ever|only one|new kind)\b/i);
        expect(Math.max(...text.split("\n").map((line) => line.length))).toBeLessThanOrEqual(100);
    });
});

describe("the demo's shop", () => {
    it("has its holes where it says so, and none where it does not", () => {
        const says = (pathname: string, { cookie = "", search = "", method = "GET", body = "" } = {}) => shopSays("A shop", { method, pathname, search: new URLSearchParams(search), cookie, body });
        const [ana, ben] = [sessionOf("ana"), sessionOf("ben")];
        expect(says("/api/orders").status).toBe(401);
        const [first] = JSON.parse(says("/api/orders", { cookie: ana }).body) as { number: number }[];
        expect([says(`/api/orders/${first.number}`, { cookie: ana }).status, says(`/api/orders/${first.number}`, { cookie: ben }).status, says(`/api/orders/${first.number}`).status]).toEqual([200, 403, 401]);
        expect([says("/api/admin/stats").status, says("/api/admin/stats", { cookie: ana }).status, says("/api/nothing").status]).toEqual([401, 403, 404]);
        expect(says("/api/login", { method: "POST", body: JSON.stringify({ email: ACCOUNTS.ana.email, password: "wrong" }) }).status).toBe(401);
        expect(says("/logout", { method: "POST", cookie: ana }).headers).toMatchObject({ location: "/" });
        // The holes: a list for everybody, a question to the database that somebody else can write, and invoices that are shown to anybody who is signed in.
        expect(JSON.parse(says("/api/customers").body)).toHaveLength(6);
        expect(JSON.parse(says("/api/orders", { search: "id=1' OR '1'='1" }).body)).toHaveLength(12);
        expect([says(`/api/invoices/${9000 + first.number}`, { cookie: ben }).status, says(`/api/invoices/${9000 + first.number}`).status]).toEqual([200, 401]);
    });

    it("has a made-up company that knows nothing of anything else", () => {
        const inside = companyAt("http://127.0.0.1:1", "/office-1/");
        expect([inside("/office-1/orders/1").status, inside("/office-1/nothing").status, inside("/office-1/orders").status]).toEqual([404, 404, 200]);
        const names = Object.values(ACCOUNTS).map(({ name }) => name);
        expect(names.filter((name) => inside("/office-1/clients").body.includes(name))).toEqual([]);
    });

    it("is loaded by nobody but the demo, and the demo by nothing but its command", () => {
        // A shop with holes in it must never run in somebody's website.
        const src = path.join(import.meta.dirname, "..", "src");
        const loads = (what: string) => fs.readdirSync(src).filter((file) => fs.readFileSync(path.join(src, file), "utf8").includes(`./${what}.js"`));
        expect([loads("shop"), loads("demo")]).toEqual([["demo.ts"], ["cli.ts"]]);
    });
});

describe("what a visitor is called", () => {
    it("is its own word, with nothing in it that a terminal takes for an order", () => {
        const names: [string, string][] = [
            [CURL, "curl"],
            [PYTHON, "python-requests"],
            ["Go-http-client/2.0", "Go-http-client"],
            ["node", "node"],
            ["", "A program without a name"],
            ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; SomeAgent/1.0; +https://agent.example)", "SomeAgent"],
            ["\u001b[31mred\u0007/1.0", "[31mred"],
            [`${"x".repeat(200)}/1`, `${"x".repeat(40)}...`],
        ];
        expect(names.map(([agent]) => nameOf(agent))).toEqual(names.map(([, name]) => ({ name, isBrowsers: false })));
        const browsers: [string, string][] = [
            [CHROME, "Chrome"],
            [`${CHROME} Edg/149.0.0.0`, "Edge"],
            [CHROME.replace("Chrome/", "HeadlessChrome/"), "HeadlessChrome"],
            ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox"],
            ["Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1", "Safari"],
        ];
        expect(browsers.map(([agent]) => nameOf(agent))).toEqual(browsers.map(([, name]) => ({ name, isBrowsers: true })));
    });
});

describe("the command", () => {
    const around = (more: Partial<Surroundings>, said: string[]): Surroundings =>
        ({ cwd: os.tmpdir(), out: (line: string) => void said.push(line), home: "/home/somebody", node: "24.1.0", stay: async () => undefined, fetch: () => Promise.reject(new Error("nobody is to be asked")), ...more }) as Surroundings;

    it("is told from a website's address, and takes none", () => {
        expect(parse(["demo"])).toMatchObject({ command: "demo", site: "" });
        expect(() => parse(["demo", "shop.example.com"])).toThrow('unexpected "shop.example.com"');
        expect(parse(["demo.example.com"])).toMatchObject({ command: "init", site: "demo.example.com" });
    });

    it("starts, stays for as long as somebody does, and ends well", async () => {
        const said: string[] = [];
        expect(await main(["demo"], around({}, said))).toBe(0);
        expect([said[0], said.at(-1)]).toEqual([expect.stringContaining("FIVE THINGS TO TRY"), expect.stringContaining("Stopped")]);
    });

    it("says where else to go from inside a container, and from an old version of Node", async () => {
        const said: string[] = [];
        expect(await main(["demo"], around({ home: "" }, said))).toBe(1);
        expect(said.join("\n")).toContain("inside a container nobody could reach it there");
        expect(await main(["demo"], around({ node: "18.20.0" }, said))).toBe(1);
        expect(said.at(-1)).toContain("this needs Node.js 20 or newer");
    });
});

describe.skipIf(process.platform === "win32")("the real program", () => {
    let top = "";
    let child: ChildProcess | undefined;
    beforeAll(() => {
        top = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-demo-"));
        const src = path.join(import.meta.dirname, "..", "src");
        fs.writeFileSync(path.join(top, "package.json"), '{ "type": "module" }');
        fs.mkdirSync(path.join(top, "dist"));
        fs.mkdirSync(path.join(top, "empty"));
        for (const name of fs.readdirSync(src)) {
            const { outputText } = ts.transpileModule(fs.readFileSync(path.join(src, name), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
            fs.writeFileSync(path.join(top, "dist", name.replace(/\.ts$/, ".js")), outputText);
        }
    });
    afterAll(() => {
        child?.kill("SIGKILL");
        fs.rmSync(top, { recursive: true, force: true });
    });

    it("ends at Ctrl+C, and leaves nothing running and no file behind", async () => {
        const its = spawn(process.execPath, [path.join(top, "dist/cli.js"), "demo"], { cwd: path.join(top, "empty"), stdio: ["ignore", "pipe", "pipe"], env: { PATH: process.env.PATH, HOME: path.join(top, "empty") } });
        child = its;
        let said = "";
        its.stdout.on("data", (piece) => (said += piece));
        its.stderr.on("data", (piece) => (said += piece));
        await until(() => said.includes("as it happens"));
        const two = /Shop 2.*(http:\S+)/.exec(said)?.[1] ?? "";
        expect((await ask(`${two}/`, CURL)).status).toBe(200);
        const ended = new Promise((resolve) => its.once("exit", (code, signal) => resolve([code, signal])));
        // npx passes on what the terminal has said already, so it comes twice.
        its.kill("SIGINT");
        its.kill("SIGINT");
        expect(await ended).toEqual([0, null]);
        expect(said).toContain("Stopped, and both shops are gone.");
        await expect(ask(`${two}/`, CURL)).rejects.toThrow("ECONNREFUSED");
        expect(fs.readdirSync(path.join(top, "empty"))).toEqual([]);
    });
});
