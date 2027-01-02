// What this computer keeps of its owner's websites (kept.ts). A private link is told once and is nowhere else, so none may get lost here.

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Surroundings } from "../src/cli.js";
import { forget, isKeptDamaged, keep, type Kept, kept, renew, whyShut } from "../src/kept.js";
import { buildInto } from "./built.js";

/** What was given to somebody, by the names it was opened by. Only root may give anything away, and these tests are not run by root. */
const gave: { what: string; uid: number; gid: number }[] = [];
const opened = vi.hoisted(() => new Map<number, string>());
/** What is root's on this computer, for all that anybody here can tell. */
const roots = vi.hoisted(() => ({ are: (_: string): boolean => false }));
vi.mock("node:fs", async (real) => {
    const its = await real<typeof fs>();
    return {
        ...its,
        openSync: (...given: Parameters<typeof fs.openSync>) => {
            const at = its.openSync(...given);
            opened.set(at, String(given[0]));
            return at;
        },
        statSync: (...given: Parameters<typeof fs.statSync>) => {
            const it = its.statSync(...given);
            return it !== undefined && roots.are(String(given[0])) ? Object.assign(it, { uid: 0, gid: 0 }) : it;
        },
        fchownSync: (at: number, uid: number, gid: number) => void gave.push({ what: opened.get(at) ?? "", uid, gid }),
    };
});

let folder: string;
beforeEach(() => {
    folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kept-")));
    gave.length = 0;
});
afterEach(() => {
    vi.restoreAllMocks();
    roots.are = () => false;
    fs.rmSync(folder, { recursive: true, force: true });
});

const a = (name: string): Kept => ({ site: `https://${name}.example`, ownerUrl: `https://maze.cantic.ai/s/co_${name}`, key: name, siteKey: `cd_${name}` });
function computer() {
    const [home, lines] = [path.join(folder, "home", "cantic-maze"), [] as string[]];
    const around = { home, out: (line: string) => void lines.push(line) } as unknown as Surroundings;
    return { around, lines, home, file: path.join(home, "websites.json"), names: () => kept(around).map(({ key }) => key) };
}
/** Whoever is root may do everything. */
const isRoot = process.getuid?.() === 0;

describe("what is kept", () => {
    it("is for its owner alone, the newest first, and goes again", () => {
        const { around, file, names, home } = computer();
        expect(["ana", "ben", "cid"].map((name) => keep(around, a(name)))).toEqual([true, true, true]);
        expect(names()).toEqual(["cid", "ben", "ana"]);
        expect([file, home].map((at) => (fs.statSync(at).mode & 0o777).toString(8))).toEqual(process.platform === "win32" ? expect.anything() : ["600", "700"]);
        expect(forget(around, a("ben"))).toBe(true);
        expect(names()).toEqual(["cid", "ana"]);
        expect(fs.readdirSync(home), "and nothing else is left there").toEqual(["websites.json"]);
    });

    it("changes only in what somebody changes: an installer that runs at the same time may have written the rest", () => {
        const { around } = computer();
        keep(around, a("ana"));
        const [asItWas] = kept(around);
        renew(around, [[asItWas, { list: "https://maze.cantic.ai/a/cg_0a" }]]);
        renew(around, [[asItWas, { isOneOfMany: true, folder: undefined }]]);
        expect(kept(around)).toEqual([{ ...a("ana"), list: "https://maze.cantic.ai/a/cg_0a", isOneOfMany: true }]);
    });

    it("stays where its owner has put it, with a link to it in its place", () => {
        const { around, file, home, names } = computer();
        const elsewhere = path.join(folder, "my-own.json");
        fs.writeFileSync(elsewhere, JSON.stringify([a("ana")]));
        fs.mkdirSync(home, { recursive: true });
        fs.symlinkSync(elsewhere, file);
        expect(keep(around, a("ben"))).toBe(true);
        expect([fs.lstatSync(file).isSymbolicLink(), names()]).toEqual([true, ["ben", "ana"]]);
        expect(fs.readFileSync(elsewhere, "utf8")).toContain("co_ben");
    });

    it("is not kept inside a container, and that is said to whoever asks", () => {
        const around = { home: "" } as Surroundings;
        expect([keep(around, a("ana")), kept(around), isKeptDamaged(around)]).toEqual([false, [], false]);
    });
});

describe("several installers at the same time", () => {
    it("lose nothing of each other's", async () => {
        const { around, home, names } = computer();
        // As they are run: each a program of its own.
        const to = path.join(folder, "built");
        buildInto(to);
        fs.writeFileSync(path.join(to, "package.json"), '{ "type": "module" }');
        const program = `const { keep } = await import(${JSON.stringify(pathToFileURL(path.join(to, "kept.js")).href)});
            const [home, who, at] = process.argv.slice(1);
            while (Date.now() < Number(at)) {}
            for (let nth = 0; nth < 5; nth++) {
                const name = who + "-" + nth;
                if (!keep({ home, out: console.log }, { site: "https://" + name + ".example", ownerUrl: "https://maze.cantic.ai/s/co_" + name, key: name })) process.exitCode = 1;
            }`;
        const at = String(Date.now() + 1_500);
        const each = ["ana", "ben", "cid", "dan", "eve", "fay", "gus", "hal"];
        const codes = await Promise.all(each.map((who) => new Promise((resolve) => void spawn(process.execPath, ["--input-type=module", "-e", program, home, who, at], { stdio: "ignore" }).on("close", resolve))));
        expect(codes).toEqual(each.map(() => 0));
        expect(names().sort()).toEqual(each.flatMap((who) => [0, 1, 2, 3, 4].map((nth) => `${who}-${nth}`)).sort());
        expect(isKeptDamaged(around)).toBe(false);
        expect(fs.readdirSync(home)).toEqual(["websites.json"]);
    }, 60_000);

    it("wait for the one that is writing", async () => {
        const { around, file, names } = computer();
        keep(around, a("ana"));
        fs.writeFileSync(`${file}.lock`, "");
        // Another program ends it: this one does nothing else while it waits.
        const other = spawn(process.execPath, ["-e", "setTimeout(() => require('node:fs').rmSync(process.argv[1]), 300)", `${file}.lock`], { stdio: "ignore" });
        const over = new Promise((resolve) => other.on("close", resolve));
        expect(keep(around, a("ben"))).toBe(true);
        expect(names()).toEqual(["ben", "ana"]);
        await over;
    });

    it("go on where one was stopped in the middle of it", () => {
        const { around, file, names, home } = computer();
        keep(around, a("ana"));
        fs.writeFileSync(`${file}.lock`, "");
        expect(keep(around, a("ben"))).toBe(true);
        expect([names(), fs.readdirSync(home)]).toEqual([["ben", "ana"], ["websites.json"]]);
    }, 20_000);
});

describe.skipIf(process.platform === "win32")("with sudo, where the home folder stays the person's own, as on a Mac", () => {
    const asRoot = () => vi.spyOn(process, "getuid").mockReturnValue(0);
    const names = () => gave.map(({ what }) => path.relative(folder, what).replace(String(process.pid), "<pid>"));

    it("all that is made there is theirs: nobody else may read it", () => {
        const { around } = computer();
        const { uid, gid } = fs.statSync(folder);
        asRoot();
        expect(keep(around, a("ana"))).toBe(true);
        expect(names()).toEqual(["home", "home/cantic-maze", "home/cantic-maze/websites.json.<pid>"]);
        expect(gave.every((one) => one.uid === uid && one.gid === gid)).toBe(true);
        // Once more: our own folder and the file, and nothing of what was there before us.
        gave.length = 0;
        expect(keep(around, a("ben"))).toBe(true);
        expect(names()).toEqual(["home/cantic-maze", "home/cantic-maze/websites.json.<pid>"]);
    });

    it("what root had made there before is theirs again", () => {
        const { around, home } = computer();
        keep(around, a("ana"));
        const { uid, gid } = fs.statSync(folder);
        roots.are = (at) => at.startsWith(path.dirname(home));
        asRoot();
        expect(keep(around, a("ben"))).toBe(true);
        expect(names()).toEqual(["home/cantic-maze", "home/cantic-maze/websites.json.<pid>"]);
        expect(gave.every((one) => one.uid === uid && one.gid === gid)).toBe(true);
    });

    it("nothing is given away where all of it is root's own", () => {
        const { around } = computer();
        roots.are = () => true;
        asRoot();
        expect([keep(around, a("ana")), keep(around, a("ben")), gave]).toEqual([true, true, []]);
    });

    it("a folder that is kept in another place is left as it is", () => {
        const { around, home, file } = computer();
        const elsewhere = path.join(folder, "my-own");
        fs.mkdirSync(elsewhere);
        fs.mkdirSync(path.dirname(home));
        fs.symlinkSync(elsewhere, home);
        asRoot();
        expect(keep(around, a("ana"))).toBe(true);
        expect(names()).toEqual(["home/cantic-maze/websites.json.<pid>"]);
        expect(fs.readFileSync(file, "utf8")).toContain("co_ana");
    });

    it("changes nobody's rights where it is not root that runs it", () => {
        const { around } = computer();
        expect([keep(around, a("ana")), keep(around, a("ben")), gave]).toEqual([true, true, []]);
    });
});

describe("where something is wrong with this computer", () => {
    it("what is there stays as it is until the new one is written down as a whole", () => {
        const { around, file, names, home } = computer();
        keep(around, a("ana"));
        // The new one is written beside it first, and that cannot be done here.
        fs.mkdirSync(path.join(home, `websites.json.${process.pid}`, "full"), { recursive: true });
        const before = fs.readFileSync(file, "utf8");
        expect(keep(around, a("ben")), "whoever wants to keep a link hears that it is not kept").toBe(false);
        expect([fs.readFileSync(file, "utf8"), names()]).toEqual([before, ["ana"]]);
        expect(fs.existsSync(`${file}.lock`), "and nobody is held up by that").toBe(false);
    });

    it.skipIf(isRoot || process.platform === "win32")("nothing is written over that cannot be read", () => {
        const { around, file } = computer();
        keep(around, a("ana"));
        fs.chmodSync(file, 0o000);
        expect(keep(around, a("ben"))).toBe(false);
        fs.chmodSync(file, 0o600);
        expect(fs.readFileSync(file, "utf8")).toContain("co_ana");
    });

    it.skipIf(isRoot || process.platform === "win32")("whoever may not read what is theirs hears how they get it back", () => {
        const { around, file, home } = computer();
        expect(whyShut(around), "nothing is there yet").toBe("");
        keep(around, a("ana"));
        expect(whyShut(around)).toBe("");
        for (const [shut, folder] of [[file, home], [home, home], [path.dirname(home), path.dirname(home)]] as const) {
            const { mode } = fs.statSync(shut);
            fs.chmodSync(shut, 0o000);
            const why = whyShut(around);
            fs.chmodSync(shut, mode);
            expect(why).toContain(`are kept in ${home}, and you may not read them there.`);
            expect(why).toContain(`\n  sudo chown -R ${process.getuid?.()}:${process.getgid?.()} "${folder}"\n`);
        }
        expect(whyShut({ ...around, home: "" }), "nothing is kept inside a container").toBe("");
    });

    it("a damaged file is put aside, and that is said: a private link may still be read in it", () => {
        const { around, file, names, lines, home } = computer();
        keep(around, a("ana"));
        const half = fs.readFileSync(file, "utf8").slice(0, -20);
        fs.writeFileSync(file, half);
        expect([names(), isKeptDamaged(around)]).toEqual([[], true]);
        expect(keep(around, a("ben"))).toBe(true);
        expect([names(), isKeptDamaged(around)]).toEqual([["ben"], false]);
        const aside = fs.readdirSync(home).find((name) => name.startsWith("websites.json.damaged-")) ?? "";
        expect(fs.readFileSync(path.join(home, aside), "utf8")).toBe(half);
        expect(lines).toEqual([`What this computer had kept of your websites is damaged, and could not be read. It is here now: ${fs.realpathSync(home)}/${aside}`]);
    });

    it("an empty file is none that is damaged", () => {
        const { around, file, home, names, lines } = computer();
        fs.mkdirSync(home, { recursive: true });
        fs.writeFileSync(file, "\n");
        expect([keep(around, a("ana")), names(), lines]).toEqual([true, ["ana"], []]);
    });
});
