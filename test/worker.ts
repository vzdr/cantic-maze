// A folder of a website, and a maze service that gives a new key and a new page to every website that is signed up, and keeps lists of them, as ours does.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach } from "vitest";

import { main, type Surroundings } from "../src/cli.js";
import { DEFAULT_ENDPOINT, VERSION } from "../src/core.js";
import { type Kept, numberOf } from "../src/kept.js";
import { listMark } from "../src/service.js";

let folders: string[] = [];
afterEach(() => {
    folders.forEach((folder) => fs.rmSync(folder, { recursive: true, force: true }));
    folders = [];
});

/** A Worker at Cloudflare that stands in front of websites. */
export const WORKER = { "package.json": JSON.stringify({ name: "shop", scripts: { dev: "wrangler dev" }, devDependencies: { wrangler: "4" } }, null, 2), "wrangler.jsonc": "{}" };

/** A website as the service knows it. Its own private link ends with owner. */
interface SignedUp {
    site: string;
    key: string;
    at: string;
    owner: string;
    /** The list that it is on. One that is not among the service's lists is there all the same, under a link that it has got since. */
    list: string;
}
/** A list as the service knows it. */
interface List {
    at: string;
    isHeard: boolean;
    watchFirst: boolean;
}
/** A question that a private link went along with, or that made a list. */
interface Asked {
    at: string;
    path: string;
    auth: string;
    body: Record<string, unknown> | null;
    redirect?: string;
}

const said = (error: string, status: number) => Response.json({ error }, { status });
const NO_LIST = "The link for all your websites does not work any more. Use the newest one.";
const OPENS_NONE = "None of these private links opens a website's page.";

/** sendsOn says where a website sends its visitors, more is what its folder holds besides, and alike is what another one has in common with this one: its person, and the service. */
export function worker(sendsOn: Record<string, string> = {}, more: Record<string, string> = WORKER, alike?: { home: string; service: ReturnType<typeof service> }) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "worker-"));
    folders.push(dir, `${dir}-home`);
    Object.entries({ ...(more === WORKER ? {} : WORKER), ...more }).forEach(([name, content]) => {
        fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
        fs.writeFileSync(path.join(dir, name), content);
    });
    return standIn(dir, sendsOn, alike ?? { home: path.join(`${dir}-home`, "cantic-maze"), service: service() });
}

/** The same in a folder that holds these files and nothing else. */
export function folderOf(files: Record<string, string>, alike?: { home: string; service: ReturnType<typeof service> }) {
    const one = worker({}, files, alike);
    Object.keys(WORKER).filter((name) => !(name in files)).forEach((name) => fs.rmSync(path.join(one.dir, name)));
    return one;
}

function service() {
    return {
        signedUp: [] as SignedUp[],
        lists: new Map<string, List>(),
        /** Keys that the service does not know any more: the website was taken off it on its page, or had no plugin for three days. */
        gone: new Set<string>(),
        asked: [] as Asked[],
        /** What it answers instead, by the end of an address. */
        instead: new Map<string, () => Response>(),
    };
}

function standIn(dir: string, sendsOn: Record<string, string>, { home, service: its }: { home: string; service: ReturnType<typeof service> }) {
    const { signedUp, lists, gone, asked, instead } = its;
    const [lines, opened, questions] = [[] as string[], [] as string[], [] as string[]];
    /** What the person says to each question, one after the other. Nobody answers after that. */
    const answers: (string | null)[] = [];

    const on = (list: string) => signedUp.filter((one) => one.list === list);
    const viewOf = (list: string) => ({ websites: on(list).map(({ site, key }) => ({ site, connected: false, looking: true, path: `/s/${list}_${numberOf(key)}` })), alerts: { on: lists.get(list)?.isHeard === true }, watchFirst: lists.get(list)?.watchFirst === true, passkeys: [] });
    const host = (site: string) => new URL(site).host;
    /** The website that a private link of its own opens. */
    const openedBy = (link: string) => signedUp.find(({ owner, key }) => owner === link.split("/").pop() && !gone.has(key));
    /** Puts websites on a list by their own links. Those on another one only come along where they are to be moved. */
    const bring = (list: string, { owners, move }: { owners: string[]; move: boolean }) => {
        const those = owners.flatMap((link) => openedBy(link) ?? []);
        const elsewhere = those.filter((one) => one.list !== "" && one.list !== list && !move);
        const fresh = those.filter((one) => !elsewhere.includes(one) && one.list !== list);
        fresh.forEach((one) => (one.list = list));
        const watching = lists.get(list)?.watchFirst === true ? { watching: fresh.map(({ site }) => host(site)).sort() } : {};
        return { added: those.length - elsewhere.length, elsewhere: elsewhere.map(({ site }) => host(site)).sort(), unknown: owners.length - those.length, ...watching };
    };
    const answerTo = (url: URL, init?: RequestInit): Response => {
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
        const auth = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "") ?? "";
        const at = url.origin;
        asked.push({ at, path: url.pathname, auth, body, redirect: init?.redirect });
        const other = [...instead].find(([end]) => url.pathname.endsWith(end));
        if (other !== undefined) {
            return other[1]();
        }
        const list = lists.get(auth)?.at === at ? auth : "";
        if (url.pathname === "/v1/sites") {
            const { site, group = "" } = body as { site: string; group?: string };
            if (group !== "" && lists.get(group)?.at !== at) {
                return said(NO_LIST, 404);
            }
            const { origin } = new URL(/^https?:/.test(site) ? site : `https://${site}`);
            const [key, owner] = [`cd_${signedUp.length + 1}`, `co_${signedUp.length + 1}`];
            signedUp.push({ site: origin, key, at, owner, list: group });
            return Response.json({ site: origin, siteKey: key, ownerUrl: `${at}/s/${owner}`, endpoint: at, package: "@cantic/maze", ...(group === "" ? {} : { groupUrl: `${at}/a/${group}`, onlyWatches: lists.get(group)?.watchFirst }) });
        }
        if (url.pathname === "/v1/groups") {
            const made = `cg_${(lists.size + 10).toString(16).repeat(4)}`;
            const came = bring(made, body as { owners: string[]; move: boolean });
            if (came.added === 0) {
                return came.elsewhere.length === 0 ? said(OPENS_NONE, 404) : Response.json({ path: "", ...came });
            }
            lists.set(made, { at, isHeard: false, watchFirst: false });
            return Response.json({ path: `/a/${made}`, ...came });
        }
        if (url.pathname === "/v1/groups/of") {
            const those = (body as { owners: string[] }).owners.map((link) => openedBy(link));
            return Response.json({ websites: those.map((one) => (one === undefined ? null : { site: one.site, list: one.list === "" ? "" : listMark({ endpoint: at, token: lists.has(one.list) ? one.list : `${one.list}00` }) })) });
        }
        if (url.pathname === "/v1/group" || url.pathname === "/v1/group/add") {
            const came = list !== "" && url.pathname.endsWith("/add") ? bring(list, body as { owners: string[]; move: boolean }) : null;
            return list === "" ? said(NO_LIST, 401) : came === null ? Response.json(viewOf(list)) : came.added + came.elsewhere.length === 0 ? said(OPENS_NONE, 404) : Response.json({ path: `/a/${list}`, ...came });
        }
        if (url.pathname === "/v1/lookup") {
            return Response.json({ found: true });
        }
        const one = signedUp.find(({ key }) => key === auth);
        if (gone.has(auth) || one?.at !== at) {
            return said("unknown site key", 401);
        }
        return url.pathname === "/v1/known/0" ? said("there is no such list", 404) : Response.json({ connected: false, finding: "Not yet.", building: false, entrances: 0, mode: "active", site: one.site });
    };
    const around: Surroundings = {
        cwd: dir,
        home,
        out: (line) => void lines.push(line),
        browse: (address) => void opened.push(address),
        isWatched: false,
        node: "24.1.0",
        wait: async () => undefined,
        stay: async () => undefined,
        ask: async (question) => {
            questions.push([...lines.slice(-1), question].join("\n"));
            return answers.shift() ?? null;
        },
        git: () => null,
        tool: () => null,
        run: () => true,
        fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = new URL(String(input));
            if (url.host === "registry.npmjs.org") {
                return Response.json({ version: VERSION });
            }
            if (!url.pathname.startsWith("/v1/")) {
                return Object.defineProperty(new Response("a page"), "url", { value: `https://${sendsOn[url.host] ?? url.host}/` });
            }
            return answerTo(url, init);
        }) as typeof fetch,
    };
    const run = async (...args: string[]) => {
        [lines, questions, opened].forEach((one) => (one.length = 0));
        const code = await main(args, around);
        return { code, said: lines.join("\n") };
    };
    /** The same, with a person who looks on and says this to what they are asked. */
    const watched = async (says: (string | null)[], ...args: string[]) => {
        answers.splice(0, answers.length, ...says);
        around.isWatched = true;
        try {
            return await run(...args);
        } finally {
            around.isWatched = false;
        }
    };
    /** The keys as they are to be pasted. */
    const pasted = (text: string) => /when it asks:\n {7}(\S+)/.exec(text)?.[1] ?? "";
    /** What was asked of the service with its private links and keys, and every list that it keeps. */
    return { dir, run, watched, signedUp, lists, asked, opened, questions, pasted, gone, instead, on, around, alike: { home, service: its }, keptFile: path.join(home, "websites.json") };
}

// ---- What the tests on lists ask of them (lists.test.ts, standing.test.ts).

type Worker = ReturnType<typeof worker>;
/** The list that the service makes first, and where the page of one is. */
export const FIRST_LIST = "cg_aaaa";
export const pageOf = (list = FIRST_LIST) => `${DEFAULT_ENDPOINT}/a/${list}`;
/** What is kept on this computer. */
export const keptOf = ({ keptFile }: Pick<Worker, "keptFile">) => JSON.parse(fs.readFileSync(keptFile, "utf8")) as Kept[];
/** Which list this computer takes each website to be on. */
export const notedOf = (one: Pick<Worker, "keptFile">) => Object.fromEntries(keptOf(one).map(({ site, list }) => [new URL(site).host, list]));
/** The websites that are on a list, by name. */
export const on = (one: Pick<Worker, "on">, list = FIRST_LIST) => one.on(list).map(({ site }) => new URL(site).host);
/** The questions that want a yes. */
export const wanted = ({ questions }: Pick<Worker, "questions">) => questions.filter((question) => question.includes("y for yes"));
export const PYTHON = { "manage.py": "", "requirements.txt": "Django==5.2\ngunicorn\n" };
export const EXPRESS = { "package.json": JSON.stringify({ name: "site", scripts: { start: "node server.js" }, dependencies: { express: "5" } }, null, 2), "server.js": 'const express = require("express");\nconst app = express();\napp.listen(3000);\n' };
export const OTHER = "other.example";
/** A list that its owner has made on a page, with a website on it that this computer knows nothing of. */
export function onThePage(one: Pick<Worker, "lists" | "signedUp">, list: string, more: Partial<List> = {}) {
    one.lists.set(list, { at: DEFAULT_ENDPOINT, isHeard: false, watchFirst: false, ...more });
    one.signedUp.push({ site: `https://${OTHER}`, key: "cd_90", at: DEFAULT_ENDPOINT, owner: "co_90", list });
}
/** As an installer leaves it that knows of no lists yet. */
export function fromBefore(one: Pick<Worker, "keptFile" | "lists"> & { signedUp: Pick<SignedUp, "list">[] }) {
    fs.writeFileSync(one.keptFile, JSON.stringify(keptOf(one).map(({ list: _, ...rest }) => rest)));
    one.lists.clear();
    one.signedUp.forEach((website) => (website.list = ""));
}
