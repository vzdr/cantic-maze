// What this website says along with whatever it answers.
//
// Most websites put a few headers on all that they answer: what made it, what a browser may do with it, which of their machines it was, a number for each request. A made-up file that
// lacks them is told from the website's own by that alone. The maze service sees the website only from outside, where whatever stands in front has added something of its own by then: said
// here as well, it would be there twice. So the plugin goes by what went out right here. What all of the website's latest answers said, a made-up one says too, in the same letters and
// the same order.
//
//   - Only answers to strangers count: nobody who shows a login is looked at.
//   - Each of them went to another visitor, and is of another address. What they have in common is about no visitor, and about no single page.
//   - Only what stands beside an answer is looked at, never what is in it. All of it stays in this program, and is gone with it.
//   - Nothing is said that does more than stand there: no cookie, no order to a cache or to a server in front (OF_THIS_ONE in view.ts, DOES_MORE).

import { isPage } from "./leaks.js";
import { OF_THIS_ONE } from "./view.js";

/** Headers one after the other, each in the letters it was written in. */
export type Lines = [name: string, value: string][];

export interface House {
    /** Notes what the website said along with an answer to a stranger. whom is where they came from. Both that and the lines are only asked for where something may come of it. */
    hears(type: string, pathname: string, whom: () => string, lines: () => Lines): void;
    /** What the website says with every answer of such a kind, and one of those as it was written. Undefined as long as too little is known. */
    says(type: string): { headers: Lines; like: Lines } | undefined;
}

/** So many answers of each kind are kept, and from so many on it is known what they have in common. */
const MOST = 8;
const ENOUGH = 3;
/** So long after the last one a newer answer takes an older one's place: what a website says changes with its next version. */
const ANOTHER_AFTER_MS = 60_000;
/** Whatever is longer than this is left out. */
const LONGEST = 2048;
/** From so many letters on that are others each time, something is a number that is drawn for each answer. */
const DRAWN = 8;

/** What does more than stand beside one answer: for the browser, for whatever stands in front or for Next.js. And what says how much one visitor has left, and what time it is. */
const DOES_MORE =
    /^(?:refresh|clear-site-data|service-worker-allowed|speculation-rules|(?:x-)?sourcemap|set-login|date|upgrade|trailer|te|proxy-.*|(?:x-)?ratelimit.*|x-(?:middleware|action|litespeed|lighttpd|reproxy|cache-enabled).*)$/;
const isLeftOut = (name: string) => name !== "content-language" && (OF_THIS_ONE.test(name) || DOES_MORE.test(name));

/** How long something took, as servers write it: 0.012345, 12.3ms, 12 ms. */
const TOOK = /^\d{1,6}(?:\.\d{1,12} ?(?:ms|s|us)?| ?(?:ms|s|us))$/;
/** A network address: whoever asked may be in there. */
const AN_ADDRESS = /(?:\d{1,3}\.){3}\d{1,3}|(?:[0-9a-f]{0,4}:){3}/i;

/** A page, data or a file: many a website says something else with each of them. */
const kindOf = (type: string) => (isPage(type) ? "page" : /^application\/(?:[\w.+-]+\+)?json\b/i.test(type.trim()) ? "data" : "file");

interface Heard {
    whom: string;
    pathname: string;
    at: number;
    lines: Lines;
}

/** Takes one of several, by chance. */
type Any = <T>(list: ArrayLike<T>) => T;
const byChance: Any = (list) => list[Math.floor(Math.random() * list.length)];

/** How long something took this time: about as long as before. */
function tookAbout(value: string, anyOf: Any): string {
    let isFirst = true;
    return value.replace(/\d/g, (digit) => {
        const stays = isFirst;
        isFirst &&= digit === "0";
        return stays ? digit : anyOf("0123456789");
    });
}

/** What one more answer would say, after several said this. Undefined where that cannot be told, or may be about whoever asked. */
function oneMore(values: string[], anyOf: Any): string | undefined {
    const [first] = values;
    if (values.every((value) => value === first)) {
        return first;
    }
    if (values.every((value) => TOOK.test(value))) {
        return tookAbout(anyOf(values), anyOf);
    }
    if (values.some((value) => AN_ADDRESS.test(value))) {
        return undefined;
    }
    const isAlwaysNew = new Set(values).size === values.length && values.every(({ length }) => length === first.length);
    // Each place takes a letter that stood there before: what is always the same in such a number stays as it is.
    const places = isAlwaysNew ? Array.from({ length: first.length }, (_, at) => values.map((value) => value[at])) : [];
    const drawn = places.filter((letters) => new Set(letters).size > 1).flat();
    if (drawn.length >= DRAWN * values.length && drawn.every((letter) => /[\w+/=-]/.test(letter))) {
        return places.map(anyOf).join("");
    }
    // One of several machines, say: that more than one visitor was told.
    const shared = values.filter((value, at) => values.indexOf(value) !== at);
    return shared.length > 0 ? anyOf(shared) : undefined;
}

/** What an answer said under each name, in small letters. */
function byName(lines: Lines): Map<string, string> {
    const all = new Map<string, string>();
    for (const [name, value] of lines) {
        const [lower, before] = [name.toLowerCase(), all.get(name.toLowerCase())];
        all.set(lower, before === undefined ? value : `${before}, ${value}`);
    }
    return all;
}

const isEnough = (said: Heard[]) => new Set(said.map(({ whom }) => whom)).size >= ENOUGH && new Set(said.map(({ pathname }) => pathname)).size >= ENOUGH;

export function createHouse(now: () => number, anyOf: Any = byChance): House {
    const heard = new Map<string, Heard[]>();
    return {
        hears(type, pathname, whom, lines) {
            const [kind, at] = [kindOf(type), now()];
            const known = heard.get(kind) ?? [];
            const isSoon = known.length > 0 && at - known[known.length - 1].at < ANOTHER_AFTER_MS;
            if (known.length >= MOST && isSoon) {
                return;
            }
            const who = whom();
            const alike = known.filter((one) => one.whom === who || one.pathname === pathname);
            const goes = alike.length > 0 || known.length < MOST ? alike : known.slice(0, 1);
            // Where one takes the place of two there would be fewer in the end.
            if (goes.length > 1 || (goes.length === 1 && isSoon)) {
                return;
            }
            // Of what is left out only its name is kept: the letters it is written in, and its place.
            const said = lines().map(([name, value]): [string, string] => [name, isLeftOut(name.toLowerCase()) || value.length > LONGEST ? "" : value]);
            heard.set(kind, [...known.filter((one) => !goes.includes(one)), { whom: who, pathname, at, lines: said }]);
        },
        says(type) {
            const ofItsKind = heard.get(kindOf(type)) ?? [];
            const said = isEnough(ofItsKind) ? ofItsKind : [...heard.values()].flat().sort((one, other) => one.at - other.at);
            if (!isEnough(said)) {
                return undefined;
            }
            const like = said[said.length - 1].lines;
            const all = said.map(({ lines }) => byName(lines));
            const headers = [...byName(like).keys()].flatMap((name): Lines => {
                const values = all.map((one) => one.get(name) ?? "");
                const value = isLeftOut(name) || values.includes("") ? undefined : oneMore(values, anyOf);
                return value === undefined ? [] : [[name, value]];
            });
            return { headers, like };
        },
    };
}
