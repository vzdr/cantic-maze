// One private link for all of somebody's websites, as the installer has to do with it (lists.ts, service.ts).

import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";

import { describe, expect, it } from "vitest";

import { parse } from "../src/cli.js";
import { DEFAULT_ENDPOINT } from "../src/core.js";
import { bringTo, enroll, listIn, listMark, listPage, lookAtList, onWhich } from "../src/service.js";
import { EXPRESS, FIRST_LIST, folderOf, fromBefore, keptOf, notedOf, on, onThePage, OTHER, pageOf, PYTHON, wanted, WORKER, worker } from "./worker.js";

const [ANA, BEN, UAT, EVE] = ["www.ana.example", "shop.ben.example", "uat.ben.example", "eve.example"];
const at = (...sites: string[]) => sites.map((site) => `https://${site}`);

describe("several websites that are set up together", () => {
    it("get one private link for all of them, and nobody is asked anything", async () => {
        const one = worker();
        const { code, said } = await one.run(ANA, BEN, UAT);
        expect(code).toBe(0);
        expect(one.on(FIRST_LIST).map(({ site }) => site)).toEqual(at(ANA, BEN, UAT));
        expect(said).toContain(`\nYour private page for all your websites. Keep this link to yourself:\n  ${pageOf()}\n  To open it again from this computer: npx @cantic/maze@latest open\n  To open the page of one website: npx @cantic/maze@latest open ${ANA}`);
        // That machine may be gone by tomorrow, and with it the links that only it has kept.
        expect(said).toContain("Each has a link of its own as well, which is kept on this computer. If that does not stay, save them now. Keep them to yourself too:\n");
        expect(said.match(/\/s\/co_\d/g)).toEqual(["/s/co_1", "/s/co_2", "/s/co_3"]);
        expect(one.questions).toEqual([]);
        expect(notedOf(one)).toEqual({ [ANA]: pageOf(), [BEN]: pageOf(), [UAT]: pageOf() });
        expect(keptOf(one).map(({ ownerUrl }) => ownerUrl).sort(), "the own ones are kept here all the same").toEqual([1, 2, 3].map((nth) => `${DEFAULT_ENDPOINT}/s/co_${nth}`));
    });

    it("have that page opened where somebody looks on, and no other", async () => {
        const one = worker();
        const { said } = await one.watched([], ANA, BEN);
        expect(one.opened).toEqual([pageOf()]);
        expect(said).toContain("Your private page for all your websites opens in your browser now.");
        expect(said, "one link is enough to look after").not.toMatch(/\/s\/co_/);
    });

    it("keep the link that was just made, also where the service does not answer the next question", async () => {
        const one = worker();
        one.instead.set("/v1/group", () => Response.json({ error: "away" }, { status: 502 }));
        const { said } = await one.run(ANA, BEN);
        expect(on(one)).toEqual([ANA, BEN]);
        expect(said).toContain(`Your private page for all your websites. Keep this link to yourself:\n  ${pageOf()}\n`);
        expect(said).not.toContain("There is no private link for all of them yet");
        expect(notedOf(one)).toEqual({ [ANA]: pageOf(), [BEN]: pageOf() });
    });

    it("say nothing of this computer where nothing can be kept on it", async () => {
        const one = worker();
        one.around.home = "";
        const { said } = await one.run(ANA, BEN);
        expect(said).toContain(`Keep this link to yourself:\n  ${pageOf()}\nEach has a link of its own as well, which is only told once: save them now. Keep them to yourself too:\n`);
        expect(said).not.toContain("this computer");
    });

    it("keep a link each where the service makes none for all of them, and everything else goes on", async () => {
        const one = worker();
        one.instead.set("/v1/groups", () => Response.json({ error: "That was a lot of lists. Try again in an hour." }, { status: 429 }));
        const { code, said } = await one.run(ANA, BEN);
        expect(code).toBe(0);
        expect(said).toContain("There is no private link for all of them yet: That was a lot of lists. Try again in an hour. Each has its own, and nothing else depends on it.");
        expect(said).toContain(`${DEFAULT_ENDPOINT}/s/co_1`);
        expect(said).toContain("STEPS LEFT:");
        expect(notedOf(one)).toEqual({ [ANA]: undefined, [BEN]: undefined });
        // The next time it is there.
        one.instead.clear();
        await one.run(ANA, BEN);
        expect(one.on(FIRST_LIST).map(({ site }) => site)).toEqual(at(ANA, BEN));
    });

    it("are not said to be on a list where the service does not say so", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        one.instead.set("/v1/sites", () => Response.json({ site: `https://${UAT}`, siteKey: "cd_9", ownerUrl: `${DEFAULT_ENDPOINT}/s/co_9`, endpoint: DEFAULT_ENDPOINT, package: "@cantic/maze" }));
        const { said } = await one.run(ANA, UAT);
        expect(notedOf(one)[UAT]).toBeUndefined();
        expect(said).toContain(`\nIts private page, with the live view. Keep this link to yourself:\n  ${UAT}  ${DEFAULT_ENDPOINT}/s/co_9\n  To open it again from this computer: npx @cantic/maze@latest open ${UAT}\n`);
    });

    it("hear nothing of it from a service of somebody's own that keeps no lists", async () => {
        const one = worker();
        for (const path of ["/v1/groups", "/v1/groups/of"]) one.instead.set(path, () => new Response("404 page not found", { status: 404 }));
        const { said } = await one.run(ANA, BEN, "--endpoint", "https://maze.own.example");
        expect(said).not.toMatch(/link for all|private link|status 404/);
        expect(said).toContain("https://maze.own.example/s/co_2");
    });

    it("are not asked for where nothing is to be changed", async () => {
        const one = worker();
        await one.watched(["y"], ANA, BEN, "--dry-run");
        expect([one.asked, one.questions, one.opened]).toEqual([[], [], []]);
    });
});

describe("one more website in front of which the same Worker stands", () => {
    it("is on the list from the start, where one that is on it is named with it", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const { said } = await one.watched([], BEN, UAT);
        expect(one.on(FIRST_LIST).map(({ site }) => site)).toEqual(at(ANA, BEN, UAT));
        expect(one.asked.find(({ path, body }) => path === "/v1/sites" && body?.site === UAT)?.body).toEqual({ site: UAT, group: FIRST_LIST });
        expect(one.questions.filter((question) => question.includes("y for yes"))).toEqual([]);
        expect(said).toContain("Your private page for all your websites opens in your browser now.");
        expect(notedOf(one)[UAT]).toBe(pageOf());
    });

    it("goes there in whatever order they are typed, and however their own links have changed", async () => {
        for (const typed of [[ANA, UAT], [UAT, ANA]]) {
            const one = worker();
            await one.run(ANA);
            await one.run(ANA, BEN);
            one.signedUp.forEach((website, nth) => (website.owner = `co_renewed${nth}`));
            await one.run(...typed);
            expect(on(one)).toEqual([ANA, BEN, UAT]);
            expect(one.asked.filter(({ path }) => path === "/v1/sites").at(-1)?.body).toEqual({ site: UAT, group: FIRST_LIST });
        }
    });

    it("is there once its owner says so, where none of the others is named", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await one.watched(["y"], UAT, EVE);
        expect(one.questions[0]).toBe(`\nOne private link opens your other websites: ${ANA} and ${BEN}.\nPut ${UAT} and ${EVE} there as well?\ny for yes, or just Enter for no: `);
        expect(one.on(FIRST_LIST).map(({ site }) => site)).toEqual(at(ANA, BEN, UAT, EVE));
        expect(one.asked.filter(({ path }) => path === "/v1/sites").slice(2).map(({ body }) => body?.group)).toEqual([FIRST_LIST, FIRST_LIST]);
    });

    // A folder's name may be used again, for somebody else's websites. They would hear of every visitor there.
    it("stays off it where its owner says no, and is not asked about again", async () => {
        for (const answer of ["n", ""]) {
            const one = worker();
            await one.run(ANA, BEN);
            const { code, said } = await one.watched([answer], UAT);
            expect(code, said).toBe(0);
            expect(one.on(FIRST_LIST).map(({ site }) => site)).toEqual(at(ANA, BEN));
            expect(one.asked.filter(({ path }) => path === "/v1/sites").slice(2).map(({ body }) => body)).toEqual([{ site: UAT }]);
            expect(said).toContain(`\nIts private page, with the live view. Keep this link to yourself:\n  ${UAT}  ${DEFAULT_ENDPOINT}/s/co_3\n`);
            expect([said.includes(pageOf()), one.opened], "the page of the others is not its page").toEqual([false, []]);
            expect(notedOf(one)[UAT]).toBe("");
            one.questions.length = 0;
            await one.watched(["y", "y"], "update");
            expect(one.questions.filter((question) => question.includes("y for yes"))).toEqual([]);
        }
    });

    it("gets a list of its own with those that are named with it, where its owner wants them apart from the others", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const { said } = await one.watched(["n"], UAT, EVE);
        expect(one.questions.filter((question) => question.includes("y for yes"))).toHaveLength(1);
        expect(one.on(FIRST_LIST).map(({ site }) => site)).toEqual(at(ANA, BEN));
        const [, second] = [...one.lists.keys()];
        expect(one.on(second).map(({ site }) => site)).toEqual(at(UAT, EVE));
        expect(one.opened).toEqual([pageOf(second)]);
        expect([said.includes(pageOf(second)), said.includes(pageOf())]).toEqual([true, false]);
    });

    it("stays off it where nobody is there to ask, until somebody is", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const { said } = await one.run(UAT, EVE);
        expect([one.on(FIRST_LIST).map(({ site }) => site), one.lists.size]).toEqual([at(ANA, BEN), 1]);
        expect(said).toContain(`\nTheir private pages, with the live view. Keep these links to yourself:\n  ${UAT}  ${DEFAULT_ENDPOINT}/s/co_3\n  ${EVE}      ${DEFAULT_ENDPOINT}/s/co_4\n`);
        expect(said).not.toContain(pageOf());
        await one.watched(["y"], "update");
        expect(one.on(FIRST_LIST).map(({ site }) => site)).toEqual(at(ANA, BEN, UAT, EVE));
    });

    it("is asked about once in a run, also where nobody answers", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await one.watched([null, "y"], UAT);
        expect([wanted(one).length, on(one)]).toEqual([1, [ANA, BEN]]);
    });

    it("begins as its owner has chosen for new ones, and that is said", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        Object.assign(one.lists.get(FIRST_LIST) ?? {}, { watchFirst: true, isHeard: true });
        const { said } = await one.run(ANA, UAT);
        expect(said).toContain("It only watches at first, as you chose on the page for all your websites.");
        expect(said).toContain("Messages about them go where you chose on that page.");
        expect((await one.run(ANA, EVE, "zoe.example")).said).toContain("They only watch at first, as you chose on the page for all your websites.");
    });

    it("is signed up all the same where the others' page was given up, and nobody is asked about that page again", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        one.lists.clear();
        one.signedUp.forEach((website) => (website.list = ""));
        const { code, said } = await one.watched(["y", "y"], UAT);
        expect(code, said).toBe(0);
        expect(one.signedUp.map(({ site }) => site)).toEqual(at(ANA, BEN, UAT));
        expect(notedOf(one)).toMatchObject({ [ANA]: "", [BEN]: "" });
        expect(wanted(one)).toEqual([]);
        expect(said).toContain(`${DEFAULT_ENDPOINT}/s/co_3`);
    });

    it("is not left without a word beside a list that has got a new link since", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        one.lists.clear();
        const { code, said } = await one.run(ANA, UAT);
        expect([code, one.lists.size]).toEqual([0, 0]);
        expect(said).toContain(`${ANA} is on a list, and this computer does not have its newest private link. With it, this puts ${UAT} there as well:\n  npx @cantic/maze@latest ${UAT} --list <link>\n`);
        expect(said).not.toContain(pageOf());
        expect(notedOf(one), "the link that opens nothing any more is not kept").toEqual({ [ANA]: undefined, [BEN]: undefined, [UAT]: undefined });
        // And so it goes on, once its owner has that link.
        one.lists.set("cg_0e", { at: DEFAULT_ENDPOINT, isHeard: false, watchFirst: false });
        one.signedUp.slice(0, 2).forEach((website) => (website.list = "cg_0e"));
        await one.run(UAT, "--list", pageOf("cg_0e"));
        expect(on(one, "cg_0e")).toEqual([ANA, BEN, UAT]);
    });

    it("gets no second list beside one that was made on a page", async () => {
        const one = worker();
        await one.run(ANA);
        onThePage(one, "cg_0c", { isHeard: true, watchFirst: true });
        one.signedUp[0].list = "cg_0c";
        const { said } = await one.run(ANA, UAT);
        expect([...one.lists.keys()]).toEqual(["cg_0c"]);
        expect(said, "nothing is the page for all of them where one is missing that was named").not.toContain("Your private page for all your websites");
        expect(said).toContain(`${ANA} is on a list, and this computer does not have its newest private link. With it, this puts ${UAT} there as well:\n  npx @cantic/maze@latest ${UAT} --list <link>\n`);
        expect(said.match(/is on a list, and this computer/g), "that is said once").toHaveLength(1);
    });

    it("says the same in another language, where its owner is asked about others", async () => {
        const many = worker();
        await many.run(ANA, BEN);
        many.lists.clear();
        const one = folderOf(PYTHON, many.alike);
        const { said } = await one.watched([], EVE);
        expect(said).toContain(`No account needed.\n${BEN} and ${ANA} are on a list, and this computer does not have its newest private link. Does ${EVE} belong there as well? Then take its link for this:\n  npx @cantic/maze@latest ${EVE} --list <link>`);
    });

    it("goes where the others are, also where it was taken off the service and is signed up once more", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        Object.assign(one.lists.get(FIRST_LIST) ?? {}, { watchFirst: true });
        one.gone.add("cd_1");
        one.signedUp[0].list = "";
        one.asked.length = 0;
        const { said } = await one.run(ANA, BEN);
        // It is on it from the start, so it begins as new ones are to begin.
        expect(one.asked.find(({ path }) => path === "/v1/sites")?.body).toEqual({ site: `https://${ANA}`, group: FIRST_LIST });
        expect(said).toContain("It only watches at first, as you chose on the page for all your websites.");
    });

    it.each([
        ["was taken off that list on its page", ""],
        ["was put on another one there", "cg_0c"],
    ])("stays where its owner has put it since: %s", async (_, list) => {
        const one = worker();
        await one.run(ANA, BEN);
        if (list !== "") onThePage(one, list);
        one.signedUp[0].list = list;
        await one.run(ANA, UAT);
        expect([on(one), one.signedUp[0].list]).toEqual([[BEN], list]);
        expect(notedOf(one)[ANA]).toBe(list === "" ? "" : undefined);
    });
});

describe("websites from before there were lists", () => {
    /** Three that an older installer signed up. */
    async function older() {
        const one = worker();
        await one.run(ANA, BEN, UAT);
        fromBefore(one);
        return one;
    }

    it("are put on one after a yes, and their owner sees which ones that are", async () => {
        const one = await older();
        const { said } = await one.watched(["y"], "update");
        expect(one.questions).toEqual(["\nOne private link can open all of these websites, and messages about them can go to one place: www.ana.example, shop.ben.example and uat.ben.example.\nDo you want that?\ny for yes, or just Enter for no: "]);
        expect(one.on(FIRST_LIST).map(({ site }) => site)).toEqual(at(ANA, BEN, UAT));
        expect(said).toContain(pageOf());
        expect(one.opened, "an update opens nothing").toEqual([]);
    });

    it("stay as they are after a no, and are not asked about again", async () => {
        const one = await older();
        const { said } = await one.watched([""], "update");
        expect(said).toContain('Then each keeps its own. You can still do that on any of your pages, under "All websites".');
        expect(said).toContain(`${DEFAULT_ENDPOINT}/s/co_2`);
        expect(one.lists.size).toBe(0);
        await one.watched(["y"], "update");
        await one.watched(["y"], "open");
        expect([one.questions, one.lists.size]).toEqual([[], 0]);
    });

    it("are asked about once more where nobody has answered", async () => {
        const one = await older();
        await one.watched([null], "update");
        expect(one.lists.size).toBe(0);
        await one.watched(["yes"], "update");
        expect(one.on(FIRST_LIST)).toHaveLength(3);
    });

    it("are not put on one while nobody looks on, and no private link gets into that log", async () => {
        const one = await older();
        const { code, said } = await one.run("update");
        expect([code, one.lists.size, one.questions]).toEqual([0, 0, []]);
        expect(said).not.toMatch(/c[og]_/);
        expect(said).toContain("To open their private pages from the computer that they were set up on: npx @cantic/maze@latest open");
    });

    it("are asked about where a new one is named with them, because its owner has not named the others", async () => {
        const one = await older();
        await one.watched([""], EVE);
        expect(one.questions[0]).toContain("One private link can open all of these websites");
        expect(one.lists.size).toBe(0);
        // Of the help that is offered at the end nothing is said here: this service has nobody for that.
        expect(one.signedUp.map(({ site }) => site)).toEqual(at(ANA, BEN, UAT, EVE));
    });

    it("are not put together where they are on two lists: their owner has arranged it like that", async () => {
        const one = await older();
        for (const [nth, list] of ["cg_0e", "cg_0f"].entries()) {
            one.lists.set(list, { at: DEFAULT_ENDPOINT, isHeard: false, watchFirst: false });
            one.signedUp[nth].list = list;
            await one.run("update", [ANA, BEN][nth], "--list", pageOf(list));
        }
        expect(notedOf(one), "what was known of the one list is still known").toMatchObject({ [ANA]: pageOf("cg_0e"), [BEN]: pageOf("cg_0f") });
        // Two more that are on none: nobody can tell which of the two lists they belong to, or whether they are to have one of their own.
        await one.run(EVE);
        for (const website of one.signedUp.slice(2)) website.list = "";
        fs.writeFileSync(one.keptFile, JSON.stringify(keptOf(one).map(({ list, ...rest }) => ([UAT, EVE].some((site) => rest.site.includes(site)) ? rest : { ...rest, list }))));
        expect(Object.values(notedOf(one)).filter((list) => list === undefined)).toHaveLength(2);
        const { said } = await one.watched(["y", "y"], "update");
        expect([one.questions, one.lists.size]).toEqual([[], 2]);
        expect(said).toContain(`${DEFAULT_ENDPOINT}/s/co_3`);
    });

    it("hear of no link that is missing here where they are on two lists: nobody can tell which one is meant", async () => {
        const one = worker();
        await one.run(ANA);
        onThePage(one, "cg_0c");
        await one.run(ANA, "--list", pageOf("cg_0c"));
        await one.run(BEN);
        onThePage(one, "cg_0e");
        one.signedUp.find(({ site }) => site.includes(BEN))!.list = "cg_0e";
        const { said } = await one.run(ANA, BEN, UAT);
        expect(said).not.toContain("on a list");
        expect(one.signedUp.find(({ site }) => site.includes(UAT))?.list).toBe("");
    });

    it("have their private links sent only to the service that each was signed up at", async () => {
        const one = worker();
        const own = "https://maze.own.example";
        await one.run(ANA, BEN, "--endpoint", own);
        const other = folderOf(WORKER, one.alike);
        await other.run(EVE, "zoe.example");
        fromBefore(one);
        one.asked.length = 0;
        const sent = () => one.asked.flatMap(({ at: where, body }) => ((body?.owners as string[] | undefined) ?? []).map((owner) => [where, new URL(owner).origin]));
        // In a folder of none of them all of this computer's are meant, whatever service they are at.
        const elsewhere = folderOf({}, one.alike);
        await elsewhere.watched(["y"], "open");
        expect(elsewhere.questions, "those at the other service are not on offer").toEqual([expect.stringMatching(/all of these websites.*: zoe\.example and eve\.example\./)]);
        // Each service is asked about its own, and only the one is told which ones belong together.
        expect(sent().filter(([where, from]) => where !== from)).toEqual([]);
        expect(one.asked.filter(({ path }) => path === "/v1/groups/of").map((asked) => asked.at).sort()).toEqual([DEFAULT_ENDPOINT, own]);
        expect(one.asked.filter(({ path }) => path === "/v1/groups").map((asked) => asked.at)).toEqual([DEFAULT_ENDPOINT]);
        // Nor do they go along to a list that is named.
        one.asked.length = 0;
        expect((await one.run(ANA, BEN, "--list", pageOf())).said).toContain(`${ANA} and ${BEN} are signed up at ${own}, and that list is kept at ${DEFAULT_ENDPOINT}, so they could not be put on your list.`);
        expect(new Set(sent().map(String)), "their own service is asked where they are, and the list's is not told of them").toEqual(new Set([`${own},${own}`]));
    });

    it("get no second list beside one that was made on a page", async () => {
        const one = await older();
        onThePage(one, "cg_0e");
        one.signedUp[1].list = "cg_0e";
        expect((await one.watched(["y"], "update")).said, "an update is no time for that").not.toContain("on a list");
        expect([one.questions, one.lists.size, on(one, "cg_0e")]).toEqual([[], 1, [BEN, OTHER]]);
        expect(notedOf(one)).toEqual({ [ANA]: undefined, [BEN]: undefined, [UAT]: undefined });
        // Whoever wants to see their page hears how, and sees the websites' own ones until then.
        const { said } = await one.watched(["y"], "open");
        expect(said).toContain(`${BEN} is on a list, and this computer does not have its newest private link. With it, this opens that page, and remembers the link:\n  npx @cantic/maze@latest open --list <link>\n`);
        expect([one.questions, one.lists.size, one.opened.length]).toEqual([[], 1, 3]);
    });

    it("are left where they are, where the service only says so once they are brought to a list", async () => {
        const one = await older();
        onThePage(one, "cg_0e");
        one.signedUp[1].list = "cg_0e";
        // What is noted here is all there is to go by while it does not answer.
        one.instead.set("/v1/groups/of", () => Response.json({ error: "away" }, { status: 502 }));
        const { said } = await one.watched(["y"], "update");
        expect(said).toContain("shop.ben.example is on another list, and stays there.");
        expect(said).toContain(`These are not on it, and have pages of their own. Keep them to yourself too:\n  ${BEN}  ${DEFAULT_ENDPOINT}/s/co_2`);
        expect(on(one, "cg_0e")).toEqual([BEN, OTHER]);
        expect(notedOf(one)).toEqual({ [ANA]: expect.stringContaining("/a/cg_"), [BEN]: undefined, [UAT]: expect.stringContaining("/a/cg_") });
    });

    it("that the service has no more are not asked about", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await folderOf(WORKER, one.alike).run(EVE);
        one.signedUp.pop();
        const elsewhere = folderOf({}, one.alike);
        for (let round = 1; round <= 2; round++) {
            await elsewhere.watched(["y"], "open");
            expect([elsewhere.questions, elsewhere.opened]).toEqual([[], [pageOf()]]);
        }
    });

    it("are told by their number, and not by an address that their owner can change", async () => {
        const one = await older();
        one.signedUp[0].site = "https://new.ana.example";
        const first = await one.watched(["y"], "open");
        expect(one.questions[0], "and its owner sees the new one").toContain(": new.ana.example, shop.ben.example and uat.ben.example.");
        expect(on(one)).toEqual(["new.ana.example", BEN, UAT]);
        expect(first.said, "it is on it").not.toContain("Not on it");
        await one.watched(["y"], "open");
        expect([one.questions, one.opened]).toEqual([[], [pageOf()]]);
    });

    it("are known to be on a list where they were put on it on its page", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await folderOf(WORKER, one.alike).run(EVE);
        one.signedUp[2].list = FIRST_LIST;
        const elsewhere = folderOf({}, one.alike);
        await elsewhere.watched([""], "open");
        expect(elsewhere.questions).toEqual([]);
        expect(notedOf(one)[EVE]).toBe(pageOf());
    });
});

describe("open", () => {
    it("opens the one page for all of the websites that this folder's Worker stands in front of", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        const { code, said } = await one.run("open");
        expect([code, one.opened]).toEqual([0, [pageOf()]]);
        expect(said).toBe(`Opening the page for all your websites. Keep this link to yourself:\n  ${pageOf()}`);
    });

    it("names those that are not on it", async () => {
        const one = worker();
        await one.run(ANA, BEN, UAT);
        one.signedUp[2].list = "";
        const { said } = await one.run("open");
        expect(said).toContain(`Not on it: ${UAT}. To open the page of one:\n  npx @cantic/maze@latest open ${UAT}`);
        await one.run("open", UAT);
        expect(one.opened).toEqual([`${DEFAULT_ENDPOINT}/s/co_3`]);
    });

    it("opens it also while the service does not say what is on it", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        one.instead.set("/v1/group", () => {
            throw new TypeError("fetch failed");
        });
        const { said } = await one.run("open");
        expect(one.opened).toEqual([pageOf()]);
        expect(said).not.toContain("Not on it");
    });

    it("opens each website's own page where the one for all of them was given up", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        one.lists.clear();
        one.signedUp.forEach((website) => (website.list = ""));
        const { said } = await one.run("open");
        expect(one.opened.sort()).toEqual([1, 2].map((nth) => `${DEFAULT_ENDPOINT}/s/co_${nth}`));
        expect(said).not.toContain("on a list");
    });

    it("does not take a link for a dead one where somebody in between has answered with a page", async () => {
        for (const path of ["/v1/group", "/v1/groups/of"]) {
            const one = worker();
            await one.run(ANA, BEN);
            one.instead.set(path, () => new Response("<html>Sign in</html>", { headers: { "content-type": "text/html" } }));
            await one.run("open");
            expect([one.opened, notedOf(one)], path).toEqual([[pageOf()], { [ANA]: pageOf(), [BEN]: pageOf() }]);
        }
    });

    it("says nothing of a failure that is none: one that could not be put there has a page all the same", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await folderOf(WORKER, one.alike).run(EVE);
        one.instead.set("/v1/group/add", () => Response.json({ error: "The service is away." }, { status: 502 }));
        const elsewhere = folderOf({}, one.alike);
        const { said } = await elsewhere.watched(["y"], "open");
        expect(said).not.toContain("There is no private link for all of them yet");
        expect(said).toContain(`${EVE} could not be put on the page for all your websites: The service is away. Nothing else depends on it.`);
        expect(elsewhere.opened).toEqual([pageOf()]);
    });

    describe("--list", () => {
        it("opens the page of a list that was made on a page, and remembers its link for those that are on it", async () => {
            const one = worker();
            await one.run(ANA);
            onThePage(one, "cg_0c");
            one.signedUp[0].list = "cg_0c";
            const { code, said } = await one.run("open", "--list", pageOf("cg_0c"));
            expect([code, one.opened]).toEqual([0, [pageOf("cg_0c")]]);
            expect(said).toBe(`Opening the page for all your websites. Keep this link to yourself:\n  ${pageOf("cg_0c")}\nFrom now on this computer knows it, for ${ANA}.`);
            expect(notedOf(one)).toEqual({ [ANA]: pageOf("cg_0c") });
            // So the next one goes there by itself.
            await one.run(ANA, UAT);
            expect(on(one, "cg_0c")).toEqual([ANA, OTHER, UAT]);
        });

        it("says so where the link is not kept", async () => {
            const one = folderOf({});
            onThePage(one, "cg_0c");
            expect((await one.run("open", "--list", pageOf("cg_0c"))).said).toContain("None of its websites was set up on this computer, so the link is not kept here.");
            expect(one.opened).toEqual([pageOf("cg_0c")]);
        });

        it("opens nothing where the link opens nothing any more", async () => {
            const one = folderOf({});
            expect(await one.run("open", "--list", pageOf("cg_0c"))).toEqual({ code: 1, said: "Stopped: The link for all your websites does not work any more. Use the newest one. Nothing was changed." });
            expect(one.opened).toEqual([]);
        });
    });

    it("asks once whether several websites that were set up one by one are to have one link", async () => {
        const ana = worker();
        await ana.run(ANA);
        const ben = worker({}, WORKER, ana.alike);
        await ben.run(BEN);
        const elsewhere = folderOf({}, ana.alike);
        const { said } = await elsewhere.watched([""], "open");
        expect(elsewhere.questions).toHaveLength(1);
        expect(said).toContain(`Which one?\n  npx @cantic/maze@latest open ${BEN}\n  npx @cantic/maze@latest open ${ANA}`);
        expect((await elsewhere.watched(["y"], "open")).said).toMatch(/^Which one\?/);
        expect(elsewhere.opened).toEqual([]);
    });

    it("gives them one after a yes, and opens it", async () => {
        const ana = worker();
        await ana.run(ANA);
        await worker({}, WORKER, ana.alike).run(BEN);
        const elsewhere = folderOf({}, ana.alike);
        await elsewhere.watched(["y"], "open");
        expect(elsewhere.opened).toEqual([pageOf()]);
        expect(ana.on(FIRST_LIST)).toHaveLength(2);
        // In the folder of one of them it is still that one's own page.
        await ana.run("open");
        expect(ana.opened).toEqual([`${DEFAULT_ENDPOINT}/s/co_1`]);
    });

    it("asks nothing where nobody looks on", async () => {
        const ana = worker();
        await ana.run(ANA);
        await worker({}, WORKER, ana.alike).run(BEN);
        const elsewhere = folderOf({}, ana.alike);
        expect((await elsewhere.run("open")).said).toMatch(/^Which one\?/);
        expect(elsewhere.questions).toEqual([]);
    });
});

describe("a new website in another folder", () => {
    /** Two that are on a list, and a second folder of the same person's. */
    async function another(files: Record<string, string> = WORKER) {
        const many = worker();
        await many.run(ANA, BEN);
        return folderOf(files, many.alike);
    }

    it("is put on the list after a yes, which is asked before it is signed up", async () => {
        const one = await another();
        one.lists.get(FIRST_LIST)!.isHeard = true;
        const { said } = await one.watched(["y"], EVE);
        expect(one.questions[0]).toBe(`\nOne private link opens your other websites: ${ANA} and ${BEN}.\nPut ${EVE} there as well? Messages about it then go where theirs go.\ny for yes, or just Enter for no: `);
        expect(one.asked.filter(({ path }) => path === "/v1/sites").at(-1)?.body).toEqual({ site: EVE, group: FIRST_LIST });
        expect(said).toContain(`Signed up https://${EVE}. No account needed.\nIt is on your list, with ${ANA} and ${BEN}. Messages about it go where you chose there.`);
        expect(notedOf(one)[EVE]).toBe(pageOf());
    });

    it("stays by itself after a no, and that is kept", async () => {
        const one = await another();
        const { said } = await one.watched([""], EVE);
        expect(one.asked.filter(({ path }) => path === "/v1/sites").at(-1)?.body).toEqual({ site: EVE });
        expect(said).not.toContain("your list");
        expect(notedOf(one)[EVE]).toBe("");
    });

    it("is signed up by itself where nobody has answered, and may be asked about later", async () => {
        const one = await another();
        await one.watched([null], EVE);
        expect(one.signedUp.at(-1)).toMatchObject({ site: `https://${EVE}`, list: "" });
        expect(notedOf(one)[EVE]).toBeUndefined();
    });

    it("is not asked about where the others are at another service", async () => {
        const own = worker();
        await own.run(ANA, BEN, "--endpoint", "https://maze.own.example");
        const one = folderOf(WORKER, own.alike);
        await one.watched(["y"], EVE);
        expect(one.questions.filter((question) => question.includes("there as well"))).toEqual([]);
        expect(one.signedUp.at(-1)).toMatchObject({ at: DEFAULT_ENDPOINT, list: "" });
    });

    it("is asked about with those of its own folder in mind, where there are two lists", async () => {
        const one = await another();
        await one.run(UAT, "--list", pageOf());
        await folderOf(WORKER, one.alike).run("amy.example", "zoe.example");
        await one.watched(["y"], EVE);
        expect(one.questions[0]).toContain(`One private link opens your other websites: ${ANA}, ${BEN} and ${UAT}.`);
        expect(one.signedUp.at(-1)).toMatchObject({ site: `https://${EVE}`, list: FIRST_LIST });
    });

    it("is signed up by itself where nobody looks on", async () => {
        const one = await another();
        const { code } = await one.run(EVE);
        expect([code, one.questions]).toEqual([0, []]);
        expect(one.signedUp.at(-1)).toMatchObject({ site: `https://${EVE}`, list: "" });
        expect(notedOf(one)[EVE]).toBeUndefined();
    });

    it("is not asked about where there are two lists: one may be another client's", async () => {
        const one = await another();
        await folderOf(WORKER, one.alike).run(UAT, "zoe.example");
        expect(one.lists.size).toBe(2);
        await one.watched(["y"], EVE);
        expect(one.questions.filter((question) => question.includes("there as well"))).toEqual([]);
        expect(one.signedUp.at(-1)?.list).toBe("");
    });

    it("is asked about in any language", async () => {
        const one = await another({ "manage.py": "", "requirements.txt": "Django==5.2\ngunicorn\n" });
        const { said } = await one.watched(["y"], EVE);
        expect(said).toContain(`It is on your list, with ${ANA} and ${BEN}.`);
        expect(one.signedUp.at(-1)?.list).toBe(FIRST_LIST);
    });
});

describe("--list", () => {
    const LIST = { at: DEFAULT_ENDPOINT, isHeard: true, watchFirst: true };
    /** A folder on a computer that knows of no list, while one is kept at the service with a website on it. */
    async function withList(files: Record<string, string> = WORKER) {
        const one = folderOf(files);
        one.lists.set("cg_0e", { ...LIST });
        one.signedUp.push({ site: `https://${ANA}`, key: "cd_0", at: DEFAULT_ENDPOINT, owner: "co_0", list: "cg_0e" });
        return one;
    }
    const PAGE = pageOf("cg_0e");

    it.each([
        ["a Worker", WORKER],
        ["Python", PYTHON],
        ["Next.js", { "package.json": JSON.stringify({ name: "shop", scripts: { build: "next build" }, dependencies: { next: "16.2.7" } }), "app/layout.tsx": "export default function Layout({ children }) { return <html><body>{children}</body></html>; }" }],
    ])("signs a website up onto the list that its owner has named: %s", async (_, files) => {
        const one = await withList(files);
        const { code, said } = await one.run(EVE, "--list", PAGE);
        expect(code, said).toBe(0);
        expect(one.signedUp.at(-1)).toMatchObject({ site: `https://${EVE}`, list: "cg_0e" });
        // What a script says goes into some log, and the names of the others have no place there.
        expect(said).toContain("It is on your list, with 1 other website. Messages about it go where you chose there. It only watches at first, as you chose there.");
        expect(said).not.toContain(ANA);
        expect(notedOf(one)).toEqual({ [EVE]: PAGE });
    });

    it("is not said to have worked where the service does not say so", async () => {
        const one = await withList(PYTHON);
        one.instead.set("/v1/sites", () => Response.json({ site: `https://${EVE}`, siteKey: "cd_9", ownerUrl: `${DEFAULT_ENDPOINT}/s/co_9`, endpoint: DEFAULT_ENDPOINT, package: "@cantic/maze" }));
        const { said } = await one.run(EVE, "--list", PAGE);
        expect(said).not.toContain("It is on your list");
        expect(notedOf(one)).toEqual({ [EVE]: undefined });
    });

    it("says to whoever looks on which others are on it", async () => {
        const one = await withList();
        expect((await one.watched([], EVE, "--list", PAGE)).said).toContain(`It is on your list, with ${ANA}. Messages`);
        expect(wanted(one), "and asks nothing: they have named both").toEqual([]);
    });

    it("signs several up onto it", async () => {
        const one = await withList();
        const { said } = await one.run(BEN, EVE, "--list", PAGE);
        expect(one.on("cg_0e").map(({ site }) => site)).toEqual(at(ANA, BEN, EVE));
        expect(one.lists.size, "and no other one is made").toBe(1);
        expect(said).toContain(`Your private page for all your websites. Keep this link to yourself:\n  ${PAGE}`);
    });

    it("stops where that link opens nothing any more, and nobody is signed up", async () => {
        const one = await withList();
        const { code, said } = await one.run(EVE, "--list", pageOf("cg_0f"));
        expect([code, said]).toEqual([1, "Stopped: The link for all your websites does not work any more. Use the newest one. Nothing was changed."]);
        expect(one.signedUp).toHaveLength(1);
    });

    it("says where the right link is to whoever gives the one of a website, or something else", async () => {
        const one = await withList();
        expect((await one.run(EVE, "--list", `${DEFAULT_ENDPOINT}/s/co_0`)).said).toContain(`That is the private link of one website. The one for all of them begins with ${DEFAULT_ENDPOINT}/a/`);
        expect((await one.run(EVE, "--list", "my list")).said).toContain("That is no private link for all your websites.");
        expect([one.asked, one.signedUp.length]).toEqual([[], 1]);
    });

    it.each([
        ["a Worker", WORKER],
        ["WordPress", { "wp-config.php": "<?php" }],
    ])("goes to the service that the list is kept at, and to no other: %s", async (_, files) => {
        const own = "https://maze.own.example";
        const one = folderOf(files);
        one.lists.set("cg_0e", { ...LIST, at: own });
        expect((await one.run(EVE, "--list", `${own}/a/cg_0e`, "--endpoint", DEFAULT_ENDPOINT)).said).toContain(`That list is kept at ${own}, and not at ${DEFAULT_ENDPOINT}.`);
        expect(one.asked).toEqual([]);
        await one.run(EVE, "--list", `${own}/a/cg_0e`);
        expect(one.signedUp).toMatchObject([{ site: `https://${EVE}`, at: own, list: "cg_0e" }]);
        expect(new Set(one.asked.map((asked) => asked.at))).toEqual(new Set([own]));
    });

    it("leaves a website's key with the service that it was signed up at", async () => {
        const own = "https://maze.own.example";
        const one = folderOf(WORKER);
        one.lists.set("cg_0e", { ...LIST, at: own });
        await one.run(EVE);
        one.asked.length = 0;
        const { said } = await one.run(EVE, "--list", `${own}/a/cg_0e`);
        expect(one.asked.filter((asked) => asked.at === own && /c[do]_/.test(JSON.stringify(asked)))).toEqual([]);
        expect(said).toContain("so it could not be put on your list");
    });

    it("says every link where none can be kept, as in a container", async () => {
        const one = await withList();
        one.around.home = "";
        const { said } = await one.run(BEN, EVE, "--list", PAGE);
        expect(said).toContain(`Each has a link of its own as well, which is only told once: save them now. Keep them to yourself too:\n  ${BEN}  ${DEFAULT_ENDPOINT}/s/co_2\n  ${EVE}`);
    });

    it.each([
        ["a Worker", WORKER],
        ["Python", PYTHON],
        ["WordPress", { "wp-config.php": "<?php" }],
    ])("puts a website on it that is signed up already, by its own private link: %s", async (_, files) => {
        const one = await withList(files);
        await one.run(EVE);
        expect(one.signedUp).toHaveLength(2);
        const { said } = await one.run(EVE, "--list", PAGE);
        expect(said).toContain(`${EVE} is on your list now.`);
        expect(one.on("cg_0e").map(({ site }) => site)).toEqual(at(ANA, EVE));
        expect(notedOf(one)).toEqual({ [EVE]: PAGE });
        expect(one.signedUp).toHaveLength(2);
    });

    describe("without an address, where only this computer says which websites a folder holds", () => {
        const LINE = (those: string, names: string, [which, them] = ["those websites", "them"]) => `This folder was set up for ${names} on this computer, but nothing in it says so. If it still holds ${which}, name ${them}:\n  npx @cantic/maze@latest ${those} --list <link>\nIf it holds another one by now, name that one. Nothing was changed.`;
        /** A Worker's two, which its keys only tell apart at Cloudflare. */
        async function two() {
            const one = await withList();
            await one.run(BEN, EVE);
            fromBefore({ ...one, lists: new Map(), signedUp: one.signedUp.slice(1) });
            one.asked.length = 0;
            return one;
        }

        it("asks their owner whether those are meant, and puts them on it", async () => {
            const one = await two();
            const { code, said } = await one.watched(["y"], "update", "--list", PAGE);
            expect(one.questions).toEqual([`\nThis folder was set up for ${BEN} and ${EVE}.\nPut them on your list, with ${ANA}? Messages about them then go where theirs go.\ny for yes, or just Enter for no: `]);
            expect([code, on(one, "cg_0e")]).toEqual([0, [ANA, BEN, EVE]]);
            expect(said).toContain(`${BEN} and ${EVE} are on your list now.\n${EVE} and ${BEN} only watch at first, as you chose on the page for all your websites.`);
        });

        it.each([
            ["after a no", [""]],
            ["where nobody answers", [null]],
            ["where nobody looks on", undefined],
        ])("stops, and changes nothing: %s", async (_, says) => {
            const one = await two();
            const { code, said } = await (says === undefined ? one.run("update", "--list", PAGE) : one.watched(says, "update", "--list", PAGE));
            expect([code, on(one, "cg_0e")]).toEqual([1, [ANA]]);
            expect(said).toContain(LINE(`${BEN} ${EVE}`, `${BEN} and ${EVE}`));
            expect(one.asked.map(({ path }) => path), "the service was only asked about the list, and where these are by now").toEqual(["/v1/group", "/v1/groups/of"]);
            // Whoever does what it says gets what they wanted.
            await one.run(BEN, EVE, "--list", PAGE);
            expect(on(one, "cg_0e")).toEqual([ANA, BEN, EVE]);
            expect(one.signedUp).toHaveLength(3);
        });

        // The folder has the name of the one before, and by now another client's website.
        it.each([
            ["Express", EXPRESS],
            ["Python", PYTHON],
        ])("does so for a single one, too: %s", async (_, files) => {
            const one = folderOf(files);
            onThePage(one, "cg_0c");
            await one.run(ANA);
            for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(one.dir, name), text);
            fs.readdirSync(one.dir).filter((name) => !(name in files)).forEach((name) => fs.rmSync(path.join(one.dir, name), { recursive: true }));
            const { code, said } = await one.run("init", "--list", pageOf("cg_0c"));
            expect([code, on(one, "cg_0c")]).toEqual([1, [OTHER]]);
            expect(said).toContain(LINE(ANA, ANA, ["that website", "it"]));
            expect(Object.fromEntries(fs.readdirSync(one.dir).map((name) => [name, fs.readFileSync(path.join(one.dir, name), "utf8")])), "and nothing of hers is in that code").toEqual(files);
            // Without a list it goes on, as it always did, and says which website that is.
            expect((await one.run("init")).said).toContain(`This folder was set up for ${ANA} on this computer. Going on with the ${files === PYTHON ? "number" : "key"} it has. If it holds another website by now, name that one: npx @cantic/maze@latest yourwebsite.com`);
        });
    });

    it("takes only those along that are named with it", async () => {
        const one = await withList();
        await one.run(BEN, UAT);
        fromBefore({ ...one, lists: new Map(), signedUp: one.signedUp.slice(1) });
        await one.run(EVE, "--list", PAGE);
        expect(on(one, "cg_0e")).toEqual([ANA, EVE]);
        await one.run(EVE, BEN, "--list", PAGE);
        expect(on(one, "cg_0e")).toEqual([ANA, BEN, EVE]);
        expect(notedOf(one)).toEqual({ [BEN]: PAGE, [UAT]: undefined, [EVE]: PAGE });
    });

    it("puts one back that was taken off it, whatever this computer has noted", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        one.signedUp[0].list = "";
        await one.run("update", ANA, "--list", pageOf());
        expect(on(one)).toEqual([ANA, BEN]);
    });

    it("leaves one where it is that is on another list", async () => {
        const one = await withList();
        await one.run(EVE);
        one.signedUp[1].list = "cg_0f";
        const { code, said } = await one.run(EVE, "--list", PAGE);
        expect([code, one.signedUp[1].list]).toEqual([0, "cg_0f"]);
        expect(said).toContain(`${EVE} is on another list, and stays there.`);
        expect(said).not.toContain("is on your list now");
    });

    it("says what to do where no private link of the website's own is known here, or none that still opens it", async () => {
        const one = await withList();
        one.signedUp.push({ site: `https://${EVE}`, key: "cd_7", at: DEFAULT_ENDPOINT, owner: "co_7", list: "" });
        const PASTE = 'so it could not be put on your list. Paste the newest one there, under "Add a website".';
        expect((await one.run("--key", "cd_7", "--list", PAGE)).said).toContain(`There is no private link on this computer that opens the page of ${EVE}, ${PASTE}`);
        await one.run(BEN);
        one.signedUp.at(-1)!.owner = "co_renewed";
        expect((await one.run(BEN, "--list", PAGE)).said).toContain(`There is no private link on this computer that opens the page of ${BEN}, ${PASTE}`);
        expect(one.on("cg_0e").map(({ site }) => site)).toEqual(at(ANA));
    });

    it("is not looked at where nothing is to be sent", async () => {
        const one = await withList();
        const { code, said } = await one.run(EVE, "--list", PAGE, "--dry-run");
        expect([code, one.asked]).toEqual([0, []]);
        expect(said).toContain("nothing was sent anywhere");
    });

    it("goes with nothing else", () => {
        expect(() => parse(["alone", "--list", PAGE])).toThrow("With alone nobody is signed up, so it takes no list.");
        expect(() => parse(["server", "shop.com", "--list", PAGE])).toThrow("On a server others could read the list's private link while this runs.");
        for (const command of ["check", "remove", "demo"]) {
            expect(() => parse([command, "--list", PAGE]), command).toThrow("--list goes with setting a website up, with update, or with open.");
        }
        expect(() => parse(["open", "shop.com", "--list", PAGE])).toThrow("With --list the page for all your websites is opened, so it takes no address.");
        for (const args of [["shop.com"], ["update"], ["open"]]) {
            expect(parse([...args, "--list", PAGE]).list).toBe(PAGE);
        }
    });

    describe("is never passed over without a word", () => {
        it("where there is nothing behind it, as with a variable that is not set", () => {
            for (const nothing of ["", "  "]) {
                expect(() => parse([ANA, "--list", nothing])).toThrow("--list needs a value, and this one is empty");
            }
        });

        it("where an address is missing, and nobody can be asked for it", async () => {
            const one = folderOf(EXPRESS);
            onThePage(one, "cg_0c");
            expect((await one.run("init", "--list", pageOf("cg_0c"))).said).toContain("Stopped: Give your website's address: npx @cantic/maze@latest yourwebsite.com --list <link>");
            expect((await one.run("init")).said).toMatch(/Give your website's address: npx @cantic\/maze@latest yourwebsite\.com$/);
        });

        it.each([
            ["a Worker", WORKER],
            ["Express", EXPRESS],
            ["a container with Python", { ...PYTHON, Dockerfile: 'FROM python:3.13\nCOPY . .\nEXPOSE 8000\nCMD ["gunicorn", "shop.wsgi", "--bind", "0.0.0.0:8000"]\n' }],
        ])("where the website guards by itself: %s", async (_, files) => {
            const one = folderOf(files);
            onThePage(one, "cg_0c");
            await one.run("alone");
            for (const command of ["init", "update"]) {
                const { code, said } = await one.run(command, "--list", pageOf("cg_0c"));
                expect([code, one.signedUp.length]).toEqual([1, 1]);
                expect(said).toContain("This website guards by itself and is signed up nowhere, so it can be on no list. To sign it up, and onto yours, name it:\n  npx @cantic/maze@latest yourwebsite.com --list <link>\nNothing was changed.");
            }
        });
    });
});

describe("a private link", () => {
    it("is read however somebody copied it", () => {
        const own = "https://maze.own.example:8443";
        for (const [typed, endpoint] of [
            [pageOf("cg_0a1b"), DEFAULT_ENDPOINT],
            [` ${pageOf("cg_0a1b")}/ `, DEFAULT_ENDPOINT],
            [`${pageOf("cg_0a1b")}?settings#x`, DEFAULT_ENDPOINT],
            ["cg_0a1b", DEFAULT_ENDPOINT],
            [`${DEFAULT_ENDPOINT}/s/cg_0a1b_cs_${"0".repeat(32)}`, DEFAULT_ENDPOINT],
            [`${own}/a/cg_0A1B`, own],
        ]) {
            expect(listIn(typed, DEFAULT_ENDPOINT), typed).toEqual({ endpoint, token: "cg_0a1b" });
        }
        for (const typed of ["", "co_0a1b", `${DEFAULT_ENDPOINT}/s/co_0a1b`, `${DEFAULT_ENDPOINT}/a/`, "cg_", "cg_xyz", "https://[/a/cg_0a", `${pageOf("cg_0a1b")} and more`]) {
            expect(listIn(typed, DEFAULT_ENDPOINT), typed).toBeNull();
        }
        expect(listPage({ endpoint: own, token: "cg_0a" })).toBe(`${own}/a/cg_0a`);
    });

    it("is sent to nobody but the service that it belongs to, and to nobody whom that sends somebody on to", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await one.run(ANA, UAT);
        await one.run("open");
        const private_ = one.asked.filter(({ auth, body }) => /c[go]_/.test(`${auth} ${JSON.stringify(body)}`));
        expect(new Set(private_.map(({ path }) => path))).toEqual(new Set(["/v1/groups", "/v1/groups/of", "/v1/group", "/v1/sites"]));
        expect(private_.every((asked) => asked.at === DEFAULT_ENDPOINT && asked.redirect === "error")).toBe(true);
    });
});

it("a private link goes nowhere else, also where somebody sends everybody on who asks for the service", async () => {
    const came: string[] = [];
    const listening = async (answer: http.RequestListener) => {
        const server = http.createServer(answer);
        await new Promise<void>((resolve) => void server.listen(0, "127.0.0.1", resolve));
        return { server, at: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
    };
    const other = await listening((request, response) => {
        came.push(`${request.method} ${request.url}`);
        request.resume().on("end", () => response.end("{}"));
    });
    const sendsOn = await listening((request, response) => void response.writeHead(307, { location: `${other.at}${request.url}` }).end());
    const list = { endpoint: sendsOn.at, token: "cg_0123" };
    const asked = [lookAtList(fetch, list), onWhich(fetch, sendsOn.at, ["co_0123"]), bringTo(fetch, sendsOn.at, list, ["co_0123"]), bringTo(fetch, sendsOn.at, null, ["co_0123"]), enroll(fetch, sendsOn.at, ANA, list)];
    for (const one of asked) await expect(one).rejects.toThrow("could not be reached");
    expect(came).toEqual([]);
    [other, sendsOn].forEach(({ server }) => server.close());
});

describe("what the service says", () => {
    const LIST = { endpoint: DEFAULT_ENDPOINT, token: `cg_${"0a1b".repeat(16)}` };
    const answering = (body: unknown, status = 200) => (async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })) as typeof fetch;

    it("is asked for five hundred websites at a time, and comes back in the same order", async () => {
        const asked: number[] = [];
        const doFetch = (async (_: string, { body }: { body: string }) => {
            const { owners } = JSON.parse(body) as { owners: string[] };
            asked.push(owners.length);
            return Response.json({ websites: owners.map((link) => (link === "co_7" ? null : { site: `https://${link}.example`, list: "" })) });
        }) as unknown as typeof fetch;
        const links = Array.from({ length: 1_001 }, (_, nth) => `co_${nth}`);
        const all = await onWhich(doFetch, DEFAULT_ENDPOINT, links);
        expect(asked).toEqual([500, 500, 1]);
        expect(all.map((one) => one?.site)).toEqual(links.map((link) => (link === "co_7" ? undefined : `https://${link}.example`)));
    });

    it("counts for nothing where it is no answer to what was asked", async () => {
        for (const body of [{}, { websites: [] }, { websites: "x" }, [], "null", "<html>Sign in</html>"]) {
            await expect(onWhich(answering(body), DEFAULT_ENDPOINT, ["co_1"]), JSON.stringify(body)).rejects.toThrow(/something else/i);
        }
        for (const body of [{}, { websites: [] }, { alerts: { on: false } }, "<html>Sign in</html>"]) {
            await expect(lookAtList(answering(body), LIST), JSON.stringify(body)).rejects.toThrow(/something else/i);
        }
        for (const body of [{}, { path: "/a/cg_0a" }, "<html>Sign in</html>"]) {
            await expect(bringTo(answering(body), DEFAULT_ENDPOINT, null, ["co_1"]), JSON.stringify(body)).rejects.toThrow(/something else/i);
        }
    });

    it("is that a list is gone only where it says so itself", async () => {
        expect(await lookAtList(answering({ error: "no such list" }, 401), LIST)).toBeNull();
        // Somebody in between may want a password, too.
        await expect(lookAtList(answering("<h1>401</h1>", 401), LIST)).rejects.toThrow("401");
    });

    it("names a list by a mark that opens nothing", () => {
        // The service has to make the same one: its tests hold this one, too.
        expect(listMark(LIST)).toBe("f57b008ff39cb23b8f2a5d7b5a7742be");
        expect(listMark(LIST)).not.toContain(LIST.token.slice(3));
        expect(listMark({ ...LIST, token: `cg_${"0a1c".repeat(16)}` })).not.toBe(listMark(LIST));
    });
});
