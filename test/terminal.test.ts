// The installer in a real terminal, with somebody in front of it who presses a key at a question.

import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { buildInto } from "./built.js";

/** Runs a command in a terminal of its own, and types a text once it waits for somebody. It says what was to be read there, and ends as the command did. */
const TERMINAL = `
import os, pty, select, sys, time
typed, argv = sys.argv[1].encode().decode("unicode_escape").encode(), sys.argv[2:]
pid, fd = pty.fork()
if pid == 0:
    os.execv(argv[0], argv)
said, until = b"", time.time() + 20
while time.time() < until:
    if select.select([fd], [], [], 0.3)[0]:
        try:
            part = os.read(fd, 65536)
        except OSError:
            break
        if not part:
            break
        said += part
    elif typed and said.rstrip(b" ").endswith((b":", b"?")):
        os.write(fd, typed)
        typed = b""
else:
    os.kill(pid, 9)
os.write(1, said)
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]))
`;
/** Nothing of this may reach anybody outside, whatever the installer asks for: that is said in place of an answer. */
const ONLY_HERE = `
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
    if (new URL(String(input)).hostname === "127.0.0.1") return real(input, init);
    console.log("ASKED OUTSIDE: " + input);
    return Promise.reject(new TypeError("fetch failed"));
};
`;
/** Node.js has no terminal to give away, and Python has one on every computer that it is on. */
const isThere = process.platform !== "win32" && spawnSync("python3", ["-c", "import os, pty; os.waitstatus_to_exitcode"]).status === 0;

describe.skipIf(!isThere)("at a question in a terminal", () => {
    let [top, endpoint] = ["", ""];
    let service: Server;
    const asked: string[] = [];
    beforeAll(async () => {
        top = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-terminal-"));
        buildInto(path.join(top, "dist"));
        fs.writeFileSync(path.join(top, "package.json"), '{ "type": "module" }');
        fs.writeFileSync(path.join(top, "terminal.py"), TERMINAL);
        fs.writeFileSync(path.join(top, "only-here.mjs"), ONLY_HERE);
        // The website and the maze service in one. The service keeps one list.
        service = createServer((request, response) => {
            request.resume();
            const where = (request.url ?? "").split("?")[0];
            if (where.startsWith("/v1/")) asked.push(where);
            const answer = { "/v1/group": { websites: [{ site: "https://ana.example" }, { site: "https://ben.example" }], alerts: { on: false } }, "/v1/lookup": { found: true } }[where];
            response.writeHead(answer !== undefined || where === "/" ? 200 : 404).end(answer === undefined ? "a page" : JSON.stringify(answer));
        });
        await new Promise<void>((resolve) => void service.listen(0, "127.0.0.1", resolve));
        endpoint = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;
    });
    afterAll(() => {
        service.close();
        fs.rmSync(top, { recursive: true, force: true });
    });

    let shop = "";
    beforeEach(() => {
        asked.length = 0;
        const own = fs.mkdtempSync(path.join(top, "one-"));
        [shop] = ["shop", "home"].map((name) => path.join(own, name));
        fs.mkdirSync(shop);
        fs.writeFileSync(path.join(shop, "package.json"), JSON.stringify({ name: "shop", scripts: { start: "node server.js" }, dependencies: { express: "5" } }));
        fs.writeFileSync(path.join(shop, "server.js"), 'const express = require("express");\nconst app = express();\napp.listen(3000);\n');
    });
    async function inTerminal(typed: string, ...words: string[]) {
        const home = path.join(shop, "../home");
        const child = spawn("python3", [path.join(top, "terminal.py"), typed, process.execPath, "--import", path.join(top, "only-here.mjs"), path.join(top, "dist/cli.js"), ...words, "--endpoint", endpoint, "--no-install"], { cwd: shop, env: { PATH: "/usr/bin:/bin", HOME: home, TERM: "dumb" }, stdio: ["ignore", "pipe", "inherit"] });
        let said = "";
        child.stdout.on("data", (part) => (said += part));
        const code = await new Promise((resolve) => child.on("close", resolve));
        expect(said).not.toContain("ASKED OUTSIDE");
        return { code, said: said.replace(/\r/g, "") };
    }
    /** Two websites that are on a list, as this computer has kept them. */
    function withList() {
        const folder = path.join(shop, "../home/.config/cantic-maze");
        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(path.join(folder, "websites.json"), JSON.stringify(["ana", "ben"].map((name) => ({ site: `https://${name}.example`, ownerUrl: `${endpoint}/s/co_${name}`, key: name, endpoint, list: `${endpoint}/a/cg_0a` }))));
    }

    it("Ctrl+C ends it, and nobody is signed up", async () => {
        const first = await inTerminal("\\x03", "init");
        expect(first).toEqual({ code: 130, said: expect.stringMatching(/What is your website's address\? \n$/) });
        withList();
        const second = await inTerminal("\\x03", endpoint);
        expect(second.said).toContain("One private link opens your other websites: ana.example and ben.example.");
        expect(second).toEqual({ code: 130, said: expect.stringMatching(/y for yes, or just Enter for no: \n$/) });
        expect(asked).not.toContain("/v1/sites");
    }, 60_000);

    it("Enter is a no, and it goes on", async () => {
        withList();
        const { said } = await inTerminal("\\n", endpoint);
        expect(said).toContain("y for yes, or just Enter for no:");
        expect(asked).toContain("/v1/sites");
    }, 60_000);
});
