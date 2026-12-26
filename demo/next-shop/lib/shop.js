// The demo shop's own rules, shared by its Node and its Next.js form: who is signed in, what each
// may have, and a note of everything that reached the shop itself.
//
// It has what a real shop has. Pages anyone may read. Orders a customer may read, their own and
// nobody else's. Addresses for staff. A sign-in. And weak spots, left in on purpose, so that there
// is something to protect: each says so where it is.

/** How the session of each begins. What the shop hands out has a part behind it that is another one every time. */
export const STAFF = "session=demo-staff";
export const CUSTOMER = "session=demo-customer";
/** The key of the system that keeps the shop's books. */
const BOOKS = "demo-books-key";

const ORDERS = [
    { id: 1041, item: "Espresso machine", total: 349 },
    { id: 1042, item: "Grinder", total: 129 },
];
/** What each customer was billed. */
const INVOICES = Array.from({ length: 60 }, (_, at) => ({ number: 3001 + at, name: `Customer ${at + 1}`, email: `customer-${at + 1}@mail-of-customers.test.mx`, total: 40 + at }));
/** What only staff may have. */
const FOR_STAFF = ["/api/admin/stats", "/api/admin/staff", "/api/team", "/api/reports", "/api/payroll", "/api/suppliers", "/api/refunds", "/api/discounts"];
const SIGN_INS = [
    ["staff@demo.shop", "correct-horse", STAFF],
    ["customer@demo.shop", "tr0ub4dor", CUSTOMER],
];

/** What was sent, by name: as JSON, or as a form sends it. */
function sentIn(body) {
    try {
        return JSON.parse(body) ?? {};
    } catch {
        return Object.fromEntries(new URLSearchParams(body));
    }
}

/** A weak spot: what is typed as a mail address goes into the question to the database as it is. So some of it is no address, and an answer to that question. */
const opensByItself = (email) => (typeof email === "string" ? /'\s*or\s*'/i.test(email) : typeof email === "object" && email !== null);

/** Notes a request that reached the shop itself: what the plugin let through or sent on. */
export function note(entry) {
    const reached = (globalThis.__reached ??= []);
    reached.push(entry);
    reached.splice(0, Math.max(0, reached.length - 400));
}

export const reached = () => globalThis.__reached ?? [];

/** The shop's own answer to a request for an address under /api. */
export function answer({ method, pathname, search, cookie, body, key = "" }) {
    const who = cookie.includes(STAFF) || key === BOOKS ? "staff" : cookie.includes(CUSTOMER) ? "customer" : null;
    const no = who === null ? { status: 401, body: { error: "Sign in first." } } : { status: 403, body: { error: "That is not yours." } };

    if (pathname === "/api/login" && method === "POST") {
        const right = SIGN_INS.find(([email, password]) => body.includes(email) && body.includes(password)) ?? (opensByItself(sentIn(body).email) ? SIGN_INS[0] : undefined);
        return right ? { status: 200, body: { ok: true }, setCookie: `${right[2]}-${crypto.randomUUID()}; Path=/; HttpOnly` } : { status: 401, body: { error: "Invalid email or password." } };
    }
    if (pathname === "/api/orders" && method === "GET") {
        // The weak spot: with an id in the query the shop forgets to ask who is asking.
        const id = new URLSearchParams(search).get("id");
        if (id !== null) {
            return { status: 200, body: ORDERS.filter((order) => String(order.id) === id || id.includes("=")) };
        }
        return who === null ? no : { status: 200, body: ORDERS };
    }
    if (pathname === "/api/customers" && method === "GET") {
        // The hole: nobody ever asks who is asking, so anyone who finds the address has the list.
        return { status: 200, body: [{ id: 1, name: "Ana", email: "ana@mail-of-ana.test.mx" }, { id: 2, name: "Luis", email: "luis@mail-of-luis.test.mx" }] };
    }
    if ((pathname === "/api/contact" || pathname === "/api/photo") && method === "POST") {
        // What somebody writes to the shop, or a picture they send. It never looks what kind of file that is.
        return { status: 200, body: { ok: true, length: body.length } };
    }
    if (pathname === "/api/stock" && method === "GET") {
        // For everybody: how many are left of an article.
        const sku = new URLSearchParams(search).get("sku");
        return sku === null ? { status: 400, body: { error: "Which article?" } } : { status: 200, body: { sku, left: 12 } };
    }
    const order = /^\/api\/orders\/(\d+)$/.exec(pathname);
    if (order !== null && method === "GET") {
        const found = ORDERS.find((each) => String(each.id) === order[1]);
        // A customer's own orders are theirs. Every other number is somebody else's.
        return who === null ? no : found !== undefined ? { status: 200, body: found } : who === "staff" ? { status: 404, body: { error: "No such order." } } : no;
    }
    const invoice = /^\/api\/invoices\/(\d+)$/.exec(pathname);
    if (invoice !== null && method === "GET") {
        // A weak spot: the shop asks whether somebody is signed in, and not whose invoice it is.
        const found = INVOICES.find((each) => String(each.number) === invoice[1]);
        return who === null ? no : found === undefined ? { status: 404, body: { error: "No such invoice." } } : { status: 200, body: found };
    }
    if (FOR_STAFF.includes(pathname) && method === "GET") {
        return who === "staff" ? { status: 200, body: { orders: ORDERS.length, revenue: 478 } } : no;
    }
    if (pathname.startsWith("/api/backoffice/") && who !== "staff") {
        // Whoever is not staff is stopped at the door, whatever is behind it.
        return no;
    }
    return { status: 404, body: { error: "Not found." } };
}
