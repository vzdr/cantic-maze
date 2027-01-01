// Caddyfiles as people have them on a Linux server: where a website is handed over is found, visitors go by the plugin for as long as its sign is there, and all of it comes out again to the letter.
// What Caddy itself makes of these is tried on real servers before each release.

import { describe, expect, it } from "vitest";

import { caddyFor } from "../src/caddy.js";
import { type Handing, isNot, type Not, takenOut } from "../src/webserver.js";

const MAIN = "/etc/caddy/Caddyfile";
const PORT = 21234;

function asked(files: Record<string, string>, host = "shop.com", port = 0): Handing | Not {
    const meant = (pattern: string) => Object.keys(files).filter((file) => new RegExp(`^${pattern.replace(/\./g, "\\.").replace(/\*/g, "[^/]*")}$`).test(file)).sort();
    return caddyFor({ main: MAIN, read: (file) => files[file] ?? null, files: meant }, host, port);
}
function handing(text: string, host = "shop.com", more: Record<string, string> = {}, port = 0): Handing {
    const found = asked({ [MAIN]: text, ...more }, host, port);
    if (isNot(found)) {
        throw new Error(`it is turned down: ${found.whyNot}`);
    }
    return found;
}
/** What the file says with the plugin in it. That comes out again to the letter. */
function put(text: string, host = "shop.com", more: Record<string, string> = {}): string {
    const files: Record<string, string> = { [MAIN]: text, ...more };
    const changed = handing(text, host, more).withMaze(PORT, host);
    for (const [file, said] of changed) {
        expect(takenOut(said, host), file).toEqual({ text: files[file], isWhole: true });
    }
    return [...changed.values()].join("\n");
}
const site = (inner: string): string => `shop.com {\n${inner}\n}\n`;

describe("a website behind Caddy", () => {
    it("gets the plugin in front for as long as its sign is there", () => {
        expect(put(site("\treverse_proxy localhost:3000"))).toBe(`shop.com {
	# Cantic Maze for shop.com begins. Before: reverse_proxy localhost:3000
	# While this file is there, Cantic Maze runs and looks at every visitor first. Else they go straight to your website.
	@cantic_maze_21234 file {
		root /run/cantic-maze-shop.com
		try_files here
	}
	vars cantic_maze_21234 localhost:3000
	vars @cantic_maze_21234 cantic_maze_21234 127.0.0.1:21234
	reverse_proxy {vars.cantic_maze_21234} {
		lb_try_duration 5s
		lb_retry_match method NEVER
	}
	# Cantic Maze for shop.com ends.
}
`);
        expect(handing(site("\treverse_proxy localhost:3000"))).toMatchObject({ place: "http://localhost:3000", doors: [{ host: "127.0.0.1", port: 443, isTls: true, saysWho: false }], beside: [], user: "", called: "" });
    });

    it("keeps what its owner says of how it is handed over", () => {
        const text = put(site("\treverse_proxy @not_static 127.0.0.1:8000 {\n\t\theader_up X-Real-IP {remote_host}\n\t\tlb_try_duration 1s\n\t}\n\treverse_proxy 127.0.0.1:8000 {\n\t\theader_up X-Real-IP {remote_host}\n\t}"));
        expect(text).toContain("\treverse_proxy @not_static {vars.cantic_maze_21234} {\n\t# Cantic Maze for shop.com ends.\n\t\theader_up X-Real-IP {remote_host}\n\t\tlb_try_duration 1s\n\t}\n");
        // Every place where it is handed over has a sign of its own name: Caddy takes each of them only once.
        expect(text).toContain("\treverse_proxy {vars.cantic_maze_21234_2} {\n\t\tlb_try_duration 5s\n\t\tlb_retry_match method NEVER\n\t# Cantic Maze for shop.com ends.\n\t\theader_up X-Real-IP {remote_host}\n\t}\n");
        expect(text.match(/@cantic_maze_21234(?:_2)? file \{/g)).toEqual(["@cantic_maze_21234 file {", "@cantic_maze_21234_2 file {"]);
    });

    it("is asked again only as its owner says, where they say anything of that", () => {
        for (const line of ["lb_try_duration 1s", "lb_retries 3", "lb_retry_match method GET PUT"]) {
            const text = put(site(`\treverse_proxy 127.0.0.1:8000 {\n\t\t${line}\n\t}`));
            expect(text.match(/lb_\w+ .*/g), line).toEqual([line]);
            // Where Caddy itself looks whether it is well, it still has to get to the second place as soon as nobody is at the first.
            const checked = put(site(`\treverse_proxy 127.0.0.1:8000 {\n\t\t${line}\n\t\thealth_uri /health\n\t}`));
            expect(checked.match(/lb_\w+ .*/g)?.sort(), line).toEqual([line, "lb_policy first", "lb_try_interval 10ms", ...(line.includes("duration") ? [] : ["lb_try_duration 2s"])].sort());
        }
    });

    it("may listen at a file, or have only a port", () => {
        expect(put(site("\treverse_proxy unix//run/shop.sock"))).toContain("\tvars cantic_maze_21234 unix//run/shop.sock\n");
        expect(handing(site("\treverse_proxy unix//run/shop.sock")).place).toBe("unix:/run/shop.sock");
        // Where the place is only known once somebody comes, Caddy wants the port with it.
        expect(put(site("\treverse_proxy :8080"))).toContain("\tvars cantic_maze_21234 localhost:8080\n");
        expect(put(site("\treverse_proxy http://app.internal"))).toContain("\tvars cantic_maze_21234 app.internal:80\n");
    });

    it("may have its place on a line of its own", () => {
        const text = put(site("\treverse_proxy {\n\t\tto localhost:5000\n\t}"));
        expect(text).toContain("\tvars @cantic_maze_21234 cantic_maze_21234 127.0.0.1:21234\n\t# Cantic Maze for shop.com ends.\n\treverse_proxy {\n\t\t# Cantic Maze for shop.com begins. Before: to localhost:5000\n\t\tto {vars.cantic_maze_21234}\n\t\tlb_try_duration 5s\n\t\tlb_retry_match method NEVER\n\t\t# Cantic Maze for shop.com ends.\n\t}\n");
    });

    it("hears the name that it has heard until now", () => {
        const text = put(site("\treverse_proxy http://localhost:5000 {\n\t\theader_up Host {upstream_hostport}\n\t\theader_up X-Was {http.reverse_proxy.upstream.hostport}\n\t}"));
        expect(text).toContain("Before: header_up Host {upstream_hostport}\n\t\theader_up Host localhost:5000\n");
        expect(text).toContain("\n\t\theader_up X-Was localhost:5000\n");
    });

    it("has two places where Caddy itself looks whether it is well", () => {
        // There a place has to stand in the settings as it is.
        const text = put(site("\treverse_proxy 127.0.0.1:8000 {\n\t\tlb_policy round_robin\n\t\tlb_try_duration 3s\n\t\thealth_uri /health\n\t}"));
        expect(text).toContain("\treverse_proxy 127.0.0.1:21234 127.0.0.1:8000 {\n\t\tlb_try_interval 10ms\n\t\tfail_duration 200ms\n");
        expect(text).toContain("Before: lb_policy round_robin\n\t\tlb_policy first\n");
        expect(text).toContain("\n\t\tlb_try_duration 3s\n");
        expect(text).not.toContain("vars");
        expect(put(site("\treverse_proxy 127.0.0.1:8000 {\n\t\thealth_uri /health\n\t}"))).toContain(
            "\treverse_proxy 127.0.0.1:21234 127.0.0.1:8000 {\n\t\tlb_policy first\n\t\tlb_try_duration 2s\n\t\tlb_try_interval 10ms\n\t\tfail_duration 200ms\n\t\tlb_retry_match method NEVER\n",
        );
    });

    it("is told where Caddy sends nobody for a moment after a question without an answer, but for an owner with a page of their own for that", () => {
        const checked = "\treverse_proxy 127.0.0.1:8000 {\n\t\thealth_uri /health\n\t}";
        expect(handing(site(checked)).leavesOut).toBe(true);
        expect(handing(site("\treverse_proxy 127.0.0.1:8000")).leavesOut).toBe(false);
        const own = "\thandle_errors {\n\t\trespond \"One moment\"\n\t}";
        expect(handing(site(`${checked}\n${own}`)).leavesOut).toBe(false);
        // It may stand somewhere else.
        expect(handing(`(common) {\n${own}\n}\n\n${site(`\timport common\n${checked}`)}`).leavesOut).toBe(false);
        expect(handing(site(`\timport /etc/caddy/more/*.caddy\n${checked}`)).leavesOut).toBe(false);
        expect(handing(`(common) {\n\tencode gzip\n}\n\n${site(`\timport common\n${checked}`)}`).leavesOut).toBe(true);
    });

    it("may stand without braces, over several lines, or in a file that is imported", () => {
        expect(put("shop.com\n\nreverse_proxy localhost:3000\n")).toContain("\nreverse_proxy {vars.cantic_maze_21234} {\n\tlb_try_duration 5s\n\tlb_retry_match method NEVER\n}\n");
        expect(handing("shop.com,\nwww.shop.com {\n\treverse_proxy localhost:3000\n}\n", "www.shop.com").place).toBe("http://localhost:3000");
        const more = { "/etc/caddy/sites/shop.caddy": site("\treverse_proxy localhost:3000"), "/etc/caddy/sites/other.caddy": "other.com {\n\treverse_proxy localhost:3001\n}\n" };
        expect([...handing("import sites/*\n", "shop.com", more).withMaze(PORT, "shop.com").keys()]).toEqual(["/etc/caddy/sites/shop.caddy"]);
        expect(put("import /etc/caddy/sites/*.caddy\n", "shop.com", more)).toContain("reverse_proxy {vars.cantic_maze_21234} {");
        // A line that goes on after a backslash comes out as one.
        const [text] = [...handing("shop.com {\n\treverse_proxy \\\n\t\tlocalhost:3000\n}\n").withMaze(PORT, "shop.com").values()];
        expect(takenOut(text, "shop.com")).toEqual({ text: "shop.com {\n\treverse_proxy localhost:3000\n}\n", isWhole: true });
    });

    it("is told apart from what goes elsewhere", () => {
        const text = site("\thandle /api/* {\n\t\treverse_proxy localhost:9000\n\t}\n\thandle {\n\t\treverse_proxy localhost:3000\n\t}\n\thandle_path /old/* {\n\t\treverse_proxy 127.0.0.1:3000\n\t}");
        expect(handing(text).beside).toEqual(["/api/* goes to localhost:9000"]);
        expect(put(text)).toContain("\t\treverse_proxy localhost:9000\n");
        expect(put(text).match(/reverse_proxy \{vars\./g)).toHaveLength(2);
    });

    it("is read as Caddy writes it: options, snippets, remarks and quotes", () => {
        const text = `{\n\temail me@shop.com\n}\n\n(common) {\n\tencode gzip zstd\n}\n\n&(route) {\n\trespond "}"\n}\n\nshop.com, www.shop.com { # the shop\n\timport common\n\theader X-One "a { b \\" }"\n\theader X-Two \`{ "c": 1 }\`\n\treverse_proxy 127.0.0.1:8000\n}\n\nother.com {\n\treverse_proxy localhost:4000\n}\n`;
        expect(handing(text).place).toBe("http://127.0.0.1:8000");
        expect(put(text)).toContain("other.com {\n\treverse_proxy localhost:4000\n}\n");
    });
});

describe("the block that Caddy takes for a name", () => {
    const one = (address: string, port: number): string => `${address} {\n\treverse_proxy localhost:${port}\n}\n`;

    it("is the one with the whole name, then one with a star, then one for everybody", () => {
        const text = one("a.shop.com", 1) + one("*.shop.com", 2) + one(":443", 3);
        expect(["a.shop.com", "b.shop.com", "other.com", "a.b.shop.com"].map((host) => handing(text, host).place)).toEqual([1, 2, 3, 3].map((port) => `http://localhost:${port}`));
    });

    it("says at which doors its visitors come in, HTTPS first", () => {
        const doors = (text: string, host = "shop.com", port = 0) => handing(text, host, {}, port).doors.map((door) => `${door.isTls ? "https" : "http"} ${door.port}`);
        expect(doors(one("shop.com", 1))).toEqual(["https 443"]);
        expect(doors(one("http://shop.com, https://shop.com:8443", 1))).toEqual(["https 8443", "http 80"]);
        expect(doors(one(":80", 1))).toEqual(["http 80"]);
        expect(doors(one("shop.com:8080", 1), "shop.com", 8080)).toEqual(["https 8080"]);
        expect(doors(`http://shop.com {\n\tredir https://shop.com{uri}\n}\n${one("https://shop.com", 1)}`)).toEqual(["https 443"]);
    });

    it("may be one for all names under a domain, which says for each where it goes", () => {
        const text = "*.shop.com {\n\t@a host a.shop.com\n\thandle @a {\n\t\treverse_proxy localhost:3000\n\t}\n\t@b host b.shop.com\n\thandle @b {\n\t\treverse_proxy localhost:3001\n\t}\n\thandle {\n\t\tabort\n\t}\n}\n";
        expect(["a.shop.com", "b.shop.com"].map((host) => handing(text, host).place)).toEqual(["http://localhost:3000", "http://localhost:3001"]);
        expect(put(text, "a.shop.com")).toContain("\t\treverse_proxy localhost:3001\n");
        expect(asked({ [MAIN]: text }, "c.shop.com")).toMatchObject({ isFiles: true });
    });
});

describe("a website that nothing can be put in front of here", () => {
    it.each([
        ["not known", "other.com {\n\treverse_proxy localhost:3000\n}\n", { whyNot: "Caddy knows no website by the name shop.com", isUnknown: true, names: ["other.com"] }],
        ["in PHP", site("\troot * /var/www/shop/public\n\tphp_fastcgi unix//run/php/php8.3-fpm.sock\n\tfile_server"), { whyNot: "it runs on PHP, and Caddy hands it over by FastCGI", root: "/var/www/shop/public", isPhp: true }],
        ["only files", site("\troot * /srv/shop\n\tfile_server"), { whyNot: "Caddy answers with files alone, and there is no program behind it", root: "/srv/shop", isFiles: true }],
        ["mostly files", site("\troot * /srv/app\n\thandle /api/* {\n\t\treverse_proxy localhost:9000\n\t}\n\thandle {\n\t\tfile_server\n\t}"), { whyNot: "Caddy answers with files for most of it, and hands only some addresses over (/api/* to localhost:9000)", root: "/srv/app" }],
        ["at several servers", site("\treverse_proxy localhost:3000 localhost:3001"), { whyNot: "Caddy shares its visitors out among 2 servers (localhost:3000, localhost:3001)" }],
        ["at several servers on lines of their own", site("\treverse_proxy {\n\t\tto localhost:3000\n\t\tto localhost:3001\n\t}"), { whyNot: "Caddy shares its visitors out among 2 servers (localhost:3000, localhost:3001)" }],
        ["nowhere yet", site("\treverse_proxy {\n\t\tdynamic a shop 3000\n\t}"), { whyNot: "it says nowhere where Caddy hands it to" }],
        ["over HTTPS", site("\treverse_proxy https://10.0.0.5:8443"), { whyNot: "where Caddy hands it to is no place that is known here, or it speaks something else than plain HTTP there (https://10.0.0.5:8443)" }],
        ["over HTTPS by its way there", site("\treverse_proxy 10.0.0.5:8443 {\n\t\ttransport http {\n\t\t\ttls_insecure_skip_verify\n\t\t}\n\t}"), { whyNot: "where Caddy hands it to is no place that is known here, or it speaks something else than plain HTTP there (10.0.0.5:8443)" }],
        ["over another HTTP", site("\treverse_proxy h2c://localhost:9090"), { whyNot: "where Caddy hands it to is no place that is known here, or it speaks something else than plain HTTP there (h2c://localhost:9090)" }],
        ["at a place that stands elsewhere", site("\treverse_proxy {$BACKEND}"), { whyNot: "where Caddy hands it to is no place that is known here, or it speaks something else than plain HTTP there ({$BACKEND})" }],
        ["under a name that stands elsewhere", "{$SITE} {\n\treverse_proxy localhost:3000\n}\n", { whyNot: "which websites Caddy knows stands elsewhere ({$SITE})" }],
        ["in a part that others use too", "(app) {\n\treverse_proxy localhost:3000\n}\nshop.com {\n\timport app\n}\n", { whyNot: "what Caddy does for it stands elsewhere (import app)" }],
        ["with settings of a program's", `# Managed by Puppet, changes will be overwritten\n${site("\treverse_proxy localhost:3000")}`, { whyNot: `another program writes ${MAIN} ("Managed by Puppet, changes will be overwritten"), and would undo whatever is changed there` }],
        ["with settings that are cut off", "shop.com {\n\treverse_proxy localhost:3000\n", { whyNot: `${MAIN} is not written as Caddy has it` }],
        ["with a text over several lines", site("\trespond <<HTML\n\t}\n\tHTML"), { whyNot: `${MAIN} has a text over several lines in it that is not read here (<<HTML)` }],
    ])("is %s", (_kind, text, why) => {
        expect(asked({ [MAIN]: text })).toEqual(why);
    });

    it("is one that has it already, for another name", () => {
        for (const text of ["shop.com, www.shop.com {\n\treverse_proxy localhost:3000\n}\n", "shop.com, www.shop.com {\n\treverse_proxy {\n\t\tto localhost:3000\n\t}\n}\n"]) {
            expect(asked({ [MAIN]: put(text) }, "www.shop.com")).toEqual({ whyNot: "Cantic Maze stands in front of it already, for shop.com" });
        }
    });

    it("is one whose files cannot be read", () => {
        expect(asked({})).toEqual({ whyNot: `${MAIN} cannot be read` });
    });
});
