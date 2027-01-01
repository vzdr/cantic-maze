// The installer, and a website with the plugin in front, as somebody starts them: the plugin's files, in a folder that has a space in its name, run by Node itself.

import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { createServer, get, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";

import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { isStarted } from "../src/cli.js";
import { VERSION } from "../src/core.js";
import { asWritten, ignores, inBytes } from "../src/folders.js";
import { pack, SITE_KEY } from "./helpers.js";

let top = "";
let shop = "";
const SRC = path.join(import.meta.dirname, "..", "src");
const SERVER = 'const express = require("express");\nconst app = express();\napp.listen(3000);\n';

beforeAll(() => {
    top = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-started-"));
    shop = path.join(top, "my shop é");
    const own = path.join(shop, "node_modules/@cantic/maze");
    // By import and by require, as in the package.
    for (const [folder, module] of [["dist", ts.ModuleKind.ESNext], ["dist/cjs", ts.ModuleKind.CommonJS]] as const) {
        fs.mkdirSync(path.join(own, folder), { recursive: true });
        for (const name of fs.readdirSync(SRC)) {
            const { outputText } = ts.transpileModule(fs.readFileSync(path.join(SRC, name), "utf8"), { compilerOptions: { module, target: ts.ScriptTarget.ES2022 } });
            fs.writeFileSync(path.join(own, folder, name.replace(/\.ts$/, ".js")), outputText);
        }
    }
    fs.writeFileSync(path.join(own, "dist/cjs/package.json"), JSON.stringify({ type: "commonjs" }));
    fs.writeFileSync(path.join(own, "package.json"), JSON.stringify({ type: "module", version: VERSION, exports: (JSON.parse(fs.readFileSync(path.join(SRC, "../package.json"), "utf8")) as { exports: unknown }).exports }));
    // As npm links it: it is run by another name than its own.
    fs.mkdirSync(path.join(shop, "node_modules/.bin"));
    fs.symlinkSync("../@cantic/maze/dist/cli.js", path.join(shop, "node_modules/.bin/cantic-maze"));
    fs.writeFileSync(path.join(shop, "package.json"), JSON.stringify({ dependencies: { express: "5", "@cantic/maze": VERSION } }));
    fs.writeFileSync(path.join(shop, "server.js"), SERVER);
});
afterAll(() => fs.rmSync(top, { recursive: true, force: true }));

/** Nothing it does here is to reach anybody: there is no service, and no home of this person's. */
const run = (...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ["node_modules/.bin/cantic-maze", ...args], { cwd: shop, encoding: "utf8", env: { PATH: process.env.PATH, HOME: path.join(top, "home"), CI: "1" }, timeout: 20_000 });
    return { status, stdout, stderr };
};

describe("the installer, started in a folder with a space in its name", () => {
    it("runs, whatever it is asked for", () => {
        expect(run("--version")).toEqual({ status: 0, stdout: `${VERSION}\n`, stderr: "" });
        expect(run("check")).toMatchObject({ status: 1, stderr: "", stdout: expect.stringContaining("No site key was found in this folder.") });
        expect(run("open")).toMatchObject({ status: 1, stderr: "", stdout: expect.stringContaining("was not made on this computer") });
        expect(run("shop.acme-store.com", "--dry-run")).toMatchObject({ status: 0, stderr: "", stdout: expect.stringContaining("app.use(mazeNode());") });
    });

    it("puts the plugin in and takes it out again", () => {
        // Nobody answers there: everything else is done by then.
        const done = run("--key", "cd_0123456789abcdef", "--endpoint", "http://127.0.0.1:9", "--no-install");
        expect(done).toMatchObject({ status: 0, stderr: "" });
        expect(done.stdout).toContain("Added the plugin to server.js.");
        expect(fs.readFileSync(path.join(shop, "server.js"), "utf8")).toContain("app.use(mazeNode());");
        expect(run("remove", "--no-install")).toMatchObject({ status: 0, stderr: "", stdout: expect.stringContaining("Taken out of this folder:") });
        expect(fs.readFileSync(path.join(shop, "server.js"), "utf8")).toBe(SERVER);
        expect(fs.existsSync(path.join(shop, ".env"))).toBe(false);
    });

    it("is not started by a file that only loads it", () => {
        expect(isStarted(path.join(shop, "server.js"), import.meta.url)).toBe(false);
        expect([isStarted(undefined, import.meta.url), isStarted("", import.meta.url), isStarted("/no/such/file", import.meta.url)]).toEqual([false, false, false]);
        expect(isStarted(import.meta.filename, import.meta.url)).toBe(true);
    });
});

describe("a website that is started with the plugin in front", () => {
    /** It asks itself for some of its addresses, says what came of that, and stops. */
    const SITE = `
process.on("uncaughtException", (error, origin) => console.log(origin, error.message));
const ask = (path) => new Promise((resolve) => http.get({ port: server.address().port, path, agent: false, timeout: 500, headers: { "user-agent": "curl/8.7.1" } }, (res) => res.setEncoding("utf8").on("data", (text) => resolve(path + " " + res.statusCode + " " + text))).on("timeout", () => resolve(path + " never answered")));
const server = http.createServer((req, res) => {
    if (req.url === "/throws") {
        throw new Error("a mistake of the website's own");
    }
    res.end("its own");
});
server.listen(0, "127.0.0.1", async () => {
    await ask("/");
    await new Promise((resolve) => setTimeout(resolve, 300));
    for (const path of ["/", "/.env", "/throws"]) {
        console.log(await ask(path));
    }
    process.exit();
});
`;
    let service: Server;
    beforeAll(async () => {
        service = createServer((req, res) => {
            const [list, said] = [pack(), { pass: false, status: 200, headers: [["content-type", "text/plain"]], bodyBase64: btoa("SECRET=fake_123") }];
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(req.url === "/v1/pack" ? list : said));
        });
        await new Promise<void>((resolve) => service.listen(0, "127.0.0.1", resolve));
        fs.writeFileSync(path.join(shop, "site.mjs"), `import http from "node:http";\n${SITE}`);
        fs.writeFileSync(path.join(shop, "site.cjs"), `const http = require("node:http");\n${SITE}`);
        // Where a host lets nobody say how Node is started: a line in the website's own code, before all else in it or after.
        fs.writeFileSync(path.join(shop, "inside.mjs"), `import "@cantic/maze/start";\nimport http from "node:http";\n${SITE}`);
        fs.writeFileSync(path.join(shop, "inside.cjs"), `const http = require("node:http");\n${SITE}\nrequire("@cantic/maze/start");\n`);
    });
    afterAll(() => service.close());

    const start = (args: string[], key = SITE_KEY) =>
        new Promise<string[]>((resolve) => {
            const child = spawn(process.execPath, args, { cwd: shop, env: { PATH: process.env.PATH, CANTIC_ENDPOINT: `http://127.0.0.1:${(service.address() as AddressInfo).port}`, CANTIC_SITE_KEY: key }, timeout: 20_000 });
            let said = "";
            [child.stdout, child.stderr].forEach((stream) => stream.on("data", (text: Buffer) => (said += text.toString())));
            child.on("close", () => resolve(said.trim().split("\n")));
        });
    const THROWN = ["uncaughtException a mistake of the website's own", "/throws never answered"];
    const ALONE = ["/ 200 its own", "/.env 200 its own", ...THROWN];

    it("has it there before anything of its own, by import and by require, and what it throws itself is said as ever", async () => {
        const guarded = ["/ 200 its own", "/.env 200 SECRET=fake_123", ...THROWN];
        const byImport = ["--import", "@cantic/maze/start"];
        const byRequire = ["--require", "@cantic/maze/start"];
        const ways: [args: string[], answers: string[]][] = [[["site.mjs"], ALONE], [[...byImport, "site.mjs"], guarded], [[...byImport, "site.cjs"], guarded], [[...byRequire, "site.cjs"], guarded], [[...byImport, ...byRequire, "site.mjs"], guarded], [["inside.mjs"], guarded], [["inside.cjs"], guarded]];
        await Promise.all(ways.map(async ([args, answers]) => expect(await start(args), args.join(" ")).toEqual(answers)));
    }, 30_000);

    it("starts and answers as ever without a key, and where the plugin cannot be loaded", async () => {
        expect(await start(["--import", "@cantic/maze/start", "site.mjs"], "")).toEqual(["Cantic Maze does nothing here: CANTIC_SITE_KEY is not set where this website runs.", ...ALONE]);
        const part = path.join(shop, "node_modules/@cantic/maze/dist/node.js");
        const whole = fs.readFileSync(part);
        try {
            fs.writeFileSync(part, "this is no code\n");
            const [said, ...answers] = await start(["--import", "@cantic/maze/start", "site.mjs"]);
            expect(said).toMatch(/^Cantic Maze cannot be loaded, and this website runs without it: SyntaxError: /);
            expect(answers).toEqual(ALONE);
        } finally {
            fs.writeFileSync(part, whole);
        }
    }, 30_000);
});

describe("a website that was started by hand, and nobody keeps its log any more", () => {
    /** It says nothing after its start. What is to be said in its log comes from the lines given here. */
    const quiet = async (name: string, lines: string, env: NodeJS.ProcessEnv = {}, how: string[] = []) => {
        const file = `quiet-${name}.mjs`;
        fs.writeFileSync(path.join(shop, file), `import http from "node:http";\n${lines}\nconst server = http.createServer((_req, res) => res.end("its own")).listen(0, "127.0.0.1", () => console.log("at " + server.address().port));\n`);
        const child = spawn(process.execPath, [...how, file], { cwd: shop, env: { PATH: process.env.PATH, ...env }, timeout: 20_000 });
        const port = await new Promise<number>((resolve) => child.stdout.on("data", (text: Buffer) => /at (\d+)/.test(text.toString()) && resolve(Number(/at (\d+)/.exec(text.toString())?.[1]))));
        // The terminal is closed that it was started in.
        [child.stdout, child.stderr].forEach((stream) => stream.destroy());
        const ask = (address: string) =>
            new Promise<string>((resolve) => {
                get({ port, host: "127.0.0.1", path: address, agent: false, headers: { "user-agent": "curl/8.7.1" } }, (res) => {
                    let text = "";
                    res.on("data", (part: Buffer) => (text += part.toString())).on("end", () => resolve(text));
                }).on("error", (error: NodeJS.ErrnoException) => resolve(error.code ?? error.message));
            });
        return { child, ask };
    };
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    it("stays up, however much the plugin has to say there", async () => {
        const said: string[] = [];
        const service = createServer((req, res) => {
            said.push(req.url ?? "");
            res.setHeader("content-type", "application/json").end(JSON.stringify(req.url === "/v1/pack" ? pack() : { pass: false, status: 200, headers: [["content-type", "text/plain"]], bodyBase64: btoa("SECRET=fake_123") }));
        });
        await new Promise<void>((resolve) => service.listen(0, "127.0.0.1", resolve));
        const { child, ask } = await quiet("guarded", "", { CANTIC_ENDPOINT: `http://127.0.0.1:${(service.address() as AddressInfo).port}`, CANTIC_SITE_KEY: SITE_KEY, CANTIC_LOG: "1" }, ["--import", "@cantic/maze/start"]);
        try {
            expect(await ask("/")).toBe("its own");
            // With CANTIC_LOG each question to the service is a line.
            await vi.waitFor(async () => expect(await ask("/.env")).toBe("SECRET=fake_123"), { timeout: 5_000 });
            for (let turn = 0; turn < 4; turn++) {
                await pause(50);
                expect(await ask("/.env")).toBe("SECRET=fake_123");
            }
            expect(said.filter((one) => one === "/v1/maze").length).toBeGreaterThan(4);
            expect(child.exitCode).toBeNull();
        } finally {
            child.kill("SIGKILL");
            service.close();
        }
    }, 30_000);

    it("ends by what it says itself as it would have without the plugin, and by nothing that the plugin says", async () => {
        const ours = 'import { sayInLog } from "./node_modules/@cantic/maze/dist/small.js";\n';
        const [many, atOnce, both] = await Promise.all([
            quiet("many", `${ours}[500, 700, 2400, 2600].forEach((ms) => setTimeout(() => sayInLog("ours"), ms));`),
            quiet("at-once", `${ours}setTimeout(() => { for (let nth = 0; nth < 50; nth++) sayInLog("ours"); }, 500);`),
            quiet("both", `${ours}setTimeout(() => sayInLog("ours"), 500); [2000, 2100].forEach((ms) => setTimeout(() => console.warn("its own"), ms));`),
        ]);
        const ended = new Promise<number | null>((resolve) => both.child.on("exit", resolve));
        try {
            await pause(3_000);
            expect([await many.ask("/"), await atOnce.ask("/")]).toEqual(["its own", "its own"]);
            expect(await ended).toBe(1);
        } finally {
            [many, atOnce, both].forEach(({ child }) => child.kill("SIGKILL"));
        }
    }, 30_000);
});

describe("a website that runs in several processes, before it has its key", () => {
    it("asks itself what a stranger gets, as one process does, because all of them guard with the same. Where nothing can be kept for the others it asks nothing: whichever took the question would take it for a visitor's", async () => {
        fs.writeFileSync(
            path.join(shop, "several.mjs"),
            `import cluster from "node:cluster";
import http from "node:http";
import { mazeNode } from "@cantic/maze/node";
if (cluster.isPrimary) {
    const given = [];
    const workers = process.argv[2] === "alone" ? [] : [cluster.fork(), cluster.fork()];
    workers.forEach((one) => one.on("message", (url) => url !== "all" && given.push(url)));
    const port = workers.length === 0 ? await serve((url) => given.push(url)) : await new Promise((resolve) => cluster.on("listening", (_one, { port }) => resolve(port)));
    const ask = (path, from) => new Promise((resolve) => http.get({ port, path, agent: false, headers: { "user-agent": "python-requests/2.32", "x-forwarded-for": from } }, (res) => res.resume().on("end", resolve)));
    for (let turn = 0; turn < 6; turn++) {
        await ask("/orders-of-last-year-" + turn, "203.0.113." + turn);
        await ask("/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", "203.0.113." + turn);
        await ask("/pricing", "203.0.113." + turn);
    }
    // An answer may be here before the word of who gave it. This comes after all that a worker said until then.
    await Promise.all(workers.map((one) => new Promise((resolve) => one.on("message", (word) => word === "all" && resolve()).send("all?"))));
    console.log(JSON.stringify(given));
    process.exit();
} else {
    process.on("message", () => process.send("all"));
    await serve((url) => process.send(url));
}
function serve(note) {
    const plugin = mazeNode({ site: "cs_" + "ab".repeat(16), trustProxy: true, hunt: true, warn() {} });
    const server = http.createServer((req, res) => plugin(req, res, () => {
        note(req.url);
        res.writeHead(req.url === "/pricing" ? 200 : 404).end("its own");
    }));
    return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}
`,
        );
        const given = (how: string, folder = top): string[] => {
            const { stdout, stderr } = spawnSync(process.execPath, ["several.mjs", how], { cwd: shop, encoding: "utf8", env: { PATH: process.env.PATH, TMPDIR: folder, CANTIC_ENDPOINT: "http://127.0.0.1:9" }, timeout: 20_000 });
            expect(stderr).toBe("");
            return JSON.parse(stdout) as string[];
        };
        const [alone, together, several] = [given("alone"), given("several"), given("several", path.join(shop, "several.mjs"))];
        const asked = (address: string, all: string[]) => all.filter((one) => one === address).length;
        // One process by itself shows a held visitor what the website shows a stranger, and has to ask it for that. Six were held.
        expect(alone.length).toBeGreaterThan(several.length);
        expect(together).toHaveLength(alone.length);
        expect([...several, ...together, ...alone].filter((address) => address.includes("passwd"))).toEqual([]);
        expect(several.filter((address) => address.startsWith("/orders"))).toHaveLength(6);
        expect(asked("/pricing", several)).toBeLessThanOrEqual(6);
        expect(new Set(several.map((address) => address.replace(/-\d$/, "")))).toEqual(new Set([...(asked("/pricing", several) > 0 ? ["/pricing"] : []), "/orders-of-last-year"]));
    }, 60_000);
});

describe("the files of a website", () => {
    it("are read with plain line ends, and written down as they were", () => {
        for (const [bytes, text] of [
            [Buffer.from("a\r\nb\r\n"), "a\nb\n"],
            [Buffer.from("a\nb"), "a\nb"],
            // Where only some lines end so, nothing is made of it.
            [Buffer.from("a\r\nb\n"), "a\r\nb\n"],
            [Buffer.from([0x49, 0xf1, 0x0d, 0x0a]), "I\u00f1\n"],
            [Buffer.from("\ufeffna\u00efve \u2713"), "na\u00efve \u2713"],
            [Buffer.from("\ufeffa\r\nb"), "a\nb"],
            [Buffer.alloc(0), ""],
        ] as [Buffer, string][]) {
            const read = asWritten(bytes);
            expect(read.text).toBe(text);
            expect(inBytes(read.text, read).equals(bytes)).toBe(true);
        }
        expect(inBytes("a\nb\n", asWritten(Buffer.from("x\r\n"))).toString()).toBe("a\r\nb\r\n");
    });

    it("are kept out of a repository by any line of a .gitignore that means them", () => {
        for (const [line, file, isOut] of [
            [".env.local", "apps/web/.env.local", true],
            ["/.env.local", "apps/web/.env.local", false],
            ["apps/web/.env.local", "apps/web/.env.local", true],
            ["apps/*/.env.local", "apps/web/.env.local", true],
            ["**/.env*", "apps/web/.env.local", true],
            ["apps/", "apps/web/.env.local", true],
            ["apps/web/.env.local/", "apps/web/.env.local", false],
            [".env.[lt]ocal", ".env.local", true],
            [".env.loca?", ".env.local", true],
            ["[z", ".env.local", false],
            ["# .env.local", ".env.local", false],
            [".env.local  ", ".env.local", true],
            [".env", ".env.local", false],
        ] as [string, string, boolean][]) {
            expect(ignores(`node_modules\n${line}\n`, file), line).toBe(isOut);
        }
    });
});
