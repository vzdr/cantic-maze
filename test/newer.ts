// Newer rules than those that a plugin came with, as the service hands them out: signed, with a key of these tests' own. useBuiltIn (rules.ts) takes them back.

import { BUILT_IN } from "../src/built-in.js";
import { huntInOrdinary } from "../src/hunt.js";
import { rules, takeRules } from "../src/rules.js";
import { huntInOrdinarySent } from "../src/sent.js";

const toBase64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
export const KEY = toBase64(await crypto.subtle.exportKey("spki", pair.publicKey));
export const signed = async (text: string) => toBase64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, new TextEncoder().encode(text)));

export type Written = ReturnType<typeof written>;
export const written = () =>
    JSON.parse(BUILT_IN) as {
        number: number;
        known?: { hole?: string; method?: string; address?: string; header?: string; says?: string; sent?: string }[];
        signs: { inText: [string, string][]; tools: string; [name: string]: unknown };
        leaks: { inside: string[] };
        enough: Record<string, number>;
        people: Record<string, number>;
        addresses: { lures: string[]; [name: string]: unknown };
        off: string[];
        noted?: string[];
    };
export const newer = (change: (rules: Written) => void) => {
    const made = written();
    made.number = rules().number + 1;
    change(made);
    return JSON.stringify(made);
};
/** Has the plugin go by them. Returns what speaks against that, and null where nothing does. */
export const take = async (text: string) => takeRules(text, await signed(text), (goBy) => huntInOrdinary(goBy) ?? huntInOrdinarySent(goBy), KEY);
