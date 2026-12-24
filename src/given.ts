// What the website gives to whom.
//
// Most of what is stolen from websites is not broken out of them. It is given to whoever asks: an address
// that hands out every customer, because somebody forgot to ask who is asking. The first request to such an
// address has no trick in it, and works. What tells it from an ordinary one is what comes back, and how
// that address is used by everybody else.
//
// So this file keeps, for each address of the website, how it is used: whether the people who come by it in
// their browsers are signed in. Many a website gives everybody a cookie, so only a sign-in counts for that which the website
// is known to go by. It keeps which addresses something that hunts was at. Those are on guard for a day, whoever comes next and
// under whatever name, but never where people who are not signed in were given something before: a list that is for
// everybody stays so, however many hunt there. And it keeps what the owner said of an address: that it is meant to be open, or
// that it is to be shut.
//
// A list that is named for people or their orders, and that nobody in a browser was given any of in the week or more since the plugin came, is one that the website forgot,
// more often than a new page. So it is shut first, and its owner is asked. A word of theirs opens it, and so do the first three people who come by it.
//
// Whether somebody is signed in nobody can see from outside: anybody can write a sign-in down. So this file also keeps
// what the website itself says of one. It gave something to that sign-in where it turns away whoever shows none, so it knows
// it. Or it said that it does not. Where neither has happened a person in a browser is taken at their word.
//
// An address stands here without what stands for one record in it (shapeOf in hunt.ts). Of its visitors nothing is
// kept but the network they came from, and only until three of them are known. Of a sign-in it is a number that nobody can
// read it from.

import { createCommon, remember } from "./small.js";

/** What is for nobody who is not signed in: a key that opens something, or what is known of people. */
export type Loot = "keys" | "people";

/** How a request shows who it is from: with a cookie, with a token as pages and apps send it, with a key as programs have one, or not at all. */
export type Shows = "nothing" | "a cookie" | "a token" | "a key";

/** What the service hands out of this with its list: what the owner said, and what all copies of the plugin on this website know together. */
export interface Handed {
    /** Addresses the owner says are meant for everybody, and those the owner wants shut for whoever is not signed in. */
    open: Set<string>;
    shut: Set<string>;
    /**
     * Addresses that gave such things to somebody who was not signed in, those among them of which that is known for less than a day, those that
     * gave them to somebody in a browser, and those that something hunted at.
     */
    leaky: Set<string>;
    fresh: Set<string>;
    used: Set<string>;
    guarded: Set<string>;
    /** Programs of the website's own that are given such things as they always were, by the plugin's own names for them, and those that ask on behalf of many visitors. */
    callers: Set<string>;
    relays: Set<string>;
    /** Whether it is known by now which programs those are: it takes a day. And whether somebody has looked for a week, so that an address where nobody was given anything is one that nobody uses. */
    knows: boolean;
    settled: boolean;
    /** Whether the service knows of somebody who was let go because the website had a bad moment. One from before refuses whatever it does not know. */
    knowsOver: boolean;
}

/** What visitors from so many networks did at an address within a day is how it is used. */
const USUAL_VISITORS = 3;
/** So many things with names of their own make a shelf. */
const ON_A_SHELF = 3;
/** A program is known by so many networks that it came from. */
const MOST_NETWORKS = 8;
const AN_HOUR_MS = 60 * 60_000;
const A_DAY_MS = 24 * AN_HOUR_MS;
/** A small website has pages that somebody opens once in some days. */
const A_WEEK_MS = 7 * A_DAY_MS;
export const A_MONTH_MS = 30 * A_DAY_MS;

/** Who asks at an address: whether it is a program that somebody runs by hand, whether the address was new when they asked (isNew, below), whether it shows a sign-in that nobody has said anything of yet, and the plugin's own name for such a one there. */
export interface Asker {
    isTool: boolean;
    isNew: boolean;
    showsSignIn: boolean;
    caller: string;
    network: string;
}

export interface Given {
    /** Whether this copy of the plugin sees what the website says to people in browsers. Where it does not, it cannot know that nobody of them was ever given something. */
    sees: boolean;
    /** Notes that somebody was given something at an address. */
    gave(address: string, isSeen: boolean): void;
    isThere(address: string): boolean;
    /** The same, where the answer was seen: nobody only took it to be there. */
    isSeenThere(address: string): boolean;
    /** Notes that somebody came by an address in a browser, and whether they are signed in, for certain. */
    note(address: string, isSignedIn: boolean, network: string): void;
    /** Puts an address on guard for a day. Returns whether it was not before. */
    guard(address: string): boolean;
    isGuarded(address: string): boolean;
    /** Whether what an address gives is for nobody who is not signed in: the owner said so, the people who come by it all are, or it is on guard and nobody else ever came by it. */
    isWatched(address: string): boolean;
    /**
     * Whether nobody in a browser was ever given such things there, as far as that is known for certain, and nobody has looked at what it says today. Only asked of
     * lists of people (isAListOfPeople in hunt.ts): on many a website each page has a name of its own, and somebody is always the first. what is the address with the
     * names of what it was asked with.
     */
    isNew(address: string, what: string): boolean;
    /** Notes that somebody who showed nothing was turned away, or was given something. what is the address with the names of what it was asked with. */
    refuses(what: string): void;
    givesAnybody(what: string): void;
    /** Whether somebody who showed nothing was given something there. */
    isGivenAnybody(what: string): boolean;
    /** Whether whoever shows nothing is turned away there, all of them. */
    isClosed(what: string): boolean;
    /** Notes that somebody who showed nothing was given something by its name, and says whether several such things stand beside each other there: whoever asks for one more looks a thing up, and walks nowhere. */
    putsOn(shelf: string, name: string): void;
    isAShelf(shelf: string): boolean;
    /** Notes that a sign-in was given something, and says whether the website knows it: by this, where it turns away whoever shows none, or from before. */
    takes(what: string, signIn: number): boolean;
    /** Notes that the website said it knows no such sign-in, and that it took something from one: whoever has just signed in may show what a guest showed before. */
    turnsAway(signIn: number): void;
    hears(signIn: number): void;
    isKnown(signIn: number | undefined): boolean;
    isUnknown(signIn: number | undefined): boolean;
    /** Whether an address gave such things to somebody who was not signed in, or its owner had to shut it. Showing a sign-in there says nothing by itself. */
    isOpen(address: string): boolean;
    /** Notes that a program came by such an address that shows who it is: it is one of the website's own, also once nobody remembers that. */
    comesBy(caller: string, network: string): void;
    /** Whether what an address gives to somebody who is not signed in is to be looked at before it goes out. what is the address with the names of what it was asked with. */
    isToBeLookedAt(address: string, what: string, isTool: boolean): boolean;
    /** Notes that there was nothing of the kind in it. */
    isClean(what: string): void;
    /** Whether people who are not signed in are given such things there on the website's own pages. */
    isForEverybody(address: string): boolean;
    /** Whether something of the kind is kept back from somebody who is not signed in. Where it is not, that they were given it is noted. */
    keeps(address: string, asker: Asker): boolean;
    /** What the service handed out last, where it knows of all this. */
    handed: Handed | null;
}

export function createGiven(now: () => number): Given {
    const started = now();
    const usual = createCommon(now, { visitors: USUAL_VISITORS, withinMs: A_DAY_MS, forMs: A_DAY_MS });
    /** Since when people who are signed in come by an address, and until when it counts that somebody did who is not. */
    const signedInSince = new Map<string, number>();
    const cameWithout = new Map<string, number>();
    /** Who was turned away where. On a small website they may come one a day. */
    const turnedAway = createCommon(now, { visitors: USUAL_VISITORS, withinMs: A_MONTH_MS, forMs: A_MONTH_MS });
    /** Until when each of these is known. */
    const [there, seenThere, guarded, clean, harmless, refusing, giving] = [new Map<string, number>(), new Map<string, number>(), new Map<string, number>(), new Map<string, number>(), new Map<string, number>(), new Map<string, number>(), new Map<string, number>()];
    const [known, unknown] = [new Map<number, number>(), new Map<number, number>()];
    const stands = <K>(until: Map<K, number>, what: K) => (until.get(what) ?? 0) > now();
    /** Since when it is known that an address gives such things to somebody who is not signed in. */
    const leaky = new Map<string, number>();
    /** Addresses that gave such things to somebody in a browser who was not signed in. */
    const used = new Map<string, number>();
    /** The first names of things that anybody is given in one folder. */
    const shelves = new Map<string, Set<string>>();
    /** The programs that were given such things here: when first, when last, and from which networks. */
    const callers = new Map<string, { first: number; last: number; networks: Set<string> }>();

    /**
     * Whether the people who come by an address are all signed in: several of them, for a day, and nobody else in a month. Where three patients are the
     * first to look at a list of clinics it is not theirs yet. And where others are turned away one after the other it was not theirs after all.
     */
    const isTheirs = (address: string) => usual.is(`signed in ${address}`) && now() - (signedInSince.get(address) ?? now()) >= A_DAY_MS && !stands(cameWithout, address);
    const isGuarded = (address: string) => stands(guarded, address) || given.handed?.guarded.has(address) === true;
    const isShut = (address: string) => given.handed?.shut.has(address) === true;
    /** Whether it is certain that nobody in a browser was ever given such things at an address without being signed in: whoever would know that has been there for a day. */
    const isUnused = (address: string) => {
        const { handed, sees } = given;
        const isSeen = stands(used, address) || handed?.used.has(address) === true;
        return sees && !isSeen && (now() - started >= A_DAY_MS || (handed?.leaky.has(address) === true && !handed.fresh.has(address)));
    };
    const isWatched = (address: string) => isShut(address) || isTheirs(address) || (isGuarded(address) && isUnused(address));
    /** The same as isUnused, of an address that is not known yet to give such things: for a week somebody has looked, here or on another copy of the website. */
    const isUnheardOf = (address: string) => given.sees && !stands(used, address) && given.handed?.used.has(address) !== true && (now() - started >= A_WEEK_MS || given.handed?.settled === true);
    const comesBy = (caller: string, network: string) => {
        const { first = now(), networks = new Set<string>() } = callers.get(caller) ?? {};
        remember(callers, caller, { first, last: now(), networks: new Set([...networks, network].slice(-MOST_NETWORKS)) });
    };

    const given: Given = {
        handed: null,
        sees: false,
        gave(address, isSeen) {
            remember(there, address, now() + A_DAY_MS);
            if (isSeen) {
                // Longer than the other: what a partner fetches once a night was there yesterday, also on the day on which it is switched off.
                remember(seenThere, address, now() + A_MONTH_MS);
            }
        },
        isThere: (address) => stands(there, address),
        isSeenThere: (address) => stands(seenThere, address),
        note(address, isSignedIn, network) {
            if (!isSignedIn) {
                remember(cameWithout, address, now() + A_MONTH_MS);
                return;
            }
            remember(signedInSince, address, signedInSince.get(address) ?? now());
            usual.note(`signed in ${address}`, network);
        },
        guard(address) {
            const isNews = !isGuarded(address);
            remember(guarded, address, now() + A_DAY_MS);
            return isNews;
        },
        isGuarded,
        isWatched,
        isNew: (address, what) => isUnheardOf(address) && !stands(harmless, what),
        refuses: (what) => remember(refusing, what, now() + A_MONTH_MS),
        givesAnybody: (what) => remember(giving, what, now() + A_MONTH_MS),
        isGivenAnybody: (what) => stands(giving, what),
        isClosed: (what) => stands(refusing, what) && !stands(giving, what),
        putsOn(shelf, name) {
            const names = shelves.get(shelf) ?? new Set<string>();
            if (names.size < ON_A_SHELF) {
                remember(shelves, shelf, names.add(name));
            }
        },
        isAShelf: (shelf) => (shelves.get(shelf)?.size ?? 0) >= ON_A_SHELF,
        takes(what, signIn) {
            // Where some of it is for everybody and some is not, being given something says nothing.
            if (!given.isClosed(what) && !stands(known, signIn)) {
                return false;
            }
            // The one that was used last makes room last.
            known.delete(signIn);
            remember(known, signIn, now() + A_MONTH_MS);
            unknown.delete(signIn);
            return true;
        },
        turnsAway(signIn) {
            known.delete(signIn);
            remember(unknown, signIn, now() + AN_HOUR_MS);
        },
        hears: (signIn) => void unknown.delete(signIn),
        isKnown: (signIn) => signIn !== undefined && stands(known, signIn),
        isUnknown: (signIn) => signIn !== undefined && stands(unknown, signIn),
        isOpen: (address) => leaky.has(address) || given.handed?.leaky.has(address) === true || isShut(address),
        comesBy,
        isToBeLookedAt(address, what, isTool) {
            return given.handed?.open.has(address) !== true && (isTool || isWatched(address) || !stands(clean, what));
        },
        isForEverybody: (address) => given.handed?.open.has(address) === true || usual.is(`given ${address}`),
        // One more of its answers is looked at once an hour.
        isClean(what) {
            remember(clean, what, now() + AN_HOUR_MS);
            // Nobody waits for that: an address where there was nothing is no new one for a day.
            remember(harmless, what, now() + A_DAY_MS);
        },
        keeps(address, { isTool, isNew, showsSignIn, caller, network }) {
            const [at, { handed }] = [now(), given];
            const since = leaky.get(address) ?? at;
            remember(leaky, address, since);
            // People who are not signed in are given it on the website's own pages: then it is there for everybody.
            if (!isShut(address) && given.isForEverybody(address)) {
                return false;
            }
            if (!isTool) {
                if (isWatched(address) || isNew) {
                    if (turnedAway.note(address, network) && !isShut(address)) {
                        // So many different people do not all come by mistake.
                        remember(cameWithout, address, at + A_MONTH_MS);
                        remember(used, address, at + A_MONTH_MS);
                    }
                    return true;
                }
                usual.note(`given ${address}`, network);
                remember(used, address, at + A_MONTH_MS);
                return false;
            }
            if (!showsSignIn && isShut(address)) {
                return true;
            }
            // A program of the website's own asks as it always did, and comes again: by the hour, or once a night from the same place. Which those
            // are nobody knows in the first day. And one that shows a sign-in, a system with a key say, nobody looked at until it was
            // known that this address asks for none.
            const seen = callers.get(caller);
            const isOld = at - since >= A_DAY_MS || ((handed?.leaky.has(address) === true || isShut(address)) && handed?.fresh.has(address) === false);
            const knows = showsSignIn ? isOld : (handed?.knows ?? at - started >= A_DAY_MS);
            const isOwn = handed?.callers.has(caller) === true || (seen !== undefined && (seen.last - seen.first >= AN_HOUR_MS || seen.networks.has(network)));
            if (knows && !isOwn) {
                return true;
            }
            comesBy(caller, network);
            return false;
        },
    };
    return given;
}
