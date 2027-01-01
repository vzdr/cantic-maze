// Logins that the website never made. Most of this is about tokens that look a little like one, and are somebody's own.

import { describe, expect, it } from "vitest";

import { longMarkOf, type Thing } from "../src/logins.js";
import { createTokens, tokenOf, tokensIn } from "../src/tokens.js";
import { anywhere, APP, CHROME, type Headers_, in64, jwt, PYTHON, random, shop, type Shop, told, type Way } from "./sessions.js";

const HEAD = { alg: "RS256", typ: "JWT", kid: "key-1" };
const SAYS = { sub: "anna-1", role: "customer", iat: 1_800_000_000, exp: 1_800_000_900 };
const token = (head: object = HEAD, says: object = SAYS, signature = random(48)) => `${in64(head)}.${in64(says)}.${signature}`;
/** The same token with other words in it, or another beginning. */
const changed = (from: string, says: object | null, head?: object) => {
    const [first, second, signature] = from.split(".");
    return [head === undefined ? first : in64(head), says === null ? second : in64(says), signature].join(".");
};
const partsOf = (from: string) => from.split(".").slice(0, 2).map((part) => JSON.parse(atob(part)) as Record<string, unknown>);
/** What anybody writes who wants to be somebody else. */
const asSomebodyElse = (from: string) => changed(from, { ...partsOf(from)[1], sub: "ben-1" });
const unsigned = (from: string, way = "none") => `${in64({ ...partsOf(from)[0], alg: way })}.${in64({ ...partsOf(from)[1], sub: "ben-1" })}.`;

const thing = (text: string, called = ""): Thing => ({ mark: longMarkOf(text), text, called });

/** The website's own, of which three went to others already. */
function known(others = 3) {
    const tokens = createTokens();
    const gives = (text: string, called = "") => (tokens.makes([thing(text, called)], true), text);
    const takes = (text: string, called = "") => (tokens.makes([thing(text, called)], false), text);
    Array.from({ length: others }, (_, nth) => gives(token(HEAD, { ...SAYS, sub: `other-${nth}` })));
    const shows = (hand: string) => (text: string, called = "", login?: number) => tokens.forgedIn(() => [tokenOf(text, called)].filter((one) => one !== null), hand, () => login);
    return { tokens, gives, takes, tool: shows("a tool"), browser: shows("") };
}

describe("a token", () => {
    it("is three parts between dots, and the first two say something", () => {
        const one = token();
        expect(tokenOf(one, "session")).toMatchObject({ isSigned: true, way: "rs256", key: "key-1", names: ["sub", "role", "iat", "exp"], called: "session" });
        expect(tokenOf(unsigned(one), "")).toMatchObject({ isSigned: false, signature: 0, way: "none" });
        expect(tokenOf(token({ typ: "JWT" }), ""), "says nothing of how it is signed").toMatchObject({ isSigned: false });
        for (const none of ["", "a.b.c", random(40), "1.2.3", `${in64(HEAD)}.${in64(SAYS)}`, `${one}.${random(20)}`, `${in64([1])}.${in64(SAYS)}.x`, `${in64(HEAD)}.${btoa("hello")}.x`, `${in64({ a: 1 })}.${in64(SAYS)}.x`, `eyJ.${"é"}.x`, token(HEAD, { much: "x".repeat(9000) })]) {
            expect(tokenOf(none, ""), none.slice(0, 60)).toBeNull();
        }
    });

    it("is the same one in other letters", () => {
        const signature = random(48);
        const says = { ...SAYS, name: "~~~???>>>" };
        const [plain, padded] = [`${in64(HEAD)}.${in64(says)}.${signature}`, `${btoa(JSON.stringify(HEAD))}.${btoa(JSON.stringify(says))}.${signature}`];
        const other = plain.replace(/\+/g, "-").replace(/\//g, "_");
        expect(other).not.toBe(plain);
        const { gives, tool } = known();
        gives(plain);
        for (const same of [padded, other]) {
            expect(tokenOf(same, "")?.signed).toBe(tokenOf(plain, "")?.signed);
            expect(tool(same)).toBeUndefined();
        }
    });

    it("is looked for in cookies and in the headers for that, and nowhere else", () => {
        const [one, two, three] = [token(), token(), token()];
        const shown = tokensIn(new Headers({ cookie: `theme=dark; session=${one}; lang=en`, authorization: `Bearer ${two}`, "x-api-key": three, "x-note": token(), referer: `https://shop.acme-store.com/?token=${token()}` }));
        expect(shown.map(({ mark, called }) => [mark, called])).toEqual([
            [longMarkOf(one), "session"],
            [longMarkOf(two), ""],
            [longMarkOf(three), ""],
        ]);
    });
});

describe("a token that somebody changed", () => {
    it("carries the signature of another one", () => {
        const { gives, tool, browser } = known();
        const own = gives(token());
        for (const shows of [tool, browser]) {
            expect(shows(own)).toBeUndefined();
            expect(shows(asSomebodyElse(own))).toEqual({ mark: longMarkOf(asSomebodyElse(own)), own: longMarkOf(own), login: undefined, isOneOfSeveral: false });
            expect(shows(changed(own, null, { ...HEAD, kid: "key-2" })), "or another beginning").toBeDefined();
        }
    });

    it("is known by whose it was, where the same tool had shown that", () => {
        const { gives, tool } = known();
        const own = gives(token());
        tool(own, "", 7);
        for (const made of [asSomebodyElse(own), unsigned(own), changed(own, null, { ...HEAD, alg: "HS256" })]) {
            expect(tool(made)).toEqual({ mark: longMarkOf(made), own: longMarkOf(own), login: 7, isOneOfSeveral: false });
        }
    });

    it("may be one of several people's whom the same program asks for, and not of one who was given the next", () => {
        const { gives, tool } = known();
        const [own, next, bens] = [{ iat: 1_800_000_000, jti: "a" }, { iat: 1_800_000_600, jti: "b" }, { sub: "ben-1" }].map((other) => gives(token(HEAD, { ...SAYS, ...other })));
        tool(own);
        tool(next);
        expect(tool(asSomebodyElse(next))).toMatchObject({ own: longMarkOf(next), isOneOfSeveral: false });
        tool(bens);
        expect(tool(unsigned(next))).toMatchObject({ isOneOfSeveral: true });
    });

    it("is not signed any more, in whatever letters it says so", () => {
        for (const way of ["none", "None", "NONE", "nOnE", " none ", ""]) {
            const { gives, tool } = known();
            const own = gives(token());
            expect(tool(unsigned(own, way)), "before it showed one").toBeUndefined();
            tool(own);
            expect(tool(unsigned(own, way)), way).toBeDefined();
            expect(tool(`${unsigned(own, way)}${random(20)}`), `${way}, with something in the place`).toBeDefined();
        }
        const { gives, tool } = known();
        const own = gives(token());
        tool(own);
        expect(tool(`${own.split(".").slice(0, 2).join(".")}.`), "the very same without the last part").toBeDefined();
    });

    it("is signed in another way, by whoever took the key that everybody may read for a secret", () => {
        const { gives, tool } = known();
        const own = gives(token());
        tool(own);
        expect(tool(token({ ...HEAD, alg: "HS256" }, { ...SAYS, sub: "ben-1" }))).toBeDefined();
        expect(tool(token({ ...HEAD, alg: "HS512" }, SAYS))).toBeDefined();
    });
});

describe("a token that is somebody's own", () => {
    it("was handed out before the plugin was there", () => {
        const { tool, browser } = known();
        for (const shows of [tool, browser]) {
            expect(shows(token())).toBeUndefined();
        }
    });

    it("comes from a website that puts the same signature under everything", () => {
        const same = random(48);
        const { gives, tool, browser } = known(0);
        const all = ["anna-1", "ben-1", "cleo-1", "dan-1", "eva-1"].map((sub) => token(HEAD, { ...SAYS, sub }, same));
        gives(all[0]);
        expect(browser(all[1]), "made by another copy of the website").toBeUndefined();
        gives(all[1]);
        for (const one of all) {
            expect(tool(one)).toBeUndefined();
            expect(browser(one)).toBeUndefined();
        }
        // It stays so, whatever is handed out from then on.
        Array.from({ length: 5 }, () => gives(token()));
        gives(all[2]);
        expect(browser(all[3])).toBeUndefined();
        expect(tool(all[3])).toBeUndefined();
    });

    it("comes from one that writes a word there, or whose signature somebody in front took away", () => {
        for (const said of ["signature", "SIGNATURE_REMOVED_BY_GOOGLE", "test", "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"]) {
            const { gives, tool, browser } = known();
            gives(token(HEAD, SAYS, said));
            for (const shows of [tool, browser]) {
                expect(shows(token(HEAD, { ...SAYS, sub: "ben-1" }, said)), said).toBeUndefined();
            }
        }
    });

    it("is none of a browser's as long as it is not sure that each signature is another one", () => {
        const { gives, takes, browser } = known(1);
        const own = gives(token());
        expect(browser(asSomebodyElse(own))).toBeUndefined();
        gives(own);
        expect(browser(asSomebodyElse(own)), "the same once more").toBeUndefined();
        const shownOnly = takes(token());
        gives(token());
        expect(browser(asSomebodyElse(own))).toBeDefined();
        expect(browser(asSomebodyElse(shownOnly)), "one that the website was never seen to hand out").toBeUndefined();
    });

    it("needs no signature, where the website gives guests such a one, or takes it", () => {
        for (const how of ["gives", "takes"] as const) {
            const site = known();
            const own = site.gives(token());
            site.tool(own);
            site[how](unsigned(token(), "none"));
            expect(site.tool(unsigned(own)), how).toBeUndefined();
        }
    });

    it("needs none in another place, or for something else", () => {
        const { gives, tool } = known();
        const own = gives(token());
        tool(own, "session");
        expect(tool(unsigned(own), "guest")).toBeUndefined();
        expect(tool(unsigned(own))).toBeUndefined();
        const other = `${in64({ alg: "none" })}.${in64({ cart: 7, sum: 12, currency: "EUR" })}.`;
        expect(tool(other, "session")).toBeUndefined();
        expect(tool(`${in64({ alg: "none" })}.${in64({ sub: "x", device: 1, app: 2, build: 3, model: 4 })}.`, "session")).toBeUndefined();
    });

    it("is signed with another key from today on, or by another service", () => {
        const { gives, tool, browser } = known();
        const own = gives(token());
        tool(own);
        for (const shows of [tool, browser]) {
            expect(shows(token({ ...HEAD, kid: "key-2" }, { ...SAYS, iat: 1_800_000_600 }))).toBeUndefined();
            expect(shows(token({ alg: "ES256", typ: "JWT", kid: "key-3" }, { ...SAYS, iat: 1_800_000_600 }))).toBeUndefined();
            expect(shows(token({ alg: "HS256", typ: "JWT" }, { ...SAYS, iat: 1_800_000_600 })), "a secret, without a name").toBeUndefined();
        }
    });

    it("was made twice by the website, with two signatures", () => {
        const { gives, tool, browser } = known();
        const [one, two] = [gives(token()), gives(token({ ...HEAD, alg: "ES256" }))];
        for (const shows of [tool, browser]) {
            expect(shows(one)).toBeUndefined();
            expect(shows(two)).toBeUndefined();
        }
    });

    it("is one of so many that nobody can remember them all", () => {
        const { gives, tool } = known();
        const first = gives(token());
        for (let nth = 0; nth < 6000; nth++) {
            gives(token(HEAD, { sub: nth }));
        }
        expect(tool(first)).toBeUndefined();
        expect(tool(asSomebodyElse(first))).toBeUndefined();
    });
});

const CURL = { "user-agent": "curl/8.7.1" };
const WAYS: [string, Way][] = [
    ["where the platform says how the website answered", {}],
    ["where the website is asked through the plugin", { isSentThrough: true }],
];
const bearer = (value: string): Headers_ => ({ authorization: `Bearer ${value}` });
const shownIn = ({ authorization = "" }: Headers_) => authorization.replace("Bearer ", "");
/** Every login that the website itself is shown from now on. */
function reachedBy(site: Shop): string[] {
    const [reached, get] = [[] as string[], site.sessions.get.bind(site.sessions)];
    site.sessions.get = (value) => (reached.push(value), get(value));
    return reached;
}
const signsToldOf = (site: Shop) => told(site).flatMap((body) => (body as { tripped?: string[] }).tripped ?? []);

/** Anna, signed in with a token, in the tool that is named or in her browser, at a website where three others had been. */
async function withAToken(way: Way = {}, tool: Headers_ = CURL) {
    const site = shop(way);
    for (const other of ["ben", "cleo", "dan"]) {
        await site.signsIn(anywhere(), other, CHROME, "jwt");
    }
    const from = anywhere();
    const own = await site.signsIn(from, "anna", tool, "jwt");
    return { site, from, own, asks: (headers: Headers_, address = "/api/orders", at = from) => site.ask(at, address, { ...tool, ...headers }) };
}

describe.each(WAYS)("a tool with a login that the website never made, %s", (_, way) => {
    it("is locked out at the first, and what it wrote never reaches the website", async () => {
        const forgeries: [string, (own: string) => string][] = [
            ["other words", asSomebodyElse],
            ["no signature", unsigned],
            ["another way of signing", (own) => changed(own, null, { ...partsOf(own)[0], alg: "HS512" })],
        ];
        for (const [name, forge] of forgeries) {
            const { site, own, asks } = await withAToken(way);
            expect((await asks(own)).by, name).toBe("website");
            const reached = reachedBy(site);
            expect((await asks(bearer(forge(shownIn(own))))).by, name).toBe("plugin");
            expect((await asks(own)).by, `${name}: with its own one too`).toBe("plugin");
            expect((await asks({}, "/pricing")).by, `${name}: and without any`).toBe("plugin");
            expect(reached.filter((value) => value !== ""), name).toEqual([]);
            expect(signsToldOf(site), name).toContain("exploit");
        }
    });

    it("is known wherever it goes on with the login that it began with, and whoever has that in a browser is not", async () => {
        const { site, own, asks } = await withAToken(way);
        await asks(own);
        await asks(bearer(asSomebodyElse(shownIn(own))));
        expect((await site.ask(anywhere(), "/api/orders", { ...PYTHON, ...own })).by).toBe("plugin");
        for (const browser of [CHROME, APP]) {
            expect((await site.ask(anywhere(), "/api/orders", { ...browser, ...own })).status).toBe(200);
        }
        // And nobody else is any the worse for it, in the same kind of tool too.
        const elsewhere = anywhere();
        const ben = await site.signsIn(elsewhere, "ben", CURL, "jwt");
        expect((await site.ask(elsewhere, "/api/orders", { ...CURL, ...ben })).status).toBe(200);
    });

    it("may have been given the one that it began with by another service, whose tokens the website takes", async () => {
        const site = shop(way);
        // A stranger gets nothing there.
        await site.ask(anywhere(), "/api/orders", PYTHON);
        const [from, own] = [anywhere(), token()];
        site.sessions.set(own, "anna");
        const asks = (value: string, at = from, looks: Headers_ = PYTHON) => site.ask(at, "/api/orders", { ...looks, ...bearer(value) });
        expect((await asks(own)).status).toBe(200);
        expect((await asks(asSomebodyElse(own))).by).toBe("plugin");
        for (const at of [from, anywhere()]) {
            expect((await asks(own, at)).by).toBe("plugin");
        }
        expect((await asks(own, anywhere(), CHROME)).status).toBe(200);
    });

    it("may have it in a cookie", async () => {
        const { site, from, own, asks } = await withAToken(way);
        const cookie = (value: string) => ({ cookie: `lang=en; session=${value}` });
        expect((await asks(cookie(shownIn(own)))).status).toBe(200);
        expect((await asks(cookie(unsigned(shownIn(own))))).by).toBe("plugin");
        expect((await site.ask(from, "/pricing", CHROME)).by, "a browser beside it").toBe("website");
    });
});

describe("a browser with logins that the website never made", () => {
    it("is held at the third one, and the same one over and over is one", async () => {
        const { site, from, own, asks } = await withAToken({}, CHROME);
        const forged = (sub: string) => bearer(changed(shownIn(own), { ...partsOf(shownIn(own))[1], sub }));
        for (let nth = 0; nth < 10; nth++) {
            expect((await asks(forged("ben-1"))).by).toBe("plugin");
        }
        expect((await asks(own)).status, "one, however often").toBe(200);
        await asks(forged("cleo-1"));
        expect((await asks(own)).status).toBe(200);
        await asks(forged("dan-1"));
        expect((await asks(own)).by).toBe("plugin");
        expect((await site.ask(from, "/pricing", { ...CHROME, "user-agent": `${CHROME["user-agent"]} Edg/143.0.0.0` })).by, "another browser there").toBe("website");
    });
});

describe("somebody with a login of their own", () => {
    it("goes on as before with each one that the website gives them, in every kind of program", async () => {
        for (const program of [CHROME, APP, CURL, PYTHON, { "user-agent": "axios/1.7.2" }]) {
            const { site, from, asks } = await withAToken({}, program);
            for (let nth = 0; nth < 12; nth++) {
                const next = await site.signsIn(from, "anna", program, "jwt");
                expect((await asks(next)).status, program["user-agent"]).toBe(200);
                site.clock.at += 60_000;
            }
            expect(signsToldOf(site)).toEqual([]);
        }
    });

    it("shows one that has run out, that is cut off, or that is from another website, and is told so by the website", async () => {
        for (const program of [CHROME, CURL]) {
            const { site, own, asks } = await withAToken({}, program);
            await asks(own);
            site.sessions.delete(shownIn(own));
            for (const other of [shownIn(own), shownIn(own).slice(0, -9), shownIn(own).split(".").slice(0, 2).join("."), jwt({ sub: "x" }), token()]) {
                const { by, status } = await asks(bearer(other));
                expect([by, status], other.slice(-20)).toEqual(["website", 401]);
            }
            expect(signsToldOf(site)).toEqual([]);
        }
    });

    it("is one of the visitors for whom a website's own front end asks, one of whom made up a login: nobody but that one gets nothing", async () => {
        for (const frontEnd of [{ "user-agent": "node" }, { "user-agent": "axios/1.7.2" }, { "user-agent": "Go-http-client/2.0" }, PYTHON]) {
            const { site, from, own, asks } = await withAToken({}, frontEnd);
            const bens = await site.signsIn(from, "ben", frontEnd, "jwt");
            for (const each of [bens, own]) {
                expect((await asks(each)).status).toBe(200);
            }
            for (let nth = 0; nth < 6; nth++) {
                expect((await asks(bearer(changed(shownIn(own), { sub: `x-${nth}` })))).by).toBe("plugin");
                expect((await asks(bens)).status, frontEnd["user-agent"]).toBe(200);
                expect((await asks({}, "/pricing")).status, frontEnd["user-agent"]).toBe(200);
            }
            // One that is written in Python is no more than a tool to anybody: whoever did it goes no further there with the login that they began with.
            expect((await asks(own)).by).toBe(frontEnd === PYTHON ? "plugin" : "website");
            expect((await site.ask(anywhere(), "/api/orders", { ...CHROME, ...own })).status).toBe(200);
        }
    });

    it("tests their own website, from an address that they named", async () => {
        const from = anywhere();
        const site = shop({ options: { scanners: [from] } });
        const own = await site.signsIn(from, "anna", CURL, "jwt");
        for (const value of [shownIn(own), asSomebodyElse(shownIn(own)), unsigned(shownIn(own)), shownIn(own)]) {
            const { by, status } = await site.ask(from, "/api/orders", { ...CURL, ...bearer(value) });
            expect([by, status]).toEqual(["website", value === shownIn(own) ? 200 : 401]);
        }
    });

    it("comes to a website that is only watched, and nothing is kept from them", async () => {
        const { site, own, asks } = await withAToken({ list: { takes: ["forged"], watch: true } });
        await asks(own);
        for (const made of [asSomebodyElse(shownIn(own)), unsigned(shownIn(own))]) {
            const { by, status } = await asks(bearer(made));
            expect([by, status]).toEqual(["website", 401]);
        }
        expect((await asks(own)).status).toBe(200);
        expect(signsToldOf(site).filter((sign) => sign === "forged"), "but its owner hears of it").toHaveLength(2);
    });
});

describe("the sign", () => {
    it("goes by the name that an older service knows, for as long as it says less", async () => {
        for (const [takes, sign] of [[[], "exploit"], [["accounts", "forged"], "forged"]] as const) {
            const { site, own, asks } = await withAToken({ list: { takes: [...takes] } });
            await asks(own);
            await asks(bearer(unsigned(shownIn(own))));
            expect(signsToldOf(site).filter((one) => ["exploit", "forged"].includes(one))).toEqual([sign]);
        }
    });
});
