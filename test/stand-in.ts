// A Linux server that stands in for a real one in a test: its files lie in a folder, its programs are what /proc says there, and its commands say what they are made to say. The nginx on it is a
// small web server that goes by what its settings said when it was told last to read them, and what systemd starts there really runs. So it can break at any step.

import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo, Socket } from "node:net";
import * as os from "node:os";
import * as path from "node:path";

import { type Standing, standBefore } from "../src/front.js";
import type { Machine, Ran } from "../src/machine.js";
import { placesOf, settingsFrom } from "../src/moved.js";
import { placeFrom } from "../src/place.js";

/** One program there. since is how many seconds ago it was started: less than nothing for one that has read whatever is written during the test. */
export interface Running {
    exe: string;
    words: string[];
    parent?: number;
    uid?: number;
    since?: number;
    unit?: string;
    env?: Record<string, string>;
    /** In which room it runs. One in a container has its own. */
    room?: string;
    cwd?: string;
    /** What SELinux calls it. */
    label?: string;
}

/** So often whatever runs beside a test gets its turn, before nobody waits for it any longer. */
const MOST_TURNS = 5_000;
const aTurn = () => new Promise((resolve) => setTimeout(resolve, 2));

type Says = string | Ran | null | ((words: string[], as?: { env: NodeJS.ProcessEnv; uid: number; gid: number }) => string | Ran | null);

export class StandIn implements Machine {
    readonly root = fs.mkdtempSync(path.join(os.tmpdir(), "maze-server-"));
    isRoot = true;
    /** Every command that was run there. */
    readonly ran: string[] = [];
    /** What commands say, by how they begin. The longest that fits is heard. One that nobody knows is not there. */
    says: Record<string, Says> = {};
    /** What Caddy goes by, and where it was asked. */
    caddy: unknown = null;
    readonly asked: string[] = [];
    /** Which program systemd takes for the one that a service is about: the first of it that ran. */
    readonly mains = new Map<string, number>();
    /** What was started there last, until it is up. */
    coming: Promise<void> = Promise.resolve();
    private next = 100;

    constructor() {
        this.put("/proc/stat", `cpu  1 2 3\nbtime ${Math.floor(Date.now() / 1000) - 100_000}\n`);
        this.link("/proc/self/ns/pid", "pid:[1]");
        this.put("/proc/meminfo", "MemTotal:        2000000 kB\nMemAvailable:     900000 kB\n");
        this.put("/etc/passwd", "root:x:0:0:root:/root:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\n");
        fs.mkdirSync(path.join(this.root, "run/systemd/system"), { recursive: true });
    }

    at(file: string): string {
        return path.join(this.root, file);
    }
    put(file: string, text: string) {
        fs.mkdirSync(path.dirname(this.at(file)), { recursive: true });
        fs.writeFileSync(this.at(file), text);
    }
    /** For whoever waits in a test, where time goes by at once: what was started there gets as long as it takes, however busy this computer is. */
    async turn() {
        await aTurn();
        await this.coming;
    }
    text(file: string): string {
        return fs.readFileSync(this.at(file), "utf8");
    }
    has(file: string): boolean {
        return fs.existsSync(this.at(file));
    }
    link(file: string, to: string) {
        fs.mkdirSync(path.dirname(this.at(file)), { recursive: true });
        fs.rmSync(this.at(file), { force: true });
        fs.symlinkSync(to, this.at(file));
    }

    /** Has a program run there, and gives its number. */
    runs({ exe, words, parent = 1, uid = 0, since = 60, unit = "", env = {}, room = "pid:[1]", cwd = "/", label = "" }: Running, pid = this.next++): number {
        const own = `/proc/${pid}`;
        if (unit !== "" && !this.mains.has(unit)) {
            this.mains.set(unit, pid);
        }
        const started = Math.round((100_000 - since) * 100);
        this.put(`${own}/cmdline`, `${words.join("\0")}\0`);
        this.put(`${own}/stat`, `${pid} (some (odd) name) S ${parent} ${"0 ".repeat(17)}${started} 0 0\n`);
        this.put(`${own}/status`, `Name:\tx\nUid:\t${uid}\t${uid}\t${uid}\t${uid}\nGid:\t${uid}\t${uid}\t${uid}\t${uid}\n`);
        this.put(`${own}/cgroup`, unit === "" ? "0::/user.slice\n" : `0::/system.slice/${unit}\n`);
        this.put(`${own}/environ`, Object.entries(env).map(([name, value]) => `${name}=${value}\0`).join(""));
        this.put(`${own}/attr/current`, label);
        if (exe !== "") {
            // What belongs to the kernel has none.
            this.link(`${own}/exe`, exe);
        }
        this.link(`${own}/ns/pid`, room);
        this.link(`${own}/cwd`, cwd);
        return pid;
    }
    ends(pid: number) {
        fs.rmSync(this.at(`/proc/${pid}`), { recursive: true, force: true });
    }

    run(words: string[], as?: { env: NodeJS.ProcessEnv; uid: number; gid: number }): Ran | null {
        const line = words.join(" ");
        this.ran.push(line);
        const [found] = Object.keys(this.says).filter((begins) => line === begins || line.startsWith(`${begins} `)).sort((one, other) => other.length - one.length);
        const main = /^systemctl show -p MainPID --value (\S+)$/.exec(line)?.[1];
        const says = found !== undefined ? this.says[found] : main !== undefined ? `${this.mains.get(main) ?? 0}\n` : null;
        const said = typeof says === "function" ? says(words, as) : says;
        return typeof said === "string" ? { isFine: true, said } : said;
    }
    askCaddy(at: string): Promise<unknown> {
        this.asked.push(at);
        return Promise.resolve(this.caddy);
    }
    through<T>(does: () => Promise<T>): Promise<T> {
        return does();
    }

    gone() {
        fs.rmSync(this.root, { recursive: true, force: true });
    }
}

const wrong = (said: string): Ran => ({ isFine: false, said });

/** What may break there, and what a website says. */
export interface Breaks {
    /** Its settings are not accepted once the plugin is in them, or once it is out of them again. */
    refuses?: "with" | "without";
    /** Nothing can be said to it, or it says yes and goes on as before. */
    cannotReload?: boolean;
    isDeaf?: boolean;
    /** So many connections it still takes after it was told, every second one of them with a worker that goes by what its files said before. */
    lingers?: number;
    /** What the plugin ends with instead of running, for the first so many times. */
    endsWith?: number[];
    systemdSays?: string;
    /** What the website itself has at an address, beside its pages. to is where it sends somebody, and nth which version of it was asked. */
    itself?: (path: string, headers: http.IncomingHttpHeaders, nth: number) => { status: number; text: string; to?: string } | null;
    /** What the website answers to whoever comes by the plugin, and what nginx makes of that. */
    throughIt?: (path: string) => { status: number; text: string } | null;
    withIt?: (path: string) => { status: number; text: string } | null;
}

/** What the website says to whoever asks. Its first page is another one each time. */
const PAGES: Record<string, () => { status: number; text: string }> = {
    "/": () => ({ status: 200, text: `<html><body><a href="/about">About</a><link href="/style.css"><a href="/log-out">Log out</a>${Math.random()}</body></html>` }),
    "/about": () => ({ status: 200, text: "<html><body>About</body></html>" }),
    "/style.css": () => ({ status: 200, text: "body { }" }),
};

/** Ends a server, with whoever is still connected to it. */
const over = (server: http.Server) => new Promise((resolve) => (server.closeAllConnections(), server.close(resolve)));

const MAIN = "/etc/nginx/nginx.conf";
export const SITE = "/etc/nginx/sites-enabled/shop";

/** A website on such a server, with nginx in front of it. */
export class Website {
    readonly server = new StandIn();
    breaks: Breaks = {};
    /** What nginx goes by just now. */
    private loaded = "";
    /** What a worker of it goes by that has not ended yet, how many connections there are until it has, and what each of them was taken with. */
    private loadedBefore = "";
    private lingering = 0;
    private readonly takenWith = new WeakMap<Socket, string>();
    private worker = 0;
    private readonly master: number;
    /** What systemd is to keep running, and what of it runs. */
    private readonly wanted = new Set<string>();
    private readonly standing = new Map<string, Standing>();
    private site: http.Server;
    private older: http.Server[] = [];
    private readonly nginx: http.Server;
    /** Where the plugin finds a website that answers it otherwise than anybody else. */
    private readonly odd: http.Server;
    /** What the website's file said before anything was done. */
    before = "";
    /** The files that nginx reads. */
    readonly files = [MAIN, SITE];

    private readonly version: (nth: number) => http.Server;
    private versions = 1;

    private constructor(readonly names: string) {
        const says = (res: http.ServerResponse, { status, text, to = "" }: { status: number; text: string; to?: string }) =>
            void res.writeHead(status, { "content-type": text.startsWith("<") ? "text/html" : "text/plain", ...(to === "" ? {} : { location: to }) }).end(text);
        this.version = (nth) => http.createServer((req, res) => says(res, this.breaks.itself?.(req.url ?? "", req.headers, nth) ?? PAGES[req.url ?? ""]?.() ?? { status: 404, text: "no such page" }));
        this.site = this.version(1);
        this.odd = http.createServer((req, res) => says(res, this.breaks.throughIt?.(req.url ?? "") ?? PAGES[req.url ?? ""]?.() ?? { status: 404, text: "no such page" }));
        this.nginx = http.createServer((req, res) => this.hands(req, res));
        this.nginx.on("connection", (socket) => this.takenWith.set(socket, this.lingering > 0 && --this.lingering % 2 === 0 ? this.loadedBefore : this.loaded));
        this.master = this.server.runs({ exe: "/usr/sbin/nginx", words: ["nginx: master process /usr/sbin/nginx -g daemon on; master_process on;"], unit: "nginx.service", env: { PATH: "/usr/bin" } });
    }

    static async open(names = "shop.acme-store.com www.shop.acme-store.com", more: (site: number, door: number) => string = () => ""): Promise<Website> {
        const its = new Website(names);
        await Promise.all([its.site, its.nginx, its.odd].map((server) => new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))));
        const { server } = its;
        server.put(MAIN, "user www-data;\nhttp {\n    include /etc/nginx/sites-enabled/*;\n}\n");
        its.before = `server {\n    listen 127.0.0.1:${its.door};\n    server_name ${names};\n    location / {\n        proxy_pass http://127.0.0.1:${its.port};\n        proxy_set_header Host $host;\n    }\n${more(its.port, its.door)}}\n`;
        server.put(SITE, its.before);
        server.says = {
            "/usr/sbin/nginx -T": () => its.accepts() || its.files.map((file) => `# configuration file ${file}:\n${server.text(file)}`).join("\n"),
            "/usr/sbin/nginx -t": () => its.accepts() || "nginx: configuration file /etc/nginx/nginx.conf test is successful",
            "systemctl reload nginx.service": () => {
                if (its.breaks.cannotReload === true) {
                    return wrong("Job for nginx.service failed.");
                }
                its.reads();
                return "";
            },
            "systemctl daemon-reload": "",
            "systemctl enable": () => (its.breaks.systemdSays === undefined ? "" : wrong(its.breaks.systemdSays)),
            "systemctl restart": ([, , unit]) => (its.starts(unit), ""),
            "systemctl stop": ([, , unit]) => (void its.stops(unit), ""),
            "systemctl disable --now": ([, , , unit]) => (void its.stops(unit), ""),
            "systemctl show -p ExecMainStatus --value": () => String(its.breaks.endsWith?.[0] ?? 0),
            "journalctl -u": "Started it.\nIt fell over.\n",
        };
        its.reads();
        return its;
    }

    get port(): number {
        return (this.site.address() as AddressInfo).port;
    }
    get door(): number {
        return (this.nginx.address() as AddressInfo).port;
    }
    /** Starts a newer version of the website beside the one that runs, at a port of its own, and gives that. */
    async startsNewer(port = 0): Promise<number> {
        this.older.push(this.site);
        this.site = this.version(++this.versions);
        await new Promise<void>((resolve) => this.site.listen(port, "127.0.0.1", resolve));
        return this.port;
    }
    async endsOlder() {
        await Promise.all(this.older.splice(0).map(over));
    }
    async endsAll() {
        await Promise.all([this.endsOlder(), over(this.site)]);
    }
    /** What stands in front of the website at this moment. */
    get plugins(): string[] {
        return [...this.wanted];
    }

    private accepts(): Ran | "" {
        const isWith = this.server.text(SITE).includes("Cantic Maze");
        return this.breaks.refuses === (isWith ? "with" : "without") ? wrong(`nginx: [emerg] unknown directive in ${SITE}:3\nnginx: configuration file ${MAIN} test failed\n`) : "";
    }
    /** Has nginx go by what its files say now, with a worker that has only just begun. */
    reads() {
        if (this.breaks.isDeaf !== true) {
            [this.loadedBefore, this.lingering] = [this.loaded, this.breaks.lingers ?? 0];
            this.loaded = this.files.slice(1).map((file) => this.server.text(file)).join("\n");
        }
        this.server.ends(this.worker);
        this.worker = this.server.runs({ exe: "/usr/sbin/nginx", words: ["nginx: worker process                   "], parent: this.master, uid: 33, since: -3_000 });
    }

    /** Starts the plugin the way its unit says. */
    private starts(unit: string) {
        const isOver = this.stops(unit);
        if (this.breaks.endsWith !== undefined && this.breaks.endsWith.length > 1) {
            // Whatever ended it was put right before the next time.
            this.breaks.endsWith.shift();
        } else if (this.breaks.endsWith !== undefined && this.breaks.endsWith[0] !== 0) {
            return;
        }
        const text = this.server.text(`/etc/systemd/system/${unit}`);
        const words = (/^ExecStart=(.+)$/m.exec(text)?.[1] ?? "").split(" ").map((word) => word.replace(/^"|"$/g, ""));
        const settings = this.server.text(/^EnvironmentFile=(.+)$/m.exec(text)?.[1] ?? "");
        const place = placeFrom(this.breaks.throughIt === undefined ? words[words.indexOf("front") + 2] : `127.0.0.1:${(this.odd.address() as AddressInfo).port}`);
        if (place === null) {
            throw new Error(`the unit has the plugin stand before nothing: ${text}`);
        }
        const set = (name: string): string | undefined => new RegExp(`^${name}=(.+)$`, "m").exec(settings)?.[1];
        const [port, behind = "", said = ""] = [Number(words[words.indexOf("--port") + 1]), set("MAZE_BEHIND"), set("MAZE_SETTINGS")];
        const moves = said === "" || this.breaks.throughIt !== undefined ? undefined : placesOf(settingsFrom(said), { was: place, saw: null, port, behind }, this.server);
        this.wanted.add(unit);
        // As systemd does it: the next one starts once the one before is over.
        this.server.coming = isOver.then(async () => {
            if (this.wanted.has(unit)) {
                const one = standBefore({ place, moves, port, host: "127.0.0.1", maze: null, here: set("MAZE_HERE"), behind, say: () => undefined });
                this.standing.set(unit, one);
                for (let nth = 0; nth < MOST_TURNS && one.address() === null && this.standing.get(unit) === one; nth++) {
                    await aTurn();
                }
            }
        });
    }
    private async stops(unit: string): Promise<void> {
        const one = this.standing.get(unit);
        this.wanted.delete(unit);
        this.standing.delete(unit);
        await one?.close();
    }

    /** What nginx does with somebody who comes: they go by the plugin where that is in its settings, and to the website itself where nobody answers there. */
    private hands(req: http.IncomingMessage, res: http.ServerResponse) {
        const loaded = this.takenWith.get(req.socket) ?? this.loaded;
        const block = loaded.split(/^server \{/m).find((one) => /server_name ([^;]+);/.exec(one)?.[1].split(" ").includes(req.headers.host ?? "") === true) ?? "";
        const ours = Number(/proxy_pass http:\/\/cantic_maze_(\d+);/.exec(block)?.[1] ?? 0);
        const own = ours === 0 ? undefined : this.breaks.withIt?.(req.url ?? "");
        if (own !== undefined && own !== null) {
            res.writeHead(own.status, { "content-type": "text/plain" }).end(own.text);
            return;
        }
        const to = (port: number, otherwise: () => void) => {
            const up = http.request({ host: "127.0.0.1", port, method: req.method, path: req.url, headers: req.headers, agent: false }, (its) => {
                res.writeHead(its.statusCode ?? 0, its.headers);
                its.pipe(res);
            });
            up.on("error", otherwise);
            up.end();
        };
        /** Where the settings say that the website listens: by itself, or as the spare of the plugin. */
        const its = ours === 0 ? /proxy_pass http:\/\/127\.0\.0\.1:(\d+);/.exec(block) : new RegExp(`upstream cantic_maze_${ours} \\{[^}]*:(\\d+) max_fails=0 backup;`).exec(loaded);
        const straight = () => to(Number(its?.[1] ?? this.port), () => res.writeHead(502).end("Bad Gateway"));
        if (ours === 0) {
            straight();
        } else {
            to(ours, straight);
        }
    }

    async close() {
        await Promise.all([...this.standing.values()].map((one) => one.close()));
        await Promise.all([this.site, ...this.older, this.nginx, this.odd].map(over));
        this.server.gone();
    }
}
