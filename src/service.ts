// What the installer asks the maze service, and the one private link for all of somebody's websites.
//
// Each website has a page with a private link of its own. Whoever has several can have one link that opens all of
// them: the service keeps that list, and a website that is signed up with the link is on it from the start.
// Whoever has the link can see and change every website on it. So it is sent to nobody but the service that it
// belongs to, and to nobody whom that sends somebody on to.

import { createHash } from "node:crypto";

/** Somebody is waiting for it. Knocking at a website's doors is what takes longest. */
export const ANSWERS_WITHIN_MS = 30_000;

/** A no, in the service's own words where it has any. What stands in between may say no as well, and knows nothing of the service's: isItsOwn tells them apart. */
export class Refused extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly isItsOwn: boolean,
    ) {
        super(message);
    }
}

/** Asks the service something, and gives what it says. Whatever goes wrong is said in words that somebody in front of a terminal can do something with. */
export async function call<T>(doFetch: typeof fetch, url: string, init: RequestInit): Promise<T> {
    let response: Response;
    try {
        response = await doFetch(url, { ...init, signal: AbortSignal.timeout(ANSWERS_WITHIN_MS) });
    } catch (error) {
        throw new Error(`The maze service at ${new URL(url).origin} ${(error as Error).name === "TimeoutError" ? "does not answer" : "could not be reached"}. Try again in a while.`);
    }
    let body: unknown = null;
    try {
        body = await response.json();
    } catch {
        // The status alone is the answer.
    }
    if (!response.ok) {
        const why = (body as { error?: string } | null)?.error;
        throw new Refused(why ?? `The maze service answered with status ${response.status}.`, response.status, why !== undefined);
    }
    if (typeof body !== "object" || body === null) {
        throw new Error(`Something else than the maze service answered for ${new URL(url).origin}. Do you have to sign in to this network first? Try again after that.`);
    }
    return body as T;
}

/** What a website's key is shown with, where the service is asked about that website. */
export const withKey = (key: string, more: Record<string, string> = {}) => ({ headers: { Authorization: `Bearer ${key}`, ...more } });
/** The address that a website has at the service by now, by its key. */
export const addressBy = async (doFetch: typeof fetch, endpoint: string, key: string): Promise<string | undefined> => (await call<{ site?: string }>(doFetch, `${endpoint}/v1/check`, withKey(key))).site;

// ---- One private link for all websites.

/** A list of websites, as its private link says it. */
export interface SiteList {
    /** The maze service that keeps it. */
    endpoint: string;
    /** What opens it. */
    token: string;
}

/** What the service says of a list, as far as it is used here. */
export interface ListView {
    /** Path is where a website's page is when it is opened through the list. It ends with the website's number. */
    websites: { site: string; path?: string }[];
    /** Whether messages about them go somewhere. */
    alerts: { on: boolean };
}

/** What became of websites that were brought to a list. */
export interface Brought {
    /** Where the list's page is. It is empty where none was made, because all of them are on another one. */
    path: string;
    added: number;
    /** Those that are on another list, by name. They stay there. */
    elsewhere: string[];
    /** How many of their private links open nothing any more. */
    unknown: number;
    /** Those that only watch from now on, by name, because their owner wants new ones on that list to begin like that. */
    watching?: string[];
}

const ITS_LINK = /^(?:(https?:\/\/[^\s/?#]+)\/[as]\/)?(cg_[0-9a-f]+)(?:_cs_[0-9a-f]+)?\/?(?:[?#]\S*)?$/i;

/** Reads a list's private link, however somebody copied it: whole, only its last part, or from the page of a website that was opened through it. Null where it is none. */
export function listIn(link: string, endpoint: string): SiteList | null {
    const [, at = endpoint, token = ""] = ITS_LINK.exec(link.trim()) ?? [];
    return token === "" || !URL.canParse(at) ? null : { endpoint: new URL(at).origin, token: token.toLowerCase() };
}

export const listPage = ({ endpoint, token }: SiteList): string => `${endpoint}/a/${token}`;
/** What a list goes by where its link is not told. Whoever knows the link sees by it whether that is the one. */
export const listMark = ({ token }: SiteList): string => createHash("sha256").update(`cantic-maze-list:${token}`).digest("hex").slice(0, 32);

/** How the service is asked something with a private link, or with many of them. */
const inPrivate = (token: string, body?: object): RequestInit => ({
    headers: { ...(token === "" ? {} : { authorization: `Bearer ${token}` }), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
    redirect: "error",
});

/** Throws where the service has said something else than what it was asked. One of somebody's own may be of any age. */
function throwUnless(isIt: boolean) {
    if (!isIt) {
        throw new Error("The maze service has answered something else than it was asked.");
    }
}

/** What is on a list now. Null where its link opens nothing any more: its owner has made a new one, or given that page up. */
export async function lookAtList(doFetch: typeof fetch, { endpoint, token }: SiteList): Promise<ListView | null> {
    try {
        const view = await call<ListView>(doFetch, `${endpoint}/v1/group?quick`, inPrivate(token));
        throwUnless(Array.isArray(view.websites) && typeof view.alerts?.on === "boolean");
        return view;
    } catch (error) {
        if (error instanceof Refused && error.status === 401 && error.isItsOwn) {
            return null;
        }
        throw error;
    }
}

/** So many websites are asked about in one go. The service takes a thousand. */
const ASKED_AT_ONCE = 500;

/** Where a website is by now, and the mark of the list that it is on, which is empty where it is on none. */
export interface OnWhich {
    site: string;
    list: string;
}
/** Which list websites are on now, each by its own private link. Null for a link that opens none any more. */
export async function onWhich(doFetch: typeof fetch, endpoint: string, owners: string[]): Promise<(OnWhich | null)[]> {
    const all: (OnWhich | null)[] = [];
    for (let at = 0; at < owners.length; at += ASKED_AT_ONCE) {
        const some = owners.slice(at, at + ASKED_AT_ONCE);
        const { websites } = await call<{ websites: (OnWhich | null)[] }>(doFetch, `${endpoint}/v1/groups/of`, inPrivate("", { owners: some }));
        throwUnless(Array.isArray(websites) && websites.length === some.length);
        all.push(...websites);
    }
    return all;
}

/** Signs a website up, onto a list where there is one for it. */
export const enroll = <T>(doFetch: typeof fetch, endpoint: string, site: string, list: SiteList | null): Promise<T> =>
    list === null
        ? call<T>(doFetch, `${endpoint}/v1/sites`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ site }) })
        : call<T>(doFetch, `${list.endpoint}/v1/sites`, inPrivate("", { site, group: list.token }));

/** Puts websites on a list that are signed up already, and makes one where there is none yet. Each goes by its own private link: nobody else can put it there. One that is on another list stays there. */
export async function bringTo(doFetch: typeof fetch, endpoint: string, list: SiteList | null, owners: string[]): Promise<Brought> {
    const brought = await call<Brought>(doFetch, list === null ? `${endpoint}/v1/groups` : `${list.endpoint}/v1/group/add`, inPrivate(list?.token ?? "", { owners, move: false }));
    throwUnless(typeof brought.path === "string" && Array.isArray(brought.elsewhere));
    return brought;
}
