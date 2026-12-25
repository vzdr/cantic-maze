// The part of Cantic Maze that lives inside a website.
//
// It does five things and nothing else:
//   1. answers a check that shows the plugin is installed on the site,
//   2. hands requests for maze addresses (addresses the site does not have) to the maze service,
//   3. plants ways into the maze where something crawling the site will find them,
//   4. recognises something that is hunting for a way in, by what it sends (hunt.ts) and by how
//      the website answers it (weigh.ts), and from then on shows it the website only as a
//      stranger sees it, whatever it sends (view.ts),
//   5. keeps what the website hands out by mistake, such as a list of its customers, from tools that are not
//      signed in, and tells its owner of it (given.ts).
//
// An ordinary visitor's request is read on the website's own machine and sent nowhere, and no
// ordinary visitor is ever given a cookie. If the maze service cannot be reached, every ordinary request
// passes through untouched: the plugin must never be the reason a site is down. What hunts is shut out
// all the same. There is only no maze then (withoutMaze).
//
// WHAT THIS FILE BELIEVES, AND WHAT LEAVES A WEBSITE
//
// The maze service sends a list of addresses. The plugin runs inside somebody else's website, so
// it does not take the service's word for that list. A mistake or a break-in on the service's
// side must not be able to make a website hand over, or answer for, an address it really has.
//
//   1. An address is the maze's only if
//        - it carries one of this website's own marks, which the plugin works out by itself
//          from the website's key (the service cannot choose them), or
//        - it is the name of a secrets file that no website serves on purpose (/.env, /.git/config), or
//        - this website itself, asked by the plugin, says it has nothing there. For somebody who is
//          not held, it is only asked about what was asked for plainly: read, with no query, and by
//          a program or by a person who goes there. Many an address is only there for what is sent
//          to it. And under its API it is not asked at all on such a one's account: what stands there
//          may do something every time, such as send the month's invoices. There its answer to
//          the visitor's own request says whether it has anything.
//      A whole area is the maze's only with the first of those.
//   2. Inside the hidden area, which no website has, the request is handed over as the intruder
//      sent it: that is the point of the maze. For any single address, only what a server's log
//      holds is handed over: the method, the address, the visitor's network address and browser
//      name, and what kind of answer was asked for (PLAIN_HEADERS). No body and no keys. The query
//      goes along only where the visitor is held or the website has nothing. One thing more: a
//      number the visitor made up itself to mark a request (an Idempotency-Key header that is a
//      plain UUID). It opens nothing, and the maze asks for one to tell what it is talking to.
//      And which part of a file is wanted, or whether only one that has changed is.
//   3. Cookies are never handed over. Neither is a sign-in a browser attaches by itself, nor the
//      query of the page a visitor came from.
//   4. What the owner lists is never handed over at all (never, sessionCookies).
//   5. An answer from the maze can set no cookie, send the visitor to no other website, and run
//      no script in the website's name. A page with a form in it is only ever shown at an address
//      that carries one of this website's marks, and that form can be sent nowhere but here.
//   6. Only addresses that carry a mark are ever planted in the website's robots.txt or pages.
//   7. A visitor is held only on a sign this plugin saw for itself, or one another copy of the
//      plugin on this same website saw and the service passed on, and only by an address the
//      platform or the owner vouches is the visitor's own, or that was tried out (rule 11).
//      Where nobody vouches, a request that shows a sure sign is still shown only what a stranger
//      gets; nobody is held. So it is with what comes from this machine or a private network, as long as it is not known who
//      stands in front: a server there may keep to itself who comes. Once it is known, what comes from inside is the website's own.
//      A program is held for the first sure sign: it does nothing it was not told to. A person's
//      browser is not. Somebody else may be behind what it asks for: a link in a message, a
//      picture in a review, a page on another website. Such a request is still shown only what a
//      stranger gets, or the maze, and three different ones within ten minutes are nobody's
//      mistake. What a page shows, or another website sent, is held apart from what the person
//      asks for: it can never cost them their own sign-in.
//      Anybody can write whatever a browser says of itself. So none of it lets a visitor off:
//      it says under which name something is held, and how much that takes. Whatever goes by a
//      browser's name without saying the rest is held as the program it is, never as whoever
//      uses that browser there. And what else comes from a held visitor's network address is
//      held with it only where it is a program too, and no service that calls the website. The one
//      who cannot be told apart is somebody with the very same browser at the very same address: so a
//      person's browser is held for an hour and no longer, and the one who hunted is known by its
//      mark for the rest of the day (rule 15). And a hunter may go by another browser's name with every
//      request. When all browsers at an address have to be taken together to see that, all of them are held,
//      lightly, but whoever was there before and was turned away nowhere.
//      Whoever is held only for what the website refused them may still sign in, and is let go
//      once that works. A held visitor's requests are told to the service as a server's log
//      would hold them, with the query: never a cookie, a sign-in or what a form carried.
//   8. The service can switch the hunt off and let a held visitor go. It cannot add a sign, and
//      it cannot name an address as worth stealing: both lists are the plugin's own (hunt.ts). Nor
//      does it say what a held visitor is answered at one of the website's own addresses: it is told
//      of the request, and nobody waits for it.
//   9. How the website answers is counted, and only its status: what the website said is read for nobody
//      but whom rules 14 and 17 name. For what has the shape of a person's browser it takes several
//      times as much as for a program, and of an ordinary visit no answer is counted at all: counting
//      begins with the first one that turns the visitor away. Where the platform does not show
//      the plugin the answer, a request whose answer may be news (worth.ts) is sent on to the website
//      itself, once, as it came and to no other place, and its answer is passed back as it is: what a program reads,
//      a sign-in, and what a browser reads once it does what people hardly ever do. Nothing else
//      that would change something is: an order must neither be cut off nor come in twice.
//  10. Where the owner or the service says "watch", everything is recognised and told as before,
//      and nothing more is done: nobody is held, and every request for one of the website's own
//      addresses goes to the website as it came.
//  11. Behind servers of the website's own, who a visitor is stands in what those write down, and
//      a sender can write the same. Which word is true is tried out: the service asks from an
//      address it knows to be its own, with a forged one written beside it, and the plugin says
//      where it found the service's (frontSeen). The service sends that back with the list. A
//      service that lied about it could have the wrong visitor held, and nothing more.
//  12. Search engines are left alone altogether, by the network addresses they publish (known.ts):
//      never counted, never held, and never shown the maze. And what browsers and crawlers ask for
//      by themselves on every website, an icon or a list of pages, is never the maze's.
//  13. A key that was taken from the maze is known again on the website's own addresses, whoever
//      sends it and from wherever. The service hands over only what such keys are told by, and
//      what a visitor sends is compared here: no key of anybody's is sent anywhere. One that
//      several different visitors send is in the website's own pages, and says nothing.
//  14. A held visitor gets the very answer a stranger gets, from the website itself, and nothing of
//      what it sent gets there but what can be no more than it looks like: a page number, a word it
//      looks for, what one of the website's own links says. What would change something never does;
//      it is told no in the website's own words. Before an answer goes out it is looked through
//      (leaks.ts): what belongs to people, opens a door or shows the website's inside does not go
//      out, even where the website shows it to anyone. What was made for this one visitor is kept by
//      nothing between the two.
//  15. A visitor that is held for something it did is given a mark, a cookie like any other, and
//      is known by it when it comes back under another address or name. It is this plugin's own
//      (the maze can set none), nobody else is ever given one, and it stands for a day after what
//      it was given for. It comes with a page, or with the answer to a sign-in, and never with what
//      everybody gets who reads the same address: something on the way could keep that and hand it to
//      others. A program run by hand that looks just like one that hunted a short while ago is held
//      sooner than others, and for nothing it did not do itself.
//  16. What is sent with a request is looked at for the same tricks as an address, in fields that
//      nobody writes a sentence in, and never in a password (sent.ts). In a field whose name says nothing a
//      trick counts only where it is all that the field says. It is read in every way that a website
//      could read it (reading.ts), and to its end: what is long or slow the website is given piece by
//      piece, each once it was looked at, and no more of it once there is a trick. Everything else stays whole, and all
//      that is ever told of it is that there was a trick. Somebody else may be behind it, whoever sends it: a
//      website's own server passes on what its visitors type. So the first two cost no more than the
//      request they are in.
//  17. What the website gives somebody who is certainly not signed in is looked at before it goes out,
//      where it is data: people's details, their business, and keys (given.ts, lootIn in leaks.ts). A tool that somebody
//      runs by hand does not get them, but for those of the website's own, which are learnt in the first
//      day. Nobody does where the owner shut the address, where for a day everybody who came was signed in, or
//      where something hunted within a day and nobody in a browser was ever given anything. Everybody else does, and somebody
//      who names whose the one record is that they ask for always does: only the owner can know whether it is meant. The service is
//      told which address it was, and nothing of what was in it. It can have an address shut, or left open,
//      and no more: what is people's details this plugin sees for itself. Whoever is signed in is given
//      what the website gives them, and of a person's records a tool that uses that person's kind of
//      sign-in is given a few, and not one after another (mostGivenTo). Anybody can write a sign-in down. So where
//      an address asks for none, one that a tool shows counts only if the website goes by it elsewhere, or if
//      the tool is a server of the website's own that asks on behalf of many. Whoever shows one is never held for this.

import { isPublicAddress } from "./address.js";
import { A_MONTH_MS, createGiven, type Handed, type Loot } from "./given.js";
import {
    carriesSignIn,
    doorNamed,
    type Found,
    guessMark,
    huntInOrdinarySteps,
    inShort,
    inTheThingsName,
    isAListOfPeople,
    isAnothersDoing,
    isApi,
    isAskedForByItself,
    isCallback,
    isCloudflare,
    isFromBrowser,
    isFromElsewhere,
    isLure,
    isNamedByItself,
    isNavigation,
    isNobodys,
    isOldBrowsers,
    isOneOfMany,
    isOpenedLink,
    isPartOfAPage,
    isPlainlyNamed,
    isSignedInBy,
    isShownToAll,
    isSignIn,
    isSure,
    isTool,
    keyMark,
    keysIn,
    looksOfTool,
    markOf,
    mayBeSignIn,
    moreThanWords,
    pathWithoutSecrets,
    queryOf,
    shapeOf,
    shelfOf,
    showsBy,
    showsKeyIn,
    type Sign,
    signInMark,
    strangersSearch,
    signsOf,
    toolMark,
    visitorNetwork,
    wasToldOf,
    withoutSecrets,
} from "./hunt.js";
import { isInertPage } from "./inert.js";
import { INNER_HEADER, innerTokenAt, isInnerToken } from "./inner.js";
import { CHECK_PREFIX } from "./keys.js";
import { type Known, knownFrom } from "./known.js";
import { isPage, type Look, lookedAt, lootIn, mayHoldLoot, namesThemselves, tellsOfSeveral } from "./leaks.js";
import { leftBehind } from "./page.js";
import { isNoText } from "./reading.js";
import { type Rules, rules, type Steps, takeRules, TOO_SLOW } from "./rules.js";
import { createLookAtSent, huntInOrdinarySentSteps, LOOKED_AT, type LookAtSent, triedIn } from "./sent.js";
import { beginningOf, cookiesIn, createCommon, createLately, IN_PART, joined, opened, piecesOf, readBody, readUpTo, remember, saidOnce, sentWithinMs, sha256Hex, unquoted, withoutKey } from "./small.js";
import { type Asking, busy, createView, dropped, isBetween, isFixed, isTheWebsites, madeAnew, originOf, type Website } from "./view.js";
import { createScales, ROAMING, ROAMING_IN_A_BROWSER } from "./weigh.js";
import { createWorth, type Passing } from "./worth.js";

export const VERSION = "0.11.0";
export const DEFAULT_ENDPOINT = "https://maze.cantic.ai";
/** The maze service's address as it was set, or ours. */
export const endpointFrom = (set: string | undefined): string => (unquoted(set) || DEFAULT_ENDPOINT).replace(/(?<!\/)\/+$/, "");

/**
 * Marks the test intruder an owner sends at their own site. Its value is one only this
 * installation and the maze service can produce, so nobody else can ask for a demonstration.
 */
export const TEST_HEADER = "x-decoy-test";
/**
 * Marks the maze service's own questions: before it places anything, it asks the website which
 * addresses it really has. Its value is one only this installation and the service can produce.
 */
export const ASK_HEADER = "x-decoy-ask";
/**
 * On the service's own question for the plugin's check: which addresses it asks from, and the
 * one it forged. On the plugin's answer: where it found the service's own (rule 11).
 */
export const FRONT_HEADER = "x-decoy-front";
/**
 * Asks whether an address reaches the plugin at all, and says so in the answer. A website's own proxy may keep
 * some of its addresses from the plugin: whoever is caught can still use those.
 */
export const DOOR_HEADER = "x-decoy-door";
/** Names such addresses to the service, as far as the plugin has heard of them (answers.ts). */
export const UNSEEN_HEADER = "x-decoy-unseen";
const MOST_UNSEEN = 20;
/** Says to the service that a setting of the website's own has it only watch, or leave its addresses alone: its owner's page would say something else. */
export const SET_HEADER = "x-decoy-set";
/** On the same answer: that X-Accel-Expires was put there as well. */
const ACCEL_HEADER = "x-decoy-accel";
/** The most servers looked past in front of a website. */
const MOST_IN_FRONT = 5;
const DEFAULT_TIMEOUT_MS = 1500;
/** The lists that are fetched behind everybody's back may take longer. One that never comes is given up on. */
const LIST_TIMEOUT_MS = 6000;
const GIVEN_UP_MS = 30_000;
/**
 * How old the list may be when a program comes that was not here before while somebody is held, and when any other
 * program comes: another copy of the plugin may have caught it a moment ago. For everybody else it is as good as it says.
 */
const RECENT_MS = 10_000;
const RECENT_ENOUGH_MS = 30_000;
const RETRY_AFTER_FAILURE_MS = 30_000;
/** After the first failures it is asked again sooner: right after a website's start the service may not have seen it yet. All of these together are as long as the rest that comes then. */
const RETRY_AT_FIRST_MS = [2_000, 4_000, 8_000, 16_000];
// The service answers "building" while it prepares a site's first maze; that is ready soon.
const RETRY_WHILE_BUILDING_MS = 2_000;
/** The most of a request's body that is handed to the maze. */
export const BODY_LIMIT = 64 * 1024;
/** The most that is read of anything the maze service answers. What it hands out is a quarter of that at the most. */
const MOST_ANSWERED = 4 * 1024 * 1024;
const HEADER_LIMIT = 64;
const HEADER_VALUE_LIMIT = 8 * 1024;
/** How long the website's own answer about an address is remembered. That there is nothing may be over in a moment: while a new version of it goes up, say. */
const ASKED_FOR_MS = 10 * 60_000;
const NOTHING_FOR_MS = 60_000;
/** How long the website is left alone after it could not be asked. */
const CANNOT_ASK_FOR_MS = 60_000;
/** The same after one request that was sent on through the plugin did not get there. */
const LOST_ONCE_MS = 5_000;
/** So many little pieces of what is sent are looked at each by itself, and one more every so often. After that so much is looked at together. */
const [EACH_BY_ITSELF, ONE_MORE_MS, A_BATCH] = [64, 20, 4 * 1024];
/** How long little pieces are kept back at most from a website that reads them already. */
export const KEPT_BACK_MS = 20;
/** So much of what was pressed is opened: a little of it can become very much. */
const MOST_OPENED = 512 * 1024;
/** So much of what is sent is looked at where the website is given all of it at once. Next.js gives no more than that. */
const MOST_GIVEN = 10 * 1024 * 1024;
/**
 * How many addresses the website is asked about in one minute on account of its visitors. Past
 * that they are taken to be the website's: guessing names must not double its load.
 */
const ASKS_A_MINUTE = 60;
/** On account of browsers it may be more: every visitor there is counts on it, and it is only ever asked what nobody knows yet. */
const ASKS_FOR_PEOPLE_A_MINUTE = 120;
/** So many names can stand behind one that is held. Where there are more it stays held for as long as that lasts. */
const MOST_GROUNDS = 200;

/** How long a visitor is held after the last sign it showed. */
export const HOLD_MS = 24 * 60 * 60_000;
/**
 * How long a person's browser is. Whoever works beside them with the same browser cannot be told from
 * them by anything but what they do. The one who hunted is known by its mark for the rest of the day.
 */
export const HOLD_PERSON_MS = 60 * 60_000;
/** So long before a list came at the most something was caught that is new on it. */
const LISTED_LATER_MS = 60_000;
/** How long everything else from the same network address is held with it. */
export const HOLD_NEARBY_MS = 30 * 60_000;
/**
 * How long a visitor is held on what its answers added up to, with no trick and no bait in it.
 * Shorter: a count is a judgement, and a wrong one mends itself the sooner.
 */
export const HOLD_COUNTED_MS = 60 * 60_000;
/** How often a visitor may still try to sign in while it is held only for what it was refused. */
const SIGN_INS_WHILE_COUNTED = 3;
/** What is sent takes a moment to look at where there is more of it than this. */
const A_LONG_LOOK = 16 * 1024;
/** Nobody waits for more turns than this, whatever the clock says: on some platforms it stands still. */
const MOST_TURNS = 200;
/** So often in an hour somebody who is only held for what the website refused them is let go by a sign-in that the website takes. After that they stay held. */
const COMES_BACK = { program: { most: 20, atOnceMs: 0 }, person: { most: 5, atOnceMs: 10_000 } };
/** The types of what a program reads, and no person. */
const IS_DATA = /\bjson\b|\bgraphql\b|protobuf|msgpack/i;
/** So many more things that are not there than things that it is given no front end asks for (isFrontEnd). */
const MORE_MISSED = 2;
/** So many different names that are not there a front end may come by in an hour. After that it is something that guesses, or somebody who uses it to. */
const NAMES_MISSED = 20;
/** The counts a sign-in that works makes up for. Guessing sign-ins is none of them. */
const MADE_UP_FOR = new Set<Sign>(["walked", "refused", "rejected", "census", "loot"]);
/** An address the way it is read: a browser sends every letter that is not plain in numbers. One that cannot be read stays as it is. */
function readably(address: string): string {
    try {
        return decodeURIComponent(address);
    } catch {
        return address;
    }
}

/** How long a program run by hand that looks like one that hunted is held sooner than others. */
const ALIKE_FOR_MS = 2 * 60 * 60_000;
/** How the name of a held visitor's mark begins. The rest is this website's own: no cookie of the website's is ever called the same. */
const MARK_NAMES = ["_vst", "_ref", "sess", "_uid", "visit", "_sid", "dev", "_cid", "app", "_vid"];
/** The longest key that is compared with the ones the maze gave away: theirs are no longer. */
const LONGEST_KEY = 128;
const MOST_TAKEN = 60;
/** Odd things count together when they are this close in time. */
const ODD_WINDOW_MS = 10 * 60_000;
/** How many different kinds of odd thing hold a visitor, and how many of one kind. */
const ODD_KINDS = 2;
const ODD_REPEATS = 3;
/** How many different things a person's browser asks for, each the maze's or showing a sign, before they are taken for its own doing. */
const STRIKES_ENOUGH = 3;
/**
 * A header this many different visitors sent within the window is the website's own plumbing,
 * a proxy in front of it say. For a day it is no sign.
 */
const PLUMBING_VISITORS = 3;
const PLUMBING_FOR_MS = 24 * 60 * 60_000;
/**
 * A network address this many different browser names come from within the window is not one
 * visitor but many behind one address, a proxy or a whole office. For a day nobody is held by it.
 */
const CROWD_FACES = 8;
/** How many browsers are remembered of one address, and for how long: whoever was there before is not taken for one that only just came. */
const MOST_FACES = 64;
/** An address under an API may have a customer's name in it. One that so many visitors ask for is a part of the website. */
const DOOR_VISITORS = 3;
/**
 * A program that is given something under so many different sign-ins within a day, each of which the website knows, asks on behalf of so many people. So it
 * does where nobody can tell whether it knows them, once there are more. It is known for that for a month after it last did: a shop may have a quiet week.
 */
const RELAYED = 3;
const RELAYED_FOR_ALL_WE_KNOW = 5;
/** A sign-in that the website answered so often is somebody's. And one that it answered so often before something hunted from the same address is not the hunter's. */
const ANSWERED_ENOUGH = 20;
const ANSWERED_BEFORE = 3;
/** How long the service is not told the same of an address again. */
const TOLD_OF_DOOR_MS = 60 * 60_000;
/** Files a website hands to anyone: that one is not there is no more than a broken page. */
const HANDED_TO_ANYONE = /^\/(?:_next\/static\/|static\/|assets\/|favicon)|\.(?:js|mjs|css|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|eot|mp4|webm|mp3|wasm)$/i;
/** The one place that no part of a website's own code answers at. Everywhere else an address may end like a file's and be none. */
const BUILT_FILES = /^\/_next\/static\/[A-Za-z0-9_/.%()@[\]-]+$/;
/** How often a held visitor is given its mark, for as long as it does not show it. */
const MARK_AGAIN_MS = 10 * 60_000;
/** The owner's own scanner says who it is with this, and the service knows whether that is so. */
const SCANNER_HEADER = "x-decoy-scanner";
/** So many people with one and the same mark within ten minutes did not each earn it. */
const MANY_WITH_ONE_MARK = 4;
/** A list of the service's is gone by for an hour at most, whatever it says. */
const LONGEST_TTL_S = 3600;

export interface MazeOptions {
    /** The key the maze service issued for this website. Keep it on the server. */
    siteKey: string;
    /** The website's number at the maze service, as the installer left it in its code. It is no secret: with it a website that is live gets its key by itself (keys.ts). */
    site?: string;
    /**
     * Set by the plugin itself for as long as a website is still to get its key (keys.ts): it guards with a key that it made up, and asks the maze service nothing. It is as
     * if that could not be reached: there is no maze, and what hunts is shut out all the same.
     */
    isAlone?: boolean;
    /** Address of the maze service. */
    endpoint?: string;
    /** How long to wait for the maze service before letting the request through. */
    timeoutMs?: number;
    /** Which kind of website this is ("next", "node", "cloudflare"), reported with the version. */
    kind?: string;
    fetch?: typeof fetch;
    now?: () => number;
    /** Where the plugin says, once, why it is not protecting the site. Defaults to console.warn. */
    warn?: (message: string) => void;
    /**
     * Set to true to write down everything the plugin sends to the maze service, word for word,
     * where warn writes. It is for whoever wants to see for themselves what leaves the website.
     */
    log?: boolean;
    /**
     * Set to false to go by the rules this version came with, whatever newer ones there are. And
     * rulesKey is for whoever runs a maze service of their own, and signs rules of their own.
     */
    freshRules?: boolean;
    rulesKey?: string;
    /**
     * Addresses of the website that are never handed to the maze service, whatever its list
     * says: the start of each, for example ["/api/", "/account"].
     */
    never?: string[];
    /**
     * Names of cookies. A request that carries one is never handed over. An owner who lists
     * the website's sign-in cookie here keeps signed-in visitors out of it altogether, and with
     * them an intruder who has signed in.
     */
    sessionCookies?: string[];
    /**
     * The network addresses of scanners that test this website at its owner's order, each written like
     * 203.0.113.7 or 203.0.113.0/24. They are shown the website as it is, with no maze and no hold. Those that
     * publish their addresses, as the scanners for payment cards do, are known already.
     */
    scanners?: string[];
    /**
     * Set to false to leave the website's own addresses alone: only requests for the maze's
     * addresses are handed over, as before version 0.3. Set to "watch" to recognise a hunt and
     * tell the service of it, and hold nobody (rule 10).
     */
    hunt?: boolean | "watch";
}

/** Whose request it is: a network address, and whether anything vouches that it is the visitor's own. */
export interface Visitor {
    clientIp: string;
    vouched: boolean;
}

/**
 * What tells a website its visitors apart, as it was tried out (rule 11): how many servers stand
 * in front of it and add to X-Forwarded-For, the one that writes X-Real-IP, or the connection
 * itself. Null when nothing was found, or nothing is needed.
 */
export type Front = number | "real" | "direct" | null;

export interface MazeContext extends Website {
    /** The visitor's address as the host platform reports it. */
    clientIp?: string;
    /**
     * Whether that address is the visitor's own by the platform's word or the owner's, and not
     * something the sender could have written or a proxy many visitors share. Left out, it is
     * taken to be. Nobody is ever held by an address that is not vouched for.
     */
    vouched?: boolean;
    /**
     * The address the connection itself came from, on platforms that show it. Whatever was tried
     * out about this website (rule 11) goes before all three.
     */
    connected?: string;
    /**
     * The request's body, when the adapter has already read it. Without it the body is read from
     * the request itself.
     */
    body?: Uint8Array;
    /**
     * Keeps a task alive after the response has been sent, on platforms that would otherwise stop
     * it. With it, watching adds no delay at all to the site's own answer.
     */
    waitUntil?: (task: Promise<unknown>) => void;
    /**
     * Asks the website itself for an address, past the plugin, and gives the status of its
     * answer, or null when it could not be asked. Without it, an address that carries no mark
     * and is not a secrets file is never handed over. search is what stands behind the address, from its "?" on.
     */
    own?: (pathname: string, search?: string) => Promise<number | null>;
    /**
     * The address as it was sent, from its first slash and with its query, on platforms that
     * keep it. Without it the address is read from the request, where "one folder up" has
     * already been worked out.
     */
    target?: string;
    /** The request's method, on platforms whose Request cannot carry every method. */
    method?: string;
    /**
     * Sends this very request on to the website itself, past the plugin, exactly as it came:
     * its cookies and its query, and of a sign-in what the form carried, unread. Gives the website's
     * answer, or null when the request did not reach the website. For platforms that do not show
     * the plugin how the website answered: there, what a program reads goes this way while its
     * answers are still worth counting (rule 9).
     */
    through?: () => Promise<Response | null>;
    /**
     * Set by platforms that do show the plugin how the website answered: they tell it after
     * each answer (answered, below), and nothing needs to be sent on or asked.
     */
    answers?: boolean;
    /**
     * Set where a proxy of the website's own runs for this request too. What goes through the plugin has been by
     * that one already, and what it gave along, such as a sign-in made new, is in the answer. It must not run a second time.
     */
    hasProxy?: boolean;
}

export interface Pack {
    version: string;
    /** "watch" reports what walks in but changes nothing; "active" answers it from the maze. */
    mode: "watch" | "active";
    ttlSeconds: number;
    /** Exact addresses that belong to the maze. */
    traps: string[];
    /** Everything under these addresses belongs to the maze too. */
    prefixes: string[];
    /** Headers the site puts on its own pages; the maze's answers carry them as well. */
    headers: Record<string, string>;
    advertise: { robots: string[]; links: string[]; comments: string[] };
    /** The newest plugin version there is. */
    latest?: string;
    /** Visitors that other copies of the plugin on this website are holding, by the plugin's own names for them. */
    held?: string[];
    /**
     * Whether the hunt is on. A service that knows of holding always says: one that says nothing
     * is an older one, and with it the plugin does what it did before version 0.3 and no more.
     */
    hunt?: boolean;
    /**
     * Whether this website only watches (rule 10). A service that knows of watching always
     * says, and only such a service is told that a request was only watched.
     */
    watch?: boolean;
    /** What the plugin found when the service last tried out what stands in front of the website (rule 11). */
    front?: string;
    /** Which of the names in held are held only for what the website refused them. */
    light?: string[];
    /** Whether the service knows what it means that a visitor was let go. Only then is it told. */
    lets?: boolean;
    /** Which list of search engines there is (rule 12): the plugin fetches one it does not have. */
    known?: string;
    /** What the maze's made-up keys are told by (rule 13): the beginning of a digest of each. */
    taken?: string[];
    /** The number of the newest rules there are (rules.ts): the plugin fetches them when its own are older. */
    rules?: number;
    /** When the owner last switched holding off, in seconds: whoever was held or marked before that is let go for good. */
    letGo?: number;
    /** The website's own address, as it was signed up. */
    site?: string;
    /** Whether something in front of the website took X-Accel-Expires out of an answer of the plugin's ("taken"), or let it through ("seen"). Left out while nobody has looked. */
    accel?: string;
    /**
     * What is known of the website's addresses that give something to whoever asks (rule 17): what the owner said of them, and
     * what all copies of the plugin saw. A service that knows nothing of this leaves it out, and is told nothing of it.
     */
    doors?: { open?: unknown; shut?: unknown; leaky?: unknown; fresh?: unknown; used?: unknown; guarded?: unknown; callers?: unknown; relays?: unknown; knows?: unknown; settled?: unknown };
}

export interface Maze {
    /**
     * Returns the response to send when the request belongs to the maze, or null when the site
     * should handle the request as usual.
     */
    handle(request: Request, context?: MazeContext): Promise<Response | null>;
    /** Whether this address is on the maze's list, as far as the plugin believes it. */
    matches(pathname: string): Promise<boolean>;
    /**
     * Whether this address lies in the hidden area, where the whole request is handed over.
     * Anywhere else the plugin never touches a request's body.
     */
    inside(pathname: string): Promise<boolean>;
    /**
     * The site's robots.txt with the current maze entrances added. With everything set, entrances
     * that would otherwise be planted in pages are listed where there are no others, for sites whose pages cannot be changed.
     */
    robots(original: string, options?: { everything?: boolean }): Promise<string>;
    /** Whether there is anything to add to robots.txt. */
    hasRobotsEntrances(): Promise<boolean>;
    /** Hidden markup to put in the site's pages, where crawlers find it and people do not. Nobody waits for the maze's list: without one there is none yet. With waits set it is waited for, as while a website is built. */
    tunnelsHtml(options?: { waits?: boolean }): Promise<string>;
    /** A value only this installation can produce, for telling its own inner requests apart. */
    innerToken(): Promise<string>;
    /** Whether a request is one that the plugin made to its own website. */
    isInner(headers: Headers): Promise<boolean>;
    /**
     * What goes out in the place of the website's answer to a request that was let through, on a platform that
     * has that answer in hand before it goes out: the maze's, at an address named like something worth stealing where
     * the website has turned out to have nothing. Null for all else. Where it is not, answered is told of the answer.
     */
    instead(request: Request, context: MazeContext, status: number): Promise<Response | null>;
    /**
     * Who has to be shown the website's answer to a request that was let through before it goes out (leaks.ts), on a
     * platform where the plugin can see it. Null for nearly every request: nothing of its answer is read.
     */
    lookAt(context: MazeContext): Look | null;
    /**
     * Who has to be shown the rest of what is sent with a request that was let through, piece by piece and before the website is
     * given it: where there is more of it than was waited for. Null for nearly every request.
     */
    follow(context: MazeContext): Follow | null;
    /**
     * Tells the plugin how the website itself answered a request it let through. Only the
     * status is taken, and only for a program's request (rule 9). cookies are the Set-Cookie
     * lines of that answer, read only for whether it signed somebody in. It never throws.
     */
    answered(request: Request, context: MazeContext, status: number, cookies?: string[], isChallenge?: boolean, type?: string): Promise<void>;
    /** Tells the plugin that the website answered something at an address without asking it. Only which part of the website that is in is kept. from stands for whoever asked. */
    passedBy(pathname: string, from: string): void;
}

/** Looks at the rest of what is sent with a request that the website was given already. */
export interface Follow {
    /** So many bytes of it were looked at before. */
    known: number;
    /**
     * Looks at the next piece. Where it gives true, the website is given no more of it. Null is said to somebody who sends very many
     * little pieces: what came is kept back then until there is more of it, or for a moment, and looked at together. isDue is when that is over.
     */
    look(piece: Uint8Array, isLast: boolean, isDue?: boolean): boolean | null;
}

/** What is known of what was sent with a request. */
interface Sent {
    look: LookAtSent;
    /** So many bytes of it were looked at. */
    known: number;
    /** Whether that is all that there is to look at. */
    isDone: boolean;
    found: Promise<Found[]>;
}

/** Why the plugin believes a single address: it carries a mark, it is a secrets file, or the website is asked. */
type Belief = "marked" | "secret" | "ask";

/**
 * An address under the website's API that is named like something worth stealing, asked for by somebody who is
 * not held: the maze's, if the website turns out to have nothing there. theMazes answers it in the
 * website's place, and noted is for where the website's own answer has gone out already.
 */
interface Offer {
    theMazes: () => Promise<Response | null>;
    noted: () => void;
}

/** Who is to be shown the answer to a request before it goes out. isSample is where nothing speaks against the address: one of its answers is looked at now and then. */
interface Due {
    look: Look;
    isSample: boolean;
}

interface LoadedPack extends Pack {
    addresses: Map<string, Belief>;
    freshUntil: number;
    heldElsewhere: Set<string>;
    /** Whether the service knows of holding: only then is it told who a request is from and what it showed. */
    knowsHolding: boolean;
    /** Whether the service knows of watching, and whether it says this website only watches. */
    knowsWatching: boolean;
    watch: boolean;
    /**
     * What tells the website its visitors apart, once that was tried out. Whether it is known by now, by this or by the platform's or the owner's word, and
     * whether it turned out that nothing does: a server in front keeps it to itself.
     */
    tellsApart: Front;
    knowsFront: boolean;
    hidesVisitors: boolean;
    heldLightly: Set<string>;
    takenKeys: Set<string>;
    /** Whether this is no list of the service's, but what the plugin goes by until it has one. */
    isAlone?: boolean;
}

interface MazeReply {
    pass?: boolean;
    status?: number;
    headers?: [string, string][];
    bodyBase64?: string;
    /** The service lets this visitor go: it is the owner's own scanner. */
    free?: boolean;
}

/**
 * How a request came about, as far as it says: a program sent it, a person in a browser asked for
 * it, or a page made a person's browser ask. Anybody can write what a browser says, so this
 * decides under which name something is held and how much it takes, and never whether.
 */
type Kind = "program" | "person" | "sent";

/** The plugin's own names for whoever sent a request. */
interface Who {
    kind: Kind;
    /** What its requests are held under: made from its network address, its browser name and its kind. */
    visitor: string;
    /** What is held along with it, and what it is held under as well. */
    along: string[];
    under: string[];
    /** The network address: for what else there is a program. Empty where many people come from it. */
    address: string;
    /** The same, always: for counting. And the address itself, for what is only kept here. */
    network: string;
    place: string;
    /** All that has the shape of a browser at that network address, taken together. */
    crowd: string;
    /** Set where many people come from one address: this name may be several people's, and nobody is held under it. */
    shared: boolean;
    /** What this browser is remembered by at its address, whatever made it ask. "" for a program. */
    face: string;
    /** The name of the program itself, whoever it asks for. "" for a browser. */
    program: string;
    /** The name of the sign-in that a program shows: what somebody does with their own is held against that one. "" for one that shows none, and for a browser. */
    signedIn: string;
    /** That sign-in as given.ts knows it, and the name for all programs that go by the same one, wherever they ask from. */
    signIn: number | undefined;
    /** The sign-in that this very request shows, whoever sent it: many people may have the very same browser at one address, and each has a sign-in of their own. */
    shows: () => number | undefined;
    look: string;
}

/** A browser that was seen at an address: since when, when last, whether it said all that a browser says, and when the website last turned it away. */
interface Face {
    first: number;
    last: number;
    isSure: boolean;
    turnedAway: number;
}

interface Hold {
    until: number;
    /** When it last did what it is held for, and from when on it has been held without a break. */
    since: number;
    began: number;
    /** Held only for what the website refused: a sign-in that works ends it. */
    light: boolean;
    /**
     * Each name whose answers added up to that, and what to ask to learn whether they still do: what the website refused one visitor it may turn out to refuse to
     * everybody. Left out where it is held for something that cannot turn out to be nothing.
     */
    grounds?: Map<string, () => boolean>;
    /** Whether it is held for nothing but asking for what is not there. */
    isForMissing: boolean;
    /**
     * Whether it is held for nothing but names that are not there, such as "/blog/admin", or numbers of what a website shows to everybody, such as its articles. Whoever goes through
     * orders by their numbers, or whatever else that may be, is held for more.
     */
    isForNames: boolean;
    /** The sign-ins that were shown when it was held. */
    shown: Set<number>;
}

/** What somebody is held for where only the website's answers added up to it: of whom, and whether they still do. */
interface Ground {
    of: string;
    stands: () => boolean;
    isForMissing: boolean;
    isForNames: boolean;
    /** The sign-ins that were shown with what was refused. */
    shown: number[];
}

/** What came out about one request while it was looked at. */
interface Noted {
    who: Who | null;
    held: boolean;
}

/** What is told to the maze service about one request, beyond the request itself. */
interface Told {
    /** The whole request is handed over: it is inside the hidden area. */
    whole: boolean;
    /** The query is told too: the address is not the website's own, or the visitor is held. */
    query: boolean;
    who: Who | null;
    held: boolean;
    tripped: Sign[];
    lure: boolean;
    /** The website answers this one itself: the service is only told. */
    observe: boolean;
    /** The website only watches: whoever this is, it is not held on it. */
    watch?: boolean;
    /** This visitor was held lightly, has signed in, and was let go. */
    letIn?: boolean;
    /** Whether it is let go because the website turns everybody away there. */
    over?: boolean;
    /** What tripped stood in what was sent, and not in the address. */
    sent?: boolean;
}

const NAME = /^[0-9a-f]{16}$/;

// ---- The website's own marks (rule 1).

/** The maze's entrances change every week; each week's carry marks of their own. */
const ROTATION_SECONDS = 7 * 24 * 60 * 60;
/** How many of one week's entrances can carry a mark of their own. */
const ENTRANCE_MARKS = 16;
/** Last week's entrances stay armed, and clocks differ: marks are believed this far around now. */
const WEEKS_BACK = 2;
const WEEKS_AHEAD = 1;
/** The most that is taken from one list. */
const MOST_AREAS = 2;
const MOST_ADDRESSES = 500;
const MOST_PLANTED = 40;

const AREA = /^(?:\/[A-Za-z0-9._~-]+){1,6}\/$/;
const ADDRESS = /^(?!.*\/\/)\/[A-Za-z0-9._~\/-]{1,200}$/;
/** The ways to ask of whoever reads a website or fills in a form. File servers and calendars are asked in others too. */
const ASKS_LIKE_A_VISITOR = new Set(["GET", "HEAD", "POST"]);
/** Names of secrets files: nothing a website serves on purpose. */
const SECRET_FILE = /^\/(?:\.env(?:\.[A-Za-z0-9_-]+)?|\.git\/[A-Za-z0-9._\/-]+|\.aws\/credentials|\.ssh\/id_rsa|\.svn\/entries|\.hg\/requires|\.htpasswd|\.DS_Store|\.dockerenv)$/;
/** What a comment planted in a page may be made of. */
const COMMENT = /^[A-Za-z0-9 .,:;_\/~()'-]{1,200}$/;

/**
 * Cuts a mark out of a digest: the first piece of the given size that has a letter in it. With
 * a letter, a row of digits in a real address, an order number say, can never be a mark.
 */
export function markPiece(digest: string, size: number): string {
    for (let at = 0; at + size <= digest.length; at += size) {
        const piece = digest.slice(at, at + size);
        if (/[a-f]/.test(piece)) {
            return piece;
        }
    }
    return digest.slice(0, size);
}

/** The mark in the address of a website's hidden area. It never changes. */
export async function areaMark(siteKey: string): Promise<string> {
    return markPiece(await sha256Hex(`cantic-decoy-area:${siteKey}`), 8);
}

/** The mark in the address of one of a website's entrances for one week. */
export async function entranceMark(siteKey: string, week: number, number: number): Promise<string> {
    return markPiece(await sha256Hex(`cantic-decoy-entrance:${siteKey}:${week}:${number}`), 6);
}

/** The week a moment falls in, counted as the maze service counts it. */
export function weekOf(nowMs: number): number {
    return Math.floor(nowMs / 1000 / ROTATION_SECONDS);
}

interface Marks {
    area: string;
    entrances: string[];
}

async function marksAround(siteKey: string, week: number): Promise<Marks> {
    const entrances: Promise<string>[] = [];
    for (let at = week - WEEKS_BACK; at <= week + WEEKS_AHEAD; at++) {
        for (let number = 0; number < ENTRANCE_MARKS; number++) {
            entrances.push(entranceMark(siteKey, at, number));
        }
    }
    return { area: await areaMark(siteKey), entrances: await Promise.all(entrances) };
}

function carriesMark(address: string, marks: Marks): boolean {
    return address.includes(marks.area) || marks.entrances.some((mark) => address.includes(mark));
}

// ---- What is handed over (rules 2 and 3).

/** Request headers that are never handed over: the visitor's cookies, and the connection's own. */
const DROPPED_HEADERS = new Set(["cookie", "host", "content-length", "connection", "transfer-encoding", "keep-alive", "upgrade", "te", "trailer", "forwarded", "x-real-ip"]);
const DROPPED_HEADER_PREFIXES = ["x-forwarded-", "x-middleware-", "x-nextjs-", "x-vercel-", "cf-", "x-nf-", "proxy-"];
/**
 * The headers handed over with a request for a single address: what kind of answer it wants,
 * and the marks of the owner's own test, the owner's own scanner and the service's own questions.
 */
const PLAIN_HEADERS = new Set(["accept", "accept-language", "accept-encoding", "content-type", "sec-fetch-site", "sec-fetch-mode", "sec-fetch-dest", "x-requested-with", "rsc", "next-action", "x-decoy-test", "x-decoy-scanner", "x-decoy-ask"]);
/**
 * Headers handed over with a request for a single address only in one exact shape, so that
 * nothing else can ride in them. An idempotency key is a number its sender made up: the maze
 * asks a held visitor for one, and only something that read the question sends it. The others
 * ask for a part of a file, as somebody does who goes on with a download.
 */
const SHAPED_HEADERS = new Map([["idempotency-key", /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i], ...Object.entries(IN_PART)]);
/** Sign-ins a browser attaches to every request by itself. A stolen key is sent on purpose; these are not. */
const BROWSER_SIGN_IN = /^(?:basic|digest|ntlm|negotiate)\b/i;

// ---- What an answer from the maze may carry (rule 5).

const ANSWER_HEADERS = new Set([
    "content-type", "content-disposition", "content-language", "content-range", "accept-ranges", "etag", "last-modified",
    "cache-control", "expires", "pragma", "vary", "retry-after", "www-authenticate", "allow", "location",
    "x-powered-by", "x-frame-options", "x-content-type-options", "referrer-policy", "x-xss-protection", "x-dns-prefetch-control",
    "x-download-options", "x-permitted-cross-domain-policies", "cross-origin-resource-policy", "x-robots-tag",
    "mcp-protocol-version", "mcp-session-id", "x-next-cursor", "x-request-id", "x-total-count",
]);
const ANSWER_HEADER_PREFIXES = ["x-amz-", "x-ratelimit-", "ratelimit-"];
/** Kinds of answer a browser only ever shows or saves. Any other kind could carry script. */
const INERT = /^(?:application\/(?:json|octet-stream|gzip|x-gzip|zip|sql|pdf|x-ndjson|x-tar)|text\/(?:plain|csv))\s*(?:;|$)/i;
/**
 * A page from the maze is shown to a person's browser apart from the website: it runs no script and has
 * none of the website's standing, so no password is filled in by itself. A form can only be sent from
 * one that stands at an address of the maze's own, and only back to it. A program gets a page that can
 * do nothing anyway as any other (inert.ts).
 */
const APART = "sandbox; form-action 'none'";
const APART_WITH_FORMS = "sandbox allow-forms; form-action 'self'";

/**
 * The value a header of a maze answer goes out with, or null when it does not go out at all.
 * A visitor is only ever sent on to an address of this same website.
 */
export function answerHeader(name: string, value: string): string | null {
    const lower = name.toLowerCase();
    if (!ANSWER_HEADERS.has(lower) && !ANSWER_HEADER_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
        return null;
    }
    if (value.length > HEADER_VALUE_LIMIT) {
        return null;
    }
    // Only on to an address of this same website: one slash, and nothing a browser could read as another host.
    if (lower === "location" && (!/^\/[\x21-\x7e]*$/.test(value) || value.startsWith("//") || value.includes("\\"))) {
        return null;
    }
    return value;
}

/** Whether two things somebody asked for are one: the same, or what one field held while they were typing in it. */
function isSameThing(one: string, other: string): boolean {
    return one === other || (/^(?:fields )?[^\/=]+=/.test(one) && (one.startsWith(other) || other.startsWith(one)));
}

/** Whether a Cookie header carries one of the named cookies. Only names are looked at. */
export function carriesCookie(cookie: string | null, names: string[]): boolean {
    if (cookie === null || cookie === "" || names.length === 0) {
        return false;
    }
    return cookie.split(";").some((pair) => names.includes(pair.split("=")[0].trim()));
}

/** A plugin with no key: every request is the website's, as if there was no plugin. */
const doesNothing: Maze = {
    handle: async () => null,
    matches: async () => false,
    inside: async () => false,
    robots: async (original) => original,
    hasRobotsEntrances: async () => false,
    tunnelsHtml: async () => "",
    innerToken: async () => "",
    isInner: async () => false,
    instead: async () => null,
    lookAt: () => null,
    follow: () => null,
    answered: async () => undefined,
    passedBy: () => undefined,
};

export function createMaze(options: MazeOptions): Maze {
    const siteKey = unquoted(options.siteKey);
    if (siteKey === "") {
        // A setting that somebody forgot is no reason for a website not to start.
        withoutKey(options.warn)();
        return doesNothing;
    }
    const endpoint = endpointFrom(options.endpoint);
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const doFetch = options.fetch ?? fetch;
    const now = options.now ?? Date.now;
    const warn = options.warn ?? ((message: string) => console.warn(message));
    const client = `${VERSION} ${options.kind ?? "custom"}`;
    const never = (options.never ?? []).map((entry) => entry.trim()).filter((entry) => entry.startsWith("/") && entry.length > 1);
    const sessionCookies = (options.sessionCookies ?? []).map((name) => name.trim()).filter((name) => name !== "");
    /** Whether an address is one the owner listed. "One folder up" leads out of what was listed. */
    const isNever = (pathname: string) => {
        if (never.length === 0) {
            return false;
        }
        const asRead = readably(pathname);
        return !/(?:^|\/)\.\.(?:\/|$)/.test(asRead) && never.some((entry) => asRead.startsWith(readably(entry)));
    };

    let check: Promise<{ path: string; text: string }> | null = null;
    let inner: ReturnType<typeof innerTokenAt> | null = null;
    let test: Promise<string> | null = null;
    let asking: Promise<string> | null = null;
    let page: Promise<string> | null = null;
    let pack: LoadedPack | null = null;
    let loading: Promise<LoadedPack | null> | null = null;
    /** Whether nobody answered at the service when it was last asked. */
    let isSilent = false;
    let loadingSince = 0;
    /** What goes with the list and is fetched after it: nobody waits for that. */
    let learning: Promise<unknown> = Promise.resolve();
    let retryAt = 0;
    let askedAt = Number.NEGATIVE_INFINITY;
    /** Marks from before this are void (hasSpread), and by whom each was shown. */
    let voidBefore = Number.NEGATIVE_INFINITY;
    /** When the owner last let everybody go. What was held or marked before that no longer counts. */
    let letGoAt = Number.NEGATIVE_INFINITY;
    const shownBy = new Map<number, Map<string, { network: string; at: number }>>();
    /** When each held visitor was last given its mark, and the answers that may carry one: those that nobody else could get by asking for the same. */
    const markGiven = new Map<string, number>();
    const alone = new WeakSet<Response>();
    let warned = "";
    /** When the last list came. */
    let listedAt: number | null = null;
    /** How often in a row the list could not be had. */
    /** How often in a row the service gave no list, and since when. */
    let failures = 0;
    let failingSince = 0;
    let refused = false;
    let marks: { week: number; value: Promise<Marks> } | null = null;
    /** What the website itself said about an address: whether it has nothing there, and until when that is remembered. */
    const asked = new Map<string, { status: number; until: number }>();
    /** What happens once the website has said that it has nothing at an address that is named like something worth stealing (Offer). */
    const offers = new WeakMap<MazeContext, Offer>();
    /** Which visitor was told by the website that nothing is there: for that one it stays so. */
    const toldNothing = new Map<string, number>();
    let cannotAskUntil = 0;
    const huntSet = options.hunt ?? true;
    /** Whether the hunt is on for a list of the service's, and whether it only watches (rule 10). */
    const isHunting = (current: LoadedPack) => huntSet !== false && current.mode === "active" && current.hunt === true;
    const isWatching = (current: LoadedPack) => isHunting(current) && (huntSet === "watch" || current.watch);
    /** How long each visitor and each network address is held, by the plugin's own names for them. */
    const holds = new Map<string, Hold>();
    /** Since when each name that other copies hold is held, as far as this one knows: it was not on the list before. Of those that were on the first one it does not. */
    const heldElsewhereSince = new Map<string, number>();
    /** Until when a program that looks like this is held sooner: one like it was hunting here. */
    const alike = new Map<string, number>();
    let markName: Promise<string> | null = null;
    /** How often each visitor that is held lightly has tried to sign in, and since when. */
    const tries = new Map<string, { since: number; count: number; last: number }>();
    const comebacks = new Map<string, { since: number; count: number; last: number }>();
    /** Requests of theirs that the website is asked about, because it alone can say whether what they show is right. */
    const comingBack = new WeakSet<MazeContext>();
    /** The search engines (rule 12), and which list of them this is. */
    let known: Known | null = null;
    let knownVersion = "";
    /** The newest rules that were looked at and left alone, and until when they are. */
    let rulesRefused = { number: 0, until: 0 };
    /** Whether any visitor's browser has said where its request came from: on a website without https none does. */
    const marked = new Set<string>();
    /** The name that the website was asked by, and how: a website may be reached by several, and by some of them without https. */
    const askedAs = (headers: Headers): string => `${headers.get("host") ?? ""} ${headers.get("x-forwarded-proto") ?? ""}`.slice(0, 200);
    /** The odd things each visitor did lately: the kind, when, and what it was about. */
    const oddities = new Map<string, { sign: Sign; at: number; about: string }[]>();
    /** What each person's browser asked for lately that was the maze's or showed a sign: when, and what. */
    const strikes = new Map<string, { at: number; about: string }[]>();
    /** The headers that several different visitors sent lately: the website's own plumbing. */
    const plumbing = createCommon(now, { visitors: PLUMBING_VISITORS, withinMs: ODD_WINDOW_MS, forMs: PLUMBING_FOR_MS });
    const named = new Map<string, { program: string; person: string; sent: string; led: string; look: string }>();
    const places = new Map<string, { address: string; crowd: string }>();
    /** Who has signed in while everybody at their address was held, and until when that counts. */
    const freed = new Map<string, number>();
    /** The browsers seen at each network address, by the plugin's own names for them, and until when an address counts as many visitors. */
    const faces = new Map<string, Map<string, Face>>();
    const crowds = new Map<string, number>();
    let unseen = 0;
    let saidUnseen = false;
    let seenOne = false;
    /** The parts of the website that the plugin is not asked about, and how many of them the owner was told of. */
    const unguarded = new Set<string>();
    let unguardedTold = 0;
    const partsOfApi = createCommon(now, { visitors: DOOR_VISITORS, withinMs: HOLD_MS, forMs: HOLD_MS });
    /** How the website answers each program, and each browser, added up (rule 9). */
    const wasGiven = (address: string) => given.isSeenThere(doorNamed(address));
    const scales = createScales(now, "enough", wasGiven);
    const people = createScales(now, "people", wasGiven);
    /** What the website gives to whom (rule 17), and who is to be shown an answer before it goes out. */
    const given = createGiven(now);
    const looks = new WeakMap<MazeContext, Look>();
    /** Requests whose visitor was given what is theirs, because they named who they are. */
    const theirOwn = new WeakSet<MazeContext>();
    /** Requests that something else was said to than what the website said. */
    const keptFrom = new WeakSet<MazeContext>();
    /** What the service was told of each address lately. */
    const toldOfDoor = new Map<string, number>();
    /** Programs that were given something under several people's sign-ins: servers of the website's own, that ask on behalf of its visitors. */
    const relays = createCommon(now, { visitors: RELAYED, withinMs: HOLD_MS, forMs: A_MONTH_MS, isKept: true });
    const likelyRelays = createCommon(now, { visitors: RELAYED_FOR_ALL_WE_KNOW, withinMs: HOLD_MS, forMs: A_MONTH_MS, isKept: true });
    /** Whether a program is such a server for certain: the website goes by the sign-ins it shows. Anybody can show five that are made up, each of them twice. */
    const isRelay = (program: string) => relays.is(program) || given.handed?.relays.has(program) === true;
    /** The sign-ins each program showed lately: one that was guessed is not shown again. */
    const shownBefore = createLately(now, HOLD_MS);
    /** What was sent with a request, where it was looked at, and who has to be shown what is still to come of it. */
    const sentWith = new WeakMap<MazeContext, Sent>();
    const followed = new WeakMap<MazeContext, Follow>();
    /** Until when somebody has just signed in with a name and a password: with each program, with any at each network address, and in a browser there. */
    const signedInFrom = new Map<string, number>();
    /** Until when it counts that something worked at an address, whoever did it: "POST /api/orders". */
    const works = new Map<string, number>();
    const whatIsDone = (method: string, url: URL): string => `${method === "HEAD" ? "GET" : method} ${shapeOf(inShort(url)).shape}`;
    /** What each program was given here lately, and all of them at one network address, and how often there was nothing. */
    const balances = new Map<string, { given: number; missed: number }>();
    /** The names that were not there, and until when they count: not those on a shelf (given.ts) or among what a website shows to everybody, where a name is only looked up. */
    const namesMissed = new Map<string, Map<string, number>>();
    /** Requests of a front end's that go on though it is held (isFrontEnd). They are counted like all others. */
    const goingOn = new WeakSet<MazeContext>();
    /** Until when it counts that somebody at a network address was given one of the things in a folder. */
    const foundAt = new Map<string, number>();
    /** Until when a program counts as one that reads pages, until when as one that is given data, and until when what it hands on has to be words, with what it handed on last (isOnlyHandedOn). */
    const readers = new Map<string, number>();
    const givenData = new Map<string, number>();
    const handsOn = new Map<string, { until: number; sign: Sign }>();
    /** How often the website answered each sign-in that a program shows, and since when. count leaves out where it answers everybody: what is given there says nothing of a sign-in. */
    const answeredTo = new Map<string, { count: number; inAll: number; first: number }>();
    /** Until when no request is sent on through the plugin, and how many in a row did not reach the website before that. */
    let noThroughUntil = 0;
    let lost = 0;
    /** Which answers are worth seeing, on a platform that does not show them by itself. */
    const worth = createWorth(now, (visitor) => scales.unproven(visitor), (visitor, pathname) => scales.roams(visitor, pathname, ROAMING));
    /** What a held visitor is shown. */
    const view = createView({
        siteKey,
        kind: options.kind ?? "",
        now,
        warn,
        refusedAt: () => [...asked].find(([pathname, said]) => said.status >= 400 && said.status < 500 && isApi(pathname))?.[0],
        accel: () => (pack?.accel === "taken" ? true : pack?.accel === "seen" ? false : undefined),
        site: () => nameIn(pack?.site),
        alone,
    });

    function siteCheck() {
        check ??= sha256Hex(`cantic-decoy-check:${siteKey}`).then((text) => ({ path: CHECK_PREFIX + text.slice(0, 16), text }));
        return check;
    }

    function innerToken() {
        // A clock that was set back would have it kept for as long as that: nobody would take it any more.
        if (inner === null || now() >= inner.until || now() < inner.from) {
            inner = innerTokenAt(siteKey, now());
        }
        return inner.value;
    }

    function testToken() {
        test ??= sha256Hex(`cantic-decoy-test:${siteKey}`);
        return test;
    }

    function askToken() {
        asking ??= sha256Hex(`cantic-decoy-ask:${siteKey}`);
        return asking;
    }

    /** What decides how things are left behind in this website's pages (page.ts). */
    function pageDigest(): Promise<string> {
        page ??= sha256Hex(`cantic-decoy-page:${siteKey}`);
        return page;
    }

    /** This website's marks, as of this week. */
    function currentMarks(): Promise<Marks> {
        const week = weekOf(now());
        if (marks === null || marks.week !== week) {
            marks = { week, value: marksAround(siteKey, week) };
        }
        return marks.value;
    }

    /**
     * Whether the website itself has nothing at an address. It is asked once and its answer is
     * remembered for a while. When it cannot be asked, the address is taken to be the website's.
     */
    async function nothingThere(pathname: string, context: MazeContext, mayAsk: () => boolean = () => true): Promise<boolean> {
        const status = await outsidersStatus(pathname, context, mayAsk);
        return status !== null && isNothing(status);
    }

    /**
     * The status the website itself answers an outsider with at an address, or null when it is
     * not known. The website is asked once and its answer is remembered for a while.
     */
    async function outsidersStatus(pathname: string, context: MazeContext, mayAsk: () => boolean = () => true, search = ""): Promise<number | null> {
        // An address that could be read as another host is never asked about: the question would leave the website.
        if (!/^\/(?!\/)/.test(pathname) || pathname.includes("\\")) {
            return null;
        }
        const known = asked.get(pathname + search);
        if (known !== undefined && now() < known.until) {
            return known.status;
        }
        if (context.own === undefined || now() < cannotAskUntil || !mayAsk()) {
            return null;
        }
        let status: number | null = null;
        try {
            status = await context.own(pathname, search);
        } catch {
            status = null;
        }
        if (status === null) {
            cannotAskUntil = now() + CANNOT_ASK_FOR_MS;
            return null;
        }
        noteSaid(pathname + search, status);
        return status;
    }

    /** Remembers for a while what the website said to an outsider at an address. */
    function noteSaid(pathname: string, status: number) {
        if (asked.size >= 2 * MOST_ADDRESSES) {
            // Lists change over the weeks; what was said about addresses long gone is dropped.
            asked.clear();
        }
        asked.set(pathname, { status, until: now() + (isNothing(status) ? NOTHING_FOR_MS : ASKED_FOR_MS) });
    }

    /** What is known already of an address, without asking the website: whether it has anything there, or null. */
    function whatIsThere(pathname: string): "nothing" | "something" | null {
        const known = asked.get(pathname);
        if (known !== undefined && now() < known.until) {
            return isNothing(known.status) ? "nothing" : "something";
        }
        return worth.isThere(shapeOf(pathname).shape) ? "something" : null;
    }

    /** Sends the service something, and gives its whole answer: one that stops halfway is none. */
    async function call(path: string, init: RequestInit, withinMs = timeoutMs): Promise<Response | null> {
        if (options.isAlone === true) {
            return null;
        }
        if (options.log === true) {
            const along = Object.entries({ "x-decoy-client": client, ...(init.headers as Record<string, string> | undefined) }).map(([name, value]) => `, ${name}: ${value}`);
            warn(`Cantic Maze sends ${init.method ?? "GET"} ${endpoint}${path} (with your site key${along.join("")})${typeof init.body === "string" ? ` ${init.body}` : ""}`);
        }
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), withinMs);
        try {
            const response = await doFetch(endpoint + path, {
                ...init,
                signal: abort.signal,
                headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${siteKey}`, "X-Decoy-Client": client },
            });
            const said = await readUpTo(response, MOST_ANSWERED);
            if (said === null) {
                abort.abort();
                return null;
            }
            return new Response(hasNoBody(response.status) ? null : said, { status: response.status, headers: response.headers });
        } catch {
            return null;
        } finally {
            clearTimeout(timer);
        }
    }

    /** Says once, in the site's own log, why the plugin is letting everything through. */
    async function explain(response: Response | null) {
        let reason = "the maze service could not be reached";
        if (response !== null) {
            reason = `the maze service answered with status ${response.status}`;
            try {
                const answer = (await response.json()) as { error?: string };
                if (typeof answer.error === "string" && answer.error !== "") {
                    reason = answer.error;
                }
            } catch {
                // The status alone is the reason.
            }
        }
        sayAlone(reason);
    }

    function sayAlone(reason: string) {
        if (reason !== warned) {
            warned = reason;
            warn(pack === null ? `Cantic Maze is letting everything through: ${reason}` : `Cantic Maze goes on without news from the maze service: ${reason}. What hunts your website is shut out all the same.`);
        }
    }

    /** Says once of each part of the website that the plugin is not asked about it. */
    function tellUnguarded() {
        if (unguarded.size > unguardedTold) {
            unguardedTold = unguarded.size;
            warn(`Cantic Maze is not asked about these addresses of your website: ${[...unguarded].join(", ")}. Whoever is caught can still use them. Your own proxy or middleware answers them first, or its matcher leaves them out: put the plugin in front of it (mazeFirst).`);
        }
    }

    function passedBy(pathname: string, from: string) {
        const door = doorOf(pathname);
        if (door !== "" && unguarded.size < MOST_UNSEEN && !isNever(pathname) && (!isApi(pathname) || partsOfApi.note(door, from))) {
            unguarded.add(door);
        }
    }

    /** Notes that there was no list to be had, and says whether that goes on for so long that somebody has to hear of it: what is over in a moment is nothing to tell. */
    function goesOnFailing(): boolean {
        failingSince = failures === 0 ? now() : failingSince;
        retryAt = now() + (RETRY_AT_FIRST_MS[failures++] ?? RETRY_AFTER_FAILURE_MS);
        return now() - failingSince >= RETRY_AFTER_FAILURE_MS;
    }

    async function fetchPack(): Promise<LoadedPack | null> {
        askedAt = now();
        if (options.isAlone === true) {
            [isSilent, retryAt] = [true, Number.POSITIVE_INFINITY];
            return (pack ??= withoutMaze());
        }
        tellUnguarded();
        const said = { ...(unguarded.size > 0 ? { [UNSEEN_HEADER]: [...unguarded].join(",") } : {}), ...(huntSet === true ? {} : { [SET_HEADER]: huntSet === "watch" ? "watch" : "off" }) };
        const response = await call("/v1/pack", { method: "GET", headers: said });
        isSilent = response === null || response === undefined || response.status >= 500;
        if (response?.status !== 200) {
            // A key that the service does not know, or no more, is a website that has left it.
            pack ??= response?.status === 401 ? null : withoutMaze();
            if (response?.status === 202) {
                retryAt = now() + RETRY_WHILE_BUILDING_MS;
            } else if (goesOnFailing() || response?.status === 401) {
                // That the key is wrong is not over in a moment.
                await explain(response);
            }
            return pack;
        }
        try {
            const fresh = (await response.json()) as Pack;
            if (!Array.isArray(fresh.traps) || (fresh.mode !== "watch" && fresh.mode !== "active")) {
                throw new Error("unusable pack");
            }
            const letGo = typeof fresh.letGo === "number" ? Math.min(fresh.letGo * 1000, now()) : Number.NEGATIVE_INFINITY;
            if (letGo > letGoAt) {
                letGoAt = letGo;
                for (const [name, held] of holds) {
                    if (held.since <= letGo) {
                        holds.delete(name);
                    }
                }
                // Nor does what was counted: somebody who was held by mistake would only be held again for it.
                [scales, people, oddities, strikes, tries, alike].forEach((counted) => counted.clear());
                worth.forget();
            }
            // The list is the service's. What is believed of it is decided here (rule 1).
            const own = await currentMarks();
            const strings = (list: unknown): string[] => (Array.isArray(list) ? list.filter((entry): entry is string => typeof entry === "string") : []);
            const named: unknown[] = Array.isArray(fresh.prefixes) ? fresh.prefixes : [];
            const prefixes = named.filter((prefix): prefix is string => typeof prefix === "string" && AREA.test(prefix) && prefix.includes(own.area)).slice(0, MOST_AREAS);
            const addresses = new Map<string, Belief>();
            for (const address of fresh.traps as unknown[]) {
                if (addresses.size >= MOST_ADDRESSES) {
                    break;
                }
                if (typeof address !== "string" || !ADDRESS.test(address)) {
                    continue;
                }
                addresses.set(address, carriesMark(address, own) ? "marked" : SECRET_FILE.test(address) ? "secret" : "ask");
            }
            // Only an address with a mark is ever planted in the website (rule 6).
            const planted = (address: string) => ADDRESS.test(address) && carriesMark(address, own) && !isNever(address);
            const robots = strings(fresh.advertise?.robots);
            const links = strings(fresh.advertise?.links);
            const comments = strings(fresh.advertise?.comments);
            const advertise = {
                robots: robots.filter(planted).slice(0, MOST_PLANTED),
                links: links.filter(planted).slice(0, MOST_PLANTED),
                comments: comments.filter((text) => COMMENT.test(text) && planted(addressIn(text))).slice(0, MOST_PLANTED),
            };
            const leftOut =
                prefixes.length < named.length || advertise.robots.length < robots.length || advertise.links.length < links.length || advertise.comments.length < comments.length;
            if (leftOut && !refused) {
                refused = true;
                warn("Cantic Maze left out part of the maze service's list: an area or an address without this website's mark, or one you said never to plant.");
            }
            pack = {
                ...fresh,
                traps: [...addresses.keys()],
                prefixes,
                headers: fresh.headers && typeof fresh.headers === "object" ? fresh.headers : {},
                advertise,
                addresses,
                freshUntil: now() + Math.min(LONGEST_TTL_S, Math.max(10, fresh.ttlSeconds || 300)) * 1000,
                heldElsewhere: new Set(strings(fresh.held).filter((name) => NAME.test(name)).slice(0, MOST_ADDRESSES)),
                hunt: fresh.hunt === true,
                knowsHolding: typeof fresh.hunt === "boolean",
                watch: fresh.watch === true,
                knowsWatching: typeof fresh.watch === "boolean",
                tellsApart: frontFrom(fresh.front),
                knowsFront: fresh.front === "own" || frontFrom(fresh.front) !== null,
                hidesVisitors: fresh.front === "0",
                heldLightly: new Set(strings(fresh.light).slice(0, MOST_ADDRESSES)),
                takenKeys: new Set(strings(fresh.taken).filter((name) => NAME.test(name)).slice(0, MOST_TAKEN)),
                known: typeof fresh.known === "string" ? fresh.known : "",
                lets: fresh.lets === true,
            };
            for (const name of heldElsewhereSince.keys()) {
                if (!pack.heldElsewhere.has(name)) {
                    heldElsewhereSince.delete(name);
                }
            }
            for (const name of pack.heldElsewhere) {
                heldElsewhereSince.set(name, heldElsewhereSince.get(name) ?? (listedAt === null ? Number.NEGATIVE_INFINITY : listedAt - LISTED_LATER_MS));
            }
            listedAt = now();
            given.handed = handedFrom(fresh.doors);
            // Switching holding off lets everybody go, here as on the service's own list: nobody
            // is held again on an old sign when it is switched back on.
            if (pack.watch) {
                holds.clear();
            }
            warned = "";
            failures = 0;
            learning = Promise.all([learnKnown(pack.known ?? ""), learnRules(typeof fresh.rules === "number" ? fresh.rules : 0)]).catch(() => undefined);
        } catch {
            pack ??= withoutMaze();
            if (goesOnFailing()) {
                sayAlone("something answered in the maze service's place, or it is not well: that was no list. A company's own network may show a page of its own there");
            }
        }
        return pack;
    }

    /**
     * What the plugin goes by for as long as it has not heard from the maze service at all: there is no maze, and what
     * hunts is known and shut out all the same. Who the search engines are it does not know either, so nobody is held on a count but
     * what a person runs by hand.
     */
    function withoutMaze(): LoadedPack {
        const nothing = { traps: [], prefixes: [], headers: {}, advertise: { robots: [], links: [], comments: [] } };
        return { ...nothing, version: "", mode: "active", ttlSeconds: 0, hunt: true, watch: false, known: "not known", addresses: new Map(), freshUntil: 0, heldElsewhere: new Set(), knowsHolding: false, knowsWatching: false, tellsApart: null, knowsFront: false, hidesVisitors: false, heldLightly: new Set(), takenKeys: new Set(), isAlone: true };
    }

    /** Fetches the list of search engines, when there is one this copy of the plugin does not have yet (rule 12). */
    async function learnKnown(version: string) {
        if (version === "" || version === knownVersion) {
            return;
        }
        const response = await call(`/v1/known/${encodeURIComponent(version)}`, { method: "GET" }, LIST_TIMEOUT_MS);
        if (response?.status === 200) {
            const list = knownFrom(((await response.json()) as { ranges?: unknown }).ranges);
            if (list.size > 0) {
                known = list;
                knownVersion = version;
            }
        }
    }

    /** Fetches newer rules, when there are any, and goes by them if they stand up to it (rules.ts). */
    async function learnRules(number: number) {
        if (options.freshRules === false || number <= Math.max(rules().number, rulesRefused.until > now() ? rulesRefused.number : 0)) {
            return;
        }
        const response = await call(`/v1/rules/${number}`, { method: "GET" }, LIST_TIMEOUT_MS);
        if (response?.status !== 200) {
            return;
        }
        const { text, signature } = (await response.json()) as { text?: unknown; signature?: unknown };
        const against = typeof text === "string" && typeof signature === "string" ? await takeRules(text, signature, options.kind === "cloudflare" ? null : takesForAHunt, options.rulesKey) : "they are not in a form it knows";
        if (against !== null) {
            // Not asked for again: these rules will not get any better. Only this machine may.
            rulesRefused = { number, until: against.startsWith(TOO_SLOW) ? now() + HOLD_MS : Number.POSITIVE_INFINITY };
            warn(`Cantic Maze goes on by the rules it has. Newer ones, number ${number}, are not used: ${against}.`);
        }
    }

    /** Whether a request is a search engine's, by the address it came from. An address nobody vouches for proves nothing. */
    // One address alone is a range of one.
    const ownScanners = knownFrom((options.scanners ?? []).map((one) => one.trim()).map((one) => (one.includes("/") ? one : `${one}/${one.includes(":") ? 128 : 32}`)));
    const isSearchEngine = (ip: string, vouched: boolean) => vouched && (known?.includes(ip) === true || ownScanners.includes(ip));

    /** Whether nobody may be held on a count yet: there is a list of search engines, and it has not arrived. None of them goes by the name of a program that a person runs by hand. */
    const awaitsKnown = (current: LoadedPack, headers?: Headers) => (current.known ?? "") !== "" && known === null && !(headers !== undefined && isRunByHand(headers));

    /**
     * Whether a request is worth holding back until the maze's list has arrived, when there is
     * none yet: one of the maze's own addresses, by this website's mark or by the name of a
     * secrets file, or a request that shows a sure sign. No visitor's browser, and no program
     * that only uses the website, sends any of those; everything else goes straight through.
     */
    async function worthWaitingFor(pathname: string, method: string, target: string, headers: Headers): Promise<boolean> {
        if (SECRET_FILE.test(pathname) || headers.has(TEST_HEADER) || carriesMark(pathname, await currentMarks()) || (await markedAt(headers)) !== null) {
            return true;
        }
        // A tool that asks for data without a sign-in, too: what it is given has to be looked at (rule 17), and that takes the list.
        return (isRunByHand(headers) && !carriesSignIn(headers) && mayHoldLoot(pathname, isApi(pathname))) || signsOf({ method, target, headers }).some(isSure);
    }

    /**
     * Whether a request is the website's own plumbing: it comes from this machine or a private network, says nothing of the open internet, and as far
     * as is known no server in front keeps to itself who comes. Nobody is held for one, nothing is counted, and what it is given is nobody's
     * business. As long as it is not known who stands in front a sure trick in it is refused all the same, by what counts for somebody who is signed in.
     */
    function isOurOwn(request: Request, context: MazeContext): boolean {
        const { clientIp } = pack === null ? toldBy(context) : visitorOf(request, context, pack);
        // Past the server in front, which writes down everybody who comes by it, something on this machine asks the website itself.
        const from = clientIp === "" && pack?.knowsFront === true ? (context.connected ?? "") : clientIp;
        return from !== "" && !isPublicAddress(from) && pack?.hidesVisitors !== true && !isFromOutside(request.headers);
    }

    /** What shows a hunt in what was sent with a request (sent.ts), as far as that has come. It is looked at once, however often that is asked. */
    function signsSent(request: Request, pathname: string, context: MazeContext, method: string): Promise<Found[]> {
        const { headers } = request;
        const isEmpty = !headers.has("transfer-encoding") && (headers.get("content-length") ?? (method === "GET" || method === "HEAD" ? "0" : "")).trim() === "0";
        if (isEmpty || method === "OPTIONS") {
            return Promise.resolve([]);
        }
        const before = sentWith.get(context);
        if (before !== undefined) {
            return before.found;
        }
        const type = headers.get("content-type") ?? "";
        const isPassingOn = isCallback(method, pathname);
        const isOwn = isOurOwn(request, context);
        const from = { isBare: !carriesSignIn(headers) && !isPassingOn && !isOwn, isTool: isRunByHand(headers) && !isOwn, isPassingOn };
        const makeLook = () => createLookAtSent(type, from, { method, target: context.target ?? pathname, headers });
        const sent: Sent = { look: makeLook(), known: 0, isDone: false, found: Promise.resolve([]) };
        sentWith.set(context, sent);
        sent.found = lookThrough(request, context, type, sent, makeLook);
        return sent.found;
    }

    /**
     * One long look after the other, with a turn for everybody else before each: whoever comes to theirs and finds that the last one has only just ended waits for the next. Nobody
     * waits for what belongs to another request. At Cloudflare, and on a host like it, a timer ends with the request that set it, and where that one's visitor has gone everybody after
     * them would wait for ever.
     */
    let lastLookAt = Number.NEGATIVE_INFINITY;
    async function aTurn() {
        for (let turns = 0; turns === 0 || (turns < MOST_TURNS && performance.now() - lastLookAt < 1); turns++) {
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
    }

    /** Looks at a piece of what was sent, and notes when that was over. */
    function readPiece(look: LookAtSent, piece: Uint8Array, isLast: boolean): Found[] {
        const found = look.read(piece, isLast);
        lastLookAt = piece.length > A_LONG_LOOK ? performance.now() : lastLookAt;
        return found;
    }

    async function lookThrough(request: Request, context: MazeContext, type: string, sent: Sent, makeLook: () => LookAtSent): Promise<Found[]> {
        // Where the website is given all of it at once, nothing can be waited for afterwards.
        const withinMs = context.isGivenWhole === true ? undefined : sentWithinMs(request.headers.has("content-length"));
        const { bytes, isWhole } = await (context.sent?.() ?? beginningOf(request, LOOKED_AT, (first) => isNoText(type, first), withinMs, context.isGivenWhole));
        if (bytes.length > A_LONG_LOOK) {
            // Where fifty people send a page of text in the same moment, whoever only wants to read one is answered in between.
            await aTurn();
        }
        const how = (request.headers.get("content-encoding") ?? "").trim().toLowerCase();
        const isPressed = how !== "" && how !== "identity";
        sent.known = bytes.length;
        sent.isDone = isWhole || isPressed || (bytes.length > 0 && isNoText(type, bytes));
        // Some websites do not care whether something says that it was pressed, and read it as it is.
        const found = readPiece(sent.look, bytes, isWhole);
        if (isPressed && found.length === 0) {
            const inside = await (context.open ?? opened)(bytes, how, MOST_OPENED);
            sent.look = makeLook();
            // Half a kilobyte may hold as much as a book. It is read like anything else that is long, with a turn for everybody else before each piece.
            for (let at = 0; at === 0 || at < inside.length; at += LOOKED_AT) {
                if (inside.length > A_LONG_LOOK) {
                    await aTurn();
                }
                const end = at + LOOKED_AT;
                const shown = readPiece(sent.look, inside.subarray(at, end), end >= inside.length && inside.length < MOST_OPENED);
                if (shown.length > 0) {
                    return shown;
                }
            }
            return [];
        }
        if (found.length > 0 || sent.isDone || context.isGivenWhole !== true) {
            return found;
        }
        const later: Found[] = [];
        const follow = followWith(sent, (signs) => later.push(...signs) > 0);
        try {
            for await (const piece of piecesOf(request, MOST_GIVEN, sent.known, true)) {
                if (follow.look(piece, false) === true) {
                    return later;
                }
            }
        } catch {
            // Whoever sent it is gone.
        }
        sent.isDone = true;
        follow.look(new Uint8Array(0), true);
        return later;
    }

    /** Goes on looking at what is sent. isCaught is told what each piece showed, and says whether that is the end of it. */
    function followWith(sent: Sent, isCaught: (found: Found[]) => boolean): Follow {
        let waiting: Uint8Array[] = [];
        let [size, left, at] = [0, EACH_BY_ITSELF, now()];
        return {
            known: sent.known,
            look(piece, isLast, isDue = false) {
                waiting.push(piece);
                size += piece.length;
                left = Math.min(EACH_BY_ITSELF, left + (now() - at) / ONE_MORE_MS);
                at = now();
                if (!isLast && !isDue && size < A_BATCH && left < 1) {
                    return null;
                }
                left -= size < A_BATCH ? 1 : 0;
                const all = waiting.length === 1 ? waiting[0] : joined(waiting, size);
                waiting = [];
                size = 0;
                return isCaught(sent.look.read(all, isLast));
            },
        };
    }

    /** The current pack. A stale one keeps being used while a fresh one is fetched. */
    async function currentPack(): Promise<LoadedPack | null> {
        const stale = pack === null || now() >= pack.freshUntil;
        // A platform may stop a task once its visitor is served, and then it never ends.
        if (stale && (loading === null || now() - loadingSince > GIVEN_UP_MS) && now() >= retryAt) {
            loadingSince = now();
            const mine: Promise<LoadedPack | null> = fetchPack().finally(() => {
                loading = loading === mine ? null : loading;
            });
            loading = mine;
        }
        if (isListOnItsWay() && loading !== null) {
            return loading;
        }
        return pack;
    }

    /** Whether nothing was heard from the maze service yet. */
    const isWithoutList = () => pack === null || pack.isAlone === true;
    /** Whether that is worth a moment's wait: nobody knows yet, or the service says that it is still at work on it. Where nobody answered there, everything goes on without. */
    const isListOnItsWay = () => pack === null || (pack.isAlone === true && !isSilent);

    /**
     * The service looks whether the plugin is here when it has something new for it, or when its owner
     * has it looked at. Its list is fetched then, behind the answer's back, unless it just was.
     */
    function packSoon(context: MazeContext) {
        if (loading !== null || now() - askedAt < RETRY_WHILE_BUILDING_MS) {
            return;
        }
        if (pack !== null) {
            pack.freshUntil = 0;
        }
        retryAt = 0;
        void currentPack().catch(() => null);
        untilFetched(context);
    }

    /** Tells a platform that stops once a visitor is served that a newer list is still on its way. Nobody waits for it. */
    function untilFetched(context: MazeContext) {
        if (loading !== null) {
            context.waitUntil?.(loading.then(() => learning).catch(() => undefined));
        }
    }

    function inArea(current: LoadedPack, pathname: string): boolean {
        return current.prefixes.some((prefix) => pathname.startsWith(prefix));
    }

    async function matches(pathname: string): Promise<boolean> {
        const current = await currentPack();
        return current !== null && !isNever(pathname) && (inArea(current, pathname) || current.addresses.has(pathname));
    }

    async function inside(pathname: string): Promise<boolean> {
        const fetching = currentPack();
        // Nobody waits for the list who does not ask for one of the maze's own addresses.
        if (isWithoutList() && !carriesMark(pathname, await currentMarks())) {
            return false;
        }
        const current = await fetching;
        return current !== null && !isNever(pathname) && inArea(current, pathname);
    }

    /** Whether something is a program that is given data here, and never a page. */
    const readsData = (who: Who): boolean => who.kind === "program" && (givenData.get(who.visitor) ?? 0) > now() && (readers.get(who.visitor) ?? 0) <= now();

    /**
     * Whether a program that is given data here, and never a page, handed on what somebody else wrote: a front end that looks for what its visitors look for. Each such request is
     * refused, and that is all. After the third within ten minutes all that it hands on has to be words and nothing else, for an hour (moreThanWords): somebody uses it to hunt, or it
     * is no front end at all. about is what the request was about.
     */
    function isOnlyHandedOn(who: Who, found: Found[], about: () => string): boolean {
        if (!readsData(who) || found.length === 0 || !found.every((entry) => entry.isPassedOn === true)) {
            return false;
        }
        const sure = found.find(isSure);
        if (strikesUp(who, about()) && sure !== undefined) {
            remember(handsOn, who.visitor, { until: now() + HOLD_COUNTED_MS, sign: sure.sign });
        }
        return true;
    }

    /** Whether all that was found may be somebody else's words: what a website's own server passes on. */
    const isPassedOn = (found: Found[]) => found.length > 0 && found.every((entry) => entry.isSent === true || entry.isPassedOn === true);

    /** Whether a request is a program's that a person runs by hand, and says nothing of what a browser says. */
    const isRunByHand = (headers: Headers) => isTool(headers) && !isFromBrowser(headers);

    // ---- Who is held (rule 7).

    /** Whether a request looks like a person's browser's, as far as it says: of one that nobody can tell from others. */
    const isShapedLikeABrowsers = (headers: Headers) => isFromBrowser(headers) || isOldBrowsers(headers, marked.has(askedAs(headers)));

    /** What a visitor's names are kept by: its network address and what its browser, or its program, is called. */
    const nameKey = (ip: string, headers: Headers): string => `${visitorNetwork(ip)}\n${headers.get("user-agent") ?? ""}`;

    /** Digests of this website's own, one for each of some things. */
    const digests = async (kind: string, of: string[]) => (await Promise.all(of.map((name) => sha256Hex(`cantic-decoy-${kind}:${siteKey}:${name}`)))).map((digest) => digest.slice(0, 16));

    const underway = new Map<string, Promise<unknown>>();

    /** Works something out once, and keeps it: whoever comes with ten requests at the same time is one visitor. */
    async function once<T extends object>(kept: Map<string, T>, kind: string, key: string, of: (digests: string[]) => T, parts: string[]): Promise<T> {
        const known = kept.get(key);
        if (known !== undefined) {
            return known;
        }
        const id = `${kind} ${key}`;
        const working = (underway.get(id) as Promise<T> | undefined) ?? digests(kind, parts).then(of);
        underway.set(id, working);
        try {
            const value = await working;
            if (!kept.has(key)) {
                remember(kept, key, value);
            }
            return value;
        } finally {
            underway.delete(id);
        }
    }

    const namesFor = (key: string, agent = "") =>
        once(named, "visitor", key, ([program, person, sent, led, look]) => ({ program, person, sent, led, look }), [key, `${key}\nbrowser`, `${key}\nsent`, `${key}\nled`, `anywhere\n${agent.replace(/\d+(?:\.\d+)*/g, "#")}`]);
    const placeOf = (network: string) => once(places, "address", network, ([address, crowd]) => ({ address, crowd }), [network, `${network}\nbrowsers`]);

    /**
     * The plugin's own names for whoever sent a request, or null when it cannot be told who that
     * is. A request that reaches the website from this machine or a private network is the
     * website's own plumbing, or a proxy that hides every visitor behind one address: nobody
     * is held on that.
     */
    async function whoIs(ip: string, headers: Headers, url: URL, vouched: boolean, anothersDoing: boolean): Promise<Who | null> {
        const shows = () => signInMark(headers) ?? keyMark(headers, queryOf(url));
        const browser = isFromBrowser(headers);
        if (browser && marked.size < 200) {
            marked.add(askedAs(headers));
        }
        if (!vouched || !isPublicAddress(ip)) {
            // What only asks whether a server is well asks it directly, long before anybody else comes. Whom a proxy hides are people, in browsers, before long.
            unseen += browser ? 1 : 1 / 25;
            if (!seenOne && !saidUnseen && unseen > 19.9) {
                saidUnseen = true;
                warn(`Cantic Maze cannot hold anyone: it cannot tell this website's visitors apart (requests reach it from ${ip === "" ? "no address at all" : ip}). Behind proxies of your own, say how many stand in front of it: CANTIC_TRUST_PROXY=1.`);
            }
            return null;
        }
        seenOne = true;
        const network = visitorNetwork(ip);
        // A program may go by any browser's name. What it does is held against programs that go by
        // that name at that address, and never against a person there who really uses that browser.
        const key = nameKey(ip, headers);
        const names = await namesFor(key, headers.get("user-agent") ?? "");
        const place = await placeOf(network);
        // A browser from before browsers said all this is a person's as well. It looks like a program
        // that goes by its name, so it is held with such a program too.
        const old = !browser && isOldBrowsers(headers, marked.has(askedAs(headers)));
        const own = browser || old ? "person" : "program";
        const many = isCrowd(network, own === "person" ? names.person : "", browser);
        const kind: Kind = own === "person" && (anothersDoing || (browser && isPartOfAPage(headers))) ? "sent" : own;
        if (own === "program" && (isRelay(names.program) || likelyRelays.is(names.program))) {
            // A server of the website's own asks on behalf of many. Each of them is one visitor, by their sign-in, and nothing
            // that one of them does is held against another. Those who show none cannot be told apart.
            const signIn = shows();
            const { program } = await namesFor(`${key}\n${signIn ?? "nobody"}`);
            return { kind, visitor: program, along: [], under: [], address: "", network: program, place: network, crowd: program, shared: signIn === undefined, face: "", program: names.program, signedIn: "", signIn, shows, look: names.look };
        }
        const signIn = own === "program" ? shows() : undefined;
        const signedIn = signIn === undefined ? "" : (await namesFor(`${key}\n${signIn}`)).program;
        return {
            kind,
            // A picture on another website's page is one thing, and coming back from there another: who pays elsewhere comes back so.
            visitor: names[kind === "sent" && isNavigation(headers) ? "led" : kind],
            // A hunter in a real browser may go on with a program under the same name.
            along: kind === "person" ? [names.program] : [],
            under: [...(kind === "sent" ? [names.person] : []), ...(old ? [names.program] : []), ...(signedIn === "" ? [] : [signedIn])],
            address: many || kind === "sent" ? "" : place.address,
            network: place.address,
            place: network,
            crowd: place.crowd,
            shared: many && kind !== "program",
            face: own === "person" ? names.person : "",
            program: own === "program" ? names.program : "",
            signedIn,
            signIn,
            shows,
            look: names.look,
        };
    }

    /**
     * Whether a network address is many visitors and not one: many different browsers are really
     * used there within a short while. Nobody is held by it then, and the owner is told once. A
     * program's names count for nothing here: it may go by another with every request. face is the plugin's
     * own name for a browser, and is remembered (isBystander).
     */
    function isCrowd(network: string, face: string, isSure: boolean): boolean {
        const at = now();
        const seen = faces.get(network) ?? new Map<string, Face>();
        const before = seen.get(face);
        if (face !== "") {
            remember(seen, face, { first: before?.first ?? at, last: at, isSure: isSure || before?.isSure === true, turnedAway: before?.turnedAway ?? Number.NEGATIVE_INFINITY }, MOST_FACES);
            remember(faces, network, seen);
        }
        if ((crowds.get(network) ?? 0) > at) {
            return true;
        }
        const isNoNews = !isSure || (before?.isSure === true && at - before.last <= ODD_WINDOW_MS);
        if (isNoNews || [...seen.values()].filter((one) => one.isSure && at - one.last <= ODD_WINDOW_MS).length < CROWD_FACES) {
            return false;
        }
        remember(crowds, network, at + PLUMBING_FOR_MS);
        holds.delete(places.get(network)?.address ?? "");
        for (const [key, names] of named) {
            if (key.startsWith(`${network}\n`)) {
                holds.delete(names.person);
                holds.delete(names.sent);
                holds.delete(names.led);
            }
        }
        warn(`Cantic Maze holds nobody by the address ${network}: many different people come from it, so it is a proxy or a shared network. Behind proxies of your own, say how many stand in front of the website: CANTIC_TRUST_PROXY=1.`);
        return true;
    }

    /**
     * Whether another copy of the plugin, or this one before it was started again, held a name for no more than what the website refused it. A website is often started
     * again because a new version of it was broken, and then those who came by meanwhile did nothing. Nobody here can say any more whether it was so. So they are
     * let through, and it takes a third of the usual until they are held again.
     */
    const isFromBefore = (name: string, current: LoadedPack): boolean => current.heldLightly.has(name) && heldElsewhereSince.get(name) === Number.NEGATIVE_INFINITY;

    /** Whether a name is held, here or by another copy of the plugin. */
    function isNameHeld(name: string, current: LoadedPack): boolean {
        return (holds.get(name)?.until ?? 0) > now() || (current.heldElsewhere.has(name) && !isFromBefore(name, current));
    }

    /**
     * Whether a browser has nothing to do with why all browsers at its address are held: it has signed in since, or it was
     * there before, and the website turned it away nowhere. Whoever goes by another name with every request is new under each
     * of them, or was turned away under it.
     */
    function isBystander(who: Who): boolean {
        const face = faces.get(who.place)?.get(who.face);
        const began = holds.get(who.crowd)?.began ?? 0;
        return (freed.get(who.visitor) ?? 0) > now() || (face !== undefined && face.first < began && face.turnedAway < began - ODD_WINDOW_MS);
    }

    /**
     * Whether a program shows a key that has nothing to do with why it would be held: the website had answered it before anything hunted there. A partner's
     * system may ask from the same address as a hunter, and be written with the same tool. It has a key. Whoever has just signed in from
     * there with a name and a password may be the hunter itself.
     */
    function wasThereBefore(who: Who, current: LoadedPack): boolean {
        const { count = 0, first = 0 } = answeredTo.get(who.signedIn) ?? {};
        if (count < ANSWERED_BEFORE || [who.program, who.network, who.place].some((from) => (signedInFrom.get(from) ?? 0) > now())) {
            return false;
        }
        return [who.visitor, who.network].every((name) => {
            const here = holds.get(name);
            const elsewhere = current.heldElsewhere.has(name) ? (heldElsewhereSince.get(name) ?? Number.NEGATIVE_INFINITY) : Number.POSITIVE_INFINITY;
            return first < Math.min(elsewhere, here !== undefined && here.until > now() ? here.began : Number.POSITIVE_INFINITY);
        });
    }

    /** What holds a request besides its visitor's own name: for a program its network address, for a browser all browsers there. */
    const beside = (who: Who): string => (who.kind === "program" ? who.network : isBystander(who) ? "" : who.crowd);

    /**
     * Whether a program shows a sign-in that is somebody's: the website goes by it, or answered it so often that a system asks with it. What is done with
     * one is that one's doing, and nothing that others do beside it is: a thousand people may use the same app from one address.
     */
    function isSomebodys(who: Who): boolean {
        const { count = 0, inAll = 0, first = now() } = answeredTo.get(who.signedIn) ?? {};
        // One that was made up was not there yesterday. A partner's is, also where the partner only reads what everybody may.
        return who.signedIn !== "" && (given.isKnown(who.signIn) || count >= ANSWERED_ENOUGH || (inAll >= ANSWERED_ENOUGH && now() - first >= HOLD_MS));
    }

    /**
     * Whether a visitor is held. By its own name it is, whatever it sends. By its network
     * address, which is held for what somebody else there did, only where it is plainly a
     * program: a person in an office or on a phone network is not held for the hunter beside
     * them, whatever browser they have, and neither is a service that calls the website from a
     * network that it shares.
     */
    function isHeld(who: Who, current: LoadedPack, method: string, pathname: string): boolean {
        if (isSomebodys(who) || wasThereBefore(who, current)) {
            return isNameHeld(who.signedIn, current);
        }
        if (!who.shared && [who.visitor, ...who.under].some((name) => isNameHeld(name, current))) {
            return true;
        }
        return !(who.kind === "program" && isCallback(method, pathname)) && isNameHeld(beside(who), current);
    }

    /** Whether a held visitor is held for nothing but what the website refused it (rule 7). */
    function isHeldLightly(who: Who, current: LoadedPack): boolean {
        const at = now();
        return [...(who.shared ? [] : [who.visitor, ...who.under]), beside(who)].every((name) => {
            const here = holds.get(name);
            return (here === undefined || here.until <= at || here.light) && (!current.heldElsewhere.has(name) || current.heldLightly.has(name));
        });
    }

    /**
     * Whether something that is held may be a front end on a server of its own, for all that anybody can tell: a program that asks for data and was never given a page here, did nothing
     * but ask for what is not there, and was given most of what it asked for. It asks for whatever its visitors ask it for, and one of them who goes to "/blog/admin" is enough. Many a
     * one shows no key where everybody may read what it does, and nothing else speaks for it then. The website goes on answering it what it answers anybody, and it goes on passing on
     * their orders. Once it came by too much that is not there, only what is known to work goes on: whatever else it asks for is one more guess.
     */
    function isFrontEnd(who: Who, current: LoadedPack, url: URL, method: string): boolean {
        const asksForData = isApi(url.pathname) || (givenData.get(who.visitor) ?? 0) > now();
        if (who.kind !== "program" || !asksForData || (readers.get(who.visitor) ?? 0) > now() || hasJustSignedIn(who) || !isHeldLightly(who, current)) {
            return false;
        }
        const isForNames = [who.visitor, who.signedIn, who.network].every((name) => {
            const here = holds.get(name);
            return here === undefined || here.until <= now() || here.isForNames;
        });
        // Something that goes by another name with every request has the balance of its network address.
        return isForNames && ((works.get(whatIsDone(method, url)) ?? 0) > now() || [who.visitor, who.network].every((name) => (balances.get(name)?.missed ?? 0) <= (balances.get(name)?.given ?? 0) + MORE_MISSED && (namesMissed.get(name)?.size ?? 0) <= NAMES_MISSED));
    }

    /** Whether somebody signed in with a name and a password a moment ago, with this program or from its network address: what it shows now may be a person's. */
    const hasJustSignedIn = (who: Who): boolean => [who.program, who.network].some((from) => (signedInFrom.get(from) ?? 0) > now());

    /**
     * Whether a sign-in that the website takes lets somebody go who is held for nothing but what it refused. It does where that was somebody else's doing: many a
     * company gives all of its people the very same browser, at one address. And it does for a system with a key of its own that only asked for what is not there: a
     * front end on a server of its own asks for whatever its visitors ask it for. Whoever was refused things with that very sign-in stays held in a browser, and so does a
     * program that shows one only now, or signed in with a name and a password a moment ago: that may be what hunts, with an account that it made or took. A browser goes by one
     * name for all who have the same one at one address: once one of them is let go the others are as well, and are counted afresh.
     */
    function mayComeBack(who: Who, current: LoadedPack, headers: Headers, url: URL): boolean {
        if (!isHeldLightly(who, current)) {
            return false;
        }
        const itself = [who.visitor, ...who.under, ...who.along, who.signedIn];
        if (who.kind !== "program") {
            // Held with another sign-in than this one, each time: it was a colleague, or somebody who went by their browser's name.
            const sign = who.shows();
            return sign !== undefined && [...itself, beside(who)].every((name) => {
                const here = holds.get(name);
                return here !== undefined && here.until > now() ? !here.shown.has(sign) : !isNameHeld(name, current);
            });
        }
        if (who.signedIn !== "" && !itself.some((name) => isNameHeld(name, current))) {
            return true;
        }
        const hasKey = ["a key", "a token"].includes(showsBy(headers)) || keyMark(headers, queryOf(url)) !== undefined;
        const sign = who.shows();
        // Held by another copy of the plugin: nobody here knows with what, but this one saw it being given something with that sign-in before.
        const wasHere = () => (answeredTo.get(who.signedIn)?.inAll ?? 0) > 0;
        const isIts = sign !== undefined && [...itself, who.network].every((name) => {
            const here = holds.get(name);
            return here !== undefined && here.until > now() ? here.isForMissing && here.shown.has(sign) : !isNameHeld(name, current) || wasHere();
        });
        return hasKey && !hasJustSignedIn(who) && isIts;
    }

    /** Whether a visitor that is held lightly may try to sign in once more. */
    const mayTry = (who: Who): boolean => isStillRoom(tries, who.visitor, SIGN_INS_WHILE_COUNTED);

    /** Counts something that a visitor may do so many times in an hour, and says whether this is one of them. */
    function isStillRoom(kept: Map<string, { since: number; count: number; last: number }>, visitor: string, most: number, atOnceMs = 0): boolean {
        const at = now();
        const before = kept.get(visitor);
        const lately = before !== undefined && at - before.since < HOLD_COUNTED_MS ? before : { since: at, count: 0, last: Number.NEGATIVE_INFINITY };
        // What a page asks for all at once is one try.
        const isTheSame = at - lately.last < atOnceMs;
        remember(kept, visitor, { since: lately.since, count: lately.count + (isTheSame ? 0 : 1), last: isTheSame ? lately.last : at });
        return lately.count - (isTheSame ? 1 : 0) < most;
    }

    /**
     * What a request is about, for telling whether somebody asked for three different things. What
     * stands in a header is in no link, and the same on every page: it is one thing. So is one value
     * that is carried along from page to page. Of a link only the address counts, whatever is
     * written in it.
     */
    function aboutOf(found: Found[], opened: boolean, pathname: string, target: string): string {
        if (found.length > 0 && found.every((entry) => entry.header !== undefined)) {
            return `headers ${found.map((entry) => entry.header).join(" ")}`;
        }
        if (opened) {
            return pathname;
        }
        return found.length > 0 && found.every((entry) => entry.header !== undefined || entry.about !== undefined) ? `fields ${[...new Set(found.map((entry) => entry.about ?? ""))].join("&")}` : target;
    }

    /**
     * Whether what a person's browser asked for lately adds up: three different things that were
     * the maze's or showed a sign, within ten minutes. One is somebody's message, or a picture
     * somebody put on a page, however often it is asked for.
     */
    function strikesUp(who: Who, about: string): boolean {
        const at = now();
        const lately = (strikes.get(who.visitor) ?? []).filter((entry) => at - entry.at <= ODD_WINDOW_MS);
        if (!lately.some((entry) => isSameThing(entry.about, about))) {
            lately.push({ at, about });
        }
        remember(strikes, who.visitor, lately.slice(-2 * STRIKES_ENOUGH));
        return lately.length >= STRIKES_ENOUGH;
    }

    /** Holds one name. A later sign holds it anew, and never for less long than it is held already. */
    function holdName(name: string, by: Who, forMs: number, light: boolean, ground?: Ground) {
        if (name === "") {
            return;
        }
        const at = now();
        const held = holds.get(name);
        const holding = held !== undefined && held.until > at;
        // Of two reasons one is enough, and one that cannot turn out to be none goes on. Of each name only what it added up to last is asked.
        const before = holding ? held.grounds : new Map<string, () => boolean>();
        const grounds = ground === undefined || before === undefined || before.size >= MOST_GROUNDS ? undefined : before.set(ground.of, ground.stands);
        const shown = holding && held.shown.size < MOST_GROUNDS ? held.shown : new Set<number>();
        [by.shows() ?? 0, ...(ground?.shown ?? [])].forEach((one) => shown.add(one));
        remember(holds, name, { until: Math.max(holding ? held.until : 0, at + forMs), since: at, began: holding ? held.began : at, light: light && (!holding || held.light), isForMissing: ground?.isForMissing === true && (!holding || held.isForMissing), isForNames: ground?.isForNames === true && (!holding || held.isForNames), shown, ...(grounds === undefined ? {} : { grounds }) });
    }

    /**
     * Holds a visitor, and for a shorter while every other program at its network address. What
     * a browser is held for lightly is held against that browser alone.
     */
    function hold(who: Who, forMs = who.kind === "program" ? HOLD_MS : HOLD_PERSON_MS, light = false, ground?: Ground) {
        // What it was given before it was caught is what whoever comes next will go for.
        const [on, names] = who.kind === "program" ? [scales, [who.visitor, who.network]] : [people, [who.visitor]];
        names.flatMap((name) => on.servedAt(name)).forEach(guard);
        if (who.shared) {
            return;
        }
        if (isSomebodys(who)) {
            holdName(who.signedIn, who, forMs, light, ground);
            return;
        }
        holdName(who.visitor, who, forMs, light, ground);
        holdName(who.signedIn, who, forMs, light, ground);
        if (light && who.kind !== "program") {
            return;
        }
        who.along.forEach((name) => holdName(name, who, forMs, light, ground));
        holdName(who.address, who, Math.min(forMs, HOLD_NEARBY_MS), light, ground);
    }

    /**
     * Holds a visitor for the address that it asked for. A name that is only like something worth stealing is one more thing that is not there: a front end that asks for whatever its
     * visitors ask it for comes by one before long.
     */
    const holdForAsking = (who: Who, isLure: boolean) =>
        isLure ? hold(who, HOLD_COUNTED_MS, true, { of: who.visitor, stands: () => true, isForMissing: true, isForNames: true, shown: [] }) : hold(who);

    /** Whether all that holds a visitor is what the website refused it, and the website is known by now to refuse that to everybody. */
    function isOver(who: Who): boolean {
        const held = [who.visitor, ...who.under, ...who.along, who.signedIn, who.address, beside(who)].map((name) => (name === "" ? undefined : holds.get(name))).filter((one) => one !== undefined && one.until > now());
        return held.length > 0 && held.every((one) => one?.grounds !== undefined && [...one.grounds.values()].every((stands) => !stands()));
    }

    function letGo(who: Who) {
        for (const name of [who.visitor, ...who.along, ...who.under, who.kind === "program" ? who.network : ""]) {
            holds.delete(name);
        }
        if (who.kind !== "program") {
            // Somebody else at this address may be why all browsers there are held. Not this one, any more.
            remember(freed, who.visitor, now() + HOLD_MS);
        }
        for (const lately of [oddities, strikes, tries]) {
            lately.delete(who.visitor);
        }
        for (const each of [scales, people]) {
            each.forget(who.visitor);
            each.forget(who.network);
        }
    }

    /** Lets a visitor go that has signed in, or that did nothing after all (isOver), here and on the service's list, so that no other copy of the plugin holds it. */
    function letIn(request: Request, url: URL, context: MazeContext, current: LoadedPack, who: Who, over = false) {
        const names = [who.visitor, ...who.under, who.network, ...(over ? [...who.along, who.signedIn, who.address, who.crowd] : [])];
        letGo(who);
        if (over) {
            // What the website refused all of them together was its own doing as well.
            people.forget(who.crowd);
        }
        for (const name of names) {
            holds.delete(name);
            current.heldElsewhere.delete(name);
        }
        if (current.lets === true) {
            const told: Told = { whole: false, query: false, who, held: false, tripped: [], lure: false, observe: true, letIn: true, over };
            const hit = tell(request, url, context, current, told, new Uint8Array(0)).catch(() => null);
            context.waitUntil?.(hit);
        }
    }

    // ---- The mark of a held visitor (rule 15).

    /** What the mark is called on this website. */
    function nameOfMark(): Promise<string> {
        markName ??= sha256Hex(`cantic-decoy-mark-name:${siteKey}`).then((digest) => `${MARK_NAMES[parseInt(digest.slice(0, 8), 16) % MARK_NAMES.length]}_${digest.slice(8, 14)}`);
        return markName;
    }

    /** A mark: when what it is given for was done, and what only this website can put to it. It looks like any other such number. */
    async function markFor(seconds: number): Promise<string> {
        const when = seconds.toString(16).padStart(8, "0");
        return when + (await sha256Hex(`cantic-decoy-mark:${siteKey}:${when}`)).slice(0, 24);
    }

    /** When what a request's mark was given for was done, or null for one that carries none that still stands. */
    async function markedAt(headers: Headers): Promise<number | null> {
        const cookies = headers.get("cookie");
        if (cookies === null) {
            return null;
        }
        const name = await nameOfMark();
        for (const pair of cookies.split(";")) {
            const [called, value = ""] = pair.trim().split("=");
            if (called === name && /^[0-9a-f]{32}$/.test(value)) {
                const seconds = parseInt(value.slice(0, 8), 16);
                const age = now() - seconds * 1000;
                if (age > -60_000 && age < HOLD_MS && seconds * 1000 > Math.max(voidBefore, letGoAt) && value === (await markFor(seconds))) {
                    return seconds * 1000;
                }
            }
        }
        return null;
    }

    /**
     * Whether a mark has come to many people. It is made for one visitor, and what is made for one is
     * kept by nothing on the way (keptByNobody). Should something keep it all the same, and hand it to
     * everybody, the mark is worth nothing: it is void then, whoever was held for it is let go, and no
     * more are given for a day. A hunter gains nothing by that: it can drop a cookie any time.
     */
    function hasSpread(marked: number, who: Who): boolean {
        if (who.kind === "program") {
            return false;
        }
        const shown = shownBy.get(marked) ?? new Map<string, { network: string; at: number }>();
        remember(shownBy, marked, shown);
        remember(shown, who.visitor, { network: who.network, at: now() });
        const networks = new Set([...shown.values()].filter((one) => now() - one.at <= ODD_WINDOW_MS).map((one) => one.network));
        if (networks.size < MANY_WITH_ONE_MARK) {
            return false;
        }
        voidBefore = now();
        for (const name of shown.keys()) {
            holds.delete(name);
            pack?.heldElsewhere.delete(name);
        }
        shownBy.delete(marked);
        warn("Cantic Maze gives nobody a mark for a day: something between your website and its visitors keeps pages that must not be kept, and hands one visitor's to others.");
        return true;
    }

    /**
     * Puts the mark on an answer to a held visitor that does not show it yet. Only on one that nobody else
     * could get by asking for the same: any other may be kept on the way by something that goes by nobody's
     * word, and then everybody would get the mark with it. And only now and then: something that keeps
     * cookies has it from the first time, and on every answer it would be noticed.
     */
    async function marking(answer: Response, request: Request, who: Who, since: number): Promise<Response> {
        if (!alone.has(answer) || now() - voidBefore < HOLD_MS || now() - (markGiven.get(who.visitor) ?? Number.NEGATIVE_INFINITY) < MARK_AGAIN_MS || (await markedAt(request.headers)) !== null) {
            return answer;
        }
        remember(markGiven, who.visitor, now());
        const secure = new URL(request.url).protocol === "https:" || (request.headers.get("x-forwarded-proto") ?? "").startsWith("https") ? "; Secure" : "";
        const headers = new Headers(answer.headers);
        headers.append("set-cookie", `${await nameOfMark()}=${await markFor(Math.floor(since / 1000))}; Path=/; Max-Age=${HOLD_MS / 1000}; HttpOnly; SameSite=Lax${secure}`);
        return madeAnew(answer, answer.body, { status: answer.status, headers });
    }

    /** Since when a visitor is held for something it did itself, or null where it is not, or where somebody else may be behind it. */
    function heldSince(who: Who | null, current: LoadedPack): number | null {
        if (who === null || who.shared || who.kind === "sent") {
            return null;
        }
        const here = holds.get(who.visitor);
        if (here !== undefined && here.until > now()) {
            return here.light ? null : here.since;
        }
        return current.heldElsewhere.has(who.visitor) && !current.heldLightly.has(who.visitor) ? now() : null;
    }

    /** Remembers what a program that hunted looks like, and says whether another looks the same. */
    function rememberTool(headers: Headers) {
        const mark = toolMark(headers);
        if (mark !== undefined) {
            remember(alike, mark, now() + ALIKE_FOR_MS);
        }
    }

    function isLikeAHunter(headers: Headers): boolean {
        const mark = toolMark(headers);
        return mark !== undefined && (alike.get(mark) ?? 0) > now();
    }

    /**
     * Whether a request carries a key that was made up by the maze (rule 13). Nobody can have
     * one who has not been in it. What was sent is compared here, by a digest of it.
     */
    async function carriesTaken(headers: Headers, url: URL, current: LoadedPack, who: Who | null): Promise<boolean> {
        if (current.takenKeys.size === 0) {
            return false;
        }
        for (const key of keysIn(headers, url, LONGEST_KEY)) {
            const mark = (await sha256Hex(`cantic-decoy-taken:${siteKey}:${key}`)).slice(0, 16);
            if (current.takenKeys.has(mark) && !(who !== null && isPlumbing(mark, who, "a key"))) {
                return true;
            }
        }
        return false;
    }

    /**
     * Whether a header is the website's own plumbing: several different visitors sent it within
     * a short while. It is then no sign for a day, and the owner is told once.
     */
    function isPlumbing(header: string, who: Who, called = `the header ${header}`): boolean {
        if (plumbing.is(header)) {
            return true;
        }
        if (!plumbing.note(header, who.network)) {
            return false;
        }
        warn(`Cantic Maze no longer takes ${called} as a sign: several of this website's visitors send it.`);
        return true;
    }

    /**
     * Whether the odd things a visitor did lately add up: two different kinds, or one kind three
     * times over. The same odd thing about the same address or header is one thing, however
     * often it is repeated.
     */
    function addsUp(who: Who, odd: Found[], pathname: string): boolean {
        const at = now();
        const lately = (oddities.get(who.visitor) ?? []).filter((entry) => at - entry.at <= ODD_WINDOW_MS);
        for (const found of odd) {
            const about = found.header ?? found.about ?? pathname;
            if (!lately.some((entry) => entry.sign === found.sign && isSameThing(entry.about, about))) {
                lately.push({ sign: found.sign, at, about });
            }
        }
        remember(oddities, who.visitor, lately.slice(-4 * ODD_REPEATS));
        const kinds = new Set(lately.map((entry) => entry.sign));
        return kinds.size >= ODD_KINDS || [...kinds].some((sign) => lately.filter((entry) => entry.sign === sign).length >= ODD_REPEATS);
    }

    /** So many questions a minute, and no more. */
    function budget(most: number): () => boolean {
        let asks = { since: 0, count: 0 };
        return () => {
            const at = now();
            if (at - asks.since >= 60_000) {
                asks = { since: at, count: 0 };
            }
            asks.count++;
            return asks.count <= most;
        };
    }
    /** Whether the website may be asked about one more address on account of a program, or of one that is named like something worth stealing. */
    const mayAsk = budget(ASKS_A_MINUTE);
    /** The same on account of a browser that asks for more than people do: they never use up what is there for the others. */
    const mayAskForPeople = budget(ASKS_FOR_PEOPLE_A_MINUTE);

    // ---- What is told to the maze service, and what comes back.

    async function tell(request: Request, url: URL, context: MazeContext, current: LoadedPack, told: Told, body: Uint8Array): Promise<Response | null> {
        if (current.isAlone === true) {
            return null;
        }
        const asEver = {
            method: context.method ?? request.method,
            // At one of the website's own addresses a part of it may open a door, and be somebody's own.
            path: told.observe && !told.whole ? pathWithoutSecrets(url.pathname) : url.pathname,
            query: told.whole ? url.search : told.query ? withoutSecrets(url.search) : "",
            ip: visitorOf(request, context, current).clientIp,
            userAgent: request.headers.get("user-agent") ?? "",
            headers: forwardedHeaders(request.headers, told.whole),
            bodyBase64: encodeBase64(body),
            observe: told.observe,
        };
        // An older service turns away a request with anything in it that it does not know.
        const more = { held: told.held, tripped: told.tripped, lure: told.lure, visitor: told.who?.visitor ?? "", address: told.who?.address ?? "" };
        const watched = current.knowsWatching ? { watch: told.watch === true, ...(told.letIn === true ? { letIn: true } : {}), ...(told.over === true && given.handed?.knowsOver === true ? { over: true } : {}), ...(told.sent === true && given.handed !== null ? { sent: true } : {}) } : {};
        return call("/v1/maze", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(current.knowsHolding ? { ...asEver, ...more, ...watched } : asEver),
        });
    }

    /**
     * The maze's answer as it goes out: only what an answer may carry (rule 5), from the site's
     * own headers and the maze's alike. own is whether it stands at an address that is the maze's
     * by this website's own mark: only there is a form more than ink.
     */
    function answerFrom(reply: MazeReply, current: LoadedPack, method: string, own: boolean, request: Request, isProgram: boolean): Response {
        const headers = new Headers();
        for (const [name, value] of Object.entries(current.headers)) {
            const kept = typeof value === "string" ? answerHeader(name, value) : null;
            if (kept !== null) {
                trySet(headers, name, kept);
            }
        }
        const fromMaze = new Set<string>();
        for (const pair of Array.isArray(reply.headers) ? reply.headers : []) {
            if (!Array.isArray(pair) || typeof pair[0] !== "string" || typeof pair[1] !== "string") {
                continue;
            }
            const name = pair[0].toLowerCase();
            if (name === "content-length" && method === "HEAD" && /^\d{1,12}$/.test(pair[1])) {
                // Of what is only asked about, how long it is can be seen nowhere else.
                trySet(headers, name, pair[1]);
                continue;
            }
            const kept = answerHeader(name, pair[1]);
            if (kept === null) {
                continue;
            }
            // The first value from the maze replaces the site's own; further ones are added to it.
            if (fromMaze.has(name)) {
                tryAppend(headers, name, kept);
            } else {
                fromMaze.add(name);
                trySet(headers, name, kept);
            }
        }
        const type = headers.get("content-type") ?? "";
        const said = decodeBase64(reply.bodyBase64 ?? "");
        // Of what somebody has already nothing is said again, and not what it is either.
        const mayRun = !INERT.test(type) && (type !== "" || said.length > 0);
        // Only an address with a mark is ever the maze's by the plugin's own word: nothing is sent anywhere else.
        if (mayRun && !(isProgram && isInertPage(type, new TextDecoder().decode(said), (address) => own && (inArea(current, address) || current.addresses.get(address) === "marked")))) {
            headers.set("content-security-policy", own ? APART_WITH_FORMS : APART);
            headers.set("x-content-type-options", "nosniff");
        }
        view.keepOut(headers, request.headers);
        const status = validStatus(reply.status ?? 200);
        const body = method === "HEAD" || hasNoBody(status) ? null : said;
        const answer = new Response(body, { status, headers });
        if (mayRun) {
            // Many a page brings a cookie. No file does.
            alone.add(answer);
        }
        return answer;
    }

    /**
     * What a held visitor is answered at one of the website's own addresses (view.ts). Whatever goes
     * wrong with that, it is never answered as anybody else would be.
     */
    async function answerHeld(context: MazeContext, url: URL, method: string, request: Request, who: Who | null, earlier: boolean): Promise<Response> {
        try {
            return await view.answer(askingOf(context, url, method, request, who, earlier));
        } catch {
            return busy();
        }
    }

    /** One request, as view.ts has to know it. */
    function askingOf(context: MazeContext, url: URL, method: string, request: Request, who: Who | null, earlier: boolean): Asking {
        const { clientIp, vouched } = pack === null ? toldBy(context) : visitorOf(request, context, pack);
        return { request, url, target: context.target ?? url.pathname + url.search, method, website: context, visitor: who?.visitor ?? "", address: vouched && isPublicAddress(clientIp) ? clientIp : "", earlier };
    }

    // ---- What the website gives to whom (rule 17).

    /** Tells the service of one of the website's addresses, where it knows what that means. The same is not told again for an hour. */
    function tellOfDoor(door: { door: string; gives?: Loot; kept?: boolean; caller?: string; tool?: string; guard?: boolean } | { relay: string }): Promise<unknown> {
        const said = JSON.stringify(door);
        if (given.handed === null || (toldOfDoor.get(said) ?? 0) > now()) {
            return Promise.resolve();
        }
        remember(toldOfDoor, said, now() + TOLD_OF_DOOR_MS);
        return call("/v1/door", { method: "POST", headers: { "content-type": "application/json" }, body: said }).catch(() => null);
    }

    /** Puts an address on guard, where the website gives something at it: something that hunts was there. */
    function guard(served: string) {
        const address = doorNamed(served);
        if (isApi(address) && (given.isThere(address) || given.isOpen(address)) && given.guard(address)) {
            void tellOfDoor({ door: address, guard: true });
        }
    }

    /**
     * Notes what a program was given, or that it was not: by that a front end on a server of its own is told from something that guesses (isFrontEnd). Whoever is given a page is none:
     * those ask for what they show. What the plugin does not see is taken to be there. And where it was given one of several things that stand beside each other, whatever else it asks
     * for there says nothing: every machine that goes by asks a website for the same few names, and one that has a page for every name asks what is behind it for each. type is what
     * the answer says that it is.
     */
    function noteGiven(who: Who, url: URL, method: string, status = 200, type = "") {
        const isGiven = (status >= 200 && status < 300) || status === 304;
        if (isGiven) {
            remember(works, whatIsDone(method, url), now() + HOLD_MS);
        }
        if (who.kind !== "program" || !(isGiven || isNothing(status) || status === 401 || status === 403)) {
            return;
        }
        const pathname = inShort(url);
        const { shape, record } = shapeOf(pathname);
        if (isGiven && isPage(type)) {
            remember(readers, who.visitor, now() + HOLD_MS);
        } else if (isGiven && IS_DATA.test(type)) {
            remember(givenData, who.visitor, now() + HOLD_MS);
        }
        // Among what a website shows to everybody a front end may come by any number of names: "/api/articles/wp-login".
        if (isNothing(status) && !isLookedUp(url.pathname) && !isShownToAll(url.pathname)) {
            for (const name of new Set([who.visitor, who.network])) {
                const names = namesMissed.get(name) ?? new Map<string, number>();
                [...names].filter(([, until]) => until <= now()).forEach(([old]) => names.delete(old));
                remember(names, shape, now() + HOLD_COUNTED_MS, NAMES_MISSED + 1);
                remember(namesMissed, name, names);
            }
        }
        const shelf = shelfOf(pathname)?.shelf;
        const beside = shelf === undefined ? undefined : `${who.network} ${shelf}`;
        // Many a system says "you may not" of what is not there. That counts for whoever shows nothing: with a sign-in it may be somebody else's.
        const isNotThere = isNothing(status) || (status === 403 && who.signIn === undefined);
        if (beside !== undefined && isGiven && (record !== "" || isNamedByItself(pathname))) {
            remember(foundAt, beside, now() + HOLD_MS);
        } else if (beside !== undefined && isNotThere && (foundAt.get(beside) ?? 0) > now()) {
            return;
        }
        for (const name of new Set([who.visitor, who.network])) {
            const { given: had, missed } = balances.get(name) ?? { given: 0, missed: 0 };
            // Halved now and then: what counts is lately.
            const by = had + missed >= 1000 ? 2 : 1;
            remember(balances, name, { given: had / by + (isGiven ? 1 : 0), missed: missed / by + (isGiven ? 0 : 1) });
        }
    }

    /** Notes how an address is used: by somebody in a browser who reads something there, and by how the website answered them, where that is known. */
    function noteUse(who: Who, url: URL, method: string, headers: Headers, status?: number) {
        if (method !== "GET" && status !== undefined && status < 400) {
            // Somebody may have signed in just now, and show what they showed as a guest.
            given.hears(signInMark(headers) ?? 0);
            if (isSignIn(url.pathname)) {
                (who.kind === "program" ? [who.program, who.network] : [who.place]).forEach((from) => remember(signedInFrom, from, now() + HOLD_MS));
            }
        }
        const thing = method === "GET" && status === 200 ? shelfOf(inShort(url)) : null;
        if (thing !== null && isOneOfMany(thing.name) && !given.isAShelf(thing.shelf) && isNobodys(headers, url)) {
            given.putsOn(thing.shelf, thing.name);
        }
        if (method !== "GET" || !(isApi(url.pathname) || rules().leaks.peoples.test(url.pathname))) {
            return;
        }
        const address = doorNamed(inShort(url));
        const what = whatIsAsked(address, url);
        const signIn = signInMark(headers);
        const isGiven = status !== undefined && status >= 200 && status < 300;
        if (status === undefined || isGiven) {
            // Where the answer is not seen, what somebody who hunts nothing asks for is taken to be there.
            given.gave(address, isGiven);
        }
        const isRefused = status === 401 || status === 403;
        if (who.kind === "program" && signIn !== undefined && !isRefused) {
            // The second time it is no guess.
            const isShownAgain = shownBefore.has(who.program, String(signIn));
            shownBefore.add(who.program, String(signIn));
            if (isShownAgain) {
                likelyRelays.note(who.program, String(signIn));
            }
        }
        if (signIn === undefined) {
            const key = keyMark(headers, queryOf(url));
            if (isRefused) {
                given.refuses(what);
            } else if (isGiven && key !== undefined) {
                given.takes(what, key);
            } else if (isGiven && isNobodys(headers, url)) {
                given.givesAnybody(what);
            }
        } else if (status === 401) {
            given.turnsAway(signIn);
        } else if (isGiven && given.takes(what, signIn) && who.kind === "program") {
            // One that asks on behalf of many may do so from another place every time: then only how it looks says so.
            for (const name of [who.program, who.look]) {
                if (relays.note(name, String(signIn))) {
                    // So that every copy of the plugin knows it, and this one still does when it was started again.
                    void tellOfDoor({ relay: name });
                }
            }
        }
        if (isGiven && who.signedIn !== "") {
            const { count = 0, inAll = 0, first = now() } = answeredTo.get(who.signedIn) ?? {};
            remember(answeredTo, who.signedIn, { count: count + (given.isGivenAnybody(what) ? 0 : 1), inAll: inAll + 1, first });
        }
        if (isGiven && who.kind !== "program") {
            const isSignedIn = given.isKnown(signIn);
            if (isSignedIn || isNobodys(headers, url)) {
                given.note(address, isSignedIn, who.network);
            }
        }
    }

    /** Whether an address is that of one thing among many that anybody is given: "/blog/admin", of a website whose front end asks for whatever name it is asked for. */
    const isLookedUp = (pathname: string): boolean => given.isAShelf(shelfOf(pathname)?.shelf ?? "");

    /** New addresses of which the log has told already. */
    const toldOfNew = new Map<string, true>();

    /**
     * Whether a stranger is given nothing at an address: turned away, or sent on. The website is asked as one, and its word holds for a while. What somebody is given there
     * who shows a sign-in they are given for that.
     */
    async function isClosed(url: URL, context: MazeContext): Promise<boolean> {
        // With all of the question: a list may be closed to strangers, and one of its orders open to them.
        const search = strangersSearch(url);
        const status = search === undefined ? null : await outsidersStatus(url.pathname, context, undefined, search);
        if (status === 401 || status === 403) {
            given.refuses(whatIsAsked(doorNamed(inShort(url)), url));
        }
        return status === 401 || status === 403 || (status !== null && status >= 300 && status < 400);
    }

    /** What stands for the sign-in or the key that a request shows, wherever it does. */
    const signInOrKey = (headers: Headers, url: URL): number | undefined => signInMark(headers) ?? keyMark(headers, queryOf(url));

    /** Lets somebody go whom the website gave something where it gives strangers nothing: their sign-in is right, and they are held for nothing but what it refused them. */
    function cameBack(request: Request, url: URL, context: MazeContext, current: LoadedPack, who: Who, status: number) {
        if (status < 200 || status >= 300) {
            return;
        }
        const signIn = signInOrKey(request.headers, url);
        if (signIn !== undefined) {
            given.takes(whatIsAsked(doorNamed(inShort(url)), url), signIn);
        }
        if (who.kind === "program") {
            // Only what came to nothing counts against it.
            comebacks.delete(who.visitor);
        }
        letIn(request, url, context, current, who);
    }

    /** An address with the names of what it was asked with: the same question, whatever it is about. */
    const whatIsAsked = (address: string, url: URL): string => `${address}?${[...new Set(queryOf(url).map(([name]) => name))].sort().join("&")}`;

    /**
     * Whether what the website gives somebody at an address is looked at before it goes out, and what is done then. It is where
     * they are not signed in, for certain, and what they ask for is data: whoever is signed in is given what is theirs.
     */
    function lookFor(request: Request, url: URL, context: MazeContext, current: LoadedPack, who: Who | null, method: string): Due | null {
        const { headers } = request;
        const reads = method === "GET" || (method === "POST" && rules().leaks.asks.test(url.pathname));
        if (!reads || awaitsKnown(current, headers) || isCallback(method, url.pathname) || !mayHoldLoot(url.pathname, isApi(url.pathname))) {
            return null;
        }
        given.sees ||= context.answers === true;
        const address = doorNamed(url.pathname);
        const byHand = isRunByHand(headers);
        const signIn = signInMark(headers);
        const showsNothing = isNobodys(headers, url);
        const showsSignIn = !showsNothing && !given.isUnknown(signIn);
        // Where an address gives such things to whoever asks, showing a sign-in says nothing: anybody can write one. A person in
        // a browser is taken at their word, and so is a server of the website's own that asks on behalf of many. And where all
        // questions go to one address, that somebody was given an answer to one says nothing of the others.
        const isDoubted = byHand && showsSignIn && method === "GET" && given.isOpen(address);
        const isVouchedFor = given.isKnown(signIn) || (who !== null && isRelay(who.program));
        // One that looks the same and shows no sign-in is another one, and one that was brought up to date is not.
        const nameOfCaller = async () => (await digests("caller", [[address, looksOfTool(headers).replace(/\d+(?:\.\d+)*/g, "#"), ...(showsSignIn ? ["signed in"] : [])].join("\n")]))[0];
        const tool = byHand ? (headers.get("user-agent") ?? "").split(/[\s\/]/)[0].slice(0, 40) : "";
        if (isDoubted && isVouchedFor) {
            const noted = nameOfCaller().then((caller) => {
                given.comesBy(caller, who?.network ?? "");
                return tellOfDoor({ door: address, gives: "people", kept: false, caller, tool });
            });
            context.waitUntil?.(noted.catch(() => undefined));
        }
        const isNobody = !showsSignIn || (isDoubted && !isVouchedFor);
        const what = whatIsAsked(address, url);
        if (!isNobody || !given.isToBeLookedAt(address, what, byHand)) {
            return null;
        }
        const isNew = !byHand && isAListOfPeople(url.pathname) && given.isNew(address, what);
        const look: Look = (status, type, text) => {
            if (status < 200 || status >= 300) {
                return null;
            }
            const host = nameIn(current.site) || (headers.get("host") ?? url.host);
            // What somebody asked with is theirs: an order that they name with their mail address, in the address or in what they sent.
            const sent = sentWith.get(context)?.look.beginning() ?? "";
            const said = [...new Set([url.search, sent].flatMap((one) => [one, one.replace(/\+/g, " ")]).map(readably))].join("\n").trim();
            const loot = lootIn(url.pathname, type, text, host, said, wasToldOf(url));
            if (loot === null) {
                if (namesThemselves(text, said.toLowerCase())) {
                    // That says nothing of what others are given there.
                    theirOwn.add(context);
                } else {
                    given.isClean(what);
                }
                return null;
            }
            if (showsSignIn && signIn !== undefined && given.takes(what, signIn)) {
                // Whoever shows nothing is turned away when they ask for this. This one was not: the website knows them.
                return null;
            }
            return whatComesOf(loot, status, type, isNew && (loot === "keys" || tellsOfSeveral(text, host, said.toLowerCase())));
        };
        /** What goes out in the place of an answer that has such things in it, or null where it may go. */
        const whatComesOf = async (loot: Loot, status: number, type: string, isShutFirst: boolean): Promise<Response | null> => {
            if (signIn !== undefined && !showsSignIn && (await isClosed(url, context))) {
                // The website turned that sign-in away somewhere, or was broken for a moment. Here it takes it: a stranger gets nothing.
                given.takes(what, signIn);
                return null;
            }
            const caller = byHand ? await nameOfCaller() : "";
            // Where a server in front hides who comes all of them look like one. That people are given something there hour after hour says as much as three of them.
            const from = who?.network ?? (current.hidesVisitors && !byHand ? `hour ${Math.floor(now() / 3_600_000)}` : "");
            const isKept = given.keeps(address, { isTool: byHand, isNew: isShutFirst, showsSignIn, caller, network: from }) && !isWatching(current);
            const telling = tellOfDoor({ door: address, gives: loot, kept: isKept, caller, tool });
            context.waitUntil?.(telling);
            if (isKept && isShutFirst && !toldOfNew.has(address)) {
                // Whoever has just put up a page like that looks for the fault in their own code.
                remember(toldOfNew, address, true);
                warn(`Cantic Maze keeps back what your website gives at ${address} to somebody who is not signed in: ${loot === "keys" ? "a key that opens something" : "people's details"}. In a week nobody in a browser was given any there, so it looks forgotten. If it is meant for everybody, say so on your private page.`);
            }
            if (!isKept) {
                if (!byHand && given.isForEverybody(address)) {
                    // It is known now what it gives, and that it is there for all. One more is looked at in an hour.
                    given.isClean(what);
                }
                return null;
            }
            keptFrom.add(context);
            const itself = who !== null && who.kind === "program";
            if (who !== null && itself && showsNothing && byHand) {
                // Whoever comes next, and by whatever name, will go for the same.
                guard(url.pathname);
                // One that shows a sign-in may be a server of the website's own, with a visitor whose sign-in has run out: it is only told to sign in.
                hold(who, HOLD_COUNTED_MS, true);
                rememberTool(headers);
            }
            const told: Told = { whole: false, query: true, who: itself && showsNothing && byHand ? namedTo(who) : null, held: true, tripped: ["loot"], lure: false, observe: true };
            const hit = tell(request, url, context, current, told, new Uint8Array(0)).catch(() => null);
            context.waitUntil?.(hit);
            return view.instead(askingOf(context, url, method, request, who, false), new Response(null, { status, headers: { "content-type": type } }), loot === "people");
        };
        return { look, isSample: !byHand && !isNew && !given.isWatched(address) };
    }

    /**
     * How many different records a program may be given with one sign-in at an address that is named like people's business: few, where
     * somebody has just signed in with it by name and password, or where it shows the cookie of somebody who did so in a browser beside it. That
     * one is a person, and a person has a handful of orders. A system has a key of its own, or fetches a token with one, and is given as many as it
     * likes. So is a server that asks on behalf of many, each of whom looks through what is theirs.
     */
    function mostGivenTo(who: Who, url: URL, headers: Headers): number | undefined {
        const { enough, leaks } = rules();
        const isPersons = [who.program, ...(showsBy(headers) === "a cookie" ? [who.place] : [])].some((from) => (signedInFrom.get(from) ?? 0) > now());
        if (who.signedIn === "" || !isTool(headers) || !leaks.peoples.test(url.pathname) || !isPersons || isRelay(who.look)) {
            return undefined;
        }
        return given.isGuarded(doorNamed(url.pathname)) ? Math.ceil(enough.records / 3) : enough.records;
    }

    // ---- How the website answers a program (rule 9).

    /** Whether the answer to a request is counted: to anything but a call from another service, and a file a page is made of. */
    function isWeighed(url: URL, method: string): boolean {
        return (isApi(url.pathname) || !HANDED_TO_ANYONE.test(url.pathname)) && !isCallback(method, url.pathname) && method !== "OPTIONS";
    }

    /**
     * Counts one answer of the website's. When a visitor's answers now add up to a hunt it is
     * held, and the service is told what they added up to. Returns whether that happened.
     */
    function learn(request: Request, url: URL, context: MazeContext, current: LoadedPack, who: Who, method: string, status: number, walked = 0, isChallenge = false): boolean {
        if (awaitsKnown(current, request.headers)) {
            return false;
        }
        const program = who.kind === "program";
        const on = program ? scales : people;
        // Of an ordinary visit nothing is kept. Counting begins with the first answer that turns somebody away.
        if (!program && status < 400 && !people.knows(who.visitor) && !people.knows(who.crowd)) {
            return false;
        }
        // A key may stand in the address, in a header under a name of the website's own, or in what is sent.
        const isInWhatIsSent = method === "POST" && !isSignIn(url.pathname) && !carriesSignIn(request.headers) && showsKeyIn(sentWith.get(context)?.look.beginning() ?? "");
        const isOnesOwn = isInWhatIsSent || !isNobodys(request.headers, url);
        const bare = !carriesSignIn(request.headers) && !isOnesOwn;
        const mostGiven = mostGivenTo(who, url, request.headers);
        const typed = isSignIn(url.pathname) ? (sentWith.get(context)?.look.beginning() ?? "") : "";
        const tried = typed === "" ? undefined : markOf(triedIn(request.headers.get("content-type") ?? "", typed));
        const hasKey = ["a key", "a token"].includes(showsBy(request.headers)) || (!carriesSignIn(request.headers) && isOnesOwn);
        const isSystems = hasKey && program && !hasJustSignedIn(who);
        const isProven = isSystems && given.isKnown(signInOrKey(request.headers, url));
        const asked = { method, pathname: inShort(url), bare, hasKey, isSystems, isProven, isOnAShelf: isLookedUp(url.pathname), isChallenge, signIn: signInMark(request.headers), mark: who.shows(), guess: guessMark(request.headers), isAnApps: !isRunByHand(request.headers) && !/^basic /i.test(request.headers.get("authorization") ?? ""), tried, suspect: (program && isLikeAHunter(request.headers)) || [who.visitor, program ? who.network : who.crowd].some((name) => isFromBefore(name, current)), part: !program && isPartOfAPage(request.headers) };
        if (mostGiven !== undefined && scales.answered(who.signedIn, { ...asked, mostGiven, walked }, status) === "harvest") {
            // One person's record after another, all with one sign-in: that one is held, and nobody else who comes by the same way.
            if (!isWatching(current)) {
                scales.servedAt(who.signedIn).forEach(guard);
                holdName(who.signedIn, who, HOLD_COUNTED_MS, false);
            }
            if (!isWatching(current) || current.knowsWatching) {
                const told: Told = { whole: false, query: true, who: { ...who, visitor: who.signedIn, address: "" }, held: !isWatching(current), tripped: ["harvest"], lure: false, observe: true, watch: isWatching(current) };
                const hit = tell(request, url, context, current, told, new Uint8Array(0)).catch(() => null);
                context.waitUntil?.(hit);
            }
            scales.forget(who.signedIn);
            return !isWatching(current);
        }
        // Once for the name it goes by, and once for all of its kind at its address: a hunt that is
        // spread over many names is one hunt. Many people's programs, or their browsers, come to
        // more than one person's, so what is taken together there has to be a great deal.
        const byName = who.shared ? null : on.answered(who.visitor, asked, status, who.network);
        // Forty people who follow a dead link each, from a search or a message, are no hunt. What is wrong
        // with a link is its writer's.
        const deadLink = !program && (status === 404 || status === 410) && !isApi(url.pathname) && isFromElsewhere(method, request.headers);
        const face = faces.get(who.place)?.get(who.face);
        if (face !== undefined && !deadLink && people.turnsAway(asked, status)) {
            face.turnedAway = now();
        }
        // Five customers who each look up two records that are not there are no walk through ten: taken together, a record counts as the address it is at.
        const ofAll = { ...asked, part: true };
        const together = deadLink ? null : !program ? people.answered(who.crowd, ofAll, status, who.network) : (who.address !== "" ? scales : people).answered(who.network, ofAll, status, who.network);
        // Whoever was answered as they should be has no part in what the others there were refused.
        const sign = byName ?? (on.turnsAway(asked, status) ? together : null);
        if (sign === null) {
            return false;
        }
        const of = byName !== null ? on : program && who.address === "" ? people : on;
        const itsName = byName !== null ? who.visitor : program ? who.network : who.crowd;
        const stands = of.stillAddsUp(itsName);
        if (stands?.() === false) {
            // By what is known now it was the website's doing: it was broken for some minutes, and is not any more.
            of.forget(itsName);
            return false;
        }
        const watching = isWatching(current);
        if (watching) {
            // Told once, and counted afresh: it is not held, so it would otherwise be told with every request.
            for (const name of [who.visitor, program ? who.network : who.crowd]) {
                on.forget(name);
                people.forget(name);
            }
        } else {
            const light = MADE_UP_FOR.has(sign);
            const ground = stands === null ? undefined : { of: itsName, stands, isForMissing: sign === "walked" || sign === "census", isForNames: sign === "walked" || (sign === "census" && isShownToAll(url.pathname)), shown: of.shownBy(itsName) };
            hold(who, HOLD_COUNTED_MS, light, ground);
            if (byName === null) {
                // It took everything of its kind at this address to add up, so that is what is held.
                holdName(program ? who.network : who.crowd, who, program ? HOLD_NEARBY_MS : HOLD_COUNTED_MS, true, ground);
            }
            // It is counted afresh from here on. Others at that address may go on, and each of their requests would come to the same once more.
            of.forget(itsName);
            if (byName !== null && !program) {
                // What one person is held for by the name of their browser counts against nobody beside them: the next in that office who follows one dead link did nothing.
                people.forget(who.crowd);
            }
        }
        if (!watching || current.knowsWatching) {
            const told: Told = { whole: false, query: true, who: namedTo(who, true), held: !watching, tripped: [sign], lure: false, observe: true, watch: watching };
            const hit = tell(request, url, context, current, told, new Uint8Array(0)).catch(() => null);
            context.waitUntil?.(hit);
        }
        return !watching;
    }

    /** Under which names the service passes on that a visitor is held: nobody's, where they are several people's. What is counted against a browser is held against that browser alone. */
    const namedTo = (who: Who | null, counted = false): Who | null =>
        who === null || who.shared ? null : isSomebodys(who) ? { ...who, visitor: who.signedIn, address: "" } : counted && who.kind !== "program" ? { ...who, address: "" } : who;

    /**
     * A request for one of the website's own addresses, with nothing in what it sent. Where the
     * platform tells the plugin how the website answered, the request goes on as it is. Where it
     * does not, a request whose answer may be news (worth.ts) is sent on through the plugin: once, and
     * as it came. Where that cannot be had, the website is asked what an outsider is answered at a page,
     * once a program roams. A person's browser waits for nothing: what an outsider is answered at a page is
     * asked behind its back, once it opens many. Under its API the website is never asked beside its
     * visitor's own request: what is there may do something every time. And what is sent to the website to
     * change something is never touched: an order must neither be cut off nor come in twice. Only a sign-in
     * is, which can be neither.
     */
    async function weigh(request: Request, url: URL, context: MazeContext, current: LoadedPack, who: Who | null, method: string, offer: Offer | null, due: Due | null): Promise<Response | null> {
        const signsIn = method === "POST" && isSignIn(url.pathname);
        const { through } = context;
        if (context.answers === true && (due === null || through === undefined)) {
            if (offer !== null) {
                offers.set(context, offer);
            }
            if (due !== null) {
                looks.set(context, Object.assign(due.look, { isSample: due.isSample }));
            }
            return null;
        }
        const one: Passing | null = who === null ? null : { pathname: url.pathname, isProgram: who.kind === "program", bare: !carriesSignIn(request.headers), signsIn, mostGiven: mostGivenTo(who, url, request.headers), walker: who.signedIn || who.visitor, visitor: who.visitor, crowd: who.crowd, network: who.network, shared: who.shared };
        /** Notes what the website answered, whatever else happens. Counting is not worth an answer. */
        const learned = (status: number): boolean => {
            try {
                if (one !== null) {
                    worth.seen(one, status);
                }
                if (who !== null) {
                    noteUse(who, url, method, request.headers, status);
                }
                return who !== null && learn(request, url, context, current, who, method, status, one === null ? 0 : worth.walked(one));
            } catch {
                return false;
            }
        };
        if (offer !== null) {
            return weighOffer(url, context, method, offer, due, learned);
        }
        // What is sent to the website goes there by itself. And where every answer that is seen costs a request more, one more of
        // an address that nothing speaks against is not looked at for its own sake.
        const isDue = due !== null && method === "GET" && !(due.isSample && context.answers !== true);
        const counts = isWeighed(url, method) && (method === "GET" || method === "HEAD" || (signsIn && through !== undefined));
        if (through === undefined || !(isDue || (one !== null && counts && worth.seeing(one)))) {
            if (who !== null) {
                noteUse(who, url, method, request.headers);
                noteGiven(who, url, method);
            }
            return who !== null && one !== null && counts && (!one.isProgram || through === undefined) ? weighPage(request, url, context, who, one, method, learned) : null;
        }
        const shown = now() < noThroughUntil ? null : await sentThrough(through);
        if (shown === null) {
            return null;
        }
        // From here on the website has answered this request: its answer is what goes back, or what is said in its place.
        const looked = due === null ? null : lookedAt(shown, due.look).catch(() => null);
        if (looked !== null && due?.isSample === true) {
            // It is only to be known what it says: nobody waits for that.
            context.waitUntil?.(looked);
        }
        const instead = due?.isSample === true ? null : await looked;
        if (instead !== null) {
            dropped(shown.body);
            return instead;
        }
        learned(shown.status);
        if (who !== null) {
            noteGiven(who, url, method, shown.status, shown.headers.get("content-type") ?? "");
        }
        return handedOn(shown, context, method);
    }

    /** The same for a page, whose answer is not seen: once somebody opens many, the website is asked what an outsider is answered there. */
    async function weighPage(request: Request, url: URL, context: MazeContext, who: Who, one: Passing, method: string, learned: (status: number) => boolean): Promise<Response | null> {
        // Without its query an address may say something else than it was asked, and what is only loaded is a page that a link
        // leads to: it is fetched before anybody wants it.
        const name = who.shared ? who.crowd : who.visitor;
        const isNamedAsOne = !one.signsIn && one.bare && !isApi(url.pathname) && url.search === "" && isPlainlyNamed(url.pathname);
        const asksItself = one.isProgram || isNavigation(request.headers);
        if (isNamedAsOne && asksItself && (one.isProgram ? scales.roams(name, inShort(url), ROAMING) : people.roams(name, inShort(url), ROAMING_IN_A_BROWSER))) {
            const status = outsidersStatus(url.pathname, context, one.isProgram ? mayAsk : mayAskForPeople);
            if (one.isProgram) {
                // It may be held from this request on: this one, too, gets only what a stranger gets then.
                const said = await status;
                return said !== null && learned(said) ? answerHeld(context, url, method, request, who, false) : null;
            }
            const later = status.then((said) => said !== null && learned(said));
            context.waitUntil?.(later.catch(() => undefined));
        }
        return null;
    }

    /** The website's answer to a request that went through the plugin, on its way back. */
    function handedOn(shown: Response, context: MazeContext, method: string): Response | null {
        if (isFixed(shown) && context.hasProxy !== true) {
            // Next.js has this one lying ready, and nothing of the website's runs for it: it hands it out itself, as it does to anybody.
            dropped(shown.body);
            return null;
        }
        return passedBack(shown, method);
    }

    /**
     * The same for an address under the website's API that is named like something worth stealing, where nobody
     * knows whether anything is there. The request goes on through the plugin, once: where the website has
     * nothing, the maze answers in its place. Where the plugin cannot send it on, the website answers and that is all.
     */
    async function weighOffer(url: URL, context: MazeContext, method: string, offer: Offer, due: Due | null, learned: (status: number) => boolean): Promise<Response | null> {
        const shown = context.through === undefined || now() < noThroughUntil ? null : await sentThrough(context.through);
        if (shown === null) {
            return null;
        }
        noteSaid(url.pathname, shown.status);
        if (isNothing(shown.status)) {
            dropped(shown.body);
            return offer.theMazes();
        }
        // It is there, and named like something worth stealing: what it says is looked at all the more.
        const instead = due === null ? null : await lookedAt(shown, due.look);
        if (instead !== null) {
            dropped(shown.body);
            return instead;
        }
        learned(shown.status);
        return passedBack(shown, method);
    }

    /**
     * Sends a request on to the website itself and gives its answer, or null when the request did
     * not get there: no answer, or one that is not the website's own (a network in front of it
     * asking who is there). It then goes the usual way, and so do the next ones for a while.
     */
    async function sentThrough(through: () => Promise<Response | null>): Promise<Response | null> {
        let shown: Response | null = null;
        try {
            shown = await through();
        } catch {
            shown = null;
        }
        if (shown === null || isBetween(shown)) {
            dropped(shown?.body);
            // One may get lost on its way. After more in a row it is left alone for longer and longer.
            noThroughUntil = now() + Math.min(LOST_ONCE_MS * 4 ** lost, 10 * CANNOT_ASK_FOR_MS);
            lost++;
            return null;
        }
        lost = 0;
        return shown;
    }

    /** The names this website was asked by. */
    const namesOf = (url: URL, headers: Headers): string[] => [url.host, headers.get("host") ?? "", headers.get("x-forwarded-host") ?? ""];

    async function answered(request: Request, context: MazeContext, status: number, cookies: string[] = [], isChallenge = false, type = ""): Promise<void> {
        try {
            const current = pack;
            if (current === null || !isHunting(current) || keptFrom.has(context)) {
                return;
            }
            const url = new URL(request.url);
            const method = (context.method ?? request.method).toUpperCase();
            const offer = offers.get(context);
            if (offer !== undefined) {
                noteSaid(url.pathname, status);
                if (isNothing(status)) {
                    offer.noted();
                    return;
                }
            }
            // Whatever the handler leaves alone is left alone here too.
            if (
                isNever(url.pathname) ||
                carriesCookie(request.headers.get("cookie"), sessionCookies) ||
                request.headers.get(ASK_HEADER) === (await askToken()) ||
                request.headers.get(TEST_HEADER) === (await testToken()) ||
                !isWeighed(url, method) ||
                inArea(current, url.pathname) ||
                current.addresses.has(url.pathname)
            ) {
                return;
            }
            const { clientIp: ip, vouched } = visitorOf(request, context, current);
            if ((ip !== "" && !isPublicAddress(ip)) || isSearchEngine(ip, vouched)) {
                return;
            }
            view.note(method, url.pathname, status, request.headers);
            const who = await whoIs(ip, request.headers, url, vouched, isAnothersDoing(request.headers, namesOf(url, request.headers)));
            if (who === null) {
                return;
            }
            if (!isWatching(current) && isOver(who)) {
                letIn(request, url, context, current, who, true);
            }
            if (!isWatching(current) && isHeld(who, current, method, url.pathname)) {
                noteGiven(who, url, method, status, type);
                if (comingBack.has(context)) {
                    cameBack(request, url, context, current, who, status);
                    if (status === 401) {
                        // One made-up sign-in after the other is guessing, also of somebody who is held.
                        learn(request, url, context, current, who, method, status, 0, isChallenge);
                    }
                    return;
                }
                if (goingOn.has(context)) {
                    learn(request, url, context, current, who, method, status, 0, isChallenge);
                    return;
                }
                // What a held visitor sends only gets here where it is held lightly and may still sign in.
                if (method !== "GET" && method !== "HEAD" && isHeldLightly(who, current) && isSignedInBy(url.pathname, status, cookies)) {
                    letIn(request, url, context, current, who);
                }
                return;
            }
            if (!theirOwn.has(context)) {
                noteUse(who, url, method, request.headers, status);
            }
            noteGiven(who, url, method, status, type);
            learn(request, url, context, current, who, method, status, 0, isChallenge);
        } catch {
            // Whatever goes wrong here, the site itself must keep working.
        }
    }

    async function instead(request: Request, context: MazeContext, status: number): Promise<Response | null> {
        const offer = offers.get(context);
        if (offer === undefined || !isNothing(status)) {
            return null;
        }
        offers.delete(context);
        try {
            noteSaid(new URL(request.url).pathname, status);
            return await offer.theMazes();
        } catch {
            return null;
        }
    }

    async function handle(request: Request, context: MazeContext = {}): Promise<Response | null> {
        const noted: Noted = { who: null, held: false };
        let answer: Response | null;
        try {
            answer = await decide(request, context, noted);
        } catch (error) {
            if (noted.held) {
                // Whatever went wrong, it is not answered as anybody else would be.
                return busy();
            }
            throw error;
        }
        // Whatever goes out to a visitor that is held for something it did carries its mark.
        const since = answer === null || pack === null ? null : heldSince(noted.who, pack);
        return answer === null || since === null || noted.who === null ? answer : marking(answer, request, noted.who, since);
    }

    /** What becomes of one request. noted is told who it is from, once that is known. */
    async function decide(request: Request, context: MazeContext, noted: Noted): Promise<Response | null> {
        const url = new URL(request.url);
        const method = (context.method ?? request.method).toUpperCase();
        const { path: checkPath, text: checkText } = await siteCheck();
        if (method === "GET" && url.pathname === checkPath) {
            packSoon(context);
            const headers = new Headers({ "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
            const asked = request.headers.get(FRONT_HEADER);
            if (asked !== null && request.headers.get(ASK_HEADER) === (await askToken())) {
                headers.set(FRONT_HEADER, frontSeen(asked, request.headers, context));
                // Whether this word gets as far as the service says whether anything on the way goes by it (view.ts, keepOut).
                headers.set(ACCEL_HEADER, "1");
                headers.set("x-accel-expires", "0");
            }
            return new Response(checkText, { headers });
        }

        // The maze service asking which addresses this website really has: the website answers
        // for itself, and nothing is handed anywhere.
        if (request.headers.has(ASK_HEADER) && request.headers.get(ASK_HEADER) === (await askToken())) {
            return null;
        }

        // Whether this address reaches the plugin is answered everywhere, and also where the owner said to leave it alone.
        if (request.headers.has(DOOR_HEADER) && request.headers.get(DOOR_HEADER) === (await askToken())) {
            return new Response(null, { status: 204, headers: { [DOOR_HEADER]: isNever(url.pathname) ? "left-out" : "here", "cache-control": "no-store" } });
        }

        // What the owner listed is never handed over, whatever the service's list says (rule 4).
        if (isNever(url.pathname) || carriesCookie(request.headers.get("cookie"), sessionCookies)) {
            return null;
        }

        // A visitor never waits for the maze service. A plugin that has just started has no
        // list yet: it fetches one behind the visitor's back, and holds back for it only what
        // no visitor asks for.
        const fetching = currentPack();
        const waits = isListOnItsWay() && ((await worthWaitingFor(url.pathname, method, context.target ?? url.pathname + url.search, request.headers)) || (await signsSent(request, url.pathname, context, method)).length > 0);
        untilFetched(context);
        // Whoever does not wait goes by what there is: once the service could not be had, that is what the plugin knows by itself.
        const current = isWithoutList() && !waits ? pack : await fetching;
        if (current === null) {
            return null;
        }
        // The owner's own check is shown the maze even while the site only watches, and is never held.
        const isTest = request.headers.get(TEST_HEADER) === (await testToken());
        const hunting = isHunting(current);
        const watching = isWatching(current);
        // A page on another website can make a visitor's browser ask for anything at all, and the
        // browser says when that is so. What is asked for then is held apart from what the visitor asks for.
        const anothersDoing = isAnothersDoing(request.headers, namesOf(url, request.headers));
        // A link a person opened from a message is whoever wrote the message's doing, until there are too many of them.
        const opened = isOpenedLink(method, request.headers);
        const { clientIp: ip, vouched } = visitorOf(request, context, current);
        // A search engine is shown this website as it is, whatever it asks for (rule 12).
        if (!isTest && isSearchEngine(ip, vouched)) {
            return null;
        }
        const isOwn = !isTest && isOurOwn(request, context);
        const isNew = !named.has(nameKey(ip, request.headers));
        const who = hunting && !isTest ? await whoIs(ip, request.headers, url, vouched, anothersDoing) : null;
        // While the website only watches, nobody is held, whoever the service's list names.
        if (!watching && who !== null && isOver(who)) {
            letIn(request, url, context, current, who, true);
        }
        const held = !watching && who !== null && isHeld(who, current, method, url.pathname);
        noted.who = watching ? null : who;
        noted.held = held;
        /** Whether it was held before this request, for something it did itself. */
        const earlier = held && heldSince(who, current) !== null;
        const target = context.target ?? url.pathname + url.search;
        // Whether somebody else may be behind this request, so that it is held against nobody: a
        // person's browser asks for what a message, a review or another website tells it to. It is
        // asked once, and only of a request that asked for something of the maze's or showed a
        // sign, because it is counted by that.
        // And what a program sends may be somebody else's as well: the server of a website passes on what its visitors
        // typed, all of them under the one name of that server. One with a sign-in that the website goes by may be a partner's
        // system, with a word in it that looks like a trick. Each such request is refused, and only the third says who it is.
        // A payment service calls the website with what a customer wrote. Such a call is refused too, and never held against the service.
        const notItsOwn = (found: Found[]) => {
            const about = () => aboutOf(found, opened, url.pathname, target);
            return (
                (found.length > 0 && isCallback(method, url.pathname) && found.every((entry) => entry.isSent === true)) ||
                (who === null ? anothersDoing || opened : who.shared || ((who.kind !== "program" || isPassedOn(found) || given.isKnown(signInMark(request.headers)) || isSomebodys(who)) && (isOnlyHandedOn(who, found, about) || !strikesUp(who, about()))))
            );
        };

        // Inside the hidden area the whole request is handed over. A single address is handed
        // over as a server's log would hold it, and only once it is known to be the maze's.
        const whole = inArea(current, url.pathname);
        // A Mac's Finder looks for "/.DS_Store" in every folder it opens. What a file server is asked in its own words is no bait, unless its name is one that only the maze gives out.
        const listedAs = current.addresses.get(url.pathname);
        const belief = whole ? "marked" : listedAs === "marked" || ASKS_LIKE_A_VISITOR.has(method) ? listedAs : undefined;
        // While something is held somewhere another copy may have caught this one a moment ago, by another name.
        const isBusy = isNew && (holds.size > 0 || current.heldElsewhere.size > 0);
        if (who?.kind === "program" && !held && now() - askedAt > (isBusy ? RECENT_MS : RECENT_ENOUGH_MS) && pack !== null) {
            // Nobody waits for that: from its next request on it is known here too.
            pack.freshUntil = 0;
            void currentPack().catch(() => null);
            untilFetched(context);
        }
        // Whether the website has something at an address it is asked plainly. Many an address is only there
        // for what is sent to it, or with a query of its own, a payment say: to anybody who is not
        // held already, what is asked for in another way is the website's. And as long as it is not known who
        // the search engines are, anybody may be one.
        // And what a person's browser only loads, one of the website's own pages asked for: it may look
        // for something that is not there every time.
        const asksItself = isNavigation(request.headers) || (who === null ? !isFromBrowser(request.headers) : who.kind === "program");
        const plainly = held || ((method === "GET" || method === "HEAD") && url.search === "" && asksItself && !awaitsKnown(current));
        // What a website has under its API may do something when it is asked, such as send the month's invoices. On account
        // of somebody who is not held it is never asked for that beside their own request: its answer to that one says it.
        // And a website can hide from outsiders what it has: that it told one there is nothing says nothing to whoever may be signed in.
        const isInsider = !held && (carriesSignIn(request.headers) || keyMark(request.headers, queryOf(url)) !== undefined);
        const mayAskFirst = held || !(isInsider || isApi(url.pathname));
        const isKnownEmpty = () => !isInsider && whatIsThere(url.pathname) === "nothing";
        const isListed = belief === "ask" && plainly && !isAskedForByItself(url.pathname);
        let mine = belief !== undefined && (belief !== "ask" || (isListed && (mayAskFirst ? await nothingThere(url.pathname, context) : isKnownEmpty())));
        // Whoever asks for a number, and not for the website's name, goes through all numbers there are. What looks like
        // a leak would be written down there under the company's address, in maps of the internet and in reports to its owner.
        const byNumber = !held && isByNumber(request.headers.get("host") ?? url.host);
        // An address named like something worth stealing, where the website has nothing: the
        // maze's too. A visitor that may be signed in is left alone, because a website can hide
        // what it has from outsiders. And what it told a visitor is not there stays so for that one.
        const told404 = who === null ? "" : `${who.visitor} ${url.pathname}`;
        const isNamedSo = !mine && hunting && plainly && !byNumber && isLure(url.pathname) && !isLookedUp(url.pathname) && !isInsider && !((toldNothing.get(told404) ?? 0) > now());
        const lure = isNamedSo && (mayAskFirst ? await nothingThere(url.pathname, context, mayAsk) : isKnownEmpty());
        mine = (mine || lure) && !byNumber;
        const isUnknown = (isListed || isNamedSo) && !mine && !byNumber && !mayAskFirst && (isInsider || whatIsThere(url.pathname) === null);

        /** What the maze says at an address of its own. */
        const theMazes = async (lure: boolean): Promise<Response | null> => {
            // A list from a service older than this plugin may still say the maze's own addresses are only noted, not answered.
            const onlyNoted = current.mode !== "active" && !isTest;
            const body = whole ? (context.body ?? (await readBody(request, BODY_LIMIT))) : new Uint8Array(0);
            const anothers = notItsOwn([]);
            // Where the maze has nothing to say the website does: to whoever comes for this as to any stranger, and not to all it brought.
            noted.held ||= hunting && !watching && !isTest && !isOwn;
            const theWebsites = () => (noted.held ? answerHeld(context, url, method, request, who, earlier) : null);
            const told: Told = { whole, query: whole || lure, who: anothers && !held ? null : namedTo(who), held, tripped: ["bait"], lure, observe: onlyNoted, watch: watching };
            if (onlyNoted) {
                // Watching: the hit is recorded, and the site answers as it always would.
                const hit = tell(request, url, context, current, told, body).catch(() => null);
                if (context.waitUntil) {
                    context.waitUntil(hit);
                } else {
                    await hit;
                }
                return null;
            }
            // Asking for one of the maze's addresses is a sign by itself. A name that is only like something worth
            // stealing may be one that an app was made to ask for, years ago: whoever signs in after that is let go.
            if (who !== null && !anothers && !watching) {
                holdForAsking(who, lure);
                if (lure) {
                    noteGiven(who, url, method, 404);
                } else {
                    rememberTool(request.headers);
                }
            }
            let reply: MazeReply = {};
            try {
                const response = await tell(request, url, context, current, told, body);
                reply = response?.ok === true ? await replyIn(response) : {};
            } catch {
                // What cannot be read says nothing.
            }
            if (reply.free === true) {
                // The owner's own scanner sees the website as it is.
                if (who !== null) {
                    letGo(who);
                }
                noted.held = false;
            }
            return reply.pass === true || typeof reply.status !== "number" ? theWebsites() : answerFrom(reply, current, method, belief === "marked", request, who === null ? !isShapedLikeABrowsers(request.headers) : who.kind === "program");
        };
        if (mine) {
            return theMazes(lure);
        }

        // One of the website's own addresses. Unless the hunt is on, that is the end of it: the
        // website answers. A visitor that cannot be told from others is never held, but a
        // request of its that shows a sure sign still gets only what a stranger gets.
        // What comes from inside for certain is never judged: a firewall that reports a trick has to name it, and so has whoever looks one up.
        if (!hunting || (isOwn && current.knowsFront)) {
            return null;
        }
        const asked = { method, target, headers: request.headers, isOwn };
        let found = signsOf(asked);
        if (who !== null && found.length > 0 && readsData(who)) {
            found = inTheThingsName(found, asked);
        }
        const lately = who !== null && !found.some(isSure) ? handsOn.get(who.visitor) : undefined;
        const said = lately !== undefined && lately.until > now() ? moreThanWords(url) : undefined;
        if (lately !== undefined && said !== undefined) {
            found.push({ sign: lately.sign, about: said, isPassedOn: true });
        }
        const goesOn = who !== null && held && isFrontEnd(who, current, url, method);
        if (isLookedUp(url.pathname) || goesOn) {
            // A thing that is called "private", or that somebody asked the website's front end for by that name, is no place for staff.
            found = found.filter((entry) => entry.sign !== "bare-admin");
        }
        if (current.isAlone === true && !isOwn && ASKS_LIKE_A_VISITOR.has(method) && SECRET_FILE.test(url.pathname)) {
            // There is no maze to answer that. Nobody asks for it but to look for a way in.
            found.push({ sign: "bait" });
        }
        if (await carriesTaken(request.headers, url, current, who)) {
            found.push({ sign: "stolen" });
        }
        // It was held under another address or name (rule 15). A mark is its own, and nobody else's doing.
        let marked = held ? null : await markedAt(request.headers);
        if (marked !== null && who !== null && hasSpread(marked, who)) {
            marked = null;
        }
        if (marked !== null) {
            found.push({ sign: "marked" });
        }
        if (who !== null) {
            const from = who;
            found = found.filter((entry) => entry.header === undefined || !isPlumbing(entry.header, from));
        }
        /** What comes of a sign that only stands in the rest of what is sent: the website is given no more of it, and whoever sends it is held. Gives whether that is so. */
        const isCaughtLater = (later: Found[]): boolean => {
            const signs = later.filter((entry) => !rules().off.has(entry.sign) && isSure(entry));
            if (signs.length === 0) {
                return false;
            }
            const anothers = notItsOwn(signs);
            if (!watching) {
                guard(shapeOf(url.pathname).shape);
                if (who !== null && !anothers) {
                    const isLight = who.kind === "program" && isPassedOn(signs);
                    hold(who, isLight ? HOLD_COUNTED_MS : undefined, isLight);
                    rememberTool(request.headers);
                }
            }
            if (!watching || current.knowsWatching) {
                const told: Told = { whole: false, query: true, who: anothers ? null : namedTo(who), held: !watching, tripped: [...new Set(signs.map((entry) => entry.sign))], lure: false, observe: true, watch: watching, sent: true };
                const hit = tell(request, url, context, current, told, new Uint8Array(0)).catch(() => null);
                context.waitUntil?.(hit);
            }
            return !watching;
        };
        const maySignIn = who !== null && mayBeSignIn(method, url.pathname, request.headers) && isHeldLightly(who, current);
        if (!found.some(isSure) && (!held || maySignIn || goesOn)) {
            // Only where it may get to the website: what a held visitor sends does not.
            const inSent = await signsSent(request, url.pathname, context, method);
            found.push(...inSent);
            const sent = sentWith.get(context);
            if (inSent.length === 0 && sent !== undefined && !sent.isDone) {
                followed.set(context, followWith(sent, isCaughtLater));
            }
        }
        found = found.filter((entry) => !rules().off.has(entry.sign));
        const odd = found.filter((entry) => !isSure(entry));
        // What is odd in a link is its writer's too: an opened link is one thing, not a sign
        // each. Until the third, somebody else is behind it; the third is the visitor's own.
        const anothers = found.length > 0 && marked === null && notItsOwn(found);
        // And the third thing that a program hands on is its own as well.
        const third = (opened || (who?.kind === "program" && isPassedOn(found))) && !anothers && found.some((entry) => entry.header === undefined);
        const enough = () => who !== null && !anothers && odd.length > 0 && (addsUp(who, odd, url.pathname) || isLikeAHunter(request.headers));
        const caught = found.some(isSure) || third || enough();
        if (!held && !caught) {
            if (isOwn) {
                return null;
            }
            // Nothing in what it sent. How the website answers it is counted (rule 9).
            const offer: Offer | null = !isUnknown
                ? null
                : {
                      theMazes: () => theMazes(isNamedSo),
                      // The website's own answer has gone out. Asking for this is a sign all the same, and what is said of the address stays so.
                      noted: () => {
                          const anothers = notItsOwn([]);
                          if (who !== null) {
                              remember(toldNothing, told404, now() + HOLD_MS);
                              if (!anothers && !watching) {
                                  holdForAsking(who, isNamedSo);
                                  if (!isNamedSo) {
                                      rememberTool(request.headers);
                                  }
                              }
                          }
                          if (!watching || current.knowsWatching) {
                              const seen: Told = { whole: false, query: isNamedSo, who: anothers ? null : namedTo(who), held: false, tripped: ["bait"], lure: isNamedSo, observe: true, watch: watching };
                              const hit = tell(request, url, context, current, seen, new Uint8Array(0)).catch(() => null);
                              context.waitUntil?.(hit);
                          }
                      },
                  };
            const due = lookFor(request, url, context, current, who, method);
            return who === null && offer === null && due === null ? null : weigh(request, url, context, current, who, method, offer, due);
        }
        const tripped = [...new Set(found.map((entry) => entry.sign))];
        const sent = found.length > 0 && found.every((entry) => entry.isSent === true);
        const nothing = new Uint8Array(0);
        if (watching) {
            // Watched, not held (rule 10): the service is told what was seen, and the website answers as it would have.
            if (current.knowsWatching) {
                const seen: Told = { whole: false, query: true, who: anothers ? null : namedTo(who), held: false, tripped, lure: false, observe: true, watch: true, sent };
                const hit = tell(request, url, context, current, seen, nothing).catch(() => null);
                if (context.waitUntil) {
                    context.waitUntil(hit);
                } else {
                    await hit;
                }
            }
            return null;
        }
        // Held only for what the website refused it, and this may be its sign-in: that is the
        // website's to judge. If it is right, the visitor is let go (rule 7).
        if (who !== null && !caught && found.length === 0 && maySignIn && mayTry(who)) {
            // What is no sign-in after all may be a question: what it is given for that is looked at like anybody's.
            const due = lookFor(request, url, context, current, who, method);
            if (context.answers === true || context.through === undefined) {
                if (context.answers === true && due !== null) {
                    looks.set(context, due.look);
                }
                return null;
            }
            const shown = await sentThrough(context.through);
            if (shown !== null) {
                if (isSignedInBy(url.pathname, shown.status, cookiesIn(shown.headers))) {
                    letIn(request, url, context, current, who);
                }
                const instead = due === null ? null : await lookedAt(shown, due.look);
                if (instead !== null) {
                    dropped(shown.body);
                    return instead;
                }
                return passedBack(shown, method);
            }
        }
        // The same where it shows a sign-in at an address that the website gives no stranger anything at. Whether that sign-in is right the website says with this very
        // answer, and nobody gets anything by it who could not have had it. So whoever works there is let go before they notice, and so is a system with a key of its own.
        // One whose key the website is known to take may send something as well: it asks what is there, and puts in the rest.
        const mayGoOn = who !== null && held && !caught && found.length === 0 && mayComeBack(who, current, request.headers, url);
        const isRight = who?.kind === "program" && given.isKnown(signInOrKey(request.headers, url));
        const { most, atOnceMs } = COMES_BACK[who?.kind === "program" ? "program" : "person"];
        // Thirty colleagues with the very same browser are thirty, by what each of them shows.
        const comesBackAs = who?.kind === "program" ? who.visitor : `${who?.visitor} ${who?.shows()}`;
        if (who !== null && mayGoOn && (isRight || ((method === "GET" || method === "HEAD") && (await isClosed(url, context)))) && isStillRoom(comebacks, comesBackAs, most, atOnceMs)) {
            if (context.answers === true) {
                comingBack.add(context);
                return null;
            }
            const shown = context.through === undefined ? null : await sentThrough(context.through);
            if (shown !== null) {
                cameBack(request, url, context, current, who, shown.status);
                return passedBack(shown, method);
            }
        }
        if (goesOn && !caught && found.length === 0) {
            // Nothing in what it sent. What it is given is looked at like anybody's who is not signed in, and it is given no mark.
            Object.assign(noted, { held: false, who: null });
            goingOn.add(context);
            return weigh(request, url, context, current, null, method, null, lookFor(request, url, context, current, who, method));
        }
        noted.held = true;
        guard(shapeOf(url.pathname).shape);
        // A held visitor's every sign holds it anew.
        if (who !== null && !anothers && (caught || found.length > 0)) {
            const itself = found.some((entry) => entry.sign !== "marked");
            if (itself || marked === null) {
                const isLight = who.kind === "program" && isPassedOn(found);
                if (who.kind === "program" && isHeldLightly(who, current) && found.every((entry) => entry.sign === "bare-admin")) {
                    // It asked for a place for staff by its name, and that is all that it did.
                    holdForAsking(who, true);
                } else {
                    hold(who, isLight ? HOLD_COUNTED_MS : undefined, isLight);
                }
            } else if (who.kind === "program") {
                // Known again by its mark alone, it is held for what is left of its day, and no longer. A person's
                // browser shows the mark every time: nobody beside them is held for that.
                hold(who, marked + HOLD_MS - now());
            }
            if (itself) {
                rememberTool(request.headers);
            }
        }
        const told: Told = { whole: false, query: true, who: anothers && !held ? null : namedTo(who), held: true, tripped, lure: false, observe: true, sent };

        // What the website was built into, it still hands to this visitor itself. Nothing else that
        // only ends like a file: many a website answers there with the page of the address before it.
        if ((method === "GET" || method === "HEAD") && found.length === 0 && BUILT_FILES.test(url.pathname)) {
            return null;
        }
        // The service is told, and waited for by nobody: the website, or this plugin, says all there is to say.
        let isOwners = false;
        const hit = tell(request, url, context, current, told, nothing)
            .then(async (response) => {
                if (response?.ok && (await replyIn(response)).free === true) {
                    isOwners = true;
                    if (who !== null) {
                        letGo(who);
                    }
                }
            })
            .catch(() => undefined);
        if (context.waitUntil && !request.headers.has(SCANNER_HEADER)) {
            context.waitUntil(hit);
        } else {
            await hit;
        }
        // The owner's own scanner sees the website as it is.
        if (isOwners) {
            return null;
        }
        const answer = await answerHeld(context, url, method, request, who, earlier);
        const website = originOf(answer)?.shown;
        if (who !== null && !caught && website !== undefined) {
            // What is shown in the place of something that was refused is what the website says to whoever only looks.
            noteGiven(who, url, "GET", website.status, website.headers.get("content-type") ?? "");
        }
        return answer;
    }

    async function robots(original: string, robotsOptions: { everything?: boolean } = {}): Promise<string> {
        return withRules(original, await robotsEntrances(robotsOptions.everything === true));
    }

    async function robotsEntrances(everything: boolean): Promise<string[]> {
        const current = await currentPack();
        if (current === null) {
            return [];
        }
        // What stands in a page is not said here as well: nothing names the same thing in two places.
        if (!everything || current.advertise.robots.length > 0) {
            return current.advertise.robots;
        }
        const fromComments = current.advertise.comments.map(addressIn).filter((path) => path !== "");
        return [...current.advertise.robots, ...current.advertise.links, ...fromComments];
    }

    async function hasRobotsEntrances(): Promise<boolean> {
        return (await robotsEntrances(true)).length > 0;
    }

    async function tunnelsHtml({ waits = false }: { waits?: boolean } = {}): Promise<string> {
        const fetching = currentPack();
        if (!waits && isWithoutList()) {
            void fetching.catch(() => null);
            return "";
        }
        const current = await fetching;
        if (current === null) {
            return "";
        }
        return leftBehind(await pageDigest(), current.advertise.links, current.advertise.comments);
    }

    const isInner = async (headers: Headers) => headers.has(INNER_HEADER) && isInnerToken(siteKey, headers.get(INNER_HEADER), now());

    return { handle, matches, inside, robots, hasRobotsEntrances, tunnelsHtml, innerToken, isInner, instead, lookAt: (context) => looks.get(context) ?? null, follow: (context) => followed.get(context) ?? null, answered, passedBy };
}

/** What of the things ordinary visitors do a set of rules takes for a hunt. Newer rules are only used when it is null (rules.ts). */
function* takesForAHunt(goBy: Rules): Steps {
    return (yield* huntInOrdinarySteps(goBy)) ?? (yield* huntInOrdinarySentSteps(goBy));
}

/**
 * A robots.txt with a few more addresses that nobody is to go to, the way whoever wrote it would add
 * them: under what it says to everybody, after the last line of that. Where it says nothing to
 * everybody, that is added at its end. An address that is in it already is not named twice.
 */
export function withRules(original: string, paths: string[]): string {
    const lines = original.split(/\r?\n/);
    const newline = original.includes("\r\n") ? "\r\n" : "\n";
    const isRule = /^\s*(?:dis)?allow\s*:/i;
    const has = new Set(lines.filter((line) => isRule.test(line)).map((line) => line.replace(/^[^:]*:/, "").split("#")[0].trim()));
    const added = paths.filter((path) => !has.has(path)).map((path) => `Disallow: ${path}`);
    if (added.length === 0) {
        return original;
    }
    let [last, isForAll, isNaming] = [-1, false, false];
    for (const [at, line] of lines.entries()) {
        const named = /^\s*user-agent\s*:\s*([^#]*)/i.exec(line)?.[1].trim();
        if (named !== undefined) {
            // Several names in a row are told the same.
            isForAll = named === "*" || (isNaming && isForAll);
            isNaming = true;
            last = isForAll && last < 0 ? at : last;
        } else if (isRule.test(line)) {
            isNaming = false;
            last = isForAll ? at : last;
        }
    }
    if (last < 0) {
        const base = original.trimEnd();
        return [...(base === "" ? [] : [base, ""]), "User-agent: *", ...added, ""].join(newline);
    }
    lines.splice(last + 1, 0, ...added);
    const text = lines.join(newline);
    return text.endsWith("\n") ? text : text + newline;
}

/** An address the way the plugin names it to the service: with a mark in the place of a record. */
const PLACE = /^\/[\w.~%@:+,#\/-]{0,300}$/;
const MOST_PLACES = 300;

/** What the service says of the website's addresses, as far as it is said the way the plugin says it. Null from one that knows nothing of them. */
function handedFrom(said: Pack["doors"]): Handed | null {
    if (said === null || typeof said !== "object") {
        return null;
    }
    const named = (list: unknown, looksLike: RegExp) => new Set((Array.isArray(list) ? list : []).filter((one): one is string => typeof one === "string" && looksLike.test(one)).slice(0, MOST_PLACES));
    return { open: named(said.open, PLACE), shut: named(said.shut, PLACE), leaky: named(said.leaky, PLACE), fresh: named(said.fresh, PLACE), used: named(said.used, PLACE), guarded: named(said.guarded, PLACE), callers: named(said.callers, NAME), relays: named(said.relays, NAME), knows: said.knows === true, settled: said.settled === true, knowsOver: typeof said.settled === "boolean" };
}

/** What the service answered, whatever it is: nothing in particular, where it is no answer to go by. */
async function replyIn(response: Response): Promise<MazeReply> {
    const said: unknown = await response.json();
    return said !== null && typeof said === "object" ? said : {};
}

/** Whether an answer of this kind can have nothing in it. */
const hasNoBody = (status: number) => [101, 204, 205, 304].includes(status);

/** Whether a status says that nothing is there. */
const isNothing = (status: number): boolean => status === 404 || status === 410;

/** Whether a website is asked for by its network address, and not by a name. On one's own machine that is how one tries it out. */
const isByNumber = (host: string): boolean => isPublicAddress(host.replace(/:\d{1,5}$/, "").replace(/^\[|\]$/g, ""));

/** Where people sign in or have something of their own, by the first part of its address. */
const BEHIND_A_DOOR = /^(?:log-?in|sign-?(?:in|up)|register|auth|account|admin|dashboard|portal|profile|settings|checkout|orders|billing|users?|members?|staff|panel|app|my)$/;
const PART_OF_ADDRESS = /^[a-z][a-z0-9_-]{0,39}$/;

/** The part of a website an address is in, where it is one that a hunter would want: a part of its API, or a page behind a door. "" for any other. */
export function doorOf(pathname: string): string {
    const [, first = "", second = ""] = pathname.toLowerCase().split("/");
    if (!PART_OF_ADDRESS.test(first) || isCallback("POST", pathname)) {
        return "";
    }
    if (isApi(pathname)) {
        return PART_OF_ADDRESS.test(second) ? `/${first}/${second}` : `/${first}`;
    }
    return BEHIND_A_DOOR.test(first) ? `/${first}` : "";
}

/** The name in an address the service wrote down, or none. */
function nameIn(address: string | undefined): string {
    try {
        return new URL(address ?? "").host;
    } catch {
        return "";
    }
}

/** A comment names its entrance; the address is the part that starts with a slash. */
function addressIn(comment: string): string {
    return comment.split(/\s+/).find((word) => word.startsWith("/")) ?? "";
}

/**
 * The request's headers by lower-case name, as they are handed over (rules 2 and 3). With
 * whole set, all but the ones that are never handed over; without it, only the plain few.
 */
export function forwardedHeaders(headers: Headers, whole = true): Record<string, string> {
    const out: Record<string, string> = {};
    let count = 0;
    headers.forEach((value, name) => {
        const lower = name.toLowerCase();
        if (count >= HEADER_LIMIT || value.length > HEADER_VALUE_LIMIT || DROPPED_HEADERS.has(lower) || DROPPED_HEADER_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
            return;
        }
        if (!whole && !PLAIN_HEADERS.has(lower) && SHAPED_HEADERS.get(lower)?.test(value.trim()) !== true) {
            return;
        }
        if ((lower === "authorization" || lower === "proxy-authorization") && BROWSER_SIGN_IN.test(value.trim())) {
            return;
        }
        out[lower] = lower === "referer" ? withoutQuery(value) : value;
        count++;
    });
    return out;
}

/** An address without its query: the query of the page a visitor came from can hold anything. */
function withoutQuery(address: string): string {
    return address.split(/[?#]/)[0];
}

/** A list written in one setting, separated by commas: "/api/, /account". */
export function listed(value: string | undefined): string[] {
    return (value ?? "")
        .split(",")
        .map((entry) => entry.trim())
        .filter((entry) => entry !== "");
}

/** Whether the hunt is on, from the one setting for it: "off" switches it off, "watch" makes it only watch. */
export function huntSetting(setting: string | undefined): boolean | "watch" {
    const said = (setting ?? "").trim().toLowerCase();
    return said === "watch" ? "watch" : !["off", "false", "0", "no"].includes(said);
}

/** How many proxies of the owner's own stand in front of the website, from what the owner set. */
export function proxiesInFront(setting: boolean | number | string | undefined): number {
    if (setting === true || setting === "true") {
        return 1;
    }
    const count = typeof setting === "string" ? Number(setting.trim() || "0") : setting;
    return typeof count === "number" && Number.isInteger(count) && count > 0 ? count : 0;
}

/**
 * The address the outermost of the owner's own proxies was reached from. Each proxy adds the
 * address it was reached from to the end of the X-Forwarded-For list, so it is counted from the
 * end: what stands before it is whatever the sender wrote.
 */
export function reachedFrom(forwarded: string | null, proxies: number): string {
    return proxies > 0 ? (hopsOf(forwarded).at(-proxies) ?? "") : "";
}

/** The same list, where it says anything of who is on the open internet: private addresses alone are servers on the visitor's side, or on this machine, or made up. */
function publicHops(forwarded: string | null): string[] {
    const hops = hopsOf(forwarded);
    return hops.some(isPublicAddress) ? hops : [];
}

/** The addresses in an X-Forwarded-For list, the nearest last. Some load balancers write the port along with the address. */
function hopsOf(forwarded: string | null): string[] {
    return (forwarded ?? "")
        .split(",")
        .map((hop) => hop.trim().replace(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/, "$1").replace(/^\[([0-9a-f:.]+)\](?::\d+)?$/i, "$1"))
        .filter((hop) => hop !== "");
}

/**
 * Whose request it is, given the address the website was reached from. What comes through
 * Cloudflare is Cloudflare's to say; a request that came from Cloudflare without that word is
 * nobody's in particular.
 */
export function visitorBehind(reached: string, headers: Headers): Visitor {
    if (reached === "") {
        return { clientIp: "", vouched: false };
    }
    if (!isCloudflare(reached)) {
        return { clientIp: reached, vouched: true };
    }
    const said = headers.get("cf-connecting-ip")?.trim() ?? "";
    return { clientIp: said || reached, vouched: said !== "" };
}

/** What else a server in front of a website adds to a request, beside where it was reached from. A browser sends none of it. */
const CAME_THROUGH = ["forwarded", "via", "cf-connecting-ip", "true-client-ip", "x-forwarded-host", "x-forwarded-proto"];

/**
 * Whose request it is by who connected, where nobody told the plugin what stands in front: theirs,
 * unless it came through a server on the way. Then many visitors may share that address, and nobody
 * is held by it until the maze service has tried out what stands in front (rule 11). It is theirs
 * all the same where that server wrote down the very address that connected: many a web server
 * puts the visitor's address in the place of its own already.
 */
export function visitorConnected(connected: string, headers: Headers): Visitor {
    const who = visitorBehind(connected, headers);
    const said = headers.get("x-real-ip")?.trim() ?? "";
    const wrote = publicHops(headers.get("x-forwarded-for")).at(-1) ?? (isPublicAddress(said) ? said : "");
    if (!who.vouched || who.clientIp !== connected || (wrote === "" && !CAME_THROUGH.some((name) => (headers.get(name) ?? "").trim() !== ""))) {
        return who;
    }
    return { ...who, vouched: wrote !== "" && visitorNetwork(wrote) === visitorNetwork(connected) };
}

/** Whether a request says that it came from the open internet, whoever handed it on. What a server of the website's own asks says nothing of the kind. */
const isFromOutside = (headers: Headers): boolean =>
    publicHops(headers.get("x-forwarded-for")).length > 0 || isPublicAddress(headers.get("x-real-ip")?.trim() ?? "") || namesOutsider(headers.get("forwarded") ?? "") || ["via", "cf-connecting-ip", "true-client-ip"].some((name) => (headers.get(name) ?? "").trim() !== "");

/** Whether a Forwarded header names somebody on the open internet, or nobody that can be told. A gateway inside writes down private addresses alone. */
function namesOutsider(said: string): boolean {
    const named = [...said.matchAll(/\bfor=\s*"?\[?([0-9a-f.:]+?)\]?(?::\d{1,5})?"?\s*(?=[;,]|$)/gi)].map(([, address]) => address);
    return said.trim() !== "" && (named.length === 0 || named.some(isPublicAddress));
}

/** Whose request it is by the platform's word, or by what the owner told the plugin. */
function toldBy(context: MazeContext): Visitor {
    return { clientIp: context.clientIp?.trim() ?? "", vouched: context.vouched !== false };
}

/** Whose request it is: by what was tried out about this website if anything was (rule 11), and by the platform's or the owner's word where nothing was. */
function visitorOf(request: Request, context: MazeContext, current: LoadedPack): Visitor {
    return visitorBy(current.tellsApart, request.headers, context.connected) ?? toldBy(context);
}

/** What the service sends back of what was found (frontSeen). Anything else counts as nothing found. */
export function frontFrom(said: unknown): Front {
    if (said === "real" || said === "direct") {
        return said;
    }
    return typeof said === "string" && /^[1-5]$/.test(said) ? Number(said) : null;
}

/** Whose request it is by what was tried out, or null when nothing was found by that. */
export function visitorBy(front: Front, headers: Headers, connected = ""): Visitor | null {
    switch (front) {
        case null:
            return null;
        case "direct":
            return visitorBehind(connected, headers);
        case "real":
            return visitorBehind(headers.get("x-real-ip")?.trim() ?? "", headers);
        default:
            return visitorBehind(reachedFrom(headers.get("x-forwarded-for"), front), headers);
    }
}

/**
 * Where the maze service finds itself when it asks this website something (rule 11). asked is
 * the addresses it may be asking from, with commas between them, then the one it forged in
 * X-Forwarded-For and X-Real-IP. The answer is one word:
 *
 *   own      the platform says who a visitor is, or the owner told the plugin how to know
 *   1 to 5   so many servers stand in front, and each adds where it was reached from
 *   real     a server in front writes X-Real-IP, over anything the sender put there
 *   direct   nothing stands in front: it is whoever connected
 *   0        nothing here says who a visitor is that a visitor could not have written
 */
export function frontSeen(asked: string, headers: Headers, context: MazeContext): string {
    const [from = "", forged = ""] = asked.trim().split(/\s+/);
    const askers = from.split(",").filter((address) => address !== "").map(visitorNetwork);
    const isAsker = (who: Visitor | null) => who !== null && who.vouched && askers.includes(visitorNetwork(who.clientIp));
    if (forged === "") {
        return "0";
    }
    if (isAsker(toldBy(context))) {
        return "own";
    }
    const hops = hopsOf(headers.get("x-forwarded-for"));
    for (let servers = 1; servers <= Math.min(hops.length, MOST_IN_FRONT); servers++) {
        if (hops.at(-servers) === forged) {
            // From here on it is what the sender wrote.
            break;
        }
        if (isAsker(visitorBy(servers, headers))) {
            return String(servers);
        }
    }
    if (isAsker(visitorBy("real", headers))) {
        return "real";
    }
    // A connection from this machine or a private network may be the website's own server passing
    // the request on: only one from outside shows that nothing stands in between.
    const connected = context.connected ?? "";
    return isPublicAddress(connected) && isAsker(visitorBy("direct", headers, connected)) ? "direct" : "0";
}

/** The first address in an X-Forwarded-For style list. */
export function firstForwarded(value: string | null): string {
    return value?.split(",")[0]?.trim() ?? "";
}

/**
 * The website's own answer to a request that was sent on through the plugin, as it goes back:
 * everything the website said, cookies and all. Only what describes how the answer travelled is
 * left out, because it travels anew from here.
 */
function passedBack(shown: Response, method: string): Response {
    const headers = new Headers(shown.headers);
    // What came pressed is open by now, and of another length.
    const length = headers.has("content-encoding") ? ["content-length"] : [];
    for (const name of ["content-encoding", "transfer-encoding", "connection", "keep-alive", ...length]) {
        headers.delete(name);
    }
    saidOnce(headers);
    return isTheWebsites(new Response(method === "HEAD" || hasNoBody(shown.status) ? null : shown.body, { status: shown.status, statusText: shown.statusText, headers }), shown);
}

function trySet(headers: Headers, name: string, value: string) {
    try {
        headers.set(name, value);
    } catch {
        // A header the platform refuses is left out.
    }
}

function tryAppend(headers: Headers, name: string, value: string) {
    try {
        headers.append(name, value);
    } catch {
        // A header the platform refuses is left out.
    }
}

function validStatus(status: number): number {
    return Number.isInteger(status) && status >= 200 && status <= 599 ? status : 200;
}

function encodeBase64(bytes: Uint8Array): string {
    let binary = "";
    for (let index = 0; index < bytes.length; index += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    }
    return btoa(binary);
}

function decodeBase64(text: string): Uint8Array<ArrayBuffer> {
    try {
        const binary = atob(text);
        const bytes = new Uint8Array(new ArrayBuffer(binary.length));
        for (let index = 0; index < binary.length; index++) {
            bytes[index] = binary.charCodeAt(index);
        }
        return bytes;
    } catch {
        return new Uint8Array(new ArrayBuffer(0));
    }
}
