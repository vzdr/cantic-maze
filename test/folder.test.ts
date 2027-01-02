// Which websites a Worker stands in front of is written nowhere in its folder: the computer has noted it, together with where that folder is. It may get another name, be moved, or be
// copied. And the line to paste takes the place of the one from before, so it has to hold the keys of all of them.

import * as fs from "node:fs";
import * as path from "node:path";

import { describe, expect, it } from "vitest";

import { markOf } from "../src/kept.js";
import { EXPRESS, folderOf, fromBefore, keptOf, notedOf, on, onThePage, pageOf, WORKER, worker } from "./worker.js";

const [ANA, BEN, UAT, EVE] = ["www.ana.example", "shop.ben.example", "uat.ben.example", "eve.example"];
const RUN = "npx @cantic/maze@latest";
type One = ReturnType<typeof worker>;

/** The same Worker in another folder of the same person, on the same computer. */
function copied(one: One, sendsOn: Record<string, string> = {}): One {
    const other = worker(sendsOn, WORKER, one.alike);
    fs.cpSync(one.dir, other.dir, { recursive: true });
    return other;
}
/** The same where the folder from before is gone: it has got another name, or was moved. */
function moved(one: One, sendsOn: Record<string, string> = {}): One {
    const other = copied(one, sendsOn);
    fs.rmSync(one.dir, { recursive: true });
    return other;
}
/** The same as it comes from the repository: the key in its settings is not part of that. */
function cloned(one: One): One {
    const other = copied(one);
    fs.rmSync(path.join(other.dir, ".env"), { force: true });
    return other;
}
/** A Worker's folder on another computer: it has the same service, and knows nothing of what the first one has noted. Whoever signs up on the maze's own page is as unknown here. */
const onAnotherComputer = (one: One): One => worker({}, WORKER, { home: worker().alike.home, service: one.alike.service });
/** Does something while a folder is not there, as on a disk that is not plugged in. */
async function without<T>({ dir }: One, does: () => Promise<T>): Promise<T> {
    fs.renameSync(dir, `${dir}-aside`);
    try {
        return await does();
    } finally {
        fs.renameSync(`${dir}-aside`, dir);
    }
}
/** Which folder each website is noted for. */
const foldersOf = (one: One) => Object.fromEntries(keptOf(one).map(({ site, folder }) => [new URL(site).host, folder]));
const line = (...keys: [string, number][]) => keys.map(([site, nth]) => `${site}=cd_${nth}`).join(",");
/** What is said of a Worker's only website until now where another one joins it. */
const TAKE_IT_OUT = `If it isn't behind this Worker, take it out of the line: ${RUN} remove ${ANA}`;

describe("a Worker's folder that goes by another name now, or is at another place", () => {
    it.each([
        ["nobody looks on", null],
        ["its owner wants one more on the list", "y"],
        ["its owner does not", "n"],
    ])("keeps the keys of its websites, also where one more is named with them: %s", async (_, says) => {
        const one = worker();
        await one.run(ANA, BEN);
        const now = moved(one);
        const { code, said } = says === null ? await now.run(ANA, BEN, EVE) : await now.watched([says, says], ANA, BEN, EVE);
        expect(code).toBe(0);
        expect(said).toContain(`This Worker goes on with ${ANA} and ${BEN}: this computer knows them from ${one.dir}, where there is no Worker any more.\n`);
        expect(said).toContain(`${ANA} is signed up already, and keeps its key.\n`);
        expect(now.pasted(said)).toBe(line([ANA, 1], [BEN, 2], [EVE, 3]));
        expect(now.signedUp).toHaveLength(3);
        expect(on(now), "they are named in one line").toEqual([ANA, BEN, EVE]);
        expect(foldersOf(now)).toEqual({ [ANA]: now.dir, [BEN]: now.dir, [EVE]: now.dir });
        // From now on it is a folder like any other.
        const again = await now.run("update");
        expect(again.code).toBe(0);
        expect(again.said).not.toContain("goes on with");
    });

    it("goes on with all of them where one is named, however that is typed", async () => {
        for (const [typed, ...more] of [[BEN], ["ana.example"], [`https://${ANA}/`], [ANA, "--list", pageOf()], ["--dir", ".", UAT]]) {
            const one = worker();
            await one.run(ANA, BEN, UAT);
            const now = moved(one, { "ana.example": ANA });
            const { code, said } = await now.run(typed, ...more);
            expect([code, now.pasted(said)], typed).toEqual([0, line([ANA, 1], [BEN, 2], [UAT, 3])]);
            expect(now.signedUp, typed).toHaveLength(3);
        }
    });

    it("goes on with them where a new one is named first", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const now = moved(one);
        const { code, said } = await now.run(EVE, BEN);
        expect([code, now.pasted(said), now.signedUp.length]).toEqual([0, line([ANA, 1], [BEN, 2], [EVE, 3]), 3]);
    });

    it("has no old key again where it was signed up anew before, as installers did until now", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const before = keptOf(one);
        const now = moved(one);
        fs.rmSync(now.keptFile);
        await now.run(ANA, BEN);
        fs.writeFileSync(now.keptFile, JSON.stringify([...keptOf(now), ...before]));
        for (const words of [[ANA, BEN], [ANA], ["update"]]) {
            const { code, said } = await now.run(...words);
            expect(code).toBe(0);
            expect(said).not.toContain("goes on with");
            expect(said, words.join(" ")).not.toMatch(/=cd_[12]\b/);
        }
        expect(now.pasted((await now.run(EVE)).said)).toBe(line([ANA, 3], [BEN, 4], [EVE, 5]));
    });

    it("says how to go on where only a new one is named, and then has that one in the line as well", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const now = moved(one);
        const first = await now.run(EVE);
        expect(first.code).toBe(0);
        expect(first.said).toContain(
            `and paste this when it asks:\n       cd_3\n     That takes the place of every key it has now. Was this Worker in another folder until now? Then name one of its websites, and it goes on with all of them:\n       ${RUN} ${ANA}   (with ${BEN}, in ${one.dir} until now)\n`,
        );
        const then = await now.run(ANA);
        expect([then.code, now.pasted(then.said)]).toEqual([0, line([ANA, 1], [BEN, 2], [EVE, 3])]);
        expect(now.signedUp).toHaveLength(3);
        expect((await now.run(ANA)).said).not.toContain("in another folder until now");

        // The same with several new ones at once.
        const several = moved(now);
        const { said } = await several.run(UAT, "new.ben.example");
        expect(several.pasted(said)).toBe(line([ANA, 1], [BEN, 2], [EVE, 3], [UAT, 4], ["new.ben.example", 5]));
    });

    it("says so as well to whoever names several new ones", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const now = moved(one);
        const { said } = await now.run(UAT, EVE);
        expect(now.pasted(said)).toBe(line([UAT, 3], [EVE, 4]));
        expect(said).toContain(`${line([UAT, 3], [EVE, 4])}\n     That takes the place of every key it has now. Was this Worker in another folder until now? Then name one of its websites, and it goes on with all of them:\n       ${RUN} ${ANA}   (with ${BEN}, in ${one.dir} until now)\n`);
        expect(now.pasted((await now.run(BEN)).said)).toBe(line([ANA, 1], [BEN, 2], [UAT, 3], [EVE, 4]));
    });

    it("hears of it from update and from check, which find nothing there", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const now = moved(one);
        const before = keptOf(one);
        const hint = `Was this Worker in another folder until now? Then name one of its websites, and it goes on with all of them:\n  ${RUN} ${ANA}   (with ${BEN}, in ${one.dir} until now)\nOtherwise set the website up first`;
        const update = await now.run("update");
        expect(update.code).toBe(1);
        expect(update.said).toMatch(/\nStopped: No site key was found in this folder\. /);
        expect(update.said.split("in this folder. ")[1]).toBe(`${hint}: ${RUN} yourwebsite.com`);
        expect(await now.run("check")).toEqual({ code: 1, said: `Stopped: No site key was found in this folder. ${hint} (${RUN} yourwebsite.com), or pass --key.` });
        expect(keptOf(now)).toEqual(before);
        // Each of them takes a name as well.
        const check = await now.run("check", BEN);
        expect(check).toMatchObject({ code: 2, said: expect.stringMatching(new RegExp(`\n${BEN}\nNot connected yet\\.`)) as string });
        expect(check.said).not.toContain(`\n${ANA}\n`);
        expect(keptOf(now), "whoever asks changes nothing").toEqual(before);
        const named = await now.run("update", ANA);
        expect(named.code).toBe(0);
        expect(named.said).toContain("Deploy your Worker: npx wrangler deploy");
        expect(foldersOf(now)).toEqual({ [ANA]: now.dir, [BEN]: now.dir });
    });

    it("hears of none that had the plugin in its own code", async () => {
        const own = folderOf(EXPRESS) as One;
        await own.run(ANA);
        const now = worker({}, WORKER, own.alike);
        fs.rmSync(own.dir, { recursive: true });
        for (const words of [["update"], ["check"], [BEN]]) {
            expect((await now.run(...words)).said, words.join(" ")).not.toContain("in another folder until now");
        }
    });

    it("hears of no more than the latest three, and of none that is still there", async () => {
        const first = worker();
        await first.run(ANA, BEN);
        const gone = [first];
        for (const nth of [1, 2, 3]) {
            const next = folderOf(WORKER, first.alike) as One;
            await next.run(`a${nth}.example`, `b${nth}.example`);
            gone.push(next);
        }
        const there = folderOf(WORKER, first.alike) as One;
        await there.run("there.example", "too.example");
        gone.forEach(({ dir }) => fs.rmSync(dir, { recursive: true }));
        const { said } = await (folderOf(WORKER, first.alike) as One).run("update");
        expect(said.match(/^ {2}npx .*$/gm)).toEqual([1, 2, 3].map((nth) => `  ${RUN} a${nth}.example   (with b${nth}.example, in ${gone[nth].dir} until now)`));
    });

    it("is not asked about where this one is known, or is no Worker", async () => {
        const gone = worker();
        await gone.run(ANA, BEN);
        const several = folderOf(WORKER, gone.alike) as One;
        await several.run("a.example", "b.example");
        const alone = folderOf(WORKER, gone.alike) as One;
        await alone.run("c.example");
        const site = folderOf(EXPRESS, gone.alike) as One;
        fs.rmSync(gone.dir, { recursive: true });
        for (const [one, ...words] of [[several, "a.example"], [several, "d.example"], [several, "update"], [alone, "c.example"], [alone, "update"], [alone, "e.example"], [site, "update"], [site, "check"], [site, "f.example"]] as const) {
            const { said } = await one.run(...words);
            expect(said, words.join(" ")).not.toContain("until now? Then name");
        }
        expect((await site.run("g.example")).said).not.toContain("this Worker");
    });

    it("shows with --dry-run what would become of it, and notes nothing", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const before = keptOf(one);
        const now = moved(one);
        const { code, said } = await now.run(ANA, "--dry-run");
        expect(code).toBe(0);
        expect(said).toContain(`This Worker goes on with ${ANA} and ${BEN}: this computer knows them from ${one.dir}, where there is no Worker any more.\n`);
        expect(now.pasted(said)).toBe(line([ANA, 1], [BEN, 2]));
        expect(keptOf(now)).toEqual(before);
    });

    it("signs nobody up a second time who only says the name when asked", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const now = moved(one);
        const { code, said } = await now.watched([ANA]);
        expect(now.questions).toEqual([expect.stringContaining("What is your website's address?") as string]);
        expect([code, now.signedUp.length]).toEqual([1, 2]);
        expect(said).toContain(`Stopped: ${ANA} is signed up already on this computer, for a Worker whose folder is gone. If that was this one, name it, and it goes on with all of its websites:\n  ${RUN} ${ANA}\nNothing was changed, and nobody was signed up.`);
        expect(now.pasted((await now.run(ANA)).said)).toBe(line([ANA, 1], [BEN, 2]));
    });

    it("is known by the key in its settings, where it has been for one website alone before", async () => {
        const one = worker();
        await one.run(ANA);
        await one.run(ANA, BEN);
        const now = moved(one);
        expect(fs.readFileSync(path.join(now.dir, ".env"), "utf8")).toContain("CANTIC_SITE_KEY=cd_1");
        const update = await now.run("update");
        expect(update.code).toBe(0);
        expect(update.said).toContain(`This Worker goes on with ${ANA} and ${BEN}: `);
        // Also where only a new one is named.
        const later = moved(now);
        expect(later.pasted((await later.run(EVE)).said)).toBe(line([ANA, 1], [BEN, 2], [EVE, 3]));
        expect(later.signedUp).toHaveLength(3);
    });

    it("is known by that key as well where the second one is named only then", async () => {
        for (const other of [copied, moved]) {
            const one = worker();
            await one.run(ANA);
            const now = other(one);
            const { code, said } = await now.run(ANA, BEN);
            expect([code, now.pasted(said), now.signedUp.length]).toEqual([0, line([ANA, 1], [BEN, 2]), 2]);
            expect(foldersOf(now)).toEqual({ [ANA]: now.dir, [BEN]: now.dir });
        }
    });

    it("leaves behind what made way for others there long ago", async () => {
        const one = worker();
        await onAnotherComputer(one).run(EVE);
        await one.run(ANA, BEN);
        // An older installer noted no more than this of a website that was the only one in that folder once.
        const earlier = { site: `https://${EVE}`, ownerUrl: "https://maze.cantic.ai/s/co_1", key: markOf("cd_1"), siteKey: "cd_1", folder: one.dir };
        fs.writeFileSync(one.keptFile, JSON.stringify([...keptOf(one), earlier]));
        expect(one.pasted((await one.run(UAT)).said)).toBe(line([ANA, 2], [BEN, 3], [UAT, 4]));
        // Named again in that folder it has the key that it had.
        const same = worker({}, WORKER, { home: worker().alike.home, service: one.alike.service });
        fs.mkdirSync(path.dirname(same.keptFile), { recursive: true });
        fs.writeFileSync(same.keptFile, JSON.stringify(keptOf(one).map((each) => ({ ...each, folder: same.dir }))));
        expect(same.pasted((await same.run(EVE)).said)).toBe(line([ANA, 2], [BEN, 3], [UAT, 4], [EVE, 1]));
        expect(same.signedUp).toHaveLength(4);
        const now = moved(one);
        const { code, said } = await now.run(BEN);
        expect([code, now.pasted(said)]).toEqual([0, line([ANA, 2], [BEN, 3], [UAT, 4])]);
        expect(foldersOf(now)).toEqual({ [ANA]: now.dir, [BEN]: now.dir, [UAT]: now.dir, [EVE]: one.dir });
    });

    it("keeps them where something else is in the old place by now", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const now = moved(one);
        fs.mkdirSync(one.dir);
        Object.entries(EXPRESS).forEach(([name, content]) => fs.writeFileSync(path.join(one.dir, name), content));
        const { code, said } = await now.run(ANA, BEN);
        expect([code, now.pasted(said), now.signedUp.length]).toEqual([0, line([ANA, 1], [BEN, 2]), 2]);
    });

    it("is the same one where it is only written in another way", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const link = `${one.dir}-link`;
        fs.symlinkSync(one.dir, link, "junction");
        one.around.cwd = link;
        try {
            const { code, said } = await one.run(EVE);
            expect([code, one.pasted(said)]).toEqual([0, line([ANA, 1], [BEN, 2], [EVE, 3])]);
            expect(said).not.toContain("goes on with");
        } finally {
            fs.rmSync(link);
        }
    });

    it("is a Worker by its settings alone as well, where the tool that makes one is somewhere else", async () => {
        const settings = { "package.json": "{}", "wrangler.toml": 'main = "index.js"\n', "index.js": "export default { fetch };\n" };
        const one = folderOf(settings) as One;
        expect(one.pasted((await one.run(ANA, BEN)).said)).toBe(line([ANA, 1], [BEN, 2]));
        const now = folderOf(settings, one.alike) as One;
        // Its folder is there, and that one's websites stay with it.
        expect((await now.run(BEN)).said).toContain(`signed up already on this computer, for the Worker in ${one.dir}.`);
        fs.rmSync(one.dir, { recursive: true });
        const { code, said } = await now.run(EVE, BEN);
        expect([code, now.pasted(said), now.signedUp.length]).toEqual([0, line([ANA, 1], [BEN, 2], [EVE, 3]), 3]);
        expect(now.pasted((await now.run("remove", BEN)).said)).toBe(line([ANA, 1], [EVE, 3]));
    });

    it("has nobody come along where the plugin is taken out, and nothing else changes by that", async () => {
        const one = worker();
        await one.run(ANA);
        await one.run(ANA, BEN);
        const [now, before] = [copied(one), keptOf(one)];
        await without(one, async () => {
            const { code, said } = await now.run("remove");
            expect(code).toBe(0);
            expect(said).not.toContain("goes on with");
        });
        expect(keptOf(one)).toEqual(before);
        expect(one.pasted((await one.run("update")).said + (await one.run(EVE)).said)).toBe(line([ANA, 1], [BEN, 2], [EVE, 3]));
    });

    it("has the one again that was set free by taking the plugin out", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await one.run("remove");
        const { code, said } = await one.run(ANA, BEN);
        expect([code, one.signedUp.length]).toEqual([0, 2]);
        expect(one.pasted(said).split(",").sort()).toEqual(line([BEN, 2], [ANA, 1]).split(",").sort());
    });
});

describe("a second folder with the same Worker", () => {
    it("signs nobody up a second time, and says where the first one is", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const before = keptOf(one);
        const two = copied(one);
        const why = (those: string, [is, it, its, get]: string[]) =>
            `Stopped: ${those} ${is} signed up already on this computer, for the Worker in ${one.dir}. What you paste into that one has to hold all its keys at once, so run this line there. To have ${it} behind this one instead, remove ${it} on ${its} first: then ${get} here. Nothing was changed, and nobody was signed up.`;
        const [alone, both] = [
            ["is", "it", "its page", "it gets a new key"],
            ["are", "them", "their pages", "they get new keys"],
        ];
        for (const [words, those, as] of [
            [[BEN, ANA], `${ANA} and ${BEN}`, both],
            [[ANA], ANA, alone],
            [[ANA, EVE], ANA, alone],
            [[EVE, BEN, "--dry-run"], BEN, alone],
        ] as const) {
            const { code, said } = await two.run(...words);
            expect([code, said.split("\n").at(-1)], words.join(" ")).toEqual([1, why(those, [...as])]);
        }
        const asked = await two.watched([BEN]);
        expect([asked.code, asked.said.split("\n").at(-1)]).toEqual([1, why(BEN, alone)]);
        expect(two.signedUp).toHaveLength(2);
        expect(keptOf(two)).toEqual(before);
        expect(one.pasted((await one.run(ANA, BEN, EVE)).said)).toBe(line([ANA, 1], [BEN, 2], [EVE, 3]));
    });

    it("signs up there what the service has no more", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        one.gone.add("cd_1");
        const two = copied(one);
        const { code, said } = await two.run(ANA, EVE);
        expect([code, two.pasted(said)]).toEqual([0, line([ANA, 3], [EVE, 4])]);
    });

    it("has its own websites, and none of the other's in its line", async () => {
        const one = worker();
        await one.run(ANA);
        await one.run(ANA, BEN);
        // Somebody takes the whole folder for the next one, with the key in its settings.
        const two = copied(one);
        const { code, said } = await two.run(UAT, EVE);
        expect([code, two.pasted(said)]).toEqual([0, line([UAT, 3], [EVE, 4])]);
        expect(said).not.toContain(ANA);
        expect(one.pasted((await one.run(ANA)).said)).toBe(line([ANA, 1], [BEN, 2]));
    });

    it("gives a website a key of its own that is set up in its own folder, whichever comes first", async () => {
        const first = worker();
        await first.run(ANA, BEN);
        const own = folderOf(EXPRESS, first.alike) as One;
        expect((await own.run(ANA)).code).toBe(0);
        expect(own.signedUp).toHaveLength(3);
        const site = folderOf(EXPRESS) as One;
        await site.run(ANA);
        const one = folderOf(WORKER, site.alike) as One;
        const { code, said } = await one.run(ANA, BEN);
        expect([code, one.pasted(said)]).toEqual([0, line([ANA, 2], [BEN, 3])]);
    });
});

describe("a Worker's folder that was copied for somebody else's website", () => {
    it("has no key of the first one's in its line, and that one goes on as before", async () => {
        const one = worker();
        await one.run(ANA);
        const two = copied(one);
        const { code, said } = await two.run(BEN);
        expect([code, two.pasted(said)]).toEqual([0, "cd_2"]);
        expect(said).toContain(`Signed up https://${BEN}. No account needed.\nThis folder had the key of ${ANA}, which was set up in ${one.dir}. That folder keeps it. To have both behind this Worker, name both in one line:\n  ${RUN} ${ANA} ${BEN}\n`);
        expect(foldersOf(two)).toEqual({ [ANA]: one.dir, [BEN]: two.dir });
        expect(one.pasted((await one.run(UAT)).said), "the first one").toBe(line([ANA, 1], [UAT, 3]));
        expect(two.pasted((await two.run(EVE)).said), "the copy").toBe(line([BEN, 2], [EVE, 4]));
        expect(one.pasted((await one.run("update")).said + (await one.run(ANA)).said), "and the first one again").toBe(line([ANA, 1], [UAT, 3]));
    });

    it("has both where both are named, as it says", async () => {
        for (const isFirstAlone of [true, false]) {
            const one = worker();
            await one.run(ANA);
            const two = copied(one);
            if (isFirstAlone) {
                await two.run(BEN);
            }
            const { code, said } = await two.run(ANA, BEN);
            expect([code, two.pasted(said), two.signedUp.length]).toEqual([0, line([ANA, 1], [BEN, 2]), 2]);
            expect(foldersOf(two)).toEqual({ [ANA]: two.dir, [BEN]: two.dir });
            // The first folder still has the key in its settings, and goes on with it.
            const before = await one.run("update");
            expect([before.code, one.pasted(before.said)]).toEqual([0, "cd_1"]);
        }
    });

    it("says where the first one's key stays as well where that is one of several", async () => {
        const one = worker();
        await one.run(ANA);
        await one.run(ANA, BEN);
        const two = copied(one);
        const { code, said } = await two.run(EVE);
        expect([code, two.pasted(said)]).toEqual([0, "cd_3"]);
        expect(said).toContain(`\nThis folder had the key of ${ANA}, which was set up in ${one.dir}. That folder keeps it.\n`);
        expect(one.pasted((await one.run("update")).said + (await one.run(BEN)).said)).toBe(line([ANA, 1], [BEN, 2]));
    });

    it("leaves a website alone that has the plugin in its own code, where a Worker has the same settings", async () => {
        const site = folderOf({ ...EXPRESS, ".env": "CANTIC_SITE_KEY=cd_1\n" }, worker().alike) as One;
        await onAnotherComputer(site).run(ANA);
        const its = { site: `https://${ANA}`, ownerUrl: "https://maze.cantic.ai/s/co_1", key: markOf("cd_1"), siteKey: "cd_1", folder: site.dir };
        fs.mkdirSync(path.dirname(site.keptFile), { recursive: true });
        fs.writeFileSync(site.keptFile, JSON.stringify([its]));
        const two = worker({}, { ".env": "CANTIC_SITE_KEY=cd_1\n" }, site.alike);
        const { code, said } = await two.run(BEN);
        expect([code, two.pasted(said)]).toEqual([0, "cd_2"]);
        expect(said).toContain(`This folder had the key of ${ANA}, which was set up in ${site.dir}. That folder keeps it.`);
        expect(keptOf(two).find(({ key }) => key === its.key)).toEqual(its);
        // Where it is named as well, the Worker is there for both.
        const three = worker({}, { ".env": "CANTIC_SITE_KEY=cd_1\n" }, site.alike);
        expect(three.pasted((await three.run(ANA, EVE)).said)).toBe(line([ANA, 1], [EVE, 3]));
    });
});

describe("the folder of a Worker with one website, as it comes from the repository", () => {
    it("says how to go on where the one from before is gone, and then the website keeps its key and its page", async () => {
        const one = worker();
        await one.run(ANA);
        const now = cloned(one);
        fs.rmSync(one.dir, { recursive: true });
        const hint = `Was this Worker in another folder until now? Then name one of its websites, and it goes on with all of them:\n  ${RUN} ${ANA}   (in ${one.dir} until now)\n`;
        for (const command of ["update", "check"]) {
            const { code, said } = await now.run(command);
            expect([code, said], command).toEqual([1, expect.stringContaining(hint)]);
        }
        const asked = await now.watched([ANA]);
        expect([asked.code, asked.said.split("Stopped: ")[1]]).toEqual([1, `${ANA} is signed up already on this computer, for another folder. If this Worker was in that one, name it, and it goes on with the key it has:\n  ${RUN} ${ANA}\nNothing was changed, and nobody was signed up.`]);
        expect(await now.run("check", ANA)).toEqual({ code: 2, said: `\n${ANA}\nNot connected yet. Not yet.` });
        const { code, said } = await now.run(ANA);
        expect([code, now.pasted(said), now.signedUp.length]).toEqual([0, "cd_1", 1]);
        expect(said).toContain(`This Worker goes on with ${ANA}: this computer knows it from ${one.dir}, where there is no Worker any more.\n`);
        expect(foldersOf(now)).toEqual({ [ANA]: now.dir });
        expect(now.pasted((await now.run(BEN)).said)).toBe(line([ANA, 1], [BEN, 2]));
    });

    it("has the key that the website has where the first folder is still there, and leaves that as it is", async () => {
        const one = worker();
        await one.run(ANA);
        const two = cloned(one);
        for (const words of [[ANA], [ANA], ["update"]]) {
            const { code, said } = await two.run(...words);
            expect([code, two.pasted(said), two.signedUp.length], words.join(" ")).toEqual([0, "cd_1", 1]);
            expect(foldersOf(two)).toEqual({ [ANA]: one.dir });
        }
        expect(one.pasted((await one.run(BEN)).said)).toBe(line([ANA, 1], [BEN, 2]));
    });

    it("has it as well where that key came from its private page", async () => {
        const one = worker();
        await onAnotherComputer(one).run(ANA);
        await one.run(ANA, "--key", "cd_1");
        const other = cloned(one);
        const { code, said } = await other.run(ANA);
        expect([code, other.pasted(said), one.signedUp.length]).toEqual([0, "cd_1", 1]);
    });

    it("takes no others along from a folder that is there", async () => {
        const one = worker();
        await onAnotherComputer(one).run(ANA);
        await one.run(BEN, UAT);
        const alone = { site: `https://${ANA}`, ownerUrl: "https://maze.cantic.ai/s/co_1", key: markOf("cd_1"), siteKey: "cd_1", folder: one.dir, isForWorker: true };
        fs.writeFileSync(one.keptFile, JSON.stringify([...keptOf(one), alone]));
        const two = worker({}, WORKER, one.alike);
        const { code, said } = await two.run(ANA);
        expect([code, two.pasted(said)]).toEqual([0, "cd_1"]);
        expect(foldersOf(two)).toEqual({ [ANA]: one.dir, [BEN]: one.dir, [UAT]: one.dir });
    });

    it("is known as well where an older installer set it up: that didn't write down whose folder it was", async () => {
        for (const words of [[], ["update"]]) {
            const one = worker();
            await one.run(ANA);
            fs.writeFileSync(one.keptFile, JSON.stringify(keptOf(one).map(({ isForWorker: _, ...rest }) => rest)));
            for (const word of words) {
                await one.run(word);
            }
            const now = cloned(one);
            fs.rmSync(one.dir, { recursive: true });
            const asked = await now.watched([ANA]);
            expect([asked.code, asked.said.split("Stopped: ")[1]]).toEqual([1, expect.stringContaining(`name it, and it goes on with the key it has:\n  ${RUN} ${ANA}\n`)]);
            const { code, said } = await now.run(ANA);
            expect([code, now.pasted(said), now.signedUp.length]).toEqual([0, "cd_1", 1]);
            expect(said).toContain(`This Worker goes on with ${ANA}: this computer knows it from ${one.dir}, where there is no Worker any more.\n`);
            expect(keptOf(now)).toMatchObject([{ folder: now.dir, isForWorker: true }]);
            expect(now.pasted((await now.run(BEN)).said)).toBe(line([ANA, 1], [BEN, 2]));
        }
    });

    it("is another one than a website that is set up in a folder of its own", async () => {
        const site = folderOf(EXPRESS) as One;
        await site.run(ANA);
        const one = worker({}, WORKER, site.alike);
        expect(one.pasted((await one.run(ANA)).said)).toBe("cd_2");
        // Where nothing says what else this computer knows it from, nobody can say whether that was this Worker.
        const before = worker();
        await before.run(ANA);
        fs.writeFileSync(before.keptFile, JSON.stringify(keptOf(before).map(({ isForWorker: _, folder: __, ...rest }) => rest)));
        const two = worker({}, WORKER, before.alike);
        expect(two.pasted((await two.run(ANA)).said)).toBe("cd_2");
    });
});

describe("a website whose key came from its private page", () => {
    it("is in the line with one more that is named later", async () => {
        const one = worker();
        await onAnotherComputer(one).run(ANA);
        expect((await one.run(ANA, "--key", "cd_1")).code).toBe(0);
        const { code, said } = await one.run(BEN);
        expect([code, one.pasted(said), one.signedUp.length]).toEqual([0, line([ANA, 1], [BEN, 2]), 2]);
        expect(one.pasted((await one.run(ANA, BEN, EVE)).said)).toBe(line([ANA, 1], [BEN, 2], [EVE, 3]));
        expect(one.signedUp).toHaveLength(3);
    });

    it("is so as well where this computer has noted nothing of it, as with an older installer", async () => {
        for (const words of [[BEN], [ANA, BEN], [BEN, ANA]]) {
            const one = worker();
            await one.run(ANA);
            fs.rmSync(one.keptFile);
            const { code, said } = await one.run(...words);
            expect([code, one.pasted(said), one.signedUp.length], words.join(" ")).toEqual([0, line([ANA, 1], [BEN, 2]), 2]);
            expect(said).toContain(`${ANA} is signed up already, and keeps its key.`);
            // From now on it is noted here, and the folder's settings are not needed for it any more.
            fs.rmSync(path.join(one.dir, ".env"));
            expect(one.pasted((await one.run(EVE)).said)).toBe(line([ANA, 1], [BEN, 2], [EVE, 3]));
        }
    });

    it("goes by its own website, and says so, where another one is named with it", async () => {
        const isAnothers = `This key is for ${ANA}, and not for ${UAT}. Going on with ${ANA}. To have ${UAT} behind this Worker as well, run this after it:\n  npx @cantic/maze@latest ${UAT}`;
        for (const more of [[], ["--dry-run"]]) {
            for (const before of [[], [BEN], [BEN, EVE]]) {
                const away = worker();
                await away.run(ANA);
                const one = worker({}, WORKER, away.alike);
                if (before.length > 0) {
                    await one.run(...before);
                }
                const { code, said } = await one.run(UAT, "--key", "cd_1", ...more);
                const its = before.map((name, nth): [string, number] => [name, nth + 2]);
                expect([code, one.signedUp.length, one.pasted(said)], [...before, ...more].join(" ")).toEqual([0, 1 + before.length, before.length === 0 ? "cd_1" : line(...its, [ANA, 1])]);
                expect(said).toContain(isAnothers);
                // What the line says then is right as well.
                if (more.length === 0) {
                    expect(one.pasted((await one.run(UAT)).said)).toBe(line(...its, [ANA, 1], [UAT, before.length + 2]));
                }
            }
        }
        // Its own name is no other one, in whatever way it is written.
        const one = worker({ "ana.example": ANA });
        await onAnotherComputer(one).run(ANA);
        for (const typed of [ANA, "ana.example", `https://${ANA}/shop`]) {
            expect((await one.run(typed, "--key", "cd_1")).said, typed).not.toContain("This key is for");
        }
    });

    it("is asked about at the service that is named with it", async () => {
        const there = ["--endpoint", "https://maze.other.example"];
        const one = worker();
        await one.run(ANA, BEN, ...there);
        await onAnotherComputer(one).run(UAT, ...there);
        const { code, said } = await one.run("--key", "cd_3", ...there);
        expect([code, one.pasted(said), one.signedUp.length]).toEqual([0, line([ANA, 1], [BEN, 2], [UAT, 3]), 3]);
        expect(said).toContain("And set CANTIC_ENDPOINT to https://maze.other.example, as a variable of the Worker.");
        expect(one.asked.filter(({ at }) => at !== there[1])).toEqual([]);
    });

    it("is noted as this Worker's where only the folder's settings say so, and moves with that folder", async () => {
        const one = worker();
        await one.run(ANA);
        fs.rmSync(one.keptFile);
        await one.run();
        expect(keptOf(one)).toMatchObject([{ site: `https://${ANA}`, siteKey: "cd_1", folder: one.dir, isForWorker: true }]);
        const now = moved(one);
        fs.rmSync(path.join(now.dir, ".env"));
        expect(now.pasted((await now.run(ANA, BEN)).said)).toBe(line([ANA, 1], [BEN, 2]));
    });

    it("shows that key to nobody but the service that it is for", async () => {
        const one = worker();
        await one.run(ANA);
        fs.rmSync(one.keptFile);
        one.asked.length = 0;
        await one.run(BEN, "--endpoint", "https://maze.other.example");
        const shownTo = (key: string) => [...new Set(one.asked.filter(({ auth }) => auth === key).map(({ at }) => at))];
        expect([shownTo("cd_1"), one.signedUp.at(-1)?.at]).toEqual([["https://maze.cantic.ai"], "https://maze.other.example"]);
    });

    it("comes to the others that this Worker stands in front of already", async () => {
        for (const words of [[EVE, "--key", "cd_3"], ["--key", "cd_3"], ["eve.example", "--key", "cd_3", "--dry-run"]]) {
            const one = worker();
            await one.run(ANA, BEN);
            await onAnotherComputer(one).run(EVE);
            const { code, said } = await one.run(...words);
            expect([code, one.pasted(said), one.signedUp.length], words.join(" ")).toEqual([0, line([ANA, 1], [BEN, 2], [EVE, 3]), 3]);
            const isShown = words.includes("--dry-run");
            expect(one.pasted((await one.run(UAT)).said)).toBe(isShown ? line([ANA, 1], [BEN, 2], [UAT, 4]) : line([ANA, 1], [BEN, 2], [EVE, 3], [UAT, 4]));
        }
        // Where there was only one until now, too, and where this computer has not noted that one.
        for (const words of [[BEN, "--key", "cd_2"], ["--key", "cd_2"], ["update", "--key", "cd_2"]]) {
            for (const isNoted of [true, false]) {
                const alone = worker();
                await alone.run(ANA);
                if (!isNoted) {
                    fs.rmSync(alone.keptFile);
                }
                await onAnotherComputer(alone).run(BEN);
                const { code, said } = await alone.run(...words);
                expect([code, alone.signedUp.length], words.join(" ")).toEqual([0, 2]);
                expect(said).toContain(`${ANA} is signed up already, and keeps its key. ${TAKE_IT_OUT}\n`);
                expect(alone.pasted((await alone.run(EVE)).said)).toBe(line([ANA, 1], [BEN, 2], [EVE, 3]));
            }
        }
    });

    it("has that key from then on where it had another one", async () => {
        const one = worker();
        await one.run(ANA);
        await onAnotherComputer(one).run(ANA);
        const settings = () => fs.readFileSync(path.join(one.dir, ".env"), "utf8");
        expect(one.pasted((await one.run(ANA, "--key", "cd_2")).said)).toBe("cd_2");
        expect(settings()).toBe("CANTIC_SITE_KEY=cd_2\n");
        expect(one.pasted((await one.run(BEN)).said)).toBe(line([ANA, 2], [BEN, 3]));
        await onAnotherComputer(one).run(BEN);
        expect(one.pasted((await one.run(BEN, "--key", "cd_4")).said)).toBe(line([ANA, 2], [BEN, 4]));
        expect(one.pasted((await one.run(EVE)).said)).toBe(line([ANA, 2], [BEN, 4], [EVE, 5]));
        // The one whose key is in the folder's settings, now that there are others.
        await onAnotherComputer(one).run(ANA);
        expect(one.pasted((await one.run("--key", "cd_6")).said)).toBe(line([BEN, 4], [EVE, 5], [ANA, 6]));
        expect(settings(), "it is one of theirs").toBe("CANTIC_SITE_KEY=cd_4\n");
        const now = moved(one);
        expect(now.pasted((await now.run(BEN)).said), "the old ones do not come along").toBe(line([BEN, 4], [EVE, 5], [ANA, 6]));
        expect((await now.run("update")).said).not.toContain("goes on with");
    });

    it("has that key for good, also where its website has another address by now", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await onAnotherComputer(one).run(ANA);
        await one.run("--key", "cd_3");
        one.signedUp[2].site = "https://new.ana.example";
        for (const more of [[EVE, 4], [UAT, 5]] as [string, number][]) {
            const all: [string, number][] = [[BEN, 2], ["new.ana.example", 3], [EVE, 4], [UAT, 5]];
            expect(one.pasted((await one.run(more[0])).said)).toBe(line(...all.slice(0, more[1] - 1)));
        }
    });

    it("has no link of its own here, and whoever looks for that is told where it is", async () => {
        const one = worker();
        await onAnotherComputer(one).run(ANA);
        await one.run(ANA, "--key", "cd_1");
        const { said } = await one.watched([null, null, null], ANA, BEN);
        expect(said).toContain(`  ${BEN}  https://maze.cantic.ai/s/co_2\n`);
        const both = await one.watched([null, null, null], ANA, BEN);
        expect(both.said).toContain(`  ${ANA}   on the private page that its key came from\n  ${BEN}  https://maze.cantic.ai/s/co_2\n`);
        const { code } = await one.run("open");
        expect([code, one.opened]).toEqual([0, ["https://maze.cantic.ai/s/co_2"]]);
    });

    it("is this Worker's from then on, also where it was set up in another folder before", async () => {
        for (const files of [EXPRESS, WORKER]) {
            const before = folderOf(files) as One;
            await before.run(ANA);
            const one = worker({}, WORKER, before.alike);
            expect(one.pasted((await one.run(ANA, "--key", "cd_1")).said)).toBe("cd_1");
            const { code, said } = await one.run(BEN);
            expect([code, one.pasted(said), one.signedUp.length]).toEqual([0, line([ANA, 1], [BEN, 2]), 2]);
            expect((await one.run("open", ANA)).said, "its private page is known here").toContain("https://maze.cantic.ai/s/co_1");
            // The folder from before goes on with the key that it has.
            expect((await before.run("update")).code).toBe(0);
            expect(before.signedUp).toHaveLength(2);
        }
        // Where it was one of several behind another Worker, that one's line goes on without it.
        const first = worker();
        await first.run(ANA, BEN, UAT);
        const second = worker({}, WORKER, first.alike);
        await second.run(BEN, "--key", "cd_2");
        expect(second.pasted((await second.run(EVE)).said)).toBe(line([BEN, 2], [EVE, 4]));
        expect(first.pasted((await first.run(ANA, UAT)).said)).toBe(line([ANA, 1], [UAT, 3]));
    });

    it("goes by the address that its owner has given it since, and is not signed up again for that", async () => {
        const one = worker();
        await onAnotherComputer(one).run(ANA);
        await one.run(ANA, "--key", "cd_1");
        one.signedUp[0].site = "https://new.ana.example";
        for (const words of [["new.ana.example"], ["new.ana.example", BEN]]) {
            const { code, said } = await one.run(...words);
            expect([code, one.signedUp.length, one.pasted(said)]).toEqual([0, words.length, line(...([["new.ana.example", 1], [BEN, 2]] as [string, number][]).slice(0, words.length))]);
        }
        expect(Object.keys(foldersOf(one)), "and it is kept under that one").toEqual([BEN, "new.ana.example"]);
        // The Worker goes by the names, so the line has to have the newest one also where another is named.
        one.signedUp[0].site = "https://newer.ana.example";
        expect(one.pasted((await one.run(EVE)).said)).toBe(line(["newer.ana.example", 1], [BEN, 2], [EVE, 3]));
    });
});

describe("the first website of a Worker", () => {
    it("is in the line with others that are named later without it", async () => {
        const one = worker();
        await one.run(ANA);
        const { code, said } = await one.run(BEN, UAT);
        expect(code).toBe(0);
        expect(said).toContain(`${ANA} is signed up already, and keeps its key. ${TAKE_IT_OUT}\n`);
        expect(one.pasted(said)).toBe(line([ANA, 1], [BEN, 2], [UAT, 3]));
        expect(one.pasted((await one.run(EVE)).said)).toBe(line([ANA, 1], [BEN, 2], [UAT, 3], [EVE, 4]));
    });

    it("is in it as well where one more is named alone", async () => {
        const one = worker({ "ana.example": ANA });
        await one.run(ANA);
        const dry = await one.run(BEN, "--dry-run");
        expect(dry.said).toContain(`\n       ${ANA}=cd_1,${BEN}=<your website's key>\n`);
        const { code, said } = await one.run(BEN);
        expect(code).toBe(0);
        expect(said).toContain(`${ANA} is signed up already, and keeps its key. ${TAKE_IT_OUT}\nSigned up ${BEN}.\n`);
        expect(said).not.toContain("makes way");
        expect(one.pasted(said)).toBe(line([ANA, 1], [BEN, 2]));
        expect(one.pasted((await one.run(UAT)).said)).toBe(line([ANA, 1], [BEN, 2], [UAT, 3]));
        // The same one in other words is no other.
        for (const typed of [ANA, `https://${ANA}/`, "ana.example"]) {
            const alone = worker({ "ana.example": ANA });
            await alone.run(ANA);
            const again = await alone.run(typed);
            expect([again.code, alone.signedUp.length], typed).toEqual([0, 1]);
            expect(again.said).toContain("This website is signed up already. Going on with the key it has.");
        }
    });

    it("had one key for whatever name came by, and says what becomes of its other names", async () => {
        const names = (site: string, nth: number) => `\n     Until now the key of ${site} was for every name at this Worker. In this line it's only for ${site}, with or without "www.". If it has more names there, add each with the same key: <its other name>=cd_${nth}\n`;
        for (const more of [[], ["--dry-run"]]) {
            const one = worker();
            await one.run(ANA);
            expect((await one.run(BEN, ...more)).said).toContain(`       ${ANA}=cd_1,${BEN}=${more.length === 0 ? "cd_2" : "<your website's key>"}${names(ANA, 1)}`);
        }
        const one = worker();
        await one.run(ANA);
        await onAnotherComputer(one).run(BEN);
        // The one whose key is handed over was behind another Worker, or behind none.
        expect((await one.run(BEN, "--key", "cd_2")).said).toContain(`       ${line([ANA, 1], [BEN, 2])}${names(ANA, 1)}`);
        for (const words of [[EVE], [ANA, BEN], ["update"]]) {
            expect((await one.run(...words)).said, "each has only had its own name since").not.toContain("Until now the key of");
        }
        expect((await worker().run(ANA, BEN)).said).not.toContain("Until now the key of");
        const left = worker();
        await left.run(ANA);
        left.gone.add("cd_1");
        expect((await left.run(BEN)).said, "it is in no line any more").not.toContain("Until now the key of");
    });

    it("is brought up to date alone, and nobody is signed up for that", async () => {
        const one = worker();
        await one.run(ANA);
        const { code, said } = await one.run("update", BEN);
        expect([code, one.signedUp.length]).toEqual([0, 1]);
        expect(said).not.toContain("makes way");
        expect(said).toContain(`${BEN} is none of this Worker's websites: ${ANA}. To have it behind this Worker as well, run this:\n  ${RUN} ${BEN}\n`);
        for (const words of [[], [ANA]]) {
            expect((await one.run("update", ...words)).said).not.toContain("is none of this Worker's websites");
        }
    });

    it("makes room for the word that it guards by itself", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const { code, said } = await one.run("alone");
        expect([code, one.pasted(said)]).toEqual([0, expect.stringMatching(/^alone:[0-9a-f]{32}$/)]);
        expect(one.signedUp).toHaveLength(2);
    });

    it("is in it where it is the only one that is left", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        one.gone.add("cd_2");
        expect(one.pasted((await one.run(ANA)).said)).toBe(line([ANA, 1]));
        expect(one.pasted((await one.run(EVE)).said)).toBe(line([ANA, 1], [EVE, 3]));
    });

    it("makes way where nobody can say more of it than its name, and that is said", async () => {
        const one = worker();
        await one.run(ANA);
        // A note as the oldest installers wrote them: neither its key nor its folder is in it.
        const [{ site, ownerUrl, key }] = keptOf(one);
        fs.writeFileSync(one.keptFile, JSON.stringify([{ site, ownerUrl, key }]));
        one.instead.set("/check", () => new Response("", { status: 500 }));
        const { code, said } = await one.run(BEN);
        expect([code, one.pasted(said)]).toEqual([0, "cd_2"]);
        expect(said).toContain(`\nThis folder was set up for https://${ANA} until now. Its key makes way for the new one. To have both behind this Worker, name both in one line:\n  ${RUN} ${ANA} ${BEN}\n`);
    });

    it("is named with what to do where it was none of them: its address may have been a mistake", async () => {
        const one = worker();
        await one.run(ANA);
        expect((await one.run(BEN)).said).toContain(`${ANA} is signed up already, and keeps its key. ${TAKE_IT_OUT}\n`);
        for (const words of [[BEN], [EVE], [ANA, BEN], ["update"]]) {
            expect((await one.run(...words)).said, "they belong together by now").not.toContain(TAKE_IT_OUT);
        }
        // Whoever names it means it.
        const two = worker();
        await two.run(ANA);
        expect((await two.run(ANA, BEN)).said).toContain(`${ANA} is signed up already, and keeps its key.\n`);
    });
});

describe("one website that is taken out of a Worker's line", () => {
    const without = (site: string, ...keys: [string, number][]) =>
        `${site} is none of this Worker's websites any more. It keeps its key and its private page.\n\n2 STEPS LEFT:\n  1. Give it all the keys at once. Run this in its folder:\n       npx wrangler secret put CANTIC_SITE_KEY\n     and paste this one line when it asks:\n       ${line(...keys)}\n  2. In Cloudflare's dashboard, under Workers Routes, take ${site}/* away from this Worker.`;

    it("is in none from then on, and nothing else of the folder changes", async () => {
        const one = worker();
        await one.run(ANA, BEN, UAT);
        expect(fs.existsSync(path.join(one.dir, ".env")), "no folder of several has the key of one of them by itself").toBe(false);
        const files = () => fs.readdirSync(one.dir).map((name) => [name, fs.statSync(path.join(one.dir, name)).isFile() ? fs.readFileSync(path.join(one.dir, name), "utf8") : ""]);
        const before = files();
        expect(await one.run("remove", BEN)).toEqual({ code: 0, said: without(BEN, [ANA, 1], [UAT, 3]) });
        expect(files()).toEqual(before);
        expect(foldersOf(one)).toEqual({ [ANA]: one.dir, [UAT]: one.dir, [BEN]: undefined });
        expect(one.pasted((await one.run(EVE)).said)).toBe(line([ANA, 1], [UAT, 3], [EVE, 4]));
        expect((await one.run("check")).said).not.toContain(BEN);
        expect(await one.run("remove", BEN)).toEqual({ code: 1, said: `Stopped: ${BEN} is none of this Worker's websites: ${ANA}, ${UAT} and ${EVE}. Nothing was changed.` });
        // It is still known here, and has its page.
        expect(await one.run("check", BEN)).toEqual({ code: 2, said: `\n${BEN}\nNot connected yet. Not yet.` });
        expect((await one.run("open", BEN)).said).toContain("https://maze.cantic.ai/s/co_2");
    });

    it("goes on with its key and its page wherever it is named next", async () => {
        for (const isSameFolder of [true, false]) {
            const one = worker();
            await one.run(ANA, BEN);
            expect((await one.run("remove", ANA)).said).toBe(without(ANA, [BEN, 2]));
            const next = isSameFolder ? one : worker({}, WORKER, one.alike);
            const { code, said } = await next.run(ANA);
            expect([code, next.pasted(said), next.signedUp.length]).toEqual([0, isSameFolder ? line([ANA, 1], [BEN, 2]) : "cd_1", 2]);
            expect(next.pasted((await next.run(EVE)).said)).toBe(isSameFolder ? line([ANA, 1], [BEN, 2], [EVE, 3]) : line([ANA, 1], [EVE, 3]));
        }
    });

    it("is one by itself then, for whoever says its name in another folder", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await one.run("remove", ANA);
        const next = worker({}, WORKER, one.alike);
        const { code, said } = await next.watched([ANA]);
        expect([code, next.signedUp.length]).toEqual([1, 2]);
        expect(said).toContain(`${ANA} is signed up already on this computer, for another folder. If this Worker was in that one, name it, and it goes on with the key it has:\n  ${RUN} ${ANA}\n`);
    });

    it("is not the same website in a folder of its own, where that has another key", async () => {
        const own = folderOf(EXPRESS) as One;
        await own.run(ANA);
        await onAnotherComputer(own).run(ANA);
        const one = worker({}, WORKER, own.alike);
        await one.run(BEN);
        expect(one.pasted((await one.run("--key", "cd_2")).said)).toBe(line([BEN, 3], [ANA, 2]));
        expect((await one.run("remove", ANA)).code).toBe(0);
        expect(keptOf(one).map(({ key, folder }) => [key, folder])).toEqual(expect.arrayContaining([[markOf("cd_1"), own.dir], [markOf("cd_2"), undefined], [markOf("cd_3"), one.dir]]));
    });

    it("was the first one: the folder's settings have the key of another then", async () => {
        const one = worker();
        await one.run(ANA);
        await one.run(BEN);
        const settings = () => fs.readFileSync(path.join(one.dir, ".env"), "utf8");
        expect(settings()).toBe("CANTIC_SITE_KEY=cd_1\n");
        const { code, said } = await one.run("remove", ANA);
        expect([code, said]).toEqual([0, `Saved the site key in .env.\n${without(ANA, [BEN, 2])}`]);
        expect(settings()).toBe("CANTIC_SITE_KEY=cd_2\n");
        // A copy of that folder takes nothing of the first one's along either.
        expect(one.pasted((await copied(one).run(UAT)).said)).toBe("cd_3");
        // Once it has the key of one of them it stays as it is, whichever comes first in the line.
        expect(one.pasted((await one.run(ANA)).said)).toBe(line([ANA, 1], [BEN, 2]));
        expect(settings()).toBe("CANTIC_SITE_KEY=cd_2\n");
    });

    it("leaves no older key of its own behind", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await onAnotherComputer(one).run(ANA);
        await one.run("--key", "cd_3");
        await one.run("remove", ANA);
        expect(one.pasted((await one.run(EVE)).said)).toBe(line([BEN, 2], [EVE, 4]));
        // Installers until now signed a website up anew now and then, and both keys are noted for that folder.
        const twice = worker();
        await twice.run(ANA, BEN);
        await onAnotherComputer(twice).run(ANA);
        const [newest] = keptOf(twice).filter(({ key }) => key === markOf("cd_1"));
        fs.writeFileSync(twice.keptFile, JSON.stringify([{ ...newest, key: markOf("cd_3"), siteKey: "cd_3" }, ...keptOf(twice)]));
        expect((await twice.run("remove", ANA)).code).toBe(0);
        expect(twice.pasted((await twice.run(EVE)).said)).toBe(line([BEN, 2], [EVE, 4]));
    });

    it("says so as well then where those settings are part of a repository", async () => {
        const one = worker();
        await one.run(ANA);
        await one.run(BEN);
        one.around.git = ([command]) => (command === "ls-files" ? 0 : 1);
        const { said } = await one.run("remove", ANA);
        expect(said).toContain("\n\n3 STEPS LEFT:\n  1. Give it all the keys at once.");
        expect(said).toContain("\n  3. Keep the site key out of your repository: it is in .env, and that file is part of the repository already.");
    });

    it("has the line go by the names that the others have by now, without those that the service does not have any more", async () => {
        const one = worker();
        await one.run(ANA, BEN, UAT, EVE);
        one.signedUp[0].site = "https://new.ana.example";
        one.gone.add("cd_3");
        expect((await one.run("remove", EVE)).said).toBe(without(EVE, ["new.ana.example", 1], [BEN, 2]));
    });

    it("changes nothing where it is none of them, or is mistyped", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const before = keptOf(one);
        expect(await one.run("remove", EVE)).toEqual({ code: 1, said: `Stopped: ${EVE} is none of this Worker's websites: ${ANA} and ${BEN}. Nothing was changed.` });
        const alone = worker();
        await alone.run(ANA);
        expect(await alone.run("remove", EVE)).toEqual({ code: 1, said: `Stopped: ${EVE} is none of this Worker's websites: ${ANA}. Nothing was changed.` });
        expect([keptOf(one), fs.readFileSync(path.join(alone.dir, ".env"), "utf8")]).toEqual([before, "CANTIC_SITE_KEY=cd_1\n"]);
    });

    it("takes the plugin out of the folder where it is the only one, or the only one that is left", async () => {
        const alone = worker();
        await alone.run(ANA);
        const left = worker();
        await left.run(ANA);
        await left.run(BEN);
        left.gone.add("cd_2");
        for (const one of [alone, left]) {
            const { code, said } = await one.run("remove", ANA);
            expect([code, said]).toEqual([0, expect.stringContaining("Taken out of this folder:\n\n  Delete .env\n")]);
            expect(fs.existsSync(path.join(one.dir, ".env"))).toBe(false);
        }
    });

    it("is only shown with --dry-run, and nobody is asked", async () => {
        const one = worker();
        await one.run(ANA);
        await one.run(BEN);
        const [before, asked] = [keptOf(one), [] as string[]];
        one.around.fetch = ((input: RequestInfo | URL) => {
            asked.push(String(input));
            return Promise.reject(new TypeError("fetch failed"));
        }) as typeof fetch;
        const { code, said } = await one.run("remove", ANA, "--dry-run");
        expect([code, one.pasted(said), asked]).toEqual([0, line([BEN, 2]), []]);
        expect(said).toContain("  Change .env\n");
        expect(said).toContain(`  2. In Cloudflare's dashboard, under Workers Routes, take ${ANA}/* away from this Worker.\n\nNothing was changed`);
        expect([keptOf(one), fs.readFileSync(path.join(one.dir, ".env"), "utf8")]).toEqual([before, "CANTIC_SITE_KEY=cd_1\n"]);
        // It works as well where the service cannot be reached.
        expect((await one.run("remove", ANA)).said).toContain(without(ANA, [BEN, 2]));
    });
});

describe("check", () => {
    it("says how the website is that is named, and of no other", async () => {
        const one = worker();
        await one.run(ANA, BEN, UAT);
        for (const site of [ANA, BEN, UAT]) {
            const { code, said } = await one.run("check", site);
            expect([code, said]).toEqual([2, `\n${site}\nNot connected yet. Not yet.`]);
        }
        expect(await one.run("check", EVE)).toEqual({ code: 2, said: `${EVE} is none of this Worker's websites: ${ANA}, ${BEN} and ${UAT}.` });
        const alone = worker();
        await alone.run(ANA);
        expect(await alone.run("check", ANA)).toEqual({ code: 2, said: `\n${ANA}\nNot connected yet. Not yet.` });
        expect(await alone.run("check", EVE)).toEqual({ code: 2, said: `${EVE} is none of this Worker's websites: ${ANA}.` });
    });

    it("asks once, where a script runs it on a machine that has noted nothing", async () => {
        const one = worker();
        await one.run(ANA);
        fs.rmSync(one.keptFile);
        one.asked.length = 0;
        expect(await one.run("check")).toEqual({ code: 2, said: "Not connected yet. Not yet." });
        expect([one.asked.map(({ path: at }) => at), fs.existsSync(one.keptFile)]).toEqual([["/v1/check"], false]);
    });

    it("takes no websites away from a Worker whose folder is not there for a moment", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const two = worker({}, WORKER, one.alike);
        await two.run(EVE);
        const before = keptOf(one);
        await without(one, async () => {
            expect(await two.run("check", ANA)).toEqual({ code: 2, said: `\n${ANA}\nNot connected yet. Not yet.` });
            expect(await two.run("check")).toEqual({ code: 2, said: "Not connected yet. Not yet." });
            // One that is moved with the key of its first website answers for all of them, and notes nothing either.
            const three = worker({}, { ".env": "CANTIC_SITE_KEY=cd_1\n" }, one.alike);
            expect(await three.run("check")).toEqual({ code: 2, said: `\n${ANA}\nNot connected yet. Not yet.\n\n${BEN}\nNot connected yet. Not yet.` });
        });
        expect(keptOf(one)).toEqual(before);
        expect(one.pasted((await one.run(UAT)).said)).toBe(line([ANA, 1], [BEN, 2], [UAT, 4]));
        expect(two.pasted((await two.run("update")).said)).toBe("cd_3");
    });
});

describe("--dry-run", () => {
    it("asks nobody anything, also where the folder has a key and another website is named", async () => {
        for (const files of [WORKER, EXPRESS]) {
            for (const isNoted of [true, false]) {
                const one = folderOf(files) as One;
                await one.run(ANA);
                if (!isNoted) {
                    fs.rmSync(one.keptFile);
                }
                const asked: string[] = [];
                one.around.fetch = ((input: RequestInfo | URL) => {
                    asked.push(String(input));
                    return Promise.reject(new TypeError("fetch failed"));
                }) as typeof fetch;
                for (const words of [[ANA], [BEN], ["update"], [EVE, "--key", "cd_9"]]) {
                    const { code, said } = await one.run(...words, "--dry-run");
                    expect([code, asked], `${Object.keys(files).join()} ${words.join(" ")}`).toEqual([0, []]);
                    expect(said).toContain("nothing was sent anywhere");
                }
            }
        }
    });

    it("speaks of no settings where several are signed up at once: those go into none", async () => {
        const one = worker();
        const { code, said } = await one.run(ANA, BEN, "--dry-run");
        expect(code).toBe(0);
        expect(said).not.toContain(".env");
    });

    it("shows no line without a website whose name nobody has said", async () => {
        const one = worker();
        await one.run(ANA);
        const why = (its: string, who: string) => `Stopped: This Worker is there for ${its} already, so its line needs the name that goes with this key, and ${who}. Name that website as well: ${RUN} yourwebsite.com --key <its key>. Nothing was changed.`;
        expect(await one.run("--key", "cd_9", "--dry-run")).toEqual({ code: 1, said: why(ANA, "with --dry-run nobody is asked for it") });
        expect(one.pasted((await one.run(EVE, "--key", "cd_9", "--dry-run")).said)).toBe(line([ANA, 1], [EVE, 9]));
        // This computer may know whose it is.
        const other = worker({}, WORKER, one.alike);
        await other.run(UAT);
        expect(one.pasted((await one.run("--key", "cd_2", "--dry-run")).said)).toBe(line([ANA, 1], [UAT, 2]));
        // Where the service cannot be reached it is the same.
        await one.run(BEN);
        expect(one.pasted((await one.run("update", BEN)).said + (await one.run(BEN)).said)).toBe(line([ANA, 1], [BEN, 3]));
        const before = keptOf(one);
        one.around.fetch = (() => Promise.reject(new TypeError("fetch failed"))) as typeof fetch;
        expect(await one.run("--key", "cd_9")).toEqual({ code: 1, said: why(`${ANA} and ${BEN}`, "nobody could be asked for it") });
        expect(keptOf(one)).toEqual(before);
    });
});

describe("the log of a script that runs the same line again", () => {
    it("has a private link only where that is told for the first time", async () => {
        const one = worker();
        expect((await one.run(ANA, BEN)).said).toContain(pageOf());
        for (const words of [[ANA, BEN], [ANA], [ANA, BEN, "--list", pageOf()]]) {
            const { code, said } = await one.run(...words);
            expect(code).toBe(0);
            expect(said, words.join(" ")).not.toMatch(/\/a\/cg_|\/s\/co_/);
            expect(said).toContain(`\nTo open their private pages from this computer: ${RUN} open\n`);
        }
        expect((await one.run(ANA, EVE)).said, "one of them is new").toContain(pageOf());
        expect((await one.watched([], ANA, BEN)).said, "somebody looks on").toContain(pageOf());
        expect(notedOf(one)).toEqual({ [ANA]: pageOf(), [BEN]: pageOf(), [EVE]: pageOf() });
    });

    it("has none of a list that is named in the line: whoever wrote that has it", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        fromBefore(one);
        onThePage(one, "cg_bbbb");
        const { code, said } = await one.run(ANA, BEN, "--list", pageOf("cg_bbbb"));
        expect([code, on(one, "cg_bbbb")]).toEqual([0, [ANA, BEN, "other.example"]]);
        expect(said).not.toMatch(/\/a\/cg_|\/s\/co_/);
    });
});

describe("the plugin taken out of a Worker's folder", () => {
    const routes = (many: number) =>
        `In Cloudflare's dashboard, ${many === 1 ? "open your website and then Workers Routes. Delete the route" : "open each of these websites and then Workers Routes. Delete their routes"} to this Worker. From that moment everything is as it was before.`;
    const KEY = "Take its key away: npx wrangler secret delete CANTIC_SITE_KEY";
    /** What is left to do, and what is said after it. */
    const end = (said: string) => said.slice(said.search(/ONE STEP LEFT:|\d STEPS LEFT:/));
    const pages = (one: One, ...sites: string[]) =>
        `\n\nWhat the service keeps of ${sites.length === 1 ? "this website you delete on your private page, under Settings. The link to it stays" : "these websites you delete on their private pages, under Settings. The links to them stay"} on this computer, in ${one.keptFile}:\n${sites.map((site) => `  ${RUN} open ${site}`).join("\n")}`;
    /** Writes a Worker's file, and into its package.json what npm puts there. */
    function hasInCode(one: One, code: string) {
        fs.writeFileSync(path.join(one.dir, "worker.js"), code);
        const manifest = JSON.parse(fs.readFileSync(path.join(one.dir, "package.json"), "utf8"));
        fs.writeFileSync(path.join(one.dir, "package.json"), JSON.stringify({ ...manifest, dependencies: { "@cantic/maze": "^0.17.0" } }));
    }

    it("says to take the route away first, and then the Worker, where that only stands in front", async () => {
        for (const code of ['export { default } from "@cantic/maze/cloudflare";\n', "// Stands in front.\nexport {default} from '@cantic/maze/cloudflare'"]) {
            for (const sites of [[ANA], [ANA, BEN]]) {
                const one = worker();
                await one.run(...sites);
                hasInCode(one, code);
                const before = keptOf(one);
                for (const more of [["--dry-run"], []]) {
                    const { code: ends, said } = await one.run("remove", ...more);
                    expect([ends, end(said)], `${sites.length} ${more.join("")}`).toEqual([0, `2 STEPS LEFT:\n  1. ${routes(sites.length)}\n  2. Delete the Worker: npx wrangler delete${pages(one, ...sites)}${more.length === 0 ? "" : "\nNothing was changed. Run it again without --dry-run to do it."}`]);
                    expect(said.includes("Delete .env"), "only one alone has its key there").toBe(sites.length === 1);
                    expect(keptOf(one).map(({ folder }) => folder)).toEqual(sites.map(() => (more.length === 0 ? undefined : one.dir)));
                }
                // Named again they go on as they were.
                const again = await one.run(...sites);
                expect(one.pasted(again.said)).toBe(sites.length === 1 ? "cd_1" : line([ANA, 1], [BEN, 2]));
                expect(keptOf(one).map(({ key }) => key).sort()).toEqual(before.map(({ key }) => key).sort());
            }
        }
    });

    it("says what to take out of a Worker that is the website itself, and the key after that", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        hasInCode(one, 'import { withMaze } from "@cantic/maze/cloudflare";\n\nexport default withMaze({ origin: (request, env, ctx) => app.fetch(request, env, ctx) });\n');
        const { code, said } = await one.run("remove");
        const instead = "If it only stands in front of your website, do this instead: delete its route in Cloudflare's dashboard, under Workers Routes, and then the Worker: npx wrangler delete";
        expect([code, said]).toEqual([
            0,
            `4 STEPS LEFT:\n  1. worker.js still names @cantic/maze, in lines of your own. Take those out.\n  2. Take the package out: npm uninstall @cantic/maze\n  3. Deploy your Worker: npx wrangler deploy\n  4. ${KEY}\n\n${instead}${pages(one, ANA, BEN)}`,
        ]);
    });

    it("is not in its code yet, and may have been given its key", async () => {
        const one = worker();
        await one.run(ANA);
        const { code, said } = await one.run("remove");
        expect(code).toBe(0);
        expect(said).toContain("Taken out of this folder:\n\n  Delete .env\n");
        expect(end(said)).toContain(`2 STEPS LEFT:\n  1. Deploy your Worker: npx wrangler deploy\n  2. ${KEY}\n`);
        expect(await one.run("remove")).toEqual({ code: 0, said: "There is nothing of the plugin in this folder." });
    });

    it("says it of several as well where nothing of the plugin is in that folder", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        // Once this folder was that of another website.
        const earlier = { site: `https://${EVE}`, ownerUrl: "https://maze.cantic.ai/s/co_9", key: markOf("cd_9"), siteKey: "cd_9", folder: one.dir };
        fs.writeFileSync(one.keptFile, JSON.stringify([...keptOf(one), earlier]));
        const { code, said } = await one.run("remove");
        expect([code, said]).toEqual([0, expect.stringMatching(/^2 STEPS LEFT:\n {2}1\. Deploy your Worker/)]);
        expect(said).toContain(pages(one, ANA, BEN));
        expect(foldersOf(one)).toEqual({ [ANA]: undefined, [BEN]: undefined, [EVE]: one.dir });
        expect(keptOf(one).slice(0, 2)).toMatchObject([{ isForWorker: true }, { isForWorker: true }]);
        expect(keptOf(one).some(({ isOneOfMany }) => isOneOfMany)).toBe(false);
    });

    it("does more than stand in front where another file names the plugin as well", async () => {
        for (const other of ["a.js", "z.js"]) {
            const one = worker();
            await one.run(ANA);
            hasInCode(one, 'export { default } from "@cantic/maze/cloudflare";\n');
            fs.writeFileSync(path.join(one.dir, other), 'import { withMaze } from "@cantic/maze/cloudflare";\nwithMaze();\n');
            const { said } = await one.run("remove");
            expect(said).toContain(`4 STEPS LEFT:\n  1. ${[other, "worker.js"].sort().join(", ")} still name @cantic/maze, in lines of your own. Take those out.`);
            expect(said).toContain("If it only stands in front of your website, do this instead");
        }
    });

    it("stands in front wherever that line is all there is, also where nothing else says that this is a Worker", async () => {
        const one = folderOf({ "package.json": '{ "dependencies": { "@cantic/maze": "^0.17.0" } }', "src/index.js": 'export { default } from "@cantic/maze/cloudflare";\n' }) as One;
        const { code, said } = await one.run("remove");
        expect([code, said]).toEqual([0, expect.stringMatching(/^2 STEPS LEFT:\n {2}1\. In Cloudflare's dashboard, .*\n {2}2\. Delete the Worker: npx wrangler delete\n/)]);
    });

    it("leaves the one in another folder as it is, and speaks of no link that is not here", async () => {
        const one = worker();
        await one.run(ANA);
        const two = copied(one);
        const { code, said } = await two.run("remove");
        expect([code, said]).toEqual([0, expect.stringContaining(pages(two, ANA))]);
        expect(foldersOf(two)).toEqual({ [ANA]: one.dir });
        const three = worker();
        await onAnotherComputer(three).run(ANA);
        await three.run("--key", "cd_1");
        const its = (await three.run("remove")).said;
        expect(its).toMatch(/\n\nWhat the service keeps of this website you delete on your private page, under Settings\.$/);
    });
});
