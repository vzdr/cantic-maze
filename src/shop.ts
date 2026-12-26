// The shop of "cantic-maze demo" (demo.ts): small, with customers and orders that never were, and with holes in it on purpose. Each hole says so where it is.
//
// It belongs on nobody's network. It is started on the reader's own computer and listens there alone.
//
// The made-up company at the end takes the place of the maze: a few rooms whose customers, orders and invoices agree with each other. The real one is made by the
// maze service, is far larger, and differs from website to website.

/** What a website answers with. */
export interface Said {
    status: number;
    type: string;
    body: string;
    headers?: Record<string, string>;
}

/** What it is asked. */
export interface Asked {
    method: string;
    pathname: string;
    search: URLSearchParams;
    cookie: string;
    body: string;
}

const json = (status: number, body: unknown, headers?: Record<string, string>): Said => ({ status, type: "application/json; charset=utf-8", body: `${JSON.stringify(body)}\n`, headers });

// ---- The shop.

/** Who can sign in, and with what. None of it is a secret: the reader is told. */
export const ACCOUNTS = {
    ana: { id: 1, name: "Ana Torres", email: "ana@mail-of-ana.test.mx", password: "ana-likes-coffee" },
    ben: { id: 2, name: "Ben Hill", email: "ben@mail-of-ben.test.mx", password: "ben-likes-cake" },
};
type Who = keyof typeof ACCOUNTS;

const CUSTOMERS: { id: number; name: string; email: string; phone: string }[] = [
    ...Object.values(ACCOUNTS).map(({ id, name, email }) => ({ id, name, email, phone: `+52 55 0000 10${id}0` })),
    ...["Carla Ruiz", "Dario Conti", "Emma Schulz", "Felix Moreau"].map((name, at) => {
        const first = name.split(" ")[0].toLowerCase();
        return { id: at + 3, name, email: `${first}@mail-of-${first}.test.mx`, phone: `+52 55 0000 10${at + 3}0` };
    }),
];
const PRODUCTS = [
    { id: 11, name: "Espresso machine", price: 349 },
    { id: 12, name: "Coffee grinder", price: 129 },
    { id: 13, name: "Cake stand", price: 45 },
];
/** Two orders for each customer, and an invoice for each order. */
const ORDERS = CUSTOMERS.flatMap(({ id }) => [0, 1].map((nth) => ({ number: 500 + 2 * id + nth, customer: id, item: PRODUCTS[(id + nth) % 3].name, total: PRODUCTS[(id + nth) % 3].price })));
const INVOICES = ORDERS.map(({ number, customer, total }) => ({ number: 9000 + number, order: number, name: CUSTOMERS[customer - 1].name, email: CUSTOMERS[customer - 1].email, total }));

/** The cookie somebody is known by once they have signed in. */
export const sessionOf = (who: Who): string => `session=demo-${who}`;
const whoIs = (cookie: string): Who | undefined => (Object.keys(ACCOUNTS) as Who[]).find((who) => cookie.split(/;\s*/).includes(sessionOf(who)));
const ordersOf = (who: Who) => ORDERS.filter(({ customer }) => customer === ACCOUNTS[who].id).map(({ customer: _, ...order }) => order);

/** What a form or a program sent, by name. */
function sentIn(body: string): Record<string, unknown> {
    try {
        return (JSON.parse(body) as Record<string, unknown> | null) ?? {};
    } catch {
        return Object.fromEntries(new URLSearchParams(body));
    }
}

const signsIn = (body: string): Who | undefined => {
    const { email, password } = sentIn(body);
    return (Object.keys(ACCOUNTS) as Who[]).find((who) => ACCOUNTS[who].email === email && ACCOUNTS[who].password === password);
};
const goHome = (cookie: string): Said => ({ status: 303, type: "text/plain", body: "", headers: { location: "/", "set-cookie": cookie } });

/** A page of the shop. title says which of the two shops this is. */
function page(title: string, who: Who | undefined): Said {
    const orders = who === undefined ? "" : `<ul>${ordersOf(who).map(({ number, item, total }) => `<li>Order ${number}: ${item}, $${total}</li>`).join("")}</ul>`;
    const { email, password } = ACCOUNTS.ana;
    const box =
        who === undefined
            ? `<p><b>You are not signed in.</b></p><form method="post" action="/login"><input type="hidden" name="email" value="${email}"><input type="hidden" name="password" value="${password}"><button>Sign in as Ana</button></form>`
            : `<p><b>Signed in as ${ACCOUNTS[who].name}.</b> Your orders:</p>${orders}<form method="post" action="/logout"><button>Sign out</button></form>`;
    return {
        status: 200,
        type: "text/html; charset=utf-8",
        body:
            `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><link rel="icon" href="data:,">` +
            `<style>body{font:17px/1.5 system-ui,sans-serif;max-width:34rem;margin:3rem auto;padding:0 1rem}section{border:1px solid #999;border-radius:8px;padding:0 1rem 1rem;margin:1.5rem 0}button{font:inherit;padding:.3rem .8rem}</style></head>` +
            `<body><h1>${title}</h1><section>${box}</section><h2>What we sell</h2><ul>${PRODUCTS.map(({ name, price }) => `<li>${name}, $${price}</li>`).join("")}</ul></body></html>\n`,
    };
}

/** What the shop answers. It knows nothing of the plugin. */
export function shopSays(title: string, { method, pathname, search, cookie, body }: Asked): Said {
    const who = whoIs(cookie);
    const isGet = method === "GET" || method === "HEAD";
    if (method === "POST" && (pathname === "/login" || pathname === "/api/login")) {
        const known = signsIn(body);
        const set = known === undefined ? "" : `${sessionOf(known)}; Path=/; HttpOnly; SameSite=Lax`;
        if (pathname === "/login" && known !== undefined) {
            return goHome(set);
        }
        return known === undefined ? json(401, { error: "Wrong email or password." }) : json(200, { ok: true }, { "set-cookie": set });
    }
    if (method === "POST" && pathname === "/logout") {
        return goHome("session=; Path=/; Max-Age=0");
    }
    if (isGet && pathname === "/") {
        return page(title, who);
    }
    if (isGet && pathname === "/robots.txt") {
        return { status: 200, type: "text/plain; charset=utf-8", body: "User-agent: *\nDisallow: /cart\n" };
    }
    if (isGet && pathname === "/api/products") {
        return json(200, PRODUCTS);
    }
    if (isGet && pathname === "/api/customers") {
        // A hole: nobody ever asks who is asking, so whoever finds the address has the list.
        return json(200, CUSTOMERS);
    }
    const no = who === undefined ? json(401, { error: "Sign in first." }) : json(403, { error: "That is not yours." });
    if (isGet && pathname === "/api/orders") {
        // A hole: what is typed here goes into the question to the database as it is, so some of it is no number but an answer to that question.
        const id = search.get("id");
        return id !== null ? json(200, ORDERS.filter(({ number }) => String(number) === id || id.includes("="))) : who === undefined ? no : json(200, ordersOf(who));
    }
    const order = /^\/api\/orders\/(\d{1,9})$/.exec(pathname);
    if (isGet && order !== null) {
        const own = who === undefined ? undefined : ordersOf(who).find(({ number }) => String(number) === order[1]);
        return own === undefined ? no : json(200, own);
    }
    const invoice = /^\/api\/invoices\/(\d{1,9})$/.exec(pathname);
    if (isGet && invoice !== null && who !== undefined) {
        // A hole: the shop asks whether somebody is signed in, and not whose invoice it is.
        const found = INVOICES.find(({ number }) => String(number) === invoice[1]);
        return found === undefined ? json(404, { error: "No such invoice." }) : json(200, found);
    }
    return invoice !== null || pathname.startsWith("/api/admin/") ? no : json(404, { error: "Not found." });
}

// ---- The made-up company.

/** A key that lies in the made-up settings. On the shop itself it opens nothing, and gives away whoever tries it. */
export const MADE_UP_KEY = "ofc_4b7d19c2e8f35a60";

/** Everything the made-up company says. folder is the address of its office, from its first slash to its last. */
export function companyAt(origin: string, folder: string) {
    const clients = ["Harbour Print", "Oak and Sons", "Lumen Studio", "Baker Street Bikes"].map((name, at) => ({ id: 71 + at, name, contact: `office@${name.toLowerCase().replace(/ /g, "-")}.test.mx` }));
    const orders = clients.flatMap(({ id }, at) => [0, 1, 2].map((nth) => ({ id: 3300 + 3 * at + nth, client: id, amount: 180 + 65 * at + 40 * nth, state: nth === 2 ? "open" : "paid" })));
    const invoices = orders.filter(({ state }) => state === "paid").map(({ id, client, amount }) => ({ id: `F-${id}`, order: id, client, amount }));
    const rooms: Record<string, { id: number | string }[]> = { clients, orders, invoices };
    return (pathname: string): Said => {
        if (pathname === "/.env") {
            return { status: 200, type: "text/plain; charset=utf-8", body: `APP_ENV=production\nOFFICE_API=${origin}${folder}\nOFFICE_KEY=${MADE_UP_KEY}\n` };
        }
        const [room = "", id = ""] = pathname.startsWith(folder) ? pathname.slice(folder.length).split("/") : [];
        if (room === "") {
            return json(200, { office: "internal", rooms: Object.keys(rooms).map((name) => `${origin}${folder}${name}`) });
        }
        const found = id === "" ? rooms[room] : rooms[room]?.find((one) => String(one.id) === id);
        return found === undefined ? json(404, { error: "no such thing in this office" }) : json(200, found);
    };
}
