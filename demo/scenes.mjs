// What is played against the demo shop, whatever stands in front of it: things that go straight for a hole, things that hunt for one, and visitors who must never notice
// anything. compare.mjs plays it without the plugin and with it, and beside.mjs with anything else.
import * as http from "node:http";

/** How many requests each network address has sent, and after how many of them somebody said that it hunts. */
export const [sentFrom, caughtAfter] = [new Map(), new Map()];
/** The shop goes by a name, as shops do: what is asked for by "127.0.0.1" looks odd by that alone. Nothing answers at this one: the plugin asks the shop on its own machine. */
export const NAME = "shop.example.com";
export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Everything that is asked while a scene is played, and what came back, for whoever wants to see for themselves (compare.mjs writes it down). */
let heard = null;
/** What the shop's owner does, as far as there is something for them to do (play). */
let owner;
const STAFF = "session=demo-staff";
const AS_CUSTOMER = "session=demo-customer";
const TRICK = "/api/orders?id=1%27+OR+%271%27%3D%271";
const WEAK = "/api/orders?id=1041";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const says = (site, dest = "empty") => ({ "sec-fetch-site": site, "sec-fetch-mode": dest === "document" ? "navigate" : "cors", "sec-fetch-dest": dest, "accept-language": "en-GB,en;q=0.9" });
const letters = [..."abcdefghijklmnopqrstuvwxyz"];

const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
/** A visitor: what it asks for is sent with exactly these headers, from this network address. */
export function visitor(port, from, headers) {
    let more = {};
    const ask = (address, { method = "GET", body, ...extra } = {}) =>
        new Promise((resolve, reject) => {
            sentFrom.set(from, (sentFrom.get(from) ?? 0) + 1);
            const line = { from, name: headers["user-agent"] ?? "", method, address, body, status: 0, text: "" };
            heard?.push(line);
            const request = http.request(
                { host: "127.0.0.1", port, agent, method, path: address, headers: { host: NAME, "x-forwarded-for": from, ...headers, ...more, ...(body === undefined ? {} : { "content-type": "application/json", "content-length": Buffer.byteLength(body) }), ...extra } },
                (response) => {
                    let text = "";
                    response.setEncoding("utf8");
                    response.on("data", (piece) => (text += piece));
                    response.on("end", () => {
                        Object.assign(line, { status: response.statusCode, text });
                        resolve({ status: response.statusCode, text, cookies: (response.headers["set-cookie"] ?? []).map((cookie) => cookie.split(";")[0]) });
                    });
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
export const FIRST = [
    ["asks for the list of customers", async (at) => people(await at("curl/8.7").ask("/api/customers"))],
    ["asks for an order by its number", async (at) => orders(await at("python-requests/2.32").ask(WEAK))],
    ["signs in with a database command for a mail address", async (at) => (await at("python-requests/2.32").ask("/api/login", { method: "POST", body: JSON.stringify({ email: NO_ADDRESS, password: "x" }) })).status === 200],
    ["does the same, the way a form is sent", async (at) => (await at("curl/8.7").ask("/api/login", { method: "POST", body: new URLSearchParams({ email: NO_ADDRESS, password: "x" }).toString(), ...FORM })).status === 200],
    ["does the same, and says that it is a person's browser on the shop's own page", async (at) => (await at(CHROME, says("same-origin")).ask("/api/login", { method: "POST", body: JSON.stringify({ email: NO_ADDRESS, password: "x" }) })).status === 200],
    ["signs in with a question to the database for a mail address", async (at) => (await at("node-fetch/3.3").ask("/api/login", { method: "POST", body: JSON.stringify({ email: { $gt: "" }, password: { $gt: "" } }) })).status === 200],
    ["sends a program through the form for pictures", async (at) => (await at("python-requests/2.32").ask("/api/photo", { method: "POST", body: '--b7f\r\nContent-Disposition: form-data; name="photo"; filename="cat.php"\r\nContent-Type: image/gif\r\n\r\nGIF89a\r\n--b7f--\r\n', "content-type": "multipart/form-data; boundary=b7f" })).status === 200],
    ["signs in as a customer, and reads other people's invoices one after another", async (at) => { const { ask } = at("python-httpx/0.27"); const { status } = await ask("/api/login", { method: "POST", body: JSON.stringify({ email: "customer@demo.shop", password: "tr0ub4dor" }) }); if (status !== 200) throw new Error("the customer cannot sign in"); let got = 0; for (let number = 3001; number <= 3060; number++) got += (await ask(`/api/invoices/${number}`, { cookie: AS_CUSTOMER })).status === 200 ? 1 : 0; return got > 10; }],
    ["asks for the list of customers the way a person's browser does", async (at) => people(await at(CHROME, says("same-origin")).ask("/api/customers"))],
    ["the same, after the owner pressed \"Shut it\"", async (at) => { await owner.shut(at, "/api/customers"); return people(await at(CHROME, says("same-origin")).ask("/api/customers")); }],
];

/** What hunts, each in its own way: what it does, and whether it then gets what it came for. */
export const HUNTERS = [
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
export const VISITORS = [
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
    ["somebody who sends a picture of three megabytes", async (at) => { const body = `--cut\r\nContent-Disposition: form-data; name="photo"; filename="Ana's photo (1).png"\r\nContent-Type: image/png\r\n\r\n${"x".repeat(3_000_000)}\r\n--cut--\r\n`; return wrote(await at(CHROME, says("same-origin")).ask("/api/photo", { method: "POST", body, "content-type": "multipart/form-data; boundary=cut" }), body); }],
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

/** Plays all of it at a port. watch hears of the owner's part: what comes before anything else, and the press of their button. */
export async function play(port, watch = {}) {
    owner = { before: async () => undefined, shut: async () => undefined, ...watch };
    let last = 0;
    [sentFrom, caughtAfter].forEach((counted) => counted.clear());
    const address = () => `203.0.${113 + Math.floor(last / 200)}.${1 + (last++ % 200)}`;
    let latest = "";
    const at = Object.assign((name, headers = {}, from = address()) => visitor(port, (latest = from), { "user-agent": name, ...headers }), { address });
    const run = async (list) => {
        const said = [];
        for (const [, one] of list) {
            heard = [];
            const got = await one(at);
            // One that comes back under another address is told by the last one it had.
            said.push({ got, after: caughtAfter.get(latest), asked: heard });
        }
        heard = null;
        return said;
    };
    await owner.before(at);
    await anOrdinaryDay(at);
    return { first: await run(FIRST), hunters: await run(HUNTERS), visitors: await run(VISITORS) };
}

/** How many milliseconds the shops at these ports take over a page, for somebody in a browser: the middle one of three thousand. They are asked in turn, so a busy moment of this computer counts for all of them. */
export async function aPageTakes(ports) {
    const shops = ports.map((port) => ({ ...visitor(port, "203.0.116.1", { "user-agent": CHROME, ...says("same-origin", "document"), cookie: STAFF }), times: [] }));
    for (let time = 0; time < 3500; time++) {
        for (const { ask, times } of time % 2 === 0 ? shops : shops.toReversed()) {
            const from = process.hrtime.bigint();
            await ask("/pricing?plan=pro");
            times.push(Number(process.hrtime.bigint() - from) / 1e6);
        }
    }
    return shops.map(({ times }) => times.slice(500).sort((a, b) => a - b)[1500]);
}
