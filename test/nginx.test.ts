// The settings of nginx as people have them on a Linux server: where a website is handed over is found the way nginx finds it, the plugin is put in between with the website itself as the spare, and
// all of it comes out again to the letter. What nginx itself makes of these is tried on real servers before each release.

import { describe, expect, it } from "vitest";

import { filesSaid, includesSaid, nginxFor } from "../src/nginx.js";
import { type Handing, isNot, type Not, takenOut } from "../src/webserver.js";

const MAIN = "/etc/nginx/nginx.conf";
const SITE = "/etc/nginx/sites-enabled/shop";
/** What every nginx on Debian and Ubuntu begins with. */
const USUAL = `user www-data;
worker_processes auto;
events { worker_connections 768; }
http {
    include /etc/nginx/mime.types;
    map $http_upgrade $connection_upgrade { default upgrade; '' close; }
    include /etc/nginx/conf.d/*.conf;
    include /etc/nginx/sites-enabled/*;
}
`;
const PARAMS = "proxy_set_header Host $http_host;\nproxy_set_header X-Real-IP $remote_addr;\nproxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\nproxy_set_header X-Forwarded-Proto $scheme;\n";
const PORT = 21234;

const all = (site: string, more: Record<string, string> = {}): Record<string, string> => ({ [MAIN]: USUAL, "/etc/nginx/mime.types": "types { text/html html; }", "/etc/nginx/proxy_params": PARAMS, [SITE]: site, ...more });
const asked = (files: Record<string, string>, host = "shop.com", port = 0): Handing | Not => nginxFor({ main: MAIN, files: Object.keys(files), read: (file) => files[file] ?? null }, host, port);
/** What it does for a website. */
function handing(site: string, more: Record<string, string> = {}, host = "shop.com", port = 0): Handing {
    const found = asked(all(site, more), host, port);
    if (isNot(found)) {
        throw new Error(`it is turned down: ${found.whyNot}`);
    }
    return found;
}
/** Why it is turned down. */
function not(site: string, more: Record<string, string> = {}, host = "shop.com"): Not {
    const found = asked(all(site, more), host);
    if (!isNot(found)) {
        throw new Error("it is not turned down");
    }
    return found;
}
/** What the website's file says with the plugin in it. That comes out again to the letter, from every file. */
function put(site: string, more: Record<string, string> = {}, host = "shop.com"): string {
    const files = all(site, more);
    const changed = handing(site, more, host).withMaze(PORT, host);
    for (const [file, text] of changed) {
        expect(takenOut(text, host), file).toEqual({ text: files[file], isWhole: true });
    }
    return changed.get(SITE) ?? [...changed.values()].join("\n");
}

const server = (inner: string, listen = "listen 80;"): string => `server {\n    ${listen}\n    server_name shop.com www.shop.com;\n${inner}\n}\n`;
const slash = (inner: string): string => server(`    location / {\n${inner}\n    }`);

describe("a website behind nginx", () => {
    it("gets the plugin in front, and itself as the spare", () => {
        expect(put(slash("        proxy_pass http://127.0.0.1:3000;\n        proxy_set_header Host $host;\n        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;"))).toBe(`# Cantic Maze for shop.com begins.
# It looks at every visitor first. Whenever it is not there, nginx sends them straight to your website.
upstream cantic_maze_21234 {
    server 127.0.0.1:21234 max_fails=0;
    server 127.0.0.1:3000 max_fails=0 backup;
}
# Cantic Maze for shop.com ends.
server {
    listen 80;
    server_name shop.com www.shop.com;
    location / {
        # Cantic Maze for shop.com begins. Before: proxy_pass http://127.0.0.1:3000;
        proxy_pass http://cantic_maze_21234;
        proxy_next_upstream error;
        proxy_redirect http://127.0.0.1:3000/ /;
        # Cantic Maze for shop.com ends.
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
`);
    });

    it("hears the name that it has heard until now, where nothing is said of it", () => {
        const text = put(slash("        proxy_pass http://127.0.0.1:8000;"));
        expect(text).toContain("        proxy_set_header Host 127.0.0.1:8000;\n        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n");
        // At the usual port nginx leaves that out, and at a file it says "localhost".
        expect(put(slash("        proxy_pass http://app.internal:80;"))).toContain("proxy_set_header Host app.internal;");
        expect(put(slash("        proxy_pass http://unix:/run/shop.sock;"))).toContain("proxy_set_header Host localhost;");
        expect(put(slash("        proxy_pass http://127.0.0.1:8000;\n        proxy_set_header Host $proxy_host;"))).toMatch(/Before: proxy_set_header Host \$proxy_host;\n\s+proxy_set_header Host 127\.0\.0\.1:8000;/);
    });

    it("hears the headers that are said for all of it further out", () => {
        const text = put(server("    proxy_set_header Host $host;\n    proxy_set_header X-Thing yes;\n    location / {\n        proxy_pass http://127.0.0.1:8000;\n    }"));
        // nginx takes them all from one place. One of ours in there, and those from further out would count no more.
        expect(text).toContain("        proxy_set_header Host $host;\n        proxy_set_header X-Thing yes;\n        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n");
        const own = put(server(`    ${PARAMS.trim().replaceAll("\n", "\n    ")}\n    location / {\n        proxy_pass http://127.0.0.1:8000;\n    }`));
        expect(own.split("\n").slice(15, 22)).toEqual(["        # Cantic Maze for shop.com begins. Before: proxy_pass http://127.0.0.1:8000;", "        proxy_pass http://cantic_maze_21234;", "        proxy_next_upstream error;", "        proxy_redirect http://127.0.0.1:8000/ /;", "        # Cantic Maze for shop.com ends.", "    }", "}"]);
    });

    it("is told who its visitors are, also where nginx has said so in a way of its own", () => {
        // An X-Real-IP alone tells the plugin of the visitor, and nothing of whether anybody stands in front of nginx.
        expect(put(slash("        proxy_pass http://127.0.0.1:3000;\n        proxy_set_header Host $host;\n        proxy_set_header X-Real-IP $remote_addr;"))).toContain("        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n        # Cantic Maze for shop.com ends.");
        expect(put(slash("        proxy_pass http://127.0.0.1:3000;\n        proxy_set_header Host $host;\n        proxy_set_header X-Forwarded-For $remote_addr;"))).not.toContain("$proxy_add_x_forwarded_for");
    });

    it("keeps the way in which it was sent to its own place", () => {
        expect(put(slash("        proxy_pass http://127.0.0.1:3000/shop/;\n        proxy_set_header Host $host;"))).toMatch(/proxy_pass http:\/\/cantic_maze_21234\/shop\/;[^]*proxy_redirect http:\/\/127\.0\.0\.1:3000\/shop\/ \/;/);
        // What its owner says of that counts.
        expect(put(slash("        proxy_pass http://127.0.0.1:3000;\n        proxy_redirect off;"))).not.toContain("proxy_redirect http");
        expect(put(slash("        proxy_pass http://127.0.0.1:3000;\n        proxy_redirect default;"))).toMatch(/Before: proxy_redirect default;\n\s+proxy_redirect http:\/\/127\.0\.0\.1:3000\/ \/;/);
        // With nothing but a name to go by, as with a file to listen at, nginx changes nothing either.
        expect(put(slash("        proxy_pass http://unix:/run/shop.sock;"))).not.toContain("proxy_redirect");
    });

    it("is asked itself only where the plugin is not there, and not where it answers with something bad", () => {
        const text = put(slash("        proxy_pass http://127.0.0.1:3000;\n        proxy_next_upstream error timeout http_502;"));
        expect(text).toMatch(/Before: proxy_next_upstream error timeout http_502;\n\s+proxy_next_upstream error;/);
        expect(text.match(/proxy_next_upstream error;/g)).toHaveLength(1);
    });

    it("is still asked where nginx may only try so many", () => {
        const tries = (most: string, to = "127.0.0.1:3000"): string => slash(`        proxy_next_upstream_tries ${most};\n        proxy_pass http://${to};`);
        expect(put(tries("1"))).toMatch(/Before: proxy_next_upstream_tries 1;\n\s+proxy_next_upstream_tries 2;/);
        // By a name nginx takes each of its addresses for a server, and "localhost" has two.
        for (const most of ["1", "2"]) {
            expect(put(tries(most, "localhost:3000"))).toMatch(new RegExp(`Before: proxy_next_upstream_tries ${most};\\n\\s+proxy_next_upstream_tries 3;`));
        }
        for (const site of [tries("2"), tries("0"), tries("3", "localhost:3000")]) {
            expect(put(site), site).not.toContain("Before: proxy_next_upstream_tries");
        }
        // What is said further out for all of it is said anew for the website alone.
        const further = put(server("    proxy_next_upstream_tries 1;\n    location / {\n        proxy_pass http://127.0.0.1:3000;\n    }"));
        expect(further).toContain("    proxy_next_upstream_tries 1;\n    location / {\n");
        expect(further).toMatch(/proxy_pass http:\/\/cantic_maze_21234;\n\s+proxy_next_upstream error;\n\s+proxy_next_upstream_tries 2;\n/);
        expect(put(`upstream app {\n    server 127.0.0.1:3000;\n}\n${tries("1", "app")}`)).toContain("        proxy_next_upstream_tries 2;\n");
    });

    it("has the plugin in its own group of servers where it has one", () => {
        const site = `upstream app {
  server unix:/home/deploy/shop/tmp/sockets/puma.sock fail_timeout=0;
  keepalive 32;
}
server {
  listen 443 ssl http2;
  server_name shop.com;
  try_files $uri/index.html $uri @app;
  location @app {
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header Host $http_host;
    proxy_redirect off;
    proxy_pass http://app;
  }
}
`;
        expect(handing(site)).toMatchObject({ place: "unix:/home/deploy/shop/tmp/sockets/puma.sock", doors: [{ host: "127.0.0.1", port: 443, isTls: true, saysWho: false }], user: "www-data", called: "", beside: [] });
        expect(put(site)).toBe(
            site
                .replace("  server unix:/home/deploy/shop/tmp/sockets/puma.sock fail_timeout=0;\n", "  # Cantic Maze for shop.com begins. Before: server unix:/home/deploy/shop/tmp/sockets/puma.sock fail_timeout=0;\n  server 127.0.0.1:21234 max_fails=0;\n  server unix:/home/deploy/shop/tmp/sockets/puma.sock fail_timeout=0 max_fails=0 backup;\n  # Cantic Maze for shop.com ends.\n")
                .replace("    proxy_pass http://app;\n", "    # Cantic Maze for shop.com begins. Before: proxy_pass http://app;\n    proxy_pass http://app;\n    proxy_next_upstream error;\n    # Cantic Maze for shop.com ends.\n"),
        );
    });

    it("tells which files say where the website listens, though nothing of ours is in them", () => {
        const [site, group] = [slash("        proxy_pass http://app;"), "/etc/nginx/conf.d/app.conf"];
        const shared = { [group]: "upstream app { server 127.0.0.1:3000; }\n", "/etc/nginx/sites-enabled/other": "server { server_name other.com; location / { proxy_pass http://app; } }\n" };
        const { saysWhere, withMaze } = handing(site, shared);
        expect([saysWhere, [...withMaze(PORT, "shop.com").keys()]]).toEqual([[group], [SITE]]);
        // A group that nobody else goes to has ours in it, and one that is not in any file says nothing.
        expect(handing(site, { [group]: shared[group] }).saysWhere).toEqual([]);
        expect(handing(slash("        proxy_pass http://127.0.0.1:3000;")).saysWhere).toEqual([]);
    });

    it("gets a group of its own where another website shares the one that it has", () => {
        const site = `upstream app { server 127.0.0.1:3000 weight=2 max_fails=3; keepalive 8; }\n${slash("        proxy_pass http://app;\n        proxy_set_header Host $host;")}server { listen 80; server_name other.com; location / { proxy_pass http://app; } }\n`;
        const text = put(site);
        expect(text).toContain("upstream cantic_maze_21234 {\n    server 127.0.0.1:21234 max_fails=0;\n    server 127.0.0.1:3000 max_fails=0 backup;\n    keepalive 8;\n}");
        expect(text).toContain("server_name other.com; location / { proxy_pass http://app; }");
        // Where nginx sends each visitor to the same server each time there is no spare either.
        expect(put(`upstream app { ip_hash; server 127.0.0.1:3000; }\n${slash("        proxy_pass http://app;")}`)).toContain("upstream cantic_maze_21234 {");
    });

    it("may stand on one line", () => {
        const site = "server { listen 80; server_name shop.com; location / { proxy_pass http://127.0.0.1:8000/; } }\n";
        const text = [...handing(site).withMaze(PORT, "shop.com").values()][0];
        expect(text).toContain("server { listen 80; server_name shop.com; location / { \n# Cantic Maze for shop.com begins. Before: proxy_pass http://127.0.0.1:8000/;\nproxy_pass http://cantic_maze_21234/;\n");
        // What comes out is the same but for where the lines end.
        const { text: back, isWhole } = takenOut(text, "shop.com");
        expect([isWhole, back.replace(/\s+/g, " ")]).toEqual([true, site.replace(/\s+/g, " ")]);
    });

    it("may be handed over from within a condition, where nginx takes no other word", () => {
        const site = slash("      if (!-f $request_filename) {\n        proxy_pass http://127.0.0.1:8080;\n        break;\n      }");
        const text = put(site);
        expect(text).toContain("      if (!-f $request_filename) {\n        # Cantic Maze for shop.com begins. Before: proxy_pass http://127.0.0.1:8080;\n        proxy_pass http://cantic_maze_21234;\n        # Cantic Maze for shop.com ends.\n        break;\n");
        expect(text).toContain("    location / {\n        # Cantic Maze for shop.com begins.\n        proxy_next_upstream error;\n        proxy_redirect http://127.0.0.1:8080/ /;\n        proxy_set_header Host 127.0.0.1:8080;\n");
    });

    it("is told each thing once where a condition and the rest go the same way", () => {
        const post = "        if ($request_method = POST) {\n            proxy_pass http://127.0.0.1:3000;\n        }";
        const pass = "        proxy_pass http://127.0.0.1:3000;";
        for (const inner of [`${post}\n${pass}`, `${pass}\n${post}`]) {
            const text = put(slash(inner));
            for (const line of ["proxy_next_upstream error;", "proxy_set_header Host 127.0.0.1:3000;", "proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;", "proxy_redirect http://127.0.0.1:3000/ /;"]) {
                expect(text.split(line), `${line} in\n${text}`).toHaveLength(2);
            }
            expect(text.match(/proxy_pass http:\/\/cantic_maze_21234;/g)).toHaveLength(2);
        }
        // Where the website sends somebody to its own place, a condition goes by what is around it. So does whatever is further in.
        const text = put(server(`    location /shop/ {\n${post}\n        proxy_pass http://127.0.0.1:3000/v1/;\n        location /shop/new/ {\n            proxy_pass http://127.0.0.1:3000/v2/;\n        }\n    }\n    location / {\n${pass}\n    }`));
        expect([...text.matchAll(/proxy_redirect (.+);/g)].map(([, said]) => said)).toEqual(["http://127.0.0.1:3000/v1/ /shop/", "http://127.0.0.1:3000/ /"]);
        // Only those words of its owner's that mean the same address say something else.
        expect(put(slash("        proxy_pass http://127.0.0.1:3000;\n        proxy_redirect default;\n        proxy_redirect http://old.shop.com/ /;"))).toMatch(/proxy_redirect http:\/\/127\.0\.0\.1:3000\/ \/;\n[^\n]+ends\.\n\s+proxy_redirect http:\/\/old\.shop\.com\/ \/;/);
    });

    it("may share a place with somebody else, who hears what they have heard until now", () => {
        const beta = (more: string, elsewhere = "http://127.0.0.1:3001"): string => slash(`        if ($cookie_beta) {\n            proxy_pass ${elsewhere};\n        }\n${more}        proxy_pass http://127.0.0.1:3000;`);
        const HEADERS = "        proxy_set_header Host $host;\n        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n";
        const text = put(beta(HEADERS));
        expect(text).toContain("            proxy_pass http://127.0.0.1:3001;\n");
        expect(text).toContain("        proxy_pass http://cantic_maze_21234;\n");
        // What nginx tells both of them by itself is each one's own name, and there is only one place to say it at.
        const why = (elsewhere: string) => ({ whyNot: `one place in ${SITE} also hands visitors to ${elsewhere}, which would be told what is meant for this website` });
        expect(not(beta(""))).toEqual(why("http://127.0.0.1:3001"));
        // As it is with the service that shows its pages to search engines.
        const seen = slash(`        proxy_set_header X-Prerender-Token abc;\n        if ($prerender = 1) {\n            proxy_pass http://$prerender;\n        }\n        if (!-f $request_filename) {\n            proxy_pass http://127.0.0.1:3000;\n        }`);
        expect(not(seen)).toEqual(why("http://$prerender"));
        expect(not(seen.replace("!-f $request_filename", "$prerender = 0"))).toEqual({ whyNot: "whether nginx hands somebody over depends on a condition there (if ($prerender = 1))", root: "" });
        // Of several servers nginx tries the next one where one is too slow.
        const two = "upstream beta { server 127.0.0.1:3001; server 127.0.0.1:3002; }\n";
        expect(not(`${two}${beta(HEADERS, "http://beta")}`)).toEqual(why("http://beta"));
        expect(put(`${two}${beta(`${HEADERS}        proxy_next_upstream error;\n`, "http://beta")}`), "it is told so already").toContain("proxy_pass http://cantic_maze_21234;");
        // Further in, whoever says everything of their own hears nothing of it.
        const inner = (more: string): string => slash(`        proxy_pass http://127.0.0.1:3000;\n        location /api/ {\n${more}            proxy_pass http://127.0.0.1:9000;\n        }`);
        expect(not(inner(""))).toEqual(why("http://127.0.0.1:9000"));
        expect(put(inner("            proxy_set_header Host $host;\n"))).toContain("            proxy_pass http://127.0.0.1:9000;\n");
    });

    it("has nothing said twice where several places read the same file", () => {
        const SNIPPET = "/etc/nginx/snippets/shop.conf";
        const both = (first: string, second: string): string => `server { listen 80; server_name shop.com;${first} include snippets/shop.conf; }\nserver { listen 443 ssl; server_name shop.com;${second} include snippets/shop.conf; }\n`;
        const shop = { [SNIPPET]: "location / {\n    proxy_pass http://127.0.0.1:3000;\n}\n" };
        const text = handing(both("", ""), shop).withMaze(PORT, "shop.com").get(SNIPPET) ?? "";
        expect(text.match(/proxy_pass http:\/\/cantic_maze_21234;/g)).toHaveLength(1);
        // What each of them hears is said further out, and not the same.
        const [http, https] = ["http", "https"].map((scheme) => ` proxy_set_header X-Forwarded-Proto ${scheme};`);
        expect(not(both(http, https), shop)).toEqual({ whyNot: `nginx goes by the same lines of ${SNIPPET} for several ways to it, and they would have to say something else for each` });
        expect(handing(both(https, https), shop).withMaze(PORT, "shop.com").get(SNIPPET)).toContain("proxy_set_header X-Forwarded-Proto https;");
        // The same place by two of its names, from within conditions: there is only one name to be told.
        const named = slash(["!-f $request_filename", "$is_new"].map((what, nth) => `        if (${what}) {\n            proxy_pass http://${["127.0.0.1", "localhost"][nth]}:3000;\n        }`).join("\n"));
        expect(not(named)).toEqual({ whyNot: `nginx goes by the same lines of ${SITE} for several ways to it, and they would have to say something else for each` });
    });

    it("has every way to it go by the plugin, and what goes elsewhere is named", () => {
        const site = server(`    location / {
        proxy_pass http://127.0.0.1:8000;
    }
    location /api/ {
        proxy_pass http://127.0.0.1:9000;
    }
    location ~* \\.(js|css)$ {
        proxy_pass http://localhost:8000;
        expires 30d;
    }
    location = /signed-in {
        internal;
        proxy_pass http://127.0.0.1:8000/session;
    }`);
        expect(handing(site).beside).toEqual(["/api/ goes to http://127.0.0.1:9000"]);
        const text = put(site);
        expect(text.match(/proxy_pass http:\/\/cantic_maze_21234;/g)).toHaveLength(2);
        expect(text).toContain("        proxy_pass http://127.0.0.1:9000;\n");
        // What nginx asks on its own account goes where it went.
        expect(text).toContain("        proxy_pass http://127.0.0.1:8000/session;\n");
    });
});

describe("the server block that nginx takes for a name", () => {
    const one = (names: string, port: number, listen = "listen 80;"): string => `server { ${listen} server_name ${names}; location / { proxy_pass http://127.0.0.1:${port}; } }\n`;
    const portFor = (site: string, host: string): string => handing(site, {}, host).place.split(":")[2];

    it("is the one with the whole name, then the longest with a star, then a pattern", () => {
        const site = one("*.shop.com", 1) + one("a.shop.com", 2) + one("*.b.shop.com", 3) + one("shop.*", 4) + one("~^(?<who>\\w+)\\.pattern\\.org$", 5) + one(".both.org", 6);
        expect([["a.shop.com", "2"], ["z.shop.com", "1"], ["x.b.shop.com", "3"], ["shop.net", "4"], ["ana.pattern.org", "5"], ["both.org", "6"], ["www.both.org", "6"]].map(([host, port]) => [host, portFor(site, host) === port])).toEqual(["a.shop.com", "z.shop.com", "x.b.shop.com", "shop.net", "ana.pattern.org", "both.org", "www.both.org"].map((host) => [host, true]));
    });

    it("is the first one at a door where nobody has the name, and only if it says nothing of whose it is", () => {
        expect(portFor(one("_", 7, "listen 80 default_server;"), "shop.com")).toBe("7");
        expect(portFor("server { listen 80; location / { proxy_pass http://127.0.0.1:8; } }", "shop.com")).toBe("8");
        expect(not(one("other.com", 1), {}, "shop.com")).toEqual({ whyNot: "nginx knows no website by the name shop.com", isUnknown: true, names: ["other.com"] });
        expect(not("server { listen 80; server_name other.com; return 444; }")).toMatchObject({ isUnknown: true });
    });

    it("is the one that hands somebody over, and not the one that only sends them to HTTPS", () => {
        const site = `server {\n    listen 80;\n    listen [::]:80;\n    server_name shop.com;\n    return 301 https://$host$request_uri;\n}\n${server("    location / {\n        proxy_pass http://127.0.0.1:3000;\n    }", "listen 443 ssl; # managed by Certbot")}`;
        expect(handing(site).doors).toEqual([{ host: "127.0.0.1", port: 443, isTls: true, saysWho: false }]);
        expect(put(site)).toContain("return 301 https://$host$request_uri;\n}\n# Cantic Maze for shop.com begins.\n");
    });

    it("may be asked at a port, or only by whoever says who the visitor is", () => {
        const site = one("shop.com", 1) + one("shop.com", 2, "listen 8443 ssl;");
        expect([80, 8443].map((port) => handing(site, {}, "shop.com", port).place)).toEqual(["http://127.0.0.1:1", "http://127.0.0.1:2"]);
        expect(handing(one("shop.com", 1, "listen 10.0.0.5:8080 proxy_protocol; listen unix:/run/nginx.sock;")).doors).toEqual([{ host: "10.0.0.5", port: 8080, isTls: false, saysWho: true }]);
        expect(handing(one("shop.com", 1, "listen [::]:443 ssl; listen 443 quic;")).doors).toEqual([{ host: "::1", port: 443, isTls: true, saysWho: false }]);
    });
});

describe("the place in the settings where nginx hands somebody over", () => {
    it("is found as nginx finds it: exact, the longest, and patterns before that", () => {
        const at = (site: string): string => handing(site).place;
        expect(at(server("    location / { proxy_pass http://127.0.0.1:1; }\n    location ~ ^/ { proxy_pass http://127.0.0.1:2; }"))).toBe("http://127.0.0.1:2");
        expect(at(server("    location ^~ / { proxy_pass http://127.0.0.1:1; }\n    location ~ ^/ { proxy_pass http://127.0.0.1:2; }"))).toBe("http://127.0.0.1:1");
        expect(at(server("    location / { location /can { proxy_pass http://127.0.0.1:3; } proxy_pass http://127.0.0.1:1; }"))).toBe("http://127.0.0.1:3");
        expect(at(server("    location / { try_files $uri @app; }\n    location @app { proxy_pass http://127.0.0.1:4; }"))).toBe("http://127.0.0.1:4");
        expect(at(server("    location / { error_page 404 = @app; }\n    location @app { proxy_pass http://127.0.0.1:5; }"))).toBe("http://127.0.0.1:5");
    });

    it("may go on with what somebody has asked for", () => {
        for (const [said, pass] of [["http://127.0.0.1:3000$request_uri", "http://cantic_maze_21234$request_uri"], ["http://app.internal$uri", "http://cantic_maze_21234$uri"], ["http://127.0.0.1:3000$1$is_args$args", "http://cantic_maze_21234$1$is_args$args"]]) {
            const text = put(slash(`        proxy_pass ${said};`));
            expect(text).toContain(`        proxy_pass ${pass};\n`);
            // nginx changes no way back by itself then.
            expect(text).not.toContain("proxy_redirect");
        }
    });

    it("is read with what is included, and changed in the file where it stands", () => {
        const more = { "/etc/nginx/snippets/shop.conf": "location / {\n    include proxy_params;\n    proxy_pass http://127.0.0.1:3000;\n}\n" };
        const site = server("    include snippets/shop.conf;");
        const changed = handing(site, more).withMaze(PORT, "shop.com");
        expect([...changed.keys()]).toEqual(["/etc/nginx/snippets/shop.conf", SITE].sort((one, other) => [...changed.keys()].indexOf(one) - [...changed.keys()].indexOf(other)));
        expect(changed.get("/etc/nginx/snippets/shop.conf")).toContain("    proxy_pass http://cantic_maze_21234;\n");
        expect(changed.get(SITE)).toContain("upstream cantic_maze_21234 {");
        // With another website in the same file nobody can say any more whose visitors they are.
        expect(not(`${site}server { listen 80; server_name other.com; include snippets/shop.conf; }`, more).whyNot).toBe("another website includes the same file (/etc/nginx/snippets/shop.conf), and would get the plugin as well");
    });

    it("is read as nginx writes it: quotes, brackets, remarks and patterns", () => {
        expect(handing(`# a } in a remark\nserver { listen 80; server_name "shop.com"; set $one "a;b{c}"; add_header X-One 'it''s; fine'; location ~ "^/(?<rest>.{0,40})$" { proxy_pass http://127.0.0.1:3000; } }`).place).toBe("http://127.0.0.1:3000");
        expect(handing(server("    set $app 1;\n    location ~ ^/\\w+\\$$ { return 404; }\n    location / { set $two ${app}2; proxy_pass http://127.0.0.1:3000; }")).place).toBe("http://127.0.0.1:3000");
    });

    it("is not looked for in files that nginx does not read", () => {
        const files = { ...all(slash("        proxy_pass http://127.0.0.1:3000;")), "/etc/nginx/sites-enabled/.shop.swp": "}}}" };
        expect(isNot(asked(files))).toBe(false);
    });
});

describe("a website that nothing can be put in front of here", () => {
    it.each([
        ["in PHP", server("    root /var/www/shop;\n    location / { try_files $uri /index.php?$query_string; }\n    location ~ \\.php$ { fastcgi_pass unix:/run/php/php-fpm.sock; }"), { whyNot: "it runs on PHP, and nginx hands it over by FastCGI", root: "/var/www/shop", isPhp: true }],
        ["only files", server("    root /var/www/shop;\n    location / { try_files $uri /index.html; }"), { whyNot: "nginx answers with files alone, and there is no program behind it", root: "/var/www/shop", isFiles: true }],
        ["mostly files", server("    root /srv/dist;\n    location / { try_files $uri /index.html; }\n    location /api/ { proxy_pass http://127.0.0.1:8000; }"), { whyNot: "nginx answers with files for most of it, and hands only some addresses over (to http://127.0.0.1:8000)", root: "/srv/dist", isFiles: false }],
        ["handed over in another way", slash("        uwsgi_pass unix:/tmp/shop.sock;"), { whyNot: "nginx hands it over by uwsgi, and not by HTTP", root: "" }],
        ["with Passenger", server("    root /srv/shop/public;\n    passenger_enabled on;"), { whyNot: "nginx hands it over by Passenger, and not by HTTP", root: "/srv/shop/public" }],
        ["at several servers", `upstream app { server 127.0.0.1:1; server 127.0.0.1:2; }\n${slash("        proxy_pass http://app;")}`, { whyNot: "nginx shares its visitors out among 2 servers (upstream app)" }],
        ["at a place that is only known later", slash("        proxy_pass $service_url;"), { whyNot: "where nginx hands it to is only known while it runs (proxy_pass $service_url)" }],
        ["at a place with a name that is only known later", slash("        proxy_pass http://app-$host:80;"), { whyNot: "where nginx hands it to is only known while it runs (proxy_pass http://app-$host:80)" }],
        ["over HTTPS", slash("        proxy_pass https://127.0.0.1:8443;"), { whyNot: "nginx speaks HTTPS with it there (https://127.0.0.1:8443), and could not send visitors on by itself whenever Cantic Maze is not there" }],
        ["with pages that are kept for everybody whatever they say", slash("        proxy_cache shop;\n        proxy_ignore_headers Cache-Control;\n        proxy_pass http://127.0.0.1:3000;"), { whyNot: "nginx keeps its pages whatever they say of that (proxy_ignore_headers Cache-Control), and would show everybody what is only meant for somebody who is locked out" }],
        ["with settings of a program's", `# This file is managed by Ansible, do not edit\n${slash("        proxy_pass http://127.0.0.1:3000;")}`, { whyNot: `another program writes ${SITE} ("This file is managed by Ansible, do not edit"), and would undo whatever is changed there` }],
        ["with a program in the settings", server("    content_by_lua_block { ngx.say('}') }"), { whyNot: `${SITE} has a program of its own in it (content_by_lua_block)` }],
        ["with settings that are cut off", "server { listen 80;", { whyNot: `${SITE} is not written as nginx has it` }],
        ["with a pattern that is not known here", server("    location ~ ^/(?>a|b)$ { return 404; }\n    location / { proxy_pass http://127.0.0.1:3000; }"), { whyNot: `${SITE} has a pattern in it that is not known here (^/(?>a|b)$)` }],
    ])("is %s", (_kind, site, why) => {
        expect(not(site)).toEqual(why);
    });

    it("is one whose settings another one goes by as well, where these would have to say something else", () => {
        const SNIPPET = "/etc/nginx/snippets/proxy.conf";
        const other = "server { listen 80; server_name other.com; location / { include snippets/proxy.conf; proxy_pass http://127.0.0.1:9000; } }\n";
        const mine = slash("        include snippets/proxy.conf;\n        proxy_pass http://127.0.0.1:3000;");
        const why = `${SNIPPET} is included in other places as well, and they would be changed with it`;
        for (const line of ["proxy_set_header Host $proxy_host;", "proxy_redirect default;"]) {
            expect(not(`${mine}${other}`, { [SNIPPET]: `${line}\n` }), line).toEqual({ whyNot: why });
            // By itself it may have it changed, and not where something else of the same website goes by it.
            expect(put(mine, { [SNIPPET]: `${line}\n` })).toContain("cantic_maze_21234");
            expect(not(mine.replace(/\n\}\n$/, "\n    location /api/ { include snippets/proxy.conf; proxy_pass http://127.0.0.1:9000; }\n}\n"), { [SNIPPET]: `${line}\n` }), line).toEqual({ whyNot: why });
        }
        // What can stay as it is stays, whoever goes by it.
        expect(put(`${mine}${other}`, { [SNIPPET]: PARAMS })).toContain("proxy_pass http://cantic_maze_21234;");
        // What is to be tried at the next server says nothing to somebody who has only one.
        const trying = { [SNIPPET]: "proxy_next_upstream error timeout http_503;\nproxy_next_upstream_tries 1;\n" };
        const at = (place: string, ahead = ""): string => `${ahead}${mine}${other.replace("http://127.0.0.1:9000", place)}`;
        const beta = (servers: string): string => `upstream beta { ${servers} }\n`;
        for (const site of [at("http://127.0.0.1:9000"), at("http://localhost:9000"), at("http://unix:/run/other.sock"), at("http://beta", beta("server 10.0.0.7:80;"))]) {
            expect(handing(site, trying).withMaze(PORT, "shop.com").get(SNIPPET), site).toMatch(/Before: proxy_next_upstream error timeout http_503;\n *proxy_next_upstream error;\n[^]*Before: proxy_next_upstream_tries 1;\n *proxy_next_upstream_tries 2;\n/);
        }
        for (const site of [at("http://beta", beta("server 10.0.0.7:80; server 10.0.0.8:80;")), at("http://other.internal"), at("$where")]) {
            expect(not(site, trying), site).toEqual({ whyNot: why });
        }
        // The same where all of nginx goes by that file.
        const everywhere = (more: string): Handing | Not => asked({ ...all(at("http://127.0.0.1:9000", more), trying), [MAIN]: USUAL.replace("http {\n", "http {\n    include snippets/proxy.conf;\n") });
        expect(isNot(everywhere(""))).toBe(false);
        expect(everywhere(`${beta("server 10.0.0.7:80; server 10.0.0.8:80;")}server { listen 80; server_name third.com; location / { proxy_pass http://beta; } }\n`)).toEqual({ whyNot: why });
        // One that has the plugin in front as well has two servers by that, and is to try the next one just like this.
        const both = all(at("http://127.0.0.1:9000"), trying);
        const second = asked(both, "other.com") as Handing;
        const [name, its] = ["other.com", second.withMaze(PORT + 1, "other.com")];
        const now = { ...both, ...Object.fromEntries(its) };
        expect(now[SNIPPET]).toContain(`for ${name} begins. Before: proxy_next_upstream error timeout http_503;`);
        expect(isNot(asked(now)), "it is told so already").toBe(false);
        const first = Object.fromEntries((asked(now) as Handing).withMaze(PORT, "shop.com"));
        const theirs = Object.fromEntries(Object.entries({ ...now, ...first }).map(([file, text]) => [file, takenOut(text, name).text]));
        expect(isNot(asked(theirs, name)), "and so it is brought up to date").toBe(false);
        // And a program that writes it would undo what is changed in there.
        expect(not(mine, { [SNIPPET]: "# Ansible managed\nproxy_next_upstream error timeout;\n" }).whyNot).toContain(`another program writes ${SNIPPET}`);
    });

    it("is one by whose name nginx finds somebody else as well, who would find nobody any more", () => {
        const elsewhere = (inner: string): string => `server { listen 80; server_name other.com; ${inner} }\n`;
        const mine = (at = "http://localhost:3000"): string => slash(`        proxy_pass ${at};`);
        const why = (said: string): Not => ({ whyNot: `nginx also goes by the name of your website in "${said}" (${SITE}), and would not find it any more with Cantic Maze in between. Write 127.0.0.1 in the place of localhost there, have nginx read it, and run this again` });
        // nginx looks up what stands there by itself, and these get by on that.
        for (const late of ["http://localhost:3000$request_uri", "http://localhost:3000/v1/$1"]) {
            const site = `${mine()}${elsewhere(`location ~ ^/(.*) { proxy_pass ${late}; }`)}`;
            expect(not(site), late).toEqual(why(`proxy_pass ${late}`));
            // Not where it is an address, or a group, or another place, or where somebody else has nginx look it up as well.
            expect(put(site.replaceAll("localhost", "127.0.0.1"))).toContain("proxy_pass http://cantic_maze_21234;");
            expect(put(site.replace(late, late.replace("3000", "3001")))).toContain("proxy_pass http://cantic_maze_21234;");
            expect(put(`${site}${elsewhere("location / { proxy_pass http://localhost:3000; }")}`)).toContain("proxy_pass http://cantic_maze_21234;");
        }
        expect(put(`upstream app {\n    server localhost:3000;\n}\n${mine("http://app")}${elsewhere("location / { proxy_pass http://app$request_uri; }")}`)).toContain("proxy_pass http://cantic_maze_21234;");
        // Its own ways to the website all go by the plugin, and only what nginx asks by itself does not.
        expect(put(server("    location / {\n        proxy_pass http://localhost:3000;\n    }\n    location /api {\n        proxy_pass http://localhost:3000$request_uri;\n    }"))).toContain("proxy_pass http://cantic_maze_21234$request_uri;");
        const session = (pass: string): string => server(`    location / {\n        auth_request /in;\n        proxy_pass http://localhost:3000;\n    }\n    location = /in {\n        internal;\n        proxy_pass ${pass};\n    }`);
        expect(not(session("http://localhost:3000/in$is_args$args"))).toEqual(why("proxy_pass http://localhost:3000/in$is_args$args"));
        expect(put(session("http://localhost:3000/in"))).toContain("proxy_pass http://localhost:3000/in;");
        // The name may be in a word of its own.
        for (const [said, pass] of [['set $up "http://localhost:3000"', "$up"], ["set $up localhost:3000", "http://$up"], ["set $up localhost", "http://$up:3000$request_uri"]]) {
            expect(not(`${mine()}${elsewhere(`location / { ${said}; proxy_pass ${pass}; }`)}`), said).toEqual(why(said.replaceAll('"', "")));
            expect(put(`${mine()}${elsewhere(`location / { ${said}; proxy_pass http://127.0.0.1:9000; }`)}`), "which nobody goes by").toContain("proxy_pass http://cantic_maze_21234;");
        }
        expect(not(`map $host $up { default localhost:3000; }\n${mine()}${elsewhere("location / { proxy_pass http://$up; }")}`)).toEqual(why("default localhost:3000"));
        expect(put(`map $host $up { default notlocalhost; localhost 10.0.0.7; }\n${mine()}${elsewhere("location / { proxy_pass http://$up; }")}`)).toContain("proxy_pass http://cantic_maze_21234;");
        // Nobody can say in general by which address another name is found.
        expect(not(`${mine("http://app.internal:3000")}${elsewhere("location / { proxy_pass http://app.internal:3000$request_uri; }")}`)).toEqual({ whyNot: `nginx also goes by the name of your website in "proxy_pass http://app.internal:3000$request_uri" (${SITE}), and would not find it any more with Cantic Maze in between` });
    });

    it("is one that has it already, for another name", () => {
        const site = put(slash("        proxy_pass http://127.0.0.1:3000;"));
        expect(asked(all(site), "www.shop.com")).toEqual({ whyNot: "Cantic Maze stands in front of it already, for shop.com" });
        const grouped = put(`upstream app {\n    server 127.0.0.1:3000;\n}\n${slash("        proxy_pass http://app;")}`);
        expect(asked(all(grouped), "www.shop.com")).toEqual({ whyNot: "Cantic Maze stands in front of it already, for shop.com" });
    });

    it("is one whose files cannot be read, or that include themselves", () => {
        expect(nginxFor({ main: MAIN, files: [MAIN, SITE], read: (file) => (file === MAIN ? USUAL : null) }, "shop.com")).toEqual({ whyNot: `${SITE} cannot be read` });
        expect(not(`include ${SITE};`).whyNot).toBe(`${SITE} includes itself`);
    });
});

it("nginx says what its files include, but for what is only a remark", () => {
    const said = `# configuration file ${MAIN}:\nhttp {\n    include /etc/nginx/mime.types;\n    # include old/*.conf;\n    include "conf.d/*.conf";include sites/*;\n}\n# configuration file ${SITE}:\nserver { include snippets/a.conf; }\n`;
    expect(includesSaid(said)).toEqual(["/etc/nginx/mime.types", "conf.d/*.conf", "sites/*", "snippets/a.conf"]);
});

it("nginx names the files that it goes by", () => {
    expect(filesSaid(`nginx: the configuration file ${MAIN} syntax is ok\n# configuration file ${MAIN}:\nuser www-data;\n# configuration file ${SITE}:\nserver { }\n# configuration file ${SITE}:\n`)).toEqual([MAIN, SITE]);
});
