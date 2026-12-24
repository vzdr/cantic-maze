// For which addresses a website's own proxy is asked.
//
// A Next.js website says in its proxy file for which addresses Next.js is to ask that file (config.matcher).
// The plugin has to be asked for all of them. So where it is put in front of a proxy that a website already
// has, that one must go on being asked for the same addresses as before, and for no other: it may be
// what keeps people out who have not signed in. What the website says is read here the way Next.js reads it.

import { saidAtFirst } from "./answers.js";

/** One thing a request has to have, or must not have, for a matcher to count. */
interface Condition {
    type?: string;
    key?: string;
    value?: string;
}

interface Matcher {
    source: string;
    has?: Condition[];
    missing?: Condition[];
    /** Whether the language in front of an address is left out of it, where the website has several. */
    locale?: false;
}

const ESCAPED = /[.+*?=^!:${}()[\]|/\\]/g;
/** What a name in an address stands for, where nothing else is said: anything up to the next part of the address. */
const ANY_PART = "[^\\/#\\?]+?";

/** The end of a piece in brackets that begins at a place: brackets in brackets, and escaped ones, are part of it. */
function endOfGroup(source: string, from: number): number {
    let depth = 0;
    for (let at = from; at < source.length; at++) {
        if (source[at] === "\\") {
            at++;
        } else if (source[at] === "(") {
            depth++;
        } else if (source[at] === ")" && --depth === 0) {
            return at;
        }
    }
    throw new Error(`"${source}" has a bracket that does not end`);
}

/**
 * What Next.js puts before a page's address, and at its end, to hand out what is in the page and not the page itself. It
 * asks a proxy about those as about the page: a proxy that keeps people out keeps them out there, too.
 */
const DATA = "(?:\\/_next\\/data\\/[^\\/]+)?";
const ENDINGS = "(?:\\.json|\\.rsc|\\.segments\\/.+\\.segment(?:\\.rsc)?)";

/** An address as a matcher writes it, as a pattern: "/shop/:path*", "/((?!api).*)", "/(de|en)/:page?". */
export function patternOf(source: string): RegExp {
    const unknown = () => new Error(`"${source}" is not written in a way that is known here`);
    if (!source.startsWith("/")) {
        throw unknown();
    }
    let pattern = "";
    /** A slash or a dot that stands before a name belongs to it: "/a/:b?" is there without the last slash, too. */
    let before = "";
    const settle = () => {
        pattern += before.replace(ESCAPED, "\\$&");
        before = "";
    };
    for (let at = 0; at < source.length; ) {
        const name = /^:(\w+)/.exec(source.slice(at));
        if (name === null && source[at] !== "(") {
            if (source[at] === "{" || source[at] === "}") {
                throw unknown();
            }
            settle();
            const isEscaped = source[at] === "\\";
            const letter = source[at + (isEscaped ? 1 : 0)] ?? "";
            if (!isEscaped && (letter === "/" || letter === ".")) {
                before = letter;
            } else {
                pattern += letter.replace(ESCAPED, "\\$&");
            }
            at += isEscaped ? 2 : 1;
            continue;
        }
        at += name?.[0].length ?? 0;
        let part = ANY_PART;
        if (source[at] === "(") {
            const end = endOfGroup(source, at);
            part = source.slice(at + 1, end);
            at = end + 1;
        }
        const often = /^[*+?]/.exec(source.slice(at))?.[0] ?? "";
        at += often.length;
        const lead = before.replace(ESCAPED, "\\$&");
        before = "";
        if (often === "*" || often === "+") {
            pattern += lead === "" ? `(?:(?:${part})${often})` : `(?:${lead}(?:(?:${part})(?:${lead}(?:${part}))*))${often === "*" ? "?" : ""}`;
        } else {
            pattern += `(?:${lead}(?:${part}))${often}`;
        }
    }
    settle();
    return new RegExp(source === "/" ? `^${DATA}\\/(?:\\/?index${ENDINGS}?)?$` : `^${DATA}${pattern}${ENDINGS}?[\\/#\\?]?$`);
}

/** What stands in an address in numbers, in letters. One that cannot be read stays as it is. */
function readable(written: string): string {
    try {
        return decodeURIComponent(written);
    } catch {
        return written;
    }
}

function cookieIn(headers: Headers, name: string): string | undefined {
    const pair = (headers.get("cookie") ?? "").split(/; */).find((one) => one.slice(0, Math.max(0, one.indexOf("="))).trim() === name);
    if (pair === undefined) {
        return undefined;
    }
    return readable(pair.slice(pair.indexOf("=") + 1).trim().replace(/^"(.*)"$/, "$1"));
}

/** Whether a request has what a condition asks for. Of a word that stands in the query several times each counts, as for Next.js. */
function meets({ type, key = "", value }: Condition, request: Request, isMissing: boolean): boolean {
    const passes = (one: string | null | undefined) => one !== null && one !== undefined && one !== "" && (value === undefined || value === "" || new RegExp(`^${value}$`).test(one));
    switch (type) {
        case "header":
            // What Next.js takes out before it shows a request to a proxy it has looked at itself by then.
            return passes(request.headers.get(key) ?? saidAtFirst(key.toLowerCase()));
        case "cookie":
            return passes(cookieIn(request.headers, key));
        case "query": {
            const all = new URL(request.url).searchParams.getAll(key);
            return all.length > 0 && (isMissing ? all.every(passes) : all.some(passes));
        }
        case "host":
            return passes((request.headers.get("host") ?? new URL(request.url).host).split(":")[0].toLowerCase());
        default:
            return false;
    }
}

/**
 * For which requests Next.js would ask a proxy file that says this of itself. Undefined where it says
 * nothing of it: then for every one. It throws where the file says it in a way that is not known here, so
 * that nobody takes a door for guarded that is not.
 */
export function whereOf(config: unknown): ((pathname: string, request: Request) => boolean) | undefined {
    const said = (config as { matcher?: unknown } | undefined)?.matcher;
    if (said === undefined) {
        return undefined;
    }
    const matchers = (Array.isArray(said) ? said : [said]).map((one: unknown) => (typeof one === "string" ? { source: one } : one) as Matcher);
    if (matchers.some((one) => typeof one?.source !== "string" || one.locale === false)) {
        throw new Error("the addresses are not written in a way that is known here");
    }
    const known = matchers.map(({ source, has = [], missing = [] }) => ({ pattern: patternOf(source), has, missing }));
    return (pathname, request) => {
        // Next.js says the address without what stands before it on every page: the folder the website lies in, and the language.
        const asked = (request as { nextUrl?: { pathname?: string } }).nextUrl?.pathname ?? pathname;
        // It goes by the address as it was sent and as it reads: "/%61ccount" is "/account" written so that nobody notices.
        const addresses = [asked, readable(asked)];
        return known.some(({ pattern, has, missing }) => addresses.some((one) => pattern.test(one)) && has.every((one) => meets(one, request, false)) && !missing.some((one) => meets(one, request, true)));
    };
}
