// A website's key, and how it gets to where the website runs with nobody carrying it there.
//
// The installer puts no secret into a website's code, only its number at the maze service, which anybody may read. A plugin that is live with that number and has no
// key rings there. The service then goes to the website by the address it was signed up with, and leaves a ticket that is good once and for a minute. Whoever
// answers at that address has it, and gets the key for it. So nobody gets one who does not answer at the website's own address. The service goes
// there over https alone, whoever rings and whatever they say, and a ticket is good for the one website it was left at.
//
// Until the key is there the plugin guards by itself, as it does when the maze service cannot be reached: there is no maze, and what hunts is shut out all the same. A key
// that is set where the website runs comes first.

import { isNo, sayer, sha256Hex, unquoted } from "./small.js";

/** The start of every address at which the service asks whether the plugin is there. */
export const CHECK_PREFIX = "/.well-known/cantic-decoy-check-";
const TICKET_HEADER = "x-maze-ticket";
const [NO_KEY, GOT_KEY] = ["cantic-maze: no key", "cantic-maze: got its key"];
const NUMBER = /^cs_[0-9a-f]{32}$/;
/** Every key of the maze service's begins like this. What stands in its place and does not is a mistake of somebody's, and is sent to nobody. */
export const isKey = (word: string): boolean => /^cd_/.test(word);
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

/** Where the plugin keeps a word for the next copy of it that starts here: what the owner chose (createMaze). */
export interface Memory {
    read(): Promise<string | null>;
    write(word: string): Promise<void>;
}

/** Such a place beside the website's key, on the machine that it runs on. */
export const memoryOn = (shelf: Shelf | undefined, siteKey: string): Memory | undefined =>
    shelf === undefined
        ? undefined
        : {
              read: async () => shelf.read(`${await numberOf(siteKey)}.chosen`),
              write: async (word) => shelf.write(`${await numberOf(siteKey)}.chosen`, word),
          };

/** Where a key is kept for the website's other processes on this machine, and for the next start. */
export interface Shelf {
    read(number: string): string | null;
    write(number: string, key: string): void;
    /** One key for all the processes that the same one started: that of whoever was first. Null where nothing can be kept. */
    share?(key: string): string | null;
}

export interface Keys {
    /** The website's key, as it was set or handed over, and "" as long as there is none. */
    now(): string;
    /** Whether there can be one at all: the website's code says which website it is. Or that there is to be none, and then nobody has to be told so either. */
    isToCome: boolean;
    /** Whether the plugin is to guard by itself for good (ALONE). */
    isByItself: boolean;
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
export const isOff = (siteKey: string | undefined): boolean => isNo(siteKey);

/**
 * What stands in the place of a website's number where the plugin is to guard by itself for good. It has no maze then, and never talks to anybody: not to the maze
 * service, and not about whoever it shuts out.
 */
export const ALONE = "cs_alone";
const BY_ITSELF = /^(?:cs_)?alone(?::([^]*))?$/i;

/**
 * Whether a word in the place of the number or the key says that, and what its owner put behind it: some text of their own, for a website that runs in many copies or
 * processes. By that each of them can read the mark that another one gave, so whoever keeps their cookies stays shut out everywhere, and takes another one's question for what it is.
 * "" where there is none, and null for any other word.
 */
export function aloneWith(word: string | undefined): string | null {
    const said = BY_ITSELF.exec(unquoted(word));
    return said === null ? null : (said[1] ?? "").trim();
}

/** Where the keys of many websites stand. Cloudflare takes five kilobytes in one variable, which is some fifty websites, so there are more: CANTIC_SITE_KEY_2 and so on. */
const KEYS_IN = ["CANTIC_SITE_KEY", ...Array.from({ length: 8 }, (_, at) => `CANTIC_SITE_KEY_${at + 2}`)];
/** So long a line fits into one of them, with some room to spare, and so many websites fit into all of them whatever they are called. */
const MOST_IN_ONE = 4_900;
export const MOST_AT_ONE_WORKER = 250;

/** What is set in all of them together. */
export function keysSetIn(env: Record<string, unknown>): string {
    const set = KEYS_IN.map((name) => unquoted(env[name] as string | undefined)).filter((said) => said !== "");
    return set.length > 1 ? set.join(",") : (set[0] ?? "");
}

/** Shares out the keys of many websites, each written with its name, to as many of them as it takes: what goes into which. */
export function keysInLines(entries: string[]): { name: string; line: string }[] {
    const lines: string[] = [];
    for (const entry of entries) {
        const last = lines.at(-1);
        if (last !== undefined && last.length + 1 + entry.length <= MOST_IN_ONE) {
            lines[lines.length - 1] = `${last},${entry}`;
        } else {
            lines.push(entry);
        }
    }
    return lines.map((line, at) => ({ name: KEYS_IN[at], line }));
}

/** The start of a setting that names the website each key is for, and of each word in it that does. */
const FOR_ONE_OF_MANY = /^(?:https?:\/\/)?[a-z0-9._-]+(?::\d+)?\/?=/i;
/**
 * The keys of several websites that are set together, for a Worker that stands in front of all of them, by the name of each: "www.yoursite.com=cd_..., app.yoursite.com=cd_...".
 * In the place of a key stands whatever can stand there for one: "off", or "alone" with its owner's text behind it. Null where there is one for whatever comes.
 */
export function keysOfMany(set: string): Map<string, string> | null {
    if (aloneWith(set) !== null || !FOR_ONE_OF_MANY.test(set)) {
        return null;
    }
    const entries: string[] = [];
    let between = "";
    for (const piece of set.split(/([\s,])/)) {
        if (piece === "" || piece === "," || piece.trim() === "") {
            between += piece;
            continue;
        }
        if (FOR_ONE_OF_MANY.test(piece)) {
            entries.push(piece);
        } else {
            entries[entries.length - 1] += between + piece;
        }
        between = "";
    }
    return new Map(
        entries.map((entry) => {
            const [name, said] = [entry.slice(0, entry.indexOf("=")), entry.slice(entry.indexOf("=") + 1)];
            // An owner's own text may have anything in it. A key has not.
            const word = aloneWith(said) === null ? said.split(/[\s,]/)[0] : said;
            return [name.toLowerCase().replace(/^https?:\/\//, "").replace(/(?::\d+)?\/?$/, ""), unquoted(word)];
        }),
    );
}

/**
 * The name that a website has in such a line, by the one that somebody comes to. With and without "www." it is the same website, unless the line has both: an owner who wants one of the two left alone writes
 * "off" behind that. undefined where it is not in the line.
 */
export const nameIn = (keys: Map<string, string>, host: string): string | undefined => [host, host.startsWith("www.") ? host.slice(4) : `www.${host}`].find((name) => keys.has(name));

/** What stands for a website in its own files: its number, or the word that the plugin guards by itself, with its owner's text behind it. */
const ITS_WORD = /\bcs_(?:[0-9a-f]{32}\b|alone(?::[^"'\s]*|\b))/;
/** The word in a text, without what its owner put behind it, and "" where there is none. */
export function wordIn(text: string): string {
    const was = ITS_WORD.exec(text)?.[0] ?? "";
    return aloneWith(was) === null ? was : ALONE;
}
/** A text with another word in it. Where the plugin guards by itself and goes on so, the owner's own text stays behind it. */
export const withWord = (text: string, word: string): string => text.replace(new RegExp(ITS_WORD.source, "g"), (was) => (word === ALONE && aloneWith(was) !== null ? was : word));

/** What the plugin guards with where it does so by itself, and its owner gave it a text. Where they gave it none, it is made up. */
export const keyOfItsOwn = (text: string): string => (text === "" ? madeUp() : `alone:${text}`);
/** Whether that came out of a text of the owner's, which other copies have as well. */
export const isSharedText = (key: string): boolean => key.startsWith("alone:");

/** Said once where a website runs in many copies, and each only knows whom it shut out itself. */
export const SAY_SO_IN_COPIES =
    "Cantic Maze guards this website by itself, and many copies of it run here. Each only knows whom it locked out itself, so this lock is weaker than on one server. Set CANTIC_SITE_KEY=alone:<a long text that nobody can guess>, so that they know each other. Keep that text to yourself.";
/** Said once where it stands in the website's code that the plugin guards by itself, and it does not. */
export const NOT_AT_HOME = "Cantic Maze does nothing here, because NODE_ENV is development: that is somebody's own computer. Where your website runs it guards by itself. To have it do so here, set CANTIC_SITE_KEY=alone.";
/** Said once where something stands in the key's place that is none. */
export const NO_KEY_AT_ALL = "Cantic Maze: what is set as CANTIC_SITE_KEY is no key. A key begins with cd_. To run the plugin without our server, set it to alone. To switch it off, set it to off.";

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

export function createKeys({ siteKey, site = "", endpoint, fetch: doFetch, shelf, log = false, warn: theirs, isAtHome = false, isInCluster = false, isInCopies = false, now = Date.now }: KeysOptions): Keys {
    const number = NUMBER.test(site) ? site : "";
    const warn = sayer(theirs);
    let [rings, nextRing, tried] = [0, 0, 0];
    let looked: Promise<void> | undefined;
    let isUnknown = false;
    /** What is set where the website runs, as it is at this moment: many a website reads its settings from a file once it has loaded the plugin. */
    const set = () => unquoted(siteKey());
    /** What is set comes before what stands in the website's code. */
    const text = () => aloneWith(set() === "" ? site : set());
    const said = new Set<string>();
    const sayOnce = (line: string) => {
        if (!said.has(line)) {
            said.add(line);
            warn(line);
        }
    };
    const key = () => {
        if (text() !== null || isOff(siteKey())) {
            return "";
        }
        if (isKey(set())) {
            return set();
        }
        if (set() !== "") {
            sayOnce(NO_KEY_AT_ALL);
        }
        return number === "" ? onlyKey() : (handed().get(number) ?? "");
    };
    let [own, isShared] = ["", false];
    /** What the plugin guards with as long as it has no key. It is made up when it is first needed. The processes that one program starts are one website, and have the same. */
    const ownKey = (): string => {
        if (own === "") {
            const made = madeUp();
            const shared = isInCluster ? (shelf?.share?.(made) ?? null) : null;
            [own, isShared] = [shared ?? made, shared !== null];
        }
        return own;
    };
    const meanwhile = (): string => {
        const theirs = text();
        // On somebody's own computer it does nothing, unless they set that word there.
        if (theirs === null ? number === "" || isAtHome || isOff(siteKey()) : isAtHome && set() === "") {
            if (theirs !== null) {
                sayOnce(NOT_AT_HOME);
            }
            return "";
        }
        if (theirs === "" && isInCopies) {
            sayOnce(SAY_SO_IN_COPIES);
        }
        return theirs ? keyOfItsOwn(theirs) : ownKey();
    };
    /** Takes a key only where it is this website's. */
    const take = async (given: unknown): Promise<boolean> => {
        const isOurs = typeof given === "string" && (await numberOf(given)) === number;
        if (isOurs) {
            handed().set(number, given);
        }
        return isOurs;
    };
    /** The one way out of here to the maze service. Where the plugin guards by itself nothing takes it. */
    const post = async (path: string, body: object) => {
        if (text() !== null) {
            throw new Error("nobody is asked");
        }
        if (log) {
            warn(`Cantic Maze sends POST ${endpoint}${path} ${JSON.stringify(body)}`);
        }
        return doFetch(`${endpoint}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(ANSWERS_WITHIN_MS) });
    };
    const say = (text: string) => new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

    return {
        now: key,
        get isToCome() {
            return number !== "" || text() !== null || isOff(siteKey());
        },
        get isByItself() {
            return text() !== null;
        },
        get meanwhile() {
            return meanwhile();
        },
        get isOneOfMany() {
            return (isInCopies || (isInCluster && (ownKey() === "" || !isShared))) && !text();
        },
        look: () => (looked ??= number === "" ? Promise.resolve() : take(shelf?.read(number)).then(() => undefined, () => undefined)),
        async answer(pathname, ticket) {
            // Nobody asks after a plugin that guards by itself, and nobody learns from it that there is one.
            if (!pathname.startsWith(CHECK_PREFIX) || isOff(siteKey()) || text() !== null) {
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
            if (number === "" || isAtHome || isInCopies || isOff(siteKey()) || text() !== null || key() !== "" || now() < nextRing) {
                return undefined;
            }
            nextRing = now() + (RINGS_AFTER_MS[rings] ?? THEN_EVERY_MS);
            rings++;
            return (async () => {
                if (!(await take(shelf?.read(number)))) {
                    const heard = await post("/v1/live", { site: number });
                    if (heard.status === 404 && !isUnknown) {
                        isUnknown = true;
                        warn("Cantic Maze locks out nobody here, and has no maze: the maze service does not know this website's number any more. Set it up again: npx @cantic/maze@latest");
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
