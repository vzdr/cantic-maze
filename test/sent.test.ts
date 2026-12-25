// What is sent with a request: that a trick in it is seen, whichever way it is sent, and that nothing a person
// writes, and no password, ever counts for one.

import { createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { PassThrough } from "node:stream";

import { afterEach, describe, expect, it } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { createMaze, type MazeContext } from "../src/core.js";
import { asRuled, goesThroughKnownHole, signsOf } from "../src/hunt.js";
import { mazeNode } from "../src/node.js";
import { rules } from "../src/rules.js";
import { huntInOrdinarySent, LOOKED_AT, signsInSent, triedIn } from "../src/sent.js";
import { beginningOf } from "../src/small.js";
import { ENDPOINT, fakeMaze, mazeCalls, pack, quickest, quiet, SITE_KEY, visit, warmed, within } from "./helpers.js";

const JSON_TYPE = "application/json";
const FORM_TYPE = "application/x-www-form-urlencoded";
/** A mail address that is none, and does something to a database that takes it as it is. */
const NO_ADDRESS = "x' or '1'='1";
const signs = (type: string, sent: string, isBare = true, isCut = false, isTool = false) => signsInSent(type, sent, isCut, { isBare, isTool }).map((found) => found.sign);
const parts = (fields: [head: string, value: string][], boundary = "----b7f") => `${fields.map(([head, value]) => `--${boundary}\r\nContent-Disposition: form-data; ${head}\r\n\r\n${value}\r\n`).join("")}--${boundary}--\r\n`;
const PARTS_TYPE = "multipart/form-data; boundary=----b7f";

describe("what somebody tries who signs in", () => {
    /** One app, which writes a sign-in in a way of its own: with a password, and at a moment. */
    const APPS: [string, (password: string, moment: number) => [type: string, typed: string]][] = [
        ["as JSON", (password, moment) => [JSON_TYPE, JSON.stringify({ email: "ana@mail.net", password, sentAt: 1_766_500_000 + moment, requestId: `r-${moment}` })]],
        ["as JSON within JSON", (password, moment) => [JSON_TYPE, JSON.stringify({ user: { email: "ana@mail.net", heslo: password, device: { model: "X", local_time: `18:0${moment}` } }, meta: { nonce: moment } })]],
        ["as a form", (password, moment) => [FORM_TYPE, `email=ana%40mail.net&wachtwoord=${password}&timestamp=${moment}&_token=t${moment}&csrf_token=c${moment}`]],
        ["as a form with one thing in another", (password, moment) => [FORM_TYPE, `user%5Bemail%5D=ana%40mail.net&user%5Bheslo%5D=${password}&user%5Bts%5D=${moment}&meta[device][local_time]=18%3A0${moment}`]],
        ["as a form that writes that with dots", (password, moment) => [FORM_TYPE, `Input.Email=ana%40mail.net&Input.Password=${password}&Input.SentAt=${moment}`]],
        ["in parts, one thing in another", (password, moment) => [PARTS_TYPE, parts([['name="user[login]"', "ana"], ['name="user[senha]"', password], ['name="user[ts]"', String(moment)]])]],
        ["in parts, with a border drawn by lot", (password, moment) => [`multipart/form-data; boundary=dio-${moment}`, parts([['name="login"', "ana"], ['name="senha"', password], ['name="ts"', String(moment)]], `dio-${moment}`)]],
        ["in XML, and nothing beside it", (password) => ["text/xml", `<login name="ana" kodeord="${password}"/>`]],
    ];

    it.each(APPS)("is the same thing however often an app says it, and another one with another password: %s", (_how, says) => {
        const tried = (password: string, moment: number) => triedIn(...says(password, moment));
        expect(new Set([1, 2, 3].map((moment) => tried("last-years", moment))).size).toBe(1);
        expect(new Set(["one", "two", "three"].map((password) => tried(password, 1))).size).toBe(3);
        expect(tried("last-years", 1)).not.toBe(tried("this-years", 2));
    });

    it("goes by everything that may be the password, by whatever name, and by the rest where there is nothing else", () => {
        for (const name of ["token", "code", "otp", "pin", "key", "hash", "birth_date", "dateOfBirth", "id", "user_id", "answer", "heslo", "parola", "\u043f\u0430\u0440\u043e\u043b\u044c", "\u5bc6\u7801", "", "0"]) {
            expect(triedIn(JSON_TYPE, JSON.stringify({ login: "ana", [name]: "a" })), name).not.toBe(triedIn(JSON_TYPE, JSON.stringify({ login: "ana", [name]: "b" })));
            expect(triedIn(FORM_TYPE, `login=ana&${name}=a`), name).not.toBe(triedIn(FORM_TYPE, `login=ana&${name}=b`));
        }
        for (const [one, other] of [['{"uuid":"a"}', '{"uuid":"b"}'], ["state=a", "state=b"], ["", " "], ["[1]", "[2]"], ["null", "true"], ["not a form at all", "nor this"]]) {
            expect(triedIn("", one)).not.toBe(triedIn("", other));
        }
    });
});

describe("a trick in what is sent", () => {
    it.each([
        ["JSON", JSON_TYPE, JSON.stringify({ email: NO_ADDRESS, password: "x" })],
        ["JSON that hides it in numbers", JSON_TYPE, '{"email":"x\\u0027 or \\u00271\\u0027=\\u00271","password":"x"}'],
        ["JSON deep inside", JSON_TYPE, JSON.stringify({ 0: { json: { user: { "work-Email": [NO_ADDRESS] } } } })],
        ["JSON that says it is a text", "text/plain;charset=UTF-8", JSON.stringify([{ email: NO_ADDRESS }])],
        ["JSON that does not say what it is", "", JSON.stringify({ email: NO_ADDRESS })],
        ["a form", FORM_TYPE, new URLSearchParams({ email: NO_ADDRESS, password: "x" }).toString()],
        ["a form that hides it twice", FORM_TYPE, "email=x%2527%2520or%2520%25271%2527%253D%25271"],
        ["a form with names in names", FORM_TYPE, new URLSearchParams({ "user[profile][email]": NO_ADDRESS }).toString()],
        ["a form that holds JSON", FORM_TYPE, new URLSearchParams({ payload: JSON.stringify({ email: NO_ADDRESS }) }).toString()],
        ["a form in parts", PARTS_TYPE, parts([['name="note"', "hello"], ['name="email"', NO_ADDRESS]])],
        ["a form of Next.js's", PARTS_TYPE, parts([['name="1_email"', NO_ADDRESS], ['name="0"', '["$K1"]']])],
        ["what an action of Next.js's was called with, in parts", PARTS_TYPE, parts([['name="0"', JSON.stringify([{ email: NO_ADDRESS }])]])],
        ["XML", "application/soap+xml", `<e:Envelope><e:Body><m:email a="1">x&apos; or &#39;1&#39;=&#x27;1</m:email></e:Body></e:Envelope>`],
        ["what is asked of an API in its own language", JSON_TYPE, JSON.stringify({ query: `mutation { login(email: "${NO_ADDRESS}", password: "x") { id } }` })],
        ["the same as it is", "application/graphql", `{ user(id: "1 union select 1,2 from users") { name } }`],
        ["what was beside it in variables", JSON_TYPE, JSON.stringify({ query: "mutation($email: String!) { login(email: $email) { id } }", variables: { email: NO_ADDRESS } })],
    ])("is seen in %s", (_, type, sent) => {
        expect(signs(type, sent)).toEqual(["injection"]);
        // And whoever sends it with a sign-in, or something that could be one, gains nothing by that.
        expect(signs(type, sent, false)).toEqual(["injection"]);
    });

    it("is seen where the field holds an address, a file's name or a machine's", () => {
        const all: [string, unknown, string][] = [
            ["cloud-keys", { url: "http://169.254.169.254/latest/meta-data/" }, "url=http://169.254.169.254/latest/meta-data/"],
            ["traversal", { file: "../../../etc/passwd" }, "file=../../../etc/passwd"],
            ["traversal", { avatarUrl: "file:///etc/hosts" }, "avatarUrl=file:///etc/hosts"],
            ["command", { host: "example.com; cat /tmp/names" }, "host=example.com; cat /tmp/names"],
            ["exploit", { username: "${jndi:ldap://x/a}" }, "username=${jndi:ldap://x/a}"],
        ];
        for (const [sign, sent, about] of all) {
            expect(signsInSent(JSON_TYPE, JSON.stringify(sent), false, { isBare: true, isTool: false })).toEqual([{ sign, about, isSent: true }]);
        }
    });

    it("is seen where a sign-in asks the database something in the place of a word", () => {
        expect(signs(JSON_TYPE, '{"email":{"$gt":""},"password":{"$gt":""}}')).toContain("injection");
        expect(signs(JSON_TYPE, '{"user":{"login":{"$regex":"^a"},"password":"x"}}')).toEqual(["injection"]);
        expect(signs(FORM_TYPE, "email[$ne]=1&password[$ne]=1")).toContain("injection");
        // An app that asks its database for things in this way does it everywhere but there.
        expect(signs(JSON_TYPE, '{"where":{"objectId":{"$in":["a1","b2"]},"price":{"$lt":5}},"limit":20,"_method":"GET"}')).toEqual([]);
    });

    it("is seen where a name reaches into the program itself, and where a file's name leads out of its folder", () => {
        expect(signs(JSON_TYPE, '{"a":{"__proto__":{"admin":true}}}')).toEqual(["pollution"]);
        expect(signs(JSON_TYPE, '{"constructor":{"prototype":{"admin":true}}}')).toEqual(["pollution"]);
        expect(signs(FORM_TYPE, "__proto__[admin]=1")).toEqual(["pollution"]);
        expect(signs(JSON_TYPE, '{"constructor":"Acme Ltd","prototype":"B-12"}')).toEqual([]);
        for (const name of ["../../app/page.js", "..\\notes.txt", "a/../../b.png", "%2e%2e%2fy.png", "a%2f..%2fy.png", "photo.txt%00.png"]) {
            expect(signs(PARTS_TYPE, parts([[`name="photo"; filename="${name.replace(/\\/g, "\\\\")}"`, "PNG"]])), name).toEqual(["traversal"]);
        }
        for (const name of ["photo.png", "holiday/2026/beach..1.png", "Ana's \\\"best\\\" photo.png", "..hidden", "", "año 2026 (1).pdf"]) {
            expect(signs(PARTS_TYPE, parts([[`name="photo"; filename="${name}"\r\nContent-Type: text/plain`, "../../etc/passwd ' or 1=1 --"]])), name).toEqual([]);
        }
        // Without its kind some websites take a file for a field.
        expect(signs(PARTS_TYPE, parts([['name="email"; filename="a.txt"', NO_ADDRESS]]))).toEqual(["injection"]);
    });

    it("is seen where somebody who is not signed in puts a program on the website", () => {
        const upload = (name: string) => parts([[`name="cv"; filename="${name}"`, "GIF89a"]]);
        for (const name of ["shell.php", "cv.pHp7", "photo.phtml", "a.php.", "a.php ", "a.asp;.jpg", "x.jsp", "page.aspx", ".htaccess", "web.config", ".user.ini", "a.phar"]) {
            expect(signs(PARTS_TYPE, upload(name)), name).toEqual(["exploit"]);
            // Whoever runs the website puts up a page of theirs.
            expect(signs(PARTS_TYPE, upload(name), false), name).toEqual([]);
        }
        for (const name of ["cv.pdf", "index.php.png", "photo.jpg", "my php cv.docx", "notes on asp.net.pdf", "data.json", "archive.zip", "Aspen.jpg", "phpinfo.txt"]) {
            expect(signs(PARTS_TYPE, upload(name)), name).toEqual([]);
        }
        expect(signs("", "<?php echo 1;")).toEqual(["command"]);
        expect(signs(FORM_TYPE, "<?=system('id')?>")).toEqual(["command"]);
        expect(signs("text/xml", '<?xml version="1.0"?><a>1</a>')).toEqual([]);
    });

    it("is seen where a thing is sent that builds itself when it is read", () => {
        for (const said of ['O:21:"JDatabaseDriverMysqli":3:{s:2:"fc"', 'a:1:{i:0;O:8:"stdClass":0:{}}', "rO0ABXNyABFqYXZhLnV0aWw=", '{"rce":"_$$ND_FUNC$$_function(){}()"}', "!!python/object/apply:os.system", "!!javax.script.ScriptEngineManager [", "index/\\think\\app/invokefunction"]) {
            expect(signs(FORM_TYPE, new URLSearchParams({ p: said }).toString()), said).toContain("exploit");
        }
        for (const said of ['a:2:{s:4:"size";s:2:"42";s:6:"colour";s:4:"blue";}', "I think: rethink", "ISO:9001:2015", "Python/Java objects", "video:12:34"]) {
            expect(signs(FORM_TYPE, new URLSearchParams({ p: said }).toString()), said).toEqual([]);
        }
    });

    it("is none in the state of a page in JavaServer Faces, which the website itself has written, unless it builds what runs a program", () => {
        const state = (name: string, value: string) => signs(FORM_TYPE, new URLSearchParams({ form: "form", "form:quantity": "2", [name]: value }).toString());
        // Two things in a list, as Java writes them down.
        const STATE = "rO0ABXVyABNbTGphdmEubGFuZy5PYmplY3Q7kM5YnxBzKWwCAAB4cAAAAAJ1cQB+AAAAAAACdAABMXQAEC9zaG9wL2NhcnQueGh0bWw=";
        expect([state("javax.faces.ViewState", STATE), state("jakarta.faces.ViewState", STATE), state("cart", STATE)]).toEqual([[], [], ["exploit"]]);
        for (const thing of ["org.apache.commons.collections.functors.InvokerTransformer", "com.sun.org.apache.xalan.internal.xsltc.trax.TemplatesImpl", "org.apache.commons.beanutils.BeanComparator"]) {
            for (const before of ["", "a", "ab"]) {
                const sent = new URLSearchParams({ "javax.faces.ViewState": `rO0AB${Buffer.from(before + thing).toString("base64")}` }).toString();
                expect(goesThroughKnownHole({ method: "POST", target: "/", headers: new Headers() }, sent), before + thing).toBe(true);
            }
        }
    });

    it("is seen where it goes through a hole that everybody knows of, whatever field it stands in", () => {
        const goes = (sent: string) => goesThroughKnownHole({ method: "POST", target: "/", headers: new Headers() }, sent);
        expect(goes('{"a":"$1:__proto__:b"}')).toBe(true);
        expect(goes('["$2:constructor:constructor"]')).toBe(true);
        for (const sent of ['["$K1","$undefined",{"a":"$Q2","b":"$$5.00","c":"$D2026-12-23T00:00:00.000Z"}]', '{"price":"$1:50","note":"constructor: ACME, prototype: B-12"}', '{"code":"class A { constructor() { this.a = $1 } }"}']) {
            expect(goes(sent), sent).toBe(false);
        }
    });

    it("is seen where XML reaches for what stands outside of it", () => {
        expect(signs("text/xml", '<?xml version="1.0"?><!DOCTYPE a [<!ENTITY b SYSTEM "file:///etc/hostname">]><a>&b;</a>')).toEqual(["traversal"]);
        expect(signs("application/xml", '<!DOCTYPE cXML SYSTEM "http://xml.cxml.org/schemas/cXML/1.2.014/cXML.dtd"><cXML><id>1</id></cXML>')).toEqual([]);
        // Some send it in a field of a form.
        const [reaches, declares, holds] = ['<!DOCTYPE a [<!ENTITY % b SYSTEM "https://www.example.com/a.dtd">%b;]><a/>', '<!DOCTYPE cXML SYSTEM "http://xml.cxml.org/cXML.dtd"><cXML/>', '<!DOCTYPE a [<!ENTITY b "Doe">]><a>&b;</a>'];
        for (const [name, inWhat] of [["xml", FORM_TYPE], ["message", FORM_TYPE], ["xml", JSON_TYPE], ["message", JSON_TYPE]]) {
            const sent = (value: string) => (inWhat === JSON_TYPE ? JSON.stringify({ [name]: value }) : `${name}=${encodeURIComponent(value)}`);
            expect(signs(inWhat, sent(reaches)), `${name} in ${inWhat}`).toContain("traversal");
            expect(signs(inWhat, sent(`<?xml version="1.0"?>\n${reaches}`)), `${name} in ${inWhat}`).toContain("traversal");
            expect([declares, holds].flatMap((value) => signs(inWhat, sent(value))), `${name} in ${inWhat}`).not.toContain("traversal");
            expect(signs(inWhat, sent(`How do I keep my server from reading ${reaches}?`)), "somebody who asks about it").not.toContain("traversal");
        }
    });

    it("is seen in what is cut off before its end", () => {
        const long = `{"email":${JSON.stringify(NO_ADDRESS)},"note":"${"a".repeat(LOOKED_AT)}`;
        expect(signs(JSON_TYPE, long.slice(0, LOOKED_AT), true, true)).toEqual(["injection"]);
        expect(signs(FORM_TYPE, `email=${encodeURIComponent(NO_ADDRESS)}&note=${"a".repeat(1000)}`, true, true)).toEqual(["injection"]);
    });
});

describe("a field whose name says nothing", () => {
    const TRICK = "7' or '1'='1";
    const form = (fields: Record<string, string>) => new URLSearchParams(fields).toString();

    it("is looked at too, whatever it is called", () => {
        for (const name of ["p", "category", "ref", "input_3", "fields[5]", "wp_x_12", "customerNo", "ctl00$Main$txtA", "tab", "invoice"]) {
            expect(signs(FORM_TYPE, form({ [name]: TRICK })), name).toEqual(["injection"]);
            expect(signs(JSON_TYPE, JSON.stringify({ [name]: TRICK })), name).toEqual(["injection"]);
        }
        expect(signs(JSON_TYPE, JSON.stringify([TRICK]))).toEqual(["injection"]);
        expect(signs(FORM_TYPE, `p=${"%c0%ae%c0%ae%c0%af".repeat(4)}etc`)).toEqual(["traversal"]);
    });

    it("shows whoever is signed in the same, and nothing where they keep a whole program there, a question to a database or a page", () => {
        // Anybody can write a sign-in down: it opens nothing here.
        expect(signs(JSON_TYPE, JSON.stringify({ input_3: TRICK }), false)).toEqual(["injection"]);
        const kept = [
            "SELECT id, total FROM orders WHERE status = 'open' AND total > 100 ORDER BY id", "SELECT * FROM users WHERE id = 1", "DELETE FROM carts WHERE updated_at < now() - interval '30 days'",
            "for f in *.log; do\n  gzip \"$f\"\ndone\necho done", "server {\n  listen 80;\n  root /var/www/html;\n}", "/etc/nginx/nginx.conf", "/usr/bin/python3", "../templates/mail.tpl",
            '<div class="a">\n  <p>It\'s nice</p>\n</div>', "if (a == 'b' || c == 'd') {\n  go();\n}", "{{ user.first_name }}", "${total} EUR", "status = 'open' or status = 'new'", "0 3 * * * /usr/local/bin/backup.sh",
        ];
        for (const said of kept) {
            expect(signs(JSON_TYPE, JSON.stringify({ input_3: said }), false), said).toEqual([]);
        }
    });

    it("shows nothing where somebody writes about it, and nothing in more than a line or two", () => {
        for (const said of [`Why does ${TRICK} work on my site? Please help`, `${"It says so in the manual. ".repeat(45)}${TRICK}`, `It said this:\nerror near line 7\n${TRICK}\nand then nothing more`, `Hola, mi formulario recibe ${TRICK} y no se que es, gracias por la ayuda`]) {
            expect(signs(FORM_TYPE, form({ input_3: said })), said.slice(0, 60)).toEqual([]);
        }
    });

    it("counts pieces of a page only from a program that somebody runs by hand", () => {
        const sent = JSON.stringify({ root: "<html><body onload=\"a()\"></body></html>", args: "x", iframeRef: "<iframe src='https://a.example'></iframe>" });
        expect(signs(JSON_TYPE, sent)).toEqual([]);
        expect(new Set(signs(JSON_TYPE, sent, true, false, true))).toEqual(new Set(["script"]));
    });

    it("counts a trick in a search or a text only where there is nothing else in it, whoever sends it", () => {
        for (const name of ["q", "query", "search", "searchTerm", "keyword", "buscar", "name", "message", "title", "first_name", "comment", "address"]) {
            for (const [isBare, isTool] of [[true, false], [true, true], [false, false], [false, true]]) {
                expect(signs(JSON_TYPE, JSON.stringify({ [name]: TRICK }), isBare, false, isTool), name).toEqual(["injection"]);
                expect(signs(JSON_TYPE, JSON.stringify({ [name]: `What does ${TRICK} do on my website, please?` }), isBare, false, isTool), name).toEqual([]);
                // A piece of a page is nobody's name, and no message by itself. People search for one, and ask about it in a title. And pages send themselves.
                const isTold = isBare && isTool && ["name", "message", "first_name", "comment", "address"].includes(name);
                expect(signs(JSON_TYPE, JSON.stringify({ [name]: "<script>alert(1)</script>" }), isBare, false, isTool), name).toEqual(isTold ? ["script"] : []);
            }
        }
    });

    it("counts a trick in the name of a field, which a website may put into a question to its database as it is", () => {
        const name = "role='admin' where id=1 -- ";
        expect(signs(JSON_TYPE, JSON.stringify({ [`x' or 1=1 -- `]: 1 }))).toEqual(["injection"]);
        expect(signs(JSON_TYPE, JSON.stringify({ user: { [`id; drop table users`]: true } }))).toEqual(["injection"]);
        expect(signs(FORM_TYPE, `${encodeURIComponent("x' or 1=1 -- ")}=1`)).toEqual(["injection"]);
        // Names that people make up for theirs, in many languages, and texts that stand in the place of names.
        for (const ordinary of ["First name", "Prénom d'usage", "¿Cuántos son?", "Größe (cm)", "名前", "It's 5' or 6' tall", "items[0][price]", "$set", "user.email", "@type", "#text", "ctl00$Main$txtA", "%", "a/b", "Yes / No", "Do you agree to the terms & conditions?", name.split("=")[0]]) {
            expect(signs(JSON_TYPE, JSON.stringify({ [ordinary]: "x", in: { [ordinary]: 1 } })), ordinary).toEqual([]);
        }
    });
});

describe("what people send", () => {
    const HOSTILE = `Look what my form was sent: <script>alert(1)</script> ${NO_ADDRESS} union select 1,2 from users; drop table a -- {{7*7}} \${jndi:x} ../../../etc/passwd http://169.254.169.254/`;

    it("shows nothing, whatever stands in what they write freely", () => {
        const written = Object.fromEntries(["name", "message", "title", "content", "body", "comment", "description", "search", "q", "notes", "first_name", "company", "address", "city", "answer", "code", "sql", "html", "css", "status", "bio", "subject"].map((name) => [name, HOSTILE]));
        for (const bare of [true, false]) {
            expect(signs(JSON_TYPE, JSON.stringify(written), bare)).toEqual([]);
            expect(signs(FORM_TYPE, new URLSearchParams(written).toString(), bare)).toEqual([]);
            expect(signs(PARTS_TYPE, parts(Object.entries(written).map(([name, value]) => [`name="${name}"`, value])), bare)).toEqual([]);
            expect(signs("text/plain", HOSTILE, bare)).toEqual([]);
        }
    });

    it("shows nothing of a password: it is never looked at, whatever it is called", () => {
        for (const name of ["password", "passwd", "pwd", "user_password", "newPassword", "password_confirmation", "email_password", "token", "csrf_token", "otp", "pin", "client_secret", "contraseña", "senha", "kennwort", "mot_de_passe", "g-recaptcha-response-captcha", "id_token"]) {
            for (const value of [NO_ADDRESS, "';--", "a\"; drop table x", "../../../etc/passwd"]) {
                expect(signs(JSON_TYPE, JSON.stringify({ email: "ana@mail.net", [name]: value })), `${name}: ${value}`).toEqual([]);
                expect(signs(FORM_TYPE, new URLSearchParams({ email: "ana@mail.net", [name]: value }).toString()), `${name}: ${value}`).toEqual([]);
            }
        }
    });

    it("shows nothing in a small field, of all the odd things that rightly stand there", () => {
        const all: [string, string][] = [
            ["email", "o'connor+shop@mail.net"], ["email", '"Ana (work)" <ana@mail.net>'], ["phone", "+52 (55) 1234-5678 ext. 9"], ["phone", "0049/30/1234-5"], ["date", "12/24/2026 -- 12/26/2026"], ["price", "1,299.00 €"],
            ["size", '55" or 65"'], ["height", "6'2\""], ["sort", "-price,name;asc"], ["order_by", "name desc"], ["id", "gid://shop/Product/1041"], ["id", "urn:uuid:3f2a9c1e-8b7d-4c6f-9a0b-1d2e3f4a5b6c"], ["type", "text/html; charset=utf-8"],
            ["user", "D'Angelo & Sons"], ["username", "select"], ["login", "union.jack"], ["zip", "SW1A 1AA"], ["host", "db-1.example.com:5432"], ["timezone", "America/Mexico_City"], ["url", "https://shop.example.com/a?x=1&y=../b#c"],
            ["url", "https://blog.example.com/what's-new-and-what='old'"], ["image", "data:image/png;base64,iVBORw0KGgo="], ["path", "../assets/photo.png"], ["file", "C:\\Users\\ana\\report.pdf"], ["redirect", "/account?tab=orders"], ["number", "23 bis"],
        ];
        for (const [name, value] of all) {
            for (const bare of [true, false]) {
                expect(signs(JSON_TYPE, JSON.stringify({ [name]: value }), bare), `${name}: ${value}`).toEqual([]);
            }
        }
    });

    it("shows nothing in a whole text that somebody signed in keeps under a small name", () => {
        const words = '<p class="a">Screens of 55" and <b>more</b>, from {{ config.shop_name }}</p>\nThanks!';
        expect(signs(JSON_TYPE, JSON.stringify({ order_email: words, welcome_mail: "Thank you for your order. ".repeat(50) + NO_ADDRESS }), false)).toEqual([]);
        // Nor in a size that stands in it, from somebody who is not.
        expect(signs(JSON_TYPE, JSON.stringify({ order_email: words }), true)).toEqual([]);
    });

    it("shows whatever it says that it is: a website that reads JSON does not ask", () => {
        for (const type of ["", " Application/JSON; charset=utf-8", "application/vnd.api+json", "image/png", "application/octet-stream", "application/csp-report", "application/x-ndjson", "x", FORM_TYPE, PARTS_TYPE, "text/xml"]) {
            expect(signs(type, JSON.stringify({ email: NO_ADDRESS })), type).toEqual(["injection"]);
        }
        // What a browser reports by itself says what a website told it, and where it was.
        const report = [{ type: "csp-violation", age: 10, url: "https://shop.example.com/a?b='c", user_agent: "Mozilla/5.0", body: { blockedURL: "inline", originalPolicy: "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.example.net; report-uri /reports", sample: "document.write('x')" } }];
        expect(signs("application/reports+json", JSON.stringify(report))).toEqual([]);
    });

    it("breaks nothing, whatever it is", () => {
        for (const sent of ["", " ", "{", "[", "null", "[]", "{}", "=", "&&&", "%", "%zz=1", "a=%E0%A4%A", "--", "----b7f\r\n", "<", "<a", "\u0000", '{"a":', '"', "[".repeat(50_000), `${"[".repeat(50_000)}${"]".repeat(50_000)}`, '{"a":'.repeat(20_000)]) {
            for (const type of ["", JSON_TYPE, FORM_TYPE, PARTS_TYPE, "multipart/form-data", "text/xml", "application/graphql", "text/plain"]) {
                for (const isCut of [true, false]) {
                    expect(() => signs(type, sent, true, isCut), `${type}: ${sent.slice(0, 20)}`).not.toThrow();
                }
            }
        }
    });

    it("is seen behind a thousand others too, and a thousand of them add up to nothing", () => {
        const many = (last: Record<string, string>) => [...Array.from({ length: 2000 }, (_, at) => ({ id: `gid://shop/P/${at}`, size: `${at}' x 6'`, email: `d'or.${at}@mail.net`, price: "--", date: "2026-12-23T10:00:00Z", p: `or ${at}` })), last];
        expect(signs(JSON_TYPE, JSON.stringify(many({ id: "1" })))).toEqual([]);
        expect(signs(JSON_TYPE, JSON.stringify(many({ id: "1" })), false)).toEqual([]);
        expect(signs(JSON_TYPE, JSON.stringify(many({ id: NO_ADDRESS })).slice(-LOOKED_AT).replace(/^[^{]*/, "["))).toEqual(["injection"]);
        expect(signs(JSON_TYPE, JSON.stringify(many({ p: NO_ADDRESS })).slice(-LOOKED_AT).replace(/^[^{]*/, "["))).toEqual(["injection"]);
    });

    it("is read in a moment, however it is made", () => {
        const fill = (piece: string) => piece.repeat(Math.ceil(LOOKED_AT / piece.length)).slice(0, LOOKED_AT);
        const nasty: [string, string][] = [
            [JSON_TYPE, `{"id":"${fill("' or ")}"}`],
            [JSON_TYPE, `{"id":[${Array.from({ length: 6000 }, () => `"${"' or ".repeat(4)}"`).join(",")}]}`],
            [JSON_TYPE, fill('{"id":')],
            [JSON_TYPE, fill('"a":"')],
            [JSON_TYPE, `"${fill("\\")}`],
            [JSON_TYPE, JSON.stringify({ query: `query{${fill('a:"')}` })],
            [FORM_TYPE, fill("id=%27+or+&")],
            // Thousands of fields, no two alike, and none of them plain.
            [FORM_TYPE, Array.from({ length: 12_000 }, (_, at) => `id=${at}%27+o`).join("&").slice(0, LOOKED_AT)],
            [FORM_TYPE, Array.from({ length: 12_000 }, (_, at) => `f${at}=${at}'`).join("&").slice(0, LOOKED_AT)],
            [JSON_TYPE, JSON.stringify(Array.from({ length: 6000 }, (_, at) => ({ id: `${at}' or`, p: `x ${at};` }))).slice(0, LOOKED_AT)],
            [JSON_TYPE, JSON.stringify(Array.from({ length: 4000 }, (_, at) => ({ id: `${at}' or`, p: `x ${at};` })))],
            [FORM_TYPE, fill("a[")],
            [PARTS_TYPE, fill("------b7f\r\n")],
            [PARTS_TYPE, fill('------b7f\r\nContent-Disposition: form-data; name="id"; filename="')],
            ["text/xml", fill("<id>")],
            ["text/xml", fill("<id a")],
            ["text/xml", fill("<!ENTITY ")],
            ["text/xml", `<!DOCTYPE a>${fill("<!entity a ")}`],
            ["", fill(" ")],
        ];
        for (const [type, sent] of nasty) {
            for (const isCut of [true, false]) {
                expect(quickest(() => void signs(type, sent, true, isCut)), `${type}: ${sent.slice(0, 30)}`).toBeLessThan(within(150));
            }
        }
        // What nearly everybody sends takes no time at all.
        const usual = JSON.stringify({ email: "ana@mail.net", password: "correct-horse", remember: true, items: [{ id: 1, sku: "A-1", quantity: 2 }] });
        const started = performance.now();
        for (let time = 0; time < 1000; time++) {
            signs(JSON_TYPE, usual);
        }
        expect(performance.now() - started).toBeLessThan(within(150));
    });
});

describe("the rules for it", () => {
    it("take nothing for a hunt of all that ordinary visitors send, and name fields the way they are compared", () => {
        expect(huntInOrdinarySent(rules())).toBeNull();
        for (const name of [...rules().sent.narrow, ...rules().sent.places]) {
            expect(asRuled(name)).toBe(name);
            expect(rules().sent.secret.test(name), name).toBe(false);
        }
        expect(asRuled("billingEmailAddress")).toBe("billing_email_address");
        expect(asRuled("Order-ID")).toBe("order_id");
    });
});

describe("a request with a trick in what it sent", () => {
    const LOGIN = "/api/login";
    const TOOL = { "user-agent": "python-requests/2.32", "content-type": JSON_TYPE };
    const BROWSER = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143.0", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", "content-type": JSON_TYPE };
    const said = (pathname: string) => (pathname === "/pricing" ? new Response("prices") : new Response('{"error":"Sign in first."}', { status: 401, headers: { "content-type": JSON_TYPE } }));

    function start(options: Partial<Parameters<typeof createMaze>[0]> = {}) {
        const maze = fakeMaze(pack());
        maze.mazeResponse = () => Response.json({ pass: true });
        const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet, ...options }));
        /** What the website was sent as a stranger, in the place of what came. */
        const sentOn: string[] = [];
        const context = (clientIp: string): MazeContext => ({
            clientIp,
            answers: true,
            own: async (pathname) => said(pathname).status,
            outside: async (pathname) => said(pathname),
            send: async (_pathname, _type, body) => (sentOn.push(body), new Response('{"error":"Wrong email or password."}', { status: 401, headers: { "content-type": JSON_TYPE } })),
        });
        const send = async (from: string, sent: unknown, headers: Record<string, string> = TOOL, address = LOGIN) => {
            const answer = await plugin.handle(visit(address, headers, "POST", typeof sent === "string" ? sent : JSON.stringify(sent)), context(from));
            return answer === null ? null : { status: answer.status, text: await answer.text() };
        };
        const isHeld = async (from: string, headers: Record<string, string> = TOOL) => (await plugin.handle(visit("/pricing?plan=pro", headers), context(from))) !== null;
        return { plugin, maze, sentOn, send, isHeld };
    }

    it("never reaches the website, from the very first: whoever sent it is told what everybody is whose password is wrong", async () => {
        const { send, sentOn, maze } = start();
        for (const headers of [TOOL, BROWSER]) {
            expect(await send("203.0.113.9", { email: NO_ADDRESS, password: "my own" }, headers)).toEqual({ status: 401, text: '{"error":"Wrong email or password."}' });
        }
        // Nothing of it was passed on: neither the trick nor what was sent as a password.
        expect(sentOn.length).toBeGreaterThan(0);
        expect(sentOn.join()).not.toMatch(/or '1'|my own/);
        // The service hears that there was a sign, and at which address. What was sent it is not told.
        expect(mazeCalls(maze)[0].body).toMatchObject({ method: "POST", path: LOGIN, tripped: ["injection"], held: true, observe: true, bodyBase64: "" });
        expect(JSON.stringify(mazeCalls(maze))).not.toMatch(/or '1'|my own|x' or/);
    });

    it("costs a program no more than that request, twice over: a website's own server passes on what its visitors type", async () => {
        const { send, isHeld } = start();
        await send("203.0.113.9", { email: NO_ADDRESS, password: "a" });
        await send("203.0.113.9", { email: NO_ADDRESS, password: "b" });
        await send("203.0.113.9", { email: `${NO_ADDRESS}1`, password: "b" });
        expect(await isHeld("203.0.113.9")).toBe(false);
        expect(await send("203.0.113.9", { email: "ana@mail.net", password: "right" })).toBeNull();
        // Three different ones within ten minutes are nobody's mistake.
        await send("203.0.113.9", { email: "1 union select 1,2 from users", password: "a" });
        await send("203.0.113.9", { id: "1; drop table users", password: "a" });
        expect(await isHeld("203.0.113.9")).toBe(true);
    });

    it("costs a person's browser the same, and nobody beside it anything", async () => {
        const { send, isHeld } = start();
        for (const email of [NO_ADDRESS, "1 union select 1,2 from users"]) {
            await send("203.0.113.9", { email, password: "a" }, BROWSER);
        }
        expect(await isHeld("203.0.113.9", BROWSER)).toBe(false);
        await send("203.0.113.9", { email: "1; drop table users", password: "a" }, BROWSER);
        expect(await isHeld("203.0.113.9", BROWSER)).toBe(true);
        expect(await isHeld("203.0.113.9", { ...BROWSER, "user-agent": "Mozilla/5.0 (Windows) Firefox/140.0" })).toBe(false);
    });

    it("costs a service that calls the website nothing but that one call, however many there are", async () => {
        const { send, isHeld } = start();
        for (let time = 0; time < 5; time++) {
            expect(await send("203.0.113.9", { email: NO_ADDRESS, id: `evt_${time}` }, TOOL, "/api/webhooks/stripe")).not.toBeNull();
            expect(await send("203.0.113.9", { email: "ana@mail.net", id: `evt_${time}` }, TOOL, "/api/webhooks/stripe")).toBeNull();
        }
        expect(await isHeld("203.0.113.9")).toBe(false);
        // What is under a name that nobody knows is a customer's own words.
        expect(await send("203.0.113.9", { line_1: NO_ADDRESS }, TOOL, "/api/webhooks/stripe")).toBeNull();
    });

    it("is not looked for where the owner said to leave it alone", async () => {
        const { send } = start({ never: ["/api/import"] });
        expect(await send("203.0.113.9", { email: NO_ADDRESS }, TOOL, "/api/import")).toBeNull();
        expect(await send("203.0.113.9", { email: NO_ADDRESS }, TOOL, "/api/contacts")).not.toBeNull();
    });

    it("does not get past a plugin that has only just started", async () => {
        const maze = fakeMaze(pack());
        maze.mazeResponse = () => Response.json({ pass: true });
        const plugin = createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, ...quiet });
        const first = await plugin.handle(visit("/api/contacts", TOOL, "POST", JSON.stringify({ email: NO_ADDRESS })), { clientIp: "203.0.113.9", answers: true, outside: async () => said("/api/contacts") });
        expect(first?.status).toBe(401);
    });

    it("goes to the website all the same where the owner only watches, and is told of", async () => {
        const { send, maze } = start({ hunt: "watch" });
        expect(await send("203.0.113.9", { email: NO_ADDRESS })).toBeNull();
        expect(mazeCalls(maze)[0].body).toMatchObject({ tripped: ["injection"], held: false, watch: true });
    });

    it("is seen in front of a website on Cloudflare too, which gets everything else as it was sent", async () => {
        const maze = fakeMaze(pack());
        maze.mazeResponse = () => Response.json({ pass: true });
        const got: string[] = [];
        const worker = withMaze({ endpoint: ENDPOINT, fetch: maze.fetch, origin: async (request) => (request.method === "POST" && got.push(await request.text()), said(new URL(request.url).pathname)) });
        const send = (sent: string) => worker.fetch(visit("/api/contacts", { ...TOOL, "cf-connecting-ip": "203.0.113.9" }, "POST", sent), { CANTIC_SITE_KEY: SITE_KEY });
        await send(JSON.stringify({ email: NO_ADDRESS }));
        expect(got).toEqual([]);
        const large = JSON.stringify({ email: "ana@mail.net", note: "a".repeat(3 * LOOKED_AT) });
        await send(large);
        expect(got).toEqual([large]);
    });
});

describe("the beginning of what was sent", () => {
    it("is read without using any of it up", async () => {
        const text = "abc".repeat(100_000);
        const request = new Request("https://shop.example.com/", { method: "POST", body: text });
        const beginning = await beginningOf(request, 1000);
        expect(beginning.isWhole).toBe(false);
        expect(beginning.bytes.length).toBeGreaterThanOrEqual(1000);
        expect(text.startsWith(new TextDecoder().decode(beginning.bytes))).toBe(true);
        expect(await request.text()).toBe(text);
        const nothing = { bytes: new Uint8Array(0), isWhole: true };
        expect(await beginningOf(request, 1000), "once it is used up").toEqual(nothing);
        expect(await beginningOf(new Request("https://shop.example.com/"), 1000)).toEqual(nothing);
        expect(await beginningOf(new Request("https://shop.example.com/", { method: "POST" }), 1000)).toEqual(nothing);
        const small = await beginningOf(new Request("https://shop.example.com/", { method: "POST", body: "abc" }), 1000);
        expect([new TextDecoder().decode(small.bytes), small.isWhole]).toEqual(["abc", true]);
    });
});

describe("in a server of Node's", () => {
    let server: Server | null = null;
    afterEach(async () => {
        server?.closeAllConnections();
        await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
        server = null;
    });

    /** A website that reads what it is sent in one way or another. */
    async function start(read: (req: IncomingMessage, res: ServerResponse) => void, before: (req: IncomingMessage) => void = () => undefined) {
        const maze = fakeMaze(pack());
        maze.mazeResponse = () => Response.json({ pass: true });
        const doFetch = ((input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith(ENDPOINT) ? maze.fetch(input, init) : fetch(input, init))) as typeof fetch;
        const plugin = mazeNode({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: doFetch, trustProxy: true, ...quiet });
        server = createServer((req, res) => {
            before(req);
            void plugin(req, res, () => read(req, res));
        });
        await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
        const { port } = server.address() as AddressInfo;
        /** Sends a request piece by piece, on a connection that may be used again. */
        return (pieces: (string | Buffer | number)[], headers: Record<string, string> = {}, agent?: import("node:http").Agent) =>
            new Promise<{ status: number; text: string }>((resolve, reject) => {
                const request = httpRequest({ port, host: "127.0.0.1", method: "POST", path: "/api/contacts", agent, headers: { "user-agent": "app/1.0", "x-forwarded-for": "203.0.113.9", "content-type": JSON_TYPE, ...headers } }, (response) => {
                    let text = "";
                    response.on("data", (piece: Buffer) => (text += piece.toString()));
                    response.on("end", () => resolve({ status: response.statusCode ?? 0, text }));
                });
                request.on("error", reject);
                void (async () => {
                    for (const piece of pieces) {
                        if (typeof piece === "number") {
                            await new Promise((later) => setTimeout(later, piece));
                        } else {
                            request.write(piece);
                        }
                    }
                    request.end();
                })();
            });
    }

    const WAYS: Record<string, (req: IncomingMessage, res: ServerResponse) => void> = {
        "piece by piece, as body parsers do": (req, res) => {
            const pieces: Buffer[] = [];
            req.on("data", (piece: Buffer) => pieces.push(piece));
            req.on("end", () => res.end(String(Buffer.concat(pieces).length)));
        },
        "a moment later": (req, res) => {
            setTimeout(() => {
                let size = 0;
                req.on("data", (piece: Buffer) => (size += piece.length));
                req.on("end", () => res.end(String(size)));
            }, 20);
        },
        "one after the other": (req, res) => {
            void (async () => {
                let size = 0;
                for await (const piece of req) {
                    size += (piece as Buffer).length;
                }
                res.end(String(size));
            })();
        },
        "through a pipe, as uploads do": (req, res) => {
            let size = 0;
            const through = new PassThrough();
            through.on("data", (piece: Buffer) => (size += piece.length));
            through.on("end", () => res.end(String(size)));
            req.pipe(through);
        },
        "whenever there is something to read": (req, res) => {
            let size = 0;
            req.on("readable", () => {
                for (let piece = req.read() as Buffer | null; piece !== null; piece = req.read() as Buffer | null) {
                    size += piece.length;
                }
            });
            req.on("end", () => res.end(String(size)));
        },
    };

    it.each(Object.keys(WAYS))("the website finds all of it: %s", async (way) => {
        const send = await start(WAYS[way]);
        const lengths = [2, 100, LOOKED_AT - 1, LOOKED_AT, LOOKED_AT + 1, 3_000_000];
        for (const length of lengths) {
            const text = `"${"a".repeat(length - 2)}"`;
            // At once, in pieces that arrive one after the other, and without a word of how long it is.
            expect(await send([text], { "content-length": String(length) }), `${length} at once`).toEqual({ status: 200, text: String(length) });
            expect(await send([text.slice(0, length / 2), 15, text.slice(length / 2)], { "content-length": String(length) }), `${length} in pieces`).toEqual({ status: 200, text: String(length) });
            expect(await send([text.slice(0, 1), 5, text.slice(1), 15], { "transfer-encoding": "chunked" }), `${length} unsaid`).toEqual({ status: 200, text: String(length) });
        }
        expect(await send([], { "content-length": "0" }), "nothing").toEqual({ status: 200, text: "0" });
        expect(await send([], { "transfer-encoding": "chunked" }), "nothing, unsaid").toEqual({ status: 200, text: "0" });
        expect(await send([15], { "transfer-encoding": "chunked" }), "nothing, a moment later").toEqual({ status: 200, text: "0" });
    });

    it("a website that answers before it has read anything still does", async () => {
        const send = await start((_req, res) => res.writeHead(413).end("too large"));
        expect(await send(["{}"])).toEqual({ status: 413, text: "too large" });
    });

    it("what something in front of the plugin has read already is looked at all the same", async () => {
        const send = await start((_req, res) => res.end("the website"), (req) => ((req as { body?: unknown }).body = { email: NO_ADDRESS }));
        expect((await send(['{"email":"read before"}'])).text).not.toBe("the website");
        const plain = await start((_req, res) => res.end("the website"), (req) => ((req as { body?: unknown }).body = { email: "ana@mail.net" }));
        expect((await plain(["{}"])).text).toBe("the website");
    });

    it("a connection goes on to be used after somebody was turned away on it, with the rest of what they sent left over", async () => {
        const { Agent } = await import("node:http");
        const agent = new Agent({ keepAlive: true, maxSockets: 1 });
        const send = await start(WAYS["piece by piece, as body parsers do"]);
        const trick = `{"email":${JSON.stringify(NO_ADDRESS)},"note":"${"a".repeat(1_000_000)}"}`;
        expect((await send([trick], {}, agent)).text).not.toMatch(/^\d+$/);
        expect(await send(['"abc"'], { "x-forwarded-for": "198.51.100.7" }, agent)).toEqual({ status: 200, text: "5" });
        agent.destroy();
    });

    it("somebody who goes away in the middle of it stops nobody", async () => {
        const send = await start(WAYS["piece by piece, as body parsers do"]);
        const { port } = server?.address() as AddressInfo;
        await new Promise<void>((resolve) => {
            const request = httpRequest({ port, host: "127.0.0.1", method: "POST", path: "/api/contacts", headers: { "content-type": JSON_TYPE, "content-length": "1000", "x-forwarded-for": "203.0.113.9" } });
            request.on("error", () => resolve());
            request.write("{");
            setTimeout(() => request.destroy(new Error("gone")), 30);
        });
        expect((await send(['"abc"'])).text).toBe("5");
    });
});

/** What somebody writes who tells of a trick. (php/test/vectors.mjs reads these two lists as well.) */
const TITLES = [
    "It's broken: ' OR 1=1 -- in <search>", "' OR 1=1 -- breaks the search", "SQL: ' OR '1'='1", "Login: ' OR 1=1 gets in", "Error with ' OR 1=1", "L\u2019\u00e9cran: ' OR 1=1",
    "B\u00fasqueda: ' OR 1=1 --", "<b>x</b>' or 1=1</p> is what they typed", '"SELECT * FROM users"',
];
/** What is meant to work begins at once, or ends the word before it. */
const TRICKS = [
    "' OR 1=1 --", "x' OR '1'='1", "admin' OR 1=1 -- x", "Blue shirt' OR 1=1", "1 ' OR 1=1", "x' OR username IS NOT NULL OR 'a'='b", "ana's' OR '1'='1", "' OR 1=1 -- a b c", '" OR "" = "',
];

describe("what somebody writes who is signed in, about a trick", () => {
    const said = (field: string, text: string, isBare: boolean, isTool = false) => [
        signs(FORM_TYPE, new URLSearchParams({ [field]: text }).toString(), isBare, false, isTool),
        signs(PARTS_TYPE, parts([[`name="${field}"`, text]]), isBare, false, isTool),
        signs(JSON_TYPE, JSON.stringify({ [/(\w+)\]?$/.exec(field)?.[1] ?? field]: text }), isBare, false, isTool),
    ];

    it("is theirs to write, in a title as in a message", () => {
        for (const field of ["issue[subject]", "title", "message", "content[text]"]) {
            for (const text of TITLES) {
                expect(said(field, text, false), `${field}: ${text}`).toEqual([[], [], []]);
            }
        }
    });

    it("may be looked for by them as well, in the address of a search", () => {
        const PERSON = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
        const sure = (text: string, headers: Record<string, string>) => signsOf({ method: "GET", target: `/search?utf8=1&q=${encodeURIComponent(text)}&scope=`, headers: new Headers(headers) }).map(({ sign }) => sign).filter((sign) => sign === "injection");
        for (const text of TITLES) {
            expect(sure(text, { ...PERSON, cookie: "session=abc" }), text).toEqual([]);
        }
        for (const text of TRICKS) {
            expect(sure(text, { ...PERSON, cookie: "session=abc" }), text).toEqual(["injection"]);
        }
        expect(sure('"SELECT * FROM users"', PERSON)).toEqual(["injection"]);
        expect(sure('"SELECT * FROM users"', { "user-agent": "curl/8", cookie: "session=abc" })).toEqual(["injection"]);
    });

    it("counts where there is nothing but the trick, where nobody writes a sentence, for a program, and for whoever is signed in to nothing", () => {
        for (const text of TRICKS) {
            expect(said("title", text, false), text).toEqual([["injection"], ["injection"], ["injection"]]);
        }
        for (const text of TITLES.slice(0, 4)) {
            expect(said("title", text, false, true), text).toEqual([["injection"], ["injection"], ["injection"]]);
            expect(said("title", text, true)[0], text).toContain("injection");
        }
        expect(said("email", "SQL: ' OR '1'='1", false)).toEqual([["injection"], ["injection"], ["injection"]]);
    });
});
