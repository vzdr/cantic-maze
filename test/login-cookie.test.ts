// The cookie that says who is logged in, by the owner's own word (loginCookies, CANTIC_LOGIN_COOKIE): where the plugin never sees somebody sign in, because that goes around it or somebody else's
// login page does it. Whoever does something with such a login is held by it, wherever they show it next. Nobody is let off for one: whether it is worth anything only the website can say.

import { afterEach, describe, expect, it, vi } from "vitest";

import { withMaze } from "../src/cloudflare.js";
import { createMaze, type MazeContext, type MazeOptions, type Pack } from "../src/core.js";
import { mazeFirst } from "../src/next.js";
import { ENDPOINT, fakeMaze, mazeCalls, onNode, OTHER_TRICKS, pack, settled, sha256, SITE_KEY, shut, visit, warmed } from "./helpers.js";

type Said = Record<string, string>;
const TRICK = "/pricing?ref=..%2F..%2F..%2Fetc%2Fpasswd";
const TRICKS = [TRICK, ...OTHER_TRICKS];
const PYTHON: Said = { "user-agent": "python-requests/2.32" };
const CHROME: Said = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
const SAFARI: Said = { ...CHROME, "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15" };
const [OFFICE, HOME, AWAY] = ["203.0.113.77", "198.51.100.5", "192.0.2.88"];
/** What somebody else's login page handed them. The plugin was never there. */
const [LUIS, ANA] = ["Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3", "Hf5Js8Dk2Pa6Ge9Tu1Xo4Zm7"];
const as = (login: string, name = "session"): Said => ({ cookie: `theme=dark; ${name}=${login}` });

interface Way {
    list?: Partial<Pack>;
    options?: Partial<MazeOptions>;
    /** Gives the session that takes the place of the one that was shown, on a website that hands out another one with every answer. */
    renews?: (session: string) => string;
}

/** A website that knows two people by their session, and the plugin in front of it. */
function site({ list = {}, options = {}, renews }: Way = {}) {
    const clock = { at: Date.now() };
    const maze = fakeMaze(pack({ doors: { knows: true }, logins: [], lets: true, ...list }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock.at, warn: vi.fn(), loginCookies: ["session"], ...options }));
    const sessions = new Map([[LUIS, "luis"], [ANA, "ana"]]);
    const website = (headers: Headers) => {
        const session = /session=([^;]+)/.exec(headers.get("cookie") ?? "")?.[1] ?? "";
        const who = sessions.get(session);
        const next = who === undefined ? "" : (renews?.(session) ?? "");
        if (next !== "" && who !== undefined) {
            sessions.set(next, who);
        }
        return new Response(who ?? "a stranger", { headers: [["content-type", "text/html"], ...(next === "" ? [] : [["set-cookie", `session=${next}; Path=/; HttpOnly`] as [string, string]])] });
    };
    /** Who the website takes them for, and the session that they have after that. */
    async function comes(from: string, headers: Said, path = "/account") {
        clock.at += 20;
        const request = visit(path, headers);
        const context: MazeContext = { clientIp: from, answers: true, own: async () => 200, outside: async () => website(new Headers()) };
        const shown = await plugin.handle(request, context);
        const answer = shown ?? website(request.headers);
        const cookies = answer.headers.getSetCookie();
        if (shown === null) {
            await plugin.answered(request, context, answer.status, cookies, false, "text/html");
        }
        return { text: await answer.text(), session: /^session=([^;]+)/.exec(cookies[0] ?? "")?.[1] };
    }
    const sees = async (from: string, headers: Said, path?: string) => (await comes(from, headers, path)).text;
    const hunts = async (from: string, headers: Said) => {
        for (const trick of TRICKS) {
            await sees(from, headers, trick);
        }
    };
    const told = () => mazeCalls(maze).map(({ body }) => body ?? {});
    return { comes, sees, hunts, told, clock, maze, sessions };
}

describe("whoever was caught with a login that the plugin never saw being handed out", () => {
    it("is held by it wherever they show it next, in whatever browser or program", async () => {
        const { sees, hunts } = site();
        expect(await sees(OFFICE, { ...CHROME, ...as(LUIS) })).toBe("luis");
        await hunts(OFFICE, { ...CHROME, ...as(LUIS) });
        for (const [from, headers] of [[OFFICE, CHROME], [OFFICE, SAFARI], [HOME, SAFARI], [AWAY, PYTHON], [AWAY, { "user-agent": "" }]] as [string, Said][]) {
            expect(await sees(from, { ...headers, ...as(LUIS) }), `${from} ${headers["user-agent"]}`).toBe("a stranger");
        }
        // Another login there is somebody else's.
        expect(await sees(HOME, { ...SAFARI, ...as(ANA) })).toBe("ana");
    });

    it("was let through under another name before its owner said which cookie that is", async () => {
        const { sees, hunts } = site({ options: { loginCookies: undefined } });
        await hunts(OFFICE, { ...CHROME, ...as(LUIS) });
        expect(await sees(OFFICE, { ...CHROME, ...as(LUIS) })).toBe("a stranger");
        expect(await sees(HOME, { ...SAFARI, ...as(LUIS) })).toBe("luis");
    });

    it("is known by a digest that the website's own code puts in its place as well as by the thing itself", async () => {
        const { hunts, sees, sessions } = site();
        const digest = await sha256(`a salt of their own ${LUIS}`);
        sessions.set(digest, "luis");
        await hunts(OFFICE, { ...CHROME, ...as(digest) });
        expect(await sees(HOME, { ...SAFARI, ...as(digest) })).toBe("a stranger");
    });

    it("is known at the other copies of the plugin by a name that says nothing of it", async () => {
        const first = site();
        await first.hunts(OFFICE, { ...CHROME, ...as(LUIS) });
        const names = [...new Set(first.told().map(({ login }) => login).filter((login) => login !== undefined))];
        expect(names).toEqual([expect.stringMatching(/^[0-9a-f]{16}$/)]);
        expect(JSON.stringify(first.maze.calls)).not.toContain(LUIS);
        const second = site({ list: { logins: names as string[] } });
        expect(await second.sees(AWAY, { ...SAFARI, ...as(LUIS) })).toBe("a stranger");
        expect(await second.sees(AWAY, { ...SAFARI, ...as(ANA) })).toBe("ana");
        const unnamed = site({ list: { logins: names as string[] }, options: { loginCookies: [] } });
        expect(await unnamed.sees(AWAY, { ...SAFARI, ...as(LUIS) }), "whatever is held there is held here, whoever said so").toBe("a stranger");
    });

    it("stays held where the website hands out another one with every answer", async () => {
        let nth = 0;
        const { comes, hunts, sees } = site({ renews: () => `r${++nth}Qw8Er5Ty2Ui9Op3As6Df1Gh${nth}` });
        let session = LUIS;
        const were = [session];
        for (let time = 0; time < 5; time++) {
            session = (await comes(OFFICE, { ...CHROME, ...as(session) })).session ?? "";
            were.push(session);
        }
        await hunts(OFFICE, { ...CHROME, ...as(session) });
        for (const one of were) {
            expect(await sees(HOME, { ...SAFARI, ...as(one) }), one).toBe("a stranger");
        }
        expect(await sees(HOME, { ...SAFARI, ...as(ANA) })).toBe("ana");
    });

    it("may log in anew where a thief had used it, though the plugin does not see that", async () => {
        const { hunts, sees, sessions } = site();
        await hunts(AWAY, { ...PYTHON, ...as(LUIS) });
        expect(await sees(HOME, { ...CHROME, ...as(LUIS) })).toBe("a stranger");
        const anew = "Zx7Cv3Bn9Ma5Sd1Fg8Hj4Kl2";
        sessions.set(anew, "luis");
        expect(await sees(HOME, { ...CHROME, ...as(anew) })).toBe("luis");
        expect(await sees(HOME, { ...CHROME, ...as(LUIS) }), "what the thief has is held as before").toBe("a stranger");
    });

    it("is held for an hour in a browser, and for a day with a program, and is let go with everybody", async () => {
        for (const [headers, minutes] of [[CHROME, 60], [PYTHON, 24 * 60]] as [Said, number][]) {
            const { hunts, sees, clock } = site();
            await hunts(OFFICE, { ...headers, ...as(LUIS) });
            clock.at += (minutes - 1) * 60_000;
            expect(await sees(HOME, { ...SAFARI, ...as(LUIS) })).toBe("a stranger");
            clock.at += 2 * 60_000;
            expect(await sees(HOME, { ...SAFARI, ...as(LUIS) })).toBe("luis");
        }
        const { hunts, sees, clock, maze } = site();
        await hunts(OFFICE, { ...CHROME, ...as(LUIS) });
        maze.packResponse = () => Response.json(pack({ doors: { knows: true }, logins: [], letGo: Math.floor(clock.at / 1000) + 400 }));
        clock.at += 401_000;
        await sees(HOME, CHROME);
        await settled();
        expect(await sees(HOME, { ...SAFARI, ...as(LUIS) })).toBe("luis");
    });
});

describe("nobody is let off for it", () => {
    it("who is held by their address and browser and shows one that was made up", async () => {
        const { hunts, sees } = site();
        await hunts(OFFICE, CHROME);
        for (let time = 0; time < 5; time++) {
            expect(await sees(OFFICE, { ...CHROME, ...as(`m${time}De8Up5Qa2Ws9Ed3Rf6Tg1Yh`) })).toBe("a stranger");
        }
        // Nor for one that was changed for another before they were caught.
        let nth = 0;
        const renewed = site({ renews: () => `r${++nth}Qw8Er5Ty2Ui9Op3As6Df1Gh${nth}` });
        const { session = "" } = await renewed.comes(OFFICE, { ...CHROME, ...as(ANA) });
        expect(session).not.toBe("");
        await renewed.hunts(OFFICE, CHROME);
        expect(await renewed.sees(OFFICE, { ...CHROME, ...as(session) })).toBe("a stranger");
    });

    it("and nobody is held for one that somebody could guess, or for what another website had their browser ask for", async () => {
        for (const login of ["42", "logged-in", "true", "demo-customer-of-the-shop"]) {
            const { hunts, sees, sessions } = site();
            sessions.set(login, "whoever");
            await hunts(OFFICE, { ...CHROME, ...as(login) });
            expect(await sees(HOME, { ...SAFARI, ...as(login) }), login).toBe("whoever");
        }
        const { sees } = site();
        for (const trick of TRICKS) {
            await sees(OFFICE, { ...CHROME, "sec-fetch-site": "cross-site", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image", ...as(LUIS) }, trick);
        }
        expect(await sees(HOME, { ...SAFARI, ...as(LUIS) })).toBe("luis");
    });
});

/** A shop where people log in with Google. Whoever is not logged in has the same in that cookie as everybody else who isn't, where the website says so. */
function shop({ options = {}, list = {}, isInFront = false, forGuests, forAll }: { options?: Partial<MazeOptions>; list?: Partial<Pack>; isInFront?: boolean; forGuests?: string; forAll?: string } = {}) {
    const clock = { at: Date.now() };
    const maze = fakeMaze(pack({ doors: { knows: true }, logins: [], lets: true, takes: ["certain", "shown", "also"], ...list }));
    maze.mazeResponse = () => Response.json({ pass: true });
    const [warned, sessions] = [[] as string[], new Map<string, string>()];
    let nth = 0;
    const draw = () => `Zq${(nth++).toString(36).padStart(4, "0")}Kv7Lm3Xp9Rt5Wb1Yd`;
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock.at, warn: (said) => warned.push(said), loginCookies: ["session"], ...(isInFront ? { kind: "cloudflare" } : {}), ...options }));
    const website = (address: string, cookies: string, method = "GET") => {
        const url = new URL(address, "https://shop.acme-store.com");
        const all = cookies.split(/;\s*/).filter((pair) => pair !== "");
        const shown = all.filter((pair) => pair.startsWith("session=")).map((pair) => pair.slice(8));
        const who = sessions.get(shown.at(-1) ?? "") ?? sessions.get(all.find((pair) => pair.startsWith("remember="))?.slice(9) ?? "");
        const [headers, sets] = [new Headers({ "content-type": "text/html" }), (value: string) => headers.append("set-cookie", `session=${value}; Path=/; HttpOnly`)];
        const said = (status: number, text: string, to = "") => (to !== "" && headers.set("location", to), new Response(text, { status, headers }));
        if (["/auth/google/callback", "/google/return"].includes(url.pathname) && url.searchParams.get("code") !== null) {
            const next = draw();
            sessions.set(next, String(url.searchParams.get("code")).split("-")[0]);
            sets(next);
            return said(302, "", "/account");
        }
        if (url.pathname === "/logout") {
            sessions.delete(shown[0] ?? "");
            sets(forGuests ?? "");
            return said(302, "", "/");
        }
        if (shown.length === 0 && forGuests !== undefined) {
            sets(forGuests);
        }
        if (url.pathname.startsWith("/api/orders/")) {
            return who === undefined ? said(401, "{}") : new Response(JSON.stringify({ number: url.pathname, name: "Eva Ruiz", email: "eva.ruiz@mail.test", phone: "+34 600 000 000" }), { headers: { "content-type": "application/json" } });
        }
        return url.pathname === "/account" ? (who === undefined ? said(302, "", "/login") : said(200, who)) : said(200, `${who ?? "a guest"}${method === "POST" ? " orders" : ""}`);
    };
    const named = forAll === undefined ? "" : `${(options.loginCookies ?? [])[0]}=${forAll}`;
    /** Somebody with cookies of their own, that they come with from wherever they are. */
    function somebody(headers: Said, cookies: string[] = []) {
        const jar = new Map([...(named === "" ? [] : [named]), ...cookies].map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)]));
        async function asks(from: string, path: string, method = "GET", more = "") {
            clock.at += 20;
            const cookie = `${more}${[...jar].map((pair) => pair.join("=")).join("; ")}`;
            const request = visit(path, { ...headers, ...(cookie === "" ? {} : { cookie }) }, method, method === "POST" ? "{}" : undefined);
            const context: MazeContext = { clientIp: from, answers: true, own: async (address) => website(address, "").status, outside: async (address) => website(address, "") };
            const shown = await plugin.handle(request, context);
            const answer = shown ?? website(path, cookie, method);
            const text = await answer.clone().text();
            if (shown === null) {
                await plugin.lookAt(context)?.(answer.status, answer.headers.get("content-type") ?? "", text);
                await plugin.answered(request, context, answer.status, answer.headers.getSetCookie(), false, answer.headers.get("content-type") ?? "", answer.headers.get("location") ?? "");
            }
            for (const line of answer.headers.getSetCookie()) {
                const [, name, value] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
                /;\s*max-age=0/i.test(line) ? jar.delete(name) : jar.set(name, value);
            }
            return { by: shown === null ? "website" : "plugin", status: answer.status, text, lines: answer.headers.getSetCookie(), keeps: answer.headers.get("cache-control") };
        }
        const logsIn = async (from: string, name: string, at = "/auth/google/callback") => asks(from, `${at}?code=${name}-4%2F0AfJohXnPq&state=x1y2z3`);
        const sees = async (from: string) => (await asks(from, "/account")).text;
        return { jar, asks, logsIn, sees };
    }
    return { somebody, clock, maze, warned, sessions, draw, told: () => mazeCalls(maze).map(({ body }) => body ?? {}) };
}
const EDGE: Said = { ...CHROME, "user-agent": `${CHROME["user-agent"]} Edg/143.0.0.0` };
const FIREFOX: Said = { ...CHROME, "user-agent": "Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0" };
const IPHONE: Said = { ...CHROME, "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1" };
const ANYONES = "eyJwYXNzcG9ydCI6e319MDk4";

describe("something in it that is no login", () => {
    it("is what whoever comes there is handed, and one who hunts with it is held alone", async () => {
        const { somebody, warned } = shop({ forGuests: ANYONES });
        const guest = somebody(SAFARI);
        expect((await guest.asks(HOME, "/")).text).toBe("a guest");
        expect(guest.jar.get("session")).toBe(ANYONES);
        const script = somebody(PYTHON, [`session=${ANYONES}`]);
        await script.asks(OFFICE, TRICK);
        expect((await guest.asks(HOME, "/orders", "POST")).text).toBe("a guest orders");
        await guest.logsIn(HOME, "eva");
        expect(await guest.sees(HOME)).toBe("eva");
        expect((await script.asks(OFFICE, "/")).by).toBe("plugin");
        expect(warned.filter((said) => said.includes("CANTIC_LOGIN_COOKIE"))).toEqual([]);
    });

    it("is what is left once somebody has logged out, and none of those who had one before is held for another", async () => {
        const { somebody } = shop({ forGuests: ANYONES });
        const people = [SAFARI, CHROME, IPHONE, FIREFOX].map((headers, at) => ({ one: somebody(headers), from: `198.51.100.${at + 1}`, name: `customer${at}` }));
        for (const { one, from, name } of people) {
            await one.logsIn(from, name);
            expect(await one.sees(from)).toBe(name);
        }
        for (const { one, from } of people.slice(0, 3)) {
            await one.asks(from, "/logout");
            expect(one.jar.get("session")).toBe(ANYONES);
        }
        await somebody(PYTHON, [`session=${ANYONES}`]).asks(OFFICE, TRICK);
        for (const { one, from, name } of people.slice(0, 3)) {
            await one.logsIn(from, name);
            expect(await one.sees(from), name).toBe(name);
        }
        expect(await people[3].one.sees(people[3].from), "nor whoever stayed in").toBe("customer3");
    });

    it("is nothing that a login goes on from, wherever that was handed out: what one customer does then costs nobody else theirs", async () => {
        const { somebody } = shop({ forGuests: ANYONES });
        const people = [SAFARI, CHROME, IPHONE, FIREFOX].map((headers, at) => ({ one: somebody(headers), from: `198.51.100.${at + 1}`, name: `customer${at}` }));
        for (const { one, from, name } of people) {
            await one.asks(from, "/");
            expect(one.jar.get("session")).toBe(ANYONES);
            // Nothing in this address says that somebody comes back from signing in.
            await one.logsIn(from, name, "/google/return");
            expect(await one.sees(from)).toBe(name);
        }
        for (const trick of TRICKS) {
            await people[1].one.asks(people[1].from, trick);
        }
        for (const [at, { one, from, name }] of people.entries()) {
            expect((await one.sees(from)) === name, name).toBe(at !== 1);
        }
    });

    it("is not what one person was turned away with, whatever they call themselves", async () => {
        const { somebody, sessions } = shop();
        const login = "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3";
        for (const headers of [SAFARI, CHROME, IPHONE, FIREFOX]) {
            expect((await somebody(headers, [`session=${login}`]).asks(OFFICE, "/account")).status).toBe(302);
        }
        sessions.set(login, "luis");
        for (const trick of TRICKS) {
            await somebody(CHROME, [`session=${login}`]).asks(OFFICE, trick);
        }
        expect((await somebody(EDGE, [`session=${login}`]).asks(AWAY, "/account")).by).toBe("plugin");
    });

    it("is what several were turned away with, until the website takes it once", async () => {
        const { somebody, sessions } = shop();
        for (const [at, headers] of [SAFARI, CHROME, IPHONE].entries()) {
            expect((await somebody(headers, [`session=${ANYONES}`]).asks(`198.51.100.${at + 1}`, "/account")).status).toBe(302);
        }
        await somebody(PYTHON, [`session=${ANYONES}`]).asks(OFFICE, TRICK);
        expect((await somebody(FIREFOX, [`session=${ANYONES}`]).asks(HOME, "/")).by).toBe("website");
        sessions.set(ANYONES, "luis");
        await somebody(FIREFOX, [`session=${ANYONES}`]).asks(HOME, "/api/orders/7");
    });

    it("is what so many have that it can't be one person's, and its owner is told once", async () => {
        const { somebody, warned } = shop({ options: { loginCookies: ["experiment"] }, forAll: "checkout-redesign-2024-variant-b" });
        for (let nth = 1; nth <= 40; nth++) {
            await somebody([SAFARI, CHROME, IPHONE, FIREFOX, EDGE][nth % 5], [`session=${ANA}`]).asks(`198.51.100.${nth}`, "/");
        }
        await somebody(PYTHON).asks(OFFICE, TRICK);
        for (const headers of [SAFARI, CHROME, IPHONE, FIREFOX]) {
            expect((await somebody(headers).asks(HOME, "/orders", "POST")).by).toBe("website");
        }
        expect(warned.filter((said) => said.includes("CANTIC_LOGIN_COOKIE names experiment, and many of your visitors have the very same in it"))).toHaveLength(1);
    });

    it("is noticed on a small website as well, where eighty people come in a day", async () => {
        const { somebody, warned, clock } = shop({ options: { loginCookies: ["tenant"] }, forAll: "acme-holding-spain-2024" });
        for (let nth = 1; nth <= 80; nth++) {
            clock.at += 6 * 60_000;
            await somebody([SAFARI, CHROME, IPHONE, FIREFOX, EDGE][nth % 5]).asks(`198.51.100.${nth}`, "/");
        }
        await somebody(PYTHON).asks(OFFICE, TRICK);
        expect((await somebody(EDGE).asks(HOME, "/orders", "POST")).by).toBe("website");
        expect(warned.filter((said) => said.includes("CANTIC_LOGIN_COOKIE names tenant"))).toHaveLength(1);
    });

    it("is not what one script shows from sixty addresses, or one person from here and there", async () => {
        const { somebody, sessions } = shop();
        const login = "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3";
        sessions.set(login, "luis");
        const script = somebody(PYTHON, [`session=${login}`]);
        for (let nth = 1; nth <= 60; nth++) {
            expect((await script.asks(`198.51.100.${nth}`, "/account")).text).toBe("luis");
        }
        for (const trick of TRICKS) {
            await script.asks("198.51.100.61", trick);
        }
        for (const [headers, from] of [[PYTHON, "198.51.100.62"], [SAFARI, HOME], [CHROME, AWAY]] as [Said, string][]) {
            expect((await somebody(headers, [`session=${login}`]).asks(from, "/account")).by).toBe("plugin");
        }
    });

    it("is said where none that can be used is ever seen", async () => {
        const { somebody, warned } = shop({ options: { loginCookies: ["Session"] } });
        // What only counts visits is no login, and says nothing of the name.
        for (let nth = 0; nth < 600; nth++) {
            await somebody(SAFARI, ["_ga=GA1.2.1234567890.1700000000"]).asks(HOME, "/");
        }
        for (let nth = 0; nth < 499; nth++) {
            await somebody(SAFARI, [`session=${ANA}`]).asks(HOME, "/");
        }
        expect(warned, "each request counts once").toEqual([]);
        for (let nth = 0; nth < 100; nth++) {
            await somebody(SAFARI, [`session=${ANA}`]).asks(HOME, "/");
        }
        expect(warned).toEqual([expect.stringContaining("CANTIC_LOGIN_COOKIE names Session, and none of the last 500 requests with a cookie that could be a login had it. If nobody was logged in, all is well.")]);
    });
});

describe("whoever's login was taken from them", () => {
    it("logs in anew with somebody else's login page, and the thief stays out", async () => {
        for (const isInFront of [false, true]) {
            const { somebody, sessions } = shop({ isInFront });
            const stolen = "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3";
            sessions.set(stolen, "luis");
            const [luis, thief] = [somebody(SAFARI, [`session=${stolen}`]), somebody(PYTHON, [`session=${stolen}`])];
            expect(await luis.sees(HOME)).toBe("luis");
            for (const trick of TRICKS) {
                await thief.asks(OFFICE, trick);
            }
            expect((await luis.asks(HOME, "/account")).text).not.toBe("luis");
            await luis.logsIn(HOME, "luis");
            expect(await luis.sees(HOME)).toBe("luis");
            expect((await luis.asks(HOME, "/orders", "POST")).text).toBe("luis orders");
            expect((await somebody(CHROME, [`session=${stolen}`]).asks(AWAY, "/account")).by).toBe("plugin");
        }
    });

    it("has it forgotten by their browser, and is let in by whatever way there is to log in, whatever that is called", async () => {
        for (const options of [{}, { kind: "cloudflare" }, { kind: "node" }]) {
            for (const [path, method] of [["/google/return?code=luis-4%2F0AfJohXnPq", "GET"], ["/auth/google/callback?code=luis-4%2F0AfJohXnPq", "GET"], ["/auth/google/callback?code=luis-4%2F0AfJohXnPq", "POST"]]) {
                const { somebody, sessions } = shop({ options });
                const stolen = "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3";
                sessions.set(stolen, "luis");
                const [luis, thief] = [somebody(SAFARI, [`session=${stolen}`, "basket=two-chairs"]), somebody(PYTHON, [`session=${stolen}`])];
                for (const trick of TRICKS) {
                    await thief.asks(OFFICE, trick);
                }
                const { lines, keeps } = await luis.asks(HOME, "/");
                expect(lines).toEqual(["session=; Path=/; Max-Age=0; HttpOnly; Secure"]);
                expect(keeps).toMatch(/no-store|private/);
                expect([...luis.jar.keys()], "and nothing else of what they have").toEqual(["basket"]);
                expect((await luis.asks(HOME, "/orders", "POST")).text, "like anybody who comes for the first time").toBe("a guest orders");
                await luis.asks(HOME, path, method);
                expect(await luis.sees(HOME), `${method} ${path}`).toBe("luis");
            }
        }
    });

    it("has it forgotten as the website itself sets it, for its own folder and domain, and only with a page that somebody opens", async () => {
        const its = "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3";
        const maze = fakeMaze(pack({ doors: { knows: true }, logins: [] }));
        maze.mazeResponse = () => Response.json({ pass: true });
        for (const [line, forgets] of [
            ["session=x; Path=/portal; Domain=example.com; HttpOnly", "session=; Path=/portal; Domain=example.com; Max-Age=0; HttpOnly; Secure"],
            ["session=x; HttpOnly; SameSite=Lax", "session=; Path=/; Max-Age=0; HttpOnly; Secure"],
            ["other=x; Path=/other", "session=; Path=/; Max-Age=0; HttpOnly; Secure"],
        ]) {
            const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, warn: vi.fn(), loginCookies: ["session"] }));
            const from = (clientIp: string): MazeContext => ({ clientIp, answers: true, own: async () => 200, outside: async () => new Response("a guest") });
            const signsIn = visit("/portal", SAFARI);
            const context = from("198.51.100.200");
            expect(await plugin.handle(signsIn, context)).toBeNull();
            await plugin.answered(signsIn, context, 200, [line.replace("=x;", `=${ANA};`)], false, "text/html");
            await plugin.handle(visit(TRICK, { ...PYTHON, ...as(its) }), from(OFFICE));
            const asks = async (more: Said, path = "/portal") => (await plugin.handle(visit(path, { ...SAFARI, ...as(its), ...more }), from(HOME)))?.headers.getSetCookie();
            expect(await asks({ "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" }, "/portal/api/me"), "what a page asks for by itself may be answered late").toEqual([]);
            expect(await asks({ "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image" }, "/portal/logo"), "nor with a picture").toEqual([]);
            expect(await asks({}), line).toEqual([forgets]);
        }
    });

    it("is told nothing of the kind where its owner named no cookie: there people sign in with a password, and that works", async () => {
        const { somebody, sessions } = shop({ options: { loginCookies: undefined } });
        const luis = somebody(SAFARI);
        await luis.asks(HOME, "/");
        const its = "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3";
        sessions.set(its, "luis");
        await somebody(PYTHON, [`session=${its}`]).asks(OFFICE, TRICK);
        expect((await somebody(SAFARI, [`session=${its}`]).asks(HOME, "/")).lines).toEqual([]);
    });

    it("sees whole pages and pictures on a server of Node's all along, however often the thief asks for the same", async () => {
        const stolen = "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3";
        const { ask } = await onNode(
            (req, res) => {
                const who = (req.headers.cookie ?? "").includes(`session=${stolen}`) ? "luis" : "a guest";
                if (req.url === "/logo.png") {
                    return void res.writeHead(200, { "content-type": "image/png" }).end("PNG".repeat(100));
                }
                res.writeHead(200, { "content-type": "text/html" }).end(`<h1>The shop, for ${who}</h1>`);
            },
            { options: { loginCookies: ["session"] } },
        );
        const [thief, luis] = [(path: string) => ask(path, { ...PYTHON, "x-forwarded-for": OFFICE, ...as(stolen) }), (path: string, from = HOME) => ask(path, { ...SAFARI, "x-forwarded-for": from, ...as(stolen) })];
        await thief(TRICK);
        for (let time = 0; time < 6; time++) {
            await thief("/");
            const { status, text } = await luis("/", `198.51.100.${20 + time}`);
            expect([status, text], `time ${time}`).toEqual([200, "<h1>The shop, for a guest</h1>"]);
            const picture = await luis("/logo.png", `198.51.100.${40 + time}`);
            expect([picture.status, picture.text, picture.headers["content-type"]]).toEqual([200, "PNG".repeat(100), "image/png"]);
        }
        expect((await luis("/another-page")).headers["set-cookie"], "the next page that the plugin has in hand does it").toEqual(["session=; Path=/; Max-Age=0; HttpOnly"]);
    });

    it("cannot be read by the thief with a word and something made up in an address, nor from anywhere else", async () => {
        for (const options of [{}, { kind: "cloudflare" }, { kind: "node" }]) {
            const { somebody, sessions } = shop({ options });
            const stolen = "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3";
            sessions.set(stolen, "luis");
            await somebody(PYTHON, [`session=${stolen}`]).asks(OFFICE, TRICK);
            for (const [headers, from] of [[CHROME, OFFICE], [SAFARI, AWAY], [PYTHON, AWAY]] as [Said, string][]) {
                for (const path of ["/account", "/account?code=aaaaaaaaaa", "/api/auth/session?key=aaaaaaaaaa", "/login/verify?token=aaaaaaaaaa", "/account/login-history?signature=aaaaaaaaaa", "/logout", "/account/logout"]) {
                    // It shows it anew each time, whatever its browser was told to forget.
                    expect((await somebody(headers, [`session=${stolen}`]).asks(from, path)).text, `${path} ${from}`).not.toContain("luis");
                }
            }
            expect((await somebody(PYTHON, [`session=${stolen}`]).asks(AWAY, "/")).lines, "a program is told nothing of it").toEqual([]);
        }
    });

    it("stays in the browser that did it while that is held, and makes room for what the website hands every guest", async () => {
        const { somebody, sessions } = shop({ options: { loginCookies: ["__Host-session"] } });
        const its = "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3";
        sessions.set(its, "luis");
        const luis = somebody(CHROME, [`__Host-session=${its}`]);
        for (const trick of TRICKS) {
            await luis.asks(OFFICE, trick);
        }
        expect((await luis.asks(OFFICE, "/")).lines.filter((line) => line.includes("Max-Age=0")), "their name is held as well there").toEqual([]);
        expect((await luis.asks(HOME, "/")).lines.filter((line) => line.includes("Max-Age=0"))).toEqual(["__Host-session=; Path=/; Max-Age=0; HttpOnly; Secure"]);
        const guests = shop({ forGuests: ANYONES });
        guests.sessions.set(its, "luis");
        await guests.somebody(PYTHON, [`session=${its}`]).asks(OFFICE, TRICK);
        const victim = guests.somebody(SAFARI, [`session=${its}`]);
        await victim.asks(HOME, "/");
        expect(victim.jar.has("session")).toBe(false);
        expect((await victim.asks(HOME, "/")).by).toBe("website");
        expect(victim.jar.get("session")).toBe(ANYONES);
        await victim.logsIn(HOME, "luis");
        expect(await victim.sees(HOME)).toBe("luis");
    });
});

describe("what its owner says", () => {
    it("holds each of several cookies, here and at the other copies", async () => {
        const [session, remember] = ["Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3", "Hf5Js8Dk2Pa6Ge9Tu1Xo4Zm7"];
        const options = { loginCookies: ["session", "remember"] };
        const first = shop({ options });
        const all = [`remember=${remember}`, `session=${session}`];
        [session, remember].forEach((one) => first.sessions.set(one, "luis"));
        for (const trick of TRICKS) {
            await first.somebody(PYTHON, all).asks(OFFICE, trick);
        }
        for (const cookies of [all, [`remember=${remember}`], [`session=${session}`], [...all].reverse()]) {
            expect((await first.somebody(SAFARI, cookies).asks(HOME, "/account")).by, cookies.join()).toBe("plugin");
        }
        const names = [...new Set(first.told().flatMap(({ login, also }) => [login, ...((also as string[] | undefined) ?? [])]).filter((name) => name !== undefined))] as string[];
        expect(names).toHaveLength(2);
        for (const cookies of [[`remember=${remember}`], [`session=${session}`]]) {
            const second = shop({ options, list: { logins: names } });
            second.sessions.set(remember, "luis");
            expect((await second.somebody(SAFARI, cookies).asks(HOME, "/account")).by).toBe("plugin");
        }
        const older = shop({ options, list: { takes: ["certain"] } });
        await older.somebody(PYTHON, all).asks(OFFICE, TRICK);
        expect(older.told().every((said) => !("also" in said)), "an older service is not told what it does not know").toBe(true);
    });

    it("takes nothing away from what the plugin finds out by itself, and one that was made up hides none", async () => {
        const { somebody, sessions } = shop();
        const login = "Kq7Zp2Vx9Lm4Rt6Yb8Nc1Wd3";
        sessions.set(login, "luis");
        for (const trick of TRICKS) {
            await somebody(PYTHON, [`session=${login}`]).asks(OFFICE, trick);
        }
        for (let nth = 0; nth < 3; nth++) {
            // The website goes by the last one of that name.
            expect((await somebody(SAFARI, [`session=${login}`]).asks(HOME, "/account", "GET", `session=m${nth}De8Up5Qa2Ws9Ed3Rf6Tg1Yh; `)).by).toBe("plugin");
        }
    });

    it("stops no script that reads a customer's own orders", async () => {
        const { somebody, sessions } = shop();
        sessions.set(ANA, "ana");
        const script = somebody(PYTHON, [`session=${ANA}`]);
        for (let order = 1041; order < 1081; order++) {
            expect((await script.asks(HOME, `/api/orders/${order}`)).status, String(order)).toBe(200);
        }
    });
});

describe("the setting for it", () => {
    afterEach(() => vi.unstubAllEnvs());
    const answers = (headers: Headers | Record<string, unknown>) => {
        const cookie = headers instanceof Headers ? headers.get("cookie") : headers.cookie;
        return String(cookie ?? "").includes(LUIS) ? "luis" : "a stranger";
    };

    it("is read in a Cloudflare Worker, on a server of one's own and in Next.js, and takes several names", async () => {
        const maze = () => {
            const made = fakeMaze(pack({ doors: { knows: true }, logins: [] }));
            made.mazeResponse = () => Response.json({ pass: true });
            return made;
        };
        const worker = withMaze({ fetch: maze().fetch, warn: vi.fn(), origin: (request) => new Response(answers(request.headers), { headers: { "content-type": "text/html" } }) });
        const env = { CANTIC_SITE_KEY: SITE_KEY, CANTIC_ENDPOINT: ENDPOINT, CANTIC_LOGIN_COOKIE: "other, session" };
        const atWorker = async (from: string, headers: Said, path = "/account") => (await worker.fetch(visit(path, { ...headers, ...as(LUIS), "cf-connecting-ip": from }), env, { waitUntil: () => undefined })).text();
        await atWorker(HOME, CHROME);
        await settled();
        await atWorker(OFFICE, PYTHON, TRICK);
        expect(await atWorker(HOME, SAFARI)).toBe("a stranger");

        vi.stubEnv("CANTIC_LOGIN_COOKIE", "session");
        const node = await onNode((req, res) => {
            res.setHeader("content-type", "text/html");
            res.end(answers(req.headers));
        });
        await node.ask(TRICK, { ...PYTHON, ...as(LUIS), "x-forwarded-for": OFFICE });
        expect((await node.ask("/account", { ...SAFARI, ...as(LUIS), "x-forwarded-for": HOME })).text).toBe("a stranger");
        expect((await node.ask("/account", { ...SAFARI, ...as(ANA), "x-forwarded-for": HOME })).text).toBe("a stranger");
        await shut(node.server);

        const next = mazeFirst((_request: Request, _event: unknown) => undefined, undefined, { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze().fetch, trustProxy: true, warn: vi.fn() });
        const atNext = async (from: string, headers: Said, path = "/account") => next(visit(path, { ...headers, ...as(LUIS), "x-forwarded-for": from }), { waitUntil: () => undefined });
        await atNext(HOME, CHROME);
        await settled();
        await atNext(OFFICE, PYTHON, TRICK);
        const shown = (await atNext(HOME, SAFARI)) as Response | undefined;
        expect(shown !== undefined && !shown.headers.has("x-middleware-next")).toBe(true);
    });
});
