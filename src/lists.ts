// One private link for all of somebody's websites, as the installer has to do with it.
//
// The list is kept at the service (service.ts), and what the service says of it is what counts: its owner can change it on a page at any time, and so can
// whoever else looks after the same websites. On this computer only stands what it was when somebody last looked (kept.ts). So the service is asked first, and
// the notes here are brought up to date with its answer. A website is told by its number: its address may change.
//
// No website needs a list to be guarded. So where something goes wrong with one that nobody has named, that is told in one line at the most, and the
// installer goes on. What somebody has named is never left out without a word.
//
// Messages about a website on a list go where its owner has chosen for all of them. So no website is put on a list by itself that its owner has not named in
// one line with another that is on it, or with the list: they are asked first, and told which others there are. That goes for one more website of a Worker, too:
// its folder may have been somebody else's before, and they would hear of every visitor there.

import type { Options, Surroundings } from "./cli.js";
import { DEFAULT_ENDPOINT } from "./core.js";
import { inShort, type Kept, kept, noteList, numberOf, renew, serviceOf } from "./kept.js";
import { RUN } from "./project.js";
import { addressBy, type Brought, bringTo, listIn, listMark, listPage, type ListView, lookAtList, type OnWhich, onWhich, Refused, type SiteList } from "./service.js";

/** A list, and what was on it when it was looked at. */
export interface Onto extends ListView {
    list: SiteList;
}

/** What becomes of new websites: the list that they go on, or why there is none for them. */
export interface Place {
    onto: Onto | null;
    /** Whether their owner wants them on none. */
    isUnwanted?: boolean;
    /** Whether their owner was asked, and has not answered. Then nobody is asked the same again right after that. */
    isUnanswered?: boolean;
    /** What is said to an owner who has a list whose link this computer does not have. */
    says?: string;
}

/** So many websites are signed up by one line at the most. The service has a limit of its own as well. */
export const MOST_AT_ONCE = 50;

/** So long a question waits for a first key: an assistant with a terminal of its own, or somebody who has gone, is not held up by it for good. */
export const WAITS_MS = 60_000;

/** Asks for a yes. Enter is a no. Null where nobody has answered. */
export async function agrees(around: Surroundings): Promise<boolean | null> {
    const typed = await around.ask("y for yes, or just Enter for no: ", WAITS_MS);
    return typed === null ? null : /^\s*y(es)?\s*$/i.test(typed);
}

type Named = Pick<Kept, "site">;
/** Websites by name, one after the other, and of many how many more there are. */
export function named(sites: Named[], most = 4): string {
    const names = sites.map(({ site }) => inShort(site));
    const shown = names.length > most ? [...names.slice(0, most - 1), `${names.length - most + 1} more`] : names;
    return shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}` : shown.join("");
}
/** "it" or "them", and the like. */
export const noun = (those: unknown[], one: string, more: string): string => (those.length === 1 ? one : more);
/** What somebody types to name these websites: one line, or as many as it takes. */
export const linesNaming = (sites: Named[], after = ""): string =>
    Array.from({ length: Math.ceil(sites.length / MOST_AT_ONCE) }, (_, nth) => {
        const some = sites.slice(nth * MOST_AT_ONCE, (nth + 1) * MOST_AT_ONCE);
        return `  ${RUN} ${some.map(({ site }) => inShort(site)).join(" ")}${after}`;
    }).join("\n");

/** Whether a website was on a list when that was looked at. Its number is at the end of the address that its page has there. */
const isOn = ({ websites }: Onto, one: Named & Pick<Kept, "siteKey">): boolean =>
    websites.some(({ site, path }) => (path !== undefined && one.siteKey !== undefined ? path.endsWith(`_${numberOf(one.siteKey)}`) : inShort(site) === inShort(one.site)));
/** The website with this number, where it is on a list. */
export const withNumberOn = ({ websites }: Onto, number: string): Named | undefined => (number === "" ? undefined : websites.find(({ path }) => path?.endsWith(`_${number}`)));
/** Those of some websites that are not on a list. */
export const notOn = <T extends Named & Pick<Kept, "siteKey">>(onto: Onto, those: T[]): T[] => those.filter((one) => !isOn(onto, one));

/** A list as it is now. Null where its link opens nothing any more. Where the service does not answer, those are on it that are known here. */
async function asItIs(around: Surroundings, list: SiteList, known: Named[]): Promise<Onto | null> {
    const view = await lookAtList(around.fetch, list).catch(() => ({ websites: known.map(({ site }) => ({ site })), alerts: { on: false } }));
    return view === null ? null : { ...view, list };
}

/** The list that somebody has named. It throws where that is none, or where its link opens nothing any more: nothing was changed by then. Nobody is asked about it where nothing is to be sent. */
export async function listNamed({ list: typed, endpoint, dryRun }: Options, around: Surroundings): Promise<Onto> {
    const at = (endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, "");
    const list = listIn(typed, at);
    if (list === null) {
        throw new Error(
            /(?:^|\/)co_/i.test(typed)
                ? `That is the private link of one website. The one for all of them begins with ${at}/a/, and is made on any of your pages, under "All websites".`
                : `That is no private link for all your websites. It begins with ${at}/a/, and is made on any of your pages, under "All websites".`,
        );
    }
    if (endpoint !== "" && list.endpoint !== new URL(at).origin) {
        throw new Error(`That list is kept at ${list.endpoint}, and not at ${at}.`);
    }
    const view = dryRun ? { websites: [], alerts: { on: false } } : await lookAtList(around.fetch, list);
    if (view === null) {
        throw new Error("The link for all your websites does not work any more. Use the newest one.");
    }
    return { ...view, list };
}

// ---------------------------------------------------------------- which list websites are on

/** A website, and the list that it is on now. */
interface Standing {
    one: Kept;
    /** What that list goes by (listMark). It is empty where the website is on none. */
    mark: string;
    /** The list's private link, where this computer has it. It does not where the list was made on a page, or has got a new link there. */
    page?: string;
}

/**
 * Where these websites stand by now. The service is asked about each by its own private link, and the notes here are brought up to date with that. Where it does not answer, or keeps no lists,
 * the notes are all there is. Websites that it has no more are left out.
 */
async function standing(around: Surroundings, those: Kept[]): Promise<Standing[]> {
    const said = new Map<Kept, OnWhich | null>();
    for (const at of new Set(those.map(serviceOf))) {
        const its = those.filter((one) => one.ownerUrl !== "" && serviceOf(one) === at);
        const answers = its.length === 0 ? [] : await onWhich(around.fetch, at, its.map(({ ownerUrl }) => ownerUrl)).catch(() => []);
        answers.forEach((answer, nth) => said.set(its[nth], answer));
    }
    const noted = (one: Kept) => listIn(one.list ?? "", serviceOf(one));
    /** Every list that this computer knows, by its mark. */
    const known = new Map(kept(around).flatMap((one) => noted(one) ?? []).map((list) => [listMark(list), listPage(list)]));
    const looked = new Map<string, Onto | null>();
    const [all, news]: [Standing[], [Kept, Partial<Kept>][]] = [[], []];
    for (const one of those) {
        const [now, list] = [said.get(one), noted(one)];
        const asNoted = { one, mark: list === null ? "" : listMark(list), ...(list === null ? {} : { page: listPage(list) }) };
        if (now === undefined) {
            all.push(asNoted);
        } else if (now === null) {
            // Its own private link opens nothing any more: its owner has made a new one, or the service has the website no longer. The list still says whether it is there.
            if (list !== null && !looked.has(asNoted.mark)) {
                looked.set(asNoted.mark, await asItIs(around, list, those.filter((other) => other.list === one.list)));
            }
            const onto = looked.get(asNoted.mark) ?? null;
            if (onto !== null && isOn(onto, one)) {
                all.push(asNoted);
            } else if (list !== null) {
                news.push([one, { list: undefined }]);
            }
        } else {
            const page = known.get(now.list);
            // Whoever has taken it off a list wants it on none, and is not asked about it again.
            const is = { site: now.site, list: page ?? (now.list === "" && one.list !== undefined ? "" : undefined) };
            if (is.site !== one.site || is.list !== one.list) {
                news.push([one, is]);
            }
            all.push({ one: { ...one, ...is }, mark: now.list, ...(page === undefined ? {} : { page }) });
        }
    }
    renew(around, news);
    return all;
}

/** Asks something about each of many, ten at a time: so nobody takes it for a flood. */
export async function inTens<T, R>(all: T[], ask: (one: T) => Promise<R>): Promise<R[]> {
    const said: R[] = [];
    for (let at = 0; at < all.length; at += 10) {
        said.push(...(await Promise.all(all.slice(at, at + 10).map(ask))));
    }
    return said;
}

/** These websites with the addresses that they have at the service by now. Its owner can change one there, and from "http" to "https" the service follows a website by itself. */
export async function upToDate(around: Surroundings, those: Kept[]): Promise<Kept[]> {
    const now = new Map((await standing(around, those)).map(({ one }) => [one.key, one]));
    // Of one that came with its key there is no private link here. The service says its address by the key as well.
    const bare = those.filter(({ ownerUrl, siteKey }) => ownerUrl === "" && siteKey !== undefined);
    const sites = await inTens(bare, (one) => addressBy(around.fetch, serviceOf(one), one.siteKey ?? "").catch(() => undefined));
    const news = bare.flatMap((one, nth): [Kept, Partial<Kept>][] => (sites[nth] === undefined || sites[nth] === one.site ? [] : [[one, { site: sites[nth] }]]));
    renew(around, news);
    news.forEach(([one, is]) => now.set(one.key, { ...one, ...is }));
    return those.map((one) => now.get(one.key) ?? one);
}

/** The marks of all lists that some websites are on. */
const marksOf = (all: Standing[]): Set<string> => new Set(all.flatMap(({ mark }) => (mark === "" ? [] : [mark])));
/** Those that are on a list whose private link this computer does not have. */
const hiddenIn = (all: Standing[]): Standing[] => all.filter(({ mark, page }) => mark !== "" && page === undefined);

/** The list that all of these are on that are on any, as it is now. Null where there is none, where they are on several, and where this computer does not have its link. */
async function listOf(around: Surroundings, all: Standing[]): Promise<Onto | null> {
    const there = all.filter(({ mark }) => mark !== "");
    const list = marksOf(all).size === 1 ? listIn(there[0].page ?? "", DEFAULT_ENDPOINT) : null;
    if (list === null) {
        return null;
    }
    const on = there.map(({ one }) => one);
    const onto = await asItIs(around, list, on);
    // A note may be from before. Where the service has not said which list they are on, the list itself does.
    return onto !== null && notOn(onto, on).length < on.length ? onto : null;
}

/**
 * What whoever has a list does whose link this computer does not have. A second one beside it would only be in the way. isMeant is whether its owner has named the new ones in one line with some that are on
 * it: otherwise it may be another client's.
 */
function withItsLink(hidden: Standing[], news: Named[], isMeant = true): string {
    const [those, isOne] = [hidden.map(({ one }) => one), marksOf(hidden).size === 1];
    const has = `${named(those)} ${noun(those, "is", "are")} on ${isOne ? "a list" : "several lists"}, and this computer does not have ${isOne ? "its newest private link" : "their newest private links"}.`;
    if (news.length === 0) {
        return `${has} With ${isOne ? "it" : "one of them"}, this opens that page, and remembers the link:\n  ${RUN} open --list <link>\nDoes nobody have it? Then open the page of one of these websites, press "All websites", and make a new one:\n  ${RUN} open ${inShort(those[0].site)}`;
    }
    return `${has} ${isMeant ? `With it, this puts ${named(news)} there as well` : `${noun(news, "Does", "Do")} ${named(news)} belong there as well? Then take its link for this`}:\n${linesNaming(news, " --list <link>")}`;
}

// ---------------------------------------------------------------- new websites

/**
 * What becomes of new websites. Where others are named with them that were set up before, they go where those are. Otherwise their owner is asked, where the others that were set up on this computer are on
 * one list: first those of the same folder, or else all of them. With a second list nobody can tell which one is meant.
 */
export async function placeForNew(around: Surroundings, dir: string, endpoint: string, sites: string[], together: Kept[] = []): Promise<Place> {
    if (together.length === 0 && !around.isWatched) {
        return { onto: null };
    }
    const isMeant = together.length > 0;
    const others = await standing(around, isMeant ? together : kept(around).filter((one) => serviceOf(one) === endpoint));
    const here = others.filter(({ one, mark }) => one.folder === dir && mark !== "");
    const those = here.length > 0 ? here : others;
    const [hidden, news] = [hiddenIn(those), sites.map((site) => ({ site }))];
    if (marksOf(those).size > 1) {
        const on = those.filter(({ mark }) => mark !== "").map(({ one }) => one);
        return { onto: null, says: `${named(on)} are on different lists, so ${named(news)} ${noun(news, "is", "are")} on none yet. To put ${noun(news, "it", "them")} on one:\n${linesNaming(news, " --list <link>")}` };
    }
    if (hidden.length > 0) {
        return { onto: null, says: withItsLink(hidden, news, isMeant) };
    }
    const onto = await listOf(around, those);
    if (isMeant || onto === null || onto.websites.length === 0) {
        return { onto };
    }
    around.out(`\nOne private link opens your other websites: ${named(onto.websites)}.\nPut ${named(news)} there as well?${goesAlong(onto, news)}`);
    const isWanted = await agrees(around);
    return isWanted === true ? { onto } : { onto: null, ...(isWanted === null ? { isUnanswered: true } : { isUnwanted: true }) };
}

/** What a yes means for messages about them. */
const goesAlong = ({ alerts }: Onto, those: Named[]): string => (alerts.on ? ` Messages about ${noun(those, "it", "them")} then go where theirs go.` : "");

/**
 * What is said of a website that was signed up onto a list. Whoever sees the names of websites there that are not theirs knows that something is wrong. Where nobody looks on it goes into some log,
 * and there it is enough how many they are.
 */
export function onIt({ isWatched }: Surroundings, { websites, alerts }: Onto, onlyWatches: boolean): string {
    const others = websites.length === 0 ? "" : isWatched ? `, with ${named(websites)}` : `, with ${websites.length} other ${noun(websites, "website", "websites")}`;
    return `It is on your list${others}.${alerts.on ? " Messages about it go where you chose there." : ""}${onlyWatches ? " It only watches at first, as you chose there." : ""}`;
}

// ---------------------------------------------------------------- websites that are signed up already

/** What became of websites that were brought to a list, as far as their owner would not expect it. */
function sayWhatCame(around: Surroundings, { elsewhere, watching = [] }: Brought) {
    const [others, calm] = [elsewhere, watching].map((hosts) => hosts.map((site) => ({ site })));
    if (others.length > 0) {
        around.out(`${named(others)} ${noun(others, "is on another list, and stays", "are on other lists, and stay")} there.`);
    }
    if (calm.length > 0) {
        around.out(`${named(calm)} only ${noun(calm, "watches", "watch")} at first, as you chose on the page for all your websites.`);
    }
}

/**
 * Whoever names a list, and no website, means the one in this folder. Where nothing in the folder says which one that is, this computer only remembers what was set up there once. By now
 * somebody else's website may be there, and whoever has the list would see every visitor of the one from before. So its owner has to say it. It throws where they do not, or are not there: nothing was changed by then.
 */
export async function throwIfNotMeant({ onto, dryRun }: Options, around: Surroundings, those: Named[]): Promise<void> {
    if (onto === undefined || dryRun || those.length === 0) {
        return;
    }
    if (around.isWatched) {
        around.out(`\nThis folder was set up for ${named(those, 10)}.\nPut ${noun(those, "it", "them")} on your list${onto.websites.length === 0 ? "" : `, with ${named(onto.websites)}`}?${goesAlong(onto, those)}`);
        if ((await agrees(around)) === true) {
            return;
        }
    }
    throw new Error(
        `This folder was set up for ${named(those, 10)} on this computer, but nothing in it says so. If it still holds ${noun(those, "that website", "those websites")}, name ${noun(those, "it", "them")}:\n${linesNaming(those, " --list <link>")}\nIf it holds another one by now, name that one. Nothing was changed.`,
    );
}

/**
 * Stops where a website is to be signed up that is on that list already: it has a key, which is not here. With a second one it would begin from nothing, and the list would have it twice. isSame is how two
 * addresses are compared, and isMany whether one line with all keys comes out of it.
 */
export function throwIfThere(onto: Onto | null, sites: string[], isSame: (one: string, other: string) => boolean, isMany = false): void {
    const there = (onto?.websites ?? []).filter(({ site }) => sites.some((one) => isSame(one, site)));
    if (there.length > 0) {
        const has = `${named(there, 10)} ${noun(there, "is", "are")} on your list already, and ${noun(there, "its key is", "their keys are")} not in this folder.`;
        throw new Error(
            isMany
                ? `${has} What you paste into the Worker has to hold all keys at once, so run this line on the computer that has them. If there is none any more, remove ${noun(there, "it on its page", "them on their pages")} first: then ${noun(there, "it gets a new key", "they get new keys")} here. Nothing was changed, and nobody was signed up.`
                : `${has} Open its page there: it has the line for this folder. Nothing was changed, and nobody was signed up.`,
        );
    }
}

const NOTHING_CAME: Brought = { path: "", added: 0, elsewhere: [], unknown: 0 };
/** Where none of the links opens anything the service says so as a no. */
function whereNoneOpens(error: unknown): Brought {
    if (error instanceof Refused && error.status === 404 && error.isItsOwn) {
        return NOTHING_CAME;
    }
    throw error;
}

/** What is said of a website that cannot be put on a list, because its own private link is not here. */
export const cannotBePut = (which: string): string => `There is no private link on this computer that opens the page of ${which}, so it could not be put on your list. Paste the newest one there, under "Add a website".`;

/** Puts websites that were signed up before on the list that somebody has named. Each goes by its own private link: nobody else can put it there. It gives the list as it is then. */
export async function putOn(around: Surroundings, onto: Onto, those: Kept[]): Promise<Onto> {
    const { list } = onto;
    const [here, away] = [those.filter((one) => serviceOf(one) === list.endpoint), those.filter((one) => serviceOf(one) !== list.endpoint)];
    const able = here.filter(({ ownerUrl }) => ownerUrl !== "");
    const brought =
        able.length === 0
            ? NOTHING_CAME
            : await bringTo(
                  around.fetch,
                  list.endpoint,
                  list,
                  able.map(({ ownerUrl }) => ownerUrl),
              ).catch(whereNoneOpens);
    const isElsewhere = ({ site }: Named) => brought.elsewhere.includes(inShort(site));
    const now = (await asItIs(around, list, [...onto.websites, ...(brought.added === 0 ? [] : able.filter((one) => !isElsewhere(one)))])) ?? onto;
    const on = here.filter((one) => isOn(now, one));
    const rest = here.filter((one) => !on.includes(one) && !isElsewhere(one));
    noteList(around, on, listPage(list));
    if (on.length > 0) {
        around.out(`${named(on)} ${noun(on, "is", "are")} on your list now.`);
    }
    sayWhatCame(around, brought);
    if (rest.length > 0) {
        around.out(cannotBePut(named(rest)));
    }
    if (away.length > 0) {
        around.out(`${named(away)} ${noun(away, "is", "are")} signed up at ${[...new Set(away.map(serviceOf))].join(" and ")}, and that list is kept at ${list.endpoint}, so ${noun(away, "it", "they")} could not be put on your list.`);
    }
    return now;
}

interface Gathering {
    /** Whether somebody has just named a website, in one line with others. */
    isJustNamed: (one: Kept) => boolean;
    /** Whether their owner was asked about them already, and has not answered. */
    isUnanswered?: boolean;
    /** Whether their owner has heard already what there is to say of a list whose link this computer does not have. */
    isTold?: boolean;
}

/**
 * Gives several websites one private link for all of them, or puts those on it that are not there yet. Those that somebody has just named in one line belong together, also with a list that one
 * of them is on. For any other one its owner is asked, and only once. It is the list they are on then, or null where there is none.
 */
export async function gather(around: Surroundings, those: Kept[], about: Gathering): Promise<Onto | null> {
    return gatherThese(around, await standing(around, those), about);
}

async function gatherThese(around: Surroundings, stands: Standing[], { isJustNamed, isUnanswered = false, isTold = false }: Gathering): Promise<Onto | null> {
    const justNamed = stands.filter(({ one }) => isJustNamed(one));
    // With a second list nobody can tell which one the others are to go on. Those that were named in one line belong together all the same.
    const all = marksOf(stands).size > 1 ? justNamed : stands;
    if (marksOf(all).size > 1 || all.length === 0) {
        return null;
    }
    const unwanted = justNamed.filter(({ one, mark }) => mark === "" && one.list === "").map(({ one }) => one);
    if (unwanted.length > 0 && justNamed.length > 1) {
        around.out(`${named(unwanted)} ${noun(unwanted, "is", "are")} on no list, as ${noun(unwanted, "its", "their")} owner wanted once. That can be changed on any of your pages, under "All websites".`);
    }
    const endpoint = serviceOf((all.find(({ mark }) => mark !== "") ?? all[0]).one);
    const off = all.filter(({ one, mark }) => mark === "" && one.list === undefined && one.ownerUrl !== "" && serviceOf(one) === endpoint).map(({ one }) => one);
    const hidden = hiddenIn(all);
    if (hidden.length > 0) {
        const news = off.filter(isJustNamed);
        if (news.length > 0 && !isTold) {
            around.out(withItsLink(hidden, news));
        }
        return null;
    }
    const onto = await listOf(around, all);
    if ((onto === null && marksOf(all).size > 0) || off.length < (onto === null ? 2 : 1)) {
        return onto;
    }
    if (!off.every(isJustNamed) || (onto !== null && notOn(onto, justNamed.map(({ one }) => one)).length === justNamed.length)) {
        if (!around.isWatched || isUnanswered) {
            return onto;
        }
        around.out(
            onto === null
                ? `\nOne private link can open all of these websites, and messages about them can go to one place: ${named(off, 10)}.\nDo you want that?`
                : `\n${named(off, 10)} ${noun(off, "is", "are")} not on the page for all your websites yet: ${named(onto.websites)}.\nPut ${noun(off, "it", "them")} there as well?${goesAlong(onto, off)}`,
        );
        const isWanted = await agrees(around);
        if (isWanted !== true) {
            if (isWanted === false) {
                noteList(around, off, "");
                around.out(`Then ${noun(off, "it keeps its own", "each keeps its own")}. You can still do that on any of your pages, under "All websites".`);
            }
            return onto;
        }
    }
    let brought: Brought;
    try {
        brought = await bringTo(
            around.fetch,
            endpoint,
            onto?.list ?? null,
            off.map(({ ownerUrl }) => ownerUrl),
        );
    } catch (error) {
        const why = (error as Error).message;
        // A maze service of somebody's own may be from before there were lists.
        if (!(error instanceof Refused && error.status === 404 && !error.isItsOwn)) {
            around.out(onto === null ? `There is no private link for all of them yet: ${why} Each has its own, and nothing else depends on it.` : `${named(off, 10)} could not be put on the page for all your websites: ${why} Nothing else depends on it.`);
        }
        return onto;
    }
    sayWhatCame(around, brought);
    const list = onto?.list ?? listIn(brought.path.split("/").pop() ?? "", endpoint);
    if (list === null) {
        // Somebody has put all of them on other ones in the meantime, and none was made.
        return null;
    }
    const came = off.filter(({ site }) => !brought.elsewhere.includes(inShort(site)));
    // That comes before everything else. A new list's link is told once, and it is not to be lost where the service does not answer the next question.
    noteList(around, came, listPage(list));
    return asItIs(around, list, [...(onto?.websites ?? []), ...came]);
}

// ---------------------------------------------------------------- their page

const isOpened = (page: string): string => `Opening the page for all your websites. Keep this link to yourself:\n  ${page}`;

/**
 * Opens the page for all of these websites, and names those that are not on it. Where there is none yet, its owner is asked whether they want one. Where there are several it names them, because nobody can
 * tell which one is meant. It is false where there is none to be opened or named.
 */
export async function openList(around: Surroundings, those: Kept[]): Promise<boolean> {
    const all = await standing(around, those);
    /** The lists whose link this computer has, each with those of these websites that are on it. */
    const pages = new Map<string, Kept[]>();
    for (const { one, page } of all) {
        if (page !== undefined) {
            pages.set(page, [...(pages.get(page) ?? []), one]);
        }
    }
    if (pages.size > 1) {
        const others = all.filter((one) => one.page === undefined).map(({ one }) => one);
        around.out(`You have ${pages.size} lists. Each link opens the page for the websites on it. Keep them to yourself:\n${[...pages].map(([at, on]) => `  ${at}  ${named(on)}`).join("\n")}`);
        if (others.length > 0) {
            around.out(`On none of these: ${named(others, 10)}. To open the page of one:\n  ${RUN} open ${inShort(others[0].site)}`);
        }
        return true;
    }
    if (pages.size === 0 && marksOf(all).size > 0) {
        around.out(withItsLink(hiddenIn(all), []));
        return false;
    }
    // Beside others whose link is not here, the one that is here is opened as it is.
    const onto = marksOf(all).size > 1 ? await listOf(around, all.filter(({ page }) => page !== undefined)) : await gatherThese(around, all, { isJustNamed: () => false });
    if (onto === null) {
        return false;
    }
    const [page, others] = [listPage(onto.list), notOn(onto, those)];
    around.out(isOpened(page));
    if (others.length > 0) {
        around.out(`Not on it: ${named(others, 10)}. To open the page of one:\n  ${RUN} open ${inShort(others[0].site)}`);
    }
    around.browse(page);
    return true;
}

/** Opens the page of a list that somebody has named, and remembers its link for every website here that is on it. */
export function openNamed(around: Surroundings, onto: Onto): void {
    const page = listPage(onto.list);
    const on = kept(around).filter((one) => isOn(onto, one));
    around.out(isOpened(page));
    if (on.length === 0) {
        around.out("None of its websites was set up on this computer, so the link is not kept here.");
    } else {
        around.out(noteList(around, on, page) ? `From now on this computer knows it, for ${named(on)}.` : "It could not be kept on this computer.");
    }
    around.browse(page);
}
