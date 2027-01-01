// How a website answers, heard from Node itself.
//
// A proxy of Next.js's is asked before the website answers, and nobody tells it what the answer was. Where
// the website runs on a server of its own, Node does: it says of every request when it arrives and when it
// has been answered, to whoever listens in the same program (its channels "http.server..."). Nothing is
// sent, changed or waited for, and all is over by the time the plugin hears of it. It also hears of requests
// that the website never showed the plugin: those come in through doors it does not guard.

import type * as Hooks from "node:async_hooks";
import type * as Channels from "node:diagnostics_channel";
import type { IncomingMessage, ServerResponse } from "node:http";

import type { Lines } from "./house.js";
import { leadsTo } from "./hunt.js";
import { beforeNodes } from "./self.js";

/** One request, from when it arrives until it has been answered. */
export interface Underway {
    /** The request as it arrived. Next.js takes some words out of it before it shows it to a proxy. */
    request: IncomingMessage;
    /** Whether the plugin was asked about it. */
    seen: boolean;
    /** Is told how the website answered. Left out where the plugin gave the answer. */
    then?: (status: number, cookies: string[], isChallenge: boolean, type: string, to: string, lines: () => Lines) => void;
}

/** Is told of a request that the website answered without asking the plugin, and where it sent it on to, if it did. */
export type Unseen = (request: IncomingMessage, status: number, to: string) => void;

/** What Node says along with both. */
interface Said {
    request: IncomingMessage;
    response: ServerResponse;
    server: object;
}

interface Ears {
    requests: Hooks.AsyncLocalStorage<Underway>;
    unseen: Unseen;
}

/** Next.js loads the plugin anew whenever the code changes while somebody works on it. There is one pair of ears for all of them. */
const EARS = Symbol.for("cantic-decoy.ears");

/**
 * Listens to how this website answers, and returns what gives the request that is being worked on, in the
 * very place where the plugin is asked about it. Null where the plugin does not run in Node, or Node does
 * not say. Whoever listened before is told nothing any more.
 */
export function listen(unseen: Unseen): (() => Underway | undefined) | null {
    const here = globalThis as { [EARS]?: Ears; process?: { getBuiltinModule?: (name: string) => unknown } };
    try {
        const ears = here[EARS] ?? openEars(here.process?.getBuiltinModule);
        if (ears === null) {
            return null;
        }
        ears.unseen = unseen;
        here[EARS] = ears;
        return () => ears.requests.getStore();
    } catch {
        return null;
    }
}

/** What a request that is being worked on said under a name when it arrived. Undefined where it said nothing, and where nobody listens. */
export function saidAtFirst(name: string): string | undefined {
    const said = (globalThis as { [EARS]?: Ears })[EARS]?.requests.getStore()?.request.headers[name];
    return Array.isArray(said) ? said.join(", ") : said;
}

/**
 * What an answer says under one name, line by line. Node keeps no list of the headers that were all said at
 * once with the status: those stand only in what it wrote.
 */
function linesOf(response: ServerResponse, name: "set-cookie" | "location" | "x-action-redirect" | "www-authenticate" | "content-type"): string[] {
    const listed = [response.getHeader(name) ?? []].flat().map(String);
    const { _header: written } = response as { _header?: unknown };
    return listed.length > 0 || typeof written !== "string" ? listed : [...written.matchAll(new RegExp(`^${name}: ?(.*)\\r$`, "gim"))].map(([, line]) => line);
}

/** The lines of an answer that set a cookie. */
export const cookiesSetBy = (response: ServerResponse): string[] => linesOf(response, "set-cookie");

/** Whether an answer asks its visitor to come again with a sign-in, in the words of HTTP. */
export const asksForASignIn = (response: ServerResponse): boolean => response.statusCode === 401 && linesOf(response, "www-authenticate").length > 0;

/** What kind of thing an answer says that it is. */
export const typeOf = (response: ServerResponse): string => linesOf(response, "content-type")[0] ?? "";

/** Where it sends its visitor on to. */
export const whereTo = (response: ServerResponse): string => leadsTo((name) => linesOf(response, name)[0]);

/** All that a website said along with an answer, as it was written. Over HTTP/2 it is not written down, and Node keeps a list of it. */
export function linesIn(response: ServerResponse): Lines {
    const { _header: written } = response as { _header?: unknown };
    if (typeof written !== "string") {
        return Object.entries(response.getHeaders()).flatMap(([name, value]) => [value ?? []].flat().map((one): [string, string] => [name, String(one)]));
    }
    return beforeNodes([...written.matchAll(/^([^\s:]+): ?(.*)\r$/gm)].map(([, name, value]) => [name, value]));
}

/** What throws in here would end the website's whole program: nothing may. */
function openEars(get: ((name: string) => unknown) | undefined): Ears | null {
    const channels = get?.("node:diagnostics_channel") as typeof Channels | undefined;
    const hooks = get?.("node:async_hooks") as typeof Hooks | undefined;
    if (channels === undefined || hooks === undefined) {
        return null;
    }
    const ears: Ears = { requests: new hooks.AsyncLocalStorage<Underway>(), unseen: () => undefined };
    const underway = new WeakMap<object, Underway>();
    /** A program may have servers that are not this website, for its own figures say: only one that asks the plugin at all is. */
    const servers = new WeakSet<object>();
    channels.subscribe("http.server.request.start", (message) => {
        try {
            const { request } = message as Said;
            const one: Underway = { request, seen: false };
            underway.set(request, one);
            ears.requests.enterWith(one);
        } catch {
            // Then nothing is known of this one.
        }
    });
    channels.subscribe("http.server.response.finish", (message) => {
        try {
            const { request, response, server } = message as Said;
            const one = underway.get(request);
            if (one?.seen === true) {
                servers.add(server);
                one.then?.(response.statusCode, cookiesSetBy(response), asksForASignIn(response), typeOf(response), whereTo(response), () => linesIn(response));
            } else if (one !== undefined && servers.has(server)) {
                ears.unseen(request, response.statusCode, linesOf(response, "location")[0] ?? "");
            }
        } catch {
            // Whatever goes wrong here, the website must keep working.
        }
    });
    return ears;
}
