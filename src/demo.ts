// "npx @cantic/maze demo": the plugin at work on the reader's own computer, with nothing to set up and nothing sent anywhere.
//
// It starts the same small shop (shop.ts) twice, once as it is and once with the plugin, says what to try, and stays open to tell in plain words what the plugin does and
// why. The lock is the real one. What answers in the maze service's place is in here as well: it hears what the plugin has to say, and hands out a small made-up company.
//
// All of it listens on this computer alone. The plugin leaves requests from one's own network alone, so here everybody who comes gets a made-up address outside.

import { createHash } from "node:crypto";
import * as http from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { because } from "./because.js";
import { areaMark, VERSION } from "./core.js";
import { isAskedForByItself, isFromBrowser, isOldBrowsers, type Sign } from "./hunt.js";
import { INNER_HEADER, isInnerToken } from "./inner.js";
import { mazeNode } from "./node.js";
import { ACCOUNTS, companyAt, MADE_UP_KEY, type Said, sessionOf, shopSays } from "./shop.js";

/** This computer, and nobody who is on the same network. */
const HERE = "127.0.0.1";
/** Where the two shops are, as long as nothing else is there. */
const PORTS: [number, number] = [4001, 4002];
/** How many ports after its own a shop tries. After that it takes any that is free. */
const TRIES = 20;
/** The made-up address outside: one that is kept free for examples, and is nobody's. */
export const OUTSIDE = "198.51.100.23";
/** The name the shop goes by. A website that is asked for by a bare number looks odd to the plugin, and a real one has a name. */
const NAME = "shop.example.com";
/** The longest body that is read. */
const LONGEST = 64 * 1024;

type Say = (line: string) => void;

// ---- What is said of each visitor.

interface Visitor {
    name: string;
    isLocked: boolean;
    /** How many requests were answered since it was locked out. */
    since: number;
}

/** What a request was, for the telling. */
interface Seen {
    visitor: Visitor;
    wasLocked: boolean;
    path: string;
}

/** What the plugin says to the maze service of one request, as far as it is told here. */
interface Told {
    path?: string;
    held?: boolean;
    tripped?: Sign[];
    /** The plugin's own name for whoever it holds, and empty where it holds nobody for this. */
    visitor?: string;
    letIn?: boolean;
    /** Whether the service is only told, and not asked for an answer. */
    observe?: boolean;
}

/** Requests of a visitor that is locked out are told one by one up to here, and after that now and then. */
const ONE_BY_ONE = 8;

/** Something a visitor wrote, as it is shown in a terminal: letters that a terminal takes for orders are left out. */
const shown = (text: string, most: number): string => {
    const plain = text.replace(/[^\x20-\x7e]/g, "");
    return plain.length > most ? `${plain.slice(0, most)}...` : plain;
};

/** The word each browser has in its name for itself. Most have a word of Chrome's and Safari's in there as well, so those come last. */
const BROWSERS: [RegExp, string][] = [
    [/\bEdg(?:A|iOS)?\//, "Edge"],
    [/\bOPR\//, "Opera"],
    [/\b(?:Firefox|FxiOS)\//, "Firefox"],
    [/\bHeadlessChrome\//, "HeadlessChrome"],
    [/\b(?:Chrome|CriOS)\//, "Chrome"],
    [/\bSafari\//, "Safari"],
];

/** What a visitor is called, by its own word, and whether that is the name of a browser. */
export function nameOf(agent: string): { name: string; isBrowsers: boolean } {
    const [, browser] = (/^mozilla\/5\.0 \(/i.test(agent) && BROWSERS.find(([its]) => its.test(agent))) || [];
    if (browser !== undefined) {
        return { name: browser, isBrowsers: true };
    }
    // Many a program begins as browsers do, and says further on what it is.
    const itself = /\bcompatible; ([\w.-]{1,40})/.exec(agent)?.[1] ?? agent.split(/[\s/(]/)[0];
    return { name: shown(itself, 40) || "A program without a name", isBrowsers: false };
}

/** So many visitors are told apart. Something that goes by another name with every request is one after that. */
const MOST_VISITORS = 40;

/** Tells what the plugin does. Everybody at the made-up address is told apart by what they are called, and by whether they are a person in a browser. */
function telling(say: Say, isInside: (path: string) => boolean) {
    const visitors = new Map<string, Visitor>();
    const doors = new Set<string>();
    /** Addresses the shop does not have, and the made-up company answered at: they sound worth stealing from. */
    const lured = new Set<string>();
    /** Whether a browser has been here that says where it comes from. Without https not every one does, and then none is taken for a program because of that. */
    let isMarked = false;

    function visitorOf(headers: Headers): Visitor {
        const agent = headers.get("user-agent") ?? "";
        const isBrowser = isFromBrowser(headers);
        isMarked ||= isBrowser;
        const isPerson = isBrowser || isOldBrowsers(headers, isMarked);
        const isOneOfMany = visitors.size >= MOST_VISITORS && !visitors.has(`${isPerson} ${agent}`);
        const key = isOneOfMany ? "many" : `${isPerson} ${agent}`;
        const known = visitors.get(key);
        if (known !== undefined) {
            return known;
        }
        const { name, isBrowsers } = nameOf(agent);
        const isPretending = isBrowsers && !isPerson;
        const made: Visitor = { name: isOneOfMany ? "Something with many names" : isPretending ? `The program that calls itself ${name}` : name, isLocked: false, since: 0 };
        visitors.set(key, made);
        if (isOneOfMany) {
            say("Something goes by another name with every request. From here on all of that is told as one.");
        } else if (isPretending) {
            say(`Something calls itself ${name}, but it doesn't say what a real ${name} says. It counts as a program.`);
        } else {
            say(`${name} is here. It counts as a ${isPerson ? "person" : "program"}.`);
        }
        return made;
    }

    /** What came of a request of somebody who is locked out. */
    function cameOf(path: string, status: number, wouldGive: boolean): string {
        if (isInside(path)) {
            return `opened ${path}. That is the made-up company.`;
        }
        if (lured.has(path)) {
            return `asked for ${path}. The shop has nothing there, so the made-up company answered.`;
        }
        return wouldGive ? `asked for ${path}. The shop would have handed that to anybody, and the plugin kept it back (${status}).` : `asked for ${path}, and got what a stranger gets (${status}).`;
    }

    return {
        begins: (headers: Headers, path: string): Seen => {
            const visitor = visitorOf(headers);
            return { visitor, wasLocked: visitor.isLocked, path: shown(path, 70) };
        },
        /** A request was answered. What locked somebody out is told by the plugin itself, below. */
        ends: ({ visitor, wasLocked, path }: Seen, status: number, wouldGive: boolean) => {
            // What a browser asks for by itself, such as an icon, is nobody's doing. And of a sign-in that worked the plugin tells what came of it.
            const signsIn = /^\/(?:api\/)?login$/.test(path);
            if (!wasLocked || isAskedForByItself(path) || (signsIn && status < 400)) {
                return;
            }
            visitor.since++;
            if (visitor.since > ONE_BY_ONE) {
                if ([10, 25, 50].includes(visitor.since) || visitor.since % 100 === 0) {
                    say(`${visitor.name} goes on: ${visitor.since} requests since it was locked out, and none got more than a stranger gets.`);
                }
                return;
            }
            say(`${visitor.name} ${signsIn ? `tried to sign in, and was refused (${status}).` : cameOf(path, status, wouldGive)}`);
        },
        /** What the plugin tells the maze service of a request that it did something about. */
        hears: (headers: Headers, told: Told) => {
            const visitor = visitorOf(headers);
            if (told.observe === false && !isInside(told.path ?? "")) {
                lured.add(shown(told.path ?? "", 70));
            }
            const [sign] = told.tripped ?? [];
            const why = because(sign, shown(told.path ?? "", 70), "the shop");
            if (told.letIn === true) {
                visitor.isLocked = false;
                visitor.since = 0;
                say(`${visitor.name} signed in properly. It had only been refused things before, so it is let back in.`);
            } else if (visitor.isLocked) {
                return;
            } else if (sign === undefined) {
                if (told.held === true) {
                    visitor.isLocked = true;
                    say(`${visitor.name} is LOCKED OUT from the start: another program at the same address was caught a moment ago. Press Enter to let everybody go.`);
                }
            } else if ((told.visitor ?? "") === "") {
                say(`${visitor.name} ${why}. It isn't locked out: a person may have followed somebody else's link. Three different things like that within ten minutes are nobody's mistake.`);
            } else {
                visitor.isLocked = true;
                say(`${visitor.name} is LOCKED OUT now, because it ${why}. It isn't told. From here on it gets what a stranger gets.`);
            }
        },
        /** An address of the shop's that gives something away. */
        hearsOf: (door: { door?: string; gives?: string }) => {
            const address = shown(door.door ?? "", 70);
            if (door.gives !== undefined && !doors.has(address)) {
                doors.add(address);
                say(`By the way: ${address} gives ${door.gives === "keys" ? "a key" : "people's details"} to whoever asks. For a website of your own you would be told now, and one press closes it.`);
            }
        },
        forgets: () => {
            isMarked = false;
            [visitors, doors, lured].forEach((kept) => kept.clear());
        },
    };
}

// ---- The servers.

/** Listens on this computer at a port, or where something else is there already at one of the next. */
async function listen(server: http.Server, wanted: number): Promise<number> {
    const ports = wanted === 0 ? [0] : [...Array.from({ length: TRIES }, (_, at) => wanted + at), 0];
    for (const port of ports) {
        const isThere = await new Promise<boolean>((resolve, reject) => {
            const failed = (error: NodeJS.ErrnoException) => (["EADDRINUSE", "EACCES"].includes(error.code ?? "") && port !== 0 ? resolve(false) : reject(error));
            server.once("error", failed);
            server.listen(port, HERE, () => {
                server.off("error", failed);
                resolve(true);
            });
        });
        if (isThere) {
            break;
        }
    }
    return (server.address() as AddressInfo).port;
}

async function bodyOf(req: IncomingMessage): Promise<string> {
    const pieces: Buffer[] = [];
    let size = 0;
    for await (const piece of req as AsyncIterable<Buffer>) {
        size += piece.length;
        if (size <= LONGEST) {
            pieces.push(piece);
        }
    }
    return Buffer.concat(pieces).toString("utf8");
}

const send = (res: ServerResponse, { status, type, body, headers }: Said) => void res.writeHead(status, { "content-type": type, ...headers }).end(body);
const headersOf = (req: IncomingMessage) => new Headers(Object.entries(req.headers).flatMap(([name, value]) => (value === undefined ? [] : [[name, [value].flat().join(", ")] as [string, string]])));

/** Has a request say something no more, as if it had never said it. */
function takeOff(req: IncomingMessage, name: string) {
    for (let at = req.rawHeaders.length - 2; at >= 0; at -= 2) {
        if (req.rawHeaders[at].toLowerCase() === name) {
            req.rawHeaders.splice(at, 2);
        }
    }
    delete req.headers[name];
}

/** Has a request say something else than it did, as a server in front of a website does. */
function setOn(req: IncomingMessage, name: string, value: string) {
    takeOff(req, name);
    req.rawHeaders.push(name, value);
    req.headers[name] = value;
}

export interface Demo {
    /** Where the two shops are: without the plugin, and with it. */
    shops: [string, string];
    /** Lets everybody go, and starts with a plugin that has seen nobody. */
    startOver(): Promise<void>;
    /** Has two customers and five attackers come to both shops, one after the other, and says what each of them got. Then it starts over. */
    play(): Promise<string>;
    close(): Promise<void>;
}

/** Says from which made-up address somebody comes whom the demo plays itself. Only the demo knows what has to stand before it. */
const PLAYED_FROM = "x-demo-from";

/** Starts both shops, and tells what the plugin does. */
export async function startDemo(say: Say, ports: [number, number] = PORTS): Promise<Demo> {
    const siteKey = `cd_${createHash("sha256").update(`${process.pid} ${process.hrtime.bigint()}`).digest("hex")}`;
    const folder = `/office-${await areaMark(siteKey)}/`;
    const tells = telling(say, (path) => path === "/.env" || path.startsWith(folder));
    /** What the demo itself asks for, so that the plugin has its list before anybody comes. */
    const warmUp = `demo ${siteKey.slice(3, 15)}`;
    const played = siteKey.slice(15, 47);
    /** While the demo plays, nothing of it is told one by one. */
    let isPlaying = false;
    let company: ReturnType<typeof companyAt> = () => ({ status: 503, type: "text/plain", body: "" });
    let lists = 0;

    const service = http.createServer((req, res) => {
        void (async () => {
            const sent = await bodyOf(req);
            const answers = (body: unknown) => send(res, { status: 200, type: "application/json", body: JSON.stringify(body) });
            if (req.url === "/v1/pack") {
                lists++;
                return answers({
                    version: "1",
                    latest: VERSION,
                    site: `http://${NAME}`,
                    mode: "active",
                    hunt: true,
                    watch: false,
                    lets: true,
                    held: [],
                    known: "1",
                    ttlSeconds: 300,
                    traps: ["/.env"],
                    prefixes: [folder],
                    headers: {},
                    advertise: { robots: [], links: [], comments: [] },
                    // It goes by what it would have learnt in a week.
                    doors: { open: [], shut: [], leaky: [], guarded: [], callers: [], knows: true, settled: true },
                    taken: [createHash("sha256").update(`cantic-decoy-taken:${siteKey}:${MADE_UP_KEY}`).digest("hex").slice(0, 16)],
                });
            }
            if (req.url?.startsWith("/v1/known/")) {
                return answers({ version: "1", ranges: ["66.249.64.0/19"] });
            }
            const told = sent === "" ? {} : JSON.parse(sent);
            if (req.url === "/v1/door") {
                if (!isPlaying) {
                    tells.hearsOf(told);
                }
                return void res.writeHead(204).end();
            }
            const from = new Headers({ ...told.headers, "user-agent": told.userAgent ?? "" });
            if (told.userAgent !== warmUp && !isPlaying) {
                tells.hears(from, told);
            }
            if (told.observe !== false) {
                return answers({ pass: true });
            }
            const made = company(told.path);
            return answers({ pass: false, status: made.status, headers: [["content-type", made.type]], bodyBase64: Buffer.from(made.body).toString("base64") });
        })().catch(() => res.destroy());
    });
    const endpoint = `http://${HERE}:${await listen(service, 0)}`;

    const answerAs = async (title: string, req: IncomingMessage, res: ServerResponse): Promise<Said> => {
        const url = new URL(req.url ?? "/", `http://${NAME}`);
        const said = shopSays(title, { method: req.method ?? "GET", pathname: url.pathname, search: url.searchParams, cookie: req.headers.cookie ?? "", body: await bodyOf(req) });
        send(res, said);
        return said;
    };

    const without = http.createServer((req, res) => void answerAs("Shop 1, without Cantic Maze", req, res).catch(() => res.destroy()));

    const newGuard = () => mazeNode({ siteKey, endpoint, trustProxy: 1, hunt: true, log: false, never: [], sessionCookies: [], scanners: [], freshRules: false, warn: say });
    let guard = newGuard();
    /** What the shop itself says to whoever is asked for by the plugin, by address: whether it would have handed out what the plugin kept back. */
    const given = new Map<string, number>();
    const answerGuarded = async (req: IncomingMessage, res: ServerResponse) => {
        const headers = headersOf(req);
        const path = (req.url ?? "/").split("?")[0];
        // The plugin asks the shop a question of its own now and then. That is nobody's visit.
        const isInner = headers.has(INNER_HEADER) && (await isInnerToken(siteKey, headers.get(INNER_HEADER), Date.now()));
        const [word, address = OUTSIDE] = (headers.get(PLAYED_FROM) ?? "").split(" ");
        const from = word === played ? address : OUTSIDE;
        // The plugin would take that word for a key.
        takeOff(req, PLAYED_FROM);
        if (!isInner && headers.get("user-agent") !== warmUp && !isPlaying) {
            const seen = tells.begins(headers, path);
            res.once("finish", () => tells.ends(seen, res.statusCode, res.statusCode >= 400 && given.get(path) === 200));
        }
        setOn(req, "x-forwarded-for", [req.headers["x-forwarded-for"], from].flat().filter(Boolean).join(", "));
        setOn(req, "host", NAME);
        await guard(req, res, () => void answerAs("Shop 2, with Cantic Maze", req, res).then(({ status }) => given.set(path, status)).catch(() => res.destroy()));
    };
    const withIt = http.createServer((req, res) => void answerGuarded(req, res).catch(() => res.destroy()));

    const [first, second] = [await listen(without, ports[0]), await listen(withIt, ports[1])];
    const shops: [string, string] = [`http://${HERE}:${first}`, `http://${HERE}:${second}`];
    company = companyAt(shops[1], folder);

    /** Asks for one page, so that the plugin has fetched its list before anybody comes. */
    const warm = () =>
        new Promise<void>((resolve, reject) => {
            http.get(shops[1], { headers: { "user-agent": warmUp }, agent: false }, (answer) => answer.resume().once("end", resolve)).once("error", reject);
        });
    const isReady = async () => {
        const before = lists;
        await warm();
        for (let waited = 0; lists === before && waited < 3_000; waited += 50) {
            await new Promise((resolve) => setTimeout(resolve, 50));
        }
        if (lists === before) {
            throw new Error("The demo can't reach itself on this computer. A proxy setting may be in the way: take NODE_USE_ENV_PROXY out and run the line again.");
        }
        // The list has been handed out. The plugin is given a moment to read it.
        await new Promise((resolve) => setTimeout(resolve, 100));
    };
    const servers = [without, withIt, service];
    const close = async () => {
        await Promise.all(
            servers.map((server) => {
                const isClosed = new Promise((resolve) => server.close(resolve));
                server.closeAllConnections();
                return isClosed;
            }),
        );
    };
    try {
        await isReady();
    } catch (error) {
        await close();
        throw error;
    }
    const startOver = async () => {
        guard = newGuard();
        tells.forgets();
        await isReady();
    };
    return {
        shops,
        close,
        startOver,
        play: async () => {
            isPlaying = true;
            try {
                await startOver();
                const all: { does: string; got: [string, string] }[] = [];
                for (const [nth, visit] of VISITS.entries()) {
                    const brings = { ...visit.brings, [PLAYED_FROM]: `${played} 198.51.100.${101 + nth}` };
                    all.push({ does: visit.does, got: [visit.got(await comesTo(shops[0], visit, visit.brings)), visit.got(await comesTo(shops[1], visit, brings))] });
                }
                await startOver();
                return whatCameOfIt(all);
            } finally {
                isPlaying = false;
            }
        },
    };
}

/** Asks a shop for one thing after the other, as one of those does whom the demo plays. */
async function comesTo(shop: string, { asks }: Visit, headers: Record<string, string>): Promise<Answered[]> {
    const answers: Answered[] = [];
    for (const [path, sent] of asks) {
        const body = sent === undefined ? undefined : JSON.stringify(sent);
        answers.push(
            await new Promise<Answered>((resolve, reject) => {
                const about = body === undefined ? {} : { "content-type": "application/json", "content-length": Buffer.byteLength(body) };
                const request = http.request(shop + path, { method: body === undefined ? "GET" : "POST", agent: false, headers: { ...headers, ...about } }, (answer) => {
                    let text = "";
                    answer.setEncoding("utf8").on("data", (piece: string) => (text += piece));
                    answer.once("end", () => resolve({ status: answer.statusCode ?? 0, text })).once("error", reject);
                });
                request.once("error", reject).end(body);
            }),
        );
    }
    return answers;
}

// ---- What the reader sees.

/** A line that asks both shops at once: every shell and curl itself read the brackets as two addresses. */
function bothAt([first, second]: [string, string], path: string, session = ""): string {
    const [one, other] = [first, second].map((shop) => new URL(shop).port);
    const address = `http://${HERE}:{${one},${other}}${path}`;
    return process.platform === "win32" ? `curl.exe${session} "${address}"` : `curl${session} ${address}`;
}

/** Somebody who comes to both shops when the demo plays by itself. */
interface Visit {
    does: string;
    brings: Record<string, string>;
    /** The addresses they ask for one after the other, and what they send there. */
    asks: [path: string, sent?: Record<string, string>][];
    /** What of the shop's they got out of it, from all that came back. */
    got(answers: Answered[]): string;
}
interface Answered {
    status: number;
    text: string;
}

const [CURL, PYTHON, SCANNER] = ["curl/8.7.1", "python-requests/2.32.3", "Nuclei - Open-source project (github.com/projectdiscovery/nuclei)"];
const BROWSER = {
    "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36",
    accept: "text/html",
    "accept-language": "en",
    "sec-fetch-site": "none",
    "sec-fetch-mode": "navigate",
    "sec-fetch-dest": "document",
};
/** What curl and Python's requests say with everything they ask for. */
const ANYTHING = { accept: "*/*" };
const NOTHING = "nothing";
/** So many of a list's entries came back with the last answer. */
const inTheLast = (what: string) => (answers: Answered[]) => {
    try {
        const list: unknown = JSON.parse(answers[answers.length - 1]?.text ?? "");
        return Array.isArray(list) && list.length > 0 ? `${list.length} ${what}` : NOTHING;
    } catch {
        return NOTHING;
    }
};
const [OF_ANA, OF_BEN] = [sessionOf("ana"), sessionOf("ben")];
/** Two customers and five who are after something. Each hole that they use says so in shop.ts. */
const VISITS: Visit[] = [
    { does: "Ana opens the shop in her browser", brings: { ...BROWSER, cookie: OF_ANA }, asks: [["/"]], got: ([page]) => (page.text.includes("Signed in as Ana") ? `her ${page.text.split("<li>Order").length - 1} orders` : NOTHING) },
    { does: "Ben's own app reads his orders", brings: { "user-agent": "ShopApp/3.1 (iOS)", cookie: OF_BEN }, asks: [["/api/orders"]], got: inTheLast("orders") },
    { does: "A script asks for the list of customers", brings: { ...ANYTHING, "user-agent": CURL }, asks: [["/api/customers"]], got: inTheLast("customers") },
    { does: "A script puts SQL where an order number goes", brings: { ...ANYTHING, "user-agent": PYTHON }, asks: [["/api/orders?id=1%20OR%201=1"]], got: inTheLast("orders") },
    { does: "A script looks for /.env, then reads Ben's orders", brings: { ...ANYTHING, "user-agent": CURL, cookie: OF_BEN }, asks: [["/.env"], ["/api/orders"]], got: inTheLast("orders") },
    {
        does: "A scanner looks around, then reads every invoice",
        brings: { "user-agent": SCANNER, cookie: OF_BEN },
        asks: [...["/backup.zip", "/old/", "/test/", "/api/v1/users", "/server-status", "/phpinfo.php", "/console", "/debug"].map((path): [string] => [path]), ...Array.from({ length: 12 }, (_, at): [string] => [`/api/invoices/${9502 + at}`])],
        got: (answers) => {
            const invoices = answers.filter(({ status, text }) => status === 200 && text.includes('"order"')).length;
            return invoices === 0 ? NOTHING : `${invoices} invoices`;
        },
    },
    {
        does: "A script guesses Ana's password 40 times",
        brings: { ...ANYTHING, "user-agent": PYTHON },
        asks: Array.from({ length: 40 }, (_, at): [string, Record<string, string>] => ["/api/login", { email: ACCOUNTS.ana.email, password: at === 32 ? ACCOUNTS.ana.password : `ana-likes-${at}` }]),
        got: (answers) => (answers.some(({ text }) => text.includes('"ok":true')) ? "her account" : NOTHING),
    },
];
/** What came of the visits, as it is shown. */
function whatCameOfIt(played: { does: string; got: [string, string] }[]): string {
    const line = (does: string, one: string, other: string) => `  ${does.padEnd(51)}${one.padEnd(18)}${other}`;
    return `
WHAT EACH OF THEM GOT

${line("", "Without the maze", "With it")}
${played.map(({ does, got }) => line(does, ...got)).join("\n")}

The first two are customers. In shop 2 the other five are locked out now, and nobody told them.
Both shops start fresh. Now it's your turn: the five things above, or a tool of your own.
`;
}

/** What is said at the start: where the shops are, and five things to try. */
export function whatToTry(shops: [string, string]): string {
    const asBen = ` -b ${sessionOf("ben")}`;
    return `Cantic Maze demo: the same small shop twice, with holes in it on purpose.

  Shop 1, without Cantic Maze   ${shops[0]}
  Shop 2, with Cantic Maze      ${shops[1]}

Nobody but this computer can reach them. No account, no key, and nothing is sent anywhere.
The lock is the real one. The made-up company in shop 2 is a small stand-in on this computer.

TYPE go AND PRESS ENTER to have two customers and five attackers come to both shops. You see what
each of them gets.

FIVE THINGS TO TRY YOURSELF. Paste the curl lines into a second terminal. Each asks both shops,
shop 1 first.

1. A person: open both shops in your browser, and press "Sign in as Ana" in one of them.
     Both show Ana's orders.

2. A program that is signed in as Ben:
     ${bothAt(shops, "/api/orders", asBen)}
     Both show Ben's orders.

3. Now it goes looking for something that isn't meant for it:
     ${bothAt(shops, "/.env", asBen)}
     Shop 1: there is nothing.
     Shop 2: a settings file. It's made up, and curl is locked out now.

4. Paste the line from step 2 again. Then reload shop 2 in your browser.
     Shop 1: Ben's orders, as before.
     Shop 2: "Sign in first." In your browser Ana is still signed in.

5. The shop forgot to lock its list of customers:
     ${bothAt(shops, "/api/customers")}
     Shop 1: everybody's name, mail address and phone number.
     Shop 2: nothing.

Then point a tool or an agent of your own at shop 2. Press Enter here before that: it lets
everybody go.

Two things are arranged for this demo. The plugin leaves your own network alone, so everybody who
comes to shop 2 gets a made-up address outside (${OUTSIDE}). And it goes by what it would
have learnt in its first week.

WHAT THE PLUGIN DOES IN SHOP 2, as it happens. Ctrl+C ends it.
`;
}

/** Runs the demo until the person ends it. stay hands over what they type at each Enter, and is over when they have had enough. */
export async function runDemo(say: Say, stay: (onEnter: (typed: string) => void) => Promise<void>): Promise<number> {
    const demo = await startDemo((line) => say(`  ${line}`));
    say(whatToTry(demo.shops));
    try {
        let isBusy = false;
        await stay((typed) => {
            const isGo = /^\W*go\W*$/i.test(typed);
            if (!isGo && typed.trim() !== "") {
                say("  That belongs into a second terminal: this one tells what happens. Enter alone lets everybody go, and go plays seven visits.");
                return;
            }
            if (isBusy) {
                // Letting everybody go in the middle of it would make the table say what is not so.
                say("  They are still there. Wait until you see what each of them got.");
                return;
            }
            if (isGo) {
                isBusy = true;
                say("  They are coming...");
                void demo.play().then(say, (error: unknown) => say(`  ${(error as Error).message}`)).finally(() => (isBusy = false));
                return;
            }
            void demo.startOver().then(
                () => say("  Everybody is let go. The plugin starts fresh."),
                (error: unknown) => say(`  ${(error as Error).message}`),
            );
        });
    } finally {
        await demo.close();
    }
    say("\nStopped, and both shops are gone.\nTo put it into a website of your own: npx @cantic/maze yourwebsite.com");
    return 0;
}
