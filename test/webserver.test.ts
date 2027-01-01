// What nginx, Caddy and Apache have in common on a Linux server: whose files are left alone, and how something is put into one of them and taken out again.

import { describe, expect, it } from "vitest";

import { isSamePlace, placeFrom, placeSaid } from "../src/place.js";
import { editsIn, isIn, lineWithout, movedTo, ownName, patternOf, placeOf, signOf, takenOut, whoseAlready, whoseElse, writtenSince } from "../src/webserver.js";

const FILE = "/etc/x.conf";
const NAME = "shop.com";
/** A file with something put into it. what says which part of it, by its words. */
function edited(text: string, does: (edits: ReturnType<typeof editsIn>, part: (what: string) => { file: string; from: number; to: number }) => void, name = NAME): string {
    const edits = editsIn(() => text, name);
    does(edits, (what) => ({ file: FILE, from: text.indexOf(what), to: text.indexOf(what) + what.length }));
    return edits.done().get(FILE) ?? text;
}

describe("what is put into somebody's file", () => {
    it("stands between two remarks, with what stood there before in the first", () => {
        const text = "a {\n    old 1;\n    more;\n}\n";
        const now = edited(text, (edits, part) => edits.instead(part("old 1;"), ["new 1;", "new 2;"]));
        expect(now).toBe("a {\n    # Cantic Maze for shop.com begins. Before: old 1;\n    new 1;\n    new 2;\n    # Cantic Maze for shop.com ends.\n    more;\n}\n");
        expect(takenOut(now, NAME)).toEqual({ text, isWhole: true });
    });

    it("may stand before something, or right behind what opens a block", () => {
        const text = "\ta {\n\t}\n";
        const now = edited(text, (edits, part) => {
            edits.add(part("a {"), ["one"]);
            edits.add({ file: FILE, from: text.indexOf("{") + 1 }, ["two"], "\t");
        });
        expect(now).toBe("\t# Cantic Maze for shop.com begins.\n\tone\n\t# Cantic Maze for shop.com ends.\n\ta {\n\t\t# Cantic Maze for shop.com begins.\n\t\ttwo\n\t\t# Cantic Maze for shop.com ends.\n\t}\n");
        expect(takenOut(now, NAME)).toEqual({ text, isWhole: true });
    });

    it("may stand in a line with others, and in one that goes on over several", () => {
        const now = edited("a { old; more; }\n", (edits, part) => edits.instead(part("old;"), ["new;"]));
        expect(now).toBe("a { \n# Cantic Maze for shop.com begins. Before: old;\nnew;\n# Cantic Maze for shop.com ends.\n more; }\n");
        expect(edited("old \\\n   one\n", (edits, part) => edits.instead(part("old \\\n   one"), ["new"]))).toBe("# Cantic Maze for shop.com begins. Before: old one\nnew\n# Cantic Maze for shop.com ends.\n");
    });

    it("is changed in as many places as it takes, each of them once", () => {
        const text = "one\ntwo\nthree\n";
        const now = edited(text, (edits, part) => {
            edits.instead(part("three"), ["3"]);
            edits.instead(part("one"), ["1"]);
            edits.instead(part("one"), ["I"]);
        });
        expect(now.split("\n").filter((line) => !line.startsWith("#"))).toEqual(["I", "two", "3", ""]);
        expect(takenOut(now, NAME)).toEqual({ text, isWhole: true });
    });

    it("comes out whatever else was changed since, and only what is this website's", () => {
        const both = edited(edited("one\ntwo\n", (edits, part) => edits.instead(part("one"), ["1"])), (edits, part) => edits.instead(part("two"), ["2"]), "other.com");
        const since = `# a word\n${both}three\n`;
        expect(takenOut(since, NAME)).toEqual({ text: "# a word\none\n# Cantic Maze for other.com begins. Before: two\n2\n# Cantic Maze for other.com ends.\nthree\n", isWhole: true });
        expect(takenOut(takenOut(since, NAME).text, "other.com")).toEqual({ text: "# a word\none\ntwo\nthree\n", isWhole: true });
        // One name may begin like another.
        expect(takenOut(edited("one\n", (edits, part) => edits.instead(part("one"), ["1"]), "shop.com.mx"), NAME).text).toContain("shop.com.mx begins");
    });

    it("is left alone where somebody has changed the remarks", () => {
        const now = edited("one\ntwo\n", (edits, part) => edits.instead(part("one"), ["1"]));
        for (const without of ["ends", "begins"]) {
            const broken = now.split("\n").filter((line) => !line.includes(` ${without}.`)).join("\n");
            expect(takenOut(broken, NAME), without).toEqual({ text: broken, isWhole: false });
        }
        const twice = edited("one\ntwo\n", (edits, part) => (edits.instead(part("one"), ["1"]), edits.instead(part("two"), ["2"])));
        const lost = twice.replace("# Cantic Maze for shop.com ends.\n", "");
        expect(takenOut(lost, NAME)).toEqual({ text: "# Cantic Maze for shop.com begins. Before: one\n1\ntwo\n", isWhole: false });
    });

    it("moves the lines of a file, and a line is found again without it", () => {
        const text = "one\ntwo\nthree\n";
        const now = edited(text, (edits, part) => (edits.add(part("one"), ["x", "y"]), edits.instead(part("two"), ["2"])));
        const lines = now.split("\n");
        expect(["one", "three"].map((line) => lineWithout(now, lines.indexOf(line) + 1, NAME))).toEqual([1, 3]);
        expect([1, 2, 3].map((line) => lineWithout(text, line, NAME))).toEqual([1, 2, 3]);
    });

    it("is seen by whoever would put it in for another name", () => {
        const now = edited("one\ntwo\nthree\n", (edits, part) => edits.instead(part("two"), ["2", "and more"]));
        const at = (what: string): string => whoseAlready(now, { from: now.indexOf(what) });
        expect([at("one"), at("and more"), at("three")]).toEqual(["", "Cantic Maze stands in front of it already, for shop.com", ""]);
        // A remark far above whose end is lost says nothing of what is here.
        expect(whoseAlready(`# Cantic Maze for shop.com begins.\n${"line\n".repeat(80)}here`, { from: 1e6 })).toBe("");
    });
});

describe("what somebody has written since into what was put into their file", () => {
    const PORT = 20001;
    const text = "a {\n    proxy_pass http://127.0.0.1:3000;\n}\n";
    const after = edited(text, (edits, part) => edits.instead(part("proxy_pass http://127.0.0.1:3000;"), ["server 127.0.0.1:20001;", "server 127.0.0.1:3000 backup;"]));
    const lost = (now: string): string[] => {
        const [was, moved] = [placeFrom("3000"), movedTo([now], NAME, placeFrom("3000"), PORT)];
        return writtenSince(now, after, NAME, moved === null ? [] : [moved.to, moved.was, was, placeFrom(`127.0.0.1:${PORT}`)]);
    };

    it("is every line that was not put there, whoever moved the others", () => {
        expect(lost(after)).toEqual([]);
        expect(lost(after.replace("    server 127.0.0.1:20001;", "    # A word of theirs.\n\n  server   127.0.0.1:20001;"))).toEqual([]);
        expect(lost(after.replace(" backup;", " backup;\n    timeout 300;"))).toEqual(["timeout 300;"]);
        expect(lost(after.replace("127.0.0.1:20001;", "127.0.0.1:20001 weight=2;"))).toEqual(["server 127.0.0.1:20001 weight=2;"]);
        // What stands outside of the two remarks stays anyway, and so does what is in another website's.
        expect(lost(`timeout 5;\n${after}timeout 6;\n`)).toEqual([]);
        expect(lost(edited("b\n", (edits, part) => edits.instead(part("b"), ["theirs"]), "other.com") + after)).toEqual([]);
        expect(lost(text)).toEqual([]);
        expect(lost(after.replace(" backup;", " backup;\n    proxy_pass http://127.0.0.1:3000;")), "what stood there before is no part of ours").toEqual(["proxy_pass http://127.0.0.1:3000;"]);
    });

    it("is nothing where that is only the place where the website listens by now", () => {
        expect(lost(after.replaceAll(":3000", ":4000"))).toEqual([]);
        expect(lost(after.replace("3000 backup", "4000 backup"))).toEqual([]);
        // Over every port that stands there, and so over the plugin's own.
        expect(lost(after.replace(/127\.0\.0\.1:\d+/g, "127.0.0.1:4000"))).toEqual([]);
        // Also where it was written at two times, and each time over one of the lines.
        expect(lost(after.replace("Before: proxy_pass http://127.0.0.1:3000", "Before: server 127.0.0.1:4000").replace("3000 backup", "5000 backup"))).toEqual([]);
        // More than that is, and so is a place where it never was.
        expect(lost(after.replaceAll(":3000", ":4000").replace(" backup;", " backup;\n    timeout 300;"))).toEqual(["timeout 300;"]);
        expect(lost(after.replaceAll(":3000", ":4000").replace("4000 backup", "4000 weight=2 backup"))).toEqual(["server 127.0.0.1:4000 weight=2 backup;"]);
        expect(lost(after.replaceAll(":3000", ":4000").replace(" backup;", " backup;\n    server 127.0.0.1:5000;"))).toEqual(["server 127.0.0.1:5000;"]);
    });

    it("is looked for wherever ours stands", () => {
        expect([isIn(after, NAME), isIn(after, "shop.co"), isIn(text, NAME)]).toEqual([true, false, false]);
    });
});

describe("a website that listens elsewhere since", () => {
    const PORT = 20001;
    /** A file in which ours stands in the place of a line. */
    const other = (line: string, lines: string[], ahead = "", behind = "") => edited(`${ahead}${line}\n${behind}`, (edits, part) => edits.instead(part(line), lines));
    /** Where that is by what the files say now, and what they say once ours is out again. */
    const moves = (now: string | string[], was = "http://127.0.0.1:3000", at: string | null = null) => {
        const texts = [now].flat();
        const moved = movedTo(texts, NAME, placeFrom(was), PORT, at === null ? null : placeFrom(at));
        return [moved === null ? null : placeSaid(moved.to), moved?.isHalf, takenOut(texts[0], NAME, moved).text];
    };
    const nginx = other("server 127.0.0.1:3000;", ["server 127.0.0.1:20001 max_fails=0;", "server 127.0.0.1:3000 max_fails=0 backup;"], "upstream app {\n", "}\n");
    const its = "upstream app {\nserver 127.0.0.1:4000;\n}\n";

    it("is found wherever in there that was written", () => {
        expect(moves(nginx)).toEqual([null, undefined, its.replace("4000", "3000")]);
        expect(moves(nginx.replaceAll(":3000", ":4000"))).toEqual(["http://127.0.0.1:4000", false, its]);
        expect(moves(nginx.replace("Before: server 127.0.0.1:3000;", "Before: server 127.0.0.1:4000;"))).toEqual(["http://127.0.0.1:4000", true, its]);
        expect(moves(nginx.replace("3000 max_fails=0 backup", "4000 max_fails=0 backup"))).toEqual(["http://127.0.0.1:4000", true, its]);
        expect(moves(nginx.replace(/127\.0\.0\.1:\d+/g, "127.0.0.1:4000"))).toEqual(["http://127.0.0.1:4000", false, its]);
        expect(moves(nginx.replaceAll("127.0.0.1:3000", "10.0.0.7:3000"))[0]).toBe("http://10.0.0.7:3000");
        // The remark is its owner's to write in, also while the website moves.
        expect(moves(nginx.replace("Before: server 127.0.0.1:3000;", "Before: server 127.0.0.1:3000 weight=3;").replace("3000 max_fails=0 backup", "4000 max_fails=0 backup"))[2]).toBe(its.replace("4000", "4000 weight=3"));
    });

    it("is where it was last written, for whoever has seen that", () => {
        // First over every line, and then over the remark alone. What the files say is the same as where somebody has only changed the lines that count.
        const mixed = nginx.replace("3000 max_fails=0 backup", "4000 max_fails=0 backup");
        expect(moves(mixed)).toEqual(["http://127.0.0.1:4000", true, its]);
        expect(moves(mixed, undefined, "4000")).toEqual(["http://localhost:4000", true, its]);
        expect(moves(mixed, undefined, "3000")).toEqual(["http://localhost:3000", true, its.replace("4000", "3000")]);
        // One that nobody names any more is a word of before.
        expect(moves(mixed, undefined, "5000")).toEqual(["http://127.0.0.1:4000", true, its]);
        expect(moves(nginx, undefined, "3000")[0]).toBeNull();
        expect(moves(nginx, undefined, "4000")[0]).toBeNull();
        const two = mixed.replace("Before: server 127.0.0.1:3000", "Before: server 127.0.0.1:5000");
        expect(moves(two)).toEqual(["http://127.0.0.1:5000", true, its.replace("4000", "5000")]);
        expect(moves(two, undefined, "4000")).toEqual(["http://localhost:4000", true, its]);
    });

    it("is somewhere in particular, or nobody knows", () => {
        // Only one part of it has a server of its own by now.
        const two = nginx + other("proxy_pass http://127.0.0.1:3000/api/;", ["proxy_pass http://app/api/;"]);
        expect(moves(two.replace("3000/api/", "5000/api/"))).toEqual([null, undefined, `${its.replace("4000", "3000")}proxy_pass http://127.0.0.1:5000/api/;\n`]);
        expect(moves(two.replace("3000/api/", "5000/api/").replace("Before: server 127.0.0.1:3000", "Before: server 127.0.0.1:4000"))[0]).toBeNull();
        expect(moves(two.replaceAll(":3000", ":4000"))[0]).toBe("http://127.0.0.1:4000");
        // What only names it is no matter, and stays as it is.
        const names = nginx + other("proxy_redirect http://127.0.0.1:3000/ /;", ["proxy_redirect http://app/ /;"]);
        expect(moves(names.replace("Before: server 127.0.0.1:3000", "Before: server 127.0.0.1:4000"))).toEqual(["http://127.0.0.1:4000", true, `${its}proxy_redirect http://127.0.0.1:3000/ /;\n`]);
        // By HTTPS nobody goes there from here.
        expect(moves(other("proxy_pass http://127.0.0.1:3000;", ["proxy_pass http://ours;"]).replace("http://127.0.0.1:3000", "https://127.0.0.1:4000"))[0]).toBeNull();
        expect(movedTo([], NAME, placeFrom("3000"), PORT)).toBeNull();
        expect(moves(its)[0]).toBeNull();
        expect(movedTo([nginx.replaceAll(":3000", ":4000")], NAME, null, PORT)).toBeNull();
    });

    it("may listen at a file, in the words of each web server", () => {
        const blue = "unix:/run/blue.sock";
        const at = other("proxy_pass http://unix:/run/blue.sock:/;", ["proxy_pass http://ours/;"]) + other("x", ["server 127.0.0.1:20001 max_fails=0;", "server unix:/run/blue.sock max_fails=0 backup;"]);
        for (const now of [at.replaceAll("blue", "green"), at.replace("Before: proxy_pass http://unix:/run/blue", "Before: proxy_pass http://unix:/run/green"), at.replace("server unix:/run/blue", "server unix:/run/green")]) {
            expect([moves(now, blue)[0], moves(now, blue)[2]], now).toEqual(["unix:/run/green.sock", "proxy_pass http://unix:/run/green.sock:/;\nx\n"]);
        }
        const caddy = other("reverse_proxy unix//run/blue.sock", ["vars a unix//run/blue.sock", "vars @a a 127.0.0.1:20001", "reverse_proxy {vars.a}"]);
        for (const now of [caddy.replaceAll("blue", "green"), caddy.replace("vars a unix//run/blue", "vars a unix//run/green")]) {
            expect([moves(now, blue)[0], moves(now, blue)[2]], now).toEqual(["unix:/run/green.sock", "reverse_proxy unix//run/green.sock\n"]);
        }
        const apache = other("ProxyPass / unix:/run/blue.sock|http://localhost/", ["ProxyPass / balancer://ours/"]) + other("x", ["BalancerMember http://127.0.0.1:20001 retry=1", "BalancerMember unix:/run/blue.sock|http://localhost retry=1 status=+H"]);
        expect(moves(apache.replaceAll("blue", "green"), blue)[0]).toBe("unix:/run/green.sock");
        // A port cannot stand where a file was: what comes back would be no address any more. The other way round neither.
        expect(moves(apache.replace("Member unix:/run/blue.sock|http://localhost", "Member http://127.0.0.1:4000"), blue)[0]).toBeNull();
        expect(moves(nginx.replace("server 127.0.0.1:3000 max_fails", "server unix:/run/green.sock max_fails"))[0]).toBeNull();
        // Whoever writes it into the remark says all of it.
        expect(moves(nginx.replace("Before: server 127.0.0.1:3000;", "Before: server unix:/run/green.sock;"))[0]).toBe("unix:/run/green.sock");
    });

    it("may be named by its port alone, or by any of the machine's own names", () => {
        const caddy = other("reverse_proxy :3000", ["vars a localhost:3000", "vars @a a 127.0.0.1:20001", "reverse_proxy {vars.a}"]);
        expect(moves(caddy.replaceAll(":3000", ":4000"), "http://localhost:3000")).toEqual(["http://localhost:4000", false, "reverse_proxy :4000\n"]);
        expect(moves(caddy.replace("vars a localhost:3000", "vars a localhost:4000"), "http://localhost:3000")).toEqual(["http://localhost:4000", true, "reverse_proxy localhost:4000\n"]);
        expect(moves(nginx.replaceAll("127.0.0.1:3000", "localhost:3000"))[0]).toBeNull();
        expect(moves(nginx.replaceAll("127.0.0.1:3000", "[::1]:4000"))[0]).toBe("http://[::1]:4000");
    });

    it("may be handed its visitors in every way that these web servers know", () => {
        for (const line of [
            "proxy_pass http://127.0.0.1:4000;",
            "proxy_pass http://127.0.0.1:4000/app/;",
            "proxy_pass http://127.0.0.1:4000$request_uri;",
            "server 127.0.0.1:4000 weight=2;",
            "reverse_proxy /api/* 127.0.0.1:4000 {",
            "reverse_proxy @ws http://127.0.0.1:4000",
            "to 127.0.0.1:4000",
            'ProxyPass "/" "http://127.0.0.1:4000/" retry=0',
            "ProxyPass http://127.0.0.1:4000/",
            "RewriteRule ^/(?:80|ws)/(.*) ws://127.0.0.1:4000/$1 [P,L]",
        ]) {
            expect(moves(other(line, ["x"]))[0], line).toBe("http://127.0.0.1:4000");
        }
        for (const line of ["proxy_redirect http://127.0.0.1:4000/ /;", "proxy_set_header Host 127.0.0.1:4000;", "proxy_pass http://app;", "proxy_next_upstream_tries 1;", "ProxyPassReverse / http://127.0.0.1:4000/", "ProxyPass / ajp://127.0.0.1:4000/"]) {
            expect(moves(other(line, ["x"]))[0], line).toBeNull();
        }
    });

    it("is found where nginx has a group of servers for several websites, which stays as it is", () => {
        const site = other("proxy_pass http://the.app;", ["proxy_pass http://cantic_maze_20001;"]) + other("x", ["upstream cantic_maze_20001 {", "server 127.0.0.1:20001 max_fails=0;", "server 127.0.0.1:3000 max_fails=0 backup;", "}"]);
        const group = (servers: string) => `upstream the_app { server 127.0.0.1:9000; }\nupstream  the.app {\n    # server 127.0.0.1:9000;\n    keepalive 8;\n    ${servers}\n}\n`;
        expect(moves([site, group("server 127.0.0.1:3000;")])[0]).toBeNull();
        expect(moves([site, group("server 127.0.0.1:4000;")])).toEqual(["http://127.0.0.1:4000", true, "proxy_pass http://the.app;\nx\n"]);
        expect(moves([site.replaceAll(":3000", ":4000"), group("server 127.0.0.1:4000;")]).slice(0, 2)).toEqual(["http://127.0.0.1:4000", false]);
        // By now it has several. Each of them is the website.
        expect(moves([site, group("server 127.0.0.1:4000; server 127.0.0.1:4001;")])[0]).toBe("http://127.0.0.1:4000");
        expect(moves([site])[0]).toBeNull();
    });
});

describe("a file that another program writes", () => {
    it.each([
        ["# AUTOMATICALLY GENERATED FILE - DO NOT EDIT", true],
        ["# This file is managed by Ansible", true],
        ["   # Ansible managed", true],
        ["# Generated by Dokku", true],
        ["# Any changes made here will be lost", true],
        ["# Please don't modify, this will be overwritten", true],
        ["listen 443 ssl; # managed by Certbot", false],
        ["# managed by Certbot", false],
        ["# The shop. Edit this as you like", false],
        ["server_name generated-by.com;", false],
        ["# proxy to the generated site", false],
    ])("says so: %s", (line, isElse) => {
        expect(whoseElse("/etc/nginx/sites-enabled/shop", `server {\n${line}\n}\n`) !== "").toBe(isElse);
    });

    it("may be told by where it lies", () => {
        expect(whoseElse("/var/www/vhosts/system/shop.com/conf/nginx.conf", "server { }")).toBe("another program writes /var/www/vhosts/system/shop.com/conf/nginx.conf, and would undo whatever is changed there");
        expect(["/home/ana/conf/web/shop.com/nginx.conf", "/home/dokku/shop/nginx.conf", "/etc/nginx-rc/conf.d/shop.conf", "/etc/nginx/conf.d/users/ana/shop.conf"].every((file) => whoseElse(file, "") !== "")).toBe(true);
        expect(["/etc/nginx/conf.d/shop.conf", "/home/ana/shop/nginx.conf"].map((file) => whoseElse(file, ""))).toEqual(["", ""]);
    });
});

describe("a place", () => {
    it("is the same by each of the machine's own names", () => {
        const place = (said: string) => placeFrom(said);
        expect(isSamePlace(place("http://localhost:3000"), place("http://127.0.0.1:3000"))).toBe(true);
        expect(isSamePlace(place("http://localhost:3000"), place("http://localhost:3001"))).toBe(false);
        expect(isSamePlace(place("http://localhost:3000"), place("http://10.0.0.5:3000"))).toBe(false);
        expect(isSamePlace(placeOf("http", "unix:/run/a.sock"), placeOf("http", "unix:/run/a.sock"))).toBe(true);
        expect(isSamePlace(placeOf("http", "unix:/run/a.sock"), placeOf("http", "unix:/run/b.sock"))).toBe(false);
        expect(isSamePlace(null, null)).toBe(false);
    });

    it("has a name of its own on the machine, and a sign", () => {
        expect(ownName("shop.com:8443")).toBe("cantic-maze-shop.com_8443");
        expect(signOf("shop.com")).toEqual({ folder: "/run/cantic-maze-shop.com", file: "here" });
    });
});

it("a pattern of a web server is read as one of JavaScript's", () => {
    expect(patternOf("(?i)^/A", false)?.test("/a")).toBe(true);
    expect(patternOf("^(?P<who>a+)$", false)?.exec("aa")?.groups?.who).toBe("aa");
    expect(patternOf("^/a$", true)?.test("/A")).toBe(true);
    expect(patternOf("(?>a|b)", false)).toBeNull();
});
