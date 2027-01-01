// What stands in front of a website is kept running, and the website that is started from there finds everything as it did before: its port, its signals and how it ends.

import { type ChildProcess, fork, spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import * as https from "node:https";
import * as net from "node:net";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";

import ts from "typescript";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { isKeeping } from "../src/cli.js";
import { believesOnly, keepingFrom } from "../src/keep.js";
import { portIn, portSet, settingsWith, withPort } from "../src/ports.js";
import { ownAddress } from "../src/relay.js";
import { inTime } from "./helpers.js";

const NUMBER = `cs_${"ab".repeat(16)}`;

describe("what is asked for on the command line", () => {
    it("is told from a website's address", () => {
        expect([[NUMBER, "3000"], ["front", "3000"], ["shop.example.com"], ["update"], [], [`${NUMBER}0`]].map(isKeeping)).toEqual([true, true, false, false, false, false]);
    });

    it("is where the website listens, or what starts it", () => {
        const none = { site: "", place: "", port: 0, portName: "", host: "", called: "", command: [] };
        expect(keepingFrom([NUMBER, "3000"])).toEqual({ ...none, site: NUMBER, place: "3000" });
        // The way a Linux server is told where Apache calls the website by its place (server.ts).
        expect(keepingFrom(["front", NUMBER, "3000", "--port", "20001", "--host", "127.0.0.1", "--called", "localhost:3000"])).toEqual({ ...none, site: NUMBER, place: "3000", port: 20001, host: "127.0.0.1", called: "localhost:3000" });
        expect(keepingFrom(["front", "app:3000", "--port", "80", "--host", "127.0.0.1"])).toEqual({ ...none, place: "app:3000", port: 80, host: "127.0.0.1" });
        expect(keepingFrom([NUMBER, "--port", "8000", "--", "gunicorn", "-b", ":8000", "--", "app"])).toEqual({ ...none, site: NUMBER, port: 8000, command: ["gunicorn", "-b", ":8000", "--", "app"] });
        expect(keepingFrom([NUMBER, "--port", "PORT:3000", "--", "puma"])).toEqual({ ...none, site: NUMBER, port: 3000, portName: "PORT", command: ["puma"] });
        expect(keepingFrom([NUMBER, "--port", "SERVER_PORT:8080", "--", "java", "-jar", "app.jar"])).toMatchObject({ port: 8080, portName: "SERVER_PORT" });
        for (const [argv, why] of [
            [[NUMBER], "Say where your website listens"],
            [[NUMBER, "--"], "What starts your website goes after --"],
            [[NUMBER, "3000", "--", "puma"], "Give either"],
            [[NUMBER, "3000", "4000"], '"4000" is nothing that this knows'],
            [[NUMBER, "3000", "--port", "x"], '--port needs a number, and "x" is none'],
            [[NUMBER, "3000", "--port", "70000"], "--port needs a number"],
            [[NUMBER, "3000", "--port", "port:80"], "--port needs a number"],
            [[NUMBER, "ftp://app"], '"ftp://app" is no place where a website listens'],
        ] as [string[], string][]) {
            expect(() => keepingFrom(argv), argv.join(" ")).toThrow(why);
        }
    });
});

describe("the port that is taken in the place of a website", () => {
    const words = (line: string) => line.split(" ");

    it("is found in what starts it, as servers in many languages say it", () => {
        for (const [line, port] of [
            ["gunicorn -b 0.0.0.0:8000 app:app", 8000],
            ["gunicorn --bind=:5000 --workers 4 --timeout 120 app:app", 5000],
            ["uvicorn main:app --host 0.0.0.0 --port 80", 80],
            ["python manage.py runserver 0.0.0.0:8000", 8000],
            ["python manage.py runserver 8080", 8080],
            ["waitress-serve --listen=*:8041 app:app", 8041],
            ["bundle exec puma -p 3000 -w 2", 3000],
            ["bundle exec puma -b tcp://0.0.0.0:9292", 9292],
            ["bin/rails server -b 0.0.0.0 -p 3000", 3000],
            ["java -Xmx512m -Dserver.port=8081 -jar app.jar", 8081],
            ["java -jar app.jar --server.port=8082", 8082],
            ["dotnet shop.dll --urls http://+:5001", 5001],
            ["./shop -listen :8090", 8090],
            ["./shop -addr=[::]:8091", 8091],
            // Nothing here is one.
            ["bundle exec puma", 0],
            ["java -jar app.jar", 0],
            ["./shop -db postgres://db:5432/shop -workers 3000", 0],
            ["gunicorn --max-requests 10000 app:app", 0],
            // What stands there first may be another one's.
            ["odoo --db_port=5432 --http-port=8069", 8069],
            ["odoo --db_host=db --db_port=5432", 0],
            ["java -Dmanagement.server.port=8081 -Dserver.port=8080 -jar app.jar", 8080],
            ["./wait-for-it.sh -h db -p 5432 -- gunicorn -b :8000 app:app", 8000],
            ["./wait-for-it.sh -h db -p 5432 -- gunicorn app:app", 0],
            ["sh -c nc -z localhost:5432 && uvicorn main:app --port 8001", 8001],
            ["dotnet shop.dll --urls http://+:5001;https://+:5002", 5001],
        ] as [string, number][]) {
            expect(portIn(words(line)), line).toBe(port);
        }
    });

    it("makes way for the other one there, and nowhere else", () => {
        for (const [line, instead] of [
            ["gunicorn -b 0.0.0.0:8000 --timeout 8000 app:app", "gunicorn -b 0.0.0.0:53000 --timeout 8000 app:app"],
            ["uvicorn main:app --port 8000 --limit-max-requests 8000", "uvicorn main:app --port 53000 --limit-max-requests 8000"],
            ["./shop -listen :8000 -api http://api:8000 -db db:80001", "./shop -listen :53000 -api http://api:8000 -db db:80001"],
            ["java -Dserver.port=8000 -jar shop-8000.jar", "java -Dserver.port=53000 -jar shop-8000.jar"],
            ["8000 :8000 :8000", "8000 :53000 :53000"],
            ["odoo --db_port=8000 --http-port=8000", "odoo --db_port=8000 --http-port=53000"],
            ["wait-for-it.sh -p 8000 -- puma -p 8000", "wait-for-it.sh -p 8000 -- puma -p 53000"],
        ]) {
            expect(withPort(words(line), 8000, 53000).join(" "), line).toBe(instead);
        }
        expect(withPort(["sh", "-c", "cd app && exec puma -p 8000 -C x:8000"], 8000, 53000)).toEqual(["sh", "-c", "cd app && exec puma -p 53000 -C x:8000"]);
        // Whoever has said which port it is means that number wherever it stands by itself.
        expect(withPort(words("python3 -m http.server 8000"), 8000, 53000, true).join(" ")).toBe("python3 -m http.server 53000");
        expect(withPort(words("python3 -m http.server 8000"), 8000, 53000).join(" ")).toBe("python3 -m http.server 8000");
    });

    it("is what is set for the website's kind alone, where that is set, and not what is set for any", () => {
        for (const [line, env, port] of [
            ["dotnet shop.dll", { ASPNETCORE_HTTP_PORTS: "8080" }, 8080],
            // Many a program in .NET is called by its own name, and only Microsoft's image says what it is.
            ["./shop", { ASPNETCORE_HTTP_PORTS: "8080;8081" }, 8080],
            ["./shop", { ASPNETCORE_URLS: "http://+:5005;https://+:5006", ASPNETCORE_HTTP_PORTS: "8080" }, 5005],
            ["java -jar app.jar", { SERVER_PORT: "9000" }, 9000],
            ["uvicorn main:app", { UVICORN_PORT: "8001" }, 8001],
            ["./shop", { SERVER_PORT: "9000", PORT: "5000" }, 0],
            // By a name of the website's own, which a shell puts in.
            ["sh -c 'uvicorn main:app --port ${ACP_BIND_PORT:-8080}'", {}, 8080],
            ["sh -c 'uvicorn main:app --port ${ACP_BIND_PORT:-8080}'", { ACP_BIND_PORT: "7000", PORT: "5000" }, 7000],
            ["sh -c 'wait-for db:$DB_PORT && ./shop'", { DB_PORT: "5432" }, 0],
            ["bundle exec puma", {}, 0],
            // PORT is one of several here, and is asked for last (keep.ts).
            ["gunicorn app:app", { PORT: "5000" }, 0],
        ] as [string, NodeJS.ProcessEnv, number][]) {
            expect(portSet(env, words(line)), line).toBe(port);
        }
    });

    it("makes way for the other one in what is set for the website as well", () => {
        const set = { PORT: "8080", SERVER_PORT: "8080", ASPNETCORE_HTTP_PORTS: "8080", ASPNETCORE_URLS: "http://+:8080;http://localhost:8080", GUNICORN_CMD_ARGS: "--workers 2", BIND: "0.0.0.0:8080", DATABASE_URL: "postgres://localhost:8080/shop", SITE_URL: "http://localhost:8080", DB_PORT: "5432", HOME: "/root" };
        expect(settingsWith(set, 8080, 53000)).toEqual({ ...set, PORT: "53000", SERVER_PORT: "53000", ASPNETCORE_HTTP_PORTS: "53000", ASPNETCORE_URLS: "http://+:53000;http://localhost:53000", BIND: "0.0.0.0:53000" });
        expect(settingsWith({}, 8080, 53000)).toEqual({ PORT: "53000" });
        expect(settingsWith({ DB_PORT: "5432" }, 8080, 53000, ["sh", "-c", "wait-for db:$DB_PORT && uvicorn main:app --port ${ACP_BIND_PORT:-8080}"])).toMatchObject({ ACP_BIND_PORT: "53000", DB_PORT: "5432" });
        // Some go by another word, and by that only where nothing else is said.
        for (const [line, name] of [["./bin/thrust ./bin/rails server", "HTTP_PORT"], ["java -jar /app.jar", "SERVER_PORT"], ["dotnet shop.dll", "ASPNETCORE_HTTP_PORTS"], ["uvicorn main:app", "UVICORN_PORT"], ["python -m flask run", "FLASK_RUN_PORT"]]) {
            expect(settingsWith({}, 80, 53000, words(line)), line).toMatchObject({ PORT: "53000", [name]: "53000" });
            expect(settingsWith({ [name]: "9000" }, 80, 53000, words(line)), line).toMatchObject({ [name]: "9000" });
        }
        // What another service listens at is none of the website's, whatever number that is. Kubernetes sets the like for every service that there is.
        const others = { USERS_SERVICE_HOST: "10.3.0.9", USERS_SERVICE_PORT: "8080", USERS_PORT: "tcp://10.3.0.9:8080", USERS_PORT_8080_TCP_PORT: "8080", API_PORT: "8080", WEB_HOST: "web", WEB_PORT: "8080", PAYMENTS_HTTP_PORT: "8080", PAYMENTS_HOST: "payments" };
        expect(settingsWith({ ...others, APP_HOST: "0.0.0.0", APP_PORT: "8080" }, 8080, 53000)).toEqual({ ...others, APP_HOST: "0.0.0.0", APP_PORT: "53000", PORT: "53000" });
        // Where it is known what the website is told by, PORT stays what it is, whatever that is for.
        expect(settingsWith({ PORT: "9999" }, 8080, 53000, ["java", "-jar", "app.jar"], "SERVER_PORT")).toMatchObject({ PORT: "9999", SERVER_PORT: "53000" });
        expect(settingsWith({}, 8080, 53000, ["./start.sh"], "APP_PORT")).toEqual({ APP_PORT: "53000" });
    });
});

describe("whom a website believes who its visitors are", () => {
    it("is somebody certain only where that is said, and is no matter where it may as well be this machine", () => {
        const words = (line: string) => line.split(" ");
        for (const [line, env, own, whom] of [
            ["uvicorn main:app", {}, "172.18.0.7", ""],
            ["uvicorn main:app --proxy-headers --forwarded-allow-ips *", {}, "172.18.0.7", ""],
            ["gunicorn app:app", { FORWARDED_ALLOW_IPS: "*" }, "172.18.0.7", ""],
            ["gunicorn app:app", { FORWARDED_ALLOW_IPS: "127.0.0.1, ::1" }, "172.18.0.7", ""],
            ["uvicorn main:app --forwarded-allow-ips=10.0.0.5", {}, "10.0.0.7", "10.0.0.5"],
            ["sh -c 'uvicorn main:app --forwarded-allow-ips \"10.0.0.5,10.0.0.6\"'", {}, "10.0.0.7", "10.0.0.5,10.0.0.6"],
            ["gunicorn app:app", { FORWARDED_ALLOW_IPS: "10.0.0.5" }, "", "10.0.0.5"],
            // One of the network that this machine is in is believed as well.
            ["uvicorn main:app --forwarded-allow-ips 172.16.0.0/12", {}, "172.18.0.7", ""],
            ["uvicorn main:app --forwarded-allow-ips 10.0.0.0/8,proxy.internal", {}, "172.18.0.7", "10.0.0.0/8,proxy.internal"],
        ] as [string, NodeJS.ProcessEnv, string, string][]) {
            expect(believesOnly(words(line), env, own), `${line} ${JSON.stringify(env)}`).toBe(whom);
        }
    });
});

describe("a website that is started from there", () => {
    let top = "";
    let cli = "";
    const running = new Set<ChildProcess>();
    /** It listens at PORT, says what it was started with, and ends the way that it is told to. */
    const SHOP = `
import http from "node:http";
const [, , how = ""] = process.argv;
const server = http.createServer((req, res) => {
    if (req.url === "/slow") {
        setTimeout(() => res.end("slow but there"), 1500);
    } else if (req.url === "/from") {
        res.end(req.socket.remoteAddress);
    } else if (req.url === "/end") {
        res.end("bye", () => process.exit(7));
    } else {
        res.end("port " + process.env.PORT + " " + (req.headers["x-forwarded-for"] ?? "") + (req.url === "/set" ? " " + process.env.NODE_OPTIONS : ""));
    }
});
process.on("SIGTERM", () => {
    console.log("the shop was told to stop");
    server.close(() => process.exit(how === "code" ? 5 : 0));
    server.closeIdleConnections();
});
process.on("SIGHUP", () => console.log("the shop reads its settings anew"));
process.on("SIGWINCH", () => console.log("the shop ends in its own time"));
server.listen(how === "fixed" ? Number(process.argv[3]) : Number(process.env.PORT), "127.0.0.1");
`;
    beforeAll(() => {
        top = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-keep-"));
        const src = path.join(import.meta.dirname, "..", "src");
        fs.writeFileSync(path.join(top, "package.json"), '{ "type": "module" }');
        fs.mkdirSync(path.join(top, "dist"));
        for (const name of fs.readdirSync(src)) {
            const { outputText } = ts.transpileModule(fs.readFileSync(path.join(src, name), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
            fs.writeFileSync(path.join(top, "dist", name.replace(/\.ts$/, ".js")), outputText);
        }
        cli = path.join(top, "dist/cli.js");
        fs.writeFileSync(path.join(top, "shop.mjs"), SHOP);
    });
    afterEach(() => {
        running.forEach((one) => one.kill("SIGKILL"));
        running.clear();
    });
    afterAll(() => fs.rmSync(top, { recursive: true, force: true }));

    const free = () =>
        new Promise<number>((resolve) => {
            const server = net.createServer().listen(0, "127.0.0.1", () => {
                const { port } = server.address() as AddressInfo;
                server.close(() => resolve(port));
            });
        });
    interface Started {
        port: number;
        child: ChildProcess;
        said: () => string;
        ended: Promise<number | null>;
    }
    async function start(words: string[], env: NodeJS.ProcessEnv = {}): Promise<Started> {
        const port = await free();
        let said = "";
        const child = spawn(process.execPath, [cli, ...words.map((word) => word.replace("PORT", String(port)))], { cwd: top, env: { PATH: process.env.PATH, TMPDIR: top, PORT: String(port), CANTIC_ENDPOINT: "http://127.0.0.1:9", CANTIC_HUNT: "on", ...env } });
        running.add(child);
        [child.stdout, child.stderr].forEach((stream) => stream.on("data", (text: Buffer) => (said += text.toString())));
        return { port, child, said: () => said, ended: new Promise((resolve) => child.on("exit", (code) => resolve(code))) };
    }
    const ask = (port: number, address = "/", headers = {}) =>
        new Promise<string>((resolve) => {
            http.get({ port, path: address, agent: false, headers, timeout: 5_000 }, (res) => {
                let text = "";
                res.on("data", (part: Buffer) => (text += part.toString())).on("end", () => resolve(text));
            }).on("error", (error: NodeJS.ErrnoException) => resolve(error.code ?? error.message));
        });
    const isUp = (port: number) => vi.waitFor(async () => expect(await ask(port)).toMatch(/^port \d+/), { timeout: 10_000, interval: 50 });
    const worker = ({ child }: Started) => Number(spawnSync("pgrep", ["-P", String(child.pid), "-f", "dist/cli.js"], { encoding: "utf8" }).stdout.trim());

    it("gives its place to what stands in front, and has another one", async () => {
        const shop = await start([NUMBER, "--", process.execPath, "shop.mjs"]);
        await isUp(shop.port);
        const [, its] = /^port (\d+)/.exec(await ask(shop.port)) ?? [];
        expect(Number(its)).not.toBe(shop.port);
        expect(shop.said()).toBe(`Your website answers at http://localhost:${its}, and Cantic Maze stands in front of it at port ${shop.port}.\n`);
        // The plugin is there from the first request on, before the website has its key.
        expect(await ask(shop.port, "/?file=..%2F..%2F..%2Fetc%2Fpasswd", { "user-agent": "curl/8", "x-forwarded-for": "203.0.113.9" })).toMatch(/^port \d+ 192\.0\.2\.1$/);
        // One after the other: of two that are sent at the same moment nobody promises which one comes first.
        shop.child.kill("SIGHUP");
        await inTime(() => expect(shop.said()).toContain("the shop reads its settings anew"));
        shop.child.kill("SIGWINCH");
        await inTime(() => expect(shop.said()).toContain("the shop ends in its own time"));
    }, 20_000);

    it("finds what was set for it, though the container's first program had taken it aside", async () => {
        const shop = await start([NUMBER, "--", process.execPath, "shop.mjs"], { MAZE_ASIDE_NODE_OPTIONS: "--no-deprecation" });
        await isUp(shop.port);
        expect(await ask(shop.port, "/set")).toMatch(/ --no-deprecation$/);
    }, 20_000);

    /** Another machine than this one: which addresses it has, and what becomes of a connection from "gone" or "silent". Nothing here can take an address away for real. */
    const onMachine = (code: string) => {
        const file = path.join(top, "machine.cjs");
        fs.writeFileSync(
            file,
            `const fs = require("node:fs"), net = require("node:net"), os = require("node:os"), connect = net.Socket.prototype.connect;
const has = (...all) => (os.networkInterfaces = () => Object.fromEntries(all.map((address, nth) => ["eth" + nth, [{ address, family: "IPv4", internal: false }]])));
const from = (address, what) => (net.Socket.prototype.connect = function (...all) {
    const asked = Array.isArray(all[0]) ? all[0][0] : all[0];
    if (asked?.localAddress !== address || !what()) return connect.apply(this, all);
    // The way Node does it: it is said that it cannot be done before anybody can have listened for that.
    this.connecting = true;
    if (what() === "gone") process.nextTick(() => this.destroy(Object.assign(new Error("bind EADDRNOTAVAIL " + address), { code: "EADDRNOTAVAIL" })));
    return this;
});
${code}`,
        );
        return { NODE_OPTIONS: `--require=${file}` };
    };
    /** What the website says who asks it, where somebody comes from elsewhere. */
    const seenFrom = (port: number, own: string) =>
        new Promise<string>((resolve) => {
            http.get({ host: own, localAddress: own, port, path: "/from", agent: false, timeout: 5_000 }, (res) => {
                let text = "";
                res.on("data", (part: Buffer) => (text += part.toString())).on("end", () => resolve(text.replace("::ffff:", "")));
            }).on("error", (error: NodeJS.ErrnoException) => resolve(error.code ?? error.message));
        });

    it("lets people in where the machine's first address never answers itself, as a VPN's may not, and asks from the next one", async () => {
        const own = ownAddress();
        const shop = await start([NUMBER, "--", process.execPath, "shop.mjs"], onMachine(`has("198.51.100.7", ${JSON.stringify(own || "127.0.0.1")}); from("198.51.100.7", () => "silent");`));
        const since = Date.now();
        await isUp(shop.port);
        expect(Date.now() - since).toBeLessThan(5_000);
        if (own !== "") {
            expect(await seenFrom(shop.port, own)).toBe(own);
        }
    }, 20_000);

    it("goes on for everybody when its machine goes by another address", async () => {
        const own = ownAddress();
        if (own === "") {
            return;
        }
        const moved = path.join(top, "moved");
        const shop = await start([NUMBER, "--", process.execPath, "shop.mjs"], onMachine(`const isMoved = () => fs.existsSync(${JSON.stringify(moved)}); has(${JSON.stringify(own)}); const before = os.networkInterfaces; has("127.0.0.1"); const after = os.networkInterfaces;
os.networkInterfaces = () => (isMoved() ? after() : before()); from(${JSON.stringify(own)}, () => isMoved() && "gone");`));
        await isUp(shop.port);
        expect(await seenFrom(shop.port, own)).toBe(own);
        fs.writeFileSync(moved, "");
        try {
            expect(await seenFrom(shop.port, own)).toBe("127.0.0.1");
            expect(await seenFrom(shop.port, own)).toBe("127.0.0.1");
        } finally {
            fs.rmSync(moved);
        }
    }, 20_000);

    /** Counts what goes wrong in each of its processes without anybody having thought of it. */
    const counted = () => {
        const [file, into] = [path.join(top, "counts.cjs"), path.join(top, `counted-${Math.random()}`)];
        fs.writeFileSync(file, `process.on("uncaughtExceptionMonitor", (error) => require("node:fs").appendFileSync(process.env.COUNTED_INTO, error.message + "\\n"));`);
        return { env: { NODE_OPTIONS: `--require=${file}`, COUNTED_INTO: into }, all: () => (fs.existsSync(into) ? fs.readFileSync(into, "utf8").trim().split("\n") : []) };
    };
    const nobodyReads = ({ stdout, stderr }: ChildProcess) => [stdout, stderr].forEach((stream) => stream?.destroy());

    it("goes on where nobody reads any more what it says, and does not say so without an end", async () => {
        const { env, all } = counted();
        const shop = await start([NUMBER, "--", process.execPath, "shop.mjs"], env);
        await isUp(shop.port);
        nobodyReads(shop.child);
        // It has something to say each time: that it is started again.
        for (const _time of [1, 2]) {
            const now = worker(shop);
            process.kill(now, "SIGKILL");
            await inTime(() => expect([0, now]).not.toContain(worker(shop)));
            await isUp(shop.port);
        }
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(all()).toEqual([]);
    }, 30_000);

    it("does not stay behind where what started it ended before it was quite there", async () => {
        const { env, all } = counted();
        const child = fork(cli, ["front", NUMBER, "3000", "--port", String(await free())], { cwd: top, silent: true, env: { PATH: process.env.PATH, TMPDIR: top, MAZE_PLACE: "3000", CANTIC_ENDPOINT: "http://127.0.0.1:9", ...env } });
        running.add(child);
        const ended = new Promise((resolve) => child.on("exit", (code, signal) => resolve(signal ?? code)));
        nobodyReads(child);
        child.disconnect();
        expect(await ended).toBe(0);
        expect(all()).toEqual([]);
    }, 20_000);

    it("does not outlive what started it, even where that is ended by force", async () => {
        const shop = await start([NUMBER, "--", process.execPath, "shop.mjs"]);
        await isUp(shop.port);
        const [, its] = /^port (\d+)/.exec(await ask(shop.port)) ?? [];
        shop.child.kill("SIGKILL");
        await vi.waitFor(async () => expect(await ask(Number(its))).toBe("ECONNREFUSED"), { timeout: 5_000 });
    }, 20_000);

    it("is told to stop, and all of it ends the way the website does, with what was underway", async () => {
        for (const [how, code] of [["", 0], ["code", 5]] as [string, number][]) {
            const shop = await start([NUMBER, "--", process.execPath, "shop.mjs", how]);
            await isUp(shop.port);
            const slow = ask(shop.port, "/slow");
            await new Promise((resolve) => setTimeout(resolve, 300));
            shop.child.kill("SIGTERM");
            // Whoever comes now finds nobody at once, as they would at the website itself, and is not let in to wait for its end.
            await new Promise((resolve) => setTimeout(resolve, 400));
            expect(await ask(shop.port)).toBe("ECONNREFUSED");
            expect(await slow).toBe("slow but there");
            expect(await shop.ended).toBe(code);
            expect(shop.said().split("the shop was told to stop")).toHaveLength(2);
        }
        const shop = await start([NUMBER, "--", process.execPath, "shop.mjs"]);
        await isUp(shop.port);
        expect(await ask(shop.port, "/end")).toBe("bye");
        expect(await shop.ended).toBe(7);
    }, 40_000);

    it("says what is wrong where it cannot be started, or listens at the old port all the same", async () => {
        const missing = await start([NUMBER, "--", "no-such-program"]);
        expect(await missing.ended).toBe(127);
        expect(missing.said()).toContain('"no-such-program" cannot be started: there is no such program here');
        const fixed = await start([NUMBER, "--", process.execPath, "shop.mjs", "fixed", "PORT"]);
        // It is there for everybody as it always was.
        await isUp(fixed.port);
        // A website that takes its time to start is left to it. One that is there at the old port has started.
        await vi.waitFor(() => expect(fixed.said()).toContain(`Your website listens at port ${fixed.port} itself, whatever it is told, so its visitors come to it past Cantic Maze, and nobody stands in front of it.`), { timeout: 10_000 });
        // It comes before its guard also where nobody can say at which port it is to stand, and where it would believe nobody any more.
        for (const [more, env, why] of [
            [[], { PORT: undefined }, "Nobody said at which port it listens."],
            [[], { FORWARDED_ALLOW_IPS: "10.99.99.99" }, "It believes only 10.99.99.99 who its visitors are"],
        ] as [string[], NodeJS.ProcessEnv, string][]) {
            const shop = await start([NUMBER, ...more, "--", process.execPath, "shop.mjs", "fixed", "PORT"], env);
            await vi.waitFor(async () => expect(await ask(shop.port)).toMatch(/^port /), { timeout: 10_000, interval: 50 });
            expect(shop.said()).toContain(`Your website is started the way it was before, and nobody stands in front of it. ${why}`);
            shop.child.kill("SIGTERM");
            expect(await shop.ended).toBe(0);
        }
    }, 30_000);

    it("is passed everybody unseen where it speaks HTTPS itself: it comes before its guard", async () => {
        const made = spawnSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "key", "-out", "cert", "-days", "2", "-subj", "/CN=localhost"], { cwd: top });
        expect(made.status).toBe(0);
        fs.writeFileSync(path.join(top, "secure.mjs"), `import https from "node:https"; import fs from "node:fs";
const server = https.createServer({ key: fs.readFileSync("key"), cert: fs.readFileSync("cert") }, (req, res) => res.end("port " + process.env.PORT)).listen(Number(process.env.PORT), "127.0.0.1");
process.on("SIGTERM", () => server.close(() => process.exit(4)));`);
        const shop = await start([NUMBER, "--", process.execPath, "secure.mjs"]);
        const secret = () =>
            new Promise<string>((resolve) => {
                https.get({ port: shop.port, host: "127.0.0.1", agent: false, rejectUnauthorized: false }, (res) => res.setEncoding("utf8").on("data", resolve)).on("error", (error: NodeJS.ErrnoException) => resolve(error.code ?? error.message));
            });
        await vi.waitFor(async () => expect(await secret()).toMatch(/^port \d+$/), { timeout: 10_000, interval: 100 });
        expect(shop.said()).toContain("Your website speaks HTTPS, and Cantic Maze understands HTTP alone. So every connection is passed on to it unseen, and nobody is guarded.");
        // Nobody is left who would start it again, and it is stopped as ever.
        expect(worker(shop)).toBe(0);
        shop.child.kill("SIGTERM");
        expect(await shop.ended).toBe(4);
    }, 30_000);

    it("goes on where what stands in front ends: whoever comes just then waits, and is not turned away", async () => {
        const shop = await start([NUMBER, "--", process.execPath, "shop.mjs"]);
        await isUp(shop.port);
        const first = worker(shop);
        process.kill(first, "SIGKILL");
        const answers = await Promise.all(Array.from({ length: 20 }, async (_one, turn) => {
            await new Promise((resolve) => setTimeout(resolve, 15 * turn));
            return ask(shop.port);
        }));
        expect(answers.filter((one) => !one.startsWith("port "))).toEqual([]);
        expect(worker(shop)).not.toBe(first);
        expect(shop.said()).toContain("Cantic Maze ended (SIGKILL), and is started again.");
        // Three times within a minute are no accident. From then on everybody is passed on, and nobody is looked at.
        const trick = () => ask(shop.port, "/?file=..%2F..%2F..%2Fetc%2Fpasswd", { "user-agent": "curl/8", "x-forwarded-for": "203.0.113.9" });
        expect(await trick()).not.toContain("203.0.113.9");
        for (let turn = 0; turn < 2; turn++) {
            const now = worker(shop);
            process.kill(now, "SIGKILL");
            await inTime(() => expect(worker(shop)).not.toBe(now));
            await isUp(shop.port);
        }
        expect(shop.said()).toContain("For a minute it passes everybody on without looking at them");
        expect(await trick()).toContain("203.0.113.9");
        // There is nobody left in between. What is underway gets there, and it ends as ever.
        expect(worker(shop)).toBe(0);
        const slow = ask(shop.port, "/slow");
        await new Promise((resolve) => setTimeout(resolve, 300));
        shop.child.kill("SIGTERM");
        expect(await slow).toBe("slow but there");
        expect(await shop.ended).toBe(0);
    }, 40_000);

    it("goes along where its website has moved to, and so does the next one, and whoever passes everybody on unseen", async () => {
        const [one, two] = ["one", "two"].map((name) => http.createServer((_req, res) => res.end(name)));
        const [first, second] = await Promise.all([one, two].map((server) => new Promise<number>((resolve) => server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port)))));
        const settings = path.join(top, "shop.conf");
        const says = (port: number) => fs.writeFileSync(settings, `# Cantic Maze for shop.com begins. Before: proxy_pass http://127.0.0.1:${port};\nproxy_pass http://ours;\n# Cantic Maze for shop.com ends.\n`);
        says(first);
        const front = await start([NUMBER, `127.0.0.1:${first}`, "--port", "PORT", "--host", "127.0.0.1"], { MAZE_SETTINGS: `shop.com|${settings}`, MAZE_BEHIND: "nginx" });
        await vi.waitFor(async () => expect(await ask(front.port)).toBe("one"), { timeout: 10_000, interval: 50 });
        says(second);
        await vi.waitFor(async () => expect(await ask(front.port)).toBe("two"), { timeout: 10_000, interval: 50 });
        one.closeAllConnections();
        await new Promise((resolve) => one.close(resolve));
        for (let turn = 0; turn < 3; turn++) {
            const now = worker(front);
            process.kill(now, "SIGKILL");
            await inTime(() => expect(worker(front)).not.toBe(now));
            expect(await ask(front.port)).toBe("two");
        }
        expect(front.said()).toContain("For a minute it passes everybody on without looking at them");
        expect(await ask(front.port)).toBe("two");
        front.child.kill("SIGTERM");
        expect(await front.ended).toBe(0);
        two.closeAllConnections();
        two.close();
    }, 40_000);

    it("has its place taken as soon as that is free: an older copy may still be ending there", async () => {
        const [site, at] = [await free(), await free()];
        const website = http.createServer((_req, res) => res.end("port of the website")).listen(site, "127.0.0.1");
        const older = net.createServer((socket) => socket.end()).listen(at, "127.0.0.1");
        await new Promise((resolve) => older.once("listening", resolve));
        const front = await start([NUMBER, `127.0.0.1:${site}`, "--port", String(at), "--host", "127.0.0.1"]);
        await vi.waitFor(() => expect(front.said()).toContain(`Port ${at} is taken by something else, so Cantic Maze cannot listen there.`), { timeout: 10_000 });
        // That is said once, however often it is tried.
        await new Promise((resolve) => setTimeout(resolve, 2_500));
        expect(front.said().split("is taken by something else")).toHaveLength(2);
        await new Promise((resolve) => older.close(resolve));
        await vi.waitFor(async () => expect(await ask(at)).toBe("port of the website"), { timeout: 10_000, interval: 100 });
        expect(front.said()).toContain(`Cantic Maze stands in front of it at port ${at}.`);
        front.child.kill("SIGTERM");
        expect(await front.ended).toBe(0);
        website.closeAllConnections();
        website.close();
    }, 30_000);

    it("goes on where what stands in front is stuck", async () => {
        const shop = await start([NUMBER, "--", process.execPath, "shop.mjs"]);
        await isUp(shop.port);
        process.kill(worker(shop), "SIGSTOP");
        await vi.waitFor(() => expect(shop.said()).toContain("Cantic Maze did not answer any more, and is started again."), { timeout: 25_000 });
        await isUp(shop.port);
    }, 40_000);
});
