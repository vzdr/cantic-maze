// Whose request it is where nobody finds out what stands in front of a website, and its owner did not say. Anybody can write that they came by a server on the
// way. If that were believed, nobody could be held who writes it.

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { mazeNode } from "../src/node.js";
import { createCount, createStreet, isInTheStreet } from "../src/street.js";

const HUNTER = "203.0.113.9";
const PERSON = { "user-agent": "Mozilla/5.0 (Macintosh) Chrome/143", "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "accept-language": "en" };
const VIA = { via: "1" };
const headers = (more: Record<string, string> = {}) => new Headers({ "user-agent": "curl/8.7", ...more });
const from = (count: number) => Array.from({ length: count }, (_, number) => `198.51.${number}.7`);
/** People who have different browsers. */
const people = (count: number) => from(count).map((address, number) => ({ address, browser: { ...PERSON, "user-agent": `Mozilla/5.0 (Macintosh) Chrome/${140 + number}` } }));

describe("whose request it is, by how people come", () => {
    it("is whoever connected, whatever they wrote, once people come with nothing of a server in front", () => {
        const whose = createStreet();
        expect(whose(HUNTER, headers(VIA)).vouched).toBe(false);
        from(3).forEach((person) => whose(person, headers(PERSON)));
        for (const wrote of [VIA, { "x-forwarded-for": "66.249.66.1" }, { "x-real-ip": "66.249.66.1" }, { forwarded: "for=66.249.66.1" }, { "x-forwarded-proto": "https" }] as Record<string, string>[]) {
            expect(whose(HUNTER, headers(wrote)), JSON.stringify(wrote)).toEqual({ clientIp: HUNTER, vouched: true });
        }
        expect(whose(HUNTER, headers())).toEqual({ clientIp: HUNTER, vouched: true });
    });

    it("is nobody's where people come by a server in front, however many programs come past it", () => {
        const whose = createStreet();
        const front = "192.0.2.10";
        from(40).forEach((scanner) => whose(scanner, headers()));
        for (let page = 0; page < 5; page++) {
            whose(front, headers({ ...PERSON, "x-forwarded-for": `198.51.100.${page}` }));
        }
        expect(whose(front, headers({ "x-forwarded-for": HUNTER })).vouched).toBe(false);
        // One in a hundred who says that they are a person's browser changes nothing about it.
        from(5).forEach((scanner) => whose(scanner, headers(PERSON)));
        expect(whose(front, headers({ "x-forwarded-for": HUNTER })).vouched).toBe(false);
    });

    it("some people do come by a server of their company's, and that says nothing of the website", () => {
        const whose = createStreet();
        from(30).forEach((person) => whose(person, headers(PERSON)));
        whose("192.0.2.10", headers({ ...PERSON, via: "1.1 proxy.company.test" }));
        expect(whose(HUNTER, headers(VIA))).toEqual({ clientIp: HUNTER, vouched: true });
    });

    it("is nobody's from the fifth browser on that comes by a server, on the very day on which that is put in front", () => {
        const clock = { at: 1_800_000_000_000 };
        const whose = createStreet(() => clock.at);
        const front = "192.0.2.10";
        from(60).forEach((person) => whose(person, headers(PERSON)));
        clock.at += 60_000;
        const by = people(8).map(({ address, browser }) => whose(front, headers({ ...browser, "x-forwarded-for": address })));
        expect(by.map(({ vouched, isManys }) => [vouched, isManys === true])).toEqual([...Array(4).fill([true, false]), ...Array(4).fill([false, true])]);
        expect(whose(front, headers({ "x-forwarded-for": HUNTER })), "nor is a program's").toEqual({ clientIp: front, vouched: false, isManys: true });
        // Some do not write down whom they hand on.
        const silent = people(5).map(({ browser }) => whose("192.0.2.77", headers({ ...browser, via: "1.1 a1b2.cdn.test" })));
        expect(silent.at(-1)).toEqual({ clientIp: "192.0.2.77", vouched: false, isManys: true });
        // Whoever comes past it is still themselves, and so is whoever wrote that they came by another one.
        expect([whose(HUNTER, headers()), whose(HUNTER, headers(VIA))]).toEqual([{ clientIp: HUNTER, vouched: true }, { clientIp: HUNTER, vouched: true }]);
        clock.at += 25 * 60 * 60_000;
        from(60).forEach((person) => whose(person, headers(PERSON)));
        expect(whose(front, headers(VIA)), "it is gone again").toEqual({ clientIp: front, vouched: true });
    });

    // Nobody is known behind such an address, whatever is done about it here. But its owner has to hear that the lock is off for all who come by it.
    it("is nobody's behind a server with an address of the owner's own network, and shows from the fifth browser on that it is one", () => {
        for (const front of ["10.0.0.2", "127.0.0.1", "fd00::2"]) {
            for (const passedOn of [true, false]) {
                for (const isOpen of [true, false]) {
                    const whose = createStreet();
                    from(60).forEach((person) => whose(person, headers(PERSON), isOpen));
                    const said = (sent: Record<string, string>, address: string) => whose(front, headers(passedOn ? { ...sent, "x-forwarded-for": address } : sent), isOpen);
                    from(9).forEach((address) => said({}, address));
                    from(9).forEach((address) => said(PERSON, address));
                    const by = people(6).map(({ address, browser }) => said(browser, address).isManys === true);
                    expect(by, `${front} ${passedOn} ${isOpen}`).toEqual([false, false, false, false, true, true]);
                    expect(said({}, HUNTER).isManys).toBe(true);
                    expect(whose(HUNTER, headers(), isOpen)).toEqual({ clientIp: HUNTER, vouched: true });
                }
            }
        }
        const whose = createStreet();
        expect(people(9).map(({ browser }) => whose("", headers(browser))).filter(({ isManys }) => isManys === true), "where nothing says where from there is no such address").toEqual([]);
    });

    it("is by Cloudflare's word whoever it says, and one of its addresses is never taken for a new server in front", () => {
        for (const isOpen of [false, true]) {
            const whose = createStreet();
            from(3).forEach((person) => whose(person, headers(PERSON), isOpen));
            const by = people(20).map(({ address, browser }) => whose("162.158.1.1", headers({ ...browser, "cf-connecting-ip": address, "x-forwarded-for": address }), isOpen));
            expect(by).toEqual(people(20).map(({ address }) => ({ clientIp: address, vouched: true })));
        }
    });

    it("is whoever connects where the owner said that nothing stands in front, until somebody puts a server there all the same", () => {
        const [whose, front] = [createStreet(), "192.0.2.10"];
        const said = (address: string, sent: Record<string, string> = {}) => whose(address, headers(sent), true);
        // From the first request on, whatever they write. One browser may make up as many addresses as it likes.
        from(40).forEach((address) => expect(said(HUNTER, { ...PERSON, "x-forwarded-for": address, via: "1.1 x" })).toEqual({ clientIp: HUNTER, vouched: true }));
        // An office where everybody has another browser comes plainly.
        people(40).forEach(({ browser }) => expect(said("198.51.100.9", browser)).toEqual({ clientIp: "198.51.100.9", vouched: true }));
        // A web server that puts each visitor's address in the place of its own writes down the same one.
        people(40).forEach(({ browser }) => expect(said("198.51.100.9", { ...browser, "x-forwarded-for": "198.51.100.9" })).toEqual({ clientIp: "198.51.100.9", vouched: true }));
        expect(people(6).map(({ address, browser }) => said(front, { ...browser, "x-forwarded-for": address }).vouched)).toEqual([true, true, true, true, false, false]);
        expect(said(front, { "user-agent": "curl/8.7", "x-forwarded-for": HUNTER })).toEqual({ clientIp: front, vouched: false, isManys: true });
        expect(said(HUNTER, { via: "1.1 x" }), "and nobody else is let off by that").toEqual({ clientIp: HUNTER, vouched: true });
    });

    it("is still theirs where one browser makes up another address for each try", () => {
        const whose = createStreet();
        from(30).forEach((person) => whose(person, headers(PERSON)));
        const tries = from(200).map((made) => whose(HUNTER, headers({ ...PERSON, "x-forwarded-for": made })));
        expect(tries.filter(({ vouched }) => !vouched)).toEqual([]);
        // A program may well go by many names. It is no person's browser under any of them.
        people(30).forEach(({ address, browser }) => whose(HUNTER, headers({ "user-agent": browser["user-agent"], "x-forwarded-for": address })));
        expect(whose(HUNTER, headers(VIA))).toEqual({ clientIp: HUNTER, vouched: true });
    });

    it("goes by a day and no longer, and what comes from inside is no matter of its", () => {
        const clock = { at: 1_800_000_000_000 };
        const whose = createStreet(() => clock.at);
        from(3).forEach((person) => whose(person, headers(PERSON)));
        clock.at += 25 * 60 * 60_000;
        expect(whose(HUNTER, headers(VIA)).vouched).toBe(false);
        expect(whose("127.0.0.1", headers({ "x-forwarded-for": HUNTER })).vouched).toBe(false);
        expect(whose("10.0.0.4", headers())).toEqual({ clientIp: "10.0.0.4", vouched: true });
    });

    it.each([[0, true], ["0", true], [" 0 ", true], [false, true], ["false", true], [undefined, false], ["", false], [1, false], ["1", false], [true, false]])("its owner says that nothing stands in front with %j: %s", (setting, is) => expect(isInTheStreet(setting)).toBe(is));
});

describe("whose request it is, by how many servers its owner counted", () => {
    const BALANCER = "192.0.2.10";
    const nobody = (clientIp: string) => ({ clientIp, vouched: false });
    const is = (clientIp: string) => ({ clientIp, vouched: true });
    /** What a program sends, and what a person's browser sends, with what the servers on the way wrote down. */
    const program = (...forwarded: string[]) => headers({ "x-forwarded-for": forwarded.join(", ") });
    const person = (...forwarded: string[]) => headers({ ...PERSON, "x-forwarded-for": forwarded.join(", ") });

    it("is theirs from the very first request on, where there are as many as were counted", () => {
        const whose = createCount();
        expect(whose(1, program(HUNTER))).toEqual(is(HUNTER));
        expect(whose(2, program(HUNTER, BALANCER))).toEqual(is(HUNTER));
        expect(whose(1, program(`${HUNTER}:4711`))).toEqual(is(HUNTER));
    });

    it("is nobody's where the load balancer writes down itself as well, and nobody counted that: one attacker would have everybody locked out", () => {
        const whose = createCount();
        expect(whose(1, program(HUNTER, BALANCER))).toEqual(nobody(BALANCER));
        for (const one of from(30)) {
            expect(whose(1, person(one, BALANCER))).toEqual(nobody(BALANCER));
        }
        // Nor does anybody change that who writes the load balancer's address into their own request, or asks the website past it.
        expect(whose(1, person(BALANCER, HUNTER, BALANCER))).toEqual(nobody(BALANCER));
        whose(1, person("198.18.0.1"));
        whose(1, person("198.18.0.2"));
        expect(whose(1, program(HUNTER, BALANCER))).toEqual(nobody(BALANCER));
        // Counted as it is, each of them is somebody.
        expect(whose(2, person(HUNTER, BALANCER))).toEqual(is(HUNTER));
    });

    it("is nobody's behind a network with many servers that nobody counted, also where a few come past it", () => {
        const whose = createCount();
        from(40).forEach((one, number) => whose(1, person(one, `192.0.2.${number % 20}`)));
        from(5).forEach((one) => whose(1, person(one)));
        expect(whose(1, program(HUNTER, "192.0.2.1"))).toEqual(nobody("192.0.2.1"));
    });

    it("is nobody's where the web server keeps to itself that it was reached by another one, and only Via says so", () => {
        const whose = createCount();
        const by = (via: string, sent: Record<string, string> = {}) => headers({ ...sent, "x-forwarded-for": BALANCER, via });
        expect(whose(1, by("1.1 a1b2.cdn.test (CDN), 1.1 Caddy", PERSON))).toEqual(nobody(BALANCER));
        expect(whose(1, by("1.1 Caddy"))).toEqual(is(BALANCER));
    });

    it("is theirs where the web server was told of those before it, and writes the visitor down once more", () => {
        const whose = createCount();
        expect(whose(1, program(HUNTER, HUNTER))).toEqual(is(HUNTER));
        expect(whose(1, program(HUNTER, "192.0.2.77", HUNTER))).toEqual(is(HUNTER));
        expect(whose(1, program("2001:db8:1:2::1", "2001:db8:1:2::9"))).toEqual(is("2001:db8:1:2::9"));
    });

    it("is theirs whatever they write into their own request, once people come as it was counted", () => {
        const whose = createCount();
        expect(whose(1, program("1.1.1.1", HUNTER))).toEqual(nobody(HUNTER));
        from(3).forEach((one) => whose(1, person(one)));
        for (const wrote of [["1.1.1.1"], ["127.0.0.1"], ["1.1.1.1", "8.8.8.8", "9.9.9.9"]]) {
            expect(whose(1, program(...wrote, HUNTER)), wrote.join()).toEqual(is(HUNTER));
        }
        expect(whose(1, headers({ "x-forwarded-for": HUNTER, via: "1.1 a, 1.1 b, 1.1 c" }))).toEqual(is(HUNTER));
        // However much somebody writes, they come from one network.
        for (let number = 0; number < 300; number++) {
            whose(1, person(`1.1.${number % 200}.${number % 7}`, HUNTER));
        }
        expect(whose(1, program("1.1.1.1", HUNTER))).toEqual(is(HUNTER));
    });

    it("is nobody's from the fifth browser on that comes by one more server, on the very day on which that is put in front", () => {
        const whose = createCount();
        from(60).forEach((one) => whose(1, person(one)));
        const by = people(8).map(({ address, browser }) => whose(1, headers({ ...browser, "x-forwarded-for": `${address}, ${BALANCER}` })));
        expect(by.map(({ vouched, isManys }) => [vouched, isManys === true])).toEqual([...Array(4).fill([true, false]), ...Array(4).fill([false, true])]);
        expect(whose(1, program(HUNTER, BALANCER))).toEqual({ ...nobody(BALANCER), isManys: true });
        // Once its owner counted it each of them is somebody, and whoever comes as it was counted is so all the time.
        expect([whose(2, program(HUNTER, BALANCER)), whose(1, program(HUNTER))]).toEqual([is(HUNTER), is(HUNTER)]);
    });

    it("counts who is signed in, where nobody comes with a browser, and not what only asks whether the website is well", () => {
        const whose = createCount();
        from(9).forEach((one) => whose(1, headers({ "x-forwarded-for": one, "user-agent": "GoogleHC/1.0" })));
        expect(whose(1, program("1.1.1.1", HUNTER))).toEqual(nobody(HUNTER));
        from(3).forEach((one) => whose(1, headers({ "x-forwarded-for": one, authorization: "Bearer of-a-phone" })));
        expect(whose(1, program("1.1.1.1", HUNTER))).toEqual(is(HUNTER));
    });

    it("leaves it to Cloudflare to say who came through it, however many servers there are", () => {
        const whose = createCount();
        const edge = "104.16.1.1";
        expect(whose(1, headers({ "x-forwarded-for": `${HUNTER}, ${edge}`, "cf-connecting-ip": HUNTER }))).toEqual(is(HUNTER));
        expect(whose(1, headers({ "x-forwarded-for": `${HUNTER}, ${edge}` })).vouched).toBe(false);
    });

    it("goes by a day and no longer, and where more were counted than there are it is nobody's", () => {
        const clock = { at: 1_800_000_000_000 };
        const whose = createCount(() => clock.at);
        from(3).forEach((one) => whose(1, person(one)));
        expect(whose(1, program("1.1.1.1", HUNTER)).vouched).toBe(true);
        clock.at += 25 * 60 * 60_000;
        expect(whose(1, program("1.1.1.1", HUNTER)).vouched).toBe(false);
        expect(whose(2, program(HUNTER))).toEqual(nobody(""));
        expect(whose(1, headers())).toEqual(nobody(""));
    });
});

describe("a server in Node that guards by itself", () => {
    let server: Server | undefined;
    afterEach(() => void server?.close());

    const FRONT = "192.0.2.10";

    /** A website behind the plugin that shows somebody signed in what is theirs. Gives how it is asked: x-test-from is the address that connects. */
    async function listening(plugin: ReturnType<typeof mazeNode>) {
        server = createServer((req, res) => {
            Object.defineProperty(req.socket, "remoteAddress", { value: String(req.headers["x-test-from"]), configurable: true });
            delete req.headers["x-test-from"];
            void plugin(req, res, () => res.end((req.headers.cookie ?? "").includes("session=") ? "hers" : "public"));
        });
        await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
        const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        return async (address: string, sent: Record<string, string>) => (await fetch(at + address, { headers: { connection: "close", ...sent } })).text();
    }

    /** Whether somebody who says that they came by a server on the way is still held after a trick. */
    async function isHeld(options: { site?: string; trustProxy?: boolean | number }, peopleBefore: number, first: Record<string, string> = VIA, then: Record<string, string> = VIA): Promise<boolean> {
        const ask = await listening(mazeNode({ site: "cs_alone", warn: () => undefined, ...options }));
        for (const person of from(peopleBefore)) {
            await ask("/", { ...PERSON, "x-test-from": person });
        }
        const hunter = { "user-agent": "python-requests/2.32", cookie: "session=ana", "x-test-from": HUNTER };
        await ask("/api/orders?id=1%27+OR+%271%27%3D%271", { ...hunter, ...first });
        const shown = await ask("/account", { ...hunter, ...then });
        server?.close();
        return shown === "public";
    }

    it("lets nobody go who was caught and writes from then on that they came by a server on the way, also where nobody else ever comes", async () => {
        for (const wrote of [VIA, { "x-forwarded-for": "1.1.1.1" }, { "x-real-ip": "66.249.66.1" }, { "cf-connecting-ip": "66.249.66.1" }] as Record<string, string>[]) {
            expect(await isHeld({}, 0, {}, wrote), JSON.stringify(wrote)).toBe(true);
        }
    });

    it.each([
        ["nothing was in front until today", undefined, (one: string) => ({ "x-test-from": FRONT, "x-forwarded-for": one }), 1],
        ["its owner counted one server", 1, (one: string) => ({ "x-test-from": "10.0.0.2", "x-forwarded-for": `${one}, ${FRONT}` }), 2],
    ] as [string, number | undefined, (one: string) => Record<string, string>, number][])("lets everybody go who was locked out with somebody behind a new server in front, and its owner hears of it: %s", async (_, trustProxy, by, set) => {
        const said: string[] = [];
        const ask = await listening(mazeNode({ site: "cs_alone", warn: (line) => said.push(line), ...(trustProxy === undefined ? {} : { trustProxy }) }));
        const partner = { "user-agent": "python-requests/2.32", cookie: "session=ana" };
        for (const person of from(60)) {
            await ask("/", trustProxy === undefined ? { ...PERSON, "x-test-from": person } : { ...PERSON, "x-test-from": "10.0.0.2", "x-forwarded-for": person });
        }
        await ask("/api/orders?id=1%27+OR+%271%27%3D%271", { "user-agent": "python-requests/2.32", ...by(HUNTER) });
        expect(await ask("/account", { ...partner, ...by("198.18.0.9") }), "until then all of them seem to be one").toBe("public");
        for (const { address, browser } of people(5)) {
            await ask("/", { ...browser, ...by(address) });
        }
        expect(await ask("/account", { ...partner, ...by("198.18.0.9") })).toBe("hers");
        const told = said.filter((line) => line.includes("a server on the way"));
        expect(told).toEqual([`Cantic Maze locks out nobody who comes by ${FRONT}: many people do, so that's a server on the way. Did you put it in front of your site, such as a load balancer or a CDN? Then set CANTIC_TRUST_PROXY to ${set} where your site runs.`]);
    });

    const PLAINLY = (one: string) => ({ "x-test-from": one });
    const PASSES_ON = " It also has to pass on who comes, in X-Forwarded-For. In nginx that's one line: proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;";
    it.each([
        ["it says who comes", undefined, PLAINLY, (one: string) => ({ "x-test-from": "10.0.0.2", "x-forwarded-for": one, "x-forwarded-proto": "https" }), "10.0.0.2", 1, ""],
        ["it is on the same machine, and says nothing of who comes", undefined, PLAINLY, () => ({ "x-test-from": "127.0.0.1" }), "127.0.0.1", 1, PASSES_ON],
        ["there are two of them", undefined, PLAINLY, (one: string) => ({ "x-test-from": "10.0.0.2", "x-forwarded-for": `${one}, 10.0.0.9` }), "10.0.0.2", 2, ""],
        ["its owner said that nothing stands in front", 0, PLAINLY, (one: string) => ({ "x-test-from": "10.0.0.2", "x-forwarded-for": one }), "10.0.0.2", 1, ""],
        ["its owner said so, and it has an address of the whole world", 0, PLAINLY, (one: string) => ({ "x-test-from": "192.0.2.10", "x-forwarded-for": one }), "192.0.2.10", 1, ""],
        ["its owner counted one server", 1, (one: string) => ({ "x-test-from": "127.0.0.1", "x-forwarded-for": one }), (one: string) => ({ "x-test-from": "127.0.0.1", "x-forwarded-for": `${one}, 10.0.0.2` }), "10.0.0.2", 2, ""],
    ] as [string, number | undefined, (one: string) => Record<string, string>, (one: string) => Record<string, string>, string, number, string][])("tells the owner once that nobody is locked out any more behind a server that is new in front, where %s", async (_, trustProxy, until, by, front, set, more) => {
        const said: string[] = [];
        const ask = await listening(mazeNode({ site: "cs_alone", warn: (line) => said.push(line), ...(trustProxy === undefined ? {} : { trustProxy }) }));
        for (const person of from(30)) {
            await ask("/", { ...PERSON, ...until(person) });
        }
        expect(said).toEqual([]);
        for (const { address, browser } of people(30)) {
            await ask("/", { ...browser, ...by(address) });
        }
        await ask("/api/orders?id=1%27+OR+%271%27%3D%271", { "user-agent": "python-requests/2.32", ...by(HUNTER) });
        expect(await ask("/account", { "user-agent": "python-requests/2.32", cookie: "session=ana", ...by(HUNTER) })).toBe("hers");
        expect(said).toEqual([`Cantic Maze locks out nobody who comes by ${front}: many people do, so that's a server on the way. Did you put it in front of your site, such as a load balancer or a CDN? Then set CANTIC_TRUST_PROXY to ${set} where your site runs.${more}`]);
    });

    it("says it once, and not twice, where such a server has stood in front from the first day on", async () => {
        const said: string[] = [];
        const ask = await listening(mazeNode({ site: "cs_alone", warn: (line) => said.push(line) }));
        for (const { address, browser } of people(40)) {
            await ask("/", { ...browser, "x-test-from": FRONT, "x-forwarded-for": address });
        }
        expect(said.filter((line) => line.includes(FRONT))).toEqual([expect.stringContaining("it can't tell your visitors apart")]);
    });

    it.each([["it is switched off", false, 0], ["it only watches", "watch", 1]] as const)("says nothing of such a server where %s", async (_, hunt, times) => {
        const said: string[] = [];
        const ask = await listening(mazeNode({ site: "cs_alone", hunt, warn: (line) => said.push(line) }));
        for (const person of from(60)) {
            await ask("/", { ...PERSON, "x-test-from": person });
        }
        for (const { address, browser } of people(40)) {
            await ask("/", { ...browser, "x-test-from": FRONT, "x-forwarded-for": address });
        }
        expect(said.filter((line) => line.includes("a server on the way"))).toHaveLength(times);
    });

    it("holds one who writes that they came by a server on the way: once people came plainly, and at once where its owner said that nothing is there", async () => {
        expect(await isHeld({}, 0)).toBe(false);
        expect(await isHeld({}, 3)).toBe(true);
        expect(await isHeld({ trustProxy: 0 }, 0)).toBe(true);
        expect(await isHeld({ trustProxy: false }, 0)).toBe(true);
    });
});
