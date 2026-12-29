// What the pages of a website, and the devices of the people in one office, do by themselves. Nobody opened any of it, and hardly any of it looks like a browser's in every way. Until version 0.15.1
// several of these could shut people out, or take their pictures away: all of them had been tested as a visitor's doing, and none as a page's.

import { describe, expect, it, vi } from "vitest";

import { createMaze, HOLD_NEARBY_MS, HOLD_PERSON_MS, type MazeContext, type MazeOptions, type Pack } from "../src/core.js";
import { answer, ENDPOINT, fakeMaze, mazeCalls, nameOf, OTHER_TRICKS, pack, SITE_KEY, visit, warmed } from "./helpers.js";

type Said = Record<string, string>;
const TRICKS = ["/courses?ref=..%2F..%2F..%2Fetc%2Fpasswd", ...OTHER_TRICKS];
const AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const by = (site: string, mode: string, dest: string, more: Said = {}): Said => ({ "user-agent": AGENT, "accept-language": "en-GB", "sec-fetch-site": site, "sec-fetch-mode": mode, "sec-fetch-dest": dest, ...more });
const [GOES, ASKS, SHOWS] = [by("same-origin", "navigate", "document"), by("same-origin", "cors", "empty"), by("same-origin", "no-cors", "image")];
/** The three ways in which a browser fetches a page before anybody follows the link to it: by a script, by the rules of the page, and all of it, to have it ready. */
const AHEAD: [string, Said][] = [
    ["a link that a script wants ready", { ...by("same-origin", "no-cors", "empty"), "sec-purpose": "prefetch" }],
    ["a page by the website's rules", { ...by("none", "navigate", "document"), "sec-purpose": "prefetch" }],
    ["a page that is made ready behind the one before", { ...by("none", "navigate", "document"), "sec-purpose": "prefetch;prerender" }],
];
const EXPLORER: Said = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; WOW64; Trident/7.0; rv:11.0) like Gecko", "accept-language": "en-GB", accept: "text/html, */*" };
const TELEPHONE: Said = { "user-agent": "AppleCoreMedia/1.0.0.22B91 (iPhone; U; CPU OS 18_1 like Mac OS X; en_gb)", accept: "*/*", range: "bytes=0-1" };
const OFFICE = "203.0.113.77";
const PEOPLE = Array.from({ length: 60 }, (_, at) => `${"abcdefghijklmnopqrst"[at % 20]}${["nna", "ert", "ilo"][Math.floor(at / 20)]}`);
const IN = (who: string): Said => ({ cookie: `session=Kq7Zp2Vx9Lm4Rt6Yb8Nc${who}Wd3; visit=9f3b7c1d2e4a5b6c8d7e${who}` });

/** A portal with a login. Some of its people have a picture, and its courses are films. It gives nothing to whoever is not signed in. */
function portal(options: Partial<MazeOptions> = {}) {
    const clock = { at: Date.now() };
    const maze = fakeMaze({ ...pack({ doors: { knows: true }, traps: ["/.env"], lets: true }), takes: ["certain", "shown", "also"], shown: {} } as Pack);
    maze.mazeResponse = ({ path }) => (path === "/.env" ? answer("MADE_UP=1") : Response.json({ pass: true }));
    const plugin = warmed(createMaze({ siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: maze.fetch, now: () => clock.at, warn: vi.fn(), ...options }));
    const says = (path: string, headers: Headers): Response => {
        const who = /session=Kq7Zp2Vx9Lm4Rt6Yb8Nc(\w+?)Wd3/.exec(headers.get("cookie") ?? "")?.[1];
        const { pathname } = new URL(path, "https://portal.example");
        if (who === undefined) {
            return pathname.startsWith("/api/") || pathname.startsWith("/films/") ? new Response("{}", { status: 401 }) : new Response(null, { status: 302, headers: { location: "/login" } });
        }
        if (/^\/(?:api\/avatars|u)\//.test(pathname) && !pathname.includes("with")) {
            return new Response("no picture", { status: 404 });
        }
        return new Response(`${pathname} for ${who}`, { status: pathname.startsWith("/films/") ? 206 : 200, headers: { "content-type": pathname.startsWith("/api/") ? "application/json" : "text/html" } });
    };
    async function asks(path: string, headers: Said, from = OFFICE) {
        clock.at += 40;
        const request = visit(path, headers);
        const context: MazeContext = { clientIp: from, answers: true, own: async (at) => says(at, new Headers()).status, outside: async (at) => says(at, new Headers()) };
        const shown = await plugin.handle(request, context);
        if (shown !== null) {
            return { status: shown.status, text: await shown.text(), headers: shown.headers };
        }
        const itself = says(path, request.headers);
        const instead = itself.status === 404 ? await plugin.instead(request, context, 404) : null;
        if (instead === null) {
            await plugin.answered(request, context, itself.status, [], false, itself.headers.get("content-type") ?? "", itself.headers.get("location") ?? "");
        }
        return { status: (instead ?? itself).status, text: await (instead ?? itself).text(), headers: (instead ?? itself).headers };
    }
    const lockedOut = async (headers: Said, from = OFFICE) => {
        for (const trick of TRICKS) {
            await asks(trick, headers, from);
        }
    };
    const told = () => mazeCalls(maze).map(({ body }) => body as { tripped: string[]; visitor: string; address: string; held: boolean });
    return { asks, lockedOut, told, clock };
}

describe("a page that shows many people of whom hardly anybody has a picture", () => {
    it.each([
        ["each called after somebody", (who: string) => `/api/avatars/${who}`],
        ["each in a folder called after somebody", (who: string) => `/u/${who}/photo`],
        ["each by a number", (_: string, at: number) => `/api/avatars/${1000 + at}`],
    ])("takes nobody's picture away, and no page, %s", async (_, address) => {
        const { asks, told } = portal();
        const ana = IN("ana");
        for (const [at, who] of PEOPLE.entries()) {
            expect((await asks(address(who, at), { ...SHOWS, ...ana })).status).toBe(404);
        }
        expect((await asks("/api/avatars/ben-with", { ...SHOWS, ...ana })).text, "of those that are there").toBe("/api/avatars/ben-with for ana");
        for (const [name, how] of [["somebody goes to one", GOES], ["a script asks for one", ASKS], ...AHEAD] as [string, Said][]) {
            expect((await asks("/courses/1", { ...how, ...ana })).text, name).toBe("/courses/1 for ana");
        }
        expect(told()).toEqual([]);
    });

    it("is no other where a script on the page asks for them, or whether there is a certificate for each course", async () => {
        for (const address of [(who: string) => `/api/avatars/${who}`, (who: string) => `/u/${who}/certificate`]) {
            const { asks, told } = portal();
            for (const who of PEOPLE) {
                expect((await asks(address(who), { ...ASKS, ...IN("ana") })).status).toBe(404);
            }
            expect((await asks("/courses/1", { ...GOES, ...IN("ana") })).text).toBe("/courses/1 for ana");
            expect(told()).toEqual([]);
        }
    });

    it("is another thing than one who tries sixty places, and says that each is a picture", async () => {
        const { asks, told } = portal();
        for (const [at, who] of PEOPLE.entries()) {
            await asks(`/u/${who}/${["old", "test", "dev"][at % 3]}-${at}`, { ...SHOWS, ...IN("ana") });
        }
        expect(told()[0].tripped).toEqual(["walked"]);
    });
});

describe("what a browser fetches ahead", () => {
    it.each(AHEAD)("is right after any number of odd pictures on the page: %s", async (_, how) => {
        const { asks } = portal();
        for (const trick of TRICKS) {
            await asks(trick, { ...SHOWS, ...IN("ana") });
        }
        expect((await asks("/courses/2", { ...how, ...IN("ana") })).text).toBe("/courses/2 for ana");
    });

    it.each(AHEAD)("is nothing that a browser would keep and show, where it is odd itself, and holds nobody: %s", async (_, how) => {
        const { asks, told } = portal();
        for (const path of [...TRICKS, ...TRICKS.map((trick) => trick.replace("?", "/2?"))]) {
            const { status, headers } = await asks(path, { ...how, ...IN("ana") });
            expect([status, headers.get("cache-control")], path).toEqual([503, expect.stringContaining("no-store")]);
        }
        // What is fetched ahead from now on fails as well, and is never the page of somebody who is not signed in. So whoever follows that link asks for it then, as themselves.
        expect((await asks("/courses/3", { ...how, ...IN("ana") })).status).toBe(503);
        expect((await asks("/courses/3", { ...GOES, ...IN("ana") })).text).toBe("/courses/3 for ana");
        const person = await nameOf(OFFICE, GOES, "\nbrowser");
        expect(told().map(({ visitor }) => visitor)).not.toContain(person);
    });
});

describe("beside somebody in the same office who is locked out in their browser", () => {
    it("films go on playing on a telephone, and other people's programs go on working", async () => {
        const { asks, lockedOut, told } = portal();
        const theirs: [string, string, Said][] = [["a telephone", "/films/7.mp4", TELEPHONE], ["an app", "/api/courses", { "user-agent": "PortalApp/3 (Android)" }], ["a calendar", "/courses/dates", { "user-agent": "Microsoft Office/16.0" }]];
        await lockedOut({ ...GOES, ...IN("luis") });
        for (const [name, path, says] of theirs) {
            expect((await asks(path, { ...says, ...IN("ana") })).text, name).toBe(`${path} for ana`);
        }
        const [browser, itsProgram] = [await nameOf(OFFICE, GOES, "\nbrowser"), await nameOf(OFFICE, GOES)];
        expect((await asks("/courses/1", { ...GOES, ...IN("luis") })).status, "they themselves are out").toBe(302);
        expect((await asks("/courses/1", { "user-agent": AGENT, ...IN("luis") })).status, "and so is a program that goes by their browser's name").toBe(302);
        expect(told().filter(({ tripped }) => tripped.length > 0).at(-1)).toMatchObject({ address: "" });
        expect(itsProgram).not.toBe(browser);
    });

    it("live connections go on for their colleagues, in Chrome as well, that says next to nothing of them", async () => {
        const { asks, lockedOut } = portal({ kind: "cloudflare" });
        const live = (origin = "https://shop.example.com"): Said => ({ "user-agent": AGENT, "accept-language": "en-GB", upgrade: "websocket", connection: "Upgrade", "sec-websocket-version": "13", origin, host: "shop.example.com" });
        // The plugin has seen that the website takes her login.
        expect((await asks("/courses/1", { ...GOES, ...IN("ana") })).status).toBe(200);
        await lockedOut({ ...GOES, ...IN("luis") });
        expect((await asks("/courses/2", { ...GOES, ...IN("ana") })).text).toBe("/courses/2 for ana");
        expect((await asks("/live", { ...live(), ...IN("ana") })).text).toBe("/live for ana");
        expect((await asks("/live", { ...live(), ...IN("luis") })).status, "whoever is out is out there too").not.toBe(200);
    });

    it("a program that is caught still takes every other one at that address with it, but for whatever only plays a film", async () => {
        const { asks, clock } = portal();
        await asks("/.env", { "user-agent": "curl/8.7.1" });
        expect((await asks("/api/courses", { "user-agent": "PortalApp/3", ...IN("ana") })).status).toBe(401);
        for (const says of [TELEPHONE, { "user-agent": "SomePlayer/2", range: "bytes=0-" }]) {
            expect((await asks("/films/7.mp4", { ...says, ...IN("ana") })).text, says["user-agent"]).toBe("/films/7.mp4 for ana");
        }
        // One that does something itself is held for it.
        await asks(TRICKS[0], TELEPHONE);
        expect((await asks("/films/7.mp4", { ...TELEPHONE, ...IN("ana") })).status).toBe(401);
        clock.at += HOLD_NEARBY_MS;
        expect((await asks("/api/courses", { "user-agent": "PortalApp/3", ...IN("ana") })).status, "half an hour later").toBe(200);
    });
});

describe("Internet Explorer, that many a company has Edge open its own pages with", () => {
    it("is a person's: one odd link is one, three are a lock, and that is over after an hour", async () => {
        const { asks, clock } = portal();
        const ida = { ...EXPLORER, ...IN("ida") };
        await asks(TRICKS[0], ida);
        await asks(TRICKS[1], ida);
        expect((await asks("/courses/1", ida)).text).toBe("/courses/1 for ida");
        await asks(TRICKS[2], ida);
        expect((await asks("/courses/1", ida)).status).toBe(302);
        clock.at += HOLD_PERSON_MS + 1;
        expect((await asks("/courses/1", ida)).text).toBe("/courses/1 for ida");
    });
});

describe("a website without https, where no browser says where a request comes from", () => {
    it("goes on taking them for people's once somebody there has a live connection", async () => {
        const { asks } = portal();
        const plain: Said = { "user-agent": AGENT, "accept-language": "en-GB", accept: "text/html,*/*;q=0.8" };
        expect((await asks("/live", { ...plain, upgrade: "websocket", origin: "https://shop.example.com", host: "shop.example.com", ...IN("eva") }, "192.0.2.5")).status).toBe(200);
        await asks(TRICKS[0], { ...plain, ...IN("ana") });
        expect((await asks("/courses/1", { ...plain, ...IN("ana") })).text, "one odd link is one").toBe("/courses/1 for ana");
    });
});

describe("a television, whose browser says a part of what browsers say today", () => {
    it("is a person's, and so is Internet Explorer where it shows a page as an older one of itself", async () => {
        const others: Said[] = [
            { "user-agent": "Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Safari/537.36 WebAppManager", "accept-language": "en-GB", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate" },
            { "user-agent": "Mozilla/4.0 (compatible; MSIE 7.0; Windows NT 10.0; WOW64; Trident/7.0; .NET4.0C; .NET4.0E)", "accept-language": "en-GB" },
        ];
        for (const says of others) {
            const { asks } = portal();
            // Everybody else's says all of it, so it is known here that browsers do.
            await asks("/courses/1", { ...GOES, ...IN("ana") }, "192.0.2.5");
            await asks(TRICKS[0], { ...says, ...IN("ida") });
            expect((await asks("/courses/1", { ...says, ...IN("ida") })).text, says["user-agent"]).toBe("/courses/1 for ida");
        }
    });
});
