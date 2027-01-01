// Small things that several parts of the plugin need.

import { inflated } from "./inflate.js";

/** The most visitors, or addresses, that are remembered at one time. */
export const MOST_REMEMBERED = 2000;

/** What asks for a part of a file, or for one only if it has changed, the way browsers and programs write it. */
export const IN_PART: Record<string, RegExp> = {
    range: /^bytes=\d{0,12}-\d{0,12}$/,
    "if-range": /^(?:[A-Za-z]{3}, [\w :]{10,30}GMT|(?:W\/)?"[\w.+\/=:-]{1,120}")$/,
    "if-none-match": /^(?:(?:W\/)?"[\w.+\/=:-]{1,120}"(?:, ?)?){1,5}$/,
    "if-modified-since": /^(?:[A-Za-z]{3}, [\w :]{10,30}GMT|(?:W\/)?"[\w.+\/=:-]{1,120}")$/,
};

/** Keeps a map from growing without end: the entry that has been there longest makes room. */
export function remember<K, V>(map: Map<K, V>, key: K, value: V, most = MOST_REMEMBERED) {
    if (!map.has(key) && map.size >= most) {
        map.delete(map.keys().next().value as K);
    }
    map.set(key, value);
}

/** Something that is only said later on: what can be waited for, and how it is said. */
export function saidLater<T>(): { what: Promise<T>; says: (it: T) => void } {
    let says: (it: T) => void = () => undefined;
    const what = new Promise<T>((resolve) => (says = resolve));
    return { what, says: (it) => says(it) };
}

/** What something comes to, where it does within a while, and undefined where it does not. */
export async function within<T>(what: Promise<T> | undefined, ms: number): Promise<T | undefined> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            what,
            new Promise<undefined>((resolve) => {
                timer = setTimeout(() => resolve(undefined), ms);
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
}

/** What is only worked out when somebody asks for it, and then once. */
export function lazily<T>(make: () => T): () => T {
    let made: { value: T } | undefined;
    return () => (made ??= { value: make() }).value;
}

/** What each of many did within a while: which different things, however often. */
export interface Lately {
    /** Notes a thing that one of them did, and says how many different ones it has done within the while. */
    add(whose: string, thing: string): number;
    /** How many that were when it last did one. */
    count(whose: string): number;
    /** Whether one of them did a thing within the while. */
    has(whose: string, thing: string): boolean;
    clear(): void;
}

export function createLately(now: () => number, withinMs: number, most = MOST_REMEMBERED, mostOfOne = 64): Lately {
    const done = new Map<string, Map<string, number>>();
    return {
        add(whose, thing) {
            const at = now();
            const things = done.get(whose) ?? new Map<string, number>();
            // What was done again was done last: the oldest stand first.
            things.delete(thing);
            for (const [each, when] of things) {
                if (at - when <= withinMs) {
                    break;
                }
                things.delete(each);
            }
            remember(things, thing, at, mostOfOne);
            remember(done, whose, things, most);
            return things.size;
        },
        count: (whose) => done.get(whose)?.size ?? 0,
        has: (whose, thing) => now() - (done.get(whose)?.get(thing) ?? Number.NEGATIVE_INFINITY) <= withinMs,
        clear: () => done.clear(),
    };
}

/** What is usual on a website, and not one visitor's doing. */
export interface Common {
    /** Notes that somebody did a thing, and returns whether it is usual. */
    note(thing: string, whose: string): boolean;
    is(thing: string): boolean;
}

/** A thing that so many visitors did within a while is how the website is used. It counts as that for as long as is said, and longer where it goes on: only if isKept. */
export function createCommon(now: () => number, { visitors, withinMs, forMs, most, isKept = false }: { visitors: number; withinMs: number; forMs: number; most?: number; isKept?: boolean }): Common {
    const doers = createLately(now, withinMs, most, visitors);
    const usual = new Map<string, number>();
    const is = (thing: string) => (usual.get(thing) ?? 0) > now();
    return {
        is,
        note(thing, whose) {
            if (is(thing)) {
                if (isKept) {
                    usual.set(thing, now() + forMs);
                }
                return true;
            }
            if (doers.add(thing, whose) < visitors) {
                return false;
            }
            remember(usual, thing, now() + forMs, most);
            return true;
        },
    };
}

/**
 * A setting as it was meant: some tools hand on the quotation marks that stand around it in a file. And a Worker's may be no text at all, whatever its type says:
 * in wrangler.toml somebody writes false, 1 or a list as such.
 */
export const unquoted = (setting: string | undefined): string => String(setting ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();

/** Whether a setting switches something off. */
export const isNo = (setting: string | undefined): boolean => /^(?:off|false|0|no)$/i.test(unquoted(setting));

/** Whether a setting that is off as long as nobody says anything is switched on. */
export const isOne = (setting: string | undefined): boolean => unquoted(setting) === "1";

const nothing = () => undefined;

/** Does what nobody waits for. Whatever comes of it is no trouble of the website's: Node ends a program for a mistake that nobody catches, and that would be the website. */
export const aside = (work: () => unknown): void => void (async () => work())().catch(nothing);

/** What something of ours says, or the other word where it fails. For what runs in the middle of the website's own work: whoever it throws at there is the website. */
export function orElse<T>(work: () => T, otherwise: T): T {
    try {
        return work();
    } catch {
        return otherwise;
    }
}

/** The website's log, where that can be lost: a pipe, or the terminal that it was started in. */
interface Losable {
    on(name: "error", nothing: () => void): unknown;
    off(name: "error", nothing: () => void): unknown;
}
/** What becomes of a line is known by then. */
const KNOWN_BY_MS = 1_000;
let over: ReturnType<typeof setTimeout> | undefined;

/**
 * Says something in the website's log. Nobody may be there any more who keeps it: the terminal is closed, or the program that wrote it down has ended. Node takes the second line that is lost
 * so for a mistake that ends the website, and ours may not be that line. What the website says there itself fares as it ever did, but for this one moment.
 */
export function sayInLog(line: string) {
    try {
        const log = (Reflect.get(globalThis, "process") as { stderr?: Losable & { unref?: unknown } } | undefined)?.stderr;
        // Only what is a connection has this. With a file it is known at once, and the console keeps that to itself.
        if (typeof log?.unref === "function") {
            clearTimeout(over);
            log.off("error", nothing);
            log.on("error", nothing);
            over = setTimeout(() => log.off("error", nothing), KNOWN_BY_MS);
            (over as { unref?: () => void }).unref?.();
        }
        console.warn(line);
    } catch {
        // The website may have put something of its own in the console's place, and that may be out of order.
    }
}

/** What the plugin says something with: the website's own function for that where it gave one, and that may be out of order. */
export const sayer = (own: ((line: string) => void) | undefined): ((line: string) => void) => (own === undefined ? sayInLog : (line) => aside(() => own(line)));

/**
 * Gives what a plugin with no key says of that, once. It lets every request through, and whoever forgot the key
 * where the website runs would otherwise hear of it from nobody.
 */
export function withoutKey(own?: (message: string) => void): () => void {
    const warn = sayer(own);
    let isSaid = false;
    return () => {
        if (!isSaid) {
            isSaid = true;
            warn("Cantic Maze does nothing here: CANTIC_SITE_KEY is not set where this website runs.");
        }
    };
}

/** What all of the plugin knows in one program in Node.js. By import and by require it is loaded twice, and it may stand in front of a server and in the website's own code as well. */
interface InProgram {
    /** What the website's own code says where it puts the plugin in itself. */
    options?: object;
    /** Whether it stands in front of all servers (start.ts). */
    isStarted: boolean;
}

export function inProgram(): InProgram {
    const all = globalThis as { [name: symbol]: InProgram | undefined };
    return (all[Symbol.for("cantic-decoy.program")] ??= { isStarted: false });
}

/** A request that the plugin has looked at says so itself: a list of them would grow with every one. */
const SEEN = Symbol.for("cantic-decoy.seen");
export const isSeen = (request: unknown): boolean => (request as { [SEEN]?: boolean } | null | undefined)?.[SEEN] === true;
export const noteSeen = (request: object): void => void Object.defineProperty(request, SEEN, { value: true, configurable: true });

/**
 * The lines of an answer that set a cookie. Remix 2 puts a Headers of its own in the place of Node's, for all that runs in the program, and that has another word for them. So has
 * Cloudflare in a Worker whose compatibility date is from before March 2023.
 */
export const cookiesIn = (headers: Headers & { getAll?(name: string): string[]; raw?(): Record<string, string[] | undefined> }): string[] =>
    headers.getSetCookie?.() ?? headers.getAll?.("set-cookie") ?? headers.raw?.()["set-cookie"] ?? [];

/** Next.js says some things twice, and both come as one to whoever reads its answers: they go on as they were meant. */
export function saidOnce(headers: Headers) {
    for (const [name, value] of [...headers]) {
        const said = value.split(", ");
        if (name.startsWith("x-nextjs-") && said.length > 1 && new Set(said).size === 1) {
            headers.set(name, said[0]);
        }
    }
}

/** What Node makes digests with. It needs a tenth of the time of what every platform has, and somebody new on a website is looked at under several names. */
function hashInNode(): ((text: string) => string) | undefined {
    try {
        const has = (globalThis as { process?: { getBuiltinModule?: (name: string) => unknown } }).process;
        const { createHash } = (has?.getBuiltinModule?.("node:crypto") ?? {}) as { createHash?: (how: string) => { update(text: string): { digest(as: "hex"): string } } };
        return createHash === undefined ? undefined : (text) => createHash("sha256").update(text).digest("hex");
    } catch {
        // It is there only by name.
        return undefined;
    }
}
let inNode: ReturnType<typeof hashInNode> | null = null;

export async function sha256Hex(text: string): Promise<string> {
    if (inNode === null) {
        inNode = hashInNode();
    }
    if (inNode !== undefined) {
        return inNode(text);
    }
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Whether all that is written by number in a text is UTF-8. It is asked first: an error that is thrown and caught takes longer than all else, and one address can have thousands. */
export const IS_UTF8 =
    /^(?:[^%]|%[0-7][0-9a-f]|%(?:c[2-9a-f]|d[0-9a-f])%[89ab][0-9a-f]|%e0%[ab][0-9a-f]%[89ab][0-9a-f]|%e[1-9a-cef](?:%[89ab][0-9a-f]){2}|%ed%[89][0-9a-f]%[89ab][0-9a-f]|%f0%[9ab][0-9a-f](?:%[89ab][0-9a-f]){2}|%f[1-3](?:%[89ab][0-9a-f]){3}|%f4%8[0-9a-f](?:%[89ab][0-9a-f]){2})*$/i;
/** The value of a digit of sixteen, or -1. */
const digit = (letter: number): number => (letter >= 48 && letter <= 57 ? letter - 48 : (letter | 32) >= 97 && (letter | 32) <= 102 ? (letter | 32) - 87 : -1);
const A_PERCENT = 37;

/** Bytes without their percent signs. */
function withoutPercents(from: Uint8Array): string {
    const to = new Uint8Array(from.length);
    let size = 0;
    for (let at = 0; at < from.length; at++) {
        const [high, low] = from[at] === A_PERCENT ? [digit(from[at + 1]), digit(from[at + 2])] : [-1, -1];
        const isOne = high >= 0 && low >= 0;
        to[size++] = isOne ? high * 16 + low : from[at];
        at += isOne ? 2 : 0;
    }
    return new TextDecoder("utf-8", { ignoreBOM: true }).decode(to.subarray(0, size));
}

/**
 * One name or value of an address or a form, the way websites read it: what is no UTF-8 becomes the letter that stands for that. Where there is such a thing in it Node
 * takes only the lower half of every other letter, so that one of another alphabet comes out as a quote. A website in Node reads it like that, and then both are given.
 */
function fromForm(raw: string): string[] {
    const text = raw.replace(/\+/g, " ");
    if (!raw.includes("%") || !/%[0-9a-f]{2}|\+/i.test(raw)) {
        return [text];
    }
    if (IS_UTF8.test(text)) {
        try {
            return [decodeURIComponent(text)];
        } catch {
            // Some of what looks like UTF-8 is none.
        }
    }
    const asAll = withoutPercents(new TextEncoder().encode(text));
    return /[^\0-\x7f]/.test(text) ? [asAll, withoutPercents(Uint8Array.from({ length: text.length }, (_, at) => text.charCodeAt(at)))] : [asAll];
}

/** The fields of an address or a form, as URLSearchParams gives them. Node's own throws an error inside for every field that is not UTF-8, and catches it: many of them keep a server busy. */
export function fieldsIn(text: string): [name: string, value: string][] {
    const fields: [string, string][] = [];
    for (const field of text.split("&")) {
        if (field === "") {
            continue;
        }
        const equals = field.indexOf("=");
        const [name, value] = [fromForm(equals < 0 ? field : field.slice(0, equals)), equals < 0 ? [""] : fromForm(field.slice(equals + 1))];
        for (const called of name) {
            value.forEach((says) => fields.push([called, says]));
        }
    }
    return fields;
}

/** Pieces of something that was read, put together. */
export function joined(pieces: Uint8Array[], size = pieces.reduce((sum, piece) => sum + piece.byteLength, 0)): Uint8Array<ArrayBuffer> {
    const whole = new Uint8Array(size);
    let at = 0;
    for (const piece of pieces) {
        whole.set(piece, at);
        at += piece.byteLength;
    }
    return whole;
}

/** Reads until there is no more, or more than so many bytes, or for so long, or for longer where what came by then is like that. What is left then is dropped there and then. */
export async function readSoFar(body: ReadableStream<Uint8Array>, most: number, withinMs?: number, longer?: { withinMs: number; where: (bytes: Uint8Array) => boolean }): Promise<{ bytes: Uint8Array<ArrayBuffer>; isWhole: boolean }> {
    const pieces: Uint8Array[] = [];
    let [size, isLate, isOver] = [0, false, false];
    const reader = body.getReader();
    const stop = () => void reader.cancel().catch(() => undefined);
    // Cancelled, it says that there is no more.
    const end = () => ((isLate = true), stop());
    let timer =
        withinMs === undefined
            ? undefined
            : setTimeout(() => {
                  if (longer?.where(joined(pieces, size)) !== true) {
                      end();
                      return;
                  }
                  isOver = true;
                  timer = setTimeout(end, longer.withinMs - withinMs);
              }, withinMs);
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) {
                return { bytes: joined(pieces, size), isWhole: !isLate };
            }
            pieces.push(value);
            size += value.byteLength;
            if (size > most || (isOver && longer?.where(joined(pieces, size)) !== true)) {
                stop();
                return { bytes: joined(pieces, size), isWhole: false };
            }
        }
    } finally {
        clearTimeout(timer);
    }
}

/** Reads an answer to its end, or gives null for one that is longer than it may be. */
export async function readUpTo(response: Response, most: number): Promise<Uint8Array<ArrayBuffer> | null> {
    if (response.body === null) {
        return new Uint8Array(0);
    }
    const { bytes, isWhole } = await readSoFar(response.body, most);
    return isWhole ? bytes : null;
}

/** So much is read at once, where there is as much. */
const A_PIECE = 64 * 1024;

/** What Cloudflare's engine has beside what the web has: it waits for so much, unless there is no more. */
interface Larger {
    readAtLeast?(least: number, into: Uint8Array): Promise<{ done: boolean; value?: Uint8Array }>;
}

/**
 * Reads what somebody sends, in pieces as large as there are. Cloudflare's engine hands it over in very many small ones otherwise, and each that
 * comes by the plugin costs a little of what a Worker may use. isAll is whether all of it is on its way: nobody waits for an answer in between.
 */
export function piecesFrom(body: ReadableStream<Uint8Array>, isAll: boolean): { read(): Promise<{ done: boolean; value?: Uint8Array }>; cancel(): Promise<void> } {
    try {
        const reader = body.getReader({ mode: "byob" });
        const larger = reader as unknown as Larger;
        if (typeof larger.readAtLeast === "function") {
            return { read: () => (isAll && larger.readAtLeast !== undefined ? larger.readAtLeast(A_PIECE, new Uint8Array(A_PIECE)) : reader.read(new Uint8Array(A_PIECE))), cancel: () => reader.cancel() };
        }
        reader.releaseLock();
    } catch {
        // Not every one can be read like that.
    }
    const reader = body.getReader();
    return { read: () => reader.read(), cancel: () => reader.cancel() };
}

/** The first bytes of what was sent with a request, and whether that is all of it. */
export interface Beginning {
    bytes: Uint8Array;
    isWhole: boolean;
}

/**
 * How long what is sent is waited for before the website is given it: where its sender says how much it is, and where that goes on for as long as they like, such as
 * somebody's voice, which a website may answer while it hears it. Whatever comes later is looked at all the same, on its way to the website.
 */
export const sentWithinMs = (isLengthSaid: boolean): number => (isLengthSaid ? 3000 : 500);

/**
 * The first so many bytes of what was sent with a request, or fewer where the very first of them say that it is not worth the wait, or where
 * no more of it comes in time. The request is still whole afterwards.
 */
export async function beginningOf(request: Request, most: number, isEnough: (first: Uint8Array) => boolean = () => false, withinMs?: number, isWholeCopy = false): Promise<Beginning> {
    const pieces: Uint8Array[] = [];
    let [size, isWhole] = [0, true];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const isLate = withinMs === undefined ? null : new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), withinMs)));
    const all = piecesOf(request, most, 0, isWholeCopy);
    try {
        for (;;) {
            const next = isLate === null ? await all.next() : await Promise.race([all.next(), isLate]);
            if (next?.done === true) {
                break;
            }
            if (next !== null) {
                pieces.push(next.value);
                size += next.value.length;
            }
            if (next === null || size >= most || (pieces.length === 1 && isEnough(next.value))) {
                isWhole = false;
                const ends = all.return(undefined).catch(() => undefined);
                if (isWholeCopy) {
                    await ends;
                }
                break;
            }
        }
    } catch {
        // Whoever sent it is gone.
    } finally {
        clearTimeout(timer);
    }
    return { bytes: joined(pieces, size), isWhole };
}

/**
 * What was sent with a request, piece by piece and as far as so many bytes, without its first ones where those are known. The request is still whole afterwards. It is
 * a copy that is read. Next.js 15 can give the website nothing any more once such a copy was read half way, so with isWholeCopy the rest of it is read and dropped.
 */
export async function* piecesOf(request: Request, most: number, known = 0, isWholeCopy = false): AsyncGenerator<Uint8Array> {
    if (request.method === "GET" || request.method === "HEAD" || request.body === null || request.bodyUsed) {
        return;
    }
    const { body } = request.clone();
    const reader = body === null ? undefined : piecesFrom(body as ReadableStream<Uint8Array>, request.headers.has("content-length"));
    try {
        for (let at = 0; reader !== undefined && at < most; ) {
            const { done, value = new Uint8Array(0) } = await reader.read();
            if (at + value.length > known) {
                yield value.subarray(Math.max(0, known - at));
            }
            at += value.length;
            if (done) {
                return;
            }
        }
    } finally {
        while (isWholeCopy && reader !== undefined && !(await reader.read().catch(() => ({ done: true }))).done);
        void reader?.cancel().catch(() => undefined);
    }
}

/** What opens Brotli where Node's own parts are at hand, as in a Worker with nodejs_compat. */
function brotliInNode(): ((bytes: Uint8Array, most: number) => Uint8Array) | undefined {
    const has = (globalThis as { process?: { getBuiltinModule?: (name: string) => unknown } }).process;
    const zlib = has?.getBuiltinModule?.("node:zlib") as { brotliDecompressSync?: (bytes: Uint8Array, options: { maxOutputLength: number }) => Uint8Array } | undefined;
    const { brotliDecompressSync } = zlib ?? {};
    return brotliDecompressSync === undefined
        ? undefined
        : (bytes, most) => {
              try {
                  return new Uint8Array(brotliDecompressSync(bytes, { maxOutputLength: 16 * most }).subarray(0, most));
              } catch {
                  // It was not pressed like that, or it becomes far too much.
                  return new Uint8Array(0);
              }
          };
}

/** Opens what was pressed on its way, as far as it is there and no further than so many bytes. Gives nothing where nobody here can. */
export async function opened(bytes: Uint8Array, how: string, most: number): Promise<Uint8Array> {
    const pieces: Uint8Array[] = [];
    if (how === "br") {
        // Few platforms have that among what the web has, and most of them have it from Node.
        const inNode = brotliInNode();
        if (inNode !== undefined) {
            return inNode(bytes, most);
        }
    }
    try {
        // Written like this Next.js finds no word in it that it would warn of while a website is built.
        const Opens = Reflect.get(globalThis, "DecompressionStream") as typeof DecompressionStream;
        const { readable, writable } = new Opens((how === "br" ? "brotli" : how.replace(/^x-/, "")) as CompressionFormat);
        const writer = writable.getWriter();
        // Something of it may be missing. What there is comes out before that is noticed.
        const isWritten = writer.write(bytes as Uint8Array<ArrayBuffer>).then(() => writer.close());
        isWritten.catch(() => undefined);
        const reader = readable.getReader();
        for (let size = 0; size < most; ) {
            const { done, value } = await reader.read();
            if (done) {
                break;
            }
            pieces.push(value);
            size += value.length;
        }
        void reader.cancel().catch(() => undefined);
    } catch {
        // It was not pressed like that, not to its end, or something comes after it. A website may well read it all the same.
        if (/^(?:x-)?gzip$|^deflate$/.test(how)) {
            return inflated(bytes, how, most);
        }
    }
    return joined(pieces).subarray(0, most);
}

/** Reads a request's body without consuming the request, up to so many bytes. A larger one is left out. */
export async function readBody(request: Request, most: number): Promise<Uint8Array> {
    const empty = new Uint8Array(0);
    if (request.method === "GET" || request.method === "HEAD" || request.body === null) {
        return empty;
    }
    const declared = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > most) {
        return empty;
    }
    try {
        const bytes = new Uint8Array(await request.clone().arrayBuffer());
        return bytes.length > most ? empty : bytes;
    } catch {
        return empty;
    }
}
