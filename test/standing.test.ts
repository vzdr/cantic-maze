// What has changed at the service since a website was set up on this computer: its address, its list, or that it is there at all. The service is asked, and no old note decides (lists.ts, cli.ts).

import * as fs from "node:fs";
import * as path from "node:path";

import { describe, expect, it } from "vitest";

import { DEFAULT_ENDPOINT } from "../src/core.js";
import { numberOf } from "../src/kept.js";
import { EXPRESS, FIRST_LIST, folderOf, fromBefore, keptOf, notedOf, on, onThePage, OTHER, pageOf, PYTHON, WORKER, worker } from "./worker.js";

const [ANA, ANA2, ANA3, BEN, BEN2, CLEO, CLEO2, EVE] = ["www.ana.example", "app.ana.example", "test.ana.example", "shop.ben.example", "uat.ben.example", "www.cleo.example", "app.cleo.example", "eve.example"];
const NPX = "npx @cantic/maze@latest";
type One = ReturnType<typeof worker>;
/** Each run of the installer is a program of its own: what one was told of an address is not known to the next. */
const anew = ({ around }: Pick<One, "around">) => void (around.known = undefined);
const sitesAt = ({ signedUp }: Pick<One, "signedUp">) => signedUp.map(({ site }) => site);
/** So many websites, by name. */
const shops = (count: number) => Array.from({ length: count }, (_, nth) => `shop-${nth}.example`);
/** As it is kept where the website had no certificate yet when it was signed up. */
function withoutHTTPS(one: Pick<One, "keptFile">, name: string) {
    fs.writeFileSync(one.keptFile, fs.readFileSync(one.keptFile, "utf8").replace(`"https://${name}"`, `"http://${name}"`));
    expect(keptOf(one).some(({ site }) => site === `http://${name}`)).toBe(true);
}
/** The same service, seen from another computer. */
const elsewhere = (one: Pick<One, "dir" | "alike">) => ({ home: path.join(`${one.dir}-home`, "another", "cantic-maze"), service: one.alike.service });

describe("a website that has another address at the service by now", () => {
    /** A Worker's two. The first one sends its visitors on to its name with "www." since, and its owner may have said so on its page. */
    async function moved(isSaid: boolean) {
        const sendsOn: Record<string, string> = {};
        const one = worker(sendsOn);
        await one.run("ana.example", BEN);
        sendsOn["ana.example"] = ANA;
        if (isSaid) one.signedUp[0].site = `https://${ANA}`;
        anew(one);
        return one;
    }

    it.each([["the old one", "ana.example"], ["the new one", ANA]])("keeps its key where one more is named with it, by %s", async (_, typed) => {
        const one = await moved(true);
        const { said } = await one.run(typed, BEN, EVE);
        expect(sitesAt(one)).toEqual([`https://${ANA}`, `https://${BEN}`, `https://${EVE}`]);
        expect(one.pasted(said)).toBe(`${ANA}=cd_1,${BEN}=cd_2,${EVE}=cd_3`);
        expect(said).not.toContain("sends its visitors on");
        expect(notedOf(one)).toHaveProperty([ANA]);
    });

    it.each([["the old one", "ana.example"], ["the new one", ANA]])("keeps it also where its owner has not said so yet, and hears what to press: %s", async (_, typed) => {
        const one = await moved(false);
        const { said } = await one.run(typed, BEN);
        expect(sitesAt(one)).toEqual(["https://ana.example", `https://${BEN}`]);
        expect(one.pasted(said)).toBe(`ana.example=cd_1,${BEN}=cd_2`);
        expect(said).toContain(`STEPS LEFT:\n  1. ana.example sends its visitors on to ${ANA} by now. Open its page, press "Use ${ANA}" there, and run this line again:\n       ${NPX} open ana.example`);
    });

    it("keeps it where it has a certificate since, whoever types https:// in front", async () => {
        const one = worker();
        await one.run("ana.example", BEN);
        // The service follows a website there by itself.
        withoutHTTPS(one, "ana.example");
        anew(one);
        const { said } = await one.run("https://ana.example", `https://${BEN}`, `https://${EVE}`);
        expect(sitesAt(one)).toEqual(["https://ana.example", `https://${BEN}`, `https://${EVE}`]);
        expect(said).not.toContain("sends its visitors on");
    });

    it.each([["Express", EXPRESS], ["Python", PYTHON], ["WordPress", { "wp-config.php": "<?php" }]])("keeps it in a folder of its own: %s", async (_, files) => {
        for (const isSaid of [true, false]) {
            const sendsOn: Record<string, string> = {};
            const one = worker(sendsOn, files);
            Object.keys(WORKER).filter((name) => !(name in files)).forEach((name) => fs.rmSync(path.join(one.dir, name)));
            await one.run("ana.example");
            sendsOn["ana.example"] = ANA;
            if (isSaid) one.signedUp[0].site = `https://${ANA}`;
            anew(one);
            const { said } = await one.run(ANA);
            expect(one.signedUp, said).toHaveLength(1);
            expect(said).not.toMatch(/Signed up|signed up now/);
        }
    });

    it("is opened by the address that its page shows, and by the one from before", async () => {
        const one = worker();
        await one.run("ana.example", BEN);
        one.signedUp[0].site = `https://${ANA}`;
        for (const name of [ANA, "ana.example"]) {
            const other = folderOf({}, one.alike);
            expect((await other.run("open", name)).code, name).toBe(0);
            expect(other.opened).toEqual([`${DEFAULT_ENDPOINT}/s/co_1`]);
        }
        expect((await folderOf({}, one.alike).run("open", CLEO)).said).toContain(`The private page of ${CLEO} was not made on this computer.`);
    });

    it("is another website where neither leads to the other", async () => {
        const one = worker();
        await one.run("ana.example", BEN);
        await one.run(ANA, BEN);
        expect(sitesAt(one)).toEqual(["https://ana.example", `https://${BEN}`, `https://${ANA}`]);
    });
});

describe("a website that the service has no more", () => {
    it.each([["Express", EXPRESS], ["Python", PYTHON], ["WordPress", { "wp-config.php": "<?php" }]])("is signed up once more, and its owner hears that: %s", async (_, files) => {
        for (const list of [[], ["--list", pageOf("cg_0c")]]) {
            const one = folderOf(files);
            onThePage(one, "cg_0c");
            await one.run(EVE, ...list);
            one.gone.add(one.signedUp[1].key);
            one.signedUp[1].list = "";
            const { code, said } = await one.run(EVE, ...list);
            expect(code, said).toBe(0);
            expect(said).toContain(`${EVE} was taken off the service in the meantime. It is signed up once more, and gets a new key and a new page.`);
            expect(said).not.toMatch(/Paste the newest one there|with the key it has|with the number it has|signed up already/);
            expect(one.signedUp).toHaveLength(3);
            expect(keptOf(one).map(({ siteKey }) => siteKey), "and the dead key is not kept").toEqual(["cd_3"]);
            expect(on(one, "cg_0c")).toEqual(list.length === 0 ? [OTHER] : [OTHER, EVE]);
        }
    });

    it("has its new number in the code, and no step to take the old one out", async () => {
        const one = folderOf(EXPRESS);
        await one.run(EVE);
        const code = () => fs.readdirSync(one.dir).filter((name) => /\.(?:js|json)$/.test(name)).map((name) => fs.readFileSync(path.join(one.dir, name), "utf8")).join("\n");
        expect(code()).toContain(numberOf("cd_1"));
        one.gone.add("cd_1");
        // As the plugin says in the website's log.
        await one.run();
        expect([code().includes(numberOf("cd_2")), code().includes(numberOf("cd_1"))]).toEqual([true, false]);
    });

    it.each([["Express", EXPRESS], ["Python", PYTHON]])("is not signed up by an update, which says how: %s", async (_, files) => {
        const one = folderOf({ ...files, ...(files === PYTHON ? { Dockerfile: 'FROM python:3.13\nCOPY . .\nEXPOSE 8000\nCMD ["gunicorn", "shop.wsgi", "--bind", "0.0.0.0:8000"]\n' } : {}) });
        await one.run(EVE);
        one.gone.add("cd_1");
        const { code, said } = await one.run("update");
        expect([code, one.signedUp.length]).toEqual([0, 1]);
        expect(said).toContain(`It was taken off the service in the meantime, so nobody hears of attackers there any more. To sign it up once more: ${NPX} ${EVE}`);
    });

    it("is not signed up once more with a list, where only this computer says that the folder is still its own", async () => {
        const one = folderOf(EXPRESS);
        onThePage(one, "cg_0c");
        await one.run(ANA);
        for (const [name, text] of Object.entries(EXPRESS)) fs.writeFileSync(path.join(one.dir, name), text);
        fs.readdirSync(one.dir).filter((name) => !(name in EXPRESS)).forEach((name) => fs.rmSync(path.join(one.dir, name), { recursive: true }));
        one.gone.add(one.signedUp[1].key);
        const { code, said } = await one.run("init", "--list", pageOf("cg_0c"));
        expect([code, one.signedUp.length]).toEqual([1, 2]);
        expect(said).toContain("If it holds another one by now, name that one. Nothing was changed.");
        // Without a list it is, and its owner hears how to say that it is another one.
        expect((await one.run("init")).said).toContain(`It is signed up once more, and gets a new key and a new page. If this folder holds another website by now, name that one: ${NPX} yourwebsite.com`);
    });

    it("is not taken for gone where somebody in between says no, such as a sign-in", async () => {
        const own = "https://maze.own.example";
        const noes = [() => new Response("<html>Sign in</html>", { status: 401, headers: { "content-type": "text/html" } }), () => Response.json({ error: "unauthorized" }, { status: 401 })];
        for (const [files, sites] of [[WORKER, [ANA, BEN]], [EXPRESS, [ANA]], [PYTHON, [ANA]]] as const) {
            for (const no of noes) {
                const one = folderOf(files);
                await one.run(...sites, "--endpoint", own);
                const before = keptOf(one).map(({ ownerUrl }) => ownerUrl);
                for (const at of ["/v1/known/0", "/v1/sites", "/v1/groups/of", "/v1/group", "/v1/check"]) one.instead.set(at, no);
                const { said } = await one.run(...sites, "--endpoint", own);
                expect(said).not.toContain("was taken off the service");
                expect(keptOf(one).map(({ ownerUrl }) => ownerUrl), "the private links are still here").toEqual(before);
            }
        }
    });

    it("has its private link kept until it has a new one", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        one.gone.add("cd_1");
        one.instead.set("/v1/sites", () => Response.json({ error: "That was a lot of websites. Try again in an hour." }, { status: 429 }));
        expect((await one.run(ANA, BEN)).code).toBe(1);
        expect(keptOf(one).map(({ siteKey }) => siteKey).sort()).toEqual(["cd_1", "cd_2"]);
    });
});

describe("an old note", () => {
    it("does not put a new website on the list that the one named with it was taken off, while the service does not say so", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        one.signedUp[0].list = "";
        one.instead.set("/v1/groups/of", () => Response.json({ error: "away" }, { status: 502 }));
        await one.run(ANA, EVE);
        expect(on(one)).toEqual([BEN]);
        expect(one.signedUp.at(-1)).toMatchObject({ site: `https://${EVE}`, list: "" });
    });

    it("does not put one there that was signed up before, either", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        await one.run(EVE);
        one.signedUp[0].list = "";
        one.instead.set("/v1/groups/of", () => Response.json({ error: "away" }, { status: 502 }));
        await one.run(ANA, EVE);
        expect(on(one)).toEqual([BEN]);
    });
});

describe("on a second computer", () => {
    it("a Worker's websites that are on the named list are not signed up once more", async () => {
        const one = worker();
        onThePage(one, "cg_0c");
        await one.run(ANA, BEN, "--list", pageOf("cg_0c"));
        const other = worker({}, WORKER, elsewhere(one));
        const { code, said } = await other.run(ANA, BEN, EVE, "--list", pageOf("cg_0c"));
        expect([code, on(one, "cg_0c")]).toEqual([1, [OTHER, ANA, BEN]]);
        expect(said).toContain(
            `Stopped: ${ANA} and ${BEN} are on your list already, and their keys are not in this folder. What you paste into the Worker has to hold all keys at once, so run this line on the computer that has them. If there is none any more, remove them on their pages first: then they get new keys here. Nothing was changed, and nobody was signed up.`,
        );
        // The new one alone goes there.
        await other.run(EVE, "--list", pageOf("cg_0c"));
        expect(on(one, "cg_0c")).toEqual([OTHER, ANA, BEN, EVE]);
    });

    it.each([["Express", EXPRESS], ["Python", PYTHON]])("nor is one in a folder of its own whose code does not say which one it is: %s", async (_, files) => {
        const one = folderOf(files);
        onThePage(one, "cg_0c");
        const { code, said } = await one.run(OTHER, "--list", pageOf("cg_0c"));
        expect([code, one.signedUp.length]).toEqual([1, 1]);
        expect(said).toContain(`Stopped: ${OTHER} is on your list already, and its key is not in this folder. Open its page there: it has the line for this folder. Nothing was changed, and nobody was signed up.`);
    });

    it.each([["by its address", [EVE]], ["by an update", ["update"]]])("one whose code says which one it is is known to be on the list: %s", async (_, words) => {
        const one = folderOf(EXPRESS);
        onThePage(one, "cg_0c");
        await one.run(EVE, "--list", pageOf("cg_0c"));
        const files = Object.fromEntries(["package.json", "server.js"].map((name) => [name, fs.readFileSync(path.join(one.dir, name), "utf8")]));
        const other = folderOf(files, elsewhere(one));
        const { code, said } = await other.run(...words, "--list", pageOf("cg_0c"));
        expect([code, on(one, "cg_0c")]).toEqual([0, [OTHER, EVE]]);
        expect(said).toContain(`${EVE} is on your list already.`);
        expect(said).not.toContain("could not be put on your list");
    });
});

describe("open, where there are several lists", () => {
    it("names each of them with its websites, and those that are on none", async () => {
        const ana = worker();
        await ana.run(ANA, ANA2);
        await folderOf(WORKER, ana.alike).run(BEN, BEN2);
        await folderOf(WORKER, ana.alike).run(EVE);
        const [first, second] = [...ana.lists.keys()].map(pageOf);
        const other = folderOf({}, ana.alike);
        const { code, said } = await other.run("open");
        expect([code, other.opened]).toEqual([0, []]);
        expect(said).toBe(
            `You have 2 lists. Each link opens the page for the websites on it. Keep them to yourself:\n  ${second}  ${BEN2} and ${BEN}\n  ${first}  ${ANA2} and ${ANA}\nOn none of these: ${EVE}. To open the page of one:\n  ${NPX} open ${EVE}`,
        );
    });

    it("opens the one whose link is here, and names the websites that are not on it", async () => {
        const one = worker();
        await one.run(...shops(12));
        // One of them was put on another list on its page.
        one.signedUp[3].list = "cg_hidden";
        const { code, said } = await one.run("open");
        expect([code, one.opened]).toEqual([0, [pageOf()]]);
        expect(said).toContain(`Not on it: shop-3.example. To open the page of one:\n  ${NPX} open shop-3.example`);
    });

    it("says how to get at them where none of their links is here, and opens no dozen windows", async () => {
        const one = worker();
        await one.run(...shops(12));
        one.lists.clear();
        for (const [nth, website] of one.signedUp.entries()) website.list = nth < 6 ? "cg_one" : "cg_two";
        const { said } = await one.run("open");
        expect(one.opened).toEqual([]);
        expect(said).toContain(`and 9 more are on several lists, and this computer does not have their newest private links. With one of them, this opens that page, and remembers the link:\n  ${NPX} open --list <link>\nDoes nobody have it? Then open the page of one of these websites, press "All websites", and make a new one:\n  ${NPX} open shop-`);
        expect(said).toContain(`These are the private pages of 12 websites. Keep the links to yourself:\n`);
        expect(said).toContain(`  ${DEFAULT_ENDPOINT}/s/co_12`);
    });
});

describe("a Worker's folder with two lists", () => {
    async function both() {
        const one = worker();
        await one.run(ANA, ANA2);
        await one.watched(["n"], BEN, BEN2);
        const [a, b] = [...one.lists.keys()];
        expect([on(one, a), on(one, b)]).toEqual([[ANA, ANA2], [BEN, BEN2]]);
        return { one, a, b };
    }

    it("shows the page of the list that one more goes on with the one that it is named with, and nothing of the other one's", async () => {
        const { one, a, b } = await both();
        const { said } = await one.run(ANA3, ANA);
        expect(on(one, a)).toEqual([ANA, ANA2, ANA3]);
        expect(said).toContain(`Your private page for all your websites. Keep this link to yourself:\n  ${pageOf(a)}`);
        expect(said.split("STEPS LEFT:")[0]).not.toMatch(new RegExp(`${b}|Not on it|have pages of their own`));
        // What goes into the Worker has all of them in it all the same.
        expect(one.pasted(said).split(",").map((entry) => entry.split("=")[0])).toEqual([ANA, ANA2, BEN, BEN2, ANA3]);
    });

    it("says so once where that one's list has got a new link since", async () => {
        const { one, b } = await both();
        one.signedUp.filter(({ list }) => list === b).forEach((website) => (website.list = "cg_renewed"));
        one.lists.delete(b);
        const { said } = await one.run(BEN, EVE);
        expect(one.signedUp.at(-1)).toMatchObject({ list: "" });
        expect(said.match(/does not have its newest private link/g)).toHaveLength(1);
        expect(said).toContain(`With it, this puts ${EVE} there as well:\n  ${NPX} ${EVE} --list <link>`);
    });

    it("gives two new ones that are named together a list of their own", async () => {
        const { one, a, b } = await both();
        const { said } = await one.run(CLEO, CLEO2);
        const made = [...one.lists.keys()].at(-1)!;
        expect([a, b]).not.toContain(made);
        expect([on(one, a), on(one, b), on(one, made)]).toEqual([[ANA, ANA2], [BEN, BEN2], [CLEO, CLEO2]]);
        expect(said).toContain(pageOf(made));
    });

    it("says what to type for one that is named with websites of both", async () => {
        const { one } = await both();
        const { said } = await one.run(ANA, BEN, EVE);
        expect(one.signedUp.at(-1)).toMatchObject({ list: "" });
        expect(said).toContain(`${ANA} and ${BEN} are on different lists, so ${EVE} is on none yet. To put it on one:\n  ${NPX} ${EVE} --list <link>`);
    });
});

describe("what is said", () => {
    it("asks whether a new website belongs on a list whose link is not here, where nobody has named the two together", async () => {
        const many = worker();
        await many.run(ANA, BEN);
        many.lists.clear();
        const { said } = await folderOf(EXPRESS, many.alike).watched([], EVE);
        expect(said).toContain(`${BEN} and ${ANA} are on a list, and this computer does not have its newest private link. Does ${EVE} belong there as well? Then take its link for this:\n  ${NPX} ${EVE} --list <link>`);
    });

    it("is a line that works, also for more than fifty websites", async () => {
        const one = worker();
        await one.run(...shops(60).slice(0, 50));
        await one.run(...shops(60).slice(50));
        onThePage(one, "cg_0c");
        one.signedUp.slice(0, 60).forEach((website) => (website.list = ""));
        const { said } = await one.run("update", "--list", pageOf("cg_0c"));
        const lines = [...said.matchAll(/npx @cantic\/maze@latest ([^\n]*) --list <link>/g)].map(([, names]) => names.split(" "));
        expect(lines.map((names) => names.length)).toEqual([50, 10]);
        for (const names of lines) expect((await one.run(...names, "--list", pageOf("cg_0c"))).code).toBe(0);
        expect(on(one, "cg_0c")).toHaveLength(61);
    });

    it("has no private link in a script's log but of websites that were signed up just then", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        fromBefore(one);
        onThePage(one, "cg_0c");
        const { said } = await one.run(EVE, "--list", pageOf("cg_0c"));
        expect(said.match(/\/s\/co_\w+/g)).toEqual([`/s/${one.signedUp.at(-1)!.owner}`]);
        // Nor has the same line once more, after which there is nothing new.
        fromBefore(one);
        one.instead.set("/v1/groups", () => Response.json({ error: "away" }, { status: 502 }));
        const again = await one.run(ANA, BEN);
        expect(again.said).not.toMatch(/\/s\/co_/);
        expect(again.said).toContain(`To open their private pages from this computer: ${NPX} open`);
    });

    it("is that a list's link has to be saved where it could not be kept", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        fromBefore(one);
        // The disk is full by then. What was kept before is still there.
        const write = one.instead.set("/v1/groups", () => {
            fs.chmodSync(path.dirname(one.keptFile), 0o500);
            one.instead.delete("/v1/groups");
            one.lists.set(FIRST_LIST, { at: DEFAULT_ENDPOINT, isHeard: false, watchFirst: false });
            one.signedUp.forEach((website) => (website.list = FIRST_LIST));
            return Response.json({ path: `/a/${FIRST_LIST}`, added: 2, elsewhere: [], unknown: 0 });
        });
        expect(write.size).toBe(1);
        try {
            const { said } = await one.run(ANA, BEN);
            expect(said).toContain(`Keep this link to yourself:\n  ${pageOf()}\n  It could not be kept on this computer: save it now.\n  To open the page of one website: ${NPX} open`);
            expect(said).not.toContain("To open it again from this computer");
        } finally {
            fs.chmodSync(path.dirname(one.keptFile), 0o700);
        }
    });

    it("is why websites that are named together have no list, where their owner wanted none", async () => {
        const one = worker();
        await one.run(ANA, BEN);
        // Their page was given up.
        one.lists.clear();
        one.signedUp.forEach((website) => (website.list = ""));
        const { said } = await one.watched([], ANA, BEN);
        expect(one.lists.size).toBe(0);
        expect(said).toContain(`${ANA} and ${BEN} are on no list, as their owner wanted once. That can be changed on any of your pages, under "All websites".`);
        expect((await one.run(ANA)).said, "one alone needs none").not.toContain("on no list");
    });
});
