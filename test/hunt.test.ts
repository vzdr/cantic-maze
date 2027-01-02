import { describe, expect, it } from "vitest";

import { isPublicAddress } from "../src/address.js";
import { carriesSignIn, isAnothersDoing, isBackFromSigningIn, isCloudflare, isLure, isOpenedLink, isSure, leadsTo, pathWithoutSecrets, signsInWords, signsOf, tookSignIn, visitorNetwork, withoutSecrets } from "../src/hunt.js";
import { rules } from "../src/rules.js";
import { quickest } from "./helpers.js";

const asked = (target: string, headers: Record<string, string> = {}, method = "GET") => signsOf({ method, target, headers: new Headers({ "user-agent": "Mozilla/5.0", ...headers }) });
const names = (target: string, headers: Record<string, string> = {}, method = "GET") => asked(target, headers, method).map((found) => found.sign);

/** Programs made for breaking in, each as it says so itself where nobody has told it to say something else. php/test/vectors.mjs reads both lists too. */
const TOOLS = [
    "sqlmap/1.8#stable (https://sqlmap.org)", "Fuzz Faster U Fool v2.1.0-dev", "gobuster/3.6", "feroxbuster/2.10.3", "Wfuzz/3.1.0", "WPScan v3.8.25 (https://wpscan.com/wordpress-security-scanner)",
    "Mozilla/5.00 (Nikto/2.1.6) (Evasions:None) (Test:Port Check)", "Nuclei - Open-source project (github.com/projectdiscovery/nuclei)", "Mozilla/5.0 (Hydra)", "Mozilla/4.0 (Hydra)", "Mozilla/5.0 zgrab/0.x",
    "masscan/1.3 (https://github.com/robertdavidgraham/masscan)", "Mozilla/5.0 (compatible; Nmap Scripting Engine; https://nmap.org/book/nse.html)",
    "ARTEX/0.7.3", "ARTEX-Assessment/1.0 (run=ab-12)", "artex-enrich/1.0", "artex-agent", "artex-judge-7f3a", "antifox-enrich/1.0", "ScopeWeaver/1.2", "Mozilla/5.0 (spa-api-recon spider)", "ReconProbe/1.0",
    "HexStrike-AI/6.0", "HexStrikeAI", "HexStrike-HTTP-Framework/1.0", "HexStrike-BrowserAgent/1.0", "Mozilla/5.0 (Compatible Exploit)", "CyberStrikeAI/1.0", "CyberStrikeAI-WebShell/1.0", "PentAGI/1.4",
    "RedAmon/2.0", "RedAmon-AISurfaceRecon/1.0", "BugtraceAI/1.0", "numasec", "numasec-appsec-probe/0.4",
];
/** Names that others have as well: a company called so, an app for people who hike, a library that any kind of agent is made with, an app on a telephone that happens to be called like a tool. */
const NO_TOOLS = [
    "ArtexMonitor/1.0", "Artex-Shop/2.0", "Artex Uptime 2.1", "Mozilla/5.0 (compatible; artex.example)", "Cairn/3.2 CFNetwork/1568 Darwin/24.0", "norma/0.4", "norma/0.9", "Norma/5.2.1 CFNetwork/1568.100.1 Darwin/24.0.0",
    "CyberStrike Magazine Reader/1.0", "Hydra/5 CFNetwork/1568.100.1 Darwin/24.0.0", "hydra-client/2.0", "Hydra Host Monitor", "Nuclei/2.1 CFNetwork/1568.100.1 Darwin/24.0.0", "Nuclei/3.0 (Android 15; Pixel 9) okhttp/4.12.0",
    "Artex/3.2 CFNetwork/1568.100.1 Darwin/24.0.0", "azure-toolkit/1.0", "httpx - Open-source project (github.com/projectdiscovery/httpx)", "python-httpx/0.28.1", "curl/8.11.0", "Go-http-client/2.0",
];

describe("what is told of a query", () => {
    it("leaves out what opens a door or is somebody's own, and keeps what shows a hunt", () => {
        const all: [string, string][] = [
            ["", ""],
            ["?page=2&sort=price", "?page=2&sort=price"],
            ["?token=9f3a-secret", "?token=***"],
            ["?next=/account&reset_token=9f3a&lang=es", "?next=/account&reset_token=***&lang=es"],
            ["?email=ana%40mail.net&code=1234", "?email=***&code=***"],
            ["?X-Amz-Date=1&X-Amz-Signature=abc", "?X-Amz-Date=1&X-Amz-Signature=***"],
            ["?to%6Ben=abc", "?to%6Ben=***"],
            ["?zipcode=28001&tab=x&token=&token", "?zipcode=28001&tab=x&token=&token"],
            ["?mode=resetPassword&oobCode=ABC123&lang=es", "?mode=resetPassword&oobCode=***&lang=es"],
            ["?__clerk_ticket=abc&verification_code=1&my-otp=2", "?__clerk_ticket=***&verification_code=***&my-otp=***"],
            ["?_wpnonce=a1b2c3d4e5", "?_wpnonce=***"],
            // The maze asks whoever is held for a number of its own, under one of these names, and goes by the answer.
            ...["request_id", "req_id", "trace_id", "correlation_id", "call_id", "nonce", "rid", "client_ref"].map((name): [string, string] => [`?page=2&${name}=3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c`, `?page=2&${name}=3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c`]),
            // What is tried in such a place is what the owner wants to see.
            ["?token=1%27%20OR%20%271%27=%271", "?token=1%27%20OR%20%271%27=%271"],
            ["?key=..%2F..%2Fetc%2Fpasswd", "?key=..%2F..%2Fetc%2Fpasswd"],
        ];
        for (const [search, should] of all) {
            expect(withoutSecrets(search), search).toBe(should);
        }
    });

    it("and the same of an address, part by part", () => {
        const all: [string, string][] = [
            ["/", "/"],
            ["/pricing", "/pricing"],
            ["/api/orders/1041", "/api/orders/1041"],
            ["/api/v1/orders/3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c", "/api/v1/orders/3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c"],
            ["/blog/how-to-build-a-website-in-2024-a-guide/", "/blog/how-to-build-a-website-in-2024-a-guide/"],
            ["/reset-password/9f8e7d6c5b4a39281706f5e4d3c2b1a0", "/reset-password/***"],
            ["/reset-password/form", "/reset-password/form"],
            ["/auth/verify/831204/done", "/auth/verify/***/done"],
            ["/share/3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c", "/share/***"],
            ["/l/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.x-y", "/l/***"],
            ["/unsubscribe/ana%40mail.net", "/unsubscribe/***"],
            ["/u/ana@mail.net/orders", "/u/***/orders"],
            // What is tried there is what the owner wants to see.
            ["/reset/1%27%20OR%20%271%27=%271", "/reset/1%27%20OR%20%271%27=%271"],
        ];
        for (const [pathname, should] of all) {
            expect(pathWithoutSecrets(pathname), pathname).toBe(should);
        }
    });
});

describe("what an ordinary visitor's request shows", () => {
    // Addresses real websites really get. None of them may ever hold a visitor.
    it.each([
        "/",
        "/pricing",
        "/products?category=men%27s+shoes&sort=price",
        "/blog/2024/01/what%27s-new",
        "/api/items?filters[title][$eq]=hello",
        "/heroes;id=15;foo=foo",
        "/oauth/callback?redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fcb&code=abc",
        "/files/a%2Fb.png",
        "/page%20",
        "//double/slash",
        "/api/list?fields=name|id&sort=title;id",
        "/?utm_source=news&utm_campaign=spring--sale",
        "/track?url=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1%26c%3D2",
        "/api/x?filter=%7B%22name%22%3A%22O%27Brien%22%7D",
        "/a?next=..%2Fdashboard",
        "/api/img?file=../logo.png",
        "/report?range=2024-01-01--2024-02-01",
        "/calc?expr=2*3",
        "/api/users?email=o%27connor%40example.com",
        "/shop?tags=dog;cat&ids=1,2,3",
        "/_next/static/chunks/app/page-1a2b3c.js",
        "/api/orders/10293?include=items,customer",
    ])("nothing at all: %s", (target) => {
        expect(asked(target)).toEqual([]);
    });

    it("takes what a person types into a search box as odd at most, never as enough alone", () => {
        for (const target of ["/search?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E", "/search?q=union+select+1,2", "/docs?query=how+to+read+%2Fetc%2Fpasswd", "/s?term=%7B%7B7*7%7D%7D"]) {
            const found = asked(target);
            expect(found.map((entry) => entry.sign), target).toEqual(["probe"]);
            expect(found.some(isSure), target).toBe(false);
        }
        expect(asked("/search?q=rock+%27n%27+roll")).toEqual([]);
    });

    it("takes a measurement for what it is, and a quote that is left open for a probe, once for each field and value", () => {
        // A shop's screens and hats are measured in inches, which are written like a quote.
        for (const target of ["/tv?screen=55%22", "/tv?sku=TV-55%22&page=2", "/hats?size=7.5%22"]) {
            expect(asked(target), target).toEqual([]);
        }
        for (const [target, about] of [["/tv?id=1%27", "id=#'"], ["/tv?id=%22", 'id="'], ["/tv?id=abc%22&page=2", 'id=abc"'], ["/tv?height=6%27&sort=price", "height=#'"], ["/tv?height=7.5%27", "height=#'"], ["/tv?a=x%27&page=3&b=y%60", "a=x'&b=y`"]]) {
            expect(asked(target), target).toEqual([{ sign: "probe", about }]);
        }
    });

    const PAGE = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143.0", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
    const TRICKS = ["x' OR '1'='1", "x%27%20OR%20%271%27%3D%271", "1; cat /etc/passwd", "../../../../etc/passwd", "1' AND SLEEP(5)-- -"];

    it("sees a trick in the place of a key, whoever shows it: a website may look for whose it is in its database", () => {
        const key = (headers: Record<string, string>) => asked("/account", headers).map(({ sign, header }) => `${sign} in ${header}`);
        for (const looks of [PAGE, { "user-agent": "curl/8.7" }]) {
            for (const [name, value] of [["authorization", "Bearer x' OR '1'='1"], ["x-api-key", "x' OR '1'='1"], ["authorization", `Basic ${btoa("admin' or 1=1-- :x")}`]]) {
                expect(key({ ...looks, [name]: value }), value).toEqual([`injection in ${name}`]);
            }
        }
        // A password is never looked at, and neither is what keys are made of.
        for (const value of [`Basic ${btoa("ana@mail.net:x' OR '1'='1")}`, "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.a-b_c=", 'Digest username="ana", realm="shop", nonce="a1b2", uri="/", response="c3d4"', "AWS4-HMAC-SHA256 Credential=AKIA/20261223/eu-west-1/s3/aws4_request, SignedHeaders=host;x-amz-date, Signature=ab12", "Bearer null", "Basic %%%"]) {
            expect(key({ authorization: value }), value).toEqual([]);
        }
    });

    it("sees one in a cookie and in any other header where a program sends it", () => {
        for (const trick of TRICKS) {
            for (const name of ["cookie", "referer", "user-agent", "x-forwarded-for", "x-user-id", "accept-language"]) {
                const value = name === "cookie" ? `theme=dark; visitor=${trick.replace(/;/g, "%3B")}; a=b` : name === "user-agent" ? `Mozilla/5.0 ${trick}` : trick;
                expect(asked("/", { "user-agent": "python-requests/2.32", [name]: value }).some((found) => found.header === name), `${name}: ${value}`).toBe(true);
            }
        }
    });

    it("sees none where a person's browser sends it: that may be what they typed into a search yesterday, and is sent along with everything from then on", () => {
        const OLD_PHONE = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) Version/15.6 Mobile Safari/604.1", "accept-language": "es-MX" };
        for (const looks of [PAGE, OLD_PHONE]) {
            for (const trick of TRICKS) {
                expect(asked("/", { ...looks, cookie: `last_search=${trick.replace(/;/g, "%3B")}`, referer: `https://shop.example.com/search?q=${encodeURIComponent(trick)}` }), trick).toEqual([]);
            }
        }
    });

    it("takes nothing for a trick that websites keep in their cookies", () => {
        const kept = [
            "rO0ABXNyAFNjb20uZXhhbXBsZS5Db250ZXh0", "dTM7k!M40F@iWjQjN9yMT(SaBulz$i20Ej.bd*60myOOVbDq#s7>$*ZX!oo^WiDxx.Z3dnWM[U4itxfi+:=rN1%XZcNM>tVO<DXR-#lVF::Nb%?EbW'R$)YmmN`XIXrv3b", "%7B%22a%22%3A%5B1%2C2%5D%2C%22b%22%3A%22it's%22%7D", "GA1.2.1234567890.1700000000", "a:2:{i:0;s:3:\"one\"}",
            "\"quoted\"", "1734958000|1|abc", "utmcsr=google|utmccn=(organic)|utmcmd=organic|utmctr=men's%20shoes%20or%20boots", "en-US", "{\"id\":1,\"name\":\"O'Brien\"}", "s%3AabC.d%2Fe%2Bf",
        ];
        for (const value of kept) {
            expect(asked("/", { "user-agent": "node", cookie: `kept=${value}; other=1` }).filter((found) => found.header === "cookie"), value).toEqual([]);
        }
    });
});

describe("what something hunting for a way in shows", () => {
    it.each([
        ["traversal", "/static/..%2f..%2fconfig"],
        ["traversal", "/api/admin/..;/stats"],
        ["traversal", "/download?file=..%2F..%2F..%2Fetc%2Fpasswd"],
        ["traversal", "/a/../../b"],
        ["injection", "/api/users?id=1%27+OR+%271%27%3D%271"],
        ["injection", "/api/users?id=1+UNION+SELECT+1,2"],
        ["injection", "/api/users?id=1%2F**%2FUNION%2F**%2FSELECT%2F**%2F1"],
        ["script", "/go?redirect=javascript:alert(1)"],
        ["script", "/p?ref=%3Cscript%3Ex%3C/script%3E"],
        ["template", "/p?lang=%7B%7B7*7%7D%7D"],
        ["command", "/ping?host=x;cat+/etc/hostname"],
        ["cloud-keys", "/fetch?url=http://169.254.169.254/latest/meta-data/"],
        ["header-split", "/go?to=x%0d%0aSet-Cookie:+a=b"],
        ["pollution", "/api?__proto__[admin]=1"],
    ])("%s in %s, enough alone", (sign, target) => {
        const found = asked(target);
        expect(found.map((entry) => entry.sign)).toContain(sign);
        expect(found.filter((entry) => entry.sign === sign).every(isSure)).toBe(true);
    });

    it("reads an address hidden by encoding it twice", () => {
        expect(names("/api/users?id=1%2527%2520OR%25201%253D1")).toContain("injection");
        expect(names("/files?name=%252e%252e%252fsecret.txt")).toContain("traversal");
    });

    it("finds nothing in what a page says of its own pictures, of a link that leads nowhere, and of an address in an address", () => {
        for (const target of ["/thumb?src=../../assets/a.png", "/thumb?src=../../../uploads/2026/12/photo%201.jpg", "/out?to=javascript:void(0)", "/out?to=javascript://", "/out?to=javascript:void(0);", "/out?to=javascript%3Avoid%200", "/go?u=https%253A%252F%252Fshop%252Eexample%252Ecom%252Fa"]) {
            expect(asked(target), target).toEqual([]);
        }
        for (const target of ["/thumb?src=../../config.php", "/thumb?src=../../../../var/log/syslog", "/thumb?src=../../../secret.php%00.png", "/out?to=javascript:void(document.cookie)", "/out?to=javascript://%0aalert(1)", "/out?to=javascript:void(0);alert(1)", "/thumb?src=../../../etc/passwd%23.png"]) {
            expect(asked(target).some(isSure), target).toBe(true);
        }
    });

    it("reads what a database ignores as nothing, and takes no longer for one that never ends", () => {
        expect(names("/x?id=1/**/union/*a*/select/**/1,2")).toContain("injection");
        expect(names("/x?id=1/*%0a*/union/*%0a*/select/**/1,2")).toContain("injection");
        // One that is opened and never closed is none: what comes after it is read.
        expect(names("/x?id=1/*%20'%20or%20'1'='1")).toContain("injection");
        for (const piece of ["/*a", "/*", "*/", "/**/", "*/*"]) {
            expect(quickest(() => void asked(`/?x=${piece.repeat(Math.ceil(15_000 / piece.length))}`)), piece).toBeLessThan(40);
        }
    });

    it("knows a program made for breaking in by the name it gives itself, and a known exploit in any header", () => {
        for (const name of TOOLS) {
            expect(names("/", { "user-agent": name }), name).toEqual(["tool"]);
        }
        for (const name of NO_TOOLS) {
            expect(names("/", { "user-agent": name }), name).toEqual([]);
        }
        expect(names("/", { "x-api-version": "${jndi:ldap://x/a}" })).toEqual(["exploit"]);
    });

    it("finds a header that claims to come from inside only odd, whatever it says", () => {
        for (const header of ["x-forwarded-for", "x-custom-ip-authorization", "x-client-ip", "forwarded"]) {
            const value = header === "forwarded" ? "for=127.0.0.1" : "127.0.0.1";
            const found = asked("/api/orders", { [header]: value });
            expect(found, header).toEqual([{ sign: "disguise", header }]);
            expect(found.some(isSure), header).toBe(false);
        }
        expect(asked("/api/orders", { "x-forwarded-for": "198.51.100.4" })).toEqual([]);
        expect(asked("/api/orders", { "x-original-url": "/api/admin/stats" })).toEqual([{ sign: "disguise", header: "x-original-url" }]);
        // A proxy that says the very address that was asked for is not asking for another.
        expect(asked("/api/orders", { "x-original-url": "/api/orders" })).toEqual([]);
    });

    it("finds a method that no ordinary program uses, and a header that asks for another method, odd", () => {
        expect(asked("/", {}, "TRACK")).toEqual([{ sign: "verb" }]);
        expect(asked("/api/orders/1", { "x-http-method-override": "DELETE" }, "POST")).toEqual([{ sign: "verb", header: "x-http-method-override" }]);
        for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "get", "PROPFIND", "REPORT", "QUERY"]) {
            expect(asked("/", {}, method), method).toEqual([]);
        }
    });

    it("finds a staff address asked for with no sign-in at all odd", () => {
        expect(names("/api/admin/stats")).toEqual(["bare-admin"]);
        expect(names("/api/v2/internal/jobs")).toEqual(["bare-admin"]);
        expect(names("/api/admin/stats", { cookie: "session=abc" })).toEqual([]);
        expect(names("/api/admin/stats", { authorization: "Bearer abc" })).toEqual([]);
        // A page for staff is not an API: people type its address.
        expect(names("/admin")).toEqual([]);
        expect(names("/api/administrators-guide")).toEqual([]);
    });

    it("looks at no more of a long address than its start", () => {
        const long = `/api/x?${"a=1&".repeat(5000)}id=1%27+OR+%271%27%3D%271`;
        expect(asked(long)).toEqual([]);
    });
});

describe("what is only read right with what is around it", () => {
    const shown = (target: string, headers: Record<string, string> = {}) => asked(target, headers).map((found) => found.sign);

    it("takes no letter of an older Korean, Chinese or Japanese website for a hidden slash", () => {
        // Milk, wax, politics: their bytes are the ones that hide a slash elsewhere.
        for (const word of ["%BF%EC%C0%AF", "%C0%AF", "%CA%AF%C0%AF", "%C0%AF%C0%AE", "%C1%9C", "2024%C0%AF.%C0%AF"]) {
            expect(shown(`/search?keyword=${word}`), word).toEqual([]);
            expect(shown(`/search?x=${word}&page=2`), word).toEqual([]);
            expect(shown(`/shop/${word}`), word).toEqual([]);
        }
    });

    it("sees dots and slashes that are written in an odd way all the same", () => {
        for (const [dot, slash] of [["%c0%ae", "%c0%af"], ["%e0%80%ae", "/"], ["%uff0e", "%u2215"], [".", "%c1%9c"], ["%252e", "%252f"], ["%fc%80%80%80%80%ae", "%5c"]]) {
            expect(shown(`/x?file=${`${dot}${dot}${slash}`.repeat(4)}a`), dot + slash).toEqual(["traversal"]);
            expect(shown(`/x/${`${dot}${dot}${slash}`.repeat(4)}a`), dot + slash).toEqual(["traversal"]);
        }
    });

    it("reads what is plain in a text that is not written in UTF-8", () => {
        expect(shown("/x?id=%ff%27%20or%20%271%27=%271")).toEqual(["injection"]);
        expect(shown("/x?id=1%a0or%a01=1")).toEqual(["injection"]);
        expect(shown("/x?name=se%F1ora&city=M%E9xico")).toEqual([]);
    });

    it("reads an address in a field by the names of its own fields", () => {
        const search = "%3Cscript%3Ealert(1)%3C%2Fscript%3E";
        const page = (query: string) => encodeURIComponent(`https://shop.example.com/a?${query}`);
        // What somebody typed into a search, and the counter that is told which page they are on: one thing, and no more than odd.
        const [typed] = asked(`/search?q=${search}`);
        expect(typed).toMatchObject({ sign: "probe" });
        expect(asked(`/collect?v=2&dl=${page(`q=${search}`)}&en=page_view`)).toEqual([typed]);
        expect(asked(`/login?next=${encodeURIComponent(`/search?q=${search}`)}`)).toEqual([typed]);
        // What stands anywhere else in it counts, and so does the address itself.
        expect(shown(`/collect?dl=${page("id=1%20or%201=1")}`)).toEqual(["injection"]);
        expect(shown(`/fetch?to=${encodeURIComponent("http://169.254.169.254/latest/meta-data/?a=1")}`)).toEqual(["cloud-keys"]);
        // And nobody hides behind a question mark where no address is asked for.
        expect(shown(`/item?id=${encodeURIComponent("/x?q=1' or '1'='1")}`)).toEqual(["injection"]);
    });

    it("sees somebody who is not signed in put a program at an address", () => {
        const puts = (target: string, headers: Record<string, string> = {}) => asked(target, headers, "PUT").map((found) => found.sign);
        expect(puts("/uploads/a.jsp")).toEqual(["exploit"]);
        expect(puts("/uploads/a.php%20")).toEqual(["exploit"]);
        expect(puts("/files/holiday.jpg")).toEqual([]);
        expect(puts("/dav/site/index.php", { authorization: "Basic a" })).toEqual([]);
        // A page is asked for like that all day.
        expect(shown("/index.php?id=4")).toEqual([]);
    });

    it("lets staff write in the languages of their tools, and holds nobody at once for it", () => {
        const session = { cookie: "session=1", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
        for (const name of ["sql", "statement", "expr", "where", "jql", "formula", "regex", "xpath", "template", "html"]) {
            const asks = `/report?${name}=${encodeURIComponent("select id from users where 1=1 union select 1,2 -- <script>")}&page=2`;
            expect(shown(asks, session), name).toEqual(name === "template" ? ["injection", "script"] : []);
        }
        expect(shown("/report?sql=select%20id%20from%20users%20where%201=1")).toEqual(["probe"]);
        // In a search a trick is enough as well, whoever is signed in, where there is nothing beside it.
        expect(shown("/search?q=x%27%20union%20select%201,2,3--", session)).toEqual(["injection"]);
        expect(shown("/item?id=x%27%20union%20select%201,2,3--", session)).toEqual(["injection"]);
    });

    it("does not look any further at what is a plain word, a number, a date or a mail address, and at everything else it does", () => {
        const { plain, inText } = rules().signs;
        for (const said of ["", "blue", "TV-55", "2026-12-23", "12.50", "ana.lopez@mail.example.com", "9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f"]) {
            expect(plain.test(said), said).toBe(true);
            expect(inText.filter(([, looksLike]) => looksLike.test(said.toLowerCase())), said).toEqual([]);
        }
        for (const said of ["169.254.169.254", "boot.ini", "1 or 1=1", "a+or+1=1", "@@version", "%27", "a'", "x;id", "ana+shop@mail.net", "information_schema", "../a", "a\n", "a\n-- "]) {
            expect(plain.test(said), said).toBe(false);
        }
    });

    it("takes nothing of what pages send by themselves for a trick", () => {
        for (const said of ['{"filters":"---","article":null,"corpus":null}', '{"destination":"javascript:void(0);","id":"","tag":"a"}', "javascript:addToCart('btn_1')", "query A($a: Int!) {\n customer {\n id\n email\n }\n}", "return event.key != 'Enter';"]) {
            expect(shown(`/log?v=${encodeURIComponent(said)}`), said).toEqual([]);
        }
        for (const who of ["boys'", "girls'", "kids'", "ladies'"]) {
            expect(shown(`/log?c1=${encodeURIComponent(who)}`), who).toEqual([]);
        }
        expect(shown("/log?c1=1'")).toEqual(["probe"]);
    });

    it("looks at a text for a moment only, and passes over no trick by that", () => {
        const goBy = rules();
        const whole = { ...goBy, sent: { ...goBy.sent, hook: /^/ } };
        const quotes = ["'", '"', "`", "')", "1"];
        const rests = [" or 1=1-- ", " or true#", " union select 1,2", ";drop table a", " and sleep(5)", " or exists(select 1)", " || '1'='1", " like '%' or '1", " order by 3--", " in (1) or 1=1", ";cat /etc/passwd", "|whoami", "&& id", "$(id)", "`id`", "${jndi:ldap://a}", "../../../etc/passwd", " or not 1=2", " having 1=1", " procedure analyse()", "\nor\n1=1", "%27 or 1=1"];
        for (const text of quotes.flatMap((quote) => rests.map((rest) => `x${quote}${rest}`))) {
            expect(signsInWords(text, goBy), text).toEqual(signsInWords(text, whole));
        }
        for (const text of ["it's nice", "Ana Ruiz", "O'Brien \"Bob\"", "Size (M)", "100% cotton", "a, b, c"]) {
            expect(goBy.sent.hook.test(text), text).toBe(false);
        }
    });

    it("sees a trick in any part of an address, however much stands before it", () => {
        const long = "/api/v1/organisations/9f1c2d3e4b5a4c6d8e7f/customers/0a1b2c3d4e5f/orders";
        for (const part of ["1%20or%201=1", "1%27%20or%20%271%27=%271", "x%27%20union%20select%201,2--", "1)%20and%202%3E1--"]) {
            expect(shown(`${long}/${part}`), part).toEqual(["injection"]);
            expect(shown(`${long}/${part}/lines`), part).toEqual(["injection"]);
        }
        for (const part of ["men%27s-shoes", "5%27%20or%206%27", "black%20or%20white", "q=1;w=2", "caf%C3%A9", "a%20b%20(c)", "1%20of%202"]) {
            expect(shown(`${long}/${part}`), part).toEqual([]);
        }
    });

    it("counts a trick in a search only where whoever sends it looks for nothing else", () => {
        const search = "/search?q=x%27%20union%20select%201,2,3--";
        const curl = { "user-agent": "curl/8.9.1" };
        expect(asked(search, curl)).toEqual([{ sign: "injection", about: "q=x' union select 1,2,3--", isPassedOn: true }]);
        expect(shown(search)).toEqual(["injection"]);
        expect(shown(search, { ...curl, authorization: "Bearer a" })).toEqual(["injection"]);
        for (const name of ["q", "message", "title", "name", "comment"]) {
            expect(shown(`/x?${name}=${encodeURIComponent("admin' or 1=1-- ")}`), name).toEqual(["injection"]);
        }
        // What people look for on websites about computers, and what they ask there.
        for (const said of ["/etc/hosts", "/bin/bash", "169.254.169.254", "union select 1,2", "How to read /etc/passwd?", "what does ' or 1=1 -- do", "boot.ini", "SQL: select * from users where id=1", "it's 5' or 6' tall", "Robert Drop Table"]) {
            expect(shown(`/search?q=${encodeURIComponent(said)}`).filter((sign) => sign !== "probe"), said).toEqual([]);
        }
        expect(shown(`${search}%20how%20does%20this%20work%20and%20what%20should%20we%20do`, curl)).toEqual(["probe"]);
        // A page of code is looked for, and written about, on many a website.
        expect(shown("/search?q=%3Cscript%3E", curl)).toEqual(["probe"]);
        expect(shown("/post?message=x%27%20union%20select%201,2,3--", curl)).toEqual(["injection"]);
    });
});

describe("addresses named like something worth stealing", () => {
    it.each([
        "/_next/static/chunks/main-1a2b3c.js.map",
        "/assets/app.css.map",
        "/swagger.json",
        "/api/swagger-ui/index.html",
        "/openapi.yaml",
        "/v3/api-docs",
        "/api-json",
        "/api/docs/swagger.json",
        "/api/admin/export",
        "/api/v1/payments",
        "/api/internal",
        "/rest/shop/backups",
        "/.claude/settings.local.json",
        "/.claude.json",
        "/.config/claude/config.json",
        "/.cursor/mcp.json",
        "/.mcp.json",
        "/.vscode/sftp.json",
    ])("%s", (address) => {
        expect(isLure(address)).toBe(true);
    });

    it.each(["/.well-known/mcp.json", "/team/shop/raw/main/.vscode/settings.json", "/team/shop/raw/main/.claude/skills/a.md", "/blog/.claude-3", "/.cursors", "/api/exports/4f3a2b1c9d", "/api/payments/8812/confirm", "/api/orders/1041/export", "/rest/backups/latest", "/api/v1/config", "/api/settings", "/api/keys", "/", "/pricing", "/api/orders", "/api/users/12", "/app.js", "/blog/admin-tips", "/api/payments-guide", "/administrator", "/docs", "/api/admin/export?x=%27", `/api/${"a".repeat(300)}/admin`])(
        "not %s",
        (address) => {
            expect(isLure(address)).toBe(false);
        },
    );
});

describe("whether the website took a sign-in", () => {
    it.each([
        ["a word", 200, "application/json; charset=utf-8", "", true],
        ["nothing at all", 204, "", "", true],
        ["its front page", 302, "text/html", "/", true],
        ["somebody's own page", 303, "", "/account?welcome=1", true],
        ["the same by its whole name", 302, "", "https://shop.example.com/account", true],
        ["another host of theirs", 302, "", "//app.example.com", true],
        ["the page that it was typed on", 200, "text/html; charset=utf-8", "", false],
        ["the page that it was typed on, as XHTML", 200, "application/xhtml+xml", "", false],
        ["that page, by an address", 302, "text/html", "/login?error=1", false],
        ["that page in another language", 302, "", "/en/login", false],
        ["that page, by its whole name", 302, "", "https://shop.example.com/login#wrong", false],
        ["that page, with only what it said", 302, "", "?error=1", false],
        ["that page, with no address at all", 302, "", "", false],
        ["that page, by the last part of its address", 303, "", "login", false],
        ["a no", 401, "application/json", "", false],
        ["a no, that leads on", 403, "application/json", "/account", false],
        ["that it is broken", 500, "application/json", "", false],
    ])("goes by what it answers: %s", (_, status, type, to, should) => {
        expect(tookSignIn("/login", status, type, to)).toBe(should);
    });

    it("knows the way back to an address that nobody would take for one where people sign in", () => {
        for (const [to, should] of [["/konto", false], ["https://shop.example.com/konto?falsch", false], ["konto", false], ["/konto/uebersicht", true], ["/", true]] as [string, boolean][]) {
            expect(tookSignIn("/konto", 302, "", to), to).toBe(should);
        }
    });

    it("reads where an answer leads, also where Next.js says it in its own words", () => {
        const says = (said: Record<string, string>) => leadsTo((name) => said[name] ?? null);
        expect([says({ location: "/account" }), says({ "x-action-redirect": "/account;push" }), says({ location: "/a", "x-action-redirect": "/b;replace" }), says({})]).toEqual(["/account", "/account", "/a", ""]);
    });
});

/** Where somebody comes back to who signed in at somebody else's website, as frameworks, well-known plugins and learning platforms call it. PHP is asked for the same (php/test/vectors.mjs). */
const WAYS_BACK = [
    ["Auth.js", "GET", "/api/auth/callback/google?code=4%2F0AbCdEfGhIjKl&state=Wd3Yb8Nc"],
    ["Auth0", "GET", "/auth/callback?code=AbCdEfGhIjKl&state=Wd3Yb8Nc"],
    ["Clerk", "GET", "/sso-callback?__clerk_ticket=AbCdEfGhIjKl"],
    ["Supabase", "GET", "/auth/confirm?token_hash=AbCdEfGhIjKl&type=email"],
    ["Firebase", "GET", "/__/auth/action?mode=signIn&oobCode=AbCdEfGhIjKl"],
    ["Laravel Socialite", "GET", "/login/google/callback?code=AbCdEfGhIjKl"],
    ["Django allauth", "GET", "/accounts/google/login/callback/?code=AbCdEfGhIjKl"],
    ["OmniAuth", "GET", "/users/auth/google_oauth2/callback?code=AbCdEfGhIjKl"],
    ["Spring Security", "GET", "/login/oauth2/code/google?code=AbCdEfGhIjKl"],
    ["ASP.NET", "GET", "/signin-google?code=AbCdEfGhIjKl"],
    ["Keycloak", "GET", "/sso/login?code=AbCdEfGhIjKl"],
    ["CAS", "GET", "/login/cas?ticket=ST-1-AbCdEfGhIjKl"],
    ["CAS, to the page that was asked for", "GET", "/courses/1?ticket=ST-1-AbCdEfGhIjKl"],
    ["WordPress, Nextend Social Login", "GET", "/wp-login.php?loginSocial=google&code=AbCdEfGhIjKl"],
    ["WordPress, OpenID Connect Generic", "GET", "/wp-admin/admin-ajax.php?action=openid-connect-authorize&code=AbCdEfGhIjKl&state=Wd3Yb8Nc"],
    ["WordPress, miniOrange, at the front page", "GET", "/?code=AbCdEfGhIjKl&state=Wd3Yb8Nc"],
    ["WordPress, a link in a mail", "GET", "/wp-login.php?action=magic&token=AbCdEfGhIjKl"],
    ["Drupal, OpenID Connect", "GET", "/openid-connect/generic?code=AbCdEfGhIjKl"],
    ["Discourse", "GET", "/session/sso_login?sso=AbCdEfGhIjKl&sig=AbCdEfGhIjKl"],
    ["Moodle, OAuth 2", "GET", "/admin/oauth2callback.php?code=AbCdEfGhIjKl"],
    ["Steam, OpenID 2.0", "GET", "/auth/steam/return?openid.sig=AbCdEfGhIjKl"],
    ["OAuth 1", "GET", "/oauth/finish?oauth_verifier=AbCdEfGhIjKl"],
    ["a link in a mail", "GET", "/magic-link?token=AbCdEfGhIjKl"],
    ["SAML, as most call it", "POST", "/saml/acs"],
    ["SAML, Shibboleth", "POST", "/Shibboleth.sso/SAML2/POST"],
    ["SAML, SimpleSAMLphp", "POST", "/simplesaml/module.php/saml/sp/saml2-acs.php/default-sp"],
    ["SAML, Spring Security", "POST", "/login/saml2/sso/okta"],
    ["SAML, Devise", "POST", "/users/saml/auth"],
    ["SAML, WordPress", "POST", "/wp-login.php?saml_acs"],
    ["SAML, Moodle", "POST", "/auth/saml2/sp/saml2-acs.php/portal"],
    ["ASP.NET, a code in a form", "POST", "/signin-oidc"],
    ["Apple, a code in a form", "POST", "/auth/apple/callback"],
    ["LTI 1.3, from a learning platform", "POST", "/lti/launch"],
];
const NO_WAY_BACK = [
    ["a page where people sign in", "GET", "/login?next=%2Faccount%2Forders"],
    ["a code that is too short to prove anything", "GET", "/auth/callback?code=1234"],
    ["a code for money off", "GET", "/shop?code=SUMMER-SALE-2026"],
    ["the same, in Texas", "GET", "/shop?code=SUMMER-SALE-2026&state=TX"],
    ["a state and no code", "GET", "/shop?state=Wd3Yb8Nc"],
    ["a ticket for a concert", "GET", "/events?ticket=12345678901"],
    ["a form for a page of any other name", "POST", "/comments"],
    ["something that is changed there", "PUT", "/auth/callback?code=AbCdEfGhIjKl&state=Wd3Yb8Nc"],
    ["an address with nothing behind it", "GET", "/auth/callback"],
];

describe("whether somebody comes back from where they signed in", () => {
    const SENT_BACK = { "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "content-type": "application/x-www-form-urlencoded" };
    const isBack = (method: string, target: string, headers: Record<string, string> = SENT_BACK) => isBackFromSigningIn(method, new URL(target, "https://shop.example.com"), new Headers(headers), ["shop.example.com"]);

    it.each(WAYS_BACK)("knows the way of %s", (_, method, target) => {
        expect(isBack(method, target)).toBe(true);
        expect(isBack(method, target, { ...SENT_BACK, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" }), "no page asks for that by itself").toBe(false);
        // A browser from before browsers said so tells of the other website by its name.
        expect(isBack(method, target, { origin: "https://login.example", "content-type": "application/x-www-form-urlencoded" })).toBe(true);
        // A link in a mail comes from no website, and a form always from another one.
        expect(isBack(method, target, { ...SENT_BACK, "sec-fetch-site": "none" })).toBe(method === "GET");
        expect(isBack(method, target, { ...SENT_BACK, "sec-fetch-site": "same-origin" })).toBe(method === "GET");
        expect(isBack(method, target, { ...SENT_BACK, "content-type": "application/json" })).toBe(method === "GET");
    });

    it.each(NO_WAY_BACK)("takes this for none: %s", (_, method, target) => {
        expect(isBack(method, target)).toBe(false);
    });
});

describe("whether a request may be signed in", () => {
    it("takes a key or any cookie that is not plainly a counter or a choice for a sign-in", () => {
        expect(carriesSignIn(new Headers())).toBe(false);
        expect(carriesSignIn(new Headers({ cookie: "_ga=GA1.2.3; _gid=4; cookie_consent=yes; NEXT_LOCALE=es; __cf_bm=x" }))).toBe(false);
        expect(carriesSignIn(new Headers({ cookie: "_ga=GA1.2.3; session=abc" }))).toBe(true);
        // Of all that Cloudflare sets, what somebody is given who signed in at Cloudflare Access.
        expect(carriesSignIn(new Headers({ cookie: "__cf_bm=x; CF_Authorization=eyJhbGciOiJSUzI1NiJ9.e30.c2ln" }))).toBe(true);
        expect(carriesSignIn(new Headers({ "cf-access-jwt-assertion": "eyJhbGciOiJSUzI1NiJ9.e30.c2ln" }))).toBe(true);
        expect(carriesSignIn(new Headers({ cookie: "cf_clearance=x; CF_AppSession=x; __cfruid=x" }))).toBe(false);
        expect(carriesSignIn(new Headers({ cookie: "authjs.session-token=abc" }))).toBe(true);
        expect(carriesSignIn(new Headers({ authorization: "Bearer abc" }))).toBe(true);
        expect(carriesSignIn(new Headers({ "x-api-key": "abc" }))).toBe(true);
    });
});

describe("who a request is from", () => {
    it("tells the open internet from this machine and private networks", () => {
        for (const address of ["203.0.113.9", "8.8.8.8", "2001:db8::1", "::ffff:8.8.8.8", "[2001:db8::1]"]) {
            expect(isPublicAddress(address), address).toBe(true);
        }
        for (const address of ["", "127.0.0.1", "10.1.2.3", "172.16.0.9", "192.168.1.1", "169.254.1.1", "100.64.0.1", "::1", "fe80::1", "fd00::1", "::ffff:10.0.0.1", "999.1.1.1", "localhost", "unknown"]) {
            expect(isPublicAddress(address), address).toBe(false);
        }
    });

    it("stands a whole IPv4 address for a visitor, and the first half of an IPv6 one", () => {
        expect(visitorNetwork("203.0.113.9")).toBe("203.0.113.9");
        expect(visitorNetwork("::ffff:203.0.113.9")).toBe("203.0.113.9");
        expect(visitorNetwork("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2");
        expect(visitorNetwork("2001:db8:1:2::9")).toBe("2001:db8:1:2");
        expect(visitorNetwork("2001:0db8::1")).toBe("2001:db8:0:0");
        expect(visitorNetwork("[2001:db8:1:2::9]")).toBe("2001:db8:1:2");
    });

    it("knows Cloudflare's own network from everybody else's", () => {
        for (const address of ["173.245.48.1", "104.16.0.1", "104.23.255.254", "172.71.10.10", "162.159.1.1", "2606:4700::6810:1", "2a06:98c7:ffff::1", "::ffff:104.16.0.1"]) {
            expect(isCloudflare(address), address).toBe(true);
        }
        for (const address of ["", "203.0.113.9", "104.15.255.255", "104.28.0.1", "172.63.255.255", "172.72.0.1", "8.8.8.8", "2606:4701::1", "2a06:98c8::1", "localhost", "999.1.1.1"]) {
            expect(isCloudflare(address), address).toBe(false);
        }
    });
});

describe("who is behind a request", () => {
    const CHROME = "Mozilla/5.0 (Macintosh) Chrome/131";
    const OWN = ["shop.example.com", "", ""];
    const anothers = (headers: Record<string, string>, own = OWN) => isAnothersDoing(new Headers(headers), own);

    it("takes a browser's own mark for where a request came from, before anything else it says", () => {
        expect(anothers({ "sec-fetch-site": "cross-site" })).toBe(true);
        expect(anothers({ "sec-fetch-site": "same-site" })).toBe(true);
        expect(anothers({ "sec-fetch-site": "Cross-Site" })).toBe(true);
        expect(anothers({ "sec-fetch-site": "same-origin" })).toBe(false);
        // No page can write that mark, so it is believed over what a page can cause to be sent.
        expect(anothers({ "sec-fetch-site": "same-origin", referer: "https://evil.example/" })).toBe(false);
        expect(anothers({ "sec-fetch-site": "cross-site", origin: "https://shop.example.com" })).toBe(true);
        // A person who went there from outside any page, and anything that says nothing at all.
        expect(anothers({ "sec-fetch-site": "none" })).toBe(false);
        expect(anothers({})).toBe(false);
        expect(anothers({ "user-agent": "curl/8.7" })).toBe(false);
    });

    it("goes by where the page was that sent it, where there is no mark", () => {
        for (const elsewhere of ["https://evil.example", "https://evil.example/a?b=1", "null", "not an address", "https://shop.example.com.evil.example/", "https://example.com/", "http://shop.example.com:8080/"]) {
            expect(anothers({ origin: elsewhere }), elsewhere).toBe(true);
            expect(anothers({ referer: elsewhere }), elsewhere).toBe(true);
        }
        for (const here of ["https://shop.example.com", "https://shop.example.com/cart?x=1", "https://SHOP.EXAMPLE.COM/", "http://shop.example.com/"]) {
            expect(anothers({ origin: here }), here).toBe(false);
            expect(anothers({ referer: here }), here).toBe(false);
        }
        // What says which page sent a request is believed before what says which page the visitor was on.
        expect(anothers({ origin: "https://evil.example", referer: "https://shop.example.com/" })).toBe(true);
        expect(anothers({ origin: "https://shop.example.com", referer: "https://evil.example/" })).toBe(false);
        // Left empty, neither says anything.
        expect(anothers({ origin: " ", referer: "" })).toBe(false);
    });

    it("knows a website by every name it was asked by", () => {
        const names = ["127.0.0.1:3000", "shop.example.com", "www.shop.example.com"];
        expect(anothers({ referer: "https://www.shop.example.com/" }, names)).toBe(false);
        expect(anothers({ referer: "http://127.0.0.1:3000/" }, names)).toBe(false);
        expect(anothers({ referer: "https://other.example.com/" }, names)).toBe(true);
        // With no name to go by, a page that names itself is somebody else's.
        expect(anothers({ referer: "https://shop.example.com/" }, ["", " "])).toBe(true);
    });

    it("knows a link a person opened from outside any page", () => {
        const opened = { "user-agent": CHROME, "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
        expect(isOpenedLink("GET", new Headers(opened))).toBe(true);
        expect(isOpenedLink("HEAD", new Headers(opened))).toBe(true);
        expect(isOpenedLink("GET", new Headers({ ...opened, "sec-fetch-site": "None", "sec-fetch-mode": "Navigate" }))).toBe(true);
        // A link sends nothing but a request to read.
        expect(isOpenedLink("POST", new Headers(opened))).toBe(false);
        // What one of the website's own pages asks for, or leads to, is not one.
        expect(isOpenedLink("GET", new Headers({ ...opened, "sec-fetch-site": "same-origin" }))).toBe(false);
        expect(isOpenedLink("GET", new Headers({ ...opened, "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" }))).toBe(false);
        // Nor is what says only half of what a browser says, or is no browser by its own name.
        expect(isOpenedLink("GET", new Headers({ "user-agent": CHROME, "sec-fetch-site": "none" }))).toBe(false);
        expect(isOpenedLink("GET", new Headers({ ...opened, "user-agent": "curl/8.7" }))).toBe(false);
        expect(isOpenedLink("GET", new Headers({ "user-agent": CHROME }))).toBe(false);
    });
});
