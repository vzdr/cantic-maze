// Which of the website's answers are worth seeing.
//
// Some platforms do not show the plugin how the website answered. There it sees an answer only if the
// request goes on through the plugin itself. The website does its work once, as ever, but the request
// comes by its proxy twice, and some hosts are paid by the request. So that is done for what may be news,
// and for nothing else: not for what many ask for and are given, not for what somebody was given a
// moment ago, and of a long walk that is given everything only now and then.
//
// What is common is known apart for programs and for browsers, and for those who show a sign-in and
// those who show none: that a shop's staff is given a list of customers in their browser says nothing of
// a program that asks for the same as a customer.

import { isApi, shapeOf } from "./hunt.js";
import { createCommon, createLately, remember } from "./small.js";

/** One request, as far as it matters here. */
export interface Passing {
    pathname: string;
    isProgram: boolean;
    /** Whether it carries nothing that could be a sign-in. */
    bare: boolean;
    /** Whether it is somebody signing in. */
    signsIn: boolean;
    /** After how many different records at this address its answer is seen in any case (Asked in weigh.ts). */
    mostGiven?: number;
    /** Whether the first of its records are each seen: what a tool is told with one person's login is compared with what it is told with the next one's (hands.ts). */
    isCompared?: boolean;
    /** The name its records are counted by, where that is not its visitor's: that of the sign-in it shows. */
    walker?: string;
    /** The name its visitor is counted by, that of everybody like it at its address, and its network. shared is whether the first is several people's. */
    visitor: string;
    crowd: string;
    network: string;
    shared: boolean;
}

export interface Worth {
    /** Whether a request is to go on through the plugin, so that its answer is seen. Each is asked about once. */
    seeing(one: Passing): boolean;
    /** Notes how the website answered one that did. */
    seen(one: Passing, status: number): void;
    /** How many different records its visitor asked for at this address lately, whether the answers were seen or not. */
    walked(one: Passing): number;
    /** Whether anybody was given something at an address lately, or at so many beside it that it is one of them. */
    isThere(shape: string): boolean;
    /** Forgets what was counted of visitors. What the website has stays known. */
    forget(): void;
}

/**
 * What a person's browser does within ten minutes before its answers are looked at: so many tries to sign in, different
 * records at one address, addresses under the API that hardly anybody signed in asks for, and such as nobody was given
 * anything at yet.
 */
const CURIOUS = { signIns: 10, records: 10, rare: 8, unknown: 4 };
const WINDOW_MS = 10 * 60_000;
/** A program may read so many records at one address, where others are given theirs, before anybody looks. */
const A_FEW_RECORDS = 3;
/** So many of a tool's are compared. It goes on to read thousands at times, and each that is seen costs the website a second request. */
const A_FEW_COMPARED = 30;
/** What visitors from this many networks asked for is what the website is used for. */
const USUAL_VISITORS = 3;
/** What was given to somebody is taken to be there for a day, and so is what lies beside so many others that are. */
const THERE_FOR_MS = 24 * 60 * 60_000;
const SIBLINGS = 5;
/** Somebody who was given all they asked for at an address so many times in a row is looked at there one time in eight. */
const GIVEN_ENOUGH = 5;
const LOOKED_AT = 8;
/** How long that stands. */
const GIVEN_FOR_MS = 60 * 60_000;

const nameOfWalker = (one: Passing) => (one.shared ? one.crowd : (one.walker ?? one.visitor));

const KINDS = ["program", "program+", "browser", "browser+"] as const;
const kindOf = (one: Passing) => KINDS[(one.isProgram ? 0 : 2) + (one.bare ? 0 : 1)];

/** The place an address has beside others, below the part that all of them share. "" for one that stands at the top: those are names, and each has to be known by itself. */
function rowOf(shape: string): string {
    const below = shape.replace(/^(?:\/(?:api|rest))?(?:\/v\d{1,2})?\//, "");
    return below.includes("/") ? shape.slice(0, shape.lastIndexOf("/")) : "";
}

/**
 * unproven is whether a program has not yet been given what it asked for many times in a row (weigh.ts), and
 * roams whether it has asked for several different pages.
 */
export function createWorth(now: () => number, unproven: (visitor: string) => boolean, roams: (visitor: string, pathname: string) => boolean): Worth {
    const there = new Map<string, number>();
    const rows = createCommon(now, { visitors: SIBLINGS, withinMs: THERE_FOR_MS, forMs: THERE_FOR_MS });
    const usual = createCommon(now, { visitors: USUAL_VISITORS, withinMs: THERE_FOR_MS, forMs: THERE_FOR_MS });
    const walks = createLately(now, WINDOW_MS);
    /** How often in a row somebody was given something at an address. */
    const given = new Map<string, { times: number; until: number }>();
    let looks = 0;

    const isGiven = (kind: string, shape: string) => (there.get(`${kind} ${shape}`) ?? 0) > now() || (rowOf(shape) !== "" && rows.is(`${kind} ${rowOf(shape)}`));
    const oneInSome = () => looks++ % LOOKED_AT === 0;
    const timesGiven = (visitor: string, shape: string) => {
        const lately = given.get(`${visitor} ${shape}`);
        return lately !== undefined && now() < lately.until ? lately.times : 0;
    };

    function ofAProgram(one: Passing): boolean {
        const { shape, record } = shapeOf(one.pathname);
        const kind = kindOf(one);
        const name = one.shared ? one.crowd : one.visitor;
        // An address that many programs like it ask for and are given is an app's, and what one more of them is told there is no news.
        const isUsual = usual.note(`${kind} ${shape}`, one.network);
        const isKnown = isGiven(kind, shape);
        if (record !== "") {
            const walked = walks.add(`${nameOfWalker(one)} ${shape}`, record);
            const isCompared = one.isCompared === true && walked <= A_FEW_COMPARED;
            return isCompared || walked >= (one.mostGiven ?? Number.POSITIVE_INFINITY) || (!(isKnown && walked <= A_FEW_RECORDS) && (unproven(name) || oneInSome()));
        }
        if (isKnown) {
            return !isUsual && unproven(name);
        }
        if (isApi(one.pathname)) {
            return true;
        }
        // Of pages there are many, and whoever reads them all has asked for each only once.
        return (!one.bare || roams(name, one.pathname)) && (unproven(name) || oneInSome());
    }

    function ofABrowser(one: Passing): boolean {
        if (!isApi(one.pathname)) {
            return false;
        }
        const { shape, record } = shapeOf(one.pathname);
        const kind = kindOf(one);
        if (record !== "") {
            return !one.shared && walks.add(`${one.visitor} ${shape}`, record) > CURIOUS.records && (timesGiven(one.visitor, shape) < GIVEN_ENOUGH || oneInSome());
        }
        // Where hardly anybody goes, all browsers at one address are taken together: a hunt may go by another name every time.
        if (!one.bare) {
            return !usual.note(`${kind} ${shape}`, one.network) && walks.add(`${one.crowd} signed in`, shape) > CURIOUS.rare && timesGiven(one.visitor, shape) === 0;
        }
        return !isGiven(kind, shape) && walks.add(one.crowd, shape) > CURIOUS.unknown;
    }

    return {
        seeing(one) {
            if (one.signsIn) {
                // Many people behind one address sign in many times.
                return one.isProgram || (!one.shared && walks.add(`${one.visitor} signs in`, String(looks++)) > CURIOUS.signIns);
            }
            return one.isProgram ? ofAProgram(one) : ofABrowser(one);
        },
        seen(one, status) {
            const { shape } = shapeOf(one.pathname);
            const kind = kindOf(one);
            if (status >= 400) {
                given.delete(`${one.visitor} ${shape}`);
                return;
            }
            remember(there, `${kind} ${shape}`, now() + THERE_FOR_MS);
            if (rowOf(shape) !== "") {
                rows.note(`${kind} ${rowOf(shape)}`, shape);
            }
            remember(given, `${one.visitor} ${shape}`, { times: timesGiven(one.visitor, shape) + 1, until: now() + GIVEN_FOR_MS });
        },
        walked: (one) => walks.count(`${nameOfWalker(one)} ${shapeOf(one.pathname).shape}`),
        isThere: (shape) => KINDS.some((kind) => isGiven(kind, shape)),
        forget() {
            walks.clear();
            given.clear();
        },
    };
}
