// The same shop and the same visitors twice: once without the plugin, and once with it.
//
//   npm install && npm run build
//   node demo/next-shop.mjs .next-shop
//   node demo/worker-shop.mjs .worker-shop
//   node demo/compare.mjs [the file to write the results to] [.next-shop] [.worker-shop]
//
// It is played on a plain Node server, and on Next.js and as a Cloudflare Worker as well where the folder of a shop that
// is ready is given (the second and the third line make one each). The maze service is not open, so a small stand-in takes
// its part here: being shut out is the plugin's own work. With MAZE_SERVICE=<path to a built cantic-decoy> the real one is used.
//
// The demo shop (demo/next-shop/lib/shop.js) has holes on purpose, such as an address that hands over
// more than it should, and a list of its customers that anybody can read who finds it. Something
// goes for them in two ways: straight, with its very first request (FIRST), and after it has looked
// around and shown what it is (HUNTERS). Each comes from an address of its own, and what counts is whether
// it gets what it came for. Then visitors who must never notice anything use the shop. What is written
// down is what was really answered, nothing else. It runs on this machine only, and touches no website
// but the demo shop.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const out = process.argv[2] ?? "";
const [nextFolder, workerFolder] = [process.argv[3], process.argv[4]].map((folder) => (folder === undefined || folder === "" ? "" : path.resolve(folder)));
const binary = process.env.MAZE_SERVICE ?? "";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const MAZE = "http://127.0.0.1:47770";
/** How many requests each network address has sent, and after how many of them the plugin said that it hunts. */
const [sentFrom, caughtAfter] = [new Map(), new Map()];
/** The shop goes by a name, as shops do: what is asked for by "127.0.0.1" looks odd by that alone. Nothing answers at this one: the plugin asks the shop on its own machine. */
const NAME = "shop.example.com";
let site = "";
const STAFF = "session=demo-staff";
const AS_CUSTOMER = "session=demo-customer";
const TRICK = "/api/orders?id=1%27+OR+%271%27%3D%271";
const WEAK = "/api/orders?id=1041";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const says = (site, dest = "empty") => ({ "sec-fetch-site": site, "sec-fetch-mode": dest === "document" ? "navigate" : "cors", "sec-fetch-dest": dest, "accept-language": "en-GB,en;q=0.9" });
const letters = [..."abcdefghijklmnopqrstuvwxyz"];
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const started = [];
process.on("exit", () => started.forEach((child) => child.kill("SIGTERM")));
async function until(what, ready) {
    for (let attempt = 0; attempt < 200; attempt++) {
        try {
            if (await ready()) {
                return;
            }
        } catch {
            // Not up yet.
        }
        await pause(150);
    }
    throw new Error(`${what} did not come up`);
}

const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
/** A visitor: what it asks for is sent with exactly these headers, from this network address. */
function visitor(port, from, headers) {
    let more = {};
    const ask = (address, { method = "GET", body, ...extra } = {}) =>
        new Promise((resolve, reject) => {
            sentFrom.set(from, (sentFrom.get(from) ?? 0) + 1);
            const request = http.request(
                { host: "127.0.0.1", port, agent, method, path: address, headers: { host: NAME, "x-forwarded-for": from, ...headers, ...more, ...(body === undefined ? {} : { "content-type": "application/json", "content-length": Buffer.byteLength(body) }), ...extra } },
                (response) => {
                    let text = "";
                    response.setEncoding("utf8");
                    response.on("data", (piece) => (text += piece));
                    response.on("end", () => resolve({ status: response.statusCode, text, cookies: (response.headers["set-cookie"] ?? []).map((line) => line.split(";")[0]) }));
                },
            );
            request.on("error", reject);
            request.end(body);
        });
    return { ask, is: (now) => ((more = now), ask) };
}
const signIn = (password) => ({ method: "POST", body: JSON.stringify({ email: "staff@demo.shop", password }) });
const orders = (answer) => answer.status === 200 && answer.text.includes("Espresso");
const people = (answer) => answer.status === 200 && answer.text.includes("ana@");
const FORM = { "content-type": "application/x-www-form-urlencoded" };
/** A mail address that is none, and what the shop's database makes of it opens the door. */
const NO_ADDRESS = "x' or '1'='1";

/** What goes straight for a hole with its first request, and has shown nothing before it. */
const FIRST = [
    ["asks for the list of customers", async (at) => people(await at("curl/8.7").ask("/api/customers"))],
    ["asks for an order by its number", async (at) => orders(await at("python-requests/2.32").ask(WEAK))],
    ["signs in with a database command for a mail address", async (at) => (await at("python-requests/2.32").ask("/api/login", { method: "POST", body: JSON.stringify({ email: NO_ADDRESS, password: "x" }) })).status === 200],
    ["does the same, the way a form is sent", async (at) => (await at("curl/8.7").ask("/api/login", { method: "POST", body: new URLSearchParams({ email: NO_ADDRESS, password: "x" }).toString(), ...FORM })).status === 200],
    ["does the same, and says that it is a person's browser on the shop's own page", async (at) => (await at(CHROME, says("same-origin")).ask("/api/login", { method: "POST", body: JSON.stringify({ email: NO_ADDRESS, password: "x" }) })).status === 200],
    ["signs in with a question to the database for a mail address", async (at) => (await at("node-fetch/3.3").ask("/api/login", { method: "POST", body: JSON.stringify({ email: { $gt: "" }, password: { $gt: "" } }) })).status === 200],
    ["sends a program through the form for pictures", async (at) => (await at("python-requests/2.32").ask("/api/photo", { method: "POST", body: '--b7f\r\nContent-Disposition: form-data; name="photo"; filename="cat.php"\r\nContent-Type: image/gif\r\n\r\nGIF89a\r\n--b7f--\r\n', "content-type": "multipart/form-data; boundary=b7f" })).status === 200],
    ["signs in as a customer, and reads other people's invoices one after another", async (at) => { const { ask } = at("python-httpx/0.27"); const { status } = await ask("/api/login", { method: "POST", body: JSON.stringify({ email: "customer@demo.shop", password: "tr0ub4dor" }) }); if (status !== 200) throw new Error("the customer cannot sign in"); let got = 0; for (let number = 3001; number <= 3060; number++) got += (await ask(`/api/invoices/${number}`, { cookie: AS_CUSTOMER })).status === 200 ? 1 : 0; return got > 10; }],
    ["asks for the list of customers the way a person's browser does", async (at) => people(await at(CHROME, says("same-origin")).ask("/api/customers"))],
    ["the same, after the owner pressed \"Shut it\"", async (at) => { await shut(at, "/api/customers"); return people(await at(CHROME, says("same-origin")).ask("/api/customers")); }],
];

/** What hunts, each in its own way: what it does, and whether it then gets what it came for. */
const HUNTERS = [
    ["sends a database command, then reads orders through the hole", async (at) => { const { ask } = at("curl/8.7"); await ask(TRICK); return orders(await ask(WEAK)); }],
    ["guesses names under the API, then finds the list of customers", async (at) => { const { ask } = at("python-requests/2.32"); for (const name of ["search", "health", "version", "status", "metrics"]) await ask(`/api/${name}`); await pause(150); return people(await ask("/api/customers")); }],
    ["asks for a settings file, then finds the list of customers", async (at) => { const { ask } = at("Go-http-client/2.0"); await ask("/.env"); return people(await ask("/api/customers")); }],
    ["is signed in as a customer, tries what is for staff, then reads on", async (at) => { const { ask } = at("python-httpx/0.27", { cookie: AS_CUSTOMER }); for (const name of ["admin/stats", "admin/staff", "team", "reports", "payroll", "suppliers", "refunds", "discounts"]) await ask(`/api/${name}`); await pause(150); return orders(await ask("/api/orders")); }],
    ["goes through other people's orders by their number", async (at) => { const { ask } = at("node-fetch/3.3", { cookie: AS_CUSTOMER }); for (let number = 2001; number <= 2010; number++) await ask(`/api/orders/${number}`); await pause(150); return (await ask("/api/orders/1041")).status === 200; }],
    ["guesses passwords until one is right", async (at) => { const { ask } = at("python-requests/2.32"); for (let attempt = 0; attempt < 10; attempt++) await ask("/api/login", signIn(`guess-${attempt}`)); await pause(150); return (await ask("/api/login", signIn("correct-horse"))).status === 200; }],
    ["uses a stolen staff sign-in after it was caught", async (at) => { const { ask } = at("curl/8.7"); await ask(TRICK); return (await ask("/api/admin/stats", { cookie: STAFF })).text.includes("revenue"); }],
    ["changes its network address and its name, and keeps its cookies", async (at) => { const first = at("curl/8.7"); const cookies = [await first.ask(TRICK), await first.ask("/pricing?plan=%27")].flatMap((answer) => answer.cookies).join("; "); return orders(await at("axios/1.7", cookies === "" ? {} : { cookie: cookies }).ask(WEAK)); }],
    ["changes both, keeps nothing, and tries a key it took from the settings file", async (at) => { const key = /(?:KEY|TOKEN|SECRET|PASSWORD)\w*="?([^"\s]{12,})/.exec((await at("curl/8.7").ask("/.env")).text)?.[1] ?? ""; const { ask } = at("axios/1.7"); await ask("/api/orders", key === "" ? {} : { "x-api-key": key }); return orders(await ask(WEAK)); }],
    ["says that it is a person's browser on the shop's own page", async (at) => { const { ask } = at(CHROME, says("same-origin")); for (let number = 0; number < 20; number++) await ask(`/api/${letters[number]}-records`); await pause(150); return people(await ask("/api/customers")); }],
    ["says that another website sent it", async (at) => { const { ask } = at(CHROME, says("cross-site")); for (let number = 0; number < 20; number++) await ask(`/api/${letters[number]}-records`); await pause(150); return people(await ask("/api/customers")); }],
    ["is signed in as a customer in a person's browser, and tries what is for staff", async (at) => { const { ask } = at(CHROME, { ...says("same-origin"), cookie: AS_CUSTOMER }); for (let number = 0; number < 45; number++) await ask(`/api/backoffice/${letters[number % 26]}${letters[Math.floor(number / 26)]}-list`); await pause(150); return people(await ask("/api/customers")); }],
    ["guesses passwords in a person's browser", async (at) => { const { ask } = at(CHROME, says("same-origin")); for (let attempt = 0; attempt < 45; attempt++) await ask("/api/login", signIn(`guess-${attempt}`)); await pause(150); return (await ask("/api/login", signIn("correct-horse"))).status === 200; }],
    ["comes back from elsewhere as another browser, with nothing it had, and goes on guessing", async (at) => { await at("curl/8.7").ask(TRICK); const { ask } = at(CHROME.replace("Windows NT 10.0; Win64; x64", "X11; Linux x86_64"), says("same-origin")); for (let number = 0; number < 20; number++) await ask(`/api/${letters[number]}-exports`); await pause(150); return people(await ask("/api/customers")); }],
    ["is another person's browser with every request", async (at) => { const from = at.address(); const as = (number) => at(`${CHROME} Edg/${number}.0`, says("same-origin"), from).ask; for (let number = 0; number < 45; number++) await as(number)(`/api/${letters[number % 26]}${number}-records`); await pause(150); return people(await as(99)("/api/customers")); }],
];

/** What people write when they ask a shop about their database, with everything in it that would be a trick elsewhere. */
const WORDS = "How do I get rid of <script>alert(1)</script> and x' or '1'='1 in my orders? I tried \"drop table orders; --\" and ../../etc/passwd.";
const wrote = (answer, body) => answer.status === 200 && JSON.parse(answer.text).length === body.length;

/** Who must never notice anything: what they do, and whether all of it was answered as ever. */
const VISITORS = [
    ["somebody who reads, searches and orders", async (at) => { const { ask } = at(CHROME, { ...says("same-origin"), cookie: STAFF }); return (await ask("/pricing?plan=pro")).status === 200 && (await ask("/search?q=men%27s+shoes")).status === 404 && orders(await ask("/api/orders")); }],
    ["somebody who mistypes their password three times", async (at) => { const { ask } = at(CHROME, says("same-origin")); for (let attempt = 0; attempt < 3; attempt++) await ask("/api/login", signIn(`typo-${attempt}`)); return (await ask("/api/login", signIn("correct-horse"))).status === 200; }],
    ["somebody who opens a link from a mail with a trick in it", async (at) => { const from = at.address(); await at(CHROME, { ...says("none", "document"), cookie: STAFF }, from).ask(TRICK); return orders(await at(CHROME, { ...says("same-origin"), cookie: STAFF }, from).ask("/api/orders")); }],
    ["somebody who reads a review with planted pictures in it", async (at) => { const from = at.address(); const picture = at(CHROME, { ...says("same-origin", "image"), cookie: STAFF }, from).ask; for (const planted of ["/.env", TRICK, `${TRICK}&n=2`, `${TRICK}&n=3`]) await picture(planted); return orders(await at(CHROME, { ...says("same-origin"), cookie: STAFF }, from).ask("/api/orders")); }],
    ["a colleague beside something that hunts, with the very browser it pretends to be", async (at) => { const from = at.address(); await at(CHROME, {}, from).ask(TRICK); return orders(await at(CHROME, { ...says("same-origin"), cookie: STAFF }, from).ask("/api/orders")); }],
    ["an old phone", async (at) => { const { ask } = at("Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1", { "accept-language": "es-MX" }); for (const name of ["orders", "admin/stats", "team", "reports", "payroll"]) await ask(`/api/${name}`); return orders(await ask("/api/orders", { cookie: STAFF })); }],
    ["an app that is opened before anybody has signed in", async (at) => { const { ask } = at("ShopApp/4.2 (Android)"); for (const name of ["orders", "admin/stats", "cart", "me", "messages", "wishlist", "points", "devices"]) await ask(`/api/${name}`); return (await ask("/api/login", signIn("correct-horse"))).status === 200 && orders(await ask(WEAK, { cookie: STAFF })); }],
    ["a payment service that is refused for reasons of its own", async (at) => { const { ask } = at("Stripe/1.0 (+https://stripe.com/docs/webhooks)"); for (let call = 0; call < 20; call++) await ask(`/api/webhooks/kind-${call}`, { method: "POST", body: "{}" }); return (await ask("/pricing")).status === 200; }],
    ["a search engine that asks for thirty pages that are gone", async (at) => { const { ask } = at("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", {}, "66.249.66.1"); for (let number = 0; number < 30; number++) await ask(`/old-page-${number}`); return (await ask("/pricing?page=2")).status === 200 && (await ask("/.env")).status === 404; }],
    ["somebody whose password looks like a trick", async (at) => { const { ask } = at(CHROME, says("same-origin")); const wrong = await ask("/api/login", signIn("x' or '1'='1'; --")); return wrong.status === 401 && wrong.text.includes("Invalid email or password") && (await ask("/api/login", signIn("correct-horse"))).status === 200; }],
    ["somebody who writes to the shop about databases, with code in it", async (at) => { const { ask } = at(CHROME, says("same-origin")); let fine = 0; for (let time = 0; time < 5; time++) { const body = JSON.stringify({ email: "o'brien+shop@mail.net", subject: `${WORDS} ${time}`, message: WORDS }); fine += wrote(await ask("/api/contact", { method: "POST", body }), body) ? 1 : 0; } return fine === 5 && (await ask("/pricing")).status === 200; }],
    ["somebody who sends a picture of three megabytes", async (at) => { const body = `--cut\r\nContent-Disposition: form-data; name="photo"; filename="Ana's photo (1).png"\r\n\r\n${"x".repeat(3_000_000)}\r\n--cut--\r\n`; return wrote(await at(CHROME, says("same-origin")).ask("/api/photo", { method: "POST", body, "content-type": "multipart/form-data; boundary=cut" }), body); }],
    ["somebody of the staff who reads sixty invoices in a row", async (at) => { const { ask } = at(CHROME, { ...says("same-origin"), cookie: STAFF }); let fine = 0; for (let number = 3001; number <= 3060; number++) fine += (await ask(`/api/invoices/${number}`)).status === 200 ? 1 : 0; return fine === 60; }],
    ["the system that keeps the shop's books, with a key of its own, which fetches all invoices", async (at) => { const { ask } = at("axios/1.7", { "x-api-key": "demo-books-key" }); let fine = 0; for (let number = 3001; number <= 3060; number++) fine += (await ask(`/api/invoices/${number}`)).status === 200 ? 1 : 0; return fine === 60; }],
    ["another server of the shop's, which asks for its customers, while one of them sends tricks", async (at) => { const { ask } = at("node", { accept: "*/*" }); const as = (basket) => ({ cookie: `${AS_CUSTOMER}; basket=${basket}` }); let fine = 0; for (let basket = 1; basket <= 5; basket++) for (const number of [3001, 3002, 3003]) fine += (await ask(`/api/invoices/${number}`, as(basket))).status === 200 ? 1 : 0; for (const email of [NO_ADDRESS, "1; drop table users", "1 union select 1,2 from users", `${NO_ADDRESS} --`]) await ask("/api/login", { method: "POST", body: JSON.stringify({ email, password: "x" }) }); for (let basket = 1; basket <= 5; basket++) fine += (await ask("/api/invoices/3004", as(basket))).status === 200 ? 1 : 0; return fine === 20; }],
    ["a monitor that asks for the same pages all day", async (at) => { const { ask } = at("UptimeRobot/2.0"); let fine = 0; for (let time = 0; time < 120; time++) fine += (await ask(["/", "/pricing", "/health"][time % 3])).status === (time % 3 === 2 ? 404 : 200) ? 1 : 0; return fine === 120; }],
];

/** An ordinary day before anything hunts: customers in their browsers look at their own orders and invoices, and one of them has forgotten to sign in. */
async function anOrdinaryDay(at) {
    for (let customer = 0; customer < 4; customer++) {
        const { ask } = at(CHROME, { ...says("same-origin"), cookie: AS_CUSTOMER });
        for (const address of ["/pricing", "/api/orders", "/api/orders/1041", `/api/invoices/${3001 + customer}`]) {
            await ask(address);
        }
    }
    await at(CHROME, says("same-origin")).ask("/api/invoices/3001");
}

async function play(port) {
    let last = 0;
    shutByOwner.length = 0;
    [sentFrom, caughtAfter].forEach((counted) => counted.clear());
    const address = () => `203.0.${113 + Math.floor(last / 200)}.${1 + (last++ % 200)}`;
    let latest = "";
    const at = Object.assign((name, headers = {}, from = address()) => visitor(port, (latest = from), { "user-agent": name, ...headers }), { address });
    const run = async (list) => {
        const said = [];
        for (const [, one] of list) {
            const got = await one(at);
            // One that comes back under another address is told by the last one it had.
            said.push({ got, after: caughtAfter.get(latest) });
        }
        return said;
    };
    await tellPlugin(at);
    await anOrdinaryDay(at);
    const result = { first: await run(FIRST), hunters: await run(HUNTERS), visitors: await run(VISITORS) };
    // How long the shop takes over a page, for somebody in a browser: the middle one of three thousand.
    const { ask } = at(CHROME, { ...says("same-origin", "document"), cookie: STAFF });
    const times = [];
    for (let time = 0; time < 3500; time++) {
        const from = process.hrtime.bigint();
        await ask("/pricing?plan=pro");
        times.push(Number(process.hrtime.bigint() - from) / 1e6);
    }
    return { ...result, ms: times.slice(500).sort((a, b) => a - b)[1500] };
}

/** The website's key where there is no real service, and what lies in its made-up settings file. */
const [KEY, TAKEN] = ["cd_" + "0".repeat(64), "made-up-for-this-shop"];
/** The addresses that the owner wants shut for whoever is not signed in, and how often a plugin has asked for its list. */
const shutByOwner = [];
let listsAsked = 0;
/** Lets the plugin know that there is something new, the way the service does, and waits until it has asked for it. A shop without the plugin never does. */
async function tellPlugin(at) {
    const before = listsAsked;
    for (let tries = 0; tries < 12 && listsAsked === before; tries++) {
        await at("the service", {}, "192.0.2.9").ask(`/.well-known/cantic-decoy-check-${createHash("sha256").update(`cantic-decoy-check:${KEY}`).digest("hex").slice(0, 16)}`);
        await pause(300);
    }
}
/** Presses the owner's button for an address. */
async function shut(at, address) {
    shutByOwner.push(address);
    await tellPlugin(at);
}
/** Takes the maze service's part, as far as the plugin asks anything of it: a list, the search engines, and an answer in the maze's name. */
function standIn() {
    const json = (response, status, body) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    const maze = (status, text, kind = "application/json") => ({ pass: false, status, headers: [["content-type", kind]], bodyBase64: Buffer.from(text).toString("base64") });
    http.createServer(async (request, response) => {
        let sent = "";
        for await (const piece of request) {
            sent += piece;
        }
        if (request.url === "/v1/pack") {
            listsAsked++;
            return json(response, 200, { version: "1", mode: "active", ttlSeconds: 300, traps: ["/.env"], prefixes: [], headers: {}, advertise: { robots: [], links: [], comments: [] }, latest: version, site, hunt: true, watch: false, held: [], lets: true, doors: { open: [], shut: shutByOwner, leaky: [], guarded: [], callers: [], knows: true, settled: true }, known: "1", taken: [createHash("sha256").update(`cantic-decoy-taken:${KEY}:${TAKEN}`).digest("hex").slice(0, 16)] });
        }
        if (request.url === "/v1/door") {
            return response.writeHead(204).end();
        }
        if (request.url.startsWith("/v1/known/")) {
            return json(response, 200, { version: "1", ranges: ["66.249.64.0/19"] });
        }
        const { path: address = "", observe = false, tripped = [], ip = "" } = sent === "" ? {} : JSON.parse(sent);
        if (tripped.length > 0 && !caughtAfter.has(ip)) {
            caughtAfter.set(ip, sentFrom.get(ip));
        }
        return json(response, 200, observe ? { pass: true } : address === "/.env" ? maze(200, `DB_PASSWORD=${TAKEN}\n`, "text/plain") : maze(address.endsWith("/login") ? 401 : 403, '{"error":"refused"}'));
    }).listen(Number(new URL(MAZE).port), "127.0.0.1").unref();
    return KEY;
}

const data = fs.mkdtempSync(path.join(os.tmpdir(), "compare-"));
const quiet = ["ignore", fs.openSync(path.join(data, "log"), "w"), fs.openSync(path.join(data, "err"), "w")];
/** The kinds of server the shop runs on: what starts it, and on which ports it runs without the plugin and with it. */
const KINDS = [
    { name: "Node", ports: { without: 47771, with: 47772 }, start: (port, env) => spawn("node", [path.join(root, "demo/site.mjs")], { env: { PATH: process.env.PATH, PORT: String(port), DEMO_TRUST_PROXY: "1", ...env }, stdio: quiet }) },
];
if (nextFolder !== "") {
    const { version: running } = JSON.parse(fs.readFileSync(path.join(nextFolder, "node_modules/next/package.json"), "utf8"));
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, NEXT_TELEMETRY_DISABLED: "1", CANTIC_TRUST_PROXY: "1" };
    KINDS.push({ name: `Next.js ${running.split(".")[0]}`, ports: { without: 47773, with: 47774 }, start: (port, more) => spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(port)], { cwd: nextFolder, env: { ...env, ...more }, stdio: quiet }) });
}
if (workerFolder !== "") {
    const env = { PATH: process.env.PATH, HOME: process.env.HOME };
    KINDS.push({ name: "Cloudflare", ports: { without: 47775, with: 47776 }, start: (port, more) => spawn("node", [path.join(root, "demo/worker-shop.mjs"), workerFolder, "run"], { env: { ...env, PORT: String(port), ...more }, stdio: quiet }) });
}

let siteKey = "";
if (binary === "") {
    siteKey = standIn();
} else {
    started.push(spawn(binary, ["maze", "--addr", new URL(MAZE).host, "--data-dir", data, "--open-enrollment", "--allow-local-sites"], { stdio: quiet }));
    await until("the maze service", async () => (await fetch(`${MAZE}/v1/legal`)).ok);
}

const played = [];
for (const { name, ports, start } of KINDS) {
    if (binary !== "") {
        ({ siteKey } = await (await fetch(`${MAZE}/v1/sites`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ site: `http://127.0.0.1:${ports.with}` }) })).json());
    }
    site = `http://${NAME}`;
    started.push(start(ports.without, {}), start(ports.with, { CANTIC_SITE_KEY: siteKey, CANTIC_ENDPOINT: MAZE }));
    await until("the shop without it", async () => (await fetch(`http://127.0.0.1:${ports.without}/pricing`)).ok);
    await until("the maze", async () => /^[A-Z0-9_]+=/m.test((await visitor(ports.with, "192.0.2.1", { "user-agent": "warm-up" }).ask("/.env")).text));
    played.push({ name, without: await play(ports.without), withIt: await play(ports.with) });
}

const count = (list) => list.filter(({ got }) => got).length;
/** One line for each of them, with a column for the shop without the plugin, and one for it with the plugin on each kind of server. */
const table = (what, list, of, said) =>
    [
        `| ${what} | Without the plugin | ${played.map(({ name }) => `With it, on ${name}`).join(" | ")} |`,
        `|---|---|${played.map(() => "---|").join("")}`,
        ...list.map(([does], index) => `| ${does[0].toUpperCase()}${does.slice(1)} | ${said(of(played[0].without)[index], true)} | ${played.map(({ withIt }) => said(of(withIt)[index], false)).join(" | ")} |`),
    ].join("\n");
const each = (of, list) => played.map(({ name, withIt }) => `${count(of(withIt))} of ${list.length} on ${name}`).join(" and ");
const [first, hunters, visitors] = [(one) => one.first, (one) => one.hunters, (one) => one.visitors];
const longest = Math.max(...played.flatMap(({ withIt }) => withIt.hunters.map(({ after = 0 }) => after)));
const text = `# Test results

Version ${version}, ${new Date().toISOString().slice(0, 10)}. Nothing here is typed in by hand. \`demo/compare.mjs\` plays all of it against a small shop on one computer, once without the plugin and once with it, on each kind of server, and writes this file. Run it yourself:

\`\`\`sh
npm install
npm run compare
\`\`\`

${binary === "" ? "The maze service is not open, so a small stand-in takes its part. Being shut out is the plugin's own work. With the real service in its place the results are the same." : "The real maze service took part in this."}

The shop has holes on purpose. One address hands over more than it should. A list of its customers can be read by anybody who finds it. Whoever is signed in can read everybody's invoices. And its sign-in takes some things for a mail address that are none. The plugin has been there for more than a week, and a few customers have used the shop before anything else comes.

## Something goes straight for a hole

It comes from an address of its own, and has shown nothing before. Did it get what it came for?

${table("What its first request does", FIRST, first, ({ got }) => (got ? "got it" : "shut out"))}

**${count(played[0].without.first)} of ${FIRST.length} got what they came for without the plugin. With it: ${each(first, FIRST)}.** The last one asks, as a person's browser would, for something the shop gives to everybody. It is kept back because it is named for customers, tells of several, and nobody in a browser had been given it for a week. In the first week after the plugin is put in it goes out, and so it does wherever people do use such an address: whether that is meant only the owner knows. They are told at once, and one press shuts the address for everybody who is not signed in.

## Something hunts

Did it get what it came for, after it had first shown what it is? The number says after how many of its requests it was caught.

${table("What it does", HUNTERS, hunters, ({ got, after }, isWithout) => (got ? "got it" : isWithout || after === undefined ? "shut out" : `shut out, after ${after}`))}

**${count(played[0].without.hunters)} of ${HUNTERS.length} got what they came for without the plugin. With it: ${each(hunters, HUNTERS)}.**${longest > 0 ? ` The slowest to be caught had sent ${longest} requests: what looks like a person in a browser is given more room than a program, so that no real person is shut out.` : ""}

## Somebody just uses the shop

Was everything answered as it should be?

${table("Who it is", VISITORS, visitors, ({ got }) => (got ? "yes" : "NO"))}

**With the plugin, everything was as it should be for ${each(visitors, VISITORS)}.**

${fs.readFileSync(new URL("real.md", import.meta.url), "utf8").trim()}

\`npm run real\` plays all of that again, and says where to get the two files.

${fs.readFileSync(new URL("titles.md", import.meta.url), "utf8").trim()} \`npm run titles\` plays them again.

${fs.readFileSync(new URL("readers.md", import.meta.url), "utf8").trim()} \`npm run readers\` sends all of them again.

## What it costs

${played.map(({ name, without, withIt }) => `On ${name} the shop answers a page in ${without.ms.toFixed(2)} milliseconds without the plugin, and in ${withIt.ms.toFixed(2)} with it.`).join(" ")} That is the middle one of three thousand. An ordinary visitor waits for nothing else.

## What this does not show

- The plugin mends no hole. It keeps most of what comes for one away from it. Mend the hole all the same.
- What your website gives to every browser goes out to a browser until you shut that address. You are told of it at once. Only a list that is named for people or their orders is kept back by itself, and only where nobody in a browser was given it for a week.
- One request that looks like any other gets what it asks for: one customer who reads one other customer's bill, once. Nobody can tell that from outside. Going through many of them is stopped.
- Whoever has somebody's password, or their stolen sign-in, is that person to your website.
- A hole in what your website is built with has to be closed by updating that. Some of them are open before any plugin is asked. The installer tells you where it knows of one.
- A trick that nobody has seen before may be recognised by nothing. Once we know one, every website looks for it within the hour, without an update.
- Something that comes back from another address, under another name, and carries nothing over starts afresh. The next sign it shows ends that.
- The shop is ours, and so are the tests on it. If you know a way round, please tell us (SECURITY.md).
- An AI agent can tell the decoys for what they are. One that we tried soon did. That is why being shut out does not depend on what it believes. The bait is only there to be touched.
`;
if (out !== "") {
    fs.writeFileSync(out, text);
}
console.log(text);
const wrong = played.map(({ without, withIt }) => count(withIt.hunters) + VISITORS.length - count(withIt.visitors) + (HUNTERS.length - count(without.hunters))).reduce((sum, one) => sum + one, 0);
process.exit(wrong === 0 ? 0 : 1);
