import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";

import { asOneLine, copyAt, main, parse, setEnv, specAt, type Surroundings, USAGE } from "../src/cli.js";
import { inStyle } from "../src/code.js";
import { DEFAULT_ENDPOINT, VERSION } from "../src/core.js";
import { ignores } from "../src/folders.js";
import { markOf } from "../src/kept.js";
import { keysOfMany, keysSetIn, numberOf } from "../src/keys.js";
import { SHUT } from "../src/php.js";
import { detect } from "../src/project.js";
import { patternOf, whereOf } from "../src/where.js";
import * as wiring from "../src/wiring.js";
import { handedOut } from "./handed-out.js";
import { configIn, isFrontFile, matchersFor, type Matchers, NEXT_MATCHER, notSeenBy, tunnelsFile } from "../src/wiring.js";

const KEY = "cd_0123456789abcdef";
const OWNER = "https://maze.cantic.ai/s/co_made-up-for-tests";
/** What the website goes by in its own code, where nothing is a secret. */
const NUMBER = await numberOf(KEY);
// The files as the installer writes them for the website with that key.
const nextFile = (name: "proxy" | "middleware", inNode = false, matcher = NEXT_MATCHER) => wiring.nextFile(name, inNode, matcher, NUMBER);
const frontFile = (name: "proxy" | "middleware", own: string, everywhere: boolean, inNode = false, theirs?: unknown[], matchers?: Matchers) => wiring.frontFile(name, own, everywhere, inNode, theirs, matchers, NUMBER);
const frontFor = (file: string, own: string, content: string, endsLive: boolean) => wiring.frontFor(file, own, content, endsLive, NUMBER);
/** A maze service of somebody's own. It does not go to websites with their key: there it is set by hand, and saved in the website's folder for this computer. */
const OWN_SERVICE = "https://maze.own.example";
const AT_OWN = ["--endpoint", OWN_SERVICE];
/** What is installed: this very version, by its name, from the public registry. */
const SPEC = `@cantic/maze@${VERSION}`;
/** The start of a line that runs the installer: the newest there is. */
const RUN = "npx @cantic/maze@latest";
/** A package by an address of ours: newer package managers do not take one from there at all. */
const BY_ADDRESS = /maze\.cantic\.ai\/pkg/;

let folders: string[] = [];

afterEach(() => {
    folders.forEach((folder) => fs.rmSync(folder, { recursive: true, force: true }));
    folders = [];
});

/** Makes a website's code folder with the given files. */
function project(files: Record<string, string>): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-cli-site-"));
    folders.push(dir);
    for (const [name, content] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
        fs.writeFileSync(path.join(dir, name), content);
    }
    return dir;
}

const pkg = (deps: Record<string, string>, extra: Record<string, unknown> = {}) => JSON.stringify({ name: "site", dependencies: deps, ...extra });
const file = (dir: string, name: string) => fs.readFileSync(path.join(dir, name), "utf8");

interface Fake extends Surroundings {
    lines: string[];
    /** The addresses that were opened in the person's browser. */
    opened: string[];
    waited: number[];
    /** isInstalled is whether the service was told with it that the plugin is in the website's code. */
    calls: { url: string; method: string; auth: string | null; body: unknown; isInstalled: boolean }[];
    /** The keys that somebody has typed, as the service was asked about them, and whether it knows none of them. */
    typed: string[];
    isUnknown: boolean;
    ran: { command: string; args: string[]; cwd: string; isLast: boolean }[];
    connected: boolean;
    /** What the service says when asked whether the website is connected, when not the usual. */
    checks: Record<string, unknown>[];
    /** Whether the package manager gets a package: always, never, or only what comes from one place. */
    installWorks: boolean | ((from: string) => boolean | "missing");
    answer: string | null;
    enrollStatus: number;
    /** What the service says websites should install; left out by a service that does not say. */
    servicePackage: string | undefined;
    /** Whether there is somebody at the service who writes to whoever wants help, and what it says to an address that is left. */
    help?: boolean;
    helpAnswer: () => Response;
    /** Where the website sends whoever asks for it, if it does. */
    leadsTo?: string;
    /** What it was asked for, and the beginnings of the addresses where nothing answers. */
    visits: string[];
    refuses: string[];
    /** What the public registry says when it is asked for this version. */
    registry: (url: string) => Response;
    /** What the service sees at the website's address. */
    look: { best?: string };
    /** What the service hands out under /pkg/: the plugin for PHP. */
    handsOut: (url: string) => Response;
}

function surroundings(cwd: string, endpoint = DEFAULT_ENDPOINT): Fake {
    // The same for the same website, however often the installer is run there, and none of it stays: what an earlier run had left was once taken for what is kept.
    const ownFolder = path.join(cwd, "..", `${path.basename(cwd)}-home`);
    folders.push(ownFolder);
    const fake: Fake = {
        cwd,
        lines: [],
        opened: [],
        home: path.join(ownFolder, "cantic-maze"),
        browse: (address) => void fake.opened.push(address),
        isWatched: false,
        node: "24.1.0",
        waited: [],
        wait: async (ms) => void fake.waited.push(ms),
        stay: async () => undefined,
        calls: [],
        typed: [],
        isUnknown: false,
        ran: [],
        connected: false,
        checks: [],
        visits: [],
        refuses: [],
        installWorks: true,
        answer: null,
        enrollStatus: 200,
        servicePackage: copyAt(endpoint),
        helpAnswer: () => Response.json({ open: true }),
        registry: () => Response.json({ version: VERSION }),
        look: {},
        handsOut: () => new Response("", { status: 404 }),
        out: (line) => void fake.lines.push(line),
        ask: async () => fake.answer,
        git: () => null,
        tool: () => null,
        run: (command, args, where, isLast) => {
            fake.ran.push({ command, args, cwd: where, isLast });
            return typeof fake.installWorks === "function" ? fake.installWorks(args.join(" ")) : fake.installWorks;
        },
        fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            const headers = new Headers(init?.headers);
            if (url.startsWith("https://registry.npmjs.org/")) {
                return fake.registry(url);
            }
            if (url.includes("/pkg/")) {
                return fake.handsOut(url);
            }
            if (!url.includes("/v1/")) {
                // The website itself, which is asked by nobody but its owner's own computer. It is where they say.
                fake.visits.push(url);
                if (fake.refuses.some((start) => url.startsWith(start))) {
                    throw new TypeError("fetch failed");
                }
                return Object.defineProperty(new Response("a page"), "url", { value: fake.leadsTo ?? url });
            }
            if (url.endsWith("/v1/known/0")) {
                // Whether it knows a key: that is asked of every one that somebody types.
                fake.typed.push(headers.get("authorization")?.replace("Bearer ", "") ?? "");
                return fake.isUnknown ? Response.json({ error: "unknown site key" }, { status: 401 }) : Response.json({ error: "there is no such list" }, { status: 404 });
            }
            fake.calls.push({ url, method: init?.method ?? "GET", auth: headers.get("authorization"), body: init?.body ? JSON.parse(String(init.body)) : null, isInstalled: headers.get("x-maze-installed") === "1" });
            if (url.endsWith("/v1/sites")) {
                if (fake.enrollStatus !== 200) {
                    return Response.json({ error: "Too many websites were added from your address. Try again in an hour." }, { status: fake.enrollStatus });
                }
                return Response.json({ site: "https://shop.acme-store.com", siteKey: KEY, ownerUrl: OWNER, endpoint, package: fake.servicePackage, help: fake.help });
            }
            if (url.endsWith("/v1/lookup")) {
                return Response.json({ found: true, ...fake.look });
            }
            if (url.endsWith("/v1/help")) {
                return fake.helpAnswer();
            }
            const scripted = fake.checks.shift();
            if (scripted) {
                return Response.json(scripted);
            }
            return Response.json(
                fake.connected
                    ? { connected: true, entrances: 82, building: false, mode: "watch" }
                    : { connected: false, finding: "The website is up, but the plugin did not answer.", entrances: 0, building: false, mode: "watch" },
            );
        }) as typeof fetch,
    };
    return fake;
}

const LAYOUT = `import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Shop" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en">
            <body className="antialiased">
                {children}
            </body>
        </html>
    );
}
`;

/** That layout, with what the installer puts into it. */
const shown = (layout: string, from = "./maze-tunnels") => layout.replace('import "./globals.css";', `import "./globals.css";\nimport { Tunnels } from "${from}";`).replace("{children}\n", "{children}\n                <Tunnels />\n");

/** What an installer before version 0.9.0 made of it. */
const shownBefore = (layout: string) =>
    layout
        .replace('import "./globals.css";', 'import "./globals.css";\nimport { tunnels } from "@cantic/maze/next";')
        .replace("export default function", "export default async function")
        .replace("{children}\n", "{children}\n                <div hidden dangerouslySetInnerHTML={{ __html: await tunnels() }} />\n");

/** What the service was asked for, but for the one question that comes before anybody is signed up: what is at that address (POST /v1/lookup). */
const besidesLooking = ({ calls }: { calls: { url: string }[] }) => calls.filter(({ url }) => !url.endsWith("/v1/lookup"));

describe("reading the command line", () => {
    it("takes the website's address, with or without the word init", () => {
        expect(parse(["init", "shop.acme-store.com"])).toMatchObject({ command: "init", site: "shop.acme-store.com", install: true });
        expect(parse(["shop.acme-store.com"])).toMatchObject({ command: "init", site: "shop.acme-store.com" });
        expect(parse([])).toMatchObject({ command: "init", site: "" });
    });

    it("reads the options", () => {
        expect(parse(["init", "a.com", "--key", KEY, "--endpoint", "http://127.0.0.1:8787", "--dir", "web", "--no-install"])).toMatchObject({
            key: KEY,
            endpoint: "http://127.0.0.1:8787",
            dir: "web",
            install: false,
        });
        expect(parse(["check", "--wait"])).toMatchObject({ command: "check", wait: true });
        expect(parse(["--help"]).command).toBe("help");
        expect(parse(["-v"]).command).toBe("version");
    });

    it("says so when it is given something it does not know", () => {
        expect(() => parse(["init", "--force"])).toThrow("unknown option --force");
        expect(() => parse(["init", "--key"])).toThrow("--key needs a value");
        expect(() => parse(["check", "a.com", "b.com"])).toThrow('unexpected "b.com"');
    });
});

describe("working out what kind of website a folder holds", () => {
    it("knows a WordPress and other websites in PHP, whose plugin is another one", () => {
        const wordpress: Record<string, string>[] = [{ "wp-config.php": "" }, { "wp-content/index.php": "" }, { "wp-load.php": "", "package.json": '{"devDependencies":{"vite":"^7"}}' }];
        for (const files of wordpress) {
            expect(() => detect(project(files))).toThrow("This is a WordPress website.");
        }
        const php: Record<string, string>[] = [{ "composer.json": "{}" }, { artisan: "", "composer.json": "{}", "package.json": '{"devDependencies":{"vite":"^7","laravel-vite-plugin":"^2"}}' }, { "index.php": "" }, { "public/index.php": "" }];
        for (const files of php) {
            expect(() => detect(project(files))).toThrow("This website runs on PHP.");
        }
        // Next.js and Express are what they are, whatever else lies in the folder.
        expect(detect(project({ "composer.json": "{}", "package.json": '{"dependencies":{"next":"16.0.0"}}' })).kind).toBe("next");
        expect(detect(project({ "index.php": "", "package.json": '{"dependencies":{"express":"5"}}' })).kind).toBe("express");
    });

    it("needs a package.json it can read", () => {
        expect(() => detect(project({}))).toThrow("There is no website in ");
        // It is the right folder for all it knows: what this is for, and what there is for any other website.
        expect(() => detect(project({ "manage.py": "", "shop/settings.py": "" }))).toThrow(
            /^There is no website in \S+ that is known here\. Run it in the folder with your website's code, whatever language that is in\.\nTo see it at work on this computer first, with nothing to set up:\n  npx @cantic\/maze@latest demo\nIf you have no code here, as with a WordPress or a shop, add your website on this page\. It finds the way that fits:\n  https:\/\/maze\.cantic\.ai\nIf your website's code is somewhere else, this says how to put the plugin in front of it:\n  npx @cantic\/maze@latest yourwebsite\.com --in-front$/,
        );
        // Many a website in another language has the part that visitors see beside it.
        for (const files of [{ "manage.py": "" }, { "package.json": JSON.stringify({ private: true }), Gemfile: "" }] as Record<string, string>[]) {
            expect(() => detect(project({ ...files, "frontend/package.json": pkg({ next: "16.0.0" }), "docs/package.json": pkg({ vitepress: "1" }) }))).toThrow("This folder holds several packages. Go to the one of your website, and run this again there:\n  cd frontend");
        }
        expect(() => detect(project({ "package.json": "{not json" }))).toThrow("cannot be read");
    });

    it.each([
        ["16.2.7", "proxy.ts", true, false],
        ["^16.0.0", "proxy.js", false, false],
        ["15.3.1", "middleware.ts", true, false],
        ["^14.2.0", path.join("src", "middleware.js"), false, true],
        ["latest", path.join("src", "proxy.ts"), true, true],
    ])("Next.js %s gets %s", (version, expected, typescript, src) => {
        const dir = project({
            "package.json": pkg({ next: version, react: "19" }),
            ...(typescript ? { "tsconfig.json": "{}" } : {}),
            ...(src ? { "src/app/page.tsx": "" } : { "app/page.tsx": "" }),
        });
        expect(detect(dir)).toMatchObject({ kind: "next", file: expected, action: "create", envFile: ".env.local", readsEnvFile: true, installed: false });
    });

    it("goes by the Next.js that is installed, not only the one asked for", () => {
        const dir = project({ "package.json": pkg({ next: "^15.0.0" }), "node_modules/next/package.json": JSON.stringify({ version: "16.1.0" }) });
        expect(detect(dir).file).toBe("proxy.js");
    });

    it("stands in front of a proxy the website already has, and leaves alone what it does not know", () => {
        const as = (content: string, name = "proxy.ts", next = "16.0.0", more = {}) => detect(project({ "package.json": pkg({ next }), [name]: content, ...more }));
        const guard = 'import { NextResponse } from "next/server";\n';
        for (const known of [
            "export function proxy() {}",
            "export async function proxy(request: NextRequest) {}",
            "export const proxy = auth((request) => {});",
            "export default clerkMiddleware();",
            'export { auth as proxy } from "@/auth";',
            'export { default } from "next-auth/middleware";',
            "export const { auth: proxy } = NextAuth(config);",
            'export default function proxy() {}\nexport const config = { matcher: ["/dashboard/:path*"] };',
            'export default guard;\nexport const config: ProxyConfig = {\n  // where\n  matcher: [{ source: "/x", missing: [{ type: "header", key: "purpose" }] }],\n} satisfies ProxyConfig;',
        ]) {
            expect(as(guard + known), known).toMatchObject({ file: "proxy.ts", action: "front", reason: "" });
        }
        expect(as("export function middleware() {}", "src/middleware.ts")).toMatchObject({ file: path.join("src", "middleware.ts"), action: "front" });
        for (const [unknown, why] of [
            ["const nothing = 1;", "already has code of yours in it"],
            ["// export default function proxy() {}", "already has code of yours in it"],
            ['export default guard;\nexport const config = { matcher: PATHS };', "has settings in it that Next.js reads there"],
            ['export default guard;\nexport const config = { matcher: ["/x"], regions: ["fra1"] };', "has settings in it that Next.js reads there"],
            ['export default guard;\nexport const runtime = "nodejs";', "has settings in it that Next.js reads there"],
            ['export default guard;\nexport { config } from "./where";', "has settings in it that Next.js reads there"],
            ['export default guard;\nexport const config = { matcher: "/a{-:b}?" };', "says for which addresses it runs in a way the installer does not know"],
        ]) {
            expect(as(unknown), unknown).toMatchObject({ action: "manual", reason: `proxy.ts ${why}` });
        }
        expect(as("export function proxy() {}", "proxy.ts", "16.0.0", { "proxy.site.ts": "" })).toMatchObject({ action: "manual" });
        const done = project({ "package.json": pkg({ next: "16.0.0", "@cantic/maze": "0.2.0" }), "proxy.ts": nextFile("proxy") });
        expect(detect(done)).toMatchObject({ action: "already", installed: true });
    });

    it("has the older kind of file run in Node where that can be, and where the website has a server of its own", () => {
        const at = (next: string, more = {}) => detect(project({ "package.json": pkg({ next }), ...more })).inNode;
        expect([at("15.5.0"), at("^15.5.31"), at("15.10.0"), at("15.4.9"), at("14.2.35"), at("16.1.0"), at("latest")]).toEqual([true, true, true, false, false, false, false]);
        for (const host of ["vercel.json", "netlify.toml", "wrangler.toml"]) {
            expect(at("15.5.0", { [host]: "" }), host).toBe(false);
        }
        expect(nextFile("middleware", true)).toContain('export const config = {\n    runtime: "nodejs",\n    matcher: [');
        const before = project({ "package.json": pkg({ next: "15.5.0" }), "middleware.js": nextFile("middleware") });
        expect(detect(before)).toMatchObject({ file: "middleware.js", action: "renew", inNode: true });
        expect(detect(project({ "package.json": pkg({ next: "15.5.0" }), "middleware.js": nextFile("middleware", true) }))).toMatchObject({ action: "already" });
    });

    it("runs for every address but the files Next.js hands out, and of those for the source maps", () => {
        // Checked against Next.js 16 itself: a script goes straight out, the map of that script reaches the file.
        expect(nextFile("proxy")).toContain(String.raw`matcher: ["/", "/((?!_next/static|_next/image).*)", "/_next/static/(.*\\.map)"],`);
    });

    it("runs for the start page of every language too, where a website has its languages in its settings", () => {
        // Next.js puts the language in front of each address then, and of the start page nothing is left but that.
        const asNextReadsIt = (JSON.parse(NEXT_MATCHER) as string[]).map((source) => patternOf(`/:nextInternalLocale((?!_next/)[^/.]{1,})${source === "/" ? "" : source}`));
        const isAsked = (address: string) => asNextReadsIt.some((pattern) => pattern.test(address));
        expect(["/en", "/fr", "/en/shop", "/fr/login", "/en/.env"].filter((address) => !isAsked(address))).toEqual([]);
        expect(isAsked("/en/_next/static/chunks/a.js")).toBe(false);
    });

    it("has a website that was set up before that brought up to date, also where the plugin stands in front of its own, and says so when asked", async () => {
        const older = (text: string) => text.replace('["/", ', "[");
        const own = 'export function proxy() {}\nexport const config = { matcher: ["/dashboard/:path*"] };\n';
        const settings = { ".env.local": `CANTIC_SITE_KEY=${KEY}\n`, "next.config.js": 'module.exports = { i18n: { locales: ["en", "fr"], defaultLocale: "en" } };\n', "pages/index.js": "" };
        const deps = { "package.json": pkg({ next: "16.0.0", "@cantic/maze": "^0.9.0" }) };
        for (const [files, now] of [
            [{ "proxy.js": older(nextFile("proxy")) }, nextFile("proxy")],
            [{ "proxy.js": older(frontFile("proxy", "proxy.site.js", false)), "proxy.site.js": own }, frontFile("proxy", "proxy.site.js", false)],
        ] as const) {
            const dir = project({ ...deps, ...settings, ...files });
            const asked = surroundings(dir);
            asked.checks.push({ connected: true, entrances: 82, building: false, mode: "active", unguarded: ["/", "/fr"] });
            expect(await main(["check"], asked)).toBe(2);
            expect(asked.lines.join("\n")).toContain("The plugin's own file in this folder, proxy.js, is an older one that Next.js does not ask about all of them. Bring it up to date, and put your website live:\n  npx @cantic/maze@latest update");
            const around = surroundings(dir);
            expect(await main(["update"], around)).toBe(0);
            expect(around.lines).toContain("Brought proxy.js up to date.");
            expect(file(dir, "proxy.js")).toBe(now);
            const again = surroundings(dir);
            await main(["update"], again);
            expect(again.lines).toContain("proxy.js already has the plugin.");
            // It is not the website's own proxy that is in the way then: there is none, or it is asked after the plugin.
            const last = surroundings(dir);
            last.checks.push({ connected: true, entrances: 82, building: false, mode: "active", unguarded: ["/login"] });
            await main(["check"], last);
            expect(last.lines.join("\n")).toContain("So something in front of your website answers these itself: a web server such as nginx, or a rule at a CDN.");
            expect(last.lines.join("\n")).not.toContain("Usually your own proxy");
        }
        // What the older installer wrote goes as well, without having been brought up to date.
        const untouched = project({ ...deps, "proxy.js": older(frontFile("proxy", "proxy.site.js", false)), "proxy.site.js": own });
        await main(["remove"], surroundings(untouched));
        expect(file(untouched, "proxy.js")).toBe(own);
        // A neighbour that says where it runs in a way that is not known here is left with the file it has.
        const odd = project({ ...deps, ...settings, "proxy.js": older(frontFile("proxy", "proxy.site.js", false)), "proxy.site.js": own.replace("/dashboard/:path*", "/a{-:b}?") });
        expect(await main(["update"], surroundings(odd))).toBe(0);
        expect(file(odd, "proxy.js")).toBe(older(frontFile("proxy", "proxy.site.js", false)));
    });

    it("brings a file an earlier installer wrote up to date, however a formatter laid it out, and no other", () => {
        const earlier = `// Cantic Maze: answers attackers who ask for addresses this website does not have.
// Real visitors never reach it. https://cantic.ai
export { proxy } from "@cantic/maze/next";

export const config = {
    matcher: ["/((?!_next/static|_next/image).*)"],
};
`;
        const untouched = project({ "package.json": pkg({ next: "16.0.0", "@cantic/maze": "0.2.2" }), "proxy.ts": earlier });
        expect(detect(untouched)).toMatchObject({ file: "proxy.ts", action: "renew" });
        const formatted = earlier.replace(/"/g, "'").replace("],\n};", "]\n}").replace("next';", "next'");
        expect(detect(project({ "package.json": pkg({ next: "16.0.0" }), "proxy.ts": formatted }))).toMatchObject({ action: "renew" });
        // One line of the owner's own in it, and it is theirs.
        const theirs = project({ "package.json": pkg({ next: "16.0.0" }), "proxy.ts": `${earlier}export const runtime = "nodejs";\n` });
        expect(detect(theirs)).toMatchObject({ action: "already" });
        // The older name of the file, with nothing of the website's in it, gives way to the newer one.
        const older = project({ "package.json": pkg({ next: "16.1.0", "@cantic/maze": "0.8.0" }), "src/middleware.ts": nextFile("middleware"), "tsconfig.json": "{}" });
        expect(detect(older)).toMatchObject({ file: path.join("src", "proxy.ts"), action: "renew", replaces: path.join("src", "middleware.ts") });

    });


    it("puts the ways into the maze in a file beside the layout, and says what to add where it will not edit", async () => {
        const dir = project({ "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": LAYOUT });
        const around = surroundings(dir);
        expect(await main(["init", "shop.acme-store.com"], around)).toBe(0);
        expect(around.lines).toContain("Added app/maze-tunnels.tsx, and put it into app/layout.tsx.");
        expect(file(dir, "app/layout.tsx")).toBe(shown(LAYOUT));
        expect(file(dir, "app/maze-tunnels.tsx")).toBe(tunnelsFile(false));
        // Set up again: nothing is added twice, and nothing is asked for.
        const again = surroundings(dir);
        expect(await main(["init", "shop.acme-store.com"], again)).toBe(0);
        expect(file(dir, "app/layout.tsx")).toBe(shown(LAYOUT));
        expect(again.lines.join("\n")).not.toContain("layout");
        // Whoever took the lines out of the layout meant to: they do not come back with an update.
        fs.writeFileSync(path.join(dir, "app/layout.tsx"), LAYOUT);
        expect(await main(["update"], surroundings(dir))).toBe(0);
        expect(file(dir, "app/layout.tsx")).toBe(LAYOUT);

        const two = LAYOUT.replace("</html>", "<body>\n            </body>\n        </html>");
        const own = project({ "package.json": pkg({ next: "16.0.0" }), "src/app/layout.jsx": two });
        const told = surroundings(own);
        expect(await main(["init", "shop.acme-store.com"], told)).toBe(0);
        const said = told.lines.join("\n");
        expect(said).toContain("So that something reading your pages comes across a way into the maze, add to src/app/layout.jsx:");
        expect(said).toContain('import { Tunnels } from "./maze-tunnels.jsx";\n     and, just before </body>:\n       <Tunnels />');
        expect(file(own, "src/app/layout.jsx")).toBe(two);
        expect(file(own, "src/app/maze-tunnels.jsx")).toBe(tunnelsFile(false));
    });

    it("finds the layout with the pages' body in it, wherever it lies, and all of them where there are several", async () => {
        const passing = "export default function Layout({ children }) {\n    return children;\n}\n";
        const byLanguage = project({ "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": passing, "app/[locale]/layout.tsx": LAYOUT, "app/[locale]/shop/layout.tsx": passing });
        await main(["shop.acme-store.com"], surroundings(byLanguage));
        expect(file(byLanguage, "app/[locale]/layout.tsx")).toBe(shown(LAYOUT, "../maze-tunnels"));
        expect([file(byLanguage, "app/layout.tsx"), file(byLanguage, "app/[locale]/shop/layout.tsx")]).toEqual([passing, passing]);
        expect(fs.existsSync(path.join(byLanguage, "app/maze-tunnels.tsx"))).toBe(true);

        const two = project({ "package.json": pkg({ next: "16.0.0" }), "src/app/(shop)/layout.js": LAYOUT, "src/app/(staff)/desk/layout.js": LAYOUT });
        const around = surroundings(two);
        await main(["shop.acme-store.com"], around);
        expect(file(two, "src/app/(shop)/layout.js")).toBe(shown(LAYOUT, "../maze-tunnels.js"));
        expect(file(two, "src/app/(staff)/desk/layout.js")).toBe(shown(LAYOUT, "../../maze-tunnels.js"));
        expect(around.lines).toContain("Added src/app/maze-tunnels.js, and put it into src/app/(shop)/layout.js, src/app/(staff)/desk/layout.js.");
        await main(["remove"], surroundings(two));
        expect([file(two, "src/app/(shop)/layout.js"), file(two, "src/app/(staff)/desk/layout.js")]).toEqual([LAYOUT, LAYOUT]);
        expect(fs.existsSync(path.join(two, "src/app/maze-tunnels.js"))).toBe(false);
    });

    it("leaves a layout that runs in the browser as it is, and asks for the older way where the website is too old for the newer", async () => {
        const browser = project({ "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": `"use client";\n${LAYOUT}` });
        const around = surroundings(browser);
        await main(["shop.acme-store.com"], around);
        expect(file(browser, "app/layout.tsx")).toBe(`"use client";\n${LAYOUT}`);
        expect(fs.existsSync(path.join(browser, "app/maze-tunnels.tsx"))).toBe(false);
        expect(around.lines).toContain('app/layout.tsx runs in the browser ("use client"), so the pages in there carry no way into the maze. Your robots.txt does.');
        expect(around.lines.join("\n")).toContain("ONE STEP LEFT:");

        for (const [types, typescript, isOld] of [["18.2.7", "5.4.0", true], ["18.2.8", "5.1.3", false], ["18.3.1", "5.1.2", true], ["19.0.0", "5.9.2", false], ["17.0.2", "4.9.5", true]] as const) {
            const dir = project({ "package.json": pkg({ next: "14.2.0" }), "app/layout.tsx": LAYOUT, "node_modules/@types/react/package.json": JSON.stringify({ version: types }), "node_modules/typescript/package.json": JSON.stringify({ version: typescript }) });
            const said = surroundings(dir);
            await main(["shop.acme-store.com"], said);
            expect(file(dir, "app/layout.tsx") === LAYOUT, types).toBe(isOld);
            expect(said.lines.join("\n").includes("in a layout written as an async function:\n       <div hidden dangerouslySetInnerHTML={{ __html: await tunnels() }} />"), types).toBe(isOld);
            expect(fs.existsSync(path.join(dir, "app/maze-tunnels.tsx")), types).toBe(!isOld);
        }
    });

    it("adds nothing where somebody put the ways into the maze somewhere else", async () => {
        const dir = project({ "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": LAYOUT, "components/footer.tsx": 'import { tunnels } from "@cantic/maze/next";\nexport const Footer = async () => <div hidden dangerouslySetInnerHTML={{ __html: await tunnels() }} />;\n' });
        await main(["shop.acme-store.com"], surroundings(dir));
        expect(file(dir, "app/layout.tsx")).toBe(LAYOUT);
        expect(fs.existsSync(path.join(dir, "app/maze-tunnels.tsx"))).toBe(false);
    });

    it("brings a website that is set up already up to date with the key it has, and signs nothing up twice", async () => {
        const dir = project({ "package.json": pkg({ next: "16.0.0", "@cantic/maze": "https://maze.cantic.ai/pkg/maze-0.2.1.tgz" }), ".env.local": `CANTIC_SITE_KEY=${KEY}\n`, "app/layout.tsx": LAYOUT, "proxy.js": nextFile("proxy") });
        for (const command of [["update"], ["init", "shop.acme-store.com"], ["init"]]) {
            const around = surroundings(dir);
            expect(await main(command, around), command.join(" ")).toBe(0);
            // The service is asked whether the website is connected, and never to sign it up. Where an address is given it is asked before that whose the key is: this computer does not know.
            expect(around.calls.map((call) => `${call.method} ${new URL(call.url).pathname}`)).toEqual(command.length === 2 ? ["GET /v1/check", "GET /v1/check"] : ["GET /v1/check"]);
            expect(around.calls[0].auth).toBe(`Bearer ${KEY}`);
            expect(around.lines.join("\n")).toContain("This website is set up here already. Bringing it up to date with the key it has.");
            // All that is left is to put it live: the key is where the website runs already, and is not printed again.
            expect(around.lines.join("\n")).toMatch(/ONE STEP LEFT:\n  1\. (?:Commit what changed \([^)]+\), and deploy|Deploy) your website the way you always do\.$/);
            expect(around.lines.join("\n")).not.toContain(KEY);
            // It once got the plugin by an address of the service's. Newer package managers take none from there: from now on it comes from the public registry.
            expect(around.ran[0]).toMatchObject({ command: "npm", args: ["install", SPEC, "--no-audit", "--no-fund"] });
            expect(file(dir, ".env.local")).toBe(`CANTIC_SITE_KEY=${KEY}\n`);
            expect(file(dir, "proxy.js")).toBe(nextFile("proxy"));
            expect(file(dir, "app/layout.tsx")).toBe(shown(LAYOUT));
        }
    });

    it("leaves what an earlier installer put into a layout as it is", async () => {
        const dir = project({ "package.json": pkg({ next: "16.0.0", "@cantic/maze": "0.8.0" }), ".env.local": `CANTIC_SITE_KEY=${KEY}\n`, "app/layout.tsx": shownBefore(LAYOUT), "proxy.js": nextFile("proxy") });
        await main(["update"], surroundings(dir));
        expect(file(dir, "app/layout.tsx")).toBe(shownBefore(LAYOUT));
        expect(fs.existsSync(path.join(dir, "app/maze-tunnels.tsx"))).toBe(false);
        await main(["remove"], surroundings(dir));
        expect(file(dir, "app/layout.tsx")).toBe(LAYOUT);
    });

    it("brings a website installed from the public registry up to date from there, and one on its own service from that service", async () => {
        const named = project({ "package.json": pkg({ next: "16.0.0", "@cantic/maze": "^0.2.2" }), ".env.local": `CANTIC_SITE_KEY=${KEY}\n` });
        const around = surroundings(named);
        expect(await main(["update"], around)).toBe(0);
        expect(around.ran[0].args.slice(0, 2)).toEqual(["install", `@cantic/maze@${VERSION}`]);

        const own = project({ "package.json": pkg({ next: "16.0.0", "@cantic/maze": "^0.2.2" }), ".env.local": `CANTIC_SITE_KEY=${KEY}\nCANTIC_ENDPOINT=https://maze.example.org\n` });
        const elsewhere = surroundings(own, "https://maze.example.org");
        expect(await main(["update", "--package", "https://maze.example.org/pkg/maze-9.9.9.tgz"], elsewhere)).toBe(0);
        expect(elsewhere.calls[0].url).toBe("https://maze.example.org/v1/check");
        expect(elsewhere.ran[0].args.slice(0, 2)).toEqual(["install", "https://maze.example.org/pkg/maze-9.9.9.tgz"]);
    });

    it("says what to do when there is nothing to bring up to date", async () => {
        const dir = project({ "package.json": pkg({ next: "16.0.0" }) });
        const around = surroundings(dir);
        expect(await main(["update"], around)).toBe(1);
        expect(around.lines.join("\n")).toContain("No site key was found in this folder. Set the website up first:");
        expect(around.calls).toEqual([]);
        expect(fs.existsSync(path.join(dir, "proxy.ts"))).toBe(false);
    });

    it("writes an earlier installer's untouched file anew when a website is set up again", async () => {
        const dir = project({
            "package.json": pkg({ next: "16.0.0", "@cantic/maze": "0.2.2" }),
            "proxy.ts": '// Cantic Maze: answers attackers who ask for addresses this website does not have.\n// Real visitors never reach it. https://cantic.ai\nexport { proxy } from "@cantic/maze/next";\n\nexport const config = {\n    matcher: ["/((?!_next/static|_next/image).*)"],\n};\n',
        });
        expect(file(dir, "proxy.ts")).not.toBe(nextFile("proxy"));
        const around = surroundings(dir);
        expect(await main(["init", "shop.acme-store.com"], around)).toBe(0);
        expect(around.lines.join("\n")).toContain("Brought proxy.ts up to date.");
        expect(file(dir, "proxy.ts")).toBe(nextFile("proxy"));
    });

    it("finds the one file that starts an Express server", () => {
        const dir = project({ "package.json": pkg({ express: "5" }), "server.js": 'const express = require("express");\nconst app = express();\napp.listen(3000);\n' });
        expect(detect(dir)).toMatchObject({ kind: "express", file: "server.js", action: "edit", envFile: ".env", readsEnvFile: false });
        const loads = project({ "package.json": pkg({ express: "5", dotenv: "16" }), "src/index.ts": "const app = express()\n" });
        expect(detect(loads)).toMatchObject({ file: "src/index.ts", readsEnvFile: true });
        const flag = project({ "package.json": pkg({ express: "5" }, { scripts: { start: "node --env-file=.env server.js" } }), "server.js": "const app = express();" });
        expect(detect(flag).readsEnvFile).toBe(true);
        for (const app of ['const app = require("express")();', "const app: Express = express();", "export const app: express.Application = express()", "  let server = express( ) ;"]) {
            expect(detect(project({ "package.json": pkg({ express: "5" }), "src/server.ts": `// The shop.\n${app}\n` })), app).toMatchObject({ file: "src/server.ts", action: "edit" });
        }
    });

    it("knows a server that has the plugin already, also in a file of its own, and does not put it in twice", async () => {
        const server = 'const express = require("express");\nconst { guard } = require("./lib/guard");\nconst app = express();\nguard(app);\n';
        const guard = 'const { mazeNode } = require("@cantic/maze/node");\nexports.guard = (app) => app.use(mazeNode({ trustProxy: 1 }));\n';
        const dir = project({ "package.json": pkg({ express: "5", "@cantic/maze": "0.8.0" }), "server.js": server, "lib/guard.js": guard, ".env": `CANTIC_SITE_KEY=${KEY}\n` });
        expect(detect(dir)).toMatchObject({ file: path.join("lib", "guard.js"), action: "already" });
        await main(["update"], surroundings(dir));
        expect([file(dir, "server.js"), file(dir, "lib/guard.js")]).toEqual([server, guard]);

        const proxy = 'export { proxy } from "./lib/guard";\nexport const config = { matcher: ["/:path*"] };\n';
        const own = 'import { mazeFirst } from "@cantic/maze/next";\nexport const proxy = mazeFirst(() => undefined);\n';
        expect(detect(project({ "package.json": pkg({ next: "16.0.0" }), "proxy.ts": proxy, "lib/guard.ts": own }))).toMatchObject({ file: "proxy.ts", action: "already" });
        // What only names the plugin has nothing of it.
        expect(detect(project({ "package.json": pkg({ next: "16.0.0" }), "proxy.ts": proxy, "lib/guard.ts": '// mazeFirst of "@cantic/maze/next" would go here\nexport function proxy() {}\n' }))).toMatchObject({ action: "front" });
    });

    it("does not guess between two servers, or without one", () => {
        const two = project({ "package.json": pkg({ express: "5" }), "server.js": "const app = express();", "app.js": "const api = express();" });
        expect(detect(two)).toMatchObject({ action: "manual", file: "" });
        expect(detect(project({ "package.json": pkg({ express: "5" }), "main.js": "const app = express();" }))).toMatchObject({ action: "manual" });
        expect(detect(project({ "package.json": pkg({ express: "5", "@cantic/maze": "0.2.0" }), "app.js": 'const { mazeNode } = require("@cantic/maze/node");' }))).toMatchObject({ action: "already" });
    });

    it("picks the package manager from its lock file", () => {
        expect(detect(project({ "package.json": pkg({ next: "16" }), "pnpm-lock.yaml": "" })).manager).toBe("pnpm");
        expect(detect(project({ "package.json": pkg({ next: "16" }), "yarn.lock": "" })).manager).toBe("yarn");
        expect(detect(project({ "package.json": pkg({ next: "16" }), "bun.lock": "" })).manager).toBe("bun");
        expect(detect(project({ "package.json": pkg({ next: "16" }) })).manager).toBe("npm");
    });

    it("says it does not know other kinds of website", () => {
        expect(detect(project({ "package.json": pkg({ koa: "3" }) }))).toMatchObject({ kind: "unknown", action: "manual" });
    });
});

describe("a website that people send files to", () => {
    const LIMIT = 'proxyClientMaxBodySize: "30mb"';
    const NEXT = { "package.json": pkg({ next: "^16.0.0" }), "node_modules/next/package.json": '{"version":"16.5.3"}', "node_modules/next/dist/server/config-schema.js": "middlewareClientMaxBodySize proxyClientMaxBodySize" };
    const UPLOADS = { "app/api/upload/route.ts": "export async function POST(request: Request) { const form = await request.formData(); }" };

    it("is told apart from one that takes none, and its files are not cut off by the proxy file", async () => {
        const settings = 'import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {\n    images: { unoptimized: true },\n};\n\nexport default nextConfig;\n';
        const dir = project({ ...NEXT, ...UPLOADS, "next.config.ts": settings });
        const fake = surroundings(dir);
        expect(await main(["shop.example.com"], fake)).toBe(0);
        expect(file(dir, "next.config.ts")).toBe(settings.replace("= {\n", `= {\n    // Cantic Maze: files that people send arrive whole, up to this size.\n    experimental: { ${LIMIT} },\n`));
        expect(fake.lines).toContain("Changed next.config.ts: what people send to your website arrives whole up to 30 MB. With a proxy file Next.js cuts off what is larger, and holds all of it in memory on its way.");
        // Set up again, nothing is added twice.
        await main(["shop.example.com"], surroundings(dir));
        expect(file(dir, "next.config.ts").split("ClientMaxBodySize")).toHaveLength(2);
        // A website that was set up before this was known gets it when it is brought up to date.
        fs.writeFileSync(path.join(dir, "next.config.ts"), settings);
        await main(["update"], surroundings(dir));
        expect(file(dir, "next.config.ts")).toContain(LIMIT);

        const none = project({ ...NEXT, "app/page.tsx": "<h1>Shop</h1>", "next.config.ts": settings });
        await main(["shop.example.com"], surroundings(none));
        expect(file(none, "next.config.ts")).toBe(settings);
    });

    it("is one as well where its code takes in what may be large in any other way: beyond 10 MB that would be cut off without a word", async () => {
        const limitOf = async (files: Record<string, string>) => {
            const dir = project({ ...NEXT, ...files });
            await main(["shop.example.com"], surroundings(dir));
            const config = ["next.config.mjs", "next.config.js"].map((name) => (fs.existsSync(path.join(dir, name)) ? file(dir, name) : "")).join("");
            return /ClientMaxBodySize: "(\d+)mb"/.exec(config)?.[1] ?? "none";
        };
        const route = (code: string, at = "app/api/import/route.ts") => limitOf({ [at]: code });
        for (const code of [
            "export async function POST(request: Request) { const bytes = await request.arrayBuffer(); }",
            "export async function PUT(request: Request) { await pipeline(request.body, file); }",
            "export function PATCH(request) { return save(request); }",
            "export const POST = async (request) => Response.json(await request.json());",
            "export const { GET, POST } = createRouteHandler({ router });",
            'export { GET, handler as POST } from "@/lib/upload";',
        ]) {
            expect(await route(code), code).toBe("30");
        }
        expect(await route("export async function POST() {}", "src/app/(shop)/import/route.js")).toBe("30");
        for (const api of ["{ bodyParser: false }", '{ bodyParser: { sizeLimit: "50mb" } }']) {
            expect(await limitOf({ "pages/api/import.ts": `export const config = { api: ${api} };\n` }), api).toBe(api.includes("50mb") ? "51" : "30");
        }
        const settings = (more: string) => limitOf({ "app/page.tsx": "", "next.config.js": `module.exports = {\n    ${more},\n};\n` });
        expect(await settings('serverActions: { bodySizeLimit: "20mb" }')).toBe("30");
        expect(await settings('async rewrites() { return [{ source: "/api/:path*", destination: "https://api.example.com/:path*" }]; }')).toBe("30");
        expect(await settings("async rewrites() { return [{ source: '/api/:path*', destination: `${process.env.API}/:path*` }]; }")).toBe("30");

        // An answer without anything sent, a sign-in, an API with the usual limit of 1 MB, and an address of the website's own.
        expect(await route('export async function GET() { return fetch(url, { method: "POST" }); }')).toBe("none");
        expect(await route("// export async function POST() {}\nexport function GET() {}")).toBe("none");
        expect(await route("export const { GET, POST } = handlers;", "app/api/auth/[...nextauth]/route.ts")).toBe("none");
        expect(await limitOf({ "pages/api/hello.ts": "export default function handler(req, res) { res.json(req.body.name); }" })).toBe("none");
        expect(await settings('async rewrites() { return [{ source: "/shop", destination: "/store" }]; }')).toBe("none");
        expect(await settings('async redirects() { return [{ source: "/shop", destination: "https://shop.example.com", permanent: true }]; }')).toBe("none");
    });

    it("is let send as much as its own code speaks of, and no more than a server can hold", async () => {
        const by = async (more: Record<string, string>) => {
            const dir = project({ ...NEXT, ...UPLOADS, ...more });
            const fake = surroundings(dir);
            await main(["shop.example.com"], fake);
            return { limit: /"(\d+)mb"/.exec(file(dir, "next.config.mjs"))?.[1], said: fake.lines.join("\n") };
        };
        expect((await by({ "lib/limits.ts": "export const MAX_FILE_SIZE = 5 * 1024 * 1024;\n" })).limit).toBe("30");
        expect((await by({ "lib/limits.ts": "export const MAX_FILE_SIZE = 50 * 1024 * 1024;\n" })).limit).toBe("51");
        // What is said of anything else says nothing of this.
        expect((await by({ "app/page.tsx": "<p>Our film (700 MB)</p>" })).limit).toBe("30");
        const huge = await by({ "app/form.tsx": "<p>Films of no more than 500 MB: that is the limit</p>" });
        expect(huge.limit).toBe("100");
        expect(huge.said).toContain("Your code speaks of files of up to 500 MB, and from now on Next.js cuts off what is larger than 100 MB: all of a file is held in memory on its way. If larger ones come through your website itself, raise proxyClientMaxBodySize in next.config.mjs.");
    });

    it("gets settings where it has none, by the name its Next.js knows, and nothing where that has no such limit", async () => {
        const dir = project({ ...NEXT, ...UPLOADS, "node_modules/next/dist/server/config-schema.js": "middlewareClientMaxBodySize" });
        const fake = surroundings(dir);
        await main(["shop.example.com"], fake);
        expect(file(dir, "next.config.mjs")).toContain('experimental: { middlewareClientMaxBodySize: "30mb" }');
        expect(fake.lines.join("\n")).toContain("Added next.config.mjs: what people send to your website arrives whole up to 30 MB.");
        const older = project({ ...NEXT, ...UPLOADS, "node_modules/next/dist/server/config-schema.js": "nothing of the kind" });
        await main(["shop.example.com"], surroundings(older));
        expect(fs.existsSync(path.join(older, "next.config.mjs"))).toBe(false);
    });

    it("is told what to add where its settings are not written the usual way", async () => {
        const dir = project({ ...NEXT, ...UPLOADS, "next.config.js": "module.exports = require('./other');" });
        const fake = surroundings(dir);
        await main(["shop.example.com"], fake);
        expect(fake.lines.join("\n")).toContain(`In next.config.js, allow what you need:\n       experimental: { ${LIMIT} }`);
        expect(file(dir, "next.config.js")).toBe("module.exports = require('./other');");
    });

    it("has them arrive whole where the plugin stands in front of a proxy of its own, and is left as it is where it does not", async () => {
        // That proxy was asked for fewer addresses: from now on the limit would be there for all.
        const fronted = project({ ...NEXT, ...UPLOADS, "proxy.ts": "export function proxy() {}" });
        await main(["shop.example.com"], surroundings(fronted));
        expect(file(fronted, "next.config.mjs")).toContain(LIMIT);
        // Where somebody put the plugin in by hand it is told, and theirs to do.
        const byHand = project({ ...NEXT, ...UPLOADS, "proxy.ts": 'import { mazeFirst } from "@cantic/maze/next";\nexport const proxy = mazeFirst(guard);\n' });
        const said = surroundings(byHand);
        await main(["shop.example.com"], said);
        expect(fs.existsSync(path.join(byHand, "next.config.mjs"))).toBe(false);
        expect(said.lines.join("\n")).toContain(`In next.config.mjs, allow what you need:\n       experimental: { ${LIMIT} }`);
        expect(said.lines.join("\n")).toContain("see whether every address of it reaches the plugin: npx @cantic/maze@latest check");
        const alone = project({ ...NEXT, ...UPLOADS, "proxy.ts": "const nothing = 1;" });
        await main(["shop.example.com"], surroundings(alone));
        expect(fs.existsSync(path.join(alone, "next.config.mjs"))).toBe(false);
    });
});

describe("the changes it makes", () => {
    it("writes the whole Next.js file", () => {
        for (const name of ["proxy", "middleware"] as const) {
            expect(nextFile(name)).toContain(`import { mazeProxy } from "@cantic/maze/next";\n\nexport const ${name} = mazeProxy({ site: "${NUMBER}" });`);
            // Where its key is set by hand the website has nothing to say.
            expect(wiring.nextFile(name)).toContain(`export { ${name} } from "@cantic/maze/next";`);
        }
        expect(nextFile("proxy")).toContain("_next/static");
    });

    it("writes its own files as the website's are written, so that no formatter of theirs finds fault with one", async () => {
        const styles = {
            two: (text: string) => text.replace(/^( {4})+/gm, (indent) => "  ".repeat(indent.length / 4)),
            tabs: (text: string) => text.replace(/^( {4})+/gm, (indent) => "\t".repeat(indent.length / 4)),
            bare: (text: string) => text.replace(/"/g, "'").replace(/;(?=( \/\/ .*)?$)/gm, ""),
        };
        for (const [name, style] of Object.entries(styles)) {
            // Which way a tool of theirs writes its settings says little.
            const dir = project({ "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": style(LAYOUT), "eslint.config.mjs": 'import next from "eslint-config-next";\n\nexport default [\n        ...next,\n];\n', "next.config.ts": "export default { cacheComponents: true };\n" });
            await main(["shop.acme-store.com"], surroundings(dir));
            expect(file(dir, "app/layout.tsx"), name).toBe(style(shown(LAYOUT)));
            expect(file(dir, "app/maze-tunnels.tsx"), name).toBe(style(tunnelsFile(true)));
            expect(file(dir, "proxy.js"), name).toBe(style(nextFile("proxy")));
            // They are known again all the same.
            const again = surroundings(dir);
            await main(["update"], again);
            expect(again.lines.join("\n"), name).not.toContain("up to date.");
            await main(["remove"], surroundings(dir));
            expect(fs.readdirSync(path.join(dir, "app")), name).toEqual(["layout.tsx"]);
            expect(file(dir, "app/layout.tsx"), name).toBe(style(LAYOUT));
        }
    });

    describe("where the website has tools for how its files are written", () => {
        const NEXT = { "package.json": pkg({ next: "16.0.0" }, { devDependencies: { "@biomejs/biome": "2", prettier: "3", eslint: "10" } }), "tsconfig.json": "{}", "app/layout.tsx": LAYOUT };
        const installed = (name: string, bin: string) => ({ [`node_modules/${name}/package.json`]: JSON.stringify({ name, bin: { [name.split("/").at(-1) as string]: bin } }) });
        const BIOME = { ...NEXT, "biome.json": "{}", ...installed("@biomejs/biome", "bin/biome") };
        const PRETTIER = { ...NEXT, ...installed("prettier", "./bin/prettier.cjs") };
        const ESLINT = { ...NEXT, "eslint.config.mjs": "", ...installed("eslint", "./bin/eslint.js") };
        const RULE = "lint/security/noDangerouslySetInnerHtml";
        const WHY = "The plugin's own markup, and nothing that anybody sent.";
        /** Two spaces in place of four, and what is loaded in the order of the alphabet: a package's before the website's own. */
        const inTheirWay = (text: string) => {
            const [loads, rest] = [text.split("\n").filter((line) => line.startsWith("import ")), text.split("\n").filter((line) => !line.startsWith("import "))];
            const first = text.split("\n").findIndex((line) => line.startsWith("import "));
            const from = (line: string) => (line.split('"')[1].startsWith(".") ? 1 : 0);
            return [...rest.slice(0, Math.max(0, first)), ...loads.sort((one, other) => from(one) - from(other)), ...rest.slice(Math.max(0, first))].join("\n").replace(/^(?: {4})+/gm, (steps) => " ".repeat(steps.length / 2));
        };
        const suppressed = (text: string) => text.replace(/^( *)(?=return <div hidden)/m, `$1// biome-ignore ${RULE}: <explanation>\n$1`);
        const PROXY = nextFile("proxy").replace("    matcher", "  matcher");
        const TUNNELS = tunnelsFile(false).replace("    return", `  // biome-ignore ${RULE}: ${WHY}\n  return`);

        it("has Biome put its files into the website's way, and say itself where it is to be quiet, in versions 1 and 2", async () => {
            for (const version of [2, 1]) {
                const dir = project({ ...BIOME, "app/layout.tsx": inTheirWay(LAYOUT) });
                const around = surroundings(dir);
                const asked: string[][] = [];
                around.tool = (args, text) => {
                    asked.push([path.relative(dir, args[0]).replaceAll(path.sep, "/"), ...args.slice(1, 3)]);
                    return args[1] === "check" ? inTheirWay(text) : version === 2 ? suppressed(text) : null;
                };
                expect(await main(["shop.acme-store.com"], around)).toBe(0);
                expect(asked.slice(0, 2)).toEqual([["node_modules/@biomejs/biome/bin/biome", "check", "--write"], ["node_modules/@biomejs/biome/bin/biome", "lint", "--suppress"]]);
                expect(file(dir, "proxy.ts"), `version ${version}`).toBe(PROXY);
                expect(file(dir, "app/maze-tunnels.tsx"), `version ${version}`).toBe(TUNNELS);
                expect(file(dir, "app/layout.tsx")).toBe(inTheirWay(shown(LAYOUT)));
                // They are known again all the same, and go again.
                const again = surroundings(dir);
                await main(["update"], again);
                expect(again.lines.join("\n")).not.toContain("up to date.");
                await main(["remove"], surroundings(dir));
                expect(file(dir, "app/layout.tsx")).toBe(inTheirWay(LAYOUT));
                expect(fs.readdirSync(path.join(dir, "app"))).toEqual(["layout.tsx"]);
                expect(fs.existsSync(path.join(dir, "proxy.ts"))).toBe(false);
            }
        });

        it("has them put a file of the website's right only where they were content with it before, and shows all of it beforehand", async () => {
            const server = 'import express from "express";\nimport { shop } from "./shop";\n\nconst app = express();\napp.listen(3000);\n';
            const files = { ...PRETTIER, "package.json": pkg({ express: "5" }, { type: "module", devDependencies: { prettier: "3" } }) };
            for (const [before, isPutRight] of [[server, true], [`${server}if (shop) {\n    stop();\n}\n`, false]] as const) {
                const dir = project({ ...files, "server.js": before });
                const [dry, around] = [surroundings(dir), surroundings(dir)];
                dry.tool = around.tool = (args, text) => (path.relative(dir, args[0]) === path.normalize("node_modules/prettier/bin/prettier.cjs") && args[1] === "--stdin-filepath" ? inTheirWay(text) : null);
                await main(["shop.acme-store.com", "--dry-run"], dry);
                await main(["shop.acme-store.com"], around);
                const loads = 'import express from "express";\nimport { mazeNode } from "@cantic/maze/node";\nimport { shop } from "./shop";\n';
                const after = file(dir, "server.js");
                expect(after.startsWith(loads)).toBe(isPutRight);
                expect(dry.lines.join("\n")).toContain("Change server.js\n");
                expect(after.includes("    stop();")).toBe(!isPutRight);
                await main(["remove"], surroundings(dir));
                expect(file(dir, "server.js")).toBe(before);
            }
        });

        it("writes the word that keeps ESLint quiet only where that does find fault, and says so of a file of the website's", async () => {
            /** What ESLint is told to say of each text: which rules find fault with it, once it has put right what it can. */
            const eslint = (faults: (file: string, text: string) => string[]) => (args: string[], text: string) => {
                expect(args[0]).toBe("-e");
                expect(path.basename(args[2])).toBe("eslint");
                return `something a plugin of theirs prints\n${JSON.stringify((JSON.parse(text) as { file: string; text: string }[]).map((one) => ({ text: one.text, faults: faults(one.file, one.text) })))}`;
            };
            const played = async (faults: (file: string, text: string) => string[]) => {
                const dir = project(ESLINT);
                const around = surroundings(dir);
                around.tool = eslint(faults);
                expect(await main(["shop.acme-store.com"], around)).toBe(0);
                return { dir, said: around.lines.join("\n"), quiet: ["proxy.ts", path.join("app", "maze-tunnels.tsx"), path.join("app", "layout.tsx")].filter((name) => file(dir, name).startsWith("/* eslint-disable */\n")) };
            };
            expect((await played(() => [])).quiet).toEqual([]);
            const one = await played((name) => (name.includes("tunnels") ? ["react/no-danger"] : []));
            expect(one.quiet).toEqual([path.join("app", "maze-tunnels.tsx")]);
            await main(["remove"], surroundings(one.dir));
            expect(fs.readdirSync(path.join(one.dir, "app"))).toEqual(["layout.tsx"]);
            // A file of the website's is never kept from its own tools.
            const theirs = await played((name, text) => (name.includes("layout") && text.includes("Tunnels") ? ["import/order"] : []));
            expect(theirs.quiet).toEqual([]);
            expect(theirs.said).toContain(`ESLint finds fault with ${path.join("app", "layout.tsx")} since the change, by its rule import/order. See to that once.`);
            // It found fault with it before.
            expect((await played((name) => (name.includes("layout") ? ["import/order"] : []))).said).not.toContain("finds fault");
        });

        it("goes on as ever where they do not run, or are only there for another package's sake", async () => {
            const alone = { ...NEXT, "package.json": pkg({ next: "16.0.0" }) };
            for (const files of [BIOME, PRETTIER, ESLINT, { ...alone, ...installed("prettier", "bin/prettier.cjs") }, { ...BIOME, "node_modules/@biomejs/biome/package.json": "{}" }]) {
                const dir = project(files);
                const around = surroundings(dir);
                around.tool = () => null;
                expect(await main(["shop.acme-store.com"], around)).toBe(0);
                expect(file(dir, "proxy.ts")).toBe(nextFile("proxy"));
                expect(file(dir, "app/layout.tsx")).toBe(shown(LAYOUT));
                expect(around.lines.join("\n")).not.toContain("finds fault");
            }
        });
    });

    it("does not keep parts of a page for a setting that is only noted", async () => {
        const dir = project({ "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": LAYOUT, "next.config.ts": "const nextConfig = {\n    // cacheComponents: true,\n};\nexport default nextConfig;\n" });
        expect(await main(["init", "shop.acme-store.com"], surroundings(dir))).toBe(0);
        expect(file(dir, "app/maze-tunnels.tsx")).toBe(tunnelsFile(false));
    });

    it("says where it can do nothing: on a website that is put out as plain files", async () => {
        const dir = project({ "package.json": pkg({ next: "16.0.0" }), "next.config.mjs": 'export default { output: "export" };\n' });
        const around = surroundings(dir);
        expect(await main(["init", "shop.acme-store.com"], around)).toBe(1);
        expect(around.lines.join("\n")).toContain('This website is put out as plain files (output: "export" in next.config.mjs)');
        expect(besidesLooking(around)).toEqual([]);
        expect(fs.existsSync(path.join(dir, "proxy.js"))).toBe(false);
        fs.writeFileSync(path.join(dir, "next.config.mjs"), 'export default { output: "standalone" /* or output: "export" */ };\n');
        expect(detect(dir).kind).toBe("next");
    });

    it("stops as well where a website is put out so only sometimes, unless somebody put the package in and means it", () => {
        for (const settings of [
            'export default { output: process.env.CI ? "standalone" : "export" };',
            "module.exports = {\n    output:\n        process.env.STATIC === '1'\n            ? 'export'\n            : undefined,\n};",
            'const out = process.env.STATIC === "0" ? undefined : "export";\nexport default { output: out };',
            'export default { ...(process.env.STATIC && { output: "export" }) };',
            'const nextConfig = {};\nif (process.env.STATIC) nextConfig.output = "export";\nexport default nextConfig;',
        ]) {
            const files = { "package.json": pkg({ next: "16.0.0" }), "next.config.mjs": settings };
            expect(() => detect(project(files)), settings).toThrow(/^This website can be put out as plain files \(output: "export" in next\.config\.mjs\), and there is no server then that the plugin could run in, so nothing was changed\. It can stand in front of it instead: .+\nDoes it run on a server of its own as well\? Install @cantic\/maze there first, and run this again\.$/);
            expect(detect(project({ ...files, "package.json": pkg({ next: "16.0.0", "@cantic/maze": VERSION }) })).action).toBe("create");
        }
    });

    it("stops on a Next.js that lets no proxy answer, and says so of one it is not tried out with", async () => {
        const at = (next: string, installed = "") => project({ "package.json": pkg({ next }), ...(installed === "" ? {} : { "node_modules/next/package.json": JSON.stringify({ version: installed }) }) });
        for (const [next, installed, called] of [["11.1.4", "", "11.1"], ["^12.3.0", "", "12.3"], ["^13.0.0", "13.0.7", "13.0"], ["latest", "12.2.0", "12.2"]]) {
            const around = surroundings(at(next, installed));
            expect(await main(["shop.acme-store.com"], around), next).toBe(1);
            expect(around.lines).toEqual([`Stopped: This website runs on Next.js ${called}. The plugin needs version 13.1 or newer, and is tried out with 14, 15 and 16, so nothing was changed.`]);
            expect(besidesLooking(around)).toEqual([]);
        }
        for (const [next, installed] of [["^13.0.0", "13.5.11"], ["13.4.0", ""], ["^13", ""]]) {
            const around = surroundings(at(next, installed));
            expect(await main(["shop.acme-store.com"], around), next).toBe(0);
            expect(around.lines.join("\n")).toContain("  1. This website runs on Next.js 13. The plugin is tried out with 14, 15 and 16: look through your website once before it goes live.");
        }
        // One who sends a file there has everybody else wait, and that comes with the plugin's file.
        const sends = { "pages/index.js": 'export default () => <input type="file" name="photo" />;\n' };
        const said = async (next: string, files: Record<string, string>) => {
            const around = surroundings(project({ "package.json": pkg({ next }), ...files }));
            await main(["shop.acme-store.com"], around);
            return around.lines.join("\n");
        };
        const holdsUp = "And people can send it files: with any middleware file Next.js 13 stands still for about two seconds over one of 12 MB, so this website is better off on a newer Next.js.";
        expect(await said("13.5.11", sends)).toContain(`before it goes live. ${holdsUp}\n`);
        expect(await said("13.5.11", { "pages/index.js": "" })).not.toContain("stands still");
        expect(await said("14.2.35", sends)).not.toContain("stands still");
        const usual = surroundings(at("^14.0.0", "14.2.35"));
        await main(["shop.acme-store.com"], usual);
        expect(usual.lines.join("\n")).not.toContain("tried out");
    });

    it("puts its file where Next.js looks for it, under the ending it looks for", () => {
        const at = (files: Record<string, string>, settings = "") => detect(project({ "package.json": pkg({ next: "16.0.0" }), "tsconfig.json": "{}", ...(settings === "" ? {} : { "next.config.mjs": settings }), ...files })).file;
        // With pages at the top Next.js looks nowhere else, whatever lies in "src".
        expect(at({ "app/page.tsx": "", "src/app/page.tsx": "" })).toBe("proxy.ts");
        expect(at({ "pages/index.tsx": "", "src/pages/index.tsx": "" })).toBe("proxy.ts");
        expect(at({ "src/pages/index.tsx": "" })).toBe(path.join("src", "proxy.ts"));
        // A file by that name in the wrong place is nobody's proxy.
        expect(at({ "src/app/page.tsx": "", "proxy.ts": "export function proxy() {}" })).toBe(path.join("src", "proxy.ts"));
        // An older Next.js makes nothing of the newer name: there it may be anything.
        expect(detect(project({ "package.json": pkg({ next: "15.1.0" }), "proxy.js": "export const proxy = 1;" }))).toMatchObject({ file: "middleware.js", action: "create" });

        const endings = (list: string) => `export default { pageExtensions: ${list} };`;
        expect(at({}, endings('["js", "jsx", "md", "mdx", "ts", "tsx"]'))).toBe("proxy.ts");
        expect(at({}, endings('["page.tsx", "page.ts", "api.ts"]'))).toBe("proxy.page.ts");
        expect(at({}, endings('["page.js"]'))).toBe("proxy.page.js");
        expect(at({}, endings("[...more, 'ts']"))).toBe("proxy.ts");
        const own = project({ "package.json": pkg({ next: "16.0.0" }), "next.config.mjs": endings('["page.tsx", "page.ts"]'), "proxy.ts": "export function proxy() {}", "proxy.page.ts": "export function proxy() {}" });
        expect(detect(own)).toMatchObject({ file: "proxy.page.ts", action: "front" });
        expect(() => at({}, endings('["mdx"]'))).toThrow("(pageExtensions) name no ending that a file with code in it could have, so nothing was changed.");
    });

    it("stops where there is no server at all, and goes on where there is one it does not know", async () => {
        for (const [name, called] of [["vite", "Vite"], ["react-scripts", "Create React App"], ["gatsby", "Gatsby"], ["@angular/core", "Angular"], ["@vue/cli-service", "Vue CLI"], ["parcel", "Parcel"], ["@11ty/eleventy", "Eleventy"]]) {
            const dir = project({ "package.json": JSON.stringify({ dependencies: { react: "19" }, devDependencies: { [name]: "1" }, scripts: { start: `${name} start`, dev: "node fake-api.js" } }), "src/main.jsx": "" });
            const around = surroundings(dir);
            expect(await main(["shop.acme-store.com"], around), name).toBe(1);
            expect(around.lines.join("\n")).toContain(`Stopped: This website is made into plain files by ${called}, and there is no server here that the plugin could run in, so nothing was changed. It can stand in front of it instead: `);
            expect([besidesLooking(around), around.ran, fs.readdirSync(dir).sort()]).toEqual([[], [], ["package.json", "src"]]);
        }
        const files = (called: string) => `This website is made into plain files by ${called}, and there is no server here that the plugin could run in, so nothing was changed. It can stand in front of it instead: `;
        const none = "Nothing in this folder starts a server in Node.js that the plugin could run in, so nothing was changed. If this is a website all the same, the plugin can stand in front of it: ";
        const unfit: [what: string, said: string, deps: Record<string, string>, scripts: Record<string, string>, more: Record<string, string>][] = [
            ["Astro as it is made", files("Astro"), { astro: "7" }, { build: "astro build", preview: "astro preview" }, { "astro.config.mjs": 'export default defineConfig({}); // adapter: node()\n' }],
            ["Astro without settings", files("Astro"), { astro: "7", "@astrojs/mdx": "5" }, {}, {}],
            ["SvelteKit for files", files("SvelteKit"), { "@sveltejs/kit": "2", "@sveltejs/adapter-static": "3", vite: "7" }, { build: "vite build" }, { "svelte.config.js": 'import adapter from "@sveltejs/adapter-static";\nexport default { kit: { adapter: adapter() } };\n' }],
            ["Docusaurus", files("Docusaurus"), { "@docusaurus/core": "3" }, { start: "docusaurus start", serve: "docusaurus serve" }, {}],
            ["VitePress", files("VitePress"), { vitepress: "1" }, { "docs:dev": "vitepress dev docs" }, {}],
            ["an app for phones", "This is an app made with Expo, and no website, so nothing was changed. Run this in the folder of the website or the API that it talks to.", { expo: "54", "react-native": "0.81" }, { start: "expo start" }, { "app/index.tsx": "" }],
            ["an app for a desk", "This is an app made with Electron, and no website, so nothing was changed.", { electron: "38" }, { start: "electron-forge start" }, { "main.js": 'const { app } = require("electron");\n' }],
            ["a library", none, { tsup: "8", vitest: "4" }, { build: "tsup", test: "vitest run" }, { "src/index.ts": "export const pad = 1;", "test/pad.test.ts": "http.createServer(answer).listen(0);", "examples/server.js": "http.createServer(answer).listen(0);" }],
            ["SvelteKit on Vercel", "This website is put on Vercel, which starts no server for it that the plugin could stand in front of, so nothing was changed. On Vercel it works with Next.js only. It can stand in front of it instead: ", { "@sveltejs/kit": "3", "@sveltejs/adapter-vercel": "6", vite: "8" }, {}, {}],
            ["Astro on Netlify", "This website is put on Netlify, which starts no server for it", { astro: "7", "@astrojs/netlify": "7" }, {}, { "astro.config.mjs": "export default { adapter: netlify() };" }],
            ["Bun's own server", "This website runs on Bun's own server (Bun.serve), and the plugin runs in Node.js, so nothing was changed. It can stand in front of it instead: ", { "@types/bun": "1" }, { start: "bun run index.ts" }, { "index.ts": "Bun.serve({ fetch: () => new Response() });" }],
        ];
        for (const [what, said, dependencies, scripts, more] of unfit) {
            const before = { "package.json": JSON.stringify({ dependencies, scripts }), ...more };
            const dir = project(before);
            const around = surroundings(dir);
            expect(await main(["shop.acme-store.com"], around), what).toBe(1);
            expect(around.lines.join("\n"), what).toContain(`Stopped: ${said}`);
            expect(around.lines.join("\n"), what).toContain("Install @cantic/maze there first, and run this again.");
            expect([besidesLooking(around), around.ran, fs.readdirSync(dir).sort()], what).toEqual([[], [], [...new Set(Object.keys(before).map((one) => one.split("/")[0]))].sort()]);
            // Whoever put the package in means it.
            expect(detect(project({ ...before, "package.json": JSON.stringify({ dependencies: { ...dependencies, "@cantic/maze": VERSION }, scripts }) })).action, what).toBe("manual");
        }
        const served: Record<string, unknown>[] = [
            { devDependencies: { vite: "7" }, dependencies: { fastify: "5" } },
            { devDependencies: { vite: "7" }, dependencies: { "@hono/node-server": "1" } },
            { devDependencies: { vite: "7" }, scripts: { start: "NODE_ENV=production node server.js" } },
            { devDependencies: { vite: "7" }, dependencies: { "@cantic/maze": VERSION } },
            { dependencies: { koa: "3" } },
        ];
        for (const files of served) {
            const around = surroundings(project({ "package.json": JSON.stringify(files) }));
            expect(await main(["shop.acme-store.com"], around), JSON.stringify(files)).toBe(0);
            const said = around.lines.join("\n");
            expect(said).toContain("  1. Because it is not certain which of your files starts the server, nothing was edited. Put this into the file that starts your server, below what it loads:");
            // The service is not told that the plugin is in, as long as nobody has put it there: the private page goes on saying how.
            expect(around.calls.at(-1)).toMatchObject({ method: "GET", isInstalled: false });
        }
        for (const [dependencies, more] of [
            [{ astro: "7", "@astrojs/node": "11" }, { "astro.config.mjs": 'export default defineConfig({ output: "server", adapter: node({ mode: "standalone" }) });\n' }],
            [{ "@sveltejs/kit": "2", "@sveltejs/adapter-static": "3" }, { "svelte.config.js": 'import adapter from "@sveltejs/adapter-node";\n' }],
            [{ astro: "7", "@astrojs/vercel": "9", "@astrojs/node": "11" }, { "astro.config.mjs": "export default { adapter: process.env.VERCEL ? vercel() : node() };\n" }],
            [{}, { "server.js": 'require("node:http").createServer(answer).listen(8080);\n' }],
        ] as [Record<string, string>, Record<string, string>][]) {
            expect(detect(project({ "package.json": JSON.stringify({ dependencies }), ...more })).action, Object.keys(more)[0]).toBe("manual");
        }
    });

    it("says so where a website lives under a path of a larger one, and still takes out what was put in there before", async () => {
        for (const settings of ['export default { basePath: "/docs" };\n', 'export default { output: "export" };\n']) {
            const dir = project({ "package.json": pkg({ next: "16.0.0" }), "next.config.mjs": settings, "app/page.tsx": "" });
            const around = surroundings(dir);
            expect(await main(["shop.acme-store.com"], around)).toBe(1);
            expect([besidesLooking(around), around.ran, fs.readdirSync(dir).sort()]).toEqual([[], [], ["app", "next.config.mjs", "package.json"]]);
            if (settings.includes("basePath")) {
                expect(around.lines).toEqual(["Stopped: This website lives under /docs of a larger one (basePath). The plugin only works on a website that has its address to itself, so nothing was changed."]);
            }
            fs.writeFileSync(path.join(dir, "proxy.js"), nextFile("proxy"));
            expect(await main(["remove"], surroundings(dir))).toBe(0);
            expect(fs.existsSync(path.join(dir, "proxy.js"))).toBe(false);
        }
        const plain = project({ "package.json": pkg({ next: "16.0.0" }), "next.config.mjs": 'export default { basePath: "" /* basePath: "/docs" */ };\n' });
        expect(detect(plain).kind).toBe("next");
    });

    it("stops as well where the path of a larger website is written another way, or only shows once it is built", () => {
        const at = (settings: string, more: Record<string, string> = {}) => project({ "package.json": pkg({ next: "16.0.0", ...more }), "next.config.mjs": settings });
        for (const settings of [
            'const basePath = "/docs";\nexport default { basePath };',
            'const under = "/docs";\nexport default { reactStrictMode: true, basePath: under };',
            'const config = {};\nconfig.basePath = "/docs";\nexport default config;',
            'export default { "basePath": `/docs` };',
        ]) {
            expect(() => detect(at(settings)), settings).toThrow("This website lives under /docs of a larger one (basePath). The plugin only works on a website that has its address to itself, so nothing was changed.");
            // There it never sees anything, whoever put it in.
            expect(() => detect(at(settings, { "@cantic/maze": VERSION })), settings).toThrow("lives under /docs");
        }
        for (const settings of [
            'const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/docs";\nexport default { basePath };',
            'export default { basePath: process.env.BASE_PATH || "" };',
            'const { basePath } = require("./settings");\nmodule.exports = { basePath };',
            'export default { basePath: isLive ? "" : "/preview" };',
            'const nextConfig = {};\nif (isLive) nextConfig.basePath = prefix;\nexport default nextConfig;',
        ]) {
            expect(() => detect(at(settings)), settings).toThrow(
                /^This website may live under a path of a larger one: what basePath is in next\.config\.mjs only shows once it is built\. The plugin only works on a website that has its address to itself, so nothing was changed\.\nIs it empty where your website runs\? Install @cantic\/maze there first, and run this again\.$/,
            );
            expect(detect(at(settings, { "@cantic/maze": VERSION })).action, settings).toBe("create");
        }
        for (const settings of [
            "export default { basePath: undefined };",
            'const basePath = "";\nexport default { basePath, output: "standalone" };',
            // Of a single address that leads elsewhere, and not of the website.
            'export default { async redirects() { return [{ source: "/old", destination: "https://shop.example.com", basePath: false, permanent: true }]; } };',
            'export default { env: { site: config.basePath } };',
        ]) {
            expect(detect(at(settings)).action, settings).toBe("create");
        }
    });

    it("stops where Next.js runs behind a server that speaks HTTP/2: with any proxy file it answers nothing but errors there", async () => {
        const files = {
            "package.json": pkg({ next: "16.0.0" }),
            "server.js": 'const next = require("next");\nconst http2 = require("node:http2");\nconst app = next({ dev });\napp.prepare().then(() => http2.createSecureServer({ key, cert }, app.getRequestHandler()).listen(3000));\n',
        };
        const dir = project(files);
        const around = surroundings(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(1);
        expect(around.lines.join("\n")).toContain("Stopped: This website runs behind a server of its own that speaks HTTP/2 (server.js). Next.js answers every request there with an error as soon as a website has a proxy file, and the plugin is one, so nothing was changed.");
        expect([besidesLooking(around), around.ran, fs.readdirSync(dir).sort()]).toEqual([[], [], ["package.json", "server.js"]]);
        for (const server of [
            'import next from "next";\nimport { createSecureServer } from "http2";\nconst app = next({});\ncreateSecureServer(options, app.getRequestHandler());\n',
            'import next from "next";\nimport * as h2 from "node:http2";\nconst app = next({});\nh2.createServer(app.getRequestHandler());\n',
        ]) {
            expect(() => detect(project({ ...files, "server.js": server })), server).toThrow("speaks HTTP/2 (server.js)");
        }
        // A server that speaks HTTP/1.1, one that only asks others over HTTP/2, and one that has nothing to do with Next.js.
        for (const server of [
            'const next = require("next");\nconst { createServer } = require("node:http");\nconst app = next({});\ncreateServer(app.getRequestHandler());\n',
            'const next = require("next");\nconst http = require("http");\nconst http2 = require("http2");\nhttp2.connect("https://api.example.com");\nconst app = next({});\nhttp.createServer(app.getRequestHandler());\n',
            'const http2 = require("http2");\nhttp2.createServer(answer).listen(1);\n',
        ]) {
            expect(detect(project({ ...files, "server.js": server })).action, server).toBe("create");
        }
        // Whoever put the package in knows better, and it goes out again wherever it is.
        expect(detect(project({ ...files, "package.json": pkg({ next: "16.0.0", "@cantic/maze": VERSION }) })).action).toBe("create");
        expect(detect(dir, false).action).toBe("create");
    });

    it("sets a value in a settings file without disturbing the rest", () => {
        expect(setEnv("", "CANTIC_SITE_KEY", "a")).toBe("CANTIC_SITE_KEY=a\n");
        expect(setEnv("PORT=3000", "CANTIC_SITE_KEY", "a")).toBe("CANTIC_SITE_KEY=a\nPORT=3000");
        expect(setEnv("PORT=3000\nCANTIC_SITE_KEY=old\nNAME=x\n", "CANTIC_SITE_KEY", "new")).toBe("PORT=3000\nCANTIC_SITE_KEY=new\nNAME=x\n");
    });

    it("knows when a settings file is kept out of the repository", () => {
        expect(ignores("node_modules\n.env*\n", ".env.local")).toBe(true);
        expect(ignores(".env.local\n", ".env.local")).toBe(true);
        expect(ignores("*.local\n", ".env.local")).toBe(true);
        expect(ignores(".env*.local\n", ".env.local")).toBe(true);
        expect(ignores("/.env\n", ".env")).toBe(true);
        expect(ignores("node_modules\n", ".env")).toBe(false);
        expect(ignores(".env.local\n", ".env")).toBe(false);
        // A dot more is another file, and a line may take back what one before it said.
        expect(ignores(".env.*\n", ".env")).toBe(false);
        expect(ignores(".env.*\n!.env.example\n", ".env.local")).toBe(true);
        expect(ignores(".env*\n!.env.local\n", ".env.local")).toBe(false);
        expect(ignores("!.env\n.env\n", ".env")).toBe(true);
    });
});

describe("a website on any other server in Node.js", () => {
    const LINE = 'import("@cantic/maze/start").catch(console.error); // Cantic Maze: in front of this server';
    const NEEDS = "The package has to be in node_modules where this runs: without it Node does not start your website.";
    const MAIN = 'import { NestFactory } from "@nestjs/core";\nimport { AppModule } from "./app.module";\n\nasync function bootstrap() {\n    const app = await NestFactory.create(AppModule);\n    await app.listen(3000);\n}\nbootstrap();\n';
    const manifest = (scripts: Record<string, string>, deps: Record<string, string> = { koa: "3" }, more = {}) => JSON.stringify({ name: "shop", scripts, dependencies: deps, ...more }, null, 2);

    it("gets one line, in the file that starts its server, and nothing else of it is touched", async () => {
        const files = { "package.json": manifest({ start: "nest start", "start:prod": "node dist/main" }, { "@nestjs/core": "11" }), "src/main.ts": MAIN, Dockerfile: 'FROM node:24\nCMD ["node", "dist/main"]\n' };
        const dir = project(files);
        const dry = surroundings(dir);
        await main(["shop.acme-store.com", "--dry-run"], dry);
        expect(dry.lines.join("\n")).toContain(`  Change src/main.ts\n      + ${LINE}\n`.replace("src/main.ts", path.join("src", "main.ts")));
        const around = surroundings(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const after = MAIN.replace('"./app.module";\n', `"./app.module";\n${LINE}\n`);
        expect(file(dir, "src/main.ts")).toBe(after);
        const said = around.lines.join("\n");
        expect(said).toContain(`Added the plugin to ${path.join("src", "main.ts")}.`);
        // The line goes wherever the code goes: how the website is started stays as it is, in its scripts and at its host.
        expect([file(dir, "package.json"), file(dir, "Dockerfile")]).toEqual([files["package.json"].replace(/\n\}$/, `,\n  "cantic": { "site": "${NUMBER}" }\n}`), files.Dockerfile]);
        // By that number it gets its key by itself: there is none to set.
        expect(said).not.toContain("CANTIC_SITE_KEY");
        expect(said).not.toContain("--import");
        expect(said).not.toContain("Dockerfile");
        expect(around.calls.at(-1)).toMatchObject({ method: "GET", isInstalled: true });
        for (const args of [["shop.acme-store.com"], ["update"]]) {
            const again = surroundings(dir);
            expect(await main(args, again)).toBe(0);
            expect(again.lines).toContain(`${path.join("src", "main.ts")} already has the plugin.`);
            expect(file(dir, "src/main.ts")).toBe(after);
        }
        await main(["remove"], surroundings(dir));
        expect(Object.fromEntries(Object.keys(files).map((name) => [name, file(dir, name)]))).toEqual(files);
    });

    it("is written in the file's own way, and any way to write that line is taken out of it again", async () => {
        const js = manifest({ start: "node server.js" });
        for (const [before, after] of [
            ["#!/usr/bin/env node\n'use strict'\nconst Koa = require('koa')\nnew Koa().listen(80)\n", "#!/usr/bin/env node\n'use strict'\nimport('@cantic/maze/start').catch(console.error) // Cantic Maze: in front of this server\nconst Koa = require('koa')\nnew Koa().listen(80)\n"],
            // Without a semicolon the bracket would belong to the line above it.
            ["import Koa from 'koa'\n\n(async () => new Koa().listen(80))()\n", "import Koa from 'koa'\nimport('@cantic/maze/start').catch(console.error); // Cantic Maze: in front of this server\n\n(async () => new Koa().listen(80))()\n"],
        ]) {
            const dir = project({ "package.json": js, "server.js": before });
            await main(["shop.acme-store.com"], surroundings(dir));
            expect(file(dir, "server.js")).toBe(after);
            expect(ts.transpileModule(after, { reportDiagnostics: true, fileName: "server.js", compilerOptions: { allowJs: true } }).diagnostics).toEqual([]);
            await main(["remove"], surroundings(dir));
            expect(file(dir, "server.js")).toBe(before);
        }
        const rest = 'const Koa = require("koa");\nnew Koa().listen(80);\n';
        for (const line of ['import "@cantic/maze/start";', "import '@cantic/maze/start' // first", 'require("@cantic/maze/start");', 'void import("@cantic/maze/start");', 'await import("@cantic/maze/start");', 'import("@cantic/maze/start").catch(\n    console.error,\n);']) {
            const dir = project({ "package.json": manifest({ start: "node server.js" }, { koa: "3", "@cantic/maze": VERSION }), "server.js": `${line}\n${rest}` });
            expect(detect(dir), line).toMatchObject({ action: "already", file: "server.js" });
            await main(["remove"], surroundings(dir));
            expect(file(dir, "server.js"), line).toBe(rest);
        }
        // Not one that is part of something else, nor one that is only noted.
        const theirs = `if (isLive) import("@cantic/maze/start");\n// import("@cantic/maze/start").catch(console.error);\n${rest}`;
        const kept = project({ "package.json": js, "server.js": theirs });
        await main(["remove"], surroundings(kept));
        expect(file(kept, "server.js")).toBe(theirs);
    });

    it("is changed only where it is certain which file that is", () => {
        const SERVES = 'import { serve } from "@hono/node-server";\nserve(app);\n';
        const LISTENS = 'require("http").createServer(answer).listen(80);\n';
        const PAGE = 'document.querySelector("form").submit();\n';
        const at = (scripts: Record<string, string>, files: Record<string, string>, deps?: Record<string, string>, more?: object) => {
            const { action, file: where } = detect(project({ "package.json": manifest(scripts, deps, more), ...files }));
            return action === "line" ? where.replaceAll(path.sep, "/") : action;
        };
        const start = { start: "node server.js" };
        const built = { start: "node dist/index.js" };
        const yes: [what: string, scripts: Record<string, string>, files: Record<string, string>, more: object, file: string][] = [
            ["what Node runs", start, { "server.js": "", "src/server.js": LISTENS }, {}, "server.js"],
            ["a folder", { start: "node ." }, { "lib/main.js": LISTENS }, { main: "./lib/main.js" }, "lib/main.js"],
            ["without its ending", { start: "node ./src" }, { "src/index.mjs": LISTENS }, {}, "src/index.mjs"],
            ["written in TypeScript, and run", { start: "tsx src/index.ts" }, { "src/index.ts": SERVES }, {}, "src/index.ts"],
            ["made of TypeScript beside it", start, { "server.ts": LISTENS, "server.js": LISTENS }, {}, "server.ts"],
            ["made of what lies in src", built, { "src/index.ts": SERVES, "src/app.ts": "" }, {}, "src/index.ts"],
            ["made of what lies at the top", { start: "node build/server.js" }, { "server.ts": LISTENS }, {}, "server.ts"],
            ["made with its folder", { start: "node dist/src/main.js", server: "node dist/src/main" }, { "src/main.ts": LISTENS }, {}, "src/main.ts"],
            ["kept out of the repository, for it is made", { start: "node lib/index.js" }, { ".gitignore": "lib/\n", "lib/index.js": LISTENS, "src/index.ts": LISTENS }, {}, "src/index.ts"],
            ["Fastify's own command", { start: "fastify start -l info app.js" }, { "app.js": "export default async function (fastify) {}\n" }, {}, "app.js"],
        ];
        for (const [what, scripts, files, more, where] of yes) {
            expect(at(scripts, files, undefined, more), what).toBe(where);
        }
        const no: [what: string, scripts: Record<string, string>, files: Record<string, string>, deps?: Record<string, string>][] = [
            ["there is no such file", start, { "src/index.js": LISTENS }],
            ["nothing says what is started", { dev: "node server.js" }, { "server.js": LISTENS }],
            ["two are started", { start: "node api.js & node web.js" }, { "api.js": LISTENS, "web.js": LISTENS }],
            ["it says that it was made, and not of what", { start: "node lib/index.js" }, { "lib/index.js": `"use strict";\nObject.defineProperty(exports, "__esModule", { value: true });\n${LISTENS}` }],
            ["it may be a page's script by the same name", built, { "src/index.ts": PAGE, "server/main.ts": LISTENS }],
            ["a page does load it", built, { "src/index.ts": LISTENS, "index.html": '<script type="module" src="/src/index.ts"></script>' }],
            ["it may be made of either", built, { "src/index.ts": LISTENS, "index.ts": LISTENS }],
            // Neither can build a line that loads something later on.
            ["Rollup makes one file of it", built, { "src/index.ts": LISTENS }, { koa: "3", rollup: "4" }],
            ["what took its place does", built, { "src/index.ts": LISTENS }, { koa: "3", rolldown: "1" }],
            ["TypeScript writes modules of 2015", built, { "src/index.ts": LISTENS, "tsconfig.json": '{ "compilerOptions": { "module": "ES6" } }' }],
            ["the framework has the server", { start: "node build" }, { "build/index.js": LISTENS }, { "@sveltejs/kit": "3", "@sveltejs/adapter-node": "6" }],
        ];
        for (const [what, scripts, files, deps] of no) {
            expect(at(scripts, files, deps), what).toBe("manual");
        }
        // An Express server whose file cannot be told by its app may be told by this.
        expect(at({ start: "node ./apps/shop/run.js" }, { "apps/shop/run.js": 'require("express")().listen(80);\n' }, { express: "5" })).toBe("apps/shop/run.js");
    });

    it("is told both ways where that is not certain, and what the second one needs", async () => {
        const said = async (dependencies: Record<string, string>, more: Record<string, string> = {}) => {
            const dir = project({ "package.json": manifest({ dev: "node dev.js" }, dependencies), ...more });
            const around = surroundings(dir);
            expect(await main(["shop.acme-store.com"], around)).toBe(0);
            const all = around.lines.join("\n");
            // Nobody is given that word without what it needs.
            expect(all.split("--import").length - 1).toBeLessThanOrEqual(all.split(NEEDS).length - 1);
            expect(around.calls.at(-1)).toMatchObject({ method: "GET", isInstalled: false });
            return all;
        };
        const ways = (file: string) => `     Or have Node load it before your code. ${NEEDS}\n       node --import @cantic/maze/start ${file}\n`;
        expect(await said({ koa: "3" })).toContain(`  1. Because it is not certain which of your files starts the server, nothing was edited. Put this into the file that starts your server, below what it loads:\n       import("@cantic/maze/start").catch(console.error);\n${ways("<the file that starts your server>")}`);
        expect(await said({ nuxt: "4" })).toContain(`  1. Because Nuxt makes the server when it builds your website, nothing was edited. Make a file server/plugins/maze.ts of these lines:\n       import("@cantic/maze/start").catch(console.error);\n\n       export default defineNitroPlugin(() => undefined);\n${ways(".output/server/index.mjs")}`);
        expect(await said({ "@sveltejs/kit": "3", "@sveltejs/adapter-node": "6" })).toContain(`Put this into src/hooks.server.ts, or make that file of it:\n       import("@cantic/maze/start").catch(console.error);\n${ways("build")}`);
        expect(await said({ astro: "7", "@astrojs/node": "11" }, { "astro.config.mjs": "export default { adapter: node() };\n" })).toContain(`Have Node load the plugin before your code. ${NEEDS}\n       node --import @cantic/maze/start dist/server/entry.mjs\n`);
        const worker = await said({ hono: "5", wrangler: "4" });
        expect(worker).toContain("  1. Because this is not a kind of website the installer sets up by itself yet, nothing was edited. Where your Worker is the website itself, put the plugin around its answers, in place of export default app:\n       import { withMaze } from \"@cantic/maze/cloudflare\";\n");
        expect(worker).not.toContain("--import");
    });

    it("is shown its key where it is a Cloudflare Worker, which nobody can hand one to, and what Cloudflare's free plan does to a website", async () => {
        for (const files of [{}, { "wrangler.toml": "" }, { "wrangler.jsonc": "{}" }] as Record<string, string>[]) {
            const dir = project({ "package.json": manifest({ dev: "wrangler dev" }, { hono: "5" }, { devDependencies: { wrangler: "4" } }), ...files });
            const around = surroundings(dir);
            expect(await main(["shop.acme-store.com"], around)).toBe(0);
            const all = around.lines.join("\n");
            expect(all).toContain(`npx wrangler secret put CANTIC_SITE_KEY\n     and paste this when it asks:\n       ${KEY}\n`);
            expect(all).not.toContain("there is no key to set");
            expect(all).toContain("100,000 requests a day");
            expect(all).toContain("Fail open");
            // A number says nothing to a Worker, and there is none in its code.
            expect(file(dir, "package.json")).not.toContain("cantic");
        }
    });

    describe("is a Cloudflare Worker by its settings", () => {
        // Many have the tool that makes one on their computer or at the top of their repository, and not among the packages of this folder.
        const TOML = 'name = "shop"\nmain = "src/index.ts"\ncompatibility_date = "2026-12-01"\n';
        const CODE = { "src/index.ts": 'export default { fetch: () => new Response("hi") };\n' };
        /** What the installer says in a folder with these files. */
        const asked = async (files: Record<string, string>, ...words: string[]) => {
            const dir = project(files);
            const around = surroundings(dir);
            const code = await main(words.length === 0 ? ["shop.acme-store.com"] : words, around);
            return { code, all: around.lines.join("\n"), dir, asked: besidesLooking(around) };
        };

        it("that name its code, in whatever way they are written", async () => {
            const jsonc = '{\n  // ours\n  "$schema": "node_modules/wrangler/config-schema.json",\n  "name": "shop",\n  "main": "./src/index.js",\n}\n';
            for (const settings of [{ "wrangler.toml": TOML }, { "wrangler.toml": TOML.replaceAll('"', "'").replaceAll(" = ", "=") }, { "wrangler.jsonc": jsonc }, { "wrangler.json": '{"name":"shop","main":"worker.mjs"}' }] as Record<string, string>[]) {
                for (const dependencies of [{}, { hono: "5" }] as Record<string, string>[]) {
                    const { code, all, dir } = await asked({ "package.json": manifest({}, dependencies), ...CODE, ...settings });
                    expect(code, JSON.stringify(settings)).toBe(0);
                    expect(all).toContain("One that only stands in front of your website is this line alone:");
                    expect(all).toContain(`npx wrangler secret put CANTIC_SITE_KEY\n     and paste this when it asks:\n       ${KEY}\n`);
                    expect(file(dir, "package.json"), "a number says nothing to it").not.toContain("cantic");
                }
            }
        });

        it("and not by those of a website of files, by a line that is switched off, or by those of another language", async () => {
            const none: [string, Record<string, string>][] = [
                ["files", { "wrangler.toml": 'name = "shop"\npages_build_output_dir = "./dist"\n' }],
                ["files in JSON", { "wrangler.jsonc": '{ "name": "shop", "assets": { "directory": "./dist" } }' }],
                ["switched off", { "wrangler.toml": '# main = "src/index.ts"\n' }],
                ["switched off in JSON", { "wrangler.jsonc": '{\n  // "main": "src/index.ts"\n}\n' }],
                ["Python", { "wrangler.toml": 'main = "src/entry.py"\n' }],
                ["another name", { "wrangler.toml": 'domain = "src/index.ts"\n' }],
            ];
            for (const [what, settings] of none) {
                const { code, all, asked: its } = await asked({ "package.json": manifest({}, {}), ...CODE, ...settings });
                expect([code, its], what).toEqual([1, []]);
                expect(all, what).toContain("Nothing in this folder starts a server in Node.js that the plugin could run in, so nothing was changed.");
            }
            // One in Rust names what is made of it. That is a website in another language, as it is without those settings.
            const rust = { ...CODE, "package.json": manifest({}, {}), "Cargo.toml": '[package]\nname = "shop"\n' };
            const [its, without] = [await asked({ ...rust, "wrangler.toml": 'main = "build/worker/shim.mjs"\n' }), await asked(rust)];
            const saidOf = ({ all, dir }: { all: string; dir: string }) => all.replaceAll(path.basename(dir), "");
            expect([its.code, saidOf(its)]).toEqual([without.code, saidOf(without)]);
            expect(its.all).not.toContain("wrangler secret put");
        });

        it("unless the website runs in Node, or is made by what puts its own Worker together", async () => {
            const own = await asked({ "package.json": manifest({ start: "node server.js" }, {}), "server.js": 'require("node:http").createServer(answer).listen(3000);\n', "wrangler.toml": TOML });
            expect(own.code).toBe(0);
            expect(own.all).not.toContain("wrangler secret put");
            expect(file(own.dir, "package.json")).toContain(NUMBER);
            const nuxt = await asked({ "package.json": manifest({}, { nuxt: "4" }), "wrangler.toml": TOML.replace("src/index.ts", ".output/server/index.mjs") });
            expect(nuxt.all).toContain("Because Nuxt makes the server when it builds your website");
        });

        it("and is told what it needs first where it has no package.json", async () => {
            const { code, all, asked: its } = await asked({ ...CODE, "wrangler.toml": TOML });
            expect([code, its]).toEqual([1, []]);
            expect(all).toBe("Stopped: This is a Cloudflare Worker without a package.json. The plugin is a package, so it needs one. Run this here, and then the same line again:\n  npm init -y\nNothing was changed.");
            // Nobody has to make one to take the plugin out.
            expect((await asked({ ...CODE, "wrangler.toml": TOML }, "remove")).all).not.toContain("npm init");
        });
    });

    it("is told the lines of Express where it is one, and its file cannot be picked out", async () => {
        const app = 'const express = require("express");\nconst app = express();\napp.listen(80);\n';
        for (const [more, load] of [[{}, 'const { mazeNode } = require("@cantic/maze/node");'], [{ type: "module" }, 'import { mazeNode } from "@cantic/maze/node";']] as [object, string][]) {
            const dir = project({ "package.json": manifest({ dev: "node app.js" }, { express: "5" }, more), "app.js": app, "server.js": app });
            const around = surroundings(dir);
            expect(await main(["shop.acme-store.com"], around)).toBe(0);
            const all = around.lines.join("\n");
            expect(all).toContain(`  1. Because the file that starts your server could not be picked out with certainty, nothing was edited. In the file where you call express(), add right after it:\n       app.use(mazeNode());\n     and at the top:\n       ${load}\n`);
            expect(all).not.toContain("@cantic/maze/start");
            expect([file(dir, "app.js"), file(dir, "server.js")]).toEqual([app, app]);
        }
    });

    it("may be a program out of node_modules, which has nothing of the website's before it: that loads the plugin first, wherever its package lies", async () => {
        const start = "react-router-serve ./build/server/index.js";
        const serve = (bin: string) => JSON.stringify({ name: "@react-router/serve", bin: { "react-router-serve": bin } });
        const files = { "package.json": `{ "scripts": { "start": "${start}" }, "dependencies": { "@react-router/serve": "8" } }\n` };
        const dir = project({ ...files, "node_modules/@react-router/serve/package.json": serve("bin.js") });
        const around = surroundings(dir);
        await main(["shop.acme-store.com"], around);
        const command = (bin: string) => `node --import=@cantic/maze/start ./node_modules/@react-router/serve/${bin} ./build/server/index.js`;
        const now = (bin: string) => files["package.json"].replace(start, command(bin)).replace(/ \}\n$/, `, "cantic": { "site": "${NUMBER}" } }\n`);
        expect(file(dir, "package.json")).toBe(now("bin.js"));
        expect(around.lines.join("\n")).toContain('Changed package.json: "start" loads the plugin before the server.');
        // It gets its key by itself, like any server.
        expect(around.lines.join("\n")).not.toContain("CANTIC_SITE_KEY");
        expect(around.lines.join("\n")).toContain(`  1. Have your website started by "start" of your package.json, or like this. ${NEEDS}\n       ${command("bin.js")}\n`);
        fs.writeFileSync(path.join(dir, "node_modules/@react-router/serve/package.json"), serve("bin.cjs"));
        await main(["update"], surroundings(dir));
        expect(file(dir, "package.json")).toBe(now("bin.cjs"));
        // Not to be found, it stays as it is.
        fs.rmSync(path.join(dir, "node_modules/@react-router"), { recursive: true });
        await main(["update"], surroundings(dir));
        expect(file(dir, "package.json")).toBe(now("bin.cjs"));
        await main(["remove"], surroundings(dir));
        expect(file(dir, "package.json")).toBe(files["package.json"]);

        // In a repository of several packages it may lie at the top.
        const top = project({ "package.json": JSON.stringify({ workspaces: ["apps/*"] }), "node_modules/@react-router/serve/package.json": serve("./bin.js"), "apps/web/package.json": files["package.json"] });
        await main(["shop.acme-store.com"], surroundings(path.join(top, "apps/web")));
        expect(file(top, "apps/web/package.json")).toContain("node --import=@cantic/maze/start ../../node_modules/@react-router/serve/bin.js ./build/server/index.js");
        // With no folder for it there is nothing to name.
        expect(detect(project(files)).action).toBe("manual");
    });

    it("may be an application that is one package and a command, with a script for that and without", async () => {
        const n8n = { "node_modules/n8n/package.json": JSON.stringify({ name: "n8n", bin: { n8n: "./bin/n8n" } }) };
        const scripted = project({ "package.json": manifest({ start: "N8N_PORT=80 n8n start" }, { n8n: "2" }), ...n8n });
        await main(["shop.acme-store.com"], surroundings(scripted));
        expect(file(scripted, "package.json")).toContain('"start": "N8N_PORT=80 node --import=@cantic/maze/start ./node_modules/n8n/bin/n8n start"');
        await main(["remove"], surroundings(scripted));
        expect(file(scripted, "package.json")).toBe(manifest({ start: "N8N_PORT=80 n8n start" }, { n8n: "2" }));
        // As npm leaves a folder in which somebody only installed it.
        const alone = surroundings(project({ "package.json": '{ "dependencies": { "n8n": "2" } }', ...n8n }));
        expect(await main(["shop.acme-store.com"], alone)).toBe(0);
        expect(alone.lines.join("\n")).toContain(`  1. Because the whole server is n8n, and none of it is in your code, nothing was edited. Have Node load the plugin before it. ${NEEDS}\n       node --import @cantic/maze/start ./node_modules/n8n/bin/n8n start\n`);
    });

    it("keeps the package as long as something of its owner's still has Node load it: without it nothing would start there", async () => {
        const docker = 'FROM node:24\nCMD ["node", "server.js"]\n';
        const files = { "package.json": manifest({ start: "node server.js" }, { koa: "3", "@cantic/maze": VERSION }), "server.js": "new Koa().listen(80);\n" };
        const dir = project({ ...files, Dockerfile: docker.replace('"node", ', '"node", "--import", "@cantic/maze/start", ') });
        const left = surroundings(dir);
        expect(await main(["remove"], left)).toBe(0);
        expect(left.lines.join("\n")).toContain("Dockerfile still names @cantic/maze, in lines of your own. Take those out.");
        expect(left.ran).toEqual([]);
        fs.writeFileSync(path.join(dir, "Dockerfile"), docker);
        const gone = surroundings(dir);
        await main(["remove"], gone);
        expect(gone.ran.map(({ command, args }) => `${command} ${args.join(" ")}`)).toEqual(["npm uninstall @cantic/maze"]);
    });

    it("is left as it is where the plugin is in its code, and where Node.js is too old for it", async () => {
        const scripts = { start: "node server.js" };
        const own = project({ "package.json": manifest(scripts), "server.js": 'const { mazeNode } = require("@cantic/maze/node");\nconst plugin = mazeNode();\n' });
        expect(detect(own)).toMatchObject({ kind: "unknown", action: "already", file: "server.js" });
        const server = { "server.js": "new Koa().listen(80);\n" };
        for (const [name, content, called] of [[".nvmrc", "v18.12.0\n", "18"], [".node-version", "16\n", "16"], ["Dockerfile", "FROM --platform=linux/amd64 node:18-alpine AS base\n", "18"]]) {
            const around = surroundings(project({ "package.json": manifest(scripts), ...server, [name]: content }));
            await main(["shop.acme-store.com"], around);
            expect(around.lines.join("\n")).toContain(`  1. Because it runs on Node.js ${called} (${name}), and the plugin needs version 20 or newer, nothing was edited. Once your website runs on a newer one, run this again.\n`);
        }
        const engines = (node: string) => detect(project({ "package.json": manifest(scripts, undefined, { engines: { node } }), ...server })).action;
        expect([engines("18.x"), engines("^16"), engines(">=18"), engines("20 || 22"), engines("24")]).toEqual(["manual", "manual", "line", "line", "line"]);
    });
});

describe("the site key and the website's repository", () => {
    /** git itself, where it is there: what it says is what counts. */
    const git = (args: string[], cwd: string) => spawnSync("git", ["-c", "user.name=x", "-c", "user.email=x@example.com", "-c", "core.excludesFile=", ...args], { cwd, encoding: "utf8" });
    const repository = (files: Record<string, string>) => {
        const dir = project(files);
        git(["init", "-q"], dir);
        git(["add", "-A", "-f"], dir);
        git(["commit", "-qm", "start"], dir);
        return dir;
    };
    /** Sets a website up, commits all there is, and gives what the repository has of the key. */
    const committed = async (dir: string, asks = true) => {
        const around = surroundings(dir, OWN_SERVICE);
        around.git = asks ? (args, cwd) => git(args, cwd).status : () => null;
        expect(await main(["shop.acme-store.com", ...AT_OWN], around)).toBe(0);
        git(["add", "-A"], dir);
        git(["commit", "-qm", "with the plugin"], dir);
        return { said: around.lines.join("\n"), has: git(["grep", "-l", KEY, "HEAD"], dir).stdout.trim() };
    };
    const SERVER = { "package.json": pkg({ express: "5", dotenv: "17" }), "server.js": 'const express = require("express");\nconst app = express();\napp.listen(3000);\n' };

    it("stays out of it, whatever .gitignore says, with git and without", async () => {
        for (const asks of [true, false]) {
            for (const ignored of ["node_modules\n", ".env.*\n!.env.example\n", ".env\n!.env\n", ".env\n", "*.env\n"]) {
                const { said, has } = await committed(repository({ ...SERVER, ".gitignore": ignored }), asks);
                expect(has, `${ignored} ${asks}`).toBe("");
                expect(said.includes("Added .env to .gitignore, so the key stays out of your repository."), ignored).toBe(![".env\n", "*.env\n"].includes(ignored));
                expect(said).not.toContain("Keep the site key out");
            }
            const next = { "package.json": pkg({ next: "16.2.7" }), "app/page.tsx": "" };
            expect((await committed(repository({ ...next, ".gitignore": ".env*\n!.env.local\n" }), asks)).has).toBe("");
            expect((await committed(repository(next), asks)).has).toBe("");
        }
    }, 30_000);

    it("is said to get into it where its file is part of it already, and never to stay out", async () => {
        const dir = repository({ ...SERVER, ".env": "PORT=3000\n", ".gitignore": "node_modules\n.env\n" });
        const { said, has } = await committed(dir);
        expect(has).toBe("HEAD:.env");
        expect(said).not.toContain("stays out of your repository");
        expect(said).toContain("  1. Keep the site key out of your repository: it is in .env, and that file is part of the repository already. Whoever has the key can get past the plugin. Take the file out of git, which leaves it on this computer, and commit that:\n       git rm --cached .env\n     Or take the line with CANTIC_SITE_KEY out of it again, and set it only where your website runs.");
        // What it says to do does it.
        git(["rm", "-q", "--cached", ".env"], dir);
        git(["commit", "-qm", "without it"], dir);
        const later = await committed(dir);
        expect([later.has, later.said.includes("Keep the site key out")]).toEqual(["", false]);
        expect(file(dir, ".env")).toContain(KEY);
        // The same for a file that nothing keeps out yet: from then on something does.
        const open = repository({ "package.json": pkg({ next: "16.2.7" }), ".env.local": "A=1\n" });
        expect((await committed(open)).said).toContain("Added .env.local to .gitignore.\n");
    });
});

describe("setting a website up", () => {
    it("does everything for a Next.js website in one go", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), "tsconfig.json": "{}", "app/page.tsx": "", ".gitignore": "node_modules\n" });
        const around = surroundings(dir);

        expect(await main(["init", "shop.acme-store.com"], around)).toBe(0);
        expect(around.calls[0]).toMatchObject({ url: `${DEFAULT_ENDPOINT}/v1/sites`, method: "POST", body: { site: "shop.acme-store.com" } });
        // npm is told to keep its advice about other packages to itself.
        expect(around.ran).toEqual([{ command: "npm", args: ["install", SPEC, "--no-audit", "--no-fund"], cwd: dir, isLast: true }]);
        expect(file(dir, "proxy.ts")).toBe(nextFile("proxy"));
        // There is no secret in the folder, and so nothing to keep out of the repository, and nothing to carry anywhere.
        expect(fs.readdirSync(dir).sort()).toEqual([".gitignore", "app", "package.json", "proxy.ts", "tsconfig.json"]);
        expect(file(dir, ".gitignore")).toBe("node_modules\n");

        const said = around.lines.join("\n");
        expect(said).toContain("No account needed");
        expect(said).toContain("Added proxy.ts.");
        expect(said).toContain("Installed the package.");
        expect(said).toContain(OWNER);
        expect(around.calls.at(-1)).toMatchObject({ url: `${DEFAULT_ENDPOINT}/v1/check`, auth: `Bearer ${KEY}` });

        // What is left is one step, and nothing of a key.
        expect(said).toContain("ONE STEP LEFT:");
        expect(said).toContain(" your website the way you always do. That is all: there is no key to set. It does nothing before that. Your private page says by itself once it is connected.");
        expect(said).not.toContain(KEY);
        expect(said).not.toContain("CANTIC_SITE_KEY");
        expect(said).not.toContain("CANTIC_ENDPOINT");

        // A website that was only just set up is not connected, and that is not said as a problem.
        expect(said).not.toContain("Not connected yet");
        expect(around.calls.at(-1)).toMatchObject({ method: "GET", isInstalled: true });
        expect(said).toContain(`To take it all out again: ${RUN} remove`);
        // Whoever looks at a terminal looks at its end: what is left to do stands there.
        expect(around.lines.at(-1)).toMatch(/^  1\. (?:Commit what changed|Deploy)/);
        expect(said).not.toMatch(BY_ADDRESS);
    });

    it("comes from the public registry, this very version, and from a service of one's own only where that is meant", async () => {
        expect(specAt("https://maze.cantic.ai/")).toBe(SPEC);
        expect(specAt("http://127.0.0.1:8787")).toBe(`http://127.0.0.1:8787/pkg/maze-${VERSION}.tgz`);
        expect(USAGE).not.toMatch(BY_ADDRESS);
        expect(USAGE).toContain(`${RUN} <your website's address>`);

        // With a key that was handed over, nobody is signed up and no service says what to install.
        const handed = project({ "package.json": pkg({ next: "16.2.7" }) });
        const withKey = surroundings(handed);
        expect(await main(["init", "--key", KEY], withKey)).toBe(0);
        expect(withKey.calls.map((call) => call.url)).toEqual([`${DEFAULT_ENDPOINT}/v1/check`]);
        expect(withKey.ran).toEqual([{ command: "npm", args: ["install", SPEC, "--no-audit", "--no-fund"], cwd: handed, isLast: true }]);
        expect(withKey.lines.join("\n")).not.toMatch(BY_ADDRESS);
        // Its owner already has the page the key came from: there is no link to print, and it says where to look.
        expect(withKey.lines.join("\n")).toContain("The live view is on the private page this website's key came from.");
        expect(withKey.lines.join("\n")).not.toContain("Keep this link to yourself");

        // The same at another service, which is then where the package comes from.
        const elsewhere = project({ "package.json": pkg({ next: "16.2.7" }), "yarn.lock": "" });
        const other = surroundings(elsewhere, "http://127.0.0.1:8787");
        expect(await main(["init", "--key", KEY, "--endpoint", "http://127.0.0.1:8787"], other)).toBe(0);
        expect(other.ran[0].args).toEqual(["add", `@cantic/maze@http://127.0.0.1:8787/pkg/maze-${VERSION}.tgz`]);
        expect(other.lines.join("\n")).toContain(`npx -y http://127.0.0.1:8787/pkg/maze-${VERSION}.tgz remove`);

        // Whoever asks for another one gets that.
        const asked = project({ "package.json": pkg({ next: "16.2.7" }) });
        const named = surroundings(asked);
        expect(await main(["init", "shop.acme-store.com", "--package", "@cantic/maze@next"], named)).toBe(0);
        expect(named.ran[0].args.slice(0, 2)).toEqual(["install", "@cantic/maze@next"]);
    });

    it("says so at once when the website is already connected", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }) });
        const around = surroundings(dir);
        around.connected = true;
        expect(await main(["init", "shop.acme-store.com"], around)).toBe(0);
        const said = around.lines.join("\n");
        expect(said).toContain("Connected. 82 entrances are armed.");
        expect(said).not.toContain("It connects by itself");
    });

    it("saves the key and says where it goes where the maze service is one of somebody's own", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), "tsconfig.json": "{}", "app/page.tsx": "", ".gitignore": "node_modules\n" });
        const around = surroundings(dir, OWN_SERVICE);
        expect(await main(["shop.acme-store.com", ...AT_OWN], around)).toBe(0);
        expect(file(dir, "proxy.ts")).toBe(wiring.nextFile("proxy"));
        expect(file(dir, ".env.local")).toBe(`CANTIC_SITE_KEY=${KEY}\nCANTIC_ENDPOINT=${OWN_SERVICE}\n`);
        expect(file(dir, ".gitignore")).toBe("node_modules\n# Cantic Maze: the site key stays out of the repository.\n.env.local\n");
        expect(fs.statSync(path.join(dir, ".env.local")).mode & 0o777).toBe(0o600);
        const said = around.lines.join("\n");
        expect(said).toContain("2 STEPS LEFT:");
        expect(said).toContain(`  1. Add this setting where your website is hosted. On Vercel, Netlify, Render, Railway and most others it goes under Environment Variables, and on a server of your own into its .env.local:\n       CANTIC_SITE_KEY=${KEY}`);
        expect(said).toContain("On Vercel that is here: https://vercel.com/d?to=%2F%5Bteam%5D%2F%5Bproject%5D%2Fsettings%2Fenvironment-variables");
        expect(said).toContain(" your website the way you always do. It does nothing before that. Your private page says by itself once it is connected.");
    });

    it("signs a website up by the address that it sends its visitors to", async () => {
        const signed = async (typed: string, leadsTo?: string) => {
            const around = surroundings(project({ "package.json": pkg({ next: "16.2.7" }) }));
            around.leadsTo = leadsTo;
            await main([typed], around);
            return { site: (around.calls[0]?.body as { site: string }).site, said: around.lines.join("\n") };
        };
        const moved = await signed("acme-store.com", "https://www.acme-store.com/en");
        expect(moved.site).toBe("https://www.acme-store.com");
        expect(moved.said).toContain("acme-store.com sends its visitors on to www.acme-store.com, so that is your website's address.");
        expect((await signed("https://www.acme-store.com", "https://acme-store.com/")).site).toBe("https://acme-store.com");
        const secured = await signed("http://acme-store.com", "https://acme-store.com/");
        expect([secured.site, secured.said.includes("sends its visitors on")]).toEqual(["https://acme-store.com", false]);
        expect((await signed("http://acme-store.com", "https://www.acme-store.com/")).site).toBe("https://www.acme-store.com");
        // The very same line once more signs nobody up again.
        const dir = project({ "package.json": pkg({ next: "16.2.7" }) });
        for (const round of [1, 2]) {
            const around = surroundings(dir);
            const usual = around.fetch;
            around.leadsTo = "https://www.acme-store.com/";
            around.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
                const answer = await usual(input, init);
                return String(input).endsWith("/v1/sites") ? Response.json({ ...((await answer.json()) as object), site: "https://www.acme-store.com" }) : answer;
            }) as typeof fetch;
            expect(await main(["acme-store.com"], around)).toBe(0);
            expect(around.calls.filter(({ url }) => url.endsWith("/v1/sites")), `round ${round}`).toHaveLength(round === 1 ? 1 : 0);
        }
        // Anything else only its owner can mean, or not.
        for (const [typed, leadsTo] of [["acme-store.com", "https://acme-store.com/home"], ["acme-store.com", "https://login.provider.com/"], ["acme-store.com", "http://www.acme-store.com/"], ["http://acme-store.com", "http://acme-store.com/"], ["https://acme-store.com", "http://acme-store.com/"], ["acme-store.com", undefined]] as [string, string | undefined][]) {
            expect((await signed(typed, leadsTo)).site, String(leadsTo)).toBe(typed);
        }
    });

    it("signs up a website that has no HTTPS yet by the address that it has", async () => {
        const signed = async (typed: string, refuses: string[], leadsTo?: string) => {
            const around = surroundings(project({ "package.json": pkg({ next: "16.2.7" }) }));
            Object.assign(around, { refuses, leadsTo });
            expect(await main([typed], around)).toBe(0);
            return { site: (around.calls[0]?.body as { site: string }).site, said: around.lines.join("\n"), visits: around.visits };
        };
        const bare = await signed("acme-store.com", ["https://"]);
        expect(bare.site).toBe("http://acme-store.com");
        expect(bare.visits.slice(0, 2)).toEqual(["https://acme-store.com/", "http://acme-store.com/"]);
        expect(bare.said).not.toContain("sends its visitors on");
        // Its certificate is only for its name with "www." in front, and its own server sends everybody there who comes without HTTPS.
        const misnamed = await signed("acme-store.com", ["https://acme-store.com"], "https://www.acme-store.com/");
        expect(misnamed.site).toBe("https://www.acme-store.com");
        expect(misnamed.said).toContain("acme-store.com sends its visitors on to www.acme-store.com, so that is your website's address.");
        expect((await signed("acme-store.com", ["https://"], "http://www.acme-store.com/")).site).toBe("http://www.acme-store.com");
        // It is not up yet, or somebody else is there, or its owner has said how it is reached.
        expect((await signed("acme-store.com", ["http"])).site).toBe("acme-store.com");
        expect((await signed("acme-store.com", ["https://"], "http://parked.example/")).site).toBe("acme-store.com");
        const said = await signed("https://acme-store.com", ["https://"]);
        expect(said.site).toBe("https://acme-store.com");
        expect(said.visits.join(" ")).not.toContain("http://");
        // One that has HTTPS is asked no more than it was, and where nothing answers they wait for that once.
        expect((await signed("acme-store.com", [])).visits.join(" ")).not.toContain("http://");
        const visits = (await signed("acme-store.com", ["http"])).visits.filter((url) => url.includes("acme-store.com"));
        expect(visits).toEqual(["https://acme-store.com/", "http://acme-store.com/"]);
    });

    it("prints the one setting where the website's folder says that it runs in many copies", async () => {
        for (const sign of [".vercel/project.json", "vercel.json", "netlify.toml"]) {
            const around = surroundings(project({ "package.json": pkg({ next: "16.2.7" }), [sign]: "" }));
            expect(await main(["shop.acme-store.com"], around), sign).toBe(0);
            const said = around.lines.join("\n");
            expect(said, sign).toContain("2 STEPS LEFT:");
            expect(said, sign).toContain(`CANTIC_SITE_KEY=${KEY}`);
            expect(said, sign).not.toContain("there is no key to set");
            // It is printed, and saved nowhere in the folder.
            expect(fs.readdirSync(around.cwd).filter((name) => name.startsWith(".env"))).toEqual([]);
        }
    });

    it("still finishes when the service cannot be asked at the end", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }) });
        const around = surroundings(dir);
        const usual = around.fetch;
        around.fetch = ((input: RequestInfo | URL, init?: RequestInit) => (String(input).endsWith("/v1/check") ? Promise.reject(new Error("offline")) : usual(input, init))) as typeof fetch;
        expect(await main(["init", "shop.acme-store.com"], around)).toBe(0);
        const said = around.lines.join("\n");
        expect(said).toContain("ONE STEP LEFT:");
        expect(said).toContain("could not be reached");
    });

    it("can be run twice without doing anything twice", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), ".gitignore": ".env*\n" });
        await main(["init", "shop.acme-store.com"], surroundings(dir));
        const lies = (version: string) => {
            fs.writeFileSync(path.join(dir, "package.json"), pkg({ next: "16.2.7", "@cantic/maze": version }));
            fs.mkdirSync(path.join(dir, "node_modules/@cantic/maze"), { recursive: true });
            fs.writeFileSync(path.join(dir, "node_modules/@cantic/maze/package.json"), JSON.stringify({ version }));
        };
        // Another version is not this one: what the installer's files load may not be in it, and the website would not build.
        lies("0.2.0");
        const older = surroundings(dir);
        await main(["init", "shop.acme-store.com", "--key", KEY], older);
        expect(older.ran.map((one) => one.args[1])).toEqual([SPEC]);
        lies(VERSION);
        const again = surroundings(dir);
        expect(await main(["init", "shop.acme-store.com", "--key", KEY], again)).toBe(0);
        expect(again.ran).toEqual([]);
        expect(again.calls.map((call) => call.url)).toEqual([`${DEFAULT_ENDPOINT}/v1/check`]);
        expect(file(dir, "proxy.js")).toBe(nextFile("proxy"));
        expect(file(dir, ".gitignore")).toBe(".env*\n");
        expect(again.lines.join("\n")).toContain("proxy.js already has the plugin.");
    });

    it("takes no key that the service does not know, whatever the website is written in", async () => {
        const websites: Record<string, string>[] = [{ "package.json": pkg({ next: "16.2.7" }), "app/layout.tsx": "" }, { "composer.json": '{"require":{"php":"^8.2"}}', "index.php": "<?php\n" }, { Dockerfile: 'FROM python:3.13\nCMD ["gunicorn", "app:app"]\n', "requirements.txt": "flask\n" }];
        for (const files of websites) {
            const dir = project(files);
            const wrong = Object.assign(surroundings(dir), { isUnknown: true });
            expect(await main(["--key", `${KEY}0`], wrong)).toBe(1);
            expect(wrong.lines).toEqual([`Stopped: ${DEFAULT_ENDPOINT} does not know this key. Copy the whole line from your website's private page once more. If that page is gone, leave the key out, and your website is signed up anew. Nothing was changed.`]);
            expect([wrong.typed, wrong.calls, wrong.ran]).toEqual([[`${KEY}0`], [], []]);
            expect(Object.keys(files).map((name) => file(dir, name))).toEqual(Object.values(files));
            // One that came in the wrong quotes is none, and there is nobody to ask about it.
            const quoted = surroundings(dir);
            expect([await main(["--key", `\u201c${KEY}\u201d`], quoted), quoted.typed, quoted.lines]).toEqual([1, [], wrong.lines]);
            // Nobody is asked where nothing is sent. And where the service cannot be reached, nobody says that it does not know the key.
            const dry = Object.assign(surroundings(dir), { isUnknown: true });
            await main(["--key", KEY, "--dry-run"], dry);
            expect([dry.typed, dry.lines.join("\n").includes("does not know this key")]).toEqual([[], false]);
            const cutOff = surroundings(dir);
            await main(["--key", KEY], { ...cutOff, fetch: () => Promise.reject(new TypeError("fetch failed")) });
            expect(cutOff.lines.join("\n")).not.toContain("does not know this key");
        }
    });

    it("uses the service and the package it is pointed at", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), "pnpm-lock.yaml": "" });
        const around = surroundings(dir, "http://127.0.0.1:8787");
        expect(await main(["init", "shop.acme-store.com", "--endpoint", "http://127.0.0.1:8787/"], around)).toBe(0);
        expect(around.calls[0].url).toBe("http://127.0.0.1:8787/v1/sites");
        expect(around.ran[0]).toEqual({ command: "pnpm", args: ["add", `http://127.0.0.1:8787/pkg/maze-${VERSION}.tgz`], cwd: dir, isLast: true });
        expect(file(dir, ".env.local")).toBe(`CANTIC_SITE_KEY=${KEY}\nCANTIC_ENDPOINT=http://127.0.0.1:8787\n`);
        // Both settings are named for the host, since the website needs both there.
        expect(around.lines.join("\n")).toContain(`       CANTIC_SITE_KEY=${KEY}\n       CANTIC_ENDPOINT=http://127.0.0.1:8787`);
    });

    it("adds one line to an Express server, and the website's number to its package.json", async () => {
        const dir = project({ "package.json": pkg({ express: "5" }), "server.js": 'const express = require("express");\nconst app = express();\napp.listen(3000);\n' });
        const around = surroundings(dir);
        expect(await main(["init", "shop.acme-store.com"], around)).toBe(0);
        expect(file(dir, "server.js")).toContain("app.use(mazeNode()); // Cantic Maze: must stay first");
        expect(JSON.parse(file(dir, "package.json"))).toMatchObject({ cantic: { site: NUMBER } });
        expect(fs.readdirSync(dir).sort()).toEqual(["package.json", "server.js"]);
        const said = around.lines.join("\n");
        expect(said).toContain("Added the website's number to package.json. It is no secret: with it your live website gets its key by itself.");
        expect(said).toContain("ONE STEP LEFT:");
        expect(said).not.toContain(KEY);
        // Once more, and nothing is there twice.
        const before = file(dir, "package.json");
        await main(["update"], surroundings(dir));
        expect(file(dir, "package.json")).toBe(before);
    });

    it("says that the key must be set where an Express server runs that a service of somebody's own guards", async () => {
        const dir = project({ "package.json": pkg({ express: "5" }), "server.js": 'const express = require("express");\nconst app = express();\napp.listen(3000);\n' });
        const around = surroundings(dir, OWN_SERVICE);
        expect(await main(["init", "shop.acme-store.com", ...AT_OWN], around)).toBe(0);
        expect(file(dir, ".env")).toBe(`CANTIC_SITE_KEY=${KEY}\nCANTIC_ENDPOINT=${OWN_SERVICE}\n`);
        expect(JSON.parse(file(dir, "package.json"))).not.toHaveProperty("cantic");
        const said = around.lines.join("\n");
        expect(said).toContain("2 STEPS LEFT:");
        expect(said).toContain(`  1. Your website does not read .env by itself. Where it runs, set:\n       CANTIC_SITE_KEY=${KEY}`);
        expect(said).toContain(" your website the way you always do. It does nothing before that. Your private page says by itself once it is connected.");
        expect(said).not.toContain("vercel.com");
    });

    it("leaves Vercel out of it for an Express server that reads its settings file", async () => {
        const dir = project({ "package.json": pkg({ express: "5", dotenv: "16" }), "server.js": 'const express = require("express");\nconst app = express();\napp.listen(3000);\n' });
        const around = surroundings(dir, OWN_SERVICE);
        expect(await main(["init", "shop.acme-store.com", ...AT_OWN], around)).toBe(0);
        const said = around.lines.join("\n");
        expect(said).toContain("2 STEPS LEFT:");
        expect(said).toContain(`  1. Add this setting where your website is hosted. On Vercel, Netlify, Render, Railway and most others it goes under Environment Variables, and on a server of your own into its .env:\n       CANTIC_SITE_KEY=${KEY}`);
        expect(said).not.toContain("vercel.com");
    });

    describe("on Next.js 13 and 14, which end every live connection that a file like the plugin's is asked about", () => {
        const LIVE = matchersFor(true);
        const at = (next: string, files: Record<string, string> = {}, deps: Record<string, string> = {}) => project({ "package.json": pkg({ next, ...deps }), "pages/index.js": "", ...files });
        const REWRITES = { "next.config.js": 'module.exports = { async rewrites() { return [{ source: "/api/:path*", destination: "https://api.example.com/:path*" }]; } };\n' };

        it("has true ones left out of it, and nothing else that says one of their words", () => {
            for (const matcher of [LIVE.usual, LIVE.every]) {
                expect(notSeenBy(nextFile("middleware", false, matcher)), "check has nothing to say of it").toEqual([]);
                const asks = whereOf({ matcher: new Function(`return ${matcher}`)() as unknown });
                const isAsked = (address: string, headers: Record<string, string>) => asks?.(address, new Request(`https://shop.example${address}`, { headers }));
                for (const address of ["/", "/chat", "/api/live?room=4"]) {
                    const { pathname } = new URL(address, "https://shop.example");
                    // Firefox says it like the second.
                    for (const connection of ["Upgrade", "keep-alive, Upgrade", "upgrade", "UPGRADE", "keep-alive,upgrade", "upgrade , keep-alive"]) {
                        expect(isAsked(pathname, { connection, upgrade: "websocket" }), `${address} ${connection}`).toBe(false);
                    }
                    for (const headers of [{}, { upgrade: "websocket" }, { connection: "Upgrade" }, { connection: "keep-alive", upgrade: "h2c" }, ...["no-upgrade", "upgrades", "keep-alive, x-upgrade", "upgrade-later, close"].map((connection) => ({ connection, upgrade: "websocket" }))] as Record<string, string>[]) {
                        expect(isAsked(pathname, headers), `${address} ${JSON.stringify(headers)}`).toBe(true);
                    }
                }
            }
        });

        it("writes it so only where the website's packages or its code speak of any", async () => {
            const usual = nextFile("middleware");
            const live = nextFile("middleware", false, LIVE.usual);
            for (const [what, dir, is] of [
                ["a package", at("14.2.35", {}, { "socket.io-client": "4" }), live],
                ["its code", at("^13.4.0", { "lib/chat.js": 'export const chat = () => new WebSocket(`wss://${location.host}/live`);\n' }), live],
                ["a server of its own", at("14.0.4", { "server.js": 'server.on("upgrade", (req, socket) => chat(req, socket));\n' }), live],
                ["a rewrite by such a name", at("14.2.35", { "next.config.js": 'module.exports = { rewrites: () => [{ source: "/ws/:path*", destination: "http://chat:8000/:path*" }] };\n' }), live],
                ["nothing", at("14.2.35", REWRITES), usual],
                ["a note", at("14.2.35", { "lib/chat.js": "// new WebSocket(address)\n" }), usual],
                ["version 15, which mends it", at("15.1.0", {}, { "socket.io-client": "4" }), usual],
                ["a host's own server", at("14.2.35", { "vercel.json": "{}" }, { "socket.io-client": "4" }), usual],
            ] as [string, string, string][]) {
                await main(["shop.acme-store.com"], surroundings(dir));
                expect(file(dir, "middleware.js"), what).toBe(is);
                await main(["remove"], surroundings(dir));
                expect(fs.existsSync(path.join(dir, "middleware.js")), what).toBe(false);
            }
        });

        it("is in the docs just as it is written, for whoever has to put it in by hand", () => {
            const shown = /## Live connections on Next\.js 13 and 14\n[\s\S]*?```ts\n([\s\S]*?)```/.exec(fs.readFileSync(new URL("../docs/node.md", import.meta.url), "utf8"))?.[1] ?? "";
            const entries = (code: string) => [...code.matchAll(/\{ source: .*? \}\] \}/g)].map(([entry]) => entry);
            expect(entries(shown)).toHaveLength(4);
            expect(entries(shown)).toEqual(entries(LIVE.usual));
        });

        it("asks its owner where requests are handed on and nothing speaks of any, and only the first time", async () => {
            const question = "Does an app keep a live connection (WebSocket) open to this website? Nothing in your code speaks of one, and Next.js 14 ends each one that a middleware file is asked about: the plugin's is asked about all. If one does, the matcher for that is in the README, under \"Live connections on Next.js 13 and 14\"";
            const said = async (dir: string) => {
                const around = surroundings(dir);
                await main(["shop.acme-store.com"], around);
                return around.lines.join("\n");
            };
            const dir = at("14.2.35", REWRITES);
            expect(await said(dir)).toContain(question);
            expect(await said(dir)).not.toContain("live connection");
            for (const other of [at("14.2.35"), at("15.1.0", REWRITES), at("14.2.35", REWRITES, { ws: "8" })]) {
                expect(await said(other)).not.toContain("live connection");
            }
        });

        it("brings it up to date when that changes, also in front of the website's own, and finds its way back", async () => {
            const own = 'export function middleware() {}\nexport const config = { matcher: ["/account/:path*", "/plain/:path*"] };\n';
            for (const [files, usual, live] of [
                [{}, nextFile("middleware"), nextFile("middleware", false, LIVE.usual)],
                [{ "middleware.js": own }, frontFile("middleware", "middleware.site.js", false), frontFile("middleware", "middleware.site.js", false, false, ["/account/:path*", "/plain/:path*"])],
            ] as [Record<string, string>, string, string][]) {
                const dir = at("14.2.35", files);
                await main(["shop.acme-store.com"], surroundings(dir));
                expect(file(dir, "middleware.js")).toBe(usual);
                const update = async (next: string, deps: Record<string, string>) => {
                    fs.writeFileSync(path.join(dir, "package.json"), pkg({ next, ...deps }));
                    const around = surroundings(dir);
                    await main(["update"], around);
                    return around.lines;
                };
                expect(await update("14.2.35", { "socket.io-client": "4" })).toContain("Brought middleware.js up to date.");
                expect(file(dir, "middleware.js")).toBe(live);
                await update("14.2.35", { "socket.io-client": "4" });
                expect(file(dir, "middleware.js")).toBe(live);
                expect(await update("15.1.0", { "socket.io-client": "4" })).toContain("Brought middleware.js up to date.");
                expect(file(dir, "middleware.js")).toBe(usual);
                fs.writeFileSync(path.join(dir, "middleware.js"), live);
                await main(["remove"], surroundings(dir));
                expect(fs.existsSync(path.join(dir, "middleware.js")) ? file(dir, "middleware.js") : undefined).toBe(files["middleware.js"]);
            }
        });

        it("names the addresses of the website's own file below its own, and has the plugin see to it that they are the same still", () => {
            const [START, REST, FILES] = ['"/"', '"/((?!_next/static|_next/image).*)"', String.raw`"/_next/static/(.*\\.map)"`];
            const left = (source: string) => /\{ source: "\/", (missing: .*) \},\n.*\{ source: "\/", (missing: .*) \},\n/.exec(LIVE.usual)?.slice(1).map((missing) => `        { source: ${source}, ${missing} },\n`).join("");
            expect(frontFor("middleware.js", "middleware.site.js", 'export function middleware() {}\nexport const config = { matcher: ["/account/:path*", { source: "/plain/:path*" }] };\n', true)).toBe(`// Cantic Maze stands in front of this website's own middleware, which is in middleware.site.js now, just as it was.
// That one runs for the same addresses as before. https://cantic.ai
import { inFrontOf } from "@cantic/maze/next";

import * as site from "./middleware.site.js";

export const config = {
    matcher: [
        // Next.js 13 and 14 end a live connection (WebSocket) that comes by a file like this. So whatever asks for one is left out.
        // If you keep somebody out in here yourself, name those addresses once more below, without "missing".
${left(START)}${left(REST)}        ${FILES},
        // Where your own file runs nothing is left out: there it is asked as before. Whenever you change its addresses: npx @cantic/maze@latest update
        "/account/:path*",
        { source: "/plain/:path*" },
    ],
};

export const middleware = inFrontOf(site, { site: "${NUMBER}" }, config);
`);
        });

        it("leaves nothing out that the website's own file is asked about, wherever and however somebody asks for one", () => {
            const HAS = `[{ source: "/plain/:path*", missing: [{ type: "header", key: "next-router-prefetch" }] }, { source: '/account', has: [{ type: "cookie", key: "theme", value: "it's|\\"odd\\"" }] }]`;
            const OWN = ['"/account/:path*"', '["/account/:path*", "/plain/:path*"]', '"/((?!api|_next/static|_next/image|favicon.ico).*)"', '["/((?!.*\\\\..*|_next).*)", "/", "/(api|trpc)(.*)"]', HAS, "[]", undefined];
            const ADDRESSES = ["/", "/account", "/account/orders", "/plain/customers", "/backend/live", "/api/live", "/chat", "/_next/static/chunks/a.css", "/_next/static/chunks/a.js.map", "/favicon.ico"];
            const SAID = ["Upgrade", "keep-alive, Upgrade", "upgrade", "UPGRADE", "keep-alive,upgrade", "upgrade , keep-alive", "no-upgrade", "upgrades", "upgrade-later, close", "close", undefined];
            for (const matcher of OWN) {
                const own = `export function middleware() {}\n${matcher === undefined ? "" : `export const config = { matcher: ${matcher} };\n`}`;
                const front = frontFor("middleware.js", "middleware.site.js", own, true);
                // As its owner's tools write it, and spread over lines, it says the same and is known again.
                const others = [inStyle(front, { quote: "'", end: "", step: "  " }), front.replace(/\{ source: ("[^"]*"), (.*) \},\n/g, "{\n            source: $1,\n            $2,\n        },\n")];
                expect([front, ...others].map((one) => [isFrontFile("middleware.js", one), configIn(one)])).toEqual([front, ...others].map(() => [true, configIn(front)]));
                expect(isFrontFile("middleware.js", front.replace("(site", "(site.other"))).toBe(false);
                const [isTheirs, isInFront] = [own, front].map((one) => whereOf(configIn(one)) ?? (() => true));
                let left = 0;
                for (const address of ADDRESSES) {
                    for (const connection of SAID) {
                        for (const more of [{}, { upgrade: "websocket" }, { upgrade: "h2c", cookie: "theme=it's" }, { upgrade: "websocket", cookie: 'theme="odd"' }] as Record<string, string>[]) {
                            const request = new Request(`https://shop.example${address}`, { headers: { ...more, ...(connection === undefined ? {} : { connection }) } });
                            const before = isTheirs(address, request);
                            // Next.js asks the file in front, and that one asks the website's own where it runs (inFrontOf).
                            expect(isInFront(address, request) && before, `${matcher} ${address} ${connection} ${JSON.stringify(more)}`).toBe(before);
                            left += isInFront(address, request) || address.startsWith("/_next/") ? 0 : 1;
                        }
                    }
                }
                // Everywhere else a live connection goes on. Whose own file is asked about everything has none.
                expect(left > 0, matcher).toBe(matcher !== undefined);
            }
        });

        it("says that they end where the website's own file may run for every address, and what to write by hand where it is left alone", async () => {
            const ENDS = "Live connections (WebSocket) end there, as before: Next.js 13 and 14 end each one that any middleware file is asked about, and yours may be asked about every address.";
            const GUARD = "export function middleware() {}\n";
            const said = async (own: string, more: Record<string, string> = {}, deps: Record<string, string> = { ws: "8" }) => {
                const dir = at("14.2.35", { "middleware.js": own, ...more }, deps);
                const around = surroundings(dir);
                await main(["shop.acme-store.com"], around);
                return { all: around.lines.join("\n"), written: file(dir, "middleware.js") };
            };
            const every = await said(GUARD);
            expect(every.written).toBe(frontFile("middleware", "middleware.site.js", true));
            expect(every.all).toContain(ENDS);
            const some = await said(`${GUARD}export const config = { matcher: "/account/:path*" };\n`);
            expect(some.written).toBe(frontFile("middleware", "middleware.site.js", false, false, ["/account/:path*"]));
            expect(some.all).not.toContain("Live connections");
            // Whose own file is asked about every address has none that could end.
            expect((await said(GUARD, REWRITES, {})).all).not.toContain("live connection");
            expect((await said(`${GUARD}export const config = { matcher: "/account/:path*" };\n`, REWRITES, {})).all).toContain("Does an app keep a live connection (WebSocket) open to this website?");
            const read = await said(`${GUARD}export const config = { matcher: ["/account/:path*"], regions: ["fra1"] };\n`);
            expect(read.all).toContain('missing: [{ type: "header", key: "connection", value: ');
            expect(read.all).toContain('               // Yours, as they are now.\n               "/account/:path*",\n           ] };\n');
            expect(read.all).not.toContain("Live connections");
            const computed = await said(`${GUARD}export const config = { matcher: PATHS };\n`);
            expect(computed.all).toContain('       export const config = { matcher: ["/", "/((?!_next/static|_next/image).*)", "/_next/static/(.*\\\\.map)"] };\n');
            expect(computed.all).toContain(ENDS);
        });
    });

    it("never edits code it is not sure about, and says exactly what to add", async () => {
        const mine = "export function proxy(request) { return undefined; }\nexport const config = { matcher: PATHS };\n";
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), "proxy.ts": mine });
        const around = surroundings(dir);
        expect(await main(["init", "shop.acme-store.com", "--no-install"], around)).toBe(0);
        expect(file(dir, "proxy.ts")).toBe(mine);
        expect(around.ran).toEqual([]);
        const said = around.lines.join("\n");
        expect(said).toContain("3 STEPS LEFT:");
        expect(said).toContain(`  1. Install the package: npm install ${SPEC}`);
        // The plugin goes in front of what is there, and every address has to reach the file.
        expect(said).toContain("proxy.ts has settings in it that Next.js reads there, so it was left alone. Put the plugin in front of what is there:");
        expect(said).toContain('import { mazeFirst } from "@cantic/maze/next";');
        expect(said).toContain(`export const proxy = mazeFirst(yourFunction, undefined, { site: "${NUMBER}" });`);
        expect(said).toContain(String.raw`export const config = { matcher: ["/", "/((?!_next/static|_next/image).*)", "/_next/static/(.*\\.map)"] };`);
        expect(said).toContain(`mazeFirst(yourFunction, (pathname) => pathname.startsWith("/dashboard"), { site: "${NUMBER}" })`);

        // An older Next.js looks for the other name.
        const older = project({ "package.json": pkg({ next: "15.1.0" }), "src/app/page.tsx": "", "src/middleware.ts": mine });
        const before = surroundings(older);
        expect(await main(["init", "shop.acme-store.com", "--no-install"], before)).toBe(0);
        expect(before.lines.join("\n")).toContain("export const middleware = mazeFirst(yourFunction, undefined, { site:");
        expect(file(older, "src/middleware.ts")).toBe(mine);
    });

    it("leaves the website's code alone when the package cannot be installed, and goes on from there later", async () => {
        const app = 'const app = require("express")();\napp.listen(3000);\n';
        for (const [files, code] of [
            [{ "package.json": pkg({ next: "16.2.7" }), "app/layout.tsx": LAYOUT }, "app/layout.tsx"],
            [{ "package.json": pkg({ next: "16.2.7" }), "proxy.ts": "export function proxy() {}\n" }, "proxy.ts"],
            [{ "package.json": pkg({ express: "5.0.0" }), "server.js": app }, "server.js"],
        ] as [Record<string, string>, string][]) {
            const dir = project(files);
            const around = surroundings(dir);
            around.installWorks = false;
            // Whatever runs this for somebody has to hear that it did not work.
            expect(await main(["shop.acme-store.com"], around)).toBe(1);
            const said = around.lines.join("\n");
            expect(said).toContain("Stopped: the package could not be installed, so your website's code was left as it was. What npm said is above.");
            expect(said).toContain("Some package managers wait a day or longer with anything new. Then run this again tomorrow.");
            expect(said).not.toContain("Installed the package.");
            expect(said).not.toContain("LEFT:");
            // A website whose code asks for what is not there would not start.
            expect(file(dir, code)).toBe(files[code]);
            expect(fs.readdirSync(dir).filter((name) => !name.startsWith(".")).sort()).toEqual([...new Set(Object.keys(files).map((name) => name.split("/")[0]))].sort());
            // The link is only told once.
            expect(said).toContain("Your private page, with the live view. Keep this link to yourself:");

            const later = surroundings(dir);
            expect(await main(["update"], later)).toBe(0);
            expect(later.calls.map((call) => new URL(call.url).pathname)).toEqual(["/v1/check"]);
            // Nothing in its folder says yet which website it holds.
            expect(later.lines.join("\n")).toContain(`This folder was set up for shop.acme-store.com on this computer. Going on with the key it has. If it holds another website by now, name that one: ${RUN} yourwebsite.com`);
            expect(later.lines.join("\n")).toContain("Installed the package.");
            expect(file(dir, code)).not.toBe(files[code]);
            const all = (fs.readdirSync(dir, { recursive: true }) as string[]).filter((name) => /\.(?:[jt]sx?|json)$/.test(name)).map((name) => file(dir, name));
            expect(all.join("\n")).toContain(NUMBER);
        }
    });

    it("puts in by its name what came by an address, also where it is this very version", async () => {
        const at = `${DEFAULT_ENDPOINT}/pkg/maze-${VERSION}.tgz`;
        const files = (from: string) => ({ "package.json": pkg({ next: "16.2.7", "@cantic/maze": from }), "proxy.ts": nextFile("proxy"), ".env.local": `CANTIC_SITE_KEY=${KEY}\n`, "node_modules/@cantic/maze/package.json": JSON.stringify({ version: VERSION }) });
        for (const [from, asks] of [[at, [SPEC]], [`^${VERSION}`, []]] as [string, string[]][]) {
            const around = surroundings(project(files(from)));
            expect(await main(["update"], around)).toBe(0);
            expect(around.ran.map((one) => one.args[1]), from).toEqual(asks);
        }
        // A service of one's own hands out its own copy: there it is where it belongs.
        const own = "https://maze.own.example";
        const around = surroundings(project({ ...files(`${own}/pkg/maze-${VERSION}.tgz`), ".env.local": `CANTIC_SITE_KEY=${KEY}\nCANTIC_ENDPOINT=${own}\n` }), own);
        await main(["update"], around);
        expect(around.ran).toEqual([]);
    });

    it("goes by whether the package is there, where the package manager only complains about another one", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), "pnpm-lock.yaml": "" });
        const around = surroundings(dir);
        // pnpm ends like that when some package wants to run a script that nobody has allowed yet.
        around.installWorks = () => {
            fs.mkdirSync(path.join(dir, "node_modules/@cantic/maze"), { recursive: true });
            fs.writeFileSync(path.join(dir, "node_modules/@cantic/maze/package.json"), JSON.stringify({ version: VERSION }));
            fs.writeFileSync(path.join(dir, "package.json"), pkg({ next: "16.2.7", "@cantic/maze": VERSION }));
            return false;
        };
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(around.ran).toHaveLength(1);
        expect(around.lines.join("\n")).toContain("Installed the package.");
        expect(file(dir, "proxy.js")).toBe(nextFile("proxy"));
    });

    describe("a Next.js with a hole that lets anybody in", () => {
        const RCE = { severity: "critical", vulnerable_versions: ">=15.1.0-canary.0 <15.1.9" };
        const LATER = { severity: "critical", vulnerable_versions: ">=10.0.0 <=15.5.27" };
        const SLOW = { severity: "high", vulnerable_versions: ">=13.0.0 <15.5.31" };
        const on = (version: string, advisories: object[] | (() => Response), files: Record<string, string> = {}) => {
            const dir = project({ "package.json": pkg({ next: `^${version}` }), "node_modules/next/package.json": JSON.stringify({ version }), "app/page.tsx": "", ...files });
            const around = surroundings(dir);
            const asked: unknown[] = [];
            const { fetch: usual } = around;
            around.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
                if (!String(input).endsWith("/advisories/bulk")) {
                    return usual(input, init);
                }
                asked.push(JSON.parse(String(init?.body)));
                return Promise.resolve().then(() => (typeof advisories === "function" ? advisories() : Response.json({ next: advisories })));
            }) as typeof fetch;
            return { dir, around, asked };
        };

        it("is the first thing to do, before anything of ours: no plugin can stop what goes through it", async () => {
            const { around, asked } = on("15.1.2", [RCE, SLOW, LATER], { "pnpm-lock.yaml": "" });
            expect(await main(["shop.acme-store.com"], around)).toBe(0);
            const said = around.lines.join("\n");
            expect(said).toContain("  1. Update Next.js. Yours is 15.1.2, and npm knows 2 holes in it that are critical: often one request is enough to run programs on\n     your server, and no plugin can stop that. This gets you past them:\n       pnpm add next@15\n");
            expect(said).not.toContain("That is a step from version");
            // Nothing is told to npm but which version it is asked about.
            expect(asked).toEqual([{ next: ["15.1.2"] }]);
        });

        it("may only be mended in a later kind of it", async () => {
            const { around } = on("14.2.35", [LATER]);
            await main(["shop.acme-store.com"], around);
            expect(around.lines.join("\n")).toMatch(/npm knows a hole in it that is critical.*\n.*past it:\n {7}npm install next@15\n {5}That is a step from version 14 to 15, and some of your code may have to change with it: https:\/\/nextjs\.org\/docs\/app\/guides\/upgrading\n {5}Look through your website before it goes live\.\n/);
        });

        it("is told whenever somebody looks whether the plugin is connected", async () => {
            const { around } = on("16.3.0", [{ severity: "critical", vulnerable_versions: ">=16.0.0 <=16.4.0" }], { ".env.local": `CANTIC_SITE_KEY=${KEY}\n` });
            around.connected = true;
            expect(await main(["check"], around)).toBe(2);
            expect(around.lines.join("\n")).toMatch(/One thing to do before anything else:\n {2}Update Next\.js\. Yours is 16\.3\.0/);
        });

        it("is no word where there is none, where npm cannot be asked, and where changes are only shown", async () => {
            for (const says of [[SLOW], [], () => new Response("no", { status: 503 }), () => new Response("not json"), () => Response.json([]), () => { throw new TypeError("no way out"); }]) {
                const { around } = on("16.5.3", says);
                expect(await main(["shop.acme-store.com"], around)).toBe(0);
                expect(around.lines.join("\n")).not.toContain("Update Next.js");
            }
            const shownOnly = on("15.1.2", [RCE]);
            await main(["shop.acme-store.com", "--dry-run"], shownOnly.around);
            expect(shownOnly.asked).toEqual([]);
        });
    });

    it("goes around nobody's package manager: what is in the registry and was not taken is not fetched from elsewhere", async () => {
        const says: (() => Response)[] = [
            () => Response.json({ version: VERSION }),
            () => new Response("", { status: 503 }),
            () => {
                throw new TypeError("no way out of this network");
            },
        ];
        for (const registry of says) {
            const dir = project({ "package.json": pkg({ next: "16.2.7" }), "yarn.lock": "" });
            const around = surroundings(dir);
            // A company's yarn waits a day before it takes anything new.
            around.installWorks = false;
            around.registry = registry;
            expect(await main(["shop.acme-store.com"], around)).toBe(1);
            expect(around.ran.map((one) => ({ args: one.args, isLast: one.isLast }))).toEqual([{ args: ["add", SPEC], isLast: true }]);
            expect(around.lines.join("\n")).toContain("Some package managers wait a day or longer with anything new. Then run this again tomorrow.");
            expect(fs.existsSync(path.join(dir, "proxy.js"))).toBe(false);
        }
    });

    it("asks for its own version also where the service only gives the package's name", async () => {
        const own = "https://maze.own.example";
        const around = surroundings(project({ "package.json": pkg({ next: "16.2.7" }), "pnpm-lock.yaml": "" }), own);
        around.servicePackage = "@cantic/maze";
        await main(["shop.acme-store.com", "--endpoint", own], around);
        // By the name alone pnpm takes an older one while the newest is young.
        expect(around.ran.map((one) => [one.command, ...one.args])).toEqual([["pnpm", "add", `@cantic/maze@${VERSION}`]]);
    });

    it("gets a version that is not in the public registry yet from where the website is kept", async () => {
        const dir = project({ "package.json": JSON.stringify({ dependencies: { next: "16.2.7", "@cantic/maze": "^0.5.1" } }), ".env.local": `CANTIC_SITE_KEY=${KEY}\n`, "proxy.ts": nextFile("proxy") });
        const around = surroundings(dir);
        around.installWorks = (from) => from.includes(`${DEFAULT_ENDPOINT}/pkg/`);
        const askedFor: string[] = [];
        around.registry = (url) => {
            askedFor.push(url);
            return Response.json("version not found", { status: 404 });
        };
        expect(await main(["update"], around)).toBe(0);
        expect(askedFor).toEqual([`https://registry.npmjs.org/@cantic/maze/${VERSION}`]);
        expect(around.ran.map((one) => one.args[1])).toEqual([`@cantic/maze@${VERSION}`, `${DEFAULT_ENDPOINT}/pkg/maze-${VERSION}.tgz`]);
        // An error of the first way is no news to anybody while there is another one.
        expect(around.ran.map((one) => one.isLast)).toEqual([false, true]);
        const said = around.lines.join("\n");
        expect(said).toContain(`Installed the package from ${DEFAULT_ENDPOINT}: this version was not to be had from the public registry.`);
        expect(said).not.toContain("could not be installed");

        // Yarn has to be told whose copy it is.
        const yarn = surroundings(project({ "package.json": pkg({ next: "16.2.7" }), "yarn.lock": "" }));
        yarn.installWorks = around.installWorks;
        yarn.registry = around.registry;
        expect(await main(["shop.acme-store.com"], yarn)).toBe(0);
        expect(yarn.ran.at(-1)).toMatchObject({ command: "yarn", args: ["add", `@cantic/maze@${DEFAULT_ENDPOINT}/pkg/maze-${VERSION}.tgz`] });

        // Whoever says where it comes from gets it from there, or hears that it did not work.
        const named = surroundings(dir);
        named.installWorks = false;
        expect(await main(["update", "--package", "@cantic/maze@9.9.9"], named)).toBe(1);
        expect(named.ran).toHaveLength(1);
        expect(named.lines.join("\n")).toContain("Stopped: the package could not be installed, so your website's code was left as it was.");
    });

    it("says so where the package manager is not on this computer, and tries no other way", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), "pnpm-lock.yaml": "", "app/page.tsx": "" });
        const around = surroundings(dir);
        around.run = (command, args, cwd, isLast) => {
            around.ran.push({ command, args, cwd, isLast });
            return "missing";
        };
        around.registry = () => Response.json("version not found", { status: 404 });
        expect(await main(["shop.acme-store.com"], around)).toBe(1);
        expect(around.ran).toHaveLength(1);
        const said = around.lines.join("\n");
        expect(said).toContain("Stopped: pnpm is not installed on this computer, and this website's packages are put in with it (pnpm-lock.yaml). Your website's code was left as it was.\nThis goes on from here once it is there:\n  npx @cantic/maze@latest update");
        expect(said).not.toContain("is above");
        expect(said).toContain(OWNER);
        fs.writeFileSync(path.join(dir, "package.json"), pkg({ next: "16.2.7", "@cantic/maze": VERSION }));
        const later = surroundings(dir);
        later.run = around.run;
        expect(await main(["remove"], later)).toBe(0);
        expect(later.lines.join("\n")).toContain("Take the package out: pnpm remove @cantic/maze");
    });

    it("asks for the address when there is somebody to ask, and stops when there is not", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }) });
        const asked = surroundings(dir);
        asked.answer = " shop.acme-store.com ";
        expect(await main(["init"], asked)).toBe(0);
        expect(asked.calls[0].body).toEqual({ site: "shop.acme-store.com" });

        const nobody = surroundings(project({ "package.json": pkg({ next: "16.2.7" }) }));
        expect(await main([], nobody)).toBe(1);
        expect(nobody.lines.join("\n")).toContain(`Give your website's address: ${RUN} yourwebsite.com`);
        expect(nobody.calls).toEqual([]);
    });

    it("stops before changing anything when the service refuses or cannot be reached", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }) });
        const refused = surroundings(dir);
        refused.enrollStatus = 429;
        expect(await main(["init", "shop.acme-store.com"], refused)).toBe(1);
        expect(refused.lines.join("\n")).toContain("Stopped: Too many websites were added from your address.");
        expect(fs.existsSync(path.join(dir, "proxy.js"))).toBe(false);
        expect(fs.existsSync(path.join(dir, ".env.local"))).toBe(false);

        const offline = surroundings(dir);
        offline.fetch = (() => Promise.reject(new Error("offline"))) as typeof fetch;
        expect(await main(["init", "shop.acme-store.com"], offline)).toBe(1);
        expect(offline.lines.join("\n")).toContain("could not be reached");
    });

    it("signs nobody up where a file could not be changed in the end, and goes by which files those are", async () => {
        const files = { "package.json": pkg({ next: "16.2.7" }), "app/layout.tsx": LAYOUT, "next.config.js": "module.exports = {};\n", ".env.local": "A=1\n", ".gitignore": "node_modules\n", "proxy.ts": "export function proxy() {}\n" };
        // What nobody can write to, whoever they are.
        for (const place of ["app/maze-tunnels.tsx"]) {
            const { [place as keyof typeof files]: _, ...others } = files;
            const dir = project({ ...others, [`${place}/in-it`]: "" });
            const around = surroundings(dir);
            expect(await main(["shop.acme-store.com"], around), place).toBe(1);
            expect(around.lines.at(-1)).toBe(`Stopped: ${place} is a folder, and a file has to be there. So nothing was changed, and nobody was signed up.`);
            expect([around.calls, around.ran]).toEqual([[], []]);
        }
        // To root nothing is locked: there it all goes through.
        for (const locked of process.getuid?.() === 0 ? [] : ["app/layout.tsx", "proxy.ts", "app"]) {
            const dir = project(files);
            fs.chmodSync(path.join(dir, locked), locked === "app" ? 0o555 : 0o444);
            for (const command of [["shop.acme-store.com"], ["shop.acme-store.com", "--dry-run"]]) {
                const around = surroundings(dir);
                expect(await main(command, around), locked).toBe(1);
                expect(around.lines.at(-1)).toBe(`Stopped: ${locked} may not be written to. So nothing was changed, and nobody was signed up.`);
                expect([around.calls, around.ran]).toEqual([[], []]);
                expect(file(dir, "app/layout.tsx")).toBe(LAYOUT);
            }
            fs.chmodSync(path.join(dir, locked), locked === "app" ? 0o755 : 0o644);
        }
        // What is not changed may be as it likes.
        const dir = project(files);
        fs.chmodSync(path.join(dir, "next.config.js"), 0o444);
        expect(await main(["shop.acme-store.com"], surroundings(dir))).toBe(0);
        fs.chmodSync(path.join(dir, ".env.local"), 0o444);
        expect(await main(["update"], surroundings(dir))).toBe(0);
    });

    it("keeps the link to the private page before anything else, and shows it whatever goes wrong after that", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), "app/page.tsx": "" });
        const around = surroundings(dir);
        // Somebody stops it while the package manager is at work: by then the link is on this computer, and the key with it.
        let there = "";
        around.run = () => {
            there = fs.readFileSync(path.join(around.home, "websites.json"), "utf8");
            throw new Error("the package manager fell over");
        };
        expect(await main(["shop.acme-store.com"], around)).toBe(1);
        expect(JSON.parse(there)).toMatchObject([{ site: "https://shop.acme-store.com", ownerUrl: OWNER, siteKey: KEY, folder: dir }]);
        const said = around.lines.join("\n");
        expect(said).toContain(`Keep this link to yourself:\n  ${OWNER}\n  To open it again from this computer: ${RUN} open`);
        expect(around.lines.at(-1)).toBe("Stopped: the package manager fell over");
        around.lines.length = 0;
        expect(await main(["open"], around)).toBe(0);
        expect(around.opened).toEqual([OWNER]);
    });

    it("works in the folder it is pointed at", async () => {
        const root = project({ "web/package.json": pkg({ next: "16.2.7" }) });
        const around = surroundings(root);
        expect(await main(["init", "shop.acme-store.com", "--dir", "web"], around)).toBe(0);
        expect(fs.existsSync(path.join(root, "web", "proxy.js"))).toBe(true);
        const from = surroundings(project({ "web/package.json": pkg({ next: "16.2.7" }), "site/package.json": pkg({ next: "16.2.7" }) }));
        expect(await main(["init", "shop.acme-store.com"], from)).toBe(1);
        expect(await main(["init", "shop.acme-store.com", "--dir", "site"], from)).toBe(0);
    });
});

describe("in front of a proxy the website already has", () => {
    const GUARD = 'import { NextResponse } from "next/server";\n\nexport default function middleware(request) {\n  return NextResponse.next();\n}\n\nexport const config = { matcher: ["/dashboard/:path*"] };\n';

    it("the plugin gets a file of its own, and the website's is not touched", async () => {
        const dir = project({ "package.json": pkg({ next: "15.1.0" }), "tsconfig.json": "{}", "src/app/page.tsx": "", "src/middleware.ts": GUARD, "src/middleware.test.ts": 'import guard from "./middleware";\n' });
        const around = surroundings(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(file(dir, "src/middleware.site.ts")).toBe(GUARD);
        // It is written as that one is, in steps of two.
        const front = frontFile("middleware", "middleware.site.ts", false).replace(/^ {4}/gm, "  ");
        expect(file(dir, "src/middleware.ts")).toBe(front);
        expect(file(dir, "src/middleware.ts")).toContain('import * as site from "./middleware.site";\n\nexport const middleware = inFrontOf(site, {');
        const said = around.lines.join("\n");
        expect(said).toContain(`Put the plugin in front of your own ${path.join("src", "middleware.ts")}. Yours is in ${path.join("src", "middleware.site.ts")} now, unchanged, and runs for the same addresses as before.`);
        // What loaded something from it by its old name loads it by the new one: otherwise the website would not build.
        expect(said).toContain(`What ${path.join("src", "middleware.test.ts")} loaded from middleware.ts is loaded from middleware.site.ts now.`);
        expect(file(dir, "src/middleware.test.ts")).toBe('import guard from "./middleware.site";\n');
        // Once is enough.
        expect(detect(dir)).toMatchObject({ action: "already" });
        await main(["update"], surroundings(dir));
        expect([file(dir, "src/middleware.site.ts"), file(dir, "src/middleware.ts")]).toEqual([GUARD, front]);
        await main(["remove"], surroundings(dir));
        expect([file(dir, "src/middleware.ts"), file(dir, "src/middleware.test.ts")]).toEqual([GUARD, 'import guard from "./middleware";\n']);
        expect(fs.existsSync(path.join(dir, "src/middleware.site.ts"))).toBe(false);
    });

    it("says where the website's own is asked more often than before: for what Next.js loads ahead of time, and does not say so to it", async () => {
        const matcher = '[{ source: "/((?!api).*)", missing: [{ type: "header", key: "Next-Router-Prefetch" }, { type: "header", key: "purpose", value: "prefetch" }], has: [{ type: "header", key: "rsc" }] }]';
        const said = async (files: Record<string, string>) => {
            const around = surroundings(project(files));
            await main(["shop.acme-store.com"], around);
            return around.lines.join("\n");
        };
        const step = "its matcher leaves out what Next.js loads ahead of time (";
        const middleware = `export function middleware() {}\nexport const config = { matcher: ${matcher} };\n`;
        expect(await said({ "package.json": pkg({ next: "15.5.0" }), "middleware.ts": middleware })).toContain(`  1. Look at middleware.site.ts once: ${step}rsc, next-router-prefetch).`);
        // On a server of its own the newer kind of file sees which requests those are.
        const proxy = middleware.replace("function middleware", "function proxy");
        expect(await said({ "package.json": pkg({ next: "16.0.0" }), "proxy.ts": proxy })).not.toContain(step);
        expect(await said({ "package.json": pkg({ next: "16.0.0" }), "proxy.ts": proxy, "vercel.json": "{}" })).toContain(step);
        expect(await said({ "package.json": pkg({ next: "15.5.0" }), "middleware.ts": GUARD })).not.toContain(step);
        expect(await said({ "package.json": pkg({ next: "15.5.0" }), "middleware.ts": middleware.replace("config = {", 'config = { runtime: "nodejs",') })).not.toContain(step);
    });

    it("runs where the website's own said it runs", async () => {
        for (const [runtime, inNode] of [["nodejs", true], ["experimental-edge", false], ["edge", false]] as const) {
            const own = GUARD.replace("config = {", `config = { runtime: "${runtime}",`);
            const dir = project({ "package.json": pkg({ next: "15.5.0" }), "middleware.js": own });
            await main(["shop.acme-store.com"], surroundings(dir));
            expect(file(dir, "middleware.site.js"), runtime).toBe(own);
            expect(file(dir, "middleware.js"), runtime).toBe(frontFile("middleware", "middleware.site.js", false, inNode).replace(/^ {4}/gm, "  "));
            expect(file(dir, "middleware.js").includes('runtime: "nodejs"')).toBe(inNode);
            await main(["remove"], surroundings(dir));
            expect(file(dir, "middleware.js"), runtime).toBe(own);
        }
    });

    it("is asked for the files Next.js hands out as well where the website's own is", async () => {
        for (const [matcher, everywhere] of [['matcher: "/:path*"', true], ['matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"]', false], ["", true]] as const) {
            const dir = project({ "package.json": pkg({ next: "16.0.0" }), "proxy.js": `export function proxy() {}\n${matcher === "" ? "" : `export const config = { ${matcher} };\n`}` });
            await main(["shop.acme-store.com"], surroundings(dir));
            expect(file(dir, "proxy.js"), matcher).toBe(frontFile("proxy", "proxy.site.js", everywhere));
        }
        // Any but a file in TypeScript is loaded with its ending: some websites find it in no other way.
        expect(frontFile("proxy", "proxy.site.js", true)).toContain('from "./proxy.site.js";');
        expect(frontFile("proxy", "src/proxy.site.ts", true)).toContain('from "./proxy.site";');
    });
});

describe("only showing what would be done", () => {
    it("names every line, sends nothing, installs nothing and writes nothing", async () => {
        const files = { "package.json": pkg({ next: "16.2.7" }), "app/layout.tsx": LAYOUT, "proxy.ts": "export function proxy() {}\n", ".env.local": "SECRET=not-to-be-shown\n", ".gitignore": ".env*\n" };
        const dir = project(files);
        const around = surroundings(dir);
        expect(await main(["shop.acme-store.com", "--dry-run"], around)).toBe(0);
        expect([around.calls, around.ran]).toEqual([[], []]);
        expect(Object.fromEntries(Object.keys(files).map((name) => [name, file(dir, name)]))).toEqual(files);
        expect(fs.readdirSync(dir).sort()).toEqual([".env.local", ".gitignore", "app", "package.json", "proxy.ts"]);
        const said = around.lines.join("\n");
        expect(said).toContain("This is all that would change in this folder:");
        expect(said).toContain("  Rename proxy.ts to proxy.site.ts, unchanged\n  New file proxy.ts\n      + // Cantic Maze stands in front of this website's own proxy");
        expect(said).toContain("  New file app/maze-tunnels.tsx\n      + // Cantic Maze: ways into the maze");
        expect(said).toContain('  Change app/layout.tsx\n      + import { Tunnels } from "./maze-tunnels";\n      +                 <Tunnels />\n');
        expect(said).toContain(`  Change package.json and package-lock.json, and what is in node_modules: npm install ${SPEC}\n`);
        expect(said).toContain(`      + export const proxy = inFrontOf(site, { site: "cs_<your website's number>" });`);
        expect(said).not.toContain("not-to-be-shown");
        // It would be installed as well: that is no step for anybody.
        expect(said).toContain("And this would be left for you:\n  1. Deploy your website the way you always do. That is all: there is no key to set.");
        expect(said).toContain("Nothing was changed, nothing was installed, and nothing was sent anywhere.");
        expect(said).not.toMatch(/Added|Saved|Signed up/);
        const without = surroundings(dir);
        await main(["shop.acme-store.com", "--dry-run", "--no-install"], without);
        expect(without.lines.join("\n")).toContain(`  1. Install the package: npm install ${SPEC}`);
        expect(without.lines.join("\n")).not.toContain("Change package.json");
    });

    it("names the files of the whole repository where the website is one of several packages in it", async () => {
        const root = project({ ".git/HEAD": "", "pnpm-lock.yaml": "", "package.json": '{"private":true}', "pnpm-workspace.yaml": "packages:\n  - apps/*\n", "apps/web/package.json": pkg({ next: "16.2.7", "@cantic/maze": VERSION }), "apps/web/app/page.tsx": "" });
        const around = surroundings(path.join(root, "apps/web"));
        await main(["shop.acme-store.com", "--dry-run", "--package", "@cantic/maze@next"], around);
        expect(around.lines.join("\n")).toContain(`  Change package.json and ${path.join("..", "..", "pnpm-lock.yaml")}, and what is in node_modules: pnpm add @cantic/maze@next\n`);
        const out = surroundings(path.join(root, "apps/web"));
        await main(["remove", "--dry-run"], out);
        expect(out.lines.join("\n")).toContain("and what is in node_modules: pnpm remove @cantic/maze\n");
        expect(out.lines.join("\n")).toContain("ONE STEP LEFT:");
        expect([around.ran, out.ran]).toEqual([[], []]);
    });

    it("says that it would stop where it would", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), "next.config.mjs": 'export default { output: "export" };\n' });
        expect(await main(["shop.acme-store.com", "--dry-run"], surroundings(dir))).toBe(1);
    });
});

describe("how a website's pages are cached", () => {
    const KEPT = { "package.json": pkg({ next: "16.5.3" }), "app/layout.tsx": LAYOUT, "next.config.ts": "export default { cacheComponents: true };\n" };

    /** The function an installer before version 0.9.0 put at the end of such a layout. */
    const partBefore = (life: string) => `/** Cantic Maze: ways into the maze, for whoever reads the source of a page. */\nasync function Tunnels() {\n    "use cache";\n    ${life}\n    return <div hidden dangerouslySetInnerHTML={{ __html: await tunnels() }} />;\n}\n`;
    const keptBefore = (life: string) => `${LAYOUT.replace('import "./globals.css";', 'import "./globals.css";\nimport { tunnels } from "@cantic/maze/next";\nimport { cacheLife } from "next/cache";').replace("{children}\n", "{children}\n                <Tunnels />\n")}\n${partBefore(life)}`;
    const FOR_GOOD = "cacheLife({ stale: 4294967294, revalidate: 4294967294, expire: 4294967294 }); // How your pages are cached stays as it was.";

    it("stays as it was where they are put together from kept parts: ours is kept as long as any page can be", async () => {
        const dir = project(KEPT);
        await main(["shop.acme-store.com"], surroundings(dir));
        expect(file(dir, "app/layout.tsx")).toBe(shown(LAYOUT));
        // Anything shorter would be said of every page. With "hours" each was made anew every hour, and browser tests that wait for quiet waited for ever.
        expect(file(dir, "app/maze-tunnels.tsx")).toBe(tunnelsFile(true));
        expect(tunnelsFile(true)).toContain(`    "use cache";\n    ${FOR_GOOD}\n`);
        await main(["remove"], surroundings(dir));
        expect(file(dir, "app/layout.tsx")).toBe(LAYOUT);
    });

    it("goes on being so once a website begins to keep parts of its pages, or no longer does", async () => {
        const { "next.config.ts": settings, ...plain } = KEPT;
        const dir = project(plain);
        await main(["shop.acme-store.com"], surroundings(dir));
        for (const [text, isKept] of [[settings, true], ["export default {};\n", false]] as const) {
            fs.writeFileSync(path.join(dir, "next.config.ts"), text);
            const around = surroundings(dir);
            await main(["update"], around);
            expect(file(dir, "app/maze-tunnels.tsx")).toBe(tunnelsFile(isKept));
            expect(around.lines).toContain("Brought app/maze-tunnels.tsx up to date.");
            expect(file(dir, "app/layout.tsx")).toBe(shown(LAYOUT));
        }
    });

    it("is put right where an earlier installer changed it, and taken out just the same", async () => {
        const dir = project({ ...KEPT, "app/layout.tsx": keptBefore('cacheLife("hours");'), "proxy.js": nextFile("proxy"), ".env.local": `CANTIC_SITE_KEY=${KEY}\n` });
        const around = surroundings(dir);
        await main(["update"], around);
        expect(file(dir, "app/layout.tsx")).toBe(keptBefore(FOR_GOOD));
        expect(around.lines).toContain("Brought app/layout.tsx up to date: your pages are cached as they were before the plugin.");
        expect(fs.existsSync(path.join(dir, "app/maze-tunnels.tsx"))).toBe(false);
        for (const life of ['cacheLife("hours");', FOR_GOOD]) {
            fs.writeFileSync(path.join(dir, "app/layout.tsx"), keptBefore(life));
            await main(["remove"], surroundings(dir));
            expect(file(dir, "app/layout.tsx")).toBe(LAYOUT);
        }
    });
});

describe("a website that is one of several packages", () => {
    const UPLOADS = { "app/page.js": "const all = await request.formData();" };
    const inWeb = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([name, text]) => [`apps/web/${name}`, text]));
    /** A repository with a website in apps/web, a package beside it, and what npm or pnpm put at the top. */
    const repository = (top: Record<string, string>, web: Record<string, string> = {}) =>
        project({
            ".git/HEAD": "ref: refs/heads/main\n",
            "package.json": JSON.stringify({ private: true, workspaces: ["apps/*", "packages/*"] }),
            "packages/ui/package.json": pkg({ react: "19.0.0" }),
            ...inWeb({ "package.json": pkg({ next: "^15.0.0 || ^16.0.0" }), "app/layout.tsx": LAYOUT, ...web }),
            "node_modules/next/package.json": '{"version":"15.4.2"}',
            "node_modules/next/dist/server/config-schema.js": "middlewareClientMaxBodySize",
            ...top,
        });

    it("is set up in its own folder, by what is installed at the top", async () => {
        for (const [lock, command] of [["package-lock.json", "npm install"], ["pnpm-lock.yaml", "pnpm add"], ["yarn.lock", "yarn add"], ["bun.lock", "bun add"]]) {
            const root = repository({ [lock]: "" }, UPLOADS);
            const web = path.join(root, "apps/web");
            const around = surroundings(web);
            expect(await main(["shop.acme-store.com"], around), lock).toBe(0);
            expect(around.ran.map((one) => [`${one.command} ${one.args[0]}`, one.args[1], one.cwd]), lock).toEqual([[command, SPEC, web]]);
            // The Next.js that is installed is version 15, and it has its own name for the limit on files.
            expect(file(web, "middleware.js"), lock).toBe(nextFile("middleware"));
            expect(file(web, "next.config.mjs"), lock).toContain("middlewareClientMaxBodySize");
            expect(fs.existsSync(path.join(web, ".gitignore")), lock).toBe(false);
            expect(fs.readdirSync(root).sort(), lock).toEqual([".git", "apps", "node_modules", "package.json", "packages", lock].sort());
            // What is there already is seen at the top as well.
            fs.mkdirSync(path.join(root, "node_modules/@cantic/maze"), { recursive: true });
            fs.writeFileSync(path.join(root, "node_modules/@cantic/maze/package.json"), JSON.stringify({ version: VERSION }));
            fs.writeFileSync(path.join(web, "package.json"), pkg({ next: "^15.0.0 || ^16.0.0", "@cantic/maze": VERSION }));
            const again = surroundings(web);
            await main(["update"], again);
            expect(again.ran, lock).toEqual([]);
        }
    });

    it("has its key kept out of the repository by what the top says, where it does", async () => {
        for (const [ignored, isWritten] of [["node_modules\n.env*.local\n", false], [".env.local\n", false], ["/.env.local\n", true], ["dist\n", true]] as [string, boolean][]) {
            const web = path.join(repository({ ".gitignore": ignored }), "apps/web");
            await main(["shop.acme-store.com", ...AT_OWN], surroundings(web, OWN_SERVICE));
            expect(fs.existsSync(path.join(web, ".gitignore")), ignored).toBe(isWritten);
        }
    });

    it("is found from the top of the repository, and nothing is changed there", async () => {
        const tops: Record<string, string>[] = [
            {},
            { "package.json": '{"private":true}', "pnpm-workspace.yaml": "packages:\n  - 'apps/*' # the websites\n  - \"packages/*\"\n  - '!apps/old'\n" },
            { "package.json": JSON.stringify({ workspaces: { packages: ["./apps/web/", "packages/ui"] } }) },
            // Some repositories name at the top what all of them load.
            { "package.json": pkg({ next: "16.2.7", express: "5.0.0" }), "nx.json": "{}" },
        ];
        for (const top of tops) {
            const root = repository(top);
            const before = fs.readdirSync(root).sort();
            const around = surroundings(root);
            around.isWatched = true;
            expect(await main(["shop.acme-store.com"], around), JSON.stringify(top)).toBe(0);
            expect(around.lines[0]).toBe("Your website is in apps/web/.");
            const guards = () => fs.readdirSync(path.join(root, "apps/web")).filter((name) => /^(?:proxy|middleware)\./.test(name));
            expect(guards()).toHaveLength(1);
            expect(fs.readdirSync(root).sort()).toEqual(before);
            // So is whatever comes later: its page, and the way out.
            expect(await main(["open"], around)).toBe(0);
            expect(around.opened.at(-1)).toBe(OWNER);
            expect(await main(["remove"], around)).toBe(0);
            expect(guards()).toEqual([]);
        }
    });

    it("is named to whoever starts at the top, where there are several, or where the only one may only be about it", async () => {
        const at = (folders: string[]) => project({ ".git/HEAD": "", ...Object.fromEntries(folders.flatMap((folder) => [[`${folder}/package.json`, pkg({ next: "16.2.7" })], [`${folder}/app/page.tsx`, ""]])) });
        for (const [folders, named] of [
            [["web", "shop"], ["shop", "web"]],
            [["docs"], ["docs"]],
            [["my-docs"], ["my-docs"]],
            [["example"], ["example"]],
            [["api", "web"], ["api", "web"]],
        ]) {
            const root = at(folders);
            const around = surroundings(root);
            expect(await main(["shop.acme-store.com"], around), folders.join()).toBe(1);
            expect(around.lines).toEqual([`Stopped: This folder holds several packages. Go to the one of your website, and run this again there:\n${named.map((folder) => `  cd ${folder}`).join("\n")}`]);
            expect([around.calls, around.ran]).toEqual([[], []]);
        }
    });

    it("may have no package.json of its own", async () => {
        const root = project({ ".git/HEAD": "", "nx.json": "{}", "package.json": pkg({ next: "16.2.7" }), "yarn.lock": "", "apps/shop/next.config.js": "module.exports = {};\n", "apps/shop/app/layout.tsx": LAYOUT });
        const shop = path.join(root, "apps/shop");
        const around = surroundings(shop);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(around.ran.map((one) => [one.command, one.cwd])).toEqual([["yarn", root]]);
        expect(file(shop, "proxy.js")).toBe(nextFile("proxy"));
        const named = surroundings(root);
        expect(await main(["shop.acme-store.com"], named)).toBe(0);
        expect(named.lines[0]).toBe("Your website is in apps/shop/.");
    });

    it("goes by nothing that lies above a folder which is in no repository", async () => {
        const home = project({ "yarn.lock": "", "node_modules/next/package.json": '{"version":"14.0.0"}', "site/package.json": pkg({ next: "16.2.7" }), "site/app/page.tsx": "" });
        expect(detect(path.join(home, "site"))).toMatchObject({ manager: "npm", file: "proxy.js" });
    });
});

describe("on Windows", () => {
    it("has a command on one line for the shell that runs npm there, with a folder that has a space in its name in quotes", async () => {
        expect(asOneLine(["npm", "install", "@cantic/maze@0.10.0", "--no-audit"])).toBe("npm install @cantic/maze@0.10.0 --no-audit");
        expect(asOneLine(["npm", "install", String.raw`C:\Users\Ana Lee\plugin.tgz`, "next@^15", "a&b"])).toBe(String.raw`npm install "C:\Users\Ana Lee\plugin.tgz" "next@^15" "a&b"`);
        const around = surroundings(project({ "package.json": pkg({ next: "16.0.0" }) }));
        await main(["shop.acme-store.com", "--package", "/home/ana lee/maze.tgz"], around);
        expect(around.ran[0].args).toEqual(["install", "/home/ana lee/maze.tgz", "--no-audit", "--no-fund"]);
        const dry = surroundings(project({ "package.json": pkg({ next: "16.0.0" }) }));
        await main(["shop.acme-store.com", "--package", "/home/ana lee/maze.tgz", "--dry-run"], dry);
        expect(dry.lines.join("\n")).toContain('npm install "/home/ana lee/maze.tgz"');
    });

    it("ends the lines of a new file as the website's own files do, and knows it again", async () => {
        const windows = (text: string) => text.replace(/\n/g, "\r\n");
        const files = Object.fromEntries(Object.entries({ "package.json": `${pkg({ next: "16.0.0" })}\n`, "tsconfig.json": "{}\n", "app/layout.tsx": LAYOUT, "proxy.ts": "export function proxy() {}\n" }).map(([name, text]) => [name, windows(text)]));
        const dir = project(files);
        await main(["shop.acme-store.com"], surroundings(dir));
        for (const name of ["proxy.ts", "proxy.site.ts", "app/maze-tunnels.tsx", "app/layout.tsx"]) {
            expect(file(dir, name).split("\n").slice(0, -1).every((line) => line.endsWith("\r")), name).toBe(true);
        }
        const again = surroundings(dir);
        await main(["update"], again);
        expect(again.lines).toContain("proxy.ts already has the plugin.");
        await main(["remove"], surroundings(dir));
        expect(Object.fromEntries(Object.keys(files).map((name) => [name, file(dir, name)]))).toEqual(files);
        expect(fs.existsSync(path.join(dir, "app/maze-tunnels.tsx"))).toBe(false);
    });
});

describe("what it will not do", () => {
    it("takes no word for a website's address", async () => {
        for (const word of ["uninstall", "delete", "status", "shop", "yourwebsite", "--"]) {
            const dir = project({ "package.json": pkg({ next: "16.2.7" }), "app/page.tsx": "" });
            const around = surroundings(dir);
            expect(await main([word], around), word).toBe(1);
            expect([around.calls, around.ran, fs.readdirSync(dir).sort()], word).toEqual([[], [], ["app", "package.json"]]);
            expect(around.lines.join("\n")).toContain("npx @cantic/maze@latest remove");
        }
        for (const site of ["shop.example.com", "https://shop.example.com/", "http://127.0.0.1:3000", "localhost:3000", "[::1]:3000", "münchen.example", "shop.example.com/en"]) {
            expect(parse([site]).site, site).toBe(site);
        }
    });

    it("puts no older version in the place of a newer one", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7", "@cantic/maze": "99.0.0" }), "proxy.ts": "// a newer one's file", ".env.local": `CANTIC_SITE_KEY=${KEY}\n`, "node_modules/@cantic/maze/package.json": '{"version":"99.0.0"}' });
        for (const command of [["update"], ["shop.acme-store.com"], ["update", "--dry-run"]]) {
            const around = surroundings(dir);
            expect(await main(command, around)).toBe(1);
            expect(around.lines).toEqual([`Stopped: Version 99.0.0 of the plugin is here already, and this installer is older (${VERSION}). Run the newest one: npx @cantic/maze@latest update`]);
            expect([around.calls, around.ran, file(dir, "proxy.ts")]).toEqual([[], [], "// a newer one's file"]);
        }
    });

    it("waits for a service that says nothing for half a minute, and no longer", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }) });
        const around = surroundings(dir);
        let within: AbortSignal | null | undefined;
        around.fetch = (async (_: RequestInfo | URL, init?: RequestInit) => {
            within = init?.signal;
            throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
        }) as typeof fetch;
        expect(await main(["shop.acme-store.com"], around)).toBe(1);
        expect(within).toBeInstanceOf(AbortSignal);
        expect(around.lines.slice(1)).toEqual(["Stopped: The maze service at https://maze.cantic.ai does not answer. Try again in a while."]);
        expect(fs.readdirSync(dir)).toEqual(["package.json"]);
    });
});

describe("taking it out again", () => {
    it("leaves package.json and .gitignore to the letter, whatever a package manager makes of the one, and without an end to its last line in the other", async () => {
        const own = '{\r\n  "name": "shop", "files": ["a", "b"],\r\n  "dependencies": {\r\n    "koa": "3",\r\n    "express": "5"\r\n  }\r\n}';
        const dir = project({ "package.json": own, "server.js": "const app = require('express')();\r\n", ".gitignore": "node_modules\r\ndist", ".git/HEAD": "" });
        const whole = path.join(dir, "package.json");
        /** Writes all of it anew, with its lists in the order of the alphabet. */
        const manager = (around: Fake) => {
            around.run = (_command, args) => {
                const json = JSON.parse(fs.readFileSync(whole, "utf8")) as { dependencies: Record<string, string> };
                const { "@cantic/maze": _, ...others } = json.dependencies;
                json.dependencies = Object.fromEntries(Object.entries({ ...others, ...(args[0] === "install" ? { "@cantic/maze": `^${VERSION}` } : {}) }).sort(([one], [other]) => (one < other ? -1 : 1)));
                fs.writeFileSync(whole, `${JSON.stringify(json, null, 2)}\n`);
                return true;
            };
            return around;
        };
        expect(await main(["shop.acme-store.com"], manager(surroundings(dir)))).toBe(0);
        const withOurs = own.replace('"express": "5"\r\n  }', `"express": "5",\r\n    "@cantic/maze": "^${VERSION}"\r\n  },\r\n  "cantic": { "site": "${NUMBER}" }`);
        expect(file(dir, "package.json")).toBe(withOurs);
        expect(file(dir, ".gitignore")).toBe("node_modules\r\ndist");
        expect(await main(["remove"], manager(surroundings(dir)))).toBe(0);
        expect([file(dir, "package.json"), file(dir, ".gitignore")]).toEqual([own, "node_modules\r\ndist"]);
        // One that keeps every letter but the line ends: the others are not taken for them.
        const plain = surroundings(dir);
        plain.run = (_command, args) => (fs.writeFileSync(whole, own.replace(/\r\n/g, "\n").replace('"koa"', args[0] === "install" ? `"@cantic/maze": "^${VERSION}",\n    "koa"` : '"koa"')), true);
        await main(["shop.acme-store.com"], plain);
        expect(file(dir, "package.json")).toBe(withOurs);
        await main(["remove"], plain);
        expect(file(dir, "package.json")).toBe(own);
        // Where the key is saved in the folder a line keeps it out of the repository.
        const atOwn = () => main(["shop.acme-store.com", ...AT_OWN], manager(surroundings(dir, OWN_SERVICE)));
        await atOwn();
        expect(file(dir, ".gitignore")).toBe("node_modules\r\ndist\r\n# Cantic Maze: the site key stays out of the repository.\r\n.env");
        await main(["remove"], manager(surroundings(dir)));
        expect(file(dir, ".gitignore")).toBe("node_modules\r\ndist");
        // One of its owner's lines below ours, and one whose last line has an end.
        for (const [before, after] of [["dist", "\nlogs\n"], ["dist\n", ""]]) {
            fs.writeFileSync(path.join(dir, ".gitignore"), before);
            await atOwn();
            fs.appendFileSync(path.join(dir, ".gitignore"), after);
            await main(["remove"], manager(surroundings(dir)));
            expect(file(dir, ".gitignore")).toBe(after === "" ? before : `dist${after}`);
        }
    });

    it("names the package among what was taken out, once it is, and as a step where it is not", async () => {
        const files = { "package.json": pkg({ next: "16.0.0", "@cantic/maze": VERSION }), "proxy.js": nextFile("proxy") };
        const line = "  Change package.json and package-lock.json, and what is in node_modules: npm uninstall @cantic/maze";
        for (const args of [["remove"], ["remove", "--dry-run"]]) {
            const around = surroundings(project(files));
            expect(await main(args, around)).toBe(0);
            expect(around.lines.join("\n"), args.join(" ")).toContain(`:\n\n  Delete proxy.js\n${line}\n`);
            expect(around.lines.join("\n")).not.toContain("Take the package out");
        }
        const failing = surroundings(project(files));
        failing.installWorks = false;
        await main(["remove"], failing);
        expect(failing.lines.join("\n")).not.toContain(line);
        expect(failing.lines.join("\n")).toContain("Take the package out: npm uninstall @cantic/maze");
    });

    const all = (dir: string) => Object.fromEntries((fs.readdirSync(dir, { recursive: true, withFileTypes: true }) as fs.Dirent[]).filter((one) => one.isFile()).map((one) => path.join(one.parentPath, one.name)).sort().map((name) => [path.relative(dir, name), fs.readFileSync(name, "utf8")]));
    const GUARD = "export default function middleware() {}\nexport const config = { matcher: ['/dashboard'] };\n";
    /** A layout that waits for something of its own goes on doing so. */
    const WAITING_LAYOUT = LAYOUT.replace("export default function", "export default async function").replace("    return (", "    const user = await who();\n    return (");

    it("leaves the folder as it was before", async () => {
        const websites: Record<string, Record<string, string>> = {
            "Next.js": { "package.json": pkg({ next: "16.2.7" }), "app/layout.tsx": LAYOUT, "tsconfig.json": "{}" },
            "Next.js with a proxy of its own": { "package.json": pkg({ next: "15.5.7" }), "src/app/layout.tsx": WAITING_LAYOUT, "src/middleware.ts": GUARD, ".env.local": "DATABASE_URL=x\nOTHER=1\n" },
            "Next.js with files that begin or end in their own way": { "package.json": pkg({ next: "15.5.7" }), "app/layout.tsx": `\uFEFF${LAYOUT}`, "middleware.ts": `\uFEFF${GUARD}`, ".env.local": "DATABASE_URL=x\nOTHER='a b'" },
            "Next.js that takes files": { "package.json": pkg({ next: "16.2.7" }), "app/page.js": "const all = await request.formData();", "next.config.js": "const nextConfig = {\n    images: {},\n};\nmodule.exports = nextConfig;\n", "node_modules/next/dist/server/config-schema.js": "proxyClientMaxBodySize" },
            "Next.js that takes files, with settings of that kind": { "package.json": pkg({ next: "16.2.7" }), "app/page.js": "const all = await request.formData();", "next.config.mjs": "export default {\n  experimental: {\n    typedRoutes: true,\n  },\n};\n", "node_modules/next/dist/server/config-schema.js": "proxyClientMaxBodySize" },
            "Next.js that takes files, with settings on one line": { "package.json": pkg({ next: "16.2.7" }), "app/page.js": "const all = await request.formData();", "next.config.js": "module.exports = { images: {} };\n", "node_modules/next/dist/server/config-schema.js": "proxyClientMaxBodySize" },
            "Next.js with its body on one line, in a repository": { "package.json": pkg({ next: "16.2.7" }), ".git/HEAD": "", ".gitignore": "node_modules\n", "app/layout.js": 'export default function Layout({ children }) {\n    return (\n        <html lang="en">\n            <body className="page">{children}</body>\n        </html>\n    );\n}\n' },
            "Next.js in a repository that keeps nothing out": { "package.json": pkg({ next: "16.2.7" }), ".git/HEAD": "", "app/layout.tsx": LAYOUT },
            "Next.js with kept parts": { "package.json": pkg({ next: "16.2.7" }), "app/layout.tsx": LAYOUT, "next.config.ts": "export default { cacheComponents: true };\n" },
            "Express": { "package.json": pkg({ express: "5.0.0" }), "server.js": 'const express = require("express");\nconst app = express();\napp.use(express.json());\napp.listen(3000);\n' },
            "Express with imports": { "package.json": pkg({ express: "5.0.0" }, { type: "module" }), "src/index.ts": 'import express from "express";\n\nconst app = express();\napp.listen(3000);\n', ".env": "PORT=1\n" },
        };
        for (const [name, files] of Object.entries(websites)) {
            const dir = project(files);
            const before = all(dir);
            await main(["shop.acme-store.com"], surroundings(dir));
            expect(all(dir), name).not.toEqual(before);
            const around = surroundings(dir);
            expect(await main(["remove"], around), name).toBe(0);
            expect(all(dir), name).toEqual(before);
            // Nothing is asked of the service: what it keeps is deleted by whoever has the private page.
            expect(around.calls, name).toEqual([]);
            expect(around.lines.join("\n"), name).toContain("What the service keeps of this website you delete on your private page, under Settings.");
        }
    });

    it("goes on keeping settings out of the repository that are somebody else's", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), ".git/HEAD": "", "app/layout.tsx": LAYOUT });
        await main(["shop.acme-store.com", ...AT_OWN], surroundings(dir, OWN_SERVICE));
        fs.appendFileSync(path.join(dir, ".env.local"), "DATABASE_URL=secret\n");
        await main(["remove"], surroundings(dir));
        expect(file(dir, ".env.local")).toBe("DATABASE_URL=secret\n");
        expect(ignores(file(dir, ".gitignore"), ".env.local")).toBe(true);
    });

    it("takes the package out with the package manager that put it in, once no code names it any more", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7", "@cantic/maze": VERSION }), "pnpm-lock.yaml": "", "proxy.ts": nextFile("proxy"), ".env.local": `CANTIC_SITE_KEY=${KEY}\nCANTIC_HUNT=watch\n` });
        const around = surroundings(dir);
        await main(["remove"], around);
        expect(around.ran).toEqual([{ command: "pnpm", args: ["remove", "@cantic/maze"], cwd: dir, isLast: true }]);
        expect(fs.readdirSync(dir).sort()).toEqual(["package.json", "pnpm-lock.yaml"]);
        expect(around.lines.join("\n")).toContain("  1. Take CANTIC_SITE_KEY out where your website is hosted, if you put it there.\n  2. Deploy your website, the way you always do.");
        expect(around.lines.join("\n")).toContain("Delete proxy.ts\n  Delete .env.local");
        // Yarn may keep a list of all packages in a file of its own beside them. That is nobody's code.
        const listed = project({ "package.json": pkg({ next: "16.2.7", "@cantic/maze": VERSION }), "yarn.lock": "", ".pnp.cjs": '["@cantic/maze", []]', "proxy.ts": nextFile("proxy") });
        const again = surroundings(listed);
        await main(["remove"], again);
        expect(again.ran.map((one) => [one.command, ...one.args])).toEqual([["yarn", "remove", "@cantic/maze"]]);
        expect(again.lines.join("\n")).not.toContain("lines of your own");
    });

    it("leaves what somebody wrote themselves, names it, and keeps the package while it is needed", async () => {
        const mine = 'import { mazeFirst } from "@cantic/maze/next";\nexport const proxy = mazeFirst(guard);\n';
        const dir = project({ "package.json": pkg({ next: "16.2.7", "@cantic/maze": VERSION }), "proxy.ts": mine });
        const around = surroundings(dir);
        await main(["remove"], around);
        expect(file(dir, "proxy.ts")).toBe(mine);
        expect(around.ran).toEqual([]);
        const said = around.lines.join("\n");
        expect(said).toContain("  1. proxy.ts still names @cantic/maze, in lines of your own. Take those out.\n  2. Take the package out: npm uninstall @cantic/maze");
    });

    it("never leaves a server that asks for what is no longer there", async () => {
        const app = 'const express = require("express");\n\nconst app = express();\n';
        const rest = 'app.get("/", (req, res) => res.send("ok"));\napp.listen(3000);\n';
        const load = 'const { mazeNode } = require("@cantic/maze/node");\n';
        const has = { "package.json": pkg({ express: "5.0.0", "@cantic/maze": VERSION }) };
        // Put in by hand, as the installer said to, or changed since, or laid out by a formatter: it goes, and the line that loads it with it.
        for (const [loads, uses] of [
            [load, "app.use(mazeNode());\n"],
            [load, 'app.use(mazeNode({ trustProxy: 1, never: ["/api/", "/a)b"] })); // ours first\n'],
            [load, 'app.use(\n  mazeNode({\n    trustProxy: 1,\n    never: ["/api/"],\n  }),\n);\n'],
            ["const { mazeNode } = require('@cantic/maze/node')\n", "app.use(mazeNode()) // Cantic Maze: must stay first\n"],
            ['const { mazeNode: first } = require("@cantic/maze/node");\n', "app.use(first());\n"],
        ]) {
            const dir = project({ ...has, "server.js": loads + app + uses + rest });
            const around = surroundings(dir);
            await main(["remove"], around);
            expect(file(dir, "server.js"), uses).toBe(app + rest);
            expect(around.ran.map((one) => one.args)).toEqual([["uninstall", "@cantic/maze"]]);
        }
        // What cannot be told apart from the website's own stays as it is, with what loads it, and the package with them.
        for (const [name, source] of [
            ["server.js", `${load}${app}if (process.env.LIVE)\n    app.use(mazeNode());\n${rest}`],
            ["server.js", `${load}${app}const first = mazeNode();\napp.use(first);\n${rest}`],
            ["server.js", `${load}${app}app.use(mazeNode()).use(express.json());\n${rest}`],
            ["server.js", `${load}${app}app.use("/shop", mazeNode());\n${rest}`],
            ["lib/guard.js", `${load}module.exports = (app) => app.use(mazeNode());\n`],
        ]) {
            const dir = project({ ...has, [name]: source });
            const around = surroundings(dir);
            await main(["remove"], around);
            expect(file(dir, name), source).toBe(source);
            expect(around.ran).toEqual([]);
            expect(around.lines.join("\n")).toContain(`  1. ${path.join(...name.split("/"))} still names @cantic/maze, in lines of your own. Take those out.\n  2. Take the package out: npm uninstall @cantic/maze`);
        }
    });

    it("leaves a file of the plugin's that something else has come to load, and one that somebody has changed", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), "app/layout.tsx": LAYOUT, "proxy.ts": GUARD.replace("middleware", "proxy") });
        await main(["shop.acme-store.com"], surroundings(dir));
        fs.mkdirSync(path.join(dir, "components"));
        fs.writeFileSync(path.join(dir, "components/lazy.tsx"), 'export const Lazy = dynamic(() => import("@/app/maze-tunnels"));\n');
        const front = file(dir, "proxy.ts").replace(`{ site: "${NUMBER}" }`, `{ site: "${NUMBER}", trustProxy: 2 }`);
        expect(front).toContain("trustProxy: 2");
        fs.writeFileSync(path.join(dir, "proxy.ts"), front);
        const around = surroundings(dir);
        await main(["remove"], around);
        const said = around.lines.join("\n");
        expect(said).toContain("Take out of components/lazy.tsx what is loaded from app/maze-tunnels.tsx there, and then delete app/maze-tunnels.tsx. It is the plugin's.");
        expect(said).toContain("proxy.ts stands in front of your own proxy.site.ts, and somebody has changed it. Delete it, and give that one its name back.");
        expect([fs.existsSync(path.join(dir, "app/maze-tunnels.tsx")), file(dir, "proxy.ts"), fs.existsSync(path.join(dir, "proxy.site.ts"))]).toEqual([true, front, true]);
        expect(file(dir, "app/layout.tsx")).toBe(LAYOUT);
    });

    it("never takes a file or a line apart that somebody has made something else of, and shows nobody the key", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7", "@cantic/maze": VERSION }), "app/layout.tsx": LAYOUT });
        await main(["shop.acme-store.com"], surroundings(dir));
        const [layout, own] = ["app/layout.tsx", "app/maze-tunnels.tsx"].map((name) => path.join(dir, name));
        fs.writeFileSync(layout, file(dir, "app/layout.tsx").replace("<Tunnels />", "{process.env.SHOP ? <Tunnels /> : null}"));
        const before = [file(dir, "app/layout.tsx"), file(dir, "app/maze-tunnels.tsx")];
        const first = surroundings(dir);
        await main(["remove"], first);
        expect([file(dir, "app/layout.tsx"), file(dir, "app/maze-tunnels.tsx")]).toEqual(before);
        expect(first.lines.join("\n")).toContain("  1. Take out of app/layout.tsx what is loaded from app/maze-tunnels.tsx there, and then delete app/maze-tunnels.tsx. It is the plugin's.\n  2. Take the package out: npm uninstall @cantic/maze");

        fs.writeFileSync(layout, LAYOUT);
        fs.writeFileSync(own, before[1].replace("<div hidden", '<div hidden className="ours"'));
        fs.writeFileSync(path.join(dir, ".env.local"), `CANTIC_SITE_KEY=${KEY}\nPAYMENT_KEY=our-own\n`);
        const second = surroundings(dir);
        await main(["remove"], second);
        const said = second.lines.join("\n");
        expect(file(dir, "app/maze-tunnels.tsx")).toContain('className="ours"');
        expect(said).toContain("  1. app/maze-tunnels.tsx is the plugin's own file, and somebody has changed it. Delete it once there is nothing in it that you need.\n  2. Take the package out: npm uninstall @cantic/maze");
        expect(said).toContain("Change .env.local\n      - CANTIC_SITE_KEY=cd_\u2026");
        expect(said).not.toContain(KEY);
        expect(file(dir, ".env.local")).toBe("PAYMENT_KEY=our-own\n");
    });

    it("says where the link to the private page is kept, for whoever wants to delete what the service has", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }) });
        const around = surroundings(dir);
        await main(["shop.acme-store.com"], around);
        around.lines.length = 0;
        await main(["remove"], around);
        expect(around.lines.at(-1)).toBe(`\nWhat the service keeps of this website you delete on your private page, under Settings. The link to it stays on this computer, in ${path.join(around.home, "websites.json")}:\n  ${RUN} open shop.acme-store.com`);
        expect(await main(["open", "shop.acme-store.com"], around)).toBe(0);
        // Set up with a key from somebody else, there is no link here.
        const handed = surroundings(project({ "package.json": pkg({ next: "16.2.7" }), ".env.local": "CANTIC_SITE_KEY=cd_another\n" }));
        handed.home = around.home;
        await main(["remove"], handed);
        expect(handed.lines.at(-1)).toBe("\nWhat the service keeps of this website you delete on your private page, under Settings.");
    });

    it("changes no letter and no line end of a file that was written on another computer, or long ago", async () => {
        const server = 'const express = require("express");\n\n// La tienda de I\u00f1aki, abierta tambi\u00e9n el s\u00e1bado\nconst app = express();\napp.listen(3000);\n';
        const put = { "package.json": pkg({ next: "16.2.7" }), "app/page.js": "const all = await request.formData();", "node_modules/next/dist/server/config-schema.js": "proxyClientMaxBodySize" };
        const shops: [Record<string, string>, string, BufferEncoding][] = [
            [{ "package.json": pkg({ express: "5" }) }, "server.js", "latin1"],
            [{ "package.json": pkg({ express: "5" }) }, "server.js", "utf8"],
            [put, "app/layout.tsx", "utf8"],
            [put, "next.config.js", "latin1"],
            [{ "package.json": pkg({ next: "15.1.0" }) }, "middleware.js", "latin1"],
        ];
        const texts: Record<string, string> = { "server.js": server, "app/layout.tsx": LAYOUT, "next.config.js": "// \u00f1\nconst nextConfig = {\n    images: {},\n};\nmodule.exports = nextConfig;\n", "middleware.js": `// \u00f1\n${GUARD}` };
        for (const [files, name, letters] of shops) {
            for (const lineEnd of ["\n", "\r\n"]) {
                const dir = project(files);
                fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
                const before = Buffer.from(texts[name].replace(/\n/g, lineEnd), letters);
                fs.writeFileSync(path.join(dir, name), before);
                await main(["shop.acme-store.com"], surroundings(dir));
                const during = fs.readFileSync(path.join(dir, name));
                expect(during.equals(before), name).toBe(false);
                // Every line of it ends as the others do.
                if (name !== "middleware.js") {
                    expect(during.toString("latin1").split("\n").slice(0, -1).every((line) => line.endsWith("\r")), name).toBe(lineEnd === "\r\n");
                }
                await main(["remove"], surroundings(dir));
                expect(fs.readFileSync(path.join(dir, name)).equals(before), `${name} ${letters} ${JSON.stringify(lineEnd)}`).toBe(true);
            }
        }
    });

    it("can be looked at first, and says so where there is nothing to take out", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7", "@cantic/maze": VERSION }), "proxy.ts": nextFile("proxy") });
        const around = surroundings(dir);
        await main(["remove", "--dry-run"], around);
        expect(file(dir, "proxy.ts")).toBe(nextFile("proxy"));
        expect(around.ran).toEqual([]);
        expect(around.lines.join("\n")).toContain("This is all that would change in this folder:\n\n  Delete proxy.ts\n");
        expect(around.lines.join("\n")).toContain("Nothing was changed. Run it again without --dry-run to do it.");
        const never = surroundings(project({ "package.json": pkg({ next: "16.2.7" }) }));
        expect(await main(["remove"], never)).toBe(0);
        expect(never.lines).toEqual(["There is nothing of the plugin in this folder."]);
    });
});

describe("in the folder of a website that runs on PHP", () => {
    it("says how it is done in WordPress, with the key it was given, and touches nothing", async () => {
        const dir = project({ "wp-config.php": "<?php" });
        const around = surroundings(dir);
        expect(await main(["init", "shop.acme-store.com", "--key", KEY], around)).toBe(1);
        expect(around.lines.join("\n")).toContain(`This is a WordPress website. It has a plugin of its own. With WordPress's command line:\n\n  wp plugin install ${DEFAULT_ENDPOINT}/cantic-maze.zip --activate\n  wp cantic-maze on --key=${KEY}\n`);
        expect(around.lines.join("\n")).toContain("press Activate");
        expect(around.calls).toEqual([]);
        expect(around.ran).toEqual([]);
        expect(fs.readdirSync(dir)).toEqual(["wp-config.php"]);
    });

    const LARAVEL = "<?php\n\nuse Illuminate\\Http\\Request;\n\nrequire __DIR__.'/../vendor/autoload.php';\n";
    const LINE = "@include __DIR__ . '/../cantic-maze/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */\n";
    const WITH_LINE = LARAVEL.replace("<?php\n\n", `<?php\n\n${LINE}`);
    const laravel = (more: Record<string, string> = {}) => project({ artisan: "", "composer.json": "{}", "public/index.php": LARAVEL, "package.json": '{"devDependencies":{"vite":"^7"}}', ".git/HEAD": "", ...more });
    /** Somebody in that folder, with a service that hands out a plugin of this version. */
    async function inPhp(dir: string, version = VERSION, endpoint = DEFAULT_ENDPOINT) {
        const around = surroundings(dir, endpoint);
        const { signedWith, answer } = await handedOut({ "standalone.php": `<?php // ${version}\n`, "lib/Maze.php": "<?php\n", "cantic-maze.php": "", "lib/WordPress.php": "", "rules.json": "{}" }, version);
        around.signedWith = signedWith;
        around.handsOut = answer;
        return around;
    }
    const all = (dir: string) => Object.fromEntries((fs.readdirSync(dir, { recursive: true }) as string[]).filter((name) => fs.statSync(path.join(dir, name)).isFile()).sort().map((name) => [name, file(dir, name)]));

    it("puts the plugin and one line into it, with nothing left but to deploy", async () => {
        const dir = laravel();
        const before = all(dir);
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(all(dir)).toEqual({
            ...before,
            "public/index.php": WITH_LINE,
            "cantic-maze/standalone.php": `<?php // ${VERSION}\n`,
            "cantic-maze/lib/Maze.php": "<?php\n",
            "cantic-maze/rules.json": "{}",
            "cantic-maze/site-key.php": expect.stringContaining(`return ['site' => 'https://shop.acme-store.com', 'key' => '${NUMBER}'];`),
        });
        expect(JSON.stringify(all(dir))).not.toContain(KEY);
        const said = around.lines.join("\n");
        expect(said).toContain("This folder is a website on Laravel: ");
        expect(said).toContain("Signed up https://shop.acme-store.com. No account needed.");
        expect(said).toContain(OWNER);
        expect(said).toMatch(/ONE STEP LEFT:\n {2}1\. Commit what changed \(cantic-maze\/, public\/index\.php\), and deploy your website the way you always do\. That is all: there is no key to set\. Your private page says by itself once it is connected\.$/);
        // The page says from then on that nothing is left but to put it live.
        expect(around.calls.at(-1)).toMatchObject({ url: `${DEFAULT_ENDPOINT}/v1/check`, isInstalled: true });

        // Once more: the same website, with the newest plugin.
        const again = await inPhp(dir, "0.99.0");
        again.home = around.home;
        expect(await main(["shop.acme-store.com"], again)).toBe(0);
        expect(again.calls.filter(({ url }) => url.endsWith("/v1/sites"))).toEqual([]);
        expect(again.lines.join("\n")).toContain("This website is signed up already. Going on with the number it has.\nBrought the plugin in cantic-maze/ up to date (version 0.99.0).");
        expect(file(dir, "cantic-maze/standalone.php")).toBe("<?php // 0.99.0\n");
        expect(file(dir, "cantic-maze/site-key.php")).toContain(NUMBER);
        expect(file(dir, "public/index.php")).toBe(WITH_LINE);

        // How it is, and its page.
        again.connected = true;
        expect(await main(["check"], again)).toBe(0);
        expect(again.lines.at(-1)).toBe("Connected. 82 entrances are armed.");
        expect(await main(["open"], again)).toBe(0);
        expect(again.opened.at(-1)).toBe(OWNER);

        // And out again, to the letter.
        expect(await main(["remove", "--dry-run"], again)).toBe(0);
        expect(again.lines.join("\n")).toContain("Delete cantic-maze/");
        expect(file(dir, "public/index.php")).toBe(WITH_LINE);
        expect(await main(["remove"], again)).toBe(0);
        expect(all(dir)).toEqual(before);
        expect(await main(["remove"], again)).toBe(0);
        expect(again.lines.at(-1)).toBe("There is nothing of the plugin in this folder.");
    });

    it("shows all of it first, and changes nothing then", async () => {
        const dir = laravel();
        const before = all(dir);
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com", "--dry-run"], around)).toBe(0);
        const said = around.lines.join("\n");
        expect(said).toContain("  New folder cantic-maze/: the plugin\n  Change public/index.php\n      + @include");
        expect(all(dir)).toEqual(before);
        expect(around.calls).toEqual([]);
        expect(around.ran).toEqual([]);
    });

    it("hides the plugin's folder where visitors could ask for it, and makes the file that a system loads first", async () => {
        const dir = project({ "includes/framework.php": "", "administrator/index.php": "<?php\n", "index.php": "<?php\n" });
        const before = all(dir);
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const [folder] = fs.readdirSync(dir).filter((name) => name.startsWith("cantic-maze-"));
        expect(folder).toMatch(/^cantic-maze-[0-9a-f]{12}$/);
        expect(file(dir, `${folder}/.htaccess`)).toBe(SHUT);
        expect(file(dir, "defines.php")).toBe(`<?php\n@include __DIR__ . '/${folder}/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */\n// This file was made for the line above. Without that, it can go.\n`);
        expect(file(dir, "administrator/defines.php")).toContain(`__DIR__ . '/../${folder}/standalone.php'`);
        expect(file(dir, "index.php")).toBe("<?php\n");
        const said = around.lines.join("\n");
        expect(said).toContain("Made defines.php, which Joomla loads first of all.");
        expect(said).toContain(`Put your website live the way you always do, with ${folder}/ and defines.php and administrator/defines.php. If this folder is the one that it runs in, it is live already.`);
        expect(await main(["remove"], around)).toBe(0);
        expect(all(dir)).toEqual(before);
    });

    it("guards by itself where nobody is to be signed up, and is signed up later on", async () => {
        const dir = laravel();
        const around = await inPhp(dir);
        expect(await main(["alone"], around)).toBe(0);
        expect(file(dir, "cantic-maze/site-key.php")).toContain("return ['key' => 'cs_alone'];");
        expect(around.calls).toEqual([]);
        expect(around.lines.join("\n")).toContain("no private page and no alerts. Who was locked out, and why, stands in PHP's error log. If something else stands in front of your web server, such as a load balancer, that log says with the first visitor what to set.");
        expect(around.lines.join("\n")).not.toContain("CANTIC_TRUST_PROXY");
        // nginx runs PHP itself. Whoever were told to count it would let any visitor write down who they are.
        expect(around.lines.join("\n")).not.toMatch(/nginx|Say what stands in front/);
        expect(await main(["check"], around)).toBe(0);
        expect(around.lines.at(-1)).toBe("This website guards by itself. Nothing is sent to us, so there is nothing to ask us either. Who was locked out, and why, stands in PHP's error log.");
        expect(await main(["update"], around)).toBe(0);
        expect(file(dir, "cantic-maze/site-key.php")).toContain("cs_alone");
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(file(dir, "cantic-maze/site-key.php")).toContain(NUMBER);
    });

    it("signs nobody up where the plugin cannot be had, or is not ours", async () => {
        const dir = laravel();
        const before = all(dir);
        const around = await inPhp(dir);
        around.signedWith = undefined;
        expect(await main(["shop.acme-store.com"], around)).toBe(1);
        expect(around.lines.at(-1)).toContain("does not have our signature, so it was not used. Nothing was changed, and nobody was signed up.");
        around.handsOut = () => new Response("", { status: 502 });
        expect(await main(["shop.acme-store.com"], around)).toBe(1);
        expect(around.calls).toEqual([]);
        expect(all(dir)).toEqual(before);
        expect(await main(["update"], await inPhp(dir))).toBe(1);
        expect(all(dir)).toEqual(before);
    });

    it("puts everything back into a file that PHP cannot read any more", async () => {
        const dir = laravel();
        const around = await inPhp(dir);
        const lines: boolean[] = [];
        around.run = (command, args) => {
            expect([command, args]).toEqual(["php", ["-l", "public/index.php"]]);
            lines.push(file(dir, "public/index.php").includes("Cantic Maze"));
            return lines.length === 1;
        };
        expect(await main(["shop.acme-store.com"], around)).toBe(1);
        expect(lines).toEqual([false, true]);
        expect(file(dir, "public/index.php")).toBe(LARAVEL);
        expect(around.lines.at(-1)).toContain(`Add the line yourself, before everything else in that file:\n  ${LINE.trimEnd()}`);
        // Where it could not read it before either, that says nothing of the line.
        const other = laravel();
        const odd = await inPhp(other);
        odd.run = () => false;
        expect(await main(["shop.acme-store.com"], odd)).toBe(0);
        expect(file(other, "public/index.php")).toBe(WITH_LINE);
        // Most have no PHP on their own computer.
        const third = laravel();
        const without = await inPhp(third);
        without.run = () => "missing";
        expect(await main(["shop.acme-store.com"], without)).toBe(0);
    });

    it("says what else is in the way of it: what git leaves out, and what a container does", async () => {
        const dir = project({ ".git/HEAD": "", "public/index.php": LARAVEL, "public/.htaccess": "FallbackResource /index.php\n", ".gitignore": "/vendor\nlib/\n/public/index.php\n", Dockerfile: "FROM php:8.3-apache\nCOPY --from=built /app/x /x\nCOPY public app /var/www/html/\n" });
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const said = around.lines.join("\n");
        expect(said).toContain("4 STEPS LEFT:\n  1. Your .gitignore keeps files of cantic-maze/ out of the repository. Add them all the same:\n       git add -f cantic-maze\n");
        expect(said).toContain(`  2. public/index.php is not in your repository, so the change is only on this computer. Where your website runs, add this line there as well, right after "<?php":\n       ${LINE.trimEnd()}\n`);
        expect(said).toContain("  3. Your Dockerfile names what it takes along, and cantic-maze is not in that. Add a line for it, beside the one for your own code:\n       COPY cantic-maze <your code's folder in the container>/cantic-maze\n");
        expect(said).toMatch(/ {2}4\. Commit what changed \(cantic-maze\/\), and deploy your website the way you always do\. Your private page says by itself once it is connected\.$/);
        for (const all of ["COPY . /var/www/html", "COPY --chown=www-data:www-data ./ .", "ADD * /app/", "COPY cantic-maze app /app/"]) {
            const fine = await inPhp(laravel({ Dockerfile: `FROM php:8.3-apache\n${all}\n` }));
            await main(["shop.acme-store.com"], fine);
            expect(fine.lines.join("\n"), all).toContain("ONE STEP LEFT:");
        }
    });

    describe("where Composer has put the plugin into it", () => {
        const WITH = { "composer.json": '{"require":{"laravel/framework":"^12","cantic/maze":"^0.17"}}' };
        const LINE_TO_RUN = `composer exec cantic-maze ${NUMBER}`;
        const SAYS = `<?php\nreturn ['key' => '${NUMBER}'];\n`;
        const DEPLOY = "Commit cantic-maze.php, composer.json and composer.lock, and deploy your website the way you always do.";
        /** Each of these words stands in the text, and behind the one before it. */
        const inOrder = (text: string, ...words: string[]) =>
            words.reduce((from, word) => {
                const at = text.indexOf(word, from);
                expect(at, `"${word}" in its place in:\n${text}`).toBeGreaterThanOrEqual(from);
                return at + word.length;
            }, 0);

        it("only signs it up, and has the package write down which website it is", async () => {
            const dir = laravel(WITH);
            const before = all(dir);
            const around = await inPhp(dir);
            expect(await main(["shop.acme-store.com"], around)).toBe(0);
            // No second copy of the plugin, and no line: Composer loads it.
            expect(all(dir)).toEqual(before);
            expect(around.ran).toEqual([{ command: "composer", args: ["--no-interaction", "exec", "cantic-maze", NUMBER], cwd: dir, isLast: false }]);
            const said = around.lines.join("\n");
            inOrder(said, "This folder is a website on Laravel: ", "Composer has put the plugin into it.", "Signed up https://shop.acme-store.com. No account needed.", "Wrote into cantic-maze.php which website this is.", OWNER, "To take it out again: composer remove cantic/maze", "ONE STEP LEFT:");
            expect(said.endsWith(`  1. ${DEPLOY} That is all: there is no key to set. Your private page says by itself once it is connected.`)).toBe(true);
            expect(said).not.toContain(KEY);
            expect(around.calls.at(-1)).toMatchObject({ url: `${DEFAULT_ENDPOINT}/v1/check`, isInstalled: true });

            // Once more: it says which one it is, so nobody is signed up again and nothing is written.
            fs.writeFileSync(path.join(dir, "cantic-maze.php"), SAYS);
            const again = await inPhp(dir);
            again.home = around.home;
            expect(await main(["shop.acme-store.com"], again)).toBe(0);
            expect(again.calls.filter(({ url }) => url.endsWith("/v1/sites"))).toEqual([]);
            expect(again.ran).toEqual([]);
            expect(again.lines.join("\n")).toContain("This website is signed up already. Going on with the number it has.");

            // How it is, and its page.
            again.connected = true;
            expect(await main(["check"], again)).toBe(0);
            expect(again.lines.at(-1)).toBe("Connected. 82 entrances are armed.");
            expect(await main(["open"], again)).toBe(0);
            expect(again.opened.at(-1)).toBe(OWNER);
        });

        it.each([false, "missing"] as const)("says what to run where Composer cannot be run from here (%s)", async (ends) => {
            const dir = laravel(WITH);
            const around = await inPhp(dir);
            around.installWorks = () => ends;
            expect(await main(["shop.acme-store.com"], around)).toBe(0);
            inOrder(around.lines.join("\n"), OWNER, "2 STEPS LEFT:", `1. Run this here. It writes into cantic-maze.php which website this is:\n       ${LINE_TO_RUN}`, `2. ${DEPLOY} Your private page says by itself once it is connected.`);
            // So the page does not say yet that nothing is left but to put it live.
            expect(around.calls.at(-1)).toMatchObject({ url: `${DEFAULT_ENDPOINT}/v1/check`, isInstalled: false });
        });

        it("is taken out and brought up to date by Composer, and by nobody else", async () => {
            const dir = laravel({ ...WITH, "cantic-maze.php": SAYS });
            const before = all(dir);
            const around = await inPhp(dir);
            expect(await main(["remove"], around)).toBe(1);
            expect(around.lines.join("\n")).toBe("Stopped: Composer put the plugin into this website, and takes it out again:\n  composer remove cantic/maze\nDelete cantic-maze.php too, if it is there, and deploy your website the way you always do. Nothing was changed.");
            const other = await inPhp(dir);
            expect(await main(["update"], other)).toBe(0);
            expect(other.lines.join("\n")).toBe("Composer put the plugin into this website, and brings it up to date as well:\n  composer require cantic/maze\nThen commit composer.json and composer.lock, and deploy your website the way you always do.");
            expect([all(dir), around.ran, other.ran, around.calls, other.calls]).toEqual([before, [], [], [], []]);
        });

        it("guards by itself there, which nobody has to be signed up for", async () => {
            const dir = laravel(WITH);
            const around = await inPhp(dir);
            expect(await main(["alone"], around)).toBe(0);
            const said = around.lines.join("\n");
            inOrder(said, "Composer has put the plugin into it.", "Nobody was signed up", "PHP's error log", "that log says with the first visitor what to set", "composer remove cantic/maze", "ONE STEP LEFT:", "1. Commit composer.json and composer.lock, and deploy your website the way you always do.");
            expect([around.ran, around.calls]).toEqual([[], []]);
            // One that says which website it is does not guard by itself, and only its owner can change that.
            fs.writeFileSync(path.join(dir, "cantic-maze.php"), SAYS);
            const signed = await inPhp(dir);
            expect(await main(["alone"], signed)).toBe(1);
            expect(signed.lines.at(-1)).toBe("Stopped: cantic-maze.php says which website this is. Take the key out of it, and your website guards by itself once you have deployed it. Nothing was changed.");
        });

        it("can be looked at first, and then nothing is run and nobody is signed up", async () => {
            const dir = laravel(WITH);
            const around = await inPhp(dir);
            expect(await main(["shop.acme-store.com", "--dry-run"], around)).toBe(0);
            inOrder(around.lines.join("\n"), "New file cantic-maze.php: which website this is", DEPLOY, "Nothing was changed");
            expect([around.ran, around.calls.filter(({ method }) => method === "POST")]).toEqual([[], []]);
            fs.writeFileSync(path.join(dir, "cantic-maze.php"), "<?php\nreturn ['hunt' => 'watch'];\n");
            const other = await inPhp(dir);
            expect(await main(["shop.acme-store.com", "--dry-run"], other)).toBe(0);
            expect(other.lines.join("\n")).toContain("Change cantic-maze.php: which website this is");
        });

        it("signs nobody up where its settings take the key from somewhere that cannot be read here", async () => {
            const dir = laravel({ ...WITH, "cantic-maze.php": "<?php\nreturn ['key' => getenv('OURS')];\n" });
            const around = await inPhp(dir);
            expect(await main(["shop.acme-store.com"], around)).toBe(1);
            expect(around.lines.at(-1)).toContain("cantic-maze.php says already which website this is, and that comes first.");
            expect([around.ran, around.calls.filter(({ url }) => url.endsWith("/v1/sites"))]).toEqual([[], []]);
        });

        it("says what is in the way of it there as well: many copies, one that is kept loaded, and a web server that answers by itself", async () => {
            const copies = await inPhp(laravel({ "composer.json": '{"require":{"bref/bref":"^2","cantic/maze":"*"}}' }));
            expect(await main(["shop.acme-store.com"], copies)).toBe(0);
            inOrder(copies.lines.join("\n"), "Many copies of your website run at AWS Lambda", `CANTIC_SITE_KEY=${KEY}`, DEPLOY);
            const kept = await inPhp(laravel({ "composer.json": '{"require":{"laravel/octane":"^2","cantic/maze":"*"}}' }));
            expect(await main(["shop.acme-store.com"], kept)).toBe(0);
            inOrder(kept.lines.join("\n"), "composer.json speaks of Laravel Octane.", "--in-front", DEPLOY);
            // The page that hands on what is not there has the plugin from where Composer puts it.
            const own = await inPhp(project({ "composer.json": '{"require":{"cantic/maze":"*"},"config":{"vendor-dir":"lib/others"}}', "public/index.php": "<?php\nrequire __DIR__ . '/../lib/others/autoload.php';\n" }));
            expect(await main(["shop.acme-store.com"], own)).toBe(0);
            inOrder(own.lines.join("\n"), "This folder is a website in PHP", "2 STEPS LEFT:", "Make a new page for that, public/missing.php", "       <?php http_response_code(404); @include __DIR__ . '/../lib/others/cantic/maze/maze/missing.php';", DEPLOY);
            // One that the website has for dead links already goes on being what its visitors see. Nothing stays beside the plugin there, so the new page says which it is.
            for (const [files, its] of [
                [{ "public/.htaccess": "ErrorDocument 404 /oh-dear.html\n", "public/oh-dear.html": "<p>That page has moved.</p>" }, "/oh-dear.html"],
                [{ "public/404.html": "<p>That page has moved.</p>" }, "/404.html"],
                [{ "public/.htaccess": "ErrorDocument 404 /gone.php?why=404\n", "public/gone.php": "<?php echo 'That page has moved.';" }, "/gone.php?why=404"],
            ] as const) {
                const dead = await inPhp(project({ "composer.json": '{"require":{"cantic/maze":"*"}}', "public/index.php": "<?php\nrequire __DIR__ . '/../vendor/autoload.php';\n", ...files }));
                expect(await main(["shop.acme-store.com"], dead)).toBe(0);
                expect(dead.lines.join("\n")).toContain(`public/missing.php, with this in it:\n       <?php http_response_code(404); define('CANTIC_MAZE_MISSING', '${its}'); @include __DIR__ . '/../vendor/cantic/maze/maze/missing.php';\n`);
            }
        });

        it("says where its page is if that is at a service of its own", async () => {
            const own = "http://127.0.0.1:17890";
            const around = await inPhp(laravel(WITH), VERSION, own);
            expect(await main(["shop.acme-store.com", "--endpoint", own], around)).toBe(0);
            inOrder(around.lines.join("\n"), "2 STEPS LEFT:", `Add that to the list in cantic-maze.php:\n       'endpoint' => '${own}',`, DEPLOY);
        });

        it("goes on with the plugin's folder where there is one, because that is loaded first", async () => {
            const dir = laravel({ ...WITH, "public/index.php": WITH_LINE, "cantic-maze/standalone.php": "<?php // 0.15.2\n" });
            const around = await inPhp(dir);
            expect(await main(["shop.acme-store.com"], around)).toBe(0);
            expect(file(dir, "cantic-maze/standalone.php")).toBe(`<?php // ${VERSION}\n`);
            expect(file(dir, "cantic-maze/site-key.php")).toContain(NUMBER);
            expect(around.ran.map(({ command }) => command)).not.toContain("composer");
        });
    });

    it("is found one folder down, beside whatever else is there", async () => {
        const root = project({ ".git/HEAD": "", "docker-compose.yml": "services:\n  web:\n    image: nginx\n  php:\n    build: ./php\n", "php/Dockerfile": "FROM php:8.3-fpm\n", "src/artisan": "", "src/composer.json": "{}", "src/public/index.php": LARAVEL, "vendor/tool/index.php": "", "tests/index.php": "" });
        const around = await inPhp(root);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(around.lines.slice(0, 2)).toEqual(["Your website is in src/.", "This folder is a website on Laravel: src"]);
        expect(file(root, "src/public/index.php")).toBe(WITH_LINE);
        // One that visitors see and one behind it: only their owner knows which is which.
        const both = await inPhp(project({ "backend/composer.json": "{}", "backend/artisan": "", "backend/public/index.php": LARAVEL, "frontend/package.json": pkg({ next: "16.2.7" }), "blog/wp-config.php": "" }));
        expect(await main(["shop.acme-store.com"], both)).toBe(1);
        expect(both.lines).toEqual(["Stopped: This folder holds several packages. Go to the one of your website, and run this again there:\n  cd backend\n  cd blog\n  cd frontend"]);
    });

    it("sends whoever runs a ready-made WordPress in a container to where it takes its plugins", async () => {
        const files = { "docker-compose.yml": "services:\n  db:\n    image: mariadb:11\n  wordpress:\n    image: wordpress:6.8-apache\n    ports:\n      - \"8080:80\"\n" };
        const dir = project(files);
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const said = around.lines.join("\n");
        expect(said).toContain("Your website is a WordPress, and there you upload the plugin like any other.\nIt is signed up now. No account needed.\n");
        expect(said).toContain(`     Or where your website runs, with WordPress's command line:\n       wp plugin install ${DEFAULT_ENDPOINT}/cantic-maze.zip --activate\n       wp cantic-maze on --key=${KEY}`);
        expect(all(dir)).toEqual(files);
        // Whoever wants it in front all the same says so.
        const front = await inPhp(project(files));
        expect(await main(["shop.acme-store.com", "--in-front"], front)).toBe(0);
        expect(front.lines.join("\n")).toContain("image: ghcr.io/vzdr/cantic-maze:");
        // A WordPress that only holds the texts for the website beside it is not the website.
        const headless = await inPhp(project({ "docker-compose.yml": "services:\n  cms:\n    image: wordpress\n  web:\n    build: .\n    ports: ['80:3000']\n", "package.json": pkg({ next: "16.2.7" }), "app/page.tsx": "" }));
        expect(await main(["shop.acme-store.com"], headless)).toBe(0);
        expect(headless.lines[0]).toContain("This folder is a website on Next.js");
    });

    it("finds another way for a website whose folder has none, by what the service sees at its address", async () => {
        const PLAIN = { "package.json": JSON.stringify({ devDependencies: { vite: "7" }, scripts: { build: "vite build" } }), "index.html": "" };
        const at = async (best: string | undefined, files: Record<string, string> = PLAIN, words = ["shop.acme-store.com"]) => {
            const dir = project(files);
            const around = await inPhp(dir);
            around.look = best === undefined ? {} : { best };
            const code = await main(words, around);
            expect(all(dir)).toEqual(files);
            return { code, said: around.lines.join("\n"), signedUp: around.calls.filter(({ url }) => url.endsWith("/v1/sites")).length };
        };
        expect(await at("cloudflare")).toMatchObject({ code: 0, signedUp: 1, said: expect.stringMatching(/^This website is made into plain files by Vite\S*, and there is no server here that the plugin could run in\. But your website is behind Cloudflare, and there it goes in with one press\.\nIt is signed up now\. No account needed\./) });
        expect(await at("prestashop", {})).toMatchObject({ code: 0, signedUp: 1, said: expect.stringContaining("is known here. Your website is a PrestaShop, and there you upload one file in its back office.\n") });
        expect(await at("cloudflare", { "composer.json": "{}" })).toMatchObject({ code: 0, signedUp: 1, said: expect.stringContaining("and there is no index.php here that everything goes through. But your website is behind Cloudflare") });
        // Where there is none, it is said as before what there is, and nobody is signed up.
        for (const best of [undefined, "", "files", "none", "code"]) {
            expect(await at(best), best).toMatchObject({ code: 1, signedUp: 0, said: expect.stringMatching(/^Stopped: This website is made into plain files/) });
        }
        // Nor where nobody is to be signed up, or only to be told what would change.
        expect(await at("cloudflare", PLAIN, ["alone"])).toMatchObject({ code: 1, signedUp: 0 });
        expect(await at("cloudflare", PLAIN, ["shop.acme-store.com", "--dry-run"])).toMatchObject({ code: 1, signedUp: 0 });
        expect(await at("cloudflare", PLAIN, ["remove"])).toMatchObject({ signedUp: 0 });
        expect(await at("cloudflare", PLAIN, ["update"])).toMatchObject({ code: 1, signedUp: 0 });
        expect(await at("cloudflare", PLAIN, ["check"])).toMatchObject({ code: 1, signedUp: 0 });
    });

    it("goes on with a folder that came from the private page, and has the key in it", async () => {
        const dir = project({ "index.php": "<?php\n@include __DIR__ . '/cantic-maze-0123456789ab/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */\n", "cantic-maze-0123456789ab/standalone.php": "old", "cantic-maze-0123456789ab/site-key.php": `<?php\nreturn array('key' => '${KEY}');\n`, "cantic-maze-0123456789ab/.htaccess": "theirs" });
        const around = await inPhp(dir);
        expect(await main(["update"], around)).toBe(0);
        expect(around.calls.filter(({ url }) => url.endsWith("/v1/sites"))).toEqual([]);
        expect(file(dir, "cantic-maze-0123456789ab/standalone.php")).toBe(`<?php // ${VERSION}\n`);
        expect(file(dir, "cantic-maze-0123456789ab/site-key.php")).toContain(KEY);
        expect(file(dir, "cantic-maze-0123456789ab/.htaccess")).toBe("theirs");
        expect(await main(["remove"], around)).toBe(0);
        expect(all(dir)).toEqual({ "index.php": "<?php\n" });
    });

    it("stays with the service that it was signed up at, by what this computer remembers or what the folder says", async () => {
        const OWN = "https://maze.own.example";
        const dir = laravel();
        const around = await inPhp(dir, VERSION, OWN);
        const from: string[] = [];
        const { handsOut } = around;
        around.handsOut = (url) => (from.push(url), handsOut(url));
        expect(await main(["shop.acme-store.com", "--endpoint", OWN], around)).toBe(0);
        await main(["update"], around);
        await main(["check"], around);
        // The same folder on another computer. There only the key says which website it is.
        const key = file(dir, "cantic-maze/site-key.php").replace(/cs_\w+/, KEY);
        fs.writeFileSync(path.join(dir, "cantic-maze/site-key.php"), key);
        const there = await inPhp(dir, VERSION, OWN);
        there.home = `${there.home}-there`;
        there.handsOut = around.handsOut;
        await main(["check"], there);
        await main(["update"], there);
        fs.writeFileSync(path.join(dir, "cantic-maze/config.php"), `<?php\n// 'endpoint' => 'https://maze.before.example'\nreturn ['key' => '${KEY}', 'endpoint' => '${OWN}'];\n`);
        fs.rmSync(path.join(dir, "cantic-maze/site-key.php"));
        await main(["check"], there);
        const asked = [...around.calls, ...there.calls].map(({ url }) => url);
        expect(asked.filter((url) => url.endsWith("/v1/check")).length).toBeGreaterThanOrEqual(3);
        expect([...asked, ...from].filter((url) => !url.startsWith(`${OWN}/`))).toEqual([]);
    });

    it("says so where a website is kept loaded, and its first page is not run for each visitor", async () => {
        const said = async (files: Record<string, string>) => {
            const around = await inPhp(laravel(files));
            expect(await main(["shop.acme-store.com"], around)).toBe(0);
            return around.lines.join("\n");
        };
        const octane = "Laravel Octane. That keeps your website loaded, and does not run public/index.php for each visitor. If your website runs with it, the plugin does nothing there. Have it stand in front instead:\n       npx @cantic/maze@latest yourwebsite.com --in-front\n  2. ";
        expect(await said({ "composer.json": '{"require":{"php":"^8.2","laravel/octane":"^2"}}' })).toContain(`2 STEPS LEFT:\n  1. composer.json speaks of ${octane}`);
        expect(await said({ Procfile: "web: php artisan octane:start --port=$PORT\n", "composer.json": '{"require":{"laravel/octane":"^2"}}' })).toContain(`  1. Procfile speaks of ${octane}`);
        expect(await said({ "compose.prod.yaml": "services:\n  php:\n    environment:\n      FRANKENPHP_CONFIG: import worker.Caddyfile\n" })).toContain("  1. compose.prod.yaml speaks of a worker of FrankenPHP's.");
        for (const files of [{ "composer.json": '{"require-dev":{"laravel/octane":"^2"}}' }, { "composer.json": "{not json" }, { Dockerfile: "FROM dunglas/frankenphp\n# ENV FRANKENPHP_CONFIG=worker\nCOPY . /app\n" }] as Record<string, string>[]) {
            expect(await said(files), JSON.stringify(files)).toContain("ONE STEP LEFT:");
        }
    });

    it("has the line put back where Composer writes the first page anew", async () => {
        const COMPOSER = '{\n    "require": {\n        "drupal/core-recommended": "^11",\n        "drupal/core-composer-scaffold": "^11"\n    }\n}\n';
        const DRUPAL = { ".git/HEAD": "", "composer.json": COMPOSER, "web/index.php": "<?php\n$autoloader = require_once 'autoload.php';\n", "web/core/lib/Drupal.php": "" };
        const RUNS = `@php -r "@include './cantic-maze/again.php';" web`;
        const dir = project(DRUPAL);
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect((JSON.parse(file(dir, "composer.json")) as { scripts: unknown }).scripts).toEqual({ "post-install-cmd": RUNS, "post-update-cmd": RUNS });
        expect(file(dir, "web/index.php")).toContain("__DIR__ . '/../cantic-maze/standalone.php'");
        const said = around.lines.join("\n");
        expect(said).toContain("This folder is a website on Drupal: ");
        expect(said).toContain("Changed composer.json: after each install, Composer puts that line into web/index.php again.");
        expect(said).toContain("ONE STEP LEFT:\n  1. Commit what changed (cantic-maze/, web/index.php, composer.json), and deploy");
        const once = file(dir, "composer.json");
        expect(await main(["update"], around)).toBe(0);
        expect(file(dir, "composer.json")).toBe(once);
        expect(await main(["remove"], around)).toBe(0);
        expect(all(dir)).toEqual(DRUPAL);

        // The same wherever the first page is no part of the repository. Then there is nothing to say of that either.
        const ignored = project({ ...DRUPAL, "composer.json": '{\n  "name": "a/b"\n}\n', ".gitignore": "/web/index.php\n" });
        const its = await inPhp(ignored);
        expect(await main(["shop.acme-store.com"], its)).toBe(0);
        expect(file(ignored, "composer.json")).toContain("post-install-cmd");
        expect(its.lines.join("\n")).toContain("ONE STEP LEFT:\n  1. Commit what changed (cantic-maze/, composer.json), and deploy");

        // What it cannot change with certainty is said, and so is what keeps Composer from it.
        const odd = project({ ...DRUPAL, "composer.json": '{"require":{"typo3/cms-core":"^13"}}', Dockerfile: "FROM php:8.3-apache\nCOPY . /app\nRUN set -e; \\\n    composer install --no-dev \\\n        --no-scripts\n" });
        const by = await inPhp(odd);
        expect(await main(["shop.acme-store.com"], by)).toBe(0);
        const byHand = by.lines.join("\n");
        expect(byHand).toContain(`3 STEPS LEFT:\n  1. Composer writes web/index.php anew each time it installs, and the line in it is gone then. Have Composer put it in: in your composer.json, under "scripts", add this at "post-install-cmd" and at "post-update-cmd":\n       ${JSON.stringify(RUNS)}\n`);
        expect(byHand).toContain("  2. Your Dockerfile has Composer install with --no-scripts, and then it does not put the line back. Right after your own code is there, add this:\n       RUN php cantic-maze/again.php web\n");
        expect(file(odd, "composer.json")).toBe('{"require":{"typo3/cms-core":"^13"}}');
        // Most have Composer run before their own code is there, and with that the plugin's folder.
        const EARLY = "FROM php:8.3-apache\nCOPY composer.json composer.lock ./\nRUN composer install --no-dev\nCOPY . .\n";
        const early = await inPhp(project({ ...DRUPAL, ".gitignore": "/web/index.php\n", Dockerfile: EARLY }));
        expect(await main(["shop.acme-store.com"], early)).toBe(0);
        expect(early.lines.join("\n")).toContain("2 STEPS LEFT:\n  1. Your Dockerfile has Composer install before cantic-maze/ is there, and then it does not put the line back. Right after your own code is there, add this:\n       RUN php cantic-maze/again.php web\n  2. Commit");
        // In the repository the page comes along with the line in it.
        const inIt = await inPhp(project({ ...DRUPAL, Dockerfile: EARLY }));
        expect(await main(["shop.acme-store.com"], inIt)).toBe(0);
        expect(inIt.lines.join("\n")).toContain("ONE STEP LEFT:");
        // Magento has two of them.
        const magento = project({ ".git/HEAD": "", "bin/magento": "", "composer.json": '{\n    "require": {\n        "magento/product-community-edition": "2.4.8"\n    }\n}\n', "index.php": "<?php\necho 'one';\n", "pub/index.php": "<?php\necho 'other';\n" });
        const its2 = await inPhp(magento);
        expect(await main(["shop.acme-store.com"], its2)).toBe(0);
        expect((JSON.parse(file(magento, "composer.json")) as { scripts: Record<string, string> }).scripts["post-install-cmd"]).toMatch(/^@php -r "@include '\.\/cantic-maze-[0-9a-f]{12}\/again\.php';" pub \.$/);
        expect(its2.lines.join("\n")).toContain("after each install, Composer puts that line into pub/index.php and index.php again.");
        // Laravel's is a file like any other of the website's own.
        expect(await main(["shop.acme-store.com"], await inPhp(laravel({ "composer.json": COMPOSER.replaceAll("drupal/core-composer-scaffold", "laravel/framework") })))).toBe(0);
    });

    it("knows a website that is set up already where Composer has not made its first page yet", async () => {
        const files = { ".git/HEAD": "", ".gitignore": "/web/\n", "composer.json": `{\n    "scripts": {\n        "post-install-cmd": ${JSON.stringify(`@php -r "@include './cantic-maze/again.php';" web`)}\n    }\n}\n`, "cantic-maze/standalone.php": "old", "cantic-maze/site-key.php": `<?php\nreturn ['key' => '${NUMBER}'];\n` };
        const dir = project(files);
        const around = await inPhp(dir);
        around.look = { best: "php" };
        for (const words of [["update"], ["shop.acme-store.com"]]) {
            expect(await main(words, around), words.join(" ")).toBe(0);
            expect(around.lines.join("\n")).toContain("Brought the plugin in cantic-maze/ up to date (version");
            expect(around.lines.join("\n")).toContain("There is no first page here yet. Composer makes it, and puts the line into it.");
        }
        expect(around.calls.filter(({ url }) => !url.endsWith("/v1/check"))).toEqual([]);
        expect(all(dir)).toMatchObject({ ...files, "cantic-maze/standalone.php": `<?php // ${VERSION}\n` });
        // Where nothing would put it in, that is what is left to do.
        const bare = project({ "composer.json": "{}", "cantic-maze/standalone.php": "old", "cantic-maze/site-key.php": files["cantic-maze/site-key.php"] });
        const without = await inPhp(bare);
        expect(await main(["update"], without)).toBe(0);
        expect(without.lines.join("\n")).toContain("  1. Nothing here loads the plugin yet. Put this line into the file that answers every request, right after \"<?php\", and after declare(strict_types=1) if that is there, with the way from there to cantic-maze/ in it:\n       @include __DIR__ . '/cantic-maze/standalone.php';");
    });

    it("goes by its private page where nothing can be put in here", async () => {
        // Whether the PHP there reads such a file, it knows only itself.
        const files = { "index.php": "<?\necho 1;\n" };
        const dir = project(files);
        const around = await inPhp(dir);
        around.isWatched = true;
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const said = around.lines.join("\n");
        expect(said).toContain("Your website runs on PHP, and there you upload one file. The rest goes by itself.\nIt is signed up now. No account needed.\n");
        expect(said).toContain("ONE STEP LEFT:\n  1. Go on on that page.");
        expect(around.opened).toEqual([OWNER]);
        expect(all(dir)).toEqual(files);
        // The same website once more, also from another folder: nobody is signed up twice.
        const again = await inPhp(project(files));
        again.home = around.home;
        expect(await main(["https://shop.acme-store.com/"], again)).toBe(0);
        expect(again.lines.join("\n")).toContain("It is signed up already.\n");
        expect(again.calls.filter(({ url }) => url.endsWith("/v1/sites"))).toEqual([]);
        expect(await main(["check", "shop.acme-store.com"], again)).toBe(2);
        expect(again.lines.join("\n")).toContain("Not connected yet.");
        // Whoever gave no address is asked for it, if somebody is there.
        const asked = await inPhp(project(files));
        asked.isWatched = true;
        asked.answer = "shop.acme-store.com";
        expect(await main([], asked)).toBe(0);
        expect(asked.lines.join("\n")).toContain("and it is not certain where a line could be added to index.php. There may be another way to your website.\nYour website runs on PHP, and there you upload one file.");
        expect(asked.opened).toEqual([OWNER]);
        // Without one there is nothing to look at, and it is said how it is done by hand.
        const without = await inPhp(project({ "composer.json": "{}" }));
        expect(await main([], without)).toBe(1);
        expect(without.lines.join("\n")).toContain("This website runs on PHP, and there is no index.php here that everything goes through. It has a plugin of its own:");
        expect(without.lines.join("\n")).toContain(`right after "<?php", and after declare(strict_types=1) if that is there, with the way from there to that folder in it:\n\n     @include __DIR__ . '/cantic-maze/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */\n`);
        expect(without.calls).toEqual([]);
    });

    it("signs nobody up where the first page is encoded: nothing can be added to that, by whomever", async () => {
        const files = { "index.php": "<?php //0046a\nif(!extension_loaded('ionCube Loader')){die('x');}\n" };
        const at = async (best: string, words = ["shop.acme-store.com"]) => {
            const dir = project(files);
            const around = await inPhp(dir);
            around.look = { best };
            const code = await main(words, around);
            expect(all(dir)).toEqual(files);
            return { code, said: around.lines.join("\n"), signedUp: around.calls.filter(({ url }) => url.endsWith("/v1/sites")).length };
        };
        const WHY = "This website runs on PHP, and index.php is encoded, or has something behind its code, so nothing can be added to it.";
        for (const best of ["php", "", "files"]) {
            expect(await at(best), best).toEqual({ code: 1, signedUp: 0, said: expect.stringMatching(/nothing can be added to it\. Nothing was changed, and nobody was signed up\.\nThe plugin can stand in front of your website instead, and needs nothing of its code:\n {2}npx @cantic\/maze@latest yourwebsite\.com --in-front$/) });
        }
        expect(await at("php", [])).toMatchObject({ code: 1, signedUp: 0, said: expect.stringContaining(WHY) });
        expect(await at("cloudflare")).toMatchObject({ code: 0, signedUp: 1, said: expect.stringContaining(`${WHY} But your website is behind Cloudflare, and there it goes in with one press.`) });
    });

    it("finds the websites below a folder whose composer.json is only there for tools", async () => {
        const root = project({ "composer.json": '{"require-dev":{"laravel/pint":"^1"}}', "docs/readme.md": "", "backend/artisan": "", "backend/composer.json": "{}", "backend/public/index.php": LARAVEL });
        const around = await inPhp(root);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(around.lines.slice(0, 2)).toEqual(["Your website is in backend/.", "This folder is a website on Laravel: backend"]);
        expect(file(root, "backend/public/index.php")).toBe(WITH_LINE);
        // As Yii 2 comes with its two: only their owner knows which one is meant, and nobody is signed up for either.
        const yii = project({ yii: "", "composer.json": '{"require":{"yiisoft/yii2":"~2.0"}}', "backend/web/index.php": "<?php\nrequire __DIR__ . '/../../vendor/autoload.php';\n", "frontend/web/index.php": "<?php\nrequire __DIR__ . '/../../vendor/autoload.php';\n" });
        const both = await inPhp(yii);
        both.look = { best: "php" };
        expect(await main(["shop.acme-store.com"], both)).toBe(1);
        expect(both.lines).toEqual(["Stopped: This folder holds several packages. Go to the one of your website, and run this again there:\n  cd backend\n  cd frontend"]);
        expect(both.calls).toEqual([]);
    });

    it("says how the plugin comes to see what is not there, where nothing in the folder says that it does", async () => {
        const PAGES = { "index.php": "<?php include 'header.php'; ?>\n", "header.php": "<h1>Shop</h1>\n", ".htaccess": "Options -Indexes\nErrorDocument 404 /errors/none.html\n" };
        const dir = project(PAGES);
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const [folder] = fs.readdirSync(dir).filter((name) => name.startsWith("cantic-maze-"));
        const LINES = `# Cantic Maze. It sees first what is asked for and is not there. To take it out, delete this line and the next.\n       ErrorDocument 404 /${folder}/missing.php\n`;
        const said = around.lines.join("\n");
        expect(said).toContain(`2 STEPS LEFT:\n  1. If your web server answers by itself for addresses that are not there, send those to the plugin. Without them your website cannot connect. On Apache, add these two lines at the end of .htaccess:\n       ${LINES}     Look at your website right after: a few hosts do not allow that.\n     On nginx, put this into the server { } of your website, in the place of any other error_page for 404:\n       error_page 404 = /${folder}/missing.php;\n  2. Put your website live`);
        expect(said).not.toContain("That is all");
        // What the website said there until now, it goes on saying.
        expect(file(dir, `${folder}/not-found.php`)).toContain("return ['said' => '/errors/none.html', 'page' => null];");
        // The step for nginx takes the place of what it names until now, so that is kept as well.
        const atNginx = project({ "index.php": PAGES["index.php"], "nginx.conf": "server {\n    error_page 404 /none.html;\n    location / { try_files $uri $uri/ =404; }\n}\n", "none.html": "none" });
        const nginx = await inPhp(atNginx);
        expect(await main(["shop.acme-store.com"], nginx)).toBe(0);
        const [its = ""] = fs.readdirSync(atNginx).filter((name) => name.startsWith("cantic-maze-"));
        expect(nginx.lines.join("\n")).toContain(`       error_page 404 = /${its}/missing.php;\n`);
        expect(file(atNginx, `${its}/not-found.php`)).toContain("return ['said' => '/none.html', 'page' => null];");
        // Whoever only brings it up to date has that behind them. But nobody is told that all is well.
        const later = await inPhp(dir);
        later.home = around.home;
        expect(await main(["update"], later)).toBe(0);
        expect(later.lines.join("\n")).toMatch(/ONE STEP LEFT:\n {2}1\. Put your website live the way you always do, with cantic-maze-[0-9a-f]{12}\/\. If this folder is the one that it runs in, it is live already\. Your private page says by itself once it is connected\.$/);

        // With the two lines in there it is all done, and they go out with everything else.
        fs.appendFileSync(path.join(dir, ".htaccess"), `\n${LINES.replaceAll(/^ +/gm, "")}`);
        const again = await inPhp(dir);
        again.home = around.home;
        expect(await main(["shop.acme-store.com"], again)).toBe(0);
        expect(again.lines.join("\n")).toMatch(/ONE STEP LEFT:[^]*That is all: there is no key to set\./);
        expect(await main(["remove"], again)).toBe(0);
        expect(all(dir)).toEqual(PAGES);
        // Whoever put it in by hand has it where no web server can ask for it: then a page hands them on.
        const hidden = project({ "composer.json": "{}", "public/index.php": "<?php\nrequire __DIR__ . '/../cantic-maze/standalone.php';\n", "cantic-maze/standalone.php": "old", "cantic-maze/config.php": `<?php return ['key' => '${KEY}'];\n` });
        const by = await inPhp(hidden);
        expect(await main(["shop.acme-store.com"], by)).toBe(0);
        expect(by.lines.join("\n")).toContain("send those to the plugin. Without them your website cannot connect. Make a new page for that, public/missing.php, with this in it:\n       <?php http_response_code(404); @include __DIR__ . '/../cantic-maze/missing.php';\n     On Apache, add these two lines at the end of public/.htaccess:\n       # Cantic Maze.");
        expect(by.lines.join("\n")).toContain("       error_page 404 = /missing.php;\n");
        const alone = await inPhp(project({ "index.php": "<?php\n" }));
        expect(await main(["alone"], alone)).toBe(0);
        expect(alone.lines.join("\n")).toContain("send those to the plugin. Attackers give themselves away by them. On Apache,");
    });

    it("puts the line into a website's own page for what is not there as well, where the web server names that", async () => {
        const files = { "index.php": "<?php\necho 1;\n", "404.php": "<?php\necho 'none';\n", ".htaccess": "ErrorDocument 404 /404.php\n" };
        const dir = project(files);
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const [folder] = fs.readdirSync(dir).filter((name) => name.startsWith("cantic-maze-"));
        expect(file(dir, "404.php")).toBe(`<?php\n@include __DIR__ . '/${folder}/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */\necho 'none';\n`);
        expect(fs.existsSync(path.join(dir, folder, "not-found.php"))).toBe(false);
        expect(around.lines.join("\n")).toMatch(/ONE STEP LEFT:[^]*That is all: there is no key to set\./);
        expect(await main(["remove"], around)).toBe(0);
        expect(all(dir)).toEqual(files);
    });

    it("does the same where nginx leaves the answer to that page, and says what to add where it does not", async () => {
        const files = (is: string) => ({ "index.php": "<?php\necho 1;\n", "404.php": "<?php\necho 'none';\n", "nginx.conf": `server {\n    error_page 404 ${is}/404.php;\n    location / { try_files $uri $uri/ =404; }\n}\n` });
        const free = project(files("= "));
        const around = await inPhp(free);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const [folder] = fs.readdirSync(free).filter((name) => name.startsWith("cantic-maze-"));
        expect(file(free, "404.php")).toContain(`<?php\n@include __DIR__ . '/${folder}/standalone.php'; `);
        expect(around.lines.join("\n")).toMatch(/ONE STEP LEFT:[^]*That is all: there is no key to set\./);
        expect(await main(["remove"], around)).toBe(0);
        expect(all(free)).toEqual(files("= "));

        const bound = project(files(""));
        const next = await inPhp(bound);
        expect(await main(["shop.acme-store.com"], next)).toBe(0);
        const [its = ""] = fs.readdirSync(bound).filter((name) => name.startsWith("cantic-maze-"));
        // The plugin's page shows that one then, in the place of nginx (missing.php).
        expect(file(bound, "404.php")).toBe(files("")["404.php"]);
        expect(file(bound, `${its}/not-found.php`)).toContain("return ['said' => '/404.php', 'page' => null];");
        expect(next.lines.join("\n")).toContain(`in the place of any other error_page for 404:\n       error_page 404 = /${its}/missing.php;\n`);
    });

    it("gives the setting for the key where many copies of a website run, and the plugin takes none by itself", async () => {
        const said = async (files: Record<string, string>, endpoint = DEFAULT_ENDPOINT) => {
            const around = await inPhp(laravel(files), VERSION, endpoint);
            expect(await main(["shop.acme-store.com", "--endpoint", endpoint], around)).toBe(0);
            return around.lines.join("\n");
        };
        const vercel = await said({ "vercel.json": "{}", "api/index.php": "<?php require __DIR__ . '/../public/index.php';\n" });
        expect(vercel).toContain(`2 STEPS LEFT:\n  1. Many copies of your website run at Vercel, so there its key is set once, for all of them. Add this under Environment Variables:\n       CANTIC_SITE_KEY=${KEY}\n     That is here: https://vercel.com/`);
        expect(vercel).not.toContain("That is all");
        const bref = await said({ "composer.json": '{"require":{"bref/bref":"^2"}}', "serverless.yml": "" }, OWN_SERVICE);
        expect(bref).toContain(`  1. Many copies of your website run at AWS Lambda, so there its key is set once, for all of them. Add this to the environment of your function:\n       CANTIC_SITE_KEY=${KEY}\n       CANTIC_ENDPOINT=${OWN_SERVICE}\n  2. Commit`);
        // Whoever signs nobody up needs none.
        // Later on it is set already, and nobody is told that there is none.
        const later = await inPhp(laravel({ "vercel.json": "{}", "public/index.php": WITH_LINE, "cantic-maze/standalone.php": "old", "cantic-maze/site-key.php": `<?php\nreturn ['key' => '${NUMBER}'];\n` }));
        expect(await main(["update"], later)).toBe(0);
        expect(later.lines.join("\n")).toMatch(/ONE STEP LEFT:\n {2}1\. Commit what changed \(cantic-maze\/\), and deploy your website the way you always do\. Your private page says/);
        const alone = await inPhp(laravel({ "vercel.json": "{}" }));
        expect(await main(["alone"], alone)).toBe(0);
        expect(alone.lines.join("\n")).not.toContain("CANTIC_SITE_KEY");
    });

    it("is not taken out as long as something else of the website's own needs it", async () => {
        const HERE = { "cantic-maze/standalone.php": "", "cantic-maze/site-key.php": `<?php\nreturn ['key' => '${NUMBER}'];\n` };
        const remove = async (files: Record<string, string>, ...words: string[]) => {
            const dir = project({ ...HERE, ...files });
            const around = await inPhp(dir);
            return { code: await main(["remove", ...words], around), now: all(dir), said: around.lines.join("\n") };
        };
        // Put in by hand, with the line that was handed out for that until now, and with the one of today.
        for (const line of ["require __DIR__ . '/cantic-maze/standalone.php';", "@include __DIR__ . '/cantic-maze/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */"]) {
            const by = await remove({ "index.php": `<?php\n${line}\necho 1;\n` });
            expect(by, line).toMatchObject({ code: 0, now: { "index.php": "<?php\necho 1;\n" }, said: expect.stringContaining("  Delete cantic-maze/\n\nONE STEP LEFT:\n  1. Deploy your website, the way you always do.") });
        }
        // Anything else the website would stop at. So nothing is changed, not even what could be.
        const index = "<?php\nrequire __DIR__ . '/start.php';\n";
        const elsewhere = { "index.php": index, "web/index.php": `<?php\n${LINE}`, "start.php": "<?php\nob_start();\nrequire_once dirname(__FILE__) . '/cantic-maze/standalone.php';\n", ".htaccess": "php_value auto_prepend_file /home/x/cantic-maze/standalone.php\n" };
        expect(await remove(elsewhere)).toEqual({
            code: 1,
            now: { ...HERE, ...elsewhere },
            said: "Stopped: These lines are your own, and they name the plugin's folder. Take them out first, or your website stops there once the folder is gone:\n  .htaccess, line 1: php_value auto_prepend_file /home/x/cantic-maze/standalone.php\n  start.php, line 3: require_once dirname(__FILE__) . '/cantic-maze/standalone.php';\nThen run this again. Nothing was changed.",
        });
        // PHP reads this one only now and then.
        const ini = { "index.php": "<?php\n", ".user.ini": "auto_prepend_file = /home/x/cantic-maze/standalone.php\n" };
        expect(await remove(ini)).toMatchObject({ code: 1, now: { ...HERE, ...ini }, said: expect.stringMatching(/\n {2}\.user\.ini, line 1: auto_prepend_file = \S+\nThen wait five minutes, because PHP reads \.user\.ini only that often, and run this again\. Nothing was changed\.$/) });
        // What stands outside this folder nobody can see from here.
        expect(await remove({ "index.php": "<?php\necho 1;\n" })).toMatchObject({ code: 0, now: { "index.php": "<?php\necho 1;\n" }, said: expect.stringContaining("2 STEPS LEFT:\n  1. Nothing in this folder loaded the plugin. If auto_prepend_file does, in the settings of PHP or of your host, take it out there before you deploy. Your website stops at it otherwise.\n  2. Deploy") });
        // What only names it in a remark is no reason.
        expect(await remove({ "index.php": "<?php\n// See cantic-maze/standalone.php.\n" })).toMatchObject({ code: 0, now: { "index.php": "<?php\n// See cantic-maze/standalone.php.\n" } });
    });

    it("says what else its owner has to take out, or the next deployment fails", async () => {
        const DOCKERFILE = "FROM php:8.3-apache\nCOPY public ./public\nCOPY cantic-maze ./cantic-maze\nRUN composer install --no-scripts \\\n    && php cantic-maze/again.php public\n";
        const dir = laravel({ Dockerfile: DOCKERFILE, "public/index.php": WITH_LINE, "cantic-maze/standalone.php": "", ".github/workflows/live.yml": "steps:\n  - run: rsync -a cantic-maze/ web@host:/app/cantic-maze/\n" });
        const around = await inPhp(dir);
        expect(await main(["remove", "--dry-run"], around)).toBe(0);
        expect(file(dir, "public/index.php")).toBe(WITH_LINE);
        expect(await main(["remove"], around)).toBe(0);
        expect(file(dir, "public/index.php")).toBe(LARAVEL);
        const STEPS = "3 STEPS LEFT:\n  1. Dockerfile names the plugin's folder as well. Take it out of these lines, or your next deployment may fail:\n       COPY cantic-maze ./cantic-maze\n       && php cantic-maze/again.php public\n  2. .github/workflows/live.yml names the plugin's folder as well. Take it out of this line, or your next deployment may fail:\n       - run: rsync -a cantic-maze/ web@host:/app/cantic-maze/\n  3. Deploy your website, the way you always do.";
        expect(around.lines.join("\n").split(STEPS)).toHaveLength(3);
        // They are said until they are gone, also to whoever has deleted the folder themselves.
        const gone = await inPhp(dir);
        expect(await main(["remove"], gone)).toBe(0);
        expect(gone.lines.join("\n")).toContain(STEPS);
        expect(gone.lines.join("\n")).not.toContain("Taken out of this folder");
    });

    it("leaves another shop in a folder below alone", async () => {
        const shop = (folder: string) => ({ [`${folder}index.php`]: "<?php\nrequire_once('config.php');\n", [`${folder}config.php`]: `<?php\ndefine('DIR_APPLICATION', '/var/www/${folder}catalog/');\n`, [`${folder}catalog/controller/x.php`]: "", [`${folder}system/startup.php`]: "", [`${folder}admin/config.php`]: `<?php\ndefine('HTTP_CATALOG', 'https://shop.example/');\ndefine('DIR_APPLICATION', '/var/www/${folder}admin/');\n` });
        const files: Record<string, string> = { ...shop(""), ...shop("shopb.com/"), ".git/HEAD": "", ".gitignore": "config.php\n" };
        const dir = project(files);
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const now = all(dir);
        expect(Object.keys(files).filter((name) => now[name] !== files[name])).toEqual(["config.php", "admin/config.php"]);
        // Neither of its own two is in the repository, and each has a line of its own.
        const [folder] = fs.readdirSync(dir).filter((name) => name.startsWith("cantic-maze-"));
        const line = (way: string) => `@include __DIR__ . '${way}/${folder}/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */`;
        expect(around.lines.join("\n")).toContain(`  1. config.php and admin/config.php are not in your repository, so the change is only on this computer. Where your website runs, add a line to each of them as well:\n     config.php, right after "<?php":\n       ${line("")}\n     admin/config.php, right after "<?php":\n       ${line("/..")}\n  2. `);
        expect(await main(["remove"], around)).toBe(0);
        expect(all(dir)).toEqual(files);
    });

    it("goes on with a key that its owner has set in the plugin's folder", async () => {
        const [config, page] = [`<?php\n// 'key' => 'cd_0000',\nreturn [\n    'key' => '${KEY}',\n    'hunt' => true,\n];\n`, "<?php\nrequire __DIR__ . '/cantic-maze/standalone.php';\necho 1;\n"];
        const dir = project({ "index.php": page, "cantic-maze/standalone.php": "old", "cantic-maze/config.php": config });
        const around = await inPhp(dir);
        const signedUp = () => around.calls.filter(({ url }) => url.endsWith("/v1/sites"));
        expect(await main(["update"], around)).toBe(0);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(signedUp()).toEqual([]);
        expect(around.lines.join("\n")).toContain("This website is signed up already. Going on with the number it has.\nBrought the plugin in cantic-maze/ up to date");
        expect(around.lines.join("\n")).not.toContain(KEY);
        expect([file(dir, "cantic-maze/config.php"), fs.existsSync(path.join(dir, "cantic-maze/site-key.php"))]).toEqual([config, false]);
        // There is one line in it still, and it is the one that does nothing once the folder is gone.
        expect(file(dir, "index.php")).toBe("<?php\n@include __DIR__ . '/cantic-maze/standalone.php'; /* Cantic Maze. To take it out, delete its folder: then this line does nothing. */\necho 1;\n");
        around.connected = true;
        expect(await main(["check"], around)).toBe(0);
        expect(around.calls.at(-1)).toMatchObject({ url: `${DEFAULT_ENDPOINT}/v1/check`, auth: `Bearer ${KEY}` });
        // Another key would never be looked at, so it is said which one comes first.
        for (const words of [["--key", "cd_1111111111111111"], ["alone"]]) {
            const other = await inPhp(dir);
            expect(await main(["init", ...words], other), words.join(" ")).toBe(1);
            expect(other.lines.at(-1)).toBe("Stopped: cantic-maze/config.php says already which website this is, and that comes first. Take the key out of it, and run this again. Nothing was changed, and nobody was signed up.");
        }
        expect(await main(["remove"], around)).toBe(0);
        expect(all(dir)).toEqual({ "index.php": "<?php\necho 1;\n" });
    });

    it("only brings the plugin up to date where the key is set where the website runs", async () => {
        const files = { artisan: "", "composer.json": "{}", "public/index.php": WITH_LINE, "cantic-maze/standalone.php": "old", "cantic-maze/config.php": "<?php\nreturn ['key' => getenv('SHOP_KEY'), 'hunt' => true];\n" };
        const dir = project(files);
        const around = await inPhp(dir);
        expect(await main(["update"], around)).toBe(0);
        expect(around.calls).toEqual([]);
        expect(file(dir, "cantic-maze/standalone.php")).toBe(`<?php // ${VERSION}\n`);
        expect([file(dir, "cantic-maze/config.php"), fs.existsSync(path.join(dir, "cantic-maze/site-key.php"))]).toEqual([files["cantic-maze/config.php"], false]);
        expect(around.lines.join("\n")).toContain("Nothing in cantic-maze/ says which website this is. So its key is set where it runs, and stays as it is.");
        // Nor can it be put on a list from here, and that is said.
        around.checks.push({ websites: [], alerts: { on: false } });
        expect(await main(["update", "--list", `${DEFAULT_ENDPOINT}/a/cg_0a`], around)).toBe(0);
        expect(around.lines.join("\n")).toContain('There is no private link on this computer that opens the page of this website, so it could not be put on your list. Paste the newest one there, under "Add a website".');
        expect(around.calls.splice(0).map(({ url }) => url)).toEqual([`${DEFAULT_ENDPOINT}/v1/group?quick`]);
        expect(await main(["shop.acme-store.com"], around)).toBe(1);
        expect(around.lines.at(-1)).toContain("cantic-maze/config.php says already which website this is");
        expect(around.calls).toEqual([]);
        // With nothing in the folder about it, whoever signs it up hears that the setting would come first.
        fs.rmSync(path.join(dir, "cantic-maze/config.php"));
        expect(await main(["update"], around)).toBe(0);
        expect(around.calls).toEqual([]);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(around.lines.join("\n")).toContain("  1. If CANTIC_SITE_KEY is set where your website runs, take it out there. A key that is set comes first.");
        expect(file(dir, "cantic-maze/site-key.php")).toContain(NUMBER);
    });

    it("goes on in the folder above where somebody runs it in the one that visitors see", async () => {
        const dir = laravel();
        const before = all(dir);
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const [once, inside] = [all(dir), await inPhp(path.join(dir, "public"))];
        inside.home = around.home;
        const GOES_ON = `This website was set up in the folder above, ${path.basename(dir)}/, so this goes on there.`;
        expect(await main(["shop.acme-store.com"], inside)).toBe(0);
        expect(inside.lines.slice(0, 2)).toEqual([GOES_ON, `This folder is a website on Laravel: ${path.basename(dir)}`]);
        expect(inside.calls.filter(({ url }) => url.endsWith("/v1/sites"))).toEqual([]);
        expect(all(dir)).toEqual(once);
        expect(await main(["remove"], inside)).toBe(0);
        expect(all(dir)).toEqual(before);
    });

    it("leaves a link alone, and signs nobody up: the line would lead nowhere from there", async () => {
        const dir = project({ ".git/HEAD": "", "composer.json": '{"require":{"drupal/core-composer-scaffold":"^11"},"extra":{"drupal-scaffold":{"symlink": true}}}', "web/core/lib/Drupal.php": "", "web/core/assets/scaffold/files/index.php": "<?php\n" });
        fs.symlinkSync("core/assets/scaffold/files/index.php", path.join(dir, "web/index.php"));
        const before = all(dir);
        const around = await inPhp(dir);
        expect(await main(["shop.acme-store.com"], around)).toBe(1);
        expect(around.lines.at(-1)).toBe('Stopped: web/index.php is really in another place, core/assets/scaffold/files/index.php, and the line would lead nowhere from there. In composer.json, set "symlink" to false, and run composer install. Then run this again. Nothing was changed, and nobody was signed up.');
        expect([around.calls, all(dir)]).toEqual([[], before]);
    });

    it("still says whether a website is connected, given its key", async () => {
        const around = surroundings(project({ "wp-config.php": "<?php" }));
        around.connected = true;
        expect(await main(["check", "--key", KEY], around)).toBe(0);
        expect(around.calls[0]).toMatchObject({ url: `${DEFAULT_ENDPOINT}/v1/check`, auth: `Bearer ${KEY}` });
    });
});

describe("asking whether a website is connected", () => {
    it("says where one press gives it the address that it sends its visitors on to", async () => {
        const around = surroundings(project({ "wp-config.php": "<?php" }));
        const finding = "Your website sends its visitors on to https://www.acme-store.com, so that is the address to set it up with.";
        around.checks = [{ connected: false, finding, sentTo: "https://www.acme-store.com" }];
        expect(await main(["check", "--key", KEY], around)).toBe(2);
        expect(around.lines).toEqual([`Not connected yet. ${finding} On your private page that takes one press, and nothing has to be installed again.`]);
    });

    it("reads the key the installer saved", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), ".env.local": `CANTIC_SITE_KEY=${KEY}\nCANTIC_ENDPOINT=http://127.0.0.1:8787\n` });
        const around = surroundings(dir);
        expect(await main(["check"], around)).toBe(2);
        expect(around.calls[0]).toMatchObject({ url: "http://127.0.0.1:8787/v1/check", auth: `Bearer ${KEY}` });
        expect(around.lines.join("\n")).toContain("Not connected yet.");

        around.connected = true;
        expect(await main(["check"], around)).toBe(0);
        expect(around.lines.at(-1)).toBe("Connected. 82 entrances are armed.");
    });

    it("passes on what the service says works less well than it could", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), ".env.local": `CANTIC_SITE_KEY=${KEY}\n` });
        const around = surroundings(dir);
        const noted = { connected: true, entrances: 79, building: false, mode: "watch", note: "Your robots.txt does not show the ways in." };
        around.checks = [noted, noted, noted, noted];
        expect(await main(["check"], around)).toBe(0);
        expect(around.lines).toEqual(["Connected. Your robots.txt does not show the ways in yet: looking again in a moment.", "Connected. 79 entrances are armed.", "One thing to fix: Your robots.txt does not show the ways in."]);
        expect(around.waited).toEqual([2000, 4000, 8000]);
        // On a website that was only just started that is over in a moment, and then there is nothing to fix.
        const begun = surroundings(dir);
        begun.checks = [noted, noted, { connected: true, entrances: 79, building: false, mode: "watch" }];
        expect(await main(["check"], begun)).toBe(0);
        expect(begun.lines.slice(1)).toEqual(["Connected. 79 entrances are armed."]);
        expect(begun.waited).toEqual([2000, 4000]);
        // What somebody has set themselves is nothing to fix.
        around.checks = [{ connected: true, entrances: 79, building: false, mode: "active", note: "CANTIC_HUNT=watch is set where your website runs: nobody is held." }];
        await main(["check"], around);
        expect(around.lines.at(-1)).toBe("Good to know: CANTIC_HUNT=watch is set where your website runs: nobody is held.");
    });

    it("asks about each website of a Worker, given the one line with all of their keys, as after a deployment", async () => {
        const around = surroundings(project({}));
        const [one, another] = ["cd_111111111111111111111111", "cd_222222222222222222222222"];
        const fine = { connected: true, entrances: 46, building: false, unguarded: [] };
        around.checks = [fine, { connected: false, finding: "Nothing there yet." }];
        expect(await main(["check", "--key", `www.shop.example=${one},app.shop.example=${another}, old.shop.example=off`], around)).toBe(2);
        expect(around.calls.map(({ url, auth }) => [url, auth])).toEqual([one, another].map((key) => [`${DEFAULT_ENDPOINT}/v1/check`, `Bearer ${key}`]));
        const said = around.lines.join("\n");
        expect(said).toContain("\nwww.shop.example\nConnected. 46 entrances are armed.");
        expect(said).toContain("\napp.shop.example\n");
        expect(said, "one that is switched off is not asked about").toContain("\nold.shop.example\nIt is switched off there.");
        expect(said).not.toContain(one);
        const all = surroundings(project({}));
        all.checks = [fine, fine];
        expect(await main(["check", "--key", `www.shop.example=${one},app.shop.example=${another}`], all)).toBe(0);
    });

    it("says which website in that line has no key, or only part of one, and which is not in it", async () => {
        const [one, another] = ["cd_111111111111111111111111", "cd_222222222222222222222222"];
        const line = `www.shop.example=${one},app.shop.example=${another}`;
        const none = /app\.shop\.example\nThere is no whole key for it in this line, so the plugin does nothing there\./;
        for (const [argv, code, asked, said] of [
            [["--key", `www.shop.example=${one},app.shop.example=`], 2, [one], none],
            [["--key", `www.shop.example=${one},app.shop.example=222222222222222222222222`], 2, [one], none],
            [["--key", `www.shop.example=${one},${another}`], 2, [one], /A key in this line has no name of a website before it/],
            [["--key", `${one},app.shop.example=${another}`], 2, [], /The first key in this line has no name of a website before it/],
            [["--key", `"CANTIC_SITE_KEY=${line}"`], 0, [one, another], /app\.shop\.example\nConnected/],
            [["--key", ` ${one}, `], 0, [one], /^Connected/m],
            [["--key", "www.shop.example=off,app.shop.example=alone:a long text of our own"], 0, [], /app\.shop\.example\n.*by itself/],
            [["app.shop.example", "--key", line], 0, [another], /app\.shop\.example\nConnected/],
            [["https://App.shop.example/", "--key", line], 0, [another], /app\.shop\.example\nConnected/],
            [["shop.example", "--key", line], 0, [one], /www\.shop\.example\nConnected/],
            [["other.shop.example", "--key", line], 2, [], /other\.shop\.example is not in this line\. It has keys for www\.shop\.example, app\.shop\.example\./],
        ] as [string[], number, string[], RegExp][]) {
            const around = surroundings(project({}));
            around.checks = [1, 2].map(() => ({ connected: true, entrances: 46, building: false, unguarded: [] }));
            expect(await main(["check", ...argv], around), argv.join(" ")).toBe(code);
            expect(around.calls.map(({ auth }) => auth), argv.join(" ")).toEqual(asked.map((key) => `Bearer ${key}`));
            expect(around.lines.join("\n"), argv.join(" ")).toMatch(said);
        }
    });

    it("goes on asking where it is told to wait", async () => {
        const around = surroundings(project({ "package.json": pkg({ next: "16.2.7" }), ".env.local": `CANTIC_SITE_KEY=${KEY}\n` }));
        around.checks = [{ connected: false, finding: "Nothing there yet." }, { connected: true, building: true, entrances: 0 }, { connected: true, building: false, entrances: 46 }];
        expect(await main(["check", "--wait"], around)).toBe(0);
        expect(around.lines).toEqual(["Connected. 46 entrances are armed."]);
        expect(around.waited).toEqual([5000, 2000]);
    });

    it("does not call a website protected where some of its addresses never reach the plugin", async () => {
        const around = surroundings(project({ "package.json": pkg({ next: "16.2.7" }), ".env.local": `CANTIC_SITE_KEY=${KEY}\n` }));
        around.checks = [{ connected: true, entrances: 46, building: false, unguarded: ["/login", "/api/auth"] }, { connected: true, entrances: 46, building: false, unguarded: [] }];
        expect(await main(["check"], around)).toBe(2);
        expect(around.lines.join("\n")).toContain("One thing to fix: the plugin is never asked about these addresses: /login, /api/auth\nSomebody who is caught can still use them.");
        expect(await main(["check"], around)).toBe(0);
        expect(around.lines.slice(-2)).toEqual(["Connected. 46 entrances are armed.", "Every address that was tried reaches the plugin: your pages, the sign-in and the API."]);
    });

    it("does not call a website protected when no maze could be placed on it", async () => {
        const dir = project({ "package.json": pkg({ next: "16.2.7" }), ".env.local": `CANTIC_SITE_KEY=${KEY}\n` });
        const around = surroundings(dir);
        around.checks = [{ connected: true, finding: "Your website answers at every address we tried.", entrances: 0, building: false, mode: "watch" }];
        expect(await main(["check"], around)).toBe(2);
        expect(around.lines.at(-1)).toBe("Connected, but there is no maze yet. Your website answers at every address we tried.");

        around.checks = [{ connected: true, entrances: 0, building: true, mode: "watch" }];
        expect(await main(["check"], around)).toBe(0);
        expect(around.lines.at(-1)).toBe("Connected. The maze is being built; it is ready within a minute.");
    });

    it("says what to do when there is no key", async () => {
        const around = surroundings(project({ "package.json": pkg({ next: "16.2.7" }) }));
        expect(await main(["check"], around)).toBe(1);
        expect(around.lines.join("\n")).toContain(`No site key was found in this folder. Set the website up first (${RUN} yourwebsite.com), or pass --key.`);
        expect(around.lines.join("\n")).not.toMatch(BY_ADDRESS);
    });
});

describe("a website that is signed up at a maze service of somebody's own", () => {
    it.each([
        ["in Python, where it is done by hand", { "manage.py": "" }],
        ["in Python, in a container", { "manage.py": "", Dockerfile: 'FROM python:3.13-slim\nCMD ["gunicorn", "shop.wsgi"]\n' }],
        ["a WordPress", { "wp-config.php": "<?php" }],
    ])("is looked after there from then on, and no other one hears of its key: %s", async (_, files) => {
        const around = surroundings(project(files), OWN_SERVICE);
        expect(await main(["shop.acme-store.com", ...AT_OWN], around)).toBe(0);
        around.calls.length = 0;
        for (const words of [["update"], ["check"], ["shop.acme-store.com"]]) {
            await main(words, around);
        }
        expect(around.calls.length).toBeGreaterThan(0);
        expect(around.calls.filter(({ url }) => !url.startsWith(`${OWN_SERVICE}/`))).toEqual([]);
        // Another website in the same folder has nothing to do with that one.
        around.calls.length = 0;
        await main(["news.acme-store.com"], around);
        expect(around.calls.filter(({ url }) => url.endsWith("/v1/sites")).map(({ url }) => url)).toEqual([`${DEFAULT_ENDPOINT}/v1/sites`]);
    });
});

describe("opening the private page again", () => {
    const next = () => ({ "package.json": pkg({ next: "16.1.0" }), "app/page.tsx": "" });

    it("works from the website's folder, long after its link has scrolled away", async () => {
        const around = surroundings(project(next()));
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(around.lines.join("\n")).toContain(`To open it again from this computer: ${RUN} open`);
        // It is kept where only this person can read it, with the key, and neither is in any file of the website's.
        const keptAt = path.join(around.home, "websites.json");
        expect((fs.statSync(keptAt).mode & 0o777).toString(8)).toBe("600");
        expect(fs.readFileSync(keptAt, "utf8")).toContain(KEY);
        for (const name of fs.readdirSync(around.cwd, { recursive: true, withFileTypes: true }).filter((one) => one.isFile())) {
            expect(fs.readFileSync(path.join(name.parentPath, name.name), "utf8"), name.name).not.toMatch(/co_made-up|cd_/);
        }

        around.lines.length = 0;
        expect(await main(["open"], around)).toBe(0);
        expect(around.opened).toEqual([OWNER]);
        expect(around.lines.join("\n")).toContain("Opening the private page of shop.acme-store.com.");
        // Brought up to date later on, it says how as well.
        around.lines.length = 0;
        await main(["update"], around);
        expect(around.lines.join("\n")).toContain(`To open your private page: ${RUN} open`);
    });

    it("works from anywhere, by the website's name, and asks which when there are several", async () => {
        const around = surroundings(project(next()));
        await main(["shop.acme-store.com"], around);
        const elsewhere = { ...around, cwd: project({}) };
        expect(await main(["open"], elsewhere)).toBe(0);
        expect(await main(["open", "https://Shop.acme-store.com/"], elsewhere)).toBe(0);
        expect(around.opened).toEqual([OWNER, OWNER]);
        const list = path.join(around.home, "websites.json");
        fs.writeFileSync(list, JSON.stringify([...JSON.parse(fs.readFileSync(list, "utf8")), { site: "https://blog.acme-store.com", ownerUrl: "https://maze.cantic.ai/s/co_blog", key: "x" }]));
        around.lines.length = 0;
        expect(await main(["open"], elsewhere)).toBe(0);
        expect(around.lines.join("\n")).toMatch(/Which one\?[\s\S]*open shop\.acme-store\.com[\s\S]*open blog\.acme-store\.com/);
        expect(around.opened).toHaveLength(2);
        expect(await main(["open", "blog.acme-store.com"], elsewhere)).toBe(0);
        expect(around.opened.at(-1)).toBe("https://maze.cantic.ai/s/co_blog");
    });

    it("says what else there is when it does not know the page, and opens nothing it cannot read", async () => {
        const around = surroundings(project({ ...next(), ".env.local": `CANTIC_SITE_KEY=${KEY}\n` }));
        expect(await main(["open"], around)).toBe(1);
        expect(around.lines.join("\n")).toMatch(/was not made on this computer[\s\S]*Open my page with a passkey/);
        fs.mkdirSync(around.home, { recursive: true });
        for (const broken of ["{", "{}", "[1,null]", JSON.stringify([{ site: "https://shop.acme-store.com", ownerUrl: "file:///etc/passwd", key: "x" }]), JSON.stringify([{ site: "https://shop.acme-store.com", ownerUrl: 'https://x" && id', key: "x" }])]) {
            fs.writeFileSync(path.join(around.home, "websites.json"), broken);
            expect(await main(["open", "shop.acme-store.com"], around), broken).toBe(1);
        }
        expect(around.opened).toEqual([]);
    });

    it("is not needed for setting a website up: where nothing can be kept, everything else works", async () => {
        const around = surroundings(project(next()));
        around.home = path.join(around.cwd, "package.json", "no-folder");
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        const said = around.lines.join("\n");
        expect(said).toContain(OWNER);
        expect(said).not.toContain("To open it again");
    });
});

describe("help", () => {
    it("explains itself", async () => {
        const around = surroundings(project({}));
        expect(await main(["--help"], around)).toBe(0);
        expect(around.lines.join("\n")).toBe(USAGE);
        expect(await main(["--version"], around)).toBe(0);
        expect(around.lines.at(-1)).toBe(VERSION);
        expect(await main(["--nope"], around)).toBe(1);
        expect(around.lines.join("\n")).toContain("unknown option --nope");
    });
});

describe("somebody who does this for the first time", () => {
    it("is told of a Node that is too old before anything is done, and that their server needs a new one as well", async () => {
        const engines = (JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { engines: { node: string } }).engines.node;
        for (const [node, isOld] of [["18.20.8", true], ["16.20.2", true], ["20.0.0", false], ["26.1.0", false]] as [string, boolean][]) {
            const around = surroundings(project({ "package.json": pkg({ next: "16.0.0" }) }));
            around.node = node;
            expect(await main(["shop.acme-store.com"], around), node).toBe(isOld ? 1 : 0);
            expect(around.calls.length === 0, node).toBe(isOld);
            expect(around.lines.join("\n").includes(`this needs Node.js ${engines.replace(/\D/g, "")} or newer, and this computer has ${node}`), node).toBe(isOld);
        }
    });

    const files = { "package.json": JSON.stringify({ name: "exams", dependencies: { next: "16.0.0" } }), "app/layout.tsx": LAYOUT, ".git/HEAD": "ref: refs/heads/main\n" };

    it("reads which website the folder is, sees their page open by itself, and what to do now at the very end", async () => {
        const around = surroundings(project(files));
        around.isWatched = true;
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(around.lines[0]).toBe("This folder is a website on Next.js: exams");
        expect(around.lines.join("\n")).toContain("Your private page, with the live view, opens in your browser now. Keep this link to yourself:");
        expect(around.opened).toEqual([OWNER]);
        // A file that is left out of the commit is a website without the plugin, and nothing would say so.
        expect(around.lines.at(-1)).toBe("  1. Commit what changed (proxy.js, app/maze-tunnels.tsx, app/layout.tsx, package.json, package-lock.json), and deploy your website the way you always do. That is all: there is no key to set. It does nothing before that. Your private page says by itself once it is connected.");
    });

    it("has nothing opened for them where nobody looks on, nor where the website was set up before", async () => {
        const dir = project(files);
        const script = surroundings(dir);
        await main(["shop.acme-store.com"], script);
        expect(script.opened).toEqual([]);
        const again = surroundings(dir);
        again.isWatched = true;
        await main(["update"], again);
        expect(again.opened).toEqual([]);
        expect(again.lines.at(-1)).toBe("  1. Deploy your website the way you always do.");
    });

    it("is asked for their own address where they pasted the example, and goes on with that", async () => {
        const dir = project(files);
        const around = surroundings(dir);
        const asked: string[] = [];
        around.ask = async (question) => (asked.push(question), "shop.acme-store.com");
        expect(await main(["yourwebsite.com"], around)).toBe(0);
        expect(asked).toEqual(["yourwebsite.com stands for your own website's address. What is yours? "]);
        expect(around.calls[0]?.body).toEqual({ site: "shop.acme-store.com" });
    });
});

describe("the question at the end, whether they want help", () => {
    const next = { "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": LAYOUT };
    const ASKS = "Email, or just Enter for no: ";
    /** Somebody at a terminal, who answers each question at the end with the next of these. */
    function person(answers: (string | null)[], dir = project(next)) {
        const around = surroundings(dir);
        const asked: { question: string; withinMs?: number; after: string }[] = [];
        Object.assign(around, { isWatched: true, help: true });
        around.ask = async (question, withinMs) => {
            asked.push({ question, withinMs, after: around.lines.at(-1) ?? "" });
            return answers.shift() ?? null;
        };
        const left = () => around.calls.filter(({ url }) => url.endsWith("/v1/help"));
        return { around, asked, left, said: () => around.lines.join("\n") };
    }

    it("comes last of all, and sends the address with what opens the website's own page", async () => {
        const { around, asked, left } = person([" jane@example.com "]);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(asked).toEqual([{ question: ASKS, withinMs: 60_000, after: "\nWant help if you get stuck? Leave your email address. We only write to you about this website, never a newsletter." }]);
        const before = around.lines.slice(0, -2);
        expect(before.at(-1), "what is left to do stands right above it").toMatch(/^ {2}1\. Deploy your website the way you always do\./);
        expect(left()).toEqual([{ url: `${DEFAULT_ENDPOINT}/v1/help`, method: "POST", auth: `Bearer ${OWNER.split("/").pop()}`, body: { email: "jane@example.com", now: false }, isInstalled: false }]);
        expect(around.lines.at(-1)).toBe("Thank you. If your website is not connected by tomorrow, we will write to you. You can take the address back on your private page.");
    });

    it("takes Enter for a no, and somebody who is not there for one as well", async () => {
        for (const answer of ["", "   "]) {
            const { around, asked, left } = person([answer]);
            expect(await main(["shop.acme-store.com"], around)).toBe(0);
            expect(asked).toHaveLength(1);
            expect(left()).toEqual([]);
            expect(around.lines.at(-1)).toContain("Want help if you get stuck?");
        }
        const { around, left } = person([null]);
        expect(await main(["shop.acme-store.com"], around)).toBe(0);
        expect(left()).toEqual([]);
        expect(around.lines.at(-1)).toBe("You can still leave one on your private page.");
    });

    it("is not asked where nobody looks on, nobody would answer, or nobody was signed up", async () => {
        const script = person(["jane@example.com"]);
        script.around.isWatched = false;
        const noOne = person(["jane@example.com"]);
        noOne.around.help = undefined;
        const dry = person(["jane@example.com"]);
        const dir = project(next);
        await main(["shop.acme-store.com"], surroundings(dir));
        const again = person(["jane@example.com"], dir);
        const refused = person(["jane@example.com"]);
        refused.around.enrollStatus = 429;
        for (const [who, line, code] of [
            [script, ["shop.acme-store.com"], 0],
            [noOne, ["shop.acme-store.com"], 0],
            [dry, ["shop.acme-store.com", "--dry-run"], 0],
            [again, ["update"], 0],
            [again, ["check"], 2],
            [again, ["remove"], 0],
            [refused, ["shop.acme-store.com"], 1],
        ] as const) {
            expect(await main([...line], who.around), line.join(" ")).toBe(code);
            expect(who.asked, line.join(" ")).toEqual([]);
            expect(who.left(), line.join(" ")).toEqual([]);
        }
        // Whoever runs it without our service is asked something else, and an address typed there goes nowhere.
        const alone = person(["jane@example.com"]);
        expect(await main(["alone"], alone.around)).toBe(0);
        expect(alone.asked.map(({ question }) => question)).toEqual(["y for yes, or just Enter for no: "]);
        expect(alone.around.calls).toEqual([]);
    });

    it("asks once more where that was no address, and then lets it be", async () => {
        const second = person(["jane", "jane@example.com"]);
        expect(await main(["shop.acme-store.com"], second.around)).toBe(0);
        expect(second.said()).toContain("That does not look like an email address.");
        expect(second.left().map(({ body }) => body)).toEqual([{ email: "jane@example.com", now: false }]);
        const gone = person(["jane", null]);
        expect(await main(["shop.acme-store.com"], gone.around)).toBe(0);
        expect(gone.asked).toHaveLength(2);
        expect(gone.left()).toEqual([]);
    });

    it("says it where the address could not be saved, and nothing else has changed by that", async () => {
        for (const answer of [() => Response.json({ error: "Nobody would read that here at the moment." }, { status: 409 }), () => Promise.reject(new TypeError("fetch failed")) as never]) {
            const { around, said } = person(["jane@example.com"]);
            around.helpAnswer = answer;
            expect(await main(["shop.acme-store.com"], around)).toBe(0);
            expect(said()).toMatch(/(Nobody would read that here at the moment\.|could not be reached\. Try again in a while\.)\nYour address was not saved\. You can write to us: team@cantic\.ai$/);
            expect(said()).not.toContain("Thank you");
        }
    });

    it("says that they are stuck where the installer stopped after the sign-up", async () => {
        const { around, asked, left, said } = person(["jane@example.com"]);
        around.installWorks = false;
        expect(await main(["shop.acme-store.com"], around)).toBe(1);
        expect(asked.map(({ after }) => after)).toEqual(["\nWant help with this? Leave your email address. We only write to you about this website, never a newsletter."]);
        expect(left().map(({ body }) => body)).toEqual([{ email: "jane@example.com", now: true }]);
        expect(said()).toMatch(/Thank you\. We will write to you\. You can take the address back on your private page\.$/);
    });
});

describe("the question at the end, whether we may count them", () => {
    const files = { "package.json": pkg({ express: "5.1.0" }), "server.js": 'const express = require("express");\nconst app = express();\napp.listen(3000);\n' };
    function person(answer: string | null, dir = project(files)) {
        const around = surroundings(dir);
        const asked: [string, number | undefined][] = [];
        Object.assign(around, { isWatched: true });
        around.ask = async (question, withinMs) => (asked.push([question, withinMs]), answer);
        return { around, asked, dir };
    }

    it("is for whoever runs it without our service, and sends two words after a yes", async () => {
        for (const answer of ["y", " Yes "]) {
            const { around, asked } = person(answer);
            expect(await main(["alone"], around)).toBe(0);
            expect(asked).toEqual([["y for yes, or just Enter for no: ", 60_000]]);
            expect(around.lines.at(-2)).toBe(`\nMay we count you? If you say yes, this installer sends us two words, once: "${VERSION}" and "alone". Nothing about you or your website.`);
            expect(around.lines.at(-1)).toBe("Thank you.");
            expect(around.calls).toEqual([{ url: `${DEFAULT_ENDPOINT}/v1/count`, method: "POST", auth: null, body: { version: VERSION, runs: "alone" }, isInstalled: false }]);
        }
    });

    it("sends nothing at all without one", async () => {
        for (const answer of ["", "n", "no", "maybe", "yesterday", null]) {
            const { around, asked } = person(answer);
            expect(await main(["alone"], around)).toBe(0);
            expect(asked).toHaveLength(1);
            expect(around.calls, String(answer)).toEqual([]);
        }
    });

    it("is not asked again, nor where nobody looks on or nothing was set up", async () => {
        const first = person("y");
        await main(["alone"], first.around);
        const again = person("y", first.dir);
        const dry = person("y");
        const script = person("y");
        script.around.isWatched = false;
        const signedUp = person("y");
        for (const [who, line] of [
            [again, ["alone"]],
            [again, ["update"]],
            [dry, ["alone", "--dry-run"]],
            [script, ["alone"]],
            [signedUp, ["shop.acme-store.com"]],
        ] as const) {
            expect(await main([...line], who.around), line.join(" ")).toBe(0);
            expect(who.asked, line.join(" ")).toEqual([]);
            expect(who.around.calls.filter(({ url }) => url.endsWith("/v1/count"))).toEqual([]);
        }
    });

    it("is no trouble where it does not get through", async () => {
        const { around } = person("y");
        around.fetch = (async () => Promise.reject(new TypeError("fetch failed"))) as typeof fetch;
        expect(await main(["alone"], around)).toBe(0);
        expect(around.lines.at(-1)).toBe("That did not get through, so you are not counted. Nothing depends on it.");
    });
});

describe("a key in somebody's settings", () => {
    const wired = { "package.json": pkg({ next: "16.0.0", "@cantic/maze": "0.9.9" }), "app/layout.tsx": LAYOUT };
    const BEFORE = "cd_fedcba9876543210";

    it.each([`"${KEY}"`, `'${KEY}'`, ` ${KEY} `])("gives the website its number, however it is written: %s", async (written) => {
        const dir = project({ ...wired, "proxy.js": wiring.nextFile("proxy"), ".env.local": `CANTIC_SITE_KEY=${written}\n` });
        await main(["update"], surroundings(dir));
        expect(file(dir, "proxy.js")).toBe(nextFile("proxy"));
    });

    it("that is only the word for switching the plugin off is no key", async () => {
        const dir = project({ ...wired, "proxy.js": nextFile("proxy"), ".env.local": "CANTIC_SITE_KEY=off\n" });
        await main(["update"], surroundings(dir));
        expect(file(dir, "proxy.js")).toBe(nextFile("proxy"));
        // Also on the computer that the website was signed up on, which knows its key.
        const own = project(wired);
        await main(["shop.acme-store.com"], surroundings(own));
        fs.writeFileSync(path.join(own, ".env.local"), "CANTIC_SITE_KEY=off\n");
        await main(["update"], surroundings(own));
        expect(file(own, ".env.local")).toBe("CANTIC_SITE_KEY=off\n");
    });

    it("from before does not put another number into the code that everybody shares", async () => {
        const dir = project({ ...wired, "proxy.js": nextFile("proxy"), ".env.local": `CANTIC_SITE_KEY=${BEFORE}\n` });
        await main(["update"], surroundings(dir));
        expect(file(dir, "proxy.js")).toBe(nextFile("proxy"));
    });

    it("and at the host has to go where the website is set up anew: it would come first", async () => {
        const step = "Take CANTIC_SITE_KEY out where your website is hosted, if you or somebody else once put it there: that one is from before.";
        const again = surroundings(project({ ...wired, "proxy.js": wiring.nextFile("proxy") }));
        await main(["shop.acme-store.com"], again);
        expect(again.lines.join("\n")).toContain(`  1. ${step}`);
        const first = surroundings(project({ "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": LAYOUT }));
        await main(["shop.acme-store.com"], first);
        expect(first.lines.join("\n")).not.toContain(step);
    });
});

describe("a website whose code says which one it is", () => {
    const code = { "package.json": pkg({ next: "16.0.0", "@cantic/maze": "0.9.9" }), "app/layout.tsx": LAYOUT, "proxy.js": nextFile("proxy") };

    it("is brought up to date on any computer, and signed up by nobody again", async () => {
        const around = surroundings(project(code));
        expect(await main(["update"], around)).toBe(0);
        expect(around.calls).toEqual([]);
        expect(around.ran.map(({ args }) => args[1])).toEqual([SPEC]);
        expect(file(around.cwd, "proxy.js")).toBe(nextFile("proxy"));
        const typed = surroundings(project(code));
        expect(await main(["shop.acme-store.com"], typed)).toBe(0);
        expect(typed.calls).toEqual([]);
        expect(typed.lines.join("\n")).toContain("The live view is on the private page this website's key came from.");
    });

    it("cannot be asked how it is from a computer that does not know its key, and says who can", async () => {
        const around = surroundings(project(code));
        expect(await main(["check"], around)).toBe(1);
        expect(around.lines.at(-1)).toBe("Stopped: This website is set up, but not on this computer. Whether it is connected stands on its private page, which whoever set it up has the link to.");
    });

    it("can be, where the key came with the line from the private page, and nothing of it is in the folder", async () => {
        const dir = project({ "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": LAYOUT });
        const around = surroundings(dir);
        around.checks.push({ connected: false, site: "https://shop.acme-store.com" });
        expect(await main(["--key", KEY], around)).toBe(0);
        expect(around.lines.join("\n")).toContain("ONE STEP LEFT:");
        expect(file(dir, "proxy.js")).toContain(NUMBER);
        expect(fs.existsSync(path.join(dir, ".env.local"))).toBe(false);
        const later = surroundings(dir);
        later.connected = true;
        expect(await main(["check"], later)).toBe(0);
        expect(later.calls[0]?.auth).toBe(`Bearer ${KEY}`);
        // That page was opened where the line came from. There is no link to it here.
        expect(await main(["open"], surroundings(dir))).toBe(1);
    });

    it("has the plugin in lines of somebody's own: those are left alone, and the key is theirs to set", async () => {
        const dir = project({ "package.json": pkg({ next: "16.0.0" }), "proxy.js": 'import { mazeFirst } from "@cantic/maze/next";\nexport const proxy = mazeFirst(() => undefined);\n' });
        const around = surroundings(dir);
        await main(["shop.acme-store.com"], around);
        expect(around.lines.join("\n")).toContain(`CANTIC_SITE_KEY=${KEY}`);
    });
});

describe("a website where the plugin is to guard by itself", () => {
    const EXPRESS = { "package.json": pkg({ express: "5" }), "server.js": 'const express = require("express");\nconst app = express();\napp.listen(80);\n' };
    const NEXT = { "package.json": pkg({ next: "16.5.3" }), "app/layout.js": "export default function Root({ children }) {\n    return (\n        <html>\n            <body>{children}</body>\n        </html>\n    );\n}\n" };

    it("is set up with one word: nobody is signed up, no key is kept, and the maze service is asked nothing", async () => {
        const dir = project(EXPRESS);
        const around = surroundings(dir);
        expect(await main(["alone"], around)).toBe(0);
        expect(JSON.parse(file(dir, "package.json"))).toMatchObject({ cantic: { site: "cs_alone" } });
        expect(file(dir, "server.js")).toContain("app.use(mazeNode());");
        expect([around.calls, around.opened, fs.existsSync(path.join(dir, ".env")), fs.existsSync(around.home)]).toEqual([[], [], false, false]);
        const said = around.lines.join("\n");
        expect(said).toContain("Nobody was signed up, and your website never sends anything to us or to anybody else.");
        expect(said).toContain("stands in your website's own log");
        expect(said).toContain("CANTIC_TRUST_PROXY=1");
        expect(said).not.toMatch(/Signed up|private page says|key/);
    });

    it("gets nothing on Next.js that only a maze needs", async () => {
        const dir = project(NEXT);
        const around = surroundings(dir);
        expect(await main(["alone"], around)).toBe(0);
        expect(file(dir, "proxy.js")).toContain('mazeProxy({ site: "cs_alone" })');
        expect(file(dir, "app/layout.js")).toBe(NEXT["app/layout.js"]);
        expect(fs.readdirSync(path.join(dir, "app"))).toEqual(["layout.js"]);
        expect(around.calls).toEqual([]);
    });

    const WORKER = { "package.json": pkg({ hono: "4" }, { devDependencies: { wrangler: "4" } }) };

    it("is told what to set where many copies of it run, with a text that nobody can guess and that is another one every time", async () => {
        const texts = new Set<string>();
        for (const files of [{ ...NEXT, "vercel.json": "{}" }, WORKER, WORKER]) {
            const around = surroundings(project(files as Record<string, string>));
            expect(await main(["alone"], around)).toBe(0);
            const said = around.lines.join("\n");
            texts.add(/CANTIC_SITE_KEY[=\s][^]*?\b(alone:[0-9a-f]{32})\n/.exec(`${said}\n`)?.[1] ?? "none");
            expect(said).toContain("Keep it to yourself, like a password");
        }
        expect(texts.size).toBe(3);
        expect(texts.has("none")).toBe(false);
    });

    it("is told to say it where it runs, when the plugin was put in by hand and nothing here says it", async () => {
        const own = 'import { mazeFirst } from "@cantic/maze/next";\n\nexport default mazeFirst(async () => undefined);\nexport const config = { matcher: ["/:path*"] };\n';
        const dir = project({ ...NEXT, "proxy.js": own });
        const around = surroundings(dir);
        expect(await main(["alone"], around)).toBe(0);
        expect(file(dir, "proxy.js")).toBe(own);
        expect(around.lines.join("\n")).toMatch(/set this\. Without it nothing changes[^\n]*\n\s+CANTIC_SITE_KEY=alone\n/);
        // Where it does say it, nobody has to.
        const plain = surroundings(project(NEXT));
        await main(["alone"], plain);
        expect(plain.lines.join("\n")).not.toContain("CANTIC_SITE_KEY=alone\n");
    });

    it("whose key is still set somewhere is no website that guards by itself, and is told so", async () => {
        const dir = project({ ...EXPRESS, ".env": `CANTIC_SITE_KEY=${KEY}\n` });
        const around = surroundings(dir);
        await main(["alone"], around);
        expect(around.lines.join("\n")).toContain("a key that is set comes first");
        const again = surroundings(dir);
        await main(["update"], again);
        expect(again.lines.join("\n")).toContain("a key that is set comes first");
        const asked = surroundings(dir);
        await main(["check"], asked);
        expect(asked.lines[0]).toContain("a key is set in .env all the same. What is set comes first.");
        expect(asked.calls.length).toBeGreaterThan(0);
    });

    it("keeps its owner's own text behind the word when it is brought up to date", async () => {
        const dir = project({ ...EXPRESS, "package.json": pkg({ express: "5" }, { cantic: { site: "cs_alone:a-text-of-theirs" } }) });
        for (const argv of [["alone"], ["update"]]) {
            await main(argv, surroundings(dir));
            expect(JSON.parse(file(dir, "package.json"))).toMatchObject({ cantic: { site: "cs_alone:a-text-of-theirs" } });
        }
        await main(["remove"], surroundings(dir));
        expect(file(dir, "package.json")).not.toContain("cantic");
    });

    it("as a Worker is told no more that it guards by itself once it was signed up", async () => {
        const dir = project(WORKER as Record<string, string>);
        await main(["alone"], surroundings(dir));
        expect(file(dir, "package.json")).toContain("cs_alone");
        const around = surroundings(dir);
        await main(["shop.acme-store.com"], around);
        expect(file(dir, "package.json")).not.toContain("cs_alone");
        expect(around.lines.join("\n")).toContain("If you set CANTIC_SITE_KEY=alone where your website runs, take it out there.");
    });

    it("goes on guarding by itself when it is brought up to date, by either command", async () => {
        const dir = project(EXPRESS);
        await main(["alone"], surroundings(dir));
        const before = file(dir, "package.json");
        for (const argv of [["update"], []]) {
            const around = surroundings(dir);
            expect(await main(argv, around)).toBe(0);
            expect([file(dir, "package.json"), around.calls]).toEqual([before, []]);
            expect(around.lines.join("\n")).toContain("It goes on guarding by itself, as before.");
        }
    });

    it("has nothing to say when it is asked how it is, and says where to look", async () => {
        const dir = project(EXPRESS);
        await main(["alone"], surroundings(dir));
        const around = surroundings(dir);
        expect(await main(["check"], around)).toBe(0);
        expect([around.calls, around.lines]).toEqual([[], [expect.stringContaining("This website guards by itself.")]]);
    });

    it("can be signed up later, and the other way round", async () => {
        const dir = project(EXPRESS);
        await main(["alone"], surroundings(dir));
        expect(await main(["shop.acme-store.com"], surroundings(dir))).toBe(0);
        expect(JSON.parse(file(dir, "package.json"))).toMatchObject({ cantic: { site: NUMBER } });
        const around = surroundings(dir);
        expect(await main(["alone"], around)).toBe(0);
        expect(JSON.parse(file(dir, "package.json"))).toMatchObject({ cantic: { site: "cs_alone" } });
        expect(around.lines.join("\n")).toContain("Take CANTIC_SITE_KEY out where it runs");
        expect(around.calls).toEqual([]);
    });

    it("is taken out to the letter, with no word of a private page", async () => {
        for (const files of [EXPRESS, NEXT]) {
            const dir = project(files);
            await main(["alone", "--no-install"], surroundings(dir));
            const around = surroundings(dir);
            expect(await main(["remove"], around)).toBe(0);
            for (const [name, content] of Object.entries(files)) {
                expect(file(dir, name), name).toBe(content);
            }
            expect(around.lines.join("\n")).not.toContain("private page");
        }
    });

    it("shows what it would do, and does nothing", async () => {
        const dir = project(EXPRESS);
        const around = surroundings(dir);
        expect(await main(["alone", "--dry-run"], around)).toBe(0);
        expect([file(dir, "package.json"), file(dir, "server.js"), around.calls, around.ran]).toEqual([EXPRESS["package.json"], EXPRESS["server.js"], [], []]);
        expect(around.lines.join("\n")).toContain("cs_alone");
    });

    it("takes no key, no service and no address with it: each of them would mean something else", () => {
        for (const argv of [["alone", "--key", KEY], ["alone", "--endpoint", "https://maze.test"], ["--key", KEY, "alone"], ["alone", "shop.acme-store.com"]]) {
            expect(() => parse(argv), argv.join(" ")).toThrow();
        }
        expect(parse(["alone"])).toMatchObject({ command: "init", isAlone: true, site: "" });
        expect(parse(["shop.acme-store.com"])).toMatchObject({ isAlone: false });
    });
});

describe("the private pages that were kept on this computer", () => {
    it("are still opened from where they were kept when the plugin had another name, and go along with the next one", async () => {
        const dir = project({ "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": LAYOUT });
        const around = surroundings(dir);
        const before = path.join(path.dirname(around.home), "cantic-decoy");
        fs.mkdirSync(before, { recursive: true });
        fs.writeFileSync(path.join(before, "websites.json"), JSON.stringify([{ site: "https://old-shop.com", ownerUrl: `${OWNER}-old`, key: "0123456789abcdef" }]));

        expect(await main(["open", "old-shop.com"], around)).toBe(0);
        expect(around.opened).toEqual([`${OWNER}-old`]);

        await main(["shop.acme-store.com"], surroundings(dir));
        const now = JSON.parse(fs.readFileSync(path.join(around.home, "websites.json"), "utf8")) as { site: string }[];
        expect(now.map(({ site }) => site)).toEqual(["https://shop.acme-store.com", "https://old-shop.com"]);
        const after = surroundings(dir);
        expect(await main(["open", "old-shop.com"], after)).toBe(0);
        expect(after.opened).toEqual([`${OWNER}-old`]);
    });

    it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("where they cannot be read, nobody is signed up a second time for that, and the plugin can still be taken out", async () => {
        const dir = project({ "package.json": pkg({}, { devDependencies: { wrangler: "4" } }), "wrangler.jsonc": "{}" });
        expect(await main(["shop.acme-store.com", "blog.acme-store.com"], surroundings(dir))).toBe(0);
        const notes = path.join(surroundings(dir).home, "websites.json");
        fs.chmodSync(notes, 0o000);
        for (const words of [["shop.acme-store.com", "blog.acme-store.com"], ["update"], ["open"], ["check"]]) {
            const around = surroundings(dir);
            expect([words, await main(words, around)]).toEqual([words, 1]);
            expect(besidesLooking(around)).toEqual([]);
            expect(around.lines.join("\n")).toMatch(/^Stopped: the links to your websites' private pages are kept in \S+, and you may not read them there\..*\n {2}sudo chown -R \d+:\d+ "\S+"\nThen run the same line again\.$/);
        }
        // Whoever names the key needs nothing of what is kept.
        const named = surroundings(dir);
        await main(["check", "--key", KEY], named);
        expect(named.lines.join("\n")).not.toContain("you may not read them");
        const out = surroundings(dir);
        expect(await main(["remove"], out)).toBe(0);
        fs.chmodSync(notes, 0o600);
        expect(JSON.parse(fs.readFileSync(notes, "utf8"))).toHaveLength(1);
    });
});

describe("the address that is given", () => {
    const OTHER = "cd_fedcba9876543210";
    const WRONG = "https://wrong-shop.com";
    const NEXT = { "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": "export default function Layout({ children }) {\n    return <html><body>{children}</body></html>;\n}\n" };

    /** A service that gives each website a key of its own, and knows whose each of them is. */
    function service(dir: string): Fake {
        const around = surroundings(dir);
        const usual = around.fetch;
        around.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            const answer = await usual(input, init);
            if (!answer.ok) {
                return answer;
            }
            const said = (await answer.json()) as Record<string, unknown>;
            const auth = new Headers(init?.headers).get("authorization");
            if (String(input).endsWith("/v1/sites")) {
                const isWrong = /wrong-shop/.test(String(init?.body));
                return Response.json({ ...said, ...(isWrong ? { site: WRONG, siteKey: OTHER, ownerUrl: `${OWNER}-other` } : {}) });
            }
            return Response.json({ ...said, ...(auth === null ? {} : { site: auth.endsWith(OTHER) ? WRONG : "https://shop.acme-store.com" }) });
        }) as typeof fetch;
        return around;
    }
    const enrolled = (around: Fake) => around.calls.filter(({ url }) => url.endsWith("/v1/sites")).length;

    it("decides, where another one was given before: from then on the code says which website it is now", async () => {
        const dir = project(NEXT);
        await main(["wrong-shop.com"], service(dir));
        expect(file(dir, "proxy.js")).toContain(await numberOf(OTHER));

        const around = service(dir);
        await main(["shop.acme-store.com"], around);
        expect(file(dir, "proxy.js")).toContain(NUMBER);
        expect(file(dir, "proxy.js")).not.toContain(await numberOf(OTHER));
        const said = around.lines.join("\n");
        expect(said).toContain("Signed up https://shop.acme-store.com.");
        expect(said).toContain(`This folder was set up for ${WRONG} until now.`);
        expect(said).toContain(OWNER);

        // From here on that is the page that opens.
        const later = service(dir);
        await main(["open"], later);
        expect(later.opened).toEqual([OWNER]);
    });

    it("decides as well where the first one was given on another computer", async () => {
        const dir = project({ ...NEXT, ".env.local": `CANTIC_SITE_KEY=${OTHER}\n` });
        const around = service(dir);
        await main(["shop.acme-store.com"], around);
        expect(file(dir, ".env.local")).toBe(`CANTIC_SITE_KEY=${KEY}\n`);
        expect(enrolled(around)).toBe(1);
    });

    it("is not passed over without a word where nobody can say whether it is the same: the number is in the code, and the key on another computer", async () => {
        const dir = project(NEXT);
        await main(["shop.acme-store.com"], service(dir));
        const there = file(dir, "proxy.js");
        const around = Object.assign(service(dir), { home: path.join(dir, "..", "somebody-else") });
        expect(await main(["other-shop.com"], around)).toBe(0);
        expect(around.lines.join("\n")).toContain(`This website was set up on another computer, and that stays as it is. If other-shop.com is another address than it was set up for, take it out first: ${RUN} remove`);
        expect([enrolled(around), file(dir, "proxy.js")]).toEqual([0, there]);
    });

    it.each(["shop.acme-store.com", "https://shop.acme-store.com", "HTTPS://Shop.Acme-Store.com/", " shop.acme-store.com "])("changes no key where it is the same one: %j", async (typed) => {
        const dir = project(NEXT);
        await main(["shop.acme-store.com"], service(dir));
        const around = service(dir);
        await main([typed], around);
        expect(enrolled(around)).toBe(0);
        expect(file(dir, "proxy.js")).toContain(NUMBER);
    });

    it.each(["www.shop.acme-store.com", "http://shop.acme-store.com"])("is another one with %s: our own check sends people there", async (typed) => {
        const dir = project(NEXT);
        await main(["shop.acme-store.com"], service(dir));
        const around = service(dir);
        await main([typed], around);
        expect(enrolled(around)).toBe(1);
    });

    it("changes no key where nobody can say whose the old one is, where the new one is refused, or where it is only an update", async () => {
        const kept = `CANTIC_SITE_KEY=${OTHER}\n`;
        const silent = project({ ...NEXT, ".env.local": kept });
        const cut = service(silent);
        cut.fetch = (async () => { throw new TypeError("fetch failed"); }) as typeof fetch;
        await main(["shop.acme-store.com"], cut);
        expect(file(silent, ".env.local")).toBe(kept);

        const refused = project({ ...NEXT, ".env.local": kept });
        const busy = service(refused);
        busy.enrollStatus = 429;
        expect(await main(["shop.acme-store.com"], busy)).toBe(1);
        expect(file(refused, ".env.local")).toBe(kept);

        const updated = project({ ...NEXT, ".env.local": kept });
        const around = service(updated);
        await main(["update", "shop.acme-store.com"], around);
        expect(file(updated, ".env.local")).toBe(kept);
        expect(enrolled(around)).toBe(0);
    });

    it("is only shown to be another one with --dry-run", async () => {
        const dir = project({ ...NEXT, ".env.local": `CANTIC_SITE_KEY=${OTHER}\n` });
        const around = service(dir);
        await main(["shop.acme-store.com", "--dry-run"], around);
        expect(around.calls, "nothing is sent anywhere, as it says").toEqual([]);
        expect(file(dir, ".env.local")).toBe(`CANTIC_SITE_KEY=${OTHER}\n`);
        expect(around.lines[0]).toBe("This computer doesn't know which website the key in this folder is for, and with --dry-run nobody is asked. This is what would be done if it's the one of shop.acme-store.com.");
        // Where it has noted that, it needs to ask nobody.
        const known = service(dir);
        fs.mkdirSync(known.home, { recursive: true });
        fs.writeFileSync(path.join(known.home, "websites.json"), JSON.stringify([{ site: "https://old-shop.example", ownerUrl: "", key: markOf(OTHER), siteKey: OTHER }]));
        await main(["shop.acme-store.com", "--dry-run"], known);
        expect(known.calls).toEqual([]);
        expect(known.lines.join("\n")).toContain("Change .env.local");
    });

    it.each(["yourwebsite.com", "www.yourwebsite.com", "https://YourWebsite.com/", "example.com"])("is not the example from our own page: %s", async (typed) => {
        const dir = project(NEXT);
        const around = service(dir);
        expect(await main([typed], around)).toBe(1);
        expect(around.calls).toEqual([]);
        expect(fs.existsSync(path.join(dir, ".env.local"))).toBe(false);
        expect(around.lines.at(-1)).toMatch(/^Stopped: (?:yourwebsite|example)\.com stands for your own website's address\. Put that in its place\. Nothing was changed\.$/);

        const asked = service(dir);
        asked.answer = typed;
        expect(await main(["init"], asked)).toBe(1);
        expect(asked.calls).toEqual([]);
    });
});

describe("a website that has the plugin by its earlier name", () => {
    const OLD = "@cantic/decoy";
    /** What our lines were like by that name. */
    const asBefore = (text: string) =>
        text
            .replaceAll("@cantic/maze", OLD)
            .replaceAll("Cantic Maze", "Cantic Decoy")
            .replaceAll("maze-tunnels", "decoy-tunnels")
            .replace(/\bmaze(Node|Server|First|Proxy|Tunnels)\b/g, "decoy$1")
            .replace(/\bwithMaze\b/g, "withDecoy");
    const EXPRESS_APP = 'const express = require("express");\n\nconst app = express();\napp.get("/", (req, res) => res.send("hello"));\napp.listen(3000);\n';
    const OWN_PROXY = 'import { NextResponse } from "next/server";\n\nexport function proxy() {\n    return NextResponse.next();\n}\n\nexport const config = { matcher: ["/dashboard/:path*"] };\n';
    const KINDS: Record<string, Record<string, string>> = {
        "Next.js": { "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": LAYOUT, ".gitignore": "node_modules\n" },
        "Next.js in plain JavaScript": { "package.json": pkg({ next: "15.5.0" }), "app/layout.js": LAYOUT },
        "Next.js in files that end in jsx": { "package.json": pkg({ next: "16.0.0" }), "src/app/layout.jsx": LAYOUT },
        "Next.js with a proxy of its own": { "package.json": pkg({ next: "16.0.0" }), "app/layout.tsx": LAYOUT, "proxy.ts": OWN_PROXY },
        Express: { "package.json": pkg({ express: "5.0.0" }, { main: "server.js" }), "server.js": EXPRESS_APP },
    };

    const filesOf = (dir: string): Record<string, string> =>
        Object.fromEntries(
            (fs.readdirSync(dir, { recursive: true, withFileTypes: true }) as fs.Dirent[])
                .filter((entry) => entry.isFile())
                .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)))
                .sort()
                .map((name) => [name, name === "package.json" ? JSON.stringify(JSON.parse(file(dir, name))) : file(dir, name)]),
        );
    /** Has a package manager write down what it was asked to put in and take out. */
    function managing(dir: string): Fake {
        const around = surroundings(dir);
        const usual = around.run;
        around.run = (command, args, where, isLast) => {
            const done = usual(command, args, where, isLast);
            if (done === true) {
                const manifest = JSON.parse(file(where, "package.json")) as { dependencies: Record<string, string> };
                for (const name of args.filter((arg) => arg.startsWith("@cantic/"))) {
                    const [, plain = "", version = ""] = /^(@cantic\/\w+)(?:@(.+))?$/.exec(name) ?? [];
                    if (args.includes("uninstall")) {
                        delete manifest.dependencies[plain];
                    } else {
                        manifest.dependencies[plain] = version;
                    }
                }
                fs.writeFileSync(path.join(where, "package.json"), JSON.stringify(manifest));
            }
            return done;
        };
        return around;
    }
    /** A website as an installer from before left it, and as this one would have. */
    async function older(files: Record<string, string>): Promise<{ dir: string; anew: Record<string, string> }> {
        const dir = project(files);
        expect(await main(["shop.acme-store.com"], managing(dir))).toBe(0);
        const anew = filesOf(dir);
        for (const [name, text] of Object.entries(anew)) {
            fs.rmSync(path.join(dir, name));
            fs.writeFileSync(path.join(dir, asBefore(name)), name === ".env.local" || name === ".env" ? text : asBefore(text));
        }
        expect(JSON.stringify(filesOf(dir))).toContain(OLD);
        return { dir, anew };
    }
    const packages = (around: Fake) => around.ran.filter(({ args }) => args.some((arg) => arg.startsWith("@cantic/"))).map(({ args }) => `${args[0]} ${args.find((arg) => arg.startsWith("@cantic/"))}`);

    it.each(Object.entries(KINDS))("is as if it never had another one: %s", async (_, files) => {
        const { dir, anew } = await older(files);
        const around = managing(dir);
        expect(await main(["update"], around)).toBe(0);
        expect(filesOf(dir)).toEqual(anew);
        // The new one is there before anything loads it, and the old one goes once nothing does.
        expect(packages(around).slice(0, 2)).toEqual([`install ${SPEC}`, "uninstall @cantic/decoy"]);
        expect(around.calls.some(({ method }) => method === "POST"), "nobody is signed up again").toBe(false);
        expect(around.lines.join("\n")).toContain("The plugin is called @cantic/maze now, and was @cantic/decoy before.");

        // Once more, and there is nothing left to do.
        const again = managing(dir);
        await main(["update"], again);
        expect(filesOf(dir)).toEqual(anew);
        expect(again.lines.join("\n")).not.toContain(OLD);
    });

    it.each(Object.entries(KINDS))("gets rid of all of it as well: %s", async (_, files) => {
        const { dir } = await older(files);
        const around = managing(dir);
        expect(await main(["remove"], around)).toBe(0);
        expect(JSON.stringify(filesOf(dir))).not.toMatch(/@cantic|Cantic|CANTIC|tunnels/);
        const plainly = (all: Record<string, string>) => Object.fromEntries(Object.entries(all).filter(([name]) => name !== "package.json"));
        expect(plainly(filesOf(dir))).toEqual(plainly(files));
        expect(packages(around)).toEqual(["uninstall @cantic/decoy"]);
    });

    it("starts and is built by the new name where that stands in a script or a file of its host", async () => {
        const dir = project({
            "package.json": pkg({ fastify: "5.0.0", [OLD]: "0.10.0" }, { scripts: { start: "node --import @cantic/decoy/start server.js" } }),
            "server.js": 'require("fastify")().listen({ port: 3000 });\n',
            Dockerfile: 'FROM node:24\nCMD ["node", "--import", "@cantic/decoy/start", "server.js"]\n',
            ".env": `CANTIC_SITE_KEY=${KEY}\n`,
        });
        const around = managing(dir);
        await main(["update"], around);
        expect(file(dir, "package.json")).toContain("--import @cantic/maze/start");
        expect(file(dir, "Dockerfile")).toContain('"@cantic/maze/start"');
        expect(JSON.stringify(filesOf(dir))).not.toContain("decoy");
    });

    it("stays as it is where the new package cannot be had, and where changes are only shown", async () => {
        const { dir } = await older(KINDS["Next.js"] ?? {});
        const before = filesOf(dir);
        const around = managing(dir);
        around.installWorks = false;
        expect(await main(["update"], around)).toBe(1);
        expect(filesOf(dir)).toEqual(before);

        const shown = managing(dir);
        expect(await main(["update", "--dry-run"], shown)).toBe(0);
        expect(filesOf(dir)).toEqual(before);
        expect(shown.ran).toEqual([]);
        const said = shown.lines.join("\n");
        for (const part of ["Change proxy.", "Change app/layout.tsx", "Rename app/decoy-tunnels.", "npm uninstall @cantic/decoy", "Nothing was changed."]) {
            expect(said).toContain(part);
        }
    });
});

describe("one Cloudflare Worker in front of several websites", () => {
    const [ANA, BEN, UAT] = ["www.ana.example", "shop.ben.example", "uat.ben.example"];
    const manifest = (scripts: Record<string, string>, dependencies: Record<string, string>, more = {}) => JSON.stringify({ name: "shop", scripts, dependencies, ...more }, null, 2);
    /** A service that gives each website its own key and page, and a folder with a Worker in it. */
    function worker(dir = project({ "package.json": manifest({ dev: "wrangler dev" }, {}, { devDependencies: { wrangler: "4" } }), "wrangler.jsonc": "{}" })) {
        const around = surroundings(dir);
        const theirs = around.fetch;
        const [asked, state] = [[] as string[], { most: 99, connected: true }];
        around.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            if (url.endsWith("/v1/sites")) {
                const { site } = JSON.parse(String(init?.body)) as { site: string };
                asked.push(site);
                const name = site.replace(/^https?:\/\//, "");
                return asked.length > state.most
                    ? Response.json({ error: "Too many websites were added from your address. Try again in an hour." }, { status: 429 })
                    : Response.json({ site: `https://${name}`, siteKey: `cd_${name.replace(/\W/g, "")}`, ownerUrl: `${DEFAULT_ENDPOINT}/s/co_${name.replace(/\W/g, "")}`, endpoint: DEFAULT_ENDPOINT, package: "@cantic/maze" });
            }
            if (url.endsWith("/v1/check")) {
                const key = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "");
                return Response.json({ connected: state.connected || key !== "cd_shopbenexample", building: false, entrances: 9, mode: "active", unguarded: [] });
            }
            return theirs(input, init);
        }) as typeof fetch;
        return { dir, around, asked, state, said: () => around.lines.join("\n") };
    }

    it("is set up with one line, and is given all keys at once", async () => {
        const { dir, around, asked, said } = worker();
        expect(await main([ANA, BEN, `https://${UAT}/`, ANA], around)).toBe(0);
        expect(asked, "each once").toEqual([ANA, BEN, `https://${UAT}/`]);
        expect(said()).toContain(`npx wrangler secret put CANTIC_SITE_KEY\n     and paste this one line when it asks:\n       ${ANA}=cd_wwwanaexample,${BEN}=cd_shopbenexample,${UAT}=cd_uatbenexample\n`);
        expect(said()).toContain(`${ANA}/*, ${BEN}/*, ${UAT}/*`);
        expect(said()).toContain("Fail open");
        expect(said()).toContain(`  ${ANA}   ${DEFAULT_ENDPOINT}/s/co_wwwanaexample\n  ${BEN}  ${DEFAULT_ENDPOINT}/s/co_shopbenexample`);
        expect(around.ran.map(({ args }) => args.join(" ")).join()).toContain(`@cantic/maze@${VERSION}`);
        // No key goes into a file of the Worker's: folders are copied, and shared.
        expect(fs.existsSync(path.join(dir, ".env"))).toBe(false);
        expect(file(dir, "package.json")).not.toContain("cd_");
        // What the Worker is given is what it can read.
        const line = /asks:\n {7}(\S+)/.exec(said())?.[1] ?? "";
        expect([...(keysOfMany(line)?.entries() ?? [])]).toEqual([
            [ANA, "cd_wwwanaexample"],
            [BEN, "cd_shopbenexample"],
            [UAT, "cd_uatbenexample"],
        ]);
    });

    it("shares the keys of very many websites out to as many secrets as Cloudflare needs for them", async () => {
        const { around, state, said } = worker();
        state.most = 999;
        const theirs = around.fetch;
        // A real key is as long as this one.
        around.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            const answer = await theirs(input, init);
            return String(input).endsWith("/v1/sites") ? Response.json({ ...((await answer.json()) as object), siteKey: `cd_${createHash("sha256").update(String(init?.body)).digest("hex")}` }) : answer;
        }) as typeof fetch;
        const names = Array.from({ length: 98 }, (_, at) => `academy-${at}.a-bank-with-a-name.example`);
        // So many are not named in one go. The ones from before are still there with the next.
        expect(await main(names.slice(0, 40), around)).toBe(0);
        expect(said()).not.toContain("CANTIC_SITE_KEY_2");
        expect(await main(names.slice(40, 80), around)).toBe(0);
        around.lines.length = 0;
        expect(await main(names.slice(80), around)).toBe(0);
        const pasted = [...said().matchAll(/secret put (CANTIC_SITE_KEY\w*)\n {5}and paste this one line when it asks:\n {7}(\S+)/g)];
        expect(pasted.map(([, name]) => name)).toEqual(["CANTIC_SITE_KEY", "CANTIC_SITE_KEY_2", "CANTIC_SITE_KEY_3"]);
        for (const [, name, line] of pasted) {
            expect(line.length, name).toBeLessThan(5_000);
        }
        expect(said()).toContain("Cloudflare takes no more than 5 KB in one secret, so there are 3 of them.");
        // What the Worker is given is what it reads, all of it and each once.
        const read = keysOfMany(keysSetIn(Object.fromEntries(pasted.map(([, name, line]) => [name, line]))));
        expect([...(read?.keys() ?? [])]).toEqual(names);
        expect(new Set(read?.values()).size).toBe(98);
        for (let more = 98; more < 250; more += 38) {
            expect(await main(Array.from({ length: 38 }, (_, at) => `academy-${more + at}.example`), around), String(more)).toBe(0);
        }
        around.lines.length = 0;
        expect(await main(["one-more.example"], around)).toBe(1);
        expect(said()).toContain("One Worker takes the keys of 250 websites at the most.");
    });

    it("asks once whether they want help, for all those that are new", async () => {
        const { around, said } = worker();
        const theirs = around.fetch;
        const left: [string, unknown][] = [];
        around.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).endsWith("/v1/help")) {
                left.push([new Headers(init?.headers).get("authorization") ?? "", JSON.parse(String(init?.body))]);
                return Response.json({ open: true });
            }
            const answer = await theirs(input, init);
            return String(input).endsWith("/v1/sites") ? Response.json({ ...((await answer.json()) as object), help: true }) : answer;
        }) as typeof fetch;
        await main([ANA], around);
        Object.assign(around, { isWatched: true });
        const asked: string[] = [];
        around.ask = async (question) => (asked.push(question), "jane@example.com");
        around.lines.length = 0;
        expect(await main([ANA, BEN, UAT], around)).toBe(0);
        expect(asked).toHaveLength(1);
        const body = { email: "jane@example.com", now: false };
        expect(left).toEqual([
            ["Bearer co_shopbenexample", body],
            ["Bearer co_uatbenexample", body],
        ]);
        expect(said()).toContain("We only write to you about these websites, never a newsletter.");
        expect(said()).toMatch(/If one of them is not connected by tomorrow, we will write to you\. You can take the address back on your private pages\.$/);
    });

    it("keeps the keys there are when one more website is added, and says of each how it is", async () => {
        const { around, asked, state, said } = worker();
        await main([ANA, BEN], around);
        around.lines.length = 0;
        expect(await main([ANA, BEN, UAT], around)).toBe(0);
        expect(asked).toEqual([ANA, BEN, UAT]);
        expect(said()).toContain(`${ANA} is signed up already, and keeps its key.`);
        expect(said()).toContain(`${ANA}=cd_wwwanaexample,${BEN}=cd_shopbenexample,${UAT}=cd_uatbenexample`);

        around.lines.length = 0;
        expect(await main(["check"], around)).toBe(0);
        expect(around.lines.filter((line) => line.startsWith("\n"))).toEqual([ANA, BEN, UAT].map((name) => `\n${name}`));
        around.lines.length = 0;
        state.connected = false;
        expect(await main(["check"], around), "one of them is not").toBe(2);
        expect(said()).toContain(`${BEN}\nNot connected yet.`);

        // All pages are opened once, and that browser knows them from then on.
        expect(await main(["open"], around)).toBe(0);
        expect(around.opened).toEqual([ANA, BEN, UAT].map((name) => `${DEFAULT_ENDPOINT}/s/co_${name.replace(/\W/g, "")}`));
    });

    it("loses nothing when the service takes no more of them", async () => {
        const { around, asked, state, said } = worker();
        state.most = 2;
        expect(await main([ANA, BEN, UAT], around)).toBe(1);
        expect(said()).toContain("These are signed up, and keep their keys when you run the same line again:");
        expect(around.lines.at(-1)).toBe("Stopped: Too many websites were added from your address. Try again in an hour.");
        expect(around.ran).toEqual([]);
        state.most = 99;
        around.lines.length = 0;
        expect(await main([ANA, BEN, UAT], around)).toBe(0);
        expect(asked).toEqual([ANA, BEN, UAT, UAT]);
        expect(said()).toContain(`${ANA}=cd_wwwanaexample,${BEN}=cd_shopbenexample,${UAT}=cd_uatbenexample`);
    });

    it("shows all that and does none of it with --dry-run", async () => {
        const { dir, around, asked, said } = worker();
        expect(await main([ANA, BEN, "--dry-run"], around)).toBe(0);
        expect([asked, around.ran]).toEqual([[], []]);
        expect(said()).toContain(`${ANA}=<your website's key>,${BEN}=<your website's key>`);
        expect(fs.readdirSync(dir).sort()).toEqual(["package.json", "wrangler.jsonc"]);
    });

    it("is for a Worker alone, and for addresses alone", async () => {
        const around = surroundings(project({ "package.json": manifest({ start: "node app.js" }, { express: "5" }), "app.js": "" }));
        expect(await main([ANA, BEN], around)).toBe(1);
        expect(around.lines.at(-1)).toContain("Several addresses at once are for one Cloudflare Worker");
        expect(around.calls).toEqual([]);
        expect(() => parse([ANA, "nonsense"])).toThrow('"nonsense" is no website\'s address');
        expect(() => parse([ANA, BEN, "--key", "cd_1"])).toThrow(`unexpected "${BEN}"`);
        expect(() => parse(["check", ANA, BEN])).toThrow(`unexpected "${BEN}"`);
        expect(() => parse(Array.from({ length: 51 }, (_, at) => `a${at}.example`))).toThrow("more than 50 websites at once");
    });
});
