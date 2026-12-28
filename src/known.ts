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

import { bare } from "./address.js";
import { KNOWN_BUILT_IN } from "./known-built-in.js";

/** The most ranges that are read, and the widest ones that are believed: a list that says more is broken. */
const MOST_RANGES = 5000;
const WIDEST = { four: 16, six: 32 };

export interface Known {
    /** Whether a network address is one a search engine asks from. */
    includes(address: string): boolean;
    /** How many ranges there are. */
    size: number;
}

// At Cloudflare a copy of the plugin starts all the time, and on their free plan it has ten milliseconds of processor time for a request. To read thousands of ranges takes all of that
// in a copy that has only just started. So the maze service has them ready to be looked through (knownReady), and an address is only what compares quickest: a number, or for IPv6 its 32
// hex digits. Both stand in the order of the addresses.

/** An IPv4 address as a number, or null for what is none. */
function numberOf(ip: string): number | null {
    let [whole, part, digits, parts] = [0, 0, 0, 1];
    for (let at = 0; at < ip.length; at++) {
        const digit = ip.charCodeAt(at) - 48;
        if (digit >= 0 && digit <= 9) {
            part = part * 10 + digit;
            if (++digits > 3 || part > 255) {
                return null;
            }
        } else if (digit === -2 && digits > 0 && parts < 4) {
            [whole, part, digits] = [whole * 256 + part, 0, 0];
            parts++;
        } else {
            return null;
        }
    }
    return parts === 4 && digits > 0 ? whole * 256 + part : null;
}

const HEX_GROUP = /^[0-9a-f]{1,4}$/;
/** An IPv6 address written out, with all its zeros, or null for what is none. */
function digitsOf(ip: string): string | null {
    const [head, tail, more] = ip.split("::");
    const start = head === "" ? [] : head.split(":");
    const end = tail === undefined || tail === "" ? [] : tail.split(":");
    const missing = 8 - start.length - end.length;
    if (more !== undefined || missing < 0 || (tail === undefined && missing > 0) || ![...start, ...end].every((group) => HEX_GROUP.test(group))) {
        return null;
    }
    return [...start, ...Array<string>(missing).fill("0"), ...end].map((group) => group.padStart(4, "0")).join("");
}

/** The first and the last of a range of IPv6 addresses. length is how many of the leading bits are the range's. */
function endsOf(digits: string, length: number): [string, string] {
    const whole = length >> 2;
    if (whole === 32) {
        return [digits, digits];
    }
    const free = 15 >> (length & 3);
    const digit = parseInt(digits[whole], 16);
    const [first, last] = [(digit & ~free).toString(16), (digit | free).toString(16)];
    return [digits.slice(0, whole) + first.padEnd(32 - whole, "0"), digits.slice(0, whole) + last.padEnd(32 - whole, "f")];
}

/** Ranges in order, each as where it begins and where it ends: one after the other in the same list. */
type Ends<Address> = Address[];

/** Puts ranges in order. One that lies within another says nothing more. */
function inOrder<Address extends number | string>(ranges: [Address, Address][]): Ends<Address> {
    ranges.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const ends: Ends<Address> = [];
    for (const [from, to] of ranges) {
        if (ends.length === 0 || to > ends[ends.length - 1]) {
            ends.push(from, to);
        }
    }
    return ends;
}

/** The last range that begins at or before an address, where the address lies in it. */
function rangeAround<Address extends number | string>(ends: Ends<Address>, address: Address): [Address, Address] | null {
    let [low, high] = [0, ends.length / 2];
    while (low < high) {
        const middle = (low + high) >> 1;
        if (ends[2 * middle] <= address) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }
    return low > 0 && address <= ends[2 * low - 1] ? [ends[2 * low - 2], ends[2 * low - 1]] : null;
}

/** Whether a range is no wider than one of them can be. Of a list that was read here none is. */
const isBelieved = ([from, to]: [number, number] | [string, string]): boolean =>
    typeof from === "string" ? from.slice(0, WIDEST.six / 4) === String(to).slice(0, WIDEST.six / 4) : Number(to) - from < 2 ** (32 - WIDEST.four);

function lookedUpIn(four: Ends<number>, six: Ends<string>): Known {
    return {
        size: (four.length + six.length) / 2,
        includes(address) {
            const ip = bare(address);
            const number = numberOf(ip);
            const digits = number === null && ip.includes(":") ? digitsOf(ip) : null;
            const around = number !== null ? rangeAround(four, number) : digits !== null ? rangeAround(six, digits) : null;
            return around !== null && isBelieved(around);
        },
    };
}

/**
 * A list as the maze service has it ready. Nothing in it is looked at before somebody is looked up in it, and then only the few places that this comes by. Null for what is no such
 * list, as an older service answers.
 */
export function knownReady(said: { four?: unknown; six?: unknown }): Known | null {
    const { four, six } = said;
    const isList = (one: unknown): one is unknown[] => Array.isArray(one) && one.length % 2 === 0;
    if (!isList(four) || !isList(six) || typeof (four[0] ?? 0) !== "number" || typeof (six[0] ?? "") !== "string") {
        return null;
    }
    // Should there ever be more than are read, the first of them count, as below: a plugin that is out there cannot be changed any more.
    return lookedUpIn(four.slice(0, 2 * MOST_RANGES) as Ends<number>, six.slice(0, 2 * MOST_RANGES) as Ends<string>);
}

/** Reads a list of ranges, each written like 192.0.2.0/24. What is no range, or far too wide to be one, is left out. */
export function knownFrom(ranges: unknown): Known {
    const four: [number, number][] = [];
    const six: [string, string][] = [];
    for (const written of Array.isArray(ranges) ? (ranges as unknown[]).slice(0, MOST_RANGES) : []) {
        const [plain = "", said = "", more] = typeof written === "string" ? written.split("/") : [];
        const length = more === undefined && /^\d{1,3}$/.test(said) ? Number(said) : -1;
        // Nearly all of them are written plainly, and need no more than one look.
        let [address, start] = [plain, numberOf(plain)];
        if (start === null) {
            address = bare(plain);
            start = numberOf(address);
        }
        const digits = start === null && length >= WIDEST.six && length <= 128 ? digitsOf(address) : null;
        if (digits !== null) {
            six.push(endsOf(digits, length));
        } else if (start !== null && length >= WIDEST.four && length <= 32) {
            const size = 2 ** (32 - length);
            const from = start - (start % size);
            four.push([from, from + size - 1]);
        }
    }
    return lookedUpIn(inOrder(four), inOrder(six));
}

let builtIn: Known | null = null;
/** The lists as they were when this version was made. They are read when they are first needed. */
export const knownBuiltIn = (): Known => (builtIn ??= knownFrom(KNOWN_BUILT_IN.split(" ")));
