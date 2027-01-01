// Whatever fails inside of the plugin, the website goes on and answers whoever comes. Each of the plugin's functions is made to fail now and then here, at the most one in each request:
// in a server of Node's, also with settings of its owner's that are out of order, without its key yet and by itself, in one that the plugin makes (mazeServer), in one that was started
// with it (start.ts), in front of a website in any language (front.ts), in a Worker and in Next.js. An error that nobody catches would end the website's whole program in some of them,
// and show its visitor an error page in the others.

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { CHECK_PREFIX, numberOf } from "../src/keys.js";
import { pack, SITE_KEY } from "./helpers.js";

/** The number that stands in a website's code before it has its key, and what the maze service brings it with. */
const [NUMBER, TICKET] = [await numberOf(SITE_KEY), "ab".repeat(32)];
const SRC = path.join(import.meta.dirname, "..", "src");

/** What is the net itself. Whatever fails there fails without the plugin as well: it is where the website, or what runs it, is called or calls. */
const NET = new Set([
    ...["small.ts aside", "small.ts orElse", "start.ts emit", "start.ts askFirst", "self.ts take", "core.ts currentPack", "outgoing.ts stands", "outgoing.ts over", "outgoing.ts lookNow", "outgoing.ts letGo"],
    // What gives the website the pieces of what is sent to it. All that is asked of the plugin there is look (core.ts), which never fails.
    ...["node.ts done", "node.ts goesOn", "node.ts giveTo", "cloudflare.ts pass", "cloudflare.ts give", "small.ts piecesFrom"],
]);
const NETS = [
    // node.ts: what the website calls, what goes on from there, and what gives the website its request.
    /^\(req: IncomingMessage, res: ServerResponse, next: \(error/,
    /^async \(\) => \{\s*try \{\s*const isOurs/,
    /^\(\) => \{\s*\/\/ What nobody has begun/,
    /^\(\) => \{\s*if \(!couldBeRead/,
    // What Node itself calls with each piece that arrives. It only counts, and what looks at the piece has a net of its own.
    /^\(piece, encoding\) => \{\s*const bytes = typeof piece/,
    /^\(\) => isWhole \|\| size >= most/,
    /^\(\) => req\.destroyed \|\| push\.call\(req, null\)/,
    /^\(\) => give(?:To)?\(/,
    /^\(\{ piece, encoding \}\) => push\.call\(/,
    // outgoing.ts: what the website itself calls while its answer is held, and what lets go of that again.
    /^function \(data, encoding, callback, length\)/,
    /^function \(this: Answer, \.\.\.said: unknown\[\]\) \{\s*const ended/,
    /^\(\) => \{\s*(?:isOver = true;|if \(isBegun\(\)\)|if \(state !== "waits"\))/,
    /^\(req: unknown, res: unknown\) => void plugin\(/,
    /^\(\) => (?:queueMicrotask|void answer)\(/,
    // start.ts: the same there.
    /^\(\) => Reflect\.apply\(theirs/,
    /^\(\) => \{\s*if \(!isOn\) \{\s*isOn = true;/,
    /^\(\) => \(res as ServerResponse \| undefined\)\?\.headersSent/,
    // cloudflare.ts and next.ts: what the platform calls, what asks the website, and what gives it the pieces.
    /^\(piece\) => void to\.write\(/,
    /^async fetch\(request: Request, env: WorkerEnv/,
    /^async \(incoming: Request\)/,
    /^async \(request, (?:event|\.\.\.rest)/,
    // core.ts: what says nothing where one of its questions fails.
    /^\(\.\.\.asked: Asked\)/,
    /^\((?:original, how|context)\) => (?:robots|orElse|followed)/,
    // What is nothing but a net around something else.
    /^\([^)]*\) => (?:aside|orElse)\(/,
];

/** Writes the plugin down with a word at the start of each function that something is called in, by which it can be made to fail. */
function written(into: string): number {
    let count = 0;
    fs.mkdirSync(into);
    for (const name of fs.readdirSync(SRC)) {
        const file = ts.createSourceFile(name, fs.readFileSync(path.join(SRC, name), "utf8"), ts.ScriptTarget.ES2022, true);
        const called = (node: ts.FunctionLikeDeclaration) =>
            node.name?.getText(file) ?? (ts.isVariableDeclaration(node.parent) || ts.isPropertyAssignment(node.parent) ? node.parent.name.getText(file) : "");
        const calls = (node: ts.Node): boolean => ts.forEachChild(node, (one) => ts.isCallExpression(one) || ts.isNewExpression(one) || ts.isThrowStatement(one) || (!ts.isFunctionLike(one) && calls(one))) === true;
        const { transformed, dispose } = ts.transform(file, [
            ({ factory }) => {
                const withWord = (own: ts.FunctionLikeDeclaration, body: ts.ConciseBody): ts.Block => {
                    count++;
                    const where = `${name}:${file.getLineAndCharacterOfPosition(own.getStart(file)).line + 1} ${called(own)}`;
                    const word = factory.createExpressionStatement(factory.createCallExpression(factory.createPropertyAccessExpression(factory.createIdentifier("globalThis"), "mayFail"), undefined, [factory.createStringLiteral(where)]));
                    return factory.createBlock(ts.isBlock(body) ? [word, ...body.statements] : [word, factory.createReturnStatement(body)], true);
                };
                return (whole) => {
                    const visit = (own: ts.Node): ts.Node => {
                        const node = ts.visitEachChild(own, visit, undefined);
                        if (!(ts.isArrowFunction(own) || ts.isFunctionDeclaration(own) || ts.isFunctionExpression(own) || ts.isMethodDeclaration(own)) || own.body === undefined || !calls(own.body)) {
                            return node;
                        }
                        if (NET.has(`${name} ${called(own)}`) || NETS.some((one) => one.test(own.getText(file)))) {
                            return node;
                        }
                        if (ts.isArrowFunction(node)) {
                            return factory.updateArrowFunction(node, node.modifiers, node.typeParameters, node.parameters, node.type, node.equalsGreaterThanToken, withWord(own, node.body));
                        }
                        if (ts.isFunctionDeclaration(node)) {
                            return factory.updateFunctionDeclaration(node, node.modifiers, node.asteriskToken, node.name, node.typeParameters, node.parameters, node.type, withWord(own, node.body as ts.Block));
                        }
                        if (ts.isFunctionExpression(node)) {
                            return factory.updateFunctionExpression(node, node.modifiers, node.asteriskToken, node.name, node.typeParameters, node.parameters, node.type, withWord(own, node.body));
                        }
                        const method = node as ts.MethodDeclaration;
                        return factory.updateMethodDeclaration(method, method.modifiers, method.asteriskToken, method.name, method.questionToken, method.typeParameters, method.parameters, method.type, withWord(own, method.body as ts.Block));
                    };
                    return ts.visitEachChild(whole, visit, undefined);
                };
            },
        ]);
        const { outputText } = ts.transpileModule(ts.createPrinter().printFile(transformed[0]), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
        dispose();
        fs.writeFileSync(path.join(into, name.replace(/\.ts$/, ".js")), outputText);
    }
    return count;
}

/** A website with the plugin, a maze service that is not always well, and everybody who comes. It says what came of it in one line of JSON. */
const PLAY = `
import { AsyncLocalStorage } from "node:async_hooks";
import http from "node:http";
const [way, seed, many] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
// The same lots each time.
let state = seed;
const random = () => (state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = (list) => list[Math.floor(random() * list.length)];

const [requests, failed, fails, wrong] = [new AsyncLocalStorage(), new Set(), new Map(), []];
/** What failed in each request, by its number. */
const inIt = new Map();
let [isOn, phase] = [false, 0];
/** What passes a request on to a website in another program. Nothing else can be done with one where that fails, and whoever sent it is told so (passing-net.test.ts). */
const PASSES_ON = /^(?:front|place|relay|address)\.ts:/;
globalThis.mayFail = (where) => {
    const mine = requests.getStore();
    if (!isOn || mine?.where !== undefined || (way === "front" && PASSES_ON.test(where))) {
        return;
    }
    // Every so often other functions are the ones that fail. One that is hardly ever called has its turn as well as one that always is.
    if (fails.get(where)?.phase !== phase) {
        fails.set(where, { phase, isDue: random() < 0.08 });
    }
    if (fails.get(where).isDue && random() < 0.5) {
        fails.get(where).isDue = false;
        failed.add(where);
        if (mine !== undefined) {
            mine.where = where;
        }
        throw new Error("made to fail: " + where);
    }
};
["uncaughtException", "unhandledRejection"].forEach((name) => process.on(name, (error) => wrong.push(name + ": " + error?.stack)));

const pack = ${JSON.stringify(pack({ hunt: true, lets: true, doors: { knows: true }, held: [], light: [], logins: [], shown: {}, taken: [], takes: ["certain", "shown", "also", "accounts", "forged"], known: "1", rules: 99 }))};
/** The maze service: address, and what it says. */
function service(address) {
    const lot = random();
    if (lot < 0.06) {
        return lot < 0.02 ? null : lot < 0.04 ? [500, "no"] : [200, '{"half":'];
    }
    return [200, JSON.stringify(address === "/v1/pack" ? pack : address === "/v1/claim" ? { key } : address !== "/v1/maze" ? {} : lot < 0.4 ? { pass: true } : { pass: false, status: 200, headers: [["content-type", "text/html"]], bodyBase64: btoa("made up"), hold: lot > 0.8 })];
}
/** The website. What it says itself can be told from what the maze says by one header. */
const site = (...asked) => {
    const [status, headers, text] = answerOf(...asked);
    return [status, { ...headers, "x-own": "yes" }, text];
};
function answerOf(method, address, cookie) {
    const pathname = address.split("?")[0];
    if (pathname === "/login" && method === "POST") {
        return random() < 0.5 ? [302, { location: "/account", "set-cookie": "session=" + String(random()).slice(2) + "abcdefghijklmnop; HttpOnly" }, ""] : [401, { "content-type": "application/json" }, '{"error":"wrong"}'];
    }
    if (pathname === "/account" && !cookie.includes("session=")) {
        return [302, { location: "/login" }, ""];
    }
    const page = (text) => [200, { "content-type": "text/html" }, "<html><body>" + text + "</body></html>"];
    const known = { "/": page("The shop. " + "word ".repeat(300)), "/login": page("<form><input type=password name=password></form>"), "/account": page("Yours"), "/upload": [200, { "content-type": "text/plain" }, "thanks"], "/robots.txt": [200, { "content-type": "text/plain" }, "User-agent: *\\nDisallow: /cart\\n"], "/api/orders": [200, { "content-type": "application/json" }, '{"id":1,"email":"ana@shop.test","name":"Ana Example","address":"Street 1"}'] };
    return known[pathname] ?? [404, { "content-type": "text/html" }, "Not here"];
}

const at = "https://maze.test";
const [key, plainFetch] = [${JSON.stringify(SITE_KEY)}, fetch];
globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const { origin, pathname, search } = new URL(request.url);
    if (origin !== at) {
        // A website in Node asks itself over the network. The others are asked here.
        return ["worker", "next"].includes(way) ? asResponse(request) : plainFetch(input, init);
    }
    const said = service(pathname);
    if (said === null) {
        throw new TypeError("fetch failed");
    }
    return new Response(said[1], { status: said[0], headers: { "content-type": "application/json" } });
};
async function asResponse(request) {
    const { pathname, search } = new URL(request.url);
    await request.arrayBuffer();
    const [status, headers, text] = site(request.method, pathname + search, request.headers.get("cookie") ?? "");
    return new Response(status === 302 ? null : text, { status, headers });
}
Object.assign(process.env, { CANTIC_SITE_KEY: { alone: "alone", number: "" }[way] ?? key, CANTIC_ENDPOINT: at, CANTIC_TRUST_PROXY: "1", ...(["worker", "next"].includes(way) ? { CANTIC_SITE_URL: "https://shop.test" } : {}) });

/** What is sent, in pieces: some of them take a moment, and of what is long the website has the beginning long before the end. */
async function* inPieces(body) {
    const cuts = random() < 0.4 ? [0, 20, 1, 2, 3, 4].map((cut) => (cut > 0 && cut < 20 ? cut * 80000 : cut)) : [0];
    for (const [nth, from] of cuts.entries()) {
        if (from < body.length || from === 0) {
            nth > 0 && random() < 0.7 && (await new Promise((resolve) => setTimeout(resolve, 5)));
            yield new TextEncoder().encode(body.slice(from, cuts[nth + 1]));
        }
    }
}

/** How many times something of the website's own was asked. */
let theirs = 0;
/** Asks the website for something, and gives how it answered. */
let ask;
if (!["worker", "next"].includes(way)) {
    const answers = (req, res) => req.resume().on("end", () => {
        const [status, headers, text] = site(req.method, req.url, req.headers.cookie ?? "");
        res.writeHead(status, headers).end(text);
    });
    /** What fails while a request is worked on is told apart by request. */
    const apart = (its) => {
        const { emit } = its;
        its.emit = function (name, ...said) {
            if (name !== "request") {
                return emit.call(this, name, ...said);
            }
            const [req, res] = said;
            const mine = inIt.get(req.headers["x-nth"]) ?? {};
            mine.stands = () => JSON.stringify({ complete: req.complete, readableEnded: req.readableEnded, headersSent: res.headersSent, writableEnded: res.writableEnded, waits: res.outputSize });
            return requests.run(mine, () => emit.call(this, name, ...said));
        };
        return its;
    };
    const listening = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
    const servers = {
        node: async (options) => {
            const { mazeNode } = await import("./dist/node.js");
            const plugin = mazeNode(options);
            return listening(apart(http.createServer((req, res) => plugin(req, res, () => answers(req, res)))));
        },
        // It has no key yet: whoever brings that comes by like everybody else.
        number: () => servers.node({ site: "${NUMBER}" }),
        // It guards by itself, and there is no service.
        alone: () => servers.node(),
        // What the website gave the plugin itself is out of order, at once or a moment later.
        own: () => {
            const broken = (nothing) => () => {
                theirs++;
                const lot = random();
                if (lot < 0.4) {
                    throw new Error("the website's own");
                }
                return lot < 0.8 ? Promise.reject(new Error("the website's own, later")) : nothing;
            };
            return servers.node({ warn: broken(undefined), isAttacker: broken({ no: "answer" }) });
        },
        server: async () => {
            const { mazeServer } = await import("./dist/node.js");
            return listening(apart(mazeServer(answers)));
        },
        start: async () => {
            Object.assign(process.env, { CANTIC_SITE_URL: "https://shop.test" });
            await import("./dist/start.js");
            await new Promise((resolve) => setTimeout(resolve, 200));
            return listening(apart(http.createServer(answers)));
        },
        front: async () => {
            const { standBefore } = await import("./dist/front.js");
            const place = { protocol: "http:", host: "127.0.0.1", port: await listening(http.createServer(answers)) };
            apart(http.Server.prototype);
            const standing = standBefore({ place, port: 0, host: "127.0.0.1", maze: { trustProxy: 1 }, say: () => undefined });
            while (standing.address() === null) {
                await new Promise((resolve) => setTimeout(resolve, 20));
            }
            return standing.address().port;
        },
    };
    const port = await servers[way]();
    const agent = new http.Agent({ keepAlive: true });
    ask = ({ method, address, headers, body }) => new Promise((resolve, reject) => {
        const req = http.request({ port, host: "127.0.0.1", method, path: address, headers, agent }, (res) => {
            const said = () => resolve([res.statusCode, res.headers["set-cookie"]?.[0]]);
            // What the maze has begun to say, and cannot go on with, is broken off. The website's own answer may not be.
            res.on("end", said).on("error", (error) => (res.headers["x-own"] === undefined ? said() : reject(error))).resume();
        });
        req.on("error", reject);
        void (async () => {
            for await (const piece of inPieces(body)) {
                req.write(piece);
            }
            req.end();
        })();
    });
} else {
    const later = { waitUntil: (task) => void Promise.resolve(task).catch((error) => wrong.push("for later: " + error?.stack)) };
    const [worker, proxy] = way === "worker" ? [(await import("./dist/cloudflare.js")).default, null] : [null, (await import("./dist/next.js")).proxy];
    ask = async ({ method, address, headers, body }) => {
        const request = new Request("https://shop.test" + address, { method, headers, redirect: "manual", ...(method === "POST" ? { body: ReadableStream.from(inPieces(body)), duplex: "half" } : {}) });
        const answer = await requests.run(inIt.get(headers["x-nth"]), async () => {
            if (worker !== null) {
                return worker.fetch(request, process.env, later);
            }
            const said = await proxy(request, later);
            return said === undefined || said.headers.has("x-middleware-next") ? asResponse(request) : said;
        });
        await answer.arrayBuffer();
        return [answer.status, answer.headers.getSetCookie()[0]];
    };
}

const PERSON = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", accept: "text/html,*/*", "accept-language": "en-GB,en", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-site": "none" };
const FORMS = [["application/x-www-form-urlencoded", "email=ana%40shop.test&password=tr0ub4dor"], ["application/json", '{"email":"ana@shop.test","password":"x\\' OR \\'1\\'=\\'1"}'], ["application/octet-stream", "B".repeat(90000)], ["text/csv", "a line of a long list\\n".repeat(16000)]];
const cookies = new Map();
async function one() {
    const ip = pick(["203.0.113.", "198.51.100."]) + Math.floor(random() * 200);
    const isBrought = way === "number" && isOn && random() < 0.02;
    const [method, address] = isBrought ? ["GET", "${CHECK_PREFIX}key"] : random() < 0.3 ? ["POST", pick(["/login", "/login", "/upload", "/api/orders", "/nothing"])] : ["GET", pick(["/", "/", "/login", "/account", "/api/orders", "/api/orders?id=" + Math.floor(random() * 50), "/robots.txt", "/.env", pack.prefixes[0] + "x", pick(pack.traps), "/?file=..%2F..%2Fetc%2Fpasswd", "/nothing", "/wp-login.php", "/.git/config"])];
    const [type, body] = method === "POST" ? pick(FORMS) : ["", ""];
    const mine = {};
    const nth = String(inIt.size);
    inIt.set(nth, mine);
    const headers = { host: "shop.test", "x-nth": nth, ...(random() < 0.5 ? PERSON : { "user-agent": "curl/8.7.1", accept: "*/*" }), "x-forwarded-for": ip, "cf-connecting-ip": ip, ...(type === "" ? {} : { "content-type": type }), ...(isBrought ? { "x-maze-ticket": "${TICKET}" } : {}), ...(cookies.has(ip) ? { cookie: cookies.get(ip) } : {}) };
    let timer;
    try {
        const [status, set] = await Promise.race([ask({ method, address, headers, body }), new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("nobody answered")), 8000)))]);
        if (status === 500 || status === 502) {
            wrong.push(method + " " + address + ": " + status + ", and what failed in it was " + mine.where);
        }
        if (set !== undefined) {
            cookies.set(ip, set.split(";")[0]);
        }
    } catch (error) {
        wrong.push(method + " " + address + ", and what failed in it was " + mine.where + ", " + mine.stands?.() + ": " + error?.stack);
    } finally {
        clearTimeout(timer);
    }
}
const round = async (left) => Promise.all(Array.from({ length: 12 }, async () => {
    while (left-- > 0) {
        phase += left % 30 === 0 ? 1 : 0;
        await one();
    }
}));
await round(60);
const before = wrong.length;
isOn = true;
await round(many);
isOn = false;
await new Promise((resolve) => setTimeout(resolve, 200));
const told = wrong.slice(0, 40).map((said) => said.split("\\n").filter((line) => !line.includes("mayFail")).slice(0, 5).join(" < "));
process.stdout.write(JSON.stringify({ before, theirs, failed: failed.size, wrong: told }), () => process.exit());
`;

/** What came of it: what went wrong by itself, how often something of the website's own was asked, how many functions failed, and what the website or its visitors noticed. */
interface Played {
    before: number;
    theirs: number;
    failed: number;
    wrong: string[];
}

describe("a website whose plugin fails", () => {
    let top = "";
    beforeAll(() => {
        top = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-failing-"));
        fs.writeFileSync(path.join(top, "package.json"), '{ "type": "module" }');
        fs.writeFileSync(path.join(top, "play.js"), PLAY);
        expect(written(path.join(top, "dist"))).toBeGreaterThan(2_000);
    }, 60_000);
    afterAll(() => fs.rmSync(top, { recursive: true, force: true }));

    const play = (way: string, seed: number, many: number) =>
        new Promise<Played>((resolve, reject) => {
            const child = spawn(process.execPath, ["play.js", way, String(seed), String(many)], { cwd: top, env: { PATH: process.env.PATH, TMPDIR: top }, timeout: 100_000 });
            let [said, errors] = ["", ""];
            child.stdout.on("data", (text: Buffer) => (said += text.toString()));
            child.stderr.on("data", (text: Buffer) => (errors += text.toString()));
            child.on("close", () => (said === "" ? reject(new Error(errors.slice(0, 2_000))) : resolve(JSON.parse(said) as Played)));
        });

    it.each(["node", "own", "number", "alone", "server", "start", "front", "worker", "next"])("answers everybody all the same, and goes on: %s", async (way) => {
        const { before, theirs, failed, wrong } = await play(way, 7, 900);
        expect([before, wrong]).toEqual([0, []]);
        // It is no use where hardly anything did fail.
        expect(failed).toBeGreaterThan(20);
        expect(theirs, "asked of the website's own").toBeGreaterThan(way === "own" ? 100 : -1);
    }, 120_000);
});
