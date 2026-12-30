// The installer in the folder of a website in another language: what it is, what is put into its container, and what its owner is told where that cannot be done.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { main, type Surroundings } from "../src/cli.js";
import { DEFAULT_ENDPOINT, VERSION } from "../src/core.js";
import { numberOf } from "../src/keys.js";
import { otherIn } from "../src/other.js";

const [KEY, OTHER_KEY] = ["cd_0123456789abcdef", "cd_fedcba9876543210"];
const OWNER = "https://maze.cantic.ai/s/co_made-up-for-tests";
const [NUMBER, OTHER_NUMBER] = [await numberOf(KEY), await numberOf(OTHER_KEY)];
const IMAGE = `ghcr.io/vzdr/cantic-maze:${VERSION}`;
const RUN = "npx @cantic/maze@latest";

let folders: string[] = [];
afterEach(() => {
    folders.forEach((folder) => fs.rmSync(folder, { recursive: true, force: true }));
    folders = [];
});
function folder(files: Record<string, string>): string {
    const top = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-other-"));
    folders.push(top);
    const dir = path.join(top, "shop");
    fs.mkdirSync(dir);
    for (const [name, content] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
        fs.writeFileSync(path.join(dir, name), content);
    }
    return dir;
}
const said = (dir: string, name: string) => fs.readFileSync(path.join(dir, name), "utf8");

function around(cwd: string) {
    const lines: string[] = [];
    const calls: { url: string; body: unknown; isInstalled: boolean }[] = [];
    let keys = [KEY, OTHER_KEY];
    const it: Surroundings & { lines: string[]; calls: typeof calls; text: () => string; answer: string | null; image: number; help?: boolean } = {
        cwd,
        lines,
        calls,
        answer: null,
        image: 200,
        text: () => lines.splice(0).join("\n"),
        out: (line) => void lines.push(line),
        home: path.join(cwd, "..", "home", "cantic-maze"),
        browse: () => undefined,
        isWatched: false,
        node: "24.1.0",
        wait: async () => undefined,
        stay: async () => undefined,
        ask: async () => it.answer,
        git: () => null,
        tool: () => null,
        run: () => {
            throw new Error("nothing is installed for a website in another language");
        },
        fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            if (url.startsWith("https://ghcr.io/")) {
                return url.includes("/token?") ? Response.json({ token: "t" }) : new Response(null, { status: it.image });
            }
            if (!url.includes("/v1/")) {
                return Object.defineProperty(new Response("a page"), "url", { value: url });
            }
            const body = init?.body ? (JSON.parse(String(init.body)) as { site: string }) : null;
            calls.push({ url: url.replace(/^https:\/\/[^/]+/, ""), body, isInstalled: new Headers(init?.headers).get("x-maze-installed") === "1" });
            if (url.endsWith("/v1/sites")) {
                const [siteKey = ""] = keys;
                keys = keys.slice(1);
                return Response.json({ site: `https://${String(body?.site).replace(/^https?:\/\//, "")}`, siteKey, ownerUrl: OWNER, endpoint: new URL(url).origin, package: "@cantic/maze", help: it.help });
            }
            return Response.json({ connected: false, finding: "The website is up, but the plugin did not answer.", entrances: 0, building: false, mode: "active" });
        }) as typeof fetch,
    };
    return it;
}

const DJANGO = { "manage.py": "", "requirements.txt": "Django==5.2\ngunicorn\n", Dockerfile: 'FROM python:3.13-slim\nCOPY . .\nEXPOSE 8000\nCMD ["gunicorn", "-b", "0.0.0.0:8000", "shop.wsgi"]\n' };
const RAILS = { "bin/docker-entrypoint": '#!/bin/bash -e\nif [ "${@: -1:1}" == "server" ]; then\n  ./bin/rails db:prepare\nfi\nexec "${@}"\n', Gemfile: 'gem "rails", "~> 8.0"\n', "package.json": '{ "devDependencies": { "esbuild": "0.25" }, "scripts": { "start": "vite", "build": "esbuild app/javascript/*.*" } }', Dockerfile: 'FROM ruby:3.4\nENTRYPOINT ["/rails/bin/docker-entrypoint"]\nEXPOSE 80\nCMD ["./bin/thrust", "./bin/rails", "server"]\n' };

describe("what a folder is", () => {
    it("is told by the files that every website in a language has", () => {
        for (const [files, kind] of [
            [{ Gemfile: 'gem "rails"' }, "in Ruby, on Rails"],
            [{ Gemfile: 'gem "roda"' }, "in Ruby"],
            [{ "manage.py": "" }, "in Python, on Django"],
            [{ "pyproject.toml": 'dependencies = ["fastapi[standard]"]' }, "in Python, on FastAPI"],
            [{ "requirements.txt": "aiohttp" }, "in Python"],
            [{ "pom.xml": "<artifactId>spring-boot-starter-web</artifactId>" }, "in Java, on Spring Boot"],
            [{ "build.gradle.kts": 'id("io.quarkus")\nquarkus' }, "in Java, on Quarkus"],
            [{ "Shop.csproj": "<Project />" }, "in .NET"],
            [{ "go.mod": "module shop" }, "in Go"],
            [{ "mix.exs": "{:phoenix, }" }, "in Elixir, on Phoenix"],
            [{ "Cargo.toml": "" }, "in Rust"],
            [{ "project.clj": "" }, "in another language"],
            [{ Dockerfile: "FROM x" }, "that runs in a container"],
            [{ "compose.yaml": "services:\n  web:\n    image: x\n" }, "that runs in a container"],
        ] as [Record<string, string>, string][]) {
            expect(otherIn(folder(files))?.kind, JSON.stringify(files)).toBe(kind);
        }
        expect(otherIn(folder({ "README.md": "" }))).toBeNull();
        expect(otherIn(folder({}), true)?.kind).toBe("in another language");
    });
});

describe("a website in another language that is made into a container", () => {
    it("is asked for at the end whether its owner wants help, as any other is", async () => {
        const it = Object.assign(around(folder(DJANGO)), { isWatched: true, help: true, answer: "jane@example.com" });
        expect(await main(["shop.acme-store.com"], it)).toBe(0);
        expect(it.calls.at(-1)).toEqual({ url: "/v1/help", body: { email: "jane@example.com", now: false }, isInstalled: false });
        expect(it.text()).toMatch(/Want help if you get stuck\?[^\n]*\nThank you\. [^\n]*$/);
        // One that guards by itself has nobody who could help, and is asked whether it may be counted.
        const alone = Object.assign(around(folder(DJANGO)), { isWatched: true, help: true, answer: "y" });
        expect(await main(["alone"], alone)).toBe(0);
        expect(alone.calls).toEqual([{ url: "/v1/count", body: { version: VERSION, runs: "alone" }, isInstalled: false }]);
        expect(alone.text()).toMatch(/May we count you\?[^\n]*\nThank you\.$/);
    });

    it("is set up with one command: two lines in its Dockerfile, and a deployment", async () => {
        const dir = folder(DJANGO);
        const it = around(dir);
        expect(await main(["shop.acme-store.com"], it)).toBe(0);
        expect(said(dir, "Dockerfile")).toBe(`FROM python:3.13-slim\nCOPY . .\nEXPOSE 8000\nCOPY --from=${IMAGE} /maze /maze\nCMD ["/maze/cantic-maze", "${NUMBER}", "--", "gunicorn", "-b", "0.0.0.0:8000", "shop.wsgi"]\n`);
        expect(fs.readdirSync(dir).sort()).toEqual(["Dockerfile", "manage.py", "requirements.txt"]);
        expect(it.calls).toEqual([
            { url: "/v1/sites", body: { site: "shop.acme-store.com" }, isInstalled: false },
            { url: "/v1/check", body: null, isInstalled: true },
        ]);
        const text = it.text();
        expect(text).toContain("This folder is a website in Python, on Django: shop\n");
        expect(text).toContain("Signed up https://shop.acme-store.com. No account needed.");
        expect(text).toContain("Changed Dockerfile: Cantic Maze comes along in your website's container, stands in front of it at the same port, and starts it the way the container did.");
        expect(text).toContain(OWNER);
        expect(text.endsWith("ONE STEP LEFT:\n  1. Deploy your website the way you always do. That is all: there is no key to set. It does nothing before that. Your private page says by itself once it is connected.")).toBe(true);
        expect(text).not.toContain(KEY);
    });

    it("is known by what it is built with, though it has a package.json for its scripts", async () => {
        const dir = folder(RAILS);
        const it = around(dir);
        expect(await main(["shop.acme-store.com"], it)).toBe(0);
        expect(said(dir, "Dockerfile")).toContain(`ENTRYPOINT ["/maze/cantic-maze", "${NUMBER}", "--when", "./bin/thrust ./bin/rails server", "--port", "HTTP_PORT:80", "--", "/rails/bin/docker-entrypoint"]`);
        expect(said(dir, "package.json")).toBe(RAILS["package.json"]);
    });

    it("is asked about first where visitors may see another one beside it", async () => {
        const files = { ...DJANGO, "frontend/package.json": '{ "dependencies": { "next": "16.0.0" } }' };
        const it = around(folder(files));
        expect(await main(["shop.acme-store.com"], it)).toBe(1);
        expect(it.text()).toBe("Stopped: This folder holds more than one website. Go to the one that your visitors see, and run this again there:\n  cd frontend\nIf they see the one in Python that is here, say so:\n  npx @cantic/maze@latest yourwebsite.com --in-front");
        expect(it.calls).toEqual([]);
        expect(await main(["shop.acme-store.com", "--in-front"], it)).toBe(0);
        expect(it.text()).toContain("Changed Dockerfile");
        // So it is where all that is known of it is that it runs in containers.
        const both = around(folder({ "docker-compose.yml": "services:\n  api:\n    build: ./api\n", "frontend/package.json": '{ "dependencies": { "next": "16.0.0" } }', "api/manage.py": "" }));
        expect(await main(["shop.acme-store.com"], both)).toBe(1);
        expect(both.text()).toContain("cd frontend");
        // What only makes the scripts of its pages is none.
        const other = around(folder({ ...DJANGO, "assets/package.json": '{ "devDependencies": { "vite": "7" } }' }));
        expect(await main(["shop.acme-store.com"], other)).toBe(0);
    });

    it("is brought up to date, asked about, and taken out again to the letter", async () => {
        const dir = folder(DJANGO);
        fs.mkdirSync(path.join(dir, ".git"));
        const it = around(dir);
        await main(["shop.acme-store.com"], it);
        expect(it.text()).toContain("Commit what changed (Dockerfile), and deploy your website");
        const now = said(dir, "Dockerfile");
        fs.writeFileSync(path.join(dir, "Dockerfile"), now.replace(IMAGE, "ghcr.io/vzdr/cantic-maze:0.0.1"));
        for (const words of [["update"], ["shop.acme-store.com"], []]) {
            expect(await main(words, it)).toBe(0);
            expect(said(dir, "Dockerfile")).toBe(now);
            expect(it.text()).toContain("This website is signed up already.");
        }
        expect(await main(["check"], it)).toBe(2);
        expect(it.text()).toContain("Not connected yet. The website is up, but the plugin did not answer.");
        expect(await main(["remove", "--dry-run"], it)).toBe(0);
        expect(said(dir, "Dockerfile")).toBe(now);
        expect(it.text()).toContain("This is all that would change in this folder:");
        expect(await main(["remove"], it)).toBe(0);
        expect(said(dir, "Dockerfile")).toBe(DJANGO.Dockerfile);
        expect(it.calls.filter(({ url }) => url === "/v1/sites")).toHaveLength(1);
        it.text();
        expect(await main(["remove"], it)).toBe(0);
        expect(it.text()).toBe("There is nothing of the plugin in this folder.");
    });

    it("has the number of another website once another address is given", async () => {
        const dir = folder(DJANGO);
        const it = around(dir);
        await main(["yourshop.acme-store.com"], it);
        it.text();
        expect(await main(["shop.acme-store.com"], it)).toBe(0);
        expect(it.text()).toContain("This folder was set up for https://yourshop.acme-store.com until now.");
        expect(said(dir, "Dockerfile")).toContain(OTHER_NUMBER);
        expect(said(dir, "Dockerfile")).not.toContain(NUMBER);
        // An example is nobody's address.
        expect(await main(["yourwebsite.com"], it)).toBe(1);
        expect(it.text()).toContain("yourwebsite.com stands for your own website's address. Put that in its place. Nothing was changed.");
    });

    it("is left as it is while the container of this version is not out yet: it could not be built", async () => {
        for (const status of [401, 403, 404]) {
            const dir = folder(DJANGO);
            const it = Object.assign(around(dir), { image: status });
            expect(await main(["shop.acme-store.com"], it)).toBe(1);
            expect(it.text()).toContain(`Version ${VERSION} of the container is not out yet`);
            expect([it.calls, said(dir, "Dockerfile")]).toEqual([[], DJANGO.Dockerfile]);
        }
        // Where the registry has a bad day it is taken to be there.
        const dir = folder(DJANGO);
        expect(await main(["shop.acme-store.com"], Object.assign(around(dir), { image: 500 }))).toBe(0);
        expect(said(dir, "Dockerfile")).toContain(IMAGE);
    });

    it("is set up from a container, too, where nothing can be kept: whoever does that is told to save the link", async () => {
        const dir = folder(DJANGO);
        const it = Object.assign(around(dir), { home: "" });
        expect(await main(["shop.acme-store.com"], it)).toBe(0);
        const text = it.text();
        expect(text).toContain(`${OWNER}\n  It is only told once: save it now.`);
        expect(text).not.toContain("To open it again from this computer");
        // Whoever has no Node.js is told what they can type.
        expect(text).toContain('To take it out again: docker run --rm -u "$(id -u):$(id -g)" -v "$PWD:/site" -w /site ghcr.io/vzdr/cantic-maze remove');
        expect(fs.readdirSync(dir).sort()).toEqual(["Dockerfile", "manage.py", "requirements.txt"]);
        expect(await main(["update"], it)).toBe(0);
        it.text();
        expect(await main(["check"], it)).toBe(1);
        expect(it.text()).toBe("Stopped: This website is set up. Whether it is connected stands on its private page: nothing of that is kept where this runs.");
    });

    it("is only shown what would change when that is asked for", async () => {
        const dir = folder(DJANGO);
        const it = around(dir);
        expect(await main(["shop.acme-store.com", "--dry-run"], it)).toBe(0);
        expect([it.calls, said(dir, "Dockerfile")]).toEqual([[], DJANGO.Dockerfile]);
        const text = it.text();
        expect(text).toContain('+ CMD ["/maze/cantic-maze", "cs_<your website\'s number>", "--", "gunicorn"');
        expect(text).toContain("Nothing was changed, nothing was installed, and nothing was sent anywhere.");
    });

    it("has its key set by hand where the maze service is somebody's own", async () => {
        const dir = folder(DJANGO);
        const it = around(dir);
        expect(await main(["shop.acme-store.com", "--endpoint", "https://maze.own.example"], it)).toBe(0);
        const text = it.text();
        expect(text).toContain(`Add these settings where it runs:\n       CANTIC_SITE_KEY=${KEY}\n       CANTIC_ENDPOINT=https://maze.own.example`);
        expect(text).not.toContain("there is no key to set");
    });
});

describe("a website in another language that is to guard by itself", () => {
    it("is set up, brought up to date, signed up and taken out again, and tells nobody of it until it is signed up", async () => {
        const dir = folder(DJANGO);
        const it = around(dir);
        expect(await main(["alone"], it)).toBe(0);
        const alone = said(dir, "Dockerfile");
        expect(alone).toContain('CMD ["/maze/cantic-maze", "cs_alone", "--", "gunicorn", "-b", "0.0.0.0:8000", "shop.wsgi"]');
        expect(it.calls).toEqual([]);
        const text = it.text();
        expect(text).toContain("Nobody was signed up, and your website never sends anything to us or to anybody else.");
        expect(text).toMatch(/2 STEPS LEFT:\n  1\. Say what stands in front of your website\.[^]+CANTIC_TRUST_PROXY=1\n[^]+\n  2\. Deploy your website the way you always do\. It does nothing before that\.$/);

        const again = around(dir);
        expect(await main(["update"], again)).toBe(0);
        expect([said(dir, "Dockerfile"), again.calls]).toEqual([alone, []]);
        expect(again.text()).not.toContain("CANTIC_TRUST_PROXY");
        const asked = around(dir);
        expect(await main(["check"], asked)).toBe(0);
        expect(asked.text()).toContain("This website guards by itself.");
        expect(asked.calls).toEqual([]);

        const signed = around(dir);
        expect(await main(["shop.acme-store.com"], signed)).toBe(0);
        expect(said(dir, "Dockerfile")).toBe(alone.replace("cs_alone", NUMBER));
        expect(signed.text()).toContain("It guarded by itself until now.");

        expect(await main(["alone"], around(dir))).toBe(0);
        const gone = around(dir);
        expect(await main(["remove"], gone)).toBe(0);
        expect(said(dir, "Dockerfile")).toBe(DJANGO.Dockerfile);
        expect(gone.text()).not.toContain("private page");
    });

    it("keeps its owner's own text behind the word, in every way that it is written, and is taken out with it", async () => {
        for (const words of ['["/maze/cantic-maze", "cs_alone:a-text", "--", "gunicorn", "shop.wsgi"]', "/maze/cantic-maze cs_alone:a-text -- gunicorn shop.wsgi"]) {
            const dir = folder({ ...DJANGO, Dockerfile: `FROM python:3.13-slim\nCOPY . .\nEXPOSE 8000\nCOPY --from=ghcr.io/vzdr/cantic-maze:0.1.0 /maze /maze\nCMD ${words}\n` });
            expect(await main(["update"], around(dir))).toBe(0);
            expect(said(dir, "Dockerfile")).toContain("cs_alone:a-text");
            expect(said(dir, "Dockerfile")).not.toContain("0.1.0");
            expect(await main(["remove"], around(dir))).toBe(0);
            expect(said(dir, "Dockerfile")).not.toContain("maze");
        }
    });

    it("that was signed up and is started by hand is told the lines with the word in them, and not only a newer version", async () => {
        const dir = folder({ "manage.py": "", "requirements.txt": "Django==5.2\n" });
        await main(["shop.acme-store.com"], around(dir));
        const it = around(dir);
        expect(await main(["alone"], it)).toBe(0);
        expect(it.text()).toContain("cs_alone");
    });

    it("is told the lines for its Compose file with the word in them", async () => {
        const it = around(folder({ "manage.py": "", "requirements.txt": "Django==5.2\n", "compose.yaml": 'services:\n  web:\n    image: ghcr.io/acme/shop\n    ports: ["80:8000"]\n' }));
        expect(await main(["alone"], it)).toBe(0);
        expect(it.text()).toContain("command: cs_alone web:8000");
        expect(it.calls).toEqual([]);
    });
});

describe("a website that is started from more than one place", () => {
    const COMPOSE = `services:
  web:
    build: .
    command: gunicorn -b 0.0.0.0:8000 shop.wsgi   # as many as there are
    ports: ["80:8000"]
  worker:
    build: .
    command: celery -A shop worker
  db:
    image: postgres:17
`;

    it("has it in its file of Docker Compose as well, where that has words of its own that start it", async () => {
        const dir = folder({ ...DJANGO, "docker-compose.yml": COMPOSE, "docker-compose.dev.yml": COMPOSE });
        const it = around(dir);
        expect(await main(["shop.acme-store.com"], it)).toBe(0);
        const now = COMPOSE.replace("command: gunicorn", `command: /maze/cantic-maze ${NUMBER} -- gunicorn`);
        expect(said(dir, "docker-compose.yml")).toBe(now);
        // What is for a developer's own computer is left as it is, and so is what works off a queue.
        expect(said(dir, "docker-compose.dev.yml")).toBe(COMPOSE);
        const text = it.text();
        expect(text).toContain("Changed docker-compose.yml, which has words of its own that start your website.");
        expect(text).toContain("ONE STEP LEFT:\n  1. Deploy your website the way you always do. That is all");
        expect(await main(["update"], it)).toBe(0);
        expect([said(dir, "docker-compose.yml"), said(dir, "Dockerfile").split("/maze/cantic-maze")]).toEqual([now, expect.objectContaining({ length: 2 })]);
        expect(await main(["remove"], it)).toBe(0);
        expect([said(dir, "docker-compose.yml"), said(dir, "Dockerfile")]).toEqual([COMPOSE, DJANGO.Dockerfile]);
        expect(it.text()).toContain("ONE STEP LEFT:\n  1. Deploy your website, the way you always do.");
    });

    it("is told of every other place that has words of its own, with what to put before them", async () => {
        const dir = folder({
            ...DJANGO,
            "docker-compose.yml": "services:\n  web:\n    build: .\n    entrypoint: ./start.sh\n    ports: ['80:8000']\n",
            "fly.toml": 'app = "shop"\n\n[processes]\n  app = "python manage.py migrate && gunicorn shop.wsgi"\n  worker = "celery -A shop worker"\n\n[http_service]\n',
            "render.yaml": "services:\n  - type: web\n    dockerCommand: ./anything\n",
            "k8s/web.yaml": "kind: Service\n---\nkind: Deployment\nspec:\n  template:\n    spec:\n      containers:\n        - name: web\n          image: shop\n          args: [gunicorn, -b, ':8000', shop.wsgi]\n          ports:\n            - containerPort: 8000\n",
        });
        const it = around(dir);
        expect(await main(["shop.acme-store.com"], it)).toBe(0);
        const text = it.text();
        expect(text).toContain('If your live website is started from docker-compose.yml, at "web": it is started with words of its own there, so nothing would stand in front of it. Have it started with what your Dockerfile says.');
        expect(text).toContain(`If your live website is started from fly.toml, under [processes], at "app": it has words of its own there, and those of your Dockerfile are not heard. Put the same before them:\n       python manage.py migrate && /maze/cantic-maze ${NUMBER} --port PORT:8000 -- gunicorn shop.wsgi`);
        expect(text).toContain('from render.yaml, at "dockerCommand": it cannot be told whether your website can be given another port to listen at, so nothing would stand in front of it.');
        expect(text).toContain(`from k8s/web.yaml, at "args": it has words of its own there, and those of your Dockerfile are not heard. Put the same before them:\n       /maze/cantic-maze ${NUMBER} -- gunicorn -b :8000 shop.wsgi`);
        expect(text).not.toContain("celery");
        // That is not all, then.
        expect(text).not.toContain("That is all: there is no key to set.");
    });

    it("has the Dockerfile changed that the live one is made from, and is told which that is taken to be", async () => {
        const PLAIN = DJANGO.Dockerfile.replace("gunicorn", "one");
        const all = { "manage.py": "", Dockerfile: PLAIN, "Dockerfile.prod": DJANGO.Dockerfile, "Dockerfile.dev": PLAIN };
        const dir = folder(all);
        const it = around(dir);
        expect(await main(["shop.acme-store.com"], it)).toBe(0);
        expect([said(dir, "Dockerfile"), said(dir, "Dockerfile.dev")]).toEqual([PLAIN, PLAIN]);
        expect(said(dir, "Dockerfile.prod")).toContain(NUMBER);
        expect(it.text()).toContain(`Your live website is taken to be made from Dockerfile.prod. If it is Dockerfile, say so: ${RUN} --dockerfile Dockerfile`);
        // By its owner's word it is another one.
        const other = folder(all);
        expect(await main(["shop.acme-store.com", "--dockerfile", "Dockerfile.dev"], around(other))).toBe(0);
        expect([said(other, "Dockerfile.dev"), said(other, "Dockerfile.prod")]).toEqual([expect.stringContaining(NUMBER), DJANGO.Dockerfile]);
        // What its file of Docker Compose names comes first, with the part of it that is named there.
        const named = folder({ ...all, "compose.yaml": "services:\n  web:\n    build: { context: ., dockerfile: Dockerfile, target: live }\n    ports: ['80:8000']\n", Dockerfile: "FROM python AS live\nCMD gunicorn -b :8000 app\nFROM python\nCMD python manage.py runserver 8000\n" });
        expect(await main(["shop.acme-store.com"], around(named))).toBe(0);
        expect(said(named, "Dockerfile")).toBe(`FROM python AS live\nCOPY --from=${IMAGE} /maze /maze\nCMD /maze/cantic-maze ${NUMBER} -- gunicorn -b :8000 app\nFROM python\nCMD python manage.py runserver 8000\n`);
        // One lies deeper in the folder, where a solution in .NET has it. Of several there nobody can say which.
        const deep = folder({ "Shop.sln": "", "src/Shop/Shop.csproj": "", "src/Shop/Dockerfile": 'FROM x\nENTRYPOINT ["dotnet", "Shop.dll"]\n' });
        expect(await main(["shop.acme-store.com"], around(deep))).toBe(0);
        expect(said(deep, "src/Shop/Dockerfile")).toContain("ASPNETCORE_HTTP_PORTS:8080");
        const many = around(folder({ "Shop.sln": "", "src/Shop/Dockerfile": "FROM x\nCMD a\n", "src/Bill/Dockerfile": "FROM x\nCMD a\n" }));
        expect(await main(["shop.acme-store.com"], many)).toBe(0);
        expect(many.text()).toContain("there are several (src/Bill/Dockerfile, src/Shop/Dockerfile). Say which one your website is made from: --dockerfile src/Bill/Dockerfile");
    });
});

describe("a website in another language where the installer changes nothing", () => {
    const steps = async (files: Record<string, string>, ...words: string[]) => {
        const dir = folder(files);
        const it = around(dir);
        expect(await main(["shop.acme-store.com", ...words], it)).toBe(0);
        for (const [name, content] of Object.entries(files)) {
            expect(said(dir, name), name).toBe(content);
        }
        expect(it.calls.at(-1)).toEqual({ url: "/v1/check", body: null, isInstalled: false });
        const text = it.text();
        expect(text).toContain("Your private page says by itself once it is connected. There is no key to set.");
        return text.slice(text.search(/(?:ONE STEP|\d STEPS) LEFT:/));
    };

    it("is told what to start beside it, and which line of its web server to change", async () => {
        const nginx = "server {\n    listen 80;\n    location / {\n        proxy_pass http://127.0.0.1:8000;\n    }\n}\n";
        const text = await steps({ "manage.py": "", "deploy/nginx.conf": nginx });
        expect(text).toContain("3 STEPS LEFT:\n  1. Where your website runs, start this beside it. It listens at port 8080 for this machine alone, and passes every visitor on to your website at port 8000.\n");
        // Whoever could not reach the website past its web server until now cannot do so by this either.
        expect(text).toContain(`       docker run -d --name cantic-maze --restart unless-stopped --network host ${IMAGE} ${NUMBER} 8000 --port 8080 --host 127.0.0.1\n     Without Docker, with Node.js 20 or newer:\n       sudo npm install -g @cantic/maze@${VERSION}\n       printf "[Service]\\nExecStart=$(command -v cantic-maze) ${NUMBER} 8000 --port 8080 --host 127.0.0.1\\nRestart=always\\nDynamicUser=yes\\n\\n[Install]\\nWantedBy=multi-user.target\\n" | sudo tee /etc/systemd/system/cantic-maze.service\n       sudo systemctl enable --now cantic-maze`);
        expect(text).toContain("  2. See that your website answers there, before anybody is sent there:\n       curl -I http://127.0.0.1:8080\n");
        expect(text).toContain("  3. In deploy/nginx.conf, have your web server hand its visitors to that:\n       line 4: proxy_pass http://127.0.0.1:8080;\n               (now: proxy_pass http://127.0.0.1:8000;)\n     and under each of them, so that your website hears the name that it has heard until now:\n       proxy_set_header Host 127.0.0.1:8000;\n     Then: sudo nginx -t && sudo systemctl reload nginx");

        const paths = await steps({ "manage.py": "", "nginx.conf": "server {\n  location /api/ { proxy_pass http://127.0.0.1:9000/v1/; }\n  location /static { proxy_pass http://127.0.0.1:3000/files; }\n  location / {\n    proxy_set_header Host $host;\n    proxy_pass http://127.0.0.1:3000;\n  }\n}\n" });
        expect(paths).toContain("       line 3: location /static { proxy_pass http://127.0.0.1:8080/files; }\n");
        expect(paths).toContain("       line 6: proxy_pass http://127.0.0.1:8080;\n");
        expect(paths).toContain("Lines there that name 127.0.0.1:9000 stay as they are, and what they lead to is not guarded by this.");
        expect(paths).not.toContain("proxy_set_header Host 127");

        const socket = await steps({ "manage.py": "", "nginx.conf": "location / {\n  include proxy_params;\n  proxy_pass http://unix:/run/shop.sock;\n}\n" });
        expect(socket).toContain(`${NUMBER} unix:/run/shop.sock --port 8080 --host 127.0.0.1\\nRestart=always\\nUser=www-data`);
        expect(socket).toContain("       line 3: proxy_pass http://127.0.0.1:8080;\n               (now: proxy_pass http://unix:/run/shop.sock;)\n");
        expect(socket).not.toContain("docker run");

        const caddy = await steps({ "go.mod": "module shop", Caddyfile: "shop.example.com {\n  reverse_proxy localhost:8080\n}\n" });
        // Two cannot listen at one port.
        expect(caddy).toContain(`${NUMBER} 8080 --port 8081 --host 127.0.0.1\n`);
        expect(caddy).toContain("In Caddyfile, have your web server hand its visitors to that:\n       line 2: reverse_proxy 127.0.0.1:8081\n               (now: reverse_proxy localhost:8080)\n     Then: sudo systemctl reload caddy");
        const nobody = await steps({ "requirements.txt": "flask" });
        expect(nobody).toContain("5000 stands for the port that your website listens at: put yours there.");
        expect(nobody).toContain("In nginx it is the line that names your website now:\n       proxy_pass http://127.0.0.1:8080;");
    });

    it("is told what to add to its file of Docker Compose", async () => {
        const own = 'services:\n  web:\n    image: redmine:6\n    ports:\n      - "80:3000"\n  db:\n    image: postgres:17\n';
        expect(await steps({ "docker-compose.yml": own })).toBe(
            `ONE STEP LEFT:\n  1. In docker-compose.yml, add this beside your other services, and take the "ports:" out of "web". It passes every visitor on to your website.\n` +
                `       maze:\n         image: ${IMAGE}\n         command: ${NUMBER} web:3000\n         ports:\n           - "80:8080"\n         restart: unless-stopped`,
        );
        // It is in the networks that the website is in: whoever reaches that one reaches this one.
        const more = await steps({ "docker-compose.yml": 'services:\n  web:\n    image: shop\n    networks: [front, back]\n    ports:\n      - target: 8000\n        published: "80"\n      - 9000:9000\n' });
        expect(more).toContain('command: ' + NUMBER + ' web:8000\n         networks:\n           - front\n           - back\n         ports:\n           - "80:8080"\n         restart');
        const traefik = await steps({ "docker-compose.yml": 'services:\n  web:\n    image: shop\n    labels:\n      - traefik.enable=true\n      - traefik.http.services.shop.loadbalancer.server.port=8000\n' });
        expect(traefik).toContain(`command: ${NUMBER} web:8000\n`);
        expect(traefik).toContain('2. Move the labels of "web" that begin with "traefik." to "maze", and let the port in them be 8080.');
        const behind = 'services:\n  nginx:\n    image: nginx:alpine\n    ports: ["80:80"]\n  app:\n    build: .\n';
        const text = await steps({ "compose.yaml": behind, "nginx/default.conf": "upstream app {\n  server app:8000;\n}\n" });
        expect(text).toContain(`command: ${NUMBER} app:8000\n         restart: unless-stopped\n`);
        expect(text).not.toContain("ports:\n");
        expect(text).toContain('In nginx/default.conf, have your web server hand its visitors to that:\n       line 2: server maze:8080;\n               (now: server app:8000;)\n     Where "nginx" has a "depends_on:", add "- maze" to it.');
    });

    it("is told why its Dockerfile was left alone", async () => {
        const text = await steps({ "go.mod": "module shop", "main.go": 'http.ListenAndServe(":8080", nil)', Dockerfile: 'FROM scratch\nCOPY shop /shop\nEXPOSE 8080\nENTRYPOINT ["/shop"]\n' });
        expect(text).toContain("1. Your Dockerfile was left alone, because it cannot be told whether your website can be given another port to listen at. Have it listen at the port that the setting PORT says, and run this again.\n     Otherwise do this. Start it as a container of its own, in the network of your website's container, and give it the port that that one has for the outside now.");
        expect(text).toContain(`-p 80:8080 ${IMAGE} ${NUMBER} <your website's container>:8080`);
        // Where nothing can stand in front of it as it is, that comes first, and nothing else is said.
        const first = await steps({ "manage.py": "", Dockerfile: "FROM python\nCMD uwsgi --socket :8000 --module shop.wsgi\n" });
        expect(first).toMatch(/^ONE STEP LEFT:\n {2}1\. Your Dockerfile was left alone, because your website speaks uWSGI[^]*Have it speak HTTP: [^\n]*Then run this again\.$/);
    });

    it("is told what to add for Kubernetes: a container beside the website's own", async () => {
        const text = await steps({ "manage.py": "", "k8s/web.yaml": "apiVersion: apps/v1\nkind: Deployment\nspec:\n  template:\n    spec:\n      containers:\n        - name: web\n          image: shop\n          ports:\n            - containerPort: 8000\n" });
        expect(text).toBe(`2 STEPS LEFT:\n  1. In k8s/web.yaml, add this to "containers:", beside your website's own:\n       - name: maze\n         image: ${IMAGE}\n         args: ["${NUMBER}", "localhost:8000", "--port", "8080"]\n         ports:\n           - containerPort: 8080\n  2. In the Service that leads to your website, let "targetPort:" be 8080. From then on every visitor comes by it.`);
    });

    it("is told how to have it on Heroku", async () => {
        // The container is nothing to it.
        const missing = around(folder({ Gemfile: 'gem "rails"', Procfile: "web: puma" }));
        missing.image = 404;
        expect(await main(["shop.acme-store.com"], missing)).toBe(0);
        const text = await steps({ Gemfile: 'gem "rails"', Procfile: "web: bundle exec puma -p $PORT\nworker: sidekiq\n" });
        expect(text).toContain("heroku buildpacks:add --index 1 heroku/nodejs");
        expect(text).toContain(`npm install @cantic/maze@${VERSION}`);
        // It is never fetched from anywhere by a name that anybody could take.
        expect(text).toContain(`web: node_modules/.bin/cantic-maze ${NUMBER} -- bundle exec puma -p $PORT`);
        const later = await steps({ "manage.py": "", Procfile: "web: python manage.py migrate && cd shop/api && DEBUG=0 gunicorn shop.wsgi\n" });
        expect(later).toContain(`web: python manage.py migrate && cd shop/api && DEBUG=0 ../../node_modules/.bin/cantic-maze ${NUMBER} --port PORT:8000 -- gunicorn shop.wsgi`);
        // Once that is done it is known by it, though there is a package.json by then.
        const dir = folder({ "manage.py": "", Procfile: `web: node_modules/.bin/cantic-maze ${NUMBER} -- gunicorn -b :$PORT app\n`, "package.json": '{ "dependencies": { "@cantic/maze": "0.0.1" } }' });
        const it = around(dir);
        expect(await main(["update"], it)).toBe(0);
        expect(it.text()).toContain(`npm install @cantic/maze@${VERSION}`);
        expect(await main(["remove"], it)).toBe(0);
        expect(it.text()).toContain('In the Procfile, take out what stands before the command that starts your website: all from "node_modules/.bin/cantic-maze" to the "--". Then: npm uninstall @cantic/maze');
    });

    it("is known later on where it was set up by hand: what is newer is said, and how it is taken out", async () => {
        const dir = folder({ "manage.py": "", "nginx.conf": "location / {\n  proxy_pass http://127.0.0.1:8000;\n}\n" });
        const it = around(dir);
        await main(["shop.acme-store.com"], it);
        fs.writeFileSync(path.join(dir, "nginx.conf"), "location / {\n  proxy_pass http://127.0.0.1:8080;\n}\n");
        it.text();
        for (const words of [["update"], ["shop.acme-store.com"]]) {
            expect(await main(words, it)).toBe(0);
            const text = it.text();
            expect(text).toContain(`Where you start it, put ${VERSION} in the place of the version that is there, and start it again:`);
            // Its own port is not taken for the website's.
            expect(text).not.toContain(`${NUMBER} 8080`);
        }
        expect(await main(["remove"], it)).toBe(0);
        // Whoever stops it first has a website that nobody can reach.
        expect(it.text()).toMatch(/1\. Have your web server[^\n]* go to your website itself again, as before\.\n {2}2\. Only then stop it where you started it:\n {7}docker rm -f cantic-maze/);
    });

    it("is anything at all where its owner says so", async () => {
        expect(await steps({ "notes.txt": "" }, "--in-front")).toContain(`docker run -d --name cantic-maze`);
        const it = around(folder({ "notes.txt": "" }));
        expect(await main(["shop.acme-store.com"], it)).toBe(1);
        expect(it.text()).toContain(`${RUN} yourwebsite.com --in-front`);
    });

    it("is brought up to date where the number stands by then", async () => {
        const text = `services:\n  maze:\n    image: ghcr.io/vzdr/cantic-maze:0.0.1\n    command: ${NUMBER} web:3000\n  web:\n    image: redmine:6\n`;
        const dir = folder({ "docker-compose.yml": text });
        const it = around(dir);
        expect(await main(["update"], it)).toBe(0);
        expect(said(dir, "docker-compose.yml")).toBe(text.replace("0.0.1", VERSION));
        expect(it.text()).toContain("Brought docker-compose.yml up to date.");
        expect(await main(["remove"], it)).toBe(0);
        expect(it.text()).toContain('In docker-compose.yml, have your visitors go to your website itself again: give it its "ports:" back');
        expect(it.calls).toEqual([]);
        expect(DEFAULT_ENDPOINT).toBe("https://maze.cantic.ai");
    });
});
