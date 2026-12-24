// Nobody can keep a website busy with a long address, a long header or a long form. A pattern that goes over a text again from
// each of its letters takes a second for what should take a moment, and whoever finds one can stop a small server with
// ten requests. So every pattern that ever sees something of a visitor's is taken out of the code here, and timed.

import * as fs from "node:fs";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { inShort, isAListOfPeople, isFromBrowser, isNamedByItself, isOldBrowsers, queryOf, shelfOf, signsOf, wasToldOf, withoutSecrets, pathWithoutSecrets, shapeOf } from "../src/hunt.js";
import { nextsAddress, proofCookies } from "../src/held.js";
import { lootIn } from "../src/leaks.js";
import { signsInSent } from "../src/sent.js";
import { withoutPlaces } from "../src/whose.js";
import { quickest, within } from "./helpers.js";

/** These only ever read the files of whoever installs the plugin. */
const READS_ITS_OWNERS_FILES = /^(?:cli|code|folders|manifest|project|scripts|wiring)\.ts$/;
const SOURCE = new URL("../src/", import.meta.url);

function patternsInTheCode(): Map<string, string> {
    const found = new Map<string, string>();
    for (const file of fs.readdirSync(SOURCE).filter((name) => !READS_ITS_OWNERS_FILES.test(name))) {
        const source = ts.createSourceFile(file, fs.readFileSync(new URL(file, SOURCE), "utf8"), ts.ScriptTarget.Latest, true);
        const walk = (node: ts.Node) => {
            if (node.kind === ts.SyntaxKind.RegularExpressionLiteral) {
                found.set(node.getText(source), `${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
            }
            ts.forEachChild(node, walk);
        };
        walk(source);
    }
    return found;
}

const FILLS = ["<style ", "csrf", "%ff&", "%e9=1&", "<iframe ", "<script>", "a", "1", "a1", ",", "}", "{", "[", "]", " ", "%2", "%25", ".", "/", "a/", "-", "@", "a@", "a@b.", "'", '"', "=", "&", "a=&", "/*", "\n", "\r\n", "select ", "${", "{{", "<a ", "유", "x-", "_", ":", '"a":', '"a": "', "http:", " or ", "\\", '\\"', "../", ";", "a=1;", "a, ", "\t", "a b ", "a.b.", "(", ")"];
const long = (piece: string, letters: number, end = "") => piece.repeat(Math.ceil(letters / piece.length)).slice(0, letters) + end;

describe("a very long text", () => {
    it("is gone over once by every pattern in the code", () => {
        const patterns = patternsInTheCode();
        expect(patterns.size).toBeGreaterThan(200);
        const slow: string[] = [];
        for (const [written, where] of patterns) {
            const ends = written.lastIndexOf("/");
            const pattern = new RegExp(written.slice(1, ends), written.slice(ends + 1).replace("g", ""));
            // One that is only tried at one place is tried at the first.
            const tried = (text: string) => ((pattern.lastIndex = 0), pattern.test(text));
            for (const fill of FILLS) {
                for (const end of ["!", "\0"]) {
                    // Eight times as much may take eight times as long, and not sixty-four times.
                    const [some, all] = [long(fill, 2000, end), long(fill, 16_000, end)];
                    if (quickest(() => void tried(some)) * 64 > 25 && quickest(() => void tried(all)) > 25) {
                        slow.push(`${where} on ${JSON.stringify(fill)}: ${written.slice(0, 100)}`);
                    }
                }
            }
        }
        expect(slow).toEqual([]);
    }, 60_000);

    it("costs next to nothing, wherever a visitor puts it", () => {
        const headers = new Headers({ "user-agent": "curl/8.7" });
        const looks: Record<string, (text: string) => unknown> = {
            "in an address": (text) => signsOf({ method: "GET", target: `/${text}`, headers }),
            "in a query": (text) => signsOf({ method: "GET", target: `/x?a=${text}`, headers }),
            "in an address whose name is asked for": (text) => [`/api/${text}`, `/api/${text}/customers`].map((path) => [isAListOfPeople(path), isNamedByItself(path), shelfOf(path)]),
            "in the address of a page that somebody held is shown": (text) => nextsAddress("<script></script>", "/pricing", "", `?${text}`),
            "in a query of very many names, of such a page": (text) => nextsAddress("<script></script>", "/pricing", "", `?${Array.from({ length: text.length / 5 }, (_, at) => at.toString(36)).join("&")}`),
            "in the cookies of somebody who signs in while they are held": (text) => proofCookies(text),
            "in all that an address was asked with": (text) => queryOf(new URL(`https://shop.example.com/a?${text}`)),
            "in one small field that is as long as the form": (text) => signsInSent("application/x-www-form-urlencoded", `email=${text}`, false, { isBare: true, isTool: false }),
            "in what is told of an address": (text) => [pathWithoutSecrets(`/${text}`), withoutSecrets(`?a=${text}`), withoutSecrets(`?${text}`), shapeOf(`/${text}`)],
            "in an address that somebody was told of": (text) => wasToldOf(new URL(`https://shop.example.com/a?b=${encodeURIComponent(text)}`)),
            "in a form": (text) => signsInSent("application/x-www-form-urlencoded", `id=${text}`, false, { isBare: true, isTool: true }),
            "in what the website says": (text) => lootIn("/api/orders", "application/json", text, "shop.example.com", "", false),
            "in what is looked through for shops": (text) => withoutPlaces(`{"stores":[${text}`, "/api/shop/x"),
        };
        for (const [where, look] of Object.entries(looks)) {
            for (const fill of FILLS) {
                expect(quickest(() => void look(long(fill, 16_000))), `${where}: ${JSON.stringify(fill)}`).toBeLessThan(within(40));
            }
        }
    }, 60_000);
});

describe("what somebody goes by", () => {
    it("is read once, however long it is", () => {
        const names = ["Mozilla/5.0 (X11) Version/1.1", "Mozilla/5.0 (iPhone", "Mozilla/5.0 (X11) Chrome/1", "Mozilla/5.0 (X11) Version/1.1 Mobile/1"];
        for (const begins of names) {
            for (const fill of ["1", "(iPhone", " OS 1", "a", " ", "1.", "Version/1.1 ", "Mobile/1 "]) {
                const headers = new Headers({ "user-agent": long(fill, 15_000).padStart(15_000 + begins.length, begins), "accept-language": "en" });
                expect(quickest(() => void [isOldBrowsers(headers, true), isFromBrowser(headers), signsOf({ method: "GET", target: "/", headers })]), `${begins} and ${fill}`).toBeLessThan(within(25));
            }
        }
    });
});

describe("a form in parts", () => {
    const dashes = "-".repeat(127 * 1024);
    const looked = (type: string, sent: string) => quickest(() => void signsInSent(type, sent, true, { isBare: true, isTool: true }));

    it("is read in a moment, however many rows its type names, and however long one is", () => {
        expect(looked(`multipart/form-data; ${Array.from({ length: 1000 }, (_, at) => `boundary=${at}`).join(";")}`, dashes), "a thousand rows").toBeLessThan(60);
        for (const row of [`x${"-".repeat(7000)}`, "-".repeat(7000), `${"-".repeat(3000)}x${"-".repeat(4000)}`, `${"-".repeat(7000)}x`]) {
            expect(looked(`multipart/form-data; boundary=${row}`, dashes), row.slice(0, 5)).toBeLessThan(60);
        }
    });

    it("is read by the first row that its type names, and by the last: some websites go by the one, and some by the other", () => {
        const part = (row: string) => `--${row}\r\nContent-Disposition: form-data; name="id"\r\n\r\n1' or '1'='1\r\n--${row}--\r\n`;
        const signs = (type: string, sent: string) => signsInSent(type, sent, false, { isBare: true, isTool: true }).map(({ sign }) => sign);
        const many = Array.from({ length: 300 }, (_, at) => `boundary=r${at}e`).join("; ");
        expect(signs(`multipart/form-data; ${many}`, part("r0e"))).toContain("injection");
        expect(signs(`multipart/form-data; ${many}`, part("r299e"))).toContain("injection");
        const longOne = `x${"-".repeat(400)}y`;
        expect(signs(`multipart/form-data; boundary=${longOne}`, part(longOne)), "and by a very long one").toContain("injection");
    });
});

describe("data that is only written like JSON", () => {
    it("is read in a moment: nothing in it is tried that throws an error for every little piece", () => {
        const long = (piece: string) => piece.repeat(Math.ceil((127 * 1024) / piece.length)).slice(0, 127 * 1024);
        const signs = String.fromCharCode(92);
        for (const sent of [long(`a:'${signs}a:'${signs}`), JSON.stringify({ query: long(`a:'${signs}a:'${signs}`) }), `[${Array.from({ length: 12_000 }, (_, at) => `"[a]${at}]"`).join(",")}]`]) {
            expect(quickest(() => void signsInSent("application/json", sent, false, { isBare: true, isTool: true })), sent.slice(0, 20)).toBeLessThan(within(90));
        }
        // What stands in a text that is JSON itself is still opened.
        const inside = JSON.stringify([JSON.stringify({ id: "1' or '1'='1" })]);
        expect(signsInSent("application/json", inside, false, { isBare: true, isTool: true }).map(({ sign }) => sign)).toContain("injection");
    });
});

describe("a very long address", () => {
    it("is remembered in short, and two of them are not taken for one", () => {
        const of = (path: string, query = "") => inShort(new URL(`https://shop.example.com${path}${query}`));
        expect(of("/api/orders/7", "?page=2")).toBe("/api/orders/7");
        const [one, other] = [`/api/${"a".repeat(15_000)}`, `/api/${"a".repeat(14_999)}b`];
        expect(of(one).length).toBeLessThan(220);
        expect(of(one)).toBe(of(one));
        expect(of(one)).not.toBe(of(other));
        expect(of("/api/orders/7", `?q=${"a".repeat(15_000)}`)).toBe("/api/orders/7");
    });
});

describe("data with a very long name in it", () => {
    it("is read once: the name of what fields stand in is not read again for each of them", () => {
        const fields = Object.fromEntries(Array.from({ length: 6000 }, (_, at) => [`f${at}`, at]));
        const sent = JSON.stringify({ ["n".repeat(64 * 1024)]: fields });
        expect(quickest(() => void signsInSent("application/json", sent, false, { isBare: true, isTool: true }))).toBeLessThan(within(120));
        // What reaches for the inside of a program is still seen where it stands over two names, however long the first one is.
        const reaches = JSON.stringify({ ["n".repeat(5000) + ".constructor"]: { prototype: { admin: true } } });
        expect(signsInSent("application/json", reaches, false, { isBare: true, isTool: true }).map(({ sign }) => sign)).toContain("pollution");
    });
});

describe("whatever is sent", () => {
    it("never ends the look at it, however deep one thing stands in another", () => {
        const trick = "x' or '1'='1";
        const deep = {
            "addresses in addresses": JSON.stringify({ url: "http:?a=".repeat(14_000), email: trick }),
            lists: `{"email":${JSON.stringify(trick)},"a":${"[".repeat(50_000)}${"]".repeat(50_000)}}`,
            "things in things": `{"email":${JSON.stringify(trick)},"b":${'{"a":'.repeat(15_000)}1${"}".repeat(15_000)}}`,
        };
        for (const [what, sent] of Object.entries(deep)) {
            for (const isTool of [true, false]) {
                expect(signsInSent("application/json", sent, false, { isBare: true, isTool }).map((found) => found.sign), what).toContain("injection");
            }
        }
        // Whatever comes in whatever order. The same every time, so that a failure can be looked at.
        let seed = 11;
        const next = (many: number) => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) % many;
        const pieces = ["%", "%2", "%ff", "%c0%af", "%u2215", "'", '"', "\\", "\ud800", "\0", "\r\n", " ", "+", "&", "=", "?", "#", "//", "../", "http:?a=", "https://a.b/?", "[", "]", "{", "}", "${", "<", ">", "<!ENTITY", "&#x110000;", "__proto__", "constructor", "email", "id", "url", "$ne", "1", "union select", " or ", "/*", "*/", "유", "😀", '":"', "------b7f\r\n", 'name="', "query{a(b:\""];
        for (let time = 0; time < 5000; time++) {
            const text = Array.from({ length: 1 + next(20) }, () => pieces[next(pieces.length)].repeat(next(40) === 0 ? 500 : 1)).join("");
            const type = ["application/json", "application/x-www-form-urlencoded", "multipart/form-data; boundary=----b7f", "text/xml", "application/graphql", ""][next(6)];
            expect(() => signsInSent(type, text, next(2) === 0, { isBare: next(2) === 0, isTool: next(2) === 0 }), JSON.stringify([type, text])).not.toThrow();
            expect(() => signsOf({ method: "GET", target: `/${text}`, headers: new Headers() }), JSON.stringify(text)).not.toThrow();
            expect(() => lootIn("/api/orders", type, text, "a.b", text, false), JSON.stringify(text)).not.toThrow();
            expect(() => withoutPlaces(text, "/api/shop/x"), JSON.stringify(text)).not.toThrow();
        }
    }, 60_000);
});
