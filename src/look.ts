// Looks at a website on its own machine the way its visitors see it, before and after something is put in front of it. Whatever answers otherwise afterwards has to be put back.
//
// Some of what a website says is another thing each time: the time of day, a number for a form. So each page is asked for twice before anything is done, and only what was the same both times counts.

import { createHash } from "node:crypto";
import * as http from "node:http";
import * as https from "node:https";
import * as net from "node:net";
import * as tls from "node:tls";

import { type Place, SENDS_TO } from "./place.js";
import type { Door } from "./webserver.js";

/** Where a website is asked: at a door of its web server, at its own place, or where everybody finds it. */
export type At = Door | Place | "outside";

/** What an answer looks like. */
export interface Answer {
    status: number;
    type: string;
    /** Where it sends somebody. */
    to: string;
    /** A digest of what it holds, but for a page: those are seldom the same twice. */
    holds: string;
    /** What a page says. */
    page: string;
    /** Where the plugin in front of a website sends its visitors, as that says of itself (front.ts). */
    sendsTo: string;
}

/** Nobody waits longer than that for a page, and more of it than that need not be seen. */
const [WITHIN_MS, MOST_BYTES] = [15_000, 2_000_000];
/** Said to be no browser, and nothing that some web servers turn away at once. */
const AGENT = "Mozilla/5.0 (compatible; Cantic-Maze-Installer)";

const isPlace = (at: Door | Place): at is Place => "protocol" in at;
const isTlsAt = (at: At): boolean => at === "outside" || (isPlace(at) ? at.protocol === "https:" : at.isTls);

/** Opens a connection to a website. */
function connectTo(at: At, name: string): net.Socket {
    const host = name.replace(/:\d+$/, "");
    const socket = net.connect(at === "outside" ? { host, port: Number(/:(\d+)$/.exec(name)?.[1] ?? 443) } : isPlace(at) && at.socketPath !== undefined ? { path: at.socketPath } : { host: at.host, port: at.port });
    if (at !== "outside" && !isPlace(at) && at.saysWho) {
        socket.write(`PROXY TCP4 127.0.0.1 127.0.0.1 40000 ${at.port}\r\n`);
    }
    // Whoever answers here is the machine itself, whatever name is on its certificate.
    return isTlsAt(at) ? tls.connect({ socket, servername: net.isIP(host) === 0 ? host : "", rejectUnauthorized: at === "outside" }) : socket;
}

/** Asks for something by a website's name, and gives null where there is no answer. */
export const ask = (at: At, name: string, path: string): Promise<Answer | null> =>
    // Without a word of an agent: with one, even "none", Node goes its own way to the name, and not by this connection.
    asking(at, name, path, { createConnection: () => connectTo(at, name) });

/** The same by a connection of its own, or by one that an agent keeps for the next question. */
function asking(at: At, name: string, path: string, by: { createConnection: () => net.Socket } | { agent: http.Agent }): Promise<Answer | null> {
    return new Promise((resolve) => {
        const told = at === "outside" ? {} : isPlace(at) ? { "x-forwarded-proto": "https", "x-forwarded-host": name } : at.isBehindTls === true ? { "x-forwarded-proto": "https" } : {};
        const headers = { host: name, "user-agent": AGENT, accept: "text/html,*/*;q=0.8", ...told };
        const asked = (isTlsAt(at) ? https : http).request({ method: "GET", path, headers, ...by });
        const over = (answer: Answer | null, isKept = false) => {
            clearTimeout(timer);
            resolve(answer);
            if (!isKept) {
                asked.destroy();
            }
        };
        const timer = setTimeout(() => over(null), WITHIN_MS);
        asked.on("error", () => over(null));
        asked.on("response", (res) => {
            const parts: Buffer[] = [];
            let size = 0;
            const done = (isWhole: boolean) => {
                const all = Buffer.concat(parts);
                const type = (res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
                const isPage = type === "text/html" || type === "";
                over({ status: res.statusCode ?? 0, type, to: res.headers.location ?? "", holds: isPage ? "" : createHash("sha256").update(all).digest("hex"), page: isPage ? all.toString("utf8") : "", sendsTo: String(res.headers[SENDS_TO] ?? "") }, isWhole && "agent" in by);
            };
            res.on("data", (part: Buffer) => {
                parts.push(part);
                size += part.length;
                if (size > MOST_BYTES) {
                    done(false);
                }
            });
            res.on("end", () => done(true));
            res.on("error", () => over(null));
        });
        asked.end();
    });
}

/** An address at which only somebody in particular answers, and a digest of what they say there. */
export interface Sign {
    path: string;
    holds: string;
}

/** How often a web server is asked until somebody answers who goes by its new settings, with a moment in between. And how long it gets where nobody can see who answers. */
const [OLDER_ONES, BETWEEN_MS, UNSEEN_MS] = [60, 250, 2_000];

/**
 * Asks a website for one page after the other by a single connection, on which somebody in particular has given their sign first. A web server that was only just told to read its settings anew has helpers for a
 * moment that still go by the old ones, the longer the busier it is. Whoever lands at one of those does not come by what was put in, and would find nothing wrong with it. But a connection stays with the helper that
 * took it. "others" is said where there are still such old ones after all that time.
 */
function byOneConnection(at: At, name: string, { path, holds }: Sign, wait: (ms: number) => Promise<void>) {
    let [opened, signed, unseen, tries] = [0, 0, 0, 0];
    const agent = new (isTlsAt(at) ? https : http).Agent({ keepAlive: true, maxSockets: 1 });
    agent.createConnection = () => (opened++, connectTo(at, name));
    return {
        async ask(page: string): Promise<Answer | null | "others"> {
            for (; tries < OLDER_ONES; tries++) {
                if (opened === 0 || signed !== opened) {
                    if ((await asking(at, name, path, { agent }))?.holds !== holds) {
                        agent.destroy();
                        signed = 0;
                        await wait(BETWEEN_MS);
                        continue;
                    }
                    signed = opened;
                }
                const answer = await asking(at, name, page, { agent });
                if (signed === opened) {
                    unseen = 0;
                    return answer;
                }
                // That was another connection. Where it is so each time, the web server keeps none.
                if (unseen > 1) {
                    return answer;
                }
                unseen++;
                if (unseen > 1) {
                    await wait(UNSEEN_MS);
                }
            }
            return "others";
        },
        close: () => agent.destroy(),
    };
}

/** Whether somebody answers there at all, whatever they say. */
export const answers = async (at: At, name: string): Promise<boolean> => (await ask(at, name, "/")) !== null;

/** An address that no website has. What comes for it is as much a website's own as anything else. */
const NOWHERE = "/cantic-maze-looks-for-nothing";
/** So many of the links on the first page are looked at as well. */
const MOST_LINKS = 4;
/** What a link does that is better not followed, even by somebody whom the website does not know. */
const DOES_SOMETHING = /log-?(?:out|off)|sign-?out|delete|remove|unsubscribe|cancel|destroy|add|buy|checkout/i;

/** The address of a link on a website itself, and "" where it leads to its first page, away from there, or does something. */
function pathIn(link: string, name: string): string {
    const { host, pathname, search } = URL.canParse(link, `https://${name}/`) ? new URL(link, `https://${name}/`) : { host: "", pathname: "", search: "" };
    return host === name && search === "" && pathname !== "/" && !DOES_SOMETHING.test(pathname) ? pathname : "";
}

/** The addresses that are looked at: the first page, one that is not there, and some that the first page leads to, pages as well as what is beside them. Null where the website does not answer. */
export async function pagesAt(at: At, name: string): Promise<string[] | null> {
    const first = await ask(at, name, "/");
    const next = pathIn(first?.to ?? "", name);
    const { page = "" } = (next === "" ? first : await ask(at, name, next)) ?? {};
    const links = [...page.matchAll(/\b(?:href|src)\s*=\s*["']([^"'<>\s]+)["']/gi)].map(([, link]) => pathIn(link, name)).filter((link) => link !== "");
    const [files, pages] = [true, false].map((isFile) => [...new Set([next, ...links])].filter((link) => link !== "" && /\.\w{2,5}$/.test(link) === isFile));
    return first === null ? null : ["/", NOWHERE, ...pages.slice(0, MOST_LINKS / 2), ...files.slice(0, MOST_LINKS / 2)];
}

/** What of a website's answers is the same each time. */
export type Known = Map<string, Partial<Answer>>;

const TOLD_BY = ["status", "type", "to", "holds"] as const;

/**
 * What a web server says by itself where it does not get to a website. nginx goes on with that for ten seconds, where it knows two ways there and the website has broken off once. That is not how the
 * website answers, so it is waited out, for as many seconds as this in all: a website may be closed for a while and say so.
 */
const [IS_OUT, SETTLES_WITHIN] = [new Set([502, 503, 504]), 12];

/** What a website answers, as far as it says so twice. Empty where there is nothing to go by. */
export async function known(at: At, name: string, pages: string[], wait: (ms: number) => Promise<void>): Promise<Known> {
    const all: Known = new Map();
    let left = SETTLES_WITHIN;
    for (const page of pages) {
        const askTwice = async () => [await ask(at, name, page), await ask(at, name, page)] as const;
        let [one, other] = await askTwice();
        for (; left > 0 && [one, other].some((answer) => IS_OUT.has(answer?.status ?? 0)); left--) {
            await wait(1_000);
            [one, other] = await askTwice();
        }
        if (one !== null && other !== null && one.status === other.status) {
            all.set(page, Object.fromEntries(TOLD_BY.filter((what) => one[what] === other[what]).map((what) => [what, one[what]])));
        }
    }
    return all;
}

/** A website that is busy may miss a question now and then. What is still another after so many times, with a moment in between, is so. */
const [TIMES, A_MOMENT_MS] = [3, 700];

/** What a website answers otherwise than it did, in words. "" where it answers as before. Where there is a sign, only what comes from whoever gives that counts. */
export async function whatChanged(at: At, name: string, before: Known, wait: (ms: number) => Promise<void>, sign?: Sign): Promise<string> {
    const isOutside = at === "outside";
    if (sign !== undefined && isOutside) {
        // Who stands in front of the machine there has connections of their own to it. So nobody can see who answers.
        await wait(UNSEEN_MS);
    }
    const connection = sign === undefined || isOutside ? { ask: (page: string) => ask(at, name, page), close: () => undefined } : byOneConnection(at, name, sign, wait);
    try {
        return await whatDiffers(connection.ask, before, wait);
    } finally {
        connection.close();
    }
}

async function whatDiffers(asks: (page: string) => Promise<Answer | null | "others">, before: Known, wait: (ms: number) => Promise<void>): Promise<string> {
    for (const [page, was] of before) {
        let now: Answer | null = null;
        let differs: (typeof TOLD_BY)[number] | undefined;
        for (let nth = 0; nth < TIMES; nth++) {
            const heard = await asks(page);
            if (heard === "others") {
                return `${page} is still answered past it now and then`;
            }
            now = heard;
            const answer = now;
            differs = answer === null ? "status" : TOLD_BY.find((what) => what in was && was[what] !== answer[what]);
            if (differs === undefined) {
                break;
            }
            await wait(A_MOMENT_MS);
        }
        if (differs !== undefined) {
            const said = (answer: Partial<Answer> | null): string => (answer === null ? "nothing at all" : differs === "status" ? String(answer.status) : differs === "to" ? `with the way to ${answer.to || "nowhere"}` : differs === "type" ? `with ${answer.type || "no kind of content"}` : "with another content");
            return `${page} answered ${differs === "holds" ? "the same each time" : said(was)} before, and now ${said(now)}`;
        }
    }
    return "";
}
