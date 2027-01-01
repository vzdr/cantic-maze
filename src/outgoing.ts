// Shows an answer of a server in Node to the plugin.
//
// A website in Node writes its answer down itself, bit by bit, and nobody is asked about it. What it does to its answer
// is left alone here. Its own functions run as ever, with all that they say, refuse and throw. Only the last step is in other
// hands: Node has a list in which the bytes of an answer wait while it is not that answer's turn on a connection yet.
//
//   - Where the plugin has to see an answer before it goes out (hold), it waits in that list until it was looked at. Then it
//     goes out, to the letter, or another one does in its place. This is only for a tool that nobody is signed in to, and at
//     addresses that are shut.
//   - Where an answer only has to be known (watch), such as now and then one that a person in a browser is given, nothing
//     waits at all. The bytes go out as they come, and a copy of them is looked at afterwards.
//
// Of HTTP/2 Node has no such list, and nothing is looked at there.
//
// All of this happens in the middle of the website's own work: whatever is thrown here is thrown at the website, which would break off, and Node might end it for that.
// So what is decided here is asked with a net under it (orElse), and where it fails the answer goes out as it is.

import type { IncomingMessage, ServerResponse } from "node:http";
import type * as Http from "node:http";
import type * as Zlib from "node:zlib";

import { isLookedThrough, isOnlyBegun, type Look, LOOKED_THROUGH, WAITED_AT_MOST_MS, WAITED_FOR_MS } from "./leaks.js";
import { orElse } from "./small.js";

type Then = (error?: Error | null) => void;
interface Waiting {
    data: string | Uint8Array;
    encoding: BufferEncoding | null | undefined;
    callback: Then | null | undefined;
}

/** What an answer has inside of it in Node, under the same names since version 12. */
interface Inside {
    /** The head as it goes out. Null until the website has said it. */
    _header: string | null;
    /** Whether the connection ends with this answer. */
    _last: boolean;
    /** What waits, and how much that is. */
    outputData: Waiting[];
    outputSize: number;
    _onPendingData(size: number): void;
    /** The last step: puts bytes on the connection, or into the list. */
    _writeRaw(data: string | Uint8Array, encoding?: BufferEncoding | null | Then, callback?: Then | null, size?: number): boolean;
    end(...said: unknown[]): this;
    /** Puts what waits on the connection. */
    _flush(): void;
}
type Answer = ServerResponse & Inside;

/** Whether an answer is one of Node's, in which nothing is nailed down that has to be taken in hand: half of this is worse than nothing. */
const isKnown = (res: ServerResponse): res is Answer => {
    const { outputData, outputSize, _writeRaw, _flush, _onPendingData } = res as Partial<Answer>;
    const isLoose = ["_writeRaw", "_flush", "end", "writableLength", "writableHighWaterMark"].every((name) => Object.getOwnPropertyDescriptor(res, name)?.configurable !== false);
    return Array.isArray(outputData) && typeof outputSize === "number" && [_writeRaw, _flush, _onPendingData].every((one) => typeof one === "function") && isLoose && Object.isExtensible(res);
};

/** What opens an answer that is pressed. It may stop in the middle. */
const most = { maxOutputLength: 8 * LOOKED_THROUGH };
const OPENS: Record<string, (pressed: Buffer, zlib: typeof Zlib) => Buffer> = {
    "": (plain) => plain,
    identity: (plain) => plain,
    gzip: (pressed, zlib) => zlib.gunzipSync(pressed, { finishFlush: zlib.constants.Z_SYNC_FLUSH, ...most }),
    "x-gzip": (pressed, zlib) => zlib.gunzipSync(pressed, { finishFlush: zlib.constants.Z_SYNC_FLUSH, ...most }),
    deflate: (pressed, zlib) => zlib.inflateSync(pressed, { finishFlush: zlib.constants.Z_SYNC_FLUSH, ...most }),
    br: (pressed, zlib) => zlib.brotliDecompressSync(pressed, { finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH, ...most }),
};

/** What a head says under a name. */
const saidIn = (head: string, name: string): string => new RegExp(`\\r\\n${name}:[ \\t]*([^\\r\\n]*)`, "i").exec(head)?.[1].trim().toLowerCase() ?? "";
/** Whether an answer with this head is one to look at. */
const isToBeRead = (status: number, head: string, { ofPages }: Look): boolean =>
    orElse(() => status >= 200 && status < 300 && isLookedThrough(saidIn(head, "content-type"), ofPages) && OPENS[saidIn(head, "content-encoding")] !== undefined, false);

/** An answer that goes out in pieces says before each how long it is. This is what stands in them, as far as it goes. */
function piecesOf(bytes: Buffer): Buffer {
    const pieces: Buffer[] = [];
    for (let at = 0; at < bytes.length; ) {
        const ends = bytes.indexOf("\r\n", at);
        const size = ends < 0 ? 0 : Number.parseInt(bytes.toString("latin1", at, ends), 16);
        if (!(size > 0)) {
            break;
        }
        pieces.push(bytes.subarray(ends + 2, ends + 2 + size));
        at = ends + 2 + size + 2;
    }
    return Buffer.concat(pieces);
}

const bytesOf = ({ data, encoding }: Waiting): Buffer => (typeof data === "string" ? Buffer.from(data, encoding ?? "utf8") : Buffer.from(data.buffer, data.byteOffset, data.byteLength));

/** What an answer says, as text, from its bytes as they go out. Its head goes out with the first piece where that is a text, and by itself where it is not. */
function textOf(head: string, waiting: Waiting[], zlib: typeof Zlib): string {
    const whole = Buffer.concat(waiting.map(bytesOf));
    const first = (["latin1", "utf8"] as const).map((letters) => Buffer.from(head, letters)).find((one) => whole.subarray(0, one.length).equals(one));
    const all = whole.subarray(first?.length ?? 0);
    const said = saidIn(head, "transfer-encoding").includes("chunked") ? piecesOf(all) : all;
    return OPENS[saidIn(head, "content-encoding")](said, zlib).subarray(0, LOOKED_THROUGH).toString();
}

/**
 * Puts something in the place of what an answer has inside, and gives what takes it out again. Where the website has put something of
 * its own on top of it since, that stays, and what is underneath only hands on.
 */
function putInside<Name extends "_writeRaw" | "_flush" | "end">(res: Answer, name: Name, made: Answer[Name]): () => void {
    const before = Object.getOwnPropertyDescriptor(res, name);
    const own = res[name] as (...said: unknown[]) => unknown;
    let isOver = false;
    const stands = function (this: Answer, ...said: unknown[]) {
        return (isOver ? own : (made as (...said: unknown[]) => unknown)).apply(this, said);
    };
    Object.defineProperty(res, name, { value: stands, writable: true, configurable: true, enumerable: false });
    return () => {
        isOver = true;
        if ((res[name] as unknown) !== stands) {
            return;
        }
        delete (res as unknown as Record<string, unknown>)[name];
        if (before !== undefined) {
            Object.defineProperty(res, name, before);
        }
    };
}

/** What an answer has that waits already: the plugin may be there twice, in a server and in the part of the website that came with one of its own. */
const WAITS = Symbol.for("cantic-decoy.waits");

/** Has look see a copy of an answer once it is out. Nobody waits for that, and nothing comes of it for whoever asked. */
export function watch(answer: ServerResponse, look: Look, zlib: typeof Zlib) {
    if (!isKnown(answer)) {
        return;
    }
    const res: Answer = answer;
    const seen: Waiting[] = [];
    let size = 0;
    const own = res._writeRaw;
    const putBack = putInside(res, "_writeRaw", function (data, encoding, callback, length) {
        orElse(() => keep(data, typeof encoding === "function" ? null : encoding), undefined);
        return own.call(res, data, encoding, callback, length);
    });
    function keep(data: string | Uint8Array, encoding: Waiting["encoding"]) {
        if (res._header === null) {
            return;
        }
        if (seen.length === 0 && !isToBeRead(res.statusCode, res._header, look)) {
            putBack();
            return;
        }
        // Whoever wrote it may use its memory for something else afterwards.
        seen.push({ data: typeof data === "string" ? data : Buffer.from(data), encoding, callback: null });
        size += data.length;
        if (size >= LOOKED_THROUGH) {
            over();
        }
    }
    function over() {
        const [head, waiting] = [res._header, seen.splice(0)];
        putBack();
        res.off("finish", over);
        if (head !== null && waiting.length > 0) {
            // What cannot be opened says nothing.
            void Promise.resolve().then(() => look(res.statusCode, saidIn(head, "content-type"), textOf(head, waiting, zlib))).catch(() => null);
        }
    }
    res.once("finish", over);
}

/**
 * Has look see an answer before any of it goes out. say writes another one, whole, where that is to go out in its place.
 */
export function hold(req: IncomingMessage, answer: ServerResponse, look: Look, { http, zlib }: { http: typeof Http; zlib: typeof Zlib }, say: (to: ServerResponse, instead: Response) => Promise<void>) {
    if (!isKnown(answer) || WAITS in answer) {
        return;
    }
    Object.defineProperty(answer, WAITS, { value: true });
    const res: Answer = answer;
    /** "open" until there is something of it, "waits" from then on, "goes" once it goes out by itself, and "over" where another one went out. */
    let state: "open" | "waits" | "goes" | "over" = "open";
    let isLooking = false;
    /** Whether it was waited for already, and there was nothing to look at yet. */
    let isLate = false;
    let size = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const own = res._writeRaw;

    const putBackFlush = putInside(res, "_flush", () => undefined);
    const ownEnd = res.end as (...said: unknown[]) => Answer;
    // An answer that is all there is looked at before anything else happens. Some websites answer twice by mistake, or close the server right after the last
    // word, and then an answer that is still on its way is lost.
    const putBackEnd = putInside(res, "end", function (this: Answer, ...said: unknown[]) {
        const ended = ownEnd.apply(this, said);
        if (res.writableEnded) {
            lookNow();
        }
        return ended;
    });
    const putBackWrite = putInside(res, "_writeRaw", function (data, encoding, callback, length) {
        const [how, then] = typeof encoding === "function" ? [null, encoding] : [encoding, callback];
        if (state === "over") {
            // The website goes on with an answer that nobody is given any more. It is told that all of it is out.
            if (typeof then === "function") {
                process.nextTick(then);
            }
            return true;
        }
        if (state === "goes" || res._header === null) {
            // Without a head it is a word in between, such as "go on" to whoever asks whether to send something large.
            return own.call(res, data, encoding, callback, length);
        }
        if (state === "open") {
            if (!isToBeRead(res.statusCode, res._header, look)) {
                letGo();
                return own.call(res, data, encoding, callback, length);
            }
            state = "waits";
            // An answer that goes on for as long as somebody listens is never through.
            timer = setTimeout(() => {
                if (isBegun()) {
                    lookNow();
                    return;
                }
                isLate = true;
                timer = setTimeout(lookNow, WAITED_AT_MOST_MS - WAITED_FOR_MS);
            }, WAITED_FOR_MS);
        }
        const one: Waiting = { data: typeof data === "string" ? data : Buffer.from(data), encoding: how, callback: then };
        res.outputData.push(one);
        res.outputSize += data.length;
        res._onPendingData(data.length);
        size += data.length;
        process.nextTick(() => {
            if (state !== "waits") {
                return;
            }
            if (res.writableEnded || (isLate && isBegun())) {
                lookNow();
            } else if (typeof one.callback === "function") {
                // Whoever writes the next piece only once this one is out would wait for us, and we for the next piece.
                const { callback: next } = one;
                one.callback = null;
                next();
            }
        });
        if (size >= LOOKED_THROUGH) {
            // Only once Node has noted that the website waits: it is told to go on when what waits has gone out, and nobody would tell it afterwards.
            process.nextTick(lookNow);
        }
        // The website is told to wait once there is enough to look at.
        return size < LOOKED_THROUGH;
    });
    // Nobody is there any more to say anything to.
    res.once("close", letGo);
    const hasNoLength = Number.isNaN(res.writableLength);
    if (hasNoLength) {
        // What stands for a connection on some platforms does not say how much waits in it. Node takes that for nothing, and says that the answer is over.
        Object.defineProperty(res, "writableLength", { get: () => res.outputSize, configurable: true });
    }

    // Newer versions of Node go by how much of an answer waits when they tell the website to wait with the next piece. Here more of it may lie than usual.
    Object.defineProperty(res, "writableHighWaterMark", { get: () => 2 * LOOKED_THROUGH, configurable: true });
    const putBackMark = () => void delete (res as unknown as Record<string, unknown>).writableHighWaterMark;

    /** From here on the answer goes out as it would have, and first what waits of it. */
    function letGo() {
        if (state !== "open" && state !== "waits") {
            return;
        }
        const waited = state === "waits";
        state = "goes";
        clearTimeout(timer);
        res.off("close", letGo);
        if (hasNoLength) {
            delete (res as unknown as Record<string, unknown>).writableLength;
        }
        putBackWrite();
        putBackEnd();
        putBackMark();
        putBackFlush();
        if (waited) {
            res._flush();
        }
    }

    /** Whether there is something of it to look at by now. What cannot be opened is not worth a wait either. */
    const isBegun = (): boolean => orElse(() => !isOnlyBegun(textOf(res._header ?? "", res.outputData, zlib)), true);

    function lookNow() {
        if (isLooking || state !== "waits") {
            return;
        }
        isLooking = true;
        clearTimeout(timer);
        let seen: ReturnType<Look> = null;
        try {
            const head = res._header ?? "";
            seen = look(res.statusCode, saidIn(head, "content-type"), textOf(head, res.outputData, zlib));
        } catch {
            // What cannot be opened or looked at goes out as it is: the website must keep working.
        }
        if (seen === null) {
            letGo();
        } else {
            // Half of another answer is nothing that anybody could do something with.
            void putInItsPlace(seen).catch(() => res.destroy());
        }
    }

    async function putInItsPlace(seen: Promise<Response | null>) {
        let other: Answer | null = null;
        try {
            const instead = await seen;
            if (instead !== null) {
                other = new http.ServerResponse(req) as Answer;
                const how = res as unknown as Record<string, unknown>;
                Object.assign(other, Object.fromEntries(["shouldKeepAlive", "sendDate", "_keepAliveTimeout", "_maxRequestsPerSocket", "maxRequestsOnConnectionReached"].filter((name) => how[name] !== undefined).map((name) => [name, how[name]])));
                if (!res.writableEnded) {
                    // The website is not through with its own. The connection is of no use to anybody after that.
                    other.shouldKeepAlive = false;
                }
                await say(other, instead);
            }
        } catch {
            // What cannot be said goes out as it is: the website must keep working.
            other = null;
        }
        if (other === null || (state as string) !== "waits") {
            letGo();
            return;
        }
        state = "over";
        res.off("close", letGo);
        // The website still hears that what it wrote is out, and then that its answer is over: it may give something back then.
        const theirs = res.outputData.filter(({ callback }) => typeof callback === "function").map(({ callback }): Waiting => ({ data: "", encoding: "latin1", callback }));
        putBackEnd();
        putBackMark();
        res._onPendingData(other.outputSize - res.outputSize);
        [res.outputData, res.outputSize, res._last, res.statusCode] = [[...other.outputData.map((one) => ({ ...one, callback: null })), ...theirs], other.outputSize, other._last, other.statusCode];
        putBackFlush();
        res._flush();
        if (!res.writableEnded) {
            (res.socket as { destroySoon?(): void } | null)?.destroySoon?.();
        }
    }
}
