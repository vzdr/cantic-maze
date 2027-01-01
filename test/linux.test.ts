// The installer on a Linux server (server.ts): it puts the plugin in front of a website that a web server hands its visitors to, looks before and after whether anything is otherwise, and takes all of
// it back where something goes wrong. The server is one that stands in for a real one (stand-in.ts). On real ones it is tried before each release.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { main, type Surroundings } from "../src/cli.js";
import { VERSION } from "../src/core.js";
import { ALONE, numberOf } from "../src/keys.js";
import { portFor, standingOn, unitOf } from "../src/server.js";
import { type Handing, signOf } from "../src/webserver.js";
import { inTime } from "./helpers.js";
import { type Breaks, SITE, StandIn, Website } from "./stand-in.js";

const HOST = "shop.acme-store.com";
const [KEY, OTHER_KEY] = ["cd_0123456789abcdef", "cd_fedcba9876543210"];
const NUMBER = numberOf(KEY);
const OWNER = "https://maze.cantic.ai/s/co_made-up-for-tests";
const UNIT = `/etc/systemd/system/cantic-maze-${HOST}.service`;
const COMMAND = "/opt/cantic-maze/cantic-maze";

// Each of these goes the whole way several times, which takes its time where a computer has much else to do.
vi.setConfig({ testTimeout: 60_000 });

const closes: (() => unknown)[] = [];
beforeEach(() => {
    // Nobody waits here: whoever does has the time go by at once.
    vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(async () => {
    vi.useRealTimers();
    await Promise.all(closes.splice(0).map((close) => close()));
});
const open = async (...words: Parameters<typeof Website.open>): Promise<Website> => {
    const its = await Website.open(...words);
    closes.push(() => its.close());
    return its;
};
/** What a visitor gets, by nginx as ever. */
const visit = (its: Website, at = "/which") =>
    new Promise<string>((resolve) => {
        http.get({ port: its.door, path: at, headers: { host: HOST }, agent: false }, (res) => {
            let text = `${res.statusCode} `;
            res.on("data", (part: Buffer) => (text += part.toString())).on("end", () => resolve(text));
        });
    });
/** The same where nobody is there any more. Whoever comes first is kept waiting for a moment, and that goes by at once. After that ours is out of the way. */
const findsNobody = (its: Website) => {
    const clock = setInterval(() => vi.setSystemTime(Date.now() + 1_000), 10);
    return visit(its).finally(() => clearInterval(clock));
};

type Around = Surroundings & { text: () => string; calls: string[]; checks: object[]; answer: string | null; unknown: string[] };
function around(machine: StandIn | undefined): Around {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "maze-home-"));
    closes.push(() => fs.rmSync(home, { recursive: true, force: true }));
    const lines: string[] = [];
    const keys = [KEY, OTHER_KEY];
    const it: Around = {
        cwd: home,
        home: path.join(home, "cantic-maze"),
        text: () => lines.splice(0).join("\n"),
        out: (line) => void lines.push(line),
        calls: [],
        checks: [],
        answer: null,
        unknown: [],
        machine,
        browse: () => {
            throw new Error("there is no browser on a server");
        },
        isWatched: true,
        node: "24.1.0",
        wait: async (ms) => {
            vi.setSystemTime(Date.now() + ms);
            await machine?.turn();
        },
        stay: async () => undefined,
        ask: async () => it.answer,
        git: () => null,
        tool: () => null,
        run: () => {
            throw new Error("nothing is installed in a folder here");
        },
        fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            if (!url.includes("/v1/")) {
                return Object.defineProperty(new Response("a page"), "url", { value: url });
            }
            it.calls.push(`${url.replace(/^https:\/\/[^/]+/, "")}${init?.body ? ` ${String(init.body)}` : ""}`);
            if (it.unknown.some((key) => new Headers(init?.headers).get("authorization") === `Bearer ${key}`)) {
                return Response.json({ error: "unknown site key" }, { status: 401 });
            }
            if (url.endsWith("/v1/sites")) {
                const { site } = JSON.parse(String(init?.body)) as { site: string };
                return Response.json({ site: `https://${site.replace(/^https?:\/\//, "")}`, siteKey: keys.shift(), ownerUrl: OWNER, endpoint: new URL(url).origin, package: "@cantic/maze" });
            }
            return Response.json(it.checks.shift() ?? { connected: true, entrances: 13, building: false, mode: "active", unguarded: [] });
        }) as typeof fetch,
    };
    return it;
}
/** Everything that is there of ours. */
const left = (server: StandIn): string[] => ["/opt/cantic-maze", "/etc/cantic-maze", UNIT].filter((file) => server.has(file));

describe("one line on a Linux server", () => {
    it("puts the plugin in front of a website, and says how it is taken out again", async () => {
        const its = await open();
        const { server } = its;
        // The script that runs this has put the program there (launcher/linux.sh).
        server.put("/opt/cantic-maze/cantic-maze", "#!/bin/sh\n");
        const it = around(server);
        it.checks = [{ connected: false, finding: "Not yet." }];
        expect(await main(["server", HOST], it)).toBe(0);
        expect(it.text()).toBe(`nginx hands visitors of ${HOST} to http://127.0.0.1:${its.port}.
Signed up https://${HOST}. No account needed.
Started Cantic Maze beside it, for this machine alone. Your website answers through it as it does by itself.
Put it in front of your website, in ${SITE}. 4 addresses of yours were compared, and each answers as it did before.
If it ever stops, nginx sends your visitors straight to your website.
To take it out again: ${COMMAND} remove ${HOST}

Your private page, with the live view. Keep this link to yourself:
  ${OWNER}
  To open it again from this computer: ${COMMAND} open

Connected. 13 entrances are armed.
Every address that was tried reaches the plugin: your pages, the sign-in and the API.`);
        expect(it.calls).toEqual([`/v1/sites {"site":"${HOST}"}`, "/v1/check", "/v1/check"]);

        const [standing] = standingOn(server);
        expect(standing).toMatchObject({ name: HOST, number: await NUMBER, webServer: "nginx", place: `http://127.0.0.1:${its.port}`, files: [{ file: SITE, before: its.before, after: server.text(SITE) }] });
        expect(server.text(SITE)).toContain(`server 127.0.0.1:${standing.port} max_fails=0;`);
        expect(its.plugins).toEqual([`cantic-maze-${HOST}.service`]);
        // Only whoever may do everything there reads the key.
        expect(server.text(`/etc/cantic-maze/${HOST}.env`)).toBe(`MAZE_HERE=${standing.word}\nMAZE_SIGN=/run/cantic-maze-${HOST}/here\nMAZE_BEHIND=nginx\nMAZE_SETTINGS=${HOST}|${SITE}\nCANTIC_SITE_KEY=${KEY}\n`);
        expect(["env", "json"].map((kind) => (fs.statSync(server.at(`/etc/cantic-maze/${HOST}.${kind}`)).mode & 0o777).toString(8))).toEqual(["600", "600"]);
        // Its own words were asked as it runs.
        expect(server.ran.filter((line) => line.startsWith("systemctl") && !line.includes("show"))).toEqual(["systemctl daemon-reload", `systemctl enable cantic-maze-${HOST}.service`, `systemctl restart cantic-maze-${HOST}.service`, "systemctl reload nginx.service"]);
    });

    it("is asked how it is, brought up to date, and taken out to the letter", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        await main(["server", HOST], it);
        const [first] = standingOn(server);
        it.text();
        expect(await main(["server", "check"], it)).toBe(0);
        expect(it.text()).toBe(`${HOST}\nConnected. 13 entrances are armed.\nEvery address that was tried reaches the plugin: your pages, the sign-in and the API.`);
        expect(await main(["server", "open"], it)).toBe(0);
        expect(it.text()).toBe(`Opening the private page of ${HOST}. Keep this link to yourself:\n  ${OWNER}`);

        for (const words of [["update"], [HOST], ["update", HOST]]) {
            const [had, already] = [server.text(SITE), server.ran.length];
            expect(await main(["server", ...words], it), words.join(" ")).toBe(0);
            const text = it.text();
            expect(text).toContain("This website is signed up already. Going on with the number it has.");
            expect(text).toContain("\nIt took the place of the older one, and the settings of nginx stay as they were. 4 addresses of yours were compared, and each answers as it did before.\n");
            // The web server hears nothing of it.
            expect([server.text(SITE), server.ran.slice(already).filter((line) => /reload nginx/.test(line))]).toEqual([had, []]);
            const [now] = standingOn(server);
            // At the same port, and with another word: so it is seen that they come by the new one.
            expect([now.port, now.number, now.word === first.word, now.files[0].before]).toEqual([first.port, first.number, false, its.before]);
        }
        expect(it.calls.filter((call) => call.startsWith("/v1/sites"))).toHaveLength(1);
        // Nothing that is there waits for the service: without it all goes on, and only that is said.
        const { fetch } = it;
        it.fetch = (() => Promise.reject(new TypeError("fetch failed"))) as never;
        it.text();
        expect(await main(["server", "update"], it)).toBe(1);
        expect(it.text()).toMatch(/\nIt took the place of the older one, [^]*\nStopped: The maze service at https:\/\/maze\.cantic\.ai could not be reached\. Try again in a while\.$/);
        expect(its.plugins).toEqual([`cantic-maze-${HOST}.service`]);
        it.fetch = fetch;
        // What a deployment says is kept where others read it as well.
        it.isWatched = false;
        expect(await main(["server", "update"], it)).toBe(0);
        const text = it.text();
        expect([text.includes(OWNER), text.includes(`\nTo open your private page: ${COMMAND} open\n`)]).toEqual([false, true]);

        const with_ = server.text(SITE);
        expect(await main(["server", "remove", "--dry-run"], it)).toBe(0);
        expect(it.text()).toBe(`This would be put back as it was: ${SITE}\nAnd this would be taken away: cantic-maze-${HOST}.service\nNothing was changed. Run it again without --dry-run to do it.`);
        expect(server.text(SITE)).toBe(with_);
        expect(await main(["server", "remove"], it)).toBe(0);
        expect(it.text()).toBe(`Taken out. nginx hands visitors of ${HOST} straight to your website again, and all that is left on this server is the link to your private page.\nWhat the service keeps of this website you delete on your private page, under Settings. The link to it is in ${path.join(it.home, "websites.json")}`);
        expect([server.text(SITE), its.plugins, left(server)]).toEqual([its.before, [], []]);
    });

    it("stays out where the website has it in its own code already", async () => {
        const its = await open();
        const it = around(its.server);
        const digest = createHash("sha256").update(`cantic-decoy-check:${KEY}`).digest("hex");
        its.breaks = { itself: (at) => (at === `/.well-known/cantic-decoy-check-${digest.slice(0, 16)}` ? { status: 200, text: digest } : null) };
        expect(await main(["server", HOST, "--key", KEY], it)).toBe(1);
        expect(it.text()).toMatch(/\nStopped: Your website has Cantic Maze in it already, and once is enough\. Nothing was changed\.[^\n]*code first:\n {2}npx @cantic\/maze@latest remove$/);
        expect([its.server.text(SITE), its.plugins, left(its.server), it.calls]).toEqual([its.before, [], [], ["/v1/known/0"]]);
        // By another key it is another website's.
        expect(await main(["server", HOST, "--key", OTHER_KEY], it)).toBe(0);
    });

    it("keeps the key that it was given, also when it is brought up to date", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        expect(await main(["server", HOST, "--key", KEY], it)).toBe(0);
        // Whoever comes with a key has the private page that it is from.
        expect(it.text()).toContain("The live view is on the private page this website's key came from.");
        const env = () => server.text(`/etc/cantic-maze/${HOST}.env`);
        expect(env()).toContain(`\nCANTIC_SITE_KEY=${KEY}\n`);
        expect(await main(["server", "update"], it)).toBe(0);
        expect(env()).toContain(`\nCANTIC_SITE_KEY=${KEY}\n`);
        expect(await main(["server", "check"], it)).toBe(0);
        expect(it.calls.filter((call) => call.startsWith("/v1/sites"))).toEqual([]);
        it.text();
        expect(await main(["server", "remove"], it)).toBe(0);
        expect(it.text()).toBe(`Taken out. nginx hands visitors of ${HOST} straight to your website again, and nothing of Cantic Maze is left for it on this server.\nWhat the service keeps of this website you delete on your private page, under Settings.`);
    });

    it("takes no key that the service does not know, and leaves the one that is there", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        it.unknown = [OTHER_KEY];
        for (const already of [false, true]) {
            const was = [server.text(SITE), already ? server.text(`/etc/cantic-maze/${HOST}.env`) : "", its.plugins.length];
            for (const words of [[HOST], ["update", HOST]]) {
                it.text();
                expect(await main(["server", ...words, "--key", OTHER_KEY], it), words.join(" ")).toBe(1);
                expect(it.text()).toBe("Stopped: https://maze.cantic.ai does not know this key. Copy the whole line from your website's private page once more. If that page is gone, leave the key out, and your website is signed up anew. Nothing was changed.");
                expect([server.text(SITE), already ? server.text(`/etc/cantic-maze/${HOST}.env`) : "", its.plugins.length]).toEqual(was);
                expect(left(server).length > 0, "nothing stays behind where it stands in front of nobody").toBe(already);
            }
            expect(await main(["server", HOST, "--key", KEY], it)).toBe(0);
        }
        // It is asked in the lightest way there is, and nobody is where nothing is sent.
        expect(it.calls.filter((call) => !call.startsWith("/v1/check"))).toEqual(Array(6).fill("/v1/known/0"));
        expect(await main(["server", HOST, "--key", OTHER_KEY, "--dry-run"], it)).toBe(0);
        expect(it.calls.filter((call) => call === "/v1/known/0")).toHaveLength(6);
    });

    /** The script itself, on a computer that is made to look like such a server: what it runs is only written down. */
    function script(isRoot: boolean) {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "maze-script-"));
        closes.push(() => fs.rmSync(folder, { recursive: true, force: true }));
        const at = (name: string) => path.join(folder, name);
        const put = (name: string, text: string) => (fs.mkdirSync(path.dirname(at(name)), { recursive: true }), fs.writeFileSync(at(name), text, { mode: 0o755 }));
        const places = { "@ENDPOINT@": "https://maze.test", "@VERSION@": "9.9.9", "home=/opt/cantic-maze": `home=${at("opt")}`, "/etc/cantic-maze": at("etc") };
        const text = Object.entries(places).reduce((said, [from, to]) => said.replaceAll(from, to), fs.readFileSync(new URL("../launcher/linux.sh", import.meta.url), "utf8"));
        put("linux.sh", text);
        const [node] = /node_version=(\S+)/.exec(text)?.slice(1) ?? [];
        // Whatever is started has its words written down, and beside them the key that it was given.
        const noted = `printf '%s\\n' "$@" >"${at("words")}"; printf %s "$MAZE_KEY" >"${at("beside")}"`;
        const stubs = {
            uname: 'if [ "${1:-}" = -m ]; then echo x86_64; else echo Linux; fi',
            id: `echo ${isRoot ? 0 : 1000}`,
            getconf: "echo glibc 2.39",
            sha256sum: "exit 0",
            // Somebody else is at work while there is "busy", and is done as soon as this waits for it, unless there is "stuck". "meanwhile" is what they do until then.
            flock: `[ "$1" != -w ] || { [ ! -e "${at("stuck")}" ] || exit 1; rm "${at("busy")}"; [ ! -e "${at("meanwhile")}" ] || sh "${at("meanwhile")}"; }; [ ! -e "${at("busy")}" ]`,
            sudo: `${noted}; cat >"${at("heard")}"`,
            // Half of a file comes, and then nothing any more.
            curl: `while [ $# -gt 1 ]; do if [ "$1" = -o ]; then echo half >"$2"; exit 1; fi; shift; done; [ ! -e "${at("offline")}" ] && cat "${at("linux.sh")}"`,
            wget: "exit 4",
        };
        Object.entries(stubs).forEach(([name, does]) => put(`bin/${name}`, `#!/bin/sh\n${does}\n`));
        const start = (command: string, words: string[], env: Record<string, string> = {}) => {
            const { status, stderr, stdout } = spawnSync("sh", [at(command), ...words], { env: { PATH: `${at("bin")}:${process.env.PATH}`, ...env }, encoding: "utf8", input: "" });
            put("shown", stdout);
            return { status, stderr };
        };
        /** What was started last, without where the program lies. */
        const started = (): string[] => fs.readFileSync(at("words"), "utf8").trimEnd().split("\n").slice(1);
        return { put, at, text, start, started, node: `opt/node-v${node}/bin/node`, noted, has: (name: string) => fs.existsSync(at(name)), said: (name: string) => fs.readFileSync(at(name), "utf8"), take: (name: string) => fs.rmSync(at(name), { recursive: true, force: true }) };
    }

    it("has a key in no list of what runs, and in none that sudo writes", () => {
        const other = script(false);
        const run = (words: string[], env = {}): [string[], string] => {
            expect(other.start("linux.sh", words, env)).toEqual({ status: 0, stderr: "" });
            expect(other.said("heard").endsWith(other.text), "the whole script goes in behind it").toBe(true);
            return [other.said("words").trimEnd().split("\n"), other.said("heard").slice(0, -other.text.length)];
        };
        expect(run([HOST])).toEqual([["sh", "-s", "--", HOST], "MAZE_KEY=''\n"]);
        for (const [words, env] of [[[HOST, "--dry-run"], { MAZE_KEY: KEY }], [[HOST, "--key", KEY, "--dry-run"], {}]] as const) {
            expect(run([...words], env)).toEqual([["sh", "-s", "--", HOST, "--dry-run"], `MAZE_KEY='${KEY}'\n`]);
        }
        // What is no key gets no further than here.
        expect(run(["--key", `${KEY}'; echo; '`, HOST])).toEqual([["sh", "-s", "--", HOST], `MAZE_KEY='${KEY}echo'\n`]);
        expect(run([HOST, "--key"])[0]).toEqual(["sh", "-s", "--", HOST, "--key"]);

        const root = script(true);
        root.put(root.node, `#!/bin/sh\n${root.noted}\n`);
        root.put("opt/9.9.9/dist/cli.js", "");
        for (const [words, env] of [[[HOST], { MAZE_KEY: KEY }], [[HOST, "--key", KEY], {}]] as const) {
            expect(root.start("linux.sh", [...words], env)).toEqual({ status: 0, stderr: "" });
            expect([root.said("words").split("\n").slice(1, -1), root.said("beside")]).toEqual([["server", HOST, "--endpoint", "https://maze.test"], KEY]);
        }
    });

    it("takes the key that came beside its words, where somebody is signed up with it", async () => {
        const its = await open();
        const it = Object.assign(around(its.server), { keyBeside: KEY });
        expect(await main(["server", "alone", HOST], it)).toBe(0);
        expect(it.calls, "whoever guards by itself has the service asked nothing").toEqual([]);
        expect(await main(["server", HOST], it)).toBe(0);
        expect(it.calls).not.toContain("/v1/sites");
        expect(its.server.text(`/etc/cantic-maze/${HOST}.env`)).toContain(`CANTIC_SITE_KEY=${KEY}\n`);
    });

    it("goes on with the version that is there where a newer one cannot be asked for: that may be the last step of somebody's deployment", () => {
        const { put, node, noted, start, started } = script(true);
        put(node, `#!/bin/sh\n${noted}\n`);
        put("opt/9.9.9/dist/cli.js", "");
        expect(start("linux.sh", [HOST]).status).toBe(0);
        put("words", "");
        put("offline", "");
        expect([start("opt/cantic-maze", ["update", HOST]), started()]).toEqual([{ status: 0, stderr: "" }, ["server", "update", HOST, "--endpoint", "https://maze.test"]]);
    });

    it("waits for its turn while somebody else is at work: two websites of a server may be deployed at the same moment", () => {
        const { put, node, noted, start, started, said, take, at } = script(true);
        put(node, `#!/bin/sh\n${noted}\n`);
        put("opt/9.9.9/dist/cli.js", "");
        expect(start("linux.sh", [HOST]).status).toBe(0);
        const WAITS = "Cantic Maze is at work on this server already. This waits until that is done.\n";
        for (const isOffline of [false, true]) {
            (isOffline ? put : (_name: string) => undefined)("offline", "");
            put("busy", "");
            put("words", "");
            expect([start("opt/cantic-maze", ["update", HOST]), started()]).toEqual([{ status: 0, stderr: "" }, ["server", "update", HOST, "--endpoint", "https://maze.test"]]);
            expect(said("shown").split(WAITS)).toHaveLength(2);
        }
        // What was there when it began to wait may be of an older version by the end of that.
        put("busy", "");
        put("meanwhile", `printf '#!/bin/sh\\necho "the newer one: $*" >"%s"\\n' "${at("words")}" >"${at("opt/cantic-maze")}"`);
        expect([start("opt/cantic-maze", ["remove", HOST]), said("words")]).toEqual([{ status: 0, stderr: "" }, `the newer one: remove ${HOST}\n`]);
        take("meanwhile");
        take("offline");
        expect(start("linux.sh", ["update"]).status).toBe(0);
        // And somebody may have taken all of it out.
        put("busy", "");
        put("meanwhile", `rm -r "${at("opt")}"`);
        expect([start("opt/cantic-maze", ["remove", HOST]), said("shown")]).toEqual([{ status: 0, stderr: "" }, `${WAITS}Cantic Maze stands in front of no website here any more.\n`]);
    });

    it("takes nothing out while an update is at work, and leaves no half of a file behind", () => {
        const { put, node, noted, start, started, said, has, take } = script(true);
        put(node, `#!/bin/sh\n${noted}\n`);
        put("opt/9.9.9/dist/cli.js", "");
        expect(start("linux.sh", [HOST])).toEqual({ status: 0, stderr: "" });
        put("busy", "");
        put("stuck", "");
        put("words", "");
        const running = { status: 1, stderr: "Stopped: That is still not done after five minutes. Run this again later.\n" };
        expect([start("opt/cantic-maze", ["remove", HOST]), start("linux.sh", ["remove", HOST]), said("words")]).toEqual([running, running, ""]);
        // How it is can be asked at any time.
        expect([start("opt/cantic-maze", ["check"]).status, started().slice(0, 2)]).toEqual([0, ["server", "check"]]);
        take("busy");
        expect([start("opt/cantic-maze", ["remove", HOST]).status, started().slice(0, 3)]).toEqual([0, ["server", "remove", HOST]]);
        // A newer version that comes only half: what is there stays, and else nothing.
        for (const isThere of [true, false]) {
            (isThere ? put : take)("etc/shop.json", "{}");
            take(isThere ? "opt/9.9.9" : "etc");
            expect(start("linux.sh", ["update"])).toEqual({ status: 1, stderr: "Stopped: https://maze.test/pkg/maze-9.9.9.tgz could not be downloaded. Nothing was changed.\n" });
            expect([has("opt/.new"), has("opt/cantic-maze")]).toEqual([false, isThere]);
        }
    });

    it("keeps what its owner has set there, and says who may guard with whom", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        const file = `/etc/cantic-maze/${HOST}.env`;
        await main(["server", "alone", HOST], it);
        const theirs = "# Ours, not theirs.\nCANTIC_HUNT=watch\nCANTIC_NEVER=/api/hooks/\n";
        server.put(file, `${server.text(file)}${theirs}`);
        expect(await main(["server", "update"], it)).toBe(0);
        // Brought up to date it goes on by itself. Nobody is signed up who did not ask for it.
        expect([standingOn(server)[0].number, it.calls.filter((call) => !call.startsWith("/v1/count"))]).toEqual([ALONE, []]);
        expect(it.text()).toContain("It goes on guarding by itself, as before.");
        expect(server.text(file)).toMatch(/^MAZE_HERE=\w+\nMAZE_SIGN=\S+\nMAZE_BEHIND=nginx\nMAZE_SETTINGS=\S+\nCANTIC_TRUST_PROXY=1\n# Ours, not theirs\.\nCANTIC_HUNT=watch\nCANTIC_NEVER=\/api\/hooks\/\n$/);
        // Asked for without that word, it is signed up from then on, and what was only for being alone is gone.
        expect(await main(["server", HOST], it)).toBe(0);
        expect(server.text(file)).toMatch(new RegExp(`^MAZE_HERE=\\w+\\nMAZE_SIGN=\\S+\\nMAZE_BEHIND=nginx\\nMAZE_SETTINGS=\\S+\\nCANTIC_SITE_KEY=${KEY}\\n# Ours`));
        expect(server.text(file).endsWith(theirs)).toBe(true);
        // And back again.
        expect(await main(["server", "alone", HOST], it)).toBe(0);
        expect([standingOn(server)[0].number, server.text(file).includes("CANTIC_SITE_KEY"), server.text(file).endsWith(`CANTIC_TRUST_PROXY=1\n${theirs}`)]).toEqual([ALONE, false, true]);
    });

    it("shows what it would change, and changes nothing", async () => {
        const its = await open();
        const it = around(its.server);
        expect(await main(["server", HOST, "--dry-run"], it)).toBe(0);
        const text = it.text();
        const port = await portFor(HOST, []);
        expect(text).toContain(`\nThis is all that would change on this server:\n\n  New service cantic-maze-${HOST}.service, for this machine alone, and its files in /opt/cantic-maze and /etc/cantic-maze\n  Change ${SITE}\n`);
        expect(text).toContain(`server 127.0.0.1:${port} max_fails=0;`);
        expect(text.endsWith("Nothing was changed, and nothing was sent anywhere. Run it again without --dry-run to do it.")).toBe(true);
        expect([its.server.text(SITE), it.calls, left(its.server), its.server.ran.filter((line) => /systemctl|reload/.test(line))]).toEqual([its.before, [], [], []]);
    });

    it("may guard by itself, and nobody is signed up", async () => {
        const its = await open();
        const it = around(its.server);
        expect(await main(["server", "alone", HOST], it)).toBe(0);
        expect(it.text()).toContain("Nobody was signed up");
        expect(it.calls.filter((call) => !call.startsWith("/v1/count"))).toEqual([]);
        // Nobody finds out from outside whose word counts there, so it is told.
        expect(its.server.text(`/etc/cantic-maze/${HOST}.env`)).toMatch(/^MAZE_HERE=\w+\nMAZE_SIGN=\S+\nMAZE_BEHIND=nginx\nMAZE_SETTINGS=\S+\nCANTIC_TRUST_PROXY=1\n$/);
        // Where something stands in front of nginx as well, its owner says so there, and that stays.
        const [{ server }, file] = [its, `/etc/cantic-maze/${HOST}.env`];
        server.put(file, server.text(file).replace("CANTIC_TRUST_PROXY=1", "CANTIC_TRUST_PROXY=2"));
        expect(await main(["server", "update"], it)).toBe(0);
        expect(server.text(file)).toMatch(/\nCANTIC_TRUST_PROXY=2\n$/);
        expect(await main(["server", "check"], it)).toBe(0);
        expect(await main(["server", "remove"], it)).toBe(0);
        expect([its.server.text(SITE), left(its.server)]).toEqual([its.before, []]);
    });

    it("leaves what its owner has changed since, and says what to do where it cannot", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        await main(["server", HOST], it);
        server.put(SITE, server.text(SITE).replace("    location / {", "    client_max_body_size 5m;\n    location / {"));
        its.reads();
        expect(await main(["server", "remove"], it)).toBe(0);
        expect(server.text(SITE)).toBe(its.before.replace("    location / {", "    client_max_body_size 5m;\n    location / {"));

        await main(["server", HOST], it);
        const broken = server.text(SITE).replace(/^.*begins\..*\n/m, "");
        server.put(SITE, broken);
        its.reads();
        it.text();
        expect(await main(["server", "remove"], it)).toBe(1);
        expect(it.text()).toBe(`Stopped: In ${SITE}, take out what stands between "# Cantic Maze for ${HOST} begins." and "ends.", and put back what stood there before.`);
        expect([server.text(SITE), its.plugins.length]).toEqual([broken, 1]);
        // Once that is done by hand, the rest goes by itself.
        server.put(SITE, its.before);
        its.reads();
        expect(await main(["server", "remove"], it)).toBe(0);
        expect(left(server)).toEqual([]);
    });

    it("never loses a line that its owner has written among ours, and goes on guarding meanwhile", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        await main(["server", HOST], it);
        const theirs = server.text(SITE).replace(/( *)proxy_next_upstream error;\n/, "$&$1proxy_read_timeout 300s;\n");
        expect(theirs).toContain("proxy_read_timeout 300s;");
        server.put(SITE, theirs);
        its.reads();
        for (const words of [["remove"], ["update"], [HOST]]) {
            it.text();
            const already = server.ran.length;
            expect(await main(["server", ...words], it), words[0]).toBe(1);
            expect(it.text()).toContain(`Stopped: In ${SITE}, somebody has written this between "# Cantic Maze for ${HOST} begins." and "ends.", and it would be lost:\n  proxy_read_timeout 300s;\nTake it out of there`);
            expect([server.text(SITE), its.plugins, server.ran.slice(already).filter((line) => /^systemctl (?!show)/.test(line))]).toEqual([theirs, [`cantic-maze-${HOST}.service`], []]);
        }
        expect(await main(["server", "check"], it)).toBe(0);
        // Written where it stays, it comes along.
        const kept = theirs.replace(/ *proxy_read_timeout 300s;\n/, "").replace("        proxy_set_header Host $host;", "        proxy_set_header Host $host;\n        proxy_read_timeout 300s;");
        server.put(SITE, kept);
        its.reads();
        expect(await main(["server", "update"], it)).toBe(0);
        expect(await main(["server", "remove"], it)).toBe(0);
        expect(server.text(SITE)).toBe(its.before.replace("        proxy_set_header Host $host;", "        proxy_set_header Host $host;\n        proxy_read_timeout 300s;"));
    });

    it("comes out of a file that was made from the one that it was put into", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        await main(["server", HOST], it);
        // As Certbot does with Apache: another door of the same website, with all that was said of it.
        const copy = "/etc/nginx/sites-enabled/shop-le-ssl";
        const made = (text: string): string => text.replace(`listen 127.0.0.1:${its.door};`, "listen 127.0.0.1:1;").replaceAll("cantic_maze_", "cantic_maze_");
        server.put(copy, made(server.text(SITE)));
        its.files.push(copy);
        its.reads();
        it.text();
        expect(await main(["server", "check"], it)).toBe(0);
        expect(await main(["server", "remove"], it)).toBe(0);
        expect([server.text(SITE), server.text(copy)]).toEqual([its.before, made(its.before)]);
    });

    it("goes in front of one whose HTTPS ends at a balancer, and that sends on by itself whoever comes without it", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        const heard = new Set<unknown>();
        its.breaks = { itself: (_at, headers) => (heard.add(headers["x-forwarded-host"]), headers["x-forwarded-proto"] === "https" ? null : { status: 301, text: "", to: `https://${HOST}/` }) };
        expect(await main(["server", HOST], it)).toBe(0);
        expect(it.text()).toContain("4 addresses of yours were compared, and each answers as it did before.");
        expect(standingOn(server)[0].at).toEqual([{ host: "127.0.0.1", port: its.door, isTls: false, saysWho: false, isBehindTls: true }]);
        expect(heard.has(undefined), "at the door it is only told so much").toBe(true);
        expect(await main(["server", "check"], it)).toBe(0);
        expect(await main(["server", "update"], it)).toBe(0);
        expect(await main(["server", "remove"], it)).toBe(0);
        expect(server.text(SITE)).toBe(its.before);
    });

    it("finds out for itself whether a door speaks HTTPS, whatever the settings say of it", async () => {
        const its = await open();
        const secure = its.before.replace(/listen ([^;]+);/, "listen $1 ssl;");
        its.server.put(SITE, secure);
        its.reads();
        const it = around(its.server);
        expect(await main(["server", HOST], it)).toBe(0);
        expect(standingOn(its.server)[0].at).toEqual([{ host: "127.0.0.1", port: its.door, isTls: false, saysWho: false }]);
        expect(await main(["server", "remove"], it)).toBe(0);
        expect(its.server.text(SITE)).toBe(secure);
    });

    it("leaves every letter of a file as it is, also in letters that are not known here", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        const bytes = Buffer.from(its.before.replace("server {", "server { # La tienda de Bego\xf1a"), "latin1");
        fs.writeFileSync(server.at(SITE), bytes);
        its.reads();
        expect(await main(["server", HOST, "--dry-run"], it)).toBe(0);
        expect(it.text()).not.toContain("tienda");
        expect(await main(["server", HOST], it)).toBe(0);
        expect(fs.readFileSync(server.at(SITE)).includes(Buffer.from("Bego\xf1a\n", "latin1"))).toBe(true);
        expect(await main(["server", "update"], it)).toBe(0);
        expect(await main(["server", "remove"], it)).toBe(0);
        expect(fs.readFileSync(server.at(SITE)).equals(bytes)).toBe(true);
    });
});

describe("a website whose newer version listens at another port", () => {
    /** One with the plugin in front of it, and a newer version of it that is up already. was and is are where they listen. */
    async function deployed() {
        const its = await open();
        const [{ server }, was] = [its, its.port];
        its.breaks = { itself: (at, _headers, nth) => (at === "/which" ? { status: 200, text: `version ${nth}` } : null) };
        const it = around(server);
        expect(await main(["server", HOST], it)).toBe(0);
        it.text();
        const is = await its.startsNewer();
        return { its, server, it, was, is, after: its.before.replace(`:${was}`, `:${is}`) };
    }
    // Whoever deploys it has a program put the new port in the place of the old one: everywhere, or only in the line that they know, which is our remark by now. Or somebody does it by hand, and sees only what is no remark.
    const [ALL, REMARK, ACTIVE] = [":PORT\\b", "(?<=Before: proxy_pass http://127\\.0\\.0\\.1):PORT\\b", "(?<=server 127\\.0\\.0\\.1):PORT\\b"];
    const write = (its: Website, where: string, was: number, is: number) => {
        const had = its.server.text(SITE);
        const text = had.replace(new RegExp(where.replace("PORT", String(was)), "g"), `:${is}`);
        expect(text).not.toBe(had);
        its.server.put(SITE, text);
        its.reads();
    };

    it("has its visitors from that moment on, wherever in the settings that is written, though the older one ends at once", async () => {
        for (const where of [ALL, REMARK, ACTIVE]) {
            const { its, was, is } = await deployed();
            expect(await visit(its), where).toBe("200 version 1");
            write(its, where, was, is);
            await its.endsOlder();
            expect(await Promise.all(Array.from({ length: 5 }, () => visit(its))), where).toEqual(Array.from({ length: 5 }, () => "200 version 2"));
        }
    });

    it("needs nothing more where all of the settings say so", async () => {
        const { its, server, it, was, is, after } = await deployed();
        write(its, ALL, was, is);
        await its.endsOlder();
        expect(await main(["server", "check"], it)).toBe(0);
        expect(it.text()).not.toContain("listens at");
        expect(await main(["server", "update"], it)).toBe(0);
        expect(it.text()).toContain("It took the place of the older one, and the settings of nginx stay as they were.");
        expect([standingOn(server)[0].place, await visit(its)]).toEqual([`http://127.0.0.1:${is}`, "200 version 2"]);
        expect(await main(["server", "remove"], it)).toBe(0);
        expect(server.text(SITE)).toBe(after);
    });

    it("is put right by an update where only a part of them says so, and until then the check tells of it", async () => {
        for (const where of [REMARK, ACTIVE]) {
            const { its, server, it, was, is, after } = await deployed();
            write(its, where, was, is);
            await its.endsOlder();
            expect(await main(["server", "check"], it), where).toBe(2);
            expect(it.text()).toBe(`${HOST}\nConnected. 13 entrances are armed.\nEvery address that was tried reaches the plugin: your pages, the sign-in and the API.\n\nYour website listens at http://127.0.0.1:${is} by now, and Cantic Maze goes along. But the settings of nginx still name http://127.0.0.1:${was} as well, and it would send your visitors there if Cantic Maze ever stopped. To put that right:\n  ${COMMAND} update ${HOST}`);

            const had = server.text(SITE);
            expect(await main(["server", "update", "--dry-run"], it)).toBe(0);
            expect(it.text()).toBe(`Your website listens at http://127.0.0.1:${is} by now, and the settings of nginx still name http://127.0.0.1:${was} as well.\n\nThis is all that would change on this server: Cantic Maze would be taken out of ${SITE}, and put in there anew for http://127.0.0.1:${is}.\n\nNothing was changed. Run it again without --dry-run to do it.`);
            expect(server.text(SITE)).toBe(had);

            expect(await main(["server", "update"], it)).toBe(0);
            expect(it.text()).toContain(`Your website listens at http://127.0.0.1:${is} by now, and the settings of nginx still named http://127.0.0.1:${was} as well. So Cantic Maze was taken out of them, and is put in anew.\nnginx hands visitors of ${HOST} to http://127.0.0.1:${is}.\n`);
            expect([server.text(SITE).includes(`:${was}`), standingOn(server)[0].files, its.plugins]).toEqual([false, [{ file: SITE, before: after, after: server.text(SITE) }], [`cantic-maze-${HOST}.service`]]);
            expect([await visit(its), await main(["server", "check"], it)]).toEqual(["200 version 2", 0]);
            expect(it.text()).not.toContain("listens at");
            expect(await main(["server", "remove"], it)).toBe(0);
            expect(server.text(SITE)).toBe(after);
        }
    });

    it("is where that was written last, also where it is done in another way each time", async () => {
        // Whether the plugin runs, and has seen it all, or was stopped meanwhile.
        for (const isStopped of [false, true]) {
            const { its, server, it, was, is } = await deployed();
            write(its, ALL, was, is);
            await its.endsOlder();
            expect(await visit(its)).toBe("200 version 2");
            // The two ports take turns, and this time only the line that they know is changed. What the settings say now is what they would say where somebody had changed all but that line the first time.
            await its.startsNewer(was);
            write(its, REMARK, is, was);
            await its.endsOlder();
            expect(await Promise.all(Array.from({ length: 5 }, () => visit(its)))).toEqual(Array.from({ length: 5 }, () => "200 version 3"));
            if (isStopped) {
                server.run(["systemctl", "stop", `cantic-maze-${HOST}.service`]);
                await inTime(async () => expect(await visit(its)).toBe("502 Bad Gateway"));
            }
            expect(await main(["server", "check"], it)).toBe(2);
            const said = `Your website listens at http://127.0.0.1:${was} by now, and Cantic Maze goes along. But the settings of nginx still name http://127.0.0.1:${is} as well`;
            expect(it.text().includes(said)).toBe(!isStopped);
            expect(await main(["server", "update"], it)).toBe(0);
            expect(it.text()).toContain(`Your website listens at http://127.0.0.1:${was} by now, and the settings of nginx still named http://127.0.0.1:${is} as well. So Cantic Maze was taken out of them, and is put in anew.\n`);
            expect([server.text(SITE).includes(`:${is}`), await visit(its), await main(["server", "check"], it)]).toEqual([false, "200 version 3", 0]);
            expect(await main(["server", "remove"], it)).toBe(0);
            expect([server.text(SITE), left(server)]).toEqual([its.before, []]);
        }
    });

    it("is not touched as long as nobody answers there: it may have yet to start, or somebody has mistyped that", async () => {
        const nobody = await new Promise<number>((resolve) => {
            const one = http.createServer().listen(0, "127.0.0.1", () => {
                const { port } = one.address() as AddressInfo;
                one.close(() => resolve(port));
            });
        });
        const SAID = `The settings of nginx name http://127.0.0.1:${nobody} for your website by now, and it does not answer there. Start it there, or put the right place into them`;
        for (const where of [ALL, REMARK, ACTIVE]) {
            const { its, server, it, was } = await deployed();
            write(its, where, was, nobody);
            const [had, already] = [server.text(SITE), server.ran.length];
            expect(await main(["server", "check"], it), where).toBe(2);
            expect(it.text().endsWith(`reaches the plugin: your pages, the sign-in and the API.\n\n${SAID}. Until then your visitors go where they went before.`)).toBe(true);
            if (where !== ALL) {
                for (const words of [["update"], ["update", "--dry-run"]]) {
                    expect(await main(["server", ...words], it), where).toBe(1);
                    expect(it.text()).toBe(`Stopped: ${SAID}, and run this again. Nothing was changed.`);
                }
            }
            if (where === ALL) {
                expect(await main(["server", "update"], it)).toBe(1);
                expect(it.text().endsWith(`\nStopped: Your website does not answer at http://127.0.0.1:${nobody} just now. Start it, and run this again. Nothing was changed.`)).toBe(true);
            }
            // Nobody is to lose their website by taking ours out. What its owner wrote themselves stays as they have it, and what is ours goes.
            expect(await main(["server", "remove"], it), where).toBe(where === ACTIVE ? 0 : 1);
            if (where === ACTIVE) {
                expect([server.text(SITE), left(server)]).toEqual([its.before, []]);
            } else {
                expect(it.text()).toBe(`Stopped: ${SAID}, and run this again. Nothing was changed.`);
                expect([server.text(SITE), server.ran.slice(already).filter((line) => /^systemctl (?!show)/.test(line))]).toEqual([had, []]);
            }
            expect(await visit(its)).toBe("200 version 1");
        }
    });

    it("can always be left alone where it answers nowhere", async () => {
        for (const where of [ALL, REMARK, ACTIVE]) {
            const { its, server, it, was, is, after } = await deployed();
            write(its, where, was, is);
            await its.endsAll();
            expect(await main(["server", "check"], it), where).toBe(2);
            expect(it.text()).not.toContain("Until then");
            expect(await findsNobody(its), where).toBe("502 Bad Gateway");
            expect(await main(["server", "check"], it), where).toBe(2);
            expect(it.text()).toBe(`${HOST}\nThe settings of nginx name http://127.0.0.1:${is} for your website by now, and it does not answer there. Start it there, or put the right place into them.`);
            expect(await main(["server", "remove"], it), where).toBe(0);
            expect([server.text(SITE), left(server)], where).toEqual([where === ACTIVE ? its.before : after, []]);
        }
    });

    it("keeps its visitors where the rest does not go well, and is told that nobody looks at them", async () => {
        const { its, server, it, was, is, after } = await deployed();
        write(its, REMARK, was, is);
        await its.endsOlder();
        // It goes on with what is in there already, and only takes nothing new.
        const starts = server.says["systemctl restart"] as (words: string[]) => string;
        server.says["systemctl restart"] = (words) => ((its.breaks.refuses = "with"), starts(words));
        expect(await main(["server", "update"], it)).toBe(1);
        const text = it.text();
        expect(text).toContain("\nStopped: nginx does not accept what was put into its settings");
        expect(text).toMatch(/\nUntil this has run through, nginx sends your visitors straight to your website, and Cantic Maze sees none of them\.$/);
        expect([server.text(SITE), await visit(its)]).toEqual([after, "200 version 2"]);
        server.says["systemctl restart"] = starts;
        delete its.breaks.refuses;
        expect(await main(["server", "update"], it)).toBe(0);
        expect([await visit(its), its.plugins, server.text(SITE).includes("Cantic Maze")]).toEqual(["200 version 2", [`cantic-maze-${HOST}.service`], true]);
        expect(await main(["server", "remove"], it)).toBe(0);
        expect([server.text(SITE), left(server)]).toEqual([after, []]);
    });
});

describe("where somebody else is at work in the same settings", () => {
    it("their change stays, and nothing of ours is written over it", async () => {
        const its = await open();
        const { server } = its;
        const [it, starts] = [around(server), server.says["systemctl restart"] as (words: string[]) => string];
        const theirs = `${its.before}# theirs\n`;
        server.says["systemctl restart"] = (words) => (server.put(SITE, theirs), starts(words));
        expect(await main(["server", HOST], it)).toBe(1);
        expect(it.text()).toContain(`\nStopped: Somebody else has changed ${SITE} meanwhile. Run this again once they are done\nSo all of it was taken back, and your website is as it was.`);
        expect([server.text(SITE), its.plugins, left(server)]).toEqual([theirs, [], []]);
    });

    it("only what is ours is taken back, where they wrote into it after us", async () => {
        const its = await open();
        const { server } = its;
        const [it, reloads] = [around(server), server.says["systemctl reload nginx.service"] as () => string];
        its.breaks.withIt = () => ({ status: 500, text: "broken" });
        let isFirst = true;
        server.says["systemctl reload nginx.service"] = () => {
            if (isFirst) {
                server.put(SITE, `${server.text(SITE)}# theirs\n`);
                isFirst = false;
            }
            return reloads();
        };
        expect(await main(["server", HOST], it)).toBe(1);
        expect([server.text(SITE), its.plugins, left(server)]).toEqual([`${its.before}# theirs\n`, [], []]);
    });
});

describe("where something goes wrong on the way, all of it is taken back", () => {
    const ITS_WEBSITE = "\nSo all of it was taken back, and your website is as it was.";
    it.each([
        ["nginx refuses it", { refuses: "with" }, `nginx does not accept what was put into its settings:\n  nginx: [emerg] unknown directive in ${SITE}:3\n  nginx: configuration file /etc/nginx/nginx.conf test failed`],
        ["nginx cannot be told", { cannotReload: true }, "nginx could not be told to read its settings anew:\n  Job for nginx.service failed."],
        ["nginx says yes and goes on as before", { isDeaf: true }, `Visitors of ${HOST} do not come by Cantic Maze, although nginx was told so`],
        ["visitors find the website broken by then", { withIt: () => ({ status: 500, text: "" }) }, `Visitors of ${HOST} do not come by Cantic Maze, although nginx was told so`],
        ["systemd does not know how", { systemdSays: "Failed to enable unit: Read-only file system" }, "systemd does not start it:\n  Failed to enable unit: Read-only file system"],
        ["the plugin falls over", { endsWith: [1] }, "Cantic Maze could not be started on this machine:\n  Started it.\n  It fell over."],
        ["the website answers otherwise through it", { throughIt: (at) => (at === "/about" ? { status: 403, text: "" } : null) }, "Your website answers otherwise through Cantic Maze:\n  /about answered 200 before, and now 403"],
        ["another file comes through it", { throughIt: (at) => (at === "/style.css" ? { status: 200, text: "another" } : null) }, "Your website answers otherwise through Cantic Maze:\n  /style.css answered the same each time before, and now with another content"],
        ["the website answers otherwise once it is there", { withIt: (at) => (at === "/style.css" ? { status: 200, text: "another" } : null) }, "Your website answered otherwise with Cantic Maze in front of it:\n  /style.css answered the same each time before, and now with another content"],
        // On a busy server that takes a while, and whoever comes by the old settings finds nothing wrong.
        ["the same, while nginx still has somebody at work who goes by its old settings", { lingers: 24, withIt: (at) => (at === "/style.css" ? { status: 200, text: "another" } : null) }, "Your website answered otherwise with Cantic Maze in front of it:\n  /style.css answered the same each time before, and now with another content"],
    ] as [string, Breaks, string][])("%s", async (_what, breaks, why) => {
        const its = await open();
        const it = around(its.server);
        its.breaks = breaks;
        expect(await main(["server", HOST], it)).toBe(1);
        expect(it.text().split("Stopped: ")[1]).toBe(why + ITS_WEBSITE);
        expect([its.server.text(SITE), its.plugins, left(its.server)]).toEqual([its.before, [], []]);
        // It is told so as well, wherever it was told anything before.
        its.breaks = {};
        expect(await main(["server", HOST], it), "and once that is put right it goes in").toBe(0);
        expect(it.calls.filter((call) => call.startsWith("/v1/sites")), "as the same website").toHaveLength(1);
    });

    it("also where it stood there before: then the older one goes on", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        await main(["server", HOST], it);
        const was = [server.text(SITE), server.text(UNIT), server.text(`/etc/cantic-maze/${HOST}.env`), server.text(`/etc/cantic-maze/${HOST}.json`)];
        its.breaks = { throughIt: () => ({ status: 500, text: "" }) };
        it.text();
        expect(await main(["server", "update"], it)).toBe(1);
        expect(it.text()).toContain("Your website answers otherwise through Cantic Maze:\n  / answered 200 before, and now 500");
        its.breaks = {};
        expect([server.text(SITE), server.text(UNIT), server.text(`/etc/cantic-maze/${HOST}.env`), server.text(`/etc/cantic-maze/${HOST}.json`)]).toEqual(was);
        expect(await main(["server", "check"], it)).toBe(0);
    });

    it("puts right what the older one did wrong", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        await main(["server", HOST], it);
        // By now something in a file of theirs does not get through it.
        its.breaks = { throughIt: (at) => (at === "/style.css" ? { status: 500, text: "" } : null) };
        server.run(["systemctl", "restart", `cantic-maze-${HOST}.service`]);
        its.breaks = {};
        expect(await main(["server", "update"], it)).toBe(0);
        expect(it.text()).toContain("4 addresses of yours were compared, and each answers as it did before.");
    });

    it("tells the web server only what is new, and takes back just that", async () => {
        const its = await open();
        const { server } = its;
        const it = around(server);
        await main(["server", HOST], it);
        // An older one had other words there.
        const older = server.text(SITE).replace("It looks at every visitor first.", "It sees everybody first.");
        expect(older).not.toBe(server.text(SITE));
        const newest = server.text(SITE);
        server.put(SITE, older);
        its.reads();
        its.breaks = { cannotReload: true };
        it.text();
        expect(await main(["server", "update"], it)).toBe(1);
        expect(it.text()).toContain("nginx could not be told to read its settings anew");
        expect([server.text(SITE), its.plugins.length]).toEqual([older, 1]);
        its.breaks = {};
        expect(await main(["server", "check"], it)).toBe(0);
        const already = server.ran.length;
        expect(await main(["server", "update"], it)).toBe(0);
        expect([server.text(SITE), server.ran.slice(already).filter((line) => /reload nginx/.test(line)).length]).toEqual([newest, 1]);
        // What stood there before any of it is still known.
        expect(await main(["server", "remove"], it)).toBe(0);
        expect(server.text(SITE)).toBe(its.before);
    });

    it("does without a room of its own where the machine lets no service have one", async () => {
        const its = await open();
        its.breaks = { endsWith: [226, 0] };
        // systemd says so of the first try alone.
        const says = its.server.says["systemctl show -p ExecMainStatus --value"];
        let nth = 0;
        its.server.says["systemctl show -p ExecMainStatus --value"] = () => (nth++ === 0 ? "226" : (says as () => string)());
        its.breaks = { endsWith: [226] };
        its.server.says["systemctl restart"] = ((starts) => (words: string[]) => {
            const said = (starts as (words: string[]) => string)(words);
            its.breaks = {};
            return said;
        })(its.server.says["systemctl restart"]);
        expect(await main(["server", HOST], around(its.server))).toBe(0);
        expect(its.server.text(UNIT)).toMatch(/\nUser=nobody\n/);
        expect(its.server.text(UNIT)).not.toContain("DynamicUser");
    });
});

describe("what is said before anything is done", () => {
    /** What it says of a server, and that nothing was done there. The service hears no more than whether it knows a key that was typed. */
    async function says(server: StandIn | undefined, ...words: string[]): Promise<string> {
        const it = around(server);
        const before = server?.has(SITE) === true ? server.text(SITE) : "";
        expect(await main(["server", ...words], it)).toBe(1);
        expect(it.calls).toEqual(words.includes("--key") ? ["/v1/known/0"] : []);
        if (server !== undefined) {
            expect([server.has(SITE) ? server.text(SITE) : "", left(server), server.ran.filter((line) => line.startsWith("systemctl"))]).toEqual([before, [], []]);
        }
        return it.text();
    }

    it("is for the server alone, and for whoever may do everything there", async () => {
        const line = "This is for the Linux server that your website runs on. Run this line there:\n  curl -fsSL https://maze.cantic.ai/linux.sh | sh -s -- ";
        expect(await says(undefined, HOST)).toBe(`${line}${HOST}`);
        expect(await says(undefined, "remove", HOST)).toBe(`${line}remove ${HOST}`);
        expect(await says(undefined, "alone", HOST)).toBe(`${line}alone ${HOST}`);
        const { server } = await open();
        server.isRoot = false;
        expect(await says(server)).toBe(`${line}yourwebsite.com`);
    });

    it("needs a machine that can do it", async () => {
        const { server } = await open();
        server.put("/proc/meminfo", "MemAvailable:     90000 kB\n");
        expect(await says(server, HOST)).toBe("Stopped: This machine has only 88 MB of memory left, and Cantic Maze needs 200. Your website would be in danger. Nothing was changed.");
        fs.rmSync(server.at("/run/systemd"), { recursive: true });
        expect(await says(server, HOST)).toBe("Stopped: This machine is not run by systemd, which would keep Cantic Maze running. Nothing was changed.");
    });

    it("needs a web server that knows the website", async () => {
        const { server } = await open(`${HOST} www.${HOST}`);
        expect(await says(server, "other.acme-store.com")).toBe(`Stopped: nginx knows no website by the name other.acme-store.com. It knows: ${HOST}, www.${HOST}. Run this again with one of these.`);
        const bare = new StandIn();
        closes.push(() => bare.gone());
        expect(await says(bare, HOST)).toBe("Stopped: neither nginx nor Caddy nor Apache runs on this machine. Here is how to do it by hand:\n  https://github.com/vzdr/cantic-maze/blob/main/docs/any-language.md#on-a-server-without-docker");
        bare.runs({ exe: "/usr/sbin/nginx", words: ["nginx: master process nginx"], room: "pid:[2]" });
        expect(await says(bare, HOST)).toContain("your web server runs in a container here, and is set up where that is described");
    });

    it("sends a website in PHP where that is done, and says of files alone what there is", async () => {
        const its = await open();
        const { server } = its;
        server.put(SITE, its.before.replace(/proxy_pass .*;/, "fastcgi_pass unix:/run/php.sock;"));
        its.reads();
        const inPhp = "Stopped: it runs on PHP, and nginx hands it over by FastCGI. There it takes one file, and the rest goes by itself. Get the file";
        expect(await says(server, HOST)).toBe(`${inPhp} at https://maze.cantic.ai: type its address there, and put it into your website's folder.`);
        expect(await says(server, HOST, "--key", KEY)).toBe(`${inPhp} on your website's private page, and put it into your website's folder.`);
        server.put(SITE, its.before.replace(/proxy_pass .*;/, "root /srv/shop;\n        fastcgi_pass unix:/run/php.sock;"));
        server.put("/srv/shop/index.php", "<?php\n");
        its.reads();
        expect(await says(server, HOST)).toBe(`${inPhp} at https://maze.cantic.ai: type its address there, and put it into /srv/shop.`);
        server.put("/srv/shop/wp-config.php", "<?php\n");
        server.put("/srv/shop/wp-includes/version.php", "<?php\n");
        server.put("/srv/shop/wp-load.php", "<?php\n");
        expect(await says(server, HOST)).toBe("Stopped: It is a WordPress, and that takes Cantic Maze as a plugin, like any other. Get the file at https://maze.cantic.ai: type its address there, and upload it in your WordPress. Nothing is needed on this server.");
        server.put(SITE, its.before.replace(/proxy_pass .*;/, "root /srv/shop;"));
        its.reads();
        expect(await says(server, HOST)).toBe("Stopped: nginx answers with files alone, and there is no program behind it. Where it stands behind Cloudflare it can be put in front of it there. Your website's private page has the button for that.");
    });

    it("leaves a web server alone that is not in order, or has not read what its files say", async () => {
        const its = await open();
        its.breaks = { refuses: "without" };
        expect(await says(its.server, HOST)).toBe(`Stopped: nginx does not accept its own settings as they are now, so they were left alone:\n  nginx: [emerg] unknown directive in ${SITE}:3\n  nginx: configuration file /etc/nginx/nginx.conf test failed`);
    });

    it("is that the website is down, where it is", async () => {
        const its = await open();
        const [it, SAID] = [around(its.server), `Your website does not answer at http://127.0.0.1:${its.port} just now. Start it.`];
        expect(await main(["server", HOST], it)).toBe(0);
        it.text();
        await its.endsAll();
        expect(await main(["server", "check"], it)).toBe(2);
        expect(it.text()).toBe(`${HOST}\nConnected. 13 entrances are armed.\nEvery address that was tried reaches the plugin: your pages, the sign-in and the API.\n\n${SAID}`);
        expect(await findsNobody(its)).toBe("502 Bad Gateway");
        expect(await main(["server", "check"], it)).toBe(2);
        expect(it.text()).toBe(`${HOST}\n${SAID}`);
    });

    it("needs the website itself to be there", async () => {
        const its = await open();
        its.server.put(SITE, its.before.replace(/proxy_pass .*;/, "proxy_pass http://127.0.0.1:1;"));
        its.reads();
        expect(await says(its.server, HOST)).toMatch(/Stopped: Your website does not answer at http:\/\/127\.0\.0\.1:1 just now\. Start it, and run this again\. Nothing was changed\.$/);
    });

    it("knows none that it stands in front of", async () => {
        const { server } = await open();
        for (const word of ["check", "remove", "open", "update"]) {
            expect(await says(server, word)).toBe("Stopped: Cantic Maze stands in front of no website on this server. Put it there first:\n  curl -fsSL https://maze.cantic.ai/linux.sh | sh -s -- yourwebsite.com");
        }
        expect(await says(server, "check", "other.acme-store.com")).toBe("Stopped: Cantic Maze stands in front of no website on this server. Put it there first:\n  curl -fsSL https://maze.cantic.ai/linux.sh | sh -s -- other.acme-store.com");
    });
});

describe("two websites on one server", () => {
    const OTHER = "other.acme-store.com";
    const two = () => open(HOST, (site, door) => `}\nserver {\n    listen 127.0.0.1:${door};\n    server_name ${OTHER};\n    location / {\n        proxy_pass http://127.0.0.1:${site};\n        proxy_set_header Host $host;\n    }\n`);

    it("are put in with one line, and taken out one by one", async () => {
        const its = await two();
        const it = around(its.server);
        expect(await main(["server", HOST, OTHER], it)).toBe(0);
        expect(standingOn(its.server).map(({ name }) => name)).toEqual([OTHER, HOST]);
        it.text();
        expect(await main(["server", "remove"], it)).toBe(1);
        expect(it.text()).toBe(`Stopped: Say which one:\n  ${COMMAND} remove ${OTHER}\n  ${COMMAND} remove ${HOST}`);
        expect(await main(["server", "remove", HOST], it)).toBe(0);
        expect(its.server.text(SITE)).toContain(`# Cantic Maze for ${OTHER} begins.`);
        expect(its.server.text(SITE)).not.toContain(`# Cantic Maze for ${HOST} begins.`);
        // What starts the other one stays.
        expect([standingOn(its.server).length, its.plugins]).toEqual([1, [`cantic-maze-${OTHER}.service`]]);
        it.text();
        expect(await main(["server", "check", HOST], it)).toBe(1);
        expect(it.text()).toBe(`Stopped: Cantic Maze does not stand in front of ${HOST} on this server. It stands in front of ${OTHER}.`);
        expect(await main(["server", "remove", `https://${OTHER}/`], it)).toBe(0);
        expect([its.server.text(SITE), left(its.server)]).toEqual([its.before, []]);
    });

    it("where one of them does not go well, the other does all the same", async () => {
        const its = await two();
        const it = around(its.server);
        expect(await main(["server", "nobody.acme-store.com", HOST], it)).toBe(1);
        expect(it.text()).toMatch(/^Stopped: nginx knows no website by the name nobody\.acme-store\.com\.[^]*\nConnected\. 13 entrances are armed\./);
        expect(standingOn(its.server).map(({ name }) => name)).toEqual([HOST]);
    });
});

describe("what systemd is told", () => {
    const standing = { name: `${HOST}:8443`, number: "cs_1", webServer: "nginx", place: "http://127.0.0.1:3000", port: 20001, word: "w", at: [], files: [] };
    const found = (more: Partial<Handing> = {}, worksAs = "www-data", signLabel = "") => ({ name: standing.name, server: { worksAs, signLabel } as never, handing: { called: "", ...more } as Handing });
    const program = ["/opt/cantic-maze/node-v24/bin/node", `/opt/cantic-maze/${VERSION}/dist/cli.js`];
    const saysOf = (text: string, name: string): string | undefined => new RegExp(`^${name}=(.*)$`, "m").exec(text)?.[1];

    it("is to keep it running, with nothing more than it needs", () => {
        const text = unitOf(standing, found(), program, false);
        expect(text).toBe(`# Cantic Maze in front of ${HOST}:8443. To take it out again: ${COMMAND} remove ${HOST}:8443
[Unit]
Description=Cantic Maze in front of ${HOST}:8443
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0

[Service]
ExecStart=/opt/cantic-maze/node-v24/bin/node /opt/cantic-maze/${VERSION}/dist/cli.js front cs_1 http://127.0.0.1:3000 --port 20001 --host 127.0.0.1
EnvironmentFile=/etc/cantic-maze/${HOST}_8443.env
Restart=always
RestartSec=1
RuntimeDirectory=cantic-maze-${HOST}_8443
NoNewPrivileges=yes
OOMScoreAdjust=500
DynamicUser=yes
ProtectClock=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
PrivateDevices=yes
RestrictSUIDSGID=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK
CapabilityBoundingSet=
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
`);
    });

    it("has a web server that SELinux holds see the plugin's sign", () => {
        const { folder } = signOf(standing.name);
        const text = unitOf(standing, found({}, "caddy", "httpd_var_run_t"), program, false);
        // Once the folder is there and before anything is in it. Only root may do it, and where it cannot be done the plugin starts all the same.
        expect(text).toContain(`\nRuntimeDirectory=${folder.replace("/run/", "")}\nExecStartPre=+-/usr/bin/chcon -t httpd_var_run_t ${folder}\n`);
    });

    it("has it work as the web server does where the website listens at a file", () => {
        const text = unitOf({ ...standing, place: "unix:/run/my shop/100%.sock" }, found(), program, false);
        expect([saysOf(text, "User"), saysOf(text, "DynamicUser"), saysOf(text, "PrivateTmp")]).toEqual(["www-data", undefined, "no"]);
        // systemd reads some letters in a way of its own.
        expect(saysOf(text, "ExecStart")).toContain(' cs_1 "unix:/run/my shop/100%%.sock" --port');
    });

    it("is told the name that Apache calls the website by", () => {
        expect(saysOf(unitOf(standing, found({ called: "localhost:3000" }), program, false), "ExecStart")).toMatch(/ --host 127\.0\.0\.1 --called localhost:3000$/);
    });
});

it("a website has the same port each time, unless something else has it", async () => {
    const port = await portFor(HOST, []);
    expect([port >= 20_000 && port < 30_000, await portFor(HOST, [])]).toEqual([true, port]);
    expect(await portFor(HOST, [{ port } as never])).toBe(port + 1);
    const server = (await import("node:net")).createServer().listen(port, "127.0.0.1");
    closes.push(() => new Promise((resolve) => server.close(resolve)));
    await new Promise((resolve) => server.once("listening", resolve));
    expect(await portFor(HOST, [])).toBe(port + 1);
});
