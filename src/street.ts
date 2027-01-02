// Whose request it is where the plugin guards by itself, and its owner has not said what stands in front of the website.
//
// With the maze service that is tried out from outside (rule 11 in core.ts). By itself nobody does that, and anybody can write into a request that it came by
// a server on the way: then it would be nobody's, and nobody could be held for it. So this goes by how people come. A server in front writes down everything
// that it hands on, and a browser never says anything of the kind. Where people in their browsers come without it, nothing stands in front, and whoever
// connected is the visitor, whatever else they wrote. Some do come by a server of their company's: so it takes many times as many who do not.
//
// An owner who says so ends all of this: CANTIC_TRUST_PROXY=0 where there is nothing in front, and the number of servers where there are any. That number may be too small
// (createCount), or may have been right until somebody put one more there: whoever hands on the requests of many people is such a server, whatever the owner said before (createCarriers).

import { isPublicAddress } from "./address.js";
import { cameThrough, hopsOf, type Visitor, visitorBehind, visitorConnected } from "./core.js";
import { carriesSignIn, isFromBrowser, visitorNetwork } from "./hunt.js";
import { remember, unquoted } from "./small.js";

/** People from so many networks have to have come plainly within a day, and so many times as many as by a server on the way. */
const ENOUGH = 3;
const TIMES_AS_MANY = 10;
const A_DAY_MS = 24 * 60 * 60_000;

/** So many different browsers are more than one person has, and so much of what a browser says of itself is kept of each. */
const MORE_THAN_ONES = 5;
const KEPT_OF_A_NAME = 200;

/**
 * Whose browsers each address hands on the requests of, within a day. Whoever does so for many people is a server in front of this website, or of a company's computers, and never one visitor: with whoever
 * is caught behind it everybody else there would be locked out. On the day on which a website gets another server in front nothing else says so yet, for until then everybody came without it. It goes by the
 * browsers and not by the addresses that were written down: who guesses passwords makes up another address for each try, and has one browser say all of them.
 */
function createCarriers(now: () => number) {
    const by = new Map<string, Map<string, number>>();
    return {
        /** A person's request came by this address, which handed it on, or which lies in the owner's own network. */
        brings(network: string, headers: Headers) {
            const browsers = by.get(network) ?? new Map<string, number>();
            const browser = `${headers.get("user-agent") ?? ""}\n${headers.get("accept-language") ?? ""}`.slice(0, KEPT_OF_A_NAME);
            // The one that was not seen for the longest time makes room.
            browsers.delete(browser);
            remember(browsers, browser, now(), MORE_THAN_ONES);
            by.delete(network);
            remember(by, network, browsers);
        },
        /** Whether it has done so for more than one person. */
        isManys: (network: string): boolean => [...(by.get(network)?.values() ?? [])].filter((at) => now() - at < A_DAY_MS).length >= MORE_THAN_ONES,
    };
}

/** Whether the owner said that nothing stands in front. */
export const isInTheStreet = (setting: boolean | number | string | undefined): boolean => setting === 0 || setting === false || (typeof setting === "string" && /^(?:0|false|no)$/i.test(unquoted(setting)));

/** isOpen is whether the owner said that nothing stands in front. Then whoever connected is the visitor from the first request on, unless they turn out to be a server that was put there later. */
export function createStreet(now: () => number = Date.now): (connected: string, headers: Headers, isOpen?: boolean) => Visitor {
    const [plainly, through] = [new Map<string, number>(), new Map<string, number>()];
    const carriers = createCarriers(now);
    const lately = (kept: Map<string, number>) => [...kept.values()].filter((at) => now() - at < A_DAY_MS).length;
    return (connected, headers, isOpen = false) => {
        const [direct, told, isOutside] = [visitorBehind(connected, headers), visitorConnected(connected, headers), isPublicAddress(connected)];
        const who = isOpen ? direct : told;
        const [network, isHandedOn, isBrowser] = [visitorNetwork(connected), cameThrough(headers), isFromBrowser(headers)];
        if (isOutside && isBrowser) {
            remember(isHandedOn ? through : plainly, network, now());
        }
        // Whom somebody vouches for, or who came plainly, is known. Behind an address of the owner's own network nobody is, whatever is written down there.
        if (isOutside ? told.vouched || !isHandedOn : connected === "") {
            return who;
        }
        if (isBrowser) {
            carriers.brings(network, headers);
        }
        if (carriers.isManys(network)) {
            return { ...who, vouched: false, isManys: true };
        }
        const people = lately(plainly);
        return isOutside && people >= ENOUGH && people >= TIMES_AS_MANY * lately(through) ? direct : who;
    };
}

/** So many networks say as much as more of them would. */
const MOST_COUNTED = 100;

/**
 * Whose request it is by how many servers its owner said stand in front. Some load balancers write down their own address behind the visitor's, as those of Google Cloud and Fly.io do, and
 * on a server of one's own the installer says 1, whatever else there may be before it. Where that is too few, everybody seems to be that one server, and whoever is caught would have all of them
 * locked out. But such a server does the same with every request. So whoever came by more servers than were counted is only believed to be who that makes them where others come as it was counted,
 * and not fewer of them. Anybody can write more into their own request, and nobody can write less: so it goes by the networks that people really came from, and never by what they wrote.
 */
export function createCount(now: () => number = Date.now): (servers: number, headers: Headers) => Visitor {
    const [asCounted, byMore] = [new Map<string, number>(), new Map<string, number>()];
    const carriers = createCarriers(now);
    const lately = (kept: Map<string, number>) => [...kept].filter(([, at]) => now() - at < A_DAY_MS).map(([network]) => network);
    return (servers, headers) => {
        const hops = hopsOf(headers.get("x-forwarded-for"));
        const reached = hops.at(-servers) ?? "";
        const who = visitorBehind(reached, headers);
        // By Cloudflare's own word it is the visitor's, however many there are.
        if (who.clientIp !== reached || reached === "") {
            return who;
        }
        const network = visitorNetwork(reached);
        if (!isPublicAddress(reached)) {
            // One more server, in the owner's own network. Nobody is known behind that one.
            if (isFromBrowser(headers)) {
                carriers.brings(network, headers);
            }
            return carriers.isManys(network) ? { ...who, vouched: false, isManys: true } : who;
        }
        // Caddy writes down the last of them alone, unless it is told of the others. But whoever hands a request on may say so in Via.
        const isByMore = hops.length > servers || (headers.get("via") ?? "").split(",").length > servers;
        // A web server that is told of those before it writes the visitor's own address down once more.
        const isThere = hops.slice(0, -servers).some((hop) => visitorNetwork(hop) === network);
        // What only looks whether the website is well comes past the servers in front, and Next.js writes down its address like a visitor's.
        if (isFromBrowser(headers) || carriesSignIn(headers)) {
            remember(isByMore && !isThere ? byMore : asCounted, network, now(), MOST_COUNTED);
        }
        if (!isByMore) {
            return who;
        }
        if (isFromBrowser(headers) && !isThere) {
            carriers.brings(network, headers);
        }
        if (carriers.isManys(network)) {
            return { ...who, vouched: false, isManys: true };
        }
        const more = new Set(lately(byMore));
        const others = lately(asCounted).filter((one) => !more.has(one)).length;
        return (isThere && more.size === 0) || (others >= ENOUGH && others >= more.size) ? who : { ...who, vouched: false };
    };
}
