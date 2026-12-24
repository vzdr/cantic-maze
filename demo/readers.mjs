// Does the plugin see what a website sees?
//
// Sends one form in each of the ways in ways.mjs to what websites really read forms with: Express with its own parsers, multer,
// busboy, formidable, multiparty, Koa, Fastify, Hono, and what Node, Next.js and all newer platforms have themselves. Each is a server of its
// own, once without the plugin and once with it in front. Where a website is given the trick without the plugin, it must not be given it with it.
//
//   npm run readers        # installs them in .readers, and writes demo/readers.md
//
// Everything happens on this machine.

import * as fs from "node:fs";
import * as http from "node:http";
import { createRequire } from "node:module";
import * as path from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { pathToFileURL } from "node:url";

import { decoyNode } from "../dist/node.js";
import { isIn, WAYS } from "./ways.mjs";

const from = createRequire(path.resolve(process.argv[2] ?? ".readers", "package.json"));
const load = async (name) => { const all = await import(pathToFileURL(from.resolve(name)).href); return all.default ?? all; };
const [express5, express4, multer, busboy, formidable, multiparty, coBody, fastify, honoAll, JSON5] = await Promise.all(["express", "express4", "multer", "busboy", "formidable", "multiparty", "co-body", "fastify", "hono", "json5"].map(load));
const { version } = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const Hono = honoAll.Hono ?? honoAll;
const MAZE = 47791;
const MOST = 5e7;

// Some of them throw where nobody can catch it when a request is not of their kind.
process.on("uncaughtException", () => undefined);

/** The maze service, as far as the plugin asks it: a list, and nothing to say to anybody. */
const maze = http.createServer(async (req, res) => {
    for await (const _ of req);
    const pack = { version: "1", mode: "active", ttlSeconds: 300, traps: ["/.env"], prefixes: [], headers: {}, advertise: { robots: [], links: [], comments: [] }, hunt: true, watch: false, held: [], site: "shop.example.com" };
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(req.url === "/v1/pack" ? pack : { pass: true }));
});
await new Promise((resolve) => maze.listen(MAZE, "127.0.0.1", resolve));

const say = (res, got) => !res.headersSent && !res.destroyed && res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(got ?? null));
const inExpress = (express, parser) => {
    const app = express();
    app.use(parser);
    app.use((req, res) => res.json({ body: req.body ?? null }));
    app.use((error, _req, res, _next) => res.status(error.status ?? 500).json({ error: true }));
    return app;
};
const large = { limit: "50mb", parameterLimit: 1e6 };
/** The request the way newer platforms hand it over. */
const asRequest = (req) => new Request(`http://shop.example.com${req.url}`, { method: req.method, headers: Object.entries(req.headers).filter(([name]) => !/^(?:content-length|transfer-encoding|connection)$/.test(name)).map(([name, value]) => [name, String(value)]), body: req, duplex: "half" });
const plainly = (form) => [...form].map(([name, value]) => [name, typeof value === "string" ? value : { file: value.name }]);
const tried = (read) => async (req, res) => say(res, await read(req, res).catch(() => null));

const server = fastify({ bodyLimit: MOST });
server.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_req, body, done) => done(null, Object.fromEntries(new URLSearchParams(body))));
server.all("/*", (req, reply) => reply.send(req.body ?? null));
await server.ready();

const READERS = {
    "Express 5, JSON": inExpress(express5, express5.json(large)),
    "Express 5, forms": inExpress(express5, express5.urlencoded({ extended: true, ...large })),
    "Express 5, plain forms": inExpress(express5, express5.urlencoded({ extended: false, ...large })),
    "Express 4, JSON": inExpress(express4, express4.json(large)),
    "Express 4, forms": inExpress(express4, express4.urlencoded({ extended: true, ...large })),
    multer: inExpress(express5, multer({ storage: multer.memoryStorage(), limits: { fieldSize: MOST } }).any()),
    busboy: tried((req) => new Promise((resolve) => {
        const got = [];
        const form = busboy({ headers: req.headers, limits: { fieldSize: MOST } });
        form.on("field", (name, value) => got.push([name, value])).on("file", (_name, file) => file.resume()).on("close", () => resolve(got)).on("error", () => resolve(got));
        req.pipe(form);
    })),
    formidable: tried(async (req) => (await formidable({ maxFieldsSize: MOST, allowEmptyFiles: true, minFileSize: 0 }).parse(req))[0]),
    multiparty: tried((req) => new Promise((resolve, reject) => new multiparty.Form({ maxFieldsSize: MOST }).parse(req, (error, fields) => (error ? reject(error) : resolve(fields))))),
    "co-body, as in Koa": tried((req) => coBody(req, { limit: "50mb", formLimit: "50mb", jsonLimit: "50mb", queryString: { parameterLimit: 1e6 } })),
    Fastify: (req, res) => server.routing(req, res),
    Hono: tried((req) => new Promise((resolve) => void new Hono().all("*", async (context) => (resolve(await context.req.parseBody({ all: true }).catch(() => null)), context.text(""))).fetch(asRequest(req)))),
    "request.json()": tried((req) => asRequest(req).json()),
    "request.formData()": tried(async (req) => plainly(await asRequest(req).formData())),
    "request.text(), read as a form": tried(async (req) => plainly(new URLSearchParams(await asRequest(req).text()))),
    JSON5: tried(async (req) => JSON5.parse(await asRequest(req).text())),
};

const ports = {};
let port = 47800;
for (const [name, read] of Object.entries(READERS)) {
    for (const isGuarded of [false, true]) {
        const plugin = isGuarded ? decoyNode({ siteKey: `cd_${"0".repeat(64)}`, endpoint: `http://127.0.0.1:${MAZE}`, trustProxy: 1, warn: () => undefined }) : (_req, _res, next) => next();
        const website = http.createServer((req, res) => void plugin(req, res, () => read(req, res)));
        await new Promise((resolve) => website.listen(++port, "127.0.0.1", resolve));
        ports[`${name} ${isGuarded}`] = port;
    }
}

let visitors = 0;
/** Sends a form as somebody nobody has seen before, and gives what the website says it was sent. */
function send(to, { type, head = {}, bytes, wait = 0, isOpen = false }, isSignedIn) {
    const nth = ++visitors;
    const pieces = Array.isArray(bytes) ? bytes : [bytes];
    const size = isOpen ? { "transfer-encoding": "chunked" } : { "content-length": pieces.reduce((sum, piece) => sum + piece.length, 0) };
    const headers = { host: "shop.example.com", "x-forwarded-for": `${20 + (nth % 70)}.${(nth >> 3) % 250}.${nth % 250}.7`, "user-agent": `client-${nth}/1.0`, ...(type === null ? {} : { "content-type": type }), ...size, ...(isSignedIn ? { cookie: "session=abc" } : {}), ...head };
    return new Promise((resolve) => {
        const req = http.request({ host: "127.0.0.1", port: to, method: "POST", path: "/api/contact", agent: false, headers }, async (res) => {
            let text = "";
            try {
                for await (const piece of res) text += piece;
            } catch {
                // It broke off.
            }
            resolve(text);
        });
        req.on("error", () => resolve(""));
        req.setTimeout(20_000, () => req.destroy());
        void (async () => {
            for (const [at, piece] of pieces.entries()) {
                if (at > 0) await pause(wait);
                if (req.destroyed) return;
                req.write(piece);
            }
            req.end();
        })();
    });
}

const rows = await Promise.all(Object.entries(WAYS).map(async ([name, way], at) => {
    // Not all at once: nobody should be waiting for this machine.
    await pause(at * 60);
    const [reads, open] = [[], []];
    await Promise.all(Object.keys(READERS).map(async (reader) => {
        if (!isIn(await send(ports[`${reader} false`], way, false))) return;
        reads.push(reader);
        for (const isSignedIn of [false, true]) {
            if (isIn(await send(ports[`${reader} true`], way, isSignedIn))) open.push(`${reader}${isSignedIn ? ", signed in" : ""}`);
        }
    }));
    return { name, reads, open };
}));
const read = rows.filter((row) => row.reads.length > 0);
const tries = read.reduce((sum, row) => sum + 2 * row.reads.length, 0);
const holes = read.reduce((sum, row) => sum + row.open.length, 0);
read.filter((row) => row.open.length > 0).forEach((row) => console.log(`STILL OPEN  ${row.name}: ${row.open.join("; ")}`));
if (tries < 1000) throw new Error("Hardly any of them read anything: something is wrong with this test.");
const number = (count) => count.toLocaleString("en-GB");

const text = `## The same trick in ${read.length} ways to write it

A form can be written in many ways, and every website reads it with something of its own. Whoever wants to get past a guard writes it in a way that the website reads and the guard does not: behind 200,000 letters, pressed with gzip, in letters of two bytes, under the name of a picture, or with the last piece sent three seconds late. We wrote one field with a trick for a database in it in all the ways we know of ([demo/ways.mjs](demo/ways.mjs)) and sent each to what websites really read forms with: ${Object.keys(READERS).join("; ")}.

| | |
|---|---|
| Ways to write it that at least one of them reads | ${read.length} |
| Tries, signed in and not, at a website that reads it so | ${number(tries)} |
| The website was given the trick without the plugin | ${number(tries)} |
| **The website was given the trick with the plugin** | **${number(holes)}** |

If you know one more, please add it.
`;
fs.writeFileSync(new URL("readers.md", import.meta.url), text);
console.log(`Version ${version}\n\n${text}`);
process.exit(holes === 0 ? 0 : 1);
