// Eight situations in which somebody who did nothing is shut out for somebody else, or for a day's work of their own. In each of them whoever did hunt has to stay out:
// a change that lets everybody go is none.

import { expect, it } from "vitest";

import { createMaze, type MazeContext } from "../src/core.js";
import { ENDPOINT, fakeMaze, mazeCalls, OTHER_TRICKS, pack, SITE_KEY, visit, warmed } from "./helpers.js";

type Said = Record<string, string>;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const TRICKS = ["/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd", ...OTHER_TRICKS];
const CHROME: Said = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
const FIREFOX: Said = { ...CHROME, "user-agent": "Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0" };
const [PYTHON, AXIOS, JAVA, NO_NAME, APP]: Said[] = ["python-requests/2.32", "axios/1.7.9", "Java-http-client/21.0.1", "", "ShopApp/4.2 (iOS)"].map((name) => ({ "user-agent": name }));

let nth = 0;
/** Another address every time. */
const anywhere = () => `198.${18 + Math.floor(nth / 62_500)}.${Math.floor(nth / 250) % 250}.${1 + (nth++ % 250)}`;
const random = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/[+/=]/g, "a");
/** So many of something, one after the other. */
async function each<T, R>(all: T[], work: (one: T, nth: number) => Promise<R>): Promise<R[]> {
    const done: R[] = [];
    for (const [at, one] of all.entries()) {
        done.push(await work(one, at));
    }
    return done;
}
const many = (count: number) => Array.from({ length: count }, (_, at) => at);

interface Asked {
    method: string;
    pathname: string;
    cookies: Map<string, string>;
    bearer: string;
    body: Said;
}
type Website = (asked: Asked) => Response;
/** What a website answers, with the cookies that it hands out along with that. */
const answer = (status: number, what: unknown = {}, cookies: string[] = [], type = "application/json") =>
    new Response(JSON.stringify(what), { status, headers: [["content-type", type], ...cookies.map((pair) => ["set-cookie", `${pair}; Path=/; HttpOnly`] as [string, string])] });
const page = (cookies: string[] = []) => answer(200, "a page", cookies, "text/html");

/** A website with the plugin in it, on a platform that says how the website answered. heard is what the service passes on that another copy said: by which names it knows whom it caught. */
function start(website: Website, heard: { logins: string[]; marks: string[] } = { logins: [], marks: [] }) {
    const clock = { at: Date.now() };
    const maze = fakeMaze(pack({ doors: { knows: true }, ...heard }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const make = () => warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock.at, warn: () => undefined }));
    let plugin = make();
    const itself = (address: string, method = "GET", headers = new Headers(), body = "{}") => {
        const pairs = (headers.get("cookie") ?? "").split("; ").map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)] as [string, string]);
        return website({ method, pathname: address.split("?")[0], cookies: new Map(pairs), bearer: (headers.get("authorization") ?? "").replace("Bearer ", ""), body: JSON.parse(body) as Said });
    };
    async function ask(from: string, address: string, headers: Said, sent?: Said) {
        clock.at += 20;
        const [method, body] = sent === undefined ? ["GET", undefined] : ["POST", JSON.stringify(sent)];
        const request = visit(address, { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers }, method, body);
        const context: MazeContext = { clientIp: from, answers: true, own: async (pathname) => itself(pathname).status, outside: async (pathname) => itself(pathname) };
        const shown = await plugin.handle(request, context);
        const given = shown ?? itself(address, method, new Headers(headers), body);
        const text = await given.text();
        if (shown === null) {
            const type = given.headers.get("content-type") ?? "";
            await plugin.lookAt(context)?.(given.status, type, text);
            await plugin.answered(request, context, given.status, given.headers.getSetCookie(), false, type);
        }
        return { isStopped: shown !== null, status: given.status, text, cookies: given.headers.getSetCookie().map((line) => line.split(";")[0]) };
    }
    /** Somebody, with whatever keeps their cookies and their token for them. */
    function somebody(headers: Said, at: string | (() => string) = anywhere()) {
        const one = {
            at,
            jar: new Map<string, string>(),
            also: {} as Said,
            async ask(address: string, sent?: Said) {
                const cookie = [...one.jar].map((pair) => pair.join("=")).join("; ");
                const got = await ask(typeof one.at === "string" ? one.at : one.at(), address, { ...headers, ...one.also, ...(cookie === "" ? {} : { cookie }) }, sent);
                got.cookies.forEach((pair) => one.jar.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)));
                return got;
            },
            /** Whoever is shown the website signed out has no token any more. A cookie their browser sends along still. */
            async signsIn(email: string) {
                delete one.also.authorization;
                one.takes((await one.ask("/api/login", { email, password: "right" })).text);
            },
            /** Goes on with the token in an answer, where there is one. */
            takes(text: string) {
                const { token } = JSON.parse(text) as Said;
                one.also = token === undefined ? one.also : { ...one.also, authorization: `Bearer ${token}` };
            },
            isIn: async (address = "/api/orders") => (await one.ask(address)).status === 200,
            hunts: () => each(TRICKS, (trick) => one.ask(trick)),
            /** Somebody else, somewhere else, who has all that this one shows. */
            robbedBy(by: Said) {
                const thief = somebody(by);
                [thief.jar, thief.also] = [new Map(one.jar), { ...one.also }];
                return thief;
            },
            /** Sends a cookie before all others, as browsers do with the oldest. */
            sendsFirst(name: string) {
                one.jar = new Map([...one.jar].sort(([a], [b]) => Number(b === name) - Number(a === name)));
            },
        };
        return one;
    }
    /** The website turns away whoever shows nothing, and that was seen. */
    const refuses = () => each(["/api/orders", "/api/orders/77"], (address) => somebody(FIREFOX).ask(address));
    const told = (what: "login" | "mark") => mazeCalls(maze).flatMap(({ body }) => (typeof body?.[what] === "string" ? [body[what]] : []));
    return { website, clock, somebody, refuses, /** What the service hears of whoever was caught. */ says: () => ({ logins: told("login"), marks: told("mark") }), /** A new version of the website goes up. */ restart: () => void (plugin = make()) };
}
type Somebody = ReturnType<ReturnType<typeof start>["somebody"]>;
const areIn = (all: Somebody[]) => each(all, (one) => one.isIn());

interface Way {
    /** What comes with a sign-in, beside the session. */
    second?: (email: string, has: Map<string, string>) => string[];
    /** Whether the session is another one after every answer. */
    rolls?: boolean;
    /** Whether whoever has a number keeps it when they sign in, as with PHP's own sessions. */
    keepsNumber?: boolean;
    /** Whether whoever comes by without one is handed a cookie. */
    greets?: boolean;
}
/** A shop that goes by a cookie. */
function shop({ second = () => [], rolls = false, keepsNumber = false, greets = false }: Way = {}): Website {
    const sessions = new Map<string, string>();
    return ({ method, pathname, cookies, body }) => {
        const [had, next] = [cookies.get("session") ?? "", random()];
        const me = sessions.get(had);
        if (pathname === "/api/login") {
            const number = keepsNumber && had !== "" ? had : next;
            sessions.set(number, body.email);
            return answer(200, {}, [...(number === had ? [] : [`session=${number}`]), ...second(body.email, cookies)]);
        }
        if (pathname === "/api/orders") {
            sessions.set(next, me ?? "");
            return me === undefined ? answer(401) : answer(200, { of: me }, rolls ? [`session=${next}`] : []);
        }
        return method === "POST" ? answer(200) : page([...(greets && !cookies.has("visit") ? [`visit=${random()}`] : []), ...(keepsNumber && had === "" ? [`session=${next}`] : [])]);
    };
}
/** An API that goes by a token, asks whether somebody is signed in, and not whose order it is. Whoever is signed in is made another token for the asking, for themselves or for somebody else. */
function api(): Website {
    const tokens = new Map<string, string>();
    return ({ pathname, bearer, body }) => {
        const [me, token] = [tokens.get(bearer), random()];
        if (pathname === "/api/login" || (pathname === "/api/token" && me !== undefined)) {
            tokens.set(token, body.email ?? body.for);
            return answer(200, { token });
        }
        return /^\/api\/(?:token|orders)/.test(pathname) ? answer(me === undefined ? 401 : 200, { of: me }) : page();
    };
}

it("1. a cookie that several people have makes nobody of them one of the others", async () => {
    // The company's cookie comes with the session. After a restart nobody knows any more that it was handed to several.
    const companies = new Map<string, string>();
    const companyOf = (email: string) => companies.get(email.split("@")[1]) ?? companies.set(email.split("@")[1], crypto.randomUUID()).get(email.split("@")[1]);
    for (const rolls of [false, true]) {
        const site = start(shop({ rolls, second: (email) => [`company=${companyOf(email)}`] }));
        const [ana, bob, carl] = [site.somebody(CHROME), site.somebody(FIREFOX), site.somebody(PYTHON)];
        await ana.signsIn("ana@acme.test");
        await bob.signsIn("bob@acme.test");
        site.restart();
        const others = await each(many(4), async (one) => {
            const other = site.somebody(CHROME);
            await other.signsIn(`somebody@company-${one}.test`);
            return other;
        });
        // One of them has only lost their session: the company's cookie they have still.
        await others[0].signsIn("somebody@company-0.test");
        await carl.signsIn("carl@acme.test");
        carl.sendsFirst("company");
        expect(await areIn([ana, bob, carl]), "nobody did anything yet").toEqual([true, true, true]);
        await carl.hunts();
        await carl.ask("/pricing?x=1");
        expect.soft(await areIn([ana, bob, carl]), `sessions that change with every answer: ${rolls}`).toEqual([true, true, false]);
        await ana.signsIn("ana@acme.test");
        expect.soft(await ana.isIn(), "she signed in anew").toBe(true);
        // Another copy of the website hears of him, and not of the company.
        const copy = start(site.website, site.says());
        const dora = copy.somebody(CHROME);
        await dora.signsIn("dora@acme.test");
        const there = Object.assign(copy.somebody(APP), { jar: new Map(carl.jar) });
        expect.soft(await areIn([dora, there]), `on another copy, sessions that change: ${rolls}`).toEqual([true, false]);
        // A company that he makes up beside his session is no way out for whoever was caught.
        carl.jar.set("company", crypto.randomUUID());
        expect.soft(await carl.isIn(), "with a made-up company").toBe(false);
    }
    // The same for everybody, signed as Express and Rails do it. Nobody hunts: three of forty each open one link that is odd.
    const site = start(shop({ rolls: true, second: () => ["role=s%3Acustomer.q8Jx2LmZ0vYw7Kc4RtB1nHs6PdFg3Ue5AiOo9TzXyVw"] }));
    const customers = many(40).map((one) => site.somebody({ ...CHROME, "user-agent": `${CHROME["user-agent"]} v${one}` }));
    await each(customers, (one, at) => one.signsIn(`customer-${at}@mail.test`));
    site.restart();
    await site.somebody(CHROME).signsIn("first@mail.test");
    await areIn(customers);
    await each(TRICKS, async (trick, at) => {
        customers[at].also = { "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
        await customers[at].ask(trick.replace("/pricing", `/news-${"abc"[at]}`));
        customers[at].also = {};
    });
    expect.soft((await areIn(customers)).filter((isIn) => !isIn), "customers who are shut out").toHaveLength(0);
});

it("2. a cookie that a cache hands to many stops no more than the first few of them", async () => {
    // Nobody can tell whether a cookie came to one or to all before it was seen in several places: the first three are stopped still.
    for (const [kind, headers] of [["browsers", CHROME], ["the shop's app", APP]] as [string, Said][]) {
        for (const isFirstSignedIn of [false, true]) {
            const site = start(shop({ greets: true }));
            await each(many(5), () => site.somebody(FIREFOX).ask("/"));
            // Whoever asks first is handed the cookie that the cache keeps with the page. A scanner reads that page like anybody, and then tries something.
            const first = site.somebody(CHROME);
            await (isFirstSignedIn ? first.signsIn("first@mail.test") : undefined);
            await first.ask("/");
            const inCache = first.jar.get("visit") ?? "";
            const scanner = site.somebody(PYTHON);
            scanner.jar.set("visit", inCache);
            await scanner.ask(TRICKS[0]);
            await scanner.ask("/pricing?x=1");
            // On a small website one comes by in five minutes. The first of them has neighbours behind the same address of a mobile network, with the same app and no such cookie.
            const [carrier, neighbour] = [anywhere(), anywhere()];
            const stopped = await each(many(40), async (one) => {
                site.clock.at += 5 * MINUTE;
                const customer = site.somebody(headers, one === 0 ? carrier : anywhere());
                customer.jar.set("visit", inCache);
                await customer.ask("/pricing");
                return (await customer.ask("/api/contact", { text: "Hello" })).isStopped;
            });
            const what = `${kind}, first asked for by somebody signed in: ${isFirstSignedIn}`;
            expect.soft(stopped.filter(Boolean).length, what).toBeLessThanOrEqual(3);
            const beside = await each([carrier, neighbour], (at) => site.somebody(headers, at).ask("/api/contact", { text: "Hello" }));
            expect.soft(beside.map(({ isStopped }) => isStopped), `${what}, whoever is beside them`).toEqual([false, false]);
            expect.soft((await scanner.ask("/api/contact", { text: "Hello" })).isStopped, "the scanner").toBe(true);
        }
    }
});

it("3. whoever works through the orders of a small company is not stopped at the eleventh", async () => {
    /** Each opens so many orders of their own, one in twenty seconds, and signs in once more at the end. */
    const work = async (site: ReturnType<typeof start>, all: Somebody[], orders: number) => {
        const got = await each(many(orders * all.length), async (one) => {
            site.clock.at += 20_000;
            return all[one % all.length].isIn(`/api/orders/${3000 + one}`);
        });
        await all[0].signsIn("one@shop.test");
        return [got.filter((isIn) => !isIn).length, await all[0].isIn()];
    };
    const server = anywhere();
    for (const [what, at] of [["a front end with one address", server], ["a front end with another address every time", anywhere]] as [string, string | (() => string)][]) {
        const site = start(api());
        await site.refuses();
        const employee = site.somebody(AXIOS, at);
        await employee.signsIn("one@shop.test");
        expect.soft(await work(site, [employee], 16), what).toEqual([0, true]);
    }
    for (const [what, headers] of [["a program in .NET, which says no name", NO_NAME], ["one in Java", JAVA]] as [string, Said][]) {
        const site = start(api());
        const tills = many(4).map(() => site.somebody(headers));
        await each(tills, (till) => till.signsIn("one@shop.test"));
        expect.soft(await work(site, tills, 8), `four tills with one account, ${what}`).toEqual([0, true]);
    }
    // Something that reads other people's orders gets ten, wherever it comes from. Whoever signs in for every one begins anew each time: that is in docs/limits.md, because nobody can tell them
    // from the tills of a shop with one account.
    for (const [isAnew, orders] of [[false, 10], [true, 30]] as [boolean, number][]) {
        const site = start(api());
        const eve = site.somebody(PYTHON, anywhere);
        await eve.signsIn("eve@mail.test");
        const got = await each(many(30), async (one) => {
            await (isAnew ? eve.signsIn("eve@mail.test") : undefined);
            return eve.isIn(`/api/orders/${3000 + one}`);
        });
        expect.soft(got.filter(Boolean), `signs in for every one: ${isAnew}`).toHaveLength(orders);
    }
});

it("4. in an office with one browser nobody is held for a colleague, though all of them show the same key or the same choice of cookies", async () => {
    const CHOICE = "eyJhbmFseXRpY3MiOnsic3RhdHVzIjoiZ3JhbnRlZCJ9LCJtYXJrZXRpbmciOnsic3RhdHVzIjoiZ3JhbnRlZCJ9fQ";
    for (const [what, also, jar] of [["the key of the app", { "x-api-key": random() }, []], ["that they agreed to cookies", {}, [["_choices", CHOICE]]]] as [string, Said, [string, string][]][]) {
        const site = start(shop({ greets: true }));
        const office = anywhere();
        const [eve, ...colleagues] = many(6).map(() => Object.assign(site.somebody(CHROME, office), { also, jar: new Map(jar) }));
        await each(colleagues, async (one, at) => [await one.signsIn(`colleague-${at}@acme.test`), await one.isIn()]);
        site.clock.at += 30 * MINUTE;
        await eve.signsIn("eve@acme.test");
        await eve.hunts();
        expect.soft(await areIn([eve, ...colleagues]), what).toEqual([false, true, true, true, true, true]);
        // Nor is any of them known by something for the rest of the day.
        await each(colleagues, (one) => one.ask("/pricing?x=1"));
        site.clock.at += 2 * HOUR;
        colleagues.forEach((one) => (one.at = anywhere()));
        expect.soft(await areIn(colleagues), `${what}, at home`).toEqual([true, true, true, true, true]);
    }
});

it("5. guests beside something that hunts in a browser are free after the hour, and whoever sits at that computer then is as well", async () => {
    const site = start(shop({ greets: true }));
    await each(many(5), () => site.somebody(FIREFOX).ask("/"));
    const office = anywhere();
    const [eve, ...guests] = many(6).map(() => site.somebody(CHROME, office));
    await eve.hunts();
    await eve.ask("/pricing?x=1");
    await each(guests, (one) => one.ask("/pricing?colour=red"));
    site.clock.at += HOUR + MINUTE;
    const stopped = await each([eve, ...guests], async (one) => {
        one.at = anywhere();
        return (await one.ask("/api/contact", { text: "Hello" })).isStopped;
    });
    expect(stopped).toEqual([false, false, false, false, false, false]);
});

it("6. whoever signs in anew is in, though a thief had what they showed before", async () => {
    const device = (_: string, has: Map<string, string>) => (has.has("device") ? [] : [`device=${random()}`]);
    for (const [what, way, isThief] of [
        ["a cookie for the device, and a script", { second: device }, PYTHON],
        ["a cookie from the first visit, and a browser", { greets: true }, FIREFOX],
        ["a session that keeps its number, and a script", { keepsNumber: true }, PYTHON],
    ] as [string, Way, Said][]) {
        const site = start(shop(way));
        await each(many(5), async (one) => {
            const other = site.somebody(FIREFOX);
            await other.ask("/");
            await other.signsIn(`other-${one}@mail.test`);
        });
        const ana = site.somebody(CHROME);
        await ana.ask("/");
        await ana.signsIn("ana@mail.test");
        const thief = ana.robbedBy(isThief);
        await thief.hunts();
        await thief.ask("/pricing?x=1");
        // She may be shut out with the thief: nobody can tell whose doing that was. Then she signs in.
        await ana.isIn();
        await ana.signsIn("ana@mail.test");
        expect.soft(await areIn([ana, thief]), what).toEqual([true, false]);
        // Her child signs in on the same computer.
        ana.jar.delete("session");
        await ana.signsIn("child@school.test");
        expect.soft(await ana.isIn(), `${what}: another person on the same computer`).toBe(true);
    }

    // A sign-in service that knows her still hands her a token of the same sign-in ("sid"). Whoever stole what renews her token gets the very same.
    const in64 = (what: unknown) => btoa(JSON.stringify(what)).replace(/=/g, "");
    const good = new Set<string>();
    const site = start(({ pathname, bearer }) => (pathname === "/api/orders" ? answer(good.has(bearer) ? 200 : 401) : page()));
    const tokenFor = (who: string, sid: string) => {
        const at = Math.floor(site.clock.at / 1000);
        const token = `${in64({ alg: "HS256", typ: "JWT" })}.${in64({ iss: "https://sign-in.example", sub: `${who}-1`, sid, iat: at, exp: at + 300 })}.${random()}`;
        good.add(token);
        return JSON.stringify({ token });
    };
    await site.refuses();
    await each(["ben", "cleo", "dora"], async (who) => {
        const other = site.somebody(FIREFOX);
        other.takes(tokenFor(who, crypto.randomUUID()));
        await other.isIn();
    });
    const [ana, sid] = [site.somebody(CHROME), crypto.randomUUID()];
    ana.takes(tokenFor("ana", sid));
    await ana.isIn();
    await ana.robbedBy(PYTHON).hunts();
    site.clock.at += MINUTE;
    ana.takes(tokenFor("ana", sid));
    expect.soft(await ana.isIn(), "by a sign-in service that knows her still").toBe(true);
});

it("7. somebody whose password was stolen stays in, though the front end asks for her from another address every time", async () => {
    const site = start(api());
    await site.refuses();
    const customers = many(5).map(() => site.somebody(AXIOS, anywhere));
    await each(customers, async (one, at) => [await one.signsIn(`customer-${at}@mail.test`), await one.isIn()]);
    const thief = site.somebody(PYTHON, anywhere);
    await thief.signsIn("customer-0@mail.test");
    await thief.hunts();
    expect.soft(await areIn(customers)).toEqual([true, true, true, true, true]);
    await customers[0].signsIn("customer-0@mail.test");
    expect.soft(await customers[0].isIn(), "she signed in anew").toBe(true);
    await thief.signsIn("customer-0@mail.test");
    // Nobody can tell the two of them apart by that. Until they hunt again, both are in.
    expect.soft(await thief.isIn(), "and so did the thief").toBe(true);
    await thief.hunts();
    expect.soft([await thief.isIn(), await customers[0].isIn()], "who hunts again is out again, and she is not").toEqual([false, true]);
});

it("8. a token that somebody made for another is held for that one alone", async () => {
    for (const [what, maker, headers] of [["a customer, and three partners of hers", CHROME, [PYTHON, APP, FIREFOX]], ["a server that signs in itself, and three customers in the app", AXIOS, [APP, APP, APP]]] as [string, Said, Said[]][]) {
        const site = start(api());
        await site.refuses();
        await each(many(3), (one) => site.somebody(FIREFOX).signsIn(`other-${one}@mail.test`));
        const itself = site.somebody(maker);
        await itself.signsIn("maker@mail.test");
        const others = await each(headers, async (by, at) => {
            const other = site.somebody(by);
            other.takes((await itself.ask("/api/token", { for: `other-${at}@mail.test` })).text);
            return other;
        });
        expect(await areIn([itself, ...others]), what).toEqual([true, true, true, true]);
        // The first of them is caught, somewhere else.
        others[0].at = anywhere();
        await others[0].hunts();
        expect.soft(await areIn([itself, ...others]), what).toEqual([true, false, true, true]);
    }
});
