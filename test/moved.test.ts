// A website that listens elsewhere since: whoever stands in front of it hears of that from its web server's settings, and goes there once the web server does.

import * as fs from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import { spareIn } from "../src/caddy.js";
import { hasReadSince } from "../src/machine.js";
import { placesOf, type Seen, seenFrom, seenSaid, settingsFrom, settingsSaid } from "../src/moved.js";
import { type Place, placeFrom, placeSaid } from "../src/place.js";
import { StandIn } from "./stand-in.js";

/** Set to a time, all files bear that one, whenever they were changed. */
const disk = vi.hoisted(() => ({ knowsOnly: null as number | null }));
vi.mock("node:fs", async (original) => {
    const real = await original<typeof import("node:fs")>();
    const looks = (look: (...words: never[]) => unknown) => (...words: never[]) => {
        const seen = look(...words);
        return disk.knowsOnly === null ? seen : Object.assign(seen as object, { ctimeMs: disk.knowsOnly, mtimeMs: disk.knowsOnly });
    };
    return { ...real, statSync: looks(real.statSync as never), lstatSync: looks(real.lstatSync as never) };
});

const machines: StandIn[] = [];
afterEach(() => {
    disk.knowsOnly = null;
    machines.splice(0).forEach((machine) => machine.gone());
});

const FILE = "/etc/nginx/sites-enabled/shop";
const [NAME, PORT] = ["shop.com", 20001];
const WORKER = "nginx: worker process                   ";
const placeAt = (port: number) => placeFrom(`127.0.0.1:${port}`) as Place;
/** What stands in the settings for a website: where it comes back to, and where the lines that count lead whenever the plugin is not there. */
const ours = (back: number, counts: number, name = NAME) => `# Cantic Maze for ${name} begins. Before: proxy_pass http://127.0.0.1:${back};\nserver 127.0.0.1:${PORT} max_fails=0;\nserver 127.0.0.1:${counts} max_fails=0 backup;\n# Cantic Maze for ${name} ends.\n`;
const [LONG_AGO, NOW] = [500, 0];

/** What was seen of its files: what comes back, what counts, and where it was to be looked for. */
const seenAs = (comesBack: number, counts: number, to: number): Seen => ({ comesBack: placeAt(comesBack), counts: placeAt(counts), to: placeAt(to) });

/** A machine with a web server, and what is said there of a website's places. */
function on({ behind = "nginx", saw = null as Seen | null, files = [FILE], text = ours(3000, 3000) } = {}) {
    const machine = new StandIn();
    machines.push(machine);
    machine.put(FILE, text);
    const told: Seen[] = [];
    const { to, went } = placesOf({ name: NAME, files }, { was: placeAt(3000), saw, port: PORT, behind, sees: (seen) => void told.push(seen) }, machine);
    const runs = (title: string, ago: number) => machine.runs({ exe: "", words: [title], uid: 33, since: Number(/btime (\d+)/.exec(machine.text("/proc/stat"))?.[1]) + 100_000 - Date.now() / 1000 + ago });
    let workers: number[] = [];
    return {
        machine,
        runs,
        /** What is told on for the one that stands there next, the last of it. */
        told: () => told.at(-1) ?? null,
        went: (port: number) => went(placeAt(port)),
        says: async () => (await to()).map((place) => placeSaid(place).replace(/^http:\/\/(?:localhost|127\.0\.0\.1):/, "")),
        write: (said: string) => machine.put(FILE, said),
        /** Its web server has these workers now, and no others. */
        works(...all: [title: string, ago: number][]) {
            workers.forEach((pid) => machine.ends(pid));
            workers = all.map(([title, ago]) => runs(title, ago));
        },
    };
}

describe("where a website is looked for", () => {
    it("is where it was, as long as its web server's files say nothing else", async () => {
        const its = on();
        its.works([WORKER, LONG_AGO]);
        expect(await its.says()).toEqual(["3000"]);
        its.write(`# A word of theirs.\n${ours(3000, 3000)}${ours(4000, 4000, "other.com")}`);
        expect(await its.says()).toEqual(["3000"]);
    });

    it("is where they say, once the web server has read them, and it is known what is to come", async () => {
        const its = on();
        let before = "3000";
        // Whatever was written last counts, also where that is an old place once more, and whichever of the two lines somebody has left as it was.
        const all = [[4000, 4000, "4000"], [3000, 4000, "3000"], [3000, 5000, "5000"], [6000, 5000, "6000"], [6000, 4000, "4000"], [4000, 4000, "4000"], [3000, 3000, "3000"], [4000, 3000, "4000"], [3000, 3000, "3000"]] as const;
        for (const [back, counts, to] of all) {
            const isElsewhere = to !== before;
            its.works([WORKER, LONG_AGO]);
            its.write(ours(back, counts));
            expect(await its.says(), `written, and not read yet: ${back}, ${counts}`).toEqual(isElsewhere ? [before, to] : [to]);
            expect(await its.says()).toEqual(isElsewhere ? [before, to] : [to]);
            its.works([WORKER, NOW]);
            expect(await its.says(), "read").toEqual([to]);
            // And it stays that way, whatever else is done to the file.
            its.works([WORKER, LONG_AGO]);
            fs.chmodSync(its.machine.at(FILE), 0o600);
            expect(await its.says()).toEqual([to]);
            before = to;
        }
    });

    it("is seen also where two changes bear the same time, as on a disk that only knows whole seconds", async () => {
        disk.knowsOnly = Math.floor(Date.now() / 1000) * 1000;
        const its = on();
        its.works([WORKER, NOW]);
        for (const port of [4000, 5000, 6000]) {
            its.write(ours(port, port));
            expect(await its.says()).toEqual([String(port)]);
            expect(await its.says()).toEqual([String(port)]);
        }
    });

    it("is one of two for as long as nobody has written anything else, whatever is done to the file", async () => {
        const its = on({ text: ours(3000, 4000) });
        expect(await its.says()).toEqual(["4000", "3000"]);
        its.write(ours(3000, 4000));
        fs.chmodSync(its.machine.at(FILE), 0o600);
        expect(await its.says()).toEqual(["4000", "3000"]);
    });

    it("needs no proof where it was found there before", async () => {
        const its = on({ saw: seenAs(4000, 4000, 4000), text: ours(4000, 4000) });
        its.works([WORKER, LONG_AGO]);
        expect(await its.says()).toEqual(["4000"]);
    });

    it("is told to the one that stands there next, which could not know what was written last", async () => {
        const its = on();
        its.write(ours(4000, 4000));
        expect(await its.says()).toEqual(["4000"]);
        its.write(ours(3000, 4000));
        expect(await its.says()).toEqual(["3000"]);
        const said = seenSaid(its.told() as Seen);
        expect(seenFrom(said)).toEqual(seenAs(3000, 4000, 3000));
        const next = on({ saw: seenFrom(said), text: ours(3000, 4000) });
        expect(await next.says()).toEqual(["3000"]);
        // It goes on from there.
        next.write(ours(3000, 5000));
        expect(await next.says()).toEqual(["5000"]);
        expect([seenFrom(""), seenFrom("||")]).toEqual([null, null]);
        expect(seenFrom(seenSaid({ comesBack: null, counts: placeFrom("unix:/run/shop.sock"), to: placeAt(3000) }))).toEqual({ comesBack: null, counts: placeFrom("unix:/run/shop.sock"), to: placeAt(3000) });
    });

    it("tells nobody before the web server goes by it", async () => {
        const its = on();
        its.works([WORKER, LONG_AGO]);
        its.write(ours(4000, 4000));
        expect(await its.says()).toEqual(["3000", "4000"]);
        expect(its.told()).toBeNull();
        its.works([WORKER, NOW]);
        expect(await its.says()).toEqual(["4000"]);
        expect(its.told()).toEqual(seenAs(4000, 4000, 4000));
    });

    it("is one of two where nobody has seen which was written last, and then the one where it was found", async () => {
        for (const found of [4000, 3000]) {
            const its = on({ text: ours(3000, 4000) });
            // As after a new start of the machine.
            expect(await its.says()).toEqual(["4000", "3000"]);
            expect(await its.says()).toEqual(["4000", "3000"]);
            its.went(found);
            expect(await its.says()).toEqual([String(found)]);
            expect(its.told()).toEqual(seenAs(3000, 4000, found));
            // From here on somebody sees it.
            its.write(ours(5000, 4000));
            expect(await its.says()).toEqual(["5000"]);
            its.went(5000);
            expect(await its.says()).toEqual(["5000"]);
        }
        // Where its web server has not read that yet, it is where it was, and nobody has chosen anything by going there.
        const its = on({ text: ours(3000, 4000) });
        its.works([WORKER, LONG_AGO]);
        expect(await its.says()).toEqual(["3000", "4000"]);
        its.went(3000);
        expect(await its.says()).toEqual(["3000", "4000"]);
        its.works([WORKER, NOW]);
        expect(await its.says()).toEqual(["4000", "3000"]);
        // What its owner has written into their own line is no matter of doubt: where nobody listens there, visitors go to the other one by themselves.
        expect(await on({ text: ours(4000, 3000) }).says()).toEqual(["4000"]);
        expect(await on({ text: ours(5000, 4000) }).says()).toEqual(["5000"]);
    });

    it("stays the same where the files say nothing of it any more, or only half", async () => {
        const its = on();
        its.write(ours(4000, 4000));
        expect(await its.says()).toEqual(["4000"]);
        for (const text of ["", "server { proxy_pass http://127.0.0.1:5000; }\n", ours(5000, 5000).split("\n").slice(0, 2).join("\n")]) {
            its.works([WORKER, LONG_AGO]);
            its.write(text);
            expect((await its.says())[0], text).toBe("4000");
        }
        fs.rmSync(its.machine.at(FILE));
        expect((await its.says())[0]).toBe("4000");
    });

    it("may stand in a file of its own, where nginx has a group of servers for several websites", async () => {
        const [group, servers] = ["/etc/nginx/conf.d/app.conf", (port: number) => `upstream app { server 127.0.0.1:${port}; }\n`];
        const its = on({ files: [FILE, group], text: ours(3000, 3000).replace("proxy_pass http://127.0.0.1:3000", "proxy_pass http://app") });
        its.machine.put(group, servers(3000));
        its.works([WORKER, LONG_AGO]);
        expect(await its.says()).toEqual(["3000"]);
        // Such a file is made anew each time, and put in the place of the one before.
        its.machine.put(`${group}.new`, servers(4000));
        fs.utimesSync(its.machine.at(`${group}.new`), 1_000, 1_000);
        fs.renameSync(its.machine.at(`${group}.new`), its.machine.at(group));
        expect(await its.says()).toEqual(["3000", "4000"]);
        its.works([WORKER, NOW]);
        expect(await its.says()).toEqual(["4000"]);
    });

    it("is told in one line, as it is handed over", () => {
        const settings = { name: "shop.com:8080", files: [FILE, "/etc/nginx/conf.d/a file.conf"] };
        expect(settingsFrom(settingsSaid(settings))).toEqual(settings);
    });
});

describe("whether a web server has read its files since", () => {
    const since = (webServer: string, ...all: [title: string, ago: number][]) => {
        const { machine, works } = on();
        works(...all);
        return hasReadSince(machine, webServer, Date.now() - 10_000);
    };

    it("is seen by nginx's workers, all of them that still take visitors", () => {
        expect(since("nginx", [WORKER, NOW], [WORKER, NOW])).toBe(true);
        expect(since("nginx", [WORKER, LONG_AGO], [WORKER, LONG_AGO])).toBe(false);
        // One that fell over was made anew: the others have read no more than before.
        expect(since("nginx", [WORKER, LONG_AGO], [WORKER, NOW])).toBe(false);
        expect(since("nginx", ["nginx: worker process is shutting down", LONG_AGO], ["nginx: master process nginx", LONG_AGO], [WORKER, NOW])).toBe(true);
    });

    it("is seen by one of Apache's, where those of before finish what they have begun and are called as they were", () => {
        expect(since("Apache", ["/usr/sbin/apache2", LONG_AGO], ["/usr/sbin/apache2", NOW])).toBe(true);
        expect(since("Apache", ["/usr/sbin/httpd", LONG_AGO], ["/usr/sbin/httpd", LONG_AGO])).toBe(false);
        expect(since("Apache", ["/usr/sbin/httpd.worker", NOW])).toBe(true);
    });

    it("is not known where nobody sees them", async () => {
        expect(since("nginx", ["/usr/sbin/apache2", NOW])).toBeNull();
        expect(since("Caddy", ["/usr/bin/caddy", NOW])).toBeNull();
        // Then its files are taken at their word.
        const its = on();
        its.write(ours(4000, 4000));
        expect(await its.says()).toEqual(["4000"]);
    });
});

describe("Caddy, which has no workers and says what it goes by", () => {
    const caddy = (back: string, counts: string) => `# Cantic Maze for ${NAME} begins. Before: reverse_proxy ${back}\nvars cantic_maze_${PORT} ${counts}\nvars @cantic_maze_${PORT} cantic_maze_${PORT} 127.0.0.1:${PORT}\n# Cantic Maze for ${NAME} ends.\n`;
    /** As it answers that. A second website may be there already where this one is to go. */
    const goesBy = (to: string) => ({ apps: { http: { servers: { srv0: { routes: [{ handle: [{ handler: "vars", [`cantic_maze_${PORT}`]: to }, { handler: "vars", [`cantic_maze_${PORT}`]: `127.0.0.1:${PORT}` }] }, { handle: [{ handler: "reverse_proxy", upstreams: [{ dial: "127.0.0.1:4000" }] }] }] } } } } });

    it("is asked where it sends visitors now", async () => {
        const its = on({ behind: "Caddy", text: caddy("127.0.0.1:3000", "127.0.0.1:3000") });
        its.machine.caddy = goesBy("127.0.0.1:3000");
        expect([await its.says(), its.machine.asked]).toEqual([["3000"], []]);
        its.write(caddy("127.0.0.1:4000", "127.0.0.1:4000"));
        expect(await its.says()).toEqual(["3000", "4000"]);
        its.machine.caddy = goesBy("127.0.0.1:4000");
        expect([await its.says(), its.machine.asked]).toEqual([["4000"], ["localhost:2019", "localhost:2019"]]);
        expect([await its.says(), its.machine.asked.length]).toEqual([["4000"], 2]);
    });

    it("is asked where its owner has it answer, and is not needed where it does not", async () => {
        const its = on({ behind: "Caddy", text: `{\n\tadmin unix//run/caddy/admin.sock\n}\n${caddy("127.0.0.1:4000", "127.0.0.1:4000")}` });
        its.machine.caddy = goesBy("127.0.0.1:3000");
        expect([await its.says(), its.machine.asked]).toEqual([["3000", "4000"], ["unix//run/caddy/admin.sock"]]);
        its.machine.caddy = null;
        expect(await its.says()).toEqual(["4000"]);
    });

    it("never hears of a remark, which only a program changes by itself", async () => {
        const its = on({ behind: "Caddy", text: caddy("127.0.0.1:3000", "127.0.0.1:3000") });
        its.machine.caddy = goesBy("127.0.0.1:3000");
        its.write(caddy("127.0.0.1:4000", "127.0.0.1:3000"));
        expect(await its.says()).toEqual(["4000"]);
        its.write(caddy("127.0.0.1:3000", "127.0.0.1:3000"));
        expect(await its.says()).toEqual(["3000"]);
    });

    it("may ask the places itself whether they are well, and then has both of them", () => {
        const places = (dials: string[]) => spareIn({ apps: [{ handler: "reverse_proxy", upstreams: dials.map((dial) => ({ dial })) }] }, PORT).map((place) => place && placeSaid(place));
        expect(places([`127.0.0.1:${PORT}`, "127.0.0.1:4000"])).toEqual(["http://127.0.0.1:4000"]);
        expect(places([`127.0.0.1:${PORT}`, "unix//run/shop.sock"])).toEqual(["unix:/run/shop.sock"]);
        expect(places([`127.0.0.1:${PORT}`, ":4000"])).toEqual(["http://localhost:4000"]);
        expect(places(["127.0.0.1:4000"])).toEqual([]);
        expect(spareIn(null, PORT)).toEqual([]);
    });
});
