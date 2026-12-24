import { describe, expect, it } from "vitest";

import { isApi, isPagesDoing, isSignIn, shapeOf, signsOf } from "../src/hunt.js";
import { rules } from "../src/rules.js";
import { CLEAN_ENOUGH, createScales, ROAMING } from "../src/weigh.js";

/** Scales with a clock that can be moved. */
function scales() {
    const clock = { at: 1_000_000_000 };
    return { clock, weigh: createScales(() => clock.at) };
}

const get = (pathname: string, bare = true) => ({ method: "GET", pathname, bare });
const post = (pathname: string, bare = true) => ({ method: "POST", pathname, bare });

/** The answers to a run of requests, the last of which is what the run adds up to. */
function run(weigh: ReturnType<typeof createScales>, visitor: string, asks: ReturnType<typeof get>[], status: number) {
    return asks.map((asked) => weigh.answered(visitor, asked, status));
}

describe("who is doing the asking", () => {
    const browser = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/131", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };

    it("takes a request for a page's own doing when a browser says one of this website's pages made it, or a person went there", () => {
        expect(isPagesDoing(new Headers({ ...browser, "sec-fetch-site": "same-origin" }))).toBe(true);
        expect(isPagesDoing(new Headers({ ...browser, "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" }))).toBe(true);
        // Another website's doing is not this website's pages' doing.
        expect(isPagesDoing(new Headers({ ...browser, "sec-fetch-site": "cross-site" }))).toBe(false);
        expect(isPagesDoing(new Headers({ ...browser, "sec-fetch-site": "same-site" }))).toBe(false);
    });

    it("takes anything else for a program: a script, an app, a scanner, an agent's tools", () => {
        expect(isPagesDoing(new Headers({ "user-agent": "python-requests/2.32" }))).toBe(false);
        expect(isPagesDoing(new Headers({ "user-agent": "Mozilla/5.0 (Macintosh) Chrome/131" }))).toBe(false);
        expect(isPagesDoing(new Headers({ "user-agent": "ShopApp/4.2 iOS" }))).toBe(false);
        expect(isPagesDoing(new Headers())).toBe(false);
    });

    it("is not fooled by a program that says what a browser says, and finds that odd", () => {
        // Only part of what a browser says, or all of it under a name no browser has.
        const half = new Headers({ "user-agent": "Mozilla/5.0 Chrome/131", "sec-fetch-site": "same-origin" });
        const named = new Headers({ "user-agent": "python-requests/2.32", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" });
        for (const headers of [half, named]) {
            expect(isPagesDoing(headers)).toBe(false);
            expect(signsOf({ method: "GET", target: "/api/orders", headers })).toEqual([{ sign: "mask", header: "sec-fetch-site" }]);
        }
        expect(signsOf({ method: "GET", target: "/api/orders", headers: new Headers({ ...browser, "sec-fetch-site": "same-origin" }) })).toEqual([]);
        // A shop's own app shows the shop's pages in a browser of its own, under a name of its own.
        expect(signsOf({ method: "GET", target: "/products", headers: new Headers({ ...browser, "user-agent": "ShopApp/5.1 Android", "sec-fetch-site": "same-origin" }) })).toEqual([]);
    });

    it("knows an address under an API, where a sign-in is sent, and what stands for one record", () => {
        expect(["/api/orders", "/api", "/v2/users", "/graphql", "/rest/x", "/trpc/a.b"].map(isApi)).toEqual([true, true, true, true, true, true]);
        expect(["/", "/pricing", "/apiary", "/versions", "/blog/api-design"].map(isApi)).toEqual([false, false, false, false, false]);
        expect(["/api/login", "/login", "/auth/sign-in", "/api/auth/callback/credentials", "/v1/authenticate/"].map(isSignIn)).toEqual([true, true, true, true, true]);
        expect(["/api/auth/session", "/api/auth/_log", "/oauth/token", "/blog/login-tips", "/api/logins"].map(isSignIn)).toEqual([false, false, false, false, false]);
        expect(shapeOf("/api/orders/1041")).toEqual({ shape: "/api/orders/#", record: "1041" });
        expect(shapeOf("/api/patients/7f3c9a2e-1b4d-4c8a-9e21-5d6f7a8b9c0d/history")).toEqual({ shape: "/api/patients/#/history", record: "7f3c9a2e-1b4d-4c8a-9e21-5d6f7a8b9c0d" });
        expect(shapeOf("/api/orders/latest")).toEqual({ shape: "/api/orders/latest", record: "" });
        expect(shapeOf("/api/v2/doctor/templates")).toEqual({ shape: "/api/v2/doctor/templates", record: "" });
    });
});

describe("what a website tells a program, added up", () => {
    it("counts nothing a program is given, and leaves it alone after enough of that", () => {
        const { weigh, clock } = scales();
        expect(weigh.unproven("app")).toBe(true);
        for (let number = 0; number < CLEAN_ENOUGH - 1; number++) {
            expect(weigh.answered("app", get(`/api/feed/${number}`, false), number % 3 === 0 ? 304 : 200)).toBeNull();
            expect(weigh.unproven("app")).toBe(true);
        }
        expect(weigh.answered("app", post("/api/orders", false), 201)).toBeNull();
        expect(weigh.unproven("app")).toBe(false);
        // For half an hour, and then it is looked at again.
        clock.at += 30 * 60_000;
        expect(weigh.unproven("app")).toBe(true);
    });

    it("takes five different addresses under an API that are not there for walking it", () => {
        const { weigh } = scales();
        const guesses = ["a", "b", "c", "d", "e"].map((name) => get(`/api/${name}`));
        expect(run(weigh, "hunter", guesses, 404)).toEqual([null, null, null, null, "walked"]);
        // The same one asked for over and over is one address.
        const { weigh: other } = scales();
        expect(run(other, "retrying", Array(12).fill(get("/api/gone")), 404).every((sign) => sign === null)).toBe(true);
    });

    it("lets a crawler follow a good many old links to pages that are gone", () => {
        const { weigh } = scales();
        const old = Array.from({ length: rules().enough.missingPages }, (_unused, number) => get(`/blog/old-post-${number}x`));
        const said = run(weigh, "crawler", old, 404);
        expect(said.slice(0, -1).every((sign) => sign === null)).toBe(true);
        expect(said.at(-1)).toBe("walked");
    });

    it("takes being refused at five different addresses with no sign-in, or eight with one, for a hunt", () => {
        const { weigh } = scales();
        const staff = ["stats", "doctors", "users", "billing", "logs", "roles", "keys", "plans"].map((name) => `/api/admin/${name}`);
        expect(run(weigh, "outsider", staff.slice(0, 5).map((path) => get(path)), 401)).toEqual([null, null, null, null, "refused"]);
        // Signed in as somebody who may not: a page of a careless website asks for a few such things too.
        expect(run(weigh, "low", staff.map((path) => get(path, false)), 403)).toEqual([null, null, null, null, null, null, null, "refused"]);
    });

    it("takes ten different records asked for at one address and not given for walking through records", () => {
        const { weigh } = scales();
        const others = Array.from({ length: 10 }, (_unused, number) => get(`/api/patients/${2000 + number}/history`, false));
        const said = run(weigh, "walker", others, 403);
        expect(said.slice(0, 9).every((sign) => sign === null)).toBe(true);
        expect(said[9]).toBe("census");
        // Records that are simply not there are counted the same way, and not as addresses, for something that shows no sign-in.
        const { weigh: other } = scales();
        expect(run(other, "walker", others.map((asked) => ({ ...asked, bare: true })), 404)[9]).toBe("census");
        // A shop's own system looks up fifty articles that are not there yet, and then puts them in. Only
        // something that is given nothing at all is walking.
        const known = Array.from({ length: 60 }, (_unused, number) => get(`/api/products/${3000 + number}`, false));
        const { weigh: system } = scales();
        expect(run(system, "stock", [get("/api/me", false)], 200)).toEqual([null]);
        expect(run(system, "stock", known, 404).every((sign) => sign === null)).toBe(true);
        const { weigh: blind } = scales();
        const walked = run(blind, "walker", known, 404);
        expect([walked.slice(0, 49).every((sign) => sign === null), walked[49]]).toEqual([true, "census"]);
        // Records it is given are nobody's business.
        const { weigh: own } = scales();
        expect(run(own, "app", others, 200).every((sign) => sign === null)).toBe(true);
    });

    it("takes ten wrong sign-ins for hammering the sign-in, however the website says no", () => {
        const { weigh } = scales();
        const said = [401, 401, 400, 422, 403, 429, 401, 401, 401, 401].map((status) => weigh.answered("guesser", post("/api/login"), status));
        expect(said.slice(0, 9).every((sign) => sign === null)).toBe(true);
        expect(said[9]).toBe("sign-in");
        // Sign-ins that are right are nobody's business, however many: a whole office signs in in the morning.
        const { weigh: office } = scales();
        expect(run(office, "office", Array(60).fill(post("/api/login")), 200).every((sign) => sign === null)).toBe(true);
    });

    it("takes what was sent being rejected at six different addresses for a hunt, and one form filled in wrong six times for nothing", () => {
        const { weigh } = scales();
        const writes = ["orders", "profile", "checkout", "coupons", "invites", "signup"].map((name) => post(`/api/${name}`, false));
        expect(run(weigh, "tamperer", writes, 422)).toEqual([null, null, null, null, null, "rejected"]);
        const { weigh: other } = scales();
        expect(run(other, "typing", Array(6).fill(post("/api/signup")), 422).every((sign) => sign === null)).toBe(true);
        // A page that is asked for badly is not a form that is filled in badly.
        const { weigh: pages } = scales();
        expect(run(pages, "browsing", writes.map((asked) => get(asked.pathname.replace("/api", "/pages"))), 400).every((sign) => sign === null)).toBe(true);
    });

    it("adds a little of each together", () => {
        const { weigh } = scales();
        expect(run(weigh, "hunter", ["a", "b", "c"].map((name) => get(`/api/${name}`)), 404).every((sign) => sign === null)).toBe(true);
        expect(run(weigh, "hunter", ["x", "y", "z"].map((name) => get(`/api/admin/${name}`, false)), 403).every((sign) => sign === null)).toBe(true);
        expect(run(weigh, "hunter", [post("/api/one", false), post("/api/two", false)], 400)).toEqual([null, "walked"]);
    });

    it("never takes a website's own server, asking its own API for every visitor, for a hunter", () => {
        const { weigh } = scales();
        // It is given a great deal, at a dozen addresses, and is refused on behalf of visitors who may not have something.
        const used = Array.from({ length: 12 }, (_unused, number) => get(`/api/used-${number}x`, false));
        const refusedAt = Array.from({ length: 35 }, (_unused, number) => get(`/api/gated-${number}x`, false));
        for (let round = 0; round < 5; round++) {
            expect(run(weigh, "server", used, 200).every((sign) => sign === null)).toBe(true);
        }
        expect(run(weigh, "server", refusedAt, 403).every((sign) => sign === null)).toBe(true);
        // A careless page whose server asks for five things its signed-out visitors may not have, among three that anyone may.
        const { weigh: careless } = scales();
        run(careless, "server", ["products", "categories", "banner"].map((name) => get(`/api/${name}`)), 200);
        expect(run(careless, "server", ["me", "cart", "inbox", "prefs", "wishlist"].map((name) => get(`/api/${name}`)), 401).every((sign) => sign === null)).toBe(true);
        // What it is turned away at three times as many addresses as it is served at is a hunter all the same.
        const { weigh: hunter } = scales();
        run(hunter, "hunter", ["orders", "profile", "cart"].map((name) => get(`/api/${name}`, false)), 200);
        const staff = Array.from({ length: 9 }, (_unused, number) => get(`/api/staff-${number}x`, false));
        expect(run(hunter, "hunter", staff, 403)).toEqual([null, null, null, null, null, null, null, null, "refused"]);
    });

    it("never takes a server that passes its visitors' sign-ins on for something guessing sign-ins", () => {
        const { weigh } = scales();
        // Some of what it passes on is right.
        weigh.answered("server", post("/api/login"), 200);
        expect(run(weigh, "server", Array(40).fill(post("/api/login")), 401).every((sign) => sign === null)).toBe(true);
        // And one that does other things besides is no guesser either, however many are wrong.
        const { weigh: busy } = scales();
        run(busy, "server", ["a", "b", "c"].map((name) => get(`/api/${name}`, false)), 200);
        expect(run(busy, "server", Array(40).fill(post("/api/login")), 401).every((sign) => sign === null)).toBe(true);
    });

    it("lets an app read many of its own records and be refused a few", () => {
        const { weigh } = scales();
        run(weigh, "app", Array.from({ length: 20 }, (_unused, number) => get(`/api/orders/${1000 + number}`, false)), 200);
        expect(run(weigh, "app", Array.from({ length: 12 }, (_unused, number) => get(`/api/orders/${5000 + number}`, false)), 403).every((sign) => sign === null)).toBe(true);
        // Asking for what is not there need only outweigh what was found.
        const { weigh: finder } = scales();
        run(finder, "finder", Array.from({ length: 6 }, (_unused, number) => get(`/api/real-${number}x`)), 200);
        expect(run(finder, "finder", ["a", "b", "c", "d", "e", "f"].map((name) => get(`/api/${name}`)), 404)).toEqual([null, null, null, null, null, "walked"]);
    });

    it("forgets what is more than ten minutes old", () => {
        const { weigh, clock } = scales();
        run(weigh, "slow", ["a", "b", "c", "d"].map((name) => get(`/api/${name}`)), 404);
        clock.at += 10 * 60_000 + 1;
        expect(run(weigh, "slow", ["e", "f", "g", "h"].map((name) => get(`/api/${name}`)), 404).every((sign) => sign === null)).toBe(true);
        expect(weigh.answered("slow", get("/api/i"), 404)).toBe("walked");
    });

    it("counts against nobody an address that several different visitors are turned away at", () => {
        const { weigh } = scales();
        // A careless website: every signed-out page asks for these, and every visitor is refused.
        const everybodys = ["me", "cart", "notifications", "settings", "inbox"].map((name) => get(`/api/${name}`));
        expect(run(weigh, "first", everybodys.slice(0, 4), 401).every((sign) => sign === null)).toBe(true);
        expect(run(weigh, "second", everybodys.slice(0, 4), 401).every((sign) => sign === null)).toBe(true);
        expect(run(weigh, "third", everybodys, 401).every((sign) => sign === null)).toBe(true);
        // What the first two were refused before it was known to be ordinary no longer counts either.
        expect(weigh.answered("first", get("/api/inbox"), 401)).toBeNull();
        // Something refused where nobody else is still adds up.
        expect(run(weigh, "hunter", ["a", "b", "c", "d", "e"].map((name) => get(`/api/admin/${name}`)), 401).at(-1)).toBe("refused");
        // The same goes for an address everybody's old copy of a page still asks for.
        for (const visitor of ["first", "second", "third"]) {
            weigh.answered(visitor, get("/api/v1/removed"), 404);
        }
        expect(run(weigh, "fourth", [get("/api/v1/removed"), get("/api/a"), get("/api/b"), get("/api/c"), get("/api/d")], 404).every((sign) => sign === null)).toBe(true);
    });

    it("says a program roams once it has asked for five different pages", () => {
        const { weigh, clock } = scales();
        const said = ["/a", "/b", "/a", "/c", "/d", "/e"].map((page) => weigh.roams("bot", page));
        expect(said).toEqual([false, false, false, false, false, true]);
        expect(ROAMING).toBe(5);
        clock.at += 10 * 60_000 + 1;
        expect(weigh.roams("bot", "/f")).toBe(false);
    });

    it("keeps each visitor's answers to itself, and forgets one that is let go", () => {
        const { weigh } = scales();
        run(weigh, "one", ["a", "b", "c", "d"].map((name) => get(`/api/${name}`)), 404);
        expect(run(weigh, "two", ["a", "b", "c", "d"].map((name) => get(`/api/${name}`)), 404).every((sign) => sign === null)).toBe(true);
        weigh.forget("one");
        expect(weigh.answered("one", get("/api/e"), 404)).toBeNull();
    });

    it("remembers no more than it has room for, however many visitors and addresses there are", () => {
        const { weigh } = scales();
        for (let number = 0; number < 5000; number++) {
            weigh.answered(`visitor-${number}`, get(`/api/x-${number}`), 404);
        }
        // An old visitor made room long ago: it starts again from nothing.
        expect(run(weigh, "visitor-0", ["a", "b", "c", "d"].map((name) => get(`/api/${name}`)), 404).every((sign) => sign === null)).toBe(true);
        for (let number = 0; number < 300; number++) {
            weigh.answered("flooder", get(`/api/flood-${number}`), 200);
        }
        expect(weigh.unproven("flooder")).toBe(false);
    });
});
