// What a website tells a program, added up.
//
// A website's own pages, in a person's browser, are hardly ever refused by the website: they ask
// for what exists, signed in as whoever is using them. Something hunting for a way in is refused
// all the time. It asks for addresses that are not there, for what it may not have, with sign-ins
// that are wrong, for one record after another. None of that needs a trick in it to be seen.
//
// This file keeps, for each visitor that is a program, how the website answered it lately, and
// says when that adds up to a hunt. Only answers are counted, never what was sent: no form is
// read. And only what is unusual on this website: an address that several different visitors are
// refused at is how the website treats everybody, and counts against nobody.
//
// The same is counted of a person's browser, or of what has the shape of one: any program can say
// all that a browser says. But a browser may be many people's, and a page can ask for a good deal
// that is not there, so it takes several times as much, and what a page only shows, a picture or
// a script, is counted by its address and not by its number.
//
// Not every program that is refused is a hunter. A website's own server may ask its own API on
// behalf of every visitor, and so may an app or a partner's system: such a thing is refused now
// and then, among a great deal that it is given. So being refused is only a hunt in something
// that is given next to nothing: it must be turned away at several times as many addresses as
// it is served at. What is served widely is left alone, however often it is also refused.
//
// And not everybody who is refused did anything. A new version of a website may go wrong for some minutes, and an old app asks every
// morning for what was taken away last year. The first to come by then look like somebody who guesses. Once others are told the same,
// it is known that it was the website's doing, and whoever was held for it is let go.

import { isApi, isNamedByDigest, isNamedByItself, isOneOfAKind, isSignIn, shapeOf, shelfOf, type Sign } from "./hunt.js";
import { type Enough, rules } from "./rules.js";
import { createCommon, remember } from "./small.js";

/** One request of a program's, as far as it is weighed. */
export interface Asked {
    method: string;
    pathname: string;
    /** Whether it carried nothing that could be a sign-in. */
    bare: boolean;
    /** Whether what it carried is a key or a token, as a partner's system has one, an app, or somebody who writes a program for the website. A cookie is a browser's. */
    hasKey?: boolean;
    /** Whether it asked for one of many things by its name, where anybody is given the others (given.ts). */
    isOnAShelf?: boolean;
    /** What stands for the sign-in or the key that it showed, however it did, and for whose it says it is where each request is signed anew. */
    mark?: number;
    guess?: number;
    /** What stands for each thing that it showed by which the website may know who it is from (logins.ts). */
    beside?: () => number[];
    /** Whether it is an app's, or a browser's: not something that somebody runs by hand, and no name with a password. A mobile network has thousands of telephones behind one address. */
    isAnApps?: boolean;
    /** Whether that is a system's own, for all that is known: nobody signed in from there a moment ago with a name and a password. */
    isSystems?: boolean;
    /** Whether the website is known to take that key: it gave something for it where it turns everybody else away. */
    isProven?: boolean;
    /** Whether the website asked for a sign-in in the words of HTTP, for its visitor to come again with one. */
    isChallenge?: boolean;
    /** Something that stands for the sign-in it carried, if it carried one: the same for the same sign-in. And the same for the name and the password that were tried, where somebody signs in. */
    signIn?: number;
    tried?: number;
    /** Whether a password was typed for it at an address that has to do with signing in, and what stands for the name that it was typed for: "" where none was said. */
    signsIn?: boolean;
    named?: string;
    /** Whether whoever asks was given a page here lately. */
    readsPages?: boolean;
    /** Whether this is counted of one visitor, and not of all that are taken together at an address. */
    isOnes?: boolean;
    /** Whether a program just like it was hunting here a while ago: then far less is enough. */
    suspect?: boolean;
    /** Whether a page shows it, or had a browser fetch it ahead, or a script on it asked for it, and it could not be had. */
    isShown?: boolean;
    /** Whether a page only shows it: a picture, a script, a style. */
    part?: boolean;
    /** How many different records it may be given at this address, where that is counted: at one that is named like people's business, a program that uses a person's sign-in. */
    mostGiven?: number;
    /** How many it asked for there, where not every answer is seen. */
    walked?: number;
}

/** Answers count together when they are this close in time. */
const WINDOW_MS = 10 * 60_000;

// How much of one kind, within the window, is a hunt is in rules.json, under "enough" for a
// program and under "people" for a browser:
//   missing       different addresses under an API that are not there
//   missingPages  different pages that are not there; whoever follows old links finds some, and many more that are
//   refusedBare   different addresses refused to something that showed no sign-in at all
//   refused       the same, to something that did
//   rejected      different addresses at which what was sent was rejected
//   signIns       different sign-ins that were wrong, and different keys that were no sign-in: an app that goes on trying last year's password guesses nothing
//   records       different records asked for at one address and not given, or given to a program that shows a person's sign-in
//   together      addresses missing, refused and rejected, taken together
//   timesServed   how many times more addresses a program must be turned away at than it is served at

/** How many different pages a program asks for before the website is asked whether they are there, and a browser. */
export const ROAMING = 5;
export const ROAMING_IN_A_BROWSER = 15;
/** An address that visitors from this many networks were turned away at is how the website treats everybody: for a day it counts against nobody. */
const ORDINARY_VISITORS = 3;
const ORDINARY_FOR_MS = 24 * 60 * 60_000;
/**
 * An address that is asked for in vain at so many different hours within a week, by whoever is given something here as well or shows a sign-in, is one that an
 * app goes on asking for. On a small website two people may have that app.
 */
const HABIT_TIMES = 3;
const AN_HOUR_MS = 60 * 60_000;
const A_HABIT_MS = 7 * 24 * AN_HOUR_MS;
/** Whoever has a key may be somebody who writes a program for the website, and mistypes: it takes so many times as much. */
const WITH_A_KEY = 2;
/**
 * So many sign-ins that ran out no company has within ten minutes, and no mobile network of one app, before anybody there has signed in again. More of them are somebody's who tries
 * one after the other.
 */
const RUN_OUT_AT_ONCE = 500;
/** So many different passwords people try for their own name, one with another, who are told that each of them is wrong. */
const TRIES_FOR_ONE_NAME = 3;
/** So many things of one folder that a visitor was given make it one where it looks things up. */
const BESIDE_EACH_OTHER = 3;
/**
 * How long somebody has to come back with a sign-in where the website asked for one in the words of HTTP (WWW-Authenticate). Git, a file server's client and many a
 * program ask without one first, as HTTP has it, and with it after that. Five that start together look like five that were turned away.
 */
const TO_COME_BACK_MS = 5000;
/** What an address that was not there is kept under. */
const MISSING = "missing ";
/** Methods that only look, beside GET and HEAD: folders and calendars are read with them, and the programs of an office try them at every document. */
const LOOKS = new Set(["GET", "HEAD", "OPTIONS", "PROPFIND", "REPORT", "SEARCH", "QUERY"]);
/** After this many answers in a row with nothing in them, a program is left alone for a while. */
export const CLEAN_ENOUGH = 20;
const LEFT_ALONE_MS = 30 * 60_000;
/** The most that is remembered: visitors, addresses of one kind for one visitor, and addresses watched for being ordinary. */
const MOST_VISITORS = 2000;
const MOST_OF_A_KIND = 64;
const MOST_WATCHED = 4000;

const REJECTED = new Set([400, 405, 409, 415, 422]);
const SIGN_IN_WRONG = new Set([400, 401, 403, 422, 429]);

interface Tally {
    /** Addresses under an API that were not there, and pages that were not, each with when. */
    missing: Map<string, number>;
    missingPages: Map<string, number>;
    /** Addresses it was refused at, with when, and whether it showed no sign-in. */
    refused: Map<string, { at: number; bare: boolean; isChallenge: boolean }>;
    rejected: Map<string, number>;
    /** The different sign-ins that were wrong, by what stands for each, with when. */
    signIns: Map<number, number>;
    /** The same by the name that each was typed for. */
    triedFor: Map<string, Map<string, number>>;
    /** The different sign-ins it showed that the website did not know, by what stands for each. */
    unknown: Map<number, number>;
    /** The same of browsers and apps, whose sign-ins run out, all of them at once where a website forgets them. */
    runOut: Map<number, number>;
    /** By address, the records asked for there and not given. */
    records: Map<string, Map<string, number>>;
    /** The same for records that are not there, asked for with a sign-in the website knows. */
    lookedUp: Map<string, Map<string, number>>;
    /** Addresses it was given what it asked for at, and by address the records it was given there. */
    served: Map<string, number>;
    given: Map<string, Map<string, number>>;
    /** The same where it is counted how many it may be given, and only of those that it was handed: whoever has one already is told that nothing is new. */
    handed: Map<string, Map<string, number>>;
    /** Sign-ins that were right. */
    signedIn: number[];
    /** Pages asked for, whatever the answer: how far it roams. */
    pages: Map<string, number>;
    /** The sign-ins and keys that were shown with what was turned away. */
    shown: Set<number>;
    beside: Set<number>;
    /** Answers in a row with nothing in them. */
    clean: number;
    aloneUntil: number;
}

export interface Scales {
    /**
     * Notes how the website answered one request of a program's. Returns the sign its answers
     * now add up to, or null while they do not. from is the network address it came from: a
     * program can go by another name with every request, and is still one visitor there.
     */
    answered(visitor: string, asked: Asked, status: number, from?: string): Sign | null;
    /** Notes that a visitor asked for a page, and returns whether it has asked for enough different ones to be roaming. */
    roams(visitor: string, pathname: string, enough?: number): boolean;
    /** Whether anything is counted of a visitor already. */
    knows(visitor: string): boolean;
    /** Whether a program's answers are still worth learning: it has not yet had enough of them with nothing in them. */
    unproven(visitor: string): boolean;
    /** The addresses a visitor was given something at lately. */
    servedAt(visitor: string): string[];
    /** Which records it was handed at one of them lately, where that is counted (Asked.mostGiven). */
    handedAt(visitor: string, address: string): string[];
    /** Asks, of the latest sign that a visitor's answers added up to, whether they still would by what is known now. Null where nothing can change that. */
    stillAddsUp(visitor: string): (() => boolean) | null;
    /** Whether an answer turned its visitor away, and not as the website turns everybody away there. */
    turnsAway(asked: Asked, status: number): boolean;
    /** The sign-ins and keys that a visitor showed with what it was refused. 0 stands for none. */
    shownBy(visitor: string): number[];
    /** What else they showed with it (Asked.beside). */
    besideOf(visitor: string): number[];
    forget(visitor: string): void;
    /** Forgets what was counted of everybody. */
    clear(): void;
}

/** Whether nothing is there under a name that nobody can guess. */
const isGuessedAtNothing = (pathname: string, status: number): boolean => (status === 404 || status === 410) && isNamedByDigest(pathname);

/** Where so much of what was not there is there after all, for somebody else, the website had a bad moment. Whoever guesses is right once in a while. */
const A_BAD_MOMENT = 3 / 4;

/** whose says whose bars these scales go by: those for programs, or those for people's browsers. isThere is asked whether anybody was given something at an address. */
export function createScales(now: () => number, whose: "enough" | "people" = "enough", isThere: (address: string) => boolean = () => false): Scales {
    const tallies = new Map<string, Tally>();
    let unread = 0;
    /** The addresses that visitors from several different networks are turned away at. */
    const ordinary = createCommon(now, { visitors: ORDINARY_VISITORS, withinMs: WINDOW_MS, forMs: ORDINARY_FOR_MS, most: MOST_WATCHED });
    const habits = createCommon(now, { visitors: HABIT_TIMES, withinMs: A_HABIT_MS, forMs: A_HABIT_MS, most: MOST_WATCHED, isKept: true });
    const isOrdinary = (thing: string) => ordinary.is(thing) || habits.is(thing);
    /** What the latest sign of each visitor goes by. */
    const grounds = new Map<string, () => boolean>();

    function tallyOf(visitor: string): Tally {
        let tally = tallies.get(visitor);
        if (tally === undefined) {
            tally = { missing: new Map(), missingPages: new Map(), refused: new Map(), rejected: new Map(), signIns: new Map(), triedFor: new Map(), unknown: new Map(), runOut: new Map(), records: new Map(), lookedUp: new Map(), served: new Map(), given: new Map(), handed: new Map(), signedIn: [], pages: new Map(), shown: new Set(), beside: new Set(), clean: 0, aloneUntil: 0 };
            remember(tallies, visitor, tally, MOST_VISITORS);
        }
        return tally;
    }

    /** Whether a visitor was given several things in the folder where it now asks for another by its name: an app that brings its list up to date asks for what was deleted, too. */
    function isBesideItsOwn(tally: Tally, pathname: string): boolean {
        const shelf = shelfOf(pathname)?.shelf;
        if (shelf === undefined) {
            return false;
        }
        // Under an API its own parts stand beside each other as well, "/api/shop/prices" and "/api/shop/stores": there only names of their own make one.
        const isAThing = (address: string) => !isApi(address) || isNamedByItself(address);
        return isAThing(pathname) && [...tally.served.keys()].filter((address) => shelfOf(address)?.shelf === shelf && isAThing(address)).length >= BESIDE_EACH_OTHER;
    }

    /** Takes out of a tally what is older than the window. */
    function prune(tally: Tally, at: number) {
        const old = (when: number) => at - when > WINDOW_MS;
        for (const kept of [tally.missing, tally.missingPages, tally.rejected, tally.pages, tally.served]) {
            for (const [key, when] of kept) {
                if (old(when)) {
                    kept.delete(key);
                }
            }
        }
        for (const [key, entry] of tally.refused) {
            if (old(entry.at)) {
                tally.refused.delete(key);
            }
        }
        for (const kept of [tally.unknown, tally.runOut, tally.signIns]) {
            for (const [key, when] of kept) {
                if (old(when)) {
                    kept.delete(key);
                }
            }
        }
        tally.signedIn = tally.signedIn.filter((when) => !old(when));
        for (const byAddress of [tally.records, tally.lookedUp, tally.given, tally.handed, tally.triedFor]) {
            for (const [address, records] of byAddress) {
                for (const [record, when] of records) {
                    if (old(when)) {
                        records.delete(record);
                    }
                }
                if (records.size === 0) {
                    byAddress.delete(address);
                }
            }
        }
    }

    /**
     * Whether the wrong sign-ins were for many names, with a few passwords for each. A website that knows nobody for a while says so to a whole office, and every one of them types their own. Whoever tries
     * one password for each name that there is looks just like it, so it is a sign all the same. But it is one that a right sign-in makes up for.
     */
    const isOfMany = ({ signIns, triedFor, runOut }: Tally): boolean => runOut.size < RUN_OUT_AT_ONCE && triedFor.size * TRIES_FOR_ONE_NAME >= signIns.size;

    /** What is in a tally, leaving out every address that has since turned out to be ordinary. because is told what it goes by, where that may turn out to be ordinary later. */
    function verdict(tally: Tally, { hasKey = false, suspect = false, mostGiven = Number.POSITIVE_INFINITY, walked = 0, pathname, isOnes = false, isAnApps, readsPages = false }: Asked, isGiven: boolean, because: (things: string[], least: number, mayBeThere?: boolean) => void): Sign | null {
        /** How much is enough: for something that looks like a hunter of a while ago, a third. */
        const usual = rules()[whose];
        const enough = (of: keyof Enough) => (suspect ? Math.max(2, Math.ceil(usual[of] / 3)) : usual[of]);
        const mistypes = hasKey ? WITH_A_KEY : 1;
        const counts = (kept: Map<string, unknown>, kind: string) => [...kept.keys()].map((address) => `${kind} ${address}`).filter((thing) => !isOrdinary(thing));
        const [missingAt, missingPagesAt] = [counts(tally.missing, "missing"), counts(tally.missingPages, "missing")];
        const [missing, missingPages] = [missingAt.length, missingPagesAt.length];
        const refusedAt = [...tally.refused].filter(([address, { at, isChallenge }]) => !isOrdinary(`refused ${address}`) && !(isChallenge && now() - at < TO_COME_BACK_MS));
        const refusals = refusedAt.map(([address]) => `refused ${address}`);
        const refused = refusedAt.length;
        const refusedBare = refusedAt.filter(([, entry]) => entry.bare).length;
        const rejected = tally.rejected.size;
        const served = tally.served.size;
        /** Whether what is not there outweighs what was found. Once as much was found as is remembered, nothing does. */
        const outweighs = (gone: number, least: number) => gone >= least && served < MOST_OF_A_KIND;
        // Being turned away counts only in something that is served next to nothing.
        const mostly = (turnedAway: number) => turnedAway >= usual.timesServed * served;
        // Nothing but wrong sign-ins: where a website's own server passes its visitors' sign-ins on, some are right.
        if ((tally.signIns.size + tally.unknown.size >= enough("signIns") || tally.runOut.size >= RUN_OUT_AT_ONCE) && tally.signedIn.length === 0 && served <= 1) {
            return whose === "people" && isOfMany(tally) ? "many-names" : "sign-in";
        }
        // Whatever else somebody is given, they guess all the same. Only a front end on a server of the website's own passes on what its visitors type, and one that guesses may be among
        // them: that is a program that is given data here, and never a page.
        if (isOnes && !(whose === "enough" && served > 1 && !readsPages)) {
            const passwords = [...tally.triedFor].map(([name, tried]) => ({ name, count: tried.size }));
            // So many for one name are nobody's who knows theirs. That another sign-in was right says nothing: whoever guesses may have a name of their own here.
            if (passwords.some(({ name, count }) => name !== "" && !name.startsWith("?") && count >= enough("signIns"))) {
                return "sign-in";
            }
            // One for each of many names: that goes for what somebody runs by hand. Where a website knows nobody for a while, a whole office of people is told that all of theirs are wrong.
            if (isAnApps === false && tally.signedIn.length === 0 && passwords.reduce((all, { count }) => all + count, 0) >= enough("signIns")) {
                return "sign-in";
            }
        }
        // What works every time is a walk all the same, where every record is another person's.
        if (isGiven && Math.max(walked, tally.handed.get(shapeOf(pathname).shape)?.size ?? 0) >= mostGiven) {
            return "harvest";
        }
        for (const [address, records] of tally.records) {
            if (records.size >= enough("records") && records.size >= usual.timesServed * (tally.given.get(address)?.size ?? 0)) {
                // Of course the others are there. Only where the pages of several people ask for what is not is it no walk.
                because([`missing ${address}`], 1, false);
                return "census";
            }
        }
        // A shop's own system looks up fifty articles before it puts them in, and an app asks of each
        // whether it is a favourite. Signed in, that is only a walk for something that is given nothing at all, and has no key of its own.
        if (served === 0 && tally.signedIn.length === 0 && [...tally.lookedUp.values()].some((records) => records.size >= rules().people.records)) {
            return "census";
        }
        // Asking for what is not there is no part of using a website: it need only outweigh what was found.
        if (missing >= mistypes * enough("missing") && outweighs(missing, served)) {
            because(missingAt, mistypes * enough("missing"));
            return "walked";
        }
        if (missingPages >= enough("missingPages") && outweighs(missingPages, served + 1)) {
            because(missingPagesAt, enough("missingPages"));
            return "walked";
        }
        if ((refusedBare >= enough("refusedBare") || refused >= enough("refused")) && mostly(refused)) {
            because(refusals, Math.min(enough("refused"), refusedBare >= enough("refusedBare") ? enough("refusedBare") : enough("refused")));
            return "refused";
        }
        if (rejected >= mistypes * enough("rejected") && mostly(rejected)) {
            return "rejected";
        }
        if (missing + refused + rejected >= mistypes * enough("together") && mostly(missing + refused + rejected)) {
            because([...missingAt, ...refusals], Math.max(1, mistypes * enough("together") - rejected));
            return missing >= refused && missing >= rejected ? "walked" : refused >= rejected ? "refused" : "rejected";
        }
        return null;
    }

    /** Of what a visitor was turned away at, the first address that is one of a kind with this one, or this one. */
    const firstOfItsKind = (tally: Tally, shape: string): string =>
        [tally.missing, tally.missingPages, tally.refused, tally.rejected].flatMap((kept: Map<string, unknown>) => [...kept.keys()]).find((one) => isOneOfAKind(one, shape)) ?? shape;

    function answered(visitor: string, asked: Asked, status: number, from = visitor): Sign | null {
        const at = now();
        const tally = tallyOf(visitor);
        prune(tally, at);
        const method = asked.method.toUpperCase();
        const reads = LOOKS.has(method);
        const api = isApi(asked.pathname) || !reads;
        const its = shapeOf(asked.pathname);
        // Fifty pictures that are not there are one address that has none, also where each is called after somebody.
        const isOne = asked.part === true || asked.isShown === true;
        const shape = asked.isShown === true ? firstOfItsKind(tally, its.shape) : its.shape;
        const record = isOne ? "" : its.record;
        const address = isOne ? shape : asked.pathname;
        const signingIn = method === "POST" && (asked.signsIn === true || isSignIn(asked.pathname));
        /** Whether it counts against its visitor, or for them. Null is for neither. */
        let counted: boolean | null = true;

        if (!asked.bare && tally.refused.get(shape)?.bare === true) {
            // It came back with a sign-in, as it was told to.
            tally.refused.delete(shape);
            tally.records.delete(shape);
        }
        if (signingIn && SIGN_IN_WRONG.has(status)) {
            // Where nobody could see what was tried, each is another one.
            remember(tally.signIns, asked.tried ?? -++unread, at, MOST_OF_A_KIND);
            if (asked.tried !== undefined && asked.named !== undefined) {
                const passwords = tally.triedFor.get(asked.named) ?? new Map<string, number>();
                remember(passwords, `${asked.tried}`, at, MOST_OF_A_KIND);
                remember(tally.triedFor, asked.named, passwords, MOST_OF_A_KIND);
            }
        } else if (isGuessedAtNothing(asked.pathname, status)) {
            // Whoever sends the layers of a program, or keeps what was built, asks whether each is there already. Nobody guesses such a name, and nobody gains anything by having it wrong.
            counted = null;
        } else if ((status === 404 || status === 410) && (asked.isProven === true || (record === "" ? asked.isOnAShelf === true || isBesideItsOwn(tally, asked.pathname) : asked.bare && !reads))) {
            // A front end on a server of its own, say: it asks for whatever its visitors ask it for, dead links and all, and every scanner is one of them. And an article
            // that is gone is no address that somebody tries. What is only sent to a thing that is not there tells its sender nothing: a box of machines sends what each of them
            // reads, also of those that nobody has entered yet.
            counted = false;
        } else if (status === 404 || status === 410) {
            if (record !== "") {
                // One record that is not there, at an address that is: asking for records, not for
                // addresses. Where the browsers of several visitors are told so, that is how the page works.
                if (!ordinary.note(`missing ${shape}`, from) && asked.hasKey !== true) {
                    const kept = asked.bare ? tally.records : tally.lookedUp;
                    const records = kept.get(shape) ?? new Map<string, number>();
                    remember(records, record, at, MOST_OF_A_KIND);
                    remember(kept, shape, records, MOST_OF_A_KIND);
                }
            } else if (!ordinary.note(`missing ${address}`, from) && !(asked.hasKey === true && isNamedByItself(address))) {
                // Whoever has a key asks for things by their names as well: whether twenty new packages are there yet, or each article of a list.
                remember(api ? tally.missing : tally.missingPages, address, at, MOST_OF_A_KIND);
            }
        } else if (status === 401 && asked.signIn !== undefined && !signingIn) {
            // A sign-in the website does not know, or knows no more: refused everywhere for that one
            // reason. An app opened in the morning asks ten addresses with last night's. Showing one
            // sign-in after another is guessing them, for a program that is run by hand: behind the browser that a company gives to all of its people there are as many as it has
            // people, and behind an app as many as have it on that mobile network.
            counted = whose !== "people" && asked.isAnApps !== true;
            remember(counted ? tally.unknown : tally.runOut, asked.guess ?? asked.signIn, at, counted ? MOST_OF_A_KIND : RUN_OUT_AT_ONCE);
        } else if ((status === 401 || status === 403) && asked.hasKey === true && (record !== "" ? asked.isProven === true : isNamedByItself(address))) {
            // Many a system says "you may not" of what is not there, on purpose. Whoever has a key and asks for one thing by its name is told nothing else by it, and nor is
            // whoever has one that the website is known to take.
            counted = false;
        } else if (status === 401 || status === 403) {
            if (!ordinary.note(`refused ${shape}`, from)) {
                remember(tally.refused, shape, { at, bare: asked.bare, isChallenge: asked.isChallenge === true && asked.bare }, MOST_OF_A_KIND);
                // A system that brings two others alike asks for a thousand things by their numbers, before it makes those that are missing. Where a website says "you may not" of
                // what is not there, all of them are one address.
                if (record !== "" && !(status === 403 && asked.isSystems === true)) {
                    const records = tally.records.get(shape) ?? new Map<string, number>();
                    remember(records, record, at, MOST_OF_A_KIND);
                    remember(tally.records, shape, records, MOST_OF_A_KIND);
                }
            }
        } else if (REJECTED.has(status) && api) {
            remember(tally.rejected, shape, at, MOST_OF_A_KIND);
        } else {
            counted = false;
            if (status >= 200 && status < 400) {
                // What it was given. A sign-in that was right is told apart from an address that was served.
                if (signingIn) {
                    tally.signedIn.push(at);
                    tally.signedIn = tally.signedIn.slice(-2 * rules()[whose].signIns);
                } else {
                    remember(tally.served, shape, at, MOST_OF_A_KIND);
                    for (const kept of record === "" ? [] : asked.mostGiven !== undefined && status < 300 ? [tally.given, tally.handed] : [tally.given]) {
                        const records = kept.get(shape) ?? new Map<string, number>();
                        remember(records, record, at, MOST_OF_A_KIND);
                        remember(kept, shape, records, MOST_OF_A_KIND);
                    }
                }
            }
        }

        // What an old app asks for beside what is there still, and whoever shows a sign-in, is noted for longer.
        const isAtHome = !asked.bare || [...tally.served.keys()].some(isApi);
        if (isAtHome && api && tally.missing.size > 0 && (counted || tally.served.size === 1)) {
            const hour = `${from} ${Math.floor(at / AN_HOUR_MS)}`;
            [...tally.missing.keys()].forEach((gone) => habits.note(`missing ${gone}`, hour));
        }

        if (counted) {
            if (tally.shown.size < MOST_OF_A_KIND) {
                tally.shown.add(asked.mark ?? 0);
            }
            (asked.beside?.() ?? []).slice(0, Math.max(0, MOST_OF_A_KIND - tally.beside.size)).forEach((one) => tally.beside.add(one));
            // One that is refused something again is worth watching again.
            tally.clean = 0;
            tally.aloneUntil = 0;
        } else if (counted === false && ++tally.clean >= CLEAN_ENOUGH) {
            tally.clean = 0;
            tally.aloneUntil = at + LEFT_ALONE_MS;
        }
        let because: (() => boolean) | undefined;
        const sign = verdict(tally, asked, status >= 200 && status < 300, (things, least, mayBeThere = true) => {
            because = () => {
                const left = things.filter((thing) => !isOrdinary(thing));
                return left.length >= least && left.filter((thing) => mayBeThere && thing.startsWith(MISSING) && isThere(thing.slice(MISSING.length))).length < A_BAD_MOMENT * left.length;
            };
        });
        if (sign !== null) {
            grounds.delete(visitor);
            if (because !== undefined) {
                remember(grounds, visitor, because, MOST_VISITORS);
            }
        }
        return sign;
    }

    function roams(visitor: string, pathname: string, enough = ROAMING): boolean {
        const at = now();
        const tally = tallyOf(visitor);
        for (const [page, when] of tally.pages) {
            if (at - when > WINDOW_MS) {
                tally.pages.delete(page);
            }
        }
        remember(tally.pages, pathname, at, MOST_OF_A_KIND);
        return tally.pages.size >= enough;
    }

    const knows = (visitor: string): boolean => tallies.has(visitor);

    function unproven(visitor: string): boolean {
        return now() >= (tallies.get(visitor)?.aloneUntil ?? 0);
    }

    function turnsAway(asked: Asked, status: number): boolean {
        const { shape } = shapeOf(asked.pathname);
        return status >= 400 && status < 500 && !isGuessedAtNothing(asked.pathname, status) && ![`missing ${asked.part === true ? shape : asked.pathname}`, `missing ${shape}`, `refused ${shape}`].some(isOrdinary);
    }

    const shownBy = (visitor: string): number[] => [...(tallies.get(visitor)?.shown ?? [])];
    const besideOf = (visitor: string): number[] => [...(tallies.get(visitor)?.beside ?? [])];

    function forget(visitor: string) {
        tallies.delete(visitor);
        grounds.delete(visitor);
    }

    const stillAddsUp = (visitor: string): (() => boolean) | null => grounds.get(visitor) ?? null;

    const servedAt = (visitor: string): string[] => [...(tallies.get(visitor)?.served.keys() ?? [])];
    const handedAt = (visitor: string, address: string): string[] => [...(tallies.get(visitor)?.handed.get(address) ?? [])].filter(([, when]) => now() - when <= WINDOW_MS).map(([record]) => record);

    return { answered, roams, knows, unproven, servedAt, handedAt, stillAddsUp, turnsAway, shownBy, besideOf, forget, clear: () => [tallies, grounds].forEach((kept) => kept.clear()) };
}
