// The mark that a visitor is given who was caught, so that it is known again under another address or name (rule 15 in core.ts).
//
// This file can be read by anybody, and so by whoever is caught. A cookie that nobody else gets, whose name is one of a few and whose value begins with the
// time, tells them that they were. So there is nothing here that is the same on two websites: what the mark is called, how it is written and what is said
// along with it all come out of the website's own key, and look like what other websites hand out. When it was given is in it as well, but only this website
// can tell. The same is made in PHP (Marks.php): both may stand in front of one website.

import { sha256Hex } from "./small.js";

/** What cookies are called, put together from the words that websites use for them. */
const FRONT = ["", "", "", "_", "__", "app_", "site_", "web_", "my_", "x_", "www_", "s_"];
const STEMS = ["sid", "uid", "vid", "cid", "session", "visitor", "client", "device", "browser", "user", "guest", "ref", "src", "state", "ctx", "node", "region", "prefs", "settings", "ui", "view", "layout", "ab", "exp", "flags", "variant", "cart", "basket", "store", "currency", "push", "notice", "banner", "tour", "seen", "visit", "entry", "landing", "campaign", "source", "origin", "hash", "sig", "key", "route", "page", "form", "app"];
const ENDS = ["", "", "", "_id", "_id", "_v1", "_v2", "_key", "_ref", "_data", "_info", "_state"];
/** How a mark is written: in how many bytes, and in which letters. */
const SHAPES = [
    { bytes: 16, isHex: true },
    { bytes: 20, isHex: true },
    { bytes: 16, isHex: false },
    { bytes: 24, isHex: false },
];
/** What is said along with a cookie, as the usual tools say it. */
const SAID = ["Path=/; HttpOnly", "Path=/; HttpOnly; SameSite=Lax", "Path=/; Max-Age=86400; HttpOnly; SameSite=Lax", "Max-Age=604800; Path=/; HttpOnly; SameSite=Lax", "path=/; samesite=lax; httponly"];
/** So many names a website has for its marks: one of them may be a cookie of its own. */
const NAMES = 3;
/** What is in a mark beside what was drawn for it: when it was given, and what only the website can put to it. */
const WHEN = 4;
const SEAL = 6;

const digestOf = (siteKey: string, of: string): Promise<string> => sha256Hex(`cantic-decoy-${of}:${siteKey}`);
const from = <T>(all: T[], digest: string, at: number): T => all[parseInt(digest.slice(at, at + 4), 16) % all.length];

/** What marks are called on a website, the first one before the others. */
export async function markNames(siteKey: string): Promise<string[]> {
    const names: string[] = [];
    for (let number = 0; number < NAMES; number++) {
        const digest = await digestOf(siteKey, `mark-name-${number}`);
        const name = from(FRONT, digest, 0) + from(STEMS, digest, 4) + from(ENDS, digest, 8);
        const rest = name.replace(/^_+/, "");
        names.push(name.slice(0, name.length - rest.length) + [rest, rest.replace(/_/g, "-"), rest.replace(/_(.)/g, (_, letter: string) => letter.toUpperCase()), rest][parseInt(digest.slice(12, 16), 16) % 4]);
    }
    return names;
}

/** What is said along with a website's marks. */
export const saidAlong = async (siteKey: string): Promise<string> => from(SAID, await digestOf(siteKey, "mark-shape"), 4);

const shapeOf = async (siteKey: string) => from(SHAPES, await digestOf(siteKey, "mark-shape"), 0);
/** How many letters so many bytes come to in base64. */
const lengthIn64 = (bytes: number): number => Math.ceil((bytes * 4) / 3);
const hexOf = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const bytesOf = (hex: string): Uint8Array<ArrayBuffer> => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

/** The time in a mark, hidden or shown again: the same is done for both. */
async function turned(siteKey: string, drawn: string, when: string): Promise<string> {
    const [by, what] = [bytesOf((await digestOf(siteKey, `mark-time-${drawn}`)).slice(0, 2 * WHEN)), bytesOf(when)];
    return hexOf(what.map((byte, at) => byte ^ by[at]));
}
const sealOf = async (siteKey: string, drawn: string, when: string): Promise<string> => (await digestOf(siteKey, `mark-seal-${drawn}-${when}`)).slice(0, 2 * SEAL);

/** The mark that somebody is given for what they did at a time, in seconds: the same whenever they are given it, by any copy of the plugin. whose is the plugin's own name for them. */
export async function markMade(siteKey: string, seconds: number, whose: string): Promise<string> {
    const { bytes, isHex } = await shapeOf(siteKey);
    const lot = (await digestOf(siteKey, `mark-lot-${whose}-${Math.floor(seconds)}`)).slice(0, 2 * (bytes - WHEN - SEAL));
    const when = Math.floor(seconds).toString(16).padStart(2 * WHEN, "0");
    const all = lot + (await turned(siteKey, lot, when)) + (await sealOf(siteKey, lot, when));
    return isHex ? all : btoa(String.fromCharCode(...bytesOf(all))).replace(/\+/g, "-").replace(/\//g, "_").slice(0, lengthIn64(bytes));
}

/** When a mark was given, in seconds, or null for what is none of this website's. */
export async function markRead(siteKey: string, value: string): Promise<number | null> {
    const { bytes, isHex } = await shapeOf(siteKey);
    let all: string;
    if (isHex) {
        all = new RegExp(`^[0-9a-f]{${2 * bytes}}$`).test(value) ? value : "";
    } else {
        all = new RegExp(`^[\\w-]{${lengthIn64(bytes)}}$`).test(value) ? hexOf(Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (letter) => letter.charCodeAt(0))) : "";
    }
    if (all.length !== 2 * bytes) {
        return null;
    }
    const cut = 2 * (bytes - WHEN - SEAL);
    const [lot, hidden, seal] = [all.slice(0, cut), all.slice(cut, cut + 2 * WHEN), all.slice(cut + 2 * WHEN)];
    const when = await turned(siteKey, lot, hidden);
    return seal === (await sealOf(siteKey, lot, when)) ? parseInt(when, 16) : null;
}
