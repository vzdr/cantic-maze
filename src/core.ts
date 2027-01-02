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
//      person's browser is held for an hour and no longer, and the mark of the one who hunted (rule 15)
//      counts for no longer than that. What a browser fetches ahead is the page's doing, as a picture is.
//      And a hunter may go by another browser's name with every
//      request. When all browsers at an address have to be taken together to see that, all of them are held,
//      lightly, but whoever was there before and was turned away nowhere.
//      Whoever is held only for what the website refused them may still sign in, and is let go
//      once that works. A held visitor's requests are told to the service as a server's log
//      would hold them, with the query: never a cookie, a sign-in or what a form carried. On Cloudflare, where there are
//      many copies of the plugin, codes go along for what somebody showed who did something in a browser: by them the others tell a
//      colleague with the very same browser from that one (apartFrom).
//      An address and a name are changed in a moment. So whoever is held for what they did is held by what they are signed in with as
//      well, where that is certain to be one person's (logins.ts), and whatever shows that sees the website signed out, wherever it comes
//      from. Somebody may have taken it from them: whoever comes with it may sign in anew, and nobody at an address that it
//      comes by is held for it. Nobody is ever held for the account behind a sign-in: a shop's tills may have one, and so may the one whose password was
//      stolen and the thief. That leaves something open, and is meant to: whoever has a password can sign in again. And whoever has the very same browser at the very
//      same address is let off by a sign-in of their own: one from before that was not shown with what was done, or a new one that the website takes. The one who did it can do that too, but
//      only once: when somebody goes on who came in that way, nobody else is let in by it (isAnothers).
//   8. The service can switch the hunt off and let a held visitor go. It cannot add a sign, and
//      it cannot name an address as worth stealing: both lists are the plugin's own (hunt.ts). Nor
//      does it say what a held visitor is answered at one of the website's own addresses: it is told
//      of the request, and nobody waits for it.
//   9. How the website answers is counted, and only its status: what the website said is read for nobody
//      but whom rules 14 and 17 name. For what has the shape of a person's browser it takes several
//      times as much as for a program, and of an ordinary visit no answer is counted at all: counting
//      begins with the first one that turns the visitor away. What nobody can guess the name of counts for nothing where it is not there. Where the platform does not show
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
//      it is told no in the website's own words. On Cloudflare there is one exception. Somebody who may be a colleague of the one who
//      did it, by what they show, may read something with it where the website gives a stranger nothing. If the website does not
//      take it, nothing of its answer goes out (mayBeSignedIn, afterTrial). Before an answer goes out it is looked through
//      (leaks.ts): what belongs to people, opens a door or shows the website's inside does not go
//      out, even where the website shows it to anyone. What was made for this one visitor is kept by
//      nothing between the two.
//  15. A visitor that is held for something it did is given a mark, a cookie like any other, and
//      is known by it when it comes back under another address or name. It is this plugin's own
//      (the maze can set none), nobody else is ever given one, and it stands for as long as it is held for what
//      it was given for: a day, and an hour in a person's browser. It comes with a page, or with the answer to a sign-in, and never with what
//      everybody gets who reads the same address: something on the way could keep that and hand it to
//      others. On Cloudflare it comes with the answer to what a person did, whatever that is, and that says then that nothing may keep it. A person is given one only for what they did, or where they show what only they have and showed with it: whoever is beside them with the same browser
//      did nothing. Whoever has signed in since is not known by it: many people sit down at some computers. It looks different on every website, and only the website's
//      key tells what it is. A cookie of the website's own is never taken for one. A mark that has come to people in several places
//      is worth nothing, whosever it is, and everybody is let go (hasSpread). A program run by hand that looks just like one that hunted a short while ago is held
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
//      what the website gives them, and of a person's records a tool that a person runs by hand, and that uses that person's kind of
//      sign-in, is given a few, and not one after another (mostGivenTo): from however many addresses, and all at once or not (countedBy, waitsItsTurn).
//      Anybody can write a sign-in down. So where
//      an address asks for none, one that a tool shows counts only if the website goes by it elsewhere, or if
//      the tool is a server of the website's own that asks on behalf of many. Whoever shows one is never held for this.

import { isPublicAddress } from "./address.js";
import { because } from "./because.js";
import { A_MONTH_MS, createGiven, type Handed, type Loot } from "./given.js";
import { createHands, type InHand } from "./hands.js";
import { createHouse, type Lines } from "./house.js";
import {
    carriesSignIn,
    doorNamed,
    type Found,
    guessMark,
    huntInOrdinarySteps,
    inShort,
    inTheThingsName,
    isAboutSignIn,
    isAListOfPeople,
    isAnothersDoing,
    isApi,
    isAScripts,
    isAskedForByItself,
    isBackFromSigningIn,
    isFetchedAhead,
    isCallback,
    isCloudflare,
    isFromBrowser,
    isFromElsewhere,
    isLure,
    isNamedByDigest,
    isNamedByItself,
    isNavigation,
    isNobodys,
    isOldBrowsers,
    isOneOfMany,
    isOpenedLink,
    isPagesDoing,
    isPartOfAPage,
    isPlayer,
    mayBeAPages,
    mayBeAPersons,
    mayBeLoaded,
    isPlainlyNamed,
    isSignedInBy,
    isShownToAll,
    isSignIn,
    isSignUp,
    isSure,
    isOnesOwnTool,
    isTool,
    keyMark,
    keysIn,
    leadsTo,
    looksOfTool,
    markOf,
    mayBeSignIn,
    moreThanWords,
    pathWithoutSecrets,
    queryOf,
    setsALogin,
    shapeOf,
    shelfOf,
    showsBy,
    showsKeyIn,
    type Sign,
    signInMark,
    strangersSearch,
    signsOf,
    toolMark,
    tookSignIn,
    visitorNetwork,
    wasToldOf,
    withoutSecrets,
} from "./hunt.js";
import { isInertPage } from "./inert.js";
import { INNER_HEADER, innerTokenAt, isInnerToken, type OwnRobots } from "./inner.js";
import { aloneWith, CHECK_PREFIX, isKey, isSharedText, type Memory } from "./keys.js";
import { type Known, knownBuiltIn, knownFrom, knownReady } from "./known.js";
import { isPage, type Look, lookedAt, lootIn, mayHoldLoot, namesThemselves, tellsOfSeveral } from "./leaks.js";
import { createLogins, nameTyped, type SignIn, signsInAs, type Thing, thingsIn, thingsSaid, thingsSet, typesAPassword } from "./logins.js";
import { markMade, markNames, markRead, saidAlong } from "./marks.js";
import { leftBehind } from "./page.js";
import { isNoText } from "./reading.js";
import { type Rules, rules, type Steps, takeRules, TOO_SLOW } from "./rules.js";
import { writtenLike } from "./self.js";
import { createLookAtSent, huntInOrdinarySentSteps, LOOKED_AT, type LookAtSent, triedIn } from "./sent.js";
import { leadsBack, saysItWasWrong } from "./signed.js";
import { beginningOf, cookiesIn, createCommon, createLately, IN_PART, isNo, isOne, joined, lazily, opened, orElse, piecesOf, readBody, readUpTo, remember, saidLater, saidOnce, sayer, sayInLog, sentWithinMs, sha256Hex, unquoted, within, withoutKey } from "./small.js";
import { createTokens, type Forged, tokensIn } from "./tokens.js";
import { type Asking, busy, createView, dropped, isBetween, isFixed, isTheWebsites, KEEPING, madeAnew, originOf, TRAVELLED, type Website } from "./view.js";
import { createScales, ROAMING, ROAMING_IN_A_BROWSER } from "./weigh.js";
import { createWorth, type Passing } from "./worth.js";

export const VERSION = "0.17.0";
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
/** Says to it which addresses the website's owner gave to the maze, where there are any. */
const GIVEN_HEADER = "x-decoy-given";
const MOST_GIVEN_AWAY = 100;
/** One that its owner can give away: a plain address, that no part of leads up again. */
const CAN_BE_GIVEN = /^(?=.{2,120}$)(?!.*\/\.{1,2}(?:\/|$))(?:\/[A-Za-z0-9._~-]+)+\/?$/;
/** Which version of the plugin this is, and in what kind of website: with all that the service is asked, and on the answer to its own question. */
export const CLIENT_HEADER = "x-decoy-client";
/** On what is handed over of the owner's own check: for how many milliseconds this copy of the plugin has been running. Where that is next to nothing each time, it is made anew for every request. */
const UP_HEADER = "x-decoy-up";
/** On the same answer: that X-Accel-Expires was put there as well. */
const ACCEL_HEADER = "x-decoy-accel";
/** The most servers looked past in front of a website. */
const MOST_IN_FRONT = 5;
const DEFAULT_TIMEOUT_MS = 1500;
/** How long the website's own code may think about a request (isAttacker). */
const THEIRS_WITHIN_MS = 1000;
/** The lists that are fetched behind everybody's back may take longer. One that never comes is given up on. */
const LIST_TIMEOUT_MS = 6000;
const GIVEN_UP_MS = 30_000;
/**
 * How old the list may be when a program comes that was not here before while somebody is held, and when any other
 * program comes: another copy of the plugin may have caught it a moment ago. For everybody else it is as good as it says.
 */
const RECENT_MS = 10_000;
const RECENT_ENOUGH_MS = 30_000;
/**
 * And how old it may be where somebody is held by nothing else. It names whom the other copies hold, and not until when. At a copy that nobody came by for hours it would shut out people
 * whose time is over long since. So whoever is held by an older one alone waits for the next, and nobody else ever does.
 */
const LISTED_LATELY_MS = 2 * 60_000;
const RETRY_AFTER_FAILURE_MS = 30_000;
/** How long is waited at most for what an earlier copy of the plugin kept. */
const MEMORY_WITHIN_MS = 500;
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
 * them by anything but what they do. The mark of the one who hunted counts for no longer than that.
 */
export const HOLD_PERSON_MS = 60 * 60_000;
/** So long before a list came at the most something was caught that is new on it. */
const LISTED_LATER_MS = 60_000;
/** How long everything else from the same network address is held with it. */
export const HOLD_NEARBY_MS = 30 * 60_000;
/** So long a record may be on its way at the most, and how often whoever waits for that looks again (waitsItsTurn). */
const LONGEST_TURN_MS = 10_000;
const A_TURN_MS = 20;
/** So long it is not looked at again what somebody is signed in with. */
const TAKEN_AGAIN_MS = 60_000;
/** What is let go here may stand on the service's list for a moment longer. */
const SOON_KNOWN_MS = 5 * 60_000;
/**
 * How long a visitor is held on what its answers added up to, with no trick and no bait in it.
 * Shorter: a count is a judgement, and a wrong one mends itself the sooner.
 */
export const HOLD_COUNTED_MS = 60 * 60_000;
/** How often a visitor may still try to sign in while it is held only for what it was refused. */
const SIGN_INS_WHILE_COUNTED = 3;
/**
 * After so long they have as many tries again where many people's sign-ins were wrong ("many-names"), and not only after an hour: the website may know them again any minute, and the first right one lets
 * all of them go. Whoever guesses has as many by that as somebody who is not held at all, and takes care to stay just below what is counted: twenty-four in ten minutes.
 */
const TRIES_OF_MANY_MS = 90_000;
/**
 * How often in an hour that begins anew because the website took a sign-in. Many a company has the very same browser on every computer, and all of its people sign in there within half an hour. With a login
 * of their own to put in between, whoever guesses has fewer guesses by that than anybody has who is not held.
 */
const SIGN_INS_BESIDE = 40;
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
/** The counts a sign-in that works makes up for. Guessing sign-ins is none of them, unless each was for another name: that may be a whole office. */
const MADE_UP_FOR = new Set<Sign>(["walked", "refused", "rejected", "census", "loot", "many-names"]);
/** What is said of something in the place of a sign that not every version of the service knows, to one that does not list it. */
const SAID_BEFORE = new Map<Sign, Sign>([
    ["accounts", "harvest"],
    ["forged", "exploit"],
    ["many-names", "sign-in"],
]);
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
/** After so many requests with cookies, and none of them with the one that the owner named, there may be something wrong with that name. */
const UNSEEN_ENOUGH = 500;
/** So many people whom nobody can tell from anybody else: then it is no owner who looks at the website from beside it. */
const NOBODYS_ENOUGH = 20;
/** So many more servers may stand in front than the owner said. */
const MOST_MORE_IN_FRONT = 4;
/** What a page for signing in is called in other languages, beside what the rules know of (addresses.signIn). It is only gone by to tell where somebody was sent. */
const SIGNS_IN_TOO = /(?:^|\/)(?:acceso|acceder|entrar|ingresar|identificarse|anmelden|anmeldung|einloggen|se-connecter|aanmelden)(?:\/|$)/i;
/** So many different logins are tried in an hour under the name of a browser that is held, and each of them so often for nothing. */
const MOST_FOR_NOTHING = { logins: 50, each: 8 };
/** So many more names are told of what somebody is signed in with, as many as the service takes. */
const MOST_ALSO = 3;
/** So many codes for what was shown are told of one name, as many as the service takes. */
const MOST_CODES = 64;
const NOTHING: ReadonlyMap<string, Apart> = new Map();
/** So many names are held at one time. One who takes another name with every request does not push out who was held before them. */
const MOST_HOLDS = 20_000;
/** So long it is waited until that has been read which a sign-in was answered with. Nobody notices: it is out by then. */
const READ_WITHIN_MS = 2000;
/** So many lines an hour one network is worth in the website's own log. */
const LINES_AN_HOUR = 5;

export interface MazeOptions {
    /** The key the maze service issued for this website. Keep it on the server. */
    siteKey: string;
    /** The website's number at the maze service, as the installer left it in its code. It is no secret: with it a website that is live gets its key by itself (keys.ts). */
    site?: string;
    /**
     * Set by the plugin itself for as long as a website is still to get its key (keys.ts): it goes on with a key that it made up, and asks the maze service nothing. It is as
     * if that could not be reached: there is no maze, and what hunts is shut out only where the website's own setting says so ("on").
     */
    isAlone?: boolean;
    /**
     * Set by the plugin itself where its owner wants it to guard without the maze service for good (keys.ts). It is alone then, asks nobody anything and tells nobody
     * anything. Whom it locked out, and why, stands in the website's own log.
     */
    isByItself?: boolean;
    /** Set by the plugin itself where its owner said how many servers stand in front of the website, and 0 where they said that nothing does (street.ts). */
    inFront?: number;
    /** Address of the maze service. */
    endpoint?: string;
    /** How long to wait for the maze service before letting the request through. */
    timeoutMs?: number;
    /** Which kind of website this is ("next", "node", "cloudflare"). A Worker on Cloudflare runs in many copies: only where the plugin knows that it is one does it tell colleagues apart who have the very same browser. */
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
     * The names of the cookies that say who is logged in. The plugin finds that out by itself where it sees somebody log in with a name and a password. Where they do so
     * through somebody else, such as Google, or at an address that goes around the plugin, it cannot, and goes by their network address and their browser alone. With this, whoever
     * is caught while they show such a cookie is held by it, wherever they show it next. Each login has to have another value there. A digest of it will do.
     */
    loginCookies?: string[];
    /**
     * The network addresses of scanners that test this website at its owner's order, each written like
     * 203.0.113.7 or 203.0.113.0/24. They are shown the website as it is, with no maze and no hold. Those that
     * publish their addresses, as the scanners for payment cards do, are known already.
     */
    scanners?: string[];
    /**
     * Addresses that nobody has any business at, as the website's owner knows: a page that nothing leads to, an export that was
     * moved long ago. One that ends in a slash stands for all that is in it. Whoever asks for one is caught, like somebody who takes
     * the maze's own bait. A search engine and the owner's scanners are not.
     */
    tripwires?: string[];
    /**
     * Addresses that the website does not use and never will, for the maze to have: "/db.sql", say. The website is not asked about them. Whoever asks for one is caught, like
     * somebody who takes any other bait, and at some of them there is something made up. Each stands for itself alone.
     */
    decoys?: string[];
    /**
     * What the website's own code knows of whoever sent a request. True takes them for an attacker from this very request on, but for somebody whose browser another website had ask for
     * it: a link in a message is enough for that, and a picture on a page. "always" takes them for one then as well. Whoever learns of such an address can have anybody locked out by it,
     * so it is for what nobody can come by in good faith. It is asked of everybody who is not held already, and they wait for it: at the most a second. What it says after that, or by
     * breaking off, counts for nothing.
     */
    isAttacker?: (request: SeenRequest) => Verdict | Promise<Verdict>;
    /**
     * Set to false to leave the website's own addresses alone: only requests for the maze's
     * addresses are handed over, as before version 0.3. Set to "watch" to recognise a hunt and
     * tell the service of it, and hold nobody (rule 10).
     */
    hunt?: boolean | "watch";
    /**
     * Set to true to have whoever comes while this copy of the plugin has only just started wait for the service's list, for as long as that is on its way: who is locked out at the other
     * copies stands in it. Without this they go straight through until it has come. It is one list for all of them, nobody waits for longer than timeoutMs, and where the service does not
     * answer they go through. It is for a website that runs in many copies, each only for a while: a Cloudflare Worker, say.
     */
    waitsAtStart?: boolean;
    /** Set by the plugin itself: where it keeps what the owner chose for the next copy of it that starts here (keys.ts). */
    memory?: Memory;
}

/** What the website's own code says of whoever sent a request (isAttacker). */
export type Verdict = boolean | "always";

/** What the website's own code is shown of a request (isAttacker): all but what was sent with it, which is the website's to read. */
export interface SeenRequest {
    method: string;
    url: string;
    headers: Headers;
    /** The visitor's network address, and "" where nothing says it. */
    ip: string;
    /** What Cloudflare says of the request, in a Worker: the network it comes from (asn), the country, how likely it is a program, and so on. */
    cf?: Record<string, any>;
}

/** Whose request it is: a network address, and whether anything vouches that it is the visitor's own. */
export interface Visitor {
    clientIp: string;
    vouched: boolean;
    /** Whether that address hands on what many people's browsers ask for (street.ts). Then it is a server on the way, and nobody is held by it, whatever came from there before. */
    isManys?: boolean;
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
    /** Whether many people's browsers ask from that address, and it is a server on the way (Visitor). */
    isManys?: boolean;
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
     * each answer (answered, below), and nothing needs to be sent on or asked. Whoever sets it and
     * never tells it anything has colleagues of somebody who is held logged out after a few pages.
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
    /**
     * What somebody is signed in with who is held at other copies of the plugin on this website, whatever address they come from, each by the plugin's own name for it. A service that knows
     * nothing of that leaves it out, and is told nothing of it.
     */
    logins?: string[];
    /** What else this service understands where a plugin says it. An older one turns away a request with anything in it that it does not know. */
    takes?: string[];
    /**
     * Of the names in held that are a person's browser's: what was shown with what was done, each by a code (codesOf). Everybody in an office may have the very same browser, and whoever
     * shows none of that may be somebody else. A name is left out where that is not known, and where somebody guessed passwords.
     */
    shown?: Record<string, string[]>;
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
    /** The answer that this goes out in: the website's own there with more in it, or one as the website gives them where it has none. */
    robotsAnswer(own: OwnRobots, options?: { everything?: boolean }): Promise<Response>;
    /** Whether there is anything to add to robots.txt: with everything, unless it says otherwise. */
    hasRobotsEntrances(options?: { everything?: boolean }): Promise<boolean>;
    /** Hidden markup to put in the site's pages, where crawlers find it and people do not. Nobody waits for the maze's list: without one there is none yet. With waits set it is waited for, as while a website is built. */
    tunnelsHtml(options?: { waits?: boolean }): Promise<string>;
    /** A value only this installation can produce, for telling its own inner requests apart. */
    innerToken(): Promise<string>;
    /** Whether a request is one that the plugin made to its own website. */
    isInner(headers: Headers): Promise<boolean>;
    /**
     * What goes out in the place of the website's answer to a request that was let through, on a platform that
     * has that answer in hand before it goes out: the maze's, at an address named like something worth stealing where
     * the website has turned out to have nothing, and a stranger's, where it does not take the login of somebody who might have been a colleague of
     * whoever is held (afterTrial). Null for all else. Where it is null, answered is told of the website's answer.
     */
    instead(request: Request, context: MazeContext, status: number, cookies?: string[], to?: string): Promise<Response | null>;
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
     * lines of that answer, read only for whether it signed somebody in, and so is to, where it sends its visitor on to. said gives all
     * that stood beside the answer, one after the other as it was written: what the website says with everything, a made-up answer says as well (house.ts). It never throws.
     */
    answered(request: Request, context: MazeContext, status: number, cookies?: string[], isChallenge?: boolean, type?: string, to?: string, said?: () => Lines): Promise<void>;
    /** Tells the plugin that the website answered something at an address without asking it. Only which part of the website that is in is kept. from stands for whoever asked. */
    passedBy(pathname: string, from: string): void;
    /**
     * Whether whoever sent a request is locked out right now, for addresses that go around the plugin. It is only looked up: nothing of the request is judged, counted or told to
     * anybody, and nobody is held for it or for longer. Somebody in a browser whom the website only refused things is not, nor whoever is only held by their login: signing in is how they get
     * back. Where anything goes wrong nobody is. It waits for the service's list where there is none yet or the last one has run out, as long as for anything that the service is asked.
     */
    isHeld(request: Request, context?: MazeContext): Promise<boolean>;
}

/** Looks at the rest of what is sent with a request that the website was given already. */
export interface Follow {
    /** So many bytes of it were looked at before. */
    known: number;
    /**
     * Looks at the next piece. Where it gives true, the website is given no more of it. Null is said to somebody who sends very many
     * little pieces: what came is kept back then until there is more of it, or for a moment, and looked at together. isDue is when that is over.
     * It never fails: whoever asks has the piece in hand, and the website waits for it.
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

/** Why the plugin believes a single address: it carries a mark, it is a secrets file, the website's owner gave it to the maze, or the website is asked. */
type Belief = "marked" | "secret" | "given" | "ask";

/**
 * An address under the website's API that is named like something worth stealing, asked for by somebody who is
 * not held: the maze's, if the website turns out to have nothing there. theMazes answers it in the
 * website's place, and noted is for where the website's own answer has gone out already.
 */
interface Offer {
    theMazes: () => Promise<Response | null>;
    /** The website's own answer goes out. cookies are the lines in it that set one. */
    noted: (cookies: string[]) => void;
    /** Whether it is somebody in a browser, with something that may be a login. The website's own answer goes out to them, and with it whatever it sets anew: only that they went there is noted. */
    isPersons: boolean;
}

/** Who is to be shown the answer to a request before it goes out. isSample is where nothing speaks against the address: one of its answers is looked at now and then. */
interface Due {
    look: Look;
    isSample: boolean;
}

interface LoadedPack extends Pack {
    addresses: Map<string, Belief>;
    /** When it came, and until when it is as good as new. */
    cameAt: number;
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
    loginsElsewhere: Set<string>;
    /** Whether the service passes such names on. */
    knowsLogins: boolean;
    /** Whether it knows what it means that the website's own code is sure of somebody (Verdict), and whether it passes on what was shown. */
    knowsCertain: boolean;
    knowsShown: boolean;
    /** Whether somebody may be signed in by several names at once there. */
    knowsAlso: boolean;
    /** The signs that it lists, of those that not every version of it knows (SAID_BEFORE). */
    knowsSigns: Set<string>;
    shownWith: Map<string, string[]>;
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
    /** What this request shows by which the website may know who it is from, wherever they are (logins.ts). */
    things: () => Thing[];
    /** Of those among its names that are held, and where it is known what was shown with that: how what this request shows goes with it (apartFrom). */
    apart: ReadonlyMap<string, Apart>;
    /** Whether it is a program that a person runs by hand (isOnesOwnTool). Only of such a one it is counted what it reads with a person's sign-in. */
    isByHand: boolean;
    /** Whether a browser fetches it ahead, for a page of the website's own. */
    isAhead: boolean;
    /** Whether it is something that only plays a film or a recording (isPlayer). */
    isPlayer: boolean;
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
    /** Whether it is held for nothing but wrong sign-ins for many different names. */
    isOfMany?: boolean;
    /**
     * Whether it is held for nothing but names that are not there, such as "/blog/admin", or numbers of what a website shows to everybody, such as its articles. Whoever goes through
     * orders by their numbers, or whatever else that may be, is held for more.
     */
    isForNames: boolean;
    /** The sign-ins that were shown when it was held, and what stands for whatever the website had handed out that was shown with anything it is held for (logins.ts). */
    shown: Set<number>;
    beside: Set<number>;
    /** What was shown with anything it is held for, each by a code (codesOf), as far as the service was told of it by this copy of the plugin. */
    codes: Set<string>;
    /** Whether the service was told of that for the last thing it did. And whether it was not for one before: then nobody can say any more who it was, here as there. */
    isTold: boolean;
    isOpen: boolean;
    /** From when on nobody is let off any more for signing in (isAnothers): somebody guessed passwords there, or was let off like that and went on. */
    shutAt: number;
}

/** One thing that somebody did who is held once it is several: when, what it was about, and what was shown with it: whatever the website had handed out (whatIsShown), and all of it. */
interface Strike {
    at: number;
    about: string;
    beside: number[];
    shown: number[];
}

/** What somebody shows, beside what was shown with something that the name of their browser is held for. */
interface Apart {
    /** What of it was not shown with that. */
    marks: ReadonlySet<number>;
    /** Whether there is any, and none of their cookies was. An app shows a key of its own in a header, and it is the same for everybody. */
    isAnothers: boolean;
}

/** A sign-in that is held wherever it is shown. */
interface HeldLogin {
    until: number;
    since: number;
}

/** What somebody is known again by who was held: since when, and what tells it from every other mark. */
interface Mark {
    since: number;
    of: string;
}

/** What somebody is held for where only the website's answers added up to it: of whom, and whether they still do. */
interface Ground {
    of: string;
    stands: () => boolean;
    isForMissing: boolean;
    isForNames: boolean;
    /** The sign-ins that were shown with what was refused, and what stands for each thing that was. */
    shown: number[];
    beside: number[];
}

/** What an answer of the website's says of itself: its status, what kind of thing it is, and to where it sends its visitor on, or "". */
interface Said {
    status: number;
    type: string;
    to: string;
}

/** What came out about one request while it was looked at. */
interface Noted {
    who: Who | null;
    held: boolean;
    /** What the website's own code said of them. It is asked once of each request, however often that is looked at. */
    said?: Verdict;
}

/** What is told to the maze service about one request, beyond the request itself. */
interface Told {
    /** Whoever is held and may be known again by what they show, at any other copy of the plugin as well. */
    shows?: Who | null;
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
    /** Nobody is held for this sign yet, wherever that is (noted in rules.ts). So the service is given no name for whoever showed it. */
    noted?: boolean;
    /** This visitor was held lightly, has signed in, and was let go. */
    letIn?: boolean;
    /** Whether it is let go because the website turns everybody away there. */
    over?: boolean;
    /** What tripped stood in what was sent, and not in the address. */
    sent?: boolean;
    /** The website's own code is sure that it is them, and another website may have had their browser ask for this. */
    certain?: boolean;
    /** Whoever did something here that a person is held for: what they showed is told, by codes. Null where they are held already and this was somebody else's doing. */
    by?: Who | null;
    /** The lines by which the website's own answer to it set a cookie: from the next request on they show what is in those. */
    anew?: string[];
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

/** What the website says of its robots.txt that is not so once more stands in it: how that text travelled, by what it is known again, and who is to keep it. */
const OF_THAT_VERY_TEXT = [...TRAVELLED, ...KEEPING, "etag", "last-modified", "accept-ranges", "set-cookie"];
/** The maze's addresses change: whoever keeps a robots.txt with one of them in it does so for a day at most. */
const isKeptLong = (cacheControl: string) => /\bimmutable\b/i.test(cacheControl) || [...cacheControl.matchAll(/\bmax-?age\s*=\s*"?(\d+)/gi)].some(([, seconds]) => Number(seconds) > 86_400);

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

/**
 * The lists of search engines that were fetched here, by the service that they are from and their version. They are the same for every website. Where one Worker stands in front of
 * many websites, each of its copies fetches one once, and not once more for each of them. Whoever brings along a way of their own to fetch things has lists of their own.
 */
const knownHere = new WeakMap<object, Map<string, Known>>();
const MOST_KNOWN_HERE = 4;
function knownBy(way: object): Map<string, Known> {
    const lists = knownHere.get(way) ?? new Map<string, Known>();
    knownHere.set(way, lists);
    return lists;
}

/** A plugin with no key: every request is the website's, as if there was no plugin. */
const doesNothing: Maze = {
    handle: async () => null,
    matches: async () => false,
    inside: async () => false,
    robots: async (original) => original,
    robotsAnswer: async ({ text, its }) => new Response(text, its ?? { status: 404 }),
    hasRobotsEntrances: async () => false,
    tunnelsHtml: async () => "",
    innerToken: async () => "",
    isInner: async () => false,
    instead: async () => null,
    lookAt: () => null,
    follow: () => null,
    answered: async () => undefined,
    passedBy: () => undefined,
    isHeld: async () => false,
};

export function createMaze(options: MazeOptions): Maze {
    const siteKey = unquoted(options.siteKey);
    if (siteKey === "") {
        // A setting that somebody forgot is no reason for a website not to start.
        withoutKey(options.warn)();
        return doesNothing;
    }
    const isByItself = options.isByItself === true || aloneWith(options.siteKey) !== null;
    /** Whether other copies of the plugin guard this website with the same text (keyOfItsOwn). */
    const isShared = isByItself && isSharedText(siteKey);
    const isAlone = isByItself || options.isAlone === true || !isKey(siteKey);
    const endpoint = endpointFrom(options.endpoint);
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const doFetch = options.fetch ?? fetch;
    const now = options.now ?? Date.now;
    const warn = sayer(options.warn);
    const client = `${VERSION} ${options.kind ?? "custom"}`;
    const never = asList(options.never).map((entry) => entry.trim()).filter((entry) => entry.startsWith("/") && entry.length > 1);
    const sessionCookies = asList(options.sessionCookies).map((name) => name.trim()).filter((name) => name !== "");
    /** Whether an address is one the owner listed. "One folder up" leads out of what was listed. */
    const isNever = (pathname: string) => {
        if (never.length === 0) {
            return false;
        }
        const asRead = readably(pathname);
        return !/(?:^|\/)\.\.(?:\/|$)/.test(asRead) && never.some((entry) => asRead.startsWith(readably(entry)));
    };

    /** The owner's traps, as they are read: each address by itself, or with all that is in it. */
    const tripwires = asList(options.tripwires)
        .map((entry) => readably(entry.trim()).replace(/\/{2,}/g, "/"))
        // "/" is where everybody comes in.
        .filter((entry) => entry.startsWith("/") && entry.length > 1)
        .map((trap) => ({ trap, itself: trap.replace(/\/$/, ""), isFolder: trap.endsWith("/") }));
    /** Which of them an address is, or lies in. */
    const tripwireAt = (pathname: string): string | undefined => {
        if (tripwires.length === 0) {
            return undefined;
        }
        const asRead = readably(pathname);
        return tripwires.find(({ trap, itself, isFolder }) => asRead === itself || asRead === `${itself}/` || (isFolder && asRead.startsWith(trap)))?.trap;
    };
    /** The addresses that the owner gave to the maze, each as it was written. */
    const namedAsDecoys = [...new Set(asList(options.decoys).map((entry) => entry.trim()).filter((entry) => entry !== ""))];
    // What every browser and every crawler asks for by itself is no trap, whether it is there or not.
    const decoys = new Set(namedAsDecoys.filter((entry) => CAN_BE_GIVEN.test(entry) && !isAskedForByItself(entry) && !/^\/index\.\w+$/i.test(entry)).slice(0, MOST_GIVEN_AWAY));
    /** Those that the website has a page of its own at after all: they are its own. */
    const itsOwnDecoys = new Set<string>();
    let saidOfTheirs = false;
    /** Whether the website's own code takes whoever sent a request for an attacker (isAttacker). */
    async function calledOut(request: Request, ip: string): Promise<Verdict> {
        if (options.isAttacker === undefined) {
            return false;
        }
        let late: ReturnType<typeof setTimeout> | undefined;
        try {
            const { cf } = request as { cf?: Record<string, unknown> };
            const said = options.isAttacker({ method: request.method, url: request.url, headers: new Headers(request.headers), ip, ...(cf === undefined ? {} : { cf }) });
            if (typeof said === "boolean" || said === "always") {
                return said;
            }
            const tooLate = new Promise<never>((_, stop) => {
                late = setTimeout(() => stop(new Error(`it took longer than ${THEIRS_WITHIN_MS / 1000} second`)), THEIRS_WITHIN_MS);
            });
            const verdict: unknown = await Promise.race([said, tooLate]);
            return verdict === "always" ? verdict : verdict === true;
        } catch (error) {
            if (!saidOfTheirs) {
                saidOfTheirs = true;
                warn(`Cantic Maze: your isAttacker function gave no answer (${(error as Error)?.message ?? error}). Nobody is caught by it as long as that is so.`);
            }
            return false;
        } finally {
            clearTimeout(late);
        }
    }

    const leftOutOfDecoys = namedAsDecoys.filter((entry) => !decoys.has(entry));
    if (leftOutOfDecoys.length > 0) {
        const [some, more] = [leftOutOfDecoys.slice(0, 20).map((entry) => entry.replace(/[^\x20-\x7e]/g, "?").slice(0, 60)), leftOutOfDecoys.length - 20];
        warn(`Cantic Maze leaves out part of CANTIC_DECOYS: ${some.join(", ")}${more > 0 ? `, and ${more} more` : ""}. Each has to be one plain address that nothing uses, such as /db.sql. There can be ${MOST_GIVEN_AWAY} of them, and none that every browser asks for by itself, such as /favicon.ico.`);
    }

    const madeAt = now();
    let check: Promise<{ path: string; text: string }> | null = null;
    let inner: ReturnType<typeof innerTokenAt> | null = null;
    let test: Promise<string> | null = null;
    let asking: Promise<string> | null = null;
    let page: Promise<string> | null = null;
    let pack: LoadedPack | null = null;
    let loading: Promise<LoadedPack | null> | null = null;
    /** Whether nobody answered at the service when it was last asked. */
    let isSilent = false;
    /** Whether it has given its first answer, whatever that was. That it is still at work on the list is none. */
    let hasAnswered = false;
    let loadingSince = 0;
    /** What goes with the list and is fetched after it: nobody waits for that. */
    let learning: Promise<unknown> = Promise.resolve();
    let retryAt = 0;
    let askedAt = Number.NEGATIVE_INFINITY;
    /** Marks from before this are void (hasSpread), and by whom each was shown. */
    let voidBefore = Number.NEGATIVE_INFINITY;
    /** When the owner last let everybody go. What was held or marked before that no longer counts. */
    let letGoAt = Number.NEGATIVE_INFINITY;
    const shownBy = new Map<string, Map<string, { network: string; at: number }>>();
    /** When each held visitor was last given its mark, and the answers that may carry one: those that nobody else could get by asking for the same. */
    const markGiven = new Map<string, number>();
    const alone = new WeakSet<Response>();
    let warned = "";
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
    // Somebody may have written a word into their code, as in the setting for it: "off" means off there as well.
    const huntSaid = typeof (options.hunt ?? true) === "boolean" ? options.hunt : huntSetting(String(options.hunt), warn, "hunt");
    const huntSet = huntSaid ?? true;
    /** Whether whoever comes before the first list has waits for it. Nobody does where the website's own setting has nobody held. */
    const waitsAtStart = options.waitsAtStart === true && huntSet === true;
    /** Whether the plugin is a Worker on Cloudflare. It runs in many copies there, stands in front of all that the website has, and is asked before an answer of the website's goes out. */
    const isInFront = options.kind === "cloudflare";
    /** Whether the hunt is on for a list of the service's, and whether it only watches (rule 10). */
    const isHunting = (current: LoadedPack) => huntSet !== false && current.mode === "active" && current.hunt === true;
    const isWatching = (current: LoadedPack) => isHunting(current) && (huntSet === "watch" || current.watch);
    /** How long each visitor and each network address is held, by the plugin's own names for them. */
    const holds = new Map<string, Hold>();
    /** What somebody is signed in with, and what of it is held wherever it is shown. It is kept by itself: whoever comes from a thousand addresses must not push it out. */
    const loginCookies = asList(options.loginCookies).map((name) => name.trim()).filter((name) => name !== "");
    const logins = createLogins(now, loginCookies);
    const heldLogins = new Map<string, HeldLogin>();
    /** Whoever was held for what they did with this very request. */
    const didNow = new WeakSet<Who>();
    /** The sign-in that a request brought, where it did: what is handed out for that may stand in the cookies of the answer, and in what it says. */
    const broughtBy = new WeakMap<MazeContext, SignIn>();
    /** Until when it is not looked again at what a sign-in is that the website took from a browser (logins.ts). */
    const takenLately = new Map<string, number>();
    /** Records that a program asked for with a person's sign-in, and that are still on their way, by what they are counted by. And what is done once the website has answered. */
    const onTheirWay = new Map<string, Map<object, { record: string; since: number }>>();
    const arrives = new WeakMap<MazeContext, () => void>();
    /** The plugin's own names for such things, where they leave this machine. */
    const namesOfThings = new Map<number, string>();
    /** Since when each name that other copies hold is held, as far as this one knows: it was not on the list before. Of those that were on the first one it does not. */
    const heldElsewhereSince = new Map<string, number>();
    /** Until when a program that looks like this is held sooner: one like it was hunting here. */
    const alike = new Map<string, number>();
    let markedSo: Promise<string[]> | null = null;
    /** How often each visitor that is held lightly has tried to sign in, and since when. */
    const tries = new Map<string, { since: number; count: number; last: number }>();
    /** How often one of them was right, how often such a name was let go for that, and who sends one right now. */
    const rightOnes = new Map<string, { since: number; count: number; last: number }>();
    const lettings = new Map<string, { since: number; count: number; last: number }>();
    const signingIn = new WeakMap<MazeContext, { who: Who; isRight: boolean }>();
    const comebacks = new Map<string, { since: number; count: number; last: number }>();
    /** How often what somebody shows was tried for nothing under the name of a browser that is held, by what stands for it (triedAs). */
    const forNothing = new Map<string, { since: number; tries: Map<string, number> }>();
    /** What was handed to somebody who is held, along with what a stranger is answered. */
    const asAStranger = new Map<number, true>();
    /** Who asks with a login that the website has yet to say something of (mayBeSignedIn), and what a stranger is answered there: that goes out where it does not take it. */
    const onTrial = new WeakMap<MazeContext, { who: Who; strangers: Response }>();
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
    const oddities = new Map<string, ({ sign: Sign } & Strike)[]>();
    /** What each person's browser asked for lately that was the maze's or showed a sign: when, and what. */
    const strikes = new Map<string, Strike[]>();
    /** The headers that several different visitors sent lately: the website's own plumbing. */
    const plumbing = createCommon(now, { visitors: PLUMBING_VISITORS, withinMs: ODD_WINDOW_MS, forMs: PLUMBING_FOR_MS });
    const named = new Map<string, { program: string; person: string; sent: string; led: string; ahead: string; look: string }>();
    const places = new Map<string, { address: string; crowd: string }>();
    /** Who has signed in while everybody at their address was held, and until when that counts. */
    const freed = new Map<string, number>();
    /** The browsers seen at each network address, by the plugin's own names for them, and until when an address counts as many visitors. */
    const faces = new Map<string, Map<string, Face>>();
    const crowds = new Map<string, number>();
    /** How many addresses came along with each of those whom nobody could tell from others, until the owner hears of that. */
    const unseen: number[] = [];
    let saidUnseen = false;
    let seenOne = false;
    /** When its owner was last told of a server on the way that nobody counted. */
    let carrierSaidAt = Number.NEGATIVE_INFINITY;
    /** The parts of the website that the plugin is not asked about, and how many of them the owner was told of. */
    const unguarded = new Set<string>();
    let unguardedTold = 0;
    let unguardedSaidAt = Number.NEGATIVE_INFINITY;
    const partsOfApi = createCommon(now, { visitors: DOOR_VISITORS, withinMs: HOLD_MS, forMs: HOLD_MS });
    /** How the website answers each program, and each browser, added up (rule 9). */
    const wasGiven = (address: string) => given.isSeenThere(doorNamed(address));
    const scales = createScales(now, "enough", wasGiven);
    const people = createScales(now, "people", wasGiven);
    /** Tools that show several people's logins. */
    const hands = createHands(now);
    /** The tokens that the website made itself, and those that somebody made of them. */
    const tokens = createTokens();
    /** What the website says along with whatever it answers. */
    const house = createHouse(now);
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
        // By itself nobody finds out whether anything on the way takes that word out, and where nothing does it would only be seen.
        accel: () => (isByItself || pack?.accel === "seen" ? false : pack?.accel === "taken" ? true : undefined),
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

    /** Whether it is the maze service that sent a request: a question of its own, a knock, or its owner's test. */
    async function isTheServices(headers: Headers): Promise<boolean> {
        const [asks, tests] = await Promise.all([askToken(), testToken()]);
        return headers.get(ASK_HEADER) === asks || headers.get(DOOR_HEADER) === asks || headers.get(TEST_HEADER) === tests;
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
    /**
     * Whether an address that the owner gave to the maze is one of the website's own after all: it says something else there than at one just like it that cannot be, and has a page there, one that is
     * for others, or one that only takes something. Whoever goes there would be locked out for a slip of the pen. A website that has a page for every address says nothing by that, nor does one
     * that turns everybody away. And a firewall that knows what files that leak are called turns them away whether they are there or not.
     */
    async function isItsOwnDecoy(pathname: string, context: MazeContext): Promise<boolean> {
        if (itsOwnDecoys.has(pathname)) {
            return true;
        }
        nowhere ??= (await digests("nowhere", [""]))[0].slice(0, 10);
        const [there, elsewhere] = await Promise.all([outsidersStatus(pathname, context), outsidersStatus(oneLike(pathname, nowhere), context)]);
        if (there === null || elsewhere === null || there === elsewhere || there < 200 || there >= 500 || elsewhere >= 500 || isNothing(there) || there === 429 || (there === 403 && isFilesName(pathname))) {
            return false;
        }
        if (!itsOwnDecoys.has(pathname)) {
            itsOwnDecoys.add(pathname);
            warn(`Cantic Maze leaves ${pathname} to your website: CANTIC_DECOYS names it, and your website answers there. Whoever goes there would be locked out.`);
        }
        return true;
    }
    let nowhere: string | undefined;

    /** Tells its owner once that one of the website's own pages asks for an address that they gave to the maze. People's browsers get the website's answer there. A program that asks for it is locked out. */
    function noteLoaded(pathname: string, headers: Headers) {
        if (!loadedDecoys.has(pathname) && (headers.get("sec-fetch-site") ?? "").trim().toLowerCase() === "same-origin") {
            loadedDecoys.add(pathname);
            warn(`Cantic Maze: a page of your website seems to ask for ${pathname} by itself, and CANTIC_DECOYS names it. People's browsers get your website's own answer there. Take it off the list if an app or a script of yours needs it too: that would be locked out. If none of your pages asks for it, this was a scanner that says it is a browser.`);
        }
    }
    const loadedDecoys = new Set<string>();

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
    /** The one way out of here to the maze service, whatever for. */
    async function call(path: string, init: RequestInit, withinMs = timeoutMs): Promise<Response | null> {
        // Where the plugin guards by itself, and where it has no key, nothing takes it.
        if (isAlone) {
            return null;
        }
        if (options.log === true) {
            const along = Object.entries({ [CLIENT_HEADER]: client, ...(init.headers as Record<string, string> | undefined) }).map(([name, value]) => `, ${name}: ${value}`);
            warn(`Cantic Maze sends ${init.method ?? "GET"} ${endpoint}${path} (with your site key${along.join("")})${typeof init.body === "string" ? ` ${init.body}` : ""}`);
        }
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), withinMs);
        try {
            const response = await doFetch(endpoint + path, {
                ...init,
                signal: abort.signal,
                headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${siteKey}`, [CLIENT_HEADER]: client },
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
            const goesOn = pack === null || !isWatching(pack) ? "What hunts your website is shut out all the same" : isWithoutList() ? "It locks out nobody until it has heard what you chose. To lock out all the same, set CANTIC_HUNT=on" : "It goes on watching, and locks out nobody, as you chose";
            warn(pack === null ? `Cantic Maze is letting everything through: ${reason}` : `Cantic Maze goes on without news from the maze service: ${reason}. ${goesOn}.`);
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
            // Where there is no private page to say so, the website's own log does: at once, and then once an hour as long as there are more.
            if (isByItself && now() - unguardedSaidAt > HOLD_COUNTED_MS) {
                unguardedSaidAt = now();
                tellUnguarded();
            }
        }
    }

    /** Notes that there was no list to be had, and says whether that goes on for so long that somebody has to hear of it: what is over in a moment is nothing to tell. */
    function goesOnFailing(): boolean {
        failingSince = failures === 0 ? now() : failingSince;
        retryAt = now() + (RETRY_AT_FIRST_MS[failures++] ?? RETRY_AFTER_FAILURE_MS);
        return now() - failingSince >= RETRY_AFTER_FAILURE_MS;
    }

    /**
     * Goes by what the owner chose. Switching holding off lets everybody go, here as on the service's own list: nobody
     * is held again on an old sign when it is switched back on.
     */
    function goBy(current: LoadedPack, watches: boolean) {
        current.watch = watches;
        if (watches) {
            holds.clear();
            heldLogins.clear();
        }
    }

    /** What was kept of the owner's choice, by this copy of the plugin or an earlier one: whether it locks out, or only watches. It is asked for beside the list, so nobody waits for it. */
    const keptChoice = (): Promise<string | null | undefined> => within(options.memory?.read(), MEMORY_WITHIN_MS).catch(() => null);

    /** Keeps it for the next copy that starts here. Each time it is looked what is kept: another copy may have written something since, or this one could not. */
    async function noteChoice(watches: boolean, kept: string | null | undefined) {
        const word = watches ? "watch" : "lock";
        if (options.memory !== undefined && kept !== word) {
            await within(options.memory.write(word), MEMORY_WITHIN_MS).catch(() => undefined);
        }
    }

    /**
     * Whether whoever is caught is locked out while nothing was heard from the maze service: only where the owner is known to want that. What they chose on their private page
     * goes first, as far as it was kept, and then the website's own setting ("on").
     */
    const locksUnasked = (kept: string | null | undefined): boolean => isByItself || kept === "lock" || (kept !== "watch" && huntSaid === true);

    async function fetchPack(): Promise<LoadedPack | null> {
        askedAt = now();
        if (isAlone) {
            [isSilent, retryAt] = [true, Number.POSITIVE_INFINITY];
            return (pack ??= withoutMaze(locksUnasked(null)));
        }
        const choice = keptChoice();
        tellUnguarded();
        const said = { ...(unguarded.size > 0 ? { [UNSEEN_HEADER]: [...unguarded].join(",") } : {}), ...(huntSet === true ? {} : { [SET_HEADER]: huntSet === "watch" ? "watch" : "off" }), ...(decoys.size > 0 ? { [GIVEN_HEADER]: [...decoys].join(",") } : {}) };
        const response = await call("/v1/pack", { method: "GET", headers: said });
        isSilent = response === null || response === undefined || response.status >= 500;
        hasAnswered ||= response?.status !== 202;
        if (response?.status !== 200) {
            // Also where it has no list to give the service says what the owner chose.
            const said = response ? await response.clone().json().then((body: { watch?: unknown } | null) => body?.watch, () => undefined) : undefined;
            // A key that the service does not know, or no more, is a website that has left it.
            const without = pack !== null || response?.status === 401 ? null : withoutMaze(typeof said === "boolean" ? !said : locksUnasked(await choice));
            pack ??= without;
            if (typeof said === "boolean" && pack !== null) {
                goBy(pack, said);
                learning = choice.then((kept) => noteChoice(said, kept)).catch(() => undefined);
            }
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
                for (const all of [holds, heldLogins]) {
                    for (const [name, held] of all) {
                        if (held.since <= letGo) {
                            all.delete(name);
                        }
                    }
                }
                // Nor does what was counted: somebody who was held by mistake would only be held again for it.
                [scales, people, hands, oddities, strikes, tries, alike].forEach((counted) => counted.clear());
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
            const before = pack?.cameAt ?? Number.NEGATIVE_INFINITY;
            pack = {
                ...fresh,
                traps: [...addresses.keys()],
                prefixes,
                headers: fresh.headers && typeof fresh.headers === "object" ? fresh.headers : {},
                advertise,
                addresses,
                cameAt: now(),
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
                loginsElsewhere: new Set(strings(fresh.logins).filter((name) => NAME.test(name)).slice(0, MOST_ADDRESSES)),
                knowsLogins: Array.isArray(fresh.logins),
                knowsCertain: strings(fresh.takes).includes("certain"),
                knowsShown: strings(fresh.takes).includes("shown"),
                knowsAlso: strings(fresh.takes).includes("also"),
                knowsSigns: new Set(strings(fresh.takes).filter((word) => SAID_BEFORE.has(word as Sign))),
                shownWith: new Map(
                    Object.entries(typeof fresh.shown === "object" && fresh.shown !== null ? fresh.shown : {})
                        .slice(0, MOST_ADDRESSES)
                        // Of one of whom something odd is said nothing is known.
                        .filter(([name, codes]) => NAME.test(name) && Array.isArray(codes) && codes.every((code) => typeof code === "string" && NAME.test(code)))
                        .map(([name, codes]) => [name, codes]),
                ),
                takenKeys: new Set(strings(fresh.taken).filter((name) => NAME.test(name)).slice(0, MOST_TAKEN)),
                known: typeof fresh.known === "string" ? fresh.known : "",
                lets: fresh.lets === true,
            };
            const elsewhere = new Set([...pack.heldElsewhere, ...pack.loginsElsewhere]);
            for (const name of heldElsewhereSince.keys()) {
                if (!elsewhere.has(name)) {
                    heldElsewhereSince.delete(name);
                }
            }
            for (const name of elsewhere) {
                heldElsewhereSince.set(name, heldElsewhereSince.get(name) ?? before - LISTED_LATER_MS);
            }
            given.handed = handedFrom(fresh.doors);
            goBy(pack, pack.watch);
            warned = "";
            failures = 0;
            learning = Promise.all([learnKnown(pack.known ?? ""), learnRules(typeof fresh.rules === "number" ? fresh.rules : 0), choice.then((kept) => noteChoice(fresh.watch === true, kept))]).catch(() => undefined);
        } catch {
            const without = withoutMaze(locksUnasked(await choice));
            pack ??= without;
            if (goesOnFailing()) {
                sayAlone("something answered in the maze service's place, or it is not well: that was no list. A company's own network may show a page of its own there");
            }
        }
        return pack;
    }

    /**
     * What the plugin goes by for as long as it has not heard from the maze service at all: there is no maze, and what
     * hunts is known and shut out all the same, where the owner is known to want that (locks). Who the search engines are it does not
     * know either, so nobody is held on a count but what a person runs by hand.
     */
    function withoutMaze(locks: boolean): LoadedPack {
        const nothing = { traps: [], prefixes: [], headers: {}, advertise: { robots: [], links: [], comments: [] } };
        return { ...nothing, version: "", mode: "active", ttlSeconds: 0, hunt: true, watch: !locks, known: "not known", addresses: new Map(), cameAt: Number.NEGATIVE_INFINITY, freshUntil: 0, heldElsewhere: new Set(), knowsHolding: false, knowsWatching: isByItself, lets: isByItself, tellsApart: null, knowsFront: false, hidesVisitors: false, heldLightly: new Set(), loginsElsewhere: new Set(), knowsLogins: false, knowsCertain: false, knowsShown: false, knowsAlso: false, knowsSigns: new Set(), shownWith: new Map(), takenKeys: new Set(), isAlone: true };
    }

    /** Fetches the list of search engines, when there is one this copy of the plugin does not have yet (rule 12). */
    async function learnKnown(version: string) {
        if (version === "" || version === knownVersion) {
            return;
        }
        const [lists, name] = [knownBy(options.fetch ?? globalThis), `${endpoint} ${version}`];
        let list = lists.get(name);
        if (list === undefined) {
            const response = await call(`/v1/known/${encodeURIComponent(version)}?as=ready`, { method: "GET" }, LIST_TIMEOUT_MS);
            const said = response?.status === 200 ? ((await response.json()) as { ranges?: unknown; four?: unknown; six?: unknown }) : {};
            list = knownReady(said) ?? knownFrom(said.ranges);
            if (list.size === 0) {
                return;
            }
            remember(lists, name, list, MOST_KNOWN_HERE);
        }
        [known, knownVersion] = [list, version];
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
    const ownScanners = knownFrom(asList(options.scanners).map((one) => one.trim()).map((one) => (one.includes("/") ? one : `${one}/${one.includes(":") ? 128 : 32}`)));
    /** The search engines as the maze service handed them out, or as they came with this version where it hands out nothing. */
    const knownNow = (): Known | null => known ?? (isByItself || isSilent ? knownBuiltIn() : null);
    const isSearchEngine = (ip: string, vouched: boolean) => vouched && (knownNow()?.includes(ip) === true || ownScanners.includes(ip));

    /** Whether nobody may be held on a count yet: there is a list of search engines, and it has not arrived. None of them goes by the name of a program that a person runs by hand. */
    const awaitsKnown = (current: LoadedPack, headers?: Headers) => (current.known ?? "") !== "" && knownNow() === null && !(headers !== undefined && isRunByHand(headers));

    /**
     * Whether a request is worth holding back until the maze's list has arrived, when there is
     * none yet: one of the maze's own addresses, by this website's mark or by the name of a
     * secrets file, or a request that shows a sure sign. No visitor's browser, and no program
     * that only uses the website, sends any of those; everything else goes straight through.
     */
    async function worthWaitingFor(pathname: string, method: string, target: string, headers: Headers): Promise<boolean> {
        const isPages = mayBeAPages(pathname, headers) || (isFromBrowser(headers) && !isNavigation(headers));
        if (SECRET_FILE.test(pathname) || (decoys.has(pathname) && !isPages) || headers.has(TEST_HEADER) || carriesMark(pathname, await currentMarks()) || (await markedAt(headers, null)) !== null) {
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
        const { clientIp } = pack === null ? toldBy(context) : whose(request, context, pack);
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
        const lookAtNext = (piece: Uint8Array, isLast: boolean, isDue: boolean): boolean | null => {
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
        };
        return { known: sent.known, look: (piece, isLast, isDue = false) => orElse(() => lookAtNext(piece, isLast, isDue), false) };
    }

    /** The current pack. Not everybody waits for it, so it never fails: where something goes wrong with it all goes on by the list that is there. */
    const currentPack = (): Promise<LoadedPack | null> => freshPack().catch(() => pack);

    /** A stale one keeps being used while a fresh one is fetched. */
    async function freshPack(): Promise<LoadedPack | null> {
        // Where the clock was ahead when it came and has been put right since, it would be as good as new for all that time. By a moment a clock may go back at any time.
        const stale = pack === null || now() >= pack.freshUntil || now() < pack.cameAt - GIVEN_UP_MS;
        // A platform may stop a task once its visitor is served, and then it never ends.
        if (stale && (loading === null || Math.abs(now() - loadingSince) > GIVEN_UP_MS) && now() >= retryAt) {
            loadingSince = now();
            const mine: Promise<LoadedPack | null> = fetchPack().catch(() => pack).finally(() => {
                loading = loading === mine ? null : loading;
            });
            loading = mine;
        }
        if (isListOnItsWay() && loading !== null) {
            return loading;
        }
        if (loading === null) {
            forgetWhoIsOver();
        }
        return pack;
    }

    /** Where no other list is to be had the last one goes on being used, but nobody is held by it for longer than that. */
    function forgetWhoIsOver() {
        if (pack !== null && now() - pack.cameAt > HOLD_MS) {
            pack.heldElsewhere.clear();
            pack.loginsElsewhere.clear();
        }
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
        void currentPack();
        untilFetched(context);
    }

    /**
     * Waits for the list that is on its way, if one is, for as long as the service is given for it. One that is on its way for longer was cut off, as some platforms do once a visitor is
     * served, and never comes.
     */
    const awaitList = () => within(loading?.catch(() => null), Math.min(timeoutMs, Math.max(0, timeoutMs - (now() - loadingSince))));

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
        return current !== null && !isNever(pathname) && (inArea(current, pathname) || current.addresses.has(pathname) || decoys.has(pathname));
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
        if (strikesUp(who, about(), true) && sure !== undefined) {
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

    const namesFor = (kept: typeof named, key: string, agent = "") =>
        once(kept, "visitor", key, ([program, person, sent, led, ahead, look]) => ({ program, person, sent, led, ahead, look }), [key, `${key}\nbrowser`, `${key}\nsent`, `${key}\nled`, `${key}\nahead`, `anywhere\n${agent.replace(/\d+(?:\.\d+)*/g, "#")}`]);
    const placeOf = (network: string) => once(places, "address", network, ([address, crowd]) => ({ address, crowd }), [network, `${network}\nbrowsers`]);

    /** Notes how a request came, once for each: whether browsers say here where from, and whether anybody can be told from others. Where nobody can its owner hears of it. */
    function noteComing(ip: string, headers: Headers, isKnown: boolean) {
        const browser = isFromBrowser(headers);
        if (browser && headers.has("sec-fetch-site") && marked.size < 200) {
            marked.add(askedAs(headers));
        }
        seenOne ||= isKnown;
        if (seenOne || saidUnseen) {
            return;
        }
        const addresses = publicHops(headers.get("x-forwarded-for")).length;
        // With the first who came by a server in front, where nobody else finds out what stands there. From a public address whoever says so may have made it up, and Next.js never tells where from.
        const isByServer = options.inFront === undefined && isByItself && isFromOutside(headers) && (options.kind === "next" || !isPublicAddress(ip));
        // What only looks whether the website is well comes past the servers in front, often long before anybody else. And where nothing stands there these are people in the owner's own network.
        if (!isByServer && ((!browser && !carriesSignIn(headers)) || (options.inFront === 0 && addresses === 0))) {
            return;
        }
        unseen.push(addresses);
        if (isByServer || unseen.length >= NOBODYS_ENOUGH) {
            saidUnseen = true;
            // One of them may have written something into that header. Most of them have not.
            const times = (one: number) => unseen.filter((other) => other === one).length;
            const [mostly] = [...new Set(unseen)].sort((one, other) => times(other) - times(one));
            warn(`Cantic Maze locks out nobody yet: it can't tell your visitors apart${toTellApart(ip === "" ? "no address at all" : plainly(ip, 60), mostly, options)}`);
        }
    }

    /**
     * Tells the owner of an address that turned out to be a server on the way, where the plugin guards by itself. They may have put it there today, and nobody is locked out behind it until they say
     * so. Where nobody was ever told from anybody else it has always been there, and that is said already (noteComing).
     */
    function noteCarrier({ clientIp, isManys }: Visitor, headers: Headers) {
        if (isManys !== true || !seenOne || now() - carrierSaidAt < HOLD_MS) {
            return;
        }
        carrierSaidAt = now();
        // So many have to be counted for the visitor to be found. Where none does it, that server says nothing of who comes.
        const counts = Array.from({ length: MOST_MORE_IN_FRONT }, (_, more) => (options.inFront ?? 0) + 1 + more);
        const right = counts.find((count) => isPublicAddress(visitorBehind(reachedFrom(headers.get("x-forwarded-for"), count), headers).clientIp));
        warn(
            `Cantic Maze locks out nobody who comes by ${plainly(clientIp, 60)}: many people do, so that's a server on the way. Did you put it in front of your site, such as a load balancer or a CDN? Then set CANTIC_TRUST_PROXY to ${right ?? counts[0]} where your site runs.${right === undefined ? ` It also ${PASSES_ON}` : ""}`,
        );
    }

    /**
     * The plugin's own names for whoever sent a request, or null when it cannot be told who that
     * is. A request that reaches the website from this machine or a private network is the
     * website's own plumbing, or a proxy that hides every visitor behind one address: nobody
     * is held on that. Where the website's own code is sure of somebody (Verdict), or it is only asked about them (isHeld), it is the browser itself that is meant, whatever had it send
     * that. And where it is only asked nothing is kept of them.
     */
    async function whoIs(ip: string, headers: Headers, url: URL, vouched: boolean, anothersDoing: boolean, how: "comes" | "is meant" | "is asked about" = "comes"): Promise<Who | null> {
        const isOnlyAsked = how === "is asked about";
        const shows = () => signInMark(headers) ?? keyMark(headers, queryOf(url));
        // A mark of ours is none of their things.
        const ours = await marksIn(headers);
        const things = lazily(() => logins.foremost(thingsIn(headers, url).filter(({ called, text }) => ours.get(called) !== text)));
        if (!vouched || !isPublicAddress(ip)) {
            return null;
        }
        const browser = isFromBrowser(headers);
        const kept: typeof named = isOnlyAsked ? new Map() : named;
        const network = visitorNetwork(ip);
        // A program may go by any browser's name. What it does is held against programs that go by
        // that name at that address, and never against a person there who really uses that browser.
        const key = nameKey(ip, headers);
        const names = await namesFor(kept, key, headers.get("user-agent") ?? "");
        const place = await placeOf(network);
        // A browser from before browsers said all this is a person's as well. It looks like a program
        // that goes by its name, so it is held with such a program too.
        const old = !browser && isOldBrowsers(headers, marked.has(askedAs(headers)));
        const own = browser || old ? "person" : "program";
        const many = isOnlyAsked ? isKnownCrowd(network) : isCrowd(network, own === "person" ? names.person : "", browser);
        const isPrefetch = isFetchedAhead(headers);
        const kind: Kind = own === "person" && how === "comes" && (anothersDoing || (browser && (isPartOfAPage(headers) || isPrefetch))) ? "sent" : own;
        // What a page of the website's has a browser fetch ahead is shown to whoever follows that link. So nothing else that pages load is held against it.
        const isAhead = kind === "sent" && isPrefetch && !anothersDoing;
        if (own === "program" && (isRelay(names.program) || likelyRelays.is(names.program))) {
            // A server of the website's own asks on behalf of many. Each of them is one visitor, by their sign-in, and nothing
            // that one of them does is held against another. Those who show none cannot be told apart.
            const signIn = shows();
            const { program } = await namesFor(kept, `${key}\n${signIn ?? "nobody"}`);
            return { kind, visitor: program, along: [], under: [], address: "", network: program, place: network, crowd: program, shared: signIn === undefined, face: "", program: names.program, signedIn: "", signIn, shows, look: names.look, things, apart: NOTHING, isByHand: false, isAhead: false, isPlayer: false };
        }
        // A browser from before browsers said all this is told from the next one by its login. In front of a website that is seen to in another way (apartFrom).
        const signIn = own === "program" || (old && !isInFront) ? shows() : undefined;
        const signedIn = signIn === undefined ? "" : (await namesFor(kept, `${key}\n${signIn}`)).program;
        return {
            kind,
            // A picture on another website's page is one thing, and coming back from there another: who pays elsewhere comes back so.
            visitor: names[isAhead ? "ahead" : kind === "sent" && isNavigation(headers) && !isPrefetch ? "led" : kind],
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
            things,
            apart: own === "person" ? await apartFrom([names.person, names.sent, names.led, names.ahead, ...(old ? [names.program] : [])], things) : NOTHING,
            isByHand: own === "program" && isOnesOwnTool(headers),
            isAhead,
            isPlayer: own === "program" && isPlayer(url.pathname, headers),
        };
    }

    /** Of which cookies that the owner named the log was told, whether one was seen that can be used, and how many came with cookies and without one. */
    const saidOfNamed = new Set<string>();
    let isNamedSeen = false;
    let withoutNamed = 0;

    /** Notes who comes with what in a cookie that the owner named as the login (loginCookies). Where that can't be one, or is never seen, they are told. */
    function noteNamed(shown: Thing[], hasCookies: boolean, network: string, look: string) {
        isNamedSeen ||= logins.isNamed(shown);
        const mistaken = logins.comes(shown, network, look);
        if (mistaken !== undefined && !saidOfNamed.has(mistaken)) {
            saidOfNamed.add(mistaken);
            warn(`Cantic Maze: CANTIC_LOGIN_COOKIE names ${plainly(mistaken, 60)}, and many of your visitors have the very same in it. So that is no login, and nobody is held by it. Name the cookie that is another one for each login.`);
        }
        if (hasCookies && !isNamedSeen && ++withoutNamed === UNSEEN_ENOUGH) {
            warn(`Cantic Maze: CANTIC_LOGIN_COOKIE names ${plainly(loginCookies.join(", "), 120)}, and none of the last ${UNSEEN_ENOUGH} requests with a cookie that could be a login had it. If nobody was logged in, all is well. Otherwise look at the name: it has to be exactly as on your live website, with capitals and all of what stands before it, such as __Secure-, and with a login of 20 letters or more in it.`);
        }
    }

    /** The codes for the names of cookies, and those for what was shown lately with something odd, by what stands for it. */
    const codesOfNames = new Map<string, string>();
    const codeOf = new Map<number, string>();
    /**
     * A code for each thing that somebody shows by which the website may know who they are, in their order. Four letters stand for the name of its cookie, or for its having none, and the rest for
     * what is in it. The website's own key is in both, so nobody can tell from it what that was.
     */
    async function codesOf(things: Thing[]): Promise<string[]> {
        const codes = await Promise.all(things.map(async (thing) => (await codeOfName(thing.called)) + (await nameOfThing(thing)).slice(0, 12)));
        things.forEach(({ mark }, at) => remember(codeOf, mark, codes[at]));
        return codes;
    }

    /** Works them out for somebody in a browser who did something odd: should it add up to something, it is known what was shown with it. */
    const noteCodes = async (who: Who | null): Promise<unknown> => (isInFront && who !== null && who.kind !== "program" && pack?.knowsShown === true ? codesOf(who.things()) : undefined);

    async function codeOfName(called: string): Promise<string> {
        const code = codesOfNames.get(called) ?? (await digests("cookie", [called]))[0].slice(0, 4);
        remember(codesOfNames, called, code, MOST_ADDRESSES);
        return code;
    }

    /** What somebody shows from the next request on, once an answer has set their cookies anew. */
    const renewed = (things: Thing[], lines: string[]): Thing[] => {
        const anew = new Map(thingsSet(lines, true).map((thing) => [thing.called, thing]));
        return things.map((thing) => (thing.called === "" ? thing : (anew.get(thing.called) ?? thing)));
    };

    /**
     * Of what was shown at several times, the last of them first, what stood in each cookie last. Many a website renews a login with every answer. What stood there before was the same person's, and
     * told as well it would look like two people: then nobody beside them could be told from them any more.
     */
    const latestOf = (times: string[][], inAHeader: string): string[] => {
        const seen = new Set<string>();
        const latest = times.flatMap((codes) => {
            const its = codes.filter((code) => !seen.has(code.slice(0, 4)));
            its.map((code) => code.slice(0, 4)).forEach((called) => called !== inAHeader && seen.add(called));
            return its;
        });
        return [...new Set(latest)];
    };

    /**
     * Whether one and the same person may have shown all of these: there is no cookie among them with two different things in it. What stands in a header has no name of its own, and there an app shows its
     * own key beside a login.
     */
    const areOnes = (codes: string[], inAHeader: string): boolean => {
        const cookies = codes.map((code) => code.slice(0, 4)).filter((called) => called !== inAHeader);
        return new Set(cookies).size === cookies.length;
    };

    /**
     * Of the names that a person's browser goes by, those that are held where it is known what was shown with that, at whichever copy of the plugin it was. Left out where nobody can say any more
     * who it was, because one after the other did it.
     */
    async function apartFrom(names: string[], things: () => Thing[]): Promise<ReadonlyMap<string, Apart>> {
        const { shownWith, heldElsewhere } = pack ?? {};
        // What this copy of the plugin caught itself it knows of at once. It goes by the service from when that has it on its list.
        const isKnownHere = (name: string): boolean => {
            const here = holds.get(name);
            return here !== undefined && here.until > now() && here.isTold && !here.isOpen && heldElsewhere?.has(name) !== true;
        };
        const known = names.filter((name) => shownWith?.has(name) === true || isKnownHere(name));
        if (known.length === 0) {
            return NOTHING;
        }
        const shown = things();
        const [codes, inAHeader] = [await codesOf(shown), await codeOfName("")];
        const apart = new Map<string, Apart>();
        for (const name of known) {
            const here = holds.get(name);
            const did = new Set([...(shownWith?.get(name) ?? []), ...(here !== undefined && here.until > now() ? here.codes : [])]);
            if (areOnes([...did], inAHeader)) {
                const marks = new Set(shown.filter((_, at) => !did.has(codes[at])).map(({ mark }) => mark));
                apart.set(name, { marks, isAnothers: marks.size > 0 && shown.every(({ mark, called }) => called === "" || marks.has(mark)) });
            }
        }
        return apart;
    }

    const isKnownCrowd = (network: string): boolean => (crowds.get(network) ?? 0) > now();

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
        if (isKnownCrowd(network)) {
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
        // At Cloudflare it says itself whose each request is. Everywhere else it may be one more server of the owner's.
        const hint = options.kind === "cloudflare" ? "" : ` If it is a proxy of your own, say how many stand in front of the website: CANTIC_TRUST_PROXY=${(options.inFront ?? 0) + 1}.`;
        warn(`Cantic Maze holds nobody by the address ${network}: many different people come from it, so it is a proxy or a shared network.${hint}`);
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
     * By what somebody may be held wherever they come from: the sign-in that they show, where that is certain to be one person's, and what another copy of the plugin holds. What a tool read
     * with it is held against tools alone: whoever uses it in a browser or an app may be the one whose it is. So is what a tool made another one of, by itself where nobody saw it being handed out.
     */
    function heldAs(who: Who): string[] {
        const things = who.things();
        const [ids, marks] = [logins.idsOf(things), things.map(({ mark }) => mark)];
        return [...marks.filter((mark) => !logins.isNoLogin(mark)).map((mark) => `thing ${mark}`), ...ids.map((id) => `login ${id}`), ...(who.isByHand ? [...ids, ...marks].map((one) => `tool ${one}`) : [])];
    }

    /** Whether somebody is held by what they show. */
    const isLoginHeld = (who: Who): boolean => heldLogins.size > 0 && heldAs(who).some((name) => (heldLogins.get(name)?.until ?? 0) > now());

    function holdLogin(name: string, forMs: number) {
        const until = now() + forMs;
        remember(heldLogins, name, { until: Math.max(until, heldLogins.get(name)?.until ?? 0), since: now() });
    }

    /**
     * Whether a name is held for somebody else, who has the very same browser at the same address: this one is signed in, and what they were given for it was
     * not shown with anything it is held for. Whatever else they show may be the same for everybody there: the key of an app, or what they chose of the cookies. They may have signed in only since
     * then, if the website surely took that. Whoever did it can do so too, with an account of their own, and gains no more by it than by coming from another address, where nobody knows them
     * either: once they go on, nobody is let off who signs in after that.
     *
     * Of what was done at another copy of the plugin, and of a login that somebody was given there, this one knows less: only what was shown with the one, and whether the website takes the
     * other (loginApart). That is enough, because it is only said of somebody whose browser was given a mark with the answer to what they did (isMarkedFor). By that they are known whatever else they
     * show by now, and many a website hands out another login every few minutes. Whoever has thrown away the mark has thrown away their login as well.
     */
    const isAnothers = (who: Who, name: string): boolean => isAnothersHere(who, name) || loginApart(who, name) !== undefined;

    /** Whether something is shown that was shown with what a name is held for, by what this copy of the plugin saw itself. */
    const wasShownHere = (who: Who, name: string): boolean => whatIsShown(who).some((one) => holds.get(name)?.beside.has(one) === true);

    /** Whether nothing that somebody shows was shown with what a name is held for, at whichever copy that was. */
    const isNoneOfTheirs = (who: Who, name: string): boolean => (!isInFront || who.apart.get(name)?.isAnothers === true) && !wasShownHere(who, name);

    /** What stands for the login that somebody shows, where the website takes it, and it was not shown with what a name is held for. */
    function loginApart(who: Who, name: string): number | undefined {
        const apart = who.apart.get(name);
        if (apart === undefined || wasShownHere(who, name)) {
            return undefined;
        }
        const things = who.things();
        const signedIn = logins.newOf(things.filter(({ mark }) => apart.marks.has(mark)), heldElsewhereSince.get(name) ?? Number.POSITIVE_INFINITY);
        return signedIn ?? (apart.isAnothers ? logins.takenOf(things.filter(({ mark }) => apart.marks.has(mark))) : undefined);
    }

    /** Whether a name is held for somebody else, by what this copy of the plugin saw itself. */
    function isAnothersHere(who: Who, name: string): boolean {
        const held = holds.get(name);
        if (who.kind === "program" || held === undefined || now() - held.until > SOON_KNOWN_MS) {
            return false;
        }
        return logins.isKnownBefore(who.things(), held.began, held.beside) || logins.isNewIn(who.things(), held.began, held.shutAt, held.beside);
    }

    /**
     * Whoever comes from another website, by the name of their own browser. For what another website has it do a browser goes by a name of its own, and once somebody has signed in it is the browser
     * itself that is let go: here, and on the service's list.
     */
    const asThemselves = (who: Who): Who => (who.kind === "sent" ? { ...who, kind: "person", visitor: who.face, under: [who.visitor, ...who.under.filter((name) => name !== who.face)] } : who);

    /** By which names a visitor is held for what was done with its browser, or beside it. */
    const namesHere = (who: Who): string[] => [who.visitor, ...who.under, beside(who)];

    /**
     * Whether somebody who is held may be a colleague of whoever did it, with the very same browser at the same address, who is not signed in yet: the shape of a person's browser, that shows
     * nothing which only that one has. They may sign in, and that is all. Whether it is right the website says, and then they are let off (isAnothers), and nobody else is. Not where somebody guessed
     * passwords there, and not where another copy of the plugin holds it and nobody knows what was shown with that.
     */
    function mayBeSomebodyElse(who: Who, current: LoadedPack): boolean {
        const names = namesHere(who).filter((name) => isNameHeld(name, current));
        return who.kind !== "program" && !who.shared && names.every((name) => {
            const [here, isKnown] = [holds.get(name), who.apart.has(name)];
            if (here === undefined || here.until <= now()) {
                return isKnown;
            }
            const isMoreElsewhere = here.light && current.heldElsewhere.has(name) && !current.heldLightly.has(name) && !isKnown;
            return here.shutAt > now() && !isMoreElsewhere && !logins.ownOf(who.things()).some((mark) => here.beside.has(mark));
        });
    }

    /**
     * Whether somebody in a browser who is held may be signed in as somebody else than whoever did it: they show something, and none of it was shown with that. Whether it is worth anything the
     * website says (afterTrial). What it handed them as a stranger since is worth nothing. And one who makes up one after the other has only so many of them tried.
     */
    function mayBeSignedIn(who: Who, current: LoadedPack): boolean {
        const names = namesHere(who).filter((name) => isNameHeld(name, current));
        const isMore = who.things().some(({ mark }) => !asAStranger.has(mark));
        return who.kind !== "program" && !who.shared && isMore && names.every((name) => isNoneOfTheirs(who, name)) && isRoomForATry(who);
    }

    /**
     * Whether somebody who comes back from where they signed in may be somebody else than whoever is held. What the website says to that is theirs to read, and anybody can put a word and something
     * made up behind an address. So nothing may be shown with it that was shown with what was done. And the next page has to be theirs as well: that is known where the owner named the login,
     * where the website is asked about it (mayBeSignedIn), and where they are let go for it.
     */
    function mayBeBack(who: Who, current: LoadedPack): boolean {
        const names = namesHere(who).filter((name) => isNameHeld(name, current));
        const sign = who.shows();
        if (who.kind === "program" || names.some((name) => wasShownHere(who, name) || (sign !== undefined && holds.get(name)?.shown.has(sign) === true))) {
            return false;
        }
        const isTheNextKnown = isInFront || loginCookies.length > 0;
        return isHeldLightly(who, current) || (isTheNextKnown && mayBeSomebodyElse(who, current) && (who.things().length === 0 || names.every((name) => isNoneOfTheirs(who, name))));
    }

    /** What stands for all that somebody shows and was not handed to them as a stranger: beside a number of their own they may show another guest's session every time. */
    const triedAs = (who: Who): string => String(who.things().map(({ mark }) => mark).filter((mark) => !asAStranger.has(mark)));

    /** What was tried within the hour under the name of a browser that is held, and how often each of it. */
    function triesOf(who: Who): Map<string, number> {
        const before = forNothing.get(who.visitor);
        const lately = before !== undefined && now() - before.since < HOLD_COUNTED_MS ? before : { since: now(), tries: new Map<string, number>() };
        remember(forNothing, who.visitor, lately);
        return lately.tries;
    }

    function isRoomForATry(who: Who): boolean {
        const [tries, own] = [triesOf(who), triedAs(who)];
        return (tries.get(own) ?? 0) < MOST_FOR_NOTHING.each && (tries.has(own) || tries.size < MOST_FOR_NOTHING.logins);
    }

    /** Takes the place for a login that is to be tried, before anything is waited for: whoever makes them up asks with all of them at once. Gives what takes it back. */
    function takesAPlace(who: Who): () => void {
        const [tries, own] = [triesOf(who), triedAs(who)];
        if (tries.has(own)) {
            return () => undefined;
        }
        tries.set(own, 0);
        return () => void (tries.get(own) === 0 && tries.delete(own));
    }

    /**
     * Whether a visitor is held by a name of its own. By that it is, whatever it sends. By its network
     * address, which is held for what somebody else there did, only where it is plainly a
     * program: a person in an office or on a phone network is not held for the hunter beside
     * them, whatever browser they have, and neither is a service that calls the website from a
     * network that it shares.
     */
    function isHeldByName(who: Who, current: LoadedPack, method: string, pathname: string): boolean {
        if (isSomebodys(who) || wasThereBefore(who, current)) {
            return isNameHeld(who.signedIn, current);
        }
        if (!who.shared && [who.visitor, ...who.under].some((name) => isNameHeld(name, current) && !isAnothers(who, name))) {
            return true;
        }
        // What only plays the film on a page that somebody else opened there is held for nothing but its own.
        return !(who.kind === "program" && (isCallback(method, pathname) || who.isPlayer)) && isNameHeld(beside(who), current) && !isAnothers(who, beside(who));
    }

    const isHeld = (who: Who, current: LoadedPack, method: string, pathname: string): boolean => isLoginHeld(who) || isHeldByName(who, current, method, pathname);

    /** Whether nothing but the service's list holds a visitor, and that one has run out and is too old to be taken at its word. */
    async function isHeldByAnOldList(who: Who, current: LoadedPack, method: string, pathname: string): Promise<boolean> {
        if (now() < current.freshUntil || now() - current.cameAt <= LISTED_LATELY_MS || current.heldElsewhere.size + current.loginsElsewhere.size === 0) {
            return false;
        }
        const withoutNames = { ...current, heldElsewhere: new Set<string>(), loginsElsewhere: new Set<string>() };
        return !isHeld(who, withoutNames, method, pathname) && (isHeldByName(who, current, method, pathname) || (await heldElsewhereBy(who, current)) !== undefined);
    }

    /**
     * Whether somebody is let off whose browser is held at this address for nothing but what the website refused somebody else with the same one. Then everybody who has it there is let go, as
     * they are by anybody's sign-in that is right (mayComeBack), and is counted afresh.
     */
    function letsOthersGo(who: Who, current: LoadedPack): boolean {
        const isOnesHere = namesHere(who).some((name) => (holds.get(name)?.until ?? 0) > now() && isAnothersHere(who, name));
        const { most, atOnceMs } = COMES_BACK.person;
        return who.kind !== "program" && isOnesHere && isHeldLightly(who, current) && isStillRoom(comebacks, `${who.visitor} ${who.shows()}`, most, atOnceMs);
    }

    /** Whether a held visitor is held for nothing but what the website refused it (rule 7). */
    const isHeldLightly = (who: Who, current: LoadedPack): boolean => !isLoginHeld(who) && isNamedLightly(who, current);

    /** The same of the names that it comes by alone, whatever is held against what it is signed in with. */
    function isNamedLightly(who: Who, current: LoadedPack): boolean {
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

    /**
     * Whether a visitor that is held, or somebody beside them, may try to sign in once more. Another copy of the plugin only says that it holds somebody for little. In a browser that may be an office
     * with a broken login, and nobody gains anything by it: as many wrong ones from there, and a few more, would lock out nobody.
     */
    function mayTry(who: Who, current: LoadedPack): boolean {
        const names = namesHere(who);
        const here = names.flatMap((name) => holds.get(name) ?? []).filter(({ until }) => until > now());
        const isLightElsewhere = who.kind !== "program" && names.some((name) => current.heldLightly.has(name)) && isHeldLightly(who, current);
        const isOfMany = here.length === 0 ? isLightElsewhere : here.every((held) => held.isOfMany === true);
        return isStillRoom(tries, asThemselves(who).visitor, SIGN_INS_WHILE_COUNTED, 0, isOfMany ? TRIES_OF_MANY_MS : HOLD_COUNTED_MS);
    }

    /** Notes that the website took what one of them signed in with: the next one there has as many tries again. And what they showed along with that may be worth something from now on. */
    function wasRight(context: MazeContext) {
        const tried = signingIn.get(context);
        if (tried === undefined || tried.isRight) {
            return;
        }
        tried.isRight = true;
        tried.who.things().forEach(({ mark }) => asAStranger.delete(mark));
        if (isStillRoom(rightOnes, tried.who.visitor, SIGN_INS_BESIDE)) {
            tries.delete(tried.who.visitor);
        }
    }

    /**
     * What comes of a sign-in that one of them was let try, if this was one. counts is the status that the website's answer counts by. Where it took it they go on with something new that they were
     * handed, or with the number that they had as a guest. And whoever is only held for what the website refused them is let go, as often in an hour as they may try without that.
     */
    function noteTried(request: Request, url: URL, context: MazeContext, current: LoadedPack, method: string, counts: number, { status, type, to }: Said, cookies: string[]) {
        const tried = signingIn.get(context);
        if (tried === undefined) {
            return;
        }
        const { who } = tried;
        if (counts < 400 && tookIt(method, url, { status, type, to }) && (setsALogin(cookies) || who.things().length > 0)) {
            wasRight(context);
        }
        if (isHeldLightly(who, current) && (tried.isRight || (method !== "GET" && isSignedInBy(url.pathname, counts, cookies))) && isStillRoom(lettings, who.visitor, SIGN_INS_WHILE_COUNTED)) {
            letIn(request, url, context, current, who);
        }
    }

    /** Counts something that a visitor may do so many times in an hour, or in another while, and says whether this is one of them. */
    function isStillRoom(kept: Map<string, { since: number; count: number; last: number }>, visitor: string, most: number, atOnceMs = 0, withinMs = HOLD_COUNTED_MS): boolean {
        const at = now();
        const before = kept.get(visitor);
        const lately = before !== undefined && at - before.since < withinMs ? before : { since: at, count: 0, last: Number.NEGATIVE_INFINITY };
        // What a page asks for all at once is one try.
        const isTheSame = at - lately.last < atOnceMs;
        remember(kept, visitor, { since: lately.since, count: lately.count + (isTheSame ? 0 : 1), last: isTheSame ? lately.last : at });
        return lately.count - (isTheSame ? 1 : 0) < most;
    }

    /**
     * What a request is about, for telling whether somebody asked for three different things. What
     * stands in a header is in no link, and the same on every page: it is one thing. So is one value
     * that is carried along from page to page. Of a link only the address counts, whatever is
     * written in it. And a trap of the owner's is one thing with all that is in it, however somebody
     * gets there: one that its owner got wrong shuts out nobody who comes with a browser.
     */
    function aboutOf(found: Found[], opened: boolean, pathname: string, target: string): string {
        const trap = found.find(({ sign }) => sign === "tripwire")?.about;
        if (trap !== undefined) {
            return `trap ${trap}`;
        }
        if (found.length > 0 && found.every((entry) => entry.header !== undefined)) {
            return `headers ${found.map((entry) => entry.header).join(" ")}`;
        }
        if (opened) {
            return pathname;
        }
        return found.length > 0 && found.every((entry) => entry.header !== undefined || entry.about !== undefined) ? `fields ${[...new Set(found.map((entry) => entry.about ?? ""))].join("&")}` : target;
    }

    /** By which name it is counted what somebody does: whoever is let off where another is held by the same one has no part in what that one did there. */
    function countedAs(who: Who): string {
        if (!isAnothers(who, who.visitor)) {
            return who.visitor;
        }
        const login = logins.signInOf(who.things())?.id ?? loginApart(who, who.visitor);
        return login === undefined ? who.visitor : `login ${login}`;
    }

    /**
     * Whether what a person's browser asked for lately adds up: three different things that were
     * the maze's or showed a sign, within ten minutes. One is somebody's message, or a picture
     * somebody put on a page, however often it is asked for.
     */
    function strikesUp(who: Who, about: string, areOthersWords = false, isBesideThem = false): boolean {
        const at = now();
        // Of what is their own it counts too what they did with the same sign-in elsewhere. A page can have a browser show that, and a company's servers hand on what many wrote.
        const signIns = areOthersWords || who.kind === "sent" ? [] : logins.idsOf(who.things());
        // What somebody did who is held already is not theirs. Three things of their own are.
        const names = new Set([isBesideThem ? `beside ${who.visitor}` : countedAs(who), ...signIns.map((id) => `login ${id}`)]);
        const didEnough = [...names].map((name) => {
            const lately = (strikes.get(name) ?? []).filter((entry) => at - entry.at <= ODD_WINDOW_MS);
            if (!lately.some((entry) => isSameThing(entry.about, about))) {
                lately.push({ at, about, ...withIt(who) });
            }
            remember(strikes, name, lately.slice(-2 * STRIKES_ENOUGH));
            return lately.length >= STRIKES_ENOUGH;
        });
        return didEnough.includes(true);
    }

    /** What stands for whatever a request shows that the website itself had handed out: for signing in, or to one stranger alone. */
    const whatIsShown = (who: Who): number[] => [...new Set([...logins.givenOf(who.things()), ...logins.ownOf(who.things())])];

    /** The same for what somebody did that may add up to something. */
    const withIt = (who: Who): Pick<Strike, "beside" | "shown"> => ({ beside: whatIsShown(who), shown: isInFront && who.kind !== "program" ? who.things().map(({ mark }) => mark) : [] });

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
        const beside = holding ? held.beside : new Set<number>();
        // What was told of somebody who was only refused something says nothing of who did more than that.
        const isForMore = holding && held.light && !light;
        const codes = holding && !isForMore ? held.codes : new Set<string>();
        const isOpen = holding && !isForMore && (held.isOpen || !held.isTold);
        const shutAt = !holding ? Number.POSITIVE_INFINITY : logins.isNewIn(by.things(), held.began, held.shutAt) ? at : held.shutAt;
        [...whatIsShown(by), ...(ground?.beside ?? []), ...[strikes, oddities].flatMap((did) => (did.get(by.visitor) ?? []).flatMap((entry) => entry.beside))].slice(0, Math.max(0, MOST_GROUNDS - beside.size)).forEach((one) => beside.add(one));
        remember(holds, name, { until: Math.max(holding ? held.until : 0, at + forMs), since: at, began: holding ? held.began : at, light: light && (!holding || held.light), isForMissing: ground?.isForMissing === true && (!holding || held.isForMissing), isForNames: ground?.isForNames === true && (!holding || held.isForNames), shown, beside, codes, isTold: false, isOpen, shutAt, ...(grounds === undefined ? {} : { grounds }) }, MOST_HOLDS);
    }

    /**
     * Holds a visitor, and with a program every other one at its network address, for a shorter while. What
     * somebody did in a browser is held against nobody's program there but one that goes by that browser's name, and what
     * it is held for lightly against that browser alone.
     */
    function hold(who: Who, forMs = who.kind === "program" ? HOLD_MS : HOLD_PERSON_MS, light = false, ground?: Ground) {
        const isKnown = isKnownByLogin(who);
        didNow.add(who);
        // Not for what the website refused somebody, and never for what a page or another website had a person's browser ask for: that goes along with their cookies.
        (light || who.kind === "sent" ? [] : logins.idsOf(who.things())).forEach((id) => holdLogin(`login ${id}`, forMs));
        if (!isKnown) {
            holdNames(who, forMs, light, ground);
        }
    }

    /** Whether somebody is held by what they show, and not where they come from. Each address that they come by is somebody's home, and nobody there did anything. */
    const isKnownByLogin = (who: Who): boolean => isLoginHeld(who) && (holds.get(who.visitor)?.until ?? 0) <= now();

    /** Holds somebody where they come from, and under the name that they go by there. */
    function holdNames(who: Who, forMs: number, light: boolean, ground?: Ground) {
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
        if (who.kind === "program") {
            holdName(who.address, who, Math.min(forMs, HOLD_NEARBY_MS), light, ground);
        }
    }

    /**
     * Holds a visitor for the address that it asked for. A name that is only like something worth stealing is one more thing that is not there: a front end that asks for whatever its
     * visitors ask it for comes by one before long.
     */
    const holdForAsking = (who: Who, isLure: boolean) =>
        isLure ? hold(who, HOLD_COUNTED_MS, true, { of: who.visitor, stands: () => true, isForMissing: true, isForNames: true, shown: [], beside: [] }) : hold(who);

    /** Whether all that holds a visitor is what the website refused it, and the website is known by now to refuse that to everybody. */
    function isOver(who: Who): boolean {
        if (isLoginHeld(who)) {
            return false;
        }
        const held = [who.visitor, ...who.under, ...who.along, who.signedIn, who.address, beside(who)].map((name) => (name === "" ? undefined : holds.get(name))).filter((one) => one !== undefined && one.until > now());
        return held.length > 0 && held.every((one) => one?.grounds !== undefined && [...one.grounds.values()].every((stands) => !stands()));
    }

    function letGo(who: Who) {
        for (const name of [who.visitor, ...who.along, ...who.under, who.kind === "program" ? who.network : ""]) {
            holds.delete(name);
        }
        heldAs(who).forEach((name) => [heldLogins, strikes, oddities].forEach((kept) => kept.delete(name)));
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
    function letIn(request: Request, url: URL, context: MazeContext, current: LoadedPack, whoever: Who, over = false) {
        const who = asThemselves(whoever);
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

    /** What the mark may be called on this website. */
    function namesOfMarks(): Promise<string[]> {
        markedSo ??= markNames(siteKey);
        return markedSo;
    }

    /** What the plugin on this website calls something that somebody shows, where that leaves this machine. */
    async function nameOfThing(thing: Thing): Promise<string> {
        const known = namesOfThings.get(thing.mark);
        if (known !== undefined) {
            return known;
        }
        const [name] = await digests("login", [thing.text]);
        remember(namesOfThings, thing.mark, name);
        return name;
    }

    /**
     * What of all that somebody shows another copy of the plugin holds. Not where they have signed in anew since this one heard of it: there are websites where whoever does goes on with the
     * same number.
     */
    async function heldElsewhereBy(who: Who, current: LoadedPack): Promise<Thing | undefined> {
        for (const thing of current.loginsElsewhere.size === 0 ? [] : who.things()) {
            const name = await nameOfThing(thing);
            if (current.loginsElsewhere.has(name) && !logins.isNoLogin(thing.mark) && logins.signedInAt([thing]) <= (heldElsewhereSince.get(name) ?? now())) {
                return thing;
            }
        }
        return undefined;
    }

    /** Whether another copy of the plugin holds the sign-in that somebody shows. It is held here as well then, for as long as a list of the service's is good at the most. */
    async function isHeldElsewhere(who: Who, current: LoadedPack): Promise<boolean> {
        const thing = await heldElsewhereBy(who, current);
        if (thing !== undefined) {
            holdLogin(`thing ${thing.mark}`, 60_000);
        }
        return thing !== undefined;
    }

    /** For how long a mark says who somebody is: for as long as they are held, a program for a day and a person's browser for an hour. The next one at the same computer did nothing. */
    const marksFor = (headers: Headers, who: Who | null): number => ((who === null ? isShapedLikeABrowsers(headers) : who.kind !== "program") ? HOLD_PERSON_MS : HOLD_MS);
    const isNotVoid = (since: number, forMs: number): boolean => since > Math.max(voidBefore, letGoAt) && now() - since < forMs && now() - since > -60_000;

    /** Since when somebody is known who was held, by a mark of ours. Null for nearly everybody, and for whoever has signed in since: that may be the next one at the same computer. */
    async function markedAt(headers: Headers, who: Who | null): Promise<Mark | null> {
        const cookies = headers.get("cookie");
        if (cookies === null) {
            return null;
        }
        const names = await namesOfMarks();
        for (const pair of cookies.split(";")) {
            const [called, value = ""] = pair.trim().split("=");
            if (names.includes(called)) {
                const since = ((await markRead(siteKey, value)) ?? 0) * 1000;
                // It says when that was in whole seconds.
                if (isNotVoid(since, marksFor(headers, who)) && !(who !== null && logins.signedInAt(who.things()) >= since + 1000)) {
                    return { since, of: value };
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
    function hasSpread(marked: Mark, who: Who): boolean {
        if (who.kind === "program") {
            return false;
        }
        const shown = shownBy.get(marked.of) ?? new Map<string, { network: string; at: number }>();
        remember(shownBy, marked.of, shown);
        remember(shown, who.visitor, { network: who.network, at: now() });
        // On a small website somebody comes by now and then.
        const networks = new Set([...shown.values()].filter((one) => now() - one.at <= HOLD_MS).map((one) => one.network));
        if (networks.size < MANY_WITH_ONE_MARK) {
            return false;
        }
        voidBefore = now();
        for (const name of shown.keys()) {
            holds.delete(name);
            pack?.heldElsewhere.delete(name);
        }
        shownBy.delete(marked.of);
        warn("Cantic Maze gives nobody a mark for a day: something between your website and its visitors keeps pages that must not be kept, and hands one visitor's to others.");
        return true;
    }

    /**
     * Sees to it that a held visitor is known again: gives them a mark of ours. A cookie of the website's own never does for one, though nobody could see then that they were caught. Something on
     * the way may hand the same to many, and a website may go on with it on every device of whoever signs in later. The mark is put on an answer that nobody else
     * could get by asking for the same: any other may be kept on the way by something that goes by nobody's
     * word, and then everybody would get the mark with it. And only now and then: something that keeps
     * cookies has it from the first time, and on every answer it would be noticed. With the answer to what a person did it goes out whatever that is (isMarkedFor): that says then that it is
     * nobody else's, and so does whatever else the plugin gives them. Whoever goes on is given another one after a while, because it counts from when it was given.
     */
    async function marking(answer: Response, request: Request, who: Who, since: number): Promise<Response> {
        const [isForIt, has] = [isMarkedFor(who), await markedAt(request.headers, who)];
        if (now() - voidBefore < HOLD_MS || !(alone.has(answer) || isForIt) || (has !== null && !(isForIt && now() - has.since >= MARK_AGAIN_MS))) {
            return answer;
        }
        // Somebody beside them may be held by the same name, who did nothing. So a person is given one with the answer to what they did, or where they show something that is theirs alone and
        // was shown with it.
        const did = holds.get(who.visitor)?.beside;
        if (who.kind !== "program" && !didNow.has(who) && !logins.ownOf(who.things()).some((mark) => did?.has(mark) === true)) {
            return answer;
        }
        if (!isForIt && now() - (markGiven.get(who.visitor) ?? Number.NEGATIVE_INFINITY) < MARK_AGAIN_MS) {
            return answer;
        }
        remember(markGiven, who.visitor, now());
        const called = await nameForMark(request.headers);
        if (called === undefined) {
            return answer;
        }
        const headers = new Headers(answer.headers);
        if (!alone.has(answer)) {
            view.keepOut(headers, request.headers);
        }
        headers.append("set-cookie", `${called}=${await markMade(siteKey, since / 1000, who.visitor)}; ${await saidAlong(siteKey)}${isSecure(request) ? "; Secure" : ""}`);
        return madeAnew(answer, answer.body, { status: answer.status, headers });
    }

    /** For which addresses and which domain the website sets each cookie that its owner named, as far as this copy of the plugin has seen it do so. */
    const setFor = new Map<string, string>();

    function noteSetFor(cookies: string[]) {
        for (const line of loginCookies.length === 0 ? [] : cookies) {
            const called = line.split("=", 1)[0].trim();
            if (loginCookies.includes(called)) {
                const [path = "/", domain] = ["path", "domain"].map((what) => new RegExp(`;\\s*${what}=([\\w./-]{1,200})\\s*(?:;|$)`, "i").exec(line)?.[1]);
                setFor.set(called, `Path=${path}${domain === undefined ? "" : `; Domain=${domain}`}`);
            }
        }
    }

    /**
     * Has a person's browser forget the login that is all they are held for, where its owner named the cookie (loginCookies): the plugin doesn't know then how people sign in there. Somebody else may have
     * taken it from them, and done something with it. Without it they are like anybody who comes for the first time, and may sign in anew in whatever way there is. Whoever took it gains nothing: they
     * can leave it out at any time, and are held again as soon as they show it. It is said as the website itself says it when somebody signs out, and with a page that somebody opens: what a page asks
     * for by itself may be answered only once they have signed in anew. And it goes with an answer that the plugin has in hand. One that only stands for what the website is to say itself stays as it is.
     */
    function forgetting(answer: Response, request: Request, who: Who): Response {
        if (loginCookies.length === 0 || originOf(answer) === undefined || (request.headers.has("sec-fetch-dest") && !isNavigation(request.headers))) {
            return answer;
        }
        const isHeldNow = (name: string) => (heldLogins.get(name)?.until ?? 0) > now();
        const isHeldFor = (thing: Thing) => [`thing ${thing.mark}`, ...logins.idsOf([thing]).map((id) => `login ${id}`)].some(isHeldNow);
        const given = new Set(cookiesIn(answer.headers).map((line) => line.split("=", 1)[0].trim()));
        const names = loginCookies.filter((called) => {
            const shown = who.things().filter((thing) => thing.called === called);
            return shown.length > 0 && shown.every(isHeldFor) && !given.has(called);
        });
        if (names.length === 0) {
            return answer;
        }
        const headers = new Headers(answer.headers);
        if (!alone.has(answer)) {
            view.keepOut(headers, request.headers);
        }
        // What a cookie's name begins with may say that it is only for https.
        names.forEach((called) => headers.append("set-cookie", `${called}=; ${setFor.get(called) ?? "Path=/"}; Max-Age=0; HttpOnly${isSecure(request) || /^__(?:Host|Secure)-/.test(called) ? "; Secure" : ""}`));
        return madeAnew(answer, answer.body, { status: answer.status, headers });
    }

    /** What a request shows that is a mark of ours, by what it is called. It is one by what is in it: many a website calls its own login what one of them may be called. */
    async function marksIn(headers: Headers): Promise<ReadonlyMap<string, string>> {
        const ours = await namesOfMarks();
        const shown = (headers.get("cookie") ?? "").split(";").map((pair) => pair.trim().split("=")).filter(([name]) => ours.includes(name));
        const are = await Promise.all(shown.map(async ([, value = ""]) => (await markRead(siteKey, value)) !== null));
        return new Map(shown.filter((_, at) => are[at]).map(([name, value = ""]) => [name, value]));
    }

    /** What a mark may be called that somebody is given: nothing that the website calls a cookie of its own. The one that they have already gives way to it. */
    async function nameForMark(headers: Headers): Promise<string | undefined> {
        const has = new Map((headers.get("cookie") ?? "").split(";").map((pair) => pair.trim().split("=")).map(([name, value = ""]) => [name, value]));
        for (const name of await namesOfMarks()) {
            const value = has.get(name);
            if (!logins.isTheirs(name) && (value === undefined || (await markRead(siteKey, value)) !== null)) {
                return name;
            }
        }
        return undefined;
    }

    /**
     * Whether somebody in a browser is given a mark with the very answer to what they did, whatever that answer is. It is so in a Worker on Cloudflare: that stands in front of everything of the
     * website's that keeps answers.
     */
    const isMarkedFor = (who: Who): boolean => isInFront && who.kind !== "program" && didNow.has(who);

    /** Since when a visitor is held for something it did itself, or null where it is not, or where somebody else may be behind it. */
    function heldSince(who: Who | null, current: LoadedPack): number | null {
        if (who === null || who.shared || who.kind === "sent") {
            return null;
        }
        const here = holds.get(who.visitor);
        if (isAnothers(who, who.visitor)) {
            return null;
        }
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
        const name = countedAs(who);
        const lately = (oddities.get(name) ?? []).filter((entry) => at - entry.at <= ODD_WINDOW_MS);
        for (const found of odd) {
            const about = found.header ?? found.about ?? pathname;
            if (!lately.some((entry) => entry.sign === found.sign && isSameThing(entry.about, about))) {
                lately.push({ sign: found.sign, at, about, ...withIt(who) });
            }
        }
        remember(oddities, name, lately.slice(-4 * ODD_REPEATS));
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

    /**
     * By which name every other copy of the plugin knows somebody who is held here by the sign-in that they show, and by which others where the owner named several cookies. None where it takes
     * several to know it.
     */
    async function namesShown(who: Who, knowsAlso: boolean): Promise<{ login?: string; also?: string[] }> {
        const [things, isHeld] = [who.things(), (name: string) => (heldLogins.get(name)?.until ?? 0) > now()];
        const signIn = logins.signInOf(things);
        const thing = things.find(({ mark }) => isHeld(`thing ${mark}`)) ?? (signIn !== undefined && isHeld(`login ${signIn.id}`) ? logins.soleOf(things) : undefined);
        if (thing === undefined) {
            return {};
        }
        const others = knowsAlso ? logins.namedIn(things).filter((one) => one.mark !== thing.mark && logins.idsOf([one]).some((id) => isHeld(`login ${id}`))) : [];
        return { login: await nameOfThing(thing), ...(others.length > 0 ? { also: await Promise.all(others.slice(0, MOST_ALSO).map(nameOfThing)) } : {}) };
    }

    /**
     * Until when whoever connects from an address is held for something that they did when they came plainly. Where nobody finds out what stands in front, what they
     * write into a later request about a server on the way would make it nobody's, and let them go.
     */
    const caughtPlainly = new Map<string, number>();
    const whose = (request: Request, context: MazeContext, current: LoadedPack): Visitor => {
        const who = visitorOf(request, context, current);
        const connected = context.connected ?? "";
        return !who.vouched && who.isManys !== true && (caughtPlainly.get(connected) ?? 0) > now() ? { clientIp: connected, vouched: true } : who;
    };

    /** Whom the website's own log has named already, and until when that holds. */
    const saidOf = new Map<string, number>();
    /** How many lines each network was worth lately. Somebody who goes by another name with every request fills nobody's log. */
    const linesOf = new Map<string, { since: number; count: number; last: number }>();
    let isHintSaid = false;

    /** Something that somebody else wrote, as it may stand in a log: on one line, in plain letters, and not for ever. */
    const plainly = (text: string, most: number): string => {
        const plain = text.replace(/[^\x20-\x7e]/g, "?");
        return plain.length > most ? `${plain.slice(0, most)}...` : plain;
    };

    /**
     * Where the plugin guards by itself there is no private page. So the website's own log says whom it locked out, once for each of them, and why. Of what they asked for it
     * says as much as the service would be told, and nothing that opens a door.
     */
    function sayCaught(request: Request, url: URL, context: MazeContext, current: LoadedPack, told: Told) {
        // The service is given no name for somebody who is held by nothing but their sign-in. The owner reads of them all the same, once for each place that they do something from. Whoever only
        // shows that sign-in again did nothing: it may be the one whose it is.
        const byLogin = told.who === null && told.by != null && !told.tripped.includes("marked") && isKnownByLogin(told.by) ? told.by : null;
        const name = told.who?.visitor ?? (byLogin?.signedIn || byLogin?.visitor) ?? "";
        const { clientIp } = whose(request, context, current);
        const whom = `${plainly(clientIp, 60)} (${plainly(request.headers.get("user-agent") ?? "", 80) || "it says no name"})`;
        if (told.letIn === true) {
            if (saidOf.delete(name)) {
                warn(`Cantic Maze let ${whom} back in: ${told.over === true ? "it had only been refused what everybody was refused" : "it signed in properly, and had only been refused things before"}.`);
            }
            return;
        }
        const until = Math.max(now() + HOLD_COUNTED_MS, holds.get(name)?.until ?? 0, ...(byLogin === null ? [] : heldAs(byLogin).map((one) => heldLogins.get(one)?.until ?? 0)));
        if (told.who !== null && name !== "" && told.watch !== true && clientIp === context.connected) {
            remember(caughtPlainly, clientIp, until);
        }
        const [sign] = told.tripped;
        // What is only noted of somebody is one line, and what they are locked out for after that another.
        const saidAs = told.noted === true ? `noted ${name}` : name;
        if (name === "" || sign === undefined || (saidOf.get(saidAs) ?? 0) > now()) {
            return;
        }
        remember(saidOf, saidAs, until);
        if (!isStillRoom(linesOf, visitorNetwork(clientIp), LINES_AN_HOUR)) {
            if (linesOf.get(visitorNetwork(clientIp))?.count === LINES_AN_HOUR + 1) {
                warn(`Cantic Maze ${told.watch === true ? "would lock" : "locked"} out more of them at ${plainly(clientIp, 60)}. For an hour nothing more is written down of that address.`);
            }
            return;
        }
        const why = because(sign, plainly(pathWithoutSecrets(url.pathname), 120), "your site");
        const hours = Math.round((until - now()) / HOLD_COUNTED_MS);
        if (told.noted === true) {
            warn(`Cantic Maze noticed ${whom}, because it ${why}. It locks out nobody for that alone, so nothing happened.`);
            return;
        }
        if (told.watch === true) {
            warn(`Cantic Maze would lock out ${whom}, because it ${why}. It only watches, so nothing happened.`);
            return;
        }
        const hint = isHintSaid ? "" : ` It isn't told. To let everybody go, ${isShared ? 'change the text behind "alone:"' : options.kind === "front" ? "restart this container" : "restart your site"}.`;
        isHintSaid = true;
        warn(`Cantic Maze locked out ${whom} for ${hours > 1 ? `${hours} hours` : "an hour"}, because it ${why}.${hint}`);
    }

    /**
     * What is told of what somebody in a browser showed who is held for something they did, now and with each thing that added up to it. Everybody with the very same browser at their address goes by
     * the same name, and by this the other copies of the plugin tell them from each other (apartFrom). On Cloudflare there are always others, and elsewhere hardly ever.
     */
    async function codesTold(current: LoadedPack, headers: Headers, { by, who, watch, anew = [] }: Told): Promise<{ shown?: string[] }> {
        if (!isInFront || by === undefined || who === null || who.kind === "program" || watch === true || !current.knowsShown) {
            return {};
        }
        if (by === null) {
            return { shown: [] };
        }
        // It is worth something only of whoever has a mark, or is given one now. Where the website answers this itself they get it with the next thing that they ask for here.
        const isMarked = (await markedAt(headers, by)) !== null || (isMarkedFor(by) && now() - voidBefore >= HOLD_MS && (await nameForMark(headers)) !== undefined);
        if (!isMarked) {
            return {};
        }
        const names = [by.visitor, countedAs(by), ...logins.idsOf(by.things()).map((id) => `login ${id}`)];
        const before = [...new Set(names)].flatMap((name) => [strikes, oddities].flatMap((did) => (did.get(name) ?? []).filter(({ at }) => now() - at <= ODD_WINDOW_MS)));
        const earlier = before.sort((one, other) => other.at - one.at).map((strike) => strike.shown.flatMap((mark) => codeOf.get(mark) ?? []));
        const shown = latestOf([await codesOf(renewed(by.things(), anew)), ...earlier], await codeOfName(""));
        // What it is held along with is held for the same: an old browser goes by the name of a program as well.
        const here = [by.visitor, ...by.along].flatMap((name) => holds.get(name) ?? []);
        here.forEach(({ codes }) => shown.slice(0, Math.max(0, MOST_GROUNDS - codes.size)).forEach((code) => codes.add(code)));
        // Of somebody who shows more than that nothing is said, and then nobody is let off for it.
        if (shown.length > MOST_CODES) {
            return {};
        }
        here.forEach((held) => Object.assign(held, { isTold: true }));
        return { shown };
    }

    async function tell(request: Request, url: URL, context: MazeContext, current: LoadedPack, told: Told, body: Uint8Array): Promise<Response | null> {
        if (current.isAlone === true) {
            if (isByItself) {
                sayCaught(request, url, context, current, told);
            }
            return null;
        }
        const asEver = {
            method: context.method ?? request.method,
            // At one of the website's own addresses a part of it may open a door, and be somebody's own.
            path: told.observe && !told.whole ? pathWithoutSecrets(url.pathname) : url.pathname,
            query: told.whole ? url.search : told.query ? withoutSecrets(url.search) : "",
            ip: whose(request, context, current).clientIp,
            userAgent: request.headers.get("user-agent") ?? "",
            headers: forwardedHeaders(request.headers, told.whole),
            bodyBase64: encodeBase64(body),
            observe: told.observe,
        };
        // An older service turns away a request with anything in it that it does not know.
        // A program can say that another website sent it. Nobody has one do that, so it is itself, by whatever name it is known.
        const isCertain = told.certain === true || (told.who?.kind === "program" && isAnothersDoing(request.headers, namesOf(url, request.headers)));
        const tripped = told.tripped.map((sign) => (current.knowsSigns.has(sign) ? sign : (SAID_BEFORE.get(sign) ?? sign)));
        const named = told.noted === true ? null : told.who;
        const more = { held: told.held, tripped, lure: told.lure, visitor: named?.visitor ?? "", address: named?.address ?? "", ...(isCertain && current.knowsCertain ? { certain: true } : {}) };
        const names = current.knowsLogins && told.shows != null ? await namesShown(told.shows, current.knowsAlso) : {};
        const shown = await codesTold(current, request.headers, told);
        const watched = current.knowsWatching ? { watch: told.watch === true, ...(told.letIn === true ? { letIn: true } : {}), ...(told.over === true && given.handed?.knowsOver === true ? { over: true } : {}), ...(told.sent === true && given.handed !== null ? { sent: true } : {}) } : {};
        const isCheck = request.headers.has(TEST_HEADER) && request.headers.get(TEST_HEADER) === (await testToken());
        return call("/v1/maze", {
            method: "POST",
            headers: { "content-type": "application/json", ...(isCheck ? { [UP_HEADER]: String(Math.max(0, now() - madeAt)) } : {}) },
            body: JSON.stringify(current.knowsHolding ? { ...asEver, ...more, ...watched, ...names, ...shown } : asEver),
        });
    }

    /** What the website says with everything, as this plugin heard it (house.ts), and by the service's list as long as it did not. */
    function withEverything(type: string, current: LoadedPack | null): { headers: Headers; like: Lines } {
        const [headers, asEver] = [new Headers(), house.says(type)];
        const listed = Object.entries(current?.headers ?? {}).filter(([name, value]) => typeof value === "string" && answerHeader(name, value) !== null);
        for (const [name, value] of asEver?.headers ?? listed) {
            trySet(headers, name, value);
        }
        return { headers, like: asEver?.like ?? [] };
    }

    /**
     * The maze's answer as it goes out: only what an answer may carry (rule 5), and what the website says with everything.
     * own is whether it stands at an address that is the maze's by this website's own mark: only there is a form more than ink.
     */
    function answerFrom(reply: MazeReply, current: LoadedPack, method: string, own: boolean, request: Request, isProgram: boolean): Response {
        const pairs = (Array.isArray(reply.headers) ? reply.headers : []).filter((pair) => Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "string");
        const { headers, like } = withEverything(pairs.find(([name]) => name.toLowerCase() === "content-type")?.[1] ?? "", current);
        const fromMaze = new Set<string>();
        for (const pair of pairs) {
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
        if (mayRun && !(isProgram && isInertPage(type, new TextDecoder().decode(said), (address) => own && (inArea(current, address) || current.addresses.get(address) === "marked" || decoys.has(address))))) {
            headers.set("content-security-policy", own ? APART_WITH_FORMS : APART);
            headers.set("x-content-type-options", "nosniff");
        }
        view.keepOut(headers, request.headers);
        const status = validStatus(reply.status ?? 200);
        const body = method === "HEAD" || hasNoBody(status) ? null : said;
        const answer = writtenLike(new Response(body, { status, headers }), { headers: like });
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
            const answer = await view.answer(askingOf(context, url, method, request, who, earlier));
            const out = thingsSet(cookiesIn(answer.headers), false);
            if (who !== null && method === "GET") {
                // By what a stranger is handed along with a page they are told from whoever is beside them (marking).
                logins.handsOut(who.things(), out);
            }
            out.forEach(({ mark }) => remember(asAStranger, mark, true));
            // What they have already is not handed to them once more. Where it is the same, it is what every stranger has.
            logins.givesAnybody(thingsSet(cookiesIn(originOf(answer)?.shown.headers ?? new Headers()), false));
            return answer;
        } catch {
            return busy();
        }
    }

    /** One request, as view.ts has to know it. */
    function askingOf(context: MazeContext, url: URL, method: string, request: Request, who: Who | null, earlier: boolean): Asking {
        const { clientIp, vouched } = pack === null ? toldBy(context) : whose(request, context, pack);
        return { request, url, target: context.target ?? url.pathname + url.search, method, website: context, visitor: who?.visitor ?? "", address: vouched && isPublicAddress(clientIp) ? clientIp : "", earlier };
    }

    // ---- What the website gives to whom (rule 17).

    /** Addresses that the website's own log was told of, where the plugin guards by itself, and how many at the most. */
    const openSaid = new Set<string>();
    const MOST_OPEN_SAID = 20;

    /** Tells the service of one of the website's addresses, where it knows what that means. The same is not told again for an hour. */
    function tellOfDoor(door: { door: string; gives?: Loot; kept?: boolean; caller?: string; tool?: string; guard?: boolean } | { relay: string }): Promise<unknown> {
        const said = JSON.stringify(door);
        if (isByItself && "door" in door && door.gives !== undefined && !openSaid.has(door.door) && openSaid.size < MOST_OPEN_SAID) {
            openSaid.add(door.door);
            warn(`Cantic Maze: ${plainly(door.door, 120)} gives ${door.gives === "keys" ? "a key" : "people's details"} to whoever asks, without a sign-in. If that isn't meant to be, have your site ask who it is.`);
        }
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
        if (isNothing(status) && isNamedByDigest(pathname)) {
            // That says nothing of whoever asks (weigh.ts).
            return;
        }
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
            takenLately.delete(`${signIn} ${headers.get("user-agent")}`);
        } else if (isGiven && given.takes(what, signIn) && who.kind === "program") {
            // One that asks on behalf of many may do so from another place every time: then only how it looks says so.
            for (const name of [who.program, who.look]) {
                if (relays.note(name, String(signIn))) {
                    // So that every copy of the plugin knows it, and this one still does when it was started again.
                    void tellOfDoor({ relay: name });
                }
            }
        }
        const itself = isGiven && signIn !== undefined && given.isClosed(what) ? `${signIn} ${headers.get("user-agent")}` : "";
        if (itself !== "" && (takenLately.get(itself) ?? 0) <= now()) {
            // It is given to nobody who shows nothing: the website goes by something that was shown. The same is not looked at again with every request.
            remember(takenLately, itself, now() + TAKEN_AGAIN_MS);
            logins.takes(who.things());
            tokens.makes(who.things(), false);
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

    /**
     * Notes what the website handed out with an answer, in its cookies or, where said is given, in what it says. Whoever signs in says their name at an address for that. What somebody is given
     * at the other addresses that have to do with it, another token say, may be for somebody else.
     */
    function handedOut(request: Request, url: URL, context: MazeContext, method: string, { status, type, to }: Said, cookies: string[], said?: Thing[]) {
        // Where only the owner's word says which cookie is a login, somebody who comes back from signing in elsewhere begins anew with the one that they get.
        const isBack = loginCookies.length > 0 && isBackFromSigningIn(method, url, request.headers, namesOf(url, request.headers));
        // Whoever is signed in already may be putting somebody else on the list, and their own cookie comes along with every answer.
        const isNew =
            ((said?.length ?? 0) > 0 || setsALogin(cookies)) && tookIt(method, url, { status, type, to }) && signsUp(request, url, context, method) && logins.seenIn(thingsIn(request.headers, url)) === undefined;
        const signsIn = isNew || (isSignedInBy(url.pathname, status, cookies) && (isBack || (method !== "GET" && method !== "HEAD" && isAboutSignIn(url.pathname))));
        const out = said ?? thingsSet(cookies, signsIn);
        tokens.makes(out, true);
        if (said !== undefined && said.length > 0 && !isNew) {
            wasRight(context);
        }
        if (!signsIn && out.length === 0) {
            return;
        }
        try {
            const shown = thingsIn(request.headers, url);
            if (!signsIn) {
                logins.handsOut(shown, out);
                return;
            }
            const name = isNew || isSignIn(url.pathname) ? nameTyped(request.headers.get("content-type") ?? "", sentWith.get(context)?.look.beginning() ?? "") : "";
            // That they are somebody else than whoever is held nobody can say of somebody who made an account just now.
            const signIn = logins.signsIn(shown, out, name, !isNew && tookIt(method, url, { status, type, to }), broughtBy.get(context));
            if (signIn !== undefined) {
                broughtBy.set(context, signIn);
            }
        } catch {
            // The website has answered by now, and that is worth more than what could be learnt from it.
        }
    }

    /** Whether somebody makes an account for themselves, with a name and a password. Many a website signs them in with that at once. */
    const signsUp = (request: Request, url: URL, context: MazeContext, method: string): boolean =>
        method === "POST" && isSignUp(url.pathname) && typesAPassword(request.headers.get("content-type") ?? "", sentWith.get(context)?.look.beginning() ?? "");

    /** Has the answer to a sign-in, or to whoever comes for another token, looked at for the one in it: it goes out at once, whatever comes of that. */
    function tokensOf(request: Request, url: URL, context: MazeContext, method: string): Due | null {
        const isIn = isAboutSignIn(url.pathname);
        if (method !== "POST" || !(isIn || signsUp(request, url, context, method)) || (context.answers === true && context.through !== undefined)) {
            return null;
        }
        const wrong = saidLater<boolean>();
        const look: Look = (status, type, text) => {
            wrong.says(saysItWasWrong(type, text));
            if (isPage(type)) {
                return null;
            }
            const said = status >= 200 && status < 300 ? thingsSaid(type, text) : [];
            if (said.length > 0) {
                handedOut(request, url, context, method, { status, type, to: "" }, [], said);
            }
            return null;
        };
        if (isIn) {
            // A page is read as well: by most websites it is the one again that somebody typed a wrong password on (asCounted).
            look.ofPages = true;
            toBeRead.set(look, wrong.what);
        }
        return { look, isSample: true };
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

    /** Whether the website sends somebody on to where one signs in, be that at the website of somebody else. */
    function leadsToASignIn(to: string, url: URL): boolean {
        try {
            const { host, pathname } = new URL(to, url);
            return to !== "" && (host !== url.host || isAboutSignIn(pathname) || SIGNS_IN_TOO.test(pathname));
        } catch {
            return false;
        }
    }

    /** Notes where the website turns somebody away with what they have in the cookie that its owner named as the login: whoever is not signed in may have something in it as well. */
    function noteRefusal(who: Who, url: URL, status: number, to: string) {
        if (loginCookies.length > 0 && (status === 401 || (status >= 300 && status < 400 && leadsToASignIn(to, url)))) {
            logins.turnsAway(who.things(), who.network);
        }
    }

    /**
     * Whether an address is for whoever is signed in, by what the website answers a stranger there: it turns them away, or sends them to where one signs in. Many a website sends whoever comes for the
     * first time somewhere else, to choose a country say, and any cookie at all gets them past that.
     */
    function isForWhoeverIsSignedIn(strangers: Response, url: URL): boolean {
        const { status = 0, headers } = originOf(strangers)?.shown ?? {};
        return status === 401 || status === 403 || (status >= 300 && status < 400 && leadsToASignIn(headers?.get("location") ?? "", url));
    }

    /** Whether the website sends somebody on to the very place where it sends a stranger. What it says along with that may be new each time: whoever signs in at Microsoft or Google is given a number for it. */
    function isSentLikeAStranger(to: string, strangers: Response, url: URL): boolean {
        const placeOf = (said: string | null | undefined): string | null => {
            try {
                const { origin, pathname } = new URL(said ?? "", url);
                return said === null || said === undefined || said === "" ? null : origin + pathname;
            } catch {
                return null;
            }
        };
        const place = placeOf(to);
        return place !== null && place === placeOf(originOf(strangers)?.shown.headers.get("location"));
    }

    /**
     * What goes out to somebody who may be signed in as somebody else than whoever is held (mayBeSignedIn), once the website has answered them: null for that very answer, where it takes their login, and
     * otherwise what it answers a stranger. Where it says that they have the page already, or sends them on to one of theirs, it takes it as well.
     */
    function afterTrial(request: Request, context: MazeContext, current: LoadedPack, status: number, cookies: string[], to: string): Response | null {
        const { who, strangers } = onTrial.get(context) as { who: Who; strangers: Response };
        const url = new URL(request.url);
        const isSentOn = status >= 300 && status < 400 && to !== "" && !leadsToASignIn(to, url);
        // A live connection that is open (101) is one that it takes their login for, as any page is.
        if (status === 101 || (status >= 200 && status < 300) || status === 304 || isSentOn) {
            triesOf(who).delete(triedAs(who));
            logins.takes(who.things());
            tokens.makes(who.things(), false);
            dropped(strangers.body);
            return null;
        }
        // Only what came to nothing counts: a page of theirs asks for thirty things at once.
        const tries = triesOf(who);
        tries.set(triedAs(who), (tries.get(triedAs(who)) ?? 0) + 1);
        if (status === 401) {
            // One made-up sign-in after the other is guessing, also of somebody who is held.
            learn(request, url, context, current, who, (context.method ?? request.method).toUpperCase(), status);
        }
        // What the website hands out in the place of a cookie that they have is theirs: the one they have may be worth nothing from now on.
        const has = new Set((request.headers.get("cookie") ?? "").split(";").map((pair) => pair.split("=")[0].trim()));
        const anew = cookies.filter((line) => has.has(line.split("=")[0].trim()));
        if (anew.length === 0) {
            return strangers;
        }
        if (status === 401 || isSentLikeAStranger(to, strangers, url)) {
            // They are nobody to the website, and that is a guest's. An old tab that shows another one with every answer would use up all the tries that their colleagues have.
            thingsSet(anew, false).forEach(({ mark }) => remember(asAStranger, mark, true));
        }
        const headers = new Headers(strangers.headers);
        anew.forEach((line) => headers.append("set-cookie", line));
        return madeAnew(strangers, strangers.body, { status: strangers.status, headers });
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
                warn(`Cantic Maze keeps back what your website gives at ${address} to somebody who is not signed in: ${loot === "keys" ? "a key that opens something" : "people's details"}. In a week nobody in a browser was given any there, so it looks forgotten. If it is meant for everybody, ${isByItself ? `set CANTIC_NEVER=${address} where your site runs` : "say so on your private page"}.`);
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
     * likes. So is a server that asks on behalf of many, each of whom looks through what is theirs. And so is every program but those that a person runs by hand: a front end may have one customer
     * who works through twenty orders, and a shop four tills.
     */
    function mostGivenTo(who: Who, url: URL, headers: Headers): number | undefined {
        const { enough, leaks } = rules();
        if (who.signedIn === "" || !who.isByHand || !leaks.peoples.test(url.pathname) || isRelay(who.look)) {
            return undefined;
        }
        // The sign-in itself says so wherever it is shown, once the website was seen to hand it out for a name and a password.
        const isPersons = logins.seenIn(who.things()) !== undefined || [who.program, ...(showsBy(headers) === "a cookie" ? [who.place] : [])].some((from) => (signedInFrom.get(from) ?? 0) > now());
        if (!isPersons) {
            return undefined;
        }
        return given.isGuarded(doorNamed(url.pathname)) ? Math.ceil(enough.records / 3) : enough.records;
    }

    /**
     * What the records are counted by that a tool is given: the sign-in that it uses, wherever it comes from, or else what it shows at its address. Not whose account that is. Several people may
     * have one, and whoever had their password stolen has a script of their own.
     */
    function countedBy(who: Who): string {
        const signIn = logins.signInOf(who.things());
        return signIn === undefined ? who.signedIn || who.visitor : `tool ${signIn.id}`;
    }

    /** One request, as worth.ts has to know it. */
    const passingOf = (who: Who, url: URL, headers: Headers, signsIn = false): Passing => ({
        pathname: url.pathname,
        isProgram: who.kind === "program",
        bare: !carriesSignIn(headers),
        signsIn,
        mostGiven: mostGivenTo(who, url, headers),
        isCompared: inHand(who) !== undefined,
        walker: countedBy(who),
        visitor: who.visitor,
        crowd: who.crowd,
        network: who.network,
        shared: who.shared,
    });

    /**
     * Has a program wait that reads people's records with one person's sign-in, where as many of them are on their way already as it is given at all: whoever asks for a hundred at the
     * same moment gets no more of them than whoever asks for one after the other. Nobody else ever waits here.
     */
    async function waitsItsTurn(who: Who, url: URL, headers: Headers, context: MazeContext, isHeldByNow: () => boolean): Promise<void> {
        const one = passingOf(who, url, headers);
        const { shape, record } = shapeOf(inShort(url));
        const most = one.mostGiven;
        // Where nobody sees how the website answers, nobody can say when one of them has arrived.
        if (most === undefined || record === "" || (context.answers !== true && context.through === undefined)) {
            return;
        }
        const name = countedBy(who);
        const under = onTheirWay.get(`${name} ${shape}`) ?? new Map<object, { record: string; since: number }>();
        remember(onTheirWay, `${name} ${shape}`, under);
        /** Whether what is on its way may be the last that it is given: there is nothing to wait for where nothing is. */
        const isEnough = () => {
            [...under].filter(([, each]) => now() - each.since > LONGEST_TURN_MS).forEach(([key]) => under.delete(key));
            const others = new Set([...scales.handedAt(name, shape), ...[...under.values()].map((each) => each.record)]);
            others.delete(record);
            return under.size > 0 && Math.max(others.size, context.answers === true ? 0 : worth.walked(one)) >= most;
        };
        // What the clock says may stand still. Nobody waits for longer than that.
        for (let turn = 0; turn * A_TURN_MS < LONGEST_TURN_MS && !isHeldByNow() && isEnough(); turn++) {
            await new Promise((resolve) => setTimeout(resolve, A_TURN_MS));
        }
        const itself = {};
        under.set(itself, { record, since: now() });
        arrives.set(context, () => void under.delete(itself));
    }

    // ---- How the website answers a program (rule 9).

    /** Whether the answer to a request is counted: to anything but a call from another service, and a file a page is made of. */
    function isWeighed(url: URL, method: string): boolean {
        return (isApi(url.pathname) || !HANDED_TO_ANYONE.test(url.pathname)) && !isCallback(method, url.pathname) && method !== "OPTIONS";
    }

    /**
     * Holds logins for what a tool did with them: for tools, wherever they are shown, and nobody else who comes by the same way. counted is what each is counted by (countedBy), and name the
     * plugin's own for the program that shows it. The service is told of the one that was shown last. Returns whether they are held: not where the website only watches, or the sign is only noted.
     */
    function holdsLogins(request: Request, url: URL, context: MazeContext, current: LoadedPack, who: Who, sign: Sign, of: { counted: string; name: string }[]): boolean {
        const noted = rules().noted.has(sign);
        const watching = noted || isWatching(current);
        for (const { counted, name } of watching ? [] : of) {
            if (counted.startsWith("tool ")) {
                holdLogin(counted, HOLD_COUNTED_MS);
            }
            holdName(name, who, HOLD_COUNTED_MS, false);
        }
        if (!watching || current.knowsWatching) {
            const told: Told = { whole: false, query: true, who: { ...who, visitor: who.signedIn || who.visitor, address: "" }, held: !watching, tripped: [sign], lure: false, observe: true, watch: watching, noted };
            const hit = tell(request, url, context, current, told, new Uint8Array(0)).catch(() => null);
            context.waitUntil?.(hit);
        }
        return !watching;
    }

    /** Somebody's login in a tool that a person runs by hand, where the website was seen to hand it out: only of those it is known that two are two people's (hands.ts). */
    function inHand(who: Who): InHand | undefined {
        const signIn = who.isByHand && !rules().off.has("accounts") ? logins.seenIn(who.things()) : undefined;
        return signIn === undefined ? undefined : { id: signIn.id, whose: signIn.whose, name: who.signedIn || who.visitor };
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
        const typed = isAboutSignIn(url.pathname) ? (sentWith.get(context)?.look.beginning() ?? "") : "";
        const signsIn = isSignIn(url.pathname) || typesAPassword(request.headers.get("content-type") ?? "", typed);
        const tried = typed === "" ? undefined : markOf(triedIn(request.headers.get("content-type") ?? "", typed));
        const named = signsInAs(request.headers.get("content-type") ?? "", typed);
        const hasKey = ["a key", "a token"].includes(showsBy(request.headers)) || (!carriesSignIn(request.headers) && isOnesOwn);
        const isSystems = hasKey && program && !hasJustSignedIn(who);
        const isProven = isSystems && given.isKnown(signInOrKey(request.headers, url));
        // A script on a page may ask of each of thirty courses whether there is a certificate, and be told of most that there is nothing. Whoever is told that they may not has asked for somebody else's.
        const isAskedInVain = isNothing(status) && isAScripts(request.headers) && isPagesDoing(request.headers);
        const isShown = !program && status >= 400 && (isPartOfAPage(request.headers) || isFetchedAhead(request.headers) || isAskedInVain);
        const asked = { method, pathname: inShort(url), isShown, bare, hasKey, isSystems, isProven, isOnAShelf: isLookedUp(url.pathname), isChallenge, signIn: signInMark(request.headers), mark: who.shows(), beside: () => whatIsShown(who), guess: guessMark(request.headers), signsIn, isAnApps: !isRunByHand(request.headers) && !/^basic /i.test(request.headers.get("authorization") ?? ""), tried, named: named === "" ? "" : `${markOf(named)}`, readsPages: (readers.get(who.visitor) ?? 0) > now(), suspect: (program && isLikeAHunter(request.headers)) || [who.visitor, program ? who.network : who.crowd].some((name) => isFromBefore(name, current)), part: !program && isPartOfAPage(request.headers) };
        const counted = mostGiven === undefined ? "" : countedBy(who);
        if (counted !== "" && scales.answered(counted, { ...asked, mostGiven, walked }, status) === "harvest") {
            // One person's record after another, all with one sign-in.
            if (!isWatching(current)) {
                scales.servedAt(counted).forEach(guard);
            }
            scales.forget(counted);
            return holdsLogins(request, url, context, current, who, "harvest", [{ counted, name: who.signedIn }]);
        }
        const login = inHand(who);
        const several = login === undefined ? [] : hands.answered(who.program, { host: url.host, pathname: url.pathname, method }, login, status);
        if (several.length > 0) {
            // It asks as one person for what it was given as another.
            const isHeld = holdsLogins(request, url, context, current, who, "accounts", several.map(({ id, name }) => ({ counted: `tool ${id}`, name })));
            hands.forget(who.program, isHeld ? 0 : HOLD_COUNTED_MS);
            if (isHeld) {
                return true;
            }
        }
        // Once for the name it goes by, and once for all of its kind at its address: a hunt that is
        // spread over many names is one hunt. Many people's programs, or their browsers, come to
        // more than one person's, so what is taken together there has to be a great deal.
        const byName = who.shared ? null : on.answered(who.visitor, { ...asked, isOnes: true }, status, who.network);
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
            const ground = stands === null ? undefined : { of: itsName, stands, isForMissing: sign === "walked" || sign === "census", isForNames: sign === "walked" || (sign === "census" && isShownToAll(url.pathname)), shown: of.shownBy(itsName), beside: of.besideOf(itsName) };
            hold(who, HOLD_COUNTED_MS, light, ground);
            if (byName === null) {
                // It took everything of its kind at this address to add up, so that is what is held.
                holdName(program ? who.network : who.crowd, who, program ? HOLD_NEARBY_MS : HOLD_COUNTED_MS, true, ground);
            }
            for (const held of [who.visitor, itsName].flatMap((name) => holds.get(name) ?? [])) {
                if (sign === "sign-in") {
                    // Where somebody guesses passwords nobody is let in by one.
                    held.shutAt = now();
                }
                held.isOfMany = sign === "many-names" && held.light;
            }
            // It is counted afresh from here on. Others at that address may go on, and each of their requests would come to the same once more.
            of.forget(itsName);
            if (byName !== null && !program) {
                // What one person is held for by the name of their browser counts against nobody beside them: the next in that office who follows one dead link did nothing.
                people.forget(who.crowd);
            }
        }
        if (!watching || current.knowsWatching) {
            // Of passwords that somebody guessed and of records that they went through nobody can say any more who it was. What was only refused changes nothing for anybody but whoever is told of.
            const by = MADE_UP_FOR.has(sign) ? who : undefined;
            const told: Told = { whole: false, query: true, who: namedTo(who), by, held: !watching, tripped: [sign], lure: false, observe: true, watch: watching };
            const hit = tell(request, url, context, current, told, new Uint8Array(0)).catch(() => null);
            context.waitUntil?.(hit);
        }
        return !watching;
    }

    /** Under which names the service passes on that a visitor is held: nobody's, where they are several people's. What somebody did in a browser is held against nobody else's program there. */
    const namedTo = (who: Who | null): Who | null =>
        who === null || who.shared || isKnownByLogin(who) ? null : isSomebodys(who) ? { ...who, visitor: who.signedIn, address: "" } : who.kind === "program" ? who : { ...who, address: "" };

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
        const one = who === null ? null : passingOf(who, url, request.headers, signsIn);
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
        if (signsIn) {
            // What it was handed for that is known before it has it: its next request may be there in no time.
            await looked;
        }
        handedOut(request, url, context, method, whatItSays(shown), cookiesIn(shown.headers));
        learned(shown.status);
        if (who !== null) {
            noteRefusal(who, url, shown.status, whatItSays(shown).to);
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
        if (isNothing(shown.status) && offer.isPersons) {
            offer.noted(cookiesIn(shown.headers));
            return passedBack(shown, method);
        }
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

    /** Whether what a sign-in was answered with says that it was wrong, once that has been read: by the look, and by the request once somebody has fetched the look for it. */
    const toBeRead = new WeakMap<Look, Promise<boolean>>();
    const wasWrong = new WeakMap<MazeContext, Promise<boolean>>();

    function lookAt(context: MazeContext): Look | null {
        const look = looks.get(context) ?? null;
        const read = look === null ? undefined : toBeRead.get(look);
        if (read !== undefined) {
            wasWrong.set(context, read);
        }
        return look;
    }

    /** The status by which an answer counts: where a password was typed, and the website said in its own way that it was wrong (signed.ts), it is that of a wrong one. */
    async function asCounted(request: Request, url: URL, context: MazeContext, method: string, status: number, to: string): Promise<number> {
        if (method !== "POST" || status < 200 || status >= 400 || !isAboutSignIn(url.pathname) || !typesAPassword(request.headers.get("content-type") ?? "", sentWith.get(context)?.look.beginning() ?? "")) {
            return status;
        }
        const isWrong = status >= 300 ? leadsBack(url.pathname, to) : (await within(wasWrong.get(context), READ_WITHIN_MS)) === true;
        return isWrong ? 401 : status;
    }

    async function answered(request: Request, context: MazeContext, status: number, cookies: string[] = [], isChallenge = false, type = "", to = "", said?: () => Lines): Promise<void> {
        try {
            if (onTrial.has(context)) {
                // The website's answer went out without the plugin being asked. What it says of their login counts all the same.
                const strangers = await instead(request, context, status, cookies, to);
                if (strangers !== null) {
                    dropped(strangers.body);
                    return;
                }
            }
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
                    offer.noted(cookies);
                    return;
                }
            }
            if (said !== undefined && status === 200 && method === "GET" && !isNever(url.pathname) && !carriesSignIn(request.headers)) {
                house.hears(type, url.pathname, () => visitorNetwork(whose(request, context, current).clientIp), said);
            }
            // Whatever the handler leaves alone is left alone here too. An address on the service's list may be the website's own all the same, and one that people sign in at.
            if (
                isNever(url.pathname) ||
                carriesCookie(request.headers.get("cookie"), sessionCookies) ||
                (await isTheServices(request.headers)) ||
                (!isWeighed(url, method) && !signingIn.has(context)) ||
                inArea(current, url.pathname) ||
                (current.addresses.has(url.pathname) && isNothing(status))
            ) {
                return;
            }
            noteSetFor(cookies);
            if (cookies.length > 0 || isSignIn(url.pathname)) {
                handedOut(request, url, context, method, { status, type, to }, cookies);
            }
            const { clientIp: ip, vouched } = whose(request, context, current);
            if ((ip !== "" && !isPublicAddress(ip)) || isSearchEngine(ip, vouched)) {
                return;
            }
            view.note(method, url.pathname, status, request.headers);
            const who = await whoIs(ip, request.headers, url, vouched, isAnothersDoing(request.headers, namesOf(url, request.headers)));
            if (who === null) {
                return;
            }
            const counts = await asCounted(request, url, context, method, status, to);
            if (!isWatching(current) && isOver(who)) {
                letIn(request, url, context, current, who, true);
            }
            const wasHeld = !isWatching(current) && isHeld(who, current, method, url.pathname);
            noteTried(request, url, context, current, method, counts, { status, type, to }, cookies);
            if (wasHeld) {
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
                    learn(request, url, context, current, who, method, counts, 0, isChallenge);
                }
                // What else a held visitor sends only gets here where it was let try to sign in.
                return;
            }
            if (!theirOwn.has(context)) {
                noteUse(who, url, method, request.headers, status);
            }
            noteRefusal(who, url, status, to);
            noteGiven(who, url, method, status, type);
            learn(request, url, context, current, who, method, counts, 0, isChallenge);
        } catch {
            // Whatever goes wrong here, the site itself must keep working.
        } finally {
            arrives.get(context)?.();
        }
    }

    async function instead(request: Request, context: MazeContext, status: number, cookies: string[] = [], to = ""): Promise<Response | null> {
        const tried = onTrial.get(context);
        if (tried !== undefined) {
            try {
                return pack === null ? tried.strangers : afterTrial(request, context, pack, status, cookies, to);
            } catch {
                return tried.strangers;
            } finally {
                onTrial.delete(context);
            }
        }
        const offer = offers.get(context);
        if (offer === undefined || !isNothing(status)) {
            return null;
        }
        offers.delete(context);
        try {
            noteSaid(new URL(request.url).pathname, status);
            if (offer.isPersons) {
                offer.noted(cookies);
                return null;
            }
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
        if (answer !== null || context.answers !== true) {
            // Nobody says any more what becomes of it.
            arrives.get(context)?.();
        }
        // Whatever goes out to a visitor that is held for something it did carries its mark.
        const since = answer === null || pack === null ? null : heldSince(noted.who, pack);
        return answer === null || since === null || noted.who === null ? answer : marking(answer, request, noted.who, since);
    }

    /** What becomes of one request. noted is told who it is from, once that is known. */
    async function decide(request: Request, context: MazeContext, noted: Noted, hasWaited = false): Promise<Response | null> {
        const url = new URL(request.url);
        const method = (context.method ?? request.method).toUpperCase();
        const { path: checkPath, text: checkText } = await siteCheck();
        if (method === "GET" && url.pathname === checkPath) {
            packSoon(context);
            const headers = new Headers({ "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
            const asked = request.headers.get(FRONT_HEADER);
            if (asked !== null && request.headers.get(ASK_HEADER) === (await askToken())) {
                headers.set(FRONT_HEADER, frontSeen(asked, request.headers, context));
                // An update is in place once it is the new version that says so.
                headers.set(CLIENT_HEADER, client);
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

        // A visitor never waits for the maze service, unless the website's owner wants that. A plugin
        // that has just started has no list yet: it fetches one behind the visitor's back, and holds
        // back for it only what no visitor asks for.
        const fetching = currentPack();
        // Whoever comes from inside is never held, such as whatever asks every few seconds whether the website is well.
        if (waitsAtStart && !hasAnswered && isListOnItsWay() && !isOurOwn(request, context)) {
            untilFetched(context);
            await awaitList();
        }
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
        // browser says when that is so. What is asked for then is held apart from what the visitor asks for,
        // unless the website's own code is sure that it is them.
        const isMeant = noted.said === "always";
        const isFromThere = isAnothersDoing(request.headers, namesOf(url, request.headers));
        const anothersDoing = isFromThere && !isMeant;
        // A link a person opened from a message is whoever wrote the message's doing, until there are too many of them.
        const opened = !isMeant && isOpenedLink(method, request.headers);
        const cameBy = whose(request, context, current);
        const { clientIp: ip, vouched } = cameBy;
        // A search engine is shown this website as it is, whatever it asks for (rule 12).
        if (!isTest && isSearchEngine(ip, vouched)) {
            return null;
        }
        const isOwn = !isTest && isOurOwn(request, context);
        const isNew = !named.has(nameKey(ip, request.headers));
        if (hunting && !isTest) {
            noteComing(ip, request.headers, vouched && isPublicAddress(ip));
            noteCarrier(cameBy, request.headers);
        }
        const who = hunting && !isTest ? await whoIs(ip, request.headers, url, vouched, anothersDoing, isMeant ? "is meant" : "comes") : null;
        if (who !== null && loginCookies.length > 0) {
            noteNamed(who.things(), carriesSignIn(request.headers), who.place, who.look);
        }
        // Nobody has a program do something from another website: whatever says so says it of itself.
        const certain = isFromThere && (isMeant || who?.kind === "program");
        if (!watching && who !== null && (await isHeldByAnOldList(who, current, method, url.pathname))) {
            await awaitList();
            if (pack !== current) {
                return decide(request, context, noted, hasWaited);
            }
            forgetWhoIsOver();
        }
        // While the website only watches, nobody is held, whoever the service's list names.
        if (!watching && who !== null && isOver(who)) {
            letIn(request, url, context, current, who, true);
        }
        const byLogin = !watching && who !== null && (isLoginHeld(who) || (await isHeldElsewhere(who, current)));
        const held = byLogin || (!watching && who !== null && isHeldByName(who, current, method, url.pathname));
        if (!watching && who !== null && !held && holds.size > 0 && letsOthersGo(who, current)) {
            letIn(request, url, context, current, who);
        }
        noted.who = watching ? null : who;
        noted.held = held;
        // In a Worker whoever did something was given a mark. So whoever comes without one, by a name that is held, is somebody else with the very same browser there, for all that anybody can tell.
        const isBesideThem = held && isInFront && who !== null && who.kind !== "program" && !byLogin && (await markedAt(request.headers, who)) === null;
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
        let forged: Forged | undefined;
        const notItsOwn = (found: Found[]) => {
            const says = (sign: Sign) => found.some((entry) => entry.sign === sign);
            if (anothersDoing && who?.kind !== "program" && (says("tripwire") || says("called-out"))) {
                // The owner knows their website, and not where else somebody has been. What another website had a browser ask for is not even counted. Nobody has a program do that.
                return true;
            }
            if (says("called-out")) {
                // What the website's own code says of somebody needs nothing beside it.
                return who?.shared === true;
            }
            if (who?.kind === "program" && (!who.isByHand || forged?.isOneOfSeveral === true) && found.length > 0 && found.every(({ sign }) => sign === "forged")) {
                // A front end shows whatever somebody has in their browser. The website never sees it, and that is all.
                return true;
            }
            const about = () => aboutOf(found, opened, url.pathname, target);
            return (
                (found.length > 0 && isCallback(method, url.pathname) && found.every((entry) => entry.isSent === true)) ||
                (who === null ? anothersDoing || opened : who.shared || ((who.kind !== "program" || isPassedOn(found) || given.isKnown(signInMark(request.headers)) || isSomebodys(who)) && (isOnlyHandedOn(who, found, about) || !strikesUp(who, about(), isPassedOn(found), isBesideThem))))
            );
        };

        // Inside the hidden area the whole request is handed over. A single address is handed
        // over as a server's log would hold it, and only once it is known to be the maze's.
        const whole = inArea(current, url.pathname);
        // A Mac's Finder looks for "/.DS_Store" in every folder it opens. What a file server is asked in its own words is no bait, unless its name is one that only the maze gives out.
        const isOnTheirList = decoys.has(url.pathname);
        const known = current.addresses.get(url.pathname);
        // Whoever may be signed in as somebody else than the one who did it is asked for further on, as they are on every page. Until then nothing here is the maze's for them.
        const isAsHeld = held && !(isBesideThem && context.answers === true && mayBeSignedIn(who, current));
        // What a person's browser only loads, one of the website's own pages asked for: it may look for something that is not there every time. So that is the website's to answer. For somebody who
        // is held it is only what pages do load, by its name: a colleague of theirs may be held along with them, and nobody means to be held anew with each page. And what a script asks for has such a
        // name as well: a scanner says all that a browser says, and that a script on the website's own page wants its database.
        const asksItself = isNavigation(request.headers) || (who === null ? !isFromBrowser(request.headers) : who.kind === "program");
        const isPages = (isOnTheirList || known === "ask") && (mayBeAPages(url.pathname, request.headers) || (!asksItself && (mayBeLoaded(url.pathname) ? isAsHeld || isOnTheirList : isOnTheirList && !isAsHeld && !isAScripts(request.headers))));
        if (isPages && isOnTheirList) {
            noteLoaded(url.pathname, request.headers);
        }
        // And a website can hide from outsiders what it has: that it told one there is nothing says nothing to whoever may be signed in.
        const isInsider = !isAsHeld && (carriesSignIn(request.headers) || keyMark(request.headers, queryOf(url)) !== undefined);
        // Its owner says that nothing of theirs is there. Whom the website knows by a browser it is asked for all the same: one list may be for many websites.
        const isGiven = isOnTheirList && !isPages && !(isInsider && who?.kind !== "program") && !(await isItsOwnDecoy(url.pathname, context));
        // Where the plugin guards by itself there is no maze to answer it: that is bait all the same, further down.
        const listedAs = isPages ? undefined : isGiven && current.isAlone !== true ? "given" : (known ?? (isOnTheirList && !itsOwnDecoys.has(url.pathname) && current.isAlone !== true ? "ask" : undefined));
        const belief = whole ? "marked" : listedAs === "marked" || listedAs === "given" || ASKS_LIKE_A_VISITOR.has(method) ? listedAs : undefined;
        // While something is held somewhere another copy may have caught this one a moment ago, by another name.
        const isBusy = isNew && (holds.size > 0 || current.heldElsewhere.size > 0);
        if (who?.kind === "program" && !held && now() - askedAt > (isBusy ? RECENT_MS : RECENT_ENOUGH_MS) && pack !== null) {
            // Nobody waits for that: from its next request on it is known here too.
            pack.freshUntil = 0;
            void currentPack();
            untilFetched(context);
        }
        // Whether the website has something at an address it is asked plainly. Many an address is only there
        // for what is sent to it, or with a query of its own, a payment say: to anybody who is not
        // held already, what is asked for in another way is the website's, and so is what its own pages ask for. And as long
        // as it is not known who the search engines are, anybody may be one.
        const plainly = isAsHeld || ((method === "GET" || method === "HEAD") && url.search === "" && asksItself && !awaitsKnown(current));
        // What a website has under its API may do something when it is asked, such as send the month's invoices. On account
        // of somebody who is not held it is never asked for that beside their own request: its answer to that one says it.
        const mayAskFirst = isAsHeld || !(isInsider || isApi(url.pathname));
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

        /** Whether the website's own code says of somebody that they are an attacker who asks for an address that its owner gave to the maze. */
        let isCalledOut = false;

        /** What the service is told of whoever asked for an address of the maze's: the same, whether the maze answers them or the website does. */
        const toldOfAsking = (lure: boolean, anothers: boolean, more: Pick<Told, "observe"> & Partial<Told>): Told => ({
            whole: false,
            query: lure,
            who: anothers && !held ? null : namedTo(who),
            by: anothers ? null : who,
            shows: anothers || watching || isTest ? undefined : who,
            held,
            tripped: ["bait"],
            lure,
            watch: watching,
            ...more,
        });

        /** What the maze says at an address of its own. */
        const theMazes = async (lure: boolean): Promise<Response | null> => {
            // A list from a service older than this plugin may still say the maze's own addresses are only noted, not answered.
            const onlyNoted = current.mode !== "active" && !isTest;
            const body = whole ? (context.body ?? (await readBody(request, BODY_LIMIT))) : new Uint8Array(0);
            const anothers = notItsOwn(isCalledOut ? [{ sign: "called-out" }] : []);
            // Where the maze has nothing to say the website does: to whoever comes for this as to any stranger, and not to all it brought.
            noted.held ||= hunting && !watching && !isTest && !isOwn;
            const theWebsites = () => (noted.held ? answerHeld(context, url, method, request, who, earlier) : null);
            const told = toldOfAsking(lure, anothers, { whole, query: whole || lure, tripped: isCalledOut ? ["bait", "called-out"] : ["bait"], observe: onlyNoted });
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
            return reply.pass === true || typeof reply.status !== "number" ? theWebsites() : answerFrom(reply, current, method, belief === "marked" || (belief === "given" && !(isFromBrowser(request.headers) || mayBeAPersons(request.headers))), request, who === null ? !isShapedLikeABrowsers(request.headers) : who.kind === "program");
        };
        if (mine && belief === "given" && hunting && !held) {
            noted.said ??= await calledOut(request, ip);
            if (noted.said === "always" && who?.kind === "sent") {
                return decide(request, context, noted, hasWaited);
            }
            isCalledOut = noted.said !== false;
        }
        if (mine) {
            await noteCodes(who);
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
        if (current.isAlone === true && !isOwn && (isGiven || (ASKS_LIKE_A_VISITOR.has(method) && SECRET_FILE.test(url.pathname)))) {
            // There is no maze to answer that. Nobody asks for it but to look for a way in.
            found.push({ sign: "bait" });
        }
        if (await carriesTaken(request.headers, url, current, who)) {
            found.push({ sign: "stolen" });
        }
        forged = rules().off.has("forged") ? undefined : tokens.forgedIn(() => tokensIn(request.headers), who?.isByHand === true ? who.program : "", () => (who === null ? undefined : logins.seenIn(who.things())?.id));
        if (forged !== undefined) {
            found.push({ sign: "forged", about: `token ${forged.mark}` });
            if (who?.kind === "person") {
                // They have the one as well that it was made of.
                logins.isMadeOf(forged.mark, forged.own);
            }
        }
        const trap = tripwireAt(url.pathname);
        if (trap !== undefined) {
            found.push({ sign: "tripwire", about: trap });
        }
        if (!held) {
            noted.said ??= await calledOut(request, ip);
            if (noted.said === "always" && who?.kind === "sent") {
                // It is them, and not what a page had their browser ask for: once more from the beginning, as them.
                return decide(request, context, noted, hasWaited);
            }
            if (noted.said !== false) {
                found.push({ sign: "called-out" });
            }
        }
        // It was held under another address or name (rule 15). A mark is its own, and nobody else's doing.
        let marked = held ? null : await markedAt(request.headers, who);
        // Whoever comes with one may sign in anew: somebody else may have used the same computer before them.
        const beginsAnew = marked !== null && mayBeSignIn(method, url.pathname, request.headers);
        if (marked !== null && who !== null && (beginsAnew || hasSpread(marked, who))) {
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
                const told: Told = { whole: false, query: true, who: anothers ? null : namedTo(who), by: anothers ? null : who, shows: anothers || watching ? null : who, held: !watching, tripped: [...new Set(signs.map((entry) => entry.sign))], lure: false, observe: true, watch: watching, sent: true };
                const hit = noteCodes(who).then(() => tell(request, url, context, current, told, new Uint8Array(0)));
                context.waitUntil?.(hit.catch(() => null));
            }
            return !watching;
        };
        // Whoever is held for nothing but the sign-in that they show may sign in anew: it may have been taken from them, and somebody else did something with it.
        const isOnlyByLogin = () => who !== null && byLogin && !isHeldByName(who, current, method, url.pathname);
        // And whoever is held by a name that somebody else has as well may sign in for the first time, where the website's answer is seen: it says who they are. In a Worker everybody who did
        // something has a mark, and so has the next one at the same computer. The copy that caught them knows what was shown with it, and goes by that.
        const isCaughtHere = isInFront && who !== null && (holds.get(who.visitor)?.until ?? 0) > now();
        const seesAnswers = context.answers === true || context.through !== undefined;
        const isBeside = async () => held && !byLogin && who !== null && isAboutSignIn(url.pathname) && seesAnswers && mayBeSomebodyElse(who, current) && (isCaughtHere || (await markedAt(request.headers, who)) === null);
        const isTheirs = who !== null && mayBeSignIn(method, url.pathname, request.headers) && !isHeldLightly(who, current) && (await isBeside());
        // So may whoever comes back from signing in at somebody else's website.
        const isBackBeside = held && !byLogin && who !== null && seesAnswers && isBackFromSigningIn(method, url, request.headers, namesOf(url, request.headers)) && mayBeBack(who, current) && (await markedAt(request.headers, who)) === null;
        const maySignIn = isTheirs || isBackBeside || (who !== null && mayBeSignIn(method, url.pathname, request.headers) && (isHeldLightly(who, current) || isOnlyByLogin()));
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
        await (found.length > 0 ? noteCodes(who) : undefined);
        const anothers = found.length > 0 && marked === null && notItsOwn(found);
        // And the third thing that a program hands on is its own as well.
        const third = (opened || (who?.kind === "program" && isPassedOn(found))) && !anothers && found.some((entry) => entry.header === undefined);
        const enough = () => who !== null && !anothers && odd.length > 0 && (addsUp(who, odd, url.pathname) || isLikeAHunter(request.headers));
        const caught = found.some(isSure) || third || enough();
        if (!held && !caught) {
            if (isOwn) {
                return null;
            }
            if (who !== null && !watching && !hasWaited) {
                const isHeldByNow = () => isHeld(who, current, method, url.pathname);
                await waitsItsTurn(who, url, request.headers, context, isHeldByNow);
                if (isHeldByNow()) {
                    // What it was given meanwhile was enough.
                    return decide(request, context, noted, true);
                }
            }
            // Nothing in what it sent. How the website answers it is counted (rule 9).
            const offer: Offer | null = !isUnknown
                ? null
                : {
                      isPersons: isInsider && (who === null ? isShapedLikeABrowsers(request.headers) : who.kind !== "program"),
                      theMazes: () => theMazes(isNamedSo),
                      // The website's own answer has gone out. Asking for this is a sign all the same, and what is said of the address stays so.
                      noted: (cookies) => {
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
                              const hit = noteCodes(who).then(() => tell(request, url, context, current, toldOfAsking(isNamedSo, anothers, { observe: true, anew: cookies }), new Uint8Array(0)));
                              context.waitUntil?.(hit.catch(() => null));
                          }
                      },
                  };
            const due = lookFor(request, url, context, current, who, method) ?? (who === null ? null : tokensOf(request, url, context, method));
            return who === null && offer === null && due === null ? null : weigh(request, url, context, current, who, method, offer, due);
        }
        const tripped = [...new Set(found.map((entry) => entry.sign))];
        const sent = found.length > 0 && found.every((entry) => entry.isSent === true);
        const nothing = new Uint8Array(0);
        if (watching) {
            // Watched, not held (rule 10): the service is told what was seen, and the website answers as it would have.
            if (current.knowsWatching) {
                const seen: Told = { whole: false, query: true, who: anothers ? null : namedTo(who), held: false, tripped, lure: false, observe: true, watch: true, sent, certain };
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
        if (who !== null && !caught && found.length === 0 && maySignIn && mayTry(who, current)) {
            signingIn.set(context, { who: asThemselves(who), isRight: false });
            // What is no sign-in after all may be a question: what it is given for that is looked at like anybody's.
            const due = lookFor(request, url, context, current, who, method) ?? tokensOf(request, url, context, method);
            if (context.answers === true || context.through === undefined) {
                if (context.answers === true && due !== null) {
                    looks.set(context, Object.assign(due.look, { isSample: due.isSample }));
                }
                return null;
            }
            const shown = await sentThrough(context.through);
            if (shown !== null) {
                const [says, cookies] = [whatItSays(shown), cookiesIn(shown.headers)];
                const isBack = method !== "GET" && shown.status >= 300 && shown.status < 400 && leadsBack(url.pathname, says.to);
                handedOut(request, url, context, method, says, cookies);
                noteTried(request, url, context, current, method, isBack ? 401 : shown.status, says, cookies);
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
        // And whoever may be a colleague of the one who is held, with the very same browser: they show nothing that was shown with what that one did. The website says whether they are signed in, and
        // the plugin is asked before its answer goes out (instead). A Worker that an owner wrote may only tell it afterwards (answered). Where it does not do that either nothing is tried: nobody would
        // ever know that they are, and they would be in for as many requests as are tried, and then out.
        const onlyAsks = (method === "GET" || method === "HEAD") && request.body === null && found.length === 0 && !BUILT_FILES.test(url.pathname);
        let strangers: Response | null = null;
        if (isBesideThem && context.answers === true && !caught && onlyAsks && mayBeSignedIn(who, current)) {
            const givesBack = takesAPlace(who);
            strangers = await answerHeld(context, url, method, request, who, earlier);
            if (isForWhoeverIsSignedIn(strangers, url)) {
                onTrial.set(context, { who, strangers });
                return null;
            }
            givesBack();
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
                holdNames(who, marked.since + HOLD_MS - now(), false);
            }
            if (itself) {
                rememberTool(request.headers);
            }
        }
        if (forged !== undefined && who?.isByHand === true) {
            // The login that it was made of is held in tools: whoever has it in a browser may be the one whose it is.
            holdLogin(`tool ${forged.login ?? forged.own}`, HOLD_MS);
        }
        // Whoever is known by what they show was caught before, as somebody else.
        const signs: Sign[] = tripped.length === 0 && byLogin && who !== null && isKnownByLogin(who) ? ["marked"] : tripped;
        const told: Told = { whole: false, query: true, who: anothers && !held ? null : namedTo(who), shows: anothers && !held ? null : who, by: signs.length === 0 ? undefined : anothers ? null : who, held: true, tripped: signs, lure: false, observe: true, sent, certain };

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
            dropped(strangers?.body);
            return null;
        }
        if (who?.isAhead === true) {
            // What was fetched ahead is shown once somebody follows that link. A browser doesn't keep what failed: it asks once more then, as whoever it is.
            dropped(strangers?.body);
            return busy();
        }
        const answer = strangers ?? (await answerHeld(context, url, method, request, who, earlier));
        const website = originOf(answer)?.shown;
        if (who !== null && !caught && website !== undefined) {
            // What is shown in the place of something that was refused is what the website says to whoever only looks.
            noteGiven(who, url, "GET", website.status, website.headers.get("content-type") ?? "");
        }
        return !caught && who !== null && who.kind !== "program" && isOnlyByLogin() ? forgetting(answer, request, who) : answer;
    }

    /** Whether whoever sent a request is locked out right now (Maze.isHeld): by the same names, the same list and the same marks as decide goes by. Nothing here changes any of them. */
    async function isHeldNow(request: Request, context: MazeContext = {}): Promise<boolean> {
        try {
            const { headers } = request;
            // Where the website's own setting has nobody held, nobody waits to be told so.
            if (huntSet !== true || (await isTheServices(headers)) || carriesCookie(headers.get("cookie"), sessionCookies)) {
                return false;
            }
            void currentPack();
            untilFetched(context);
            await awaitList();
            forgetWhoIsOver();
            const current = pack;
            if (current === null || !isHunting(current) || isWatching(current)) {
                return false;
            }
            const url = new URL(request.url);
            const method = (context.method ?? request.method).toUpperCase();
            const { clientIp: ip, vouched } = whose(request, context, current);
            const who = isSearchEngine(ip, vouched) ? null : await whoIs(ip, headers, url, vouched, false, "is asked about");
            if (who === null || isOver(who)) {
                return false;
            }
            // In a person's browser nobody is held for longer than an hour. Where no newer list was to be had, none of their names counts on one that is older than that.
            const listed = who.kind !== "program" && now() - current.cameAt > HOLD_PERSON_MS ? { ...current, heldElsewhere: new Set<string>() } : current;
            const byLogin = isLoginHeld(who) || (await heldElsewhereBy(who, listed)) !== undefined;
            const byName = isHeldByName(who, listed, method, url.pathname);
            if (byLogin || byName) {
                // In a browser signing in is how they get back: whom the website only refused things, and against whom nothing is held but a login that may have been taken from them.
                return who.kind === "program" || (byName && !isNamedLightly(who, listed));
            }
            // And whoever comes with a mark may sign in anew: somebody else may have used the same computer before them.
            return (await markedAt(headers, who)) !== null && !mayBeSignIn(method, url.pathname, headers);
        } catch {
            return false;
        }
    }

    async function robots(original: string, robotsOptions: { everything?: boolean } = {}): Promise<string> {
        return withRules(original, await robotsEntrances(robotsOptions.everything === true));
    }

    async function robotsAnswer({ text, its }: OwnRobots, robotsOptions: { everything?: boolean } = {}): Promise<Response> {
        // As bytes: of a text it would be said here what it is, also where the website does not.
        const more = new TextEncoder().encode(await robots(text, robotsOptions));
        if (its === null) {
            const type = "text/plain; charset=utf-8";
            const { headers, like } = withEverything(type, await currentPack());
            headers.set("content-type", type);
            return writtenLike(new Response(more, { headers }), { headers: like });
        }
        const headers = new Headers(its.headers);
        OF_THAT_VERY_TEXT.forEach((name) => headers.delete(name));
        if (isKeptLong(headers.get("cache-control") ?? "")) {
            headers.delete("cache-control");
        }
        return madeAnew(its, more, { status: 200, headers });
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

    async function hasRobotsEntrances({ everything = true }: { everything?: boolean } = {}): Promise<boolean> {
        return (await robotsEntrances(everything)).length > 0;
    }

    async function tunnelsHtml({ waits = false }: { waits?: boolean } = {}): Promise<string> {
        const fetching = currentPack();
        if (!waits && isWithoutList()) {
            return "";
        }
        const current = await fetching;
        if (current === null) {
            return "";
        }
        return leftBehind(await pageDigest(), current.advertise.links, current.advertise.comments);
    }

    const isInner = async (headers: Headers) => headers.has(INNER_HEADER) && isInnerToken(siteKey, headers.get(INNER_HEADER), now());

    /** What is asked beside the website's own answer says nothing where it fails: that answer is what its visitor came for. */
    const orNothing = <Asked extends unknown[], Said>(ask: (...asked: Asked) => Promise<Said>, nothing: Said) => (...asked: Asked): Promise<Said> => ask(...asked).catch(() => nothing);
    return {
        handle: orNothing(handle, null),
        matches: orNothing(matches, false),
        inside: orNothing(inside, false),
        robots: (original, how) => robots(original, how).catch(() => original),
        robotsAnswer,
        hasRobotsEntrances: orNothing(hasRobotsEntrances, false),
        tunnelsHtml: orNothing(tunnelsHtml, ""),
        innerToken,
        isInner,
        instead: orNothing(instead, null),
        lookAt: (context) => orElse(() => lookAt(context), null),
        follow: (context) => followed.get(context) ?? null,
        answered: orNothing(answered, undefined),
        passedBy,
        isHeld: isHeldNow,
    };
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

/** What an answer says beside what is in it. */
const whatItSays = ({ status, headers }: Response): Said => ({ status, type: headers.get("content-type") ?? "", to: leadsTo((name) => headers.get(name)) });

/**
 * Whether the website took what somebody signs in with. Whoever comes back from signing in elsewhere is often sent on to the very same page, without what proved it. After a form that would be the
 * page that it was typed on.
 */
const tookIt = (method: string, { pathname }: URL, { status, type, to }: Said): boolean => tookSignIn(method === "GET" ? "" : pathname, status, type, to);

/** Whether an answer of this kind can have nothing in it. */
const hasNoBody = (status: number) => [101, 204, 205, 304].includes(status);

/** Whether a status says that nothing is there. */
const isNothing = (status: number): boolean => status === 404 || status === 410;

/** Whether whoever asks does so by https, as far as this machine or the one in front says. */
const isSecure = (request: Request): boolean => new URL(request.url).protocol === "https:" || (request.headers.get("x-forwarded-proto") ?? "").startsWith("https");
/** An address like another one, under the same folder and with the same ending, by a name that nothing has: whatever refuses all that ends in ".sql" says the same at both. */
export function oneLike(pathname: string, name: string): string {
    const slash = pathname.endsWith("/") ? "/" : "";
    const parts = pathname.slice(0, pathname.length - slash.length).split("/");
    const last = parts.pop() ?? "";
    const dot = last.lastIndexOf(".");
    return `${[...parts, `${last.startsWith(".") ? "." : ""}${name}${dot > 0 ? last.slice(dot) : ""}`].join("/")}${slash}`;
}
/** Whether an address is called like a file, or like something that is hidden away: no page is. */
const isFilesName = (pathname: string): boolean => pathname.includes("/.") || pathname.slice(pathname.lastIndexOf("/")).includes(".");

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

/** A list in the website's own code: somebody may have written a text there, as in the setting for it. */
const asList = (value: string[] | string | undefined): string[] => (typeof value === "string" ? listed(value) : (value ?? []).map(String));

/** A list written in one setting, separated by commas: "/api/, /account". */
export function listed(value: string | undefined): string[] {
    return unquoted(value)
        .split(",")
        .map((entry) => entry.replace(/^[\s"']+|[\s"']+$/g, ""))
        .filter((entry) => entry !== "");
}

/**
 * Whether the hunt is on, from the one setting for it: "off" switches it off, "watch" makes it only watch, and "on" has it lock out also where nobody could be asked yet
 * what the owner chose. Undefined where nothing is said. Whoever says anything else had something in mind that this does not know: nobody is locked out on a guess, and the
 * website's log says so.
 */
export function huntSetting(setting: string | undefined, warn: (message: string) => void = sayInLog, name = "CANTIC_HUNT"): boolean | "watch" | undefined {
    const said = unquoted(setting);
    if (said === "" || isNo(said)) {
        return said === "" ? undefined : false;
    }
    if (/^(?:on|true|1|yes|lock|locks|active|enabled?|block)$/i.test(said)) {
        return true;
    }
    if (!/^watch$/i.test(said)) {
        warn(`Cantic Maze only watches, and locks out nobody: ${name} is set to "${said.replace(/[^\x20-\x7e]/g, "?").slice(0, 40)}", which it does not know. Set it to on, watch or off.`);
    }
    return "watch";
}

/** Whether whoever comes first waits for the list (waitsAtStart), from the setting for it. */
function startSetting(setting: string | undefined, warn: (message: string) => void = sayInLog): boolean {
    const said = unquoted(setting);
    const waits = /^(?:wait|waits|on|true|1|yes)$/i.test(said);
    if (!waits && said !== "" && !isNo(said)) {
        warn(`Cantic Maze lets nobody wait: CANTIC_START is set to "${said.replace(/[^\x20-\x7e]/g, "?").slice(0, 40)}", which it does not know. Set it to wait, or leave it out.`);
    }
    return waits;
}

/** What a website's settings say, for whatever its own code says nothing of. read gives one of them by its name. */
export function settingsIn(read: (name: string) => string | undefined, options: Partial<MazeOptions>): Partial<MazeOptions> {
    return {
        endpoint: options.endpoint ?? read("CANTIC_ENDPOINT"),
        never: options.never ?? listed(read("CANTIC_NEVER")),
        sessionCookies: options.sessionCookies ?? listed(read("CANTIC_SESSION_COOKIES")),
        loginCookies: options.loginCookies ?? listed(read("CANTIC_LOGIN_COOKIE")),
        scanners: options.scanners ?? listed(read("CANTIC_SCANNERS")),
        tripwires: options.tripwires ?? listed(read("CANTIC_TRIPWIRES")),
        decoys: options.decoys ?? listed(read("CANTIC_DECOYS")),
        hunt: options.hunt ?? huntSetting(read("CANTIC_HUNT"), sayer(options.warn)),
        waitsAtStart: options.waitsAtStart ?? startSetting(read("CANTIC_START"), sayer(options.warn)),
        log: options.log ?? isOne(read("CANTIC_LOG")),
    };
}

const PASSES_ON = "has to pass on who comes, in X-Forwarded-For. In nginx that's one line: proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;";

/**
 * What an owner does where nobody who comes can be told from anybody else, as the end of that sentence. from is where they reach the website from, and addresses how many come along with most of
 * their requests, in X-Forwarded-For: each server in front adds the one that it was reached from.
 */
function toTellApart(from: string, addresses: number, { inFront, kind }: Pick<MazeOptions, "inFront" | "kind">): string {
    const ifNothing = `If nothing does, ${kind === "next" ? "put nginx or Caddy there: Next.js itself does not say who comes." : "set CANTIC_TRUST_PROXY=0."}`;
    const count = `${addresses} ${addresses === 1 ? "address comes" : "addresses come"} with each request`;
    if (inFront !== undefined) {
        return addresses > 0 && addresses !== inFront
            ? `. CANTIC_TRUST_PROXY is set to ${inFront}, but ${count}. Set it to ${addresses} where your site runs.`
            : `. What stands in front of your site ${PASSES_ON} ${ifNothing}`;
    }
    const because = kind === "next" ? "" : `, because all of them reach your site from ${from}`;
    const more = addresses === 0 ? ` (2 if there are two of them). It also ${PASSES_ON}` : addresses === 1 ? "." : `, because ${count}.`;
    return `${because}. If something stands in front of your site, such as nginx, Caddy, Traefik or a load balancer, set CANTIC_TRUST_PROXY=${Math.max(1, addresses)} where it runs${more} ${ifNothing}`;
}

/** How many proxies of the owner's own stand in front of the website, from what the owner set. */
export function proxiesInFront(setting: boolean | number | string | undefined): number {
    const said = typeof setting === "string" ? unquoted(setting) : setting;
    if (said === true || said === "true") {
        return 1;
    }
    const count = typeof said === "string" ? Number(said || "0") : said;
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
export function hopsOf(forwarded: string | null): string[] {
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

/** The address that a server in front wrote down as the one it was reached from, if any did. */
function wroteDown(headers: Headers): string {
    const said = headers.get("x-real-ip")?.trim() ?? "";
    return publicHops(headers.get("x-forwarded-for")).at(-1) ?? (isPublicAddress(said) ? said : "");
}

/** Whether a request says that a server on the way handed it on. Anybody can write that. */
export const cameThrough = (headers: Headers): boolean => wroteDown(headers) !== "" || CAME_THROUGH.some((name) => (headers.get(name) ?? "").trim() !== "");

/**
 * Whose request it is by who connected, where nobody told the plugin what stands in front: theirs,
 * unless it came through a server on the way. Then many visitors may share that address, and nobody
 * is held by it until the maze service has tried out what stands in front (rule 11). It is theirs
 * all the same where that server wrote down the very address that connected: many a web server
 * puts the visitor's address in the place of its own already.
 */
export function visitorConnected(connected: string, headers: Headers): Visitor {
    const who = visitorBehind(connected, headers);
    if (!who.vouched || who.clientIp !== connected || !cameThrough(headers)) {
        return who;
    }
    const wrote = wroteDown(headers);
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
    return { clientIp: context.clientIp?.trim() ?? "", vouched: context.vouched !== false, isManys: context.isManys === true };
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
