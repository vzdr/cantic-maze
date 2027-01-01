// One hand with the logins of several people: known where it asks as one person for what it was given as another. Most of this is about whoever looks a little like it, and is nobody of the kind.

import { afterEach, describe, expect, it } from "vitest";

import { HOLD_COUNTED_MS } from "../src/core.js";
import { createHands, type InHand, thingsNamedIn } from "../src/hands.js";
import { useBuiltIn } from "../src/rules.js";
import { newer, take } from "./newer.js";
import { anywhere, APP, CHROME, type Headers_, PYTHON, shop, type Shop, told, type Way } from "./sessions.js";

const MINUTE = 60_000;
/** Of an account the plugin knows what it is held by, whose it is, and what the program that shows it is called. */
const login = (id: number, whose = id): InHand => ({ id, whose, name: `name ${id}` });
const [ANNA, BEN, CLEO] = [login(1), login(2), login(3)];

function hand() {
    const clock = { at: 1_800_000_000_000 };
    const hands = createHands(() => clock.at);
    const says = (status: number, method = "GET") => (who: InHand, ...addresses: string[]) =>
        addresses.map((address) => {
            const { host, pathname } = new URL(address, "https://shop.test");
            return hands.answered("a tool", { host, pathname, method }, who, status).map(({ id }) => id);
        }).at(-1);
    return { clock, hands, gives: says(200), refuses: says(403), hides: says(404), knowsNot: says(401), deletes: says(204, "DELETE"), does: says(200, "POST") };
}
const letters = (from: number, many = 3) => Array.from({ length: many }, (_, nth) => `/api/letters/${from + nth}`);
/** Letters by names that nobody can guess. */
const drawn = (many = 3) => Array.from({ length: many }, () => `/api/letters/${crypto.randomUUID()}`);

describe("the things that an address names", () => {
    it("are each the address as far as that, on a host of their own", () => {
        expect(thingsNamedIn("shop.test", "/api/teams/7/files/9/text")).toEqual(["shop.test/api/teams/7", "shop.test/api/teams/7/files/9"]);
        expect(thingsNamedIn("shop.test:8443", "/api/users/3f2b8c1e-5d47-4a90-9c36-7e1f0b2d8a54")).toEqual(["shop.test:8443/api/users/3f2b8c1e-5d47-4a90-9c36-7e1f0b2d8a54"]);
        for (const none of ["/", "/api/me", "/api/letters", "/blog/red-bike"]) {
            // Nor does a host's own name stand for a thing.
            expect(thingsNamedIn("web-frontend-service-01", none), none).toEqual([]);
        }
        expect(thingsNamedIn("shop.test", "/1".repeat(500))).toHaveLength(4);
    });
});

describe("a tool that asks as one person for what it was given as another", () => {
    it("is known by the third thing, and by both logins", () => {
        for (const no of ["refuses", "hides"] as const) {
            const { gives, [no]: says } = hand();
            gives(ANNA, ...letters(1001));
            gives(BEN, "/api/letters/2001");
            expect(says(BEN, ...letters(1001, 2))).toEqual([]);
            expect(says(BEN, "/api/letters/1003")).toEqual([BEN.id, ANNA.id]);
        }
    });

    it("is known as well where the second has nothing, if nobody can guess what the first one's are called", () => {
        const { gives, refuses } = hand();
        const [one, two, three] = drawn();
        gives(ANNA, one, two, three);
        expect(refuses(BEN, one, two)).toEqual([]);
        expect(refuses(BEN, three)).toEqual([BEN.id, ANNA.id]);
    });

    it("may ask for what is another's first, and for its own after that", () => {
        const { gives, refuses } = hand();
        gives(ANNA, ...letters(1001));
        expect(refuses(BEN, ...letters(1001))).toEqual([]);
        expect(gives(BEN, "/api/letters/2001")).toEqual([BEN.id, ANNA.id]);
    });

    it("may ask for what several others were given, of every kind", () => {
        const { gives, refuses } = hand();
        gives(ANNA, "/api/letters/1001", "/api/bills/77");
        gives(CLEO, "/api/files/3/text");
        gives(BEN, "/api/letters/2001", "/api/bills/78", "/api/files/4");
        expect(refuses(BEN, "/api/letters/1001", "/api/bills/77")).toEqual([]);
        expect(refuses(BEN, "/api/files/3")).toEqual([BEN.id, ANNA.id, CLEO.id]);
    });

    it("is refused what is inside a thing that both may see", () => {
        const { gives, refuses } = hand();
        const inside = letters(1001).map((letter) => letter.replace("/api", "/api/teams/7"));
        gives(ANNA, "/api/teams/7", ...inside);
        gives(BEN, "/api/teams/7", "/api/teams/7/letters/2001");
        expect(refuses(BEN, ...inside)).toEqual([BEN.id, ANNA.id]);
    });

    it("may be told that it is not signed in, by a website that says so of everything: that counts once the login is good for something", () => {
        const { gives, knowsNot } = hand();
        const theirs = drawn();
        gives(ANNA, ...theirs);
        expect(knowsNot(BEN, ...theirs)).toEqual([]);
        expect(gives(BEN, "/api/me")).toEqual([BEN.id, ANNA.id]);
        // One that has run out is good for nothing, however often it is shown.
        const other = hand();
        const more = drawn(9);
        other.gives(ANNA, ...more);
        expect(other.knowsNot(BEN, ...more)).toEqual([]);
        expect(other.gives(ANNA, "/api/me")).toEqual([]);
    });
});

describe("a tool that is nobody of the kind", () => {
    it("shows two logins of one person: whoever signs in for everything that they do, and asks whether what they took away is gone", () => {
        const { gives, hides } = hand();
        for (const [nth, letter] of drawn(9).entries()) {
            gives(login(10 + 2 * nth, ANNA.whose), letter);
            expect(hides(login(11 + 2 * nth, ANNA.whose), letter)).toEqual([]);
        }
    });

    it("tries one login after the other until it is given what it looks for, and comes back every five minutes to see how that is", () => {
        const { clock, gives, refuses } = hand();
        const parcels = [...letters(1001, 12), ...drawn(12)];
        // Now and then another one goes first.
        for (const order of [[ANNA, BEN, CLEO], [ANNA, BEN, CLEO], [BEN, ANNA, CLEO], [CLEO, BEN, ANNA]]) {
            for (const [nth, parcel] of parcels.entries()) {
                for (const who of order) {
                    const isTheirs = who === [ANNA, BEN, CLEO][nth % 3];
                    expect((isTheirs ? gives : refuses)(who, parcel)).toEqual([]);
                    if (isTheirs) {
                        break;
                    }
                }
            }
            clock.at += 5 * MINUTE;
        }
    });

    it("goes through the months of two customers, one of whom began in April", () => {
        const months = Array.from({ length: 11 }, (_, nth) => `/api/reports/2026/${nth + 1}`);
        for (const order of [months, [...months].reverse()]) {
            const { gives, hides } = hand();
            for (const [who, began] of [[ANNA, 1], [BEN, 4], [CLEO, 9]] as const) {
                for (const month of order) {
                    expect((Number(month.split("/").at(-1)) >= began ? gives : hides)(who, month)).toEqual([]);
                }
            }
        }
    });

    it("goes through the same for a customer who has nothing of the kind, or who began when another one left", () => {
        const months = Array.from({ length: 12 }, (_, nth) => `/api/reports/2026/${nth + 1}`);
        for (const has of [() => false, (month: number) => month === 12]) {
            const { gives, hides } = hand();
            for (const month of months) {
                (month.endsWith("/12") ? hides : gives)(ANNA, month);
            }
            for (const month of months) {
                expect((has(Number(month.split("/").at(-1))) ? gives : hides)(BEN, month)).toEqual([]);
            }
        }
        // The same with one list of products for two shops, that have none of them in common.
        const { gives, hides } = hand();
        const products = drawn(20);
        for (const [who, first] of [[ANNA, 0], [BEN, 10]] as const) {
            products.forEach((product, nth) => expect((nth >= first && nth < first + 10 ? gives : hides)(who, product)).toEqual([]));
        }
    });

    it("reads page after page for each customer until there is none", () => {
        const { gives, hides } = hand();
        for (const [who, last] of [[ANNA, 9], [BEN, 3], [CLEO, 5]] as const) {
            for (let page = 1; page <= last + 1; page++) {
                expect((page <= last ? gives : hides)(who, `/api/bills/page/${page}`)).toEqual([]);
            }
        }
        // A colleague who has nothing newer asks for the next ones now and then.
        expect(hides(BEN, "/api/bills/page/5", "/api/bills/page/6", "/api/bills/page/7")).toEqual([]);
    });

    it("has a login for each customer's own host, where everybody's orders begin at one", () => {
        const { gives, hides } = hand();
        const orders = (host: string) => Array.from({ length: 9 }, (_, nth) => `https://${host}/api/orders/${nth + 1}`);
        gives(ANNA, ...orders("one.app.test"));
        gives(BEN, "https://two.app.test/api/orders/11");
        expect(hides(BEN, ...orders("two.app.test"))).toEqual([]);
    });

    it("shares a list of jobs with another: whoever has done one takes it off", () => {
        for (const isDone of ["deletes", "does"] as const) {
            const { gives, hides, [isDone]: ends } = hand();
            const jobs = drawn(12);
            for (const job of jobs.slice(0, 6)) {
                gives(ANNA, job);
                ends(ANNA, isDone === "does" ? `${job}/done` : job);
                expect(hides(BEN, job)).toEqual([]);
            }
            for (const job of jobs.slice(6)) {
                expect(gives(BEN, job)).toEqual([]);
            }
            // Or it is the first one's from the moment that they look at it, and done a moment later.
            for (const job of drawn(6)) {
                gives(ANNA, job);
                expect(hides(BEN, job)).toEqual([]);
                ends(ANNA, isDone === "does" ? `${job}/done` : job);
            }
        }
    });

    it("may see the same as another, and the website does not know it for a moment", () => {
        const { gives, knowsNot } = hand();
        const both = drawn(6);
        gives(ANNA, ...both);
        gives(BEN, "/api/me");
        expect(knowsNot(BEN, ...both.slice(0, 4))).toEqual([]);
        expect(gives(BEN, ...both)).toEqual([]);
        expect(gives(ANNA, ...both)).toEqual([]);
    });

    it("may see less than another: some lessons are for everybody, and some for members", () => {
        for (const lessons of [letters(1, 9), drawn(9)]) {
            const { gives, refuses } = hand();
            gives(ANNA, ...lessons);
            expect(refuses(BEN, ...lessons.slice(1, 3))).toEqual([]);
            gives(BEN, lessons[0]);
            expect(refuses(BEN, ...lessons.slice(3))).toEqual([]);
        }
    });

    it("opens the link of one thing, whatever stands on its page, and is given it once somebody has let them in", () => {
        const { gives, refuses } = hand();
        const teams = drawn(3).map((letter) => letter.replace("letters", "teams"));
        const page = ["", "/members", "/files", "/bills", "/history", "/letters/1001", "/letters/1002"].map((part) => `${teams[0]}${part}`);
        gives(ANNA, ...page);
        expect(refuses(BEN, ...page)).toEqual([]);
        gives(ANNA, teams[1], teams[2]);
        expect(refuses(BEN, teams[1])).toEqual([]);
        gives(BEN, teams[0], teams[1]);
        expect(refuses(BEN, teams[2])).toEqual([]);
    });

    it("was given something long before", () => {
        const { clock, gives, refuses } = hand();
        const [one, two, three] = drawn();
        gives(ANNA, one, two, three);
        clock.at += 11 * MINUTE;
        expect(refuses(BEN, one, two, three)).toEqual([]);
        // And what it was refused is over as well.
        clock.at += 11 * MINUTE;
        gives(ANNA, one, two, three);
        refuses(BEN, one, two);
        clock.at += 11 * MINUTE;
        gives(ANNA, three);
        expect(refuses(BEN, three)).toEqual([]);
    });

    it("shows more logins, or asks for more, than can be kept: then nobody can say what came first", () => {
        const { gives, refuses } = hand();
        const theirs = drawn();
        for (let nth = 0; nth < 6; nth++) {
            gives(login(20 + nth), `/api/bills/${nth}`);
        }
        gives(ANNA, ...theirs);
        expect(refuses(BEN, ...theirs)).toEqual([]);
        for (const says of ["gives", "refuses"] as const) {
            const one = hand();
            one.gives(ANNA, ...theirs);
            one[says](BEN, ...Array.from({ length: 100 }, (_, nth) => `/api/bills/${nth}`));
            expect(one.refuses(BEN, ...theirs), says).toEqual([]);
        }
    });

    it("is forgotten where there are too many of them, and once its owner lets everybody go", () => {
        const { hands, gives, refuses } = hand();
        const [one, two, three] = drawn();
        gives(ANNA, one, two, three);
        refuses(BEN, one, two);
        for (let nth = 0; nth < 200; nth++) {
            hands.answered(`tool ${nth}`, { host: "shop.test", pathname: "/api/letters/1", method: "GET" }, ANNA, 200);
        }
        expect(refuses(BEN, three)).toEqual([]);
        for (const forgets of [() => hands.clear(), () => hands.forget("a tool")]) {
            gives(ANNA, one, two, three);
            refuses(BEN, one, two);
            forgets();
            gives(ANNA, three);
            expect(refuses(BEN, three)).toEqual([]);
        }
    });

    it("is left alone for as long as whoever was told of it says, and is looked at again after that", () => {
        const { clock, hands, gives, refuses } = hand();
        const tries = () => {
            const theirs = drawn();
            gives(ANNA, ...theirs);
            return refuses(BEN, ...theirs);
        };
        expect(tries()).toHaveLength(2);
        hands.forget("a tool", 60 * MINUTE);
        expect(tries()).toEqual([]);
        clock.at += 59 * MINUTE;
        expect(tries()).toEqual([]);
        clock.at += 2 * MINUTE;
        expect(tries()).toHaveLength(2);
        // Another one is another one.
        hands.forget("another tool", 60 * MINUTE);
        expect(tries()).toHaveLength(2);
    });

    it("costs next to nothing, however much is kept of it", () => {
        const { gives, refuses } = hand();
        for (let nth = 0; nth < 99; nth++) {
            for (const who of [ANNA, CLEO, login(4), login(5), login(6)]) {
                gives(who, `/api/bills/${who.id}${1000 + nth}`);
            }
            refuses(BEN, `/api/bills/1${1000 + nth}`);
        }
        const began = performance.now();
        for (let nth = 0; nth < 200; nth++) {
            refuses(BEN, `/api/bills/1${1000 + (nth % 99)}`);
        }
        // It takes a tenth of this.
        expect((performance.now() - began) / 200).toBeLessThan(2);
    });
});

const WAYS: [name: string, way: Way][] = [
    ["where the platform says how the website answered", {}],
    ["where requests are sent on through the plugin", { isSentThrough: true }],
];

/** Somebody asks for one letter after the other, and by whom each was answered. */
const asks = (site: Shop, from: string, who: Headers_, headers: Headers_, ...numbers: number[]) => numbers.reduce<Promise<string[]>>(async (all, number) => [...(await all), (await site.ask(from, `/api/letters/${number}`, { ...headers, ...who })).by], Promise.resolve([]));
/** What the service was told of the several logins, by the word that it knows. */
const toldOf = (site: Shop, word = "accounts") => told(site).filter((call) => (call.tripped as string[]).includes(word));

describe.each(WAYS)("several accounts in one hand on a website, %s", (_, way) => {
    afterEach(useBuiltIn);

    it.each(["cookie", "token", "jwt"])("are noted once, and nobody is locked out for it (%s)", async (as) => {
        const site = shop({ ...way, list: { takes: ["accounts"] } });
        const from = anywhere();
        await site.opened();
        const [anna, ben] = [await site.signsIn(from, "anna", PYTHON, as), await site.signsIn(from, "ben", PYTHON, as)];
        await asks(site, from, anna, PYTHON, 1001, 1002, 1003, 1004);
        await asks(site, from, ben, PYTHON, 2001, 1001, 1002, 1003);
        // It goes on all day, and is one piece of news an hour. The service hears of it, and is given no name to hold anybody by.
        await asks(site, from, anna, PYTHON, 1011, 1012, 1013);
        await asks(site, from, ben, PYTHON, 2002, 1011, 1012, 1013);
        expect(toldOf(site)).toHaveLength(1);
        expect(toldOf(site)[0]).toMatchObject({ held: false, watch: true, observe: true, tripped: ["accounts"], path: "/api/letters/1003", visitor: "", address: "", ip: from, userAgent: PYTHON["user-agent"] });
        expect(toldOf(site)[0]).not.toHaveProperty("login");
        for (const who of [anna, ben]) {
            expect(await site.isIn(from, { ...PYTHON, ...who })).toBe(true);
            expect(await site.isIn(anywhere(), { ...PYTHON, ...who })).toBe(true);
        }
    });

    it.each(["cookie", "token", "jwt"])("are both out where the rules say so, wherever they are shown, and their people are not (%s)", async (as) => {
        expect(await take(newer((rules) => (rules.noted = [])))).toBeNull();
        const site = shop(way);
        const from = anywhere();
        await site.opened();
        const [anna, ben] = [await site.signsIn(from, "anna", PYTHON, as), await site.signsIn(from, "ben", PYTHON, as)];
        const atHome = await site.signsIn(anywhere(), "ben", CHROME, as);
        expect(await asks(site, from, anna, PYTHON, 1001, 1002, 1003, 1004)).toEqual(Array(4).fill("website"));
        await asks(site, from, ben, PYTHON, 2001, 1001, 1002, 1003);
        for (const who of [anna, ben]) {
            expect(await site.isIn(from, { ...PYTHON, ...who })).toBe(false);
            expect(await site.isIn(anywhere(), { "user-agent": "curl/8.7", ...who })).toBe(false);
            // Whoever is signed in with it in a browser may be the one whose it is.
            expect(await site.isIn(anywhere(), { ...CHROME, ...who })).toBe(true);
        }
        expect(await site.isIn(anywhere(), { ...CHROME, ...atHome })).toBe(true);
        // Asked for by its older name, of a service that does not say that it knows the word.
        expect(told(site)[0]).toMatchObject({ held: true, tripped: ["harvest"], path: "/api/letters/1003" });
        site.clock.at += HOLD_COUNTED_MS + 1000;
        expect(await site.isIn(from, { ...PYTHON, ...ben })).toBe(true);
    });

    it("stand in the website's own log where the plugin works by itself, and so does whatever they are locked out for after that", async () => {
        const site = shop({ ...way, options: { isByItself: true } });
        const from = anywhere();
        await site.opened();
        const [anna, ben] = [await site.signsIn(from, "anna", PYTHON), await site.signsIn(from, "ben", PYTHON)];
        for (const [who, ...numbers] of [[anna, 1001, 1002, 1003], [ben, 2001, 1001, 1002, 1003], [anna, 1011, 1012, 1013], [ben, 1011, 1012, 1013]] as const) {
            await asks(site, from, who, PYTHON, ...numbers);
        }
        const log = () => site.warnings.filter((line) => line.includes(from));
        const noted = `Cantic Maze noticed ${from} (${PYTHON["user-agent"]}), because it tried to reach one person's things with another person's login. It locks out nobody for that alone, so nothing happened.`;
        expect(log()).toEqual([noted]);
        expect(await site.isIn(from, { ...PYTHON, ...ben })).toBe(true);
        for (const trick of ["id=1%27+OR+%271%27%3D%271", "file=..%2F..%2F..%2Fetc%2Fpasswd", "page=%3Cscript%3Ealert(1)%3C%2Fscript%3E"]) {
            await site.ask(from, `/api/letters/1001?${trick}`, { ...PYTHON, ...ben });
        }
        expect(log()).toEqual([noted, expect.stringMatching(/^Cantic Maze locked out .+ for 24 hours, because it /)]);
        expect(await site.isIn(from, { ...PYTHON, ...ben })).toBe(false);
    });

    it("are told of where the website only watches, whatever the rules say", async () => {
        for (const noted of [["accounts"], []]) {
            expect(await take(newer((rules) => (rules.noted = noted)))).toBeNull();
            const site = shop({ ...way, list: { takes: ["accounts"], watch: true } });
            const from = anywhere();
            await site.opened();
            const [anna, ben] = [await site.signsIn(from, "anna", PYTHON), await site.signsIn(from, "ben", PYTHON)];
            await asks(site, from, anna, PYTHON, 1001, 1002, 1003);
            await asks(site, from, ben, PYTHON, 2001, 1001, 1002, 1003);
            expect(await site.isIn(from, { ...PYTHON, ...ben })).toBe(true);
            expect(toldOf(site)).toHaveLength(1);
            // Where the lock is for it, the service is told whom it would have locked out.
            expect(toldOf(site)[0].visitor === "").toBe(noted.length > 0);
        }
    });

    it("are nothing where the rules switch the sign off", async () => {
        expect(await take(newer((rules) => Object.assign(rules, { off: ["accounts"], noted: [] })))).toBeNull();
        const site = shop({ ...way, list: { takes: ["accounts"] } });
        const from = anywhere();
        await site.opened();
        const [anna, ben] = [await site.signsIn(from, "anna", PYTHON), await site.signsIn(from, "ben", PYTHON)];
        await asks(site, from, anna, PYTHON, 1001, 1002, 1003);
        await asks(site, from, ben, PYTHON, 2001, 1001, 1002, 1003);
        expect([toldOf(site), await site.isIn(from, { ...PYTHON, ...ben })]).toEqual([[], true]);
    });

    // From here on the rules lock out for it: what is nothing then is nothing at all.
    it("are nothing in an app, in browsers of one home, or in a server that asks for its visitors", async () => {
        expect(await take(newer((rules) => (rules.noted = [])))).toBeNull();
        for (const headers of [APP, CHROME, { "user-agent": "node" }, { "user-agent": "axios/1.7" }]) {
            const site = shop(way);
            const home = anywhere();
            await site.opened();
            const [anna, ben] = [await site.signsIn(home, "anna", headers, "token"), await site.signsIn(home, "ben", headers, "token")];
            await asks(site, home, anna, headers, 1001, 1002, 1003, 1004, 1005);
            await asks(site, home, ben, headers, 2001, 1001, 1002, 1003, 1004, 1005);
            for (const who of [anna, ben]) {
                expect(await site.isIn(home, { ...headers, ...who }), headers["user-agent"]).toBe(true);
            }
        }
    });

    it("are nothing in a website's own pages that are made in Python: it asks the API for each of its customers, and is known for that", async () => {
        expect(await take(newer((rules) => (rules.noted = [])))).toBeNull();
        const site = shop({ ...way, saysNo: 404 });
        const from = anywhere();
        await site.opened();
        // It has had a few customers by now, each of whom opened some pages. Where only some of the answers are seen it takes a little longer.
        for (const name of ["cleo", "dan", "eva", "finn", "gus"]) {
            const who = await site.signsIn(from, name, PYTHON, "token");
            for (let page = 0; page < 3; page++) {
                await site.isIn(from, { ...PYTHON, ...who });
            }
        }
        site.clock.at += 3 * 24 * 60 * MINUTE;
        const people = [await site.signsIn(from, "anna", PYTHON, "token"), await site.signsIn(from, "ben", PYTHON, "token")];
        await asks(site, from, people[0], PYTHON, 1001, 1002, 1003, 1004, 1005);
        await asks(site, from, people[1], PYTHON, 2001, 1001, 1002, 1003, 1004, 1005);
        for (const who of people) {
            expect(await site.isIn(from, { ...PYTHON, ...who })).toBe(true);
        }
        expect(told(site)).toEqual([]);
    });

    it("are the website's own test where its owner named the address that it comes from", async () => {
        expect(await take(newer((rules) => (rules.noted = [])))).toBeNull();
        const from = anywhere();
        const site = shop({ ...way, options: { scanners: [from] } });
        await site.opened();
        const people = [await site.signsIn(from, "anna", PYTHON), await site.signsIn(from, "ben", PYTHON)];
        await asks(site, from, people[0], PYTHON, 1001, 1002, 1003, 1004, 1005);
        await asks(site, from, people[1], PYTHON, 2001, 1001, 1002, 1003, 1004, 1005);
        for (const who of people) {
            expect(await site.isIn(from, { ...PYTHON, ...who })).toBe(true);
        }
    });

    it("are one person's where the same name was typed for each of them", async () => {
        expect(await take(newer((rules) => (rules.noted = [])))).toBeNull();
        const site = shop({ ...way, saysNo: 404 });
        const from = anywhere();
        await site.opened();
        for (const number of [1001, 1002, 1003, 1004, 1005]) {
            const [one, two] = [await site.signsIn(from, "anna", PYTHON, "token"), await site.signsIn(from, "anna", PYTHON, "token", "Anna@mail.test")];
            await asks(site, from, one, PYTHON, number);
            await site.ask(from, `/api/letters/${number}`, { ...PYTHON, ...one }, undefined, "DELETE");
            await asks(site, from, two, PYTHON, number);
            expect(await site.isIn(from, { ...PYTHON, ...two }), `${number}`).toBe(true);
        }
    });
});

// What makes an account is sent to the website once and never through the plugin: it must not come in twice. So this is known only where the plugin sees how the website answers by itself.
describe("accounts that were made just now", () => {
    afterEach(useBuiltIn);

    it.each(["cookie", "token", "jwt"])("are in one hand as well, where the website signed them in with that (%s)", async (as) => {
        expect(await take(newer((rules) => (rules.noted = [])))).toBeNull();
        const site = shop();
        const from = anywhere();
        await site.opened();
        const [anna, ben] = [await site.signsIn(from, "anna", PYTHON, as, "anna@mail.test", "/api/register"), await site.signsIn(from, "ben", PYTHON, as, "ben@mail.test", "/api/register")];
        await asks(site, from, anna, PYTHON, 1001, 1002, 1003);
        expect(await site.isIn(from, { ...PYTHON, ...ben })).toBe(true);
        await asks(site, from, ben, PYTHON, 2001, 1001, 1002, 1003);
        for (const who of [anna, ben]) {
            expect(await site.isIn(from, { ...PYTHON, ...who })).toBe(false);
        }
        // Whoever made theirs at home a moment ago is somebody else, and stays in.
        const cleo = await site.signsIn(anywhere(), "cleo", CHROME, as, "cleo@mail.test", "/api/register");
        expect(await site.isIn(anywhere(), { ...CHROME, ...cleo })).toBe(true);
    });
});
