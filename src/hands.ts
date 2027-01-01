// One hand with the logins of several people.
//
// Whoever looks for a way to what belongs to others makes two accounts. With one of them they read something, and with the other they ask for the very same: where a website never looks whose
// a thing is, all that it has is open to everybody with an account. One that does look says no. A single no means nothing, somebody was sent a link that is not for them. But here one and the
// same program was given a thing as the one and is refused it as the other, and so it goes on with the next thing. No customer does that, and no app of theirs.
//
// What some people have every reason to do looks a little like it, so only this much is looked at:
//
//   - Programs that a person runs by hand (isOnesOwnTool in hunt.ts), and none that is known to ask for many. The pages of a website may be made by a server of its own, with the same programs.
//   - Logins that the website was seen to hand out to somebody who typed a name for them, so that it is certain that they are two people's. Whoever signs in twice is one.
//   - What was given first and refused after that. Whoever has a parcel's number and three shops to ask tries one after the other, stops where they are given it, and does the same again in five
//     minutes to see where the parcel is. So what somebody was refused before anybody had it says nothing, from then on.
//   - What is one and the same thing for both. An accountant's script goes through the months of two customers, and one of them began in April. So either nobody can guess what the thing is called, or
//     that login has some of its own there, under other names. Where both were given one by the same name everybody has a number 5 of their own there, or it is for whoever is a member. And where the
//     other was refused something there as well that nobody had, somebody goes through one list with each of them.
//   - What nobody did anything to in between. Two programs may share one list of jobs, and what is done is gone.
//   - The thing that an address names, and not the address. Behind the link of one project a page may ask for its members, its files and its bills all at once.
//
// That leaves hardly anybody, and not nobody: a colleague is sent three links, or a website has its own rules tested. So whether anybody is locked out for it is written in the rules (noted in rules.ts).

import { isUnguessable } from "./hunt.js";
import { rules } from "./rules.js";
import { remember } from "./small.js";

/** A login in somebody's hand: what it is held by (SignIn in logins.ts), whose it is, and the plugin's own name for a program that shows it at an address. */
export interface InHand {
    id: number;
    whose: number;
    name: string;
}

export interface Hands {
    /** Notes what the website answered a program that asked for something with a login. Returns the logins that have been at it once it is enough, and none otherwise. */
    answered(hand: string, asked: { host: string; pathname: string; method: string }, login: InHand, status: number): InHand[];
    /** Forgets what is known of a hand, and leaves it alone for as long as that: a script that does the same all day is one piece of news. */
    forget(hand: string, forMs?: number): void;
    clear(): void;
}

/** A refusal counts for so long, and only of what others had been given as shortly before. */
const WINDOW_MS = 10 * 60_000;
/** What speaks for somebody is kept for longer than what speaks against them. */
const KEPT_MS = 60 * 60_000;
/** So many different things that somebody was refused, and others had been given. */
const THINGS_TRIED = 3;
/** More people than that nobody plays by hand. */
const MOST_PEOPLE = 6;
const MOST_HANDS = 100;
/** Of so many things it is kept that somebody was given them, and as many that they were refused. */
const MOST_THINGS = 100;
/** An address names no more things than that, one inside the other. */
const MOST_INSIDE = 4;

/** Whoever a login belongs to, as one hand shows it: the login that they came with last, and what they were given and refused, each thing with when that was last. */
interface Person {
    login: InHand;
    at: number;
    given: Map<string, { at: number }>;
    /** What they were refused while somebody else had it. Of a login that the website said it does not know (401) that counts once it takes it again. */
    tried: Map<string, { at: number; id: number; isKnown: boolean }>;
    /** What they were refused before anybody had been given it, or long after that. */
    first: Map<string, { at: number }>;
}

/** The things that an address names, each by the address as far as that: "/api/teams/7" and "/api/teams/7/files/9" of "/api/teams/7/files/9/text". Every host has things of its own. */
export function thingsNamedIn(host: string, pathname: string): string[] {
    const stands = rules().addresses.record;
    const parts = pathname.slice(0, 300).split("/");
    return parts.flatMap((part, at) => (stands.test(part) ? [host + parts.slice(0, at + 1).join("/")] : [])).slice(0, MOST_INSIDE);
}

/** Where a thing's own name begins: "/api/letters/" is what "/api/letters/1001" is one of. */
const beginsAt = (thing: string): number => thing.lastIndexOf("/") + 1;
const among = (thing: string): string => thing.slice(0, beginsAt(thing));

export function createHands(now: () => number): Hands {
    const hands = new Map<string, Map<number, Person>>();
    /** Until when a hand is left alone. */
    const rests = new Map<string, number>();

    const isLately = (one: { at: number } | undefined) => one !== undefined && now() - one.at <= WINDOW_MS;

    /** Who is in a hand, without what is too old to be kept. */
    function peopleIn(hand: string): Map<number, Person> {
        const isOld = ({ at }: { at: number }) => now() - at > KEPT_MS;
        const people = hands.get(hand) ?? new Map<number, Person>();
        for (const [whose, person] of people) {
            if (isOld(person)) {
                people.delete(whose);
            }
            for (const kept of [person.given, person.tried, person.first]) {
                [...kept].filter(([, one]) => isOld(one)).forEach(([thing]) => kept.delete(thing));
            }
        }
        remember(hands, hand, people, MOST_HANDS);
        return people;
    }

    /** The things that somebody was refused and that are others' for certain. */
    function othersThings({ given, tried }: Person, others: Person[]): string[] {
        const isOnAList = new Set(others.flatMap((other) => [...other.first.keys()].map(among)));
        /** Among what they were given something: whether all of that is theirs alone. */
        const isOwn = new Map<string, boolean>();
        for (const thing of given.keys()) {
            isOwn.set(among(thing), isOwn.get(among(thing)) !== false && !others.some((other) => other.given.has(thing)));
        }
        const counted = [...tried].filter(([thing, one]) => isLately(one) && one.isKnown && !isOnAList.has(among(thing)));
        return counted.map(([thing]) => thing).filter((thing) => isOwn.get(among(thing)) ?? isUnguessable(thing.slice(beginsAt(thing))));
    }

    function answered(hand: string, { host, pathname, method }: { host: string; pathname: string; method: string }, login: InHand, status: number): InHand[] {
        const isGiven = status >= 200 && status < 300;
        const things = thingsNamedIn(host, pathname);
        const isAwaited = isGiven && [...(hands.get(hand)?.get(login.whose)?.tried.values() ?? [])].some(({ id, isKnown }) => id === login.id && !isKnown);
        const saysNothing = things.length === 0 ? !isAwaited : !isGiven && ![401, 403, 404].includes(status);
        if (saysNothing || (rests.get(hand) ?? 0) > now()) {
            return [];
        }
        const [people, at] = [peopleIn(hand), now()];
        const person: Person = people.get(login.whose) ?? { login, at, given: new Map(), tried: new Map(), first: new Map() };
        Object.assign(person, { login, at });
        remember(people, login.whose, person, MOST_PEOPLE + 1);
        const others = [...people.values()].filter((one) => one !== person);
        const { given, tried, first } = person;
        if (isGiven && !["GET", "HEAD"].includes(method)) {
            // Whatever was done to it, others may not find it as it was: it is finished, moved or gone.
            for (const thing of things.slice(-1)) {
                [person, ...others].forEach((one) => [one.given, one.tried].forEach((kept) => kept.delete(thing)));
            }
        } else if (isGiven) {
            // Where the website had said that it does not know them, of this very thing, it had lost its memory for a moment: what else it said then says nothing either.
            const wasLost = things.some((thing) => tried.get(thing)?.isKnown === false);
            [...tried].filter(([thing, one]) => things.includes(thing) || (wasLost && !one.isKnown)).forEach(([thing]) => tried.delete(thing));
            things.forEach((thing) => remember(given, thing, { at }, MOST_THINGS));
        } else {
            // Of what stands inside something else it is the outermost that they were not given: whoever is no member of a team is refused all that it has.
            const thing = things.find((one) => !given.has(one));
            if (thing !== undefined && (first.has(thing) || !others.some((other) => isLately(other.given.get(thing))))) {
                remember(first, thing, { at }, MOST_THINGS);
            } else if (thing !== undefined) {
                remember(tried, thing, { at, id: login.id, isKnown: status !== 401 }, MOST_THINGS);
            }
        }
        if (isGiven) {
            [...tried.values()].filter((one) => one.id === login.id).forEach((one) => Object.assign(one, { isKnown: true }));
        }
        // Where there is more than can be kept nobody can say what came first.
        const isTooMuch = people.size > MOST_PEOPLE || [person, ...others].some((one) => one.given.size >= MOST_THINGS || one.first.size >= MOST_THINGS);
        const theirs = isTooMuch || tried.size < THINGS_TRIED ? [] : othersThings(person, others);
        return theirs.length < THINGS_TRIED ? [] : [login, ...others.filter((other) => theirs.some((thing) => other.given.has(thing))).map((other) => other.login)];
    }

    function forget(hand: string, forMs = 0) {
        hands.delete(hand);
        if (forMs > 0) {
            remember(rests, hand, now() + forMs, MOST_HANDS);
        }
    }

    return { answered, forget, clear: () => [hands, rests].forEach((kept) => kept.clear()) };
}
