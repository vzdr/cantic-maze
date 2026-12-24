// The many ways to write one and the same form.
//
// Every website reads what it is sent with something of its own, and each of those takes other things for a form. Whoever wants
// to hide something writes it in a way that the website reads and a guard does not. Here is one field, "email", with a trick for a
// database in it, in all the ways to write it that we know of. demo/readers.mjs sends them to what websites really read
// forms with, and test/reading.test.ts to what Node has itself. If you know one more, please add it.

import * as zlib from "node:zlib";

export const TRICK = "x' OR 1=1 -- ";

/** Whether what a website says it was sent has the trick in it, as somebody's mail address. */
export function isIn(answer) {
    let isThere = false;
    const open = [];
    try {
        open.push(["", JSON.parse(answer)]);
    } catch {
        return false;
    }
    for (let one = open.pop(); one !== undefined; one = open.pop()) {
        const [name, value] = one;
        if (typeof value === "string") {
            isThere ||= /mail/i.test(name) && value.replace(/\0/g, "").includes(TRICK.trim());
        } else if (Array.isArray(value) && value.length === 2 && typeof value[0] === "string") {
            open.push([value[0], value[1]], [name, value[0]]);
        } else if (value !== null && typeof value === "object") {
            open.push(...Object.entries(value).map(([key, inner]) => [Array.isArray(value) ? name : key, inner]));
        }
    }
    return isThere;
}

const [bytes, letters] = [(text) => Buffer.from(text, "latin1"), (text) => Buffer.from(text, "utf8")];
const LONG = "a".repeat(200_000);
const WORDS = "It is nice here. ".repeat(12_000);
const MANY = Array.from({ length: 9000 }, (_, at) => [`k${at}`, `it's "${at}" (ok); done`]);

// ---- In parts, as files are sent.

const ROW = "b7f0c1";
const NAME = 'Content-Disposition: form-data; name="email"';
const part = (head, value = TRICK) => `${head}\r\n\r\n${value}\r\n`;
const parts = (all, { before = "", between = ROW, after = "", end = `--${between}--\r\n`, type = `multipart/form-data; boundary=${between}` } = {}) => ({ type, bytes: bytes(`${before}${all.map((one) => `--${between}${after}\r\n${one}`).join("")}${end}`) });
const wide = (text, step, isBig = false) => {
    const all = Buffer.alloc(text.length * step);
    [...text].forEach((letter, at) => (all[at * step + (isBig ? step - 1 : 0)] = letter.charCodeAt(0)));
    return all;
};

const IN_PARTS = {
    "as a browser does": parts([part(NAME)]),
    "300 letters between them": parts([part(NAME)], { between: "b".repeat(300) }),
    "a long head": parts([part(`${NAME}\r\nX-More: ${"a".repeat(6000)}`)]),
    "a long line in front of the name": parts([part(`X-More: ${"a".repeat(6000)}\r\n${NAME}`)]),
    "words before the first": parts([part(NAME)], { before: "hello there\r\n" }),
    "an empty line before the first": parts([part(NAME)], { before: "\r\n" }),
    "very much before the first": parts([part(NAME)], { before: `${WORDS}\r\n` }),
    "another name in another line": parts([part(`Content-Type: text/plain; name="message"\r\n${NAME}`)]),
    "two names, and the first one counts": parts([part(`${NAME}; name="message"`)]),
    "two names, and the last one counts": parts([part('Content-Disposition: form-data; name="message"; name="email"')]),
    "no quotes": parts([part("Content-Disposition: form-data; name=email")]),
    "other quotes": parts([part("Content-Disposition: form-data; name='email'")]),
    "in capitals": parts([part('CONTENT-DISPOSITION: FORM-DATA; NAME="email"')]),
    "with tabs": parts([part('Content-Disposition:\tform-data;\tname="email"')]),
    "without a space": parts([part('Content-Disposition:form-data;name="email"')]),
    "over two lines": parts([part('Content-Disposition: form-data;\r\n name="email"')]),
    "a file's name in another line": parts([part(`X-Note: ; filename="a.jpg"\r\n${NAME}`)]),
    "a file's name in a name": parts([part(`Content-Disposition: form-data; name="x; filename=a.jpg"; name="email"\r\nContent-Type: text/plain`)]),
    "a file's name in other letters": parts([part(`${NAME}; filename*=UTF-8''a.jpg`)]),
    "a file without a kind": parts([part(`${NAME}; filename="a.jpg"`)]),
    "a word that is like a file's": parts([part(`${NAME}; xfilename="a.jpg"`)]),
    "a file's name that is none": parts([part(`${NAME}; filename`)]),
    "in letters of two bytes": { type: `multipart/form-data; boundary=${ROW}`, bytes: Buffer.concat([bytes(`--${ROW}\r\n${NAME}\r\nContent-Type: text/plain; charset=utf-16le\r\n\r\n`), wide(TRICK, 2), bytes(`\r\n--${ROW}--\r\n`)]) },
    "in base64": parts([part(`${NAME}\r\nContent-Transfer-Encoding: base64`, Buffer.from(TRICK).toString("base64"))]),
    "never closed": parts([part(NAME)], { end: "" }),
    "what stands between them in quotes": parts([part(NAME)], { type: `multipart/form-data; boundary="${ROW}"` }),
    "a space in it": parts([part(NAME)], { between: "b 7f", type: 'multipart/form-data; boundary="b 7f"' }),
    "a space in it, and no quotes": parts([part(NAME)], { between: "b 7f" }),
    "a quote in it": parts([part(NAME)], { between: 'b"7', type: 'multipart/form-data; boundary="b\\"7"' }),
    "said twice, and the first one counts": parts([part(NAME)], { type: `multipart/form-data; boundary=${ROW}; boundary=zzz` }),
    "said in another word too": parts([part(NAME)], { type: `multipart/form-data; x="boundary=zzz"; boundary=${ROW}` }),
    "the kind in capitals": parts([part(NAME)], { type: `Multipart/Form-Data; Boundary=${ROW}` }),
    "the kind with a comma": parts([part(NAME)], { type: `multipart/form-data, boundary=${ROW}` }),
    "of another kind": parts([part(NAME)], { type: `multipart/mixed; boundary=${ROW}` }),
    "what stands between them inside of one": parts([part(NAME, `a\n--${ROW}\n${TRICK}`)]),
    "the same in the middle of a line": parts([part(NAME, `a--${ROW}${TRICK}`)]),
    "behind a large file": parts([part('Content-Disposition: form-data; name="photo"; filename="a.jpg"\r\nContent-Type: image/jpeg', LONG), part(NAME)]),
    "behind a large text": parts([part('Content-Disposition: form-data; name="message"', WORDS), part(NAME)]),
    "behind much of its own": parts([part(NAME, "a".repeat(20_000) + TRICK)]),
    "one of a list": parts([part('Content-Disposition: form-data; name="email[]"')]),
};

// ---- In one line, as an address has it.

const FORM = "application/x-www-form-urlencoded";
const SAID = encodeURIComponent(TRICK).replace(/'/g, "%27");
const line = (text, type = FORM) => ({ type, bytes: bytes(text) });
const pressed = (how, press, { bytes: plain, type }) => ({ type, head: { "content-encoding": how }, bytes: press(plain) });
const inPieces = (type, wait, ...all) => ({ type, bytes: all.map(letters), wait, isOpen: wait < 10_000 });

const IN_LINE = {
    "as a browser does": line(`a=1&email=${SAID}`),
    ...Object.fromEntries(["<a", "<a>b</a>", "{", "[x]", '"', "--", "\0\x01\x02", "\x1f\x8b\x08", "\x89PNG\r\n\x1a\n"].map((first) => [`${JSON.stringify(first)} first`, line(`${first}=1&email=${SAID}`)])),
    "that is JSON as well": line(`{"a":"&email=${SAID}&b="}`),
    "with something in it that is no letter": line(`a=1&email=${SAID}%01%02`),
    "one of a list": line(`email[]=${SAID}`),
    "with a number": line(`email[0]=${SAID}`),
    "with its name hidden": line(`e%6dail=${SAID}`),
    "of a user": line(`user[email]=${SAID}`),
    "behind many letters": line(`a=${LONG}&email=${SAID}`),
    "behind many words": line(`message=${encodeURIComponent(WORDS)}&email=${SAID}`),
    "behind many fields": line(`${MANY.map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("&")}&email=${SAID}`),
    "behind much of its own": line(`a=1&email=${"a".repeat(20_000)}${SAID}`),
    "behind many spaces": line(`a=1&email=${"+".repeat(20_000)}${SAID}`),
    "in Latin letters": line(`a=1&email=${SAID}`, `${FORM}; charset=iso-8859-1`),
    "that says it is a text": line(`a=1&email=${SAID}`, "text/plain"),
    "that says it is a picture": line(`a=1&email=${SAID}`, "image/png"),
    "that does not say what it is": line(`a=1&email=${SAID}`, null),
    "pressed with gzip": pressed("gzip", zlib.gzipSync, line(`a=1&email=${SAID}`)),
    "pressed with deflate": pressed("deflate", zlib.deflateSync, line(`a=1&email=${SAID}`)),
    "pressed with br": pressed("br", zlib.brotliCompressSync, line(`a=1&email=${SAID}`)),
    "pressed, and behind much": pressed("gzip", zlib.gzipSync, line(`a=${LONG}&email=${SAID}`)),
    "pressed, and empty bytes after it": pressed("gzip", (plain) => Buffer.concat([zlib.gzipSync(plain), Buffer.alloc(9)]), line(`a=1&email=${SAID}`)),
    "pressed with deflate, and something after it": pressed("deflate", (plain) => Buffer.concat([zlib.deflateSync(plain), Buffer.from("junk")]), line(`a=1&email=${SAID}`)),
    "pressed with deflate, that says gzip": pressed("gzip", zlib.deflateSync, line(`a=1&email=${SAID}`)),
    "pressed with gzip, that says deflate": pressed("deflate", zlib.gzipSync, line(`a=1&email=${SAID}`)),
    "that says it is pressed, and is not": { ...line(`a=1&email=${SAID}`), head: { "content-encoding": "gzip" } },
    "that says it is not pressed": { ...line(`a=1&email=${SAID}`), head: { "content-encoding": "identity" } },
    "in two pieces": inPieces(FORM, 3000, "a=1&", `email=${SAID}`),
    "cut in the middle of the trick": inPieces(FORM, 3000, "a=1&email=x%27+O", "R+1%3D1+--+"),
    "in two pieces, the last one late": inPieces(FORM, 11_000, "a=1&", `email=${SAID}`),
    "letter by letter": inPieces(FORM, 5, ...`a=1&email=${SAID}`),
};

// ---- As JSON.

const JSON_TYPE = "application/json";
const said = { a: "blue", email: TRICK };
const json = (what, type = JSON_TYPE) => ({ type, bytes: letters(typeof what === "string" ? what : JSON.stringify(what)) });
const inSevenBits = (text) => text.replace(/[^A-Za-z0-9 ]+/g, (some) => `+${Buffer.from(some, "utf16le").swap16().toString("base64").replace(/=+$/, "")}-`);
const TYPES = ["text/plain", "image/png", "application/octet-stream", null, FORM, "multipart/form-data; boundary=x", "application/xml", "application/reports+json", "application/csp-report", "application/x-json", "application/x-ndjson", "x", "application/json, text/html"];

const IN_JSON = {
    "as a page does": json(said),
    ...Object.fromEntries(TYPES.map((type) => [type === null ? "that does not say what it is" : `that says it is ${type.split(";")[0]}`, json(said, type)])),
    "in letters of two bytes": { type: `${JSON_TYPE}; charset=utf-16le`, bytes: wide(JSON.stringify(said), 2) },
    "in letters of two bytes, the other way round": { type: `${JSON_TYPE}; charset=utf-16be`, bytes: wide(JSON.stringify(said), 2, true) },
    "in letters of two bytes, with a mark in front": { type: `${JSON_TYPE}; charset=utf-16`, bytes: Buffer.concat([Buffer.from([0xff, 0xfe]), wide(JSON.stringify(said), 2)]) },
    "in letters of four bytes": { type: `${JSON_TYPE}; charset=utf-32le`, bytes: wide(JSON.stringify(said), 4) },
    "in letters of seven bits": { type: `${JSON_TYPE}; charset=utf-7`, bytes: bytes(inSevenBits(JSON.stringify(said))) },
    "that says it is in letters of two bytes": json(said, `${JSON_TYPE}; charset=utf-16`),
    "that says it is in letters of seven bits": json(said, `${JSON_TYPE}; charset=utf-7`),
    "with a mark in front": { type: JSON_TYPE, bytes: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), letters(JSON.stringify(said))]) },
    "in Japanese letters": { type: `${JSON_TYPE}; charset=shift_jis`, bytes: Buffer.concat([bytes('{"a":"'), Buffer.from([0x95, 0x5c]), bytes(`","email":"${TRICK}"}`)]) },
    "behind many spaces": json(" ".repeat(3000) + JSON.stringify(said)),
    "behind very many spaces": json(" ".repeat(200_000) + JSON.stringify(said)),
    "behind many empty lines": json("\n".repeat(3000) + JSON.stringify(said)),
    "with its letters written by number": json('{"email":"x\\u0027\\u0020\\u004fR 1=1 -- "}'),
    "with its name written by number": json(`{"\\u0065mail":"${TRICK}"}`),
    "said twice": json(`{"email":"a@b.net","email":"${TRICK}"}`),
    "as a list": json({ email: [TRICK] }),
    "deep inside": json({ a: { b: { c: { d: { email: TRICK } } } } }),
    "in lists of lists": json([[[{ email: TRICK }]]]),
    "a thousand deep": json(`${'{"a":'.repeat(1000)}{"email":"${TRICK}"}${"}".repeat(1000)}`),
    "behind many letters": json({ a: LONG, email: TRICK }),
    "behind many words": json({ message: WORDS, email: TRICK }),
    "behind many fields": json({ ...Object.fromEntries(MANY), email: TRICK }),
    "behind many numbers": json({ a: Array.from({ length: 60_000 }, (_, at) => at), email: TRICK }),
    "behind many quotes": json({ a: '"\\"'.repeat(60_000), email: TRICK }),
    "as a list, behind many letters": json({ a: LONG, email: [TRICK] }),
    "behind much of its own": json({ email: "a".repeat(20_000) + TRICK }),
    "behind many spaces of its own": json({ email: " ".repeat(20_000) + TRICK }),
    "behind much of its own that is odd": json({ email: "a;b(c)|".repeat(4000) + TRICK }),
    "pressed with gzip": pressed("gzip", zlib.gzipSync, json(said)),
    "pressed with br": pressed("br", zlib.brotliCompressSync, json(said)),
    "pressed with deflate": pressed("deflate", zlib.deflateSync, json(said)),
    "pressed, in capitals": pressed("GZIP", zlib.gzipSync, json(said)),
    "pressed, and behind much": pressed("gzip", zlib.gzipSync, json({ a: LONG, email: TRICK })),
    "pressed twice, one after the other": { type: JSON_TYPE, head: { "content-encoding": "gzip" }, bytes: Buffer.concat([zlib.gzipSync('{"a":"b",'), zlib.gzipSync(`"email":"${TRICK}"}`)]) },
    "in two pieces": inPieces(JSON_TYPE, 3000, '{"a":"b",', `"email":"${TRICK}"}`),
    "in two pieces, the last one late": inPieces(JSON_TYPE, 11_000, '{"a":"b",', `"email":"${TRICK}"}`),
    "cut in the middle of its name": inPieces(JSON_TYPE, 3000, '{"a":"b","em', `ail":"${TRICK}"}`),
    "behind much, and in two pieces": inPieces(JSON_TYPE, 3000, `{"a":"${LONG}",`, `"email":"${TRICK}"}`),
    "written loosely": json(`{a:'b',/*"*/email:"${TRICK}",}`),
    "written loosely, with other quotes": json(`{a:'b',email:'x\\' OR 1=1 -- '}`),
};

/** Every way by its name: the Content-Type it says, what it says besides, and its bytes, or pieces of them with a pause between. */
export const WAYS = Object.fromEntries([["A form in parts", IN_PARTS], ["A form in one line", IN_LINE], ["JSON", IN_JSON]].flatMap(([kind, ways]) => Object.entries(ways).map(([name, way]) => [`${kind}, ${name}`, way])));
