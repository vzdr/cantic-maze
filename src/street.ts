// Whose request it is where the plugin guards by itself, and its owner has not said what stands in front of the website.
//
// With the maze service that is tried out from outside (rule 11 in core.ts). By itself nobody does that, and anybody can write into a request that it came by
// a server on the way: then it would be nobody's, and nobody could be held for it. So this goes by how people come. A server in front writes down everything
// that it hands on, and a browser never says anything of the kind. Where people in their browsers come without it, nothing stands in front, and whoever
// connected is the visitor, whatever else they wrote. Some do come by a server of their company's: so it takes many times as many who do not.
//
// An owner who says so ends all of this: CANTIC_TRUST_PROXY=0 where there is nothing in front, and the number of servers where there are any.

import { isPublicAddress } from "./address.js";
import { cameThrough, type Visitor, visitorBehind, visitorConnected } from "./core.js";
import { isFromBrowser, visitorNetwork } from "./hunt.js";
import { remember, unquoted } from "./small.js";

/** People from so many networks have to have come plainly within a day, and so many times as many as by a server on the way. */
const ENOUGH = 3;
const TIMES_AS_MANY = 10;
const A_DAY_MS = 24 * 60 * 60_000;

/** Whether the owner said that nothing stands in front. */
export const isInTheStreet = (setting: boolean | number | string | undefined): boolean => setting === 0 || setting === false || (typeof setting === "string" && /^(?:0|false|no)$/i.test(unquoted(setting)));

export function createStreet(now: () => number = Date.now): (connected: string, headers: Headers) => Visitor {
    const [plainly, through] = [new Map<string, number>(), new Map<string, number>()];
    const lately = (kept: Map<string, number>) => [...kept.values()].filter((at) => now() - at < A_DAY_MS).length;
    return (connected, headers) => {
        const who = visitorConnected(connected, headers);
        if (!isPublicAddress(connected)) {
            return who;
        }
        const isHandedOn = cameThrough(headers);
        if (isFromBrowser(headers)) {
            remember(isHandedOn ? through : plainly, visitorNetwork(connected), now());
        }
        if (who.vouched || !isHandedOn) {
            return who;
        }
        const people = lately(plainly);
        return people >= ENOUGH && people >= TIMES_AS_MANY * lately(through) ? visitorBehind(connected, headers) : who;
    };
}
