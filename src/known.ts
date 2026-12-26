// Search engines, by the network addresses they publish as their own.
//
// A search engine looks like something hunting: it is no browser, it asks for a great many
// addresses, and after a website has moved it asks for a great many that are gone. It must be
// shown the website as it is, and the maze not at all: a fake in a search result helps nobody.
//
// What a visitor calls itself proves nothing, so its address is looked at. Google, Bing, Apple,
// DuckDuckGo and others publish the ranges their crawlers ask from. The maze service hands them
// on, once a version, and this file reads them. Where it hands out nothing, the plugin goes by the
// lists that came with it. They can only ever make it leave somebody alone: a wrong list holds nobody.

import { addressBits } from "./hunt.js";
import { KNOWN_BUILT_IN } from "./known-built-in.js";

/** The most ranges that are read, and the widest ones that are believed: a list that says more is broken. */
const MOST_RANGES = 5000;
const WIDEST = { four: 16, six: 32 };

interface Range {
    from: bigint;
    to: bigint;
}

export interface Known {
    /** Whether a network address is one a search engine asks from. */
    includes(address: string): boolean;
    /** How many ranges there are. */
    size: number;
}

/** Reads a list of ranges, each written like 192.0.2.0/24. What is no range, or far too wide to be one, is left out. */
export function knownFrom(ranges: unknown): Known {
    const four: Range[] = [];
    const six: Range[] = [];
    for (const written of Array.isArray(ranges) ? (ranges as unknown[]).slice(0, MOST_RANGES) : []) {
        const [address = "", length = "", more] = typeof written === "string" ? written.split("/") : [];
        const start = addressBits(address);
        if (start === null || more !== undefined || !/^\d{1,3}$/.test(length)) {
            continue;
        }
        const [size, widest] = start.six ? [128, WIDEST.six] : [32, WIDEST.four];
        if (Number(length) < widest || Number(length) > size) {
            continue;
        }
        const rest = (1n << BigInt(size - Number(length))) - 1n;
        const from = start.bits & ~rest;
        (start.six ? six : four).push({ from, to: from + rest });
    }
    for (const list of [four, six]) {
        list.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
    }
    // One that lies within another says nothing more.
    const apartFrom = (list: Range[]) => {
        const apart: Range[] = [];
        for (const one of list) {
            if (apart.length === 0 || one.to > apart[apart.length - 1].to) {
                apart.push(one);
            }
        }
        return apart;
    };
    const [apartFour, apartSix] = [apartFrom(four), apartFrom(six)];
    return {
        size: four.length + six.length,
        includes(address) {
            const asked = addressBits(address);
            if (asked === null) {
                return false;
            }
            const list = asked.six ? apartSix : apartFour;
            // The last range that begins at or before the address.
            let low = 0;
            let high = list.length;
            while (low < high) {
                const middle = (low + high) >> 1;
                if (list[middle].from <= asked.bits) {
                    low = middle + 1;
                } else {
                    high = middle;
                }
            }
            return low > 0 && asked.bits <= list[low - 1].to;
        },
    };
}

let builtIn: Known | null = null;
/** The lists as they were when this version was made. They are read when they are first needed. */
export const knownBuiltIn = (): Known => (builtIn ??= knownFrom(KNOWN_BUILT_IN.split(" ")));
