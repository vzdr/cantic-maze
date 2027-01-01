// The settings of Apache as people have them on a Linux server: which <VirtualHost> a website has and where it is handed over, with the plugin in front of it and the website itself as the spare. All of
// it comes out again to the letter. What Apache itself makes of these is tried on real servers before each release.

import { describe, expect, it } from "vitest";

import { apacheFor, hostsSaid } from "../src/apache.js";
import { type Handing, isNot, lineWithout, type Not, takenOut } from "../src/webserver.js";

const FILE = "/etc/apache2/sites-enabled/shop.conf";
const PORT = 21234;
/** What "apachectl -S" says of a website that is alone at its door. */
const says = (line = 1, port = 80, host = "shop.com"): string => `VirtualHost configuration:\n*:${port}                   ${host} (${FILE}:${line})\nServerRoot: "/etc/apache2"\n`;
/** Where the parts lie that are not loaded. */
const lies = (_name: string, file: string): string => `/usr/lib/apache2/modules/${file}`;
const loaded = (): string => "";

const asked = (text: string, said = says(), part: (name: string, file: string) => string | null = loaded, host = "shop.com"): Handing | Not => apacheFor({ said, files: [FILE], read: (file) => (file === FILE ? text : null), part }, host);
function handing(text: string, said = says(), part = loaded as typeof lies, host = "shop.com"): Handing {
    const found = asked(text, said, part, host);
    if (isNot(found)) {
        throw new Error(`it is turned down: ${found.whyNot}`);
    }
    return found;
}
/** What the file says with the plugin in it. That comes out again to the letter. */
function put(text: string, said = says(), part = loaded as typeof lies): string {
    const [[file, its], ...more] = handing(text, said, part).withMaze(PORT, "shop.com");
    expect([file, more]).toEqual([FILE, []]);
    expect(takenOut(its, "shop.com")).toEqual({ text, isWhole: true });
    return its;
}
const site = (inner: string, name = "    ServerName shop.com\n"): string => `<VirtualHost *:80>\n${name}${inner}\n</VirtualHost>\n`;
const USUAL = site("    ProxyPreserveHost On\n    ProxyPass / http://127.0.0.1:8080/\n    ProxyPassReverse / http://127.0.0.1:8080/");

describe("a website behind Apache", () => {
    it("gets the plugin in front, and itself as the spare", () => {
        expect(put(USUAL, says(), lies)).toBe(`# Cantic Maze for shop.com begins.
<IfModule !slotmem_shm_module>
    LoadModule slotmem_shm_module /usr/lib/apache2/modules/mod_slotmem_shm.so
</IfModule>
<IfModule !proxy_balancer_module>
    LoadModule proxy_balancer_module /usr/lib/apache2/modules/mod_proxy_balancer.so
</IfModule>
<IfModule !lbmethod_byrequests_module>
    LoadModule lbmethod_byrequests_module /usr/lib/apache2/modules/mod_lbmethod_byrequests.so
</IfModule>
# Cantic Maze for shop.com ends.
<VirtualHost *:80>
    # Cantic Maze for shop.com begins.
    # It looks at every visitor first. Whenever it is not there, Apache sends them straight to your website.
    <Proxy balancer://cantic-maze-21234>
        BalancerMember http://127.0.0.1:21234 retry=1
        BalancerMember http://127.0.0.1:8080 retry=1 status=+H
    </Proxy>
    # Cantic Maze for shop.com ends.
    ServerName shop.com
    ProxyPreserveHost On
    # Cantic Maze for shop.com begins. Before: ProxyPass / http://127.0.0.1:8080/
    ProxyPass / balancer://cantic-maze-21234/
    # Cantic Maze for shop.com ends.
    # Cantic Maze for shop.com begins. Before: ProxyPassReverse / http://127.0.0.1:8080/
    ProxyPassReverse / http://127.0.0.1:8080/
    ProxyPassReverse / http://127.0.0.1:21234/
    # Cantic Maze for shop.com ends.
</VirtualHost>
`);
        expect(handing(USUAL)).toMatchObject({ place: "http://127.0.0.1:8080", doors: [{ host: "127.0.0.1", port: 80, isTls: false, saysWho: false }], beside: [], user: "", called: "127.0.0.1:8080" });
    });

    it("has no part of Apache loaded that is loaded already", () => {
        expect(put(USUAL)).not.toContain("LoadModule");
        const some = put(USUAL, says(), (name, file) => (name === "slotmem_shm_module" ? "" : `modules/${file}`));
        expect(some.match(/LoadModule \S+ \S+/g)).toEqual(["LoadModule proxy_balancer_module modules/mod_proxy_balancer.so", "LoadModule lbmethod_byrequests_module modules/mod_lbmethod_byrequests.so"]);
        expect(asked(USUAL, says(), (name, file) => (name === "proxy_balancer_module" ? null : lies(name, file)))).toEqual({ whyNot: "this Apache lacks a part that it needs to send visitors on by itself whenever Cantic Maze is not there (mod_proxy_balancer.so)" });
    });

    it("keeps what its owner says of its place", () => {
        // Behind a group Apache takes such words for the group's own.
        const text = put(site('    ProxyPass "/" "http://localhost:3000/" timeout=60 keepalive=On retry=5 nocanon'));
        expect(text).toContain("        BalancerMember http://127.0.0.1:21234 timeout=60 keepalive=On retry=1\n        BalancerMember http://localhost:3000 timeout=60 keepalive=On retry=5 status=+H\n");
        expect(text).toContain('    ProxyPass "/" "balancer://cantic-maze-21234/" nocanon\n');
    });

    it("has a group of its own for what goes on as a wire", () => {
        const text = put(site('    RewriteEngine On\n    RewriteCond %{HTTP:Upgrade} websocket [NC]\n    RewriteRule ^/?(.*) "ws://localhost:3000/$1" [P,L]\n    ProxyPass /live ws://localhost:3000/live timeout=600\n    ProxyPass / http://localhost:3000/'));
        expect(text).toContain("    <Proxy balancer://cantic-maze-21234>\n        BalancerMember http://127.0.0.1:21234 retry=1\n        BalancerMember http://localhost:3000 retry=1 status=+H\n    </Proxy>\n    <Proxy balancer://cantic-maze-21234-wire>\n        BalancerMember ws://127.0.0.1:21234 timeout=600 retry=1\n        BalancerMember ws://localhost:3000 timeout=600 retry=1 status=+H\n    </Proxy>\n");
        expect(text).toContain('    RewriteRule ^/?(.*) "balancer://cantic-maze-21234-wire/$1" [P,L]\n');
        expect(text).toContain("    ProxyPass /live balancer://cantic-maze-21234-wire/live\n");
    });

    it("waits for each address as long as its owner says", () => {
        // What one line says of the place counts for that line alone.
        const text = put(site("    ProxyPass /report http://127.0.0.1:3000/report timeout=900\n    ProxyPass /export http://127.0.0.1:3000/export timeout=900\n    ProxyPass / http://127.0.0.1:3000/"));
        expect(text).toContain(`    <Proxy balancer://cantic-maze-21234>
        BalancerMember http://127.0.0.1:21234 timeout=900 retry=1
        BalancerMember http://127.0.0.1:3000 timeout=900 retry=1 status=+H
    </Proxy>
    <Proxy balancer://cantic-maze-21234-2>
        BalancerMember http://127.0.0.1:21234 retry=1
        BalancerMember http://127.0.0.1:3000 retry=1 status=+H
    </Proxy>
`);
        expect(text.split("\n").filter((line) => /^\s+ProxyPass/.test(line))).toEqual(["    ProxyPass /report balancer://cantic-maze-21234/report", "    ProxyPass /export balancer://cantic-maze-21234/export", "    ProxyPass / balancer://cantic-maze-21234-2/"]);
    });

    it("has a rule go by the line for all that it hands over, and never by one that waits for less", () => {
        const byRule = "    RewriteEngine on\n    RewriteRule ^/(.*)$ http://127.0.0.1:3000/$1 [P]";
        /** What is said of the place where the rule hands it over, with other lines beside it. */
        const said = (more: string): string => {
            const text = put(site(`${more}\n${byRule}`));
            const group = /RewriteRule \S+ (balancer:\/\/[\w-]+)/.exec(text.replace(/# .*/g, ""))?.[1] ?? "";
            return new RegExp(`<Proxy ${group}>\\n\\s+BalancerMember http://127\\.0\\.0\\.1:21234 (.*)`).exec(text)?.[1] ?? "";
        };
        expect(said("    ProxyPass / http://127.0.0.1:3000/ timeout=30 keepalive=On")).toBe("timeout=30 keepalive=On retry=1");
        // One that is for some of it only, as whoever looks after the website asks whether it is well, says nothing of the rest.
        expect(said("    ProxyPass /health http://127.0.0.1:3000/health timeout=2 max=1")).toBe("retry=1");
        expect(said("    ProxyPass /report http://127.0.0.1:3000/report timeout=900 max=1")).toBe("timeout=900 retry=1");
        expect(said("    ProxyPass / http://127.0.0.1:3000/ timeout=30\n    ProxyPass /report http://127.0.0.1:3000/report timeout=900")).toBe("timeout=30 retry=1");
    });

    it("may be handed over in a <Location>, by a rule, or at a file", () => {
        const located = put(site("    <Location />\n        ProxyPass http://localhost:5000/ timeout=30\n        ProxyPassReverse http://localhost:5000/\n    </Location>"));
        expect(located).toContain("        ProxyPass balancer://cantic-maze-21234/\n");
        expect(located).toContain("        ProxyPassReverse http://localhost:5000/\n        ProxyPassReverse http://127.0.0.1:21234/\n");
        expect(located).toContain("BalancerMember http://localhost:5000 timeout=30 retry=1 status=+H");
        const byRule = put(site("    RewriteEngine on\n    RewriteCond %{DOCUMENT_ROOT}/%{REQUEST_FILENAME} !-f\n    RewriteRule ^/(.*)$ http://127.0.0.1:3000/$1 [P,QSA,L]"));
        expect(byRule).toContain("    RewriteRule ^/(.*)$ balancer://cantic-maze-21234/$1 [P,QSA,L]\n");
        const atFile = site("    ProxyPass / unix:/run/shop.sock|http://localhost/\n    ProxyPassReverse / http://localhost/");
        expect(handing(atFile)).toMatchObject({ place: "unix:/run/shop.sock", called: "localhost" });
        expect(put(atFile)).toContain("        BalancerMember unix:/run/shop.sock|http://localhost retry=1 status=+H\n");
    });

    it("is told apart from what goes elsewhere", () => {
        const text = site("    ProxyPass /static !\n    ProxyPass /api/ http://localhost:9000/\n    ProxyPassMatch ^/(old|new)$ http://localhost:3000/$1\n    ProxyPass / http://127.0.0.1:3000/");
        expect(handing(text).beside).toEqual(["/api/ goes to http://localhost:9000/"]);
        const its = put(text);
        expect(its).toContain("    ProxyPass /static !\n    ProxyPass /api/ http://localhost:9000/\n");
        expect(its).toContain("    ProxyPassMatch ^/(old|new)$ balancer://cantic-maze-21234/$1\n");
    });

    it("may have a line that goes on over several", () => {
        const text = site("    ProxyPass / \\\n        http://127.0.0.1:3000/");
        const [its] = [...handing(text).withMaze(PORT, "shop.com").values()];
        expect(its).toContain("Before: ProxyPass / http://127.0.0.1:3000/\n");
        expect(takenOut(its, "shop.com")).toEqual({ text: site("    ProxyPass / http://127.0.0.1:3000/"), isWhole: true });
    });

    it("may stand at two doors, each with a group of its own", () => {
        const text = `${USUAL}<VirtualHost *:443>\n    ServerName shop.com\n    SSLEngine on\n    ProxyPass / http://127.0.0.1:8080/\n</VirtualHost>\n`;
        const said = `*:80                   shop.com (${FILE}:1)\n*:443                  shop.com (${FILE}:7)\n`;
        expect(handing(text, said).doors.map(({ port }) => port)).toEqual([443, 80]);
        expect(put(text, said).match(/<Proxy balancer:/g)).toHaveLength(2);
    });

    it("is found again where the plugin is in front of it already", () => {
        // Apache counts the lines of the file as it is, and what is read of it is without ours.
        const text = `${site("    ProxyPass / http://127.0.0.1:1/", "    ServerName other.com\n")}${USUAL}`;
        const [its] = [...handing(text, says(5), lies).withMaze(PORT, "shop.com").values()];
        const now = its.split("\n").findIndex((line, nth) => line.startsWith("<VirtualHost") && nth > 1) + 1;
        expect(now).toBe(16);
        expect([lineWithout(its, now, "shop.com"), lineWithout(its, 1, "shop.com"), lineWithout(text, 5, "shop.com"), lineWithout(put(USUAL, says(), lies), 12, "shop.com")]).toEqual([5, 1, 5, 1]);
    });
});

describe("the <VirtualHost> that Apache takes for a name", () => {
    it("is told by Apache itself", () => {
        const said = `VirtualHost configuration:
127.0.0.1:8080         inner.shop.com (/etc/apache2/a.conf:3)
*:443                  is a NameVirtualHost
         default server Shop.com (/etc/apache2/b.conf:2)
         port 443 namevhost Shop.com (/etc/apache2/b.conf:2)
                 alias www.shop.com
                 wild alias *.shop.com
         port 443 namevhost other.com (/etc/apache2/c.conf:1)
*:80                   shop.com (/etc/apache2/d.conf:1)
ServerRoot: "/etc/apache2"
`;
        expect(hostsSaid(said).map(({ names, door, file, line }) => [names.join(" "), `${door.host}:${door.port}`, `${file}:${line}`])).toEqual([
            ["inner.shop.com", "127.0.0.1:8080", "/etc/apache2/a.conf:3"],
            ["shop.com www.shop.com *.shop.com", "127.0.0.1:443", "/etc/apache2/b.conf:2"],
            ["other.com", "127.0.0.1:443", "/etc/apache2/c.conf:1"],
            ["shop.com", "127.0.0.1:80", "/etc/apache2/d.conf:1"],
        ]);
    });

    it("may go by other names, some of them with stars", () => {
        const text = site("    ServerAlias www.shop.com *.shop.net\n    ProxyPass / http://127.0.0.1:3000/");
        expect(["shop.com", "www.shop.com", "a.shop.net"].map((host) => handing(text, says(), loaded, host).place)).toEqual(Array(3).fill("http://127.0.0.1:3000"));
        expect(asked(text, says(), loaded, "other.com")).toEqual({ whyNot: "Apache knows no website by the name other.com", isUnknown: true, names: ["shop.com", "www.shop.com", "*.shop.net"] });
    });

    it("is the first one for whoever asks for a name that nobody has, if it says nothing of whose it is", () => {
        expect(handing(site("    ProxyPass / http://127.0.0.1:3000/", ""), says(1, 80, "machine-1")).place).toBe("http://127.0.0.1:3000");
    });

    it("may stand in a file beside others that cannot be read here", () => {
        const said = `*:80                   is a NameVirtualHost\n         port 80 namevhost made.com (/etc/apache2/made.conf:1)\n         port 80 namevhost shop.com (${FILE}:1)\n`;
        expect(handing(USUAL, said).place).toBe("http://127.0.0.1:8080");
        expect(asked(USUAL, said, loaded, "made.com")).toEqual({ whyNot: "/etc/apache2/made.conf cannot be read" });
    });
});

describe("a website that nothing can be put in front of here", () => {
    it.each([
        ["in PHP", site("    DocumentRoot /var/www/shop"), { whyNot: "Apache answers for it by itself, as it does for PHP and for files", root: "/var/www/shop", isPhp: true }],
        ["inside of Apache", site("    WSGIScriptAlias / /srv/shop/wsgi.py"), { whyNot: "it runs inside of Apache, and is handed over to nobody", root: "" }],
        ["mostly files", site("    DocumentRoot /srv/dist\n    ProxyPass /api http://127.0.0.1:3000/api"), { whyNot: "Apache answers for most of it by itself, and hands only some addresses over (/api)", root: "/srv/dist" }],
        ["written elsewhere", site("    Include /etc/apache2/shop-common.conf"), { whyNot: "what Apache does for it stands elsewhere (Include /etc/apache2/shop-common.conf)", root: "" }],
        ["at several servers", site("    <Proxy balancer://app>\n        BalancerMember http://127.0.0.1:3000\n    </Proxy>\n    ProxyPass / balancer://app/"), { whyNot: "where Apache hands it to is no place that is known here (balancer://app/)" }],
        ["at a place that is only known later", site("    ProxyPass / http://${BACKEND}/"), { whyNot: "where Apache hands it to is no place that is known here (http://${BACKEND}/)" }],
        ["with pages that are kept for everybody", site("    CacheEnable disk /\n    ProxyPass / http://127.0.0.1:3000/"), { whyNot: "Apache keeps its pages for everybody (CacheEnable), and might show them what is only meant for somebody who is locked out" }],
        ["with nobody told who its visitors are", site("    ProxyAddHeaders Off\n    ProxyPass / http://127.0.0.1:3000/"), { whyNot: "Apache does not say who its visitors are (ProxyAddHeaders Off), and the plugin would take all of them for one" }],
        ["with settings of a program's", `# AUTOMATICALLY GENERATED\n${USUAL}`, { whyNot: `another program writes ${FILE} ("AUTOMATICALLY GENERATED"), and would undo whatever is changed there` }],
        ["with settings that are cut off", "<VirtualHost *:80>\n    ServerName shop.com\n", { whyNot: `${FILE} is not written as Apache has it` }],
    ])("is %s", (_kind, text, why) => {
        expect(asked(text, says(text.startsWith("#") ? 2 : 1))).toEqual(why);
    });

    describe("because what Apache is told for its address would no longer count", () => {
        const PASS = "    ProxyPass / http://127.0.0.1:3000/";
        const MAIN = "/etc/apache2/apache2.conf";
        /** What is said of a website where something else stands in its own part, or in another file. */
        const with_ = (inner: string, elsewhere = "", text = site(`${inner}\n${PASS}`)): string => {
            const found = apacheFor({ said: says(), files: [MAIN, FILE], read: (file) => (file === FILE ? text : elsewhere), part: loaded }, "shop.com");
            return isNot(found) ? found.whyNot : "";
        };
        const why = (line: string): string => `Apache has rules of its own for that address (${line}), and with Cantic Maze in between they might no longer count`;
        const CLOSED = "        Require ip 10.0.0.0/8";

        it.each([
            '<Proxy "http://127.0.0.1:3000/*">',
            "<Proxy http://127.0.0.1:3000>",
            "<Proxy http://127.0.0.1:3000/admin*>",
            "<Proxy http://*>",
            "<ProxyMatch ^http://127\\.0\\.0\\.1:3000/.*$>",
            '<Proxy ~ "^https?://.*">',
            "<ProxyMatch ^http://[^/]+/(?>admin)>",
        ])("%s", (line) => {
            const end = line.startsWith("<ProxyMatch") ? "</ProxyMatch>" : "</Proxy>";
            expect(with_(`    ${line}\n${CLOSED}\n    ${end}`)).toBe(why(line));
            expect(with_("", `ServerRoot /etc/apache2\n${line}\n${CLOSED}\n${end}\n`), "for the whole server").toBe(why(line));
        });

        it("or how long to wait for it stands by itself", () => {
            expect(with_('    ProxySet "http://127.0.0.1:3000/" timeout=900')).toBe(why('ProxySet "http://127.0.0.1:3000/" timeout=900'));
        });

        it("also where it listens at a file", () => {
            const text = site(`    <Proxy "unix:/run/shop.sock|http://localhost/">\n${CLOSED}\n    </Proxy>\n    ProxyPass / unix:/run/shop.sock|http://localhost/`);
            expect(with_("", "", text)).toBe(why('<Proxy "unix:/run/shop.sock|http://localhost/">'));
            expect(with_("", "", text.replace("unix:/run/shop.sock|http://localhost/\">", "http://localhost/*\">"))).toBe(why('<Proxy "http://localhost/*">'));
        });

        it("but not because of what counts for everybody, for others, or lets all of them in", () => {
            const others = ["<Proxy *>", '<Proxy "balancer://app">', "<Proxy http://127.0.0.1:30001/*>", "<Proxy http://127.0.0.1:9000/>", '<Proxy "fcgi://localhost/">', "<ProxyMatch .*>", "<ProxyMatch ^fcgi://.*>"];
            for (const line of others) {
                const end = line.startsWith("<ProxyMatch") ? "</ProxyMatch>" : "</Proxy>";
                expect(with_(`    ${line}\n${CLOSED}\n    ${end}`), line).toBe("");
            }
            expect(with_("    ProxySet balancer://app lbmethod=byrequests\n    ProxySet http://127.0.0.1:9000 timeout=5")).toBe("");
            // As many have it from a guide.
            expect(with_("    <Proxy http://127.0.0.1:3000/*>\n        Order deny,allow\n        # Everybody.\n        Allow from all\n    </Proxy>")).toBe("");
            expect(with_("    <Proxy http://127.0.0.1:3000/*>\n        Require all granted\n    </Proxy>")).toBe("");
            expect(with_("    <Proxy http://127.0.0.1:3000/*>\n        Order allow,deny\n    </Proxy>"), "that lets nobody in").toBe(why("<Proxy http://127.0.0.1:3000/*>"));
        });

        it("but not because of what another website's part says", () => {
            const other = `<VirtualHost *:80>\n    ServerName other.com\n    <Proxy http://*>\n${CLOSED}\n    </Proxy>\n</VirtualHost>\n`;
            expect(with_("", other)).toBe("");
            expect(with_("", `${other}<Proxy http://*>\n${CLOSED}\n</Proxy>\n`), "after that it is for all again").toBe(why("<Proxy http://*>"));
        });
    });

    it("is one that has it already, for another name", () => {
        const text = site("    ServerAlias www.shop.com\n    ProxyPass / http://127.0.0.1:3000/");
        expect(asked(put(text), says(), loaded, "www.shop.com")).toEqual({ whyNot: "Cantic Maze stands in front of it already, for shop.com" });
    });
});
