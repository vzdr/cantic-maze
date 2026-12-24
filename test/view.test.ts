// What a held visitor is shown: the website as any stranger sees it, by whichever way that can be had.

import { afterEach, describe, expect, it, vi } from "vitest";

import { type Asking, createView, originOf, type ViewOptions, type Website } from "../src/view.js";
import { visit } from "./helpers.js";

afterEach(() => vi.useRealTimers());

type Page = Response | (() => Response);
const html = (text: string, more: Record<string, string> = {}, status = 200) => () => new Response(text, { status, headers: { "content-type": "text/html; charset=utf-8", ...more } });
const json = (value: unknown, status = 200, more: Record<string, string> = {}) => () => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json", ...more } });
const NEXT_PAGE = '<html lang="en"><body><h1>Pricing</h1><a class="foot" href="/pricing">Pricing</a><script>self.__next_f.push([1,"x"])</script></body></html>';
/** What Next.js says of a page that it made before anybody asked for it. */
const MADE = { "x-nextjs-prerender": "1" };

/** A website, by method and address. What it does not have, it says so of. */
function website(pages: Record<string, Page>, kind = "node") {
    let clock = 1_800_000_000_000;
    const [asked, itself, said]: [string[], (Record<string, string> | undefined)[], string[]] = [[], [], []];
    const alone = new WeakSet<Response>();
    const options: ViewOptions = {
        siteKey: "cd_test",
        kind,
        now: () => clock,
        warn: (line) => void said.push(line),
        refusedAt: () => undefined,
        accel: () => undefined,
        site: () => "shop.example",
        alone,
    };
    const view = createView(options);
    const at = (method: string, address: string): Response => {
        const page = pages[`${method} ${address}`] ?? pages[address];
        return page === undefined ? new Response("<h1>Not here</h1>", { status: 404, headers: { "content-type": "text/html" } }) : typeof page === "function" ? page() : page.clone();
    };
    const able: Website = {
        outside: async (pathname, method, search) => {
            asked.push(`${method === "GET" ? "" : `${method} `}${pathname}${search}`);
            return method === "OPTIONS" && pages[`OPTIONS ${pathname}`] === undefined ? new Response(null, { status: 405 }) : at(method, pathname + search);
        },
        asStranger: (_as, more) => {
            itself.push(more);
            return new Response("the website itself");
        },
    };
    const answer = async (method: string, target: string, headers: Record<string, string> = {}, more: Partial<Asking> & { website?: Website } = {}) => {
        const request = visit(target, headers, ["GET", "HEAD", "OPTIONS"].includes(method) ? method : "POST", ["GET", "HEAD", "OPTIONS"].includes(method) ? undefined : (more as { body?: string }).body ?? "{}");
        const shown = await view.answer({ request, url: new URL(request.url), target, method, website: able, visitor: "somebody", address: "203.0.113.9", earlier: true, ...more });
        return { status: shown.status, headers: shown.headers, text: await shown.clone().text(), alone: alone.has(shown), size: originOf(shown)?.size };
    };
    /** Without a way to have the website answer a request itself. */
    const copies: Website = { ...able, asStranger: undefined };
    return { view, answer, asked, itself, said, able, copies, options, later: (ms: number) => void (clock += ms) };
}
const ITSELF = "the website itself";
/** What the second one gets who asks within a moment. The first is given what was read for it: the website need not do the same thing twice. */
async function again(site: ReturnType<typeof website>, target: string): Promise<string> {
    await site.answer("GET", target);
    return (await site.answer("GET", target)).text;
}

describe("what a held visitor reads", () => {
    it("is what the website said to a stranger just now, as it said it, and the website itself from then on", async () => {
        const site = website({ "/": html(NEXT_PAGE, { "cache-control": "public, max-age=60", etag: '"1"' }), "/pricing": html(NEXT_PAGE), "/api/products": json([{ id: 1 }]), "/account": () => new Response(null, { status: 307, headers: { location: "/login" } }) });
        const first = await site.answer("GET", "/");
        expect([first.text, first.headers.get("cache-control"), first.headers.get("etag"), first.alone]).toEqual([NEXT_PAGE, "public, max-age=60", '"1"', false]);
        for (const target of ["/", "/pricing", "/account", "/nothing"]) {
            expect(await again(site, target), target).toBe(ITSELF);
        }
        // Each was only asked for once. Whoever asks for a part of a page, or whether it has changed, is answered by the website itself.
        expect(site.asked).toEqual(["/", "/pricing", "/account", "/nothing"]);
        for (const [name, value] of [["range", "bytes=0-9"], ["if-none-match", '"1"'], ["if-modified-since", "Tue, 22 Dec 2026 10:00:00 GMT"]]) {
            expect((await website({ "/": html(NEXT_PAGE) }).answer("GET", "/", { [name]: value })).text).toBe(ITSELF);
        }
        // A page is as it was for half a minute. What an API says may be another thing the next moment.
        await site.answer("GET", "/pricing");
        await site.answer("HEAD", "/pricing");
        expect(site.asked).toHaveLength(4);
        site.later(31_000);
        await site.answer("GET", "/pricing");
        expect(site.asked).toHaveLength(5);
        expect([await again(site, "/api/products"), site.asked.slice(5)]).toEqual(['[{"id":1}]', ["/api/products", "/api/products"]]);
    });

    it("is never asked for twice where something may be done each time, though Next.js cannot say then how long the answer is", async () => {
        const said = { "content-length": "10" };
        const site = website({ "/api/jobs/newsletter": json({ sent: 214 }, 200, said), "/api/products": json([{ id: 1 }], 200, said) }, "next");
        expect((await site.answer("GET", "/api/jobs/newsletter")).text).toBe('{"sent":214}');
        expect([site.asked, site.itself]).toEqual([["/api/jobs/newsletter"], []]);
        // What only says something is said by the website itself, to the letter.
        expect((await site.answer("GET", "/api/products")).text).toBe(ITSELF);
    });

    it("is read to its end where it is long, and then never the website's own to say, nor anybody's to keep", async () => {
        const [long, key] = ["<p>x</p>".repeat(80_000), "-----BEGIN RSA PRIVATE KEY-----"];
        const site = website({ "/long": html(long, { "cache-control": "public" }), "/leaks": html(long + key, { "cache-control": "public" }) });
        for (const again of [1, 2]) {
            const [whole, cut] = [await site.answer("GET", "/long"), await site.answer("GET", "/leaks")];
            expect(whole.text === long, `whole, ${again}`).toBe(true);
            expect([cut.text.includes("PRIVATE KEY"), cut.text.length < long.length, cut.headers.get("cache-control"), whole.headers.get("cache-control")]).toEqual([false, true, "no-store", "no-store"]);
        }
        expect(site.itself).toEqual([]);
    });

    it("leaves nothing open that nobody reads", async () => {
        let open = 0;
        const stream = (type: string) => () => {
            open++;
            return new Response(new ReadableStream({ pull: (out) => out.enqueue(new TextEncoder().encode("data: x\n\n")), cancel: () => void open-- }, { highWaterMark: 0 }), { headers: { "content-type": type } });
        };
        const site = website({ "/api/events": stream("text/event-stream"), "/api/report": stream("application/pdf"), "/feed": stream("text/event-stream"), "/files/x.zip": stream("application/zip"), "/photo": stream("image/png") });
        for (const target of ["/api/events", "/api/report", "/feed", "/files/x.zip"]) {
            for (const method of ["GET", "HEAD", "POST", "DELETE"]) {
                await site.answer(method, target);
                expect(open, `${method} ${target}`).toBe(0);
            }
        }
        for (const method of ["HEAD", "POST", "DELETE"]) {
            await site.answer(method, "/photo", {}, { website: site.copies });
            expect(open, `${method} /photo`).toBe(0);
        }
    });

    it("is a copy where something had to be left out, the same to the letter, and kept by nothing", async () => {
        const site = website({ "/pricing": html(NEXT_PAGE, { "cache-control": "s-maxage=600", etag: '"1"', "x-nextjs-prerender": "1, 1" }), "/": html("<h1>Shop</h1>") }, "next");
        const trick = await site.answer("GET", "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd");
        expect(trick.text).toBe(NEXT_PAGE);
        expect([trick.headers.get("cache-control"), trick.headers.get("etag"), trick.headers.get("x-nextjs-prerender"), trick.alone]).toEqual(["private, no-cache, no-store, max-age=0, must-revalidate", '"1"', "1", true]);
        expect(trick.size).toBe(new TextEncoder().encode(trick.text).length);
        // What cannot be anybody's own link is not looked for.
        expect(site.asked).toEqual(["/pricing"]);
        // The answer that it was caught by has nothing of the plugin's in it.
        const first = await site.answer("GET", "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", {}, { earlier: false });
        expect([first.text, first.alone]).toEqual([NEXT_PAGE, false]);
        // A page that was made before anybody asked for it is the same whatever is asked with it.
        expect((await site.answer("GET", "/pricing?tab=2")).text).toBe(ITSELF);
        // An address that had to be worked out is never the website's to answer as it came.
        for (const [target, more] of [["/x/../pricing", {}], ["/pricing;a", {}], ["//evil.example/pricing", {}], ["/pricing#x", {}]] as const) {
            expect((await site.answer("GET", target, {}, more)).text, target).not.toBe(ITSELF);
        }
    });

    it("is what the website says of a name it has not got, wherever a part of the address is not plain", async () => {
        const site = website({ "/pricing": html(NEXT_PAGE), "/products/1": html("<h1>Blue gloves</h1>") });
        /** Says what was asked for, as Express does, and knows no address that is written in another way than its own. */
        const express: Website = { outside: async (pathname, method, search, as) => (["/pricing", "/products/1"].includes(pathname) ? site.able.outside!(pathname, method, search, as) : new Response(`<pre>Cannot GET ${pathname}</pre>`, { status: 404, headers: { "content-type": "text/html" } })) };
        for (const [target, said] of [
            ["/pricing%20", "/pricing%20"], ["/pricing;a=b", "/pricing;a=b"], ["/a+b", "/a+b"], ["/a%2Fb", "/a%2Fb"], ["/products/1'", "/products/1&#39;"], ["/products/1%27%20OR%201=1", "/products/1%27%20OR%201=1"], ["/<b>", "/%3Cb%3E"], ["/x/../pricing", "/x/../pricing"], ["//pricing", "//pricing"], ["/pricing/.", "/pricing/."],
            // Written in another way than the website's own: it does not know it so.
            ["/%70ricing", "/%70ricing"], ["/products//1", "/products//1"],
        ]) {
            for (const method of ["GET", "POST", "DELETE"]) {
                const shown = await site.answer(method, target, {}, { website: express });
                expect([shown.status, shown.text], `${method} ${target}`).toEqual([404, `<pre>Cannot ${method} ${said}</pre>`]);
            }
        }
        // Where the website knows it, it is the page that is there. Nothing else than that is ever shown of what it answers to it.
        const knows: Website = { outside: async (pathname, method, search, as) => site.able.outside!(decodeURIComponent(pathname).replace("//", "/"), method, search, as) };
        expect((await site.answer("GET", "/%70ricing", {}, { website: knows })).text).toBe(NEXT_PAGE);
        const open: Website = { outside: async (pathname) => (pathname === "/%61dmin" ? new Response("let in") : new Response("sign in", { status: 401 })) };
        expect((await site.answer("GET", "/%61dmin", {}, { website: open })).status).toBe(401);
        // Nothing that is asked with it goes along, and nothing on the way may keep it: there may be something at that address for others.
        const asked = await site.answer("GET", "/my%20file?page=2", {}, { website: site.copies });
        expect([site.asked.at(-1), asked.headers.get("cache-control")]).toEqual([expect.stringMatching(/^\/c[0-9a-f]{9}$/), "no-store"]);
    });

    it("follows where the website itself sends somebody", async () => {
        const site = website({ "/account": () => new Response(null, { status: 302, headers: { location: "/login?next=%2Faccount" } }), "/login": html("<h1>Sign in</h1>"), "/login?next=%2Faccount": html("<h1>Sign in for your account</h1>") });
        expect((await site.answer("GET", "/login?next=%2Faccount", {}, { website: site.copies })).text).toBe("<h1>Sign in</h1>");
        await site.answer("GET", "/account");
        expect(await again(site, "/login?next=%2Faccount")).toBe(ITSELF);
        expect((await site.answer("GET", "/login?next=%2Felsewhere", {}, { website: site.copies })).text).toBe("<h1>Sign in</h1>");
    });

    it("says how long it is where the website does, as Next.js has to be told", async () => {
        const long = (text: string) => html(text, { "content-length": String(text.length), "x-nextjs-cache": "HIT" }, 404);
        const next = website({ "/pricing": long("nothing"), "/live": html(NEXT_PAGE) }, "next");
        expect((await next.answer("GET", "/pricing?x='")).headers.get("content-length")).toBe("7");
        expect((await next.answer("DELETE", "/pricing", {}, { website: next.copies })).headers.get("content-length")).toBe("7");
        expect((await next.answer("GET", "/live")).headers.get("content-length")).toBeNull();
    });

    it("says of itself, on Next.js, that it is at the address that was asked for", async () => {
        const at = (said: string, query = said) => `<html><script>self.__next_f.push([1,"0:{\\"P\\":null,\\"c\\":[\\"\\",\\"live${said}\\"],\\"q\\":\\"${query}\\",\\"i\\":false}"])</script></html>`;
        const pages = { "/live": html(at("")), "/live?page=2": html(at("?page=2")) };
        const [next, node] = [website(pages, "next"), website(pages)];
        expect((await next.answer("GET", "/live?canary=abc1&x=%27")).text).toBe(at("?canary=abc1\\u0026x=%27", "?canary=abc1\\u0026x='"));
        expect((await next.answer("GET", "/live?page=2&x=1")).text).toBe(at("?page=2\\u0026x=1"));
        expect((await node.answer("GET", "/live?canary=abc1&x=%27", {}, { website: node.copies })).text).toBe(at(""));
    });

    it("is never answered by Next.js itself where it may leave out what keeps strangers out", async () => {
        // It puts back what one of its pages says that fetches a part of another, and then only makes that part.
        const pages = { "/": html(NEXT_PAGE, MADE), "/older": html(NEXT_PAGE, { "x-nextjs-cache": "HIT" }), "/live": html(NEXT_PAGE), "/partly": html(NEXT_PAGE, { ...MADE, "x-nextjs-postponed": "1" }), "/api/me": json({ error: "no" }, 401), "/account": () => new Response(null, { status: 307, headers: { location: "/login" } }), "/staff": html(NEXT_PAGE, {}, 404), "/gone": html(NEXT_PAGE, MADE, 404) };
        const site = website(pages, "next");
        const by = async (target: string) => ((await again(site, target)) === ITSELF ? "Next.js" : "a copy");
        expect(Object.fromEntries(await Promise.all(Object.keys(pages).map(async (target) => [target, await by(target)])))).toEqual({ "/": "Next.js", "/older": "Next.js", "/live": "a copy", "/partly": "a copy", "/api/me": "a copy", "/account": "a copy", "/staff": "a copy", "/gone": "Next.js" });
        // What it has lying ready it hands out from the first time on: that costs nothing, and only it says how long it is.
        const [first, sized] = [website(pages, "next"), website({ "/sized": html("<h1>x</h1>", { "content-length": "10", "x-nextjs-cache": "HIT" }) }, "next")];
        expect([(await first.answer("GET", "/")).text, (await sized.answer("GET", "/sized")).text]).toEqual([ITSELF, ITSELF]);
        // On a server where everything can be taken out of a request, all pages are the website's own.
        const node = website(pages);
        for (const target of Object.keys(pages).filter((one) => !one.startsWith("/api/"))) {
            expect(await again(node, target), target).toBe(ITSELF);
        }
    });

    it("keeps what the website's own links say: on that page, on the first one, and on any page it was shown", async () => {
        const list = '<a href="/catalog?family=nitrile">N</a>';
        const site = website({ "/": html('<a href="/offers?week=51">O</a>'), "/catalog": html(list), "/catalog?family=nitrile": html("<h1>Nitrile</h1>"), "/offers": html("<h1>Offers</h1>"), "/offers?week=3": html("<h1>Week 3</h1>") });
        expect(await again(site, "/catalog?family=nitrile")).toBe(ITSELF);
        expect(site.asked).toEqual(["/catalog", "/catalog?family=nitrile"]);
        expect(await again(site, "/offers?week=3")).toBe(ITSELF);
        expect(site.asked.slice(2)).toEqual(["/offers", "/", "/offers?week=3"]);
        const copy = await site.answer("GET", "/catalog?family=silk&x=1", {}, { website: site.copies });
        expect(copy.text).toContain("/catalog?family=nitrile");
        // The first page is read once an hour.
        expect(site.asked.slice(5)).toEqual(["/catalog"]);
    });

    it("gives it no cookie anew that it shows already", async () => {
        const site = website({ "/": html("x", { "set-cookie": "anon=1; Path=/" }) });
        expect(await again(site, "/")).toBe(ITSELF);
        const known = await site.answer("GET", "/", { cookie: "anon=1" });
        expect([known.text, known.headers.getSetCookie()]).toEqual(["x", []]);
        expect((await site.answer("GET", "/", {}, { website: site.copies })).headers.getSetCookie()).toEqual(["anon=1; Path=/"]);
    });

    it("says that nothing has changed to whoever has the page already", async () => {
        const site = website({ "/": html("x", { etag: 'W/"abc"', "cache-control": "public" }) });
        const has = await site.answer("GET", "/", { "if-none-match": '"zzz", "abc"' }, { website: site.copies });
        expect([has.status, has.text, has.headers.get("etag"), has.headers.get("content-type")]).toEqual([304, "", 'W/"abc"', null]);
        expect((await site.answer("GET", "/", { "if-none-match": '"other"' }, { website: site.copies })).status).toBe(200);
    });
});

describe("what a held visitor never gets, even where the website gives it to anyone", () => {
    const people = [{ name: "Ana", email: "ana.lopez@correo-de-ana.mx" }];
    const leaks: Record<string, Page> = {
        "a list of customers": json(people),
        "one that does not say what it is": () => new Response(new TextEncoder().encode(JSON.stringify(people))),
        "a table": () => new Response("a,b", { headers: { "content-type": "application/csv" } }),
        "a customer's telephone, in Spanish": json([{ nombre: "Ana", telefono: "+52 55 1234 5678" }]),
        "a password, in Spanish": json([{ usuario: "ana", contrasena: "verano2026" }]),
        "an error with the database's own words on a page that is not there": html("You have an error in your SQL syntax", {}, 404),
        "an error with the inside of the website": html("Traceback (most recent call last)", {}, 500),
        "something that never ends": () => new Response("data: x\n\n", { headers: { "content-type": "text/event-stream" } }),
        "a file nothing leads to": () => new Response("%PDF", { headers: { "content-type": "application/pdf" } }),
        "a file a server in front hands out": html("", { "x-accel-redirect": "/private/x" }),
    };
    for (const [name, page] of Object.entries(leaks)) {
        it(`is ${name}`, async () => {
            const site = website({ "/api/x": page });
            for (const [method, website_] of [["GET", site.able], ["GET", site.copies], ["HEAD", site.able]] as const) {
                const shown = await site.answer(method, "/api/x", {}, { website: website_ });
                expect([shown.status, shown.text], method).toEqual([404, method === "HEAD" ? "" : "<h1>Not here</h1>"]);
                expect(shown.headers.get("cache-control")).toMatch(/no-store/);
            }
            const refused = await site.answer("POST", "/api/x");
            expect(refused.status).toBe(400);
            expect(refused.text).toBe('{"error":"Invalid request"}');
        });
    }

    it("is anybody's business: an order, an invoice or a customer, though the website forgets to ask who is asking", async () => {
        const order = { id: 1041, item: "Espresso machine", total: 349 };
        const site = website({
            "/": html('<a href="/orders/1041">x</a>'), "/api/orders": json([order]), "/api/orders?page=2": json([order]), "/api/orders/1041": json(order), "/api/v2/clientes": json({ data: [{ nombre: "Ana", ciudad: "Puebla", total: 3 }] }), "/api/users.json": json([{ a: "xx", b: "yy", c: "zz" }]),
            "/api/invoices": () => new Response("1041;Ana;349 1042;Luis;129 1043;Eva;99 x y z", { headers: { "content-type": "text/plain" } }), "/invoices/1041": html("<h1>Invoice 1041</h1>"),
            "/api/me": json({ error: "Please sign in." }, 401), "/api/cart": json({ items: [], total: 0, currency: "MXN" }), "/api/session": json({}), "/api/products": json([order]), "/orders": html("<h1>Where is my order?</h1>"), "/users": html("<h1>For users</h1>"),
        });
        await site.answer("GET", "/api/me");
        for (const target of ["/api/orders", "/api/orders?page=2", "/api/orders/1041", "/api/v2/clientes", "/api/users.json", "/api/invoices"]) {
            const shown = await site.answer("GET", target);
            expect([shown.status, shown.text], target).toEqual([401, '{"error":"Please sign in."}']);
            expect(shown.headers.get("cache-control"), target).toMatch(/no-store/);
        }
        // With the number of a record it is the same address without it, unless the website's own pages lead to such records.
        expect((await site.answer("GET", "/api/orders?id=1041")).status).toBe(401);
        expect((await site.answer("POST", "/api/orders")).status).toBe(401);
        expect((await site.answer("GET", "/invoices/1041")).status).toBe(404);
        // An answer that says nothing of anybody is as ever, and so is a page for everybody, and what is for sale.
        for (const target of ["/api/cart", "/api/session", "/api/products"]) {
            expect((await site.answer("GET", target)).status, target).toBe(200);
        }
        for (const target of ["/orders", "/users"]) {
            expect(await again(site, target), target).toBe(ITSELF);
        }
    });

    it("is what comes along when somebody is sent on, though where to is said", async () => {
        const site = website({ "/account": () => new Response(`<table>${Array.from({ length: 6 }, (_, at) => `<td>c${at}@correo.mx</td>`).join("")}</table>`, { status: 302, headers: { location: "/login", "content-type": "text/html" } }), "/old": () => new Response("Found. Redirecting to /new", { status: 302, headers: { location: "/new", "content-type": "text/plain" } }) });
        const moved = await site.answer("GET", "/account");
        expect([moved.status, moved.headers.get("location"), moved.text]).toEqual([302, "/login", ""]);
        expect(await again(site, "/old")).toBe(ITSELF);
    });

    it("but a price list that the website's own pages lead to is there for everybody", async () => {
        const pdf = () => new Response("%PDF", { headers: { "content-type": "application/pdf" } });
        const site = website({ "/": html('<a href="/docs/prices.pdf">Prices</a>'), "/docs/prices.pdf": pdf, "/docs/invoice-1041.pdf": pdf });
        expect((await site.answer("GET", "/docs/prices.pdf")).status).toBe(404);
        await site.answer("GET", "/");
        expect((await site.answer("GET", "/docs/prices.pdf")).text).toBe(ITSELF);
        expect((await site.answer("GET", "/docs/invoice-1041.pdf")).status).toBe(404);
    });

    it("is told of what is not there under its own address, and never under the one that was asked beside it", async () => {
        const inside = { error: "SQLSTATE[42S02]: Base table or view not found: 1146 Table 'shop.items' doesn't exist" };
        const site = website({ "/api/items": json(inside) });
        const missing: string[] = [];
        const outside: Website["outside"] = async (pathname, method, search, as) => (pathname === "/api/items" ? site.able.outside!(pathname, method, search, as) : (missing.push(pathname), new Response(`Cannot GET ${pathname}`, { status: 404, headers: { "content-type": "text/plain" } })));
        expect((await site.answer("GET", "/api/items", {}, { website: { outside } })).text).toBe("Cannot GET /api/items");
        expect(missing).toEqual([expect.stringMatching(/^\/api\/[0-9a-f]{10}$/)]);
        // Where that would show the inside as well, it is said plainly.
        const bad: Website["outside"] = async (pathname) => (pathname === "/api/items" ? new Response(JSON.stringify(inside), { headers: { "content-type": "application/json" } }) : new Response("SQLSTATE[42S02]", { status: 404, headers: { "content-type": "text/plain" } }));
        expect((await site.answer("GET", "/api/items", {}, { website: { outside: bad } })).text).toBe("Not Found");
    });

    it("is held back for what is in it, and never for the name of an address where there is nothing", async () => {
        const site = website({ "/kept.zip": () => new Response("PK", { headers: { "content-type": "application/zip" } }), "/broken.sql": html("SQLSTATE[42S02]", {}, 500) });
        for (const target of ["/backup.zip", "/db.sql", "/.env.old", "/api/export.csv"]) {
            const shown = await site.answer("GET", target);
            expect([shown.status, shown.text, shown.headers.get("cache-control")], target).toEqual([404, "<h1>Not here</h1>", null]);
            const sent = await site.answer("POST", target);
            expect([sent.status, sent.text], target).toEqual([404, "<h1>Not here</h1>"]);
        }
        expect((await site.answer("GET", "/kept.zip")).status).toBe(404);
        expect((await site.answer("GET", "/broken.sql")).text).not.toContain("SQLSTATE");
    });

    it("is not waited for longer than ten seconds", async () => {
        vi.useFakeTimers();
        const site = website({});
        const drip: Website = { outside: async (pathname) => (pathname === "/slow" ? new Response(new ReadableStream({ start: (stream) => stream.enqueue(new TextEncoder().encode("<h1>")) }), { headers: { "content-type": "text/html" } }) : new Response("no", { status: 404 })) };
        const answered = site.answer("GET", "/slow", {}, { website: drip });
        await vi.advanceTimersByTimeAsync(10_001);
        expect((await answered).status).toBe(404);
    });
});

describe("what a held visitor is told that sends something", () => {
    const form = { "content-type": "application/x-www-form-urlencoded" };
    it("is said by Next.js itself of a page, which is given nothing that says what to do with it", async () => {
        const site = website({ "/pricing": html(NEXT_PAGE, MADE), "/live": html(NEXT_PAGE) }, "next");
        for (const [headers, given] of [
            [form, form],
            [{ "content-type": "multipart/form-data; boundary=x" }, form],
            [{ "content-type": "application/json" }, {}],
            [{ "next-action": "40abc", "content-type": "text/plain;charset=UTF-8" }, { "content-type": "text/plain;charset=UTF-8", "next-action": expect.stringMatching(/^[0-9a-f]{42}$/) }],
        ] as const) {
            expect((await site.answer("POST", "/pricing", headers)).text).toBe(ITSELF);
            expect(site.itself.at(-1)).toEqual(given);
        }
        expect((await site.answer("DELETE", "/nothing")).status).toBe(404);
        // Only of a page that it made before anybody asked for it: any other may be more than a stranger's.
        expect((await site.answer("POST", "/live", form)).text).toBe(NEXT_PAGE);
        // With something in the address that is not the website's own, it is a copy.
        expect((await site.answer("POST", "/pricing?x='", form)).text).toBe(NEXT_PAGE);
        // And so it is where the website has something of its own in front.
        const copy = await site.answer("POST", "/pricing", form, { website: site.copies });
        expect([copy.text, copy.headers.get("cache-control")]).toEqual([NEXT_PAGE, null]);
    });

    it("is what Next.js says of an action that there is not, where the website has something of its own in front", async () => {
        const site = website({ "/pricing": html(NEXT_PAGE) }, "next");
        const sent: unknown[] = [];
        const send: Website["send"] = async (...given) => {
            sent.push(given);
            return new Response("Server action not found.", { status: 404, headers: { "x-nextjs-action-not-found": "1" } });
        };
        const action = { "next-action": "40a1b2", "content-type": "text/plain;charset=UTF-8", cookie: "session=1" };
        const shown = await site.answer("POST", "/pricing", action, { website: { ...site.copies, send } });
        expect([shown.status, shown.text, shown.headers.get("x-nextjs-action-not-found")]).toEqual([404, "Server action not found.", "1"]);
        // It was asked with a name that nothing has, and with nothing of what was sent.
        expect(sent).toEqual([["/pricing", "text/plain;charset=UTF-8", "[]", { address: "203.0.113.9", site: "shop.example" }, expect.stringMatching(/^[0-9a-f]{42}$/)]]);
        for (const none of [undefined, async () => null, async () => new Response("", { status: 500 }), async () => Promise.reject(new Error("down"))]) {
            expect((await site.answer("POST", "/pricing", action, { website: { ...site.copies, send: none } })).text).toBe(NEXT_PAGE);
        }
    });

    it("is that a page takes nothing, where Next.js made it before anybody asked", async () => {
        const older = '<div id="__next"></div><script id="__NEXT_DATA__" type="application/json">{"props":{},"gsp":true}</script>';
        const site = website({ "/older": html(older), "/live": html(older.replace('"gsp":true', '"gssp":true')), "/newer": html(NEXT_PAGE, { "x-nextjs-prerender": "1" }) });
        for (const target of ["/older", "/newer"]) {
            const shown = await site.answer("POST", target, { "content-type": "application/json" }, { website: site.copies });
            expect([shown.status, shown.text, shown.headers.get("allow")], target).toEqual([405, "Method Not Allowed", "GET, HEAD"]);
            expect((await site.answer("POST", target, form, { website: site.copies })).status, target).toBe(200);
        }
        expect((await site.answer("POST", "/live", { "content-type": "application/json" }, { website: site.copies })).status).toBe(200);
    });

    it("is what the website says of a method that it has not got there", async () => {
        const allow = (methods: string) => () => new Response(null, { status: 204, headers: { allow: methods } });
        const pages = { "/api/products": json([]), "OPTIONS /api/products": allow("GET, HEAD, OPTIONS"), "/api/contact": json({ error: "Method GET Not Allowed" }, 405, { allow: "POST" }) };
        const next = website(pages, "next");
        const missing = await next.answer("DELETE", "/api/products");
        expect([missing.status, missing.text, missing.headers.get("content-type")]).toEqual([405, "", null]);
        expect((await next.answer("PUT", "/api/contact")).text).toBe('{"error":"Method PUT Not Allowed"}');
        // Where a page's code takes such a thing, it is wrong in some way that is not told.
        expect([(await next.answer("POST", "/api/contact")).status, (await next.answer("GET", "/api/contact")).status]).toEqual([400, 405]);
        // Another website says that there is nothing, and names the address and the method.
        const node = website({ ...pages, "/api/orders": json([]) }, "node");
        const outside: Website["outside"] = async (pathname, method, search, as) => {
            const shown = await node.able.outside!(pathname, method, search, as);
            return shown?.status === 404 ? new Response(`Cannot GET ${pathname}`, { status: 404, headers: { "content-type": "text/html" } }) : shown;
        };
        const gone = await node.answer("DELETE", "/api/products", {}, { website: { outside } });
        expect([gone.status, gone.text]).toEqual([404, "Cannot DELETE /api/products"]);
    });

    it("is that a page is not there for any odd method, where the website has nothing to say to whoever asks what may be done", async () => {
        const site = website({ "/pricing": html("<h1>Pricing</h1>") });
        expect([(await site.answer("DELETE", "/pricing")).status, (await site.answer("PUT", "/pricing")).status]).toEqual([404, 404]);
        // Something may be sent to it all the same.
        expect((await site.answer("POST", "/pricing")).text).toBe("<h1>Pricing</h1>");
    });

    it("is what a stranger was told lately who did the same there, to whichever record", async () => {
        const site = website({ "/api/orders/7": json({ error: "Sign in first." }, 401), "/api/orders": json({ error: "Sign in first." }, 401), "/api/reviews": json([]) }, "node");
        // Nobody has tried yet: what is said to whoever reads there is said to it as well.
        expect([(await site.answer("DELETE", "/api/orders/7")).status, (await site.answer("DELETE", "/api/orders/7")).text]).toEqual([401, '{"error":"Sign in first."}']);
        site.view.note("DELETE", "/api/orders/9", 404, new Headers());
        expect((await site.answer("DELETE", "/api/orders/7")).status).toBe(404);
        site.view.note("POST", "/api/reviews", 422, new Headers());
        const wrong = await site.answer("POST", "/api/reviews");
        // Such an answer brings no cookie: hardly any of an API's does.
        expect([wrong.status, wrong.text, wrong.alone]).toEqual([422, '{"error":"Invalid request."}', false]);
        // What somebody who is signed in is told says nothing of it.
        site.view.note("POST", "/api/orders", 201, new Headers({ cookie: "session=1" }));
        site.view.note("PUT", "/api/orders", 409, new Headers({ authorization: "Bearer x" }));
        expect((await site.answer("PUT", "/api/orders")).status).toBe(401);
        site.later(24 * 60 * 60_000 + 1);
        expect((await site.answer("DELETE", "/api/orders/7")).status).toBe(401);
        // Of a name that was made up for something odd nobody was told anything: it is what the website says of that.
        site.view.note("POST", "/api/orders/9", 405, new Headers());
        expect((await site.answer("POST", "/api/orders/7'")).status).toBe(404);
        const none = await site.answer("POST", "/api/orders/7");
        expect([none.status, none.text]).toEqual([405, '{"error":"Method not allowed."}']);
    });

    it("is not taken from what Next.js said to an action of its own, which was sent to the same page", async () => {
        const site = website({ "/pricing": html(NEXT_PAGE) }, "next");
        const before = await site.answer("POST", "/pricing");
        site.view.note("POST", "/pricing", 404, new Headers({ "next-action": "40a1" }));
        expect(await site.answer("POST", "/pricing")).toEqual(before);
        site.view.note("POST", "/pricing", 404, new Headers());
        expect((await site.answer("POST", "/pricing")).status).toBe(404);
    });

    it("is a refusal of the API's where something is only ever sent to an address, and never the page of what is not there", async () => {
        const site = website({ "/api/me": json({ error: "Sign in first." }, 401, { "x-frame-options": "DENY" }), "/api/newsletter": html("<h1>Not here</h1>", { "content-security-policy": "default-src 'none'" }, 404) }, "node");
        await site.answer("GET", "/api/me");
        // Read, there is nothing at it. Whoever sent something there lately was told that it was wrong.
        expect((await site.answer("POST", "/api/newsletter")).text).toBe("<h1>Not here</h1>");
        site.view.note("POST", "/api/newsletter", 400, new Headers());
        const shown = await site.answer("POST", "/api/newsletter");
        expect([shown.status, shown.text, Object.fromEntries(shown.headers)]).toEqual([400, '{"error":"Invalid request."}', { "content-type": "application/json", "x-frame-options": "DENY" }]);
    });

    it("is never that a sign-up is not there, though reading its address says so", async () => {
        // The way many a login library does it: the address takes a sign-up, and says "not there" to whoever only reads it.
        const site = website({ "/api/auth/sign-up/email": () => new Response(null, { status: 404 }), "/api/auth/update-user": () => new Response(null, { status: 404 }), "/api/orders": json({ message: "Sign in first", code: "UNAUTHORIZED" }, 401) });
        site.options.refusedAt = () => "/api/orders";
        const send = async (address: string, headers: Record<string, string> = {}) => {
            const { status, text } = await site.answer("POST", address, headers);
            return [status, text];
        };
        const wrong = [400, '{"message":"Invalid request","code":"BAD_REQUEST"}'];
        const signedOut = [401, '{"message":"Sign in first","code":"UNAUTHORIZED"}'];
        expect(await send("/api/auth/sign-up/email")).toEqual(wrong);
        // What it is told of its account is what it is told of it everywhere else.
        expect(await send("/api/auth/update-user")).toEqual(signedOut);
        expect(await send("/api/auth/sign-up/email", { cookie: "session=its-own" })).toEqual(wrong);
        // What nobody has is still not there, and what a stranger was told lately goes before all that.
        expect((await send("/api/auth/nonsense"))[0]).toBe(404);
        site.view.note("POST", "/api/auth/sign-up/email", 422, new Headers());
        expect((await send("/api/auth/sign-up/email"))[0]).toBe(422);
        site.view.note("POST", "/api/quote", 200, new Headers());
        expect((await send("/api/quote"))[0]).toBe(400);
        // None of it reached the website.
        expect(site.asked.filter((one) => one.startsWith("POST"))).toEqual([]);
    });

    it("says what the website says with every answer, and nothing of the one it is made from", async () => {
        const always = { "strict-transport-security": "max-age=1", "x-frame-options": "DENY", "content-security-policy": "default-src 'self'", "x-powered-by": "Express", vary: "Origin", "x-shop": "7" };
        const site = website({ "/api/products": json([{ id: 1 }], 200, { ...always, etag: '"1"', "set-cookie": "a=1", "cache-control": "public", "content-language": "es", "x-nextjs-cache": "HIT", "last-modified": "Tue, 22 Dec 2026 10:00:00 GMT" }), "/pricing": html(NEXT_PAGE, { ...MADE, ...always }) }, "node");
        expect(Object.fromEntries((await site.answer("POST", "/api/products")).headers)).toEqual({ ...always, "content-type": "application/json" });
        const next = website({ "/pricing": html(NEXT_PAGE, { ...MADE, ...always }) }, "next");
        const { "x-powered-by": _, "x-shop": __, ...sure } = always;
        expect(Object.fromEntries((await next.answer("POST", "/pricing", { "content-type": "application/json" }, { website: next.copies })).headers)).toEqual({ ...sure, allow: "GET, HEAD" });
    });

    it("is that a list needs a sign-in, where the website says nothing else", async () => {
        const site = website({ "/api/products": json([]) }, "node");
        const shown = await site.answer("POST", "/api/products");
        expect([shown.status, shown.text]).toEqual([401, '{"error":"Unauthorized"}']);
        expect(shown.size).toBe(shown.text.length);
    });
});

describe("a held visitor's sign-in", () => {
    const signIn = (email: string) => ({ "content-type": "application/json", body: JSON.stringify({ email, password: "hunter2" }) });
    function office() {
        const site = website({ "/api/login": () => new Response("no", { status: 404 }) }, "node");
        const sent: string[] = [];
        const able: Website = {
            ...site.able,
            send: async (_pathname, _type, body) => {
                sent.push(body);
                return new Response(`{"error":"Wrong password for ${(JSON.parse(body) as { email: string }).email}"}`, { status: 401, headers: { "content-type": "application/json", "set-cookie": "tries=1" } });
            },
        };
        const tries = (email: string, visitor = "somebody") => {
            const { body, ...headers } = signIn(email);
            return site.answer("POST", "/api/login", headers, { website: able, visitor, body } as Partial<Asking>);
        };
        return { site, sent, able, tries };
    }

    it("is turned down by the website itself, which is given one that cannot be right", async () => {
        const { sent, tries } = office();
        const shown = await tries("ana@shop.example");
        expect([shown.status, shown.text, shown.headers.getSetCookie()]).toEqual([401, '{"error":"Wrong password for ana@shop.example"}', ["tries=1"]]);
        expect(JSON.parse(sent[0])).toEqual({ email: "ana@shop.example", password: expect.stringMatching(/^[0-9a-f]{14}$/) });
        // The same name again is told the same, and the website is not asked a second time.
        const again = await tries("ana@shop.example", "somebody else");
        expect([again.text, again.headers.getSetCookie()]).toEqual([shown.text, []]);
        expect(sent).toHaveLength(1);
    });

    it("bothers the website no more than three times an hour at one address and ten in all, and all of them together no more than thirty", async () => {
        const { site, sent, able, tries } = office();
        for (let number = 0; number < 8; number++) {
            expect((await tries(`a${number}@x.co`)).status).toBe(401);
        }
        expect(sent).toHaveLength(3);
        for (let number = 0; number < 30; number++) {
            const { body, ...headers } = signIn(`a${number}@x.co`);
            await site.answer("POST", `/shop-${number % 6}/login`, headers, { website: able, body } as Partial<Asking>);
        }
        expect(sent).toHaveLength(10);
        // Another address may say something else to it. Nobody has heard what, so nothing of what is known is said there.
        const { body, ...headers } = signIn("z@x.co");
        expect((await site.answer("POST", "/another/login", headers, { website: able, body } as Partial<Asking>)).text).not.toContain("Wrong password");
        for (let number = 0; number < 40; number++) {
            await tries(`b${number}@x.co`, `visitor ${number}`);
        }
        expect(sent).toHaveLength(30);
        site.later(60 * 60_000 + 1);
        await tries("c@x.co");
        expect(sent).toHaveLength(31);
    });

    it("is answered with the page and what is usually said of it, where the website is not asked any more", async () => {
        const site = website({ "/signin": html("<h1>Sign in</h1>") }, "node");
        site.view.note("POST", "/signin", 403, new Headers());
        const shown = await site.answer("POST", "/signin", { "content-type": "application/x-www-form-urlencoded" });
        expect([shown.status, shown.text, shown.headers.get("content-type")]).toEqual([403, "<h1>Sign in</h1>", "text/html; charset=utf-8"]);
    });

    it("is told what is said at that very address, to one like it, and to whom", async () => {
        const site = website({ "/api/login": () => new Response("no", { status: 404 }), "/login": html("<h1>Sign in</h1>") }, "node");
        const sent: string[] = [];
        const able: Website = {
            ...site.able,
            send: async (pathname, _type, body) => {
                sent.push(`${pathname} ${body}`);
                const said = body === "{}" ? "Email is required" : body === "{" ? "Unexpected end" : `Wrong password for ${(/[\w.]+(?:@|%40)[\w.]+/.exec(body)?.[0] ?? "nobody").replace("%40", "@")}`;
                return pathname === "/login" ? new Response(`<p>${said}</p>`, { headers: { "content-type": "text/html" } }) : new Response(`{"error":"${said}"}`, { status: body.includes("password") ? 401 : 400, headers: { "content-type": "application/json" } });
            },
        };
        const tries = async (pathname: string, type: string, body: string) => {
            const { status, text } = await site.answer("POST", pathname, { "content-type": type }, { website: able, body } as Partial<Asking>);
            return `${status} ${text}`;
        };
        const [json, form] = ["application/json", "application/x-www-form-urlencoded"];
        expect(await tries("/api/login", json, '{"email":"ana@shop.example","password":"x"}')).toBe('401 {"error":"Wrong password for ana@shop.example"}');
        // One with no password in it, and one that is broken, are not answered as one with a wrong one is.
        expect(await tries("/api/login", json, '{"email":"ana@shop.example"}')).toBe('400 {"error":"Email is required"}');
        expect(await tries("/api/login", json, '{"email":"ana@sh')).toBe('400 {"error":"Unexpected end"}');
        // No name is ever sent alone: somebody might get a message for that.
        expect(sent.slice(1)).toEqual(["/api/login {}", "/api/login {"]);
        // From here on nothing is sent any more. What is said is what was said there, and to whoever asks.
        expect(await tries("/api/login", json, '{"email":"bob@shop.example","password":"y"}')).toBe('401 {"error":"Wrong password for bob@shop.example"}');
        expect(await tries("/api/login", form, "email=eve%40shop.example&password=y")).toBe('401 {"error":"Wrong password for eve@shop.example"}');
        expect(await tries("/api/login", json, "{}")).toBe('400 {"error":"Email is required"}');
        // Another address is asked itself: never is anybody told what another one says.
        expect(await tries("/login", form, "email=eve%40shop.example&password=y")).toBe("200 <p>Wrong password for eve@shop.example</p>");
        expect(sent).toHaveLength(4);
        // Where nothing is known of an address and nobody may ask, it is the page that is there.
        const mute = website({ "/login": html("<h1>Sign in</h1>") }, "node");
        expect((await mute.answer("POST", "/login", { "content-type": form }, { body: "email=eve%40shop.example&password=y" } as Partial<Asking>)).text).toBe("<h1>Sign in</h1>");
    });

    it("is turned away like anything else where the website cannot say", async () => {
        const { site, able } = office();
        const { body, ...headers } = signIn("a@b.co");
        for (const answer of [async () => null, async () => new Response("", { status: 500 }), async () => Promise.reject(new Error("down")), async () => new Response("", { status: 403, headers: { "cf-mitigated": "challenge" } })]) {
            expect((await site.answer("POST", "/api/login", headers, { website: { ...able, send: answer }, body } as Partial<Asking>)).status).toBe(404);
        }
    });
});

describe("a website that cannot be asked", () => {
    it("still shows its pages, and nothing of what nobody has looked through", async () => {
        const site = website({});
        for (const outside of [async () => null, async () => Promise.reject(new Error("down")), async () => new Response("Just a moment...", { status: 403, headers: { "cf-mitigated": "challenge" } }), async () => new Response("", { status: 403, headers: { "x-vercel-mitigated": "challenge" } })]) {
            const down: Website = { ...site.able, outside };
            expect((await site.answer("GET", "/pricing", {}, { website: down })).text).toBe(ITSELF);
            for (const [method, target] of [["GET", "/api/users"], ["GET", "/backup.sql"], ["GET", "/pricing?x='"], ["POST", "/pricing"], ["POST", "/api/users"]]) {
                expect((await site.answer(method, target, {}, { website: down })).status, target).toBe(503);
            }
        }
        // Its owner is told, once.
        expect(site.said).toHaveLength(1);
        // Next.js could leave out what keeps strangers out, and nobody has seen what it says to them.
        const next = website({}, "next");
        expect((await next.answer("GET", "/pricing", {}, { website: { ...next.able, outside: async () => null } })).status).toBe(503);
        expect((await site.answer("GET", "/pricing", {}, { website: {} })).status).toBe(503);
    });
});
