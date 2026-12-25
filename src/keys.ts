// A website's key, and how it gets to where the website runs with nobody carrying it there.
//
// The installer puts no secret into a website's code, only its number at the maze service, which anybody may read. A plugin that is live with that number and has no
// key rings there. The service then goes to the website by the address it was signed up with, and leaves a ticket that is good once and for a minute. Whoever
// answers at that address has it, and gets the key for it. So nobody gets one who does not answer at the website's own address. The service goes
// there over https alone, whoever rings and whatever they say, and a ticket is good for the one website it was left at.
//
// Until the key is there the plugin guards by itself, as it does when the maze service cannot be reached: there is no maze, and what hunts is shut out all the same. A key
// that is set where the website runs comes first.

import { sha256Hex, unquoted } from "./small.js";

/** The start of every address at which the service asks whether the plugin is there. */
export const CHECK_PREFIX = "/.well-known/cantic-decoy-check-";
const TICKET_HEADER = "x-maze-ticket";
const [NO_KEY, GOT_KEY] = ["cantic-maze: no key", "cantic-maze: got its key"];
const NUMBER = /^cs_[0-9a-f]{32}$/;
/** Whether a word is what a website goes by at the maze service (numberOf). */
export const isNumber = (word: string): boolean => NUMBER.test(word);

/** How long after one ring the next one comes: a website that has just gone live is soon there, and one that never is should cost nobody anything. */
const RINGS_AFTER_MS = [3_000, 5_000, 10_000, 30_000, 60_000];
const THEN_EVERY_MS = 5 * 60_000;
const ANSWERS_WITHIN_MS = 5_000;
/** A key as nobody has it. */
const madeUp = (): string => `cd_${Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;

/** So many tickets are tried at the same time. Anybody can send one, and a made-up one must not keep the real one out. */
const TRIED_AT_ONCE = 50;

/** What a website goes by at the maze service where anybody may read it. The key cannot be told from it. */
export const numberOf = async (siteKey: string): Promise<string> => `cs_${(await sha256Hex(`cantic-maze-site:${siteKey}`)).slice(0, 32)}`;

/** Where a key is kept for the website's other processes on this machine, and for the next start. */
export interface Shelf {
    read(number: string): string | null;
    write(number: string, key: string): void;
}

export interface Keys {
    /** The website's key, as it was set or handed over, and "" as long as there is none. */
    now(): string;
    /** Whether there can be one at all: the website's code says which website it is. */
    isToCome: boolean;
    /**
     * What the plugin guards with until then, in this process alone: made up at its start, and known to nobody. "" where it is not to guard: on somebody's own computer, where
     * it is switched off, and where the website's code does not say which one it is.
     */
    meanwhile: string;
    /** Whether the website's other processes or copies have others until then, and so take a question of this one's for a visitor's. */
    isOneOfMany: boolean;
    /** Looks once whether the key lies on this machine from before. That is a matter of a moment, so the first visitor after a start is no stranger to the plugin either. */
    look(): Promise<void>;
    /** What is answered while there is none: the service, and nobody else. */
    answer(pathname: string, ticket: string | null): Promise<Response | null>;
    /** Has the service come by, unless it was asked a moment ago. No visitor waits for that. */
    ring(): Promise<void> | undefined;
}

/** One word in the key's place switches all of it off, without another deployment. */
export const isOff = (siteKey: string | undefined): boolean => /^(?:off|false|0|no)$/i.test(unquoted(siteKey));

export interface KeysOptions {
    /** The key as it was set, if it was. */
    siteKey: () => string | undefined;
    /** The website's number, as the installer left it in its code. */
    site?: string;
    endpoint: string;
    fetch: typeof fetch;
    shelf?: Shelf;
    /** Writes down what is sent, where that was asked for, and what its owner should know. */
    log?: boolean;
    warn?: (message: string) => void;
    /** On somebody's own computer nobody has to be told that a website is live. */
    isAtHome?: boolean;
    /** Whether this is one of several processes that answer at the same port. */
    isInCluster?: boolean;
    /** Whether many copies of the website come and go where it runs. Each would have to be met by itself, and be no guard until then: there the key is set once, for all of them. */
    isInCopies?: boolean;
    now?: () => number;
}

/** The keys that were handed over in this program. By import and by require the plugin is loaded twice, and the ways into the maze in a page need the key as well. */
function handed(): Map<string, string> {
    const all = globalThis as { [name: symbol]: Map<string, string> | undefined };
    return (all[Symbol.for("cantic-maze.keys")] ??= new Map());
}

/** The key of the only website in this program, where whoever asks does not know which one it is. */
export const onlyKey = (): string => (handed().size === 1 ? ([...handed().values()][0] ?? "") : "");

export function createKeys({ siteKey, site = "", endpoint, fetch: doFetch, shelf, log = false, warn = console.warn, isAtHome = false, isInCluster = false, isInCopies = false, now = Date.now }: KeysOptions): Keys {
    const number = NUMBER.test(site) ? site : "";
    let [rings, nextRing, tried] = [0, 0, 0];
    let looked: Promise<void> | undefined;
    let isUnknown = false;
    const key = () => (isOff(siteKey()) ? "" : (siteKey() ?? "").trim() || (number === "" ? onlyKey() : (handed().get(number) ?? "")));
    /** Takes a key only where it is this website's. */
    const take = async (given: unknown): Promise<boolean> => {
        const isOurs = typeof given === "string" && (await numberOf(given)) === number;
        if (isOurs) {
            handed().set(number, given);
        }
        return isOurs;
    };
    const post = (path: string, body: object) => {
        if (log) {
            warn(`Cantic Maze sends POST ${endpoint}${path} ${JSON.stringify(body)}`);
        }
        return doFetch(`${endpoint}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(ANSWERS_WITHIN_MS) });
    };
    const say = (text: string) => new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

    return {
        now: key,
        isToCome: number !== "" || isOff(siteKey()),
        meanwhile: number === "" || isAtHome || isOff(siteKey()) ? "" : madeUp(),
        isOneOfMany: isInCopies || isInCluster,
        look: () => (looked ??= number === "" ? Promise.resolve() : take(shelf?.read(number)).then(() => undefined, () => undefined)),
        async answer(pathname, ticket) {
            if (!pathname.startsWith(CHECK_PREFIX) || isOff(siteKey())) {
                return null;
            }
            if (number !== "" && !isInCopies && ticket !== null && /^[0-9a-f]{64}$/.test(ticket) && tried < TRIED_AT_ONCE) {
                tried++;
                try {
                    const answer = await post("/v1/claim", { site: number, ticket });
                    const { key: given } = answer.ok ? ((await answer.json()) as { key?: unknown }) : {};
                    if (await take(given)) {
                        shelf?.write(number, given as string);
                        return say(GOT_KEY);
                    }
                } catch {
                    // The service cannot be reached from here just now. It comes again.
                } finally {
                    tried--;
                }
            }
            return say([NO_KEY, number, isInCopies ? "in copies" : ""].filter((word) => word !== "").join(" "));
        },
        ring() {
            if (number === "" || isAtHome || isInCopies || isOff(siteKey()) || key() !== "" || now() < nextRing) {
                return undefined;
            }
            nextRing = now() + (RINGS_AFTER_MS[rings] ?? THEN_EVERY_MS);
            rings++;
            return (async () => {
                if (!(await take(shelf?.read(number)))) {
                    const heard = await post("/v1/live", { site: number });
                    if (heard.status === 404 && !isUnknown) {
                        isUnknown = true;
                        warn("Cantic Maze only shuts out what hunts, and has no maze: the maze service does not know this website's number any more. Set it up again: npx @cantic/maze@latest");
                    }
                    await heard.body?.cancel();
                }
            })().catch(() => undefined);
        },
    };
}

/** Whether a website runs on a platform that starts it many times over, and stops it again: by what that platform sets. */
export const runsInCopies = (env: (name: string) => string | undefined): boolean =>
    ["VERCEL", "NETLIFY", "AWS_LAMBDA_FUNCTION_NAME"].some((name) => env(name) !== undefined) || (globalThis as { navigator?: { userAgent?: string } }).navigator?.userAgent === "Cloudflare-Workers";

/** What the header is called in which the service leaves its ticket. */
export const ticketIn = (header: (name: string) => string | null | undefined): string | null => header(TICKET_HEADER) ?? null;
