// What runs on a Linux server, and what the web servers there say of themselves (machine.ts). The server is one that stands in for a real one (stand-in.ts): each web server is asked through its own
// program, and what it answers is written down here. On real servers all of this is tried before each release.

import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { NotInOrder, nameOf, type Ran, textOn, thisMachine, type WebServer, webServersOn } from "../src/machine.js";
import { type Handing, isNot } from "../src/webserver.js";
import { StandIn } from "./stand-in.js";

const closes: (() => unknown)[] = [];
afterEach(async () => void (await Promise.all(closes.splice(0).map((close) => close()))));
function server(): StandIn {
    const on = new StandIn();
    closes.push(() => on.gone());
    return on;
}
/** The one web server that runs there. */
function only(on: StandIn): WebServer {
    const { servers } = webServersOn(on);
    expect(servers).toHaveLength(1);
    return servers[0];
}
function handing(by: WebServer, host = "shop.com"): Handing {
    const found = by.find(host, 0);
    if (isNot(found)) {
        throw new Error(`it is turned down: ${found.whyNot}`);
    }
    return found;
}
const wrong = (said: string): Ran => ({ isFine: false, said });
/** What somebody would have to do whose web server has not read what its files say. */
const unread = (name: string, file: string, how: string): string =>
    `${name} has not read ${file} since it was changed. Have it do so first, and see that all of your websites are fine:\n  sudo ${how}\nThen run this again.`;
/** Before whatever is written in a test, and after all of it. */
const [EARLIER, LATER] = [60, -3_000];

const [MAIN, SITE] = ["/etc/nginx/nginx.conf", "/etc/nginx/conf.d/shop.conf"];
const NGINX_SITE = "server {\n    listen 80;\n    server_name shop.com;\n    location / {\n        proxy_pass http://127.0.0.1:3000;\n    }\n}\n";
/** An nginx there, and when the worker began that looks after its visitors. */
function nginx(on: StandIn, { words = " -g daemon on; master_process on;", since = LATER, unit = "nginx.service", exe = "/usr/sbin/nginx", uid = 33, label = "" } = {}): number {
    on.put(MAIN, "http {\n    include conf.d/*.conf;\n}\n");
    on.put(SITE, NGINX_SITE);
    const master = on.runs({ exe, words: [`nginx: master process /usr/sbin/nginx${words}`], unit, env: { PATH: "/usr/bin", LANG: "C" }, since: 5_000, label });
    on.runs({ exe, words: ["nginx: worker process                 "], parent: master, uid, since });
    on.says["/usr/sbin/nginx"] = (said) => (said.at(-1) === "-T" ? [MAIN, SITE].map((file) => `# configuration file ${file}:\n${on.text(file)}`).join("\n") : "");
    return master;
}

describe("which web servers there are", () => {
    it("none, where none runs", () => {
        const on = server();
        on.runs({ exe: "/usr/bin/node", words: ["node", "app.js"] });
        on.runs({ exe: "/usr/bin/caddy", words: ["caddy", "file-server"] });
        // What belongs to the kernel has no words at all.
        on.runs({ exe: "", words: [] });
        expect(webServersOn(on)).toEqual({ servers: [], isInContainer: false });
    });

    it("the one that is asked first in front, and each of them once", () => {
        const on = server();
        const apache = on.runs({ exe: "/usr/sbin/apache2", words: ["/usr/sbin/apache2", "-k", "start"] });
        on.runs({ exe: "/usr/sbin/apache2", words: ["/usr/sbin/apache2", "-k", "start"], parent: apache, uid: 33 });
        on.runs({ exe: "/usr/bin/caddy", words: ["/usr/bin/caddy", "run", "--config", "/etc/caddy/Caddyfile"] });
        nginx(on);
        expect(webServersOn(on).servers.map(({ name }) => name)).toEqual(["nginx", "Caddy", "Apache"]);
    });

    it.each([["nginx: master process nginx -g daemon off;", true], ["/usr/sbin/apache2", true], ["httpd", true], ["/usr/bin/caddy", true], ["traefik", true], ["node", false], ["/usr/bin/caddyshack", false]])("one in a container is not one of the machine: %s", (word, isInContainer) => {
        const on = server();
        on.runs({ exe: "/usr/sbin/nginx", words: [word, "run"], room: "pid:[4026532201]" });
        expect(webServersOn(on)).toEqual({ servers: [], isInContainer });
    });
});

describe("nginx", () => {
    it("is asked through its own program, as it runs", () => {
        const on = server();
        // It was brought up to date while it runs.
        nginx(on, { words: " -c /srv/nginx.conf -p /srv/", exe: "/usr/sbin/nginx (deleted)", unit: "" });
        const asked: [string[], unknown][] = [];
        const says = on.says["/usr/sbin/nginx"] as (words: string[]) => string;
        on.says["/usr/sbin/nginx"] = (words, as) => (asked.push([words, as]), says(words));
        const its = only(on);
        expect(handing(its).place).toBe("http://127.0.0.1:3000");
        expect([its.whatIsWrong(), its.reload(), its.worksAs]).toEqual(["", "", "www-data"]);
        const own = ["/usr/sbin/nginx", "-c", "/srv/nginx.conf", "-p", "/srv/"];
        const as = { env: { PATH: "/usr/bin", LANG: "C" }, uid: 0, gid: 0 };
        expect(asked).toEqual([[[...own, "-T"], as], [[...own, "-t"], as], [[...own, "-s", "reload"], as]]);
    });

    it("is read without what was put into its files before", () => {
        const on = server();
        nginx(on);
        const first = handing(only(on));
        for (const [file, text] of first.withMaze(20_001, "shop.com")) {
            on.put(file, text);
        }
        expect(on.text(SITE)).not.toBe(NGINX_SITE);
        const again = handing(only(on));
        expect([again.place, [...again.withMaze(20_001, "shop.com")]]).toEqual([first.place, [...first.withMaze(20_001, "shop.com")]]);
    });

    it("has to have read its files as they are", async () => {
        const [on, other, third] = [server(), server(), server()];
        nginx(on);
        expect(await only(on).whyNotRead()).toBe("");
        nginx(other, { since: EARLIER });
        expect(await only(other).whyNotRead()).toBe(unread("nginx", MAIN, "systemctl reload nginx"));
        nginx(third, { since: EARLIER, unit: "" });
        expect(await only(third).whyNotRead()).toBe(unread("nginx", MAIN, "nginx -s reload"));
    });

    it("goes by the oldest of its workers, but for those that only see their last visitors off", async () => {
        const on = server();
        const master = nginx(on);
        const worker = (title: string) => on.runs({ exe: "/usr/sbin/nginx", words: [title], parent: master, uid: 33, since: EARLIER });
        worker("nginx: worker process is shutting down");
        worker("nginx: cache manager process");
        expect(await only(on).whyNotRead()).toBe("");
        // One that fell over was made anew since: the others have read no more than before.
        worker("nginx: worker process");
        expect(await only(on).whyNotRead()).toBe(unread("nginx", MAIN, "systemctl reload nginx"));
    });

    it("is left alone where it does not accept its own settings", async () => {
        const on = server();
        nginx(on);
        on.says["/usr/sbin/nginx"] = wrong("a\nb\nc\nnginx: [emerg] unknown directive in /etc/nginx/nginx.conf:7\nnginx: configuration file test failed\n");
        const why = "nginx does not accept its own settings as they are now, so they were left alone:\n  b\n  c\n  nginx: [emerg] unknown directive in /etc/nginx/nginx.conf:7\n  nginx: configuration file test failed";
        expect(() => only(on).find("shop.com", 0)).toThrow(new NotInOrder(why));
        await expect(only(on).whyNotRead()).rejects.toThrow(new NotInOrder(why));
        expect(only(on).whatIsWrong()).toContain("unknown directive");
        on.says["/usr/sbin/nginx"] = wrong("");
        expect([only(on).whatIsWrong(), only(on).reload()]).toEqual(["it said nothing of why", "it said nothing of why"]);
    });

    it("is told by systemd where that runs it, and by itself otherwise", () => {
        const on = server();
        nginx(on);
        on.says["systemctl reload nginx.service"] = "";
        expect([only(on).reload(), on.ran.at(-1)]).toEqual(["", "systemctl reload nginx.service"]);
        on.says["systemctl reload nginx.service"] = wrong("Job for nginx.service failed.\n");
        expect(only(on).reload()).toBe("Job for nginx.service failed.");
        delete on.says["systemctl reload nginx.service"];
        expect([only(on).reload(), on.ran.at(-1)]).toEqual(["", "/usr/sbin/nginx -s reload"]);
    });

    it.each([["0::/system.slice/nginx.service", "nginx.service"], ["12:pids:/x\n1:name=systemd:/system.slice/nginx.service\n", "nginx.service"], ["0::/system.slice/system-nginx.slice/nginx@shop.service", "nginx@shop.service"], ["0::/user.slice/user-0.slice/session-1.scope", ""]])("its unit is known by %j", (group, unit) => {
        const on = server();
        const master = nginx(on);
        on.put(`/proc/${master}/cgroup`, group);
        // Which program that service is about systemd says itself.
        on.mains.set(unit, master);
        only(on).reload();
        expect(on.ran.filter((line) => line.startsWith("systemctl reload"))).toEqual(unit === "" ? [] : [`systemctl reload ${unit}`]);
    });

    it("is told by itself where something else runs it, that systemd runs in its turn", async () => {
        const on = server();
        const above = on.runs({ exe: "/usr/bin/python3", words: ["/usr/bin/python3", "/usr/bin/supervisord"], unit: "supervisor.service" });
        nginx(on, { unit: "supervisor.service", since: EARLIER });
        expect(on.mains.get("supervisor.service")).toBe(above);
        expect(await only(on).whyNotRead()).toBe(unread("nginx", MAIN, "nginx -s reload"));
        only(on).reload();
        expect(on.ran.filter((line) => /reload/.test(line))).toEqual(["/usr/sbin/nginx -s reload"]);
    });

    it("notices what was put into a folder that it reads whatever lies in from, and nothing of what lies beside a file", async () => {
        const on = server();
        const [LETSENCRYPT, moment] = ["/etc/letsencrypt/options-ssl-nginx.conf", () => new Promise((resolve) => setTimeout(resolve, 40))];
        const master = nginx(on);
        on.put(SITE, `include ${LETSENCRYPT};\n${NGINX_SITE}`);
        on.put(LETSENCRYPT, "ssl_protocols TLSv1.2 TLSv1.3;\n");
        on.says["/usr/sbin/nginx"] = () => [MAIN, SITE, LETSENCRYPT].map((file) => `# configuration file ${file}:\n${on.text(file)}`).join("\n");
        await moment();
        // One of its workers has read whatever was there until now.
        const began = Number(/btime (\d+)/.exec(on.text("/proc/stat"))?.[1]) + 100_000 + 2 - Date.now() / 1000;
        on.runs({ exe: "/usr/sbin/nginx", words: ["nginx: worker process"], parent: master, uid: 33, since: began });
        await moment();
        // Certbot does so twice a day.
        on.put("/etc/letsencrypt/.certbot.lock", "");
        expect(await only(on).whyNotRead()).toBe("");
        on.put("/etc/nginx/conf.d/new.conf", "");
        expect(await only(on).whyNotRead()).toBe(unread("nginx", "/etc/nginx/conf.d", "systemctl reload nginx"));
    });

    it("may have files in letters that are not known here", () => {
        const on = server();
        nginx(on);
        const text = NGINX_SITE.replace("server {", "server { # La tienda de Bego\xf1a, abierta todo el a\xf1o");
        fs.writeFileSync(on.at(SITE), Buffer.from(text, "latin1"));
        on.says["/usr/sbin/nginx"] = () => `# configuration file ${MAIN}:\n# configuration file ${SITE}:\n`;
        expect(textOn(on, SITE)).toBe(text);
        expect(handing(only(on)).withMaze(20_001, "shop.com").get(SITE)).toContain("Bego\xf1a, abierta todo el a\xf1o\n");
    });

    it("may be kept from other programs by SELinux", () => {
        const on = server();
        nginx(on, { label: "system_u:system_r:httpd_t:s0" });
        const says = (mode: string, may: string) => Object.assign(on.says, { getenforce: `${mode}\n`, "getsebool httpd_can_network_connect": `httpd_can_network_connect --> ${may}\n` });
        says("Enforcing", "off");
        expect(only(on).whyNoWay()).toBe("SELinux does not let your web server reach other programs on this machine. Allow it, and run this again:\n  sudo setsebool -P httpd_can_network_connect 1");
        says("Enforcing", "on");
        expect(only(on).whyNoWay()).toBe("");
        says("Permissive", "off");
        expect(only(on).whyNoWay()).toBe("");
        const free = server();
        nginx(free);
        Object.assign(free.says, on.says, { getenforce: "Enforcing\n" });
        expect(only(free).whyNoWay()).toBe("");
        // It looks for no sign: what it is told to do is to turn to the website once the plugin does not answer.
        expect([only(on).signLabel, only(free).signLabel]).toEqual(["", ""]);
    });

    it("works as whom its workers do", () => {
        const [on, other] = [server(), server()];
        nginx(on, { uid: 0 });
        nginx(other, { uid: 4_711 });
        expect([only(on).worksAs, only(other).worksAs]).toEqual(["root", "root"]);
    });
});

describe("Caddy", () => {
    const FILE = "/etc/caddy/Caddyfile";
    const settings = (...hosts: string[]) => ({ apps: { http: { servers: { srv0: { listen: [":443"], routes: [{ match: [{ host: hosts }], terminal: true }] } } } } });
    function caddy(on: StandIn, { words = ["/usr/bin/caddy", "run", "--environ", "--config", FILE], unit = "caddy.service", cwd = "/", adapted = settings("shop.com", "www.shop.com") as object, label = "" } = {}) {
        on.put(FILE, "shop.com, www.shop.com {\n\treverse_proxy 127.0.0.1:3000\n}\n");
        on.runs({ exe: "/usr/bin/caddy", words, uid: 998, unit, cwd, label, env: { XDG_DATA_HOME: "/var/lib/caddy" } });
        on.says["/usr/bin/caddy adapt"] = `${JSON.stringify(adapted)}\n`;
        on.caddy = adapted;
    }

    it("is asked what it goes by", async () => {
        const on = server();
        caddy(on);
        // It puts the names of a website in another order each time that it reads them.
        on.caddy = settings("www.shop.com", "shop.com");
        expect([await only(on).whyNotRead(), on.asked, on.ran]).toEqual(["", ["localhost:2019"], [`/usr/bin/caddy adapt --config ${FILE} --adapter caddyfile`]]);
        expect(handing(only(on)).place).toBe("http://127.0.0.1:3000");
    });

    it("sees the plugin's sign only by its label where SELinux holds it", () => {
        // One from Red Hat's own packages is held like any web server. One that somebody fetched runs as whatever else they start.
        for (const [label, wanted] of [["system_u:system_r:httpd_t:s0", "httpd_var_run_t"], ["system_u:system_r:unconfined_service_t:s0", ""], ["", ""], ["caddy (unconfined)", ""]]) {
            const on = server();
            caddy(on, { label });
            expect(only(on).signLabel, label).toBe(wanted);
        }
    });

    it("has to have read its file as it is", async () => {
        const [on, other] = [server(), server()];
        caddy(on);
        on.caddy = settings("shop.com");
        const service = (file: string): string => `{ path=/usr/bin/caddy ; argv[]=/usr/bin/caddy reload --config ${file} --force ; ignore_errors=no ; pid=0 }\n`;
        on.says["systemctl show -p ExecReload --value caddy.service"] = service(FILE);
        expect(await only(on).whyNotRead()).toBe(unread("Caddy", FILE, "systemctl reload caddy"));
        // Its service may have it read another file than the one that it was started with. All of its websites would be gone then.
        on.says["systemctl show -p ExecReload --value caddy.service"] = service("/srv/Caddyfile");
        expect(await only(on).whyNotRead()).toBe(unread("Caddy", FILE, `caddy reload --config ${FILE}`));
        // One that says nothing there may go by whatever it likes.
        caddy(other, { unit: "" });
        other.caddy = null;
        expect(await only(other).whyNotRead()).toBe(unread("Caddy", FILE, `caddy reload --config ${FILE}`));
    });

    it("is asked where it answers its owner, and may have a word of warning beside its settings", async () => {
        const on = server();
        caddy(on, { adapted: { admin: { listen: "unix//run/caddy-admin.sock" }, ...settings("shop.com") } });
        on.says["/usr/bin/caddy adapt"] = `${on.says["/usr/bin/caddy adapt"] as string}{"level":"warn","msg":"Caddyfile input is not formatted"}\n`;
        expect([await only(on).whyNotRead(), on.asked]).toEqual(["", ["unix//run/caddy-admin.sock"]]);
    });

    it("is left alone where it cannot be told, or does not accept its own settings", async () => {
        const [on, other] = [server(), server()];
        caddy(on, { adapted: { admin: { disabled: true } } });
        await expect(only(on).whyNotRead()).rejects.toThrow(new NotInOrder("Caddy can only read its settings anew by being started again (admin off), and every visitor would notice that. So they were left alone."));
        caddy(other);
        other.says["/usr/bin/caddy adapt"] = wrong("Error: adapting config using caddyfile: Caddyfile:3: unrecognized directive\n");
        await expect(only(other).whyNotRead()).rejects.toThrow(new NotInOrder("Caddy does not accept its own settings as they are now, so they were left alone:\n  Error: adapting config using caddyfile: Caddyfile:3: unrecognized directive"));
        expect(other.asked).toEqual([]);
    });

    it("is told by its own program, with the file that it runs with, whoever runs it", () => {
        for (const unit of ["caddy.service", ""]) {
            const on = server();
            caddy(on, { unit });
            Object.assign(on.says, { "/usr/bin/caddy validate": "Valid configuration", "/usr/bin/caddy reload": "", "systemctl reload": "" });
            expect([only(on).whatIsWrong(), only(on).reload(), on.ran.at(-1)]).toEqual(["", "", `/usr/bin/caddy reload --config ${FILE} --adapter caddyfile`]);
            expect([only(on).whyNoWay(), on.ran.filter((line) => line.startsWith("systemctl"))]).toEqual(["", []]);
        }
    });

    it("is asked with the settings that it has taken from a file since it was started, as each version of it does", () => {
        const text = `# The shop\nPORT=3000 # where it listens\nPORT=3001\nexport NAME="Bego's shop"\nXDG_DATA_HOME=/srv/caddy\nWORD='a word'\nCUT="a # b"\n\nnothing\n`;
        const its = { PORT: "3001", NAME: "Bego's shop", CUT: "a" };
        const older = { ...its, XDG_DATA_HOME: "/srv/caddy", WORD: "'a word'" };
        // Since 2.7 a file does not go before what is there already, and it may be one of several.
        const newer = { ...its, XDG_DATA_HOME: "/var/lib/caddy", WORD: "a word", MORE: "1" };
        for (const [version, wanted] of [["2.6.2", older], ["v2.6.4 h1:2hwYqiRwk1tf3VruhMpLcYTg+11fCdr8S3jhNAdnPy8=", older], ["v2.7.0", newer], ["v2.11.9 h1:x=", newer], ["(devel)", newer]] as const) {
            const on = server();
            caddy(on, { words: ["/usr/bin/caddy", "run", "--config", FILE, "--envfile", "shop.env", ...(wanted === newer ? ["--envfile", "/srv/more.env"] : [])], cwd: "/srv" });
            on.put("/srv/shop.env", text);
            on.put("/srv/more.env", "PORT=4000\nMORE=1\n");
            on.says["/usr/bin/caddy version"] = `${version}\n`;
            const envs: NodeJS.ProcessEnv[] = [];
            on.says["/usr/bin/caddy validate"] = (_words, as) => (envs.push(as?.env ?? {}), "Valid configuration");
            expect([only(on).whatIsWrong(), envs], version).toEqual(["", [wanted]]);
        }
    });

    it("has to know what is put into its settings, and is left alone where it is too old for that", () => {
        const TOO_OLD = { whyNot: "Caddy is older than 2.6 here. Bring it up to date, and run this again" };
        for (const [version, isFine] of [["v2.4.6 h1:x=", false], ["2.5.2", false], ["v2.6.0 h1:x=", true], ["2.6.2", true], ["v2.10.0", true], ["v3.0.0", true], ["(devel)", true]] as const) {
            const on = server();
            caddy(on);
            on.put(FILE, "shop.com {\n\treverse_proxy 127.0.0.1:3000\n}\n");
            on.says["/usr/bin/caddy version"] = `${version}\n`;
            const found = only(on).find("shop.com", 0);
            expect(isFine ? "place" in found : found, version).toEqual(isFine ? true : TOO_OLD);
        }
    });

    it.each([
        ["the folder that it was started in", ["caddy", "run"], "/srv/shop", "/srv/shop/Caddyfile"],
        ["a short name", ["caddy", "run", "-c", "conf/Caddyfile"], "/srv/shop", "/srv/shop/conf/Caddyfile"],
        ["one word", ["caddy", "run", "--config=/srv/other/Caddyfile"], "/", "/srv/other/Caddyfile"],
    ])("its file is known by %s", async (_what, words, cwd, file) => {
        const on = server();
        caddy(on, { words, cwd });
        on.put(file, "shop.com {\n\timport ../sites/*.caddy\n\treverse_proxy 127.0.0.1:4000\n}\n");
        expect(handing(only(on)).place).toBe("http://127.0.0.1:4000");
        await only(on).whyNotRead();
        expect(on.ran).toEqual(["/usr/bin/caddy version", `/usr/bin/caddy adapt --config ${file} --adapter caddyfile`]);
    });

    it("reads what its file takes in, by whatever pattern", () => {
        const on = server();
        caddy(on);
        on.put(FILE, "import sites/*.caddy\nimport more/shop?.conf\n");
        on.put("/etc/caddy/sites/one.caddy", "one.com {\n\treverse_proxy 127.0.0.1:3001\n}\n");
        on.put("/etc/caddy/sites/two.caddy", "two.com {\n\treverse_proxy 127.0.0.1:3002\n}\n");
        on.put("/etc/caddy/sites/old.caddy.bak", "old.com {\n\treverse_proxy 127.0.0.1:3003\n}\n");
        on.put("/etc/caddy/more/shop1.conf", "three.com {\n\treverse_proxy 127.0.0.1:3004\n}\n");
        on.put("/etc/caddy/more/shop12.conf", "four.com {\n\treverse_proxy 127.0.0.1:3005\n}\n");
        const its = only(on);
        expect(["one.com", "two.com", "three.com"].map((host) => handing(its, host).place)).toEqual([3001, 3002, 3004].map((port) => `http://127.0.0.1:${port}`));
        for (const host of ["old.com", "four.com"]) {
            expect(its.find(host, 0), host).toMatchObject({ isUnknown: true });
        }
    });

    it.each([["what it was told last", ["caddy", "run", "--resume"]], ["settings of another kind", ["caddy", "run", "--config", "/etc/caddy/caddy.json"]], ["another way to write them", ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter=yaml"]], ["a file that is not there", ["caddy", "run", "--config", "/nowhere/Caddyfile"]]])("is turned down where it goes by %s", (_what, words) => {
        const on = server();
        caddy(on, { words });
        expect(only(on).find("shop.com", 0)).toEqual({ whyNot: "Caddy was not started with a Caddyfile here, and goes by settings of another kind" });
    });
});

describe("Apache", () => {
    const [CONF, SHOP, NUMBER] = ["/etc/apache2/apache2.conf", "/etc/apache2/sites-enabled/shop.conf", "/run/apache2/apache2.pid"];
    const VHOST = "<VirtualHost *:80>\n    ServerName shop.com\n    ProxyPass / http://127.0.0.1:3000/\n</VirtualHost>\n";
    const PARTS = ["slotmem_shm", "proxy_balancer", "lbmethod_byrequests"];
    /** An Apache there, with a worker, and the file in which it writes its number down whenever it has read its settings. */
    function apache(on: StandIn, { words = ["/usr/sbin/apache2", "-k", "start"], since = LATER, unit = "apache2.service", exe = "/usr/sbin/apache2" } = {}): number {
        on.put(CONF, 'ServerRoot "/etc/apache2"\nLoadModule proxy_module /usr/lib/apache2/modules/mod_proxy.so\nIncludeOptional sites-enabled/*.conf\n');
        on.put(SHOP, VHOST);
        PARTS.forEach((name) => on.put(`/usr/lib/apache2/modules/mod_${name}.so`, ""));
        const pid = on.runs({ exe, words, unit, since: 5_000 });
        on.runs({ exe, words, parent: pid, uid: 33, since });
        const line = (): number => on.text(SHOP).split("\n").findIndex((one) => one.startsWith("<VirtualHost")) + 1;
        on.says[exe] = (said) =>
            said.includes("-S") ? `VirtualHost configuration:\n*:80                   shop.com (${SHOP}:${line()})\nServerRoot: "/etc/apache2"\nPidFile: "${NUMBER}"\n`
            : said.includes("DUMP_INCLUDES") ? `Included configuration files:\n  (*) ${CONF}\n    (3) ${SHOP}\n`
            : said.includes("-M") ? "Loaded Modules:\n core_module (static)\n proxy_module (shared)\n proxy_http_module (shared)\n"
            : "";
        return pid;
    }
    const wroteAt = (on: StandIn, pid: number, at = Date.now()) => {
        on.put(NUMBER, `${pid}\n`);
        fs.utimesSync(on.at(NUMBER), at / 1000, at / 1000);
    };

    it("goes by another name where there are several kinds of it", () => {
        for (const name of ["apache2", "httpd", "httpd-prefork", "httpd.worker"]) {
            const on = server();
            apache(on, { exe: `/usr/sbin/${name}`, words: [`/usr/sbin/${name}`] });
            expect(only(on).name, name).toBe("Apache");
        }
    });

    it("is asked through its own program, with the words that it goes by", () => {
        const on = server();
        const words = ["/usr/sbin/httpd", "-DFOREGROUND", "-DSSL", "-D", "SHOP", "-f", CONF, "-d", "/etc/apache2"];
        apache(on, { words, exe: "/usr/sbin/httpd", unit: "" });
        const its = only(on);
        expect(handing(its).place).toBe("http://127.0.0.1:3000");
        expect([its.whatIsWrong(), its.reload(), its.worksAs]).toEqual(["", "", "www-data"]);
        const own = `/usr/sbin/httpd -DSSL -D SHOP -f ${CONF} -d /etc/apache2`;
        expect([...new Set(on.ran)].sort()).toEqual([`${own} -M`, `${own} -S`, `${own} -k graceful`, `${own} -t`, `${own} -t -D DUMP_INCLUDES`].sort());
    });

    it("has read its files when it has last written its number down", async () => {
        const on = server();
        // A worker of before is still there: somebody has a wire open, or waits for something long.
        const pid = apache(on, { since: EARLIER });
        wroteAt(on, pid);
        expect(await only(on).whyNotRead()).toBe("");
        // And one that was made anew since tells nothing of it.
        const other = server();
        const its = apache(other, { since: LATER });
        wroteAt(other, its, Date.now() - 60_000);
        expect(await only(other).whyNotRead()).toBe(unread("Apache", CONF, "systemctl reload apache2"));
    });

    it("goes by its workers where no such file is its own", async () => {
        for (const [since, more] of [[EARLIER, unread("Apache", CONF, "/usr/sbin/apache2 -k graceful")], [LATER, ""]] as const) {
            const on = server();
            const pid = apache(on, { since, unit: "" });
            expect(await only(on).whyNotRead(), "none is there").toBe(more);
            wroteAt(on, pid + 1);
            expect(await only(on).whyNotRead(), "one of another").toBe(more);
        }
    });

    it("notices a file that was put in or taken out", async () => {
        const on = server();
        const pid = apache(on);
        on.put("/etc/apache2/sites-enabled/old.conf", "");
        const moment = () => new Promise((resolve) => setTimeout(resolve, 40));
        await moment();
        // So much later than a file it may have been read, and still count.
        wroteAt(on, pid, Date.now() - 2_000);
        expect(await only(on).whyNotRead()).toBe("");
        await moment();
        fs.rmSync(on.at("/etc/apache2/sites-enabled/old.conf"));
        expect(await only(on).whyNotRead()).toBe(unread("Apache", "/etc/apache2/sites-enabled", "systemctl reload apache2"));
    });

    it("loads what it needs for that, also where only what is ours had it loaded", () => {
        const on = server();
        apache(on);
        const says = on.says["/usr/sbin/apache2"] as (words: string[]) => string;
        const put = (): string => {
            const [[file, text]] = handing(only(on)).withMaze(20_001, "shop.com");
            expect(file).toBe(SHOP);
            return text;
        };
        const first = put();
        expect([...first.matchAll(/LoadModule (\w+) (\S+)/g)].map(([, name, file]) => `${name} ${file}`)).toEqual(PARTS.map((name) => `${name}_module /usr/lib/apache2/modules/mod_${name}.so`));
        on.put(SHOP, first);
        on.says["/usr/sbin/apache2"] = (words) => (words.includes("-M") ? `${says(words)}${PARTS.map((name) => ` ${name}_module (shared)\n`).join("")}` : says(words));
        // The lines that Apache speaks of are those with ours among them.
        expect([put(), only(on).whatIsWrong()]).toEqual([first, ""]);
        // Loaded by its owner they stay whatever becomes of ours, and nothing is said twice.
        on.put(CONF, `${on.text(CONF)}${PARTS.map((name) => `LoadModule ${name}_module /usr/lib/apache2/modules/mod_${name}.so\n`).join("")}`);
        expect(put()).not.toContain("LoadModule");
    });

    it("needs none loaded that is built into it, and says so where one is not to be had", () => {
        const on = server();
        apache(on);
        const says = on.says["/usr/sbin/apache2"] as (words: string[]) => string;
        fs.rmSync(on.at("/usr/lib/apache2/modules/mod_slotmem_shm.so"));
        expect(only(on).find("shop.com", 0)).toMatchObject({ whyNot: expect.stringContaining("this Apache lacks a part") });
        on.says["/usr/sbin/apache2"] = (words) => (words.includes("-M") ? `${says(words)} slotmem_shm_module (static)\n` : says(words));
        const [[, text]] = handing(only(on)).withMaze(20_001, "shop.com");
        expect([...text.matchAll(/LoadModule (\w+)/g)].map(([, name]) => name)).toEqual(["proxy_balancer_module", "lbmethod_byrequests_module"]);
    });

    it("is not in order while nothing is there that could share visitors out, although it says nothing of it", () => {
        const on = server();
        apache(on);
        expect(only(on).whatIsWrong()).toBe("");
        on.put(SHOP, handing(only(on)).withMaze(20_001, "shop.com").get(SHOP) ?? "");
        expect(only(on).whatIsWrong()).toBe("It would not load mod_slotmem_shm.so, mod_proxy_balancer.so, mod_lbmethod_byrequests.so");
        on.says["/usr/sbin/apache2"] = wrong("AH00526: Syntax error on line 3");
        expect(only(on).whatIsWrong()).toBe("AH00526: Syntax error on line 3");
        expect(() => only(on).find("shop.com", 0)).toThrow(new NotInOrder("Apache does not accept its own settings as they are now, so they were left alone:\n  AH00526: Syntax error on line 3"));
    });
});

describe("the machine that this runs on", () => {
    const its = thisMachine();
    const node = (script: string, as?: { env: NodeJS.ProcessEnv; uid: number; gid: number }) => its.run([process.execPath, "-e", script], as);

    it("runs a program, and says whether it was content", () => {
        expect(node('process.stdout.write("one ");process.stderr.write("two")')).toEqual({ isFine: true, said: "one two" });
        expect(node('console.log("no");process.exit(3)')).toEqual({ isFine: false, said: "no\n" });
        expect(its.run(["/nowhere/at/all"])).toBeNull();
        // One that waits for something to be typed is told that there is nothing.
        expect(node('process.stdin.on("end",()=>console.log("over")).resume()')).toEqual({ isFine: true, said: "over\n" });
        const [uid, gid] = [process.getuid?.() ?? 0, process.getgid?.() ?? 0];
        expect(node("process.stdout.write(`${process.env.SHOP} ${process.env.HOME}`)", { env: { SHOP: "ours" }, uid, gid })).toEqual({ isFine: true, said: "ours undefined" });
    });

    it("asks Caddy at a port or at a file", async () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "maze-caddy-"));
        let says = '{"apps":{}}';
        const caddy = [0, 1].map(() => http.createServer((req, res) => res.writeHead(200).end(req.url === "/config/" ? `${says}\n` : "{}")));
        const file = path.join(folder, "admin.sock");
        await Promise.all([new Promise<void>((resolve) => caddy[0].listen(0, "127.0.0.1", resolve)), new Promise<void>((resolve) => caddy[1].listen(file, resolve))]);
        closes.push(() => fs.rmSync(folder, { recursive: true }), ...caddy.map((one) => () => one.close()));
        const { port } = caddy[0].address() as AddressInfo;
        for (const at of [`127.0.0.1:${port}`, `tcp/127.0.0.1:${port}`, `unix/${file}`]) {
            expect(await its.askCaddy(at), at).toEqual({ apps: {} });
        }
        says = "client is not allowed";
        expect(await its.askCaddy(`127.0.0.1:${port}`)).toBeNull();
        expect(await its.askCaddy(`unix/${file}-no`)).toBeNull();
    });

    it("goes through with what it has begun, whatever is typed meanwhile", async () => {
        const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
        const listens = () => signals.map((signal) => process.listenerCount(signal));
        const before = listens();
        expect(await its.through(async () => (expect(listens()).toEqual(before.map((many) => many + 1)), "done"))).toBe("done");
        await expect(its.through(() => Promise.reject(new Error("no")))).rejects.toThrow("no");
        expect(listens()).toEqual(before);
    });
});

it("a website goes by its host, and by its port where that is another one", () => {
    expect([nameOf("shop.com", 0), nameOf("shop.com", 8443)]).toEqual(["shop.com", "shop.com:8443"]);
});
