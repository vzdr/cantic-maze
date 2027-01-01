// Asking a website something on its own machine, by Node's own means.
//
// fetch writes the name of the machine that is asked itself, whatever it is given. Many a website
// says something else under another name: it keeps search engines away from its test copies, or is
// ten shops in one. So where Node is there to be had, the plugin asks as a visitor's request came:
// under the same name. It also sees how the headers of an answer are written, so that one that is
// passed on looks like any other.

import type * as Http from "node:http";
import type * as Https from "node:https";
import type * as Stream from "node:stream";
import type * as Zlib from "node:zlib";

import { isPublicAddress } from "./address.js";
import { cookiesIn } from "./small.js";

/** The parts of Node that are used here. */
export interface Nodes {
    http: typeof Http;
    https: typeof Https;
    stream: typeof Stream;
    zlib: typeof Zlib;
}

/** Where a server listens that has no port: a file on its machine. */
export type Listens = { socketPath: string } | Record<string, never>;

/** How the website wrote an answer to such a question: each header as it stands, in its order, up to where Node's own begin, and how it was pressed. */
interface Written {
    headers: [name: string, value: string][];
    pressed: string;
}
const written = new WeakMap<Response, Written>();
export const writtenIn = (answer: Response): Written => written.get(answer) ?? { headers: [], pressed: "" };
/** Has an answer that the plugin made itself written down like one of the website's own. */
export function writtenLike(answer: Response, { headers }: Pick<Written, "headers">): Response {
    written.set(answer, { headers, pressed: "" });
    return answer;
}

/** What Node says by itself of an answer in its own words, from the time on: it stands at the very end, and is said anew. */
const NODES_OWN = new Set(["connection", "keep-alive", "transfer-encoding", "content-length"]);
export function beforeNodes(said: Written["headers"]): Written["headers"] {
    const at = said.findIndex(([name]) => name === "Date");
    return at < 0 || said.slice(at + 1).some(([name]) => !NODES_OWN.has(name.toLowerCase())) ? said : said.slice(0, at);
}

/** Names that servers do not write as other words are written. */
const SPELLED: Record<string, string> = { etag: "ETag", "www-authenticate": "WWW-Authenticate", "x-xss-protection": "X-XSS-Protection", "x-dns-prefetch-control": "X-DNS-Prefetch-Control" };
const inCapitals = (name: string) => SPELLED[name] ?? (name.startsWith("x-nextjs-") ? name : name.replace(/(?:^|-)[a-z]/g, (letter) => letter.toUpperCase()));

/**
 * What an answer says of itself, as the website would write it down: in its letters, in its order and in as
 * many lines. said is how the website wrote the answer that this one was made from. What it did not say there
 * has its place in usual, where "" stands for all that is not named in it, and is written with capitals or without.
 */
export function asWritten(headers: Headers, said: Written["headers"], usual: readonly string[], capitals: boolean): [name: string, value: string | string[]][] {
    const names = [...new Set(said.map(([name]) => name.toLowerCase()))];
    const placeOf = (name: string) => usual.indexOf(usual.includes(name) ? name : "");
    // What time it is says whatever sends the answer out, unless the website did.
    const others = [...headers.keys()].filter((name) => name !== "date" && !names.includes(name)).sort((one, other) => placeOf(one) - placeOf(other));
    return [...names, ...new Set(others)].flatMap((name): [string, string | string[]][] => {
        const value = name === "set-cookie" ? cookiesIn(headers) : headers.get(name);
        if (value === null || value.length === 0) {
            return [];
        }
        const lines = said.filter(([one]) => one.toLowerCase() === name);
        const values = lines.map(([, one]) => one);
        // What the website says in several lines is not said in one.
        const isSame = values.length > 1 && [values.join(", "), [...new Set(values)].join(", ")].includes(String(value));
        return [[lines[0]?.[0] ?? (capitals ? inCapitals(name) : name), isSame ? values : value]];
    });
}

/** The ways to press an answer that can be opened here. */
const PRESSES = ["gzip", "x-gzip", "deflate", "br"];
/** What a visitor takes of them, as it says it. */
export const pressesOf = (accepts: string | null): string =>
    (accepts ?? "")
        .split(",")
        .map((one) => one.trim().toLowerCase())
        .filter((one) => /^[a-z-]+(?:;q=[01](?:\.\d{1,3})?)?$/.test(one) && PRESSES.includes(one.split(";")[0]))
        .join(", ");

/** What was pressed on its way, as it was before: fetch gives an answer so too. */
function unpressed(nodes: Nodes, got: Http.IncomingMessage, how: string): Stream.Readable {
    if (how === "") {
        return got;
    }
    const { createBrotliDecompress, createInflate, createUnzip } = nodes.zlib;
    const open = new Map<string, () => Stream.Transform>([["gzip", createUnzip], ["x-gzip", createUnzip], ["deflate", createInflate], ["br", createBrotliDecompress]]).get(how)?.();
    if (open === undefined) {
        throw new Error(`an answer pressed in a way that is not known here: ${how}`);
    }
    // Where one of the two breaks off, so does the other.
    nodes.stream.pipeline(got, open, () => undefined);
    return open;
}

/** Whether an address is on this machine or in its own network: no certificate is made for one, and nobody else is on the way there. */
export const isNearby = (host: string): boolean => host === "localhost" || (/^[\d.]+$|:/.test(host) ? !isPublicAddress(host.replace(/^\[|\]$/g, "")) : !host.includes("."));

/**
 * Asks the way fetch does, under a name of its own. The certificate of a server that speaks https is
 * made for its name, and is only looked at where the way there leaves this machine and its network. accepts is what whoever
 * writes the answer on takes of the ways to press one: it sees then whether the website does that.
 */
export function askSelf(nodes: Nodes, name: string, listens: Listens = {}, accepts = ""): typeof fetch {
    return (input, init = {}) =>
        new Promise<Response>((resolve, reject) => {
            const url = new URL(String(input));
            const { "x-forwarded-host": beside, "accept-encoding": _, ...headers } = Object.fromEntries(new Headers(init.headers));
            const to = {
                ...(listens.socketPath === undefined ? { host: url.hostname.replace(/^\[|\]$/g, ""), port: url.port } : listens),
                path: url.pathname + url.search,
                method: init.method ?? "GET",
                // Where a server in front says by which name it was asked, that stays beside the one it asks by.
                headers: { ...headers, ...(accepts === "" ? {} : { "accept-encoding": accepts }), ...(beside !== undefined && beside !== name ? { "x-forwarded-host": beside } : {}), host: name || url.host },
                signal: init.signal ?? undefined,
                agent: false as const,
            };
            const take = (got: Http.IncomingMessage) => {
                try {
                    resolve(answerIn(got));
                } catch (error) {
                    got.destroy();
                    reject(error);
                }
            };
            const answerIn = (got: Http.IncomingMessage): Response => {
                const [heads, said] = [new Headers(), [] as Written["headers"]];
                for (let at = 0; at < got.rawHeaders.length; at += 2) {
                    heads.append(got.rawHeaders[at], got.rawHeaders[at + 1]);
                    said.push([got.rawHeaders[at], got.rawHeaders[at + 1]]);
                }
                const how = (got.headers["content-encoding"] ?? "").trim().toLowerCase().replace(/^identity$/, "");
                const status = got.statusCode ?? 502;
                const empty = init.method === "HEAD" || [204, 205, 304].includes(status);
                if (empty) {
                    got.resume();
                }
                const body = empty ? null : unpressed(nodes, got, how);
                const answer = new Response(body === null ? null : (nodes.stream.Readable.toWeb(body) as ReadableStream<Uint8Array>), { status, headers: heads });
                written.set(answer, { headers: beforeNodes(said), pressed: how });
                return answer;
            };
            // A number is no name of a server's: Node 26 stops where it is given one as such.
            const called = name.replace(/:\d+$/, "");
            const secure = { ...to, rejectUnauthorized: listens.socketPath === undefined && !isNearby(url.hostname), servername: /^(?:[\d.]+|\[.*\])$/.test(called) ? "" : called };
            const asked = url.protocol === "https:" ? nodes.https.request(secure, take) : nodes.http.request(to, take);
            asked.on("error", reject);
            asked.end(typeof init.body === "string" || init.body instanceof Uint8Array ? init.body : undefined);
        });
}

/** Node's own parts, where the plugin runs in Node and did not come with them: Next.js puts it in a place that has them, or in one that has not. */
export function nodesHere(): Nodes | null {
    const has = (globalThis as { process?: { getBuiltinModule?: (name: string) => unknown } }).process;
    try {
        const get = (name: string) => has?.getBuiltinModule?.(name);
        const [http, https, stream, zlib] = ["node:http", "node:https", "node:stream", "node:zlib"].map(get);
        return http && https && stream && zlib ? ({ http, https, stream, zlib } as Nodes) : null;
    } catch {
        return null;
    }
}
